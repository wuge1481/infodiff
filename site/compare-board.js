import {esc,icon,matches} from './ui.js?v=52';
import {ballots,sourceDefinitions} from './consensus.js?v=52';
import {inspectPanel,matchedPair} from './comparable.js?v=52';

const label=key=>sourceDefinitions.find(b=>b.key===key)?.label||key;
const sources=keys=>keys.map(label).join(' · ');
const fmt=s=>Math.abs(s)<.0005?'0.000':(s>0?'+':'')+s.toFixed(3);
const pairURL=(a,b)=>'#airank/v2/compare/'+encodeURIComponent(a.id)+'/'+encodeURIComponent(b.id);
const panelURL=keys=>'#airank/v2/common'+(keys?.length?'/'+keys.join(','):'');
const names=rows=>rows.map(r=>r.name).join(' / ');

function pairCheck(a,b){
  const pair=matchedPair(a,b);
  const fail=pair.missing==='sources'?'共同有效评测不足 4 项':pair.missing?'共同的综合评测不足 2 项':'';
  const verdict=fail?fail+'，只列原分，不计算同源胜负。':
    Math.abs(pair.delta)<=1e-10?'同源分相同。':(pair.reversed?'顺序与 v2 相反。':'')+
    (pair.delta>0?'A':'B')+' 的同源分较高，差值'+(Math.abs(pair.delta)<.0005?'小于 0.001':'为 '+Math.abs(pair.delta).toFixed(3))+'。'+(pair.close?'差值不超过 0.05，属于近分。':'');
  return `<section class="ic-compare">
    <div class="ix-result"><strong>${fail?'—':fmt(pair.left)}</strong><b>同源标准分 · ${pair.keys.length} 项</b><strong>${fail?'—':fmt(pair.right)}</strong></div>
    <p class="ix-hint"><b>${verdict}</b> 仅平均两方均有的标准分，参照均值和标准差与 v2 一致。</p>
    <p class="ix-hint">${esc(sources(pair.keys))}${fail?'':`　<a href="${panelURL(pair.keys)}">用这组来源重排 ↗</a>`}</p></section>`;
}
function summary(index){
  const {totals:t,examples}=inspectPanel(index);
  if(!t.pairs)return '';
  const example=examples[0];
  return `<section class="ic-summary"><div>
    <strong>换成相同评测，顺序还一样吗？</strong>
    <p>共 ${t.pairs} 对，${t.eligible} 对达到同源门槛，其中 ${t.reversals} 对先后互换。${example?`<a href="${esc(pairURL(example.a,example.b))}">看实例 · ${esc(names([example.a,example.b]))} ↗</a>`:''}</p></div>
    <a href="#airank/v2/common" class="ic-go">同源对照 ${icon('right',16)}</a></section>`;
}

function panelRow(r,panel){
  const change=r.delta>0?'↑ '+r.delta:r.delta<0?'↓ '+(-r.delta):'—';
  const other=panel.items.find(x=>x.id!==r.id);
  return `<details class="ic-item">
    <summary class="ic-columns"><span class="ic-pos">${String(r.rank).padStart(2,'0')}</span>
      <span class="ic-model"><b>${esc(r.name)}</b><small>${esc(r.company||'')}　·　v2 原榜 #${r.overall}</small></span>
      <span class="ic-from">#${r.before}</span><span class="ic-delta">${change}</span>
      <span class="ic-score">${fmt(r.score)}<small>第 ${r.tier} 档</small></span>${icon('down',15)}</summary>
    <div class="ic-evidence">${panel.keys.map(k=>`<a href="#benchmarks/${k}/${encodeURIComponent(r.name)}">${esc(label(k))}<b>${fmt(r.standard[k])}</b></a>`).join('')}</div>
    <p class="ix-hint">以上为各项标准分，点名称查看原榜。<a href="${esc(pairURL(r,other))}">与 ${esc(other.name)} 查看全部共同项 ↗</a></p>
  </details>`;
}

function commonView(index,state,panel){
  const {options,totals:t,examples}=inspectPanel(index);
  const {keys,items,excluded,changed}=panel;
  if(!items.length)return '<section class="panel ic-block"><h2>没有符合条件的固定组合</h2><p>至少需要两个模型共同完成四项有效评测，其中包含两项综合评测。</p></section>';
  const rows=items.filter(r=>matches(state.query,r.name,r.company,r.id));
  const selected=keys.join(','),full=options.find(o=>o.keys.length===ballots.length);
  const quick=(o,title)=>`<a href="${panelURL(o.keys)}" ${o.keys.join(',')===selected?'aria-current="true"':''}>${title} · ${o.n} 款</a>`;
  const status=keys.length+' 项相同来源 · '+items.length+' 款齐全 · '+changed+' 款换位';
  return `<div class="ic-layout">
    <section class="ic-block panel">
      <div class="ic-quick">${quick(options[0],'覆盖最多')}${full&&full!==options[0]?quick(full,'六源齐全'):''}</div>
      ${panel.missing?'<p class="warn">链接中的组合本期不满足门槛，已显示覆盖最多的组合。</p>':''}
      <label class="ic-choice">固定评测来源
        <select data-index-select="panel" aria-label="选择固定评测组合">
          ${options.map(o=>`<option value="${o.keys.join(',')}"${o.keys.join(',')===selected?' selected':''}>${o.n} 款 · ${esc(sources(o.keys))}</option>`).join('')}
        </select>
      </label>
      <div class="ic-chips">${keys.map(k=>`<a href="#benchmarks/${k}">${esc(label(k))} ↗</a>`).join('')}</div>
      <div class="ic-total"><h2>${status}</h2><button type="button" data-copy-pair="${panelURL(keys)}">${icon('copy',15)} 复制组合</button></div>
      <p class="ix-hint">“原序”只保留同一批入选模型，按 v2 原分重排。箭头展示固定来源后相对原序的升降，排除了仅因参赛者变少带来的名次变化。</p>
      <div class="ic-columns ic-label" aria-hidden="true"><span>名次</span><span>模型与机构</span><span>原序</span><span>变动</span><span>同源分</span><span></span></div>
      ${rows.map(r=>panelRow(r,panel)).join('')||'<p class="ix-hint">当前组合没有匹配的型号。可切换组合或查看下方缺测名单。</p>'}
      ${excluded.length?`<details class="ic-excluded"><summary>未入选 · ${excluded.length} 款缺少选定成绩</summary>${excluded.map(r=>
        `<div><b>${esc(r.name)}</b><small>缺 ${esc(sources(r.absent))}</small></div>`).join('')}</details>`:''}
    </section>
    <aside>
      <section class="ic-block panel">
        <h2>两两复算</h2><p class="ix-hint">对 v2 全部 ${index.ranked.length} 款逐对取交集，每一对的来源可能不同。</p>
        <div class="ic-stats"><b>${t.eligible} <small>/ ${t.pairs} 对</small></b><span>达到门槛</span></div>
        <div class="ic-meter" aria-hidden="true"><i style="width:${t.pairs?100*t.eligible/t.pairs:0}%"></i></div>
        <p class="ix-hint">${t.thin} 对不足四项，另有 ${t.missingPrimary} 对缺少足够的综合评测。这些配对不判定先后。</p>
        <h3>${t.reversals} 对顺序互换</h3>
        <p class="ix-hint">其中 ${t.close} 对差值不超过 0.05。按 v2 名次列出最多五个实例。</p>
        ${examples.map(({a,b,pair})=>`<a class="ic-example" href="${esc(pairURL(a,b))}"><span>${esc(a.name)}<br>${esc(b.name)}</span><small>${pair.keys.length} 项 ↗</small></a>`).join('')}
      </section>
      <section class="ic-block panel">
        <h2>怎么算</h2><p class="ix-hint">评测至少四项，含至少两项综合评测，且至少两款模型成绩齐全。默认优先覆盖更多型号，数量相同时选来源更多的组合，再按固定评测顺序决定。</p>
        <p class="ix-hint">v2 的 ${index.reference} 款参照样本保持不变。所选各项的标准分等权平均，不补缺测，按未舍入分排序。每档与档首相差至多 0.05。分档只作阅读提示。</p>
        <p class="ix-hint">筛选会偏向测得较全的型号，组合之间的名次不能直接比较。<a href="#airank/v2/method">查看样本和日期 ↗</a></p>
      </section>
    </aside>
  </div>`;
}

export {summary,pairCheck,commonView,panelURL};
