import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {effortBoards,arenaEffort,valsTask,parseRele,evidenceBoards,evidenceWarnings,evidenceKeys} from '../evidence-rank.mjs';
import {levels,effortKey,arenaTasks,panel,reading,service,samples} from '../site/fair-core.js';

const date='2026-11-23',stamp=date+'T01:05:00.000Z';
const sha='a'.repeat(40);
const snapshot={
  format:'ranking-families-v1',evidencePolicy:'documented',scoringVersion:'v4-configuration-source-7',
  id:'sha256-'+'b'.repeat(64),createdAt:stamp,
  models:levels.flatMap(label=>['x','y'].map((uid,i)=>({
    id:uid+'--effort-'+label.toLowerCase(),baseModelId:uid,labName:'Lab',name:uid+' · '+label,
    effort:{label,settings:[{label,observations:4}],total:4,unspecified:0},
    overallRating:{supported:true,independentSources:2,score:0},
    families:panel.map(([k,,,bucket])=>[k,bucket,.73+i/10,true]),scores:['private-raw-field']
  })))
};
function uniRead(src,corrupt=false){
  const body=JSON.stringify(src),hash=createHash('sha256').update(body).digest('hex');
  return async url=>url.endsWith('/')?`<a href="/data/artifacts/sha256-${hash}.json">data</a>`:body+(corrupt?' ':'');
}
test('UnifyBench 逐档独立，核对发布摘要、协议、家族、标签及完整分母',async()=>{
  const s=structuredClone(snapshot);
  s.models[0].families[0][3]=false;
  s.models.push({effort:{label:'Unspecified'}});
  const out=await effortBoards(uniRead(s));
  assert.deepEqual(Object.keys(out),levels.map(effortKey));
  assert.equal(out.fairMax.items[0].score,null);
  assert.equal(out.fairMax.items[0].marks.hle,undefined);
  assert.equal(out.fairMax.items[1].marks.hle,83);
  assert.equal(out.fairXHigh.items[0].score,83);
  assert.equal(out.fairMedium.items[1].score,73);
  assert.equal(out.fairHigh.url,'https://unifybench.ai/data/snapshots/'+s.id+'.json');
  assert.ok(!JSON.stringify(out).includes('private-raw-field'));
  await assert.rejects(effortBoards(uniRead(snapshot,true)));
  for(const change of [
    v=>v.models.push(v.models[0]),v=>v.models[0].families.push(v.models[0].families[0]),
    v=>v.models[0].families[1][2]=2,v=>v.models[0].families[1][1]='unknown',
    v=>v.models[0].effort.settings[0].label='High',v=>v.models[0].effort.unspecified=2,
    v=>v.scoringVersion='changed',v=>v.id='../wrong'
  ]){
    const t=structuredClone(snapshot);change(t);
    await assert.rejects(effortBoards(uniRead(t)));
  }
});
const record=(i=1)=>({row:{model_name:'X '+i+' (High)',organization:'Labs',rating:1200,rating_lower:1190,
  rating_upper:1220,category:'overall',rank:i,vote_count:100,leaderboard_publish_date:date}});
const page=(rows,total=rows.length,partial=false)=>JSON.stringify({rows,partial,num_rows_total:total});
test('Arena 不要求该档标签恰在原表第一行，支持翻页，拒绝重复、混期、半页、跨分类和不可信计数',async()=>{
  const rows=Array.from({length:101},(_,i)=>record(i+3));
  const b=await arenaEffort(async url=>{
    const params=new URL(url).searchParams;
    assert.match(params.get('where'),/ILIKE '%\(Max\)'/);
    return params.has('offset')?page(rows.slice(100),101):page(rows.slice(0,100),101);
  },arenaTasks[0]);
  assert.equal(b.items[0].rank,3);
  assert.equal(b.items.length,101);
  for(const details of [{category:'chinese'},{leaderboard_publish_date:'2026-11-24'},{vote_count:-1},{rating_lower:1222},{model_name:'Model Max'}]){
    const r=record(6);Object.assign(r.row,details);
    await assert.rejects(arenaEffort(async()=>page([record(),r]),arenaTasks[0]));
  }
  for(const html of [page([record()],1,true),page([record(),record()]),page([record()],10000),page([],2)]){
    await assert.rejects(arenaEffort(async()=>html,arenaTasks[0]));
  }
  const agent=record();
  Object.assign(agent.row,{score:-.22,score_ci_lower:-.25,score_ci_upper:-.16,observation_count:102,session_count:66});
  const ips=await arenaEffort(async()=>page([agent]),arenaTasks.at(-1));
  assert.equal(ips.items[0].sessions,66);
  assert.equal(samples(ips,'effAgent')[0].score,-.22);
});
function valsHtml(url,tool,points=false){
  const dataset={'@type':'Dataset',url,dateModified:date,license:'https://creativecommons.org/licenses/by/4.0/'};
  const headers=['Rank','Model',...(tool?['Harness','Score']:['Accuracy']),'Cost / Test','Duration / Test'];
  const cells=i=>`<tr><td>${i}</td><th scope="row"><a href="/models/lab_x${i}">X${i}</a></th>
    ${tool?'<td>'+tool+'</td>':''}<td>71.0${points?'':'%'}</td><td>$0.15</td><td>10s</td></tr>`;
  return `<script type="application/ld+json">${JSON.stringify(dataset)}</script>
    <table aria-labelledby="benchmark-leaderboard-title"><tr>${headers.map(h=>'<th scope="col">'+h+'</th>').join('')}</tr>
    ${cells(1)+cells(2)}</table>`;
}
test('任务单价与分数列不串位，终端固定工具，桌面任务保留单位',async()=>{
  const board=await valsTask(async url=>valsHtml(url,'Mini-SWE-agent'),'taskTerminal');
  assert.equal(board.items[0].score,71);
  assert.equal(board.items[0].costPerTest,.15);
  assert.equal(board.items[0].duration,'10s');
  assert.equal(board.unit,'%');
  const desktop=await valsTask(async url=>valsHtml(url,null,true),'taskDesktop');
  assert.equal(desktop.unit,'分');
  await assert.rejects(valsTask(async url=>valsHtml(url,null),'taskDesktop'));
  await assert.rejects(valsTask(async url=>valsHtml(url,'other'),'taskTerminal'));
  await assert.rejects(valsTask(async url=>valsHtml(url,null).replace('creativecommons.org','example.org'),'taskProof'));
});
const table=name=>`|类别|机构|大模型|【${name}】准确率|平均耗时|消耗|花费|排名（准确率）|
|---|---|---|---|---|---|---|---|
|商用|样例|a(new)|80.0%|1|2|3|1|
|商用|样例|b|0%|1|2|3|2|
|商用|样例|c|/%|1|2|3|3|`;
test('ReLE 区分缺测、零和版本，链接固定在原始提交',()=>{
  const source=[date,sha,'v5.1.2'];
  const b=parseRele(table(reading[0][1]),reading[0],source);
  assert.deepEqual(b.items.map(r=>[r.name,r.score]),[['a',80],['b',0]]);
  assert.match(b.url,new RegExp(sha));
  assert.throws(()=>parseRele(table('其他字段'),reading[0],source));
  assert.throws(()=>parseRele(table(reading[0][1]).replace('80.0%','101%'),reading[0],source));
});
test('重试只补失败批次，原子保留旧版。日期倒退和不完整新版本不混排',async()=>{
  const old=Object.fromEntries(evidenceKeys.map(k=>[k,{date,items:[{name:k}],revision:sha}]));
  const messages=[];
  let calls=0;
  const mock=async url=>{
    calls++;
    if(url.includes('unifybench.ai'))return uniRead(snapshot)(url);
    if(url.includes('api.github.com'))return JSON.stringify([{sha:'b'.repeat(40)}]);
    if(url.endsWith('/README.md'))return '- [2026/11/23] v5.13.1版本';
    if(url.endsWith('.md')&&!url.endsWith('TAU-retail.md'))return table(decodeURIComponent(url.split('/').at(-1).slice(0,-3)));
    throw Error('private-diagnostic');
  };
  const retry=(k,changes)=>evidenceBoards(mock,{...old,[k]:{...old[k],...changes}},m=>messages.push(m),true);
  const saved=await evidenceBoards(mock,old,()=>{},true);
  assert.equal(calls,0);assert.deepEqual(saved,old);
  const ok=await retry('fairXHigh',{stale:true});
  assert.equal(calls,2);
  assert.equal(ok.fairMedium.items.length,2);
  const failed=await retry('fairLow',{stale:true,date:'2026-12-30'});
  assert.ok(levels.every(l=>failed[effortKey(l)].stale));
  assert.equal(failed.fairLow.date,'2026-12-30');
  const mixed=await retry('zhGlyph',{stale:true});
  assert.ok([...reading,...service].every(([k])=>mixed[k].stale&&mixed[k].revision===sha));
  assert.ok(mixed.taskProof===old.taskProof);
  assert.ok(!messages.join().includes('private-diagnostic'));
  assert.match(evidenceWarnings({date,boards:mixed}).join(),/zhRead/);
});
