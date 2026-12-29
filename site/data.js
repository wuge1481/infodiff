import {rescueFile} from './rescue-store.js?v=51';
// 同一路径的并发请求共享一个 Promise。手动刷新开始后，旧响应不再写入新一轮缓存。
const checks = {
  hardware: d=>d.version===1&&Array.isArray(d.items)&&d.feeds&&d.marks&&typeof d.updatedAt==='string',
  'pay-reports': d=>d.version===1&&Array.isArray(d.sources)&&Array.isArray(d.tables),
  steam: d=>[d.specials,d.newReleases,d.comingSoon,d.brief?.items,d.sourceBrief?.items].some(Array.isArray),
  journal: d=>Array.isArray(d.status)&&Array.isArray(d.past)&&Array.isArray(d.calendar),
  papers: d=>Array.isArray(d.items)&&typeof d.updatedAt==='string'&&Array.isArray(d.status)&&
    d.status.every(s=>typeof s?.name==='string'&&Number.isInteger(s.count)&&typeof s.stale==='boolean'),
  news: d=>Array.isArray(d.categories)&&d.categories.every(c=>Array.isArray(c.subs)&&c.subs.every(s=>Array.isArray(s.items))),
  hot: d=>Array.isArray(d.platforms)&&d.platforms.every(p=>Array.isArray(p.items)),
  weather: d=>Array.isArray(d.cities),
  threads: d=>Array.isArray(d.threads),
  history: d=>Array.isArray(d.dates),
  'ai-history': d=>Array.isArray(d.months)&&d.schema===1,
  airank: d=>typeof d==='object',
  learn: d=>Array.isArray(d.concepts)&&Array.isArray(d.paths)&&Array.isArray(d.resources)&&Array.isArray(d.quiz),
  perks: d=>Array.isArray(d.domestic)&&Array.isArray(d.global),
  anime: d=>Array.isArray(d.quarters)&&d.week&&Array.isArray(d.week.days),
  meta: d=>typeof d.updatedAt==='string'
};
const paths = {history:'./history/index.json', plugins:'./data/dshplugins.json'};
function createLoader(readJson) {
  let cache=new Map();
  function load(key) {
    if (cache.has(key)) return cache.get(key);
    const view=key.split('/')[0];
    const path=key.includes('/') ? `./history/${key.split('/')[1]}/${view}.json` : paths[key] || `./data/${key}.json`;
    const current=cache;
    const request=readJson(path).then(data=>{
      const valid = /^ai-history-\d{4}-\d\d$/.test(view)?d=>Array.isArray(d.snapshots):checks[view] || (d=>Array.isArray(d.items));
      if (!data || !valid(data)) throw new Error('数据格式不完整');
      return data;
    }).catch(error=>{ current.delete(key); throw error; });
    current.set(key,request);
    return request;
  }
  return {load,reset(){ cache=new Map(); }};
}
let revision='',freshOnly=false,readOffline=false;
const usedOffline=()=>readOffline;
const copies=new WeakSet();
export const offlineCopy=data=>copies.has(data);
function setRevision(value,strict=false) {
  freshOnly=strict;
  if(strict)readOffline=false;
  revision=/^[0-9a-f]{24}$/.test(value)?value:'';
}
// A browser in offline mode can reject a page fetch before a service worker
// receives it. Use only this edition's public JSON cache, never an arbitrary
// URL, version probe, private file, external subscription or stale application.
const edition=new URL(import.meta.url).searchParams.get('v');
const directory=new URL('./',import.meta.url);
const offlineKey=/^\d{1,8}$/.test(edition)?'infodiff-reader-v'+edition:'';
function publicPath(path){
  return offlineKey&&/^\.\/(?:data|history)\/(?:\d{4}-\d\d-\d\d\/)?[\w-]+\.json$/.test(path)
    ?new URL(path,directory).href:'';
}
function usable(res,url){
  if(!res?.ok||res.redirected||!res.headers.get('content-type')?.includes('json'))return false;
  if(!res.url)return true;
  const target=new URL(res.url);
  target.search='';
  return target.href===url;
}
async function previousFile(url){
  if(!url)return null;
  try{
    const response=await globalThis.caches.match(url,{cacheName:offlineKey});
    if(usable(response,url))return response;
    return await rescueFile(url)||null;
  }catch{return null}
}

// Requests on a first visit may finish before the worker claims the page.
// Keep the parsed public JSON without downloading it again. Fill gaps
// only, so a slow installation cannot replace a newer or migrated snapshot.
async function keepFirstView(worker,url,record){
  let stop;
  try{
    const snapshot=JSON.stringify(record);
    const reg=await Promise.race([worker.ready,new Promise(r=>{stop=setTimeout(r,30000)})]);
    if(reg?.scope!==directory.href||reg.active?.scriptURL!==new URL('sw.js',directory).href)return;
    const storage=globalThis.caches;
    if(!await storage.has(offlineKey))return;
    const cache=await storage.open(offlineKey);
    if(await cache.match(url))return;
    await cache.put(url,new Response(snapshot,{headers:{'Content-Type':'application/json'}}));
  }catch{/* Offline storage is optional. Keep this visit usable. */}
  finally{clearTimeout(stop)}
}
async function readJson(path) {
  const url=publicPath(path),strict=freshOnly;
  let initial;
  if(url)try{
    const worker=globalThis.navigator?.serviceWorker;
    if(worker&&!worker.controller)initial=worker;
  }catch{/* Browser privacy settings may block storage. */}
  if(revision&&/^\.\/(data|history)\//.test(path))path+='?rev='+revision;
  let res,local=false;
  try{
    res=await fetch(path,{cache:'no-store',signal:AbortSignal.timeout(15000)});
  }catch(error){
    res=await previousFile(url);
    if(!res)throw error;
    local=true;
  }
  if(!local&&url&&(!res.ok||res.redirected||res.headers?.get?.('content-type')?.includes('html'))){
    const saved=await rescueFile(url);
    if(saved){res=saved;local=true}
  }
  if (!res.ok) throw new Error(String(res.status));
  const cached=local||res.headers.get('X-Infodiff-Offline');
  if(cached) {
    readOffline=true;
    if(strict||freshOnly)throw Error('暂时只能读取上次数据');
  }
  let data;
  try{data=await res.json()}
  catch(error){
    if(cached||strict||freshOnly||!url)throw error;
    const saved=await rescueFile(url);
    if(!saved)throw error;
    data=await saved.json();local=true;readOffline=true;
  }
  if(data&&typeof data==='object'){
    if(path.split('?')[0]==='./data/steam.json'&&data.myGames!=null)data={...data,myGames:null};
    if(cached||local)copies.add(data);
    else if(initial&&usable(res,url))void keepFirstView(initial,url,data);
  }
  return data;
}

export { createLoader, readJson, setRevision, usedOffline };
