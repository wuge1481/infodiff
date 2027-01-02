import {esc,icon,external,matches} from './ui.js?v=54';
import {endpoint,cloudOrigin} from './account-config.js?v=54';
import {pulseKey} from './account-device.js?v=54';
import {startSession} from './account-session.js?v=54';

const art=`<svg class="g-art" aria-hidden="true" viewBox="0 0 390 255" fill="none">
  <defs>
    <linearGradient id="lid" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f7ffd9"/><stop offset="1" stop-color="#b3dd96"/></linearGradient>
    <linearGradient id="shell" x1="1" x2="0" y1="0" y2="1"><stop stop-color="#67b59d"/><stop offset="1" stop-color="#275b5c"/></linearGradient>
  </defs>
  <g transform="rotate(-16 205 128)" stroke="#b0ffdb">
    <ellipse cx="202" cy="132" rx="182" ry="84" opacity=".35"/><ellipse cx="202" cy="132" rx="172" ry="72" stroke-dasharray="2 9" opacity=".6"/>
    <circle cx="55" cy="82" r="4" fill="#d2fc95"/><circle cx="337" cy="189" r="3" fill="#c4ebcd"/>
    <rect x="80" y="82" width="241" height="123" rx="45" fill="#0e312f" opacity=".4" stroke="none"/>
    <rect x="75" y="69" width="241" height="119" rx="43" fill="url(#shell)" stroke="#246660" stroke-width="2"/>
    <rect x="75" y="60" width="241" height="118" rx="43" fill="url(#lid)" stroke="#fbffe8" stroke-width="2"/>
    <rect x="129" y="74" width="132" height="90" rx="12" fill="#1e4844" stroke="#5a9e7f" stroke-width="2"/>
    <rect x="137" y="82" width="116" height="74" rx="6" fill="#113639" stroke="none"/>
    <path d="M138 140l32-28 15 14 23-23 44 40v9q0 3-4 3H142q-4 0-4-4Z" fill="#28736a" stroke="none"/>
    <path d="M138 141l15-12 25 12 22-13 13 7 16-9 23 14v12q0 3-4 3H142q-4 0-4-4Z" fill="#82c6a1" stroke="none"/>
    <circle cx="169" cy="101" r="9" fill="#ffdb85" stroke="none"/>
    <path d="M148 99h7m58 12h16m-8-5h12" stroke="#d8ffec" stroke-linecap="round" stroke-width="2"/>
    <path d="M104 108v23m-11-11h22" stroke="#1c4c44" stroke-width="9" stroke-linecap="round"/>
    <g stroke="#356a57" stroke-width="2"><circle cx="283" cy="129" r="8" fill="#25615c"/><circle cx="298" cy="112" r="8" fill="#ff926c"/></g>
    <path d="M99 148h9m176-58h8" stroke="#5e8d63" stroke-width="4" stroke-linecap="round"/>
  </g>
  <path d="M285 22v22m-11-11h22M62 171v20m-10-10h20m246 7v10m-5-5h10" stroke="#daffab" stroke-width="3" stroke-linecap="round"/>
</svg>`;
const number=new Intl.NumberFormat('zh-CN',{maximumFractionDigits:1});
const dateOnly=unix=>unix?new Date(unix*1000).toLocaleDateString('zh-CN',{year:'numeric',month:'2-digit',day:'2-digit'}):'未提供';
const duration=minutes=>minutes==null?'时长未知':minutes>0&&minutes<60?minutes+' 分钟':number.format(minutes/60)+' 小时';
const scope='时长和运行日期按 Steam 可见记录统计。时长前十的游戏各展示最多三条近况。商店链接会在新窗口打开。';
const filters={all:'全部',played:'玩过',new:'未玩',news:'有动态'};
const groups={all:()=>true,played:g=>g.minutes>0,new:g=>g.minutes===0,news:g=>g.news.length>0};
const collator=new Intl.Collator('zh-CN',{numeric:true,sensitivity:'base'});
const order={
  hours:(a,b)=>(b.minutes??-1)-(a.minutes??-1),
  last:(a,b)=>b.last-a.last,
  name:(a,b)=>collator.compare(a.name,b.name)
};
export function listGames(games,{sort='hours',query='',filter='all'}){
  return games.filter(g=>groups[filter](g)&&matches(query,g.name,g.appid,g.news.map(n=>n.title)))
    .sort((a,b)=>order[sort](a,b)||order.name(a,b)||a.appid-b.appid);
}
function entry(g,max){
  const percent=g.minutes?Math.min(100,Math.max(1,100*g.minutes/max)):0;
  const badge=Array.from(g.name.trim())[0]?.toUpperCase()||'#';
  const news=g.news.length?`<ul>${g.news.map(n=>`<li><time>${dateOnly(n.date)}</time>${esc(n.title)}</li>`).join('')}</ul>`:'';
  return `<details><summary class="g-grid"><span class="g-name">
    <span class="g-emblem" aria-hidden="true">${esc(badge)}</span><span><b>${esc(g.name)}</b>
    ${g.news.length?`<small>${g.news.length} 条动态</small>`:''}</span></span>
    <span class="g-hours">${duration(g.minutes)}
      <svg aria-hidden="true" viewBox="0 0 100 6" preserveAspectRatio="none"><rect width="100" height="6" rx="3" fill="currentColor" opacity=".1"/><rect width="${percent.toFixed(1)}" height="6" rx="3" fill="currentColor"/></svg>
    </span>
    <span class="g-date">${dateOnly(g.last)}</span>${icon('down',16)}</summary>
    <div class="g-detail">${news}<div class="actions">
      ${external('https://store.steampowered.com/app/'+g.appid+'/', '查看商店 '+icon('arrow',14))}
      ${external('https://store.steampowered.com/news/app/'+g.appid, '官方动态 '+icon('arrow',14))}
    </div></div></details>`;
}
export function cover(games,stamp){
  const minutes=games.reduce((t,g)=>t+(g.minutes||0),0);
  const played=games.filter(groups.played).length;
  const age=Date.now()-stamp;
  const when=new Date(stamp).toLocaleString('zh-CN',{hour12:false,month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
  return `<section class="g-cover">
      ${art}<span class="g-kicker">${icon('lock',15)} 仅本账号可见</span>
      <h1>我的游戏库</h1>
      <p class="g-caption">Steam · ${when} 更新 ${age>86400000?'<b class="g-warn"> · 上次成功记录</b>':''}</p>
      <dl class="g-stats">
        <div><dt>拥有游戏</dt><dd>${number.format(games.length)}</dd></div>
        <div><dt>已玩游戏</dt><dd>${number.format(played)}</dd></div>
        <div><dt>累计小时</dt><dd>${games.some(g=>g.minutes!=null)?number.format(minutes/60):'—'}</dd></div>
      </dl></section>`;
}
export function entries(rows,maximum){
  return rows.map(g=>entry(g,maximum||1)).join('');
}
function display({games,stamp},room,hide,check){
  const max=games.reduce((m,g)=>Math.max(m,g.minutes||0),0);
  room.innerHTML=cover(games,stamp)+`<div class="g-controls">
    <h2>全部收藏</h2><div class="g-actions">
      <button class="g-button" type="button" id="check">${icon('refresh',16)}检查更新</button>
      <button class="g-button" type="button" id="hide">${icon('lock',16)}隐藏</button>
    </div></div>
    <div class="g-tools">
      <label class="g-search">${icon('search')}<input id="find" type="search" aria-label="搜索游戏或动态" autocomplete="off" spellcheck="false" maxlength="100" placeholder="搜索游戏或动态"></label>
      <div class="g-pills" role="group" aria-label="筛选游戏">
        ${Object.entries(filters).map(([k,v])=>`<button type="button" data-tab="${k}" aria-pressed="${k==='all'}">${v}</button>`).join('')}
      </div>
      <select id="order" aria-label="排序方式"><option value="hours">游玩时长</option><option value="last">最近运行</option><option value="name">游戏名称</option></select>
    </div>
    <div class="g-panel">
      <div aria-hidden="true" class="g-head g-grid"><span>游戏名称</span><span>累计时长</span><span>最近运行</span></div>
      <div id="games"></div>
      <div class="g-bottom"><span id="result" role="status"></span>
        <div class="g-actions" id="pages"><button id="prev" type="button">上一页</button><button id="next" type="button">下一页</button></div>
      </div>
    </div><p id="scope">${scope}</p>`;
  const q=id=>room.querySelector('#'+id);
  const size=24;
  let page=0,filter='all';
  function render(n=0){
    const items=listGames(games,{filter,query:q('find').value,sort:q('order').value});
    const count=Math.ceil(items.length/size);
    page=Math.max(0,Math.min(count-1,n));
    q('games').innerHTML=entries(items.slice(page*size,(page+1)*size),max)||
      '<div class="g-empty">'+(games.length?'没有符合条件的游戏，试试其他关键词或分类。':'Steam 暂无可见游戏。')+'</div>';
    q('result').textContent='共 '+items.length+' 款'+(count>1?' · 第 '+(page+1)+' / '+count+' 页':'');
    q('pages').hidden=count<=1;
    q('prev').disabled=page===0;q('next').disabled=page>=count-1;
  }
  q('prev').onclick=()=>{render(page-1);q('find').scrollIntoView({block:'center'})};
  q('next').onclick=()=>{render(page+1);q('find').scrollIntoView({block:'center'})};
  q('find').oninput=q('order').onchange=()=>render();
  for(const el of room.querySelectorAll('[data-tab]'))el.onclick=()=>{
    filter=el.dataset.tab;
    for(const b of room.querySelectorAll('[data-tab]'))b.setAttribute('aria-pressed',String(b===el));
    render();
  };
  q('hide').onclick=hide;q('check').onclick=check;
  render();
}
async function init(){
  if(window.self!==window.top)return;
  const room=document.querySelector('#room'),gate=document.querySelector('#gate');
  const info=document.querySelector('#gate-info'),retry=document.querySelector('#resume');
  let session,job=0,visibleStamp=0,timer,expires,manual=false;
  const lock=(text,canTry=true)=>{
    ++job;visibleStamp=0;
    clearInterval(timer);clearTimeout(expires);
    room.hidden=true;
    const query=room.querySelector('input');
    if(query)query.value='';
    room.replaceChildren();
    gate.hidden=false;info.textContent=text;retry.hidden=!canTry;
  };
  const active=n=>job===n&&!document.hidden&&!manual;
  const unavailable='暂时无法核对权限。私人库需要联网，页面已隐藏。';
  const expired=()=>lock('登录状态已更改，请重新登录。',false);
  async function show(){
    if(!session||document.hidden||manual)return;
    lock('正在核对账号…',false);
    const n=job,s=session.status();
    if(s.expires<=Date.now())return expired();
    if(!s.service||s.paused||s.file)return lock('请在账号中心连接云端并开启同步。',false);
    try{
      const data=await session.steamRead();
      if(!active(n))return;
      if(!data)return lock('此账号没有已绑定的游戏库。',false);
      if(data.waiting){
        lock('绑定成功。正在等待首次更新，页面会定期检查。');
        timer=setTimeout(show,60000);return;
      }
      visibleStamp=data.stamp;
      gate.hidden=true;room.hidden=false;
      display(data,room,()=>{manual=true;lock('内容已隐藏。再次查看前将重新验证登录状态。');retry.focus()},show);
      const left=s.expires-Date.now();
      if(left<=2147483647)expires=setTimeout(expired,Math.max(0,left));
      timer=setInterval(async()=>{
        if(!active(n))return;
        try{
          const v=await session.steamState();
          if(active(n)&&(!v.bound||v.stamp!==visibleStamp))await show();
        }catch{if(active(n))lock(unavailable)}
      },60000);
    }catch{if(active(n))lock(unavailable)}
  }
  retry.onclick=()=>{manual=false;show()};
  const hide=()=>lock('已隐藏私人内容。');
  window.addEventListener('pagehide',hide);
  window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
  window.addEventListener('infodiff-account-stop',expired);
  window.addEventListener('offline',()=>lock(unavailable));
  window.addEventListener('online',()=>{if(!document.hidden&&!manual)void show()});
  window.addEventListener('storage',e=>{
    if(!e.key||e.key===pulseKey&&!String(e.newValue).startsWith('save-'))expired();
  });
  document.addEventListener('visibilitychange',()=>document.hidden?hide():show());
  if(!endpoint||endpoint!==cloudOrigin)return lock('私人游戏库仅在正式站提供。',false);
  try{session=await startSession()}catch{}
  if(!session)return lock('请先在本浏览器登录已绑定的账号。',false);
  if(document.hidden)hide();else await show();
}
if(typeof document!=='undefined')init();
