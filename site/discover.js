import { esc, external, matches, stamp } from './ui.js';

const title = {github:'GitHub 热门项目',plugins:'DSH 插件榜',airank:'AI 模型榜'};
const domains = {text:'文本综合榜',image:'图像生成榜',video:'视频生成榜',music:'音乐生成榜',intelligence:'能力指数榜',livebench:'LiveBench 综合分',benchlm:'BenchLM 综合',epoch:'Epoch 能力指数'};

function models(data,query) {
  return Object.entries(domains).map(([key,name])=>{
    const board = data[key];
    if (!board?.items?.length) {
      const text = data.domains?.[key];
      return text && matches(query,name,text) ? `<section class="panel block">
        <h2>${name} · 领域概览</h2><p>${esc(text)}</p><small>AI 整理，仅供参考</small></section>` : '';
    }
    const rows = board.items.filter(r=>matches(query,name,r.name,r.vendor,r.model,board.source));
    if (!rows.length) return '';
    return `<section class="panel block"><h2>${name}</h2>
      <small>${esc(board.source)} ${esc(board.date)}</small>
      ${rows.map(r=>{
        const metrics = [r.elo!=null && `Elo ${r.elo}`, r.winRate!=null && `胜率 ${r.winRate}%`,
          r.intelligence!=null && `指数 ${r.intelligence}`, r.overall!=null && `综合 ${r.overall}`, r.score!=null && `分数 ${r.score}`, r.eci!=null && `ECI ${r.eci}`].filter(Boolean);
        return `<div class="model"><i>${esc(r.rank)}</i><b>${r.flag?esc(r.flag)+' ':''}${esc(r.name||r.model)}</b>
          <small>${esc(metrics.join(' · '))}</small>
          ${r.company?`<small>${esc(r.company)} · ${esc(r.country||'')}</small>`:""}
          ${r.purpose?`<em>${esc(r.purpose)}</em>`:""}${r.arch?`<em>${esc(r.arch)}</em>`:""}
          ${r.free!=null?`<span>${r.free?'免费':'付费'}${r.priceIn!=null?` ${r.priceIn}/${r.priceOut}`:""}</span>`:""}
          <span>${r.open==null?'未知':r.open?'开源':'闭源'}</span></div>`;
      }).join('')}</section>`;
  }).join('');
}
function projects(data,query,plugins) {
  const headings = {T1:'第一梯队',T2:'第二梯队',T3:'值得关注'};
  const groups = plugins ? Object.keys(headings):[''];
  return groups.map(group=>{
    const cards = (data.items||[]).map((r,i)=>{
      if ((group && r.tier!==group)||!matches(query,r.repo,r.name,r.desc,r.what,r.note,r.lang,r.summary,r.category)) return '';
      const desc = r.desc || r.summary;
      return `<article class="panel project">
        <h3><i>${esc(r.rank||i+1)}</i>${external(r.url,esc(plugins?r.name:r.repo))}</h3>
        <div class="tags">
          <span class="topic-tag">${esc(r.lang||r.category||'GitHub')}</span>
          <small>★ ${esc(r.stars)}</small>${r.starsToday?`<small>今日 +${esc(r.starsToday)}</small>`:''}
          ${plugins?`<small>热度 ${esc(r.score)}</small>${r.downloads!=null?`<small>月下载 ${esc(r.downloads)}</small>`:''}`:''}
        </div>
        ${r.what?`<p>${esc(r.what)}</p>`:''}
        ${desc?`<p>${esc(desc)}</p>`:''}
        ${r.note?`<p class="note">${esc(r.note)}</p>`:''}
        ${plugins?`<div class="actions"><small>${esc((r.added||r.publishedAt||'').slice(0,10))} · 均速 ${esc(r.velocity)}</small>
          ${external(r.url,'GitHub')}${external('https://www.npmjs.com/package/'+r.name,'npm')}</div>`:''}
      </article>`;
    }).join('');
    return cards ? `${group?`<h2>${headings[group]}</h2>`:''}<div class="project-grid">${cards}</div>`:'';
  }).join('');
}
function landscapeHtml(data) {
  if (!data.landscape?.tiers?.length) return '';
  const tiers = data.landscape.tiers.map(t => `
    <section class="panel block"><h2>${esc(t.tier)} · ${esc(t.name)}</h2>
    ${t.models.map(m => `<div class="model"><i>${esc(m.score)}</i><b>${m.flag?esc(m.flag)+' ':''}${esc(m.name)}</b>
      <small>${esc(m.company||'')} · ${esc(m.country||'')}</small>
      ${m.note?`<small>${esc(m.note)}</small>`:""}
      <span>${m.open?'开源':'闭源'}</span></div>`).join('')}</section>`).join('');
  return `<section class="panel block"><h2>🗺️ 全球格局</h2>${data.landscape.summary?`<p>${esc(data.landscape.summary)}</p>`:""}</section>` + tiers;
}
function renderDiscover(data,state,empty) {
  const {view,query} = state;
  const notes = {
    github:'来源为 GitHub Trending，AI 注释依据项目自述整理。',
    airank:'保留各数据源的原始名次，不同榜单的分数不可直接比较。',
    plugins:`目录收录 ${data.total} 个插件。热度按社区星数 60% 与 npm 月下载量 40% 加权计算，均速考虑了发布时间。`
  };
  const cards = view==='airank'? landscapeHtml(data)+models(data,query):projects(data,query,view==='plugins');
  return `<h1>${title[view]}</h1>
    <p class="note">${esc(notes[view])}　${esc(stamp(data.updatedAt))} ${data.stale?'· 沿用旧版':''}</p>
    ${!query && data.summary?`<p class="panel block">${esc(data.summary)}</p>`:''}
    ${cards||empty()}`;
}

export { renderDiscover };
