import {esc,external,icon} from './ui.js?v=48';
import {saveFile} from './reader-store.js?v=48';
import {careerDetail} from './career-guide.js?v=48';
import {amount,units,columnLabels,highLow,catalog,wages} from './work-core.js?v=48';
import {seriesNames,dataset,payView,payState,payLink,olderWuhan,csv} from './pay-history.js?v=48';

const d=(x,n=1)=>Number.isFinite(x)?(x>0?'+':'')+x.toFixed(n)+'%':'—';
const select=(name,label,items,value)=>`<label class="w-select"><span>${label}</span>
  <select data-w-field="pay-${name}" aria-label="${label}">${items.map(([k,v])=>
    `<option value="${esc(k)}"${String(k)===String(value)?' selected':''}>${esc(v)}</option>`).join('')}</select></label>`;
const button=(key,label,attr='')=>`<button type="button" data-w-act="pay" data-w-key="${esc(key)}" ${attr}>${label}</button>`;
const controls={p50:'P50 中位',p10:'P10 低位',p25:'P25 下四分位',p75:'P75 上四分位',p90:'P90 高位'};
const choicesFor=key=>highLow(key)?{...controls,p10:'原表低位数',p90:'原表高位数'}:controls;
const sourceLink=s=>s?external(s.url,esc(s.title)+' ↗')+(s.attachment?'　'+external(s.attachment,'原表附件 ↗'):'')+
  (s.reprint?'　'+external(s.reprint,'官方转载 ↗'):''):'';
const historyN=n=>n>1?n+' 年记录':'单年';
function options(v,q) {
  const {cfg,mix,matched,list}=v;
  const choices=matched.map(r=>[r.id,r.name+' · '+historyN(r.points.size)]);
  const pair=list.filter(r=>r.id!==cfg.a).map(r=>[r.id,r.name+' · '+historyN(r.points.size)]);
  const title=mix?'行业':'职业';
  return `<div class="ph-fields">
    ${select('key','调查表',Object.entries(seriesNames),cfg.key)}
    ${mix?'<div class="ph-mean">指标　年平均工资</div>':select('metric','观察指标',Object.entries(choicesFor(cfg.key)),cfg.metric)}
    ${select('unit','显示',Object.entries(units),cfg.unit)}
    ${select('a',title+' A',matched.some(r=>r.id===cfg.a)?choices:[['',matched.length?'选择搜索结果':'没有匹配项'],...choices],matched.some(r=>r.id===cfg.a)?cfg.a:'')}
    ${select('b','对比 '+title+' B',[['','只看 A'],...pair],cfg.b??'')}
    ${button('find',icon('search',16)+' 筛选'+title)}
    ${q?`<div class="ph-filter" role="status">在本表找到 ${matched.length} 项「${esc(q)}」，选择 A 后更新曲线。${button('clear','取消筛选')}</div>`:''}
    </div>`;
}

// 每年一个等距刻度。先切开缺年区段，再绘制线和分位带，避免空值被 SVG 当成零。
function runs(points){
  const groups=[];
  for(const [i,p] of points.entries()){
    if(p.value==null)continue;
    if(!i||points[i-1].value==null)groups.push([]);
    groups.at(-1).push({...p,i});
  }
  return groups;
}
function figure(v) {
  const {cfg,lines,mix,axis:years}=v;
  const band=!mix&&lines.length===1&&cfg.metric==='p50';
  const vals=lines.flatMap(l=>l.points.filter(p=>p.value!=null).flatMap(p=>band?[p.values[1],p.values[3]]:[p.value]));
  const unit=cfg.unit==='month'?12:10000;
  const peak=Math.max(...vals,1)/unit;
  const step=10**Math.floor(Math.log10(peak/4));
  const max=4*Math.ceil(peak/4/step)*step;
  const x=i=>(i+.5)*100/(years.length),y=n=>94-88*n/unit/max;
  const xy=(p,n=p.value)=>x(p.i)+','+y(n);
  const traces=lines.map((line,j)=>runs(line.points).map(g=>`<g class="ph-ink-${j}">
    ${band&&g.length>1?`<polygon points="${g.map(p=>xy(p,p.values[1])).join(' ')} ${[...g].reverse().map(p=>xy(p,p.values[3])).join(' ')}" fill="currentColor" opacity=".13"/>`:''}
    ${g.length>1?`<polyline points="${g.map(p=>xy(p)).join(' ')}" vector-effect="non-scaling-stroke" fill="none" stroke="currentColor" stroke-width="2.7"${j?' stroke-dasharray="7 4"':''}/>`:''}</g>`).join('')).join('');
  const dots=lines.map((line,j)=>line.points.map((p,i)=>p.value!=null?
    `<i class="ph-dot ph-ink-${j}${p.year===cfg.year?' selected':''}" style="left:${x(i)}%;top:${y(p.value)}%"></i>`:'').join('')).join('');
  return `<div class="ph-chart"><div class="ph-cap"><span>${v.metric} · ${units[cfg.unit]}</span>
    <span>${band?'浅色带为 P25–P75':lines.length===2?'实线 A · 虚线 B':'实测值'}</span></div>
    <div class="ph-coords" role="img" aria-label="${esc(lines.map(l=>l.name+' '+l.count+' 个工资年度').join('，'))}。数值详见逐年原表。">
      ${Array.from({length:5},(_,i)=>`<div class="ph-guide" style="top:${94-i*22}%"><span>${Number((i*max/4).toFixed(3)).toLocaleString('en-US')}</span></div>`).join('')}
      <div class="ph-guide-line" style="left:${x(years.indexOf(cfg.year))}%"></div>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${traces}</svg>${dots}
    </div>
    <div class="ph-years${years.length>7?' ph-long':''}" role="group" aria-label="选择工资年度">${years.map(year=>
      button(year,years.length>7?'<span>'+String(year).slice(0,2)+'</span>'+String(year).slice(2):year,`aria-label="${year} 年" aria-pressed="${cfg.year===year}"`)).join('')}</div>
    <p class="ph-muted">按年份查看数值。没有同口径记录的年份留空，不跨年连线。</p></div>`;
}

function readout(v) {
  const {cfg,lines,common,axis:years}=v;
  return `<aside class="ph-read" aria-live="polite">
    <h3>${cfg.year} 年 · ${v.metric}</h3>
    ${lines.map((line,j)=>{
      const p=line.points[years.indexOf(cfg.year)];
      return `<div class="ph-readout ph-ink-${j}"><b>${j?'B':'A'}　${esc(line.name)}</b>
        ${p.value==null?'<p>当年无可比数据</p>':`<div><strong>${amount(p.value,cfg.unit)}</strong> ${units[cfg.unit]}</div>
        <p>同比 ${d(p.change)}${p.rank?`　固定样本 #${p.rank} / ${common}`:''}</p>`}
        ${line.count>1?`<p>${line.first.year} 至 ${line.last.year}　累计 ${d(line.growth)}</p>`:'<p>仅有一个年度，不能计算涨跌。</p>'}
      </div>`;
    }).join('')}
    ${button('csv',icon('copy',15)+' 下载原始年额 CSV')}
  </aside>`;
}
function sourceTable(v,line,i) {
  const {cfg,mix}=v;
  const header=mix?['平均工资']:columnLabels(cfg.key);
  return `<section class="ph-evidence"><h3><span class="ph-ink-${i}">${i?'B':'A'} · ${esc(line.name)}</span>　${historyN(line.count)}</h3>
    <div class="ph-ehead"><span>工资年度</span>${header.map(h=>`<span>${h}</span>`).join('')}<span>同比</span><span>出处</span></div>
    ${line.points.map(p=>`<div class="ph-erow ${p.year===cfg.year?'ph-active':''}">
      <b>${p.year}</b>
      ${p.value==null?'<span class="ph-empty">暂无可比记录</span>':header.map((h,n)=>
        `<span class="${h===v.metric||mix?'ph-sel':''}" data-ph-label="${h}" title="${p.values[n].toLocaleString('en-US')} 元/年">${amount(p.values[n],cfg.unit)}</span>`).join('')+
        `<span data-ph-label="同比">${d(p.change)}</span><div>${sourceLink(p.source)}</div>`}
    </div>`).join('')}</section>`;
}
function movers(v,w) {
  const {moves,cfg,mix}=v;
  if(!moves.length)return `<div class="ph-muted ph-nomove">${cfg.year} 年与上一年没有可比记录，暂不计算同比排序。</div>`;
  const desc=w.direction!=='down';
  const items=desc?moves:[...moves].reverse();
  return `<section class="ph-movers"><div class="ph-flex"><h3>${cfg.year} 年同比 · ${moves.length} 项</h3>
    ${select('direction','排序',[['up','涨幅在前'],['down','降幅在前']],w.direction||'up')}</div>
    <p class="ph-muted">只看本表连续两年都有记录的${mix?'行业':'职业'}，按 ${v.metric} 同比计算。选择名称查看走势。</p>
    <div class="ph-move ph-mhead"><span>${mix?'行业':'职业'}</span><span>${cfg.year-1}</span><span>${cfg.year}</span><span>同比</span></div>
    ${items.slice(0,w.limit).map(r=>`<div class="ph-move">
      <a href="${esc(payLink({...cfg,a:r.id,b:r.id===cfg.b?null:cfg.b}))}">${esc(r.name)}</a>
      <span>${amount(r.prior,cfg.unit)}</span><span>${amount(r.current,cfg.unit)}</span><b>${d(r.change)}</b></div>`).join('')}
    ${items.length>w.limit?button('more','再看 '+Math.min(18,items.length-w.limit)+' 项'):''}
    </section>`;
}
function payHeader(v) {
  const {cfg,lines}=v;
  const title=v.mix?'年平均工资':choicesFor(cfg.key)[cfg.metric];
  return `<header class="w-hero ph-top">
    <div class="ph-title"><div class="w-eyebrow"><i></i>公开版　/　${cfg.year} 工资年度</div>
      <h1>薪酬历史</h1><p>${seriesNames[cfg.key]} · ${title}</p></div>
    <div class="ph-latest">${lines.map((row,i)=>{
      const p=row.points.find(t=>t.year===cfg.year);
      return `<div><b>${lines.length>1?(i?'B · ':'A · '):''}${esc(row.name)}</b>
        <div><strong>${amount(p.value,cfg.unit)}</strong> ${units[cfg.unit]}</div>
        <small>${p.value==null?'该年没有可比记录':p.change==null?'未收录上一年数据':'同比 '+d(p.change)} · ${historyN(row.count)}</small>
        </div>`;
    }).join('')}</div></header>`;
}

function historyView(w,q,v=payView(w.pay,q)) {
  const {cfg,mix,list,multiple,common,lines,axis}=v;
  const entry=catalog?.entries.get(cfg.key);
  const current=wages[cfg.key]?.some(r=>r[0]===cfg.a);
  const first=axis[0],last=axis.at(-1);
  const unit=units[cfg.unit];
  return `<section class="w-panel ph${mix?' ph-industry':''}">
    <div class="w-info"><div><h2>年度对比 · ${first}${first===last?'':'–'+last}</h2>
      <p>按工资年度展示。${seriesNames[cfg.key]}共 ${list.length} 项，${multiple} 项有多个年度。${mix?'各行业取平均工资，含单列合计。':highLow(cfg.key)?'原表只标明低位数和高位数，未指定两端的百分位。':'各职业取五个年薪分位数。'}</p></div>
      <a href="#careers/${mix?'national':cfg.key==='whArchive'?'wh':cfg.key+(current?'/'+cfg.a:'')}">返回当期榜 ${icon('arrow',14)}</a></div>
    ${options(v,q)}
    ${!mix&&lines.length?'<details class="cg-history"><summary>所选职业的专业与准入要求</summary>'+
      lines.map(row=>'<h3>'+esc(row.name)+'</h3>'+careerDetail(row.name,{method:false})).join('')+'</details>':''}
    ${mix&&catalog?`<div class="ph-regional"><a href="#careers/atlas/cn/${cfg.a}/${cfg.key==='ns'?'non':'private'}/${cfg.year}/areas/value/cn">比较这一行业在各省份的工资 ↗</a></div>`:''}
    ${entry?`<div class="ph-regional"><a href="#careers/regions/${entry.source.id}">查看${entry.source.place}的来源与更新状态 ↗</a>
      <span>${entry.latest.level.endsWith('同名摘录')?'只收录能与职业'+entry.latest.level.slice(0,2)+'名称逐字匹配的岗位。':cfg.key==='delta'?'仅限上海青浦、江苏吴江、浙江嘉善的制造业样本。':cfg.key==='gs'?'甘肃各年职业分类版本和样本可能不同。':cfg.key==='js'?'2025 年原表部分名称截断，保留原文。':''}仅在同一调查、同一分类层级内匹配同名职业。</span></div>`:''}
    ${cfg.missing?'<p class="warn">链接中的样本或对比项不可用，已显示上方所选项目。</p>':''}
    ${cfg.key.startsWith('wh')?`<div class="ph-note">武汉 2022 年旧表按具体岗位发布，未与 2025 年职业中类或数字职业拼接。
      ${cfg.key==='whArchive'?'<a href="#careers/history/whDigital">查看数字职业表</a>':'<a href="#careers/history/whArchive">查阅 167 个旧表岗位</a>'}　${external(olderWuhan,'查看 2022 年旧表 ↗')}
      ${v.related.map(row=>`<div>同名记录　<a href="${esc(payLink({key:row.key,a:row.id,metric:cfg.metric,year:row.year,unit:cfg.unit}))}">${row.year} 年 · ${esc(row.name)} ${amount(row.value,cfg.unit)} ${unit} ↗</a></div>`).join('')}</div>`:''}
    <div class="ph-pair">${figure(v)}${readout(v)}</div>
    <div class="ph-flex ph-sources"><h3>逐年原表 · ${unit}</h3>${button('share',icon('link',15)+' 复制对比链接')}</div>
    ${lines.map((l,i)=>sourceTable(v,l,i)).join('')}
    <div class="ph-note">同比只看相邻年份，累计只比较首末两个有记录的年份。${common>=2?'固定样本名次仅在本表连续 '+axis.length+' 年都有记录的 '+common+' 项内按当前指标排序，合计除外。':'没有足够的连续共同样本，不计算固定样本排名。'}
      ${mix?'计算采用公布年额，统计范围与经济普查调整会影响比较，可能与官方可比口径的增速不同。':'名称相同仍可能有样本和调查方法变化，分位数不是薪资上下限。'}
      金额为名义工资，月额按年薪除以 12 取整。各年样本独立，不能据此推算个人加薪。
      ${external('https://github.com/wuge1481/infodiff/blob/main/docs/WORK.md','数据与匹配说明 ↗')}</div>
    ${movers(v,w)}</section>`;
}

async function historyAction(el,{state,render,notify,main,search}) {
  const w=state.work, cfg=w.pay;
  const field=el.dataset.wField?.slice(4),key=el.dataset.wKey;
  const clear=()=>{state.query=search.value='';};
  if(field==='key') {
    w.pay=payState('#careers/history/'+el.value);
    w.pay.unit=cfg.unit;
    if(cfg.metric!=='mean'&&w.pay.metric!=='mean')w.pay.metric=cfg.metric;
    clear();
  } else if(field==='direction')w.direction=el.value;
  else if(field==='a'||field==='b'){
    if(field==='a'&&el.value==='')return;
    cfg[field]=el.value===''?null:+el.value;
    if(cfg.a===cfg.b)cfg.b=null;
    if(field==='a')clear();
  } else if(field==='metric'||field==='unit')cfg[field]=el.value;
  else if(dataset(cfg.key).axis.includes(+key))cfg.year=+key;
  else if(key==='clear')clear();
  else if(key==='more')w.limit+=18;
  else if(key==='find') {
    if(!search.getClientRects().length)document.querySelector('#showSearch').click();
    search.focus();return;
  } else if(key==='csv'){
    try {saveFile('infodiff-pay-'+cfg.key+'-'+cfg.a+'.csv',csv(payView(cfg)),'text/csv;charset=utf-8');}
    catch {notify('浏览器没有允许下载，请在系统浏览器中打开');}
    return;
  } else if(key==='share') {
    const url=new URL(location.origin+location.pathname);
    url.hash=payLink(cfg);
    try {await navigator.clipboard.writeText(url.href);notify('已复制薪酬历史链接');}
    catch {prompt('请复制以下公开资料链接',url.href);}
    return;
  } else return;
  w.pay.missing=false;
  if(key!=='more')w.limit=18;
  history.replaceState(null,'',payLink(w.pay));
  const top=el.getBoundingClientRect().top;
  render();
  const target=main.querySelector(field?`[data-w-field="pay-${field}"]`:`[data-w-key="${key}"]`);
  if(target){
    target.focus({preventScroll:true});
    if(key!=='more')window.scrollBy(0,target.getBoundingClientRect().top-top);
  }
}

export {historyView,historyAction,payHeader};
