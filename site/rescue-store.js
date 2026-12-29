// The emergency cache is deliberately separate from each release's rolling
// cache. Only a complete verified set can change the single active pointer.
export const indexPath='data/offline.json';
export const pointerStore='infodiff-rescue-v1';
export const maxBytes=160*1024*1024;
const root=new URL('./',import.meta.url);
const filePattern=/^(?:data\/(?:meta|hardware|airank|ai-history(?:-\d{4}-\d\d)?|anime|daily|digest|dshplugins|github|hot|journal|learn|monthly|news|papers|pay-reports|perks|series-updates|series-[a-z0-9-]+-\d{4}|steam|threads|weather|weekly)\.json|history\/(?:index|\d{4}-\d\d-\d\d\/(?:daily|digest|hot|meta|news|weather))\.json|series\/(?:catalog\.json|[a-z0-9-]+-[a-f0-9]{12}\.json\.gz))$/;
export const rescuePath=path=>typeof path==='string'&&path.length<=150&&filePattern.test(path);
const required=['data/meta.json','data/news.json','data/hot.json','data/digest.json','data/airank.json',
  'data/pay-reports.json','data/learn.json','data/anime.json','history/index.json','series/catalog.json'];
const invalid=()=>Error('公开数据清单不完整，请等本轮发布完成后重试。');
const address=(path,base=root)=>new URL(path,base).href;
export function validateMap(index){
  if(index?.version!==1||!Number.isSafeInteger(index.shell)||index.shell<=0||
    typeof index.updatedAt!=='string'||!Number.isFinite(Date.parse(index.updatedAt))||
    typeof index.release!=='string'||!/^[a-f0-9]{24}$/.test(index.release)||
    !Array.isArray(index.files)||!index.files.length||index.files.length>2500)throw invalid();
  const paths=new Set();
  let bytes=0;
  for(const row of index.files){
    if(!rescuePath(row?.path)||paths.has(row.path)||!Number.isSafeInteger(row.bytes)||row.bytes<=0||
      row.bytes>16*1024*1024||typeof row.sha256!=='string'||!/^[0-9a-f]{64}$/.test(row.sha256))throw invalid();
    bytes+=row.bytes;
    if(bytes>maxBytes)throw invalid();
    paths.add(row.path);
  }
  if(required.some(path=>!paths.has(path)))throw invalid();
  return {bytes,total:paths.size};
}
export function checkPointer(info){
  if(!/^infodiff-rescue-set-[a-f0-9]{32}$/.test(info?.cache||'')||
    !Number.isSafeInteger(info.at)||info.at<=0)throw invalid();
  return {...info,...validateMap(info.index)};
}
export async function currentPack(storage=globalThis.caches,base=root){
  const r=await storage.match(address(indexPath,base),{cacheName:pointerStore});
  return r?checkPointer(await r.json()):null;
}
export async function rescueFile(value,storage=globalThis.caches,base=root){
  try{
    const url=new URL(value,base);
    if(!url.href.startsWith(base.href)||!rescuePath(url.href.slice(base.href.length)))return;
    const pack=await currentPack(storage,base);
    if(pack)return await storage.match(url.href,{cacheName:pack.cache});
  }catch{/* optional, fall back to ordinary offline behavior */}
}
export async function loadMap({send=fetch,base=root,signal}={}){
  const r=await send(address(indexPath,base)+'?pack=1',{cache:'no-store',redirect:'error',credentials:'omit',signal});
  if(!r.ok||r.redirected||!r.headers.get('Content-Type')?.includes('json'))throw invalid();
  const index=await r.json();
  validateMap(index);
  return index;
}
const sum=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),
  n=>n.toString(16).padStart(2,'0')).join('');
async function verify(file,res){
  if(!res?.ok||res.redirected||res.type==='opaque'||res.headers.get('X-Infodiff-Offline'))return;
  const bytes=await res.arrayBuffer();
  if(bytes.byteLength!==file.bytes||await sum(bytes)!==file.sha256)return;
  return bytes;
}
const name=()=>'infodiff-rescue-set-'+Array.from(crypto.getRandomValues(new Uint8Array(16)),
  b=>b.toString(16).padStart(2,'0')).join('');
async function pool(files,each,signal,progress){
  let queue=0,done=0,problem;
  async function next(){
    while(!problem&&queue<files.length){
      const index=queue++;
      try{
        if(signal?.aborted)throw new DOMException('已取消','AbortError');
        await each(files[index]);
        progress?.(++done,files.length);
      }catch(e){problem??=e}
    }
  }
  await Promise.all(Array.from({length:4},next));
  if(problem)throw problem;
  if(signal?.aborted)throw new DOMException('已取消','AbortError');
}
export async function verifyPack({storage=globalThis.caches,base=root,signal,progress}={}){
  const info=await currentPack(storage,base);
  if(!info)throw Error('尚未保存离线包。');
  await pool(info.index.files,async file=>{
    const res=await storage.match(address(file.path,base),{cacheName:info.cache});
    if(!await verify(file,res))throw Error('本机离线包缺少文件或内容有变，请联网重新保存。');
  },signal,progress);
  return info;
}
const building=base=>address(indexPath,base)+'?building=1';
// Only the page holding the named cross-tab lock may reclaim an interrupted
// download. A crash after promotion must never discard the active copy.
export async function reclaimStage(storage=globalThis.caches,base=root){
  const key=building(base);
  const pending=await storage.match(key,{cacheName:pointerStore});
  if(!pending)return;
  const id=await pending.text();
  const active=await currentPack(storage,base);
  if(/^infodiff-rescue-set-[a-f0-9]{32}$/.test(id)&&id!==active?.cache)
    await storage.delete(id);
  await (await storage.open(pointerStore)).delete(key);
}
export async function savePack(index,{storage=globalThis.caches,base=root,send=fetch,signal,progress,edition,exclusive=false}={}){
  validateMap(index);
  if(index.shell!==edition)throw Error('网页和数据版本尚未对齐，请等网页升级完成后重试。');
  const old=await currentPack(storage,base).catch(()=>null);
  const cache=name(),stage=await storage.open(cache);
  let fetched=0,activated=false;
  const pointers=await storage.open(pointerStore);
  try{
    if(exclusive)await pointers.put(building(base),new Response(cache));
    await pool(index.files,async file=>{
      const url=address(file.path,base);
      let bytes;
      for(const cacheName of [old?.cache,'infodiff-reader-v'+edition]){
        if(!cacheName)continue;
        bytes=await verify(file,await storage.match(url,{cacheName}));
        if(bytes)break;
      }
      if(!bytes){
        const res=await send(url+'?pack='+file.sha256.slice(0,24),{cache:'no-store',redirect:'error',
          credentials:'omit',signal});
        bytes=await verify(file,res);
        if(!bytes)throw Error('部分公开数据尚未同步或校验失败，请稍后再试。');
        fetched+=bytes.byteLength;
      }
      const type=file.path.endsWith('.gz')?'application/gzip':'application/json; charset=utf-8';
      await stage.put(url,new Response(bytes,{headers:{'Content-Type':type}}));
      if(!await stage.match(url))throw Error('浏览器没有保留全部文件，请检查存储空间。');
    },signal,progress);
    const info=checkPointer({index,cache,at:Date.now()});
    if(signal?.aborted)throw new DOMException('取消','AbortError');
    await pointers.put(address(indexPath,base),new Response(JSON.stringify(info),{headers:{'Content-Type':'application/json'}}));
    activated=true;
    if(old?.cache&&old.cache!==cache)await storage.delete(old.cache).catch(()=>{});
    return {...info,fetched};
  }finally{
    if(!activated)await storage.delete(cache).catch(()=>{});
    if(exclusive)await pointers.delete(building(base)).catch(()=>{});
  }
}
export async function removePack(storage=globalThis.caches,base=root){
  const info=await currentPack(storage,base);
  if(!info)return;
  const ptr=await storage.open(pointerStore);
  await ptr.delete(address(indexPath,base));
  await storage.delete(info.cache);
}
