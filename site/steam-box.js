// Browser and publisher use the same Web Crypto primitives and
// authenticated envelopes as profiles, with distinct keys and purposes.
import {sealProfile,unsealProfile} from './account-crypto.js?v=48';

const text=s=>new TextEncoder().encode(s);
const encode=bytes=>btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const digest=async s=>new Uint8Array(await crypto.subtle.digest('SHA-256',text(s)));
const valid=s=>typeof s==='string'&&/^[a-zA-Z0-9_-]{43}$/.test(s);
const invalid=()=>Error('无法核对私人库文件或数据。请确认使用最新的绑定文件。');
export const keyTag=async s=>Array.from(await digest('infodiff/steam/publisher/v1/'+s),n=>n.toString(16).padStart(2,'0')).join('');
export const inviteProof=async s=>encode(await digest('infodiff/steam/claim/v1/'+s));
async function keyFor(token){
  if(!valid(token))throw invalid();
  const raw=Uint8Array.from(atob(token.replaceAll('-','+').replaceAll('_','/')),x=>x.charCodeAt(0));
  try{
    if(raw.length!==32||encode(raw)!==token)throw invalid();
    return {id:'steam/v1',key:await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt','decrypt'])};
  }finally{raw.fill(0)}
}
export function readInvite(file){
  let obj;
  if(typeof file==='string'&&file.length<512){
    try{obj=JSON.parse(file)}catch{}
  }
  if(obj?.format!=='infodiff-steam-link'||obj.v!==1||Object.keys(obj).length!==3||!valid(obj.ticket))
    throw Error('请选择专用的私人游戏库绑定文件。账号备份和 Steam 密钥不能用于绑定。');
  return obj.ticket;
}
export async function sealInvite(ticket,secret){
  await keyFor(secret);
  return sealProfile(await keyFor(ticket),{secret},'invite',1);
}
export async function openInvite(ticket,box){
  const {secret}=await unsealProfile(await keyFor(ticket),box,'invite',1);
  await keyFor(secret);
  return secret;
}
export async function wrapFeed(lock,secret){
  await keyFor(secret);
  return sealProfile(lock,{secret},'private-steam-key',1);
}
export async function unwrapFeed(lock,box){
  const {secret}=await unsealProfile(lock,box,'private-steam-key',1);
  await keyFor(secret);
  return secret;
}
export const maxGames=15000;
const safeInt=(n,max)=>Number.isSafeInteger(n)&&n>=0&&n<=max;
const clean=(str,limit)=>typeof str==='string'?str.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ').trim().slice(0,limit):'';
// Whitelist even decrypted fields. No remote image, tracking or arbitrary link.
export function cleanLibrary(data){
  if(data?.v!==1||!Array.isArray(data.games)||data.games.length>maxGames)throw invalid();
  const seen=new Set();
  const games=data.games.map(g=>{
    if(!g?.appid||!safeInt(g.appid,4294967295)||seen.has(g.appid))throw invalid();
    seen.add(g.appid);
    const news=[];
    for(const item of (Array.isArray(g.news)?g.news:[]).slice(0,3)){
      const title=clean(item?.title,128);
      if(title)news.push({title,date:safeInt(item.date,4102444800)?item.date:0});
    }
    return {appid:g.appid,name:clean(g.name,110)||'游戏 #'+g.appid,
      minutes:safeInt(g.minutes,100000000)?g.minutes:null,
      last:safeInt(g.last,4102444800)?g.last:0,news};
  });
  return {v:1,games};
}
export async function sealLibrary(secret,data,stamp){
  if(!Number.isSafeInteger(stamp)||stamp<=0)throw invalid();
  const box=await sealProfile(await keyFor(secret),cleanLibrary(data),'private-library',stamp);
  if(box.length>1320000)throw Error('私人库超过单次更新容量，保留上一版。');
  return box;
}
export async function openLibrary(secret,box,stamp){
  if(!Number.isSafeInteger(stamp)||stamp<=0||typeof box!=='string'||box.length>1320000)throw invalid();
  return cleanLibrary(await unsealProfile(await keyFor(secret),box,'private-library',stamp));
}
