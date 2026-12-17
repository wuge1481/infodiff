import { chip, esc, external, icon, matches, stamp } from './ui.js?v=15';

const title = {github:'GitHub 热门项目',plugins:'DSH 插件榜',airank:'AI 模型榜'};
const domains = {
  text:['文本','文本综合榜'], image:['图像','图像生成榜'], video:['视频','视频生成榜'],
  music:['音乐','音乐生成榜'], intelligence:['能力指数','能力指数榜'],
  livebench:['LiveBench','LiveBench 综合分'], benchlm:['BenchLM','BenchLM 综合'], epoch:['Epoch','Epoch 能力指数']
};

// 仅展示来源提供的名次。梯队的 AI 评分和无名次的指数都放在数值栏。
function modelRow(row,query,board) {
  const name = row.name || row.model;
  const metrics = [row.elo!=null && `Elo ${row.elo}`, row.overall!=null && `综合 ${row.overall}`,
    row.score!=null && `评分 ${row.score}`, row.eci!=null && `ECI ${row.eci}`,
    row.intelligence!=null && `指数 ${row.intelligence}`, row.winRate!=null && `胜率 ${row.winRate}%`].filter(Boolean);
  const company = row.company || row.vendor;
  const info = [company && name!==company && !name.startsWith(company+':') && company,
    row.country && row.country!=='未知' && [row.flag,row.country].filter(Boolean).join(' '), row.purpose, row.arch, ...metrics.slice(1)].filter(Boolean);
  const tags = [row.free!=null && (row.free?'免费':'付费'), row.open!=null && (row.open?'开放权重':'闭源')].filter(Boolean);
  const price = value => value==null ? '—' : '$'+value;
  const prices = row.priceIn!=null || row.priceOut!=null ? `${price(row.priceIn)} / ${price(row.priceOut)}` : '';
  if (!matches(query,board,name,row.vendor,row.model,row.note,info,metrics,tags,prices,row.open===true?'开源':'')) return '';
  return `<div class="model${row.rank==null?' unranked':''}">
    ${row.rank==null?'':`<i class="rank">${esc(row.rank)}</i>`}
    <div class="model-info"><b>${esc(name)}</b>
      ${info.length?`<small>${esc(info.join(' · '))}</small>`:''}
      ${row.note?`<small class="model-note">${esc(row.note)}</small>`:''}
    </div>
    <div class="model-value">
      ${metrics.length?`<strong>${esc(metrics[0])}</strong>`:''}
      ${prices?`<small>${esc(prices)}</small>`:''}
      ${tags.map(tag=>`<span>${tag}</span>`).join('')}
    </div></div>`;
}

function rankBoard({label,name,tier,rows,source,date,overview},query) {
  const hasPrice = rows.some(row=>row.priceIn!=null || row.priceOut!=null);
  const meta = [source,date,hasPrice && '输入 / 输出价格（美元／百万 token）'].filter(Boolean).join(' · ');
  const context = [label,name,tier,source,date];
  const body = rows.length ? rows.map(row=>modelRow(row,query,context)).join('')
    : matches(query,context,overview) ? `<p>${esc(overview)}</p>` : '';
  if (!body) return '';
  return `<section class="panel block rank-board">
    <h2>${tier?`<span class="rank-tier">${esc(tier)}</span> `:''}${esc(name)}</h2>
    ${meta?`<small>${esc(meta)}</small>`:''}${body}</section>`;
}

function rankings(data,{group,query},empty) {
  const boards = [];
  const validRows = items => Array.isArray(items) ? items.filter(row=>typeof (row?.name || row?.model)==='string') : [];
  for (const tier of Array.isArray(data.landscape?.tiers) ? data.landscape.tiers : []) {
    const rows = validRows(tier?.models);
    if (rows.length) boards.push({key:'landscape',label:'全球格局',name:tier.name || '全球格局',
      tier:tier.tier,rows,source:'全球格局 · AI 综合评估'});
  }
  for (const [key,[label,name]] of Object.entries(domains)) {
    const board = data[key];
    const rows = validRows(board?.items);
    if (rows.length) boards.push({key,label:board.title||label,name:board.title||name,rows,source:board.source,date:board.date});
    else if (data.domains?.[key]) boards.push({key,label,name:name+' · 领域概览',rows,
      overview:data.domains[key],source:'AI 整理，仅供参考'});
  }
  const mainCount=boards.length;
  for (const [key,board] of Object.entries(data.boards||{})) {
    const rows=validRows(board?.items);
    if (rows.length) boards.push({key,label:board.title,name:board.title,rows,source:board.source,date:board.date});
  }
  if (!boards.length) return empty('暂无模型榜单，请稍后再试。');
  const extra=mainCount?boards.slice(mainCount):[];
  const primary=mainCount?boards.slice(0,mainCount):boards;
  const groups = new Map([['all',extra.length?'主要榜单':'全部'],...primary.map(b=>[b.key,b.label])]);
  const current = boards.some(b=>b.key===group) ? group : 'all';
  const filters = Array.from(groups,([key,label])=>chip('group',key,label,key===current)).join('');
  const summary = current==='all' ? data.summary : current==='landscape' ? data.landscape?.summary : '';
  const visible=current==='all'?(query?boards:primary):boards.filter(b=>b.key===current);
  const cards=visible.map(b=>rankBoard(b,query)).join('');
  const more=extra.length?`<select data-extra-board aria-label="更多分榜" style="max-width:100%"><option value="all">更多分榜（${extra.length}）</option>${extra.map(b=>`<option value="${esc(b.key)}"${b.key===current?' selected':''}>${esc(b.label)}</option>`).join('')}</select>`:'';
  return `<button class="more" data-switch-edition>选择外观与新版模型榜</button><div class="chips rank-filters" role="group" aria-label="选择模型榜单">${filters}</div>${more}
    ${!query && summary ? `<details class="rank-summary panel"><summary>${current==='all'?'榜单速览':'全球格局概览'} ${icon('down',16)}</summary><p>${esc(summary)}</p></details>`:''}
    ${cards||empty()}`;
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
function renderDiscover(data,state,empty) {
  const {view,query} = state;
  const notes = {
    github:'来源为 GitHub Trending，AI 注释依据项目自述整理。',
    airank:'保留各数据源的原始名次，不同榜单的分数不可直接比较。',
    plugins:`目录收录 ${data.total} 个插件。热度按社区星数 60% 与 npm 月下载量 40% 加权计算，均速考虑了发布时间。`
  };
  const cards = view==='airank'? rankings(data,state,empty):projects(data,query,view==='plugins');
  return `<h1>${title[view]}</h1>
    <p class="note">${esc(notes[view])}　${esc(stamp(data.updatedAt))} ${data.stale?'· 沿用旧版':''}</p>
    ${view!=='airank' && !query && data.summary?`<p class="panel block">${esc(data.summary)}</p>`:''}
    ${cards||empty()}`;
}

export { renderDiscover };
