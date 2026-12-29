import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {handle,channelQuotes,retailQuotes} from '../price-worker/public/_worker.js';
import {listings} from '../hardware-sources.mjs';

const config=JSON.parse(readFileSync(new URL('../price-worker/wrangler.jsonc',import.meta.url)));
const env=config.env.production.vars;
const now=Date.parse('2026-12-07T09:11:15.000Z');
const source='https://diannaobaojia.com';
const origin=env.SITE_ORIGIN;
const req=(kind='gpu',options={})=>new Request(env.PUBLIC_ORIGIN+'/v1/prices/'+kind,{headers:{Origin:origin},...options});
const id='gpu-012345abcd';
const daily=JSON.stringify([{i:id,c:'gpu',p:1499.5,n:'示例 16G',b:'甲'},
  {c:'cpu',p:77,i:'cpu-0011223344'},{c:'gpu',p:-1,i:'gpu-5555555555'}]);
const stamp='{"dateModified":"2026-12-07"}';
const markup='<a href="/vga/index1166778.shtml" class="pic"></a>'+
  '<b class="price price-normal"><b class="price-sign">￥</b><b class="price-type">1560</b></b>'+
  '<div class="item-b2cprice"><a href="https://item.jd.com/123456789.html?ref=x" target="_blank">￥1599</a></div>';
const attempt=async(url,options)=>{
  assert.equal(options.credentials,'omit');
  assert.equal(options.redirect,'manual');
  assert.equal(options.referrerPolicy,'no-referrer');
  assert.deepEqual(Object.keys(options.headers).sort(),['Accept','User-Agent']);
  if(url===source+'/')return new Response(stamp);
  if(url===source+'/data.json')return new Response(daily);
  if(url==='https://detail.zol.com.cn/vga/')return new Response(markup);
  throw Error('out of scope');
};
test('核价服务独立部署，生产配置没有密钥、个人服务或存储绑定',()=>{
  assert.deepEqual(readdirSync(new URL('../price-worker/public/',import.meta.url)),['_worker.js']);
  assert.deepEqual(Object.keys(config.env),['production']);
  assert.deepEqual(Object.keys(config.env.production),['vars']);
  assert.deepEqual(Object.keys(env).sort(),['PUBLIC_ORIGIN','SITE_ORIGIN']);
  assert.equal(env.PUBLIC_ORIGIN,'https://'+config.name+'.pages.dev');
  assert.equal(env.SITE_ORIGIN,'https://wuge1481.github.io');
});
test('只读核价拒绝无关来源、预览、参数、未知品类、身份信息与写入请求',async()=>{
  let calls=0;
  for(const r of [req('anything'),req('gpu?price=42'),req('constructor'),req('gpu/'),
    req('gpu',{headers:{}}),req('cpu',{headers:{Origin:'https://example.org'}}),
    req('gpu',{method:'POST',body:'{}'}),req('gpu',{method:'DELETE'}),
    req('gpu',{headers:{Origin:origin,Authorization:'test'}}),
    req('gpu',{headers:{Origin:origin,Cookie:'test'}}),
    new Request('https://preview.example/v1/prices/cpu',{headers:{Origin:origin}})]){
    const response=await handle(r,env,{},{now,transport:()=>calls++});
    assert.ok([403,405].includes(response.status));
    assert.equal(await response.text(),'');
  }
  assert.equal(calls,0);
  assert.equal((await handle(req(),{},{},{now,transport:()=>calls++})).status,403);
});
test('只传当前品类公开编号、分币和时间，独立核对京东商品码',async()=>{
  const res=await handle(req(),env,{},{now,transport:attempt});
  assert.equal(res.status,200);
  assert.equal(res.headers.get('Access-Control-Allow-Origin'),origin);
  assert.equal(res.headers.has('Access-Control-Allow-Credentials'),false);
  assert.equal(res.headers.get('Cache-Control'),'no-store');
  assert.deepEqual(await res.json(),{v:1,kind:'gpu',at:now,
    channel:{day:'2026-12-07',tuples:[[id,149950]]},
    zol:{day:'2026-12-07',tuples:[['z1166778',156000,'123456789',159900]]}});
  for(const k of ['mouse','keyboard','laptop']){
    const same=markup.replace('/vga/','/'+listings[k][1]+'/');
    assert.equal(retailQuotes(same,k,now).tuples.length,1);
    assert.equal(retailQuotes(same,'gpu',now).tuples.length,0);
  }
});
test('同一品类的边缘缓存 15 分钟后重查，失败缓存短时生效',async()=>{
  const saved=new Map(),waits=[];let calls=0;
  const cache={match:async key=>saved.get(key.url)?.clone(),put:async(key,res)=>{saved.set(key.url,res);}};
  const ctx={waitUntil:p=>waits.push(p)};
  const run=async t=>{
    const r=await handle(req(),env,ctx,{now:now+t,cache,transport:(...args)=>{calls++;return attempt(...args);}});
    await Promise.all(waits);
    assert.equal(r.status,200);
    return r.headers.get('X-Price-Cache');
  };
  assert.equal(await run(0),'miss');
  assert.equal(await run(899999),'hit');
  assert.equal(calls,3);
  assert.equal(await run(900000),'miss');
  assert.equal(calls,6);
  assert.equal([...saved.values()][0].headers.get('Cache-Control'),'public, max-age=900');
});
test('单个品类共用超时预算，个别详情失败保留其余报价，短时失败缓存过期后重试',async()=>{
  const signals=new Set();
  const pages=async(url,options)=>{
    signals.add(options.signal);
    const id=url.match(/index(\d+)\.shtml$/)?.[1];
    if(!id||id==='206897')throw Error('timeout');
    return new Response(markup.replace('1166778',id));
  };
  const partial=await handle(req('pad'),env,{},{now,transport:pages});
  assert.equal(signals.size,1);
  assert.ok([...signals][0] instanceof AbortSignal);
  const offers=(await partial.json()).zol.tuples;
  assert.equal(offers.length,9);
  assert.ok(!offers.some(([id])=>id==='z206897'));
  let calls=0,hit;
  const cache={match:async()=>hit?.clone(),put:async(key,res)=>{hit=res;}};
  const run=()=>handle(req('mouse'),env,{waitUntil(){}},{now,cache,transport:async()=>{
    calls++;if(calls===1)throw Error('unavailable');
    return new Response(markup.replace('/vga/','/mice/'));
  }});
  assert.equal((await run()).status,503);
  assert.equal(hit.headers.get('Cache-Control'),'public, max-age=60');
  assert.equal((await run()).status,503);
  assert.equal(calls,1);
  hit=null;
  assert.equal((await run()).status,200);
  assert.equal(calls,2);
});
test('上游失效、超时、畸形、超量和未来日期不伪造报价，另一路仍可独立工作',async()=>{
  for(const time of ['2026-12-08','2026-11-01','2026-11-31']){
    assert.throws(()=>channelQuotes(daily,stamp.replace('2026-12-07',time),'gpu',now));
  }
  const partial=await handle(req(),env,{},{now,transport:async(url,opt)=>url.startsWith(source)?attempt(url,opt):new Response('',{status:502})});
  assert.equal(partial.status,200);
  assert.equal((await partial.json()).zol,undefined);
  for(const transport of [async()=>{throw Error('unavailable');},async()=>new Response('maintenance'),
    async()=>new Response('ok',{headers:{'Content-Length':'2100000'}})]){
    const failed=await handle(req(),env,{},{now,transport});
    assert.equal(failed.status,503);
    assert.equal(await failed.text(),'');
  }
});
