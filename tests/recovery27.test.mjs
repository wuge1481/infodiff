import test from 'node:test';
import assert from 'node:assert/strict';
import {CATEGORIES} from '../config.mjs';
import {redditBoard} from '../hot-sources.mjs';
import {readFeed,collectNews,pacedReader} from '../rss.mjs';
import {renderNews} from '../site/feeds.js';
import {timeAgo} from '../site/ui.js';

const now=Date.parse('2026-12-26T06:00:00Z');
const date='2026-12-24T09:45:00Z';
const all=CATEGORIES.flatMap(c=>c.subs.flatMap(s=>s.feeds));
const feed=name=>all.find(f=>f.name===name);
const article=(title,url,day=date,extra='')=>`<item><title>${title}</title><link>${url}</link><pubDate>${day}</pubDate>${extra}</item>`;
const unavailable=()=>{throw Error('HTTP 503')};
const old=(host)=>article('旧稿','https://'+host+'/a','2026-06-02');
const nrd={doi:'10.1038/d41573-026-00202-6',journalInfo:{journal:{issn:'1474-1776',essn:'1474-1784'}},electronicPublicationDate:'2026-12-16',title:'示例 &amp; 标题'};
const europe=items=>JSON.stringify({resultList:{result:items}});
const who={Title:'New release',ItemDefaultUrl:'/24-12-2026-new-(topic)-3.8',PublicationDateAndTime:date};
const release={tag_name:'v8.1.14',published_at:date,draft:false,prerelease:false,html_url:'https://github.com/mdn/browser-compat-data/releases/tag/v8.1.14'};
const state={group:'all',sub:'all',filter:'all',read:new Set(),favs:new Set(),expansions:new Set()};

test('Nature 遇 503 时按同刊 ISSN、DOI 和在线出版日核对，忽略外站地址、索引日和无效日期',async()=>{
  const f=feed('Nature 药物发现'),calls=[];
  const records=[nrd,{...nrd,doi:'10.1038/d41573-026-00122-7',electronicPublicationDate:null,firstPublicationDate:'2026-12-01'},{...nrd,title:'重复'}, {...nrd,journalInfo:{journal:{issn:'1234-0000'}},doi:'10.1038/d41573-026-00211-6'},
    {...nrd,doi:'10.1038/s41586-026-00002-1'}, {...nrd,doi:'10.1038/s41573-026-00002-1?a=1'},
    {...nrd,electronicPublicationDate:'2026-02-29',doi:'10.1038/d41573-026-00002-1'},
    {...nrd,doi:'10.1038/d41573-026-00102-2',electronicPublicationDate:'2027-01-01'},
    {...nrd,doi:'10.1038/d41573-026-00102-3',electronicPublicationDate:'2025-09-01',firstIndexDate:'2026-12-24'}];
  const out=await readFeed(f,async url=>{calls.push(url);return url===f.url?unavailable():europe(records)},now);
  assert.deepEqual(calls,[f.url,f.alternates[0].url]);
  assert.equal(out.report.error,'HTTP 503');
  assert.equal(out.report.count,1);
  assert.match(out.items[0].via,/Europe PMC/);
  assert.equal(out.items[0].title,'示例 & 标题');
  assert.equal(out.items[0].publishedAt,'2026-12-16');
  assert.equal(out.items[0].url,'https://www.nature.com/articles/d41573-026-00202-6');
  assert.equal(out.items[0].source,f.name);
  assert.equal(timeAgo('2026-12-16'),'12/16');
});

test('Nature Crossref 索引只用完整在线出版日，不使用跨刊结果、期号或检索时刻',async()=>{
  const f=feed('Nature 药物发现');
  const row={ISSN:['1474-1784'],type:'journal-article',title:['题名'],DOI:'10.1038/s41573-026-00125-x','published-online':{'date-parts':[[2026,12,12]]}};
  const payload=JSON.stringify({message:{items:[null,row,
    {...row,ISSN:['1234-7777'],DOI:'10.1038/s41573-026-00123-x'},
    {...row,DOI:'10.1038/s41573-026-00124-x','published-online':{'date-parts':[[2026,12]]}},
    {...row,DOI:'10.1038/s41573-026-00126-x','published-online':null}]}});
  const out=await readFeed(f,async url=>url===f.url?payload:'<html>Unavailable</html>',now);
  assert.equal(out.items.length,1);
  assert.equal(out.items[0].publishedAt,'2026-12-12');
  assert.match(out.report.via,/Crossref/);
  assert.equal(out.report.backup,undefined);
  assert.deepEqual((await readFeed(f,unavailable,now)).items,[]);
});

test('France 24 优先官方 RSS；403 时只接受同域、带日期的索引，不接受冒名或不同落地页',async()=>{
  const f=feed('France 24'),direct='https://www.france24.com/en/europe/20261224-a';
  const first=await readFeed(f,async u=>u===f.url?article('正式稿',direct):unavailable(),now);
  assert.equal(first.items[0].url,direct);
  assert.equal(first.report.backup,undefined);
  const pub='<source url="https://www.france24.com/">F</source>';
  const r=await readFeed(f,async url=>{
    if(url===f.url) throw Error('HTTP 403');
    assert.equal(new URL(url).searchParams.get('hl'),'en-US');
    assert.match(new URL(url).searchParams.get('q'),/site:france24\.com/);
    return article('索引','https://news.google.com/rss/articles/1',date,pub)+
      article('外站','https://example.org/2',date,pub)+article('冒名','https://news.google.com/3',date,'<source url="https://france24.com.invalid/">F</source>')+
      article('无日期','https://news.google.com/4','',pub)+article('未来稿',direct,'2026-12-26T22:00:00Z');
  },now);
  assert.equal(r.report.error,'HTTP 403');
  assert.equal(r.report.count,1);
  assert.equal(r.items[0].via,'Google 新闻');
});

test('WHO 以原文路径合并对应中文稿，不丢失英文新稿，拒绝旧文改时、外链和坏日期',async()=>{
  const f=feed('WHO 新闻');
  const bad=[{...who,ItemDefaultUrl:'//other.test/fake'},{...who,ItemDefaultUrl:'/24-12-2026-../../x'},
    {...who,ItemDefaultUrl:'/24-12-2020-old'}, {...who,PublicationDateAndTime:'2026-02-30T08:00:00Z'},
    {...who,ItemDefaultUrl:'/28-12-2026-future',PublicationDateAndTime:'2026-12-28T08:00:00Z'}];
  const en=JSON.stringify({value:[who,{...who,ItemDefaultUrl:'/24-12-2026-another'},null,...bad]});
  const zh=JSON.stringify({value:[{...who,Title:'官方中文稿'}]});
  const r=await readFeed(f,async url=>url===f.url?en:zh,now);
  assert.equal(r.report.count,2);
  assert.deepEqual(r.items.map(i=>i.lang),['zh','en']);
  assert.equal(r.items[0].url,'https://www.who.int/zh/news/item'+who.ItemDefaultUrl);
  assert.equal(r.items[0].title,'官方中文稿');
  assert.equal(r.items[1].url,'https://www.who.int/news/item/24-12-2026-another');
  assert.equal((await readFeed(f,async u=>u===f.url?en:unavailable(),now)).items[0].lang,'en');
  const fallback=await readFeed(f,async u=>u===f.url?unavailable():zh,now);
  assert.equal(fallback.items[0].lang,'zh');
  assert.equal(fallback.report.backup,true);
});

test('WSJ 现行道琼斯市场订阅只接收有日期的 WSJ 原文',async()=>{
  const f=feed('WSJ 市场');
  assert.equal(f.url,'https://feeds.content.dowjones.io/public/rss/RSSMarketsMain');
  const r=await readFeed(f,async()=>article('新稿','https://www.wsj.com/finance/example')+
    article('外链','https://wsj.com.example.org/a')+old('www.wsj.com')+article('坏日期','https://www.wsj.com/b',''),now);
  assert.deepEqual(r.items.map(i=>i.title),['新稿']);
});

test('人民网只取时政频道的真实文章路径，过滤脚本、注释、空链接、重复、错误日期和旧稿',async()=>{
  const f=feed('人民网时政');
  const a=(path,host='politics.people.com.cn',name='文章')=>'<a href="http://'+host+'/n1/'+path+'/c1024-123456.html">'+name+'</a>';
  const r=await readFeed(f,async()=>a('2026/1226','politics.people.com.cn','时政 &amp; <b>要闻</b>')+a('2026/1226')+
    a('2026/1225','politics.people.com.cn.other.net')+a('2026/1224','world.people.com.cn')+
    '<script>'+a('2026/1222')+'</script><!--'+a('2026/1221')+'-->'+a('2026/1227')+a('2026/1131')+a('2025/1201')+
    a('2026/1220',undefined,'<img alt="导航">'),now);
  assert.equal(r.report.count,1);
  assert.equal(r.items[0].title,'时政 & 要闻');
  assert.equal(r.items[0].publishedAt,'2026-12-26');
  assert.equal(r.items[0].via,'人民网首页');
});

test('WebKit 和杂志均缺稿时取兼容数据正式发行版，排除 next、草稿、错误仓库、改版旧记录',async()=>{
  const f=feed('WebKit 官方博客');
  const releases=[release,{...release,tag_name:'next',prerelease:true},{...release,draft:true,tag_name:'v8.1.15',html_url:release.html_url.replace(/14$/,'15')},
    {...release,tag_name:'v8.1.13',html_url:'https://github.com/other/mdn/releases/tag/v8.1.13'},
    {...release,tag_name:'v8.1.12',html_url:release.html_url.replace(/14$/,'12'),published_at:'2026-03-03T08:00:00Z',updated_at:date}];
  const r=await readFeed(f,async u=>u===f.url?article('旧稿','https://webkit.org/blog/1/sample/','2026-06-02'):JSON.stringify(releases),now);
  assert.equal(r.report.count,1);
  assert.match(r.report.error,/WebKit 官方博客.*2026-06-02/);
  assert.equal(r.report.name,'MDN 兼容性数据');
  assert.equal(r.items[0].source,r.report.name);
  assert.equal(r.items[0].url,release.html_url);
  const restored=await readFeed(f,async u=>u===f.url?article('原站新文','https://webkit.org/blog/2/new/'):unavailable(),now);
  assert.equal(restored.report.name,'WebKit 官方博客');
  assert.equal(restored.report.backup,undefined);
});

test('MDN 仓库发布不可用时，仅接受 npm 原包仍存在的稳定版本及各自发布时间',async()=>{
  const f=feed('WebKit 官方博客'),name='@mdn/browser-compat-data';
  const registry={name,versions:{'8.1.14':{name},'8.1.15-beta':{name},'8.1.13':{name:'other'}},
    time:{created:date,modified:date,'8.1.14':date,'8.1.15-beta':date,'8.1.13':date,'8.1.12':date}};
  const load=async data=>readFeed(f,async u=>u===f.alternates.find(a=>a.format==='mdn-npm').url?JSON.stringify(data):unavailable(),now);
  const r=await load(registry);
  assert.equal(r.items.length,1);
  assert.equal(r.items[0].url,'https://www.npmjs.com/package/@mdn/browser-compat-data/v/8.1.14');
  assert.equal(r.items[0].source,'MDN 兼容性数据');
  assert.equal((await load({...registry,name:'other'})).items.length,0);
});

test('AUTOMATON 作为首选渠道，排除非游戏频道和重复链接',async()=>{
  const f=feed('AUTOMATON 游戏新闻');
  const story=article('新游戏','https://automaton-media.com/en/news/sample');
  const r=await readFeed(f,async url=>url===f.url?story+story+article('非游戏','https://automaton-media.com/en/nongaming-news/example'):unavailable(),now);
  assert.equal(r.report.name,'AUTOMATON 游戏新闻');
  assert.equal(r.report.count,1);
  assert.equal(r.items[0].source,r.report.name);
  assert.equal(r.report.error,undefined);
  assert.equal(r.report.backup,undefined);
});

test('AUTOMATON 订阅无近期稿时 VGC 署名独立，原订阅恢复后优先用回，双路断开不假报',async()=>{
  const f=feed('AUTOMATON 游戏新闻');
  const recent=article('行业报道','https://www.videogameschronicle.com/news/example/');
  const r=await readFeed(f,async u=>u===f.url?article('旧稿','https://automaton-media.com/en/news/old/','2026-06-02'):recent+article('错误域名','https://videogameschronicle.com.test/a'),now);
  assert.equal(r.items.length,1);
  assert.match(r.report.error,/AUTOMATON 游戏新闻.*2026-06-02/);
  assert.equal(r.items[0].source,'VGC 游戏报道');
  assert.equal(r.report.name,r.items[0].source);
  assert.equal(r.report.backup,true);
  const direct=await readFeed(f,async()=>article('原站回归','https://automaton-media.com/en/news/article/'),now);
  assert.equal(direct.items[0].source,'AUTOMATON 游戏新闻');
  assert.equal(direct.report.backup,undefined);
  const empty=await readFeed(f,async u=>u===f.url?article('旧稿','https://automaton-media.com/en/news/old/','2026-06-02'):unavailable(),now);
  assert.equal(empty.report.count,0);
  assert.equal(empty.report.name,'AUTOMATON 游戏新闻');
  assert.equal(empty.report.backupError,'HTTP 503');
});

test('Nature 原文保留独立题录链接，仿冒域名无法生成期刊信息',()=>{
  const item={title:'题名',source:'Nature 药物发现',url:'https://www.nature.com/articles/s41573-026-00125-x'};
  const data={categories:[{subs:[{items:[item]}]}]};
  assert.match(renderNews(data,state,()=>''),/https:\/\/api\.crossref\.org\/works\/10\.1038\/s41573-026-00125-x/);
  item.url='https://www.nature.com.example.org/articles/s41573-026-00125-x';
  assert.doesNotMatch(renderNews(data,state,()=>''),/Crossref/);
  item.url='http://politics.people.com.cn/n1/2026/1216/c1234-123456.html';
  assert.match(renderNews(data,state,()=>''),/人民网首页/);
});

test('完整分类统计与状态搜索入口展示真实署名，保留旧分享链接的替代来源提示',async()=>{
  const f=feed('AUTOMATON 游戏新闻');
  const categories=await collectNews([{id:'cat',name:'新闻',subs:[{id:'games',name:'游戏',feeds:[f]}]}],{
    limit:18,readText:async u=>u===f.url?article('旧新闻','https://automaton-media.com/en/news/article/','2001-01-01'):
      article('新报道','https://www.videogameschronicle.com/news/article/',new Date(Date.now()-3600000).toISOString())
  });
  const sub=categories[0].subs[0];
  assert.equal(sub.sources[0].kept,1);
  const data={categories};
  const html=renderNews(data,state,()=>'-');
  assert.match(html,/data-find-feed/);
  assert.match(html,/备用 1/);
  assert.match(html,/AUTOMATON 游戏新闻 · 最新有效日期 2001-01-01/);
  assert.match(html,/data-feed-state="alternate"/);
  assert.match(html,/新报道/);
  const legacy=renderNews(data,{...state,newsSource:'VG247'},()=>'-');
  assert.match(legacy,/改看「VGC 游戏报道」/);
  assert.doesNotMatch(legacy,/class="news-item/);
  sub.sources[0].error='<img src=x onerror=bad()>';
  assert.doesNotMatch(renderNews(data,state,()=>'-'),/<img src=x/);
});

test('Solidot 超时后从同站首页核对报道链接与北京时间，过滤栏目、置顶旧文及伪日期',async()=>{
  const f=feed('Solidot');
  const block=(id,time='2026年12月26日 00时09分',host='')=>
    '<div class="block_m"><h2><span><a href="//science.solidot.org">科学</a>:</span> <a href="'+host+'/story?sid='+id+'">数据 &amp; 资料</a></h2>'+
    '<div class="talk_time">发表于'+time+'</div><div class="p_content">正文</div></div>';
  const html=block(1,'2026年06月08日 17时18分')+block(2)+block(2)+block(3,'2026年12月26日 24时09分')+
    block(4,'2026年12月27日 00时09分')+block(5,undefined,'https://wrong.example')+
    '<template>'+block(6)+'</template>'+block(7,'2026年12月31日 09时60分')+
    block(8,'2026年12月26日 14时02分')+block(9,'时间未知')+block('41&target=other');
  const r=await readFeed(f,async url=>{
    if(url===f.url)throw Object.assign(new Error(),{name:'TimeoutError'});
    assert.equal(url,'https://www.solidot.org/');return html;
  },now);
  assert.equal(r.report.count,1);
  assert.equal(r.report.via,'Solidot 首页');
  assert.equal(r.report.error,'请求超时');
  assert.equal(r.items[0].title,'数据 & 资料');
  assert.equal(r.items[0].url,'https://www.solidot.org/story?sid=2');
  assert.equal(r.items[0].publishedAt,'2026-12-25T16:09:00.000Z');
});

test('共享队列在 429 后放慢，503 的等待时限也覆盖后续社区查询，其他域名不阻塞',async()=>{
  let tick=0;
  const calls=[];
  const search='https://news.google.com/rss/search?q=';
  const read=pacedReader(async u=>{
    if(!u.startsWith(search))return '原站';
    calls.push(tick);
    if(calls.length===1) throw Error('HTTP 429');
    if(calls.length===3) throw Object.assign(Error('HTTP 503'),{retryAfter:'180'});
    return 'RSS';
  },3000,{clock:()=>tick,sleep:async ms=>{tick+=ms}});
  assert.equal(await read(search+'first'),'RSS');
  await assert.rejects(read(search+'second'),/HTTP 503/);
  const board=await redditBoard({now,gnewsDelayMs:0,readText:read,readJSON:async()=>({hits:[]})});
  assert.equal(board.extra.alternate,true);
  assert.match(board.extra.description,/暂缓请求/);
  assert.equal(await read('https://www.solidot.org/index.rss'),'原站');
  assert.deepEqual(calls,[0,6000,12000]);
  tick+=180000;
  assert.equal(await read(search+'third'),'RSS');
});

test('持续 503 时跳过后续索引，明确标注实际错误和等待状态',async()=>{
  let tick=0,calls=0;
  const read=pacedReader(async()=>{calls++;throw Error('HTTP 503')},3000,
    {clock:()=>tick,sleep:async ms=>{tick+=ms}});
  const feeds=['a','b','c','d','e'].map(name=>({name,gnews:name}));
  const out=await collectNews([{subs:[{feeds}]}],{readText:read,limit:10});
  assert.equal(calls,3);
  assert.equal(out[0].subs[0].sources[2].error,'HTTP 503');
  assert.match(out[0].subs[0].sources[3].error,/暂缓请求.*503/);
  assert.equal(out[0].subs[0].stale,true);
});

test('索引恢复后仅补取先前受限的检索，先恢复再去重选稿，其他订阅只读取一次',async()=>{
  const calls=[];
  const feeds=[{name:'一',gnews:'a'},{name:'二',url:'https://example.org/b'},{name:'三',gnews:'c'}];
  const out=await collectNews([{subs:[{feeds:feeds.slice(0,2)},{feeds:feeds.slice(2)}]}],{
    limit:4,sharedReader:async url=>{
      const key=new URL(url).searchParams.get('q')||'b';
      calls.push(key);
      if(calls.length===1)throw Error('HTTP 429');
      return article(key,'https://example.org/story/'+key,new Date().toISOString());
    }
  });
  assert.deepEqual(calls,['a','b','c','a']);
  const [a,b]=out[0].subs;
  assert.equal(a.items.length,2);
  assert.equal(a.sources[0].kept,1);
  assert.equal(a.sources[0].error,undefined);
  assert.equal(b.items.length,1);
});

test('没有成功的后续索引不再访问，补取也有总量限制，连续受限及时止步',async()=>{
  const feeds=Array.from({length:8},(_,i)=>({name:'来源'+i,gnews:String(i)}));
  for(const mode of ['none','recovered','limited']){
    let requests=0;
    const out=await collectNews([{subs:[{feeds}]}],{limit:20,readText:async url=>{
      const id=new URL(url).searchParams.get('q');
      requests++;
      if(requests<8||mode==='none'||(mode==='limited'&&requests>8)) throw Error('HTTP 429');
      return article(id,'https://example.org/item/'+id,new Date().toISOString());
    }});
    assert.equal(requests,mode==='none'?8:mode==='limited'?9:13);
    assert.equal(out[0].subs[0].items.length,mode==='none'?0:mode==='limited'?1:6);
  }
});

test('Reddit 社区检索遇到限流保留先前结果，不继续轮询其余社区',async()=>{
  let calls=0;
  const board=await redditBoard({now,gnewsDelayMs:0,readJSON:unavailable,readText:async()=>{
    if(++calls>1)throw Error('HTTP 429');
    return article('示例 - Reddit','https://news.google.com/rss/articles/id',date);
  }});
  assert.equal(calls,2);
  assert.equal(board.rows.length,1);
  assert.equal(board.rows[0].community,'r/technology');
});
