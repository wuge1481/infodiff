import { esc, prefs, matches, external } from './ui.js?v=19';

// 「AI 学习」板块：每日一词 / 知识地图 / 学习路径 / 每周小测 / 资源库 / 进度。
// 进度只存在本机浏览器（prefs → localStorage），不上传任何服务器。

const LEVELS = { 1: '入门', 2: '进阶', 3: '实战' };
const ui = { area: 'all', resLevel: 'all', offset: 0, answers: {}, quiz: null };
let currentData = null;
let currentPicks = [];

const todayBJ = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const dayNo = day => Math.floor(Date.parse(day + 'T00:00:00Z') / 86400000);
const weekNo = () => Math.floor((Date.now() + 8 * 3600000) / (7 * 86400000));

function readList(key) {
  try {
    const raw = prefs.get('learn-' + key, '');
    if (raw) {
      const v = JSON.parse(raw);
      return Array.isArray(v) ? v : [];
    }
    if (key === 'saved') {
      const legacy = JSON.parse(prefs.get('learn-learn-saved', '[]'));
      if (Array.isArray(legacy)) return legacy;
    }
    return [];
  } catch { return []; }
}
function writeList(key, arr) { return prefs.set('learn-' + key, JSON.stringify(arr)); }
function readStages() {
  try { const v = JSON.parse(prefs.get('learn-stage', '{}')); return v && typeof v === 'object' ? v : {}; } catch { return {}; }
}
function storedQuiz() {
  try { const v = JSON.parse(prefs.get('learn-quiz', 'null')); return v && v.week === weekNo() ? v : null; } catch { return null; }
}

function picksOf(quiz) {
  if (!Array.isArray(quiz) || !quiz.length) return [];
  const n = quiz.length, w = weekNo(), out = [];
  for (let i = 0; i < Math.min(5, n); i++) out.push(quiz[(((w * 5) + i) % n + n) % n]);
  return out;
}
function dailyOf(data) {
  const list = data.concepts || [];
  if (!list.length) return null;
  const n = list.length;
  return list[(((dayNo(todayBJ()) % n) + n + ui.offset) % n)];
}

function tag(areaName, level) {
  return `<span class="learn-tags"><span class="learn-tag area">${esc(areaName)}</span><span class="learn-tag level-${level}">${esc(LEVELS[level] || '入门')}</span></span>`;
}

function relatedChips(concept, byId, terms) {
  const ids = Array.isArray(concept.related) ? concept.related.filter(id => byId.has(id)) : [];
  if (!ids.length) return '';
  return `<div class="learn-related"><small>相关概念</small>${ids.map(id =>
    `<button class="chip" data-learn-act="goto" data-id="${esc(id)}">${esc(terms.get(id) || id)}</button>`).join('')}</div>`;
}

function conceptBody(c, ctx) {
  const { byId, terms, learned, saved, areaName } = ctx;
  const learnedOn = learned.has(c.id), savedOn = saved.has(c.id);
  return `${tag(areaName(c.area), c.level)}
    <p class="learn-oneliner">${esc(c.oneLiner || '')}</p>
    <div class="learn-quote"><b>打个比方</b><p>${esc(c.analogy || '')}</p></div>
    <p class="learn-detail">${esc(c.detail || '')}</p>
    <div class="learn-note"><b>为什么重要</b>${esc(c.why || '')}</div>
    <div class="learn-note"><b>举个例子</b>${esc(c.example || '')}</div>
    <div class="learn-actions">
      <button class="learn-btn${learnedOn ? ' on' : ''}" data-learn-act="learn" data-id="${esc(c.id)}" aria-pressed="${learnedOn}">${learnedOn ? '✓ 学会了' : '标记学会'}</button>
      <button class="learn-btn${savedOn ? ' on' : ''}" data-learn-act="save" data-id="${esc(c.id)}" aria-pressed="${savedOn}">${savedOn ? '★ 已收藏' : '☆ 收藏'}</button>
      <button class="learn-btn" data-learn-act="ask" data-id="${esc(c.id)}">问 AI 解释</button>
    </div>
    ${relatedChips(c, byId, terms)}`;
}

function conceptDetails(c, ctx) {
  return `<details class="learn-item" data-cid="${esc(c.id)}">
    <summary><span class="learn-item-term">${esc(c.term)}</span><span class="learn-item-line">${esc(c.oneLiner || '')}</span><span class="learn-tag level-${c.level}">${esc(LEVELS[c.level] || '入门')}</span></summary>
    <div class="learn-item-body">${conceptBody(c, ctx)}</div>
  </details>`;
}

function renderQuiz(data, ctx) {
  const quiz = data.quiz || [];
  currentPicks = picksOf(quiz);
  if (!currentPicks.length) return '';
  const stored = ui.quiz || storedQuiz();
  const areaName = ctx.areaName;
  if (stored) {
    const rows = currentPicks.map((q, i) => `<div class="learn-q done">
      <p><b>${i + 1}. ${esc(q.q)}</b></p>
      <div class="learn-opts">${q.options.map((o, j) => `<span class="${j === q.answer ? 'right' : ''}">${esc(o)}${j === q.answer ? ' ✓' : ''}</span>`).join('')}</div>
      <p class="learn-explain">${esc(q.explain || '')}</p></div>`).join('');
    return `<section class="panel block learn-block" id="learn-quiz">
      <h2>每周小测 <small>5 题 · 每周轮换</small></h2>
      <p class="learn-score">本周成绩 <b>${stored.score} / ${stored.total}</b> ${stored.score === stored.total ? '🎉 全对！' : stored.score >= stored.total - 1 ? '不错！' : '没关系，回去看看知识地图再试一次。'}</p>
      ${rows}
      <button class="more" data-learn-act="quiz-retry">再做一次</button>
    </section>`;
  }
  const rows = currentPicks.map((q, i) => `<fieldset class="learn-q">
    <legend>${i + 1}. ${esc(q.q)}</legend>
    <div class="learn-opts">
      ${q.options.map((o, j) => `<label><input type="radio" name="lq${i}" value="${j}" data-learn-quiz="${i}" ${ui.answers[i] === j ? 'checked' : ''}><span>${esc(o)}</span></label>`).join('')}
    </div></fieldset>`).join('');
  return `<section class="panel block learn-block" id="learn-quiz">
    <h2>每周小测 <small>5 题 · 每周轮换</small></h2>
    <p class="note">做错的题不用慌，提交后会告诉你为什么。</p>
    ${rows}
    <button class="solid learn-submit" data-learn-act="quiz-submit">提交答案</button>
  </section>`;
}

function renderResources(data, ctx, q) {
  const res = data.resources || [];
  const q2 = q || '';
  const list = res.filter(r => {
    if (ui.resLevel !== 'all' && r.level !== ui.resLevel) return false;
    return matches(q2, r.name, r.note, r.type, r.level, r.lang);
  });
  if (!list.length) return '';
  const chips = ['all', '入门', '进阶'].map(l => `<button class="chip" data-learn-act="res" data-v="${l}" aria-pressed="${ui.resLevel === l}">${l === 'all' ? '全部' : l}</button>`).join('');
  return `<section class="panel block learn-block" id="learn-res">
    <h2>资源库 <small>${res.length} 个精选 · 挑一个开始</small></h2>
    <div class="chips learn-filter">${chips}</div>
    <div class="learn-res-list">
      ${list.map(r => `<div class="learn-res">
        <div class="learn-res-head">${external(r.url, esc(r.name))}
          <span class="learn-tag">${esc(r.type || '资源')}</span>
          <span class="learn-tag">${esc(r.level || '')}</span>
          ${r.free ? '<span class="learn-tag free">免费</span>' : ''}
        </div>
        <small class="learn-res-meta">${esc([r.lang, r.duration].filter(Boolean).join(' · '))}</small>
        ${r.note ? `<p class="learn-res-note">${esc(r.note)}</p>` : ''}
      </div>`).join('')}
    </div>
  </section>`;
}

function renderPaths(data, ctx) {
  const paths = data.paths || [];
  if (!paths.length) return '';
  const stages = readStages();
  let done = 0, total = 0;
  const cards = paths.map(p => {
    const rows = (p.stages || []).map((s, i) => {
      const key = p.id + ':' + i;
      const checked = !!stages[key];
      if (checked) done++;
      total++;
      const cs = (s.concepts || []).map(id => ctx.byId.has(id)
        ? `<button class="chip" data-learn-act="goto" data-id="${esc(id)}">${esc(ctx.terms.get(id) || id)}</button>` : '').join('');
      return `<li class="learn-stage${checked ? ' done' : ''}">
        <label class="learn-check"><input type="checkbox" data-learn-stage="${esc(key)}" ${checked ? 'checked' : ''}><span>${esc(s.name)}</span></label>
        <p class="learn-stage-goal">${esc(s.goal || '')}</p>
        <div class="learn-related">${cs}</div>
        <p class="learn-task"><b>动手</b>${esc(s.task || '')}</p>
      </li>`;
    }).join('');
    return `<article class="learn-path">
      <h3>${esc(p.name)} <small>${esc(String(p.weeks || '') + ' 周 · ' + (p.audience || ''))}</small></h3>
      <p class="learn-goal">${esc(p.goal || '')}</p>
      <ol class="learn-stages">${rows}</ol>
    </article>`;
  }).join('');
  return `<section class="panel block learn-block" id="learn-paths">
    <h2>学习路径 <small>勾选完成 ${done}/${total} 段</small></h2>
    <p class="note">按自己的节奏来；勾选只记在这台设备上。</p>
    <div class="learn-path-list">${cards}</div>
  </section>`;
}

export function renderLearn(data, state, empty) {
  if (!data || !Array.isArray(data.concepts) || !data.concepts.length) return empty ? empty('学习内容暂时不可用') : '';
  currentData = data;
  const q = (state && state.query) || '';
  const concepts = data.concepts;
  const byId = new Map(concepts.map(c => [c.id, c]));
  const terms = new Map(concepts.map(c => [c.id, c.term]));
  const areas = data.areas || [];
  const areaName = id => (areas.find(a => a.id === id) || {}).name || id;
  const learned = new Set(readList('learned'));
  const saved = new Set(readList('saved'));
  const ctx = { byId, terms, learned, saved, areaName };
  const stored = ui.quiz || storedQuiz();
  const stages = readStages();
  const doneCount = Object.values(stages).filter(Boolean).length;
  const totalStages = (data.paths || []).reduce((n, p) => n + (p.stages || []).length, 0);

  const head = `<h1>${esc(data.title || 'AI 学习')}</h1>
  <p class="note">${esc(data.intro || '')}</p>
  <div class="learn-progress panel">
    <span>已学会 <b>${learned.size}</b>/${concepts.length}</span>
    <span>收藏 <b>${saved.size}</b></span>
    <span>本周小测 <b>${stored ? stored.score + '/' + stored.total : '未做'}</b></span>
    <span>路径完成 <b>${doneCount}</b>/${totalStages || 4} 段</span>
    <span class="learn-progress-links"><a href="#news">今日新闻</a> · <a href="#airank">AI 模型榜</a> · <a href="#digest">今日解读</a></span>
  </div>`;

  if (q) {
    const hits = concepts.filter(c => matches(q, c.term, c.oneLiner, c.analogy, c.detail, c.why, c.example));
    const resHTML = renderResources(data, ctx, q);
    return head + (hits.length
      ? `<section class="panel block learn-block" id="learn-map"><h2>概念搜索 <small>${hits.length} 条</small></h2><div class="learn-list">${hits.map(c => conceptDetails(c, ctx)).join('')}</div></section>`
      : (resHTML ? '' : (empty ? empty('没有找到相关概念或资源') : ''))) + resHTML;
  }

  const daily = dailyOf(data);
  const dailyHTML = daily ? `<section class="panel block learn-block learn-daily" id="learn-daily">
    <div class="learn-head"><h2>每日一词 <small>${todayBJ()}</small></h2><button class="more" data-learn-act="next">换一个</button></div>
    <div class="learn-card">
      ${tag(areaName(daily.area), daily.level)}
      <h3>${esc(daily.term)}</h3>
      <p class="learn-oneliner">${esc(daily.oneLiner || '')}</p>
      <div class="learn-quote"><b>打个比方</b><p>${esc(daily.analogy || '')}</p></div>
      <p class="learn-detail">${esc(daily.detail || '')}</p>
      <div class="learn-note"><b>为什么重要</b>${esc(daily.why || '')}</div>
      <div class="learn-note"><b>举个例子</b>${esc(daily.example || '')}</div>
      <div class="learn-actions">
        <button class="learn-btn${learned.has(daily.id) ? ' on' : ''}" data-learn-act="learn" data-id="${esc(daily.id)}" aria-pressed="${learned.has(daily.id)}">${learned.has(daily.id) ? '✓ 学会了' : '标记学会'}</button>
        <button class="learn-btn${saved.has(daily.id) ? ' on' : ''}" data-learn-act="save" data-id="${esc(daily.id)}" aria-pressed="${saved.has(daily.id)}">${saved.has(daily.id) ? '★ 已收藏' : '☆ 收藏'}</button>
        <button class="learn-btn" data-learn-act="ask" data-id="${esc(daily.id)}">问 AI 解释</button>
      </div>
      ${relatedChips(daily, byId, terms)}
    </div>
  </section>` : '';

  const filter = ui.area === 'all';
  const shown = concepts.filter(c => filter || c.area === ui.area);
  const mapChips = `<button class="chip" data-learn-act="area" data-v="all" aria-pressed="${filter}">全部 ${concepts.length}</button>` +
    areas.map(a => `<button class="chip" data-learn-act="area" data-v="${esc(a.id)}" aria-pressed="${ui.area === a.id}">${esc(a.name)} ${concepts.filter(c => c.area === a.id).length}</button>`).join('');
  const mapHTML = `<section class="panel block learn-block" id="learn-map">
    <h2>知识地图 <small>${areas.length} 大板块 · ${concepts.length} 个概念</small></h2>
    <div class="chips learn-filter">${mapChips}</div>
    <div class="learn-list">${shown.map(c => conceptDetails(c, ctx)).join('')}</div>
  </section>`;

  return head + dailyHTML + mapHTML + renderPaths(data, ctx) + renderQuiz(data, ctx) + renderResources(data, ctx, '');
}

function askAI(text) {
  const fab = document.querySelector('#qaFab');
  const panel = document.querySelector('#qaPanel');
  const input = document.querySelector('#qaInput');
  const form = document.querySelector('#qaForm');
  if (!input || !form) return;
  if (panel && panel.hidden && fab) fab.click();
  input.value = text;
  if (typeof form.requestSubmit === 'function') form.requestSubmit();
  else form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
}

export function initLearn({ main, render, notify }) {
  if (initLearn.bound) return;
  initLearn.bound = true;

  main.addEventListener('click', e => {
    const btn = e.target.closest('[data-learn-act]');
    if (!btn) return;
    const act = btn.dataset.learnAct;
    if (act === 'learn' || act === 'save') {
      const key = act === 'learn' ? 'learned' : 'saved';
      const cur = readList(key);
      const id = btn.dataset.id;
      const i = cur.indexOf(id);
      if (i >= 0) cur.splice(i, 1); else cur.push(id);
      const ok = writeList(key, cur);
      if (!ok) notify && notify('浏览器存储不可用，进度仅本次有效');
      else if (notify) notify(act === 'learn' ? (i >= 0 ? '已取消「学会了」' : '已标记学会 ✓') : (i >= 0 ? '已取消收藏' : '已收藏 ☆'));
      render();
    } else if (act === 'next') {
      ui.offset = (ui.offset + 1) % Math.max(1, (currentData?.concepts || []).length);
      render();
    } else if (act === 'area') {
      ui.area = btn.dataset.v || 'all';
      render();
    } else if (act === 'res') {
      ui.resLevel = btn.dataset.v || 'all';
      render();
    } else if (act === 'goto') {
      const id = btn.dataset.id;
      const c = currentData && currentData.concepts.find(x => x.id === id);
      if (c && ui.area !== 'all' && c.area !== ui.area) { ui.area = 'all'; render(); }
      const card = main.querySelector(`details[data-cid="${CSS.escape(id)}"]`);
      if (card) { card.open = true; card.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
    } else if (act === 'ask') {
      const c = currentData?.concepts.find(x => x.id === btn.dataset.id);
      if (c) askAI(`用大白话解释「${c.term}」，给我一个生活中的类比，并举一个实际例子。`);
    } else if (act === 'quiz-submit') {
      const picks = currentPicks;
      let score = 0;
      for (let i = 0; i < picks.length; i++) if (ui.answers[i] === picks[i].answer) score++;
      const result = { week: weekNo(), score, total: picks.length };
      prefs.set('learn-quiz', JSON.stringify(result));
      ui.quiz = result;
      render();
      if (notify) notify(`本周小测 ${score} / ${picks.length}`);
    } else if (act === 'quiz-retry') {
      ui.quiz = null;
      ui.answers = {};
      prefs.set('learn-quiz', '');
      render();
    }
  });

  main.addEventListener('change', e => {
    if (e.target.matches('[data-learn-stage]')) {
      const key = e.target.dataset.learnStage;
      const stages = readStages();
      if (e.target.checked) stages[key] = true; else delete stages[key];
      const ok = prefs.set('learn-stage', JSON.stringify(stages));
      if (!ok && notify) notify('浏览器存储不可用，进度仅本次有效');
      render();
      return;
    }
    if (e.target.matches('[data-learn-quiz]')) {
      ui.answers[Number(e.target.dataset.learnQuiz)] = Number(e.target.value);
    }
  });
}
