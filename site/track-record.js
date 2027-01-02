// 抓取与旧备份的单期预览共用同一份投影。只保存身份、数值和核对所需的时间，不复制解读。
import {sourceDefinitions as ballots,buildIndex} from './consensus.js?v=54';

const METHOD='infodiff-ai-v1';
const LAUNCH=Date.parse('2026-12-26T09:22:18Z'); // 273e90f 在 main 上启用总榜 v1
const day=86400000;
const finite=Number.isFinite;
const dateOK=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)&&finite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const validMonth=s=>typeof s==='string'&&/^\d{4}-(?:0[1-9]|1[0-2])$/.test(s);
const beijing=at=>typeof at==='string'&&finite(Date.parse(at))?new Date(Date.parse(at)+8*3600000).toISOString().slice(0,10):'';
const shaOK=sha=>typeof sha==='string'&&/^[a-f0-9]{40}$/.test(sha);
const positive=n=>Number.isSafeInteger(n)&&n>0;
const text=v=>typeof v==='string'?v.trim().slice(0,240):'';
const route=v=>/^[\w.~-]+\/[\w.:+~-]+$/.test(text(v))?text(v):'';
const quote=v=>finite(v)&&v>=0;
const list=b=>Array.isArray(b?.items)?b.items.filter(r=>r&&text(r.name)&&!r.agent&&!r.effort):[];
const cleanName=r=>text(r.name).replace(/^([^:]+):\s+/, (prefix,org)=>
  [text(r.vendor),text(r.company)].some(v=>v.toLowerCase()===org.toLowerCase())?'':prefix);
const identity=r=>JSON.stringify([text(r.company||r.vendor).toLowerCase(),cleanName(r).toLowerCase()]);

// v4 只留下 BenchLM 的 slug。只从最早有结构化字段的同源记录取身份，不移入新成绩或报价。
function legacyNames(board) {
  const names=new Map();
  if(board?.source!=='BenchLM · BenchAlign'||board.metric!=='score'||board.stale)return names;
  for(const row of list(board)) {
    const slug=text(row.model);
    if(slug)names.set(slug,names.has(slug)?null:{
      name:row.name,company:row.company,vendor:row.vendor,openRouterId:route(row.openRouterId)
    });
  }
  return names;
}
function adaptOld(data,names) {
  const convert=(key,source,metric,transform)=> {
    const b=data[key];
    if(b?.source!==source||b.metric&&b.metric!==metric)return null;
    return {...b,metric,updatedAt:b.updatedAt||data.updatedAt,items:list(b).map(transform)};
  };
  const routed=r=>({...r,openRouterId:route(r.model)});
  return {date:data.date,updatedAt:data.updatedAt,
    text:convert('text','OpenRouter · design_arena(models)','elo',routed),
    image:convert('image','OpenRouter · design_arena(image)','elo',routed),
    intelligence:convert('intelligence','Artificial Analysis · Intelligence Index','intelligence',routed),
    benchlm:data.schemaVersion===4?convert('benchlm','BenchLM 聚合榜','score',r=>({...r,...names.get(r.name)})):null,
    epoch:data.schemaVersion===4?convert('epoch','Epoch AI · ECI 能力指数','eci',r=>r):null};
}
function extra(key,b,old) {
  if(!text(b.title)&&!old)return;
  if(old) {
    // 老版 text 混合了不同设计赛道，原名次不具有可比性。
    if(key==='image')return ['legacyImage','DesignArena · 旧图像榜','elo','Elo'];
    return;
  }
  if(key.startsWith('benchlm_')&&key==='benchlm_'+b.category&&b.source==='BenchLM · BenchAlign')
    return [key,text(b.title),'score',''];
  if(key.startsWith('aa_')&&key==='aa_'+b.index&&b.source==='Artificial Analysis · OpenRouter')
    return [key,text(b.title),'intelligence',''];
  if(b.source==='DesignArena · OpenRouter'&&
      (key===`arena_${b.arena}_${b.category}`||b.arena==='models'&&
        ((key==='text'&&b.category==='website')||(key==='image'&&b.category==='image'))))
    return [key,'DesignArena · '+text(b.title),'elo','Elo'];
}
function newBook(month) {
  return {schema:1,method:METHOD,month,models:[],metrics:{},snapshots:[]};
}
function takeSnapshot(book,raw,sha=null,names=new Map()) {
  if(!raw||raw.stale||!dateOK(raw.date)||beijing(raw.updatedAt)!==raw.date||book.month!==raw.date.slice(0,7))return null;
  const old=(raw.schemaVersion??1)<5;
  const data=old?adaptOld(raw,names):raw;
  const index=buildIndex(data);
  const snap={date:data.date,at:data.updatedAt,sha,legacy:old,backcast:Date.parse(data.updatedAt)<LAUNCH,
    ranked:[],prices:[],series:{},sources:{},voters:index.sources.filter(s=>!s.reason).map(s=>s.key)};
  const known=new Map(book.models.map(([id],i)=>[id,i]));
  const identities=new Map(),seenQuotes=new Map(),supplement=new Map(),coreAA=new Set();
  function model(id,name,company) {
    if(!known.has(id)) {
      known.set(id,book.models.length);
      book.models.push([id,text(name)||id,text(company)]);
    }
    return known.get(id);
  }
  function remember(map,key,value) {
    if(!map.has(key))map.set(key,value);
    else if(JSON.stringify(map.get(key))!==JSON.stringify(value))map.set(key,null);
  }
  function save(key,label,unit,board,i,score,rank,side=false) {
    if(!book.metrics[key])book.metrics[key]=[label,unit||''];
    if(!snap.series[key]) {
      snap.series[key]=[];
      snap.sources[key]=[dateOK(board.date)?board.date:null,beijing(board.updatedAt)?board.updatedAt:null];
    }
    // [月内型号序号, 原分, 原榜名次?, 仅有旁表原分?]。无名次绝不根据数组位置补齐。
    const point=[i,score];
    if(positive(rank))point.push(rank);
    if(side)point.push(null,1);
    snap.series[key].push(point);
  }
  for(const rec of [...index.ranked,...index.watch]) {
    if(!rec.count&&!rec.quote)continue;
    const i=model(rec.id,rec.name,rec.company);
    remember(identities,identity(rec),i);
    if(rec.rank)snap.ranked.push([i,rec.rank,rec.score,rec.pairs.size,rec.best,rec.worst]);
    for(const s of index.sources) {
      const point=rec.results.get(s.key);
      if(point)save(s.key,s.label,s.unit,s.board,i,point.score,point.rank);
    }
    if(rec.results.has('intelligence')||rec.repeated.has('intelligence'))coreAA.add(i);
  }
  const boards={...data.boards,text:data.text,image:data.image,intelligence:data.intelligence,benchlm:data.benchlm,epoch:data.epoch};
  for(const [key,b] of Object.entries(boards)) {
    if(!b||b.stale||!Array.isArray(b.items))continue;
    const age=(Date.parse(data.date)-Date.parse(b.date||beijing(b.updatedAt)))/day;
    if(!finite(age)||age< -1||age>45)continue;
    const def=extra(key,b,old),scores=new Map();
    const withAA=old?key==='text':b.source==='DesignArena · OpenRouter'||key==='fresh'&&b.source==='OpenRouter';
    for(const row of list(b)) {
      const id=route(row.openRouterId);
      const i=id?model(id,cleanName(row),row.company||row.vendor):identities.get(identity(row));
      if(!Number.isInteger(i))continue;
      if(id&&(quote(row.priceIn)||quote(row.priceOut)))
        remember(seenQuotes,i,[quote(row.priceIn)?row.priceIn:null,quote(row.priceOut)?row.priceOut:null,old?-1:row.tieredPrice?1:0]);
      if(id&&withAA&&!coreAA.has(i)&&finite(row.intelligence)&&row.intelligence>=0)
        remember(supplement,i,row.intelligence);
      if(def&&b.metric===def[2]&&finite(row[b.metric]))remember(scores,i,[row[b.metric],row.rank]);
    }
    for(const [i,pair] of scores)if(pair)save(def[0],def[1],def[3],b,i,...pair);
  }
  for(const [i,value] of supplement)if(value!=null)
    save('intelligence','AA 智能指数','',data.intelligence||data,i,value,null,true);
  // [型号, 每百万输入, 每百万输出, -1 旧版精度 / 0 标准 / 1 阶梯]。同一期出现矛盾报价时弃用该条。
  for(const [i,pair] of seenQuotes)if(pair)snap.prices.push([i,...pair]);
  return snap.prices.length||Object.keys(snap.series).length?snap:null;
}

const allowedKey=key=>/^(?:benchlm_[a-zA-Z]+|aa_[a-z_]+_index|arena_(?:models|agents)_[a-z0-9-]+|text|image|legacyImage)$/.test(key)||ballots.some(b=>b.key===key);
const object=v=>v&&typeof v==='object'&&!Array.isArray(v);
function validBook(book) {
  if(book?.schema!==1||book.method!==METHOD||!validMonth(book.month)||!Array.isArray(book.snapshots)||!book.snapshots.length||
    !object(book.metrics)||!Object.entries(book.metrics).every(([k,p])=>allowedKey(k)&&Array.isArray(p)&&text(p[0])&&['','%','Elo'].includes(p[1]))||
    !Array.isArray(book.models)||!book.models.every(p=>Array.isArray(p)&&p.length===3&&p.every(s=>typeof s==='string')&&text(p[0])&&text(p[1]))||
    new Set(book.models.map(m=>m[0])).size!==book.models.length)return false;
  const rows=(values,check)=>Array.isArray(values)&&values.every(p=>Array.isArray(p)&&Number.isInteger(p[0])&&p[0]>=0&&
    p[0]<book.models.length&&check(...p))&&new Set(values.map(p=>p[0])).size===values.length;
  const commits=new Set();
  let last=0;
  for(const s of book.snapshots) {
    if(!dateOK(s?.date)||!s.date.startsWith(book.month)||s.date!==beijing(s.at)||Date.parse(s.at)<last||
      s.digest!==undefined&&(typeof s.digest!=='string'||!/^[0-9a-f]{64}$/.test(s.digest))||
      s.sha!==null&&(!shaOK(s.sha)||commits.has(s.sha))||typeof s.legacy!=='boolean'||s.backcast!==(Date.parse(s.at)<LAUNCH)||
      !object(s.series)||!object(s.sources)||!Array.isArray(s.voters)||!s.voters.every(k=>ballots.some(b=>b.key===k))||
      new Set(s.voters).size!==s.voters.length||s.voters.includes('benchlm')&&s.voters.includes('benchGecko')||
      !rows(s.prices,(_,a,b,t)=>(quote(a)||a===null)&&(quote(b)||b===null)&&(a!==null||b!==null)&&[-1,0,1].includes(t))||
      !rows(s.ranked,(_,r,v,n,b,w)=>positive(r)&&r<=s.ranked.length&&finite(v)&&v>=0&&v<=100&&positive(n)&&n>=2&&n<s.ranked.length&&
         positive(b)&&positive(w)&&b<=r&&r<=w&&w<=s.ranked.length))return false;
    if(s.sha)commits.add(s.sha);
    last=Date.parse(s.at);
    if(!s.prices.length&&!Object.keys(s.series).length)return false;
    for(const [key,points] of Object.entries(s.series)) {
      const stamp=s.sources[key];
      if(!Object.hasOwn(book.metrics,key)||!Array.isArray(stamp)||stamp[0]!==null&&!dateOK(stamp[0])||stamp[1]!==null&&!beijing(stamp[1])||
        !rows(points,(_,v,r,side)=>finite(v)&&(r==null||positive(r))&&(side===undefined||side===1&&key==='intelligence'&&r===null)))return false;
    }
  }
  return true;
}
function summarize(book) {
  const last=[...new Map(book.snapshots.map(s=>[s.date,s])).values()];
  return {key:book.month,start:last[0].date,end:last.at(-1).date,at:last.at(-1).at,count:book.snapshots.length,days:last.length,
    rankDays:last.filter(s=>s.ranked.length).length,priceDays:last.filter(s=>s.prices.length).length};
}
function validCatalog(c) {
  return c?.schema===1&&c.method===METHOD&&Array.isArray(c.months)&&c.months.length>0&&
    c.months.every((m,i)=>validMonth(m?.key)&&(!i||m.key>c.months[i-1].key)&&dateOK(m.start)&&dateOK(m.end)&&
      m.start.startsWith(m.key)&&m.end.startsWith(m.key)&&m.start<=m.end&&m.end===beijing(m.at)&&
      positive(m.days)&&positive(m.count)&&m.count>=m.days&&m.days<=31&&
      [m.rankDays,m.priceDays].every(n=>Number.isInteger(n)&&n>=0&&n<=m.days));
}

export {METHOD,newBook,takeSnapshot,legacyNames,dateOK,shaOK,validBook,validCatalog,summarize};
