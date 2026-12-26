import {dateOK} from './track-record.js?v=34';

const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const revision=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
const stamp=x=>typeof x==='string'&&dateOK(x.slice(0,10))&&/T\d\d:\d\d:\d\dZ$/.test(x)&&Number.isFinite(Date.parse(x));
const count=x=>Number.isSafeInteger(x)&&x>=0;
const dict=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
const price=n=>n===null||Number.isFinite(n)&&n>=0;
function check(ok) {if(!ok)throw Error('历年增量校验失败');}
const nameOK=s=>typeof s==='string'&&s.length<=1024&&!/[\0-\x1f]/.test(s);
function checkUpdateIndex(index,catalog) {
  check(index?.schema===1&&hash(index.baseline)&&dict(index.tracks)&&dict(index.sources));
  for(const name of ['arena','swe','router','ledger']) {
    const data=index.sources[name];
    check(stamp(data?.attempt)&&count(data.added)&&Array.isArray(data.pending)&&
      data.pending.every(x=>x==='source'||dateOK(x)||name==='arena'&&/^[a-z_0-9]+$/.test(x))&&
      (data.success===undefined?data.pending.length:stamp(data.success)&&data.success<=data.attempt)&&
      (data.through===undefined||dateOK(data.through))&&(data.asOf===undefined||dateOK(data.asOf))&&
      (data.retry===undefined||Array.isArray(data.retry)&&data.retry.every(pair=>
        Array.isArray(pair)&&pair.length===2&&revision(pair[0])&&stamp(pair[1])))&&
      (data.revision===undefined||revision(data.revision)));
  }
  for(const [id,years] of Object.entries(index.tracks)) {
    check(catalog.tracks.some(t=>t.id===id)&&dict(years));
    for(const [year,m] of Object.entries(years)) {
      check(/^20\d\d$/.test(year)&&hash(m?.sha256)&&count(m.bytes)&&m.bytes>0&&m.bytes<=16*1024*1024&&
        count(m.periods)&&count(m.rows)&&count(m.changes)&&(m.periods||m.changes));
    }
  }
  return index;
}

function supplementName(id,year) {
  check(/^[a-z][a-z0-9-]{0,79}$/.test(id)&&/^20\d\d$/.test(year));
  return `series-${id}-${year}.json`;
}

function checkPart(part,meta,year,info) {
  const model=i=>count(i)&&i<part.models.length;
  const date=x=>dateOK(x)&&x.startsWith(year);
  check(part?.schema===1&&part.id===meta.id&&part.year===year&&count(part.conflicts)&&count(part.missing)&&
    Array.isArray(part.days)&&part.days.length===info.periods&&Array.isArray(part.events)&&part.events.length===info.changes&&
    Array.isArray(part.models)&&part.models.every(r=>Array.isArray(r)&&r.length===3&&r[0]&&r[1]&&r.every(nameOK)));
  const source=meta.source;
  let prev='',n=0;
  for(const [day,rows,sha,at] of part.days) {
    check(date(day)&&prev<day&&revision(sha)&&Array.isArray(rows)&&rows.length&&
      (source==='arena'?at===undefined:stamp(at)&&at.startsWith(day)));
    const seen=new Set();
    for(const row of rows) {
      const [i,a,b]=row;
      check(model(i)&&!seen.has(part.models[i][0])&&row.length===(source==='arena'?6:3));
      seen.add(part.models[i][0]);
      if(source==='router')check(price(a)&&price(b)&&(a!==null||b!==null));
      else {
        check(Number.isFinite(b)&&(source==='aa'?a===null:count(a)&&a>0));
        if(source==='swe')check(b>=0&&b<=100);
        if(source==='arena')check(row.slice(3).every(x=>x===null||Number.isFinite(x)));
      }
    }
    prev=day;
    n+=rows.length;
  }
  check(n===info.rows);
  prev='';
  for(const [i,day,a,b,sha] of part.events) {
    check(source==='router'&&model(i)&&date(day)&&day>=prev&&price(a)&&price(b)&&revision(sha));
    prev=day;
  }
  return part;
}

// Each volume has its own row numbers. Join only by full source identity, never by display name.
function mergeParts(meta,board,parts) {
  if(!parts.length)return {meta,board};
  const models=board.models.map(([id,name,org,labels])=>[id,name,org,labels?.map(row=>[...row])||[[meta.start,name]]]);
  const ids=new Map(models.map(([id],i)=>[id,i]));
  // A late insertion may have a different label. Restore the original name on subsequent original dates.
  if(parts.some(part=>part.days.some(([d])=>d<meta.end))) {
    for(const [day,rows] of board.days)for(const [i] of rows) {
      const [,name,,labels]=board.models[i];
      models[i][3].push([day,labels?.findLast(([start])=>start<=day)?.[1]||name]);
    }
  }
  const days=[...board.days],dates=new Set(days.map(d=>d[0]));
  const events=new Map((board.events||[]).map(([i,points])=>[i,[...points]]));
  let conflicts=meta.conflicts||0,missing=meta.missing||0;
  for(const part of parts) {
    const lookup=part.models.map(([id,name,org])=>{
      if(!ids.has(id)) {
        ids.set(id,models.length);
        models.push([id,name,org,[]]);
      }
      return ids.get(id);
    });
    for(const [day,rows,...proof] of part.days) {
      check(!dates.has(day));
      dates.add(day);
      days.push([day,rows.map(([i,...values])=>{
        const idx=lookup[i];
        models[idx][3].push([day,part.models[i][1]]);
        return [idx,...values];
      }),...proof]);
    }
    for(const [i,...point] of part.events) {
      const idx=lookup[i];
      if(!events.has(idx))events.set(idx,[]);
      events.get(idx).push(point);
    }
    conflicts+=part.conflicts;
    missing+=part.missing;
  }
  const chronological=(a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0;
  days.sort(chronological);
  for(const m of models) {
    const labels=m[3].sort(chronological);
    m[3]=labels.filter((row,i)=>!i||row[1]!==labels[i-1][1]);
    if(labels.length)m[1]=labels.at(-1)[1];
    if(m[3].length<2)m.pop();
  }
  const out={...meta,start:days[0][0],end:days.at(-1)[0],models:models.length,periods:days.length,
    rows:days.reduce((n,row)=>n+row[1].length,0),conflicts,missing};
  const result={...board,days,models};
  if(events.size) {
    result.events=[...events];
    out.changes=0;
    for(const points of events.values()) {
      points.sort(chronological);
      out.changes+=points.length;
      const end=points.at(-1)?.[0];
      if(end&&(!out.asOf||end>out.asOf))out.asOf=end;
    }
  }
  return {meta:out,board:result};
}

export {checkUpdateIndex,supplementName,checkPart,mergeParts};
