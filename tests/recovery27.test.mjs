import test from 'node:test';
import assert from 'node:assert/strict';
import {CATEGORIES} from '../config.mjs';
import {readFeed,collectNews} from '../rss.mjs';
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

test('Nature 第二索引只用完整在线出版日，不使用跨刊结果、期号或检索时刻',async()=>{
  const f=feed('Nature 药物发现');
  const row={ISSN:['1474-1784'],type:'journal-article',title:['题名'],DOI:'10.1038/s41573-026-00125-x','published-online':{'date-parts':[[2026,12,12]]}};
  const payload=JSON.stringify({message:{items:[null,row,
    {...row,ISSN:['1234-7777'],DOI:'10.1038/s41573-026-00123-x'},
    {...row,DOI:'10.1038/s41573-026-00124-x','published-online':{'date-parts':[[2026,12]]}},
    {...row,DOI:'10.1038/s41573-026-00126-x','published-online':null}]}});
  const out=await readFeed(f,async url=>url===f.alternates[1].url?payload:'<html>Unavailable</html>',now);
  assert.equal(out.items.length,1);
  assert.equal(out.items[0].publishedAt,'2026-12-12');
  assert.match(out.report.via,/Crossref/);
  assert.ok(out.report.backup);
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

test('MDN 博客未更新时取兼容数据正式发行版，排除 next、草稿、错误仓库、改版旧记录',async()=>{
  const f=feed('MDN 博客');
  const releases=[release,{...release,tag_name:'next',prerelease:true},{...release,draft:true,tag_name:'v8.1.15',html_url:release.html_url.replace(/14$/,'15')},
    {...release,tag_name:'v8.1.13',html_url:'https://github.com/other/mdn/releases/tag/v8.1.13'},
    {...release,tag_name:'v8.1.12',html_url:release.html_url.replace(/14$/,'12'),published_at:'2026-03-03T08:00:00Z',updated_at:date}];
  const r=await readFeed(f,async u=>u===f.url?old('developer.mozilla.org'):JSON.stringify(releases),now);
  assert.equal(r.report.count,1);
  assert.match(r.report.error,/MDN 博客.*2026-06-02/);
  assert.equal(r.report.name,'MDN 兼容性数据');
  assert.equal(r.items[0].source,r.report.name);
  assert.equal(r.items[0].url,release.html_url);
  const restored=await readFeed(f,async u=>u===f.url?article('原站新文','https://developer.mozilla.org/en-US/blog/new/'):unavailable(),now);
  assert.equal(restored.report.name,'MDN 博客');
  assert.equal(restored.report.backup,undefined);
});

test('MDN 仓库发布不可用时，仅接受 npm 原包仍存在的稳定版本及各自发布时间',async()=>{
  const f=feed('MDN 博客'),name='@mdn/browser-compat-data';
  const registry={name,versions:{'8.1.14':{name},'8.1.15-beta':{name},'8.1.13':{name:'other'}},
    time:{created:date,modified:date,'8.1.14':date,'8.1.15-beta':date,'8.1.13':date,'8.1.12':date}};
  const load=async data=>readFeed(f,async u=>u===f.alternates[1].url?JSON.stringify(data):unavailable(),now);
  const r=await load(registry);
  assert.equal(r.items.length,1);
  assert.equal(r.items[0].url,'https://www.npmjs.com/package/@mdn/browser-compat-data/v/8.1.14');
  assert.equal(r.items[0].source,'MDN 兼容性数据');
  assert.equal((await load({...registry,name:'other'})).items.length,0);
});

test('VG247 更新暂停时选用 AUTOMATON，排除非游戏频道和重复链接',async()=>{
  const f=feed('VG247');
  const story=article('新游戏','https://automaton-media.com/en/news/sample');
  const r=await readFeed(f,async url=>url===f.url?old('www.vg247.com'):
    story+story+article('非游戏','https://automaton-media.com/en/nongaming-news/example'),now);
  assert.equal(r.report.name,'AUTOMATON 游戏新闻');
  assert.equal(r.report.count,1);
  assert.equal(r.items[0].source,r.report.name);
  assert.match(r.report.error,/VG247/);
});

test('VG247 订阅无近期稿时 VGC 署名独立，原订阅恢复后优先用回，双路断开不假报',async()=>{
  const f=feed('VG247');
  const recent=article('行业报道','https://www.videogameschronicle.com/news/example/');
  const r=await readFeed(f,async u=>u===f.url?old('www.vg247.com'):recent+article('错误域名','https://videogameschronicle.com.test/a'),now);
  assert.equal(r.items.length,1);
  assert.match(r.report.error,/VG247.*2026-06-02/);
  assert.equal(r.items[0].source,'VGC 游戏报道');
  assert.equal(r.report.name,r.items[0].source);
  assert.equal(r.report.backup,true);
  const direct=await readFeed(f,async()=>article('原站回归','https://www.vg247.com/article'),now);
  assert.equal(direct.items[0].source,'VG247');
  assert.equal(direct.report.backup,undefined);
  const empty=await readFeed(f,async u=>u===f.url?old('www.vg247.com'):unavailable(),now);
  assert.equal(empty.report.count,0);
  assert.equal(empty.report.name,'VG247');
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
  const f=feed('VG247');
  const categories=await collectNews([{id:'cat',name:'新闻',subs:[{id:'games',name:'游戏',feeds:[f]}]}],{
    limit:18,readText:async u=>u===f.url?article('旧新闻','https://www.vg247.com/article','2001-01-01'):
      article('新报道','https://www.videogameschronicle.com/news/article/',new Date(Date.now()-3600000).toISOString())
  });
  const sub=categories[0].subs[0];
  assert.equal(sub.sources[0].kept,1);
  const data={categories};
  const html=renderNews(data,state,()=>'-');
  assert.match(html,/data-find-feed/);
  assert.match(html,/备用 1/);
  assert.match(html,/VG247 · 最新有效日期 2001-01-01/);
  assert.match(html,/data-feed-state="alternate"/);
  assert.match(html,/新报道/);
  const legacy=renderNews(data,{...state,newsSource:'VG247'},()=>'-');
  assert.match(legacy,/改看「VGC 游戏报道」/);
  assert.doesNotMatch(legacy,/class="news-item/);
  sub.sources[0].error='<img src=x onerror=bad()>';
  assert.doesNotMatch(renderNews(data,state,()=>'-'),/<img src=x/);
});
