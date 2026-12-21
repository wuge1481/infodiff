import test from 'node:test';
import assert from 'node:assert/strict';
import {atlasState,makeBoards,renderAtlas} from '../site/atlas.js';
import {renderDiscover,renderLandscape} from '../site/discover.js';

function snapshot() {
  const tiers=['Orchid','Oak','Tulip','Pine'].map((name,i)=>({
    tier:'T'+i,name:'分组 '+i,models:[{name,note:'解读 '+name,score:95-i}]
  }));
  return {
    schemaVersion:6,summary:'本期摘要',landscape:{tiers,summary:'本期摘要'},
    text:{metric:'elo',url:'https://example.org/web',items:[
      {name:'Orchid',rank:11,elo:1400,arch:'自回归(推断)'},{name:'Oak XL',rank:1,elo:1499}
    ]},
    intelligence:{metric:'intelligence',url:'https://example.org/index',items:[
      {name:'Orchid',rank:4,intelligence:58},{name:'Tulip',rank:1,intelligence:64}
    ]}
  };
}
const atlas=(data,query='')=>renderAtlas(data,{atlas:{...atlasState(),board:'text'},query},()=>'-');
const classic=(data,query='',group='all')=>renderDiscover(data,{view:'airank',query,group},()=>'-');

test('两种外观都展示 AI 评分、分组与原榜口径，分榜排名不受影响',()=>{
  const data=snapshot();
  for (const view of [atlas,classic]) {
    const html=view(data);
    assert.equal((html.match(/本期摘要/g)||[]).length,1);
    assert.match(html,/全球格局/);
    assert.match(html,/AI 评分 95/);
    assert.match(html,/网页 Elo 1400 · 智能指数 58/);
    assert.match(html,/分榜的梯队另按原榜名次/);
    assert.match(html,/架构推断 · 自回归/);
    assert.match(html,/href="https:\/\/example\.org\/web"/);
    assert.match(html,/href="https:\/\/example\.org\/index"/);
    assert.doesNotMatch(html,/文本综合榜/);
    assert.deepEqual([...html.matchAll(/class="rank-tier">(T\d)/g)].map(m=>m[1]),['T0','T1','T2','T3']);
    assert.doesNotMatch(view(data,'无匹配'),/rank-summary|本期摘要/);
  }
  const boards=makeBoards(data);
  assert.equal(boards.find(b=>b.key==='text').items[0].tier,'T2');
  assert.ok(!boards.some(b=>b.key==='landscape'));
  assert.match(classic(data,'','landscape'),/rank-summary panel" open/);
});

test('只按唯一精确名称补上原始值，搜索结果不夹带不匹配的解读',()=>{
  const data=snapshot();
  data.text.items.push({...data.text.items[0],elo:1456});
  data.landscape.tiers[0].models[0].score=0;
  const html=renderLandscape(data,'Orchid');
  assert.match(html,/解读 Orchid/);
  assert.match(html,/AI 评分 0/);
  assert.match(html,/智能指数 58/);
  assert.doesNotMatch(html,/解读 Oak|本期摘要|1400|1456/);
  assert.doesNotMatch(renderLandscape(data,'Oak'),/1499/);
});

test('无解读时只保留榜单，畸形与不可信的字段无法改变页面结构',()=>{
  const data=snapshot();
  data.landscape=null;
  data.summary='';
  assert.doesNotMatch(atlas(data),/全球格局|rank-summary/);
  data.landscape={tiers:[null,{tier:'<b>',name:'<svg>',models:[null,{name:'<img>',note:'<script>',score:101}]}]};
  data.summary='<iframe>';
  data.text.url='javascript:alert(1)';
  for(const view of [atlas,classic]){
    const html=view(data);
    assert.match(html,/&lt;img&gt;/);
    assert.match(html,/&lt;iframe&gt;/);
    assert.match(html,/&lt;b&gt;[\s\S]*&lt;svg&gt;/);
    assert.doesNotMatch(html,/<img>|<script>|<iframe>|javascript:|AI 评分 101/);
  }
});
