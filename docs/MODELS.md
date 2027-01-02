# 信息差 AI 总榜与模型实验室

没有保存版本偏好时，AI 总榜默认打开 [v3 综合体验](https://wuge1481.github.io/infodiff/#airank/v3)。主动切换榜单版本会在本浏览器记住选择，仅打开分享链接不会改变偏好。可到[原始榜单](https://wuge1481.github.io/infodiff/#benchmarks)核对任务、原分和样本，或在[模型实验室](https://wuge1481.github.io/infodiff/#models)自行设定权重。

## 选择榜单

| 入口 | 适合回答的问题 |
| --- | --- |
| [v3 综合体验](https://wuge1481.github.io/infodiff/#airank/v3) | 同一产品版本在多种任务与公开配置中的相对表现如何？ |
| [性价比](https://wuge1481.github.io/infodiff/#airank/value) | 按自己的文本用量和预算，哪些入榜型号值得比较？ |
| [v2 标准分](https://wuge1481.github.io/infodiff/#airank/v2) | 继续用 v52 的来源和算法看本期，BenchLM 无效时可用 BenchGecko 替代。 |
| [v2 原规则看本期](https://wuge1481.github.io/infodiff/#airank/v2/original) | 本期撤去 BenchGecko 后，用原来的来源和门槛能排出哪些型号？ |
| [v2 经典版](https://wuge1481.github.io/infodiff/#airank/v2/classic) | 固定在 2026-12-28，按那期原始六源重算成绩。 |
| [v1 得票率](https://wuge1481.github.io/infodiff/#airank/v1) | 在共同评测中，一个型号平均能赢得多少票？ |

## v3 综合体验

### 八个维度与使用场景

表中为原始权重，单位为百分比。切换到[日常中文](https://wuge1481.github.io/infodiff/#airank/v3/daily)、[编程开发](https://wuge1481.github.io/infodiff/#airank/v3/dev)或[八维等权](https://wuge1481.github.io/infodiff/#airank/v3/equal)时，使用同一期原始成绩，重新检查覆盖度和入榜条件。

| 维度 | 综合体验 | 日常中文 | 编程开发 | 八维等权 | 计分依据 |
| --- | ---: | ---: | ---: | ---: | --- |
| 通用推理 | 20 | 15 | 15 | 12.5 | AA 智能指数、ARC-AGI-2、SimpleBench 常识推理 |
| 编程开发 | 20 | 10 | 30 | 12.5 | LMArena 网页开发、AA 编程智能体指数、DesignArena 全栈开发 |
| 智能体 | 15 | 10 | 25 | 12.5 | Terminal-Bench 终端任务、DesignArena 电子表格与移动应用 |
| 对话偏好 | 15 | 25 | 5 | 12.5 | LMArena 文本对话 |
| 数学科学 | 10 | 5 | 10 | 12.5 | MathArena 数学竞赛预期表现、Vals AI 科学任务 |
| 长文信息 | 10 | 10 | 5 | 12.5 | Vectara 摘要一致性、LMArena 文档与长提问偏好 |
| 中文体验 | 5 | 20 | 5 | 12.5 | LMArena 中文对话 |
| 视觉创作 | 5 | 5 | 5 | 12.5 | DesignArena 的 SVG 与 3D 设计 |

这些数据反映公开任务中的表现。终端成绩受执行工具与推理预算影响，数学预期表现含上游对未测题的估计。网页作品偏好无法说明程序能否通过测试，SVG 和 3D 作品只覆盖部分视觉创作任务。文档与长提问没有统一的输入长度，上下文容量不计分。中文、长提问和文本总榜的投票可能重叠，综合指数与专项也可能共用试题。现有汇总数据无法逐题去重。

### 从原分到名次

1. **检查当期证据。** 对照快照日，优先使用原榜日期，未提供时取采集日。排除沿用旧榜、备用样本、指标变化、无有效日期、超前超过一天或相隔超过 45 天的来源。LMArena 每项至少 50 票，Vectara 摘要任务回答率至少 90%。每张表至少需要 5 个可比产品版本，且分数有差异。
2. **识别版本与配置。** 优先采用精确的 OpenRouter 路由，排除无效路由及 `:free`。无路由时核对厂商和完整型号，保留产品名里的 Max、版本号、日期和预览后缀。对应多条路由时不猜测。ARC 缺厂商时依赖全局唯一的完整型号，Vectara 的型号标识须与已知路由完全相符。Terminal-Bench 保留工具和配置，排除多模型路由。
3. **每个版本在一张表中只占一个位置。** 对 LMArena、MathArena 和 SimpleBench 在名称末尾用括号明示的推理档、Terminal-Bench 明示的工具组合，保留各条原名和原分。相同配置重复出现时剔除该配置。对同一发布版本在同一张表的有效配置取中位数，偶数条时取中间两项的平均值。该值概括公开配置，不能当作某个特定档位或裸模型的实测值。比较具体配置时请查原榜。
4. **换到同一相对尺度。** 在该表的有效版本中计算 `100 ×（分数更低的版本数 + 同分版本数 ÷ 2）÷ 有效版本总数`，同分版本包含自己。参照池在总榜筛选前确定。ARC 与 Vectara 通过质量筛选但未匹配到产品的记录，仅保留作同表百分位参照，不跨榜计分或补报价。只收录上游前列的榜单会影响相对位置。分值不表示答题正确率。
5. **先算维度，再算总分。** 同一维度内先平均同一机构的各张表，再对有成绩的机构等权平均。例如文档和长提问先合成一项 LMArena 分数，再与 Vectara 平均。最终用 `各有效维度的分数与权重乘积之和 ÷ 有效权重之和`。缺测不补零、不借用其他版本，也不沿用旧成绩。
6. **检查能否排名。** 至少覆盖 5 维、所选方案原权重的 70% 和 3 组评测机构。通用推理与数学科学至少有一项，编程开发与智能体也至少有一项。日常中文还要求有中文体验成绩，编程开发方案还要求有编程开发成绩。其余列入观察名单。达标版本少于两个时暂停排名。按未舍入分数降序排列，分差小于 `1e-10` 视为同分并列。

可按[计算代码](../site/consensus-v3.js)和[来源说明](../SOURCES.md#模型和其他信息)复核。覆盖率相同的型号可能缺少不同任务。特别关注一项任务时，优先比较该项的原始成绩和配置。价格、使用量和 AI 生成的点评均不改变能力分。

### 回测如何解读

[回测脚本](../ops/check-v3.mjs)用当前 v3 规则复算 Git 中的历史原榜。配套回测是静态版本快照，默认截止 [e55a6b3](https://github.com/wuge1481/infodiff/commit/e55a6b34f0a0bf0c79bd6101b95ee92a92807ec0)。在有完整历史的开发副本中运行 `node ops/check-v3.mjs` 可复核，使用 `--through=HEAD` 可以另看后续记录。每个榜单日期取最后一次能排出综合体验名次的快照。历史缺项保持为空，不能用之后接入的新榜回填。

回测分别以文本、中文、网页开发和终端任务为目标。计算 v3 预测分前移除目标所在机构的所有表，再与同一期 v2 及目标榜都有记录的型号比较。为了在移除整组后仍可比较，验证样本只要求其余至少 3 维、2 组机构，每组至少 5 个共同型号。这是回测用的条件，日常入榜门槛见上文。

在每组内逐对比较次序，目标原分相同的对跳过，预测同分计半次一致。同一目标榜的整表配置名与原分均相同时只取首次符合条件的记录，最后对各组的同序比例等权平均。重叠样本、短期数据与跨机构共用题目仍会影响结果。回测只说明与这些历史目标的次序吻合程度，无法据此证明某套权重普遍最佳。

本轮 43 份快照中 33 份可以排榜，覆盖 2026-12-14 至 2027-01-02 的 20 天。20 张不同目标表共有 2,015 次有效配对，其中的型号会重复出现。

| 验证口径 | 跨组平均同序率 |
| --- | --- |
| v2 本期标准分规则 | 79.52% |
| v3 综合体验 | 68.95% |
| v3 八维等权 | 72.41% |
| v3 日常中文权重 | 70.77% |
| v3 编程开发权重 | 63.16% |
| v3 综合体验只移除目标表，保留同机构其他榜 | 73.68% |

v2 在这批样本上更接近目标榜。19 张目标表来自 LMArena，唯一一张终端任务表上开发权重为 84.81%，综合体验为 82.23%。剔除 LMArena 后，中文这一维也随之缺测，因此上述日常中文的结果只检验其余维度的权重。样本不足以用来拟合全局权重，本站保留原定综合方案作为场景入口，同时提供等权对照和 v2。

## v3 性价比

[性价比榜](https://wuge1481.github.io/infodiff/#airank/value)使用当期 v3 综合体验的入榜型号和分数。默认按每月 100 万输入和 25 万输出 Token 估算，可改用量、最低能力分、美元月预算及是否接受阶梯起价。输入与输出量至少一项大于零。

- **预计月费**按 `（月输入量 × 每百万输入价 + 月输出量 × 每百万输出价）÷ 1,000,000` 计算，单位为美元。用能力分除以预计月费得到每美元分数。先按最低分、预算及阶梯价条件筛选，再降序排列，同值并列。低价会放大比值，可先设一个符合任务需要的最低分。
- **核价**只接受同一 OpenRouter 路由的正数输入和输出单价。按快照日对照各榜的北京时间采集日，跳过沿用、备用样本、日期异常或相隔超过 7 天的记录。缺少完整报价、零价、免费路由或同路由有效报价及阶梯标记冲突时不排名。付费路由附带的免费链接不能用作免费报价。
- **价格与能力前沿**保留当前条件下找不到更便宜且分数不低、也找不到同价且分数更高的型号。搜索和只看前沿不改变名次。导出包含本次用量、预算、筛选条件、完整排名和排除原因。

这里估算的是文本 API 牌价。阶梯按起价，实际费用可能超出预算。未单列缓存折扣、额外推理消耗、工具、订阅、代理、多模态和税费。能力分是相对位置，分数翻倍不保证任务效果翻倍。详见[测算代码](../site/ai-value.js)。

## 信息差 AI 总榜 v2.0

[标准分 v2](https://wuge1481.github.io/infodiff/#airank/v2) 和[原版得票率 v1](https://wuge1481.github.io/infodiff/#airank/v1) 共用同一份当期公开快照。旧的 `#airank/method`、`#airank/watch`、`#airank/compare/…` 仍走 v1。

### 经典版与原规则看本期

- [经典版](https://wuge1481.github.io/infodiff/#airank/v2/classic)固定使用 [2026-12-28 的原始快照 77d3266](https://github.com/wuge1481/infodiff/blob/77d326681dbfe798227870b4453a566c8e6afa7d/site/data/airank.json)。从当期 BenchLM、Epoch ECI、AA 智能指数、Vals Index、SimpleBench、ARC-AGI-2 重算名次。价格、观察名单和偏好数据也来自该期，不能用来估算当下费用。随站保存的是复算所需字段，精简副本的文件摘要与完整原件不同。
- [原规则看本期](https://wuge1481.github.io/infodiff/#airank/v2/original)从本期快照撤去 BenchGecko。BenchLM 缺失、沿用或过期时保持缺测，仍按 v2 原门槛判断能否排名。没有将经典版的成绩带到本期。
- [最近完整六源回看](https://wuge1481.github.io/infodiff/#airank/v2/previous)按历史记录找最近一次完整六源，日期可能与固定经典版不同。

### 2027 年 1 月起的来源调整

- [BenchLM 公开数据导出](https://benchlm.ai/terms#data-access)已退役。[实时原榜](https://wuge1481.github.io/infodiff/benchlm.html)直接加载官方嵌入组件，保留署名。综合榜及八个专题各可选前 5 至 25 名。本站不读取组件成绩，不把免费内部分析接口的返回值放入公开快照。
- [旧六源回看](https://wuge1481.github.io/infodiff/#airank/v2/previous)按采集时间查找最近一次包含 BenchLM 的完整六源快照，并从当时的参照池和原分复算。榜单日期与北京时间采集日可能不同。旧授权副本保留原时间和许可，停止更新后仅用于回看。
- 本期综合来源中的一个名额改用 [Source: BenchGecko](https://benchgecko.ai/)。[公开接口](https://benchgecko.ai/api-docs)按 `avg_score` 排序，本站读取首页最多 200 个型号，只收有官方名次的记录。只取本站所需的型号标识、综合分和名次，不复制其余原始评测。综合分使用上游计算值，评测覆盖随型号变化，底层试题可能与其他榜重合。详见[计算方法](https://benchgecko.ai/methodology)与[使用条款](https://benchgecko.ai/terms)。
- `benchlm` 和 `benchGecko` 各自保留标识、日期、量表和曲线。当期 BenchLM 有效时优先使用原来源，否则只用有效的 BenchGecko。两者不同时投票，不补旧分。两者均不可用时，页头标明实际来源和参照数量，按原门槛决定能否排名。同一模型跨期分数变化也可能来自参照池或评测集合调整。
- 「模型实验室」保留旧权重和已保存的个人方案。选择「当期综合」可对 BenchGecko、Epoch 和 AA 按 40、30、30 试算。这一选择不会影响公开总榜。

### 免费个人复算

需要本机 Node.js 22.18 或更新版本，另备自己的 [BenchLM Data](https://data.benchlm.ai/account) 免费只读密钥。若只看网站的原榜或旧版回放，无需密钥。

在项目根目录的交互终端运行 `node ops/benchlm-personal.mjs`。程序先检查公开快照的日期，再提示输入密钥，输入不回显。每次只向固定的 BenchLM Data 接口请求一次当期综合前 60 名。它在内存中排除替代源，按原六源的 v2 计算并在终端显示结果，附 v1 得分。数据不齐时终止。工具不写文件、不接受命令行密钥，不接入网站或 CI。请勿公开输出、提交密钥或将终端内容转发到日志。免费额度与使用范围以[官方说明](https://benchlm.ai/data/access)为准。

### 如何读 v2

- 先用 v1 的精确版本匹配、时效检查、综合来源和共同对手门槛，得到当期参照池。每个来源只取池中有该项有效原分的模型。对同一来源，以总体标准差计算 `z = (原分 − 当期均值) / 总体标准差`。至少两个有效样本且标准差大于零才计入。
- 参照池中至少有四项有效成绩、其中至少两项来自本期三个综合来源（BenchGecko 或历史 BenchLM、Epoch ECI、AA） 才可入榜。其余留在[观察名单](https://wuge1481.github.io/infodiff/#airank/v2/watch)。少于两个模型达标时暂停排名。缺项显示横线，不补 0、均值、旧版本或另一种推理配置。来源中没有匹配记录也不能据此断言开发者从未评测。
- 六项固定等权，每项权重 1，仅以已测项权重之和为分母。先标准化再求平均，可以保留分差。低于参照平均的分数可以为负。分数及各自的参照样本随快照变化，模型缺项组合不同，结果不能当作绝对能力或正确率。
- 按未舍入得分降序，差距不超过 `1e-10` 视为同分并列。显示三位小数。以当档最高分为界，差距不超过 0.05 属于同档，不沿相邻小步无限延伸。分档是阅读约定，不能解释为统计显著性或等效性检验。
- 固定这期入榜池、各源均值和标准差，每次对所有型号移除一个来源再排名。展示的范围包括原名次，仅说明对来源选择的敏感度。 [直接交手](https://wuge1481.github.io/infodiff/#airank/v2/compare)仍展示共同成绩和胜负，让读者看清两种算法的差异。
- [人类偏好](https://wuge1481.github.io/infodiff/#airank/v2/preference/arenaChinese)提供文本、中文、网页开发三条 LMArena 赛道，保留原配置、分数区间、名次、票数与出处。同一型号的不同推理档单列。偏好、价格、用量和生成式解读均不参与 v1 和 v2 总分。

### 同一组来源下，顺序会变吗

[同源对照](https://wuge1481.github.io/infodiff/#airank/v2/common)用于检查不同的缺项组合会怎样影响先后。原 v1 和 v2 都保留。选定的来源、参考模型和榜单日期可从 v2 的 JSON 导出复核。[实现](../site/comparable.js)和[测试](../tests/common37.test.mjs)均可离线运行。

1. 枚举当期有效的来源组合，至少四项且其中至少两项来自本期三个综合来源。每组至少两个已入榜模型完整参测。默认选覆盖模型最多的组合，数量相同时优先更多来源，再按固定顺序选择。配置失效时明确提示。
2. 固定各来源在原 v2 参照池算好的均值和总体标准差，仅保留所选各项均有有效值的型号。所选标准分等权平均。缺项型号可展开看原因，搜索不会让名次或分母改变。按 v2 的同分和分档规则展示。
3. 先在相同参赛者中按原 v2 分重排，再计算与同源分名次的差。因此移除未完整参测的型号本身不会制造名次上升。完整样本可能偏向资料较多的型号，不能从中推断未入选模型的相对实力。
4. 两两复算取两款型号的全部共同有效项，也要求四项且其中两项综合评测。原分和同源分严格反向才记入次序互换。近分单列。每对的共同项可能不同，不能把各对的先后拼接成全局名次。共同覆盖不足时只列原始成绩。

### 权重选择与可复算性

主榜使用最容易复算的固定等权。不同来源可能共用题目或能力，缺少足够数据量化每项独立贡献。对照方案把 AA 与 SimpleBench 的权重各设为 0.5，另外四项仍为 1。参照样本和缺测门槛完全相同。展开「权重对照」查看当前快照的前三名是否变化、每个模型的两种分数和名次变化。权重不会随得分高低或第一名是谁自动调整。

在 [8987ac3 的历史分卷](https://github.com/wuge1481/infodiff/tree/8987ac3/site/data)上用 `node ops/check-weights.mjs 2026-12-27` 复算，14 个至少有三个入榜模型的日终快照中，两种权重的前三顺序一致。12 月 27 日当时的 34 个模型中有 9 个换位。逐次移除一个来源，共 64 轮、1,346 个模型名次对照，等权和双半权平均绝对名次偏移分别为 0.4398 和 0.4250。相邻快照可能重复，观察期很短。该差异不足以支持把某一项永久降权。后来补入的快照可能改变结果。

[计算和导出代码](../site/consensus-v2.js)提供被纳入参照池的全部原分、各源实际样本数、均值、总体标准差、计分权重、分档、去掉每项后的名次和半权试算。下载 JSON 时在支持 Web Crypto 的环境中，对总快照和六张源表各自的 `JSON.stringify` UTF-8 字节计算 SHA-256。总快照摘要与历史分卷的 `digest` 对应。原站提供版本号时一并列出，否则标注未提供，以来源日期和采集时间辅助复查。数据格式版本和算法版本分别记录。来源许可沿用下表和导出文件中的署名。

[历史走势](https://wuge1481.github.io/infodiff/#trends/mode=rank&metric=v2)从原有分卷中按每次快照回算，排除只在旁表出现的 AA 分数。仅使用该时点有投票权的来源和入榜池。缺测不连线，早期外部单项历史不拼成综合成绩。回算不更改 v1 分卷，历史版本对比可同时查两种算法。固定对手模式仍采用 v1。

## 信息差 AI 总榜 v1

[v1 总榜](https://wuge1481.github.io/infodiff/#airank/v1) 用同一套公开规则重算每个模型的相对得分。展开任意模型可看原分、原榜名次、对手数和敏感度。点有成绩的来源可直接在原榜筛选该型号。顶部搜索同时查总榜和[观察名单](https://wuge1481.github.io/infodiff/#airank/watch)。[两两对比](https://wuge1481.github.io/infodiff/#airank/compare) 的链接保留两个型号，打开时按当期数据计算。型号退出时会显示提示。

| 公开来源 | 使用的值 | 本站处理 |
| --- | --- | --- |
| [Source: BenchGecko](https://benchgecko.ai/) | avg_score | 当前综合来源，保留[上游名次](https://benchgecko.ai/methodology) |
| [BenchLM](https://benchlm.ai/methodology) | 综合成绩 | 旧版综合来源，限此前获许可的历史副本。Data from BenchLM.ai，遵循 [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/) |
| [Epoch AI](https://epoch.ai/eci) | ECI 点估计 | 综合来源，另可在原榜查看区间 |
| [Artificial Analysis](https://artificialanalysis.ai/leaderboards/models) | 智能指数 | 综合来源，经 [OpenRouter](https://openrouter.ai/rankings?benchmark=intelligence) 获取 |
| [Vals AI](https://www.vals.ai/benchmarks/vals_index) | Vals Index | 专业任务，遵循 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| [SimpleBench](https://simple-bench.com/) | 选择题 AVG@5 | 常识推理，排除人类基线及开放题 |
| [ARC Prize](https://arcprize.org/leaderboard) | ARC-AGI-2 | 抽象推理。其他任务版本及费用只作备注 |

1. 同版本识别优先采用 OpenRouter 路由 ID。无 ID 时只按唯一的厂商与完整型号匹配。忽略大小写、空白、下划线和连接号的书写差异，保留日期、版本和推理档位。ARC 缺厂商信息时仅允许全局唯一的完整型号。同一来源匹配多条配置则留空。零分是有效成绩，缺失值不补零。
2. 按数据快照日复核各榜时效。来源没标日期时使用采集日并注明。整体或个别原榜沿用旧版、距快照日超过 45 天、超前超过一天、日期缺失或指标变化时暂停相应计分。原榜页仍可查阅旧表。
3. 至少匹配 3 个来源，其中至少 2 个为综合来源。两个模型至少要有 2 项共同成绩才可对比。每个模型要能和其余候选中的至少三分之二、且至少 2 个对手对比。每轮同时移除不达标者，重复检查直到名单不再变。未达标的综合榜候选和近 30 天上架的其他型号进入观察名单，日期取 OpenRouter 上架日。
4. 每一对只在共同评测内投票。单项胜得 1 票、平得 0.5 票、负得 0 票。该对得票率等于所得票数除以共同项数。例如赢两项、平一项、输一项，得票率为 62.5%。对全部可比对手的得票率取算术平均，再乘 100，保留一位小数。同分并列，下一名跳过并列者占用的位置。筛选不改变对手或名次。
5. 固定本期入榜名单和可比对手，逐次去掉一个有效来源重算分数和名次。显示区间包含原名次和这些重算名次，用于判断结果对数据源的依赖。它没有统计置信区间的含义。
6. 模型范围、版本识别和缺测情况会影响排名。不同评测可能有共同试题，微小分差也可能在原站误差范围内。评测使用工具、推理预算、商业接口和本地部署环境都可能不同。总榜不直接衡量价格、用量、偏好、中文写作或特定任务的适用性。

### 复核与导出

点击「下载本期总榜」生成 JSON。包含方法版本、快照日期、来源与授权说明、全部入榜型号、对手数量、各来源计分证据和移除各来源后的名次。导出始终采用本期完整入榜样本。个人设置、观看历史与原榜长文本不会进入文件。分数的使用仍须遵守相应原站的数据条款。

可在项目根目录用 Node.js 22 从已有快照重算。该命令只读本地数据。

```sh
node --input-type=module -e "import {readFileSync} from 'node:fs'; import {buildIndex,indexExport} from './site/consensus.js'; const d=JSON.parse(readFileSync('site/data/airank.json','utf8')); console.log(JSON.stringify(indexExport(buildIndex(d)),null,2))"
```

### 专项与动态

- [MathArena](https://matharena.ai/) 采用原站预期表现，含项目反应理论补估。记录的模型发布日期与榜单更新时间分开显示。
- [Terminal-Bench](https://www.tbench.ai/) 采用原站当前展示版本、名次和解决率。保留模型、工具、推理档位、试验次数和区间半宽，避免把智能体系统的成绩算到基础模型上。
- [EQ-Bench 4](https://eqbench.com/) 展示多轮情境对话 Elo、区间及模拟情境数。留意原榜的生成日期和评审偏好。
- 上述三项、[新模型上架](https://wuge1481.github.io/infodiff/#benchmarks/fresh)、[Token 用量](https://wuge1481.github.io/infodiff/#benchmarks/usage)、价格、偏好榜及 AI 解读均不参与 v1 或 v2 计分。v3 将 MathArena、Terminal-Bench 和所列偏好榜用于对应维度。上述三项与 SimpleBench 的原始表由 [reference-rank.mjs](../reference-rank.mjs) 独立获取和回退。

## 模型历史走势

另有[历年原榜](MODEL-ARCHIVE.md)，独立呈现自 2023 年起的外部档案。两类日期、标识和名次分开，以下说明仅适用于本站快照。

[历史走势](https://wuge1481.github.io/infodiff/#trends) 使用本站已保存的 `site/data/airank.json`，不需要访问第三方接口或使用 AI 密钥。可从总榜展开型号进入，也可以在两两对比中带上双方。搜索框筛选型号和机构。版本组合只是一组快捷选择，A 和 B 可独立更换、交换，也可在 B 菜单中只看 A。旧型号只要在所选时段有观测就可以查看。

- **排名变化**可以看各次总榜、固定对手名次和有名次的原榜。名次越小，图上位置越高。
- **能力变化**按原量纲展示 BenchLM、Epoch ECI、AA、专题评测和各设计赛道的分数，也能选择本站相对得分。百分制的变化用百分点表示。评测题、服务端版本、参榜范围和测量误差都可能改变成绩。单次涨跌不能证明模型本身变强或变弱。
- **价格走势**分百万输入、百万输出和 100 万输入加 25 万输出的估算总价。单位是美元，组合费用等于输入单价加四分之一输出单价。按首尾有效观测计算涨跌，起点为零时只显示金额差。阶梯按起价，未计缓存、具体供应商和税费。没有报价就留空。早期价格保留两位小数，旧版 ECI 保留一位小数，精度内的微小变化会单独标注。
- **版本对比**默认找最近的共同记录。两栏必须来自同一次快照，缺失值不计算差。可点行名查看走势。型号按完整路由或唯一的厂商与全名识别。日期后缀、免费路由和不同推理档位不跨版本合并。首次观测只代表站内覆盖起点。

### 快照、日终与回算

按北京时间显示观察日。一天有多次有效抓取时，主图采用该日最后一份有效快照。可以切换到此前任意一次，或展开「逐次记录与出处」核对原始提交。缺少日期或成绩的地方断线，未进行插值。选中某天后可按左右方向键查看相邻观测。支持近 7、30、90 天、全部和自选日期。分享链接包含型号、指标、时段和选中的快照，不含个人搜索和设置。CSV 按所选指标逐次导出，版本对比导出各行，固定对手只导出日终。

首次回补检查了 main 从建站至 [10a90f7](https://github.com/wuge1481/infodiff/commit/10a90f70a829e7af5a31b05deb64e6c5a03ebc0d) 的 38 次榜单文件变化。4 次删除重置没有成绩，其余 34 份观测覆盖 2026 年 12 月 11–26 日。早于 12 月 11 日的新闻与简报不含可还原的逐型号评测。12 月 13 日起才有价格及足够的综合来源。首批数据涵盖 202 个独立型号标识、49 项原始指标，日终有报价的共 168 个型号，有总榜名次的共 50 个型号。各型号与各指标的可用日期不同。

[总榜 v1 启用](https://github.com/wuge1481/infodiff/commit/273e90f) 前的排名标为「历史回算」。只使用当时归档的数值，按上文同一总榜规则重算。旧 AA 用原始路由，早期设计榜附带的 AA 原分可以展示，但没有原榜名次也不增加总榜计分来源。旧版 text 混合多个赛道，不和当前网页制作 Elo 拼接。v4 的 BenchLM 只保留 slug，用[首份结构化榜](https://github.com/wuge1481/infodiff/blob/5062e665fdabfa39fd44fc3c2ada5de94ea1ac36/site/data/airank.json)内唯一相同的 slug 识别型号，不能拿后来的成绩、价格或名次填空。AI 解读、沿用榜、同一快照内相互矛盾的价格和缺少可靠身份的跨榜推断均不用于补值。

**固定对手**先找所选型号均上榜的日终快照，至少两天。纳入这些天全部在榜的候选。每个候选只保留自身在全部这些日期都有的有效计分来源，再按 v1 执行入榜门槛、对手覆盖和计分。候选、共同评测与可比对手因此保持一致。仅在这些天画点，未满足门槛的型号仍然留空。选择不同时间或型号，固定样本也会变。该视图不能消除评测本身的变更或共同样本偏差。

### 维护与复核历史

`fetch.mjs` 更新或沿用 AI 榜后调用 `model-history.mjs`。脚本通过本地 Git 的第一父提交链与批量对象读取补齐缺失的提交。已存数据用提交号去重，同一时间戳的不同提交保留。当前尚未提交的榜单用内容摘要去重，下次抓取从 Git 取得对应提交号。没有 Git 的独立部署会沿用原来的分卷，并保存刷新前后的有效榜单。需要首次完整回补时使用保留历史的克隆。在空临时目录复算可用下列命令。

```sh
node --input-type=module -e "import {mkdtempSync} from 'node:fs'; import {tmpdir} from 'node:os'; import {join} from 'node:path'; import {refreshHistory,verifyArchive} from './model-history.mjs'; const dir=mkdtempSync(join(tmpdir(),'infodiff-ai-')); console.log(dir,refreshHistory({dir,warn:console.warn}),verifyArchive(dir))"
node --test tests/model-history31.test.mjs tests/trends31.test.mjs tests/consensus30.test.mjs
```

- [月度目录](https://wuge1481.github.io/infodiff/data/ai-history.json)包含日期范围、有效天数、总榜天数、报价天数和快照总数。页面只请求所选日期所在的 `ai-history-YYYY-MM.json`。旧备份缺历史文件时仅显示当期可用数据。离线访问取决于浏览器是否保留了之前打开过的月份。
- 月内 `models` 字典依次记录 ID、名称、机构。每份快照的 `ranked` 行依次是字典下标、名次、得分、对手数、最佳与最差敏感度名次。`prices` 行依次是下标、输入、输出、报价标记（-1 为旧版，0 为基础，1 为阶梯）。`series` 存下标、原分、可选原榜名次及旁表标记。`sources` 区分原榜日期与采集时间。来源和许可沿用本页各原榜说明，数据不随代码一并授权。
- `node validate.mjs` 校验目录、分卷与模型引用。可在[运行状态](https://wuge1481.github.io/infodiff/#status)查「模型历史」。若更换总榜算法或指标口径，必须分版并复核历史，不能把新旧规则产生的分数接成一条线。

## 按需选型

- 在「帮我选」输入「16GB 中文写作」「便宜的编程模型」「摘要低幻觉」「图生视频」等。这里按已知关键词选择任务、用量或硬件条件，完全在本机运行。选中条件可以手动修改。没有匹配时保留当前榜。顶栏搜索框用于当前榜内继续检索型号、机构等。
- 展开任意一行查看模型与配置档案，包括机构、来源、参数、发布日期、上下文、输出上限、模态、区间和量化版本。选取最多三项并排对比。缺失字段显示未收录。模型许可与评测数据的许可分开说明。
- 「保存为默认」在本机 `infodiff-model-lab-v1` 中存储一组选项和权重，不保存需求原文或模型凭据。删除后当前设置保留到页面重载。浏览器禁用存储时只能临时使用。
- 每次定时采集完成后重新从站点的 `airank.json` 读取。数据缺失时展示明确标日期的中文与可靠性备选样本。可勾选「隐藏沿用数据与备选样本」。不可跨赛道直接比较原始分数。

## 全球格局

在原始榜单展开「全球格局」。schema 6 恢复了 AI 生成的摘要、分组与架构说明。参考样本为 DesignArena 网页生成偏好前 30 条及智能指数前 20 条。网页 Elo 有特定任务范围。AI 所给分数、梯队、点评属于解读，不计入原始分榜的记录数或模型实验室的加权分。样本、来源和提示词都可能随版本变化。新生成时仅以完整型号或无歧义的简称查找候选，禁止按地区预先分档。架构说明可能来自 AI 标注或按赛道推断，请核对厂商披露。

## 实验室的自定义评分和缺项

模型实验室可自选权重，独立于公开总榜。默认 [BenchLM](https://benchlm.ai/methodology) 占 40%，[Epoch ECI](https://epoch.ai/eci) 和 [Artificial Analysis 智能指数](https://openrouter.ai/rankings?benchmark=intelligence) 各占 30%。可以使用编程、数学、知识、多模态理解等独立维度。每个维度在本站收录的同一榜单内按原始成绩降序排列，同分取并列位置的平均值。若有 N 条记录且平均名次为 r，归一化得分为 `100 × (N - r) / (N - 1)`。不足两条数据时不计算。加权分为各项得分乘权重之和除以权重之和，所有启用项必须都有成绩。权重全部为零时不出分，筛选和检索不改变分数。

跨来源综合计算限精确的 OpenRouter ID。同一份 BenchLM 内按厂商和型号关联专项。不同推理档位、版本后缀和工具配置可能独立占一行。相同测试集可能在多个来源出现，得分和参与者会随来源覆盖范围变化。综合分代表这批候选的相对位置，无法替代实际验证。

模型实验室内的性价比采用自定义综合分除以用户指定用量的估计美元总费用。独立的[性价比榜](https://wuge1481.github.io/infodiff/#airank/value)使用 v3 分数。费用按输入、输出各自的 token 数与每百万 token 的报价相乘后相加，除以一百万。零价、报价不完整和没有交集的型号不参与此比值。按量阶梯、工具、缓存与多模态附加费均可能改变账单。免费 API 榜另按有零文本报价的实际路由上下文排序，[提供方限额](https://openrouter.ai/docs/api-reference/limits) 与可用性需要另行确认。免费路由的上限与主路由分别读取。

进步速度榜按同厂商同系列，在同一份 [Epoch ECI 数据集](https://epoch.ai/data/eci_scores.csv) 中找到相邻且日期唯一的两个收录版本，计算 `(新 ECI - 前一版 ECI) × 30 / 日期间隔`。系列匹配规则见 `site/model-metrics.js`。只纳入有明确标识的系列，日期相同的多条记录先排除。展开可查样本数、发布日期、各次分数和当前估计区间。收录范围有限，可能遗漏中间版本。短期比较及不确定区间重叠的结果应谨慎解读。

## 来源、更新和限制

| 内容 | 来源与口径 |
| --- | --- |
| 中文对话 | [LMArena 中文分类](https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset/viewer/text_style_control/latest)，使用 text_style_control 下的 chinese，展示匿名偏好及票数。数据按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 署名，本站选取部分行、四舍五入并翻译字段。 |
| 可靠性 | [Vectara HHEM](https://github.com/vectara/hallucination-leaderboard) 按摘要与原文一致率排名，附幻觉率、回答率与摘要平均词数。[Apache-2.0](https://github.com/vectara/hallucination-leaderboard/blob/main/LICENSE)。仅反映这批摘要任务。 |
| 文档与长提问 | [LMArena 文档](https://arena.ai/leaderboard/chat/document)取 `document_style_control / overall`，[长提问](https://arena.ai/leaderboard/chat/text/longer-query)取 `text_style_control / longer_query`。采用[公开数据集](https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset)的 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 许可。每榜最多取前 50 条，保留原配置、日期、票数与区间，四舍五入并翻译字段。 |
| 编程与智能体 | v3 通过 [OpenRouter](https://openrouter.ai/api/v1/models) 读取 AA 编程智能体指数 `coding_agent_index`，从主路由取前 20 条。另结合 [DesignArena](https://intelligence.ai/leaderboard)、[LMArena](https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset) 和 [Terminal-Bench](https://www.tbench.ai/) 的对应任务。实验室的 [BenchLM](https://benchlm.ai/) 分类原分沿用历史授权副本。 |
| 影音 | 文生图、单图编辑、多图编辑、文生视频、图生视频、视频编辑分别使用 Arena 相应赛道，英语语音合成与歌曲生成沿用原站 TTS Arena 和 WildSongBench。 |
| 价格与上限 | [OpenRouter 模型接口](https://openrouter.ai/api/v1/models)。输出上限采用 top_provider.max_completion_tokens，未填写时不根据上下文反推。 |
| 本地部署 | [Qwen3 官方发布说明](https://qwenlm.github.io/blog/qwen3/) 和各卡片中的官方 Hugging Face 文件树。收录 6 个稠密文本模型。创作模型在全部档案中单列。 |

本地筛选按单卡、单并发、完整加载模型、FP16 KV 缓存估算。字节总量取 GGUF 文件字节数，加上 `2 × 2 × 上下文 × 层数 × KV 头数 × 头维度`，再预留 1.5 GiB。实际占用随运行时、系统、批量及模型设置变化。先按配置排除不合适的文件，剩余候选按参数规模降序。自动量化优先 Q8_0，放不下时再检查确有文件的 Q4_K_M。参数规模不能作为能力得分，运行前须核对权重许可和设备。更新 `site/model-cards.js` 时重新核对文件树、配置、核对日期与链接。

## 维护

`model-rank.mjs` 随原有采集流程读取免费路由、中文榜和摘要一致性表。失败时优先保留上一个有效快照及原日期。模型选型逻辑在 `site/model-metrics.js`，静态参考资料在 `site/model-cards.js`，交互与样式在 `site/model-lab.js` 和 `site/model-lab.css`。离线测试使用 `node --test tests/model-lab.test.mjs tests/model-rank.test.mjs`，再按仓库要求运行 `node check.mjs`。
