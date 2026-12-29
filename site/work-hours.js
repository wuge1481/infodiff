import {esc,external,matches} from './ui.js?v=48';
import {national} from './work-data.js?v=48';
import {careerEntry,careerDetail} from './career-guide.js?v=48';
import {catalog,wages,surveys,latestYear,groups,ranked,roleSearch} from './work-core.js?v=48';
import {hoursByYear} from './hour-data.js?v=48';

const modes={industry:'行业榜',jobs:'岗位试算',compare:'两份工作对比'};
const sort={hourly:'折合时薪高',salary:'年工资高',hours:'周工时短',long:'长工时占比低'};
const years=Object.keys(hoursByYear).map(Number).sort((a,b)=>b-a);
const pct=n=>n.toFixed(2)+'%';
const money=n=>Math.round(n).toLocaleString('zh-CN');
const sourceLink=(url,label)=>external(url,esc(label)+' ↗');
const limit=20;
export function hourState(hash=''){
  const [,,mode,src,code]=hash.split('/');
  const source=Object.hasOwn(surveys,src)?src:'gd';
  const focus=wages[source].find(r=>String(r[0])===code)?.[0];
  return {mode:Object.hasOwn(modes,mode)?mode:'industry',year:years[0],sector:'non',by:'hourly',page:0,
    source,schedule:source==='gd'?'role':'40',focus,choices:examples()};
}
const positive=n=>Number.isFinite(n)&&n>0;
function hourly(annual,weekly){return annual/(52*weekly);}
export function industryHours(year,sector){
  const data=hoursByYear[year];
  if(!data||!['non','private'].includes(sector))return [];
  const sheet=catalog?.yearbook.editions.get(year)?.[sector]?.rows[0];
  return national.flatMap(([name,,non,,priv],i)=>{
    const salary=sheet?sheet[i]:+year===2024?(sector==='non'?non:priv):null;
    const hours=data.hours[i],long=data.long[i];
    if(!positive(salary)||!positive(hours))return [];
    return [{id:i,name,salary,hours,long,hourly:hourly(salary,hours)}];
  });
}
export function roleHours(h){
  const data=hoursByYear[h.year];
  // Only the original detailed Guangdong occupation codes encode these groups.
  const refs=h.source==='gd'&&h.schedule==='role';
  if(!data||!Object.hasOwn(wages,h.source))return [];
  return wages[h.source].flatMap(r=>{
    const group=refs?Math.floor(r[0]/1000):0;
    const hours=refs&&group>0?data.occupationHours[group]:Number(h.schedule);
    if(!positive(r[4])||!positive(hours)||hours>168)return [];
    return [{id:r[0],name:r[1],salary:r[4],hours,group,long:refs?data.occupationLong[group]:null,
      hourly:hourly(r[4],hours),role:r}];
  });
}
export function hourRank(h,q=''){
  const jobs=h.mode==='jobs';
  const rows=jobs?roleHours(h):industryHours(h.year,h.sector).filter(r=>r.id!==0);
  const by=Object.hasOwn(sort,h.by)&&rows.every(r=>r[h.by]!=null)?h.by:'hourly';
  const score=r=>by==='hourly'?Math.round(r.hourly*100):r[by];
  return ranked(rows,score,['hours','long'].includes(by),r=>r.salary).filter(({row})=>{
    if(jobs&&h.focus&&!q)return row.id===h.focus;
    return jobs?roleSearch(row.role,q,h.source):matches(q,row.name);
  });
}
function examples(){
  return [{label:'示例',salary:'120000',hours:'40',days:'5',commute:'60',weeks:'52'},
    {label:'示例',salary:'144000',hours:'55',days:'6',commute:'40',weeks:'52'}];
}
const fields={salary:['税前年薪（元）',1,1e9],hours:['每周工作（小时）',0.1,168],days:['每周到岗（天）',0,7],
  commute:['每天往返（分钟）',0,1440],weeks:['全年出勤（周）',1,52]};
export function offerValue(offer){
  const values={};
  for(const [key,[,min,max]] of Object.entries(fields)){
    const raw=String(offer?.[key]??'').trim(),n=Number(raw);
    if(!raw||!Number.isFinite(n)||n<min||n>max)return null;
    values[key]=n;
  }
  const {salary,hours,days,commute,weeks}=values;
  const weekly=hours+days*commute/60;
  if(weekly>168)return null;
  return {salary,time:weekly*weeks,hourly:salary/(hours*weeks),net:salary/(weekly*weeks)};
}
function comparison(h){
  const [a,b]=h.choices.map(offerValue);
  if(!a||!b)return '<p>请补齐两个方案的有效数值。每周工作和通勤合计不超过 168 小时。</p>';
  const diff=b.time-a.time,amount=b.salary-a.salary;
  const gap=b.salary-a.net*b.time;
  return `<div class="hc-values">${[a,b].map((v,i)=>`<div><small>${i?'B':'A'} · 含通勤每小时</small>
    <strong>${v.net.toFixed(2)} <small>元</small></strong>仅工作 ${v.hourly.toFixed(2)} 元/时 · 年占用 ${money(v.time)} 小时</div>`).join('')}</div>
    <p>B 相比 A，年薪${!amount?'相同':(amount>0?'多 ':'少 ')+money(Math.abs(amount))+' 元'}，全年${!diff?'占用时间相同':(diff>0?'多花 ':'节省 ')+money(Math.abs(diff))+' 小时'}。
    ${Math.abs(gap)<.5?'计入通勤后两者每小时回报相同。':`按 A 的每小时回报，B 年薪需达到 ${money(a.net*b.time)} 元，当前${gap>0?'高出':'还差'} ${money(Math.abs(gap))} 元。`}</p>`;
}
const choiceTitle=v=>v.label+(v.adjusted?' · 已调整':'');
function compare(h){
  return `<div class="hc-note">可先在行业或岗位榜点「放入 A / B」，也可直接改数字。周工时包含加班，到岗天数只用于计算通勤，远程办公填 0 天。数字只在当前页面计算，不进分享链接。</div>
    <form class="hc-fields" data-reading autocomplete="off">${h.choices.map((v,i)=>`<fieldset><legend>${i?'B':'A'} · ${esc(choiceTitle(v))}</legend>
    ${Object.entries(fields).map(([k,[label,min,max]])=>`<label>${label}<input type="number" inputmode="decimal" min="${min}" max="${max}" step="any" data-hour="${k}" data-offer="${i}" required value="${esc(v[k])}"></label>`).join('')}</fieldset>`).join('')}</form>
    <div class="hc-output" role="status">${comparison(h)}</div><div class="hc-note">按年薪 ÷〔（周工时 ＋ 周通勤）× 出勤周数〕估算。可自行扣除休假周，未折算福利与支出。 ${btn('reset','恢复示例')}</div>`;
}
export function offerInput(el,state,main){
  const h=state.work?.hours,{hour,offer}=el.dataset;
  if(!h||h.mode!=='compare'||!Object.hasOwn(fields,hour)||!['0','1'].includes(offer))return;
  const v=h.choices[offer];
  v[hour]=el.value;
  v.adjusted=true;
  const legend=el.closest('fieldset').querySelector('legend');
  legend.textContent=(offer==='0'?'A':'B')+' · '+choiceTitle(v);
  el.closest('.hc').setAttribute('data-hour-draft','');
  main.querySelector('.hc-output').innerHTML=comparison(h);
}
const btn=(k,l,attrs='')=>`<button type="button" data-w-act="hour" data-w-key="${esc(k)}" ${attrs}>${l}</button>`;
const select=(k,title,opts,val)=>`<label class="w-select"><span>${title}</span><select data-w-field="hour-${k}" aria-label="${title}">${Object.entries(opts).map(([id,label])=>`<option value="${esc(id)}" ${String(val)===id?'selected':''}>${esc(label)}</option>`).join('')}</select></label>`;
const ref=h=>h.source==='gd'&&h.schedule==='role';
function sources(h){
  const yr=h.year+1;
  const url=catalog?.yearbook.editions.get(h.year)?.[h.sector]?.url;
  return `<details class="hc-note" data-reading><summary>算法、样本差异与四张工时原表</summary>
    <p>行业用同年城镇单位税前年平均工资，岗位用所选调查表的年工资中位数。两者分别除以周工时 × 52。未扣假期，也未并入福利。折合值按分并列，合计不参与排名。</p>
    <p>工时来自全国城镇就业人员的调查周，覆盖范围与工资样本不同。私营、非私营沿用同一行业工时。长工时列为原表「48 小时以上」档的人员占比。不能据此推定某个用人单位或细分工种的实际工时、时薪。</p>
    <p>《中国劳动统计年鉴》${yr}，${h.year} 年调查。经中国劳动数据台查阅。${hoursByYear[h.year].tables.map((code,i)=>sourceLink(`https://dashboard.laodongqushi.com/yearbook/${yr}/${code}/`,['行业周均','行业分布','职业分布','职业周均'][i]+' '+code)).join('　')}</p>
    <p>${h.mode==='jobs'?sourceLink(surveys[h.source][2],surveys[h.source][1]):sourceLink(url||'https://www.stats.gov.cn/sj/zxfb/202505/t20250516_1959826.html','国家统计局 · 工资原表')}</p></details>`;
}

function board(h,q){
  const jobs=h.mode==='jobs',useRef=!jobs||ref(h);
  const list=hourRank(h,q),all=industryHours(h.year,h.sector)[0];
  const schedules={40:'40 小时',45:'45 小时',48:'48 小时',55:'55 小时',60:'60 小时'};
  if(h.source==='gd')schedules.role='按职业大类';
  const order=useRef?sort:{hourly:sort.hourly,salary:sort.salary};
  const yearOptions=Object.fromEntries(years.filter(y=>jobs||catalog?.yearbook.editions.has(y)||y===2024).map(y=>[y,y+' 年']));
  const last=Math.max(0,Math.ceil(list.length/limit)-1);
  h.page=Math.min(h.page,last);
  const max=Math.max(1,...list.map(({row})=>row.hourly));
  const selected=h.choices.filter(x=>x.tag);
  return `<div class="w-filters">
    ${jobs?select('source','工资表',Object.fromEntries(Object.entries(surveys).map(([k,s])=>[k,s[0]])),h.source)+select('schedule','周工时',schedules,h.schedule):select('sector','单位',{non:'非私营',private:'私营'},h.sector)}
    ${useRef?select('year',jobs?'工时年':'同年对照',yearOptions,h.year):''}
    ${select('by','排序',order,h.by)}
    <button type="button" data-w-act="find" class="w-find">搜索</button><span role="status">${list.length} ${jobs?'个岗位':'个行业'}</span></div>
    <div class="hc-note">${jobs?`${latestYear(h.source)} 年岗位工资中位数 × ${useRef?h.year+' 年全国职业大类工时':'假设每周工作 '+h.schedule+' 小时'}。${useRef?'大类相同的岗位共用工时与长工时占比。':'同样工时下，折合时薪与年薪排序一致。'}仅作情景试算。`:
    `${h.year} 年城镇${h.sector==='non'?'非私营':'私营'}单位平均工资 ÷（同行业周均工时 × 52）。两类调查样本有差别，工时未按单位类型拆分。`}</div>
    ${!jobs&&all?`<div class="hc-base"><b>全国合计 · 对照</b><span>折合 <strong>${all.hourly.toFixed(2)}</strong> 元/时</span><span>周均 ${all.hours.toFixed(1)} 小时</span><span>长工时 ${pct(all.long)}</span></div>`:''}
    ${selected.length?`<div class="hc-tray">${h.choices.map((a,i)=>a.tag?`<span>${i?'B':'A'} · ${esc(choiceTitle(a))}</span>`:'').join('')}${btn('compare','打开对比 →')}</div>`:''}
    ${q||jobs&&h.focus?`<div class="w-filtered">${q?'搜索「'+esc(q)+'」 · 保留组内名次':'已定位岗位 · 保留组内名次'} ${btn('all','查看全部 ×')}</div>`:''}
    ${list.slice(h.page*limit,(h.page+1)*limit).map(({row:r,rank})=>{
      const tag=tagFor(h,r);
      return `<article class="hc-row"><span class="hc-rank">${rank}</span>
        <div class="hc-name"><b>${jobs?`<a href="#careers/${esc(h.source)}/${r.id}">${esc(r.name)}</a>`:esc(r.name)}</b>
        <span>${r.group?esc(groups[r.group])+' · ':''}${jobs?'年薪中位':'年均'} ${money(r.salary)} 元${jobs?' · '+careerEntry(r.name).kind:''}</span></div>
        <div class="hc-rate"><b>${r.hourly.toFixed(2)}</b> 元/时<i style="width:${(100*r.hourly/max).toFixed(1)}%"></i></div>
        <div class="hc-time">${useRef?'周均':'假设'} ${r.hours.toFixed(1)} 小时<span>${r.long==null?'统一情景':'长工时 '+pct(r.long)}</span></div>
        <div class="hc-add">${['A','B'].map((v,i)=>btn('pick-'+i+'-'+r.id,'放入 '+v,`aria-pressed="${h.choices[i].tag===tag}" aria-label="将${esc(r.name)}放入 ${v}"`)).join('')}</div></article>`;
    }).join('')||'<div class="w-empty">没有匹配项，可切换工资表或搜索关键词。</div>'}
    ${jobs&&h.focus&&!q&&list.length===1?'<div class="w-detail">'+careerDetail(list[0].row.name)+'</div>':''}
    ${last?`<div class="w-pages">${btn('prev','上一页',h.page?'':'disabled')}<span>${h.page+1} / ${last+1}</span>${btn('next','下一页',h.page===last?'disabled':'')}</div>`:''}
    ${sources(h)}`;
}
const tagFor=(h,r)=>[h.mode,h.mode==='jobs'?h.source:h.sector,h.year,r.id,r.salary,r.hours].join('/');
export function hourView(w,q,hash){
  const h=w.hours??=hourState(hash);
  return `<section class="w-panel hc" aria-label="工时性价比"${h.choices.some(v=>v.adjusted||v.tag)?' data-hour-draft':''}>
    <div class="w-info"><div><h2>工时性价比</h2><p>把年薪换算成每一小时的回报，再考虑通勤。</p></div></div>
    <div class="hc-tabs">${Object.entries(modes).map(([k,v])=>btn(k,v,`aria-pressed="${k===h.mode}"`)).join('')}</div>
    ${h.mode==='compare'?compare(h):board(h,q)}</section>`;
}
export function hourAction(el,{state,render,notify,main,search}){
  const h=state.work.hours;
  const key=el.dataset.wKey,field=el.dataset.wField?.slice(5);
  let jump=false;
  if(field){
    const val=el.value;
    if(field==='year'&&Object.hasOwn(hoursByYear,val))h.year=Number(val);
    else if(field==='source'&&Object.hasOwn(surveys,val)){
      h.source=val;
      if(val!=='gd'&&h.schedule==='role')h.schedule='40';
    }else if(field==='sector'&&['non','private'].includes(val))h.sector=val;
    else if(field==='by'&&Object.hasOwn(sort,val))h.by=val;
    else if(field==='schedule'&&['40','45','48','55','60',...(h.source==='gd'?['role']:[])].includes(val))h.schedule=val;
    else return;
    if(h.mode==='jobs'&&!ref(h)&&['hours','long'].includes(h.by))h.by='hourly';
    h.page=0;
    if(field==='source')h.focus=0;
  }else if(Object.hasOwn(modes,key)){
    if(h.mode!==key){
      h.mode=key;
      h.page=0;h.by='hourly';h.focus=0;
      state.query=search.value='';
    }
    jump=true;
  }else if(key==='all'){
    h.focus=0;h.page=0;state.query=search.value='';
  }else if(key==='reset')h.choices=examples();
  else if(key==='prev'||key==='next'){
    h.page=Math.max(0,h.page+(key==='next'?1:-1));jump=true;
  }else{
    const picked=/^pick-([01])-(\d+)$/.exec(key);
    if(!picked)return;
    const r=hourRank(h,state.query).find(it=>it.row.id===+picked[2])?.row;
    if(!r)return;
    const i=Number(picked[1]);
    const label=r.name+' · '+(h.mode==='jobs'?surveys[h.source][0]+' '+latestYear(h.source):h.year+' 年'+(h.sector==='non'?'非私营':'私营'));
    // A newly selected job must not inherit a commute from the example above it.
    const prior=h.choices[i];
    const schedule=prior.adjusted?{days:prior.days,commute:prior.commute,weeks:prior.weeks,adjusted:true}:
      {days:'5',commute:'0',weeks:'52'};
    h.choices[i]={...schedule,label,tag:tagFor(h,r),salary:String(r.salary),hours:String(r.hours)};
    notify('已放入 '+(i?'B':'A')+'，可在「两份工作对比」调整通勤和排班');
  }
  const anchor=el.getBoundingClientRect().top;
  history.replaceState(null,'','#careers/hours'+(h.mode==='industry'?'':'/'+h.mode)+(h.mode==='jobs'?'/'+h.source+(h.focus?'/'+h.focus:''):''));
  render();
  const target=main.querySelector(jump?'[data-w-key="'+h.mode+'"]':field?'[data-w-field="hour-'+field+'"]':'[data-w-key="'+CSS.escape(key)+'"]');
  if(target){
    target.focus({preventScroll:true});
    if(jump)target.scrollIntoView({block:'start'});
    else if(key?.startsWith('pick-'))window.scrollBy(0,target.getBoundingClientRect().top-anchor);
  }
}
