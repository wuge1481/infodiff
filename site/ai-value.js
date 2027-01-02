import {esc,external,icon,matches} from './ui.js?v=55';
import {saveFile} from './reader-store.js?v=55';

export const valuePresets=[
  {name:'轻量问答',input:100000,output:50000},
  {name:'日常对话',input:1000000,output:250000},
  {name:'长文阅读',input:5000000,output:100000},
  {name:'内容创作',input:500000,output:1000000}
];
const defaults={input:1000000,output:250000,minimum:0,budget:null,includeTiered:true};
const maxAge=7,day=86400000,maxTokens=1e12;
const why={
  route:'无精确路由',mismatch:'报价路由不一致',missing:'缺少完整报价',zero:'含零价或免费路由',
  stale:'沿用旧报价',sample:'仅有备选样本',date:'采集日期缺失或异常',expired:'报价超过 7 天',conflict:'同路由报价冲突',
  score:'能力分异常',tiered:'已排除阶梯价',minimum:'低于能力门槛',budget:'超出月预算',cost:'无法核算费用'
};
const text=v=>typeof v==='string'?v.trim():'';
const route=id=>/^[\w][\w.-]*\/[\w][\w.-]*(?::[\w-]+)?$/.test(id);
const between=(n,max)=>Number.isFinite(n)&&n>=0&&n<=max;
const significant=n=>Number(n.toPrecision(12));

// 站内快照日期按北京时间。榜单的 date 可能只是模型上架日或评测日，不能替代采集时间。
function collectionDay(raw) {
  const s=text(raw);
  if(!/^\d{4}-\d\d-\d\d(?:T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d))?$/.test(s))return '';
  const date=s.slice(0,10),t=Date.parse(s);
  if(!Number.isFinite(t)||new Date(date).toISOString().slice(0,10)!==date)return '';
  return s.length===10?s:new Date(t+8*3600000).toISOString().slice(0,10);
}
function quoteIndex(data,asOf) {
  const lookup=new Map();
  for(const board of [...Object.values(data),...Object.values(data.boards||{})]){
    if(!Array.isArray(board?.items))continue;
    const date=collectionDay(board.updatedAt),age=(Date.parse(asOf)-Date.parse(date))/day;
    const reason=board.stale?'stale':board.sample?'sample':!Number.isFinite(age)||age<0?'date':age>maxAge?'expired':'';
    for(const row of board.items){
      if(row?.agent||row?.effort)continue;
      const id=text(row?.openRouterId);
      if(!route(id))continue;
      if(!lookup.has(id))lookup.set(id,[]);
      lookup.get(id).push({row,date,reason});
    }
  }
  return lookup;
}
const complete=q=>[q.priceIn,q.priceOut].every(n=>Number.isFinite(n)&&n>=0);
const sameRate=(a,b)=>a.priceIn===b.priceIn&&a.priceOut===b.priceOut&&!!a.tieredPrice===!!b.tieredPrice;

// 只以原始快照中的同一路由核价。名字、厂商、免费别名都不能用来补价。
function verifyQuote({id,quote},records=[]) {
  if(!route(id))return {reason:'route'};
  if(quote&&text(quote.openRouterId)!==id)return {reason:'mismatch'};
  if(!records.length)return {reason:'missing'};
  const active=records.filter(r=>!r.reason);
  if(!active.length){
    const bad=records.find(r=>r.reason==='date')||records.find(r=>r.reason==='expired')||records[0];
    return {reason:bad.reason,quoteDate:bad.date||null};
  }
  const prices=active.filter(r=>complete(r.row));
  if(!prices.length)return {reason:'missing'};
  const q=prices[0].row;
  if(prices.some(r=>!sameRate(r.row,q))||quote&&complete(quote)&&!sameRate(quote,q))return {reason:'conflict'};
  if(!q.priceIn||!q.priceOut||id.endsWith(':free')||prices.some(r=>r.row.free===true))return {reason:'zero'};
  const quoteDate=prices.map(r=>r.date).sort().at(-1);
  return {priceIn:q.priceIn,priceOut:q.priceOut,tiered:!!q.tieredPrice,quoteDate};
}

function settingsFor(values) {
  const {input,output,minimum,budget,includeTiered}={...defaults,...values};
  if(![input,output].every(n=>Number.isSafeInteger(n)&&between(n,maxTokens))||input+output===0)
    return {error:'输入量和输出量应为 0 到 1 万亿之间的整数，至少一项大于 0。'};
  if(!between(minimum,100))return {error:'最低能力分应在 0 到 100 之间。'};
  if(budget!==null&&(!Number.isFinite(budget)||budget<0))return {error:'月预算应为非负美元金额，留空表示不限。'};
  return {input,output,minimum,budget,includeTiered:includeTiered!==false};
}

function evaluate(model,lookup,settings) {
  const {score,rank,count,coverage}=model,id=text(model.id);
  const row={id,name:text(model.name)||id,company:text(model.company),
    v3Rank:Number.isSafeInteger(rank)&&rank>0?rank:null,score:between(score,100)?score:null,
    count:Number.isSafeInteger(count)&&count>=0?count:null,coverage:between(coverage,1)?coverage:null};
  if(row.score===null)return {...row,reason:'score'};
  const q=verifyQuote({id,quote:model.quote},lookup.get(id));
  if(q.reason)return {...row,...q};
  const inputCost=significant(settings.input*q.priceIn/1e6),outputCost=significant(settings.output*q.priceOut/1e6);
  const cost=significant(inputCost+outputCost),value=significant(score/cost);
  if(!Number.isFinite(cost)||cost<=0||!Number.isFinite(value))return {...row,...q,reason:'cost'};
  const item={...row,...q,inputCost,outputCost,cost,value};
  const reason=q.tiered&&!settings.includeTiered?'tiered':score<settings.minimum?'minimum':
    settings.budget!==null&&cost>settings.budget?'budget':'';
  return reason?{...item,reason}:item;
}

export function buildValue(v3,data,values) {
  const asOf=collectionDay(v3?.asOf),settings=settingsFor(values);
  const profile=text(v3?.profile)||'general';
  const result={asOf,profile,settings,ranked:[],excluded:[],frontier:[]};
  const error=settings.error||(!asOf?'本期快照日期异常，暂停排名。':!data||data.stale||data.sample?'缺少当期有效快照，暂停排名。':
    !Array.isArray(v3.ranked)||!v3.ranked.length?'本期 v3 有效成绩不足，暂不发布性价比名次。':'');
  if(error)return {...result,error};
  const lookup=quoteIndex(data,asOf);
  const {ranked,excluded}=result;
  for(const model of v3.ranked){
    if(!model)continue;
    const row=evaluate(model,lookup,settings);
    (row.reason?excluded:ranked).push(row);
  }
  ranked.sort((a,b)=>b.value-a.value||b.score-a.score||a.cost-b.cost||a.id.localeCompare(b.id,'en'));
  for(const [i,row] of ranked.entries()){
    row.rank=i&&ranked[i-1].value===row.value?ranked[i-1].rank:i+1;
  }
  // 月费相同时先看最高分。价、分完全相同的型号同时保留在前沿。
  let best;
  for(const row of [...ranked].sort((a,b)=>a.cost-b.cost||b.score-a.score)){
    row.frontier=!best||row.score>best.score||row.score===best.score&&row.cost===best.cost;
    if(row.frontier){
      best=row;
      result.frontier.push(row);
    } else row.alternative=best.id;
  }
  return result;
}

export function valueExport(board) {
  return {
    method:'infodiff-ai-value-v3',date:board.asOf,profile:board.profile,settings:{...board.settings},
    rules:'https://github.com/wuge1481/infodiff/blob/main/docs/MODELS.md',
    pricing:{source:'https://openrouter.ai/api/v1/models',currency:'USD',perTokens:1000000,maxAgeDays:maxAge,
      formula:'(input * priceIn + output * priceOut) / 1000000',value:'v3 score / monthly USD',tiered:'starting price'},
    credits:['Source: BenchGecko · https://benchgecko.ai/','Vals AI · https://www.vals.ai/ · CC BY 4.0',
      'LMArena · https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset · CC BY 4.0'],
    ...(board.error?{error:board.error}:{}),items:board.ranked.map(r=>({...r})),
    excluded:board.excluded.map(r=>({...r,explanation:why[r.reason]}))
  };
}

const num=(n,digits=2)=>n>0&&n<10**-digits?n.toPrecision(3):n.toLocaleString('zh-CN',{maximumFractionDigits:digits});
const tokens=n=>n&&n%10000===0?num(n/10000)+' 万':num(n);
const usd=n=>'$'+num(n,5);
const charge=r=>usd(r.cost)+(r.tiered?' 起':'');
const presetIndex=s=>valuePresets.findIndex(p=>p.input===s.input&&p.output===s.output);
const settingLabel=s=>valuePresets[presetIndex(s)]?.name||'自定用量';
const pageSize=15;

function controls(s) {
  const usage=(key,name)=>`<label>${name} · Token<input name="${key}" type="number" inputmode="numeric" min="0" max="${maxTokens}" step="1" required value="${s[key]}"></label>`;
  return `<form data-value-form class="panel av-controls">
    <div class="av-flex"><h2>${icon('settings',17)} 每月文本用量</h2>
      <div class="av-presets" role="group" aria-label="用量预设">${valuePresets.map((p,i)=>
        `<button type="button" data-value-preset="${i}" aria-pressed="${i===presetIndex(s)}">${p.name}</button>`).join('')}</div>
      <button type="button" data-value-reset>${icon('refresh',14)} 重置</button></div>
    <div class="av-fields">${usage('input','输入')}${usage('output','输出')}
      <label>最低能力分 · v3<input name="minimum" type="number" inputmode="decimal" min="0" max="100" step="any" placeholder="0 – 100" value="${s.minimum}"></label>
      <label>月预算 · 美元<input name="budget" type="number" inputmode="decimal" min="0" step="any" placeholder="不限" value="${s.budget??''}"></label></div>
    <div class="av-flex av-config"><label><input name="includeTiered" type="checkbox"${s.includeTiered?' checked':''}> 纳入阶梯起价</label>
      <small>修改后自动重算 · 用量和预算仅用于本页测算</small></div>
  </form>`;
}

function rowView(r,board) {
  const {input,output}=board.settings;
  const other=board.ranked.find(x=>x.id===r.alternative);
  return `<details class="av-model">
    <summary class="av-row">
      <span class="ix-rank">${r.rank}</span>
      <span class="ix-who"><strong>${esc(r.name)}</strong><small>${esc(r.company)}${r.frontier?' <b>前沿</b>':''}</small></span>
      <span class="av-ability">${num(r.score)}<small>v3${r.v3Rank?' #'+r.v3Rank:''}</small></span>
      <span class="av-month">${charge(r)}<small>${r.tiered?'阶梯估算':'预计月费'}</small></span>
      <span class="av-value"><b>${num(r.value,3)}</b><small>分 / 美元</small></span>${icon('down',15)}
    </summary>
    <div class="av-detail">
      <div class="av-parts">
        <div>输入 ${num(input)} Token<strong>${usd(r.inputCost)}</strong>${usd(r.priceIn)} / 百万</div>
        <div>输出 ${num(output)} Token<strong>${usd(r.outputCost)}</strong>${usd(r.priceOut)} / 百万</div>
        <div>能力分 ÷ 月费<strong>${num(r.value,5)} 分 / 美元</strong>${num(r.score,4)} ÷ ${usd(r.cost)}</div>
      </div>
      <div class="av-flex">${external('https://openrouter.ai/'+r.id,esc(r.id)+' '+icon('arrow',13))}
        <span>OpenRouter 精确路由 · ${r.quoteDate} 采集 · ${r.tiered?'阶梯起价，实际可能更高':'基础单价'}</span></div>
      <p>${r.count!==null?r.count+' 个有效维度，':''}${r.coverage!==null?'覆盖 v3 原权重的 '+num(r.coverage*100,1)+'%。':''}
        ${other?`同等或更低预算可比较 ${esc(other.name)}（${charge(other)}，${num(other.score)} 分）。`:'位于当前条件下的价格与能力前沿。'}</p>
    </div></details>`;
}

function frontierView(list) {
  if(!list.length)return '';
  return `<section class="panel av-frontier"><h2>价格与能力前沿</h2>
    <p class="ix-hint">按月费从低到高看。在同等或更低月费下，没有更高分的型号，同分也没有更便宜的。</p>
    <div class="av-axis"><span>预计月费</span><span>v3 能力分</span></div>
    ${list.map(r=>`<div class="av-point"><strong>${esc(r.name)}</strong>
      <span>${charge(r)}</span><meter aria-label="v3 能力分" value="${r.score}" min="0" max="100">${num(r.score)}</meter>
      <b>${num(r.score)}</b></div>`).join('')}
  </section>`;
}

function exclusions(rows) {
  if(!rows.length)return '';
  return `<details class="panel av-notes"><summary>未入榜 · ${rows.length} 个型号 ${icon('down',16)}</summary>
    ${rows.map(r=>`<div class="av-skip"><span>${esc(r.name)}</span><span>${why[r.reason]}${r.cost?' · '+charge(r):r.quoteDate?' · '+r.quoteDate:''}</span></div>`).join('')}</details>`;
}

function output(board,state) {
  const {settings:s,ranked,excluded,frontier,error}=board;
  if(error)return `<p class="av-empty panel" role="status">${esc(error)}</p>`;
  const query=text(state.query),filter=r=>matches(query,r.name,r.company,r.id);
  const all=ranked.filter(filter),only=!!state.index?.valueFrontier;
  const list=only?all.filter(r=>r.frontier):all,limit=state.index?.valueLimit||pageSize;
  const points=frontier.filter(filter),skipped=excluded.filter(filter);
  return `<div class="av-flex av-total">
    <span role="status">${settingLabel(s)} · ${tokens(s.input)} 输入 + ${tokens(s.output)} 输出 · <span>符合条件 ${ranked.length} 款</span></span>
    <button type="button" data-value-export>导出测算 JSON ${icon('down',14)}</button></div>
    <div class="av-stage${points.length?'':' av-single'}">
      <div><section class="panel av-list">
        <div class="av-flex av-title"><h2>性价比排名 <small>${list.length} 款</small></h2>
          <button type="button" data-value-frontier aria-pressed="${only}">只看前沿 · ${points.length}</button></div>
    <p class="ix-hint">按 v3 综合体验分 ÷ 预计月费排序。分数反映相对位置，低价模型更占优势。可先设最低能力分。</p>
        ${query?`<div class="av-match">匹配「${esc(query)}」 · 保留原名次 <button type="button" data-clear>清除搜索</button></div>`:''}
        ${list.length?`<div class="av-head av-row" aria-hidden="true"><span>名次</span><span>模型 / 机构</span><span>能力分</span><span>预计月费</span><span>分 / 美元</span></div>
          ${list.slice(0,limit).map(r=>rowView(r,board)).join('')}
          ${list.length>limit?`<button type="button" data-value-more>再看 ${Math.min(list.length-limit,pageSize)} 款 ${icon('down',15)}</button>`:''}`:
          `<p class="av-empty">${all.length?'当前匹配的型号都不在前沿，关闭「只看前沿」查看。':query?'没有匹配的入榜型号，可清除搜索。':'没有符合条件的型号，可查看未入榜原因或放宽条件。'}</p>`}
      </section>${exclusions(skipped)}</div>
      ${frontierView(points)}
    </div>`;
}

function method() {
  return `<details class="av-notes panel"><summary>怎么计价和排名？ ${icon('down',16)}</summary>
    <p>仅使用当期 v3 入榜型号的原始能力分。先筛最低分、月预算与计价方式，再按每美元得分降序排列。同值并列，优先展示高分型号。搜索和「只看前沿」不改变名次，导出含本次用量、筛选条件、完整排名与排除原因。</p>
    <p>预计月费 =（输入 Token × 每百万输入价 + 输出 Token × 每百万输出价）÷ 100 万。仅采用同一 OpenRouter 路由的正数报价，按快照日核对各榜采集时间。跳过备选样本、沿用、日期异常或已超过 7 天的记录。缺价、零价或有效报价冲突时不排名。</p>
    <p>能力分为 0–100 的相对分，分数翻倍不等于任务效果翻倍。阶梯按起价估算，实际月费可能超出预算。API 牌价未计代理、工具、订阅、额外推理消耗、缓存、多模态附加费及税费。</p>
  </details><p class="ix-credit">报价来自 ${external('https://openrouter.ai/models','OpenRouter')} · 能力分来源见 <a href="#airank/v3">v3 总榜</a> · ${external('https://benchgecko.ai/','Source: BenchGecko')} · ${external('https://www.vals.ai/','Vals AI · CC BY 4.0')} · ${external('https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset','LMArena · CC BY 4.0')}</p>`;
}

// 保留当前渲染所用的公开快照，导出与页面同一份测算。键为页面状态，切换数据后随下一次渲染刷新。
const snapshots=new WeakMap();
export function renderValue(v3,data,state) {
  const board=buildValue(v3,data,state.index?.value);
  snapshots.set(state,{v3,data,board});
  return `<div class="av">${controls(board.settings.error?defaults:board.settings)}
    <div data-value-output>${output(board,state)}</div>${method()}</div>`;
}

export function initValue({main,state,render,notify}) {
  const refresh=selector=>{
    render();
    main.querySelector(selector)?.focus({preventScroll:true});
  };
  main.addEventListener('submit',e=>{
    if(e.target.matches('[data-value-form]'))e.preventDefault();
  });
  main.addEventListener('input',e=>{
    const form=e.target.closest('[data-value-form]'),snapshot=snapshots.get(state);
    if(!form||!snapshot)return;
    const {input,output:out,minimum,budget,includeTiered}=form.elements;
    const read=(el,empty)=>el.value===''&&!el.validity.badInput?empty:el.valueAsNumber;
    const values={input:input.valueAsNumber,output:out.valueAsNumber,
      minimum:read(minimum,0),budget:read(budget,null),includeTiered:includeTiered.checked};
    snapshot.board=buildValue(snapshot.v3,snapshot.data,values);
    if(!snapshot.board.settings.error)state.index.value=snapshot.board.settings;
    state.index.valueLimit=pageSize;
    for(const button of form.querySelectorAll('[data-value-preset]'))
      button.setAttribute('aria-pressed',String(+button.dataset.valuePreset===presetIndex(values)));
    // 输入期间仅重绘结果，保留光标、输入法和手机键盘。
    main.querySelector('[data-value-output]').innerHTML=output(snapshot.board,state);
  });
  main.addEventListener('click',e=>{
    const button=e.target.closest('.av button'),snapshot=snapshots.get(state);
    if(!button||!snapshot)return;
    const cfg=state.index,action=button.dataset;
    if('valueExport' in action){
      try {
        const file=valueExport(snapshot.board);
        saveFile('infodiff-ai-value-'+file.date+'.json',JSON.stringify(file,null,2));
      } catch { notify('当前浏览器无法下载，请用系统浏览器打开'); }
    } else if('valueReset' in action){
      cfg.value={...defaults};cfg.valueLimit=pageSize;cfg.valueFrontier=false;
      refresh('[data-value-reset]');
    } else if('valuePreset' in action){
      const {input,output}=valuePresets[Number(action.valuePreset)];
      cfg.value={...cfg.value,input,output};cfg.valueLimit=pageSize;
      refresh('[data-value-preset="'+action.valuePreset+'"]');
    } else if('valueFrontier' in action){
      cfg.valueFrontier=!cfg.valueFrontier;cfg.valueLimit=pageSize;
      refresh('[data-value-frontier]');
    } else if('valueMore' in action){
      const before=cfg.valueLimit||pageSize;
      cfg.valueLimit=before+pageSize;
      render();
      main.querySelectorAll('.av-model summary')[before]?.focus({preventScroll:true});
    }
  });
}
