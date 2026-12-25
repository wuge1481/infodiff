# B站视频交接文档（给另一个 Agent 的「记忆块」）

> 用途：把这份文档（或文末「可直接粘贴的记忆块」）交给另一个 AI Agent / 剪辑助手，它就能读懂「每日信息差看板」的公开数据，帮你挑选题、写 B 站视频脚本、简介与来源清单。不需要安装任何插件、不需要记忆功能，也不需要任何密钥。

## 1. 站点与数据入口

- 站点：<https://wuge1481.github.io/infodiff/>
- 数据文件名与线上地址：`https://wuge1481.github.io/infodiff/data/<文件名>`（公开、只读、无需登录）
- 本地仓库：`site/data/<文件名>`（与线上同构；仓库 <https://github.com/wuge1481/infodiff>）
- 更新时间：GitHub Actions 每天 5 次（北京时间约 07:30 / 12:30 / 19:00 / 23:30 / 00:30），可手动触发；页面与数据里带 `updatedAt`、`date`、`stale`。制作视频前先看 `meta.json` 的 `updatedAt` 和 `stale`，过旧要注明「截至某日」。

## 2. 数据字典（只列做视频常用的字段）

| 文件 | 内容 | 关键字段 |
| --- | --- | --- |
| `meta.json` | 全站概况 | `updatedAt`、`newsCount`、`hotPlatforms`、`ai` |
| `digest.json` | 今日解读（AI 归纳） | `items[].topic / category / overview / why / implication / next / sources[] / insufficient / tags` |
| `daily.json` | 当日榜单（分档） | `items[].rank / tier / importance / topic / category / overview / why / implication / next / sources[] / insufficient` |
| `weekly.json`、`monthly.json` | 周/月滚动回顾 | `summary`、`items[]`、`weekEnd` / `month`、`stale` |
| `threads.json` | 事件脉络（来龙去脉） | `threads[].title / category / importance / development / events[{date,topic}] / sources[] / insufficient` |
| `news.json` | 分类新闻（含原文与译文） | `categories[].name` → `subs[].name` → `items[].{title,titleZh,url,source,time,summaryZh,lang,stale}` |
| `hot.json` | 各平台热榜 | `platforms[].{name,items[]}` |
| `airank.json` | AI 模型/榜单 | `date`、`boards`（62 个榜）、`text/image/...`、`landscape`、`summary`、`stale` |
| `learn.json` | 计算机通识学习 | `areas[]`、`concepts[]`、`paths[]`、`resources[]`、`quiz[]` |
| `perks.json` | AI 福利/免费额度 | `domestic[]`、`global[]`、`sources[]`、`note`（含有效期/学生福利/要求，务必看 `status`、`verifiedAt`） |
| `anime.json` | 日本新番时间线 | `quarters`、`week`、`today`、`focusKey`、`bangumi`、`sources` |
| `steam.json` | Steam 特卖 / 新游 / 即将发售 / 我的游戏 | `specials`、`newReleases`、`comingSoon`、`myGames.games[]`、`brief`、`stale` |
| `github.json` | GitHub 热门项目 | `items[].{repo,url,desc,lang,stars,starsToday,what,note}` |
| `journal.json` | 每日信息差日记 | `today`、`past`、`calendar`、`history` |
| `weather.json` | 城市天气 | `cities` |

通用约定：
- `sources[]` 里是真实来源：`title`（原题）、`source`（平台/媒体名）、`url`（原链接）。做视频引用的就是它。
- `insufficient: true` 表示 AI 认为材料不足、需要核实，不能当作确定事实。
- `stale: true` 表示该部分数据未刷新（沿用上次），要在视频里注明。
- AI 归纳字段（`overview / why / implication / next / what / note`）是辅助理解，**不是原始报道**，关键数字与说法必须打开 `sources[].url` 核对。
- 所有日期为北京时间（Asia/Shanghai）。

## 3. 推荐选题流程（每天 20 分钟可完成一期）

1. 拉 `digest.json` 和 `daily.json`，按 `importance` / `tier` 排序，各挑 3–5 个候选；`category` 用来控制栏目分布（科技/AI、财经/市场、社会/生活、国际/时政等）。
2. 用 `threads.json` 判断哪些是持续事件（有 `events` 时间线和 `development` 回顾）——这类适合做深度/连续报道。
3. 用 `news.json` 找同一事件的 2–3 个不同来源做交叉核对（标题 + 摘要 + 原链接）。
4. 用 `hot.json` 判断“今天大家讨论得多不多”；热度高但不是事实依据。
5. 垂类栏目可固定节奏：
   - 每日信息差：digest + daily（3–5 条快讯）
   - AI 周报：airank.json 的 `summary` + `boards` + `landscape`
   - AI 薅羊毛：perks.json（逐条核对官方页面，注意 `status` / `expiresAt`）
   - 新番导视：anime.json 的 `focusKey`、`quarters`、`week`
   - 游戏省钱/新游：steam.json 的 `specials` / `newReleases` / `comingSoon`
   - 通识科普：learn.json 的 `concepts` / `paths`
6. 去重合并：同一事件在不同文件里用标题相似度或 `url` 比对，保留来源更全、更新更近的一条。

## 4. B站脚本模板（3–8 分钟）

- 15 秒钩子：一句反常识/反差 + 今天和你有什么关系。
- 主体 3–5 个信息点：每点 = 发生了什么（事实，附来源名）→ 为什么重要（`why` 的思路，用自己的话）→ 后续看什么（`next`）。
- 结尾：一句总结 + 互动问题（不诱导、不夸大）。
- 固定结尾字幕/口播：「信息来源已在简介与置顶评论，观点为 AI 辅助整理，请以原始报道为准。」
- 标题备选（避免标题党）：例如「12 月 26 日信息差：今天最值得知道的 5 件事」。
- 简介：列出每条的原来源标题 + 链接 + 站点链接；注明「数据更新时间：YYYY-MM-DD HH:mm（北京时间）」。

## 5. 引用与合规红线

- 每条事实/数字对应 `sources[]` 中的原链接；简介或置顶评论放原链接，口播说「据 XX 报道」。
- 不把 AI 摘要当原文逐字照念；关键内容必须核对原链接。`insufficient` 的条目不做确定性陈述；`stale` 的条目注明「截至某日」。
- 不编造数字、日期、机构原话；不恶搞真实人物；不做投资/医疗/法律建议式断言（只说「报道称」「分析认为」）。
- 不下载/搬运他人视频、音频、封面；截图引用新闻网页画面时标注来源与时间；AI 配音/生成画面按平台要求标注。
- 福利（额度、免费、限时）以官方页面为准，视频中口播「以官方页面实时信息为准」；不要承诺长期有效。
- 第三方数据（如 BenchLM、Epoch、Bangumi、AniList 等）版权归原方，引用时注明来源；站点本身代码为 AGPL-3.0，数据聚合内容引用原链接。
- 发布前自检：每个信息点是否能找到 `url`？标题是否与内容一致？是否标注了数据时间？

## 6. 可直接粘贴给另一个 Agent 的「记忆块」（精简版）

```text
【任务背景】「每日信息差看板」是一个聚合站：
站点 https://wuge1481.github.io/infodiff/
数据 https://wuge1481.github.io/infodiff/data/<文件名>.json（公开只读，无密钥）
常用数据文件：
- digest.json：今日解读 items[]，字段 topic/category/overview/why/implication/next/sources[]/insufficient/tags
- daily.json：当日榜单 items[]，含 rank/tier/importance + 同样的字段
- threads.json：事件脉络 threads[]，含 development/events[{date,topic}]/sources[]
- news.json：分类新闻 categories[].subs[].items[]（title/titleZh/url/source/time/summaryZh/stale）
- hot.json：热榜；airank.json：AI 模型榜；learn.json：计算机通识；perks.json：AI 福利；anime.json：新番时间线；steam.json：Steam 特卖/新游；github.json：GitHub 热榜
【你要帮我做的事】用这些数据给「每日信息差看板」B站视频做选题、口播稿、标题、简介、标签、置顶评论与封面文案。
【硬规则】
1. 每条事实或数字必须来自 sources[].url；写稿时标注来源名，并把所有原链接列在简介/置顶评论。
2. AI 归纳字段只是线索，关键细节要核对原链接；insufficient=true 不能当确定事实，stale=true 要注明「截至某日」。
3. 先看 meta.json 的 updatedAt 再写「数据时间：YYYY-MM-DD」；日期为北京时间。
4. 不编造、不夸大、不标题党；福利/限时活动以官方页面为准；不搬运他人视频/音频。
5. 默认输出：① 3–5 个选题（含推荐理由与来源数）② 推荐选题的 3–8 分钟口播稿 ③ 标题 3 个 ④ 简介（含来源链接）⑤ 标签 ⑥ 置顶评论。
【工作方式】我每天把 digest.json / daily.json / threads.json / news.json 的最新内容（或链接）发给你，你按上面规则产出；如果链接打不开，就告诉我缺少哪个文件，不要猜。
```

## 7. 本地/脚本读取示例

```js
const base = "https://wuge1481.github.io/infodiff/data/";
const [meta, digest, daily] = await Promise.all(
  ["meta.json", "digest.json", "daily.json"].map(async f => {
    const r = await fetch(base + f, { cache: "no-store" });
    return r.json();
  })
);
console.log(meta.updatedAt);
for (const it of [...digest.items, ...daily.items]) {
  console.log(it.topic, "|", it.importance ?? "", "|", it.sources?.map(s => s.url).join(", "));
}
```

本地仓库也可直接 `require('./site/data/digest.json')`（Node 24 下 JSON 需 `with { type: 'json' }` 或 `JSON.parse(readFileSync(...))`）。
