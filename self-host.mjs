// 零依赖自托管。刷新与恢复只写专用工作区，独立目录校验成功后才替换在用站点。
import {
  copyFileSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync,
  readdirSync, realpathSync, renameSync, rmSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { spawn } from 'node:child_process';
import { homedir } from 'node:os';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { realpath } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createPreviewServer } from './serve.mjs';
import { stampRelease } from './weekly-series.mjs';
import { stampOffline } from './offline-index.mjs';
import { backup, dataFiles, readBackup, writeData } from './snapshots.mjs';
import { assertPublicSite, safeError } from './public-safety.mjs';

const root=dirname(fileURLToPath(import.meta.url));
const bundled=join(root,'site');
const clock=8*60*60*1000;
const day=24*60*60*1000;
const defaultSchedule='07:30,12:30,19:00,23:30,00:30';

export function nextRefresh(now, schedule=defaultSchedule) {
  const times=schedule.split(',').map(s=>s.trim());
  if (!times.length || times.length>12 || times.some(s=>!/^([01]\d|2[0-3]):[0-5]\d$/.test(s))) {
    throw new Error('刷新时刻应为北京时间 HH:mm，多项用英文逗号分隔，最多 12 项');
  }
  const midnight=Math.floor((now+clock)/day)*day-clock;
  return Math.min(...times.map(t=>{
    const [h,m]=t.split(':').map(Number);
    const at=midnight+(60*h+m)*60000;
    return at>now?at:at+day;
  }));
}

function workspace() {
  const wanted=resolve(process.env.INFODIFF_HOME || join(homedir(),'.infodiff'));
  mkdirSync(wanted,{recursive:true,mode:0o700});
  const home=realpathSync.native(wanted);
  if (home===root || home===bundled || home.startsWith(bundled+sep)) throw new Error('工作区必须在站点目录之外');
  const marker=join(home,'.infodiff-v1');
  if (!existsSync(marker)) {
    // The account-only launcher can be used before the first public
    // workspace is initialized. Never adopt an unrelated non-empty path.
    const known=name=>{
      if(process.env.INFODIFF_HOME)return false;
      const stat=lstatSync(join(home,name));
      return name==='standby'?stat.isDirectory():
        /^accounts-v1\.sqlite(?:-journal|-shm|-wal)?$/.test(name)&&stat.isFile();
    };
    if (!readdirSync(home).every(known)) throw new Error('首次启动需要专用空目录');
    writeFileSync(marker,'infodiff-runtime\n',{flag:'wx'});
  }
  if (!lstatSync(marker).isFile() || readFileSync(marker,'utf8')!=='infodiff-runtime\n') throw new Error('工作区标志不符');
  return home;
}

async function run(directory,script) {
  // 不向额外数据补充脚本或校验器传递抓取所需的凭据。
  const env={INFODIFF_STAGED:'true'};
  for (const name of ['PATH','Path','HOME','TEMP','TMP','USERPROFILE','SystemRoot','SYSTEMROOT','LANG','TZ']) {
    if (process.env[name]) env[name]=process.env[name];
  }
  if (script==='fetch.mjs') {
    for (const name of ['ZHIHU_COOKIE','REDDIT_CLIENT_ID','REDDIT_CLIENT_SECRET',
      'AI_BASE_URL','AI_MODEL','AI_API_KEY','DEEPSEEK_API_KEY','LOCAL_AI','LOCAL_AI_PORT',
      'LOCAL_AI_MODEL','AI_CALL_LIMIT','PUBLISH_STEAM_LIBRARY','STEAM_ID','STEAM_API_KEY','FORCE_NIGHTLY']) {
      if (process.env[name]) env[name]=process.env[name];
    }
  }
  await new Promise((ok,fail)=>{
    const child=spawn(process.execPath,[script],{
      cwd:directory,env,stdio:['ignore','inherit','inherit'],windowsHide:true,timeout:30*60*1000,
    });
    child.once('error',fail);
    child.once('close',code=>code===0 ? ok() : fail(new Error(script+' 未成功')));
  });
}

function stage(work, entries) {
  for (const file of readdirSync(root).filter(name=>name.endsWith('.mjs'))) {
    copyFileSync(join(root,file),join(work,file));
  }
  writeFileSync(join(work,'package.json'),JSON.stringify({type:'module'}));
  const site=join(work,'site');
  const pay=join(root,'pay');
  if(existsSync(pay)){
    mkdirSync(join(work,'pay'),{recursive:true});
    for(const name of ['collect.py','documents.py','web.py','readers.py','yearbook.py','yearbook-layout.json','images.txt','middle.json','sources.json','requirements.txt']){
      if(existsSync(join(pay,name)))copyFileSync(join(pay,name),join(work,'pay',name));
    }
  }
  cpSync(bundled,site,{
    recursive:true,filter:path=>!['data','history'].includes(relative(bundled,path)),
  });
  writeData(entries,site);
  // 旧版工作区和备份可能早于新栏目。只补缺失的公开种子，保留已有进度和快照。
  for (const name of ['learn.json','perks.json','anime.json','pay-reports.json']) {
    const seed=join(bundled,'data',name), target=join(site,'data',name);
    if (!existsSync(target) && existsSync(seed)) copyFileSync(seed,target);
  }
  assertPublicSite(site,process.env);
  return site;
}

async function update(mode,argument) {
  const home=workspace();
  const current=join(home,'current');
  const folder=join(home,'backups');
  const recovery=join(home,'recovery');
  const lock=join(home,'update.lock');
  writeFileSync(lock,String(process.pid),{flag:'wx'});
  let work;
  try {
    work=mkdtempSync(join(home,'stage-'));
    // 进程若在两次改名之间退出，下次启动先恢复原版本。
    if (existsSync(recovery) && !existsSync(current)) renameSync(recovery,current);
    if (existsSync(recovery)) renameSync(recovery,join(home,basename(work)+'-previous'));
    const hasCurrent=existsSync(current);
    if (hasCurrent && !lstatSync(current).isDirectory()) throw new Error('当前目录异常');
    const source=hasCurrent?current:bundled;
    if (mode==='backup') {
      console.log('备份已写入',backup(source,folder));
      return;
    }
    if ((mode==='restore'||mode==='export') && !argument) throw new Error('缺少路径');
    const entries=mode==='restore' ? readBackup(resolve(argument)) : dataFiles(source);
    const site=stage(work,entries);
    if (mode==='refresh') {
      await run(work,'fetch.mjs');
      // 通识补充已在 fetch 内共享本轮模型预算，其余脚本无需抓取凭据。
      for (const [script,label] of [['perks.mjs','AI 福利'],['anime.mjs','新番'],['extras.mjs','附加索引']]) {
        if (!existsSync(join(work,script))) continue;
        try { await run(work,script); }
        catch { console.warn(label+'未更新，请检查相关信源'); }
      }
    }
    // Rebuild the offline index after restores and when optional collectors
    // failed. Old backups may predate this release or the offline manifest.
    assertPublicSite(site,process.env);
    await run(work,'validate.mjs');
    // A restart, restore or static export must keep the original snapshot
    // byte-for-byte, including its source edition and publication timestamp.
    // Only a real refresh publishes a new release signal.
    if(mode==='refresh')stampRelease(site);
    try { stampOffline(site); }
    catch {
      // A legacy archive may not include all mandatory sections. Never
      // serve an earlier manifest against the newly restored files.
      rmSync(join(site,'data','offline.json'),{force:true});
      console.warn('此快照无法生成完整离线清单，已保留校验通过的公开栏目。');
    }
    assertPublicSite(site,process.env);
    if (mode==='export') {
      const output=resolve(argument);
      // 只允许写入新的独立目录。避免把运行区、站点源码、任意现有文件当作导出目标。
      const parent=realpathSync.native(dirname(output));
      if ([home,bundled].some(base=>parent===base || parent.startsWith(base+sep))) throw new Error('请选择独立目录');
      mkdirSync(output);
      // Node 24 的 cpSync 对已由 mkdirSync 创建的目标目录也会触发 errorOnExist，目录本身已由 mkdirSync 排他创建，这里只需保证不覆盖已有文件。
      cpSync(site,output,{recursive:true,force:false,errorOnExist:false});
      console.log('静态站点已导出',output);
      return;
    }
    if (mode==='refresh'||mode==='restore') {
      try { backup(source,folder,true); }
      catch (error) {
        if (mode!=='restore') throw error;
        // 允许从损坏数据恢复，同时保留原目录供人工检查。
        if (hasCurrent) renameSync(current,join(home,basename(work)+'-damaged'));
      }
    }
    if (existsSync(current)) renameSync(current,recovery);
    try { renameSync(site,current); }
    catch (e) {
      if (existsSync(recovery)) renameSync(recovery,current);
      throw e;
    }
    if (existsSync(recovery)) renameSync(recovery,join(work,'previous'));
    if (mode==='restore') console.log('数据已恢复');
    if (mode==='refresh') console.log('本轮更新已发布到本机');
    return current;
  } finally {
    try { if (work) rmSync(work,{recursive:true,force:true,maxRetries:3}); }
    finally { unlinkSync(lock); }
  }
}

function scheduleRefresh(schedule) {
  const at=nextRefresh(Date.now(),schedule);
  console.log('下次自动刷新（北京时间）',new Date(at+clock).toISOString().slice(0,16).replace('T',' '));
  setTimeout(async()=>{
    try { await update('refresh'); }
    catch (err) { console.warn('刷新未完成，继续提供原有数据。',safeError(err)); }
    scheduleRefresh(schedule);
  },Math.max(1,at-Date.now()));
}

// Explicitly selectable by either account server. Rebuild the public
// interface from this release and validate the snapshot before serving it.
export const preparePublic=()=>update('serve');

export async function main(mode='start',argument) {
  if (!['start','serve','refresh','backup','restore','export'].includes(mode)) {
    console.log('用法 node self-host.mjs start | serve | refresh | backup | restore <备份文件> | export <新目录>');
    if (mode!=='--help') process.exitCode=1;
    return;
  }
  if (mode!=='start' && mode!=='serve') return update(mode,argument);
  const host=process.env.INFODIFF_HOST || '127.0.0.1';
  const port=Number(process.env.INFODIFF_PORT || '8787');
  if (!Number.isInteger(port) || port<1 || port>65535) throw new Error('端口无效');
  const schedule=process.env.INFODIFF_SCHEDULE || defaultSchedule;
  if (mode==='start') nextRefresh(Date.now(),schedule);
  const current=await update(mode);
  const server=createPreviewServer(current);
  server.on('error',error=>{console.error('启动服务失败',error.code); process.exitCode=1;});
  server.listen(port,host,()=>{
    console.log('本机站点 http://'+host+':'+port);
    if (mode==='start') scheduleRefresh(schedule);
  });
}

if (process.argv[1] && pathToFileURL(await realpath(process.argv[1]).catch(()=>process.argv[1])).href===import.meta.url) {
  main(process.argv[2],process.argv[3]).catch(err=>{
    console.error('操作未完成，请检查目录、参数、校验结果或工作区锁。',safeError(err));
    process.exitCode=1;
  });
}
