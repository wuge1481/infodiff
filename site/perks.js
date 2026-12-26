// 社区福利表与免费 API 探测。站点同步日期、社区核实日期和活动截止日期各自独立。
import { chip, esc, external, icon, matches, safeUrl, stamp } from './ui.js?v=34';

const STATUS = { ending:'即将到期', active:'常规福利', unverified:'待核实', expired:'已结束' };
const PROBES = { ok:'全部通过', partial:'部分通过', down:'未通过', unknown:'暂无探测' };
const DAY = 86400000;
const rowsOf = items => Array.isArray(items) ? items.filter(it => it?.name) : [];
const dateOnly = value => /^\d{4}-\d\d-\d\d$/.test(value) && Number.isFinite(Date.parse(value))
  && new Date(value).toISOString().slice(0, 10) === value && value >= '2020-01-01';

function offer(item, today) {
  // 从离线缓存或上次成功的抓取恢复时，重新计算北京日期，截止当天仍计入。
  let status = Object.hasOwn(STATUS, item.status) ? item.status : 'unverified';
  let days = null;
  if (dateOnly(item.expiresAt)) {
    days = (Date.parse(item.expiresAt) - today) / DAY;
    status = days < 0 ? 'expired' : days <= 7 ? 'ending' : 'active';
  } else if (item.expiresAt || status === 'ending') status = 'unverified';
  const grant = /开源项目/.test(item.student) && !/学生|高校|校园|教育|学术|研究生|Educate/i.test(item.student);
  const education = item.hasStudent === true && !grant && status !== 'expired';
  // 兼容 v25 数据中的 Markdown 表头和推广备注。
  const note = String(item.note || '').replace(/(?:^|；)字段：详情/g, '').replace(/(?:^|；)邀请注册入口：[^；]*/g, '');
  const referral = String(item.referral || "")
    .replace(/[。；]?\s*保留\s*issue\s*#\d+.*$/i, "")
    .replace(/；领取时可填写投稿人邀请码.*$/, "")
    .replace(/邀请码[：:\s]+[a-z0-9_-]{4,}/gi, "邀请码");
  return { ...item, status, days, grant, education, note, referral };
}

const count = n => Number.isSafeInteger(n) && n >= 0 ? n : null;
function directory(item) {
  const ok = count(item.probe?.ok), failing = count(item.probe?.failing);
  const models = count(item.freeModels);
  const untested = count(item.probe?.untested) ?? (models !== null && ok !== null && failing !== null
    ? Math.max(0, models - ok - failing) : null);
  // 上游的 degraded 也可能表示所有已测模型都失败，不能直接译作“部分可用”。
  let status = 'unknown';
  if (ok > 0) status = failing === 0 && untested === 0 && (models === null || ok === models) ? 'ok' : 'partial';
  else if (ok === 0 && failing > 0) status = 'down';
  const samples = Array.isArray(item.models) ? item.models.filter(m => m && !/^\s*\+/.test(m)) : [];
  return { ...item, status, ok, failing, untested, freeModels:models, models:samples };
}

function heading(item, badge) {
  const raw = safeUrl(item.url);
  let href = '', host = '';
  if (raw) {
    const url = new URL(raw);
    if (url.protocol === 'https:') {
      host = url.hostname;
      // v25 曾为所有入口补斜杠，部分 .html 路径无法打开。
      url.pathname = url.pathname.replace(/(\.html?)\/$/i, '$1');
      href = url.href;
    }
  }
  const name = href ? external(href, esc(item.name) + icon('arrow',13), 'perk-name')
    : `<span class="perk-name">${esc(item.name)}</span>`;
  const region = [item.flag, item.country].filter(Boolean).join(' ');
  return `<header>${name}<span class="perk-badge ${item.status}">${esc(badge)}</span></header>
    <small class="perk-region">${esc([host || '暂无安全入口', region].filter(Boolean).join(' · '))}</small>`;
}

function domesticCard(item) {
  const { status, days } = item;
  const badge = status === 'ending' ? (days === 0 ? '今天截止' : `${days} 天后截止`) : STATUS[status];
  const facts = [
    ['有效期', item.validity || item.expiresAt],
    ['前置条件', item.requirement],
    ['邀请奖励', item.referral],
    [item.grant ? '项目资助' : '学生福利', item.student],
  ].filter(([, value]) => value);
  return `<article class="panel perk-card ${status}">
    ${heading(item, badge)}
    ${item.benefit ? `<p class="perk-benefit">${esc(item.benefit)}</p>` : ''}
    ${facts.length ? `<dl class="perk-facts">${facts.map(([term, value]) =>
      `<div><dt>${term}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>` : ''}
    ${item.note ? `<details class="perk-note"><summary>社区备注</summary><p>${esc(item.note)}</p></details>` : ''}
    <footer>${dateOnly(item.verifiedAt) ? `社区核实于 ${esc(item.verifiedAt)}` : '社区收录 · 未注明核实日期'}${item.stale ? ' · 沿用旧版' : ''}</footer>
  </article>`;
}

function globalCard(item) {
  const { ok, failing, untested, freeModels, status } = item;
  const metrics = [['通过', ok], ['失败', failing], ['未测', untested]];
  const sources = Array.isArray(item.sources) ? item.sources : [];
  const stale = Array.isArray(item.staleSources) ? item.staleSources : [];
  const sourceNames = ['freellm','mnfst'].filter(key => sources.includes(key))
    .map(key => (key === 'freellm' ? 'freellm.net 探测' : 'mnfst 目录') + (stale.includes(key) ? '（旧版）' : ''));
  return `<article class="panel perk-card global ${status}">
    ${heading(item, PROBES[status])}
    ${item.sum ? `<p class="perk-benefit">${esc(item.sum)}</p>` : ''}
    <p class="perk-line">${freeModels !== null ? `收录免费模型 <b>${freeModels}</b> 个` : '免费模型数未注明'}
      ${count(item.maxContext) ? ` · 上下文上限 ${item.maxContext.toLocaleString('zh-CN')} tokens` : ''}</p>
    ${metrics.some(([, n]) => n !== null) ? `<div class="perk-metrics">${metrics.map(([label,n]) =>
      `<span>${label} <b>${n ?? '—'}</b></span>`).join('')}</div>` : ''}
    ${item.models.length ? `<div class="perk-models"><span>目录示例</span>${item.models.map(name => `<span>${esc(name)}</span>`).join('')}</div>` : ''}
    ${item.detail && item.detail !== item.sum ? `<details class="perk-note"><summary>目录补充</summary><p>${esc(item.detail)}</p></details>` : ''}
    <footer>${sourceNames.join(' · ') || '社区收录'}${item.stale && !stale.length ? ' · 沿用旧版' : ''}</footer>
  </article>`;
}

export function renderPerks(data, state, empty, now = Date.now()) {
  const { query = '', filter = 'all' } = state;
  const today = Math.floor((Number(now) + 8 * 3600000) / DAY) * DAY;
  const offers = rowsOf(data?.domestic), providers = rowsOf(data?.global);
  const domestic = offers.map(it => offer(it, today)).filter(it => matches(query, it.name,
    it.benefit, it.validity, it.requirement, it.referral, it.student, it.note, it.expiresAt,
    STATUS[it.status], it.education ? '学生福利' : ''));
  const global = providers.map(directory).filter(it => matches(query, it.name, it.sum, it.detail,
    it.country, it.models, it.statusRaw, PROBES[it.status], it.maxContext));
  const isGlobal = filter === 'global' || Object.hasOwn(PROBES, filter);
  const labels = isGlobal ? PROBES : { ...STATUS, student:'学生福利' };
  const base = isGlobal ? 'global' : 'all';
  const active = Object.hasOwn(labels, filter) ? filter : base;
  const catalog = isGlobal ? global : domestic;
  const select = key => key === base ? catalog : catalog.filter(it => key === 'student' ? it.education : it.status === key);
  const list = select(active);
  if (!isGlobal) {
    const order = Object.keys(STATUS);
    list.sort((a,b) => order.indexOf(a.status) - order.indexOf(b.status)
      || (a.status === 'ending' ? a.days - b.days : 0));
  }
  const sources = rowsOf(data?.sources);
  const degraded = sources.filter(s => s.status !== 'ok')
    .map(s => `${s.name}${s.status === 'stale' ? ' 本轮未更新，沿用旧版' : ' 本轮抓取失败'}`);
  const credits = sources.map(s => {
    const label = esc(s.name) + (s.updatedAt ? ' · ' + esc(s.updatedAt) : '');
    return safeUrl(s.home) ? external(s.home, label, 'perk-src') : label;
  });
  const updated = stamp(data?.updatedAt);
  const probeDate = sources.find(s => s.id === 'freellm')?.updatedAt;
  const other = isGlobal ? domestic : global;
  let result;
  if (list.length) result = `<div class="perk-grid">${list.map(isGlobal ? globalCard : domesticCard).join('')}</div>`;
  else if (!offers.length && !providers.length) result = '<div class="panel empty">福利数据暂时不可用<button class="more" data-retry>重新加载</button></div>';
  else if (query && !catalog.length && other.length) result = `<div class="panel empty">当前目录没有匹配项
    <button class="more" data-filter="${isGlobal ? 'all' : 'global'}">查看${isGlobal ? '平台福利' : '免费 API'}中的 ${other.length} 条结果</button></div>`;
  else result = empty();

  return `<h1>AI 福利</h1>
    <p class="perk-lead">社区收录的免费额度与限时活动${updated ? ` · 本站 ${esc(updated)} 同步` : ''}。使用前请核对官方条款，超出额度可能收费。</p>
    ${degraded.length ? `<p class="note perk-warn">${esc(degraded.join(' · '))}</p>` : ''}
    <nav class="perk-catalogs" aria-label="福利目录">
      ${[['all','平台福利',domestic.length],['global','免费 API',global.length]].map(([key,label,n]) =>
        `<button data-filter="${key}" aria-pressed="${base === key}">${label}<b>${n}</b></button>`).join('')}
    </nav>
    <nav class="chips perk-filters" aria-label="福利筛选" role="group">
      ${chip('filter',base,'全部',active === base)}
      ${Object.entries(labels).map(([key,label]) => chip('filter',key,`${label} ${select(key).length}`,active === key)).join('')}
    </nav>
    <p class="perk-stats"><strong role="status">显示 ${list.length} / ${isGlobal ? providers.length : offers.length} 条</strong> · ${isGlobal
      ? `${probeDate ? esc(probeDate) + ' ' : ''}社区探测仅供参考，模型示例来自独立目录。请勿向第三方提供密钥。`
      : '截止日期按北京时间计算，实际领取条件以平台为准。'}</p>
    ${result}
    <p class="perk-sources">来源 · ${credits.join(' ｜ ') || '社区公开目录'}</p>`;
}
