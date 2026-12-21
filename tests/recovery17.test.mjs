import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CATEGORIES} from '../config.mjs';
import {readFeed,geekParkApi,geekParkPosts} from '../rss.mjs';
import {redditBoard,redditIndex} from '../hot-sources.mjs';
import {buildDataIndex,archiveLine,resolveCitations} from '../citations.mjs';
import {renderBrief,copyText} from '../site/brief.js';
import {cluster} from '../site/signals.js';
import {exactModel} from '../model-rank.mjs';

const now=Date.parse('2026-12-21T12:00Z');
const feed=name=>CATEGORIES.flatMap(c=>c.subs.flatMap(s=>s.feeds)).find(f=>f.name===name);
const article=(url,date='2026-12-21')=>'<item><title>Story</title><link>'+url+'</link><pubDate>'+date+'</pubDate></item>';
const text='<html><title>栏目</title></html>';

test('新智元单独署名，只接受原域近期有日期的文章，HTML 不是订阅',async()=>{
  const f=feed('新智元');
  assert.equal(feed('机器之心'),undefined);
  assert.match((await readFeed(f,async()=>text,now)).report.error,/网页/);
  const result=await readFeed(f,async()=>article(f.url+'a')+article('https://aiera.com.cn.other.test/1')+
    article(f.url+'b','')+article(f.url+'c','2010-01-02'),now);
  assert.deepEqual(result.items.map(x=>[x.source,x.url]),[['新智元',f.url+'a']]);
});

test('极客公园两个入口共用公开文章规则，排除隐藏、缺日期、未发布与重复文章',async()=>{
  const p={title:'文章 A',hidden:false,state:'published',id:1,abstract:'<p>摘要</p>',views:10,
    published_at:'2026-12-21T08:00:00+08:00',authors:[{name:'隐私字段'}]};
  const data=JSON.stringify({homepage_posts:[p,p,null,{...p,hidden:true,id:2},{...p,state:'draft',id:3},
    {...p,published_at:'',id:4},{...p,id:-1},{...p,id:5,published_at:'2020-01-01'}].map(post=>({post}))});
  const [hot]=geekParkPosts(data,now);
  const result=await readFeed(feed('极客公园'),async url=>url===geekParkApi?data:'',now);
  assert.equal(result.report.count,1);
  assert.equal(result.report.via,'原站接口');
  assert.equal(result.items[0].url,hot.url);
  assert.equal(result.items[0].summary,'摘要');
  assert.equal(hot.hot,'👀 10');
  assert.ok(!JSON.stringify([hot,result]).includes('隐私字段'));
});

test('IGN 先取游戏新闻，再取发行方游戏 RSS，最后标注聚合备用，拒绝跨站或非文章链接',async()=>{
  const f=feed('IGN'),calls=[];
  const result=await readFeed(f,async url=>{
    calls.push(url);
    if(url===f.url)throw Error('HTTP 403');
    return article('https://www.ign.com/articles/story')+article('https://www.ign.com/deals/1')+article('https://ign.com.other.test/articles/title');
  },now);
  assert.deepEqual(calls,[f.url,f.syndicated]);
  assert.equal(result.items.length,1);
  assert.match(result.items[0].via,/FeedBurner/);
  assert.equal(result.report.error,'HTTP 403');
  const last=await readFeed(f,async url=>url.startsWith('https://news.google.com/')?article('https://www.ign.com/articles/another'):text,now);
  assert.equal(last.report.backup,true);
  assert.equal(last.items[0].via,'Google 新闻');
});

test('Reddit 无授权只读 HN，授权失败也不向其他域传递身份',async()=>{
  for(const options of [{},{clientId:'test',clientSecret:'unused'}]){
    const calls=[];
    const {extra}=await redditBoard({...options,readJSON:async(url,opts)=>{
      calls.push(url);
      if(url!==redditIndex)throw Error('no access');
      assert.equal(opts,undefined);
      return {hits:[]};
    }});
    assert.equal(calls.length,options.clientId?2:1);
    assert.equal(extra.alternate,true);
    assert.match(extra.name,/HN/);
    assert.doesNotMatch(JSON.stringify(extra),/unused|no access/);
  }
});

test('Reddit 原榜保留原始名次、社区和讨论地址，排除过期权限及不适用帖子',async()=>{
  const data={title:'topic',permalink:'/r/science/comments/abc21/thread/',score:55,url:'https://example.org'};
  let count=0;
  const result=await redditBoard({clientId:'demo',clientSecret:'dummy',readJSON:async(url,opts)=>{
    assert.equal(opts.redirect,'error');
    assert.ok(!opts.headers.Cookie);
    if(!count++){assert.equal(new URL(url).hostname,'www.reddit.com');return {access_token:'test'};}
    assert.equal(new URL(url).hostname,'oauth.reddit.com');
    assert.equal(opts.headers.Authorization,'Bearer test');
    return {data:{children:[{data:{...data,over_18:true}},{data},{data:{...data,permalink:'/r/unknown/comments/xyz/'}}]}};
  }});
  assert.equal(count,2);
  assert.equal(result.rows.length,1);
  assert.deepEqual([result.rows[0].rank,result.rows[0].url],[2,'https://www.reddit.com/r/science/comments/abc21/']);
  assert.ok(!result.extra.alternate);
});

test('简报不从相似标题补原始报道，归档同名媒体引用用唯一编号，去除重复与无效链接',()=>{
  const a={source:'同一家',title:'Anthropic',url:'https://example.org/a'};
  const b={source:a.source,title:'Anthropic in unrelated research',url:'https://example.org/b'};
  const {index}=buildDataIndex([{subs:[{items:[b]}]}],[{name:'社区',items:[a]},{stale:true,items:[b]}]);
  assert.equal(index.length,2);
  assert.ok(!index[0].original);
  const archive=new Map();
  archiveLine('2026-12-20',{sources:[{...a,original:b},b]},archive);
  archiveLine('2026-12-21',{sources:[a]},archive);
  const sources=resolveCitations(['R1','R2','R3',a.source,'R99'],archive);
  assert.deepEqual(sources,[a,b]);
  assert.equal(resolveCitations(['R2'],archive)[0].title,b.title);
});

test('历史误配不会显示、被复制、命中搜索或进入报道对照',()=>{
  const old={source:'旧关联',title:'无关内容',url:'https://test.invalid/old'};
  const source={source:'HN',title:'一篇讨论',url:'https://www.reddit.com/r/technology/comments/abc/',original:old};
  const data={items:[{topic:'新技术',sources:[source,source,{...source,url:'https://s.weibo.com/weibo?q=test'},{...source,url:'https://example.com/1'}]}]};
  const state={view:'weekly',query:'',category:'all',mode:'deep'};
  const html=renderBrief(data,state,()=>'empty');
  for(const value of ['3 条来源','社区讨论','待核验入口','报道与原始链接'])assert.ok(html.includes(value));
  assert.doesNotMatch(html+copyText(data,state)+JSON.stringify(cluster({digest:data})),/无关内容|test\.invalid/);
  assert.ok(!copyText(data,{...state,query:old.title}).includes('新技术'));
});

test('架构与全球格局只认完整型号或不歧义的简称',()=>{
  const find=exactModel([{name:'A: Fast 2'},{name:'A: Fast 2 Plus'},{name:'B: Fast 2'}]);
  assert.equal(find('Fast'),null);
  assert.equal(find('Fast 2'),null);
  assert.equal(find('B: Fast 2 Plus'),null);
  assert.equal(find('Fast 2 Plus').name,'A: Fast 2 Plus');
  assert.equal(find('B: fast 2').name,'B: Fast 2');
  assert.equal(find(''),null);
});
