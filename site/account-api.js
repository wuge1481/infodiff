import {accessProof,cloudLimit,sealProfile,unsealProfile} from './account-crypto.js?v=48';
import {cleanProfile,mergeProfiles,sameProfile} from './account-data.js?v=48';
import {endpoint} from './account-config.js?v=48';

function issue(code){
  return Object.assign(Error(({
    400:'同步请求格式不正确。请更新网站后再试。',401:'账号或口令不正确，或该账号已更改。请核对后重新登录。',
    402:'账号服务要求付费，已保留本机记录。可导出加密账号，本站不会自动付费。',
    403:'此网站未获同步服务授权。',409:'另一台设备刚刚更新，请重试同步。',
    413:'账号超出云端单份容量，请导出备份并整理。',429:'请求较频繁，请稍后同步。',
    507:'云端存储已满，改动仍在本机。'
  })[code]||'暂时无法连接账号服务，请稍后重试。'),{status:code});
}
// Only retry transient transport errors. An account rejection, limit or
// incompatible revision needs a deliberate response, never a replayed write.
export function temporaryFailure(error){
  return [408,500,502,503,504,520,521,522,523,524].includes(error?.status);
}
export async function loginRead(lock,revision,call=api,onRetry){
  try{return await call(lock,'read',revision)}
  catch(error){
    if(!temporaryFailure(error)||globalThis.navigator?.onLine===false)throw error;
    onRetry?.();
    await new Promise(resolve=>setTimeout(resolve,800));
    if(globalThis.navigator?.onLine===false)throw error;
    return call(lock,'read',revision);
  }
}
export async function api(lock,action,revision,values,replace,origin=endpoint,send=fetch,rewrap){
  if(!origin)throw Error('此站尚未配置云端同步，仍可以使用加密账号文件。');
  const proof=await accessProof(lock);
  const body={action,revision,id:lock.id};
  if(values){
    body.box=await sealProfile(replace||lock,{v:1,values},'cloud',revision+1);
    if(body.box.length>cloudLimit)throw issue(413);
  }
  if(replace)body.next=await accessProof(replace);
  if(action==='rotate'&&rewrap)body.rewrap=rewrap;
  let response;
  try{
    response=await send(origin+'/v1/account',{method:'POST',credentials:'omit',redirect:'error',
      referrerPolicy:'no-referrer',cache:'no-store',signal:AbortSignal.timeout(15000),
      headers:{Authorization:'Bearer '+proof,'Content-Type':'application/json'},body:JSON.stringify(body)});
  }catch{throw issue(503)}
  // A hosting provider's sign-in page must not look like revocation.
  if(response.status===401&&!response.headers.get('Content-Type')?.includes('application/json'))throw issue(503);
  if(!response.ok)throw issue(response.status);
  if(!response.headers.get('Content-Type')?.includes('application/json'))throw issue(503);
  let data;
  try{data=await response.json()}catch{throw issue(503)}
  if(!Number.isSafeInteger(data?.revision)||data.revision<0)throw issue(503);
  if(action!=='read'){
    if(data.revision!==(action==='delete'?0:revision+1))throw issue(503);
    return {revision:data.revision};
  }
  if(data.revision<revision)throw Error('云端返回了较早的版本，已停止覆盖。');
  if(data.revision===revision&&revision>0&&!data.box)return {revision};
  if(!data.revision||typeof data.box!=='string'||data.box.length>cloudLimit)throw issue(503);
  const remote=await unsealProfile(lock,data.box,'cloud',data.revision);
  if(remote?.v!==1||!remote.values)throw Error('云端账号版本不兼容。');
  return {revision:data.revision,values:cleanProfile(remote.values)};
}

// A phone can lose the reply after the service has already created the account.
// Recover only after the server authenticates this key and the browser decrypts the copy.
export async function connectProfile(lock,record,call=api){
  const {values}=record;
  try{
    const created=await call(lock,'create',0,values);
    return {...record,base:values,shared:null,rev:created.revision,checked:Date.now()};
  }catch(error){
    // A timeout is ambiguous. Check once, without sending another create.
    // If the check also fails, preserve the original error and the staged copy.
    const ambiguous=error.status>=500&&error.status<600&&error.status!==507;
    if(error.status!==409&&!ambiguous)throw error;
    let existing;
    try{existing=await call(lock,'read',0)}
    catch(check){throw ambiguous?error:check}
    return {...record,values:mergeProfiles({},values,existing.values),base:existing.values,
      shared:null,rev:existing.revision,checked:Date.now()};
  }
}

// The request used an earlier encrypted snapshot. A local edit made while it
// was travelling must be compared to that snapshot, not the older cloud base.
export function acceptReceipt(sent,latest,receipt){
  if(latest.serial===sent.serial)return receipt;
  if(latest.service!==sent.service||latest.rev!==sent.rev||!sameProfile(latest.base,sent.base))return null;
  return {...receipt,serial:latest.serial,values:mergeProfiles(sent.values,latest.values,receipt.values)};
}

// A write based on an outdated revision cannot replace a more recent cloud copy.
// Re-read on a version conflict, merging both sets of changes from their common base.
export async function reconcile(lock,record,call=api){
  if(!record.service||!record.rev)throw Error('这是本机账号，请先连接同步服务。');
  const {rev,base,values}=record;
  for(let i=0;i<4;i++){
    const remote=await call(lock,'read',rev);
    const next=remote.values?mergeProfiles(base,values,remote.values):values;
    let revision=remote.revision;
    if(!sameProfile(next,remote.values||base)){
      try{
        const result=await call(lock,'write',revision,next);
        revision=result.revision;
      }catch(error){
        if(error.status===409)continue;
        if(!temporaryFailure(error))throw error;
        // A missing response need not mean a lost write. Never replay the write
        // here. Verify its revision and contents with the authenticated reader.
        const seen=await call(lock,'read',revision);
        if(seen.revision!==revision+1||!seen.values||!sameProfile(seen.values,next))throw error;
        revision=seen.revision;
      }
    }
    return {...record,base:next,values:next,rev:revision,checked:Date.now()};
  }
  throw issue(409);
}
