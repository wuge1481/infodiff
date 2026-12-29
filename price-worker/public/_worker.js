// Cloudflare Pages advanced-mode Worker. No credentials, visitor-specific
// state, bindings to account services, user-supplied URLs or writable API.
const home='https://diannaobaojia.com';
const catalog='https://detail.zol.com.cn';
const collections={cpu:'cpu',gpu:'vga',ram:'memory',mb:'motherboard',ssd:'',hdd:'hard_drives',
  psu:'power',case:'case',cooler:'cooling_product',monitor:'lcd',mouse:'mice',keyboard:'keyboard',
  headset:'microphone',laptop:'notebook',phone:'cell_phone',pad:'mouse_dian'};
const aliases={mouse:'Ergonomics_mouse',keyboard:'ergonomic_keyboard',laptop:'ultrabook'};
const retailOnly=new Set(['keyboard','mouse','pad']);
const mats=['1137212','1279464','364454','206899','206897','402806','1385352','1170538','1409059','135517'];
const day=t=>new Date(t+28800000).toISOString().slice(0,10);
const cents=p=>{
  const n=typeof p==='number'?p:Number(p?.replaceAll(',',''));
  return n>0&&n<=250000&&Math.abs(n*100-Math.round(n*100))<1e-6?Math.round(n*100):0;
};
const bad=(reason='invalid')=>Error(reason);
const reason=e=>/^(invalid|limit|day|http[0-9]{3}|read|network|syntax|cache|timeout|parser)$/.test(e?.message)?e.message:
  e?.name==='AbortError'||e?.name==='TimeoutError'?'timeout':e?.name==='SyntaxError'?'syntax':
  e?.name==='TypeError'?'network':'parser';
const windowMs=900000;
const supported=key=>typeof key==='string'&&Object.hasOwn(collections,key);
const allowedDay=(d,t)=>/^20\d\d-\d\d-\d\d$/.test(d)&&d<=day(t)&&d>=day(t-259200000)&&
  Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;

async function read(href,transport,signal){
  const res=await transport(href,{method:'GET',redirect:'manual',credentials:'omit',referrerPolicy:'no-referrer',
    signal,cf:{cacheTtl:0},
    headers:{Accept:'application/json,text/html','User-Agent':'Infodiff/1.0 (+https://github.com/wuge1481/infodiff)'}});
  if(!res.ok||res.redirected||!res.body)throw bad('http'+res.status);
  if(Number(res.headers.get('Content-Length'))>1200000)throw bad('limit');
  const reader=res.body.getReader(),decoder=new TextDecoder();let size=0,out='';
  // Retail pages can be in GBK. Parse only ASCII IDs, price markup and
  // amounts; never send the surrounding page text to a client.
  while(true){
    const {value,done}=await reader.read();
    if(done)break;
    size+=value.length;
    if(size>1200000){await reader.cancel();throw bad();}
    out+=decoder.decode(value,{stream:true});
  }
  return out+decoder.decode();
}
function validRow(id,p){
  if(typeof id!=='string'||!/^[a-z]{2,9}-[a-f0-9]{10}$/.test(id)||typeof p!=='number')return false;
  return cents(p)>0;
}
export function channelQuotes(body,page,kind,t){
  const stamp=page.match(/"dateModified"\s*:\s*"(20\d\d-\d\d-\d\d)"/)?.[1]||
    page.match(/<time datetime="(20\d\d-\d\d-\d\d)">/)?.[1];
  if(!allowedDay(stamp,t)||!supported(kind))throw bad('day');
  const category=kind==='headset'?'audio':kind;
  const tuples=[],data=JSON.parse(body);
  if(!Array.isArray(data)||data.length>15000)throw bad();
  for(const x of data){
    if(x?.c!==category||!validRow(x.i,x.p)||!x.i.startsWith(category+'-'))continue;
    tuples.push([x.i,cents(x.p)]);
    if(tuples.length>1500)throw bad();
  }
  return {day:stamp,tuples};
}
const priceRE=/class="price price-normal"\s*>\s*(?:<span>\s*)?<b class="price-sign">[^<]{1,8}<\/b><b class="price-type">([\d,.]{1,12})</;
function jdAmount(card,ref){
  const box=card.match(/class="item-b2cprice">([\s\S]{0,7000}?)<\/div>/)?.[1];
  if(!box)return [];
  for(const row of box.matchAll(/<a\s+([^>]{1,2800})>([\s\S]{1,480}?)<\/a>/g)){
    const url=row[1].match(/(?:^|\s)href="([^"]+)"/)?.[1]?.replaceAll('&amp;','&');
    const sku=url?.match(/^https:\/\/item\.jd\.com\/([1-9]\d{5,14})\.html(?:\?|$)/)?.[1]||
      url?.match(/^https:\/\/union-click\.jd\.com\/jdc\?e=jd_([1-9]\d{5,14})&/)?.[1];
    if(!sku)continue;
    const amount=cents(row[2].replace(/<[^>]*>/g,'').trim().match(/^(?:&yen;|[￥¥]|\ufffd{1,3})\s*(\d{1,6}(?:\.\d{1,2})?)$/)?.[1]);
    if(amount&&amount>=ref*.5&&amount<=ref*2)return [sku,amount];
  }
  return [];
}
export function retailQuotes(text,kind,t){
  const name=collections[kind],tuples=[],seen=new Set();
  if(!supported(kind)||!name)throw bad();
  const hits=[...text.matchAll(/href="\/(\w+)\/index(\d{4,9})\.shtml" class="pic"/g)];
  if(hits.length>250)throw bad();
  for(const [i,item] of hits.entries()){
    if(item[1]!==name&&item[1]!==aliases[kind]||seen.has(item[2]))continue;
    const block=text.slice(item.index,Math.min(item.index+8500,hits[i+1]?.index??text.length));
    const ref=cents(block.slice(0,3200).split('class="item-b2cprice"')[0].match(priceRE)?.[1]);
    if(!ref)continue;
    seen.add(item[2]);tuples.push(['z'+item[2],ref,...jdAmount(block,ref)]);
  }
  return {day:day(t),tuples};
}
async function shop(kind,t,transport,signal){
  if(kind!=='pad')return retailQuotes(await read(catalog+'/'+collections[kind]+'/',transport,signal),kind,t);
  const tuples=[],pending=[...mats];
  async function collect(){
    while(pending.length&&!signal.aborted){
      const id=pending.shift();
      try{
        const text=await read(catalog+'/mouse_dian/index'+id+'.shtml',transport,signal);
        if(!text.includes('/index'+id+'.shtml'))continue;
        const amount=cents(text.match(priceRE)?.[1]||text.match(/<\/strong><b class="price-sign">[^<]{1,8}<\/b><b class="price-type">([\d,.]{1,12})</)?.[1]);
        if(amount)tuples.push(['z'+id,amount]);
      }catch{ /* omit this item */ }
    }
  }
  await Promise.all([collect(),collect()]);
  return {day:day(t),tuples};
}
async function collect(kind,t,transport){
  // Bound the whole category, not a fresh timeout per item. This leaves
  // time for the browser to receive partial results on a slow connection.
  const signal=AbortSignal.timeout(9000);
  const source=retailOnly.has(kind)?null:Promise.all([read(home+'/data.json',transport,signal),read(home+'/',transport,signal)])
    .then(([data,page])=>channelQuotes(data,page,kind,t));
  const other=collections[kind]?shop(kind,t,transport,signal):null;
  const [daily,listed]=await Promise.allSettled([source,other]);
  const result={v:1,kind,at:t};
  for(const [key,r] of [['channel',daily],['zol',listed]]){
    if(r.status==='fulfilled'&&r.value?.tuples?.length)result[key]=r.value;
  }
  if(!result.channel&&!result.zol){
    const summary=r=>r.status==='rejected'?reason(r.reason):r.value?'empty':'skip';
    return {failure:[summary(daily),summary(listed)].join('-')};
  }
  return result;
}
// A deployment may only query a fixed, finite set of categories. Cache
// successes for 15 minutes and failures for 60 seconds at each edge.
export async function handle(request,env,ctx,{transport=fetch,cache=globalThis.caches?.default,now=Date.now()}={}){
  const url=new URL(request.url);
  const headers={'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff',
    'Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'",'Vary':'Origin'};
  const reject=status=>new Response(null,{status,headers});
  const kind=url.pathname.match(/^\/v1\/prices\/([a-z]{2,10})$/)?.[1];
  if(url.protocol!=='https:'||url.origin!==env.PUBLIC_ORIGIN||url.search||!supported(kind)||
    !env.SITE_ORIGIN||request.headers.get('Origin')!==env.SITE_ORIGIN||
    ['Authorization','Cookie','Range'].some(key=>request.headers.has(key))||request.body)return reject(403);
  headers['Access-Control-Allow-Origin']=env.SITE_ORIGIN;
  if(request.method!=='GET')return reject(405);
  try{
    const key=new Request(env.PUBLIC_ORIGIN+'/cache/4/'+kind);
    const hit=await cache?.match(key).catch(()=>null);
    if(hit){
      if(hit.status===204)return reject(503);
      const data=await hit.json();
      if(data?.v===1&&data.kind===kind&&now>=data.at&&now-data.at<windowMs)
        return Response.json(data,{headers:{...headers,'X-Price-Cache':'hit'}});
    }
    const result=await collect(kind,now,transport);
    const data=!result.failure?result:null;
    if(!data)headers['X-Price-Status']=result.failure;
    const store=data?Response.json(data,{headers:{'Cache-Control':'public, max-age=900'}}):
      new Response(null,{status:204,headers:{'Cache-Control':'public, max-age=60'}});
    if(cache&&ctx?.waitUntil)ctx.waitUntil(cache.put(key,store).catch(()=>{}));
    return data?Response.json(data,{headers:{...headers,'X-Price-Cache':'miss'}}):reject(503);
  }catch(e){headers['X-Price-Status']='service-'+reason(e);return reject(503);}
}
export default {fetch:(request,env,ctx)=>handle(request,env,ctx)};
