// 仅供本人在交互终端做单次内部分析。不要接入公开站、CI、Worker 或导出流程。
import {createInterface} from 'node:readline/promises';
import {Writable} from 'node:stream';
import {vendorMeta} from '../model-rank.mjs';
import {currentV2} from '../site/consensus-v2.js';

const endpoint='https://data.benchlm.ai/v1/rankings/current?surface=overall&limit=60';
const published='https://wuge1481.github.io/infodiff/data/airank.json';
const day=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const clean=v=>typeof v==='string'&&v.trim()&&v.length<=180&&!/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(v);
class Notice extends Error {}
const fail=()=>{throw new Notice('榜单格式、日期或覆盖异常，未生成计算结果。')};

function overall(raw){
  const date=raw?.dataAsOf?.slice?.(0,10);
  if(raw?.surface!=='overall'||!day(date)||!Array.isArray(raw.items)||raw.items.length!==60||
     (raw.pagination?.offset??0)!==0||raw.items[0]?.rank!==1)fail();
  const used=new Set(),names=new Set();
  const items=raw.items.map(row=>{
    if(!row||!clean(row.name)||!clean(row.creator)||!clean(row.modelKey)||!Number.isSafeInteger(row.rank)||
       row.rank<1||row.rankingEligible===false||!Number.isFinite(row.score)||row.score<0||row.score>100)fail();
    const name=row.name.trim(),vendor=row.creator.trim(),meta=vendorMeta(vendor);
    const id=JSON.stringify([meta.company,name]).normalize('NFKC').toLowerCase().replace(/[\s‐‑–—_-]+/g,' ');
    if(used.has(row.modelKey)||names.has(id))fail();
    used.add(row.modelKey);names.add(id);
    return {name,vendor,...meta,rank:row.rank,score:row.score};
  });
  return {metric:'score',source:'BenchLM',date,items};
}

// 忽略替补项。不要把免费版原分放入日志、持久化存储或面向访客的响应。
export async function personalResult(readKey,request=fetch,today=new Date().toISOString().slice(0,10)){
  async function get(url,headers={}){
    let response;
    try {
      response=await request(url,{headers,redirect:'error',credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(30000)});
    } catch {throw new Notice('无法连接数据源。请检查网络，稍后再试。')}
    if(!response.ok)throw new Notice(url===published?'读取公开快照失败。':
      [401,403].includes(response.status)?'授权未通过，请核对个人只读密钥及权限。':
      response.status===429?'已达到读取限制，请稍后再试。':'BenchLM 本次未返回成绩。');
    try{return await response.json()}catch{fail()}
  }
  const snapshot=await get(published);
  const age=(Date.parse(today)-Date.parse(snapshot?.date))/86400000;
  if(!day(snapshot?.date)||snapshot.stale||age< -1||age>2)fail();
  const key=await readKey();
  if(typeof key!=='string'||!/^[\x21-\x7e]{12,512}$/.test(key))throw new Notice('已取消或密钥格式无效。');
  const benchlm=overall(await get(endpoint,{Authorization:'Bearer '+key}));
  const data={...snapshot,benchlm,boards:{...snapshot.boards}};
  delete data.boards.benchGecko;
  const result=currentV2(data);
  if(result.active.length!==6||!result.active.includes('benchlm')||!result.ranked.length)fail();
  const rows=result.ranked.map(r=>{
    if(!clean(r.name)||r.name.includes(key))fail();
    return [r.rank,'T'+r.tier,r.score.toFixed(3),r.previous.toFixed(1),r.count,r.name].join('\t');
  });
  return ['仅供个人内部分析，请勿转发或公开。','Data by BenchLM (https://benchlm.ai) · '+benchlm.date,
    '公开快照 '+snapshot.date+' · Epoch / AA / Vals / SimpleBench / ARC-AGI-2 · '+result.reference+' 个参照模型',
    '名次\t分档\tv2\tv1\t来源数\t型号',...rows].join('\n');
}

async function promptKey(){
  const muted=new Writable({write(_chunk,_enc,done){done()}});
  const rl=createInterface({input:process.stdin,output:muted,terminal:true,historySize:0});
  const cancel=new AbortController();
  rl.once('SIGINT',()=>cancel.abort());
  process.stdout.write('本次将读取一次免费额度。请输入 BenchLM Data 只读密钥（不回显，回车确认） ');
  try{return (await rl.question('',{signal:cancel.signal})).trim()}catch{return ''}
  finally{rl.close();muted.end();process.stdout.write('\n')}
}

if(import.meta.main){
  if(process.argv.length!==2||!process.stdin.isTTY||!process.stdout.isTTY||process.env.CI){
    console.error('仅支持本机交互终端，请勿传参、重定向或用于自动发布。');
    process.exitCode=1;
  }else{
    try{console.log(await personalResult(promptKey))}
    catch(error){console.error(error instanceof Notice?error.message:'读取失败，未生成计算结果。');process.exitCode=1}
  }
}
