// Public numeric facts only. Each source owns its own keys and price series.
export const pricingSite='https://diannaobaojia.com';
export const zol='https://detail.zol.com.cn';
export const inno='https://innoreviews.com';
export const sets={gpu:'gpu',cpu:'desktop-cpu',phone:'phones',laptop:'laptops',mobile:'cpu'};
export const listings={
  gpu:['vga'],cpu:['cpu'],ram:['memory'],mb:['motherboard'],ssd:['solid_state_drive'],
  hdd:['hard_drives'],psu:['power'],cooler:['cooling_product'],case:['case'],monitor:['lcd'],
  mouse:['mice','Ergonomics_mouse'],keyboard:['keyboard','ergonomic_keyboard'],headset:['microphone'],
  laptop:['notebook','ultrabook'],phone:['cell_phone'],pad:['mouse_dian']
};
export const pads=['1137212','1279464','364454','206899','206897','402806','1385352','1170538','1409059','135517'];
export const positive=(value,max=999999)=>typeof value==='number'&&Number.isFinite(value)&&value>0&&value<=max;
const price=v=>{const n=Number(String(v).replace(/,/g,''));return positive(n,250000)?n:null;};
const num=(s,regex,max=999999)=>{const v=Number(s.match(regex)?.[1]);return positive(v,max)?v:undefined;};
export const dayOf=t=>new Date(+new Date(t)+288e5).toISOString().slice(0,10);
export const validDay=day=>typeof day==='string'&&/^20\d\d-\d\d-\d\d$/.test(day)&&
  Number.isFinite(Date.parse(day))&&new Date(day).toISOString().slice(0,10)===day;
export const clean=v=>typeof v==='string'?v.replace(/<[^>]*>/g,' ').replace(/&nbsp;|&#160;/g,' ')
  .replace(/&amp;/g,'&').replace(/&times;/g,'×').replace(/&quot;|&#34;/g,'"').replace(/[\u0000-\u0020\u007f]+/g,' ').trim().slice(0,142):'';
const tidy=v=>clean(v).normalize('NFKC').toUpperCase().replace(/[‐‑–—－]/g,'-');
const distinct=a=>[...new Set(a)];
function csv(text) {
  const rows=[];let row=[],v='',quoted=false;
  for(let i=0;i<=text.length;i++) {
    const ch=text[i]??'\n';
    if(ch==='"'){
      if(quoted&&text[i+1]==='"'){v+='"';i++;}
      else quoted=!quoted;
    }else if(!quoted&&(ch===','||ch==='\n')){
      row.push(v.replace(/\r$/,''));v='';
      if(ch==='\n'){if(row.length>1)rows.push(row);row=[];}
    }else v+=ch;
    if(v.length>1000||row.length>50||rows.length>8000)throw Error('too large');
  }
  if(quoted||!rows.length)throw Error('csv');
  const head=rows.shift().map(k=>k.replace(/^\uFEFF/,''));
  if(!['url','name','rank','inno_score'].every(k=>head.includes(k)))throw Error('columns');
  return rows.filter(values=>values.length===head.length)
    .map(values=>Object.fromEntries(head.map((k,i)=>[k,values[i]])));
}
const fields={
  cpu:['singleCore','multiCore','gaming'],gpu:['rasterization','rayTracing','compute','efficiency','memory'],
  laptop:['performance','graphics','display','battery','portability'],phone:['performance','display','camera','battery','features'],
  mobile:['singleCore','multiCore','efficiency','igpu','platform']
};
// InnoReviews publishes derived scores and ordered tables under CC BY 4.0.
// Do not infer or reconstruct proprietary benchmark scores from their rank.
export function parseScores(text,kind,day,ranking=false){
  if(!Object.hasOwn(sets,kind))throw Error('unknown family');
  const rows=new Map();
  for(const r of csv(text)){
    const slug=r.url.match(/^https:\/\/innoreviews\.com\/([a-z-]+\/[a-z0-9-]{1,120})$/)?.[1];
    if(!slug||!slug.startsWith(sets[kind]+'/')||rows.has(slug)||!clean(r.name)||
      (validDay(r.release_date)&&r.release_date>day))continue;
    if(ranking){
      if(r.form_factor&&r.form_factor!=='desktop')continue;
      const rank=Number(r.rank);
      if(Number.isSafeInteger(rank)&&positive(rank,100000))rows.set(slug,rank);
      continue;
    }
    const scores={};
    for(const name of ['overall',...fields[kind]]){
      const value=Number(r[name==='overall'?'inno_score':'score_'+name]);
      if(positive(value,100))scores[name]=value;
    }
    if(!Object.keys(scores).length)continue;
    const record={kind,name:clean(r.name),brand:clean(r.brand),scores};
    if(validDay(r.release_date))record.launch=r.release_date;
    rows.set(slug,record);
  }
  return rows;
}
const socketName=s=>tidy(s).replace(/SOCKET|\s+/g,'').match(/^(?:LGA(?:115[0156]|1200|1700|1851)|AM[45])$/)?.[0];
// A spec field can list DDR4 and DDR5 together. Never infer a generation
// from a model suffix such as "C36" or an unrelated capacity.
const ddrNames=s=>[...tidy(s).matchAll(/(?:^|[^\w])(?:DDR|D)([345])(?=\b|DIMM|[1-9]\d{3}MHZ)/g)].map(m=>'DDR'+m[1]);
const boardName=s=>/E-?ATX|扩展型ATX/i.test(s)?'EATX':/(?:MICRO[- ]?|M-?)ATX/i.test(s)?'MATX':
  /(?:MINI[- ]?)?ITX/i.test(s)?'ITX':/\bATX\b/i.test(s)?'ATX':undefined;
const dimension=(s,n)=>s.match(/(\d+(?:[.]\d+)?)\s*[X×*]\s*(\d+(?:[.]\d+)?)\s*[X×*]\s*(\d+(?:[.]\d+)?)\s*MM/i)?.[n];
const memoryTypes=x=>distinct((Array.isArray(x)?x:[x]).flatMap(ddrNames));
function countName(s,max){
  const unit=n=>'零一二三四五六七八九'.indexOf(n);
  const m=s.match(/^([一二三四五六七八九十百\d]{1,5})(?:核心|核|线程)/);
  if(!m)return;
  if(+m[1]&&+m[1]<=max)return +m[1];
  let n=0,part=0;
  for(const c of m[1]){
    if(c==='百'||c==='十'){n+=(part||1)*(c==='百'?100:10);part=0;}
    else if(unit(c)>=0)part=unit(c);
    else return;
  }
  if(n+part>0&&n+part<=max)return n+part;
}
function capacity(s){
  const m=s.match(/(?:^|\D)(\d+(?:[.]\d+)?)\s*(T|G)(?:B)?(?![A-Z0-9])/);
  if(m)return +m[1]*(m[2]==='T'?1000:1);
}
const extract=(obj,keys)=>keys.map(k=>obj[k]).filter(Boolean).join(' ');
export function attributes(kind,title,extra='',params={},supplied={}){
  const s=tidy(extra+' '+title),a={},get=(...keys)=>tidy(extract(params,keys));
  if(kind==='cpu'||kind==='mb'){
    a.socket=socketName(supplied.so)||socketName(get('CPU插槽','插槽类型','CPU插槽类型'))||socketName(s.match(/\b(?:LGA\s*\d{4}|AM[45])\b/)?.[0]);
    const mem=memoryTypes(supplied.dd);
    a.ddr=mem.length?mem:memoryTypes(get('内存类型','支持内存类型')||s);
    if(!a.ddr.length)delete a.ddr;
    if(kind==='cpu'){
      a.cores=countName(get('核心数量'),256)||num(s,/(\d+)\s*核/,256);
      a.threads=countName(get('线程数量'),512)||num(s,/(\d+)\s*线程/,512);
      if(/不支持|^无$/.test(get('集成显卡'))||/(?:不带集显|无核显|无集显)/.test(s)||/\d{4,5}K?F(?:[^A-Z]|$)/.test(s))a.noGraphics=true;
    }else{
      a.board=boardName(get('主板板型')||s);
      a.maxRam=num(get('最大内存容量'),/(\d+)GB/,4096);
      a.slots=num(get('内存插槽','内存类型'),/([1-8])\s*(?:×|X|个|条)/);
    }
  }else if(kind==='gpu'){
    a.vram=num(get('显存容量')+' '+s,/(?:^|[^\d])(\d{1,2})\s*G(?:B|D\d|[^A-Z0-9]|$)/,96);
    a.length=num(get('显卡尺寸','显卡长度','产品尺寸'),/(?:^|[^\d.])(\d{2,3}(?:\.\d+)?)\s*(?:MM|[X×*])/,600);
    a.recommended=num(get('建议电源','推荐电源'),/(\d{3,4})W/,2500);
  }else if(kind==='ram'){
    a.ddr=memoryTypes(supplied.dd)[0]||memoryTypes(s)[0];
    a.speed=num(get('内存主频','内存频率')+' '+s,/(?:DDR[345]\s*[-/]?\s*|\b)((?:1[0-2]\d{3}|[1-9]\d{3}))(?:\s*(?:MHZ|MT\/S|HZ)|\b)/,12800);
    const cap=tidy(extra).match(/\b(\d+)\s*GB?\b/)?.[1];
    const kit=s.match(/(\d+)\s*G(?:B)?\s*[*×X]\s*([248])\b/);
    const reversed=s.match(/\b([248])\s*[*×X]\s*(\d+)\s*G(?:B)?\b/);
    const count=+(kit?.[2]||reversed?.[1]),size=+(kit?.[1]||reversed?.[2]);
    if(count&&size&&size<=256){a.modules=count;a.gb=count*size;}
    else a.gb=Number(cap)||capacity(s)||num(s,/(?:^|[^\d])(\d{1,3})G(?:[1-9]\d{3})\b/,256);
    a.cl=num(s,/\bCL?(\d{1,3})(?!\d)/,150);
    if(a.cl&&a.speed)a.latency=Math.round(20000*a.cl/a.speed)/10;
    if(/笔记本|SO-?DIMM|LAPTOP/.test(s+get('适用类型')))a.mobile=true;
    if(supplied.ec||/\b(?:ECC|RDIMM)\b/.test(s))a.ecc=true;
  }else if(kind==='ssd'||kind==='hdd'){
    a.gb=capacity(get('存储容量','硬盘容量')+' '+s);
    a.read=num(s,/R\/W\s*(\d{3,5})/,35000)||num(get('读取速度','顺序读取'),/(\d+)MB/,35000);
    a.write=num(s,/R\/W\s*\d+\s*\/\s*(\d{3,5})/,35000)||num(get('写入速度','顺序写入'),/(\d+)MB/,35000);
    a.rpm=num(get('转速')+' '+s,/(\d{4,5})\s*(?:RPM|转)/,20000);
    a.interface=/SATA/.test(s)?'SATA':/NVME|M\.2/.test(s)?'NVMe / M.2':undefined;
  }else if(kind==='psu'){
    a.watt=num(get('额定功率')||s,/(?:^|[^\d])(\d{3,4})\s*W/,3000);
    a.plus=(get('转换效率','80PLUS认证')||s).match(/(?:钛金|白金|金|银|铜|白)牌/)?.[0];
  }else if(kind==='case'){
    a.board=boardName(get('适用主板','机箱结构')||s);
    a.clearance=num(get('显卡限长','显卡长度'),/(\d{3})\s*MM/,600);
    a.height=num(get('CPU散热器限高','散热器限高'),/(\d{2,3})\s*MM/,350);
    a.slots=num(get('扩展插槽'),/(\d{1,2})/,18);
  }else if(kind==='cooler'){
    a.fans=num(get('风扇数量')+' '+s,/(\d+)\s*(?:个|把|风扇)/,8);
    a.pipes=num(get('热管数量')||s,/(\d+)\s*(?:根|热管|个)/,15);
    a.airflow=num(get('最大风量','风量').split('-').at(-1),/([\d.]+)\s*CFM/,500);
    a.noise=num(get('噪音','风扇噪音'),/([\d.]+)\s*DB/,90);
  }
  if(kind==='laptop'||kind==='phone'){
    const ram=get('内存容量','运行内存','RAM容量')||s;
    const pair=ram.match(/(?:^|[^\d])(\d{1,3})\s*(?:GB?)?\s*(?:[+/·]|\s)\s*(\d{1,4})\s*([GT])B?(?!\d)/);
    if(pair&&+pair[1]<=256){
      a.ram=+pair[1];a.storage=+pair[2]*(pair[3]==='T'?1000:1);
    }else a.ram=num(get('内存容量','运行内存','RAM容量'),/(\d{1,3})\s*GB/,256);
    a.inch=num(get('屏幕尺寸','主屏尺寸'),/([\d.]+)\s*英寸/,24);
    a.hz=num(get('屏幕刷新率')+' '+s,/(\d{2,3})\s*HZ/,600);
    a.batterySize=num(get('电池容量'),/(\d{3,5})\s*MAH/,30000);
    a.gpuPower=num(get('显卡最高功耗'),/(\d{2,3})\s*W/,300);
  }
  if(kind==='monitor'){
    const display=get('最佳分辨率','最大分辨率');
    a.hz=num(get('刷新率')+' '+s,/(\d{2,4})\s*HZ/,1500);
    a.inch=num(get('屏幕尺寸')+' '+s,/([\d.]+)\s*英寸/,110);
    a.panel=get('面板类型').slice(0,20)||undefined;
    const wh=(display||s).match(/(\d{3,4})\s*[X×*]\s*(\d{3,4})/);
    if(wh){a.pixels=Math.round(+wh[1]*+wh[2]/10000)/100;a.resolution=wh[1]+'×'+wh[2];}
    a.response=num(get('响应时间','灰阶响应时间'),/([\d.]+)\s*MS/,80);
  }
  if(kind==='mouse'||kind==='keyboard'){
    a.keys=num(get('按键数')||s,/(?:^|按键数:)\s*(\d{1,3})(?:个|键|$)/,180);
    a.poll=num(get('回报率','轮询率','USB回报率'),/(\d{2,5})\s*(?:HZ|$)/,32000);
    a.grams=num(get('鼠标重量','键盘重量').replace(/±\s*[\d.]+/g,''),/([\d.]+)\s*(?:G|克)/,5000);
    if(a.grams&&a.grams<15)delete a.grams;
    const links=get('连接方式')||s.match(/连接方式:\s*([^\s]+)/)?.[1]||'';
    if(links)a.connect=links.slice(0,32);
    if(kind==='mouse'){
      a.dpi=num(get('最高分辨率')||s,/(\d{3,6})\s*DPI/,150000);
    }else{
      a.life=num(get('按键寿命'),/([\d.]+)万次/);
      if(!a.life){const billions=num(get('按键寿命'),/([\d.]+)亿次/,30);if(billions)a.life=billions*10000;}
      a.switches=get('轴体','轴体分类','按键技术').slice(0,20)||undefined;
      if(/^支持/.test(get('可插拔轴体')))a.hotSwap=true;
      const modes=[/有线|(?:^| )USB/,/蓝牙/,/2\.4G?|无线(?!蓝牙)/].filter(r=>r.test(links)).length;
      if(modes)a.modes=modes;
    }
  }
  if(kind==='headset'){
    a.wear=get('佩戴方式').slice(0,22)||undefined;
    a.driver=num(get('驱动单元','扬声器直径'),/([\d.]+)\s*MM/,100);
    a.bluetooth=num(get('蓝牙版本'),/(\d\.\d)/,8);
    const battery=get('音乐播放时间')||get('续航时间')||get('使用时间');
    const solo=battery.split(/(?:配合|搭配|总续航|[，,；;]\s*充电[仓盒])/)[0];
    if(!/充电[仓盒]|综合|合计/.test(battery)||/单次|单耳|耳机单|^耳机[:约]/.test(solo))
      a.hours=num(solo,/([\d.]+)\s*(?:小时|H)/,200);
    if(get('降噪功能').includes('主动降噪'))a.anc=true;
  }
  if(kind==='pad'){
    const dims=get('尺寸厚度','尺寸','产品尺寸');
    const [w,h,t]=[1,2,3].map(i=>Number(dimension(dims,i)));
    if(positive(w,3000)&&positive(h,3000)&&positive(t,30)){
      a.width=w;a.depth=h;a.thick=t;a.area=Math.round(w*h/100);
    }
    a.fabric=get('材质').slice(0,20)||undefined;
  }
  return Object.fromEntries(Object.entries(a).filter(([,v])=>v!==undefined));
}
const keyOf=sku=>/^[a-z]{2,9}-[a-f\d]{10}$/.test(sku);
export function parseChannel(body,header){
  const date=header.match(/(?:数据更新于|数据日期[：:]|每日渠道参考报价 ·)\s*(20\d\d-\d\d-\d\d)/)?.[1];
  if(!validDay(date))throw Error('channel date');
  const rows=[],seen=new Set(),entries=JSON.parse(body);
  if(!Array.isArray(entries)||entries.length>15000)throw Error('channel list');
  for(const q of entries){
    if(!q||!keyOf(q.i)||q.i.split('-')[0]!==q.c||seen.has(q.i)||!positive(q.p,250000))continue;
    const name=clean(q.n),brand=clean(q.b),spec=clean(q.s),kind=q.c==='audio'?'headset':q.c;
    if(!Object.hasOwn(listings,kind)||!name||/二手|拆机|拆卡|充新|翻新|矿卡|无保|网吧|订金|样机|工包|裸包|工程样|残次|定金|拆封|准系统|返修|服务器|老平台|预售|包装破|报备|拆$|二次销售/.test(brand+name))continue;
    if(kind==='headset'&&!/FreeBuds|FreeClip|FreeArc|AirPods|耳机/i.test(name))continue;
    seen.add(q.i);
    const attrs=attributes(kind,name,spec,{},q);
    rows.push({id:q.i,kind,name,brand,spec,attrs,source:'channel',price:q.p,date});
  }
  return {date,rows};
}
// A real observation has both a date and a price in the source. Never use a
// 'yesterday' delta to invent a missing day. Some archives skip holidays.
export function priceHistory(text,id,latest){
  if(!keyOf(id)||!text.includes('/p/'+id+'.html'))return [];
  const out=new Map();
  for(const m of text.matchAll(/data-d="(20\d\d-\d\d-\d\d)"\s+data-p="([0-9,.]{1,12})"/g)){
    const day=m[1],v=price(m[2]);
    if(validDay(day)&&day<=latest&&v!=null)out.set(day,v);
  }
  return [...out].sort(([a],[b])=>a.localeCompare(b));
}
function facts(text){
  const params={};
  for(const re of [/<li title="[^"]{0,130}">([^<：]{1,24})：([^<]{1,150})<\/li>/g,
    /<p><span>([^<：]{1,24})：<\/span>([^<]{1,150})<\/p>/g,
    /id="newPmName_(\d{1,4})"[^>]*>([\s\S]{1,500}?)<\/span>[\s\S]{0,900}?id="newPmVal_\1"[^>]*>([\s\S]{1,1050}?)<\/span>/g]){
    for(const row of text.matchAll(re)){
      const k=clean(row.at(-2)).replace(/\s/g,''),v=clean(row.at(-1));
      if(/^[\u4e00-\u9fffA-Za-z0-9/]{1,20}$/.test(k)&&v&&!/暂无|未知|纠错|未公布/.test(v)&&!Object.hasOwn(Object.prototype,k))params[k]=v;
    }
  }
  return params;
}
const zolName=x=>clean(x).replace(/[\s　]+/g,' ').trim();
function badge(s){
  const count=num(s,/class="comment-num"[^>]{0,240}>(\d{1,8})人点评/,99999999);
  const rating=num(s,/class="score">([\d.]{1,4})</,10);
  return count&&rating?{votes:count,rating}:{};
}
function branded(s){
  const lead=s.match(/^(?:西部数据|希捷|雷蛇|金士顿|金百达|阿斯加特|威刚|光威|芝奇|玖合|英睿达|七彩虹|微星|华硕|技嘉|索泰|华擎|蓝宝石|影驰|瀚铠|双敏|映泰|漫步者|洛斐|极度未知|小米|红米|一加|华为|苹果|联想|惠普|华擎|戴尔|荣耀|三星|飞利浦|泰坦军团|科赋|机械革命|机械师|玩家国度)/);
  if(lead)return lead[0];
  const key=s.match(/^(?:[A-Za-z][a-zA-Z0-9-]{1,15}|[\u4e00-\u9fff]{1,6})/)?.[0];
  return key||'';
}
function normalPrice(s){
  return price(s.match(/class="price price-normal"\s*>\s*(?:<span>\s*)?<b class="price-sign">[￥¥]<\/b><b class="price-type">([\d,.]{1,12})</)?.[1]);
}
export function parseZol(text,kind,date){
  const rows=[],seen=new Set();
  if(!Object.hasOwn(listings,kind)||!validDay(date))return rows;
  const hits=[...text.matchAll(/href="\/(\w+)\/index(\d{4,9})\.shtml" class="pic"[^>]{0,400}><img[^>]{0,900}?alt="([^"]{1,200})"/g)];
  for(const [i,hit] of hits.entries()){
    const [,catalog,key,raw]=hit,name=zolName(raw);
    if(!listings[kind].includes(catalog)||seen.has(key)||!name)continue;
    const full=text.slice(hit.index,Math.min(hit.index+8500,hits[i+1]?.index??text.length));
    const block=full.slice(0,3200).split(/class="item-b2cprice"/)[0];
    const value=normalPrice(block);
    if(!value)continue;
    const tags=clean(block.match(/<h3>[\s\S]{0,650}?<span>([^<]{1,370})<\/span>/)?.[1]);
    const jd=merchantOffer(full,value);
    const region=block.match(new RegExp('href="/(\\d{1,5})/'+key+'/review[.]shtml"'))?.[1];
    const param=region?'/'+region+'/'+key+'/param.shtml':undefined;
    rows.push({id:'z'+key,kind,name,brand:branded(name),catalog,source:'zol',attrs:attributes(kind,name,tags),
      ...(jd?{jd}:{}),...(param?{param}:{}),
      ...badge(block),price:value,date});
    seen.add(key);
  }
  return rows;
}
export function parseZolDetail(text,kind,catalog,num,date,spec=''){
  if(!listings[kind]?.includes(catalog)||!/^\d{4,9}$/.test(num)||!validDay(date))return null;
  const name=zolName(text.match(/<h1[^>]*>([^<]{1,200})</)?.[1]);
  const value=normalPrice(text)||price(text.match(/参考报价：<\/strong><b class="price-sign">[￥¥]<\/b><b class="price-type">([\d,.]{1,12})</)?.[1]);
  if(!name||!value||!text.includes('/index'+num+'.shtml'))return null;
  const path=text.match(new RegExp('href="(/\\d{1,5}/'+num+'/param[.]shtml)"'))?.[1];
  const params={...facts(text),...(path&&spec.includes('/'+num+'/')?facts(spec):{})};
  return {id:'z'+num,kind,name,brand:branded(name),catalog,source:'zol',price:value,date,
    attrs:attributes(kind,name,'',params),...(path&&spec?{sheet:path}:{})};
}
// Never match on a substring alone. A missing suffix, RAM capacity or
// region can turn a budget GPU into a different benchmark class.
function silicon(text){
  const s=tidy(text).replace('U1TRA','ULTRA');
  const codes=[
    [/(?:^|[^A-Z])I([3579])[- ]?(\d{4,5})([A-Z]{0,3})(?![A-Z0-9+])/,'I'],
    [/(?:^|[^A-Z])(?:R(?:YZEN)?\s*)([3579])[- ]?(\d{4,5})(X3D2?|[A-Z]{0,3})(?![A-Z0-9+])/,'R'],
    [/(?:ULTRA\s*|\bU)([3579])[- ]?(\d{3})([A-Z]{0,3})(?![A-Z0-9+])/,'U']
  ];
  for(const [regex,prefix] of codes){
    const m=s.match(regex);
    if(m)return prefix+m[1]+'-'+m[2]+m[3]+(/\bPLUS\b/.test(s)?'+':'');
  }
}
function gpuKey(text){
  const s=tidy(text);
  if(/LAPTOP|MOBILE|笔记本|低功耗版|BLACKWELL PRO|\bADA\b|专业卡|WORKSTATION|移动版|改装|魔改|矿卡|(?:GTX|RTX|RX)\s*\d{4}\s*M\b/.test(s))return;
  const m=s.match(/(?:^|[^A-Z])((?:RTX|GTX|RX))[- ]?(\d{4})[- ]?(?:(TI\s*SUPER|TI|SUPER|XTX|XT|GRE|D\s*V2|D)(?![A-Z]))?(?![A-Z0-9]|[ -]?(?:TS|SUPER|TI|XTX|XT|GRE|DV2)\b)/);
  if(!m)return;
  const stem=m[1]+m[2]+(m[3]||'').replace(/\s+/g,'');
  const memory=num(s,/(?:^|[-\s/])(?:O|A|T)?(\d{1,2})\s*G(?:B|D[\dX]+|[^A-Z0-9]|$)/,96);
  // Reject nonstandard capacity variants instead of assigning the baseline
  // score of the unmodified board. Multi-capacity families require a match.
  const standard={RTX3070:8,RTX3070TI:8,RTX3060TI:8,RTX3090:24,RTX3090TI:24,
    RTX4070:12,RTX4070SUPER:12,RTX4070TI:12,RTX4070TISUPER:16,RTX4080:16,RTX4080SUPER:16,
    RTX4090:24,RTX4090D:24,RTX4060:8,RTX5050:8,RTX5060:8,RTX5070:12,RTX5070TI:16,
    RTX5080:16,RTX5090:32,RTX5090D:32};
  if(memory&&standard[stem]&&standard[stem]!==memory)return;
  if(stem==='GTX1050'&&memory===4)return;
  if(['RTX5060TI','RX9060XT','RTX4060TI','RX7600XT','RTX3050','RTX3060','RTX3080','RX9050'].includes(stem)){
    if(!memory||/ XT LP/.test(s))return;
    return stem+'/'+memory;
  }
  if(/5090/.test(stem)&&/V2|24GB?/.test(s))return;
  return stem;
}
const aliases={荣耀:'HONOR',小米:'XIAOMI',华为:'HUAWEI',苹果:'APPLE',三星:'SAMSUNG',一加:'ONEPLUS',红米:'REDMI',真我:'REALME'};
const standard=s=>tidy(s).replace(/荣耀|小米|华为|苹果|三星|一加|红米|真我/g,w=>aliases[w]).replace(/[\s()-]/g,'');
function phoneKey(title,brand){
  let name=standard(tidy(title).split(/\s*\(?\s*\d{1,2}\s*(?:GB?)?\s*[+/]\s*\d{1,4}(?:G|T)/)[0].replace(/\s+(?:128|256|512|1024|1|2)\s*[TG]B?.*$/,''));
  const maker=standard(brand||'');
  if(!name||/[\u4e00-\u9fff]/.test(name)||!/\d/.test(name))return;
  if(!/^(?:IQOO|IPHONE|APPLE|ONEPLUS|HONOR|HUAWEI|SAMSUNG|REDMI|XIAOMI|VIVO|OPPO|REALME|POCO|GOOGLE|MOTOROLA)/.test(name)){
    if(!/^(?:ONEPLUS|HONOR|HUAWEI|SAMSUNG|REDMI|XIAOMI|VIVO|OPPO|REALME)$/.test(maker))return;
    name=maker+name;
  }
  return name.replace(/^APPLEIPHONE/,'IPHONE');
}
function macKey(text){
  const name=tidy(text);
  if(/PROLED|定制/.test(name))return;
  const family=name.match(/MACBOOK\s*(AIR|PRO)/)?.[1];
  const chip=name.match(/M([1-9])\s*(PRO|MAX|ULTRA)?(?![A-Z0-9])/);
  const size=name.match(/(?:^|\s)(1[3456])(?:寸|英寸|\s*\()/)?.[1];
  if(family&&chip&&size)return [family,size,...chip.slice(1)].join('/');
}
const idFor=(kind,name,brand)=>kind==='gpu'?gpuKey(name):kind==='phone'?phoneKey(name,brand):
  kind==='laptop'?macKey(name):silicon(name);
export function matchScores(records,marks){
  const index=new Map();
  for(const [slug,ref] of Object.entries(marks)){
    if(ref.removed)continue;
    const key=idFor(ref.kind,ref.name,ref.brand);
    if(!key)continue;
    const tag=ref.kind+':'+key;
    index.set(tag,index.has(tag)?null:slug);
  }
  for(const x of records){
    delete x.score;delete x.chip;
    if(!Object.hasOwn(sets,x.kind))continue;
    const key=idFor(x.kind,x.kind==='gpu'&&x.attrs?.vram?x.name+' '+x.attrs.vram+'GB':x.name,x.brand);
    const slug=key&&index.get(x.kind+':'+key);
    if(slug)x.score=slug;
    if(x.kind==='laptop'){
      const cpu=silicon(x.name);
      if(cpu&&index.get('mobile:'+cpu))x.chip=index.get('mobile:'+cpu);
    }
  }
}
// Keep only a canonical product number and the public amount on that same
// JD card. Discard partner redirects, query strings and tracking identifiers.
export function merchantOffer(block,basePrice){
  const area=block.match(/class="item-b2cprice">([\s\S]{0,7000}?)<\/div>/)?.[1];
  if(!area)return;
  for(const a of area.matchAll(/<a\s+([^>]{1,2800})>([\s\S]{1,480}?)<\/a>/g)){
    const url=a[1].match(/(?:^|\s)href="([^"]+)"/)?.[1]?.replace(/&amp;/g,'&');
    const sku=url?.match(/^https:\/\/item\.jd\.com\/([1-9]\d{5,14})\.html(?:\?|$)/)?.[1]||
      url?.match(/^https:\/\/union-click\.jd\.com\/jdc\?e=jd_([1-9]\d{5,14})&/)?.[1];
    if(!sku)continue;
    const match=clean(a[2]).match(/^(?:&yen;|￥|¥)\s*(\d{1,6}(?:\.\d{1,2})?)$/);
    const listed=price(match?.[1]);
    if(!listed||listed<basePrice*.5||listed>basePrice*2)continue;
    return {sku,price:listed};
  }
}
export function parseSheet(text,row){
  const id=row.id.slice(1);
  if(!/^z\d{4,9}$/.test(row.id)||!row.param||!text.includes('/'+row.catalog+'/index'+id+'.shtml'))return;
  const title=zolName(text.match(/<h1[^>]*>([^<]{1,200})</)?.[1]).replace(/参数(?:规格)?$/,'');
  const canon=s=>tidy(s).replace(/\s/g,'');
  if(canon(title)!==canon(row.name))return;
  const params=facts(text);
  if(!Object.keys(params).length)return;
  return {attrs:attributes(row.kind,row.name,'',params),sheet:row.param};
}
