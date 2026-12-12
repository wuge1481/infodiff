import test from 'node:test';
import assert from 'node:assert/strict';
import { boardDateAt, beijingDate, precedingDay, selectSnapshot, belongsTo } from '../archive.mjs';

const day='2026-12-11';
const prior={date:day,items:[{topic:'当日'}]};
const late={date:'2026-12-12',items:[{topic:'次日'}]};

test('北京零点后两小时仅日榜归属前一天',()=>{
  assert.equal(beijingDate('2026-12-11T16:00:00Z'),'2026-12-12');
  assert.equal(boardDateAt('2026-12-11T16:00:00Z'),day);
  assert.equal(boardDateAt('2026-12-11T17:59:59Z'),day);
  assert.equal(boardDateAt('2026-12-11T18:00:00Z'),'2026-12-12');
  assert.equal(boardDateAt('2026-12-31T16:00:00Z'),'2026-12-31');
  assert.equal(precedingDay('2024-03-01',1),'2024-02-29');
});

test('次日简报和旧数据无法覆盖正确归档',()=>{
  for(const candidate of [late, {...prior,stale:true}, {...prior,items:[]},null]){
    assert.equal(selectSnapshot(day,'digest.json',candidate,prior,assert.fail),prior);
  }
  assert.equal(selectSnapshot(day,'daily.json',prior,late,assert.fail),prior);
});

test('回填只接受日期正确的原始快照',()=>{
  assert.equal(selectSnapshot(day,'digest.json',late,null,()=>prior),prior);
  assert.equal(selectSnapshot(day,'digest.json',late,null,()=>late),null);
  assert.equal(belongsTo(day,'news.json',{updatedAt:'2026-12-11T15:59:59Z'}),true);
  assert.equal(belongsTo(day,'news.json',{updatedAt:'2026-12-11T16:00:00Z'}),false);
});
