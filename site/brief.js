import { icon, esc, external, chip, matches, dayLabel, stamp } from './ui.js';
import { panorama } from './landscape.js';

// 清除模型生成的内部编号，保留可核对的来源与全文链接。
const clean = text => String(text ?? '').replace(/[（(]\s*[HN]\d+(?:[\s、,，]+[HN]\d+)*\s*[）)]/g,'');
const category = it => it.category || '其他';
function selectedItems(data, state) {
  return (data.items || data.threads || []).filter(it =>
    (state.category === 'all' || category(it) === state.category) &&
    matches(state.query, it.topic, it.title, it.category, it.tags, it.overview, it.why,
      it.implication, it.next, it.development, it.events?.map(e=>e.topic),
      it.sources?.map(s=>[s.title,s.source,s.original?.title].join(' '))));
}

function copyText(data, state) {
  const items = selectedItems(data, state);
  const date = state.date || data.date || '';
  const summary = !state.query && state.category==='all' ? clean(data.summary) : '';
  return [`【每日信息差 · ${date}】`, summary, ...items.map((it,i) =>
    [`${i+1}. ${it.topic}`, clean(it.overview), it.why && '为什么重要　'+clean(it.why),
      it.implication && '可能影响　'+clean(it.implication), it.next && '后续关注　'+clean(it.next),
      it.insufficient && '材料有限，请核对原文。',
      ...(it.sources||[]).map(s=>`[${s.source}] ${s.title} ${s.url}`+
        (s.original ? `\n关联报道　${s.original.title} ${s.original.url}` : ''))
    ].filter(Boolean).join('\n')
  )].filter(Boolean).join('\n\n');
}

function archive(data, state) {
  const dates = state.data.history?.dates || [];
  const current = state.date || data.date;
  const label = dayLabel(current) || '最新一期';
  const options = [['', '最新一期'], ...dates.map(date=>[date,date])];
  if (state.date && !dates.includes(state.date)) options.push([state.date,state.date]);
  return `<label class="archive">${icon('calendar',16)}${esc(label)}${icon('down',14)}
    <select id="archive" aria-label="选择简报日期">
      ${options.map(([v,l])=>`<option value="${esc(v)}" ${state.date===v?'selected':''}>${esc(l)}</option>`).join('')}
    </select></label>`;
}
function status(data, state) {
  const at = stamp(data.updatedAt);
  const mismatch = state.date && data.date && state.date !== data.date;
  const note = mismatch ? `归档于 ${state.date}，简报标注日期为 ${data.date}` :
    state.date ? '历史存档' : data.stale ? '沿用旧版' : '';
  return `${note ? `<span class="warn">${esc(note)}</span>`:''}
    ${at ? `<span class="update" title="北京时间 ${esc(at)}">${at.slice(-5)} 更新</span>`:''}`;
}
function hero(data, state, count) {
  const full = state.view === 'digest';
  const label = state.date ? '历史简报' : '今日简报';
  return `<section class="hero${full?'':' small'}">
    ${panorama}
    <div class="hero-info">
      <div class="hero-meta">${archive(data,state)}${status(data,state)}</div>
      <div class="hero-title">
        <h1>${full?label:'每日总榜'}</h1>
        <span class="ai">${icon('sparkle',15)}AI ${full?'生成':'评分'}</span>
        ${full && count ? `<button class="copy" data-copy>${icon('copy',15)}${state.query||state.category!=='all'?'复制筛选结果':'复制简报'}</button>`:''}
      </div>
      ${data.summary ? `<p id="summary">${esc(clean(data.summary))}</p>
        <button class="read-summary" aria-expanded="false" aria-controls="summary">展开摘要 ${icon('down',14)}</button>`:''}
    </div>
  </section>`;
}

function sourceList(it) {
  const links = it.sources || [];
  return `${it.insufficient ? '<small class="warn">材料有限，请核对原文</small>' : ''}
    ${links.length ? `<details class="sources">
      <summary>${icon('link',15)}${links.length} 条来源 ${icon('down',14)}</summary>
      <div class="source-list">${links.map(s=>
        external(s.url,`<b>${esc(s.source)}</b>${esc(s.title)}${icon('arrow',15)}`)+
        (s.original ? external(s.original.url,`<b>关联报道</b>${esc(s.original.title)}${icon('arrow',15)}`) : '')
      ).join('')}</div></details>` : ''}`;
}

function story(it, index, state) {
  const rank = it.rank || index+1;
  const description = it.overview || it.development;
  const info = [['为什么重要',it.why],['可能影响',it.implication],['后续关注',it.next]].filter(([,v])=>v);
  const more = info.length || it.events?.length;
  return `<article class="story panel">
    <div class="story-head"><span class="num">${esc(String(rank).padStart(2,'0'))}</span>
      <h3>${esc(it.topic || it.title)}</h3></div>
    <div class="tags">
      <span class="topic-tag" data-topic="${esc(category(it).split('/')[0])}">${esc(category(it))}</span>
      ${it.importance!=null ? `<small>重要性 ${esc(it.importance)}</small>`:''}
      ${(it.tags||[]).map(tag=>`<small># ${esc(tag)}</small>`).join('')}
    </div>
    ${description ? `<p>${esc(clean(description))}</p>` : ''}
    <div class="story-bottom">
      ${sourceList(it)}
      ${more ? `<details class="analysis" ${state.expanded || state.query ? 'open':''}>
        <summary><span>展开${it.events?'时间线':'解读'}</span><span>收起</span>${icon('down',16)}</summary>
        <div class="insights">
          ${info.map(([k,v])=>`<div><b>${k}</b><p>${esc(clean(v))}</p></div>`).join('')}
          ${(it.events||[]).map(e=>`<div class="event"><time>${esc(e.date)}</time>${esc(e.topic)}</div>`).join('')}
        </div>
      </details>` : ''}
    </div>
  </article>`;
}

function renderBrief(data, state, empty) {
  const isDigest = state.view === 'digest';
  const items = data.items || data.threads || [];
  const subset = selectedItems(data,state);
  const names = {weekly:'每周总榜',monthly:'每月总榜',threads:'事件脉络'};
  const heading = ['digest','daily'].includes(state.view) ? hero(data,state,subset.length) :
    `<section class="panel overview"><h1>${names[state.view]}</h1>
    <small>截至 ${esc(data.weekEnd || data.updatedDay || stamp(data.updatedAt))} ${data.stale?'· 沿用旧版':''}</small>
    <p>${esc(clean(data.summary))}</p></section>`;
  const cats = ['all',...new Set(items.map(category))];
  const filters = cats.map(c=>chip('category',c,c==='all'?`全部 ${items.length}`:c,c===state.category)).join('');
  const cards = subset.map((it,i)=>story(it,i,state)).join('');
  return `${heading}
    <div class="columns">
      <section class="feed">
        <div class="filters"><div class="chips">${filters}</div>
          ${subset.length ? `<button class="toggle-all" data-expand>${icon('list',17)}${state.expanded?'全部收起':'全部展开'}</button>`:''}
        </div>
        ${cards || empty(items.length ? '' : '本期暂无内容，请切换日期或稍后再试。')}
        <p class="note">${isDigest?'解读仅依据标题和摘要整理，关联报道由程序匹配。':'重要性由 AI 根据影响范围、持续时间和关注度综合评分。'}请以原始报道为准。</p>
      </section>
      <aside class="rail" id="rail" aria-label="最新天气与热搜"></aside>
    </div>`;
}

export { renderBrief, copyText };
