// Shared by the rankings, market view, comparison and local parts list.
export const groups=[
  ['核心配件',['gpu','cpu','ram','ssd','hdd','mb','psu','cooler','case']],
  ['外设',['monitor','mouse','keyboard','headset','pad']],
  ['整机',['laptop','phone']]
];
export const names={gpu:'显卡',cpu:'处理器',ram:'内存',ssd:'固态硬盘',hdd:'机械硬盘',mb:'主板',psu:'电源',cooler:'散热器',case:'机箱',
  monitor:'显示器',mouse:'鼠标',keyboard:'键盘',headset:'耳机',pad:'鼠标垫',laptop:'笔记本',phone:'手机'};
export const channels={channel:'渠道未税价',zol:'ZOL 参考价',jd:'京东展示价'};
export const families={gpu:'gpu',cpu:'desktop-cpu',laptop:'laptops',mobile:'cpu',phone:'phones'};
export const metrics={
  gpu:['rasterization','rayTracing','compute','efficiency','memory','overall','rank','vram','rating'],
  cpu:['multiCore','singleCore','gaming','overall','rank','cores','threads','rating'],
  laptop:['performance','graphics','battery','display','portability','overall','rank','chip','ram','storage','hz','gpuPower','rating'],
  phone:['performance','battery','display','camera','features','overall','rank','ram','storage','hz','batterySize','rating'],
  ram:['speed','latency','gb','rating'],ssd:['read','write','gb'],hdd:['gb','rpm','rating'],
  mb:['maxRam','slots','rating'],psu:['watt','rating'],cooler:['airflow','noise','pipes','rating'],
  case:['clearance','height','slots','rating'],monitor:['hz','pixels','response','inch','rating'],
  mouse:['dpi','poll','grams','keys','rating'],keyboard:['life','modes','keys','grams','rating'],
  headset:['hours','rating'],pad:['area','width','thick']
};
export const metricInfo={
  rasterization:['光栅性能'],rayTracing:['光追'],compute:['计算'],efficiency:['能效'],memory:['显存子分'],
  overall:['综合评分'],multiCore:['多核'],singleCore:['单核'],gaming:['游戏'],performance:['设备性能'],
  graphics:['图形'],battery:['续航评分'],display:['屏幕评分'],portability:['便携'],camera:['影像'],features:['功能'],
  ram:['运行内存','GB'],storage:['存储空间','GB'],batterySize:['电池容量','mAh'],gpuPower:['显卡最高功耗','W'],
  chip:['移动处理器多核'],rank:['单项原榜','名',true],rating:['用户口碑','分'],cores:['核心数','核'],threads:['线程数','线程'],
  vram:['显存容量','GB'],speed:['内存速率','MT/s'],latency:['理论首字延迟','ns',true],gb:['容量','GB'],
  read:['顺序读','MB/s'],write:['顺序写','MB/s'],rpm:['转速','rpm'],maxRam:['最大内存','GB'],slots:['插槽数','个'],
  watt:['额定功率','W'],airflow:['最大风量','CFM'],noise:['标称噪音','dB',true],pipes:['热管数','根'],
  clearance:['显卡限长','mm'],height:['散热限高','mm'],hz:['刷新率','Hz'],pixels:['像素数','MP'],
  response:['标称响应','ms',true],inch:['屏幕尺寸','英寸'],dpi:['最高分辨率','DPI'],poll:['回报率','Hz'],
  grams:['轻量','g',true],keys:['按键数','键'],life:['标称按键寿命','万次'],modes:['连接模式','种'],
  hours:['标称播放时长','小时'],area:['有效面积','cm²'],width:['宽度','mm'],thick:['厚度','mm']
};
export const benchMetric=(kind,m)=>Object.hasOwn(families,kind)&&metrics[kind]?.includes(m)&&
  !['rating','vram','cores','threads','ram','storage','hz','batterySize','gpuPower'].includes(m);
export const initialMarket=k=>['monitor','mouse','keyboard','headset','pad','case','psu','cooler','mb'].includes(k)?'zol':'channel';
export const supported=k=>Object.hasOwn(names,k);
export const cleanQuery=q=>String(q||'').normalize('NFKC').toLowerCase().replace(/[\s_＋·.,，()（）-]/g,'');
const time=t=>Date.parse(t+'T00:00:00Z');
export const localDay=(now=Date.now())=>new Date(+now+8*3600000).toISOString().slice(0,10);
export const daysBetween=(day,then)=>(time(day)-time(then))/86400000;
const positive=x=>typeof x==='number'&&x>0&&Number.isFinite(x);
export function median(values){
  const a=values.filter(positive).sort((a,b)=>a-b),i=Math.floor(a.length/2);
  return !a.length?null:a.length%2?a[i]:(a[i-1]+a[i])/2;
}
export function priceStats(quotes){
  const [day,price]=quotes.at(-1)||[];
  if(!positive(price))return null;
  const recent=quotes.filter(([d,p])=>d<day&&daysBetween(day,d)<=30&&positive(p));
  const values=recent.map(q=>q[1]),reference=recent.length>=3?median(values):null;
  const pct=reference?(price-reference)*100/reference:null;
  const label=pct==null?'待积累':pct>=5?'溢价':pct<=-5?'折价':'平价';
  const last=recent.at(-1);
  return {day,price,samples:values.length,reference,pct,label,low:Math.min(price,...values),
    high:Math.max(price,...values),delta:last?price-last[1]:null,last:last?.[0]};
}
export function available(row,day=localDay()){
  const gap=daysBetween(day,row.date);
  return !row.inactive&&gap>=0&&gap<=3&&positive(row.price);
}
export function marketRow(row,key){
  if(!row)return null;
  if(row.source===key)return row;
  if(key==='jd'&&row.jd?.sku&&positive(row.jd.price))
    return {...row,source:'jd',quotes:row.jd.quotes,price:row.jd.price,date:row.jd.date||row.date,checked:row.jd.checked,ticks:undefined};
  return null;
}
export function sourceOf(item){
  if(item?.source==='channel'&&/^[a-z]+-[a-f\d]{10}$/.test(item.id))return 'https://diannaobaojia.com/p/'+item.id+'.html';
  if(item?.source==='jd'&&/^[1-9]\d{5,14}$/.test(item.jd?.sku))return 'https://item.jd.com/'+item.jd.sku+'.html';
  if(item?.source==='zol'&&/^[a-zA-Z_]+$/.test(item.catalog)&&/^z\d{4,9}$/.test(item.id))
    return 'https://detail.zol.com.cn/'+item.catalog+'/index'+item.id.slice(1)+'.shtml';
  return '';
}
export const scoreURL=key=>/^(?:cpu|desktop-cpu|gpu|laptops|phones)\/[a-z0-9-]{1,120}$/.test(key)?'https://innoreviews.com/'+key:'';
export function channelsFor(data,kind,metric){
  const usable=i=>{
    if(!metric)return true;
    if(!benchMetric(kind,metric))return positive(specValue(i,metric));
    const mark=data.marks[metric==='chip'?i.chip:i.score];
    return mark&&!mark.removed&&positive(metric==='rank'?mark.rank:mark.scores[metric==='chip'?'multiCore':metric]);
  };
  const items=data.items.filter(x=>x.kind===kind&&!x.inactive&&usable(x));
  return Object.keys(channels).filter(k=>items.some(i=>marketRow(i,k)));
}
export function specValue(row,m){
  if(m==='rating')return row.votes>=5&&positive(row.rating)?row.rating:null;
  return positive(row.attrs[m])?row.attrs[m]:null;
}
function qualified(row,options){
  if(options.brand&&options.brand!==row.brand)return false;
  if(options.limit&&row.price>options.limit)return false;
  if(options.socket&&row.attrs.socket!==options.socket)return false;
  if(options.ddr&&![row.attrs.ddr].flat().includes(options.ddr))return false;
  return true;
}
export function matchesOffer(row,query){
  return !query||cleanQuery([row.name,row.brand,row.spec,...Object.values(row.attrs||{}),row.jd?.sku].join(' ')).includes(cleanQuery(query));
}
export function rank(data,options={}){
  const {kind='gpu',metric=metrics[kind]?.[0],market=initialMarket(kind),mode='performance',day=localDay(),query=''}=options;
  const byValue=mode==='value',benchmark=benchMetric(kind,metric),rawRank=metric==='rank';
  if(!supported(kind)||!metrics[kind].includes(metric)||byValue&&rawRank)return [];
  const low=metricInfo[metric]?.[2]===true;
  const rows=data.items.filter(i=>i.kind===kind&&!i.inactive).map(i=>marketRow(i,market)).filter(Boolean);
  const set=[];
  if(benchmark){
    const linked=new Map();
    for(const x of rows){
      const slug=metric==='chip'?x.chip:x.score;
      if(!slug||!qualified(x,options.brand===data.marks[slug]?.brand?{...options,brand:''}:options))continue;
      if(!linked.has(slug))linked.set(slug,[]);
      linked.get(slug).push(x);
    }
    for(const [slug,ref] of Object.entries(data.marks)){
      if(ref.kind!==(metric==='chip'?'mobile':kind)||ref.removed)continue;
      const val=rawRank?ref.rank:ref.scores[metric==='chip'?'multiCore':metric];
      if(!positive(val)||options.floor&&!rawRank&&val<+options.floor||options.year&&(!ref.launch||ref.launch<options.year))continue;
      let offers=linked.get(slug)||[];
      if(query&&!matchesOffer(ref,query)){
        offers=offers.filter(x=>matchesOffer(x,query));
        if(!offers.length)continue;
      }
      if(options.brand&&ref.brand!==options.brand&&!offers.length)continue;
      const prices=offers.filter(x=>available(x,day)).sort((a,b)=>a.price-b.price||a.id.localeCompare(b.id));
      const offer=prices[0];
      if((byValue||options.priced||options.limit||options.socket||options.ddr)&&!offer)continue;
      set.push({id:slug,name:ref.name,brand:ref.brand,ref,offer,offers:prices,
        val,score:rawRank?null:val,value:!rawRank&&offer?100*val/offer.price:null});
    }
  }else{
    // Same denominator even when search, brand and budget filters change.
    const values=data.items.filter(i=>i.kind===kind&&!i.inactive).map(i=>specValue(i,metric)).filter(positive);
    if(!values.length)return [];
    const best=low?Math.min(...values):Math.max(...values);
    for(const x of rows){
      const val=specValue(x,metric);
      if(!positive(val)||!qualified(x,options)||!matchesOffer(x,query))continue;
      const fresh=available(x,day);
      if(!fresh&&(byValue||options.priced||options.limit))continue;
      const score=metric==='rating'?val*10:100*(low?best/val:val/best);
      set.push({id:x.id,name:x.name,brand:x.brand,val,score,value:fresh?100*score/x.price:null,offer:x,offers:[x]});
    }
  }
  const weight=r=>byValue?r.value:low?-r.val:r.val;
  set.sort((a,b)=>weight(b)-weight(a)||(a.offer?.price??Infinity)-(b.offer?.price??Infinity)||a.id.localeCompare(b.id));
  set.forEach((r,i)=>{r.position=i&&weight(set[i-1])===weight(r)?set[i-1].position:i+1;});
  return set;
}
// A fixed panel, indexed to 100 on its first date. Every plotted observation
// must contain all of the exact same item IDs. Skip holes, never interpolate.
export function marketIndex(offers,span=30,asOf='',formula='geometric'){
  const end=asOf||offers.map(x=>x.date).sort().at(-1);
  const none={points:[],members:[],start:null,end,pct:null};
  if(!end)return none;
  const sets=offers.filter(x=>!x.inactive&&x.date===end&&x.quotes.length>1).map(x=>({
    id:x.id,values:new Map(x.quotes.filter(([d,p])=>positive(p)&&d<=end&&daysBetween(end,d)<span))
  })).filter(x=>x.values.has(end)&&x.values.size>1);
  if(sets.length<3)return none;
  const dates=[...new Set(sets.flatMap(x=>[...x.values.keys()]))].sort();
  // Keep a broad panel across the densest observation dates. Reject a date
  // if it would shrink the common basket below 50% of eligible products.
  const minimum=Math.max(3,Math.ceil(sets.length*.50));
  const counts=new Map();
  for(const item of sets)for(const d of item.values.keys())counts.set(d,(counts.get(d)||0)+1);
  let panel=sets;
  const kept=[];
  for(const d of dates.sort((a,b)=>counts.get(b)-counts.get(a)||a.localeCompare(b))){
    const next=panel.filter(x=>x.values.has(d));
    if(next.length<minimum)continue;
    panel=next;
    kept.push(d);
  }
  if(kept.length<2)return none;
  kept.sort();
  const start=kept[0];
  const points=kept.map(d=>{
    const relatives=panel.map(x=>x.values.get(d)/x.values.get(start));
    const ratio=formula==='median'?median(relatives):Math.exp(relatives.reduce((s,r)=>s+Math.log(r),0)/relatives.length);
    return [d,ratio*100];
  });
  if(points.length<2)return none;
  return {points,members:panel.map(x=>x.id),start,end,pct:points.at(-1)[1]-100};
}
export function marketSummary(data,kind,market,span=30,day=localDay(),formula='geometric'){
  const all=data.items.filter(x=>(kind==='all'||x.kind===kind)&&!x.inactive).map(i=>marketRow(i,market)).filter(Boolean);
  const end=all.map(i=>i.date).sort().at(-1);
  const offers=all.filter(i=>i.date===end).map(x=>({...x,...priceStats(x.quotes)}));
  const comparable=offers.filter(o=>o.pct!=null);
  const sale=comparable.filter(x=>x.pct<=-5).length,high=comparable.filter(x=>x.pct>=5).length;
  return {offers,end,count:comparable.length,sale,high,fair:comparable.length-sale-high,
    index:marketIndex(offers,span,end,formula),stale:!offers.length||!available(offers[0],day)};
}

// A separate lookup gives visitors another quotation when their selected
// series is empty. The offer never enters that series' denominator.
export function otherQuote(book,kind,slug,market,day=localDay()){
  if(!slug)return null;
  const items=book.items.filter(x=>x.kind===kind&&available(x,day)&&(x.score===slug||x.chip===slug));
  for(const source of ['zol','channel','jd']){
    if(market===source)continue;
    const item=items.map(x=>marketRow(x,source)).filter(x=>x&&available(x,day))
      .sort((a,b)=>a.price-b.price||a.id.localeCompare(b.id))[0];
    if(item)return item;
  }
  return null;
}
export function scoreHistory(ref,axis){
  const name=axis==='chip'?'multiCore':axis;
  const series=(ref.past||[]).map(([date,values])=>[date,values[name]]);
  series.push([ref.date,ref.scores[name]]);
  return series.filter(x=>positive(x[1]));
}

// Fail closed when a malformed or incomplete cached file reaches a reader.
// Data from templates is escaped separately, including item and feed labels.
export function readable(book){
  const date=v=>typeof v==='string'&&/^20\d\d-\d\d-\d\d$/.test(v)&&Number.isFinite(Date.parse(v));
  const scores=o=>o&&typeof o==='object'&&Object.keys(o).length&&Object.entries(o).every(
    ([k,n])=>/^[a-zA-Z]{1,20}$/.test(k)&&positive(n)&&n<=100);
  const validPrices=(quotes,day,amount)=>Array.isArray(quotes)&&quotes.length>0&&quotes.at(-1)?.[0]===day&&
    quotes.at(-1)?.[1]===amount&&quotes.every((q,i)=>Array.isArray(q)&&date(q[0])&&positive(q[1])&&q[1]<=250000&&(!i||q[0]>quotes[i-1][0]));
  if(book?.version!==1||!Number.isFinite(Date.parse(book.updatedAt))||!book.marks||!book.feeds||
    !Array.isArray(book.items)||!book.items.length||book.items.length>50000)return false;
  for(const [key,feed] of Object.entries(book.feeds)){
    if(!/^(?:channel|(?:zol|inno|rank)-[a-z]+)$/.test(key)||!feed||
      !['ok','kept','partial','unavailable'].includes(feed.status)||feed.day&&!date(feed.day))return false;
  }
  for(const [slug,r] of Object.entries(book.marks)){
    if(!scoreURL(slug)||!r||!slug.startsWith(families[r.kind]+'/')||typeof r.name!=='string'||typeof r.brand!=='string'||
      !scores(r.scores)||!date(r.date)||r.launch&&!date(r.launch)||r.rankDate&&!date(r.rankDate)||
      r.archive&&!date(r.archive)||r.rank!=null&&(!Number.isInteger(r.rank)||!positive(r.rank))||
      !Array.isArray(r.changes)||!r.changes.every(q=>Array.isArray(q)&&date(q[0])&&q.slice(1).every(n=>n===null||positive(n)))||
      r.past&&(!Array.isArray(r.past)||!r.past.every(q=>Array.isArray(q)&&date(q[0])&&scores(q[1]))))return false;
  }
  const ids=new Set();
  for(const row of book.items){
    if(!row||!supported(row.kind)||typeof row.id!=='string'||!['channel','zol'].includes(row.source)||
      !sourceOf(row)||ids.has(row.id)||typeof row.name!=='string'||typeof row.brand!=='string'||typeof row.attrs!=='object'||!row.attrs||
      !date(row.date)||!validPrices(row.quotes,row.date,row.price)||row.votes!=null&&!positive(row.votes)||
      row.score&&!Object.hasOwn(book.marks,row.score)||row.chip&&!Object.hasOwn(book.marks,row.chip)||
      row.jd&&(!/^[1-9]\d{5,14}$/.test(row.jd.sku)||!validPrices(row.jd.quotes,row.date,row.jd.price))||
      row.ticks&&(!Array.isArray(row.ticks)||!row.ticks.every(q=>Array.isArray(q)&&Number.isFinite(Date.parse(q[0]))&&positive(q[1]))))return false;
    ids.add(row.id);
  }
  return true;
}
