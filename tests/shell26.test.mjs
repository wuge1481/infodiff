import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';
import {findSections,visibleSections,pinnedOrder} from '../site/directory.js';
import {renderNews} from '../site/feeds.js';

test('当前栏目始终可见，窄屏保留常用入口和栏目菜单空间',()=>{
  const widths=[56,42,32,32,32,34,50,32,32,32,32];
  for (let active=0;active<widths.length;active++) {
    for (const width of [216,285,335,490,675]) {
      const shown=visibleSections(width,widths,active,12);
      assert.ok(shown.has(0)&&shown.has(active));
      assert.ok([...shown].reduce((w,i)=>w+widths[i]+12,0)<=width);
      if (width===675) assert.equal(shown.size,widths.length);
    }
  }
});

test('自定导航固定首页，只接纳两个不同的有效栏目，不改原始顺序',()=>{
  const sections=['digest','news','anime','perks','learn'].map(id=>[id]);
  assert.deepEqual(pinnedOrder(sections,['missing','learn','learn','digest','anime','news']),['digest','learn','anime','news','perks']);
  assert.deepEqual(pinnedOrder(sections,[]),['digest','news','anime','perks','learn']);
});

test('栏目检索可以用别名、英文和多个关键词，过滤不改变原始分组',()=>{
  const groups=[['发现','grid',{anime:'新番时间线',steam:'游戏'}],['AI 与学习','sparkle',{perks:'AI 福利',learn:'计算机通识'}]];
  const ids=query=>findSections(groups,query).flatMap(([, ,rows])=>rows.map(([id])=>id));
  assert.deepEqual(ids('番剧'),['anime']);
  assert.deepEqual(ids('学生 api'),['perks']);
  assert.deepEqual(ids('游戏 STEAM'),['steam']);
  assert.deepEqual(ids('未知栏目'),[]);
  assert.equal(ids('').length,4);
});

test('入口、目录、学习、新番、福利资源全部进入同版离线清单，封面只新增指定域名',()=>{
  const read=f=>readFileSync(new URL('../site/'+f,import.meta.url),'utf8');
  const html=read('index.html'), sw=read('sw.js');
  const version=sw.match(/infodiff-reader-v(\d+)/)[1];
  const assets=new Set(Array.from(sw.matchAll(/'\.\/([\w.-]+\?v=\d+)'/g),m=>m[1]));
  for (const asset of assets) {
    assert.ok(asset.endsWith('?v='+version),asset);
    assert.ok(existsSync(new URL('../site/'+asset.split('?')[0],import.meta.url)),asset);
  }
  for (const file of ['index.html',...[...assets].filter(f=>f.includes('.js?')||f.includes('.css?')).map(f=>f.split('?')[0])]) {
    for (const match of read(file).matchAll(/['"]\.\/([\w.-]+\?v=\d+)['"]/g)) assert.ok(assets.has(match[1]),match[1]);
  }
  for (const prefix of ['anime','perks','directory','learn']) {
    assert.ok(html.includes(prefix+'.css?v='+version));
    assert.ok(assets.has(prefix+'.js?v='+version));
  }
  assert.equal(html.match(/img-src [^;]+/)[0],"img-src 'self' data: https://*.steamstatic.com https://s4.anilist.co");
});

test('新闻选入上限取自快照，关键词收录说明不暗示作者身份',()=>{
  const source='X · AI 机构与人物';
  const data={perSubMax:18,categories:[{name:'科技',id:'tech',subs:[{id:'ai',name:'AI',sources:[{name:source,count:1,kept:1,via:'Google 新闻'}],
    items:[{source,title:'报道',url:'https://example.org'}]}]}]};
  const state={group:'all',sub:'all',filter:'all',read:new Set(),favs:new Set(),expansions:new Set()};
  const render=()=>renderNews(data,state,()=>'-');
  assert.match(render(),/最多选入 18 条/);
  assert.match(render(),/作者未核验/);
  delete data.perSubMax;
  assert.doesNotMatch(render(),/最多选入 \d+ 条/);
});
