// Operator-only utility. Neither reading this module nor the scheduled
// publisher creates a slot. The operator applies the SQL to an EMPTY slot.
import {randomBytes,createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {existsSync,mkdirSync,writeFileSync,realpathSync} from 'node:fs';
import {resolve,dirname,basename,join,sep} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {inviteProof,keyTag,sealInvite} from '../site/steam-box.js';

const hash=s=>createHash('sha256').update(s).digest('hex');
const token=()=>randomBytes(32).toString('base64url');
export async function makeFeed(now=Date.now()){
  const ticket=token(),content=token(),upload=token();
  const deadline=now+30*86400000;
  const slot={ingress:hash(upload),key_tag:await keyTag(content),claim:hash(await inviteProof(ticket)),
    deadline,wrapped:await sealInvite(ticket,content)};
  return {file:JSON.stringify({format:'infodiff-steam-link',v:1,ticket}),slot,content,upload};
}
export function installSQL(slot){
  if(![slot.ingress,slot.key_tag,slot.claim].every(s=>/^[0-9a-f]{64}$/.test(s))||
    !Number.isSafeInteger(slot.deadline)||!/^[\w-]{80,256}$/.test(slot.wrapped))throw Error('Invalid slot');
  return "INSERT INTO steam_private_v1 (slot,ingress,key_tag,claim,deadline,wrapped) VALUES (1,'"+
    slot.ingress+"','"+slot.key_tag+"','"+slot.claim+"',"+slot.deadline+",'"+slot.wrapped+"');\n";
}
const repository='wuge1481/infodiff';
function github(command,input){
  const result=spawnSync('gh',command,{input,encoding:'utf8',windowsHide:true,timeout:60000,
    stdio:['pipe','pipe','pipe'],env:{...process.env,GH_PROMPT_DISABLED:'1',GH_HOST:'github.com'}});
  if(result.error||result.status!==0)throw Error('GitHub 操作未成功。请核对权限及已有凭据。');
  return result.stdout;
}
async function setup(out){
  const root=realpathSync.native(fileURLToPath(new URL('../',import.meta.url)));
  const destination=resolve(out);
  const parent=realpathSync.native(dirname(destination));
  if(!basename(destination)||existsSync(destination)||
    (parent+sep).toLowerCase().startsWith((root+sep).toLowerCase()))throw Error('请使用仓库外新的受保护目录。');
  const keys=['INFODIFF_LIBRARY_CONTENT','INFODIFF_LIBRARY_UPLOAD'];
  const list=JSON.parse(github(['secret','list','--repo',repository,'--json','name']));
  if(list.some(x=>keys.includes(x.name)))throw Error('专用凭据已存在，不覆盖。');
  const data=await makeFeed();
  mkdirSync(destination,{mode:0o700});
  const opt={mode:0o600,flag:'wx',encoding:'utf8'};
  writeFileSync(join(destination,'Steam-Link.json'),data.file,opt);
  // High-entropy credentials go directly to the CLI's stdin. Never pass
  // private values in command lines, plaintext files, or diagnostic output.
  github(['secret','set',keys[0],'--repo',repository],data.content);
  github(['secret','set',keys[1],'--repo',repository],data.upload);
  writeFileSync(join(destination,'install.sql'),installSQL(data.slot),opt);
  console.log('已准备专用凭据。请核对专用库后单独执行初始化。文件有效期至 '+new Date(data.slot.deadline).toISOString());
}
if(process.argv[1]&&existsSync(process.argv[1])&&pathToFileURL(realpathSync.native(process.argv[1])).href===import.meta.url){
  if(process.argv.length!==4||process.argv[2]!=='--prepare-private'){
    console.error('本工具仅供获授权的维护者使用。请先阅读 docs/STEAM_PRIVATE.md。');process.exitCode=1;
  }else{
    try{await setup(process.argv[3])}
    catch{console.error('准备未完成。请私下核对本机文件和仓库凭据状态，切勿发布文件或重试覆盖。');process.exitCode=1}
  }
}
