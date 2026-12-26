import test from 'node:test';
import assert from 'node:assert/strict';
import {pacedReader,parseRSS,chooseArticles,readFeed,collectNews} from '../rss.mjs';
import {mergeHot,platformResult,redditMentions,redditGnewsRows,interleaveReddit,redditBoard,trendRows} from '../hot-sources.mjs';
import {renderNews,renderHot} from '../site/feeds.js';
import {CATEGORIES,HOT_PLATFORMS} from '../config.mjs';

const now=Date.parse('2026-12-14T01:00:00Z');
const item=(title,url,more='')=>'<item><title>'+title+'</title><link>'+url+'</link>'+more+'</item>';
const example='https://example.org/';
test('RSS 与 Atom 只取可打开的正文链接，解码摘要和补全相对路径',()=>{
  const xml='<entry><title><![CDATA[示例 &#x1F30F;]]></title><link rel="self" href="api"/>'+
    '<link href="page?a=1&amp;b=2" rel="alternate"/><updated>2026-12-14</updated><content:encoded>&lt;i&gt;内容&lt;/i&gt;</content:encoded></entry>';
  const [a]=parseRSS(xml,example);
  assert.equal(a.url,example+'page?a=1&b=2');
  assert.equal(a.title,'示例 🌏');
  assert.equal(a.summary,'内容');
  assert.equal(a.publishedAt,'2026-12-14T00:00:00.000Z');
  assert.deepEqual(parseRSS(item('假地址','javascript:alert(1)')+item('缺链接',''),example),[]);
  assert.equal(parseRSS('<item rdf:about="https://example.org/1"><title>A</title></item>')[0].url,example+'1');
});

test('parseRSS 清理 HN 元数据模板和 WordPress 尾部噪声',()=>{
  const hn='<item><title>HN Post</title><link>https://example.org/hn</link><description>Article URL: https://example.org/hn Comments URL: https://news.ycombinator.com/item?id=1 Points: 21 # Comments: 2</description></item>';
  assert.equal(parseRSS(hn,example)[0].summary,'');
  const wp='<item><title>WP</title><link>https://example.org/wp</link><description>Real summary here. The post WP Title appeared first on Some Blog.</description></item>';
  assert.equal(parseRSS(wp,example)[0].summary,'Real summary here.');
});
test('HTTP 403、无条目、返回旧闻时尝试同域索引，拒绝冒名来源',async()=>{
  const feed={name:'示例',url:example,fallback:'example.org'};
  for(const first of [new Error('HTTP 403'),'<html>登录</html>',item('旧闻',example+'t','<pubDate>2001-01-01</pubDate>')]) {
    const r=await readFeed(feed,async url=>{
      if(url===example) {if(first instanceof Error) throw first;return first}
      return item('1','https://news.google.com/1','<source url="https://example.org.bad/">伪造</source>')+
        item('2','https://news.google.com/2','<source url="https://www.example.org/">发布者</source>');
    },now);
    assert.ok(r.report.backup);
    assert.deepEqual(r.items.map(x=>x.title),['2']);
    assert.equal(r.items[0].via,'Google 新闻');
  }
  const empty=await readFeed(feed,async()=>{throw Error('sensitive_value')},now);
  assert.ok(!JSON.stringify(empty).includes('sensitive_value'));
  assert.equal(empty.report.count,0);
});
test('新闻轮流选入，保留低频来源，合并同文链接和标题',()=>{
  const group=(source,n)=>({items:Array.from({length:n},(_,i)=>({source,title:source+i,url:example+source+i}))});
  const a=group('A',9),b=group('B',2),c=group('C',1);
  b.items.unshift(a.items[0]);
  const rows=chooseArticles([a,b,c],6);
  assert.deepEqual(rows.slice(0,3).map(x=>x.source),['A','B','C']);
  assert.equal(new Set(rows.map(r=>r.url)).size,6);
  assert.equal(chooseArticles([a],15).length,4);
});
test('单个订阅失败不阻断其他源，记录选入数量和华尔街见闻原站地址',async()=>{
  const feeds=[{name:'A',url:example},{name:'B',url:example+'b',format:'wallstreet'}];
  const categories=await collectNews([{id:'cat',subs:[{id:'s',feeds}]}],{limit:12,readText:async u=>{
    if(u===example) throw Error('HTTP 429');
    return JSON.stringify({data:{items:[{resource_type:'article',resource:{title:'新闻',uri:'https://wallstreetcn.com/articles/123',display_time:Math.floor(Date.now()/1000)}}]}});
  }});
  const s=categories[0].subs[0];
  assert.equal(s.sources[0].error,'HTTP 429');
  assert.equal(s.sources[1].kept,1);
  assert.equal(s.items[0].lang,'zh');
  assert.equal(s.stale,false);
});
test('谷歌趋势每个词的目标和稳定 ID 输入都不同',()=>{
  const feed='https://trends.google.com/trending/rss?geo=US';
  const rows=trendRows(item('C++',feed,'<ht:approx_traffic>300+</ht:approx_traffic>')+item('A &amp; B',feed));
  assert.notEqual(rows[0].url,rows[1].url);
  assert.equal(new URL(rows[0].url).searchParams.get('q'),'C++');
  assert.equal(new URL(rows[1].url).searchParams.get('q'),'A & B');
  assert.equal(rows[0].hot,'300+');
});
test('Reddit 备用仅展示真实讨论地址，过滤旧链接并按 HN 得分排序去重',()=>{
  const row=(host,points=7,date=now)=>({title:'Hello',url:'https://'+host+'/r/news/comments/abcd/story/',points,created_at:new Date(date).toISOString()});
  const rows=redditMentions({hits:[row('reddit.com.evil.com',99),row('www.reddit.com',2),row('old.reddit.com'),row('reddit.com',70,now-16*86400000)]},now);
  assert.equal(rows.length,1);
  assert.equal(rows[0].hot,'HN ▲7');
  assert.equal(rows[0].url,'https://www.reddit.com/r/news/comments/abcd/');
});
test('Reddit 谷歌新闻收录：只留 Google 新闻链接与近 3 天内容，去掉 - Reddit 后缀并按社区轮流出条',async()=>{
  const gurl='https://news.google.com/rss/articles/abc?oc=5';
  const fresh='2026-12-14T00:30:00Z', old='2026-12-01T00:00:00Z';
  const rows=redditGnewsRows([
    {title:'Real title - Reddit',url:gurl,publishedAt:fresh},
    {title:'Old - Reddit',url:'https://news.google.com/rss/articles/old',publishedAt:old},
    {title:'NSFW thing - Reddit',url:'https://news.google.com/rss/articles/nsfw',publishedAt:fresh},
    {title:'Not gnews - Reddit',url:'https://example.org/a',publishedAt:fresh},
  ],'technology',now);
  assert.deepEqual(rows,[{title:'Real title',url:gurl,community:'r/technology',publishedAt:'2026-12-14T00:30:00.000Z',hot:''}]);
  const a={title:'A',community:'r/a'},b={title:'B',community:'r/b'},a2={title:'A',community:'r/a'},a3={title:'C',community:'r/a'};
  assert.deepEqual(interleaveReddit([[a,a2,a3],[b]]).map(r=>r.community+':'+r.title),['r/a:A','r/b:B','r/a:C']);
  const calls=[];
  const board=await redditBoard({now,gnewsDelayMs:0,readJSON:async()=>{throw Error('不该走 HN');},readText:async url=>{
    calls.push(url);
    return url.includes('technology')?item('Story - Reddit',gurl,'<pubDate>Sun, 14 Dec 2026 00:20:00 GMT</pubDate>'):'<rss><channel></channel></rss>';
  }});
  assert.equal(calls.length,16);
  assert.ok(calls.every(u=>u.startsWith('https://news.google.com/rss/search?q=site%3Areddit.com%2Fr%2F')));
  assert.equal(board.rows.length,1);
  assert.equal(board.rows[0].title,'Story');
  assert.ok(!board.extra.alternate);
  assert.match(board.extra.description,/Google 新闻/);
});
test('空榜不会冒充更新成功，多次沿用不覆盖旧时间和备用榜名称',()=>{
  const p={id:'sample',name:'A',kind:'cn'};
  assert.throws(()=>platformResult(p,[{title:'空',url:''}]));
  const old=platformResult(p,[{title:'内容',url:example,rank:7},{title:'重复',url:example}],15,{name:'原备用',alternate:true});
  const failure={...p,items:[],error:'HTTP 403'};
  const first=mergeHot([failure],{platforms:[old]});
  const [second]=mergeHot([failure],{platforms:first,updatedAt:'later'});
  assert.equal(second.updatedAt,old.updatedAt);
  assert.equal(second.items.length,1);
  assert.equal(second.items[0].rank,7);
  assert.ok(second.stale&&second.alternate);
  assert.equal(second.name,old.name);
  assert.ok(!mergeHot([old],{platforms:first})[0].stale);
});
test('配置唯一，平台均可选择，空榜和旧榜分别显示',()=>{
  const ids=HOT_PLATFORMS.map(p=>p.id);
  assert.equal(ids.length,new Set(ids).size);
  for(const sub of CATEGORIES.flatMap(c=>c.subs)) assert.equal(new Set(sub.feeds.map(f=>f.name)).size,sub.feeds.length);
  const state={expansions:new Set(['platforms']),query:''};
  const platforms=HOT_PLATFORMS.map(p=>({...p,items:[],stale:true}));
  const html=renderHot({platforms},state,()=>'<empty>');
  assert.equal(html.match(/data-platform="/g).length,ids.length);
  assert.match(html,/暂无数据/);
  assert.doesNotMatch(html,/沿用旧数据/);
});
test('新闻按来源筛选，状态与署名不插入外部 HTML',()=>{
  const state={sub:'all',filter:'all',newsSource:'A',favs:new Set(),read:new Set(),expansions:new Set()};
  const data={categories:[{subs:[{sources:[{name:'<script>',url:'javascript:foo',count:0}],items:[{source:'A',title:'新闻1',url:example},{source:'B',title:'新闻2',url:example+'b'}]}]}]};
  const html=renderNews(data,state,()=>'-');
  assert.match(html,/新闻1/);
  assert.doesNotMatch(html,/新闻2|<script>|javascript:foo/);
});

test('同站索引限速、遵循 Retry-After 且不阻塞独立来源',async()=>{
  let now=0;
  const records=[];
  const read=pacedReader(async url=>{
    if(!url.includes('news.google.com')) return '其他';
    records.push(now);
    if(records.length===1) throw Object.assign(new Error('HTTP 429'),{retryAfter:'5'});
    return '新闻';
  },2200,{clock:()=>now,sleep:async ms=>{now+=ms}});
  const news='https://news.google.com/rss/';
  const result=await Promise.all([read(news),read(news+'b'),read('https://example.org')]);
  assert.deepEqual(records,[0,5000,7200]);
  assert.deepEqual(result,['新闻','新闻','其他']);
  let requests=0;
  const blocked=pacedReader(async()=>{requests++;throw Object.assign(new Error('HTTP 429'),{retryAfter:'300'})},2000);
  await assert.rejects(blocked(news),/429/);
  await assert.rejects(blocked(news),/429/);
  assert.equal(requests,1);
});

test('华尔街见闻接口失败时仅解析原站内嵌 JSON',async()=>{
  const feed={name:'华尔街见闻',format:'wallstreet',url:'https://example.com/api',mirror:'https://wallstreetcn.com/news/global'};
  const data={items:[{resource_type:'article',resource:{display_time:now/1000,title:'消息',uri:'https://wallstreetcn.com/articles/123'}}]};
  const state={state:{default:{children:{default:{data}}}}};
  const r=await readFeed(feed,async u=>{
    if(u===feed.url) throw Error('timeout');
    return '<script>__SSR__ = '+JSON.stringify(state)+';</script>';
  },now);
  assert.equal(r.items.length,1);
  assert.equal(r.report.via,'原站网页');
  assert.equal(r.report.backup,true);
});
