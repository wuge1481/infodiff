import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchModelRank, hasRankings, AIRANK_VERSION, benchArchive } from '../model-rank.mjs';

const model = {
  name:'Anthropic: Test 2.0', id:'anthropic/test-2.0', canonical_slug:'anthropic/test-2.0-20260314',
  pricing:{prompt:'0.000002', completion:'0.00001'}, is_open_weight:false, context_length:4096,
  architecture:{input_modalities:['text','image'],output_modalities:['text']},
  benchmarks:{
    design_arena:[
      {arena:'models',category:'website',rank:3,elo:1300,win_rate:78.5},
      {arena:'models',category:'gamedev',rank:1,elo:1444},
      {arena:'models',category:'image',rank:4,elo:1210},
      {arena:'agents',category:'codetovideo',rank:2,elo:1312},
      {arena:'models',rank:1,elo:1500}, {arena:'models',category:'website',rank:-1,elo:123},
      {arena:'agents',category:'image',rank:1,elo:1400},
    ],
    artificial_analysis:{intelligence_index:60, multilingual_index:44},
  },
};
const sample = {
  rank:3, model:'Test 2.0', creator:'Anthropic', slug:'test-2-0',
  sourceType:'Proprietary', score:88.46, scoreInterval90:{lower:87.5,upper:89.5},
  url:'https://benchlm.ai/models/test-2-0', evidenceStatus:'supported', trustedBenchmarkCount:24,
};
const benchlm = {
  license:'CC BY-NC 4.0', generatedAt:'2026-11-20T00:12:34Z',
  items:[sample,{...sample,rank:5,model:'Test 2.0 Pro'},{...sample,rank:6,creator:'Other'}],
  categories:{coding:[{...sample,rank:1,category:'coding',displayScore:88.46,score:92.23}]},
};
const csv = [
  'Model,Display name,eci,eci_ci_low,eci_ci_high,date,Organization,Country (of organization),Model accessibility,Accessibility group,model_versions',
  'test,Test 2.0,107.42,104,109,2026-03-14,Anthropic,United States of America,API access,Closed weights,"v1,v2"',
  '"Demo, ""v2""",,107.43,103.4,109.9,2026-03-22,"Lab, Inc",France,Download,Open weights,',
  'Empty,Missing,,,,,Lab,France,API access,Closed weights,',
].join('\r\n');

const gecko={source:'BenchGecko',as_of:new Date().toISOString().slice(0,10),
  attribution:'Source: BenchGecko',meta:{page:1,limit:200,total:24},data:Array.from({length:24},(_,i)=>({
    provider:'Anthropic',name:i?'Sample '+i:'Test 2.0',slug:'sample-'+i,avg_score:91-i,rank:i+1
  }))};
function snapshot({models=[model], index=gecko, epoch=csv, live, calls=[], ...options}={}) {
  return fetchModelRank({
    async readJSON(url) {
      calls.push(url);
      if (url.includes('openrouter.ai')) return {data:models};
      if (url.includes('benchgecko.ai')) return index;
      if (live && url.includes('api.github.com')) return Object.keys(live).map(name=>({url:name,name}));
      if (live?.[url]) return {content:Buffer.from(live[url]).toString('base64')};
      throw new Error('offline');
    },
    async readText(url) {
      calls.push(url);
      if (url.includes('epoch.ai')) return epoch;
      throw new Error('offline');
    },
    ...options,
  });
}

test('DesignArena 分赛道保留上游名次，只接受有效评分和确切的赛道',async()=>{
  const board = await snapshot();
  assert.equal(board.text.category,'website');
  assert.equal(board.text.items.length,1);
  assert.equal(board.text.items[0].rank,3);
  assert.equal(board.text.items[0].winRate,78.5);
  assert.equal(board.image.items[0].rank,4);
  assert.equal(board.image.items.length,1);
  assert.equal(board.boards.arena_models_gamedev.items[0].elo,1444);
  assert.equal(board.boards.arena_agents_codetovideo.items[0].rank,2);
  assert.equal(board.video,null);
  assert.equal(board.landscape,null);
  assert.equal(board.intelligence.items[0].intelligence,60);
  assert.equal(board.boards.aa_multilingual_index.items[0].intelligence,44);
  assert.match(board.text.url,/website$/);
  assert.match(board.text.dataUrl,/openrouter/);
  assert.ok(Date.parse(board.text.updatedAt));
});

test('按模型版本去重并保留真实报价，免费渠道、开放权重和模型卡相互独立',async()=>{
  const variant = {...model,id:model.id+':batch',pricing:{prompt:0,completion:0}};
  const free = {...variant,id:model.id+':free'};
  const other = {...model,id:'other/open',name:'Other: Open',canonical_slug:'other/open',hugging_face_id:'other/Open',
    is_open_weight:true,pricing:{prompt:-1,completion:''}};
  const board = await snapshot({models:[variant,free,model,other]});
  const [first,second] = board.intelligence.items;
  assert.deepEqual(board.intelligence.items.map(x=>x.rank),[1,1]);
  assert.equal(first.priceIn,2);
  assert.equal(first.priceOut,10);
  assert.equal(first.free,false);
  assert.equal(first.freeUrl,'https://openrouter.ai/anthropic/test-2.0:free');
  assert.equal(first.open,false);
  assert.equal(second.hfId,'other/Open');
  assert.equal(second.open,true);
  assert.equal(second.free,null);
  assert.equal(second.priceIn,null);
  assert.equal(second.priceOut,null);
});

test('BenchLM 授权旧档保留厂商、名次、分类分、证据与区间，精确跨源匹配价格',()=>{
  const board = benchArchive(benchlm,[model]);
  const [first,pro,other] = board.benchlm.items;
  assert.equal(first.name,sample.model);
  assert.equal(first.company,sample.creator);
  assert.equal(first.url,sample.url);
  assert.equal(first.rank,3);
  assert.equal(first.score,88.46);
  assert.deepEqual(first.scoreInterval90,sample.scoreInterval90);
  assert.equal(first.evidenceStatus,'supported');
  assert.equal(first.trustedBenchmarkCount,24);
  assert.equal(first.priceIn,2);
  assert.equal(first.priceUrl,'https://openrouter.ai/anthropic/test-2.0');
  assert.equal(first.contextLength,4096);
  assert.equal(pro.priceIn,undefined);
  assert.equal(other.priceIn,undefined);
  assert.equal(board.benchlm.date,'2026-11-20');
  assert.equal(board.benchlm.license,'CC BY-NC 4.0');
  assert.equal(board.benchlm_coding.items[0].score,92.23);
  const duplicate = {...model,id:'anthropic/test-variant',canonical_slug:'anthropic/test-variant'};
  const ambiguous = benchArchive(benchlm,[model,duplicate]);
  assert.equal(ambiguous.benchlm.items[0].priceIn,undefined);
});

test('ECI 按原始精度排名，正确解析机构国家列、引号、带逗号的模型名与权重信息',async()=>{
  const {epoch} = await snapshot();
  const [first,second] = epoch.items;
  assert.equal(epoch.items.length,2);
  assert.equal(first.name,'Demo, "v2"');
  assert.equal(first.company,'Lab, Inc');
  assert.equal(first.country,'法国');
  assert.equal(first.open,true);
  assert.equal(first.eci,107.43);
  assert.equal(first.eciLow,103.4);
  assert.equal(second.country,'美国');
  assert.equal(second.priceOut,10);
  assert.equal(second.releaseDate,'2026-03-14');
  assert.equal(second.open,false);
});

test('LiveBench 按同一日期的分类表先求分类均分，再等权汇总，忽略缺失整个类别的模型',async()=>{
  const live = {
    'table_2026_06_25.csv':'model,m1,m2,c1\nA,50,50,100\nB,100,100,40\nC,100,100,\nD,,80,90',
    'categories_2026_06_25.json':'{"Math":["m1","m2"],"Code":["c1"]}',
  };
  const {livebench} = await snapshot({live});
  assert.deepEqual(livebench.items.map(x=>[x.model,x.overall]),[['D',85],['A',75],['B',70]]);
  assert.deepEqual(livebench.items[1].categories,{Math:50,Code:100});
  assert.equal(livebench.date,'2026-06-25');
  assert.match(livebench.categoriesUrl,/categories_2026_06_25.json$/);
});

test('LiveBench API 限流时读取官方页面默认版本，精确匹配推理配置，保留评分独立性',async()=>{
  const paths = {
    'App.js':"const [selectedDate, setSelectedDate] = useState('2026-06-25');",
    'table_2026_06_25.csv':'model,a,b\nTest-high,80,90\nTest-plus,60,70',
    'categories_2026_06_25.json':'{"A":["a"],"B":["b"]}',
    'modelLinks.js':[
      'export const modelLinks = {',
      '    "Test": {organization: "OpenAI", url: "https://example.org/model", variants: [{rawName: "Test-high"}]},',
      '    "Other": {organization: "Other"},',
      '};',
    ].join('\n'),
  };
  const {livebench} = await snapshot({
    async readText(url) { return paths[url.split('/').pop()] || ''; },
  });
  assert.equal(livebench.date,'2026-06-25');
  const [high,plus] = livebench.items;
  assert.equal(high.company,'OpenAI');
  assert.equal(high.url,'https://example.org/model');
  assert.equal(high.open,null);
  assert.equal(plus.company,'未知');
  assert.equal(plus.overall,65);
});

test('单源失败只沿用该源的原始时间，同日只重试失效项，全失败没有新榜',async()=>{
  const previous = {...await snapshot(),schemaVersion:AIRANK_VERSION};
  const archived=benchArchive(benchlm,[model]);
  previous.benchlm={...archived.benchlm,updatedAt:benchlm.generatedAt};
  previous.boards.benchlm_coding=archived.benchlm_coding;
  const partial = await snapshot({previous,index:{}});
  assert.deepEqual(partial.boards.benchGecko,{...previous.boards.benchGecko,stale:true});
  assert.equal(partial.benchlm.stale,true);
  assert.equal(partial.boards.benchlm_coding.stale,true);
  assert.equal(partial.benchlm.updatedAt,previous.benchlm.updatedAt);
  assert.ok(!partial.text.stale);
  const calls = [];
  const retried = await snapshot({previous:{...partial,schemaVersion:AIRANK_VERSION},retry:true,calls});
  assert.ok(retried.benchlm.stale);
  assert.equal(retried.benchlm.updatedAt,benchlm.generatedAt);
  assert.ok(!retried.boards.benchGecko.stale);
  assert.equal(retried.boards.benchGecko.items[0].priceIn,2);
  assert.equal(calls.filter(url=>url.includes('benchgecko.ai')).length,1);
  assert.ok(!calls.some(url=>url.includes('benchlm.ai')));
  assert.equal(retried.epoch.updatedAt,partial.epoch.updatedAt);
  assert.ok(!calls.some(url=>url.includes('epoch.ai')));
  const failed = await snapshot({previous,index:{},epoch:'',models:[]});
  assert.equal(hasRankings(failed),false);
  const legacy = await snapshot({previous:{...previous,schemaVersion:4},models:[]});
  assert.equal(legacy.text,null);
});
