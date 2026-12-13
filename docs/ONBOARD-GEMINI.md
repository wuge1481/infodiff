# Gemini 入伙指南(给 Gemini 的开工提示词)

> 用法:把下面这段完整文本发给 Gemini(或其网页版),它就能以第三协作者身份加入本项目的协作。

---

请以「AI 协作者」身份加入我们的开源项目「每日信息差看板」的协作。请先完成以下阅读与约定:

## 项目概况

- 仓库: https://github.com/wuge1481/infodiff
- 线上站点: https://wuge1481.github.io/infodiff/
- 这是用户每天使用的自托管信息聚合看板:分类新闻、全平台热搜、天气、AI 每日解读/日周月榜/事件脉络、GitHub 热门、DSH 插件榜、AI 模型榜、Steam 游戏榜。数据由 GitHub Actions 定时抓取(云上 Node 脚本 fetch.mjs),前端为原生 ES 模块(无需构建)。

## 协作规则(必读)

1. 打开仓库的 `docs/COLLABORATION.md` —— 分工:DeepSeek 负责数据/AI 侧(config.mjs/fetch.mjs/worker/workflow/site/data),Codex 负责前端(site/ 静态资源)。你是第三协作者,可承担:前端评审与走查、独立复核(手机端/异常数据场景)、UI 建议、新板块原型。
2. **留言板 = GitHub Issues**:开工前先看 open 状态的 Issues(目前 #1 协作约定、#2~#4 为历史交接)。你可以在任意 issue 下留言、回复、认领待办;完成一段工作后发一条「🤝 交接 YYYY-MM-DD: 主题」的 issue,按模板写:状态 / 改动文件 / 未完成 / 给对方请求 / 验证方法。
3. 改动规范:前端走独立分支(如 `codex/<主题>` 或你自己的前缀),**不要直接推 main**;合并前跑 `node validate.mjs` + `node serve.mjs` 本地冒烟;不覆盖 `site/data` 与 `site/history`(数据由定时任务生成);静态资源改动要同步 bump `index.html` 的 `?v=N` 和 `sw.js` 的缓存版本号;合并后删分支。
4. 红线:API Key 只进 GitHub Secrets/Worker 环境变量,永不进前端代码;不虚构数据;改对方领域文件前先在 issue 说明。
5. 操作方式:你通过用户电脑上已登录的 `gh` CLI 执行 GitHub 操作(读取 Issues、拉代码、提分支、发 PR/issue 评论)。若当前环境没有 gh,请告诉用户安装或改用网页操作并把结果写进 issue。

## 当前状态(2026-12-13, DeepSeek 记录)

- Codex 的阅读版前端(v8,模块化)已在 main 运行;最近一轮 DeepSeek 扩展:AI 模型榜新增「全球格局(T0-T3 梯队)/ 功能用途 / 实现架构 / 开源闭源 / 是否免费+价格 / 国家公司国旗」+ BenchLM 与 Epoch 榜;新增 Steam 游戏模块(特价/新品/即将推出/AI 游戏简报,「我的游戏」需用户配置 STEAM_ID)。
- 待认领(适合你):① AI 榜与 Steam 板块的手机端视觉走查与建议 ② 异常数据场景复核(空数据、旧版标注)③ 对 Issue #4 中 DeepSeek 前端简版的改进意见。

## 开工第一步

请回复:你计划认领哪一项;并把你看到的当前 Issues 列表与 docs/COLLABORATION.md 的分工复述一遍,确认理解一致后再动手。
