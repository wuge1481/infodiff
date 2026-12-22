// 仅管理本看板目录下的静态资源，避免影响同一域名下的其他项目。
const CACHE = 'infodiff-reader-v18';
const scope = self.registration.scope;
const shell = ['./reader.css?v=18','./reader.js?v=18','./reader-store.js?v=18','./signals.js?v=18','./land.svg?v=18','./community.js?v=18',
  './model-lab.css?v=18','./model-lab.js?v=18','./model-metrics.js?v=18','./model-cards.js?v=18','./scenes.js?v=18',
  './', './index.html', './styles.css?v=18', './app.js?v=18', './learn.js?v=18', './learn.css?v=18',
  './manifest.webmanifest?v=18', './icons/icon-192.png?v=18', './icons/icon-512.png?v=18',
  './studio.css?v=18', './daylight.js?v=18', './appearance.js?v=18', './artwork.js?v=18', './cosmos.js?v=18',
  './atlas.css?v=18', './atlas.js?v=18', './catalog.js?v=18', './ui.js?v=18', './brief.js?v=18', './data.js?v=18', './discover.js?v=18', './feeds.js?v=18', './assistant.js?v=18', './vault.js?v=18', './landscape.js?v=18', './steam.js?v=18'];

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
  const isData=/^(?:data|history)\/.*\.json$/.test(relative);
  if (!isData && !shell.includes('./'+relative) && request.mode!=='navigate') return;
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    if (!isData) {
      const hit=await cache.match(request);
      if (hit) return hit;
    }
    try {
      const response=await fetch(request);
      if (isData && response.ok && response.headers.get('content-type')?.includes('json')) {
        const copy=response.clone();
        await cache.put(request,copy).catch(()=>{});
      }
      return response;
    } catch {
      return await cache.match(request) || (request.mode==='navigate' && await cache.match('./index.html')) || Response.error();
    }
  })());
});
