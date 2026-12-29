import {newScreen} from './account-screen.js?v=51';
import {pairDialog,popupTitle,btn,draw} from './account-pair-host.js?v=51';
import {countdown,timePill,digits,safeMessage,spinner} from './pair-ui.js?v=51';
import {makeDeviceKey,deviceGeneration,currentDevice} from './account-device.js?v=51';
import {signInLinked} from './account-session.js?v=51';
import {leavePair} from './account-pair.js?v=51';
import {esc} from './ui.js?v=51';

export function showScreen(onLogin){
  const dialog=pairDialog();
  if(!dialog)return;
  const body=dialog.querySelector('.pair-body'),net=dialog.querySelector('[data-reconnect]');
  const close=btn('close','取消');
  const active=f=>job===f&&!f.clock?.signal.aborted;
  let job=null,trust=false,committing=false;
  function show(content){
    net.textContent='';
    body.innerHTML=content;
    dialog.scrollTop=0;
    body.querySelector('h2')?.focus({preventScroll:true});
  }
  function end(){
    const f=job;job=null;
    if(!f)return;
    f.clock?.cancel();
    if(!f.done){
      if(f.lock)leavePair(f.lock).catch(()=>{});
      else f.screen?.stop().catch(()=>{});
    }
  }
  function stop(){if(!committing){end();dialog.close()}}
  function lock(value){
    committing=value;
    dialog.querySelector('.pair-close').disabled=value;
  }
  async function start(){
    if(committing)return;
    end();
    const f={};job=f;
    show(popupTitle('pc','准备电脑登录')+'<div class="pair-progress">'+spinner+'</div>');
    try{
      if(!isSecureContext||window.self!==window.top||await currentDevice())throw Error('请在新电脑的独立账号页开始登录。');
      const [epoch,{default:qr},screen]=await Promise.all([deviceGeneration(),
        import('./vendor/qr-encode.js?v=51'),newScreen(trust)]);
      if(!active(f))return;
      f.screen=screen;
      f.clock=countdown(()=>fail(f,Error('二维码已过期。请在这台电脑上重新生成。')));
      const result=await f.clock.repeat(opt=>screen.start(opt));
      if(!active(f)){screen.stop().catch(()=>{});return}
      show(popupTitle('pc','用已登录的手机扫一扫')+
        '<p>在手机「账号中心」点「扫一扫 · 确认新电脑」，或用系统相机扫描。</p>'+
        '<div class="pair-qr"><canvas aria-label="这台电脑的一次性登录二维码"></canvas></div>'+
        '<div class="pair-line"><span class="pair-status">'+spinner+'等待手机扫码</span>'+timePill+'</div>'+
        '<label class="pair-trust"><input id="screen-trust" type="checkbox" '+(trust?'checked':'')+'>'+
        '<span>在私人电脑保持登录，最长 30 天<small>默认仅当前标签页，最多 24 小时。更改会换码。</small></span></label>'+
        '<div class="pair-actions">'+btn('new','换一个码')+close+'</div>');
      draw(body.querySelector('canvas'),qr,screen.url);
      f.clock.set(result.remaining);
      let matched=false;
      while(active(f)){
        await f.clock.wait(matched?1700:2200);
        if(!active(f)||document.hidden)continue;
        const data=await f.clock.repeat(opt=>screen.watch(opt));
        if(!active(f)||!data.phone||document.hidden)continue;
        if(!matched){
          const code=await screen.match(data);
          if(!active(f))return;
          show(popupTitle('phone','在手机上核对并确认')+
            '<p>只有在两边数字一致时，才在自己的手机上确认。不要把数字发给他人。</p>'+digits(code)+
            '<div class="pair-line"><span class="pair-status">'+spinner+'等待手机确认</span>'+timePill+'</div>'+
            '<p class="pair-note">'+(trust?'私人电脑 · 最长 30 天':'仅本标签页 · 最长 24 小时')+'。本机游客记录另存。</p>'+
            '<div class="pair-actions">'+close+'</div>');
          await f.clock.repeat(opt=>screen.ready(opt));
          matched=true;
          continue;
        }
        if(!data.envelope)continue;
        if(await deviceGeneration()!==epoch||await currentDevice())throw Error('本机登录已改变，请返回账号中心。');
        if(!active(f))return;
        show(popupTitle('check','手机已确认')+'<p>正在读取加密记录，请保持页面打开。</p>'+
          '<div class="pair-progress">'+spinner+'</div>');
        const key=await makeDeviceKey();
        if(!active(f))return;
        const linked=await f.clock.repeat(opt=>screen.open(data.envelope,key,opt));
        if(!active(f)){leavePair(linked).catch(()=>{});return}
        f.lock=linked;f.clock.cancel();
        lock(true);
        await signInLinked(linked,key,trust,epoch,()=>{net.textContent='连接中断，正在重新读取记录…'});
        f.done=true;lock(false);stop();
        onLogin();
        return;
      }
    }catch(error){fail(f,error)}
  }
  function fail(f,error){
    if(job!==f)return;
    lock(false);end();
    show(popupTitle('phone','登录未完成')+'<p>'+esc(safeMessage(error))+'</p>'+
      '<p class="pair-foot">也可以从本机副本或加密账号文件恢复。</p>'+
      '<div class="pair-actions">'+btn('new','重新生成','primary')+btn('close','返回')+'</div>');
  }
  dialog.addEventListener('change',e=>{
    if(e.target.id==='screen-trust'){trust=e.target.checked;start()}
  });
  dialog.addEventListener('click',e=>{
    const action=e.target.closest('button')?.dataset.pair;
    if(action==='new')start();
    if(action==='close')stop();
  });
  dialog.addEventListener('cancel',e=>{if(committing)e.preventDefault();else end()});
  dialog.addEventListener('close',()=>{
    end();window.removeEventListener('pagehide',stop);dialog.remove();
  },{once:true});
  window.addEventListener('pagehide',stop);
  dialog.showModal();start();
}
