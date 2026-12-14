import test from 'node:test';
import assert from 'node:assert/strict';
import { cnItems, cnPlatforms } from '../cn-rank.mjs';

test('澎湃仅取热榜，保留原序与零赞，忽略外跳地址并按链接去重', async () => {
  const readJSON = async (url, {timeoutMs}) => {
    assert.equal(new URL(url).hostname, 'cache.thepaper.cn');
    assert.ok(timeoutMs > 0 && timeoutMs <= 12000);
    return {data:{editorHandpicked:[{name:'推荐',contId:4}],hotNews:[
      null, {contId:'../other',name:'异常'}, {contId:'1',name:'A',praiseTimes:'0',link:'https://example.org'},
      {contId:1,name:'重复'}, {contId:2,name:'B',praiseTimes:98}, {contId:3,name:'C'},
    ]}};
  };
  const rows = await cnItems('thepaper', {readJSON,limit:2});
  assert.deepEqual(rows.map(r=>[r.rank,r.title,r.hot]), [[1,'A','0 赞'],[2,'B','98 赞']]);
  assert.equal(rows[0].url, 'https://www.thepaper.cn/newsDetail_forward_1');
});

test('知乎日报使用原刊日期和选文顺序，跳过缺失或非法日期', async () => {
  const get = date => cnItems('zhihu-daily', {readJSON: async()=>({
    date, stories:[{title:'标题',id:21,url:'javascript:void(0)'}],top_stories:[{id:32,title:'旧刊'}],
  })});
  assert.deepEqual(await get('20261205'), [{title:'标题',url:'https://daily.zhihu.com/story/21',hot:'2026-12-05 选文',rank:1}]);
  assert.deepEqual(await get('20260230'), []);
});

test('博客园只取随笔链接与推荐，TapTap 保留安卓名次，番组计划明确标为评分', async () => {
  const html = {
    cnblogs:`<article class="post-item"><a class="post-item-title" href="https://www.cnblogs.com/user/p/22/slug">A &amp; &#x42;</a>
      <span>17</span><span id="digg_count_22">3</span></article>
      <article class="post-item"><a class="post-item-title" href="https://www.cnblogs.com.invalid/test/p/88">外站</a></article>`,
    taptap:`<a href="/app/15?os=android" data-scroll-restore-anchor="hot:15"><span class="ranking-card__rank-number">2</span>
      <span class="ranking-card__title ranking-card__text-tint">游戏</span></a>
      <a href="/app/16?os=android" data-scroll-restore-anchor="reserve:16"><span class="ranking-card__rank-number">1</span>
      <span class="ranking-card__title">下一分类</span></a>`,
    'bangumi-anime':`<li id="item_12"><a href="/subject/12" class="l">动画</a>
      <span class="rank"><small>Rank </small>1</span><small class="fade">9.1</small></li>`,
  };
  const get = id => cnItems(id,{readText:async()=>html[id]});
  assert.deepEqual(await get('cnblogs'), [{title:'A & B',rank:1,url:'https://www.cnblogs.com/user/p/22/slug',hot:'3 推荐'}]);
  assert.deepEqual(await get('taptap'), [{title:'游戏',rank:2,url:'https://www.taptap.cn/app/15?os=android',hot:'安卓热门'}]);
  assert.deepEqual(await get('bangumi-anime'), [{title:'动画',rank:1,url:'https://bangumi.tv/subject/12',hot:'9.1 分'}]);
});

test('异常响应不拼造条目，网络异常交由抓取入口回退', async () => {
  for (const p of cnPlatforms) {
    assert.ok(p.kind==='cn' && p.url.startsWith('https://') && p.description);
    assert.deepEqual(await cnItems(p.id, {readJSON:async()=>null, readText:async()=>'<title>验证</title>'}), []);
    assert.deepEqual(await cnItems(p.id,{limit:0}), []);
  }
  assert.deepEqual(await cnItems('unknown',{}), []);
  await assert.rejects(cnItems('cnblogs',{readText:async()=>{throw Error('timeout');}}), /timeout/);
});

test('知乎日报接口未响应时尝试第二个同站入口和官网首页',async()=>{
  const seen=[];
  const issues=await cnItems('zhihu-daily',{readJSON:async u=>{
    seen.push(u);
    if(seen.length===1) throw Error('timeout');
    return {date:'20261214',stories:[{title:'第二入口',id:981}]};
  }});
  assert.equal(issues[0].title,'第二入口');
  assert.equal(seen.length,2);
  const home=await cnItems('zhihu-daily',{readJSON:async()=>null,readText:async()=>
    '<a href="/story/321" class="link-button"><img><span class="title">日报</span></a><a href="/author/2"><span class="title">作者</span></a>'});
  assert.equal(home.length,1);
  assert.equal(home[0].url,'https://daily.zhihu.com/story/321');
  assert.equal(home[0].hot,'官网首页选文');
});
