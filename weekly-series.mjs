// Keep the existing extras step and data commit. Only changed public volumes enter the release.
import {createHash,randomUUID} from 'node:crypto';
import {existsSync,mkdtempSync,readFileSync,readdirSync,renameSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {gunzipSync} from 'node:zlib';
import {assertPublicSite} from './public-safety.mjs';
import {checkUpdateIndex,supplementName,checkPart,mergeParts} from './site/series-updates.js';

const indexName='series-updates.json';
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const requireOK=ok=>{if(!ok)throw Error('历年增量与原档案不一致');};
const parse=file=>JSON.parse(readFileSync(file,'utf8'));
const atRoot=name=>fileURLToPath(new URL(name,import.meta.url));

function preserved(old,part) {
  const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  requireOK(old.models.every((m,i)=>equal(m,part.models[i])));
  const byDate=new Map(part.days.map(d=>[d[0],d]));
  requireOK(old.days.every(d=>equal(d,byDate.get(d[0]))));
  let i=0;
  for(const row of part.events)if(equal(row,old.events[i]))i++;
  requireOK(i===old.events.length);
}

function validateSupplements(site,stage) {
  const data=join(site,'data');
  const indexFile=join(data,indexName);
  const previous=existsSync(indexFile)?parse(indexFile):null;
  const files=new Set(readdirSync(data).filter(f=>/^series-.*\.json$/.test(f)&&f!==indexName));
  if(!stage&&!previous) {
    requireOK(!files.size);
    return null;
  }
  const pending=new Set(stage?readdirSync(stage):[]);
  const catalog=readFileSync(join(site,'series','catalog.json'));
  const catalogData=JSON.parse(catalog);
  const index=checkUpdateIndex(stage?parse(join(stage,indexName)):previous,catalogData);
  requireOK(digest(catalog)===index.baseline);
  for(const meta of catalogData.tracks) {
    const parts=[];
    for(const [year,info] of Object.entries(index.tracks[meta.id]||{})) {
      const name=supplementName(meta.id,year);
      const updated=pending.delete(name);
      const raw=readFileSync(join(updated?stage:data,name));
      requireOK(raw.length===info.bytes&&digest(raw)===info.sha256);
      const part=checkPart(JSON.parse(raw),meta,year,info);
      if(files.delete(name)&&updated)preserved(parse(join(data,name)),part);
      parts.push(part);
    }
    if(parts.length) {
      const filename=meta.id+'-'+meta.sha256.slice(0,12)+'.json.gz';
      const raw=gunzipSync(readFileSync(join(site,'series',filename)),{maxOutputLength:8*1024*1024});
      requireOK(digest(raw)===meta.sha256);
      mergeParts(meta,JSON.parse(raw),parts);
    }
  }
  pending.delete(indexName);
  requireOK(!files.size&&!pending.size);
  return index;
}

function promote(site,stage) {
  assertPublicSite(stage,process.env);
  const index=validateSupplements(site,stage);
  const written=[];
  try {
    const files=readdirSync(stage).filter(f=>f!==indexName);
    for(const file of [...files,indexName]) {
      const path=join(site,'data',file);
      const old=existsSync(path)?readFileSync(path):null;
      const tmp=path+'.'+randomUUID()+'.tmp';
      try {
        writeFileSync(tmp,readFileSync(join(stage,file)),{flag:'wx'});
        renameSync(tmp,path);
      } finally {rmSync(tmp,{force:true});}
      written.push([path,old]);
    }
  } catch(error) {
    for(const [path,old] of written.reverse())if(old)writeFileSync(path,old);else rmSync(path);
    throw error;
  }
  return index;
}

function weeklySeries(site) {
  if(process.env.GITHUB_ACTIONS!=='true'||process.env.GITHUB_REF!=='refs/heads/main')return;
  const home=mkdtempSync(join(tmpdir(),'infodiff-series-'));
  const stage=join(home,'out');
  try {
    // No application keys, checkout credentials, runner context or child error text.
    const env={PATH:process.env.PATH,HOME:home,LANG:'C.UTF-8'};
    const result=spawnSync('python3',['-I','-B',atRoot('./ops/sync-series.py'),'--install','--site',site,'--output',stage],
      {env,encoding:'utf8',timeout:12*60*1000,cwd:home});
    if(result.status!==0)throw Error('同步中断');
    if(!existsSync(join(stage,indexName)))return;
    const index=promote(site,stage);
    for(const key of ['arena','swe','router','ledger']) {
      const src=index.sources[key];
      console.log('历年档案',key,src.attempt,'新增',src.added,'待补',src.pending.length);
    }
  } catch {
    console.warn('::warning::历年档案未通过本轮同步，沿用上次档案，下轮重新核对。');
  } finally {rmSync(home,{recursive:true,force:true});}
}

// A tiny release signal. No additional schedule, service, cookie or per-visitor identifier.
function stampRelease(site) {
  const metaFile=join(site,'data','meta.json');
  const meta=parse(metaFile);
  const shell=readFileSync(join(site,'index.html'),'utf8').match(/src="\.\/app\.js\?v=(\d+)"/)?.[1];
  if(!shell)return;
  const hash=createHash('sha256');
  const folder=join(site,'data');
  for(const file of readdirSync(folder).sort()) {
    if(file.endsWith('.json')&&file!=='meta.json'&&file!=='offline.json'&&!/^series-.+-\d{4}\.json$/.test(file))
      hash.update(file).update(readFileSync(join(folder,file)));
  }
  const history=join(site,'history','index.json');
  if(existsSync(history))hash.update(readFileSync(history));
  meta.release={shell:Number(shell),data:hash.digest('hex').slice(0,24)};
  writeFileSync(metaFile+'.tmp',JSON.stringify(meta,null,2)+'\n');
  renameSync(metaFile+'.tmp',metaFile);
}

export {weeklySeries,validateSupplements,promote,stampRelease};
