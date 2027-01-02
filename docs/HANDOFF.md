# 每日信息差 · 项目交接

[线上看板](https://wuge1481.github.io/infodiff/) · [代码](https://github.com/wuge1481/infodiff) · [部署记录](https://github.com/wuge1481/infodiff/actions) · [协作留言](https://github.com/wuge1481/infodiff/issues)

## 2027-01-02 · 同档比较、智能体任务与中文能力（资源版本 55）

- 从 `64d91f2` 开启 `codex/v55-ai-evidence`，[在 #4 协调](https://github.com/wuge1481/infodiff/issues/4#issuecomment-8305878476)后开发。已快进同步 `5b6faaf` 的定时数据。未手改发布数据、历史快照或工作流。若仅回退前端，优先使用明确的 `#airank/v3` 或 `#airank/v2/classic`。
- 新用户默认 [同档比较](https://wuge1481.github.io/infodiff/#airank/fair)，原有偏好、v1、v2、v3、性价比与经典日保留。新接入 [同档原表](https://wuge1481.github.io/infodiff/#airank/fair/raw)、[智能体](https://wuge1481.github.io/infodiff/#airank/fair/agents)、[中文能力](https://wuge1481.github.io/infodiff/#airank/fair/chinese)与[历史回测](https://wuge1481.github.io/infodiff/#airank/fair/history)。请按 [MODELS](MODELS.md) 和[独立维护手册](DEEPSEEK.md)核对任务、档位、工具、日期、来源和数据缺口。
- 本地用实际公开表复算，并测试三种浏览器引擎、窄屏、导出、中文答卷隐私、资源离线和旧版切换。没有实体手机验证。未能验证不同厂商的实际推理预算完全相同。外部源的同档历史不足以逐日重建新榜。正式合并、抓取和发布结果见 #4 交接。

## 2027-01-02 · AI 体验总榜、经典版与性价比（资源版本 53）

- 后续显示修正使用 `codex/v53-ai-readability` 和静态资源版本 54。窄屏八维标签沿用对应色块的前景色，等权方案保留 87.5% 等实际覆盖率。两次发布使用相同的 v3 计分规则和回测记录。
- 从 `e55a6b3` 建立 `codex/v53-ai-experience`，已在 [#4 协调](https://github.com/wuge1481/infodiff/issues/4#issuecomment-8304892870)。[v3](https://wuge1481.github.io/infodiff/#airank/v3) 为未保存偏好的默认入口。切换四组权重可查看八维分数、配置、原分、缺测与对照。新增 LMArena 文档、长提问偏好及 OpenRouter 收录的 AA 编程智能体指数。沿用原定时流程，缺测不补分。
- 选择 v2 直接打开 [2026-12-28 经典版](https://wuge1481.github.io/infodiff/#airank/v2/classic)，从 `77d3266` 提取公开证据并随站点缓存。原版 44 个参照、34 款入榜。运行 `node ops/ai-classic.mjs --check` 对照当日代码。另保留 [原规则看本期](https://wuge1481.github.io/infodiff/#airank/v2/original)、v52 本期链接、最近旧六源与 v1。历史页面独立于当日网络请求。
- [性价比](https://wuge1481.github.io/infodiff/#airank/value) 按综合体验分和同路由文本 API 估算月费独立排序。用量与预算在当前页面核算。完整 Git 历史中运行 `node ops/check-v3.mjs` 复核静态回测，限制与结果见[榜单文档](MODELS.md#回测如何解读)。v2 在这批留出样本上同序率更高。不要把 20 天的回测外推到全年，也不要把新表灌入旧快照。
- 本地验证包括 `node validate.mjs`、`node check.mjs`、146 个缓存资源、经典版原始分数、跨期对比链接、JSON 下载、断网回看和 Edge、Firefox、WebKit 响应式预演。尚未验证实体手机。线上首轮抓取及发布结果见 #4 交接。

## 2027-01-02 · AI 总榜与 BenchLM（资源版本 52）

- 从 `780f9a8` 建立 `codex/v52-ai-sources`，已在 [#4 协调](https://github.com/wuge1481/infodiff/issues/4#issuecomment-8303864176)。旧公开导出已返回 410，停止请求并保留原有署名、日期、原分与旧版标记。新版提供[官方嵌入](https://wuge1481.github.io/infodiff/benchlm.html)和[最近完整六源回看](https://wuge1481.github.io/infodiff/#airank/v2/previous)。公开流程不接收个人授权数据。
- [Source: BenchGecko](https://benchgecko.ai/) 使用现有 `boards` 的 `benchGecko` 键。每期与 BenchLM 至多取一个，v2 默认、权重、分档及门槛维持不变。记分与历史按真实来源键区分。单源失效、样本较上期减少超过 25% 或无可比排名时会输出 Actions 警告。详见[榜单说明](MODELS.md)。
- 本地 `node validate.mjs`、`node check.mjs`、`node serve.mjs` 的静态资源、跨浏览器预演及离线恢复已核对。个人复算使用合成样本和既有授权快照做离线验证，未使用真实个人密钥。上线版本、正式抓取与复核结果见 [#4](https://github.com/wuge1481/infodiff/issues/4)。

## 2026-12-29 · v50 上线复核与装机修正（资源版本 51）

- `codex/v50-hardware` 首版 [e1a7144](https://github.com/wuge1481/infodiff/commit/e1a71442ebf52e1bead31c6d629915fb187ad9c3)，数据 [1ab0118](https://github.com/wuge1481/infodiff/commit/1ab011819f75d26beaa558243b64c17be3cb0618)。[发布和更新](https://github.com/wuge1481/infodiff/actions/runs/52504370844)、[离线回归](https://github.com/wuge1481/infodiff/actions/runs/52504370729)成功。正式抓取 1,324 款，三种浏览器访客查榜、核价、装机和公开商店均正常。实测 144 个线上文件与发布版本一致。
- 同轮手动装机复核发现外接机械硬盘可能使系统误判已有内置系统盘。修正外接存储的检查、预算分类和选件筛选。导入时拦截可识别的错配链接。核价显示各来源分项，京东价不增加款数，单件未核到时明确显示沿用快照。已保存的 v50 清单仍可导入，计价按新口径重算。
- 无需重发 Worker 或修改数据格式。本轮修正后的最终提交与线上复核见 [#4](https://github.com/wuge1481/infodiff/issues/4)。

## 2026-12-29 · v50 硬件选购、装机与精简导航

- 从已整理的 `origin/main` 数据提交 `8c58973` 新建 `codex/v50-hardware`。[开工留言](https://github.com/wuge1481/infodiff/issues/4#issuecomment-8180615893)。**已有仓库请从当前主线重新同步，保留尚未提交的代码差异并单独复核。不要把整理前的提交、旧数据目录或旧部署包合回来。** 保护规则已恢复。最终代码提交、正式抓取和发布结果见 [#4](https://github.com/wuge1481/infodiff/issues/4)。
- 访客入口 [榜单](https://wuge1481.github.io/infodiff/#rankings) · [工具](https://wuge1481.github.io/infodiff/#tools) · [硬件](https://wuge1481.github.io/infodiff/#hardware) · [模拟装机](https://wuge1481.github.io/infodiff/#hardware/build)。精简导航默认五组，可在「全部 → 自定导航」切换。保留旧路由、样式、商店和游戏简报。硬件资源按需读取，清单只在当前标签页，请导出后再刷新。
- `hardware-sources.mjs` 和 `hardware-update.mjs` 由原有 `extras.mjs` 调用。首批有 16 类商品，评测分与单项参数分开，三种报价各自留存。来源、采样、历史版本、回补、统计和故障接管见[硬件说明](HARDWARE.md)。评测表和原榜分路中断时下一轮一起重试。不要把缺少依据的折溢价、装机兼容性或商家实际成交价视为已验证。
- 正式站按需核价由 `price-worker/` 独立部署，缓存 15 分钟。无账号绑定，不读清单，服务或单款缺失继续显示带日期的定时快照。主线发布不会重发该服务。未调整账号服务和问答服务。
- 本地已验证静态资源、离线清单、Edge / Firefox / WebKit 访客查榜、装机导出和导入、切换导航及停服后重新打开。浏览器核价回归含受控的变价和失败场景。上线另测真实核价。未逐件验证实物、运费、商家库存、登录优惠、厂商 BIOS 支持或所有真机。

## 2026-12-29 · v49 游戏简报中断保护

- 同一轮 `codex/v48-private-library`。v48 代码 `0b6ca4d`、数据 `c346e1d`。[正式更新](https://github.com/wuge1481/infodiff/actions/runs/52472317774)的商店数据完整，私人更新独立成功，但本轮四次模型请求都失败，公开游戏简报为空。
- v49 为同一轮发布复核的修正。`steam.mjs` 与 `site/steam-facts.js` 在模型不可用时整理带来源的游戏简报，与模型结果分开，保留原时间并允许后续重试。只改公共简报与静态缓存，不变更账号服务、数据库结构、凭据或定时计划。详见[维护手册](STEAM_PRIVATE.md)以及 #4 的实测结果。

## 2026-12-29 · v48 公开商店与私人游戏库分离

- 分支 `codex/v48-private-library`，数据基线 `8f2742e`，[协调留言](https://github.com/wuge1481/infodiff/issues/4#issuecomment-8177241900)。先关闭旧公开变量并复核正式快照。商店和游戏简报保留。公开抓取、旧版缓存读取和自托管导出统一过滤个人库。旧 Git 历史及站外副本不在本次变更内。
- [绑定、维护和回退](STEAM_PRIVATE.md)。私人库复用更新工作流，独立投递密文，账号服务新增单份专用记录。先升级数据库和账号服务，再发新版。不要把真实绑定文件用于测试或交接。
- 本地 `node check.mjs` 421 项、薪酬 Python 47 项通过。用虚构数据验证 Edge、Firefox、WebKit 的绑定、扫码跨端、搜索、更新、撤销、改密和断开。线上复核见 #4 后续交接。首次实际绑定由本人在自己的浏览器完成。

## 2026-12-29 · v47 手机确认电脑、独立运行和职业准入

分支 `codex/v47-device-careers` 基于 `b57798d`。[协调扫码和职业](https://github.com/wuge1481/infodiff/issues/4#issuecomment-8174856511) · [补充接管方案](https://github.com/wuge1481/infodiff/issues/4#issuecomment-8175302460) · [账号说明](ACCOUNT.md) · [中断与接管](CONTINUITY.md) · [职业口径](WORK.md#专业与门槛)。正式部署结果与提交见 [#4](https://github.com/wuge1481/infodiff/issues/4)。

- 电脑未登录可显示短时码。手机在已登录的账号中心点「扫一扫 · 确认新电脑」，核对两端数字后在手机确认。口令登录可直接确认，旧扫码登录首次需在手机核验一次独立口令。权限只在该扫码授权内有效。新电脑不会自动继承批准、改密或管理权限。保留电脑确认手机、单设备撤销，增设全部撤销。已完成的授权分别管理。
- `worker/account.sql` 从 `-- v47.` 起是增量。先核对专用库，执行两表、两索引、四触发器，再更新私有账号 Worker，最后发布页面。保留 v46 接口。账号网关、问答及社区服务、抓取频率未变。页面阻止被嵌入后启动私人功能。二维码不作截图或日志留存。用虚构资料验证，完成后清除测试账号。
- `extras.mjs` 随已有流程生成 `data/offline.json`。浏览器在账号页 `#offline` 主动保存，先检查网页缓存，再逐项校验公开数据，失败保持旧包。更新静态版本后核对五个 HTML 入口及 Service Worker。个人资料需另导出加密账号，离线包不含用户记录。`ops/rescue-kit.py` 只打包已发布提交。`standby.mjs` 默认关闭，仅用于另行授权的独立 HTTPS 部署，无生产库迁移。
- 独立站启动、恢复与导出保留快照原文。离线清单从当前 `index.html` 读取网页版本，保留旧档案的数据标记。只有重新抓取时才改写发布信息。升级后用旧备份验证重启和导出，不要为修复版本号直接修改归档。
- 专业页 `#careers/majors` 收录当期归一后 1,419 项、348 个专业与方向，46 份核对资料。职业说明也覆盖历史独有名称与三类公共岗位。筛选不改变原表名次。专业为参考方向，招飞样本按批次查看，不据此承诺报考资格。
- 本机用虚构账号验证双向扫码、口令核验与重复确认、拒绝、授权失效、同步和导出恢复。模拟账号服务 402、503 和静态服务停止，Edge 断网及 WebKit 关站后访问未打开过的栏目，校验失败保留旧包。自托管接管使用本机模拟反代与 SQLite 演练。未操作真实个人记录，未在公网部署备用服务，未测试实体手机摄像头及各类内嵌浏览器。

## 2026-12-29 · v46 电脑确认、手机扫码接续

分支 `codex/v46-qr-signin` 基于 `99d4fcd`。[协调记录](https://github.com/wuge1481/infodiff/issues/4#issuecomment-8173871006) · [账号中心](https://wuge1481.github.io/infodiff/account.html) · [电脑和手机共用的扫码入口](https://wuge1481.github.io/infodiff/pair.html) · [使用、撤销与部署](ACCOUNT.md#扫码登录)。

- 已开启云端同步的口令登录设备可发码。手机可用站内相机或系统相机，双方核对 6 位数字后由原设备确认。二维码 3 分钟有效。手机只获得该设备的限时读写授权。保留旧账号、原编号口令、本机副本和游客入口。扫码不会自动合并手机游客记录。
- `worker/account.sql` 末尾是增量结构，先应用到原账号专用 D1，再部署同一个私有账号 Worker，最后发布主站。沿用现有 Pages 入口、来源、限流和日志配置，无需改问答或社区服务。授权失效、撤销和本地副本的区别见 [隐私说明](../PRIVACY.md)。禁发有效二维码、凭证、核对码或账号信息。
- `site/pair-entry.js` 处理系统相机复用标签页的情况。`site/account-scope.js` 分开存放扫码和口令票据，防止旧页误清理。慢网首次更新时，扫码成功页等旧离线缓存退出再跳转。改页面时一并更新 `pair.html`、`pair.css`、模块版本和 `sw.js`。第三方库在 `site/vendor/`。
- 先跑 `node check.mjs` 和 `python -B -X utf8 -m unittest discover -s pay -p "test_*.py" -q`。配对、数据库升级与旧版兼容回归在 `tests/account46.test.mjs` 等文件。离线演练的子进程固定到北京时间 21 点半，以便白天也会生成检查所需的日榜，未改正式时段。
- 用虚构账号在本机 Workers 运行环境和隔离浏览器验证。包括模拟相机读码、WebKit 手机视口、Firefox 网络回执丢失、取消与撤销、双向同步，以及从 v45 缓存慢速升级。尚未实测实体手机镜头。发布与线上复核结果见 [#4](https://github.com/wuge1481/infodiff/issues/4)。

## 2026-12-28 · v45 发布跟进

`codex/v45-public-input` 基于 `f8aefc8`。[本次协调](https://github.com/wuge1481/infodiff/issues/4#issuecomment-8152305864)。两轮正式抓取在提交数据前停止，旧站点继续服务。用相同的硬件订阅响应对比，发现一条外部新闻的链接会触发检查。隔离后由同批安全候选递补，仍选入 18 条新闻。

- `fetch.mjs`、`rss.mjs`、`public-safety.mjs` 在翻译和简报前检查新闻、热榜与补查题录。仅记录被隔离的候选数量。若检出本轮实际配置，仍须停止发布。保留对完整公开目录、压缩档和历史文件的最终检查。
- `node --test tests/public-safety.test.mjs tests/continuity.test.mjs` 覆盖补位、真实配置拦截和离线演练。无需递增缓存版本，本次只修复采集流程。回退时不要绕过最终检查，也不要手工推送未验收的数据。

## 2026-12-28 · v45 弱网下的本机保存和同步状态

延续 v44，基于 `38f01da` 和正式数据 `0dc9231`，分支 `codex/v45-account-reconnect`。本次只调整前端与回归，不重发云端服务。见[账号中心](https://wuge1481.github.io/infodiff/account.html#learn)和[账号说明](ACCOUNT.md)。

- `site/account-session.js` 在等待服务时单独提交本机加密改动。收到回复后核对基线和版本，再合并请求期间的操作。临时网络故障会短暂重试。拒绝登录、限流和容量错误不会触发快速重试。
- `site/account-api.js` 对不确定的上传结果做只读确认。通识课与阅读设置区分本机保存、等待上传和云端确认。用虚构资料复测慢响应、上传中撤销、断网重连及两个浏览器同时编辑。对应测试在 `tests/account43.test.mjs`。
- 旧缓存首次安装新版资源时，账号页可能短时显示上个版本。保留网站数据，稍后从看板返回账号页即可。不要要求用户清空浏览器、复制管理凭证或重新创建账号。回退时保留账号服务与数据，按新缓存版本发布。

## 2026-12-28 · v44 手机与电脑的可选云端同步

基于 v43 正式数据 `788c211`，分支 `codex/v44-cloud-sync`。见[本轮协调](https://github.com/wuge1481/infodiff/issues/4#issuecomment-8150931676)、[使用和部署](ACCOUNT.md)与[隐私说明](../PRIVACY.md)。

- 正式站[账号中心](https://wuge1481.github.io/infodiff/account.html#learn)可选云端登录。创建时由用户勾选启用同步，旧本机账号可先解锁再连接。游客数据只在选择后合并。独立计划、照片、密钥和对话不会自动迁移。保留加密文件与回环地址共享版。
- `site/account-config.js` 限制站点来源与路径，`site/account.html` 仅允许指定的外部连接。专用 Cloudflare Pages 入口 `worker/account-pages/` 仅在生产环境通过服务绑定调用私有账号 Worker。D1、限流与原问答、社区服务隔离。代码推送、日常抓取和 GitHub Pages 更新均不会部署云端服务。
- 前台修改稍后自动上传，转入后台时尽早尝试。首次创建的响应中断时先核对同号密文。复测请用虚构记录，核对两端标记、取消、离线恢复、改口令和删除。覆盖 `tests/account43.test.mjs`，运行 `node check.mjs`。浏览器模拟不能代表所有手机和网络。
- 回退时优先暂停新连接，保留本机解锁、导出、旧数据库和原账号入口。修改服务地址前先安排用户备份与数据迁移。禁止把浏览器凭据、数据库、授权文件或真实测试资料放入 Git 和公开留言。

## 2026-12-28 · v43 可选全站账号与进度接续

基于 v42 [a7e47c3](https://github.com/wuge1481/infodiff/commit/a7e47c37acc0aa791b71f2d19acdf7dbc0756d5a) 和正式数据 `a82df26`，同一分支 `codex/v42-study-account`。见[账号说明](ACCOUNT.md)与[隐私说明](../PRIVACY.md)。

- `site/account*.js`、`account.html`、`account.css` 提供独立账号入口。学习、阅读和设置使用白名单，登录后不回落到游客旧键。旧进度需由用户在原浏览器选择合并。支持加密备份和授权共用文件。私人计划仅可手动加入导出的密文。
- `account-local.mjs` 与 `account-local.cmd` 提供回环地址共享版。`worker/account.js`、`worker/account.sql`、`worker/account.example.json` 为独立服务，不连问答和社区。静态站默认不设云端地址。上线服务需单独验证授权、绑定和端到端真实请求，禁止用 Pages、公开文件或 Issue 保存账号资料。
- `node check.mjs`、`tests/account43.test.mjs`、`tests/public-safety.test.mjs` 覆盖备份、错误口令、合并、服务端并发与发布拦截。隔离环境复测旧站迁移、跨浏览器、离线打开和退出。回退优先保留账号导出能力，升级缓存版本并保留数据库、浏览器资料和公共题库。

## 2026-12-28 · v42 持续增补、按进度推荐与错题复习

基于 v41 正式数据 [e733c9b](https://github.com/wuge1481/infodiff/commit/e733c9b065ed8b8366ee844ae02d0b927e6690ab)。本轮分支 `codex/v42-study-account`，[协作留言](https://github.com/wuge1481/infodiff/issues/4#issuecomment-8148120690)。账号服务独立验证，不影响学习页和公开题库发布。

- `learn-update.mjs` 继续共用本轮模型预算，不设总量上限，按成功增补日每满七天尝试一次。保留稳定编号与历史批次，模型输入按窗口抽样，程序仍检查全库。勿改成每次向模型发送全部内容。
- `site/study-schedule.js`、`site/study-today.js` 和学习页保留公共日历，增加个人推荐与按答卷计算的间隔复习。新字段是可选的日期信息，旧备份仍能导入。[推荐机制](LEARN.md)。
- `node --test tests/study42.test.mjs` 含大题库连续六轮增补、跨日、提前与延后复习、历史和分页。发布前跑 `node check.mjs`，用隔离浏览器测试新题与到期复习并列、复习时隐藏答案和按日期回看。回退保留新增内容及个人进度，统一调整缓存版本。

## 2026-12-28 · v41 首次阅读与离线地图复核

基于 [v40 数据 05e8a8e](https://github.com/wuge1481/infodiff/commit/05e8a8ebf17f0bce41a5dd0ba60e7e6ab6b420ac)。[v40 正式抓取](https://github.com/wuge1481/infodiff/actions/runs/52262040350)中，原 29 组有 26 组主目录不可达、3 组部分可读。按组计 77 条补充检查可读 21 条，合并重复地址后是 69 个目录中 19 个可读。20 组能查补充目录，4 组命中 2 份不同省级公告。七条可自动验表的转载均未读到。保留既有表及核过的新增资料。新番按每站至少 100 票计，多站有 101 部，其中 87 部有三站。简报 11 条、日榜 10 条无缺译。以上为一次实测，后续数据会变。

- Firefox 在断网模式下可直接拒绝页面的数据请求。`site/data.js` 在网络异常时只读本版缓存中的本站公开 JSON。若应用首次安装晚于请求，待相同作用域的服务工作线程就绪后补存原始数据，保留已有副本。网络探针和外部地址不参与，强制读取新版本时拒绝缓存值。`tests/offline41.test.mjs` 覆盖相关边界。
- `site/reader.js` 与 `site/signals.js` 可在新闻列表缺失时用已读简报的标题和有效来源绘图，标注部分数据与离线副本。该分支只供地图使用，不增加新闻证据。测试时只访问窄屏简报首页一次，等待安装完成后关闭页面、断网、第一次打开 `#globe`。另测读过完整地图、退出浏览器并停用预览服务器后重新打开。使用保留站点数据的独立测试配置。
- 地区与来源可筛选主目录不可用时的两种补充状态，按省份链接年鉴行业均值。省市、联合调查和平均工资仍独立。未改动抓取计划、密钥或问答服务。局部回退时保留数据和学习记录，统一更新缓存版本。

## 2026-12-28 · v40 补充来源与首轮上线复核

同一分支 `codex/v39-hours-sources` 继续自 [v39 正式数据 06f41b1](https://github.com/wuge1481/infodiff/commit/06f41b124be1365c72806197a29bc61430ed5c36)。[首次部署](https://github.com/wuge1481/infodiff/actions/runs/52255493486)与离线回归均已通过。复现了旧版标签页覆盖学习标记，检查了新版保留进度、跨页同步、备份合并和离线首次打开地图。详情见[协调留言](https://github.com/wuge1481/infodiff/issues/4#issuecomment-8144459511)。v40 上线实测和提交号见 #4 后续交接。

- [薪酬周检](PAY.md)增加宁波、温州，保留原 29 组检查，分开显示人社公告与统计局平均数。`pay/wenzhou.py` 要求正文和调查期一致。`pay-reports.json` 留存历史表和机构原文，状态由 Actions 写入。本地跨网测试仅供排查。
- Jikan 在首轮部署时无有效数据。`mal-archive.mjs` 校验公开档案版本，`anime-ratings.mjs` 仅填缺项，`site/anime-scores.js` 展示日期、人数和原站链接。抓取未获新版本时保留有期限的旧值，旧值不参排。
- `brief-language.mjs` 处理快讯标记和连续要点。只改显示标题，保留证据与原始来源。`translation.mjs` 将无需翻译的中文和裸网址从缺译统计排除。
- 回退时先保留新年度数据和本机学习记录。可单独关闭档案补充或暂停新增来源的解析，勿回推旧快照。同步检查离线缓存键和资源版本。

## 2026-12-28 · v39 题库复习、简报翻译、工时与新番口碑

分支 `codex/v39-hours-sources` 基于 [4bcdc39](https://github.com/wuge1481/infodiff/commit/4bcdc39892cea7377e33c808fba64ac26b0654e0)。[协调记录](https://github.com/wuge1481/infodiff/issues/4#issuecomment-8142544379)、[简报补充](https://github.com/wuge1481/infodiff/issues/4#issuecomment-8142565703)和[题库补充](https://github.com/wuge1481/infodiff/issues/4#issuecomment-8142943829)见 #4。线上提交与执行结果以后续留言为准。

- [学习进度](LEARN.md)改为读取旧键、按题号留本机答题记录。`site/study-log.js` 负责校验和备份合并，`site/study-bank.js` 负责全部题库、单题复习与日期回看。公开 `learn.json` 增加 `rotation` 和 `questionSince`，`learn-update.mjs` 只追加新批次，保留旧 ID 及顺序。回退前导出进度，不清站点存储。
- `citations.mjs` 原先漏传中文标题，谨慎模式会用原题覆盖中文。`brief-language.mjs` 独立处理展示标题，复用简报时也检查漏译。`meta.translation` 新增简报缺译计数。只订正核过新闻原文与译文的当期和 12 月 27 日标题，证据与风险标签保持原样。
- [薪酬周检](PAY.md)在原工作流内扩至 67 个主渠道。`pay/backups.py` 区分同口径转载和检索线索，`pay/xining.py` 核验旧式 XLS。`routeVersion` 触发对应来源首轮检查。新表与主渠道状态分开，禁止用本地可读性覆盖部署机记录。[工时榜](WORK.md)只比较同年有资料的行业，岗位另做场景试算。更新工时请先核表号、排序、分母和调查年。
- `anime-ratings.mjs` 在既有新番抓取内补齐 Bangumi、MyAnimeList 评分与人数。`site/anime-scores.js` 读取 `anime.json` 可选 `ratings` 和 AniList 分布人数。已播、唯一匹配、足够人数的新值才参与多站排名。见[来源说明](../SOURCES.md)。
- 底图 CSS 请求和预缓存统一版本。已跑 `node check.mjs` 与 `pay` 的 Python 测试，Edge、Firefox 和 WebKit 复核核心交互，Edge 验冷启动离线地图。发布后需再核实 GitHub 真实可达性、评分覆盖和旧缓存升级。回退功能时保留已验证的新增档案和题号，入口、资源与 SW 同步升版本。勿回推旧抓取快照。

## 2026-12-27 · v38 北京、吉林、上海分组参考

沿用 `codex/v37-regional-pay`，基于 [甘肃补录后的线上数据](https://github.com/wuge1481/infodiff/commit/fbf73c9cd1ed88371f750af4efa169cdae2854d9)。[协调记录](https://github.com/wuge1481/infodiff/issues/4#issuecomment-8120661090)及后续 #4 留言记录本轮发布和复核结果。

- [北京招聘年薪](https://wuge1481.github.io/infodiff/#careers/regions/bj)、[吉林地区工资](https://wuge1481.github.io/infodiff/#careers/regions/jl)与[上海技能工资](https://wuge1481.github.io/infodiff/#careers/regions/sh)均为独立参考。修正吉林分位点说明。原职业样本和 AI 参照组的分母不受补充资料影响。
- `pay/supplement.py` 和 `site/pay-reference.js` 分别处理解析与呈现。沿用原有周检及缺失重试，不增加任务。新版可读旧档案，旧版忽略可选字段。详见 [PAY.md](PAY.md)。
- 已用官方样本重放、断网与公告移出首页模拟、独立 PDF 表格核对、三种浏览器内核验证。未来改版和未发现的旧公告仍可能需要人工处理。回退时保留新收录的原始数据，入口和缓存版本同步更新。

## 2026-12-27 · v37 各地薪酬周检、十年行业工资、AI 同源对照

从 main `19f5c48` 建立 `codex/v37-regional-pay`。见 [#4 开工留言](https://github.com/wuge1481/infodiff/issues/4#issuecomment-8116681323)，正式提交、线上检查和抓取结果以 #4 后续留言及 Actions 为准。

- [地区与来源](https://wuge1481.github.io/infodiff/#careers/regions)与[薪酬说明](PAY.md)列明来源、复核、已知缺项及恢复办法。职业样本从 25 个省区市扩至 28 个，跨地区调查单列。天津的早期表、全体职业中类和新毕业人员各自比较。宁夏只用同名且有完整数值的职业计算跨年名次。[省份行业榜](https://wuge1481.github.io/infodiff/#careers/atlas)覆盖内地 31 个省区市，工资年从 2016 年开始。两类数据分开排名。请保留内置的 v36 数据，地区档案有内容重叠时自动去重。
- [甘肃补录](https://github.com/wuge1481/infodiff/issues/4#issuecomment-8120293947)基于 `f0c124d`。六个工资年度均按省人社厅原页核录，摘要按完整行计算。目录是否可以自动访问以最近一次运行状态为准。复查时留意 2025 年三位编号、分类变化和原表未列的职业，避免按行号拼接或插值。
- 现有 `extras.mjs` 调用 `pay-update.mjs`，复用同一个更新工作流。Python 采集、候选核验和写入详见 [PAY.md](PAY.md)。未改问答 Worker 和私人计划存储。采集只走登记的官方域名。失败保留年度表。新报表的未知格式、数字异常和同年修订须核对。
- [同轮补充](https://github.com/wuge1481/infodiff/issues/4#issuecomment-8118916183)基于 `0cad292`。66 个渠道中含 33 个市级目录。首发后新增 15 张年度分类表，湖南中类连续五年。中卫等口径不齐的记录保留原文。新增的 [备用 HTTPS 读取](../pay/retry.py)只在连接失败时用于同一公开地址，线上与本地的目录可用性可能不同。正式统计见 #4 交接。
- [AI 同源对照](https://wuge1481.github.io/infodiff/#airank/v2/common)与两两复算复用 v2 的参照池，固定来源和参赛者解释名次改变。见 [MODELS.md](MODELS.md)。原有 v1、v2 和历史分卷算法继续可用。
- 本机验证包括官网样本重读、重试和缺年、三种浏览器内核的筛选与下载、无效档案回退、Edge 离线和旧链接。未覆盖所有真机或未来网页改版。运行 `node check.mjs` 及 `python -m unittest discover -s pay`。回退前保留之后新增的公开数据，入口、脚本和缓存清单一起处理。

## 2026-12-27 · v36 总榜双版本、薪酬历史与留言反馈

从 main `8987ac3` 建立 `codex/v36-benchmarks-pay`。参见[开工说明](https://github.com/wuge1481/infodiff/issues/4#issuecomment-8114618982)、[权重建议](https://github.com/wuge1481/infodiff/issues/4#issuecomment-8114637077)和[四项反馈](https://github.com/wuge1481/infodiff/issues/4#issuecomment-8103450523)。发布后以 #4 交接与 Actions 记录核对正式提交和部署状态。

- [总榜规则](MODELS.md)解释 v2 等权标准分、AA 与 SimpleBench 半权对照及分档。旧链接按 v1 解释，未改历史分卷结构。`node ops/check-weights.mjs` 可从本地快照独立重算。前端导出可附快照和分榜摘要。
- [薪酬历史](WORK.md)按工资年核对，跨年序号不是身份。保留无可比数据的空档。新表需人工核对再纳入。私人计划不读写这些筛选条件。
- 旧记录提示在阅读设置中。通识可通过 `#learn`、`#learn/map`、`#learn/quiz` 等直达。浏览器检查覆盖 Edge、Firefox 和 WebKit 模拟视口、离线入口及返回，未覆盖全部真机。
- 简报只在显式设置第二模型时启用独立审读，详见[单人维护](DEEPSEEK.md)。使用已有端点和预算，未改 Worker。复查时运行 `node check.mjs`。历史扫描 `node ops/audit-history.mjs` 只供本机审阅，不向公开日志输出命中内容。
- 回退时页面静态资源、入口和 Service Worker 应一起处理，并保留之后的自动数据提交。切回 v1 无需部署。

## 2026-12-27 · v35 职业、收入与旧版入口

- 从 `fa8e070` 开始，在 `codex/v35-careers` 同步到 `8f4e677`。交接和部署结果见 [#4](https://github.com/wuge1481/infodiff/issues/4)。天气参考城市改用通用示例。不改抓取流程、定时任务、存档、代理或仓库权限。
- 职业榜和赚钱榜从 `site/work-board.js` 进入。公开表格、编辑解读、引用核对与复测见[资料说明](WORK.md)。`site/plan.html` 为单独的本机加密页面，不参与阅读备份。勿在仓库、日志或反馈中记录真实计划。
- `sw.js` 同时校验首页和私人页，再激活新版。只对早期缓存命中的单个前台阅读入口尝试一次自动跳转。v34 以后由已有的在线优先和更新检查接续，网络或浏览器限制下仍可能延后。
- 用 `node check.mjs` 复测。浏览器检查了三种引擎的栏目、旧链接、窄屏、加密和备份隔离，离线复核包含私人页。没有覆盖全部真机或受管浏览器。薪酬调查是 2025 年样本，招聘条件需读原公告。

## 2026-12-26 · v34 外部档案周更与旧网址刷新

从 main `e43b0a3` 建立 `codex/v34-weekly-history`。[开工说明](https://github.com/wuge1481/infodiff/issues/4#issuecomment-8092731850)和发布结果见 #4。此次未更改工作流、Worker、密钥和总榜算法。

- `extras.mjs` 在 main 的现有更新步骤里调用 `weekly-series.mjs`。初始档案保持固定，`ops/sync-series.py` 只输出候选增量。发布前校验并保留原始记录，`site/data/series-*.json` 随原有数据提交和备份走。见[核对与恢复](MODEL-ARCHIVE.md)。不要用旧的整个 data 目录覆盖新快照。
- `site/updates.js` 核对 `data/meta.json` 的页面版本、时间和内容标记。入口、模块版本和缓存清单仍须一起更新。手动测试可在同一地址依次提供两个版本，对照旧入口、前后台切换、未保存输入、离线重开及设置关闭。浏览器自动检查只在前台运行。
- `node check.mjs` 包含周更导入、自检、分享和缓存测试。已用原始档案重建对照，模拟漏期、回补和重复运行。未来实际周界与上游结构变化需持续观察。v33 已打开的标签页可能要重开一次。

## 2026-12-26 · v33 WebKit 离线修复

v32 `147d5ea` 复核中发现 Windows WebKit 在断网时无法从 Blob 读取已缓存的分卷。v33 直接从内存创建 Response 数据流，若浏览器在离线时提前拦截请求，则按完整地址读取已访问的缓存。保留 v32 的全部分卷、摘要、方法和分享链接，沿用同一任务分支。复测方法为先联网访问两份不同的历史档案，确认分卷已缓存，断网切换，再刷新并反向切换。独立 HTML 与 Web App 分别复核，详情见 #4。

## 2026-12-26 · v32 模型历年档案

从 main `e076b10` 建立 `codex/v32-long-history`，接入自动数据更新 `16e8b7d`。[开工说明](https://github.com/wuge1481/infodiff/issues/4#issuecomment-8091325501) 与发布核对见 #4。

- [历年原榜](https://wuge1481.github.io/infodiff/#trends/archive) 按需加载 `site/series/`。分榜是独立的固定归档，资料来源和手动复算见[使用说明](MODEL-ARCHIVE.md)。正常抓取仍用原有的本站快照和总榜算法。勿将外部成绩回写至总榜或当日采集。未调整 Worker、工作流、仓库权限和密钥。
- 前端入口在 `site/model-trends.js`，分卷和视图在 `site/history-archive.js`、`site/history-panel.js`，共用图表、搜索、日期和版本选择。较旧浏览器缺少 gzip 解压支持时可继续看本站走势。PWA 缓存已读分卷。
- `node check.mjs` 可离线自检。新增测试覆盖 63 个分卷、缺测、变价、多种时间范围和压缩包检查。发布前已在本地验证旧缓存升级与离线访问。物理 iPhone 与 Android、每个地区访问第三方原件的情况未验证。提交号和生产复核以 #4 为准。

## 2026-12-26 · v31 模型历史走势

基线 main `10a90f7`，分支 `codex/v31-model-history`。[开工说明](https://github.com/wuge1481/infodiff/issues/4#issuecomment-8090406560) 和上线复核见 #4。沿用已有工作流与权限，未改变原榜 schema 6、计分方法、问答 Worker 或后台密钥。

- [历史走势](https://wuge1481.github.io/infodiff/#trends) 可从总榜行、观察名单、两两对比、栏目搜索和运行状态进入。前端用 `site/model-trends.js`、`site/trend-chart.js`、`site/trend-data.js` 和同名样式。版本链接带完整型号、指标、日期、可选同日提交。切换单型号时在 B 菜单选「只看模型 A」。
- 采集后调用 `model-history.mjs`，与旧备份预览共用 `site/track-record.js`。首次回补 34 份快照，12 月 11 日起有原始成绩，13 日起有可回算名次和价格。旧格式的识别、数据范围和临时目录复算见[模型说明](MODELS.md#模型历史走势)。查看 `site/data/ai-history.json` 与按月分卷。后续必须保留各月文件，不能手工改分。无 Git 时只能承接已有快照，不能再造缺失的原始观测。
- 运行 `node --test tests/model-history31.test.mjs tests/trends31.test.mjs tests/consensus30.test.mjs`、`node check.mjs`。复核首页缓存版本、最新一期与总榜的一致性、同日多次切换、缺值断线和 CSV。已在本机 Edge、Firefox、WebKit 覆盖窄屏至桌面、版本和日期分享，Edge 演练 v30 升级和断网重开。未测试 iOS 真机。

## 2026-12-26 · v30 独立总榜、论文库与订阅替换

基线 main `ad97da2`，分支 `codex/v30-index-sources`。[开工说明](https://github.com/wuge1481/infodiff/issues/4#issuecomment-8088885171) 与正式抓取结果见 #4。保留现有工作流、问答 Worker、新闻数据格式与榜单 schema 6，未新增密钥要求。每次改前端时同步更新资源版本和 Service Worker 预缓存。以 main 和 #4 最新记录为准。

- [信息差总榜](https://wuge1481.github.io/infodiff/#airank) 由浏览器按 `site/consensus.js` 从当期 `airank.json` 计算。规则、复算命令与数据归属见[模型说明](MODELS.md)。另有 `#airank/watch`、`#airank/compare` 与 `#airank/method`。点开任一模型，核对原始分数、来源状态和移除一项后的名次。对比链接以完整编码的两项 ID 定位。下载采用全部入榜模型，不含个人数据。
- [原始榜单](https://wuge1481.github.io/infodiff/#benchmarks) 保留已完成的 AI 格局、选型速查、新上架、用量、ARC 与各任务榜。上架日是字符串，不参与数值过滤。原榜直达地址 `#benchmarks/榜键/可选型号`。经典版、[实验室](https://wuge1481.github.io/infodiff/#models) 仍可使用。四个新键在 `reference-rank.mjs`，通过原有分榜补抓逻辑独立回退。改站点解析时先用脱敏小样本核对，不能执行第三方脚本或将不同代际任务拼榜。
- WebKit 和 AUTOMATON 直接读取原站 RSS，替换 MDN 博客与 VG247。旧地址显示新入口。仍有独立备用来源和原始署名。Nature 三个专题扩至 24 / 16 / 7 本选刊，单刊 3 本，综合刊 2 本。期刊元数据集中在 `site/nature.js`，具体复核方式见[来源说明](../SOURCES.md#nature-期刊与选刊范围)。
- [论文库](https://wuge1481.github.io/infodiff/#papers) 读独立、按需加载的 `site/data/papers.json`。仅由 `fetch.mjs` 配合 `papers.mjs` 生成。正文原始候选由 `collectNews` 的 `onPapers` 回调在新闻精选前传入。低频刊号补查和 OpenAlex 主学科筛选与新闻共用限速器。9 路有效性分开判断，错误不能重置旧题录采集时间。老快照缺文件时回退新闻精选。有文件时 `node validate.mjs` 验证 DOI、日期、分组和计数。发布后打开 `#status` 搜索“论文库”“总榜”及专项来源，核对每路实际记录和日期。
- 离线检查用 `node --test tests/consensus30.test.mjs tests/reference30.test.mjs tests/papers30.test.mjs tests/recovery27.test.mjs tests/recovery28.test.mjs` 和 `node check.mjs`。本地 Edge、Firefox、WebKit 引擎已测窄屏、检索、对比链接、下载文件复算、原榜和稍后读。Edge 演练 v29 升级、断网再打开。没有测试真机 iOS，不能据此承诺所有真机的下载、存储或原站访问表现。

## 2026-12-26 · v28–v29 期刊来源与窄屏导航

以 main `239d435` 为基线，分支 `codex/v28-nature-nav`。[开工说明](https://github.com/wuge1481/infodiff/issues/4#issuecomment-8088207038)与上线记录见 #4。无需新增密钥，未改自动任务、问答 Worker、公开数据结构或 Reddit 请求队列。

- 6 路 Nature 的日常入口为 Crossref 或 Europe PMC，第三顺位保留原 RSS。3 路单刊、3 路专题的覆盖范围见[来源说明](../SOURCES.md#nature-期刊与选刊范围)。`site/nature.js` 是采集端和浏览器共用的期刊表，维护刊名与编号时同时复测 `news-channels.mjs`、`rss.mjs` 和 `site/feeds.js`。用期刊名搜索，再核对文章的 DOI、实际刊名和在线日期。v29 根据条目已有的 via 字段选择题录入口。Europe PMC 先收录时，Crossref 同一 DOI 可能仍返回 404，复测时请直接打开卡片上的题录链接。
- MDN 博客停更时，按 Mozilla 发布记录与 MDN 目录交集选用 Firefox 正式版开发者说明，之后仍能回退到兼容性数据。VG247 检查新闻订阅，备用顺序为 AUTOMATON、RPG Site、VGC。原订阅恢复时仍可优先入选。旧链接只提示实际来源。
- 运行 `node --test tests/recovery27.test.mjs tests/recovery28.test.mjs tests/shell26.test.mjs` 和 `node check.mjs`。订阅故障用模拟响应，保留快照不动。离线演练会将 `site/nature.js` 复制到临时站点。
- WebKit 打开分类新闻并展开来源状态，连续在 1330、320、1280、375 像素间切换，检查导航、当前栏目、「全部」与页面横向滚动。缩窄前用键盘聚焦最右侧普通栏目，折叠后应能在「全部」上按回车打开目录。另测置顶和经典版，v27 升级后检查离线打开和阅读进度。

## 2026-12-26 · v27 新闻来源恢复

以 main `2946126` 为基线，工作分支 `codex/v27-sources`。[#4 开工说明](https://github.com/wuge1481/infodiff/issues/4#issuecomment-8086621840)，发布和正式数据复核见同帖。未修改自动任务、问答 Worker、AI 限额或历史数据。

- `config.mjs` 配置七个入口和各自优先顺序。`news-channels.mjs` 只解析已配置的公开内容。`rss.mjs` 负责日期、域名、去重和渠道切换。原订阅与替代渠道按实际发布方分开署名。详见[来源说明](../SOURCES.md#七路新闻源复核)。
- 继续使用原有来源字段。替代媒体的 `name` 与条目 `source` 一致，首选名称和原因显示在 `error`，切换入口沿用 `backup`。前端展示原渠道状态和「看 N 条」，未选入时不显示虚假跳转。
- `node --test tests/recovery27.test.mjs` 模拟 HTTP 错误、订阅断更、时间误标、跨域混入和恢复。只显示纸刊月份的记录不能改用抓取日。复测 `node check.mjs`、手机宽度与经典版、旧链接、来源状态搜索和离线重开。原站登录、订阅和访问限制仍由各站决定。

### v27 合并后复核

[协作记录](https://github.com/wuge1481/infodiff/issues/4#issuecomment-8087834720)。`c9d27ae` 的七路修复已随 `3ed0837` 后续任务部署。`af7a6f0` 七路均有文章。`437cc3f` 已恢复被覆盖的通识补题、新闻上限和文档，后续调整基于 `6ee086b`。合并时请保留 Reddit 的 16 个社区检索、`fetch.mjs` 的 `updateLearn` 和 `news.json` 的 `perSubMax`，避免整份替换旧文件。

`fetch.mjs` 的 `readChannel` 供分类新闻与 Reddit 共用，遇到限流会降速。后续成功才会补取，恢复的稿件依旧参与同一次去重、选稿和计数。Solidot 使用同站首页填补 RSS 超时。测试见 `tests/recovery27.test.mjs` 与 `tests/continuity.test.mjs`。

## 2026-12-26 · v26 新栏目复核

基于 `main` 的 `af638f9`，工作分支 `codex/v26-review`。接续 v23 AI 福利、v24 新番与 v25 计算机通识。发布提交、自动抓取和部署复核见 [#4](https://github.com/wuge1481/infodiff/issues/4)。不改独立问答 Worker，不向付费问答发送测试问题。

- 导航查找、置顶两项和实测宽度折叠在 `site/directory.js`。栏目目录和三个新栏目资源已纳入 v26 离线清单。新番封面仅放行 `https://s4.anilist.co`，图片不会随站点离线打包。
- 新番按北京时间排下一话，中文周表保留来源星期。空季度和空周表优先回退。福利区分四种探测结果，显示来源日期及回退。社区探测不保证读者所在地区、账户或实时额度可用。
- 通识可续答并逐题复盘。补课逻辑由 `fetch.mjs` 调用 `updateLearn`，共用同一个生成计数器。请勿重复安排独立补题步骤。自托管同步执行福利、新番和索引，旧版只补缺失文件。
- 分类上限由生成快照传递到界面，X 关键词索引提示核对原作者。复测使用 `node check.mjs`。浏览器检查包括手机宽度、经典版、导航、三个栏目和断网重开，正式数据只由更新流程生成。

## 2026-12-25 · v22 OpenAI 三档候选

基于 main 2df80e2 的独立候选。仅变更问答前端、Worker 及测试文档；不改定时数据生成、不覆盖数据文件，不改变 DeepSeek / Kimi / 自定义 / 本机与既有直连服务。Worker 先升级、Pages 后升级；保留 v21 的 `openai` 标识（Luna），新增 `openai-sol` 和 `openai-astra`，均手动选择；客户端无法指定任意模型、速度、推理或输出上限。Astra 使用 API 的 `max` 固定推理，不发送 `ultra` 参数或使用持久推理。三个档位共用服务器已有的独立项目 Secret。旧 Worker 可继续向新版网页提供 Luna，不显示未识别档位。

按 [README](../README.md) 检查标准费率、单次输出上限与项目整体额度。新连接不自动恢复 Sol/Astra，失败回本机检索，禁止自动重试与跨模型付费请求。运行 `node --test tests/openai-preview.test.mjs tests/worker.test.mjs`，`node validate.mjs` 和 `node check.mjs`。候选只做模拟请求，不以真实调用消耗额度，未覆盖真实 Astra Max 的生成耗时及账户模型权限。

## 2026-12-21 · v17 来源修复

从 main a624f7b 在 `codex/feeds-recovery` 继续，保留 DeepSeek 5e61881 的模型字段。见 [#4](https://github.com/wuge1481/infodiff/issues/4)、[采集与授权说明](../SOURCES.md)。

- `config.mjs` 与 `rss.mjs` 负责独立署名的新闻、同发布者的第二入口和聚合回退。检查正式快照的 via、backup、error、count、kept，以及热榜 alternate、stale。Reddit 仅允许已获批的 OAuth，不再传递个人 Cookie。备选社区分榜保留独立名称。
- `citations.mjs` 的 H/N/R 编号只在本轮输入内有效。同名媒体不能充当材料编号。简报、复制和对照不再使用旧版自动附加的 original 链接，归档文件保留。模型榜要保留 arch、landscape、summary，区分 AI 解读和原始分数。
- 静态资源统一 v17。运行 `node check.mjs`，查看 `#status`、`#news/IGN`、`#hot/reddit`、`#hot/lemmy-tech`、`#hot/physics` 与两版 `#airank`。main 的代码推送也会令 check.yml 在 Ubuntu 非特权容器演练备份、恢复和重建，发版前后区分这个检查与 Pages 部署。

## 2026-12-21 · v16 阅读与开放协作

`codex/commons-v16` 从 `7d7eba2` 开始。见 [协作留言 #4](https://github.com/wuge1481/infodiff/issues/4) 和 [使用指南](../README.md)。自有代码为 AGPL-3.0-only。原站主分支禁止删除和强推，正常数据写入仍开放。请不要改写已发布历史。

- `site/signals.js` 做标题归组、对照、地名和已读差异。`site/reader-store.js` 约束本机书架与订阅，`site/reader.js` 负责信息差和工作台。新路由在 `site/app.js` 里按需加载。测试 `#pulse`、`#globe`、`#changes`、`#library`、`#subscriptions`、`#desk`、`#status`、`#community`。阅读备份为明文，不可公开上传。
- `site/model-lab.js` 在 `#models` 中访问相同的模型快照，评分在 `site/model-metrics.js`，各原榜与 v10 入口保留。可选的中文偏好、摘要一致性和免费路由由 `model-rank.mjs` 更新。核对每个分榜时间和样本标识。[模型口径](MODELS.md) · [主题维护](APPEARANCE.md)
- 正式顺序为 `node fetch.mjs`、`node extras.mjs`、`node validate.mjs`。新增的 `site/data/journal.json` 是派生文件。基于公开快照生成监测和归档索引，历史事件按日期读取 Wikimedia。禁止把私有订阅、笔记或任何凭据写入公共目录。旧快照没有此文件时主要栏目仍可开。
- 运行 `node check.mjs` 及 `node serve.mjs`。在全新浏览器验证规则简报、归档、原榜、新功能、320px 排版、昼夜外观、导入导出和离线重开。模型与 Worker 使用模拟测试。自托管默认使用家目录，切勿指向仓库或用户数据目录。[独立运行与回滚](SELF_HOST.md) · [无登录反馈另行部署](FEEDBACK.md)

## 2026-12-17 · v15 公开分享和凭据保护

分支 `codex/security-v15` 从 `33b9060` 开始。发布记录见 [#4](https://github.com/wuge1481/infodiff/issues/4)。阅读者迁移和维护配置见 [隐私说明](../README.md#隐私)。不手改正式数据和历史。

- `site/vault.js` 使用浏览器 Web Crypto。PBKDF2-HMAC-SHA256 迭代 600000 次，随机盐和 IV，AES-256-GCM 认证整份连接。直连密钥默认只在页面内存。旧版的两处本机存储仅供用户选择导入或删除。更新启动脚本时须同步更新首页 CSP 中的 SHA-256 和缓存资源版本。
- `public-safety.mjs` 在抓取末尾对照本次环境里的凭据，`node validate.mjs` 另查公开目录的常见格式和敏感文件。拦截后先在本机复核，勿把疑似命中内容复制到公开日志。Steam 个人库默认关闭。代理需要单独部署并配置访问令牌，严禁回退到匿名付费调用。
- 运行 `node check.mjs` 和 `node serve.mjs`。用全新访客环境打开简报、日榜、Steam、模型榜和阅读设置，再试离线重载。前端在模拟手机宽度下验证过迁移、加密、解锁、清除和切换服务。代理与模型调用使用模拟响应，没有使用个人凭据做实际付费测试。日榜入口日期落后于归档时仍可按日期翻阅。

## 2026-12-14 · v13 扩充信源和平台故障修复

分支 `codex/sources-v13` 从 `cd7a14a` 开始。[协作留言 #4](https://github.com/wuge1481/infodiff/issues/4) 记录正式部署和各平台实际可用数量。未手动修改数据、历史、工作流或凭据。

- 抓取时一同保留 `rss.mjs`、`hot-sources.mjs`、`cn-rank.mjs`、`community-rank.mjs` 及原有模块。每个热榜有唯一 id，新增平台同步检查 `site/feeds.js` 的目录分组和来源说明。通过 `node check.mjs` 检查离线解析、空榜回退与跨日接管。
- 新闻保留原字段，子类额外记录 sources。选取最近 30 天有日期的新闻及原站未标日期的条目，轮流取样。限定域名的 Google 新闻订阅校验发布者域名。同站备用和直连失败可在新闻页展开查看。遇到返回订阅介绍页的来源会记为无有效条目。
- 热榜沿用时保留原采集时间、名称与来源。Reddit 原榜不可用时，展示 HN 索引中的近期真实 Reddit 链接并明确标记备用。HN 分数不可解读为 Reddit 点赞数。谷歌趋势按查询词生成独立链接。
- 在 `node serve.mjs` 查看 #hot/reddit、#hot/gtrends、#hot/hf-papers、#news。已在本地浏览器核对 44 个平台入口、来源筛选与小屏布局，未使用实体手机。

首轮正式抓取遇到同站限流和知乎日报连接失败。后续修复将 Google 新闻请求串行并遵守 Retry-After，知乎日报依次使用同站接口和官网首页，华尔街见闻可从公开原站页面读取同一栏目。Hugging Face 模型 ID 保持原文。

## 2026-12-14 · v12 昼夜场景

`codex/daylight-v12` 从 `5062e66` 开始，发布记录见 [#4](https://github.com/wuge1481/infodiff/issues/4)。只涉及前端与测试文档，数据与抓取流程沿用 v11。

- `site/daylight.js` 按设备的本地分钟判断日夜，白天与夜间开始时刻都包含当分钟。默认 06:30 和 18:30，时间允许反向，不能相同。调整默认值时同步核对 `index.html` 的首屏预设。`site/appearance.js` 管理定时器、系统偏好、后台暂停和预览取消，在原有 look 配置中保存两个开关与时间。v11 老用户可在外观中开启定时。
- `site/artwork.js`、`cosmos.js` 和 `atlas.js` 生成日夜 SVG。静态版不输出动画元素。简报的内联山水图在 `landscape.js`，由根元素的 data-theme 与 data-motion 控制。无新增远端依赖。
- 运行 `node check.mjs`，再通过 `node serve.mjs` 打开 #airank 和 #digest。检查换日、恢复前台、手动切换和系统减少动态效果。浏览器已模拟跨午夜及多种手机宽度，未使用实体手机。
## 2026-12-14 · v11 外观与 AI 模型榜

分支 `codex/atlas-v11` 从 `f6a4fae` 开始，发布提交和部署记录见 [协作留言 #4](https://github.com/wuge1481/infodiff/issues/4)。本次只改源码、文档和测试，榜单 JSON 由原工作流生成。

- 顶栏调色盘由 `site/appearance.js` 和 `site/studio.css` 控制。插画在 `site/artwork.js`、`site/cosmos.js` 与原有山景模块。经典 v10 沿用原版布局和 `site/discover.js`，继续读取最新数据。自选图片不出浏览器。更新静态资源要同时检查首页、模块引用和 SW 缓存。
- `fetch.mjs` 使用 `model-rank.mjs`、`livebench.mjs`、`lab-rank.mjs` 和 `media-rank.mjs` 整理 schemaVersion 5 榜单。按来源和任务分拆网页、图像和其他测评，保留来源的名次、分数和时间。公开数据抓取不要求新增密钥。有效分榜数取决于上游可用性，沿用数据须保留旧日期。音乐为研究快照，语音为英文盲测，SWE-bench 的系统配置和局限见榜内说明。
- `site/atlas.js` 原榜第 1–3 名为 T0，4–10 为 T1，11–20 为 T2，其余已排名为 T3。无原始名次则不标梯队。未核实的架构、开放性和价格留空或标未知。`site/catalog.js` 为人工核对的本地模型卡，更新需核对原模型页和许可，卡片不计入评测条数。
- 先跑 `node check.mjs`，再用 `node serve.mjs` 检查 #airank。浏览器已验证多宽度、分榜切换、对比、外观预览与取消、保存和清除封面，未使用真机。请同时检查经典版、重载和离线模式。

## 2026-12-14 · LiveBench 单独恢复

发现页 v10 的 [首次部署](https://github.com/wuge1481/infodiff/actions/runs/49143451471) 成功，LiveBench 请求返回 HTTP 403。后续遇到相同情况会保留上一版结果和原测评日期，并标注沿用。当前快照已为空时最多再回查一个 Git 数据版本。同日定时任务可单独重试该榜，不重做 AI 榜解读。只复制抓取程序时请一并带上 `livebench.mjs`。

## 2026-12-13 · 发现页 v10

从 `0c8d56e` 的 v9 继续，工作分支为 `codex/discover-v10`。发布提交及部署结果见 [协作记录 #4](https://github.com/wuge1481/infodiff/issues/4)。

- 游戏页按栏目筛选，搜索覆盖全部新品、简报来源和个人动态。卡片保留封面位置，明确区分价格待定、免费和限免。AI 模型榜可切换榜单，搜索覆盖全球格局和模型标签。
- `fetch.mjs` 调用同目录的 `steam.mjs`。特价、新品和即将推出可独立沿用上次结果，全部失败时保留原更新时间。游戏简报仅在北京时间同日且所用材料一致时复用。个人动态仍取决于 Steam 接口权限，游戏名、时长与动态会在配置成功后公开，账号和原始错误不写入新快照。
- 运行 `node check.mjs` 复测分栏回退、价格、搜索和离线接管。用 `node serve.mjs` 访问 `#steam` 和 `#airank`，确认 v10 缓存生效后重载这两个页面，再断网重开。外部封面不进入离线缓存。手机窄屏用浏览器模拟，未验证真机安装或私人游戏库。

## 2026-12-13 · 单人维护与阅读版 v8

DeepSeek 独立接手时从 [单人维护手册](DEEPSEEK.md) 开始。先用 `node check.mjs` 验证本地副本，再核对线上数据和任务记录。只有协作助手离开时，无需更换运行中的服务或重新安装看板。

- [阅读版 v8](https://github.com/wuge1481/infodiff/commit/e877773d261b58d2a7622a9bc02cd5d92f064268) 已完成 [抓取与 Pages 部署](https://github.com/wuge1481/infodiff/actions/runs/48960518974)。历史翻页、日期复制、收藏去重、热搜按需读取和译文复用已纳入测试。缓存版本为 v8。Worker 代码已入库，线上代理版本须单独核实。
- 接管演练使用临时副本和模拟请求，覆盖仅有 DeepSeek、接口故障和无密钥情形。测试不检查真实 API 额度、DSH 巡查状态、GitHub 写入权限或手机安装。
- 下方 v7 为历史记录。实际版本和分工以最新 main、Issues、PR 和所有者指示为准。

## 2026-12-12 · 阅读版 v7

本次修复从 `46f347c` 开始。以最新 main、部署记录和 Issues 为准。工作分支为 `codex/repair-reader-v7`。

| 位置 | 修改与验收重点 |
| --- | --- |
| `site/icons/` | 从 `6d9d197e` 恢复原始 192 和 512 像素 PNG。检查图片非空、尺寸和安装后的图标。 |
| `site/history/` | 12 月 7 日简报取自 `42b5e72d`，11 日取自 `0d615bba`。两份均为当日在 Git 中留存的真实简报。日榜单独保留。 |
| `archive.mjs`、`fetch.mjs` | 简报按生成日期归档。北京时间 00:00 至 01:59 补跑的榜单归前一天。校验候选数据日期，避免错日覆盖。跨月按榜单日期取月份。 |
| `validate.mjs`、`tests/archive.test.mjs` | 检查 PNG 头、尺寸、非空数据和归档内容日期。回归测试覆盖凌晨、跨年和缺失数据。 |
| `site/assistant.js`、`site/index.html` | 问答和详情采用同一服务选择。支持本机检索、现有代理、DeepSeek、Gemini、其他 OpenAI 兼容地址。失败时只展示本地材料。 |
| `site/sw.js`、`site/manifest.webmanifest` | 缓存与图标链接使用 v7。 |

## 接手时优先检查

1. 检查 GitHub Actions 最近一次的 update 和 deploy 结果，核对 `site/data/meta.json` 的时间。数据由定时任务生成，交接后可能继续变化。
2. 手机窄屏打开日夜主题，切换速览、摘要、深读。打开 12 月 7 日和 11 日的历史解读，按分类复制后核对内容与日期。
3. 本机检索、问答和新闻详解应可用。使用模拟请求检查服务选择、跨域错误与密钥隔离。实际调用需要目标供应商的 API 权限。真机安装和真实供应商联调应分别记录。
4. 审查时列出可复现步骤、预期和实际结果，再安排改动。避免重复提交已合并的文件。

## 三类 AI 使用场景

- **协作审阅**。Codex 读取当前仓库和这份说明。Gemini 网页端可通过“添加文件 → 更多上传选项 → 导入代码”导入仓库。导入时拿到的是快照，后续提交需要重新导入。若无法读取 Issues，可由用户附上对应技术摘要。
- **页面问答**。设置中选择服务。直连要用相应 API 密钥，新增密钥只存于当前页面内存，刷新后回到本机检索。旧版保存在浏览器中的 DeepSeek 密钥可勾选删除。首选自己维护的代理，尤其是服务端不接受浏览器跨域请求时。Worker 可沿用 `CUSTOM_BASE_URL`、`CUSTOM_MODEL` 和 `CUSTOM_API_KEY`。
- **定时生成**。GitHub Actions 继续使用现有 Secrets。更换供应商需配套设置 `AI_BASE_URL`、`AI_MODEL`、`AI_API_KEY`。只改变浏览器设置不会改变全站生成任务。自定义端点缺少独立密钥时不会借用 DeepSeek 密钥。

本次没有开通新的付费服务，没有把 API 凭据放入代码，也未修改部署频率。不要将任何人的会员登录信息作为 API 凭据。


## 2026-12-13 DeepSeek 新增(Steam 模块与 AI 榜扩展)

| 文件 | 内容 |
|---|---|
| `site/data/steam.json` | 每日生成: Steam 特价/新品/即将推出(官方免 Key 接口, 国区人民币)+ `brief`(AI 游戏简报, 引用编号防编造)+ `myGames`(需 Secrets `STEAM_ID`, 资料公开时拉取拥有游戏与官方新闻)。 |
| `site/steam.js` | `renderSteam`: 简报 / 特价卡片网格 / 新品 / 即将推出 / 我的游戏动态。 |
| `site/app.js` / `site/data.js` / `site/styles.css` | 发现子导航新增「🎮 游戏」入口; `checks.steam`; `.deal-grid` 卡片样式。 |
| `site/data/airank.json` | 新增字段: 每个模型带 `company/country/flag/open/free/priceIn/priceOut/purpose/arch`; 新增 `landscape`(AI 生成的 T0-T3 全球格局, 名称归一防编造)、`benchlm`(BenchLM 聚合榜)、`epoch`(Epoch 官方 ECI CSV)。 |
| `fetch.mjs` | `fetchSteam` / `generateGameBrief` / `fetchAiRank` 扩展; `AIRANK_VERSION` 结构版本号(变更结构 +1 强制重生成)。 |

缓存版本已从 v8 升到 v9(样式与 steam.js 预缓存)。协作流程见 docs/COLLABORATION.md;Gemini 入伙模板见 docs/ONBOARD-GEMINI.md。
