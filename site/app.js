import {hubPage} from './hubs.js?v=53';
import { createReader, research, personal, deskViews, dependencies } from './reader.js?v=53';
import { renderTrends, initTrends } from './model-trends.js?v=53';
import {archiveState,loadArchive} from './history-archive.js?v=53';
import { trendState, loadTrends, lastBenchSnapshot } from './trend-data.js?v=53';
import { renderIndex, initIndex, indexState } from './index-board.js?v=53';
import {classicData} from './ai-classic.js?v=53';
import { renderPapers, initPapers, paperState, newsPapers } from './paper-library.js?v=53';
import { initModelLab, renderModelLab } from './model-lab.js?v=53';
import { icon, esc, prefs } from './ui.js?v=53';
import { initUpdates } from './updates.js?v=53';
import { createLoader, readJson, setRevision, usedOffline } from './data.js?v=53';
import { renderBrief, copyText, archive, archiveNavigation } from './brief.js?v=53';
import { initNewsReport, renderNews, renderWeather, renderHot, sideRail } from './feeds.js?v=53';
import { renderDiscover } from './discover.js?v=53';
import { renderSteam, privateEntrance } from './steam.js?v=53';
import { renderAtlas, atlasAction, atlasState, atlasSelect } from './atlas.js?v=53';
import { initStudio } from './appearance.js?v=53';
import { initAssistant } from './assistant.js?v=53';
import { renderLearn, initLearn, learnAnchor, focusLearn } from './learn.js?v=53';
import { renderPerks } from './perks.js?v=53';
import { initDirectory } from './directory.js?v=53';
import { renderAnime } from './anime.js?v=53';

import {loadAccount,bindAccountPage} from './account-bridge.js?v=53';
if(window.self===window.top){
const account=await loadAccount();
const steamEntrance=privateEntrance(account);
const $ = id=>document.querySelector(id);
const main=$('#main'), search=$('#search');
const sections = [['digest','今日解读'],['pulse','信息差'],['news','新闻'],['hot','热搜'],['daily','榜单'],['airank','AI 榜'],['hardware','硬件'],['careers','职业'],['perks','AI 福利'],['anime','新番'],['learn','通识'],['github','发现'],['desk','我的'],['rankings','全部榜单'],['tools','工具']];
const boards = {daily:'日榜',weekly:'周榜',monthly:'月榜',threads:'事件脉络'};
const tools = {github:'GitHub 项目',plugins:'DSH 插件',airank:'AI 模型',weather:'天气',steam:'游戏'};
const workViews={careers:'职业榜',income:'赚钱榜'};
const workPage=(module,state)=>module.workPage(state);
const hubs=['rankings','tools'];
const renderers = {
  rankings:hubPage,tools:hubPage,
  hardware:({module,book},state)=>module.page(book,state.query),
  careers:workPage, income:workPage,
  learn:renderLearn, perks:renderPerks, anime:renderAnime,
  trends:renderTrends,models:renderModelLab,...Object.fromEntries(Object.keys(deskViews).map(k=>[k,()=>reader.page()])),
  digest:renderBrief, daily:renderBrief, weekly:renderBrief, monthly:renderBrief, threads:renderBrief,
  news:renderNews, weather:renderWeather, hot:renderHot, plugins:renderDiscover, github:renderDiscover, airank:renderIndex, steam:renderSteam,
  papers:renderPapers, benchmarks:(data,state,empty)=>state.classic
    ?renderDiscover(data,{...state,view:'airank'},empty):renderAtlas(data,state,empty)
};
const state = {
  classic: prefs.get('edition')==='classic', atlas: atlasState(),
  view:'digest', date:'', query:'', category:'all', filter:'all', group:'all', sub:'all', platform:'', peek:'',
  favs:new Set(prefs.list('favs')), read:new Set(prefs.list('read')), mode:['scan','summary','deep'].includes(prefs.get('mode')) ? prefs.get('mode') : 'summary', expansions:new Set(), data:{}
};
const loader=createLoader(readJson);
const wide=matchMedia('(min-width: 981px)');
let ticket=0, cycle=0, toastTimer;
const updates=initUpdates({prefs,refresh,setRevision,usedOffline,notify});
const currentKey = ()=>state.long?'trends-archive':state.date?state.view+'/'+state.date:state.view;
const current = ()=>{
  if(state.view==='airank'&&state.index?.variant==='classic')return classicData();
  const data=state.data[currentKey()];
  return state.long&&data?.requested!==state.long.track?null:data;
};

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
const modelViews={airank:'信息差总榜',trends:'历史走势',benchmarks:'原始榜单',models:'模型实验室'};
const newsViews={news:'分类新闻',papers:'Nature 论文'};
const articles=()=>state.view==='papers'?current().items:state.data.news.categories.flatMap(c=>c.subs.flatMap(s=>s.items));
const directory=initDirectory({sections,boards,research,personal,tools,modelViews,state});

function navigation() {
  const v=state.view;
  const section=Object.hasOwn(research,v)?'pulse':Object.hasOwn(personal,v)?'desk':
    Object.hasOwn(workViews,v)?'careers':Object.hasOwn(modelViews,v)?'airank':Object.hasOwn(newsViews,v)?'news':Object.hasOwn(boards,v)?'daily':Object.hasOwn(tools,v)?'github':v;
  directory.setActive(section);
  let group=({careers:workViews,daily:boards,github:tools,airank:modelViews,news:newsViews,pulse:research,desk:personal})[section];
  if(directory.compact()&&section==='news')group={...newsViews,hot:'热搜',pulse:'报道对照',globe:'世界地图',timeline:'追踪'};
  if(directory.compact()&&v==='hot')group={...newsViews,hot:'热搜',pulse:'报道对照',globe:'世界地图',timeline:'追踪'};
  const privatePlan=section==='careers'?`<a href="./plan.html" class="w-private">${icon('lock',17)}我的私人计划</a>`:'';
  return group?`<nav class="subnav" aria-label="子板块">${Object.entries(group).map(([key,label])=>
    `<a href="#${key}" ${key===state.view?'aria-current="page"':''}>${label}</a>`).join('')}${privatePlan}</nav>`:'';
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
  const body=renderers[state.view](data,state,empty);
  const match=state.view==='benchmarks'&&state.query?
    `<div class="ix-target">筛选「${esc(state.query)}」<button data-clear>显示全部</button></div>`:'';
  main.innerHTML=tabs+match+body;
  if(state.view==='hardware')data.module.mount({book:data.book,main,render,notify,search,state});
  main.querySelector('[data-open-directory]')?.addEventListener('click',()=>directory.open(true));
  if(state.view==='steam')void steamEntrance(main.querySelector('#steam-private'));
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
  const nodes=main.querySelectorAll('.atlas-line,.ix-who,.story, .quick-row, .news-item, .block, .project, .forecast, .overview, .deal, .game-brief, .anime-card, .anime-day li');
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
async function show(refresh=false,ready=null) {
  const n=++ticket, key=currentKey();
  if (!refresh && !current()) main.innerHTML=navigation()+'<div class="loading" role="status">正在加载…</div>';
  $('#refreshBtn').classList.toggle('busy',refresh);
  const isHistory=['digest','daily'].includes(state.view);
  const history=state.data.history;
  if (isHistory) loadData(['history']).then(()=>{
    if (ticket===n && history!==state.data.history) updateArchive();
  });
  try {
    // 经典期次只读取随站点缓存的证据，不依赖本期的网络请求，也不写进当期缓存。
    if(key==='airank'&&state.index.variant==='classic'){
      render();
      extras();
      if(refresh&&!ready)notify('已重读 2026-12-28 的固定快照');
      return true;
    }
    const readerView=Object.hasOwn(deskViews,state.view);
    if(readerView)await loadData(dependencies(state.view));
    const work=Object.hasOwn(workViews,key)?await Promise.all([import('./work-board.js?v=53'),
      key==='careers'?loader.load('pay-reports').catch(()=>null):null]):null;
    const hardware=key==='hardware'?await Promise.all([import('./hardware.js?v=53'),loader.load('hardware')]):null;
    const data=hardware?{module:hardware[0],book:hardware[1]}:hubs.includes(key)?{}:work?work[0]:readerView?{}:state.long?await loadArchive(state.long,readJson,state.data[key],refresh):key==='trends'?await loadTrends(loader.load,state.trends,state.data.trends):key==='papers'?await loader.load(key).catch(error=>{
      if (state.data.papers && !state.data.papers.partial) throw error;
      return loader.load('news').then(newsPapers);
    }):await loader.load(Object.hasOwn(modelViews,key)?'airank':key);
    const previous=key==='airank'&&state.index.view==='previous'&&n===ticket?
      await lastBenchSnapshot(loader.load,data).catch(()=>({items:[],partial:true})):null;
    if (n!==ticket||ready&&!ready()) return false;
    if(previous)state.index.previous=previous;
    if(key==='careers'){
      if(data.installReports(work[1]))state.work=null;
      if(data.reportFailure()&&refresh){notify('地区档案暂时不可用，已保留可用表');return false;}
    }
    state.data[key]=data;
    if(readerView)reader.capture(state.data,dependencies(state.view).filter(k=>['digest','hot','news'].includes(k)));
    else if(['digest','hot','news'].includes(key))reader.capture(state.data,[key]);
    state.newTopics=reader.count();
    render();
    extras();
    if (refresh) notify(ready?'已同步最新数据':'已重新读取数据');
    return !data?.error&&!data?.partial;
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
function refresh(ready=null) {
  cycle++;
  loader.reset();
  if(!state.long)delete state.data['trends-archive'];
  return show(true,ready);
}
function configureRefresh() {
  updates.configure();
}
function reset() {
  state.query=search.value='';
  state.work=null;
  state.group=state.category=state.filter=state.sub='all';
  state.newsSource='';
  state.expansions.clear();
  state.atlas=atlasState();
  state.long=state.view==='trends'&&location.hash.split('/')[1]==='archive'?archiveState(location.hash.slice('#trends/archive/'.length)):null;
  state.trends=trendState(state.view==='trends'?location.hash.slice('#trends/'.length):'');
  state.index=indexState(state.view==='airank'?location.hash.slice(1).split('/').slice(1):[]);
  state.papers=paperState();
}
function setBenchmark(key) {
  state.group=key||'all';
  if (key!==state.atlas.board) atlasSelect(state,'board',key);
  history.replaceState(null,'','#benchmarks'+(key?'/'+encodeURIComponent(key):''));
}
function route() {
  const hash=location.hash, anchor=learnAnchor(hash);
  const [rawPage,param='',model='']=hash.slice(1).split('/');
  const page=anchor?'learn':rawPage;
  state.view=Object.hasOwn(renderers,page)?page:!page&&prefs.get('home')==='desk'?'desk':'digest';
  reader.reset(param);
  state.date=['digest','daily'].includes(page) && /^\d{4}-\d\d-\d\d$/.test(param)?param:'';
  state.platform=page==='hot'?param:'';
  reset();
  if(page==='anime'&&['quarter','next','bangumi','ratings'].includes(param)){
    state.group=param;
    if(param==='ratings'){
      const [,,,amount,quarter]=hash.split('/');
      if(['ani','bgm','mal','spread'].includes(model))state.sub=model;
      if(['1','100','500','1000'].includes(amount))state.category=amount;
      if(/^\d{4}-(WINTER|SPRING|SUMMER|FALL)$/.test(quarter))state.filter=quarter;
    }else if(/^[1-7]$/.test(model))state.filter=model;
  }
  if(page==='benchmarks'&&/^[\w-]{1,130}$/.test(param)) {
    state.atlas.board=param;
    state.group=param;
    if(model&&model.length<=1600) {
      try {state.query=search.value=decodeURIComponent(model).trim().slice(0,160)} catch { /* 无效片段仍可浏览原榜 */ }
    }
  }
  if(page==='papers') state.papers=paperState(location.hash.slice(1).split('/').slice(1));
  if(page==='news'&&param&&param.length<=600){
    try{state.newsSource=decodeURIComponent(param).trim().slice(0,100).replace(/^X · AI 官方与大佬$/,'X · AI 机构与人物')}catch{/* 无效来源链接回到全部 */}
  }
  search.placeholder=({hardware:'搜型号、品牌或规格',rankings:'查找榜单',tools:'查找工具',careers:param==='majors'?'搜索职业、专业或门槛':param==='atlas'?'搜索当前榜单中的省份或行业':param==='regions'?'搜地区、职业或人社部门':'搜岗位、行业或技能',income:'搜技能或赚钱途径',learn:'搜索概念或资源',models:'搜索模型或机构',pulse:'搜索话题、来源',timeline:'搜索往期事件',library:'搜索标题或笔记',hot:'搜索所有平台',steam:'搜索游戏',airank:'搜索模型',trends:'筛选型号或厂商',benchmarks:'搜索评测',papers:'搜索论文',perks:'搜索平台、额度或活动',anime:'搜索番名、类型或制作公司'})[state.view] || '搜索当前板块';
  closeSearch();
  window.scrollTo(0,0);
  const loading=show(),expected=ticket;
  if(anchor)loading.then(ok=>{
    if(ok)requestAnimationFrame(()=>{
      if(ticket===expected&&location.hash===hash&&!state.query)focusLearn(main,hash);
    });
  });
}
$('#skipLink').onclick=e=>{ e.preventDefault(); main.focus(); main.scrollIntoView(); };
window.addEventListener('hashchange',route);
// 已在此页时浏览器不会再派发 hashchange。保留答题、展开状态，只恢复定位。
document.addEventListener('click',e=>{
  if(state.view!=='learn'||e.defaultPrevented||e.button||e.ctrlKey||e.shiftKey||e.metaKey||e.altKey)return;
  const hash=e.target.closest('a[href^="#learn"]')?.hash;
  if(!hash||hash!==location.hash)return;
  e.preventDefault();
  if(state.query||!main.querySelector('#learn'))route();
  else requestAnimationFrame(()=>{if(location.hash===hash)focusLearn(main,hash);});
});
window.addEventListener('pageshow',e=>{
  if(e.persisted&&learnAnchor(location.hash)&&(!main.querySelector('#learn')||state.view!=='learn'))route();
});
wide.addEventListener('change',extras);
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
main.addEventListener('input',e=>{
  if(state.view==='careers'&&e.target.matches('[data-hour]'))current()?.offerInput(e.target,state,main);
});
main.addEventListener('change',e=>{
  if(e.target.matches('[data-w-field]')&&Object.hasOwn(workViews,state.view))
    return current()?.workAction(e.target,{state,render,notify,main,search});
  if (e.target.matches('[data-news-source]')) {
    state.newsSource=e.target.value;
    history.replaceState(null,'',state.newsSource?'#news/'+encodeURIComponent(state.newsSource):'#news');
    render();
    main.querySelector('[data-news-source]')?.focus({preventScroll:true});
    return;
  }
  if (e.target.matches('[data-extra-board]')) {
    setBenchmark(e.target.value==='all'?'':e.target.value);
    render();
    main.querySelector('[data-extra-board]')?.focus({preventScroll:true});
    return;
  }
  if (e.target.matches('[data-dimension]')) {
    if(e.target.dataset.dimension==='board')setBenchmark(e.target.value);
    else atlasSelect(state,e.target.dataset.dimension,e.target.value);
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
  note.textContent=[count!=null?`资讯和热搜待译 ${count} 条`:'暂时无法读取翻译状态',
    Number.isInteger(meta?.translation?.digestMissing)&&`简报标题待译 ${meta.translation.digestMissing} 条`,
    Number.isInteger(meta?.translation?.dailyMissing)&&`日榜标题待译 ${meta.translation.dailyMissing} 条`,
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
  if('wAct' in ds&&Object.hasOwn(workViews,state.view))return current()?.workAction(button,{state,render,notify,main,search});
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
    if (ds.atlas==='board') setBenchmark(state.atlas.board);
    return;
  }
  if ('retry' in ds) return refresh();
  if ('reset' in ds) {
    if(Object.hasOwn(workViews,state.view))history.replaceState(null,'','#'+state.view);
    reset();
    if(state.view==='papers'||state.view==='benchmarks') history.replaceState(null,'','#'+state.view);
  }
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
    if(state.view==='benchmarks')setBenchmark(state.atlas.board);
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
    const article=articles().find(x=>x.url===row.dataset.url);
    if (article) reader.save({...article,title:article.titleZh||article.title,summary:article.summaryZh||article.summary});
    return;
  } else if ('star' in ds) {
    toggleSet(state.favs,row.dataset.url); storeList('favs');
  } else if ('detail' in ds) {
    const list=articles();
    return openDetail(list.find(it=>it.url===row.dataset.url));
  } else if ('more' in ds) toggleSet(state.expansions,ds.more);
  else if ('peek' in ds) {state.peek=ds.peek;drawRail();return;}
  else {
    const prop=['platform','group','sub','category','filter'].find(k=>k in ds);
    if (!prop) return;
    if(state.view==='anime'&&prop==='group'&&(ds[prop]==='ratings'||state.group==='ratings')){
      state.filter=state.category='all';
    }
    state[prop]=ds[prop];
    if (prop==='group') state.sub='all';
    if(state.view==='anime'){
      const view=state.group==='all'?(main.querySelector('.anime-views [aria-pressed=true]')?.dataset.group||'quarter'):state.group;
      const suffix=view==='ratings'?'/'+state.sub+'/'+(state.category==='all'?'100':state.category)+'/'+state.filter:state.filter==='all'?'':'/'+state.filter;
      history.replaceState(null,'','#anime/'+view+suffix);
    }
    if (prop==='group'&&state.view==='benchmarks')setBenchmark(state.group==='all'?'':state.group);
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
    if(state.view==='benchmarks'&&location.hash.split('/').length>2)setBenchmark(state.atlas.board);
    if (state.query&&state.view==='airank'&&['compare','method'].includes(state.index.view)) {
      const path=[state.index.edition,state.index.variant].filter(Boolean);
      state.index=indexState(path);
      history.replaceState(null,'','#airank/'+path.join('/'));
    }
    if(state.view==='papers') state.papers.limit=15;
    if(state.work)current()?.workSearch(state);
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
const reader=createReader({main,state,notify,render});
bindAccountPage(account,{state,reader,notify,render});
state.saved=reader.has;
initIndex({main,state,render,notify});
initTrends({main,state,render,show,notify});
initPapers({main,state,render,search});
initModelLab({main,state,render,notify});
initLearn({main,state,render,notify});
initNewsReport(main);
initStudio({state,render,theme,notify});
updates.start().catch(()=>{}).then(route);
}
