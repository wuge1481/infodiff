import {esc, icon, external, prefs} from './ui.js?v=53';
import {
  valid, buildLab, dimensions, media, tracks, presets, readSettings, suggest,
  selectedRows, profileCost, estimate, trackSources
} from './model-metrics.js?v=53';

const storage='model-lab-v1';
const number=(n,decimals=2)=>valid(n)?n.toLocaleString('zh-CN',{maximumFractionDigits:decimals}):'—';
const money=n=>valid(n)?'$'+number(n,n>0&&n<0.01?7:4):'—';
const plus=n=>valid(n)&&n>0?'+'+number(n):number(n);
const clean=(...v)=>v.filter(a=>a!==undefined&&a!==null&&a!=='').map(esc).join(' · ');
const link=(url,label)=>url?external(url,esc(label)+' ↗','ml-link'):'';
const openName=r=>r.open===true?'开放权重':r.open===false?'闭源':'开放性未核实';
const metricLabels={mix:'加权分',value:'分 / 美元',free:'上下文',local:'参数规模',zh:'Arena 分',code:'编程分',agent:'智能体分',growth:'ECI / 30 天',trust:'一致率',media:'原始分',all:'收录项目'};
const methods={
  mix:'每项在本站收录的同榜样本内按名次换算。第一名 100 分，末位 0 分，并列取名次中点。限所有启用项都有成绩的同一型号，按权重加权平均。各榜可能采用相同试题，分数会随样本变化。',
  value:'加权分除以这批 token 的估计美元费用。仅列出有完整能力数据与非零双向总报价的路由。估算未计阶梯价、缓存、工具或额外模态收费。修改用量可试算自己的场景。',
  free:'只纳入文本输入与输出报价均为零的路由，按上下文长度排序。免费版限额和服务状态随时可能变化。没有独立路由表时仅展示已知免费链接，不沿用付费渠道的限制。',
  local:'使用官方 GGUF 文件字节数，加上单并发 FP16 KV 缓存及预留的 1.5 GiB 运行空间。按可装入的参数规模降序，自动量化优先 Q8_0。用于单卡初筛，实际速度、峰值占用和回答质量需实测。',
  zh:'LMArena 中文对话风格校正榜。分数衡量用户在匿名对比中的偏好，受样本与测试配置影响。请结合票数和区间解读，不能换算成中文知识题正确率。',
  code:'BenchLM 编程分榜，使用独立分类分。对真实代码仓库的修复能力还会受到代理、工具与测试环境的影响。可前往原始榜查看 SWE-bench 系统结果。',
  agent:'BenchLM 智能体分榜。考察工具调用与连续任务表现，使用原始类别分。真实任务也受权限和运行环境影响。',
  growth:'只比较同一份 Epoch ECI 中、同厂商同系列有明确日期的相邻收录版本。两版本 ECI 差值乘 30 再除以间隔天数。短期变化可能被放大，版本有缺口，负值表示该次分数下降。',
  trust:'Vectara HHEM 对摘要与原文的事实一致性评估。分数为 100% 减去幻觉率。请结合回答率和平均摘要长度判断，不能外推到自由问答或模型其他配置。',
  media:'每次只排一项任务，展示该评测的原始分数。不同数据集、任务和生成次数不可直接比较。',
  all:'按名称排列。仅在明确的模型标识、同一来源及配置可核对时合并记录。不同路由、推理配置和工具系统可能各有独立档案。资料缺失时保留空项。',
};
const explain={mix:'把不同量表换算成同榜相对位置，组合你在意的能力。',value:'按你的输入与输出用量比较成本，零报价另见免费榜。',
  free:'零文本报价路由按上下文排列，具体额度以服务商为准。',local:'按显存预算筛选官方量化文件，优先显示较大参数规模。',
  zh:'中文对话盲评偏好，保留各模型的推理设置和投票数。',code:'BenchLM 编程专项表现，保留原始类别分。',agent:'BenchLM 智能体专项表现，保留原始类别分。',
  growth:'比较同系列相邻收录版本，折算每 30 天的 ECI 变化。',trust:'摘要与原文的事实一致率，搭配回答率一起看。',
  media:'按生成任务独立排名，分数只在当前赛道内有可比性。',all:'按名称排序，展开任意一行查看价格、版本和来源。'};
const button=(action,value,label,active,cls='')=>`<button type="button" class="ml-btn ${cls}" data-lab="${action}" data-lab-value="${esc(value)}"${active==null?'':' aria-pressed="'+active+'"'}>${label}</button>`;
const select=(label,key,value,list)=>`<label class="ml-field">${label}<select data-lab-field="${key}">${Object.entries(list).map(([k,v])=>`<option value="${esc(k)}"${k===String(value)?' selected':''}>${esc(v)}</option>`).join('')}</select></label>`;
const numeric=(label,key,value,min,max)=>`<label class="ml-field">${label}<input type="number" inputmode="numeric" data-lab-field="${key}" value="${value}" min="${min}" max="${max}" step="1" required></label>`;

function ensureState(state) {
  if (!state.modelLab) {
    let saved;
    try {saved=JSON.parse(prefs.get(storage));} catch { /* 旧格式或未保存 */ }
    state.modelLab={s:readSettings(saved),limit:18,compare:[],opened:new Set(),hint:'',question:'',expanded:false};
  }
  return state.modelLab;
}

// 封面中的曲线仅作装饰，实测数据在列表中单独标注。
function orbit() {
  const rings=Array.from({length:23},(_,i)=>`<ellipse cx="174" cy="124" rx="148" ry="${16+i*2}" transform="rotate(${i*6-58} 174 124)" stroke-opacity="${(0.22+i*0.022).toFixed(2)}"/>`).join('');
  return `<svg viewBox="0 0 360 240" aria-hidden="true" class="ml-orbit" fill="none">
    <g stroke="currentColor">${rings}</g><circle cx="174" cy="124" r="11" fill="currentColor"/>
    <path d="M174 3v18m-9-9h18m115 114v24m-12-12h24" stroke="currentColor" stroke-width="2"/>
    <circle cx="82" cy="62" r="4" fill="white"/><circle cx="276" cy="49" r="4" fill="white"/>
  </svg>`;
}
function hero(db,lab,data) {
  return `<header class="ml-hero">
    ${orbit()}
    <div class="ml-head"><div class="ml-kicker"><span>MODEL LAB</span><b>·</b>${esc(data.date||'站点快照')}${data.stale?' · 沿用':''}</div>
    <h1>AI 模型实验室</h1><p>${number(db.profiles.size)} 份档案 · ${number(db.count)} 条评分与资料</p></div>
    <form class="ml-prompt" data-lab-prompt>
      <input name="intent" aria-label="描述选型需求" value="${esc(lab.question)}" placeholder="例如 16GB 显卡写中文" maxlength="140" autocomplete="off">
      <button type="submit">帮我选 ${icon('right',15)}</button>
    </form>
    <div class="ml-examples"><span>本机匹配</span>
      ${['16GB 中文写作','编程性价比','低幻觉摘要','文生视频'].map(q=>button('prompt',q,q)).join('')}
      <a href="#benchmarks">原始榜单 ↗</a></div>
    ${lab.hint?`<p class="ml-hint" role="status">${esc(lab.hint)}</p>`:''}
  </header>`;
}
function controls(lab,s) {
  let inner='';
  if (s.track==='mix'||s.track==='value') {
    inner=`<div class="ml-chips">${Object.entries(presets).filter(([k])=>k!=='current'||lab.db.boards.has('benchGecko')&&!lab.db.boards.get('benchGecko').stale).map(([k,p])=>button('preset',k,p.name,Object.keys(dimensions).every(d=>(p.weights[d]||0)===(s.weights[d]||0)))).join('')}</div>
    <details class="ml-weights" ${lab.expanded?'open':''}><summary>调整各项权重 <span>自动归一化 ${icon('down',14)}</span></summary>
    ${Object.entries(dimensions).map(([k,title])=>`<label><span>${title}</span><input type="range" min="0" max="100" step="1" aria-label="${title}权重" data-lab-weight="${k}" value="${s.weights[k]||0}"><output>${s.weights[k]||0}</output></label>`).join('')}</details>
    <div class="ml-pair">${numeric('输入 token','input',s.input,0,1e9)}${numeric('输出 token','output',s.output,0,1e9)}</div>`;
  } else if (s.track==='local') {
    inner=`<div class="ml-pair">${numeric('可用显存 GiB','vram',s.vram,1,512)}
      ${select('上下文','context',s.context,{2048:'2K',4096:'4K',8192:'8K',16384:'16K',32768:'32K'})}</div>
      ${select('量化格式','variant',s.variant,{auto:'自动 · 优先 Q8',Q4_K_M:'Q4_K_M',Q8_0:'Q8_0'})}
      <small>仅列有文件大小和架构资料的文本模型。图像、音乐模型见全部档案。</small>`;
  } else if (s.track==='media') inner=select('生成任务','media',s.media,media);
  else if (s.track==='trust') inner=select('回答率下限','minAnswer',s.minAnswer,{0:'不限',90:'90%',95:'95%',99:'99%'});
  else if (s.track==='free') inner=`<small>OpenRouter 的 :free 路由一般限每分钟 20 次。账户每日上限通常为 50 或 1,000 次，以实际账户档位为准。未调用模型测试余额或连通性。</small>
    ${link('https://openrouter.ai/docs/api-reference/limits','查看限额 · 2026-12-21 核对')}`;
  const general=`${['free','local'].includes(s.track)?'':select('开放与费用','access',s.access,{any:'全部方式',open:'开放权重',free:'有免费 API'})}
    ${s.track==='local'?'':select('最低上下文','minContext',s.minContext,{0:'不限',8192:'8,192',32768:'32,768',128000:'128,000',512000:'512,000',1000000:'1,000,000'})}
    ${select('机构地区','region',s.region,{any:'所有地区',中国:'中国',美国:'美国',other:'其他已知地区'})}`;
  const expanded=lab.filtersOpen ?? ['local','value','media'].includes(s.track);
  return `<aside class="ml-controls${expanded?'':' ml-folded'}"><div class="ml-control-title"><h2>选型条件</h2>
    <button class="ml-toggle" data-lab="toggle" aria-expanded="${expanded}">${expanded?'收起':'展开设置'} ${icon('down',14)}</button>
    ${button('reset','','重置')}</div>
    ${inner}<div class="ml-filter">${general}</div>
    <label class="ml-fresh"><input type="checkbox" data-lab-field="freshOnly" ${s.freshOnly?'checked':''}>隐藏沿用数据与备选样本</label>
    <div class="ml-save">${button('save','',icon('bookmark',15)+' 保存为默认',null,'ml-primary')}${button('forget','','清除默认')}</div>
    <small>保存在此浏览器中。不会保存需求文字。</small></aside>`;
}
const scoreText=(item,s)=>{
  const {score,profile}=item;
  if (s.track==='all') return profile.records.size+' 项';
  if (!valid(score)) return '未公布';
  if (s.track==='local') return number(score)+'B';
  if (s.track==='growth') return plus(score);
  if (s.track==='trust') return number(score)+'%';
  return number(score);
};
function summary(item,s) {
  const r=item.profile.info, row=item.record?.row;
  switch(s.track) {
    case 'growth':return clean(item.change.days+' 天',plus(item.change.delta)+' ECI',item.change.versions.length+' 个版本');
    case 'local':return clean(item.memory.format,number(item.memory.total)+' GiB','预留后余 '+number(item.memory.available)+' GiB');
    case 'free':return clean(r.free?'文本免费':'有免费路由',r.free&&r.maxOutputTokens?'输出上限 '+number(r.maxOutputTokens):'额度见原站');
    case 'zh':return clean(valid(row?.votes)?number(row.votes)+' 票':'票数缺失',
      valid(row?.lower)&&valid(row?.upper)?number(row.lower)+'–'+number(row.upper):'');
    case 'trust':return clean('幻觉率 '+number(row?.hallucination)+'%','回答率 '+number(row?.answerRate)+'%');
    case 'media':return clean(row?.purpose,valid(row?.votes)?number(row.votes)+' 票':'',
      valid(row?.samples)?number(row.samples)+' 样本':'');
    case 'value':return clean('加权 '+number(item.composite),'约 '+money(item.cost));
    case 'mix':return clean('覆盖 '+Object.values(s.weights).filter(x=>x>0).length+' 项',valid(item.cost)?'约 '+money(item.cost):'缺少报价');
    default:return clean(r.purpose,valid(r.contextLength)?number(r.contextLength)+' tokens':'');
  }
}
function detailFields(p,s) {
  const r=p.info, cost=profileCost(r,s);
  return [
    ['机构与地区',clean(r.company,r.country)],['开放性',esc(openName(r))],
    ['发布日期',esc(r.releaseDate)],['模型许可',esc(r.license)],
    ['参数与架构',clean(r.params,r.arch,r.reasoningType)],['支持形式',clean(r.purpose)],
    ['上下文上限',valid(r.contextLength)?number(r.contextLength)+' tokens':''],
    ['输出上限',valid(r.maxOutputTokens)?number(r.maxOutputTokens)+' tokens':''],
    ['输入 / 输出 · 每百万 token',valid(r.priceIn)||valid(r.priceOut)?money(r.priceIn)+' / '+money(r.priceOut)+(r.freeUrl&&!r.free?' · 主路由':''):''],
    ['按当前用量估算',valid(cost)?money(cost)+(r.tieredPrice?' · 阶梯价待核实':''):''],
  ];
}
function sourceLinks(b) {
  return [link(b.url,b.source),link(b.methodUrl,'方法'),b.license?(b.licenseUrl?link(b.licenseUrl,b.license):esc(b.license)):''].filter(Boolean).join(' · ');
}
function archive(p,db,s) {
  const r=p.info, change=db.changes.get(p.id);
  const specs=detailFields(p,s).map(([title,value])=>`<div><dt>${title}</dt><dd>${value||'未收录'}</dd></div>`).join('');
  const links=[link(r.priceUrl,'路由报价'),link(r.freeUrl,'免费路由'),link(r.weightsUrl,'量化文件'),
    link(r.hfId?'https://huggingface.co/'+r.hfId:r.url,'模型资料')].filter(Boolean);
  const history=change?`<h4>${esc(change.family)} · ${change.versions.length} 个收录版本</h4>
    <ol class="ml-history">${change.versions.map(v=>`<li ${p.id===v.id?'aria-current="true"':''}><time>${esc(v.date)}</time> <span>${esc(v.name)}</span><strong>${number(v.eci)} ECI</strong></li>`).join('')}</ol>`:'';
  const sizes=r.variants?Object.entries(r.variants).filter(([,n])=>valid(n)).map(([format,bytes])=>{
    const fit=estimate(r,{...s,variant:format,vram:512});
    return `<li>${esc(format)} · 文件 ${number(bytes/2**30)} GiB · 预计占用 ${fit?number(fit.total)+' GiB':'待测'}</li>`;
  }).join(''):'';
  const rows=[...p.records.values()].map(({row,value,board,percentile})=>{
    const range=valid(row.eciLow)&&valid(row.eciHigh)?[row.eciLow,row.eciHigh]:
      valid(row.lower)&&valid(row.upper)?[row.lower,row.upper]:
      valid(row.scoreInterval90?.lower)&&valid(row.scoreInterval90?.upper)?[row.scoreInterval90.lower,row.scoreInterval90.upper]:null;
    const notes=clean(valid(percentile)?'相对 '+number(percentile):'',range?'区间 '+number(range[0])+'–'+number(range[1]):'',
      valid(row.votes)?number(row.votes)+' 票':'',valid(row.hallucination)?'幻觉率 '+number(row.hallucination)+'%':'',
      valid(row.answerRate)?'回答率 '+number(row.answerRate)+'%':'',valid(row.avgWords)?'平均 '+number(row.avgWords)+' 词':'',
      valid(row.trustedBenchmarkCount)?row.trustedBenchmarkCount+' 项基准':'',row.agent);
    return `<div class="ml-record"><span>${esc(board.title)} ${valid(row.rank)?'#'+number(row.rank):''}</span>
      <b>${valid(value)?number(value,4)+esc(board.unit):'资料'}</b>
      <small>${notes}${notes?'<br>':''}${clean(board.date||'日期未核实',board.sample?'备选样本':board.stale?'沿用':'')} · ${sourceLinks(board)}</small></div>`;
  }).join('');
  return `<div class="ml-detail"><dl>${specs}</dl>
    ${links.length?`<p>${links.join('　')}</p>`:''}
    ${valid(profileCost(r,s))?`<small>按输入 ${number(s.input)}、输出 ${number(s.output)} token 估算。可在性价比榜调整用量。</small>`:''}
    ${sizes?`<h4>量化与显存 · ${number(s.context)} token</h4><ul>${sizes}</ul>`:''}
    ${history}<h4>评分与资料来源</h4>${rows}</div>`;
}
function comparison(db,lab,s) {
  const picked=lab.compare.map(id=>db.profiles.get(id)).filter(Boolean);
  if (!picked.length) return '';
  const table=detailFields(picked[0],s).map(([name],i)=>[name,p=>detailFields(p,s)[i][1]]);
  for (const [key,label] of Object.entries(dimensions)) {
    if (picked.some(p=>p.records.has(key))) table.push([label,p=>number(p.records.get(key)?.value)]);
  }
  return `<div class="ml-compare"><div class="ml-flex"><strong>并排对比 ${picked.length} / 3</strong>${button('clearCompare','','清空')}</div>
    <div class="ml-chips">${picked.map(p=>button('compare',p.id,esc(p.name)+' ×',true)).join('')}</div>
    ${picked.length<2?'<small>再选一个型号，对照报价、上下文和原始成绩。</small>':`
    <div class="ml-overflow" role="region" aria-label="已选模型对比" tabindex="0">
    <table><thead><tr><th>项目</th>${picked.map(p=>'<th>'+esc(p.name)+'</th>').join('')}</tr></thead>
    <tbody>${table.map(([name,value])=>'<tr><th>'+name+'</th>'+picked.map(p=>'<td>'+(value(p)||'—')+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`}
    </div>`;
}
function renderRow(item,s,lab,db) {
  const {profile:p,rank,score}=item,r=p.info, isOpen=lab.opened.has(p.id);
  const text=scoreText(item,s), picked=lab.compare.includes(p.id);
  const meter=s.track==='mix' || s.track==='trust'? `<meter aria-label="${esc(metricLabels[s.track])}" min="0" max="100" value="${score}"></meter>`:'';
  return `<article class="ml-item" ${isOpen?'data-lab-open':''}>
    <div class="ml-compact"><button type="button" class="ml-expand" data-lab="detail" data-lab-value="${esc(p.id)}" aria-expanded="${isOpen}">
      <span class="ml-index">${rank?String(rank).padStart(2,'0'):'·'}</span>
      <span class="ml-id"><strong>${esc(p.name)}</strong><small>${clean(r.company,r.country,item.legacy?'历史资料':'')}</small></span>
      <span class="ml-meta">${summary(item,s)}</span>
      <span class="ml-value"><b>${text}</b>${meter}</span>${icon('down',15)}
    </button>${button('compare',p.id,picked?'已选':'对比',picked,'ml-pick')}</div>
    ${isOpen?archive(p,db,s):''}</article>`;
}
function sourceNote(s,db,keys) {
  const sources=keys.map(k=>db.boards.get(k));
  const lines=sources.map((b,i)=>{
    const key=keys[i],weight=s.weights[key];
    const ratio=weight&&['mix','value'].includes(s.track)?' · 权重 '+number(100*weight/Object.values(s.weights).reduce((a,c)=>a+c,0),1)+'%':'';
    if (!b) return `<li>${esc(dimensions[key]||tracks[s.track])} · 本轮没有独立数据${ratio}</li>`;
    return `<li>${esc(b.title)}${ratio} · ${clean(b.records.length+' 条',b.date||'日期未核实',b.stale?'沿用':'',b.sample?'备选样本':'')} · ${sourceLinks(b)}</li>`;
  }).join('');
  const missing=sources.some(b=>b?.sample||b?.stale)||s.track==='free'&&!db.boards.has('freeApi');
  const date=sources.length===1?sources[0]?.date:'';
  return `<p class="ml-desc">${explain[s.track]}${date?' · '+esc(date):''}</p>
    ${missing?'<p class="ml-alert">含旧数据或限量参考样本，请核对下方来源日期。</p>':''}
    <details class="ml-method"><summary>算法、数据与限制 ${icon('down',14)}</summary><p>${methods[s.track]}</p>
    ${s.track==='local'?'<p>KV 缓存字节 = 2 × 2 × 上下文 × 层数 × KV 头数 × 头维度。1 GiB = 2³⁰ 字节。</p>':''}
    ${s.track==='value'?'<p>'+methods.mix+'</p>':''}${lines?'<ul>'+lines+'</ul>':''}</details>`;
}
function results(db,lab,query) {
  const s=lab.s;
  const {results:items,total,keys}=selectedRows(db,s,query);
  const zero=['mix','value'].includes(s.track)&&!keys.length;
  return `<div class="ml-line"><h2>${s.track==='media'?media[s.media]:tracks[s.track]}</h2>
    <span aria-live="polite">${items.length} / ${total} 项</span></div>
    ${sourceNote(s,db,keys)}
    ${comparison(db,lab,s)}
    ${items.length?`<div class="ml-columns"><span>名次</span><span>模型与配置</span><span>选型参考</span><span>${metricLabels[s.track]}</span></div>
      ${items.slice(0,lab.limit).map(item=>renderRow(item,s,lab,db)).join('')}
      ${items.length>lab.limit?button('more','','展开更多 · 还有 '+(items.length-lab.limit)+' 项',null,'ml-more'):''}`:`
      <div class="ml-empty"><strong>${zero?'至少要启用一个权重':s.track==='local'?'当前条件下没有合适的量化文件':'没有符合条件的记录'}</strong>
      <p>${!total&&['mix','value'].includes(s.track)?'可减少启用的维度，或核对用量。缺失的成绩不会被当成零分。':'可放宽筛选条件或查看全部档案。'}</p>
      ${button('reset','','恢复默认')}${button('track','all','全部档案')}</div>`}
    <small class="ml-caption">展开行可查来源。筛选保留原序，同分同名次。未公开的参数不会推测填入。</small>`;
}

export function renderModelLab(data,state) {
  const db=buildLab(data), lab=ensureState(state);
  lab.db=db;
  return `<section class="ml" aria-label="AI 模型选型">
    ${hero(db,lab,data)}
    ${db.boards.has('benchGecko')?`<p class="ml-caption">${external('https://benchgecko.ai/','Source: BenchGecko')} · ${db.boards.get('benchGecko').stale?'本期综合源暂不可用。':'可选「当期综合」使用 BenchGecko、Epoch 与 AA。'}BenchLM 各项保留历史成绩。<a href="./benchlm.html?v=53" target="_blank" rel="noopener noreferrer">实时原榜 ↗</a></p>`:''}
    <div class="ml-tabs" role="group" aria-label="选型方向">${Object.entries(tracks).map(([k,title])=>button('track',k,title,k===lab.s.track)).join('')}</div>
    <div class="ml-layout">${controls(lab,lab.s)}
      <section class="ml-results" aria-label="模型结果">${results(db,lab,state.query)}</section>
    </div>
  </section>`;
}
export function initModelLab({main,state,render,notify}) {
  const current=()=>main.querySelector('.ml')&&state.modelLab;
  const clearSearch=value=>{
    state.query=value;
    const input=document.getElementById('search');
    if (input) input.value=value;
  };
  function repaint(lab) {
    const target=main.querySelector('.ml-results');
    if (target) target.innerHTML=results(lab.db,lab,state.query);
  }
  function choose(lab,value) {
    lab.question=value.trim().slice(0,140);
    const pick=suggest(lab.question);
    if (pick) {
      lab.s=pick.settings;
      lab.filtersOpen=undefined;
      clearSearch(pick.search||'');
      lab.limit=18;
    }
    lab.hint=pick?.hint||'暂未识别需求。试试「16GB 本地中文写作」「低幻觉摘要」或下方的选型方向。';
    render();
  }
  main.addEventListener('submit',e=>{
    if (!e.target.matches('[data-lab-prompt]') || !current()) return;
    e.preventDefault();
    choose(current(),e.target.elements.intent.value);
  });
  main.addEventListener('toggle',e=>{
    if (current() && e.target.matches('.ml-weights')) current().expanded=e.target.open;
  },true);
  main.addEventListener('input',e=>{
    const lab=current(), el=e.target;
    if (!lab) return;
    if (el.matches('[name="intent"]')) {lab.question=el.value;return;}
    const key=el.dataset.labWeight;
    if (key && Object.hasOwn(dimensions,key)) {
      lab.s.weights={...lab.s.weights,[key]:el.valueAsNumber};
      el.nextElementSibling.textContent=el.value;
      for (const button of main.querySelectorAll('[data-lab=preset]')) button.setAttribute('aria-pressed','false');
      repaint(lab);
    } else if (el.type==='number' && el.dataset.labField) {
      if (!el.validity.valid) {
        main.querySelector('.ml-results').innerHTML='<div class="ml-empty">请输入范围内的整数。</div>';
        return;
      }
      lab.s[el.dataset.labField]=el.valueAsNumber;
      if (!main.querySelector('.ml-controls :invalid')) repaint(lab);
    }
  });
  main.addEventListener('change',e=>{
    const lab=current(), field=e.target.dataset.labField;
    if (!lab || !field || e.target.type==='number') return;
    const input=e.target, next=input.type==='checkbox'?input.checked:typeof lab.s[field]==='number'?Number(input.value):input.value;
    lab.s[field]=next;
    lab.limit=18;
    repaint(lab);
  });
  main.addEventListener('click',e=>{
    const lab=current(), b=e.target.closest('[data-lab]');
    if (!lab || !b) return;
    const {lab:action,labValue:value}=b.dataset;
    const top=b.getBoundingClientRect().top;
    if (action==='prompt') return choose(lab,value);
    if (action==='toggle') {
      lab.filtersOpen=b.getAttribute('aria-expanded')!=='true';
    } else if (action==='track') {
      if (lab.s.track!==value) {
        lab.s={...lab.s,track:value,region:'any',minContext:0,access:'any',freshOnly:false};
        lab.limit=18;
        lab.filtersOpen=undefined;
      }
      lab.hint='';
    } else if (action==='preset') {
      lab.s.weights={...presets[value].weights};
    } else if (action==='reset') {
      lab.s=readSettings();
      lab.limit=18;
      lab.hint=lab.question='';
      clearSearch('');
    } else if (action==='save') {
      const bad=main.querySelector('.ml-controls :invalid');
      if (bad) return bad.reportValidity();
      if (!Object.values(lab.s.weights).some(Boolean)) return notify('至少启用一个权重再保存');
      return notify(prefs.set(storage,JSON.stringify(readSettings(lab.s)))?'已保存选型条件，下次打开将自动应用':'浏览器未能持久保存');
    } else if (action==='forget') {
      return notify(prefs.set(storage,'')?'已清除保存的条件，当前选择仍有效':'未能清除本机记录');
    } else if (action==='compare') {
      if (lab.compare.includes(value)) lab.compare=lab.compare.filter(id=>id!==value);
      else {
        if (lab.compare.length>=3) return notify('最多同时对比 3 个模型');
        lab.compare.push(value);
      }
    } else if (action==='clearCompare') lab.compare=[];
    else if (action==='more') lab.limit+=24;
    else if (action==='detail') {
      if (lab.opened.has(value)) lab.opened.delete(value);
      else lab.opened.add(value);
    } else return;
    if (['detail','compare','clearCompare','more'].includes(action)) repaint(lab);
    else render();
    const same=Array.from(main.querySelectorAll('[data-lab]')).find(x=>
      x.dataset.lab===action && x.dataset.labValue===value && x.className===b.className);
    if (same) {
      same.focus({preventScroll:true});
      if (action==='compare'||action==='detail') window.scrollBy(0,same.getBoundingClientRect().top-top);
    }
    if (action==='more') main.querySelectorAll('.ml-expand')[lab.limit-24]?.focus({preventScroll:true});
  });
}
