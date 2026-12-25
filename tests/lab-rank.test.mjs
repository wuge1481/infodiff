import test from 'node:test';
import assert from 'node:assert/strict';
import { arenaBoard, labBoards } from '../lab-rank.mjs';

const day = '2026-01-27';
const hf = (extras = {}) => JSON.stringify({
  rows: [
    { model_name: 'B', rank: 2, rating: 1030, license: 'Community' },
    { model_name: 'C', rank: 1, rating: 1100, category: 'coding' },
    { model_name: 'A', rank: 1, rating: 1040.256, vote_count: 130, license: 'Proprietary',
      organization: 'Lab', rating_lower: 1020.174, rating_upper: 1060.338, ...extras },
  ].map(row => ({ row: { category: 'overall', leaderboard_publish_date: day, ...row } })),
});

function vals(url) {
  const ld = [{ '@type': 'Dataset', url, dateModified: day, license: 'https://creativecommons.org/licenses/by/4.0/' }];
  return `<script type="application/ld+json">${JSON.stringify(ld)}</script>
    <table><tr><td>99%</td></tr></table>
    <table aria-labelledby="benchmark-leaderboard-title">
      <thead><tr><th scope="col">Rank</th><th scope="col">Model</th><th scope="col">Accuracy</th>
      <th scope="col">Cost / Test</th><th scope="col">Duration / Test</th></tr></thead>
      <tbody><tr><td>1</td><th scope="row"><a href="/models/google_example">A &amp; B</a></th>
      <td>65.02%</td><td>$0.00</td><td>4m05s</td></tr></tbody>
    </table>`;
}

function swe() {
  const results = [
    { name: 'M (high)', model_display: 'M', model_org: 'Lab', agent: 'mini-SWE-agent', date: day,
      os_model: false, os_system: true, resolved: 65, reasoning_effort: 'high', checked: null },
    { name: 'A + M', agent: 'A', model_display: 'M', resolved: 80, date: '2025-01-01' },
    { name: 'B + M', agent: 'B', model_display: 'M', resolved: 80, date: '2026-02-01' },
  ];
  const data = [{ name: 'Lite', results: [{ name: 'Other', resolved: 100 }] }, { name: 'Verified', results }];
  return `<script type="application/json" id="leaderboard-data">${JSON.stringify(data)}</script>`;
}

const fixture = url => url.includes('huggingface') ? hf() : url.includes('vals.ai') ? vals(url) : swe();

test('Arena 按官方分类和名次取分，保留区间及协议，不对未知许可推断开源', async () => {
  const board = await arenaBoard(fixture, { config: 'text_style_control' });
  assert.equal(board.date, day);
  assert.deepEqual(board.items.map(r => [r.name, r.rank, r.score, r.open]), [['A', 1, 1040.26, false], ['B', 2, 1030, undefined]]);
  const { lower, upper, votes } = board.items[0];
  assert.deepEqual([lower, upper, votes], [1020.17, 1060.34, 130]);
  const track = await arenaBoard(fixture, { config: 'text_style_control', category: 'coding' });
  assert.deepEqual(track.items.map(r => r.name), ['C']);
  for (const data of [hf({ rating: null }), hf({ leaderboard_publish_date: '2026-02-30' }),
    hf({ leaderboard_publish_date: '2026-01-29' }), ' '.repeat(524289), '{"rows":[]}']) {
    await assert.rejects(arenaBoard(async () => data, { config: 'webdev' }));
  }
});

test('八榜共用七次读取，Vals 取完整表，Verified 保留并列名次并拆分 Bash Only', async () => {
  let active = 0, peak = 0;
  const calls = [];
  const boards = await labBoards(async (url, options) => {
    calls.push({ url, ...options });
    peak = Math.max(peak, ++active);
    await Promise.resolve();
    active--;
    return fixture(url);
  });
  assert.equal(Object.keys(boards).length, 8);
  assert.equal(peak, 2);
  assert.equal(calls.length, 7);
  assert.ok(calls.every(c => c.timeoutMs <= 15000 && c.maxBytes > 0 && !c.headers.Authorization));
  assert.deepEqual(calls.slice(0, 2).map(c => new URL(c.url).searchParams.get('config')), ['text_style_control', 'webdev']);
  const v = boards.valsLegal;
  assert.equal(v.date, day);
  assert.equal(v.unit, '%');
  assert.equal(v.license, 'CC BY 4.0');
  assert.deepEqual(v.items, [{ rank: 1, name: 'A & B', score: 65.02, company: 'google', purpose: '法律任务',
    costPerTest: 0, duration: '4m05s', url: 'https://www.vals.ai/models/google_example' }]);
  assert.deepEqual(boards.sweVerified.items.map(r => [r.rank, r.name]), [[1, 'A + M'], [1, 'B + M'], [3, 'mini-SWE-agent + M (high)']]);
  assert.equal(boards.sweVerified.date, '2026-02-01');
  assert.equal(boards.sweBash.date, day);
  assert.equal(boards.sweBash.items.length, 1);
  const b = boards.sweBash.items[0];
  assert.deepEqual([b.name, b.rank, b.score, b.effort, b.open, b.systemOpen, b.checked], ['M (high)', 1, 65, 'high', false, true, undefined]);
});

test('网络失败、格式变化、旧缓存分别回退，保留原始日期且不泄露上游内容', async () => {
  const old = await labBoards(fixture);
  old.valsFinance.date = '2026-02-05';
  const warnings = [];
  const next = await labBoards(async url => {
    if (url.includes('webdev')) throw new Error('unexpected response');
    if (url.includes('legal_index')) return vals(url).replace('65.02%', '101%');
    if (url.includes('swebench')) return swe().replace('mini-SWE-agent', 'Other');
    return fixture(url);
  }, old, s => warnings.push(s));
  for (const key of ['arenaWebdev', 'valsFinance', 'valsLegal', 'sweBash']) {
    assert.deepEqual(next[key], { ...old[key], stale: true });
    assert.equal(old[key].stale, undefined);
  }
  assert.equal(warnings.length, 4);
  assert.doesNotMatch(warnings.join(), /unexpected response/);
  assert.ok(next.sweVerified.items.length && !next.sweVerified.stale);
  assert.equal((await labBoards(fixture, next)).sweBash.stale, undefined);
  assert.deepEqual(await labBoards(async () => ''), {});
});

test('同名系统保留各自的提交日期和成绩，避免详情与对比记录重叠', async () => {
  const boards = await labBoards(async url => url.includes('swebench')
    ? swe().replace('B + M', 'A + M').replace('"agent":"B"', '"agent":"A"') : '');
  const rows = boards.sweVerified.items.slice(0, 2);
  assert.deepEqual(rows.map(r => r.name), ['A + M · 2025-01-01', 'A + M · 2026-02-01']);
  assert.deepEqual(rows.map(r => r.score), [80, 80]);
});

test('SWE-bench 失败时共用缓存的 Promise，避免双倍重试；永久 4xx 不重试', async () => {
  let sweCalls = 0, arenaCalls = 0;
  const boards = await labBoards(async url => {
    if (url.includes('swebench')) { sweCalls++; throw Object.assign(new Error('HTTP 404'), { status: 404 }); }
    if (url.includes('webdev')) { arenaCalls++; throw new Error('HTTP 403 Forbidden'); }
    return fixture(url);
  });
  assert.equal(sweCalls, 1);
  assert.equal(arenaCalls, 1);
  assert.equal(boards.sweVerified, undefined);
  assert.equal(boards.sweBash, undefined);
});
