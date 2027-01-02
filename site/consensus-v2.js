// v1 保留为固定参照。v2 使用同一批精确匹配的原始成绩，既不补零，也不改原对象。
import {ballots,ballotsFor,sourceDefinitions,currentIndex,indexExport} from './consensus.js?v=54';

const precision=1e-10;
export const tierWidth=0.05;
export const weights=Object.freeze(Object.fromEntries(ballots.map(b=>[b.key,1])));
export const trialWeights=Object.freeze({...weights,intelligence:0.5,simpleBench:0.5});
// 用当期来源名称导出六项权重。替代来源仍只占原来的一份。
function forKeys(keys,rule){
  if(!keys.includes('benchGecko'))return rule;
  const {benchlm,...others}=rule;
  return {benchGecko:benchlm,...others};
}
const mean=a=>a.reduce((x,y)=>x+y,0)/a.length;
const real=n=>Number.isFinite(n);
const mapped=new WeakMap();

function weighted(standard,omit,rule) {
  let total=0,n=0;
  for(const [key,value] of Object.entries(standard)){
    if(key===omit)continue;
    total+=value*rule[key];
    n+=rule[key];
  }
  return total/n;
}

function order(rows,omit,rule=weights) {
  const sorted=rows.map(r=>({r,value:weighted(r.standard,omit,rule)}))
    .sort((a,b)=>b.value-a.value||a.r.name.localeCompare(b.r.name,'en'));
  let rank=0,tier=0,top=Infinity,previous=Infinity;
  for(const [i,{r,value}] of sorted.entries()){
    if(previous-value>precision){rank=i+1;previous=value;}
    if(top-value>tierWidth+precision){tier++;top=value;}
    if(omit)r.without[omit]=rank;
    else Object.assign(r,{rank,score:value,tier});
  }
  return sorted.map(x=>x.r);
}

// 计分和历史回算共用。pool 必须是当时最终的 v1 样本，voters 只含该快照的有效来源。
export function standardPanel(pool,voters,definitions=ballotsFor(voters)) {
  const sources=definitions.map(b=>{
    const vals=voters.includes(b.key)?pool.map(r=>r.results.get(b.key)?.score).filter(real):[];
    const n=vals.length,center=n?mean(vals):null;
    const sd=n>1?Math.sqrt(mean(vals.map(x=>(x-center)**2))):null;
    return {key:b.key,primary:!!b.primary,n,center,sd,valid:real(sd)&&sd>0};
  });
  const usable=sources.filter(s=>s.valid);
  const prepared=pool.map(row=>{
    const standard={},keys=[];
    let primary=0;
    for(const {key,center,sd,primary:main} of usable){
      const x=row.results.get(key)?.score;
      if(!real(x))continue;
      const z=(x-center)/sd;
      if(!real(z))continue;
      keys.push(key);standard[key]=z;
      if(main)primary++;
    }
    const {rank:v1,score:previous,...rest}=row;
    return {...rest,v1,previous,standard,keys,count:keys.length,primary,without:{},best:null,worst:null};
  });
  const admitted=prepared.filter(r=>r.count>=4&&r.primary>=2);
  const rule=forKeys(voters,weights);
  const ranked=admitted.length<2?[]:order(admitted,null,rule);
  for(const {key} of usable)order(ranked,key,rule);
  for(const r of ranked){
    const ranks=[r.rank,...Object.values(r.without)];
    r.best=Math.min(...ranks);r.worst=Math.max(...ranks);
  }
  const hold=prepared.filter(r=>!r.rank);
  return {ranked,hold,sources,active:usable.map(s=>s.key),reference:pool.length};
}

// 使用同样的样本和原分对照另一组固定权重。副本上的变动不会影响当期主榜或原始快照。
function sensitivity(rows,active) {
  const rule=forKeys(active,trialWeights);
  const alternative=order(rows.map(r=>({id:r.id,name:r.name,standard:r.standard,without:{}})),null,rule);
  for(const key of active)order(alternative,key,rule);
  const byId=new Map(alternative.map(({id,rank,score,tier,without})=>[id,{rank,score,tier,without}]));
  const moved=rows.filter(r=>r.rank!==byId.get(r.id).rank);
  return {byId,changed:moved.length,topChanged:moved.some(r=>r.rank<=3||byId.get(r.id).rank<=3)};
}

function provenance(data,base) {
  const schema=Number.isInteger(data.schemaVersion)?data.schemaVersion:null;
  const snapshot={date:base.asOf,at:data.updatedAt||null,schema,formula:'2.0'};
  const versions=base.sources.map(({board})=>{
    const version=board?.version??board?.revision??board?.commit??board?.datasetVersion;
    return {at:board?.updatedAt||null,date:board?.date||null,
      version:['string','number'].includes(typeof version)?String(version).slice(0,90):null};
  });
  return {snapshot,versions};
}

export {sensitivity};

export function currentV2(data){
  if(mapped.has(data))return mapped.get(data);
  const base=currentIndex(data);
  const p=standardPanel(base.ranked,base.sources.filter(s=>!s.reason).map(s=>s.key),base.sources);
  const sources=base.sources.map((s,i)=>({...s,stats:p.sources[i],
    reason:s.reason||(!p.sources[i].valid?(p.sources[i].n<2?'可比样本不足':'原分无区分度'):''),
    used:p.ranked.filter(r=>r.keys.includes(s.key)).length}));
  const pending=base.watch.map(row=>{
    const keys=p.active.filter(key=>row.results.has(key));
    const primary=keys.filter(key=>sourceDefinitions.find(b=>b.key===key).primary).length;
    return {...row,keys,count:keys.length,primary};
  });
  const watch=[...p.hold,...pending].sort((a,b)=>b.count-a.count||
    (b.listed||'').localeCompare(a.listed||'')||a.name.localeCompare(b.name,'en'));
  const trial=sensitivity(p.ranked,p.active);
  const result={...base,...p,...provenance(data,base),sources,watch,trial,version:2};
  mapped.set(data,result);
  return result;
}

export function exportV2(data) {
  const base=indexExport(currentIndex(data));
  const v=currentV2(data);
  const keys=base.sources.map(s=>s.key);
  return {method:'infodiff-ai-v2',date:v.asOf,rules:base.rules,threshold:4,tierWidth,
    reference:'infodiff-ai-v1',normalization:'population-z',weight:'equal-observed',weights:forKeys(keys,weights),
    snapshot:{...v.snapshot},trial:{weights:forKeys(keys,trialWeights),changed:v.trial.changed,topChanged:v.trial.topChanged},
    sources:base.sources.map((s,i)=>{
      const b=v.sources[i];
      const {n,center,sd}=b.stats;
      return {...s,edition:v.versions[i],excluded:b.reason||null,matched:b.used,referenceCount:n,mean:center,sd};
    }),
    // 未过四源门槛的 v1 样本仍参与均值和标准差。完整导出，便于复算。
    referenceItems:base.items.map(({id,name,rank,score,evidence})=>({id,name,rank,score,evidence})),
    items:v.ranked.map(r=>({id:r.id,name:r.name,company:r.company,rank:r.rank,score:r.score,tier:r.tier,
      v1Rank:r.v1,sourceCount:r.count,z:r.standard,rankWithoutSource:r.without,trial:v.trial.byId.get(r.id)}))};
}

// 跟 model-history.mjs 使用相同的 JSON 序列化和摘要，便于从历史分卷定位快照。
// 只有主动导出时才计算。离线或浏览器缺少 Web Crypto 时仍可得到日期、计分依据和均值。
async function snapshotExport(data,subtle=globalThis.crypto?.subtle) {
  const output=exportV2(data);
  if(!subtle)return output;
  async function digest(record){
    if(!record)return null;
    const bytes=new TextEncoder().encode(JSON.stringify(record));
    const hash=await subtle.digest('SHA-256',bytes);
    return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
  }
  try {
    const records=[data,...currentV2(data).sources.map(s=>s.board)];
    const [whole,...parts]=await Promise.all(records.map(digest));
    output.snapshot.sha256=whole;
    output.sources.forEach((s,i)=>{s.sha256=parts[i];});
  } catch { /* 兼容限制了摘要 API 的浏览器 */ }
  return output;
}

export {snapshotExport};

// 历史分卷仍是 v1 格式。只采纳当时有投票权且实际计分的那一项，跳过报价附带的 AA 分数。
export function replayV2(snapshot) {
  const pool=[];
  for(const [id,r] of snapshot.rows){
    if(!r.rank)continue;
    const results=new Map();
    for(const b of ballotsFor(snapshot.voters||[])) {
      const evidence=r.values.get(b.key);
      if(evidence&&!evidence.extra)results.set(b.key,{score:evidence.value});
    }
    pool.push({id,name:id,rank:r.rank,score:r.score,results});
  }
  const panel=standardPanel(pool,snapshot.voters||[]);
  return {size:panel.ranked.length,active:panel.active,byId:new Map(panel.ranked.map(r=>[r.id,r]))};
}
