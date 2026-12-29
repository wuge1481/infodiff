import test from 'node:test';
import assert from 'node:assert/strict';
import {localDB} from '../account-local.mjs';
import {serveAccount} from '../worker/account.js';
import {freshId,unlockProfile,accessProof,resumeProfile,unsealProfile} from '../site/account-crypto.js';
import {makeDeviceKey} from '../site/account-device.js';
import {api} from '../site/account-api.js';
import {newScreen,readScreen,scanScreen} from '../site/account-screen.js';
import {createInvitation,readInvitation,phonePair,ownerPair,pairingAPI,leavePair} from '../site/account-pair.js';

const origin='https://reader.example.org',service='https://sync.example.org',base=origin+'/infodiff/pair.html';
const rate={limit:async()=>({success:true})};
const withStatus=status=>e=>e?.status===status;
const ownerPass='qr-test-'+freshId();
async function fixture(t){
  const db=await localDB();t.after(()=>db.close());
  const env={SYNC_DB:db,SITE_ORIGIN:origin,NEW_RATE:rate,LOGIN_RATE:rate};
  const sent=[];
  const send=async(url,opts)=>{
    assert.equal(url,service+'/v1/account');assert.equal(opts.credentials,'omit');
    assert.equal(opts.referrerPolicy,'no-referrer');assert.equal(opts.cache,'no-store');
    sent.push(opts.body);
    const req=new Request(url,opts);req.headers.set('Origin',origin);
    const response=await serveAccount(req,env);
    assert.equal(response.headers.get('Cache-Control'),'no-store');
    return response;
  };
  const direct=(lock,action,rev=0,values,next)=>api(lock,action,rev,values,next,service,send);
  const pair=pairingAPI(service,send);
  const key=await makeDeviceKey(),id=freshId();
  const first=await unlockProfile(id,ownerPass,key);
  const owner=await resumeProfile(first.ticket,key);
  const values={theme:'dark','learn-learned':'["phishing"]'};
  await direct(owner,'create',0,values);
  let valid=true;
  const host=await ownerPair(owner,{key},async()=>valid,pair);
  const start=async()=>{
    const invite=await createInvitation(base);
    const {remaining}=await host.start(invite);
    assert.ok(remaining>0&&remaining<=180000);
    return invite;
  };
  const phone=(invite,trust=false)=>phonePair(readInvitation(invite.url,base),trust,pair);
  const accept=async(invite,mobile)=>{
    await mobile.claim();
    const state=await host.state(invite.room);
    const peer=await invite.match(state);
    assert.match(peer.code,/^\d{6}$/);
    assert.equal(peer.code,mobile.code);
    assert.equal((await mobile.receive()).envelope,null);
    await host.approve(peer);
    return (await mobile.receive()).envelope;
  };
  return {env,host,owner,key,id,start,phone,direct,accept,pair,db,values,sent,invalidate:()=>{valid=false}};
}

test('扫码接续只授予本设备读写权限，旧账号与设备票据可继续解密，撤销只影响所选设备',async t=>{
  const {owner,host,id,start,phone,accept,pair,direct,db,values,sent}=await fixture(t);
  const invite=await start(),mobile=await phone(invite,true);
  assert.ok(!invite.url.includes(id)&&!invite.url.includes(ownerPass));
  const nonce=readInvitation(invite.url,base).nonce;
  const envelope=await accept(invite,mobile);
  assert.equal(envelope.length,102);
  const localKey=await makeDeviceKey();
  const temp=await mobile.open(envelope,localKey);
  const linked=await resumeProfile(temp.ticket,localKey);
  assert.equal(linked.id,id);assert.ok(linked.linked);
  assert.equal(linked.key.extractable,false);assert.equal(linked.auth.extractable,false);
  assert.notEqual(await accessProof(linked),await accessProof(owner));
  assert.ok(!JSON.stringify(linked.ticket).includes(await accessProof(linked)));
  await assert.rejects(resumeProfile(temp.ticket,await makeDeviceKey()));
  await assert.rejects(resumeProfile({...temp.ticket,expires:temp.ticket.expires+1},localKey));
  assert.deepEqual((await direct(linked,'read')).values,values);
  await direct(linked,'write',1,{...values,theme:'light'});
  assert.equal((await direct(owner,'read')).values.theme,'light');
  await assert.rejects(direct(linked,'delete',2),withStatus(401));
  await assert.rejects(direct(linked,'rotate',2,values,linked),withStatus(401));
  await assert.rejects(pair('pair-list',{id},await accessProof(linked)),withStatus(401));
  await assert.rejects(ownerPair(linked,{key:localKey},async()=>true,pair));
  const devices=await host.list();
  assert.equal(devices.length,1);assert.equal(devices[0].expires-devices[0].created,30*86400000);
  assert.equal((await host.state(invite.room)).connected,true);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM login_pairs_v1').bind().first()).n,0);
  await assert.rejects(mobile.receive(),withStatus(410));
  const second=await start(),other=await phone(second);
  const sibling=await other.open(await accept(second,other),await makeDeviceKey());
  const list=await host.list();assert.equal(list.length,2);
  const recent=list.find(d=>d.room===second.room);
  assert.equal(recent.expires-recent.created,86400000);
  await host.revoke(invite.room);
  await assert.rejects(direct(linked,'read'),withStatus(401));
  await assert.rejects(direct(linked,'write',2,values),withStatus(401));
  assert.equal((await direct(sibling,'read')).revision,2);
  await leavePair(sibling,pair);assert.deepEqual(await host.list(),[]);
  assert.equal((await direct(owner,'read')).revision,2);
  for(const body of sent)for(const privateText of [nonce,ownerPass,'phishing','learn-learned',await accessProof(owner)])
    assert.ok(!body.includes(privateText));
});

test('两个扫码请求只有一台可领取，取消、拒绝和刷新二维码会终止旧请求',async t=>{
  const {start,phone,host,db}=await fixture(t);
  const first=await start();
  const phones=await Promise.all([phone(first),phone(first)]);
  const both=await Promise.allSettled(phones.map(p=>p.claim()));
  assert.equal(both.filter(r=>r.status==='fulfilled').length,1);
  const winner=phones[both.findIndex(r=>r.status==='fulfilled')];
  await winner.claim();
  const state=await host.state(first.room);
  assert.equal((await first.match(state)).code,winner.code);
  await assert.rejects(first.match({...state,trust:!state.trust}));
  await winner.decline();
  await assert.rejects(host.approve(await first.match(state)),withStatus(410));
  const next=await start(),user=await phone(next);
  await user.claim();await host.cancel(next.room);
  await assert.rejects(user.receive(),withStatus(410));
  const prev=await start(),before=await phone(prev);
  const now=await start();
  await assert.rejects(before.claim(),withStatus(410));
  const last=await phone(now);await last.claim();
  await db.prepare('UPDATE login_pairs_v1 SET expires=? WHERE room=?').bind(Date.now()-1,now.room).run();
  await assert.rejects(last.receive(),withStatus(410));
  await assert.rejects(host.state(now.room),withStatus(410));
  assert.deepEqual(await host.list(),[]);
});

test('未领取的批准可撤回，已领取回执重试不续期，改口令清除其他设备和待确认二维码',async t=>{
  const {start,host,phone,accept,direct,id,owner,values}=await fixture(t);
  const first=await start(),a=await phone(first);
  const sealed=await accept(first,a);
  assert.deepEqual(await host.list(),[]);
  await host.cancel(first.room);
  await assert.rejects(a.open(sealed,await makeDeviceKey()),withStatus(410));
  const other=await start(),b=await phone(other),granted=await accept(other,b);
  await assert.rejects(a.open(granted,await makeDeviceKey()));
  const lock=await b.open(granted,await makeDeviceKey());
  const same=await b.open(granted,await makeDeviceKey());
  assert.equal(same.ticket.expires,lock.ticket.expires);assert.equal((await host.list()).length,1);
  const pending=await start(),c=await phone(pending);
  await c.claim();
  const replacement=await unlockProfile(id,ownerPass+'new');
  await direct(owner,'rotate',1,values,replacement);
  await assert.rejects(c.receive(),withStatus(410));
  await assert.rejects(direct(lock,'read'),withStatus(401));
  assert.deepEqual((await direct(replacement,'read')).values,values);
});

test('只接受本网站的精确配对网址，旧页面退出后无法授权，用户可照常使用口令',async t=>{
  const {host,owner,start,phone,invalidate,direct,values}=await fixture(t);
  const offer=await start();
  for(const link of [offer.url.replace(origin,origin+'.invalid'),offer.url.replace('pair.html','account.html'),
    offer.url.replace('#','?foo=1#'),offer.url+'/',base+'#1.short','javascript:noop'])assert.throws(()=>readInvitation(link,base));
  const mobile=await phone(offer);await mobile.claim();
  const peer=await offer.match(await host.state(offer.room));
  invalidate();await assert.rejects(host.approve(peer));
  assert.equal((await mobile.receive()).envelope,null);
  assert.deepEqual((await direct(owner,'read')).values,values);
});

test('已批准但失效的二维码不能领取，设备到期不能读取、更新或续期',async t=>{
  const {start,host,phone,db,direct,accept,owner,values}=await fixture(t);
  const invite=await start(),p=await phone(invite);
  const sealed=await accept(invite,p);
  const expire=async(table,room)=>db.prepare('UPDATE '+table+' SET expires=? WHERE room=?').bind(Date.now()-1,room).run();
  await expire('login_pairs_v1',invite.room);
  await assert.rejects(p.open(sealed,await makeDeviceKey()),withStatus(410));
  assert.deepEqual(await host.list(),[]);
  const next=await start(),mobile=await phone(next,true);
  const box=await accept(next,mobile),lock=await mobile.open(box,await makeDeviceKey());
  await expire('login_devices_v1',next.room);
  await assert.rejects(direct(lock,'read'),withStatus(401));
  await assert.rejects(direct(lock,'write',1,values),withStatus(401));
  await assert.rejects(mobile.open(box,await makeDeviceKey()),withStatus(410));
  assert.deepEqual(await host.list(),[]);
  assert.equal((await direct(owner,'read')).revision,1);
  await start();
  const stale=await db.prepare('SELECT 1 FROM login_devices_v1 WHERE room=?').bind(next.room).first();
  assert.equal(stale,null);
});

test('口令登录可移除单台扫码设备，删除账号同时清除所有授权和待确认请求',async t=>{
  const {start,host,phone,db,direct,accept,owner,values}=await fixture(t);
  const linked=[];
  for(let n=0;n<8;n++){
    const invite=await start(),p=await phone(invite,n===0);
    linked.push(await p.open(await accept(invite,p),await makeDeviceKey()));
  }
  await assert.rejects(start(),withStatus(409));
  assert.equal((await host.list()).length,8);
  await host.revoke(linked[1].ticket.room);
  const pending=await start(),p=await phone(pending);
  await p.claim();
  assert.deepEqual((await direct(linked[0],'read')).values,values);
  await direct(owner,'delete',1);
  await assert.rejects(direct(linked[0],'read'),withStatus(401));
  await assert.rejects(p.receive(),withStatus(410));
  for(const table of ['accounts_v1','login_pairs_v1','login_devices_v1']){
    const row=await db.prepare('SELECT count(*) AS n FROM '+table).bind().first();
    assert.equal(row.n,0);
  }
  assert.equal((await db.prepare('SELECT used FROM account_quota').bind().first()).used,0);
});

test('配对请求字段、发码限流和设备身份相互隔离',async t=>{
  const {start,host,env,owner,id,phone,accept,pair,direct}=await fixture(t);
  const proof=await accessProof(owner);
  const invite=await start(),p=await phone(invite);
  await assert.rejects(pair('pair-list',{id,unexpected:true},proof),withStatus(400));
  await assert.rejects(pair('pair-claim',{room:invite.room,phone:1,receipt:'',trust:true},proof),withStatus(400));
  await assert.rejects(pair('pair-decline',{room:invite.room,more:'x'.repeat(1100)},proof),withStatus(400));
  const box=await accept(invite,p);
  const linked=await p.open(box,await makeDeviceKey());
  const only=await accessProof(linked);
  for(const action of ['pair-start','pair-state','pair-approve','pair-revoke','pair-cancel']){
    await assert.rejects(pair(action,{id,room:invite.room},only),withStatus(401));
  }
  const sibling=await start(),other=await phone(sibling);
  const lock=await other.open(await accept(sibling,other),await makeDeviceKey());
  await pair('pair-leave',{id,room:sibling.room},only);
  assert.equal((await direct(lock,'read')).revision,1);
  env.NEW_RATE={limit:async()=>({success:false})};
  await assert.rejects(start(),withStatus(429));
  assert.equal((await host.list()).length,2);
});

test('升级旧版数据库仅增加配对表、索引和触发器，原账号密文和配额保持不变',async()=>{
  const {readFile}=await import('node:fs/promises');
  const {DatabaseSync}=await import('node:sqlite');
  const schema=await readFile(new URL('../worker/account.sql',import.meta.url),'utf8');
  const i=schema.indexOf('-- v46.');
  assert.ok(i>0);
  const db=new DatabaseSync(':memory:');
  try{
    db.exec(schema.slice(0,i));
    const id=freshId(),box='x'.repeat(50);
    db.prepare('INSERT INTO accounts_v1(id,proof,rev,box) VALUES(?,?,?,?)').run(id,'a'.repeat(64),17,box);
    const original=db.prepare('SELECT * FROM accounts_v1').all(),quota=db.prepare('SELECT * FROM account_quota').all();
    db.exec(schema.slice(i));db.exec(schema);
    assert.deepEqual(db.prepare('SELECT * FROM accounts_v1').all(),original);
    assert.deepEqual(db.prepare('SELECT * FROM account_quota').all(),quota);
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
    assert.deepEqual(db.prepare('SELECT * FROM login_devices_v1').all(),[]);
    assert.deepEqual(db.prepare('SELECT * FROM login_pairs_v1').all(),[]);
  }finally{db.close()}
});

test('同一手机标签页可打开新的扫码链接，每个片段只取一次，进入页面不自动申请登录',async()=>{
  const {readFile}=await import('node:fs/promises');
  const {runInNewContext}=await import('node:vm');
  const script=await readFile(new URL('../site/pair-entry.js',import.meta.url),'utf8');
  const window=new EventTarget(),location=new URL(base+'#one');
  const history={replaceState(_data,_title,path){
    assert.equal(path,'/infodiff/pair.html');
    location.href=new URL(path,base).href;
  }};
  window.top=window.self=window;
  runInNewContext(script,{window,location,history,Event});
  assert.equal(location.href,base);
  assert.equal(window.takeScanURL(),base+'#one');
  assert.equal(window.takeScanURL(),'');
  let link;
  window.addEventListener('infodiff-pair-scan',()=>{link=window.takeScanURL()});
  location.hash='two';window.dispatchEvent(new Event('hashchange'));
  assert.equal(link,base+'#two');
  assert.equal(location.href,base);
  assert.equal(window.takeScanURL(),'');
  const html=await readFile(new URL('../site/pair.html',import.meta.url),'utf8');
  assert.ok(html.indexOf('./pair-entry.js')<html.indexOf('./pair-phone.js'));
  assert.match(html,/name="referrer" content="no-referrer"/);
  assert.match(html,/connect-src 'self' https:\/\/infodiff-sync\.pages\.dev;/);
  assert.doesNotMatch(html,/<(?:script|img|link)\b[^>]+(?:src|href)="https?:/i);
});

test('扫码请求遇到临时中断可重试，取消后不再通过网络领取授权',async()=>{
  let sent=0;
  const request=pairingAPI(service,async()=>{sent++;throw Error('unexpected call')});
  const signal=AbortSignal.abort(),receipt='x'.repeat(43);
  await assert.rejects(request('pair-receive',{room:freshId()},receipt,{signal}),e=>e.name==='AbortError');
  assert.equal(sent,0);
  const interrupted=pairingAPI(service,async(url,opts)=>{
    assert.equal(url,service+'/v1/account');
    assert.equal(opts.credentials,'omit');assert.equal(opts.redirect,'error');
    assert.equal(opts.cache,'no-store');assert.equal(opts.referrerPolicy,'no-referrer');
    throw Error('interrupted');
  });
  await assert.rejects(interrupted('pair-receive',{room:freshId()},receipt),withStatus(503));
});

test('扫码票据与旧版口令票据分开存放，优先使用浏览器内的新登录',async t=>{
  const {loginSlots,storedLogin}=await import('../site/account-scope.js');
  const setStore=(name,entries)=>{
    const saved=Object.getOwnPropertyDescriptor(globalThis,name);
    const map=new Map(entries);
    Object.defineProperty(globalThis,name,{configurable:true,value:{getItem:key=>map.get(key)??null}});
    t.after(()=>{if(saved)Object.defineProperty(globalThis,name,saved);else delete globalThis[name]});
    return map;
  };
  assert.notEqual(loginSlots.paired,loginSlots.owner);
  const tab=setStore('sessionStorage',[[loginSlots.owner,'stale']]);
  const trusted=setStore('localStorage',[[loginSlots.paired,'mobile']]);
  assert.equal(storedLogin().raw,'mobile');
  assert.equal(trusted.has('infodiff-account-active'),false);
  trusted.clear();
  assert.equal(storedLogin().raw,'stale');
  tab.clear();
  assert.equal(storedLogin(),null);
});

const screenBase=origin+'/infodiff/screen.html';
const openScreen=async(f,trust=false)=>{
  const pc=await newScreen(trust,f.pair,screenBase);
  const {remaining}=await pc.start();
  assert.ok(remaining>0&&remaining<=180000);
  const scan=(lock=f.owner,key=f.key,check=async()=>true)=>scanScreen(
    readScreen(pc.url,screenBase),lock,{key},check,f.pair);
  const match=async mobile=>{
    const first=await pc.watch();
    assert.equal(first.trust,trust);
    assert.equal(first.envelope,null);
    assert.equal(await pc.match(first),mobile.code);
    await pc.ready();
    assert.equal((await mobile.report()).ready,true);
  };
  const accept=async(mobile,key)=>{
    await mobile.approve();
    const state=await pc.watch();
    assert.equal(state.envelope.length,102);
    const next=await pc.open(state.envelope,key);
    assert.equal((await mobile.report()).connected,true);
    await assert.rejects(pc.watch(),withStatus(410));
    return next;
  };
  return {pc,scan,match,accept};
};

test('反向扫码需原机核对，电脑只获独立读写授权，重复领取不延期',async t=>{
  const f=await fixture(t),{pc,scan,match}=await openScreen(f);
  assert.ok(!pc.url.includes(f.id)&&!pc.url.includes(ownerPass));
  assert.equal((await pc.watch()).phone,null);
  const mobile=await scan();
  await mobile.bind();
  assert.equal((await mobile.report()).ready,false);
  await assert.rejects(mobile.approve(),withStatus(410));
  await match(mobile);
  await mobile.approve();
  await mobile.approve();
  const state=await pc.watch();
  assert.equal(state.envelope.length,102);
  assert.ok(!JSON.stringify(state).includes(f.id));
  const key=await makeDeviceKey();
  const device=await pc.open(state.envelope,key);
  const again=await pc.open(state.envelope,key);
  assert.equal(device.ticket.expires,again.ticket.expires);
  assert.equal(device.id,f.id);
  assert.ok(device.linked);
  assert.notEqual(await accessProof(device),await accessProof(f.owner));
  assert.equal((await mobile.report()).connected,true);
  assert.deepEqual((await f.direct(device,'read')).values,f.values);
  await f.direct(device,'write',1,{...f.values,theme:'light'});
  assert.equal((await f.direct(f.owner,'read')).values.theme,'light');
  await assert.rejects(f.direct(device,'delete',2),withStatus(401));
  await assert.rejects(f.pair('pair-reset',{id:f.id},await accessProof(device)),withStatus(401));
  await assert.rejects(f.pair('pair-watch',{room:pc.room},await accessProof(f.owner)),withStatus(410));
  assert.ok(!f.sent.join('').includes(ownerPass));
  await f.host.revoke(pc.room);
  await assert.rejects(f.direct(device,'read'),withStatus(401));
  await assert.rejects(pc.open(state.envelope,key),withStatus(410));
});

test('旧扫码手机仅首次核验，不保留主权限，电脑不自动继承确认权且不晚于手机到期',async t=>{
  const f=await fixture(t),offer=await f.start(),phone=await f.phone(offer);
  const key=await makeDeviceKey(),lock=await phone.open(await f.accept(offer,phone),key);
  const a=await openScreen(f,true),mobile=await a.scan(lock,key);
  await assert.rejects(mobile.bind(),withStatus(428));
  assert.equal((await a.pc.watch()).phone,null);
  await assert.rejects(mobile.enable('unrelated-'+freshId()),/不符/);
  await assert.rejects(mobile.bind(),withStatus(428));
  await mobile.enable(ownerPass);
  assert.equal((await mobile.bind()).until,lock.ticket.expires);
  await a.match(mobile);
  const k2=await makeDeviceKey(),computer=await a.accept(mobile,k2);
  assert.equal(computer.ticket.expires,lock.ticket.expires);
  assert.deepEqual((await f.direct(computer,'read')).values,f.values);
  assert.notEqual(await accessProof(computer),await accessProof(lock));
  await assert.rejects(f.direct(lock,'delete',1),withStatus(401));
  await assert.rejects(f.pair('pair-list',{id:f.id},await accessProof(lock)),withStatus(401));
  const b=await openScreen(f);
  await assert.rejects((await b.scan(computer,k2)).bind(),withStatus(428));
  const back=await b.scan(await resumeProfile(lock.ticket,key),key);
  await back.bind();
  await b.match(back);
  await back.approve();
  await f.host.revoke(offer.room);
  await assert.rejects(b.pc.watch(),withStatus(410));
  assert.equal((await f.host.list()).length,1);
  await f.host.reset();
  await assert.rejects(f.direct(computer,'read'),withStatus(401));
  assert.ok(!f.sent.join('').includes(ownerPass));
});

test('反向扫码区分来源、方向和时长，换码、取消、过期和切号均阻断旧请求',async t=>{
  const f=await fixture(t),a=await openScreen(f);
  assert.throws(()=>readScreen(a.pc.url.replace('reader.example.org','other.example.org'),screenBase));
  assert.throws(()=>readScreen(a.pc.url.replace('#20.','#1.'),screenBase));
  const changed=readScreen(a.pc.url.replace('#20.','#21.'),screenBase);
  await assert.rejects((await scanScreen(changed,f.owner,{key:f.key},async()=>true,f.pair)).bind(),withStatus(410));
  await assert.rejects(phonePair(changed,true,f.pair));
  const first=await a.scan();
  await first.bind();
  await first.bind();
  await assert.rejects((await a.scan()).bind(),withStatus(410));
  await first.deny();
  await assert.rejects(a.pc.watch(),withStatus(410));
  const b=await openScreen(f),phone=await b.scan();
  await phone.bind();
  await b.pc.stop();
  await assert.rejects(phone.report(),withStatus(410));
  const c=await openScreen(f);
  let current=true;
  const scanned=await c.scan(f.owner,f.key,async()=>current);
  await scanned.bind();
  await c.match(scanned);
  current=false;
  await assert.rejects(scanned.approve(),/改变/);
  current=true;
  await scanned.approve();
  const {envelope}=await c.pc.watch();
  await f.db.prepare('UPDATE login_screens_v1 SET expires=? WHERE room=?').bind(Date.now()-1,c.pc.room).run();
  await assert.rejects(c.pc.open(envelope,await makeDeviceKey()),withStatus(410));
  assert.deepEqual(await f.host.list(),[]);
});

test('一键退出覆盖双向待领取授权，口令轮换也会停止反向登录',async t=>{
  const f=await fixture(t);
  for(const op of ['reset','rotate']){
    const s=await openScreen(f),m=await s.scan();
    await m.bind();
    await s.match(m);
    await m.approve();
    const {envelope}=await s.pc.watch();
    if(op==='reset')await f.host.reset();
    else{
      const next=await unlockProfile(f.id,'new-'+freshId());
      await f.direct(f.owner,'rotate',1,f.values,next);
    }
    await assert.rejects(s.pc.open(envelope,await makeDeviceKey()),withStatus(410));
  }
});
