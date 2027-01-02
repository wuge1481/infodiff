import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {classicData,classicCommit,classicDigest,originalSources} from '../site/ai-classic.js';
import {currentIndex,indexExport} from '../site/consensus.js';
import {currentV2,exportV2,snapshotExport} from '../site/consensus-v2.js';
import {daily} from './fixtures/trends.mjs';

const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');

test('经典版与 77d3266 原始六源快照及当期两版算法的完整成绩一致',()=>{
  const d=classicData(),v1=currentIndex(d),v2=currentV2(d);
  assert.equal(classicCommit,'77d326681dbfe798227870b4453a566c8e6afa7d');
  assert.equal(classicDigest,'ead9f70c21aaa07b7b187a394c4a4a081b4cbfc7bea50998b24c64d4141d097d');
  assert.equal(d.date,'2026-12-28');
  assert.equal(d.updatedAt,'2026-12-27T17:34:01.919Z');
  assert.deepEqual(v2.active,['benchlm','epoch','intelligence','valsIndex','simpleBench','arcPrize']);
  assert.deepEqual([v1.ranked.length,v2.reference,v2.ranked.length,v2.watch.length],[44,44,34,61]);
  assert.deepEqual(v2.sources.map(s=>s.stats.n),[42,43,23,22,25,36]);
  assert.deepEqual(v2.ranked.slice(0,3).map(r=>[r.name,r.score.toFixed(3),r.tier,r.v1]),[
    ['GPT-6.3 Astra','1.449',1,3],['Claude Opus 5.6','1.412',1,1],['Claude Fable 5.2','1.401',1,2]
  ]);
  // 基线由 77d3266 中的 consensus.js 与 consensus-v2.js 读取同一提交的完整 airank.json 得出。
  // 包含所有名次、未舍入分数、原榜证据、标准分、分档和移除来源后的名次。浅克隆也可离线验证。
  assert.equal(hash(indexExport(v1).items),'140169a3bf7eedc88dc79d531e9f6dcb800e0f2ac90631063b05ea7f0ba4539c');
  assert.equal(hash(exportV2(d).items),'5edba310df65945bbd8e09bbf601b9079722e6371b0a4c4fd469f2474cac33fc');
});

test('历史报价、观察名单、偏好榜和下载署名保留当期信息，摘要区分原件和精简副本',async()=>{
  const d=classicData(),v=currentV2(d),out=await snapshotExport(d);
  const first=v.ranked[0];
  assert.equal(first.id,'openai/gpt-6.3-astra');
  assert.deepEqual([first.quote.priceIn,first.quote.priceOut,first.quote.tieredPrice],[8,40,true]);
  assert.equal(v.watch.filter(r=>r.listed).length,17);
  for(const key of ['arenaText','arenaChinese','arenaWebdev']){
    const board=d.boards[key];
    assert.equal(board.license,'CC BY 4.0');
    assert.equal(board.items.length,50);
    assert.ok(board.items[0].votes>0);
  }
  assert.equal(out.sources[0].credit,'Data from BenchLM.ai · CC BY-NC 4.0');
  assert.equal(out.sources[3].credit,'Vals AI · CC BY 4.0');
  assert.equal(out.sources[0].date,'2026-12-27');
  assert.equal(out.sources[0].url,'https://benchlm.ai/');
  assert.equal(out.snapshot.sha256,hash(d));
  assert.notEqual(out.snapshot.sha256,classicDigest);
  assert.deepEqual(out.referenceItems,indexExport(currentIndex(d)).items.map(({id,name,rank,score,evidence})=>
    ({id,name,rank,score,evidence})));
});

test('名次由六源原分重算，不依赖单个模型的名称或固定顺序',()=>{
  const copy=structuredClone(classicData());
  const id=currentV2(classicData()).ranked[0].id;
  for(const board of [copy.benchlm,copy.epoch,copy.intelligence]){
    board.items.find(r=>r.openRouterId===id)[board.metric]=0;
  }
  assert.notEqual(currentV2(copy).ranked[0].id,id);
  assert.equal(currentV2(classicData()).ranked[0].id,id);
});

test('实时原规则只移除替代源，原榜沿用或缺失时不补分，不改变当前快照',()=>{
  const d=daily('2027-01-02',1,[80,60,40,20],6);
  d.boards.benchGecko={...structuredClone(d.benchlm),source:'BenchGecko'};
  d.benchlm.stale=true;
  const copy=structuredClone(d);
  const strict=originalSources(d);
  assert.ok(!Object.hasOwn(strict.boards,'benchGecko'));
  assert.equal(strict.benchlm.stale,true);
  assert.equal(currentV2(strict).sources[0].reason,'沿用旧版');
  assert.deepEqual(currentV2(strict).active,['epoch','intelligence','valsIndex','simpleBench','arcPrize']);
  assert.ok(currentIndex(strict).ranked.every(r=>r.primary===2&&r.count===5));
  assert.equal(currentV2(d).active[0],'benchGecko');
  assert.equal(currentV2(originalSources({...d,benchlm:null})).active.length,5);
  assert.equal(currentV2(originalSources({...d,stale:true})).ranked.length,0);
  assert.equal(originalSources(classicData()),classicData());
  assert.deepEqual(d,copy);
});
