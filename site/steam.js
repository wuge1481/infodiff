import {sourceBrief} from './steam-facts.js?v=49';
import { chip, esc, external, icon, matches, safeUrl, stamp } from './ui.js?v=49';

// While browsing the public board we only request a yes/no access check.
// The isolated games page is the only place that decrypts the collection.
export function privateEntrance(account){
  let verified=0,known=false,pending;
  return async slot=>{
    if(!slot||!account?.steamState)return;
    const status=account.status();
    if(!status.service||status.paused||status.file||status.expires<=Date.now())return;
    if(Date.now()-verified>30000){
      try{
        pending??=account.steamState();
        known=(await pending).bound;verified=Date.now();
      }catch{known=false}
      finally{pending=null}
    }
    if(!slot.isConnected||!known)return;
    slot.innerHTML=`<a class="panel steam-door" href="./games.html">
      <span>${icon('lock',18)} 我的游戏库</span><small>仅本账号可见</small>${icon('right',18)}
    </a>`;
    slot.hidden=false;
  };
}

// 只用公开字段。旧离线包即便带有个人库，也绝不从这里展示。

const shelves = [
  ['specials', '今日特价', 'flame'],
  ['newReleases', '新品', 'sparkle'],
  ['comingSoon', '即将推出', 'calendar'],
];
const rows = items => Array.isArray(items) ? items.filter(Boolean) : [];

const gamepad = `<svg aria-hidden="true" viewBox="0 0 120 80" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round">
  <path fill="var(--pad)" d="M39 12c-16-6-24 7-28 23L5 59C2 76 17 80 27 68l13-15h40l13 15c10 12 25 8 22-9l-6-24c-4-16-12-29-28-23-14 5-28 5-42 0Z"/>
  <path d="M24 33h18m-9-9v18m23-4h8"/>
  <path stroke-width="7" d="M87 25h.1m-8 8h.1m16 0h.1m-8 8h.1"/>
</svg>`;

function priceText(game) {
  if (game.free === true) return '免费';
  if (Number.isFinite(game.price) && (game.price > 0 ||
      (game.price === 0 && game.original > 0 && game.discount === 100))) return '¥' + game.price;
  // 早期快照里未定价的商品也可能写作 0。
  return '价格待定';
}

function dealCard(game, upcoming) {
  const cover = safeUrl(game.image);
  const image = /^https:\/\/[\w.-]+\.steamstatic\.com\//i.test(cover) ? cover : '';
  const url = safeUrl(game.url);
  const price = priceText(game);
  const reduced = price.startsWith('¥') && Number.isFinite(game.original) && game.original > game.price;
  const discount = reduced && Number.isInteger(game.discount) && game.discount > 0 && game.discount <= 100;
  const release = game.release || (upcoming ? '日期待定' : '');
  const card = `<span class="deal-cover">
      ${gamepad}
      ${image ? `<img loading="lazy" decoding="async" src="${esc(image)}" alt="" referrerpolicy="no-referrer">` : ''}
      ${discount ? `<span class="off">−${game.discount}%</span>` : ''}
    </span>
    <span class="deal-info">
      <b>${esc(game.name)}</b>
      ${release ? `<small>${icon('calendar',13)}${esc(release)}</small>` : ''}
      <span class="deal-prices">
        ${price === '价格待定' ? '<small>价格待定</small>' : `<strong>${esc(price)}</strong>`}
        ${reduced ? `<s>¥${esc(game.original)}</s>` : ''}
        ${url ? icon('arrow',16) : ''}
      </span>
    </span>`;
  return url ? external(url,card,'deal panel') : `<span class="deal panel">${card}</span>`;
}

function briefHtml(brief, query, onlyBrief) {
  const items = rows(brief?.items).filter(it=>matches(query,it.category,it.topic,it.overview,
    rows(it.sources).flatMap(s=>[s.source,s.title])));
  const summary = brief?.summary && matches(query,brief.summary) ? brief.summary : '';
  if (!items.length && !summary) return '';
  const direct=brief.method==='sources';
  const time=direct?stamp(brief.asOf):'';
  const kind=direct?'来源直读':'AI 整理';
  return `<details class="game-brief panel"${query || onlyBrief ? ' open' : ''}>
    <summary>${icon('sparkle')}<strong>游戏简报</strong><small>${kind}${items.length ? ' · '+items.length+' 条' : ''}</small>${icon('down')}</summary>
    ${summary || time ? `<p>${time?'资料时间 '+esc(time)+' · ':''}${esc(summary)}</p>` : ''}
    ${items.map(it=>{
      const sources = rows(it.sources);
      return `<article>
        <h3>${it.category ? `<span class="topic-tag">${esc(it.category)}</span>` : ''}${esc(it.topic)}</h3>
        <p>${esc(it.overview)}</p>
        ${sources.length ? `<details class="sources"><summary>${icon('link',14)}${sources.length} 条来源 ${icon('down',14)}</summary>
          <div class="source-list">${sources.map(s=>external(s.url,`<b>${esc(s.source)}</b>${esc(s.title)}`)).join('')}</div></details>` : ''}
      </article>`;
    }).join('')}
  </details>`;
}

export function renderSteam(data, state, empty) {
  data ??= {};
  const {query,filter='all'} = state;
  const groups = shelves.filter(([key])=>rows(data[key]).length);
  const filters = [['all','全部'],...groups];
  const active = filters.some(([key])=>key===filter) ? filter : 'all';
  const all = active === 'all';
  const digest = data.brief?.items?.length || data.brief?.summary ? data.brief :
    data.sourceBrief?.items?.length ? data.sourceBrief : sourceBrief(data);
  const brief = all ? briefHtml(digest,query,filters.length === 1) : '';
  const cards = groups.map(([key,name,symbol])=>{
    if (!all && active!==key) return '';
    const results = rows(data[key]).filter(g=>matches(query,name,g.name,g.release,priceText(g),g.appid));
    if (!results.length) return '';
    return `<section class="shelf">
      <h2>${icon(symbol,20)}${name}<small>${results.length} 款</small></h2>
      <div class="deal-grid">${results.map(g=>dealCard(g,key==='comingSoon')).join('')}</div>
    </section>`;
  }).join('');
  const updated = stamp(data.updatedAt);
  // 旧数据的 note 可能包含内部配置提示，只展示面向读者的栏目状态。
  const notes = String(data.note||'').split('，').filter(s=>!(digest&&s==='游戏简报暂不可用')).filter(s=>/^(?:特价|新品|即将推出)(?:沿用旧版|暂无数据)$|^游戏简报暂不可用$/.test(s));
  if (data.stale && !notes.some(s=>s.includes('沿用旧版'))) notes.push('部分数据沿用旧版');
  return `<header class="game-banner">
      <h1>Steam 游戏</h1>
      <p>国区人民币${updated ? ' · '+esc(updated)+' 更新' : ''}</p>
      <span class="controller" aria-hidden="true">${gamepad}</span>
    </header>
    <div id="steam-private" hidden></div>
    ${notes.length ? `<p class="note">${esc(notes.join(' · '))}</p>` : ''}
    ${filters.length > 1 ? `<div class="chips game-filters" role="group" aria-label="游戏分类">
      ${filters.map(([key,label])=>chip('filter',key,label,active===key)).join('')}</div>` : ''}
    ${brief}${cards}
    ${brief || cards ? '<p class="note">数据来自 Steam，价格和发售日期以商店页面为准。</p>'
      : query ? empty() : '<div class="panel empty">游戏数据暂不可用<button class="more" data-retry>重新加载</button></div>'}`;
}
