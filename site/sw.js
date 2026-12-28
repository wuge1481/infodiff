// 仅管理本看板目录下的静态资源，避免影响同一域名下的其他项目。
const CACHE = 'infodiff-reader-v45';
const scope = self.registration.scope;
const shell = ['./account.html?v=45','./account.css?v=45','./account-view.js?v=45','./account-api.js?v=45','./account-bridge.js?v=45','./account-config.js?v=45',
  './account-file.js?v=45','./account-crypto.js?v=45','./account-data.js?v=45','./account-device.js?v=45','./account-scope.js?v=45','./account-session.js?v=45',
  './plan.html?v=45','./plan.css?v=45','./plan.js?v=45','./plan-guide.js?v=45','./plan-store.js?v=45',
  './study-today.js?v=45','./study-schedule.js?v=45','./study-log.js?v=45','./study-bank.js?v=45','./anime-scores.js?v=45','./hour-data.js?v=45','./work-hours.js?v=45','./work-hours.css?v=45',
  './pay-atlas.js?v=45','./pay-atlas.css?v=45','./pay-catalog.js?v=45','./pay-reference.js?v=45','./pay-regions.js?v=45','./pay-regions.css?v=45','./comparable.js?v=45','./compare-board.js?v=45',
  './pay-history.js?v=45','./pay-series.js?v=45','./work-history.js?v=45','./consensus-v2.js?v=45',
  './work-core.js?v=45','./work-data.js?v=45','./income-data.js?v=45','./work-paths.js?v=45','./work-board.js?v=45','./work.css?v=45',
  './updates.js?v=45','./series-updates.js?v=45','./history-panel.css?v=45','./history-panel.js?v=45','./history-archive.js?v=45',
  './track-record.js?v=45','./trend-data.js?v=45','./trend-chart.js?v=45','./model-trends.js?v=45','./model-trends.css?v=45',
  './index-board.css?v=45','./index-board.js?v=45','./consensus.js?v=45','./paper-library.js?v=45',
  './reader.css?v=45','./reader.js?v=45','./reader-store.js?v=45','./signals.js?v=45','./land.svg?v=45','./community.js?v=45',
  './model-lab.css?v=45','./model-lab.js?v=45','./model-metrics.js?v=45','./model-cards.js?v=45','./scenes.js?v=45',
  './', './index.html', './styles.css?v=45', './app.js?v=45', './learn.js?v=45', './learn.css?v=45',
  './anime.css?v=45', './perks.css?v=45', './directory.css?v=45', './directory.js?v=45',
  './manifest.webmanifest?v=45', './icons/icon-192.png?v=45', './icons/icon-512.png?v=45',
  './studio.css?v=45', './daylight.js?v=45', './appearance.js?v=45', './artwork.js?v=45', './cosmos.js?v=45',
  './atlas.css?v=45', './atlas.js?v=45', './catalog.js?v=45', './ui.js?v=45', './brief.js?v=45', './data.js?v=45', './discover.js?v=45', './feeds.js?v=45', './nature.js?v=45', './assistant.js?v=45', './vault.js?v=45', './landscape.js?v=45', './steam.js?v=45', './perks.js?v=45', './anime.js?v=45'];

// CDN 可能分开缓存目录首页和 index.html。只预缓存与本版入口一致的页面，
// 否则旧版密钥处理逻辑可能在网络缓存过期后仍然离线生效。
async function installShell() {
  legacy=await legacyWindow().catch(()=>undefined);
  const request=path=>new Request(new URL(path,scope),{cache:'reload',redirect:'error'});
  const assets=shell.filter(path=>path!=='./' && path!=='./index.html' && path!==planEntry && path!==accountEntry);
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
    const cache=await caches.open(CACHE);
    await cache.addAll(assets.map(request));
    await cache.put(request(planEntry),plan);
    await cache.put(request(accountEntry),account);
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
const accountEntry=shell.find(path=>path.startsWith('./account.html?v='));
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

async function keepReadFiles(oldName) {
  const old=await caches.open(oldName),next=await caches.open(CACHE);
  for(const r of await old.keys()) {
    if(!r.url.startsWith(scope)||!dataFile(r.url.slice(scope.length))||await next.match(r))continue;
    const res=await old.match(r);
    if(res?.ok)await next.put(r,res);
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
async function content(cache,request,path) {
  const canonical=new URL(path,scope);
  const binary=volume(path);
  if(binary&&request.cache!=='reload') {
    const hit=await cache.match(canonical);
    if(hit)return hit;
  }
  let response;
  try {
    response=await fetch(request);
    const type=response.headers.get('content-type')||'';
    if(response.ok&&(type.includes('json')||binary&&!type.includes('html'))) {
      await cache.put(canonical,response.clone()).catch(()=>{});
      return response;
    }
  } catch { /* offline */ }
  const hit=await cache.match(canonical);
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
  const auxiliary=request.mode==='navigate'&&(path==='plan.html'?planEntry:accountPage?accountEntry:null);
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
