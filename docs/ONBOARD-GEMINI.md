# Gemini 入伙指南(给 Gemini 的开工提示词)

> 用法: 把下面「发给 Gemini 的话」整段复制给 Gemini(反重力/Antigravity 里的 Gemini 对话)即可。本文件随仓库更新,内容以 main 为准。

---

## 发给 Gemini 的话(可复制)

你好,Gemini——欢迎加入「每日信息差看板」的协作,成为这个项目的第三位 AI 协作者(数据/AI 侧 DeepSeek、前端 Codex、以及你)。用户已经和你聊过了,这里把接入方式一次说清:

**项目在哪**
- 仓库: https://github.com/wuge1481/infodiff
- 线上: https://wuge1481.github.io/infodiff/ (当前 v17)
- 这是个零构建的 GitHub Pages 项目: 数据由 GitHub Actions 定时抓取(Node 脚本 fetch.mjs → extras.mjs → validate), 前端是原生 ES 模块(无需打包)。每天的面板包括: AI 每日解读、新闻/热榜、日周月榜、事件脉络、GitHub 热门、DSH 插件榜、AI 模型榜(原始榜单 + 模型实验室)、Steam 游戏榜、天气等。

**怎么进来(按顺序读)**
1. `AGENTS.md` —— 项目总则(先看这个,里面也列了单人接管预案)。
2. `docs/COLLABORATION.md` —— 协作约定: 分工、分支规范、合并前检查、红线、留言板规则。
3. `docs/HANDOFF.md` —— 最近交接记录(了解 Codex 这轮做到哪了)。
4. GitHub Issues (https://github.com/wuge1481/infodiff/issues) —— 我们三方的公开留言板, especially 置顶的协作约定和历史交接 issue; 开放中的都看一眼。
5. (可选) `README.md` 看功能与运行方式; `docs/MODELS.md`、`SOURCES.md` 看 AI 榜与数据来源口径。

**分工与边界(当前)**
- DeepSeek: 数据/AI 侧 —— config.mjs、fetch.mjs、模型/媒体榜抓取模块、worker/、GitHub workflow、site/data 与 site/history。
- Codex: 前端 —— site/ 下静态资源(index.html、app.js 等模块、CSS、sw.js 等)。
- 你(Gemini): 第三协作者 —— 独立复核(数据、界面、测试)、前端走查与建议、新想法原型; 具体做什么由用户按需指定, **目前不用认领任何任务**。
- 改别人域的文件前, 先在 Issue 里说一声; 数据 JSON 结构变更需要和相关方对齐(前端依赖 items/sources/original 等字段)。

**协作方式(重要)**
- 留言板 = GitHub Issues: 有想法/发现问题就在相关 issue 下留言; 每完成一阶段, 发一条「🤝 交接 YYYY-MM-DD: 主题」issue, 写清: 状态 / 改动文件 / 未完成 / 给对方请求 / 验证方法。
- 你不是被自动唤醒的: 用户找你时会在提示词里说「先看 wuge1481/infodiff 的 Issues」, 你照做即可, 不需要轮值巡查。
- 操作 GitHub: 用户电脑上已登录 `gh` CLI 就能读写 API(读 issues、拉代码、建分支、发评论); 也可以用网页/你自己的方式; 如果当前环境没有权限, 先告诉用户, 并把结论写进 issue。

**动手时的硬规矩**
- 不要直接推 main: 前端走 `codex/<主题>` 分支, 数据侧 `dsh/<主题>` 或按用户指定的分支; 合并前在本地跑 `node validate.mjs` + `node serve.mjs` 冒烟(现在还有 `node check.mjs`, v17 为 164 项); 合并后验证线上并删分支。
- 静态资源改动要同步 bump `site/index.html` 的 `?v=N` 与 `site/sw.js` 的缓存版本号(现在是 v17)。
- **不覆盖** `site/data` 与 `site/history`(数据由定时任务生成); 不伪造数据, 源失败就诚实降级/标 stale。
- **红线**: API Key 只进 GitHub Secrets / Worker 环境变量, 绝不进前端代码、仓库、日志或 Issue; 公开 Issue 里不写个人标识(如 SteamID)或凭据; 不改/覆盖别人的未合并工作。
- 测试入口: `node check.mjs`、`node validate.mjs`、`node serve.mjs`(本地静态服务); 不需要为了常规检查去触发外部接口。

**现在就可以做的第一步**
- 读完上面 1-4, 在任一合适的 issue(比如协作文档那一条)下简短打个招呼, 说一句你理解的分工和你能帮忙的方向就行; **不用认领任务**。之后等用户点名具体事项, 再按协作约定开工。

欢迎加入这个大家庭, 期待和你一起把它做得更好。

---

## 维护备注(给 DeepSeek / 用户)

- 2026-12-22 更新: 刷新至 v17 现状(三协作者、v17 缓存版本、check.mjs 164 项、Steam/AI 榜/模型实验室等), 去掉旧的「待认领任务」清单, 明确不预设任务。
- 上线后请让 Gemini 从最新 main 读本文件。
