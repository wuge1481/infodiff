import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildValue,valueExport,renderValue,initValue,valuePresets} from '../site/ai-value.js';
import {currentV3} from '../site/consensus-v3.js';

const asOf='2027-01-08';
const rate=(id,priceIn=1,priceOut=4,props={})=>({openRouterId:id,priceIn,priceOut,...props});
const raw=(items,updatedAt=asOf,props={})=>({updatedAt,items,...props});
const model=(id,score=80,props={})=>({id,name:id,company:'机构',score,coverage:.8,count:6,rank:1,...props});
const sample=(ranked,prices,values)=>buildValue({asOf,ranked},{intelligence:raw(prices)},values);

test('v3 同批能力分按每月用量计价，保留原分、原名次和覆盖率，改变输出占比可以翻转排名',()=>{
  const ranked=[model('a/x',80),model('b/y',70,{rank:2})];
  const prices=[rate('a/x',.5,10),rate('b/y',1,2)];
  const before=structuredClone({ranked,prices});
  const board=sample(ranked,prices);
  const top=board.ranked[0];
  assert.equal(top.id,'b/y');
  assert.equal(top.v3Rank,2);
  assert.equal(top.score,70);
  assert.equal(top.coverage,.8);
  assert.equal(top.inputCost,1);
  assert.equal(top.outputCost,.5);
  assert.equal(top.cost,1.5);
  assert.ok(Math.abs(top.value-70/1.5)<1e-9);
  assert.equal(sample(ranked,prices,valuePresets[2]).ranked[0].id,'a/x');
  assert.equal(sample(ranked,prices,{input:0,output:1000}).ranked[0].id,'b/y');
  assert.deepEqual({ranked,prices},before);
});

test('同值并列，前沿允许同价同分，排除更贵的同分项和同价低分项',()=>{
  const fixtures=[['a',80,2],['b',40,1],['c',80,2],['d',80,4],['e',50,2],['f',0,.1]];
  const board=sample(fixtures.map(([k,n])=>model('v/'+k,n)),fixtures.map(([k,,p])=>rate('v/'+k,p)),{output:0});
  assert.deepEqual(board.ranked.map(r=>[r.id,r.rank]),[['v/a',1],['v/c',1],['v/b',1],['v/e',4],['v/d',5],['v/f',6]]);
  assert.deepEqual(board.frontier.map(r=>r.id),['v/f','v/b','v/a','v/c']);
  for(const r of board.ranked){
    const dominated=board.ranked.some(s=>s.cost<=r.cost&&s.score>=r.score&&(s.cost<r.cost||s.score>r.score));
    assert.equal(r.frontier,!dominated);
    if(dominated)assert.ok(board.frontier.some(s=>s.id===r.alternative));
  }
});

test('预算、最低分含边界，可排除阶梯起价，不把 0 美元预算当不限',()=>{
  const ranked=[model('a/x',80),model('b/y',60),model('c/z',90)];
  const prices=[rate('a/x',.1,.8,{tieredPrice:true}),rate('b/y',.1,.2),rate('c/z',1,2)];
  const board=sample(ranked,prices,{minimum:80,budget:.30});
  assert.equal(board.ranked.length,1);
  assert.equal(board.ranked[0].tiered,true);
  assert.equal(board.ranked[0].cost,.3);
  assert.deepEqual(board.excluded.map(x=>x.reason),['minimum','budget']);
  assert.equal(sample(ranked,prices,{includeTiered:false}).excluded[0].reason,'tiered');
  assert.equal(sample(ranked,prices,{budget:0}).ranked.length,0);
});

test('仅按精确路由取价，缺报价、零价、免费别名、矛盾和无效分逐个说明',()=>{
  const rows=[
    model('name:同名',99,{name:'同名'}),model('v/mismatch',99,{quote:rate('v/other')}),
    model('v/missing'),model('v/zero'),model('v/free:free'),model('v/null'),
    model('v/negative'),model('v/conflict'),model('v/tier'),model('v/bad',NaN),
    model('v/fake',75,{quote:rate('v/fake')}),model('v/main')
  ];
  const prices=[rate('v/other',1,2,{name:'同名'}),rate('v/zero',0,4),rate('v/free:free'),
    rate('v/null',2,null),rate('v/negative',-1,2),rate('v/conflict'),rate('v/tier'),
    rate('v/main',1,2,{freeUrl:'https://openrouter.ai/v/main:free'})];
  const b=buildValue({asOf,ranked:rows},{intelligence:raw(prices),boards:{
    second:raw([rate('v/conflict',1,6),rate('v/tier',1,4,{tieredPrice:true}),rate('v/main',1,2)])
  }});
  assert.deepEqual(b.ranked.map(r=>r.id),['v/main']);
  assert.deepEqual(b.excluded.map(r=>r.reason),['route','mismatch','missing','zero','zero','missing',
    'missing','conflict','conflict','score','missing']);
});

test('按采集日而非评测、上架日核价，按北京日跨 UTC 日期，沿用和过期旧价不影响有效报价',()=>{
  const ranked=['today','week','old','future','missing','bad','stale','sample','agent'].map(k=>model('v/'+k));
  const boards={
    a:raw([rate('v/today')],'2027-01-07T16:01:23.000Z',{date:'2019-01-02'}),
    b:raw([rate('v/week')],'2027-01-01'),
    c:raw([rate('v/old'),rate('v/today',3,9)],'2026-12-31'),
    d:raw([rate('v/future')],'2027-01-09'),
    e:{items:[rate('v/missing')],date:asOf},
    f:raw([rate('v/bad')],'2026-12-32T00:00:00Z'),
    g:raw([rate('v/stale'),rate('v/week',9,5)],asOf,{stale:true}),
    h:raw([rate('v/sample')],asOf,{sample:true}),
    i:raw([rate('v/agent',1,2,{agent:'非模型报价'})])
  };
  const b=buildValue({asOf,ranked},{boards});
  assert.deepEqual(b.ranked.map(x=>[x.id,x.quoteDate]),[['v/today',asOf],['v/week','2027-01-01']]);
  assert.deepEqual(b.excluded.map(x=>x.reason),['expired','date','date','date','stale','sample','missing']);
});

test('限制异常输入和无效快照，非法或溢出的价格不能产生无穷性价比',()=>{
  const ranked=[model('a/x')],prices=[rate('a/x')];
  for(const bad of [{input:-1},{output:1.25},{input:0,output:0},{input:NaN},{input:1e13},
    {minimum:105},{minimum:'0'},{budget:-1},{budget:Infinity}]){
    const b=sample(ranked,prices,bad);
    assert.equal(b.ranked.length,0);
    assert.ok(b.error);
  }
  for(const b of [buildValue({ranked},{date:asOf}),buildValue({asOf,ranked},{stale:true}),sample([],[])]){
    assert.equal(b.ranked.length,0);
    assert.ok(b.error);
  }
  assert.equal(sample(ranked,[rate('a/x',Number.MAX_VALUE,4)]).excluded[0].reason,'cost');
});

test('搜索和只看前沿不改排名，HTML 过滤属性、链接和脚本，导出不夹带页面或记录的其他内容',()=>{
  const injection='<img src=x onerror="oops()">',q=rate('v/second',2,8,{priceUrl:'javascript:bad()',secret:'raw-secret'});
  const ranked=[model('v/best',90),model('v/second',70,{name:injection,company:'<b>测试</b>',quote:q,secret:'hidden-secret'})];
  const data={intelligence:raw([q,rate('v/best')])},v3={asOf,ranked};
  const settings={input:250000,private:'hidden-settings'};
  const html=renderValue(v3,data,{query:'测试',index:{value:settings}});
  assert.match(html,/ix-rank">2</);
  assert.match(html,/&lt;img src=x/);
  assert.doesNotMatch(html,/<img|javascript:|<b>测试|v\/best<\/strong>/);
  assert.match(renderValue(v3,data,{query:injection,index:{valueFrontier:true}}),/关闭「只看前沿」/);
  const file=valueExport(buildValue(v3,data,settings));
  assert.equal(file.settings.input,250000);
  assert.equal(file.items.length,2);
  assert.doesNotMatch(JSON.stringify(file),/javascript:|secret|hidden-settings/);
  assert.doesNotMatch(renderValue(v3,data,{index:{value:{minimum:injection}}}),/<img/);
});

test('事件委托在自定用量时只更新结果，重置、切换前沿和预设后同步状态',()=>{
  const v3={asOf,ranked:[model('v/ok')]},data={intelligence:raw([rate('v/ok')])};
  const state={index:{}},listeners={},area={};
  const main={addEventListener:(type,f)=>listeners[type]=f,querySelector:key=>key==='[data-value-output]'?area:null};
  const render=()=>renderValue(v3,data,state);
  initValue({main,state,render});
  render();
  const field=n=>({value:String(n),valueAsNumber:n,validity:{}});
  const elements={input:field(400000),output:field(10000),minimum:field(20),budget:field(1),includeTiered:{checked:false}};
  const input=()=>listeners.input({target:{closest:()=>({elements,querySelectorAll:()=>[]})}});
  input();
  assert.equal(state.index.value.input,400000);
  assert.equal(state.index.value.includeTiered,false);
  assert.match(area.innerHTML,/自定用量/);
  assert.match(area.innerHTML,/\$0\.44/);
  elements.input=field(-1);
  input();
  assert.match(area.innerHTML,/至少一项大于/);
  const click=dataset=>listeners.click({target:{closest:()=>({dataset})}});
  click({valuePreset:'2'});
  assert.equal(state.index.value.input,valuePresets[2].input);
  assert.equal(state.index.value.minimum,20);
  click({valueFrontier:''});
  assert.ok(state.index.valueFrontier);
  click({valueReset:''});
  assert.equal(state.index.value.budget,null);
  assert.equal(state.index.valueFrontier,false);
});

test('公开快照端到端核对 v3 交集、计价、视图和导出，保留源对象',()=>{
  const data=JSON.parse(readFileSync(new URL('../site/data/airank.json',import.meta.url),'utf8'));
  const original=JSON.stringify(data);
  const v3=currentV3(data),b=buildValue(v3,data),file=valueExport(b);
  if(v3.ranked.length&&!data.stale){
    assert.equal(b.ranked.length+b.excluded.length,v3.ranked.length);
    for(const [i,r] of b.ranked.entries()){
      assert.equal(r.score,v3.ranked.find(x=>x.id===r.id).score);
      assert.ok(i===0||r.value<=b.ranked[i-1].value);
      assert.ok(r.priceIn>0&&r.priceOut>0&&r.cost>0&&Number.isFinite(r.value));
      assert.ok(Math.abs(r.cost-r.priceIn-r.priceOut/4)<1e-7);
      assert.equal(file.items[i].id,r.id);
    }
  }
  assert.match(renderValue(v3,data,{index:{}}),/每月文本用量/);
  assert.equal(JSON.stringify(data),original);
});
