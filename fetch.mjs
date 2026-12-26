// ============================================================
// 每日信息差看板 · 抓取脚本
// 用法: node fetch.mjs
// 产出: site/data/{meta,news,weather,hot}.json
// 零依赖, 仅用 Node 原生 fetch (Node >= 18)
// ============================================================
import { beijingDate, boardDateAt, precedingDay, belongsTo, selectSnapshot } from "./archive.mjs";
import {collectNews, journalReader, pacedReader, decodeEntities, geekParkApi, geekParkPosts, parseRSS} from "./rss.mjs";
import {platformResult, redditBoard, trendRows, mergeHot} from "./hot-sources.mjs";
import {communityItems, communityPlatforms} from "./community-rank.mjs";
import {cnItems, cnPlatforms} from "./cn-rank.mjs";
import { applyTranslation } from "./translation.mjs";
import { labBoards } from "./lab-rank.mjs";
import { mediaBoards } from "./media-rank.mjs";
import { benchBoards } from "./bench-rank.mjs";
import { fetchTopics, fillJournals, makePapers } from "./papers.mjs";
import { referenceBoards, referenceKeys } from "./reference-rank.mjs";
import { AIRANK_VERSION, fetchModelRank, hasRankings, vendorMeta, exactModel } from "./model-rank.mjs";
import { refreshHistory } from "./model-history.mjs";
import { fetchSteam } from "./steam.mjs";
import { assertPublicSite, safeError } from "./public-safety.mjs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { writeFileSync, readFileSync, existsSync, mkdirSync, readdirSync, statSync, rmSync } from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { updateLearn } from "./learn-update.mjs";
import { createGenerator } from "./generation.mjs";
import { buildDataIndex, archiveLine, resolveCitations } from "./citations.mjs";
import { ruleBrief, canUseRules } from "./rule-brief.mjs";
import { gunzipSync } from "node:zlib";
import {
  CITIES, WEATHER_CODES, CATEGORIES, HOT_PLATFORMS, OPTIONS,
} from "./config.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(__dirname, "site", "data");
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";

const log = (...a) => console.log("[fetch]", ...a);
const warn = (...a) => console.warn("[fetch:skip]", ...a);

// ---------------- 基础工具 ----------------
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function stripTags(s) {
  return String(s).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

async function fetchText(url, { timeoutMs = OPTIONS.fetchTimeoutMs, headers = {}, method = "GET", body, encoding, redirect } = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method, body, signal: ctrl.signal,
      headers: { "User-Agent": UA, Accept: "*/*", ...headers },
      redirect: redirect === "error" || Object.keys(headers).some(k => /^(authorization|cookie|x-webapi-key)$/i.test(k))
        ? "error" : "follow",
    });
    if (!res.ok) {
      const error=new Error(`HTTP ${res.status}`);
      error.retryAfter=res.headers.get('retry-after');
      throw error;
    }
    const charset=encoding||res.headers.get('content-type')?.match(/charset=["']?([\w-]+)/i)?.[1];
    if(/^gb(?:2312|k|18030)$/i.test(charset)) return new TextDecoder('gb18030').decode(await res.arrayBuffer());
    return await res.text();
  } finally {
    clearTimeout(t);
  }
}

async function fetchJSON(url, opts) {
  const txt = await fetchText(url, opts);
  return JSON.parse(txt);
}

// ---------------- tophub 聚合页解析 ----------------
function parseTopHub(html) {
  const items = [];
  for (const row of html.split("</tr>")) {
    const rankM = row.match(/<td align="center">(\d+)\.<\/td>/);
    if (!rankM) continue;
    let title = "", url = "";
    // 取行内最长的有效链接文字(过滤"登录"等短占位链接与图标链接)
    for (const m of row.matchAll(/<a href="([^"]+)"[^>]*rel="nofollow"[^>]*>([\s\S]*?)<\/a>/g)) {
      const txt = stripTags(decodeEntities(m[2]));
      if (txt.length >= 3 && /[\u4e00-\u9fffA-Za-z0-9]/.test(txt) && txt.length > title.length) {
        title = txt; url = decodeEntities(m[1]);
      }
    }
    if (!title || !url) continue;
    const hotM = row.match(/<div class="item-desc">([^<]*)<\/div>/);
    items.push({
      rank: parseInt(rankM[1], 10),
      title,
      url,
      hot: hotM ? decodeEntities(hotM[1]).trim() : "",
    });
  }
  return items;
}

// ---------------- 天气 ----------------
// 主: Open-Meteo(免 key, 数据全, 需可访问国外网络)
// 备: wthrcdn.etouch.cn(中国可访问, 免 key, 数据较简)
function weatherTextIcon(t = "") {
  if (/晴|clear|sunny/i.test(t)) return "☀️";
  if (/多云|云|cloudy|partly/i.test(t)) return "⛅";
  if (/阴|overcast/i.test(t)) return "☁️";
  if (/雷|thunder/i.test(t)) return "⛈️";
  if (/雨|rain|drizzle|shower/i.test(t)) return "🌧️";
  if (/雪|snow/i.test(t)) return "❄️";
  if (/雾|霾|fog|mist|haze/i.test(t)) return "🌫️";
  if (/风|沙|尘|wind|dust/i.test(t)) return "🌬️";
  return "🌡️";
}
const parseTemp = (s) => { const m = String(s || "").match(/(-?\d+)/); return m ? parseInt(m[1], 10) : null; };
const beijingToday = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Shanghai" });
const addDays = (dateStr, n) => { const d = new Date(dateStr + "T00:00:00"); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };

async function fetchWeatherOpenMeteo(c) {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${c.lat}&longitude=${c.lon}` +
    `&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max` +
    `&timezone=Asia%2FShanghai&forecast_days=7`;
  const j = await fetchJSON(url, { timeoutMs: 15000 });
  const wc = WEATHER_CODES[j.current.weather_code] || { text: "未知", icon: "🌡️" };
  const daily = (j.daily.time || []).map((date, i) => {
    const code = j.daily.weather_code[i];
    const w = WEATHER_CODES[code] || { text: "未知", icon: "🌡️" };
    return {
      date, code, text: w.text, icon: w.icon,
      tmax: Math.round(j.daily.temperature_2m_max[i]),
      tmin: Math.round(j.daily.temperature_2m_min[i]),
      precipProb: j.daily.precipitation_probability_max?.[i] ?? null,
    };
  });
  return {
    name: c.name,
    current: {
      temp: Math.round(j.current.temperature_2m),
      apparent: Math.round(j.current.apparent_temperature),
      humidity: j.current.relative_humidity_2m,
      wind: Math.round(j.current.wind_speed_10m),
      code: j.current.weather_code, text: wc.text, icon: wc.icon,
    },
    daily, stale: false,
  };
}

async function fetchWeatherEtouch(c) {
  const url = `https://wthrcdn.etouch.cn/weather_mini?city=${encodeURIComponent(c.name)}`;
  const j = await fetchJSON(url, { timeoutMs: 12000 });
  const d = j.data;
  const fc = d.forecast || [];
  const today = beijingToday();
  const daily = fc.slice(0, 7).map((f, i) => ({
    date: addDays(today, i),
    code: null,
    text: f.type || "",
    icon: weatherTextIcon(f.type),
    tmax: parseTemp(f.high), tmin: parseTemp(f.low), precipProb: null,
  }));
  const first = daily[0];
  return {
    name: c.name,
    current: {
      temp: parseTemp(d.wendu),
      apparent: null, humidity: null, wind: null, code: null,
      text: first?.text || "", icon: first?.icon || "🌡️",
    },
    daily, stale: false,
  };
}

async function withRetry(fn, attempts = 3, delayMs = 800) {
  let lastErr;
  for (let i = 0; i < attempts; i++) {
    try { return await fn(); } catch (e) { lastErr = e; await sleep(delayMs * (i + 1)); }
  }
  throw lastErr;
}

async function fetchWeatherWttr(c) {
  const url = `https://wttr.in/${encodeURIComponent(c.name)}?format=j1&lang=zh`;
  const j = await fetchJSON(url, { timeoutMs: 12000 });
  const cur = (j.current_condition && j.current_condition[0]) || {};
  const text = (cur.lang_zh && cur.lang_zh[0] && cur.lang_zh[0].value) ||
               (cur.weatherDesc && cur.weatherDesc[0] && cur.weatherDesc[0].value) || "";
  const daily = (j.weather || []).slice(0, 7).map((d) => {
    const h = (d.hourly && d.hourly[0]) || {};
    const dt = (h.lang_zh && h.lang_zh[0] && h.lang_zh[0].value) ||
               (h.weatherDesc && h.weatherDesc[0] && h.weatherDesc[0].value) || "";
    return {
      date: d.date, code: null,
      text: dt, icon: weatherTextIcon(dt),
      tmax: Math.round(parseFloat(d.maxtempC)),
      tmin: Math.round(parseFloat(d.mintempC)),
      precipProb: null,
    };
  });
  const temp = parseFloat(cur.temp_C);
  return {
    name: c.name,
    current: {
      temp: isNaN(temp) ? null : Math.round(temp),
      apparent: Math.round(parseFloat(cur.FeelsLikeC)) || null,
      humidity: parseFloat(cur.humidity) || null,
      wind: parseFloat(cur.windspeedKmph) || null,
      code: null, text, icon: weatherTextIcon(text),
    },
    daily, stale: false,
  };
}

async function fetchWeather() {
  const cities = [];
  for (const c of CITIES) {
    let city = null;
    for (const fn of [fetchWeatherOpenMeteo, fetchWeatherEtouch, fetchWeatherWttr]) {
      try {
        city = await withRetry(() => fn(c), 3, 800);
        log(`天气: ${c.name} OK (${fn.name})`);
        break;
      } catch (e) {
        warn(`天气 ${c.name} (${fn.name}) 失败: ${safeError(e)}`);
      }
    }
    if (!city) city = { name: c.name, current: null, daily: [], stale: true };
    cities.push(city);
    await sleep(OPTIONS.requestDelayMs);
  }
  return { cities, updatedAt: new Date().toISOString() };
}

// 一轮抓取内新闻与热榜共用极客公园的同一次响应。请求失败仍可重试。
let geekParkResponse;
function readFeedText(url,options) {
  if(url!==geekParkApi)return fetchText(url,options);
  return geekParkResponse??=fetchText(url,options).catch(err=>{geekParkResponse=null;throw err});
}

// 同一轮的新闻、备用索引和社区检索共享 Google 新闻的请求间隔与退避时间。
const readChannel = pacedReader(readFeedText);

// ---------------- 热搜 ----------------
let tophubFailures = 0;
async function fetchHotPlatform(p) {
  const mk=(rows,extra)=>platformResult(p,rows,OPTIONS.perHotMax,extra);
  // 聚合源优先 (tophub, 免登录)；连续失败 2 次后本轮熔断跳过，避免重复请求拖慢任务
  if (p.tophub && tophubFailures < 2) {
    try {
      const html = await fetchText(`https://tophub.today/n/${p.tophub}`, {
        headers: { Referer: "https://tophub.today/" },
      });
      const list = parseTopHub(html).slice(0, OPTIONS.perHotMax);
      if (list.length) {
        tophubFailures = 0;
        log(`热搜 ${p.name} ← tophub (+${list.length})`);
        return mk(list,{url:"https://tophub.today/n/"+p.tophub,description:"经今日热榜收录，条目链接指向原站。"});
      }
      tophubFailures++;
    } catch (e) {
      tophubFailures++;
      warn(`热搜 ${p.name} (tophub) 失败: ${safeError(e)}`);
    }
  } else if (p.tophub) {
    warn(`热搜 ${p.name} (tophub) 跳过: 本轮上游已连续失败`);
  }
  try {
    const readers={readJSON:fetchJSON,readText:fetchText,limit:OPTIONS.perHotMax};
    if(cnPlatforms.some(x=>x.id===p.id)) return mk(await cnItems(p.id,readers));
    if(communityPlatforms.some(x=>x.id===p.id)) return mk(await communityItems(p.id,readers));
    switch (p.id) {
      case "weibo": {
        const j = await fetchJSON("https://weibo.com/ajax/side/hotSearch", {
          headers: { Referer: "https://weibo.com" },
        });
        const list = (j.data?.realtime || []).slice(0, OPTIONS.perHotMax);
        return mk(list.map((it, i) => ({
          rank: i + 1, title: it.word, hot: it.num ? `${Math.round(it.num / 10000)}万` : (it.note || ""),
          url: `https://s.weibo.com/weibo?q=${encodeURIComponent(it.word)}`,
        })));
      }
      case "baidu": {
        const j = await fetchJSON("https://top.baidu.com/api/board?platform=wise&tab=realtime");
        // 百度接口层级常变, 递归收集所有带 word 字段的词条
        const seen = new Set();
        const list = [];
        const walk = (node) => {
          if (!node) return;
          if (Array.isArray(node)) { for (const x of node) walk(x); return; }
          if (typeof node !== "object") return;
          if (typeof node.word === "string" && node.word) {
            if (!seen.has(node.word)) { seen.add(node.word); list.push(node); }
            return;
          }
          for (const k of ["content", "list", "children", "data"]) if (node[k]) walk(node[k]);
        };
        walk(j.data?.cards);
        return mk(list.slice(0, OPTIONS.perHotMax).map((it, i) => ({
          rank: i + 1, title: it.word, hot: it.hotScore || it.newHotName || "",
          url: it.rawUrl || it.url || `https://www.baidu.com/s?wd=${encodeURIComponent(it.word)}`,
        })));
      }
      case "zhihu": {
        const parseZ = (raw) => (raw.data || []).slice(0, OPTIONS.perHotMax).map((it, i) => {
          const link = String(it.target?.url || "");
          const qid = (link.match(/questions\/(\d+)/) || [])[1] || it.target?.id || "";
          return { rank: i + 1, title: it.target?.title || it.target?.title_area?.text || "",
            hot: it.detail_text || "", url: qid ? `https://www.zhihu.com/question/${qid}` : link };
        }).filter((x) => x.title);
        let list = [];
        try {
          // api.zhihu.com 免登录可用(含 GitHub runner); www 接口需要 Cookie。
          list = parseZ(await fetchJSON("https://api.zhihu.com/topstory/hot-lists/total?limit=50", { headers: { Referer: "https://www.zhihu.com" } }));
        } catch { /* 再试带 Cookie 的 www 接口 */ }
        if (!list.length) {
          const cookie = process.env.ZHIHU_COOKIE || "";
          const headers = { Referer: "https://www.zhihu.com" };
          if (cookie) headers.Cookie = cookie;
          list = parseZ(await fetchJSON("https://www.zhihu.com/api/v3/feed/topstory/hot-lists/total?limit=50", { headers }));
        }
        return mk(list);
      }
      case "bilibili": {
        const j = await fetchJSON("https://api.bilibili.com/x/web-interface/search/square?limit=15&platform=web", {
          headers: { Referer: "https://www.bilibili.com" },
        });
        const list = (j.data?.trending?.list || []).slice(0, OPTIONS.perHotMax);
        return mk(list.map((it, i) => ({
          rank: i + 1, title: it.keyword || it.show_name, hot: it.heat_score ? `热度 ${it.heat_score}` : "",
          url: `https://search.bilibili.com/all?keyword=${encodeURIComponent(it.keyword || it.show_name)}`,
        })));
      }
      case "toutiao": {
        const j = await fetchJSON("https://www.toutiao.com/hot-event/hot-board/?origin=toutiao_pc", {
          headers: { Referer: "https://www.toutiao.com" },
        });
        const list = (j.data || []).slice(0, OPTIONS.perHotMax);
        return mk(list.map((it, i) => ({
          rank: i + 1, title: it.Title || it.title, hot: it.HotValue || it.hotValue || "",
          url: it.Url || it.url || `https://so.toutiao.com/search?keyword=${encodeURIComponent(it.Title)}`,
        })));
      }
      case "tencent": {
        const j = await fetchJSON("https://r.inews.qq.com/gw/event/hot_ranking_list?page_size=50", {
          headers: { Referer: "https://news.qq.com/" },
        });
        const raw = (j.idlist && j.idlist[0] && j.idlist[0].newslist) || [];
        const list = raw
          .filter((it) => it && it.title && (it.url || it.surl) && !/每10分钟更新|用户最关注/.test(it.title))
          .slice(0, OPTIONS.perHotMax);
        return mk(list.map((it, i) => ({
          rank: i + 1, title: it.title, hot: "",
          url: it.url || it.surl || `https://view.inews.qq.com/a/${it.id}`,
        })));
      }
      case "v2ex": {
        const j = await fetchJSON("https://www.v2ex.com/api/topics/hot.json");
        const list = (Array.isArray(j) ? j : []).slice(0, OPTIONS.perHotMax);
        return mk(list.map((it, i) => ({
          rank: i + 1, title: it.title, hot: it.replies ? `💬 ${it.replies}` : "",
          url: it.url || `https://www.v2ex.com/t/${it.id}`,
        })));
      }
      case "netease": {
        const j = await fetchJSON("https://m.163.com/fe/api/hot/news/flow");
        const list = (j.data?.list || []).slice(0, OPTIONS.perHotMax);
        return mk(list.map((it, i) => ({
          rank: i + 1, title: it.title, hot: it.source || "",
          url: `https://www.163.com/dy/article/${it.docid}.html`,
        })));
      }
      case "hupu": {
        const j = await fetchJSON("https://m.hupu.com/api/v2/bbs/topicThreads?topicId=1&page=1");
        const list = (j.data?.topicThreads || []).slice(0, OPTIONS.perHotMax);
        return mk(list.map((it, i) => ({
          rank: i + 1, title: it.title, hot: it.replies ? `💬 ${it.replies}` : "",
          url: `https://bbs.hupu.com/${it.tid}.html`,
        })));
      }
      case "guokr": {
        const j = await fetchJSON("https://www.guokr.com/beta/proxy/science_api/articles?limit=30");
        const list = (Array.isArray(j) ? j : []).slice(0, OPTIONS.perHotMax);
        return mk(list.map((it, i) => ({
          rank: i + 1, title: it.title, hot: it.author?.nickname || "",
          url: `https://www.guokr.com/article/${it.id}`,
        })));
      }
      case "kr36":
      case "kr36-24h": {
        const j = await fetchJSON("https://gateway.36kr.com/api/mis/nav/home/nav/rank/hot", {
          method: "POST",
          headers: { "Content-Type": "application/json; charset=utf-8" },
          body: JSON.stringify({ partner_id: "wap", param: { siteId: 1, platformId: 2 }, timestamp: Date.now() }),
        });
        const list = (j.data?.hotRankList || []).slice(0, OPTIONS.perHotMax);
        return mk(list.map((it, i) => ({
          rank: i + 1, title: it.templateMaterial?.widgetTitle,
          hot: it.templateMaterial?.authorName || "",
          url: `https://www.36kr.com/p/${it.itemId}`,
        })));
      }
      case "juejin": {
        const j = await fetchJSON("https://api.juejin.cn/recommend_api/v1/article/recommend_all_feed", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id_type: 2, sort_type: 200, cursor: "0", limit: 20 }),
        });
        const list = (j.data || []).slice(0, OPTIONS.perHotMax);
        return mk(list.map((it, i) => ({
          rank: i + 1, title: it.item_info?.article_info?.title,
          hot: it.item_info?.article_info?.hot_value ? `🔥 ${it.item_info.article_info.hot_value}` : "",
          url: `https://juejin.cn/post/${it.item_info?.article_info?.article_id}`,
        })));
      }
      case "earthquake": {
        const j = await fetchJSON("https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson");
        const list = (j.features || []).slice(0, OPTIONS.perHotMax);
        return mk(list.map((f, i) => ({
          rank: i + 1,
          title: `${f.properties?.place || ""} (M${f.properties?.mag ?? "?"})`,
          hot: new Date(f.properties?.time).toISOString().slice(0, 16).replace("T", " "),
          url: f.properties?.url || `https://earthquake.usgs.gov/earthquakes/eventpage/${f.id}`,
        })));
      }
      case "hellogithub": {
        const j = await fetchJSON("https://abroad.hellogithub.com/v1/?sort_by=featured&tid=&page=1");
        const list = (j.data || []).slice(0, OPTIONS.perHotMax);
        return mk(list.map((it, i) => ({
          rank: i + 1, title: it.title,
          hot: it.clicks_total ? `👀 ${it.clicks_total}` : "",
          url: `https://hellogithub.com/repository/${it.item_id}`,
        })));
      }
      case "huxiu": {
        const j = await fetchJSON("https://moment-api.huxiu.com/web-v3/moment/feed?platform=www");
        const list = (j.data?.moment_list?.datalist || []).slice(0, OPTIONS.perHotMax);
        return mk(list.map((it, i) => ({
          rank: i + 1,
          title: String(it.content || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 120),
          hot: it.count_info?.agree_num ? `👍 ${it.count_info.agree_num}` : "",
          url: `https://www.huxiu.com/moment/${it.object_id}.html`,
        })));
      }
      case "dgtle": {
        const j = await fetchJSON("https://opser.api.dgtle.com/v2/news/index");
        const list = (j.items || []).slice(0, OPTIONS.perHotMax);
        return mk(list.map((it, i) => ({
          rank: i + 1, title: it.title, hot: it.from || "",
          url: `https://www.dgtle.com/article/${it.id}`,
        })));
      }
      case "geekpark": {
        const list=geekParkPosts(await readFeedText(geekParkApi));
        return mk(list.map(({title,url,publishedAt,hot})=>({title,url,publishedAt,hot})),
          {url:'https://www.geekpark.net/',description:'极客公园首页 · 原站顺序，附文章浏览量。'});
      }
      case "reddit": {
        const {rows,extra}=await redditBoard({readJSON:fetchJSON,readText:readChannel,gnewsDelayMs:0,clientId:process.env.REDDIT_CLIENT_ID,clientSecret:process.env.REDDIT_CLIENT_SECRET});
        return mk(rows,extra);
      }
      case "hn": {
        const j = await fetchJSON("https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=15");
        const list = (j.hits || []).slice(0, OPTIONS.perHotMax);
        return mk(list.map((it, i) => ({
          rank: i + 1, title: it.title, hot: `▲${it.points ?? 0}`,
          url: it.url || `https://news.ycombinator.com/item?id=${it.objectID}`,
        })));
      }
      case "gtrends": {
        const xml = await fetchText("https://trends.google.com/trending/rss?geo=US");
        return mk(trendRows(xml),{url:'https://trends.google.com/trending?geo=US',description:'美国搜索趋势 · 点击词条可查看近一天的搜索热度。'});
      }
      case "douyin": {
        const j = await fetchJSON("https://www.iesdouyin.com/web/api/v2/hotsearch/billboard/word/", {headers:{Referer:"https://www.douyin.com/"}});
        const list = (j.word_list || []).slice(0, OPTIONS.perHotMax);
        return mk(list.map((it, i) => ({
          rank: i + 1, title: it.word,
          hot: it.hot_value ? `${Math.round(it.hot_value / 10000)}万` : "",
          url: `https://www.douyin.com/search/${encodeURIComponent(it.word)}`,
        })));
      }
      case "kuaishou": {
        const html = await fetchText("https://www.kuaishou.com/?isHome=1");
        const list = [];
        for (const chunk of html.split('<div class="rank-item"').slice(1)) {
          const a = chunk.match(/<a href="([^"]+)"[^>]*class="rank-name"[^>]*>([\s\S]*?)<\/a>/);
          if (!a) continue;
          const title = stripHtml(decodeEntities(a[2])).trim();
          if (!title) continue;
          const hot = chunk.match(/<span class="hot-value"[^>]*>([\s\S]*?)<\/span>/);
          list.push({ rank: list.length + 1, title, hot: hot ? stripHtml(decodeEntities(hot[1])).trim() : "", url: decodeEntities(a[1]) });
          if (list.length >= OPTIONS.perHotMax) break;
        }
        return mk(list);
      }
      case "ithome": {
        const xml = await fetchText("https://www.ithome.com/rss/");
        const list = parseRSS(xml).slice(0, OPTIONS.perHotMax);
        return mk(list.map((it, i) => ({ rank: i + 1, title: it.title, hot: "", url: it.url })), { url: "https://www.ithome.com/", description: "IT之家原站 RSS 最新文章（原站顺序）。" });
      }
      case "csdn": {
        const j = await fetchJSON("https://blog.csdn.net/phoenix/web/blog/hot-rank?page=0&pageSize=25", {headers:{Referer:"https://blog.csdn.net/"}});
        const list = (j.data || []).slice(0, OPTIONS.perHotMax);
        return mk(list.map((it, i) => ({ rank: i + 1, title: it.articleTitle, hot: it.pcHotRankScore || "", url: it.articleDetailUrl })));
      }
      case "tieba": {
        const j = await fetchJSON("https://tieba.baidu.com/hottopic/browse/topicList", {headers:{Referer:"https://tieba.baidu.com/"}});
        const list = (j.data?.bang_topic?.topic_list || []).slice(0, OPTIONS.perHotMax);
        return mk(list.map((it, i) => ({ rank: i + 1, title: it.topic_name, hot: it.discuss_num ? `${it.discuss_num} 讨论` : "", url: decodeEntities(it.topic_url) })));
      }
      case "douban-movie": {
        const j = await fetchJSON("https://movie.douban.com/j/search_subjects?type=movie&tag=" + encodeURIComponent("热门") + "&sort=recommend&page_limit=20&page_start=0", {headers:{Referer:"https://movie.douban.com/"}});
        const list = (j.subjects || []).slice(0, OPTIONS.perHotMax);
        return mk(list.map((it, i) => ({ rank: i + 1, title: it.title, hot: it.rate ? `评分 ${it.rate}` : "", url: it.url })), { url: "https://movie.douban.com/", description: "豆瓣电影热门（原站接口，按推荐排序）。" });
      }
      case "acfun": {
        const j = await fetchJSON("https://www.acfun.cn/rest/pc-direct/rank/channel?channelId=0&rankPeriod=DAY", {headers:{Referer:"https://www.acfun.cn/"}});
        const list = (j.rankList || []).slice(0, OPTIONS.perHotMax);
        return mk(list.map((it, i) => ({ rank: i + 1, title: it.contentTitle || it.title, hot: it.likeCount ? `👍 ${it.likeCount}` : "", url: it.shareUrl || `https://www.acfun.cn/v/ac${it.dougaId || it.contentId}` })));
      }
      case "dongqiudi": {
        const j = await fetchJSON("https://www.dongqiudi.com/api/app/tabs/web/1.json", {headers:{Referer:"https://www.dongqiudi.com/"}});
        const list = (j.articles || []).slice(0, OPTIONS.perHotMax);
        return mk(list.map((it, i) => ({ rank: i + 1, title: it.title, hot: it.comments_total ? `💬 ${it.comments_total}` : "", url: it.share || `https://www.dongqiudi.com/article/${it.id}` })));
      }
      case "github": {
        const repos = await fetchGitHubTrending();
        return mk(repos.slice(0, OPTIONS.perHotMax).map((r, i) => ({ rank: i + 1, title: r.repo + (r.desc ? " — " + r.desc.slice(0, 60) : ""), hot: r.starsToday ? `+${r.starsToday}★` : `★ ${r.stars}`, url: r.url })), { url: "https://github.com/trending", description: "GitHub Trending 日榜（原站页面）。" });
      }
      case "producthunt": {
        const xml = await fetchText("https://www.producthunt.com/feed");
        const list = parseRSS(xml).slice(0, OPTIONS.perHotMax);
        return mk(list.map((it, i) => ({ rank: i + 1, title: it.title, hot: "", url: it.url })), { url: "https://www.producthunt.com/", description: "Product Hunt 官方 Feed 最新产品。" });
      }
      default:
        throw new Error("unknown platform");
    }
  } catch (e) {
    warn(`热搜 ${p.name} 失败: ${safeError(e)}`);
    return { id:p.id,name:p.name,kind:p.kind,url:p.url,description:p.description,items:[],stale:true,
      error:/^HTTP [45]\d{2}$/.test(e.message)?e.message:e.message==='没有有效条目'?e.message:'本轮未取得可用内容' };
  }
}

// ---------------- 翻译 (多端点回退: Google gtx → MyMemory) ----------------
async function translateGtx(text) {
  const url =
    `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=zh-CN&dt=t&q=${encodeURIComponent(text)}`;
  const j = await fetchJSON(url, { timeoutMs: 8000 });
  const seg = (j && j[0]) || [];
  return seg.map((s) => s && s[0]).filter(Boolean).join("").trim();
}

async function translateMyMemory(text) {
  const url =
    `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=en|zh-CN`;
  const j = await fetchJSON(url, { timeoutMs: 10000 });
  const t = (j && j.responseData && j.responseData.translatedText) || "";
  if (!t || /MYMEMORY WARNING|QUERY LENGTH LIMIT|NO QUERY SPECIFIED/i.test(t)) return "";
  return t.trim();
}

async function translateOnce(text) {
  for (const fn of [translateGtx, translateMyMemory]) {
    try {
      const r = await fn(text);
      if (r && r.length && r !== text) return r;
    } catch {
      // 尝试下一个端点
    }
  }
  return "";
}

async function translateMany(texts) {
  const out = new Map();
  const todo = texts.slice(0, OPTIONS.translateMax);
  let idx = 0;
  const workers = Array.from({ length: OPTIONS.translateConcurrency }, async () => {
    while (idx < todo.length) {
      const i = idx++;
      const t = todo[i];
      try {
        out.set(t, await translateOnce(t));
      } catch {
        out.set(t, "");
      }
    }
  });
  await Promise.all(workers);
  return out;
}

// 用模型把本轮机器翻译的英文标题再润色一遍(最多 2 批 × 40 条 = 2 次调用), 失败则保留机翻。
async function polishTitles(categories, platforms) {
  if (!generator.enabled) return;
  const items = [];
  for (const c of categories) for (const s of c.subs) for (const it of s.items) items.push(it);
  for (const p of platforms) if (p.kind === "intl") for (const it of p.items) items.push(it);
  const targets = items.filter(it => it && it.lang === "en" && it.title && it.titleZh && it.machineTranslated && it.titleZhMethod !== "ai");
  if (!targets.length) return;
  let polished = 0;
  for (let start = 0; start < targets.length && start < 80; start += 40) {
    const batch = targets.slice(start, start + 40);
    let out = null;
    try {
      out = await aiAnnotate(
        "你是专业的英文到中文新闻译者。把每条英文标题译成准确、自然的中文: 不要漏词, 保留专有名词(机构/产品/模型名用常见写法), 语句通顺; 不要添加原文没有的信息。只输出严格 JSON。",
        JSON.stringify({ items: batch.map((it, i) => ({ i, en: it.title })), format: { items: [{ i: 0, zh: "中文标题" }] } })
      );
    } catch { out = null; }
    if (!out || !Array.isArray(out.items)) continue;
    const map = new Map(out.items.map(x => [Number(x && x.i), typeof x?.zh === "string" ? x.zh.trim() : ""]));
    batch.forEach((it, idx) => {
      const zh = map.get(idx) || "";
      if (zh.length >= 2 && zh.length <= 300 && zh !== it.title) {
        it.titleZh = zh;
        it.titleZhMethod = "ai";
        polished++;
      }
    });
  }
  if (polished) log(`标题翻译润色: ${polished} 条用模型重译`);
}

// ---------------- 新闻抓取 ----------------
function fetchNews(journals,journalRead) {
  return collectNews(CATEGORIES,{journalRead,limit:OPTIONS.perSubMax,delay:OPTIONS.requestDelayMs,log,warn,
    onPapers:(report,items)=>{if (items[0]?.via?.startsWith("Crossref ")||items[0]?.via?.startsWith("Europe PMC ")) journals.set(report.name,items);}});
}

// ---------------- 合并旧数据(容错回退) ----------------
function readJson(name) {
  const p = join(DATA_DIR, name);
  try { return JSON.parse(readFileSync(p, "utf8")); } catch { return null; }
}

// 恢复上一版数据时只读本地历史。浅克隆或没有 Git 时由调用方降级。
function historyGit(...args) {
  if (process.env.INFODIFF_STAGED === "true") throw new Error("独立刷新，无 Git 历史");
  return execFileSync("git", args, {
    cwd: __dirname, encoding: "utf8", timeout: 5000, maxBuffer: 16 * 1024 * 1024,
    stdio: ["ignore", "pipe", "ignore"], windowsHide: true,
  });
}

function priorLiveBench() {
  // 兼容已经写入空榜的旧版本。只回看前一个 AI 榜快照。
  try {
    const [, sha] = historyGit("log", "-2", "--format=%H", "--", "site/data/airank.json").trim().split(/\s+/);
    return sha ? JSON.parse(historyGit("show", sha + ":site/data/airank.json")).livebench : null;
  } catch { return null; }
}

function priorTranslations() {
  try {
    const [, sha] = historyGit("log", "-2", "--format=%H", "--", "site/data/news.json", "site/data/hot.json").trim().split(/\s+/);
    if (!sha) return null;
    const { categories } = JSON.parse(historyGit("show", sha + ":site/data/news.json"));
    const { platforms } = JSON.parse(historyGit("show", sha + ":site/data/hot.json"));
    return { categories, platforms };
  } catch { return null; }
}

function mergeNews(fresh, old) {
  if (!old) return fresh;
  const oldSubs = new Map();
  for (const c of old.categories) for (const s of c.subs) oldSubs.set(`${c.id}/${s.id}`, s);
  for (const cat of fresh) for (const sub of cat.subs) {
    if (sub.items.length === 0) {
      const prior=oldSubs.get(`${cat.id}/${sub.id}`);
      const carried=prior?.items||[];
      if (carried.length) {
        sub.items = carried;
        sub.previousAt=prior.previousAt||(!prior.stale?old.updatedAt:null);
        sub.stale = true;
        warn(`新闻 ${cat.name}/${sub.name} 全部失败, 沿用旧数据`);
      }
    }
  }
  return fresh;
}

function mergeWeather(fresh) {
  const old = readJson("weather.json");
  if (!old) return fresh;
  const oldMap = new Map(old.cities.map((c) => [c.name, c]));
  for (const c of fresh.cities) {
    if (!c.current && oldMap.get(c.name)?.current) {
      Object.assign(c, oldMap.get(c.name));
      c.stale = true;
      warn(`天气 ${c.name} 失败, 沿用昨日数据`);
    }
  }
  return fresh;
}

// 给所有条目加稳定 ID(单条详解/引用用)
function addIds(newsCategories, hotPlatforms) {
  const idOf = (u) => createHash("sha1").update(String(u || "")).digest("hex").slice(0, 12);
  for (const cat of newsCategories) for (const sub of cat.subs) for (const it of sub.items) if (!it.id) it.id = idOf(it.url);
  for (const p of hotPlatforms) for (const it of p.items) if (!it.id) it.id = idOf(it.url);
}

// ---------------- AI 调用(可切换任意 OpenAI 兼容端点, 服务商不绑定) ----------------
const generator = createGenerator(process.env,fetchText);
const aiJson = generator.generate;

// ---------------- AI 每日解读 (DeepSeek) ----------------
function digestFingerprint(newsCategories, hotPlatforms) {
  const parts = [];
  for (const c of newsCategories) for (const s of c.subs) for (const it of s.items) parts.push(it.title, it.url);
  for (const p of hotPlatforms) for (const it of p.items) parts.push(it.title, it.url);
  return createHash("sha256").update(parts.join("\u0001")).digest("hex").slice(0, 16);
}

function normalizeCategory(s) {
  s = String(s || "").trim();
  if (!s) return "其他";
  const rules = [
    ["科技/AI", /科技|AI|人工智能|互联网|软件|开源|大模型|芯片|半导体|机器人|数码/],
    ["财经/市场", /财经|经济|金融|市场|宏观|股市|货币|贸易|关税|企业|商业/],
    ["军事/安全", /军事|战争|国防|武器|军队|装备|冲突|安全|情报/],
    ["国际/时政", /国际|时政|外交|政治|选举|政府|领导人|峰会|地缘|国事/],
    ["社会/民生", /民生|社会|政策|教育|医疗|住房|交通|社保|就业|养老|法律|案件/],
    ["健康/科学", /健康|医学|疾病|癌症|疫苗|养生|科学|研究|太空|物理|化学|生物|环境|气候/],
    ["文娱/体育", /游戏|电竞|体育|足球|篮球|影视|电影|娱乐|音乐|明星/],
  ];
  for (const [cat, re] of rules) if (re.test(s)) return cat;
  return "其他";
}

async function generateDigest(newsCategories, hotPlatforms) {
  if (!generator.enabled) { warn("本轮未启用模型，跳过 AI 解读生成"); return null; }
  const { index, dataText } = buildDataIndex(newsCategories, hotPlatforms);
  const digest = await aiJson(
    "你是资深信息分析师,每天为用户生成「每日信息差」解读。任务:基于给定的热搜榜与新闻标题,总结当天最重要的 10-12 个话题(按重要性从高到低,前 4-6 条为当日最重要的核心话题),每个话题说明:发生了什么、为什么重要、意味着什么、接下来关注什么,并标注所属领域。硬性要求:①每个话题必须给依据(sources 字段),只能引用数据中真实出现的编号(H1、N12 等),严禁编造标题或链接，只选直接相关的条目，热搜词与讨论不能作为独立事实确认;②只依据给定数据,数据中没有的信息不要写,重要影响或预测若无材料支持,明确写「现有材料不足,需核验原文」;③每个话题只归纳同一事件簇内直接相关的事实,严禁把不同事件或无关行业新闻强行拼接进同一句话;④客观中立不站队;⑤输出严格 JSON。",
    `今天的数据(每条都有编号,引用依据时用编号):\n${dataText}\n\n请输出 JSON(不要 markdown 代码块),格式:{"summary":"整体形势 2-3 句","items":[{"topic":"话题","category":"领域(只能从以下选:科技/AI、财经/市场、国际/时政、社会/民生、健康/科学、军事/安全、文娱/体育、其他)","overview":"发生了什么 1-2 句","why":"为什么重要 1 句","implication":"意味着什么/影响 1-2 句","next":"接下来关注什么 1 句","sources":["H3","N12"],"tags":["细分标签1"]}]}。items 按全局重要性从高到低排序, 共 10-12 条(前 4-6 条是最重要核心话题); sources 为依据编号数组, 每项 1-6 个编号。`,
    5000
  );
  if (!digest || !Array.isArray(digest.items) || !digest.items.length) throw new Error("AI 解读返回格式无效");
  const idxMap = new Map(index.map((x) => [x.id, x]));
  digest.items = digest.items
    .slice(0, 12)
    .map((it) => {
      const srcs = resolveCitations(it.sources, idxMap);
      return {
        topic: String(it.topic || "").slice(0, 80),
        category: normalizeCategory(it.category || it.tags?.join(" ") || ""),
        overview: String(it.overview || "").slice(0, 300),
        why: String(it.why || "").slice(0, 200),
        implication: String(it.implication || "").slice(0, 300),
        next: String(it.next || "").slice(0, 200),
        sources: srcs,
        insufficient: srcs.length === 0,
        tags: Array.isArray(it.tags) ? it.tags.slice(0, 3).map(String) : [],
      };
    })
    .filter((it) => it.topic);
  digest.summary = String(digest.summary || "").slice(0, 500);
  return digest;
}

// 从上一份有效结果切换到新日期前保留存档，即使不在 Git 仓库里也可跨日阅读。
function keepPrior(file, previous, date) {
  const day = previous?.date;
  if (!/^\d{4}-\d\d-\d\d$/.test(day) || day>=date || !belongsTo(day,file,previous)) return;
  const dir = join(__dirname, "site", "history", day);
  mkdirSync(dir,{recursive:true});
  if (!existsSync(join(dir,file))) writeFileSync(join(dir,file),JSON.stringify(previous,null,2));
}

async function updateBrief(file, date, categories, platforms) {
  const old = readJson(file);
  const fp = digestFingerprint(categories,platforms);
  if (old?.date>date && old.items?.length) return;
  if (belongsTo(date,file,old) && old.fingerprint===fp && (old.method!=="rules" || !generator.enabled)) {
    log(file+" 内容未变，沿用同日结果");
    return;
  }
  let next;
  if (generator.enabled) {
    try {
      next = file==="digest.json" ? await generateDigest(categories,platforms) : await generateDaily(categories,platforms);
      if (!next?.items?.length) throw new Error("没有可用话题");
      // 不让模型指定额外的顶层字段。
      next = {summary:next.summary, items:next.items, method:generator.stats.mode};
    } catch (err) {
      next = null;
      warn(file+" 模型生成未完成，"+safeError(err));
    }
  }
  if (!next && canUseRules(old,date)) {
    next = ruleBrief(categories,platforms,file==="digest.json"?12:10);
  }
  if (!next) {
    if (old?.items?.length) writeFileSync(join(DATA_DIR,file),JSON.stringify({...old,stale:true},null,2));
    warn(file+" 缺少新材料或已有同日模型稿，保留上一份并标记沿用");
    return;
  }
  keepPrior(file,old,date);
  const record={...next,date,updatedAt:new Date().toISOString(),fingerprint:fp,stale:false};
  writeFileSync(join(DATA_DIR,file),JSON.stringify(record,null,2));
  log(file+" 已更新，方式 "+record.method+"，共 "+record.items.length+" 个话题");
}

// ---------------- 历史归档 / 回填 / 周榜 ----------------
function rebuildHistoryIndex(histDir) {
  const dates = readdirSync(histDir)
    .filter((n) => /^\d{4}-\d{2}-\d{2}$/.test(n))
    .sort().reverse().slice(0, 30);
  writeFileSync(join(histDir, "index.json"), JSON.stringify({ dates }));
  return dates;
}

function archiveHistory(today, snapshots) {
  const histDir = join(__dirname, "site", "history");
  mkdirSync(join(histDir, today), { recursive: true });
  for (const f of ["meta.json", "news.json", "hot.json", "weather.json", "digest.json", "daily.json"]) {
    const target = join(histDir, today, f);
    let prior;
    try { if (existsSync(target)) prior = JSON.parse(readFileSync(target, "utf8")); }
    catch { warn(`归档 ${today}/${f} 损坏，尝试恢复`); }
    const chosen = selectSnapshot(today, f, snapshots[f] ?? readJson(f), prior, gitFileAt);
    if (!chosen) {
      warn(`缺少 ${today} 的 ${f}，跳过，避免错日写入`);
    } else if (chosen !== prior) {
      writeFileSync(target, JSON.stringify(chosen, null, 2));
    }
  }
  const keep = new Set();
  for (let i = 0; i < 30; i++) {
    keep.add(precedingDay(today, i));
  }
  for (const name of readdirSync(histDir)) {
    const p = join(histDir, name);
    if (/^\d{4}-\d{2}-\d{2}$/.test(name) && !keep.has(name) && statSync(p).isDirectory()) {
      rmSync(p, { recursive: true, force: true });
    }
  }
  const dates = rebuildHistoryIndex(histDir);
  log(`历史归档 ${today}, 保留 ${dates.length} 天`);
}

function backfillHistory(today) {
  try {
    const histDir = join(__dirname, "site", "history");
    mkdirSync(histDir, { recursive: true });
    const since = [precedingDay(today, 29), "2026-12-04"].sort().at(-1);
    const dates = [];
    for (let d = new Date(since + "T00:00:00Z"); ; d.setUTCDate(d.getUTCDate() + 1)) {
      const ds = d.toISOString().slice(0, 10);
      if (ds >= today) break;
      dates.push(ds);
    }
    let filled = 0;
    for (const ds of dates) {
      for (const f of ["daily.json", "digest.json", "hot.json"]) {
        const target = join(histDir, ds, f);
        if (existsSync(target)) continue;
        try {
          const parsed = gitFileAt(ds,f);
          if (!parsed) continue;
          mkdirSync(join(histDir, ds), { recursive: true });
          writeFileSync(target, JSON.stringify(parsed,null,2));
          filled++;
        } catch { /* skip */ }
      }
    }
    rebuildHistoryIndex(histDir);
    if (filled) log(`历史回填完成 (+${filled} 个文件)`);
  } catch (e) {
    warn(`历史回填跳过: ${safeError(e)}`);
  }
}

function gitFileAt(ds, file) {
  try {
    const sha = historyGit("log","--format=%H","--before="+ds+"T23:59:59+08:00","-1","--","site/data/"+file).trim();
    if (!sha) return null;
    const record = JSON.parse(historyGit("show",sha+":site/data/"+file));
    return belongsTo(ds, file, record) ? record : null;
  } catch { return null; }
}

// 自愈: 为最近缺失的日期补生成总榜(定时任务漏跑时自动恢复)
async function selfHealDailies(boardDate) {
  const histDir = join(__dirname, "site", "history");
  const targets = [];
  for (let i = 1; i <= 3; i++) {
    const d = precedingDay(boardDate, i);
    if (!existsSync(join(histDir, d, "daily.json"))) targets.push(d);
  }
  for (const ds of targets) {
    try {
      const news = gitFileAt(ds, "news.json");
      const hot = gitFileAt(ds, "hot.json");
      if (!news || !hot) continue;
      const dl = await generateDaily(news.categories || [], hot.platforms || []);
      if (dl) {
        dl.date = ds;
        dl.updatedAt = new Date().toISOString();
        dl.stale = false;
        mkdirSync(join(histDir, ds), { recursive: true });
        writeFileSync(join(histDir, ds, "daily.json"), JSON.stringify(dl, null, 2));
        rebuildHistoryIndex(histDir);
        log(`自愈补生成 ${ds} 总榜完成 (${dl.items.length} 个事件)`);
      }
    } catch (e) {
      warn(`自愈补生成 ${ds} 总榜失败: ${safeError(e)}`);
    }
  }
}

// 若 site/history/ 中已有更新且非 stale 的总榜，同步到 site/data/daily.json，避免非夜间补跑导致首页日榜滞后
function syncLatestDaily(boardDate) {
  const histDir = join(__dirname, "site", "history");
  const cur = readJson("daily.json");
  const curDate = cur && typeof cur.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(cur.date) ? cur.date : "";
  for (let i = 0; i <= 7; i++) {
    const ds = precedingDay(boardDate, i);
    if (curDate && ds <= curDate) break;
    const p = join(histDir, ds, "daily.json");
    if (!existsSync(p)) continue;
    try {
      const rec = JSON.parse(readFileSync(p, "utf8"));
      if (belongsTo(ds, "daily.json", rec) && !rec.stale && Array.isArray(rec.items) && rec.items.length) {
        writeFileSync(join(DATA_DIR, "daily.json"), JSON.stringify(rec, null, 2));
        log(`同步最新日榜 ${ds} 到 site/data/daily.json`);
        return;
      }
    } catch {}
  }
}

async function generateWeekly(boardDate) {
  if (!generator.enabled) { warn("本轮未启用模型，跳过周榜生成"); return null; }
  const histDir = join(__dirname, "site", "history");
  const days = [];
  for (let i = 0; i < 7; i++) {
    days.push(precedingDay(boardDate, i));
  }
  days.sort();
  const lines = [];
  const evidenceMap = new Map();
  for (const ds of days) {
    const p = join(histDir, ds, "daily.json");
    if (!existsSync(p)) continue;
    try {
      const j = JSON.parse(readFileSync(p, "utf8"));
      for (const it of (j.items || []).slice(0, 8)) {
        lines.push(archiveLine(ds,it,evidenceMap));
      }
    } catch { /* skip */ }
  }
  if (lines.length < 5) { warn("周榜材料不足(历史归档尚未积累), 跳过"); return null; }
  const dataText = lines.slice(0, 80).join("\n");
  const weekly = await aiJson(
    "你是资深信息分析师,生成「每周信息总榜」。基于提供的近 7 天每日总榜话题,总结本周真正重要的事件。数量不固定(通常 5-10 个,大事多就多列)。每件给出 importance 评分(0-100),说明发生了什么、为什么重要、意味着什么、接下来关注什么。硬性要求:①sources 字段只能填与该事件直接相关的「依据编号」(如 R3)，不填媒体名，缺少依据时填空数组;②只依据给定材料,不足时写「现有材料不足,需核验原文」;③客观中立;④输出严格 JSON。",
    `近 7 天每日总榜材料:\n${dataText}\n\n请输出 JSON(不要 markdown 代码块),格式:{"summary":"本周总结 2-3 句","items":[{"topic":"事件","importance":85,"category":"领域(科技/AI、财经/市场、国际/时政、社会/民生、健康/科学、军事/安全、文娱/体育、其他)","overview":"发生了什么 1-2 句","why":"为什么重要 1 句","implication":"意味着什么/影响 1-2 句","next":"接下来关注什么 1 句","sources":["R3","R7"],"tags":["标签"]}]}。items 按 importance 降序, 5-10 个; sources 每项 1-4 个来源名。`,
    4000
  );
  if (!weekly || !Array.isArray(weekly.items) || !weekly.items.length) throw new Error("周榜返回格式无效");
  weekly.items = weekly.items
    .map((it) => {
      const srcs = resolveCitations(it.sources, evidenceMap, 4);
      const score = Math.max(0, Math.min(100, parseInt(it.importance, 10) || 0));
      return {
        topic: String(it.topic || "").slice(0, 80),
        importance: score,
        category: normalizeCategory(it.category || it.tags?.join(" ") || ""),
        overview: String(it.overview || "").slice(0, 300),
        why: String(it.why || "").slice(0, 200),
        implication: String(it.implication || "").slice(0, 300),
        next: String(it.next || "").slice(0, 200),
        sources: srcs,
        insufficient: srcs.length === 0,
        tags: Array.isArray(it.tags) ? it.tags.slice(0, 3).map(String) : [],
      };
    })
    .filter((it) => it.topic && it.importance >= 50)
    .sort((a, b) => b.importance - a.importance)
    .slice(0, 10)
    .map((it, i) => ({ ...it, rank: i + 1, tier: i < 3 ? "S" : i < 5 ? "A" : "B" }));
  if (!weekly.items.length) throw new Error("周榜无有效条目");
  weekly.summary = String(weekly.summary || "").slice(0, 500);
  return weekly;
}

// ---------------- 月榜 / 事件脉络 ----------------
function collectMonthMaterial(histDir, yearMonth) {
  const lines = [];
  const evidenceMap = new Map();
  const dates = readdirSync(histDir)
    .filter((n) => /^\d{4}-\d{2}-\d{2}$/.test(n) && n.startsWith(yearMonth))
    .sort();
  for (const ds of dates) {
    const p = join(histDir, ds, "daily.json");
    if (!existsSync(p)) continue;
    try {
      const j = JSON.parse(readFileSync(p, "utf8"));
      for (const it of (j.items || []).slice(0, 6)) {
        if(lines.length===150) return {lines,evidenceMap};
        lines.push(archiveLine(ds,it,evidenceMap));
      }
    } catch { /* skip */ }
  }
  return { lines, evidenceMap };
}

async function generateMonthly(yearMonth) {
  if (!generator.enabled) { warn("本轮未启用模型，跳过月榜生成"); return null; }
  const histDir = join(__dirname, "site", "history");

  const { lines, evidenceMap } = collectMonthMaterial(histDir, yearMonth);
  if (lines.length < 5) { warn("月榜材料不足(本月归档尚少), 跳过"); return null; }
  const dataText = lines.slice(0, 150).join("\n");
  const monthly = await aiJson(
    "你是资深信息分析师,生成「每月信息总榜」。基于提供的本月每日总榜话题(每条带日期),总结本月真正重要的事件。数量不固定(通常 5-10 个)。每件给出 importance 评分(0-100),说明发生了什么、为什么重要、意味着什么、接下来关注什么。硬性要求:①sources 字段只能填与该事件直接相关的「依据编号」(如 R3)，不填媒体名，缺少依据时填空数组;②只依据给定材料,不足时写「现有材料不足,需核验原文」;③客观中立;④输出严格 JSON。",
    `本月每日总榜材料:\n${dataText}\n\n请输出 JSON(不要 markdown 代码块),格式:{"summary":"本月总结 2-3 句","items":[{"topic":"事件","importance":85,"category":"领域(科技/AI、财经/市场、国际/时政、社会/民生、健康/科学、军事/安全、文娱/体育、其他)","overview":"发生了什么 1-2 句","why":"为什么重要 1 句","implication":"意味着什么/影响 1-2 句","next":"接下来关注什么 1 句","sources":["R3","R7"],"tags":["标签"]}]}。items 按 importance 降序, 5-10 个; sources 每项 1-4 个来源名。`,
    4000
  );
  if (!monthly || !Array.isArray(monthly.items) || !monthly.items.length) throw new Error("月榜返回格式无效");
  monthly.items = monthly.items
    .map((it) => {
      const srcs = resolveCitations(it.sources, evidenceMap, 4);
      const score = Math.max(0, Math.min(100, parseInt(it.importance, 10) || 0));
      return {
        topic: String(it.topic || "").slice(0, 80),
        importance: score,
        category: normalizeCategory(it.category || it.tags?.join(" ") || ""),
        overview: String(it.overview || "").slice(0, 300),
        why: String(it.why || "").slice(0, 200),
        implication: String(it.implication || "").slice(0, 300),
        next: String(it.next || "").slice(0, 200),
        sources: srcs,
        insufficient: srcs.length === 0,
        tags: Array.isArray(it.tags) ? it.tags.slice(0, 3).map(String) : [],
      };
    })
    .filter((it) => it.topic && it.importance >= 50)
    .sort((a, b) => b.importance - a.importance)
    .slice(0, 10)
    .map((it, i) => ({ ...it, rank: i + 1, tier: i < 3 ? "S" : i < 5 ? "A" : "B" }));
  if (!monthly.items.length) throw new Error("月榜无有效条目");
  monthly.summary = String(monthly.summary || "").slice(0, 500);
  return monthly;
}

async function generateThreads(yearMonth) {
  if (!generator.enabled) { warn("本轮未启用模型，跳过事件脉络生成"); return null; }
  const histDir = join(__dirname, "site", "history");

  const { lines, evidenceMap } = collectMonthMaterial(histDir, yearMonth);
  if (lines.length < 5) { warn("脉络材料不足(本月归档尚少), 跳过"); return null; }
  const dataText = lines.slice(0, 150).join("\n");
  const t = await aiJson(
    "你是资深信息分析师,生成「事件脉络」:从提供的本月每日总榜话题中,识别 4-8 条跨越时间的事件线索(同一事件或主题的持续发展,如某轮政策、某场风波、某场冲突)。每条线索给出:title(线索名)、category、importance(0-100)、development(该线索的发展脉络总结 2-3 句)、events(该线索涉及的关键节点,按时间升序,每节点含日期与该日期的话题,最多 6 个;日期必须写成 12-04 这样的格式)、sources(编号,仅选与该事件直接相关的依据编号如 R3)。硬性要求:只依据给定材料,严禁编造,不要把无关事件硬合并;输出严格 JSON。",
    `本月每日总榜材料:\n${dataText}\n\n请输出 JSON(不要 markdown 代码块),格式:{"summary":"脉络总览 2 句","threads":[{"title":"线索名","category":"领域(科技/AI、财经/市场、国际/时政、社会/民生、健康/科学、军事/安全、文娱/体育、其他)","importance":85,"development":"发展脉络总结 2-3 句","events":[{"date":"12-04","topic":"当时的话题"}],"sources":["R3"]}]}。threads 按 importance 降序, 4-8 条; events 的 date 必须是 12-04 这样的两位月-两位日格式。`,
    3500
  );
  if (!t || !Array.isArray(t.threads) || !t.threads.length) throw new Error("事件脉络返回格式无效");
  t.threads = t.threads
    .map((th) => {
      const srcs = resolveCitations(th.sources, evidenceMap, 4);
      return {
        title: String(th.title || "").slice(0, 80),
        category: normalizeCategory(th.category || ""),
        importance: Math.max(0, Math.min(100, parseInt(th.importance, 10) || 0)),
        development: String(th.development || "").slice(0, 300),
        events: (Array.isArray(th.events) ? th.events : [])
          .map((ev) => {
            let date = String(ev.date || "").trim();
            let topic = String(ev.topic || ev.title || "").slice(0, 120);
            if (/^\d{1,2}-\d{1,2}$/.test(date)) date = `${yearMonth.slice(0, 4)}-${date}`;
            const m = date.match(/^(\d{1,2})月(\d{1,2})/);
            if (m) date = `${yearMonth.slice(0, 4)}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`;
            return { date: date.slice(0, 10), topic };
          })
          .filter((ev) => ev.topic && ev.date)
          .sort((a, b) => a.date.localeCompare(b.date))
          .slice(0, 6),
        sources: srcs,
        insufficient: srcs.length === 0,
      };
    })
    .filter((th) => th.title && th.events.length)
    .sort((a, b) => b.importance - a.importance)
    .slice(0, 8);
  if (!t.threads.length) throw new Error("事件脉络无有效线索");
  t.summary = String(t.summary || "").slice(0, 300);
  return t;
}
async function generateDaily(newsCategories, hotPlatforms) {
  if (!generator.enabled) { warn("本轮未启用模型，跳过每日总榜生成"); return null; }
  const { index, dataText } = buildDataIndex(newsCategories, hotPlatforms);
  const daily = await aiJson(
    "你是资深信息分析师,生成「全天新闻总榜」。基于今天全天收集的热搜与新闻,列出今天真正重要的新闻事件。数量不固定:只挑真正重要的(通常 3-10 个,大事多就多列,大事少就少列,没有大事可只列 1-2 个)。每件给出 importance 重要性评分(0-100 整数,综合考虑影响面、深远程度、关注度),并说明:发生了什么、为什么重要、意味着什么、接下来关注什么。硬性要求:①每件必须给依据(sources 字段),只能引用数据中真实出现的编号(H1、N12 等),严禁编造标题或链接，只选直接相关的条目，热搜词与讨论不能作为独立事实确认;②只依据给定数据,无材料支持时明确写「现有材料不足,需核验原文」;③客观中立不站队;④输出严格 JSON。",
    `今天的数据(每条都有编号,引用依据时用编号):\n${dataText}\n\n请输出 JSON(不要 markdown 代码块),格式:{"summary":"全天总结 2-3 句","items":[{"topic":"事件","importance":85,"category":"领域(科技/AI、财经/市场、国际/时政、社会/民生、健康/科学、军事/安全、文娱/体育、其他)","overview":"发生了什么 1-2 句","why":"为什么重要 1 句","implication":"意味着什么/影响 1-2 句","next":"接下来关注什么 1 句","sources":["H3","N12"],"tags":["标签"]}]}。items 按 importance 从高到低排序, 数量灵活(3-10 个)。`,
    4000
  );
  if (!daily || !Array.isArray(daily.items) || !daily.items.length) throw new Error("每日总榜返回格式无效");
  const idxMap = new Map(index.map((x) => [x.id, x]));
  daily.items = daily.items
    .map((it) => {
      const srcs = resolveCitations(it.sources, idxMap);
      const score = Math.max(0, Math.min(100, parseInt(it.importance, 10) || 0));
      return {
        topic: String(it.topic || "").slice(0, 80),
        importance: score,
        category: normalizeCategory(it.category || it.tags?.join(" ") || ""),
        overview: String(it.overview || "").slice(0, 300),
        why: String(it.why || "").slice(0, 200),
        implication: String(it.implication || "").slice(0, 300),
        next: String(it.next || "").slice(0, 200),
        sources: srcs,
        insufficient: srcs.length === 0,
        tags: Array.isArray(it.tags) ? it.tags.slice(0, 3).map(String) : [],
      };
    })
    .filter((it) => it.topic && it.importance >= 50)
    .sort((a, b) => b.importance - a.importance)
    .slice(0, 10)
    .map((it, i) => ({ ...it, rank: i + 1, tier: i < 3 ? "S" : i < 5 ? "A" : "B" }));
  if (!daily.items.length) throw new Error("每日总榜无有效条目(全部低于阈值)");
  daily.summary = String(daily.summary || "").slice(0, 500);
  return daily;
}

// ---------------- 排行榜: GitHub 热门 / DSH 插件 ----------------
function stripHtml(s) {
  return String(s)
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ").trim();
}

async function fetchBuffer(url, timeoutMs = 120000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const resp = await fetch(url, { headers: { "User-Agent": "infodiff" }, signal: ctrl.signal });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    return Buffer.from(await resp.arrayBuffer());
  } finally {
    clearTimeout(t);
  }
}

async function fetchGitHubTrending() {
  const html = await fetchText("https://github.com/trending?since=daily", {
    timeoutMs: 30000,
    headers: {
      "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120.0 Safari/537.36",
      "Accept-Language": "en-US,en;q=0.9",
    },
  });
  const blocks = html.match(/<article class="Box-row">[\s\S]*?<\/article>/g) || [];
  const repos = [];
  for (const b of blocks) {
    const link = b.match(/<h2[^>]*>[\s\S]*?<a href="\/([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)"/);
    if (!link) continue;
    const full = link[1];
    const descM = b.match(/<p[^>]*>([\s\S]*?)<\/p>/);
    const desc = descM ? stripHtml(descM[1]).slice(0, 300) : "";
    const langM = b.match(/itemprop="programmingLanguage">([^<]+)</);
    const nums = [...b.matchAll(/href="[^"]*\/(stargazers|forks)"[^>]*>[\s\S]*?<svg[\s\S]*?<\/svg>\s*([\d,]+)/g)];
    const starN = nums.find((m) => m[1] === "stargazers");
    const forkN = nums.find((m) => m[1] === "forks");
    const todayM = b.match(/aria-label="star"[^>]*>[\s\S]*?<\/svg>\s*([\d,]+)\s*stars today/);
    repos.push({
      repo: full,
      url: `https://github.com/${full}`,
      desc,
      lang: langM ? langM[1].trim() : "",
      stars: starN ? parseInt(starN[2].replace(/,/g, ""), 10) : 0,
      forks: forkN ? parseInt(forkN[2].replace(/,/g, ""), 10) : 0,
      starsToday: todayM ? parseInt(todayM[1].replace(/,/g, ""), 10) : 0,
    });
  }
  if (repos.length < 5) {
    // 兜底: GitHub 搜索 API(近 7 天新建仓库按星排序)
    const since = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
    const j = JSON.parse(await fetchText(
      `https://api.github.com/search/repositories?q=created:%3E${since}&sort=stars&order=desc&per_page=25`,
      { timeoutMs: 30000, headers: { "User-Agent": "infodiff", Accept: "application/vnd.github+json" } }
    ));
    return (j.items || []).slice(0, 25).map((it) => ({
      repo: it.full_name,
      url: it.html_url,
      desc: (it.description || "").slice(0, 300),
      lang: it.language || "",
      stars: it.stargazers_count || 0,
      forks: it.forks_count || 0,
      starsToday: 0,
    }));
  }
  return repos.slice(0, 25);
}

async function aiAnnotate(system, user) {
  if (!generator.enabled) return null;
  try {
    return await aiJson(system, user, 3000);
  } catch {
    return null;
  }
}

async function annotateGitHub(repos) {
  const top = repos.slice(0, 15);
  if (!top.length) return repos;
  const out = await aiAnnotate(
    "你是技术博主,给 GitHub 热门项目写简短中文介绍。每个项目两句话:①「what」用人话(面向普通用户,不用术语)说清它是干什么的、能做什么用;②「note」注意事项(许可/成熟度/用途限制/上手门槛,只依据给定描述判断,不确定就写「需查看项目说明」)。不要编造。输出严格 JSON。",
    `项目列表:\n${top.map((r, i) => `[${i + 1}] ${r.repo} (${r.lang || "?"}, ${r.stars}★): ${r.desc || "无描述"}`).join("\n")}\n\n输出:{"items":[{"repo":"owner/repo","what":"...","note":"..."}]}`
  );
  const map = new Map(((out && out.items) || []).map((x) => [String(x.repo).trim(), x]));
  return repos.map((r) => {
    const a = map.get(r.repo);
    return { ...r, what: a ? String(a.what || "").slice(0, 200) : "", note: a ? String(a.note || "").slice(0, 200) : "" };
  });
}

// 极简 tar 解包(仅 ustar 文件, 支持 gzip)
function extractTarGz(buf, wantPrefix) {
  const raw = gunzipSync(buf);
  const out = new Map();
  let off = 0;
  while (off + 512 <= raw.length) {
    if (raw.slice(off, off + 257).every((b) => b === 0)) break;
    const name = raw.slice(off, off + 100).toString("utf8").replace(/\0.*$/, "");
    const sizeStr = raw.slice(off + 124, off + 136).toString("utf8").replace(/\0.*$/, "").trim();
    const size = parseInt(sizeStr, 8) || 0;
    const dataStart = off + 512;
    if (name && size > 0 && name.startsWith(wantPrefix)) {
      out.set(name, raw.slice(dataStart, dataStart + size));
    }
    off = dataStart + Math.ceil(size / 512) * 512;
  }
  return out;
}

async function fetchDshPlugins(prev) {
  const meta = JSON.parse(await fetchText("https://registry.npmjs.org/dsh-plugin-shop-catalog", { timeoutMs: 30000, headers: { "User-Agent": "infodiff" } }));
  const latest = meta["dist-tags"].latest;
  if (prev && prev.catalogVersion === latest && !prev.stale) {
    log("DSH 插件目录未变, 沿用上次榜单");
    return prev;
  }
  const tarball = meta.versions[latest].dist.tarball;
  log("下载 DSH 插件目录…");
  const tgz = await fetchBuffer(tarball, 180000);
  const files = extractTarGz(tgz, "package/v1/");
  const idx = JSON.parse(files.get("package/v1/index.json").toString("utf8"));
  const plugins = JSON.parse(files.get(`package/v1/${idx.plugins.url}`).toString("utf8"));
  const stars = JSON.parse(files.get(`package/v1/${idx.stars.url}`).toString("utf8"));
  const slugOf = (p) => p.repo || String(p.repository || "").replace(/^git\+/, "").replace(/^https:\/\/github\.com\//, "").replace(/\.git$/, "").replace(/\/$/, "");
  const rows = [];
  for (const p of plugins.plugins || []) {
    const slug = slugOf(p);
    const st = (stars.stars && stars.stars[slug]) || 0;
    const summary = (p.catalog && p.catalog.summary && (p.catalog.summary.zh || p.catalog.summary.en)) || "";
    const category = (p.catalog && p.catalog.category) || "other";
    rows.push({
      name: p.name,
      version: p.version,
      category,
      summary: String(summary).slice(0, 300),
      stars: st,
      downloads: null,
      license: p.license || "",
      added: p.added || "",
      publishedAt: p.publishedAt || "",
      engines: p.engines || "",
      tier: p.tier || "community",
      source: p.source || "npm",
      repo: slug,
      url: slug ? `https://github.com/${slug}` : "",
    });
  }
  // 下载量: 只查 top 40(按社区星排序)
  rows.sort((a, b) => b.stars - a.stars);
  const topN = rows.slice(0, 40);
  await Promise.all(topN.map(async (r) => {
    try {
      const j = JSON.parse(await fetchText(`https://api.npmjs.org/downloads/point/last-month/${encodeURIComponent(r.name)}`, { timeoutMs: 20000, headers: { "User-Agent": "infodiff" } }));
      r.downloads = j.downloads || 0;
    } catch { r.downloads = 0; }
  }));
  // 热度分: 社区星 60% + 月下载 40%(对数归一); 均速按发布时长折算
  const maxStar = Math.max(...rows.map((r) => r.stars), 1);
  const maxDl = Math.max(...rows.map((r) => r.downloads || 0), 1);
  const now = Date.now();
  for (const r of rows) {
    const s = Math.log10(1 + r.stars) / Math.log10(1 + maxStar);
    const d = Math.log10(1 + (r.downloads || 0)) / Math.log10(1 + maxDl);
    r.score = Math.round((s * 0.6 + d * 0.4) * 100);
    const ageDays = Math.max(1, (now - new Date(r.added || r.publishedAt || now).getTime()) / 86400000);
    r.velocity = +(r.score / Math.sqrt(ageDays / 30)).toFixed(1);
  }
  rows.sort((a, b) => b.score - a.score);
  const list = rows.slice(0, 60).map((r, i) => ({ ...r, rank: i + 1, tier: i < 10 ? "T1" : i < 25 ? "T2" : "T3" }));
  // AI 人话注释 top 15
  const ann = await aiAnnotate(
    "你是 DeepSeek Harness(DSH)插件达人。给插件写简短中文介绍:①「what」用人话说清这插件装好后能干什么(面向普通用户);②「note」注意事项(兼容性/许可证/用途限制,依据给定信息,不确定写「以插件页说明为准」)。不要编造。输出严格 JSON。",
    `插件列表:\n${list.slice(0, 15).map((r, i) => `[${i + 1}] ${r.name} v${r.version} (${r.category}, ${r.license || "?"}, 引擎:${r.engines || "?"}): ${r.summary || "无简介"}`).join("\n")}\n\n输出:{"items":[{"name":"插件名","what":"...","note":"..."}]}`
  );
  const map = new Map(((ann && ann.items) || []).map((x) => [String(x.name).trim(), x]));
  for (const r of list) {
    const a = map.get(r.name);
    r.what = a ? String(a.what || "").slice(0, 200) : "";
    r.note = a ? String(a.note || "").slice(0, 200) : "";
  }
  return {
    catalogVersion: latest,
    updatedAt: new Date().toISOString(),
    stale: false,
    total: (plugins.plugins || []).length,
    items: list,
  };
}

// ---------------- AI 模型榜 ----------------
const labKeys = ['arenaText','arenaWebdev','valsIndex','valsFinance','valsLegal','valsScience','sweVerified','sweBash'];
const mediaKeys = ['imageGen','imageEdit','multiImageEdit','textToVideo','imageToVideo','videoEdit','tts','musicGen'];
const benchExtraKeys = ['arcPrize','usage'];
const missingBoard = b => !b?.items?.length || b.stale;

// ---------------- AI 榜标注: 实现架构 + 全球格局(DeepSeek 补回) ----------------
async function annotateAiRank(out) {
  if (!out || !out.text?.items?.length) return out;
  try {
    const tagPool = [
      ...(out.text.items || []).slice(0, 20).map((r) => ({ name: r.name, company: r.company, board: "网页生成偏好" })),
      ...(out.image?.items || []).slice(0, 10).map((r) => ({ name: r.name, company: r.company, board: "图像" })),
    ];
    const seen = new Set();
    const uniq = tagPool.filter((x) => x.name && !seen.has(x.name) && seen.add(x.name));
    if (uniq.length) {
      const ann = await aiAnnotate(
        "你是 AI 模型专家。对给定的每个模型输出「arch」实现架构标签(从「自回归Transformer(MoE),自回归Transformer(稠密),扩散模型(DiT),原生多模态自回归,流匹配音频,其他」选 1 个);不确定就写「未知」。只依据你的知识,不要编造。输出严格 JSON。",
        "模型列表:\n" + uniq.map((m, i) => "[" + (i + 1) + "] " + m.name + " (厂商 " + (m.company || "?") + ", 榜单: " + m.board + ")").join("\n") + "\n\n输出:{\"items\":[{\"name\":\"模型名\",\"arch\":\"...\"}]}"
      );
      const lookup=exactModel(uniq);
      const annotations=new Map();
      for(const result of Array.isArray(ann?.items)?ann.items:[]){
        const model=lookup(result?.name);
        if(model)annotations.set(model.name,result);
      }
      const apply = (row, board) => {
        const t=annotations.get(row.name);
        let arch = t ? String(t.arch || "").slice(0, 40) : "";
        if (!arch || arch === "未知") arch = board === "图像" ? "扩散/原生多模态(推断)" : "自回归Transformer(推断)";
        return { ...row, arch };
      };
      if (out.text) out.text.items = out.text.items.map((r) => apply(r, "文本"));
      if (out.image) out.image.items = out.image.items.map((r) => apply(r, "图像"));
      if (out.intelligence) out.intelligence.items = out.intelligence.items.map((r) => apply(r, "文本"));
    }
  } catch (e) {
    warn("AI 榜架构标注失败: " + safeError(e));
  }
  try {
    const tList = (out.text.items || []).slice(0, 30).map((r) => r.name + "(Elo " + r.elo + ", " + (r.open===true?"开放权重":r.open===false?"闭源":"开放性未知") + ", " + r.company + "/" + r.country + ")");
    const iList = (out.intelligence?.items || []).slice(0, 20).map((r) => r.name + "(指数 " + r.intelligence + ", " + (r.open===true?"开放权重":r.open===false?"闭源":"开放性未知") + ", " + r.company + "/" + r.country + ")");
    if (tList.length) {
      const ann = await aiAnnotate(
        "你是 AI 行业观察员。基于给定的真实榜单数据(只允许使用其中出现的模型,严禁编造),输出「全球大模型格局榜」:按本期给出的成绩分为 T0、T1、T2、T3 四档，每档 1 至 6 项。禁止按厂商或地区预分档，同一型号只能出现一次。网页生成偏好 Elo 只反映网页任务，不能代表通用文本能力。禁止外推市场份额或行业垄断。每个模型给: name(必须与给定名称完全一致)、company、country、open(true/false)、score(综合分 0-100,参考 Elo 与指数换算)、note(一句话点评)。最后 summary 写 3-4 句中文格局总结。输出严格 JSON。",
        "榜单数据:\n网页生成偏好榜: " + tList.join("; ") + "\n能力指数: " + iList.join("; ") + "\n\n输出:{\"summary\":\"...\",\"tiers\":[{\"tier\":\"T0\",\"name\":\"本期领先\",\"models\":[{\"name\":\"...\",\"company\":\"...\",\"country\":\"...\",\"open\":true,\"score\":95,\"note\":\"...\"}]}]}"
      );
      const lookup=exactModel([...out.text.items.slice(0,30),...(out.intelligence?.items||[]).slice(0,20)]);
      const used=new Set();
      const tiers = (Array.isArray(ann?.tiers)?ann.tiers:[])
        .filter(t=>/^T[0-3]$/.test(t?.tier))
        .map((t) => ({
          tier: String(t.tier || "").slice(0, 4),
          name: String(t.name || "").slice(0, 20),
          models: (Array.isArray(t.models) ? t.models : [])
            .map((m) => {
              const live=lookup(m?.name);
              if(!live||used.has(live.name)||!Number.isFinite(m.score)||m.score<0||m.score>100)return null;
              used.add(live.name);
              return {
                name: live.name,
                company: String(live.company || "").slice(0, 30),
                country: String(live.country || "").slice(0, 20),
                flag: live.flag || "",
                open: typeof live.open==="boolean"?live.open:null,
                score: Math.round(m.score),
                note: String(m.note || "").slice(0, 120),
              };
            })
            .filter(Boolean)
            .slice(0, 8),
        }))
        .filter((t) => t.models.length);
      if (tiers.length) {
        const sm = String(ann?.summary || "").slice(0, 500);
        out.landscape = { tiers, summary: sm };
        out.summary = sm;
      }
    }
  } catch (e) {
    warn("AI 榜全球格局生成失败: " + safeError(e));
  }
  return out;
}

async function fetchAiRank(oldAi, retry = false) {
  const previous = oldAi?.boards || {};
  async function supplement(keys, load) {
    const saved = Object.fromEntries(keys.filter(k=>previous[k]?.items?.length).map(k=>[k,previous[k]]));
    if (retry && keys.every(k=>!missingBoard(saved[k]))) return saved;
    try {
      const next = await load(fetchText,previous,warn);
      for (const board of Object.values(next)) {
        if (board.stale) continue;
        for (const row of board.items) {
          if (!row.company || row.country) continue;
          const meta = vendorMeta(row.company);
          if (meta.country !== "未知") Object.assign(row,meta);
        }
      }
      return next;
    } catch {
      warn("专题暂不可用，沿用上次有效数据");
      return Object.fromEntries(Object.entries(saved).map(([k,b])=>[k,{...b,stale:true}]));
    }
  }
  const extra = Promise.all([supplement(labKeys,labBoards),supplement(mediaKeys,mediaBoards),supplement(benchExtraKeys,benchBoards),
    supplement(referenceKeys,(read,previous,warn)=>referenceBoards(read,previous,warn,retry))]);
  const out = await fetchModelRank({
    readJSON:fetchJSON, readText:fetchText, previous:oldAi, recover:priorLiveBench, retry,
    // 只保留模块提供的榜单名与回退状态，省略后缀中的第三方错误。
    warn: message => warn(message.split("，", 1)[0]),
  });
  Object.assign(out.boards, ...await extra);
  // 仅补抓独立分榜时沿用同一批次的解读，不重复消耗每日 AI 额度。
  if (retry && oldAi?.text===out.text && oldAi?.intelligence===out.intelligence &&
      oldAi.landscape?.tiers?.length && oldAi.text?.items?.some(r=>r.arch)) {
    out.landscape=oldAi.landscape;
    out.summary=oldAi.summary||'';
  } else await annotateAiRank(out);
  return out;
}

// ---------------- 主流程 ----------------
async function main() {
  mkdirSync(DATA_DIR, { recursive: true });
  const t0 = Date.now();
  log("开始抓取…");

  log("== 新闻 ==");
  const oldNews = readJson("news.json");
  const journals=new Map(),journalRead=journalReader(readChannel);
  const [news,topics]=await Promise.all([fetchNews(journals,journalRead),fetchTopics(journalRead,warn)]);
  const categories = mergeNews(news, oldNews);
  await fillJournals(journals,journalRead,warn);
  const papers=makePapers(journals,topics,readJson("papers.json"));
  log("期刊题录 "+papers.items.length+" 条，未更新入口 "+papers.status.filter(s=>s.stale).length+" 个");
  const newsCount = categories.reduce(
    (n, c) => n + c.subs.reduce((m, s) => m + s.items.length, 0), 0);

  log("== 热搜 ==");
  tophubFailures = 0;
  let platforms = [];
  for (const p of HOT_PLATFORMS) {
    platforms.push(await fetchHotPlatform(p));
    await sleep(OPTIONS.requestDelayMs);
  }
  for(const p of platforms) {
    if(p.alternate) log("热搜备用 "+p.name+" "+p.items.length+" 条");
  }
  const oldHot = readJson("hot.json");
  platforms = mergeHot(platforms, oldHot);

  log("== 天气 ==");
  const weather = mergeWeather(await fetchWeather());

  log("== 翻译 ==");
  const { titles, summaries } = await applyTranslation(
    { categories, platforms },
    { categories: oldNews?.categories, platforms: oldHot?.platforms },
    translateMany, priorTranslations
  );
  log(`标题翻译成功 ${titles.done}/${titles.total} 条，其中复用 ${titles.reused} 条`);
  log(`摘要翻译成功 ${summaries.done}/${summaries.total} 条，其中复用 ${summaries.reused} 条`);
  await polishTitles(categories, platforms);
  addIds(categories, platforms);

  log("== AI 解读 ==");
  const bjNow = new Date();
  const today = beijingDate(bjNow);
  const updatedAt = bjNow.toISOString();
  const meta = {
    updatedAt,
    newsCount,
    hotPlatforms: platforms.filter((p) => p.items.length).length,
    translation: {
      untranslated: (titles.total - titles.done) + (summaries.total - summaries.done),
    },
    generatedBy: "fetch.mjs",
    ai: generator.stats,
  };

  const snapshots = {
    "news.json": {updatedAt, categories, perSubMax:OPTIONS.perSubMax}, "hot.json": {updatedAt, platforms},
    "weather.json": weather, "meta.json": meta,
  };
  await updateBrief("digest.json",today,categories,platforms);

  log("== 每日总榜 ==");
  const bjHour = parseInt(bjNow.toLocaleString("en-GB", { timeZone: "Asia/Shanghai", hour: "2-digit", hour12: false }), 10);
  // 榜单归属日期: 凌晨 0-1 点的运行归属前一天(覆盖定时任务延迟)
  const boardDate = boardDateAt(bjNow);
  const inNightly = process.env.FORCE_NIGHTLY === "true" || bjHour >= 21 || bjHour <= 1;

  // 每次运行都回填缺失日期(自愈, 不依赖夜间窗口)
  backfillHistory(boardDate);

  // 补生成指定日期的总榜(手动/一次性)
  const retro = process.env.RETRO_DAILY || "";
  if (retro && /^\d{4}-\d{2}-\d{2}$/.test(retro)) {
    try {
      const histDir = join(__dirname, "site", "history");
      const news = gitFileAt(retro, "news.json");
      const hot = gitFileAt(retro, "hot.json");
      if (!news || !hot) throw new Error("git 历史中找不到该日数据");
      const dl = await generateDaily(news.categories || [], hot.platforms || []);
      if (dl) {
        dl.date = retro;
        dl.updatedAt = new Date().toISOString();
        dl.stale = false;
        mkdirSync(join(histDir, retro), { recursive: true });
        writeFileSync(join(histDir, retro, "daily.json"), JSON.stringify(dl, null, 2));
        rebuildHistoryIndex(histDir);
        log(`补生成 ${retro} 总榜完成 (${dl.items.length} 个事件)`);
      }
    } catch (e) {
      warn(`补生成 ${retro} 总榜失败: ${safeError(e)}`);
    }
  }

  // 自愈: 补生成最近缺失日期的总榜(每次运行都检查)，并把较新的历史日榜同步回 site/data/daily.json
  if (generator.enabled) await selfHealDailies(boardDate);
  syncLatestDaily(boardDate);

  if (inNightly) {
    const late = today !== boardDate;
    const oldDaily = readJson("daily.json");
    if (!late || !belongsTo(boardDate, "daily.json", oldDaily)) {
      // 本地定时任务延迟跨日时仍可用尚未覆盖的昨日采集文件，不将今日内容标为昨日。
      const previous = (file, record) => belongsTo(boardDate,file,record) ? record : gitFileAt(boardDate,file);
      const sourceNews = late ? previous("news.json",oldNews)?.categories : categories;
      const sourceHot = late ? previous("hot.json",oldHot)?.platforms : platforms;
      if (sourceNews && sourceHot) {
        await updateBrief("daily.json",boardDate,sourceNews,sourceHot);
      } else {
        warn("补跑时缺少对应日期的新闻或热搜");
      }
    }

    // 归档今天(回填已在每次运行时执行), 再生成周榜(让周榜看到完整一周材料)
    archiveHistory(boardDate, snapshots);

    // 周榜: 每晚随日榜滚动更新(覆盖近 7 天)
    const oldWeekly = readJson("weekly.json");
    if (oldWeekly && oldWeekly.weekEnd === boardDate && !oldWeekly.stale) {
      log("周榜今日已生成, 跳过");
    } else {
      try {
        const wk = await generateWeekly(boardDate);
        if (wk) {
          wk.weekEnd = boardDate;
          wk.updatedAt = new Date().toISOString();
          wk.stale = false;
          writeFileSync(join(DATA_DIR, "weekly.json"), JSON.stringify(wk, null, 2));
          log(`周榜已生成 (${wk.items.length} 个事件)`);
        } else if (oldWeekly && oldWeekly.items?.length) {
          oldWeekly.stale = true;
          writeFileSync(join(DATA_DIR, "weekly.json"), JSON.stringify(oldWeekly, null, 2));
          warn("周榜未生成, 保留旧版并标注");
        }
      } catch (e) {
        warn(`周榜生成失败: ${safeError(e)}`);
        if (oldWeekly && oldWeekly.items?.length) {
          oldWeekly.stale = true;
          writeFileSync(join(DATA_DIR, "weekly.json"), JSON.stringify(oldWeekly, null, 2));
        }
      }
    }

    // 月榜(当月滚动, 每天夜间更新一次)
    const yearMonth = boardDate.slice(0, 7);
    const oldMonthly = readJson("monthly.json");
    if (oldMonthly && oldMonthly.month === yearMonth && oldMonthly.updatedDay === boardDate && !oldMonthly.stale) {
      log("月榜今日已生成, 跳过");
    } else {
      try {
        const mo = await generateMonthly(yearMonth);
        if (mo) {
          mo.month = yearMonth;
          mo.updatedDay = boardDate;
          mo.updatedAt = new Date().toISOString();
          mo.stale = false;
          writeFileSync(join(DATA_DIR, "monthly.json"), JSON.stringify(mo, null, 2));
          log(`月榜已生成 (${mo.items.length} 个事件)`);
        } else if (oldMonthly && oldMonthly.items?.length) {
          oldMonthly.stale = true;
          writeFileSync(join(DATA_DIR, "monthly.json"), JSON.stringify(oldMonthly, null, 2));
          warn("月榜未生成, 保留旧版并标注");
        }
      } catch (e) {
        warn(`月榜生成失败: ${safeError(e)}`);
        if (oldMonthly && oldMonthly.items?.length) {
          oldMonthly.stale = true;
          writeFileSync(join(DATA_DIR, "monthly.json"), JSON.stringify(oldMonthly, null, 2));
        }
      }
    }

    // 事件脉络(当月滚动, 每天夜间更新一次)
    const oldThreads = readJson("threads.json");
    if (oldThreads && oldThreads.month === yearMonth && oldThreads.updatedDay === boardDate && !oldThreads.stale) {
      log("事件脉络今日已生成, 跳过");
    } else {
      try {
        const th = await generateThreads(yearMonth);
        if (th) {
          th.month = yearMonth;
          th.updatedDay = boardDate;
          th.updatedAt = new Date().toISOString();
          th.stale = false;
          writeFileSync(join(DATA_DIR, "threads.json"), JSON.stringify(th, null, 2));
          log(`事件脉络已生成 (${th.threads.length} 条线索)`);
        } else if (oldThreads && oldThreads.threads?.length) {
          oldThreads.stale = true;
          writeFileSync(join(DATA_DIR, "threads.json"), JSON.stringify(oldThreads, null, 2));
          warn("事件脉络未生成, 保留旧版并标注");
        }
      } catch (e) {
        warn(`事件脉络生成失败: ${safeError(e)}`);
        if (oldThreads && oldThreads.threads?.length) {
          oldThreads.stale = true;
          writeFileSync(join(DATA_DIR, "threads.json"), JSON.stringify(oldThreads, null, 2));
        }
      }
    }
  } else {
    log(`当前北京时间 ${bjHour} 点, 不在夜间流程窗口(21:00-次日01:59; FORCE_NIGHTLY=true 可强制)`);
  }
  // 定时任务漏掉夜间档时, 首页日榜也要跟上最新的历史日榜, 不能停在旧日期(且不能谎报 stale:false)。
  try {
    const histDirSync = join(__dirname, "site", "history");
    let latestDaily = null;
    for (const d of readdirSync(histDirSync).filter(n => /^\d{4}-\d{2}-\d{2}$/.test(n)).sort().reverse()) {
      if (d > boardDate) continue;
      const p = join(histDirSync, d, "daily.json");
      if (!existsSync(p)) continue;
      try {
        const dl = JSON.parse(readFileSync(p, "utf8"));
        if (dl && dl.date === d && Array.isArray(dl.items) && dl.items.length) { latestDaily = dl; break; }
      } catch { /* 忽略损坏的历史日榜 */ }
    }
    if (latestDaily) {
      const curDaily = readJson("daily.json");
      if (!curDaily || String(curDaily.date || "") < latestDaily.date) {
        writeFileSync(join(DATA_DIR, "daily.json"), JSON.stringify({ ...latestDaily, stale: false }, null, 2));
        log(`首页日榜同步为 ${latestDaily.date}`);
      }
    }
  } catch (e) {
    warn("首页日榜同步失败: " + safeError(e));
  }


  log("== 排行榜: GitHub 热门 / DSH 插件 / AI 模型 ==");
  const oldGh = readJson("github.json");
  if (oldGh && oldGh.date === today && !oldGh.stale) {
    log("GitHub 热门今日已抓取, 跳过");
  } else {
    try {
      const repos = await fetchGitHubTrending();
      const annotated = await annotateGitHub(repos);
      writeFileSync(join(DATA_DIR, "github.json"), JSON.stringify({ date: today, updatedAt: new Date().toISOString(), stale: false, items: annotated.slice(0, 20) }, null, 2));
      log(`GitHub 热门已更新 (${repos.length} 个仓库)`);
    } catch (e) {
      warn(`GitHub 热门抓取失败: ${safeError(e)}`);
      if (oldGh && oldGh.items?.length) {
        oldGh.stale = true;
        writeFileSync(join(DATA_DIR, "github.json"), JSON.stringify(oldGh, null, 2));
      }
    }
  }
  try {
    const oldPlug = readJson("dshplugins.json");
    const plug = await fetchDshPlugins(oldPlug);
    if (plug && (!oldPlug || JSON.stringify(plug.items) !== JSON.stringify(oldPlug.items))) {
      writeFileSync(join(DATA_DIR, "dshplugins.json"), JSON.stringify(plug, null, 2));
      log(`DSH 插件榜已更新 (${plug.items.length} 个入榜, 目录共 ${plug.total})`);
    }
  } catch (e) {
    warn(`DSH 插件榜抓取失败: ${safeError(e)}`);
  }
  const oldAi = readJson("airank.json");
  const sameDay = oldAi?.schemaVersion === AIRANK_VERSION && oldAi.date === today && !oldAi.stale;
  const needsRetry = sameDay && (
    ["text","image","intelligence","benchlm","epoch","livebench"].some(k => !oldAi[k]?.items?.length || oldAi[k].stale)
    || [...labKeys,...mediaKeys,...benchExtraKeys,...referenceKeys,'fresh'].some(k=>missingBoard(oldAi.boards?.[k]))
    || ['arenaChinese','summaryConsistency','freeApi'].some(k=>missingBoard(oldAi.boards?.[k]))
    || Object.values(oldAi.boards || {}).some(board => board.stale)
    || (generator.enabled && (!(oldAi.landscape?.tiers?.length) || !oldAi.text?.items?.some(r => r.arch)))
  );
  if (sameDay && !needsRetry) {
    log("AI 榜今日已抓取, 跳过");
  } else {
    try {
      const ai = await fetchAiRank(oldAi, sameDay);
      if (!hasRankings(ai)) throw new Error("本轮没有可用的模型榜单");
      ai.schemaVersion = AIRANK_VERSION;
      ai.date = today;
      ai.updatedAt = new Date().toISOString();
      ai.stale = false;
      writeFileSync(join(DATA_DIR, "airank.json"), JSON.stringify(ai, null, 2));
      log("AI 榜更新，BenchLM " + (ai.benchlm?.items.length || 0) + " 条，专题 " + Object.keys(ai.boards).length + " 个");
    } catch (e) {
      warn("AI 榜抓取失败: " + safeError(e));
      if (hasRankings(oldAi) || oldAi?.livebench?.items?.length) {
        oldAi.stale = true;
        writeFileSync(join(DATA_DIR, "airank.json"), JSON.stringify(oldAi, null, 2));
      }
    }
  }

  try {
    const history = refreshHistory({previous:oldAi, current:readJson("airank.json"), warn});
    log("AI 模型历史", history.count, "份", history.days, "天，本次新增", history.imported, "份，跳过", history.ignored, "份");
  } catch (e) {
    warn("模型历史更新失败，保留已有分卷: " + safeError(e));
  }

  log("== Steam 游戏 ==");
  // 仅设置账号和密钥不代表同意将游戏名单与时长写入公开站点和 Git 历史。
  const publishLibrary = process.env.PUBLISH_STEAM_LIBRARY === "true";
  const oldSteam = readJson("steam.json");
  let steam;
  try {
    steam = await fetchSteam({
      read: fetchJSON, generate: generator.enabled ? aiJson : null,
      steamId: publishLibrary ? process.env.STEAM_ID?.trim() : "",
      steamKey: publishLibrary ? process.env.STEAM_API_KEY?.trim() : "",
      categories, previous: oldSteam,
    });
    if (steam.note) warn(steam.note);
    log(`Steam 数据已更新 (特价 ${steam.specials.length}, 新品 ${steam.newReleases.length}, 即将推出 ${steam.comingSoon.length}, 简报 ${steam.brief?.items?.length || 0} 条)`);
  } catch (e) {
    warn(`Steam 抓取失败: ${safeError(e)}`);
    // 即使整轮 Steam 失败也不沿用上一轮个人库。
    steam = {...oldSteam, stale:true, myGames:null};
  }
  writeFileSync(join(DATA_DIR, "steam.json"), JSON.stringify(steam, null, 2));

  // 课程增量放在主内容之后。只用剩余额度，失败也计入 meta.ai。
  if (generator.enabled && generator.stats.calls < generator.stats.limit) {
    try { await updateLearn({file:join(DATA_DIR,"learn.json"), generator}); }
    catch (e) { warn("本轮通识补充未完成: " + safeError(e)); }
  }
  if (generator.stats.blocked || generator.stats.failed) {
    warn("本轮模型请求 " + generator.stats.calls + " 次，失败 " + generator.stats.failed + " 次，因限额拦截 " + generator.stats.blocked + " 次");
  }
  writeFileSync(join(DATA_DIR, "meta.json"), JSON.stringify(meta, null, 2));
  writeFileSync(join(DATA_DIR, "news.json"), JSON.stringify(snapshots["news.json"], null, 2));
  writeFileSync(join(DATA_DIR, "papers.json"), JSON.stringify(papers));
  writeFileSync(join(DATA_DIR, "weather.json"), JSON.stringify(weather, null, 2));
  writeFileSync(join(DATA_DIR, "hot.json"), JSON.stringify(snapshots["hot.json"], null, 2));

  // 仅本抓取进程持有服务器凭据。完成前对照真实值，异常时终止后续提交与发布。
  assertPublicSite(join(__dirname, "site"), process.env);

  log(`完成, 耗时 ${((Date.now() - t0) / 1000).toFixed(1)}s: 新闻 ${newsCount} 条, 热搜 ${meta.hotPlatforms} 平台, 天气 ${weather.cities.length} 城`);
}

main().catch((e) => {
  console.error("[fetch:error]", safeError(e));
  process.exit(1);
});
