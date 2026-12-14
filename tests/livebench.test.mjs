import test from 'node:test';
import assert from 'node:assert/strict';
import { loadLiveBench } from '../livebench.mjs';

const prior = {source:'LiveBench',date:'2026-06-25',items:[{model:'旧记录',rank:1,overall:83}]};
const offline = async()=>{throw new Error('HTTP 403')};
const read = csv=>async url=>url==='latest'
  ? {content:Buffer.from(csv).toString('base64')}
  : [{name:'table_2026_09_12.csv',url:'older'},{name:'table_2026_12_12.csv',url:'latest'}];

test('LiveBench 请求失败时优先保留当前快照，空榜时回查一次历史',async()=>{
  let calls=0;
  const recover = ()=>{calls++;return prior};
  const first = await loadLiveBench(offline,null,recover,()=>{});
  const again = await loadLiveBench(offline,first,recover,()=>{});
  assert.equal(calls,1);
  assert.deepEqual(again,first);
  assert.match(first.source,/沿用/);
  assert.equal(first.stale,true);
  assert.equal(first.date,prior.date);
  assert.deepEqual(first.items,prior.items);
  assert.equal(await loadLiveBench(offline,null,()=>null,()=>{}),null);
});

test('LiveBench 空文件或没有评分的表格不覆盖旧榜，恢复后清除沿用标记',async()=>{
  const old = await loadLiveBench(read('model,a,b\nX,,nan'),prior,null,()=>{});
  assert.equal(old.stale,true);
  const board = await loadLiveBench(read('model,a,b\r\nA,0,100\r\nB,90,\r\nC,,'),old,null,()=>{});
  assert.equal(board.date,'2026-12-12');
  assert.equal(board.source,'LiveBench');
  assert.equal(board.stale,undefined);
  assert.deepEqual(board.items.map(r=>[r.rank,r.model,r.overall]),[[1,'B',90],[2,'A',50]]);
});
