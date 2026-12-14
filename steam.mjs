// Steam 是可选信源。商店栏目、游戏库和 AI 简报分别降级。
import { createHash } from "node:crypto";
import { beijingDate } from "./archive.mjs";

const sections = [
  ["specials", "specials", "特价", 30],
  ["newReleases", "new_releases", "新品", 20],
  ["comingSoon", "coming_soon", "即将推出", 20],
];

function releaseText(value) {
  const date = value?.date ?? value;
  if (typeof date === "number" || /^\d{10}(?:\d{3})?$/.test(date)) {
    const n = Number(date);
    return n > 0 ? beijingDate(n < 1e12 ? n * 1000 : n) : "";
  }
  return typeof date === "string" ? date.trim().slice(0, 80) : "";
}

function storeItems(items, field, limit) {
  if (!Array.isArray(items)) return [];
  const games = new Map();
  for (const it of items) {
    const appid = Number(it?.id);
    const name = String(it?.name || "").trim().slice(0, 80);
    if (!Number.isSafeInteger(appid) || appid <= 0 || !name || games.has(appid)) continue;
    const yuan = cents => (!it.currency || it.currency === "CNY") &&
      Number.isSafeInteger(cents) && cents >= 0 ? cents / 100 : null;
    const price = yuan(it.final_price);
    const original = yuan(it.original_price);
    const off = it.discount_percent;
    // 未发行条目的 0 元常是占位值，不能当作免费。
    const free = it.is_free === true;
    const pending = field === "comingSoon" && price === 0 && !free && !(original && off === 100);
    games.set(appid, {
      name, appid, url: `https://store.steampowered.com/app/${appid}/`,
      discount: !pending && Number.isInteger(off) && off > 0 && off <= 100 ? off : null,
      price: pending ? null : price, original,
      ...(free ? {free:true} : {}),
      release: releaseText(it.release_date),
      image: String(it.large_capsule_image || it.capsule_image || ""),
    });
    if (games.size === limit) break;
  }
  return [...games.values()];
}

// 公开 JSON 不存 Steam ID、请求地址或上游异常。切换账号时不沿用前一个账号的结果。
async function ownedGames(read, steamId) {
  if (!steamId) return null;
  try {
    const apiKey = String(process.env.STEAM_API_KEY || "").trim();
    const keyParam = apiKey ? `key=${encodeURIComponent(apiKey)}&` : "";
    const owned = await read(
      `https://api.steampowered.com/IPlayerService/GetOwnedGames/v1/?${keyParam}steamid=${encodeURIComponent(steamId)}&include_appinfo=1&include_played_free_games=1&format=json`,
      { timeoutMs: 30000 }
    );
    const list = owned?.response?.games;
    if (!Array.isArray(list) && owned?.response?.game_count !== 0) throw new Error();
    const top = (list || []).filter(g => Number.isSafeInteger(g?.appid) && g.appid > 0)
      .sort((a,b) => (b.playtime_forever || 0) - (a.playtime_forever || 0)).slice(0,10);
    const games = [];
    for (const g of top) {
      const appid = g.appid;
      let name = g.name;
      if (!name) {
        try {
          const d = await read(`https://store.steampowered.com/api/appdetails?appids=${appid}&filters=basic&cc=cn&l=schinese`, {timeoutMs:20000});
          name = d[appid]?.data?.name;
        } catch { /* 使用应用编号 */ }
      }
      let news = [];
      try {
        const n = await read(`https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid=${appid}&count=3&maxlength=180`, {timeoutMs:20000});
        news = (n.appnews?.newsitems || []).filter(x => x?.title).slice(0,3).map(x => ({
          title: String(x.title).slice(0,120),
          url: String(x.url || `https://store.steampowered.com/news/app/${appid}`),
          date: releaseText(Number(x.date)),
        }));
      } catch { /* 单个游戏动态失败仍保留其余条目 */ }
      games.push({appid, name:String(name || appid).slice(0,80), playtime:+((g.playtime_forever || 0) / 60).toFixed(1), news});
    }
    return {games};
  } catch {
    return {games:[], error:"暂时无法读取游戏库，请检查接口权限和资料可见性"};
  }
}

function gameSources(categories, store) {
  const sources = [];
  for (const cat of categories) {
    for (const sub of cat.subs) {
      if (sub.stale || (sub.id !== "esports" && !/游戏|电竞|新游/.test(sub.name))) continue;
      for (const it of sub.items.slice(0,6)) {
        sources.push({title:it.title, source:`${cat.name}/${sub.name}`, url:it.url});
      }
    }
  }
  for (const [field,,label] of sections) {
    for (const d of (store[field] || []).slice(0,field === "specials" ? 10 : 6)) {
      const known = d.price > 0 || (d.price === 0 && d.original > 0 && d.discount === 100);
      const title = [d.name, d.discount && `降价 ${d.discount}%`,
        d.free ? "免费" : known && `现价 ¥${d.price}`, known && d.original > d.price && `原价 ¥${d.original}`,
        d.release].filter(Boolean).join(" ");
      sources.push({title, source:`Steam ${label}`, url:d.url});
    }
  }
  return sources;
}

async function gameBrief(sources, generate) {
  const index = new Map(sources.map((s,i) => [String(i+1),s]));
  const lines = sources.map((s,i) => `[${i+1}] ${s.source} ${s.title}`);
  const brief = await generate(
    "根据材料写游戏简报，共 3-6 条，仅写有依据的内容。每条包含 topic、category（折扣、新品、动态或瓜）、overview（1-2句）、sources（材料序号数组）。价格按原文引用，不要把降价百分比当成折数，不推测未公布的价格和日期。输出严格 JSON。",
    `今日数据:\n${lines.join("\n")}\n\n输出:{"summary":"游戏圈速览","items":[{"topic":"...","category":"折扣","overview":"...","sources":[1,2]}]}`,
    2500
  );
  const items = (brief.items || []).map(it => ({
    topic:String(it?.topic || "").trim().slice(0,80),
    category:String(it?.category || "动态").slice(0,10),
    overview:String(it?.overview || "").trim().slice(0,220),
    sources:[...new Set((Array.isArray(it?.sources) ? it.sources : [])
      .map(id => index.get(String(id))).filter(Boolean))].slice(0,4),
  })).filter(it => it.topic && it.overview && it.sources.length).slice(0,8);
  return items.length ? {summary:String(brief.summary || "").slice(0,300), items} : null;
}

export async function fetchSteam({read, generate, steamId, categories = [], previous, now = new Date()}) {
  const data = {updatedAt:now.toISOString(), stale:false, brief:null};
  const fresh = {};
  const notes = [];
  let result;
  try {
    result = await read("https://store.steampowered.com/api/featuredcategories/?cc=cn&l=schinese", {
      timeoutMs:30000, headers:{"User-Agent":"infodiff"},
    });
  } catch { /* 各栏目独立回退 */ }
  for (const [field,key,label,limit] of sections) {
    const rows = storeItems(result?.[key]?.items, field, limit);
    if (rows.length) {
      data[field] = fresh[field] = rows;
      continue;
    }
    const old = previous?.[field];
    data[field] = Array.isArray(old) ? old : [];
    if (data[field].length) data.stale = true;
    notes.push(label + (data[field].length ? "沿用旧版" : "暂无数据"));
  }
  const hasFresh = Object.keys(fresh).length > 0;
  if (!hasFresh) data.updatedAt = previous?.updatedAt || null;
  data.myGames = await ownedGames(read, steamId);
  // 只按实际送入模型的当天材料复用。过期的折扣和游戏库都不进入新简报。
  const sources = gameSources(categories, hasFresh ? fresh : data);
  const day = beijingDate(now);
  data.fp = createHash("sha256").update(JSON.stringify([day,sources])).digest("hex").slice(0,16);
  if (previous?.fp === data.fp && previous.brief?.items?.length && beijingDate(previous.updatedAt) === day) {
    data.brief = previous.brief;
  } else if (generate && sources.length >= 5 && hasFresh) {
    try { data.brief = await gameBrief(sources,generate); }
    catch { /* 模型故障不得中断商店数据写入 */ }
    if (!data.brief) notes.push("游戏简报暂不可用");
  }
  data.note = notes.join("，");
  return data;
}
