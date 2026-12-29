import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as src from '../hardware-sources.mjs';
import * as update from '../hardware-update.mjs';
import * as h from '../site/hardware-core.js';
import * as b from '../site/hardware-build.js';
import * as live from '../site/hardware-live.js';
import {route,quoteSummary} from '../site/hardware.js';
import {chart,method,detail} from '../site/hardware-view.js';
import {compactOrder,sectionFor,hubGroups} from '../site/hubs.js';

const day='2026-12-07',at=day+'T09:00:00.000Z',now=Date.parse(at),yesterday='2026-12-06';
const row=(kind,n,price,attrs={},extra={})=>({kind,id:kind+'-'+String(n).padStart(10,'0'),name:kind+' '+n,brand:'厂商甲',
  source:'channel',attrs,price,date:day,quotes:[[day,price]],seen:at,...extra});
const gpu=(n,p,attrs={},extra={})=>row('gpu',n,p,attrs,extra);
const zol=(n,p,sku='12345678')=>gpu(n,p,{vram:16},{id:'z'+n,source:'zol',catalog:'vga',
  jd:{sku,price:p+50,quotes:[[day,p+50]]}});
const mark=(name,scores,rank=1)=>({kind:'gpu',name,brand:'甲',date:day,launch:'2024-01-01',scores,rank,
  changes:[[day,scores.overall||null,scores.rasterization||null,rank]]});
const data=()=>({
  version:1,updatedAt:at,feeds:{channel:{status:'ok',attempt:at,okAt:at,day}},
  marks:{'gpu/alpha':mark('Alpha',{overall:80,rasterization:80},5),'gpu/beta':mark('Beta',{overall:59,rasterization:60},9),
    'gpu/zeta':mark('Zeta',{overall:88,rasterization:90},3)},
  items:[gpu(1,5000,{vram:16},{score:'gpu/alpha'}),gpu(2,4000,{vram:16},{score:'gpu/alpha'}),
    gpu(3,2000,{vram:8},{score:'gpu/beta'}),gpu(4,1,{vram:8},{score:'gpu/zeta',inactive:true})]
});
const keys=Object.keys(h.names);
const scoreHead='rank,name,brand,url,inno_score,score_rasterization,release_date\n';
const record='1,"GeForce RTX 5060 Ti 16GB",NVIDIA,https://innoreviews.com/gpu/ti,78.4,76,2025-06-01';
test('16 个硬件类与公开目录、原有置顶、访客入口保持一致',()=>{
  assert.equal(keys.length,16);
  assert.deepEqual(Object.keys(src.listings).sort(),keys.slice().sort());
  assert.deepEqual(Object.keys(h.metrics).sort(),keys.slice().sort());
  assert.equal(new Set(h.groups.flatMap(g=>g[1])).size,16);
  for(const list of Object.values(h.metrics))for(const metric of list)assert.ok(h.metricInfo[metric]?.[0]);
  assert.ok(hubGroups.rankings.flatMap(g=>g[2]).some(r=>r[0]==='hardware'));
  assert.ok(hubGroups.tools.flatMap(g=>g[2]).some(r=>r[0]==='hardware/build'));
  assert.equal(sectionFor('hardware'),'rankings');
  assert.deepEqual(compactOrder([['digest'],['anime'],['airank']],['anime','airank']),['digest','anime','airank','news','rankings','tools','desk']);
  assert.equal(sectionFor('news'),'news');
});
test('本地日期按北京时间，异常或未来日期不作为有效报价',()=>{
  assert.equal(h.localDay(Date.parse('2026-12-06T16:00:00Z')),day);
  assert.equal(h.available(gpu(2,300),day),true);
  assert.equal(h.available(gpu(2,300),yesterday),false);
  assert.equal(h.available(gpu(2,300),'2026-12-10'),true);
  assert.equal(h.available(gpu(2,300),'2026-12-11'),false);
  assert.equal(src.validDay('2026-02-29'),false);
  assert.equal(src.validDay('2024-02-29'),true);
});
test('单价中位基准排除当天和过早记录，±5% 边界精确，少于三天不定性',()=>{
  const q=[['2026-11-06',5],['2026-11-07',100],['2026-11-28',200],[yesterday,60]];
  for(const [value,label] of [[95,'折价'],[96,'平价'],[104.5,'平价'],[105,'溢价']]){
    const x=h.priceStats([...q,[day,value]]);
    assert.equal(x.label,label);
    assert.equal(x.reference,100);
    assert.equal(x.samples,3);
    assert.equal(x.delta,value-60);
  }
  assert.equal(h.priceStats([...q.slice(2),[day,9]]).reference,null);
  assert.equal(h.median([1,3,7,2]),2.5);
  assert.equal(h.median([]),null);
});
test('固定篮子只对相同商品按价格比统计，不跨天拼接、混入新品或重复补值',()=>{
  const d='2026-12-05';
  const input=[gpu(11,200,{}, {quotes:[[d,100],[yesterday,190],[day,200]]}),
    gpu(12,50,{}, {quotes:[[d,100],[day,50]]}),gpu(13,100,{}, {quotes:[[d,100],[day,100]]}),
    gpu(14,1),gpu(15,999,{},{inactive:true})];
  const r=h.marketIndex(input,30);
  assert.equal(r.members.length,3);assert.deepEqual(r.points,[[d,100],[day,100]]);
  assert.deepEqual(h.marketIndex(input.slice(0,2)).points,[]);
  assert.equal(h.marketIndex(input,2).pct,null);
  input[0].quotes.at(-1)[1]=400;
  assert.ok(Math.abs(h.marketIndex(input,30).pct-(Math.cbrt(2)-1)*100)<1e-6);
  assert.equal(h.marketIndex(input,30,day,'median').pct,0);
});
test('性能按分项，性价比按每百元。相同芯片最低同源价，失效与无报价不进价格榜',()=>{
  const d=data(),opts={kind:'gpu',day};
  assert.deepEqual(h.rank(d,opts).map(x=>x.name),['Zeta','Alpha','Beta']);
  const value=h.rank(d,{...opts,mode:'value'});
  assert.deepEqual(value.map(x=>x.value),[3,2]);
  assert.equal(value[1].offer.price,4000);
  assert.equal(value[1].offers.length,2);
  assert.deepEqual(h.rank(d,{...opts,mode:'value',floor:'70'}).map(x=>x.name),['Alpha']);
  assert.deepEqual(h.rank(d,{...opts,metric:'rank'}).map(x=>x.val),[3,5,9]);
  assert.equal(h.rank(d,{...opts,metric:'rank',mode:'value'}).length,0);
  assert.equal(h.rank(d,{...opts,year:'2025'}).length,0);
  assert.equal(h.rank(d,{...opts,limit:3000})[0].name,'Beta');
  assert.equal(h.rank(d,{...opts,mode:'value',day:'2026-12-11'}).length,0);
  assert.equal(h.rank(d,{...opts,query:'Ａｌｐｈａ'}).length,1);
});
test('规格用固定分母，逆向指标、口碑人数和同分名次可复核',()=>{
  const d={items:[row('ram',1,60,{latency:12},{votes:4,rating:9}),row('ram',2,130,{latency:9},{votes:10,rating:9}),
    row('ram',3,75,{latency:12},{votes:19,rating:8.2})],marks:{}};
  const opts={kind:'ram',metric:'latency',day};
  const r=h.rank(d,opts);
  assert.deepEqual(r.map(x=>x.position),[1,2,2]);
  assert.deepEqual(r.map(x=>x.score),[100,75,75]);
  assert.equal(h.rank(d,{...opts,limit:65})[0].score,75);
  const votes=h.rank(d,{...opts,metric:'rating'});
  assert.deepEqual(votes.map(x=>x.score),[90,82]);
});
test('选取其他来源仅作提示，原报价源不混入，京东卡片使用独立时序',()=>{
  const d=data();const item={...zol(13579,3999),score:'gpu/zeta'};
  d.items.push(item);
  assert.equal(h.otherQuote(d,'gpu','gpu/zeta','channel',day).source,'zol');
  assert.equal(h.otherQuote(d,'gpu','gpu/zeta','zol',day).source,'jd');
  assert.equal(h.rank(d,{kind:'gpu',day})[0].offer,undefined);
  assert.equal(h.rank(d,{kind:'gpu',day,market:'jd'})[0].offer.price,4049);
  assert.equal(h.marketSummary(d,'gpu','jd',30,day).offers.length,1);
  assert.equal(h.sourceOf(h.marketRow(item,'jd')),'https://item.jd.com/12345678.html');
});
test('硬件路由只接受已知模式与指标，切换时纠正无样本的报价渠道',()=>{
  const d=data();
  assert.deepEqual(route('#hardware/__proto__/constructor/bad/test',d),
    {mode:'performance',kind:'gpu',metric:'rasterization',market:'channel'});
  assert.equal(route('#hardware/value/gpu/channel/rank',d).metric,'rasterization');
  assert.equal(route('#hardware/market',d).kind,'all');
  assert.equal(route('#hardware/performance/gpu/jd/vram',d).market,'channel');
  assert.equal(route('#hardware/build',d).mode,'build');
});
test('CSV 仅接收同一站点与同品类的公开评分和名次，不编造空白或未来数据',()=>{
  const csv=scoreHead+[record,record.replace('/gpu/ti','/phones/ti'),record.replace('reviews.com','reviews.invalid'),
    record.replace('/gpu/ti','/gpu/two').replace('2025-06-01','2027-02-01')].join('\r\n');
  const marks=src.parseScores(csv,'gpu',day);
  assert.equal(marks.size,1);
  assert.deepEqual(marks.get('gpu/ti').scores,{overall:78.4,rasterization:76});
  assert.equal(src.parseScores(csv,'gpu',day,true).get('gpu/ti'),1);
  assert.throws(()=>src.parseScores('rank,brand\n1,X','gpu',day));
  assert.throws(()=>src.parseScores(scoreHead+'"unterminated','gpu',day));
  assert.equal(h.scoreURL('gpu/test?id=1'),'');
});
test('同名芯片不擅自匹配不同显存、移动版、D 特供版或重名产品',()=>{
  const marks={'gpu/ti8':mark('GeForce RTX 5060 Ti 8GB',{}),'gpu/ti16':mark('NVIDIA GeForce RTX 5060 Ti 16GB',{}),
    'gpu/plain':mark('GeForce RTX 5060',{}),'gpu/g3070':mark('GeForce RTX 3070',{}),
    'gpu/g5090':mark('GeForce RTX 5090 D',{})};
  const records=['RTX5060Ti-O8G','RTX 5060 Ti 16GB Gaming','RTX5060Ti','RTX5060 8G','RTX 5060 Laptop',
    'RTX3070 16G','RTX 5090 D v2 24GB','RTX3070 8G','RTX 5090 D 32G','RTX 5060 SUPER','RTX 5060 Ti SUPER'].map(name=>({name,kind:'gpu'}));
  src.matchScores(records,marks);
  assert.deepEqual(records.map(x=>x.score||'-'),['gpu/ti8','gpu/ti16','-','gpu/plain','-','-','-','gpu/g3070','gpu/g5090','-','-']);
  src.matchScores(records,{...marks,'gpu/dup':marks['gpu/plain']});
  assert.equal(records[3].score,undefined);
});
test('处理器、手机、笔记本的芯片和整机是独立口径',()=>{
  const marks={'desktop-cpu/i5':{kind:'cpu',name:'Intel Core i5-14600K'},
    'cpu/i5':{kind:'mobile',name:'Intel Core i5-13420H'},
    'phones/x':{kind:'phone',brand:'Xiaomi',name:'Xiaomi 15 Pro'},
    'laptops/m4':{kind:'laptop',name:'Apple MacBook Air 13 (M4)'}};
  const a=[{kind:'cpu',name:'I5-14600KF'},{kind:'cpu',name:'I5-14600K'},
    {kind:'laptop',name:'品牌 I5-13420H 16G 512G'},{kind:'phone',name:'15 Pro 12+256G',brand:'小米'},
    {kind:'phone',name:'15 12+256G',brand:'小米'},{kind:'laptop',name:'MacBook Air 15 (M4)'}];
  src.matchScores(a,marks);
  assert.equal(a[0].score,undefined);assert.equal(a[1].score,'desktop-cpu/i5');
  assert.equal(a[2].score,undefined);assert.equal(a[2].chip,'cpu/i5');
  assert.equal(a[3].score,'phones/x');assert.equal(a[4].score,undefined);assert.equal(a[5].score,undefined);
});
test('公开参数解析能区分整套内存、多个内存代际及不同设备的计量单位',()=>{
  assert.deepEqual(src.attributes('cpu','i5 12600KF','',{'核心数量':'十核心','线程数量':'十六线程','内存类型':'DDR5 4800，DDR4 3200','插槽类型':'LGA 1700'}),
    {socket:'LGA1700',cores:10,threads:16,noGraphics:true,ddr:['DDR5','DDR4']});
  const a=src.attributes('ram','超频 16G*2 DDR5','DDR5 6000 / CL30 / 16G');
  assert.equal(a.gb,32);assert.equal(a.modules,2);assert.equal(a.latency,10);
  assert.equal(src.attributes('ram','64GB（2×32GB）DDR5 6000').gb,64);
  assert.equal(src.attributes('ram','32G6000','DDR5 6000').gb,32);
  assert.equal(src.attributes('gpu','GPU','',{'产品尺寸':'（不带挡片）243.5×119.75×45.5mm'}).length,243.5);
  assert.equal(src.attributes('pad','一','',{'尺寸厚度':'900x400x4mm'}).area,3600);
  assert.equal(src.attributes('pad','多款','',{'尺寸厚度':'290-900×240-420×3-4mm'}).area,undefined);
  assert.equal(src.attributes('monitor','屏幕','',{'刷新率':'165Hz','最佳分辨率':'2560×1440'}).pixels,3.69);
  assert.equal(src.attributes('headset','耳机','',{'续航时间':'24小时（配合充电仓使用）'}).hours,undefined);
});
test('公共报价去掉二手、定金和重复项，归档按明示日期去重，不外推昨日价',()=>{
  const item={i:'cpu-1234567890',c:'cpu',p:1200,b:'甲',n:'i5-14600K',s:'14核20线程',so:'LGA1700'};
  const parsed=src.parseChannel(JSON.stringify([item,item,{...item,i:'cpu-0000000002',n:'二手'},{...item,i:'cpu-0000000003',n:'定金'}]),'数据更新于 '+day);
  assert.equal(parsed.rows.length,1);
  assert.throws(()=>src.parseChannel('[]','unknown'));
  const page='/p/'+item.i+'.html data-d="2026-12-06" data-p="1,190" data-d="2026-12-06" data-p="1195" data-d="2026-12-08" data-p="1100"';
  assert.deepEqual(src.priceHistory(page,item.i,day),[[yesterday,1195]]);
  assert.deepEqual(src.priceHistory(page,'gpu-0000000001',day),[]);
});
test('商户跳转只提取同一张卡片内有效的商品号和金额，不保留推广参数',()=>{
  const card=(url,price)=>'<div class="item-b2cprice"><a href="'+url+'">￥'+price+'</a></div>';
  assert.deepEqual(src.merchantOffer(card('https://item.jd.com/123456789.html?x=1',559),500),{sku:'123456789',price:559});
  assert.deepEqual(src.merchantOffer(card('https://union-click.jd.com/jdc?e=jd_123456789&x=q',559),500),{sku:'123456789',price:559});
  assert.equal(src.merchantOffer(card('https://example.org/123456789.html',559),500),undefined);
  assert.equal(src.merchantOffer(card('https://item.jd.com/123456789.html',1),500),undefined);
});

test('定时抓取只访问固定公开主机，拒绝跳转、非预期参数、不完整内容和过大响应',async()=>{
  const signal=new AbortController().signal;
  for(const url of ['http://diannaobaojia.com/','https://other.invalid/data.json','https://innoreviews.com/x?url=a',
    'https://visitor@innoreviews.com/','file:///price']){
    let calls=0;
    await assert.rejects(update.readPublic(url,signal,async()=>{calls++;}));
    assert.equal(calls,0);
  }
  const ok=await update.readPublic('https://innoreviews.com/',signal,async (url,opts)=>{
    assert.equal(opts.credentials,'omit');assert.equal(opts.redirect,'error');
    return new Response('public');
  });
  assert.equal(ok,'public');
  await assert.rejects(update.readPublic('https://innoreviews.com/',signal,async()=>new Response('x'.repeat(2100001))));
  await assert.rejects(update.readPublic('https://innoreviews.com/',signal,async()=>new Response('missing',{status:404})));
  assert.throws(()=>update.parseJob('zol-mouse',['empty'],day));
  assert.throws(()=>update.parseJob('channel',['[]','数据更新于 '+day],day));
  assert.throws(()=>update.parseJob('inno-gpu',[scoreHead+record],day));
});
test('抓取中断不会清空原价、已归档日期或历史指标，未更新来源明示沿用',async()=>{
  const before=data(),copy=structuredClone(before);
  const next=await update.collectHardware(before,{now:new Date(now+300000),read:async()=>{throw Error('offline')}});
  assert.equal(update.assertHardware(next),true);
  assert.equal(next.feeds.channel.status,'kept');
  assert.equal(next.feeds.channel.okAt,at);
  assert.equal(next.feeds['zol-mouse'].status,'unavailable');
  assert.deepEqual(next.items.map(x=>x.quotes),before.items.map(x=>x.quotes));
  assert.deepEqual(next.marks,before.marks);assert.deepEqual(before,copy);
  assert.ok(Object.keys(next.feeds).length>=25);
});
test('同日多次刷新保留日内变价；停报、商户编号迁移和恢复分别记账',()=>{
  const sample=zol(42111,1950),clean=row=>{const r=structuredClone(row);delete r.quotes;delete r.seen;if(r.jd)delete r.jd.quotes;return r;};
  const apply=(before,r,t)=>update.mergeHardware(before,new Map([['zol-gpu',r?[clean(r)]:[]]]),new Date(t).toISOString());
  const a=apply(null,sample,now),b=apply(a,{...sample,price:1900},now+60000);
  assert.deepEqual(a.items[0].quotes,[[day,1950]]);
  assert.deepEqual(b.items[0].quotes,[[day,1900]]);
  assert.equal(b.items[0].ticks.length,2);
  const tomorrow='2026-12-08';
  const c=apply(b,{...sample,jd:undefined,date:tomorrow},now+86400000);
  assert.equal(c.items[0].jd,undefined);assert.equal(c.items[0].retiredJD[0].sku,sample.jd.sku);
  const e=apply(c,{...sample,date:tomorrow,jd:{sku:'87654321',price:1699}},now+86500000);
  assert.deepEqual(e.items[0].jd.quotes,[[tomorrow,1699]]);
  const f=apply(e,null,now+86600000);
  assert.equal(f.items[0].inactive,true);
  const g=apply(f,{...sample,date:tomorrow},now+86700000);
  assert.ok(!g.items[0].inactive);
  assert.deepEqual(g.items[0].jd.quotes,[[day,2000],[tomorrow,2000]]);
  assert.equal(g.items[0].retiredJD[0].sku,'87654321');
  const wrong=apply(g,{...sample,name:'another product'},now+86800000);
  assert.equal(wrong.items[0].name,sample.name);
  assert.equal(wrong.items[0].inactive,true);
});
test('相同商户编号在多款商品出现时均不采用，跨来源与旧日期不回写',()=>{
  const one=zol(40123,2000),two=zol(40124,2400);
  const a=update.mergeHardware(null,new Map([['zol-gpu',[one,two]]]),at);
  assert.ok(a.items.every(x=>!x.jd));
  const b=update.mergeHardware(a,new Map([['zol-gpu',[{...one,price:1,date:yesterday}]]]),at);
  assert.equal(b.items[0].price,2000);
});
test('外部已公布的历史归一分用于分项走势，过期名次注明采样日',()=>{
  const reference=(val,other)=>new Map([['gpu/alpha',{name:'Alpha',brand:'甲',kind:'gpu',scores:{overall:78,rasterization:val,compute:other}}]]);
  const previous=update.mergeHardware(null,new Map([['inno-gpu',reference(70,66)],['rank-gpu',new Map([['gpu/alpha',6]])]]),at,
    {asOf:yesterday,marks:reference(68,63)});
  const r=previous.marks['gpu/alpha'];
  assert.equal(r.archive,yesterday);
  assert.deepEqual(h.scoreHistory(r,'compute'),[[yesterday,63],[day,66]]);
  const next=update.mergeHardware(previous,new Map([['inno-gpu',reference(75,66)],['rank-gpu',null]]),new Date(now+86400000).toISOString());
  const ref=next.marks['gpu/alpha'];
  assert.equal(ref.rankDate,day);
  assert.equal(ref.changes.at(-1)[3],null);
  assert.deepEqual(h.scoreHistory(ref,'rasterization'),[[yesterday,68],[day,70],['2026-12-08',75]]);
  assert.deepEqual(h.scoreHistory(ref,'efficiency'),[]);
  assert.equal(previous.marks['gpu/alpha'].changes.length,2);
});
test('评分和公开名次分路中断时仍能在当天补齐，正常后不重复读取',async()=>{
  const batch=scoreHead+Array.from({length:14},(_,i)=>
    (i+1)+',Model '+i+',Brand,https://innoreviews.com/gpu/test-'+i+',70,66,2025-03-07').join('\n');
  for(const missing of ['data','rank']){
    let failure=missing;
    const calls=[];
    const read=async url=>{
      if(!url.includes('/rankings/gpu/'))throw Error('no sample');
      const table=url.includes('/benchmark/')?'rank':'data';
      calls.push(table);
      if(table===failure)throw Error('offline');
      return batch;
    };
    const pull=(prior,idx)=>update.collectHardware(prior,{read,now:new Date(now+idx*60000)});
    const first=await pull(data(),0);
    assert.equal(calls.length,2);
    failure='';
    const restored=await pull(first,1);
    const r=restored.marks['gpu/test-0'];
    assert.equal(r.rank,1);
    assert.deepEqual(r.changes,[[day,70,66,1]]);
    assert.equal(calls.length,4);
    const stable=await pull(restored,2);
    assert.equal(calls.length,4);
    assert.deepEqual(stable.marks['gpu/test-0'],r);
    assert.equal(update.assertHardware(stable),true);
  }
});
test('公开快照不接受重复 ID、带入无关地址的名称、错乱日期或不一致的末价',()=>{
  const a=data();assert.equal(update.assertHardware(a),true);
  for(const mutate of [
    x=>x.items.push(x.items[0]),x=>x.items[0].name='https://example.org/',
    x=>x.items[0].quotes.push([day,5000]),x=>x.items[0].price=0,x=>x.items[0].quotes[0][1]=1,
    x=>x.items[0].param='/123/123456/param.shtml',x=>x.items[0].attrs={cores:-1},
    x=>x.marks['gpu/alpha'].scores.rasterization=101,x=>x.marks['gpu/alpha'].rankDate='2026-12-22'
  ]){
    const book=structuredClone(a);mutate(book);assert.throws(()=>update.assertHardware(book));
  }
});
test('手工清单剥离推广和片段参数，本机按同一商品号识别链接与金额',()=>{
  const url='https://item.jd.com/12345678.html',d=[zol(44771,2500)];
  assert.equal(b.productURL(url+'?coupon=xy#99'),url);
  assert.equal(b.productURL('https://item.m.jd.com/product/12345678.html?a=ref'),url);
  assert.equal(b.productURL('https://item.taobao.com/item.htm?x=4&id=12345678&test=3'),'https://item.taobao.com/item.htm?id=12345678');
  assert.equal(b.productURL('https://detail.tmall.com/item.htm?id=456789123'),'https://detail.tmall.com/item.htm?id=456789123');
  const offer=b.parseOffer('商品 '+url+'?ref=abc 到手价：￥2,500.50',d);
  assert.equal(offer.found.price,2550);assert.equal(offer.quote,2500.5);assert.equal(offer.url,url);
  assert.equal(b.parseOffer('i5 14600KF 32G RTX 5060'),null);
  assert.equal(b.parseOffer('售价 58.50').quote,58.5);
  for(const invalid of ['http://item.jd.com/12345678.html','https://example.org/12345678.html','https://item.jd.com:5050/12345678.html',
    'https://user@item.jd.com/12345678.html','data:text/plain,example','https://item.taobao.com/item.htm?ref=1','https://item.jd.com/order/12345678.html']){
    assert.equal(b.productURL(invalid),'');
  }
});
test('配件清单严格解码，拒绝不受支持的链接、跨品类产品、未知配置和异常单价',()=>{
  const a=gpu(1,900),z=zol(57021,929),base=b.emptyBuild();
  base.parts.gpu=b.chosen(a);
  const decode=obj=>b.decodeBuild(JSON.stringify(obj),[a,z]);
  assert.deepEqual(decode(base),base);
  for(const trial of [
    {...base,parts:{cpu:b.chosen(a)}},{...base,parts:{mystery:b.chosen(a)}},{...base,budget:0},{...base,token:'example'},
    ...[{url:'http://example.net/'},{price:1.234},{price:-12},{qty:2},{qty:0},{market:'zol'},{original:'not a field'}]
      .map(fields=>({...base,parts:{gpu:{...b.chosen(a),...fields}}}))
  ])assert.throws(()=>decode(trial));
  const chosen={...base,parts:{gpu:b.chosen(h.marketRow(z,'jd'))}};
  assert.equal(decode(chosen).parts.gpu.sku,z.jd.sku);
  z.jd.sku='98765432';
  assert.equal(b.totals(chosen,[z],day).unknown,1);
  assert.throws(()=>b.decodeBuild('x'.repeat(30001),[a]));
});
test('装机按分币合计，检查内存条数、插槽、显卡限长、电源与核显，未知信息不算通过',()=>{
  const items=[
    row('cpu',1,200,{socket:'AM5',ddr:['DDR5'],noGraphics:true}),
    row('mb',2,100,{socket:'LGA1700',ddr:['DDR4'],slots:2,maxRam:32}),
    row('ram',3,80,{gb:32,ddr:'DDR5',modules:2}),row('case',4,70,{clearance:270}),
    row('psu',5,60,{watt:400}),gpu(6,900,{recommended:650,length:320})
  ];
  const build=b.emptyBuild();build.budget=1000;
  for(const x of items)build.parts[x.kind]=b.chosen(x);
  build.parts.ram.qty=2;build.parts.ram.price=70.05;
  const result=b.totals(build,items,day);
  assert.equal(result.sum,1470.1);assert.equal(result.remaining,-470.1);assert.equal(result.errors.length,6);
  assert.ok(result.mixed);assert.equal(result.checked.length,1);
  delete build.parts.gpu;
  assert.match(b.totals(build,items,day).errors.join(' '),/无核显/);
  const later=b.totals(build,items,'2026-12-11');
  assert.equal(later.sum,140.1);assert.equal(later.unknown,4);
  assert.match(b.draftText(build,items,'2026-12-11'),/待核价/);
});
test('外接硬盘可作为外设计价，不能单独满足内置系统盘要求',()=>{
  const mobile=row('hdd',1,510,{gb:4096},{name:'示例 4TB 原装移动'});
  const portable=row('ssd',2,460,{gb:1024},{name:'示例 Portable SSD'});
  const internal=row('hdd',3,300,{gb:1024},{name:'示例 台式机 1TB'});
  const nvme=row('ssd',4,330,{gb:1024},{name:'示例 M.2 1TB'});
  const book=[mobile,portable,internal,nvme];
  const build=b.emptyBuild();
  assert.equal(b.externalDrive(portable),true);
  assert.equal(b.externalDrive(internal),false);
  assert.equal(b.externalDrive({...mobile,kind:'phone'}),false);
  build.parts.hdd=b.chosen(mobile,2);
  const first=b.totals(build,book,day);
  assert.equal(first.unit,0);assert.equal(first.sum,1020);
  assert.equal(first.lines[0].accessory,true);
  assert.ok(first.missing.includes('ssd'));
  assert.match(b.draftText(build,book,day),/内置系统盘/);
  build.parts.ssd=b.chosen(nvme);
  const both=b.totals(build,book,day);
  assert.equal(both.unit,330);assert.equal(both.sum,1350);
  assert.ok(!both.missing.includes('ssd'));
  build.parts.hdd=b.chosen(internal);delete build.parts.ssd;
  assert.ok(!b.totals(build,book,day).missing.includes('ssd'));
});
test('导入的购物链接若已明确指向另一型号则拒绝',()=>{
  const x=zol(20220,1000),y=zol(20221,2450,'22222222');
  const config=b.emptyBuild(),items=[x,y];
  const check=()=>b.decodeBuild(JSON.stringify(config),items);
  config.parts.gpu=b.chosen(x);
  config.parts.gpu.url=h.sourceOf(h.marketRow(x,'jd'));
  assert.deepEqual(check(),config);
  config.parts.gpu.url=h.sourceOf(h.marketRow(y,'jd'));
  assert.throws(check);
  config.parts.gpu.url=h.sourceOf(y);
  assert.throws(check);
});
test('核价小计与合计一致，京东同号商品不重复计数',()=>{
  const s=quoteSummary({channel:72,zol:47,jd:11},'channel');
  assert.match(s,/已核对 119 款/);
  assert.match(s,/渠道未税价 72 款/);
  assert.match(s,/ZOL 参考价 47 款/);
  assert.match(s,/其中 11 款/);
  assert.doesNotMatch(s,/未匹配/);
  assert.match(quoteSummary({channel:1,zol:0,jd:0},'jd'),/当前渠道未匹配/);
});
test('核价只在正式站明确触发，网络请求与个人偏好、账户、粘贴内容无关',async()=>{
  const d=data(),at=Date.now(),origin={origin:'https://wuge1481.github.io',pathname:'/infodiff/'};
  const result={v:1,kind:'gpu',at,channel:{day:h.localDay(at),tuples:[[d.items[0].id,10000]]}};
  let hits=0;
  const transport=async(url,init)=>{
    hits++;
    assert.equal(url,live.quotesOrigin+'/v1/prices/gpu');assert.equal(init.credentials,'omit');
    assert.equal(init.referrerPolicy,'no-referrer');assert.equal(init.body,undefined);assert.equal(init.redirect,'error');
    return Response.json(result);
  };
  for(const place of [undefined,{...origin,origin:'https://example.invalid'}, {...origin,pathname:'/another/'}]){
    await assert.rejects(live.fetchQuotes('gpu',transport,place));
  }
  await assert.rejects(live.fetchQuotes('all',transport,origin));
  assert.equal(hits,0);assert.equal((await live.fetchQuotes('gpu',transport,origin)).quotes.size,1);assert.equal(hits,1);
  await assert.rejects(live.fetchQuotes('gpu',async()=>new Response('error',{status:503}),origin));
});
test('核价校验时效、来源、分币、品类与去重。失效数据、京东换款和过期时间不覆盖',()=>{
  const book=data(),j=zol(40176,1200);
  book.items.push(j);
  const packet={v:1,kind:'gpu',at:now+1000,channel:{day,tuples:[[book.items[0].id,429900]]},
    zol:{day,tuples:[[j.id,119900,'87654321',123400]]}};
  const packs=new Map([['gpu',live.verifyQuotes(packet,'gpu',now+1000)]]);
  const applied=live.overlay(book,packs,now+2000);
  assert.equal(applied.book.items[0].price,4299);
  assert.equal(applied.book.items[0].ticks.length,2);assert.equal(book.items[0].price,5000);
  assert.equal(applied.coverage.get('gpu').jd,0);
  assert.equal(h.marketRow(applied.book.items.at(-1),'jd').price,1250);
  assert.equal(applied.book.items.at(-1).price,1199);
  assert.equal(live.overlay(book,packs,now+60*60000).book.items[0].price,5000);
  for(const change of [x=>x.at-=1000000,x=>x.kind='mouse',x=>x.zol.tuples[0][1]=0,x=>x.channel.day='2026-12-09',
    x=>x.channel.tuples.push(x.channel.tuples[0]),x=>x.channel.tuples[0][0]='cpu-0123456789']){
    const bad=structuredClone(packet);change(bad);assert.throws(()=>live.verifyQuotes(bad,'gpu',now+2000));
  }
});
test('核价只更新已核实的序列，ZOL 变价不挪用京东的旧日期',()=>{
  const j=zol(46120,3000),tomorrow='2026-12-08',t=now+86400000;
  const packet=live.verifyQuotes({v:1,kind:'gpu',at:t,zol:{day:tomorrow,tuples:[[j.id,305000]]}},'gpu',t);
  const r=live.overlay({items:[j]},new Map([['gpu',packet]]),t).book.items[0];
  assert.equal(r.date,tomorrow);assert.equal(r.price,3050);
  assert.equal(h.marketRow(r,'jd').date,day);assert.equal(h.marketRow(r,'jd').checked,undefined);
  assert.equal(j.jd.date,undefined);
});
test('来源与归属可追溯，单次采样不画虚构曲线，明细转义外部文字',()=>{
  const d=data(),r=h.rank(d,{kind:'gpu',day})[0];
  r.name='<img src=x>';const html=detail(d,{kind:'gpu',metric:'rasterization',market:'channel',compare:[]},r);
  assert.doesNotMatch(html,/<img src=x>/);
  assert.match(html,/&lt;img/);
  assert.match(method(d),/creativecommons.org\/licenses\/by\/4.0/);
  assert.match(method(d),/diannaobaojia.com/);
  assert.doesNotMatch(chart([[day,100]]),/polyline/);
  assert.match(chart([[yesterday,99],[day,100]]),/原始记录/);
});
test('正式样本或自托管副本有可用快照时可全部校验，价格与历史无跨日伪造',()=>{
  let catalog;
  try{catalog=JSON.parse(readFileSync(new URL('../site/data/hardware.json',import.meta.url),'utf8'));}
  catch(e){if(e.code==='ENOENT')return;throw e;}
  assert.ok(update.assertHardware(catalog));assert.ok(h.readable(catalog));
  const current=h.localDay(Date.parse(catalog.updatedAt));
  for(const kind of keys)for(const market of Object.keys(h.channels)){
    const rows=h.rank(catalog,{kind,market,mode:'value',day:current});
    assert.ok(rows.every((r,i)=>r.value>0&&h.available(r.offer,current)&&(!i||r.value<=rows[i-1].value)));
  }
  for(const mode of ['games','study','work']){
    const suggestion=b.suggest(catalog,12000,mode,current);
    if(!suggestion)continue;
    const t=b.totals(suggestion,catalog.items,current);
    assert.equal(t.errors.length,0);assert.equal(t.unknown,0);assert.equal(t.missing.length,0);
    assert.ok(t.remaining>=0);
    if(mode==='study')assert.ok(!suggestion.parts.gpu);
    assert.deepEqual(b.decodeBuild(JSON.stringify(suggestion),catalog.items),suggestion);
  }
});

test('浏览器打开缓存时拒绝混入未知品类、错价、错误日期或任意编号',()=>{
  const x=data();
  assert.equal(h.readable(x),true);
  for(const f of [d=>d.items[0].id='unknown item',d=>d.items[1].kind='not-listed',
    d=>d.feeds.channel.day='invalid',d=>d.items[1].quotes[0][1]=888,d=>d.marks['gpu/alpha'].rank='1bad']){
    const bad=structuredClone(x);f(bad);assert.equal(h.readable(bad),false);
  }
});
test('一号多 SKU 的同时核价不会把来源或日期不符的卡片当作已更新',()=>{
  const x=zol(54321,1100);
  const updated=live.verifyQuotes({v:1,at:now,kind:'gpu',zol:{day,tuples:[[x.id,115000,'12345678',109900]]}},'gpu',now);
  const result=live.overlay({items:[x]},new Map([['gpu',updated]]),now);
  assert.equal(h.marketRow(result.book.items[0],'jd').price,1099);
  assert.equal(result.coverage.get('gpu').jd,1);
  const old=live.verifyQuotes({v:1,at:now,kind:'gpu',zol:{day:yesterday,tuples:[[x.id,99900]]}},'gpu',now);
  assert.equal(live.overlay({items:[x]},new Map([['gpu',old]]),now).book.items[0].price,1100);
});
