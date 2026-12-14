// 仅管理本看板目录下的静态资源，避免影响同一域名下的其他项目。
const CACHE = 'infodiff-reader-v11';
const scope = self.registration.scope;
const shell = ['./', './index.html', './styles.css?v=11', './app.js?v=11',
  './manifest.webmanifest?v=11', './icons/icon-192.png?v=11', './icons/icon-512.png?v=11',
  './studio.css?v=11', './appearance.js?v=11', './artwork.js?v=11', './cosmos.js?v=11',
  './atlas.css?v=11', './atlas.js?v=11', './catalog.js?v=11', './ui.js', './brief.js?v=11', './data.js?v=11', './discover.js?v=11', './feeds.js?v=11', './assistant.js', './landscape.js', './steam.js?v=11'];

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
