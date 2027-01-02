import {bindProfile,fields} from './account-scope.js?v=52';
import {accountNumber,accessProof,freshId,unlockProfile} from './account-crypto.js?v=52';
import {currentDevice,deviceState,deviceValid,makeDeviceKey,savedRecord,previousCopies,writeRecord,signOutDevice,removeRecord,useTicket,pulseKey} from './account-device.js?v=52';
import {checkFile,backup,openFile,reconcileFile} from './account-file.js?v=52';
import {api,reconcile,connectProfile,loginRead,temporaryFailure,acceptReceipt} from './account-api.js?v=52';
import {cleanProfile,mergeProfiles,sameProfile,guestSnapshot,counts} from './account-data.js?v=52';
import {cloudOrigin,endpoint} from './account-config.js?v=52';

const empty=()=>({serial:'',rev:0,checked:0,base:{},values:{},service:''});
const conflict=()=>Error('另一个页面刚更新了账号，请重试。');
const locally=()=>Error('此浏览器还没有这个账号。请登录云端或导入加密账号文件。');
function bound(record){
  if(!endpoint||record.service!==endpoint)throw Error('云端服务地址尚未启用或已变更。保留本机副本，未向其他地址发送。');
}
export async function prepare({number,password,source,pack,onRetry}){
  if(!['create','file','device','cloud'].includes(source))throw Error('请选择登录方式。');
  if(!globalThis.indexedDB||!globalThis.crypto?.subtle)throw Error('浏览器未提供本机加密存储，可返回使用游客模式。');
  const key=await makeDeviceKey();
  const id=source==='create'?freshId():source==='file'?checkFile(pack):accountNumber(number);
  const lock=await unlockProfile(id,password,key);
  return openAccount(lock,key,source,pack,onRetry);
}
export async function signInLinked(lock,key,trust,expected,onRetry){
  if(!lock.linked||!endpoint||!lock.ticket?.room||typeof expected!=='string')throw Error('请重新扫码。');
  const pending=await openAccount(lock,key,'cloud',null,onRetry);
  // Never opt a phone's guest library into a session just because it opened a link.
  await activate(pending,{trust,expected});
}
async function openAccount(lock,key,source,pack,onRetry){
  const id=lock.id;
  let prior;
  try{prior=await savedRecord(lock)}
  catch(error){
    if(!error.localSerial||source!=='cloud')throw error;
    // Continue only after the service and the new key have authenticated the cloud data.
    prior={...empty(),serial:error.localSerial,keepPrevious:true};
  }
  let record=prior||empty();
  if(source==='device'&&!prior)throw locally();
  if(source==='file'){
    const imported=await openFile(lock,pack);
    record={...record,values:mergeProfiles({},imported,record.values)};
  }
  if(source==='cloud'){
    if(record.service)bound(record);
    if(record.shared)record={...record,shared:null,base:{},checked:0};
    const remote=await loginRead(lock,record.rev,api,onRetry);
    if(remote.values){
      record={...record,values:mergeProfiles(record.base,record.values,remote.values),base:remote.values};
    }
    record={...record,service:endpoint,shared:null,rev:remote.revision,checked:Date.now()};
  }
  if(source==='create'&&prior)throw conflict();
  return {id,key,lock,record,source,summary:counts(record.values)};
}
export async function activate(pending,{include=[],trust=false,register=false,expected}={}){
  const {key,lock,source}=pending;
  let record=pending.record;
  if(include.length){
    const local=guestSnapshot(localStorage,include);
    record={...record,values:mergeProfiles({},local,record.values)};
  }
  if(register){
    if(!endpoint||source!=='create'||record.rev)throw Error('请核对同步服务和账号。');
    record=await connectProfile(lock,{...record,service:endpoint});
    pending.record=record;
  }
  const serial=await writeRecord(lock,record);
  if(!serial)throw conflict();
  pending.record={...record,serial,keepPrevious:false};
  await useTicket(lock,key,trust,!!record.service&&source!=='cloud'&&!register,expected);
}

export function startSession(){return createSession()}
async function createSession(){
  const current=await currentDevice();
  if(!current)return null;
  const {lock,device}=current;
  let record=await savedRecord(lock);
  if(!record)throw locally();
  let linked=device.link||null,paused=!!device.paused;
  const online=()=>!!(record.service&&!paused||linked);
  let values={...record.values},chain=Promise.resolve(),timer,checking=null,stopped=false;
  let queued=false,changed=0,persisted=0,warning='',cloudError='',busy=false;
  let inFlight=null,retryTimer,retries=0;
  const status=()=>({id:lock.id,paired:!!lock.linked,deviceTag:lock.linked?lock.ticket.room.slice(-4):'',expires:device.expires,local:changed===persisted,pending:!sameProfile(record.base,values),
    service:record.service,file:!!linked,paused,rev:record.rev,checked:record.checked,trust:device.trust,
    counts:counts(values),plan:!!values['plan-copy'],busy,warning,cloudError});
  const signal=()=>window.dispatchEvent(new CustomEvent('infodiff-account-status'));
  const serial=task=>{
    const job=chain.then(async()=>{
      if(stopped)throw Error('登录已结束。');
      return task();
    });
    chain=job.catch(()=>{});return job;
  };
  const announce=()=>{try{localStorage.setItem(pulseKey,'save-'+freshId())}catch{/* also check when visible */}};
  function apply(saved,capture,sequence){
    const adapted=changed===sequence?saved.values:mergeProfiles(capture,cleanProfile(values),saved.values);
    const keys=fields.filter(k=>adapted[k]!==values[k]);
    record=saved;values={...adapted};persisted=sequence;warning='';
    if(keys.length)window.dispatchEvent(new CustomEvent('infodiff-profile-changed',{detail:keys}));
    signal();
  }
  async function persist(){
    for(let n=0;n<5;n++){
      const seq=changed,snap=cleanProfile(values);
      const latest=await savedRecord(lock);
      if(!latest)throw locally();
      const live=await deviceState(device.epoch);
      if(!live)throw Error('登录已过期，请重新登录。');
      linked=live.link||null;paused=!!live.paused;
      const next=latest.serial===record.serial?snap:mergeProfiles(record.values,snap,latest.values);
      if(sameProfile(next,latest.values)){
        if(seq!==persisted||latest.serial!==record.serial)apply(latest,snap,seq);
        return;
      }
      const update={...latest,values:next};
      const id=await writeRecord(lock,update,device.epoch);
      if(id===null)throw Error('设备已退出，请重新登录。');
      if(!id)continue;
      apply({...update,serial:id},snap,seq);announce();return;
    }
    throw conflict();
  }
  async function commit(){
    try{await persist()}catch(error){warning=error.message;signal();throw error}
  }
  function debounceSync(){
    clearTimeout(timer);
    if(online()&&!stopped)timer=setTimeout(()=>{
      // A completed local save can wait for the online event. File sync
      // still works offline, and a manual check remains available.
      if(!stopped&&(linked||record.service&&!paused&&navigator.onLine!==false))sync().catch(()=>{});
    },2200);
  }
  function dirty(){
    changed++;
    if(!queued){
      queued=true;
      queueMicrotask(()=>{
        queued=false;signal();
        // During a slow request the main queue owns the network snapshot.
        // A separate chain may persist edits locally until that request returns.
        if(inFlight){
          inFlight.tail=inFlight.tail.then(commit).catch(()=>{});
        }else serial(commit).then(debounceSync).catch(()=>{});
      });
    }
  }
  const adapter={
    status,
    get:k=>values[k]??null,
    set(k,value){
      if(stopped)return false;
      if(!value)delete values[k];else values[k]=value;
      dirty();return !warning;
    }
  };
  bindProfile(adapter);
  async function syncCloud(){
    const sent=record;
    const writes={tail:Promise.resolve()};
    inFlight=writes;
    let result;
    try{result=await reconcile(lock,sent)}
    finally{
      // Stop accepting concurrent commits before applying the reply.
      inFlight=null;
      await writes.tail;
    }
    // Another tab may have paused sync or advanced the common base.
    const update=acceptReceipt(sent,record,result);
    if(paused||!update)throw conflict();
    return update;
  }
  function retryLater(error){
    if(!record.service||paused||stopped||!temporaryFailure(error)||navigator.onLine===false||document.hidden)return;
    const delay=[3000,12000][retries];
    if(!delay)return;
    retries++;
    cloudError='暂时无法确认云端版本，'+delay/1000+' 秒后自动重试。';
    retryTimer=setTimeout(()=>{
      if(!document.hidden&&!stopped&&!paused&&navigator.onLine!==false)sync().catch(()=>{});
    },delay);
  }
  async function syncNow(){
    clearTimeout(timer);clearTimeout(retryTimer);
    await commit();
    if(!online())return;
    busy=true;signal();
    try{
      if(record.service)bound(record);
      const update=linked?await reconcileFile(lock,record,linked,false,()=>deviceValid(device.epoch)):
        await syncCloud();
      const seq=persisted,snap=record.values;
      cloudError='';retries=0;
      if(update.rev===record.rev&&update.shared?.stamp===record.shared?.stamp&&sameProfile(update.values,record.values)&&sameProfile(update.base,record.base)){
        record.checked=update.checked;
      }else{
        const next=await writeRecord(lock,update,device.epoch);
        if(!next)throw conflict();
        apply({...update,serial:next},snap,seq);announce();
      }
      if(seq!==changed||!sameProfile(record.base,values))debounceSync();
    }catch(error){
      if(lock.linked&&error?.status===401){
        // The owner revoked this device or changed the password. Keep an
        // encrypted local copy of unsent work, but invalidate the login.
        await commit().catch(()=>{});
        await signOutDevice(false,device.epoch);
        stop();location.reload();
      }
      cloudError=error.message;retryLater(error);throw error;
    }
    finally{busy=false;signal()}
  }
  function sync(){
    if(checking)return checking;
    checking=serial(syncNow).finally(()=>{checking=null});
    return checking;
  }
  const remember=async(newRecord,handle,pause)=>{
    const seq=changed,capture=record.values;
    const id=await writeRecord(lock,newRecord,device.epoch,handle,pause);
    if(!id)throw conflict();
    if(handle!==undefined){linked=handle;cloudError=''}
    if(pause!==undefined){paused=pause;cloudError=''}
    apply({...newRecord,serial:id},capture,seq);announce();
  };
  async function modify(transform){
    await serial(async()=>{
      await commit();
      const next=transform(record.values);
      await remember({...record,values:cleanProfile(next)});
    });
    debounceSync();
  }
  async function verify(password){
    const check=await unlockProfile(lock.id,password);
    if(await accessProof(check)!==await accessProof(lock))throw Error('当前口令不正确。');
  }
  async function steam(){
    bound(record);
    if(endpoint!==cloudOrigin||stopped||paused||linked)throw Error('请在正式站登录并开启账号同步。');
    const {steamAccess}=await import('./account-steam.js?v=52');
    return steamAccess(lock,async()=>{
      const state=await deviceState(device.epoch);
      return !stopped&&!paused&&!linked&&state?.id===lock.id&&!state.paused&&!state.link&&record.service===endpoint;
    });
  }
  function stop(){
    stopped=true;window.dispatchEvent(new Event('infodiff-account-stop'));clearTimeout(timer);clearTimeout(retryTimer);clearInterval(poll);
    // Keep guest storage unreachable while the browser is leaving this session.
    bindProfile({get:()=>null,set:()=>false});
  }
  async function checkDevice(){
    if(stopped)return;
    try{
      if(!await deviceValid(device.epoch)){
        stop();location.reload();return;
      }
      await serial(commit);
    }catch{ /* Remain offline with an explicit local warning. */ }
  }
  const refresh=async()=>{
    if(document.hidden||stopped)return;
    await checkDevice();
    if(!stopped&&(linked||record.service&&!paused&&navigator.onLine!==false))sync().catch(()=>{});
  };
  const poll=setInterval(()=>{if(!document.hidden&&!stopped)refresh()},120000);
  window.addEventListener('storage',e=>{
    if(stopped)return;
    if(!e.key||e.key===pulseKey)checkDevice();
  });
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden)return refresh();
    // On phones background timers can be suspended before the debounce fires.
    // Best effort only. The next opening still reconciles any unsent local copy.
    if(!stopped&&record.service&&!paused&&navigator.onLine!==false&&
      (changed!==persisted||!sameProfile(record.base,values)))sync().catch(()=>{});
  });
  window.addEventListener('focus',()=>{
    if(Date.now()-record.checked>10000)refresh();
  });
  window.addEventListener('online',refresh);
  window.addEventListener('pageshow',e=>{if(e.persisted)refresh()});
  window.addEventListener('beforeunload',e=>{
    if(!stopped&&changed!==persisted){e.preventDefault();e.returnValue=''}
  });
  if(linked||record.service&&!paused&&navigator.onLine!==false)queueMicrotask(()=>sync().catch(()=>{}));
  return {
    async steamState(){return (await steam()).state()},
    async steamRead(){return (await steam()).read()},
    steamBind:text=>serial(async()=>{await commit();return (await steam()).bind(text)}),
    steamOff:password=>serial(async()=>{
      await verify(password);await commit();await (await steam()).disconnect();
      try{localStorage.setItem(pulseKey,'library-off-'+freshId())}catch{/* readers also recheck online */}
    }),
    async authorizeScreen(invite){
      bound(record);
      if(stopped||paused||linked)throw Error('请先恢复账号同步。');
      const {scanScreen}=await import('./account-screen.js?v=52');
      return scanScreen(invite,lock,device,async()=>{
        const active=await deviceState(device.epoch);
        return !stopped&&!!active&&!active.paused&&!active.link&&record.service===endpoint;
      });
    },
    async pairing(){
      bound(record);
      if(lock.linked||stopped||paused||linked)throw Error('请先用口令登录云端账号并开启同步。');
      const {ownerPair}=await import('./account-pair.js?v=52');
      return ownerPair(lock,device,async()=>{
        const active=await deviceState(device.epoch);
        return !stopped&&!!active&&!active.paused&&!active.link&&record.service===endpoint;
      });
    },
    status,sync,flush:()=>serial(commit),exportFile:()=>backup(lock,values),readPlan:()=>values['plan-copy'],
    mergeGuest:include=>modify(v=>mergeProfiles({},guestSnapshot(localStorage,include),v)),
    async importFile(pack,oldPassword){
      const key=oldPassword?await unlockProfile(lock.id,oldPassword):lock;
      const data=await openFile(key,pack);
      return modify(v=>mergeProfiles({},data,v));
    },
    previous:()=>previousCopies(lock.id),
    async recover(serial,password){
      const old=await unlockProfile(lock.id,password);
      const copy=await savedRecord(old,serial);
      if(!copy)throw locally();
      return modify(v=>mergeProfiles({},copy.values,v));
    },
    savePlan:copy=>modify(v=>({...v,'plan-copy':copy})),
    pauseSync:pause=>serial(async()=>{
      await commit();
      if(!record.service)throw Error('未绑定账号服务。');
      if(!pause)bound(record);
      clearTimeout(retryTimer);retries=0;
      await remember(record,undefined,pause);
      if(!pause)await syncNow();
    }),
    linkFile:handle=>serial(async()=>{
      await commit();
      if(record.service)throw Error('同一时间只能启用一种同步方式。');
      const update=await reconcileFile(lock,record,handle,true,()=>deviceValid(device.epoch));
      await remember(update,handle);
    }),
    unlinkFile:()=>serial(async()=>{
      await commit();
      if(!linked||record.service)throw Error('尚未关联文件。');
      await remember({...record,checked:0},null);
    }),
    connect:()=>serial(async()=>{
      await commit();
      if(!endpoint||record.rev||linked)throw Error('请先核对同步服务。');
      const next=await connectProfile(lock,{...record,service:endpoint});
      await remember(next);
      if(!sameProfile(next.base,next.values))debounceSync();
    }),
    async changePassword(password,replacement){
      await serial(async()=>{
        await verify(password);
        if(password===replacement)throw Error('新旧口令不能相同。');
        await commit();
        if(paused)throw Error('请先恢复服务端同步再修改口令。');
        if(linked)throw Error('请先同步并断开共用文件，改口令后重新导出。');
        await syncNow();
        const key=await makeDeviceKey();
        const next=await unlockProfile(lock.id,replacement,key);
        let update=record.shared?{...record,shared:null,base:{},checked:0}:record;
        if(record.service){
          const rewrap=endpoint===cloudOrigin?await (await steam()).rewrap(next):undefined;
          const response=await api(lock,'rotate',record.rev,record.values,next,endpoint,fetch,rewrap);
          update={...record,rev:response.revision,base:record.values,checked:Date.now()};
        }
        const saved=await writeRecord(next,update,device.epoch);
        if(!saved)throw conflict();
        await useTicket(next,key,device.trust);stop();
      });
    },
    async logout(){
      await serial(async()=>{
        await commit();
        if(lock.linked&&navigator.onLine!==false){
          const leave=import('./account-pair.js?v=52').then(m=>m.leavePair(lock)).catch(()=>{});
          await Promise.race([leave,new Promise(resolve=>setTimeout(resolve,2000))]);
        }
        await signOutDevice(false,device.epoch);stop();
      });
    },
    async remove(password,cloud){
      await serial(async()=>{
        await verify(password);await commit();
        if(cloud){
          if(paused)throw Error('请先恢复同步再删除服务端账号。');
          bound(record);
          await api(lock,'delete',record.rev);
        }
        if(!await removeRecord(lock,record.serial))throw conflict();
        await signOutDevice();stop();
      });
    }
  };
}
