import {esc,icon,external} from './ui.js?v=53';
import {names,channels,groups,metrics,metricInfo,benchMetric,initialMarket,available,
  marketRow,sourceOf,scoreURL,localDay,priceStats,rank,marketSummary,matchesOffer,daysBetween,channelsFor,scoreHistory,otherQuote} from './hardware-core.js?v=53';
import {slots,essentials,maxQty,totals} from './hardware-build.js?v=53';
export const money=n=>Number.isFinite(n)?'¥'+n.toLocaleString('zh-CN',{maximumFractionDigits:2}):'待核价';
export const fmt=(n,digits=1)=>Number.isFinite(n)?n.toLocaleString('zh-CN',{maximumFractionDigits:digits}):'—';
export const pct=p=>p==null?'—':(p>0?'+':'')+p.toFixed(2)+'%';
const signal=p=>p<0?'is-down':p>0?'is-up':'';
const financial=p=>`<span class="hw-move ${signal(p)}">${pct(p)}</span>`;
const short=d=>d?.slice(5).replace('-','/')||'';
const clock=d=>Number.isFinite(Date.parse(d))?new Date(Date.parse(d)+28800000).toISOString().slice(5,16).replace('T',' '):'—';
const benchmarkName=k=>k==='gpu'?'3DMark Time Spy 图形':'Geekbench 6 多核';
export const modes={performance:'性能榜',value:'性价比榜',market:'价格大盘',build:'模拟装机'};
export const act=(key,label,id='',style='',attrs='')=>`<button type="button" class="${style}" data-hw="${key}" data-key="${esc(id)}" ${attrs}>${label}</button>`;
const nameOf=k=>k==='all'?'全部硬件':k==='cpu'?'CPU':names[k];
export const link=(mode,k,market,metric)=>'#hardware/'+mode+(mode==='build'?'':'/'+k+'/'+market+(metric&&mode!=='market'?'/'+metric:''));
const badge=(label,cls='')=>`<span class="hw-chip ${cls}">${esc(label)}</span>`;
export const jump=(url,content)=>external(url,content+icon('arrow',13),'hw-out');
export const option=(label,value,selected)=>`<option value="${esc(value)}" ${value===selected?'selected':''}>${esc(label)}</option>`;
export function select(id,label,choices,value){
  return `<label class="hw-select"><span class="hw-sr">${esc(label)}</span><select data-hw-field="${id}" aria-label="${esc(label)}">${
    choices.map(([v,l])=>option(l,v,value)).join('')}</select>${icon('down',14)}</label>`;
}
const paths={
  cpu:'M5 5h14v14H5zM9 9h6v6H9zM8 2v3m4-3v3m4-3v3M8 19v3m4-3v3m4-3v3M2 8h3m-3 4h3m-3 4h3M19 8h3m-3 4h3m-3 4h3',
  gpu:'M2 4v16m0-14h19q1 0 1 1v9H2m5 0v2h10v-2M11 11a3 3 0 1 1-6 0 3 3 0 1 1 6 0m9 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  ram:'M2 6h20v11H2zM5 9v4m3-4v4m4-4v4m4-4v4m3-4v4M4 18v1m3-1v1m3-1v1m5-1v1m3-1v1',
  ssd:'M4 4h16v16H4zM7 8h10M7 11h6M8 17h.5m3 0h.5',
  hdd:'M5 2h14v20H5zM16 10a4 4 0 1 1-8 0 4 4 0 0 1 8 0m-4 0 4 6M8 19h3',
  mb:'M3 3h18v18H3zM6 6h7v7H6zm11 0v10M6 17h7',
  psu:'M3 3h18v18H3zM13 6l-4 7h6l-4 6',
  cooler:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 12C6 7 16 3 12 12C17 6 21 16 12 12C18 17 8 21 12 12C7 18 3 8 12 12',
  case:'M5 2h14v20H5zM9 6h6m-6 3h6m-3 9v-2',
  monitor:'M2 4h20v13H2zM12 17v3m-5 0h10',mouse:'M5 10a7 7 0 0 1 14 0v4a7 7 0 0 1-14 0zm7-4v4',
  keyboard:'M2 6h20v12H2zM5 10h.5m3 0H9m3 0h.5m3 0h.5m3 0h.5M7 14h10',
  headset:'M3 15v-3a9 9 0 0 1 18 0v3M3 13h4v7H5a2 2 0 0 1-2-2zm18 0h-4v7h2a2 2 0 0 0 2-2z',
  pad:'M2 5h20v14H2zM6 15h3m7-6 2 2',
  laptop:'M4 5h16v12H4zM2 19h20',phone:'M7 2h10q1 0 1 1v18q0 1-1 1H7q-1 0-1-1V3q0-1 1-1m4 16h2',
  performance:'M3 16a10 10 0 1 1 18 0M12 14l5-6M7 19h10',value:'M3 12l9-9h9v9l-9 9zM17 7h.1M8 12l4 4',
  market:'M3 4v16h18M6 14l4-5 4 3 7-8',build:'M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5m-9 5v10M7.5 4.5l9 5',
  compare:'M9 4H3v16h6zm12 0h-6v16h6z',plus:'M12 5v14M5 12h14',download:'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
  upload:'M12 15V3m5 5-5-5-5 5M4 16v4h16v-4',tune:'M3 7h4m5 0h9M3 17h9m5 0h4M12 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0m5 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0'
};
export const glyph=(key,size=18)=>!paths[key]?icon(key,size):`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[key]}"/></svg>`;
export const partTitle=row=>row?.brand&&row.source==='channel'&&!row.name.includes(row.brand)&&
  !['cpu','phone'].includes(row.kind)&&!['其他','品牌'].includes(row.brand)?row.brand+' '+row.name:row?.name||'';
export function specs(row,max=5){
  const a=row.attrs||{};
  const names=[a.socket,a.ddr&&[a.ddr].flat().join(' / '),a.board,a.panel,a.resolution,a.plus,a.wear,a.fabric,a.connect,
    a.noGraphics&&'无核显',a.mobile&&'笔记本内存',a.hotSwap&&'热插拔',a.anc&&'主动降噪',
    a.ram&&a.ram+' GB 内存',a.storage&&a.storage+' GB 存储',a.batterySize&&a.batterySize+' mAh',a.gpuPower&&'显卡 '+a.gpuPower+' W',
    a.modules&&'套装 '+a.modules+' 条',a.cores&&a.cores+' 核',a.threads&&a.threads+' 线程',a.vram&&a.vram+' GB 显存',a.recommended&&'建议 '+a.recommended+' W',
    a.gb&&(a.gb>=1000&&a.gb%1000===0?a.gb/1000+' TB':a.gb+' GB'),a.speed&&a.speed+' MT/s',a.cl&&'CL'+a.cl,a.latency&&a.latency+' ns',
    a.read&&'读 '+a.read+' MB/s',a.write&&'写 '+a.write+' MB/s',a.rpm&&a.rpm+' rpm',a.interface,
    a.watt&&a.watt+' W',a.airflow&&a.airflow+' CFM',a.pipes&&a.pipes+' 热管',a.noise&&a.noise+' dB',a.inch&&a.inch+' 英寸',
    a.hz&&a.hz+' Hz',a.response&&a.response+' ms',a.clearance&&'限长 '+a.clearance+' mm',a.height&&'限高 '+a.height+' mm',
    a.length&&'卡长 '+a.length+' mm',a.maxRam&&'内存上限 '+a.maxRam+' GB', a.slots&&a.slots+' 插槽',a.dpi&&a.dpi+' DPI',
    a.poll&&a.poll+' Hz',a.grams&&a.grams+' g',a.keys&&a.keys+' 键',a.switches,a.life&&a.life+' 万次',
    a.bluetooth&&'蓝牙 '+a.bluetooth,a.driver&&a.driver+' mm 单元',a.hours&&a.hours+' h',
    a.width&&a.width+' × '+a.depth+' × '+a.thick+' mm',a.rating&&a.rating+' 分'].filter(Boolean);
  return esc(names.slice(0,max).join(' · ')||row.spec||'');
}
// Positions use elapsed time, including publication gaps. Table and keyboard
// readout expose every observation without relying on hover or color.
export function chart(points,unit='',desc='历史走势',mini=false){
  if(!points?.length)return '<div class="hw-none">暂无可比历史</div>';
  if(points.length===1)return `<div class="hw-none">${esc(points[0][0])} · 只有一次有效记录，待下一次采样后显示走势。</div>`;
  const values=points.map(x=>x[1]),low=Math.min(...values),high=Math.max(...values);
  const width=480,height=mini?122:178,xMin=7,xMax=473;
  const yMin=16,yMax=height-14,range=high-low;
  const start=points[0][0],end=points.at(-1)[0],span=daysBetween(end,start);
  const digits=unit==='¥'?2:unit==='分'?1:2;
  const format=n=>(unit==='¥'?'¥':'')+fmt(n,digits)+(unit==='分'?' 分':'');
  const coords=points.map(([date,v])=>[span?xMin+daysBetween(date,start)/span*(xMax-xMin):width/2,
    range?yMax-(v-low)/range*(yMax-yMin):height/2].map(v=>v.toFixed(2)));
  const line=coords.map(([x,y])=>x+','+y).join(' ');
  const [x,y]=coords.at(-1);
  const label=desc+'，'+start+' 至 '+end+'，共 '+points.length+' 次，最低 '+format(low)+'，最高 '+format(high);
  return `<div class="hw-chart ${mini?'is-mini':''}">
    <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(label)}" preserveAspectRatio="none">
      ${[0,.5,1].map(n=>`<path class="hw-guide" d="M7 ${yMin+n*(yMax-yMin)}h466"/>`).join('')}
      ${points.length>1?`<polygon points="${xMin},${height} ${line} ${xMax},${height}" fill="currentColor" opacity=".08"/>
        <polyline fill="none" points="${line}" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`:''}
      <circle cx="${x}" cy="${y}" r="6" fill="currentColor"/>
    </svg>
    <div class="hw-axis"><span>${esc(short(start))}</span><span>${points.length===1?'仅 1 次观测':format(low)+' — '+format(high)}</span><span>${esc(short(end))}</span></div>
    ${mini?'':`<label class="hw-inspect"><output>${esc(end)}　${format(values.at(-1))}</output>
      <input type="range" aria-label="按日期查看${esc(desc)}" min="0" max="${points.length-1}" step="1" value="${points.length-1}" ${points.length===1?'disabled':''}></label>
      <details class="hw-dates"><summary>查看 ${points.length} 条原始记录${span>points.length-1?' · 缺日不补值':''}</summary>
      <ol>${points.map(([d,v])=>`<li>${esc(d)}　${format(v)}</li>`).join('')}</ol></details>`}
  </div>`;
}
export function priceTag(row){
  if(!row)return '';
  if(!available(row))return badge('旧报价');
  const stats=priceStats(row.quotes);
  return stats?.pct==null?badge('样本 '+row.quotes.length+' 天'):badge(stats.label+' '+pct(stats.pct),signal(stats.pct));
}
const signature=(kind,m)=>m==='rank'?benchmarkName(kind):metricInfo[m]?.[0]||'';
const valueText=(n,k)=>fmt(n,2)+(metricInfo[k]?.[1]?' '+metricInfo[k][1]:'');
export function allKinds(kind,market=false){
  return `<label class="hw-select hw-all">${icon('grid',15)}<select data-hw-field="kind" aria-label="全部硬件品类">
    ${market?option('全部硬件','all',kind):''}${groups.map(([title,keys])=>`<optgroup label="${title}">${
      keys.map(k=>option(names[k],k,kind)).join('')}</optgroup>`).join('')}</select>${icon('down',15)}</label>`;
}
export function categoryBar(s){
  const all=s.mode==='market'?['all']:[];
  const keys=[...all,'gpu','cpu','ram','ssd','monitor','mouse','keyboard','headset','laptop','phone'];
  if(!keys.includes(s.kind))keys.unshift(s.kind);
  return `<div class="hw-categories"><div class="hw-quick">${keys.map(k=>
    act('kind',glyph(k==='all'?'grid':k,17)+nameOf(k),k,'',`aria-pressed="${s.kind===k}"`)).join('')}</div>
    ${allKinds(s.kind,s.mode==='market')}</div>`;
}

export const PAGE_SIZE=16;
const dated=(date)=>date&&daysBetween(localDay(),date)>3?' · 较早':'';
const isValue=s=>s.mode==='value';
const compareButton=(s,id,name)=>{
  const on=s.compare.includes(id);
  return act('compare',glyph('compare',16),id,'hw-round',`title="${on?'移出对比':'加入对比'}" aria-label="${on?'移出对比':'加入对比'} ${esc(name)}" aria-pressed="${on}"`);
};
export const addButton=(row,mini=false,text='加入清单')=>{
  if(!row||!slots.includes(row.kind)||!available(row))return '';
  return act('add',glyph('plus',16)+(mini?'':text),row.id,'hw-add '+(mini?'hw-round':'hw-button'),
    `data-market="${row.source}" title="${text}" aria-label="${text} ${esc(partTitle(row))}"`);
};
const kindHeading=(s)=>s.metric==='chip'?'移动处理器':nameOf(s.kind);
export function top(book,s,live=''){
  const n=Object.keys(s.draft.parts).length;
  const k=s.kind==='all'?'gpu':s.kind;
  const tabs=Object.entries(modes).map(([mode,title])=>{
    const kind=mode==='market'&&s.mode!=='market'?'all':mode==='market'?s.kind:k;
    const market=kind==='all'?'channel':s.market;
    return `<a href="${link(mode,kind,market,s.metric)}" ${mode===s.mode?'aria-current="page"':''}>${glyph(mode,17)}<span>${title}</span>${mode==='build'&&n?`<b>${n}</b>`:''}</a>`;
  }).join('');
  const retained=Object.values(book.feeds).filter(f=>f.status!=='ok').length;
  return `<header class="hw-head">
    <div><h1>硬件选购</h1><span>北京时间 ${clock(book.updatedAt)} 检查</span></div>
    <div class="hw-buttons">${live}${act('method',icon('list',15)+(retained?retained+' 路待更新':'口径与来源'),'','hw-text')}</div>
  </header>
  <nav aria-label="硬件选购功能" class="hw-tabs">${tabs}</nav>
  ${s.mode==='build'?'':categoryBar(s)}`;
}
function dateStrip(book,s){
  const key=s.market==='channel'?'channel':'zol-'+s.kind;
  const price=book.feeds[key],scored=benchMetric(s.kind,s.metric),mark=book.feeds[(s.metric==='rank'?'rank-':'inno-')+(s.metric==='chip'?'mobile':s.kind)];
  const note=(label,f)=>!f?.day?label+'待更新':label+' '+f.day+dated(f.day)+(f.status!=='ok'?' · 沿用':'');
  return [scored?note('评测',mark):'',note('报价',price)].filter(Boolean).join('　');
}
export const selector=(book,s)=>{
  const choices=s.kind==='all'?Object.keys(channels):channelsFor(book,s.kind,s.mode==='market'?null:s.metric);
  return select('market','报价来源',(choices.length?choices:[s.market]).map(k=>[k,channels[k]]),s.market);
};
const unique=a=>[...new Set(a.filter(Boolean))].sort((a,b)=>a.localeCompare(b,'zh-CN',{numeric:true}));
export function modelFilters(book,s){
  const byValue=isValue(s),bench=benchMetric(s.kind,s.metric),rows=book.items.filter(i=>i.kind===s.kind&&!i.inactive&&marketRow(i,s.market));
  const brands=unique(bench?Object.values(book.marks).filter(i=>i.kind===(s.metric==='chip'?'mobile':s.kind)&&!i.removed).map(i=>i.brand):rows.map(i=>i.brand));
  const dimensions=metrics[s.kind].filter(m=>!(byValue&&m==='rank')&&(
    benchMetric(s.kind,m)&&!byValue?Object.values(book.marks).some(r=>r.kind===(m==='chip'?'mobile':s.kind)&&(m==='rank'?r.rank:r.scores[m==='chip'?'multiCore':m])):
    channelsFor(book,s.kind,m).length));
  const sockets=unique(rows.map(i=>i.attrs.socket)),mem=unique(rows.flatMap(i=>i.attrs.ddr));
  const filters=select('metric','比较指标',dimensions.map(m=>[m,signature(s.kind,m)]),s.metric)
    +selector(book,s)
    +select('brand','品牌',[['','所有品牌'],...brands.map(b=>[b,b])],s.brand)
    +`<label class="hw-limit"><span>¥</span><input type="number" aria-label="最高单价" min="1" max="250000" inputmode="numeric" placeholder="最高价" data-hw-field="limit" value="${s.limit||''}"></label>`;
  const extra=(sockets.length>1?select('socket','插槽',[['','所有插槽'],...sockets.map(b=>[b,b])],s.socket):'')
    +(mem.length>1?select('ddr','内存代际',[['','内存代际'],...mem.map(b=>[b,b])],s.ddr):'')
    +(bench&&s.metric!=='rank'?select('floor','至少达到指标分',[['','不限得分'],...['30','50','70','80','90'].map(v=>[v,'≥ '+v+' 分'])],s.floor):'')
    +(bench?select('year','上市年份',[['','不限年份'],...['2025','2024','2022','2020'].map(v=>[v,v+' 年起'])],s.year):'')
    +(!byValue?`<label class="hw-tick"><input type="checkbox" data-hw-field="priced" ${s.priced?'checked':''}>只看有价</label>`:'');
  return `<div class="hw-controls">${filters}${extra}${act('reset','重置','','hw-quiet')}</div>`;
}
export const finder=(value,placeholder='搜索型号或规格',field='query')=>`<label class="hw-search">${icon('search',16)}<input type="search" data-hw-field="${field}" aria-label="${placeholder}" maxlength="120" value="${esc(value)}" placeholder="${placeholder}" autocomplete="off"></label>`;
function caption(s){
  const basis=signature(s.kind,s.metric);
  const scoring=benchMetric(s.kind,s.metric);
  if(s.metric==='rank')return basis+' 的原始名次，数值越小越靠前。';
  const low=metricInfo[s.metric]?.[2];
  let info=scoring?(s.metric==='chip'?'只比较处理器，整机配置和散热会影响表现。':
    'InnoReviews 归一分，显示同型号最低样本价。其他来源另标，仅供参考。'):
    s.metric==='rating'?'ZOL 点评分，至少 5 人参与。':basis+(low?'越低越靠前':'越高越靠前')+'，单项规格不代表综合体验。';
  if(isValue(s))info='每百元得分 = 指标分 × 100 ÷ 报价。'+info;
  return info;
}
function pager(s,n){
  if(n<=PAGE_SIZE)return '';
  return `<div class="hw-pager">${act('page','上一页','prev','hw-button',!s.offset?'disabled':'')}<span>${1+Math.floor(s.offset/PAGE_SIZE)} / ${Math.ceil(n/PAGE_SIZE)}</span>${
    act('page','下一页','next','hw-button',s.offset+PAGE_SIZE>=n?'disabled':'')}</div>`;
}
export const empty=msg=>`<div class="hw-empty">${glyph('tune',27)}<p>${msg}</p>${act('reset','清除筛选','','hw-button')}</div>`;
const performanceName=(s,r)=>r.ref?r.name:partTitle(r.offer);
export const metricLabel=(s,r)=>s.metric==='rank'?'第 '+fmt(r.val)+' 名':r.ref?fmt(r.val)+' 分':valueText(r.val,s.metric);
const sampleLabel=(s,r)=>r.offer?(r.offers.length>1?r.offers.length+' 款起':available(r.offer)?'查看价格':'旧报价'):'查评测';
export function standings(book,s,rows){
  const byValue=isValue(s),best=byValue?rows[0]?.value:100,raw=s.metric==='rank';
  const block=rows.slice(s.offset,s.offset+PAGE_SIZE).map(r=>{
    const v=byValue?r.value:r.score;
    const other=!r.offer&&r.ref?otherQuote(book,s.kind,r.id,s.market):null;
    const note=r.ref?[r.ref.launch?.slice(0,4),r.offer?.name&&r.offer.name!==r.name?r.offer.name:r.ref.brand,
      r.ref.rankDate&&raw?'原榜 '+r.ref.rankDate:''].filter(Boolean).join(' · '):'';
    return `<li class="hw-row" data-rank="${r.position}">
      <div class="hw-position">${String(r.position).padStart(2,'0')}</div>
      <button type="button" class="hw-model" data-hw="detail" data-key="${esc(r.id)}"><strong>${esc(performanceName(s,r))}</strong>
        <small>${r.ref?esc(note):specs(r.offer,3)||esc(r.brand)}</small></button>
      <div class="hw-measure"><strong>${byValue?fmt(v,2):metricLabel(s,r)}</strong>
        ${raw?'':`<meter min="0" max="${best||100}" value="${Math.min(v,best||100)}" aria-label="${byValue?'每百元得分':'指标分'}"></meter>`}
        ${byValue?`<small>${metricLabel(s,r)}</small>`:''}</div>
      <button type="button" class="hw-price" data-hw="detail" data-key="${esc(r.id)}">
        ${r.offer?`<strong>${money(r.offer.price)}${r.offers.length>1?'<i>起</i>':''}</strong>${priceTag(r.offer)}`:other?`<strong>${money(other.price)}</strong><small>${channels[other.source]} ↗</small>`:`<span>暂无报价</span>`}</button>
      <div class="hw-actions">${compareButton(s,r.id,r.name)}${addButton(r.offer,true)||act('detail',icon('right',16),r.id,'hw-round',`aria-label="${sampleLabel(s,r)} ${esc(r.name)}"`)}</div>
    </li>`;
  }).join('');
  return `<section class="hw-card hw-ranking" id="hw-table">
    <div class="hw-pair"><h2>${kindHeading(s)} · ${signature(s.kind,s.metric)} <small>${rows.length} 款</small></h2>${finder(s.query)}</div>
    ${modelFilters(book,s)}
    <p class="hw-caption">${caption(s)}</p>
    <div class="hw-row hw-columns" aria-hidden="true"><span>#</span><span>型号 / 规格</span><span>${byValue?'分 / 百元':raw?'原榜名次':benchMetric(s.kind,s.metric)?'得分':'指标值'}</span><span>${channels[s.market]}</span><span>对比 / 选购</span></div>
    ${block?`<ol class="hw-list">${block}</ol>${pager(s,rows.length)}`:empty('没有符合条件的型号。试试其他指标、来源或更高的预算。')}
    <div class="hw-foot">${dateStrip(book,s)} · 以实际结算为准</div>
    </section>`;
}
export function summary(book,s,info,mini=true){
  const {index,stale,sale,fair,high,count,end}=info;
  const ok=index.points.length>1;
  const note=`${channels[s.market]} · ${info.offers.length} 款 · ${end||'无数据'}${stale?' · 待更新':''}`;
  const title=`${nameOf(s.kind)}价格指数`;
  const optionBar=mini?`<a href="${link('market',s.kind,s.market)}">看大盘${icon('right',14)}</a>`:
    `<div class="hw-buttons">${selector(book,s)}${select('formula','统计方式',[['geometric','等权几何平均'],['median','价格比中位数']],s.formula)}
      ${select('span','时间范围',[['7','近 7 天'],['30','近 30 天'],['90','近 90 天']],String(s.span))}</div>`;
  return `<section class="hw-index ${mini?'hw-mini':''}">
    <div class="hw-pair"><h2>${title}</h2>${optionBar}</div>
    <div class="hw-level"><strong>${ok?index.points.at(-1)[1].toFixed(2):'—'}</strong>
      ${ok?financial(index.pct):'<span>等待更多采样</span>'}${ok?`<span>较 ${short(index.start)}</span>`:''}</div>
    <small>${note}</small>
    ${ok?chart(index.points,'',title,mini):`<div class="hw-none">至少 3 款商品有两天共同报价后显示走势。</div>`}
    <div class="hw-distribution"><span>折价<b class="is-down">${sale}</b></span><span>平价<b>${fair}</b></span><span>溢价<b class="is-up">${high}</b></span></div>
    <p>${ok?'指数含 '+index.members.length+' 款，基期为 100。':''}${count} 款可比较近 30 天中位价。</p>
  </section>`;
}
const marketSort={low:'折价优先',high:'溢价优先',drop:'较上次降价',rise:'较上次涨价',cheap:'价格从低到高',expensive:'价格从高到低'};
export function marketList(s,info){
  const rows=info.offers.filter(x=>matchesOffer(x,s.query)&&(!s.comparable||x.pct!=null)&&(!s.limit||x.price<=s.limit));
  const field=['cheap','expensive'].includes(s.sort)?'price':['rise','drop'].includes(s.sort)?'delta':'pct';
  const direction=['high','rise','expensive'].includes(s.sort)?-1:1;
  const order=x=>x[field]==null?Infinity:x[field]*direction;
  rows.sort((a,b)=>order(a)-order(b)||a.id.localeCompare(b.id));
  const block=rows.slice(s.offset,s.offset+PAGE_SIZE).map(x=>
    `<li class="hw-mrow"><button type="button" data-hw="offer" data-key="${x.id}" data-market="${s.market}" class="hw-model">
      <strong>${esc(partTitle(x))}</strong><small>${names[x.kind]} · ${x.samples} 个历史采样日</small></button>
      <div class="hw-price"><strong>${money(x.price)}</strong>${priceTag(x)}</div>
      <div class="hw-mid"><strong>${x.reference?money(x.reference):'—'}</strong>
        <small>${x.last?'较 '+short(x.last)+' '+(x.delta>0?'+':'')+fmt(x.delta,2)+' 元':'暂无前值'}</small></div>
      <div class="hw-actions">${act('offer','详情',x.id,'hw-text',`data-market="${s.market}"`)}${addButton(x,true)}</div></li>`
  ).join('');
  return `<section class="hw-card hw-ranking" id="hw-table"><div class="hw-pair"><h2>逐款报价 <small>${rows.length} 款</small></h2>${finder(s.query)}</div>
    <div class="hw-controls">${select('sort','报价排序',Object.entries(marketSort),s.sort)}
    <label class="hw-tick"><input type="checkbox" data-hw-field="comparable" ${s.comparable?'checked':''}>只看可比</label>
    ${act('reset','重置','','hw-quiet')}</div>
    <div class="hw-mrow hw-columns"><span>具体型号</span><span>${info.stale?'上次报价':'最新报价'}</span><span>前 30 天中位价</span><span>查看 / 选购</span></div>
    ${block?`<ol class="hw-list">${block}</ol>${pager(s,rows.length)}`:empty('此范围暂无同日样本，可更换报价来源或关闭「只看可比」。')}
    </section>`;
}

function sectors(book,s){
  const lines=Object.keys(names).map(kind=>{
    const {index,offers,stale}=marketSummary(book,kind,s.market,s.span,localDay(),s.formula);
    if(!offers.length)return null;
    return {kind,index,stale,n:offers.length};
  }).filter(Boolean).sort((a,b)=>(a.index.pct??Infinity)-(b.index.pct??Infinity)||a.kind.localeCompare(b.kind));
  return `<section class="hw-card hw-sectors"><h2>品类涨跌</h2><p>${channels[s.market]} · 近 ${s.span} 天</p>
    <ul>${lines.map(({kind,index,n,stale})=>`<li>
      ${act('kind',`<span>${glyph(kind,16)}${names[kind]}</span><small>${index.pct==null?n+' 款报价':index.members.length+' 款 · '+short(index.start)+' 起'}</small>
      ${stale?'<small>旧报价</small>':index.pct==null?'<small>积累中</small>':financial(index.pct)}`,kind,'',`aria-pressed="${kind===s.kind}"`)}
    </li>`).join('')}</ul><p>按各品类首个共同采样日计算。点品类查看明细。</p></section>`;
}
export function rail(s,book,info){
  const {lines,sum,unknown,remaining,missing}=totals(s.draft,book.items);
  return `<aside class="hw-rail">
    ${info?summary(book,s,info):sectors(book,s)}
    <section class="hw-card hw-brief">
      <div class="hw-pair"><h2>${glyph('build')}装机清单</h2><small>已选 ${lines.length} 项</small></div>
      <strong>${money(sum)}</strong><span> / ${money(s.draft.budget)}</span>
      <progress value="${Math.min(sum,s.draft.budget)}" max="${s.draft.budget}" aria-label="预算使用"></progress>
      <p>${!lines.length?'用榜单右侧的加号选件，或按预算生成一套初稿。':(unknown?unknown+' 项待核价。':'')+
        (remaining<0?'超出 '+money(-remaining):'剩余 '+money(remaining))+(missing.length?' · 还缺 '+missing.length+' 项':'')}</p>
      <a href="#hardware/build" class="hw-button hw-main">${lines.length?'查看配置':'按预算装机'}${icon('right',15)}</a>
    </section>
    <section class="hw-card hw-notes"><h2>读数提示</h2>
      <p>${s.market==='channel'?'渠道价未含税，面向批发采购，零售价格可能更高。':s.market==='jd'?'京东报价来自 ZOL 的商城卡片，需在商品页核对版本与实际售价。':'ZOL 参考价与商家成交价可能不同，报价日期为本站采样日。'}</p>
      <p>同款前 30 天至少有 3 天报价，才判断折溢价。相差达到 ±5% 时标记。</p>
      ${act('method','查看全部口径'+icon('right',14),'','hw-text')}</section>
    </aside>`;
}
export function method(book){
  const feeds=Object.entries(book.feeds).sort(([a],[b])=>a.localeCompare(b));
  return `<div class="hw-article">
    <h3>性能与规格</h3>
    <p>处理器、显卡、手机与笔记本的分项与综合分、单项名次取自 ${jump('https://innoreviews.com/data','InnoReviews')}，附 ${jump('https://doi.org/10.5281/zenodo.23858977','2026-11-01 评测档案')}。数据按 ${jump('https://creativecommons.org/licenses/by/4.0/','CC BY 4.0')} 引用，本站筛选、翻译、关联报价及计算比值。</p>
    <p>0–100 为来源的归一分，不等同帧率或原始跑分。原榜只显示名次，不据此算性价比。各分项按变化日留档，历史变动也可能来自评测样本或方法更新。不同品类不横比。</p>
    <p>没有同标准评测的品类按单项标称参数排序。参考 ${jump('https://detail.zol.com.cn/','中关村在线')} 规格与报价资料。用户口碑需至少 5 人，十分制乘 10。内存理论首字延迟约为 CL × 2000 ÷ 速率。键盘寿命、刷新率、续航等采用厂商或来源标称值，具体测试条件可能不同。</p>
    <h3>自动试配</h3>
    <p>只在同一渠道样本中选件，先预留已选外设预算。游戏以显卡光栅与处理器游戏分按 7 比 3 计，创作以处理器多核和显卡计算分按 62 比 38 计。优先考虑更大内存与固态硬盘。办公优先核显、单核与较低总价。缺少游戏分时参考单核或多核，缺少计算分时参考光栅。只提供初稿，装机前需核对兼容性。</p>
    <h3>每百元得分</h3>
    <p>指标分 × 100 ÷ 人民币报价。实测类用来源分，规格类用当前同品类最佳值作 100 分。越大越好的指标用实值除以最佳值，越小越好的反过来。更换品牌与预算筛选不改变分母。优先核实你需要的性能下限，避免只因价格低就选中旧产品。</p>
    <p>同芯片有多个样本时取所选来源下符合筛选条件的最低报价。不同散热、显存、容量和地区版本会有差异。笔记本的处理器比较只代表芯片。无匹配、停报或超过 3 天的价格不参与计算。</p>
    <h3>价格与行情</h3>
    <p>${jump('https://diannaobaojia.com/about.html','电脑报价网')} 的国内渠道价通常未含税，价格日按来源。ZOL 报价与其商城卡片中的京东展示价按本站读取日，分别统计。来源样本有限，均为参考行情，不代表全网最低价、实际成交或库存。去商家页面核实型号、税费、运费、保修和最终价格。</p>
    <p>同一商品、同一来源每日留一个末次报价。用此前 30 个自然日的中位价作基准，至少有 3 个采样日。当前价低 5% 或更多为折价，高 5% 或更多为溢价，其余为平价。未达样本量不判断。相对上次按最近一个可用日计算。</p>
    <p>指数取当期首个共同采样日为 100。每期只用同一组商品相对首日的价格比，按等权几何平均或中位数汇总。至少 3 款，优先保留样本密集的日期，覆盖该期可比商品至少一半。未采集的日期留空，图中线段仅连接实际观测。筛选逐款报价不改变大盘。</p>
    <h3>更新记录 · 北京时间</h3>
    <p>点击「现在核价」时，独立的公开报价服务只接收硬件品类，会在边缘节点缓存 15 分钟。清单与自填数据不随请求发送。这里只覆盖当前已收录的同编号商品，京东卡片还须对应相同商品码。核价结果仅在本页临时显示，不写入定时历史。</p>
    <p>沿用站点定时任务，计划每天 5 次检查报价，评测表和鼠标垫每日检查，实际时间取决于上游和任务调度。失败沿用上一次成功数据。</p>
    <ul class="hw-feeds">${feeds.map(([id,f])=>{
      const [type,k]=id.split('-'),what=type==='channel'?'电脑报价网':({inno:'评测',rank:'原榜',zol:'ZOL'})[type]+' · '+(names[k]||'移动处理器');
      return `<li><span>${esc(what)}</span><span>${({ok:'正常',partial:'部分',kept:'沿用',unavailable:'待更新'})[f.status]} · ${f.okAt?clock(f.okAt):'—'}</span></li>`;
    }).join('')}</ul>
    <p>装机清单只在当前网页内存中。导出文件和复制文本会包含自填价格与保留的商品链接，请自行保管。本站不向商家发送你的清单。</p></div>`;
}
export function scoreBlock(id,ref,axis=''){
  if(!ref)return '';
  const k=ref.kind,main=({gpu:'光栅性能',cpu:'多核',mobile:'多核',laptop:'设备性能',phone:'设备性能'})[k];
  const scoreLines=Object.entries(ref.scores).filter(([name])=>metricInfo[name]).map(([name,n])=>`<li>
    <span>${metricInfo[name][0]}</span><meter min="0" max="100" value="${n}" aria-label="${metricInfo[name][0]}"></meter><strong>${fmt(n)}</strong></li>`).join('');
  const preferred=axis==='chip'?'multiCore':axis;
  const order=Object.keys(ref.scores).filter(m=>metricInfo[m]&&scoreHistory(ref,m).length>1);
  const current=order.includes(preferred)?preferred:order.includes('overall')?'overall':order[0];
  const graph=current?scoreHistory(ref,current):[];
  const delta=graph.length?Math.round((graph.at(-1)[1]-graph[0][1])*10)/10:0;
  return `<section class="hw-block">
    <div class="hw-pair"><h3>分项表现</h3>${jump(scoreURL(id),'InnoReviews')}</div>
    <p>${esc(ref.name)}　${ref.date} 采集${dated(ref.date)}${ref.launch?' · '+ref.launch+' 上市':''}</p>
    <ul class="hw-scores">${scoreLines}</ul>
    ${ref.rank?`<p>${benchmarkName(k)}原榜第 ${ref.rank} 名 · ${ref.rankDate||ref.date}</p>`:''}
    ${graph.length>1?`<div class="hw-pair"><h3>得分变化</h3>${select('score-axis','历史评测指标',order.map(m=>[m,metricInfo[m][0]]),current)}</div>
      <p>${graph[0][0]} → ${graph.at(-1)[0]} · ${delta===0?'持平':(delta>0?'+':'')+fmt(delta)+' 分'}</p>
      ${chart(graph,'分',metricInfo[current][0])}`:''}
    <details class="hw-dates"><summary>评分记录 · ${ref.changes.length} 个观测日</summary>
      <p>日期 / 综合分 / ${main} / 单项名次</p>
      <ol>${ref.changes.map(([d,o,m,r])=>`<li>${d}${d===ref.archive?'（档案）':''}　${fmt(o)}　${fmt(m)}　${r?'#'+r:'—'}</li>`).join('')}</ol></details>
    <p>归一分仅供同类参考，方法更新也会影响得分。记录首次及之后有变化的日期。</p></section>`;
}
export const queryLinks=title=>{
  const q=encodeURIComponent(title);
  return `<div class="hw-links">${jump('https://search.jd.com/Search?keyword='+q,'京东搜同款')}${jump('https://s.taobao.com/search?q='+q,'淘宝搜同款')}</div>`;
};
export function priceBlock(x){
  const v=priceStats(x.quotes),link=sourceOf(x),label=x.source==='jd'?'京东商品页':'原始报价';
  const days=x.quotes.filter(([d])=>daysBetween(v.day,d)<90);
  return `<section class="hw-block">
    <div class="hw-pair"><h3>${channels[x.source]}</h3>${link?jump(link,label):''}</div>
    <p>${esc(partTitle(x))}</p>
    <div class="hw-level"><strong>${money(x.price)}</strong>${priceTag(x)}</div>
    <p>报价日 ${x.date}${x.checked?' · '+clock(x.checked)+' 核对':''} · ${available(x)?x.source==='channel'?'渠道未税，按零售实付核对':'展示价，以结算为准':'已超期或暂停报价'}
      ${x.votes?' · ZOL '+fmt(x.rating)+' 分（'+x.votes+' 人）':''}</p>
    ${specs(x,24)?`<p class="hw-specs">${specs(x,24)}</p>`:''}
    <div class="hw-stat"><span>前 30 天中位<b>${v.reference?money(v.reference):'—'}</b></span>
      <span>含当日最低<b>${money(v.low)}</b></span><span>含当日最高<b>${money(v.high)}</b></span></div>
    ${chart(days,'¥','近 90 天单价')}
    ${x.ticks?`<details class="hw-dates"><summary>当日变价记录</summary><ol>${x.ticks.map(([t,p])=>`<li>${clock(t)}　${money(p)}</li>`).join('')}</ol></details>`:''}
    <div class="hw-pair">${queryLinks(partTitle(x))}${addButton(x)}</div>
  </section>`;
}
const uniqueKey=row=>row.source+':'+row.id;
export function detail(book,s,r,selected='',direct=false,axis=s.metric){
  const id=r.id,original=r.offer,slug=r.ref?id:original?.score||original?.chip;
  let offers=original?[original]:[];
  if(r.ref)offers=book.items.filter(x=>!x.inactive&&x.kind===s.kind&&(s.metric==='chip'?x.chip:x.score)===id);
  else if(original)offers=[book.items.find(x=>x.id===original.id)||original];
  const list=offers.flatMap(o=>[o,marketRow(o,'jd')]).filter(Boolean);
  const chosen=list.find(i=>uniqueKey(i)===selected)||original||otherQuote(book,s.kind,slug,s.market)||list.find(i=>available(i))||list[0];
  const menu=list.map(x=>[uniqueKey(x),channels[x.source]+' · '+money(x.price)+' · '+partTitle(x)]);
  const pick=menu.length>1?`<label class="hw-switch">切换具体报价 · ${menu.length} 条${select('detail','具体报价',menu,uniqueKey(chosen))}</label>`:'';
  return `<section class="hw-overview">
    <div class="hw-pair"><h2>${esc(r.name)}</h2>${direct?'':compareButton(s,id,r.name)}</div>
    ${r.val!=null?`<p>${signature(s.kind,s.metric)}　${metricLabel(s,r)}${r.value?'　·　'+fmt(r.value,2)+' 分 / 百元（榜单报价）':''}</p>`:''}
    ${pick}</section>
    ${chosen?priceBlock(chosen):`<section class="hw-block"><p>样本中没有可靠的同款报价，未参与性价比计算。</p>${queryLinks(r.name)}</section>`}
    ${slug?scoreBlock(slug,book.marks[slug],axis):''}`;
}
export function compareStrip(rows){
  if(!rows.length)return '';
  return `<div class="hw-compare"><strong>已选 ${rows.length} / 3</strong><div>${
    rows.map(r=>act('compare',esc(r.name)+icon('close',13),r.id,'',`aria-label="移除 ${esc(r.name)}"`)).join('')}</div>
    ${act('clear-compare','清空','','hw-quiet')}${act('show-compare','开始对比','','hw-button hw-main',rows.length<2?'disabled':'')}</div>`;
}
export function comparison(s,rows){
  const metric=signature(s.kind,s.metric);
  const dims=metrics[s.kind].filter(k=>k!==s.metric&&k!=='rank'&&rows.some(x=>x.ref?.scores[k]||x.offer?.attrs[k]));
  const data=[
    [metric,r=>metricLabel(s,r)],['指标分',r=>fmt(r.score)],['报价',r=>r.offer?money(r.offer.price):'—'],
    ['分 / 百元',r=>fmt(r.value,2)],['较历史中位',r=>r.offer?priceTag(r.offer):'—'],
    ...dims.map(k=>[metricInfo[k][0],r=>r.ref?.scores[k]?fmt(r.ref.scores[k]):r.offer?.attrs[k]?valueText(r.offer.attrs[k],k):'—']),
    ['样本型号',r=>esc(r.offer?partTitle(r.offer):'—')],['详情',r=>act('detail','查看',r.id,'hw-text')],
    ['加入清单',r=>addButton(r.offer,true)||'—']
  ];
  return `<div class="hw-scroll"><table><caption>${kindHeading(s)} · ${channels[s.market]}</caption>
    <thead><tr><th>项目</th>${rows.map(r=>`<th scope="col">${esc(r.name)}</th>`).join('')}</tr></thead>
    <tbody>${data.map(([label,cell])=>`<tr><th scope="row">${label}</th>${rows.map(r=>`<td>${cell(r)}</td>`).join('')}</tr>`).join('')}</tbody>
  </table></div><p>按当前筛选及报价来源对比，未公布指标留空。</p>`;
}
