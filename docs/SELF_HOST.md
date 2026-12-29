# 独立运行与恢复

一个可运行的副本只需要仓库源码、公开的 `site/` 快照和 Node.js 22。没有 Git、协作助手或模型账号也可以阅读和定时更新。新闻和天气仍需访问各自的网络来源。完全断网时请保留本地快照。

账号、离线公开包、服务商不可用和跨设备接管见[中断与接管指南](CONTINUITY.md)。需要已有本机共享账号和更新后的资料在同一地址使用时，运行 `node account-local.mjs --current`。它在启动前检查同一 `INFODIFF_HOME` 的公开工作区，账号数据库仍保存在用户目录中。默认 `node account-local.mjs` 始终用随包快照，不需要联网。普通 `self-host.mjs` 只提供公开站点和浏览器本机账号。

## 第一次启动

在仓库根目录运行下列命令，Windows PowerShell 与 Linux 相同。

```sh
node self-host.mjs start
```

打开 [本机看板](http://127.0.0.1:8787/)。首次启动先使用随包资料，从下一个计划时间起抓取。想马上刷新可在另一终端执行 `node self-host.mjs refresh`。启动会替换工作区的静态界面文件，保留已有数据和历史。旧工作区或备份如果缺少通识、新番、福利文件，会从随包快照补齐。用 Ctrl+C 停止服务，尽量避免在刷新时强制中断。

| 命令 | 行为 |
| --- | --- |
| `node self-host.mjs serve` | 只读页面服务，不启动计划任务。准备工作区时会复制界面和已有数据 |
| `node self-host.mjs start` | 运行服务和计划任务。无需另配 cron |
| `node self-host.mjs refresh` | 立即在临时副本抓取新闻等主数据、AI 福利和新番，补充索引，校验后备份原数据并切换。无需先启动页面服务 |
| `node self-host.mjs backup` | 创建手动备份并输出路径 |
| `node self-host.mjs restore "备份文件路径"` | 校验并恢复数据和历史，搭配当前可信版本的界面 |
| `node self-host.mjs export "新目录"` | 导出可直接托管的纯静态目录。上级目录须存在，目标目录不能已存在 |
| `node check.mjs` | 核对源码随包快照及离线回归。不会检查独立服务中另外刷新的数据 |

这些命令默认使用当前用户目录下的 `.infodiff` 专用工作区，其中 `current/` 是当前公开站点，`backups/` 是备份，不能把整个工作区公开托管。首次指定另一工作区时应使用空目录。仓库工作流仍直接在源目录运行 `node fetch.mjs`、`node extras.mjs` 和 `node validate.mjs`，不要对同一套资料同时运行两种维护方式。

### 定时任务

默认使用北京时间 07:30、12:30、19:00、23:30、次日 00:30。每轮结束后计算下一个时刻，过期时段不连续补跑。机器休眠和停机会影响更新，夜间至少保留 21:00 到次日 01:59 之间的一个时刻，以便执行当天归档和日榜。

| 变量 | 默认值与用途 |
| --- | --- |
| `INFODIFF_HOME` | `~/.infodiff`，专用工作区 |
| `INFODIFF_HOST` | `127.0.0.1`，仅本机访问。手动改为对外地址前请自行设置访问控制和 HTTPS |
| `INFODIFF_PORT` | `8787` |
| `INFODIFF_SCHEDULE` | 用英文逗号分隔的北京时间，例如 `08:00,13:00,22:00`，最多 12 项 |

如需登录后自动启动，先停止手动运行的服务。安装脚本默认只预览，安装选项将注册当前用户的自启动任务。不要将密钥写入脚本或服务文件。

**Windows** 使用 PowerShell。注册后下次登录启动，也可以手动启动任务。服务可能受设备的任务计划权限限制。

```powershell
.\ops\windows-start.ps1
.\ops\windows-start.ps1 -Install
Start-ScheduledTask -TaskName InfoDiff-Reader
```

撤销时先执行 `Stop-ScheduledTask -TaskName InfoDiff-Reader`，再执行 `Unregister-ScheduledTask -TaskName InfoDiff-Reader`。

**Linux** 使用当前用户的 systemd 实例。安装后立即启动，用户退出后的运行取决于系统会话配置。

```sh
node ops/linux-start.mjs
node ops/linux-start.mjs --install
systemctl --user status infodiff-reader.service
```

停用命令为 `systemctl --user disable --now infodiff-reader.service`。移动仓库前须同步变更服务中的绝对路径。若设备没有 systemd，可在 NAS 任务计划器中按上述时刻执行 `node /仓库完整路径/self-host.mjs refresh`，网页使用 `serve` 命令独立运行。

## 没有 AI 或仅保留一项服务

通识课每满 7 天由 `fetch.mjs` 在主内容生成后尝试补题，和简报共用 `AI_CALL_LIMIT`。无需再排一个 `learn-update.mjs` 任务。离线、关闭模型或限额用完时可继续阅读已有题库。福利和新番抓取脚本在自托管环境中不接收问答或模型凭据。

**规则模式**。不配置密钥即可使用，也可以把 `AI_CALL_LIMIT` 设为 `0`。每轮只采用未标旧的新闻和热搜，按标题相似度聚类、提取关键词，优先展示多来源话题。摘要附原文链接，不推断真实性、不编造重要性分数、不调用问答模型。它会更新简报，夜间也会更新日榜。全部信源中断时沿用旧结果并标识。已有同日或更新的模型稿不会被规则稿覆盖。周榜、月榜、长篇事件分析和游戏简报仍需模型，未更新时请核对日期。规则模式仍可能使用原有在线翻译。

**DeepSeek**。在运行环境中安全注入 `DEEPSEEK_API_KEY`，清除通用的 `AI_BASE_URL`、`AI_API_KEY` 与本地模型配置。自定义云端兼容服务须分别提供 `AI_BASE_URL`、`AI_MODEL` 和 `AI_API_KEY`。不沿用其他厂商的专用密钥，不跟随含凭据的跳转。

**本地模型**。提前下载模型并在同一台主机上启动本地兼容服务。使用已安装的模型标识。此方式面向后台生成，不会把远程 API 密钥传给本地进程。不要选择需要转发到云端的模型或地址。

```powershell
$env:LOCAL_AI = "ollama"
$env:LOCAL_AI_MODEL = "你的本地模型名称"
node self-host.mjs refresh
```

```sh
LOCAL_AI=lmstudio LOCAL_AI_MODEL="你的本地模型名称" node self-host.mjs refresh
```

- [Ollama](https://docs.ollama.com/api/openai-compatibility) 默认端口 11434，[LM Studio](https://lmstudio.ai/docs/developer/openai-compat) 默认端口 1234。仅支持 127.0.0.1 的 `/v1/chat/completions` 接口，可用 `LOCAL_AI_PORT` 改端口。使用无需认证的独立本机服务并限制监听范围。端口不合法、未填模型或服务中断时不会自动改用付费云端。
- 本地模型需支持足够的上下文并按提示输出 JSON。后台调用 120 秒超时。若坚持纯本机推理，也请在模型服务中检查是否启用了云模型、联网工具或外部转发。本地服务与浏览器阅读设置相互独立。
- `AI_CALL_LIMIT` 默认每轮抓取最多 16 次生成请求，允许 0 至 100 的整数，非法值按零处理。失败请求也计数。该参数只限制抓取过程，无法限制其他进程、Worker 或浏览器问答，不能等同于供应商的费用限制。仍建议在供应商侧设置预算。
- 观察 `data/meta.json` 的 `ai` 摘要。字段 `mode` 是当前配置方式，`calls`、`limit`、`failed`、`blocked` 分别统计请求、上限、传输或解析失败、因限额拦截的次数。它不记录凭据、模型地址或问题。最终内容以简报和日榜的 `method` 以及实际日期为准。
- 任何拟公开的 AI 输出都应核对来源。不要把他人的密钥、私人聊天记录、访问令牌或 Cookie 放进站点内容、备份及公开 Issues。

## Docker 与 NAS

在支持 [Docker Compose](https://docs.docker.com/compose/gettingstarted/) 的机器上，从仓库根目录执行以下命令。首次构建需要获取 Node 基础镜像。

```sh
docker compose up -d --build
docker compose ps
docker compose logs --tail 40 reader
docker compose exec reader node self-host.mjs refresh
docker compose exec reader node self-host.mjs backup
```

打开 [本机看板](http://127.0.0.1:8787/)。容器默认非特权账户，根文件系统只读，状态位于命名卷 `reader-data` 中的 `/state`。宿主只映射到本机端口，默认关闭付费调用。NAS 上建议在设备自身反向代理中指向 127.0.0.1:8787 并启用认证和 HTTPS。容器中的 127.0.0.1 指容器自身，宿主的本地模型优先采用原生 Node 方式运行。

`docker compose down` 会停掉服务，保留命名卷。不要附加删除数据卷的选项。更新源码后再次运行构建命令即可。可用 `docker compose cp reader:/state/backups ./reader-backups` 把备份复制到宿主机，再妥善保管。

## 备份和迁移

刷新替换数据前自动保留上一版，最多七份。手动备份不自动清理。备份文件只包含 `data/` 与 `history/` 中的公开 JSON，单份解压上限 128 MiB。包含 SHA-256 完整性检查，不能据此信任陌生人提供的文件。请另外保留可信版本的源码、私下保存的配置与凭据。浏览器收藏、阅读偏好和问答记录不在服务器备份里。备份、恢复与导出都会清除旧版 Steam 个人库。旧开关不再生效，已生成的旧备份须另外保管。正式站的[私人游戏库](STEAM_PRIVATE.md)仅供已绑定账号在线查看，不会复制到自托管数据。

恢复演练建议先执行 `node self-host.mjs backup`，然后在新终端把 `INFODIFF_HOME` 指向另一个空目录，运行 `node self-host.mjs restore "完整备份文件名"`，用另一个端口执行 `node self-host.mjs serve` 检查简报、历史和站点版本。也可用 `node --test tests/self-host.test.mjs` 自动演练刷新失败、恢复、导出和本机访问。请把至少一份备份保存在另一台设备。

校验或抓取失败时会保留当前版本。突然断电可能留下 `update.lock`。确认没有任何刷新、恢复或导出进程后，可移走该锁并重新启动。搬运数据时若发现损坏目录，恢复程序会保留副本供人工检查。系统正确启动后可检查工作区里中断操作留下的 `stage-*` 目录，避免遗失尚未导出的数据。

### 移到其他托管平台

1. 执行 `node self-host.mjs export ../reader-public`，选择一个不存在的目标目录。导出后静态内容不会自己更新，后续刷新需再次导出并部署。
2. [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site) 可在自有仓库中将 Pages 来源设为 GitHub Actions，使用本项目已有工作流并授予必要权限。若只托管导出内容，发布目录应包含 `index.html`、`sw.js`、`data/`、`history/` 及静态资源。切勿发布仓库或自托管工作区根目录。
3. [Cloudflare Pages](https://developers.cloudflare.com/pages/get-started/direct-upload/) 可将导出目录直接上传到新的 Direct Upload 项目，也可以在自有部署环境中使用 `wrangler pages deploy ../reader-public`。部分功能依赖 HTTPS，文件相对路径应保持原状。公开修改版时请同步提供相应源码的获取方式。
4. 使用可选问答 Worker 时独立部署 `worker/worker.js`。在服务端设置 `DATA_BASE=https://example.org/my-reader/data` 和 `ALLOW_ORIGIN=https://example.org`。前者包含数据目录，后者只含来源，可用英文逗号列出多个可信来源。省略来源时取数据地址的来源。未设置数据地址时读取原站公开数据，请在迁移时主动更换。配置独立 `WORKER_ACCESS_TOKEN`、模型密钥和按需限流绑定，勿将这些值写入网页。
5. 重新打开新站点，验证首页、离线重载、本机问答和数据更新时间，确认没有误用旧站点的代理。可选的[意见反馈服务](FEEDBACK.md)也要单独配置。
