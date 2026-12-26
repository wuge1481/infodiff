// 仅管理本看板目录下的静态资源，避免影响同一域名下的其他项目。
const CACHE = 'infodiff-reader-v32';
const scope = self.registration.scope;
const shell = ['./history-panel.css?v=32','./history-panel.js?v=32','./history-archive.js?v=32',
  './track-record.js?v=32','./trend-data.js?v=32','./trend-chart.js?v=32','./model-trends.js?v=32','./model-trends.css?v=32',
  './index-board.css?v=32','./index-board.js?v=32','./consensus.js?v=32','./paper-library.js?v=32',
  './reader.css?v=32','./reader.js?v=32','./reader-store.js?v=32','./signals.js?v=32','./land.svg?v=32','./community.js?v=32',
  './model-lab.css?v=32','./model-lab.js?v=32','./model-metrics.js?v=32','./model-cards.js?v=32','./scenes.js?v=32',
  './', './index.html', './styles.css?v=32', './app.js?v=32', './learn.js?v=32', './learn.css?v=32',
  './anime.css?v=32', './perks.css?v=32', './directory.css?v=32', './directory.js?v=32',
  './manifest.webmanifest?v=32', './icons/icon-192.png?v=32', './icons/icon-512.png?v=32',
  './studio.css?v=32', './daylight.js?v=32', './appearance.js?v=32', './artwork.js?v=32', './cosmos.js?v=32',
  './atlas.css?v=32', './atlas.js?v=32', './catalog.js?v=32', './ui.js?v=32', './brief.js?v=32', './data.js?v=32', './discover.js?v=32', './feeds.js?v=32', './nature.js?v=32', './assistant.js?v=32', './vault.js?v=32', './landscape.js?v=32', './steam.js?v=32', './perks.js?v=32', './anime.js?v=32'];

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
