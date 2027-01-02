import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ballots} from '../site/consensus.js?v=53';
import {currentV2} from '../site/consensus-v2.js?v=53';
import {indexState,renderIndex} from '../site/index-board.js?v=53';
import {panelURL,pairCheck,commonView} from '../site/compare-board.js?v=53';
import {matchedPair,inspectPanel,commonPanel,exportCommon} from '../site/comparable.js?v=53';

const all=ballots.map(b=>b.key), four=all.slice(0,4);
const row=(id,rank,values,score)=>({id,rank,name:id,
  standard:Object.fromEntries(values.map((x,i)=>[all[i],x]).filter(([,x])=>x!=null)),
  score:score??values.filter(Number.isFinite).reduce((s,x)=>s+x,0)/values.filter(Number.isFinite).length});
function fixture(){
  return {active:all,asOf:'2026-01-01',reference:23,ranked:[
    row('unmeasured',1,[null,1.6,1.6,1.6,1.6]),
    row('A',2,[.3,.6,.3,.4,2]),
    row('B',3,[.5,.5,.5,.5]),
    row('C',4,[.2,.4,.6,.4]),
    row('D',5,[.2,.4,.6,.4,-.2]),
  ]};
}

test('固定参赛者口径剔除缺测者，升降从同一批参赛者原序算起，缺测绝不按零分',()=>{
  const index=fixture(), original=structuredClone(index);
  const p=commonPanel(index,four.join(','));
  assert.deepEqual(p.items.map(r=>[r.id,r.overall,r.before,r.rank,r.delta]),[
    ['B',3,2,1,1],['A',2,1,2,-1],['C',4,3,2,1],['D',5,4,2,2]
  ]);
  assert.deepEqual(p.excluded,[{id:'unmeasured',name:'unmeasured',absent:['benchlm']}]);
  assert.equal(p.changed,4);
  assert.equal(p.items[1].score,.4);
  assert.deepEqual(index,original);
  const sample=exportCommon(index,four.join(','));
  assert.deepEqual(sample.items,p.items);
  assert.deepEqual(sample.keys,four);
  assert.equal(sample.reference,'infodiff-ai-v2');
  assert.deepEqual(sample.pairAudit,inspectPanel(index).totals);
  for(const r of sample.items)assert.equal(Object.keys(r.standard).length,4);
});

test('共同评测至少四项并且综合项至少两项，比较满足对称性',()=>{
  const {ranked:[m,a,b]}=fixture();
  const pair=matchedPair(a,b);
  assert.equal(pair.reversed,true);
  assert.equal(pair.close,false);
  assert.equal(pair.delta,-matchedPair(b,a).delta);
  assert.deepEqual(pair.keys,four);
  assert.equal(matchedPair(b,m).missing,'sources');
  const x=row('X',1,[1,null,null,4,2,6]),y=row('Y',2,[2,4,4,1,4,1]);
  const thin=matchedPair(x,y);
  assert.equal(thin.missing,'primary');
  assert.equal(thin.delta,null);
  assert.equal(thin.reversed,false);
  assert.match(pairCheck(x,y),/不计算同源胜负/);
  assert.ok(!pairCheck(x,y).includes('用这组来源重排'));
  const unavailable={active:all,ranked:[x,y]};
  assert.deepEqual(inspectPanel(unavailable).totals,{pairs:1,thin:0,missingPrimary:1,eligible:0,reversals:0,close:0});
  assert.equal(commonPanel(unavailable).items.length,0);
  assert.match(commonView(unavailable,{},commonPanel(unavailable)),/没有符合条件/);
});

test('沿用 v2 未舍入分和档首阈值，精确同分同名次，极小差距不误报 0.000 胜负',()=>{
  const z=[1,1,1-.00001,.95,.949999].map((x,i)=>row('M'+i,i+1,Array(4).fill(x)));
  const out=commonPanel({active:all,ranked:z}).items;
  assert.deepEqual(out.map(r=>r.tier),[1,1,1,1,2]);
  assert.deepEqual(out.map(r=>r.rank),[1,1,3,4,5]);
  assert.match(pairCheck(z[0],z[1]),/同源分相同/);
  assert.match(pairCheck(z[0],z[2]),/小于 0.001/);
  assert.equal(matchedPair(z[0],z[3]).close,true);
  assert.equal(matchedPair(z[0],z[4]).close,false);
});

test('相同覆盖时偏好更多来源，默认组合不按成绩挑，失效链接回到有效组合',()=>{
  const index={active:all,ranked:[row('A',1,[1,1,1,1,0,0]),row('B',2,[0,0,0,0,1,1])]};
  assert.deepEqual(commonPanel(index).keys,all);
  const p=commonPanel(index,'invalid');
  assert.equal(p.missing,true);
  assert.deepEqual(p.keys,all);
  assert.match(commonView(index,{},p),/链接中的组合本期不满足门槛/);
  assert.equal(indexState(['common']).view,'list');
  assert.equal(indexState(['v1','common']).view,'list');
  assert.equal(indexState(['compare','A','B']).edition,'v1');
  const state=indexState(panelURL(all).slice(1).split('/').slice(1));
  assert.equal(state.selection,all.join(','));
  assert.equal(state.edition,'v2');
  assert.equal(state.view,'common');
  assert.deepEqual(commonPanel({active:[],ranked:[]}).items,[]);
});

test('来源切换后保留原组合计算规则，旧来源链接不能静默指向新量表',()=>{
  const old=fixture(),next=structuredClone(old);
  next.active[0]='benchGecko';
  for(const {standard:s} of next.ranked)if(Object.hasOwn(s,'benchlm')){
    s.benchGecko=s.benchlm;
    delete s.benchlm;
  }
  const selection=four.join(','),revised=['benchGecko',...four.slice(1)].join(',');
  const a=commonPanel(old,selection),b=commonPanel(next,revised);
  assert.deepEqual(b.keys,revised.split(','));
  assert.deepEqual(b.items.map(r=>[r.id,r.rank,r.score]),a.items.map(r=>[r.id,r.rank,r.score]));
  assert.deepEqual(inspectPanel(next).totals,inspectPanel(old).totals);
  assert.equal(commonPanel(next,selection).missing,true);
  assert.equal(commonPanel(old,revised).missing,true);
  assert.match(commonView(next,{},b),/BenchGecko/);
  assert.doesNotMatch(commonView(next,{},b),/BenchLM/);
});

test('真实快照逐组合独立验算、链接、缺失解释与搜索稳定性，旧版与过期快照隔离',()=>{
  const data=JSON.parse(readFileSync(new URL('../site/data/airank.json',import.meta.url)));
  const index=currentV2(data);
  const before=JSON.stringify(index.ranked);
  const {options,totals:t}=inspectPanel(index);
  // 用独立的规则核对真实快照。历史样本的 ballots 仅列出原六源。
  const primary=new Set(['benchlm','benchGecko','epoch','intelligence']);
  assert.ok(index.active.length<=6);
  assert.ok(!(index.active.includes('benchlm')&&index.active.includes('benchGecko')));
  assert.equal(t.pairs,index.ranked.length*(index.ranked.length-1)/2);
  assert.equal(t.pairs,t.eligible+t.missingPrimary+t.thin);
  assert.ok(t.eligible>=t.reversals&&t.reversals>=t.close);
  for(const o of options){
    assert.ok(o.keys.every(k=>index.active.includes(k)));
    assert.equal(new Set(o.keys).size,o.keys.length);
    assert.ok(o.keys.length>=4&&o.keys.filter(k=>primary.has(k)).length>=2);
    const p=commonPanel(index,o.keys.join(','));
    assert.equal(p.items.length,o.n);
    assert.equal(p.items.length+p.excluded.length,index.ranked.length);
    for(const r of p.items){
      const direct=o.keys.map(k=>index.ranked.find(m=>m.id===r.id).standard[k]).reduce((s,n)=>s+n,0)/o.keys.length;
      assert.ok(Math.abs(r.score-direct)<1e-12);
      assert.equal(r.rank,1+p.items.filter(m=>m.score-r.score>1e-10).length);
      assert.equal(r.before,1+p.items.filter(m=>m.original-r.original>1e-10).length);
    }
  }
  const view=(input,parts,q='')=>renderIndex(input,{index:indexState(parts),query:q},()=>'<p>无数据</p>');
  const v=view(data,['v2','common','<img src=x>']);
  assert.doesNotMatch(v,/<img src=x>|NaN|Infinity/);
  assert.doesNotMatch(view(data,['v1']),/class="ic-summary"|同源对照/);
  assert.match(view({...data,stale:true},['v2','common']),/暂停排名/);
  if(options.length){
    const keys=options[0].keys.join(',');
    const out=view(data,['v2','common',keys],'__no_such_model__');
    assert.ok(out.includes('href="#airank/v2/common/'+keys+'" data-index-edition="v2"'));
    assert.match(out,/没有匹配的型号/);
    assert.doesNotMatch(out,/class="ic-item"/);
  }
  assert.equal(JSON.stringify(index.ranked),before);
});
