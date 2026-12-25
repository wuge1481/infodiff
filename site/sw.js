// 仅管理本看板目录下的静态资源，避免影响同一域名下的其他项目。
const CACHE = 'infodiff-reader-v23';
const scope = self.registration.scope;
const shell = ['./reader.css?v=23','./reader.js?v=23','./reader-store.js?v=23','./signals.js?v=23','./land.svg?v=23','./community.js?v=23',
  './model-lab.css?v=23','./model-lab.js?v=23','./model-metrics.js?v=23','./model-cards.js?v=23','./scenes.js?v=23',
  './', './index.html', './styles.css?v=23', './app.js?v=23', './learn.js?v=23', './learn.css?v=23',
  './manifest.webmanifest?v=23', './icons/icon-192.png?v=23', './icons/icon-512.png?v=23',
  './studio.css?v=23', './daylight.js?v=23', './appearance.js?v=23', './artwork.js?v=23', './cosmos.js?v=23',
  './atlas.css?v=23', './atlas.js?v=23', './catalog.js?v=23', './ui.js?v=23', './brief.js?v=23', './data.js?v=23', './discover.js?v=23', './feeds.js?v=23', './assistant.js?v=23', './vault.js?v=23', './landscape.js?v=23', './steam.js?v=23', './perks.js?v=23'];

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
