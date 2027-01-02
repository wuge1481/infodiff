// Standalone route so an already installed v46 scanner cannot swallow a
// reverse invitation on the first visit after an upgrade.
import {readScreen} from './account-screen.js?v=53';
import {startSession} from './account-session.js?v=53';
import {endpoint,cloudOrigin} from './account-config.js?v=53';
import {countdown,digits,timePill,safeMessage,icon,spinner} from './pair-ui.js?v=53';
import {esc} from './ui.js?v=53';

const mobile=document.querySelector('#mobile'),net=document.querySelector('#mobile-net');
const button=(name,label,cls='')=>'<button type="button" class="'+cls+'" data-screen-step="'+name+'">'+label+'</button>';
const home='<a href="./account.html">账号中心</a>';
const cancel=button('deny','拒绝');
const steps=html=>'<div class="pair-actions">'+html+'</div>';
const progress='<div class="pair-line"><span class="pair-status">'+spinner+'正在连接电脑</span>'+timePill+'</div>';
let session,job,sequence=0;
function show(title,html,mode=''){
  net.textContent='';
  document.querySelector('.pair-paper').dataset.mode=mode;
  mobile.innerHTML='<h1 tabindex="-1">'+title+'</h1>'+html;
  mobile.querySelector('h1').focus({preventScroll:true});
}
function stop(){
  const f=job;job=null;
  f?.camera?.abort();f?.clock?.cancel();
  if(f?.screen&&!f.approved&&!f.sending)f.screen.deny().catch(()=>{});
}
function fail(f,e){
  if(job!==f)return;
  const sent=f.sending||f.approved;
  stop();
  show(sent?'请在电脑上核对结果':'未完成确认','<p>'+esc(safeMessage(e))+'</p>'+
    (sent?'<p>如不确定，请在口令登录的设备上打开「扫码设备」核对并撤销。</p>':'')+
    steps('<a class="primary" href="./screen.html">重新扫码</a>'+home),'error');
}
function landing(){
  show('确认新电脑登录','<p>在自己的新电脑打开「账号中心」，点「用手机确认登录」，再用这台手机扫描。</p>'+
    steps(button('scan',icon('scan')+'开启相机','primary')+home)+
    '<p class="pair-foot">扫码画面仅在本机识别。请勿扫描聊天消息、邮件或他人发来的二维码。</p>');
}
function connected(f){
  const tag=f.screen.room.slice(-4);
  f.approved=true;stop();
  show('已授权这台电脑','<p>请在电脑上查看同步结果。两台设备之后会自动同步账号内的学习、阅读和偏好。</p>'+
    '<p class="pair-note">扫码设备 · '+tag+'　'+f.duration+'</p>'+
    '<p class="pair-foot">可在口令登录设备的「扫码设备」里撤销授权。</p>'+steps(home+'<a class="primary" href="./">返回看板</a>'),'done');
}
async function authorize(f){
  if(job!==f||!f.ready||f.sending||f.approved||document.hidden)return;
  f.sending=true;
  show('正在确认','<p>正在保存手机上最近的进度…</p>'+progress);
  try{
    await session.sync();
    if(job!==f)return;
    const state=session.status();
    if(state.paused||state.pending||!state.local||state.warning||document.hidden){
      f.sending=false;
      throw Error('本机状态有变化，请先同步并保持前台，再重新扫码。');
    }
    try{await f.screen.approve({signal:f.clock.signal})}
    catch(e){
      if(job!==f)return;
      if(e.status<500){f.sending=false;throw e}
      const check=await f.clock.repeat(opt=>f.screen.report(opt));
      if(job!==f)return;
      if(check.connected){connected(f);return}
      if(!check.approved)throw e;
    }
    if(job!==f)return;
    f.approved=true;
    show('等待电脑接收','<p>登录已确认，请保持电脑页面打开。</p>'+
      '<div class="pair-line"><span class="pair-status">'+spinner+'等待接收</span>'+timePill+'</div>');
    while(job===f){
      await f.clock.wait(1900);
      if(job!==f||document.hidden)continue;
      const r=await f.clock.repeat(opt=>f.screen.report(opt));
      if(job===f&&r.connected){connected(f);return}
    }
  }catch(e){fail(f,e)}
}
function verification(){
  show('首次授权，核验本机','<p>这台手机之前用扫码登录。只需输入本站账号口令，无需账号编号。口令只在本机处理，服务端核对凭据。</p>'+
    '<form id="verify-screen"><label class="field">本站账号口令<input type="password" required minlength="12" maxlength="256" autocomplete="current-password" spellcheck="false" id="verify-pass"></label>'+
    '<p class="pair-foot">本次登录有效期内，之后可直接核对确认。不会保存这次输入的口令，也不会获得改密或删除账号的权限。</p>'+
    '<div class="pair-line"><span>核验后仍须核对数字</span>'+timePill+'</div>'+
    steps('<button type="submit" class="primary">核验口令</button>'+cancel)+'</form>','verify');
}
async function bind(f){
  let state;
  try{state=await f.clock.repeat(opt=>f.screen.bind(opt))}
  catch(e){
    if(job===f&&e.status===428&&session.status().paired){verification();return}
    throw e;
  }
  if(job!==f)return;
  f.duration=f.screen.trust?'保持登录，最长 30 天':'仅本标签页，最长 24 小时';
  const limit=state.until?'<br>最迟至本机授权到期，且不会自动获得批准其他设备的权限。':'';
  show('正在核对设备','<p>请看向自己的电脑，等待电脑显示核对码。</p>'+progress+steps(cancel));
  while(job===f&&!f.sending){
    if(document.hidden){await f.clock.wait(1500);continue}
    const r=await f.clock.repeat(opt=>f.screen.report(opt));
    if(job!==f||f.sending)return;
    if(r.ready&&!f.ready){
      f.ready=true;
      show('允许这台电脑登录吗？','<p>请对照眼前电脑的 6 位数字。只确认自己正在使用的电脑。</p>'+
        digits(f.screen.code)+'<div class="pair-line"><span>'+f.duration+'</span>'+timePill+'</div>'+
        '<p class="pair-note">确认后，这台电脑可读取和修改你的同步记录。'+limit+'</p>'+
        steps(button('confirm','数字一致，确认登录','primary')+cancel)+
        '<p class="pair-foot">若二维码来自截图、聊天或陌生网站，请拒绝。不要向他人透露数字。</p>','match');
      f.clock.set();
    }
    await f.clock.wait(f.ready?2600:1300);
  }
}
async function begin(value){
  if(job||!session||document.hidden)return;
  const f={};job=f;
  try{
    if(!value){
      f.camera=new AbortController();
      show('对准新电脑的二维码',
        '<div class="pair-view"><video autoplay playsinline muted aria-label="本机相机预览"></video></div>'+
        '<p>识别后请核对两边的数字。仅在手机确认后电脑才能登录。</p>'+steps(button('deny','取消')),'camera');
      const {readCamera}=await import('./pair-camera.js?v=53');
      if(job!==f)return;
      value=await readCamera(mobile.querySelector('video'),f.camera.signal);
      if(job!==f)return;
      f.camera=null;
    }
    const invite=readScreen(value);
    show('正在连接新电脑',progress+steps(cancel));
    f.clock=countdown(()=>fail(f,Error('二维码已过期，请在电脑重新生成。')));
    const screen=await session.authorizeScreen(invite);
    if(job!==f)return;
    f.screen=screen;
    await bind(f);
  }catch(e){fail(f,e)}
}
mobile.addEventListener('submit',async e=>{
  e.preventDefault();
  const f=job;
  if(!f||f.verifying||document.hidden||e.target.id!=='verify-screen')return;
  const input=mobile.querySelector('#verify-pass'),ok=mobile.querySelector('[type=submit]');
  f.verifying=true;ok.disabled=true;
  try{
    const pending=f.screen.enable(input.value,{signal:f.clock.signal});
    input.value='';
    await pending;
    if(job!==f)return;
    show('核验成功',progress+steps(cancel));
    await bind(f);
  }catch(error){
    if(job!==f)return;
    if(input.isConnected){net.textContent=safeMessage(error);ok.disabled=false;input.focus()}
    else fail(f,error);
  }finally{f.verifying=false}
});
mobile.addEventListener('click',e=>{
  const act=e.target.closest('button')?.dataset.screenStep;
  if(act==='scan')begin('');
  if(act==='confirm'&&job)authorize(job);
  if(act==='deny'&&!job?.sending){stop();landing()}
});
async function init(){
  const value=globalThis.takeScanURL?.(),n=++sequence;
  if(job?.sending)return;
  stop();
  try{
    if(window.self!==window.top||!isSecureContext||endpoint!==cloudOrigin||typeof value!=='string')
      throw Error('请使用本站正式地址，在独立浏览器窗口中操作。');
    navigator.serviceWorker?.register('./sw.js',{updateViaCache:'none'}).catch(()=>{});
    session??=await startSession();
    if(n!==sequence)return;
    const s=session?.status();
    if(!s||s.service!==endpoint||s.paused){
      show('请使用已登录的手机浏览器','<p>在已登录并开启同步的手机浏览器里打开本站账号中心，点「扫一扫 · 确认新电脑」。</p>'+
        '<p class="pair-note">系统相机可能打开了另一个浏览器。仅当前标签页登录时，请回原标签页使用站内扫一扫。</p>'+steps(home));
      return;
    }
    if(!value){landing();return}
    if(document.hidden){
      document.addEventListener('visibilitychange',()=>{if(n===sequence)begin(value)},{once:true});
    }else await begin(value);
  }catch(e){if(n===sequence)show('无法确认','<p>'+esc(safeMessage(e))+'</p>'+steps(home),'error')}
}
document.addEventListener('visibilitychange',()=>{
  if(!document.hidden)return;
  if(job?.camera){stop();landing()}
  const pass=mobile.querySelector('#verify-pass');
  if(pass)pass.value='';
});
window.addEventListener('pagehide',()=>{sequence++;stop();mobile.replaceChildren()});
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
window.addEventListener('infodiff-pair-scan',init);
init();
