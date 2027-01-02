// The invitation contains an ephemeral public key and a random channel secret.
// Its fragment is consumed immediately. No identity or account credential in the QR.
import {freshId,accessProof,wrapForPhone,openOnPhone} from './account-crypto.js?v=53';
import {endpoint} from './account-config.js?v=53';
const text=s=>new TextEncoder().encode(s);
const random=n=>crypto.getRandomValues(new Uint8Array(n));
const curve={name:'ECDH',namedCurve:'P-256'};
const domain='infodiff/pair/v1/';
const encode=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const fail=()=>Error('二维码不完整或已变更，请从自己的设备重新扫码。');
const decode=s=>{
  const raw=atob(s.replaceAll('-','+').replaceAll('_','/'));
  const bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));
  if(encode(bytes)!==s)throw fail();
  return bytes;
};
const digest=s=>crypto.subtle.digest('SHA-256',text(s));
const hash=async s=>Array.from(new Uint8Array(await digest(s)),b=>b.toString(16).padStart(2,'0')).join('');
const pairURL=()=>new URL('./pair.html',location.href).href;
const scope=invite=>invite.reverse?'infodiff/pair/v2/screen/'+(invite.trust?'30d/':'tab/'):domain;
const secretFor=async invite=>encode(await digest(scope(invite)+'scan/'+invite.room+'/'+invite.nonce+'/'+invite.host));
async function ephemeral(){
  if(!globalThis.crypto?.subtle)throw Error('此浏览器不能安全配对。请更新浏览器，或使用账号和口令登录。');
  const {privateKey,publicKey}=await crypto.subtle.generateKey(curve,false,['deriveBits']);
  return {privateKey,point:encode(await crypto.subtle.exportKey('raw',publicKey))};
}
export function readInvitation(value,expected=pairURL()){
  if(typeof value!=='string'||!value.startsWith(expected+'#')||value.length>512)throw fail();
  const parts=value.slice(expected.length).match(/^#(1|2[01])\.([0-9a-f]{32})\.([\w-]{43})\.(B[\w-]{86})$/);
  if(!parts)throw fail();
  const [,kind,room,nonce,host]=parts;
  if(decode(nonce).length!==32||decode(host).length!==65)throw fail();
  return kind==='1'?{room,nonce,host}:{room,nonce,host,reverse:true,trust:kind==='21'};
}
export async function createInvitation(base=pairURL(),screenTrust){
  const keys=await ephemeral(),invite={room:freshId(),nonce:encode(random(32)),host:keys.point};
  const {room,nonce,host}=invite;
  if(typeof screenTrust==='boolean')Object.assign(invite,{reverse:true,trust:screenTrust});
  const kind=invite.reverse?'2'+Number(invite.trust):'1';
  return {room,scan:await hash(await secretFor(invite)),url:base+'#'+kind+'.'+room+'.'+nonce+'.'+host,
    async match({phone,receipt,trust}){
      const peer=await channel(invite,phone,trust,keys.privateKey,phone);
      if(await hash(peer.receipt)!==receipt)throw fail();
      return peer;
    }};
}
export async function joinInvitation(invite,trust=false){
  const keys=await ephemeral();
  const peer=await channel(invite,keys.point,trust,keys.privateKey,invite.host);
  return {peer,scan:await secretFor(invite),claim:{room:invite.room,phone:keys.point,trust,receipt:await hash(peer.receipt)}};
}
async function channel(invite,phone,trust,privateKey,point){
  const {room,nonce,host,reverse=false}=invite;
  if(reverse&&trust!==invite.trust)throw fail();
  if(typeof trust!=='boolean'||typeof phone!=='string'||!/^B[\w-]{86}$/.test(phone)||host===phone)throw fail();
  const salt=decode(nonce);
  const other=await crypto.subtle.importKey('raw',decode(point),curve,false,[]);
  const shared=new Uint8Array(await crypto.subtle.deriveBits({name:'ECDH',public:other},privateKey,256));
  const master=await crypto.subtle.importKey('raw',shared,'HKDF',false,['deriveKey','deriveBits']);
  shared.fill(0);
  const label=scope(invite)+[room,host,phone,trust?'30d':'tab'].join('/');
  const params=use=>({name:'HKDF',hash:'SHA-256',salt,info:text(label+'/'+use)});
  const derive=(use,n=256)=>crypto.subtle.deriveBits(params(use),master,n);
  const transport=await crypto.subtle.deriveKey(params('wrap'),master,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  const digits=new DataView(await derive('compare',32)).getUint32(0)%1000000;
  return {room,trust,reverse,transport,context:text(label),hash,code:String(digits).padStart(6,'0'),
    receipt:encode(await derive('receipt')),
    authKey:()=>crypto.subtle.deriveKey(params('device'),master,{name:'HMAC',hash:'SHA-256',length:256},false,['sign']),
    authBytes:async()=>new Uint8Array(await derive('device'))};
}

export function pairError(status){
  return Object.assign(Error(({
    400:'当前版本暂不支持扫码，请从看板重新进入。',
    401:'授权已失效，请用账号口令重新登录。',
    403:'请从每日信息差正式站扫码。',
    409:'可用的扫码设备名额已满，请先移除不再使用的设备。',
    410:'此码已失效、被使用或已取消。请在原设备重新生成二维码。',
    423:'账号已有待确认的扫码，请先关闭之前的二维码，或等三分钟后重试。',
    428:'请在本机用账号口令核验一次。',
    429:'操作较频繁，请稍后重新扫码。'
  })[status]||'暂时连不上同步服务，请检查网络。'),{status});
}
export function pairingAPI(origin=endpoint,send=fetch){
  return async (action,fields,proof,{signal,keepalive=false}={})=>{
    if(!origin||!/^pair-[a-z]+$/.test(action)||!/^[\w-]{43}$/.test(proof))throw fail();
    const stop=new AbortController(),abort=()=>stop.abort();
    if(signal?.aborted)throw new DOMException('取消','AbortError');
    signal?.addEventListener('abort',abort,{once:true});
    const timer=setTimeout(abort,11000);
    try{
      const r=await send(origin+'/v1/account',{method:'POST',credentials:'omit',redirect:'error',cache:'no-store',
        referrerPolicy:'no-referrer',signal:stop.signal,keepalive,
        headers:{'Content-Type':'application/json',Authorization:'Bearer '+proof},body:JSON.stringify({...fields,action})});
      if(!r.ok)throw pairError(r.status);
      if(!r.headers.get('content-type')?.includes('application/json'))throw pairError(503);
      const body=await r.json();
      if(!body||typeof body!=='object'||Array.isArray(body))throw pairError(503);
      return body;
    }catch(error){
      if(signal?.aborted)throw new DOMException('取消','AbortError');
      throw error?.status?error:pairError(503);
    }finally{clearTimeout(timer);signal?.removeEventListener('abort',abort)}
  };
}
export async function ownerPair(lock,device,check,call=pairingAPI()){
  if(lock.linked||device.paused||device.link)throw Error('请先用口令登录云端账号并开启同步。');
  const {id}=lock,proof=await accessProof(lock);
  async function owner(action,data={},options){
    if(!await check())throw Error('账号状态已改变，请重新登录。');
    return call(action,{id,...data},proof,options);
  }
  return {
    start:({room,scan},opt)=>owner('pair-start',{room,scan},opt),
    state:(room,opt)=>owner('pair-state',{room},opt),
    list:async opt=>(await owner('pair-list',{},opt)).devices,
    cancel:room=>call('pair-cancel',{id,room},proof,{keepalive:true}),
    revoke:room=>owner('pair-revoke',{room}),
    reset:()=>owner('pair-reset'),
    async approve(peer,opt){
      if(!await check())throw Error('原设备已退出。');
      const {envelope,grant}=await wrapForPhone(lock.ticket,device.key,peer);
      return owner('pair-approve',{room:peer.room,receipt:await hash(peer.receipt),grant,envelope},opt);
    }
  };
}
export async function phonePair(invite,trust,call=pairingAPI()){
  if(invite.reverse)throw fail();
  const {peer,claim,scan}=await joinInvitation(invite,trust);
  const room=peer.room;
  return {
    code:peer.code,
    claim:opt=>call('pair-claim',claim,scan,opt),
    receive:opt=>call('pair-receive',{room},peer.receipt,opt),
    decline:()=>call('pair-decline',{room},peer.receipt,{keepalive:true}),
    open:(envelope,deviceKey,opt)=>openOnPhone(envelope,peer,deviceKey,async lock=>
      call('pair-finish',{room,id:lock.id},await accessProof(lock),opt))
  };
}
export async function leavePair(lock,call=pairingAPI()){
  if(lock.linked)await call('pair-leave',{room:lock.ticket.room,id:lock.id},await accessProof(lock),{keepalive:true});
}
