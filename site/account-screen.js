import {createInvitation,joinInvitation,readInvitation,pairingAPI} from './account-pair.js?v=54';
import {accessProof,openOnPhone,unlockProfile,wrapForPhone} from './account-crypto.js?v=54';

const screenURL=()=>new URL('./screen.html',location.href).href;
const randomToken=()=>btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))
  .replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const changed=()=>Error('本机登录已改变，请重新扫码。');

export function readScreen(value,base=screenURL()){
  const invite=readInvitation(value,base);
  if(!invite.reverse)throw Error('请选择新电脑上的「用手机确认登录」。');
  return invite;
}

// The polling secret never leaves this tab except in the Authorization
// header. An invitation alone cannot poll or redeem the account envelope.
export async function newScreen(trust=false,call=pairingAPI(),base=screenURL()){
  if(typeof trust!=='boolean')throw changed();
  const invite=await createInvitation(base,trust);
  const {room,scan,url}=invite,poll=randomToken();
  let peer;
  return {
    room,url,trust,
    start:opt=>call('pair-screen',{room,scan,trust},poll,opt),
    watch:opt=>call('pair-watch',{room},poll,opt),
    stop:()=>call('pair-stop',{room},poll,{keepalive:true}),
    async match(state){
      peer=await invite.match(state);
      return peer.code;
    },
    ready:opt=>call('pair-ready',{room,receipt:peer.receipt},poll,opt),
    open:(envelope,key,opt)=>openOnPhone(envelope,peer,key,async lock=>
      call('pair-redeem',{id:lock.id,room},await accessProof(lock),opt))
  };
}

export async function scanScreen(invite,lock,device,check,call=pairingAPI()){
  if(!invite.reverse||device.paused||device.link||!await check())throw changed();
  const {peer,claim,scan}=await joinInvitation(invite,invite.trust);
  const {room,code,trust}=peer,{id}=lock,proof=await accessProof(lock);
  let approved;
  async function send(action,extra,opt){
    if(!await check())throw changed();
    return call(action,{id,room,...extra},proof,opt);
  }
  return {
    room,code,trust,
    bind:opt=>send('pair-bind',{...claim,scan},opt),
    report:opt=>send('pair-report',{},opt),
    deny:()=>call('pair-deny',{id,room},proof,{keepalive:true}),
    async enable(password,opt){
      if(!lock.linked||!await check())throw changed();
      // Do not persist the password, owner proof or a password login ticket.
      const credential=await unlockProfile(id,password);
      if(!await check())throw changed();
      try{
        await call('pair-enable',{id,room:lock.ticket.room,grant:await peer.hash(proof)},
          await accessProof(credential),opt);
      }catch(error){
        if(error.status===401)throw Error('账号口令不符或本机授权已失效，请核对后再试。');
        throw error;
      }
    },
    async approve(opt){
      if(!await check())throw changed();
      // Retries after a dropped response reuse the same encrypted envelope.
      approved??=await wrapForPhone(lock.ticket,device.key,peer);
      return send('pair-send',{...approved,receipt:claim.receipt},opt);
    }
  };
}
