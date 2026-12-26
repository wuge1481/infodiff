import {esc,icon,matches} from './ui.js?v=31';
import {article} from './feeds.js?v=31';
import {natureSources,natureRecord,natureJournals,multidisciplinary} from './nature.js?v=31';

const topics=Object.entries(natureSources);
 const sections=[['all','全部'],...topics.filter(([,v])=>v.key).map(([name,v])=>[v.key,name.replace('Nature ','')]),['journals','单刊'],['cross','跨刊']];
 const nameOf=key=>sections.find(([k])=>k===key)?.[1];
 const scope=key=>key==='cross'?multidisciplinary:[...topics.filter(([,v])=>key==='all'||(v.key||'journals')===key).flatMap(([,v])=>v.codes),...(key==='journals'?[]:multidisciplinary)];
 const inGroup=(key,it)=>key==='all'||(key==='cross'?it.via==='OpenAlex 跨刊':(natureSources[it.source]?.key||'journals')===key);
 const channel=(name,cross)=>`${name.replace(/^Nature /,'')}${cross?' · 跨刊':''}`;
 const max=15;
 const cache=new WeakMap();

 function paperState([group,code]=[]) {
   const key=nameOf(group)?group:'all';
   const selected=scope(key).find(n=>String(n)===code);
   return {key,code:selected||0,limit:max,days:30};
 }
 function newsPapers(news) {
   const items=new Map();
   for (const cat of news.categories)for(const sub of cat.subs)for(const it of sub.items){
     if(natureRecord(it.url)&&natureSources[it.source]?.codes)items.set(it.url,it);
   }
   return {partial:true,updatedAt:news.updatedAt,items:[...items.values()].sort((a,b)=>(b.publishedAt||'').localeCompare(a.publishedAt||''))};
 }
 function records(data) {
   if(!cache.has(data)) {
     const seen=new Set(),rows=[];
     for(const it of data.items) {
       const paper=natureRecord(it?.url);
       if(!paper||paper.url!==it.url||!natureSources[it.source]?.codes||seen.has(it.url))continue;
       seen.add(it.url);
       rows.push({it,paper});
     }
     cache.set(data,rows);
   }
   return cache.get(data);
 }
 function sourceReport(data) {
   if(data.partial)return '<p class="warn">论文库暂时无法读取，先展示分类新闻中的论文精选。联网后点刷新重试。</p>';
   const feeds=data.status||[];
   const fail=feeds.filter(s=>s.stale);
   return `<details class="pl-report"><summary>查看选刊与采集范围 ${fail.length?` · ${fail.length} 路未更新`:''} ${icon('down',14)}</summary>
     <p>收录近 30 天可核对 DOI 的题录。专题选刊采用 Europe PMC 与 Crossref，综合期刊按 OpenAlex 主学科补充。按索引的发表日排序，含研究、评论等类型。收录数量受接口上限、索引延迟和分类差异影响，可能与官网有出入。原文访问权限由期刊决定。</p>
     <div>${feeds.map(s=>`<div><b>${esc(channel(s.name,s.cross))}</b><span>${esc(s.count)} 条</span><small>${s.stale?s.count?'沿用':'未取得':'更新'} ${esc(s.updatedAt?.slice(0,10)||'')}</small></div>`).join('')}</div>
   </details>`;
 }
 function renderPapers(data,state,empty) {
   const cfg=state.papers||paperState(), {key,code,days,limit}=cfg;
   const all=records(data);
   const latest=Date.parse(data.updatedAt?.slice(0,10));
   const subset=all.filter(({it})=>inGroup(key,it)&&(days===30||Date.parse(it.publishedAt)>=latest-6*86400000));
   const count=new Map();
   for(const {paper} of subset)count.set(paper.code,(count.get(paper.code)||0)+1);
   const rows=subset.filter(({it,paper})=>(!code||paper.code===code)
     &&(state.filter!=='unread'||!state.read.has(it.url))&&(state.filter!=='favs'||state.favs.has(it.url))
     &&matches(state.query,it.title,it.titleZh,paper.journal.title,paper.doi,it.topic,it.source,it.via,it.publishedAt,it.url));
   const groups=sections.map(([k,name])=>{
     const n=all.filter(({it})=>inGroup(k,it)).length;
     return `<a href="#papers${k==='all'?'':'/'+k}" ${key===k?'aria-current="page"':''}>${name}<small>${n}</small></a>`;
   });
   const codes=scope(key).sort((a,b)=>natureJournals[a].title.localeCompare(natureJournals[b].title,'en'));
   const filled=new Set(all.map(r=>r.paper.code));
   const option=(id,name,selected)=>`<option value="${esc(id)}"${selected===id?' selected':''}>${esc(name)}</option>`;
   const multi=multidisciplinary.map(c=>natureJournals[c].title).join(' 和 ');
   const topic=topics.find(([,v])=>v.key===key)?.[1];
   const hint=topic?`专题含 ${topic.codes.length} 本选刊及两本综合刊的相关论文。`:
     key==='cross'?`从 ${multi} 中按主学科选取，同时计入三个专题。`:
     key==='journals'?'单独收录 Nature、Nature Chemistry 和 Nature Reviews Drug Discovery。':
     `三个专题共 ${scope('all').length-scope('journals').length-multidisciplinary.length} 本选刊，另有 3 本单刊和 2 本综合刊。跨刊记录同时计入对应专题。`;
   return `<div class="pl">
     <header class="pl-cover">
       <div><div class="ix-eyebrow">RESEARCH　/　${esc(data.updatedAt?.slice(0,10)||'论文索引')}</div>
       <h1>Nature 论文库</h1><p>${hint}</p></div>
       <div class="pl-stat"><div><b>${all.length}</b><small>本期题录</small></div><div><b>${filled.size}<span> / ${Object.keys(natureJournals).length}</span></b><small>有记录的期刊</small></div></div>
     </header>
     <nav class="pl-tabs" aria-label="论文范围">${groups.join('')}</nav>
     <section class="panel pl-list">
       <form class="pl-tools">
         <label>期刊<select data-paper="code">${option(0,'全部期刊 · '+subset.length,code)}${codes.map(c=>option(c,natureJournals[c].title+' · '+(count.get(c)||0),code)).join('')}</select></label>
         <label>发表日期<select data-paper="days">${option(30,'近 30 天',days)}${option(7,'近 7 天',days)}</select></label>
         <label>阅读状态<select data-paper="filter">${option('all','不限',state.filter)}${option('unread','未读',state.filter)}${option('favs','已收藏',state.filter)}</select></label>
         <div class="pl-find"><input data-paper-query type="search" maxlength="160" value="${esc(state.query||'')}" aria-label="搜索论文" placeholder="论文标题、期刊、主题或 DOI"><button type="submit">搜索</button></div>
       </form>
       <div class="pl-tally"><h2>${esc(nameOf(key))} · ${rows.length} 条</h2><button data-reset>清除筛选</button></div>
       ${sourceReport(data)}
       ${rows.length?rows.slice(0,limit).map(({it})=>article(it,state)).join(''):empty('这个范围暂时没有符合条件的题录')}
       ${rows.length>limit?`<button type="button" data-paper-more>再看 ${Math.min(max,rows.length-limit)} 条 · 还有 ${rows.length-limit} 条 ${icon('down',15)}</button>`:''}
     </section></div>`;
 }
 function initPapers({main,state,render,search}) {
   main.addEventListener('change',e=>{
     const key=e.target.dataset.paper;
     if (!key||state.view!=='papers')return;
     const cfg=state.papers;
     if(key==='filter')state.filter=e.target.value;
     if(key==='days')cfg.days=Number(e.target.value);
     if(key==='code'){
       cfg.code=Number(e.target.value);
       history.replaceState(null,'','#papers'+(cfg.code?'/'+cfg.key+'/'+cfg.code:cfg.key==='all'?'':'/'+cfg.key));
     }
     cfg.limit=max;
     render();
     main.querySelector('[data-paper="'+CSS.escape(key)+'"]')?.focus({preventScroll:true});
   });
   main.addEventListener('submit',e=>{
     if (!e.target.matches('.pl-tools'))return;
     e.preventDefault();
     state.query=search.value=e.target.querySelector('input').value.trim().slice(0,160);
     state.papers.limit=max;
     render();
     main.querySelector('[data-paper-query]')?.focus({preventScroll:true});
   });
   main.addEventListener('click',e=>{
     if(!e.target.closest('[data-paper-more]'))return;
     const cfg=state.papers;
     cfg.limit+=max;
     render();
     main.querySelectorAll('.pl-list .news-link')[cfg.limit-max]?.focus({preventScroll:true});
   });
 }

export {paperState,newsPapers,renderPapers,initPapers};
