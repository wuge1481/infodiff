import {cloudOrigin,endpoint} from './account-config.js?v=54';
import {makeDeviceKey,currentDevice,deviceGeneration} from './account-device.js?v=54';
import {signInLinked,startSession} from './account-session.js?v=54';
import {readInvitation,phonePair,leavePair} from './account-pair.js?v=54';
import {countdown,digits,timePill,safeMessage,icon,spinner} from './pair-ui.js?v=54';
import {esc} from './ui.js?v=54';

const mobile=document.querySelector('#mobile'),net=document.querySelector('#mobile-net');
const button=(step,label,cls='')=>'<button type="button" data-step="'+step+'" class="'+cls+'">'+label+'</button>';
const center='<a href="./account.html">账号中心</a>';
const cancel=button('cancel','取消登录');
const trusted=`<label class="pair-trust">
  <input type="checkbox" id="pair-trust"><span>在这台设备上保持登录 30 天
  <small>不勾选时仅限本标签页，最长 24 小时。</small></span></label>`;
let expected,invite,job,ownerSession,reading=0;
// A slow first upgrade can briefly leave v45 in control. Do not send the
// newly linked device straight back to a page that only knows password login.
let paired=false,navigating=false;
document.addEventListener('click',async e=>{
  const link=e.target.closest('a[href]');
  if(!link||!paired||!navigator.serviceWorker?.controller||e.defaultPrevented||
     e.button!==0||e.metaKey||e.altKey||e.shiftKey||e.ctrlKey)return;
  e.preventDefault();
  if(navigating)return;
  navigating=true;
  const old=async()=>globalThis.caches&&(await caches.keys()).some(key=>{
    const version=/^infodiff-reader-v(\d+)$/.exec(key);
    return version&&Number(version[1])<46;
  });
  try{
    if(await old()){
      net.textContent='已经登录。正在准备新版页面，请保持本页打开…';
      const reg=await navigator.serviceWorker.getRegistration();
      if(reg?.scope===new URL('./',location.href).href&&!reg.installing)reg.update().catch(()=>{});
      for(let i=0;i<60&&await old();i++)await new Promise(r=>setTimeout(r,400));
      if(await old()){
        net.textContent='已保留登录，新版页面仍在下载。请检查网络后再点一次。';
        return;
      }
    }
    location.assign(link.href);
  }catch{location.assign(link.href)}
  finally{navigating=false}
});
function show(title,html,mode=''){
  net.textContent='';
  document.querySelector('.pair-paper').dataset.mode=mode;
  mobile.innerHTML='<h1 tabindex="-1">'+title+'</h1>'+html;
  mobile.querySelector('h1').focus({preventScroll:true});
}
function stop(){
  const f=job;
  job=null;invite=null;
  if(!f)return;
  f.camera?.abort();
  f.clock?.cancel();
  if(!f.signedIn){
    if(f.lock)leavePair(f.lock).catch(()=>{});
    else f.request?.decline().catch(()=>{});
  }
}
function failed(e){
  stop();
  show('登录未完成','<p>'+esc(safeMessage(e))+'</p>'+
    '<div class="pair-actions"><a class="primary" href="./pair.html">重新扫码</a>'+center+'</div>','error');
}
function busy(title,text){
  show(title,'<p>'+text+'</p><div class="pair-progress">'+spinner+'</div>');
}
function landing(){
  const warning=expected?'<p class="pair-note">继续会结束这个浏览器其他标签页之前的登录。</p>':'';
  const camera=!invite;
  show(camera?'扫一扫登录':'在这台设备上登录',
    (camera?'<p>在已登录的电脑上，打开「账号中心」里的「手机扫码登录」，再对准电脑上的二维码。</p>':
      '<p>只接受自己电脑上刚刚生成的二维码。登录后，学习、阅读和偏好会同步到该账号。</p>')+
    warning+trusted+'<div class="pair-actions">'+
    (camera?button('camera',icon('scan')+'开启相机','primary'):button('request','申请登录','primary'))+
    center+'</div><p class="pair-foot">'+(camera?'仅在本机识别二维码，不上传画面。也可以直接用手机系统相机扫码。':
    '如果链接或二维码来自他人，请关闭本页。')+'</p>');
}
async function login(camera,trust){
  if(job||document.hidden||typeof expected!=='string')return;
  const f={};job=f;
  try{
    if(camera){
      f.camera=new AbortController();
      show('对准电脑上的二维码',
        '<div class="pair-view"><video autoplay playsinline muted aria-label="本机相机预览"></video></div>'+
        '<p>把整个二维码放入方框内。识别后会自动向电脑申请登录。</p>'+
        '<div class="pair-actions">'+cancel+'</div>','camera');
      const video=mobile.querySelector('video');
      const {readCamera}=await import('./pair-camera.js?v=54');
      if(job!==f)return;
      const value=await readCamera(video,f.camera.signal);
      if(job!==f)return;
      f.camera=null;
      invite=readInvitation(value);
    }
    busy('正在连接电脑','请保持此页面打开。');
    f.clock=countdown(()=>{if(job===f)failed(Error('二维码已过期。请在电脑上换一个码。'))});
    const request=await phonePair(invite,trust);
    if(job!==f)return;
    invite=null;f.request=request;
    await f.clock.repeat(opt=>request.claim(opt));
    if(job!==f)return;
    show('请在电脑上确认',
      '<p>核对两边的 6 位数字，完全一致时才在电脑上点确认。无需输入数字。</p>'+
      digits(request.code)+'<div class="pair-line"><span class="pair-status">'+spinner+'等待电脑确认</span>'+timePill+'</div>'+
      '<p class="pair-note">请勿将数字告诉别人。如果不是自己在操作，请立即取消。</p>'+
      '<div class="pair-actions">'+cancel+'</div>','match');
    f.clock.set();
    while(job===f){
      await f.clock.wait(1900);
      if(job!==f)return;
      if(document.hidden)continue;
      const r=await f.clock.repeat(opt=>request.receive(opt));
      if(job!==f)return;
      if(!r.envelope)continue;
      busy('正在同步账号','电脑已确认。正在读取加密记录…');
      const key=await makeDeviceKey();
      if(job!==f)return;
      const lock=await f.clock.repeat(opt=>request.open(r.envelope,key,opt));
      if(job!==f){leavePair(lock).catch(()=>{});return}
      f.lock=lock;f.clock.cancel();f.request=null;
      if(await deviceGeneration()!==expected)throw Error('本机账号已变化，请从账号中心重新进入。');
      if(job!==f)return;
      f.activating=true;
      await signInLinked(lock,key,trust,expected,()=>{net.textContent='网络不稳定，正在重新读取…'});
      f.signedIn=true;paired=true;
      if(job!==f)return;
      const session=await startSession(),s=session?.status();
      if(!s?.paired||s.id!==lock.id||s.deviceTag!==lock.ticket.room.slice(-4))throw Error('本机登录状态已变化，请查看账号中心。');
      if(job!==f)return;
      stop();
      const counts=s.counts;
      const stat=(value,label)=>'<span><b>'+Number(value)+'</b>'+label+'</span>';
      show('已登录同一账号','<p>已读取云端记录，后续更改将自动同步。</p>'+
        '<div class="pair-counts">'+stat(counts.learned,'已学会')+stat(counts.sessions,'答题记录')+stat(counts.favs,'收藏')+'</div>'+
        '<p class="pair-foot">扫码设备 · '+s.deviceTag+'　'+(s.trust?'最长 30 天':'仅本标签页')+'</p>'+
        '<div class="pair-actions"><a class="primary" href="./#learn">继续学习</a>'+center+'</div>'+
        '<p class="pair-foot">本机游客记录仍单独保留，可在账号中心选择合并。</p>','done');
      return;
    }
  }catch(e){if(job===f)failed(e)}
}
mobile.addEventListener('click',e=>{
  const step=e.target.closest('[data-step]')?.dataset.step;
  if(step==='issue'&&ownerSession){
    import('./account-pair-host.js?v=54').then(m=>m.showPairing(ownerSession)).catch(failed);
  }else if(step==='cancel'){stop();landing()}
  else if(step==='camera'||step==='request')login(step==='camera',!!document.querySelector('#pair-trust')?.checked);
});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&job?.camera){stop();landing()}
});
window.addEventListener('pagehide',()=>{
  if(!job?.activating)stop();
});
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
async function start(){
  const value=globalThis.takeScanURL?.();
  if(job)return;
  const turn=++reading;
  invite=null;expected=undefined;
  try{
    if(window.self!==window.top||!isSecureContext||endpoint!==cloudOrigin||typeof value!=='string'){
      throw Error('请在每日信息差正式站的独立浏览器窗口里扫码。');
    }
    if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>{});
    if(!globalThis.indexedDB||!globalThis.crypto?.subtle)throw Error('请使用支持本机加密存储的浏览器。');
    const current=await currentDevice(),epoch=await deviceGeneration();
    if(turn!==reading)return;
    if(current){
      paired=!!current.lock.linked;
      if(!value&&!current.lock.linked){
        // A direct bookmark also works while a previous account page is still cached.
        ownerSession??=await startSession();
        if(turn!==reading)return;
        const s=ownerSession?.status();
        if(s?.service===endpoint&&!s.paused&&!s.paired){
          show('让手机登录这个账号','<p>电脑已登录。请在这里生成一次性二维码，再用自己的手机扫描。</p>'+
            '<div class="pair-actions">'+button('issue',icon('qr')+'手机扫码登录','primary')+center+'</div>');
          return;
        }
      }
      show('本机已登录','<p>已保留当前账号。如需切换，请先确认同步完成，再到账号中心退出登录。</p>'+
        '<div class="pair-actions">'+center+'</div>');
      return;
    }
    if(value)invite=readInvitation(value);
    expected=epoch;
    landing();
  }catch(e){if(turn===reading)failed(e)}
}
window.addEventListener('infodiff-pair-scan',start);
start();
