/**
 * dsh-atfile, host half.
 *
 * Registers a same-origin workspace-file listing endpoint on the DSH
 * webserver:
 *
 *   GET /dsh-atfile/list?sessionId=<session-id>&query=<substring>
 *     -> 200 {"root": <cwd>, "items": [{path, name, type}], "error": null}
 *     -> 200 {"root": null, "items": [], "error": "no-workspace"}
 *
 * The browser half cannot reach the Host `fs` service directly, so the
 * listing is proxied through the DSH server. The workspace root is the
 * session's `header.cwd` (falling back to the sandbox workspace root), and
 * the tree is collected recursively — hidden entries and heavy directories
 * are skipped, depth ≤ 12, ≤ 2000 collected, ≤ 400 returned — with a 5s
 * per-cwd TTL cache. `query` is a substring match against the relative path
 * (empty query returns the full listing).
 */
export const name = 'dsh-atfile'
export const inject = ['fs', 'webServer']

export function apply(ctx) {
  // 重型目录：递归时跳过，避免爆炸
  const SKIP_DIRS = new Set(['node_modules', 'dist', 'build', '.next', 'out', '__pycache__', 'venv', 'coverage', 'target'])
  const MAX_ITEMS = 2000
  const MAX_DEPTH = 12
  const MAX_RETURN = 400
  const TTL = 5000
  const cache = new Map() // cwd -> { at, items }

  async function collectAll(cwd) {
    const now = Date.now()
    const hit = cache.get(cwd)
    if (hit && now - hit.at < TTL) return hit.items
    const items = []
    const stack = [{ dir: '', depth: 0 }]
    while (stack.length > 0 && items.length < MAX_ITEMS) {
      const { dir, depth } = stack.pop()
      let target
      try {
        target = await ctx.fs.resolve(dir || '.', { cwd })
      } catch (err) {
        continue
      }
      let entries = []
      try {
        entries = await ctx.fs.listDir(target)
      } catch (err) {
        continue
      }
      const dirs = []
      for (const entry of entries) {
        if (items.length >= MAX_ITEMS) break
        const entryName = entry.name
        const isDir = entry.type === 'dir' || entry.type === 'directory'
        const rel = dir ? dir + '/' + entryName : entryName
        if (isDir) {
          // 隐藏目录（.git/.vscode 等）与重型目录：跳过，不显示也不递归
          if (entryName.startsWith('.')) continue
          if (SKIP_DIRS.has(entryName)) continue
          items.push({ path: rel, name: entryName, type: 'dir' })
          if (depth < MAX_DEPTH) dirs.push(rel)
        } else {
          // 隐藏文件（.env/.gitignore 等）正常显示可选
          items.push({ path: rel, name: entryName, type: 'file' })
        }
      }
      for (let i = dirs.length - 1; i >= 0; i--) stack.push({ dir: dirs[i], depth: depth + 1 })
    }
    cache.set(cwd, { at: now, items })
    return items
  }

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: '/dsh-atfile/list',
    handler: async (req, res) => {
      const json = (payload) => {
        res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' })
        res.end(JSON.stringify(payload))
      }
      try {
        const url = new URL(req.url, 'http://localhost')
        const sessionId = url.searchParams.get('sessionId') || ''
        const rawQuery = url.searchParams.get('query') || ''
        // 1. 定位当前工作区根：会话 header.cwd，兜底 sandboxPolicy.workspaceRoot
        let cwd = null
        const sessions = ctx.get('sessions')
        if (sessions !== undefined) {
          const session = sessions.get(sessionId)
          if (session !== undefined && session.header && session.header.cwd) {
            cwd = session.header.cwd
          }
        }
        if (cwd == null) {
          const sandboxPolicy = ctx.get('sandboxPolicy')
          if (sandboxPolicy !== undefined && sandboxPolicy.workspaceRoot) {
            cwd = sandboxPolicy.workspaceRoot
          }
        }
        if (cwd == null) return json({ root: null, items: [], error: 'no-workspace' })
        // 2. 递归收集 + 子串匹配
        const q = rawQuery.trim()
        const all = await collectAll(cwd)
        let items = all
        if (q !== '') {
          items = all.filter((it) => it.path.includes(q))
        }
        items = items.slice().sort((a, b) => {
          if (a.type !== b.type) return a.type === 'dir' ? -1 : 1
          return a.path < b.path ? -1 : a.path > b.path ? 1 : 0
        })
        return json({ root: cwd, items: items.slice(0, MAX_RETURN), error: null })
      } catch (err) {
        return json({ root: null, items: [], error: String(err && err.message ? err.message : err) })
      }
    },
  }), 'dsh-atfile: /dsh-atfile/list route')
}
