// 增量读取当前分支的本地 Git 对象。无网络、无密钥，不依赖 GitHub API。
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync,readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {METHOD,newBook,takeSnapshot,legacyNames,dateOK,shaOK,validBook,validCatalog,summarize} from './site/track-record.js';

const file='site/data/airank.json';
const rootDir=fileURLToPath(new URL('.',import.meta.url));
const monthFile=key=>'ai-history-'+key+'.json';
const manifest='ai-history.json';
const get=path=>JSON.parse(readFileSync(path,'utf8'));
function git(root,args,input) {
  return execFileSync('git',args,{cwd:root,input,windowsHide:true,timeout:15000,maxBuffer:48*1024*1024,
    stdio:[input?'pipe':'ignore','pipe','ignore']});
}
function revisions(root) {
  if(git(root,['rev-parse','--show-prefix']).toString().trim())return [];
  return git(root,['log','--first-parent','--reverse','--format=%H','--diff-filter=AM','--',file])
    .toString().trim().split(/\s+/).filter(shaOK);
}
function readBatch(root,commits) {
  // 按字节长度分隔 blob，中文和换行不会错位。输入只接受 Git 返回的完整提交号。
  if(!commits.length||!commits.every(shaOK))throw new Error('AI 快照提交号无效');
  const buf=git(root,['cat-file','--batch'],commits.map(sha=>sha+':'+file+'\n').join(''));
  let start=0;
  return commits.map(sha=>{
    const end=buf.indexOf(10,start);
    const header=buf.toString('ascii',start,end).match(/^[a-f0-9]{40} blob (\d+)$/);
    if(end<0||!header)throw new Error('AI 快照对象缺失');
    const size=Number(header[1]);
    start=end+size+2;
    if(buf[start-1]!==10)throw new Error('AI 快照不完整');
    try {return {sha,raw:JSON.parse(buf.toString('utf8',end+1,start-1))};}
    catch {return {sha,raw:null};}
  });
}
function readArchive(dir) {
  const files=readdirSync(dir).filter(f=>/^ai-history-\d{4}-\d\d\.json$/.test(f)).sort();
  const books=new Map();
  for(const f of files) {
    const book=get(join(dir,f));
    if(!validBook(book)||monthFile(book.month)!==f)throw new Error('模型历史分卷无效 '+f);
    books.set(book.month,book);
  }
  if(existsSync(join(dir,manifest))) {
    const catalog=get(join(dir,manifest));
    if(!validCatalog(catalog)||catalog.months.some(m=>!books.has(m.key)))
      throw new Error('模型历史目录无效或分卷缺失');
  }
  return books;
}
function catalogOf(books) {
  return {schema:1,method:METHOD,months:[...books.keys()].sort().map(k=>summarize(books.get(k)))};
}
function verifyArchive(dir) {
  const books=readArchive(dir);
  return books.size>0&&JSON.stringify(catalogOf(books))===JSON.stringify(get(join(dir,manifest)));
}
function refreshHistory({root=rootDir,dir=join(root,'site/data'),current,previous,
  useGit=process.env.INFODIFF_STAGED!=='true',warn=()=>{}}={}) {
  const books=readArchive(dir),changed=new Set();
  const covered=new Set();
  for(const b of books.values())for(const s of b.snapshots)if(s.sha)covered.add(s.sha);
  let names,imported=0,ignored=0;
  function add(raw,sha=null) {
    if(!raw||raw.stale||!dateOK(raw.date))return;
    const month=raw.date.slice(0,7),book=books.get(month)||newBook(month);
    const digest=createHash('sha256').update(JSON.stringify(raw)).digest('hex');
    const same=book.snapshots.find(s=>s.digest===digest&&(!sha||!s.sha));
    if(same) {
      if(sha) {same.sha=sha;changed.add(month);}
      return;
    }
    if(useGit&&raw.schemaVersion===4&&!names) {
      // 5062e66 是首次同时保存 slug、完整型号和路由的榜单。只用于识别 v4 中的旧 slug。
      const bridge='5062e665fdabfa39fd44fc3c2ada5de94ea1ac36';
      try {names=legacyNames(readBatch(root,[bridge])[0].raw?.benchlm);}
      catch {names=new Map();} // 浅克隆保留独立的原始型号
    }
    const snap=takeSnapshot(book,raw,sha,names);
    if(!snap) {ignored++;return;}
    snap.digest=digest;
    book.snapshots.push(snap);
    books.set(month,book);
    changed.add(month);
    imported++;
  }
  if(useGit) {
    let pending=[];
    try {pending=revisions(root).filter(sha=>!covered.has(sha));}
    catch {warn('未找到 Git 历史，沿用本地分卷');}
    const processBatch=commits=>{
      let rows;
      try {rows=readBatch(root,commits);}
      catch {
        if(commits.length===1) {warn('无法读取 AI 快照 '+commits[0].slice(0,8));ignored++;return;}
        const half=Math.floor(commits.length/2);
        processBatch(commits.slice(0,half));processBatch(commits.slice(half));
        return;
      }
      for(const {raw,sha} of rows) {
        if(!raw) {ignored++;continue;}
        add(raw,sha);
      }
    };
    for(let i=0;i<pending.length;i+=8)processBatch(pending.slice(i,i+8));
  }
  // 首次独立刷新也保存被替换的旧榜。等下一轮读到对应的 Git 提交，再将临时出处固定为 SHA。
  add(previous);
  add(current??(existsSync(join(root,file))?get(join(root,file)):null));
  if(!books.size)return {imported,ignored,days:0,count:0};
  for(const month of changed) {
    const book=books.get(month);
    book.snapshots.sort((a,b)=>Date.parse(a.at)-Date.parse(b.at));
    if(!validBook(book))throw new Error('AI 历史投影未通过校验 '+month);
  }
  const catalog=catalogOf(books);
  if(!validCatalog(catalog))throw new Error('AI 历史目录校验失败');
  for(const month of changed)writeFileSync(join(dir,monthFile(month)),JSON.stringify(books.get(month))+'\n');
  writeFileSync(join(dir,manifest),JSON.stringify(catalog,null,2)+'\n');
  const sum=key=>catalog.months.reduce((n,m)=>n+m[key],0);
  return {imported,ignored,days:sum('days'),count:sum('count'),rankDays:sum('rankDays'),priceDays:sum('priceDays')};
}

export {refreshHistory,verifyArchive};
