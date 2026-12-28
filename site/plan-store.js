import {routes,skills,types} from './income-data.js?v=43';

// Private plans and AI connection settings never share a salt, key, format or storage slot.
export const slot='infodiff-career-v1';
export const maxFile=36000;
export const idleMs=5*60*1000;
const format='infodiff-private-plan';
const utf8=new TextEncoder();
const aad=utf8.encode('infodiff/private-plan/v1');
const random=size=>crypto.getRandomValues(new Uint8Array(size));
const encode=bytes=>btoa(String.fromCharCode(...bytes));
const decode=s=>Uint8Array.from(atob(s),x=>x.charCodeAt(0));
const bounded=(n,max,min=0)=>Number.isFinite(+n)?Math.min(max,Math.max(min,Math.trunc(+n))):min;
const text=(s,n)=>typeof s==='string'?Array.from(s.replace(/[\x00-\x08\x0b-\x1f\x7f]/g,'')).slice(0,n).join(''):'';
const keys=(arr,allow)=>Array.isArray(arr)?allow.filter(k=>arr.includes(k)):[];
const checks=routes.flatMap(x=>[1,2,3,4].map(n=>x.id+'-'+n));

export function cleanPlan(data={}) {
  if(!data||Array.isArray(data)||typeof data!=='object')throw Error('invalid plan');
  return {
    area:text(data.area,60),school:text(data.school,80),field:text(data.field,80),
    split:data.split===true,remote:data.remote===true,skills:keys(data.skills,Object.keys(skills)),
    ready:keys(data.ready,Object.keys(types)),time:bounded(data.time??4,40,1),
    goal:bounded(data.goal,100000),cost:bounded(data.cost,50000),paid:bounded(data.paid??70,100,10),
    days:bounded(data.days,5),done:keys(data.done,checks),notes:text(data.notes,1500),
    choice:routes.some(r=>r.id===data.choice)?data.choice:''
  };
}

async function unlock(password,salt) {
  if(typeof password!=='string'||Array.from(password.trim()).length<12||password.length>256)throw Error('invalid passphrase');
  const material=await crypto.subtle.importKey('raw',utf8.encode(password),'PBKDF2',false,['deriveKey']);
  const key=await crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt},material,
    {name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  return {key,salt};
}
export async function newLock(password) {
  return unlock(password,random(16));
}

export async function pack(plan,lock) {
  const iv=random(12);
  const bytes=utf8.encode(JSON.stringify(cleanPlan(plan)));
  if(bytes.length>24000)throw Error('plan too long');
  const data=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad},lock.key,bytes);
  return JSON.stringify({format,v:1,salt:encode(lock.salt),iv:encode(iv),data:encode(new Uint8Array(data))});
}

export async function unpack(raw,password) {
  if(typeof raw!=='string'||raw.length>maxFile)throw Error('invalid file');
  const box=JSON.parse(raw);
  if(box?.format!==format||box.v!==1||!['salt','iv','data'].every(k=>typeof box[k]==='string')||
    Object.keys(box).length!==5)throw Error('invalid envelope');
  const salt=decode(box.salt),iv=decode(box.iv),ciphertext=decode(box.data);
  if(salt.length!==16||iv.length!==12||ciphertext.length<17||ciphertext.length>24016)throw Error('invalid data');
  const lock=await unlock(password,salt);
  const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:aad},lock.key,ciphertext);
  const plan=cleanPlan(JSON.parse(new TextDecoder().decode(bytes)));
  return {lock,plan};
}
