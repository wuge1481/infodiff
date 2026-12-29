import {esc,external,icon,matches} from './ui.js?v=51';
import {saveFile} from './reader-store.js?v=51';
import {catalog,ranked} from './work-core.js?v=51';

const sections={
  offers:['技能岗位招聘年薪','截至当年 6 月底的招聘月薪乘 12，不含股权激励或分红。紧缺程度来自官方目录，录用条件和实际收入可能不同。'],
  cities:['地区工资指导价位','样本企业全年支付的劳动报酬，以非国有企业为主。原表的最低值和最高值对应 P10 和 P90，低位值和高位值对应 P25 和 P75。'],
  skills:['技能人才年度工资','整体、技能等级、产业和岗位分别列示。高技能人才指高级工及以上。各年覆盖群体可能调整，摘录仅代表原报告公布的项目。']
};
const groups={offers:'招聘岗位',cities:'行政地区',total:'总体',grade:'技能等级',job:'部分岗位',short:'紧缺职业前三',
  industry:'重点产业',sector:'重点行业',cluster:'三大先导产业岗位',urgent:'急需紧缺岗位'};
const group=r=>r.group||'';
const years=src=>src.supplements;
const count=src=>years(src).reduce((n,t)=>n+t.rows.length,0);
const label=src=>sections[years(src)[0].kind][0];
const number=value=>value==null?'—':value.toLocaleString('en-US');
const rate=x=>x==null?'—':(x>0?'+':x<0?'−':'')+(Math.abs(x)*100).toFixed(2)+'%';
const tags=r=>[r.sector,r.need&&r.need+'急需紧缺',r.mark?.includes('S')&&'数字职业',r.mark?.includes('L')&&'绿色职业'].filter(Boolean).join(' · ');
const button=(key,text,extra='')=>`<button type="button" data-w-act="ref" data-w-key="${key}" ${extra}>${text}</button>`;
const toggle=(key,text,on)=>button(key,text,`aria-pressed="${on}"`);
const sourceLink=(t,r)=>r.page?t.attachment+'#page='+r.page:t.figures?.[r.group]?.url||t.attachment||t.url;
const rowMatches=(src,t,r,q)=>matches(q,src.province,src.issuer,sections[t.kind][0],t.year,groups[r.group||t.kind],r.name,r.code,tags(r),
  r.sector==='人工智能'||r.name.includes('人工智能')?'AI':'');
const same=(t,r,s)=>r.name===s.name&&group(r)===group(s)&&r.sector===s.sector&&
  (t.kind!=='offers'||Boolean(r.code)&&r.code===s.code);
function previous(src,t,r){
  if(!r.median)return null;
  const prior=years(src).find(y=>y.year===t.year-1)?.rows.find(s=>same(t,r,s));
  return prior?.median?(r.median-prior.median)/prior.median:null;
}
function referenceLink(src,t,selection=''){
  return `#careers/regions/${src.id}/${t.year}`+(selection?'/'+selection:'');
}
function pick(src,w){
  const t=years(src).find(t=>t.year===w.refYear)||years(src).at(-1);
  const keys=[...new Set(t.rows.map(r=>r.group||t.kind))];
  const selected=keys.includes(w.refGroup)?w.refGroup:'';
  return {t,keys,selected};
}
function referenceRows(src,t,q='',filter=''){
  const buckets=new Map();
  for(const row of t.rows){
    const id=row.group||t.kind;
    if(filter&&filter!==id)continue;
    if(!buckets.has(id))buckets.set(id,[]);
    buckets.get(id).push(row);
  }
  const rows=[];
  for(const [id,items] of buckets){
    // Overlapping totals, qualification levels and selected examples keep their original order.
    const order=t.kind==='skills'?items.map(row=>({row,rank:null})):ranked(items,r=>r.median);
    for(const {row,rank} of order){
      if(rowMatches(src,t,row,q))rows.push({id,row,rank,total:items.length,delta:previous(src,t,row)});
    }
  }
  return rows;
}

function referenceCSV(src){
  const rows=[['地区','资料类型','资料年度','分组','所属领域','名称','低位 P10（元）','P25（元）','中位 P50（元）','P75（元）',
    'P90（元）','原文高位数（未注明分位，元）','平均数（元）','中位数同比（%）','当年表内名次','排名分母','职业代码','急需紧缺程度','职业标记',
    '序号','PDF 页','发布部门','发布日期','公告','原件或图表']];
  for(const t of years(src)){
    for(const {row:r,rank,total,id,delta} of referenceRows(src,t)){
      rows.push([src.place,label(src),t.year,groups[id],r.sector,r.name,r.low,r.q1,r.median,r.q3,
        t.reportedHigh?null:r.high,t.reportedHigh?r.high:null,r.mean,delta==null?null:+(delta*100).toFixed(6),
        rank,rank?total:null,r.code,r.need,r.mark,r.seq,r.page,src.issuer,t.published,t.url,sourceLink(t,r)]);
    }
  }
  return '\uFEFF'+rows.map(row=>row.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(',')).join('\r\n')+'\r\n';
}

function referenceHit(src,q){
  return src.supplements&&years(src).some(t=>t.rows.some(r=>rowMatches(src,t,r,q)));
}
function referenceMenu(records,q){
  const cards=records.flatMap(({src})=>{
    if(!referenceHit(src,q))return [];
    const ordered=[...years(src)].reverse();
    const t=ordered.find(a=>a.rows.some(r=>rowMatches(src,a,r,q)));
    const points=t.rows.filter(r=>rowMatches(src,t,r,q));
    return [`<a href="${referenceLink(src,t,q?points[0].group:'')}"><span><b>${esc(src.place)}</b>${esc(label(src))}</span>
      <small>${q?esc(t.year+' · '+points[0].name):years(src).length+' 期 · '+count(src)+' 条'} ${icon('arrow',14)}</small></a>`];
  }).join('');
  return cards?`<div class="pr-aux"><div class="pr-flex"><h3>单独参考</h3><small>统计范围不同，分别查看</small></div>
    <nav aria-label="分地区补充资料">${cards}</nav></div>`:'';
}
function referenceEntry(src){
  if(!src.supplements)return '';
  return `<a class="pr-current" href="#careers/regions/${src.id}">${label(src)} · ${years(src).length} 期 ${icon('arrow',14)}</a>`;
}

function pointList(src,t,r){
  const list=years(src).flatMap(y=>{
    const point=y===t?r:y.rows.find(s=>same(t,r,s));
    if(!point)return [];
    const link=sourceLink(y,point);
    const doc=point.page?'PDF 第 '+point.page+' 页 · '+point.seq+' 号':y.kind==='cities'?'附件表八':y.figures?.[point.group]?'原图':'公告';
    const values=[['P10',point.low],['P25',point.q1],['中位数',point.median],['P75',point.q3],
      [y.reportedHigh?'原文高位数':'P90',point.high],['均值',point.mean]].filter(([,v])=>v!=null);
    const change=previous(src,y,point);
    return [`<li${y===t?' class="ref-current"':''}><b>${y.year}</b>
      <div>${values.map(([name,v])=>`<span>${name} <strong>${number(v)}</strong></span>`).join('')}
      ${change==null?'':`<span>中位数同比 ${rate(change)}</span>`}${point.need?`<span>${tags(point)}</span>`:''}</div>
      ${external(link,doc+' ↗')}</li>`];
  });
  return `<div class="ref-history"><p>${r.code?'职业代码 '+esc(r.code)+' · ':''}${t.kind==='offers'&&!r.code?'原表未列代码，仅展示当年。':'同组记录，金额为元 / 年。'}${t.kind==='cities'?' 若附件无法直开，可从公告下载。':''}</p>
    <ul>${list.join('')}</ul></div>`;
}
function line(src,t,item,peak){
  const {row:r,rank,total,delta}=item;
  const value=r.median??r.high??r.mean;
  const metric=r.median?'中位数':r.high?'原文高位数':'均值';
  const hint=delta==null?'':`<span class="ref-change">同比 ${rate(delta)}</span>`;
  const context=r.high&&r.median?`<span>${t.reportedHigh?'原文高位数':'P90'} ${number(r.high)}</span>`:'';
  return `<details class="ref-row">
    <summary>${rank?`<span class="ref-rank" aria-label="第 ${rank} 名，共 ${total} 项">${rank}</span>`:''}
      <span class="ref-name"><b>${esc(r.name)}</b>${tags(r)?`<small>${esc(tags(r))}</small>`:''}</span>
      <span class="ref-bar" aria-hidden="true">${r.median?`<meter value="${r.median}" min="0" max="${peak}"></meter>`:''}</span>
      <span class="ref-amount"><b>${number(value)}</b><small>${metric}${hint}</small></span>
      <span class="ref-detail">${context}${r.low?`<span>P10 ${number(r.low)}</span>`:''}</span>
    </summary>
    ${pointList(src,t,r)}
  </details>`;
}
function referenceView(src,w,q=''){
  if(!src?.supplements)return '';
  const {t,keys,selected}=pick(src,w);
  const [title,note]=sections[t.kind];
  const all=years(src),first=all[0].year,last=all.at(-1).year;
  const options=Array.from({length:last-first+1},(_,i)=>last-i).map(y=>all.some(a=>a.year===y)?
    toggle('y-'+y,y,t.year===y):`<span class="ref-gap" aria-label="${y} 年暂无可核实的表">${y} 未收录</span>`).join('');
  const groupsNav=keys.length>1?`<div class="ref-options" role="group" aria-label="分组">
    ${toggle('all','全部分组',!selected)}${keys.map(k=>toggle('g-'+k,groups[k],k===selected)).join('')}</div>`:'';
  const rows=referenceRows(src,t,q,selected),display=w.refMore?rows:rows.slice(0,15);
  const other=q?all.filter(y=>y!==t&&y.rows.some(r=>rowMatches(src,y,r,q))):[];
  const found=q?`<p class="pr-query">“${esc(q)}” · 当前筛选 ${rows.length} 条 <button data-w-act="all">清除搜索</button></p>
    ${other.length?`<div class="ref-options">其他年份也有结果 ${other.map(y=>button('y-'+y.year,y.year)).join('')}</div>`:''}`:'';
  const caption=t.kind==='offers'?'按当年招聘年薪中位数排名。仅在相邻两年名称和职业代码都相同时计算同比。':
    t.kind==='cities'?'各地区按当年中位数排名，五档分位数与平均值分别列示。':
    '各组按原文列示，不混排。未列中位数时，单独标明高位数或平均值。';
  const sectionsHTML=keys.map(k=>{
    const items=display.filter(a=>a.id===k);
    if(!items.length)return '';
    const peak=Math.max(...t.rows.filter(r=>(r.group||t.kind)===k).map(r=>r.median||0));
    const figure=t.figures?.[k]?.url;
    return `<div class="ref-group"><div class="pr-flex"><h3>${groups[k]}<small>${items[0].total} 项</small></h3>
      ${figure?external(figure,'核对原图 ↗'):''}</div>
      ${items.map(item=>line(src,t,item,peak)).join('')}</div>`;
  }).join('');
  return `<section class="pr-ref pr-panel" aria-label="${title}">
    <div class="pr-flex"><div><div class="pr-kicker">单独参考　/　${esc(src.place)}　/　${all.length} 期</div><h2>${title}</h2></div>
      <div class="ref-actions"><button data-w-act="find">${icon('search',15)} 搜索</button>${button('csv','导出历年 CSV')}</div></div>
    <p>${note}</p>
    <div class="ref-options ref-years" role="group" aria-label="选择资料年度">${options}</div>
    ${w.refYear&&w.refYear!==t.year?`<p>该年尚无核实记录，当前显示 ${t.year} 年。</p>`:''}
    ${groupsNav}
    <div class="pr-flex ref-meta"><div>${external(t.url,esc(src.issuer)+' · '+t.published+' ↗')}
    ${t.attachment?external(t.attachment,t.kind==='offers'?'目录 PDF ↗':'表八 DOCX ↗'):''}</div>
    <small>${t.reviewed?'含人工核录 · ':''}${t.year} 年 · 元 / 年</small></div>
    <p>${caption} 展开条目查看${t.kind==='cities'?'完整数值':'历年数值'}和出处。</p>
    ${t.reportedHigh?'<p>当年原文未注明高位数的分位点，保留原称。</p>':''}
    ${found}
    <div aria-live="polite">${sectionsHTML||'<p>当前分组没有匹配记录，换个年份、分组或关键词试试。</p>'}</div>
    ${rows.length>15?button('more',w.refMore?'收起列表':'再看 '+(rows.length-display.length)+' 项','class="ref-more"'):''}
    <p class="ref-end">补充资料不计入职业榜。<span class="ref-wide">横条按同组中位数最大值缩放。</span>未公布项留空。导出包含本地区所有年份和分组。</p>
  </section>`;
}

function referenceAction(el,{state,render,notify,main}){
  const w=state.work,src=catalog?.bySource.get(w.region);
  if(!src?.supplements)return;
  const {t,keys}=pick(src,w),key=el.dataset.wKey;
  if(key==='csv'){
    try{saveFile('infodiff-'+src.id+'-'+t.kind+'.csv',referenceCSV(src),'text/csv;charset=utf-8');}
    catch{notify('浏览器没有允许下载，请在系统浏览器中打开');}
    return;
  }
  const top=el.getBoundingClientRect().top;
  if(key==='more')w.refMore=!w.refMore;
  else{
    if(key==='all')w.refGroup='';
    else if(key.startsWith('y-')&&years(src).some(y=>'y-'+y.year===key)){
      w.refYear=Number(key.slice(2));w.refGroup='';
    }else if(key.startsWith('g-')&&keys.includes(key.slice(2)))w.refGroup=key.slice(2);
    else return;
    w.refMore=false;
    const cfg=pick(src,w);
    history.replaceState(null,'',referenceLink(src,cfg.t,cfg.selected));
  }
  render();
  const target=main.querySelector(`.pr-ref [data-w-key="${CSS.escape(key)}"]`);
  if(target){
    target.focus({preventScroll:true});
    if(key!=='more'||!w.refMore)window.scrollBy(0,target.getBoundingClientRect().top-top);
  }
}
export {referenceRows,referenceCSV,referenceEntry,referenceHit,referenceMenu,referenceView,referenceAction};
