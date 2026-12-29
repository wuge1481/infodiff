import {localDay,daysBetween,supported} from './hardware-core.js?v=51';

// Only an explicit visitor action on the official project sends a request.
// Forks and local previews use the public snapshot unless their owner opts in.
export const quotesOrigin='https://infodiff-quotes.pages.dev';
export const liveAllowed=location=>location?.origin==='https://wuge1481.github.io'&&location.pathname.startsWith('/infodiff/');
export const ttl=15*60000;
const decodeError=()=>Error('无法核对当前报价');
const recent=(at,now)=>Number.isSafeInteger(at)&&at>now-ttl-30000&&at<=now+60000;
const money=n=>Number.isSafeInteger(n)&&n>0&&n<=25000000;
const slot=key=>key==='headset'?'audio':key;
export function verifyQuotes(raw,kind,now=Date.now()){
  if(!supported(kind)||raw?.kind!==kind||raw.v!==1||!recent(raw.at,now))throw decodeError();
  const packet={kind,at:raw.at,count:0,quotes:new Map()};
  for(const source of ['channel','zol']){
    const list=raw[source];
    if(list==null)continue;
    const {day,tuples}=list;
    if(!/^20\d\d-\d\d-\d\d$/.test(day)||!Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day||
      day>localDay(raw.at)||daysBetween(localDay(raw.at),day)>3||!Array.isArray(tuples)||tuples.length>1500)throw decodeError();
    for(const row of tuples){
      if(!Array.isArray(row)||row.length!==2&&(source!=='zol'||row.length!==4))throw decodeError();
      const [id,p,sku,jd]=row;
      if(!money(p)||typeof id!=='string'||packet.quotes.has(id)||
        (source==='zol'?!/^z\d{4,9}$/.test(id):!id.startsWith(slot(kind)+'-')||!/^[a-z]{2,9}-[a-f\d]{10}$/.test(id))||
        row.length===4&&(typeof sku!=='string'||!/^[1-9]\d{5,14}$/.test(sku)||!money(jd)))throw decodeError();
      packet.quotes.set(id,{day,source,p:p/100,sku,jd:sku?jd/100:undefined});
    }
  }
  if(!packet.quotes.size)throw decodeError();
  return packet;
}
export async function fetchQuotes(kind,transport=fetch,loc=globalThis.location){
  if(!liveAllowed(loc)||!supported(kind))throw decodeError();
  const response=await transport(quotesOrigin+'/v1/prices/'+kind,{
    credentials:'omit',cache:'no-store',redirect:'error',mode:'cors',referrerPolicy:'no-referrer',
    signal:AbortSignal.timeout(12500)
  });
  if(!response.ok||response.redirected||!response.headers.get('Content-Type')?.startsWith('application/json')||
    Number(response.headers.get('Content-Length'))>110000)throw decodeError();
  const text=await response.text();
  if(text.length>110000)throw decodeError();
  return verifyQuotes(JSON.parse(text),kind);
}
function revise(row,p,day){
  const prior=row.quotes.at(-1)?.[0]===day?row.quotes.slice(0,-1):row.quotes;
  return {...row,price:p,date:day,quotes:[...prior,[day,p]]};
}
// Overlay only already known IDs and exactly matching merchant SKUs. Do not
// mutate the loader's snapshot or imply a newer JD date on a ZOL-only update.
export function overlay(book,packets,now=Date.now()){
  const coverage=new Map();
  if(!packets.size)return {book,coverage};
  const items=book.items.map(x=>{
    const packet=packets.get(x.kind);
    if(!packet||x.inactive||!recent(packet.at,now))return x;
    const q=packet.quotes.get(x.id);
    if(!q||q.day<x.date||q.source!==x.source)return x;
    const old=Date.parse(x.seen)>packet.at;
    const checked=new Date(packet.at).toISOString();
    const r=old?{...x}:revise(x,q.p,q.day);
    const count=coverage.get(x.kind)||{channel:0,zol:0,jd:0,at:packet.at};
    if(!old||x.price===q.p&&x.date===q.day){
      r.checked=checked;
      count[x.source]++;
    }
    if(!old&&q.day!==x.date)delete r.ticks;
    if(!old&&q.day===x.date&&x.price!==q.p)
      r.ticks=[...(x.ticks||[[x.seen,x.price]]),[checked,q.p]].slice(-32);
    if(x.jd){
      r.jd={...x.jd,date:x.date};
      if(q.sku===x.jd.sku&&(!old||x.jd.price===q.jd&&x.date===q.day)){
        r.jd=revise(r.jd,q.jd,q.day);
        r.jd.checked=checked;count.jd++;
      }
    }
    coverage.set(x.kind,count);
    return r;
  });
  return {book:{...book,items},coverage};
}
