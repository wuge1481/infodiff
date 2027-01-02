// 离线、只读回测。用固化的 Git 终点可重现随 v53 发布的审计。
// node ops/check-v3.mjs [--module] [--through=HEAD]
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {currentV2} from '../site/consensus-v2.js';
import {currentV3,evidence,profiles,scoreVersion,weightsFor} from '../site/consensus-v3.js';

const root=fileURLToPath(new URL('../',import.meta.url));
const git=(...args)=>execFileSync('git',args,{cwd:root,maxBuffer:10000000,encoding:'utf8'});
const dataPath='site/data/airank.json';
const end=process.argv.find(s=>s.startsWith('--through='))?.slice(10)||'e55a6b34f0a0bf0c79bd6101b95ee92a92807ec0';
if(!/^(?:HEAD|[a-f0-9]{7,40})$/.test(end))throw Error('请指定 HEAD 或提交号');
const head=git('rev-parse','--verify',end+'^{commit}').trim();
const revisions=git('log','--first-parent','--diff-filter=AM','--reverse','--format=%H',head,'--',dataPath).trim().split('\n');
const latest=new Map();
let snapshots=0,usable=0;
for(const sha of revisions){
  const data=JSON.parse(git('show',sha+':'+dataPath));
  if(!data||data.stale||!data.date||!data.updatedAt)continue;
  snapshots++;
  if(!currentV3(data).ranked.length)continue;
  usable++;
  const old=latest.get(data.date);
  if(!old||old.data.updatedAt<data.updatedAt)latest.set(data.date,{data,sha});
}
if(!latest.size)throw Error('未取得足够的原始快照，需完整 Git 历史');
const cases=['arenaText','arenaChinese','arenaWebdev','terminalBench'];
const keys=[...Object.keys(profiles),'v2','single'];
const points=[],records=[],seen=new Set();
const round=v=>Math.round(v*100)/100;
for(const [date,{data,sha}] of [...latest].sort(([a],[b])=>a.localeCompare(b))){
  const board=currentV3(data);
  const baseline=currentV2(data);
  const ids=new Map(baseline.ranked.map(r=>[r.id,r.score]));
  const rows=Object.fromEntries(Object.keys(profiles).map(p=>[p,currentV3(data,p).ranked]));
  points.push({date,sha,n:board.ranked.length,full:board.ranked.filter(r=>r.count===8).length,
    coverage:Object.fromEntries(Object.keys(rows).map(p=>[p,[rows[p].length,rows[p].filter(r=>r.count===8).length]])),
    top:Object.fromEntries(Object.keys(profiles).map(p=>[p,rows[p].slice(0,3).map(r=>r.name)]))});
  for(const test of cases){
    const label=board.sources.find(s=>s.key===test);
    if(label.reason)continue;
    const sample=[];
    for(const row of evidence(data).candidates){
      const y=row.tests.find(t=>t.key===test);
      if(!y||!ids.has(row.id))continue;
      // 验证时隔离整个评测机构，目标分数不进入候选方案。使用共同模型交集，
      // 只要求其余三维、至少两个机构，以免去掉 Arena 后所有对话项都缺测。
      const predictions={v2:ids.get(row.id),
        single:scoreVersion({...row,tests:row.tests.filter(t=>t.key!==test)},weightsFor('general')).score};
      for(const profile of Object.keys(profiles)){
        const r=scoreVersion(row,weightsFor(profile),new Set([label.family]));
        if(r.count<3||r.families<2)break;
        predictions[profile]=r.score;
      }
      if(Object.keys(predictions).length===keys.length)sample.push({id:row.id,actual:y.raw,predictions});
    }
    if(sample.length<5)continue;
    // 按整张目标表去重，避免只因其他表覆盖范围变化就把同一批答案评估多次。
    const signature=JSON.stringify([test,data.boards[test].items.map(r=>[r.name,r[label.metric]]).sort()]);
    if(seen.has(signature))continue;
    seen.add(signature);
    const wins=Object.fromEntries(keys.map(k=>[k,0]));
    let pairs=0;
    for(const [idx,a] of sample.entries())for(const b of sample.slice(idx+1)){
      if(a.actual===b.actual)continue;
      pairs++;
      for(const k of keys){
        const diff=a.predictions[k]-b.predictions[k];
        wins[k]+=Math.abs(diff)<1e-10 ? .5 : Number(Math.sign(diff)===Math.sign(a.actual-b.actual));
      }
    }
    if(pairs)records.push({date,test,n:sample.length,pairs,wins});
  }
}
const summarize=list=>Object.fromEntries(keys.map(k=>[k,list.length?round(100*list.reduce((n,t)=>n+t.wins[k]/t.pairs,0)/list.length):null]));
const byCase=cases.map(test=>{const list=records.filter(r=>r.test===test);return {test,groups:list.length,scores:summarize(list)}});
const report={head,snapshots,usable,points,records,byCase,scores:summarize(records),
  protocol:'Leave out target family for profiles, only the target table for single (general). v2 uses its own sources. At least 3 remaining dimensions and 2 source groups, 5 shared versions. Equal weight per distinct target table. Actual ties skipped, predicted ties score 0.5.'};
if(process.argv.includes('--module'))console.log('// node ops/check-v3.mjs --module · 只包含回测摘要和当日前三名\nexport const audit='+JSON.stringify(report)+';');
else{
  console.log('有效快照 / 入榜快照 / 有效日',snapshots,usable,points.length);
  console.table(points.map(p=>({date:p.date,n:p.n,full:p.full,winner:p.top.general[0]})));
  console.table(byCase.map(c=>({test:c.test,groups:c.groups,...c.scores})));
  console.log('跨组等权 · 同序百分比',report.scores);
  console.log('同组复算数据',JSON.stringify(records));
}
