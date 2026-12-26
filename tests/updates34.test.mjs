import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {runInNewContext} from 'node:vm';
import {archiveState,loadArchive,buildArchive,archiveCSV,evidence,archiveLink,filePath,atName} from '../site/history-archive.js';
import {renderTrends} from '../site/model-trends.js';
import {trendLink,trendState} from '../site/trend-data.js';
import {changed,releaseOf,refreshMinutes,updateURL} from '../site/updates.js';
import {checkPart,mergeParts,supplementName} from '../site/series-updates.js';
import {validateSupplements,promote,stampRelease} from '../weekly-series.mjs';

const site=fileURLToPath(new URL('../site/',import.meta.url));
const read=path=>readFileSync(path,'utf8');
const json=path=>JSON.parse(read(path));
const catalog=json(join(site,'series','catalog.json'));
const unzip=m=>JSON.parse(gunzipSync(readFileSync(join(site,filePath(m)))));
const temp=t=>{
  const path=mkdtempSync(join(tmpdir(),'infodiff-series-'));
  t.after(()=>rmSync(path,{force:true,recursive:true}));
  return path;
};

test('打包信号区分页面、数据和同时间的修正。缺失、无变化和旧时间不会触发重绘',t=>{
  const dir=temp(t);
  mkdirSync(join(dir,'data'));
  writeFileSync(join(dir,'index.html'),'<script src="./app.js?v=123"></script>');
  const meta=join(dir,'data','meta.json');
  writeFileSync(meta,JSON.stringify({updatedAt:'2026-12-25T04:00:00Z'}));
  stampRelease(dir);
  const old=releaseOf(json(meta));
  assert.equal(old.shell,123);
  stampRelease(dir);
  assert.ok(!changed(old,releaseOf(json(meta))));
  writeFileSync(join(dir,'data','series-updates.json'),'{}');
  stampRelease(dir);
  assert.ok(changed(old,releaseOf(json(meta))));
  assert.ok(!changed(old,{...old,time:0,data:'a'.repeat(24)}));
  assert.equal(releaseOf({updatedAt:'X'}),null);
  assert.deepEqual(['5','0','60','bad'].map(refreshMinutes),[5,0,60,5]);
  const updated=new URL(updateURL('https://example.org/news/?a=1#trends/archive/track=text&on=2023-05-08',45));
  assert.equal(updated.hash,'#trends/archive/track=text&on=2023-05-08');
  assert.equal(updated.search,'?a=1&_edition=45');
});

test('分享最新可跟随日期。固定日期仍保留原选择',()=>{
  for(const [parse,link] of [[archiveState,archiveLink],[trendState,trendLink]]) {
    for(const on of ['latest','2026-01-02']) {
      const cfg=parse('on='+on);
      assert.equal(parse(link(cfg).split('/').at(-1)).on,on);
    }
  }
  const meta=catalog.tracks.find(t=>t.id==='text');
  const data={board:unzip(meta),catalog,meta,requested:'text'};
  const v=buildArchive(data,archiveState('range=all&on=latest&a=openai%2Fgpt-4-0314&b=solo'));
  assert.equal(v.focus.date,meta.end);
  const pinned=buildArchive(data,archiveState('range=1y&on=2023-05-08'));
  assert.equal(pinned.focus.date,'2023-05-08');
  assert.equal(buildArchive(data,archiveState('range=1y&to=2023-05-08')).window.end,'2023-05-08');
  const html=renderTrends(data,{long:v.cfg,query:''});
  assert.match(html,/分享最新/);
  assert.match(html,/分享此期/);
  assert.doesNotMatch(html,/该日没有发布记录/);
});

test('Arena 补中间一期，分卷编号映射、当时名称、出处、分数和冲突检查互相独立',()=>{
  const meta={...catalog.tracks.find(m=>m.id==='text'),start:'2026-01-01',end:'2026-01-03'};
  const original={schema:1,id:'text',models:[['x','旧名','A']],days:[['2026-01-01',[[0,1,10]]],['2026-01-03',[[0,1,20]]]]};
  const part={id:'text',schema:1,year:'2026',days:[['2026-01-02',[[1,2,15,100,10,20],[0,1,22,10,null,null]],'b'.repeat(40)]],
    models:[['y','Y','A'],['x','X','A']],events:[],missing:0,conflicts:1};
  const info={rows:2,periods:1,changes:0};
  checkPart(part,meta,'2026',info);
  const merged=mergeParts(meta,original,[part]);
  const v=buildArchive({...merged,catalog},archiveState('range=all&a=x&b=solo'));
  assert.equal(merged.meta.periods,3);
  assert.equal(merged.meta.models,2);
  assert.deepEqual(v.lines[0].series.map(p=>p.value),[1,2,1]);
  assert.equal(atName(v.lines[0],'2026-01-02'),'X');
  assert.equal(atName(v.lines[0],'2026-01-03'),'旧名');
  assert.match(evidence(v.data,v.days[1]),new RegExp('b{40}/text/'));
  assert.ok(evidence(v.data,v.days[2]).includes(catalog.arena));
  assert.equal(original.days.length,2);
  assert.throws(()=>mergeParts(meta,original,[part,part]));
  assert.throws(()=>supplementName('../outside','2026'));
  assert.throws(()=>checkPart({...part,days:[['2026-01-02',[[5,1,1,1,0,2]],'b'.repeat(40)]]},meta,'2026',info));
});

test('周更离线演练覆盖超时、分页、跨年、同日多次、失败重试和重复执行，再从浏览器端合并和导出',async t=>{
  const dir=temp(t);
  const result=spawnSync(process.platform==='win32'?'python':'python3',
    ['-I','-B',fileURLToPath(new URL('./series-sync34.py',import.meta.url)),dir],{encoding:'utf8',timeout:45000});
  if(result.error?.code==='ENOENT')return t.skip('未安装可选的 Python 3');
  assert.equal(result.status,0,result.stderr);
  assert.match(result.stdout,/PASS/);
  const work=join(dir,'site');
  const index=validateSupplements(work);
  assert.equal(index.tracks.prices['2027'].periods,4);
  assert.equal(index.tracks.prices['2027'].changes,3);
  const base=join(dir,'trial');
  mkdirSync(join(base,'data'),{recursive:true});
  const series=join(work,'series');
  // Reuse this fixture's copy; production paths are never touched.
  const {renameSync}=await import('node:fs');
  renameSync(series,join(base,'series'));
  const first=promote(base,join(dir,'first'));
  assert.ok(first.sources.router.pending.includes('2027-01-10'));
  const next=promote(base,join(dir,'next'));
  assert.equal(next.sources.router.pending.length,0);
  assert.throws(()=>promote(base,join(dir,'first')));
  const data=join(base,'data');
  const load=async url=>url.endsWith('catalog.json')?catalog:json(join(base,url));
  const requests=t.mock.method(globalThis,'fetch',async url=>new Response(readFileSync(join(base,url.split('?')[0]))));
  const cfg=archiveState('track=prices&range=all&a=fixture%2Fweek&b=solo&on=latest');
  const file=await loadArchive(cfg,load,null,false,unzip);
  assert.equal(file.meta.periods,catalog.tracks.find(t=>t.id==='prices').periods+3);
  assert.equal(requests.mock.callCount(),1);
  const graph=buildArchive(file,cfg);
  assert.equal(graph.focus.date,'2027-01-17');
  assert.equal(graph.events.get('fixture/week').length,3);
  assert.equal(atName(graph.lines[0],'2027-01-10'),'标签 2');
  assert.match(archiveCSV(graph),/8{40}\/data\/history\/prices.json/);
  assert.match(archiveCSV(graph),/2{40}\/data\/output.json/);
  assert.match(renderTrends(file,{long:cfg,query:''}),/每周同步/);
  const patch=join(data,'series-prices-2027.json');
  const saved=read(patch);
  writeFileSync(patch,'{}');
  assert.throws(()=>validateSupplements(base));
  await assert.rejects(loadArchive(cfg,load,file,true,unzip));
  assert.equal((await loadArchive(cfg,load,null,false,unzip)).partial,true);
  writeFileSync(patch,saved);
  const stage=join(dir,'altered');
  mkdirSync(stage);
  const edit=json(patch);
  edit.days[0][1][0][2]=12345;
  const changed=JSON.stringify(edit);
  const altered=json(join(data,'series-updates.json'));
  Object.assign(altered.tracks.prices['2027'],{bytes:Buffer.byteLength(changed),sha256:createHash('sha256').update(changed).digest('hex')});
  writeFileSync(join(stage,'series-prices-2027.json'),changed);
  writeFileSync(join(stage,'series-updates.json'),JSON.stringify(altered));
  assert.throws(()=>promote(base,stage));
  assert.equal(read(patch),saved);
});

test('旧分享链接先查网络，过时首页和断网退回本版；不同版本数据只占一个离线键',async()=>{
  const scope='https://example.org/app/';
  const home=read(join(site,'index.html')),v=+home.match(/app\.js\?v=(\d+)/)[1];
  let event,mode='new';
  const self={registration:{scope},addEventListener:(key,handler)=>{if(key==='fetch')event=handler;}};
  const files=new Map([[scope+'index.html',new Response(home)]]);
  const cache={match:async key=>files.get(key.href)?.clone(),put:async(key,res)=>files.set(key.href,res)};
  const fetch=async request=>{
    if(mode==='down')throw Error('offline');
    if(request.href?.includes('index.html'))return new Response(home.replace('app.js?v='+v,'app.js?v='+(mode==='new'?v+1:v-1)));
    return Response.json({mode});
  };
  runInNewContext(read(join(site,'sw.js')),{self,fetch,caches:{open:async()=>cache},URL,AbortSignal,Headers,Response});
  function hit(url,mode='navigate') {
    let result;
    event({request:{url:scope+url,method:'GET',mode},respondWith:p=>{result=p;}});
    return result;
  }
  assert.ok((await (await hit('?v=7#digest')).text()).includes('app.js?v='+(v+1)));
  mode='old';
  assert.equal(await (await hit('index.html#trends/archive')).text(),home);
  for(const rev of ['a','b'])await hit('data/digest.json?rev='+rev.repeat(24),'cors');
  assert.equal(files.size,2);
  assert.equal(hit('data/meta.json?check=12','cors'),undefined);
  assert.equal(hit('data/digest.json?bogus=1','cors'),undefined);
  mode='down';
  assert.equal(await (await hit('#learn')).text(),home);
  const old=await hit('data/digest.json','cors');
  assert.equal(old.headers.get('X-Infodiff-Offline'),'1');
  assert.equal((await old.json()).mode,'old');
});
