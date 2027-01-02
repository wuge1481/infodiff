import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {currentV3,evidence,exportV3,measures,profiles,scoreVersion,weightsFor} from '../site/consensus-v3.js';
import {buildValue} from '../site/ai-value.js';
import {currentV2} from '../site/consensus-v2.js';

const date='2027-01-02';
const id=i=>'lab/model-'+i;
const board=(d,k)=>k==='intelligence'?d[k]:d.boards[k];
const source=(v,key)=>v.sources.find(s=>s.key===key);
const candidate=(v,route)=>[...v.ranked,...v.watch].find(r=>r.id===route);
const measure=(row,key)=>row.tests.find(t=>t.key===key);
function sample(){
  const d={date,updatedAt:date+'T02:00:00Z',boards:{}};
  for(const {key,metric,family} of measures){
    const items=Array.from({length:6},(_,i)=>{
      const name='Model '+i,company='Lab',row={name,company,rank:i+1,[metric]:80-10*i};
      if(family==='AA'||family==='DesignArena')return {...row,model:id(i),openRouterId:id(i),priceIn:1,priceOut:3};
      if(family==='LMArena')return {...row,name:name+' (Max)',votes:50};
      if(key==='terminalBench')return {...row,name:name+' × Agent (low)',model:name,agent:'Agent'};
      if(key==='summaryConsistency')return {...row,name:id(i),model:id(i),answerRate:90};
      if(key==='arcPrize')return {name,score:row.score,rank:row.rank};
      return row;
    });
    (key==='intelligence'?d:d.boards)[key]={date,updatedAt:d.updatedAt,metric,items};
  }
  return d;
}

test('同表内仅合并同一产品版本的配置，保留原名和工具，重复配置整组排除',()=>{
  const d=sample();
  const simple=d.boards.simpleBench.items;
  simple[0].name='Model 0 (med)';
  for(const [name,score] of [['Model 0 (HIGH)',40],['Model 0 (max)',20],['Model 0 (MAX)',90],
    ['Model 0 Max',55],['Model 0 (preview)',50],['Model 0 (0902)',45]]){
    simple.push({name,company:'Lab',score});
  }
  const terms=d.boards.terminalBench.items;
  terms.push({...terms[0],agent:'Other',name:'Model 0 × Other (high)',score:20});
  const v=currentV3(d),r=candidate(v,id(0));
  const a=measure(r,'simpleBench'),b=measure(r,'terminalBench');
  assert.deepEqual(a.obs.map(o=>o.name),['Model 0 (med)','Model 0 (HIGH)']);
  assert.equal(a.raw,60);
  assert.equal(b.raw,50);
  assert.deepEqual(b.obs.map(o=>o.agent),['Agent','Other']);
  assert.equal(source(v,'simpleBench').sample,9);
  for(const suffix of ['Max','(preview)','(0902)'])assert.ok(v.watch.some(w=>w.name==='Model 0 '+suffix));
});

test('跨机构别名只接受唯一的 x-ai/Grok 路由，不把不同版本、歧义或误写的路由强行配对',()=>{
  const d=sample(),rows=d.intelligence.items;
  const grok={name:'SpaceXSI: Grok 4.7',company:'SpaceXSI',openRouterId:'x-ai/grok-4.7',intelligence:45};
  rows.push(grok,{...grok,name:'SpaceXSI: Grok 4.6',openRouterId:'else/grok-4.6'});
  for(const name of ['Grok 4.7 (xHigh)','Grok 4.6 (Max)'])d.boards.arenaText.items.push({name,company:'xAI',votes:90,score:55});
  const v=currentV3(d);
  assert.equal(measure(candidate(v,grok.openRouterId),'arenaText').raw,55);
  assert.equal(measure(candidate(v,'else/grok-4.6'),'arenaText'),undefined);
  const clash=structuredClone(d);
  clash.intelligence.items.push({...grok,openRouterId:'x-ai/grok-4.7-alt'});
  assert.equal(measure(candidate(currentV3(clash),grok.openRouterId),'arenaText'),undefined);
  const bad=sample();
  bad.intelligence.items[0].openRouterId=id(1);
  bad.boards.simpleBench.items[0].openRouterId='bad route';
  bad.boards.arenaText.items[0].openRouterId=id(0)+':free';
  const a=currentV3(bad);
  for(const k of ['intelligence','simpleBench','arenaText'])assert.equal(measure(candidate(a,id(0)),k),undefined);
  assert.equal(measure(candidate(a,id(1)),'intelligence').raw,70);
});

test('显式路由不能绕过配置过滤。报价冲突仅在性价比页排除，v3 不携带报价',()=>{
  const d=sample();
  const terms=d.boards.terminalBench.items;
  Object.assign(terms[0],{openRouterId:id(0),note:'多模型路由 · 50 次试验'});
  d.boards.arena_agents_spreadsheet.items[0].agent='Unknown';
  d.boards.aa_coding_agent_index.items[0].priceOut=9;
  const v=currentV3(d),first=candidate(v,id(0));
  assert.equal(measure(first,'terminalBench'),undefined);
  assert.equal(measure(first,'arena_agents_spreadsheet'),undefined);
  assert.ok(!Object.hasOwn(first,'quote'));
  const money=buildValue(v,d);
  assert.equal(money.excluded.find(r=>r.id===id(0)).reason,'conflict');
  assert.equal(money.ranked.length,5);
});

test('未匹配的 ARC 与 Vectara 只作百分位参照，非计分表缺失不改变两表分母',()=>{
  const d=sample(),name='Unlisted',route='lab/unlisted';
  d.boards.arcPrize.items.push({name,score:99});
  d.boards.summaryConsistency.items.push({name:route,model:route,answerRate:98,score:99},
    {name:'invalid',model:'invalid',answerRate:101,score:80},{name:'omitted',model:'omitted',answerRate:89,score:0});
  d.boards.benchGecko={date,metric:'score',items:[{name,openRouterId:route,company:'Lab'}]};
  const matched=currentV3(d);
  assert.equal(candidate(matched,route).tests.length,2);
  const lost=structuredClone(d);
  lost.boards.benchGecko.stale=true;
  const v=currentV3(lost);
  assert.equal(candidate(v,route),undefined);
  assert.deepEqual(v.ranked,matched.ranked);
  assert.equal(v.watch.length,0);
  for(const key of ['arcPrize','summaryConsistency']){
    const s=source(v,key);
    assert.equal(s.referenceOnly,1);
    assert.equal(s.sample,7);
    assert.deepEqual(s.raw,[30,40,50,60,70,80,99]);
    assert.equal(measure(candidate(v,id(0)),key).score,550/7);
  }
});

test('主题权重需要主题实测，维度内同机构先平均，缺失不补零',()=>{
  const d=sample();
  const r=evidence(d).candidates[0];
  const noTopic=(axis,p)=>scoreVersion({...r,tests:r.tests.filter(t=>t.axis!==axis)},weightsFor(p));
  assert.equal(noTopic('zh','daily').reason,'缺中文体验');
  assert.equal(noTopic('zh','general').reason,'');
  assert.equal(noTopic('code','dev').reason,'缺编程开发');
  assert.equal(noTopic('code','general').reason,'');
  const weights=weightsFor('general');
  const tests=[{axis:'info',family:'A',score:20},{axis:'info',family:'A',score:40},{axis:'info',family:'B',score:90},
    {axis:'logic',family:'C',score:0}];
  const scored=scoreVersion({tests},weights);
  assert.equal(scored.values.info,60);
  assert.equal(scored.score,20);
  assert.equal(scored.coverage,.3);
  assert.equal(scoreVersion({tests},weights,new Set(['A'])).values.info,90);
  const missing=sample();
  for(const def of measures.filter(s=>s.axis==='code'||s.axis==='zh'))board(missing,def.key).items.shift();
  assert.ok(currentV3(missing,'daily').watch.some(r=>r.id===id(0)));
  assert.ok(currentV3(missing,'dev').watch.some(r=>r.id===id(0)));
});

test('失效、票数、最少版本、同分和整体沿用均有保护',()=>{
  const d=sample();
  d.boards.simpleBench.date='2026-10-01';
  d.boards.mathArena.metric='changed';
  d.boards.arenaText.items[0].votes=49;
  d.boards.arenaText.items[1].votes=50.1;
  for(const row of d.boards.valsScience.items)row.score=50;
  d.boards.arenaDocument.sample=true;
  const v=currentV3(d);
  assert.equal(source(v,'simpleBench').reason,'超过 45 天');
  assert.equal(source(v,'mathArena').reason,'指标变化');
  assert.equal(source(v,'arenaText').reason,'可比版本少于 5 个');
  assert.equal(source(v,'valsScience').reason,'分数无区分度');
  assert.equal(source(v,'arenaDocument').reason,'非当期数据');
  assert.equal(currentV3({...d,stale:true}).ranked.length,0);
  const tied=sample();
  for(const {key,metric} of measures){
    const items=board(tied,key).items;
    items[1][metric]=items[0][metric];
  }
  assert.deepEqual(currentV3(tied).ranked.slice(0,3).map(r=>r.rank),[1,1,3]);
});

const mean=values=>values.reduce((n,x)=>n+x,0)/values.length;
test('四种画像均可只凭下载 JSON 从同源原分重算百分位和总分，保留 v2 输入及成绩',()=>{
  const data=JSON.parse(readFileSync(new URL('../site/data/airank.json',import.meta.url),'utf8'));
  const before=structuredClone(data);
  const old=currentV2(data).ranked.map(r=>[r.id,r.rank,r.score]);
  for(const d of [sample(),data])for(const p of Object.keys(profiles)){
    const file=JSON.parse(JSON.stringify(exportV3(currentV3(d,p))));
    for(const s of file.sources){
      assert.equal(s.raw.length,s.sample);
      assert.deepEqual(s.raw,[...s.raw].sort((a,b)=>a-b));
    }
    for(const r of file.items){
      const scores={};
      for(const {key,axis,family,obs,raw,score} of r.tests){
        const numbers=obs.map(o=>o.value).sort((a,b)=>a-b);
        const median=mean([numbers[Math.floor((numbers.length-1)/2)],numbers[Math.floor(numbers.length/2)]]);
        assert.equal(raw,median);
        const ref=source(file,key).raw;
        const mid=ref.reduce((sum,x)=>sum+(x<median?1:x===median?.5:0),0)*100/ref.length;
        assert.equal(mid,score);
        const groups=scores[axis]??={};
        (groups[family]??=[]).push(mid);
      }
      if(file.rules.requiredAxis)assert.ok(file.rules.requiredAxis in scores);
      let total=0,weight=0;
      for(const [axis] of file.dimensions)if(scores[axis]){
        const value=mean(Object.values(scores[axis]).map(mean));
        total+=file.weights[axis]*value;
        weight+=file.weights[axis];
      }
      assert.equal(r.coverage,weight/100);
      assert.ok(Math.abs(total/weight-r.score)<1e-10);
    }
  }
  assert.deepEqual(data,before);
  assert.deepEqual(currentV2(data).ranked.map(r=>[r.id,r.rank,r.score]),old);
});
