// 仅管理本看板目录下的静态资源，避免影响同一域名下的其他项目。
const CACHE = 'infodiff-reader-v21';
const scope = self.registration.scope;
const shell = ['./reader.css?v=21','./reader.js?v=21','./reader-store.js?v=21','./signals.js?v=21','./land.svg?v=21','./community.js?v=21',
  './model-lab.css?v=21','./model-lab.js?v=21','./model-metrics.js?v=21','./model-cards.js?v=21','./scenes.js?v=21',
  './', './index.html', './styles.css?v=21', './app.js?v=21', './learn.js?v=21', './learn.css?v=21',
  './manifest.webmanifest?v=21', './icons/icon-192.png?v=21', './icons/icon-512.png?v=21',
  './studio.css?v=21', './daylight.js?v=21', './appearance.js?v=21', './artwork.js?v=21', './cosmos.js?v=21',
  './atlas.css?v=21', './atlas.js?v=21', './catalog.js?v=21', './ui.js?v=21', './brief.js?v=21', './data.js?v=21', './discover.js?v=21', './feeds.js?v=21', './assistant.js?v=21', './vault.js?v=21', './landscape.js?v=21', './steam.js?v=21'];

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
