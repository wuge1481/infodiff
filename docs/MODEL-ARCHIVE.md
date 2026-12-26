# 模型历年档案

[历年原榜](https://wuge1481.github.io/infodiff/#trends/archive) 与[本站快照](https://wuge1481.github.io/infodiff/#trends)分开。前者是 2026 年 12 月 26 日整理的一批外部档案，后者继续按原流程追加。历史原榜不参与总榜 v1 计算。不能用今天的型号、参数、价格或发布日期推算旧名次。

## 直接查看

- [DeepSeek V3.2 与 V3.1 的一年排名](https://wuge1481.github.io/infodiff/#trends/archive/track=text&range=1y&a=deepseek%2Fdeepseek-v3.2&b=deepseek%2Fdeepseek-v3.1)
- [GPT-4 0314 和 0613 的多年原分](https://wuge1481.github.io/infodiff/#trends/archive/track=text&range=all&mode=score&a=openai%2Fgpt-4-0314&b=openai%2Fgpt-4-0613)
- [2023 年首期榜单](https://wuge1481.github.io/infodiff/#trends/archive/track=text&range=2023&on=2023-05-08) · [历年中文](https://wuge1481.github.io/infodiff/#trends/archive/track=text-chinese&range=all) · [历年编程](https://wuge1481.github.io/infodiff/#trends/archive/track=text-coding&range=all)
- [历年价格](https://wuge1481.github.io/infodiff/#trends/archive/track=prices&range=all&a=deepseek%2Fdeepseek-chat&b=openai%2Fgpt-4o) · [AA 指数](https://wuge1481.github.io/infodiff/#trends/archive/track=aa-intelligence) · [DesignArena](https://wuge1481.github.io/infodiff/#trends/archive/track=design-website) · [SWE-bench Verified](https://wuge1481.github.io/infodiff/#trends/archive/track=swe-verified&range=all)

半年和一年从当前分榜最后一期倒推相应日历月数，左开右闭。也可指定某一年、全部或自选首尾日期。横轴按日期等比例排布，只连接相邻发布期的有效观测，缺测和超过 45 天的间隔断线。不同型号的首末记录可能在不同日期。搜索框可筛选厂商、名称和完整标识，选择 B 菜单的「只看模型 A」可隐藏第二条线。点图、按左右键、选日期或点榜首卡片查看当期，表格里的 A、B 可直接换对比对象。CSV 包含选中对象在各期的原始数值、单位、注明缺测的行及对应出处。

## 这一批的范围

| 数据与文档 | 日期依据 | 内容与限制 |
| --- | --- | --- |
| [Arena 官方数据集](https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset/tree/05c3ac2c66f3a2cfba56b99dcec7895f549cbca7) | leaderboard_publish_date | 48 个独立的分榜。文本综合从 2023-05-08 到 2026-12-24，共 265 期。中文从 2024-03-27、编程从 2024-04-03、风格控制文本综合从 2024-08-28 开始。 |
| [SWE-bench 官方 GitHub](https://github.com/SWE-bench/swe-bench.github.io/commits/193160a463a435d05cf44a1fa9dc5eac832113c3/data/leaderboards.json) | UTC 提交日 | 2025-05-07 至 2026-09-01 的 41 个存档日，Verified、Lite、Test、Multimodal 分开。来源文件每个变动日只保留最后一份提交，包含数据未变动的分榜。 |
| [OpenRouterList 周快照](https://github.com/jvrck/openrouterlist/commits/d3b48cd5a5f76e00850249c2748f55eb02a8d2e0/data/output.json) | UTC 提交日 | 第三方保存的 OpenRouter 路由。2024-09-21 至 2026-12-26，119 周。每个有记录的 ISO 周取最后一次提交。 |
| [OpenRouterList 报价表](https://github.com/jvrck/openrouterlist/blob/d3b48cd5a5f76e00850249c2748f55eb02a8d2e0/data/history/prices.json) | points 日期 | 共 6,026 条首次报价和变动记录，独立于周采样。同日多条保留原始顺序，未提供时分秒。 |
| [Artificial Analysis](https://artificialanalysis.ai/) 和 [DesignArena](https://www.designarena.ai/) | 上述周快照的 UTC 提交日 | 从 2026-06-14 开始，选取 3 项 AA 指数和 7 项 DesignArena 模型榜。它们是路由当时附带的字段，不保证与各平台当天完整榜单一致。 |

参见[逐榜日期与条数](../site/series/catalog.json)、[输入版本与摘要](../ops/series-lock.json)和[来源许可](../site/series/NOTICE.txt)。同一型号可出现在多条记录中。采样的第一天只表示最早取得的资料。并非所有模型或分榜都有半年以上的记录。BenchLM 的当前公开资料无法提供相同的长期逐期数据，保留在本站快照。

## 分数与标识

- Arena 使用各子集 full 分卷中的原始 rank，名次可以并列或跳号。常规评级用 rating 和 vote_count，区间为来源上下界。智能体用 score 和 observation_count，提供 index_score 的独立子集用该指数和 session_count。IPS 保留五位小数，其他 Arena 值保留两位，缺失区间不估算。风格控制、未调整榜和事实性分开。[平台方法变动](https://arena.ai/blog/leaderboard-changelog/)和参榜群体变化均可能影响曲线。
- Arena 在机构与完整型号上做 Unicode NFKC、大小写和分隔符归一，保留日期、版本号和推理档位。缺机构时单列 unknown。同一分榜、日期和标识下完全相同的观测合并，多条结果冲突则略去该组。供参考的领先占比为当期名次数字严格更大的其他型号数除以当期有效型号总数减一，分母为零留空。此指标反映相对位置，不代表直接对战胜率。榜首更替按连续各期的第一名集合分段。
- SWE-bench 按原始 folder 区分工具、模型和提交方案。成绩为 resolved 百分比，解决率排名为 1 加同档同分榜中解决率更高的条目数，同分并列并跳号。归档可包含未独立复核的提交。未给出解决率的记录略去。官方档案中存在异常的条目日期，图中统一使用数据提交日。
- OpenRouterList 按完整路由区分，含免费、批量等后缀。路由名可能保持不变而指向新版本。输入和输出分别取 prompt、completion，按每百万 Token 美元换算，组合用量按 100 万输入与 25 万输出估算。周采样不会覆盖所有周内调价，变价表也不会向无记录的日期填值。空缺、负值、真实的零报价分开处理。无阶梯、缓存、地域或具体供应商费用保证。
- AA 只画原分。DesignArena 保留快照附带的 Elo 和原名次，可能多个路由对应同一评测。这两类资料都不能直接当作平台完整历史。AA 的 coding_index 与 agentic_index 最后记录在 2026-11-15，不与后来的不同字段拼接。

## 离线检查与复算

常规运行、部署和修复仅需仓库自带文件与 Node。执行 `node check.mjs`，再用 `node serve.mjs` 预览。浏览器只在选中某分榜时加载对应的压缩 JSON。现代浏览器使用 DecompressionStream，若服务器已自动解压则直接读取。HTTPS 环境会核对解压后 SHA-256。PWA 只缓存打开过的分卷。断网时若 WebKit 提前拦截请求，已打开的站点会按同一分卷地址从缓存读取。旧浏览器不能解压时仍可使用本站走势。

只有重新生成这批外部档案时才需要额外工具。以下为一次性复算示例，缓存和输出放在仓库与公开目录之外，预留约 500 MB。Python 3.13 与 DuckDB 2.0.1 已验证。通过 pip 安装时建议使用单独的虚拟环境。

```sh
python -m pip install duckdb==2.0.1
python ops/import-series.py --cache ../series-cache --download --output ../series-review
python ops/import-series.py --cache ../series-cache --output ../series-offline
```

只下载清单中缺失的固定版本，已缓存时省略 `--download` 即可完全离线复算。若网络无法直接取得原件，可将相同内容存入缓存目录，所有文件都须通过清单里的 SHA-256。Arena 对照固定版本 LFS 对象标识，GitHub 对照指定提交下的原始文件字节。压缩库版本可能导致 gzip 大小变化，对照目录中的解压后 SHA-256 判断数据内容是否一致。

手动更新时先在独立目录确认新来源许可与结构。Arena 固定新的提交和对应 full 文件的 LFS SHA-256。GitHub 按指定路径遍历提交，使用 committer.date 的 UTC 日期，同周或同日保留最后一次，记录提交、UTC 时间、原始 SHA-256，按时间正序保存。不要覆盖已经发布的原件来配合新结果。对照两版的覆盖、冲突、撤榜、评测版本、事件、许可和样本，保留旧档备份。将已复核的目录、分卷和 NOTICE 一并发布，调整相应测试，检查过期分卷。日常抓取不执行导入脚本，也不需要外部密钥。
