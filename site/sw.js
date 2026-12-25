// 仅管理本看板目录下的静态资源，避免影响同一域名下的其他项目。
const CACHE = 'infodiff-reader-v24';
const scope = self.registration.scope;
const shell = ['./reader.css?v=24','./reader.js?v=24','./reader-store.js?v=24','./signals.js?v=24','./land.svg?v=24','./community.js?v=24',
  './model-lab.css?v=24','./model-lab.js?v=24','./model-metrics.js?v=24','./model-cards.js?v=24','./scenes.js?v=24',
  './', './index.html', './styles.css?v=24', './app.js?v=24', './learn.js?v=24', './learn.css?v=24',
  './manifest.webmanifest?v=24', './icons/icon-192.png?v=24', './icons/icon-512.png?v=24',
  './studio.css?v=24', './daylight.js?v=24', './appearance.js?v=24', './artwork.js?v=24', './cosmos.js?v=24',
  './atlas.css?v=24', './atlas.js?v=24', './catalog.js?v=24', './ui.js?v=24', './brief.js?v=24', './data.js?v=24', './discover.js?v=24', './feeds.js?v=24', './assistant.js?v=24', './vault.js?v=24', './landscape.js?v=24', './steam.js?v=24', './perks.js?v=24', './anime.js?v=24'];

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
