import {replayV2} from './consensus-v2.js?v=53';
import {sourceDefinitions as ballots,rankPool,geckoCredit} from './consensus.js?v=53';
import {newBook,takeSnapshot,validCatalog,validBook,summarize,dateOK,shaOK} from './track-record.js?v=53';

const modes={rank:'排名变化',score:'能力变化',price:'价格走势',compare:'版本对比'};
const periods={7:'7 天',30:'30 天',90:'90 天',all:'全部',custom:'自选'};
const presets=[
  ['GPT Astra','openai/gpt-6.3-astra','openai/gpt-6.2-astra'],
  ['Claude Opus','anthropic/claude-opus-5.6','anthropic/claude-opus-5.5'],
  ['DeepSeek Flash','deepseek/deepseek-v4.1-flash-1214','deepseek/deepseek-v4.1-flash-1017'],
  ['Gemini Flash','google/gemini-3.8-flash','google/gemini-3.7-flash'],
  ['Kimi K3','moonshotai/kimi-k3.1-pro','moonshotai/kimi-k3'],
  ['Claude Fable','anthropic/claude-fable-5.2','anthropic/claude-fable-5.1'],
  ['Claude Sonnet','anthropic/claude-sonnet-5.6','anthropic/claude-sonnet-5.5'],
  ['GLM','z-ai/glm-5.4','z-ai/glm-5.3']
];
const finite=Number.isFinite;
const priceLabels={input:'输入单价',output:'输出单价',mix:'100 万输入 + 25 万输出'};
const MS=86400000;
const byDays=(day,n)=>new Date(Date.parse(day)+n*MS).toISOString().slice(0,10);
const labelTime=at=>new Date(Date.parse(at)+8*3600000).toISOString().slice(11,19);
const sourceURL=s=>shaOK(s?.sha)?'https://github.com/wuge1481/infodiff/blob/'+s.sha+'/site/data/airank.json':'';
function trendState(fragment='') {
  const p=new URLSearchParams(fragment.slice(0,2400));
  const get=k=>(p.get(k)||'').slice(0,540);
  return {...(dateOK(get('from'))?{from:get('from')}:{}),a:get('a'),b:get('b'),mode:Object.hasOwn(modes,get('mode'))?get('mode'):'rank',metric:get('metric'),
    range:Object.hasOwn(periods,get('range'))?get('range'):'30',on:get('on')==='latest'||dateOK(get('on'))?get('on'):'',
    rev:/^[a-f0-9]{40,64}$/.test(get('rev'))?get('rev'):'',to:dateOK(get('to'))?get('to'):''};
}
function trendLink(config) {
  const p=new URLSearchParams();
  for(const key of ['a','b','mode','metric','range','from','to','on','rev'])if(config[key])p.set(key,config[key]);
  return '#trends/'+p;
}
function bounds(catalog,cfg) {
  const first=catalog.months[0].start,last=catalog.months.at(-1).end;
  const end=cfg.to&&cfg.to>=first&&cfg.to<last?cfg.to:last;
  const start=cfg.range==='all'?first:cfg.range==='custom'?(cfg.from&&cfg.from<=end?cfg.from:first):byDays(end,1-Number(cfg.range));
  return {start:start<first?first:start,end,last,first};
}
async function loadTrends(load,cfg,previous) {
  try {
    const catalog=await load('ai-history');
    if(!validCatalog(catalog))throw Error('历史目录缺失');
    const {start,end}=bounds(catalog,cfg);
    const months=catalog.months.filter(m=>m.end>=start&&m.start<=end);
    if(!months.length)return {catalog,books:[],missing:[]};
    const pages=await Promise.all(months.map(async month=>{
      try {
        const page=await load('ai-history-'+month.key);
        if(validBook(page)&&page.month===month.key)return page;
      } catch { /* 其余月份仍可查看 */ }
      return null;
    }));
    const books=pages.filter(Boolean);
    const missing=months.filter((m,i)=>!pages[i]||Object.entries(summarize(pages[i])).some(([k,v])=>m[k]!==v)).map(m=>m.key);
    if(!books.length||missing.length&&previous?.books?.some(b=>missing.includes(b.month)))throw Error('分卷缺失');
    return {catalog,books,missing};
  } catch (e) {
    if(previous&&!previous.partial)throw e;
    // 为没有历史文件的旧备份显示仅一期的真实数据。
    const now=await load('airank');
    const book=newBook(now.date?.slice(0,7));
    const snap=takeSnapshot(book,now);
    if(!snap)return {books:[],partial:true};
    book.snapshots.push(snap);
    return {books:[book],catalog:{schema:1,method:book.method,months:[summarize(book)]},partial:true,missing:[]};
  }
}
const cache=new WeakMap();
// 按实际采集时刻倒序查找 BenchLM 六源快照。仅这个视图按需取分卷。
export async function lastBenchSnapshot(load,data) {
  const catalog=await load('ai-history');
  if(!validCatalog(catalog))throw Error('历史目录缺失');
  const at=Date.parse(data.benchlm?.updatedAt);
  const end=Number.isFinite(at)&&data.benchlm?.stale?
    new Date(at+8*3600000).toISOString().slice(0,10):data.date;
  let partial=false;
  for(const month of [...catalog.months].reverse()){
    if(month.start>end||!month.rankDays)continue;
    let book;
    try {
      book=await load('ai-history-'+month.key);
      if(!validBook(book)||book.month!==month.key)throw Error('分卷无效');
      if(Object.entries(summarize(book)).some(([k,v])=>month[k]!==v))partial=true;
    } catch {partial=true;continue;}
    const {groups,ids}=unpack({books:[book]});
    for(const [date,entries] of [...groups].reverse()){
      if(date>end)continue;
      for(const s of [...entries].reverse()){
        if(s.backcast||!s.voters.includes('benchlm')||s.voters.length!==6||
           s.v2.active.length!==6||!s.v2.size)continue;
        const items=Array.from(s.v2.byId.values(),r=>({...r,...ids.get(r.id)}));
        return {snapshot:s,items,partial};
      }
    }
  }
  return {items:[],partial};
}
function unpack(data) {
  if(cache.has(data))return cache.get(data);
  const ids=new Map(),metrics=new Map(),groups=new Map();
  for(const b of data.books) {
    for(const [key,[name,unit]] of Object.entries(b.metrics))metrics.set(key,{name,unit});
    for(const s of b.snapshots) {
      const rows=new Map();
      function row(i) {
        const [id,name,company]=b.models[i];
        if(!ids.has(id))ids.set(id,{id,name,company,first:s.date});
        ids.get(id).last=s.date;
        if(!rows.has(id))rows.set(id,{values:new Map()});
        return rows.get(id);
      }
      for(const [i,rank,score,n,best,worst] of s.ranked)Object.assign(row(i),{rank,score,n,best,worst});
      for(const [i,input,output,tier] of s.prices)Object.assign(row(i),{input,output,tier,
        mix:finite(input)&&finite(output)?+(input+output*.25).toFixed(10):null});
      for(const [key,points] of Object.entries(s.series))
        for(const [i,value,rank,extra] of points)row(i).values.set(key,{value,rank,extra});
      if(!groups.has(s.date))groups.set(s.date,[]);
      let replay;
      // 旧分卷保持原样，仅在查看标准分时按当时的参照池回算一次。
      groups.get(s.date).push({...s,rows,get v2(){return replay??=replayV2(this);}});
    }
  }
  const all={ids,metrics,groups};
  cache.set(data,all);
  return all;
}
// 仅固定 A、B 都有日终名次的日期。每个候选自己的评测集合也取交集，再按总榜 v1 重算。
function commonPool(days,ids) {
  const overlap=days.filter(s=>ids.every(id=>s.rows.get(id)?.rank));
  const fixed=new Map();
  if(overlap.length<2)return {fixed,size:0,count:overlap.length};
  const pool=[];
  for(const id of overlap[0].rows.keys()) {
    const rows=overlap.map(s=>s.rows.get(id));
    if(rows.some(r=>!r?.rank))continue;
    const shared=ballots.filter(b=>rows.every(r=>{
      const e=r.values.get(b.key);
      return e&&!e.extra;
    }));
    const primary=shared.filter(b=>b.primary).length;
    if(shared.length>=3&&primary>=2)pool.push({id,name:id,shared,primary,count:shared.length});
  }
  let size=0;
  for(const s of overlap) {
    const rows=pool.map(r=>({...r,results:new Map(r.shared.map(b=>[b.key,{score:s.rows.get(r.id).values.get(b.key).value}]))}));
    const {ranked}=rankPool(rows);
    const result=new Map(ranked.map(r=>[r.id,{rank:r.rank,score:r.score,n:r.pairs.size,keys:r.shared.map(b=>b.key)}]));
    fixed.set(s,result);
    size=ranked.length;
  }
  return {fixed,size,count:overlap.length};
}
function measurement(mode,key,s,id,cohort) {
  const r=s?.rows.get(id);
  if(!r)return null;
  if(mode==='price')return r[key]??null;
  if(key==='v2')return s.v2.byId.get(id)?.[mode]??null;
  if(key==='fixed')return cohort?.fixed.get(s)?.get(id)?.[mode]??null;
  if(key==='index')return r[mode]??null;
  const e=r.values.get(key);
  return (mode==='rank'?e?.rank:e?.value)??null;
}
function choicesFor(mode,ids,observations,metrics) {
  if(mode==='compare')return [];
  if(mode==='price')return Object.entries(priceLabels).map(([key,name])=>({key,name,unit:'$'}));
  const items=[{key:'index',name:mode==='rank'?'信息差总榜 v1':'本站相对得分 v1',unit:''},
    {key:'v2',name:mode==='rank'?'信息差总榜 v2':'v2 标准分',unit:''},
    {key:'fixed',name:mode==='rank'?'固定对手排名 v1':'固定对手得分 v1',unit:''}];
  const sorted=[...new Set(['intelligence','benchGecko','benchlm','epoch','valsIndex','simpleBench','arcPrize',
    ...[...metrics.keys()].sort((a,b)=>a.localeCompare(b,'en'))])];
  for(const key of sorted) {
    if(!metrics.has(key))continue;
    const n=ids.filter(id=>observations.some(s=>finite(measurement(mode,key,s,id)))).length;
    if(n)items.push({key,...metrics.get(key),n});
  }
  return items;
}

function buildTrend(data,options={}) {
  const cfg={...trendState(),...options};
  if(!data.books?.length)return null;
  const {ids,metrics,groups}=unpack(data);
  const window=bounds(data.catalog,cfg);
  const dates=[...groups.keys()].filter(day=>day>=window.start&&day<=window.end);
  if(!dates.length)return null;
  const days=dates.map(day=>groups.get(day).at(-1)),observations=dates.flatMap(day=>groups.get(day));
  const found=new Set(observations.flatMap(s=>[...s.rows.keys()]));
  const models=[...ids.values()].filter(r=>found.has(r.id));
  const latest=days.at(-1);
  const order=id=>latest.rows.get(id)?.rank||1e5;
  models.sort((a,b)=>order(a.id)-order(b.id)||a.name.localeCompare(b.name,'en'));
  if(!models.length)return null;
  const pairs=presets.filter(([,a,b])=>found.has(a)&&found.has(b));
  const a=found.has(cfg.a)?cfg.a:pairs[0]?.[1]||models[0].id;
  const solo=cfg.b==='solo'&&cfg.mode!=='compare';
  const b=solo?'solo':found.has(cfg.b)&&cfg.b!==a?cfg.b:pairs.find(([,l,r])=>l===a||r===a)?.slice(1).find(id=>a!==id)||
    models.find(r=>r.id!==a)?.id||'';
  const selected=b&&!solo?[a,b]:[a];
  const changed=!!(cfg.a&&cfg.a!==a||cfg.b&&cfg.b!=='solo'&&cfg.b!==b);
  Object.assign(cfg,{a,b});
  const choices=choicesFor(cfg.mode,selected,observations,metrics);
  const choice=choices.find(x=>x.key===cfg.metric)||(!cfg.metric&&cfg.mode==='score'?
    choices.find(x=>['benchGecko','benchlm'].includes(x.key)&&latest.voters.includes(x.key)&&x.n===selected.length)||
    choices.find(x=>x.n===selected.length)||choices.find(x=>x.n):null)||choices[0];
  const unavailable=!!(choice&&cfg.metric&&cfg.metric!==choice.key);
  cfg.metric=choice?.key||'';
  const cohort=cfg.metric==='fixed'?commonPool(days,selected):null;
  const values=s=>selected.map(id=>measurement(cfg.mode,cfg.metric,s,id,cohort));
  const lines=selected.map((id,i)=>{
    const series=days.map(s=>({date:s.date,value:measurement(cfg.mode,cfg.metric,s,id,cohort),tier:s.rows.get(id)?.tier,legacy:s.legacy}));
    const hits=series.filter(d=>finite(d.value));
    return {id,i,...ids.get(id),series,hits,start:hits[0],end:hits.at(-1)};
  });
  const chosen=cfg.on==='latest'?days.length-1:dates.indexOf(cfg.on);
  const recentMatch=cfg.mode==='compare'?days.findLastIndex(s=>selected.every(id=>s.rows.has(id))):-1;
  const point=chosen!==-1?chosen:recentMatch!==-1?recentMatch:days.length-1;
  const focus=groups.get(dates[point]).find(s=>cfg.rev&&(cfg.rev===s.sha||cfg.rev===s.digest))||days[point];
  const shifts=days.map((s,i)=>{
    const prev=days[i-1];
    const size=x=>cfg.metric==='v2'?x.v2.size:x.ranked.length;
    const keys=x=>cfg.metric==='v2'?x.v2.active:x.voters;
    if(!prev||!size(prev)||!size(s))return '';
    const n=size(s)-size(prev);
    const change=keys(s).join()!==keys(prev).join();
    return [Math.abs(n)>=3?'参榜 '+size(prev)+' → '+size(s):'',change?'计分来源调整':''].filter(Boolean).join(' · ');
  });
  return {data,cfg,window,dates,days,observations,groups,models,metrics,selected,pairs,lines,choice,choices,cohort,values,
    point,focus,changed,unavailable,shifts};
}
const number=v=>String(+v.toFixed(8));
function format(mode,key,value,unit='') {
  if(!finite(value))return '—';
  if(mode==='rank')return '#'+value;
  if(mode==='price')return '$'+number(value);
  if(key==='v2')return Math.abs(value)<.0005?'0.000':(value>0?'+':'')+value.toFixed(3);
  return (key==='index'||key==='fixed'?value.toFixed(1):number(value))+(unit==='%'?'%':'');
}
function variation(mode,key,start,end,unit='') {
  if(!start||!end)return {text:'暂无记录'};
  if(start.date===end.date)return {text:'仅 1 天'};
  const diff=+(end.value-start.value).toFixed(key==='v2'?3:8);
  if(!diff)return {text:'持平'};
  if(mode==='rank')return {text:(diff<0?'上升 ':'下降 ')+Math.abs(diff)+' 名',good:diff<0};
  if(mode==='price') {
    if((start.tier===-1||end.tier===-1)&&Math.abs(diff)<=(key==='mix'?.00625:.005))return {text:'精度不同'};
    const pct=start.value>0?Math.abs(diff/start.value*100):null;
    return {text:(diff<0?'降 ':'涨 ')+(pct==null||pct<.01?'$'+number(Math.abs(diff)):number(+pct.toFixed(2))+'%'),good:diff<0};
  }
  if(key==='epoch'&&(start.legacy||end.legacy)&&Math.abs(diff)<=.05)return {text:'精度不同'};
  return {text:(diff>0?'+':'−')+number(Math.abs(diff))+(unit==='%'?' 个百分点':unit==='Elo'?' Elo':' 分'),good:diff>0};
}
function compareRows(view,s) {
  const {selected,metrics}=view;
  const row=(mode,key,name,unit='')=>({mode,key,name,unit,values:selected.map(id=>measurement(mode,key,s,id))});
  return [row('rank','index','总榜名次 v1'),row('score','index','本站得分 v1'),
    row('rank','v2','总榜名次 v2'),row('score','v2','v2 标准分'),
    row('price','input','输入 / 百万'),row('price','output','输出 / 百万'),
    ...choicesFor('score',selected,[s],metrics).slice(3).map(m=>row('score',m.key,m.name,m.unit))];
}
function changeEvents(view) {
  const {cfg,lines,choice,days,shifts}=view;
  if(cfg.mode==='compare'||['index','v2'].includes(cfg.metric))
    return days.map((s,i)=>({date:s.date,info:shifts[i]})).filter(m=>m.info).reverse();
  const events=[];
  for(const {i,series} of lines) {
    for(let j=1;j<series.length;j++) {
      const prev=series[j-1],next=series[j];
      if(!finite(prev.value)||!finite(next.value)||byDays(prev.date,1)!==next.date||prev.value===next.value)continue;
      const delta=variation(cfg.mode,cfg.metric,prev,next,choice.unit);
      if(delta.good==null)continue;
      const show=value=>format(cfg.mode,cfg.metric,value,choice.unit);
      events.push({date:next.date,info:(i?'B':'A')+'　'+show(prev.value)+' → '+show(next.value)});
    }
  }
  return events.sort((a,b)=>b.date.localeCompare(a.date));
}
function csvCell(v) {
  const string=String(v??'');
  const safe=typeof v==='string'&&/^[\u0000-\u0020]*[=+\-@＝＋－＠]/.test(string)?"'"+string:string;
  return '"'+safe.replace(/"/g,'""')+'"';
}
function trendCSV(view) {
  const {cfg,lines,cohort,days}=view;
  const rows=[['北京时间日期','快照 UTC','日终','模型 ID','型号','类型','指标','数值','单位','口径','参榜数','可比对手','计分来源','报价说明','来源日期','采集 UTC','原始提交','署名']];
  for(const s of (cohort?days:view.observations)) {
    const items=cfg.mode==='compare'?compareRows(view,s):[
      {...view.choice,mode:cfg.mode,values:view.values(s)}];
    for(const item of items)for(const {id,name,i} of lines) {
      const {key,mode,unit}=item,r=s.rows.get(id),fixed=cohort?.fixed.get(s)?.get(id);
      const calc=['index','fixed','v2'].includes(key);
      const price=mode==='price';
      const basis=key==='v2'?'v2 标准分回算':key==='fixed'?'固定样本回算':calc?(s.backcast?'v1 历史回算':'v1 总榜'):
        price?'OpenRouter 估价':r?.values.get(key)?.extra?'OpenRouter 附带 AA 原分':'原榜';
      const credit=calc?[s.voters.includes('benchGecko')?geckoCredit:s.voters.includes('benchlm')?'BenchLM.ai · CC BY-NC 4.0':'',
        s.voters.includes('valsIndex')?'Vals AI · CC BY 4.0':''].filter(Boolean).join(' / '):
        key==='benchGecko'?geckoCredit:key.startsWith('benchlm')?'BenchLM.ai · CC BY-NC 4.0':key==='valsIndex'?'Vals AI · CC BY 4.0':'';
      rows.push([s.date,s.at,view.groups.get(s.date).at(-1)===s?'是':'否',id,name,modes[mode],item.name,item.values[i],
        mode==='rank'?'名次':price?(key==='mix'?'美元':'美元 / 百万 Token'):unit||'分',basis,
        key==='v2'?s.v2.size:calc?cohort?.size??s.ranked.length:'',calc&&key!=='v2'?(cohort?fixed?.n:r?.n):'',
        key==='v2'?s.v2.byId.get(id)?.keys.join('|'):calc?(cohort?fixed?.keys:s.voters)?.join('|'):'',
        price&&r?.tier!=null?['旧版两位小数','基础报价','阶梯起价'][r.tier+1]:'',
        s.sources[key]?.[0],s.sources[key]?.[1],sourceURL(s),credit]);
    }
  }
  return '\ufeff'+rows.map(row=>row.map(csvCell).join(',')).join('\r\n')+'\r\n';
}

export {modes,periods,trendState,trendLink,loadTrends,buildTrend,format,variation,compareRows,changeEvents,trendCSV,labelTime,sourceURL,byDays,csvCell};
