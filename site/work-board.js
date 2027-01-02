import {careerEntry,careerDetail,careerDirectory,careerMethod,gates,matchCareers} from './career-guide.js?v=55';
import {payState,payLink,payView} from './pay-history.js?v=55';
import {hourView,hourAction} from './work-hours.js?v=55';
export {offerInput} from './work-hours.js?v=55';
import {historyView,historyAction,payHeader} from './work-history.js?v=55';
import {esc,external,icon,matches} from './ui.js?v=55';
import {atlasView,atlasAction} from './pay-atlas.js?v=55';
import {regionView,sourceGuide} from './pay-regions.js?v=55';
import {referenceAction} from './pay-reference.js?v=55';
import {nationalRows as national} from './work-core.js?v=55';
import {axes,describe,labels} from './work-paths.js?v=55';
import {evidence,skills,types,routes,unitText,rate,incomeOrder} from './income-data.js?v=55';
import {surveys,pdf,nationalURL,groups,facets,measures,careerMeasures,costs,sectors,units,
  totalCount,pathCount,amount,cap,columnLabels,highLow,catalog,reportError,latestYear,wages,boardState,ranked,salaryRows,benefitRows,industryRows,industryValue} from './work-core.js?v=55';


const ncss='https://www.ncss.cn/';
const qualification='https://app.www.gov.cn/govdata/gov/202304/13/499144/article.html';
const protection='https://chinajob.mohrss.gov.cn/h5/c/2026-06-12/556000.shtml';
const scam='https://rst.hubei.gov.cn/zfxxgk/fdzdgknr/qtzdgknr/xhygq/202605/t20260518_5937856.shtml';
const aid='https://www.moe.gov.cn/jyb_xwfb/s271/201809/t20180912_348406.html';
const page=(n,label='原表')=>external(pdf+'#page='+n,`${esc(label)} · PDF 第 ${n} 页 ${icon('arrow',14)}`);
const count=n=>String(n).padStart(2,'0');
const opt=(name,choices,selected,label)=>`<label class="w-select"><span>${label}</span>
  <select data-w-field="${name}" aria-label="${label}">${Object.entries(choices).map(([k,v])=>
    `<option value="${esc(k)}" ${String(selected)===k?'selected':''}>${esc(v)}</option>`).join('')}</select></label>`;
const act=(action,key,label,extra='')=>`<button type="button" data-w-act="${action}" data-w-key="${esc(key)}" ${extra}>${label}</button>`;
const badge=text=>`<span class="w-tag">${esc(text)}</span>`;
const link=(href,label)=>external(href,esc(label)+' '+icon('arrow',14));
function tabs(links,active,view) {
  const compact={majors:"专业",atlas:"省榜",regions:"地区",salary:"薪酬",hours:"工时",history:"历史",paths:"晋升",benefits:"福利",national:"全国",service:"公岗"};
  return `<nav class="w-tabs" aria-label="${view==='income'?'报酬单位':'职业榜分类'}">${Object.entries(links).map(([k,label])=>
    `<a href="#${view}/${k}" aria-label="${label}" ${active===k?'aria-current="page"':''}>${compact[k]?`<span>${label}</span><span class="w-short">${compact[k]}</span>`:label}</a>`).join('')}</nav>`;
}
function hero(income,atlas) {
  const priced=routes.filter(r=>r.low!=null).length;
  const stats=income?[[routes.length,'种途径'],[priced,'条报酬样本'],[3,'种计价单位']]:
    atlas?[[catalog.byProvince.length,'个省区市'],[atlas.years.length,'个工资年度'],[national.length-1,'个行业门类']]:
    [[totalCount,'条当期记录'],[pathCount,'份岗位解读'],[national.length-1,'个全国行业']];
  return `<header class="w-hero">
    <svg aria-hidden="true" viewBox="0 0 630 176" preserveAspectRatio="none"><g fill="none" stroke="currentColor">
      ${Array.from({length:15},(_,i)=>`<path d="M 0 ${195-i*4} Q 180 ${100-i*14}, 302 ${143-i*8} T 650 ${-45+i*6}" />`).join('')}
    </g></svg>
    <div class="w-lead"><div class="w-eyebrow"><i></i>公开版 <span> / </span> ${income?'2026 公开案例':atlas?'国家统计局 · '+atlas.years[0]+'–'+atlas.last:'企业工资调查 · 各表按年度查看'}</div>
      <h1>${income?'赚钱榜':atlas?'省份行业榜':'职业榜'}</h1>
      <p>${income?'看公开报价、出勤条件和第一份能交出去的作品。':atlas?'对照城镇单位年平均工资，比较同一行业在不同地区的变化。':'从专业找方向，查准入条件，再看薪酬、工时和晋升。'}</p>
    </div>
    <div class="w-facts">${stats.map(([value,label])=>`<div><strong>${value}</strong><span>${label}</span></div>`).join('')}</div>
  </header>`;
}
function tools(w,q,total,label,fields) {
  return `<div class="w-filters">${fields}
    ${act('find','',icon('search',16)+'搜索','class="w-find"')}
    <span role="status">${total} ${label}</span></div>
    ${q||w.focus?`<div class="w-filtered">${q?'搜索「'+esc(q)+'」 · 保留组内名次':'已定位到分享内容'} ${act('all','','查看全部 ×')}</div>`:''}`;
}
function empty() {
  return `<div class="w-empty">这个分组里没有匹配项。${act('reset','','清除筛选')}</div>`;
}
function moneyBox(r,w) {
  return `<div class="w-five">${columnLabels(w.source).map((p,i)=>`<div><span>${['低位','下四分位','中位','上四分位','高位'][i]} · ${p}</span>
    <b>${amount(r[i+2],w.unit)}</b></div>`).join('')}</div>`;
}
const detailLine=(title,value)=>`<div><dt>${title}</dt><dd>${esc(value)}</dd></div>`;
const dimensionNames={steady:'稳定线索',growth:'成长通道',gates:'高薪门槛'};
function profileBody(info) {
  return `<dl class="w-details">
    ${detailLine('需要的技能',info.skills)}${detailLine('常见晋升路径',info.route)}
    ${detailLine('高薪难点',info.hurdle)}${detailLine('职责与优势',info.role)}
    ${detailLine('第一份练习',info.practice)}${detailLine('入职前问清','保障和补贴怎么计算？排班与加班如何安排？上次同岗晋升看哪些成果？')}
    </dl><div class="w-clues">${Object.entries(dimensionNames).map(([k,label])=>
      `<div><b>${label} · ${info[k].length} 项</b>${labels(k,info[k]).map(badge).join('')}</div>`).join('')}</div>`;
}
function roleDetail(r,w,info) {
  const otherTable=w.source!=='gd';
  const same=otherTable?wages.gd.find(x=>x[1]===r[1]&&describe(x[0])):null;
  const key=w.tab==='paths'?'paths':w.source;
  return `<div class="w-detail" id="wd-${r[0]}">
    <div class="w-note">${esc(surveys[w.source][0])} · ${latestYear(w.source)} 年 · ${units[w.unit]} · 仅限本调查样本</div>
    ${moneyBox(r,w)}
    ${careerDetail(r[1])}
    ${info?profileBody(info):`<p class="w-note">${same?`<a href="#careers/gd/${same[0]}">另看同名职业的技能解读</a>，两份样本分开统计。`:'具体学历、班次和晋升要求请对照招聘公告。'}</p>`}
    <div class="w-sources">${otherTable||latestYear(w.source)!==2025?link(surveys[w.source][2],surveys[w.source][1]):page(r[7])}
      <a href="${esc(payLink({key:w.source,a:r[0],unit:w.unit}))}">查看历年薪酬 ${icon('arrow',14)}</a>
      ${link(qualification,'中国政府网 · 职业资格指南')}<a href="#careers/hours/jobs/${w.source}/${r[0]}">按工时试算 →</a><a href="#careers/${key}/${r[0]}">单项链接 ${icon('link',14)}</a></div>
  </div>`;
}
function range(r,max) {
  const x=i=>Number((100*r[i]/max).toFixed(2));
  return `<svg class="w-range" aria-hidden="true" viewBox="-2 0 104 18" preserveAspectRatio="none">
    <path d="M0 9H100" stroke="var(--line)" stroke-width="2"/>
    <path d="M${x(2)} 9H${x(6)}" stroke="currentColor" stroke-width="2" opacity=".65"/>
    <path d="M${x(3)} 9H${x(5)}" stroke="currentColor" stroke-width="8" opacity=".55"/>
    <path d="M${x(4)} 2V16" stroke="currentColor" stroke-width="1.5"/>
  </svg>`;
}
function marks(p,k) {
  return `<span class="w-score"><span>${dimensionNames[k]}</span><b>${p[k].length}</b> / ${Object.keys(axes[k]).length}</span>`;
}
function salaryRow({row:r,rank},w,max) {
  const [id,name]=r, paths=w.tab==='paths', info=w.source==='gd'?describe(id):null;
  const open=w.opened.has(id),checked=w.picked.includes(id);
  const value=(i,what)=>`<span data-col="${what}" aria-label="${what} ${amount(r[i],w.unit)}">${amount(r[i],w.unit)}</span>`;
  const nums=paths?`${marks(info,'steady')}${marks(info,'growth')}${marks(info,'gates')}${value(6,'高位')}`:
    `${range(r,max)}${value(2,'低位')}${value(4,'中位')}${value(6,'高位')}`;
  const note=paths?info.skills:w.source==='gd'?[groups[Math.floor(id/1000)],r[8]?.includes('S')&&'数字',r[8]?.includes('L')&&'绿色',info&&'有解读'].filter(Boolean).join(' · '):surveys[w.source][0];
  return `<article class="w-row ${open?'is-open':''}">
    ${act('open',id,`<span class="w-rank ${rank<4?'top':''}">${count(rank)}</span>
      <span class="w-job"><b>${esc(name)}</b><small>${esc(note)} · ${careerEntry(name).kind}</small></span>${nums}<span class="w-chevron" aria-hidden="true">${open?'−':'+'}</span>`,
      `class="w-grid" aria-expanded="${open}" ${open?`aria-controls="wd-${id}"`:''}`)}
    ${act('pick',id,checked?'已选':'对比',`class="w-pick" aria-label="对比 ${esc(name)}" aria-pressed="${checked}"`)}
    ${open?roleDetail(r,w,info):''}</article>`;
}

function comparison(w) {
  if(!w.picked.length)return '';
  const rows=w.picked.map(id=>wages[w.source].find(r=>r[0]===id));
  const line=(title,cell)=>`<tr><th scope="row">${title}</th>${rows.map(row=>`<td>${esc(cell(row))}</td>`).join('')}</tr>`;
  return `<section class="w-compare" tabindex="-1"><div class="w-heading"><h2>同表对比 · ${rows.length} / 3</h2>${act('remove','','清空')}</div>
    ${rows.length===1?`<p>${esc(rows[0][1])} 已选中。再选一个岗位，横向比较薪酬和技能。</p>`:
      `<div class="w-scroll" tabindex="0" role="region" aria-label="横向对比"><table><thead><tr><th>${units[w.unit]}</th>
      ${rows.map(r=>`<th scope="col">${esc(r[1])}${act('pick',r[0],'×',`aria-label="移除 ${esc(r[1])}"`)}</th>`).join('')}</tr></thead>
      <tbody>${columnLabels(w.source).map((p,i)=>line(p,r=>amount(r[i+2],w.unit))).join('')}
      ${line('专业方向',r=>careerEntry(r[1]).majors)}${line('准入类型',r=>careerEntry(r[1]).kind)}${line('入行条件',r=>careerEntry(r[1]).gate)}
      ${w.source==='gd'?Object.entries({skills:'技能',route:'晋升',hurdle:'门槛',role:'职责'}).map(([k,v])=>line(v,r=>describe(r[0])?.[k]||'暂无解读')).join(''):''}
      </tbody></table></div>`}
  </section>`;
}
function method(w) {
  const paths=w.tab==='paths',source=surveys[w.source];
  return `<details class="w-method"><summary>${icon('list',16)} ${paths?'三个指标怎么算':'数据口径与原表'}</summary>
    ${paths?`<p>以下是编辑对 ${pathCount} 个职业的路径拆解。每个可识别特征计一项，分数只表示命中项数。没有计入的线索可能因单位而异。</p>
      ${Object.entries(dimensionNames).map(([key,label])=>`<p><b>${label}</b>　${Object.values(axes[key]).join('、')}。</p>`).join('')}
      <p>稳定看任务和技能的连续性，成长看可走的路线。门槛少不代表工资高，建议同时筛选 P90。没有离职率、晋升概率或达到高薪所需年数的样本。</p>`:''}
    <p>按 ${esc(source[0])} 单独排序，使用 ${latestYear(w.source)} 年企业从业人员工资。${w.source==='gd'?'2025 年广东调查覆盖 21 个地市，收录 709 个职业细类。':''}各表可能重叠，未合并估算全国岗位工资。</p>
    <p>${highLow(w.source)?'发布方仅标注低位数和高位数，未明确两端的百分位。':'按工资从低到高，P10、P50、P90 分别在约 10%、50%、90% 的位置。'}这些位置不能代表最低或最高工资。年报酬可能包括绩效、补贴和加班费。月折算为年额除以 12，不能当作税后月薪或应届起薪。</p>
    <p>同值并列，同分按中位数降序列出。分布图使用本页同一线性刻度，细线连接低位和高位，色块为中间一半，竖线为中位数。</p>
    <div class="w-sources">${link(source[2],source[1])} ${w.source==='gd'?page(6,'指标定义'):''}</div>
  </details>`;
}
function reference() {
  return `<details class="w-method"><summary>${icon('grid',16)} 刚入行和晋升后能差多少？</summary>
    <p>2025 年广东企业样本中，本科、工龄 0–1 年的工资中位数为 7.68 万元/年，中间一半为 6.24–9.60 万元/年。此处没有按职业细分。</p>
    <p>管理岗位中位数从员工岗 7.80 万、基层 9.60 万、中层 14.52 万到高层 21.60 万。专业技术岗位初级职称 9.32 万、中级 13.70 万、高级 19.16 万。</p>
    <p>这是不同群体的同年对照。个人晋升的年限和涨薪幅度需要另向单位核实。 ${page(8,'职级及工龄')}</p></details>`;
}
function majorPage(w,q) {
  const data=careerDirectory(wages,surveys,catalog);
  const {major='',gate=''}=w;
  const list=matchCareers(data,w,q),pages=Math.ceil(list.length/cap);
  const start=Math.max(0,Math.min(w.limit,pages*cap)-cap);
  const filters=opt('major',{'':'全部专业',...Object.fromEntries(data.terms.map(v=>[v,v]))},major,'专业方向')+
    opt('gate',{'':'全部类型',...gates},gate,'入行门槛');
  const examples=['计算机科学与技术','会计学','工商管理','法学','市场营销','临床医学','飞行技术'];
  const pilot=major&&!gate&&!q&&major!=='飞行技术'&&wages.gd.find(r=>careerEntry(r[1]).key==='pilot');
  const sample=examples.filter(v=>data.terms.includes(v)).map(term=>
    act('major',term,esc(term),'aria-pressed="'+(major===term)+'"')).join('');
  const items=list.slice(start,start+cap).map(({name,info,tables})=>{
    const links=tables.map(({source,id,label})=>'<a href="#careers/'+esc(source)+'/'+id+'">'+
      esc(label)+' · '+latestYear(source)+' 年 '+icon('arrow',13)+'</a>');
    const single=tables.length===1;
    return '<details class="cg-row"><summary><span class="cg-type cg-'+info.type+'">'+info.kind+'</span>'+
      '<span><strong>'+esc(name)+'</strong><small>'+esc(info.majors)+'</small></span>'+
      '<span class="cg-total">'+tables.length+' 份调查</span><i aria-hidden="true"></i></summary>'+
      careerDetail(name,{method:false})+'<div class="cg-pay"><b>'+(single?'查看薪酬与工时':'选择调查表查看薪酬与工时')+
      '</b><div class="w-sources">'+links.join('')+'</div></div></details>';
  }).join('');
  return '<section class="w-panel cg-directory"><div class="cg-intro"><div><h2>从专业出发，看看能做什么</h2>'+
    '<p>共 '+data.rows.length+' 个当期职业名称。专业供探索，报考以招聘条件为准。同名岗位分地区查看薪酬。</p></div>'+
    '<span>'+data.terms.length+' 个专业与方向</span></div>'+
    '<div class="cg-examples">'+sample+'</div><div class="w-filters">'+filters+
    act('find','',icon('search',16)+'搜索职业或专业','class="w-find"')+
    '<span role="status">'+list.length+' 个职业名称</span></div>'+
    (q||major||gate?'<div class="w-filtered">'+esc([major,gates[gate],q].filter(Boolean).join(' · '))+
      act('reset','','重置筛选 ×')+'</div>':'')+
    (pilot?'<p class="cg-alternative">还可单独核对跨专业机会。<a href="#careers/gd/'+pilot[0]+'">看民航招飞的往期例子 →</a></p>':'')+
    careerMethod()+'<div class="cg-list">'+(items||empty())+'</div>'+
    (pages>1?'<div class="w-pages">'+act('prev','','上一页',start===0?'disabled':'')+opt('limit',
      Object.fromEntries(Array.from({length:pages},(_,i)=>[(i+1)*cap,(i+1)+' / '+pages])),start+cap,'页')+
      act('next','','下一页',start+cap>=list.length?'disabled':'')+'</div>':'')+
    '<p class="w-foot">选任类和需细分的岗位排在后面，组内按原表顺序展示。公共岗位另见 <a href="#careers/service">公务员、事业单位与国企 →</a></p></section>';
}

function salaryPage(w,q) {
  const paths=w.tab==='paths', survey=surveys[w.source];
  const otherEdges=highLow(w.source);
  const options=Object.fromEntries(Object.entries(surveys).map(([k,v])=>[k,v[0]+' · '+latestYear(k)]));
  const sorts=otherEdges?{...measures,p10:'低位数',p90:'高位数'}:measures;
  const source=paths?opt('min',{0:'不限高位',150000:'15 万及以上',250000:'25 万及以上',400000:'40 万及以上'},w.min,'P90 年薪'):
    opt('source',options,w.source,'调查表');
  const list=salaryRows(w,q), pages=Math.ceil(list.length/cap);
  const start=Math.max(0,Math.min(w.limit,pages*cap)-cap),current=list.slice(start,start+cap);
  const max=Math.max(1,...current.map(({row})=>row[6]));
  const filters=source+(w.source==='gd'?opt('group',{...groups,...(paths?{}:{detail:'有岗位解读'}),S:'数字职业',L:'绿色职业'},w.group,'范围'):'')+
    opt('sort',paths?careerMeasures:sorts,w.sort,'排序')+opt('unit',units,w.unit,'显示');
  const bar=paths?'<span>稳定线索</span><span>成长通道</span><span>高薪门槛</span><span>高位 P90</span>':
    `<span>分布 · 0 至 ${amount(max,w.unit)}</span><span>${sorts.p10}</span><span>中位 P50</span><span>${sorts.p90}</span>`;
  return `${paths?'':sourceGuide(w.source)}<div class="w-panel ${paths?'w-paths':''}">${tools(w,q,list.length,'项',filters)}
    <div class="w-info"><div><b>${paths?'广东 · 岗位解读':esc(survey[0])}</b> · ${latestYear(w.source)} 年 · ${units[w.unit]}<p>${paths?
      '按特征项数比较，展开看判断依据。无法据此预测裁员或晋升概率。':
      otherEdges?'低位、高位按原表列示，未明确具体百分位。':'低位 P10 · 高位 P90。点开看专业、准入与五档薪酬，可选 3 项对比。'}</p></div>
      ${link(survey[2],'查看原表')}</div>
    ${comparison(w)}
    <div class="w-joblist"><div class="w-grid w-caption"><span>#</span><span>职业</span>${bar}<span></span></div>
    ${current.map(row=>salaryRow(row,w,max)).join('')||empty()}</div>
    ${pages>1?`<div class="w-pages">${act('prev','','上一页',start===0?'disabled':'')}${opt('limit',
      Object.fromEntries(Array.from({length:pages},(_,i)=>[(i+1)*cap,`${i+1} / ${pages}`])),start+cap,'页')}${act('next','','下一页',start+cap>=list.length?'disabled':'')}</div>`:''}
    <div class="w-notes">${method(w)}${w.source==='gd'?reference():''}</div>
    ${w.picked.length?`<div class="w-tray">${act('compare','',`回到对比 · 已选 ${w.picked.length} 项 ↑`)}</div>`:''}</div>`;
}
const change=value=>value==null?'—':(value>0?'+':'')+value.toFixed(1)+'%';
function industries(w,q) {
  const cost=w.tab==='benefits',rows=cost?benefitRows(w,q):industryRows(w,q);
  const choices=cost?costs:sectors,metric=cost?w.cost:w.sector;
  const columns=cost?Object.entries(costs):[['1','非私营'],['2','同比'],['3','私营'],['4','同比']];
  const year=catalog?.yearbook.last||2025;
  const title=cost?'福利占企业人工成本多少？':'全国城镇单位 · '+year+' 年平均工资';
  const info=cost?'广东 18 个行业的支出占比。福利、住房和保险分列，高占比不能直接折算为个人补贴。':
    `全国城镇非私营单位年均 ${national[0][1].toLocaleString('en-US')} 元，私营 ${national[0][3].toLocaleString('en-US')} 元。行业平均数和职业中位数分开比较，未发布的组不参加排序。`;
  const rowCells=row=>columns.map(([k,label])=>{
    const value=cost?row[+k]:industryValue(row,k);
    return `<span data-col="${label}" class="${metric===k?'w-highlight':''}">${cost?value.toFixed(2)+'%':
      +k%2?value?.toLocaleString('en-US')||'—':change(value)}</span>`;
  }).join('');
  return `<div class="w-panel"><div class="w-info"><div><h2>${title}</h2><p>${info}</p></div>
    ${cost?page(149,'行业构成'):`<div>${year===2025?link(nationalURL,'国家统计局 · 表 2、5'):link(catalog.yearbook.home,'国家统计局 · 年鉴')}${catalog?'<br><a href="#careers/atlas">查各省份行业走势 →</a>':''}</div>`}</div>
    ${tools(w,q,rows.length,'个行业',opt(cost?'cost':'sector',choices,metric,'排序'))}
    <div class="w-industry ${cost?'w-cost':''}">
    <div class="w-line w-caption"><span>#</span><span>行业</span>${columns.map(([,label])=>`<span>${label}</span>`).join('')}</div>
    ${rows.map(({row,rank})=>`<div class="w-line"><span class="w-rank ${rank<4?'top':''}">${count(rank)}</span>
      <div class="w-job"><b>${esc(row[0])}</b>${cost?`<small>同业工资中位 ${amount(row[8])} 万/年 · ${page(row[9])}</small>`:`<small><a href="${payLink({key:[3,4].includes(+metric)&&row[3]!=null?'np':'ns',a:national.indexOf(row)})}">历年均值 ↗</a></small>`}</div>
      ${rowCells(row)}</div>`).join('')||empty()}</div>
    <p class="w-foot">${cost?'比例的分母包括报酬、福利、教育、保险、劳动保护、住房及其他成本。工资中位数另见 '+page(7,'分行业工资'):`金额单位为元/年。同比按 ${year} 与 ${year-1} 两年公布的年平均工资计算，保留一位小数。`}</p></div>`;
}

function publicJobs(q) {
  const entries=[
    ['公务员','按职位表核对专业、学历与其他报考条件。适合先练政策阅读、材料归纳与沟通。','职务与职级并行，晋升受资格、考核、岗位和职数等约束。工作保障伴随纪律、回避和服务要求。','按具体岗位依法履行公共职责，职级提升不等于个人有额外支配权。核实服务年限、基层轮岗、值班和调任条件。','公务员法','https://www.samr.gov.cn/zw/zfxxgk/fdzdgknr/bgt/art/2023/art_6af2e9cf52224593b4dc15258bb34860.html'],
    ['事业单位','从公开招聘目录区分管理、专业技术和工勤技能岗位。按岗位查专业、资格证及实践要求。','专业技术岗要区分取得职称和实际聘任。关注岗位空缺、评聘规则和经费来源。','参与公共服务、技术评审或项目管理。向单位确认岗位性质、聘期、续聘标准和绩效构成。','公开招聘公告样本','https://jshrss.jiangsu.gov.cn/art/2026/3/18/art_93343_11743861.html'],
    ['国有企业','区分企业所属行业和岗位，查看单位官网招聘条件。可从研发、运行、设备和财务等职能入手。','问清专业和管理两条路径是否开放、内部竞聘条件、薪级结构与异地调动安排。','岗位权限来自单位授权。核对签约主体、直签或派遣、班次、固定薪资、企业年金和补贴的适用条件。','中国就业网 · 入职攻略',protection]
  ];
  const filtered=entries.filter(item=>matches(q,...item.slice(0,4),careerEntry(item[0]).search));
  return `<div class="w-panel"><div class="w-info"><div><h2>公共服务和国企怎么选？</h2>
    <p>企业工资调查不能推算公务员或事业单位的收入，也无法单独识别全部国企。这里按用途并列，工资、稳定度留待具体岗位核验。</p></div></div>
    ${tools({},q,filtered.length,'类','')}<div class="w-public">${filtered.map(([name,entry,path,scope,title,url])=>
      `<article><h3>${name}</h3>${careerDetail(name,{compact:true,method:false})}<dl>${detailLine('怎么进',entry)}${detailLine('怎么升',path)}${detailLine('权责与保障',scope)}</dl>${link(url,title)}</article>`).join('')||empty()}</div></div>`;
}
function earnRow({row,rank},w) {
  const r=row,open=w.opened.has(r.id);
  const source=evidence[r.source];
  return `<article class="w-earn ${open?'is-open':''}">
    ${act('open',r.id,`<span class="w-rank ${rank<=3?'top':''}">${count(rank)}</span>
      <span class="w-job"><b>${esc(r.title)}</b><small>${types[r.type]} · ${r.skill.map(k=>skills[k]).join(' / ')}</small></span>
      <span class="w-quote">${rate(r)}<small>${source?source[0]:'自拟小单 · 无报价样本'}</small></span>
      <span class="w-condition">${esc(r.limit)}</span><span class="w-chevron">${open?'−':'+'}</span>`,
      `class="w-earn-head" aria-expanded="${open}" ${open?`aria-controls="wd-${r.id}"`:''}`)}
    ${open?`<div class="w-detail" id="wd-${r.id}"><dl class="w-details">
      ${detailLine('01　做一份样品',r.sample)}${detailLine('02　去哪里找',r.lead)}
      ${detailLine('03　怎样结算',r.settle)}${detailLine('可积累的技能方向',r.next)}
      </dl><div class="w-sources">${source?link(source[1],source[0]):badge('先核实需求与价格')}
      <a href="#careers/gd/${r.job}">相关职业的薪酬分布 ${icon('arrow',14)}</a>
      <a href="#income/${r.unit}/${r.id}">单项链接 ${icon('link',14)}</a></div></div>`:''}</article>`;
}
function earning(w,q) {
  const all=w.tab==='all',sample=w.tab==='sample';
  const selected=all?routes:routes.filter(r=>r.unit===w.tab);
  const kind=Object.fromEntries(Object.entries(types).filter(([k])=>selected.some(r=>r.type===k)));
  const fields=(Object.keys(kind).length>1?opt('type',{'':'全部途径',...kind},w.type,'类型'):'')+
    (sample?'':opt('order',{low:'报价下沿优先',high:'报价上沿优先'},w.order,'排序'));
  const groups=Object.keys(unitText).filter(k=>all||w.tab===k).map(k=>{
    const list=incomeOrder(k,w.order).filter(r=>!w.type||w.type===r.type);
    const rows=ranked(list,r=>k==='sample'?r.effort:r[w.order],k==='sample')
      .filter(({row:r})=>(!w.focus||q||r.id===w.focus)&&matches(q,r.title,r.skill.map(s=>skills[s]),r.sample,r.next,r.lead,r.limit,types[r.type],evidence[r.source]?.[0]));
    return [k,rows];
  }).filter(([,rows])=>rows.length);
  const total=groups.reduce((n,[,rows])=>n+rows.length,0);
  const heading={hour:'按小时',day:'按天',month:'按月',sample:'待询价与小单'};
  return `${tabs({all:'全部',...heading},w.tab,'income')}
    <div class="w-panel">
    <div class="w-info"><div><b>${sample?'小单从可验证的样品开始':'按计价单位分别排名 · 人民币'}</b>
      <p>${sample?'按建议的样品准备工作量由少到多排列，不对收益排名。展开看练习、找客户和收款约定。':
      '每条只代表一份公告。部分岗位来自同一单位或已截止，无法推断市场均价、到手收入或现在有名额。展开看详细条件。'}</p></div>
      ${link(ncss,'国家大学生就业服务平台')}</div>
    ${tools(w,q,total,'项',fields)}
    ${groups.map(([k,rows])=>`${all?`<h3 class="w-section">${heading[k]} <span>${k==='sample'?'按样品工作量排列，不计收益名次':rows.length+' 条样本'}</span></h3>`:''}
      <div class="w-earn-head w-caption"><span>#</span><span>方向与技能</span><span>${k==='sample'?'报价状态':'样本报酬'}</span><span>先看条件</span><span></span></div>
      ${rows.map(row=>earnRow(row,w)).join('')}`).join('')||empty()}
    <div class="w-notes"><details class="w-method"><summary>${icon('clock',16)} 计价、工时与实际收入</summary>
      <p>按原公告保留时薪、日薪或月酬。日薪与月薪缺少工时信息时不换算。同一金额并列。样本来自学校、校园招聘及其转载的企业简章，企业报价未经工资流水验证。</p>
      <p>先把准备、等候、通勤与修改时间都算上。实际每小时结余 =（实际收款 − 交通、材料等支出）÷ 总耗时。私人计划可单独试算。</p>
      <p>内地高校组织的勤工助学原则上每周不超过 8 小时、每月不超过 40 小时。实习、校外接单和其他地区另查适用规则。 ${link(aid,'教育部答疑')}</p>
    </details></div></div>`;
}
function safeguards(income) {
  return `<aside class="w-guard"><div><b>${income?'先核对，再接第一单':'拿到录用通知后，先核实这几项'}</b>
    <p>${income?'不交押金、不垫付刷单、不办培训贷、不出租账号。问清工作地资格、付款方、交付范围、验收时间和付款日。':
    '确认签约主体、固定工资与浮动部分、社保与公积金、轮班加班、试用期、休假和晋升标准。保留书面约定、工时和付款记录。'}</p></div>
    ${link(income?scam:protection,income?'五部门风险提示':'中国就业网指南')}</aside>`;
}
function workPage(state) {
  const income=state.view==='income', q=state.query;
  const w=state.work??=boardState(state.view,location.hash);
  if(w.tab==='history')w.pay??=payState(location.hash);
  const past=w.tab==='history'?payView(w.pay,q):null;
  const content=income?earning(w,q):tabs(facets,w.tab,'careers')+
    (w.tab==='majors'?majorPage(w,q):w.tab==='hours'?hourView(w,q,location.hash):w.tab==='atlas'?atlasView(w,q):w.tab==='regions'?regionView(w,q):past?historyView(w,q,past):w.tab==='service'?publicJobs(q):['benefits','national'].includes(w.tab)?industries(w,q):salaryPage(w,q));
  return `<section class="work ${income?'income':''}">
    ${past?payHeader(past):hero(income,w.tab==='atlas'&&catalog?.yearbook)}${!income&&reportError?'<p class="warn">地区档案暂时不可用，已保留可用的调查表。</p>':''}${content}${safeguards(income)}
    <footer class="w-end"><span>公开版仅按所选公开条件排序。${!income&&catalog?'各地调查时间以逐年原表为准。':'资料核对至 2026.12。'}</span>
    <a href="#${income?'careers':'income'}">${income?'看看职业榜':'看看赚钱榜'} →</a></footer></section>`;
}
function workSearch(state) {
  if(!state.work)return;
  const w=state.work;
  if(w.hours){
    w.hours.page=0;
    if(w.hours.focus)history.replaceState(null,'','#careers/hours/jobs/'+w.hours.source);
    w.hours.focus=0;
  }
  w.limit=cap;
  if(w.focus) {
    w.focus=0;
    history.replaceState(null,'',`#${state.view}/${w.tab==='salary'?w.source:w.tab}`);
  }
}
function workAction(el,{state,render,notify,main,search}) {
  const w=state.work, {wAct:action,wKey:key,wField:field}=el.dataset;
  if(!w)return;
  if(w.tab==='hours'&&action!=='find')return hourAction(el,{state,render,notify,main,search});
  if(w.tab==='atlas'&&(action==='atlas'||field?.startsWith('atlas-')))return atlasAction(el,{state,render,notify,main,search});
  if(w.tab==='history')return historyAction(el,{state,render,notify,main,search});
  if(w.tab==='regions'&&action==='ref')return referenceAction(el,{state,render,notify,main});
  const income=state.view==='income';
  const id=income?key:Number(key);
  const byClass=s=>main.querySelector(s);
  const jump=s=>{const node=byClass(s);if(node){node.focus({preventScroll:true});node.scrollIntoView({block:'start'});}};
  if(action==='find') {
    if(!search.getClientRects().length)document.querySelector('#showSearch').click();
    search.focus();
    return;
  }
  if(action==='compare')return jump('.w-compare');
  let pageChange=false;
  if(field) {
    if(!['major','gate','group','sort','min','limit','order','sector','unit','type','cost','source','scope'].includes(field))return;
    w[field]=['min','limit'].includes(field)?Number(el.value):el.value;
    if(field==='source'){
      w.group='0';w.picked=[];w.opened.clear();
      history.replaceState(null,'','#careers/'+w.source);
    }
    if(field!=='unit'&&field!=='limit')workSearch(state);
    if(field==='limit')pageChange=true;
  } else if(action==='major'&&w.tab==='majors') {
    state.query=search.value='';
    w.major=w.major===key?'':key;
    workSearch(state);
  } else if(action==='open') {
    if(w.opened.has(id))w.opened.delete(id);
    else w.opened.add(id);
  } else if(action==='pick') {
    if(w.picked.includes(id))w.picked=w.picked.filter(x=>x!==id);
    else if(w.picked.length===3)return notify('一次最多比较 3 个岗位，请先移除一项');
    else w.picked.push(id);
  } else if(action==='remove')w.picked=[];
  else if(action==='prev'||action==='next') {
    w.limit+=action==='next'?cap:-cap;
    pageChange=true;
  } else if(action==='reset'||action==='all') {
    workSearch(state);
    state.query=search.value='';
    if(action==='reset')state.work=boardState(state.view,location.hash);
  } else return;
  const oldTop=el.getBoundingClientRect().top;
  const fromComparison=el.closest('.w-compare');
  render();
  if(pageChange)return jump('.w-filters select');
  if(fromComparison)return jump('.w-compare');
  const target=field?byClass(`[data-w-field="${field}"]`):byClass(`[data-w-act="${action}"][data-w-key="${CSS.escape(key)}"]`);
  if(target) {
    target.focus({preventScroll:true});
    if(action==='pick')window.scrollBy(0,target.getBoundingClientRect().top-oldTop);
  }
}

export {installReports} from './pay-history.js?v=55';
export const reportFailure=()=>reportError;
export {workPage,workAction,workSearch};
