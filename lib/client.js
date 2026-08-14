window.__ModuleLoader__.load({
  id: 'dsh-atfile',
  factory: (require) => {
    var module = { exports: {} }
    var exports = module.exports
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' })
    // 覆盖官方菜单样式：本组行名放宽到 75% 宽度，长路径少被省略号截断
    const STYLE_CSS = '[data-composer-card] div[data-source="工作区文件"] ~ button[role="option"] > span:nth-child(2) { max-width: 75%; flex: 1 1 75%; }'
    function apply(ctx) {
      ctx.effect(() => {
        const style = document.createElement('style')
        style.dataset.plugin = 'dsh-atfile'
        style.textContent = STYLE_CSS
        document.head.appendChild(style)
        return () => {
          if (style.parentNode) style.parentNode.removeChild(style)
        }
      }, 'dsh-atfile: menu width style')
      const inputTriggers = ctx.get('inputTriggers')
      if (inputTriggers === undefined) {
        console.error('[dsh-atfile] inputTriggers unavailable; @ file picker disabled')
        return
      }
      const source = {
        trigger: '@',
        name: '工作区文件',
        order: 2,
        async candidates(session, { query, signal }) {
          let aborted = false
          const opts = {}
          if (signal && typeof signal.addEventListener === 'function') {
            signal.addEventListener('abort', () => { aborted = true })
            opts.signal = signal
          }
          let result = null
          try {
            const url = '/dsh-atfile/list?sessionId=' + encodeURIComponent(session.sessionId) + '&query=' + encodeURIComponent(query || '')
            const res = await fetch(url, opts)
            if (res.ok) result = await res.json()
          } catch (err) {
            if (aborted) return []
            console.error('[dsh-atfile] /dsh-atfile/list failed', err)
            return []
          }
          if (aborted) return []
          if (result === null || !Array.isArray(result.items)) return []
          return result.items.map((it) => {
            const isDir = it.type === 'dir'
            const slash = it.path.lastIndexOf('/')
            return {
              name: it.path,
              description: isDir ? '文件夹' : slash >= 0 ? it.path.slice(0, slash) : '文件',
              icon: isDir ? '📁' : '📄',
            }
          })
        },
        onPick({ candidate }) {
          return { text: '@' + candidate.name + ' ' }
        },
      }
      ctx.effect(() => inputTriggers.registerSource(source), 'dsh-atfile: @ workspace source')
    }
    module.exports = { apply }
    return module.exports
  }
})
