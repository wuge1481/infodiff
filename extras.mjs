import { updatePay } from './pay-update.mjs';
// 公开资料的派生索引，不依赖 Git，也不需要模型或账户。
import {readFileSync,writeFileSync,renameSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {realpathSync} from 'node:fs';
import {stampOffline} from './offline-index.mjs';
import {weeklySeries,stampRelease} from './weekly-series.mjs';
import {assertPublicSite} from './public-safety.mjs';

const root=fileURLToPath(new URL('./site',import.meta.url));
const read=(path,fallback={})=>{try{return JSON.parse(readFileSync(path,'utf8'))}catch{return fallback}};
const arr=xs=>Array.isArray(xs)?xs:[];
const text=(s,n=200)=>typeof s==='string'?s.trim().slice(0,n):'';
export function anniversaries(raw,lang){
  return arr(raw?.events).filter(e=>Number.isSafeInteger(e?.year)&&text(e.text)).map(e=>{
    const page=arr(e.pages).filter(p=>!/(?:年|月|日)$/.test(p?.titles?.normalized||'')).at(-1);
    const url=page?.content_urls?.desktop?.page;
    return {year:e.year,title:text(e.text,300),url:typeof url==='string'&&url.startsWith('https://'+lang+'.wikipedia.org/wiki/')?url:''};
  }).slice(0,48);
}
async function onDay(day,old,query){
  const [m,d]=day.slice(5).split('-');
  if(day===old?.day&&old.items?.length)return old;
  for(const lang of ['zh','en']){
    try{
      const result=await query('https://'+lang+'.wikipedia.org/api/rest_v1/feed/onthisday/events/'+m+'/'+d,{
        signal:AbortSignal.timeout(8500),redirect:'error',headers:{'User-Agent':'InfoDiff/1.0 (https://github.com/wuge1481/infodiff)'}
      });
      if(!result.ok)continue;
      const items=anniversaries(await result.json(),lang);
      if(items.length)return {day,lang,items};
    }catch{/* 保留原来的日期 */}
  }
  return old||{day,items:[]};
}
export function signals(news,hot){
  const records=[];
  for(const p of arr(hot.platforms))records.push({key:'hot/'+p.id,name:p.name,count:p.items?.length||0,
    state:p.stale?'旧榜':p.alternate?'备用':'',at:p.updatedAt||hot.updatedAt});
  for(const c of arr(news.categories))for(const s of arr(c.subs))for(const f of arr(s.sources)){
    records.push({key:c.id+'/'+s.id+'/'+f.name,name:f.name+' · '+s.name,count:Number(f.count)||0,
      state:s.stale?'沿用':f.backup?'备用':'',at:s.updatedAt||news.updatedAt});
  }
  return records;
}
export function health(records,previous,at){
  const prior=arr(previous).filter(x=>x.at!==at).slice(-13);
  const status=records.map(({key,name,count,state,at:time})=>{
    const samples=prior.map(x=>x.counts?.[key]).filter(Number.isFinite).sort((a,b)=>a-b);
    const median=samples[Math.floor(samples.length/2)];
    const reason=!count?'无条目':state|| (samples.length>=3&&median>=5&&count<median*.35?'数量下降':'');
    return {key,name,count,at:time,reason,median};
  });
  return {status,history:[...prior,{at,counts:Object.fromEntries(records.map(r=>[r.key,r.count]))}]};
}
export async function buildExtras(dir=root,query=fetch){
  const data=name=>join(dir,'data',name+'.json');
  const old=read(data('journal')),meta=read(data('meta'));
  if(!Date.parse(meta.updatedAt))throw new Error('请先生成有效快照');
  const day=new Date(Date.parse(meta.updatedAt)+8*3600e3).toISOString().slice(0,10);
  const past=[];
  for(const date of arr(read(join(dir,'history','index.json')).dates).filter(d=>/^\d{4}-\d\d-\d\d$/.test(d)&&d<day).sort().reverse().slice(0,31)){
    const path=join(dir,'history',date);
    const daily=read(join(path,'daily.json'));
    const kind=daily.date===date&&daily.items?.length?'daily':'digest';
    const edition=kind==='daily'?daily:read(join(path,'digest.json'));
    if(edition.date!==date)continue;
    for(const i of arr(edition.items).slice(0,20))if(text(i?.topic))past.push({date,kind,title:text(i.topic),category:text(i.category,40)});
  }
  const stats=health(signals(read(data('news')),read(data('hot'))),old.history,meta.updatedAt);
  const today=await onDay(day,old.today,query);
  const calendar=[today,...arr(old.calendar).filter(x=>x.day!==today.day)].slice(0,14);
  const result={updatedAt:meta.updatedAt,day,past,today,calendar,...stats};
  const file=data('journal');
  writeFileSync(file+'.tmp',JSON.stringify(result));
  assertPublicSite(dir);
  renameSync(file+'.tmp',file);
  return result;
}
if(process.argv[1]&&existsSync(process.argv[1])&&pathToFileURL(realpathSync.native(process.argv[1])).href===import.meta.url){
  buildExtras().then(async x=>{
    console.log('近期归档',x.past.length,'历史事件',x.today.items.length,'来源状态',x.status.length);
    updatePay(join(root,'..'));
    weeklySeries(root);
    try{
      const {updateHardware}=await import('./hardware-update.mjs');
      await updateHardware(root);
    }catch{console.warn('硬件行情本轮不可用，沿用上次通过校验的报价');}
    stampRelease(root);
    const map=stampOffline(root);
    console.log('离线公开数据',map.files.length,'份');
  })
    .catch(()=>{console.error('派生索引构建或公开文件校验失败');process.exitCode=1});
}
