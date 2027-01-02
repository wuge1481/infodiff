// 新番时间线：季度番表（AniList）与每周放送日（AniList 下一话时间 + Bangumi 中文周表）。
// 下一话换算为北京时间，中文周表保留来源星期。页面只做索引，跳转来源站查看详情。
import { chip, esc, external, icon, matches, safeUrl, stamp } from './ui.js?v=55';
import {readScores,scoreLinks,scoreView,rankScores} from './anime-scores.js?v=55';

const DAYS = ['', '周一', '周二', '周三', '周四', '周五', '周六', '周日'];
const GENRES = {
  Action:'动作', Adventure:'冒险', Comedy:'喜剧', Drama:'剧情', Ecchi:'情色', Fantasy:'奇幻', Horror:'恐怖',
  'Mahou Shoujo':'魔法少女', Mecha:'机甲', Music:'音乐', Mystery:'悬疑', Psychological:'心理', Romance:'恋爱',
  'Sci-Fi':'科幻', 'Slice of Life':'日常', Sports:'运动', Supernatural:'超自然', Thriller:'惊悚',
};
const rows = v => Array.isArray(v) ? v : [];
const bjDate = ms => new Date(ms + 8 * 3600 * 1000);

// 只认仍在未来的放送时间戳。抓取日、首播星期和浏览器本地时区都不能决定“今天”。
function upcoming(next, now, today) {
  const ms = next?.airingAt * 1000;
  if (!Number.isInteger(next?.airingAt) || !(ms > now)) return null;
  const date = bjDate(ms);
  if (!Number.isFinite(date.getTime())) return null;
  const iso = date.toISOString();
  const day = iso.slice(0, 10);
  const weekday = date.getUTCDay() || 7;
  const time = iso.slice(11, 16);
  const text = next.episode ? `${time} · 第 ${next.episode} 话` : time;
  const dateLabel = day.slice(0,4) === today.slice(0,4) ? day.slice(5) : day;
  const label = day === today ? '今天' : `${dateLabel} ${DAYS[weekday]}`;
  return { day, weekday, ms, text, airing: `${label} ${text}` };
}

function poster(url, badges = '') {
  const href = safeUrl(url);
  const image = href.startsWith('https://s4.anilist.co/')
    ? `<img loading="lazy" decoding="async" src="${esc(href)}" alt="" referrerpolicy="no-referrer">` : '';
  return `<span class="anime-poster"><span class="anime-placeholder" aria-hidden="true">${icon('calendar', 20)}</span>${image}${badges}</span>`;
}

// 同名作品不跨季猜测译名，要求原名、完整首播日一致且中文周表中只出现一次。
function chineseTitles(days) {
  const names = new Map();
  for (const it of days.flatMap(d => rows(d.items))) {
    if (!it.name || !it.nameCn || !/^\d{4}-\d\d-\d\d$/.test(it.airDate)) continue;
    const key = `${it.airDate}/${it.name}`;
    names.set(key, names.has(key) ? '' : it.nameCn);
  }
  return names;
}

function quarterCard(it) {
  const href = safeUrl(it.siteUrl);
  const score = it.scores?.find(r=>r.key==='ani'&&!r.stale)?.score.toFixed(1);
  const meta = [it.episodes ? `${it.episodes} 话` : '', it.statusLabel].filter(Boolean).join(' · ');
  const tags = [it.studio, ...it.genreLabels].filter(Boolean).join(' · ');
  const badges = `${it.formatLabel ? `<span class="anime-format">${esc(it.formatLabel)}</span>` : ''}${score ? `<span class="anime-score">★ ${esc(score)}</span>` : ''}`;
  const title = it.nameCn || it.title;
  const sub = it.nameCn ? it.title : it.titleNative;
  const body = `${poster(it.cover, badges)}
    <span class="anime-info">
      <b class="anime-title">${esc(title)}</b>
      ${sub && sub !== title ? `<small class="anime-native">${esc(sub)}</small>` : ''}
      ${it.airing ? `<span class="anime-air">${icon('clock', 12)}${esc(it.airing)}</span>` : ''}
      ${meta ? `<small class="anime-meta">${esc(meta)}</small>` : ''}
      ${tags ? `<small class="anime-studio">${esc(tags)}</small>` : ''}
      ${it.synopsis ? `<span class="anime-desc">${esc(it.synopsis)}</span>` : ''}
    </span>`;
  return `<article class="panel as-card">${href ? external(href, body, 'anime-card') : `<span class="anime-card">${body}</span>`}
    ${scoreLinks(it)}</article>`;
}

function weekItem(it) {
  const scores=it.scores.filter(r=>!r.stale).map(r=>r.label+' '+r.score.toFixed(r.key==='mal'?2:1)+(r.archived?' 档案 '+r.asOf.slice(5):'')).join(' · ');
  const inner = `${poster(it.cover)}<span><b>${esc(it.nameCn || it.title)}</b><small>${esc(it.slot.text)}</small>${scores?`<small>${esc(scores)}</small>`:''}</span>`;
  return `<li>${external(it.siteUrl, inner)}</li>`;
}

function bangumiItem(it) {
  const name = it.nameCn || it.name || '';
  const sub = [
    it.nameCn && it.name && it.name !== it.nameCn ? it.name : '',
    Number.isFinite(it.score) && it.score > 0 && it.score<=10 ? `★ ${it.score.toFixed(1)}${it.votes?' · '+it.votes+' 人评分':''}` : '',
    Number.isFinite(it.doing) ? `${it.doing} 人在看` : '',
  ].filter(Boolean).join(' · ');
  const inner = `<span><b>${esc(name)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span>`;
  return `<li>${external(it.url, inner)}</li>`;
}

function dayColumn(label, items, renderItem, today = false, limit = items.length) {
  const rest = items.slice(limit);
  const more = rest.length
    ? `<details class="anime-more"><summary>展开其余 ${rest.length} 部</summary><ul>${rest.map(renderItem).join('')}</ul></details>` : '';
  return `<div class="anime-day${today ? ' today' : ''}">
    <h3>${esc(label)}${today ? '<small class="anime-today">今天</small>' : ''}<small>${items.length} 部</small></h3>
    <ul>${items.slice(0, limit).map(renderItem).join('')}</ul>${more}
  </div>`;
}

function nextDays(items, today) {
  const dates = new Map();
  for (const it of items.sort((a,b) => a.slot.ms - b.slot.ms)) {
    const key = it.slot.day;
    if (!dates.has(key)) dates.set(key, []);
    dates.get(key).push(it);
  }
  return [...dates].map(([day, list]) =>
    dayColumn(`${day} ${DAYS[list[0].slot.weekday]}`, list, weekItem, day === today)).join('');
}

function quarterSection(q, open, filtered) {
  const meta = [q.stale ? '沿用旧版' : '', filtered ? `匹配 ${q.items.length} / ${q.total}` : `${q.total} 部`].filter(Boolean).join(' · ');
  return `<details class="anime-quarter panel"${open ? ' open' : ''}>
    <summary><span class="anime-qtitle">${esc(q.title || q.label || q.key || '')}</span><small>${esc(meta)}</small>${icon('down', 16)}</summary>
    ${q.total ? `<div class="anime-grid">${q.items.map(quarterCard).join('')}</div>` : '<p class="note anime-quarter-note">该季度暂时没有数据，下次更新会重试。</p>'}
  </details>`;
}

export function renderAnime(data, state, empty, now = Date.now()) {
  data ??= {};
  const today = bjDate(now).toISOString().slice(0,10);
  const bangumi = data.bangumi || {};
  const days = rows(bangumi.days);
  const names = chineseTitles(days);
  const { query = '', filter = 'all', group } = state;
  const activeDay = group!=='ratings'&&/^[1-7]$/.test(filter) ? Number(filter) : 0;
  const filtered = activeDay || query.trim();
  const updated = stamp(data.updatedAt);
  const header = `<h1>新番时间线</h1>
    <p class="anime-lead">日本新番与放送安排${updated ? ` · ${esc(updated)} 更新` : ''} · 北京时间</p>`;

  const catalog = new Map();
  const quarters = rows(data.quarters).map(q => {
    const source = rows(q.items).map(it=>({...it,quarter:q.key,old:!!q.stale,checked:q.checked||(!q.stale?data.today:'')}));
    for (const it of source) if (!q.stale || !catalog.has(it.id)) catalog.set(it.id, it);
    return { ...q, total: source.length, items: source.map(it => prepare(it, it.next)).filter(match) };
  });
  function prepare(it, next) {
    const slot = upcoming(next, now, today);
    const airing = slot?.airing || (it.start ? `${it.start} 开播` : '');
    const genreLabels = rows(it.genres).map(g => Object.hasOwn(GENRES,g) ? GENRES[g] : g);
    const scores=readScores(it,data.ratings?.entries?.[it.id],data.today||today);
    const nameCn=scores.find(r=>r.key==='bgm')?.name||names.get(`${it.start}/${it.titleNative}`);
    return { ...it, nameCn, scores, genreLabels, slot, airing };
  }
  function match(it) {
    return (!activeDay || it.slot?.weekday === activeDay) &&
      matches(query, it.nameCn, it.title, it.titleNative, it.titleEn, it.airing, it.slot?.day, it.studio,
        it.genres, it.genreLabels, it.statusLabel, it.formatLabel);
  }
  // 兼容旧快照里沿用季度未进入周表的情况，同一作品只展示一次。
  const schedule = new Map(rows(data.week?.days).flatMap(d => rows(d.items)).map(it => [it.id, prepare(it, it)]));
  for (const it of catalog.values()) if (it.next) schedule.set(it.id, prepare(it, it.next));
  const next = [...schedule.values()].filter(it => it.slot && match(it));
  const bgm = days.filter(d => !activeDay || Number(d.weekday) === activeDay)
    .map(d => ({ ...d, items: rows(d.items).filter(it => matches(query, it.name, it.nameCn, it.airDate)) }))
    .filter(d => d.items.length);
  const total = list => list.reduce((n, d) => n + d.items.length, 0);
  const qCount = total(quarters);
  const bCount = total(bgm);
  const hasQuarters = catalog.size > 0;
  const hasBgm = days.some(d => rows(d.items).length);
  if (!hasQuarters && !schedule.size && !hasBgm) {
    return `${header}<div class="panel empty">新番数据暂时不可用<button class="more" data-retry>重新加载</button></div>`;
  }
  const shows=[...catalog.values()].map(it=>prepare(it,it.next));
  const board=group==='ratings'?scoreView(shows,quarters,state,match,poster,data):null;
  const views = [['quarter','季度番表',qCount], ['ratings','口碑榜',board?.count??rankScores(shows).length], ['next','下一话',next.length], ['bangumi','中文周表',bCount]];
  const current = views.some(([key]) => group === key) ? group : views.find(([key, , count]) => key!=='ratings'&&count)?.[0] || 'quarter';
  const filters = ['全部', ...DAYS.slice(1)].map((label,i) => chip('filter', i || 'all', label, activeDay === i));
  const degraded = [];
  if (rows(data.sources).some(s => s.id === 'anilist' && s.status !== 'ok')) degraded.push('AniList 部分季度沿用旧版或暂缺');
  if (bangumi.status === 'stale') degraded.push('Bangumi 沿用上次中文周表');
  if (!hasBgm) degraded.push('Bangumi 中文周表暂不可用');

  let content;
  if (board) {
    content=board.html;
  } else if (current === 'quarter') {
    const focus = quarters.find(q => q.key === data.focusKey && q.total) || quarters.find(q => q.total);
    content = filtered && !qCount ? empty() : quarters.filter(q => !filtered || q.items.length)
      .map(q => quarterSection(q, filtered || q === focus, filtered)).join('');
    if (!hasQuarters) content = '<p class="note">季度番表暂不可用。</p>';
  } else {
    const isNext = current === 'next';
    const columns = isNext ? nextDays(next, today) : bgm.map(d =>
      dayColumn(DAYS[d.weekday], d.items, bangumiItem, false, query.trim() ? d.items.length : 12)).join('');
    const heading = isNext ? '下一话放送' : 'Bangumi 中文周表';
    const info = isNext ? 'AniList · 按北京时间排序，仅显示尚未播出的下一话' : '按番组计划原站星期展示，实际播出日可能不同';
    const missing = isNext ? '暂无已公布的后续放送时刻。' : '中文周表暂不可用。';
    content = `<section class="anime-weekly${isNext ? '' : ' anime-bangumi'}">
      <h2>${icon('calendar', 20)}${heading}<small>${info}</small></h2>
      ${columns ? `<div class="anime-days">${columns}</div>` : filtered && (isNext || hasBgm) ? empty() : `<p class="note">${missing}</p>`}
    </section>`;
  }
  const sources = rows(data.sources).map(s => external(s.home, esc(s.name || s.id || '来源'), 'anime-src')).join(' · ');
  return `${header}
    ${degraded.length ? `<p class="note anime-warn">${esc(degraded.join(' · '))}</p>` : ''}
    <nav class="chips anime-views" aria-label="选择番表" role="group">
      ${views.map(([key,label,count]) => chip('group', key, `${label} ${count}`, current === key)).join('')}
    </nav>
    ${board?'':`<nav class="chips anime-filters" aria-label="按放送日筛选" role="group">${filters.join('')}</nav>`}
    ${current === 'quarter' ? '<p class="anime-stats">AniList 每季热度前 50 部 · 选择星期仅显示已公布下一话时刻的作品</p>' : ''}
    ${content}
    <p class="anime-sources">数据来自 ${sources || 'AniList · Bangumi 番组计划'}<br>部分中文译名来自 Bangumi。跨站编号参考 ${external('https://github.com/bangumi-data/bangumi-data','bangumi-data 贡献者','anime-src')}（${external('https://creativecommons.org/licenses/by/4.0/','CC BY 4.0','anime-src')}），本站按首播日核对。放送安排以官方公告为准。</p>`;
}
