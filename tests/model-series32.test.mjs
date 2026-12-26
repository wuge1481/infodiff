import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash} from 'node:crypto';
import {gunzipSync,gzipSync} from 'node:zlib';
import {readFileSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {dateOK} from '../site/track-record.js';
import {segments,axis} from '../site/trend-chart.js';
import {archiveState,archiveLink,validIndex,loadArchive,buildArchive,readTrack,archiveCSV,standings,
  leadersOverTime,atName,filePath,evidence} from '../site/history-archive.js';
import {renderTrends} from '../site/model-trends.js';
import {assertPublicSite} from '../public-safety.mjs';

const file=path=>readFileSync(new URL('../site/'+path,import.meta.url));
const catalog=JSON.parse(file('series/catalog.json'));
const lock=JSON.parse(file('../ops/series-lock.json'));
const sha=b=>createHash('sha256').update(b).digest('hex');
const unzip=m=>JSON.parse(gunzipSync(file(filePath(m))));
function sample(id) {
  const meta=catalog.tracks.find(t=>t.id===id);
  return {catalog,meta,board:unzip(meta),requested:id};
}
const text=sample('text');
const graph=(t,opts={})=>buildArchive(typeof t==='string'?sample(t):t,opts);

test('历年档案逐卷核对来源、日期、型号、行数与区间，原始快照保持独立',()=>{
  assert.ok(validIndex(catalog));
  assert.equal(catalog.arena,lock.arena.revision);
  assert.equal(catalog.router,lock.router.revision);
  assert.equal(new Set(catalog.tracks.map(m=>m.id)).size,catalog.tracks.length);
  assert.match(file('series/NOTICE.txt').toString(),/CC BY-NC 4\.0/);
  const valid=sets=>new Map(sets.map(([ref,at])=>[at,ref]));
  const swe=valid(lock.swe),router=valid(lock.router.samples);
  for(const meta of catalog.tracks) {
    const bytes=file(filePath(meta)),raw=gunzipSync(bytes),board=JSON.parse(raw);
    assert.equal(meta.sha256,sha(raw));assert.equal(meta.bytes,bytes.length);
    assert.equal(board.id,meta.id);assert.equal(board.schema,1);
    assert.equal(board.models.length,meta.models);
    assert.equal(new Set(board.models.map(r=>r[0])).size,meta.models);
    assert.ok(board.models.every(([id,name,org,aliases])=>id&&name&&typeof org==='string'&&
      (!aliases||aliases.every(([date,label],i)=>dateOK(date)&&label&&(!i||aliases[i-1][0]<date)))));
    assert.equal(board.days.length,meta.periods);assert.equal(board.days[0][0],meta.start);
    assert.equal(board.days.at(-1)[0],meta.end);
    let last='',count=0;
    for(const [date,rows,revision,at] of board.days) {
      assert.ok(dateOK(date)&&date>last&&rows.length);last=date;
      if(meta.source==='arena'){
        assert.equal(revision,undefined);
        assert.match(lock.arena.files[meta.subset],/^[0-9a-f]{64}$/);
      } else {
        assert.equal(date,at.slice(0,10));
        assert.equal((meta.source==='swe'?swe:router).get(at),revision);
      }
      const seen=new Set();
      for(const [i,r,s,n,l,h] of rows) {
        if(!board.models[i]||seen.has(i))assert.fail('invalid or repeated model '+meta.id);
        seen.add(i);
        if(meta.source==='router') {
          if(r==null&&s==null||![r,s].every(x=>x===null||Number.isFinite(x)&&x>=0))assert.fail('bad price');
        } else {
          if(!Number.isFinite(s))assert.fail('missing score');
          if(meta.source==='aa'?r!==null:!Number.isInteger(r)||r<=0)assert.fail('rank');
          if(n!=null&&(!Number.isInteger(n)||n<0)||l!=null&&l>s||h!=null&&h<s)assert.fail('bounds');
        }
        if(meta.source==='swe')assert.equal(r,1+rows.filter(x=>x[2]>s).length);
      }
      count+=rows.length;
    }
    assert.equal(meta.rows,count);
    const v=graph({catalog,board,meta});
    assert.ok(v.periodic&&v.lines.every(l=>l.hits.length),meta.id);
  }
});

test('Arena 历史和风格控制分开，原榜冲突留空，旧名称可以回看',()=>{
  const v=graph(text,{range:'all'});
  assert.equal(v.dates[0],'2023-05-08');assert.ok(v.dates.length>=265);
  assert.equal(graph('text-style-control',{range:'all'}).dates[0],'2024-08-28');
  assert.equal(graph('text-chinese',{range:'all'}).dates[0],'2024-03-27');
  assert.equal(v.meta.conflicts,5);
  const d=v.days[0],r=standings(v,d)[0];
  assert.equal(r[1],1);assert.equal(r[2],1094);assert.equal(r[3],null);
  assert.equal(atName(v.allModels[r[0]],d.date),'vicuna-13b');
  assert.match(evidence(v.data,d),/lmarena-ai\/leaderboard-dataset\/blob\/[0-9a-f]{40}\/text\/full-/);
  const y=graph(text);
  assert.match(y.lines[0].id,/v3\.2$/);
  assert.equal(atName(y.lines[0],'2026-06-01'),'deepseek-v3.2');
  assert.equal(atName(y.lines[0],'2026-12-24'),'DeepSeek-V3.2');
  assert.ok(y.models.some(item=>item.id===y.lines[0].id+'-thinking'));
  assert.ok(y.dates.at(-1)>='2026-12-24'&&y.dates.length>=99);
  assert.ok(y.dates[0]>=y.window.start);
  assert.ok(graph(text,{range:'6m'}).days.length<y.days.length);
  const year=graph(text,{range:'2023'});
  assert.ok(year.days.length>2&&year.dates.every(d=>d.startsWith('2023')));
  assert.equal(leadersOverTime(year).reduce((n,e)=>n+e.n,0),year.days.length);
  assert.equal(graph(text,{range:'custom',from:'2023-05-09',to:'2023-05-09'}).empty,true);
});

test('领先占比排除自己和并列项，单一参榜者留空，当期缺席断线',()=>{
  const rows=[[0,1,1010],[1,1,1010],[2,3,900]];
  const local={...text,meta:{...text.meta,start:'2025-01-01',end:'2025-01-08'},board:{models:[['a','A',''],['b','B',''],['c','C','']],
    days:[['2025-01-01',rows],['2025-01-06',[rows[0]]],['2025-01-08',rows]]}};
  const v=graph(local,{mode:'lead',a:'a',b:'b'});
  assert.deepEqual(v.values(v.days[0]),[50,50]);
  assert.deepEqual(v.values(v.days[1]),[null,null]);
  assert.equal(segments(v.lines[1].series,true).length,2);
  const series=['2025-01-01','2025-01-07','2025-08-01'].map(date=>({date,value:1}));
  assert.equal(segments(series,true).length,2);assert.equal(segments(series).length,3);
  assert.match(archiveCSV(v),/领先占比/);
  const {y}=axis([-.005],'score');assert.ok(y(-.005)>=0&&y(-.005)<=1);
  assert.equal(graph('aa-intelligence',{mode:'rank'}).cfg.mode,'score');
  assert.equal(graph('design-website').cfg.mode,'rank');
});

test('周采样和变动记录分开，含同日多次调价、空缺和真实零价',()=>{
  const prices=sample('prices');
  const v=graph(prices,{a:'deepseek/deepseek-chat',b:'openai/gpt-4o',range:'all'});
  assert.equal(v.dates[0],'2024-09-21');assert.ok(v.lines.every(l=>l.hits.length>=119));
  assert.deepEqual(v.values(v.days[0]),[.14,5]);
  assert.equal(prices.board.events.reduce((n,[,e])=>n+e.length,0),v.meta.changes);
  assert.ok(v.meta.changes>=6026);
  for(const [i,rows] of prices.board.events) {
    assert.ok(prices.board.models[i]);
    let last='';
    for(const [date,x,y] of rows) {
      assert.ok(dateOK(date)&&last<=date);last=date;
      for(const k of [x,y])assert.ok(k===null||Number.isFinite(k)&&k>=0);
    }
  }
  const route='deepseek/deepseek-v3.2';
  const events=graph(prices,{range:'all',a:route,metric:'mix',b:'solo'});
  assert.deepEqual(events.events.get(route).slice(0,2).map(p=>[p.date,p.output]),[['2025-12-02',.42],['2025-12-02',.4]]);
  assert.equal(events.lines[0].hits[0].value,.37);
  assert.equal(events.values(events.days[0])[0],null);
  assert.ok(v.days.some(d=>[...d.rows.values()].some(r=>r[1]===0)));
  const html=renderTrends(prices,{long:events.cfg,query:''});
  assert.match(html,/class="tr-mode"><button type="button" data-tr-metric="input"/);
  assert.match(html,/data-tr-metric="mix" aria-pressed="true"/);
  const csv=archiveCSV(events);
  assert.match(csv,/首次记录/);assert.match(csv,/报价变更/);
  assert.match(csv,/\/data\/history\/prices\.json/);
  assert.match(csv,/\/data\/output\.json/);
});

test('分享链接保留两款机型、指标和日期，非法分榜与内容安全退回',async()=>{
  const cfg=archiveState('track=text&mode=lead&range=2023&a=openai%2Fgpt-4-0314&b=solo&on=2023-12-06');
  const copy=archiveState(archiveLink(cfg).split('/').pop());
  assert.deepEqual(copy,cfg);
  const v=graph(text,copy);
  assert.equal(v.focus.date,cfg.on);assert.equal(v.lines.length,1);
  assert.match(archiveCSV(v),/2023-12-06/);
  assert.equal(archiveState('track=../../path&range=invalid&on=2025-02-29').on,'');
  assert.equal(archiveState('track=../../path').track,'text');
  const fallback=await loadArchive({track:'unknown'},async()=>catalog,null,false,async m=>unzip(m));
  assert.equal(fallback.meta.id,'text');
  const html=renderTrends(fallback,{long:archiveState('a=%3Cscript%3E'),query:'<img src=x>'});
  assert.doesNotMatch(html,/<script|<img src=x>|NaN|undefined/);
  assert.match(html,/指定分榜不存在/);assert.match(html,/&lt;img/);
});

test('分卷按需加载，支持已解压响应，校验失败可重试，刷新失败保留上次成功结果',async t=>{
  const cfg=archiveState(),m=text.meta;
  const zip=file(filePath(m));
  t.mock.method(Blob.prototype,'stream',()=>{throw Error('WebKit offline Blob unavailable');});
  t.mock.method(globalThis,'fetch',async()=>new Response(zip));
  const a=await loadArchive(cfg,async()=>catalog);
  assert.equal(a.board.id,'text');
  assert.equal((await loadArchive(cfg,()=>assert.fail(),a)).board,a.board);
  assert.equal(fetch.mock.callCount(),1);
  fetch.mock.mockImplementation(async()=>new Response(gunzipSync(zip)));
  assert.equal((await readTrack(m)).days.length,m.periods);
  fetch.mock.mockImplementation(async()=>new Response('{}'));
  const failed=await loadArchive(cfg,async()=>catalog);
  assert.match(failed.error,/未能载入/);
  await assert.rejects(loadArchive(cfg,async()=>catalog,a,true));
  const retry=await loadArchive(cfg,async()=>catalog,failed,false,async()=>text.board);
  assert.equal(retry.board.id,'text');
  assert.equal(validIndex({...catalog,tracks:[{...m,id:'../text'}]}),false);
  const na=await loadArchive(cfg,async()=>null);
  assert.match(renderTrends(na,{long:cfg}),/重试/);
});

test('压缩包与展开的内容都在发布前检查，损坏文件也会阻止发布',()=>{
  const folder=mkdtempSync(join(tmpdir(),'infodiff-public-'));
  try {
    const path=join(folder,'fixture.json.gz');
    const value='local-test-only-value';
    writeFileSync(path,gzipSync(JSON.stringify([value])));
    assert.doesNotThrow(()=>assertPublicSite(folder));
    assert.throws(()=>assertPublicSite(folder,{AI_API_KEY:value}),/疑似凭据/);
    writeFileSync(path,'no zip');
    assert.throws(()=>assertPublicSite(folder),/压缩分卷/);
  }finally {rmSync(folder,{recursive:true,force:true});}
});

test('WebKit 离线拦截 fetch 时仍可读取同路径的已缓存分榜，未访问的分卷不冒充当前分榜',async t=>{
  const props={navigator:{onLine:false,serviceWorker:{controller:{}}},location:{href:'https://example.org/infodiff/#trends/archive'},
    caches:{match:async url=>{
      assert.equal(url.origin,'https://example.org');
      if(url.pathname==='/infodiff/series/catalog.json')return Response.json(catalog);
      if(url.pathname==='/infodiff/'+filePath(text.meta).slice(2))return new Response(file(filePath(text.meta)));
      return undefined;
    }}};
  for(const [key,value] of Object.entries(props)) {
    const old=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{configurable:true,value});
    t.after(()=>{if(old)Object.defineProperty(globalThis,key,old);else delete globalThis[key];});
  }
  const fail=async()=>{throw Error('offline')};
  const network=t.mock.method(globalThis,'fetch',fail);
  const cfg=archiveState();
  const cached=await loadArchive(cfg,fail);
  assert.equal(cached.board.id,'text');
  assert.equal(network.mock.callCount(),0);
  props.navigator.onLine=true;
  assert.equal((await loadArchive(cfg,fail)).board.id,'text');
  assert.equal(network.mock.callCount(),1);
  assert.match((await loadArchive(archiveState('track=prices'),fail,cached)).error,/未能载入/);
});
