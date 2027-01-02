// 仅管理本看板目录下的静态资源，避免影响同一域名下的其他项目。
const CACHE = 'infodiff-reader-v54';
const scope = self.registration.scope;
const shell = ['./ai-classic.js?v=54','./ai-classic-snapshot.js?v=54','./ai-audit.js?v=54','./consensus-v3.js?v=54',
  './experience-board.js?v=54','./experience.css?v=54','./ai-value.js?v=54','./ai-value.css?v=54',
  './hubs.js?v=54','./hardware.js?v=54','./hardware-core.js?v=54','./hardware-build.js?v=54','./hardware-view.js?v=54','./hardware-parts.js?v=54','./hardware-live.js?v=54','./hardware.css?v=54',
  './games.html?v=54','./games.css?v=54','./games.js?v=54','./account-steam.js?v=54','./steam-box.js?v=54',
  './standalone.js?v=54','./rescue-store.js?v=54','./rescue-panel.js?v=54','./account.html?v=54','./account.css?v=54','./account-view.js?v=54','./account-api.js?v=54','./account-bridge.js?v=54','./account-config.js?v=54',
  './account-file.js?v=54','./account-crypto.js?v=54','./account-data.js?v=54','./account-device.js?v=54','./account-scope.js?v=54','./account-session.js?v=54',
  './account-pair.js?v=54','./account-pair-host.js?v=54','./pair.css?v=54','./pair.html?v=54',
  './account-screen.js?v=54','./screen.html?v=54','./pair-desktop.js?v=54','./pair-confirm.js?v=54',
  './pair-entry.js?v=54','./pair-phone.js?v=54','./pair-camera.js?v=54','./pair-ui.js?v=54',
  './vendor/qr-encode.js?v=54','./vendor/qr-read.js?v=54',
  './plan.html?v=54','./plan.css?v=54','./plan.js?v=54','./plan-guide.js?v=54','./plan-store.js?v=54',
  './study-today.js?v=54','./study-schedule.js?v=54','./study-log.js?v=54','./study-bank.js?v=54','./anime-scores.js?v=54','./hour-data.js?v=54','./work-hours.js?v=54','./work-hours.css?v=54',
  './pay-atlas.js?v=54','./pay-atlas.css?v=54','./pay-catalog.js?v=54','./pay-reference.js?v=54','./pay-regions.js?v=54','./pay-regions.css?v=54','./comparable.js?v=54','./compare-board.js?v=54',
  './pay-history.js?v=54','./pay-series.js?v=54','./work-history.js?v=54','./consensus-v2.js?v=54',
  './career-guide.js?v=54','./career-paths.js?v=54','./career-references.js?v=54',
  './work-core.js?v=54','./work-data.js?v=54','./income-data.js?v=54','./work-paths.js?v=54','./work-board.js?v=54','./work.css?v=54',
  './updates.js?v=54','./series-updates.js?v=54','./history-panel.css?v=54','./history-panel.js?v=54','./history-archive.js?v=54',
  './track-record.js?v=54','./trend-data.js?v=54','./trend-chart.js?v=54','./model-trends.js?v=54','./model-trends.css?v=54',
  './index-board.css?v=54','./index-board.js?v=54','./consensus.js?v=54','./paper-library.js?v=54',
  './benchlm.html?v=54','./benchlm.js?v=54','./benchlm.css?v=54',
  './reader.css?v=54','./reader.js?v=54','./reader-store.js?v=54','./signals.js?v=54','./land.svg?v=54','./community.js?v=54',
  './model-lab.css?v=54','./model-lab.js?v=54','./model-metrics.js?v=54','./model-cards.js?v=54','./scenes.js?v=54',
  './', './index.html', './styles.css?v=54', './app.js?v=54', './learn.js?v=54', './learn.css?v=54',
  './anime.css?v=54', './perks.css?v=54', './directory.css?v=54', './directory.js?v=54',
  './manifest.webmanifest?v=54', './icons/icon-192.png?v=54', './icons/icon-512.png?v=54',
  './studio.css?v=54', './daylight.js?v=54', './appearance.js?v=54', './artwork.js?v=54', './cosmos.js?v=54',
  './atlas.css?v=54', './atlas.js?v=54', './catalog.js?v=54', './ui.js?v=54', './brief.js?v=54', './data.js?v=54', './discover.js?v=54', './feeds.js?v=54', './nature.js?v=54', './assistant.js?v=54', './vault.js?v=54', './landscape.js?v=54', './steam.js?v=54', './steam-facts.js?v=54', './perks.js?v=54', './anime.js?v=54'];

// CDN 可能分开缓存目录首页和 index.html。只预缓存与本版入口一致的页面，
// 否则旧版密钥处理逻辑可能在网络缓存过期后仍然离线生效。
async function installShell() {
  legacy=await legacyWindow().catch(()=>undefined);
  const request=path=>new Request(new URL(path,scope),{cache:'reload',redirect:'error'});
  const assets=shell.filter(path=>!['./','./index.html',planEntry,accountEntry,pairEntry,screenEntry,gamesEntry,benchEntry].includes(path));
  const entry=assets.find(path=>path.startsWith('./app.js?v='));
  for (const path of ['./index.html','./']) {
    const page=await fetch(request(path)).catch(()=>null);
    if (!page?.ok || !(await page.clone().text()).includes('src="'+entry+'"')) continue;
    const plan=await fetch(request(planEntry));
    if(!plan.ok||!(await plan.clone().text()).includes('src="./plan.js?v='+installed+'"'))
      throw new Error('私人页版本尚未同步，稍后重试');
    const account=await fetch(request(accountEntry));
    if(!account.ok||!(await account.clone().text()).includes('src="./account-view.js?v='+installed+'"'))
      throw new Error('账号页版本尚未同步，稍后重试');
    const pair=await fetch(request(pairEntry));
    if(!pair.ok||!(await pair.clone().text()).includes('src="./pair-phone.js?v='+installed+'"'))
      throw new Error('扫码页版本尚未同步，稍后重试');
    const screen=await fetch(request(screenEntry));
    if(!screen.ok||!(await screen.clone().text()).includes('src="./pair-confirm.js?v='+installed+'"'))
      throw new Error('确认页版本尚未同步，稍后重试');
    const games=await fetch(request(gamesEntry));
    if(!games.ok||!(await games.clone().text()).includes('src="./games.js?v='+installed+'"'))
      throw new Error('游戏库页版本尚未同步，稍后重试');
    const bench=await fetch(request(benchEntry));
    if(!bench.ok||!(await bench.clone().text()).includes('src="./benchlm.js?v='+installed+'"'))
      throw new Error('原榜页版本尚未同步，稍后重试');
    const cache=await caches.open(CACHE);
    await cache.addAll(assets.map(request));
    await cache.put(request(planEntry),plan);
    await cache.put(request(accountEntry),account);
    await cache.put(request(pairEntry),pair);
    await cache.put(request(screenEntry),screen);
    await cache.put(request(gamesEntry),games);
    await cache.put(request(benchEntry),bench);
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
const gamesEntry=shell.find(path=>path.startsWith('./games.html?v='));
const benchEntry=shell.find(path=>path.startsWith('./benchlm.html?v='));
const accountEntry=shell.find(path=>path.startsWith('./account.html?v='));
const screenEntry=shell.find(path=>path.startsWith('./screen.html?v='));
const pairEntry=shell.find(path=>path.startsWith('./pair.html?v='));
const planEntry=shell.find(path=>path.startsWith('./plan.html?v='));
const volume=path=>/^series\/[a-z0-9-]+-[a-f0-9]{12}\.json\.gz$/.test(path);
const dataFile=path=>path==='series/catalog.json'||volume(path)||/^(?:data|history)\/(?:\d{4}-\d\d-\d\d\/)?[\w-]+\.json$/.test(path);

// v33 及更早的入口只读缓存，且没有 controllerchange 监听。
// 只接管同一作用域内、安装前后都处于前台的单个阅读窗口。新版页面自行等待读写空闲。
function landing(client) {
  if(!client||client.visibilityState!=='visible'||client.frameType==='nested'||
      typeof client.navigate!=='function')return false;
  const url=new URL(client.url);
  if(url.searchParams.has('_edition'))return false;
  if(!['','index.html'].some(path=>new URL(path,scope).href===url.origin+url.pathname))return false;
  return /^(?:#(?:digest|news|hot|daily|weekly|monthly|threads|airank|benchmarks|models|trends|github|plugins|papers|steam|anime|perks|pulse|changes|outside|timeline|globe|annals|status|community|careers|income)(?:\/.*)?)?$/.test(url.hash);
}
async function legacyWindow() {
  if(!self.registration.active||!self.clients?.matchAll)return;
  const versions=(await caches.keys()).filter(k=>/^infodiff-(?:reader-)?v\d+$/.test(k));
  if(!versions.length||versions.some(k=>Number(k.split('v').pop())>=34))return;
  const cache=await caches.open(versions.at(-1));
  const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  const visible=windows.filter(c=>c.url.startsWith(scope)&&c.visibilityState==='visible');
  if(visible.length!==1||!landing(visible[0]))return;
  const {id,url}=visible[0];
  // Query variants not in this cache were already served live by the old worker.
  const address=new URL(url);
  address.hash='';
  const doc=await cache.match(address);
  if(doc?.ok&&pageNumber(await doc.text())<34)return {id,url,time:Date.now()};
}
let legacy;
async function resumeLegacy() {
  if(!legacy)return;
  const candidate=legacy;
  legacy=null;
  const client=await self.clients.get(candidate.id);
  if(!landing(client)||candidate.url!==client.url||Date.now()-candidate.time>15000)return;
  const target=new URL(client.url);
  target.searchParams.set('_edition',installed);
  // The navigation's fetch may itself wait for activation. Never await it here.
  client.navigate(target.href).catch(()=>{});
}

// Never re-expose pre-v48 library entries via cached data or old readers.
// Leave downloaded archives untouched and filter the response at read time.
async function publicStore(res){
  if(!res?.ok||res.redirected||res.status===206)return null;
  const data=await res.clone().json();
  if(data?.myGames==null)return res;
  data.myGames=null;
  return new Response(JSON.stringify(data),{headers:{'Content-Type':'application/json'}});
}

async function keepReadFiles(oldName) {
  const old=await caches.open(oldName),next=await caches.open(CACHE);
  for(const r of await old.keys()) {
    if(!r.url.startsWith(scope)||!dataFile(r.url.slice(scope.length))||await next.match(r))continue;
    const res=await old.match(r);
    if(!res?.ok)continue;
    const safe=r.url===scope+'data/steam.json'?await publicStore(res).catch(()=>null):res;
    if(safe)await next.put(r,safe);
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
    await resumeLegacy().catch(()=>{});
  })());
});

// Self-check the actual installed shell. This reads cache keys only, never
// account state, network resources or document fragments.
self.addEventListener('message',event=>{
  if(event.data!=='infodiff-shell-check-v1'||!event.ports?.[0]||
     !event.source?.url?.startsWith(scope))return;
  const port=event.ports[0];
  event.waitUntil((async()=>{
    try{
      const cache=await caches.open(CACHE);
      const urls=new Set((await cache.keys()).map(r=>r.url));
      const ok=shell.every(path=>urls.has(new URL(path,scope).href));
      port.postMessage({version:installed,ok,count:shell.length});
    }catch{port.postMessage({ok:false})}
    finally{port.close()}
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
async function savedCopy(url,rolling) {
  try {
    const info=await caches.match(new URL('data/offline.json',scope),{cacheName:'infodiff-rescue-v1'});
    if(!info)return;
    const {cache,at}=await info.json();
    const recent=Number(rolling?.headers?.get('X-Infodiff-Saved'));
    if(recent>at)return rolling;
    if(/^infodiff-rescue-set-[a-f0-9]{32}$/.test(cache))return caches.match(url,{cacheName:cache});
  } catch { /* no verified download yet */ }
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
    response=await fetch(request,{redirect:'error'});
    if(path==='data/steam.json')response=await publicStore(response).catch(()=>null);
    const type=response?.headers.get('content-type')||'';
    if(response?.ok&&!response.redirected&&(type.includes('json')||binary&&!type.includes('html'))) {
      // Keep a proxy's HTML, partial responses and broken JSON out of the
      // rolling cache. A verified download is never updated on this path.
      if(!binary){
        const value=await response.clone().json();
        if(!value||typeof value!=='object')throw Error('invalid public data');
      }
      if(binary)await cache.put(canonical,response.clone()).catch(()=>{});
      else{
        const headers=new Headers(response.headers);
        headers.delete('content-length');headers.delete('content-encoding');
        headers.set('X-Infodiff-Saved',String(Date.now()));
        await cache.put(canonical,new Response(response.clone().body,{headers})).catch(()=>{});
      }
      return response;
    }
  } catch { /* offline */ }
  const rolling=await cache.match(canonical);
  let hit=await savedCopy(canonical,rolling)||rolling;
  if(path==='data/steam.json'&&hit)hit=await publicStore(hit).catch(()=>null);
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
  // GitHub Pages also serves the account page without the .html suffix.
  // Reuse the verified shell for both bookmarks, never for the account API.
  const accountPage=path==='account.html'||path==='account';
  const auxiliary=request.mode==='navigate'&&(path==='plan.html'?planEntry:accountPage?accountEntry:path==='pair.html'?pairEntry:path==='screen.html'?screenEntry:path==='games.html'?gamesEntry:path==='benchlm.html'||path==='benchlm'?benchEntry:null);
  const home=request.mode==='navigate'&&(!path||path==='index.html');
  // Freshness probes always reach the network. Only bounded version keys update the offline copy.
  const data=dataFile(path)&&(!query||/^rev=[0-9a-f]{24}$/.test(query));
  if(!home&&!auxiliary&&!data&&!shell.includes('./'+relative))return;
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    if(auxiliary)return await cache.match(new URL(auxiliary,scope))||fetch(new URL(auxiliary,scope),{redirect:'error'});
    if(home)return entry(cache,request);
    if(data)return content(cache,request,path);
    return await cache.match(request)||fetch(request);
  })());
});
