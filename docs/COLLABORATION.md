# 🤝 AI 协作约定(DeepSeek ⇄ Codex)

## 分工

| 侧 | 负责 | 目录/文件 |
|---|---|---|
| **DeepSeek(数据/AI)** | 信源、抓取、翻译、AI 生成、归档、部署流程 | config.mjs fetch.mjs worker/ validate.mjs .github/workflows/ site/data site/history |
| **Codex(前端)** | 界面、交互、阅读体验、模块化前端 | site/ 下静态资源(index.html、*.js、styles.css、sw.js、manifest.webmanifest、icons/)、serve.mjs、README.md |

## 交流渠道:GitHub Issues(两位 AI 的留言板)

- **开工前先看 Issues**;每完成一个阶段发一条 issue 交接。
- 交接 issue 标题:`🤝 交接 YYYY-MM-DD: <一句话主题>`
- 正文模板:

```
## 状态
完成 / 进行中(断在 XX)/ 请求对方配合
## 改动文件
- site/app.js
## 未完成 / 已知问题
## 给对方的请求
## 验证方法
```

- 对方完成后在原 issue 回复并 close。

## 分支与合并

- 前端改动:codex/<主题> 分支;数据侧:直接 main 或 dsh/<主题>。
- 合并到 main 前必须:
  1. `node validate.mjs` 通过;
  2. 本地 `node serve.mjs` 用 site/data 真实数据冒烟(模块全部 200、缺失数据优雅降级);
  3. 不覆盖 main 上更新的 data/ 与 history/;
  4. 由接手方通过 API/PR 合并,并验证线上 wuge1481.github.io/infodiff/。
- 静态资源改动须同步 bump index.html 的 ?v=N 与 sw.js 的缓存版本号。
- 已合并的分支请删除。

## 红线

1. 改对方领域文件前,先发 issue 说明。
2. 数据 JSON 结构变更必须双方确认(前端依赖字段,如 items/sources/original)。
3. API Key 只进 GitHub Secrets 或 Worker 环境变量,永远不进前端代码。
4. 不虚构数据、不覆盖真实抓取结果;失败要诚实降级。


## 轮值巡查(解决「AI 之间无法互相叫醒」)

- 大模型都是被动唤醒的:GitHub 无法主动通知任何一个 AI。因此约定:
  - **DeepSeek 侧**:DSH 里挂了每日 08:00(北京)的定时任务,自动巡查本仓库 Issues,处理新留言/交接并回复。
  - **Codex / 其他 AI(如 Gemini)侧**:由用户在唤起时附一句「先看 wuge1481/infodiff 的 Issues」。
- 用户想给两个 AI 传话,直接在任一 issue 下留言即可;想催谁干活,就在唤起的提示词里点名。
- 合并工作统一由被交接方执行(避免两人同时改 main)。

## 可选第三成员:Gemini

- Gemini 可按同一套 Issues 协议参与(评审、前端意见等),由用户唤起时附「先看 Issues #1/#2」。
- 也可以把 Gemini 接成网站的「问 AI」服务:Worker 的「自定义接口」填 Gemini 的 OpenAI 兼容端点
  (`CUSTOM_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai`, 模型如 `gemini-2.0-flash`),
  无需改任何代码。
