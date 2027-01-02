import {esc,external,icon,matches} from './ui.js?v=52';
import {saveFile} from './reader-store.js?v=52';
import {sourceDefinitions as ballots} from './consensus.js?v=52';
import {modes,periods,trendLink,buildTrend,format,variation,compareRows,changeEvents,trendCSV,labelTime,sourceURL} from './trend-data.js?v=52';
import {plot,cursor,pointTitle,xAt} from './trend-chart.js?v=52';

import {archiveLink,archiveCSV,periods as archivePeriods,buildArchive} from './history-archive.js?v=52';
import {historyTabs,archiveHead,yearMenu,chartCaption,archiveTip,archivePoint,archiveFacts,archiveTable,archiveNotes} from './history-panel.js?v=52';

const finite=Number.isFinite;
const short=d=>d.slice(5).replace('-','/');
const select=(field,label,options,value,cls='')=>`<select class="${cls}" aria-label="${esc(label)}" data-tr-field="${field}">${options.map(([k,name])=>
  `<option value="${esc(k)}"${k===value?' selected':''}>${esc(name)}</option>`).join('')}</select>`;
const val=(view,v)=>format(view.cfg.mode,view.cfg.metric,v,view.choice?.unit);
const actions=(attr,options,current)=>`<div class="tr-${attr==='metric'?'mode':attr}">${Object.entries(options).map(([key,title])=>
  `<button type="button" data-tr-${attr}="${key}" aria-pressed="${key===current}">${esc(title)}</button>`).join('')}</div>`;
const signature=i=>`<span class="tr-token tr-${i}">${i?'B':'A'}</span>`;
function overview(v) {
  const {first,last}=v.window;
  const count=v.data.catalog.months.reduce((n,m)=>n+m.count,0);
  return `<header class="tr-header">
    <div><div class="tr-kicker"><svg viewBox="0 0 40 16" width="42" height="17" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="2" aria-hidden="true"><path d="M0 14L8 9L14 12L24 3L29 7L39 1"/></svg>MODEL HISTORY</div>
    <h1>模型历史走势</h1></div>
    <div class="tr-meta"><strong>${first} — ${last}</strong>已存 ${count} 份快照 · 北京时间</div>
    <div class="tr-actions"><button type="button" data-tr-action="csv">导出 CSV</button>
      <button type="button" data-tr-action="share">${icon('copy',15)} 分享此期</button>
      <button type="button" data-tr-action="follow" title="链接打开时显示最新一期">分享最新</button></div></header>`;
}
function dateRange(v) {
  if(v.cfg.range!=='custom')return '';
  const {first,last,start,end}=v.window;
  const input=(name,label,value)=>`<label>${label}<input required type="date" name="${name}" value="${value}" min="${first}" max="${last}"></label>`;
  return `<form class="tr-custom">${input('from','开始',start)}${input('to','结束',end)}<button type="submit">应用日期</button></form>`;
}
function selectModels(v,query) {
  const {models,lines,pairs,cfg}=v;
  const found=models.filter(m=>matches(query,m.name,m.company,m.id));
  const paired=pairs.findIndex(([,a,b])=>a===cfg.a&&b===cfg.b);
  const names=new Set(),repeat=new Set();
  for(const m of models) {
    if(names.has(m.name))repeat.add(m.name);
    names.add(m.name);
  }
  const label=m=>{
    return m.name+(repeat.has(m.name)?' · '+m.id:'');
  };
  const selectors=cfg.b==='solo'?[lines[0],{id:'solo',name:'只看模型 A'}]:lines;
  const menus=selectors.map((line,i)=>{
    const opts=models.filter(m=>m.id===line.id||found.includes(m)).map(m=>[m.id,label(m)]);
    if(i&&cfg.mode!=='compare')opts.unshift(['solo','只看模型 A']);
    return `<label class="tr-model tr-${i}">${signature(i)}<span class="tr-name" aria-hidden="true">${esc(line.name)}${icon('down',14)}</span>${select(i?'b':'a','模型 '+(i?'B':'A'),opts,line.id)}</label>`;
  });
  return `<div class="tr-models">${menus[0]}${menus[1]?`<button type="button" data-tr-action="swap" ${cfg.b==='solo'?'disabled':''} aria-label="交换模型" title="交换 A 和 B">
      <svg width="21" height="21" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8h18l-4-4M21 16H3l4 4"/></svg></button>${menus[1]}`:''}
    ${pairs.length?select('pair','新旧版本组合',[['','自选型号'],...pairs.map(([name],i)=>[String(i),v.periodic?name:'版本组合 · '+name])],paired<0?'':String(paired),'tr-pair'):''}
    </div>${query?`<div class="tr-notice">模型菜单已按「${esc(query)}」筛选，匹配 ${found.length} 个。保留已选型号。<button type="button" data-clear>清除筛选</button></div>`:''}`;
}
function summaries(v) {
  const {cfg,choice,lines}=v;
  return `<div class="tr-sums${lines.length===1?' tr-solo':''}">${lines.map(({i,name,hits,start,end})=>{
    const change=variation(cfg.mode,cfg.metric,start,end,choice.unit);
    const label=v.periodic?d=>d.slice(2).replaceAll('-','/'):short;
    return `<div class="tr-sum tr-${i}"><div>${signature(i)}<b>${esc(name)}</b></div>
      <div class="tr-change">${start?`<strong>${hits.length>1?`<small>${val(v,start.value)} → </small>`:''}${val(v,end.value)}</strong>`:''}
      <span ${change.good==null?'':`class="${change.good?'tr-better':'tr-worse'}"`}>${esc(v.periodic&&hits.length===1?'仅 1 期':change.text)}</span></div>
      <small>${start?(hits.length>1?`${label(start.date)} — ${label(end.date)} · `:label(start.date)+' · ')+hits.length+(v.periodic?' 期':' 天有记录'):'可换一个指标查看'}</small>
    </div>`;
  }).join('')}</div>`;
}
function metricNote(v) {
  const {cfg,cohort,choice,lines}=v;
  const tied=lines.length===2&&lines[0].hits.length&&lines[0].series.every((p,i)=>p.value===lines[1].series[i].value);
  const info=cfg.mode==='price'?(cfg.metric==='mix'?'按指定用量估算美元费用':'美元 / 百万 Token')+' · 阶梯按起价':
    cfg.metric==='fixed'?`${lines.length>1?'共同入榜':'上榜'} ${cohort.count} 天 · 固定 ${cohort.size} 个型号`:
    cfg.metric==='v2'?'按当时快照回算 v2 · 每期至少四项 · 参照样本随时间变化':
    cfg.metric==='index'?(cfg.mode==='rank'?'名次越靠上越好':'相对得分（0–100）')+' · 竖线标记参榜或来源变化':
    cfg.mode==='rank'?'原榜名次 · 越靠上越好':'原始成绩'+(choice.unit?' · '+choice.unit:'');
  return `<small>${info}${tied?' · 两线重合':''}</small>`;
}
function chart(v) {
  const {cfg,choice,choices}=v;
  const options=choices.map(m=>[m.key,m.name+(m.n===1&&v.lines.length===2?' · 单方':'')]);
  return `<section class="tr-plot"><div class="tr-measure">${select('metric','走势指标',options,choice.key)}${metricNote(v)}</div>
    ${summaries(v)}${plot(v)}
    <div class="tr-sub">${cfg.metric==='fixed'?'只计算所选型号共同上榜且有固定评测的日期。':'日终取最后一份有效快照，缺测处断线。'}按图选日期，也可用左右方向键。</div>
    ${cfg.metric==='index'&&v.days.some(s=>s.ranked.length&&s.backcast)?'<div class="tr-sub">总榜于 2026 年 12 月 26 日启用，此前的名次和本站得分均为历史回算。</div>':''}
    ${cfg.mode==='price'&&v.observations.some(s=>s.legacy&&s.prices.length)?'<div class="tr-sub">早期报价保留两位小数。细微差异可能来自舍入，价格变化按首尾有效报价计算。</div>':''}
    </section>`;
}
function proof(s) {
  return sourceURL(s)?external(sourceURL(s),'原始提交 '+s.sha.slice(0,7)+' ↗'):'本站快照 · 暂无固定提交号';
}
function displayBasis(s,cfg) {
  if(cfg.metric==='v2')return s.v2.size?'v2 回算':'v2 样本不足';
  return s.ranked.length?s.backcast?'历史回算':'总榜 v1':'仅原榜记录';
}
function pointControl(v) {
  const {focus:s,dates,point,groups,cfg}=v;
  const group=groups.get(s.date);
  return `<div class="tr-day">
    <button type="button" aria-label="前一天有记录的日期" data-tr-action="prev"${point?'':' disabled'}>‹</button>
    ${select('on','观察日期',[...dates].reverse().map(d=>[d,d]),s.date)}
    <button type="button" aria-label="后一天有记录的日期" data-tr-action="next"${point<dates.length-1?'':' disabled'}>›</button>
    </div><div class="tr-time">${group.length>1&&cfg.metric!=='fixed'?
      select('rev','当日快照',group.map((p,i)=>[String(i),labelTime(p.at)+(i===group.length-1?' · 日终':' · 第 '+(i+1)+' 次')]),String(group.indexOf(s))):
      `<span>${labelTime(s.at)} · 日终</span>`}<b>${displayBasis(s,cfg)}</b></div>`;
}
function detailRows(v) {
  const {cfg,choice,focus:s,lines,cohort}=v;
  const vals=v.values(s);
  return lines.map(({id,i,name})=>{
    const r=s.rows.get(id),fixed=cohort?.fixed.get(s)?.get(id),e=r?.values.get(cfg.metric);
    const z=cfg.metric==='v2'&&s.v2.byId.get(id);
    const fallback=r?'本期缺少这项记录':'这次快照未收录';
    const meta=!finite(vals[i])?fallback:
      cfg.mode==='price'?`输入 ${format('price','input',r.input)} · 输出 ${format('price','output',r.output)}`+
          (r.tier===1?' · 阶梯起价':r.tier===-1?' · 旧版精度':''):
      cfg.metric==='fixed'?`得分 ${fixed.score.toFixed(1)} · ${fixed.n} 个对手`:
      z?`标准分 ${format('score','v2',z.score)} · 第 ${z.tier} 档 · ${z.count} 项 · 名次范围 ${z.best}–${z.worst}`:
      cfg.metric==='index'?`得分 ${r.score.toFixed(1)} · ${r.n} 个对手 · 名次范围 ${r.best}–${r.worst}`:
      e?.extra?'附带的 AA 原分，未计入总榜':cfg.mode==='rank'?'原分 '+format('score',cfg.metric,e?.value,choice.unit):
        e?.rank?'原榜 #'+e.rank:'未提供原榜名次';
    return `<div class="tr-read tr-${i}"><div>${signature(i)}<strong>${esc(name)}</strong><b>${val(v,vals[i])}</b></div><small>${esc(meta)}</small></div>`;
  }).join('');
}
function datePanel(v) {
  const {cfg,focus:s,days,choice,cohort}=v;
  const second=cfg.metric==='v2';
  const core=second||cfg.metric==='index'||cfg.mode==='compare';
  const source=s.sources[cfg.metric];
  const voters=ballots.filter(b=>(second?s.v2.active:s.voters).includes(b.key)).map(b=>b.label);
  return `<div class="tr-snapshot">
    <div class="tr-spothead"><h2>当日快照</h2><small>北京时间</small></div>
    ${pointControl(v)}
    ${cfg.mode==='compare'?'':s!==days[v.point]?'<small>正在看日内记录，曲线仍按日终绘制。</small>':''}
    ${cfg.mode==='compare'?'':detailRows(v)}
    ${core?`<div class="tr-source"><strong>${cfg.mode==='compare'?`v2 ${s.v2.size} 个 · v1 `:''}${second?s.v2.size:s.ranked.length} 个入榜 · ${voters.length} 个计分来源</strong><small>${esc(voters.join('、'))}</small></div>`:
      cohort?`<div class="tr-source">固定参榜型号和各自的可比评测，使用相同的总榜规则重算。${cohort.size} 个型号符合门槛。</div>`:
      cfg.mode==='price'?'<div class="tr-source">OpenRouter 基础报价。缓存、阶梯、地区和供应商可能影响实际账单。</div>':
      `<div class="tr-source">${esc(choice.name)}${source?.[0]?'<br>原榜日期 '+esc(source[0]):''}${source?.[1]?'<br>采集 '+esc(new Date(Date.parse(source[1])+28800000).toISOString().slice(0,16).replace('T',' ')):''}</div>`}
    ${s.legacy?'<small>旧版快照 · 早期 ECI 保留一位小数</small>':''}
    <div class="tr-proof">${proof(s)}</div></div>`;
}

function gap(row) {
  const [a,b]=row.values;
  if(!finite(a)||!finite(b))return '—';
  const price=row.mode==='price',rank=row.mode==='rank';
  const diff=+(a-b).toFixed(row.key==='v2'?3:8);
  if(!diff)return '持平';
  const unit=rank?' 名':row.unit==='%'?' 个百分点':price?'':row.unit==='Elo'?' Elo':' 分';
  const good=price||rank?diff<0:diff>0;
  return `<b class="${good?'tr-better':'tr-worse'}">${rank?(good?'领先 ':'落后 '):(diff>0?'+':'−')}${price?'$':''}${Math.abs(diff)}${unit}</b>`;
}
function comparison(v) {
  const {lines,focus:s,selected}=v;
  const shared=v.days.filter(d=>selected.every(id=>d.rows.has(id)));
  const head=lines.map(({i,name,first,last,id})=>`<div class="tr-ver tr-${i}"><strong>${signature(i)} ${esc(name)}</strong><code>${esc(id)}</code>
    <small>已载入记录 ${short(first)} — ${short(last)}</small></div>`).join('');
  const rows=compareRows(v,s);
  const comparable=rows.filter(r=>r.values.length===2&&r.values.every(finite));
  return `<section class="tr-compare"><div class="tr-versions">${head}</div>
    <p class="tr-sub">${esc(s.date)} ${labelTime(s.at)} · ${comparable.length} 项可比 · ${shared.length} 天共同收录。差值按 A 相对 B 计算，选择指标可看曲线。</p>
    <table><thead><tr><th>指标</th>${lines.map(l=>`<th>${l.i?'B':'A'}</th>`).join('')}<th>A 相对 B</th></tr></thead>
      <tbody>${rows.map(row=>`<tr><th scope="row"><button type="button" data-tr-jump="${esc(row.mode+'/'+row.key)}">${esc(row.name)} ↗</button></th>
        ${row.values.map((value,i)=>`<td>${format(row.mode,row.key,value,row.unit)}${row.mode==='price'&&finite(value)&&s.rows.get(lines[i].id)?.tier===1?' 起':''}</td>`).join('')}
        <td>${gap(row)}</td></tr>`).join('')}</tbody></table>
    <p class="tr-sub">仅比较同一次快照，空白项不计算差值。报价单位为美元 / 百万 Token。已载入记录的起点可能晚于模型发布日。</p>
    </section>`;
}
function changes(v) {
  const events=changeEvents(v);
  if(!events.length)return '';
  return `<section class="tr-events"><h2>${v.cfg.mode==='compare'||['index','v2'].includes(v.cfg.metric)?'总榜口径变化':'最近变化'}</h2>${events.slice(0,5).map(m=>
    `<button type="button" data-tr-date="${m.date}"><b>${short(m.date)}</b><span>${esc(m.info)}</span>${icon('right',14)}</button>`).join('')}</section>`;
}
function records(v) {
  const {cfg,days,lines,observations,choice}=v;
  const list=cfg.metric==='fixed'?days:observations;
  return `<details class="tr-records panel"><summary>逐次记录与出处 <small>${list.length} 份 · ${esc(choice?.name||'总榜名次 v1')}</small></summary>
    <div class="tr-overflow"><table><thead><tr><th>日期 / 北京时间</th>${lines.map(l=>`<th>${esc(l.name)}</th>`).join('')}<th>总榜口径</th><th>原始快照</th></tr></thead>
    <tbody>${[...list].reverse().map(s=>{
      const values=cfg.mode==='compare'?lines.map(l=>format('rank','index',s.rows.get(l.id)?.rank)):v.values(s).map(n=>val(v,n));
      return `<tr><th scope="row"><button type="button" data-tr-date="${s.date}" data-tr-rev="${esc(s.sha||s.digest||'')}">${s.date} ${labelTime(s.at)}${v.groups.get(s.date).at(-1)===s?' · 日终':''}</button></th>
        ${values.map(n=>`<td>${n}</td>`).join('')}<td>${displayBasis(s,cfg)}</td><td>${proof(s)}</td></tr>`;
    }).join('')}</tbody></table></div></details>`;
}
function methodology() {
  return `<details class="tr-method panel"><summary>数据来源与计算方法</summary>
    <p>横轴为北京时间的快照日。每天最后一份有效记录用于画图。缺测、下榜和没有报价均留空，已有的零报价才显示 $0。同一天的多次更新可在当日快照中切换。</p>
    <p>2026 年 12 月 26 日总榜 v1 启用前的名次均为历史回算。按当时已有的分数和来源重算，旧版 BenchLM 仅按相同标识补足型号。评测样本或版本发生变化时，名次和分数可能随之波动。</p>
    <p><a href="#airank/v2/method">v2 标准分</a>以每次快照原有的 v1 入榜型号为参照，用当时的原始成绩重新计算。每期至少四项且包含两项综合来源。回算名次不表示当时已发布该榜。不同日期的零点会变化。</p>
    <p>固定对手模式只看所选型号均上榜的日终记录，至少两天。只纳入这些日子里一直上榜的型号，每个型号只保留自己一直有成绩的计分来源，重新执行<a href="#airank/method">总榜规则</a>。原榜各项按各自量纲展示，分数变化不能直接解释为模型本身的能力增减。</p>
    <p>只按完整路由或无歧义的厂商与完整名称识别。版本组合供快速选择，可更换任意两项，或在 B 菜单选择「只看模型 A」。报价来自 OpenRouter，旧版保留两位小数，缺失价格不估算。输入、输出分别按百万 Token 标价，组合用量估算不含缓存和阶梯加价。</p>
    <p>Data from BenchLM.ai · CC BY-NC 4.0　/　Vals AI · CC BY 4.0　${external('https://github.com/wuge1481/infodiff/blob/main/docs/MODELS.md','完整方法与限制 ↗')}</p></details>`;
}
const rendered=new WeakMap();
function renderYears(data,state) {
  const v=buildArchive(data,state.long);
  const cfg=v?.cfg||state.long;
  const head=`<div class="tr ha">${historyTabs(true)}${archiveHead(data,v&&!v.empty)}`;
  rendered.set(state,v||{cfg,periodic:true,empty:true});
  if(!v)return `${head}<div class="panel empty"><p>${esc(data.error)}</p>
    <button type="button" class="more" data-retry>重新加载</button>　<a href="#trends">查看本站快照</a></div></div>`;
  const tabs=`<div class="tr-tabs">${actions(cfg.mode==='price'?'metric':'mode',v.modes,cfg.mode==='price'?cfg.metric:cfg.mode)}
    <div class="ha-dates">${yearMenu(v)}${actions('range',archivePeriods,cfg.range)}</div></div>${dateRange(v)}`;
  if(v.empty)return `${head}${tabs}<div class="panel empty">这段时间没有发布记录。
    <button type="button" class="more" data-tr-range="all">查看全部年份</button></div></div>`;
  v.query=state.query;
  const notice=[data.requested!==v.meta.id?'指定分榜不存在，已打开文本原榜。':'',
    v.changed?'原选型号在此范围没有记录，已切换为下方所示组合。':'',
    cfg.on&&cfg.on!=='latest'&&!v.dates.includes(cfg.on)?'该日没有发布记录，已定位到有记录的日期。':'',
    v.window.end<v.window.last||cfg.on&&v.focus.date<v.window.last?'<button type="button" data-tr-action="latest">查看最新一期</button>':'',
    cfg.mode==='price'&&v.lines.some(l=>!l.hits.length&&v.events.has(l.id))?'有路由仅在变价表中出现，请展开下方调价记录。':''].filter(Boolean);
  return `${head}${tabs}${notice.length?`<div class="tr-notice" role="status">${notice.join(' ')}</div>`:''}
    <div class="tr-stage panel">${selectModels(v,state.query)}
    <div class="tr-body"><div class="tr-visual"><section class="tr-plot">
      ${chartCaption(v)}${summaries(v)}${plot(v)}${archiveTip(v)}
      </section></div><aside><div data-tr-daily>${archivePoint(v)}</div></aside></div>
    </div>${archiveNotes(v)}</div>`;
}

function renderTrends(data,state) {
  if(state.long)return renderYears(data,state);
  const v=buildTrend(data,state.trends);
  if(!v)return historyTabs()+'<div class="panel empty">这个时段暂无可用快照。<a href="#trends">查看近期</a>　<a href="#airank">返回总榜</a></div>';
  rendered.set(state,v);
  const {cfg,window}=v;
  const notice=[data.partial?'未读取到历史文件，仅展示当前一期。':data.missing.length?'部分月份未载入或尚未同步，当前结果不完整。':'',
    v.changed?'原选型号在该时段没有记录，已换为下方所示型号。':'',v.unavailable?'该指标在当前组合中不可用，已切换指标。':'',
    window.end<window.last||cfg.on&&v.focus.date<window.last?`所选日期 ${v.focus.date}，视图截至 ${window.end}。<button type="button" data-tr-action="latest">回到最新</button>`:''].filter(Boolean);
  return `<div class="tr tr-view-${cfg.mode}">${historyTabs(cfg.mode==='price'?archiveLink({track:'prices',a:cfg.a,b:cfg.b,metric:cfg.metric}):false)}${overview(v)}
    ${notice.length?`<div class="tr-notice" role="status">${notice.join(' ')}</div>`:''}
    <div class="tr-tabs">${actions('mode',modes,cfg.mode)}${actions('range',periods,cfg.range)}</div>
    ${dateRange(v)}<div class="tr-stage panel">
      ${selectModels(v,state.query)}
      <div class="tr-body"><div class="tr-visual">${cfg.mode==='compare'?comparison(v):chart(v)}</div>
        <aside><div data-tr-daily>${datePanel(v)}</div>${changes(v)}</aside></div>
    </div>
    ${records(v)}${methodology()}
    <div class="tr-end"><span>${v.metrics.has('benchGecko')?external('https://benchgecko.ai/','Source: BenchGecko')+'　/　':''}Data from BenchLM.ai · CC BY-NC 4.0　/　Vals AI · CC BY 4.0</span><a href="#airank">返回信息差总榜 ${icon('right',14)}</a></div>
  </div>`;
}

function initTrends({main,state,render,show,notify}) {
  const current=()=>state.view==='trends'&&main.querySelector('.tr')&&rendered.get(state);
  const focus=selector=>selector&&main.querySelector(selector)?.focus({preventScroll:true});
  const setURL=cfg=>history.replaceState(null,'',cfg.track?archiveLink(cfg):trendLink(cfg));
  async function set(patch,selector,reload=false) {
    const v=current();
    const cfg={...v.cfg,...patch};
    if(v.periodic)state.long=cfg;else state.trends=cfg;
    setURL(cfg);
    const needsData=v.periodic?patch.track&&patch.track!==v.cfg.track:reload;
    if(needsData)await show();else render();
    if(current())focus(selector);
  }
  function switchTrack(v,track) {
    if(v.cfg.track===track&&!v.empty)return;
    const range=['6m','1y','all'].includes(v.cfg.range)?v.cfg.range:'1y';
    const arena=v.meta?.source==='arena'&&v.data.catalog.tracks.find(m=>m.id===track)?.source==='arena';
    set({track,range,mode:arena?v.cfg.mode:'rank',metric:'input',a:arena?v.cfg.a:'',b:arena?v.cfg.b:'',on:'',to:'',from:''},'[data-tr-field="track"]');
  }
  function inspect(index,persist,rev='') {
    const v=current();
    if(!v||index<0||index>=v.days.length)return;
    const date=v.dates[index],s=v.periodic?v.days[index]:v.groups.get(date).find(x=>rev&&(x.sha===rev||x.digest===rev))||v.days[index];
    if(persist) {
      v.cfg.on=date;
      v.cfg.rev=rev;
      if(v.periodic)state.long={...v.cfg};else state.trends={...v.cfg};
      setURL(v.cfg);
    }
    if(s===v.focus)return;
    v.point=index;
    v.focus=s;
    const graph=main.querySelector('[data-tr-graph]');
    if(graph) {
      graph.querySelector('.tr-overlay').innerHTML=cursor(v,index);
      const x=xAt(v.dates,date);
      graph.querySelectorAll('.tr-date').forEach(el=>{
        const distance=Math.abs(parseFloat(el.style.left)/100-x);
        el.classList.toggle('tr-near',distance<.08);
        el.classList.toggle('tr-close',distance<.2);
      });
      graph.setAttribute('aria-valuenow',String(index+1));
      graph.setAttribute('aria-valuetext',pointTitle(v,index));
    }
    const panel=main.querySelector('[data-tr-daily]');
    if(!v.periodic)panel.innerHTML=datePanel(v);
    else {
      // 拖动曲线时复用日期与按钮，避免每次都重建数百个选项。
      panel.querySelector('[data-tr-field=on]').value=date;
      panel.querySelector('[data-tr-action=prev]').disabled=index===0;
      panel.querySelector('[data-tr-action=next]').disabled=index===v.days.length-1;
      panel.querySelector('.ha-facts').innerHTML=archiveFacts(v);
      main.querySelector('[data-ha-table]').innerHTML=archiveTable(v,state.query);
      for(const el of main.querySelectorAll('[data-until]'))el.setAttribute('aria-current',String(el.dataset.trDate<=date&&date<=el.dataset.until));
    }
    if(v.cfg.mode==='compare')main.querySelector('.tr-visual').innerHTML=comparison(v);
  }
  let frame;
  function pointer(e,persist) {
    if(frame)cancelAnimationFrame(frame);
    const graph=e.target.closest('[data-tr-graph]'),v=current();
    if(!graph||!v)return;
    const {left,width}=graph.querySelector('.tr-field').getBoundingClientRect();
    const x=(e.clientX-left)/width;
    let nearest=0,dist=Infinity;
    v.dates.forEach((day,i)=>{
      const delta=Math.abs(xAt(v.dates,day)-x);
      if(delta<dist) {dist=delta;nearest=i;}
    });
    if(!persist&&v.point===nearest)return;
    inspect(nearest,persist);
  }
  main.addEventListener('pointermove',e=>{
    if(e.pointerType!=='mouse'||!e.target.closest('[data-tr-graph]'))return;
    if(!state.long){pointer(e,false);return;}
    if(frame)cancelAnimationFrame(frame);
    frame=requestAnimationFrame(()=>{
      frame=null;
      if(main.contains(e.target))pointer(e,false);
    });
  });
  main.addEventListener('keydown',e=>{
    if(!e.target.matches('[data-tr-graph]'))return;
    if(frame)cancelAnimationFrame(frame);
    const {point,days}=current();
    const n={ArrowRight:point+1,ArrowUp:point+1,ArrowDown:point-1,ArrowLeft:point-1,Home:0,End:days.length-1}[e.key];
    if(Number.isInteger(n)) {e.preventDefault();inspect(n,true);}
  });
  main.addEventListener('submit',e=>{
    if(!e.target.matches('.tr-custom')||!current())return;
    e.preventDefault();
    const form=new FormData(e.target),from=form.get('from'),to=form.get('to');
    if(from>to) {notify('开始日期不能晚于结束日期');return;}
    set({range:'custom',from,to,on:'',rev:''},'.tr-custom button',true);
  });
  main.addEventListener('change',e=>{
    const key=e.target.dataset.trField;
    if(!key||!current())return;
    const v=current(),value=e.target.value,selector=`[data-tr-field="${key}"]`;
    if(v.periodic&&key==='track') {switchTrack(v,value);return;}
    if(v.periodic&&key==='year') {
      if(value)set({range:value,from:'',to:'',on:''},selector);
      else set({range:'1y',from:'',to:'',on:''},selector);
      return;
    }
    if(key==='on'||key==='rev') {
      if(key==='on')inspect(v.dates.indexOf(value),true);
      else {
        const s=v.groups.get(v.focus.date)[Number(value)];
        inspect(v.point,true,s.sha||s.digest);
      }
      focus(selector);
    } else if(key==='pair') {
      const pair=v.pairs[Number(value)];
      if(value!==''&&pair)set({a:pair[1],b:pair[2],on:'',rev:''},selector);
      else focus('[data-tr-field="a"]');
    } else if(key==='a'||key==='b') {
      const other=key==='a'?'b':'a';
      if(value===v.cfg[other]&&v.cfg[key]==='solo'){e.target.value='solo';notify('已经选为模型 A');return;}
      set({[key]:value,[other]:value===v.cfg[other]?v.cfg[key]:v.cfg[other]},selector);
    } else if(key==='metric')set({metric:value,rev:''},selector);
  });
  main.addEventListener('click',async e=>{
    if(!e.target.closest('.tr'))return;
    const v=current();
    if(!v)return;
    if(e.target.closest('[data-tr-graph]')) {pointer(e,true);return;}
    const el=e.target.closest('button');
    if(!el)return;
    const {trMode:mode,trRange:range,trAction:action,trDate:date,trRev:rev,trJump:jump}=el.dataset;
    if(v.periodic) {
      const {haTrack:track,haPick:pick,item,trMetric:metric}=el.dataset;
      if(track){switchTrack(v,track);return;}
      if(metric){set({metric},'[data-tr-metric="'+metric+'"]');return;}
      if(el.hasAttribute('data-ha-more')) {
        const expanded=el.getAttribute('aria-expanded')!=='true';
        main.querySelector('[data-ha-table]').innerHTML=archiveTable(v,state.query,expanded);
        if(!expanded)main.querySelector('[data-ha-table]').scrollIntoView({block:'start'});
        focus('[data-ha-more]');return;
      }
      if(pick) {
        const value=v.allModels[Number(item)].id,other=pick==='a'?'b':'a';
        if(value===v.cfg[other]&&v.cfg[pick]==='solo'){notify('已经选为模型 A');return;}
        set({[pick]:value,[other]:v.cfg[other]===value?v.cfg[pick]:v.cfg[other],on:v.focus.date},'[data-tr-field="'+pick+'"]');
        main.querySelector('.tr-stage').scrollIntoView({block:'start'});return;
      }
    }
    if(mode&&mode!==v.cfg.mode)set({mode,metric:['rank','score'].includes(mode)&&v.cfg.metric==='v2'?'v2':'',b:mode==='compare'&&v.cfg.b==='solo'?'':v.cfg.b},`[data-tr-mode="${mode}"]`);
    if(range&&range!==v.cfg.range) {
      if(range==='custom')set({range,from:v.window.start,to:v.window.end},'.tr-custom input');
      else set({range,from:'',to:'',on:'',rev:''},`[data-tr-range="${range}"]`,true);
    }
    if(date) {
      inspect(v.dates.indexOf(date),true,rev);
      if(el.closest('.tr-records,.ha-eras'))main.querySelector('.tr-body').scrollIntoView({block:'start'});
    }
    if(jump) {
      const [mode,metric]=jump.split('/');
      set({mode,metric},'[data-tr-field="metric"]');
      main.querySelector('.tr-visual').scrollIntoView({block:'start'});
    }
    if(action==='prev'||action==='next') {
      inspect(v.point+(action==='prev'?-1:1),true);
      const key=`[data-tr-action="${action}"]`;
      focus(main.querySelector(key).disabled?'[data-tr-field="on"]':key);
    }
    const rolling=()=>({...v.cfg,range:v.cfg.range==='custom'||/^20\d\d$/.test(v.cfg.range)?v.periodic?'1y':'30':v.cfg.range,from:'',to:'',on:'latest',rev:''});
    if(action==='latest')set(rolling(),null,true);
    if(action==='swap')set({a:v.cfg.b,b:v.cfg.a},'[data-tr-action="swap"]');
    if(action==='share'||action==='follow') {
      const hash=action==='follow'?(v.periodic?archiveLink:trendLink)(rolling()):v.periodic?archiveLink({...v.cfg,to:v.window.end,on:v.focus.date}):trendLink({...v.cfg,to:v.window.end,on:v.focus.date,rev:v.focus.sha||v.focus.digest||''});
      try {await navigator.clipboard.writeText(new URL(hash,new URL('./',location.href)).href);notify(action==='follow'?'已复制随更新显示最新一期的链接':'已复制模型、指标和日期链接');}
      catch {history.replaceState(null,'',hash);notify('已更新地址栏，可复制当前网址');}
    }
    if(action==='csv') {
      try {saveFile(`infodiff-${v.cfg.track||v.cfg.mode}-${v.window.end}.csv`,v.periodic?archiveCSV(v):trendCSV(v),'text/csv;charset=utf-8');}
      catch {notify('当前浏览器无法下载，请用系统浏览器打开');}
    }
  });
}

export {renderTrends,initTrends};
