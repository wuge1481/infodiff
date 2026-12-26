import { createReader, research, personal, deskViews, dependencies } from './reader.js?v=29';
import { initModelLab, renderModelLab } from './model-lab.js?v=29';
import { icon, esc, prefs } from './ui.js?v=29';
import { createLoader, readJson } from './data.js?v=29';
import { renderBrief, copyText, archive, archiveNavigation } from './brief.js?v=29';
import { initNewsReport, renderNews, renderWeather, renderHot, sideRail } from './feeds.js?v=29';
import { renderDiscover } from './discover.js?v=29';
import { renderSteam } from './steam.js?v=29';
import { renderAtlas, atlasAction, atlasState, atlasSelect } from './atlas.js?v=29';
import { initStudio } from './appearance.js?v=29';
import { initAssistant } from './assistant.js?v=29';
import { renderLearn, initLearn } from './learn.js?v=29';
import { renderPerks } from './perks.js?v=29';
import { initDirectory } from './directory.js?v=29';
import { renderAnime } from './anime.js?v=29';

const $ = id=>document.querySelector(id);
const main=$('#main'), search=$('#search');
const sections = [['digest','今日解读'],['pulse','信息差'],['news','新闻'],['hot','热搜'],['daily','榜单'],['airank','AI 榜'],['perks','AI 福利'],['anime','新番'],['learn','通识'],['github','发现'],['desk','我的']];
const boards = {daily:'日榜',weekly:'周榜',monthly:'月榜',threads:'事件脉络'};
const tools = {github:'GitHub 项目',plugins:'DSH 插件',airank:'AI 模型',weather:'天气',steam:'游戏'};
const renderers = {
  learn:renderLearn, perks:renderPerks, anime:renderAnime,
  models:renderModelLab,...Object.fromEntries(Object.keys(deskViews).map(k=>[k,()=>reader.page()])),
  digest:renderBrief, daily:renderBrief, weekly:renderBrief, monthly:renderBrief, threads:renderBrief,
  news:renderNews, weather:renderWeather, hot:renderHot, plugins:renderDiscover, github:renderDiscover, airank:renderDiscover, steam:renderSteam
};
const state = {
  classic: prefs.get('edition')==='classic', atlas: atlasState(),
  view:'digest', date:'', query:'', category:'all', filter:'all', group:'all', sub:'all', platform:'', peek:'',
  favs:new Set(prefs.list('favs')), read:new Set(prefs.list('read')), mode:['scan','summary','deep'].includes(prefs.get('mode')) ? prefs.get('mode') : 'summary', expansions:new Set(), data:{}
};
const loader=createLoader(readJson);
const wide=matchMedia('(min-width: 981px)');
let ticket=0, cycle=0, toastTimer, refreshTimer;
const currentKey = ()=>state.date?state.view+'/'+state.date:state.view;
const current = ()=>state.data[currentKey()];

function notify(text) {
  clearTimeout(toastTimer);
  $('#toast').textContent=text;
  $('#toast').hidden=false;
  toastTimer=setTimeout(()=>$('#toast').hidden=true,2600);
}
function empty(message='') {
  return `<div class="panel empty">${esc(message|| (state.query?`没有找到与「${state.query}」相关的内容`:'没有符合条件的内容'))}
    <button class="more" data-reset>清除筛选</button></div>`;
}
const modelViews={airank:'原始榜单',models:'模型实验室'};
const directory=initDirectory({sections,boards,research,personal,tools,modelViews,state});

function navigation() {
  const v=state.view;
  const section=Object.hasOwn(research,v)?'pulse':Object.hasOwn(personal,v)?'desk':
    ['models','airank'].includes(v)?'airank':Object.hasOwn(boards,v)?'daily':Object.hasOwn(tools,v)?'github':v;
  directory.setActive(section);
  const group=({daily:boards,github:tools,airank:modelViews,pulse:research,desk:personal})[section];
  return group?`<nav class="subnav" aria-label="子板块">${Object.entries(group).map(([key,label])=>
    `<a href="#${key}" ${key===state.view?'aria-current="page"':''}>${label}</a>`).join('')}</nav>`:'';
}
function drawRail() {
  const rail=$('#rail');
  if (rail && wide.matches) rail.innerHTML=sideRail(state);
}
async function loadData(keys) {
  const id=cycle;
  await Promise.all(keys.map(async key=>{
    try {
      const data=await loader.load(key);
      if (id===cycle) state.data[key]=data;
    } catch { /* 可选数据失败时保持其他板块可用 */ }
  }));
  return state.data;
}
async function extras() {
  if (!$('#rail') || !wide.matches) return;
  await Promise.all(['weather','hot'].map(async key=>{await loadData([key]);drawRail();}));
}
// 索引可能晚于正文到达。只更新日期选项和相邻链接，保留正文展开状态与键盘焦点。
function updateArchive() {
  const select=$('#archive');
  if (!select) return;
  const {dates,older,newer}=archiveNavigation(state);
  select.replaceChildren(...['',...dates].map(day=>new Option(day||'最新一期',day,false,day===state.date)));
  for (const [link,day] of [[$('#older'),older],[$('#newer'),newer]]) {
    link.setAttribute('aria-disabled',String(day===undefined));
    if (day===undefined) {
      link.removeAttribute('href');
      link.removeAttribute('title');
    } else {
      link.href='#'+state.view+(day?'/'+day:'');
      link.title=day||'最新一期';
    }
  }
}
function render() {
  const data=current();
  if (!data) {
    const fallback=$('#fallbackHot');
    if (fallback) fallback.innerHTML=renderHot(state.data.hot,state,empty);
    return;
  }
  const tabs=navigation();
  if (state.category!=='all' && ![...(data.items||data.threads||[])].some(i=>(i.category||'其他')===state.category)) state.category='all';
  const body=state.view==='airank' && !state.classic ? renderAtlas(data,state,empty) : renderers[state.view](data,state,empty);
  main.innerHTML=tabs+body;
  if (!state.classic) {
    const heading=main.querySelector(':scope > h1');
    if (heading) {
      const header=document.createElement('header');
      header.className='page-cover';
      heading.replaceWith(header);
      header.append(heading);
    }
  }
  updateArchive();
  drawRail();
  summarySize.disconnect();
  if ($('#summary')) summarySize.observe($('#summary'));
  markMatches();
}
// 只处理正文文本节点，不改动地址、标签属性或引用来源。
function markMatches() {
  if (!state.query) return;
  const terms = state.query.split(/\s+/).filter(Boolean).slice(0,10);
  const pattern = new RegExp(terms.map(t=>t.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|'),'gi');
  const nodes=main.querySelectorAll('.atlas-line,.story, .quick-row, .news-item, .block, .project, .forecast, .overview, .deal, .game-brief, .anime-card, .anime-day li');
  for (const root of nodes) {
    const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
    const hits=[];
    while (walker.nextNode()) {
      const node=walker.currentNode;
      if (!node.parentElement.closest('button,svg,mark') && node.data.search(pattern)!==-1) hits.push(node);
    }
    for (const node of hits) {
      const fragment=document.createDocumentFragment();
      let start=0;
      for (const hit of node.data.matchAll(pattern)) {
        const mark=document.createElement('mark');
        mark.textContent=hit[0];
        fragment.append(node.data.slice(start,hit.index),mark);
        start=hit.index+hit[0].length;
      }
      fragment.append(node.data.slice(start));
      const detail=node.parentElement.closest('details');
      const summary=node.parentElement.closest('summary');
      node.replaceWith(fragment);
      if (detail && !summary) {
        detail.open=true;
        const outer=detail.closest('.quick-row');
        if (outer) outer.open=true;
      }
    }
  }
}

const summarySize=new ResizeObserver(()=>{
  const p=$('#summary');
  if (!p) return;
  const btn=$('.read-summary');
  btn.hidden=!p.classList.contains('full') && p.scrollHeight<=p.clientHeight+1;
});
async function show(refresh=false) {
  const n=++ticket, key=currentKey();
  if (!refresh && !current()) main.innerHTML=navigation()+'<div class="loading" role="status">正在加载…</div>';
  $('#refreshBtn').classList.toggle('busy',refresh);
  const isHistory=['digest','daily'].includes(state.view);
  const history=state.data.history;
  if (isHistory) loadData(['history']).then(()=>{
    if (ticket===n && history!==state.data.history) updateArchive();
  });
  try {
    const readerView=Object.hasOwn(deskViews,state.view);
    if(readerView)await loadData(dependencies(state.view));
    const data=readerView?{}:await loader.load(key==='models'?'airank':key);
    if (n!==ticket) return;
    state.data[key]=data;
    if(readerView)reader.capture(state.data,dependencies(state.view).filter(k=>['digest','hot','news'].includes(k)));
    else if(['digest','hot','news'].includes(key))reader.capture(state.data,[key]);
    state.newTopics=reader.count();
    render();
    extras();
    if (refresh) notify('已重新读取数据');
  } catch (e) {
    if (n!==ticket) return;
    if (current() && refresh) { notify('刷新失败，已保留现有内容'); return; }
    const message=state.date?'未能读取该日存档':'暂时无法加载这个板块';
    main.innerHTML=navigation()+`<div class="panel empty">
      ${state.date?archive(state):''}
      <p>${message}</p>
      <button class="more" data-retry>重新加载</button>
      ${state.date?`<a href="#${state.view}">返回最新一期</a>`:'<a href="#hot">查看热搜</a>'}</div>`;
    updateArchive();
    if (state.view==='digest' && !state.date) {
      const {hot}=await loadData(['hot']);
      if (n===ticket && hot) {
        main.insertAdjacentHTML('beforeend','<div id="fallbackHot"></div>');
        render();
      }
    }
  } finally {
    if (ticket===n) $('#refreshBtn').classList.remove('busy');
  }
}
function refresh() {
  cycle++;
  loader.reset();
  return show(true);
}
function configureRefresh() {
  clearInterval(refreshTimer);
  const mins=Number(prefs.get('refresh'));
  if ([10,30,60].includes(mins)) refreshTimer=setInterval(()=>{if(!document.hidden) refresh();},mins*60000);
}
function reset() {
  state.query=search.value='';
  state.group=state.category=state.filter=state.sub='all';
  state.newsSource='';
  state.expansions.clear();
  state.atlas=atlasState();
}
function route() {
  const [page,param='']=location.hash.slice(1).split('/');
  state.view=Object.hasOwn(renderers,page)?page:!page&&prefs.get('home')==='desk'?'desk':'digest';
  reader.reset(param);
  state.date=['digest','daily'].includes(page) && /^\d{4}-\d\d-\d\d$/.test(param)?param:'';
  state.platform=page==='hot'?param:'';
  reset();
  if(page==='news'&&param&&param.length<=600){
    try{state.newsSource=decodeURIComponent(param).trim().slice(0,100).replace(/^X · AI 官方与大佬$/,'X · AI 机构与人物')}catch{/* 无效来源链接回到全部 */}
  }
  search.placeholder=({learn:'搜索概念或资源',models:'搜索模型或机构',pulse:'搜索话题、来源',timeline:'搜索往期事件',library:'搜索标题或笔记',hot:'搜索所有平台',steam:'搜索游戏',airank:'搜索模型',perks:'搜索平台、额度或活动',anime:'搜索番名、类型或制作公司'})[state.view] || '搜索当前板块';
  closeSearch();
  window.scrollTo(0,0);
  show();
}
$('#skipLink').onclick=e=>{ e.preventDefault(); main.focus(); main.scrollIntoView(); };
window.addEventListener('hashchange',route);
wide.addEventListener('change',extras);
$('#refreshBtn').onclick=refresh;
$('#toTop').onclick=()=>window.scrollTo(0,0);
window.addEventListener('scroll',()=>$('#toTop').hidden=scrollY<700,{passive:true});
const openDetail=initAssistant({$,loadData,notify,configureRefresh});

function toggleSet(set,key) {
  if (set.has(key)) set.delete(key);
  else set.add(key);
}
function storeList(key) {
  if (!prefs.set(key,JSON.stringify([...state[key]]))) notify('浏览器存储不可用，操作仅本次有效');
}
// 封面成功载入后再盖住占位图，断网或加载失败时保留卡片尺寸。
main.addEventListener('load',e=>{
  if (e.target.matches('.deal-cover img, .anime-poster img')) e.target.classList.add('ready');
},true);
main.addEventListener('change',e=>{
  if (e.target.matches('[data-news-source]')) {
    state.newsSource=e.target.value;
    history.replaceState(null,'',state.newsSource?'#news/'+encodeURIComponent(state.newsSource):'#news');
    render();
    main.querySelector('[data-news-source]')?.focus({preventScroll:true});
    return;
  }
  if (e.target.matches('[data-extra-board]')) {
    state.group=e.target.value;
    render();
    main.querySelector('[data-extra-board]')?.focus({preventScroll:true});
    return;
  }
  if (e.target.matches('[data-dimension]')) {
    atlasSelect(state,e.target.dataset.dimension,e.target.value);
    render();
    main.querySelector('[data-dimension="'+e.target.dataset.dimension+'"]')?.focus({preventScroll:true});
    return;
  }
  if (e.target.id==='archive') location.hash=state.view+(e.target.value?'/'+e.target.value:'');
});
// 只有展开状态说明时才需要整份新闻数据，加载完成后不重绘榜单。
main.addEventListener('toggle',async e=>{
  if (e.target.id!=='sourceStatus' || !e.target.open) return;
  const note=e.target.querySelector('.note');
  note.textContent='正在读取翻译状态…';
  const {meta,news}=await loadData(['meta','news']);
  const stale=news?.categories.flatMap(c=>c.subs).filter(s=>s.stale).length;
  const count=meta?.translation?.untranslated;
  note.textContent=[count!=null?`未翻译 ${count} 条`:'暂时无法读取翻译状态',
    stale!=null && `${stale} 个新闻子类沿用旧数据`].filter(Boolean).join(' · ');
},true);
main.addEventListener('click', async e=>{
  const row=e.target.closest('[data-url]');
  if (row && e.target.closest('.news-link')) {
    state.read.add(row.dataset.url);
    while (state.read.size>3000) state.read.delete(state.read.values().next().value);
    storeList('read');
    row.classList.add('read');
    if (state.filter==='unread') setTimeout(render,100);
    return;
  }
  const button=e.target.closest('button');
  if (!button) return;
  const ds=button.dataset;
  if ('copyDoi' in ds) {
    try {
      await navigator.clipboard.writeText(ds.copyDoi);
      const label=button.querySelector('span');
      label.textContent='已复制';
      setTimeout(()=>{label.textContent='复制 DOI';},1800);
    }
    catch { prompt('请复制这篇文章的 DOI',ds.copyDoi); }
    return;
  }
  if ('switchEdition' in ds) return $('#editionBtn').click();
  if ('atlas' in ds) {
    atlasAction(current(),state,button,render,notify);
    return;
  }
  if ('retry' in ds) return refresh();
  if ('reset' in ds) reset();
  else if ('copy' in ds) {
    const text=copyText(current(),state);
    try { await navigator.clipboard.writeText(text); notify('已复制简报'); }
    catch {
      const el=document.createElement('textarea');
      el.value=text; document.body.append(el); el.select();
      notify(document.execCommand('copy')?'已复制简报':'复制失败，请检查剪贴板权限');
      el.remove();
    }
    return;
  } else if (button.matches('.read-summary')) {
    const open=$('#summary').classList.toggle('full');
    button.setAttribute('aria-expanded',String(open));
    button.innerHTML=(open?'收起摘要':'展开摘要')+icon('down',14);
    return;
  } else if ('clear' in ds) {
    search.value=state.query='';
    render();
    search.focus();
    return;
  } else if ('mode' in ds) {
    state.mode=ds.mode;
    prefs.set('mode',state.mode);
  } else if ('orig' in ds) {
    const box = row?.querySelector('.orig-box');
    if (box) {
      const open = !box.hidden;
      box.hidden = open;
      button.setAttribute('aria-pressed', String(!open));
      button.textContent = open ? '原文' : '收起原文';
    }
    return;
  } else if ('later' in ds) {
    const article=state.data.news.categories.flatMap(c=>c.subs.flatMap(s=>s.items)).find(x=>x.url===row.dataset.url);
    if (article) reader.save({...article,title:article.titleZh||article.title,summary:article.summaryZh||article.summary});
    return;
  } else if ('star' in ds) {
    toggleSet(state.favs,row.dataset.url); storeList('favs');
  } else if ('detail' in ds) {
    const list=state.data.news.categories.flatMap(c=>c.subs.flatMap(s=>s.items));
    return openDetail(list.find(it=>it.url===row.dataset.url));
  } else if ('more' in ds) toggleSet(state.expansions,ds.more);
  else if ('peek' in ds) {state.peek=ds.peek;drawRail();return;}
  else {
    const prop=['platform','group','sub','category','filter'].find(k=>k in ds);
    if (!prop) return;
    state[prop]=ds[prop];
    if (prop==='group') state.sub='all';
    if (prop==='group'||prop==='sub') {
      if(state.view==='news'&&state.newsSource)history.replaceState(null,'','#news');
      state.newsSource='';
    }
    if (prop==='platform') {
      state.expansions.delete('platforms');
      if(state.view==='hot') history.replaceState(null,'','#hot/'+state.platform);
    }
  }
  render();
  const key=Object.keys(ds)[0];
  if (key && key!=='star') main.querySelector(`[data-${key}="${CSS.escape(ds[key])}"]`)?.focus({preventScroll:true});
});

function closeSearch() {
  $('#searchbox').classList.remove('visible');
  $('#showSearch').setAttribute('aria-expanded','false');
}
function toggleSearch() {
  const visible=$('#searchbox').classList.toggle('visible');
  $('#showSearch').setAttribute('aria-expanded',String(visible));
  if (visible) search.focus();
  else if (state.query) { search.value=state.query='';render(); }
}
$('#showSearch').onclick=toggleSearch;
let typingTimer;
search.addEventListener('input',e=>{
  if (e.isComposing) return;
  clearTimeout(typingTimer);
  typingTimer=setTimeout(()=>{
    state.query=search.value.trim().slice(0,160);
    window.scrollTo(0,0);
    render();
  },40);
});
document.addEventListener('keydown',e=>{
  if (e.key==='Escape' && document.activeElement===search) {
    search.value=''; search.dispatchEvent(new Event('input')); closeSearch();search.blur();
  }
  if (e.key==='/' && !e.ctrlKey && !e.metaKey && !e.altKey &&
    !e.target.closest('input,select,textarea,dialog,[contenteditable]') && !$('dialog[open]')) {
    e.preventDefault();
    if (!search.offsetWidth) toggleSearch();
    search.focus();
  }
});

function theme() {
  const dark=document.documentElement.dataset.theme==='dark';
  $('#themeBtn').innerHTML=icon(dark?'sun':'moon',20);
  $('meta[name="theme-color"]').content=state.classic?(dark?'#101522':'#f5f7fb'):(dark?'#0c1919':'#f5f6f1');
}

document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon,20));
if ('serviceWorker' in navigator && location.protocol!=='file:') navigator.serviceWorker.register('./sw.js').catch(()=>{});
const reader=createReader({main,state,notify,render});
state.saved=reader.has;
initModelLab({main,state,render,notify});
initLearn({main,state,render,notify});
initNewsReport(main);
initStudio({state,render,theme,notify});
configureRefresh();
route();
