import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {geckoBoard,missingRankSource,fetchModelRank} from '../model-rank.mjs';
import {rankHealth,rankWarning} from '../rank-health.mjs';
import {currentIndex,indexExport} from '../site/consensus.js';
import {currentV2,exportV2} from '../site/consensus-v2.js';
import {validBook} from '../site/track-record.js';
import {buildTrend,trendCSV,lastBenchSnapshot} from '../site/trend-data.js';
import {renderIndex,indexState} from '../site/index-board.js';
import {commonPanel,matchedPair} from '../site/comparable.js';
import {makeBoards} from '../site/atlas.js';
import {daily,pack} from './fixtures/trends.mjs';

const day='2027-01-02';
const raw=()=>({
  source:'BenchGecko',as_of:day,attribution:'Source: BenchGecko',meta:{page:1,limit:200,total:25},
  data:Array.from({length:25},(_,i)=>({name:'Sim '+i,provider:'Example',slug:'sim-'+i,
    scores:{other:99},url:'https://wrong.invalid',rank:i===24?null:i+1,avg_score:i===24?0:91-i}))
});
function sample(date=day) {
  const data=daily(date,1,[80,60,40,20],6);
  data.boards.benchGecko={...structuredClone(data.benchlm),source:'BenchGecko',url:'https://benchgecko.ai/'};
  data.benchlm.stale=true;
  return data;
}

test('只采集官方发布的综合分和名次，拒绝占位项、重复型号、倒序、半页和错误日期',()=>{
  const fixture=raw();
  Object.assign(fixture.data[0],{name:'Qwen4-Max',provider:'Alibaba Qwen',provider_slug:'alibaba'});
  Object.assign(fixture.data[1],{name:'Qwen4 Max 0211',provider:'Alibaba Qwen',provider_slug:'alibaba'});
  const board=geckoBoard(fixture,new Map([['alibaba/qwen4-max',{openRouterId:'qwen/qwen4-max'}]]),day);
  assert.equal(board.items.length,24);
  assert.equal(board.items[0].openRouterId,'qwen/qwen4-max');
  assert.equal(board.items[1].openRouterId,undefined);
  assert.equal(board.items[0].score,91);
  assert.equal(board.date,day);
  assert.doesNotMatch(JSON.stringify(board),/wrong.invalid|"scores"/);
  assert.equal(board.attribution,'Source: BenchGecko');
  const mutations=[
    d=>d.data.pop(),d=>d.meta.page=2,d=>d.as_of='2026-10-10',d=>d.as_of='2027-02-30',
    d=>d.data[3].name='Sim-2',d=>d.data[3].slug='sim-2',d=>d.data[1].avg_score=99,
    d=>d.data[3].slug='../file',d=>d.data[1].avg_score=null,d=>d.data[1].rank='2',
    d=>d.data[3].avg_score=NaN,d=>d.data[5]=null,d=>d.attribution='',d=>d.source='unknown'
  ];
  for(const mutate of mutations){
    const d=raw();mutate(d);
    assert.throws(()=>geckoBoard(d,new Map(),day));
  }
});

test('两个综合信源只取其一，替代前后计算规则及旧快照保持一致，下载逐项可查',()=>{
  const legacy=daily(day,1,[80,60,40,20],6),updated=sample(),copy=structuredClone(updated);
  for(const method of [currentIndex,currentV2]){
    const before=method(legacy),after=method(updated);
    assert.deepEqual(after.ranked.map(r=>[r.id,r.rank,r.score,r.tier]),before.ranked.map(r=>[r.id,r.rank,r.score,r.tier]));
    assert.ok(after.ranked.every(r=>r.count===6&&r.primary===3&&!r.results.has('benchlm')));
  }
  const both={...updated,benchlm:legacy.benchlm};
  assert.deepEqual(currentV2(both).active,currentV2(legacy).active);
  const v=currentV2(updated),exp=exportV2(updated);
  assert.equal(v.active.length,6);
  assert.deepEqual(commonPanel(v).keys,v.active);
  assert.equal(matchedPair(v.ranked[0],v.ranked[1]).keys.length,6);
  assert.deepEqual(Object.keys(exp.weights),v.active);
  assert.deepEqual(Object.values(exp.weights),[1,1,1,1,1,1]);
  assert.equal(exp.trial.weights.benchGecko,1);
  assert.equal(exp.trial.weights.simpleBench,.5);
  assert.equal(exp.trial.weights.intelligence,.5);
  assert.equal(exp.sources[0].referenceCount,4);
  assert.match(indexExport(currentIndex(updated)).sources[0].credit,/Source: BenchGecko/);
  assert.equal(exp.items[0].rankWithoutSource.benchGecko,1);
  assert.deepEqual(updated,copy);
});

test('旧档不会触发每日重复请求，新源失败标旧并暂停计分，不回填成 BenchLM',async()=>{
  const today=new Date().toISOString().slice(0,10);
  const d=sample(today);
  for(const k of ['text','image','livebench'])d[k]={items:[{}]};
  d.boards.benchlm_coding={stale:true,items:[{}]};
  assert.equal(missingRankSource(d),false);
  const previous=structuredClone(d);
  previous.boards.benchGecko.stale=true;
  assert.ok(missingRankSource(previous));
  const old=raw();old.as_of=new Date(Date.parse(today)-86400000).toISOString().slice(0,10);
  const calls=[];
  const out=await fetchModelRank({previous,retry:true,readJSON:async u=>{
    calls.push(u);if(u.startsWith('https://benchgecko.ai/'))return old;
    throw Error('offline');
  },readText:async()=>{throw Error('offline')}});
  assert.ok(!calls.some(u=>u.includes('benchlm.ai')));
  assert.deepEqual(out.boards.benchGecko,previous.boards.benchGecko);
  const v=currentV2(previous);
  assert.equal(v.active.length,5);
  assert.equal(v.sources[0].stats.key,'benchGecko');
  assert.ok(!v.active.includes('benchlm')&&!v.active.includes('benchGecko'));
  assert.ok(v.ranked.every(r=>r.count===5));
  assert.match(rankHealth(previous,d).warnings.join(),/BenchGecko/);
  assert.equal(rankWarning('BenchGecko 暂不可用，HTTP 429'),'BenchGecko 暂不可用（HTTP 429）');
  assert.equal(rankWarning('BenchGecko 暂不可用，HTTP 403?query=private'),'BenchGecko 暂不可用');
  const thin=structuredClone(previous);thin.intelligence.stale=true;
  assert.ok(rankHealth(thin,d).warnings.some(s=>s.includes('样本减少')));
  assert.equal(currentV2(thin).ranked.length,0);
});

test('月度存档按来源键分离，旧六源回看、单日多版、历史复算和 CSV 署名一致',async()=>{
  const first=daily('2026-12-31',1,[85,73,52],6),d=sample();
  const last=daily('2027-01-01',1,[91,74,63,21],6),middle=structuredClone(last);
  middle.benchlm.stale=true;
  middle.updatedAt='2027-01-01T04:15:00Z';
  d.benchlm.updatedAt=last.updatedAt;
  const data=pack(first,last,middle,d);
  const load=async key=>key==='ai-history'?data.catalog:data.books.find(b=>key==='ai-history-'+b.month);
  assert.ok(data.books.every(validBook));
  const bad=structuredClone(data.books.at(-1));
  bad.snapshots.at(-1).voters.push('benchlm');
  assert.ok(!validBook(bad));
  const view=buildTrend(data,{range:'all',mode:'score',metric:'v2'});
  const byDate=view.observations;
  assert.equal(byDate[1].v2.active[0],'benchlm');
  assert.equal(byDate[2].v2.size,4);
  assert.equal(byDate[2].v2.active.length,5);
  assert.equal(byDate[3].v2.active[0],'benchGecko');
  assert.equal(byDate[3].v2.byId.get('moon/m1').score,currentV2(d).ranked[0].score);
  assert.match(trendCSV(view),/Source: BenchGecko/);
  assert.match(trendCSV(view),/BenchLM.ai/);
  assert.match(view.shifts.at(-1),/来源调整/);
  const prev=await lastBenchSnapshot(load,d);
  assert.equal(prev.snapshot.at,last.updatedAt);
  assert.equal(prev.items[0].name,'微星 1');
  assert.equal(prev.items[0].score,currentV2(last).ranked[0].score);
  assert.equal(prev.partial,false);
  const partial=await lastBenchSnapshot(async k=>k==='ai-history-2027-01'?null:load(k),d);
  assert.equal(partial.partial,true);
  assert.equal(partial.snapshot.date,first.date);
  assert.deepEqual((await lastBenchSnapshot(async k=>k==='ai-history'?data.catalog:null,d)).items,[]);
});

test('展示最新榜、历史对照与原始分榜，首页不连接第三方组件，原有权限隔离不变',()=>{
  const d=sample();
  d.benchlm.dataUrl='https://benchlm.ai/data/leaderboard.json';
  const html=renderIndex(d,{index:indexState(['v2']),query:''},()=>'-');
  assert.match(html,/Source: BenchGecko/);
  assert.match(html,/6 个计分来源/);
  assert.match(html,/旧六源回看/);
  assert.doesNotMatch(html,/<iframe|data\/leaderboard.json/);
  assert.equal(indexState(['v2','previous']).view,'previous');
  assert.equal(indexState(['v2','previous']).edition,'v2');
  assert.equal(makeBoards(d).find(b=>b.key==='benchlm').dataUrl,undefined);
  const get=k=>readFileSync(new URL('../site/'+k,import.meta.url),'utf8');
  assert.match(get('index.html'),/frame-src 'none'/);
  const frame=get('benchlm.html'),js=get('benchlm.js');
  assert.match(frame,/frame-src https:\/\/benchlm\.ai\/embed\/leaderboard;/);
  assert.match(frame,/connect-src 'none'|default-src 'none'/);
  assert.match(frame,/nofollow|noreferrer/);
  assert.doesNotMatch(js,/innerHTML|sessionStorage|localStorage|\.contentDocument|\.contentWindow|postMessage|Authorization|allow-top-navigation/);
  assert.match(js,/categories.has\(hash\)/);
  assert.match(get('sw.js'),/benchlm\.html\?v=\d+/);
});
