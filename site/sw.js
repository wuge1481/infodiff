// 仅管理本看板目录下的静态资源，避免影响同一域名下的其他项目。
const CACHE = 'infodiff-reader-v33';
const scope = self.registration.scope;
const shell = ['./history-panel.css?v=33','./history-panel.js?v=33','./history-archive.js?v=33',
  './track-record.js?v=33','./trend-data.js?v=33','./trend-chart.js?v=33','./model-trends.js?v=33','./model-trends.css?v=33',
  './index-board.css?v=33','./index-board.js?v=33','./consensus.js?v=33','./paper-library.js?v=33',
  './reader.css?v=33','./reader.js?v=33','./reader-store.js?v=33','./signals.js?v=33','./land.svg?v=33','./community.js?v=33',
  './model-lab.css?v=33','./model-lab.js?v=33','./model-metrics.js?v=33','./model-cards.js?v=33','./scenes.js?v=33',
  './', './index.html', './styles.css?v=33', './app.js?v=33', './learn.js?v=33', './learn.css?v=33',
  './anime.css?v=33', './perks.css?v=33', './directory.css?v=33', './directory.js?v=33',
  './manifest.webmanifest?v=33', './icons/icon-192.png?v=33', './icons/icon-512.png?v=33',
  './studio.css?v=33', './daylight.js?v=33', './appearance.js?v=33', './artwork.js?v=33', './cosmos.js?v=33',
  './atlas.css?v=33', './atlas.js?v=33', './catalog.js?v=33', './ui.js?v=33', './brief.js?v=33', './data.js?v=33', './discover.js?v=33', './feeds.js?v=33', './nature.js?v=33', './assistant.js?v=33', './vault.js?v=33', './landscape.js?v=33', './steam.js?v=33', './perks.js?v=33', './anime.js?v=33'];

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
self.addEventListener('activate', event=>{
  event.waitUntil((async()=>{
    for (const key of await caches.keys()) {
      if (key!==CACHE && /^infodiff-(?:reader-)?v\d+$/.test(key)) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event=>{
  const {request}=event;
  if (request.method!=='GET'||!request.url.startsWith(scope)) return;
  const relative=request.url.slice(scope.length);
  const isSeries=/^series\/(?:catalog\.json|[a-z0-9-]+-[a-f0-9]{12}\.json\.gz)$/.test(relative);
  const isData=isSeries||/^(?:data|history)\/.*\.json$/.test(relative);
  if (!isData && !shell.includes('./'+relative) && request.mode!=='navigate') return;
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    if (!isData || (isSeries&&relative.endsWith('.gz')&&request.cache!=='reload')) {
      const hit=await cache.match(request);
      if (hit) return hit;
    }
    try {
      const response=await fetch(request);
      if (isData && response.ok && (response.headers.get('content-type')?.includes('json') || isSeries&&relative.endsWith('.gz')&&!response.headers.get('content-type')?.includes('html'))) {
        const copy=response.clone();
        await cache.put(request,copy).catch(()=>{});
      }
      return response;
    } catch {
      return await cache.match(request) || (request.mode==='navigate' && await cache.match('./index.html')) || Response.error();
    }
  })());
});
