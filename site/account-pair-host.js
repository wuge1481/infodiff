import {createInvitation} from './account-pair.js?v=47';
import {countdown,timePill,digits,safeMessage,icon,spinner} from './pair-ui.js?v=47';
import {esc} from './ui.js?v=47';

export const btn=(act,label,cls='')=>`<button type="button" data-pair="`+act+`" class="`+cls+`">`+label+'</button>';
export const popupTitle=(iconId,title)=>`<div class="pair-heading"><span class="pair-tile">`+icon(iconId)+
  '</span><h2 id="pair-title" tabindex="-1">'+title+'</h2></div>';
const date=ms=>new Date(ms).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false});
const renew=()=>btn('new','重新生成二维码','primary');
const close=()=>btn('close','关闭');
export function draw(canvas,qr,url){
  const code=qr(0,'M');
  code.addData(url,'Byte');code.make();
  const cells=code.getModuleCount(),size=8*(cells+8);
  canvas.width=canvas.height=size;
  const c=canvas.getContext('2d',{alpha:false});
  c.fillStyle='#fff';c.fillRect(0,0,size,size);
  c.fillStyle='#072723';
  for(let r=0;r<cells;r++)for(let col=0;col<cells;col++){
    if(code.isDark(r,col))c.fillRect((col+4)*8,(r+4)*8,8,8);
  }
}

export function pairDialog(){
  if(document.querySelector('#pair-dialog'))return;
  const dialog=document.createElement('dialog');
  dialog.id='pair-dialog';
  dialog.setAttribute('aria-labelledby','pair-title');
  dialog.innerHTML='<div class="pair-top"><span class="pair-kicker">'+icon('lock')+
    '设备登录</span><button type="button" data-pair="close" aria-label="关闭" class="pair-close">'+icon('close')+
    '</button></div><div class="pair-body"></div><p class="pair-net" role="status" data-reconnect></p>';
  document.body.append(dialog);
  return dialog;
}

export function showPairing(session,devices=false){
  const dialog=pairDialog();
  if(!dialog)return;
  const body=dialog.querySelector('.pair-body');
  let job=null;
  const active=f=>job===f&&!f.clock?.signal.aborted;
  function show(html){
    dialog.querySelector('[data-reconnect]').textContent='';
    body.innerHTML=html;
    dialog.scrollTop=0;
    body.querySelector('h2')?.focus({preventScroll:true});
  }
  function end(){
    const f=job;job=null;
    if(!f)return;
    f.clock?.cancel();
    if(f.invite&&!f.done&&!f.approved)f.api?.cancel(f.invite.room).catch(()=>{});
    f.invite=null;f.peer=null;
  }
  function error(f,reason){
    if(job!==f)return;
    const confirmed=f.approved||f.sending;
    end();
    show(popupTitle('phone',confirmed?'请核对授权状态':'需要重新连接')+
      '<p>'+esc(safeMessage(reason))+'</p><div class="pair-actions">'+
      (confirmed||reason.status===409?btn('devices','查看扫码设备','primary'):renew())+close()+'</div>');
  }
  function connected(f){
    const last=f.invite.room.slice(-4);
    f.done=true;end();
    show(popupTitle('check','新设备已获授权')+
      '<p>请在手机上查看同步结果。之后可在「扫码设备」中结束这台设备的访问。</p>'+
      '<div class="pair-note">扫码设备 · '+last+'　'+(f.trust?'最长 30 天':'仅本标签页')+'</div>'+
      '<div class="pair-actions">'+btn('close','完成','primary')+btn('devices','查看扫码设备')+'</div>');
  }
  function waiting(f){
    f.approved=true;
    f.peer=null;
    show(popupTitle('phone','等待手机接收')+
      '<p>已确认登录。请保持手机页面打开，等待接收授权。</p>'+
      '<div class="pair-progress">'+spinner+timePill+'</div><div class="pair-actions">'+
      btn('revoke-current','撤回授权','danger')+close()+'</div>');
  }
  async function watch(f){
    const room=f.invite.room,watchId={};f.watchId=watchId;
    while(active(f)&&f.watchId===watchId){
      await f.clock.wait(f.approved?1800:2400);
      if(!active(f)||f.watchId!==watchId)return;
      if(f.sending||document.hidden)continue;
      let state;
      try{state=await f.clock.repeat(opt=>f.api.state(room,opt))}
      catch(e){if(f.watchId!==watchId)return;throw e}
      if(!active(f)||f.sending||f.watchId!==watchId)return;
      if(state.connected){connected(f);return}
      if(state.approved){
        if(!f.approved)waiting(f);
        continue;
      }
      if(!state.phone||f.peer||f.approved)continue;
      const peer=await f.invite.match(state);
      if(!active(f))return;
      f.peer=peer;f.trust=peer.trust;
      show(popupTitle('phone','是你刚刚扫的码吗？')+
        '<p>请看手机上的 6 位核对码。两边数字完全一致，才可确认。</p>'+
        digits(peer.code)+'<div class="pair-line"><span>'+(peer.trust?'手机选择保持登录 30 天':'手机选择仅本标签页登录')+'</span>'+timePill+'</div>'+
        '<p class="pair-note">手机将能查看和修改学习记录、收藏、笔记与偏好。没有亲自扫码，请拒绝。</p>'+
        '<div class="pair-actions">'+btn('accept','数字一致，确认登录','primary')+btn('close','拒绝','danger')+'</div>');
      f.clock.set();
    }
  }
  async function start(){
    end();
    const f={};job=f;
    show(popupTitle('qr','正在准备二维码')+'<p>核对云端账号与本机进度…</p>'+spinner);
    try{
      const [api,{default:qr}]=await Promise.all([session.pairing(),import('./vendor/qr-encode.js?v=47')]);
      if(!active(f))return;
      f.api=api;
      await session.sync();
      if(!active(f))return;
      const invite=await createInvitation();
      if(!active(f))return;
      f.invite=invite;
      f.clock=countdown(()=>error(f,Error('二维码已过期，原设备仍保持登录。')));
      const result=await api.start(invite,{signal:f.clock.signal});
      if(!active(f)){await api.cancel(invite.room).catch(()=>{});return}
      show(popupTitle('qr','用手机扫码登录')+
        '<p>用手机相机，或点本站账号中心的「扫一扫登录」。</p>'+
        '<div class="pair-qr"><canvas aria-label="一次性登录二维码"></canvas></div>'+
        '<div class="pair-line"><span class="pair-status">'+spinner+'等待手机扫码</span>'+timePill+'</div>'+
        '<p class="pair-foot">仅为自己的设备扫码。请勿截图或转发。</p>'+
        '<div class="pair-actions">'+btn('new','换一个码')+btn('close','取消')+'</div>');
      draw(body.querySelector('canvas'),qr,invite.url);
      f.clock.set(result.remaining);
      await watch(f);
    }catch(e){error(f,e)}
  }
  async function approve(f){
    if(!f?.peer||f.sending||f.approved||!active(f)||document.hidden)return;
    f.sending=true;f.watchId=null;
    const button=body.querySelector('[data-pair="accept"]');
    button.disabled=true;button.textContent='正在确认…';
    try{
      // Check for edits made on the desktop while the QR was on screen.
      await session.sync();
      if(!active(f))return;
      const s=session.status();
      if(!s.local||s.pending||s.paused||s.warning)throw Error('本机还有改动等待同步。请先同步后再扫码。');
      try{await f.api.approve(f.peer,{signal:f.clock.signal})}
      catch(e){
        if(!active(f))return;
        if(e.status<500)throw e;
        // Never replay a confirmation if its reply was lost.
        const state=await f.clock.repeat(opt=>f.api.state(f.invite.room,opt));
        if(!active(f))return;
        if(state.connected){connected(f);return}
        if(!state.approved)throw e;
      }
      if(!active(f))return;
      waiting(f);f.sending=false;
      await watch(f);
    }catch(e){error(f,e)}
  }
  async function list(){
    end();
    const f={};job=f;
    show(popupTitle('phone','扫码设备')+spinner);
    try{
      f.api=await session.pairing();
      const rows=await f.api.list();
      if(!active(f))return;
      if(!Array.isArray(rows)||rows.some(r=>!/^[0-9a-f]{32}$/.test(r.room)||!Number.isSafeInteger(r.created)||!Number.isSafeInteger(r.expires)))throw Error('暂时无法读取设备。');
      f.rows=rows;
      const content=rows.length?rows.map(({room,created,expires},i)=>
        '<li><span><strong>设备 · '+room.slice(-4)+'</strong><small>'+date(created)+' 授权<br>'+date(expires)+' 到期</small></span>'+
        btn('forget-'+i,'退出设备','danger')+'</li>').join(''):'<li>目前没有有效的扫码授权。</li>';
      show(popupTitle('phone','扫码设备')+
        '<p>这里只列出扫码登录的授权。在对方账号页核对尾号。若手机丢失，请一并退出它曾批准的电脑。</p><ul class="device-list">'+content+'</ul>'+
        '<p class="pair-foot">退出设备会停止它访问云端。离线设备下次联网核对时退出，已保存的本地副本不会被远程抹除。</p>'+
        '<div class="pair-actions">'+(rows.length<8?btn('new','生成二维码','primary'):'')+
        (rows.length?btn('reset','退出全部扫码设备','danger'):'')+close()+'</div>');
    }catch(e){error(f,e)}
  }
  async function revoke(f,button,index){
    if(!f||!active(f))return;
    const room=index===undefined?f.invite?.room:f.rows?.[index]?.room;
    if(!room||!confirm('确认停止设备 · '+room.slice(-4)+' 的云端访问？该设备尚未上传的记录将只留在本机。'))return;
    button.disabled=true;
    try{
      await f.api.revoke(room);
      if(active(f))await list();
    }catch(e){error(f,e)}
  }
  async function reset(f,button){
    if(!f?.rows?.length||!active(f)||!confirm('退出这个账号的全部扫码设备并取消待确认二维码？口令登录不受影响。已下载到设备的副本不能远程抹除。'))return;
    button.disabled=true;
    try{await f.api.reset();if(active(f))await list()}catch(e){error(f,e)}
  }
  function stop(){end();if(dialog.open)dialog.close()}
  dialog.addEventListener('click',e=>{
    const b=e.target.closest('button'),act=b?.dataset.pair;
    if(act==='close')stop();
    else if(act==='new')start();
    else if(act==='devices')list();
    else if(act==='accept')approve(job);
    else if(act==='reset')reset(job,b);
    else if(act==='revoke-current')revoke(job,b);
    else if(act?.startsWith('forget-'))revoke(job,b,Number(act.slice(7)));
  });
  dialog.addEventListener('cancel',end);
  dialog.addEventListener('close',()=>{
    end();window.removeEventListener('pagehide',stop);dialog.remove();
  },{once:true});
  window.addEventListener('pagehide',stop);
  dialog.showModal();
  if(devices)list();else start();
}
