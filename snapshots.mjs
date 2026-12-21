// 仅备份公开数据。恢复时由当前版本的可信前端重新组装站点，不运行备份中的脚本。
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { gzipSync, gunzipSync } from 'node:zlib';
import { assertPublicSite } from './public-safety.mjs';

const format = 'infodiff-data-v1';
const maxSize = 128 * 1024 * 1024;
const allowedPath = /^(?:data|history(?:\/\d{4}-\d\d-\d\d)?)\/[a-zA-Z0-9][a-zA-Z0-9_-]{0,120}\.json$/;
const automatic = /^auto-\d{17}-[0-9a-f]{12}\.json\.gz$/;
const digest = value=>createHash('sha256').update(value).digest('hex');

// 迁移旧版本也遵守当前部署的公开选择，导出和恢复不能重新打开个人库。
function cleanData(path, content) {
  const data=JSON.parse(content);
  if (path.endsWith('/steam.json') && process.env.PUBLISH_STEAM_LIBRARY!=='true' && data?.myGames!=null) {
    return JSON.stringify({...data,myGames:null},null,2);
  }
  return content;
}

export function dataFiles(site) {
  const entries = [];
  for (const folder of ['data','history']) {
    const root = join(site,folder);
    if (!existsSync(root)) continue;
    if (!lstatSync(root).isDirectory()) throw new Error('数据目录不可读');
    for (const name of readdirSync(root,{recursive:true,encoding:'utf8'})) {
      const file = join(root,name);
      const stat=lstatSync(file);
      if (stat.isDirectory()) continue;
      const path=folder+'/'+name.replaceAll('\\','/');
      if (!stat.isFile() || !allowedPath.test(path)) throw new Error('不应备份的文件');
      const content=cleanData(path,readFileSync(file,'utf8'));
      entries.push({path,content});
    }
  }
  return entries;
}

export function writeData(entries,site) {
  // 限制路径、大小写冲突和内容类型。恢复目录必须为空，避免覆盖已有文件或沿符号链接写入。
  const seen = new Set();
  for (const {path,content} of entries) {
    if (typeof path!=='string' || !allowedPath.test(path) || seen.has(path.toLowerCase()) ||
      typeof content!=='string') throw new Error('无效的备份清单');
    seen.add(path.toLowerCase());
    JSON.parse(content);
  }
  if (!seen.has('data/meta.json') || !seen.has('data/news.json')) throw new Error('数据不全');
  for (const dir of ['data','history']) mkdirSync(join(site,dir));
  for (const {path,content} of entries) {
    const file=join(site,path);
    mkdirSync(dirname(file),{recursive:true});
    writeFileSync(file,cleanData(path,content),{flag:'wx'});
  }
}

export function backup(site,folder,auto=false) {
  assertPublicSite(site,process.env);
  const files=dataFiles(site);
  const body=JSON.stringify({format,files,sha256:digest(JSON.stringify(files))});
  if (Buffer.byteLength(body)>maxSize) throw new Error('备份过大');
  mkdirSync(folder,{recursive:true,mode:0o700});
  if (!lstatSync(folder).isDirectory()) throw new Error('备份目录不可用');
  const id = new Date().toISOString().replace(/\D/g,'')+'-'+randomUUID().replaceAll('-','').slice(0,12);
  const archive=join(folder,(auto?'auto-':'manual-')+id+'.json.gz');
  writeFileSync(archive+'.tmp',gzipSync(body),{flag:'wx',mode:0o600});
  readBackup(archive+'.tmp');
  renameSync(archive+'.tmp',archive);
  if (auto) {
    // 手动备份永久保留。仅轮换本工具生成且带有自动标记的普通文件。
    const old=readdirSync(folder).filter(name=>automatic.test(name)).sort().slice(0,-7);
    for (const name of old) {
      const file=join(folder,name);
      if (lstatSync(file).isFile()) unlinkSync(file);
    }
  }
  return archive;
}

export function readBackup(file) {
  const stat=lstatSync(file);
  if (!stat.isFile() || stat.size>maxSize) throw new Error('备份不可用');
  const raw=gunzipSync(readFileSync(file),{maxOutputLength:maxSize});
  const {format:type,sha256,files}=JSON.parse(raw.toString('utf8'));
  if (type!==format || !Array.isArray(files) || sha256!==digest(JSON.stringify(files))) {
    throw new Error('备份格式或摘要无效');
  }
  return files;
}
