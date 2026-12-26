import {esc,external,icon,matches} from './ui.js?v=34';
import {format} from './trend-data.js?v=34';
import {atName,credit,eventLedger,evidence,leadersOverTime,ranked,sources,standings} from './history-archive.js?v=34';

const money=n=>format('price','input',n);
const marker=i=>`<span class="tr-token tr-${i}">${i?'B':'A'}</span>`;
const option=(key,text,selected)=>`<option value="${esc(key)}"${selected?' selected':''}>${esc(text)}</option>`;
const dayBtn=(date,text)=>`<button type="button" data-tr-date="${date}">${text}</button>`;
const sample=m=>m.unit==='IPS'?'观察数':m.unit==='指数'?'会话数':'对战数';
const rating=(m,r)=>r?format('score','source',r[2],m.unit):'—';
const timeBasis=m=>m.source==='arena'?'原榜发布日期':m.source==='swe'?'提交日 · UTC':'按周抽样 · UTC';
const title=m=>`${m.group} · ${m.name}`;
function historyTabs(archive=false) {
  const toArchive=typeof archive==='boolean'?'#trends/archive':archive;
  return `<nav class="ha-scope" aria-label="历史数据范围">
    <a href="#trends" ${archive===true?'':'aria-current="page"'}>本站快照</a>
    <a href="${esc(toArchive)}" ${archive===true?'aria-current="page"':''}>历年原榜 <small>2023 起</small></a></nav>`;
}
const choices=[
  ['text','文本'],['text-chinese','中文'],['text-coding','编程'],['prices','价格'],['vision','视觉'],['agent','智能体'],
  ['swe-verified','SWE-bench'],['aa-intelligence','AA 指数'],['design-website','设计']
];
function syncLabel(data) {
  if(data.partial)return '<div class="tr-notice" role="status">周更分卷暂不可用，先显示初始档案。<button data-retry>重试</button></div>';
  const sources=data.updates?.sources;
  if(!sources)return '<div class="ha-sync">正在显示初始档案 · 周更状态暂不可用</div>';
  const key=data.meta.source;
  const selected=key==='router'?['router','ledger']:[key==='arena'||key==='swe'?key:'router'];
  const pending=selected.some(k=>sources[k].pending.length);
  const verified=selected.map(k=>sources[k].success||'').sort()[0];
  const checks={arena:'Arena 数据集',swe:'SWE-bench',router:'报价与附带评测',ledger:'调价表'};
  const rows=Object.entries(checks).map(([id,name])=>{
    const src=sources[id],n=src.pending.length;
    const info=n?'待重试'+(src.pending.includes('source')?'':' · '+n+(id==='arena'?' 个子集':' 期')):'本次核对完成';
    const range=src.through?' · 已检查至 '+src.through:src.asOf?' · 原表截至 '+src.asOf:'';
    return `<li><b>${name}</b> ${info}${range} · ${src.success?'上次成功 '+src.success.slice(0,10):'尚待首次成功'}</li>`;
  }).join('');
  return `<details class="ha-sync"${pending?' data-pending':''}>
    <summary>每周同步${pending?' · 有资料待补，已保留旧记录':verified?' · 最近检查 '+verified.slice(0,10):''}<span>同步详情</span></summary>
    <ul>${rows}</ul>
    <p>日期按 UTC 记录。核对时间和榜单发布日期分开显示。抓取失败后自动重试，只补来源仍可查到的记录。${sources.ledger.corrections?'原表部分历史值有修订，仍保留首次采集值。':''}</p>
  </details>`;
}
function archiveHead(data,ready) {
  const {meta:m,catalog}=data;
  const groups=new Map();
  for(const track of catalog?.tracks||[]) {
    if(!groups.has(track.group))groups.set(track.group,[]);
    groups.get(track.group).push(track);
  }
  const options=[...groups].map(([key,items])=>`<optgroup label="${esc(key)}">${items.map(t=>
    option(t.id,`${t.source==='arena'&&t.group==='文本原榜'?'Arena · '+t.name:title(t)}`,m.id===t.id)).join('')}</optgroup>`).join('');
  return `<header class="tr-header">
    <div><div class="tr-kicker">MODEL ARCHIVE</div><h1>模型历史档案</h1></div>
    ${m?`<div class="tr-meta"><strong>${m.start} — ${m.end}</strong>${m.periods} 期 · ${m.models} ${m.source==='swe'?'项提交':m.source==='arena'?'个型号':'条路由'} · ${timeBasis(m)}</div>`:''}
    ${ready?`<div class="tr-actions"><button type="button" data-tr-action="csv">导出 CSV</button>
      <button type="button" data-tr-action="share">${icon('copy',15)} 分享此期</button>
      <button type="button" data-tr-action="follow" title="链接打开时显示最新一期">分享最新</button></div>`:''}
    </header>${ready?syncLabel(data):''}${m?`<div class="ha-picker"><label><small>${catalog.tracks.length} 份档案</small>
    <select data-tr-field="track" aria-label="历年分榜">${options}</select></label>
    <div class="ha-jumps">${choices.map(([key,text])=>`<button type="button" data-ha-track="${key}" aria-pressed="${m.id===key}">${text}</button>`).join('')}</div></div>`:''}`;
}
function yearMenu(v) {
  const start=+v.meta.start.slice(0,4),end=+v.meta.end.slice(0,4);
  const years=Array.from({length:end-start+1},(_,i)=>String(end-i));
  return `<select data-tr-field="year" aria-label="整年回看">${option('','年份',!years.includes(v.cfg.range))}${
    years.map(y=>option(y,y,v.cfg.range===y)).join('')}</select>`;
}
function chartCaption(v) {
  const {cfg,meta:m,lines}=v;
  const tied=lines.length===2&&lines[0].hits.length&&lines[0].series.every((p,i)=>p.value===lines[1].series[i].value);
  const unit=cfg.mode==='lead'?'领先的其他型号占比':cfg.mode==='rank'?(m.source==='swe'?'本站回算 · 同分并列':'名次越靠上越好'):
    cfg.mode==='price'?cfg.metric==='mix'?'美元 · 100 万输入 + 25 万输出':'美元 / 百万 Token':m.unit;
  return `<div class="ha-stripe"><b>${esc(sources[m.source])} <span> / </span> ${esc(m.name)}</b>
    <small>${esc(unit)}${tied?' · 两线重合':''}</small></div>`;
}
function archiveTip(v) {
  const {meta:m,lines,shared,days}=v;
  const text=v.cfg.mode==='lead'?'名次落在所选型号之后的数量，除以该期其他有效型号数。并列不计领先。':m.source==='router'?'每周取最后一次存档，周内调价见下方记录。':m.source==='swe'?'每个条目是一套提交方案。名次按当期解决率回算。':
    m.source==='aa'||m.source==='design'?'OpenRouterList 周存档，仅含当时附带的评测。':'名次随参榜阵容变化，原分也受投票与评测方法影响。';
  return `<p class="tr-sub">${days.length} 期${lines.length>1?` · ${shared} 期共同收录`:''}。${text}点图或用方向键逐期查看。</p>`;
}
function proof(v,d) {
  const url=evidence(v.data,d);
  return url?external(url,(d.sha?'原始提交 '+d.sha.slice(0,7):'Arena 数据集 · '+esc(v.meta.category))+' ↗'):'—';
}
function detail(v,line) {
  const {meta:m,focus:d}=v;
  const r=d.rows.get(line.id);
  const current=v.values(d)[line.i];
  const labels=[];
  if(!r)labels.push('本期未收录');
  else if(m.source==='router')labels.push(`输入 ${money(r[1])} · 输出 ${money(r[2])}`);
  else {
    if(v.cfg.mode==='lead')labels.push(`原榜 #${r[1]} · 原分 ${rating(m,r)}`);
    else if(v.cfg.mode==='rank')labels.push(`${m.source==='swe'?'解决率':'原分'} ${rating(m,r)}`);
    else if(r[1])labels.push(`${m.source==='swe'?'回算':'原榜'} #${r[1]}`);
    if(r[3]!=null)labels.push(`${sample(m)} ${r[3].toLocaleString('zh-CN')}`);
    if(r[4]!=null&&r[5]!=null)labels.push(`置信区间 ${r[4]} – ${r[5]}`);
    if(m.source==='aa')labels.push('该快照仅附带指数');
  }
  const name=atName(line,d.date);
  return `<div class="tr-read tr-${line.i}"><div>${marker(line.i)}<strong>${esc(name)}</strong><b>${format(v.cfg.mode,v.cfg.metric,current,v.choice.unit)}</b></div>
    <small>${esc(labels.join(' · '))}</small>${m.source!=='arena'?`<code>${esc(line.id)}</code>`:''}</div>`;
}
function archiveFacts(v) {
  const {meta:m,focus:d,dates,point}=v;
  return `<div class="tr-time"><span>第 ${point+1} / ${dates.length} 期</span><b>收录 ${d.rows.size} 项</b></div>
    ${v.lines.map(l=>detail(v,l)).join('')}
    <div class="tr-source">${esc(credit(m))}${d.at?`<small>${esc(d.at.replace('T',' ').replace('Z',' UTC'))}</small>`:''}</div>
    <div class="tr-proof">${proof(v,d)}</div>`;
}
function archivePoint(v) {
  const {meta:m,focus:d,dates,point}=v;
  return `<div class="tr-snapshot">
    <div class="tr-spothead"><h2>${m.source==='router'?'当周报价':'当期成绩'}</h2><small>${timeBasis(m)}</small></div>
    <div class="tr-day">
    <button type="button" data-tr-action="prev" aria-label="上一期"${point?'':' disabled'}>‹</button>
    <select data-tr-field="on" aria-label="观察日期">${dates.slice().reverse().map(date=>option(date,date,date===d.date)).join('')}</select>
    <button type="button" data-tr-action="next" aria-label="下一期"${point<dates.length-1?'':' disabled'}>›</button>
    </div><div class="ha-facts">${archiveFacts(v)}</div>
    <div class="ha-skip">${dayBtn(dates[0],'区间首期')} ${dayBtn(dates.at(-1),'区间末期')}</div>
    </div>`;
}

function archiveTable(v,query='',expanded=false) {
  const {meta:m,focus:d,cfg}=v;
  const price=m.source==='router';
  const rows=standings(v,d).filter(r=>{
    const model=v.allModels[r[0]];
    return matches(query,model.name,model.id,model.company,atName(model,d.date));
  });
  const cells=r=>{
    const item=v.allModels[r[0]],name=atName(item,d.date);
    const buttons=['a','b'].map((k,i)=>`<button type="button" class="tr-${i}" data-ha-pick="${k}" data-item="${item.i}"
      aria-label="${esc(name)} 设为模型 ${k.toUpperCase()}" aria-pressed="${cfg[k]===item.id}">${i?'B':'A'}</button>`);
    return `<tr>${ranked(m)?`<td><b>#${r[1]}</b></td>`:''}
      <th scope="row">${esc(name)}<small>${esc(m.source==='arena'?item.company:item.id)}</small></th>
      ${price?`<td>${money(r[1])}</td><td>${money(r[2])}</td>`:`<td>${rating(m,r)}</td>`}
      ${m.source==='arena'?`<td class="ha-n">${r[3]?.toLocaleString('zh-CN')??'—'}</td>`:''}
      <td><div class="ha-picks">${buttons.join('')}</div></td></tr>`;
  };
  return `<div class="ha-tablehead"><h2>${d.date} · ${price?'报价表':'当期榜单'}</h2>
    <small>${query?'匹配 '+rows.length+' 项':'收录 '+rows.length+' 项'} · ${price?'按路由排列':m.source==='aa'?'按指数排序，来源未附名次':m.source==='swe'?'按解决率回算':'保留来源名次'}</small></div>
    ${rows.length?`<div class="ha-scroll"><table><thead><tr>${ranked(m)?`<th>${m.source==='swe'?'回算':'排名'}</th>`:''}
      <th class="ha-label">${m.source==='swe'?'提交方案':'型号'}</th>${price?'<th>输入</th><th>输出</th>':`<th>${m.source==='swe'?'解决率':'分数'}</th>`}
      ${m.source==='arena'?`<th class="ha-n">${sample(m)}</th>`:''}<th>加入对比</th></tr></thead>
      <tbody>${rows.slice(0,expanded?rows.length:10).map(cells).join('')}</tbody></table></div>`:
    '<p class="tr-sub">当期没有匹配项。可调整搜索或换一期。</p>'}
    ${rows.length>10?`<button class="ha-more" type="button" data-ha-more aria-expanded="${expanded}">${expanded?'收起榜单':`展开全部 ${rows.length} 项`}</button>`:''}`;
}
function eras(v) {
  const list=leadersOverTime(v);
  if(!list.length)return '';
  return `<section class="panel ha-eras"><div class="ha-tablehead">
    <h2>${v.meta.source==='swe'?'解决率领先记录':'榜首更替'}</h2><small>按连续公布期合并 · 点击查看当期</small></div>
    <div class="ha-strip">${list.map(e=>{
      const names=e.indices.map(k=>atName(v.allModels[k],e.start)).join(' / ')||'榜首缺测';
      return `<button type="button" data-tr-date="${e.start}" data-until="${e.end}" aria-current="${v.focus.date>=e.start&&v.focus.date<=e.end}">
        <small>${e.start} <span>· ${e.n} 期</span></small><strong>${esc(names)}</strong></button>`;
    }).join('')}</div></section>`;
}
function ledger(v) {
  if(v.meta.source!=='router')return '';
  const events=v.lines.flatMap(l=>(v.events.get(l.id)||[]).map(p=>({...p,line:l})))
    .sort((a,b)=>b.date.localeCompare(a.date)||a.line.i-b.line.i||b.j-a.j);
  return `<details class="panel tr-records ha-log" ${!v.lines.some(l=>l.hits.length)?'open':''}><summary>首次报价与历次调价 <small>所选路由共 ${events.length} 条</small></summary>
    <p class="tr-sub">${v.meta.asOf?`原表截至 ${esc(v.meta.asOf)}。`:''}同一天可有多次变动，编号较大的是后续记录。金额为每百万 Token 美元。${external(eventLedger(v.data.catalog,v.data.updates?.sources.ledger.revision),'变价表原件 ↗')}</p>
    ${events.length?`<div class="tr-overflow"><table><thead><tr><th>日期与序号</th><th>路由</th><th>输入</th><th>输出</th></tr></thead><tbody>
    ${events.map(p=>`<tr><th>${p.sha?external(eventLedger(v.data.catalog,p.sha),p.date+' ↗'):p.date} · ${p.j?'#'+(p.j+1):'首次'}</th><td>${marker(p.line.i)} ${esc(p.line.id)}</td>${[p.input,p.output].map((n,i)=>
      `<td>${p.previous&&p.previous[1+i]!==n?money(p.previous[1+i])+' → ':''}${money(n)}</td>`).join('')}</tr>`).join('')}
    </tbody></table></div>`:'<p class="tr-sub">本段没有首次报价或调价记录。</p>'}</details>`;
}
function archiveNotes(v) {
  const {cfg,lines,days,meta:m}=v;
  const limits=m.source==='arena'?`使用 Arena 的 full 历史分卷，按发布日期和类别分开。仅统一厂商与型号的大小写、全半角、空白和分隔符。保留版本、日期和推理档位。${m.conflicts?`全分榜有 ${m.conflicts} 组同日同标识的多条结果，已留空。`:''}原分与区间四舍五入至${m.unit==='IPS'?'五':'两'}位小数。${external('https://arena.ai/blog/leaderboard-changelog/','方法变更 ↗')}`:
    m.source==='swe'?`使用 SWE-bench 官方 GitHub 历次数据提交，同日保留最后一份。按每期 ${esc(m.name)} 解决率从高到低回算，同分并列，随后跳号。按原始提交目录区分工具和模型组合。${m.missing?`整卷略去 ${m.missing} 条无解决率记录。`:''}分数变化也可能来自记录更正。`:
    '由 jvrck/OpenRouterList 在 GitHub 保存的第三方快照。每个 UTC 自然周取最后一次提交，按完整路由区分。'+(m.source==='router'?
      '周报价与变价表分开展示。空值和负值不当作免费，实际为零才显示 $0。基础价不含缓存、阶梯、地区或额外费用，路由指向的版本可能随时间改变。':
      '只展示当时附在路由上的评测，覆盖可能不完整，也可能多个路由对应同一模型。提交日与原评测日可能不同，评测版本可能改变。');
  return `${ledger(v)}${eras(v)}
    <section class="panel ha-rank" data-ha-table>${archiveTable(v,v.query)}</section>
    <details class="panel tr-records"><summary>逐期记录和出处 <small>${days.length} 期 · ${esc(v.choice.name)}</small></summary>
      <div class="tr-overflow"><table><thead><tr><th>${timeBasis(m)}</th>${lines.map(l=>`<th>${esc(l.name)}</th>`).join('')}<th>出处</th></tr></thead>
      <tbody>${days.slice().reverse().map(d=>`<tr><th scope="row">${dayBtn(d.date,d.date)}</th>${v.values(d).map(n=>`<td>${format(cfg.mode,cfg.metric,n,v.choice.unit)}</td>`).join('')}<td>${proof(v,d)}</td></tr>`).join('')}</tbody></table></div>
    </details>
    <details class="panel tr-method"><summary>档案来源与阅读方法</summary>
      <p>${esc(credit(m))}　${proof(v,v.focus)}</p><p>${limits}</p>
      <p>半年和一年从当前分榜最后一期往回计算。曲线只连接相邻有记录的两期，缺席处或超过 45 天的间隔断开。变化值按各自区间内首末有效记录计算，不能单独说明模型本身进步或退步。</p>
      <p>历年原榜按周核对，与<a href="#trends">本站历史快照</a>独立保存。已有模型不会向发布前补点。CSV 含两项的逐期记录和原件链接。</p>
      <p><a href="./series/NOTICE.txt" target="_blank" rel="noopener">数据署名与许可 ↗</a>　${external('https://github.com/wuge1481/infodiff/blob/main/docs/MODEL-ARCHIVE.md','查看导入方法 ↗')}</p>
    </details>
    <div class="tr-end"><span>${esc(credit(m))}</span><a href="#trends">查看本站走势 ${icon('right',14)}</a></div>`;
}

export {historyTabs,archiveHead,yearMenu,chartCaption,archiveTip,archivePoint,archiveFacts,archiveTable,archiveNotes};
