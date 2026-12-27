// 同一路径的并发请求共享一个 Promise。手动刷新开始后，旧响应不再写入新一轮缓存。
const checks = {
  'pay-reports': d=>d.version===1&&Array.isArray(d.sources)&&Array.isArray(d.tables),
  steam: d=>[d.specials,d.newReleases,d.comingSoon,d.brief?.items,d.myGames?.games].some(Array.isArray),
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
function setRevision(value,strict=false) {
  freshOnly=strict;
  if(strict)readOffline=false;
  revision=/^[0-9a-f]{24}$/.test(value)?value:'';
}
async function readJson(path) {
  if(revision&&/^\.\/(data|history)\//.test(path))path+='?rev='+revision;
  const res=await fetch(path,{cache:'no-store',signal:AbortSignal.timeout(15000)});
  if (!res.ok) throw new Error(String(res.status));
  if(res.headers.get('X-Infodiff-Offline')) {
    readOffline=true;
    if(freshOnly)throw Error('暂时只能读取上次数据');
  }
  return res.json();
}

export { createLoader, readJson, setRevision, usedOffline };
