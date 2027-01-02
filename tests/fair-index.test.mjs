import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {setting,identity,levelBoard,available,combined,reading,service,expanded,
  panel,samples,direct,directTasks,matchPair,rankItems,checkPanels} from '../site/fair-core.js?v=55';
import {indexState,renderIndex} from '../site/index-board.js?v=55';
import {fairExport} from '../site/fair-board.js?v=55';
import {grade,questions,paper} from '../site/fair-paper.js?v=55';
import {fairAudit} from '../site/fair-audit.js?v=55';
import {currentIndex} from '../site/consensus.js?v=55';
import {currentV2} from '../site/consensus-v2.js?v=55';
import {currentV3} from '../site/consensus-v3.js?v=55';

const date='2026-12-19',revision='a'.repeat(40);
const item=(uid,base,plus)=>({uid,name:'Test '+uid,company:'Tests',effort:'Max',sources:2,
  marks:Object.fromEntries(expanded.map(([k],i)=>[k,i<4?base:plus])),score:100});
const data=()=>({date,boards:{fairMax:{date,revision,version:'test',source:'Example',url:'https://example.org/',
  items:[item('a',80,50),item('b',70,90),item('c',70,50),item('d',null,100)]}}});
const html=(d,path=[],query='')=>renderIndex(d,{index:indexState(['fair',...path]),query},()=>'-');
test('同档组的分母固定。保留真零、同名不同版、并列与去项重排，拒绝缺项冒充零分',()=>{
  const d=data();
  const a=levelBoard(d,'Max');
  assert.deepEqual(a.ranked.map(r=>[r.uid,r.rank,r.score]),[['a',1,80],['b',2,70],['c',2,70]]);
  assert.ok(a.ranked.every(r=>r.without.length===panel.length));
  assert.equal(a.all[3].score,null);
  const wide=levelBoard(d,'Max',expanded);
  assert.equal(wide.ranked[0].uid,'b');
  assert.deepEqual(wide.ranked[0].without,Array(8).fill(1));
  assert.match(html(d),/先后顺序反转/);
  const list=d.boards.fairMax.items;
  list.push(item('e',0,0),item('a',100,100),{...item('x',100,100),effort:'High'});
  assert.deepEqual(levelBoard(d,'Max').ranked.map(r=>r.uid),['b','c','e']);
  assert.equal(rankItems([{name:'x',score:-1},{name:'y',score:101}]).length,0);
});
test('旧表、样例、错误日期和单模型均不发排名或导出',()=>{
  for(const item of [{stale:true},{date:'2026-10-01'},{date:'2027-01-01'},{date:'2026-02-31'},{sample:true}]){
    const d=data();Object.assign(d.boards.fairMax,item);
    assert.ok(available(d,'fairMax'));
    assert.equal(levelBoard(d,'Max').ranked.length,0);
    assert.doesNotMatch(html(d),/data-fa-export="rank"/);
    assert.equal(fairExport(d,indexState(['fair'])),null);
  }
  const one=data();one.boards.fairMax.items.length=1;
  assert.ok(levelBoard(one,'Max').why);
  assert.equal(levelBoard({...data(),stale:true},'Max').all.length,0);
});
test('严格配置推断，型号后缀、无标记、重复行、不同工具、跨档位都不能冒充直接对照',()=>{
  assert.equal(setting('Product Max'),'');assert.equal(setting('Product (xhigh)'),'XHigh');
  assert.equal(setting('X (max, Fallback)'),'');assert.equal(setting('X (reasoning)'),'');
  const a={company:'Anthropic',name:'Claude Opus 5.6'},b={company:'OpenAI',name:'GPT-6.3 Astra'};
  assert.notEqual(identity(a),identity({...a,name:'Claude Opus 5.5'}));
  assert.notEqual(identity(b),identity({...b,name:b.name+' Pro'}));
  const rec=(m,effort,votes=100)=>({...m,score:88,name:m.name+' ('+effort+')',votes});
  const items=[rec(a,'Max'),rec(b,'Medium'),rec(b,'Max',49)];
  const directEntry=rows=>({items:samples({items:rows},'effText')});
  assert.equal(matchPair(directEntry(items),a,b,'Max').pairs.length,0);
  items.push(rec(b,'Max'));
  assert.equal(matchPair(directEntry(items),a,b,'Max').pairs.length,1);
  items.push(rec(b,'Max'));
  assert.equal(matchPair(directEntry(items),a,b,'Max').pairs.length,0);
  const tool=(m,agent)=>({...rec(m,'Max'),model:m.name,agent});
  const runs=items=>({items:samples({items},'terminalBench')});
  assert.equal(matchPair(runs([tool(a,'X'),tool(b,'Y')]),a,b,'Max').pairs.length,0);
  assert.equal(matchPair(runs([tool(a,'X'),tool(b,'X')]),a,b,'Max').pairs.length,1);
  assert.equal(runs([{...tool(a,'X'),note:'多模型路由'}]).items.length,0);
  const d={date,boards:{arenaText:{date,items},effText:{date,items,stale:true}}};
  assert.equal(direct(d,directTasks[0]).partial,true);
});
test('ReLE 六项和客服双项分别比，版本不一致、缺值、重复值、同名不同厂商不可拼接',()=>{
  const d=data();
  for(const [key] of [...reading,...service]){
    d.boards[key]={date,revision,items:['A','B','C'].map(name=>({name,company:'Lab',score:70}))};
  }
  assert.equal(combined(d,reading).ranked.length,3);
  d.boards.zhRead.items[0].score=null;
  assert.equal(combined(d,reading).ranked.length,2);
  d.boards.zhRead.items.push({...d.boards.zhRead.items[1]});
  assert.equal(combined(d,reading).ranked.length,0);
  assert.equal(combined(d,service).ranked.length,3);
  d.boards.tauRetail.items[0].company='Other';
  assert.equal(combined(d,service).ranked.length,2);
  d.boards.tauAir.revision='b'.repeat(40);
  assert.match(combined(d,service).why,/不一致/);
});
test('同档链接可回放，导出包含完整源与分项，无效参数和来源文本无法插入标记',()=>{
  const d=data(),cfg=indexState(['fair','levels','max','wide','a','b']);
  assert.equal(cfg.mode,'wide');assert.equal(cfg.level,'Max');
  assert.equal(fairExport(d,cfg).parts.length,8);
  assert.equal(fairExport(d,cfg).release,'https://example.org/');
  const fallback=indexState(['fair','__proto__','unknown','oops','%','<img>']);
  assert.equal(fallback.tab,'levels');assert.equal(fallback.level,'Max');assert.equal(fallback.left,'');
  d.boards.fairMax.items[0].name='<img onerror=alert(1)>';
  d.boards.fairMax.url='javascript:alert(1)';
  const page=html(d,['levels','max','wide','a','b'],'Test b');
  assert.doesNotMatch(page,/<img onerror|javascript:alert/);
  assert.match(page,/&lt;img/);assert.match(page,/\/raw\/max\/wide\/a\/b/);
  assert.match(html(d,['agents']),/工具/);
  assert.match(html(d,['chinese']),/自测/);
  assert.match(html(d,['raw']),/对齐/);
  assert.match(html(d,['history']),/历史回测/);
});
test('同题自测逐字核对，题型等权，拒绝长度错误、混合类型和夹带说明',()=>{
  assert.equal(questions.length,24);
  const a=questions.map(q=>q[1]);
  const valid=grade(JSON.stringify(a));
  assert.equal(valid.n,24);assert.equal(valid.score,100);assert.deepEqual(valid.groups,[6,6,6,6]);
  assert.ok(!paper.includes(questions[5][2]));assert.ok(!paper.includes(JSON.stringify(a)));
  assert.equal(grade(''),null);
  assert.ok(grade(JSON.stringify(a.slice(1))).error);
  assert.ok(grade('说明'+JSON.stringify(a)).error);
  assert.ok(grade('x'.repeat(6001)).error);
  a[0]=9;assert.ok(grade(JSON.stringify(a)).error);
  a[0]='b';a[18]='';
  assert.deepEqual(grade(JSON.stringify(a)).groups,[5,6,6,5]);
});
test('本期对照只在共同版本和同等样本上复算，不把换档和半榜当实证',()=>{
  const d=data();
  const rows=['a','b','c','d','e'].map((k,i)=>item(k,i,10-2*i));
  d.boards.fairMax.items=rows;
  const items=rows.map((r,i)=>({name:r.name+' (Max)',company:r.company,score:1400+i,votes:80,lower:1399+i,upper:1401+i}));
  d.boards.effText={date,items};
  const [r]=checkPanels(d);
  assert.equal(r.pairs,10);assert.equal(r.core,10);assert.equal(r.wide,0);
  items[0].name='Test a (High)';
  assert.equal(checkPanels(d).length,0);
  items[0].name='Test a (Max)';
  d.boards.arenaText={date,items};d.boards.effText.stale=true;
  assert.equal(checkPanels(d).length,0);
});
test('历史审计的模型对完整分组，不能把档位未知计为逆序',()=>{
  const {site,tracks,months}=fairAudit;
  assert.equal(site.snapshots,44);assert.equal(site.points.length,20);
  assert.equal(months.length,12);
  assert.ok(months.every(r=>r.zh.n>0&&r.agent.n>0&&r.same<=6&&r.peer.day<=r.date));
  assert.equal(tracks.length,6);
  for(const r of [site.total,...site.tasks]){
    assert.equal(r.pairs,r.matched+r.mismatch+r.unknown);
    assert.ok(r.flips<=r.checks);
  }
  assert.ok(tracks.every(r=>r.same<=r.both&&r.reversals<=r.multi&&r.used<=r.periods));
});
test('添加同档和专项数据不改变 v1、v2、v3 各场景原有排名',()=>{
  const plain=JSON.parse(readFileSync(new URL('../site/data/airank.json',import.meta.url)));
  const edited=structuredClone(plain);
  for(const k of Object.keys(plain.boards))if(/^(?:fair|eff[A-Z]|run[A-Z]|task[A-Z]|zh[A-Z]|tau[A-Z])/.test(k))delete plain.boards[k];
  if(!edited.boards.fairMax)Object.assign(edited.boards,data().boards);
  const ranks=b=>b.ranked.map(r=>[r.id,r.score,r.rank]);
  for(const fn of [currentIndex,currentV2,...['general','daily','dev','equal'].map(p=>d=>currentV3(d,p))]){
    assert.deepEqual(ranks(fn(edited)),ranks(fn(plain)));
  }
});
