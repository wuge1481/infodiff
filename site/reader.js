import {icon,esc,external,matches,stamp,prefs,safeUrl} from './ui.js?v=53';
import {keyOf,entries,cluster,aligned,diff,outside,locate,mapEntries} from './signals.js?v=53';
import {offlineCopy} from './data.js?v=53';
import {loadBook,cleanBook,text,feedRows,feedUrl,readFeed,parseFeed,hitFollow,saveFile,buildExport,parseExport} from './reader-store.js?v=53';
import {validCatalog} from './track-record.js?v=53';
import {currentV2} from './consensus-v2.js?v=53';
import {natureSources} from './nature.js?v=53';
import {community} from './community.js?v=53';

export const research={pulse:'报道对照',changes:'上次以来',outside:'视野之外',timeline:'追踪',globe:'世界地图',annals:'历史今天'};
export const personal={desk:'工作台',library:'稍后读',follow:'关注',subscriptions:'订阅',status:'运行状态',community:'共建'};
export const deskViews={...research,...personal};
export function dependencies(view){
  if(['community','subscriptions'].includes(view))return [];
  if(view==='library')return ['news'];
  if(view==='annals')return ['journal','history','meta'];
  if(view==='status')return ['journal','meta','news','hot','digest','daily','airank','papers','ai-history'];
  return ['news','hot','digest','threads','journal','meta',...(view==='desk'?['weather','github','history']:[])];
}
const tabs=(list,key,id)=>'<div class="fx-tabs">'+list.map(([k,name])=>`<button class="chip" data-fx="${id}" data-val="${esc(k)}" aria-pressed="${key===k}">${esc(name)}</button>`).join('')+'</div>';
const none=(s,action='')=>`<div class="panel fx-zero">${esc(s)} ${action}</div>`;
const act=(id,label,val='',extra='')=>`<button type="button" class="fx-link" data-fx="${id}" data-val="${esc(val)}" ${extra}>${label}</button>`;
const hint=s=>`<p class="fx-hint">${esc(s)}</p>`;
const tag=s=>`<span class="fx-tag">${esc(s)}</span>`;
const units={today:'今日简报',updates:'新进展',focus:'我的关注',later:'稍后阅读',hot:'跨平台热点',weather:'城市天气',projects:'开源项目',archive:'往期回看',feed:'我的订阅'};
const defaultLayout=['today','updates','focus','later','hot','weather'];
const cleanLayout=xs=>Array.isArray(xs)&&xs.some(k=>Object.hasOwn(units,k))?[...new Set(xs.filter(k=>typeof k==='string'&&Object.hasOwn(units,k)))]:defaultLayout.slice();
const decode=(k,fallback)=>{try{return JSON.parse(prefs.get(k))??fallback}catch{return fallback}};
function mast(k,title,copy,aside){
  return `<header class="panel fx-mast"><div><small class="fx-kicker">${esc(k)}</small><h1>${esc(title)}</h1><p>${esc(copy)}</p></div>${aside||''}</header>`;
}
const stat=(n,label)=>`<span class="fx-stat"><b>${esc(n)}</b>${esc(label)}</span>`;
const showDate=t=>t?stamp(t):'';
const qmatch=(q,it)=>matches(q,it.title,it.source,it.original,it.category,it.summary,it.note,it.group);

export function createReader({main,state,notify,render}){
  let book=loadBook(),layout=cleanLayout(decode('desk',null)),editing=false,folder='',stage='todo',range='all',area='',issue='all';
  let filter='',more=16,feedBusy='',readerError='',drag='',focusDay='',selectedEvent='';
  let list=new Map(),cache={},timelineCache=new Map();
  const seen=new Map(),delta=new Map(),query=()=>state.query;
  function store(){
    const ok=prefs.set('reader-v1',JSON.stringify(book));
    if(!ok)notify('浏览器空间不足，改动仅本页有效。请导出备份。');
    return ok;
  }
  function capture(data,keys) {
    for(const key of keys){
      const source=data[key];
      if(!source||source.stale||seen.get(key)===source)continue;
      const items=key==='digest'?(source.items||[]).filter(x=>x.topic).map(x=>({id:keyOf(x.topic),title:x.topic,summary:x.overview,source:'简报',url:x.sources?.[0]?.url})):entries({[key]:source});
      const at=source.updatedAt;
      if(!items.length||!Date.parse(at))continue;
      seen.set(key,source);
      const name='seen-'+key;
      const before=decode(name,null);
      if(before?.at&&Date.parse(before.at)>Date.parse(at))continue;
      const valid=before&&Array.isArray(before.marks)&&before.marks.every(m=>Array.isArray(m)&&Array.isArray(m[1]));
      if(before?.at===at&&delta.has(key))continue;
      const d=diff(items,valid?before:null);
      delta.set(key,{...d,at,previous:valid?before.at:''});
      if(before?.at!==at)prefs.set(name,JSON.stringify({at,marks:d.marks}));
    }
  }
  function base(){
    const {news,hot,digest}=state.data;
    if(!cache.rows||cache.news!==news||cache.hot!==hot||cache.digest!==digest){
      const rows=entries(state.data);
      cache={news,hot,digest,rows,groups:cluster(state.data,rows)};
      timelineCache.clear();
    }
    return cache;
  }
  function readButton(r){
    if(!safeUrl(r?.url))return '';
    const key=keyOf(r.url);list.set(key,r);
    const saved=book.saved.some(s=>s.url===r.url);
    return act('save',icon('bookmark',15)+(saved?'已存':'稍后读'),key,'aria-pressed="'+saved+'"');
  }
  function followBtn(name){
    const k=text(name,96),on=book.follows.includes(k);
    return act('watch',on?'已关注':'＋ 关注',k,'aria-pressed="'+on+'"');
  }
  function item(r){
    return `<article class="fx-row" data-story-url="${esc(r.url)}"><div>
      <small>${esc([r.source,r.category!==r.source&&r.category,showDate(r.publishedAt),r.stale&&'沿用',r.was&&r.was+' → '+r.rank].filter(Boolean).join(' · '))}</small>
      <h3>${external(r.url,esc(r.title)+' ↗','fx-out')}</h3>
      ${r.summary&&r.summary!==r.title?'<p>'+esc(text(r.summary,170))+'</p>':''}</div>${readButton(r)}</article>`;
  }
  function feed(rows,empty='没有符合条件的结果'){
    const shown=rows.filter(r=>qmatch(query(),r));
    return !shown.length?none(empty):`<section class="fx-list panel">${shown.slice(0,more).map(item).join('')}</section>`+
      (shown.length>more?act('more','继续查看 · 还有 '+(shown.length-more)+' 条'):'');
  }
  function sourceLink(r){
    return `<div class="fx-source" data-story-url="${esc(r.url)}"><div class="fx-between"><b>${esc(r.source)}</b>${tag(r.kind)}</div>
       ${external(r.url,esc(r.title)+' ↗','fx-out')}
       ${r.original?'<small>原题 · '+esc(r.original)+'</small>':''}
       <div class="fx-between"><small>${esc([r.host,r.stale?'旧数据':showDate(r.publishedAt),r.rank&&'榜单 #'+r.rank].filter(Boolean).join(' · '))}</small>${readButton(r)}</div></div>`;
  }
  function track(g){
    const data=state.data;
    if(!timelineCache.has(g.id)){
      const history=(data.journal?.past||[]).filter(p=>aligned(p.title,g.title));
      const threads=(data.threads?.threads||[]).filter(t=>aligned(t.title,g.title)||t.events?.some(e=>aligned(e.topic,g.title)));
      const all=[...history,...threads.flatMap(t=>(t.events||[]).map(e=>({title:e.topic,date:e.date,kind:'threads'})))];
      timelineCache.set(g.id,[...new Map(all.filter(p=>/^\d{4}-\d\d-\d\d$/.test(p.date)).map(p=>[p.date+p.title,p])).values()].sort((a,b)=>a.date.localeCompare(b.date)));
    }
    return timelineCache.get(g.id);
  }
  function axis(rows){
    return `<ol class="fx-axis">${rows.map(p=>`<li><time>${esc(p.date)}</time> <a href="#${p.kind==='threads'?'threads':(p.kind==='daily'?'daily/':'digest/')+esc(p.date)}">${esc(p.title)} ↗</a></li>`).join('')}</ol>`;
  }
const TOPHUB_IDS = new Set(['zhihu','douyin','kuaishou','ithome','csdn','tieba','douban-group','douban-movie','acfun','dongqiudi','kr36-24h','github','producthunt']);
const HEDGE_RE = /拟对|拟于|拟推|据称|消息称|知情人士|传闻|据说|或将|可能引发|辟谣|否认|回应称|待核实|有报道称|reportedly|allegedly|rumor/i;
const hasHedge = g => HEDGE_RE.test([g.title, g.info?.overview, ...(g.items||[]).map(i=>i.title)].join(' '));
function eventCard(g,open=false){
    const all=g.items,history=track(g);
    const head=all[0],b=all.find(r=>r.source!==head.source&&r.channel!==head.channel)||all.find(r=>r.source!==head.source)||all[1];
    const rest=all.filter(r=>r!==head&&r!==b);
    const hedged=hasHedge(g);
    const badge=g.domains>=2?'多源交叉':g.primary?'有机构原站':'单源孤证';
    return `<details class="panel fx-event" ${open?'open':''}><summary><div class="fx-small">
      ${tag(g.info.category||g.items[0]?.category||'热点')} <span>${g.channels} 个来源 · ${all.length} 条线索</span>${tag(badge)}${hedged?'<span class="fx-tag fx-hedge">含推测/待核实</span>':''}${g.repeated?tag(g.repeated+' 条同题'):''}</div>
      <h2>${esc(g.title)} ${icon('down',18)}</h2></summary><div class="fx-content">
      ${g.info.overview?'<p>'+esc(g.info.overview)+'</p>':''}
      <div class="fx-pair">${[head,b].filter(Boolean).map(sourceLink).join('')}</div>
      ${rest.length?`<details><summary>全部对照 · 另有 ${rest.length} 条线索</summary><div class="fx-pair">${rest.map(sourceLink).join('')}</div></details>`:''}
      ${hint('排除聚合、榜单、待核实及同题后，涉及 '+g.domains+' 个报道域名。不同域名仍可能引用同一消息。')}
      ${history.length?'<h3>可能相关的前情</h3>'+axis(history):''}
      <div class="fx-between">${followBtn(g.title)} ${act('eventLink','复制对照链接',g.id)}</div></div></details>`;
  }
  let choices=[];
  function picker(){
    const source=base().rows.filter(i=>qmatch(query(),i));
    if(source.length<2)return hint('当前筛选不足两篇，请清除或更换搜索词。');
    const selected=choices.map(x=>source.find(r=>r.url===x));
    selected[0]??=source[0];
    selected[1]??=source.find(x=>x.channel!==selected[0].channel)||source[1];
    const opts=source.map(r=>'<option value="'+esc(r.url)+'">'+esc(r.source+' · '+text(r.title,72))+'</option>').join('');
    return hint('用顶栏搜索缩小范围，再分别选择两条内容。手动对照不代表二者一定有关联。')+
      '<div class="fx-pair">'+selected.map((r,i)=>'<div class="fx-select"><label>材料 '+(i+1)+'<select data-pair="'+i+'"><option value="'+esc(r.url)+'">'+esc(r.source+' · '+text(r.title,72))+'</option>'+opts+'</select></label><div class="fx-picked">'+sourceLink(r)+'</div></div>').join('')+'</div>';
  }
  main.addEventListener('toggle',e=>{
    const pair=e.target;
    if(pair.id==='comparePair' && pair.open && !pair.querySelector('.fx-pair'))pair.insertAdjacentHTML('beforeend',picker());
  },true);
  function pulse(){
    const groups=base().groups;
    const hits=groups.filter(g=>(range==='single'?g.channels===1:range==='hedge'?hasHedge(g):range==='all'?g.channels>1:range==='primary'?g.primary:g.channels>1&&g.items.some(i=>i.channel==='hot')&&g.items.some(i=>i.channel==='news'))&&
      (!query()||matches(query(),g.title,g.info.overview,g.items.map(r=>r.title+' '+r.source))));
    const chosen=groups.find(g=>g.id===selectedEvent);
    const bars=groups.filter(g=>g.channels>1);
    const hedgeCount=groups.filter(hasHedge).length;
    const primaryCount=groups.filter(g=>g.primary).length;
    const singleCount=groups.filter(g=>g.channels===1).length;
    const intro=mast('信息差  /  来源对照与事实核查','口径对比与待核实','并排阅读原始标题，按证据等级区分多源交叉、机构原站、单源孤证与含推测/待核实表述。',
      stat(bars.length,'多源话题')+stat(hedgeCount,'含推测/待核实'));
    const strip=`<div class="panel fx-check-strip"><span>多源交叉 <b>${bars.length}</b></span><span>含机构原站 <b>${primaryCount}</b></span><span>含推测/待核实 <b>${hedgeCount}</b></span><span>单源孤证 <b>${singleCount}</b></span></div>`;
    const guide=`<details class="fx-guide"><summary>如何配对与核实</summary><p>先用简报引用归组，再匹配重叠的标题词组。保留不同平台原题，按链接去重。机构原站按域名识别，含「拟、据称、传闻、回应、待核实」等措辞会标记待核实提醒。同题可能是转载。算法可能错配，来源数不代表独立证据数或事实已获证实。</p></details>`;
    if(chosen)return intro+'<a class="fx-link" href="#pulse">← 所有话题</a>'+eventCard(chosen,true)+guide;
    const result=hits.slice(0,more).map((g,i)=>eventCard(g,i===0)).join('');
    return intro+strip+tabs([['all','多源对照'],['hedge','含推测/待核实 '+hedgeCount],['mixed','媒体 × 热榜'],['primary','含机构原站'],['single','单一来源']],range,'range')+
      '<details class="panel fx-box" id="comparePair"><summary>自己选两篇报道对读</summary></details>'+ (selectedEvent?hint('当前快照已不含该话题，显示本期内容。'):'')+
      (result||none('暂无匹配的话题，试试其他筛选或搜索词。'))+(hits.length>more?act('more','查看更多'):'')+guide;
  }
  function changes(){
    const source=delta.get(filter||'digest');
    const list=[['digest','简报'],['news','新闻'],['hot','热搜']];
    const intro=mast('信息差  /  更新','离开后，发生了什么','分别比较本浏览器前后两次打开时的快照。未打开过的栏目从本次开始记录。')+tabs(list,filter||'digest','delta');
    if(!source)return intro+none('暂时无法读取该栏目。');
    if(!source.previous)return intro+none('这是本机的第一份记录。下次再来，就能看出有哪些新内容。','<a class="fx-link" href="#pulse">先看本期对照 →</a>');
    const {previous,at,added,changed,moved}=source;
    return intro+hint(stamp(previous)+' → '+stamp(at)+' · 新收录 '+added.length+' · 标题变化 '+changed.length+' · 排名变化 '+moved.length)+
      feed([...added,...changed.map(x=>({...x,category:'标题有变化'})),...moved],'两次快照间没有检测到变化。');
  }
  function timeline(){
    const threads=state.data.threads?.threads||[];
    const past=state.data.journal?.past||[];
    const q=query();
    const matchesTopic=(t)=>matches(q,t.title,t.development,t.events?.map(e=>e.topic));
    const cards=threads.filter(matchesTopic).map(t=>`<details class="panel fx-event"><summary><small>${esc(t.category)} · ${t.events?.length||0} 个节点</small><h2>${esc(t.title)} ${icon('down')}</h2></summary>
      <div class="fx-content"><p>${esc(t.development)}</p>${axis((t.events||[]).map(e=>({date:e.date,title:e.topic,kind:'daily'})))}
      ${followBtn(t.title)}${(t.sources||[]).slice(0,5).map(s=>external(s.url,esc(s.title)+' ↗','fx-ref')).join('')}</div></details>`).join('');
    const events=past.filter(p=>matches(q,p.title,p.category));
    return mast('信息差  /  时间线','事件追踪','搜索人名、公司或议题，沿着标题回到当日材料。',stat(threads.length,'专题'))+
      (cards||'')+`<section class="panel fx-box"><h2>近期存档 · ${events.length}</h2>${events.length?axis(events.slice(0,more)):hint('没有找到匹配的事件。')}${events.length>more?act('more','更早的记录'):''}</section>`;
  }
  function globe(){
    const rows=mapEntries(state.data,base().rows);
    const channels=new Set(rows.map(r=>r.channel));
    const names=[['news','新闻'],['hot','热搜'],['digest','简报']].filter(([key])=>channels.has(key));
    const cached=names.some(([key])=>offlineCopy(state.data[key]));
    const limited=!channels.has('news')||!channels.has('hot');
    const available=names.map(([k,label])=>label+(offlineCopy(state.data[k])?'副本':'')).join('、');
    const date=channels.has('digest')?state.data.digest?.date:'';
    const info=!rows.length?'暂时没有可定位的内容。联网打开一次地图后可离线回看。':
      cached||limited?'当前使用'+available+(date?'（简报日期 '+date+'）':'')+'。'+
        (limited?'只展示已读取的内容。':'')+(cached?'联网后可更新，原文链接需联网打开。':''):'';
    const groups=locate(rows.filter(r=>qmatch(query(),r)));
    const chosen=groups.find(g=>g.name===area)||
      groups.filter(g=>g.lon!=null&&g.items.length).sort((a,b)=>b.items.length-a.items.length)[0]||
      groups.find(g=>g.items.length)||groups.at(-1);
    const pins=groups.filter(g=>g.lon!=null&&g.items.length).map(g=>act('area',g.items.length,g.name,`aria-label="${g.name} ${g.items.length} 条" aria-pressed="${g===chosen}" title="${g.name}" style="left:${(g.lon+180)/3.6}%;top:${(85-g.lat)/1.48}%"`)).join('');
    return mast('信息差  /  世界','热点在哪里','按标题中的地名粗分，圆点为区域示意。一条新闻可能涉及多个地区。')+
      (info?hint(info):'')+
      `<div class="panel fx-geo"><div class="fx-map">${pins}</div><small>Natural Earth · 陆地轮廓，不表示行政区划</small></div>`+
      tabs(groups.map(g=>[g.name,g.name+' '+g.items.length]),chosen.name,'area')+'<h2>'+esc(chosen.name)+'</h2>'+feed(chosen.items);
  }
  function annals(){
    const {journal,history}=state.data;
    const days=journal?.calendar||[];
    const current=days.find(d=>d.day===focusDay)||days[0];
    const day=current?.day||journal?.day||new Date().toISOString().slice(0,10);
    const same=(history?.dates||[]).filter(d=>d.slice(5)===day.slice(5)&&d!==day);
    const lang=current?.lang==='en'?'en':'zh';
    const url='https://'+lang+'.wikipedia.org/wiki/'+(lang==='en'?new Date(day+'T12:00:00Z').toLocaleDateString('en-US',{month:'long',day:'numeric',timeZone:'UTC'}).replace(' ','_'):(+day.slice(5,7))+'月'+(+day.slice(8))+'日');
    const events=(current?.items||[]).filter(x=>matches(query(),x.title,x.year));
    return mast('信息差  /  往年今日',day.slice(5).replace('-',' 月 ')+' 日','回望同一天，点击年份旁的标题查看相关词条。')+
      tabs(days.map(d=>[d.day,d.day.slice(5)]),day,'day')+(journal?.day!==day?hint('正在查看 '+day+' 的已存资料。'):'')+
      same.map(d=>'<a class="fx-link" href="#digest/'+esc(d)+'">本站往年简报 · '+esc(d)+'</a>').join('')+
      (events.length?`<section class="panel fx-box"><ol class="fx-axis">${events.map(e=>'<li><time>'+esc(e.year)+' 年</time>'+external(e.url||url,esc(e.title)+' ↗')+'</li>').join('')}</ol></section>`:none('没有可展示的历史条目，可直接查看当日百科。'))+
      '<p class="fx-hint">'+external(url,'维基百科贡献者 · '+esc(day.slice(5))+' ↗')+' · '+external('https://creativecommons.org/licenses/by-sa/4.0/','CC BY-SA 4.0')+' · 事件摘选及排版调整</p>';
  }
  function watched(){
    const {groups,rows}=base();
    const pinned=groups.filter(g=>book.follows.includes(text(g.title,96))).flatMap(g=>g.items);
    const threads=(state.data.threads?.threads||[]).filter(t=>book.follows.includes(text(t.title,96)))
      .flatMap(t=>t.sources||[]).filter(s=>s.title&&safeUrl(s.url));
    const hits=book.follows.length?[...rows,...feedRows(book)].filter(it=>book.follows.some(k=>hitFollow(it,k))):[];
    const unique=new Map();
    for(const row of [...pinned,...threads,...hits])if(!unique.has(row.url))unique.set(row.url,row);
    return [...unique.values()];
  }
  function follow(){
    const rows=watched();
    return mast('我的  /  关注','只看我关心的','添加人名、公司、行业或事件标题。只在此浏览器匹配，不会上传关注词。',stat(rows.length,'匹配结果'))+
      `<form class="fx-form" data-form="follow"><input name="keyword" aria-label="新增关注" required maxlength="96" placeholder="例如 人工智能、SpaceX"><button class="solid">添加关注</button></form>
        <div class="fx-tabs">${book.follows.map(k=>act('watch',esc(k)+' ×',k)).join('')}</div>`+
      (book.follows.length?act('shareFollows','导出纯关键词方案'):'')+feed(rows,'暂无匹配内容，可在报道对照中直接关注事件。');
  }
  function library(){
    const folders=[...new Set(book.saved.map(x=>x.group).filter(Boolean))];
    const matchesFolder=x=>!folder||x.group===folder;
    const rows=book.saved.filter(x=>matchesFolder(x)&&(stage==='all'||x.done===(stage==='done'))&&qmatch(query(),x));
    return mast('我的  /  阅读','稍后读','保存标题、摘要和原文链接。资料下榜后，仍可阅读已存摘要、整理分组和笔记。',stat(book.saved.filter(x=>!x.done).length,'待读'))+
      tabs([['todo','待读'],['done','已读'],['all','所有条目']],stage,'stage')+
      (folders.length?tabs([['','所有分组'],...folders.map(s=>[s,s])],folder,'folder'):'')+
      (rows.length?rows.map(x=>`<article class="panel fx-box" data-story-url="${esc(x.url)}"><small>${esc(x.source)}　${esc(x.group)}</small>
        <h2>${external(x.url,esc(x.title)+' ↗','fx-out')}</h2><p>${esc(x.summary)}</p>
        ${x.note?'<blockquote>'+esc(x.note)+'</blockquote>':''}
        <div class="fx-between">${act('done',x.done?'移回待读':'标记已读',x.url)}${act('remove','移除',x.url)}</div>
        <details><summary>分组与笔记</summary><form data-form="note" data-id="${esc(x.url)}">
        <label>分组<input name="group" maxlength="30" value="${esc(x.group)}" placeholder="例如 研究资料"></label>
        <label>笔记<textarea name="note" maxlength="2400" rows="3">${esc(x.note)}</textarea></label>
        <button class="solid">保存笔记</button></form></details></article>`).join(''):none('还没有符合条件的阅读条目。','<a href="#news" class="fx-link">去新闻里挑选 →</a>'))+privacy();
  }
  function privacy(){
    return `<details class="panel fx-box"><summary>阅读备份与隐私</summary>
      ${hint('阅读备份含关注词、收藏、已读、笔记、布局和订阅内容。文件未加密，请妥善保管。不会导出凭据或问答。导入后合并条目，同一链接保留本机笔记。')}
      <div class="fx-tabs">${act('backup','导出阅读备份')}<label class="fx-link">导入阅读备份<input data-import="backup" type="file" accept=".json" hidden></label></div>
      ${hint('清除会移除本浏览器的本站偏好、封面、记录、旧密钥和密文、离线内容，并重载。云端账号、其他设备、下载文件和服务商处的密钥不受影响。')}
      ${act('wipe','清除本机全部站点记录')}</details>`;
  }
  function subscriptions(){
    return mast('我的  /  订阅','私人订阅架','手动更新 RSS / Atom，最多 24 个来源，每个保存近 16 条。只有你点击读取或更新时，浏览器才会连接对应站点。')+
      `<section class="panel fx-box"><form class="fx-form" data-form="rss">
      <input name="url" required type="url" maxlength="1600" placeholder="https://example.org/feed.xml" aria-label="订阅网址">
      <button class="solid" ${feedBusy?'disabled':''}>读取并订阅</button></form>
      ${hint('仅用无私密参数的公开 HTTPS 地址，来源可获知你的网络地址。遇到跨域限制，可先在浏览器下载 XML，再选中本机文件导入，不经第三方代理。')}
      <label>导入已下载的 RSS 或 Atom 文件（相对链接将按上方网址解析）<input type="file" accept=".rss,.atom,.xml,application/xml" data-import="rss"></label>
      <p role="status">${esc(readerError||feedBusy)}</p></section>
      ${book.feeds.map(f=>`<div class="panel fx-box"><div class="fx-between"><b>${external(f.url,esc(f.name)+' ↗')}</b><small>${esc(showDate(f.at))} · ${f.rows.length} 条</small></div>
       <div class="fx-between">${act('update','更新订阅',f.url,feedBusy?'disabled':'')}${act('dropFeed','取消订阅',f.url)}</div></div>`).join('')}`+
      feed(feedRows(book),'尚无匹配条目，导入后可在这里检索和保存。');
  }
  function status(){
    const d=state.data,j=d.journal,a=d.meta?.ai,age=(Date.now()-Date.parse(d.meta?.updatedAt))/36e5;
    const details=new Map();
    for(const p of d.hot?.platforms||[])details.set('hot/'+p.id,{href:'#hot/'+encodeURIComponent(p.id),info:p.alternate?p.description:p.error||''});
    for(const c of d.news?.categories||[])for(const sub of c.subs||[])for(const f of sub.sources||[]){
      const info=[f.via,Number.isInteger(f.kept)?'选入 '+f.kept+' 条':'',f.error?'首选入口 · '+f.error:'',f.backupError?'备用 · '+f.backupError:''].filter(Boolean).join(' / ');
      details.set(c.id+'/'+sub.id+'/'+f.name,{href:f.kept?'#news/'+encodeURIComponent(f.name):'',info});
    }
    const records=(j?.status||[]).map(r=>({...r,...details.get(r.key)}));
    // 论文和模型独立维护各自的时间，不把未更新的索引计作健康新闻源。
    if(d.papers&&!d.papers.partial)for(const channel of d.papers.status||[]) {
      const {name,count,cross,stale}=channel,group=natureSources[name];
      if(!group?.codes)continue;
      const tab=group.key||'journals/'+group.codes[0];
      records.push({key:'papers/'+name+'/'+cross,name:'论文库 · '+name+(cross?' · 跨刊':''),count,
        reason:stale?(count?'沿用题录':'未取得题录'):'',href:'#papers/'+tab,
        info:(cross?'OpenAlex':'期刊索引')+' · '+(channel.updatedAt?.slice(0,10)||'无日期')});
    }
    const history=d['ai-history'];
    if(validCatalog(history)) {
      const months=history.months,last=months.at(-1);
      const sum=key=>months.reduce((n,m)=>n+m[key],0);
      records.push({key:'benchmark/history',name:'模型历史 · 快照',count:sum('count'),href:'#trends',
        reason:d.airank?.updatedAt&&Date.parse(last.at)<Date.parse(d.airank.updatedAt)?'历史待同步':'',
        info:`${months[0].start} 至 ${last.end} · 共 ${sum('days')} 天 · 总榜 ${sum('rankDays')} 天 · 报价 ${sum('priceDays')} 天`});
    }
    if(d.airank) {
      const index=currentV2(d.airank);
      for(const source of index.sources) {
        records.push({key:'benchmark/'+source.key,name:'总榜 v2 · '+source.label,count:source.rows.length,
          reason:source.reason||(!source.used?'无入榜匹配':''),href:source.rows.length?'#benchmarks/'+source.key:'#airank/v2/method',
          info:(source.fetchedOnly?'采集日 ':'原榜日期 ')+(source.date||'未知')+' · '+source.stats.n+' 个参照 · 匹配 '+source.used+' 个入榜模型'});
      }
      for(const [key,title] of Object.entries({fresh:'新上架',usage:'Token 用量',mathArena:'MathArena',terminalBench:'Terminal-Bench',eqBench:'EQ-Bench'})) {
        const board=d.airank.boards?.[key],count=board?.items?.length||0;
        records.push({key:'benchmark/'+key,name:'原始榜 · '+title,count,reason:!count?'暂无数据':board.stale||d.airank.stale?'沿用旧版':'',
          href:count?'#benchmarks/'+key:'#benchmarks',info:board?.date?'原榜日期 '+board.date:'采集日 '+(board?.updatedAt?.slice(0,10)||'未知')});
      }
    }
    const flagged=records.filter(r=>r.reason);
    const tophubFlagged=flagged.filter(r=>r.key?.startsWith('hot/')&&TOPHUB_IDS.has(r.key.slice(4)));
    const alertGroups=[];
    if(tophubFlagged.length>=2){
      alertGroups.push(`<details class="panel fx-box fx-alert-group"><summary><b>集中异常：TopHub 上游波动</b><span>影响 ${tophubFlagged.length} 个热榜平台（点击展开明细）</span>${icon('down',16)}</summary><div class="fx-alert-list">${tophubFlagged.map(r=>`<span>${r.href?'<a href="'+esc(r.href)+'">'+esc(r.name)+' ↗</a>':esc(r.name)}${r.info?' · '+esc(r.info):''}</span>`).join('')}</div></details>`);
    }
    const restFlagged=flagged.filter(r=>!tophubFlagged.includes(r));
    const byReason=new Map();
    for(const r of restFlagged){const k=r.reason;if(!byReason.has(k))byReason.set(k,[]);byReason.get(k).push(r);}
    for(const [reason,items] of byReason){
      if(items.length>=3){
        alertGroups.push(`<details class="panel fx-box fx-alert-group"><summary><b>批量提示：${esc(reason)}</b><span>共 ${items.length} 项（点击展开）</span>${icon('down',16)}</summary><div class="fx-alert-list">${items.map(r=>`<span>${r.href?'<a href="'+esc(r.href)+'">'+esc(r.name)+' ↗</a>':esc(r.name)}</span>`).join('')}</div></details>`);
      }
    }
    return mast('我的  /  运行','站点运行状态','快照时间 '+(stamp(d.meta?.updatedAt)||'未知')+' · 北京时间。新闻和热搜参考近 13 轮数量。论文库和 AI 榜显示各入口本期状态。',stat(records.length,'检查项'))+
      '<div class="fx-tabs"><a class="fx-link" href="./account.html#offline">离线包与应急恢复 ↗</a></div>'+
      (d.airank?.boards?.benchGecko?`<p class="fx-source-note">${external('https://benchgecko.ai/','Source: BenchGecko')} · <a href="#airank/v2/method">核对总榜计分来源</a></p>`:'')+
      (age>12?none('数据超过 12 小时未更新，请检查网络或自动任务。'):'')+
      alertGroups.join('')+
      `<div class="fx-pair"><section class="panel fx-box"><h2>数据新鲜度</h2>
      ${[['digest','简报'],['daily','日榜'],['news','新闻'],['papers','论文库'],['hot','热搜'],['airank','AI 榜'],['journal','历史索引']].map(([k,n])=>`<p class="fx-between"><a href="#${k==='journal'?'annals':k}">${n} ↗</a> <span>${esc(d[k]?.partial?'仅新闻精选':d[k]?.date||stamp(d[k]?.updatedAt)||'未载入')}${d[k]?.stale?' · 沿用':''}</span></p>`).join('')}</section>
      <section class="panel fx-box"><h2>生成与用量</h2>
      ${a?`<p>${esc(({local:'本地模型',remote:'远程模型',rules:'规则摘要'})[a.mode]||a.mode)} · 本轮 ${esc(a.calls)} / ${esc(a.limit)} 次调用</p>
      <p>调用失败 ${esc(a.failed)} 次，拦截 ${esc(a.blocked)} 次。</p>`:hint('当前快照没有模型用量记录。')}
      ${hint('统计本轮后台生成次数，不含个人问答或供应商账单。来源无条目、沿用、使用备用，或条数低于历史中位数的 35%（至少 3 轮且中位数 ≥ 5）都会提示。')}</section></div>`+
      tabs([['all','全部 '+records.length],['flag','需关注 '+flagged.length]],issue,'issue')+
      '<div class="panel fx-box">'+(issue==='flag'?flagged:records).filter(r=>matches(query(),r.name,r.reason,r.info)).map(r=>
        `<div class="fx-between fx-health"><span>${r.href?'<a href="'+esc(r.href)+'">'+esc(r.name)+' ↗</a>':esc(r.name)}${r.info?'<small class="fx-source-note">'+esc(r.info)+'</small>':''}</span><small>${esc(r.count)} 条 ${r.median!=null?'· 中位 '+esc(r.median):''} ${tag(r.reason||'正常')}</small></div>`).join('')+'</div>';
  }
  function desk(){
    const d=state.data,groups=base().groups;
    const parts={
      today:['digest',d.digest?.items?.map(i=>({title:i.topic}))],
      updates:['changes',delta.get('digest')?.previous?delta.get('digest').added:[]],
      focus:['follow',watched()],later:['library',book.saved.filter(x=>!x.done)],
      hot:['pulse',groups.filter(x=>x.channels>1).map(x=>({title:x.channels+' 个来源 · '+x.title,hash:'pulse/'+x.id}))],
      weather:['weather',d.weather?.cities?.filter(c=>c.current).map(c=>({title:c.name+'　'+c.current.temp+'° · '+c.current.text}))],
      projects:['github',d.github?.items?.map(x=>({title:x.repo+' · '+(x.what||x.desc),url:x.url}))],
      archive:['daily',d.history?.dates?.map(day=>({title:day,hash:'daily/'+day}))],
      feed:['subscriptions',feedRows(book)]
    };
    function line(r,i,route){
      const title=`<small>0${i+1}</small>${esc(text(r.title,70))}`;
      if(r.url&&safeUrl(r.url))return `<div data-story-url="${esc(r.url)}">${external(r.url,title,'fx-line fx-out')}</div>`;
      const g=groups.find(x=>x.title===r.title);
      return `<a class="fx-line" href="#${esc(r.hash||(g?'pulse/'+g.id:route))}">${title}</a>`;
    }
    const widget=k=>{
      const [route,lines]=parts[k],rows=(lines||[]).filter(s=>matches(query(),s.title)).slice(0,4);
      return `<section class="panel fx-box fx-widget" data-unit="${k}" draggable="${editing}">
      <div class="fx-between"><h2>${units[k]}</h2><a class="fx-link" href="#${route}">打开 ↗</a></div>
      ${editing?`<div class="fx-tabs">${act('up','前移',k)}${act('down','后移',k)}${act('hide','隐藏',k)}</div>`:''}
      ${rows.length?rows.map((r,i)=>line(r,i,route)).join(''):hint('暂无匹配内容。点击打开查看或设置。')}</section>`;
    };
    const home=prefs.get('home')==='desk';
    return mast('我的  /  私人首页','工作台','按你喜欢的顺序阅读。拖动卡片或使用前移、后移，布局会自动保存。')+
      `<div class="fx-tabs"><a class="fx-link" href="./account.html#desk">账号与同步 ↗</a><a class="fx-link" href="./account.html#offline">离线与应急 ↗</a>${act('edit',editing?'完成布局':'调整布局')}${act('home',home?'恢复简报为首页':'设为我的首页')}
      ${act('layoutFile','导出布局')}<label class="fx-link">导入分享方案<input type="file" data-import="plan" accept=".json" hidden></label></div>
      ${editing?'<div class="fx-tabs">'+Object.keys(units).filter(k=>!layout.includes(k)).map(k=>act('add','＋ '+units[k],k)).join('')+act('defaults','恢复布局')+'</div>':''}
      <div class="fx-grid">${layout.map(widget).join('')}</div>`+privacy();
  }
  function outsideView(){
    const {views,items}=outside(base().rows,state.read,book.follows);
    const choices=[...views].sort((a,b)=>b[1]-a[1]);
    return mast('信息差  /  新视角','视野之外','优先展示你较少打开的栏目。跳过已读、已关注和沿用条目，每个栏目选一条。',stat(views.size,'读过的栏目'))+
      hint(choices.length?'在本期仍可匹配的阅读记录中，打开较多的是 '+choices.slice(0,4).map(([k,n])=>k+' '+n).join(' · ')+'。仅供发现新内容。':'本机暂无匹配的阅读记录，先看看不同栏目。')+feed(items);
  }
  const views={desk,changes,pulse,globe,annals,timeline,library,follow,outside:outsideView,subscriptions,status,community};
  function page(){
    list=new Map();
    return '<section class="fx">'+views[state.view]()+'</section>';
  }
  function reset(param){
    selectedEvent=param;range='all';area=filter=folder=focusDay='';more=16;stage=param==='all'?'all':'todo';issue='all';editing=false;
  }
  function layoutSave(){
    if(!prefs.set('desk',JSON.stringify(layout)))notify('布局仅本次有效');
    render();
  }
  function move(k,to){
    const old=layout.indexOf(k);
    if(old<0||to<0||to>=layout.length||to===old)return;
    layout.splice(old,1);layout.splice(to,0,k);layoutSave();
  }
  main.addEventListener('dragstart',e=>{
    const k=e.target.closest('[data-unit]')?.dataset.unit;
    if(editing&&k){drag=k;e.dataTransfer.setData('text/plain',k);e.dataTransfer.effectAllowed='move';}
  });
  main.addEventListener('dragover',e=>{if(drag&&editing&&e.target.closest('[data-unit]'))e.preventDefault()});
  main.addEventListener('drop',e=>{
    if(!drag||!editing)return;
    e.preventDefault();move(drag,layout.indexOf(e.target.closest('[data-unit]')?.dataset.unit));drag='';
  });
  main.addEventListener('dragend',()=>{drag=''});
  function save(r){
    if(!r?.url||!safeUrl(r.url)||r.url.length>2400)return notify('这条链接无法保存');
    if(book.saved.some(s=>s.url===r.url)){location.hash='library/all';return}
    if(book.saved.length>=400)return notify('已存 400 条，请先导出并整理旧条目');
    book=cleanBook({...book,saved:[r,...book.saved]});
    if(store())notify('已加入稍后读');
    if(state.view==='news'||state.view==='papers')render();
  }
  let feedEpoch=0;
  async function updateFeed(raw,file){
    const url=feedUrl(raw);
    if(!url)return notify('请先填写不含凭据的公开 HTTPS 订阅网址');
    if(feedBusy)return;
    if(book.feeds.length>=24&&!book.feeds.some(f=>f.url===url))return notify('请先整理已有的 24 个订阅');
    const request=++feedEpoch;
    readerError='';feedBusy='正在读取 '+new URL(url).hostname+'…';
    render();
    try{
      const f=file?parseFeed(await file.text(),url):await readFeed(url);
      if(request!==feedEpoch)return;
      book.feeds=[f,...book.feeds.filter(x=>x.url!==url)];
      store();readerError='更新完成，共 '+f.rows.length+' 条';
    }catch{
      readerError='读取失败。请检查地址、文件格式或站点跨域许可。旧条目已保留，可试试导入 XML。';
    }finally{
      feedBusy='';
      if(state.view==='subscriptions'){
        render();
        const input=main.querySelector('[data-form="rss"] input');
        if(input)input.value=url;
      }
    }
  }
  async function wipe(){
    if(navigator.onLine===false)return notify('请联网后清除，以便恢复离线应用。');
    if(!confirm('删除本站全部本机记录和密文，包括账号副本、未同步的改动、答题记录和私人计划？请先导出需要保留的学习进度，确认已备份并关闭其他本站标签页。此操作无法撤销。'))return;
    feedEpoch++;
    let ok=true;
    if('indexedDB' in window){
      try{const {signOutDevice}=await import('./account-device.js?v=53');await signOutDevice(true)}catch{ok=false}
    }
    try{
      for(const k of Object.keys(localStorage))if(k.startsWith('infodiff-'))localStorage.removeItem(k);
      for(const k of Object.keys(sessionStorage))if(k.startsWith('infodiff-'))sessionStorage.removeItem(k);
    }catch{ok=false}
    try{
      if('serviceWorker' in navigator){
        const reg=await navigator.serviceWorker.getRegistration();
        if(reg?.scope===new URL('./',location.href).href)await reg.unregister();
      }
      if('caches'in window)for(const k of await caches.keys())if(/^infodiff-(?:(?:reader-)?v\d+|rescue-v1|rescue-set-[a-f0-9]{32})$/.test(k))await caches.delete(k);
    }catch{ok=false}
    if(!ok)alert('部分数据未能清除，请在浏览器设置中清理本站存储。');
    location.reload();
  }
  main.addEventListener('submit',e=>{
    const f=e.target,action=f.dataset.form;
    if(!action)return;
    e.preventDefault();
    const data=new FormData(f);
    if(action==='rss')return updateFeed(data.get('url'));
    if(action==='follow'){
      const k=text(data.get('keyword'),96);
      if(!k)return;
      if(book.follows.length>=80)return notify('最多关注 80 个主题');
      book.follows=[...new Set([k,...book.follows])];
    }else if(action==='note'){
      const entry=book.saved.find(x=>x.url===f.dataset.id);
      if(!entry)return;
      entry.group=text(data.get('group'),30);entry.note=text(data.get('note'),2400);folder='';
    }else return;
    if(store())notify('已保存');
    render();
  });
  main.addEventListener('change',async e=>{
    if(e.target.matches('[data-pair]')){
      const row=base().rows.find(it=>it.url===e.target.value);
      if(row) {
        choices[Number(e.target.dataset.pair)]=row.url;
        e.target.closest('.fx-select').querySelector('.fx-picked').innerHTML=sourceLink(row);
      }
      return;
    }
    const file=e.target.files?.[0],type=e.target.dataset.import;
    if(!file||!type)return;
    if(file.size>5_000_000)return notify('文件过大');
    if(type==='rss')return updateFeed(main.querySelector('[data-form="rss"] input').value,file);
    try{
      const raw=await file.text();
      if(type==='backup'){
        const next=parseExport(raw);
        if(!confirm('合并 '+next.book.saved.length+' 条阅读记录、'+next.book.feeds.length+' 个订阅和关注词，并采用备份布局？不会自动联网。'))return;
        book=cleanBook({saved:[...book.saved,...next.book.saved.filter(r=>!book.saved.some(b=>b.url===r.url))],
          follows:[...new Set([...book.follows,...next.book.follows])],feeds:[...book.feeds,...next.book.feeds.filter(f=>!book.feeds.some(b=>b.url===f.url))]});
        for(const k of ['favs','read']){
          state[k]=new Set([...state[k],...next[k]]);
          prefs.set(k,JSON.stringify([...state[k]]));
        }
        layout=cleanLayout(next.layout);
      }else{
        const plan=JSON.parse(raw);
        if(plan?.version!==1)throw Error();
        if(plan.format==='infodiff-desk'&&Array.isArray(plan.layout)&&plan.layout.some(k=>typeof k==='string'&&Object.hasOwn(units,k)))layout=cleanLayout(plan.layout);
        else if(plan.format==='infodiff-follows'&&Array.isArray(plan.follows))book=cleanBook({...book,follows:[...new Set([...book.follows,...plan.follows])]});
        else throw Error();
      }
      if(store())notify('导入完成');
      layoutSave();
    }catch{notify('无法导入，请选择对应类型的 JSON 文件')}
  });
  main.addEventListener('click',async e=>{
    const ref=e.target.closest('[data-story-url]');
    if(ref&&e.target.closest('.fx-out')){
      state.read.add(ref.dataset.storyUrl);
      while(state.read.size>3000)state.read.delete(state.read.values().next().value);
      prefs.set('read',JSON.stringify([...state.read]));
    }
    const b=e.target.closest('button[data-fx]');
    if(!b)return;
    const {fx,val:v}=b.dataset;
    if(fx==='wipe')return wipe();
    if(fx==='planSample')return saveFile('infodiff-layout.json',JSON.stringify({format:'infodiff-desk',version:1,layout:['hot','projects','focus','today','feed','later']}));
    if(fx==='keywordSample')return saveFile('infodiff-follows.json',JSON.stringify({format:'infodiff-follows',version:1,follows:['人工智能','开源','航天','气候']}));
    if(fx==='backup')return saveFile('infodiff-reader.json',buildExport(book,state.read,state.favs,layout));
    if(fx==='layoutFile')return saveFile('infodiff-layout.json',JSON.stringify({format:'infodiff-desk',version:1,layout}));
    if(fx==='shareFollows')return saveFile('infodiff-follows.json',JSON.stringify({format:'infodiff-follows',version:1,follows:book.follows}));
    if(fx==='eventLink'){
      const url=new URL(location.href);url.search='';url.hash='pulse/'+v;
      try{await navigator.clipboard.writeText(url.href);notify('已复制本期话题链接')}catch{prompt('请复制本期链接',url.href)}
      return;
    }
    if(fx==='update')return updateFeed(v);
    if(fx==='save'){
      const r=list.get(v);
      if(!r)return;
      save(r);b.setAttribute('aria-pressed','true');b.innerHTML=icon('bookmark',15)+'已存';return;
    }
    if(fx==='watch'){
      const k=text(v,96);
      if(book.follows.includes(k))book.follows=book.follows.filter(x=>x!==k);
      else if(book.follows.length<80)book.follows.unshift(k);
      else return notify('最多关注 80 个主题');
      store();
      if(state.view!=='follow'){b.setAttribute('aria-pressed',String(book.follows.includes(k)));b.textContent=book.follows.includes(k)?'已关注':'＋ 关注';return}
    }else if(fx==='remove'){
      if(!confirm('移除该条目及其笔记？'))return;
      book.saved=book.saved.filter(x=>x.url!==v);folder='';store();
    }else if(fx==='done'){
      const r=book.saved.find(x=>x.url===v);if(!r)return;
      r.done=!r.done;
      if(r.done){state.read.add(r.url);prefs.set('read',JSON.stringify([...state.read]));}
      store();
    }else if(fx==='dropFeed'){
      if(!confirm('取消订阅并清除它的本机摘要？'))return;
      feedEpoch++;book.feeds=book.feeds.filter(f=>f.url!==v);store();
    }else if(fx==='edit')editing=!editing;
    else if(fx==='defaults'){layout=defaultLayout.slice();return layoutSave()}
    else if(fx==='home'){prefs.set('home',prefs.get('home')==='desk'?'':'desk');notify('已更新下次打开无片段网址时的首页')}
    else if(fx==='up'||fx==='down')return move(v,layout.indexOf(v)+(fx==='up'?-1:1));
    else if(fx==='hide'){
      if(layout.length===1)return notify('请至少保留一个栏目');
      layout=layout.filter(x=>x!==v);return layoutSave();
    }else if(fx==='add'){if(!layout.includes(v))layout.push(v);return layoutSave()}
    else if(fx==='range')range=v;
    else if(fx==='day')focusDay=v;
    else if(fx==='stage')stage=v;
    else if(fx==='delta')filter=v;
    else if(fx==='area')area=v;
    else if(fx==='folder')folder=v;
    else if(fx==='issue')issue=v;
    else if(fx==='more')more+=24;
    else return;
    if(fx!=='more')more=16;
    render();
    if(fx==='area')main.querySelector('.fx-tabs [aria-pressed=true]')?.scrollIntoView({block:'nearest'});
  });
  function restoreProfile(){book=loadBook();if(!editing)layout=cleanLayout(decode('desk',null))}
  return {page,capture,reset,save,restoreProfile,has:url=>book.saved.some(x=>x.url===url),count:()=>delta.get('digest')?.previous?delta.get('digest').added.length:null};
}
