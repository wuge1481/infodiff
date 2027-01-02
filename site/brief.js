import { icon, esc, external, safeUrl, chip, matches, dayLabel, stamp } from './ui.js?v=53';
import { panorama } from './landscape.js?v=53';

// 清除模型生成的内部编号，保留可核对的来源与全文链接。
const clean = text => String(text ?? '').replace(/[（(]\s*[HN]\d+(?:[\s、,，]+[HN]\d+)*\s*[）)]/g,'');
const category = it => it.category || '其他';
function selectedItems(data, state) {
  return (data.items || data.threads || []).filter(it =>
    (state.category === 'all' || category(it) === state.category) &&
    matches(state.query, it.topic, it.title, it.category, it.tags, it.overview, it.why,
      it.implication, it.next, it.development, it.events?.map(e=>e.topic),
      it.sources?.map(s=>[s?.title,s?.source].join(' '))));
}

// 归档路径用于导航，简报自身的日期才是正文日期。复制时也要带上异常提示。
function dateWarning(data, state) {
  const mismatch = state.date && data.date && state.date !== data.date;
  return [
    mismatch && `归档于 ${state.date}，简报标注日期为 ${data.date}`,
    data.stale && '沿用旧版'
  ].filter(Boolean).join(' · ');
}

function copyText(data, state) {
  const items = selectedItems(data, state);
  const date = data.date || state.date || '';
  const summary = !state.query && state.category==='all' ? clean(data.summary) : '';
  return [`【每日信息差 · ${date}】`, dateWarning(data,state), summary, ...items.map((it,i) =>
    [`${i+1}. ${it.topic || it.title}`, clean(it.overview || it.development), it.why && '为什么重要　'+clean(it.why),
      it.implication && '可能影响　'+clean(it.implication), it.next && '后续关注　'+clean(it.next),
      it.topicTranslation==='source' && '标题据首条来源翻译，原题见来源。',
      it.topicTranslation==='pending' && '标题待译，暂列原文。',
      it.insufficient && '材料有限，请核对原文。',
      ...references(it).map(s=>`[${s.type} · ${s.source}] ${s.title} ${s.url}`)
    ].filter(Boolean).join('\n')
  )].filter(Boolean).join('\n\n');
}

function archiveNavigation({data, date, view}) {
  const days = new Set((data.history?.dates || []).filter(day=>/^\d{4}-\d\d-\d\d$/.test(day)));
  if (date) days.add(date);
  const dates = [...days].sort().reverse();
  const index = dates.indexOf(date);
  // 最新日榜可能已经归档。保留日期直链，但连续翻阅时跳过同一天。
  const latest = data[view]?.date;
  const older = date ? dates[index+1] : dates.find(day=>!latest || day<latest);
  // 空字符串指向最新一期，undefined 表示没有相邻期。
  const nextDate = dates[index-1];
  // 夜间任务缺席后，补齐的归档可能比入口文件新，按日期前后翻阅。
  const newer = !date ? (latest ? [...dates].reverse().find(day=>day>latest) : undefined)
    : nextDate===latest || (!nextDate && (!latest || date<latest)) ? '' : nextDate;
  return {dates, older, newer};
}

function archive(state) {
  const label = dayLabel(state.date || state.data[state.view]?.date).replace('日星期','日 周') || '最新一期';
  const kind = state.view==='daily' ? '日榜' : '简报';
  return `<nav class="archive-nav" aria-label="${kind}日期">
    <a id="older" aria-label="上一期">${icon('right',16)}</a>
    <label class="archive">${icon('calendar',15)}${esc(label)}${icon('down',14)}
      <select id="archive" aria-label="选择${kind}日期"></select>
    </label>
    <a id="newer" aria-label="下一期">${icon('right',16)}</a>
  </nav>`;
}
function status(data, state) {
  const at = stamp(data.updatedAt);
  const note = dateWarning(data,state);
  return `${at ? `<span class="update" title="北京时间 ${esc(at)}">${at.slice(-5)} 更新</span>`:''}
    ${note ? `<span class="warn">${esc(note)}</span>`:''}`;
}
function hero(data, state, count) {
  const full = state.view === 'digest';
  const label = full ? (state.date ? '历史简报' : '今日简报') : (state.date ? '历史日榜' : '每日总榜');
  return `<section class="hero${state.query?' searching':''}${full?'':' small'}">
    ${panorama}
    <div class="hero-info">
      ${archive(state)}
      ${status(data,state)}
      <div class="hero-title">
        <h1>${label}</h1>
        <span class="ai">${icon('sparkle',15)}${data.method==='rules'?'规则整理':full?'AI 生成':'AI 评分'}</span>
      </div>
      ${data.summary && !state.query ? `<p id="summary">${esc(clean(data.summary))}</p>
        <button class="read-summary" aria-expanded="false" aria-controls="summary">展开摘要 ${icon('down',14)}</button>`:''}
      ${full && count ? `<button class="copy" data-copy>${icon('copy',15)}${state.query||state.category!=='all'?'复制筛选结果':'复制简报'}</button>`:''}
    </div>
  </section>`;
}

// v16 及更早的 original 根据标题相似度追加，旧档仍可读，但不把这些自动关联当成引用。
function references(it) {
  const links=[],seen=new Set();
  for(const s of it.sources||[]) {
    const url=safeUrl(s?.url);
    if(!url||!s.title||seen.has(url))continue;
    seen.add(url);
    const {hostname:host,pathname}=new URL(url);
    const lookup=/^(?:s\.weibo\.com|(?:m|www)\.baidu\.com|index\.e\.kuaishou\.com|news\.google\.com|trends\.google\.com)$/i.test(host)||/\/(?:search|results|trending)(?:\/|$)/i.test(pathname);
    const forum=/(?:^|\.)(?:reddit\.com|lemmy\.world|zhihu\.com|v2ex\.com|news\.ycombinator\.com|weibo\.com|tieba\.baidu\.com|stackoverflow\.com|stackexchange\.com|hupu\.com|douban\.com|lobste\.rs)$/i.test(host);
    const type=lookup?'待核验入口':forum?'社区讨论':'报道与原始链接';
    links.push({url,title:s.title,source:s.source||host,type});
  }
  return links;
}
function sourceList(it) {
  const links=references(it);
  const sources=[...new Set(links.map(s=>s.source))].slice(0,2).join('、');
  const groups=['报道与原始链接','社区讨论','待核验入口'].map(type=>{
    const list=links.filter(s=>s.type===type);
    if(!list.length)return '';
    return '<div class="ref-group"><small>'+type+' · '+list.length+'</small>'+list.map(s=>
      external(s.url,`<b>${esc(s.source)}</b>${esc(s.title)}${icon('arrow',15)}`)
    ).join('')+'</div>';
  }).join('');
  return `${it.insufficient?'<small class="warn">材料有限，请核对原文</small>':''}
    ${links.length?`<details class="sources">
      <summary>${icon('link',15)}${links.length} 条来源 ${icon('down',14)}<span class="source-hint">${esc(sources)}</span></summary>
      <div class="source-list">${groups}<small>按链接类型整理。多个入口可能指向同一报道，请核对正文与时间。</small></div></details>`:''}`;
}

// 速览只保留标题，展开某一项时仍可查看完整内容和证据。
function speedRow(it,index,body) {
  return `<details class="quick-row">
    <summary><span class="num">${esc(String(it.rank||index+1).padStart(2,'0'))}</span>
      <span>${esc(it.topic||it.title)}</span>${icon('down',17)}</summary>
    ${body}
  </details>`;
}

function story(it, index, state) {
  const rank = it.rank || index+1;
  const description = it.overview || it.development;
  const info = [['为什么重要',it.why],['可能影响',it.implication],['后续关注',it.next]].filter(([,v])=>v);
  const more = info.length || it.events?.length;
  const body = `<div class="tags">
      <span class="topic-tag" data-topic="${esc(category(it).split('/')[0])}">${esc(category(it))}</span>
      ${it.topicTranslation==='source'?'<small title="可在来源中核对原题">原题译文</small>':it.topicTranslation==='pending'?'<small class="warn">标题待译</small>':''}
      ${it.importance!=null ? `<small>重要性 ${esc(it.importance)}</small>`:''}
      ${(it.tags||[]).map(tag=>`<small># ${esc(tag)}</small>`).join('')}
    </div>
    ${description ? `<p>${esc(clean(description))}</p>` : ''}
    <div class="story-bottom">
      ${sourceList(it)}
      ${more ? `<details class="analysis" ${state.mode==='deep' || state.mode==='scan' ? 'open':''}>
        <summary><span>展开${it.events?'时间线':'解读'}</span><span>收起</span>${icon('down',16)}</summary>
        <div class="insights">
          ${info.map(([k,v])=>`<div><b>${k}</b><p>${esc(clean(v))}</p></div>`).join('')}
          ${(it.events||[]).map(e=>`<div class="event"><time>${esc(e.date)}</time>${esc(e.topic)}</div>`).join('')}
        </div>
      </details>` : ''}
    </div>`;
  if (state.mode==='scan') return speedRow(it,index,body);
  return `<article class="story panel">
    <div class="story-head"><span class="num">${esc(String(rank).padStart(2,'0'))}</span>
      <h3>${esc(it.topic || it.title)}</h3></div>
    ${body}
  </article>`;
}

function productionNote(data) {
  const work=data.process;
  if(data.method==='rules'||work?.version!==1)return '';
  const check=work.review==='model'?`独立模型标记 ${Number(work.flags)||0} 条待核线索`:
    work.review==='budget'?'复核预算不足，使用本地规则':
    work.review==='failed'?'独立复核未完成，使用本地规则':'本地规则检查引用与重复内容';
  return `<details class="brief-process"><summary>这份简报是怎么做的？ ${icon('down',14)}</summary>
    <p>本地去重后保留 ${Number(work.links)||0} 条链接，按标题分为 ${Number(work.groups)||0} 组。${check}。由一个模型撰写中文简报，程序核对来源编号，缺少引用的条目不发布。</p>
    <p>只读到标题或热榜讨论时，不能据此独立核实事实。请展开每条的来源查看原文。</p></details>`;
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
  const modes = [['scan','速览','只看标题，点击单条展开'],['summary','摘要','显示各条摘要'],['deep','深读','展开所有解读和时间线']];
  const reading = modes.map(([key,label,hint])=>
    `<button class="chip" data-mode="${key}" aria-pressed="${state.mode===key}" title="${hint}">${label}</button>`).join('');
  const cards = subset.map((it,i)=>story(it,i,state)).join('');
  return `${heading}
    ${isDigest&&!state.date?'<nav class="fx-strip" aria-label="阅读捷径"><a href="#changes">上次以来'+(state.newTopics!=null?' · '+state.newTopics+' 个新话题':'')+'</a><a href="#pulse">对照报道</a><a href="#follow">我的关注</a><a href="#desk">工作台 ↗</a></nav>':''}
    <div class="columns">
      <section class="feed">
        <div class="filters"><div class="chips">${filters}</div>
          <div class="segments layout" role="group" aria-label="阅读方式">${reading}</div>
        </div>
        ${state.query ? `<div class="result-info" role="status">找到 ${subset.length} 条相关内容<button data-clear>清除搜索</button></div>` : ''}
        ${cards && state.mode==='scan' ? `<div class="panel scan">${cards}</div>` : cards || empty(items.length ? '' : '本期暂无内容，请切换日期或稍后再试。')}
        ${productionNote(data)}
        <p class="note">${data.method==='rules'?'本期由规则整理，依据标题与来源归组，未调用 AI 生成摘要。':isDigest?'解读依据所收录的标题整理。热度和讨论量无法证明消息属实。':'重要性由 AI 根据影响范围、持续时间和关注度综合评分。'}请以原始报道为准。</p>
      </section>
      <aside class="rail" id="rail" aria-label="最新天气与热搜"></aside>
    </div>`;
}

export { renderBrief, copyText, archive, archiveNavigation };
