// Steam 游戏板块: 特价 / 新品 / 即将推出 / 我的游戏动态 / AI 游戏简报
import { esc, external, stamp } from './ui.js';

function dealCard(d) {
  return `<a class="deal" href="${esc(d.url)}" target="_blank" rel="noopener noreferrer">
    ${d.image ? `<img loading="lazy" src="${esc(d.image)}" alt="">` : ''}
    <div class="deal-info">
      <b>${esc(d.name)}</b>
      <span class="deal-prices">
        ${d.discount != null ? `<span class="off">-${esc(d.discount)}%</span>` : ''}
        ${d.price != null ? `<span class="price">¥${esc(d.price)}</span>` : ''}
        ${d.original && d.original > (d.price || 0) ? `<s>¥${esc(d.original)}</s>` : ''}
      </span>
    </div>
  </a>`;
}

function listRow(x) {
  return `<li>${external(x.url, esc(x.name))}
    ${x.release ? `<small>${esc(x.release)}</small>` : ''}
    ${x.price != null ? `<small>¥${esc(x.price)}</small>` : ''}</li>`;
}

export function renderSteam(data, state, empty) {
  if (!data || (!data.specials?.length && !data.newReleases?.length && !data.comingSoon?.length)) {
    return `<h1>🎮 游戏</h1><p class="note">每日抓取 Steam 特价、新品与即将推出。${data?.note ? esc(data.note) : ''}</p>${empty('暂无数据')}`;
  }
  const brief = data.brief?.items?.length
    ? `<section class="panel block"><h2>🎮 今日游戏简报 <small>AI 整理</small></h2>
      ${data.brief.summary ? `<p>${esc(data.brief.summary)}</p>` : ''}
      ${data.brief.items.map(it => `<article class="story panel">
        <div class="story-head"><h3>${esc(it.category)} · ${esc(it.topic)}</h3></div>
        <p>${esc(it.overview)}</p>
        ${it.sources?.length ? `<details class="sources"><summary>${it.sources.length} 条来源</summary>
          <div class="source-list">${it.sources.map(s => external(s.url, `<b>${esc(s.source)}</b>${esc(s.title)}`)).join('')}</div></details>` : ''}
      </article>`).join('')}</section>`
    : '';
  const deals = data.specials?.length
    ? `<section class="panel block"><h2>🔥 今日特价 <small>国区 ¥</small></h2>
      <div class="deal-grid">${data.specials.slice(0, 18).map(dealCard).join('')}</div></section>`
    : '';
  const fresh = data.newReleases?.length
    ? `<section class="panel block"><h2>🆕 新品推出</h2><ul class="hot-list">${data.newReleases.slice(0, 12).map(listRow).join('')}</ul></section>`
    : '';
  const soon = data.comingSoon?.length
    ? `<section class="panel block"><h2>⏳ 即将推出</h2><ul class="hot-list">${data.comingSoon.slice(0, 12).map(listRow).join('')}</ul></section>`
    : '';
  const mine = data.myGames?.games?.length
    ? `<section class="panel block"><h2>🎯 我的游戏动态</h2>
      ${data.myGames.games.map(g => `<div class="panel project">
        <h3>${esc(g.name)}</h3>
        <div class="tags"><small>已玩 ${esc(g.playtime)} 小时</small></div>
        ${g.news.length ? `<ul class="hot-list compact">${g.news.map(n => `<li>${external(n.url, esc(n.title))}<small>${esc(n.date)}</small></li>`).join('')}</ul>` : '<p class="note">近期无官方动态</p>'}
      </div>`).join('')}</section>`
    : (data.myGames?.error ? `<section class="panel block"><h2>🎯 我的游戏</h2><p class="note">读取失败: ${esc(data.myGames.error)}。请确认 Steam 资料为公开、STEAM_ID 正确。</p></section>` : '');
  return `<h1>🎮 游戏</h1>
    <p class="note">${esc(stamp(data.updatedAt))} 更新 · 价格为国区人民币${data.note ? ` · ${esc(data.note)}` : ''}${data.stale ? ' · 沿用旧版' : ''}</p>
    ${brief}${deals}${fresh}${soon}${mine}
    <p class="note">数据来自 Steam 官方公开接口;简报由 AI 基于游戏新闻与特价整理, 每条附来源链接。</p>`;
}
