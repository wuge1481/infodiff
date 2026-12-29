// Optional independent account service. Never started by the reader, a build
// or a scheduled fetch. Bind loopback only, behind the operator's TLS proxy.
import {createServer} from 'node:http';
import {isIP} from 'node:net';
import {homedir} from 'node:os';
import {existsSync,lstatSync,mkdirSync,realpathSync} from 'node:fs';
import {join,resolve,sep} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {limiter,localDB,sendAccount} from './account-local.mjs';
import {createPreviewServer} from './serve.mjs';
import {assertPublicSite} from './public-safety.mjs';

export function pinnedOrigin(input){
  const fail=()=>{throw Error('请指定自有 HTTPS 域名，不能包含路径、账号或查询参数。')};
  if(typeof input!=='string'||input.length>255||!/^https:\/\/[a-z0-9.-]+(?::\d{1,5})?$/.test(input))fail();
  let url;
  try{url=new URL(input)}catch{fail()}
  if(url.origin!==input||isIP(url.hostname)||!url.hostname.includes('.')||
     url.hostname.split('.').some(k=>!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(k))||
     /(?:^|\.)(github\.io|pages\.dev|workers\.dev)$/.test(url.hostname))fail();
  return url;
}

export function standbyServer(db,input,siteRoot){
  const url=pinnedOrigin(input);
  const site=createPreviewServer(siteRoot);
  const env={SYNC_DB:db,SITE_ORIGIN:url.origin,LOGIN_RATE:limiter(90),NEW_RATE:limiter(10)};
  const config='export const cloudOrigin='+JSON.stringify(url.origin)+';\n'+
    "export const endpoint=location.origin===cloudOrigin?cloudOrigin:'';\n";
  const server=createServer({requestTimeout:30000,headersTimeout:15000},async(req,res)=>{
    const reject=()=>{res.writeHead(403,{'Cache-Control':'no-store'});res.end()};
    if(req.headers.host!==url.host||req.headers['x-forwarded-proto']!=='https')return reject();
    res.setHeader('Strict-Transport-Security','max-age=86400');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('X-Frame-Options','DENY');
    if(req.url==='/v1/account'){
      // The local TLS terminator must overwrite this header with one IP.
      const ip=req.headers['x-forwarded-for'];
      if(!isIP(ip)||req.headers.origin!==url.origin)return reject();
      return sendAccount(req,res,env,ip);
    }
    if(req.url.split('?')[0]==='/account-config.js'){
      if(!['GET','HEAD'].includes(req.method))return reject();
      res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-store'});
      return res.end(req.method==='HEAD'?'':config);
    }
    site.emit('request',req,res);
  });
  server.on('close',()=>db.close());
  return server;
}

export async function startStandby(input=process.env.INFODIFF_STANDBY_ORIGIN,current=false){
  const {origin}=pinnedOrigin(input);
  const root=realpathSync.native(fileURLToPath(new URL('./site',import.meta.url)));
  const publicRoot=current?await (await import('./self-host.mjs')).preparePublic():root;
  const dir=resolve(homedir(),'.infodiff','standby');
  mkdirSync(dir,{recursive:true,mode:0o700});
  const home=realpathSync.native(dir);
  if([root,publicRoot].some(base=>(home+sep).toLowerCase().startsWith((base+sep).toLowerCase())))throw Error('请将数据库放在站点外。');
  const file=join(home,'profiles.sqlite');
  if(existsSync(file)&&!lstatSync(file).isFile())throw Error('账号数据库路径异常。');
  assertPublicSite(publicRoot,process.env);
  const db=await localDB(file);
  const server=standbyServer(db,origin,publicRoot);
  server.once('error',()=>{db.close();console.error('接管服务未启动，请检查回环端口和本机权限。');process.exitCode=1});
  server.listen(8795,'127.0.0.1',()=>console.log('接管服务仅监听本机 8795，等待自有 HTTPS 反向代理。'));
  return server;
}
if(process.argv[1]&&existsSync(process.argv[1])&&pathToFileURL(realpathSync.native(process.argv[1])).href===import.meta.url){
  startStandby(undefined,process.argv.includes('--current')).catch(()=>{
    console.error('未启用接管服务。请先阅读 docs/CONTINUITY.md，并配置独立的 HTTPS 域名和专用数据库。');
    process.exitCode=1;
  });
}
