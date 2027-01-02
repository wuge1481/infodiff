import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {request} from 'node:http';
import {localDB} from '../account-local.mjs';
import {standbyServer,pinnedOrigin} from '../standby.mjs';
import {offlineMap} from '../offline-index.mjs';
import {api} from '../site/account-api.js';
import {freshId,unlockProfile} from '../site/account-crypto.js';
import {savePack,verifyPack,removePack,reclaimStage,pointerStore,rescuePath,rescueFile,currentPack,validateMap,indexPath} from '../site/rescue-store.js';

const root=fileURLToPath(new URL('../site',import.meta.url));
const base=new URL('https://example.org/infodiff/');
const offline=()=>{throw Error('网络不可用')};
function memory(){
  const stores=new Map();
  return {
    stores,
    async open(name){
      if(stores.has(name))return stores.get(name);
      const map=new Map();
      const cache={map,async put(url,r){map.set(String(url),r)},async match(url){return map.get(String(url))?.clone()},
        async delete(url){return map.delete(String(url))}};
      stores.set(name,cache);return cache;
    },
    async delete(name){return stores.delete(name)},
    async match(url,{cacheName}){return stores.get(cacheName)?.match(url)}
  };
}

test('公开离线索引覆盖当前三类数据，拒绝账号、脚本、密钥、目录穿越与外站',()=>{
  const index=offlineMap(root);
  const stats=validateMap(index);
  assert.ok(stats.bytes>1000000&&stats.total>100);
  const keys=new Set(index.files.map(f=>f.path));
  for(const name of readdirSync(root,{recursive:true})){
    const path=name.split(sep).join('/');
    if(path!==indexPath&&/^(data|series|history)\/.*\.json(\.gz)?$/.test(path))assert.ok(keys.has(path),path);
  }
  for(const path of ['https://example.com/data/news.json','data/../data/news.json','data/news.json?token=abc',
    'data/account.json','data/login.json','data/offline.json','plan.html','../worker/account.js','series/local.json',
    'data/news.json#test','data/secret.json','data\\hot.json','data/infodiff-account.json','data/avatar.svg']){
    assert.equal(rescuePath(path),false,path);
    assert.throws(()=>validateMap({...index,files:[...index.files,{...index.files[0],path}]}));
  }
  assert.throws(()=>validateMap({...index,files:[...index.files,index.files[0]]}));
  assert.throws(()=>validateMap({...index,files:[{...index.files[0],bytes:2e9},...index.files.slice(1)]}));
});

test('离线包逐项校验，网络中断、发布混版、损坏或取消均保留最近成功包，重试只下载缺项',async()=>{
  const storage=memory(),index=offlineMap(root);
  let calls=0;
  const opts={storage,base,edition:index.shell,exclusive:true,async send(url,init){
    assert.ok(url.startsWith(base.href));assert.equal(init.redirect,'error');assert.equal(init.credentials,'omit');
    const path=url.slice(base.href.length).split('?')[0];
    assert.ok(rescuePath(path));calls++;
    return new Response(readFileSync(join(root,path)));
  }};
  const first=await savePack(index,opts);
  assert.equal(calls,index.files.length);
  assert.equal((await verifyPack(opts)).cache,first.cache);
  assert.equal((await rescueFile('data/learn.json',storage,base)).ok,true);
  assert.equal(await rescueFile('data/news.json?check=2',storage,base),undefined);
  assert.equal(await rescueFile('https://example.net/data/news.json',storage,base),undefined);
  const second=await savePack(index,{...opts,send:offline});
  assert.equal(second.fetched,0);
  assert.equal(storage.stores.size,2);
  const bad=structuredClone(index);
  bad.files[0].sha256='a'.repeat(64);
  await assert.rejects(savePack(bad,opts),/校验/);
  await assert.rejects(savePack(bad,{...opts,send:offline}),/网络/);
  await assert.rejects(savePack(index,{...opts,edition:index.shell+1}),/版本/);
  const stop=new AbortController();
  await assert.rejects(savePack(index,{...opts,signal:stop.signal,progress:()=>stop.abort()}),{name:'AbortError'});
  assert.equal((await currentPack(storage,base)).cache,second.cache);
  assert.equal(storage.stores.size,2);
  const ptr=await storage.open(pointerStore),pending=new URL(indexPath+'?building=1',base);
  const orphan='infodiff-rescue-set-'+'4'.repeat(32);
  await storage.open(orphan);
  await ptr.put(pending,new Response(orphan));await reclaimStage(storage,base);
  assert.equal(storage.stores.has(orphan),false);
  await ptr.put(pending,new Response(second.cache));await reclaimStage(storage,base);
  assert.ok(storage.stores.has(second.cache));
  const active=await storage.open(second.cache);
  await active.put(new URL('data/news.json',base),Response.json({old:'bad'}));
  await assert.rejects(verifyPack(opts),/缺少/);
  calls=0;
  const replacement=await savePack(index,opts);
  assert.equal(calls,1);
  assert.equal(replacement.fetched,index.files.find(f=>f.path==='data/news.json').bytes);
  assert.equal((await verifyPack(opts)).cache,replacement.cache);
  await removePack(storage,base);
  assert.equal(await currentPack(storage,base),null);
  assert.equal(await rescueFile('data/news.json',storage,base),undefined);
});

test('自托管接管仅认运维明确配置的独立 HTTPS 来源，单独的 SQLite 账号可离线读写',async t=>{
  const addr='https://standby.example.org';
  for(const value of ['','https://wuge1481.github.io','https://example.pages.dev','http://example.org',
    'https://user@example.org','https://example.org/path','https://example.org/?x=1','https://127.0.0.1','https://example.org#bad'])
    assert.throws(()=>pinnedOrigin(value));
  const db=await localDB(),server=standbyServer(db,addr);
  server.listen(0,'127.0.0.1');await once(server,'listening');
  t.after(()=>server.close());
  const send=(path,opts={},extra={})=>new Promise((resolve,reject)=>{
    const r=request({host:'127.0.0.1',port:server.address().port,path,method:opts.method||'GET',
      headers:{'x-forwarded-proto':'https','x-forwarded-for':'192.0.2.3',host:new URL(addr).host,origin:addr,...opts.headers,...extra}},
      res=>{
        const chunks=[];res.on('data',chunk=>chunks.push(chunk));
        res.on('end',()=>resolve(new Response(Buffer.concat(chunks),{status:res.statusCode,headers:res.headers})));
      });
    r.once('error',reject);r.end(opts.body);
  });
  const conf=await send('/account-config.js?v=52');
  assert.equal(conf.status,200);assert.equal(conf.headers.get('cache-control'),'no-store');
  const source=await conf.text();assert.ok(source.includes(addr)&&!source.includes('pages.dev'));
  assert.equal((await send('/',{}, {host:'other.example.org'})).status,403);
  assert.equal((await send('/',{}, {'x-forwarded-proto':'http'})).status,403);
  assert.equal((await send('/v1/account',{method:'POST'},{origin:'https://foreign.invalid'})).status,403);
  assert.equal((await send('/v1/account',{method:'POST'},{'x-forwarded-for':'192.0.2.3, 192.0.2.4'})).status,403);
  const page=await send('/account.html');
  assert.match(page.headers.get('Content-Security-Policy'),/frame-ancestors 'none'/);
  assert.match(page.headers.get('permissions-policy'),/camera=\(\)/);
  assert.match((await send('/screen.html')).headers.get('permissions-policy'),/camera=\(self\)/);
  const lock=await unlockProfile(freshId(),'test-'+freshId());
  const call=(action,rev=0,data)=>api(lock,action,rev,data,null,addr,(url,opts)=>send(new URL(url).pathname,opts));
  const values={theme:'dark','learn-learned':'["dns"]'};
  await call('create',0,values);
  assert.deepEqual((await call('read')).values,values);
  await call('write',1,{...values,theme:'light'});
  assert.equal((await call('read')).values.theme,'light');
  await call('delete',2);
  await assert.rejects(call('read'),e=>e.status===401);
});
test('第三方停服、付费页或登录拦截不会被误判为同步成功或设备撤销',async()=>{
  const lock=await unlockProfile(freshId(),'test-'+freshId());
  const addr='https://offline.example.org';
  const read=send=>api(lock,'read',0,null,null,addr,send);
  await assert.rejects(read(offline),e=>e.status===503);
  for(const status of [200,401,502])await assert.rejects(read(async()=>new Response('host sign-in',{status})),e=>e.status===503||e.status===502);
  await assert.rejects(read(async()=>new Response('payment required',{status:402})),e=>e.status===402&&/付费/.test(e.message));
  await assert.rejects(read(async()=>Response.json({},{status:401})),e=>e.status===401);
});

test('旧档案配新网页时，离线清单采用页面版本并保留数据来源，兼容没有 release 的档案',t=>{
  const dir=mkdtempSync(join(tmpdir(),'infodiff-edition-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true,maxRetries:3}));
  for(const folder of ['data','history','series'])mkdirSync(join(dir,folder));
  for(const key of ['news','hot','digest','airank','pay-reports','learn','anime','ci-probe'])
    writeFileSync(join(dir,'data',key+'.json'),'{}');
  writeFileSync(join(dir,'history','index.json'),'{}');
  writeFileSync(join(dir,'series','catalog.json'),'{}');
  writeFileSync(join(dir,'index.html'),'<script src="./app.js?v=52"></script>');
  const meta=join(dir,'data','meta.json'),previous={updatedAt:'2026-12-01T01:02:03Z',
    release:{shell:46,data:'89ab'.repeat(6)}};
  const archived=JSON.stringify(previous)+'\n';
  writeFileSync(meta,archived);
  const map=offlineMap(dir);
  assert.equal(readFileSync(meta,'utf8'),archived);
  assert.equal(map.shell,52);
  assert.equal(map.release,previous.release.data);
  assert.equal(map.updatedAt,previous.updatedAt);
  assert.ok(!map.files.some(row=>row.path.endsWith('ci-probe.json')));
  delete previous.release;
  writeFileSync(meta,JSON.stringify(previous));
  assert.match(offlineMap(dir).release,/^[a-f0-9]{24}$/);
});
