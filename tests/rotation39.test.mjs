import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {dailyHistory} from '../site/study-bank.js';
const data=JSON.parse(readFileSync(new URL('../site/data/learn.json',import.meta.url),'utf8'));
test('往期推荐依据当日的公开题库还原，题库扩充不改变过去，也不虚构旧版练习',()=>{
  const editions=data.rotation;
  for(const key of ['concepts','quiz']){
    assert.deepEqual(editions.flatMap(r=>r[key]),data[key].map(x=>x.id));
    assert.equal(new Set(data[key].map(x=>x.id)).size,data[key].length);
  }
  assert.equal(dailyHistory(data,'2026-12-21'),null);
  assert.equal(dailyHistory(data,'2026-02-29'),null);
  assert.equal(dailyHistory(data,'2026-12-26').concept,'phishing');
  assert.equal(dailyHistory(data,'2026-12-26').question,'');
  assert.equal(dailyHistory(data,'2026-12-27').concept,'firewall');
  const today=dailyHistory(data,'2026-12-28');
  assert.equal(today.weekly.length,5);
  assert.equal(today.question,'q-code-1');
  assert.equal(today.concept,'malware');
  const after=structuredClone(data);
  after.rotation.push({since:'2030-01-05',concepts:['next-card'],quiz:['new-question']});
  assert.deepEqual(dailyHistory(after,'2026-12-28'),today);
  assert.deepEqual(after.rotation.slice(0,3).map(r=>r.quiz.length),[20,4,25]);
});
