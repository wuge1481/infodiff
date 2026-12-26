// 仅管理本看板目录下的静态资源，避免影响同一域名下的其他项目。
const CACHE = 'infodiff-reader-v34';
const scope = self.registration.scope;
const shell = ['./updates.js?v=34','./series-updates.js?v=34','./history-panel.css?v=34','./history-panel.js?v=34','./history-archive.js?v=34',
  './track-record.js?v=34','./trend-data.js?v=34','./trend-chart.js?v=34','./model-trends.js?v=34','./model-trends.css?v=34',
  './index-board.css?v=34','./index-board.js?v=34','./consensus.js?v=34','./paper-library.js?v=34',
  './reader.css?v=34','./reader.js?v=34','./reader-store.js?v=34','./signals.js?v=34','./land.svg?v=34','./community.js?v=34',
  './model-lab.css?v=34','./model-lab.js?v=34','./model-metrics.js?v=34','./model-cards.js?v=34','./scenes.js?v=34',
  './', './index.html', './styles.css?v=34', './app.js?v=34', './learn.js?v=34', './learn.css?v=34',
  './anime.css?v=34', './perks.css?v=34', './directory.css?v=34', './directory.js?v=34',
  './manifest.webmanifest?v=34', './icons/icon-192.png?v=34', './icons/icon-512.png?v=34',
  './studio.css?v=34', './daylight.js?v=34', './appearance.js?v=34', './artwork.js?v=34', './cosmos.js?v=34',
  './atlas.css?v=34', './atlas.js?v=34', './catalog.js?v=34', './ui.js?v=34', './brief.js?v=34', './data.js?v=34', './discover.js?v=34', './feeds.js?v=34', './nature.js?v=34', './assistant.js?v=34', './vault.js?v=34', './landscape.js?v=34', './steam.js?v=34', './perks.js?v=34', './anime.js?v=34'];

// CDN 可能分开缓存目录首页和 index.html。只预缓存与本版入口一致的页面，
// 否则旧版密钥处理逻辑可能在网络缓存过期后仍然离线生效。
async function installShell() {
  const request=path=>new Request(new URL(path,scope),{cache:'reload',redirect:'error'});
  const assets=shell.filter(path=>path!=='./' && path!=='./index.html');
  const entry=assets.find(path=>path.startsWith('./app.js?v='));
  for (const path of ['./index.html','./']) {
    const page=await fetch(request(path)).catch(()=>null);
    if (!page?.ok || !(await page.clone().text()).includes('src="'+entry+'"')) continue;
    const cache=await caches.open(CACHE);
    await cache.addAll(assets.map(request));
    await cache.put(request('./index.html'),page.clone());
    await cache.put(request('./'),page);
    return self.skipWaiting();
  }
  throw new Error('首页版本尚未同步，稍后重试');
}

self.addEventListener('install', event=>{
  event.waitUntil(installShell());
});
const pageNumber=html=>Number(html.match(/src="\.\/app\.js\?v=(\d+)"/)?.[1]);
const installed=Number(CACHE.match(/v(\d+)$/)[1]);
const volume=path=>/^series\/[a-z0-9-]+-[a-f0-9]{12}\.json\.gz$/.test(path);
const dataFile=path=>path==='series/catalog.json'||volume(path)||/^(?:data|history)\/(?:\d{4}-\d\d-\d\d\/)?[\w-]+\.json$/.test(path);

async function keepReadFiles(oldName) {
  const old=await caches.open(oldName),next=await caches.open(CACHE);
  for(const r of await old.keys()) {
    if(!r.url.startsWith(scope)||!dataFile(r.url.slice(scope.length))||await next.match(r))continue;
    const res=await old.match(r);
    if(res?.ok)await next.put(r,res);
  }
}
self.addEventListener('activate', event=>{
  event.waitUntil((async()=>{
    for (const key of await caches.keys()) {
      if (key===CACHE||!/^infodiff-(?:reader-)?v\d+$/.test(key))continue;
      // Migrate data, never old scripts or an old entry document.
      await keepReadFiles(key).catch(()=>{});
      await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

async function entry(cache,request) {
  try {
    const target=new URL('index.html',scope);
    const upgrade=new URL(request.url).searchParams.get('_edition');
    target.searchParams.set('page',/^\d{1,8}$/.test(upgrade)?upgrade:Math.floor(Date.now()/60000));
    const response=await fetch(target,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(4500)});
    if(response.ok&&pageNumber(await response.clone().text())>=installed)return response;
  } catch { /* fall through to the installed, version-matched document */ }
  return await cache.match(new URL('index.html',scope))||Response.error();
}
async function content(cache,request,path) {
  const canonical=new URL(path,scope);
  const binary=volume(path);
  if(binary&&request.cache!=='reload') {
    const hit=await cache.match(canonical);
    if(hit)return hit;
  }
  let response;
  try {
    response=await fetch(request);
    const type=response.headers.get('content-type')||'';
    if(response.ok&&(type.includes('json')||binary&&!type.includes('html'))) {
      await cache.put(canonical,response.clone()).catch(()=>{});
      return response;
    }
  } catch { /* offline */ }
  const hit=await cache.match(canonical);
  if(!hit)return response||Response.error();
  if(binary)return hit;
  const headers=new Headers(hit.headers);
  headers.delete('content-length');
  headers.delete('content-encoding');
  headers.set('X-Infodiff-Offline','1');
  return new Response(hit.body,{headers});
}
self.addEventListener('fetch',event=>{
  const {request}=event;
  if(request.method!=='GET'||!request.url.startsWith(scope))return;
  const relative=request.url.slice(scope.length).split('#',1)[0];
  const [path,query='']=relative.split('?');
  const home=request.mode==='navigate'&&(!path||path==='index.html');
  // Freshness probes always reach the network. Only bounded version keys update the offline copy.
  const data=dataFile(path)&&(!query||/^rev=[0-9a-f]{24}$/.test(query));
  if(!home&&!data&&!shell.includes('./'+relative))return;
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    if(home)return entry(cache,request);
    if(data)return content(cache,request,path);
    return await cache.match(request)||fetch(request);
  })());
});
