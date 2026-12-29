import {chip,esc,external} from './ui.js?v=46';

const platforms={
  ani:['AniList','https://anilist.co/anime/'],
  bgm:['Bangumi','https://bgm.tv/subject/'],
  mal:['MyAnimeList','https://myanimelist.net/anime/']
};
const validId=n=>Number.isSafeInteger(n)&&n>0;
const date=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s));
const number=n=>n.toLocaleString('zh-CN');
const labels={all:'多站中位',ani:'AniList',bgm:'Bangumi',mal:'MyAnimeList',spread:'评分分歧'};
const cutoffs={'1':'有评分人数','100':'100+ 人','500':'500+ 人','1000':'1,000+ 人'};
const choices=(list,key,current)=>Object.entries(list).map(([k,v])=>chip(key,k,v,current===k)).join('');

export function readScores(it,entry,today){
  if(!validId(it.id)||it.status==='NOT_YET_RELEASED'||!date(it.start)||!date(today)||it.start>today)return [];
  const data=entry?.start===it.start?entry:{};
  const ratings={ani:{id:it.id,score:it.score/10,count:it.votes,asOf:it.checked,stale:it.old},bgm:data.bgm,mal:data.mal};
  const out=[];
  for(const [key,r] of Object.entries(ratings)){
    if(!r||!validId(r.id)||!Number.isFinite(r.score)||r.score<=0||r.score>10)continue;
    if(key==='mal'&&r.id!==it.idMal)continue;
    if(key!=='ani'&&(!date(r.asOf)||r.asOf>today||r.asOf<it.start))continue;
    const [label,base]=platforms[key];
    const count=validId(r.count)&&r.count<=1e8?r.count:null;
    const archived=key==='mal'&&r.match==='snapshot';
    const stale=!!r.stale||archived&&Date.parse(today)-Date.parse(r.asOf)>7*86400000;
    out.push({key,label,href:base+r.id,score:r.score,count,stale,archived,asOf:date(r.asOf)?r.asOf:'',
      name:key==='bgm'&&typeof r.name==='string'?r.name:''});
  }
  return out;
}
export function scoreLinks(it,minimum=0,used=null){
  const values=it.scores||[];
  if(!values.length)return `<span class="as-pending">${it.status==='NOT_YET_RELEASED'?'尚未开播':'暂无可核实评分'}</span>`;
  return `<div class="as-links">${values.map(r=>{
    const count=r.count?number(r.count)+' 人评分':'人数未公布';
    const hint=r.stale?'旧值':!r.count?'人数未知':r.count<minimum?'样本少':'';
    const active=used?.includes(r.key);
    const title=[r.label+' '+r.score.toFixed(2)+' / 10',count,r.asOf&&(r.archived?'公开档案 ':'采集于 ')+r.asOf,hint].filter(Boolean).join(' · ');
    return external(r.href,`<span title="${esc(title)}"><span>${r.label} ↗</span><strong>${r.score.toFixed(r.key==='mal'?2:1)}</strong>
      <small>${r.count?number(r.count)+' 人':'人数未知'}</small>${r.archived&&!r.stale?`<small>档案 ${esc(r.asOf.slice(5))}</small>`:''}${hint&&r.count?`<small>${hint}${r.stale&&r.asOf?' '+r.asOf:''}</small>`:''}</span>`,'as-one as-'+r.key+(active?' as-in':'')+(hint?' as-excluded':''));
  }).join('')}</div>`;
}

export function rankScores(items,source='all',minimum=100,quarter='all'){
  const seen=new Map();
  for(const it of items)if(quarter==='all'||it.quarter===quarter){
    if(!it.old||!seen.has(it.id))seen.set(it.id,it);
  }
  const rows=[];
  for(const it of seen.values()){
    const scores=it.scores.filter(r=>!r.stale&&r.count>=minimum);
    const single=Object.hasOwn(platforms,source);
    const used=single?scores.filter(r=>r.key===source):scores;
    if(used.length<(single?1:2))continue;
    const sorted=used.map(r=>r.score).sort((a,b)=>a-b);
    const spread=sorted.at(-1)-sorted[0];
    const value=source==='spread'?spread:sorted.length===2?(sorted[0]+sorted[1])/2:sorted[Math.floor(sorted.length/2)];
    rows.push({it,value:Math.round((value+1e-9)*100)/100,spread,used:used.map(x=>x.key)});
  }
  rows.sort((a,b)=>b.value-a.value||b.used.length-a.used.length||a.it.id-b.it.id);
  let rank=0;
  for(const [i,r] of rows.entries()){
    if(!i||rows[i-1].value!==r.value)rank=i+1;
    r.rank=rank;
  }
  return rows;
}
export function scoreView(items,quarters,state,match,poster,data){
  const source=Object.hasOwn(labels,state.sub)?state.sub:'all';
  const min=Object.hasOwn(cutoffs,state.category)?String(state.category):'100';
  const season={all:'跨季度'};
  for(const q of quarters)if(q.key&&q.total)season[q.key]=q.title||q.label||q.key;
  const key=Object.hasOwn(season,state.filter)?state.filter:'all';
  const ranks=rankScores(items,source,+min,key);
  const list=ranks.filter(({it})=>match(it));
  const any=Object.hasOwn(platforms,source);
  const snapshot=data.ratings?.mal?.snapshot;
  const copy=snapshot&&/^[a-f0-9]{40}$/.test(snapshot.revision)&&date(snapshot.date)
    ?external('https://github.com/meesvandongen/anime-dataset/commit/'+snapshot.revision,esc(snapshot.date)+' 档案 ↗'):'';
  const errors={error:'暂时不可用',partial:'部分可用',stale:'沿用旧值',empty:'本期无匹配'};
  const status=['bgm','mal'].flatMap(k=>{
    const r=data.ratings?.[k];
    if(k==='mal'&&copy)return 'MyAnimeList · '+snapshot.date+' 档案补充 '+Number(snapshot.count)+' 部';
    return r&&errors[r.status]?labels[k]+' '+errors[r.status]:[];
  }).join(' · ');
  const count=ranks.length;
  return {count,html:`<section class="as-board"><header class="panel as-head">
    <div class="as-stats"><div><h2>季度口碑榜 <span class="as-tally">${state.query?list.length+' / ':''}${count} 部入榜</span></h2>
    <p>每季取 AniList 热度前 50 部。${any?'按所选平台的分数排序。':source==='spread'?'按合格平台的最高与最低分差排序，分差大表示各站意见不同。':'至少两站达到人数门槛，三站取中间分，两站取平均分。'}</p></div>
    <div>${state.query?list.length+' / ':''}<b>${count}</b> 部入榜</div></div>
    <div class="chips" role="group" aria-label="选择评分来源">${choices(labels,'sub',source)}</div>
    <div class="chips" role="group" aria-label="各站最低评分人数">${choices(cutoffs,'category',min)}</div>
    <div class="chips" role="group" aria-label="季度筛选">${choices(season,'filter',key)}</div>
    <details data-reading><summary>怎么算分，为什么有些作品没有入榜？</summary>
      <p>分数统一为十分制。AniList 的百分制均分除以 10，人数取评分分布总和。Bangumi 取评分人数，MyAnimeList 优先经 Jikan 读取。平台之间不合计人数，也不把热度或追番人数计入评分。</p>
      ${copy?`<p>MyAnimeList 缺项取自 meesvandongen 的 ${copy}。标注的是整表提交日，条目约每周分批更新，实际评分可能更早。只用最近七天内发布的表，同站每部只计一次。</p>`:''}
      <p>按站逐一检查人数门槛，带底色的分数参与排序。缺分、旧值、未开播或无法确认同一季度作品时不参与。最多保留 14 天的跨站旧分供查看。分数保留两位，同分并列。搜索保留原排名。</p>
      <p>采集日 ${esc(data.today||'待更新')}。分数来自不同观众，样本和评分习惯会影响结果。${esc(status)}</p>
    </details>${status?`<p class="note">${esc(status)}</p>`:''}
    </header>
    ${list.map(({it,rank,value,used,spread})=>{
      const meta=[it.start,it.formatLabel,it.studio].filter(Boolean).map(esc).join(' · ');
      const body=`${poster(it.cover)}<span><b>${esc(it.nameCn||it.title)}</b>
        <small>${esc(it.nameCn?it.title:it.titleNative)}</small><small>${meta}</small></span>`;
      return `<article class="as-row panel"><span class="as-rank">${rank}</span>
        ${external(it.siteUrl,body,'as-show')}
        <div class="as-value"><strong>${value.toFixed(2)}</strong><small>${any?labels[source]:source==='spread'?'分差':used.length+' 站 · 差 '+spread.toFixed(2)}</small></div>
        ${scoreLinks(it,+min,used)}</article>`;
    }).join('')||`<p class="panel empty">${count?'当前入榜作品中没有匹配项，请调整关键词。':'当前条件下没有合格评分。可选单站、调整人数门槛或切换季度。'}</p>`}
    </section>`};
}
