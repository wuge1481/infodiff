// 新番时间线：季度番表（AniList）与每周放送日（AniList 下一话时间 + Bangumi 中文周表）。
// 所有放送时间均已按北京时间换算；数据来自公开接口，页面只做索引，跳转来源站查看详情。
import { chip, esc, external, icon, matches, safeUrl, stamp } from './ui.js?v=25';

const DAYS = ['', '周一', '周二', '周三', '周四', '周五', '周六', '周日'];

function rows(v) {
  return Array.isArray(v) ? v : [];
}

// 封面只允许 https 链接，避免混合内容与异常协议。
function coverOf(url) {
  const href = safeUrl(url);
  return href.startsWith('https://') ? href : '';
}

// 北京时间日历日的星期（1 周一 … 7 周日）。
function weekdayOf(ymd) {
  if (!/^\d{4}-\d\d-\d\d$/.test(ymd || '')) return 0;
  const js = new Date(`${ymd}T00:00:00Z`).getUTCDay();
  return js === 0 ? 7 : js;
}

function imageTag(url) {
  const cover = coverOf(url);
  return cover
    ? `<img loading="lazy" decoding="async" src="${esc(cover)}" alt="" referrerpolicy="no-referrer">`
    : '';
}

function quarterCard(it) {
  const href = safeUrl(it.siteUrl);
  const score = Number.isFinite(it.score) && it.score > 0 ? (it.score / 10).toFixed(1) : '';
  const meta = [it.formatLabel, it.episodes ? `${it.episodes} 话` : '', it.statusLabel].filter(Boolean).join(' · ');
  const tags = [it.studio, ...rows(it.genres).slice(0, 3)].filter(Boolean).join(' · ');
  const body = `<span class="anime-poster">${imageTag(it.cover)}${it.formatLabel ? `<span class="anime-format">${esc(it.formatLabel)}</span>` : ''}${score ? `<span class="anime-score">★ ${esc(score)}</span>` : ''}</span>
    <span class="anime-info">
      <b class="anime-title">${esc(it.title)}</b>
      ${it.titleNative && it.titleNative !== it.title ? `<small class="anime-native">${esc(it.titleNative)}</small>` : ''}
      ${it.airing ? `<span class="anime-air">${icon('clock', 12)}${esc(it.airing)}</span>` : ''}
      ${meta ? `<small class="anime-meta">${esc(meta)}</small>` : ''}
      ${tags ? `<small class="anime-studio">${esc(tags)}</small>` : ''}
      ${it.synopsis ? `<span class="anime-desc">${esc(it.synopsis)}</span>` : ''}
    </span>`;
  return href ? external(href, body, 'panel anime-card') : `<span class="panel anime-card">${body}</span>`;
}

function weekItem(it) {
  const href = safeUrl(it.siteUrl);
  const inner = `${imageTag(it.cover)}<span><b>${esc(it.title)}</b><small>${esc(it.text || '')}</small></span>`;
  return `<li>${href ? external(href, inner) : inner}</li>`;
}

function bangumiItem(it) {
  const href = safeUrl(it.url);
  const name = it.nameCn || it.name || '';
  const sub = [
    it.nameCn && it.name && it.name !== it.nameCn ? it.name : '',
    Number.isFinite(it.score) && it.score > 0 ? `★ ${it.score.toFixed(1)}` : '',
    Number.isFinite(it.doing) ? `${it.doing} 人在看` : '',
  ].filter(Boolean).join(' · ');
  const inner = `<span><b>${esc(name)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span>`;
  return `<li>${href ? external(href, inner) : inner}</li>`;
}

function dayHead(day, todayIdx, count) {
  const n = Number(day.weekday);
  const today = n === todayIdx;
  return `<h3>${esc(DAYS[n] || day.label || '')}${today ? '<small class="anime-today">今天</small>' : ''}<small>${count} 部</small></h3>`;
}

function weekColumn(day, todayIdx, query) {
  const items = rows(day.items).filter(it => matches(query, it.title, it.titleNative, it.text));
  if (!items.length) return '';
  const today = Number(day.weekday) === todayIdx;
  return `<div class="anime-day${today ? ' today' : ''}">
    ${dayHead(day, todayIdx, items.length)}
    <ul>${items.map(weekItem).join('')}</ul>
  </div>`;
}

function bangumiColumn(day, todayIdx, query) {
  const items = rows(day.items).filter(it => matches(query, it.name, it.nameCn, it.airDate));
  if (!items.length) return '';
  const LIMIT = 12;
  const searching = query.trim().length > 0;
  const head = searching ? items : items.slice(0, LIMIT);
  const rest = searching ? [] : items.slice(LIMIT);
  const today = Number(day.weekday) === todayIdx;
  const more = rest.length
    ? `<details class="anime-more"><summary>展开其余 ${rest.length} 部</summary><ul>${rest.map(bangumiItem).join('')}</ul></details>`
    : '';
  return `<div class="anime-day${today ? ' today' : ''}">
    ${dayHead(day, todayIdx, items.length)}
    <ul>${head.map(bangumiItem).join('')}</ul>${more}
  </div>`;
}

function dayColumns(days, item, todayIdx, query, activeDay) {
  const html = days
    .filter(d => activeDay === 'all' || String(d.weekday) === activeDay)
    .map(d => item(d, todayIdx, query))
    .filter(Boolean)
    .join('');
  return html || `<p class="note">当前筛选下没有匹配的放送。</p>`;
}

function quarterSection(q, focusKey, query, activeDay, empty) {
  const all = rows(q.items);
  const searching = query.trim().length > 0;
  const items = all.filter(it => {
    if (activeDay !== 'all' && String(it.weekday) !== activeDay) return false;
    return matches(query, it.title, it.titleNative, it.titleEn, it.airing, it.studio, it.genres, it.statusLabel, it.formatLabel);
  });
  const open = q.key === focusKey || activeDay !== 'all' || searching;
  const meta = [
    q.stale ? '本轮沿用旧版' : '',
    q.error && !all.length ? '本轮抓取失败' : '',
    (activeDay !== 'all' || searching) && all.length ? `匹配 ${items.length} / ${all.length}` : '',
  ].filter(Boolean).join(' · ');
  let content;
  if (!all.length) content = '<p class="note anime-quarter-note">该季度本轮没有取到数据，下一次更新会重试。</p>';
  else if (!items.length) content = empty();
  else content = `<div class="anime-grid">${items.map(quarterCard).join('')}</div>`;
  return `<details class="anime-quarter panel"${open ? ' open' : ''}>
    <summary><span class="anime-qtitle">${esc(q.title || q.label || q.key || '')}</span><small>${all.length} 部${meta ? ` · ${esc(meta)}` : ''}</small>${icon('down', 16)}</summary>
    ${content}
  </details>`;
}

export function renderAnime(data, state, empty) {
  data ??= {};
  const quarters = rows(data.quarters);
  const weekDays = rows(data.week?.days);
  const bangumi = data.bangumi && typeof data.bangumi === 'object' ? data.bangumi : { status: 'error', days: [] };
  const bDays = rows(bangumi.days);
  const { query = '', filter = 'all' } = state;
  const activeDay = /^[1-7]$/.test(filter) ? filter : 'all';
  const todayIdx = weekdayOf(data.today);
  const searching = query.trim().length > 0;
  const totalQ = quarters.reduce((n, q) => n + rows(q.items).length, 0);
  const weekCount = weekDays.reduce((n, d) => n + rows(d.items).length, 0);
  const bCount = bDays.reduce((n, d) => n + rows(d.items).length, 0);
  const updated = stamp(data.updatedAt);

  const degraded = [];
  if (rows(data.sources).some(s => s.id === 'anilist' && s.status !== 'ok')) degraded.push('AniList 本轮部分季度抓取失败，失败季度沿用上一版或暂缺');
  if (bangumi.status === 'stale') degraded.push('Bangumi 本轮抓取失败，沿用上一版中文周表');

  const filters = [['all', '全部']].concat(DAYS.slice(1).map((label, i) => [String(i + 1), label]));
  const header = `<h1>新番时间线</h1>
    <p class="anime-lead">日本新番季度表与每周放送日${updated ? ` · ${esc(updated)} 更新` : ''} · 时间为北京时间。</p>`;

  if (!totalQ && !weekCount && !bCount) {
    return `${header}<div class="panel empty">新番数据暂时不可用<button class="more" data-retry>重新加载</button></div>`;
  }

  const quarterHtml = quarters.length
    ? quarters.map(q => quarterSection(q, data.focusKey, query, activeDay, empty)).join('')
    : '<div class="panel empty">季度番表暂时不可用<button class="more" data-retry>重新加载</button></div>';

  const weekHtml = weekCount
    ? `<section class="anime-weekly">
        <h2>${icon('calendar', 20)}每周放送日<small>AniList · 下一话时间（北京时间）</small></h2>
        <div class="anime-days">${dayColumns(weekDays, weekColumn, todayIdx, query, activeDay)}</div>
      </section>`
    : '';

  const bangumiHtml = `<section class="anime-weekly anime-bangumi">
      <h2>${icon('calendar', 20)}Bangumi 中文周表<small>番组计划 · ${bangumi.status === 'ok' ? '每日更新' : bangumi.status === 'stale' ? '沿用上一版' : '本轮不可用'}</small></h2>
      ${bDays.length
        ? `<div class="anime-days">${dayColumns(bDays, bangumiColumn, todayIdx, query, activeDay)}</div>`
        : '<p class="note">Bangumi 番组表本轮不可用，下次更新会重试；上面的季度番表与下一话放送时间不受影响。</p>'}
    </section>`;

  const sources = rows(data.sources).map(s => {
    const label = esc(s.name || s.id || '来源');
    return safeUrl(s.home) ? external(s.home, label, 'anime-src') : label;
  }).join(' · ');

  return `${header}
    ${degraded.length ? `<p class="note anime-warn">${esc(degraded.join(' · '))}</p>` : ''}
    <nav class="chips game-filters" aria-label="按放送日筛选" role="group">
      ${filters.map(([key, label]) => chip('filter', key, label, activeDay === key)).join('')}
    </nav>
    <p class="anime-stats">季度番表 ${totalQ} 部（上一季 / 本季 / 下一季）· 下一话放送 ${weekCount} 部 · Bangumi 中文周表 ${bCount} 部${searching && activeDay === 'all' ? '' : ''}</p>
    ${quarterHtml}
    ${weekHtml}
    ${bangumiHtml}
    <p class="anime-sources">数据来源：${sources || 'AniList · Bangumi 番组计划'}${data.note ? `<br>${esc(data.note)}` : ''}</p>`;
}
