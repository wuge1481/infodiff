import {currentPack,loadMap,reclaimStage,removePack,savePack,verifyPack,validateMap} from './rescue-store.js?v=55';

const root=new URL('./',import.meta.url);
const edition=Number(new URL(import.meta.url).searchParams.get('v'));
const $=id=>document.getElementById(id);
const mib=bytes=>(bytes/1048576).toFixed(1)+' MB';
const date=ms=>new Date(ms).toLocaleString('zh-CN',{hour12:false});
const title=$('pack-state'),description=$('pack-when'),note=$('pack-result');
const save=$('pack-save'),test=$('pack-test'),cancel=$('pack-cancel'),remove=$('pack-remove');
const progress=$('pack-progress');
let running=null,available=false;
const show=(message='',bad=false)=>{
  note.textContent=message;note.classList.toggle('rescue-alert',bad);
};
const refresh=async()=>{
  const pack=await currentPack().catch(()=>null);
  title.textContent=pack?'已保存 · 本机':'尚未下载';
  title.classList.toggle('stored',!!pack);
  description.textContent=pack?'数据时间 '+date(pack.index.updatedAt)+' · '+pack.total+' 份，'+mib(pack.bytes)+
    '。包含新闻回看、AI 档案、薪酬表与完整题库。':
    '含新闻、历史回看、AI 榜、职业薪酬、通识课与新番。约 30 MB，按实际文件大小下载。';
  test.hidden=remove.hidden=!pack;
  save.textContent=pack?'更新离线包':'保存离线包';
  save.disabled=!available||!!running;
};
const checkShell=async()=>{
  const reg=await navigator.serviceWorker.getRegistration();
  const ready=reg?.scope===root.href&&reg.active?.scriptURL===new URL('./sw.js',root).href;
  if(ready&&navigator.serviceWorker.controller===reg.active){
    const result=await new Promise(resolve=>{
      const {port1,port2}=new MessageChannel();
      const finish=value=>{clearTimeout(timer);port1.close();resolve(value)};
      const timer=setTimeout(()=>finish(null),6000);
      port1.onmessage=e=>finish(e.data);
      try{reg.active.postMessage('infodiff-shell-check-v1',[port2])}catch{finish(null)}
    });
    if(result?.version===edition&&result.ok)return result.count;
  }
  throw Error('网页外壳还在安装或需要修复。请保持联网，稍后重新打开账号中心再试。');
};
async function job(action,control,exclusive=false){
  const step=(done,total)=>{
    progress.max=total;progress.value=done;
    show((action==='test'?'正在核对 ':'已保存 ')+done+' / '+total+' 份公开数据');
  };
  const options={progress:step,signal:control.signal,edition,exclusive};
  if(exclusive)await reclaimStage();
  if(action==='remove'){
    await removePack();show('已移除离线包，账号和普通浏览记录未改变。');return;
  }
  show('检查离线入口…');
  const count=await checkShell();
  if(action==='test'){
    const pack=await verifyPack(options);
    show('本机自检通过。'+count+' 项网页资源在缓存中，'+pack.total+' 份数据校验一致。本次没有联网下载。');
    return;
  }
  show('正在读取最新公开清单…');
  const map=await loadMap(options);
  const {bytes}=validateMap(map);
  if(navigator.storage?.estimate){
    const info=await navigator.storage.estimate().catch(()=>null);
    if(info&&info.quota-info.usage<bytes)throw Error('浏览器剩余空间不足，请先释放空间。');
  }
  const info=await savePack(map,options);
  show('已核对 '+info.total+' 份公开数据。这次新下载 '+mib(info.fetched)+'。请另存个人账号文件。');
}
async function run(action){
  if(running||!available)return;
  if(action==='remove'&&!confirm('移除本机保存的公开离线包？普通浏览缓存、账号记录和下载文件不受影响。'))return;
  const control=new AbortController();
  running=control;save.disabled=test.disabled=remove.disabled=true;
  progress.value=0;progress.hidden=cancel.hidden=action==='remove';
  let expired=false;
  const timer=setTimeout(()=>{expired=true;control.abort()},8*60*1000);
  try{
    if(navigator.locks?.request)await navigator.locks.request('infodiff-public-pack',{ifAvailable:true},lock=>{
      if(!lock)throw Error('另一个标签页正在管理离线包。');
      return job(action,control,true);
    });
    else await job(action,control);
  }catch(e){
    const message=expired?'下载超时，请检查网络。':control.signal.aborted?'已取消。':
      e.name==='QuotaExceededError'?'存储空间不足。':
      /^[\u3400-\u9fff]/.test(e.message)?e.message:'无法获取本期完整数据，请联网后重试。';
    show(message+(action==='save'?' 原有离线包未被替换。':''),!control.signal.aborted||expired);
  }finally{
    clearTimeout(timer);
    running=null;test.disabled=remove.disabled=false;
    progress.hidden=cancel.hidden=true;
    await refresh();
  }
}
async function initialize(){
  if(window.self!==window.top)return;
  $('rescue-account').addEventListener('click',()=>{
    const button=document.querySelector('[data-act=download]')||document.querySelector('[data-tab=file]');
    const target=button||$('surface');
    target.scrollIntoView({block:'center'});target.focus({preventScroll:true});
  });
  if(location.hash==='#offline'){
    window.addEventListener('load',()=>requestAnimationFrame(()=>$('offline').scrollIntoView()),{once:true});
  }
  try{available=!!(navigator.serviceWorker&&globalThis.caches&&crypto.subtle&&isSecureContext)}
  catch{/* browser policy may disallow these APIs */}
  if(!available){
    title.textContent='浏览器不支持';
    show('可改用独立版，或手动导出加密账号文件。');return;
  }
  save.addEventListener('click',()=>run('save'));
  test.addEventListener('click',()=>run('test'));
  cancel.addEventListener('click',()=>running?.abort());
  remove.addEventListener('click',()=>run('remove'));
  window.addEventListener('pagehide',()=>running?.abort());
  await refresh();
}
initialize();
