// 新番时间线：AniList（季度新番 + 下一话放送时刻）与 Bangumi 番组计划（中文周表）。
// 只读公开接口；某个来源失败时沿用上一版并标记 stale，不编造数据。
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { countRatings,collectRatings } from './anime-ratings.mjs';

const DIR = dirname(fileURLToPath(import.meta.url));
const OUT = join(DIR, 'site', 'data', 'anime.json');
const UA = 'wuge1481/infodiff (+https://github.com/wuge1481/infodiff)';
const SEASON_CN = { WINTER: '冬季', SPRING: '春季', SUMMER: '夏季', FALL: '秋季' };
const SEASON_MONTH = { WINTER: 1, SPRING: 4, SUMMER: 7, FALL: 10 };
const SEASON_ORDER = ['WINTER', 'SPRING', 'SUMMER', 'FALL'];
const DAYS = ['', '周一', '周二', '周三', '周四', '周五', '周六', '周日'];
const FORMAT = { TV: 'TV', TV_SHORT: 'TV 短篇', ONA: '网络动画', OVA: 'OVA', MOVIE: '剧场版', SPECIAL: '特别篇', MUSIC: '音乐' };
const STATUS = { RELEASING: '连载中', FINISHED: '已完结', NOT_YET_RELEASED: '未开播', CANCELLED: '已取消', HIATUS: '休载' };

const log = (...a) => console.log('[anime]', ...a);
const timeout = (ms = 25000) => AbortSignal.timeout(ms);
const pad = n => String(n).padStart(2, '0');
const sleep = ms => new Promise(res => setTimeout(res, ms));

function previous() {
  try { return JSON.parse(readFileSync(OUT, 'utf8')); } catch { return null; }
}

// —— 北京时间日期工具 ——
function bjParts(date = new Date()) {
  const t = new Date(date.getTime() + 8 * 3600 * 1000);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
}
const ymd = ({ y, m, d }) => `${y}-${pad(m)}-${pad(d)}`;
function weekdayOf(ymdStr) {
  const [y, m, d] = ymdStr.split('-').map(Number);
  return ((new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7) + 1;
}
function seasonOf({ y, m }) {
  return [m <= 3 ? 'WINTER' : m <= 6 ? 'SPRING' : m <= 9 ? 'SUMMER' : 'FALL', y];
}
function shiftSeason(season, year, n) {
  const idx = year * 4 + SEASON_ORDER.indexOf(season) + n;
  const y = Math.floor(idx / 4);
  return [SEASON_ORDER[idx - y * 4], y];
}
function dateText(o) {
  // AniList 的 FuzzyDate 可能只精确到年或月，不能擅自补到元旦或月初。
  if (!Number.isInteger(o?.year) || o.year < 1000 || o.year > 9999) return '';
  if (!Number.isInteger(o.month) || o.month < 1 || o.month > 12) return String(o.year);
  const month = `${o.year}-${pad(o.month)}`;
  const lastDay = new Date(Date.UTC(o.year, o.month, 0)).getUTCDate();
  return Number.isInteger(o.day) && o.day > 0 && o.day <= lastDay ? `${month}-${pad(o.day)}` : month;
}
function isUpcoming(ep) {
  return Number.isInteger(ep?.airingAt) && ep.airingAt * 1000 > Date.now()
    && (ep.airingAt + 8 * 3600) * 1000 < Date.UTC(10000, 0, 1)
    && Number.isInteger(ep.episode) && ep.episode > 0;
}
const bjTime = sec => {
  const s = new Date((sec + 8 * 3600) * 1000).toISOString();
  return `${s.slice(5, 10)} ${s.slice(11, 16)}`;
};
const bjWeekdayOfEpoch = sec => weekdayOf(new Date((sec + 8 * 3600) * 1000).toISOString().slice(0, 10));
const clean = (html, max = 120) => String(html || '')
  .replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, ' ')
  .replace(/&quot;/g, '"').replace(/&#039;|&apos;/g, "'")
  .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&mdash;/g, '—').replace(/&ndash;/g, '–')
  .replace(/\s+/g, ' ').trim().slice(0, max);

// —— AniList：季度番组 ——
const ANILIST_QUERY = `query($season:MediaSeason,$year:Int){Page(page:1,perPage:50){pageInfo{hasNextPage}media(season:$season,seasonYear:$year,type:ANIME,sort:POPULARITY_DESC,isAdult:false){id idMal title{romaji native userPreferred english} coverImage{extraLarge large color} description(asHtml:false) format episodes duration status genres averageScore stats{scoreDistribution{score amount}} popularity startDate{year month day} endDate{year month day} nextAiringEpisode{airingAt episode timeUntilAiring} studios(isMain:true){nodes{name}} siteUrl}}}`;

async function fetchSeason(season, year) {
  let lastError;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const r = await fetch('https://graphql.anilist.co', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'User-Agent': UA },
        body: JSON.stringify({ query: ANILIST_QUERY, variables: { season, year } }),
        signal: timeout(),
      });
      if (r.status === 429 || r.status >= 500) {
        lastError = new Error(`HTTP ${r.status}`);
        await sleep(2500 * (attempt + 1));
        continue;
      }
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const j = await r.json();
      if (j.errors?.length) throw new Error(j.errors[0]?.message || 'GraphQL error');
      const media = j.data?.Page?.media;
      if (!Array.isArray(media)) throw new Error('响应缺少 media');
      const items = media.filter(m => Number.isInteger(m?.id) && m.id > 0).map(mapMedia).filter(it => it.title.trim());
      if (!items.length) throw new Error('季度没有有效条目');
      return items;
    } catch (e) {
      lastError = e;
      if (attempt < 2) await sleep(2000 * (attempt + 1));
    }
  }
  throw lastError || new Error('AniList 请求失败');
}

function mapMedia(m) {
  const next = isUpcoming(m.nextAiringEpisode) ? m.nextAiringEpisode : null;
  const start = dateText(m.startDate);
  const end = dateText(m.endDate);
  const weekday = next ? bjWeekdayOfEpoch(next.airingAt) : null;
  const title = m.title?.userPreferred || m.title?.native || m.title?.romaji || m.title?.english || '';
  let airing = '';
  if (next) airing = `${DAYS[weekday]} · ${bjTime(next.airingAt)} · 第 ${next.episode} 话`;
  else if (start) airing = `${start} 开播`;
  const item = {
    id: m.id,
    idMal: m.idMal ?? null,
    title,
    titleNative: m.title?.native || '',
    titleEn: m.title?.english || '',
    cover: m.coverImage?.extraLarge || m.coverImage?.large || '',
    color: m.coverImage?.color || '',
    score: Number.isFinite(m.averageScore)&&m.averageScore>0&&m.averageScore<=100 ? m.averageScore : null,
    votes: countRatings(m.stats?.scoreDistribution),
    popularity: Number.isFinite(m.popularity) ? m.popularity : null,
    format: m.format || '',
    formatLabel: FORMAT[m.format] || m.format || '',
    episodes: Number.isFinite(m.episodes) ? m.episodes : null,
    duration: Number.isFinite(m.duration) ? m.duration : null,
    status: m.status || '',
    statusLabel: STATUS[m.status] || m.status || '',
    start,
    end,
    weekday,
    airing,
    studio: (m.studios?.nodes || []).map(n => n.name).filter(Boolean).slice(0, 2).join(' / '),
    genres: Array.isArray(m.genres) ? m.genres.slice(0, 4) : [],
    synopsis: clean(m.description, 120),
    siteUrl: m.siteUrl || `https://anilist.co/anime/${m.id}`,
  };
  if (next) item.next = { airingAt: next.airingAt, episode: next.episode, weekday, text: bjTime(next.airingAt) };
  return item;
}

// —— Bangumi 番组计划：中文周表 ——
async function fetchBangumi() {
  // v0 没有 /v0/calendar（会 404）；每日放送周表仍为旧版 GET /calendar，返回 {weekday:{id,cn,...}, items:[...]} 数组。
  const r = await fetch('https://api.bgm.tv/calendar', {
    headers: { 'User-Agent': UA, Accept: 'application/json' },
    signal: timeout(),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const arr = await r.json();
  if (!Array.isArray(arr)) throw new Error('响应格式异常');
  const days = arr.map(day => ({
    weekday: Number(day.weekday?.id) || 0,
    items: (day.items || [])
      .filter(it => Number.isInteger(it?.id) && it.id > 0 && !it.nsfw && (it.name_cn || it.name) && (it.type == null || it.type === 2))
      .map(it => ({
        id: it.id,
        name: it.name || '',
        nameCn: it.name_cn || '',
        cover: it.images?.common || it.images?.medium || it.images?.small || '',
        score: Number.isFinite(it.rating?.score) ? it.rating.score : null,
        votes: Number.isSafeInteger(it.rating?.total)&&it.rating.total>0 ? it.rating.total : null,
        rank: Number.isFinite(it.rating?.rank) ? it.rating.rank : null,
        airDate: it.air_date || '',
        url: `https://bgm.tv/subject/${it.id}`,
        doing: Number.isFinite(it.collection?.doing) ? it.collection.doing : null,
      }))
      .sort((a, b) => (b.doing ?? 0) - (a.doing ?? 0)),
  })).filter(d => d.weekday >= 1 && d.weekday <= 7).sort((a, b) => a.weekday - b.weekday);
  if (!days.some(d => d.items.length)) throw new Error('返回空日历');
  return days;
}

const prev = previous();
const now = bjParts();
const [curSeason, curYear] = seasonOf(now);
const [prevSeason, prevYear] = shiftSeason(curSeason, curYear, -1);
const [nextSeason, nextYear] = shiftSeason(curSeason, curYear, 1);
const focusIsNext = now.m % 3 === 0 && now.d >= 15;
const focusKey = focusIsNext ? `${nextYear}-${nextSeason}` : `${curYear}-${curSeason}`;
const plan = [[prevSeason, prevYear], [curSeason, curYear], [nextSeason, nextYear]];

const quarters = [];
let anilistOk = 0;
for (const [season, year] of plan) {
  const key = `${year}-${season}`;
  try {
    const items = await fetchSeason(season, year);
    quarters.push({
      key, season, year, checked:ymd(now),
      label: `${year}年${SEASON_MONTH[season]}月 · ${SEASON_CN[season]}`,
      title: `${year}年${SEASON_MONTH[season]}月新番`,
      items,
    });
    anilistOk++;
    log(`${year} ${SEASON_CN[season]}（${season}）: ${items.length} 部`);
    await sleep(900);
  } catch (e) {
    const old = prev?.quarters?.find(q => q.key === key);
    if (Array.isArray(old?.items) && old.items.length) {
      const items = old.items.map(({ next, ...it }) => isUpcoming(next)
        ? { ...it, next }
        : { ...it, weekday: null, airing: it.start ? `${it.start} 开播` : '' });
      quarters.push({ ...old, items, stale: true });
      log(`${year} ${SEASON_CN[season]} 失败，沿用旧版：${String(e.message || e)}`);
    } else {
      quarters.push({ key, season, year, label: `${year}年${SEASON_MONTH[season]}月 · ${SEASON_CN[season]}`, title: `${year}年${SEASON_MONTH[season]}月新番`, items: [], error: '季度暂不可用' });
      log(`${year} ${SEASON_CN[season]} 失败：${String(e.message || e)}`);
    }
  }
}

// —— 下一话放送时刻（北京时间，按周几分组） ——
const weekDays = Array.from({ length: 7 }, (_, i) => ({ weekday: i + 1, label: DAYS[i + 1], items: [] }));
// 回退季度中仍有效的下一话也应出现在时间线。跨季度重复时优先使用本轮数据。
const weekMap = new Map();
for (const q of quarters) {
  for (const it of q.items) if (!q.stale || !weekMap.has(it.id)) weekMap.set(it.id, it);
}
for (const it of weekMap.values()) {
  if (!isUpcoming(it.next)) continue;
  weekDays[bjWeekdayOfEpoch(it.next.airingAt) - 1].items.push({
    id: it.id, title: it.title, titleNative: it.titleNative, cover: it.cover, score: it.score,
    episode: it.next.episode, airingAt: it.next.airingAt,
    text: `${bjTime(it.next.airingAt)} · 第 ${it.next.episode} 话`, siteUrl: it.siteUrl, formatLabel: it.formatLabel,
  });
}
for (const d of weekDays) d.items.sort((a, b) => a.airingAt - b.airingAt);

// —— Bangumi 周表（失败沿用旧版） ——
let bangumi;
try {
  const days = await fetchBangumi();
  const count = days.reduce((n, d) => n + d.items.length, 0);
  bangumi = { status: 'ok', days, count };
  log(`Bangumi 番组表：${days.length} 天 / ${count} 部`);
} catch (e) {
  const oldDays = prev?.bangumi?.days;
  if (Array.isArray(oldDays) && oldDays.some(d => d.items?.length)) {
    bangumi = { status: 'stale', days: oldDays, count: oldDays.reduce((n,d) => n + (d.items?.length || 0), 0) };
    log(`Bangumi 失败，沿用旧版：${String(e.message || e)}`);
  } else {
    bangumi = { status: 'error', days: [], count: 0, error: '中文周表暂不可用' };
    log(`Bangumi 失败：${String(e.message || e)}`);
  }
}

const quarterCount = quarters.reduce((n, q) => n + (Array.isArray(q.items) ? q.items.length : 0), 0);
const weekCount = weekDays.reduce((n, d) => n + d.items.length, 0);
const anyData = anilistOk > 0 || bangumi.status === 'ok';
if (!anyData && !quarterCount && !bangumi.days.length) {
  log('没有任何来源可用，保留旧文件');
  process.exit(0);
}

const data = {
  schemaVersion: 1,
  updatedAt: new Date().toISOString(),
  today: ymd(now),
  focusKey,
  quarters,
  week: { days: weekDays },
  bangumi,
  sources: [
    { id: 'anilist', name: 'AniList', home: 'https://anilist.co/', status: anilistOk === plan.length ? 'ok' : anilistOk ? 'partial' : 'stale', count: quarterCount, weekCount },
    { id: 'bangumi', name: 'Bangumi 番组计划', home: 'https://bgm.tv/calendar', status: bangumi.status === 'ok' ? 'ok' : bangumi.status === 'stale' ? 'stale' : 'error', count: bangumi.count },
  ],
  note: '每季收录 AniList 热度前 50 部。下一话时刻已换算为北京时间，中文周表按 Bangumi 原站星期展示。具体安排以官方公告为准。',
};
await collectRatings(data,prev);
for(const src of data.sources.slice(2))log(src.name+' '+src.status+' · '+src.count+' 部');
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(data));
log(`写入 site/data/anime.json：季度 ${quarterCount} 部 / 放送时刻 ${weekCount} 部 / Bangumi ${bangumi.count} 部`);
