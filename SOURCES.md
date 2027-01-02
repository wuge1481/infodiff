# 数据来源与复用边界

[AGPL-3.0-only](LICENSE) 适用于仓库中有权授权的项目自有程序代码。第三方标题、图像、摘要原文、新闻、测评数据、商标和模型权重保留各自的权利与条件。本站名称和标识不授权他人声称获得原站认可。公开可读不意味着可以任意再分发。部署者应核对所选来源的条款、署名、请求频率和地区要求。

## 硬件评测、规格与价格

[InnoReviews Open Data](https://innoreviews.com/data) 和 [2026-11-01 版](https://doi.org/10.5281/zenodo.23858977) 提供 Inno Scores 与公开排名，使用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。本站选取字段、翻译标签、整理时间并与价格匹配，另算样本内名次与每百元分值。原始商业跑分不包含在本站数据内。

[电脑报价网](https://diannaobaojia.com/about.html) 提供未税渠道价、部分单品历史和参数。[中关村在线产品库](https://detail.zol.com.cn/) 提供参考价、标称规格、点评统计和部分可匹配同一京东商品的展示价。三种价格分开统计，仅供比较，购买请核对实际型号、税费和结算价。具体采样窗口和缺失值处理见[硬件说明](docs/HARDWARE.md)。

## 职业调查和收入案例

调查期、原始来源、PDF 页码和派生计算见[职业与收入说明](docs/WORK.md)。本站只摘录可核对的数值与分类，提供独立的岗位解读和练习建议。个别招聘条件和报价以对应简章为准，不表示发布单位背书。原报告、简章及品牌权利仍归原权利人。公开数据与本机私人计划分开。

## 新闻和事件

- [config.mjs](config.mjs)、[rss.mjs](rss.mjs) 与 [热榜模块](hot-sources.mjs) 定义来源。原文链接优先，聚合结果和机翻单独标注。时间缺失、备用接口、沿用旧条目和选入上限会影响覆盖范围。
- 站内对照先使用简报明确列出的来源，再依据标题词组重叠归并其余条目。只用公开标题、已有归组和来源。去掉常见跟踪参数后按链接去重。机构原站由有限的域名表识别。可能转引、待核实由标题措辞提示。聚合、热榜和同题不作为额外独立域名计数。域名不同也可能同源，不判断真假、立场和公众共识。
- 「视野之外」对现有快照中的已读网址和关注做排除，同一分类最多选择一条。用户自己的选择不进入公共文件。世界地图只依据标题中可识别的地点，区域可重叠。陆地轮廓来自 [Natural Earth 1:110m](https://www.naturalearthdata.com/downloads/110m-physical-vectors/110m-land/)，[公共领域](https://www.naturalearthdata.com/about/terms-of-use/)，改为点阵并省略南极区域。
- 历史上的今天按北京时间选取 Wikimedia 的同日事件，优先中文，失败再取英文。文字摘自对应语言的维基百科贡献者，按 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) 标注，部分截短和重新排版。各日页面可查贡献历史。最近 14 期留在站点索引，旧资料保留原日期。另列本站同月同日归档。历史索引只展示最近 31 个归档日期的日榜或简报，原始存档另行保存。
- 运行状态的数量下降提示需要至少 3 次对照，取过去最多 13 个快照的中位数，基数至少 5、当前低于 35% 才提示。沿用、备用或零条目另列。提示用于排查数据变化，不意味着来源存在恶意。

## 新闻和讨论的获取方式

- [Solidot 订阅](https://www.solidot.org/index.rss)不可用时核对[同站首页](https://www.solidot.org/)中的文章编号与北京时间，忽略超期的置顶稿，保留原站署名。
- 分类新闻和 Reddit 社区的 Google 新闻检索共用请求队列。正常间隔至少 3 秒，遇 429 或 503 时遵守 `Retry-After`，连续受限会暂停请求。只有后续检索重新取得内容，才会从先前受限的查询中补取至多 5 路。持续受限时如实显示原因，其他站点仍可更新。

- [机器之心](https://www.jiqizhixin.com/) 原 RSS 现转到[数据服务页](https://www.jiqizhixin.com/data-service)。保留手动阅读入口，历史稿件维持原署名。中文 AI 栏补入[新智元自己的订阅](https://aiera.com.cn/feed/)，单独署名。
- [极客公园](https://www.geekpark.net/) 的[原站首页接口](https://mainssl.geekpark.net/api/v2)供新闻与热榜共用，筛选近 30 天公开文章。新闻按日期排序，热榜保留原站首页顺序，不按浏览量重排。
- IGN 先读[游戏新闻专栏](https://www.ign.com/rss/articles/feed?tags=games%2Cnews)，再试[游戏专栏订阅](https://feeds.feedburner.com/ign/games-all)。后者经 FeedBurner 分发，可能含新发布的评测。两者均须直达 IGN 文章。聚合备用另标「Google 新闻」。另收录 [GamesIndustry.biz 行业报道](https://www.gamesindustry.biz/feed/news)。
- [Reddit 授权规则](https://support.reddithelp.com/hc/en-us/articles/42728983564564-Responsible-Builder-Policy)要求批准，新应用申请目前常返回「Max clients have been reached」。只应为已获批且允许此用途的应用配置 OAuth，采集不使用个人 Cookie。无权访问或原榜不可用时，改用 Google 新闻 `site:reddit.com/r/<社区> when:2d` 收录的 Reddit 帖子（16 个社区轮流出条，标题/时间/链接来自 Google 新闻，不含票数与评论数）；Google 新闻也无结果时才回退 [Hacker News 索引](https://hn.algolia.com/?query=reddit.com&sort=byDate&type=story&searchBy=url)。HN 时间、标题及票数不能用作 Reddit 热度。
- X（推特）：通过 Google 新闻的 `site:x.com` 索引收录 17 条检索，覆盖 AI 官方/研究者/产品、中文 AI 圈、科技公司、开源、生物医学、化学材料、医药临床、研究论文、航天、芯片硬件、冲突地缘、游戏电竞、财经宏观、中国观察等方向，来源标 X，链接经 Google 新闻跳转到原帖。只覆盖被该索引收录的帖子，不是 X 全量实时时间线。
- 2026-12-26 新闻信源扩容：新闻订阅从 87 个增至 173 个（14 个子类），新增 Google DeepMind、Google Research、NVIDIA、Microsoft Research、ArXiv、GitHub、Node.js、Go、Rust、Kubernetes、MDN、Vercel、WHO、Science、Cell、SpaceNews、Universe Today、CNBC、WSJ、BBC、Al Jazeera、France 24、NPR、GameSpot、GamesRadar、人民网等原站 RSS 与更多主题检索；每子类选入上限 12→18。6 个 Nature 订阅曾因 503 临时使用 Google 新闻同域索引。v28 起改用[期刊出版记录](#nature-期刊与选刊范围)。跨来源去重仍按链接与标题进行，独立域名计数规则不变。
- 热榜：聚合源 tophub.today 对云端 IP 返回 403 时，各平台改用原站公开接口（知乎 api.zhihu.com、抖音、快手、CSDN、贴吧、豆瓣电影、AcFun、懂球帝、36 氪、GitHub Trending、Product Hunt、IT之家 RSS）；部分平台采用公开备用榜单并单独标注（如 Reddit 的 Google 新闻收录 / HN 收录）。
- [Lemmy.World 科技](https://lemmy.world/c/technology?sort=Hot)按社区 Hot 排序，保留讨论链接和统计。访问原站请遵守[年龄要求和条款](https://legal.lemmy.world/tos/)。[Physics Stack Exchange](https://physics.stackexchange.com/?tab=hot) 与 Stack Overflow 热问展示作者、来源和每项许可，译题如有则保留原题。见[许可说明](https://physics.stackexchange.com/help/licensing)。
- 简报和榜单用材料编号解析出处。旧版按近似标题附加的关联链接不再作为引用展示或复制。来源类型按链接识别，模型仍可能误选编号，请打开原文核对。

### Nature 期刊与选刊范围

2026-12-26 复核，6 条原站 RSS 均返回 HTTP 503。v28 将期刊出版记录作为日常入口，两个索引依次读取，均无合格结果才回到 Nature 原 RSS。v30 将 3 个专题的选刊从 4 / 3 / 3 扩至 24 / 16 / 7 本，并按主学科补入两本综合刊的相关文章。单刊只取本刊。选刊与主学科分类只能近似恢复专题，具体收录会受索引时间、覆盖范围和条数上限影响。

| 栏目 | 期刊范围 | 优先渠道 |
| --- | --- | --- |
| [Nature](https://www.nature.com/nature/journal-information) | Nature | Crossref |
| [Nature Chemistry](https://www.nature.com/nchem/journal-information) | Nature Chemistry | Crossref |
| [Nature 药物发现](https://www.nature.com/nrd/journal-information) | Nature Reviews Drug Discovery | Crossref |
| [Nature 生命科学](https://www.nature.com/subjects/biological-sciences) | 24 本，含 Nature Genetics、Nature Cell Biology、Nature Biotechnology、Nature Microbiology、Nature Medicine、Nature Methods、Communications Biology 等 | Europe PMC |
| [Nature 材料科学](https://www.nature.com/subjects/materials-science) | 16 本，含 Nature Materials、Nature Nanotechnology、Nature Reviews Materials、Communications Materials、npj Computational Materials、NPG Asia Materials 等 | Crossref |
| [Nature 化学研究](https://www.nature.com/subjects/chemistry) | 7 本，含 Nature Synthesis、Nature Catalysis、Nature Chemical Biology、Nature Reviews Chemistry、Nature Chemical Engineering、Communications Chemistry、Polymer Journal | Crossref |

- [Crossref](https://www.crossref.org/documentation/retrieve-metadata/rest-api/) 使用出版者登记的 `published-online`，[Europe PMC](https://europepmc.org/RestfulWebService) 使用 `electronicPublicationDate`。单刊读取最近 36 条候选，专题按每本 16 条估算初始页容量，单次最多 240 条。专题内有期刊未出现在本页时，最多再向另一索引补查一次缺失刊号。只认完整在线发表日期。题录登记时间、纸刊月份和抓取日不用于推算发表日。按[期刊表](site/nature.js)交叉核对 ISSN 和 DOI 的期刊编号，两个索引分开限速。
- [OpenAlex](https://openalex.org/) 只从 Nature Communications 和 Scientific Reports 的公开题录补充跨刊文章。按主学科编号筛选生命科学（11、13、24、28）、材料科学（25）和化学研究（16、15），每个专题最多 80 条。排除已标记撤稿或非正文的记录，核对 ISSN、期刊编号、主学科与 DOI。依据其 publication_date 展示，可能与其他索引的线上日期不一致。主学科只保留一项，跨学科论文可能遗漏。
- [论文库](https://wuge1481.github.io/infodiff/#papers) 汇总近 30 天的有效题录，按 DOI 去重。单刊与选刊复用新闻候选，另有缺刊补查与跨刊补充。新闻精选不超过每来源每子类 4 篇，优先留出不同期刊的位置。论文库的 9 路状态独立计算，某路失败时只沿用该路仍在 30 天内的题录，并注明原采集时间。跨刊标签和专题指向同一批记录，不能直接相加。
- 看板用 DOI 生成原站文章链接。点「复制 DOI」可在图书馆检索，点「Crossref 题录」或「Europe PMC 题录」查看对应索引的公开 JSON 记录。两个索引的收录时间不同，同一篇新稿有可能暂时只出现在其中一个索引。部分原文可能需要订阅或暂时不可达。仅展示书目信息，不转载付费全文。
- 来源状态的数量是该次响应经过校验、日期过滤和去重后的条数。各索引收录范围和延迟不同，这项数字不能用于比较期刊发文量。

### 七路新闻源复核

2026-12-26 复核时保留 30 天筛选、同文去重和原始发布日期。浏览器打开[分类新闻](https://wuge1481.github.io/infodiff/#news)后展开「查看状态」，可以搜索原名、现名、域名或错误原因。一个入口改用另一家媒体时，只计入一次，选入的文章由实际发布者署名。旧筛选链接提供跳转提示。以下日期是当次核对结果，服务可能继续调整。

| 入口 | 复核与现在的取法 |
| --- | --- |
| Nature 药物发现 | [原订阅](https://www.nature.com/nrd.rss) 多次返回 503。现用 Crossref 和 Europe PMC 核对同刊题录，详见上表。 |
| France 24 | [英文 RSS](https://www.france24.com/en/rss)在不同轮次有 200 和 403。优先直连，失败后用 Google 新闻英文索引，要求有日期且发布方属于 france24.com。 |
| WHO 新闻 | 旧 RSS 中有 2020 年原稿带 2026 年时间。现读 [WHO 新闻室](https://www.who.int/news)的公开列表，按文章路径匹配[官方中文稿](https://www.who.int/zh/news)，标题、链接使用同一语言。英文列表不可用时可独立使用中文列表。 |
| WSJ 市场 | 旧订阅最新条目为 2025-01-27。改用[道琼斯现行市场订阅](https://feeds.content.dowjones.io/public/rss/RSSMarketsMain)，仅收录 WSJ 原文。部分原文需订阅。 |
| 人民网时政 | 旧 RSS 停在 2025-06-05。取[人民网首页](https://www.people.com.cn/)内时政频道带日期的文章链接。只精确到日，部分原文为 HTTP 链接。 |
| MDN 博客 | [原站](https://developer.mozilla.org/en-US/blog/)和[订阅](https://developer.mozilla.org/en-US/blog/rss.xml)最新为 2026-06-15。v30 停止请求这条订阅，开发栏目首选 [WebKit 官方博客](https://webkit.org/feed/)，再试 [Smashing Magazine](https://www.smashingmagazine.com/feed/)。两路都缺稿时核对 [Mozilla 正式版本日期](https://product-details.mozilla.org/1.0/firefox_history_major_releases.json) 和 [MDN 开发者说明目录](https://developer.mozilla.org/en-US/docs/Mozilla/Firefox/Releases)。排除预览版，按正式版发布日期展示。缺稿时继续依次核对 [GitHub 正式版](https://github.com/mdn/browser-compat-data/releases)和 [npm 包](https://www.npmjs.com/package/@mdn/browser-compat-data)登记的发布时间，排除草稿、预发布与 nightly。 |
| VG247 | [综合订阅](https://www.vg247.com/feed)和[新闻订阅](https://www.vg247.com/feed/news)最新为 2026-06-02，旧攻略修改时间不算新闻。v30 停止请求两条旧订阅，直接用 [AUTOMATON](https://automaton-media.com/en/feed/) 的新闻、采访和专题，排除攻略。缺稿时再试 [RPG Site 新闻](https://www.rpgsite.net/news) 与 [VGC](https://www.videogameschronicle.com/feed/)。 |

## 模型和其他信息

- [同档比较](https://wuge1481.github.io/infodiff/#airank/fair) 使用 [UnifyBench](https://unifybench.ai/data) 的原创家族聚合评级与配置提示，署名并链接当期有日期的发布和对应聚合文件。[首期 2027-01-01](https://unifybench.ai/data/snapshots/sha256-cce34fbf221fba758d35480ec7815bb00210c04ff9c1b9acb6a594e5d75b73ef.json) · [聚合结果](https://unifybench.ai/data/artifacts/sha256-2c5e7dfb00f8af8b9badb33529c09299d23155df6a489f70a987c7f956d0092b.json)。二次计算由本站完成。复用许可不包括其上游原分、材料、商标或图形。本站不转发该下载包与逐题内容。
- [LMArena](https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset) 的标档表取最新分类，保留票数、区间及来源。显式任务反馈按[方法说明](https://arena.ai/blog/agent-arena-methodology/)保留原始 IPS 单位。本站做档位筛选、配对与历史统计。[Vals AI](https://www.vals.ai/benchmarks/terminal-bench-4-1) 的终端、[程序重建](https://www.vals.ai/benchmarks/programbench)、[迁移](https://www.vals.ai/benchmarks/code-migration-v1-1)、[形式化](https://www.vals.ai/benchmarks/autoform_hard)及[桌面操作](https://www.vals.ai/benchmarks/cua_work)取公开任务表。两方原数据注明 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。
- Epoch AI, ‘Capabilities & benchmarking’. Published online at [epoch.ai](https://epoch.ai/benchmarks). [下载说明与许可](https://epoch.ai/benchmarks/use-this-data) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。只用 Epoch AI 内部表，选取双重标档行，将均分与标准误变为百分制，由本站排名。不转载第三方外部数据集。
- ReLE Benchmark Team. (2023, June 4). [ReLE — Really Reliable Live Evaluation for Chinese LLMs](https://github.com/jeinlee1991/chinese-llm-benchmark) ([首期 v5.13.12](https://github.com/jeinlee1991/chinese-llm-benchmark/tree/667b7ff7af58bda3b1524399a50d7a33c1782cb4)) [Computer software]. GitHub. 仅引用公开的分项统计事实及版本出处，不转载试题。本站另算中文六项和模拟客服双项均值，逐月快照均链接当期提交。中文短卷为本站原创。
- [v3 综合体验](https://wuge1481.github.io/infodiff/#airank/v3)按任务组合公开评测与用户偏好。[计分说明](docs/MODELS.md)列出各项来源、权重、版本与配置处理。不同来源的题目或投票可能重叠。报价和用量只用于另行估算[性价比](https://wuge1481.github.io/infodiff/#airank/value)。
- [LMArena 榜单数据](https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset)采用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。本站按分类取最新榜前 50 条，保留模型配置、发布日期、名次、区间和票数，对分数及区间四舍五入并翻译字段。[文档分析](https://arena.ai/leaderboard/chat/document)使用 `document_style_control` 的 `overall`，[长提问](https://arena.ai/leaderboard/chat/text/longer-query)使用 `text_style_control` 的 `longer_query`。两项反映用户对回答的偏好，不能换算为固定输入长度下的准确率。长提问和中文分类可能与文本总榜共享样本。
- [OpenRouter 模型接口](https://openrouter.ai/api/v1/models)提供路由、价格、[Artificial Analysis](https://artificialanalysis.ai/leaderboards/models) 指数和 [DesignArena](https://intelligence.ai/leaderboard) 作品偏好。AA 的 `coding_agent_index` 按主路由去重，取前 20 条，仅计入 v3 的编程开发维度。DesignArena 的全栈开发、移动应用、电子表格、SVG 和 3D 赛道各自保留原榜 Elo。不同赛道的 Elo 不能直接相加。
- [Vals AI 科学任务](https://www.vals.ai/benchmarks/science_index)用于 v3 数学科学维度，[Vals Index](https://www.vals.ai/benchmarks/vals_index)用于 v1 和 v2。本站选取成绩和名次、翻译字段并计算相对分，遵循 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。[Vectara HHEM](https://github.com/vectara/hallucination-leaderboard) 的摘要一致性仅反映特定材料的摘要任务，附回答率，见[原项目许可](https://github.com/vectara/hallucination-leaderboard/blob/main/LICENSE)。
- [Source: BenchGecko](https://benchgecko.ai/) 为 v1 和 v2 提供替代综合来源。本站从[公开 API](https://benchgecko.ai/api-docs)选取有名次的型号、综合分与名次，自行匹配型号、计算相对排名并记录变化。请保留链接和署名，遵循[使用条款](https://benchgecko.ai/terms)。v3 不计入该综合分。
- [BenchLM.ai](https://benchlm.ai/) 的[官方组件](https://benchlm.ai/embed)在独立页加载。本站旧授权副本按 [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/) 署名展示、筛选、匹配型号并复算历史相对排名。[现行数据条款](https://benchlm.ai/terms#data-access)不允许通过免费内部分析接口向公开站供应新分数。公开总榜和下载不使用这些内部数据。

[模型历史走势](https://wuge1481.github.io/infodiff/#trends) 由本站 [AI 榜历史提交](https://github.com/wuge1481/infodiff/commits/main/site/data/airank.json) 提取。原始成绩、名次和 OpenRouter 报价使用快照当时的数据。历史回算与固定对手是本站衍生统计。各指标的来源、署名、回算规则与缺测限制见[模型说明](docs/MODELS.md#模型历史走势)。[快照索引](https://wuge1481.github.io/infodiff/data/ai-history.json) 与各月分卷随既有抓取流程更新。

[信息差 AI 总榜与模型实验室](docs/MODELS.md) 列出原榜、计分门槛、发布版本匹配和使用限制。v30 增加 [SimpleBench](https://simple-bench.com/)、[MathArena](https://matharena.ai/)、[Terminal-Bench](https://www.tbench.ai/) 与 [EQ-Bench](https://eqbench.com/) 四张公开成绩表。只读取原站的公开榜单字段，不收录考题和回答。其中 v1 与 v2 只采用 SimpleBench，v3 还采用 MathArena 的预期表现和 Terminal-Bench 的整套工具配置成绩。导出的分值及归属同样遵循各自数据源的条款。历史备用测评记录标有样本和日期，不与新榜拼接。免费文本报价不保证额度和可用性。本地显存按量化和上下文条件估算。

- [AI 福利](https://wuge1481.github.io/infodiff/#perks)（`perks.mjs` → `site/data/perks.json`）：国内平台的注册赠送、代金券、邀请奖励、学生福利与活动有效期，整理自社区维护的 [FreeLLM-API-KeyHub](https://github.com/guihuashaoxiang/FreeLLM-API-KeyHub)；页面只保留平台官方入口，不保留邀请/推广链接，社区核实日期见各卡片备注。海外免费 API 的社区自动探测状态、免费模型数和探活计数来自 [freellm.net 免费 LLM API 状态目录](https://github.com/open-free-llm-api/awesome-freellm-apis)（`status.json`），模型说明、模型列表与国家/地区来自 [awesome-free-llm-apis](https://github.com/mnfst/awesome-free-llm-apis)。任一来源抓取失败时沿用上一次成功的数据，并在页面标注。活动规则、额度与探测结果随时会变，本页只做索引，以官方页面为准；不收集任何个人账号或密钥。
- [新番时间线](https://wuge1481.github.io/infodiff/#anime)（`anime.mjs` → `site/data/anime.json`）：上一季 / 本季 / 下一季的季度番表（标题、原名、封面、类型、话数、放送状态、制作公司、简介与评分）与“下一话放送时刻”来自 [AniList](https://anilist.co/) 公开 GraphQL 接口；每周放送日按北京时间换算，放送时间以官方与电视台公告为准。中文周表来自 [Bangumi 番组计划](https://bgm.tv/calendar) 公开日历接口（条目名称、评分、在看人数）。任一来源抓取失败时沿用上一次成功的数据，并在页面标注；从未取到数据的板块会明确提示本轮不可用。

天气以各预报来源和发布时间为准。游戏价格、折扣和官方动态以 Steam 原文为准。动态插画为项目生成的 SVG 和样式。个人上传图片仅由本浏览器使用，分享主题不会携带图片。

## 工时与新番口碑

- [工时榜](https://wuge1481.github.io/infodiff/#careers/hours)用国家统计局行业工资和《中国劳动统计年鉴》城镇就业人员调查周的工时作估算。数据台转载的八张表、年份和计算限制见[工时口径](docs/WORK.md)。官方地区公告、补充来源和审核标准见[各地薪酬](docs/PAY.md)。
- [新番口碑](https://wuge1481.github.io/infodiff/#anime/ratings)展示 [AniList](https://docs.anilist.co/guide/terms-of-use) 的均分及评分分布人数、[Bangumi](https://github.com/bangumi/api) 的评分及人数，以及通过 [Jikan](https://jikan.moe/) 公开接口查询的 [MyAnimeList](https://myanimelist.net/) 评分与评分人数。Jikan 为非官方接口。只处理已播且对应本站季度样本的作品，资料不全会缺项。查看状态、条目页与采集时间可核对数据。三站用户可能重合，不能把评分人数加总当成独立观众。
- 实时接口未覆盖的作品可从 [meesvandongen/anime-dataset](https://github.com/meesvandongen/anime-dataset) 的公开 MyAnimeList 档案交叉查询。只取当季范围内核对 ID 和首播日期的评分与评分人数。档案日期来自数据文件的 Git 提交，各条目可能分批更新。七天内的版本可补缺，不重复计入 Jikan 已有分数。无法确认版本时不引入新分。可从口碑页跳转核对具体提交。
- 跨站映射参考 [bangumi-data 贡献者](https://github.com/bangumi-data/bangumi-data)（[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)）。本站抽取相关季度的作品 ID 对照，结合首播日期等筛选，不收录其完整数据库。MAL 按 AniList 返回的 MAL ID 核对。十进制换算、多站中位与分差由本站计算。旧值、无评分人数和未满足门槛的数据不参加排名。榜单不代表任何原站推荐。

## 更正

可从 [共建入口](https://wuge1481.github.io/infodiff/#community) 提供原站地址、日期、站内位置和建议更正。涉及隐私或凭据时请按 [安全说明](SECURITY.md) 私下联系。

### 历年模型档案

[历年档案](docs/MODEL-ARCHIVE.md) 为静态资料。使用 [Arena 官方数据集](https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset) 的选定分卷，遵循 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。[SWE-bench 官网仓库](https://github.com/SWE-bench/swe-bench.github.io) 标注 [CC BY-NC 4.0](https://github.com/SWE-bench/swe-bench.github.io/blob/193160a463a435d05cf44a1fa9dc5eac832113c3/LICENSE)，相关数据限非商业用途。保留发布记录，做标识归一、精度处理、日期选择和缺测筛选，另算 Arena 领先占比与 SWE-bench 各期解决率排名。

[jvrck/OpenRouterList](https://github.com/jvrck/openrouterlist) 的原始 MIT 声明附在[资料署名](site/series/NOTICE.txt)。周快照和变价记录来自该第三方存档，附带的 Artificial Analysis 与 DesignArena 评测按原字段区分。保留各权利人对数据及标识的权利。分发本批资料时请保留相应的署名、许可、链接和处理说明。
