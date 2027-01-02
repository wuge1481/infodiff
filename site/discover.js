import { chip, esc, external, icon, matches, stamp } from './ui.js?v=55';

const title = {github:'GitHub 热门项目',plugins:'DSH 插件榜',airank:'AI 模型榜'};
const domains = {
  text:['文本','文本综合榜'], image:['图像','图像生成榜'], video:['视频','视频生成榜'],
  music:['音乐','音乐生成榜'], intelligence:['能力指数','能力指数榜'],
  livebench:['LiveBench','LiveBench 综合分'], benchlm:['BenchLM','BenchLM 综合'], epoch:['Epoch','Epoch 能力指数']
};

// 这些分榜的架构由模型标注，按赛道推断的兜底值不能当作厂商披露。
function architecture(row,key) {
  const value=typeof row.arch==='string'?row.arch.trim():'';
  if (!value || !['text','image','intelligence'].includes(key)) return value;
  const inferred=/[（(]推断[)）]$/.test(value);
  return (inferred?'架构推断 · ':'AI 标注 · ')+value.replace(/[（(]推断[)）]$/,'');
}

// 仅展示来源提供的名次。梯队的 AI 评分和无名次的指数都放在数值栏。
function modelRow(row,query,board,key) {
  const name = row.name || row.model;
  const metrics = [key==='fresh' && row.created && '上架 '+row.created,
    key==='usage' && Number.isFinite(row.tokens) && row.tokens.toLocaleString('zh-CN')+' tokens', row.elo!=null && `Elo ${row.elo}`, row.overall!=null && `综合 ${row.overall}`,
    row.score!=null && `${key==='landscape'?'AI 评分':'评分'} ${row.score}${['terminalBench','mathArena','arcPrize','simpleBench','valsIndex'].includes(key)?'%':''}`, row.eci!=null && `ECI ${row.eci}`,
    row.intelligence!=null && `指数 ${row.intelligence}`, row.winRate!=null && `胜率 ${row.winRate}%`].filter(Boolean);
  const company = row.company || row.vendor;
  const info = [company && name!==company && !name.startsWith(company+':') && company,
    row.country && row.country!=='未知' && [row.flag,row.country].filter(Boolean).join(' '), row.purpose, architecture(row,key), ...metrics.slice(1)].filter(Boolean);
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

function rankBoard({key,label,name,tier,rows,source,date,overview,url,description,stale},query) {
  const hasPrice = rows.some(row=>row.priceIn!=null || row.priceOut!=null);
  const meta = [source,date,stale&&'沿用旧版',hasPrice && '输入 / 输出价格（美元／百万 token）'].filter(Boolean).join(' · ');
  const context = [label,name,tier,source,date];
  const body = rows.length ? rows.map(row=>modelRow(row,query,context,key)).join('')
    : matches(query,context,overview) ? `<p>${esc(overview)}</p>` : '';
  if (!body) return '';
  return `<section class="panel block rank-board">
    <h2>${tier?`<span class="rank-tier">${esc(tier)}</span> `:''}${esc(name)}</h2>
    ${meta?`<small>${esc(meta)}</small>`:''} ${key==='benchGecko'?external('https://benchgecko.ai/','Source: BenchGecko','more'):url?external(url,'原榜 ↗','more'):''}
    ${description?`<p class="note">${esc(description)}</p>`:''}${body}</section>`;
}

const validRows = items => Array.isArray(items) ? items.filter(row=>typeof (row?.name || row?.model)==='string' && (row.name||row.model).trim()) : [];
function landscapeTiers(data) {
  const tiers=Array.isArray(data.landscape?.tiers)?data.landscape.tiers:[];
  // 仅在同名记录唯一时附上原始数值，杜绝用相似名称拼接不同版本。
  const raw=[data.text,data.intelligence].map(b=>validRows(b?.items));
  const exact=(rows,name)=>{
    if (!name) return null;
    const found=rows.filter(x=>x.name===name);
    return found.length===1?found[0]:null;
  };
  return tiers.flatMap(t=>{
    const rows=validRows(t?.models).map(({name,model,company,country,flag,open,score,note})=>{
      const web=exact(raw[0],name)?.elo, aa=exact(raw[1],name)?.intelligence;
      const purpose=data.schemaVersion>=6?[Number.isFinite(web)&&'网页 Elo '+web,Number.isFinite(aa)&&'智能指数 '+aa].filter(Boolean).join(' · '):'';
      return {name,model,company,country,flag,open,purpose,note,score:Number.isFinite(score)&&score>=0&&score<=100?score:null};
    });
    return rows.length?[{key:'landscape',label:'全球格局',name:t.name||'全球格局',tier:t.tier,rows,source:'AI 综合评估'}]:[];
  });
}

// 两版共用解读内容。AI 评分不加入原榜记录、筛选、名次或对比计算。
function renderLandscape(data,query,selected=false,tiers=landscapeTiers(data)) {
  const cards=tiers.map(t=>rankBoard(t,query)).join('');
  const summary=selected?data.landscape?.summary||data.summary:data.summary||data.landscape?.summary;
  if (!cards && (!summary||query)) return '';
  const sources=data.schemaVersion>=6 && cards?
    `<p class="note">AI 参考 ${external(data.text?.url,'网页生成偏好 ↗')}（最多 30 条）与 ${external(data.intelligence?.url,'智能指数 ↗')}（最多 20 条）。网页 Elo 无法衡量通用文本能力。AI 分组与评分有主观性，样本和提示词可能随版本变化。各分榜的梯队另按原榜名次划分。</p>`:'';
  const label=cards?'全球格局':'榜单速览';
  const count=tiers.reduce((sum,t)=>sum+t.rows.length,0);
  const hint=query?' · 搜索结果':count?' · '+count+' 项':'';
  return `<details class="rank-summary panel"${selected||query?' open':''}><summary>${icon('sparkle',17)}${label} <small>AI 解读${hint}</small>${icon('down',16)}</summary>${sources}${!query&&summary?`<p>${esc(summary)}</p>`:''}${cards}</details>`;
}

function rankings(data,{group,query},empty) {
  const tiers=landscapeTiers(data);
  const boards=[...tiers];
  for (const [key,[label,name]] of Object.entries(domains)) {
    const board = data[key];
    const rows = validRows(board?.items);
    const heading=board?.title||(key==='text' && data.schemaVersion>=6?'网页生成':'');
    if (rows.length) boards.push({key,label:heading||label,name:heading||name,rows,source:board.source,date:board.date,url:board.url,description:board.description,stale:board.stale});
    else if (data.domains?.[key]) boards.push({key,label,name:name+' · 领域概览',rows,
      overview:data.domains[key],source:'AI 整理，仅供参考'});
  }
  const mainCount=boards.length;
  for (const [key,board] of Object.entries(data.boards||{})) {
    const rows=validRows(board?.items);
    if (rows.length) boards.push({key,label:board.title,name:board.title,rows,source:board.source,date:board.date,url:board.url,description:board.description,stale:board.stale});
  }
  if (!boards.length) return empty('暂无模型榜单，请稍后再试。');
  const extra=mainCount?boards.slice(mainCount):[];
  const primary=mainCount?boards.slice(0,mainCount):boards;
  const groups = new Map([['all',extra.length?'主要榜单':'全部'],...primary.map(b=>[b.key,b.label])]);
  const current = boards.some(b=>b.key===group) ? group : 'all';
  const filters = Array.from(groups,([key,label])=>chip('group',key,label,key===current)).join('');
  const landscape = current==='all'||current==='landscape' ? renderLandscape(data,query,current==='landscape',tiers) : '';
  const visible=current==='all'?(query?boards:primary):boards.filter(b=>b.key===current);
  const cards=visible.filter(b=>b.key!=='landscape').map(b=>rankBoard(b,query)).join('');
  const more=extra.length?`<select data-extra-board aria-label="更多分榜" style="max-width:100%"><option value="all">更多分榜（${extra.length}）</option>${extra.map(b=>`<option value="${esc(b.key)}"${b.key===current?' selected':''}>${esc(b.label)}</option>`).join('')}</select>`:'';
  return `<button class="more" data-switch-edition>选择外观与新版模型榜</button><div class="chips rank-filters" role="group" aria-label="选择模型榜单">${filters}</div>${more}
    ${landscape+cards||empty()}`;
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

export { renderDiscover, renderLandscape, architecture };
