// Portable accounts are opt-in snapshots. Only a user-selected, authenticated
// snapshot can become a live file. Never create, rename or enumerate other files.
import {accountNumber,profileLimit,freshId,sealProfile,unsealProfile} from './account-crypto.js?v=47';
import {cleanProfile,mergeProfiles,sameProfile} from './account-data.js?v=47';

const invalid=()=>Error('请选择「账号与同步」导出的加密账号文件。');
const changed=()=>Error('共用文件刚被改动或换成了旧版。已停止写入，请另存本机备份后核对。');
const denied=()=>Error('不能读写共用文件。进度保留在本机，请到账号中心重新授权或选择文件。');
const id=x=>typeof x==='string'&&/^[a-f0-9]{32}$/.test(x);
const version=x=>x&&id(x.group)&&id(x.stamp)&&Number.isSafeInteger(x.rev)&&x.rev>0&&x.rev<1e12;
const head=()=>({group:freshId(),stamp:freshId(),rev:1});
export const supported=()=>typeof globalThis.showOpenFilePicker==='function';
export function checkFile(pack){
  if(pack?.format!=='infodiff-account'||pack.v!==1||typeof pack.box!=='string'||pack.box.length>profileLimit*2||
    Object.keys(pack).length!==4)throw invalid();
  return accountNumber(pack.id);
}
export async function readFile(file){
  if(!file||file.size>profileLimit*2+512)throw invalid();
  const pack=JSON.parse(await file.text());
  checkFile(pack);return pack;
}
async function unpack(lock,pack){
  if(checkFile(pack)!==lock.id)throw Error('这个文件属于其他账号。');
  const data=await unsealProfile(lock,pack.box,'file',1);
  if(data?.v!==1||!data.values||typeof data.values!=='object'||Array.isArray(data.values))throw invalid();
  return {values:cleanProfile(data.values),shared:version(data.shared)?data.shared:null};
}
export const openFile=async(lock,pack)=>(await unpack(lock,pack)).values;
export const backup=async(lock,values,shared=head())=>JSON.stringify({format:'infodiff-account',v:1,id:lock.id,
  box:await sealProfile(lock,{v:1,values:cleanProfile(values),shared},'file',1)});

export async function chooseFile(){
  if(!supported())throw Error('此浏览器暂不支持直接共用文件，请导入或导出加密账号文件。');
  const [handle]=await globalThis.showOpenFilePicker({multiple:false,excludeAcceptAllOption:true,
    types:[{description:'每日信息差 · 加密账号',accept:{'application/json':['.json']}}]});
  if(!handle||handle.kind!=='file')throw invalid();
  if(await handle.requestPermission({mode:'readwrite'})!=='granted')throw denied();
  return handle;
}
async function writeChecked(handle,original,output,active){
  // Some browsers only coordinate exclusive writes inside a single browser.
  // Check the actual ciphertext before committing and re-open after the swap.
  const stream=await handle.createWritable({mode:'exclusive'});
  const verify=async()=>{
    const latest=await handle.getFile();
    if(latest.size!==original.length||!(await active())||await latest.text()!==original)throw changed();
  };
  try{
    await verify();
    await stream.write(output);
    await verify();
    await stream.close();
  }catch(error){
    await stream.abort().catch(()=>{});
    throw error;
  }
  const final=await handle.getFile();
  if(final.size!==output.length||await final.text()!==output)throw changed();
}
async function reconcile(lock,record,handle,connecting,active){
  if(!handle||record.service||await handle.queryPermission({mode:'readwrite'})!=='granted')throw denied();
  const file=await handle.getFile();
  if(file.size>profileLimit*2+512)throw invalid();
  const original=await file.text(),pack=JSON.parse(original);
  if(file.size!==original.length||JSON.stringify(pack)!==original||pack?.id!==lock.id)throw invalid();
  const data=await unpack(lock,pack);
  const last=record.shared,current=data.shared;
  if(!current)throw Error('请先单独导入这份旧文件，再导出一份新版账号文件用于共用。');
  const same=!!last&&current.group===last.group;
  if(!same&&!connecting)throw changed();
  if(same&&(current.rev<last.rev||current.rev===last.rev&&current.stamp!==last.stamp||
    current.rev===last.rev+1&&current.parent!==last.stamp))throw changed();
  const values=same&&current.rev===last.rev?record.values:
    mergeProfiles(same?record.base:{},record.values,data.values);
  let shared=current;
  if(!sameProfile(values,data.values)){
    shared={group:current.group,rev:current.rev+1,stamp:freshId(),parent:current.stamp};
    const output=await backup(lock,values,shared);
    await writeChecked(handle,original,output,active);
  }
  return {...record,rev:0,service:'',checked:Date.now(),base:values,values,shared};
}
export async function reconcileFile(lock,record,handle,connecting=false,active=async()=>true){
  try{return await reconcile(lock,record,handle,connecting,active)}
  catch(error){
    if(error?.name==='NoModificationAllowedError')throw Error('共用文件正被其他页面使用，请稍后同步。');
    if(error instanceof DOMException)throw denied();
    if(error instanceof SyntaxError)throw invalid();
    throw error;
  }
}
