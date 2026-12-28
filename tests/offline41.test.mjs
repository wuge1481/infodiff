import test from 'node:test';
import assert from 'node:assert/strict';
import {setImmediate as next} from 'node:timers/promises';
import {readJson,setRevision,usedOffline,createLoader,offlineCopy} from '../site/data.js?v=123456';
import {entries,locate,mapEntries} from '../site/signals.js';

const root=new URL('../site/',import.meta.url);
const name='infodiff-reader-v123456',file='./data/news.json',address=new URL(file,root).href;
const revision='a'.repeat(24);
const sample={categories:[{subs:[{items:[{title:'原始新闻'}]}]}]};
function fake(t,controller=null){
  const records=new Map(),lookups=[],writes=[],calls=[];
  const config={active:{scriptURL:new URL('sw.js',root).href},scope:root.href};
  const cache={
    match:async url=>records.get(url)?.clone(),
    put:async(url,response)=>{writes.push(url);records.set(url,response)}
  };
  const store={
    has:async k=>k===name,
    open:async k=>{assert.equal(k,name);return cache},
    match:async(url,opt)=>{lookups.push([url,opt.cacheName]);return opt.cacheName===name?cache.match(url):undefined}
  };
  const worker={controller,ready:Promise.resolve(config)};
  for(const [key,value] of Object.entries({caches:store,navigator:{serviceWorker:worker}})){
    const before=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(()=>{if(before)Object.defineProperty(globalThis,key,before);else delete globalThis[key]});
  }
  setRevision('',true);setRevision('');
  const result={records,lookups,writes,worker,store,config,calls,read:async()=>{throw Error('offline')}};
  t.mock.method(globalThis,'fetch',async path=>{calls.push(path);return result.read(path)});
  return result;
}

test('浏览器离线时页面能读取本版已存的公开文件。缓存不能确认刷新成功',async t=>{
  const env=fake(t,{});
  env.records.set(address,Response.json(sample));
  setRevision(revision);
  const loader=createLoader(readJson);
  assert.deepEqual(await loader.load('news'),sample);
  assert.equal(offlineCopy(await loader.load('news')),true);
  assert.equal(usedOffline(),true);
  assert.deepEqual(env.lookups,[[address,name]]);
  assert.deepEqual(env.calls,[file+'?rev='+revision]);
  loader.reset();setRevision(revision,true);
  await assert.rejects(loader.load('news'),/上次数据/);
  setRevision(revision);
  env.read=async()=>Response.json({categories:[]});
  assert.deepEqual(await loader.load('news'),{categories:[]});
  assert.equal(offlineCopy(await loader.load('news')),false);
  assert.equal(env.calls.length,3);
  assert.deepEqual(env.writes,[]);
});
test('不向本版缓存查询其他站点、刷新探针、路径穿越、非 JSON 或带参数的地址',async t=>{
  const env=fake(t);
  for(const path of ['https://test.invalid/data/news.json','../data/news.json','./data/meta.json?check=8','./data/../a.json','./data/b.js','./plan.html','./history/2026-12-27/digest.json#read'])
    await assert.rejects(readJson(path),/offline/);
  assert.deepEqual(env.lookups,[]);
  env.records.set(address,new Response('<p>error</p>'));
  await assert.rejects(readJson(file),/offline/);
  env.records.set(address,Response.json({bad:true}));
  await assert.rejects(createLoader(readJson).load('news'),/格式/);
  env.store.match=async()=>{throw Error('storage denied')};
  await assert.rejects(readJson(file),/offline/);
  env.read=async()=>new Response(null,{status:403});
  await assert.rejects(readJson(file),/403/);
});
test('首次阅读先显示，等本应用接管后补存原始 JSON。不会保存页面内临时变化，也不覆盖后来的副本',async t=>{
  const env=fake(t);
  let finish;
  env.worker.ready=new Promise(r=>{finish=r});
  env.read=async()=>Response.json(sample);
  const row=await readJson(file);
  row.categories[0].subs[0].items[0].title='本机注记';
  assert.equal(env.writes.length,0);
  finish(env.config);await next();
  assert.deepEqual(env.writes,[address]);
  assert.deepEqual(await env.records.get(address).clone().json(),sample);
  assert.deepEqual(env.calls,[file]);
  env.read=async()=>Response.json({categories:[]});
  await readJson(file);await next();
  assert.equal(env.writes.length,1);
  assert.deepEqual(await env.records.get(address).clone().json(),sample);
});
test('安装中的其他应用、已切换的版本、离线回放和未成功的响应不能补存',async t=>{
  const env=fake(t);
  env.read=async()=>Response.json(sample);
  env.worker.ready=Promise.resolve({...env.config,scope:new URL('../',root).href});
  await readJson(file);await next();
  env.worker.ready=Promise.resolve({...env.config,active:{scriptURL:new URL('other.js',root).href}});
  await readJson(file);await next();
  env.worker.ready=Promise.resolve(env.config);
  env.store.has=async()=>false;
  await readJson(file);await next();
  env.store.has=async()=>true;
  env.read=async()=>Response.json(sample,{headers:{'X-Infodiff-Offline':'1'}});
  await readJson(file);await next();
  env.read=async()=>new Response('bad',{headers:{'content-type':'application/json'}});
  await assert.rejects(readJson(file));await next();
  assert.deepEqual(env.writes,[]);
});

test('只读过简报也能显示地图。一个话题只取一个可用来源，按网址去重，不改报道聚合输入',()=>{
  const link='https://example.org/story';
  const stories={items:[
    {topic:'上海、东京开始交流',sources:[{url:'javascript:void(0)'},{url:link,title:'Shanghai and Tokyo'}]},
    {topic:'另一条标题',sources:[{url:link+'?utm_source=x#1'}]},
    {topic:'仅有标题',sources:[]},
    {topic:'无效网址',sources:[{url:'https://user@invalid.example'}]}
  ]};
  const data={digest:stories};
  const raw=entries(data),rows=mapEntries(data,raw);
  assert.deepEqual(raw,[]);
  assert.equal(rows.length,1);
  assert.equal(rows[0].channel,'digest');
  assert.equal(rows[0].url,link);
  assert.equal(rows[0].original,'Shanghai and Tokyo');
  assert.deepEqual(locate(rows).filter(g=>g.items.length).map(g=>g.name),['中国','日本']);
  assert.deepEqual(entries(data),[]);
  const queued=[{url:link,channel:'hot',title:'东京'}];
  assert.deepEqual(mapEntries(data,queued),queued);
  const list=[{url:'https://example.org/news',channel:'news',title:'北京'}];
  assert.equal(mapEntries(data,list),list);
  assert.deepEqual(mapEntries({}),[]);
});
test('历史只按原来的公开路径回读，离线标签也能识别来自服务工作线程的副本',async t=>{
  const env=fake(t,{});
  setRevision(revision);
  const path='./history/2026-12-27/digest.json',sample={items:[{topic:'曾经的简报'}]};
  env.records.set(new URL(path,root).href,Response.json(sample));
  assert.deepEqual(await readJson(path),sample);
  assert.deepEqual(env.calls,[path+'?rev='+revision]);
  env.read=async()=>Response.json(sample,{headers:{'X-Infodiff-Offline':'1'}});
  assert.equal(offlineCopy(await readJson(path)),true);
  assert.equal(offlineCopy(sample),false);
  setRevision(revision,true);
  await assert.rejects(readJson(path),/上次数据/);
});
