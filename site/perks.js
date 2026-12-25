// AI 福利：社区整理的平台赠送/免费额度（带时效），以及海外免费 API 的可用性探测。
// 只做索引，活动规则与额度随时变化，以官方页面为准。
import { chip, esc, external, icon, matches, safeUrl, stamp } from './ui.js?v=24';

const STATUS = { ending:'即将到期', active:'有效', expired:'已结束', unverified:'以官方为准' };
const GLOBAL = { ok:'可用', partial:'部分可用', unverified:'待核实', down:'离线' };
const FILTERS = [
  ['all','平台福利'],
  ['ending','即将到期'],
  ['active','有效/长期'],
  ['unverified','以官方为准'],
  ['expired','已结束'],
  ['student','学生福利'],
  ['global','海外免费 API'],
];

function linkName(name, url, cls='perk-name') {
  const href = safeUrl(url);
  const label = `${esc(name)}${href ? icon('arrow',13) : ''}`;
  return href ? external(href, label, cls) : `<span class="${cls}">${label}</span>`;
}

function domesticCard(item) {
  const status = STATUS[item.status] ? item.status : 'unverified';
  const facts = [
    ['有效期', item.validity],
    ['前置条件', item.requirement],
    ['邀请奖励', item.referral],
    ['学生福利', item.student],
  ].filter(([, value]) => value);
  return `<article class="panel perk-card ${status}">
    <header>${linkName(item.name, item.url)}<span class="perk-badge ${status}">${esc(STATUS[status])}</span></header>
    ${item.benefit ? `<p class="perk-benefit">${esc(item.benefit)}</p>` : ''}
    ${facts.length ? `<dl class="perk-facts">${facts.map(([term, value]) =>
      `<div><dt>${esc(term)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>` : ''}
    ${item.note ? `<details class="perk-note"><summary>备注</summary><p>${esc(item.note)}</p></details>` : ''}
    <footer>${item.verifiedAt ? `社区核实于 ${esc(item.verifiedAt)} · ` : ''}以官方页面为准${item.stale ? ' · 本轮沿用旧版' : ''}</footer>
  </article>`;
}

function globalCard(item) {
  const status = GLOBAL[item.status] ? item.status : 'unverified';
  const region = [item.flag, item.country].filter(Boolean).join(' ').trim();
  const probe = item.probe && Number.isFinite(item.probe.ok)
    ? ` · 探测 正常 ${item.probe.ok} / 失败 ${item.probe.failing ?? 0}`
    : '';
  const models = Array.isArray(item.models) ? item.models.filter(Boolean) : [];
  return `<article class="panel perk-card global ${status}">
    <header>${linkName(item.name, item.url)}<span class="perk-badge ${status}">${esc(GLOBAL[status])}</span></header>
    ${region ? `<small class="perk-region">${esc(region)}</small>` : ''}
    ${item.sum ? `<p class="perk-benefit">${esc(item.sum)}</p>` : ''}
    <p class="perk-line">${Number.isFinite(item.freeModels) ? `免费模型 <b>${esc(item.freeModels)}</b> 个` : '免费模型数未注明'}${esc(probe)}</p>
    ${models.length ? `<div class="perk-models">${models.map(name => `<span>${esc(name)}</span>`).join('')}</div>` : ''}
    <footer>${item.sources?.includes('freellm') ? 'freellm.net 自动探测' : '社区目录收录'}${item.stale ? ' · 本轮沿用旧版' : ''} · 状态随时变化</footer>
  </article>`;
}

export function renderPerks(data, state, empty) {
  data ??= {};
  const domestic = Array.isArray(data.domestic) ? data.domestic : [];
  const global = Array.isArray(data.global) ? data.global : [];
  const { query = '', filter = 'all' } = state;
  const active = FILTERS.some(([key]) => key === filter) ? filter : 'all';
  const count = status => domestic.filter(it => it.status === status).length;

  let list;
  if (active === 'global') {
    const rows = global.filter(g => matches(query, g.name, g.sum, g.detail, g.country, g.models, g.statusRaw,
      g.status === 'ok' ? '可用' : g.status === 'partial' ? '部分可用' : g.status === 'down' ? '离线' : '待核实'));
    list = rows.length ? `<div class="perk-grid">${rows.map(globalCard).join('')}</div>` : '';
  } else {
    const rows = domestic.filter(it => {
      if (!matches(query, it.name, it.benefit, it.validity, it.requirement, it.referral, it.student, it.note)) return false;
      if (active === 'all') return true;
      if (active === 'student') return it.hasStudent === true;
      return it.status === active;
    });
    list = rows.length ? `<div class="perk-grid">${rows.map(domesticCard).join('')}</div>` : '';
  }

  const degraded = (Array.isArray(data.sources) ? data.sources : [])
    .filter(source => source.status !== 'ok')
    .map(source => `${source.name}：${source.status === 'stale' ? '本轮抓取失败，沿用旧版' : '本轮抓取失败'}`);
  const updated = stamp(data.updatedAt);
  const sources = (Array.isArray(data.sources) ? data.sources : []).map(source => {
    const label = esc(source.name);
    return safeUrl(source.home) ? external(source.home, label, 'perk-src') : label;
  });
  const total = domestic.length + global.length;
  const shown = active === 'global' ? global.length : domestic.length;
  const emptyState = total
    ? empty()
    : '<div class="panel empty">福利数据暂时不可用<button class="more" data-retry>重新加载</button></div>';

  return `<h1>AI 福利</h1>
    <p class="perk-lead">免费额度、模型赠送与限时活动${updated ? ` · ${esc(updated)} 更新` : ''}。活动与额度随时会变，本页只做索引，参与前请打开官方页面核对。</p>
    ${degraded.length ? `<p class="note perk-warn">${esc(degraded.join(' · '))}</p>` : ''}
    <nav class="chips game-filters" aria-label="福利筛选" role="group">
      ${FILTERS.map(([key, label]) => chip('filter', key, label, active === key)).join('')}
    </nav>
    <p class="perk-stats">共 ${total} 条（当前分类 ${shown}）· 平台福利 ${domestic.length} 个：即将到期 ${count('ending')}、有效/长期 ${count('active')}、以官方为准 ${count('unverified')}、已结束 ${count('expired')}、学生福利 ${domestic.filter(it => it.hasStudent).length} · 海外免费 API ${global.length} 家</p>
    ${list || emptyState}
    <p class="perk-sources">数据来源：${sources.join(' · ') || '社区公开目录'}。海外 API 的“可用/部分可用”是社区自动探测结果，不代表你的账号一定可用。</p>`;
}
