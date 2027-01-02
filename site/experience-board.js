import {esc,external,icon,matches} from './ui.js?v=55';
import {saveFile} from './reader-store.js?v=55';
import {trendLink} from './trend-data.js?v=55';
import {currentV3,axes,exportV3,profiles} from './consensus-v3.js?v=55';
import {audit} from './ai-audit.js?v=55';
import {identity,setting,levels,effortKey} from './fair-core.js?v=55';

const fmt=x=>Number.isFinite(x)?x.toFixed(1):'—';
const pc=x=>Math.round(x*1000)/10+'%';
const short=['推理','编程','执行','对话','数理','长文','中文','创作'];
const repo='https://github.com/wuge1481/infodiff/blob/';
const keys=Object.keys(profiles);
const selected=key=>key?' aria-current="page"':'';
const label=k=>profiles[k]?.[0]||'v2 标准分';
function radar(a,b){
  const coord=(j,d)=>{
    const t=j*Math.PI/4;
    return [+(154+Math.sin(t)*d).toFixed(2),+(127-Math.cos(t)*d).toFixed(2)];
  };
  const point=(j,d)=>coord(j,d).join(',');
  const chart=(r,color)=>{
    const pts=axes.map(([k],j)=>Number.isFinite(r.values[k])?point(j,r.values[k]):null);
    const dots=pts.map((p,j)=>{
      if(!p)return '';
      const [x,y]=p.split(','),next=pts[(j+1)%pts.length];
      return `${next?`<path d="M${p} L${next}" stroke-width="2" stroke="${color}"/>`:''}<circle cx="${x}" cy="${y}" r="3" fill="${color}"/>`;
    }).join('');
    return (pts.includes(null)?'':`<polygon points="${pts.join(' ')}" fill="${color}" opacity=".11"/>`)+dots;
  };
  return `<svg class="rx-radar" viewBox="0 0 308 254" aria-hidden="true">
    <g stroke="#c1f7e6" opacity=".22" stroke-width="1" fill="none">
      ${[25,50,75,100].map(d=>`<polygon points="${axes.map((_,i)=>point(i,d)).join(' ')}"/>`).join('')}
      ${axes.map((_,i)=>`<path d="M154,127 L${point(i,100)}"/>`).join('')}</g>
    ${chart(b,'#ffd08e')}${chart(a,'#62efc5')}
    ${short.map((s,i)=>{const [x,y]=coord(i,117);return `<text x="${x}" y="${y+4}" fill="#d2ebe7" font-size="12" text-anchor="middle">${s}</text>`}).join('')}</svg>`;
}
function duel(board,cfg){
  const rows=board.ranked;
  if(!rows.length)return '';
  const a=rows.find(r=>r.id===cfg.left)||rows[0],b=rows.find(r=>r.id===cfg.right&&r!==a)||rows.find(r=>r!==a);
  const picker=(r,key,name)=>`<label class="rx-pick"><span>${name}　#${r.rank}</span>
    <select data-rx-pick="${key}" aria-label="${name}模型">${rows.map(m=>`<option value="${esc(m.id)}" ${r===m?'selected':''}>${esc(m.name)}</option>`).join('')}</select>
    <b>${fmt(r.score)}</b></label>`;
  return `<div class="rx-battle"><div class="rx-left"><h2>AI 体验总榜</h2>
    <p>${profiles[board.profile][0]} · 选两款模型对照</p>
    ${picker(a,'left','主选')}${picker(b,'right','对照')}</div>
    ${radar(a,b)}
    <button type="button" class="rx-toggle" aria-expanded="false" aria-controls="rx-stats" data-rx-toggle>查看八维分数与权重 ${icon('down',15)}</button>
    <div id="rx-stats" class="rx-stats"><div><span>维度</span><span>权重</span><span>主选</span><span>对照</span></div>
    ${axes.map(([k,title,hint])=>`<div title="${hint}"><span>${title}</span><span>${board.weights[k]}%</span><b>${fmt(a.values[k])}</b><b>${fmt(b.values[k])}</b></div>`).join('')}</div></div>`;
}
function auditView(p){
  const names={arenaText:'文本对话',arenaChinese:'中文对话',arenaWebdev:'网页开发',terminalBench:'终端任务'};
  const cols=[...keys,'v2'];
  const result=(title,groups,scores)=>`<tr><th scope="row">${title} · ${groups} 组</th>${cols.map(k=>`<td class="${k===p?'rx-now':''}">${scores[k]??'—'}${scores[k]==null?'':'%'}</td>`).join('')}</tr>`;
  return `<details class="rx-note panel" data-rx-audit><summary>历史回测 <small>${audit.points.length} 天 · 与 v2 对照</small></summary>
    <p>${audit.points[0].date} 至 ${audit.points.at(-1).date}，${audit.snapshots} 份历史快照中 ${audit.usable} 份可以排榜。每天取最后一份有效数据，只使用当时已有的评测。</p>
    <h3>模型两两比较时，排序与留出的实测有多一致？</h3>
    <div class="rx-scroll" tabindex="0"><table><thead><tr><th>验证任务</th>${cols.map(k=>`<th>${label(k)}</th>`).join('')}</tr></thead><tbody>
    ${audit.byCase.map(c=>result(names[c.test],c.groups,c.scores)).join('')}
    ${result('各组平均',audit.records.length,audit.scores)}</tbody></table></div>
    <p>每次移除目标机构的全部测评，用其他来源重算 v3。v2 不直接计入这四项。取共同模型，实际同分跳过，预测同分算一半。相同目标表只评一次，按组等权。</p>
    <p>为保留可比样本，回测放宽至剩余 3 维、2 组来源、至少 5 个共同版本。比较的是权重方案，含未满足正式门槛的型号。综合体验如果只剔除目标表，保留同机构其他数据，同序率为 ${audit.scores.single}%。同机构任务可能重叠。</p>
    <p>同序率衡量排序一致性。${audit.records.filter(r=>r.test.startsWith('arena')).length} 组来自 LMArena，终端任务仅 ${audit.records.filter(r=>r.test==='terminalBench').length} 组。历史缺少新接入的三张表，多日模型重叠，不能据此判定哪种权重最符合个人感受。</p>
    <details><summary>逐日复算 · ${label(p)} 前三</summary>
      <div class="rx-scroll" tabindex="0"><table><thead><tr><th>原始快照</th><th>入榜 / 八维全测</th><th>第一</th><th>第二</th><th>第三</th></tr></thead>
      <tbody>${audit.points.map(d=>`<tr><td>${external(repo+d.sha+'/site/data/airank.json',d.date+' ↗')}</td><td>${d.coverage[p].join(' / ')}</td>${[0,1,2].map(i=>`<td>${esc(d.top[p][i]||'—')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <p>选定场景可能因覆盖门槛不同而增减模型。</p></details>
    <button data-rx-export="audit">下载回测明细</button>　${external(repo+'main/ops/check-v3.mjs','查看复算脚本 ↗')}</details>`;
}
function rules(board){
  return `<details class="rx-note panel"><summary>计分与来源 <small>${board.sources.filter(s=>!s.reason).length} / ${board.sources.length} 张表</small></summary>
    <p>每项取同一产品版本各配置原分的中位数，再折算成表内百分位，即低于它的版本数加一半同分数，除以参照数，再乘 100。每维先在同一机构内平均，再跨机构等权。最后按场景加权，只对实测维度归一化。缺测留空，不能当作零分。</p>
    <p>至少 5 维、70% 权重、3 组来源，且推理或数理、开发或执行两组均有成绩。日常中文需有中文成绩，编程开发需有编程成绩。样本不足 5 个、无区分度、沿用旧版或超过 45 天的表不计。不同任务的样本池和工具不同，换榜或补测都可能改变名次。</p>
    <p>文字、中文及长提问等人类偏好样本可能重叠。长文包含文档偏好与摘要一致性，创作只含 SVG 和 3D。各维度取自公开评测，没有收集本站用户的对话。</p>
    <div class="rx-scroll" tabindex="0"><table><thead><tr><th>维度</th><th>来源</th><th>日期</th><th>参照版本</th></tr></thead><tbody>${board.sources.map(s=>`<tr>
      <td>${axes.find(([k])=>k===s.axis)[1]}</td><td>${s.url?external(s.url,s.family+' · '+s.label+' ↗'):s.family+' · '+s.label}</td>
      <td>${s.date||'—'}${s.collectedOnly&&s.date?' 采集':''}</td><td>${s.reason||s.sample}</td></tr>`).join('')}</tbody></table></div>
    <p>${external(repo+'main/site/consensus-v3.js','评分源码 ↗')}　${external(repo+'main/docs/MODELS.md','完整规则 ↗')}</p></details>`;
}
function model(r,board,alternates){
  const names=axes.map(([k],i)=>short[i]+' '+fmt(r.values[k])).join('，');
  return `<details class="rx-model"><summary>
    <span class="rx-place">${r.rank}</span>
    <span><strong>${esc(r.name)}</strong><small>${esc(r.company)} · ${r.families} 组来源</small></span>
    <span class="rx-cells" aria-label="${names}">${axes.map(([k],i)=>{
      const v=r.values[k];
      return `<span class="${v==null?'gap':'level'+Math.floor(v/20)}" title="${short[i]} · ${fmt(v)}"><i>${short[i]}</i>${v==null?'—':Math.round(v)}</span>`;
    }).join('')}</span>
    <span class="rx-coverage">${pc(r.coverage)}<small>${r.count} / 8 维</small></span>
    <span class="rx-score">${fmt(r.score)}</span>${icon('down',15)}</summary>
    <div class="rx-info"><div class="rx-modes">${keys.map(k=>`<span>${label(k)} <b>${alternates[k].has(r.id)?'#'+alternates[k].get(r.id):'未入榜'}</b></span>`).join('')}</div>
    <p>${r.tests.length} 张评测表 · 按已测的 ${pc(r.coverage)} 权重计算。${r.count<8?'缺少'+axes.filter(([k])=>!(k in r.values)).map(a=>a[1]).join('、')+'，与全测版本比较需谨慎。':'八维均有观测。'}
      ${r.id.startsWith('name:')?'':`<a href="${esc(trendLink({a:r.id,b:'solo',mode:'price',metric:'input'}))}">历史报价 ↗</a>`}</p>
    ${axes.filter(([k])=>k in r.values).map(([k,title,hint])=>`<div class="rx-dim"><strong>${title}　${fmt(r.values[k])}</strong><small>${hint}</small>
      ${r.tests.filter(t=>t.axis===k).map(t=>{
        const s=board.sources.find(s=>s.key===t.key);
        return `<div><a href="#benchmarks/${t.key}">${t.family} · ${t.label} ↗</a><span>百分位 ${fmt(t.score)} / ${s.sample} 款 · ${s.date}${s.collectedOnly?' 采集':''}</span></div>
          <small>${t.obs.map(o=>`${esc(o.name)}　原分 ${o.value}${o.votes?' · '+esc(o.votes)+' 票':''}${o.answerRate?' · 作答 '+esc(o.answerRate)+'%':''}`).join('　/　')}</small>`;
      }).join('')}</div>`).join('')}</div></details>`;
}
function alignment(data,board,cfg){
  const rows=board.ranked;
  if(rows.length<2)return '';
  const a=rows.find(r=>r.id===cfg.left)||rows[0],b=rows.find(r=>r.id===cfg.right&&r!==a)||rows.find(r=>r!==a);
  const tags=t=>[...new Set(t?.obs.map(r=>setting(r.name)).filter(Boolean))];
  const notes=[];
  for(const t of a.tests){
    const u=b.tests.find(r=>r.key===t.key);
    const x=tags(t),y=tags(u);
    if(!x.length||!y.length)continue;
    if(!x.some(s=>y.includes(s)))notes.push(t.label+' '+x.join('/')+' 对 '+y.join('/'));
    else if(t.key==='terminalBench'&&!t.obs.some(x=>u.obs.some(y=>x.agent===y.agent&&setting(x.name)&&setting(x.name)===setting(y.name))))
      notes.push('终端工具不同');
  }
  const pool=levels.flatMap(l=>data.boards?.[effortKey(l)]?.items||[]);
  const ids=[a,b].map(r=>pool.find(m=>identity(m)===identity(r))?.uid);
  const link='#airank/fair/raw'+(ids.every(Boolean)?'/max/core/'+ids.map(encodeURIComponent).join('/'):'');
  return `<aside class="fa-note"><b>跨档综合</b>　v3 汇总同版本的多个配置。${notes.length?'主选与对照的差异包括 '+esc(notes.join('，'))+'。':'部分任务未注明推理档位。'}
    <a href="${esc(link)}">核对档位与工具 ↗</a></aside>`;
}
export function renderExperience(data,state,empty){
  const cfg=state.index,board=currentV3(data,cfg.profile),{profile:p,ranked,watch,sources}=board;
  const usable=sources.filter(s=>!s.reason);
  const found=r=>matches(state.query,r.company,r.name,r.id,r.tests.flatMap(t=>t.obs.map(o=>o.name)));
  const rows=ranked.filter(found),rest=watch.filter(found);
  const alternates=Object.fromEntries(keys.map(k=>[k,new Map(currentV3(data,k).ranked.map(r=>[r.id,r.rank]))]));
  return `<div class="rx">
    <nav class="rx-mix" aria-label="体验场景">${keys.map(k=>`<a href="#airank/v3/${k}"${selected(k===p)}>${label(k)}</a>`).join('')}</nav>
    <section class="rx-hero"><div class="rx-meta"><span>MODEL INDEX　/　V3　·　${board.asOf||'待更新'}</span>
      <span>${ranked.length} 款入榜　·　${usable.length} 张表　·　${new Set(usable.map(s=>s.family)).size} 组来源</span></div>
      ${duel(board,cfg)||'<p>本期可比数据不足，暂停排位。你仍可以查看来源状态和历史回测。</p>'}
    </section>
    ${alignment(data,board,cfg)}
    ${usable.length<sources.length?`<p class="rx-muted">${sources.filter(s=>s.reason).map(s=>s.label).join('、')} 暂未计分，详情见「计分与来源」。</p>`:''}
    <div class="rx-notes">${auditView(p)}${rules(board)}</div>
    <section class="rx-list panel"><div class="rx-head"><h2>${label(p)} <small>${rows.length} 款</small></h2>
      ${ranked.length?`<button data-rx-export="board">${icon('down',14)} 导出评分依据</button>`:''}</div>
      <p>分数反映各表中的相对位置。展开可看原分和跨场景名次。— 表示缺测。${state.query?'搜索保留原名次。':''}</p>
      <div class="rx-model rx-header"><div><span>#</span><span>模型 / 厂商</span><span class="rx-cells">${short.map(s=>`<span>${s}</span>`).join('')}</span><span>权重覆盖</span><span>得分</span></div></div>
      ${rows.length?rows.slice(0,cfg.limit).map(r=>model(r,board,alternates)).join(''):empty(state.query?'没有匹配的入榜模型':'暂无符合条件的模型')}
      ${rows.length>cfg.limit?`<button data-rx-more>再看 ${Math.min(15,rows.length-cfg.limit)} 款 ${icon('down',14)}</button>`:''}
    </section>
    ${rest.length?`<details class="rx-note panel"${!rows.length&&state.query?' open':''}><summary>观察名单 <small>${rest.length} 款</small></summary>
      ${rest.map(r=>`<div class="rx-watch"><span>${esc(r.name)}</span><small>${r.count} 维 · ${pc(r.coverage)} · ${r.reason}</small></div>`).join('')}</details>`:''}
    <p class="ix-credit">${external('https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset','LMArena')} · ${external('https://www.vals.ai/','Vals AI')}（${external('https://creativecommons.org/licenses/by/4.0/','CC BY 4.0')}，本站重新计算）　${external('https://benchgecko.ai/','Source: BenchGecko')} · 版本匹配</p>
    </div>`;
}
export function initExperience({main,state,render,notify}){
  const active=()=>state.view==='airank'&&state.index.edition==='v3';
  main.addEventListener('change',e=>{
    const key=e.target.dataset.rxPick;
    if(!active()||!['left','right'].includes(key))return;
    const cfg=state.index,other=key==='left'?'right':'left';
    const read=k=>main.querySelector('[data-rx-pick="'+k+'"]');
    const old=read(key).querySelector('option[selected]')?.value;
    cfg[key]=e.target.value;
    cfg[other]=read(other).value===cfg[key]?old:read(other).value;
    render();
    read(key)?.focus({preventScroll:true});
  });
  main.addEventListener('click',e=>{
    if(!active())return;
    const toggle=e.target.closest('[data-rx-toggle]');
    if(toggle)toggle.setAttribute('aria-expanded',String(toggle.getAttribute('aria-expanded')!=='true'));
    if(e.target.closest('[data-rx-more]')){
      const list=main.querySelector('.rx-list'),open=[...list.querySelectorAll('details')].map(d=>d.open);
      state.index.limit+=15;
      render();
      const rows=main.querySelectorAll('.rx-list details');
      open.forEach((v,i)=>{if(v&&rows[i])rows[i].open=true});
      rows[open.length]?.querySelector('summary')?.focus({preventScroll:true});
    }
    const button=e.target.closest('[data-rx-export]');
    if(!button)return;
    try{
      const b=currentV3(state.data.airank,state.index.profile);
      const report=button.dataset.rxExport==='audit';
      saveFile('infodiff-v3-'+(report?'audit-'+audit.head.slice(0,8):b.profile+'-'+b.asOf)+'.json',JSON.stringify(report?audit:exportV3(b),null,2));
    }catch{notify('无法导出，请检查浏览器下载设置')}
  });
}
