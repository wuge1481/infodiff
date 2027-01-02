// 只在内存中读取 Epoch AI 官方包里明确列入白名单的内部评测。外部来源 CSV 不参与。
import {createHash} from 'node:crypto';
import {inflateRawSync,crc32} from 'node:zlib';
import {parseCsv,vendorMeta} from './model-rank.mjs';
import {epochTasks,levels,setting,identity,rankItems} from './site/fair-core.js';

const archive='https://epoch.ai/data/benchmark_data.zip';
const url='https://epoch.ai/benchmarks/use-this-data';
const maxSize=8*1024*1024;
const names=['model_metadata.csv','benchmark_metadata.csv',...epochTasks.map(p=>p[2]+'.csv')];
function need(ok){
  if(!ok)throw new Error('Epoch 内部评测包不完整');
}

// 仅支持当前单卷、无注释、Deflate 或不压缩的 ZIP。无路径解包，不解释归档中的脚本。
export function epochFiles(buf){
  need(Buffer.isBuffer(buf)&&buf.length>=22&&buf.length<=maxSize);
  const end=buf.length-22,n=buf.readUInt16LE(end+10),start=buf.readUInt32LE(end+16);
  need(buf.readUInt32LE(end)===0x06054b50&&buf.readUInt32LE(end+4)===0&&buf.readUInt16LE(end+20)===0&&
    n===buf.readUInt16LE(end+8)&&n<=500&&start+buf.readUInt32LE(end+12)===end);
  const files=new Map();
  let off=start;
  for(let i=0;i<n;i++){
    need(off+46<=end&&buf.readUInt32LE(off)===0x02014b50);
    const at=off,len=buf.readUInt16LE(at+28);
    off+=46+len+buf.readUInt16LE(at+30)+buf.readUInt16LE(at+32);
    need(off<=end);
    const key=buf.toString('utf8',at+46,at+46+len);
    if(!names.includes(key))continue;
    const local=buf.readUInt32LE(at+42),method=buf.readUInt16LE(at+10);
    const packed=buf.readUInt32LE(at+20),size=buf.readUInt32LE(at+24);
    need(!files.has(key)&&!(buf.readUInt16LE(at+8)&1)&&[0,8].includes(method)&&size>0&&size<=1024*1024&&
      local+30+len<=start&&buf.readUInt32LE(local)===0x04034b50&&buf.readUInt16LE(local+8)===method&&
      buf.readUInt16LE(local+26)===len&&buf.toString('utf8',local+30,local+30+len)===key);
    const pos=local+30+len+buf.readUInt16LE(local+28);
    need(pos+packed<=start);
    const bytes=buf.subarray(pos,pos+packed);
    const plain=method===8?inflateRawSync(bytes,{maxOutputLength:size}):bytes;
    need(plain.length===size&&crc32(plain)===buf.readUInt32LE(at+16));
    files.set(key,new TextDecoder('utf-8',{fatal:true}).decode(plain));
  }
  need(off===end&&files.size===names.length);
  return files;
}

function records(csv,keys){
  const [heads,...rows]=parseCsv(csv);
  need(keys.every(k=>heads.includes(k))&&new Set(heads).size===heads.length);
  return rows.filter(row=>row.length>1).map(row=>{
    need(row.length===heads.length);
    return Object.fromEntries(keys.map(k=>[k,row[heads.indexOf(k)]]));
  });
}
function validDec(s){
  return /^(?:0|1)(?:\.\d+)?(?:[eE]-?\d+)?$/.test(s)&&Number(s)<=1;
}
export function parseEpoch(files,revision,updatedAt){
  const labels=new Map(),out={};
  for(const m of records(files.get('model_metadata.csv'),['model_version','display_name','organization'])){
    const k=m.model_version;
    if(k)labels.set(k,labels.has(k)?null:m);
  }
  const meta=records(files.get('benchmark_metadata.csv'),['source_file','scale']);
  for(const [key,title,slug,test] of epochTasks){
    const file=slug+'.csv',selected=meta.filter(x=>x.source_file===file);
    need(selected.length===1&&Number(selected[0].scale)===1);
    const runs=records(files.get(file),['Model version','Organization','mean_score','stderr','Started at']);
    const seen=new Map();
    for(const r of runs){
      const version=r['Model version'],m=labels.get(version);
      const effort=levels.find(l=>version.endsWith('_'+l.toLowerCase()));
      if(!effort||!m||setting(m.display_name)!==effort||!m.organization||r.Organization!==m.organization)continue;
      const run=r['Started at'].slice(0,10);
      need(/^\d{4}-\d\d-\d\d$/.test(run)&&Number.isFinite(Date.parse(run))&&
        new Date(run).toISOString().startsWith(run)&&validDec(r.mean_score)&&m.display_name.length<=180&&m.organization.length<=140);
      const item={name:m.display_name,...vendorMeta(r.Organization),score:+(Number(r.mean_score)*100).toFixed(6),run};
      if(validDec(r.stderr))item.stderr=+(Number(r.stderr)*100).toFixed(4);
      const id=identity(item)+'/'+effort;
      if(identity(item))seen.set(id,seen.has(id)?null:item);
    }
    const items=rankItems([...seen.values()].filter(Boolean));
    need(items.length>=2);
    out[key]={
      title:'Epoch AI · '+title,domain:'research',metric:'score',metricLabel:'任务平均得分',unit:'%',
      source:'Epoch AI',url,dataUrl:archive,license:'CC BY 4.0',licenseUrl:'https://creativecommons.org/licenses/by/4.0/',
      description:test+' · '+file+'。使用 mean_score，只取型号和元数据档名一致的记录。日期为本表最新开测日。名次由本站计算。',
      date:items.map(x=>x.run).sort().at(-1),revision,updatedAt,items
    };
  }
  return out;
}
export async function epochBoards(read){
  const raw=await read(archive,{encoding:'buffer',timeoutMs:30000,headers:{Accept:'application/zip, application/octet-stream'}});
  const files=epochFiles(raw);
  return parseEpoch(files,createHash('sha256').update(raw).digest('hex'),new Date().toISOString());
}
