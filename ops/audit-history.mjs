// 离线检查本地可达的提交、标签与文件版本。仅输出对象 ID 和计数，不输出文件正文、凭据或 URL。
import {execFileSync} from 'node:child_process';
import {gunzipSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
import {assertPublicSite,containsCredential} from '../public-safety.mjs';

const root=fileURLToPath(new URL('..',import.meta.url));
const git=(args,input)=>execFileSync('git',args,{cwd:root,input,windowsHide:true,maxBuffer:64*1024*1024});
const list=items=>items.join('\n')+'\n';
const ids=git(['rev-list','--all','--objects','--no-object-names']).toString().trim().split('\n').filter(Boolean);
if(!ids.length)throw Error('没有可检查的 Git 对象');
const shallow=git(['rev-parse','--is-shallow-repository']).toString().trim()==='true';
const stats=git(['cat-file','--batch-check'],list(ids)).toString().trim().split('\n').map(line=>line.split(' '));
const totals={commit:0,tag:0,blob:0,gzip:0,binary:0,skipped:0,review:0};
function inspect(id,type,data){
  totals[type]++;
  if(data[0]===31&&data[1]===139){
    try{data=gunzipSync(data,{maxOutputLength:32*1024*1024});totals.gzip++;}
    catch{totals.skipped++;console.log('无法展开',id);return;}
  }
  const binary=data.subarray(0,4096).includes(0);
  if(binary)totals.binary++;
  // 二进制中只查找可识别的文字，不能代替媒体或专用文件格式审核。
  if(containsCredential(data.toString('utf8'))||binary&&containsCredential(data.toString('utf16le'))){
    console.log('需要私下复核',type,id);totals.review++;
  }
}
let batch=[],size=0;
function flush(){
  if(!batch.length)return;
  const out=git(['cat-file','--batch'],list(batch.map(([id])=>id)));
  let offset=0;
  for(const [id,type,n] of batch){
    const end=out.indexOf(10,offset);
    if(end<0||out.toString('ascii',offset,end)!==[id,type,n].join(' ')||out[end+1+n]!==10)throw Error('无法读取完整的 Git 对象');
    inspect(id,type,out.subarray(end+1,end+1+n));
    offset=end+n+2;
  }
  batch=[];size=0;
}
for(const [id,type,count] of stats){
  if(type==='tree')continue;
  if(!['blob','commit','tag'].includes(type)||!/^\d+$/.test(count))throw Error('无法读取对象信息');
  const n=Number(count);
  if(n>32*1024*1024){totals.skipped++;console.log('需单独检查大对象',id);continue;}
  if(size+n>16*1024*1024||batch.length>=512)flush();
  batch.push([id,type,n]);size+=n;
}
flush();
console.log(shallow?'浅克隆，仅覆盖本地可达历史':'本地可达历史',JSON.stringify(totals));
if(shallow||totals.skipped)process.exitCode=2;
if(totals.review)console.log('历史命中需人工复核，示例和测试字面量也可能命中。请勿在公开反馈里粘贴其内容。');
assertPublicSite(fileURLToPath(new URL('../site/',import.meta.url)));
console.log('当前公开目录通过发布检查');
