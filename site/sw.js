// 仅管理本看板目录下的静态资源，避免影响同一域名下的其他项目。
const CACHE = 'infodiff-reader-v12';
const scope = self.registration.scope;
const shell = ['./', './index.html', './styles.css?v=12', './app.js?v=12',
  './manifest.webmanifest?v=12', './icons/icon-192.png?v=12', './icons/icon-512.png?v=12',
  './studio.css?v=12', './daylight.js?v=12', './appearance.js?v=12', './artwork.js?v=12', './cosmos.js?v=12',
  './atlas.css?v=12', './atlas.js?v=12', './catalog.js?v=12', './ui.js', './brief.js?v=12', './data.js?v=12', './discover.js?v=12', './feeds.js?v=12', './assistant.js', './landscape.js?v=12', './steam.js?v=12'];

self.addEventListener('install', event=>{
  event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(shell.map(path=>new Request(new URL(path,scope),{cache:'reload'})))).then(()=>self.skipWaiting()));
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
