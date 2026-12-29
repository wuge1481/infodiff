// A visitor checks one small public file. Existing tabs only redraw after a real change.
const minute=60000;
const refreshMinutes=value=>['0','5','10','30','60'].includes(value)?Number(value):5;
function releaseOf(meta) {
  const time=Date.parse(meta?.updatedAt),{shell,data}=meta?.release||{};
  if(!Number.isFinite(time))return null;
  return {time,shell:Number.isSafeInteger(shell)&&shell>0&&shell<1e8?shell:0,
    data:typeof data==='string'&&/^[a-f0-9]{24}$/.test(data)?data:''};
}
function changed(old,next) {
  return !!next&&(!old||next.time>old.time||next.time===old.time&&!!next.data&&next.data!==old.data);
}
function updateURL(href,shell) {
  const target=new URL(href);
  target.searchParams.set('_edition',shell);
  return target.href;
}

function initUpdates({prefs,refresh,setRevision,usedOffline,notify}) {
  const $=s=>document.querySelector(s);
  const button=$('#updateReady'),info=$('#refreshInfo');
  const url=new URL(location.href);
  const shell=Number(new URL($('script[src*="app.js?v="]').src).searchParams.get('v'));
  if(url.searchParams.has('_edition')&&Number(url.searchParams.get('_edition'))<=shell) {
    url.searchParams.delete('_edition');
    history.replaceState(history.state,'',url);
  }
  const online=()=>navigator.onLine!==false&&!document.hidden;
  const preference=()=>refreshMinutes(prefs.get('refresh','5'));
  let last=null,pending=null,reading=false,checking=null,updated=0,checked=0,active=0,timer,idle,registration;
  const shellDue=()=>pending?.shell>shell;
  const setStatus=text=>{info.textContent=text;};
  function drafts() {
    if($('#main [data-hour-draft]')||shellDue()&&$('[data-hardware-draft]'))return true;
    return [...document.querySelectorAll('#main form textarea,#main form input:not([type=radio],[type=checkbox],[type=hidden])')].some(el=>el.value!==el.defaultValue);
  }
  function paused() {
    return !online()||Date.now()-active<2500||scrollY>100||!!$('dialog[open], #qaPanel:not([hidden]), #main details[open][data-reading]')||
      !!document.activeElement?.matches('input,select,textarea,[contenteditable]')||!!window.getSelection()?.toString()||
      drafts()||shellDue()&&!!($('#qaInput').value||$('#qaMessages').childElementCount||$('#search').value);
  }
  function indicate() {
    button.hidden=!pending;
    button.textContent=shellDue()?'有新版 · 更新页面':'有新内容 · 更新';
  }
  function updateWorker(force=false) {
    if(registration&&(force||Date.now()-updated>=60*minute)) {
      updated=Date.now();
      registration.update().catch(()=>{});
    }
  }
  async function upgrade(force) {
    const next=pending.shell;
    updateWorker(true);
    // Mixed CDN releases must not cause a reload loop or interrupt a draft.
    if(Number(new URL(location.href).searchParams.get('_edition'))===next&&!force)return;
    const request='./index.html?page='+next;
    const res=await fetch(request,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(9000)});
    if(!res.ok||!(await res.text()).includes('src="./app.js?v='+next+'"'))throw Error('等待首页同步');
    if(!force&&(!preference()||paused()))return;
    location.replace(updateURL(location.href,next));
  }
  async function apply(force=false) {
    if(reading||!force&&(!pending||!preference()||paused()))return;
    if(force&&(drafts()||shellDue()&&($('#qaInput').value||$('#qaMessages').childElementCount))) {
      if(!confirm('更新会清除未保存的输入或本页对话。确认更新吗？'))return;
    }
    reading=true;
    const next=pending;
    try {
      if(shellDue()) {
        await upgrade(force);
        return;
      }
      if(next)setRevision(next.data,true);
      const ok=await refresh(force?null:()=>!!preference()&&!paused());
      if(ok&&next&&next===pending) {
        last=next;
        pending=null;
        indicate();
        setStatus('已同步至 '+new Date(last.time).toLocaleString('zh-CN'));
      }
    } catch {
      if(force)notify('新版正在同步，请稍后再试');
    } finally {
      if(next)setRevision(next.data);
      reading=false;
    }
  }
  async function probe() {
    if(checking)return checking;
    checking=(async()=>{
      try {
        const res=await fetch('./data/meta.json?check='+Math.floor(Date.now()/minute),
          {cache:'no-store',redirect:'error',signal:AbortSignal.timeout(9000)});
        if(res.ok)return releaseOf(await res.json());
      } catch { /* A failed probe never acknowledges a release. */ }
      return null;
    })();
    try {return await checking;} finally {checking=null;}
  }
  async function check(force=false,immediate=false) {
    if(!force&&(!preference()||!online()||!immediate&&Date.now()-checked<20000))return;
    checked=Date.now();
    updateWorker(force);
    const next=online()?await probe():null;
    if(!force&&!preference())return;
    if(next&&(next.shell>shell||changed(last,next)||usedOffline()||$('#main [data-retry]'))&&(!pending||next.time>=pending.time)) {
      pending=next;
      indicate();
    }
    if(!next)setStatus('暂时无法检查更新，保留已读内容');
    else if(!pending)setStatus('已检查 · '+new Date(checked).toLocaleTimeString('zh-CN'));
    else setStatus(shellDue()?'发现新版页面':'有新数据，空闲时更新');
    if(force||next&&pending)await apply(force);
  }
  function configure() {
    clearInterval(timer);
    const minutes=preference();
    if(minutes)timer=setInterval(()=>check(false,true),minutes*minute);
    else {
      pending=null;
      indicate();
      setStatus('已关闭定时检查，可手动刷新');
    }
  }
  function touching() {
    active=Date.now();
    if(!pending)return;
    clearTimeout(idle);
    idle=setTimeout(()=>apply(),2700);
  }
  async function start() {
    if('serviceWorker' in navigator&&location.protocol!=='file:') {
      const existing=navigator.serviceWorker.controller;
      navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(reg=>{
        registration=reg;
        updated=Date.now();
      }).catch(()=>{});
      navigator.serviceWorker.addEventListener('controllerchange',()=>{
        if(existing)check(false,true);
      });
    }
    button.onclick=()=>apply(true);
    $('#refreshBtn').onclick=()=>check(true);
    configure();
    document.addEventListener('click',event=>{
      const details=event.target.closest?.('#main summary')?.parentElement;
      if(details)details.toggleAttribute('data-reading',!details.open);
    },true);
    for(const key of ['pointerdown','keydown','input','scroll','focusout','close','toggle'])
      document.addEventListener(key,touching,{passive:true,capture:true});
    window.addEventListener('online',()=>check(false,true));
    window.addEventListener('focus',()=>check());
    window.addEventListener('pageshow',e=>{if(e.persisted)check(false,true);});
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)check(false,true);});
    if(!online())return;
    // Bound the critical path on slow networks. The initial view can always use cached files.
    const call=probe();
    const initial=await Promise.race([call,new Promise(resolve=>setTimeout(resolve,1250))]);
    if(initial) {
      checked=Date.now();
      last=initial;
      setRevision(last.data);
      if(preference())setStatus('当前数据 · '+new Date(last.time).toLocaleString('zh-CN'));
      if(initial.shell>shell&&preference()) {
        pending=initial;
        indicate();
        apply();
      }
    } else call.then(value=>{if(value)check(false,true);});
  }
  return {start,configure,check};
}

export {initUpdates,releaseOf,changed,refreshMinutes,updateURL};
