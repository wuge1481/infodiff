import test from 'node:test';
import assert from 'node:assert/strict';
import {parseReference,referenceBoards,referenceKeys} from '../reference-rank.mjs';

const now='2026-12-26T00:00:00Z';
const rows=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const simple=()=>`const leaderboardData = [
 {rank: "-", model: "Human", score: "98%", organization: "", dateAdded: null},
${rows(21,i=>` {rank: "${i+1}th", model: "Example ${i}", score: "${i===1?90:90-i}%", organization: "Studio", dateAdded: ${i===5?'"2026-10-10"':'null'}},`).join('\n')}
];
const otherData = [{model:"Not a result",score:"100%"}];`;
const math=()=>`Expected performance
const releasePoints = ${JSON.stringify(rows(18,i=>({name:'Model '+i,creator:'Studio',capability:20+i+0.124,
  slug:'slug_'+i,release_date:'2026-10-01'})))};`;
const term=(version='4.1',by='metrics.accuracy')=>{
  const leaderboard={id:'live',package:'terminal-bench/terminal-bench',title:'Terminal-Bench '+version,
    rank_by:[{accessor:by,direction:'desc'}],updated_at:'2026-10-09T01:23:00Z'};
  const configs=rows(7,i=>({
    status:i===0?'hidden':'display',leaderboard_id:i===1?'other':'live',rank:i,
    metadata:{model_display:{label:'Core'},agent_display:{label:'Runner '+i},model_org:{label:'Studio'},reasoning_effort:'high',is_router:i===2},
    metrics:{n_trials:50,accuracy:70-i,accuracy_ci95_half_width:1.8}
  }));
  const text='a2:'+JSON.stringify({leaderboard,rows:configs})+'\n';
  return [text.slice(0,39),text.slice(39)].map(part=>'<script>self.__next_f.push('+JSON.stringify([1,part])+')</script>').join('');
};
const eq=()=>`const EQBENCH4_DATA = ${JSON.stringify({generated_at:'2026-10-05T12:05:03Z',
  models:rows(7,i=>({display:'Chat '+i,n_scenarios:120,rank:i+1,elo:1100-i,ci_low:1000,ci_high:1200}))})};`;
test('SimpleBench 只提取选择题和模型，忽略人类与其他表，按最新收录日标注',()=>{
  const board=parseReference('simpleBench',simple(),now);
  assert.equal(board.items.length,21);
  assert.deepEqual(board.items.slice(0,3).map(r=>r.rank),[1,1,3]);
  assert.equal(board.date,'2026-10-10');
  assert.equal(board.metricLabel,'AVG@5');
  assert.throws(()=>parseReference('simpleBench',simple().replace('90%','190%'),now));
  assert.throws(()=>parseReference('simpleBench',simple().replace('Example 1"','Example 0"'),now));
  assert.throws(()=>parseReference('simpleBench',simple().replace('2026-10-10','2027-01-01'),now));
  assert.throws(()=>parseReference('simpleBench',simple().replace('Example 1"','<script>"'),now));
});
test('MathArena 仅解析预期表现，不把发布日当评测日，详情地址限定在原站',()=>{
  const board=parseReference('mathArena',math().replace('slug_0','../../test'),now);
  assert.equal(board.items.length,17);
  assert.equal(board.items[0].score,37.12);
  assert.equal(board.items[0].url,'https://matharena.ai/models/slug_17');
  assert.equal(board.date,undefined);
  assert.equal(board.updatedAt,now);
  assert.match(board.description,/估计/);
  assert.throws(()=>parseReference('mathArena',math().replace('Expected performance','Price'),now));
});
test('Terminal-Bench 还原分片，保留官方版本、工具、路由、推理配置、区间和跳号',()=>{
  const board=parseReference('terminalBench',term(),now);
  assert.equal(board.items.length,5);
  assert.equal(board.items[0].rank,2);
  assert.equal(board.items[0].name,'Core × Runner 2 (high)');
  assert.equal(board.items[0].score,68);
  assert.match(board.items[0].note,/路由.*50 次试验.*1.8 个百分点/);
  assert.equal(board.date,'2026-10-09');
  assert.throws(()=>parseReference('terminalBench',term('4.1','latency'),now));
  assert.throws(()=>parseReference('terminalBench',term('unknown'),now));
  assert.throws(()=>parseReference('terminalBench',term()+term(),now));
  assert.throws(()=>parseReference('terminalBench',term().slice(0,-10),now));
});
test('EQ-Bench 的 Elo 和区间独立保存，拒绝未知脚本、空页和超大载荷',()=>{
  const b=parseReference('eqBench',eq(),now);
  assert.equal(b.items[0].elo,1100);
  assert.deepEqual([b.items[0].lower,b.items[0].upper],[1000,1200]);
  assert.equal(b.date,'2026-10-05');
  for(const key of referenceKeys)assert.throws(()=>parseReference(key,'<html>unavailable</html>'));
  assert.throws(()=>parseReference('constructor',eq()));
  assert.throws(()=>parseReference('eqBench',eq()+'\nrecompute()'));
  assert.throws(()=>parseReference('eqBench',' '.repeat(5*1024*1024+1)));
});
test('四榜分开恢复，正常来源同日不重抓，异常回退原时间并标注沿用',async()=>{
  let calls=0;
  const reader=async url=>{
    calls++;
    return url.startsWith('https://simple-bench.com/')?simple():url.includes('matharena.ai')?math():url.includes('tbench.ai')?term():eq();
  };
  const first=await referenceBoards(reader);
  assert.deepEqual(Object.keys(first),referenceKeys);
  assert.equal(calls,4);
  first.eqBench.stale=true;
  const retried=await referenceBoards(reader,first,()=>{},true);
  assert.equal(calls,5);
  assert.ok(!retried.eqBench.stale);
  assert.equal(retried.simpleBench,first.simpleBench);
  const old={...retried,eqBench:{...retried.eqBench,date:'2026-10-23'},
    mathArena:{...retried.mathArena,items:Array(40).fill({})}};
  const warnings=[];
  const result=await referenceBoards(url=>url.includes('tbench.ai')?Promise.reject(Error('sensitive detail')):reader(url),old,m=>warnings.push(m));
  assert.equal(result.eqBench.date,old.eqBench.date);
  assert.equal(result.terminalBench.updatedAt,old.terminalBench.updatedAt);
  for(const k of ['eqBench','mathArena','terminalBench'])assert.equal(result[k].stale,true);
  assert.ok(!result.simpleBench.stale);
  assert.equal(warnings.length,3);
  assert.doesNotMatch(warnings.join(' '),/sensitive detail/);
});
