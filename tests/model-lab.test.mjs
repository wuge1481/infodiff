import test from 'node:test';
import assert from 'node:assert/strict';
import {buildLab, selectedRows, readSettings, suggest, estimate, profileCost, weighted, tracks} from '../site/model-metrics.js';
import {renderModelLab} from '../site/model-lab.js';
import {hardware} from '../site/model-cards.js';
import {summaryBoard, fetchModelRank} from '../model-rank.mjs';

const sample=(id,score)=>({name:id,openRouterId:'example/'+id,company:'Example',score,priceIn:1,priceOut:2});
const benchlm={metric:'score',items:[sample('a',96),sample('b',92),sample('c',92),sample('d',85)]};
const epoch={metric:'eci',items:[{...sample('b',0),eci:101},{...sample('a',0),eci:89},{...sample('x',0),eci:70}]};
const settings=readSettings({weights:{benchlm:1,epoch:1}});
const fixture={benchlm,epoch};
const rates=[
  'Last updated on November 30, 2026','',
  '|Model|Hallucination Rate|Factual Consistency Rate|Answer Rate|Average Summary Length (Words)|',
  '|----|----:|----:|----:|----:|',
  '|org/one|5 %|95 %|80 %|20.7|','|org/two|2 %|98 %|95 %|39|','|org/three|2 %|98 %|76 %|52|',
].join('\n');
test('摘要评估只读取指定表，校验互补百分数和回答率，按一致率排序并保留并列',()=>{
  const b=summaryBoard(rates);
  assert.equal(b.date,'2026-11-30');
  assert.deepEqual(b.items.map(i=>i.rank),[1,1,3]);
  assert.equal(b.items[0].name,'org/two');
  assert.equal(b.items[0].avgWords,39);
  for(const bad of [rates.replace('5 %|95','8 %|95'),rates.replace('80 %','102 %'),
    rates.replace('org/three','org/one'),rates.replace('November','xx'),rates.replace('Factual','x')]) {
    assert.throws(()=>summaryBoard(bad));
  }
  const db=buildLab({boards:{summaryConsistency:b}});
  const ranked=selectedRows(db,readSettings({track:'trust',minAnswer:90}));
  assert.equal(ranked.total,1);
  assert.equal(ranked.results[0].score,98);
});
test('零报价原路由保留自己的限制，不能借用付费渠道上下文。专题缺失时保留原日期',async()=>{
  const row={canonical_slug:'org/demo',name:'Demo',context_length:64000,top_provider:{max_completion_tokens:4000},
    architecture:{output_modalities:['text']},pricing:{prompt:'0',completion:'0'}};
  const models=[{...row,id:'org/model',pricing:{prompt:'0.001',completion:'0.001'}},
    {...row,id:'org/model:free',context_length:5000},{...row,id:'org/other',pricing:{...row.pricing,request:'0.003'}},
    {...row,id:'org/empty',pricing:{}},{...row,id:'org/foo:batch'}];
  const run=async(previous,ok=true)=>fetchModelRank({previous,
    readJSON:async url=>{if(url.includes('openrouter.ai') && ok) return {data:models};throw new Error('offline');},
    readText:async url=>{
      if (!ok) throw new Error('offline');
      if (url.includes('vectara')) return rates;
      if (url.includes('datasets-server')) {
        const query=new URL(url).searchParams;
        assert.equal(query.get('where'),'"category"=\'chinese\'');
        return JSON.stringify({rows:[{row:{category:'chinese',rank:1,rating:1500,
          model_name:'Model-A',leaderboard_publish_date:'2026-11-18',vote_count:125}}]});
      }
      throw new Error('offline');
    }
  });
  const r=await run();
  assert.equal(r.boards.freeApi.items.length,1);
  const free=r.boards.freeApi.items[0];
  assert.equal(free.contextLength,5000);
  assert.equal(free.maxOutputTokens,4000);
  assert.equal(free.model,'org/model:free');
  assert.equal(r.boards.arenaChinese.items[0].votes,125);
  const fallback=await run({...r,schemaVersion:5},false);
  for (const k of ['freeApi','arenaChinese','summaryConsistency']) {
    assert.ok(fallback.boards[k].stale);
    assert.equal(fallback.boards[k].updatedAt,r.boards[k].updatedAt);
  }
});
test('按同榜的中位名次处理并列，缺测不算零分，搜索保持总排名',()=>{
  const db=buildLab(fixture);
  assert.equal(db.matrix.get('router/example/b').benchlm,50);
  assert.equal(db.matrix.get('router/example/d').benchlm,0);
  const a=selectedRows(db,settings);
  assert.equal(a.total,2);
  assert.deepEqual(a.results.map(r=>r.score),[75,75]);
  assert.deepEqual(a.results.map(r=>r.rank),[1,1]);
  const q=selectedRows(db,{...settings,weights:{benchlm:70,epoch:30}},'example/b');
  assert.equal(q.results.length,1);
  assert.equal(q.results[0].rank,2);
  assert.equal(weighted({epoch:50},settings.weights),null);
  assert.equal(weighted({epoch:30},{}),null);
  assert.equal(selectedRows(db,{...settings,weights:{benchlm:0}}).total,0);
});
test('按实际 token 数试算，未知价或总价为零时不计算性价比',()=>{
  assert.equal(profileCost(sample('a',1),settings),1.5);
  assert.equal(profileCost({priceIn:1},settings),null);
  assert.equal(profileCost({priceIn:-1,priceOut:0},settings),null);
  assert.equal(selectedRows(buildLab(fixture),{...settings,track:'value',input:0,output:0}).total,0);
  assert.equal(selectedRows(buildLab(fixture),{...settings,track:'value'}).results[0].score,50);
});
test('本地显存按文件字节和上下文筛选，不能推定未发布的量化版本',()=>{
  const a=suggest('我有一张 16GB 显卡，希望免费在本地中文写作');
  const {settings:s}=a;
  assert.equal(s.vram,16);
  assert.equal(s.track,'local');
  const large=hardware.items.at(-2);
  const r=estimate(large,s);
  assert.equal(r.format,'Q4_K_M');
  assert.equal(r.kv,2*2*8192*40*8*128);
  assert.equal(estimate(large,{...s,variant:'Q8_0'}),null);
  assert.equal(estimate(hardware.items[0],{...s,variant:'Q4_K_M'}),null);
  assert.equal(estimate(large,{...s,vram:4}),null);
  assert.equal(selectedRows(buildLab({}),s).results[0].profile.name,'Qwen3-14B');
  assert.equal(suggest('免费 API').settings.track,'free');
  assert.equal(suggest('摘要不要有幻觉').settings.track,'trust');
  assert.equal(suggest('编程性价比').settings.track,'value');
  assert.equal(suggest('图生视频').settings.media,'imageToVideo');
  assert.equal(suggest('别的内容'),null);
});
test('进步速度采用同品牌同系列相邻发布日，区分配置与负增长',()=>{
  const model=(name,eci,day,company='OpenAI')=>({name,company,eci,releaseDate:day});
  const series={epoch:{metric:'eci',items:[model('GPT-4',42,'2026-01-01'),model('GPT-5',40,'2026-01-31'),
    model('GPT-6',48,'2026-02-15'),model('GPT-6 Pro',68,'2026-02-01'),model('GPT-7',78,'2026-02-28','Other')]}};
  const a=selectedRows(buildLab(series),readSettings({track:'growth'}));
  assert.equal(a.total,2);
  assert.equal(a.results[0].score,16);
  assert.equal(a.results[1].score,-2);
  assert.equal(a.results[1].change.versions.length,3);
});
test('快照缺失时只显示标记日期的参考资料，设置和模型名等外部字段不可插入 HTML',()=>{
  const db=buildLab({});
  assert.ok(db.boards.get('arenaChinese').sample);
  assert.equal(selectedRows(db,readSettings({track:'zh',freshOnly:true})).results.length,0);
  assert.deepEqual(readSettings({track:'__proto__',weights:{epoch:-1},vram:5555}),readSettings());
  const data={benchlm:{title:'<img src=x>',url:'javascript:bad()',items:[{name:'<script>demo',company:'"><svg onload=x>'}]}};
  const state={query:''};
  renderModelLab(data,state);
  const lab=state.modelLab;
  lab.opened=new Set(lab.db.profiles.keys());
  for(const track of Object.keys(tracks)) {
    lab.s.track=track;
    const page=renderModelLab(data,state);
    assert.doesNotMatch(page,/<script>|<img src=x>|<svg onload|javascript:|NaN|undefined/);
    if (track==='all') assert.match(page,/&lt;script&gt;demo/);
  }
});
