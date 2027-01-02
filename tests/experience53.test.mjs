import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {indexState,renderIndex} from '../site/index-board.js?v=55';
import {prefs} from '../site/ui.js?v=55';
import {audit} from '../site/ai-audit.js?v=55';
import {currentV3} from '../site/consensus-v3.js?v=55';
const data=JSON.parse(readFileSync(new URL('../site/data/airank.json',import.meta.url)));
const view=(parts,d=data,query='')=>renderIndex(d,{index:indexState(parts),query},()=>'<p>空榜</p>');

test('版本偏好可记住经典期次，显式链接、切换和旧入口彼此独立',()=>{
  assert.equal(indexState().edition,'fair');
  for(const edition of ['v1','v2','v2/classic','v2/original','value','v3','fair']){
    prefs.set('ai-edition',edition);
    const actual=indexState();
    assert.equal([actual.edition,actual.variant].filter(Boolean).join('/'),edition);
    assert.equal(indexState(['v2','previous']).view,'previous');
    assert.equal(indexState(['compare','a','b']).edition,'v1');
    assert.equal(indexState(['v3','__proto__']).profile,'general');
    assert.equal(indexState(['v3','daily']).profile,'daily');
  }
  prefs.set('ai-edition','');
});
test('12 月 28 日可以脱离实时数据进入原版模板，内部比较、分享、同源链接与原始证据固定',()=>{
  const parts=['v2','classic'], archived={stale:true,boards:{}};
  const html=view(parts,archived);
  assert.match(html,/34 个入榜模型 · 6 个计分来源 · 前三同档/);
  assert.match(html,/GPT-6\.3 Astra[\s\S]*\+1\.449[\s\S]*Claude Opus 5\.6[\s\S]*\+1\.412[\s\S]*Claude Fable 5\.2[\s\S]*\+1\.401/);
  assert.match(html,/#airank\/v2\/classic\/method/);
  assert.match(html,/77d3266[a-f0-9]+\/site\/data\/airank.json/);
  assert.doesNotMatch(html,/href="#benchmarks\/|href="#airank\/v2\/compare\//);
  for(const item of ['compare','common']){
    assert.match(view([...parts,item],archived),/data-copy-pair="#airank\/v2\/classic\//);
  }
  assert.match(view(['v2','original','compare']),/原规则看本期/);
  assert.doesNotMatch(view(['v2','original','method']),/BenchGecko 综合分/);
});
test('缺测时明确说明，性价比页不继承自选场景，搜索不改变名次',()=>{
  const equal=currentV3(data,'equal');
  const example=equal.ranked.find(r=>r.count===7);
  if(example)assert.match(view(['v3','equal'],data,example.name),/87\.5%/);
  assert.match(view(['v3'],{...data,stale:true}),/数据不足，暂停排位/);
  assert.match(view(['value'],{...data,stale:true}),/暂停排名/);
  assert.match(view(['value']),/data-value-form/);
  const row=currentV3(data).ranked[1];
  if(row){
    const html=view(['v3'],data,row.name);
    assert.ok(html.includes('class="rx-place">'+row.rank+'</span>'));
    assert.match(html,/搜索保留原名次/);
    if(!row.id.startsWith('name:'))assert.match(html,/#trends\/a=.*mode=price/);
  }
  assert.doesNotMatch(view(['v3'],data,'<img onerror=1>'),/<img onerror=1>/);
});
test('固定回测记录可复核，v2 对照、整组剔除与单表剔除分开计算，按组等权',()=>{
  assert.equal(audit.snapshots,43);
  assert.equal(audit.points.length,20);
  assert.equal(audit.records.reduce((n,r)=>n+r.pairs,0),2015);
  for(const key of ['general','dev','daily','equal','v2','single']){
    const mean=audit.records.reduce((sum,g)=>sum+g.wins[key]/g.pairs,0)/audit.records.length;
    assert.equal(Math.round(mean*10000)/100,audit.scores[key]);
  }
  for(const d of audit.points){
    assert.match(d.sha,/^[a-f0-9]{40}$/);
    for(const k of Object.keys(d.top))assert.ok(d.coverage[k][0]>=d.top[k].length);
  }
  assert.match(view(['v3','dev']),/逐日复算 · 编程开发/);
});
