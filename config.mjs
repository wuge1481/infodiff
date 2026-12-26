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
// WHO 新闻室的公开列表。只读取标题、文章路径和正式发布时间。
const whoNews = locale => "https://www.who.int/api/news/newsitems?sf_culture=" + locale
  + "&$top=25&$orderby=PublicationDateAndTime%20desc&$select=Title,ItemDefaultUrl,PublicationDateAndTime";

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
          { name: "Google DeepMind 博客", url: "https://deepmind.google/blog/rss.xml" },
          { name: "Google Research 博客", url: "https://research.google/blog/rss/" },
          { name: "NVIDIA 博客", url: "https://blogs.nvidia.com/feed/" },
          { name: "Microsoft Research", url: "https://www.microsoft.com/en-us/research/feed/" },
          { name: "TechCrunch AI", url: "https://techcrunch.com/category/artificial-intelligence/feed/" },
          { name: "Ars Technica AI", url: "https://arstechnica.com/ai/feed/" },
          { name: "The Decoder", url: "https://the-decoder.com/feed/" },
          { name: "arXiv cs.AI", url: "https://export.arxiv.org/rss/cs.AI" },
          { name: "Simon Willison", url: "https://simonwillison.net/atom/everything/" },
          { name: "谷歌新闻·AI", gnews: "人工智能 OR AI", hl: "zh-CN", gl: "CN" },
          { name: "谷歌新闻·AI 英文", gnews: 'artificial intelligence OR LLM OR "large language model"', hl: "en-US", gl: "US" },
          { name: "谷歌新闻·AI 治理", gnews: "AI 监管 OR 人工智能法 OR AI 安全 OR 版权", hl: "zh-CN", gl: "CN" },
          // X(推特) 只能经 Google 新闻索引收录(链接经 Google 新闻跳转原帖), 来源标 X。
          { name: "X · AI 机构与人物", gnews: 'site:x.com ("OpenAI" OR "Anthropic" OR "Sam Altman" OR "Dario Amodei" OR "xAI" OR "Google DeepMind" OR "Gemini")', hl: "en-US", gl: "US" },
          { name: "X · 中文 AI 圈", gnews: "site:x.com (人工智能 OR 大模型 OR 智能体 OR AI)", hl: "zh-CN", gl: "CN" },
          { name: "X · AI 研究者", gnews: 'site:x.com ("Andrej Karpathy" OR "Yann LeCun" OR "Demis Hassabis" OR "Andrew Ng" OR "Ilya Sutskever" OR "Fei-Fei Li")', hl: "en-US", gl: "US" },
          { name: "X · AI 产品与工具", gnews: 'site:x.com ("ChatGPT" OR "Claude" OR "Grok" OR "Cursor" OR "Copilot")', hl: "en-US", gl: "US" },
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
          { name: "Ars Technica", url: "https://feeds.arstechnica.com/arstechnica/index" },
          { name: "Solidot", url: "https://www.solidot.org/index.rss",
            alternates: [{ format: "solidot", via: "Solidot 首页", url: "https://www.solidot.org/" }] },
          { name: "Lobsters", url: "https://lobste.rs/rss" },
          { name: "Stack Overflow 博客", url: "https://stackoverflow.blog/feed/" },
          { name: "谷歌新闻·互联网", gnews: "互联网 OR 计算机 OR 软件", hl: "zh-CN", gl: "CN" },
          { name: "谷歌新闻·软件与云", gnews: "云服务 OR 数据库 OR 操作系统 OR 开源项目", hl: "zh-CN", gl: "CN" },
          { name: "X · 科技公司", gnews: 'site:x.com ("Apple" OR "Microsoft" OR "Google" OR "Meta" OR "Amazon")', hl: "en-US", gl: "US" },
          { name: "X · 开源与开发者", gnews: 'site:x.com ("open source" OR "GitHub" OR "Linux" OR "Rust" OR "Python")', hl: "en-US", gl: "US" },
        ],
      },
      {
        id: "dev", name: "开发工具 / 开源动态",
        feeds: [
          { name: "GitHub 更新", url: "https://github.blog/changelog/feed/" },
          { name: "GitHub 博客", url: "https://github.blog/feed/" },
          { name: "Cloudflare 博客", url: "https://blog.cloudflare.com/rss/" },
          { name: "AWS 更新", url: "https://aws.amazon.com/about-aws/whats-new/recent/feed/" },
          { name: "AWS 博客", url: "https://aws.amazon.com/blogs/aws/feed/" },
          { name: "阮一峰科技周刊", url: "https://www.ruanyifeng.com/blog/atom.xml" },
          { name: "Python 发布", url: "https://blog.python.org/feeds/posts/default" },
          { name: "Node.js 博客", url: "https://nodejs.org/en/feed/blog.xml" },
          { name: "Go 博客", url: "https://go.dev/blog/feed.atom" },
          { name: "Rust 博客", url: "https://blog.rust-lang.org/feed.xml" },
          { name: "Kubernetes 博客", url: "https://kubernetes.io/feed.xml" },
          { name: "MDN 博客", url: "https://developer.mozilla.org/en-US/blog/rss.xml", publisher: "developer.mozilla.org",
            alternates: [
              { name: "MDN 兼容性数据", format: "mdn-releases", via: "GitHub Releases",
                url: "https://api.github.com/repos/mdn/browser-compat-data/releases?per_page=8", home: "https://github.com/mdn/browser-compat-data/releases" },
              { name: "MDN 兼容性数据", format: "mdn-npm", via: "npm 正式版本",
                url: "https://registry.npmjs.org/@mdn%2fbrowser-compat-data", home: "https://www.npmjs.com/package/@mdn/browser-compat-data" }
            ] },
          { name: "Vercel 更新", url: "https://vercel.com/atom" },
          { name: "谷歌新闻·开源动态", gnews: "开源 OR 编程语言 OR 开发者工具 OR 框架", hl: "zh-CN", gl: "CN" },
        ],
      },
      {
        id: "bio", name: "生物 / 生命科学",
        feeds: [
          { name: "Phys.org 生命科学", url: "https://phys.org/rss-feed/biology-news/" },
          { name: "Nature 生命科学", url: "https://www.nature.com/subjects/biological-sciences.rss", fallback: "nature.com", keywords: "biology OR genetics OR cell" },
          { name: "ScienceDaily·生物", url: "https://www.sciencedaily.com/rss/plants_animals/biology.xml" },
          { name: "Cell 细胞期刊", url: "https://www.cell.com/cell/current.rss" },
          { name: "谷歌新闻·生物", gnews: "生物 OR 生命科学 OR 基因", hl: "zh-CN", gl: "CN" },
          { name: "谷歌新闻·基因编辑", gnews: "CRISPR OR 基因编辑 OR 基因组 OR 单细胞", hl: "zh-CN", gl: "CN" },
          { name: "X · 生物与医学", gnews: 'site:x.com ("CRISPR" OR "biotech" OR "genomics" OR "Alzheimer" OR "cancer research")', hl: "en-US", gl: "US" },
        ],
      },
      {
        id: "chem", name: "化学 / 材料",
        feeds: [
          { name: "Phys.org 化学", url: "https://phys.org/rss-feed/chemistry-news/" },
          { name: "Nature 材料科学", url: "https://www.nature.com/subjects/materials-science.rss", fallback: "nature.com", keywords: "materials science" },
          { name: "Nature 化学研究", url: "https://www.nature.com/subjects/chemistry.rss", fallback: "nature.com", keywords: "chemistry" },
          { name: "Nature Chemistry", url: "https://www.nature.com/nchem.rss", fallback: "nature.com", keywords: "chemistry research" },
          { name: "ScienceDaily 化学", url: "https://www.sciencedaily.com/rss/matter_energy/chemistry.xml" },
          { name: "ScienceDaily 材料", url: "https://www.sciencedaily.com/rss/matter_energy/materials_science.xml" },
          { name: "Chemistry World", gnews: "site:chemistryworld.com when:7d", hl: "en-US", gl: "US" },
          { name: "谷歌新闻·化学", gnews: "化学 OR 材料 OR 新材料", hl: "zh-CN", gl: "CN" },
          { name: "谷歌新闻·材料前沿", gnews: "钙钛矿 OR 电池材料 OR 半导体材料 OR 高分子 OR 催化剂", hl: "zh-CN", gl: "CN" },
          { name: "X · 化学与材料", gnews: 'site:x.com ("chemistry" OR "materials science" OR "perovskite" OR "battery" OR "catalysis")', hl: "en-US", gl: "US" },
        ],
      },
      {
        id: "pharma", name: "药物 / 药理 / 医疗",
        feeds: [
          { name: "中新网健康", url: "https://www.chinanews.com.cn/rss/health.xml" },
          { name: "BioPharma Dive", url: "https://www.biopharmadive.com/feeds/news/" },
          { name: "Nature 药物发现", url: "https://www.nature.com/nrd.rss", publisher: "nature.com",
            // 仅补同一本期刊，不用整个 Nature 站内的关键词命中冒充这本期刊。
            alternates: [
              { format: "nrd-pmc", via: "Europe PMC 同刊索引",
                url: "https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=ISSN%3A1474-1776%20SORT_DATE%3Ay&format=json&pageSize=50&resultType=core",
                home: "https://europepmc.org/search?query=ISSN%3A1474-1776%20SORT_DATE%3Ay" },
              { format: "nrd-crossref", via: "Crossref 同刊索引",
                url: "https://api.crossref.org/journals/1474-1784/works?sort=published-online&order=desc&rows=30&select=title,DOI,ISSN,published-online,URL,container-title,type",
                home: "https://www.nature.com/nrd/articles" }
            ] },
          { name: "ScienceDaily 健康医学", url: "https://www.sciencedaily.com/rss/health_medicine.xml" },
          { name: "Medical Xpress", url: "https://medicalxpress.com/rss-feed/" },
          { name: "WHO 新闻", format: "who", via: "WHO 新闻室", url: whoNews("en"), home: "https://www.who.int/news",
            alternates: [{ format: "who-zh", via: "WHO 中文新闻室", url: whoNews("zh"), home: "https://www.who.int/zh/news" }] },
          { name: "丁香园", gnews: "site:dxy.cn" },
          { name: "STAT 健康", url: "https://www.statnews.com/feed/" },
          { name: "STAT 健康科技", url: "https://www.statnews.com/category/health-tech/feed/" },
          { name: "Fierce Pharma", gnews: "site:www.fiercepharma.com", hl: "en-US", gl: "US" },
          { name: "谷歌新闻·医药", gnews: "药物 OR 医药 OR 新药 OR 临床", hl: "zh-CN", gl: "CN" },
          { name: "谷歌新闻·临床试验", gnews: "FDA OR 临床试验 OR 新药获批 OR 医保谈判", hl: "zh-CN", gl: "CN" },
          { name: "X · 医药与临床", gnews: 'site:x.com ("FDA" OR "clinical trial" OR "drug approval" OR "biotech")', hl: "en-US", gl: "US" },
        ],
      },
      {
        id: "research", name: "研究 / 数据 / 核查",
        feeds: [
          { name: "ScienceDaily 头条", url: "https://www.sciencedaily.com/rss/top/science.xml" },
          { name: "Nature", url: "https://www.nature.com/nature.rss", fallback: "nature.com", keywords: "research" },
          { name: "Science News", url: "https://www.sciencenews.org/feed" },
          { name: "Science 最新", url: "https://www.science.org/rss/news_current.xml" },
          { name: "Phys.org 综合", url: "https://phys.org/rss-feed/" },
          { name: "科学网", url: "https://www.sciencenet.cn/xml/news-0.aspx?news=0", fallback: "sciencenet.cn" },
          { name: "谷歌新闻·科学", gnews: "科学研究 OR 论文 OR 数据", hl: "zh-CN", gl: "CN" },
          { name: "谷歌新闻·科研诚信", gnews: "撤稿 OR 科研诚信 OR 论文造假 OR 同行评议", hl: "zh-CN", gl: "CN" },
          { name: "X · 研究与论文", gnews: 'site:x.com ("arXiv" OR "preprint" OR "peer review" OR "retraction")', hl: "en-US", gl: "US" },
        ],
      },
      {
        id: "space", name: "航天 / 天文",
        feeds: [
          { name: "NASA", url: "https://www.nasa.gov/feed/" },
          { name: "欧洲空间局", url: "https://www.esa.int/rssfeed/Our_Activities/Space_Science" },
          { name: "Space.com", url: "https://www.space.com/feeds/all" },
          { name: "SpaceNews", url: "https://spacenews.com/feed/" },
          { name: "Universe Today", url: "https://www.universetoday.com/feed" },
          { name: "谷歌新闻·航天", gnews: "航天 OR 火箭 OR 卫星 OR 天文", hl: "zh-CN", gl: "CN" },
          { name: "X · 航天与天文", gnews: 'site:x.com ("SpaceX" OR "Starship" OR "NASA" OR "Artemis" OR "JWST")', hl: "en-US", gl: "US" },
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
          { name: "XDA", url: "https://www.xda-developers.com/feed/" },
          { name: "谷歌新闻·数码", gnews: "数码 OR 手机 OR 电脑 OR 硬件", hl: "zh-CN", gl: "CN" },
          { name: "谷歌新闻·芯片", gnews: "芯片 OR 半导体 OR GPU OR 台积电 OR 光刻", hl: "zh-CN", gl: "CN" },
          { name: "X · 芯片与硬件", gnews: 'site:x.com ("NVIDIA" OR "AMD" OR "Intel" OR "TSMC" OR "GPU" OR "Apple Silicon")', hl: "en-US", gl: "US" },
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
          { name: "BBC 国际", url: "https://feeds.bbci.co.uk/news/world/rss.xml", fallback: "bbc.com" },
          { name: "Al Jazeera", url: "https://www.aljazeera.com/xml/rss/all.xml", fallback: "aljazeera.com" },
          { name: "France 24", url: "https://www.france24.com/en/rss", publisher: "france24.com",
            fallback: "france24.com", keywords: "when:7d", hl: "en-US", gl: "US" },
          { name: "NPR 世界", url: "https://feeds.npr.org/1004/rss.xml" },
          { name: "The Moscow Times", url: "https://www.themoscowtimes.com/rss/news" },
          { name: "谷歌新闻·军事", gnews: "军事 OR 战争 OR 地缘 OR 国防", hl: "zh-CN", gl: "CN" },
          { name: "谷歌新闻·国际", gnews: "国际 OR 停火 OR 冲突 OR 外交部", hl: "zh-CN", gl: "CN" },
          { name: "X · 冲突与地缘", gnews: 'site:x.com ("Ukraine" OR "Gaza" OR "ceasefire" OR "NATO" OR "Iran")', hl: "en-US", gl: "US" },
        ],
      },
      {
        id: "esports", name: "赛事 / 新游 / 行业",
        feeds: [
          { name: "机核", url: "https://www.gcores.com/rss" },
          { name: "PC Gamer", url: "https://www.pcgamer.com/rss/" },
          { name: "Steam 新闻", url: "https://store.steampowered.com/feeds/news/?l=schinese" },
          { name: "游研社", gnews: "site:www.yystv.cn" },
          { name: "Polygon", url: "https://www.polygon.com/rss/index.xml", fallback: "polygon.com" },
          { name: "IGN", url: "https://www.ign.com/rss/articles/feed?tags=games%2Cnews", publisher: "ign.com",
            syndicated: "https://feeds.feedburner.com/ign/games-all", fallback: "ign.com", keywords: "(game OR games OR gaming)", hl: "en-US", gl: "US" },
          { name: "GamesIndustry.biz", url: "https://www.gamesindustry.biz/feed/news", publisher: "gamesindustry.biz" },
          { name: "GameSpot", url: "https://www.gamespot.com/feeds/mashup/" },
          { name: "GamesRadar", url: "https://www.gamesradar.com/rss/" },
          { name: "Eurogamer", url: "https://www.eurogamer.net/feed", fallback: "eurogamer.net" },
          { name: "VG247", url: "https://www.vg247.com/feed", publisher: "vg247.com",
            alternates: [
              { name: "AUTOMATON 游戏新闻", url: "https://automaton-media.com/en/feed/", publisher: "automaton-media.com",
                home: "https://automaton-media.com/en/", paths: ["/en/news/", "/en/interviews/", "/en/features/"] },
              { name: "VGC 游戏报道", url: "https://www.videogameschronicle.com/feed/",
                publisher: "videogameschronicle.com", home: "https://www.videogameschronicle.com/" }
            ] },
          { name: "Rock Paper Shotgun", url: "https://www.rockpapershotgun.com/feed", fallback: "rockpapershotgun.com" },
          { name: "谷歌新闻·电竞", gnews: "电竞 OR 游戏 OR 新游", hl: "zh-CN", gl: "CN" },
          { name: "谷歌新闻·主机游戏", gnews: "任天堂 OR PlayStation OR Xbox OR 主机游戏", hl: "zh-CN", gl: "CN" },
          { name: "X · 游戏与电竞", gnews: 'site:x.com ("Steam" OR "Valorant" OR "League of Legends" OR "Nintendo" OR "PlayStation")', hl: "en-US", gl: "US" },
        ],
      },
      {
        id: "macro", name: "宏观 / 市场",
        feeds: [
          { name: "中新网财经", url: "https://www.chinanews.com.cn/rss/finance.xml" },
          { name: "经济观察网", url: "https://www.eeo.com.cn/rss.xml", fallback: "eeo.com.cn" },
          { name: "MarketWatch", url: "https://www.marketwatch.com/rss/topstories" },
          { name: "CNBC 头条", url: "https://www.cnbc.com/id/100003114/device/rss/rss.html" },
          { name: "CNBC 市场", url: "https://www.cnbc.com/id/10000664/device/rss/rss.html" },
          { name: "WSJ 市场", url: "https://feeds.content.dowjones.io/public/rss/RSSMarketsMain", publisher: "wsj.com",
            fallback: "wsj.com", keywords: "(markets OR stocks OR bonds) when:7d", hl: "en-US", gl: "US" },
          { name: "FT 全球经济", url: "https://www.ft.com/global-economy?format=rss" },
          { name: "第一财经", gnews: "site:yicai.com" },
          { name: "华尔街见闻", format: "wallstreet", mirror: "https://wallstreetcn.com/news/global", url: "https://api-one-wscn.awtmt.com/apiv1/content/information-flow?channel=global&accept=article&limit=10" },
          { name: "财新网", gnews: "site:caixin.com" },
          { name: "财联社", gnews: "site:cls.cn" },
          { name: "新浪财经", gnews: "site:finance.sina.com.cn" },
          { name: "日经中文网", gnews: "site:cn.nikkei.com" },
          { name: "FT中文网", url: "https://www.ftchinese.com/rss/feed" },
          { name: "谷歌新闻·财经", gnews: "财经 OR 宏观经济 OR 市场", hl: "zh-CN", gl: "CN" },
          { name: "谷歌新闻·全球市场", gnews: "美联储 OR 降息 OR 关税 OR 美股 OR 汇率", hl: "zh-CN", gl: "CN" },
          { name: "X · 财经与公司", gnews: 'site:x.com ("NVIDIA" OR "Tesla" OR "Federal Reserve" OR "earnings" OR "IPO" OR "Microsoft")', hl: "en-US", gl: "US" },
          { name: "X · 宏观经济", gnews: 'site:x.com ("inflation" OR "tariffs" OR "central bank" OR "recession" OR "stock market")', hl: "en-US", gl: "US" },
        ],
      },
      {
        id: "people", name: "民生 / 热点",
        feeds: [
          { name: "中新网社会", url: "https://www.chinanews.com.cn/rss/society.xml" },
          { name: "中新网教育", url: "https://www.chinanews.com.cn/rss/edu.xml" },
          { name: "中新网生活", url: "https://www.chinanews.com.cn/rss/life.xml" },
          { name: "中新网文化", url: "https://www.chinanews.com.cn/rss/culture.xml" },
          { name: "中新网体育", url: "https://www.chinanews.com.cn/rss/sports.xml" },
          { name: "澎湃新闻", gnews: "site:thepaper.cn" },
          { name: "谷歌新闻·民生", gnews: "民生 OR 社会 OR 热点", hl: "zh-CN", gl: "CN" },
          { name: "谷歌新闻·教育", gnews: "教育 OR 高考 OR 高校 OR 学生", hl: "zh-CN", gl: "CN" },
          { name: "谷歌新闻·社保就业", gnews: "医保 OR 社保 OR 养老 OR 就业 OR 住房", hl: "zh-CN", gl: "CN" },
        ],
      },
      {
        id: "current", name: "时政 / 要闻",
        feeds: [
          { name: "中新网时政", url: "https://www.chinanews.com.cn/rss/china.xml" },
          { name: "中新网要闻", url: "https://www.chinanews.com.cn/rss/importnews.xml" },
          { name: "人民网时政", format: "people-politics", via: "人民网首页", url: "https://www.people.com.cn/",
            lang: "zh", fallback: "politics.people.com.cn", keywords: "when:7d" },
          { name: "新华网", gnews: "site:news.cn" },
          { name: "联合早报", gnews: "site:zaobao.com.sg" },
          { name: "BBC 中文", url: "https://feeds.bbci.co.uk/zhongwen/simp/rss.xml", lang: "zh" },
          { name: "中国政府网", gnews: "site:gov.cn" },
          { name: "央视新闻", gnews: "site:cctv.com" },
          { name: "环球时报", gnews: "site:huanqiu.com" },
          { name: "谷歌新闻·时政", gnews: "时政 OR 要闻 OR 政策", hl: "zh-CN", gl: "CN" },
          { name: "谷歌新闻·政策发布", gnews: "国务院 OR 部委 OR 政策发布 OR 新闻发布会", hl: "zh-CN", gl: "CN" },
          { name: "X · 中国观察", gnews: 'site:x.com ("China" OR "Beijing" OR "Chinese economy")', hl: "en-US", gl: "US" },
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
  perSubMax: 18,       // 每个子类最多保留多少条
  perHotMax: 15,       // 每个热搜平台最多保留多少条
  fetchTimeoutMs: 12000, // 单个请求超时
  translateMax: 240,   // 每次运行最多翻译多少条(避免触发限流)
  translateConcurrency: 4,
  requestDelayMs: 250, // 请求间小间隔, 礼貌抓取
  staleHours: 48,      // 超过该小时数的旧条目会被替换掉
};
