import {esc} from './ui.js?v=53';
import {format,byDays} from './trend-data.js?v=53';

const finite=Number.isFinite;
const short=date=>date.slice(5).replace('-','/');
const pct=f=>+(100*f).toFixed(4);
const rounded=n=>+n.toFixed(9);
function axis(values,mode) {
  const rank=mode==='rank';
  let min=Math.min(...values),max=Math.max(...values);
  if(min===max) {
    const gap=rank?2:Math.abs(min)*.08||1;
    min=rank?Math.max(1,min-gap):min<0?min-gap:Math.max(0,min-gap);
    max+=gap;
  }
  const raw=(max-min)/4,scale=10**Math.floor(Math.log10(raw));
  const unit=[1,2,2.5,5,10].find(n=>n*scale>=raw&&(!rank||Number.isInteger(n*scale)));
  const step=Math.max(rank?1:1e-8,(unit||10)*scale);
  const low=rank?Math.max(1,Math.floor(min/step)*step):Math.floor(min/step)*step;
  const high=low+Math.max(1,Math.ceil((max-low)/step-1e-9))*step;
  const y=v=>rank?(v-low)/(high-low):(high-v)/(high-low);
  const ticks=Array.from({length:Math.round((high-low)/step)+1},(_,i)=>rounded(low+step*i));
  return {y,ticks};
}
function xAt(dates,day) {
  const start=Date.parse(dates[0]),span=Date.parse(dates.at(-1))-start;
  return span?(Date.parse(day)-start)/span:.5;
}
function segments(series,periodic=false) {
  const parts=[];
  let path=[],previous;
  for(const point of series) {
    if(!finite(point.value)||previous&&(periodic?byDays(previous,45)<point.date:byDays(previous,1)!==point.date)) {
      if(path.length)parts.push(path);
      path=[];
    }
    if(finite(point.value))path.push(point);
    previous=point.date;
  }
  if(path.length)parts.push(path);
  return parts;
}
function pointTitle(view,i) {
  const {cfg,days,choice,lines,values}=view;
  const vs=values(days[i]);
  return days[i].date+'，'+lines.map((l,j)=>l.name+' '+format(cfg.mode,cfg.metric,vs[j],choice.unit)).join('，');
}
function cursor(view,i) {
  const {dates,cfg,lines,choice,days,values}=view;
  const vs=values(days[i]),x=xAt(dates,dates[i]);
  return `<div class="tr-cursor" style="left:${pct(x)}%"><span style="transform:translateX(${-pct(x)}%)">${view.periodic?dates[i].slice(2).replaceAll('-','/'):short(dates[i])}</span></div>
    <div class="tr-tip" style="left:${pct(x)}%;transform:translateX(${-pct(x)}%)">${lines.map((l,j)=>
      `<b class="tr-${j}">${j?'B':'A'}　${format(cfg.mode,cfg.metric,vs[j],choice.unit)}</b>`).join('')}</div>`;
}
function plot(view) {
  const {cfg,lines,choice,dates,point,shifts}=view;
  const values=lines.flatMap(l=>l.hits.map(d=>d.value));
  if(!values.length)return `<div class="tr-zero" role="status">${view.periodic?'本时段没有这两项记录。可切换到全部年份，或选择当期收录的型号。':view.cohort?
    '这段时间没有足够的共同成绩来固定对手。可缩短范围或查看信息差总榜。':
    '选定模型在这个时段没有这项日终记录。可换指标或查阅当天的其他快照。'}</div>`;
  const {y,ticks}=axis(values,cfg.mode),x=day=>xAt(dates,day);
  const vertical=cfg.mode==='rank'?'名次越靠上越好':cfg.mode==='price'?'美元':choice.unit||'分';
  const axisWidth=Math.max(...ticks.map(n=>String(n).length))+(cfg.mode==='rank'?1:0);
  const guides=ticks.map(v=>`<div class="tr-guide" style="top:${pct(y(v))}%"><span>${cfg.mode==='rank'?'#':''}${v}</span></div>`).join('');
  const labels=[],marks=[];
  let last=-1;
  for(const [i,date] of dates.entries()) {
    const loc=x(date);
    if(i===dates.length-1||loc-last>=.155&&1-loc>=.125) {
      const label=dates[0].slice(0,4)!==dates.at(-1).slice(0,4)?date.slice(2).replaceAll('-','/'):short(date);
      const distance=Math.abs(loc-x(dates[point]));
      labels.push(`<span class="tr-date${distance<.08?' tr-near':''}${distance<.2?' tr-close':''}${i>0&&i!==dates.length-1&&labels.length%2?' tr-minor':''}" style="left:${pct(loc)}%;transform:translateX(${-pct(loc)}%)">${label}</span>`);
      last=loc;
    }
    if(shifts[i]&&['index','v2'].includes(cfg.metric)&&dates.length<=90)
      marks.push(`<span class="tr-mark" style="left:${pct(loc)}%" title="${esc(shifts[i])}"></span>`);
  }
  const dots=[];
  const linesSVG=lines.map(({series,i})=>segments(series,view.periodic).map(part=>{
    const points=part.map(p=>{
      const px=x(p.date),py=y(p.value);
      if(series.length<=60||part.length===1||p===part[0]||p===part.at(-1))
        dots.push(`<i class="tr-pin tr-${i}" style="left:${pct(px)}%;top:${pct(py)}%"></i>`);
      return `${pct(px)*10},${pct(py)*3}`;
    }).join(' ');
    if(part.length<2)return '';
    const fill=!i?`<polygon points="${pct(x(part[0].date))*10},300 ${points} ${pct(x(part.at(-1).date))*10},300" fill="url(#tr-wash)" />`:'';
    return `${fill}<polyline points="${points}" vector-effect="non-scaling-stroke" fill="none" class="tr-${i}"/>`;
  }).join('')).join('');
  return `<div class="tr-graph" style="--y-space:${axisWidth}ch" role="slider" tabindex="0" aria-label="${esc(choice.name)}，${vertical}，左右方向键按${view.periodic?'期':'日'}查看"
      aria-valuemin="1" aria-valuemax="${dates.length}" aria-valuenow="${point+1}" aria-valuetext="${esc(pointTitle(view,point))}" data-tr-graph>
    <div class="tr-field" aria-hidden="true">${guides}${labels.join('')}${marks.join('')}
      <svg viewBox="0 0 1000 300" preserveAspectRatio="none">
        <defs><linearGradient id="tr-wash" x1="0" y1="0" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".12"/><stop offset="1" stop-color="currentColor" stop-opacity=".01"/></linearGradient></defs>
        ${linesSVG}</svg>${dots.join('')}
      <div class="tr-overlay">${cursor(view,point)}</div>
    </div>
  </div>`;
}

export {plot,cursor,pointTitle,xAt,segments,axis};
