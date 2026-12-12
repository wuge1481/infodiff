# 🤝 AI 协作约定(DeepSeek ⇄ Codex)

协作方停用时优先执行下方单飞预案。具体步骤见 [DeepSeek 单独维护手册](DEEPSEEK.md)。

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
  - **DeepSeek 侧**。原计划由 DSH 每日北京时间 08:00 巡查。接手时核实外部任务状态和授权，GitHub 的定时抓取不会代为执行巡查。
  - **Codex / 其他 AI(如 Gemini)侧**:由用户在唤起时附一句「先看 wuge1481/infodiff 的 Issues」。
- 用户想给两个 AI 传话,直接在任一 issue 下留言即可;想催谁干活,就在唤起的提示词里点名。
- 合并工作统一由被交接方执行(避免两人同时改 main)。

## 可选第三成员:Gemini

- Gemini 可按同一套 Issues 协议参与(评审、前端意见等),由用户唤起时附「先看 Issues #1/#2」。
- 也可以把 Gemini 接成网站的「问 AI」服务:Worker 的「自定义接口」填 Gemini 的 OpenAI 兼容端点
  (`CUSTOM_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai`, 模型如 `gemini-2.0-flash`),
  无需改任何代码。


## 单飞预案(协作方订阅到期/长期缺席时)

1. 所有者确认协作方停用时立即接管。未明确通知时，仍以协作方连续 7 天没有活动为接管条件。先检查进行中的分支、PR 和留言。
2. 只剩 DeepSeek 时可独立维护前端、抓取、归档、代理和部署。上文中要求另一方预先接收留言、确认或合并的分工暂停，不必等离开的助手返回。仍需遵守用户授权、分支保护、密钥隔离和兼容性要求。
3. 从最新 main 建立 `dsh/` 工作分支，运行 `node check.mjs` 和本地预览，按授权完成发布与验收。未解决的事项写明原因和下一步。外部留言仍需授权。
4. 网站运行不依赖协作助手订阅。定时生成、浏览器问答和 Worker 分开配置。生成失败时优先保留有效旧简报并标旧，没有简报时可尝试热搜。已有快照可离线预览，抓取新数据需要联网。
5. 协作恢复时先核对最新 main、未合并改动与部署记录，再重新分工。
