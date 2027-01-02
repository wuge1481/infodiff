import {createHash} from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import {ballots,buildIndex} from '../site/consensus.js';
import {currentV2,standardPanel,exportV2,replayV2,snapshotExport,sensitivity} from '../site/consensus-v2.js';
import {indexState,renderIndex} from '../site/index-board.js';
import {newBook,takeSnapshot,summarize} from '../site/track-record.js';
import {buildTrend,compareRows,trendCSV,format,variation} from '../site/trend-data.js';
import {learnAnchor} from '../site/learn.js';
import {readFileSync} from 'node:fs';
const src=readFileSync(new URL('../site/index-board.js',import.meta.url),'utf8');
const {prefs}=await import('../site/'+src.match(/(ui\.js\?v=\d+)/)[1]);

const keys=ballots.map(s=>s.key);
const toPool=values=>values.map((row,i)=>({id:'alpha/'+i,name:'Model '+i,rank:i+1,score:i+3,
  results:new Map(row.flatMap((score,j)=>score==null?[]:[[keys[j],{score}]]))}));
function fixture(){
  const date='2026-12-26',data={date,boards:{},updatedAt:date+'T10:00:00Z',schemaVersion:6};
  const values=[[92,167,61,79,84,90],[87,177,58,72,92,85],[62,152,44,65,null,null],[73,128,39,null,null,null]];
  ballots.forEach(({key,primary,metric},j)=>{
    const items=values.flatMap((r,i)=>r[j]==null?[]:[{name:'Model '+i,company:'Alpha',openRouterId:'alpha/'+i,[metric]:r[j],rank:i+1}]);
    (primary?data:data.boards)[key]={title:key,date,metric,items};
  });
  return data;
}
const html=(data,parts=[])=>renderIndex(data,{index:indexState(parts),query:''},()=>'-');

test('v2 以同日 v1 为固定参照，准确匹配、四源门槛和原有投票不互相污染',()=>{
  const data=fixture(),copy=structuredClone(data);
  const idx=currentV2(data),v1=buildIndex(data);
  assert.equal(idx.reference,4);
  assert.equal(idx.ranked.length,3);
  assert.equal(idx.watch[0].name,'Model 3');
  assert.ok(idx.watch[0].v1);
  assert.equal(idx.sources[0].stats.center,78.5);
  assert.equal(idx.sources[0].stats.n,4);
  assert.equal(idx.sources[0].used,3);
  for(const r of idx.ranked){
    assert.equal(r.v1,v1.ranked.find(t=>r.id===t.id).rank);
    const scores=Object.values(r.standard);
    assert.equal(r.score,scores.reduce((x,y)=>x+y)/scores.length);
    assert.ok(r.best<=r.rank&&r.rank<=r.worst);
    assert.deepEqual(Object.keys(r.without),idx.active);
    for(const key of idx.active){
      const other=t=>Object.entries(t.standard).filter(([k])=>key!==k).map(([,z])=>z);
      const score=t=>other(t).reduce((x,y)=>x+y)/other(t).length;
      assert.equal(r.without[key],1+idx.ranked.filter(x=>score(x)>score(r)+1e-10).length);
    }
  }
  assert.deepEqual(data,copy);
  assert.deepEqual(exportV2(data).referenceItems.map(r=>r.id),v1.ranked.map(r=>r.id));
  assert.equal(exportV2(data).method,'infodiff-ai-v2');
  assert.equal(currentV2({...data,stale:true}).ranked.length,0);
});

test('恒定、单例、未投票来源不进入分母，零分有效，覆盖和综合源门槛同时生效',()=>{
  const rows=toPool([[0,0,0,0,0,1],[2,2,2,2,0],[4,null,null,4,0],[null,null,4,5,0]]);
  const v=standardPanel(rows,keys);
  assert.deepEqual(v.active,keys.slice(0,4));
  assert.equal(v.sources[4].valid,false);
  assert.equal(v.sources[5].valid,false);
  assert.equal(v.ranked.length,2);
  assert.ok(v.ranked[1].score<0);
  assert.equal(standardPanel(rows,keys.slice(0,3)).ranked.length,0);
  assert.equal(standardPanel(rows,[]).ranked.length,0);
  const low=toPool([[9,null,null,9,9,9],[6,6,6,6,6,6],[1,1,1,1,1,1]]);
  assert.deepEqual(standardPanel(low,keys).hold.map(x=>x.id),['alpha/0']);
  assert.ok(rows.every(r=>!r.standard));
});

test('近分同档比较档首，连续小步不可串档，完全同分保留并列',()=>{
  const rows=toPool([100,100,98.4,96.8,0].map(x=>Array(6).fill(x)));
  const p=standardPanel(rows,keys);
  assert.deepEqual(p.ranked.map(r=>r.rank),[1,1,3,4,5]);
  assert.deepEqual(p.ranked.map(r=>r.tier),[1,1,1,2,3]);
  assert.ok(p.ranked[0].score-p.ranked[2].score<.05);
  assert.ok(p.ranked[0].score-p.ranked[3].score>.05);
  assert.deepEqual(standardPanel(rows.reverse(),keys).ranked.map(r=>r.id),p.ranked.map(r=>r.id));
});

test('v2 回算与实时榜逐项一致，历史源的附带分不补缺，趋势和下载明确版本',()=>{
  const data=fixture(),v=currentV2(data),book=newBook('2026-12');
  const snap=takeSnapshot(book,data);book.snapshots.push(snap);
  const packed={catalog:{months:[summarize(book)]},books:[book],missing:[]};
  const t=buildTrend(packed,{a:v.ranked[0].id,b:v.ranked[1].id,mode:'score',metric:'v2'});
  assert.equal(t.focus.v2.size,3);
  assert.equal(t.lines[0].end.value,v.ranked[0].score);
  assert.deepEqual(compareRows(t,t.focus).filter(e=>e.key==='v2').map(e=>e.mode),['rank','score']);
  assert.match(trendCSV(t),/v2 标准分回算/);
  assert.equal(format('score','v2',-.0034),'-0.003');
  assert.equal(variation('score','v2',{date:'a',value:1},{date:'b',value:1.0333}).text,'+0.033 分');
  for(const r of v.ranked){
    const p=t.focus.v2.byId.get(r.id);
    assert.deepEqual([r.rank,r.score,r.tier,r.best,r.worst],[p.rank,p.score,p.tier,p.best,p.worst]);
  }
  const weak=v.watch[0];
  t.focus.rows.get(weak.id).values.set('valsIndex',{value:42,extra:1});
  assert.ok(!replayV2(t.focus).byId.has(weak.id));
});

test('默认同档，旧深链固定 v1，版本偏好和显式链接互不覆盖，投票独立且转义配置名',()=>{
  const d=fixture();
  assert.equal(indexState([]).edition,'fair');
  assert.equal(indexState(['method']).edition,'v1');
  assert.equal(indexState(['v2','compare','alpha%2F2']).left,'alpha/2');
  assert.match(html(d,['v2']),/metric=v2/);
  assert.match(html(d,['v2','method']),/总体标准差/);
  assert.match(html(d,['v1','method']),/持平得半票/);
  const reference=currentV2(d).ranked.map(r=>r.score);
  const arena={date:d.date,items:[{name:'<img> (High)',score:1200.85,votes:90,rank:2,lower:1150,upper:1219}]};
  const vote={...d,boards:{...d.boards,arenaChinese:arena}};
  const out=html(vote,['v2','preference','arenaChinese']);
  assert.match(out,/&lt;img&gt; \(High\)/);
  assert.match(out,/90 票/);assert.doesNotMatch(out,/data-index-export/);
  assert.deepEqual(currentV2(vote).ranked.map(r=>r.score),reference);
  assert.equal(indexState(['v2','preference','__proto__']).arena,'arenaText');
  prefs.set('ai-edition','v1');
  try{
    assert.equal(indexState([]).edition,'v1');
    assert.equal(indexState(['v2']).edition,'v2');
    assert.equal(indexState([]).edition,'v1');
  }finally{prefs.set('ai-edition','');}
});
test('通识入口识别章节和旧锚点，不接受任意选择器',()=>{
  for(const name of ['daily','map','paths','res','quiz']){
    assert.equal(learnAnchor('#learn/'+name),'learn-'+name);
    assert.equal(learnAnchor('#learn-'+name),'learn-'+name);
  }
  assert.equal(learnAnchor('#learn?from=share'),'learn');
  assert.equal(learnAnchor('#learn/constructor'),'learn');
  assert.equal(learnAnchor('#learners'),'');
});

test('等权和双半权同一批原分比较，缺测按有效权重计，下载可与快照摘要核对',async()=>{
  const data=fixture();data.epoch.revision='release-A';
  const view=currentV2(data);
  const normal=exportV2(data);
  const copy=structuredClone(normal);
  const alt=sensitivity(view.ranked,view.active);
  assert.equal(alt.changed,view.ranked.filter(r=>r.rank!==alt.byId.get(r.id).rank).length);
  for(const r of view.ranked){
    const w=Object.entries(r.standard).map(([k,z])=>({z,w:['simpleBench','intelligence'].includes(k)?0.5:1}));
    const expected=w.reduce((v,x)=>v+x.z*x.w,0)/w.reduce((v,x)=>v+x.w,0);
    assert.ok(Math.abs(alt.byId.get(r.id).score-expected)<1e-10);
  }
  const out=await snapshotExport(data);
  const hash=obj=>createHash('sha256').update(JSON.stringify(obj)).digest('hex');
  assert.equal(out.snapshot.sha256,hash(data));
  assert.equal(out.sources[1].sha256,hash(data.epoch));
  assert.equal(out.sources[1].edition.version,'release-A');
  assert.equal(out.sources[0].edition.version,null);
  assert.deepEqual(await snapshotExport(data,null),copy);
  assert.deepEqual(exportV2(data),copy);
  assert.match(html(data,['v2','list']),/权重对照/);
  assert.match(html(data,['v2','method']),/release-A/);
});
test('当半权改变前三顺序时能检出，主榜不随试算变化',()=>{
  const pool=toPool([[9,9,1,9,1,9],[6,6,9,6,9,6],[0,0,0,0,0,0],[4,4,5,4,5,4]]);
  const p=standardPanel(pool,keys),before=p.ranked.map(r=>r.rank);
  const trial=sensitivity(p.ranked,p.active);
  assert.ok(trial.topChanged);
  assert.notEqual(trial.byId.get(p.ranked[0].id).rank,1);
  assert.deepEqual(p.ranked.map(r=>r.rank),before);
});
