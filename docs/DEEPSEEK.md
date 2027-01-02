# DeepSeek 单独维护手册

[线上看板](https://wuge1481.github.io/infodiff/) · [更新与部署](https://github.com/wuge1481/infodiff/actions/workflows/update.yml) · [线上数据时间](https://wuge1481.github.io/infodiff/data/meta.json) · [待办](https://github.com/wuge1481/infodiff/issues) · [交接记录](HANDOFF.md)

**Steam 隐私。** 公开任务只保留商店与简报，旧开关需保持关闭。私人库独立更新失败时先看任务报告中的阶段，再查[维护说明](STEAM_PRIVATE.md)。回滚前保留公开过滤、v48 账号服务及表。不要索取绑定文件、用户账号、游戏清单或私密日志。

**排队与冲突。** 更新任务启动时取分支最新快照，避免沿用排队前的旧数据。若抓取期间另有提交，推送会停止，避免不同版本的代码与旧数据一起部署。请核对最新任务的提交、数据时间和来源明细，若无成功的后续任务，在 main 上重新执行更新工作流。不要强推。

职业和收入数据为独立的公开资料，见[口径与维护](WORK.md)。更新页面版本时一起检查 `site/plan.html` 和 `site/sw.js`。不要把私人计划接入问答、普通阅读备份或采集任务。优先以空白浏览器和虚构内容复测。

账号功能见[迁移和维护](ACCOUNT.md)。发布时加查 `site/account.html` 的脚本版本和缓存。账号服务单独部署，常规抓取和离线回归不需要用户口令、账号库或云端授权。正式站在用户选择后经专用 Pages 入口连接私有 Worker 与 D1。账号服务地址、账号页的连接许可和 `worker/account-pages/wrangler.jsonc` 中的生产地址应一致。网页代码部署不会发布这两个服务。服务异常时保留本机解锁和导出入口，勿重建已有账号库、清理用户数据或将流量转向其他服务。保持游客模式可用。勿把本机数据库、账号文件及本机 Worker 配置放进 `site/` 或提交到 Git。

## v50 硬件与主线同步

请从当前 `origin/main` 的干净副本接手，不将历史整理前的旧分支、离线包或数据快照合回。报价由 `extras.mjs` 在原有流程更新。在「口径与来源」看各渠道时间，查 [采集与恢复流程](HARDWARE.md#维护与独立运行)，运行 `node --test tests/hardware*.test.mjs`。单次采集异常先保留最近的可用历史。独立的核价 Worker 只在正式站按需工作。它失效时仍可看榜、用快照装机，不需变更账号服务或开通付费资源。

## v47 故障接管

无需等待 Codex、Gemini 或任一模型。准备好本机仓库、最新通过自检的整站包与[中断与接管指南](CONTINUITY.md)。原站不可用时先运行 `node check.mjs` 和 `node account-local.mjs` 验证公开快照。账号网关、静态托管、数据流程和问答分别检查。备用服务必须明确配置，严禁把生产账号库作为公共备份。

- 变更静态版本时同步核对 `index.html`、`account.html`、`screen.html`、`pair.html`、`plan.html` 和 `sw.js`。增量更新由 `extras.mjs` 在数据完成后写入离线清单，检查 `data/meta.json` 和 `data/offline.json` 的版本、数据标识和时间。清单不包含自身。
- 口令登录和两种扫码都要测试。运行 `node --test tests/account46.test.mjs tests/rescue47.test.mjs tests/careers47.test.mjs`。再用临时账号完整核对旧授权手机首次验证、重新确认、双向同步、撤销和离线恢复。测试结束删除临时账号，勿使用或记录用户账号。
- 新增职业按[逐项归类规则](WORK.md#专业与门槛)人工审阅。新名称先保留「先细分岗位」，不要根据薪资、专业关键词自动推断法律准入。

## 给新会话的接手指令

> 请独立维护 wuge1481/infodiff。Codex 和 Gemini 可能长期不可用。先读 AGENTS.md、docs/DEEPSEEK.md、docs/HANDOFF.md 和 docs/COLLABORATION.md，核对远端 main、最近部署、Issues 和未合并 PR。从最新 main 新建 dsh/ 分支，先跑 node check.mjs，再复现和修复问题。你可以独立处理前端、数据、定时任务、代理和发布验证。按仓库权限和用户授权操作，保留定时生成的数据。报告改动、测试、发布状态、仍需处理的风险和回退方法。

所有者确认其他助手停用时立即接管。无人明确通知时，沿用协作约定的 7 天缺席规则。单人期间可独立修复、测试和复核，不等待其他 AI 认领或批准。若分支保护要求其他人审批，交给仓库所有者处理。协作者回归时先同步最新提交和未完成任务。

## 先分清三件事

| 事项 | 由谁执行 | 需要保留的条件 |
| --- | --- | --- |
| 看板显示和定时更新 | GitHub Pages 托管 `site/`，Actions 依次运行 `fetch.mjs`、`extras.mjs`、`validate.mjs` 并部署 | 仓库、Actions、Pages、工作流写入及部署权限、可用信源。现有代码不调用 Codex 或 Gemini 来维护自身 |
| 生成简报、榜单及在线问答 | 抓取脚本、可选 Worker、浏览器分别配置 | 在线生成需要可用 API。停用协作助手时无需移除前端中的可选服务 |
| 看日志、写代码和修复 | 具备相应工具和仓库授权的 DeepSeek 会话或任务 | 能读写仓库、运行 Node 和 Git、查看 Actions。若仅能聊天，可产出补丁，执行和发布需要有权限的环境 |

协作约定提到 DSH 北京时间 08:00 的巡查。请在 DSH 核实任务是否启用、最近一次执行时间、是否可读写本仓库。仓库中的 `update.yml` 只负责数据和发布，不会唤醒维护助手或自动改代码。没有巡查记录时由所有者主动发起上面的接手指令。

## 第一次接管或收到故障报告

1. 查看 [提交](https://github.com/wuge1481/infodiff/commits/main/) 和 [PR](https://github.com/wuge1481/infodiff/pulls)。先检查工作区，保留别人尚未提交的修改。有 Git 历史时可从仓库根目录执行以下命令，分支名按任务改动。

```sh
git status -sb
git fetch origin main
git log -5 --oneline origin/main
git switch -c dsh/reader-fix origin/main
node check.mjs
node serve.mjs
```

2. 建议使用 Node.js 22 或更新版本，不需要安装 npm 包。`node check.mjs` 运行数据校验、全部回归测试和当前简报检查。测试只用临时副本、模拟响应和本机端口，包含仅 DeepSeek、无密钥、接口失败、Worker 自动选择和 PWA 缓存。非零退出时先看首个失败项。如需核对外部榜单，先看[每周同步与恢复](MODEL-ARCHIVE.md)及公开的 `data/series-updates.json`，单独重跑用 `node --test tests/updates34.test.mjs`。单跑接管演练可用 `node --test tests/continuity.test.mjs`。
3. 打开 [本地预览](http://127.0.0.1:8787/)，用 320 像素窄屏和电脑宽屏查看简报、新闻、热搜。检查日夜主题、历史日期、分类复制、收藏、问答和详情。结束预览用 Ctrl+C。直接解压备份可从第二步开始。
4. 对照最近一次 `update` 和 `deploy`，检查线上 `meta.json` 的 `updatedAt`、`newsCount`、`hotPlatforms`、`translation.untranslated`，再看 [简报](https://wuge1481.github.io/infodiff/data/digest.json) 的 `date`、`stale` 和内容条数。时间戳末尾 Z 表示 UTC，北京时间需加 8 小时。检查各来源的 `stale`，单凭任务成功或时间变新无法确定信源已恢复。

## 只保留 DeepSeek 时怎么配置

如果服务正常，不必因停订其他助手改设置。迁回 DeepSeek 时分三处检查，禁止把密钥值发到聊天、代码、日志或 Issues。

- **定时生成**。在 Actions 的 Secrets 核对 `DEEPSEEK_API_KEY` 是否可用。默认使用 `https://api.deepseek.com` 和代码指定的模型。纯 DeepSeek 配置下，通用覆盖项 `AI_API_KEY`、`AI_BASE_URL`、`AI_MODEL` 应留空。通用密钥优先于专用密钥，换回时请一并检查三项，避免单独切换地址。自定义端点失败不会自动改用另一家。若模型不可用，先核对供应商当前可用模型及 JSON 输出支持。
- **页面问答**。阅读设置可选本机检索或 DeepSeek。直连密钥默认只在当前页面使用，也可选择用独立口令加密保存，浏览器跨域受限时可选自有代理。页面设置不改变全站定时任务。旧浏览器若还选着已停用的服务，手动切换即可。
- **可选代理**。Worker 需要独立设置 `DEEPSEEK_API_KEY` 和允许的站点来源 `ALLOW_ORIGIN`。选择自动模式时优先 DeepSeek。用 `/providers` 核对服务名，获准后再用小请求验证 `/chat`、`/explain`。修改 `worker/worker.js` 后要在 Cloudflare 单独发布。Pages 部署不更新 Worker，代理失效时仍可切回本机检索。

### 简报的证据与分工

- `brief-pipeline.mjs` 先整理可用新闻与热榜链接，同一网址优先保留新闻编号。去掉常见跟踪参数后判重，同标题不同网址分别保留编号。只给模型标题、媒体名和可引用编号。
- 引文先列新闻。补充链接的标题还须与首条直接共享词语或连续汉字线索，不能借另一条补充链接间接关联。若删去不匹配的编号，只展示首条标题、待核提示和可对应的链接，收起模型的延伸解读。这只能减少误引。不同语言、别称和同词异事仍需人工核对。
- 默认由本地规则检查引用、重复内容和仅有热榜的条目，由已有模型撰写中文简报。无密钥、额度为零或模型不可用时沿用已有的规则稿和旧稿保护。独立问答服务不参与。
- 只有明确配置不同的审读模型才会多请求一次。线上可用 Actions 仓库变量 `AI_REVIEW_MODEL`，本机服务用 `LOCAL_AI_REVIEW_MODEL`。仅填原端点已支持的模型名，不填网址或凭据。只用 DeepSeek 单模型时留空即可。复核可能产生推理费用，未主动配置时不调用第二个模型。
- 审读模型只标记已有编号和规定的疑点类型，不能写简报、提供新链接或注入自由文本。复核与主编共享 `AI_CALL_LIMIT`，为主编预留一次请求。相同输入可复用上次复核结果。审读超时、格式错误或预算不足时继续使用本地规则。页面末尾按该次记录说明实际处理方式。模型输出的证据编号须存在于输入，不通过的条目不发布。程序检查不能替代人工查证。

### 新榜单的离线检查

#### v55 同档比较、智能体与中文

1. 从仓库根目录运行 `node --test tests/fair-index.test.mjs tests/evidence-rank.test.mjs tests/epoch-tasks.test.mjs`，再跑 `node validate.mjs` 与 `node check.mjs`。本地预览看 `#airank/fair`。分享链接里的型号和档位会保留，中文试卷不随链接分享。
2. 在更新任务中查「AI 同档与专项」以及 `evidence-rank.mjs` 输出。6 个 `fair*` 必须来自同一份 UnifyBench 聚合文件，哈希或评分协议变化先复核。7 个 `eff*` 各自要求同分类、同日、页数及数量完整。`epoch-tasks.mjs` 只取官方包中约定的 10 张 `run*` 内部评测。保持 Node.js 22 最新维护版本，不需安装依赖。5 个 `task*` 使用 Vals 的完整排名表。6 个 `zh*` 与 2 个 `tau*` 取 ReLE 同一提交。未覆盖配置请保留缺测提示。
3. 页面旧期、样例、来源回退或过期时不参与新对照。通常按数据日期 45 天，ReLE 按 90 天。失败保留最近的原日期与 stale 标记。当天只有新分表缺失时增量补抓，不重算旧榜、不新增模型调用。勿手填数据。来源与授权变化见 [SOURCES](../SOURCES.md)。
4. `node ops/check-fair.mjs` 需完整 Git 历史与公开 ReLE 源，复算固定的历史样本。前端摘要 `site/fair-audit.js` 与日常抓取独立。更新回测时先审阅输入日期、重复表、缺失项和并列，勿把当前评级套到过去。例行维护不需要 Codex、Gemini、登录或付费密钥。

#### v53 体验榜、性价比与经典版

1. 从仓库根目录运行 `node --test tests/v3-sources.test.mjs tests/consensus-v3.test.mjs tests/ai-value.test.mjs tests/ai-classic.test.mjs`，再运行 `node check.mjs`。用 `node serve.mjs` 预览。直接打开 `#airank/v3` 检查综合体验，再检查 `#airank/v3/daily`、`#airank/v3/dev` 和 `#airank/v3/equal`。日常中文缺中文体验、编程开发缺编程成绩时应进入观察名单。按[总榜说明](MODELS.md)核对来源中位数、维度覆盖与缺测原因。v2 抓取日志不能证明 v3 全部来源可用。
2. 检查 `site/data/airank.json` 的 `boards`。在 `lab-rank.mjs` 核对 `arenaDocument` 和 `arenaLongQuery`，分别取 [LMArena](https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset) 的 `document_style_control / overall`、`text_style_control / longer_query`。保留 CC BY 4.0 署名、原日期、推理档、区间及票数。遇到日期倒退或半页响应时，核对该榜是否保留原时间并标为沿用。缺少可用旧表时允许缺项。同日补抓只重试缺失或标旧的阅读榜。
3. 在 `model-rank.mjs` 核对 OpenRouter 的 `benchmarks.artificial_analysis.coding_agent_index`，入库键为 `aa_coding_agent_index`，数值字段为 `intelligence`。与其他 AA 专题共用模型接口和主路由去重，不能把批量路由重复计分，也不要拿工程指数补缺。仅缺该可选字段且尚无旧记录时，随下次模型接口读取再检查。无需配置新密钥或调用生成模型。
4. 用 `#airank/value` 切换用量、预算和阶梯价。检查同一路由的输入输出正价、报价采集日及冲突提示。超过 7 天、零价或缺价时不排名。核对导出中的用量、筛选条件和排除原因。能力分与估算月费分别核算。
5. 区分 `#airank/v2/classic` 的固定原版、`#airank/v2/original` 的当期原规则、`#airank/v2` 的 v52 口径和 `#airank/v1` 的共同对手得票率。经典版只从 [77d3266](https://github.com/wuge1481/infodiff/commit/77d326681dbfe798227870b4453a566c8e6afa7d) 提取 2026-12-28 的公开快照。在包含该提交的副本中运行 `node ops/ai-classic.mjs --check`，核对精简副本的复算结果。日常抓取不要覆盖固定快照。当期原规则移除替代来源，缺少有效 BenchLM 时保持缺项。
6. 回测为静态版本快照。在完整 Git 历史中用 `node ops/check-v3.mjs` 复算，默认截至 [e55a6b3](https://github.com/wuge1481/infodiff/commit/e55a6b34f0a0bf0c79bd6101b95ee92a92807ec0)。仅查看后续结果时可用 `node ops/check-v3.mjs --through=HEAD`。核对日期、共同型号、目标机构剔除和整表去重。不要把之后采集的成绩补入历史，也不要据此把某组权重称作最佳。

#### 旧版与其他数据

- `node ops/check-weights.mjs` 在本地分卷比较两种权重。标准分与旧版共同对手得票率的回算规则见[总榜说明](MODELS.md)。不要重写旧榜史料或为特定型号调权重。
- 在 `update` 的抓取日志搜「AI 总榜 v2」。用[计分依据](https://wuge1481.github.io/infodiff/#airank/v2/method)核对计分来源、各源日期、参照与入榜数，并抽查历史回看。即使 workflow 成功也要检查警告。BenchLM 旧综合及八个专题停止更新，保留旧版标识是预期行为。只向 [Source: BenchGecko](https://benchgecko.ai/) 的公开接口读取当前替代综合分，沿用旧版时不计票。若 5 源或更少，查状态码、分页和上游变更，勿强行改日期或权重。切勿将 BenchLM 个人复算的密钥或输出接入公开流程。
- `node --test tests/common37.test.mjs` 检查 v2 同源对照、共同评测数量、缺测和固定参赛者的名次变化。搜索和切换组合不会改变原 v1、v2。
- [地区职业与年鉴](PAY.md)由同一更新流程每周检查，用 `python pay/collect.py --due` 查看是否到期。失败时先看[目录](https://wuge1481.github.io/infodiff/#careers/regions)与工作流日志。同年修订、未识别版式和可疑分位数需核实。未安装 Python 或缺少读取器时可继续使用已发布的档案。维护时先运行 `node --test tests/pay37.test.mjs tests/atlas37.test.mjs`。私人计划保持独立。
- `node ops/audit-history.mjs` 只在可信的本地 Git 副本执行。对命中项私下核实，禁止贴出未脱敏内容。具体限制见[安全说明](../SECURITY.md)。

## 常见故障和修复入口

| 现象 | 首查位置与处置 |
| --- | --- |
| 页面空白、手机仍显示旧版 | 看浏览器控制台和模块请求。核对 `site/index.html`、`app.js` 的版本化导入、`sw.js` 预缓存清单和缓存名、`manifest.webmanifest` 图标路径。发新版时同步递增相关版本。用新窗口比对，再关闭旧窗口重开 |
| 界面、分类或复制异常 | 先查 `site/app.js` 路由和 `data.js` 的加载，再查 `brief.js`、`feeds.js`、`discover.js`。样式在 `styles.css`，问答在 `assistant.js`。模块清单见 [README](../README.md) |
| 新闻变少、热搜或天气不变 | 查 `config.mjs` 与 `fetch.mjs` 的信源和日志，比较近期记录。确认是抓取失败、旧数据沿用还是过滤规则变化。译文按相同原文复用，见 `translation.mjs` |
| 简报沿用旧版、空白或无日期 | 查 API 配置、响应格式和 `generateDigest`。无凭据或模型失败时，有新材料才按规则组织简报和日榜，查看 method 字段。必要时沿用有明确日期的旧版，没有可读简报时首页会尝试热搜。还要检查模型返回的条目经过标题过滤后是否为空。若为空，自检报错，修复前保留最近有效简报及原日期，不能伪造当日内容 |
| 跨日归档错位 | 检查 `archive.mjs`、`site/history/index.json` 和对应目录内的日期。北京时间 00:00 至 01:59 补跑的日榜可属于前一天，简报按生成日归档。用完整 Git 历史核验原件，`retro` 只补指定日期日榜 |
| 工作流停滞或部署后仍是旧数据 | 分开查看抓取、校验、提交、上传和部署各步骤。推送冲突可能采用远端快照。核对分支、Pages 来源、权限和线上时间，再判断是否需要手动执行一次正常更新。勿反复触发付费调用 |

## v40 复核

- 工资报告如有多个年份，核对正文调查期、说明页与表题，不能一律减一年。可用 `python -B pay/collect.py --dry-run --force` 跨网核对，禁止用另一台机器的成功状态替换正式记录。平均工资只作参考。
- 新番榜先查 `ratings.mal.snapshot` 的日期和数量，核对 `match=snapshot`、作品 ID 与评分人数。若档案变更列名或无法确认版本，保留原站链接及 Jikan 记录，勿按收藏人数补票数。测试见 `tests/snapshot40.test.mjs`。
- 复用旧简报时也要检查展示标题。`BREAKING` 仅在原文有独立快讯前缀时修正，不能替换正文中的动词。

## v39 新增检查

- 题库和答卷说明见 [LEARN.md](LEARN.md)。排查进度先读旧键和浏览器写入提示，提醒备份。不要索取用户私有答卷，也不要清空网站存储。
- 主站和[官方补充](PAY.md)分开记状态。在装好 `pay/requirements.txt` 的环境中运行 `python -B -m unittest discover -s pay -p "test_*.py"`。只提交审核后的增量，不拿本地网络结果覆盖生产记录。
- 简报漏译检查 `brief-language.mjs`、`brief-pipeline.mjs` 和 `meta.translation`，原文证据不得被译文替代。新番外站无分时看 `anime.json` 的 `ratings` 和各源日期，避免把未知人数和未开播作品计入排名。
- 换资源版本还要检查 CSS 中的底图链接和 `sw.js`。用新环境先在线打开首页，等待离线缓存就绪，关闭页面后断网，直接开 `#globe` 核验。

## 发布、回退和备份

- 做小范围修改并补回归测试。再跑 `node check.mjs`，预览后核对 `git diff --check` 和 `git diff --stat origin/main`。提交前重新获取 main，按文件检查差异，尤其留意自动更新的 `site/data/` 和 `site/history/`。改数据结构时同步核对所有消费者及旧数据兼容性。
- 有发布授权时按分支规则合并。当前每次推送 main 都会触发抓取和部署，包括纯文档更新。检查任务、页面、数据时间及受影响功能后记录提交和结果。若只授权本地修改，就交付补丁并说明未上线。
- 有问题时，从最新 main 新建修复分支。纯代码提交可用 `git revert <故障提交>` 生成反向提交。若混有数据或后续修改，先用 `git show <提交> -- <文件>` 定位，只反向修改出错部分。前端回退要再升缓存版本。复测后按原权限发布，禁止用旧整站覆盖新数据。Worker 需独立回退并复核。
- 确认当前分支是已同步的 main，再用 `git archive --format=zip --output=../infodiff.zip HEAD` 备份源码和站点。完整历史可用 `git bundle create ../infodiff.bundle main HEAD` 备份，在仓库内执行 `git bundle verify ../infodiff.bundle` 检查。恢复时进入备份文件所在目录，运行 `git clone --branch main infodiff.bundle infodiff-restored`，再进入新目录运行 `node check.mjs`。明确指定 main 可兼容缺少默认分支指针的旧包。恢复后的 origin 指向本地文件，重新连接线上仓库前先核对远端地址和提交差异。
- 压缩包与 bundle 不含托管平台的 Secrets、授权、DSH 巡查任务或浏览器收藏，恢复发布前由所有者在新环境重新配置。
- 网络或平台不可用时使用 `node serve.mjs` 阅读随附数据。抓取新内容需要联网，`node fetch.mjs` 会写入数据并可能调用收费 API，应在独立副本中按授权运行。若 Actions 不可用请参照 [自托管](SELF_HOST.md) 运行定时更新、备份与恢复。迁移站点时核对 Worker 的 `DATA_BASE`、允许来源及 Pages 地址。
