import test from 'node:test';
import assert from 'node:assert/strict';
import { readingBoards, readingKeys } from '../lab-rank.mjs';
import { AIRANK_VERSION, fetchModelRank } from '../model-rank.mjs';

const day = '2026-12-28';
function arenaRows(url, date = day) {
  const params = new URL(url).searchParams;
  const category = params.get('config') === 'document_style_control' ? 'overall' : 'longer_query';
  const rows = Array.from({length: 55}, (_, i) => ({ row: {
    organization: 'Example', model_name: i === 0 ? 'A (Max)' : i === 1 ? 'A (High)' : 'B ' + i,
    category, rank: i + 1, leaderboard_publish_date: date, license: 'Proprietary',
    rating: 1510.126 - i, rating_lower: 1490.011 - i, rating_upper: 1530.043 - i, vote_count: 712 + i,
  }}));
  rows.push({row: {...rows[0].row, category: 'coding', model_name: 'Other task'}});
  return JSON.stringify({rows: rows.reverse(), partial: false});
}

test('两项阅读偏好只取指定分类前 50 条，保留档位、票数、区间和署名', async () => {
  const requests = [];
  const boards = await readingBoards(async (url, options) => {
    requests.push([new URL(url), options]);
    return arenaRows(url);
  });
  assert.deepEqual(Object.keys(boards), ['arenaDocument', 'arenaLongQuery']);
  assert.deepEqual(requests.map(([u]) => [u.searchParams.get('config'), u.searchParams.get('where')]), [
    ['document_style_control', `"category"='overall'`], ['text_style_control', `"category"='longer_query'`],
  ]);
  for (const [u, opts] of requests) {
    assert.equal(u.origin, 'https://datasets-server.huggingface.co');
    assert.equal(u.searchParams.get('split'), 'latest');
    assert.equal(u.searchParams.get('orderby'), '"rank" ASC');
    assert.deepEqual(opts.headers, {Accept: 'application/json'});
    assert.ok(opts.timeoutMs <= 15000 && opts.maxBytes <= 524288);
  }
  for (const key of readingKeys) {
    const b = boards[key];
    assert.equal(b.source, 'LMArena');
    assert.equal(b.licenseUrl, 'https://creativecommons.org/licenses/by/4.0/');
    assert.equal(b.license, 'CC BY 4.0');
    assert.match(b.attribution, /LMArena/);
    assert.match(b.description, /偏好.*固定长度/);
    assert.equal(b.date, day);
    assert.ok(Number.isFinite(Date.parse(b.updatedAt)));
    assert.equal(b.items.length, 50);
    assert.equal(b.items.at(-1).rank, 50);
    assert.deepEqual(b.items.slice(0, 2).map(r => r.name), ['A (Max)', 'A (High)']);
    const {score, lower, upper, votes, license} = b.items[0];
    assert.deepEqual([score, lower, upper, votes, license], [1510.13, 1490.01, 1530.04, 712, 'Proprietary']);
  }
});

test('单榜拒绝访问、日期倒退或响应不全时保留原时间，同日只恢复失效项', async () => {
  const first = await readingBoards(url => arenaRows(url));
  const copy = structuredClone(first);
  let calls = 0;
  const warnings = [];
  const next = await readingBoards(url => {
    if (url.includes('document_style_control')) {
      calls++;
      throw Object.assign(new Error('private details'), {status: 403});
    }
    return arenaRows(url, '2026-12-29');
  }, first, message => warnings.push(message));
  assert.equal(calls, 1);
  assert.deepEqual(next.arenaDocument, {...first.arenaDocument, stale: true});
  assert.equal(next.arenaLongQuery.date, '2026-12-29');
  assert.deepEqual(first, copy);
  assert.deepEqual(warnings, ['arenaDocument 沿用上次结果']);
  for (const bad of [url => arenaRows(url, '2026-12-20'),
    url => JSON.stringify({...JSON.parse(arenaRows(url)), partial: true})]) {
    const fallback = await readingBoards(bad, next, undefined, true);
    assert.deepEqual(fallback, next);
  }
  const recovered = await readingBoards(url => {
    calls++;
    return arenaRows(url, '2026-12-30');
  }, next, undefined, true);
  assert.equal(calls, 2);
  assert.equal(recovered.arenaDocument.date, '2026-12-30');
  assert.equal(recovered.arenaDocument.stale, undefined);
  assert.equal(recovered.arenaLongQuery, next.arenaLongQuery);
});

const aa = 'aa_coding_agent_index';
const route = (id, value) => ({
  id: 'example/' + id, name: 'Example: ' + id, canonical_slug: 'example/' + id.split(':')[0],
  pricing: {prompt: '0.000002', completion: '0.000008'},
  benchmarks: {artificial_analysis: {coding_agent_index: value, coding_index: null, agentic_index: null}},
});
function ready() {
  const entry = () => ({items: [{name: 'Earlier'}], updatedAt: '2026-12-28T12:34:00Z'});
  return {
    schemaVersion: AIRANK_VERSION, text: entry(), image: entry(), intelligence: entry(), epoch: entry(), livebench: entry(),
    boards: {fresh: entry(), freeApi: entry(), benchGecko: {items: [{openRouterId: 'example/A'}]},
      arenaChinese: entry(), summaryConsistency: entry()},
  };
}

test('AA 编程智能体从原有 OpenRouter 响应提取，保留主路由、并列与零分，排除缺测', async () => {
  let requests = 0;
  const previous = ready();
  const readJSON = async url => {
    assert.equal(url, 'https://openrouter.ai/api/v1/models');
    requests++;
    return {data: [route('A:batch', 99), route('A', 60), route('A:free', 1), route('B', 60), route('C', 0),
      route('D', null), route('E', -1), route('F', 'bad')]};
  };
  const opts = {retry: true, previous, readJSON, readText: async () => assert.fail('无须更新其他来源')};
  const result = await fetchModelRank(opts);
  assert.equal(requests, 1);
  assert.equal(result.intelligence, previous.intelligence);
  assert.equal(result.text, previous.text);
  assert.equal(result.epoch, previous.epoch);
  const b = result.boards[aa];
  assert.equal(b.source, 'Artificial Analysis · OpenRouter');
  assert.equal(b.index, 'coding_agent_index');
  assert.equal(b.metric, 'intelligence');
  assert.deepEqual(b.items.map(r => [r.openRouterId, r.rank, r.intelligence]), [
    ['example/A', 1, 60], ['example/B', 1, 60], ['example/C', 3, 0],
  ]);
  assert.equal(b.items[0].priceIn, 2);
  assert.equal(result.boards.aa_coding_index, undefined);
  previous.boards[aa] = b;
  assert.equal((await fetchModelRank(opts)).boards[aa], b);
  assert.equal(requests, 1);
});

test('AA 专题随主榜共用一次读取，字段暂缺时只保留旧专题，恢复时不碰主榜', async () => {
  const previous = ready();
  previous.text.stale = true;
  previous.boards[aa] = {items: [{name: 'A', intelligence: 50}], updatedAt: '2026-12-28T00:10:00Z'};
  const calls = [];
  const result = await fetchModelRank({
    previous, retry: true, readText: async () => 'Model,eci\nA,1',
    readJSON: async url => {
      calls.push(url);
      return {data: [{...route('A', null), benchmarks: {artificial_analysis: {intelligence_index: 42},
        design_arena: [{arena: 'models', category: 'website', elo: 1500, rank: 1}]}}]};
    },
  });
  assert.deepEqual(calls, ['https://openrouter.ai/api/v1/models']);
  assert.deepEqual(result.boards[aa], {...previous.boards[aa], stale: true});
  assert.equal(result.intelligence.items[0].intelligence, 42);
  const saved = ready();
  saved.boards[aa] = result.boards[aa];
  const restored = await fetchModelRank({
    previous: saved, retry: true, readText: async () => assert.fail('不应再次请求 Epoch'),
    readJSON: async () => ({data: Array.from({length: 25}, (_, i) => route('item-' + i, i))}),
  });
  assert.equal(restored.boards[aa].items.length, 20);
  assert.equal(restored.boards[aa].items[0].intelligence, 24);
  assert.equal(restored.boards[aa].stale, undefined);
  assert.equal(restored.intelligence, saved.intelligence);
});
