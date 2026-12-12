import { icon, esc, external, chip, matches, stamp, timeAgo } from './ui.js';

function weatherIcon(code) {
  const sun = code <= 2;
  const cloudy = code !== 0;
  const rain = code >= 51;
  return `<svg class="weather-icon" aria-hidden="true" width="45" height="40" viewBox="0 0 48 42">
    ${sun?`<g transform="translate(${cloudy?'28 14':'24 21'})">
      <circle r="9" fill="#ffbb38"/>
      <path d="M0-14v2M0 14v-2M14 0h-2M-14 0h2M10 10l-1.6-1.6M-10-10l1.6 1.6M10-10 8.4-8.4M-10 10l1.6-1.6" stroke="#f6ac22" stroke-width="2.5" stroke-linecap="round"/></g>`:''}
    ${cloudy?`<g transform="translate(${sun?'-3 4':'2 0'})">
      <path d="M12 30C1 30 2 17 10 17 12 5 30 6 31 17 40 16 42 30 33 30Z" fill="${rain?'#8cabe1':'#b0c6ef'}"/>
      <path d="M10 30C2 29 4 18 12 18 16 11 26 16 25 22 31 20 33 30 26 30Z" fill="#d2e2fc"/>
      ${rain?'<path d="m14 34-2 4m10-4-2 4m10-4-2 4" stroke="#5e91ef" stroke-width="3" stroke-linecap="round"/>':''}</g>`:''}
  </svg>`;
}
function cityRow(c) {
  const now = c.current, day = c.daily?.[0];
  return `<div class="city">${now ? weatherIcon(now.code):''}
    <div><b>${esc(c.name)}</b><small>${esc(now?.text||'暂无数据')}${c.stale?' · 旧数据':''}</small></div>
    ${now ? `<strong>${esc(now.temp)}°</strong>`:''}
    ${day?`<small>${esc(day.tmin)}° / ${esc(day.tmax)}°</small>`:''}</div>`;
}
function hotRows(items, compact=false) {
  return `<ol class="hot-list${compact?' compact':''}">${items.map(it=>
    `<li><i>${esc(it.rank)}</i>${external(it.url,`${esc(it.titleZh || it.title)}
      ${!compact && it.titleZh && it.titleZh!==it.title?`<small>机翻 · ${esc(it.title)}</small>`:''}`)}
      ${!compact&&it.hot?`<small>${esc(it.hot)}</small>`:''}
    </li>`).join('')}</ol>`;
}
function sideRail(state) {
  const {weather,hot} = state.data;
  const tabs = hot?.platforms.filter(p=>p.items.length).slice(0,4) || [];
  const p = tabs.find(p=>p.id===state.peek)||tabs[0];
  return `${weather?.cities.length ? `<section class="panel widget">
    <a href="#weather" class="rail-head">${icon('cloud',20)}本地天气 ${icon('right',17)}</a>
    ${weather.cities.map(cityRow).join('')}</section>`:''}
    ${p ? `<section class="panel widget">
      <a href="#hot" class="rail-head hot-head">${icon('flame',20)}热搜快览 ${icon('right',17)}</a>
      <div class="segments">${tabs.map(t=>chip('peek',t.id,t.name.replace(/热搜|热榜|热点/g,''),t===p)).join('')}</div>
      ${p.stale ? '<small class="warn">沿用旧数据</small>':''}
      ${hotRows(p.items.slice(0,8),true)}
      <a href="#hot/${esc(p.id)}" class="more">查看${esc(p.name)}</a></section>`:''}`;
}
function renderWeather(data,state,empty) {
  const cities = data.cities.filter(c=>matches(state.query,c.name,c.current?.text,c.daily?.map(d=>d.text)));
  return `<h1>天气预报</h1><p class="note">${esc(stamp(data.updatedAt))} 更新 · 北京时间</p>
    <div class="weather-grid">${cities.map(c=>`<section class="panel forecast">
      ${cityRow(c)}
      ${c.current?`<p>体感 ${esc(c.current.apparent)}°　湿度 ${esc(c.current.humidity)}%　风速 ${esc(c.current.wind)} km/h</p>`:''}
      ${(c.daily||[]).slice(0,7).map(d=>`<div class="day">
        <span>${esc(d.date?.slice(5))}</span>${weatherIcon(d.code)}<span>${esc(d.text)}</span>
        <small title="降水概率">${d.precipProb==null?'':esc(d.precipProb)+'%'}</small>
        <b>${esc(d.tmin)}° / ${esc(d.tmax)}°</b></div>`).join('')}</section>`).join('')||empty()}</div>`;
}

// 首屏留给热搜内容。来自侧栏或直链的当前平台始终可见。
function platformPicker(platforms, current, state) {
  const open = state.expansions.has('platforms');
  const shown = open ? platforms : platforms.filter((p,i)=>i<6 || p===current);
  const toggle = platforms.length>6 ? `<button class="chip more-platforms" data-more="platforms" aria-expanded="${open}">${open?'收起平台':'全部平台 '+platforms.length}${icon('down',14)}</button>` : '';
  return `<div class="chips">${shown.map(p=>chip('platform',p.id,p.name+(p.stale?' · 旧':''),p===current)).join('')}${toggle}</div>`;
}

function renderHot(data, state, empty) {
  const platforms = data.platforms;
  const current = platforms.find(p=>p.id===state.platform) || platforms[0];
  const list = state.query ? platforms : current?[current]:[];
  const groups = list.map(p=>{
    const rows = p.items.filter(it=>matches(state.query,it.title,it.titleZh,p.name));
    if (!rows.length && state.query) return '';
    return `<section class="panel block"><h2>${esc(p.name)} ${p.stale?'<small class="warn">沿用旧数据</small>':''}</h2>
      ${rows.length?hotRows(rows):empty('该平台暂未获取到数据，请切换其他平台。')}</section>`;
  }).join('');
  return `<h1>全平台热搜</h1>
    <p class="note">${state.query?'正在搜索所有平台':'榜单反映关注度，排名由各平台提供。'}　${esc(stamp(data.updatedAt))} 更新</p>
    ${state.query?'':platformPicker(platforms,current,state)}
    ${groups||empty()}
    <details class="panel block" id="sourceStatus"><summary>来源与翻译状态 ${icon('down')}</summary>
      <div class="status-grid">${platforms.map(p=>`<span>${esc(p.name)}　${p.items.length? p.items.length+' 条'+(p.stale?' · 旧数据':''):'暂无数据'}</span>`).join('')}</div>
      <p class="note" role="status"></p>
    </details>`;
}

function article(it,state) {
  const title = String(it.titleZh || it.title || '');
  const summary = it.summaryZh || it.summary;
  // 部分 RSS 摘要只是将标题与媒体名间的分隔符换成空格。
  const duplicate = summary===title || summary===title.replace(/\s+-\s+(?=[^-]+$)/,' ');
  const fav = state.favs.has(it.url);
  const meta = it.titleZh && it.titleZh!==it.title ? `<small>机翻 · ${esc(it.title)}</small>` : '';
  return `<article class="news-item${state.read.has(it.url)?' read':''}" data-url="${esc(it.url)}">
    ${external(it.url,`<h3>${esc(title)}</h3>${meta}${summary&&!duplicate?`<p>${esc(summary)}</p>`:''}`,'news-link')}
    <div class="actions"><small>${esc(it.source)}　${esc(timeAgo(it.publishedAt))}</small>
      <button data-detail>${icon('sparkle',16)}详解</button>
      <button data-star aria-pressed="${fav}" aria-label="${fav?'取消收藏':'收藏'}">${icon('bookmark',17)}</button>
    </div></article>`;
}

function renderNews(data,state,empty) {
  const cats = data.categories;
  const cat = cats.find(c=>c.id===state.group);
  const subs = cat?.subs || [];
  const filter = [['all','全部'],['unread','未读'],['favs',`收藏 ${state.favs.size}`]];
  const group = [['all','全部学科'],...cats.map(c=>[c.id,c.name])];
  const shownFavs = new Set();
  const content = (cat?[cat]:cats).map(c=>c.subs.map(s=>{
    if (state.sub!=='all' && state.sub!==s.id) return '';
    const key = [c.id,s.id].join('/');
    const items = s.items.filter(it=>{
      if (state.filter==='unread' && state.read.has(it.url)) return false;
      if (state.filter==='favs' && (!state.favs.has(it.url) || shownFavs.has(it.url))) return false;
      if (!matches(state.query,it.title,it.titleZh,it.summary,it.summaryZh,it.source,c.name,s.name)) return false;
      // 同一报道可以属于多个学科。仅合并已通过当前筛选的收藏，仍可按任一学科找到。
      if (state.filter==='favs') shownFavs.add(it.url);
      return true;
    });
    if (!items.length) return '';
    const open = state.expansions.has(key) || state.query;
    return `<section class="panel block">
      <h2>${esc(s.name)} <small>${items.length} 条 ${s.stale?' · 沿用旧数据':''}</small></h2>
      ${(open?items:items.slice(0,5)).map(it=>article(it,state)).join('')}
      ${!state.query && items.length>5?`<button class="more" data-more="${esc(key)}">${open?'收起':`展开剩余 ${items.length-5} 条`}</button>`:''}</section>`;
  }).join('')).join('');
  return `<h1>分类新闻</h1>
    <div class="filters">
      <div class="chips">${group.map(([v,t])=>chip('group',v,t,v===state.group)).join('')}</div>
      <div class="segments">${filter.map(([v,t])=>chip('filter',v,t,v===state.filter)).join('')}</div>
    </div>
    ${cat?`<div class="chips">${chip('sub','all','全部分类',state.sub==='all')}${subs.map(s=>chip('sub',s.id,s.name,state.sub===s.id)).join('')}</div>`:''}
    ${content || empty(state.filter==='favs'&&!state.query?'当前新闻中没有符合条件的收藏。':'')}`;
}

export { renderNews, renderHot, renderWeather, sideRail };
