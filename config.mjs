// ============================================================
// 每日信息差看板 · 配置
// 所有信源 / 分类 / 城市都集中在这里, 方便随时增删改
// ============================================================

// ---- 天气城市 ----
export const CITIES = [
  { name: "珠海", lat: 22.2707, lon: 113.5767 },
  { name: "澳门", lat: 22.1987, lon: 113.5439 },
];

// ---- 天气代码 → 中文 + emoji (WMO / Open-Meteo) ----
export const WEATHER_CODES = {
  0:  { text: "晴",     icon: "☀️" },
  1:  { text: "大部晴", icon: "🌤️" },
  2:  { text: "多云",   icon: "⛅" },
  3:  { text: "阴",     icon: "☁️" },
  45: { text: "雾",     icon: "🌫️" },
  48: { text: "雾凇",   icon: "🌫️" },
  51: { text: "毛毛雨", icon: "🌦️" },
  53: { text: "毛毛雨", icon: "🌦️" },
  55: { text: "毛毛雨", icon: "🌦️" },
  56: { text: "冻毛毛雨", icon: "🌧️" },
  57: { text: "冻毛毛雨", icon: "🌧️" },
  61: { text: "小雨",   icon: "🌧️" },
  63: { text: "中雨",   icon: "🌧️" },
  65: { text: "大雨",   icon: "🌧️" },
  66: { text: "冻雨",   icon: "🌧️" },
  67: { text: "冻雨",   icon: "🌧️" },
  71: { text: "小雪",   icon: "🌨️" },
  73: { text: "中雪",   icon: "🌨️" },
  75: { text: "大雪",   icon: "❄️" },
  77: { text: "雪粒",   icon: "❄️" },
  80: { text: "阵雨",   icon: "🌦️" },
  81: { text: "阵雨",   icon: "🌦️" },
  82: { text: "强阵雨", icon: "🌧️" },
  85: { text: "阵雪",   icon: "🌨️" },
  86: { text: "阵雪",   icon: "🌨️" },
  95: { text: "雷雨",   icon: "⛈️" },
  96: { text: "雷雨冰雹", icon: "⛈️" },
  99: { text: "雷雨冰雹", icon: "⛈️" },
};

// ---- 新闻分类: 大类 → 子类 → 信源 ----
// fallback 指定原站域名。直连不可用时只采纳来源域名一致的索引条目。
// 信源两种写法:
//   { name, url }                  直接 RSS
//   { name, gnews: "关键词", hl, gl }  Google 新闻 RSS(稳定、自动聚合)
export const CATEGORIES = [
  {
    id: "nature", name: "自然学科", icon: "🔬",
    subs: [
      {
        id: "ai", name: "AI / 人工智能",
        feeds: [
          { name: "OpenAI 发布", url: "https://openai.com/news/rss.xml" },
          { name: "Hugging Face 博客", url: "https://huggingface.co/blog/feed.xml" },
          { name: "MIT 人工智能", url: "https://news.mit.edu/rss/topic/artificial-intelligence2" },
          { name: "新智元", url: "https://aiera.com.cn/feed/", publisher: "aiera.com.cn" },
          { name: "量子位", url: "https://www.qbitai.com/feed" },
          { name: "MIT 科技评论", url: "https://www.technologyreview.com/feed/" },
          { name: "谷歌新闻·AI", gnews: "人工智能 OR AI", hl: "zh-CN", gl: "CN" },
          // X(推特) 只能经 Google 新闻索引收录(链接经 Google 新闻跳转原帖), 来源标 X。
          { name: "X · AI 官方与大佬", gnews: 'site:x.com ("OpenAI" OR "Anthropic" OR "Sam Altman" OR "Dario Amodei" OR "xAI" OR "Google DeepMind" OR "Gemini")', hl: "en-US", gl: "US" },
          { name: "X · 中文 AI 圈", gnews: "site:x.com (人工智能 OR 大模型 OR 智能体 OR AI)", hl: "zh-CN", gl: "CN" },
        ],
      },
      {
        id: "cs", name: "计算机 / 互联网 / 软件",
        feeds: [
          { name: "开源中国", url: "https://www.oschina.net/news/rss" },
          { name: "极客公园", url: "https://mainssl.geekpark.net/api/v2", format: "geekpark", fallback: "geekpark.net" },
          { name: "InfoQ 中文", url: "https://www.infoq.cn/feed" },
          { name: "36氪", gnews: "site:36kr.com" },
          { name: "Hacker News", url: "https://hnrss.org/frontpage" },
          { name: "TechCrunch", url: "https://techcrunch.com/feed/" },
          { name: "谷歌新闻·互联网", gnews: "互联网 OR 计算机 OR 软件", hl: "zh-CN", gl: "CN" },
        ],
      },
      {
        id: "dev", name: "开发工具 / 开源动态",
        feeds: [
          { name: "GitHub 更新", url: "https://github.blog/changelog/feed/" },
          { name: "Cloudflare 博客", url: "https://blog.cloudflare.com/rss/" },
          { name: "AWS 更新", url: "https://aws.amazon.com/about-aws/whats-new/recent/feed/" },
          { name: "阮一峰科技周刊", url: "https://www.ruanyifeng.com/blog/atom.xml" },
          { name: "Python 发布", url: "https://blog.python.org/feeds/posts/default" },
        ],
      },
      {
        id: "bio", name: "生物 / 生命科学",
        feeds: [
          { name: "Phys.org 生命科学", url: "https://phys.org/rss-feed/biology-news/" },
          { name: "Nature 生命科学", url: "https://www.nature.com/subjects/biological-sciences.rss" },
          { name: "ScienceDaily·生物", url: "https://www.sciencedaily.com/rss/plants_animals/biology.xml" },
          { name: "谷歌新闻·生物", gnews: "生物 OR 生命科学 OR 基因", hl: "zh-CN", gl: "CN" },
        ],
      },
      {
        id: "chem", name: "化学 / 材料",
        feeds: [
          { name: "Phys.org 化学", url: "https://phys.org/rss-feed/chemistry-news/" },
          { name: "Nature 材料科学", url: "https://www.nature.com/subjects/materials-science.rss" },
          { name: "Nature 化学研究", url: "https://www.nature.com/subjects/chemistry.rss" },
          { name: "Nature Chemistry", url: "https://www.nature.com/nchem.rss" },
          { name: "Chemistry World", gnews: "site:chemistryworld.com when:7d", hl: "en-US", gl: "US" },
          { name: "谷歌新闻·化学", gnews: "化学 OR 材料 OR 新材料", hl: "zh-CN", gl: "CN" },
        ],
      },
      {
        id: "pharma", name: "药物 / 药理 / 医疗",
        feeds: [
          { name: "中新网健康", url: "https://www.chinanews.com.cn/rss/health.xml" },
          { name: "BioPharma Dive", url: "https://www.biopharmadive.com/feeds/news/" },
          { name: "Nature 药物发现", url: "https://www.nature.com/nrd.rss" },
          { name: "丁香园", gnews: "site:dxy.cn" },
          { name: "STAT 健康", url: "https://www.statnews.com/feed/" },
          { name: "Fierce Pharma", gnews: "site:www.fiercepharma.com", hl: "en-US", gl: "US" },
          { name: "谷歌新闻·医药", gnews: "药物 OR 医药 OR 新药 OR 临床", hl: "zh-CN", gl: "CN" },
        ],
      },
      {
        id: "research", name: "研究 / 数据 / 核查",
        feeds: [
          { name: "ScienceDaily 头条", url: "https://www.sciencedaily.com/rss/top/science.xml" },
          { name: "Nature", url: "https://www.nature.com/nature.rss" },
          { name: "Science News", url: "https://www.sciencenews.org/feed" },
          { name: "科学网", url: "https://www.sciencenet.cn/xml/news-0.aspx?news=0", fallback: "sciencenet.cn" },
          { name: "谷歌新闻·科学", gnews: "科学研究 OR 论文 OR 数据", hl: "zh-CN", gl: "CN" },
        ],
      },
      {
        id: "space", name: "航天 / 天文",
        feeds: [
          { name: "NASA", url: "https://www.nasa.gov/feed/" },
          { name: "欧洲空间局", url: "https://www.esa.int/rssfeed/Our_Activities/Space_Science" },
          { name: "Space.com", url: "https://www.space.com/feeds/all" },
        ],
      },
      {
        id: "hardware", name: "手机 / 电脑 / 硬件",
        feeds: [
          { name: "IT之家", url: "https://www.ithome.com/rss/" },
          { name: "Tom’s Hardware", url: "https://www.tomshardware.com/feeds.xml" },
          { name: "Phoronix", url: "https://www.phoronix.com/rss.php" },
          { name: "爱范儿", url: "https://www.ifanr.com/feed" },
          { name: "少数派", url: "https://sspai.com/feed" },
          { name: "The Verge", url: "https://www.theverge.com/rss/index.xml" },
          { name: "Engadget", url: "https://www.engadget.com/rss.xml" },
          { name: "谷歌新闻·数码", gnews: "数码 OR 手机 OR 电脑 OR 硬件", hl: "zh-CN", gl: "CN" },
        ],
      },
    ],
  },
  {
    id: "humanities", name: "社会学科", icon: "🏛️",
    subs: [
      {
        id: "war", name: "国际冲突 / 地缘 / 国防",
        feeds: [
          { name: "联合国新闻", url: "https://news.un.org/feed/subscribe/zh/news/all/rss.xml" },
          { name: "中新网国际", url: "https://www.chinanews.com.cn/rss/world.xml" },
          { name: "观察者网", gnews: "site:www.guancha.cn when:7d" },
          { name: "Defense News", url: "https://www.defensenews.com/arc/outboundfeeds/rss/" },
          { name: "谷歌新闻·军事", gnews: "军事 OR 战争 OR 地缘 OR 国防", hl: "zh-CN", gl: "CN" },
        ],
      },
      {
        id: "esports", name: "赛事 / 新游 / 行业",
        feeds: [
          { name: "机核", url: "https://www.gcores.com/rss" },
          { name: "PC Gamer", url: "https://www.pcgamer.com/rss/" },
          { name: "Steam 新闻", url: "https://store.steampowered.com/feeds/news/?l=schinese" },
          { name: "游研社", gnews: "site:www.yystv.cn" },
          { name: "Polygon", url: "https://www.polygon.com/rss/index.xml" },
          { name: "IGN", url: "https://www.ign.com/rss/articles/feed?tags=games%2Cnews", publisher: "ign.com",
            syndicated: "https://feeds.feedburner.com/ign/games-all", fallback: "ign.com", keywords: "(game OR games OR gaming)", hl: "en-US", gl: "US" },
          { name: "GamesIndustry.biz", url: "https://www.gamesindustry.biz/feed/news", publisher: "gamesindustry.biz" },
          { name: "谷歌新闻·电竞", gnews: "电竞 OR 游戏 OR 新游", hl: "zh-CN", gl: "CN" },
        ],
      },
      {
        id: "macro", name: "宏观 / 市场",
        feeds: [
          { name: "中新网财经", url: "https://www.chinanews.com.cn/rss/finance.xml" },
          { name: "经济观察网", url: "https://www.eeo.com.cn/rss.xml", fallback: "eeo.com.cn" },
          { name: "MarketWatch", url: "https://www.marketwatch.com/rss/topstories" },
          { name: "FT 全球经济", url: "https://www.ft.com/global-economy?format=rss" },
          { name: "第一财经", gnews: "site:yicai.com" },
          { name: "华尔街见闻", format: "wallstreet", mirror: "https://wallstreetcn.com/news/global", url: "https://api-one-wscn.awtmt.com/apiv1/content/information-flow?channel=global&accept=article&limit=10" },
          { name: "财新网", gnews: "site:caixin.com" },
          { name: "FT中文网", url: "https://www.ftchinese.com/rss/feed" },
          { name: "谷歌新闻·财经", gnews: "财经 OR 宏观经济 OR 市场", hl: "zh-CN", gl: "CN" },
          { name: "X · 财经与公司", gnews: 'site:x.com ("NVIDIA" OR "Tesla" OR "Federal Reserve" OR "earnings" OR "IPO" OR "Microsoft")', hl: "en-US", gl: "US" },
        ],
      },
      {
        id: "people", name: "民生 / 热点",
        feeds: [
          { name: "中新网社会", url: "https://www.chinanews.com.cn/rss/society.xml" },
          { name: "中新网教育", url: "https://www.chinanews.com.cn/rss/edu.xml" },
          { name: "中新网生活", url: "https://www.chinanews.com.cn/rss/life.xml" },
          { name: "澎湃新闻", gnews: "site:thepaper.cn" },
          { name: "谷歌新闻·民生", gnews: "民生 OR 社会 OR 热点", hl: "zh-CN", gl: "CN" },
        ],
      },
      {
        id: "current", name: "时政 / 要闻",
        feeds: [
          { name: "中新网时政", url: "https://www.chinanews.com.cn/rss/china.xml" },
          { name: "新华网", gnews: "site:news.cn" },
          { name: "联合早报", gnews: "site:zaobao.com.sg" },
          { name: "BBC 中文", url: "https://feeds.bbci.co.uk/zhongwen/simp/rss.xml", lang: "zh" },
          { name: "谷歌新闻·时政", gnews: "时政 OR 要闻 OR 政策", hl: "zh-CN", gl: "CN" },
        ],
      },
    ],
  },
];

// ---- 热搜平台 ----
// kind: "cn" 中文平台 | "intl" 国外平台(标题会机翻成中文)
import { communityPlatforms } from "./community-rank.mjs";
import { cnPlatforms } from "./cn-rank.mjs";
export const HOT_PLATFORMS = [
  { id: "weibo", name: "微博热搜", kind: "cn" },
  { id: "baidu", name: "百度热搜", kind: "cn" },
  { id: "zhihu", name: "知乎热榜", kind: "cn", tophub: "mproPpoq6O" },
  { id: "douyin", name: "抖音热点", kind: "cn", tophub: "3adqqzadng" },
  { id: "kuaishou", name: "快手热榜", kind: "cn", tophub: "MZd7PrPerO" },
  { id: "bilibili", name: "B站热门", kind: "cn" },
  { id: "toutiao", name: "今日头条", kind: "cn" },
  { id: "tencent", name: "腾讯新闻热搜", kind: "cn" },
  { id: "v2ex", name: "V2EX 热榜", kind: "cn" },
  { id: "netease", name: "网易新闻热点", kind: "cn" },
  { id: "hupu", name: "虎扑热帖", kind: "cn" },
  { id: "guokr", name: "果壳科学", kind: "cn" },
  { id: "kr36", name: "36氪人气榜", kind: "cn" },
  { id: "juejin", name: "掘金文章榜", kind: "cn" },
  { id: "huxiu", name: "虎嗅24小时", kind: "cn" },
  { id: "dgtle", name: "数字尾巴", kind: "cn" },
  { id: "geekpark", name: "极客公园", kind: "cn" },
  { id: "ithome", name: "IT之家", kind: "cn", tophub: "74Kvx59dkx" },
  { id: "csdn", name: "CSDN博客", kind: "cn", tophub: "DgeyrgMoZq" },
  { id: "tieba", name: "百度贴吧热议", kind: "cn", tophub: "Om4ejxvxEN" },
  { id: "douban-group", name: "豆瓣小组热议", kind: "cn", tophub: "WYKd6jdaPj" },
  { id: "douban-movie", name: "豆瓣新片榜", kind: "cn", tophub: "mDOvnyBoEB" },
  { id: "acfun", name: "AcFun", kind: "cn", tophub: "8Rv2NQgvLw" },
  { id: "dongqiudi", name: "懂球帝", kind: "cn", tophub: "n3moBE1eN5" },
  { id: "kr36-24h", name: "36氪24小时榜", kind: "cn", tophub: "Q1Vd5Ko85R" },
  { id: "earthquake", name: "地震速报(全球)", kind: "intl" },
  { id: "hellogithub", name: "HelloGitHub 热仓", kind: "cn" },
  { id: "github", name: "GitHub 趋势", kind: "intl", tophub: "rYqoXQ8vOD" },
  { id: "producthunt", name: "Product Hunt", kind: "intl", tophub: "LBwdG0jePx" },
  { id: "reddit", name: "Reddit 热帖", kind: "intl" },
  { id: "hn", name: "Hacker News", kind: "intl" },
  { id: "gtrends", name: "谷歌趋势", kind: "intl" },
  ...cnPlatforms,
  ...communityPlatforms,
];

// ---- 抓取参数 ----
export const OPTIONS = {
  perSubMax: 12,       // 每个子类最多保留多少条
  perHotMax: 15,       // 每个热搜平台最多保留多少条
  fetchTimeoutMs: 12000, // 单个请求超时
  translateMax: 200,   // 每次运行最多翻译多少条(避免触发限流)
  translateConcurrency: 4,
  requestDelayMs: 250, // 请求间小间隔, 礼貌抓取
  staleHours: 48,      // 超过该小时数的旧条目会被替换掉
};
