import {accessProof} from './account-crypto.js?v=53';
import {cloudOrigin} from './account-config.js?v=53';
import {inviteProof,readInvite,openInvite,wrapFeed,unwrapFeed,openLibrary} from './steam-box.js?v=53';

const unavailable=()=>Error('私人游戏库暂时无法连接，请稍后重试。');
const denied=()=>Error('当前账号无法使用此绑定文件。请核对账号、首次绑定状态和有效期。');
const signedOut=()=>Error('请在已登录的设备上恢复同步后再试。');

// The service address is not a file option. There is no localStorage,
// offline pack or service-worker fallback for either the key or the feed.
export function steamAccess(lock,active,send=fetch){
  const check=async()=>{if(!await active())throw signedOut()};
  async function post(action,fields={}){
    await check();
    const proof=await accessProof(lock);
    let response;
    try{
      response=await send(cloudOrigin+'/v1/account',{method:'POST',
        referrerPolicy:'no-referrer',redirect:'error',credentials:'omit',cache:'no-store',
        headers:{Authorization:'Bearer '+proof,'Content-Type':'application/json'},
        body:JSON.stringify({action:'steam-'+action,id:lock.id,...fields}),
        signal:AbortSignal.timeout(17000)});
    }catch{throw unavailable()}
    if(response.status===401)throw signedOut();
    if(response.status===403)throw denied();
    if(response.status===429)throw Error('操作过于频繁，请稍后重试。');
    if(!response.ok||response.redirected||!response.headers.get('content-type')?.includes('application/json'))
      throw unavailable();
    let result;
    try{result=await response.json()}catch{throw unavailable()}
    await check();
    if(!result||typeof result!=='object')throw unavailable();
    return result;
  }
  const master=()=>{if(lock.linked)throw Error('请用账号口令登录后管理私人游戏库。')};
  return {
    async state(){
      const info=await post('state');
      if(typeof info.bound!=='boolean')throw unavailable();
      return {bound:info.bound,stamp:info.bound?info.stamp:0};
    },
    async read(){
      const info=await post('read');
      if(info.bound!==true)return null;
      if(info.stamp===0&&info.payload===null)return {waiting:true};
      const secret=await unwrapFeed(lock,info.wrapped);
      const data=await openLibrary(secret,info.payload,info.stamp);
      await check();
      return {stamp:info.stamp,games:data.games};
    },
    async bind(text){
      master();
      const ticket=readInvite(text),claim=await inviteProof(ticket);
      const invitation=await post('invite',{claim});
      const key=await openInvite(ticket,invitation.wrapped);
      const wrapped=await wrapFeed(lock,key);
      const result=await post('bind',{claim,wrapped});
      if(result.bound!==true)throw denied();
      return true;
    },
    async disconnect(){
      master();
      const result=await post('off');
      if(result.removed!==true)throw unavailable();
    },
    async rewrap(replacement){
      master();
      if(replacement?.id!==lock.id||replacement.linked)throw denied();
      const current=await post('key');
      if(current.bound===false)return;
      if(current.bound!==true)throw unavailable();
      const secret=await unwrapFeed(lock,current.wrapped);
      const to=await wrapFeed(replacement,secret);
      await check();
      return {from:current.wrapped,to};
    }
  };
}
