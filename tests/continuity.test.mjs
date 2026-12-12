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
function drill(t, mode) {
  const dir = mkdtempSync(join(tmpdir(), 'infodiff-drill-'));
  t.after(() => rmSync(dir, {recursive:true, force:true}));
  mkdirSync(join(dir,'site/data'), {recursive:true});
  for (const file of ['fetch.mjs','config.mjs','archive.mjs','translation.mjs',
    'site/data/news.json','site/data/hot.json','site/data/weather.json']) {
    copyFileSync(join(root,file), join(dir,file));
  }
  const previous = {date:'2020-01-01', items:[{topic:'历史解读'}], stale:false};
  writeFileSync(join(dir,'site/data/digest.json'), JSON.stringify(previous));
  const env = {DRILL:mode};
  if (mode !== 'no-key') env.DEEPSEEK_API_KEY = 'offline-test';
  const result = spawnSync(process.execPath, ['--import',fixture,'fetch.mjs'], {
    cwd:dir, env, encoding:'utf8', timeout:30000, maxBuffer:4*1024*1024
  });
  assert.ifError(result.error);
  assert.equal(result.status,0,result.stderr.slice(-1200));
  const read = path => JSON.parse(readFileSync(join(dir,path),'utf8'));
  const calls = read('model-calls.json');
  if (mode === 'no-key') assert.deepEqual(calls,[]);
  else assert.deepEqual([...new Set(calls)],['https://api.deepseek.com/chat/completions']);
  assert.ok(read('site/data/meta.json').newsCount > 0, '信源中断后应保留已有新闻');
  assert.ok(read('site/data/hot.json').platforms.some(p=>p.stale && p.items.length));
  const digest = read('site/data/digest.json');
  if (mode === 'success') {
    assert.equal(digest.items[0].topic,'模拟解读');
    assert.equal(digest.stale,false);
  } else {
    assert.deepEqual(digest,{...previous,stale:true});
  }
}

test('仅配置 DeepSeek 时可以独立生成简报', t=>drill(t,'success'));
test('DeepSeek 返回 503 时保留旧简报和原日期', t=>drill(t,'unavailable'));
test('没有任何模型密钥时保留新闻、热搜和旧简报', t=>drill(t,'no-key'));
