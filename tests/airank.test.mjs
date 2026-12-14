import test from 'node:test';
import assert from 'node:assert/strict';
import { renderDiscover } from '../site/discover.js';

const data = {
  summary:'榜单总述',
  landscape:{summary:'梯队总述',tiers:[
    {tier:'T0',name:'第一梯队',models:[{name:'Aster',company:'Studio',country:'中国',open:true,score:90,note:'擅长代码'}]},
    {tier:'T1',name:'第二梯队',models:[{name:'Beta',country:'美国',open:false,score:87}]}
  ]},
  text:{source:'Arena',date:'2026-12-11',items:[
    {rank:4,name:'Alpha',model:'studio/alpha',elo:1400,winRate:60,priceIn:0,priceOut:2,free:false},
    {rank:4,name:'Beta',elo:1400,priceOut:3}
  ]},
  image:{items:[]},
  domains:{text:'文本概览',video:'视频概览'},
  intelligence:{items:[{model:'studio/alpha',intelligence:58}]}
};
function render(group='all',query='',input=data) {
  return renderDiscover(input,{view:'airank',group,query},message=>message || '没有匹配结果');
}

test('筛选只列出有内容的榜单，每个分类只出现一次',()=>{
  const html = render();
  assert.deepEqual([...html.matchAll(/data-group="([^"]+)"/g)].map(match=>match[1]),
    ['all','landscape','text','video','intelligence']);
  assert.match(html,/<details class="rank-summary panel">.*榜单总述/);
  assert.doesNotMatch(html,/文本概览/);
  assert.match(render('video'),/视频生成榜 · 领域概览[\s\S]*视频概览/);
  assert.doesNotMatch(render('video'),/model-info|榜单总述/);
  assert.match(render('image'),/data-group="all" aria-pressed="true"/);
});

test('跨榜搜索也过滤全球格局与概览，空结果保留筛选入口',()=>{
  const html = render('all','中国 ｓｔｕｄｉｏ 开源 代码');
  assert.match(html,/Aster/);
  assert.doesNotMatch(html,/Beta|第二梯队|总述|视频概览|文本综合榜|没有匹配结果/);
  const none = render('all','不存在的模型');
  assert.match(none,/data-group="landscape"/);
  assert.match(none,/没有匹配结果/);
  assert.doesNotMatch(none,/rank-board|rank-summary/);
  assert.match(render('text','Aster'),/没有匹配结果/);
  assert.match(render('text','studio\/alpha 付费'),/Alpha/);
  assert.match(render('landscape'),/梯队总述/);
});

test('保留并列名次、分数与零价格，缺失的价格和开源信息不猜测',()=>{
  const html = render('text');
  assert.equal(html.match(/<i class="rank">4<\/i>/g)?.length,2);
  assert.match(html,/Arena · 2026-12-11 · 输入 \/ 输出价格（美元／百万 token）/);
  assert.match(html,/Elo 1400/);
  assert.match(html,/胜率 60%/);
  assert.match(html,/\$0 \/ \$2/);
  assert.match(html,/— \/ \$3/);
  assert.doesNotMatch(html,/闭源|开源/);
  assert.match(render('intelligence'),/指数 58/);
  assert.doesNotMatch(render('intelligence'),/class="rank"/);
  assert.doesNotMatch(render('landscape'),/class="rank"/);
});

test('空榜与异常行可跳过，外部数据作为文本显示',()=>{
  assert.match(render('all','',{landscape:{tiers:[null]},text:{items:[null,{}]}}),/暂无模型榜单/);
  const html = render('all','',{summary:'<img>',epoch:{items:[{name:'<b>Sample</b>',eci:0,note:'<script>'}]}});
  assert.match(html,/&lt;img&gt;/);
  assert.match(html,/&lt;b&gt;Sample&lt;\/b&gt;/);
  assert.match(html,/ECI 0/);
  assert.match(html,/&lt;script&gt;/);
});

test('经典版不一次铺开所有分榜，可切换或跨榜查找',()=>{
  const more={...data,boards:{voice:{title:'语音测评',items:[{name:'Lyra',rank:3,elo:1090}]}}};
  const html=render('all','',more);
  assert.match(html,/data-extra-board/);
  assert.doesNotMatch(html,/Lyra/);
  const picked=render('voice','',more);
  assert.match(picked,/Lyra/);
  assert.doesNotMatch(picked,/Aster/);
  assert.match(render('all','Lyra',more),/Lyra/);
});
