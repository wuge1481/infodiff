import {test} from 'node:test';
import {CITIES} from '../config.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {runInNewContext} from 'node:vm';
import {wages,benefits,national} from '../site/work-data.js';
import {profiles,describe,axes,labels} from '../site/work-paths.js';
import {boardState,salaryRows,industryRows,industryValue,benefitRows,amount,ranked,totalCount,pathCount,surveys} from '../site/work-core.js';
import {workPage} from '../site/work-board.js';
import {routes,evidence,skills,types,incomeOrder} from '../site/income-data.js';
import {cleanPlan,newLock,pack,unpack,slot,maxFile} from '../site/plan-store.js';
import {shortlist,trackIndex,estimate} from '../site/plan-guide.js';

const read=file=>readFileSync(new URL('../site/'+file,import.meta.url),'utf8');
const view=(hash='#careers')=>boardState(hash.split('/')[0].slice(1),hash);
const layout=(hash,query='')=>workPage({view:hash.split('/')[0].slice(1),query,work:view(hash)});
const gd=new Map(wages.gd.map(r=>[r[0],r]));
const worker=read('sw.js');
const version=Number(worker.match(/infodiff-reader-v(\d+)/)[1]);
test('六张 2025 年薪酬表保留各自层级和分位数，细类不夹带汇总行',()=>{
  assert.equal(totalCount,991);
  assert.deepEqual(Object.keys(wages),Object.keys(surveys));
  const counts={gd:709,jn:141,jnDigital:21,wh:42,whDigital:13,cq:65};
  for(const [source,rows] of Object.entries(wages)) {
    assert.equal(rows.length,counts[source]);
    assert.equal(new Set(rows.map(r=>r[0])).size,rows.length);
    assert.equal(new Set(rows.map(r=>r[1])).size,rows.length);
    assert.equal(new URL(surveys[source][2]).protocol,'https:');
    for(const row of rows) {
      assert.equal(row.length,source==='gd'?9:7);
      assert.ok(row[1].length&&Number.isSafeInteger(row[0]));
      const numbers=row.slice(2,7);
      assert.ok(numbers.every(n=>Number.isInteger(n)&&n>0));
      assert.deepEqual(numbers,[...numbers].sort((a,b)=>a-b));
      if(source==='gd') {
        assert.ok(row[7]>=9&&row[7]<=39);
        assert.ok(['','S','L/S','L'].includes(row[8]));
      }
    }
  }
  assert.deepEqual(gd.get(2165),[2165,'飞行驾驶员',230900,310300,439900,1015300,1247000,14,'']);
  assert.equal(gd.get(2054)[4],162000);
  assert.equal(wages.whDigital.find(r=>r[1]===gd.get(2054)[1])[4],108000);
  assert.equal(wages.cq[0][4],92057);
  assert.equal(wages.jn[0][4],160100);
  assert.equal(amount(135000,'year'),'13.50');
  assert.equal(amount(135000,'month'),'11,250');
  assert.equal(amount(null,'year'),'—');
});

test('职业榜同值并列、搜索不改组内名次，单项分享和分位切换可复现',()=>{
  assert.deepEqual(ranked([5,10,10,1],x=>x).map(x=>x.rank),[1,1,3,4]);
  const w=view();
  assert.equal(salaryRows(w)[0].row[0],2165);
  assert.equal(salaryRows(w,'人工智能')[0].rank,22);
  assert.equal(salaryRows(view('#careers/gd/2154'))[0].rank,22);
  assert.equal(salaryRows({...w,group:'S'}).length,44);
  assert.equal(salaryRows({...w,group:'L'}).length,42);
  for(const [i,sort] of ['p10','p25','p50','p75','p90'].entries()) {
    const list=salaryRows({...w,sort});
    assert.ok(list.every(({row},n)=>!n||row[i+2]<=list[n-1].row[i+2]));
  }
  assert.equal(view('#careers/__proto__/x').source,'gd');
  assert.match(layout('#careers/gd/2154'),/评测标准/);
  assert.doesNotMatch(layout('#careers','<script>'),/<script>/);
  assert.deepEqual(salaryRows(view('#careers/whDigital'),'软件').map(x=>x.row[1]),['计算机软件测试员','计算机软件工程技术人员']);
});

test('路径解读每项有实际岗位、技能与判断依据，门槛和高薪筛选独立',()=>{
  assert.equal(pathCount,75);
  for(const id of Object.keys(profiles)) {
    assert.ok(gd.has(+id),id);
    const p=describe(+id);
    for(const k of Object.keys(axes)) {
      assert.equal(new Set(p[k]).size,p[k].length);
      assert.ok(labels(k,p[k]).every(Boolean));
    }
    for(const field of ['skills','practice','role','hurdle','route'])assert.ok(p[field]?.length>3);
  }
  const w=view('#careers/paths');
  assert.equal(salaryRows(w).length,pathCount);
  const entries=salaryRows({...w,min:250000,sort:'gates'});
  assert.ok(entries.length&&entries.length<pathCount);
  assert.ok(entries.every(({row},i)=>row[6]>=250000&&(!i||describe(entries[i-1].row[0]).gates.length<=describe(row[0]).gates.length)));
  assert.match(layout('#careers/service'),/职级/);
});

test('企业人工成本分项与行业平均数分别排名，未公布值不能计为零',()=>{
  assert.equal(benefits.length,18);
  for(const row of benefits)assert.ok(Math.abs(row.slice(1,8).reduce((sum,x)=>sum+x,0)-100)<.06);
  const w=view('#careers/benefits');
  assert.equal(benefitRows(w)[0].row[2],5.55);
  assert.equal(benefitRows({...w,cost:'6'})[0].row[0],'金融业');
  assert.equal(national[0][1],129441);
  assert.equal(national[0][3],71590);
  assert.equal(industryRows({...w,sector:'1'}).length,19);
  assert.equal(industryRows({...w,sector:'4'}).length,18);
  assert.equal(industryValue(national.at(-1),'4'),null);
  assert.equal(industryValue(national[0],'2'),4.3);
});

test('公开报酬按原计价单位展示，询价保留空值，每条可溯源或明确为练习',()=>{
  assert.equal(routes.length,20);
  assert.equal(routes.filter(r=>r.low!=null).length,12);
  assert.equal(new Set(routes.map(r=>r.id)).size,routes.length);
  for(const r of routes) {
    assert.ok(gd.has(r.job)&&types[r.type]&&r.skill.every(k=>skills[k]));
    assert.ok(r.sample&&r.lead&&r.settle&&r.limit);
    if(r.source)assert.equal(new URL(evidence[r.source][1]).protocol,'https:');
    else assert.equal(r.type,'service');
    if(r.unit==='sample')assert.ok(r.low===null&&r.high===null);
    else assert.ok(r.source&&r.high>=r.low&&r.low>0);
  }
  for(const unit of ['hour','day','month']) {
    const rows=incomeOrder(unit,'high');
    assert.ok(rows.length>1&&rows.every((r,i)=>r.unit===unit&&(!i||rows[i-1].high>=r.high)));
  }
  assert.equal((layout('#income').match(/<article class="w-earn /g)||[]).length,routes.length);
  assert.match(layout('#income','剪辑'),/短视频剪辑/);
  assert.match(layout('#income/sample/sheet'),/30 条模拟订单/);
  assert.doesNotMatch(layout('#income/day'),/元\/小时/);
});

test('私人计划只按主动填写的条件排序，三个时间段、出勤限制、时薪和空集',()=>{
  assert.deepEqual([1,4,5,10,11,40].map(trackIndex),[0,0,1,1,2,2]);
  const profile=cleanPlan({time:8,goal:1000,cost:120,paid:50,remote:true,skills:['sheet','sheet','other'],ready:['service','invalid']});
  assert.deepEqual(profile.skills,['sheet']);
  assert.deepEqual(profile.ready,['service']);
  assert.deepEqual(estimate(profile),{billable:16,rate:70});
  assert.equal(estimate(cleanPlan()).rate,0);
  const items=shortlist(profile);
  assert.equal(items[0].item.id,'sheet');
  assert.ok(items.every(r=>r.item.type==='service'));
  assert.deepEqual(items,shortlist({...profile,area:'X',school:'Y'}));
  assert.equal(shortlist({...profile,ready:['campus']}).length,0);
  const full={...profile,remote:false,ready:['intern'],time:30,days:4};
  assert.ok(shortlist(full).some(x=>x.item.id==='python'));
  assert.ok(!shortlist({...full,days:3}).some(x=>x.item.id==='research'));
  assert.ok(!shortlist({...full,time:8}).some(x=>x.item.id==='python'));
  assert.deepEqual(cleanPlan({time:0,paid:0,done:['sheet-1','no'],choice:'*',key:'x'}),{...cleanPlan(),time:1,paid:10,done:['sheet-1']});
});

test('本机计划采用独立认证密文，临时口令不导出，篡改、错口令和异类文件都被拒绝',async()=>{
  const password=randomUUID(),plan=cleanPlan({area:randomUUID(),notes:'<demo>\n'+randomUUID()});
  await assert.rejects(newLock('short'));
  const lock=await newLock(password);
  assert.equal(lock.key.extractable,false);
  const a=await pack(plan,lock),b=await pack(plan,lock);
  assert.notEqual(JSON.parse(a).iv,JSON.parse(b).iv);
  assert.ok(!a.includes(plan.area)&&!a.includes(password));
  assert.deepEqual((await unpack(a,password)).plan,plan);
  await assert.rejects(unpack(b,randomUUID()));
  const box=JSON.parse(b);
  await assert.rejects(unpack(JSON.stringify({...box,iv:JSON.parse(a).iv}),password));
  await assert.rejects(unpack(JSON.stringify({...box,v:2}),password));
  await assert.rejects(unpack(JSON.stringify({...box,extra:true}),password));
  await assert.rejects(unpack('x'.repeat(maxFile+1),password));
  await assert.rejects(unpack('{"format":"infodiff-reader"}',password));
});

test('私人页无网络表单、无问答、无 URL 读写，公开页与阅读备份不读取计划',()=>{
  const html=read('plan.html');
  for(const rule of ["default-src 'none'","form-action 'none'","connect-src 'none'","object-src 'none'","base-uri 'none'"])
    assert.ok(html.includes(rule));
  assert.doesNotMatch(html,/<(?:iframe|object)\b|[a-z]+:\/\//);
  for(const file of ['plan.js','plan-store.js','plan-guide.js','income-data.js']) {
    assert.doesNotMatch(read(file),/\b(?:fetch|XMLHttpRequest|sendBeacon|WebSocket|EventSource|indexedDB|sessionStorage|postMessage|location|history|clipboard|window\.open)\b/);
    assert.ok(worker.includes(`./${file}?v=${version}`));
  }
  for(const file of ['work-board.js','work-core.js','income-data.js','reader-store.js','app.js','reader.js']) {
    assert.ok(!read(file).includes(slot));
    assert.doesNotMatch(read(file),/from ['"].*plan-(guide|store)/);
  }
  for(const file of ['plan.html','plan.css','work.css','work-data.js','work-paths.js','work-board.js','work-core.js'])
    assert.ok(worker.includes(`./${file}?v=${version}`),file);
  assert.ok(html.includes(`./plan.js?v=${version}`));
  assert.match(read('plan.js'),/visibilitychange/);
  assert.match(read('plan.js'),/pagehide/);
});

test('天气快捷入口和公开参考城市不引用本机个人资料',()=>{
  assert.equal(new Set(CITIES.map(c=>c.name)).size,CITIES.length);
  assert.ok(CITIES.every(c=>c.name&&Number.isFinite(c.lat)&&Number.isFinite(c.lon)));
  assert.doesNotMatch(read('feeds.js'),/本地天气|geolocation/);
  assert.match(read('assistant.js'),/看看各地天气/);
  assert.ok(CITIES.every(c=>!read('assistant.js').includes(c.name+'天气')));
});

const scope='https://example.org/app/';
async function upgrade({old=33,path='#airank',hidden=false,miss=false,changed=false,nested=false,many=false}={}) {
  const visited=[],hooks={};
  const request=new URL(path,scope);
  const client={id:'one',url:request.href,visibilityState:hidden?'hidden':'visible',frameType:nested?'nested':'top-level',
    async navigate(url){visited.push(url);}};
  const previous='infodiff-reader-v'+old;
  const upcoming='infodiff-reader-v'+version;
  const activeCache=new Map(),oldHTML=read('index.html').replace(/app\.js\?v=\d+/,'app.js?v='+old);
  const address=x=>x.url||x.href;
  const cache={
    async match(x){return activeCache.get(address(x))?.clone();},
    async addAll(){},async put(x,res){activeCache.set(address(x),res);}
  };
  const oldCache={keys:async()=>[],match:async()=>miss?undefined:new Response(oldHTML)};
  const caches={keys:async()=>[previous],open:async name=>name===upcoming?cache:oldCache,delete:async()=>true};
  const self={registration:{scope,active:{}},skipWaiting(){},addEventListener:(event,fn)=>{hooks[event]=fn;},
    clients:{claim:async()=>{},matchAll:async()=>many?[client,{...client,id:'two'}]:[client],
      get:async()=>changed?{...client,url:scope+'#library'}:client}};
  const fetch=async request=>new Response(read(['plan','account','pair','games','screen','benchlm'].map(k=>k+'.html').find(k=>request.url.includes(k))||'index.html'));
  runInNewContext(worker,{self,fetch,caches,URL,Request,Response,Headers,AbortSignal});
  for(const event of ['install','activate','activate']) {
    let done;
    hooks[event]({waitUntil(p){done=p;}});
    await done;
  }
  let res;
  hooks.fetch({request:{url:scope+'plan.html',mode:'navigate',method:'GET'},respondWith(p){res=p;}});
  assert.equal(await (await res).text(),read('plan.html'));
  hooks.fetch({request:{url:scope+'account.html',mode:'navigate',method:'GET'},respondWith(p){res=p;}});
  assert.equal(await (await res).text(),read('account.html'));
  hooks.fetch({request:{url:scope+'pair.html#test',mode:'navigate',method:'GET'},respondWith(p){res=p;}});
  assert.equal(await (await res).text(),read('pair.html'));
  hooks.fetch({request:{url:scope+'screen.html#test',mode:'navigate',method:'GET'},respondWith(p){res=p;}});
  assert.equal(await (await res).text(),read('screen.html'));
  hooks.fetch({request:{url:scope+'games.html',mode:'navigate',method:'GET'},respondWith(p){res=p;}});
  assert.equal(await (await res).text(),read('games.html'));
  hooks.fetch({request:{url:scope+'benchlm.html#coding',mode:'navigate',method:'GET'},respondWith(p){res=p;}});
  assert.equal(await (await res).text(),read('benchlm.html'));
  return visited;
}
test('只有明确命中旧入口的可见阅读页才自动切换，保留栏目、子路径和参数且只跳一次',async()=>{
  assert.deepEqual(await upgrade({}),[scope+'?_edition='+version+'#airank']);
  assert.deepEqual(await upgrade({path:'index.html?x=1#trends/archive/a',old:27}),[scope+'index.html?x=1&_edition='+version+'#trends/archive/a']);
  for(const args of [{old:34},{hidden:true},{changed:true},{miss:true},{nested:true},{many:true},
    {path:'?_edition=34#airank'},{path:'#library'},{path:'plan.html'},{path:'../other/'},{path:'https://other.example/'},{path:'#learn'}])
    assert.deepEqual(await upgrade(args),[],JSON.stringify(args));
});
