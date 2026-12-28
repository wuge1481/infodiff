import {esc,external,icon,matches} from './ui.js?v=42';
import {catalog,amount,wages,surveys,latestYear} from './work-core.js?v=42';
import {dataset} from './pay-history.js?v=42';
import {referenceEntry,referenceHit,referenceMenu,referenceView} from './pay-reference.js?v=42';

const issues={
  network:'连接失败',timeout:'读取超时',access:'站点限制访问',http:'请求失败',size:'文件大小异常',
  link:'链接需复核',reader:'等待 PDF 读取组件',index:'未识别到公告列表',queued:'已排队',
  format:'未识别到同口径表格',year:'工资年度待确认',unit:'单位待确认',values:'分位值待核对',
  sequence:'原表编号不连续',ambiguous:'发现多张候选表',scope:'调查范围待确认',revision:'同年修订待核对',
  count:'样本数量变化待核对',level:'分类层级待核对',repeated:'重名行待核对',date:'日期待确认',
  structure:'表格格式变化',internal:'本次读取中断',label:'职业名称待核',formula:'含计算公式'
};
const states={pending:'尚未巡检',ok:'已检查',partial:'部分可读',review:'有待核报告',unavailable:'暂时不可读'};
const flag=src=>`<span class="pr-state pr-${src.state}">${states[src.state]}</span>`;
const sorted=values=>[...values].sort((a,b)=>a-b);
const allYears=groups=>sorted(new Set(groups.flatMap(g=>g.years)));
const period=list=>list.length>1?list[0]+'–'+list.at(-1):list[0]||'—';
let lastCatalog,cached;
function inventory(){
  if(lastCatalog===catalog)return cached;
  const records=catalog.sources.map(src=>{
    const groups=src.keys.filter(k=>surveys[k]).map(key=>{
      const ds=dataset(key);
      const entry=catalog.entries.get(key);
      return {key,title:entry?.latest.area?surveys[key][0]:surveys[key][0].split(' · ').slice(1).join(' · '),years:ds.observed,
        total:wages[key].length,entry,year:latestYear(key),tracked:ds.list.filter(r=>r.points.size>1).length};
    });
    return {src,groups,years:allYears(groups)};
  });
  const places=[...catalog.provinces,'川渝','长三角'].map(name=>{
    const sources=records.filter(row=>row.src.province===name);
    const groups=sources.flatMap(row=>row.groups);
    return {name,sources,groups,years:allYears(groups),key:sources.find(r=>r.src.place===name)?.src.id||sources[0]?.src.id};
  });
  const covered=places.filter(p=>catalog.provinces.has(p.name)&&p.groups.length).length;
  const book={places,records,covered,years:allYears(records),checked:records.filter(r=>r.src.checked&&['ok','review'].includes(r.src.state)).length};
  lastCatalog=catalog;cached=book;
  return book;
}
function historyStrip(list,years){
  return `<span class="pr-strip" aria-hidden="true">${years.map(y=>`<i${list.includes(y)?' class="lit"':''}></i>`).join('')}</span>`;
}
function timing(src){
  if(!src.checked)return '等待首次目录检查';
  const short=v=>v.slice(5).replace('-','/');
  return `检查 ${short(src.checked)}${src.errors.length?' · '+esc(issues[src.errors[0]]||'本次未完成'):''}${src.next?' · 下次计划 '+short(src.next):''}`;
}
function details(src){
  const queue=src.pending;
  if(!queue.length)return '';
  return `<details class="pr-queue"><summary>待核或待重试 · ${queue.length} 份</summary>
    ${queue.map(a=>`<div>${external(a.url,esc(a.label)+' ↗')}<small>${issues[a.issue]||'暂未入榜'} · 发现于 ${a.seen}</small></div>`).join('')}</details>`;
}
function routes(src){
  const list=src.alternates||[];
  if(!list.length)return '';
  const open=list.filter(r=>r.state!=='failed'),hits=open.filter(r=>r.state==='hit');
  return `<details class="pr-queue pr-alternates" data-reading><summary>官方补充渠道 · ${open.length}/${list.length} 可读${hits.length?' · '+hits.length+' 路有匹配':''}</summary>
    ${list.map(r=>`<div>${external(r.url,esc(r.title)+' ↗')}
      <small>${r.checked} · ${r.kind==='reprint'?'同口径转载核验':r.basis==='average'?'平均工资参考 · 不入职业榜':'补充公告'} · ${r.state==='failed'?esc(issues[r.issue]||'暂不可读'):r.state==='hit'?r.matches.length+' 条相关发布':'本次目录未匹配'}</small>
      ${r.state==='failed'&&r.matches.length?`<small>上次可读 ${esc(r.success)}</small>`:''}
      ${r.matches.map(m=>external(m.url,esc(m.label)+' ↗','pr-related')).join('')}</div>`).join('')}
    <p>目录可读仅表示能检查公告。省市分开统计，平均工资仅作参考。只有同口径转载通过范围、年份和分位数校验后才会入表。</p></details>`;
}
function scopeNote(key){
  if(key==='xining'||key==='xiningSmall')return '按发布说明中的实际工资年度标注。2025 年报告调查的是 2024 年工资，中类和小类分开。';
  if(key==='wenzhou')return '全行业职业细类。2024、2025 年版分别调查 2023、2024 年工资，不含另列的重点产业表。';
  if(key==='ningbo')return '分职业企业从业人员工资价位，按工资年度列出，不混入技能等级表。';
  if(key==='gs')return '2020 至 2025 年涉及多版职业分类，仅以同名职业对照。';
  if(key==='js')return '2025 年表中两处名称在原件已截断，保留原文。';
  if(key==='delta')return '仅限上海青浦、江苏吴江、浙江嘉善的制造业样本。';
  const level=catalog?.entries.get(key)?.latest.level;
  return level?.endsWith('同名摘录')?'仅收录与职业'+level.slice(0,2)+'名称完全匹配的行。':'';
}
function series(g,years,q){
  const {key,title,total,entry,year,tracked}=g;
  const report=entry?.latest;
  const pub=report?.published?'发布于 '+report.published:'';
  const matchesHere=q?wages[key].filter(r=>matches(q,r[1])):[];
  const missing=entry?[...entry.editions.values()].filter(t=>t.omitted?.length):[];
  const recent=year===report?.year&&report?.reviewed?'图表核录':'';
  return `<div class="pr-group">
    <div class="pr-flex"><a class="pr-current" href="#careers/${key}">${esc(title)} ${icon('arrow',14)}</a>
      <a class="pr-past" href="#careers/history/${key}" aria-label="${esc(surveys[key][0])} 薪酬历史">${historyStrip(g.years,years)}${g.years.length} 年记录</a></div>
    <p>${year} 年工资 · ${total} 项${tracked?' · '+tracked+' 项有多期':''}</p>
    ${recent||pub?`<small>${[pub,recent].filter(Boolean).join(' · ')}</small>`:''}
    ${missing.map(t=>`<small>${external(t.attachment||t.url,t.year+' 年原表')} 编号 ${t.omitted.join('、')} 分位数异常或数值不清，已排除</small>`).join('')}
    ${scopeNote(key)?`<small>${scopeNote(key)}</small>`:''}
    ${key==='gd'?'<small>2025 年原表来自第三方转存，历史页按年度列出来源。</small>':''}
    ${matchesHere.slice(0,5).map(r=>`<a class="pr-hit" href="#careers/${key}/${r[0]}"><span>${esc(r[1])}</span><b>${amount(r[4],'year')} 万</b></a>`).join('')}
    ${matchesHere.length>5?`<small>另有 ${matchesHere.length-5} 项，进入本表检索</small>`:''}
    </div>`;
}
function alternateState(src){
  if(!src.alternates?.length||src.state!=='unavailable')return '';
  return src.alternates.some(r=>r.state!=='failed')?'secondary':'blocked';
}
function industryReference(src){
  if(!['unavailable','partial'].includes(src.state))return '';
  const areas=src.province==='川渝'?['四川','重庆']:src.province==='长三角'?['上海','江苏','浙江']:[src.province];
  const links=areas.map(place=>catalog.byProvince.find(p=>p.province===place)).filter(Boolean);
  if(!links.length)return '';
  const year=catalog.yearbook.last;
  return `<div class="pr-context"><small>国家统计局 · ${year} 年省级行业均值，另作参考</small>
    ${links.map(a=>`<a href="#careers/atlas/${a.id}/0/non/${year}/sectors/value/cn">${esc(a.province)}各行业年平均工资 →</a>`).join('')}</div>`;
}
function publication(row,years,q){
  const {src,groups}=row;
  return `<article class="pr-card">
    <div class="pr-flex"><h3>${esc(src.place)}${src.province===src.place||src.province==='川渝'?'':` <small>${esc(src.province)}</small>`}</h3>${flag(src)}</div>
    ${groups.map(g=>series(g,years,q)).join('')||(referenceEntry(src)||'<p class="pr-empty">暂未收录可核实的职业分位表。</p>')}
    ${src.references?.length?`<details class="pr-queue"><summary>相关原文 · 单独参考</summary>
      ${src.references.map(r=>`<div>${external(r.url,esc(r.title)+' ↗')}<small>${esc(r.note)}</small></div>`).join('')}</details>`:''}
    ${details(src)}${routes(src)}
    ${industryReference(src)}
    <div class="pr-bottom">${external(src.home,esc(src.issuer)+' · 目录 ↗')}<small>${timing(src)}</small></div>
  </article>`;
}
function floors(place){
  const f=catalog.floors,chosen=catalog.provinces.has(place);
  const rows=chosen?f.rows.filter(r=>r[0]===place||place==='广东'&&r[0]==='深圳'):f.rows;
  return `<details class="pr-floor"><summary>${chosen?esc(place):'全国'}最低工资参考　<span>截至 ${f.asOf}</span></summary>
    <p>各档按原表次序列出，深圳单列。月标准与小时标准的适用范围不同，实际地区和执行日期请核对当地最新文件。本表是独立的历史快照，未参与职业排名或每周更新。</p>
    <div class="pr-table"><table><thead><tr><th>地区</th><th>月标准 · 元</th><th>小时标准 · 元</th></tr></thead>
      <tbody>${rows.map(([s,m,h])=>`<tr><th scope="row">${esc(s)}</th><td>${m.join(' / ')}</td><td>${h.join(' / ')}</td></tr>`).join('')}</tbody></table></div>
    <p>人社部汇总　${external(f.urls[0],'淮上区政府转载 ↗')}　${external(f.urls[1],'信丰县政府转载 ↗')}</p></details>`;
}

function regionView(w,q=''){
  if(!catalog)return '<section class="w-panel pr-fallback">暂时读不到最新地区档案。<a href="#careers/gd">返回内置工资榜</a></section>';
  const {places,years,records,covered,checked}=inventory();
  const source=catalog.bySource.get(w.region);
  const active=source?.province;
  const current=places.find(p=>p.name===active);
  const pool=current?.sources||records;
  const backup=pool.filter(r=>r.src.alternates?.length);
  const readable=backup.filter(r=>r.src.alternates.some(a=>a.state!=='failed'));
  const hits=readable.filter(r=>r.src.alternates.some(a=>a.state==='hit'));
  const occupationHits=hits.filter(r=>r.src.alternates.some(a=>a.state==='hit'&&a.basis!=='average'));
  const countScope=scope=>backup.filter(r=>alternateState(r.src)===scope).length;
  const list=pool.filter(({src,groups})=>{
    if(w.scope==='tables'&&!groups.length)return false;
    if(w.scope==='gaps'&&src.state==='ok')return false;
    if(w.scope==='backup'&&!src.alternates?.length)return false;
    if(['secondary','blocked'].includes(w.scope)&&alternateState(src)!==w.scope)return false;
    if(w.scope==='matches'&&!src.alternates?.some(a=>a.state==='hit'))return false;
    if(q&&src.alternates?.some(a=>matches(q,a.title,a.matches.map(m=>m.label))))return true;
    return !q||referenceHit(src,q)||matches(q,src.province,src.place,src.issuer)||src.references?.some(r=>matches(q,r.title))||groups.some(g=>matches(q,g.title)||wages[g.key].some(r=>matches(q,r[1])));
  }).sort((a,b)=>Number(b.src.id===source?.id)-Number(a.src.id===source?.id)||
    b.years.length-a.years.length||b.groups.length-a.groups.length);
  const aux=source?.supplements;
  const summary=current?`${current.groups.length} 张职业分类表${aux?' · '+aux.length+' 期单独参考':''} · ${current.sources.length} 个来源`:
    `内地 31 个省区市中，${covered} 个有省级或市级职业样本。联合调查单列。`;
  return `<section class="pr" aria-label="地区与来源">
    <div class="pr-panel"><div class="pr-flex"><div><div class="pr-kicker">${aux?'单独参考　/　'+aux[0].year+(aux.length>1?'–'+aux.at(-1).year:''):'职业工资年度　/　'+period(current?.years||years)}</div><h2>${active?esc(active)+' · 薪酬资料':'各地薪酬资料'}</h2></div>
      <a class="pr-reset" href="#careers/regions"${active?'':' aria-current="page"'}>全部地区</a></div>
      <p>${summary}${active?'':' 亮格从左至右代表逐年有记录，空格表示暂无数据。'}</p>
      ${active?'<details class="pr-more"><summary>切换地区</summary>':''}
      <nav class="pr-grid" aria-label="选择调查地区">${places.filter(p=>catalog.provinces.has(p.name)).map(p=>`<a href="#careers/regions/${p.key}" ${active===p.name?'aria-current="page"':''}
        aria-label="${esc(p.name)}，${p.years.length?p.years.join('、')+' 年有记录':p.sources.some(r=>r.src.supplements)?'有单独参考资料':'暂无职业样本'}" class="${p.groups.length?'':p.sources.some(r=>r.src.supplements)?'pr-other':'pr-off'}">
        <span>${esc(p.name)}</span>${!p.groups.length&&p.sources.some(r=>r.src.supplements)?'<small>单独参考</small>':historyStrip(p.years,years)}</a>`).join('')}<a href="#careers/atlas">省份行业榜 ${icon('arrow',13)}</a></nav>
      <nav class="pr-joint" aria-label="跨地区调查"><span>联合调查</span>${places.filter(p=>!catalog.provinces.has(p.name)&&p.sources.length).map(p=>
        `<a href="#careers/regions/${p.key}"${active===p.name?' aria-current="page"':''}>${p.name==='长三角'?'长三角 · 示范区制造业':'川渝地区'}</a>`).join('')}</nav>
      ${active?'</details>':''}
      <p class="pr-atlas">${catalog.provinces.has(active)?
        `<a href="#careers/atlas/${current.key}/0/non/${catalog.yearbook.last}/sectors/value/cn">查看${esc(active)}各行业年平均工资和走势 →</a>`:
        '<a href="#careers/atlas">查 31 个省区市的分行业年平均工资 →</a>'}</p>
      ${floors(active)}
    </div>
    ${current?referenceView(source,w,q):referenceMenu(records,q)}
    <div class="pr-tools">
      <div><h2>${q?'匹配的来源':'调查目录'} <small aria-live="polite">${list.length} 个</small></h2>
      <p>每周检查，读取失败后隔天重试。${active?'本地区':'全站'} ${active?pool.filter(r=>r.src.checked&&['ok','review'].includes(r.src.state)).length:checked} / ${pool.length} 个主渠道完整可读。工资年度以调查期为准。</p>
      ${backup.length?`<p>另有 ${backup.length} 个来源接受补充检查，${readable.length} 个能读到备用目录，${hits.length} 个找到相关发布，其中 ${occupationHits.length} 个涉及职业薪酬。平均工资仅作参考。</p>`:''}</div>
      <select data-w-field="scope" aria-label="筛选地区来源">${[['all','全部来源'],['tables','有职业数据'],['gaps','待核或异常'],['backup','有补充渠道'],['matches','补充有匹配'],
        ['secondary','仅补充目录可读 · '+countScope('secondary')],['blocked','主补均不可读 · '+countScope('blocked')]].map(([v,t])=>
        `<option value="${v}"${w.scope===v?' selected':''}>${t}</option>`).join('')}</select>
      <button type="button" class="w-find" data-w-act="find">${icon('search',15)} 搜索</button>
    </div>
    ${q?`<p class="pr-query">「${esc(q)}」· 匹配岗位显示该表最新年度的年薪中位数，各表单独计算。 <button data-w-act="all">清除搜索</button></p>`:''}
    <div class="pr-cards">${list.map(row=>publication(row,years,q)).join('')||'<p>暂无符合条件的来源。<a href="#careers/regions">查看全部地区</a></p>'}</div>
    <p class="pr-notes">目录检查不代表已经收录全部公告。图片、表头变更、缺少调查年份或数值异常的报告需核对后收录。各调查的范围、职业分类和年度不同，请在同表内比较。</p>
  </section>`;
}
function sourceGuide(key){
  if(!catalog)return '';
  const entry=catalog.entries.get(key),id=entry?.source.id||(key==='gd'?'gdsource':'');
  const src=catalog.bySource.get(id);
  if(!src)return '';
  const meta=dataset(key);
  return `<div class="pr-guide"><a href="#careers/regions/${id}">${icon('grid',16)} 换地区与查看来源</a>
    <span>${esc(src.place)} · ${meta.observed.length} 个工资年度${scopeNote(key)?' · '+scopeNote(key):''}</span>
    <a href="#careers/history/${key}">查看历年薪酬 →</a></div>`;
}

export {regionView,sourceGuide,inventory};
