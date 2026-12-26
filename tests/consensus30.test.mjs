import test from 'node:test';
import assert from 'node:assert/strict';
import {ballots,buildIndex,faceOff,indexExport} from '../site/consensus.js';
import {indexState,renderIndex} from '../site/index-board.js';
import {atlasState,makeBoards,renderAtlas} from '../site/atlas.js';
import {renderDiscover} from '../site/discover.js';

const date='2026-12-26';
function sample(values=[[3,1,1,3],[2,1,2,1],[1,0,0],[4,0]]) {
  const data={date,boards:{},schemaVersion:6};
  ballots.forEach(({key,metric,primary},j)=>{
    const items=values.flatMap((row,i)=>{
      const name='Nova '+(i+1);
      return row[j]==null?[]:[{name,company:'Example',openRouterId:'example/nova-'+(i+1),[metric]:row[j],rank:i+1}];
    });
    (primary?data:data.boards)[key]={title:key,metric,date,items};
  });
  return data;
}
const render=(data,view='list',query='')=>renderIndex(data,{index:indexState([view]),query},()=>'-');
const results=data=>buildIndex(data).ranked.map(r=>[r.name,r.rank,r.score,r.best,r.worst]);

test('独立总榜只对比共有项，零分有效，平分半票，每个对手等权',()=>{
  const d=sample(),copy=structuredClone(d);
  const {ranked,watch,sources}=buildIndex(d);
  assert.deepEqual(d,copy);
  assert.deepEqual(ranked.map(r=>[r.rank,r.score,r.count]),[[1,81.3,4],[2,68.8,4],[3,0,3]]);
  assert.equal(watch[0].name,'Nova 4');
  assert.deepEqual(faceOff(ranked[0],ranked[1]).wins,[2.5,1.5]);
  assert.deepEqual(faceOff(ranked[0],ranked[2]).wins,[3,0]);
  assert.deepEqual(sources.map(s=>s.used),[3,3,3,2,0,0]);
  assert.equal(ranked[0].pairs.size,2);
  const expect=results(d);
  for(const board of [d.benchlm,d.epoch,d.intelligence,...Object.values(d.boards)])board.items.reverse();
  d.landscape={tiers:[{models:[{name:'Nova 4',score:1000}]}]};
  d.boards.usage={items:[{name:'Nova 4',tokens:999999999}]};
  d.benchlm.items.forEach((r,i)=>Object.assign(r,{priceIn:i,priceOut:100-i,rank:50,open:i%2===0}));
  assert.deepEqual(results(d),expect);
});
test('同分并列，撤去来源后重算名次区间，全榜样本太少就不排',()=>{
  const d=sample([[3,3,1],[2,2,2],[0,0,0]]);
  const [a,b,c]=buildIndex(d).ranked;
  assert.deepEqual([a.rank,a.best,a.worst,b.rank,b.best,b.worst,c.worst],[1,1,1,2,1,2,3]);
  const tied=sample([[2,2,2],[2,2,2],[1,1,1]]);
  assert.deepEqual(buildIndex(tied).ranked.map(x=>x.rank),[1,1,3]);
  const few=sample([[1,2,3],[0,1,0]]);
  assert.equal(buildIndex(few).ranked.length,0);
  assert.equal(buildIndex(few).watch.length,2);
  assert.match(render(few),/暂不发布名次/);
  assert.match(render(few,'compare'),/可比样本不足/);
});
test('缺少三分之二对手的样本只观察，已退出样本不参与别人的分母',()=>{
  const d=sample([[5,5,null,5],[4,4,null,4],[3,3,null,3],[2,2,2,2],[null,0,0,null,0]]);
  const {ranked,watch,minimum}=buildIndex(d);
  assert.equal(watch.length,1);
  assert.equal(watch[0].count,3);
  assert.equal(minimum,2);
  assert.deepEqual(ranked.map(r=>r.pairs.size),[3,3,3,3]);
  assert.equal(ranked[3].score,0);
  assert.match(render(d,'watch'),/可比较的对手不足/);
});
test('只按路由或无歧义的完整型号补齐，忽略多配置、未分辨厂商和相似版本',()=>{
  const d=sample([[5,5,5],[4,4,4],[3,3,3]]);
  d.boards.simpleBench.items=[
    {name:'Nova-1',company:'EXAMPLE',score:50},{name:'Nova 2 high',company:'Example',score:49},
    {name:'Nova 3',company:'Other',score:48},{name:'Nova 2',score:44},
    {name:'Nova 3',company:'Example',agent:'ReAct',score:40}
  ];
  d.boards.valsIndex.items=[{name:'Nova 2',company:'Example',score:44},{name:'Nova 2',company:'Example',score:45}];
  d.boards.arcPrize.items=[{name:'Nova 1',score:60},{name:'Nova 2',score:11},{name:'Nova 3',score:101}];
  d.epoch.items.push({name:'Nova 1',company:'Other',openRouterId:'other/nova-1',eci:123});
  const [a,b,c]=buildIndex(d).ranked;
  assert.equal(a.results.get('simpleBench').score,50);
  assert.ok(!a.results.has('arcPrize'));
  assert.ok(!b.results.has('simpleBench'));
  assert.ok(b.repeated.has('valsIndex')&&!b.results.has('valsIndex'));
  assert.equal(b.results.get('arcPrize').score,11);
  assert.equal(c.count,3);
});
test('沿用、过期、指标变更和无法确定日期的来源不计分，价格与采集时间各自注明',()=>{
  const d=sample(Array.from({length:4},(_,i)=>Array(6).fill(i)));
  d.benchlm.date='2026-11-11';
  delete d.intelligence.date;
  d.intelligence.updatedAt='2026-12-22T00:00:00Z';
  d.intelligence.items[0].priceIn=-1;
  d.intelligence.items[0].priceOut=10;
  d.boards.simpleBench.stale=true;
  d.boards.valsIndex.date='2026-11-10';
  d.boards.arcPrize.metric='cost';
  const idx=buildIndex(d);
  assert.deepEqual(idx.sources.map(s=>s.reason),['','','','超过 45 天','沿用旧版','指标变化']);
  assert.equal(idx.ranked.length,4);
  assert.equal(idx.ranked.at(-1).quote,undefined);
  assert.match(render(d,'method'),/采集 2026-12-22/);
  delete d.intelligence.updatedAt;
  assert.equal(buildIndex(d).ranked.length,0);
  d.intelligence.date='2026-12-30';
  assert.equal(buildIndex(d).sources[2].reason,'日期异常');
  d.stale=true;
  assert.match(render(d),/暂停排名/);
  assert.equal(buildIndex(d).ranked.length,0);
});
test('近期上架模型可在总榜搜到观察结果，过期与沿用上架表不影响模型身份',()=>{
  const d=sample();
  d.boards.fresh={metric:'created',items:[
    {name:'Nova Ultra',company:'Example',created:'2026-12-23'},
    {name:'Past',company:'Example',created:'2026-11-26'}
  ]};
  const idx=buildIndex(d);
  assert.deepEqual(idx.watch.map(r=>r.name),['Nova Ultra','Nova 4']);
  assert.match(render(d,'list','Nova Ultra'),/观察名单中匹配 1 项/);
  d.boards.fresh.stale=true;
  assert.equal(buildIndex(d).watch.length,1);
});
test('总榜可直达同名原分，支持对比书签，转义不可信内容与残缺链接',()=>{
  const d=sample();
  assert.match(render(d),/#benchmarks\/benchlm\/Nova%201/);
  const compare=indexState(['compare','example%2Fnova-3','example%2Fnova-1']);
  assert.equal(compare.left,'example/nova-3');
  const html=renderIndex(d,{index:compare},()=>'-');
  assert.match(html,/data-copy-pair="#airank\/compare\/example%2Fnova-3\/example%2Fnova-1"/);
  assert.equal(indexState(['__proto__']).view,'list');
  assert.equal(indexState(['compare','%xx']).left,'');
  for(const b of [d.benchlm,d.epoch,d.intelligence]) {
    b.items[0].name='<img onerror=x>';
    b.url='javascript:alert(0)';
  }
  const newer=structuredClone(d);
  assert.match(render(newer),/&lt;img/);
  for(const v of ['list','method','compare'])assert.doesNotMatch(render(newer,v),/<img|javascript:/);
});
test('上架日和用量在新版及经典版均可读，日期不绘制分数条',()=>{
  const d=sample();
  d.boards.fresh={metric:'created',title:'新上架',items:[{name:'A',created:date},{name:'B',created:'?'}]};
  d.boards.usage={metric:'tokens',title:'用量',items:[{name:'C',tokens:21480000}]};
  const fresh=makeBoards(d).find(b=>b.key==='fresh');
  assert.equal(fresh.items.length,1);
  const view=board=>renderAtlas(d,{atlas:{...atlasState(),board}},()=>'-');
  assert.match(view('fresh'),/<strong>2026-12-26<\/strong>/);
  assert.doesNotMatch(view('fresh'),/width:NaN/);
  assert.match(view('usage'),/2,?148万/);
  for(const group of ['fresh','usage']){
    const html=renderDiscover(d,{group,view:'airank'},()=>'-');
    assert.match(html,group==='fresh'?/上架 2026-12-26/:/21,480,000 tokens/);
  }
});

test('导出仅含公开证据，移除来源后重算名次能复核，原榜 URL 仅保留 HTTPS',()=>{
  const d=sample();
  d.benchlm.url='https://benchlm.ai/';
  d.epoch.url='javascript:alert(0)';
  d.benchlm.items[0].debug='test-local-state';
  const index=buildIndex(d);
  const out=indexExport(index);
  assert.equal(out.method,'infodiff-ai-v1');
  assert.equal(out.items.length,index.ranked.length);
  assert.equal(out.sources[0].url,d.benchlm.url);
  assert.equal(out.sources[1].url,null);
  assert.equal(out.items[0].evidence.epoch.score,1);
  assert.deepEqual(out.items[0].rankWithoutSource,index.ranked[0].without);
  assert.equal(Object.keys(out.items[0].rankWithoutSource).length,4);
  assert.doesNotMatch(JSON.stringify(out),/test-local-state|javascript:|Nova 4/);
  assert.match(render(d),/移除此来源后/);
});
