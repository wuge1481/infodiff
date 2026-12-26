// 仅管理本看板目录下的静态资源，避免影响同一域名下的其他项目。
const CACHE = 'infodiff-reader-v26';
const scope = self.registration.scope;
const shell = ['./reader.css?v=26','./reader.js?v=26','./reader-store.js?v=26','./signals.js?v=26','./land.svg?v=26','./community.js?v=26',
  './model-lab.css?v=26','./model-lab.js?v=26','./model-metrics.js?v=26','./model-cards.js?v=26','./scenes.js?v=26',
  './', './index.html', './styles.css?v=26', './app.js?v=26', './learn.js?v=26', './learn.css?v=26',
  './anime.css?v=26', './perks.css?v=26', './directory.css?v=26', './directory.js?v=26',
  './manifest.webmanifest?v=26', './icons/icon-192.png?v=26', './icons/icon-512.png?v=26',
  './studio.css?v=26', './daylight.js?v=26', './appearance.js?v=26', './artwork.js?v=26', './cosmos.js?v=26',
  './atlas.css?v=26', './atlas.js?v=26', './catalog.js?v=26', './ui.js?v=26', './brief.js?v=26', './data.js?v=26', './discover.js?v=26', './feeds.js?v=26', './assistant.js?v=26', './vault.js?v=26', './landscape.js?v=26', './steam.js?v=26', './perks.js?v=26', './anime.js?v=26'];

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
