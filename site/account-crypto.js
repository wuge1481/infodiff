// The browser creates a random account number. It is public and doubles as a
// unique salt. Neither an unlock phrase nor an encryption key crosses the API.
const encoder=new TextEncoder(),decoder=new TextDecoder('utf-8',{fatal:true});
const text=s=>encoder.encode(s);
const random=n=>crypto.getRandomValues(new Uint8Array(n));
const tag='infodiff/profile/v1/';
export const profileLimit=12*1024*1024;
export const cloudLimit=1450000;
export const freshId=()=>Array.from(random(16),b=>b.toString(16).padStart(2,'0')).join('');
export const accountNumber=s=>{
  const id=String(s||'').toLowerCase().replace(/[\s-]/g,'');
  if(!/^[0-9a-f]{32}$/.test(id))throw Error('请输入完整的 32 位账号。');
  return id;
};
export const displayNumber=id=>accountNumber(id).match(/.{8}/g).join('-');
const encode=bytes=>{
  let s='';
  for(let i=0;i<bytes.length;i+=16384)s+=String.fromCharCode(...bytes.subarray(i,i+16384));
  return btoa(s).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
};
const decode=s=>{
  if(typeof s!=='string'||s.length>profileLimit*2||!/^[\w-]+$/.test(s))throw Error('账号文件格式不正确。');
  const raw=atob(s.replaceAll('-','+').replaceAll('_','/'));
  const bytes=new Uint8Array(raw.length);
  for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
  return bytes;
};
export async function unlockProfile(number,password,deviceKey){
  if(!globalThis.crypto?.subtle)throw Error('此页面不可使用浏览器加密，请用 HTTPS 或本机预览地址。');
  const id=accountNumber(number);
  if(typeof password!=='string'||Array.from(password.trim()).length<12||password.length>256)
    throw Error('请使用至少 12 个字符的独立长口令。');
  const material=await crypto.subtle.importKey('raw',text(password),'PBKDF2',false,['deriveBits']);
  const secret=new Uint8Array(await crypto.subtle.deriveBits({
    name:'PBKDF2',hash:'SHA-256',salt:text(tag+id),iterations:600000
  },material,256));
  try{
    const lock=await fromSeed(id,secret);
    if(deviceKey){
      const iv=random(12),encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:text(tag+'resume/'+id)},deviceKey,secret);
      lock.ticket={id,iv:encode(iv),box:encode(new Uint8Array(encrypted))};
    }
    return lock;
  }finally{secret.fill(0)}
}
export async function resumeProfile(ticket,deviceKey){
  const id=accountNumber(ticket.id);
  const secret=new Uint8Array(await crypto.subtle.decrypt({
    name:'AES-GCM',iv:decode(ticket.iv),additionalData:text(tag+'resume/'+id)
  },deviceKey,decode(ticket.box)));
  try{return await fromSeed(id,secret)}finally{secret.fill(0)}
}
async function fromSeed(id,secret){
  const master=await crypto.subtle.importKey('raw',secret,'HKDF',false,['deriveKey']);
  const derive=(purpose,algo,use)=>crypto.subtle.deriveKey({
    name:'HKDF',hash:'SHA-256',salt:text(tag+id),info:text(tag+purpose)
  },master,algo,false,use);
  const key=await derive('content',{name:'AES-GCM',length:256},['encrypt','decrypt']);
  const auth=await derive('access',{name:'HMAC',hash:'SHA-256',length:256},['sign']);
  return {id,key,auth};
}
export async function accessProof({auth,id}){
  return encode(new Uint8Array(await crypto.subtle.sign('HMAC',auth,text(tag+'service/'+id))));
}
const aad=(id,purpose,revision)=>text(tag+id+'/'+purpose+'/'+revision);
async function transform(bytes,stream){
  const reader=new Blob([bytes]).stream().pipeThrough(stream).getReader();
  let n=0;const pieces=[];
  try{
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      if((n+=value.byteLength)>profileLimit)throw Error('账号副本太大，请先分开导出。');
      pieces.push(value);
    }
  }finally{await reader.cancel().catch(()=>{})}
  const out=new Uint8Array(n);
  let offset=0;
  for(const p of pieces){out.set(p,offset);offset+=p.length}
  return out;
}
export async function sealProfile(lock,data,purpose,revision){
  let bytes=text(JSON.stringify(data));
  if(bytes.byteLength>profileLimit)throw Error('超过本机单份账号容量，请先分别导出记录。');
  const zip=bytes.length>1024&&typeof CompressionStream==='function'&&typeof DecompressionStream==='function';
  if(zip)bytes=await transform(bytes,new CompressionStream('gzip'));
  const body=new Uint8Array(bytes.length+1);
  body[0]=zip?1:0;body.set(bytes,1);
  const iv=random(12);
  const sealed=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(lock.id,purpose,revision)},lock.key,body);
  const box=new Uint8Array(12+sealed.byteLength);
  box.set(iv);box.set(new Uint8Array(sealed),12);
  return encode(box);
}
export async function unsealProfile(lock,box,purpose,revision){
  const bytes=decode(box);
  if(bytes.length<30)throw Error('账号文件不完整。');
  let opened;
  try{
    opened=new Uint8Array(await crypto.subtle.decrypt({
      name:'AES-GCM',iv:bytes.subarray(0,12),additionalData:aad(lock.id,purpose,revision)
    },lock.key,bytes.subarray(12)));
  }catch{throw Error('账号或口令不符，或文件已损坏。原记录未改动。')}
  if(opened[0]===1&&typeof DecompressionStream!=='function')throw Error('请换用支持 gzip 解压的新版浏览器。');
  if(opened[0]>1||opened.length>profileLimit+1)throw Error('不支持这个账号版本。');
  const raw=opened[0]===1?await transform(opened.subarray(1),new DecompressionStream('gzip')):opened.subarray(1);
  return JSON.parse(decoder.decode(raw));
}
