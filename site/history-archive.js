import {checkUpdateIndex,supplementName,checkPart,mergeParts} from './series-updates.js?v=48';
import {byDays,csvCell} from './trend-data.js?v=48';
import {dateOK} from './track-record.js?v=48';

const periods={ '6m':'半年','1y':'一年',all:'全部',custom:'自选' };
const sources={arena:'Arena',router:'OpenRouterList',design:'DesignArena',aa:'Artificial Analysis',swe:'SWE-bench'};
const hf='https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset';
const gh='https://github.com/jvrck/openrouterlist';
const swe='https://github.com/SWE-bench/swe-bench.github.io';
const priceNames={input:'输入单价',output:'输出单价',mix:'组合用量'};
const sha=v=>/^[0-9a-f]{40}$/.test(v);
const validKey=v=>/^[a-z][a-z0-9-]{0,79}$/.test(v);
const ranked=m=>m.source!=='router'&&m.source!=='aa';
const eventLedger=(catalog,rev)=>`${gh}/blob/${sha(rev)?rev:catalog.router}/data/history/prices.json`;
function evidence(data,day) {
  if(data.meta.source==='arena')
    return `${hf}/blob/${sha(day.sha)?day.sha:data.catalog.arena}/${data.meta.subset}/full-00000-of-00001.parquet`;
  if(!sha(day.sha))return '';
  return data.meta.source==='swe'?`${swe}/blob/${day.sha}/data/leaderboards.json`:`${gh}/blob/${day.sha}/data/output.json`;
}
function archiveState(fragment='') {
  const p=new URLSearchParams(fragment.slice(0,3000));
  const get=k=>(p.get(k)||'').slice(0,560);
  const day=k=>dateOK(get(k))?get(k):'';
  const range=get('range');
  return {track:validKey(get('track'))?get('track'):'text',range:Object.hasOwn(periods,range)||/^20\d\d$/.test(range)?range:'1y',
    a:get('a'),b:get('b'),mode:['score','lead'].includes(get('mode'))?get('mode'):'rank',metric:Object.hasOwn(priceNames,get('metric'))?get('metric'):'input',
    from:day('from'),to:day('to'),on:get('on')==='latest'?'latest':day('on')};
}
function archiveLink(cfg) {
  const p=new URLSearchParams();
  for(const key of ['track','mode','metric','range','a','b','on','from','to'])if(cfg[key])p.set(key,cfg[key]);
  return '#trends/archive/'+p;
}
function filePath(meta) {
  return `./series/${meta.id}-${meta.sha256.slice(0,12)}.json.gz`;
}
function validIndex(c) {
  return c?.schema===1&&sha(c.arena)&&sha(c.router)&&Array.isArray(c.tracks)&&c.tracks.some(t=>t?.id==='text')&&
    c.tracks.every(t=>t&&validKey(t.id)&&Object.hasOwn(sources,t.source)&&/^[0-9a-f]{64}$/.test(t.sha256)&&
      dateOK(t.start)&&dateOK(t.end)&&t.start<=t.end&&typeof t.name==='string'&&typeof t.group==='string'&&
      typeof t.unit==='string'&&(t.source!=='arena'||/^[a-z0-9_]+$/.test(t.subset)&&/^[a-z0-9_-]+$/.test(t.category)));
}
// 某些 WebKit 断网时会在请求到达 Service Worker 前拦截。仅回读本站同一分卷的完整地址。
async function offlineArchive(path,load,decode=reply=>reply) {
  async function cached() {
    try {
      if(!globalThis.navigator?.serviceWorker?.controller)return null;
      const url=new URL(path,location.href);
      const {rescueFile}=await import('./rescue-store.js?v=48');
      const version=new URL(import.meta.url).searchParams.get('v');
      const hit=await rescueFile(url)||await caches.match(url,{cacheName:'infodiff-reader-v'+version});
      if(hit?.ok)return await decode(hit);
    } catch { /* 无缓存权限，保持正常加载与错误处理 */ }
    return null;
  }
  if(globalThis.navigator?.onLine===false) {
    const hit=await cached();
    if(hit)return hit;
  }
  try {return await load(path);}
  catch(error) {
    const hit=await cached();
    if(hit)return hit;
    throw error;
  }
}
async function verifiedJSON(res,info) {
  if(!res.ok)throw Error('找不到分卷');
  let raw=new Uint8Array(await res.arrayBuffer());
  if(raw[0]===31&&raw[1]===139) {
    if(typeof DecompressionStream!=='function')throw Error('gzip');
    const stream=new Response(raw).body.pipeThrough(new DecompressionStream('gzip'));
    raw=new Uint8Array(await new Response(stream).arrayBuffer());
  }
  if(globalThis.crypto?.subtle) {
    const bytes=await crypto.subtle.digest('SHA-256',raw);
    const hash=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
    if(hash!==info.sha256)throw Error('分卷校验失败');
  }
  return JSON.parse(new TextDecoder().decode(raw));
}
async function readTrack(meta,refresh=false) {
  const res=await offlineArchive(filePath(meta),path=>fetch(path,{cache:refresh?'reload':'default',signal:AbortSignal.timeout(30000)}));
  return verifiedJSON(res,meta);
}

async function readSupplement(meta,year,info) {
  const path='./data/'+supplementName(meta.id,year);
  const res=await offlineArchive(path,url=>fetch(url+'?rev='+info.sha256.slice(0,24),
    {cache:'no-store',signal:AbortSignal.timeout(30000)}));
  return checkPart(await verifiedJSON(res,info),meta,year,info);
}
async function loadArchive(cfg,readJson,previous,refresh=false,read=readTrack) {
  let catalog,updates=null;
  const requested=cfg.track;
  const old=previous?.board&&previous.requested===requested;
  try {
    catalog=!refresh&&previous?.catalog||await offlineArchive('./series/catalog.json',readJson,r=>r.json());
    if(!validIndex(catalog))throw Error('历史目录有误');
  } catch(error) {
    if(refresh&&previous?.board)throw error;
    return {requested,error:'未能读取历年目录。联网后可重试，也可以查看本站快照。'};
  }
  const meta=catalog.tracks.find(t=>t.id===requested)||catalog.tracks.find(t=>t.id==='text');
  if(!refresh&&old&&!previous.partial&&previous.meta.sha256===meta.sha256)return previous;
  const updateRequest=(!refresh&&previous?.updates?Promise.resolve(previous.updates):
    offlineArchive('./data/series-updates.json',readJson,r=>r.json()).then(v=>checkUpdateIndex(v,catalog))).catch(()=>null);
  let board;
  try {
    board=await read(meta,refresh);
    if(board?.id!==meta.id||board.schema!==1||board.models?.length!==meta.models||board.days?.length!==meta.periods||
       board.days[0]?.[0]!==meta.start||board.days.at(-1)?.[0]!==meta.end)throw Error('历史分卷有误');
  } catch(error) {
    if(refresh&&old)throw error;
    return {catalog,meta,requested,error:error.message==='gzip'?'当前浏览器不支持解压历史分卷。请使用新版浏览器，或查看本站快照。':
      '本分榜未能载入。可以选择其他分榜，或联网后重试。'};
  }
  updates=await updateRequest;
  const original={catalog,meta,board,requested};
  if(!updates) {
    if(old&&previous.updates)throw Error('周更目录暂不可用');
    return original;
  }
  try {
    const parts=await Promise.all(Object.entries(updates.tracks[meta.id]||{}).map(([year,info])=>readSupplement(meta,year,info)));
    const merged=mergeParts(meta,board,parts);
    if(old&&previous.updates&&(previous.meta.periods>merged.meta.periods||previous.meta.changes>merged.meta.changes))
      throw Error('周更目录尚未同步');
    return {...original,...merged,updates};
  } catch(error) {
    if(old&&previous.updates)throw error;
    return {...original,partial:true};
  }
}
function bounds(meta,cfg) {
  const first=meta.start,last=meta.end;
  let start=first,end=cfg.to&&cfg.to>=first&&cfg.to<last?cfg.to:last,range=cfg.range;
  if(/^20\d\d$/.test(range)) {
    start=range+'-01-01';
    end=range+'-12-31';
  } else if(range==='custom') {
    start=cfg.from||first;
    end=cfg.to||last;
  } else if(range!=='all') {
    const d=new Date(end);
    const day=d.getUTCDate();
    d.setUTCMonth(d.getUTCMonth()-(range==='6m'?6:12),1);
    const max=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();
    d.setUTCDate(Math.min(day,max));
    start=byDays(d.toISOString().slice(0,10),1);
    if(!cfg.to&&dateOK(cfg.on)&&cfg.on>=first&&cfg.on<start)return bounds(meta,{...cfg,to:cfg.on});
  }
  return {first,last,start:start<first?first:start,end:end>last?last:end};
}
function atName(model,date) {
  return model.labels?.findLast(([from])=>from<=date)?.[1]||model.name;
}
const unpacked=new WeakMap();
function unpack(board) {
  if(unpacked.has(board))return unpacked.get(board);
  const models=board.models.map(([id,name,company,labels],i)=>({i,id,name,company,labels}));
  const days=board.days.map(([date,rows,sha,at])=>({date,sha,at,rows:new Map(rows.map(row=>[models[row[0]].id,row]))}));
  const events=new Map((board.events||[]).map(([i,ps])=>[models[i].id,ps]));
  const book={days,models,events};
  unpacked.set(board,book);
  return book;
}
const presets=[
  ['DeepSeek V3.2 / V3.1','deepseek/deepseek-v3.2','deepseek/deepseek-v3.1'],
  ['Gemini / GPT','google/gemini-2.5-pro','openai/gpt-5.2-high'],
  ['DeepSeek R1 / V3','deepseek/deepseek-r1','deepseek/deepseek-v3'],
  ['GPT-4 · 早期版本','openai/gpt-4-0314','openai/gpt-4-0613'],
  ['GPT-OSS · 两种规模','openai/gpt-oss-120b','openai/gpt-oss-20b'],
  ['DeepSeek 两条路由','deepseek/deepseek-v3.2','deepseek/deepseek-chat-v3.1'],
  ['DeepSeek V4','deepseek/deepseek-v4-pro','deepseek/deepseek-v4-flash'],
  ['GPT-4o / mini','openai/gpt-4o','openai/gpt-4o-mini'],
  ['DeepSeek Chat / R1','deepseek/deepseek-chat','deepseek/deepseek-r1'],
  ['Augment Agent','20250610_augment_agent_v1','20250316_augment_agent_v0'],
  ['早期对话模型','lmsys/vicuna-13b','uc-berkeley/koala-13b']
];
function readValue(cfg,r,day) {
  if(!r)return null;
  if(cfg.mode==='lead') {
    if(day.rows.size<2)return null;
    let behind=0;
    for(const item of day.rows.values())if(item[1]>r[1])behind++;
    return +(behind*100/(day.rows.size-1)).toFixed(2);
  }
  if(cfg.mode!=='price')return r[cfg.mode==='rank'?1:2];
  if(cfg.metric==='mix')return Number.isFinite(r[1])&&Number.isFinite(r[2])?+(r[1]+r[2]*.25).toFixed(10):null;
  return r[cfg.metric==='input'?1:2];
}

function buildArchive(data,options={}) {
  if(!data?.board)return null;
  const {meta,board}=data,raw=unpack(board);
  const cfg={...archiveState(),...options,track:meta.id};
  const price=meta.source==='router';
  cfg.mode=price?'price':!ranked(meta)||cfg.mode==='score'?'score':cfg.mode==='lead'&&meta.source==='arena'?'lead':'rank';
  cfg.metric=price&&Object.hasOwn(priceNames,cfg.metric)?cfg.metric:price?'input':'original';
  const window=bounds(meta,cfg);
  const inRange=d=>d>=window.start&&d<=window.end;
  const days=raw.days.filter(d=>inRange(d.date));
  const dates=days.map(d=>d.date);
  const modes=price?priceNames:ranked(meta)?{rank:meta.source==='swe'?'解决率排名':'原榜排名',score:meta.source==='swe'?'解决率':'原榜得分'}:{score:'指数变化'};
  if(meta.source==='arena')modes.lead='领先占比';
  const choice={name:modes[price?cfg.metric:cfg.mode],unit:cfg.mode==='lead'?'%':meta.unit};
  const base={periodic:true,data,meta,cfg,window,dates,days,modes,choice};
  if(!dates.length)return {...base,empty:true};
  const count=new Map(),events=new Map();
  for(const d of days)for(const id of d.rows.keys())count.set(id,(count.get(id)||0)+1);
  const eventsThrough=price&&window.end===window.last&&['6m','1y','all'].includes(cfg.range)&&meta.asOf>window.end?meta.asOf:window.end;
  for(const [id,all] of raw.events) {
    const changes=all.map(([date,input,output,sha],j)=>({date,input,output,sha,j,previous:all[j-1]})).filter(p=>p.date>=window.start&&p.date<=eventsThrough);
    if(changes.length)events.set(id,changes);
  }
  const models=raw.models.filter(m=>count.has(m.id)||events.has(m.id));
  const current=days.at(-1).rows;
  const order=id=>ranked(meta)?current.get(id)?.[1]??1e6:current.has(id)?0:1;
  models.sort((a,b)=>order(a.id)-order(b.id)||a.name.localeCompare(b.name,'en'));
  const ids=new Map(models.map(m=>[m.id,m]));
  const pairs=presets.filter(([,a,b])=>count.has(a)&&count.has(b));
  const earliest=days[0];
  const leaders=d=>[...d.rows.values()].filter(r=>r[1]===1).map(r=>raw.models[r[0]]);
  const first=ranked(meta)&&leaders(earliest)[0],last=ranked(meta)&&leaders(days.at(-1))[0];
  if(first&&last&&first!==last)pairs.push(['首期 / 末期榜首',first.id,last.id]);
  const best=[...models].sort((a,b)=>(count.get(b.id)||0)-(count.get(a.id)||0));
  if(best[1]&&count.has(best[1].id))pairs.push(['覆盖期数最多',best[0].id,best[1].id]);
  const featured=price?'DeepSeek 两条路由':cfg.range==='all'?'GPT-4 · 早期版本':window.end<'2024-01-01'?'早期对话模型':'DeepSeek V3.2 / V3.1';
  const suggestion=pairs.find(([label])=>label===featured)||pairs.find(([label])=>label==='Augment Agent')||
    pairs.find(([label])=>label==='Gemini / GPT')||pairs.at(-1);
  const a=ids.has(cfg.a)?cfg.a:suggestion?.[1]||best[0].id;
  const b=cfg.b==='solo'?'solo':ids.has(cfg.b)&&cfg.b!==a?cfg.b:
    (suggestion?.includes(a)?suggestion.slice(1).find(id=>id!==a):best.find(m=>m.id!==a)?.id)||'solo';
  const selected=b==='solo'?[a]:[a,b];
  const changed=!!(cfg.a&&cfg.a!==a||cfg.b&&cfg.b!==b);
  Object.assign(cfg,{a,b});
  const values=d=>selected.map(id=>readValue(cfg,d.rows.get(id),d));
  const lines=selected.map((id,i)=>{
    const series=days.map(d=>({date:d.date,value:readValue(cfg,d.rows.get(id),d)}));
    const hits=series.filter(p=>Number.isFinite(p.value));
    return {...ids.get(id),i,series,hits,start:hits[0],end:hits.at(-1)};
  });
  const shared=days.filter(d=>selected.every(id=>d.rows.has(id)));
  const point=cfg.on==='latest'?days.length-1:dates.includes(cfg.on)?dates.indexOf(cfg.on):shared.length?days.indexOf(shared.at(-1)):days.length-1;
  return {...base,lines,values,models,pairs,selected,changed,events,point,focus:days[point],
    shared:shared.length,allModels:raw.models,shifts:[]};
}
function standings(v,day) {
  const rows=[...day.rows.values()];
  const compare=ranked(v.meta)?(a,b)=>a[1]-b[1]||b[2]-a[2]:v.meta.source==='aa'?(a,b)=>b[2]-a[2]:
    (a,b)=>v.allModels[a[0]].id.localeCompare(v.allModels[b[0]].id,'en');
  return rows.sort(compare);
}
function leadersOverTime(v) {
  if(!ranked(v.meta))return [];
  const list=[];
  for(const d of v.days) {
    const winners=[...d.rows.values()].filter(r=>r[1]===1).map(r=>r[0]).sort((a,b)=>a-b);
    const previous=list.at(-1);
    if(previous&&previous.indices.join()===winners.join()) {
      previous.end=d.date;
      previous.n++;
    } else list.push({start:d.date,end:d.date,n:1,indices:winners});
  }
  return list;
}
function credit(meta) {
  if(meta.source==='arena')return 'Arena · lmarena-ai / CC BY 4.0';
  if(meta.source==='swe')return 'SWE-bench / CC BY-NC 4.0 · 名次按当期解决率回算';
  return (meta.source==='router'?'OpenRouter':sources[meta.source])+' via jvrck/OpenRouterList';
}
function archiveCSV(v) {
  const {meta,cfg,data,lines}=v;
  const price=cfg.mode==='price';
  const rank=meta.source==='swe'?'解决率回算名次':'来源名次';
  const result=[['日期','时间基准','归档 UTC','来源','分榜','标识','当期名称',rank,price?'输入单价':'得分',price?'输出单价':'样本量',
    '下界','上界','单位','领先占比（%）','组合用量（美元）','类型','档案序号','来源链接','署名']];
  const row=(d,line,r,kind,ordinal='')=>[d.date,meta.source==='arena'?'榜单发布日':ordinal?'变价表日期':'提交日 UTC',d.at,
    sources[meta.source],meta.group+' / '+meta.name,line.id,atName(line,d.date),price?'':r?.[1],price?r?.[1]:r?.[2],
    price?r?.[2]:r?.[3],r?.[4],r?.[5],meta.unit,cfg.mode==='lead'?readValue(cfg,r,d):'',
    price&&cfg.metric==='mix'&&r?readValue(cfg,r,d):'',kind,ordinal,ordinal?eventLedger(data.catalog,d.sha):evidence(data,d),credit(meta)];
  for(const d of v.days)for(const line of lines) {
    const r=d.rows.get(line.id);
    result.push(row(d,line,r,r?price?'按周抽样':'榜单记录':'缺测'));
  }
  if(price)for(const line of lines)for(const p of v.events.get(line.id)||[])
    result.push(row(p,line,[null,p.input,p.output],p.j?'报价变更':'首次记录',p.j+1));
  return '\ufeff'+result.map(rr=>rr.map(csvCell).join(',')).join('\r\n')+'\r\n';
}

export {periods,sources,ranked,credit,archiveState,archiveLink,evidence,eventLedger,filePath,validIndex,readTrack,loadArchive,
  buildArchive,standings,leadersOverTime,atName,archiveCSV};
