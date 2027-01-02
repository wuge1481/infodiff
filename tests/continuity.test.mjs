import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const fixture = new URL('./fixtures/offline.mjs', import.meta.url).href;

// 运行真实抓取入口的副本。仅子进程加载模拟器，生成文件全部留在临时目录。
function drill(t, mode, expose = false) {
  const dir = mkdtempSync(join(tmpdir(), 'infodiff-drill-'));
  t.after(() => rmSync(dir, {recursive:true, force:true}));
  mkdirSync(join(dir,'site/data'), {recursive:true});
  for (const file of ['fetch.mjs','citations.mjs','brief-pipeline.mjs','brief-language.mjs','generation.mjs','learn-update.mjs','rule-brief.mjs','config.mjs','archive.mjs','translation.mjs','steam.mjs','livebench.mjs','public-safety.mjs',
    'model-rank.mjs','model-history.mjs','rank-health.mjs','site/consensus.js','site/consensus-v2.js','site/track-record.js',
    'lab-rank.mjs','media-rank.mjs','bench-rank.mjs','reference-rank.mjs','evidence-rank.mjs','epoch-tasks.mjs','site/fair-core.js',
    'rss.mjs','papers.mjs','news-channels.mjs','site/nature.js','site/steam-facts.js','cn-rank.mjs','community-rank.mjs','hot-sources.mjs',
    'site/data/news.json','site/data/hot.json','site/data/weather.json']) {
    copyFileSync(join(root,file), join(dir,file));
  }
  const previous = {date:'2020-01-01', items:[{topic:'历史解读'}], stale:false};
  writeFileSync(join(dir,'site/data/digest.json'), JSON.stringify(previous));
  const rankings = {date:'2020-01-01',epoch:{items:[{name:'旧模型'}]}};
  writeFileSync(join(dir,'site/data/airank.json'), JSON.stringify(rankings));
  writeFileSync(join(dir,'site/data/steam.json'), JSON.stringify({myGames:{games:[{name:'昨日游戏'}]}}));
  const course={updatedAt:'2000-01-01',areas:[{id:'web'}],concepts:[],quiz:[]};
  writeFileSync(join(dir,'site/data/learn.json'),JSON.stringify(course));
  const env = {DRILL:mode, STEAM_ID:'mock-account', STEAM_API_KEY:'simulated-credential'};
  if (mode === 'success') env.PUBLISH_STEAM_LIBRARY = 'true';
  if (expose) writeFileSync(join(dir,'site/mock.js'), JSON.stringify(env.STEAM_API_KEY));
  if (mode === 'rules') env.AI_CALL_LIMIT = '0';
  if (mode !== 'no-key') env.DEEPSEEK_API_KEY = 'offline-test';
  const result = spawnSync(process.execPath, ['--import',fixture,'fetch.mjs'], {
    cwd:dir, env, encoding:'utf8', timeout:30000, maxBuffer:4*1024*1024
  });
  assert.ifError(result.error);
  if (expose) {
    assert.equal(result.status,1);
    assert.match(result.stderr,/已阻止发布/);
    assert.ok(!(result.stderr + result.stdout).includes(env.STEAM_API_KEY));
    return;
  }
  assert.equal(result.status,0,result.stderr.slice(-1200));
  const read = path => JSON.parse(readFileSync(join(dir,path),'utf8'));
  assert.equal(read('site/data/news.json').perSubMax,18,'分类上限需随实际抓取写入新闻快照');
  if (['rules','success'].includes(mode)) {
    assert.match(result.stderr,/入库前隔离外部候选 [1-9]/);
    assert.doesNotMatch(result.stderr+result.stdout,/隔离测试专用样本|q{30}/);
    for(const name of ['news','digest','daily']) {
      assert.doesNotMatch(JSON.stringify(read('site/data/'+name+'.json')),/隔离测试专用样本|q{30}/);
    }
  }
  const library = read('site/data/steam.json').myGames;
  assert.equal(library,null,'旧版公开变量也不能启用个人库，不能沿用上期列表');
  const calls = read('model-calls.json');
  if (mode === 'no-key' || mode === 'rules') assert.deepEqual(calls,[]);
  else assert.deepEqual([...new Set(calls)],['https://api.deepseek.com/chat/completions']);
  const {calls:used,limit}=read('site/data/meta.json').ai;
  assert.equal(calls.length,used,'每周通识补充也计入本轮模型开销');
  assert.ok(used<=limit);
  if (mode==='success') assert.match(result.stdout,/learn-update: 本轮没有通过校验/);
  assert.deepEqual(read('site/data/learn.json'),course);
  assert.ok(read('site/data/meta.json').newsCount > 0, '信源中断后应保留已有新闻');
  assert.ok(read('site/data/hot.json').platforms.some(p=>p.stale && p.items.length));
  const digest = read('site/data/digest.json');
  const ai = read('site/data/airank.json');
  if (mode === 'no-key') {
    assert.deepEqual(ai.text.items.map(r=>[r.priceIn,r.priceOut,r.free]),[
      [null,null,null], [0,0,true], [0.001,0,false], [null,null,null]
    ]);
  } else {
    assert.deepEqual(ai,{...rankings,stale:true},'全部榜单来源失败时保留原日期与内容');
  }
  if (mode === 'rules') {
    assert.equal(read('site/data/meta.json').ai.mode,'rules');
    assert.equal(digest.method,'rules');
    assert.equal(digest.stale,false);
    assert.equal(digest.items[0].sources[0].url,'https://offline.invalid/item');
    assert.equal(digest.items[0].topic,'开源软件可持续性研讨会发布日程');
  } else if (mode === 'success') {
    assert.equal(digest.items[0].topic,'模拟解读');
    assert.equal(digest.items[0].sources[0].url,'https://offline.invalid/item');
    assert.equal(digest.process.review,'rules');
    assert.equal(digest.stale,false);
  } else {
    assert.deepEqual(digest,{...previous,stale:true});
  }
}

test('仅配置 DeepSeek 时可以独立生成简报', t=>drill(t,'success'));
test('DeepSeek 返回 503 时保留旧简报和原日期', t=>drill(t,'unavailable'));
test('没有任何模型密钥时保留新闻、热搜和旧简报', t=>drill(t,'no-key'));
test('抓取完成时拦截公开目录中误写的本轮密钥', t=>drill(t,'success',true));
test('AI 限额归零后不请求接口，仍用新材料生成可核实的规则简报', t=>drill(t,'rules'));
