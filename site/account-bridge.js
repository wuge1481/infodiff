import {prefs} from './ui.js?v=45';
import {groups,syncLabel} from './account-scope.js?v=45';

const ticket='infodiff-account-active';
const hasTicket=()=>{try{return !!(localStorage.getItem(ticket)||sessionStorage.getItem(ticket))}catch{return false}};
export async function loadAccount(){
  if(window.top!==window.self||!hasTicket())return null;
  try{
    const {startSession}=await import('./account-session.js?v=45');
    return await startSession();
  }catch{return {unavailable:true}}
}
export function bindAccountPage(account,{state,reader,notify,render}){
  const label=document.querySelector('.account-settings'),button=document.querySelector('#directory [data-account-link]');
  const notice=document.querySelector('#accountNotice');
  const warn=(msg,link='./account.html',action='查看账号')=>{
    if(!notice)return;
    notice.hidden=!msg;
    notice.querySelector('span').textContent=msg;
    const a=notice.querySelector('a');a.href=link;a.textContent=action;
  };
  if(!account||account.unavailable){
    if(account?.unavailable)warn('账号暂时未解锁，当前是本机游客记录。');
    window.addEventListener('pageshow',e=>{if(e.persisted&&hasTicket())location.reload()});
    window.addEventListener('storage',e=>{if(e.key===ticket&&e.newValue)warn('这个浏览器已登录账号，当前标签仍是游客。','./account.html','打开账号')});
    return;
  }
  // Never show a restored copy of a signed-in page before rechecking its ticket.
  window.addEventListener('pagehide',e=>{if(e.persisted)document.body.hidden=true});
  window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
  let needRefresh=false;
  function indicator(){
    const s=account.status();
    if(button)button.textContent='我的账号';
    const note=syncLabel(s);
    if(label)label.textContent='账号与同步 · '+note+' ↗';
    const lesson=document.querySelector('.lesson-intro [data-sync-state]');
    if(lesson)lesson.textContent=note;
    if(s.warning||s.cloudError)warn(s.warning||s.cloudError);
    else if(needRefresh)warn('账号偏好已更新，重新打开页面即可应用。',location.href,'应用设置');
    else warn('');
  }
  function remote(e){
    const keys=e.detail||[];
    if(keys.includes('read'))state.read=new Set(prefs.list('read'));
    if(keys.includes('favs'))state.favs=new Set(prefs.list('favs'));
    const typing=document.activeElement?.matches('input,select,textarea,[contenteditable]')||document.querySelector('dialog[open]');
    if(keys.includes('reader-v1')||keys.includes('desk')){
      if(typing)needRefresh=true;
      else reader.restoreProfile();
    }
    if(keys.some(k=>groups.settings.includes(k)))needRefresh=true;
    if(!typing&&keys.some(k=>groups.library.includes(k))&&['desk','library','follow','subscriptions'].includes(state.view))render();
    indicator();
  }
  window.addEventListener('infodiff-account-status',indicator);
  window.addEventListener('infodiff-profile-changed',remote);
  notice?.querySelector('a')?.addEventListener('click',e=>{
    if(e.currentTarget.textContent==='应用设置'){e.preventDefault();location.reload()}
  });
  document.addEventListener('click',e=>{
    const a=e.target.closest?.('a[href^="./account.html"]');
    if(!a||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
    if(account.status().local)return;
    e.preventDefault();
    account.flush().then(()=>location.assign(a.href)).catch(()=>notify('请先备份当前页未保存的改动。'));
  });
  indicator();
}
