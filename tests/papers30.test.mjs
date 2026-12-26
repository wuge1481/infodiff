import test from 'node:test';
import assert from 'node:assert/strict';
import {CATEGORIES} from '../config.mjs';
import {fetchTopics,topicItems,topicQuery,fillJournals,makePapers,validPapers} from '../papers.mjs';
import {natureSources,natureRecord,natureJournals} from '../site/nature.js';
import {natureFeed} from '../news-channels.mjs';
import {paperState,newsPapers,renderPapers} from '../site/paper-library.js';
import {chooseArticles,journalReader,readFeed} from '../rss.mjs';

const date='2026-12-26',now=Date.parse(date+'T09:00Z'),DAY=86400000;
const life='Nature 生命科学',chem='Nature 化学研究',materials='Nature 材料科学';
const work=(id=11,code=41467)=>({
  id:'https://openalex.org/W12345',doi:`https://doi.org/10.1038/s${code}-026-11111-x`,
  title:'New &amp; old',type:'article',is_retracted:false,is_paratext:false,publication_date:'2026-12-22',
  primary_topic:{field:{id:`https://openalex.org/fields/${id}`},display_name:'Topic of interest'},
  primary_location:{source:{issn:natureJournals[code].issns}}
});
const parse=(items,name=life)=>topicItems(name,{results:items},now);
const one=(code=41592,suffix='21111-x',source=life)=>({
  title:'Example '+code+' '+suffix,url:'https://www.nature.com/articles/s'+code+'-026-'+suffix,
  publishedAt:'2026-12-09',source,via:'Europe PMC 专题选刊'
});
const layout=(data,parts=[],query='',options={})=>renderPapers(data,{papers:paperState(parts),filter:'all',read:new Set(),favs:new Set(),query,...options},()=>'<p>没有记录</p>');
function sample() {
  return makePapers(new Map([[life,[one(),one(),one(41587)]],[chem,[{...one(42004,'31111-0',chem),via:'Crossref 专题选刊'}]]]),
    new Map([[life,parse([work()])],[chem,parse([work(16,41598)],chem)]]),null,now);
}
test('跨刊仅接受配置内主学科、期刊、DOI 与刊号一致的真实文章标记，排除撤稿与辅助内容',()=>{
  const ok=work(),bad=[
    {...ok,type:'review'},{...ok,is_retracted:true},{...ok,is_retracted:undefined},{...ok,is_paratext:true},
    {...ok,publication_date:'2026-02-30'},{...ok,publication_date:'2025-12-01'},{...ok,publication_date:'2026-12-28'},
    {...ok,id:'https://openalex.org.example/W1'},{...ok,doi:ok.doi+'?test'},{...ok,title:null},
    {...ok,doi:ok.doi.replace('41467','41598')},work(11,41592),work(25),work(15)
  ];
  assert.deepEqual(parse(bad),[]);
  const records=parse([...bad,ok,ok]);
  assert.equal(records.length,1);
  assert.equal(records[0].title,'New & old');
  assert.equal(records[0].record,ok.id);
  assert.equal(records[0].topic,ok.primary_topic.display_name);
  assert.equal(parse([work(25)],materials).length,1);
  assert.equal(parse([work(15)],chem).length,1);
  assert.equal(parse([ok],'Nature').length,0);
  for(const name of [life,materials,chem]) {
    const url=new URL(topicQuery(name));
    assert.equal(url.hostname,'api.openalex.org');
    const filter=url.searchParams.get('filter');
    assert.ok(filter.includes('2041-1723|2045-2322'));
    assert.ok(filter.includes('primary_topic.field.id:'+natureSources[name].fields.join('|')));
    assert.ok(!url.searchParams.get('select').includes('abstract'));
  }
});
test('跨刊部分失败只影响相应学科，真实空结果与损坏页面不同',async()=>{
  const alerts=[];
  const map=await fetchTopics(async url=>{
    if(url===topicQuery(life))return JSON.stringify({results:[work()]});
    if(url===topicQuery(chem))return JSON.stringify({meta:{count:0},results:[]});
    return '<html/>';
  },m=>alerts.push(m),now);
  assert.equal(map.get(life).length,1);
  assert.deepEqual(map.get(chem),[]);
  assert.ok(!map.has(materials));
  assert.equal(alerts.length,1);
});
test('缺刊补查仅查询未覆盖的 ISSN，遵守与新闻共用的限流暂停',async()=>{
  const source=new Map([[life,[one()]]]);
  const calls=[];
  const api=journalReader(async url=>{
    calls.push(url);
    return JSON.stringify({message:{items:[41592,41587].map(c=>({
      DOI:'10.1038/s'+c+'-026-10001-1',type:'journal-article',ISSN:natureJournals[c].issns,
      title:['Paper '+c],'published-online':{'date-parts':[[2026,12,12]]}
    }))}});
  });
  await fillJournals(source,api,()=>{},now);
  assert.equal(calls.length,1);
  const filter=new URL(calls[0]).searchParams.get('filter');
  assert.ok(!filter.includes(natureJournals[41592].issns[0]));
  assert.ok(filter.includes(natureJournals[41587].issns[0]));
  assert.deepEqual(source.get(life).map(r=>natureRecord(r.url).code),[41592,41587]);
  let count=0;
  const limited=journalReader(async()=>{count++;throw Object.assign(new Error('HTTP 429'),{retryAfter:'120'})},{clock:()=>now});
  await assert.rejects(limited(natureFeed(chem).url));
  await fillJournals(source,limited,()=>{},now);
  assert.equal(count,1);
});
test('专题新闻四个位置优先不同期刊，论文库保留全部候选，按 DOI 去重',()=>{
  const items=[one(),one(41592,'12345-a'),one(41592,'12346-a'),one(41587),one(41588),one(41590)];
  const picked=chooseArticles([{items}],18);
  assert.equal(picked.length,4);
  assert.equal(new Set(picked.map(it=>natureRecord(it.url).code)).size,4);
  assert.equal(items.length,6);
  const papers=makePapers(new Map([[life,items]]),new Map(),null,now);
  assert.equal(papers.items.length,6);
  assert.ok(validPapers(papers));
  const d=sample();
  assert.equal(d.items.length,5);
  assert.equal(d.status.length,9);
  assert.equal(d.items[0].publishedAt,'2026-12-22');
  assert.ok(validPapers(d));
});
test('各路单独沿用，不能为旧题录续期或混入过期与非原站链接',()=>{
  const before=sample();
  const now2=now+2*DAY;
  const map=new Map([[life,[]]]);
  const partial=makePapers(map,new Map(),before,now2);
  assert.ok(validPapers(partial));
  assert.ok(!partial.items.some(r=>r.via==='Europe PMC 专题选刊'));
  const saved=partial.status.find(s=>s.name===life&&s.cross);
  assert.equal(saved.updatedAt,before.updatedAt);
  assert.equal(saved.stale,true);
  assert.ok(partial.items.every(r=>r.stale));
  assert.equal(makePapers(new Map(),new Map(),partial,now+31*DAY).items.length,0);
  for(const corrupt of [
    p=>p.items.push(p.items[0]),p=>p.items[0].url='https://example.com',p=>p.status.pop(),
    p=>p.items[0].record='https://invalid.example/',p=>p.items[0].source=materials,
    p=>p.items[0].publishedAt='2026-12-32',p=>p.items[0].stale=true,
    p=>p.status[0].count+=1,p=>p.items.at(-1).via='Unknown'
  ]){
    const copy=structuredClone(before);
    corrupt(copy);assert.equal(validPapers(copy),false);
  }
  assert.equal(validPapers(null),false);
});
test('论文库可按主题、DOI、时间和阅读状态检索，兼容仅有分类新闻的历史快照',()=>{
  const d=sample(),url=one().url;
  const html=layout(d,['life','41592']);
  assert.match(html,/Nature Methods/);
  assert.equal((html.match(/class="news-item/g)||[]).length,1);
  assert.match(html,/复制 DOI/);
  assert.match(layout(d,['cross'],'Topic of interest'),/OpenAlex 题录/);
  assert.match(layout(d,['life'],'10.1038/s41592-026-21111-x'),/Europe PMC 题录/);
  assert.match(layout(d,[],'',{filter:'favs',favs:new Set([url])}),/全部 · 1 条/);
  assert.match(layout(d,['life','41592'],'',{filter:'unread',read:new Set([url])}),/没有记录/);
  assert.match(layout(d,[],'',{papers:{...paperState(),days:7}}),/全部 · 2 条/);
  assert.equal(paperState(['life','41563']).code,0);
  assert.equal(paperState(['__proto__']).key,'all');
  const news={updatedAt:d.updatedAt,categories:[{subs:[{items:[one(),one(),{title:'Other',url:'https://example.org'}]}]}]};
  const old=newsPapers(news);
  assert.equal(old.items.length,1);
  assert.match(layout(old),/分类新闻中的论文精选/);
  const bad=structuredClone(d);
  bad.items[0].title='<img>';
  bad.items[0].topic='<script>';
  assert.doesNotMatch(layout(bad),/<img>|<script>/);
});
test('新入口直接访问发布方 RSS，不再请求两条停更订阅',async()=>{
  const feeds=CATEGORIES.flatMap(g=>g.subs.flatMap(s=>s.feeds));
  assert.ok(!feeds.some(f=>['VG247','MDN 博客'].includes(f.name)));
  for(const [name,url] of [['WebKit 官方博客','https://webkit.org/blog/123/test/'],['AUTOMATON 游戏新闻','https://automaton-media.com/en/news/abc/']]) {
    const feed=feeds.find(f=>f.name===name);
    const calls=[];
    const result=await readFeed(feed,async u=>{
      calls.push(u);
      return [url,url.replace('/blog/','/old/').replace('/news/','/guides/'),'https://invalid.example/blog/123/test/'].map((href,i)=>
        '<item><title>Fresh '+i+'</title><link>'+href+'</link><pubDate>2026-12-26T01:23:00Z</pubDate></item>').join('');
    },now);
    assert.deepEqual(calls,[feed.url]);
    assert.deepEqual(result.items.map(r=>r.url),[url]);
    assert.ok(!result.report.backup);
  }
});
