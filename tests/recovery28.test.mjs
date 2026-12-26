import test from 'node:test';
import assert from 'node:assert/strict';
import {CATEGORIES} from '../config.mjs';
import {natureJournals,natureSources,natureRecord,multidisciplinary} from '../site/nature.js';
import {readFeed,collectNews,journalReader} from '../rss.mjs';
import {renderNews} from '../site/feeds.js';

const feeds=CATEGORIES.flatMap(c=>c.subs.flatMap(s=>s.feeds));
const feed=name=>feeds.find(f=>f.name===name);
const now=Date.parse('2026-12-26T08:00:00Z');
const names=Object.keys(natureSources);
const paper=(code,suffix='00123-x')=>({
  DOI:'10.1038/s'+code+'-026-'+suffix,ISSN:[natureJournals[code].issns[0]],
  type:'journal-article',title:['新研究 '+code], 'published-online':{'date-parts':[[2026,12,8]]}
});
const cross=items=>JSON.stringify({message:{items}});
const pmc=items=>JSON.stringify({resultList:{result:items.map(item=>({
  doi:item.DOI, journalInfo:{journal:{essn:item.ISSN[0]}},
  title:item.title[0], electronicPublicationDate:'2026-12-08'
}))}});
const xml=(url,title='新报道')=>'<item><title>'+title+'</title><link>'+url+'</link><pubDate>2026-12-23T01:23:45Z</pubDate></item>';
const fail=()=>{throw Error('HTTP 503')};
const view={group:'all',sub:'all',filter:'all',read:new Set(),favs:new Set(),expansions:new Set()};
const page=(sources,items,newsSource='')=>renderNews({categories:[{subs:[{id:'one',sources,items}]}]},
  {...view,newsSource},()=>'');

test('六路 Nature 对应 50 刊，另有综合刊补充，两个索引的查询、离线刊表和单刊范围一致',async()=>{
  const allCodes=names.flatMap(name=>natureSources[name].codes);
  assert.equal(names.length,6);
  assert.equal(allCodes.length,50);
  assert.equal(new Set(allCodes).size,50);
  assert.equal(Object.keys(natureJournals).length,52);
  assert.deepEqual(multidisciplinary,[41467,41598]);
  for(const name of names){
    const f=feed(name), codes=natureSources[name].codes;
    const attempts=[f,...f.alternates];
    assert.deepEqual(new Set(attempts.slice(0,2).map(a=>a.format)),new Set(['nature-crossref','nature-pmc']));
    const cr=attempts.find(a=>a.format==='nature-crossref');
    const ep=attempts.find(a=>a.format==='nature-pmc');
    assert.equal(new URL(cr.url).hostname,'api.crossref.org');
    assert.equal(new URL(ep.url).hostname,'www.ebi.ac.uk');
    for(const code of codes) {
      const ids=natureJournals[code].issns;
      assert.ok(new URL(cr.url).searchParams.get('filter').split(',').includes('issn:'+ids[0]));
      for(const id of ids) assert.ok(new URL(ep.url).searchParams.get('query').includes('ISSN:'+id));
    }
    // 每个索引都故意混入全部期刊，检查是否只取配置范围。
    const mixed=[...allCodes,...multidisciplinary].map(code=>paper(code));
    for(const a of [f,f.alternates[0]]){
      const calls=[];
      const r=await readFeed(f,async url=>{
        calls.push(url);
        return url!==a.url?fail():a===cr?cross(mixed):pmc(mixed);
      },now);
      assert.equal(r.report.via,a.via);
      assert.equal(r.report.count,codes.length);
      assert.equal(!!r.report.backup,a!==f);
      assert.equal(calls.length,a===f?1:2);
      assert.deepEqual(new Set(r.items.map(i=>natureRecord(i.url).code)),new Set(codes));
      assert.ok(r.items.every(i=>i.source===name&&i.publishedAt==='2026-12-08'));
    }
  }
});

test('专题内部的刊号和 DOI 也要相互对应，拒收跨刊、纸刊日期和无效记录',async()=>{
  const f=feed('Nature 材料科学');
  const row=paper(41563);
  const result=await readFeed(f,async url=>url!==f.url?fail():cross([
    null, row, row, {...paper(41565),ISSN:row.ISSN}, {...paper(41578),type:'posted-content'},
    {...row,DOI:'https://www.nature.com/articles/s41563-026-00321-1'},
    {...row,DOI:row.DOI+'?track=1'}, {...row,DOI:'10.1038/s41563-026-12356-9','published-online':{'date-parts':[[2026,12,27]]}},
    {...paper(41565),'published-online':null,'published-print':{'date-parts':[[2026,12,1]]}},
    {...paper(41578),'published-online':{'date-parts':[[2026,11,31]]}}
  ]),now);
  assert.equal(result.report.count,1);
  assert.equal(result.items[0].url,'https://www.nature.com/articles/s41563-026-00123-x');
  assert.equal(natureRecord('https://www.nature.com.example.org/articles/s41563-026-00123-x'),null);
});

test('当两个索引都不可用时只接受原站刊物的正式文章，不能拿整个网站代替单刊',async()=>{
  const f=feed('Nature Chemistry'),rss=f.alternates.at(-1).url;
  const target='https://www.nature.com/articles/s41557-026-04234-9';
  const r=await readFeed(f,async u=>u!==rss?fail():xml(target)+
    xml(target.replace('41557','41586'))+xml(target.replace('nature.com','nature.com.evil.test'))+
    xml('https://www.nature.com/nchem/authors'),now);
  assert.equal(r.report.via,'Nature 原站 RSS');
  assert.equal(r.report.backup,true);
  assert.deepEqual(r.items.map(i=>i.url),[target]);
  const none=await readFeed(f,fail,now);
  assert.equal(none.report.count,0);
  assert.equal(none.report.error,'HTTP 503');
});

test('两套期刊索引分别排队，限流时按服务端时间暂停，不影响原站和另一套索引',async()=>{
  let tick=0;
  const calls=[];
  const read=journalReader(async(url,opts)=>{
    calls.push([url,tick]);
    if(url.endsWith('/stop'))throw Object.assign(Error('HTTP 429'),{retryAfter:'120'});
    if(url.includes('crossref.org'))assert.equal(opts.headers.Accept,'application/json');
    return 'ok';
  },{clock:()=>tick,sleep:async ms=>{tick+=ms}});
  const base='https://api.crossref.org/';
  await Promise.all([read(base+'1'),read(base+'2'),read(base+'3')]);
  assert.deepEqual(calls.map(pair=>pair[1]),[0,1100,2200]);
  await assert.rejects(read(base+'stop'),/429/);
  await assert.rejects(read(base+'blocked'),e=>e.journalPause===true);
  assert.equal(await read('https://www.ebi.ac.uk/europepmc/search'),'ok');
  assert.equal(await read('https://example.org/other'),'ok');
  tick+=120000;
  assert.equal(await read(base+'4'),'ok');
  assert.equal(calls.length,7);
});

test('WebKit 缺稿时发布说明需同时满足 Mozilla 正式版日期与 MDN 目录',async()=>{
  const f=feed('WebKit 官方博客'),a=f.alternates.find(a=>a.format==='mdn-firefox');
  const releases=JSON.stringify({'162.0':'2026-12-08','162.1':'2026-12-13','163.0':'2026-12-23','164.0':'2026-12-29','161.0':'2026-10-01','165.0':'2026-12-18'});
  const link=(v,tag='')=>'<a href="/en-US/docs/Mozilla/Firefox/Releases/'+v+'">Firefox '+v+tag+'</a>';
  const index=link(162,' (Stable)')+link(162)+link(163,' (Beta)')+link(164)+link(161)+'<!--'+link(165)+'-->';
  const r=await readFeed(f,async u=>u===a.url?releases:u===a.home?index:fail(),now);
  assert.equal(r.report.name,'MDN 开发者说明');
  assert.equal(r.report.count,1);
  assert.equal(r.items[0].url,a.home+'/162');
  assert.equal(r.items[0].publishedAt,'2026-12-08');
  assert.equal((await readFeed(f,async u=>u===a.url?releases:fail(),now)).report.count,0);
  const html=page([{...r.report,kept:1}],r.items,'MDN 兼容性数据');
  assert.match(html,/改看「MDN 开发者说明」/);
  assert.match(page([{...r.report,kept:1}],r.items),/Firefox 正式版发布日期/);
});

test('游戏替代来源严格区分新闻、攻略和其他网站，保留 VG247 的旧链接',async()=>{
  const f=feed('AUTOMATON 游戏新闻'),alt=f.alternates.find(a=>a.publisher==='rpgsite.net');
  assert.equal(f.url,'https://automaton-media.com/en/feed/');
  const u='https://www.rpgsite.net/news/22004-news';
  const r=await readFeed(f,async url=>url===alt.url?
    xml(u)+xml(u.replace('/news/','/guides/'))+xml(u.replace('rpgsite.net','rpgsite.net.example.org')):fail(),now);
  assert.equal(r.items.length,1);
  assert.equal(r.items[0].source,'RPG Site 游戏新闻');
  assert.equal(r.items[0].url,u);
  assert.match(page([{...r.report,kept:1}],r.items,'VG247'),/改看「RPG Site 游戏新闻」/);
});

test('学科选刊来源卡列出范围，文章显示实际刊名、日期和可复制 DOI',async()=>{
  const f=feed('Nature 化学研究');
  const fresh=new Date().toISOString().slice(0,10).split('-').map(Number);
  const out=await collectNews([{subs:[{feeds:[f]}]}],{limit:4,readText:async()=>cross([
    {...paper(44160),'published-online':{'date-parts':[fresh]}}
  ])});
  const {sources,items}=out[0].subs[0];
  const html=page(sources,items,f.name);
  assert.match(html,/选刊范围 · Nature Synthesis、Nature Catalysis、Nature Chemical Biology/);
  assert.match(html,/<strong>Nature Synthesis<\/strong>/);
  assert.match(html,/data-copy-doi="10.1038\/s44160-026-00123-x"/);
  assert.ok(html.includes('<time datetime="'+items[0].publishedAt+'">'));
  assert.match(html,/https:\/\/api.crossref.org\/works\/10.1038\/s44160-026-00123-x/);
  assert.ok(!page(sources,[{...items[0],url:'https://other.test/article'}]).includes('data-copy-doi'));
});

test('Europe PMC 新收录的文章按 DOI 直达自身题录，不依赖 Crossref 同步进度',()=>{
  const item={source:'Nature 生命科学',title:'新研究',via:'Europe PMC 专题选刊',
    publishedAt:'2026-12-23',url:'https://www.nature.com/articles/s41587-026-03438-0'};
  for(const via of ['Europe PMC 专题选刊','Europe PMC 同刊索引']){
    const html=page([], [{...item,via}]);
    const link=html.match(/href="(https:\/\/www\.ebi\.ac\.uk[^"]+)"/)?.[1];
    assert.ok(link);
    const url=new URL(link.replaceAll('&amp;','&'));
    assert.equal(url.pathname,'/europepmc/webservices/rest/search');
    assert.equal(url.searchParams.get('query'),'DOI:"10.1038/s41587-026-03438-0"');
    assert.equal(url.searchParams.get('pageSize'),'1');
    assert.match(html,/Europe PMC 题录/);
    assert.doesNotMatch(html,/api\.crossref\.org/);
  }
  assert.match(page([],[{...item,via:'Crossref 专题选刊'}]),/api\.crossref\.org\/works\/10\.1038\/s41587-026-03438-0/);
});
