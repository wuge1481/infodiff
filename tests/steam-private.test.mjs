import {runInNewContext} from 'node:vm';
import {gzipSync} from 'node:zlib';
import {listGames,entries,cover} from '../site/games.js';
import {cleanLibrary} from '../site/steam-box.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {serveAccount} from '../worker/account.js';
import {localDB} from '../account-local.mjs';
import {api} from '../site/account-api.js';
import {cloudOrigin} from '../site/account-config.js';
import {accessProof,freshId,unlockProfile,resumeProfile} from '../site/account-crypto.js';
import {makeDeviceKey} from '../site/account-device.js';
import {createInvitation,readInvitation,ownerPair,phonePair,pairingAPI} from '../site/account-pair.js';
import {steamAccess} from '../site/account-steam.js';
import {readInvite,sealLibrary,openLibrary,keyTag,inviteProof} from '../site/steam-box.js';
import {makeFeed,installSQL} from '../ops/steam-provision.mjs';
import {publishLibrary} from '../ops/steam-private.mjs';
import {assertPublicSite} from '../public-safety.mjs';
const origin='https://reader.example.org';
const rate={limit:async()=>({success:true})};
const secretGame='只用于演练的游戏';
const bogusApi='sample-'+freshId();
const never=s=>/私人库暂时无法更新/.test(s.message);
const create=async(t,stale=false)=>{
  const db=await localDB();t.after(()=>db.close());
  const feed=await makeFeed(Date.now()-(stale?31*86400000:0));
  await db.prepare(installSQL(feed.slot)).bind().run();
  const cfg={LIBRARY_CONTENT:feed.content,LIBRARY_UPLOAD:feed.upload,
    STEAM_ID:'9'.repeat(17),STEAM_API_KEY:bogusApi};
  const env={SYNC_DB:db,SITE_ORIGIN:origin,NEW_RATE:rate,LOGIN_RATE:rate};
  let appId=1,newsFail=false,storeFail=false,count=1;
  const rows=[];
  const send=async(url,init)=>{
    assert.equal(init.redirect,'error');
    assert.equal(init.credentials,'omit');
    assert.equal(init.cache,'no-store');
    assert.equal(init.referrerPolicy,'no-referrer');
    if(url.startsWith('https://api.steampowered.com/')){
      const hit=new URL(url);
      assert.ok(!url.includes(bogusApi));
      assert.ok(!JSON.stringify(init).includes(feed.content)&&!JSON.stringify(init).includes(feed.upload));
      if(hit.pathname==='/IPlayerService/GetOwnedGames/v1/'){
        assert.equal(init.headers['x-webapi-key'],bogusApi);
        if(storeFail)throw Error('模拟上游故障 '+bogusApi);
        return Response.json({response:{game_count:count,games:[{appid:appId,name:secretGame,
          playtime_forever:90,rtime_last_played:1735689600,private:'不保留'}]}});
      }
      assert.equal(hit.pathname,'/ISteamNews/GetNewsForApp/v2/');
      assert.ok(!init.headers&&!url.includes(cfg.STEAM_ID));
      if(newsFail)throw Error('模拟动态中断');
      return Response.json({appnews:{appid:appId,newsitems:[{title:'新动态',date:1735689500,url:'https://demo.invalid'}]}});
    }
    assert.equal(url,cloudOrigin+'/v1/account');
    const req=new Request(url,init);req.headers.set('origin',origin);
    const response=await serveAccount(req,env);
    assert.equal(response.headers.get('cache-control'),'no-store');
    rows.push([JSON.parse(init.body).action,init.body,await response.clone().text()]);
    return response;
  };
  const profile=(lock,action,rev=0,values,replacement,rewrap)=>api(lock,action,rev,values,replacement,cloudOrigin,send,rewrap);
  async function account(){
    const key=await makeDeviceKey();
    const p=await unlockProfile(freshId(),freshId(),key);
    const lock=await resumeProfile(p.ticket,key);
    await profile(lock,'create',0,{theme:'light'});
    return {lock,key};
  }
  const {lock:owner,key}=await account();
  const {lock:other}=await account();
  const call=(lock,active=()=>true)=>steamAccess(lock,active,send);
  const post=async(lock,obj)=>send(cloudOrigin+'/v1/account',{method:'POST',referrerPolicy:'no-referrer',
    redirect:'error',cache:'no-store',credentials:'omit',body:JSON.stringify(obj),
    headers:{'Content-Type':'application/json',Authorization:'Bearer '+(typeof lock==='string'?lock:await accessProof(lock))}});
  const read=()=>db.prepare('SELECT * FROM steam_private_v1').bind().first();
  const publish=async(elapsed=0)=>publishLibrary(cfg,send,()=>Date.now()+elapsed);
  return {db,feed,cfg,owner,key,other,call,send,rows,profile,publish,read,post,
    fail:()=>{storeFail=true},newsDown:()=>{newsFail=true},partial:()=>{count=2},next:()=>{appId++}};
};

test('未绑定时没有个人数据，首个有效绑定为指定账号独享，原始密钥、游戏、时长不会明文上云或写入账号',async t=>{
  const {owner,other,call,profile,feed,cfg,rows,publish,read,post}=await create(t);
  assert.equal(await publish(),'updated');
  const p=call(owner),q=call(other);
  assert.equal(await p.read(),null);
  assert.deepEqual(await q.state(),{bound:false,stamp:0});
  const before=await read();
  assert.ok(before.owner===null&&before.payload);
  await p.bind(feed.file);
  assert.ok((await p.state()).bound);
  assert.equal(await q.read(),null);
  assert.deepEqual(await q.state(),{bound:false,stamp:0});
  await assert.rejects(q.bind(feed.file));
  assert.equal((await post(other,{action:'steam-read',id:owner.id})).status,401);
  assert.equal((await post(other,{action:'steam-off',id:owner.id})).status,403);
  const content=await p.read();
  assert.equal(content.games[0].name,secretGame);
  assert.equal(content.games[0].minutes,90);
  assert.equal(content.games[0].news[0].title,'新动态');
  assert.ok(!JSON.stringify(content).includes('demo.invalid'));
  const after=await read();
  assert.equal(after.claim,null);assert.equal(after.owner,owner.id);
  assert.ok(before.wrapped!==after.wrapped);
  assert.deepEqual((await profile(owner,'read')).values,{theme:'light'});
  const log=JSON.stringify([rows,before,after]);
  for(const fragment of [secretGame,feed.content,feed.upload,readInvite(feed.file),cfg.STEAM_API_KEY,
    cfg.STEAM_ID,'"minutes"','新动态','不保留'])assert.ok(!log.includes(fragment));
  for(const [action,req] of rows)if(action==='steam-put')assert.ok(!req.includes(owner.id));
});
test('两个账号同时申请也只绑定一次。过期、损坏、外来文件均不会被接受',async t=>{
  const {call,owner,other,feed}=await create(t);
  assert.throws(()=>readInvite('{"format":"infodiff-account"}'));
  assert.throws(()=>readInvite('x'.repeat(10000)));
  await assert.rejects(call(other).bind((await makeFeed()).file));
  const both=await Promise.allSettled([call(owner).bind(feed.file),call(other).bind(feed.file)]);
  assert.equal(both.filter(x=>x.status==='fulfilled').length,1);
  const stale=await create(t,true);
  await assert.rejects(stale.call(stale.owner).bind(stale.feed.file));
  assert.equal(await stale.publish(),'disabled');
});
test('扫码设备只能读取同号私人库，不能绑定、断开或拿到改密材料。撤销立即阻止后续读取',async t=>{
  const {key,call,owner,feed,send,publish,post}=await create(t);
  const base=origin+'/infodiff/pair.html';
  const pair=pairingAPI(cloudOrigin,send);
  const host=await ownerPair(owner,{key},async()=>true,pair);
  const invite=await createInvitation(base);
  await host.start(invite);
  const phone=await phonePair(readInvitation(invite.url,base),true,pair);
  await phone.claim();
  const peer=await invite.match(await host.state(invite.room));
  await host.approve(peer);
  const k=await makeDeviceKey(),mobile=await phone.open((await phone.receive()).envelope,k);
  const linked=await resumeProfile(mobile.ticket,k);
  await assert.rejects(call(linked).bind(feed.file));
  const claim=await inviteProof(readInvite(feed.file));
  assert.equal((await post(linked,{action:'steam-invite',id:owner.id,claim})).status,403);
  await call(owner).bind(feed.file);
  assert.deepEqual(await call(owner).read(),{waiting:true});
  await publish();
  assert.equal((await call(linked).read()).games[0].minutes,90);
  for(const action of ['steam-key','steam-off'])assert.ok([401,403].includes((await post(linked,{action,id:owner.id})).status));
  await host.reset();
  await assert.rejects(call(linked).read());
  assert.equal((await call(owner).read()).games[0].minutes,90);
});
test('更新凭据与读取权限分离。替换、重复投递和旧响应受时间及密文校验约束',async t=>{
  const {feed,cfg,publish,read,post,owner,call,next}=await create(t);
  await call(owner).bind(feed.file);
  await publish();
  const old=await read();
  const tag=await keyTag(feed.content),input={action:'steam-put',tag,box:old.payload,stamp:old.stamp};
  assert.equal((await post(feed.upload,input)).status,200);
  assert.equal((await post(owner,input)).status,403);
  assert.equal((await post(feed.upload,{action:'steam-read',id:owner.id})).status,401);
  next();await publish(6000);
  assert.equal((await post(feed.upload,input)).status,403);
  assert.equal((await call(owner).read()).games[0].appid,2);
  const current=await read();
  await assert.rejects(openLibrary(cfg.LIBRARY_CONTENT,current.payload,old.stamp));
  await assert.rejects(openLibrary((await makeFeed()).content,current.payload,current.stamp));
  await assert.rejects(sealLibrary(feed.content,{v:1,games:[{appid:1},{appid:1}]},Date.now()));
  assert.equal(await publishLibrary({},()=>assert.fail()),'disabled');
});
test('上游失败、库列表不全、错误密钥都不能冲掉好版本，新闻不可用可单独降级',async t=>{
  const a=await create(t);
  await a.call(a.owner).bind(a.feed.file);
  a.newsDown();await a.publish();
  assert.equal((await a.call(a.owner).read()).games[0].news.length,0);
  const x=(await a.read()).stamp;
  await assert.rejects(publishLibrary({...a.cfg,LIBRARY_CONTENT:(await makeFeed()).content},a.send),never);
  a.partial();await assert.rejects(a.publish(1000),never);
  a.fail();await assert.rejects(a.publish(2000),e=>never(e)&&!e.message.includes(bogusApi));
  assert.equal((await a.read()).stamp,x);
});
test('改密原子更新游戏库密钥封套，拒绝旧客户端静默丢失，主动断开同时停止投递',async t=>{
  const {owner,call,read,profile,feed,publish}=await create(t);
  const view=call(owner);
  await view.bind(feed.file);await publish();
  const next=await unlockProfile(owner.id,freshId());
  const {wrapped}=await read();
  await assert.rejects(profile(owner,'rotate',1,{},next),e=>e.status===409);
  const rewrap=await view.rewrap(next);
  await assert.rejects(profile(owner,'rotate',1,{},next,{from:'Z'.repeat(120),to:rewrap.to}),e=>e.status===409);
  assert.equal((await read()).wrapped,wrapped);
  const a=await profile(owner,'rotate',1,{},next,rewrap);
  assert.equal(a.revision,2);
  await assert.rejects(view.read());
  assert.equal((await call(next).read()).games[0].minutes,90);
  await call(next).disconnect();
  assert.ok(!await read());
  assert.equal(await publish(),'disabled');
  assert.equal(await call(next).read(),null);
});
test('删除账号、切换设备或失效后停止读取。导入旧账号备份不能复活已删除的绑定',async t=>{
  const {owner,call,feed,read,profile,publish}=await create(t);
  await call(owner).bind(feed.file);await publish();
  await assert.rejects(call(owner,()=>false).read());
  let i=0;await assert.rejects(call(owner,()=>++i<3).read());
  await profile(owner,'delete',1);
  assert.ok(!await read());
  await profile(owner,'create',0,{});
  assert.equal(await call(owner).read(),null);
});

test('展示按已知时长和动态筛选，不把未知时长当作没玩过，也不把游戏名当 HTML',()=>{
  const {games}=cleanLibrary({v:1,games:[
    {appid:15,name:'示例 15',minutes:0,last:100},
    {appid:2,name:'<img src=x>',minutes:90,last:200,news:[{title:'<a>更新</a>',date:100}]},
    {appid:3,name:'示例 3',minutes:null,last:0},
  ]});
  const ids=o=>listGames(games,o).map(g=>g.appid);
  assert.deepEqual(ids({}),[2,15,3]);
  assert.deepEqual(ids({sort:'last'}),[2,15,3]);
  assert.deepEqual(ids({filter:'played'}),[2]);
  assert.deepEqual(ids({filter:'new'}),[15]);
  assert.deepEqual(ids({filter:'news'}),[2]);
  assert.deepEqual(ids({query:'更新'}),[2]);
  assert.deepEqual(ids({sort:'name',query:'示例'}),[3,15]);
  const html=entries(games,90);
  assert.doesNotMatch(html,/<img|<a>更新|javascript:|NaN|Infinity/);
  assert.match(html,/&lt;img/);assert.match(html,/时长未知/);
  assert.match(html,/noopener/);assert.match(html,/noreferrer/);
  assert.match(cover(games,1),/上次成功记录/);
  assert.match(cover([],Date.now()),/累计小时<\/dt><dd>—/);
  assert.deepEqual(games.map(g=>g.appid),[15,2,3]);
});

test('旧开关、误拷贝的绑定文件、压缩分卷和专用凭据不能出现在公开发布物',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'steam-private-'));
  t.after(()=>rmSync(dir,{force:true,recursive:true}));
  const feed=await makeFeed();
  const trials=[
    ['steam.json',JSON.stringify({myGames:[{name:secretGame}]})],
    ['Steam-Link.json','{}'],['renamed.txt',feed.file],['renamed.json.gz',gzipSync(feed.file)],
    ['install.sql',installSQL(feed.slot)],['unexpected.txt',feed.upload],['unexpected.txt',feed.content],
  ];
  for(const [name,body] of trials){
    const dst=join(dir,name);
    writeFileSync(dst,body);
    assert.throws(()=>assertPublicSite(dir,{PUBLISH_STEAM_LIBRARY:'true',
      INFODIFF_LIBRARY_UPLOAD:feed.upload,LIBRARY_CONTENT:feed.content}),
      e=>!e.message.includes(feed.upload)&&!e.message.includes(feed.content)&&/阻止发布/.test(e.message));
    rmSync(dst);
  }
  writeFileSync(join(dir,'steam.json'),JSON.stringify({myGames:null}));
  assert.doesNotThrow(()=>assertPublicSite(dir));
});

test('Service Worker 过滤旧商店响应、旧阅读缓存和离线包，保留公开栏目并拒绝损坏内容',async()=>{
  const scope='https://reader.example.org/infodiff/';
  const path='data/steam.json',url=scope+path;
  const raw={myGames:[{name:secretGame,playtime_forever:99}],brief:['本周'],featured:['商店']};
  const safe={...raw,myGames:null};
  const api={URL,Request,Response,Headers,self:{registration:{scope},addEventListener(){}},
    caches:{match:async()=>null},fetch:async()=>Response.json(raw)};
  runInNewContext(readFileSync(new URL('../site/sw.js',import.meta.url),'utf8'),api);
  const input=new Request(url+'?rev=old');
  let saved;
  const cache={put:async(_,value)=>{saved=await value.json()},match:async()=>Response.json(raw)};
  const read=()=>api.content(cache,input,path);
  assert.deepEqual(await (await read()).json(),safe);assert.deepEqual(saved,safe);
  api.fetch=async()=>{throw Error('offline')};
  const hit=await read();assert.equal(hit.headers.get('X-Infodiff-Offline'),'1');
  assert.deepEqual(await hit.json(),safe);
  api.caches.match=async address=>String(address).endsWith('offline.json')
    ?Response.json({cache:'infodiff-rescue-set-'+'1'.repeat(32),at:5}):Response.json(raw);
  cache.match=async()=>null;
  assert.deepEqual(await (await read()).json(),safe);
  api.caches.match=async()=>null;
  api.fetch=async()=>Response.json(raw,{status:503});
  assert.equal((await read()).ok,false);
  api.fetch=async()=>new Response('broken');
  assert.equal((await read()).ok,false);
});

test('未配置、未登记、上传被拒绝与上游中断时不打印底层错误，不调用不需要的接口',async()=>{
  const {upload,content}=await makeFeed();
  const env={LIBRARY_CONTENT:content,LIBRARY_UPLOAD:upload,STEAM_ID:'9'.repeat(17),STEAM_API_KEY:bogusApi};
  let calls=0;
  const empty=async()=>{calls++;return Response.json({ready:false})};
  assert.equal(await publishLibrary({},empty),'disabled');assert.equal(calls,0);
  assert.equal(await publishLibrary(env,empty),'disabled');assert.equal(calls,1);
  for(const phase of [0,1,2,4]){
    const config=phase===0?{...env,LIBRARY_UPLOAD:''}:env;
    const send=async(url,init)=>{
      const action=init.body?JSON.parse(init.body).action:'steam';
      if(phase!==1&&action==='steam-prepare')return Response.json({ready:true});
      if(phase===4&&action==='steam')return Response.json({response:{game_count:0}});
      throw Error(upload+content+bogusApi);
    };
    await assert.rejects(publishLibrary(config,send),e=>e.phase===phase&&never(e)&&
       [upload,content,bogusApi].every(s=>!String(e).includes(s)));
  }
});
