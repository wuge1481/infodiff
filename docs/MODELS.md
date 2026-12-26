# 信息差 AI 总榜与模型实验室

在 AI 榜的「模型实验室」打开，或访问 [#models](https://wuge1481.github.io/infodiff/#models)。[原始榜单](https://wuge1481.github.io/infodiff/#benchmarks) 继续保留各任务的原始分数、样本范围和方法说明。

## 信息差 AI 总榜 v1

[总榜](https://wuge1481.github.io/infodiff/#airank) 用同一套公开规则重算每个模型的相对得分。展开任意模型可看原分、原榜名次、对手数和敏感度。点有成绩的来源可直接在原榜筛选该型号。顶部搜索同时查总榜和[观察名单](https://wuge1481.github.io/infodiff/#airank/watch)。[两两对比](https://wuge1481.github.io/infodiff/#airank/compare) 的链接保留两个型号，打开时按当期数据计算。型号退出时会显示提示。

| 公开来源 | 使用的值 | 本站处理 |
| --- | --- | --- |
| [BenchLM](https://benchlm.ai/methodology) | 综合成绩 | 综合来源。Data from BenchLM.ai，遵循 [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/) |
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
- 上述三项、[新模型上架](https://wuge1481.github.io/infodiff/#benchmarks/fresh)、[Token 用量](https://wuge1481.github.io/infodiff/#benchmarks/usage)、价格、偏好榜及 AI 解读均不参与总榜投票。上述四个新站的原始表由 [reference-rank.mjs](../reference-rank.mjs) 独立获取和回退。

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

性价比榜采用综合分除以用户指定用量的估计美元总费用。费用按输入、输出各自的 token 数与每百万 token 的报价相乘后相加，除以一百万。零价、报价不完整和没有交集的型号不参与此比值。按量阶梯、工具、缓存与多模态附加费均可能改变账单。免费 API 榜另按有零文本报价的实际路由上下文排序，[提供方限额](https://openrouter.ai/docs/api-reference/limits) 与可用性需要另行确认。免费路由的上限与主路由分别读取。

进步速度榜按同厂商同系列，在同一份 [Epoch ECI 数据集](https://epoch.ai/data/eci_scores.csv) 中找到相邻且日期唯一的两个收录版本，计算 `(新 ECI - 前一版 ECI) × 30 / 日期间隔`。系列匹配规则见 `site/model-metrics.js`。只纳入有明确标识的系列，日期相同的多条记录先排除。展开可查样本数、发布日期、各次分数和当前估计区间。收录范围有限，可能遗漏中间版本。短期比较及不确定区间重叠的结果应谨慎解读。

## 来源、更新和限制

| 内容 | 来源与口径 |
| --- | --- |
| 中文对话 | [LMArena 中文分类](https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset/viewer/text_style_control/latest)，使用 text_style_control 下的 chinese，展示匿名偏好及票数。数据按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 署名，本站选取部分行、四舍五入并翻译字段。 |
| 可靠性 | [Vectara HHEM](https://github.com/vectara/hallucination-leaderboard) 按摘要与原文一致率排名，附幻觉率、回答率与摘要平均词数。[Apache-2.0](https://github.com/vectara/hallucination-leaderboard/blob/main/LICENSE)。仅反映这批摘要任务。 |
| 编程与智能体 | [BenchLM](https://benchlm.ai/) 分类原分。原榜的许可与更新日期见站内来源详情。 |
| 影音 | 文生图、单图编辑、多图编辑、文生视频、图生视频、视频编辑分别使用 Arena 相应赛道，英语语音合成与歌曲生成沿用原站 TTS Arena 和 WildSongBench。 |
| 价格与上限 | [OpenRouter 模型接口](https://openrouter.ai/api/v1/models)。输出上限采用 top_provider.max_completion_tokens，未填写时不根据上下文反推。 |
| 本地部署 | [Qwen3 官方发布说明](https://qwenlm.github.io/blog/qwen3/) 和各卡片中的官方 Hugging Face 文件树。收录 6 个稠密文本模型。创作模型在全部档案中单列。 |

本地筛选按单卡、单并发、完整加载模型、FP16 KV 缓存估算。字节总量取 GGUF 文件字节数，加上 `2 × 2 × 上下文 × 层数 × KV 头数 × 头维度`，再预留 1.5 GiB。实际占用随运行时、系统、批量及模型设置变化。先按配置排除不合适的文件，剩余候选按参数规模降序。自动量化优先 Q8_0，放不下时再检查确有文件的 Q4_K_M。参数规模不能作为能力得分，运行前须核对权重许可和设备。更新 `site/model-cards.js` 时重新核对文件树、配置、核对日期与链接。

## 维护

`model-rank.mjs` 随原有采集流程读取免费路由、中文榜和摘要一致性表。失败时优先保留上一个有效快照及原日期。模型选型逻辑在 `site/model-metrics.js`，静态参考资料在 `site/model-cards.js`，交互与样式在 `site/model-lab.js` 和 `site/model-lab.css`。离线测试使用 `node --test tests/model-lab.test.mjs tests/model-rank.test.mjs`，再按仓库要求运行 `node check.mjs`。
