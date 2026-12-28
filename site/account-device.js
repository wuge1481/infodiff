// Profiles are encrypted at rest. The only unlock ticket in web storage is
// wrapped for one non-extractable device key, which is revoked on sign out.
import {freshId,resumeProfile,sealProfile,unsealProfile} from './account-crypto.js?v=45';
import {cleanProfile} from './account-data.js?v=45';
const dbName='infodiff-accounts-1',storeName='vault';
export const activeKey='infodiff-account-active',pulseKey='infodiff-account-update';
let handle;
function openStore(){
  if(handle)return handle;
  handle=new Promise((resolve,reject)=>{
    const request=indexedDB.open(dbName,1);
    request.onupgradeneeded=()=>request.result.createObjectStore(storeName);
    request.onsuccess=()=>{
      const db=request.result;
      db.onversionchange=()=>{db.close();handle=null};
      resolve(db);
    };
    request.onerror=request.onblocked=()=>reject(Error('浏览器没有允许账号的本机加密存储。'));
  });
  return handle;
}
async function atomic(access,work){
  const db=await openStore();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(storeName,access);
    let result,problem;
    const fail=()=>reject(problem||Error('本机账号存储失败，请导出备份并检查空间。'));
    tx.oncomplete=()=>resolve(result);
    tx.onabort=fail;
    try{work(tx.objectStore(storeName),value=>{result=value})}
    catch(error){problem=error;tx.abort()}
  });
}
const get=key=>atomic('readonly',(s,done)=>{
  const request=s.get(key);
  request.onsuccess=()=>done(request.result);
});
export const makeDeviceKey=()=>crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
function removeTickets(){
  sessionStorage.removeItem(activeKey);
  localStorage.removeItem(activeKey);
}
export async function signOutDevice(wipe=false){
  await atomic('readwrite',s=>wipe?s.clear():s.delete('device'));
  removeTickets();
  localStorage.setItem(pulseKey,'out-'+freshId());
}
export async function useTicket(lock,key,trust,paused=false){
  const ticket=JSON.stringify(lock.ticket),storage=trust?localStorage:sessionStorage;
  if(!lock.ticket||ticket.length>512)throw Error('登录状态无效。');
  const life=(trust?30:1)*86400000;
  const epoch=freshId(),device={id:lock.id,key,epoch,expires:Date.now()+life,trust:!!trust,paused};
  removeTickets();
  await atomic('readwrite',s=>s.put(device,'device'));
  try{
    storage.setItem(activeKey,ticket);
    if(storage.getItem(activeKey)!==ticket)throw Error();
    localStorage.setItem(pulseKey,'in-'+epoch);
  }catch{
    await atomic('readwrite',s=>s.delete('device'));
    throw Error('无法记住账号，本机加密副本仍保留。');
  }
  return device;
}
export async function currentDevice(){
  const raw=localStorage.getItem(activeKey)||sessionStorage.getItem(activeKey);
  if(!raw||raw.length>512)return null;
  const device=await get('device');
  if(!device||device.expires<=Date.now()){
    if(device)await atomic('readwrite',s=>{
      const latest=s.get('device');
      latest.onsuccess=()=>{if(latest.result?.epoch===device.epoch)s.delete('device')};
    });
    if(sessionStorage.getItem(activeKey)===raw)sessionStorage.removeItem(activeKey);
    if(localStorage.getItem(activeKey)===raw)localStorage.removeItem(activeKey);
    return null;
  }
  let lock;
  try{lock=await resumeProfile(JSON.parse(raw),device.key)}
  catch{
    if(sessionStorage.getItem(activeKey)===raw)sessionStorage.removeItem(activeKey);
    if(localStorage.getItem(activeKey)===raw)localStorage.removeItem(activeKey);
    return null;
  }
  return {lock,device};
}
export async function deviceState(epoch){
  const d=await get('device');
  return d&&d.epoch===epoch&&d.expires>Date.now()?d:null;
}
export const deviceValid=async epoch=>!!await deviceState(epoch);
const older=(id,serial='')=>'previous/'+id+'/'+serial;
export async function previousCopies(id){
  return atomic('readonly',(s,done)=>{
    const request=s.getAllKeys();
    request.onsuccess=()=>done(request.result.filter(k=>k.startsWith(older(id))).map(k=>k.split('/').pop()));
  });
}
export async function savedRecord(lock,previous=''){
  if(previous&&!/^[0-9a-f]{32}$/.test(previous))throw Error('无效的本机副本。');
  const row=await get(previous?older(lock.id,previous):'profile/'+lock.id);
  if(!row)return null;
  let data;
  try{data=await unsealProfile(lock,row.box,'device',row.serial)}
  catch(error){
    // A different browser may have rotated the password. Never discard the old copy.
    if(!previous&&/^[0-9a-f]{32}$/.test(row.serial))error.localSerial=row.serial;
    throw error;
  }
  if(data.v!==1||!Number.isSafeInteger(data.rev)||data.rev<0||!data.values||!data.base)
    throw Error('不能读取此账号副本，请保留文件并更新浏览器。');
  return {serial:row.serial,values:cleanProfile(data.values),base:cleanProfile(data.base),rev:data.rev,
    shared:data.shared||null,service:typeof data.service==='string'?data.service:'',checked:Number(data.checked)||0};
}
export async function writeRecord(lock,record,epoch,handle,paused){
  const {values,base,rev,service,checked,shared}=record,serial=freshId();
  const box=await sealProfile(lock,{v:1,values,base,rev,service,checked,shared},'device',serial);
  return atomic('readwrite',(s,done)=>{
    const key='profile/'+lock.id;
    const check=device=>{
      const request=s.get(key);
      request.onsuccess=()=>{
        if((request.result?.serial||'')!==record.serial)return done(false);
        if(record.keepPrevious&&request.result)s.put(request.result,older(lock.id,record.serial));
        if(device&&(handle!==undefined||paused!==undefined))
          s.put({...device,link:handle===undefined?device.link:handle,paused:paused??device.paused},'device');
        s.put({serial,box},key);done(serial);
      };
    };
    if(!epoch)return check();
    const req=s.get('device');
    req.onsuccess=()=>{if(req.result?.epoch===epoch&&req.result.expires>Date.now())check(req.result);else done(null)};
  });
}
export async function removeRecord(lock,serial){
  return atomic('readwrite',(s,done)=>{
    const key='profile/'+lock.id,req=s.get(key);
    req.onsuccess=()=>{
      if(req.result?.serial!==serial)return done(false);
      s.delete(key);
      const list=s.getAllKeys();
      list.onsuccess=()=>{
        for(const k of list.result)if(k.startsWith(older(lock.id)))s.delete(k);
        done(true);
      };
    };
  });
}
export async function localIds(){
  return atomic('readonly',(s,done)=>{
    const request=s.getAllKeys();
    request.onsuccess=()=>done(request.result.filter(k=>/^profile\/[0-9a-f]{32}$/.test(k)).map(k=>k.slice(8)));
  });
}
