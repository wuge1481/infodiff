import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {personalResult} from '../ops/benchlm-personal.mjs';
import {daily} from './fixtures/trends.mjs';

const day='2027-01-02';
const snapshot=()=>{
  const d=daily(day,1,[80,60,40,20],6);
  d.benchlm.stale=true;
  d.boards.benchGecko={...d.benchlm,stale:false,source:'BenchGecko'};
  return d;
};
const page=()=>({surface:'overall',dataAsOf:day,pagination:{offset:0},
  items:Array.from({length:60},(_,i)=>({modelKey:'m'+(i+1),name:'微星 '+(i+1),creator:'月球',rank:i+1,score:92-i}))});
const input=async()=>'test'.repeat(5);

test('本人复算只向固定数据接口发送一次口令，呈现原六源，公开快照不变',async()=>{
  const d=snapshot(),original=structuredClone(d),calls=[];
  const request=async(url,opt)=>{
    calls.push(url);
    assert.equal(opt.credentials,'omit');
    assert.equal(opt.redirect,'error');
    assert.equal(opt.cache,'no-store');
    if(calls.length===1){
      assert.deepEqual(opt.headers,{});
      assert.equal(url,'https://wuge1481.github.io/infodiff/data/airank.json');
      return {ok:true,json:async()=>d};
    }
    assert.equal(url,'https://data.benchlm.ai/v1/rankings/current?surface=overall&limit=60');
    assert.equal(opt.headers.Authorization,'Bearer '+await input());
    return Response.json(page());
  };
  const text=await personalResult(input,request,day);
  assert.equal(calls.length,2);
  assert.match(text,/Data by BenchLM/);
  assert.match(text,/4 个参照模型/);
  assert.match(text,/1\tT1\t1\.342\t100\.0\t6\t微星 1/);
  assert.doesNotMatch(text,/BenchGecko|testtest|modelKey|Authorization/);
  assert.deepEqual(original,d);
});

test('未授权、超额、旧版、非综合榜、缺项及接口失败均不退回替补算分，也不暴露请求内容',async()=>{
  for(const code of [401,403,429,503,302]){
    const read=async url=>url.includes('github.io')?Response.json(snapshot()):new Response(await input(),{status:code});
    await assert.rejects(()=>personalResult(input,read,day),e=>!e.message.includes('test')&&/未通过|达到|未返回/.test(e.message));
  }
  const request=async url=>{if(url.includes('github.io'))return Response.json(snapshot());throw Error(await input())};
  await assert.rejects(()=>personalResult(input,request,day),/无法连接/);
  for(const mutate of [(p,d)=>d.epoch.stale=true,p=>p.surface='coding',p=>p.dataAsOf='2026-02-28',
    p=>p.items.pop(),p=>p.items[1].name=p.items[2].name,p=>p.items[2].score=null,p=>p.items[1].name='x\u001b[0m']){
    const p=page(),d=snapshot();mutate(p,d);
    await assert.rejects(()=>personalResult(input,async u=>Response.json(u.includes('github.io')?d:p),day),/未生成/);
  }
  let prompts=0;
  await assert.rejects(()=>personalResult(()=>prompts++,async()=>Response.json(snapshot()),'2027-01-10'),/未生成/);
  assert.equal(prompts,0);
});
test('禁止在非交互任务或管道中执行个人复算',()=>{
  const bin=fileURLToPath(new URL('../ops/benchlm-personal.mjs',import.meta.url));
  const r=spawnSync(process.execPath,[bin],{encoding:'utf8',input:'',timeout:5000});
  assert.equal(r.status,1);
  assert.match(r.stderr,/仅支持本机交互终端/);
  assert.equal(r.stdout,'');
});
