import test from 'node:test';
import assert from 'node:assert/strict';
import {makeBoards, atlasState, atlasSelect, tierFor, renderAtlas, selectRows} from '../site/atlas.js';
import {settings,preset} from '../site/appearance.js';
const data={
  schemaVersion:5,
  benchlm:{source:'BenchLM',title:'综合',metric:'score',items:[
    {rank:1,model:'pine',name:'Pine',purpose:'文本生成 / 图像理解',score:89,country:'中国',open:true,priceIn:0,priceOut:1,free:false},
    {rank:4,name:'Grow',score:85,open:false,free:true},
    {rank:21,name:'Unknown',score:0,arch:'<script>'}
  ]},
  boards:{benchlm_coding:{title:'BenchLM · 编程',metric:'score',items:[{rank:2,model:'pine',name:'Pine',score:90}]}}
};
const state=()=>({atlas:atlasState(),query:''});
test('按原榜划分，筛选不会改变梯队、价格或开放性',()=>{
  assert.deepEqual([null,0,1,3,4,10,11,20,21].map(tierFor),['','','T0','T0','T1','T1','T2','T2','T3']);
  const [b]=makeBoards(data);
  assert.deepEqual(selectRows(b,{access:'开放权重',cost:'免费 API'},''),[]);
  assert.equal(selectRows(b,{cost:'免费 API'},'闭源')[0].rank,4);
  assert.equal(selectRows(b,{tier:'T0'},'编程 中国')[0].profile[0].score,90);
  assert.equal(selectRows(b,{order:'priceIn'},'')[0].name,'Pine');
  assert.equal(selectRows(b,{task:'图像理解'},'')[0].name,'Pine');
  assert.deepEqual(selectRows(b,{task:'理解'},''),[]);
  assert.equal(data.benchlm.items[0].tier,undefined);
});
test('原始成绩、榜单说明、模型卡片与未核实字段分开，内容安全转义',()=>{
  const s=state();
  let html=renderAtlas(data,s,()=>'-');
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(!html.includes('<script>'));
  assert.ok(html.includes('开放性未知') && html.includes('价格未知'));
  atlasSelect(s,'board','local');
  html=renderAtlas(data,s,()=>'-');
  assert.ok(html.includes('Qwen-Image') && html.includes('CC BY-NC 4.0'));
  assert.doesNotMatch(html,/data-tier="T0"/);
  s.query='根本不存在';
  assert.match(renderAtlas(data,s,()=>'<empty>'),/<empty>/);
});
test('旧版混合任务快照不作为文本总榜展示',()=>{
  const boards=makeBoards({schemaVersion:4,text:{items:[{name:'混排记录',rank:1,elo:1000}]}});
  assert.ok(!boards.some(b=>b.key==='text'));
});
test('外观可组合，也能从损坏的本地设置恢复',()=>{
  assert.equal(settings({...preset('ink'),cover:'ocean'}).cover,'ocean');
  assert.equal(settings({name:'classic',size:150}).size,100);
  assert.equal(settings({name:'orbit',cover:'photo'},false).cover,'orbit');
  assert.equal(settings({name:'orbit',cover:'photo'},true).cover,'photo');
  assert.equal(settings({size:1000,round:100}).size,120);
  assert.equal(settings({accent:'url(https://example.org/)'}).accent,preset().accent);
  assert.deepEqual(settings(null),preset());
});
