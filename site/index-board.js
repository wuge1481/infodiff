import {esc,icon,external,matches} from './ui.js?v=32';
import {saveFile} from './reader-store.js?v=32';
import {trendLink} from './trend-data.js?v=32';
import {currentIndex,indexExport,faceOff,ballots} from './consensus.js?v=32';

const views={list:'总榜',watch:'观察名单',compare:'两两对比',method:'评分方法'};
const shortcuts={fresh:'新上架',usage:'Token 用量',arcPrize:'抽象推理',simpleBench:'常识推理',mathArena:'数学竞赛',terminalBench:'终端任务',eqBench:'情境对话',arenaChinese:'中文对话'};
const route=id=>id==='list'?'#airank':'#airank/'+id;
const pairLink=(a,b)=>'#airank/compare/'+encodeURIComponent(a.id)+'/'+encodeURIComponent(b.id);
const rawLink=(key,name)=>'#benchmarks/'+encodeURIComponent(key)+(name?'/'+encodeURIComponent(name):'');
const raw=(r,s)=>r.results.has(s.key)?esc(r.results.get(s.key).score)+(s.unit||''):'—';
const spread=r=>r.best===r.worst?'第 '+r.best+' 名':r.best+'–'+r.worst+' 名';
const quote=r=>r.quote?`$${esc(r.quote.priceIn)} / $${esc(r.quote.priceOut)}${r.quote.tieredPrice?' 起':''}`:'—';
const menu=(key,title,values,selected)=>`<select aria-label="${title}" data-index-select="${key}">${values.map(([id,name])=>
  `<option value="${esc(id)}"${selected===id?' selected':''}>${esc(name)}</option>`).join('')}</select>`;

function indexState(parts=[]) {
  let left='',right='';
  try {
    left=decodeURIComponent(parts[1]||'').slice(0,290);
    right=decodeURIComponent(parts[2]||'').slice(0,290);
  } catch { /* 无效分享链接使用当前榜前两项 */ }
  return {view:Object.hasOwn(views,parts[0])?parts[0]:'list',filter:'all',limit:15,left,right};
}

function cover({asOf,ranked,sources}) {
  const art=Array.from({length:22},(_,n)=>{
    const d=n*8;
    return `<path d="M -5 ${150+d} Q 92 ${60+d} 193 ${167-d/3} T 379 ${154+d/3} T 595 ${19+d}" />`;
  }).join('');
  return `<header class="ix-cover">
    <div class="ix-title"><div class="ix-eyebrow">INFODIFF　/　AI INDEX　${esc(asOf)}</div>
    <h1>信息差 AI 总榜</h1>
    <p>${ranked.length} 个入榜模型 · ${sources.filter(s=>!s.reason).length} 个计分来源</p>
    <a href="#airank/method">同场成绩如何计算 ${icon('right',15)}</a>
    <a href="#trends/archive" class="ix-years">历年原榜 · 2023 起 ${icon('right',15)}</a></div>
    <svg aria-hidden="true" viewBox="0 0 580 260" preserveAspectRatio="xMidYMid slice"><g fill="none" stroke="currentColor" stroke-width="0.95">${art}</g></svg>
    <div class="ix-leaders">${ranked.length?ranked.slice(0,3).map(r=>
      `<a href="${esc(pairLink(r,ranked.find(s=>s!==r)))}" aria-label="${esc(r.name)}，第 ${r.rank} 名，${r.score.toFixed(1)} 分，查看对比">
       <em>${String(r.rank).padStart(2,'0')}</em><strong>${esc(r.name)}</strong><b>${r.score.toFixed(1)}</b>${icon('right',15)}</a>`).join(''):
       '本期共同评测不足，暂不发布名次。可查看原榜与来源状态。'}</div>
  </header>`;
}
function sourceCells(r,sources) {
  return `<div class="ix-cells">${sources.map(s=>{
    const value=r.results.get(s.key);
    const absent=s.reason||(r.repeated.has(s.key)?'配置不唯一':'未匹配');
    const rank=Number.isInteger(value?.rank)?`原榜 #${value.rank}`:'原榜无名次';
    const omitted=r.without?.[s.key];
    const content=`<span>${esc(s.label)}</span><strong>${raw(r,s)}</strong><small>${esc(value?rank:absent)}</small>${omitted?`<small>移除此来源后 #${omitted}</small>`:''}`;
    return s.board?.items?.length?`<a href="${rawLink(s.key,value?.row.name)}">${content}</a>`:`<div>${content}</div>`;
  }).join('')}</div>`;
}
function row(r,index,watch) {
  const why=r.primary<2?'综合来源不足 2 个':r.count<3?'总来源不足 3 个':'可比较的对手不足';
  const other=index.ranked.find(t=>t!==r&&r.pairs?.has(t.id));
  return `<details class="ix-model">
    <summary class="ix-grid">
      <span class="ix-rank">${watch?'—':r.rank}</span>
      <span class="ix-who"><strong>${esc(r.name)}</strong><small>${esc(r.company)}${r.open===true?' · 开放权重':''}</small></span>
      ${watch?`<span class="ix-why">${why}</span>`:
        `<span class="ix-score"><b>${r.score.toFixed(1)}</b><span><i style="width:${r.score.toFixed(1)}%"></i></span></span>`}
      <span class="ix-dots" title="已匹配 ${r.count} 个计分来源">${ballots.map(b=>
        `<i aria-hidden="true" class="${r.results.has(b.key)?'yes':'no'}" title="${esc(b.label)}"></i>`).join('')}<b>${r.count}/6</b></span>
      <span class="ix-range">${watch?esc(r.listed||'—'):spread(r)}</span>
      ${icon('down',15)}
    </summary>
    <div class="ix-expand">
      <p>${watch?why+'。等待更多可核实的同版本成绩。':
        `与 ${r.pairs.size} 个模型有至少两项共同评测。固定这批对手，逐个移除来源重算，名次范围为${spread(r)}。`}</p>
      ${sourceCells(r,index.sources)}
      <div class="ix-bottom"><small>每百万 Token 输入 / 输出估价　${quote(r)}${r.listed?'　·　上架 '+esc(r.listed):''}</small>
      <a href="${esc(trendLink({a:r.id,mode:watch?'score':'rank',metric:watch?[...r.results.keys()][0]:''}))}">历史走势 ${icon('right',14)}</a>
      ${!watch&&other?`<a href="${esc(pairLink(r,other))}">与其他模型对比 ${icon('right',14)}</a>`:''}</div>
    </div></details>`;
}
function list(index,state,cfg,empty) {
  const watch=cfg.view==='watch';
  const visible=watch?index.watch:index.ranked;
  const filters=[['all','全部模型'],['open','开放权重'],['cn','中国机构'],watch?['recent','近期上架']:['complete','六源齐全']];
  const found=r=>matches(state.query,r.name,r.company,r.country,r.id,r.open===true?'开放权重 开源':'');
  const more=state.query&&cfg.filter==='all'?(watch?index.ranked:index.watch).filter(found):[];
  const rows=visible.filter(r=>found(r)&&
    ({open:r.open===true,cn:r.country==='中国',complete:r.count===6,recent:!!r.listed,all:true})[cfg.filter]);
  const hint=watch?'尚未满足总榜门槛的型号。未匹配的成绩留空，日期为 OpenRouter 上架日。':
    '展开模型核对原分。名次范围表示逐个移除来源后的变化。筛选不重排。';
  return `<section class="ix-list panel">
    <div class="ix-toolbar"><h2>${watch?'观察名单':'综合排名'} <small>${rows.length} / ${visible.length}</small></h2>
      ${menu('filter','筛选模型',filters,cfg.filter)}</div>
    <p class="ix-hint">${hint}</p>
    ${rows.length?`<div class="ix-grid ix-head" aria-hidden="true"><span>名次</span><span>模型 / 机构</span>
      <span>${watch?'待补充':'本站得分'}</span><span>计分来源</span><span>${watch?'上架日':'名次范围'}</span></div>
      ${rows.slice(0,cfg.limit).map(r=>row(r,index,watch)).join('')}
      ${rows.length>cfg.limit?`<button type="button" data-index-more>再看 ${Math.min(rows.length-cfg.limit,15)} 个模型 ${icon('down',15)}</button>`:''}`:
      more.length?'':empty(state.query||cfg.filter!=='all'?'当前筛选没有匹配的模型':'本期没有符合条件的型号')}
    ${more.length?`<div class="ix-toolbar"><h2>${watch?'总榜':'观察名单'}中匹配 ${more.length} 项</h2></div>
      ${more.slice(0,cfg.limit).map(r=>row(r,index,!watch)).join('')}
      ${more.length>cfg.limit&&rows.length<=cfg.limit?'<button type="button" data-index-more>查看更多匹配</button>':''}`:
      !watch&&index.watch.length?`<div class="ix-foot">没看到某个新型号？<a href="#airank/watch">查看 ${index.watch.length} 个待评型号 ${icon('right',14)}</a></div>`:''}
  </section>`;
}

function compare(index,cfg) {
  const ranked=index.ranked;
  if(!ranked.length)return '<p class="panel block">可比样本不足，暂时无法配对。</p>';
  const left=ranked.find(r=>r.id===cfg.left)||ranked[0];
  const right=ranked.find(r=>r.id===cfg.right&&r!==left)||ranked.find(r=>r!==left);
  const {rows,wins}=faceOff(left,right);
  const options=ranked.map(r=>[r.id,'#'+r.rank+' '+r.name]);
  return `<section class="ix-duel panel">
    <div class="ix-bottom"><h2>共同评测对比</h2><button type="button" data-copy-pair="${esc(pairLink(left,right))}">${icon('copy',16)} 复制对比链接</button></div>
    <p class="ix-hint"><a href="${esc(trendLink({a:left.id,b:right.id,mode:'compare'}))}">对照历史走势与价格 ↗</a>　选两个模型对照原始成绩。分享链接会使用打开时的最新数据。</p>
    ${(cfg.left&&cfg.left!==left.id)||(cfg.right&&cfg.right!==right.id)?'<p class="warn">原链接中有型号本期无法配对，已换为下方所示模型。</p>':''}
    <div class="ix-pair"><label>模型 A ${menu('left','模型 A',options,left.id)}</label>
      <label>模型 B ${menu('right','模型 B',options.filter(([k])=>k!==left.id),right.id)}</label></div>
    <div class="ix-outcome"><strong>${wins[0]}</strong><span>${rows.length} 项共同成绩 · 平分各计半票</span><strong>${wins[1]}</strong></div>
    <div class="ix-duelbar" aria-hidden="true"><span style="width:${rows.length?100*wins[0]/rows.length:50}%"></span></div>
    ${rows.length<2?'<p class="warn">共同成绩少于两项，这一对不计入总榜。</p>':''}
    ${index.sources.map(s=>{
      const a=left.results.get(s.key)?.score,b=right.results.get(s.key)?.score;
      return `<div class="ix-result"><span>${a>b?'领先 · ':''}${raw(left,s)}</span>
        ${s.board?.items?.length?`<a href="${rawLink(s.key)}">${esc(s.label)} ↗</a>`:esc(s.label)}
        <span>${raw(right,s)}${a<b?' · 领先':''}</span></div>`;
    }).join('')}
    <div class="ix-result"><span>${quote(left)}</span><span>输入 / 输出估价</span><span>${quote(right)}</span></div>
    <p class="ix-hint">横线表示没有可计入的成绩或报价。每百万 Token 的美元估价仅供参考。各来源量纲不同，只比较同一行。</p>
  </section>`;
}
function methodology(index) {
  return `<section class="ix-method panel"><h2>六个来源，一套公开规则</h2>
    <ol>
      <li>至少 3 个计分来源，其中至少 2 个来自 BenchLM、Epoch ECI、Artificial Analysis。后者经 OpenRouter 收录。其余三项分别考查专业任务、常识推理和抽象推理。</li>
      <li>优先按精确路由 ID 核对。缺少 ID 时匹配唯一的厂商与完整型号。未注明厂商的 ARC 只认全局唯一的完整型号。不同推理档、日期后缀不强行合并。</li>
      <li>两两比较时，只用双方共有的评测，每项等权，领先得 1 票，持平得半票，落后得 0 票。至少两项共同评测才计入。每个模型至少能与其他模型的三分之二比较，且不少于两个对手，迭代剔除覆盖不足者。</li>
      <li>每对取所得票数占比，再对所有可比对手等权平均并乘以 100。保留一位小数，同分并列。例如赢两项、平一项、输一项，对这名对手的得分为 62.5。</li>
      <li>相对快照日，沿用、缺少可核日期或超过 45 天的来源不计分。无榜单日期时参考采集时间。固定入榜样本和可比对手，逐次移除一个来源重算的名次范围只反映敏感度。</li>
    </ol>
    <p>这是信息差按公开成绩计算的相对排名。不同来源可能共用测试题，原榜覆盖、区间和版本差异会影响结果。用量、价格、偏好投票、AI 解读和工具配置不同的终端任务不参与计分。</p>
    <div class="ix-sources">${index.sources.map(s=>`<div><strong>${esc(s.label)}</strong><span>${esc(s.reason||'入榜匹配 '+s.used+' 项')}</span>
      <small>${s.fetchedOnly?'采集':'来源'} ${esc(s.date||'无日期')}</small>
      ${s.board?.url?external(s.board.url,'原站 ↗'):''}</div>`).join('')}</div>
    <p>${external('https://github.com/wuge1481/infodiff/blob/main/site/consensus.js','查看算法源码 ↗')}　${external('https://github.com/wuge1481/infodiff/blob/main/docs/MODELS.md','完整说明 ↗')}</p>
  </section>`;
}
function renderIndex(data,state,empty) {
  const index=currentIndex(data),cfg=state.index||indexState();
  const v=cfg.view;
  const quick=Object.entries(shortcuts).filter(([key])=>data.boards?.[key]?.items?.length);
  return `<div class="ix${v==='list'?'':' ix-subpage'}">${cover(index)}
    <nav class="ix-tabs" aria-label="总榜视图">${Object.entries(views).map(([id,title])=>
       `<a href="${route(id)}" ${v===id?'aria-current="page"':''}>${title}${id==='watch'?`<small>${index.watch.length}</small>`:''}</a>`).join('')}</nav>
    ${data.stale?'<p class="warn">当前整体沿用旧数据，暂停排名。可查看原始榜单。</p>':
      index.sources.some(s=>s.reason)?'<p class="warn">有不符合时效或数据要求的来源，已暂停计入。<a href="#airank/method">核查来源</a></p>':''}
    ${v==='method'?methodology(index):v==='compare'?compare(index,cfg):
      `<div class="ix-columns">${list(index,state,cfg,empty)}
        <aside>${quick.length?`<section class="ix-links panel"><h2>专项与动态</h2>
          ${quick.map(([k,name])=>`<a href="${rawLink(k)}"><span>${name}<small>${esc(data.boards[k].source||'')}${data.boards[k].stale?' · 沿用':''}</small></span>${icon('right',15)}</a>`).join('')}</section>`:''}
        <section class="ix-brief panel"><h2>读懂分数</h2><p>先按共同评测两两比较，再平均得票占比。缺项留空，报价、用量和 AI 解读均不参与排名。</p><a href="#airank/method">查看规则与数据来源 ↗</a></section></aside>
      </div>`}
    ${index.ranked.length?`<div class="ix-export"><button type="button" data-index-export>${icon('copy',16)} 下载本期总榜</button><small>JSON · 全部 ${index.ranked.length} 个入榜模型、计分依据和名次变化范围</small></div>`:''}
    <p class="ix-credit">信息差 AI 总榜 v1 · 公开评测再计算 · ${external('https://benchlm.ai/','Data from BenchLM.ai')} (${external('https://creativecommons.org/licenses/by-nc/4.0/','CC BY-NC 4.0')}) · ${external('https://www.vals.ai/benchmarks/vals_index','Vals AI')} (${external('https://creativecommons.org/licenses/by/4.0/','CC BY 4.0')})</p>
  </div>`;
}
function initIndex({main,state,render,notify}) {
  main.addEventListener('change',e=>{
    const key=e.target.dataset.indexSelect;
    if(!key||state.view!=='airank')return;
    const cfg=state.index;
    if(key==='filter') {
      cfg.filter=e.target.value;
      cfg.limit=15;
    } else {
      const [left,right]=[...main.querySelectorAll('.ix-pair select')].map(el=>el.value);
      cfg.left=left;
      cfg.right=right===left?'':right;
    }
    render();
    if(cfg.view==='compare') {
      const [a,b]=[...main.querySelectorAll('.ix-pair select')].map(el=>el.value);
      history.replaceState(null,'',pairLink({id:a},{id:b}));
    }
    main.querySelector('[data-index-select="'+CSS.escape(key)+'"]')?.focus({preventScroll:true});
  });
  main.addEventListener('click',async e=>{
    if(e.target.closest('[data-index-export]')){
      const output=indexExport(currentIndex(state.data.airank));
      try { saveFile('infodiff-ai-'+output.date+'.json',JSON.stringify(output,null,2)); }
      catch { notify('当前浏览器无法下载，请用系统浏览器打开'); }
      return;
    }
    const button=e.target.closest('[data-copy-pair]');
    if(button){
      const url=new URL(button.dataset.copyPair,location.href);
      history.replaceState(null,'',url.hash);
      try { await navigator.clipboard.writeText(url.href); notify('对比链接已复制'); }
      catch { notify('已更新地址栏，可复制当前网址'); }
      return;
    }
    if(!e.target.closest('[data-index-more]'))return;
    const cfg=state.index;
    cfg.limit+=15;
    render();
    main.querySelectorAll('.ix-model summary')[cfg.limit-15]?.focus({preventScroll:true});
  });
}

export {indexState,renderIndex,initIndex};
