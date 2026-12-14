import { arenaBoard, collectBoards } from './lab-rank.mjs';

// Arena 的 image_edit/overall 是单图编辑。多图编辑独立取数，不能混排名次。
const arena = [
  ['imageGen', '文生图', 'image', 'text_to_image', 'text-to-image', '根据文字描述生成图片'],
  ['imageEdit', '单图编辑', 'image', 'image_edit', 'image-edit/single-image', '根据指令修改一张图片'],
  ['multiImageEdit', '多图编辑', 'image', 'image_edit', 'image-edit/multi-image', '结合多张输入图片完成编辑', 'multi_image_edit'],
  ['textToVideo', '文生视频', 'video', 'text_to_video', 'text-to-video', '根据文字描述生成视频'],
  ['imageToVideo', '图生视频', 'video', 'image_to_video', 'image-to-video', '基于输入图片生成视频'],
  ['videoEdit', '视频编辑', 'video', 'video_edit', 'video-edit', '根据指令修改已有视频'],
];

function check(ok) {
  if (!ok) throw new Error('媒体榜单数据不完整');
}

async function readJson(read, url) {
  const maxBytes = 256 * 1024;
  const raw = await read(url, { timeoutMs: 12000, maxBytes, headers: { Accept: 'application/json' } });
  check(typeof raw === 'string' && Buffer.byteLength(raw) <= maxBytes);
  return JSON.parse(raw);
}

function modelName(value) {
  check(typeof value === 'string' && value.trim() && value.length <= 160);
  return value.trim();
}

async function voiceBoard(read) {
  const origin = 'https://tts-agi-tts-arena-v2.hf.space';
  const dataUrl = origin + '/api/leaderboard?type=tts';
  const { rows } = await readJson(read, dataUrl);
  check(Array.isArray(rows));
  // 原榜按置信区间下限排位，elo 是展示值。停榜模型保留在原始 API 的末尾，名次为 0。
  const ranked = rows.filter(r => r?.suspended !== true).sort((a, b) => a.rank - b.rank);
  check(ranked[0]?.rank === 1);
  const items = ranked.slice(0, 50).map(r => {
    check(Number.isSafeInteger(r.rank) && r.rank > 0 && Number.isFinite(r.elo) &&
      Number.isSafeInteger(r.totalVotes) && r.totalVotes > 0);
    const item = { rank: r.rank, name: modelName(r.name), purpose: '英语语音合成', score: r.elo, votes: r.totalVotes };
    if (typeof r.open === 'boolean') item.open = r.open;
    if (typeof r.preliminary === 'boolean') item.preliminary = r.preliminary;
    if (typeof r.active === 'boolean') item.active = r.active;
    if (Number.isFinite(r.uncertainty) && r.uncertainty >= 0) item.uncertainty = r.uncertainty;
    if (Number.isFinite(r.winRate) && r.winRate >= 0 && r.winRate <= 100) item.winRate = +r.winRate.toFixed(2);
    if (typeof r.url === 'string' && r.url.length <= 500 && /^https:\/\//i.test(r.url) && URL.canParse(r.url)) {
      const link = new URL(r.url);
      if (!link.username && !link.password) item.url = link.href;
    }
    return item;
  });
  // API 不发布数据截止日，只能记录实际读取时间。
  const now = new Date();
  return {
    title: '语音合成 · 英语 TTS', domain: 'voice', source: 'TTS Arena', metric: 'score',
    metricLabel: 'Bradley–Terry', url: origin + '/leaderboard', dataUrl, methodUrl: 'https://docs.ttsarena.org/ranking',
    description: '英语盲听对比，按 Bradley–Terry 评分的置信区间下限排名。低于 300 票为初评，日期为北京时间采集日。',
    date: new Date(now.getTime() + 8 * 3600000).toISOString().slice(0, 10),
    dateType: 'collected', updatedAt: now.toISOString(), items,
  };
}

async function songBoard(read) {
  const dataUrl = 'https://raw.githubusercontent.com/multimodal-art-projection/YuE/main/docs/benchmark-results.json';
  const { snapshot, datasets, metrics, rows } = await readJson(read, dataUrl);
  check(typeof snapshot === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(snapshot) &&
    Number.isFinite(Date.parse(snapshot)) && new Date(snapshot).toISOString().startsWith(snapshot));
  const prompts = datasets?.find(d => d.id === 'WSB' && d.label === 'WildSongBench')?.prompts;
  const metric = metrics?.find(m => m.key === 'songbench_global_avg');
  check(Number.isSafeInteger(prompts) && prompts > 0 && metric?.maximum === 10 && metric.lowerIsBetter === false);
  const systems = rows.filter(r => r.dataset === 'WSB');
  check(systems.length > 0 && systems.every(r => r.n === prompts && Number.isFinite(r.songbench_global_avg) &&
    r.songbench_global_avg >= 0 && r.songbench_global_avg <= 10));
  // 复现原文档中 SongBench Avg 的顺序，使用未舍入值排名，保留同一模型的不同采样设置。
  systems.sort((a, b) => b.songbench_global_avg - a.songbench_global_avg);
  let rank;
  const items = systems.slice(0, 50).map((r, i) => {
    if (!i || r.songbench_global_avg !== systems[i - 1].songbench_global_avg) rank = i + 1;
    return { rank, name: modelName(r.system), purpose: '歌曲生成', score: +r.songbench_global_avg.toFixed(4), samples: r.n };
  });
  return {
    title: '歌曲生成 · WildSongBench', domain: 'music', source: 'YuE2 · WildSongBench',
    url: 'https://github.com/multimodal-art-projection/YuE#benchmarks', dataUrl,
    license: 'Apache 2.0', licenseUrl: 'https://github.com/multimodal-art-projection/YuE/blob/main/LICENSE',
    metric: 'score', metricLabel: 'SongBench Avg', date: snapshot, updatedAt: new Date().toISOString(), items,
    description: `YuE2 团队的研究快照，按 ${prompts} 条提示词的 SongBench 七维自动评分均值排名，满分 10 分。各模型的采样次数和筛选方法不同。`,
  };
}

export async function mediaBoards(read, previous = {}, warn = () => {}) {
  const jobs = arena.map(([key, title, domain, config, path, task, category]) => [key, () => arenaBoard(read, {
    title, purpose: title, domain, config, category, url: 'https://arena.ai/leaderboard/' + domain + '/' + path,
    description: task + '。按 Arena 用户盲测偏好排名，日期取自官方数据集。',
  })]);
  jobs.push(['tts', () => voiceBoard(read)], ['musicGen', () => songBoard(read)]);
  return collectBoards(jobs, previous, warn);
}
