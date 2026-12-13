// ============================================================
// 每日信息差看板 · 抓取脚本
// 用法: node fetch.mjs
// 产出: site/data/{meta,news,weather,hot}.json
// 零依赖, 仅用 Node 原生 fetch (Node >= 18)
// ============================================================
import { beijingDate, boardDateAt, precedingDay, belongsTo, selectSnapshot } from "./archive.mjs";
import { applyTranslation } from "./translation.mjs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { writeFileSync, readFileSync, existsSync, mkdirSync, readdirSync, statSync, rmSync } from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync, execSync } from "node:child_process";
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

function decodeEntities(s) {
  return String(s)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, n) => String.fromCharCode(parseInt(n, 16)));
}

function stripTags(s) {
  return String(s).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function truncate(s, n = 220) {
  s = String(s || "").trim();
  return s.length > n ? s.slice(0, n) + "…" : s;
}

async function fetchText(url, { timeoutMs = OPTIONS.fetchTimeoutMs, headers = {}, method = "GET", body } = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method, body, signal: ctrl.signal,
      headers: { "User-Agent": UA, Accept: "*/*", ...headers },
      redirect: headers.Authorization ? "error" : "follow",
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(t);
  }
}

async function fetchJSON(url, opts) {
  const txt = await fetchText(url, opts);
  return JSON.parse(txt);
}

// ---------------- RSS 解析 ----------------
function tagText(block, name) {
  const m = block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)<\\/${name}>`, "i"));
  return m ? decodeEntities(m[1]) : "";
}

function atomLink(block) {
  const m = block.match(/<link[^>]*href=["']([^"']+)["'][^>]*\/?>/i);
  return m ? decodeEntities(m[1]) : "";
}

function parseRSS(xml) {
  const out = [];
  const blocks = xml.match(/<(item|entry)([\s>])[\s\S]*?<\/\1>/gi) || [];
  for (const b of blocks) {
    const title = stripTags(tagText(b, "title"));
    if (!title) continue;
    let link = tagText(b, "link").trim() || atomLink(b);
    const desc = stripTags(tagText(b, "description") || tagText(b, "summary") || tagText(b, "content"));
    const dateStr =
      tagText(b, "pubDate") || tagText(b, "published") || tagText(b, "updated") || tagText(b, "dc:date");
    const t = new Date(dateStr);
    out.push({
      title,
      url: link,
      summary: truncate(desc),
      publishedAt: isNaN(t) ? null : t.toISOString(),
    });
  }
  return out;
}

function gnewsUrl(cfg) {
  const hl = cfg.hl || "zh-CN";
  const gl = cfg.gl || "CN";
  const ceid = hl.includes("zh") ? `${gl}:zh-Hans` : `${gl}:en`;
  return `https://news.google.com/rss/search?q=${encodeURIComponent(cfg.gnews)}&hl=${hl}&gl=${gl}&ceid=${ceid}`;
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
        warn(`天气 ${c.name} (${fn.name}) 失败: ${e.message}`);
      }
    }
    if (!city) city = { name: c.name, current: null, daily: [], stale: true };
    cities.push(city);
    await sleep(OPTIONS.requestDelayMs);
  }
  return { cities, updatedAt: new Date().toISOString() };
}

// ---------------- 热搜 ----------------
async function fetchHotPlatform(p) {
  const mk = (items) => ({
    id: p.id, name: p.name, kind: p.kind,
    items: items.filter((it) => it && it.title && it.url),
    stale: false,
  });
  // 聚合源优先 (tophub, 免登录)
  if (p.tophub) {
    try {
      const html = await fetchText(`https://tophub.today/n/${p.tophub}`, {
        headers: { Referer: "https://tophub.today/" },
      });
      const list = parseTopHub(html).slice(0, OPTIONS.perHotMax);
      if (list.length) {
        log(`热搜 ${p.name} ← tophub (+${list.length})`);
        return mk(list);
      }
    } catch (e) {
      warn(`热搜 ${p.name} (tophub) 失败: ${e.message}`);
    }
  }
  try {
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
        const cookie = process.env.ZHIHU_COOKIE || "";
        const headers = { Referer: "https://www.zhihu.com" };
        if (cookie) headers.Cookie = cookie;
        const j = await fetchJSON("https://www.zhihu.com/api/v3/feed/topstory/hot-lists/total?limit=50", { headers });
        const list = (j.data || []).slice(0, OPTIONS.perHotMax);
        return mk(list.map((it, i) => ({
          rank: i + 1, title: it.target?.title || it.target?.title_area?.text || "",
          hot: it.detail_text || "", url: it.target?.url || `https://www.zhihu.com/question/${it.target?.id || ""}`,
        })).filter((x) => x.title));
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
      case "kr36": {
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
        const j = await fetchJSON("https://mainssl.geekpark.net/api/v2");
        const list = (j.homepage_posts || []).slice(0, OPTIONS.perHotMax);
        return mk(list.map((it, i) => ({
          rank: i + 1, title: it.post?.title,
          hot: it.post?.views ? `👀 ${it.post.views}` : "",
          url: `https://www.geekpark.net/news/${it.post?.id}`,
        })));
      }
      case "reddit": {
        const cookie = process.env.REDDIT_COOKIE || "";
        const clientId = process.env.REDDIT_CLIENT_ID || "";
        const clientSecret = process.env.REDDIT_CLIENT_SECRET || "";
        let children = [];
        // 方式一: 用户 session cookie (用户只需导出一次, 最简单)
        if (cookie) {
          try {
            const j = await fetchJSON("https://www.reddit.com/r/technology+worldnews+science/hot.json?limit=15", {
              headers: { "User-Agent": "infodiff/1.0", Cookie: cookie },
            });
            children = j.data?.children || [];
            if (children.length) log("Reddit: 使用 session cookie");
          } catch (e) {
            warn(`Reddit cookie 方式失败: ${e.message}`);
          }
        }
        // 方式二: 官方 OAuth (最稳)
        if (!children.length && clientId && clientSecret) {
          try {
            const tokenRes = await fetchText("https://www.reddit.com/api/v1/access_token", {
              method: "POST",
              headers: {
                "User-Agent": "infodiff/1.0",
                Authorization: "Basic " + Buffer.from(`${clientId}:${clientSecret}`).toString("base64"),
                "Content-Type": "application/x-www-form-urlencoded",
              },
              body: "grant_type=client_credentials",
            });
            const tok = JSON.parse(tokenRes);
            if (tok.access_token) {
              const j = await fetchJSON("https://oauth.reddit.com/r/technology+worldnews+science/hot?limit=15", {
                headers: { "User-Agent": "infodiff/1.0", Authorization: `Bearer ${tok.access_token}` },
              });
              children = j.data?.children || [];
              if (children.length) log("Reddit: 使用 OAuth");
            }
          } catch (e) {
            warn(`Reddit OAuth 方式失败: ${e.message}`);
          }
        }
        if (!children.length) throw new Error("Reddit 无可用凭据或抓取失败");
        const list = children.slice(0, OPTIONS.perHotMax);
        return mk(list.map((c, i) => ({
          rank: i + 1, title: c.data.title, hot: `▲${c.data.ups ?? c.data.score ?? 0}`,
          url: c.data.url_overridden_by_dest || c.data.url || `https://www.reddit.com${c.data.permalink}`,
        })));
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
        const list = parseRSS(xml).slice(0, OPTIONS.perHotMax);
        return mk(list.map((it, i) => ({
          rank: i + 1, title: it.title, hot: "", url: it.url,
        })));
      }
      default:
        throw new Error("unknown platform");
    }
  } catch (e) {
    warn(`热搜 ${p.name} 失败: ${e.message}`);
    return { id: p.id, name: p.name, kind: p.kind, items: [], stale: true, error: e.message };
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

// ---------------- 新闻抓取 ----------------
async function fetchNews() {
  const categories = [];
  for (const cat of CATEGORIES) {
    const subs = [];
    for (const sub of cat.subs) {
      let items = [];
      for (const feed of sub.feeds) {
        try {
          const url = feed.url || gnewsUrl(feed);
          const xml = await fetchText(url);
          const parsed = parseRSS(xml);
          for (const it of parsed) {
            if (it.url && !items.some((x) => x.url === it.url)) {
              items.push({
                title: it.title,
                summary: it.summary,
                source: feed.name,
                url: it.url,
                publishedAt: it.publishedAt,
                lang: feed.url ? guessLang(feed.url, it.title) : "zh",
                machineTranslated: false,
              });
            }
          }
          if (parsed.length) log(`新闻 ${cat.name}/${sub.name} ← ${feed.name} (+${parsed.length})`);
          else warn(`新闻 ${feed.name} 返回 0 条`);
        } catch (e) {
          warn(`新闻 ${feed.name} 失败: ${e.message}`);
        }
        await sleep(OPTIONS.requestDelayMs);
      }
      // 按来源均衡取(每源最多4条), 保证来源多样、不漏来源; 再按时间排序截断
      const bySource = new Map();
      for (const it of items) {
        if (!bySource.has(it.source)) bySource.set(it.source, []);
        bySource.get(it.source).push(it);
      }
      const diverse = [];
      for (const list of bySource.values()) {
        list.sort((a, b) => (b.publishedAt || "").localeCompare(a.publishedAt || ""));
        diverse.push(...list.slice(0, 4));
      }
      diverse.sort((a, b) => (b.publishedAt || "").localeCompare(a.publishedAt || ""));
      items = diverse.slice(0, OPTIONS.perSubMax);
      subs.push({ id: sub.id, name: sub.name, items });
    }
    categories.push({ id: cat.id, name: cat.name, icon: cat.icon, subs });
  }
  return categories;
}

function guessLang(feedUrl, title) {
  // 根据信源域名粗判语言: 国外站点视为 en, 触发翻译
  const intlDomains = /(nature|science|techcrunch|theverge|engadget|venturebeat|hnrss|statnews|fiercepharma|chemistryworld|sciencedaily|sciencenews|polygon|ign|defensenews|understandingwar|bbci|reuters|ftchinese)/i;
  return intlDomains.test(feedUrl) ? "en" : /[\u4e00-\u9fff]/.test(title) ? "zh" : "en";
}

// ---------------- 合并旧数据(容错回退) ----------------
function readJson(name) {
  const p = join(DATA_DIR, name);
  try { return JSON.parse(readFileSync(p, "utf8")); } catch { return null; }
}

// 上一轮译文全部丢失时，只回看再前一次数据提交。没有本地历史时照常翻译。
function priorTranslations() {
  const git = (...args) => execFileSync("git", args, {
    cwd: __dirname, encoding: "utf8", timeout: 5000, maxBuffer: 16 * 1024 * 1024,
    stdio: ["ignore", "pipe", "ignore"], windowsHide: true,
  });
  try {
    const [, sha] = git("log", "-2", "--format=%H", "--", "site/data/news.json", "site/data/hot.json").trim().split(/\s+/);
    if (!sha) return null;
    const { categories } = JSON.parse(git("show", sha + ":site/data/news.json"));
    const { platforms } = JSON.parse(git("show", sha + ":site/data/hot.json"));
    return { categories, platforms };
  } catch { return null; }
}

function mergeNews(fresh, old) {
  if (!old) return fresh;
  const oldSubs = new Map();
  for (const c of old.categories) for (const s of c.subs) oldSubs.set(`${c.id}/${s.id}`, s.items);
  for (const cat of fresh) for (const sub of cat.subs) {
    if (sub.items.length === 0) {
      const carried = oldSubs.get(`${cat.id}/${sub.id}`) || [];
      if (carried.length) {
        sub.items = carried;
        sub.stale = true;
        warn(`新闻 ${cat.name}/${sub.name} 全部失败, 沿用昨日数据`);
      }
    }
  }
  return fresh;
}

function mergeHot(fresh, old) {
  if (!old) return fresh;
  const oldMap = new Map(old.platforms.map((p) => [p.id, p]));
  for (const p of fresh) {
    if (p.items.length === 0 && oldMap.get(p.id)?.items?.length) {
      p.items = oldMap.get(p.id).items;
      p.stale = true;
      warn(`热搜 ${p.name} 失败, 沿用昨日数据`);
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
function aiConfig() {
  const deepseek = "https://api.deepseek.com";
  const base = String(process.env.AI_BASE_URL || deepseek).trim().replace(/\/+$/, "");
  const model = process.env.AI_MODEL || (base === deepseek ? "deepseek-chat" : "");
  // 其他供应商必须使用独立配置，避免把原有 DeepSeek 密钥发送给自定义接口。
  let key = process.env.AI_API_KEY || (base === deepseek ? process.env.DEEPSEEK_API_KEY : "") || "";
  try {
    const url = new URL(base);
    if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash || !model) key = "";
  } catch { key = ""; }
  return { base, key, model };
}

async function aiJson(system, user, maxTokens = 3000) {
  const { base, key, model } = aiConfig();
  if (!key) throw new Error("未配置 AI key");
  const resp = await fetchText(`${base}/chat/completions`, {
    method: "POST",
    timeoutMs: 120000,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      temperature: 0.4,
      max_tokens: maxTokens,
      response_format: { type: "json_object" },
    }),
  });
  const j = JSON.parse(resp);
  const content = (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || "";
  return JSON.parse(content.replace(/```(?:json)?/g, "").trim());
}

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

function bigrams(s) {
  const clean = String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
  const set = new Set();
  for (let i = 0; i + 1 < clean.length; i++) set.add(clean.slice(i, i + 2));
  return set;
}

function titleSim(a, b) {
  const A = bigrams(a), B = bigrams(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const x of A) if (B.has(x)) inter++;
  return inter / Math.min(A.size, B.size);
}

function buildDataIndex(newsCategories, hotPlatforms) {
  const index = [];
  const hotLines = [];
  for (const p of hotPlatforms) {
    for (const it of (p.items || []).slice(0, 10)) {
      const id = `H${index.length + 1}`;
      index.push({ id, title: it.title, source: p.name, url: it.url, kind: "hot" });
      hotLines.push(`[${id}] ${p.name} #${it.rank}: ${it.title}`);
    }
  }
  const newsLines = [];
  for (const cat of newsCategories) {
    for (const sub of cat.subs) {
      for (const it of sub.items.slice(0, 5)) {
        const id = `N${index.length + 1}`;
        index.push({ id, title: it.title, source: `${cat.name}/${sub.name}`, url: it.url, kind: "news" });
        newsLines.push(`[${id}] ${cat.name}/${sub.name}: ${it.title}`);
      }
    }
  }
  // 热搜依据若能在新闻中找到同事件的真实报道, 附上「原始报道」标注与链接(找不到不强求)
  const hotItems = index.filter((x) => x.kind === "hot");
  const newsItems = index.filter((x) => x.kind === "news");
  for (const h of hotItems) {
    let best = null, bestSim = 0.4;
    for (const n of newsItems) {
      if (n.url === h.url) continue;
      const s = titleSim(h.title, n.title);
      if (s > bestSim) { bestSim = s; best = n; }
    }
    if (best) h.original = { title: String(best.title).slice(0, 120), source: best.source, url: best.url };
  }
  const dataText = `【热搜榜】\n${hotLines.join("\n")}\n\n【新闻标题】\n${newsLines.slice(0, 120).join("\n")}`;
  return { index, dataText };
}

async function generateDigest(newsCategories, hotPlatforms) {
  const cfg = aiConfig();
  if (!cfg.key) { warn("未配置 AI key, 跳过 AI 解读生成"); return null; }
  const { index, dataText } = buildDataIndex(newsCategories, hotPlatforms);
  const digest = await aiJson(
    "你是资深信息分析师,每天为用户生成「每日信息差」解读。任务:基于给定的热搜榜与新闻标题,总结当天最重要的 10-12 个话题(按重要性从高到低,前 4-6 条为当日最重要的核心话题),每个话题说明:发生了什么、为什么重要、意味着什么、接下来关注什么,并标注所属领域。硬性要求:①每个话题必须给依据(sources 字段),只能引用数据中真实出现的编号(H1、N12 等),严禁编造标题或链接;②只依据给定数据,数据中没有的信息不要写,重要影响或预测若无材料支持,明确写「现有材料不足,需核验原文」;③客观中立不站队;④输出严格 JSON。",
    `今天的数据(每条都有编号,引用依据时用编号):\n${dataText}\n\n请输出 JSON(不要 markdown 代码块),格式:{"summary":"整体形势 2-3 句","items":[{"topic":"话题","category":"领域(只能从以下选:科技/AI、财经/市场、国际/时政、社会/民生、健康/科学、军事/安全、文娱/体育、其他)","overview":"发生了什么 1-2 句","why":"为什么重要 1 句","implication":"意味着什么/影响 1-2 句","next":"接下来关注什么 1 句","sources":["H3","N12"],"tags":["细分标签1"]}]}。items 按全局重要性从高到低排序, 共 10-12 条(前 4-6 条是最重要核心话题); sources 为依据编号数组, 每项 1-6 个编号。`,
    5000
  );
  if (!digest || !Array.isArray(digest.items) || !digest.items.length) throw new Error("AI 解读返回格式无效");
  const idxMap = new Map(index.map((x) => [x.id, x]));
  digest.items = digest.items
    .slice(0, 12)
    .map((it) => {
      const srcs = (Array.isArray(it.sources) ? it.sources : [])
        .map(String).map((s) => s.trim())
        .map((s) => idxMap.get(s))
        .filter(Boolean)
        .slice(0, 6)
        .map((x) => ({ title: String(x.title).slice(0, 120), source: x.source, url: x.url, ...(x.original ? { original: x.original } : {}) }));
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

function markDigestStale(oldDigest, reason) {
  if (oldDigest && oldDigest.items?.length) {
    oldDigest.stale = true;
    writeFileSync(join(DATA_DIR, "digest.json"), JSON.stringify(oldDigest, null, 2));
    warn(`保留旧版解读并标注 stale (${reason})`);
  } else {
    warn("无旧版解读可保留");
  }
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
        let sha = "";
        try {
          sha = execSync(`git log --format=%H --before="${ds}T23:59:59+08:00" -1 -- site/data/${f}`, { encoding: "utf8" }).trim();
        } catch { sha = ""; }
        if (!sha) continue;
        try {
          const content = execSync(`git show "${sha}:site/data/${f}"`, { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
          const parsed = JSON.parse(content);
          // 校验内部日期与目录日期一致, 避免"当天没生成却沿用前一天"的张冠李戴
          if (!belongsTo(ds, f, parsed)) continue;
          mkdirSync(join(histDir, ds), { recursive: true });
          writeFileSync(target, content);
          filled++;
        } catch { /* skip */ }
      }
    }
    rebuildHistoryIndex(histDir);
    if (filled) log(`历史回填完成 (+${filled} 个文件)`);
  } catch (e) {
    warn(`历史回填跳过: ${e.message}`);
  }
}

function gitFileAt(ds, file) {
  try {
    const sha = execSync(`git log --format=%H --before="${ds}T23:59:59+08:00" -1 -- site/data/${file}`, { encoding: "utf8" }).trim();
    if (!sha) return null;
    const record = JSON.parse(execSync(`git show "${sha}:site/data/${file}"`, { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 }));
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
      warn(`自愈补生成 ${ds} 总榜失败: ${e.message}`);
    }
  }
}

async function generateWeekly(boardDate) {
  const cfg = aiConfig();
  if (!cfg.key) { warn("未配置 AI key, 跳过周榜生成"); return null; }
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
        const ev = (it.sources || []).map((s) => s.source).filter(Boolean);
        for (const s of it.sources || []) if (s.source && s.url) evidenceMap.set(s.source, s);
        lines.push(`[${ds} 总榜·${it.importance || "?"}分] ${it.topic} —— ${it.overview || ""} | 依据来源: ${ev.join(", ") || "无"}`);
      }
    } catch { /* skip */ }
  }
  if (lines.length < 5) { warn("周榜材料不足(历史归档尚未积累), 跳过"); return null; }
  const dataText = lines.slice(0, 80).join("\n");
  const weekly = await aiJson(
    "你是资深信息分析师,生成「每周信息总榜」。基于提供的近 7 天每日总榜话题,总结本周真正重要的事件。数量不固定(通常 5-10 个,大事多就多列)。每件给出 importance 评分(0-100),说明发生了什么、为什么重要、意味着什么、接下来关注什么。硬性要求:①sources 字段只能填给定话题的「依据来源」里出现过的来源名,严禁编造;②只依据给定材料,不足时写「现有材料不足,需核验原文」;③客观中立;④输出严格 JSON。",
    `近 7 天每日总榜材料:\n${dataText}\n\n请输出 JSON(不要 markdown 代码块),格式:{"summary":"本周总结 2-3 句","items":[{"topic":"事件","importance":85,"category":"领域(科技/AI、财经/市场、国际/时政、社会/民生、健康/科学、军事/安全、文娱/体育、其他)","overview":"发生了什么 1-2 句","why":"为什么重要 1 句","implication":"意味着什么/影响 1-2 句","next":"接下来关注什么 1 句","sources":["来源名1","来源名2"],"tags":["标签"]}]}。items 按 importance 降序, 5-10 个; sources 每项 1-4 个来源名。`,
    4000
  );
  if (!weekly || !Array.isArray(weekly.items) || !weekly.items.length) throw new Error("周榜返回格式无效");
  weekly.items = weekly.items
    .map((it) => {
      const srcs = (Array.isArray(it.sources) ? it.sources : [])
        .map(String).map((s) => s.trim())
        .map((s) => evidenceMap.get(s))
        .filter(Boolean)
        .slice(0, 4)
        .map((x) => ({ title: String(x.title).slice(0, 120), source: x.source, url: x.url, ...(x.original ? { original: x.original } : {}) }));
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
        const ev = (it.sources || []).map((s) => s.source).filter(Boolean);
        for (const s of it.sources || []) if (s.source && s.url) evidenceMap.set(s.source, s);
        lines.push(`[${ds} 总榜·${it.importance || "?"}分] ${it.topic} —— ${it.overview || ""} | 依据来源: ${ev.join(", ") || "无"}`);
      }
    } catch { /* skip */ }
  }
  return { lines, evidenceMap };
}

async function generateMonthly(yearMonth) {
  const cfg = aiConfig();
  if (!cfg.key) { warn("未配置 AI key, 跳过月榜生成"); return null; }
  const histDir = join(__dirname, "site", "history");

  const { lines, evidenceMap } = collectMonthMaterial(histDir, yearMonth);
  if (lines.length < 5) { warn("月榜材料不足(本月归档尚少), 跳过"); return null; }
  const dataText = lines.slice(0, 150).join("\n");
  const monthly = await aiJson(
    "你是资深信息分析师,生成「每月信息总榜」。基于提供的本月每日总榜话题(每条带日期),总结本月真正重要的事件。数量不固定(通常 5-10 个)。每件给出 importance 评分(0-100),说明发生了什么、为什么重要、意味着什么、接下来关注什么。硬性要求:①sources 字段只能填给定话题的「依据来源」里出现过的来源名,严禁编造;②只依据给定材料,不足时写「现有材料不足,需核验原文」;③客观中立;④输出严格 JSON。",
    `本月每日总榜材料:\n${dataText}\n\n请输出 JSON(不要 markdown 代码块),格式:{"summary":"本月总结 2-3 句","items":[{"topic":"事件","importance":85,"category":"领域(科技/AI、财经/市场、国际/时政、社会/民生、健康/科学、军事/安全、文娱/体育、其他)","overview":"发生了什么 1-2 句","why":"为什么重要 1 句","implication":"意味着什么/影响 1-2 句","next":"接下来关注什么 1 句","sources":["来源名1","来源名2"],"tags":["标签"]}]}。items 按 importance 降序, 5-10 个; sources 每项 1-4 个来源名。`,
    4000
  );
  if (!monthly || !Array.isArray(monthly.items) || !monthly.items.length) throw new Error("月榜返回格式无效");
  monthly.items = monthly.items
    .map((it) => {
      const srcs = (Array.isArray(it.sources) ? it.sources : [])
        .map(String).map((s) => s.trim())
        .map((s) => evidenceMap.get(s))
        .filter(Boolean)
        .slice(0, 4)
        .map((x) => ({ title: String(x.title).slice(0, 120), source: x.source, url: x.url, ...(x.original ? { original: x.original } : {}) }));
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
  const cfg = aiConfig();
  if (!cfg.key) { warn("未配置 AI key, 跳过事件脉络生成"); return null; }
  const histDir = join(__dirname, "site", "history");

  const { lines, evidenceMap } = collectMonthMaterial(histDir, yearMonth);
  if (lines.length < 5) { warn("脉络材料不足(本月归档尚少), 跳过"); return null; }
  const dataText = lines.slice(0, 150).join("\n");
  const t = await aiJson(
    "你是资深信息分析师,生成「事件脉络」:从提供的本月每日总榜话题中,识别 4-8 条跨越时间的事件线索(同一事件或主题的持续发展,如某轮政策、某场风波、某场冲突)。每条线索给出:title(线索名)、category、importance(0-100)、development(该线索的发展脉络总结 2-3 句)、events(该线索涉及的关键节点,按时间升序,每节点含日期与该日期的话题,最多 6 个;日期必须写成 12-04 这样的格式)、sources(来源名,只能从给定话题的「依据来源」里选)。硬性要求:只依据给定材料,严禁编造,不要把无关事件硬合并;输出严格 JSON。",
    `本月每日总榜材料:\n${dataText}\n\n请输出 JSON(不要 markdown 代码块),格式:{"summary":"脉络总览 2 句","threads":[{"title":"线索名","category":"领域(科技/AI、财经/市场、国际/时政、社会/民生、健康/科学、军事/安全、文娱/体育、其他)","importance":85,"development":"发展脉络总结 2-3 句","events":[{"date":"12-04","topic":"当时的话题"}],"sources":["来源名1"]}]}。threads 按 importance 降序, 4-8 条; events 的 date 必须是 12-04 这样的两位月-两位日格式。`,
    3500
  );
  if (!t || !Array.isArray(t.threads) || !t.threads.length) throw new Error("事件脉络返回格式无效");
  t.threads = t.threads
    .map((th) => {
      const srcs = (Array.isArray(th.sources) ? th.sources : [])
        .map(String).map((s) => s.trim())
        .map((s) => evidenceMap.get(s))
        .filter(Boolean)
        .slice(0, 4)
        .map((x) => ({ title: String(x.title).slice(0, 120), source: x.source, url: x.url, ...(x.original ? { original: x.original } : {}) }));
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
  const cfg = aiConfig();
  if (!cfg.key) { warn("未配置 AI key, 跳过每日总榜生成"); return null; }
  const { index, dataText } = buildDataIndex(newsCategories, hotPlatforms);
  const daily = await aiJson(
    "你是资深信息分析师,生成「全天新闻总榜」。基于今天全天收集的热搜与新闻,列出今天真正重要的新闻事件。数量不固定:只挑真正重要的(通常 3-10 个,大事多就多列,大事少就少列,没有大事可只列 1-2 个)。每件给出 importance 重要性评分(0-100 整数,综合考虑影响面、深远程度、关注度),并说明:发生了什么、为什么重要、意味着什么、接下来关注什么。硬性要求:①每件必须给依据(sources 字段),只能引用数据中真实出现的编号(H1、N12 等),严禁编造标题或链接;②只依据给定数据,无材料支持时明确写「现有材料不足,需核验原文」;③客观中立不站队;④输出严格 JSON。",
    `今天的数据(每条都有编号,引用依据时用编号):\n${dataText}\n\n请输出 JSON(不要 markdown 代码块),格式:{"summary":"全天总结 2-3 句","items":[{"topic":"事件","importance":85,"category":"领域(科技/AI、财经/市场、国际/时政、社会/民生、健康/科学、军事/安全、文娱/体育、其他)","overview":"发生了什么 1-2 句","why":"为什么重要 1 句","implication":"意味着什么/影响 1-2 句","next":"接下来关注什么 1 句","sources":["H3","N12"],"tags":["标签"]}]}。items 按 importance 从高到低排序, 数量灵活(3-10 个)。`,
    4000
  );
  if (!daily || !Array.isArray(daily.items) || !daily.items.length) throw new Error("每日总榜返回格式无效");
  const idxMap = new Map(index.map((x) => [x.id, x]));
  daily.items = daily.items
    .map((it) => {
      const srcs = (Array.isArray(it.sources) ? it.sources : [])
        .map(String).map((s) => s.trim())
        .map((s) => idxMap.get(s))
        .filter(Boolean)
        .slice(0, 6)
        .map((x) => ({ title: String(x.title).slice(0, 120), source: x.source, url: x.url, ...(x.original ? { original: x.original } : {}) }));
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
  if (!aiConfig().key) return null;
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
  log(`下载 DSH 插件目录 ${latest} …`);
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
const AIRANK_VERSION = 4; // 数据结构版本: 变更榜单结构时 +1 以强制重新生成
async function tryHfBoard(searchTerm, label) {
  // 尽力从 HuggingFace 找公开的 arena 结果数据集(视频/音乐暂无免费官方接口)
  try {
    const j = JSON.parse(await fetchText(`https://huggingface.co/api/datasets?search=${encodeURIComponent(searchTerm)}&limit=8`, {
      timeoutMs: 20000,
      headers: { "User-Agent": "infodiff" },
    }));
    const pick = (Array.isArray(j) ? j : []).find((d) => /arena|leaderboard|result/i.test(d.id || ""));
    if (!pick) return { items: [], note: `未找到 ${label} 公开数据集` };
    const rows = JSON.parse(await fetchText(`https://datasets-server.huggingface.co/rows?dataset=${encodeURIComponent(pick.id)}&config=default&split=train&offset=0&length=50`, {
      timeoutMs: 30000,
      headers: { "User-Agent": "infodiff" },
    }));
    const features = (rows.features || []).map((f) => f.name);
    const items = (rows.rows || []).map((r) => r.row).map((row, i) => ({
      rank: i + 1,
      name: row.model || row.name || row.model_name || row.Model || row["Model Name"] || "",
      elo: row.elo || row.score || row.rating || row.Elo || null,
      winRate: null,
      open: null,
      vendor: "",
    })).filter((x) => x.name);
    if (!items.length) return { items: [], note: `HF 数据集 ${pick.id} 结构不匹配(${features.slice(0, 8).join(",")})` };
    return { items: items.slice(0, 20), note: `来源: HuggingFace ${pick.id}` };
  } catch (e) {
    return { items: [], note: `HuggingFace 不可达(${String(e && e.message || e).slice(0, 60)})` };
  }
}

// ---------------- 厂商元数据(国家/公司, 手动维护) ----------------
const VENDOR_META = [
  [/^google/i, { company: "Google", country: "美国", flag: "🇺🇸" }],
  [/^openai/i, { company: "OpenAI", country: "美国", flag: "🇺🇸" }],
  [/^anthropic/i, { company: "Anthropic", country: "美国", flag: "🇺🇸" }],
  [/^meta/i, { company: "Meta", country: "美国", flag: "🇺🇸" }],
  [/^x-ai|^xai/i, { company: "xAI", country: "美国", flag: "🇺🇸" }],
  [/^microsoft/i, { company: "Microsoft", country: "美国", flag: "🇺🇸" }],
  [/^amazon|^nova/i, { company: "Amazon", country: "美国", flag: "🇺🇸" }],
  [/^nvidia/i, { company: "NVIDIA", country: "美国", flag: "🇺🇸" }],
  [/^midjourney/i, { company: "Midjourney", country: "美国", flag: "🇺🇸" }],
  [/^inflection/i, { company: "Inflection", country: "美国", flag: "🇺🇸" }],
  [/^perplexity/i, { company: "Perplexity", country: "美国", flag: "🇺🇸" }],
  [/^deepseek/i, { company: "深度求索", country: "中国", flag: "🇨🇳" }],
  [/^qwen/i, { company: "阿里云", country: "中国", flag: "🇨🇳" }],
  [/^z\.ai|^glm/i, { company: "智谱AI", country: "中国", flag: "🇨🇳" }],
  [/^moonshot|^kimi/i, { company: "月之暗面", country: "中国", flag: "🇨🇳" }],
  [/^minimax/i, { company: "MiniMax", country: "中国", flag: "🇨🇳" }],
  [/^bytedance|^seedance|^seedream/i, { company: "字节跳动", country: "中国", flag: "🇨🇳" }],
  [/^kling|^kuaishou/i, { company: "快手", country: "中国", flag: "🇨🇳" }],
  [/^tencent|^hunyuan|^hy4/i, { company: "腾讯", country: "中国", flag: "🇨🇳" }],
  [/^baidu|^ernie/i, { company: "百度", country: "中国", flag: "🇨🇳" }],
  [/^stepfun|^step[- ]/i, { company: "阶跃星辰", country: "中国", flag: "🇨🇳" }],
  [/^xiaomi|^mimo/i, { company: "小米", country: "中国", flag: "🇨🇳" }],
  [/^mistral/i, { company: "Mistral AI", country: "法国", flag: "🇫🇷" }],
  [/^black-forest|^flux/i, { company: "黑森林实验室", country: "德国", flag: "🇩🇪" }],
  [/^upstage/i, { company: "Upstage", country: "韩国", flag: "🇰🇷" }],
  [/^cohere/i, { company: "Cohere", country: "加拿大", flag: "🇨🇦" }],
  [/^ai21/i, { company: "AI21", country: "以色列", flag: "🇮🇱" }],
  [/^falcon|^tii/i, { company: "TII", country: "阿联酋", flag: "🇦🇪" }],
  [/^sakana/i, { company: "Sakana AI", country: "日本", flag: "🇯🇵" }],
];

function vendorMeta(vendor) {
  const v = String(vendor || "");
  for (const [re, m] of VENDOR_META) if (re.test(v)) return { ...m };
  return { company: v.split(":")[0] || "未知", country: "未知", flag: "🌐" };
}

async function fetchAiRank() {
  const out = { text: null, image: null, video: null, music: null, intelligence: null, livebench: null, benchlm: null, epoch: null, domains: null, landscape: null, summary: "" };
  // 1) OpenRouter: 一次请求拿 Arena 文本/图像榜 + Artificial Analysis 指数 + 开闭源
  try {
    const j = JSON.parse(await fetchText("https://openrouter.ai/api/v1/models", {
      timeoutMs: 60000,
      headers: { "User-Agent": "infodiff" },
    }));
    const models = j.data || [];
    let textRows = [];
    let imageRows = [];
    let intRows = [];
    const metaOf = (vendor) => vendorMeta(vendor);
    for (const m of models) {
      const vendor = String(m.name || m.id || "").split(":")[0].trim();
      const open = !!m.is_open_weight || !!m.hugging_face_id;
      const meta = metaOf(vendor);
      const pr = m.pricing || {};
      const priceIn = pr.prompt != null && Number.isFinite(parseFloat(pr.prompt)) ? +(parseFloat(pr.prompt) * 1e6).toFixed(2) : null;
      const priceOut = pr.completion != null && Number.isFinite(parseFloat(pr.completion)) ? +(parseFloat(pr.completion) * 1e6).toFixed(2) : null;
      const free = priceIn === 0 && priceOut === 0;
      const intIdx = m.benchmarks && m.benchmarks.artificial_analysis ? m.benchmarks.artificial_analysis.intelligence_index : null;
      if (intIdx != null && intIdx > 0) {
        intRows.push({ model: m.id, name: m.name || m.id, vendor, intelligence: intIdx, open, free, priceIn, priceOut, ...meta });
      }
      for (const b of (m.benchmarks && m.benchmarks.design_arena) || []) {
        if (b.arena === "models" && b.rank != null && b.rank <= 30) {
          textRows.push({ rank: b.rank, model: m.id, name: m.name || m.id, vendor, elo: b.elo, winRate: b.win_rate, open, free, priceIn, priceOut, intelligence: intIdx, ...meta });
        }
        if (b.category === "image" && b.rank != null && b.rank <= 20) {
          imageRows.push({ rank: b.rank, model: m.id, name: m.name || m.id, vendor, elo: b.elo, winRate: b.win_rate, open, free, priceIn, priceOut, ...meta });
        }
      }
    }
    textRows.sort((a, b) => a.rank - b.rank);
    imageRows.sort((a, b) => a.rank - b.rank);
    intRows.sort((a, b) => b.intelligence - a.intelligence);
    // 去重: 同一模型的 (batch) 变体只保留一个
    const dedupe = (rows) => {
      const seen = new Set();
      return rows.filter((r) => {
        const base = String(r.name || r.model).replace(/ \(batch\)$/, "");
        if (seen.has(base)) return false;
        seen.add(base);
        return true;
      });
    };
    textRows = dedupe(textRows);
    imageRows = dedupe(imageRows);
    intRows = dedupe(intRows);
    out.text = { source: "OpenRouter · design_arena(models)", items: textRows.slice(0, 30) };
    out.image = { source: "OpenRouter · design_arena(image)", items: imageRows.slice(0, 20) };
    out.intelligence = { source: "Artificial Analysis · Intelligence Index", items: intRows.slice(0, 20) };
  } catch (e) {
    warn(`AI榜 OpenRouter 抓取失败: ${e.message}`);
  }

  // 2) LiveBench(官方 GitHub 仓库内 CSV, 低频更新)
  try {
    const listing = JSON.parse(await fetchText("https://api.github.com/repos/LiveBench/livebench.github.io/contents/public", {
      timeoutMs: 30000,
      headers: { "User-Agent": "infodiff", Accept: "application/vnd.github+json" },
    }));
    const arr = Array.isArray(listing) ? listing : [];
    const tables = arr.filter((x) => /^table_\d{4}_\d{2}_\d{2}\.csv$/.test(x.name)).sort((a, b) => b.name.localeCompare(a.name));
    if (tables.length) {
      const latest = tables[0];
      const file = JSON.parse(await fetchText(latest.url, {
        timeoutMs: 30000,
        headers: { "User-Agent": "infodiff", Accept: "application/vnd.github+json" },
      }));
      const csv = Buffer.from(file.content || "", "base64").toString("utf8");
      const lines = csv.trim().split("\n");
      const head = lines[0].split(",").map((s) => s.trim());
      const rows = lines.slice(1).map((l) => {
        const cells = l.split(",");
        const model = cells[0];
        const scores = {};
        let sum = 0, n = 0;
        for (let i = 1; i < head.length; i++) {
          const v = parseFloat(cells[i]);
          if (!Number.isNaN(v)) { scores[head[i]] = v; sum += v; n++; }
        }
        return { model, overall: +(sum / n).toFixed(1), scores };
      }).sort((a, b) => b.overall - a.overall).slice(0, 20)
        .map((r, i) => ({ rank: i + 1, ...r }));
      out.livebench = {
        date: latest.name.replace(/^table_/, "").replace(/\.csv$/, "").replace(/_/g, "-"),
        source: "LiveBench",
        items: rows,
      };
    }
  } catch (e) {
    warn(`AI榜 LiveBench 抓取失败: ${e.message}`);
  }

  // 3) 视频 / 音乐: 尽力从 HuggingFace 找公开结果(上游无免费官方接口)
  const vid = await tryHfBoard("video arena leaderboard", "视频");
  if (vid.items.length) out.video = { source: vid.note, items: vid.items };
  const mus = await tryHfBoard("music arena leaderboard", "音乐");
  if (mus.items.length) out.music = { source: mus.note, items: mus.items };

  // 3.5) BenchLM 综合聚合榜(免 Key JSON, CC BY-NC)
  try {
    const bl = JSON.parse(await fetchText("https://benchlm.ai/data/leaderboard.json", {
      timeoutMs: 60000,
      headers: { "User-Agent": "infodiff" },
    }));
    const items = (bl.items || []).slice(0, 30).map((x, i) => ({
      rank: i + 1,
      name: String(x.name || x.slug || "").slice(0, 60),
      score: x.score != null ? +(Number(x.score).toFixed(1)) : null,
      vendor: String(x.name || x.slug || "").split(/[\/:]/)[0].trim(),
      open: null,
    }));
    for (const it of items) {
      const m = vendorMeta(it.vendor);
      it.company = m.company === "未知" ? it.vendor : m.company;
      it.country = m.country;
      it.flag = m.flag;
    }
    if (items.length) out.benchlm = { source: "BenchLM 聚合榜", items };
  } catch (e) {
    warn(`AI榜 BenchLM 抓取失败: ${e.message}`);
  }

  // 3.6) Epoch AI 能力指数(官方 CSV, 含国家/机构)
  try {
    const csv = await fetchText("https://epoch.ai/data/eci_scores.csv", {
      timeoutMs: 30000,
      headers: { "User-Agent": "infodiff" },
    });
    const lines = csv.trim().split("\n");
    const head = lines[0].split(",").map((s) => s.trim());
    const iModel = head.indexOf("Model"), iDisp = head.indexOf("Display name"), iEci = head.indexOf("eci"),
      iOrg = head.indexOf("Organization"), iCtry = head.indexOf("Country");
    const rows = [];
    for (const l of lines.slice(1)) {
      if (!l.includes(",")) continue;
      const c = l.split(",");
      const eci = parseFloat(c[iEci]);
      if (Number.isNaN(eci) || eci <= 0) continue;
      rows.push({
        name: String(c[iDisp] || c[iModel] || "").slice(0, 60),
        eci: +eci.toFixed(1),
        company: String(c[iOrg] || "").slice(0, 30),
        country: String(c[iCtry] || "").slice(0, 20),
      });
    }
    rows.sort((a, b) => b.eci - a.eci);
    if (rows.length) out.epoch = { source: "Epoch AI · ECI 能力指数", items: rows.slice(0, 20).map((r, i) => ({ rank: i + 1, ...r })) };
  } catch (e) {
    warn(`AI榜 Epoch 抓取失败: ${e.message}`);
  }

  // 4) 功能/架构标签: AI 给每个上榜模型打 purpose(用途)与 arch(实现架构)
  try {
    const tagPool = [...(out.text?.items || []).slice(0, 20).map((r) => ({ name: r.name, company: r.company, board: "文本" })),
      ...(out.image?.items || []).slice(0, 10).map((r) => ({ name: r.name, company: r.company, board: "图像" }))];
    const seen = new Set();
    const uniq = tagPool.filter((x) => !seen.has(x.name) && seen.add(x.name));
    if (uniq.length && aiConfig().key) {
      const ann = await aiAnnotate(
        "你是 AI 模型专家。对给定的每个模型输出两项标注:①purpose 功能用途(从「综合对话,代码开发,数学/科学推理,图像生成,图像编辑,视频生成,音乐/音频生成,语音合成,多模态理解,Agent/工具调用」选 1-2 个,用数组);②arch 实现架构(从「自回归Transformer(MoE),自回归Transformer(稠密),扩散模型(DiT),原生多模态自回归,流匹配音频,其他」选 1 个)。不确定就写「未知」。只依据你的知识,不要编造分数。输出严格 JSON。",
        `模型列表:\n${uniq.map((m, i) => `[${i + 1}] ${m.name} (厂商 ${m.company}, 榜单: ${m.board})`).join("\n")}\n\n输出:{"items":[{"name":"模型名","purpose":["..."],"arch":"..."}]}`
      );
      const tagMap = new Map(((ann && ann.items) || []).map((x) => [String(x.name).trim(), x]));
      const normN = (s) => String(s || "").toLowerCase().split(": ").pop().trim();
      const tagEntries = [...tagMap.entries()];
      const apply = (row) => {
        const n = normN(row.name);
        const t = tagEntries.find(([k]) => {
          const kn = normN(k);
          return kn === n || kn.includes(n) || n.includes(kn);
        })?.[1];
        if (t) {
          row.purpose = (Array.isArray(t.purpose) ? t.purpose : [String(t.purpose || "")]).slice(0, 2).join("/");
          row.arch = String(t.arch || "").slice(0, 40);
        }
        // 架构兜底: AI 不认识的新模型按赛道给默认推断
        if (!row.arch || row.arch === "未知") {
          row.arch = row.board === "图像" ? "扩散/原生多模态(推断)" : "自回归Transformer(推断)";
        }
        return row;
      };
      if (out.text) out.text.items = out.text.items.map((r) => apply({ ...r, board: "文本" }));
      if (out.image) out.image.items = out.image.items.map((r) => apply({ ...r, board: "图像" }));
      if (out.intelligence) out.intelligence.items = out.intelligence.items.map((r) => apply({ ...r, board: "文本" }));
    }
  } catch (e) {
    warn(`AI榜 标签标注失败: ${e.message}`);
  }

  // 5) 全球格局榜: AI 基于真实榜单数据分梯队(国家/公司/开闭源)
  try {
    const tList = (out.text?.items || []).slice(0, 30).map((r) => `${r.name}(Elo ${r.elo}, ${r.open ? "开源" : "闭源"}, ${r.company}/${r.country})`);
    const iList = (out.intelligence?.items || []).slice(0, 20).map((r) => `${r.name}(指数 ${r.intelligence}, ${r.open ? "开源" : "闭源"}, ${r.company}/${r.country})`);
    if (tList.length && aiConfig().key) {
      const ann = await aiAnnotate(
        "你是 AI 行业观察员。基于给定的真实榜单数据(只允许使用其中出现的模型,严禁编造),输出「全球大模型格局榜」:按综合实力分梯队 T0(绝对巅峰, 2-4 个)、T1(顶级主力, 3-6 个)、T2(中国及追赶阵营, 4-8 个)、T3(其他地区代表, 1-5 个)。每个模型给: name(必须与给定名称完全一致)、company、country、open(true/false)、score(综合分 0-100,参考 Elo 与指数换算)、note(一句话点评)。最后 summary 写 3-4 句中文格局总结。输出严格 JSON。",
        `榜单数据:\n文本榜: ${tList.join("; ")}\n能力指数: ${iList.join("; ")}\n\n输出:{"summary":"...","tiers":[{"tier":"T0","name":"绝对巅峰","models":[{"name":"...","company":"...","country":"...","open":true,"score":95,"note":"..."}]}]}`
      );
      const liveNames = new Set([...(out.text?.items || []).map((r) => r.name), ...(out.intelligence?.items || []).map((r) => r.name)]);
      const norm = (s) => String(s || "").toLowerCase().split(": ").pop().trim();
      const liveByNorm = new Map();
      for (const n of liveNames) liveByNorm.set(norm(n), n);
      const validName = (n) => {
        const nn = norm(n);
        if (liveByNorm.has(nn)) return true;
        return [...liveByNorm.keys()].some((k) => k.includes(nn) || nn.includes(k));
      };
      const lookup = (n) => liveByNorm.get(norm(n)) || [...liveByNorm.entries()].find(([k]) => k.includes(norm(n)) || norm(n).includes(k))?.[1] || n;
      const tiers = (ann?.tiers || [])
        .map((t) => ({
          tier: String(t.tier || "").slice(0, 4),
          name: String(t.name || "").slice(0, 20),
          models: (Array.isArray(t.models) ? t.models : [])
            .filter((m) => validName(String(m.name || "")))
            .map((m) => {
              const liveName = lookup(String(m.name || ""));
              const liveRow = [...(out.text?.items || []), ...(out.intelligence?.items || [])].find((r) => r.name === liveName) || {};
              return {
                name: liveName,
                company: String(m.company || liveRow.company || "").slice(0, 30),
                country: String(m.country || liveRow.country || "").slice(0, 20),
                flag: liveRow.flag || "",
                open: typeof m.open === "boolean" ? m.open : !!liveRow.open,
                score: Math.max(0, Math.min(100, parseInt(m.score, 10) || 0)),
                note: String(m.note || "").slice(0, 120),
              };
            })
            .slice(0, 8),
        }))
        .filter((t) => t.models.length);
      out.landscape = { tiers, summary: String(ann?.summary || "").slice(0, 500) };
    }
  } catch (e) {
    warn(`AI榜 全球格局生成失败: ${e.message}`);
  }

  // 6) AI 领域版图(图像/视频/音乐, 由 AI 整理, 明确标注)
  try {
    const ann = await aiAnnotate(
      "你是 AI 行业观察员。分别写「图像生成」「视频生成」「音乐生成」三个领域的模型版图速览: 每领域 2-3 句中文, 说出当前主要玩家/代表模型与各自特点(依据你的知识, 可能不是最新, 用词克制)。输出严格 JSON。",
      `输出:{"image":"图像生成版图...","video":"视频生成版图...","music":"音乐生成版图..."}`
    );
    out.domains = {
      image: String((ann && ann.image) || "").slice(0, 300),
      video: String((ann && ann.video) || "").slice(0, 300),
      music: String((ann && ann.music) || "").slice(0, 300),
    };
  } catch {
    out.domains = null;
  }

  // 5) AI 格局速览
  try {
    const t = (out.text?.items || []).slice(0, 10).map((r) => `${r.rank}. ${r.name} (Elo ${r.elo})`).join("; ");
    const im = (out.image?.items || []).slice(0, 5).map((r) => `${r.rank}. ${r.name} (Elo ${r.elo})`).join("; ");
    const it = (out.intelligence?.items || []).slice(0, 5).map((r) => `${r.name} (指数 ${r.intelligence})`).join("; ");
    const ann = await aiAnnotate(
      "你是 AI 行业观察员。基于给定的当前各榜单数据,写一段 3-4 句的中文「AI 格局速览」:目前文本/图像各自谁领先、开源与闭源格局、有什么值得注意的变化。客观中立,只依据给定数据。输出严格 JSON。",
      `文本Arena榜前10: ${t}\n图像Arena榜前5: ${im}\n能力指数前5: ${it}\n输出:{"summary":"..."}`
    );
    out.summary = (ann && ann.summary) ? String(ann.summary).slice(0, 400) : "";
  } catch {
    out.summary = "";
  }
  return out;
}

// ---------------- Steam 游戏 ----------------
async function fetchSteam() {
  const out = { updatedAt: null, specials: [], newReleases: [], comingSoon: [], myGames: null, brief: null, note: "" };
  try {
    const j = JSON.parse(await fetchText("https://store.steampowered.com/api/featuredcategories/?cc=cn&l=schinese", {
      timeoutMs: 30000,
      headers: { "User-Agent": "infodiff" },
    }));
    const mapItem = (it) => ({
      name: String(it.name || "").slice(0, 80),
      appid: it.id,
      url: `https://store.steampowered.com/app/${it.id}/`,
      discount: it.discount_percent != null ? it.discount_percent : null,
      price: it.final_price != null ? +(it.final_price / 100).toFixed(2) : null,
      original: it.original_price != null ? +(it.original_price / 100).toFixed(2) : null,
      release: it.release_date ? String(it.release_date).slice(0, 80) : "",
      image: String(it.large_capsule_image || it.capsule_image || ""),
    });
    out.specials = (j.specials?.items || []).slice(0, 30).map(mapItem);
    out.newReleases = (j.new_releases?.items || []).slice(0, 20).map(mapItem);
    out.comingSoon = (j.coming_soon?.items || []).slice(0, 20).map(mapItem);
  } catch (e) {
    warn(`Steam 特价抓取失败: ${e.message}`);
  }
  const steamId = String(process.env.STEAM_ID || "").trim();
  if (steamId) {
    try {
      const owned = JSON.parse(await fetchText(
        `https://api.steampowered.com/IPlayerService/GetOwnedGames/v1/?steamid=${encodeURIComponent(steamId)}&include_played_free_games=1&format=json`,
        { timeoutMs: 30000 }
      ));
      const games = ((owned.response && owned.response.games) || [])
        .sort((a, b) => (b.playtime_forever || 0) - (a.playtime_forever || 0))
        .slice(0, 10);
      const withNews = [];
      for (const g of games) {
        let name = String(g.appid);
        try {
          const d = JSON.parse(await fetchText(`https://store.steampowered.com/api/appdetails?appids=${g.appid}&filters=basic&cc=cn&l=schinese`, { timeoutMs: 20000 }));
          const detail = d[String(g.appid)] && d[String(g.appid)].data;
          if (detail && detail.name) name = String(detail.name).slice(0, 80);
        } catch { /* 名字拿不到就用 appid */ }
        let news = [];
        try {
          const n = JSON.parse(await fetchText(`https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid=${g.appid}&count=3&maxlength=180`, { timeoutMs: 20000 }));
          news = ((n.appnews && n.appnews.newsitems) || []).map((x) => ({
            title: String(x.title).slice(0, 120),
            url: String(x.url || `https://store.steampowered.com/news/app/${g.appid}`),
            date: new Date(x.date * 1000).toISOString().slice(0, 10),
          }));
        } catch { /* 新闻拿不到就空 */ }
        withNews.push({ appid: g.appid, name, playtime: +(g.playtime_forever / 60).toFixed(1), news });
      }
      out.myGames = { steamId, games: withNews };
    } catch (e) {
      warn(`我的游戏抓取失败: ${e.message}`);
      out.myGames = { steamId, error: String(e.message).slice(0, 100), games: [] };
    }
  } else {
    out.note = "未配置 STEAM_ID, 「我的游戏」板块暂缺(可选)";
  }
  out.updatedAt = new Date().toISOString();
  return out;
}

async function generateGameBrief(newsCategories, steam) {
  if (!aiConfig().key) return null;
  const index = [];
  const lines = [];
  for (const cat of newsCategories) {
    for (const sub of cat.subs) {
      if (!/(游戏|电竞)/.test(sub.name)) continue;
      for (const it of sub.items.slice(0, 6)) {
        const id = `N${index.length + 1}`;
        index.push({ id, title: it.title, source: `${cat.name}/${sub.name}`, url: it.url });
        lines.push(`[${id}] ${it.title}`);
      }
    }
  }
  for (const d of (steam.specials || []).slice(0, 10)) {
    const id = `D${index.length + 1}`;
    index.push({ id, title: `${d.name} 折扣 ${d.discount}%`, source: "Steam 特价", url: d.url });
    lines.push(`[${id}] Steam特价: ${d.name} -${d.discount}% ¥${d.price}(原价¥${d.original})`);
  }
  for (const d of (steam.newReleases || []).slice(0, 6)) {
    const id = `D${index.length + 1}`;
    index.push({ id, title: `Steam 新品 ${d.name}`, source: "Steam 新品", url: d.url });
    lines.push(`[${id}] Steam新品: ${d.name}`);
  }
  if (lines.length < 5) return null;
  const brief = await aiJson(
    "你是游戏圈观察员。基于给定的游戏新闻标题与 Steam 特价/新品数据,写今日游戏简报: 3-6 条,覆盖「值得买的折扣 / 新品与即将上线 / 圈内动态与瓜」。每条: topic(一句话标题)、category(从 折扣/新品/动态/瓜 选)、overview(1-2 句人话说明,只依据给定材料,不足就写「材料有限」)、sources(引用给定编号数组,严禁编造)。输出严格 JSON。",
    `今日数据:\n${lines.join("\n")}\n\n输出:{"summary":"游戏圈速览 1-2 句","items":[{"topic":"...","category":"折扣","overview":"...","sources":["N1","D5"]}]}`,
    2500
  );
  const idxMap = new Map(index.map((x) => [x.id, x]));
  const items = (brief.items || [])
    .map((it) => ({
      topic: String(it.topic || "").slice(0, 80),
      category: String(it.category || "动态").slice(0, 10),
      overview: String(it.overview || "").slice(0, 220),
      sources: (Array.isArray(it.sources) ? it.sources : [])
        .map(String).map((s) => idxMap.get(s)).filter(Boolean)
        .slice(0, 4)
        .map((x) => ({ title: String(x.title).slice(0, 100), source: x.source, url: x.url })),
    }))
    .filter((x) => x.topic && x.overview);
  return { summary: String(brief.summary || "").slice(0, 300), items: items.slice(0, 8) };
}

// ---------------- 主流程 ----------------
async function main() {
  mkdirSync(DATA_DIR, { recursive: true });
  const t0 = Date.now();
  log("开始抓取…");

  log("== 新闻 ==");
  const oldNews = readJson("news.json");
  const categories = mergeNews(await fetchNews(), oldNews);
  const newsCount = categories.reduce(
    (n, c) => n + c.subs.reduce((m, s) => m + s.items.length, 0), 0);

  log("== 热搜 ==");
  let platforms = [];
  for (const p of HOT_PLATFORMS) {
    platforms.push(await fetchHotPlatform(p));
    await sleep(OPTIONS.requestDelayMs);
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
  };

  const snapshots = {
    "news.json": {updatedAt, categories}, "hot.json": {updatedAt, platforms},
    "weather.json": weather, "meta.json": meta,
  };
  const fp = digestFingerprint(categories, platforms);
  const oldDigest = readJson("digest.json");
  const reuse = oldDigest && oldDigest.date === today && !oldDigest.stale && oldDigest.fingerprint === fp && oldDigest.items?.length;
  if (reuse) {
    log(`内容指纹未变 (${fp}), 复用已有解读`);
  } else {
    try {
      const gen = await generateDigest(categories, platforms);
      if (gen) {
        gen.date = today;
        gen.updatedAt = new Date().toISOString();
        gen.fingerprint = fp;
        gen.stale = false;
        writeFileSync(join(DATA_DIR, "digest.json"), JSON.stringify(gen, null, 2));
        log(`AI 解读已生成 (${gen.items.length} 个话题, 指纹 ${fp})`);
      } else {
        markDigestStale(oldDigest, "未配置 API key 或生成返回空");
      }
    } catch (e) {
      warn(`AI 解读生成失败: ${e.message}`);
      markDigestStale(oldDigest, e.message);
    }
  }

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
      warn(`补生成 ${retro} 总榜失败: ${e.message}`);
    }
  }

  // 自愈: 补生成最近缺失日期的总榜(每次运行都检查)
  await selfHealDailies(boardDate);

  if (inNightly) {
    const oldDaily = readJson("daily.json");
    const late = today !== boardDate;
    if (belongsTo(boardDate, "daily.json", oldDaily) && (late || oldDaily.fingerprint === fp)) {
      log("今日总榜已生成且数据未变, 跳过");
    } else {
      try {
        const sourceNews = late ? gitFileAt(boardDate, "news.json")?.categories : categories;
        const sourceHot = late ? gitFileAt(boardDate, "hot.json")?.platforms : platforms;
        if (!sourceNews || !sourceHot) throw new Error("补跑时缺少对应日期的新闻或热搜");
        const dl = await generateDaily(sourceNews, sourceHot);
        if (dl) {
          dl.date = boardDate;
          dl.updatedAt = new Date().toISOString();
          dl.fingerprint = late ? digestFingerprint(sourceNews, sourceHot) : fp;
          dl.stale = false;
          writeFileSync(join(DATA_DIR, "daily.json"), JSON.stringify(dl, null, 2));
          log(`每日总榜已生成 (${dl.items.length} 个事件)`);
        } else if (oldDaily && oldDaily.items?.length) {
          oldDaily.stale = true;
          writeFileSync(join(DATA_DIR, "daily.json"), JSON.stringify(oldDaily, null, 2));
          warn("每日总榜未生成(无 key), 保留旧版并标注");
        }
      } catch (e) {
        warn(`每日总榜生成失败: ${e.message}`);
        if (oldDaily && oldDaily.items?.length) {
          oldDaily.stale = true;
          writeFileSync(join(DATA_DIR, "daily.json"), JSON.stringify(oldDaily, null, 2));
        }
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
        warn(`周榜生成失败: ${e.message}`);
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
        warn(`月榜生成失败: ${e.message}`);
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
        warn(`事件脉络生成失败: ${e.message}`);
        if (oldThreads && oldThreads.threads?.length) {
          oldThreads.stale = true;
          writeFileSync(join(DATA_DIR, "threads.json"), JSON.stringify(oldThreads, null, 2));
        }
      }
    }
  } else {
    log(`当前北京时间 ${bjHour} 点, 不在夜间流程窗口(22:00-次日01:59; FORCE_NIGHTLY=true 可强制)`);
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
      warn(`GitHub 热门抓取失败: ${e.message}`);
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
    warn(`DSH 插件榜抓取失败: ${e.message}`);
  }
  const oldAi = readJson("airank.json");
  if (oldAi && oldAi.schemaVersion === AIRANK_VERSION && oldAi.date === today && !oldAi.stale) {
    log("AI 榜今日已抓取, 跳过");
  } else {
    try {
      const ai = await fetchAiRank();
      ai.schemaVersion = AIRANK_VERSION;
      ai.date = today;
      ai.updatedAt = new Date().toISOString();
      ai.stale = false;
      writeFileSync(join(DATA_DIR, "airank.json"), JSON.stringify(ai, null, 2));
      log(`AI 榜已更新 (文本 ${(ai.text && ai.text.items && ai.text.items.length) || 0}, 图像 ${(ai.image && ai.image.items && ai.image.items.length) || 0}, LiveBench ${(ai.livebench && ai.livebench.items && ai.livebench.items.length) || 0})`);
    } catch (e) {
      warn(`AI 榜抓取失败: ${e.message}`);
      if (oldAi && oldAi.text) {
        oldAi.stale = true;
        writeFileSync(join(DATA_DIR, "airank.json"), JSON.stringify(oldAi, null, 2));
      }
    }
  }

  log("== Steam 游戏 ==");
  try {
    const oldSteam = readJson("steam.json");
    const steam = await fetchSteam();
    if (steam.specials.length || steam.newReleases.length) {
      if (oldSteam && oldSteam.fp === fp && oldSteam.brief) {
        steam.brief = oldSteam.brief;
      } else {
        steam.brief = await generateGameBrief(categories, steam);
      }
      steam.fp = fp;
      writeFileSync(join(DATA_DIR, "steam.json"), JSON.stringify(steam, null, 2));
      log(`Steam 数据已更新 (特价 ${steam.specials.length}, 新品 ${steam.newReleases.length}, 即将推出 ${steam.comingSoon.length}, 简报 ${(steam.brief && steam.brief.items && steam.brief.items.length) || 0} 条)`);
    } else if (oldSteam && oldSteam.specials?.length) {
      oldSteam.stale = true;
      writeFileSync(join(DATA_DIR, "steam.json"), JSON.stringify(oldSteam, null, 2));
      warn("Steam 抓取为空, 沿用旧数据并标注");
    }
  } catch (e) {
    warn(`Steam 抓取失败: ${e.message}`);
  }

  writeFileSync(join(DATA_DIR, "meta.json"), JSON.stringify(meta, null, 2));
  writeFileSync(join(DATA_DIR, "news.json"), JSON.stringify(snapshots["news.json"], null, 2));
  writeFileSync(join(DATA_DIR, "weather.json"), JSON.stringify(weather, null, 2));
  writeFileSync(join(DATA_DIR, "hot.json"), JSON.stringify(snapshots["hot.json"], null, 2));

  log(`完成, 耗时 ${((Date.now() - t0) / 1000).toFixed(1)}s: 新闻 ${newsCount} 条, 热搜 ${meta.hotPlatforms} 平台, 天气 ${weather.cities.length} 城`);
}

main().catch((e) => {
  console.error("[fetch:error]", e);
  process.exit(1);
});
