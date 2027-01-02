// v3 衡量一个已发布版本在不同任务中的使用表现。单项配置保留原名，
// 不把某一套工具的分数当作裸模型实测，也不借用另一个版本的报价。
export const axes=[
  ['logic','通用推理','综合指数、常识选择题与抽象推理'],
  ['code','编程开发','网页生成与全栈开发偏好，不代表所有软件工程任务'],
  ['agent','智能体','终端工具实测与应用、表格生成偏好'],
  ['chat','对话偏好','文本回答的匿名人类对比'],
  ['science','数学科学','数学竞赛估计与科学任务'],
  ['info','长文信息','文档、长提问偏好与摘要一致性，不代表固定长度的阅读准确率'],
  ['zh','中文体验','中文对话偏好，与综合对话样本可能重叠'],
  ['creative','视觉创作','SVG 和 3D 作品偏好，不能代表完整多模态理解']
];
export const profiles={
  general:['综合体验',[20,20,15,15,10,10,5,5]],
  daily:['日常中文',[15,10,10,25,5,10,20,5]],
  dev:['编程开发',[15,30,25,5,10,5,5,5]],
  equal:['八维等权',Array(8).fill(12.5)]
};
// 每张表只计一次。同一维度内，先按机构合并同族评测，再给不同机构等权。
export const measures=[
  ['intelligence','logic','AA','智能指数','intelligence'],
  ['arcPrize','logic','ARC Prize','ARC-AGI-2'],
  ['simpleBench','logic','SimpleBench','常识推理'],
  ['arenaWebdev','code','LMArena','网页开发'],
  ['aa_coding_agent_index','code','AA','编程智能体','intelligence'],
  ['arena_agents_fullstack','code','DesignArena','全栈开发','elo'],
  ['terminalBench','agent','Terminal-Bench','终端任务（含工具）'],
  ['arena_agents_spreadsheet','agent','DesignArena','电子表格','elo'],
  ['arena_agents_mobileapps','agent','DesignArena','移动应用','elo'],
  ['arenaText','chat','LMArena','文本对话'],
  ['mathArena','science','MathArena','数学竞赛（含估计）'],
  ['valsScience','science','Vals AI','科学任务'],
  ['summaryConsistency','info','Vectara','摘要一致性'],
  ['arenaDocument','info','LMArena','文档对话'],
  ['arenaLongQuery','info','LMArena','长提问'],
  ['arenaChinese','zh','LMArena','中文对话'],
  ['arena_models_svg','creative','DesignArena','SVG','elo'],
  ['arena_models_3d','creative','DesignArena','3D 设计','elo']
].map(([key,axis,family,label,metric='score'])=>({key,axis,family,label,metric}));
const clean=s=>typeof s==='string'?s.trim():'';
const norm=s=>clean(s).normalize('NFKC').toLowerCase().replace(/[\s‐‑–—_-]+/g,' ');
const aliases=new Map([['moonshot','moonshot ai'],['moonshotai','moonshot ai'],['zai','z.ai'],['zhipu ai','z.ai'],['alibaba qwen','alibaba']]);
const org=s=>aliases.get(norm(s))||norm(s);
const avg=a=>a.reduce((s,v)=>s+v,0)/a.length;
const median=a=>{
  const sorted=[...a].sort((x,y)=>x-y),i=sorted.length>>1;
  return sorted.length%2?sorted[i]:(sorted[i]+sorted[i-1])/2;
};
function day(value){
  const s=clean(value).slice(0,10);
  return /^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s?s:'';
}
const rawBoard=(data,key)=>key==='intelligence'?data.intelligence:data.boards?.[key];
function check(data,b,asOf){
  if(!Array.isArray(b?.items)||!b.items.length)return '无数据';
  if(data.stale||data.sample||b.stale||b.sample)return '非当期数据';
  const stamp=day(b.date||b.updatedAt),age=(Date.parse(asOf)-Date.parse(stamp))/86400000;
  if(!Number.isFinite(age)||age< -1)return '日期无效';
  return age>45?'超过 45 天':'';
}
const titleOf=(r,company)=>clean(r.name).replace(/^([^:]+):\s+/, (p,s)=>org(s)===org(company)?'':p);
const token=(company,name)=>JSON.stringify([org(company),norm(name)]);
const configured=new Set(['arenaText','arenaChinese','arenaWebdev','arenaDocument','arenaLongQuery','mathArena','simpleBench']);
const effortSuffix=/\s+\((?:min(?:imal)?|low|med(?:ium)?|high|xhigh|max)\)$/i;
// 空串表示上游没有路由，仍可按厂商和完整型号核对。显式错误的路由不可回退猜测。
function route(r,key){
  const id=r.openRouterId;
  if(id==null||id==='')return '';
  if(typeof id!=='string'||!/^[a-z0-9][\w.-]*\/[\w][\w.-]*(?::[\w-]+)?$/i.test(id)||/:free$/i.test(id))return null;
  // Epoch 的 model 是展示名，BenchGecko 的是 slug，只有 OpenRouter 直出表重复保存路由。
  const direct=/^(?:intelligence$|text$|fresh$|freeApi$|aa_|arena_)/.test(key);
  return direct&&r.model!=null&&r.model!==id?null:id;
}
function unique(map,key,value){
  if(!map.has(key))map.set(key,value);
  else if(map.get(key)!==value)map.set(key,null);
}
function registry(data,asOf){
  const routes=new Map(),names=new Map(),lookup=new Map();
  const boards={intelligence:data.intelligence,text:data.text,epoch:data.epoch,...data.boards};
  for(const [k,b] of Object.entries(boards)){
    if(check(data,b,asOf))continue;
    for(const r of b.items){
      if(!r||r.agent||r.effort)continue;
      const id=route(r,k),company=clean(r.company||r.vendor),name=titleOf(r,company);
      if(!id||!company||!name||org(company)==='unknown')continue;
      if(!routes.has(id))routes.set(id,{id,company,name,country:r.country,open:r.open});
      unique(lookup,token(company,name),id);
      // 仅为这些明确标为 x-ai 的 Grok 路由登记另一种机构名，仍要求完整型号唯一。
      if(id.startsWith('x-ai/grok-')&&org(company)==='spacexsi')unique(lookup,token('xAI',name),id);
      unique(names,norm(name),id);
    }
  }
  return function identify(r,k){
    const direct=route(r,k);
    if(direct===null)return;
    if(k==='terminalBench'){
      if(!clean(r.model)||!clean(r.agent)||/多模型路由/.test(r.note))return;
    }else if(r.agent||r.effort)return;
    // 两张原榜只有模型标识或名称。未匹配项仍是同表百分位参照，不能跨榜计分或补报价。
    if(k==='summaryConsistency'||k==='arcPrize'){
      const summary=k==='summaryConsistency',identity=summary?clean(r.model):norm(r.name);
      if(!identity)return;
      const id=summary?identity:names.get(identity);
      if(direct&&direct!==id)return;
      return routes.get(id)||{id:'reference:'+identity,referenceOnly:true};
    }
    if(direct&&k!=='terminalBench')return routes.get(direct);
    const company=clean(r.company||r.vendor);
    if(!company||!clean(r.name)||org(company)==='unknown')return;
    let name=titleOf(r,company);
    if(k==='terminalBench'){
      name=clean(r.model);
      if(org(company)==='anthropic'&&/^(Opus|Fable|Sonnet|Haiku) /i.test(name))name='Claude '+name;
    }
    // 只拆分榜单明确标出的档位。保留 Max 产品名、版本、日期、预览及其他限定词。
    if(configured.has(k))name=name.replace(effortSuffix,'');
    const key=token(company,name),id=lookup.get(key);
    if(id===null||direct&&direct!==id)return;
    return id?routes.get(id):{id:'name:'+key,company,name,country:r.country,open:r.open};
  };
}
function pointsFor(source,board,identify){
  const groups=new Map(),{key,metric,family}=source;
  for(const r of board.items){
    if(!r||!clean(r.name)||!Number.isFinite(r[metric])||r[metric]<0)continue;
    if(family!=='LMArena'&&metric!=='elo'&&r[metric]>100)continue;
    if(family==='LMArena'&&(!Number.isSafeInteger(r.votes)||r.votes<50))continue;
    if(key==='summaryConsistency'&&(!Number.isFinite(r.answerRate)||r.answerRate<90||r.answerRate>100))continue;
    const product=identify(r,key);
    if(!product)continue;
    const id=product.id;
    if(!groups.has(id))groups.set(id,{product,entries:new Map()});
    const entries=groups.get(id).entries;
    const config=norm(r.name);
    // 相同配置重复出现时不在两条可能矛盾的记录间择优。
    entries.set(config,entries.has(config)?null:{
      name:clean(r.name),value:r[metric],rank:Number.isInteger(r.rank)&&r.rank>0?r.rank:null,
      votes:r.votes,answerRate:r.answerRate,agent:clean(r.agent)||undefined
    });
  }
  const pool=[];
  for(const {product,entries} of groups.values()){
    const obs=[...entries.values()].filter(Boolean);
    if(obs.length)pool.push({product,obs,raw:median(obs.map(r=>r.value))});
  }
  pool.sort((a,b)=>a.raw-b.raw);
  source.sample=pool.length;
  source.raw=pool.map(p=>p.raw);
  source.referenceOnly=pool.filter(p=>p.product.referenceOnly).length;
  if(pool.length<5||pool[0].raw===pool.at(-1).raw){
    source.reason=pool.length<5?'可比版本少于 5 个':'分数无区分度';
    return [];
  }
  for(let a=0,b;a<pool.length;a=b){
    b=a+1;
    while(b<pool.length&&pool[a].raw===pool[b].raw)b++;
    for(let j=a;j<b;j++)pool[j].score=50*(a+b)/pool.length;
  }
  return pool.filter(p=>!p.product.referenceOnly);
}
const inputs=new WeakMap();
export function evidence(data){
  if(inputs.has(data))return inputs.get(data);
  const asOf=day(data.date||data.updatedAt),identify=registry(data,asOf);
  const candidates=new Map(),sources=[];
  for(const def of measures){
    const b=rawBoard(data,def.key);
    const spec={...def,date:day(b?.date||b?.updatedAt),collectedOnly:!b?.date,sample:0,raw:[],referenceOnly:0,
      url:/^https:\/\//.test(b?.url)?b.url:null,
      reason:check(data,b,asOf)||(b.metric!==def.metric?'指标变化':'')};
    sources.push(spec);
    if(spec.reason)continue;
    for(const {product,obs,raw,score} of pointsFor(spec,b,identify)){
      if(!candidates.has(product.id))candidates.set(product.id,{...product,tests:[]});
      candidates.get(product.id).tests.push({...def,obs,raw,score});
    }
  }
  const result={candidates:[...candidates.values()],asOf,sources,at:data.updatedAt||null};
  inputs.set(data,result);
  return result;
}
function summarize(tests){
  const grouped=new Map();
  for(const t of tests){
    if(!grouped.has(t.axis))grouped.set(t.axis,new Map());
    const families=grouped.get(t.axis);
    if(!families.has(t.family))families.set(t.family,[]);
    families.get(t.family).push(t.score);
  }
  return Object.fromEntries([...grouped].map(([key,families])=>[key,avg([...families.values()].map(avg))]));
}
export const weightsFor=profile=>Object.fromEntries(axes.map(([k],i)=>[k,profiles[profile][1][i]]));
const themes={daily:'zh',dev:'code'};
export function scoreVersion(row,weights,omit=new Set()){
  const tests=row.tests.filter(t=>!omit.has(t.family));
  const values=summarize(tests),keys=Object.keys(values),families=new Set(tests.map(t=>t.family)).size;
  const weight=keys.reduce((n,k)=>n+weights[k],0);
  const score=weight?keys.reduce((n,k)=>n+values[k]*weights[k],0)/weight:null;
  const profile=Object.keys(themes).find(p=>axes.every(([k],i)=>weights[k]===profiles[p][1][i]));
  const reason=profile&&!(themes[profile] in values)?(profile==='daily'?'缺中文体验':'缺编程开发'):
    keys.length<5?'不足 5 维':weight<70?'覆盖低于 70%':families<3?'不足 3 组来源':
    !('logic' in values||'science' in values)?'缺推理或科学':!('code' in values||'agent' in values)?'缺开发或执行':'';
  return {...row,tests,values,count:keys.length,families,coverage:weight/100,score,reason};
}
const cache=new WeakMap();
export function currentV3(data,profile='general'){
  if(!Object.hasOwn(profiles,profile))profile='general';
  const base=evidence(data);
  if(!cache.has(data))cache.set(data,new Map());
  const hits=cache.get(data);
  if(hits.has(profile))return hits.get(profile);
  const {asOf,sources,at}=base,weights=weightsFor(profile);
  const ranked=[],watch=[];
  for(const candidate of base.candidates){
    const row=scoreVersion(candidate,weights);
    (row.reason?watch:ranked).push(row);
  }
  if(ranked.length<2)watch.push(...ranked.splice(0).map(r=>({...r,reason:'有效版本不足 2 个'})));
  ranked.sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name,'en'));
  ranked.forEach((r,i)=>{r.rank=i&&Math.abs(r.score-ranked[i-1].score)<1e-10?ranked[i-1].rank:i+1});
  watch.sort((a,b)=>b.count-a.count||b.coverage-a.coverage||a.name.localeCompare(b.name,'en'));
  const result={version:3,asOf,at,profile,weights,sources,ranked,watch};
  hits.set(profile,result);
  return result;
}
export function exportV3(v){
  return {method:'infodiff-ai-v3.0',date:v.asOf,at:v.at,profile:v.profile,weights:v.weights,
    unit:'0–100, within-source mid-percentile',dimensions:axes,
    rules:{minAxes:5,minWeight:70,minFamilies:3,minModels:2,minSample:5,maxAgeDays:45,maxFutureDays:1,
      requirements:[['logic','science'],['code','agent']],requiredAxis:themes[v.profile]||null,
      eligibility:'Require one axis from each requirements group and the profile-specific requiredAxis when set.',
      source:'Use source date or collection day if absent. Exclude stale, sample, changed metric, invalid date, too few versions or constant values.',
      observations:'Finite, nonnegative scores. Maximum 100 except LMArena and Elo. LMArena requires at least 50 votes, Vectara answer rate 90–100%.',
      identity:'Match exact route or unique normalized organization and full version. ARC requires a globally unique name, Vectara an exact model ID. Reject malformed and free routes.',
      normalization:'NFKC lowercase, fold spaces, dashes and underscores. Preserve dates, preview labels and product names including Max.',
      organizationAliases:{...Object.fromEntries(aliases),spacexsi:'xai only on x-ai/grok- routes'},
      configurations:'Group trailing parenthesized min/minimal/low/med/medium/high/xhigh/max on LMArena, MathArena and SimpleBench. Terminal-Bench requires model and agent, excluding multi-model routers. Drop repeated configurations.',
      median:'Per source and version across configurations, averaging the two middle observations for even counts.',
      reference:'sources[].raw contains all source medians ascending, including unranked versions and unmatched ARC/Vectara references. A nonempty reason excludes that source.',
      percentile:'100 * (count(raw < median) + count(raw == median) / 2) / sample',
      grouping:'mean within family per axis, then mean across families, renormalize observed axes',missing:'omit',
      coverage:'sum of observed axis weights / 100',score:'sum(axis score * axis weight) / sum(observed axis weights)',
      ranking:'Descending unrounded score. Adjacent scores differing by less than 1e-10 share competition rank.',
      profileNote:'Scores reflect public configurations including tools. No end-user telemetry.'},
    credits:['Vals AI · https://www.vals.ai/ · CC BY 4.0','LMArena · https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset · CC BY 4.0','Source: BenchGecko · https://benchgecko.ai/'],
    sources:v.sources,items:v.ranked,watch:v.watch.map(({id,name,count,coverage,reason})=>({id,name,count,coverage,reason}))};
}
