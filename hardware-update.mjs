// Only the scheduled public refresh touches upstreams. No visitor URL, account,
// private quote, cookies, token or third-party browser scripts enter this job.
import {existsSync,readFileSync,renameSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {
  pricingSite,zol,inno,parseSheet,sets,listings,pads,positive,dayOf,validDay,parseScores,
  parseChannel,parseZol,parseZolDetail,priceHistory,matchScores
} from './hardware-sources.mjs';

const daily=86400000;
const kinds=Object.keys(listings);
const listed=kinds.filter(k=>!['pad','ssd'].includes(k)); // SSD list combines capacities.
const sequence=(a,b)=>a[0].localeCompare(b[0]);
const titleKey=s=>s.normalize('NFKC').toLowerCase().replace(/\s/g,'');
const sameItem=(a,b)=>a?.kind===b.kind&&a?.source===b.source&&titleKey(a.name)===titleKey(b.name);
const priceCap={gpu:72,cpu:80,mb:56,ram:48,ssd:48,hdd:20,psu:34,case:25,cooler:28,monitor:24,phone:144,laptop:72,headset:14};
const primary={gpu:'rasterization',cpu:'multiCore',mobile:'multiCore',phone:'performance',laptop:'performance'};
const error=()=>Error('硬件数据结构异常');
const safeText=(s,max)=>typeof s==='string'&&s.length<=max&&!/[\x00-\x1f<>]|https?:|[\\/][\\/]/i.test(s);
export const benchName=k=>k==='gpu'?'3dmark-time-spy':'geekbench-6';
export function jobs(){
  const tasks=[['channel',pricingSite+'/data.json',pricingSite+'/']];
  for(const [k,fam] of Object.entries(sets)){
    const base=inno+'/rankings/'+fam+'/';
    tasks.push(['inno-'+k,base+'data.csv'],['rank-'+k,base+'benchmark/'+benchName(k)+'/data.csv']);
  }
  for(const k of listed)tasks.push(['zol-'+k,zol+'/'+listings[k][0]+'/']);
  return tasks;
}
export async function readPublic(url,signal,fetcher=fetch){
  const link=new URL(url);
  if(![pricingSite,zol,inno].includes(link.origin)||link.username||link.password||link.search||link.hash||
    !/^\/[a-zA-Z0-9./_-]*$/.test(link.pathname))throw error();
  const response=await fetcher(link,{redirect:'error',credentials:'omit',
    headers:{'User-Agent':'Infodiff/1.0 (+https://github.com/wuge1481/infodiff)','Accept':'text/html, text/csv, application/json'},
    signal:AbortSignal.any([signal,AbortSignal.timeout(12000)])});
  if(!response.ok||response.redirected||!response.body)throw error();
  const max=2100000,parts=[];
  let length=0;
  for await(const part of response.body){
    length+=part.length;
    if(length>max)throw error();
    parts.push(part);
  }
  const charset=link.origin===zol&&!/utf-?8/i.test(response.headers.get('content-type')||'')?'gb18030':'utf-8';
  return new TextDecoder(charset).decode(Buffer.concat(parts));
}
function scoreRow(row,at,history=[],oldDay=null){
  const t=dayOf(at),k=primary[row.kind],point=[t,row.scores.overall??null,row.scores[k]??null,row.rankDate&&row.rankDate!==t?null:row.rank??null];
  const last=history.at(-1);
  // Keep dated observations at changes and the start of the series.
  if(last?.[0]===t){history=history.slice(0,-1);}
  if(!history.length||point.slice(1).some((n,i)=>n!==history.at(-1)[i+1]))history=[...history,point];
  return {...row,date:t,changes:history,...(oldDay?{archive:oldDay}:{})};
}
function mergeScores(snapshot,replies,at,seed){
  for(const key of Object.keys(sets)){
    const source='inno-'+key,ordered='rank-'+key;
    const subset=replies.get(source),index=replies.get(ordered);
    if(!subset)continue;
    for(const [slug,r] of Object.entries(snapshot.marks))if(r.kind===key&&!subset.has(slug))r.removed=true;
    for(const [slug,ref] of subset){
      const before=snapshot.marks[slug],historic=seed?.marks?.get(slug);
      const row={...ref};
      if(index?.has(slug))row.rank=index.get(slug);
      else if(!index&&before?.rank){row.rank=before.rank;row.rankDate=before.rankDate||before.date;}
      const insert=!before&&historic&&historic.kind===key&&titleKey(historic.name)===titleKey(row.name)&&
        validDay(seed.asOf)&&seed.asOf<dayOf(at);
      const history=insert?scoreRow(historic,seed.asOf).changes:before?.changes;
      const next=scoreRow(row,at,history,insert?seed.asOf:before?.archive);
      // Keep the complete published dimensions for every previous change.
      // No intermediate values are interpolated between releases.
      const older=before||(insert?{date:seed.asOf,scores:historic.scores}:null);
      const prior=before?.past?.slice()||[];
      if(older&&older.date<next.date&&(insert||JSON.stringify(older.scores)!==JSON.stringify(row.scores)))
        prior.push([older.date,older.scores]);
      if(prior.length)next.past=prior;
      snapshot.marks[slug]=next;
    }
  }
}
// Use a fixed small panel of concrete SKUs. Prefer existing members of the
// panel, then cover different chips and price bands, never only the cheapest.
function panel(rows,prior,seeds){
  const out=[];
  for(const kind of Object.keys(priceCap)){
    const pool=rows.filter(x=>x.kind===kind).filter(x=>{
      if(kind==='cpu')return ['AM4','AM5','LGA1700','LGA1851','LGA1200'].includes(x.attrs.socket);
      if(kind==='gpu')return x.score||/RTX|RX\s?\d|ARC\s?[AB]/i.test(x.name);
      if(kind==='ram')return x.attrs.ddr&&!x.attrs.ecc&&!x.attrs.mobile;
      if(kind==='mb')return x.attrs.ddr?.length&&['AM4','AM5','LGA1700','LGA1851'].includes(x.attrs.socket);
      if(kind==='psu')return positive(x.attrs.watt,2500);
      if(kind==='ssd')return x.attrs.gb&&x.attrs.read;
      if(kind==='phone'||kind==='laptop')return x.score||x.chip||prior.has(x.id)||seeds?.has(x.id);
      return true;
    }).sort((a,b)=>a.price-b.price||a.id.localeCompare(b.id));
    const selected=new Map(),models=new Set();
    function add(x){
      if(!x||selected.size>=priceCap[kind])return;
      selected.set(x.id,x);
      if(x.score||x.chip)models.add(x.score||x.chip);
    }
    // Every distinct model gets a price first, even after the panel fills.
    // Prefer the same SKU for a model when it remains available.
    const existing=pool.filter(x=>prior.has(x.id)||seeds?.has(x.id));
    const stable=[...existing,...pool];
    for(const x of stable)if(x.score&&!models.has(x.score))add(x);
    for(const x of stable)if(x.chip&&!models.has(x.chip))add(x);
    for(const x of existing)add(x);
    const rest=pool.filter(x=>!selected.has(x.id)),n=Math.min(rest.length,priceCap[kind]-selected.size);
    for(let i=0;i<n;i++)add(rest[Math.floor((i+.5)*rest.length/n)]);
    out.push(...selected.values());
  }
  return out;
}
function includeOffer(row,prior,at,prices=[]){
  const prev=prior&&sameItem(prior,row)?prior:null;
  const points=new Map(prices);
  for(const [date,value] of prev?.quotes||[])points.set(date,value);
  if(!prev||row.date>=prev.date)points.set(row.date,row.price);
  else return prev;
  const quotes=[...points].filter(([d,v])=>validDay(d)&&positive(v,250000)&&d<=row.date).sort(sequence);
  const out={...row,quotes};
  if(prev?.date===row.date&&prev.price!==row.price){
    out.ticks=[...(prev.ticks||[[prev.seen,prev.price]]),[at,row.price]].slice(-32);
  }else if(prev?.date===row.date&&prev.ticks)out.ticks=prev.ticks;
  // Preserve separate series across campaign SKU rotation and temporary
  // absences. Only a currently linked listing can be displayed as active.
  const archive=new Map(prev?.retiredJD?.map(j=>[j.sku,j]));
  if(prev?.jd)archive.set(prev.jd.sku,prev.jd);
  if(row.jd){
    const old=archive.get(row.jd.sku);
    const points=new Map(old?.quotes||[]);
    points.set(row.date,row.jd.price);
    out.jd={...row.jd,quotes:[...points].sort(sequence)};
    archive.delete(row.jd.sku);
  }
  if(archive.size)out.retiredJD=[...archive.values()];
  out.seen=at;
  return out;
}
const feedFor=x=>x.source==='channel'?'channel':'zol-'+x.kind;
export function mergeHardware(previous,replies,at,seed={}){
  const data=previous?structuredClone(previous):{version:1,feeds:{},marks:{},items:[]};
  data.updatedAt=at;
  const items=new Map(data.items.map(i=>[i.id,i]));
  const now=dayOf(at);
  for(const [id,result] of replies){
    const old=data.feeds[id]||{};
    if(!result)data.feeds[id]={...old,status:old.okAt?'kept':'unavailable',attempt:at};
    else data.feeds[id]={status:'ok',attempt:at,okAt:at,day:result.date||now,count:result.size??result.rows?.length??result.length};
  }
  mergeScores(data,replies,at,seed);
  const channel=replies.get('channel')?.rows;
  if(channel)matchScores(channel,data.marks);
  for(const [id,list] of replies){
    if(!list||id!=='channel'&&!id.startsWith('zol-'))continue;
    const source=id==='channel'?panel(channel,items,seed.books):list;
    const fresh=new Set();
    for(let row of source){
      const old=items.get(row.id);
      if(old&&!sameItem(old,row))continue; // never splice two products into one series
      const more=seed.details?.get(row.id)||old;
      if(row.source==='zol'&&more&&sameItem(more,row)){
        row={...row,attrs:{...row.attrs,...more.attrs}};
        if(more.sheet)row.sheet=more.sheet;
      }
      if(row.source==='zol'&&row.param&&seed.sheets?.has(row.id)){
        const info=parseSheet(seed.sheets.get(row.id),row);
        if(info)row={...row,sheet:info.sheet,attrs:{...row.attrs,...info.attrs}};
      }
      const out=includeOffer(row,old,at,seed.books?.get(row.id));
      items.set(row.id,out);fresh.add(row.id);
    }
    for(const x of items.values())if(feedFor(x)===id&&!fresh.has(x.id))x.inactive=true;
    data.feeds[id].count=fresh.size;
  }
  const jdCounts=new Map();
  for(const row of items.values())if(row.jd&&!row.inactive)jdCounts.set(row.jd.sku,(jdCounts.get(row.jd.sku)||0)+1);
  for(const row of items.values())if(row.jd&&!row.inactive&&jdCounts.get(row.jd.sku)>1){
    const old=previous?.items.find(r=>r.id===row.id)?.jd;
    if(old?.sku===row.jd.sku)row.retiredJD=[...(row.retiredJD||[]),old];
    delete row.jd;
  }
  data.items=[...items.values()].sort((a,b)=>a.id.localeCompare(b.id));
  matchScores(data.items,data.marks);
  return data;
}

export function parseJob(id,parts,today){
  const [type,kind]=id.split('-');
  if(type==='channel'){
    const result=parseChannel(...parts);
    if(result.date>today||result.rows.length<180)throw error();
    return result;
  }
  if(type==='inno'||type==='rank'){
    const marks=parseScores(parts[0],kind,today,type==='rank');
    if(marks.size<12)throw error();
    return marks;
  }
  if(type==='zol'){
    const rows=parseZol(parts[0],kind,today);
    if(rows.length<6)throw error();
    return rows;
  }
  throw error();
}
async function workers(tasks,n,job){
  const queue=tasks.slice();
  await Promise.all(Array.from({length:n},async()=>{while(queue.length)await job(queue.shift());}));
}
export async function collectHardware(previous,{now=new Date(),read=readPublic,limit=85000,
  signal=AbortSignal.timeout(limit),seed={},backfill=4,sheetLimit=5}={}){
  const at=now.toISOString(),today=dayOf(at),replies=new Map();
  const run=async([id,...urls])=>{
    if(signal.aborted){replies.set(id,null);return;}
    const prior=previous?.feeds[id];
    // Each family joins the public score table and its ordinal ranking.
    // A partial refresh must retry the pair together, even on the same day.
    if(id.startsWith('rank-')||id.startsWith('inno-')){
      const sibling=previous?.feeds[(id.startsWith('rank-')?'inno-':'rank-')+id.slice(5)];
      if([prior,sibling].every(x=>x?.status==='ok'&&x.day===today))return;
    }
    try{
      const bodies=[];
      for(const url of urls)bodies.push(await read(url,signal));
      const result=parseJob(id,bodies,today);
      if(prior?.day&&result.date&&result.date<prior.day)throw error();
      if((result.size||result.rows?.length||result.length)<(prior?.count||0)*.45)throw error();
      replies.set(id,result);
    }catch{replies.set(id,null);}
  };
  const tasks=jobs();
  const padsJob=async()=>{
    const prior=previous?.feeds['zol-pad'];
    if(prior?.status==='ok'&&prior.day===today)return;
    const rows=[];
    for(const id of pads){
      if(signal.aborted)break;
      try{
        const product=await read(zol+'/mouse_dian/index'+id+'.shtml',signal);
        const row=parseZolDetail(product,'pad','mouse_dian',id,today);
        if(row)rows.push(row);
      }catch{ /* keep known rows if detail pages are unavailable */ }
    }
    replies.set('zol-pad',rows.length?rows:null);
  };
  await Promise.all([workers(tasks.filter(t=>t[0].startsWith('zol-')),2,run),
    workers(tasks.filter(t=>!t[0].startsWith('zol-')),2,run),padsJob()]);
  const state=mergeHardware(previous,replies,at,seed);
  const padRows=replies.get('zol-pad');
  if(padRows&&padRows.length<pads.length){
    const ok=new Set(padRows.map(x=>x.id));
    state.feeds['zol-pad'].status='partial';
    for(const i of state.items)if(i.kind==='pad'&&!ok.has(i.id))delete i.inactive;
  }
  if(!previous&&!replies.get('channel'))throw error();
  // Rotate a small batch of public specification pages. A page must point
  // back to the same category, ID and title before adding any attributes.
  const priorRows=new Map((previous?.items||[]).map(x=>[x.id,x]));
  for(const row of state.items){
    const old=priorRows.get(row.id);
    if(old?.sheetCheck)row.sheetCheck=old.sheetCheck;
    if(old?.archiveCheck)row.archiveCheck=old.archiveCheck;
  }
  const missing=state.items.filter(i=>i.param&&!i.inactive&&i.seen===at&&!i.sheet&&
    (!i.sheetCheck||Date.parse(today)-Date.parse(i.sheetCheck)>=14*daily))
    .sort((a,b)=>Object.keys(a.attrs).length-Object.keys(b.attrs).length);
  for(const row of missing.slice(0,sheetLimit)){
    if(signal.aborted)break;
    row.sheetCheck=today;
    try{
      const result=parseSheet(await read(zol+row.param,signal),row);
      if(result){row.attrs={...row.attrs,...result.attrs};row.sheet=result.sheet;}
    }catch{ /* lack of an optional spec page does not invalidate the listing */ }
  }
  // When a published day follows a gap, read a few first-party item histories
  // per cycle and merge observations by date. Limit fan-out for small sites.
  const eligible=state.items.filter(x=>x.source==='channel'&&!x.inactive&&x.seen===at&&
    !seed.books?.has(x.id)&&x.quotes.filter(([day])=>Date.parse(x.date)-Date.parse(day)<30*daily).length<25).sort((a,b)=>
      (a.archiveCheck||'').localeCompare(b.archiveCheck||'')||a.quotes.length-b.quotes.length);
  if(replies.get('channel')){
    for(const item of eligible.filter(x=>!x.archiveCheck||Date.parse(today)-Date.parse(x.archiveCheck)>=7*daily).slice(0,backfill)){
      if(signal.aborted)break;
      item.archiveCheck=today;
      try{
        const history=priceHistory(await read(pricingSite+'/p/'+item.id+'.html',signal),item.id,item.date);
        if(history.length){
          item.quotes=[...new Map([...history,...item.quotes])].sort(sequence);

        }
      }catch{ /* a price history is optional */ }
    }
  }
  assertHardware(state);
  return state;
}
function dateTime(s){return typeof s==='string'&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s;}
function ordered(rows,metric){
  if(!Array.isArray(rows)||!rows.length)return false;
  return rows.every((r,i)=>Array.isArray(r)&&validDay(r[0])&&(!i||r[0]>rows[i-1][0])&&metric(r));
}
function numbers(obj,max=100){
  return obj&&Object.keys(obj).length>0&&Object.entries(obj).every(([k,v])=>/^[a-zA-Z]{1,20}$/.test(k)&&positive(v,max));
}
export function assertHardware(data){
  if(data?.version!==1||!dateTime(data.updatedAt)||!data.marks||!Array.isArray(data.items)||
    !data.items.length||!Object.keys(data.marks).length||!data.feeds)throw error();
  const seen=new Set(),today=dayOf(data.updatedAt);
  for(const [id,feed] of Object.entries(data.feeds)){
    if(!/^(?:channel|(?:inno|rank|zol)-[a-z]+)$/.test(id)||!['ok','partial','unavailable','kept'].includes(feed.status)||
      !dateTime(feed.attempt)||feed.status!=='unavailable'&&(!dateTime(feed.okAt)||!validDay(feed.day)||feed.day>today))throw error();
  }
  for(const [id,ref] of Object.entries(data.marks)){
    if(!Object.hasOwn(sets,ref.kind)||!id.startsWith(sets[ref.kind]+'/')||!/^[a-z-]+\/[a-z0-9-]{1,120}$/.test(id)||
      !safeText(ref.name,142)||!safeText(ref.brand,142)||!validDay(ref.date)||ref.date>today||
      !numbers(ref.scores)||ref.past&&!ordered(ref.past,r=>r.length===2&&r[0]<ref.date&&numbers(r[1]))||
      ref.launch&&!validDay(ref.launch)||ref.rankDate&&(!validDay(ref.rankDate)||ref.rankDate>ref.date)||
      ref.archive&&(!validDay(ref.archive)||ref.archive>=ref.date)||ref.rank!=null&&!positive(ref.rank,100000)||
      !ordered(ref.changes,r=>r.length===4&&r[0]<=ref.date&&r.slice(1).every((v,i)=>v===null||positive(v,i===2?100000:100))))throw error();
  }
  for(const row of data.items){
    const {id,kind,source,attrs}=row;
    if(!kinds.includes(kind)||seen.has(id)||!safeText(row.name,142)||!safeText(row.brand,142)||
      !safeText(row.spec||'',142)||!data.feeds[feedFor(row)]||!dateTime(row.seen)||!validDay(row.date)||row.date>today||
      source==='channel'&&(!/^[a-z]{2,9}-[a-f0-9]{10}$/.test(id)||!id.startsWith((kind==='headset'?'audio':kind)+'-'))||
      source==='zol'&&(!/^z\d{4,9}$/.test(id)||!listings[kind].includes(row.catalog)||
        row.sheet&&(!/^\/\d{1,5}\/\d{4,9}\/param\.shtml$/.test(row.sheet)||row.sheet.split('/')[2]!==id.slice(1)))||
      !['zol','channel'].includes(source)||!attrs||Object.values(attrs).some(v=>
        ![true,false].includes(v)&&!positive(v)&&!safeText(v,142)&&!(Array.isArray(v)&&v.every(s=>/^DDR[345]$/.test(s))))||
      row.score&&data.marks[row.score]?.kind!==kind||row.chip&&(kind!=='laptop'||data.marks[row.chip]?.kind!=='mobile')||
      row.param&&(source!=='zol'||!/^\/\d{1,5}\/\d{4,9}\/param\.shtml$/.test(row.param)||row.param.split('/')[2]!==id.slice(1))||
      row.retiredJD&&(source!=='zol'||!Array.isArray(row.retiredJD)||row.retiredJD.some(j=>!j||!(/^[1-9]\d{5,14}$/.test(j.sku))||
        !ordered(j.quotes,r=>r.length===2&&positive(r[1],250000)&&r[0]<=row.date)||j.quotes.at(-1)[1]!==j.price||j.sku===row.jd?.sku))||
      row.jd&&(source!=='zol'||!(/^[1-9]\d{5,14}$/.test(row.jd.sku))||!positive(row.jd.price,250000)||
        !ordered(row.jd.quotes,r=>r.length===2&&positive(r[1],250000))||row.jd.quotes.at(-1)[0]!==row.date||
        row.jd.quotes.at(-1)[1]!==row.jd.price)||
      !ordered(row.quotes,r=>r.length===2&&positive(r[1],250000))||
      row.quotes.at(-1)[0]!==row.date||row.quotes.at(-1)[1]!==row.price||
      row.ticks&&(!Array.isArray(row.ticks)||!row.ticks.every(t=>dateTime(t[0])&&positive(t[1],250000))))throw error();
    seen.add(id);
  }
  return true;
}
export async function updateHardware(root,options){
  const path=join(root,'data','hardware.json');
  const previous=existsSync(path)?JSON.parse(readFileSync(path,'utf8')):null;
  if(previous)assertHardware(previous);
  const data=await collectHardware(previous,options);
  const raw=JSON.stringify(data)+'\n';
  if(Buffer.byteLength(raw)>15*1024*1024)throw error();
  writeFileSync(path+'.tmp',raw);
  renameSync(path+'.tmp',path);
  console.log('硬件报价',data.items.filter(x=>!x.inactive).length,'项，评分档案',Object.keys(data.marks).length,
    '项，正常来源',Object.values(data.feeds).filter(x=>x.status==='ok').length+'/'+Object.keys(data.feeds).length);
  return data;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  updateHardware(fileURLToPath(new URL('./site',import.meta.url))).catch(()=>{
    console.error('硬件数据更新未完成，保留现有文件');process.exitCode=1;
  });
}
