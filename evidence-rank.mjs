// 只收录可复查的公开统计。每个发布批次单独校验，失败只影响该批次。
import {createHash} from 'node:crypto';
import {readRankSource as load} from './lab-rank.mjs';
import {epochBoards} from './epoch-tasks.mjs';
import {levels,panel,checks,extra,reading,service,agentTasks,arenaTasks,epochTasks,effortKey,
  panelScore,rankItems,setting,available,levelBoard,combined} from './site/fair-core.js';

const CC='https://creativecommons.org/licenses/by/4.0/';
const license={license:'CC BY 4.0',licenseUrl:CC};
const dataset='lmarena-ai/leaderboard-dataset';
const uni='https://unifybench.ai';
const rele='jeinlee1991/chinese-llm-benchmark';
const raw='https://raw.githubusercontent.com/'+rele+'/';
const releParts=[...reading,...service];
const vals=['terminal-bench-4-1','programbench','code-migration-v1-1','autoform_hard','cua_work'];
const tasks=agentTasks.slice(0,vals.length);
const fairKeys=levels.map(effortKey);
const releKeys=releParts.map(([k])=>k);
const epochKeys=epochTasks.map(([k])=>k);
export const evidenceKeys=[...fairKeys,...releKeys,...epochKeys,...[...tasks,...arenaTasks].map(([k])=>k)];
const stamp=()=>new Date().toISOString();
const num=n=>Number.isFinite(n);
const count=n=>Number.isSafeInteger(n)&&n>=0;
const positive=n=>count(n)&&n>0;
const label=s=>typeof s==='string'&&s.trim()&&s.length<=180&&!/[\x00-\x1f]/.test(s);
const date=s=>/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().startsWith(s);
function requireData(ok){
  if(!ok)throw new Error('榜单数据不完整');
}
const scores=new Map([...panel,...checks].map(([key,,,bucket])=>[key,bucket]));
const groups=(arr,fn)=>Object.fromEntries(arr.map(k=>[k,fn(k)]));

// 单独核对配置提示，不输出上游分数或源文本。辅助表缺失时保留可复核的家族评分，明确标记未核验。
async function configurationNotes(read,id){
  const raw=JSON.parse(await load(read,uni+'/data/effort-benchmarks.json',12*1024*1024,'application/json'));
  requireData(id&&raw?.id===id&&raw.version==='effort-benchmarks-1'&&Array.isArray(raw.results)&&raw.results.length);
  const tags=new Map();
  for(const row of raw.results){
    const k=row.modelId+'--effort-'+row.level;
    if(!tags.has(k))tags.set(k,{});
    const v=tags.get(k);
    if(/\bfallback\b/i.test(row.sourceLabel))v.fallback=true;
    if(row.warning)v.caution=true;
    if(/^frontiercode-[0-9.]+-[\w-]+$/.test(row.benchmarkId))v.harness=true;
  }
  return tags;
}

// 只使用 UnifyBench 自己的家族相对评级，不转载其上游的原始成绩。
export async function effortBoards(read){
  const html=await load(read,uni+'/',1024*1024);
  const paths=new Set([...html.matchAll(/href="(\/data\/artifacts\/sha256-[0-9a-f]{64}\.json)"/g)].map(m=>m[1]));
  requireData(paths.size===1);
  const [path]=paths;
  const dataUrl=uni+path;
  const text=await load(read,dataUrl,8*1024*1024,'application/json');
  requireData(path==='/data/artifacts/sha256-'+createHash('sha256').update(text).digest('hex')+'.json');
  const d=JSON.parse(text);
  requireData(d?.format==='ranking-families-v1'&&d.evidencePolicy==='documented'&&
    d.scoringVersion==='v4-configuration-source-7'&&/^sha256-[a-f0-9]{64}$/.test(d.id)&&
    date(d.createdAt?.slice(0,10))&&Number.isFinite(Date.parse(d.createdAt))&&Array.isArray(d.models));
  const url=uni+'/data/snapshots/'+d.id+'.json';
  const annotations=d.effortDatasetId?await configurationNotes(read,d.effortDatasetId).catch(()=>null):null;
  const updatedAt=stamp();
  const out=groups(fairKeys,k=>({
    title:'同档四项 · '+k.slice(4),domain:'research',source:'UnifyBench',metric:'score',metricLabel:'同档相对分',
    description:'UnifyBench 发布的四个家族相对评级等权平均，满刻度 100。缺任一项不排位。',
    url,dataUrl,methodUrl:uni+'/methodology',date:d.createdAt.slice(0,10),revision:d.id,
    published:d.createdAt,version:d.scoringVersion,updatedAt,items:[],annotated:!!annotations
  }));
  const seen=new Set();
  for(const r of d.models){
    const effort=r.effort?.label;
    if(!levels.includes(effort))continue;
    const suffix=' · '+effort,uid=r.baseModelId;
    requireData(label(uid)&&/^[a-z0-9.-]+$/.test(uid)&&label(r.name)&&r.name.endsWith(suffix)&&
      r.id===uid+'--effort-'+effort.toLowerCase()&&!seen.has(r.id)&&label(r.labName)&&
      r.effort.unspecified===0&&r.effort.settings?.length===1&&
      r.effort.settings[0]?.label===effort&&positive(r.effort.settings[0].observations)&&
      r.effort.total===r.effort.settings[0].observations&&Array.isArray(r.families));
    seen.add(r.id);
    const marks={},coverage={},seenKeys=new Set();
    for(const [k,bucket,x,independent,opponents,publishers] of r.families){
      if(!scores.has(k)&&!Object.hasOwn(extra,k))continue;
      requireData(!seenKeys.has(k)&&(!scores.has(k)||bucket===scores.get(k))&&typeof independent==='boolean');
      seenKeys.add(k);
      if(!independent)continue;
      requireData(num(x)&&x>=0&&x<=1);
      marks[k]=+(x*100).toFixed(6);
      if(scores.has(k)&&positive(opponents)&&positive(publishers))coverage[k]=[opponents,publishers];
    }
    const name=r.name.slice(0,-suffix.length);
    const sources=r.overallRating?.independentSources;
    const score=panelScore(marks);
    requireData(label(name)&&count(sources)&&(score===null||r.overallRating?.supported===true));
    const tags=annotations?.get(r.id)||{unverified:true};
    out[effortKey(effort)].items.push({uid,name,company:r.labName,effort,marks,coverage,score,sources,tags});
  }
  for(const b of Object.values(out)){
    const ready=rankItems(b.items);
    if(ready.length<2)for(const r of b.items)r.score=null;
    else b.items=[...ready,...b.items.filter(r=>r.score===null)];
  }
  return out;
}

export async function arenaEffort(read,[key,title,config,category]){
  requireData(arenaTasks.some(([k,,c,t])=>k===key&&c===config&&t===category));
  const filters=['Max','High','xHigh','Medium','Low','Minimal'].map(v=>`"model_name" ILIKE '%(${v})'`);
  const params=new URLSearchParams({dataset,config,split:'latest',
    where:`"category"='${category}' AND (${filters.join(' OR ')})`,orderby:'"rank" ASC',length:'100'});
  const items=[],seen=new Set(),ips=key==='effAgent';
  let published,total;
  do{
    if(items.length)params.set('offset',String(items.length));
    const batch=JSON.parse(await load(read,'https://datasets-server.huggingface.co/filter?'+params,1024*1024,'application/json'));
    total??=batch.num_rows_total;
    requireData(positive(total)&&total<=1000&&batch.num_rows_total===total&&!batch.partial&&
      Array.isArray(batch.rows)&&batch.rows.length&&batch.rows.length<=100);
    for(const {row:r} of batch.rows){
      const name=r.model_name,company=r.organization,rank=r.rank;
      const [score,lower,upper,votes]=ips?[r.score,r.score_ci_lower,r.score_ci_upper,r.observation_count]:
        [r.rating,r.rating_lower,r.rating_upper,r.vote_count];
      published??=r.leaderboard_publish_date;
      requireData(date(published)&&r.leaderboard_publish_date===published&&r.category===category&&
        label(name)&&setting(name)&&!seen.has(name)&&label(company)&&positive(rank)&&positive(votes)&&
        [score,lower,upper].every(num)&&lower<=score&&score<=upper&&(!ips||positive(r.session_count)));
      seen.add(name);
      items.push({rank,name,company,score,lower,upper,votes,...(ips?{sessions:r.session_count}:{})});
    }
  }while(items.length<total);
  requireData(items.length===total);
  return {title:'Arena · '+title,domain:'research',source:'LMArena',...license,metric:'score',
    metricLabel:ips?'IPS':'Arena Score',description:ips?'用户任务反馈，允许负值。':'只取明确标注推理档位的行。',
    url:'https://huggingface.co/datasets/'+dataset,
    dataUrl:`https://huggingface.co/datasets/${dataset}/viewer/${config}/latest`,
    methodUrl:ips?'https://arena.ai/blog/agent-arena-methodology/':'https://arena.ai/leaderboard/methodology',
    date:published,updatedAt:stamp(),items};
}

// Vals 同页有摘要和完整表。桌面办公是数值分，不能统一加上百分号。
export async function valsTask(read,key){
  const i=tasks.findIndex(([k])=>k===key);
  requireData(i>=0);
  const [,title,description]=tasks[i];
  const url='https://www.vals.ai/benchmarks/'+vals[i];
  const html=await load(read,url,3*1024*1024);
  const ld=html.match(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/i);
  const data=[JSON.parse(ld?.[1]||'null')].flat().find(o=>o?.['@type']==='Dataset'&&o.url===url);
  requireData(date(data?.dateModified)&&data.license===CC);
  const table=html.match(/<table\b[^>]*aria-labelledby="benchmark-leaderboard-title"[^>]*>([\s\S]*?)<\/table>/i)?.[1];
  const headers=Array.from(table?.matchAll(/<th\b[^>]*scope="col"[^>]*>\s*([^<]+?)\s*<\/th>/gi)||[],m=>m[1]);
  const fixed=key==='taskTerminal',points=key==='taskDesktop';
  requireData(fixed?headers.slice(0,4).join()==='Rank,Model,Harness,Score':headers.slice(0,3).join()==='Rank,Model,Accuracy');
  const costCol=headers.findIndex(h=>/^Cost \/ (?:Test|Task)$/.test(h))-1;
  const timeCol=headers.indexOf('Duration / Test')-1;
  requireData(costCol>0&&timeCol>0);
  const items=[];
  for(const [,row] of table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)){
    const cells=Array.from(row.matchAll(/<td\b[^>]*>\s*([^<]*?)\s*<\/td>/gi),m=>m[1]);
    if(!cells.length)continue;
    const link=row.match(/<a\b[^>]*href="(\/models\/([\w-]+)_[\w.%-]+)"[^>]*>([^<]+)<\/a>/i);
    const name=link?.[3]?.replaceAll('&amp;','&').replaceAll('&#39;',"'");
    const rank=Number(cells[0]);
    const score=Number(cells[fixed?2:1]?.match(points?/^(\d+(?:\.\d+)?)$/:/^(\d+(?:\.\d+)?)%$/)?.[1]);
    requireData(cells.length===headers.length-1&&label(name)&&positive(rank)&&num(score)&&score>=0&&score<=100);
    if(fixed)requireData(cells[1]==='Mini-SWE-agent');
    const item={rank,name,score,url:new URL(link[1],url).href};
    if(!['baseten','fireworks'].includes(link[2]))item.company=link[2];
    const cost=cells[costCol],duration=cells[timeCol];
    if(/^\$\d+(?:\.\d+)?$/.test(cost))item.costPerTest=Number(cost.slice(1));
    if(label(duration)&&duration!=='-')item.duration=duration;
    items.push(item);
  }
  requireData(items[0]?.rank===1&&items.length>=2);
  return {title:'Vals AI · '+title,domain:'research',source:'Vals AI',...license,url,dataUrl:url,metric:'score',
    metricLabel:points?'任务分':'任务成绩',unit:points?'分':'%',description,
    ...(fixed?{tool:'Mini-SWE-agent'}:{}),date:data.dateModified,updatedAt:stamp(),items};
}

export function parseRele(text,part,[published,revision,version]){
  const [,title]=part;
  requireData(releParts.some(([,name])=>name===title)&&date(published)&&/^[a-f0-9]{40}$/.test(revision)&&/^v\d+(?:\.\d+)+$/.test(version));
  const file='leaderboard/'+encodeURIComponent(title)+'.md';
  const rows=text.trim().split(/\r?\n/).filter(s=>s.trim().startsWith('|')).map(s=>s.trim().split('|').slice(1,-1).map(c=>c.trim()));
  requireData(rows[0]?.length===8&&rows[0][1]==='机构'&&rows[0][2]==='大模型'&&rows[0][3]==='【'+title+'】准确率'&&
    rows[0][7]==='排名（准确率）'&&rows[1]?.every(s=>/^[-:]+$/.test(s)));
  const items=[];
  for(const cells of rows.slice(2)){
    requireData(cells.length===8);
    if(cells[3]==='/%')continue;
    const name=cells[2].replace(/\(new\)$/i,'').trim(),company=cells[1];
    const score=Number(cells[3].match(/^(\d+(?:\.\d+)?)%$/)?.[1]),rank=Number(cells[7]);
    requireData(label(company)&&label(name)&&score>=0&&score<=100&&positive(rank));
    items.push({name,company,rank,score});
  }
  requireData(items.length>=2);
  return {title:'ReLE · '+title,domain:'research',source:'ReLE Benchmark Team',metric:'score',unit:'%',
    description:'同一期官方分项准确率，未报告值不计。',metricLabel:'准确率',
    url:`https://github.com/${rele}/blob/${revision}/${file}`,dataUrl:raw+revision+'/'+file,
    version,revision,date:published,updatedAt:stamp(),items};
}

async function releBoards(read,previous){
  const commits=JSON.parse(await load(read,'https://api.github.com/repos/'+rele+'/commits?path=README.md&per_page=1',128*1024,'application/json'));
  const sha=commits?.[0]?.sha;
  requireData(/^[a-f0-9]{40}$/.test(sha));
  if(releKeys.every(k=>previous[k]?.revision===sha&&previous[k].items?.length&&!previous[k].stale))
    return groups(releKeys,k=>previous[k]);
  const readme=await load(read,raw+sha+'/README.md',2*1024*1024,'text/plain');
  const match=readme.match(/\[(20\d\d)\/(\d{1,2})\/(\d{1,2})\]\s*(v[\d.]+)版本/);
  requireData(match);
  const published=match.slice(1,4).map(x=>x.padStart(2,'0')).join('-');
  const boards={};
  for(let i=0;i<releParts.length;i+=2){
    await Promise.all(releParts.slice(i,i+2).map(async part=>{
      const file=encodeURIComponent(part[1])+'.md';
      const text=await load(read,raw+sha+'/leaderboard/'+file,1024*1024,'text/plain');
      boards[part[0]]=parseRele(text,part,[published,sha,match[4]]);
    }));
  }
  return boards;
}

// 只有整组成功才替换，避免同一次发布里合入不同批次。已有旧值保留原日期并暂停参评。
export async function evidenceBoards(read,previous={},warn=()=>{},retry=false){
  const out={};
  async function batch(keys,obtain){
    if(retry&&keys.every(k=>previous[k]?.items?.length&&!previous[k].stale)&&
       (keys.length===1||keys.every(k=>previous[k].revision===previous[keys[0]].revision))){
      for(const k of keys)out[k]=previous[k];
      return;
    }
    try{
      const fresh=await obtain();
      requireData(keys.every(k=>{
        const next=fresh[k],old=previous[k];
        return next?.items?.length&&date(next.date)&&(!old?.items?.length||
          ((!date(old.date)||old.date<=next.date)&&(!old.published||!next.published||old.published<=next.published)));
      }));
      for(const k of keys)out[k]=fresh[k];
    }catch{
      for(const k of keys)if(previous[k]?.items?.length)out[k]={...previous[k],stale:true};
      warn(keys.join(' / ')+' 本批次未更新，暂停参与比较');
    }
  }
  async function individual(parts,parse){
    for(let i=0;i<parts.length;i+=2){
      await Promise.all(parts.slice(i,i+2).map(p=>batch([p[0]],async()=>({[p[0]]:await parse(p)}))));
    }
  }
  await Promise.all([
    batch(fairKeys,()=>effortBoards(read)),batch(releKeys,()=>releBoards(read,previous)),
    batch(epochKeys,()=>epochBoards(read)),
    individual(tasks,([k])=>valsTask(read,k)),individual(arenaTasks,p=>arenaEffort(read,p))
  ]);
  return groups(evidenceKeys.filter(k=>out[k]),k=>out[k]);
}

export function evidenceWarnings(data){
  const issues=[];
  const bad=evidenceKeys.filter(k=>available(data,k));
  if(bad.length)issues.push('新证据缺测或已过期 '+bad.join(' / '));
  if(!bad.includes('fairMax')&&!levelBoard(data,'Max').ranked.length)issues.push('Max 完整模型不足，暂停排名');
  if(data.boards?.fairMax?.annotated===false)issues.push('配置标签辅助表未核验，已提示核对工具和回退条件');
  if(!bad.some(k=>releKeys.includes(k))&&!combined(data,reading).ranked.length)issues.push('中文整期样本不足，暂停排名');
  return issues;
}
