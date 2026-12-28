// Only enrich the current seasonal selection. Do not crawl individual shows or store user data.
import {loadMalSnapshot,recentSnapshot} from './mal-archive.mjs';
const validId=n=>Number.isSafeInteger(n)&&n>0;
const votes=n=>Number.isSafeInteger(n)&&n>0&&n<=100_000_000;
const score=n=>Number.isFinite(n)&&n>0&&n<=10;
const dates=/^\d{4}-\d\d-\d\d$/;
const day=86400000;
const near=(a,b,n=0)=>dates.test(a)&&dates.test(b)&&Math.abs(Date.parse(a)-Date.parse(b))<=n*day;
const key=name=>typeof name==='string'?name.normalize('NFKC').replace(/\s+/gu,'').toLowerCase():'';
const wait=t=>new Promise(resolve=>setTimeout(resolve,t));
const agent='wuge1481/infodiff/39 (+https://github.com/wuge1481/infodiff)';
const seasons={WINTER:'winter',SPRING:'spring',SUMMER:'summer',FALL:'fall'};
const platforms=['bgm','mal'];
const clean=s=>typeof s==='string'&&!/[<>\u0000-\u001f]/u.test(s)?s.trim().slice(0,128):'';

export function countRatings(bins){
  if(!Array.isArray(bins)||!bins.length||bins.length>10)return null;
  const seen=new Set();
  let total=0;
  for(const bin of bins){
    if(!bin||!Number.isInteger(bin.score)||bin.score<10||bin.score>100||bin.score%10||seen.has(bin.score)||
        !Number.isInteger(bin.amount)||bin.amount<0)return null;
    seen.add(bin.score);total+=bin.amount;
  }
  return votes(total)?total:null;
}

function unique(map,k,v){
  if(k)map.set(k,map.has(k)&&map.get(k)!==v?null:v);
}
function exactKey(name,d){
  const n=key(name);
  return n&&dates.test(d)?n+'/'+d:'';
}

export function joinBangumi(items,subjects,mapping,today){
  const grouped=new Map(),mapped=new Map(),names=new Map();
  const used=new Map();
  for(const row of mapping){
    if(!Array.isArray(row?.sites))continue;
    const ids=k=>[...new Set(row.sites.filter(s=>s?.site===k&&/^[1-9]\d{0,8}$/.test(s.id)).map(s=>Number(s.id)))];
    const ani=ids('aniList'),bgm=ids('bangumi'),mal=ids('mal');
    if(ani.length===1&&bgm.length===1&&mal.length<=1)unique(mapped,ani[0],bgm[0]+'/'+(mal[0]||0));
  }
  for(const r of subjects){
    if(!validId(r?.id)||r.type!==2||r.nsfw||!dates.test(r.date)||!key(r.name))continue;
    const old=grouped.get(r.id);
    const complete=s=>score(s?.rating?.score)&&votes(s?.rating?.total);
    if(!old||(!complete(old)&&complete(r)))grouped.set(r.id,r);
    unique(names,exactKey(r.name,r.date),r.id);
  }
  const out=new Map();
  for(const it of items){
    if(!validId(it.id)||!dates.test(it.start)||it.start>today||it.status==='NOT_YET_RELEASED')continue;
    const byName=names.get(exactKey(it.titleNative,it.start));
    const via=mapped.get(it.id);
    if(via===null)continue;
    const [bgm,mal]=via?via.split('/').map(Number):[];
    if((mal&&it.idMal&&mal!==it.idMal)||(bgm&&byName&&bgm!==byName))continue;
    const s=grouped.get(bgm||byName);
    if(!s||!near(it.start,s.date,bgm?7:0))continue;
    const value=s.rating?.score,count=s.rating?.total;
    if(!score(value)||!votes(count))continue;
    unique(used,s.id,it.id);
    out.set(it.id,{id:s.id,score:value,count,asOf:today,name:clean(s.name_cn),match:bgm?'ids':'exact'});
  }
  // A split season can be one entry on one site and two on another. Avoid assigning it twice.
  for(const [id,r] of out)if(used.get(r.id)!==id)out.delete(id);
  return out;
}

export function joinMal(items,shows,today){
  const byId=new Map(),out=new Map();
  for(const it of items)if(validId(it.idMal))unique(byId,it.idMal,it.id);
  const own=new Map(items.map(it=>[it.id,it]));
  for(const s of shows){
    const it=own.get(byId.get(s?.mal_id));
    if(!it||it.status==='NOT_YET_RELEASED'||it.start>today||!score(s.score)||!votes(s.scored_by))continue;
    const aired=typeof s.aired?.from==='string'?s.aired.from.slice(0,10):'';
    if(!near(it.start,aired,14))continue;
    out.set(it.id,{id:s.mal_id,score:s.score,count:s.scored_by,asOf:today,match:'mal'});
  }
  return out;
}

async function readText(url,limit=3500000,accept='application/json'){
  const r=await fetch(url,{headers:{'User-Agent':agent,Accept:accept},redirect:'error',signal:AbortSignal.timeout(18000)});
  if(!r.ok||Number(r.headers.get('content-length'))>limit)throw Error('HTTP '+r.status);
  const chunks=[];let size=0;
  for await(const chunk of r.body){
    if((size+=chunk.length)>limit)throw Error('oversize');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}
const json=async url=>JSON.parse(await readText(url));

async function china(list,calendar,today,read,pause){
  const subjects=[],links=[];
  if(calendar?.status==='ok')for(const d of calendar.days)for(const t of d.items){
    subjects.push({id:t.id,type:2,date:t.airDate,name:t.name,name_cn:t.nameCn,rating:{total:t.votes,score:t.score}});
  }
  const counts=new Map();
  for(const it of list){
    const month=it.start.slice(0,7);
    counts.set(month,(counts.get(month)||0)+1);
  }
  // Prioritize premiere months even when the API only serves a few pages.
  const months=[...counts.keys()].sort((a,b)=>counts.get(b)-counts.get(a)||b.localeCompare(a));
  let errors=0,pages=0,mappingMiss=0;
  for(const m of months.slice(0,10)){
    const [year,month]=m.split('-').map(Number);
    if(!year||month<1||month>12)continue;
    // Optional CC BY 4.0 lookup for a verified pair of work identifiers, never for scores.
    if(mappingMiss<2)try{
      const records=await read('https://raw.githubusercontent.com/bangumi-data/bangumi-data/master/data/items/'+m.replace('-','/')+'.json');
      if(!Array.isArray(records))throw Error();
      links.push(...records.slice(0,500));
    }catch{mappingMiss++}
    for(let offset=0;offset<100;offset+=50){
      try{
        if(pages+errors)await pause(1000);
        const res=await read('https://api.bgm.tv/v0/subjects?type=2&year='+year+'&month='+month+'&sort=rank&limit=50&offset='+offset);
        if(!Array.isArray(res?.data)||!res.data.length)throw Error();
        pages++; subjects.push(...res.data.slice(0,50));
        if(res.total<=offset+50||res.data.length<50)break;
      }catch(e){errors+=1;if(e.message==='HTTP 429'||errors>=2)return {rows:joinBangumi(list,subjects,links,today),errors,pages,mappingMiss};break}
    }
  }
  return {rows:joinBangumi(list,subjects,links,today),errors,pages,mappingMiss};
}

async function globalScores(list,quarters,today,read,pause){
  const shows=[];
  let pages=0,errors=0;
  // MAL IDs already arrive with AniList. Use Jikan's public season listings with deliberate spacing.
  const active=new Set(list.filter(it=>validId(it.idMal)).map(it=>it.id));
  outer: for(const q of [...quarters].reverse()){
    if(!Object.hasOwn(seasons,q.season)||!Number.isInteger(q.year)||!q.items.some(it=>active.has(it.id)))continue;
    for(let page=1;page<=4;page++){
      try{
        if(pages+errors)await pause(1400);
        const res=await read('https://api.jikan.moe/v4/seasons/'+q.year+'/'+seasons[q.season]+'?sfw=true&limit=25&page='+page);
        if(!Array.isArray(res?.data)||!res.data.length)throw Error();
        pages++; shows.push(...res.data.slice(0,25));
        if(!res.pagination?.has_next_page)break;
      }catch(e){errors++;if(errors>=2||e.message==='HTTP 429')break outer;break}
    }
  }
  return {rows:joinMal(list,shows,today),pages,errors};
}

async function withBackup(list,quarters,today,read,pause,archive){
  const primary=await globalScores(list,quarters,today,read,pause);
  const missing=list.filter(it=>validId(it.idMal)&&!primary.rows.has(it.id));
  if(!missing.length||!archive)return primary;
  try{
    const {rows,snapshot}=await archive(list,today,readText);
    if(!recentSnapshot(snapshot,today))return primary;
    const fallback=joinMal(list,rows,snapshot.date);
    let count=0;
    for(const [id,item] of fallback){
      if(primary.rows.has(id))continue;
      primary.rows.set(id,{...item,match:'snapshot'});
      count++;
    }
    if(count)primary.snapshot={revision:snapshot.revision,date:snapshot.date,count};
  }catch{/* Keep live results and existing dated records if the archive is down. */}
  return primary;
}

export async function collectRatings(data,previous,{read=json,pause=wait,archive=read===json?loadMalSnapshot:null}={}){
  const today=data.today,all=new Map();
  for(const q of data.quarters)for(const it of q.items)if(!q.stale||!all.has(it.id))all.set(it.id,it);
  const list=[...all.values()].filter(it=>validId(it.id)&&dates.test(it.start)&&it.start<=today&&it.status!=='NOT_YET_RELEASED');
  const eligible=new Map(list.map(t=>[t.id,t]));
  const before=previous?.ratings||{},entries={};
  async function update(site,collect){
    const old=before[site];
    // The regular site refresh runs several times each day. Reuse a healthy daily result.
    const sameDay=old?.checked===today&&(old.status==='ok'||site==='mal'&&old.status==='partial'&&
      recentSnapshot(old.snapshot,today)&&old.snapshot.count>0);
    let result={rows:new Map(),errors:0,pages:0};
    if(!sameDay&&list.length)try{result=await collect()}catch{result.errors++}
    let retained=0;
    const claimed=new Set([...result.rows.values()].map(r=>r.id));
    for(const [id,it] of eligible){
      let row=result.rows.get(id);
      const earlier=before.entries?.[id];
      const prior=earlier?.[site];
      if(!row&&earlier?.start===it.start&&validId(prior?.id)&&!claimed.has(prior.id)&&
          (site!=='mal'||prior.id===it.idMal)&&score(prior.score)&&votes(prior.count)&&
          near(prior.asOf,today,14)&&prior.asOf<=today){
        row={...prior};
        const archived=prior.match==='snapshot'&&site==='mal'&&recentSnapshot(old?.snapshot,today)&&prior.asOf===old.snapshot.date;
        if(!sameDay||prior.stale||(prior.asOf!==today&&!archived)){row.stale=true;retained++}
        claimed.add(row.id);
      }
      if(!row)continue;
      (entries[id]??={start:it.start})[site]=row;
    }
    if(sameDay){
      const next={...old,retained};
      if(old.snapshot){
        const count=Object.values(entries).filter(e=>e.mal?.match==='snapshot'&&!e.mal.stale).length;
        if(count)next.snapshot={...old.snapshot,count};
        else delete next.snapshot;
      }
      return next;
    }
    const status=!list.length?'empty':result.rows.size?(result.errors?'partial':'ok'):retained?'stale':result.errors?'error':'empty';
    return {status,checked:today,pages:result.pages,errors:result.errors,retained,
      ...(site==='bgm'?{mappingMiss:result.mappingMiss||0}:result.snapshot?{snapshot:result.snapshot}:{})};
  }
  const [bgm,mal]=await Promise.all([
    update('bgm',()=>china(list,data.bangumi,today,read,pause)),
    update('mal',()=>withBackup(list,data.quarters,today,read,pause,archive)),
  ]);
  data.ratings={version:1,bgm,mal,entries};
  for(const site of platforms){
    const meta=data.ratings[site];
    const count=Object.values(entries).filter(row=>row[site]).length;
    const name=site==='mal'?(meta.snapshot?'MyAnimeList · 含档案':'MyAnimeList · Jikan'):'Bangumi 评分';
    data.sources.push({id:site+'Scores',name,home:site==='mal'?'https://myanimelist.net/':'https://bgm.tv/',status:meta.status,count});
  }
}
