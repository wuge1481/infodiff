// 信息差 AI 总榜 v1。完全由公开快照重算，不读取 AI 解读、流量、费用或本机偏好。
export const ballots=[
  {key:'benchlm',label:'BenchLM',metric:'score',primary:true},
  {key:'epoch',label:'Epoch ECI',metric:'eci',primary:true},
  {key:'intelligence',label:'AA 智能指数',metric:'intelligence',primary:true},
  {key:'valsIndex',label:'Vals AI',metric:'score',unit:'%'},
  {key:'simpleBench',label:'SimpleBench',metric:'score',unit:'%'},
  {key:'arcPrize',label:'ARC-AGI-2',metric:'score',unit:'%'}
];
// 同一综合席位只接受一个来源。原始快照及历史回算都以实际来源键为准，
// 不把另一套量表拼进 benchlm，也不对一条记录重复投票。
const gecko={key:'benchGecko',label:'BenchGecko',metric:'score',primary:true};
const withGecko=[gecko,...ballots.slice(1)];
export const sourceDefinitions=[gecko,...ballots];
export const ballotsFor=keys=>keys.includes('benchGecko')&&!keys.includes('benchlm')?withGecko:ballots;
export const geckoCredit='Source: BenchGecko · https://benchgecko.ai/';
const days=86400000;
const text=v=>typeof v==='string'?v.trim():'';
const norm=v=>text(v).normalize('NFKC').toLowerCase().replace(/[\s‐‑–—_-]+/g,' ').trim();
const day=v=>{
  const s=text(v).slice(0,10);
  return /^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s?s:'';
};
function label(row) {
  const name=text(row.name);
  return name.replace(/^([^:]+):\s+/, (prefix,org)=>
    [norm(row.company),norm(row.vendor)].includes(norm(org))?'':prefix);
}
const items=b=>Array.isArray(b?.items)?b.items.filter(row=>row&&text(row.name)&&!row.agent&&!row.effort):[];
function status(data,def,asOf) {
  const board=(def.primary&&def.key!=='benchGecko'?data:data.boards)?.[def.key];
  const date=day(board?.date),fetched=day(board?.updatedAt),basis=date||fetched;
  const age=(Date.parse(asOf)-Date.parse(basis))/days;
  const rows=items(board).filter(row=>{
    const n=row[def.metric];
    return Number.isFinite(n)&&(!def.unit||(n>=0&&n<=100))&&
      (def.key!=='benchGecko'||(n>=0&&n<=100&&Number.isSafeInteger(row.rank)&&row.rank>0));
  });
  const reason=data.stale||board?.stale?'沿用旧版':!rows.length?'暂无数据':
    board.metric!==def.metric?'指标变化':def.key==='benchGecko'&&(board.source!=='BenchGecko'||!date)?'来源或日期异常':
    !Number.isFinite(age)?'日期缺失':age< -1?'日期异常':age>45?'超过 45 天':'';
  return {...def,board,rows,date:basis,fetchedOnly:!date,reason};
}

// 同路由优先。无路由的条目只按无歧义的完整厂商和型号补充，保留版本、日期及推理档位。
// ARC 不提供厂商字段，只接受在候选集合内全局唯一的全名。
function registry(sources,fresh) {
  const byId=new Map(),names=new Map(),vendors=new Map();
  function index(map,key,id){
    if(!map.has(key))map.set(key,new Set());
    map.get(key).add(id);
  }
  const identity=row=>JSON.stringify([norm(row.company||row.vendor),norm(label(row))]);
  const router=row=>text(row.openRouterId);
  function add(row) {
    const key=identity(row),matching=vendors.get(key),route=router(row);
    if(!route&&(!text(row.company||row.vendor)||matching?.size>1))return;
    const id=route||matching?.values().next().value||'name:'+key;
    if(!byId.has(id)) byId.set(id,{id,name:label(row),company:text(row.company||row.vendor),country:text(row.country),
      open:row.open,results:new Map(),repeated:new Set()});
    const rec=byId.get(id);
    if(typeof rec.open!=='boolean'&&typeof row.open==='boolean')rec.open=row.open;
    if(!rec.country&&row.country)rec.country=text(row.country);
    if(!rec.quote&&[row.priceIn,row.priceOut].every(v=>Number.isFinite(v)&&v>=0))rec.quote=row;
    index(vendors,key,id);
    index(names,norm(label(row)),id);
    return rec;
  }
  const anchors=sources.filter(s=>s.primary&&!s.reason).flatMap(s=>s.rows);
  const recent=items(fresh);
  for(const row of [...anchors,...recent])if(router(row))add(row);
  for(const row of anchors)if(!router(row))add(row);
  for(const row of recent) {
    const rec=add(row);
    if(rec)rec.listed=day(row.created);
  }
  for(const def of sources) {
    if(def.reason)continue;
    const seen=new Set();
    for(const row of def.rows) {
      const matching=text(row.company||row.vendor)?vendors.get(identity(row)):
        def.key==='arcPrize'?names.get(norm(label(row))):null;
      const id=router(row)||(matching?.size===1?matching.values().next().value:null);
      const record=byId.get(id);
      if(!record)continue;
      if(seen.has(id)) {
        record.results.delete(def.key);
        record.repeated.add(def.key);
        continue;
      }
      seen.add(id);
      record.results.set(def.key,{score:row[def.metric],rank:row.rank,row});
    }
  }
  return [...byId.values()].map(r=>{
    r.primary=sources.filter(b=>b.primary&&r.results.has(b.key)).length;
    r.count=r.results.size;
    return r;
  });
}

export function faceOff(a,b) {
  const rows=[],wins=[0,0];
  for(const {key} of sourceDefinitions) {
    const first=a.results.get(key)?.score,second=b.results.get(key)?.score;
    if(first===undefined||second===undefined)continue;
    const value=first>second?1:first<second?0:0.5;
    wins[0]+=value;
    wins[1]+=1-value;
    rows.push({key,first,second,value});
  }
  return {rows,wins};
}
const scored=n=>Math.round(n*1000+1e-9)/10;
function place(list,score) {
  const result=new Map();
  const order=list.map(r=>[r.id,scored(score(r))]).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'en'));
  let rank=0;
  order.forEach(([id,value],i)=>{
    if(!i||order[i-1][1]!==value)rank=i+1;
    result.set(id,{rank,score:value});
  });
  return result;
}
function fraction(r,omit) {
  let total=0;
  for(const match of r.pairs.values()) {
    const removal=omit&&match.rows.find(row=>row.key===omit);
    // 1 到 6 项投票含半票，均可化为 120 分母。先用整数累加使同分结果不受遍历顺序影响。
    total+=120*(match.wins[0]-(removal?removal.value:0))/(match.rows.length-(removal?1:0));
  }
  return total/(120*r.pairs.size);
}

export function buildIndex(data) {
  const asOf=day(data.date)||day(data.updatedAt);
  const sources=ballots.map(def=>status(data,def,asOf));
  if(sources[0].reason&&data.boards?.benchGecko)sources[0]=status(data,gecko,asOf);
  const listing=data.boards?.fresh;
  const fresh=listing&&!data.stale&&!listing.stale?{...listing,items:items(listing).filter(r=>{
    const age=(Date.parse(asOf)-Date.parse(day(r.created)))/days;
    return age>=0&&age<30;
  })}:null;
  const pool=registry(sources,fresh);
  const {ranked,minimum,candidates}=rankPool(pool,sources);
  const watch=pool.filter(r=>!r.rank&&(r.count||r.listed)).sort((a,b)=>Number(!!b.listed)-Number(!!a.listed)||
    b.count-a.count||(b.listed||'').localeCompare(a.listed||'')||a.name.localeCompare(b.name,'en'));
  for(const s of sources)s.used=ranked.filter(r=>r.results.has(s.key)).length;
  return {asOf,sources,ranked,watch,candidates,minimum,fresh};
}

// 走势图只传入选定时间内始终在榜的模型和始终可比的成绩。只修改调用方传入的新记录。
export function rankPool(pool,sources=[]) {
  const eligible=pool.filter(r=>r.primary>=2&&r.count>=3);
  const threshold=n=>Math.max(2,Math.ceil((n-1)*2/3));
  for(const r of eligible) {
    r.pairs=new Map();
    for(const rival of eligible)if(r!==rival) {
      const match=faceOff(r,rival);
      if(match.rows.length>=2)r.pairs.set(rival.id,match);
    }
  }
  // 只对最终也有名次的对手计分。移除覆盖不足者后重新检查，避免不可见的对手影响总榜。
  let ranked=eligible;
  while(ranked.length) {
    const remaining=ranked.filter(r=>r.pairs.size>=threshold(ranked.length));
    if(remaining.length===ranked.length)break;
    const retained=new Set(remaining.map(r=>r.id));
    for(const row of eligible) for(const id of row.pairs.keys())if(!retained.has(id))row.pairs.delete(id);
    ranked=remaining;
  }
  const minimum=threshold(ranked.length);
  const ranks=place(ranked,r=>fraction(r));
  // 固定候选和比较关系，逐次撤去一个来源。这里只测对来源选择的敏感程度，不代表统计置信区间。
  const trials=sources.filter(s=>!s.reason).map(s=>[s.key,place(ranked,r=>fraction(r,s.key))]);
  for(const r of ranked) {
    Object.assign(r,ranks.get(r.id));
    r.without=Object.fromEntries(trials.map(([key,t])=>[key,t.get(r.id).rank]));
    const positions=Object.values(r.without);
    r.best=Math.min(r.rank,...positions);
    r.worst=Math.max(r.rank,...positions);
  }
  ranked.sort((a,b)=>a.rank-b.rank||a.name.localeCompare(b.name,'en'));
  return {ranked,candidates:eligible.length,minimum};
}

const cache=new WeakMap();
export function currentIndex(data) {
  if(!cache.has(data))cache.set(data,buildIndex(data));
  return cache.get(data);
}

// 只导出标明来源的数值证据与本站计算结果，不复制原始对象、读者筛选或本地偏好。
export function indexExport(index) {
  const {asOf,ranked,sources}=index;
  return {
    method:'infodiff-ai-v1',date:asOf,
    rules:'https://github.com/wuge1481/infodiff/blob/main/docs/MODELS.md',
    sources:sources.map(s=>({key:s.key,name:s.label,metric:s.metric,unit:s.unit||null,
      primary:!!s.primary,date:s.date,dateType:s.fetchedOnly?'collected':'source',excluded:s.reason||null,matched:s.used,
      url:typeof s.board?.url==='string'&&s.board.url.startsWith('https://')?s.board.url:null,
      ...(s.key==='benchGecko'?{credit:geckoCredit}:s.key==='benchlm'?{credit:'Data from BenchLM.ai · CC BY-NC 4.0'}:s.key==='valsIndex'?{credit:'Vals AI · CC BY 4.0'}:{})})),
    items:ranked.map(r=>({
      id:r.id,name:r.name,company:r.company,rank:r.rank,score:r.score,opponents:r.pairs.size,
      evidence:Object.fromEntries([...r.results].map(([key,v])=>[key,{score:v.score,rank:v.rank??null}])),
      rankWithoutSource:{...r.without}
    }))
  };
}
