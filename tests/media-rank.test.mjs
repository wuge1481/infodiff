import test from 'node:test';
import assert from 'node:assert/strict';
import { mediaBoards } from '../media-rank.mjs';

function voice() {
  return { rows: [
    { rank: 2, name: '第二', elo: 1520, totalVotes: 180, preliminary: true, active: false, url: 'javascript:alert(1)' },
    { rank: 0, name: '暂停参榜', elo: 1700, suspended: true, totalVotes: 500 },
    { rank: 1, name: '第一', elo: 1510, uncertainty: 15, winRate: 50.125, totalVotes: 602, open: false,
      url: 'https://example.com/model', id: 'internal', active: true, preliminary: false },
  ] };
}

function music() {
  return {
    snapshot: '2026-09-12', datasets: [{ id: 'WSB', label: 'WildSongBench', prompts: 192 }],
    metrics: [{ key: 'songbench_global_avg', maximum: 10, lowerIsBetter: false }],
    rows: [
      { dataset: 'other', system: '其他测试', n: 192, songbench_global_avg: 10 },
      { dataset: 'WSB', system: 'A', n: 192, songbench_global_avg: 0 },
      { dataset: 'WSB', system: 'B', n: 192, songbench_global_avg: 6.23456 },
      { dataset: 'WSB', system: 'A (best-of-8)', n: 192, songbench_global_avg: 6.23456 },
    ],
  };
}

function fixture(url) {
  const { hostname, searchParams } = new URL(url);
  if (hostname === 'tts-agi-tts-arena-v2.hf.space') return JSON.stringify(voice());
  if (hostname === 'raw.githubusercontent.com') return JSON.stringify(music());
  const config = searchParams.get('config');
  const row = category => ({ row: {
    model_name: config + '/' + category, organization: 'Publisher', category, license: 'MIT', rank: 1,
    rating: 1234.56, rating_lower: 1222, rating_upper: 1246, vote_count: 313,
    leaderboard_publish_date: '2026-12-08',
  } });
  return JSON.stringify({ rows: [row('agentic'), row('overall'), row('multi_image_edit')] });
}

test('媒体榜单限制并发和响应体，六项图像、视频任务按来源分类独立发布', async () => {
  let pending = 0, peak = 0;
  const calls = [];
  const boards = await mediaBoards(async (url, options) => {
    calls.push([new URL(url), options]);
    peak = Math.max(peak, ++pending);
    await new Promise(resolve => setImmediate(resolve));
    pending--;
    return fixture(url);
  });
  assert.equal(peak, 2);
  assert.equal(calls.length, 8);
  for (const [url, opts] of calls) {
    assert.equal(url.protocol, 'https:');
    assert.equal(opts.headers.Accept, 'application/json');
    assert.ok(opts.timeoutMs > 0 && opts.timeoutMs <= 15000);
    assert.ok(opts.maxBytes > 0 && opts.maxBytes <= 512 * 1024);
  }
  assert.equal(calls[2][0].searchParams.get('where'), `"category"='multi_image_edit'`);
  assert.deepEqual(Object.keys(boards), ['imageGen', 'imageEdit', 'multiImageEdit', 'textToVideo',
    'imageToVideo', 'videoEdit', 'tts', 'musicGen']);
  assert.deepEqual(Object.values(boards).slice(0, 6).map(b => b.items[0].name), [
    'text_to_image/overall', 'image_edit/overall', 'image_edit/multi_image_edit',
    'text_to_video/overall', 'image_to_video/overall', 'video_edit/overall',
  ]);
  assert.equal(boards.imageEdit.date, '2026-12-08');
  assert.equal(boards.imageEdit.items[0].votes, 313);
  assert.match(boards.imageEdit.url, /single-image$/);
  assert.match(boards.multiImageEdit.url, /multi-image$/);
  for (const b of Object.values(boards)) {
    assert.ok(b.source && b.description && b.title && b.domain);
    assert.ok(URL.canParse(b.url) && URL.canParse(b.dataUrl));
    assert.equal(b.metric, 'score');
    assert.ok(Number.isFinite(Date.parse(b.updatedAt)));
  }
});

test('英语 TTS 沿用原榜置信区间排名，排除暂停模型，标明采集日，保留初评状态与安全链接', async () => {
  const { tts } = await mediaBoards(fixture);
  assert.equal(tts.dateType, 'collected');
  assert.equal(tts.date, new Date(Date.parse(tts.updatedAt) + 8 * 3600000).toISOString().slice(0, 10));
  assert.match(tts.description, /采集日/);
  assert.equal(tts.items.length, 2);
  assert.deepEqual(tts.items[0], {
    rank: 1, name: '第一', purpose: '英语语音合成', score: 1510, votes: 602, uncertainty: 15, winRate: 50.13, open: false,
    url: 'https://example.com/model', active: true, preliminary: false,
  });
  assert.deepEqual(tts.items[1], { rank: 2, name: '第二', purpose: '英语语音合成', score: 1520, votes: 180, active: false, preliminary: true });
});

test('音乐只比较同一批 WSB 提示词，按原始均值排名，保留不同采样设置、并列和零分', async () => {
  const { musicGen } = await mediaBoards(fixture);
  assert.equal(musicGen.date, '2026-09-12');
  assert.match(musicGen.description, /192.*SongBench/);
  assert.deepEqual(musicGen.items.map(r => [r.rank, r.name, r.score, r.samples]), [
    [1, 'B', 6.2346, 192], [1, 'A (best-of-8)', 6.2346, 192], [3, 'A', 0, 192],
  ]);
});

test('单榜异常、体积超限和来源日期倒退仅回退对应旧榜，无历史时跳过且不泄露错误内容', async () => {
  const previous = await mediaBoards(fixture);
  delete previous.imageGen;
  previous.musicGen.date = '2026-09-13';
  const warnings = [];
  const boards = await mediaBoards((url, opts) => {
    if (url.includes('text_to_image')) throw new Error('sensitive');
    if (url.includes('multi_image_edit')) return '<html>unavailable</html>';
    if (url.includes('/api/leaderboard')) return fixture(url) + ' '.repeat(opts.maxBytes);
    return fixture(url);
  }, previous, message => warnings.push(message));
  assert.equal(warnings.length, 4);
  assert.doesNotMatch(warnings.join(''), /sensitive|unavailable/);
  assert.ok(!boards.imageGen && !boards.imageEdit.stale);
  for (const key of ['multiImageEdit', 'tts', 'musicGen']) {
    assert.deepEqual(boards[key], { ...previous[key], stale: true });
    assert.ok(!previous[key].stale);
  }
});

test('评分缺失、样本量不一致、日期无效或指标口径变化不能生成空榜或伪零分', async () => {
  for (const change of [
    m => { m.snapshot = '2026-02-30'; }, m => { m.rows[1].n--; },
    m => { m.rows[1].songbench_global_avg = null; }, m => { m.metrics[0].lowerIsBetter = true; },
  ]) {
    const m = music(), v = voice();
    change(m);
    v.rows[2].elo = null;
    const boards = await mediaBoards(url => {
      if (url.includes('/api/leaderboard')) return JSON.stringify(v);
      if (url.includes('benchmark-results')) return JSON.stringify(m);
      return fixture(url);
    });
    assert.ok(!boards.musicGen && !boards.tts && boards.videoEdit);
  }
});
