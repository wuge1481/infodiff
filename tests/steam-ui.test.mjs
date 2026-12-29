import test from 'node:test';
import assert from 'node:assert/strict';
import { renderSteam } from '../site/steam.js';
import { createLoader } from '../site/data.js';

const render = (data, query='', filter='all')=>renderSteam(data,{query,filter},()=>'无结果');
const game = {name:'夏日冒险', url:'https://example.org/game', image:'https://shared.akamai.steamstatic.com/cover'};

test('所有新品都能显示，支持多词检索、切换分类和无结果提示',()=>{
  const newReleases = Array.from({length:20},(_,i)=>({...game,name:'Summer '+(i+1)}));
  const data = {specials:[game], newReleases};
  const all = render(data);
  assert.equal(all.match(/class="deal panel"/g).length,21);
  const last = render(data,'ｓｕｍｍｅｒ 20');
  assert.match(last,/Summer 20/);
  assert.doesNotMatch(last,/Summer 19|夏日冒险/);
  assert.doesNotMatch(render(data,'','specials'),/Summer/);
  assert.match(render(data,'没有这个游戏'),/无结果/);
});

test('价格待定、免费、限免有明确区别，折扣与原价不误报',()=>{
  for (const price of [null,0,undefined,-1]) {
    const html = render({comingSoon:[{...game,price,discount:0,original:null}]});
    assert.match(html,/价格待定/);
    assert.doesNotMatch(html,/¥0|免费|class="off"|<s>/);
  }
  assert.match(render({newReleases:[{...game,price:0,free:true}]}),/免费/);
  assert.match(render({specials:[{...game,price:0,original:10,discount:100}]}),/¥0/);
  const sale = render({specials:[{...game,price:74.5,original:149,discount:50}]});
  for (const text of ['−50%','¥74.5','<s>¥149</s>','loading="lazy"','noopener noreferrer']) assert.ok(sale.includes(text));
});

test('商店和简报独立显示，旧个人库不会出现在访客界面或搜索中',async()=>{
  const brief = {items:[{topic:'夏日特卖',sources:[{source:'编辑部',title:'一览'}]},{topic:'春季活动'}]};
  const mine = {games:[{...game,news:[{title:'周末更新'}]},{name:'无动态游戏'}]};
  for (const data of [{brief},{brief,myGames:mine},{newReleases:[game]}]) {
    const loader = createLoader(async()=>data);
    assert.equal(await loader.load('steam'),data);
    assert.doesNotMatch(render(data),/游戏数据暂不可用/);
  }
  const text = render({brief},'编辑部');
  assert.match(text,/夏日特卖/);
  assert.doesNotMatch(text,/春季活动/);
  for (const query of ['','周末','夏日冒险']){
    assert.doesNotMatch(render({brief,myGames:mine},query,'mine'),/周末更新|夏日冒险|我的游戏|无动态游戏/);
  }
  await assert.rejects(createLoader(async()=>({myGames:mine})).load('steam'));
  await assert.rejects(createLoader(async()=>({})).load('steam'));
});

test('异常链接不可点击，状态信息不泄露内部配置或原始错误',()=>{
  const data = {specials:[{name:'<img>',image:'javascript:evil',url:'javascript:evil'}],
    note:'未配置 STEAM_ID',stale:true,myGames:{error:'secret'}};
  const html = render(data);
  assert.doesNotMatch(html,/javascript:|<img|secret|STEAM_ID/);
  assert.match(html,/&lt;img&gt;/);
  assert.match(html,/沿用旧版/);
  assert.match(render({specials:[]}),/data-retry/);
});

test('公开简报在模型失效或旧快照没有摘要时仍可读，直读与模型结果不混标',async()=>{
  const data={updatedAt:'2026-12-29T01:00:00Z',note:'游戏简报暂不可用',
    specials:[{name:'月球旅行',appid:3,price:38,original:76,discount:50,url:'javascript:abc'}],
    myGames:{games:[{appid:99,name:'不可公开',playtime:500}]}};
  const h=render(data);
  assert.match(h,/游戏简报.*来源直读/);
  assert.match(h,/资料时间.*09:00/);
  assert.match(h,/store.steampowered.com\/app\/3\//);
  assert.doesNotMatch(h,/AI 整理|javascript:|游戏简报暂不可用|不可公开/);
  const brief={items:[{topic:'正常简报',overview:'正文',sources:[]}]};
  const sourceBrief={method:'sources',items:[{topic:'新作预告',overview:'<img>',sources:[]}]};
  assert.match(render({sourceBrief}),/新作预告/);
  assert.match(render({sourceBrief}),/&lt;img&gt;/);
  assert.doesNotMatch(render({...data,sourceBrief,brief}),/来源直读|新作预告/);
  assert.match(render({...data,sourceBrief,brief}),/AI 整理/);
  assert.doesNotMatch(render(data,'','specials'),/游戏简报暂不可用/);
});
