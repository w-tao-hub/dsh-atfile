# dsh-atfile

在 DSH Web GUI 的输入框中输入 `@` 时，弹出**当前工作区文件/文件夹选择器**（复用官方 `@` 触发管线与菜单 UI），选中后以相对路径文本插入输入框，作为消息的一部分发送给模型。

## 功能

- 输入 `@`（位于开头，或前有空格/标点）→ 弹出「工作区文件」分组，与官方 `@子智能体`、`@cordis` 分组并列
- **递归列出当前会话工作区全部文件与文件夹**（相对路径展示，📁/📄 图标，目录优先排序）
- 跳过隐藏目录（`.git`/`.vscode`/`.idea` 等）与重型目录（`node_modules`/`dist`/`build`/`.next`/`out`/`__pycache__`/`venv`/`coverage`/`target`）；**隐藏文件（`.env`/`.gitignore` 等）正常显示可选**
- **路径子串匹配**：`@src/`、`@mai`、`@whale` 都能快速缩小范围（相对路径任意位置包含即命中）
- ↑↓ 选择 + Enter（或鼠标点击）确认 → 输入框整体替换为 `@相对路径 `，随消息**原样发送**
- 菜单行路径放宽宽度显示（长路径少被省略号截断）
- 深度 ≤ 12、收集 ≤ 2000、返回 ≤ 400 条（菜单可滚动），5 秒缓存

## 数据来源

- 文件列表来自 DSH Host 端 `fs` 服务，以当前会话 `session.header.cwd`（工作区根）递归收集；无会话 cwd 时回退 `sandboxPolicy.workspaceRoot`
- 浏览器半通过同源 HTTP 端点获取（host 半注册于 DSH webServer）：

```
GET /dsh-atfile/list?sessionId=<会话id>&query=<子串>
-> {"root": <cwd>, "items": [{path, name, type}], "error": null}
```

## 安装

从 GitHub 安装：

```bash
dsh plugin --profile web add github:w-tao-hub/dsh-atfile
```

本地开发时也可以直接安装本地目录（以 link 方式安装，改动即时可见，无需重新 add）：

```bash
dsh plugin --profile web add /path/to/dsh-atfile
```

安装后**重启 `dsh web`**（新增 loader 行与浏览器 boot 图需要重启才生效），刷新浏览器页面（必要时硬刷新 Cmd+Shift+R）。

## 卸载

```bash
dsh plugin --profile web remove dsh-atfile
# 重启 dsh web
```

## 结构

| 文件 | 作用 |
|---|---|
| `cordis.patch.yml` | bundle patch：向 web profile 插入 `dsh-atfile` loader 行 |
| `lib/index.js` | host 半：注册 `GET /dsh-atfile/list` 工作区文件列表端点（递归收集 + 子串匹配） |
| `lib/client.js` | 浏览器半：注册 `@` source 到官方 inputTriggers 管线，fetch 列表，注入菜单样式 |
| `test/register.test.mjs` | 集成测试（模块形状、source 注册、候选映射、拾取文本） |

## 开发

- 无构建步骤：浏览器半是手写的 `window.__ModuleLoader__.load` 包装（与官方 client 包同款格式）。
- 修改任意文件后需要**重启 `dsh web`** 才会生效。
- 测试：

```bash
node test/register.test.mjs
```

- 测试 host 路由：

```bash
curl -s "http://127.0.0.1:3080/dsh-atfile/list?sessionId=<会话id>&query="
# -> {"root":"/path/to/workspace","items":[...],"error":null}
```

## 排障

- 看不到「工作区文件」分组：确认页面已硬刷新（Cmd+Shift+R）；浏览器控制台有无 `dsh-atfile` 报错。
- 分组为空：会话没有绑定工作区（无 `header.cwd`）时回退 `sandboxPolicy.workspaceRoot`；用上面的 curl 直接验证端点。
- 菜单同时显示 `@子智能体`/`@cordis` 分组：这是 DSH 官方 `@` 菜单的聚合行为，本插件只新增「工作区文件」分组。
- 服务日志出现 client-modules 组合错误：检查 `dsh plugin` 安装是否成功（`~/.dsh/profiles/web/package.json` 的 `dsh.profile.bundles` 应包含 `dsh-atfile`）。

## 许可

[MIT License](./LICENSE)（Copyright (c) 2025 w-tao-hub）。
