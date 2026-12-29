import {esc,external,icon,matches} from './ui.js?v=46';
import {saveFile} from './reader-store.js?v=46';
import {catalog,ranked} from './work-core.js?v=46';
import {national} from './work-data.js?v=46';

const kindLabels={non:'城镇非私营单位',private:'城镇私营单位'};
const sortLabels={value:'年平均工资',rise:'同比从高到低',drop:'同比从低到高'};
const axisLabels={areas:'各省份排名',sectors:'各行业排名'};
const regions=()=>[{id:'cn',province:'全国'},...catalog.byProvince];
const industries=kind=>national.slice(0,kind==='private'?19:20).map(([name])=>name);
const book=()=>catalog.yearbook;
const cash=n=>n==null?'—':n.toLocaleString('en-US');
const growth=(n,prev)=>n==null||!prev?null:(n-prev)/prev;
const rate=x=>x==null?'—':(x>0?'+':x<0?'−':'')+(Math.abs(x)*100).toFixed(2)+'%';
const chosen=(obj,x,def)=>Object.hasOwn(obj,x)?x:def;
const regionId=x=>regions().find(r=>r.id===x)?.id||'cn';

function atlasState(hash=''){
  const [,,place,index,org,y,mode,by,ref]=hash.split('/');
  const kind=chosen(kindLabels,org,'non');
  return {place:regionId(place),sector:/^\d{1,2}$/.test(index)&&+index<industries(kind).length?+index:0,
    kind,year:/^\d{4}$/.test(y)&&book().editions.has(+y)?+y:book().last,
    mode:chosen(axisLabels,mode,'areas'),by:chosen(sortLabels,by,'value'),ref:regionId(ref)};
}
function atlasLink({place,sector,kind,year,mode,by,ref}){
  return '#careers/atlas/'+[place,sector,kind,year,mode,by,ref].join('/');
}
function atlasRows(cfg,q=''){
  const {year,sector,kind,place,mode,by,ref}=cfg;
  const areas=regions(),titles=industries(kind);
  const idx=id=>areas.findIndex(r=>r.id===id);
  const a=idx(place),b=idx(ref);
  const read=(y,i,j)=>book().editions.get(y)?.[kind].rows[i]?.[j]??null;
  const series=book().years.map(y=>({year:y,value:read(y,a,sector),previous:read(y-1,a,sector),
    other:a===b?null:read(y,b,sector),url:book().editions.get(y)[kind].url}));
  const isArea=mode==='areas';
  const pool=(isArea?areas:titles).slice(1).map((_,offset)=>{
    const i=isArea?offset+1:a,j=isArea?sector:offset+1;
    const value=read(year,i,j),previous=read(year-1,i,j);
    return {name:isArea?areas[i].province:titles[j],id:isArea?areas[i].id:j,
      value,previous,rate:growth(value,previous),active:a===i&&sector===j};
  });
  const field=by==='value'?'value':'rate';
  const sorted=ranked(pool.filter(r=>r[field]!=null),r=>r[field],by==='drop',r=>r.value);
  const missing=pool.filter(r=>r[field]==null).map(row=>({row,rank:null}));
  const rows=[...sorted,...missing].filter(({row})=>matches(q,row.name));
  return {cfg,rows,total:pool.length,count:sorted.length,peak:Math.max(...pool.map(r=>r.value||0),1),
    series,now:series.find(s=>s.year===year),area:areas[a].province,other:a===b?'':areas[b].province,
    title:titles[sector],current:sorted.find(({row})=>row.active)?.rank??null};
}
function atlasCSV(cfg,all=false){
  const {year,mode,kind,by}=cfg;
  const data=atlasRows(cfg);
  const {area,other,title,series,now,rows}=data;
  const head=['工资年度','地区','行业','城镇单位类别','年平均工资（元）','上年（元）','按原值计算同比（%）'];
  const name=kindLabels[kind],areaMode=mode==='areas';
  const pct=r=>r==null?'':+(r*100).toFixed(6);
  const list=all?
    [[...head,'比较地区','比较地区年平均工资（元）','原表'],
      ...series.map(s=>[s.year,area,title,name,s.value,s.previous,pct(growth(s.value,s.previous)),other,s.other,s.url])]:
    [[...head,'排序','名次','原表'],...rows.map(({row,rank})=>[year,areaMode?row.name:area,areaMode?title:row.name,
      name,row.value,row.previous,pct(row.rate),sortLabels[by],rank,now.url])];
  return '\uFEFF'+list.map(r=>r.join(',')).join('\r\n')+'\r\n';
}
const button=(key,label,attr='')=>`<button type="button" data-w-act="atlas" data-w-key="${key}" ${attr}>${label}</button>`;
function filter(field,label,choices,current){
  return `<label class="pa-field"><span>${label}</span>
    <select aria-label="${label}" data-w-field="atlas-${field}">${choices.map(([id,title])=>
      `<option value="${esc(id)}"${current===id?' selected':''}>${esc(title)}</option>`).join('')}</select></label>`;
}

function graph(data){
  const {series,now,area,other}=data;
  const values=series.flatMap(p=>[p.value,p.other]).filter(n=>n!=null);
  if(!values.length)return '<p class="pa-gap">这组数据在已归档的年份中均未公布。</p>';
  const low=Math.max(0,Math.floor(Math.min(...values)/1000)*1000-1000);
  const step=Math.max(1000,Math.ceil((Math.max(...values)-low+500)/4000)*1000);
  const high=low+4*step;
  const x=i=>+(600*i/(series.length-1)).toFixed(2);
  const y=n=>+(166-154*(n-low)/(high-low)).toFixed(2);
  let dots='';
  function line(field,style){
    let pen=false,d='';
    for(const [i,p] of series.entries()){
      const n=p[field];
      if(n==null){pen=false;continue;}
      const mark=p===now;
      d+=(pen?'L':'M')+x(i)+' '+y(n)+' ';
      dots+=`<i aria-hidden="true" class="${style}${mark?' pa-mark':''}" style="left:${x(i)/6}%;top:${100*y(n)/178}%"></i>`;
      pen=true;
    }
    return `<g class="${style}"><path d="${d}" fill="none" stroke="currentColor" stroke-width="${style?2:2.7}"
      ${style?'stroke-dasharray="6 5"':''} vector-effect="non-scaling-stroke"/></g>`;
  }
  const legend=series.map(p=>button('year-'+p.year,String(p.year).slice(-2),
    `title="${p.year} 年 · ${area} ${cash(p.value)}${other?'，'+other+' '+cash(p.other):''}" aria-label="${p.year} 年，${area} ${cash(p.value)}${other?'，'+other+' '+cash(p.other):''}"${p===now?' aria-pressed="true"':''}`)).join('');
  const axis=[4,3,2,1,0].map(i=>low+step*i);
  const active=x(series.indexOf(now));
  return `<div class="pa-graph">
    <div class="pa-grid"><span>万元</span>${axis.map(n=>`<span>${+(n/10000).toFixed(1)}</span>`).join('')}</div>
    <div><div class="pa-lines"><svg role="img" aria-label="${area}${other?'与'+other:''} 年平均工资，金额详见逐年明细"
      viewBox="0 0 600 178" preserveAspectRatio="none">
      <g stroke="var(--line)">${axis.map(n=>`<path d="M0 ${y(n)}h600" vector-effect="non-scaling-stroke"/>`).join('')}
        <path d="M${active} 0v178" stroke="currentColor" opacity=".35" stroke-dasharray="3 4"/></g>
      ${other?line('other','pa-alt'):''}${line('value','')}</svg>${dots}</div>
    <div class="pa-years">${legend}</div></div></div>`;
}

function overview(data,options){
  const {cfg,series,now,area,other,title,current,count}=data;
  const {year,kind,place,ref}=cfg;
  return `<section class="pa-pane pa-trace" aria-label="年平均工资走势" tabindex="-1">
    <div class="pa-line"><div><div class="pa-kicker">${kindLabels[kind]} · ${year} 年</div>
      <h2>${area} <span> / </span> ${esc(title)}</h2></div>
      ${current?`<span class="pa-count">${cfg.by==='value'?'年均':cfg.by==='rise'?'同比降序':'同比升序'}第 ${current} / ${count} 名</span>`:''}</div>
    <div class="pa-numbers" aria-live="polite"><div><span><i></i>${area} · 元/年</span>
      <strong>${cash(now.value)}</strong><small>同比 ${rate(growth(now.value,now.previous))}</small></div>
      ${other?`<div class="pa-alt"><span><i></i>${other} · 元/年</span>
        <strong>${cash(now.other)}</strong><small>${area}较${other} ${rate(growth(now.value,now.other))}</small></div>`:
        `<div><span>上年同期 · 元/年</span><strong>${cash(now.previous)}</strong><small>${year-1} 年</small></div>`}</div>
    ${now.value==null?'<p class="pa-gap">'+area+'本年度该项无公布值，不计入名次。</p>':''}
    ${graph(data)}
    <div class="pa-line pa-compare">${filter('ref','比较地区',options.map(([id,label])=>[id,id===place?'不对比':label]),ref)}
      <a href="#careers/regions${place==='cn'?'':'/'+place}">${place==='cn'?'各地':area}职业样本 ↗</a></div>
    <details class="pa-matrix"><summary>${book().years[0]}–${book().last} 逐年明细和原表</summary>
      <table><caption>${area} · ${title}，元/年</caption>
      <thead><tr><th>年度</th><th>${area}</th><th>同比</th><th>${other||'上年度'}</th></tr></thead>
      <tbody>${[...series].reverse().map(p=>`<tr${p===now?' class="pa-current"':''}>
        <th scope="row">${external(p.url,p.year+' ↗')}</th><td>${cash(p.value)}</td>
        <td>${rate(growth(p.value,p.previous))}</td><td>${cash(other?p.other:p.previous)}</td></tr>`).join('')}</tbody></table>
    </details>
    <div class="pa-tools">${button('series','下载走势 CSV')}${button('share','复制当前链接')}</div>
  </section>`;
}
function ranking(data,q){
  const {cfg,area,title,rows,count,total,peak}=data;
  const {mode,year,by}=cfg,areaMode=mode==='areas';
  const pool=areaMode?'省份':'行业';
  return `<section class="pa-pane pa-board" aria-label="${pool}排名">
    <div class="pa-line"><h2>${areaMode?title:area} · ${year}</h2>
      <button type="button" class="w-find" data-w-act="find">${icon('search',15)} 搜${pool}</button></div>
    <div class="pa-line pa-meta">
      <p aria-live="polite">${count} / ${total} 个${pool}参与排名${q?' · 匹配 '+rows.length+' 个':''}</p>
      ${filter('by','排序',Object.entries(sortLabels),by)}</div>
    ${q?`<div class="pa-query">「${esc(q)}」 ${button('clear','清除搜索')}</div>`:''}
    ${!count?`<p class="pa-gap">${by==='value'?'本年暂无该组数据。':'相邻两年没有可比较的数据，可切换为按年平均工资排序。'}</p>`:''}
    <div class="pa-row pa-head"><span>#</span><span>${pool} · 点选看走势</span><span>元/年</span><span>同比</span></div>
    ${rows.map(({row:r,rank})=>button('pick-'+r.id,
      `<span>${rank??'—'}</span><b>${esc(r.name)}${r.value!=null?`<i style="width:${(r.value/peak*100).toFixed(2)}%"></i>`:''}</b>
      <span>${cash(r.value)}</span><span>${rate(r.rate)}</span>`,`class="pa-row" aria-pressed="${r.active}"`)).join('')||
      '<p class="pa-gap">没有匹配的条目，请尝试切换省份榜和行业榜。</p>'}
    <div class="pa-tools">${button('table','下载整榜 CSV')}<a href="#careers/national">全国行业概览 ↗</a></div>
  </section>`;
}
function atlasView(w,q=''){
  if(!catalog?.yearbook)return '<section class="w-panel pr-fallback">暂时读不到年鉴档案。<a href="#careers/national">查看内置全国行业榜</a></section>';
  const cfg=w.atlas??=atlasState(location.hash);
  const data=atlasRows(cfg,q),options=regions().map(s=>[s.id,s.province]);
  const {kind,place,year,sector,mode}=cfg,archive=book();
  const list=industries(kind).map((name,id)=>[id,name]);
  return `<section class="pa">
    <div class="pa-pane pa-config">
      <div class="pa-line"><div class="pa-switch">${Object.entries(axisLabels).map(([id,name])=>
        button(id,name,`aria-pressed="${mode===id}"`)).join('')}</div>
        ${external(data.now.url,'国家统计局 · '+(year+1)+' 年鉴原表 '+icon('arrow',14))}</div>
      <div class="pa-choices">${filter('place','地区',options,place)}${filter('sector','行业',list,sector)}
        ${filter('kind','单位类别',Object.entries(kindLabels),kind)}
        ${filter('year','工资年度',[...archive.years].reverse().map(y=>[y,y+' 年']),year)}</div>
      <p>按${mode==='areas'?'同一行业比较各省份，全国值单列':'同一地区比较各行业，合计值单列'}。年平均工资取自次年出版的《中国统计年鉴》，与职业中位数分开。</p>
    </div>
    <div class="pa-layout"><div>${overview(data,options)}
      <details class="pa-method"><summary>排名、缺值与更新说明</summary>
        <p>口径为城镇单位就业人员年平均工资。非私营含 19 个行业，私营含 18 个行业。全国值、地区合计直接取自原表，未用各地或各行业均值再平均。</p>
        <p>同比仅用相邻年度原值计算，未扣除物价变化或调整样本结构，和官方可比口径增速可能有差异。调查范围与行业分类可能随年份调整。表中缺值用横线显示，折线断开。榜单行内短条长度表示工资与本榜最高工资的比例。</p>
        <p>先按未舍入的金额或同比排序，再搜索。相同值并列，缺少所选指标的行留在表末，不计名次。榜单下载包含当年所有行。</p>
        <p>${external(archive.home,'国家统计局年鉴目录 ↗')} · ${archive.checked} 检查。${archive.errors.length||archive.pending.length?'部分更新待核，继续提供已验证的年份。':'每周检查新一期。'}</p>
      </details></div>${ranking(data,q)}</div>
  </section>`;
}
async function atlasAction(el,{state,render,notify,main,search}){
  const w=state.work,cfg=w.atlas;
  if(!cfg)return;
  const {wKey:key,wField}=el.dataset,field=wField?.slice(6);
  const reset=()=>{state.query=search.value='';};
  const next={...cfg};
  let jump=false;
  if(field&&Object.hasOwn(cfg,field)){
    next[field]=el.value;
    if(field==='kind'&&cfg.sector>=industries(el.value).length)notify('私营表未列该行业，已切换至合计');
  }else if(Object.hasOwn(axisLabels,key)){next.mode=key;reset();}
  else if(key==='clear')reset();
  else if(key?.startsWith('year-'))next.year=key.slice(5);
  else if(key?.startsWith('pick-')){
    next[cfg.mode==='areas'?'place':'sector']=key.slice(5);
    jump=true;
  }else if(key==='table'||key==='series'){
    try{saveFile('infodiff-'+cfg.place+'-'+cfg.kind+'-'+cfg.sector+'-'+cfg.year+'-'+cfg.mode+'-'+key+'.csv',atlasCSV(cfg,key==='series'),'text/csv;charset=utf-8');}
    catch{notify('浏览器没有允许下载，请在系统浏览器中打开');}
    return;
  }else if(key==='share'){
    const url=new URL(location.origin+location.pathname);
    url.hash=atlasLink(cfg);
    try{await navigator.clipboard.writeText(url.href);notify('已复制省份行业榜链接');}
    catch{prompt('请复制以下公开资料链接',url.href);}
    return;
  }else return;
  w.atlas=atlasState(atlasLink(next));
  history.replaceState(null,'',atlasLink(w.atlas));
  const top=el.getBoundingClientRect().top;
  render();
  if(jump){
    const trace=main.querySelector('.pa-trace');
    trace.focus({preventScroll:true});
    if(trace.getBoundingClientRect().top<0||trace.getBoundingClientRect().bottom>window.innerHeight)trace.scrollIntoView({block:'start'});
    return;
  }
  const target=main.querySelector(field?`[data-w-field="atlas-${field}"]`:`[data-w-key="${key}"]`);
  if(target){
    target.focus({preventScroll:true});
    window.scrollBy(0,target.getBoundingClientRect().top-top);
  }
}

export {atlasState,atlasLink,atlasRows,atlasCSV,atlasView,atlasAction};
