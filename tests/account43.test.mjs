import test from 'node:test';
import assert from 'node:assert/strict';
import {localDB} from '../account-local.mjs';
import {serveAccount} from '../worker/account.js';
import {unlockProfile,accessProof,freshId,displayNumber,unsealProfile,sealProfile,resumeProfile} from '../site/account-crypto.js';
import {api,reconcile,connectProfile} from '../site/account-api.js';
import {cleanProfile,mergeProfiles,counts,guestSnapshot,planCopy} from '../site/account-data.js';
import {makeDeviceKey} from '../site/account-device.js';
const secret='sample-'+freshId();
const origin='https://reader.example.org',service='https://sync.example.org';
const rate={limit:async()=>({success:true})};
function mock(db){
  const env={SYNC_DB:db,SITE_ORIGIN:origin,NEW_RATE:rate,LOGIN_RATE:rate};
  const calls=[];
  const send=async(url,options)=>{
    const request=new Request(url,options);request.headers.set('origin',origin);
    calls.push(options);
    return serveAccount(request,env);
  };
  const call=(lock,action,rev,values,replace)=>api(lock,action,rev,values,replace,service,send);
  return {call,calls,env};
}

test('账号、设备票据和备份彼此隔离，错误口令、版本或用途不能解密',async()=>{
  const id=freshId(),device=await makeDeviceKey(),lock=await unlockProfile(displayNumber(id),secret,device);
  assert.equal(lock.key.extractable,false);assert.equal(lock.auth.extractable,false);
  const proof=await accessProof(lock);
  assert.ok(!JSON.stringify(lock.ticket).includes(proof));
  const resume=await resumeProfile(lock.ticket,device);
  assert.equal(proof,await accessProof(resume));
  await assert.rejects(resumeProfile(lock.ticket,await makeDeviceKey()));
  const data={history:'复习'.repeat(2800)};
  const file=await sealProfile(lock,data,'file',1),again=await sealProfile(resume,data,'file',1);
  assert.notEqual(file,again);
  assert.deepEqual(await unsealProfile(lock,file,'file',1),data);
  const wrong=await unlockProfile(id,secret+'x');
  for(const [key,usage,version] of [[wrong,'file',1],[lock,'cloud',1],[lock,'file',2]])await assert.rejects(unsealProfile(key,file,usage,version));
  await assert.rejects(unlockProfile(id,'too short'));
});

test('只选入指定资料。密钥、连接地址、计划原件、照片、聊天和扩展字段不可夹带',()=>{
  const guest={
    'infodiff-learn-learned':'["dns"]','infodiff-learn-learn-saved':'["topic"]',
    'infodiff-provider':'hidden','infodiff-reader-v1':JSON.stringify({follows:['编程'],foo:'hidden',saved:[
      {title:'a',url:'https://example.net',note:'note',extra:'hidden'},{title:'private',url:'https://example.net/?access_token=hidden'}]}),
    'infodiff-key':'hidden','infodiff-worker':'hidden','infodiff-look':'{"name":"atlas","photo":"hidden","cover":"photo"}',
    'infodiff-career-v1':'hidden','infodiff-wallpaper':'hidden','infodiff-chat':'hidden','infodiff-learn-wrong':'hidden'
  };
  const storage={getItem:k=>guest[k]};
  const all=guestSnapshot(storage);
  assert.doesNotMatch(JSON.stringify(all),/hidden/);
  assert.equal(counts(all).learned,1);assert.equal(counts(all).saved,1);
  assert.equal(counts(all).later,1);
  assert.equal(guestSnapshot(storage,['settings'])['learn-learned'],undefined);
  assert.throws(()=>planCopy('{"area":"unsuitable"}'));
  assert.deepEqual(cleanProfile({bad:'no',provider:'no',worker:'no',key:'no'}),{});
});

test('三方合并传播主动取消的标记，保留两端的新内容和同一文章的两份笔记',()=>{
  const book=note=>JSON.stringify({saved:[{url:'https://example.org/',title:'test',note}],follows:[],feeds:[]});
  const base={'learn-learned':'["a","b"]','reader-v1':book('source')};
  const l={'learn-learned':'["a","b","c"]','reader-v1':book('left')};
  const r={'learn-learned':'["b","d"]','reader-v1':book('right')};
  const next=mergeProfiles(base,l,r);
  assert.deepEqual(JSON.parse(next['learn-learned']).sort(),['b','c','d']);
  const note=JSON.parse(next['reader-v1']).saved[0].note;
  assert.match(note,/left/);assert.match(note,/right/);
  assert.deepEqual(mergeProfiles(next,next,next),next);
});

test('隔离账号服务支持创建、断网重联、并发合并、改口令和删除，数据库没有明文',async t=>{
  const db=await localDB();t.after(()=>db.close());
  const {call,calls,env}=mock(db);
  const id=freshId(),a=await unlockProfile(id,secret),b=await unlockProfile(id,secret);
  const base={'learn-learned':'["phishing"]'};
  assert.equal((await call(a,'create',0,base)).revision,1);
  const first=await call(b,'read',0);assert.deepEqual(first.values,base);
  const device={rev:1,service,values:{...base,'learn-learned':'["phishing","dns"]'},base};
  const left=await reconcile(a,device,call);assert.equal(left.rev,2);
  let changed=false;
  const race=async (lock,action,...args)=>{
    if(!changed&&action==='write'){
      changed=true;await call(a,'write',2,{...left.values,mode:'deep'});
    }
    return call(lock,action,...args);
  };
  const right=await reconcile(b,{...device,values:{...base,'learn-learned':'["phishing","token"]'}},race);
  assert.equal(right.rev,4);
  assert.equal(right.values.mode,'deep');
  assert.deepEqual(JSON.parse(right.values['learn-learned']).sort(),['dns','phishing','token']);
  assert.equal((await reconcile(b,right,call)).rev,4);
  const replacement=await unlockProfile(id,secret+'-new');
  await call(a,'rotate',4,right.values,replacement);
  await assert.rejects(call(a,'read',0),{status:401});
  assert.equal((await call(replacement,'read',0)).revision,5);
  const row=await db.prepare('SELECT * FROM accounts_v1').bind().first();
  assert.ok(!JSON.stringify(row).includes(await accessProof(replacement)));
  for(const s of [secret,'phishing','learn-learned','deep']){
    assert.ok(!JSON.stringify(row).includes(s));
    assert.ok(!calls.some(c=>c.body.includes(s)));
  }
  assert.ok(calls.every(c=>c.credentials==='omit'&&c.cache==='no-store'&&c.redirect==='error'));
  assert.equal((await serveAccount(new Request(service+'/v1/account',{method:'OPTIONS',headers:{Origin:origin}}),env)).status,204);
  assert.equal((await serveAccount(new Request(service+'/v1/account',{method:'POST',headers:{Origin:'https://elsewhere.example.org'}}),env)).status,403);
  const input=new Request(service+'/v1/account',calls[0]);input.headers.set('Origin',origin);
  assert.equal((await serveAccount(input,{...env,LOGIN_RATE:{limit:async()=>({success:false})}})).status,429);
  await assert.rejects(call(replacement,'delete',3),{status:409});
  await call(replacement,'delete',5);
  await assert.rejects(call(replacement,'read',0),{status:401});
  assert.equal((await db.prepare('SELECT used FROM account_quota').bind().first()).used,0);
});

test('首次连接响应超时时只查一次已加密的副本，绝不盲目重复注册',async t=>{
  const db=await localDB();t.after(()=>db.close());
  const {call}=mock(db);
  const lock=await unlockProfile(freshId(),secret);
  const local={service,rev:0,values:{'learn-learned':'["dns"]'}};
  const ops=[];
  const interrupted=async(key,action,...args)=>{
    ops.push(action);
    const done=await call(key,action,...args);
    if(action==='create')throw Object.assign(Error('超时'),{status:503});
    return done;
  };
  const joined=await connectProfile(lock,local,interrupted);
  assert.deepEqual(ops,['create','read']);
  assert.deepEqual(joined.base,local.values);assert.equal(joined.rev,1);
  for(const status of [400,401,403,413,429,507]){
    const calls=[];
    await assert.rejects(connectProfile(lock,local,async(key,action)=>{
      calls.push(action);throw Object.assign(Error('拒绝'),{status});
    }),{status});
    assert.deepEqual(calls,['create']);
  }
});

test('首次连接回包丢失后可安全重试，核对原账号并合并，不覆盖他端已写入的进度',async t=>{
  const db=await localDB();t.after(()=>db.close());
  const {call}=mock(db);
  const id=freshId(),lock=await unlockProfile(id,secret);
  const local={service,rev:0,values:{'learn-learned':'["dns"]'}};
  const lost=async(...args)=>{
    await call(...args);
    throw Object.assign(Error('未收到确认'),{status:503});
  };
  await assert.rejects(connectProfile(lock,local,lost),{status:503});
  assert.equal(local.rev,0);
  await call(lock,'write',1,{'learn-learned':'["dns","phishing"]'});
  const other=await unlockProfile(id,secret+'-mistyped');
  await assert.rejects(connectProfile(other,local,call),{status:401});
  const retried=await connectProfile(lock,{...local,values:{'learn-learned':'["dns","git"]'}},call);
  assert.equal(retried.rev,2);
  const done=await reconcile(lock,retried,call);
  assert.equal(done.rev,3);
  assert.deepEqual(JSON.parse((await call(lock,'read',0)).values['learn-learned']).sort(),['dns','git','phishing']);
});

import {backup,readFile,openFile,reconcileFile} from '../site/account-file.js';
import {bindProfile,fields} from '../site/account-scope.js?v=53';
import {readList,readLearning,writeLearning,journal} from '../site/study-log.js?v=53';
import {prefs} from '../site/ui.js?v=53';
import {readFileSync} from 'node:fs';
import {newLock,pack} from '../site/plan-store.js';
import {endpoint} from '../site/account-config.js';

test('登录后收藏、已学和推荐使用当前账号，没有记录时也不回落到游客旧键',async t=>{
  const old=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  const guest=new Map([
    ['infodiff-learn-learn-saved','["phishing"]'],['infodiff-theme','light'],
    ['infodiff-learn-learned','["guest"]'],['infodiff-learn-recommendation','"rotate"']
  ]);
  const store={getItem:k=>guest.get(k)??null,setItem:(k,v)=>guest.set(k,v)};
  Object.defineProperty(globalThis,'localStorage',{value:store,configurable:true});
  t.after(()=>{bindProfile(null);if(old)Object.defineProperty(globalThis,'localStorage',old);else delete globalThis.localStorage});
  assert.equal(readLearning('recommendation'),'rotate');
  assert.deepEqual(readList('saved'),['phishing']);
  const data={};
  bindProfile({get:k=>data[k],set(k,v){data[k]=v;return true}});
  assert.deepEqual(readList('saved'),[]);assert.deepEqual(readList('learned'),[]);
  assert.equal(prefs.get('theme','system'),'system');
  assert.ok(writeLearning('learned',['agent']));
  assert.ok(writeLearning('recommendation','rotate'));
  assert.ok(prefs.set('theme','dark'));
  assert.equal(guest.get('infodiff-theme'),'light');
  assert.equal(guest.get('infodiff-learn-learned'),'["guest"]');
  const snap=guestSnapshot(store);
  assert.equal(snap['learn-recommendation'],'"rotate"');
  assert.equal(cleanProfile(data)['learn-recommendation'],'"rotate"');
  assert.deepEqual(JSON.parse(mergeProfiles({},snap,data)['learn-learned']),['agent','guest']);
  bindProfile(null);assert.deepEqual(readList('learned'),['guest']);
});

test('长期练习、路径、旧小测与草稿跨设备合并后仍可阅读，重复导入不增计',t=>{
  const first={uid:'w1',week:125,at:75000000000,ids:['a','b'],answers:[2,null],submitted:false};
  const second={...first,at:first.at+10,answers:[2,3],submitted:true};
  const rows=Array.from({length:3500},(_,i)=>({uid:'p-'+i,week:126,at:80000000000+i,ids:['a'],answers:[i%4],submitted:true,practice:true}));
  const a=cleanProfile({'learn-quiz':JSON.stringify(first),'learn-days':'{"120":{"concept":"a","question":"q"}}','learn-viewed':'{"a":120}'});
  const b=cleanProfile({'learn-history':JSON.stringify([second,...rows]),'learn-quiz':'{"week":140,"score":3,"total":5}','learn-viewed':'{"a":125,"b":121}'});
  const data=mergeProfiles({},a,b);
  assert.equal(counts(data).sessions,3502);assert.equal(JSON.parse(data['learn-viewed']).a,125);
  assert.equal(counts(mergeProfiles({},a,mergeProfiles({},b,data))).sessions,3502);
  bindProfile({get:k=>data[k]});t.after(()=>bindProfile(null));
  assert.equal(journal().length,3502);assert.equal(journal()[0].submitted,true);
  assert.deepEqual(journal()[0].answers,[2,3]);
  assert.equal(journal().at(-1).score,3);
});

test('私人计划只接受独立导出的密文，普通账号迁移不会携带原件或问答凭据',async()=>{
  const plan=await pack({area:'sample-place',notes:'private note'},await newLock(secret+'-plan'));
  assert.equal(planCopy(plan),plan);
  assert.throws(()=>planCopy(JSON.stringify({...JSON.parse(plan),plain:'unsafe'})));
  const profile=cleanProfile({'plan-copy':plan,'reader-v1':JSON.stringify({saved:[
    {url:'https://public.example.org/post',title:'ok'},
    ...['?client_secret=test','?%74oken=demo','#access_token=bad','#/cb?authorization=demo','?X-Amz-Signature=bad'].map(x=>({url:'https://public.example.org/'+x,title:'should-be-filtered'}))
  ]})});
  assert.equal(counts(profile).later,1);
  assert.doesNotMatch(JSON.stringify(profile),/should-be-filtered|sample-place|private note/);
  assert.ok(!fields.some(k=>/plan|credential|token|wallpaper|vault|chat/.test(k)));
  const lock=await unlockProfile(freshId(),secret),file=await backup(lock,profile);
  assert.ok(!file.includes(plan));
  assert.deepEqual(await openFile(lock,await readFile(new Blob([file]))),profile);
  const other=await unlockProfile(freshId(),secret);
  await assert.rejects(openFile(other,JSON.parse(file)),/其他账号/);
  await assert.rejects(readFile(new Blob([plan])),/加密账号文件/);
});

function fakeHandle(raw){
  const f={raw,writes:0,aborts:0,permission:'granted',getFile:async()=>new Blob([f.raw]),queryPermission:async()=>f.permission,
    async createWritable({mode}){
      assert.equal(mode,'exclusive');
      let next;
      return {write:async value=>{next=value;f.onwrite?.()},abort:async()=>{f.aborts++},close:async()=>{f.raw=next;f.writes++}};
    }};
  return f;
}
test('共用文件只写已授权同账号，拒绝旧文件、并发替换和退出后写入',async()=>{
  const lock=await unlockProfile(freshId(),secret);
  const init={'learn-learned':'["a"]'},original=await backup(lock,init),file=fakeHandle(original);
  const first=await reconcileFile(lock,{values:init,base:{}},file,true);
  assert.equal(file.writes,0);
  const second=await reconcileFile(lock,{...first,values:{'learn-learned':'["a","b"]'}},file);
  assert.equal(file.writes,1);assert.ok(!file.raw.includes('learn-learned'));
  const parallel=await reconcileFile(lock,{...first,values:{'learn-learned':'["c"]'}},file);
  assert.deepEqual(JSON.parse(parallel.values['learn-learned']).sort(),['b','c']);
  const latest=file.raw;
  file.raw=original;
  await assert.rejects(reconcileFile(lock,second,file),/停止写入/);
  file.raw='{"unrelated":"keep"}';
  await assert.rejects(reconcileFile(lock,second,file));
  file.raw=latest;
  const update={...parallel,values:{...parallel.values,theme:'dark'}};
  file.permission='denied';
  await assert.rejects(reconcileFile(lock,update,file),/授权/);
  file.permission='granted';
  await assert.rejects(reconcileFile(lock,update,file,false,async()=>false),/停止写入/);
  file.onwrite=()=>{file.raw=original};
  await assert.rejects(reconcileFile(lock,update,file),/停止写入/);
  assert.equal(file.raw,original);assert.equal(file.aborts,2);assert.equal(file.writes,2);
});

test('账号请求只走本站绑定的 HTTPS 地址或本机共享服务，网址参数不能指定目的地',async t=>{
  const previous=Object.getOwnPropertyDescriptor(globalThis,'location');
  t.after(()=>{
    if(previous)Object.defineProperty(globalThis,'location',previous);
    else delete globalThis.location;
  });
  const {cloudOrigin}=await import('../site/account-config.js');
  const page=readFileSync(new URL('../site/account.html',import.meta.url),'utf8');
  if(cloudOrigin)assert.match(cloudOrigin,/^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)+$/);
  assert.equal(page.match(/connect-src ([^;]+);/)?.[1],"'self'"+(cloudOrigin?' '+cloudOrigin:''));
  const root='https://wuge1481.github.io';
  const fixture=[
    [root+'/infodiff/',cloudOrigin],
    [root+'/infodiff/account.html?endpoint=https://other.invalid#learn',cloudOrigin],
    [root+'/another/',''],[root+'/infodiff-copy/',''],
    ['https://fork.example.org/infodiff/',''],['http://wuge1481.github.io/infodiff/',''],
    ['http://127.0.0.1:8794/account.html','http://127.0.0.1:8794'],
    ['http://127.0.0.1:8795/',''],['http://localhost:8794/','']
  ];
  for(const [index,[address,expected]] of fixture.entries()){
    Object.defineProperty(globalThis,'location',{value:new URL(address),configurable:true});
    const config=await import('../site/account-config.js?case='+index);
    assert.equal(config.endpoint,expected,address);
  }
});

test('部署入口与账号服务隔离，不缓存 POST，拒绝错误来源、额外字段与超限请求',async t=>{
  const page=readFileSync(new URL('../site/account.html',import.meta.url),'utf8');
  const sw=readFileSync(new URL('../site/sw.js',import.meta.url),'utf8');
  assert.equal(endpoint,'');
  assert.match(page,/default-src 'none'/);assert.match(page,/form-action 'none'/);
  assert.doesNotMatch(page,/unsafe-inline|unsafe-eval|https:\s|\son\w+=|<iframe|<script[^>]*src="https:/i);
  assert.match(sw,/request\.method!=='GET'/);
  const db=await localDB();t.after(()=>db.close());
  const {env}=mock(db);
  const headers={Origin:origin,'Content-Type':'application/json',Authorization:'Bearer '+'a'.repeat(43)};
  const body={id:freshId(),action:'create',revision:0,box:'A'.repeat(50)};
  const send=(params,overrides={},more='')=>serveAccount(new Request(service+'/v1/account'+more,{method:'POST',headers,body:JSON.stringify(params)}),{...env,...overrides});
  assert.equal((await send({...body,notes:'ignored'})).status,400);
  assert.equal((await send({...body,box:'B'.repeat(1451800)})).status,400);
  assert.equal((await send(body,{LOGIN_RATE:undefined})).status,503);
  assert.equal((await send(body,{NEW_RATE:{limit:async()=>({success:false})}})).status,429);
  assert.equal((await send(body,{},'?test=1')).status,403);
  const created=await send(body);
  assert.equal(created.status,201);assert.equal(created.headers.get('cache-control'),'no-store');
  assert.equal(created.headers.get('access-control-allow-origin'),origin);
  assert.equal((await send(body)).status,409);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM accounts_v1').bind().first()).n,1);
});

import gateway from '../worker/account-pages/public/_worker.js';

test('正式 Pages 入口只转发指定网站的账号请求，预览和其他路径不访问私有服务',async t=>{
  const json=name=>JSON.parse(readFileSync(new URL('../worker/'+name,import.meta.url),'utf8'));
  const worker=json('account.example.json'),pages=json('account-pages/wrangler.jsonc');
  const {vars,services}=pages.env.production;
  assert.equal(worker.workers_dev,false);assert.equal(worker.preview_urls,false);
  assert.equal(worker.observability.enabled,false);
  assert.equal(vars.SITE_ORIGIN,worker.vars.SITE_ORIGIN);
  assert.equal(vars.PUBLIC_ORIGIN,'https://'+pages.name+'.pages.dev');
  assert.equal((await import('../site/account-config.js')).cloudOrigin,vars.PUBLIC_ORIGIN);
  assert.deepEqual(services,[{binding:'PROFILES',service:worker.name}]);
  assert.equal(pages.env.preview,undefined);
  const db=await localDB();t.after(()=>db.close());
  let calls=0;
  const env={...vars,PROFILES:{fetch:r=>{
    calls++;
    return serveAccount(r,{...mock(db).env,SITE_ORIGIN:vars.SITE_ORIGIN});
  }}};
  const account=vars.PUBLIC_ORIGIN+'/v1/account';
  const make=(url=account,method='OPTIONS',from=vars.SITE_ORIGIN)=>
    new Request(url,{method,headers:{Origin:from}});
  for(const req of [make(account+'?to=somewhere'),make(account+'/'),make(vars.PUBLIC_ORIGIN+'/'),
    make(account,'GET'),make(account,'POST','https://other.invalid'),make(account.replace('://','://preview.'))]){
    const response=await gateway.fetch(req,env);
    assert.equal(response.status,403);assert.equal(response.headers.get('Cache-Control'),'no-store');
    assert.equal(response.headers.get('Access-Control-Allow-Origin'),null);
  }
  assert.equal((await gateway.fetch(make(),{})).status,403);
  assert.equal((await gateway.fetch(make(),vars)).status,503);
  assert.equal(calls,0);
  const pre=await gateway.fetch(make(),env);
  assert.equal(pre.status,204);assert.equal(pre.headers.get('Access-Control-Allow-Origin'),vars.SITE_ORIGIN);
  const send=(url,options)=>gateway.fetch(new Request(url,{...options,
    headers:{...options.headers,Origin:vars.SITE_ORIGIN}}),env);
  const lock=await unlockProfile(freshId(),secret);
  const call=(action,revision,values)=>api(lock,action,revision,values,null,vars.PUBLIC_ORIGIN,send);
  const values={'learn-learned':'["dns"]'};
  assert.equal((await call('create',0,values)).revision,1);
  assert.deepEqual((await call('read',0)).values,values);
  assert.equal((await call('delete',1)).revision,0);
  assert.equal(calls,4);
});

import {loginRead,temporaryFailure,acceptReceipt} from '../site/account-api.js';
import {syncLabel} from '../site/account-scope.js?v=53';

test('弱网登录只重试一次只读检查，认证失败、限流或超出容量不重试',async()=>{
  const sentinel={},events=[];
  const attempt=async(key,action,rev)=>{
    assert.equal(key,sentinel);
    events.push([action,rev]);
    if(events.length===1)throw Object.assign(Error(),{status:503});
    return {revision:rev};
  };
  assert.deepEqual(await loginRead(sentinel,5,attempt),{revision:5});
  assert.deepEqual(events,[['read',5],['read',5]]);
  for(const status of [400,401,403,409,413,429,507]){
    let calls=0;
    const fn=async()=>{calls++;throw Object.assign(Error(),{status})};
    await assert.rejects(loginRead(sentinel,3,fn),{status});
    assert.equal(calls,1);
    assert.equal(temporaryFailure({status}),false);
  }
  for(const status of [408,500,502,503,504,522,524])assert.ok(temporaryFailure({status}));
});

test('只有本机已保存且云端已核对时才显示已同步',()=>{
  const s={service:true,local:true,checked:100};
  assert.equal(syncLabel(s),'已同步');
  for(const [fields,label] of [
    [{local:false},'保存中'],[{warning:'失败'},'本机未保存'],[{pending:true},'已存本机'],
    [{pending:true,busy:true},'同步中'],[{cloudError:'离线'},'待核对'],[{checked:0},'待核对'],
    [{paused:true},'已暂停'],[{service:false},'本机加密'],[{service:false,file:true},'文件已同步']
  ])assert.equal(syncLabel({...s,...fields}),label);
});

test('写入回执丢失后只读核对，期间本机新增和撤销都保留，其他标签的新基线不覆盖',async t=>{
  const db=await localDB();t.after(()=>db.close());
  const {call}=mock(db),lock=await unlockProfile(freshId(),secret);
  const base={'learn-learned':'["a"]'};
  await call(lock,'create',0,base);
  const sent={serial:'s1',service,rev:1,base,values:{'learn-learned':'["a","b"]'}};
  const newer={...sent,serial:'s2',values:{'learn-learned':'["a","c"]'}};
  const events=[];
  const receipt=await reconcile(lock,sent,async(key,action,...args)=>{
    events.push(action);
    const result=await call(key,action,...args);
    if(action==='write')throw Object.assign(Error('超时'),{status:503});
    return result;
  });
  assert.deepEqual(events,['read','write','read']);
  assert.equal(receipt.rev,2);
  const next=acceptReceipt(sent,newer,receipt);
  assert.deepEqual(next.values,newer.values);
  assert.equal(next.serial,'s2');assert.deepEqual(next.base,sent.values);
  assert.equal(acceptReceipt(sent,{...newer,rev:3},receipt),null);
  assert.equal(acceptReceipt(sent,{...newer,service:''},receipt),null);
  assert.equal(acceptReceipt(sent,{...newer,base:{}},receipt),null);
  assert.equal((await reconcile(lock,next,call)).rev,3);
  assert.deepEqual((await call(lock,'read',0)).values,newer.values);
  const unchanged={...sent,rev:3,base:newer.values};
  let writes=0;
  await assert.rejects(reconcile(lock,unchanged,(key,action,...args)=>{
    if(action!=='write')return call(key,action,...args);
    writes++;throw Object.assign(Error('未送达'),{status:503});
  }),{status:503});
  assert.equal(writes,1);
  assert.deepEqual((await call(lock,'read',0)).values,newer.values);
});
