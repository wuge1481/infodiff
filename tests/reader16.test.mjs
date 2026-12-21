import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,writeFileSync,mkdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {aligned,locate,outside,cluster,entries,diff} from '../site/signals.js';
import {cleanBook,hitFollow,buildExport,parseExport,feedUrl} from '../site/reader-store.js';
import {anniversaries,health,buildExtras} from '../extras.mjs';

const news={categories:[{id:'a',subs:[{id:'b',name:'技术',items:[
  {title:'中国空间站完成首次交会对接试验',source:'新闻甲',url:'https://one.example/article'},
  {title:'中国空间站完成首次交会对接试验',source:'转载乙',url:'https://two.example/article'},
  {title:'北京开源大会启动报名',source:'社群',url:'https://example.org/b'},
  {title:'无效条目',source:'未知',url:'javascript:test'}
]}]}]};
const hot={platforms:[{id:'c',name:'社区榜',items:[
  {title:'中国空间站完成首次交会对接试验，更多细节',rank:3,url:'https://board.example/1'},
  {title:'美国和日本科研团队完成观测',rank:5,url:'https://board.example/2'}
]}]};
test('报道按来源展示，清理跟踪参数、相同标题和热搜不添加独立域名证据',()=>{
  const d={news,hot,digest:{items:[{topic:'中国空间站完成首次交会对接试验',sources:[
    {title:'同一条',url:'https://one.example/article?utm_source=feed'},
    {title:'来自机构',source:'NASA',url:'https://www.nasa.gov/1'}
  ]}]}};
  const rows=entries(d);
  assert.equal(rows.length,5);
  const [g]=cluster(d);
  assert.equal(g.items.length,4);
  assert.equal(g.channels,4);
  assert.equal(g.repeated,1);
  assert.equal(g.domains,1);
  assert.equal(g.items.filter(i=>i.kind==='榜单讨论').length,1);
  assert.ok(!aligned('美国和日本科研团队完成观测','北京开源大会启动报名'));
});
test('按快照判断新增、改题与升降，不把沿用条目算作新内容',()=>{
  const rows=entries({news,hot});
  const prev=diff(rows);
  const next=diff([...rows.slice(0,-1),{...rows.at(-1),rank:1},{id:'new',title:'新稿'},{id:'old',title:'过期',stale:true}],prev);
  assert.deepEqual(next.added.map(x=>x.id),['new']);
  assert.equal(next.moved[0].was,5);
  assert.equal(diff([{...rows[0],title:'更正'}],prev).changed.length,1);
  assert.deepEqual(diff(rows,prev).added,[]);
});
test('地名可跨区，视野之外排除已读和已关注，最多保留各栏目一条',()=>{
  const rows=entries({news,hot});
  const mapped=locate(rows);
  for(const k of ['美国','日本'])assert.equal(mapped.find(x=>x.name===k).items.length,1);
  const pick=outside(rows,new Set([rows[0].url]),['空间站']);
  assert.equal(pick.items.length,2);
  assert.equal(pick.items[0].source,'社区榜');
  assert.equal(hitFollow(rows[2],'北京 开源'),true);
});
test('只备份白名单字段、限制本机订阅、拒绝不可直接打开的链接',()=>{
  for(const link of ['http://rss.example.org','https://x:y@rss.example.org/', 'https://localhost/','https://10.0.0.1/','https://x.example.org/?token=oops','data:text/plain,demo']){
    assert.equal(feedUrl(link),'');
  }
  const a={url:'https://example.org/',title:'文章',note:'资料',extra:'private'};
  const book=cleanBook({follows:['a','a'],saved:[a,a,{url:'javascript:test',title:'恶意'}],vault:'private',feeds:[{url:'https://feed.example.org',rows:[a]}]});
  assert.equal(book.saved.length,1);
  assert.equal(book.follows.length,1);
  const data=buildExport(book,new Set([a.url]),new Set(),['today']);
  assert.doesNotMatch(data,/private/);assert.equal(parseExport(data).book.saved[0].note,'资料');
  assert.throws(()=>parseExport('{"version":1}'));
});
test('来源失效立即提示，数量下降等到足量样本，重复运行不累计',()=>{
  const prev=[9,8,7].map(i=>({at:String(i),counts:{abc:i}}));
  const h=health([{key:'abc',count:2},{key:'other',count:0}],prev,'10');
  assert.deepEqual(h.status.map(x=>x.reason),['数量下降','无条目']);
  assert.equal(health([],h.history,'10').history.length,4);
  assert.equal(health([{key:'abc',count:2}],prev.slice(1),'3').status[0].reason,'');
});
test('历史今天保留来源与原始日期，断网时不伪装当日事件，错日归档不进入索引',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'journal-'));
  t.after(()=>rmSync(dir,{force:true,recursive:true}));
  mkdirSync(join(dir,'data'));mkdirSync(join(dir,'history','2026-02-01'),{recursive:true});
  const write=(name,value)=>writeFileSync(join(dir,name+'.json'),JSON.stringify(value));
  write('history/index',{dates:['2026-02-01','../']});
  write('history/2026-02-01/daily',{date:'2026-01-30',items:[{topic:'旧'}]});
  write('data/meta',{updatedAt:'2026-02-01T17:00:00Z'});
  const input={events:[{year:1920,text:'测试',pages:[{content_urls:{desktop:{page:'https://other.invalid'}}}]}]};
  assert.equal(anniversaries(input,'zh')[0].url,'');
  const first=await buildExtras(dir,async()=>Response.json(input));
  assert.equal(first.past.length,0);
  assert.equal(first.today.day,'2026-02-02');
  write('data/meta',{updatedAt:'2026-02-03T04:00:00Z'});
  const next=await buildExtras(dir,async()=>{throw Error('offline')});
  assert.equal(next.today.day,'2026-02-02');assert.equal(next.day,'2026-02-03');
  assert.equal(JSON.parse(readFileSync(join(dir,'data','journal.json'))).calendar.length,1);
});
