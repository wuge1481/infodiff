// 只读各组织发布的公开榜，保留来源给出的排名、数据日期和评分口径。
const CC_BY = 'https://creativecommons.org/licenses/by/4.0/';
const ARENA = 'lmarena-ai/leaderboard-dataset';
const SWE = 'https://www.swebench.com/';

function requireData(ok) {
  if (!ok) throw new Error('榜单数据不完整');
}

function label(value) {
  if (typeof value !== 'string') return;
  const s = value.trim();
  if (s && s.length <= 200) return s;
}

function validDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().startsWith(value);
}

function isRetryable(err) {
  const msg = String(err?.message || '');
  if (msg === '榜单数据不完整') return false;
  if (Number.isInteger(err?.status) && err.status >= 400 && err.status < 500 && err.status !== 429) return false;
  if (/\bHTTP\s+4(?:0[0-9]|1[0-9]|2[0-8])\b/i.test(msg)) return false;
  if (/\bHTTP\s+(?:429|5\d\d)\b/i.test(msg)) return true;
  if (Number.isInteger(err?.status) && (err.status === 429 || err.status >= 500)) return true;
  return err?.name === 'AbortError' || err?.name === 'TimeoutError' ||
    /timeout|timed out|abort|ECONNRESET|EAI_AGAIN|ETIMEDOUT|fetch failed|502|503|504/i.test(msg);
}

export {load as readRankSource};
async function load(read, url, maxBytes, accept = 'text/html') {
  // 数据源偶发 429/5xx/超时时短暂重试(1.5s / 3s)；校验失败或永久 4xx 直接上抛，交给上层沿用旧榜。
  let last;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const text = await read(url, { timeoutMs: 15000, maxBytes, headers: { Accept: accept } });
      requireData(typeof text === 'string' && text.length && Buffer.byteLength(text) <= maxBytes);
      return text;
    } catch (e) {
      last = e;
      if (attempt < 2 && isRetryable(e)) {
        await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
      } else {
        throw last;
      }
    }
  }
  throw last;
}

// Arena 官方将各分类一起发布。只取指定分类的 latest，避免将不同评测或日期拼成一个榜。
export async function arenaBoard(read, { config, category = 'overall', title, url, domain, description, purpose, limit = 50 }) {
  requireData(/^[a-z_0-9]+$/i.test(config) && /^[\w .-]+$/.test(category));
  const params = new URLSearchParams({
    dataset: ARENA, config, split: 'latest', where: `"category"='${category}'`,
    orderby: '"rank" ASC', length: '100',
  });
  const raw = await load(read, 'https://datasets-server.huggingface.co/filter?' + params, 512 * 1024, 'application/json');
  const { rows, partial } = JSON.parse(raw);
  requireData(Array.isArray(rows) && !partial);
  const selected = rows.map(x => x?.row).filter(r => r?.category === category)
    .sort((a, b) => a.rank - b.rank).slice(0, limit);
  const date = selected[0]?.leaderboard_publish_date;
  requireData(validDate(date) && selected[0].rank === 1);
  const items = selected.map(r => {
    const name = label(r.model_name);
    requireData(name && r.leaderboard_publish_date === date && Number.isSafeInteger(r.rank) &&
      r.rank > 0 && Number.isFinite(r.rating));
    const license = label(r.license);
    const item = { rank: r.rank, name, company: label(r.organization), license, purpose, score: +r.rating.toFixed(2) };
    if (license === 'Proprietary') item.open = false;
    if (/^(?:MIT|Apache[- ]2\.0|BSD[- ]3[- ]Clause)$/i.test(license)) item.open = true;
    if (Number.isSafeInteger(r.vote_count) && r.vote_count >= 0) item.votes = r.vote_count;
    if (Number.isFinite(r.rating_lower) && Number.isFinite(r.rating_upper)) {
      item.lower = +r.rating_lower.toFixed(2);
      item.upper = +r.rating_upper.toFixed(2);
    }
    return item;
  });
  return {
    title, domain, source: 'LMArena', url, methodUrl: 'https://arena.ai/leaderboard/methodology',
    dataUrl: `https://huggingface.co/datasets/${ARENA}/viewer/${config}/latest`,
    license: 'CC BY 4.0', licenseUrl: CC_BY, metric: 'score', metricLabel: 'Arena Score',
    description, date, updatedAt: new Date().toISOString(), items,
  };
}

const arena = {
  arenaText: {
    config: 'text_style_control', title: 'LMArena · 文本偏好', domain: 'text',
    url: 'https://arena.ai/leaderboard/chat/text', purpose: '文本对话',
    description: '用户匿名对比回答，按默认的风格校正总榜计分。Arena Score 采用 Bradley–Terry 模型，分数越高越受偏好。',
  },
  arenaWebdev: {
    config: 'webdev', title: 'LMArena · WebDev', domain: 'code',
    url: 'https://arena.ai/leaderboard/code/webdev', purpose: '网页应用生成',
    description: '用户对比模型生成的网页应用。Arena Score 由 Bradley–Terry 模型估计，衡量用户偏好，不能直接推算代码通过率。',
  },
};

// 独立补抓两项阅读偏好，保留上游的推理档位、发布日期、票数及区间。
const reading = {
  arenaDocument: {
    config: 'document_style_control', category: 'overall', title: 'LMArena · 文档偏好',
    url: 'https://arena.ai/leaderboard/chat/document', domain: 'text', purpose: '文档分析偏好',
    description: '用户对 PDF 等文档分析回答的风格校正偏好。文档长度和任务各异，不能据此推断固定长度的长文理解准确率。',
  },
  arenaLongQuery: {
    config: 'text_style_control', category: 'longer_query', title: 'LMArena · 长提问偏好',
    url: 'https://arena.ai/leaderboard/chat/text/longer-query', domain: 'text', purpose: '长提问偏好',
    description: '较长提问下的风格校正回答偏好，样本可能与文本总榜重叠。仅作长输入体验参考，不能据此推断固定长度的长文检索准确率。',
  },
};
export const readingKeys = Object.keys(reading);
export function readingBoards(read, previous = {}, warn = () => {}, retry = false) {
  return collectBoards(readingKeys.map(key => [key, async () => {
    const old = previous[key];
    if (retry && old?.items?.length && !old.stale) return old;
    const spec = reading[key];
    const board = await arenaBoard(read, spec);
    return { ...board, category: spec.category, attribution: 'LMArena · CC BY 4.0 · 选取前 50 条并四舍五入，字段译为中文' };
  }]), previous, warn);
}

const vals = {
  valsIndex: ['vals_index', '专业综合', '金融、编程、法律与税务的智能体任务，按各行业在美国 GDP 中的占比加权。'],
  valsFinance: ['finance_index', '金融', '分析师研究、财务建模和企业税务研究，按相关行业在美国 GDP 中的占比加权。'],
  valsLegal: ['legal_index', '法律', '法律研究与文书起草，按业务领域在美国律所收入中的占比加权。'],
  valsScience: ['science_index', '科学', '数据分析、机制发现和科研工作流，三类任务等权计分。'],
};

// Vals 的页面另有分项表和每家机构的最佳模型图。只读无障碍版完整排名表。
async function valsBoard(read, [slug, task, description]) {
  const url = 'https://www.vals.ai/benchmarks/' + slug;
  const html = await load(read, url, 3 * 1024 * 1024);
  const ld = html.match(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/i);
  const data = [JSON.parse(ld?.[1] || 'null')].flat().find(o => o?.['@type'] === 'Dataset' && o.url === url);
  requireData(validDate(data?.dateModified));
  const table = html.match(/<table\b[^>]*aria-labelledby="benchmark-leaderboard-title"[^>]*>([\s\S]*?)<\/table>/i)?.[1];
  const headers = Array.from(table?.matchAll(/<th\b[^>]*scope="col"[^>]*>\s*([^<]+?)\s*<\/th>/gi) || [], m => m[1]);
  requireData(headers.slice(0, 3).join() === 'Rank,Model,Accuracy');
  const items = [];
  for (const [, row] of table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells = Array.from(row.matchAll(/<td\b[^>]*>\s*([^<]*?)\s*<\/td>/gi), m => m[1]);
    if (!cells.length) continue;
    const link = row.match(/<a\b[^>]*href="(\/models\/([\w-]+)_[\w.%-]+)"[^>]*>([^<]+)<\/a>/i);
    const name = label(link?.[3]?.replaceAll('&amp;', '&').replaceAll('&#39;', "'"));
    const rank = Number(cells[0]);
    const score = Number(cells[1]?.match(/^(\d+(?:\.\d+)?)%$/)?.[1]);
    requireData(name && Number.isSafeInteger(rank) && rank > 0 && score >= 0 && score <= 100);
    const item = { rank, name, score, purpose: task + '任务', url: new URL(link[1], url).href };
    // 第三方托管平台的名称不能当成模型开发者。
    if (!['baseten', 'fireworks'].includes(link[2])) item.company = link[2];
    const cost = cells[headers.indexOf('Cost / Test') - 1];
    const duration = cells[headers.indexOf('Duration / Test') - 1];
    if (/^\$\d+(?:\.\d+)?$/.test(cost)) item.costPerTest = Number(cost.slice(1));
    if (duration && duration !== '-') item.duration = label(duration);
    items.push(item);
  }
  requireData(items[0]?.rank === 1);
  return {
    title: 'Vals AI · ' + task, domain: 'research', url, dataUrl: url, metric: 'score', unit: '%',
    source: 'Vals AI', metricLabel: '准确率',
    ...(data.license === CC_BY ? { license: 'CC BY 4.0', licenseUrl: CC_BY } : {}),
    description, items: items.slice(0, 60), date: data.dateModified, updatedAt: new Date().toISOString(),
  };
}

async function verifiedRuns(read) {
  const html = await load(read, SWE, 8 * 1024 * 1024);
  const script = html.match(/<script\b[^>]*id="leaderboard-data"[^>]*>([\s\S]*?)<\/script>/i);
  const results = JSON.parse(script?.[1] || '[]').find(b => b.name === 'Verified')?.results;
  requireData(Array.isArray(results) && results.length);
  return results;
}

// 官网的 Bash Only 开关对 Verified 结果做 agent 过滤，两个视图共用同一份原始提交。
function sweBoard(results, bashOnly) {
  const rows = results.filter(r => !bashOnly || r?.agent === 'mini-SWE-agent');
  requireData(rows.length && rows.every(r => label(r?.name) && label(r.agent) && validDate(r.date) &&
    Number.isFinite(r.resolved) && r.resolved >= 0 && r.resolved <= 100));
  const date = rows.reduce((latest, r) => r.date > latest ? r.date : latest, '');
  rows.sort((a, b) => b.resolved - a.resolved);
  let rank;
  const visible = rows.slice(0, 50);
  const items = visible.map((r, index) => {
    if (!index || r.resolved !== rows[index - 1].resolved) rank = index + 1;
    let name = !bashOnly && r.agent === 'mini-SWE-agent' ? r.agent + ' + ' + r.name : r.name;
    // 同一系统可多次提交，同名时以提交日区分，便于单独查看或对比。
    if (visible.some(other => other !== r && other.name === r.name)) name += ' · ' + r.date;
    const item = {
      rank, name, score: r.resolved, date: r.date, model: label(r.model_display), purpose: '代码仓库修复',
      agent: r.agent, agentCompany: label(r.agent_org), company: label(r.model_org),
      effort: label(r.reasoning_effort), agentVersion: label(r['mini-swe-agent_version']),
    };
    if (typeof r.os_model === 'boolean') item.open = r.os_model;
    if (typeof r.os_system === 'boolean') item.systemOpen = r.os_system;
    if (typeof r.checked === 'boolean') item.checked = r.checked;
    return item;
  });
  const description = bashOnly
    ? '官网默认 Bash Only 视图，统一使用 mini-SWE-agent，保留模型推理配置。'
    : '在原榜关闭 Bash Only 可查看全部智能体和模型组合。框架和尝试次数可能不同。';
  return {
    title: 'SWE-bench Verified · ' + (bashOnly ? 'Bash Only' : '系统榜'),
    source: 'SWE-bench', domain: 'code', metric: 'score', metricLabel: '解决率', unit: '%',
    url: SWE + (bashOnly ? '#bash-only' : '#verified'), dataUrl: SWE,
    description: description + '按 500 道人工筛选问题的解决率排名，日期为最近提交日。公开题可能进入训练数据，宜作历史参考。',
    methodUrl: SWE + 'verified.html',
    caveatUrl: 'https://openai.com/index/why-we-no-longer-evaluate-swe-bench-verified/',
    date, items, updatedAt: new Date().toISOString(),
  };
}

export async function labBoards(read, previous = {}, warn = () => {}) {
  const jobs = Object.entries(arena).map(([key, spec]) => [key, () => arenaBoard(read, spec)]);
  for (const [key, spec] of Object.entries(vals)) jobs.push([key, () => valsBoard(read, spec)]);
  let runsPromise;
  for (const key of ['sweVerified', 'sweBash']) {
    jobs.push([key, async () => sweBoard(await (runsPromise ??= verifiedRuns(read)), key === 'sweBash')]);
  }
  return collectBoards(jobs, previous, warn);
}

export async function collectBoards(jobs, previous = {}, warn = () => {}) {
  const boards = {};
  // 每次最多两项并发，按固定顺序输出。个别源失效、缓存倒退时保留它上次的原日期。
  for (let i = 0; i < jobs.length; i += 2) {
    const batch = jobs.slice(i, i + 2);
    const results = await Promise.allSettled(batch.map(async ([, fetchBoard]) => fetchBoard()));
    results.forEach((result, index) => {
      const key = batch[index][0];
      const old = previous?.[key];
      const fresh = result.value;
      const outdated = old?.items?.length && validDate(old.date) && validDate(fresh?.date) && old.date > fresh.date;
      if (fresh?.items?.length && !outdated) {
        boards[key] = fresh;
      } else {
        if (old?.items?.length) boards[key] = { ...old, stale: true };
        warn(key + (outdated ? ' 来源日期较早，' : ' ') + (boards[key] ? '沿用上次结果' : '暂不可用'));
      }
    });
  }
  return boards;
}
