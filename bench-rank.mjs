import { collectBoards } from './lab-rank.mjs';

// 第三方补充榜单: ARC Prize(抽象推理) 与 OpenRouter 用量(热度)。
// 只读公开页面/公开接口; 解析失败或结构变化由 collectBoards 沿用上次有效数据。

function cleanCell(html) {
  return String(html || '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
}
function pct(cell) {
  const s = cleanCell(cell);
  if (!/^\d{1,3}(?:\.\d+)?%$/.test(s)) return null;
  return +s.replace('%', '');
}

async function arcPrizeBoard(read) {
  const url = 'https://arcprize.org/leaderboard';
  const html = await read(url, { timeoutMs: 30000, headers: { Accept: 'text/html' } });
  if (typeof html !== 'string' || !html.length || Buffer.byteLength(html) > 6 * 1024 * 1024) throw new Error('ARC Prize 页面不完整');
  const tables = html.match(/<table[\s\S]*?<\/table>/g) || [];
  const rows = [];
  for (const tb of tables) {
    const label = (tb.match(/aria-label="([^"]+) best result per benchmark"/) || [])[1];
    if (!label) continue;
    const name = cleanCell(label).slice(0, 120);
    const trs = tb.match(/<tr[\s\S]*?<\/tr>/g) || [];
    if (trs.length < 2) continue;
    const cells = (trs[1].match(/<t[dh][\s\S]*?<\/t[dh]>/g) || []).map(cleanCell);
    if (cells.length < 7) continue;
    const date = cells[1];
    const arc1 = pct(cells[2]), arc2 = pct(cells[3]), arc3 = pct(cells[4]), adapter = pct(cells[5]);
    const total = cells[6], cost = cells[7] || '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || arc2 == null || arc2>100) continue;
    rows.push({ name, date, arc1, arc2, arc3, adapter, total, cost });
  }
  if (rows.length < 5) throw new Error('ARC Prize 榜数据不完整');
  rows.sort((a, b) => b.arc2 - a.arc2);
  let rank = 0;
  const items = rows.map((r, i) => {
    if (!i || r.arc2 !== rows[i - 1].arc2) rank = i + 1;
    const bits = [];
    if (r.arc1 != null) bits.push('ARC-AGI-1 ' + r.arc1 + '%');
    if (r.arc3 != null) bits.push('ARC-AGI-3 ' + r.arc3 + '%');
    if (r.adapter != null) bits.push('适配器 ' + r.adapter + '%');
    if (r.total && r.total !== '—') bits.push('综合 ' + r.total);
    if (r.cost && r.cost !== '—') bits.push('成本 ' + r.cost);
    bits.push(r.date);
    return { rank, name: r.name, score: r.arc2, note: bits.join(' · ') };
  });
  const latest = rows.reduce((m, r) => (r.date > m ? r.date : m), '');
  return {
    title: 'ARC-AGI-2 · ARC Prize', source: 'ARC Prize', metric: 'score', domain:'research', unit:'%', metricLabel: 'ARC-AGI-2',
    url, dataUrl: url, date: latest, updatedAt: new Date().toISOString(),
    description: 'ARC Prize 官方榜中各模型的「best result per benchmark」成绩, 按 ARC-AGI-2 得分排序; ARC-AGI-1/3 与成本见备注。',
    items,
  };
}

function humanSlug(slug) {
  const id = slug.includes('/') ? slug.split('/').slice(1).join('/') : slug;
  const m = id.match(/^(.*)-(\d{4})(\d{2})(\d{2})$/);
  const base = (m ? m[1] : id).replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  return m ? base + ' · ' + m[2] + '-' + m[3] + '-' + m[4] : base;
}

export async function usageBoard(read) {
  const url = 'https://openrouter.ai/api/frontend/v1/public/stats/rankings/models';
  const raw = await read(url, { timeoutMs: 20000, headers: { Accept: 'application/json' } });
  if (typeof raw !== 'string' || !raw.length) throw new Error('OpenRouter 用量榜为空');
  const json = JSON.parse(raw);
  const data = Array.isArray(json?.data) ? json.data : [];
  if (!data.length) throw new Error('OpenRouter 用量榜为空');
  const dates = [...new Set(data.map((x) => x.date))].sort();
  const latest = dates[dates.length - 1];
  const day = data.filter((x) => x.date === latest);
  if (day.length < 20) throw new Error('OpenRouter 用量榜数据不完整');
  const map = new Map();
  for (const x of day) {
    const slug = String(x.model_permaslug || '').trim();
    if (!slug) continue;
    const cur = map.get(slug) || { slug, tokens: 0, requests: 0 };
    cur.tokens += Number(x.rankingMetricValue) || 0;
    cur.requests += Number(x.count) || 0;
    map.set(slug, cur);
  }
  const rows = [...map.values()].filter((r) => r.tokens > 0).sort((a, b) => b.tokens - a.tokens).slice(0, 30);
  if (rows.length < 10) throw new Error('OpenRouter 用量榜数据不完整');
  const fmt = (n) => n >= 1e12 ? (n / 1e12).toFixed(1) + 'T' : n >= 1e9 ? (n / 1e9).toFixed(1) + 'B'
    : n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'K' : String(n);
  const items = rows.map((r, i) => ({
    rank: i + 1, name: humanSlug(r.slug), model: r.slug, tokens: r.tokens, requests: r.requests,
    note: '用量 ' + fmt(r.tokens) + ' tokens · 请求 ' + fmt(r.requests),
  }));
  return {
    title: 'OpenRouter 用量 · Token 排行', source: 'OpenRouter', domain:'all', metric: 'tokens', metricLabel: 'Token 用量',
    url: 'https://openrouter.ai/rankings', dataUrl: url, date: latest.slice(0, 10), updatedAt: new Date().toISOString(),
    description: 'OpenRouter 公开统计接口的模型 Token 用量(输入+输出合计, 同一路由不同版本分别列出), 按最新日期快照排序; 仅代表该平台流量。',
    items,
  };
}

export async function benchBoards(read, previous = {}, warn = () => {}) {
  return collectBoards([['arcPrize', () => arcPrizeBoard(read)], ['usage', () => usageBoard(read)]], previous, warn);
}
