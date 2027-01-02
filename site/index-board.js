import {esc,icon,external,matches,prefs} from './ui.js?v=55';
import {saveFile} from './reader-store.js?v=55';
import {trendLink,sourceURL,labelTime} from './trend-data.js?v=55';
import {currentIndex,indexExport,faceOff,ballots} from './consensus.js?v=55';

import {currentV2,snapshotExport,tierWidth} from './consensus-v2.js?v=55';

import {commonPanel,exportCommon} from './comparable.js?v=55';
import {commonView,summary,pairCheck,panelURL} from './compare-board.js?v=55';
import {classicData,classicCommit,classicDigest,originalSources} from './ai-classic.js?v=55';
import {profiles,currentV3} from './consensus-v3.js?v=55';
import {initExperience,renderExperience} from './experience-board.js?v=55';
import {fairState,renderFair,initFair} from './fair-board.js?v=55';
import {initValue,renderValue} from './ai-value.js?v=55';

const views={list:'总榜',common:'同源对照',watch:'观察名单',compare:'两两对比',preference:'人类偏好',method:'评分方法'};
const shortcuts={fresh:'新上架',usage:'Token 用量',arcPrize:'抽象推理',simpleBench:'常识推理',mathArena:'数学竞赛',terminalBench:'终端任务',eqBench:'情境对话',arenaChinese:'中文对话'};
const arenas={arenaText:'文本综合',arenaChinese:'中文对话',arenaWebdev:'网页开发'};
const route=(id,cfg)=>'#airank/'+(cfg.edition==='v2'?'v2'+(id==='list'?'':'/'+id):id==='list'?'v1':id);
const pairLink=(a,b,cfg)=>route('compare',cfg)+'/'+encodeURIComponent(a.id)+'/'+encodeURIComponent(b.id);
const signed=z=>Math.abs(z)<.0005?'0.000':(z>0?'+':'')+z.toFixed(3);
const scoreText=r=>r.tier?signed(r.score):r.score.toFixed(1);
function editions(cfg) {
  return `<nav class="ix-switch" aria-label="总榜算法">${[['v2','标准分'],['v1','得票率']].map(([edition,name])=>{
    const next={...cfg,edition};
    const url=cfg.view==='common'&&edition==='v2'?panelURL(/^[a-zA-Z,]{1,120}$/.test(cfg.selection)?cfg.selection.split(','):[]):
      cfg.view==='compare'&&cfg.left&&cfg.right?pairLink({id:cfg.left},{id:cfg.right},next):
      route(cfg.view==='common'?'list':cfg.view,next)+(cfg.view==='preference'?'/'+cfg.arena:'');
    return `<a href="${esc(url)}" data-index-edition="${edition}" ${cfg.edition===edition?'aria-current="true"':''}><b>${edition}</b> ${name}</a>`;
  }).join('')}</nav>`;
}
const rawLink=(key,name)=>'#benchmarks/'+encodeURIComponent(key)+(name?'/'+encodeURIComponent(name):'');
const raw=(r,s)=>r.results.has(s.key)?esc(r.results.get(s.key).score)+(s.unit||''):'—';
const spread=r=>r.best===r.worst?'第 '+r.best+' 名':r.best+'–'+r.worst+' 名';
const quote=r=>r.quote?`$${esc(r.quote.priceIn)} / $${esc(r.quote.priceOut)}${r.quote.tieredPrice?' 起':''}`:'—';
const menu=(key,title,values,selected)=>`<select aria-label="${title}" data-index-select="${key}">${values.map(([id,name])=>
  `<option value="${esc(id)}"${selected===id?' selected':''}>${esc(name)}</option>`).join('')}</select>`;

function indexState(parts=[]) {
  // 旧的 /compare、/watch、/method 和 /list 书签始终按 v1 解读。
  if(!parts[0]){
    const saved=prefs.get('ai-edition');
    parts=['v1','v2','v2/classic','v2/original','v3','value','fair'].includes(saved)?saved.split('/'):['fair'];
  }
  const explicit=['v1','v2','v3','value','fair'].includes(parts[0]);
  const edition=explicit?parts[0]:'v1';
  if(explicit)parts=parts.slice(1);
  if(edition==='fair')return fairState(parts);
  if(edition==='v3'||edition==='value')return {edition,view:'list',limit:15,
    profile:Object.hasOwn(profiles,parts[0])?parts[0]:'general'};
  const variant=edition==='v2'&&['original','classic'].includes(parts[0])?parts[0]:'';
  if(variant)parts=parts.slice(1);
  const arena=Object.hasOwn(arenas,parts[1])?parts[1]:'arenaText';
  let left='',right='';
  try {
    left=decodeURIComponent(parts[1]||'').slice(0,290);
    right=decodeURIComponent(parts[2]||'').slice(0,290);
  } catch { /* 无效分享链接使用当前榜前两项 */ }
  const common=edition==='v2'&&parts[0]==='common';
  const view=edition==='v2'&&!variant&&parts[0]==='previous'?'previous':
    Object.hasOwn(views,parts[0])&&(parts[0]!=='common'||common)?parts[0]:'list';
  return {edition,variant,arena,view,filter:'all',limit:15,left,right,...(common?{selection:left}:{})};
}

function cover({asOf,ranked,sources},cfg,panel) {
  if(panel){ranked=panel.items;sources=sources.filter(s=>panel.keys.includes(s.key));}
  const art=Array.from({length:22},(_,n)=>{
    const d=n*8;
    return `<path d="M -5 ${150+d} Q 92 ${60+d} 193 ${167-d/3} T 379 ${154+d/3} T 595 ${19+d}" />`;
  }).join('');
  return `<header class="ix-cover">
    <div class="ix-title"><div class="ix-eyebrow">AI INDEX　/　${cfg.edition.toUpperCase()}　·　${esc(asOf)}</div>
    <h1>${panel?'同源对照':cfg.view==='preference'?'人类偏好榜':'信息差 AI 总榜'}</h1>
    ${editions(cfg)}
    <p>${cfg.view==='preference'?'LMArena 独立赛道 · 切换总榜算法不改变偏好名次':`${ranked.length} 个入榜模型 · ${sources.filter(s=>!s.reason).length} 个计分来源${cfg.edition==='v2'&&ranked[2]?.tier===1?' · 前三同档':''}`}</p>
    <a href="${route('method',cfg)}">${cfg.edition==='v2'?'标准分与分档规则':'同场成绩如何计算'} ${icon('right',15)}</a>
    <a href="#trends/archive" class="ix-years">历年原榜 · 2023 起 ${icon('right',15)}</a></div>
    <svg aria-hidden="true" viewBox="0 0 580 260" preserveAspectRatio="xMidYMid slice"><g fill="none" stroke="currentColor" stroke-width="0.95">${art}</g></svg>
    <div class="ix-leaders">${ranked.length?ranked.slice(0,3).map(r=>
      `<a href="${esc(pairLink(r,ranked.find(s=>s!==r),cfg))}" aria-label="${esc(r.name)}，第 ${r.rank} 名，${scoreText(r)} 分，查看对比">
       <em>${String(r.rank).padStart(2,'0')}</em><strong>${esc(r.name)}</strong><b>${scoreText(r)}</b>${icon('right',15)}</a>`).join(''):
       '本期共同评测不足，暂不发布名次。可查看原榜与来源状态。'}</div>
  </header>`;
}
function missingLabel(s,r) {
  const normalize=t=>String(t||'').normalize('NFKC').toLowerCase().replace(/[\s_‐‑–—-]/g,'');
  const wanted=normalize(r.name);
  const related=s.board?.items?.some(item=>{
    const name=normalize(item?.name);
    return name===wanted||name.startsWith(wanted+'(')||name.startsWith(wanted+'[');
  });
  return related?'有近名项，配置未核准':'本期未找到同版成绩';
}

function sourceCells(r,sources) {
  return `<div class="ix-cells">${sources.map(s=>{
    const value=r.results.get(s.key);
    const absent=s.reason||(r.repeated.has(s.key)?'配置不唯一':missingLabel(s,r));
    const rank=Number.isInteger(value?.rank)?`原榜 #${value.rank}`:'原榜无名次';
    const omitted=r.without?.[s.key];
    const z=r.standard?.[s.key];
    const content=`<span>${esc(s.label)}</span><strong>${raw(r,s)}</strong><small>${esc(value?rank:absent)}</small>${Number.isFinite(z)?`<small>标准分 ${signed(z)}</small>`:value&&s.reason?`<small>${esc(s.reason)}</small>`:''}${omitted?`<small>移除此来源后 #${omitted}</small>`:''}`;
    return s.board?.items?.length?`<a href="${rawLink(s.key,value?.row.name)}">${content}</a>`:`<div>${content}</div>`;
  }).join('')}</div>`;
}
function row(r,index,watch,cfg) {
  const v2=cfg.edition==='v2',min=v2?4:3;
  const why=v2&&r.count<3?'有效成绩不足 4 项':r.primary<2?'综合来源不足 2 个':r.count<min?'总来源不足 '+min+' 个':v2&&r.v1?'同榜样本不足':'可比较的对手不足';
  const other=index.ranked.find(t=>t!==r&&r.pairs?.has(t.id));
  return `<details class="ix-model">
    <summary class="ix-grid">
      <span class="ix-rank">${watch?'—':r.rank}</span>
      <span class="ix-who"><strong>${esc(r.name)}</strong><small>${esc(r.company)}${r.open===true?' · 开放权重':''}${v2&&r.v1?` · v1 第 ${r.v1} 名`:''}</small></span>
      ${watch?`<span class="ix-why">${why}</span>`:
        v2?`<span class="ix-score"><b>${scoreText(r)}</b><small>第 ${r.tier} 档</small></span>`:
        `<span class="ix-score"><b>${scoreText(r)}</b><span><i style="width:${scoreText(r)}%"></i></span></span>`}
      <span class="ix-dots" title="已匹配 ${r.count} 个计分来源">${index.sources.map(b=>
        `<i aria-hidden="true" class="${(r.keys?r.keys.includes(b.key):r.results.has(b.key))?'yes':'no'}" title="${esc(b.label)}"></i>`).join('')}<b>${r.count}/6${v2?' 源':''}</b></span>
      <span class="ix-range">${watch?esc(r.listed||'—'):spread(r)}</span>
      ${icon('down',15)}
    </summary>
    <div class="ix-expand">
      <p>${watch?why+'。等待更多可核实的同版本成绩。':
        v2?`第 ${r.tier} 档 · ${r.count} 项标准分等权平均。固定本期样本，逐个移除来源后的范围为${spread(r)}。同日 v1 得票率 ${r.previous.toFixed(1)}%。`:
        `与 ${r.pairs.size} 个模型有至少两项共同评测。固定这批对手，逐个移除来源重算，名次范围为${spread(r)}。`}</p>
      ${sourceCells(r,index.sources)}
      <div class="ix-bottom"><small>每百万 Token 输入 / 输出估价　${quote(r)}${r.listed?'　·　上架 '+esc(r.listed):''}</small>
      <a href="${esc(trendLink({a:r.id,mode:watch?'score':'rank',metric:watch?[...r.results.keys()][0]:v2?'v2':'index'}))}">历史走势 ${icon('right',14)}</a>
      ${!watch&&other?`<a href="${esc(pairLink(r,other,cfg))}">与其他模型对比 ${icon('right',14)}</a>`:''}</div>
    </div></details>`;
}
function list(index,state,cfg,empty) {
  const watch=cfg.view==='watch';
  const visible=watch?index.watch:index.ranked;
  const available=index.sources.filter(s=>!s.reason).length;
  const filters=[['all','全部模型'],['open','开放权重'],['cn','中国机构'],watch?['recent','近期上架']:['complete',available===6?'六源齐全':`本期 ${available} 源齐全`]];
  const found=r=>matches(state.query,r.name,r.company,r.country,r.id,r.open===true?'开放权重 开源':'');
  const more=state.query&&cfg.filter==='all'?(watch?index.ranked:index.watch).filter(found):[];
  const rows=visible.filter(r=>found(r)&&
    ({open:r.open===true,cn:r.country==='中国',complete:r.count===available,recent:!!r.listed,all:true})[cfg.filter]);
  const hint=watch?'尚未满足总榜门槛的型号。未匹配的成绩留空，日期为 OpenRouter 上架日。':
    cfg.edition==='v2'?'0 代表各项参照均值。名次按未舍入得分排，近分同档。展开可核对原分和移除单项后的名次。':
    '展开模型核对原分。名次范围表示逐个移除来源后的变化。筛选不重排。';
  return `<section class="ix-list panel">
    <div class="ix-toolbar"><h2>${watch?'观察名单':'综合排名'} <small>${rows.length} / ${visible.length}</small></h2>
      ${menu('filter','筛选模型',filters,cfg.filter)}</div>
    <p class="ix-hint">${hint}</p>
    ${rows.length?`<div class="ix-grid ix-head" aria-hidden="true"><span>名次</span><span>模型 / 机构</span>
      <span>${watch?'待补充':cfg.edition==='v2'?'标准分 / 档':'本站得分'}</span><span>计分来源</span><span>${watch?'上架日':'名次范围'}</span></div>
      ${rows.slice(0,cfg.limit).map(r=>row(r,index,watch,cfg)).join('')}
      ${rows.length>cfg.limit?`<button type="button" data-index-more>再看 ${Math.min(rows.length-cfg.limit,15)} 个模型 ${icon('down',15)}</button>`:''}`:
      more.length?'':empty(state.query||cfg.filter!=='all'?'当前筛选没有匹配的模型':'本期没有符合条件的型号')}
    ${more.length?`<div class="ix-toolbar"><h2>${watch?'总榜':'观察名单'}中匹配 ${more.length} 项</h2></div>
      ${more.slice(0,cfg.limit).map(r=>row(r,index,!watch,cfg)).join('')}
      ${more.length>cfg.limit&&rows.length<=cfg.limit?'<button type="button" data-index-more>查看更多匹配</button>':''}`:
      !watch&&index.watch.length?`<div class="ix-foot">没看到某个新型号？<a href="${route('watch',cfg)}">查看 ${index.watch.length} 个待评型号 ${icon('right',14)}</a></div>`:''}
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
    <div class="ix-bottom"><h2>共同评测对比</h2><button type="button" data-copy-pair="${esc(pairLink(left,right,cfg))}">${icon('copy',16)} 复制对比链接</button></div>
    <p class="ix-hint"><a href="${esc(trendLink({a:left.id,b:right.id,mode:'compare',metric:cfg.edition==='v2'?'v2':'index'}))}">对照历史走势与价格 ↗</a>　选两个模型对照原始成绩。${cfg.variant==='classic'?'分享链接固定在 2026-12-28。':'分享链接会使用打开时的最新数据。'}</p>
    ${(cfg.left&&cfg.left!==left.id)||(cfg.right&&cfg.right!==right.id)?'<p class="warn">原链接中有型号本期无法配对，已换为下方所示模型。</p>':''}
    <div class="ix-pair"><label>模型 A ${menu('left','模型 A',options,left.id)}</label>
      <label>模型 B ${menu('right','模型 B',options.filter(([k])=>k!==left.id),right.id)}</label></div>
    ${cfg.edition==='v2'?`<div class="ix-result ix-totals"><strong>${scoreText(left)} · 第 ${left.tier} 档</strong><span>v2 标准分</span><strong>${scoreText(right)} · 第 ${right.tier} 档</strong></div>
    <div class="ix-result"><span>#${left.v1} · ${left.previous.toFixed(1)}%</span><span>v1 得票率</span><span>#${right.v1} · ${right.previous.toFixed(1)}%</span></div><p class="ix-hint">下面的票数只反映两者的直接交手，v2 依据各自全部有效成绩排名。</p>`:''}
    ${cfg.edition==='v2'?pairCheck(left,right):''}
    <div class="ix-outcome"><strong>${wins[0]}</strong><span>${rows.length} 项共同成绩 · 平分各计半票</span><strong>${wins[1]}</strong></div>
    <div class="ix-duelbar" aria-hidden="true"><span style="width:${rows.length?100*wins[0]/rows.length:50}%"></span></div>
    ${cfg.edition==='v1'&&rows.length<2?'<p class="warn">共同成绩少于两项，这一对不计入总榜。</p>':''}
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
function preferences(data,state,cfg,empty) {
  const b=data.boards?.[cfg.arena]||{};
  const rows=(b.items||[]).filter(r=>matches(state.query,r.name,r.company,r.country));
  return `<section class="ix-pref panel">
    <div class="ix-toolbar"><h2>人类偏好 <small>LMArena</small></h2>
      ${menu('arena','偏好赛道',Object.entries(arenas),cfg.arena)}</div>
    <p class="ix-hint">${esc(b.description||'此赛道暂无数据。')} 选手保留原配置，名次和票数来自该赛道，不参与 v1 或 v2 计分。</p>
    ${b.stale||data.stale?'<p class="warn">当前为沿用数据。</p>':''}
    <p class="ix-hint">${esc(b.date||'日期未提供')}　${rows.length} 项　<a href="${rawLink(cfg.arena)}">查看原榜 ↗</a>　${b.url?external(b.url,'来源 ↗'):''}　${b.licenseUrl?external(b.licenseUrl,b.license||'许可'):''}</p>
    ${rows.length?`<div class="ix-human ix-head" aria-hidden="true"><span>名次</span><span>模型 / 配置</span><span>偏好分与区间</span><span>票数</span></div>
      ${rows.slice(0,cfg.limit).map(r=>`<a class="ix-human" href="${rawLink(cfg.arena,r.name)}">
        <span class="ix-rank">${esc(r.rank??'—')}</span><span class="ix-who"><strong>${esc(r.name)}</strong><small>${esc(r.company)}</small></span>
        <span><b>${esc(r.score??'—')}</b><small>${Number.isFinite(r.lower)&&Number.isFinite(r.upper)?r.lower+' – '+r.upper:'区间未提供'}</small></span>
        <span>${Number.isFinite(r.votes)?r.votes.toLocaleString('zh-CN')+' 票':'票数未提供'}</span></a>`).join('')}
      ${rows.length>cfg.limit?'<button type="button" data-index-more>查看更多配置</button>':''}`:empty(state.query?'没有匹配的配置':'本赛道暂未收录')}
  </section>`;
}
const utc=stamp=>Number.isFinite(Date.parse(stamp))?new Date(stamp).toISOString().slice(0,19).replace('T',' ')+' UTC':'未提供时间';
function weightNote(index) {
  const {ranked,trial,snapshot}=index;
  if(!ranked.length)return '';
  const status=ranked.length<3?'样本少于三个':trial.topChanged?'前三名次有变化':'前三顺序不变';
  return `<details class="ix-sensitivity">
    <summary><span><b>权重对照</b>　AA 与 SimpleBench 各减半，${status}，${trial.changed} 个模型换位</span>${icon('down',16)}</summary>
    <p>主榜固定等权。试算仅将这两项权重由 1 调为 0.5，其余有效项仍为 1。两版使用同一参照样本，按各自有成绩的权重之和归一。差值为试算相对主榜的名次变化。</p>
    <div class="ix-weight-row ix-weight-head"><span>模型</span><span>主榜 · 等权</span><span>试算 · 半权</span><span>变化</span></div>
    ${ranked.map(r=>{
      const alt=trial.byId.get(r.id),delta=r.rank-alt.rank;
      return `<div class="ix-weight-row"><b>${esc(r.name)}</b><span>#${r.rank} <small>${signed(r.score)}</small></span>
        <span>#${alt.rank} <small>${signed(alt.score)}</small></span><span>${delta?(delta>0?'↑ ':'↓ ')+Math.abs(delta):'持平'}</span></div>`;
    }).join('')}
    <p>算法 ${snapshot.formula} · 快照 ${esc(utc(snapshot.at))}${snapshot.schema?` · 数据格式 v${snapshot.schema}`:''}。
      <a href="#airank/v2/method">查看各源日期与采集版本 ↗</a></p>
  </details>`;
}

function methodology(index) {
  const second=index.version===2;
  const primary=index.sources.filter(s=>s.primary).map(s=>s.label).join('、');
  return `<section class="ix-method panel"><h2>计分规则与来源</h2>
    ${index.sources.some(s=>s.key==='benchGecko')?`<p>${external('https://benchgecko.ai/methodology','BenchGecko 综合分')}将各项成绩缩放到 0–100 后取平均，可能与其他来源共用部分评测。它与 BenchLM 在同一期最多计入一项，原分及趋势分别展示。</p>`:''}
    ${second?`<ol>
      <li>以同日 v1 入榜的 ${index.reference} 个模型为参照，沿用其版本匹配、来源时效和覆盖审查。每一项只用有原分的模型。缺测不补零，不把相似名称或不同推理档拼在一起。</li>
      <li>每项标准分 =（原分 − 该项均值）÷ 总体标准差。例如原分 85、均值 75、标准差 10，该项得 +1。样本不足两个或标准差为零的来源跳过。</li>
      <li>至少 4 个有效来源，且 ${esc(primary)} 至少占 2 个。对有成绩的各项等权求平均。分数可为负，零表示平均水平。各模型的实测科目可能不同。</li>
      <li>按未舍入的均分排名，显示三位小数。与当前档最高分相差不超过 ${tierWidth} 归为同档。档位提示分差很小，不代表统计显著性。</li>
      <li>固定参照样本和入榜名单，逐个去掉一个来源，重算所有模型的均分和名次。范围含完整结果，仅表示对来源选择的敏感度。</li>
    </ol>`:`<ol>
      <li>至少 3 个计分来源，其中至少 2 个来自 ${esc(primary)}。AA 智能指数经 OpenRouter 收录。其余三项分别考查专业任务、常识推理和抽象推理。</li>
      <li>优先按精确路由 ID 核对。缺少 ID 时匹配唯一的厂商与完整型号。未注明厂商的 ARC 只认全局唯一的完整型号。不同推理档、日期后缀不强行合并。</li>
      <li>两两比较时，只用双方共有的评测，每项等权，领先得 1 票，持平得半票，落后得 0 票。至少两项共同评测才计入。每个模型至少能与其他模型的三分之二比较，且不少于两个对手，迭代剔除覆盖不足者。</li>
      <li>每对取所得票数占比，再对所有可比对手等权平均并乘以 100。保留一位小数，同分并列。例如赢两项、平一项、输一项，对这名对手的得分为 62.5。</li>
      <li>相对快照日，沿用、缺少可核日期或超过 45 天的来源不计分。无榜单日期时参考采集时间。固定入榜样本和可比对手，逐次移除一个来源重算的名次范围只反映敏感度。</li>
    </ol>`}
    <p>这是信息差按公开成绩计算的相对排名。不同来源可能共用测试题，原榜覆盖、区间和版本差异会影响结果。用量、价格、偏好投票、AI 解读和工具配置不同的终端任务不参与计分。</p>
    ${second?`<p>算法 ${index.snapshot.formula} · 快照 ${esc(index.snapshot.date)} · ${esc(utc(index.snapshot.at))} · 数据格式 v${index.snapshot.schema??'未知'}。各站没有公布版本号时，以来源日期、采集时间和导出的数据摘要定位，不臆造版本。按下载按钮可取原始分、各项标准分、试算结果及可用的 SHA-256 摘要。</p>
    <p>有效项各占 1 份权重。部分测验的题目与能力有重叠，尚无充分证据精确量化每一项的独立贡献。保留一组 AA 和 SimpleBench 各占半份的对照，便于观察排序是否受权重影响。</p>`:''}
    <div class="ix-sources">${index.sources.map((s,i)=>`<div><strong>${esc(s.label)}</strong><span>${esc(s.reason||'入榜匹配 '+s.used+' 项')}</span>
      ${second&&s.stats.valid?`<small>参照 ${s.stats.n} 项 · 均值 ${s.stats.center.toFixed(2)}<br>标准差 ${s.stats.sd.toFixed(2)}</small>`:''}
      <small>${s.fetchedOnly?'采集':'来源'} ${esc(s.date||'无日期')}</small>
      ${second?`<small>${index.versions[i].version?'版本 '+esc(index.versions[i].version):'未提供版本号'}<br>采集 ${esc(utc(index.versions[i].at))}</small>`:''}
      ${s.board?.url?external(s.board.url,'原站 ↗'):''}</div>`).join('')}</div>
    <p>${external('https://github.com/wuge1481/infodiff/blob/main/site/consensus'+(second?'-v2':'')+'.js','查看算法源码 ↗')}　${external('https://github.com/wuge1481/infodiff/blob/main/docs/MODELS.md','完整说明 ↗')}</p>
  </section>`;
}
const liveLink='<a href="./benchlm.html?v=55" target="_blank" rel="noopener noreferrer">BenchLM 实时原榜 ↗</a>';
const archiveLink='<a href="#airank/v2/previous">旧六源回看</a>';
const benchCredit=()=>external('https://benchlm.ai/','Data from BenchLM.ai')+' ('+external('https://creativecommons.org/licenses/by-nc/4.0/','CC BY-NC 4.0')+')';
const valsCredit=()=>external('https://www.vals.ai/benchmarks/vals_index','Vals AI')+' ('+external('https://creativecommons.org/licenses/by/4.0/','CC BY 4.0')+')';
function sourceBar(index) {
  const gecko=index.sources.find(s=>s.key==='benchGecko');
  const size=index.reference??index.ranked.length;
  const link=gecko&&!gecko.reason?'<a href="#benchmarks/benchGecko">BenchGecko 综合分</a>':'';
  return `<section class="ix-supply panel" aria-label="本期来源与旧榜">
    <div><strong>${link||'本期来源'}</strong> · ${size} 个参照模型
    <small>${link?'本期由 BenchGecko 接替 BenchLM。两者量表不同，请分期比较。':'BenchLM 公开导出已停用，原榜仍可查看。'}</small></div>
    <nav aria-label="BenchLM 榜单">${archiveLink}${liveLink}</nav></section>`;
}

// 按当期真实的 v1 参照、有效原分和来源回看，不沿用今天的排名或报价。
function previousView(cfg,query) {
  const {snapshot:s,items=[],partial}=cfg.previous||{};
  const nav=`<nav class="ix-history-nav"><a href="#airank/v2">← 返回本期总榜</a>${liveLink}</nav>`;
  if(!s)return `<div class="ix">${nav}<p class="panel ix-brief" role="status">${!cfg.previous?'正在读取六源历史…':partial?'部分历史分卷不可用，请联网后重试。':'未收录使用 BenchLM 的完整六源快照。'}</p></div>`;
  const filtered=items.filter(r=>matches(query,r.name,r.company,r.id));
  return `<div class="ix ix-previous">${nav}
    <header class="ix-cover"><div class="ix-title"><div class="ix-eyebrow">HISTORY　/　V2　·　${esc(s.date)}</div>
    <h1>BenchLM 六源回看</h1><p>${s.ranked.length} 个参照模型 · ${items.length} 个入榜模型<br>北京时间 ${esc(labelTime(s.at))}</p>
    <p>按该期六个来源的成绩回算。历史分数仅用于当期比较。</p>
    ${sourceURL(s)?external(sourceURL(s),'核对这期快照 ↗'):''}</div>
    <div class="ix-leaders">${items.slice(0,3).map(r=>`<a href="${esc(trendLink({a:r.id,b:'solo',metric:'v2',mode:'score',on:s.date,to:s.date}))}"><em>${String(r.rank).padStart(2,'0')}</em><strong>${esc(r.name)}</strong><b>${scoreText(r)}</b>${icon('right',15)}</a>`).join('')}</div></header>
    ${partial?'<p class="warn">有历史分卷缺失，展示已核实的最近完整一期。</p>':''}
    <section class="panel ix-then"><h2>历史排名 <small>${filtered.length} / ${items.length}</small></h2>
    <p class="ix-hint">展开查看该期原分和原榜名次。缺项留空。</p>
    ${filtered.map(r=>`<details class="ix-model"><summary><span class="ix-rank">${r.rank}</span>
      <span class="ix-who"><strong>${esc(r.name)}</strong><small>${esc(r.company)} · v1 第 ${s.rows.get(r.id).rank} 名</small></span>
      <span class="ix-score"><b>${scoreText(r)}</b><small>第 ${r.tier} 档 · ${r.count} 源</small></span>${icon('down',15)}</summary>
      <div class="ix-expand"><div class="ix-cells">${ballots.map(b=>{
        const cell=r.results.get(b.key),point=s.rows.get(r.id).values.get(b.key);
        return `<div><span>${esc(b.label)}</span><strong>${cell?esc(cell.score)+(b.unit||''):'—'}</strong><small>${cell&&point?.rank?'原榜 #'+point.rank:'—'}</small></div>`;
      }).join('')}</div></div></details>`).join('')||'<p>本期未找到该型号。</p>'}</section>
      <p class="ix-credit">${benchCredit()} · ${valsCredit()}</p></div>`;
}
const selectedData=(data,cfg)=>cfg.variant==='classic'?classicData():cfg.variant==='original'?originalSources(data):data;
const legacyURL=(url,cfg)=>cfg.variant?url.replace(/^#airank\/v2(?=\/|$)/,'#airank/v2/'+cfg.variant):url;
const classicFile='https://github.com/wuge1481/infodiff/blob/'+classicCommit+'/site/data/airank.json';
function switcher(cfg){
  const active=cfg.edition+(cfg.variant?'/'+cfg.variant:'');
  const nav=[['fair','≋','同档榜'],['v3','v3','体验总榜'],['value','$','性价比'],['v2/classic','v2','标准分'],['v1','v1','得票率']];
  return `<nav class="rx-nav panel" aria-label="AI 总榜版本">${nav.map(([id,tag,label])=>`<a data-index-edition="${id}" href="#airank/${id}" ${id.split('/')[0]===cfg.edition?'aria-current="page"':''}><b>${tag}</b>${label}</a>`).join('')}</nav>`+
    (cfg.edition==='v2'?`<section class="rx-period"><nav aria-label="v2 数据版本">
      ${[['v2/classic','12 月 28 日原版'],['v2/original','原规则看本期'],['v2','本期 · 替代源']].map(([id,label])=>`<a data-index-edition="${id}" href="#airank/${id}" ${active===id&&cfg.view!=='previous'?'aria-current="page"':''}>${label}</a>`).join('')}</nav>
      ${cfg.variant==='classic'?`<p><strong>历史定格 · 2026-12-28</strong>　原版模板与当日六源。榜单、同源对照和下载固定在这天，走势另页展示。${external(classicFile,'当日数据 ↗')}</p>`:
        cfg.variant==='original'?'<p>沿用 12 月 28 日规则。BenchLM 停更后不计旧分，也不加入替代源。参照模型随当期数据变化。</p>':''}</section>`:'');
}
function renderIndex(data,state,empty) {
  const cfg=state.index||indexState(),nav=switcher(cfg);
  if(cfg.edition==='fair')return nav+renderFair(data,{...state,index:cfg});
  if(cfg.edition==='v3')return nav+renderExperience(data,{...state,index:cfg},empty);
  if(cfg.edition==='value')return nav+renderValue(currentV3(data),data,state);
  let body=renderLegacy(selectedData(data,cfg),state,empty);
  if(cfg.variant){
    // 对照组件也生成站内链接。集中给它们加上期次，保留独立的上期入口。
    body=body.replace(/((?:href|data-copy-pair)=")#airank\/v2(?!\/previous)(?=\/|")/g,'$1#airank/v2/'+cfg.variant)
      .replaceAll('data-index-edition="v2"','data-index-edition="v2/'+cfg.variant+'"');
    if(cfg.variant==='classic')body=body.replace(/href="#benchmarks\/[^"]*"/g,'href="'+classicFile+'" target="_blank" rel="noopener noreferrer"');
  }
  return nav+body;
}
function renderLegacy(data,state,empty) {
  const cfg=state.index||indexState(),second=cfg.edition==='v2';
  if(cfg.view==='previous')return previousView(cfg,state.query);
  const index=second?currentV2(data):currentIndex(data);
  const v=cfg.view;
  const panel=second&&v==='common'?commonPanel(index,cfg.selection):null;
  const quick=Object.entries(shortcuts).filter(([key])=>data.boards?.[key]?.items?.length);
  return `<div class="ix${v==='list'?'':' ix-subpage'}">${cover(index,cfg,panel)}
    <nav class="ix-tabs" aria-label="总榜视图">${Object.entries(views).filter(([id])=>second||id!=='common').map(([id,title])=>
       `<a href="${id==='common'&&panel?panelURL(panel.keys):route(id,cfg)}" ${v===id?'aria-current="page"':''}>${title}${id==='watch'?`<small>${index.watch.length}</small>`:''}</a>`).join('')}</nav>
    ${data.stale?'<p class="warn">当前整体沿用旧数据，暂停排名。可查看原始榜单。</p>':
      index.sources.some(s=>s.reason)?`<p class="warn">${esc(index.sources.filter(s=>s.reason).map(s=>s.label).join('、'))} 本期未计分，剩余 ${index.sources.filter(s=>!s.reason).length} 源。<a href="${route('method',cfg)}">核查来源</a></p>`:''}
    ${['list','method'].includes(v)&&(data.benchlm?.stale||data.boards?.benchGecko||!data.benchlm)?sourceBar(index):''}
    ${second&&v==='list'?summary(index):''}
    ${second&&['list','method'].includes(v)?weightNote(index):''}
    ${second&&!index.ranked.length&&index.reference&&v==='list'?`<section class="ix-brief panel"><h2>本期 v2 可比样本不足</h2><a href="#airank/v1">改看 v1 的 ${index.reference} 个入榜模型 ↗</a>
      <div class="ix-bottom">${currentIndex(data).ranked.slice(0,3).map(r=>`<a href="${esc(trendLink({a:r.id,mode:'rank',metric:'index'}))}">${esc(r.name)} · v1 走势</a>`).join('')}</div></section>`:''}
    ${panel?commonView(index,state,panel):v==='preference'?preferences(data,state,cfg,empty):v==='method'?methodology(index):v==='compare'?compare(index,cfg):
      `<div class="ix-columns">${list(index,state,cfg,empty)}
        <aside>${quick.length?`<section class="ix-links panel"><h2>专项与动态</h2>
          ${quick.map(([k,name])=>`<a href="${rawLink(k)}"><span>${name}<small>${esc(data.boards[k].source||'')}${data.boards[k].stale?' · 沿用':''}</small></span>${icon('right',15)}</a>`).join('')}</section>`:''}
        <section class="ix-brief panel"><h2>读懂分数</h2><p>${second?'各项先换成相对均值的标准分。+1 表示平均领先一个标准差。至少四项入榜，缺测留空。':'先按共同评测两两比较，再平均得票占比。缺项留空，报价、用量和 AI 解读均不参与排名。'}</p><a href="${route('method',cfg)}">查看规则与数据来源 ↗</a></section></aside>
      </div>`}
    ${v!=='preference'&&(panel?panel.items.length:index.ranked.length)?`<div class="ix-export"><button type="button" data-index-export>${icon('copy',16)} 下载${panel?'同源对照':'本期总榜'}</button><small>JSON · ${panel?panel.items.length+' 个入选模型、同源分与 v2 参照数据':'全部 '+index.ranked.length+' 个入榜模型、计分依据和名次变化范围'}</small></div>`:''}
    <p class="ix-credit">信息差 AI 总榜 ${cfg.edition} · 公开评测再计算 · ${index.sources.some(s=>s.key==='benchGecko')?external('https://benchgecko.ai/','Source: BenchGecko'):benchCredit()} · ${valsCredit()}</p>
  </div>`;
}
function initIndex({main,state,render,notify}) {
  initFair({main,state,render,notify});
  initExperience({main,state,render,notify});
  initValue({main,state,render,notify});
  main.addEventListener('change',e=>{
    const key=e.target.dataset.indexSelect;
    if(!key||state.view!=='airank')return;
    const cfg=state.index;
    if(key==='panel'&&cfg.view==='common'){
      cfg.selection=e.target.value;
      history.replaceState(null,'',legacyURL(panelURL(cfg.selection.split(',')),cfg));
    } else if(key==='arena'&&Object.hasOwn(arenas,e.target.value)) {
      cfg.arena=e.target.value;cfg.limit=15;
      history.replaceState(null,'',legacyURL(route('preference',cfg)+'/'+cfg.arena,cfg));
    } else if(key==='filter') {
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
      history.replaceState(null,'',legacyURL(pairLink({id:a},{id:b},cfg),cfg));
    }
    main.querySelector('[data-index-select="'+CSS.escape(key)+'"]')?.focus({preventScroll:true});
  });
  main.addEventListener('click',async e=>{
    const version=e.target.closest('[data-index-edition]')?.dataset.indexEdition;
    if(version&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey){
      if(!prefs.set('ai-edition',version))notify('存储不可用，版本选择仅本次有效');
    }
    if(e.target.closest('[data-index-export]')){
      const {edition,view,selection,variant}=state.index,data=selectedData(state.data.airank,state.index);
      try {
        const output=edition==='v2'?await snapshotExport(data):indexExport(currentIndex(data));
        if(variant==='classic')output.origin={commit:classicCommit,sha256:classicDigest};
        if(variant)output.variant=variant;
        if(view==='common')output.common=exportCommon(currentV2(data),selection);
        saveFile('infodiff-ai-'+edition+(view==='common'?'-common-':'-')+output.date+'.json',JSON.stringify(output,null,2));
      }
      catch { notify('当前浏览器无法下载，请用系统浏览器打开'); }
      return;
    }
    const button=e.target.closest('[data-copy-pair]');
    if(button){
      const url=new URL(button.dataset.copyPair,location.href);
      history.replaceState(null,'',url.hash);
      try { await navigator.clipboard.writeText(url.href); notify(state.index.view==='common'?'组合链接已复制':'对比链接已复制'); }
      catch { notify('已更新地址栏，可复制当前网址'); }
      return;
    }
    if(!e.target.closest('[data-index-more]'))return;
    const cfg=state.index;
    cfg.limit+=15;
    render();
    main.querySelectorAll('.ix-model summary,a.ix-human')[cfg.limit-15]?.focus({preventScroll:true});
  });
}

export {indexState,renderIndex,initIndex};
