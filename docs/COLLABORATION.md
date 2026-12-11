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
