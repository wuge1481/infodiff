// Optional loopback-only profile service for one computer. Only the public site
// is served. Database and encryption material never belong under site/.
import {execFile} from 'node:child_process';
import {createServer} from 'node:http';
import {homedir} from 'node:os';
import {readFileSync,mkdirSync,realpathSync,lstatSync,existsSync} from 'node:fs';
import {join,sep} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createPreviewServer} from './serve.mjs';
import {serveAccount} from './worker/account.js';
export const localOrigin='http://127.0.0.1:8794';
export async function localDB(file=':memory:'){
  const {DatabaseSync}=await import('node:sqlite');
  const database=new DatabaseSync(file);
  database.exec(readFileSync(new URL('./worker/account.sql',import.meta.url),'utf8'));
  return {close:()=>database.close(),async batch(jobs){
    database.exec('BEGIN IMMEDIATE');
    try{
      const rows=jobs.map(job=>({results:job.rows()}));
      database.exec('COMMIT');
      return rows;
    }catch(e){database.exec('ROLLBACK');throw e}
  },prepare(sql){
    const query=database.prepare(sql);
    return {bind:(...params)=>({
      rows:()=>query.all(...params),
      first:async()=>query.get(...params)??null,
      all:async()=>({results:query.all(...params)}),
      run:async()=>({meta:query.run(...params)})
    })};
  }};
}
export function limiter(cap){
  let window=-1;const used=new Map();
  return {async limit({key}){
    const tick=Math.floor(Date.now()/60000);
    if(window!==tick){used.clear();window=tick}
    if(!used.has(key)&&used.size>=4096)return {success:false};
    used.set(key,(used.get(key)||0)+1);
    return {success:used.get(key)<=cap};
  }};
}
export async function sendAccount(req,res,env,ip='local'){
  if(!['POST','OPTIONS'].includes(req.method)){res.writeHead(405);res.end();return}
  try{
    const headers=new Headers();
    for(const key of ['authorization','content-type','origin','content-length']){
      if(req.headers[key])headers.set(key,req.headers[key]);
    }
    headers.set('CF-Connecting-IP',ip);
    const input=new Request(env.SITE_ORIGIN+'/v1/account',{method:req.method,headers,
      ...(req.method==='POST'?{body:req,duplex:'half'}:{})});
    const reply=await serveAccount(input,env);
    res.writeHead(reply.status,Object.fromEntries(reply.headers));res.end(Buffer.from(await reply.arrayBuffer()));
  }catch{res.writeHead(503);res.end()}
}
export function localServer(db,siteRoot){
  const site=createPreviewServer(siteRoot);
  const env={SYNC_DB:db,SITE_ORIGIN:localOrigin,LOGIN_RATE:limiter(90),NEW_RATE:limiter(10)};
  const server=createServer(async(req,res)=>{
    if(req.headers.host!=='127.0.0.1:8794'){res.writeHead(403);res.end();return}
    if(req.url!=='/v1/account'){site.emit('request',req,res);return}
    await sendAccount(req,res,env);
  });
  server.on('close',()=>db.close());
  return server;
}
if(process.argv[1]&&existsSync(process.argv[1])&&pathToFileURL(realpathSync.native(process.argv[1])).href===import.meta.url){
  const dir=join(homedir(),'.infodiff');
  mkdirSync(dir,{recursive:true,mode:0o700});
  const siteRoot=process.argv.includes('--current')?await (await import('./self-host.mjs')).preparePublic():undefined;
  const root=realpathSync.native(fileURLToPath(new URL('./site/',import.meta.url)));
  const home=realpathSync.native(dir);
  if([root,siteRoot].some(base=>base&&(home+sep).toLowerCase().startsWith((base+sep).toLowerCase())))
    throw Error('数据库不得保存在公开目录中。');
  const file=join(home,'accounts-v1.sqlite');
  if(existsSync(file)&&!lstatSync(file).isFile())throw Error('账号数据库路径异常。');
  const db=await localDB(file);
  const server=localServer(db,siteRoot);
  server.once('error',()=>{db.close();console.error('无法启动，请确认本机 8794 端口可用。');process.exitCode=1});
  server.listen(8794,'127.0.0.1',()=>{
    const url=localOrigin+'/account.html';
    console.log('本机账号服务已就绪 · '+url+'\n仅本机浏览器可用。关闭窗口或按 Ctrl+C 停止。');
    if(process.platform==='win32'&&process.argv.includes('--open')&&process.env.SystemRoot)
      execFile(join(process.env.SystemRoot,'explorer.exe'),[url],{windowsHide:true},()=>{});
  });
}
