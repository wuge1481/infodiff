// 只读。node ops/check-fair.mjs [--module] [--cache=<已下载目录>]。无缓存时按固定 SHA 取公开表。
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {strict as assert} from 'node:assert';
import {currentV3} from '../site/consensus-v3.js';
import {identity,setting,samples,reading,service,combined} from '../site/fair-core.js';
import {parseRele} from '../evidence-rank.mjs';

const head='64d91f240b50f3825bce3cfd1f5b7536ade41105';
const releases=[
  ["2026-12-31","667b7ff7af58bda3b1524399a50d7a33c1782cb4","v5.13.12"],
  ["2026-11-26","115d3d9f519c3fc1e303bdff43f115a0f7d66fd5","v5.13.7"],
  ["2026-10-27","dfc57dfc498a1194f5f06edb8ecfede3965f9e49","v5.12.10"],
  ["2026-09-30","ceccc0d23d689a0801a3f714e81fa5c74bc0935b","v5.12.5"],
  ["2026-08-29","70f9729abfb0f0360ba0f9982b9bc9852ad315d0","v5.11.4"],
  ["2026-07-28","845c16beb698084dac28594af81d6b9dd67bd996","v5.10.16"],
  ["2026-06-27","d1a03a95ee7e633e6aec845dc1fa5da457162883","v5.10.12"],
  ["2026-05-30","a64526d29f7f7e74dfd3a25313bc2283e27f8586","v5.10.8"],
  ["2026-04-25","ce06a6d880224f7ba3c83bac8a6a9bd439de808a","v5.10.3"],
  ["2026-03-19","5538637d5b149c187640784f7cdc077e23684161","v5.8.20"],
  ["2026-02-25","db978293d83d417dc45468bde7da2211a3d1873b","v5.8.16"],
  ["2026-01-27","ce222b9c0aeb1041ae2ee72bd777b3756a0b61f8","v5.8.11"]
];
const root=fileURLToPath(new URL('../',import.meta.url));
const git=(...args)=>execFileSync('git',args,{cwd:root,maxBuffer:16000000});
const readGit=(file,sha=head)=>git('show',sha+':'+file);
const dataPath='site/data/airank.json';
const focus=['openai/gpt-6.3-astra','anthropic/claude-opus-5.6'];
const sum=(list,k)=>list.reduce((n,r)=>n+r[k],0);
const round=v=>+v.toFixed(2);
function group(list,key){
  const out=new Map();
  for(const row of list){
    const k=key(row);
    if(!out.has(k))out.set(k,[]);
    out.get(k).push(row);
  }
  return out;
}
function overlap(a,b){
  return a.filter(x=>b.some(y=>x.level===y.level&&x.tool===y.tool));
}
function explicit(test){
  return test.obs.flatMap(r=>setting(r.name)?[{level:setting(r.name),tool:r.agent||'',score:r.value}]:[]);
}
// 对 v3 已实际采纳的单表做审计。在同一表上，合并配置的中位数与逐档顺序是否相反？
function testV3(rows,key){
  const tests=rows.flatMap(x=>x.tests.filter(t=>t.key===key));
  let pairs=0,unknown=0,mismatch=0,matched=0,checks=0,flips=0,ties=0;
  for(let i=0;i<tests.length;i++)for(const b of tests.slice(i+1)){
    const a=tests[i],aa=explicit(a),bb=explicit(b);
    pairs++;
    if(!aa.length||!bb.length){unknown++;continue}
    const hits=overlap(aa,bb);
    if(!hits.length){mismatch++;continue}
    matched++;
    for(const x of hits){
      const y=bb.find(r=>r.level===x.level&&r.tool===x.tool);
      if(x.score===y.score||a.raw===b.raw){ties++;continue}
      checks++;
      if(Math.sign(x.score-y.score)!==Math.sign(a.raw-b.raw))flips++;
    }
  }
  assert.equal(unknown+matched+mismatch,pairs);
  return {pairs,unknown,mismatch,matched,checks,flips,ties};
}
function project(){
  const revisions=git('log','--first-parent','--diff-filter=AM','--reverse','--format=%H',head,'--',dataPath)
    .toString().trim().split('\n');
  const chosen=new Map();
  let snapshots=0,usable=0;
  for(const sha of revisions){
    const data=JSON.parse(readGit(dataPath,sha));
    if(!data||data.stale||!data.date||!data.updatedAt)continue;
    snapshots++;
    const board=currentV3(data);
    if(!board.ranked.length)continue;
    usable++;
    const prev=chosen.get(data.date);
    if(!prev||prev.data.updatedAt<data.updatedAt)chosen.set(data.date,{sha,data,board});
  }
  const cases=['arenaText','arenaChinese','arenaWebdev','arenaDocument','arenaLongQuery','mathArena','simpleBench','terminalBench'];
  const seen=new Set(),series=[],points=[];
  for(const [date,{sha,data,board}] of [...chosen].sort(([a],[b])=>a.localeCompare(b))){
    const daily=[];
    for(const key of cases){
      if(board.sources.find(s=>s.key===key)?.reason)continue;
      const raw=data.boards[key].items.map(r=>[r.company,r.name,r.agent,r.score,r.votes]).sort();
      const token=JSON.stringify([key,raw]);
      const result=testV3(board.ranked,key);
      if(!result.pairs)continue;
      daily.push(result);
      if(seen.has(token))continue;
      seen.add(token);
      series.push({key,...result});
    }
    points.push({date,sha,models:board.ranked.length,first:board.ranked[0].name,
      pairs:sum(daily,'pairs'),matched:sum(daily,'matched'),mismatch:sum(daily,'mismatch')});
  }
  assert.ok(points.length>0,'请先取完整 Git 历史');
  const summary=rows=>Object.fromEntries(['pairs','unknown','mismatch','matched','checks','flips','ties'].map(k=>[k,sum(rows,k)]));
  return {snapshots,usable,points,total:{sheets:series.length,...summary(series)},
    tasks:[...group(series,r=>r.key)].map(([key,v])=>({key,sheets:v.length,...summary(v)}))};
}

const catalog=JSON.parse(readGit('site/series/catalog.json'));
const archive=new Map();
// 旧版 slug 仅作第二次敏感性检查。要求同厂、同日、同前缀至少出现两个不同后缀。
// 单独的 Max、Medium 可能属于产品名，绝不依赖后来的改名倒推。
const tail=/^(.+)-(max|xhigh|high|medium|low|minimal)$/i;
function recover(items){
  const pool=new Map();
  const parsed=items.map(r=>{
    const m=tail.exec(r.name||'');
    if(!m||!/[0-9]/.test(m[1]))return;
    const key=identity({...r,name:m[1]});
    if(!key)return;
    if(!pool.has(key))pool.set(key,new Set());
    pool.get(key).add(m[2].toLowerCase());
    return [key,m[1],m[2]];
  });
  return items.map((r,i)=>{
    const p=parsed[i];
    return p&&pool.get(p[0]).size>=2?{...r,name:p[1]+' ('+p[2]+')'}:r;
  });
}
function history(id){
  const track=catalog.tracks.find(t=>t.id===id);
  const bytes=gunzipSync(readGit('site/series/'+id+'-'+track.sha256.slice(0,12)+'.json.gz'));
  assert.equal(createHash('sha256').update(bytes).digest('hex'),track.sha256);
  const {days,models}=JSON.parse(bytes);
  const active=days.map(([date,entries])=>[date,entries.map(([index,rank,score,votes])=>{
    const [,title,company,timeline]=models[index];
    // 更名前的旧称只在其当日生效。日期超出别名记录的条目不猜测。
    const name=timeline?.length?timeline.filter(([start])=>start<=date).at(-1)?.[1]:title;
    return {name,company,score,rank,votes};
  })]);
  if(id==='text-style-control-chinese')for(const [date,items] of active)archive.set(date,items);
  function replay(recoverOld){
  const rows=[];
  for(const [date,entries] of active){
    const items=recoverOld?recover(entries):entries;
    const products=group(samples({items},'effSeries'),x=>x.id);
    if(products.size<2)continue;
    let possible=0,hits=0,reversals=0,multi=0;
    const models=[...products.values()];
    for(let i=0;i<models.length;i++)for(const b of models.slice(i+1)){
      possible++;
      const a=overlap(models[i],b);
      if(!a.length)continue;
      hits++;
      if(a.length<2)continue;
      const signs=a.map(x=>Math.sign(x.score-b.find(y=>y.level===x.level).score));
      multi++;
      if(signs.includes(1)&&signs.includes(-1))reversals++;
    }
    const [x,y]=focus.map(k=>products.get(k));
    const both=x&&y?overlap(x,y).map(r=>r.level):null;
    rows.push({date,possible,hits,multi,reversals,both});
  }
  const pair=rows.filter(r=>r.both);
  return {start:rows[0]?.date,end:rows.at(-1)?.date,used:rows.length,
    possible:sum(rows,'possible'),hits:sum(rows,'hits'),multi:sum(rows,'multi'),reversals:sum(rows,'reversals'),
    both:pair.length,same:pair.filter(x=>x.both.length).length};
  }
  return {id,name:track.name,periods:active.length,...replay(false),legacy:replay(true)};
}

const cache=process.argv.find(x=>x.startsWith('--cache='))?.slice(8);
const fileOrder=['中文指令遵从','成语理解','阅读理解','信息抽取','汉字字形','诗词匹配','TAU-airline','TAU-retail'];
async function source(part,release){
  const [date,sha]=release,name=part[1];
  if(cache)return readFileSync(join(cache,'rele-'+date+'-'+fileOrder.indexOf(name)),'utf8');
  const url='https://raw.githubusercontent.com/jeinlee1991/chinese-llm-benchmark/'+sha+'/leaderboard/'+encodeURIComponent(name)+'.md';
  const r=await fetch(url,{signal:AbortSignal.timeout(20000)});
  if(!r.ok)throw Error('ReLE '+sha+' '+name+' HTTP '+r.status);
  return r.text();
}
function winner(list){
  const top=list.filter(r=>r.rank===1);
  assert.ok(top.length);
  return {n:list.length,first:top.map(r=>r.name),score:round(top[0].score)};
}
// 只取发布日及之前 45 天内最近一期中文表。缺档名的 ReLE 只核对无显式档名的同厂商同版本，不能解读为同档。
function peer(date,ranked){
  const day=[...archive.keys()].filter(x=>x<=date&&Date.parse(date)-Date.parse(x)<=45*86400000).sort().at(-1);
  if(!day)return null;
  const refs=group(archive.get(day).filter(r=>r.votes>=50&&!setting(r.name)&&!tail.test(r.name)&&Number.isFinite(r.score)),identity);
  const rows=ranked.filter(r=>!setting(r.name)&&refs.get(r.uid)?.length===1);
  if(rows.length<5)return null;
  let pairs=0,agreed=0;
  const raw=r=>refs.get(r.uid)[0].score;
  for(let i=0;i<rows.length;i++)for(const b of rows.slice(i+1)){
    const a=rows[i];
    if(a.score===b.score||raw(a)===raw(b))continue;
    pairs++;
    if(Math.sign(a.score-b.score)===Math.sign(raw(a)-raw(b)))agreed++;
  }
  return pairs?{day,n:rows.length,pairs,agreed}:null;
}
async function month(release){
  const [date,sha,version]=release,boards={};
  const parts=[...reading,...service];
  for(let i=0;i<parts.length;i+=2){
    await Promise.all(parts.slice(i,i+2).map(async p=>{
      boards[p[0]]=parseRele(await source(p,release),p,release);
    }));
  }
  const data={date,boards},rows=combined(data,reading).ranked;
  const zh=winner(rows),agent=winner(combined(data,service).ranked);
  const same=reading.filter(([k])=>{
    // 保持六项齐全的参照池，去掉一项看榜首是否仍在并列第一名内。
    const delta=r=>r.score*reading.length-r.marks[k];
    const max=Math.max(...rows.map(delta));
    return rows.some(r=>r.rank===1&&Math.abs(delta(r)-max)<1e-6);
  }).length;
  return {date,sha,version,zh,agent,same,peer:peer(date,rows)};
}
const tracks=['text-style-control','text-style-control-chinese','webdev','document-style-control',
  'vision-style-control','agent-task-outcome-explicit'].map(history);
const site=project(),months=[];
for(const release of releases)months.push(await month(release));
const report={head,arena:catalog.arena,tracks,site,months};
if(process.argv.includes('--module')){
  console.log('// 固定来源回测摘要。由 node ops/check-fair.mjs --module 生成。\nexport const fairAudit='+JSON.stringify(report)+';');
}else{
  console.log('历史快照 / 可复算 v3 / 不同日期',site.snapshots,site.usable,site.points.length);
  console.table(site.tasks);
  console.log(site.total);
  console.table(tracks);
  console.table(months.map(m=>({date:m.date,zh:m.zh.n,agent:m.agent.n,same:m.same,peer:m.peer?.n,agreed:m.peer?.agreed,pairs:m.peer?.pairs})));
}
