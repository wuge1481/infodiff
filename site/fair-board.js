import {esc,external,matches} from './ui.js?v=55';
import {saveFile} from './reader-store.js?v=55';
import {fairAudit} from './fair-audit.js?v=55';
import {historyView,exam,initExam} from './fair-review.js?v=55';
import {levels,panel,expanded,allMarks,levelBoard,identity,setting,suffix,
  directTasks,direct,matchPair,reading,service,combined,agentTasks,available,checkPanels} from './fair-core.js?v=55';

const tabs={levels:'同档比较',raw:'原表核对',agents:'智能体',chinese:'中文能力',history:'历史回测'};
const cases=[...agentTasks,['tau','双项客服','仅比较同一期两项都实测的模型。']];
const number=(x,n=2)=>Number.isFinite(x)?x.toFixed(n):'—';
const result=(r,unit='',n=2)=>Number.isFinite(r?.score)?number(r.score,n)+esc(unit):'缺测';
const active=b=>b?' aria-current="page"':'';
const escId=s=>encodeURIComponent(s||'');
function decode(x){
  try{return decodeURIComponent(x||'').slice(0,260)}catch{return ''}
}
const safeTask=(tab,name)=>{
  const choices=tab==='agents'?cases:tab==='raw'?directTasks:[];
  return choices.find(t=>t[0]===name)?.[0]||choices[0]?.[0]||'';
};
export function fairState(parts){
  const [p,l,mode,left,right,task]=parts;
  const tab=Object.hasOwn(tabs,p)?p:'levels';
  const level=levels.find(k=>k.toLowerCase()===(tab===p?l:p)?.toLowerCase())||levels[0];
  return {edition:'fair',view:'list',tab,level,mode:mode==='wide'?'wide':'core',
    left:decode(left),right:decode(right),task:safeTask(tab,task),limit:15};
}
function url(cfg,next={}){
  const {tab,level,mode,left,right,task}={...cfg,...next};
  return '#airank/fair/'+[tab,level.toLowerCase(),mode,escId(left),escId(right),safeTask(tab,task)].join('/').replace(/\/+$/,'');
}
function sources(b){
  if(!b)return '';
  return `<div class="fa-source">${external(b.url,esc(b.source))} · ${esc(b.date||'日期未知')}
    ${b.version?' · '+esc(b.version):''}
    ${b.dataUrl&&b.dataUrl!==b.url?external(b.dataUrl,'原始发布 ↗'):''}
    ${b.licenseUrl?external(b.licenseUrl,esc(b.license)):''}
    ${b.methodUrl?external(b.methodUrl,'评测方法'):''}</div>`;
}
function choose(data,cfg){
  const parts=cfg.mode==='wide'?expanded:panel;
  const byLevel=new Map(levels.map(l=>[l,levelBoard(data,l,parts)]));
  const raw=directTasks.map(t=>({...direct(data,t),name:t[1],requested:t[0]}));
  const pool=new Map();
  for(const {ranked,all} of byLevel.values())for(const r of [...ranked,...all]){
    if(!pool.has(identity(r)))pool.set(identity(r),r);
  }
  for(const test of raw)for(const r of test.items){
    if(!pool.has(r.id))pool.set(r.id,{uid:'raw-'+r.id,name:r.model||r.name.replace(suffix,''),company:r.company});
  }
  for(const [key] of [...reading,...agentTasks]){
    if(available(data,key))continue;
    for(const r of data.boards[key].items){
      if(!r.name||/多模型路由/.test(r.note))continue;
      const id=identity(r);
      if(id&&!pool.has(id))pool.set(id,{uid:'raw-'+id,name:r.agent?r.model:r.name.replace(suffix,''),company:r.company});
    }
  }
  const candidates=[...pool.values()];
  const standard=levelBoard(data,'Max').ranked;
  const defaultRows=[...standard,...byLevel.get(cfg.level).ranked,...candidates];
  const find=(uid,omit)=>candidates.find(r=>r.uid===uid&&r.uid!==omit)||defaultRows.find(r=>r.uid!==omit);
  const a=find(cfg.left),b=find(cfg.right,a?.uid);
  const picks=[a,b].filter(Boolean);
  const replaced=[cfg.left,cfg.right].some((uid,i)=>uid&&uid!==picks[i]?.uid);
  return {picks,raw,byLevel,parts,replaced,pool,candidates:candidates.sort((x,y)=>x.name.localeCompare(y.name,'zh')),
    cfg:{...cfg,left:a?.uid||'',right:b?.uid||''}};
}
const pairRow=(board,r)=>board.ranked.find(m=>m.uid===r.uid)||board.all.find(m=>m.uid===r.uid);
function pickers(ctx){
  const {picks,candidates}=ctx;
  return `<div class="fa-pickers">${picks.map((r,i)=>`<label>
    <span>${i?'B':'A'} · ${esc(r.company)}</span>
    <select data-fa-select="${i?'right':'left'}" aria-label="${i?'对照':'主选'}型号">
    ${candidates.map(m=>`<option value="${esc(m.uid)}"${m.uid===r.uid?' selected':''}>${esc(m.name)}</option>`).join('')}
    </select></label>`).join('')}</div>`;
}
const selectTask=(cfg,tasks)=>`<label class="fa-task">切换任务<select data-fa-select="task" aria-label="切换任务">
    ${tasks.map(([key,title])=>`<option value="${key}"${cfg.task===key?' selected':''}>${title}</option>`).join('')}
  </select></label>`;
const anchor=(cfg,next,text,selected=false)=>`<a href="${esc(url(cfg,next))}"${active(selected)}>${text}</a>`;
const levelsNav=cfg=>`<nav class="fa-levels" aria-label="推理档位">${levels.map(level=>anchor(cfg,{level},level,level===cfg.level)).join('')}</nav>`;
const dim=x=>Number.isFinite(x)?number(x):'—';
const warn=msg=>`<p class="fa-warn">${esc(msg)}。缺项不补零，也不借用其他档位。</p>`;
const more=(cfg,n)=>n>cfg.limit?`<button class="fa-more" data-fa-more>更多结果 · 还剩 ${n-cfg.limit} 款 ↓</button>`:'';
const found=(query,row)=>matches(query,row.name,row.company,row.uid,row.model,row.agent,String(row.name).replace(/[ _-]+/g,' '));
const emphasis=(r,picks)=>picks.some(p=>identity(r)===identity(p))?' fa-picked':'';
function chart(ctx){
  const {cfg,byLevel,picks}=ctx;
  return `<div class="fa-chart"><div class="fa-legend"><span>推理档</span><span>A</span><span>相对分　0 – 100</span><span>B</span></div>
  ${levels.map(level=>{
    const board=byLevel.get(level),[a,b]=picks.map(r=>pairRow(board,r)?.score);
    const mark=(s,c)=>Number.isFinite(s)?`<circle cx="${s}" cy="${c===0?3:7}" r="2.3" class="fa-dot${c}"/>`:'';
    const plot=`<svg viewBox="-3 0 106 10" aria-hidden="true"><path d="M0 5H100" class="fa-track"/>
      <path d="M0 3V7 M25 3V7 M50 3V7 M75 3V7 M100 3V7" class="fa-grid"/>
      ${Number.isFinite(a)&&Number.isFinite(b)?`<path d="M${a} 3L${b} 7" class="fa-span"/>`:''}
      ${mark(a,0)}${mark(b,1)}</svg>`;
    return anchor(cfg,{level},`<strong>${level}</strong><b>${dim(a)}</b>${plot}<b>${dim(b)}</b>`,cfg.level===level);
  }).join('')}</div>`;
}

function duel(ctx,data){
  const {cfg,picks,parts,byLevel}=ctx;
  const current=byLevel.get(cfg.level),[a,b]=picks.map(m=>pairRow(current,m));

  const delta=(x,y)=>Number.isFinite(x)&&Number.isFinite(y)?(x===y?'相同':(x>y?'A':'B')+' +'+number(Math.abs(x-y))):'—';
  const rows=list=>list.map(([k,label,tag])=>`<div><span>${esc(label)}<small>${esc(tag)}</small></span>
    <b>${dim(a?.marks?.[k])}</b><b>${dim(b?.marks?.[k])}</b><span>${delta(a?.marks?.[k],b?.marks?.[k])}</span></div>`).join('');
  const opposite=cfg.mode==='wide'?'core':'wide',alt=levelBoard(data,cfg.level,opposite==='wide'?expanded:panel);
  const compare=(board,label)=>{
    const [x,y]=picks.map(m=>pairRow(board,m));
    return `<div><span>${label}<small>${board.ranked.length} 款入榜</small></span>
      <b>${dim(x?.score)}</b><b>${dim(y?.score)}</b><span>${delta(x?.score,y?.score)}</span></div>`;
  };
  const flags=picks.map((p,i)=>{
    const tags=pairRow(current,p)?.tags;
    if(!tags)return '';
    const notes=[tags.unverified&&'附加设置未核验',tags.fallback&&'部分记录标注 Fallback（允许回退）',tags.harness&&'含专用编程工具',tags.caution&&'评测方有附注'].filter(Boolean);
    return notes.length?`<span>${external('https://unifybench.ai/efforts?model='+escId(p.uid),'AB'[i]+' · 设置 ↗')}　${notes.join('，')}</span>`:'';
  }).join('');
  const gaps=expanded.slice(panel.length).map(([k,name])=>({name,x:a?.marks?.[k],y:b?.marks?.[k]}))
    .filter(r=>Number.isFinite(r.x)&&Number.isFinite(r.y)).sort((a,b)=>Math.abs(b.x-b.y)-Math.abs(a.x-a.y));
  const [largest]=gaps;
  const other=picks.map(p=>pairRow(alt,p)?.score);
  const flip=[a?.score,b?.score,...other].every(Number.isFinite)&&(a.score-b.score)*(other[0]-other[1])<0;
  const shown=flip?expanded:parts;
  const others=allMarks.filter(([k])=>!shown.some(p=>p[0]===k)&&
    (Number.isFinite(a?.marks?.[k])||Number.isFinite(b?.marks?.[k])));
  return `<section class="fa-box panel">
    <div class="fa-head"><h3>${cfg.level} · 同档分解</h3>${anchor(cfg,{tab:'raw'},'查原表与档位 ↗')}</div>
    <p>${picks.map((p,i)=>'AB'[i]+'　'+esc(p.name)).join('　·　')}</p>
    ${flags?`<div class="fa-flags">${flags}<small>标签只说明上游配置，未确认单题是否触发回退。开发项可能混合不同工具。</small></div>`:''}
    ${flip&&largest?`<p class="fa-reverse">换组后先后顺序反转。新增四项中，${largest.name}分差最大，${delta(largest.x,largest.y)} 分。</p>`:''}
    <div class="fa-marks"><div class="fa-th"><span>比较项目</span><span>A</span><span>B</span><span>分差</span></div>
      ${compare(cfg.mode==='wide'?alt:current,'基础四项')+compare(cfg.mode==='wide'?current:alt,'扩展八项')}
      ${rows(shown)}
      ${others.length?`<details><summary>另有 ${others.length} 项可查，不计入本组分数</summary>${rows(others)}</details>`:''}
    </div>
    <p>每项等权。基础组覆盖推理、编程、办公和知识，扩展组另加两项推理与两项执行。两组参评模型数可能不同。以上是相对评级，不能解读为答对题目的比例。</p>
    ${sources(current.board)}
  </section>`;
}

function fullTable(ctx,board,parts,query,zh=false){
  const {picks,cfg}=ctx;
  const rows=board.ranked.filter(m=>found(query,m));
  const missing=board.all.filter(r=>r.score===null&&found(query,r));
  const inner=(r,show)=>{
    const marks=parts.map(([k,name,tag],i)=>`<div><span>${zh?tag:name}</span><b>${dim(r.marks[k])}${zh&&Number.isFinite(r.marks[k])?'%':''}</b>
        ${r.coverage?.[k]?`<small>${esc(r.coverage[k][0])} 个对手</small>`:''}
        ${r.without?`<small>去掉后 #${r.without[i]}</small>`:''}</div>`).join('');
    const span=r.minRank===r.maxRank?'稳定 #'+r.rank:'第 '+r.minRank+'–'+r.maxRank+' 名';
    const detail=zh?'中文六项齐全':r.sources===1?'整套配置单一独立来源':'整套配置 '+r.sources+' 个独立来源';
    return `<details class="fa-entry${emphasis(r,picks)}"><summary>
      <span>${r.rank||'—'}</span><span><b>${esc(r.name)}</b><small>${esc(r.company)} · ${show?detail:'缺 '+parts.filter(([k])=>!Number.isFinite(r.marks[k])).length+' 项'}</small></span>
      <span>${show?zh?'6 / 6':span:'待补测'}</span><strong>${show?result(r,zh?'%':''):'—'}</strong></summary>
      <div class="fa-cells">${marks}</div>
      ${!zh?`<div class="fa-actions">${anchor(cfg,{left:r.uid,right:cfg.right===r.uid?cfg.left:cfg.right},'设为 A')}${anchor(cfg,{right:r.uid,left:cfg.left===r.uid?cfg.right:cfg.left},'设为 B')}</div>`:''}
    </details>`;
  };
  return `<section class="fa-box panel fa-list">
    <div class="fa-head"><h3>${zh?'中文六项':cfg.level+' 同档榜'} · ${rows.length} 款</h3>
      ${board.ranked.length?`<button data-fa-export="${zh?'zh':'rank'}">导出评分依据 ↓</button>`:''}</div>
    <p>${zh?'六项准确率取平均。展开看每项实测。':'名次范围包含当前排名和固定参赛模型逐一去掉一个分项的结果。展开看哪项影响最大。'}${query?'搜索保留原名次。':''}</p>
    <div class="fa-entry fa-cols"><div><span>#</span><span>型号 / 厂商</span><span>${zh?'覆盖':'去项名次'}</span><span>${zh?'均值':'相对分'}</span></div></div>
    ${rows.slice(0,cfg.limit).map(r=>inner(r,true)).join('')||'<p>暂无符合条件的模型。</p>'}
    ${more(cfg,rows.length)}
    ${missing.length?`<details class="fa-missing"${!rows.length?' open':''}><summary>缺测名单 · ${missing.length} 款</summary>${missing.map(r=>inner(r,false)).join('')}</details>`:''}
  </section>`;
}
function levelsView(ctx,data,query){
  const {cfg,byLevel,parts,picks}=ctx,board=byLevel.get(cfg.level);
  const current=board.board;
  const note=board.all.length&&!board.ranked.length?'目前只显示分项与可算均值，暂不排位。':'';
  return `<section class="fa-hero">
    <div class="fa-meta"><span>EFFORT　/　${esc(current?.date||'等待发布')}</span>
      <div class="fa-mode">${anchor(cfg,{mode:'core'},'基础四项',cfg.mode==='core')+
        anchor(cfg,{mode:'wide'},'扩展八项',cfg.mode==='wide')}</div></div>
    <div class="fa-split"><div><h2>同档位，放在一起看</h2>
      <p>${cfg.level}　·　${board.all.length} 款记录　·　${board.ranked.length} 款入榜</p>
      ${pickers(ctx)}</div>${chart(ctx)}</div>
    <div class="fa-foot">同名档位不保证算力、工具或推理时长相同。横线表示缺测。${note}
      <div class="fa-directions">${board.all.length?'<button data-fa-jump>看完整排名 ↓</button>':''}${current?external(current.url,'UnifyBench · 当期发布 ↗'):''}</div></div>
    </section>
    ${board.why?warn(board.why):''}
    ${!board.all.length?`<div class="panel fa-box"><h3>当前档位暂无有效发布</h3><p>仍可查看其他档位、专项历史与原版。${anchor(cfg,{tab:'raw'},'原表核对')}　<a href="#airank/v3">v3 综合体验</a></p></div>`:''}
    ${picks.length===2&&board.all.length?duel(ctx,data):''}
    ${board.all.length?fullTable(ctx,board,parts,query):''}
    <details class="panel fa-box"><summary>这份榜如何计分，何时暂停？</summary>
    <p>仅用 UnifyBench 明示单档位且标为有独立证据的家族相对评级，每项换成 0–100 分后等权平均。保留来源原有的参照群体，分项可能含不同测试版本。两款模型都覆盖一个家族，也不能据此断言逐题条件一致。</p>
    <p>不采用未说明档位的结果，也不把 XHigh 并入 Max。缺项不参排，沿用旧数据或超过 45 天暂停比较。来源数是该配置在上游所有评测中的独立来源数，四项或八项不一定各有多个独立来源。</p>
    <p>敏感性检查保留原样本，逐一去掉一项再等权复算。显示值四舍五入，排位按未显示的精度计算。模型只有同厂商、同完整版本才跨表对应。${anchor(cfg,{tab:'history'},'查看历史回测')}</p>
    ${sources(current)}</details>`;
}
// 经核实的外部结果页只作普通跳转，浏览器不会自动请求 ARC。链接不参与任何计分。
const detailsURL=new Map([
  ['openai/gpt-6.3-astra','openai-gpt-6-3-astra'],
  ['anthropic/claude-opus-5.6','anthropic-claude-opus-5-6']
]);
function arcPages(picks){
  const links=picks.map((m,i)=>{
    const path=detailsURL.get(identity(m));
    return path?external('https://arcprize.org/results/'+path,'AB'[i]+' · '+esc(m.name)+' ↗'):'';
  }).filter(Boolean);
  return `<p>更多推理档位可到 ${external('https://arcprize.org/leaderboard','ARC Prize 官方榜')} 查看。${links.join('　')}</p>`;
}
function original(ctx){
  const {picks,raw,cfg}=ctx;
  if(picks.length!==2)return warn('两款有效型号不足');
  const [a,b]=picks;
  function one(test){
    const {left,right,pairs}=matchPair(test,a,b,cfg.level);
    const n=test.key==='effAgent'?3:2;
    const shown=rows=>rows.length?rows.map(r=>`<span><small>${r.level}${r.tool?' · '+esc(r.tool):''}</small>${result(r,test.board?.unit,n)}${r.run?`<small>${esc(r.run)}${Number.isFinite(r.stderr)?' · SE '+number(r.stderr):''}</small>`:''}</span>`).join(''):'缺测';
    const same=[left,right].every(rows=>rows.some(r=>r.level===cfg.level));
    const note=test.why||(!left.length||!right.length?'缺测':!same?'档位未对齐':'工具不同');
    const outcome=pairs.map(([x,y])=>{
      const overlap=Number.isFinite(x.lower)&&Number.isFinite(y.lower)&&x.lower<=y.upper&&y.lower<=x.upper;
      return (x.tool?esc(x.tool)+' · ':'')+(x.score===y.score?'同分':(x.score>y.score?'A':'B')+' 高 '+number(Math.abs(x.score-y.score),n))+
        (overlap?' · 区间重叠':'')+(test.board?.unit==='%'&&x.score!==y.score?' 个百分点':'');
    }).join(' / ');
    return `<div><span>${test.board?external(test.key.startsWith('run')?test.board.url:test.board.dataUrl||test.board.url,test.name):test.name}
      <small>${esc(test.board?.date||'暂无日期')}${test.partial?' · 限前 50':''}</small></span>
      <div>${shown(left)}</div><div>${shown(right)}</div>
      <span class="${outcome?'fa-ok':''}">${outcome||esc(note)}</span></div>`;
  }
  const joined=raw.filter(t=>matchPair(t,a,b,cfg.level).pairs.length);
  const rest=raw.filter(t=>!joined.includes(t));
  return `<section class="panel fa-box"><h3>${cfg.level} · ${joined.length} 项条件对齐</h3>
    <p>选中 ${cfg.level} 后，仅核对同一张表、同一档位，终端还须相同工具。不同档位保留原分，不给胜负。区间重叠时请谨慎解读点估计。</p>
    <div class="fa-marks fa-direct"><div class="fa-th"><span>项目</span><span>A</span><span>B</span><span>${cfg.level} 对照</span></div>
      ${[...joined,...rest].map(one).join('')}</div>
    ${arcPages(picks)}
    <p>${external('https://epoch.ai/benchmarks/use-this-data','Epoch AI 自测')} 使用同一发布包的平均分，保留各自开测日和标准误 SE（百分点）。开测日、实际预算和评分细节可能不同。分差只描述点估计，不作显著性判断。${external('https://creativecommons.org/licenses/by/4.0/','CC BY 4.0')}</p>
    <p>文本与中文等偏好榜使用 Arena 分。任务反馈为用户反馈 IPS，允许负值。数学竞赛含缺测估计。常识与终端按原表百分数展示。</p>
    <p>${external('https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset','LMArena')} · ${external('https://creativecommons.org/licenses/by/4.0/','CC BY 4.0')} · 仅保留档位明确、至少 50 票或观测的记录。</p></section>`;
}

function taskTable(ctx,title,board,items,query,raw=false){
  const {picks,cfg}=ctx;
  const n=cfg.task==='effAgent'?3:2;
  const filtered=items.filter(r=>found(query,r));
  const note=r=>[
    r.run?'开测 '+r.run:'',Number.isFinite(r.stderr)?'标准误 '+number(r.stderr)+' 个百分点':'',
    r.note,raw&&r.tool,r.company,Number.isFinite(r.votes)?r.votes.toLocaleString('zh-CN')+(r.sessions?' 次观测':' 票'):'',
    r.sessions?r.sessions.toLocaleString('zh-CN')+' 个会话':'',
    Number.isFinite(r.lower)&&Number.isFinite(r.upper)?'区间 '+number(r.lower,n)+' 至 '+number(r.upper,n):'',
    r.marks?'航空 '+dim(r.marks.tauAir)+'% · 零售 '+dim(r.marks.tauRetail)+'%':'',
    Number.isFinite(r.costPerTest)?'单任务 $'+r.costPerTest.toFixed(2):'',r.duration
  ].filter(Boolean).map(esc).join(' · ');
  return `<section class="panel fa-box fa-list"><div class="fa-head"><h3>${esc(title)} · ${filtered.length} 条</h3>
    ${selectTask(cfg,raw?directTasks:cases)}</div>
    <p>${cfg.task.startsWith('run')?'仅列 '+cfg.level+'。'+esc(board.description):raw?'仅显示 '+cfg.level+'，沿用来源名次，名次可能不连续。':'按原表单列，任务成本和用时仅在来源公开时展示。'}</p>
    ${filtered.slice(0,cfg.limit).map(r=>`<div class="fa-taskline${emphasis(r,picks)}">
      <span>${r.rank?'#'+r.rank:'—'}</span><div><b>${r.url?external(r.url,esc(r.name)):esc(r.name)}</b>
      <small>${note(r)}</small></div><strong>${result(r,board.unit,n)}</strong></div>`).join('')||'<p>本期没有符合条件的记录。</p>'}
    ${more(cfg,filtered.length)}${sources(board)}</section>`;
}
function rawView(ctx,query){
  const {cfg,raw}=ctx,test=raw.find(t=>t.requested===cfg.task);
  return `<section class="fa-hero fa-compact"><div class="fa-meta"><span>ORIGINALS　/　原表核对</span>
    ${anchor(cfg,{tab:'levels'},'看同档榜 ↗')}</div>${pickers(ctx)}</section>
    ${levelsNav(cfg)}${original(ctx)}
    ${test.why?`<div class="panel fa-box">${selectTask(cfg,directTasks)}${warn(test.why)}</div>`:
      taskTable(ctx,test.name+(test.partial?' · 前 50 样本':''),test.board,test.items.filter(r=>r.level===cfg.level),query,true)}`;
}
function getTask(data,key,level){
  if(key==='tau'){
    const b=combined(data,service);
    return {board:b.board,why:b.why,items:b.ranked};
  }
  const board=data.boards?.[key],why=available(data,key);
  return {board,why,items:why?[]:key==='runSpire'?board.items.filter(r=>setting(r.name)===level):board.items};
}
function agentView(ctx,data,query){
  const {cfg,picks}=ctx;
  const [,name,detail]=cases.find(([key])=>key===cfg.task);
  const chosen=getTask(data,cfg.task,cfg.level);
  const body=cases.map(([key,title])=>{
    const {board,why,items}=getTask(data,key,cfg.level);
    const observed=picks.map(p=>items.filter(t=>identity(t)===identity(p)&&!/多模型路由/.test(t.note)));
    const runs=rows=>rows.map(t=>`<span>${result(t,board?.unit)}${t.agent?`<small>${esc(t.agent)} · ${setting(t.name)||'档位未标'}</small>`:''}</span>`).join('')||'缺测';
    return `<div><span>${anchor(cfg,{task:key},title,cfg.task===key)}<small>${esc(why||board?.date)}</small></span>
      <div>${runs(observed[0]||[])}</div><div>${runs(observed[1]||[])}</div>
      <span>${esc(why||board.tool||(key==='runSpire'?cfg.level:key==='terminalBench'?'工具随模型':'档位未披露'))}</span></div>`;
  }).join('');
  return `<section class="fa-hero fa-compact"><div class="fa-meta"><span>AGENT TASKS　/　任务实测</span>
    ${anchor(cfg,{tab:'raw',task:'effAgent'},'用户任务反馈 ↗')}</div>
    <h2>把模型和它用的工具分开看</h2>
    ${pickers(ctx)}</section>
    ${cfg.task==='runSpire'?levelsNav(cfg):''}
    <section class="panel fa-box"><div class="fa-head"><h3>同场任务记录</h3></div>
    <p>同工具终端固定为 Mini-SWE-agent，公开结果未列推理档位。终端系统成绩包含各自工具。不同评测的任务集、预算、工具和评分可能不同，不跨表相加。</p>
    <div class="fa-marks fa-direct"><div class="fa-th"><span>切换项目</span><span>A</span><span>B</span><span>条件</span></div>${body}</div>
    <p>${esc(detail)} 建议同时核对用时、费用与任务范围。模拟客服两项来自同一版本的 ReLE。</p>
    <details><summary>任务说明与原始链接</summary>${agentTasks.map(([key,title,note])=>
      `<p><b>${title}</b>　${esc(note)}</p>${sources(data.boards?.[key])}`).join('')}</details>
    </section>
    ${chosen.why?`<div class="fa-box panel">${selectTask(cfg,cases)}${warn(chosen.why)}</div>`:
      taskTable(ctx,name,chosen.board,chosen.items,query)}
    ${cfg.task==='tau'?sources(data.boards?.tauRetail):''}`;
}
function chineseView(ctx,data,query){
  const {cfg,picks}=ctx,board=combined(data,reading);
  const marks=picks.map(p=>board.ranked.find(r=>r.uid===identity(p)));
  return `<section class="fa-hero fa-compact"><div class="fa-meta"><span>CHINESE　/　中文能力</span>
    ${anchor(cfg,{tab:'raw',task:'effChinese'},'中文投票偏好 ↗')}</div>
    <h2>同一份中文试卷，六项分别看</h2>
    <p>ReLE 独立评测 · ${esc(board.board?.version||'等待更新')} · ${esc(board.board?.date)} · ${board.ranked.length} 款齐全</p>
    ${pickers(ctx)}
    <div class="fa-zh">${picks.map((p,i)=>`<div><b>${'AB'[i]}　${result(marks[i],'%')}</b>
      <span>${marks[i]?'#'+marks[i].rank+' · '+esc(marks[i].name):'六项成绩不全'}</span></div>`).join('')}</div>
    <div class="fa-foot">未注明推理档位。只核对同厂商同版本，旧版本不代填。<div class="fa-directions">${board.ranked.length?'<button data-fa-jump>看中文排名 ↓</button>':''}${anchor(cfg,{tab:'history'},'看逐月回测 ↗')}</div></div>
    </section>
    ${board.why?warn(board.why):''}
    ${exam(cfg)}
    <section class="panel fa-box"><h3>依据与分项原表</h3>
      <p>中文指令遵从、阅读理解、信息抽取、成语理解、汉字字形、诗词匹配各占六分之一。选项覆盖有限，未充分测试长篇写作、方言与开放式对话。综合分由本站计算。</p>
      <div class="fa-links">${reading.map(([k,title])=>external(data.boards?.[k]?.url,title+' ↗')).join('')}</div>
      ${sources(board.board)}
    </section>
    ${!board.why?fullTable(ctx,board,reading,query,true):''}`;
}

export function renderFair(data,state){
  const cfg=state.index;
  const ctx=cfg.tab==='history'?{cfg}:choose(data,cfg);
  const tabsBar=`<nav class="fa-tabs" aria-label="AI 评测项目">${Object.entries(tabs).map(([tab,name])=>
    anchor(ctx.cfg,{tab,task:cfg.tab===tab?cfg.task:''},name,cfg.tab===tab)).join('')}</nav>`;
  const body=cfg.tab==='levels'?levelsView(ctx,data,state.query):cfg.tab==='raw'?rawView(ctx,state.query):
    cfg.tab==='agents'?agentView(ctx,data,state.query):cfg.tab==='chinese'?chineseView(ctx,data,state.query):historyView(checkPanels(data));
  return `<div class="fa">${tabsBar}${ctx.replaced?warn('原链接的型号已不可用，已显示其他可选型号'):''}${body}</div>`;
}
export function fairExport(data,cfg){
  if(cfg.tab==='history')return {...fairAudit,live:checkPanels(data),asOf:data.date};
  const zh=cfg.tab==='chinese',parts=zh?reading:cfg.mode==='wide'?expanded:panel;
  const {board,ranked}=zh?combined(data,parts):levelBoard(data,cfg.level,parts);
  if(!ranked.length)return null;
  return {title:zh?'中文能力六项':cfg.level+' 同档比较',date:board.date,version:board.version,
    method:'各项等权，全部有分才入榜。'+(zh?'准确率均值，档位未标。':'相对评级，同名档位不保证相同预算。without 依次为去掉该项的名次。'),
    parts:parts.map(([key,label])=>({key,label})),source:board.source,release:board.url,
    data:zh?parts.map(([k])=>data.boards[k].url):[board.dataUrl],ranked};
}
export function initFair({main,state,render,notify}){
  initExam({main,state,notify});
  const isActive=()=>state.view==='airank'&&state.index.edition==='fair';
  const select=k=>main.querySelector('[data-fa-select="'+k+'"]');
  main.addEventListener('change',e=>{
    const key=e.target.dataset.faSelect;
    if(!isActive()||!['left','right','task'].includes(key))return;
    const cfg=state.index;
    if(key==='task')cfg.task=safeTask(cfg.tab,e.target.value);
    else{
      const other=key==='left'?'right':'left';
      const was=select(key).querySelector('option[selected]')?.value;
      cfg[key]=e.target.value;
      cfg[other]=select(other)?.value===cfg[key]?was:select(other)?.value;
    }
    cfg.limit=15;
    history.replaceState(null,'',url(cfg));
    render();
    select(key)?.focus({preventScroll:true});
  });
  main.addEventListener('click',e=>{
    if(!isActive())return;
    if(e.target.closest('[data-fa-jump]')){
      const list=main.querySelector('.fa-list');
      if(list){list.tabIndex=-1;list.focus({preventScroll:true});list.scrollIntoView({block:'start'})}
      return;
    }
    if(e.target.closest('[data-fa-more]')){
      const expanded=[...main.querySelectorAll('.fa details')].map(d=>d.open);
      state.index.limit+=15;
      render();
      main.querySelectorAll('.fa details').forEach((d,i)=>{if(expanded[i])d.open=true});
    }
    if(!e.target.closest('[data-fa-export]'))return;
    try{
      const report=fairExport(state.data.airank,state.index);
      if(!report)return notify('当前无完整成绩可导出');
      saveFile('infodiff-'+state.index.tab+'-'+(report.date||report.head.slice(0,8))+'.json',JSON.stringify(report,null,2));
    }catch{notify('无法导出，请检查浏览器下载设置')}
  });
}
