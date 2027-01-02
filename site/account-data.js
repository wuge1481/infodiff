import {groups,fields} from './account-scope.js?v=55';
import {cleanBook} from './reader-store.js?v=55';
import {safeUrl} from './ui.js?v=55';
import {readSettings} from './model-metrics.js?v=55';

export const label={study:'学习进度',library:'阅读与收藏',settings:'外观与偏好'};
const asArray=v=>Array.isArray(v)?v:[];
const parse=(s,def=null)=>{try{return JSON.parse(s)??def}catch{return def}};
const valid=s=>typeof s==='string'&&/^[A-Za-z0-9][\w-]{0,79}$/.test(s);
const isObject=o=>o&&typeof o==='object'&&!Array.isArray(o);
const unique=arr=>[...new Set(arr)];
const filter=(v,f)=>Object.fromEntries(Object.entries(isObject(v)?v:{}).filter(([k,x])=>f(k,x)));
const scalar={edition:['classic','atlas'],theme:['dark','light','system'],mode:['scan','summary','deep'],
  home:['desk'],refresh:['0','5','10','30','60'],'ai-edition':['v1','v2','v2/classic','v2/original','v3','value','fair']};
const lookFields=['name','accent','font','round','pattern','cover','size','density','season','scheduled','dayStart','nightStart','motion','mode','eco','seasonMotion'];
const sets=['learn-learned','learn-saved','read','favs'];
const maps=['learn-stage','learn-viewed','learn-days'];
const allowed=[...fields,'plan-copy'];
const arrays=['nav-pins','desk'];
const eq=(a,b)=>a===b||JSON.stringify(a)===JSON.stringify(b);
function profileUrl(x){
  if(typeof x!=='string'||x.length>2400||!safeUrl(x))return false;
  const sensitive=/^(?:auth(?:orization)?|key|token|(?:access|refresh|id)[_-]?token|api[_-]?key|password|client[_-]?secret|secret|signature|x-amz-(?:signature|credential))$/i;
  const url=new URL(x);
  for(const name of url.searchParams.keys())if(sensitive.test(name))return false;
  for(const name of new URLSearchParams(url.hash.slice(1).replace(/^.*\?/,'')).keys())if(sensitive.test(name))return false;
  return true;
}
const int=(x,max)=>Number.isSafeInteger(x)&&x>=0&&x<=max;
export function planCopy(input){
  if(typeof input!=='string'||input.length>36000)throw Error('请选择私人计划导出的加密文件。');
  const x=parse(input);
  if(x?.v!==1||x.format!=='infodiff-private-plan'||Object.keys(x).length!==5||
    !['salt','iv','data'].every(k=>typeof x[k]==='string'&&/^[A-Za-z0-9+/]+={0,2}$/.test(x[k]))||
    atob(x.salt).length!==16||atob(x.iv).length!==12||atob(x.data).length<17||atob(x.data).length>24016)
    throw Error('只能保存已加密的私人计划副本。');
  return JSON.stringify({format:x.format,v:1,salt:x.salt,iv:x.iv,data:x.data});
}
function session(x){
  if(!int(x?.week,100000))return null;
  const uid=valid(x.uid)?x.uid:'old-'+x.week;
  const at=int(x.at,8640000000000000)?x.at:x.week*604800000,week=x.week;
  if(!x.ids&&int(x.total,5)&&x.total&&int(x.score,x.total))return {uid,at,week,total:x.total,score:x.score};
  if(!Array.isArray(x.ids)||!x.ids.length||x.ids.length>5||!x.ids.every(valid)||new Set(x.ids).size!==x.ids.length||
    !Array.isArray(x.answers)||x.ids.length!==x.answers.length||typeof x.submitted!=='boolean'||
    x.answers.some(v=>!int(v,3)&&(x.submitted||v!==null)))return null;
  return {uid,at,week,ids:x.ids,answers:x.answers,submitted:x.submitted,...(x.practice&&x.ids.length===1&&x.submitted?{practice:true}:{})};
}
function cleanValue(key,raw){
  if(typeof raw!=='string'||!raw)return '';
  if(Object.hasOwn(scalar,key))return scalar[key].includes(raw)?raw:'';
  if(key==='plan-copy')return planCopy(raw);
  if(key==='learn-recommendation')return ['personal','rotate'].includes(parse(raw))?raw:'';
  const v=parse(raw);
  if(key==='look'&&isObject(v)){
    const look=filter(v,(k,x)=>lookFields.includes(k)&&(typeof x==='boolean'||Number.isFinite(x)||typeof x==='string'&&x.length<=55));
    if(look.cover==='photo')look.cover='atlas';
    return JSON.stringify(look);
  }
  if(key==='model-lab-v1'&&isObject(v))return JSON.stringify(readSettings(v));
  if(key==='reader-v1'&&isObject(v)){
    const book=cleanBook(v);
    book.saved=book.saved.filter(x=>profileUrl(x.url));
    book.feeds=book.feeds.filter(x=>profileUrl(x.url));
    for(const f of book.feeds)f.rows=f.rows.filter(x=>profileUrl(x.url));
    return JSON.stringify(book);
  }
  if(sets.includes(key)||arrays.includes(key))return JSON.stringify(unique(asArray(v).filter(key==='read'||key==='favs'?profileUrl:valid)));
  if(key==='learn-viewed')return JSON.stringify(filter(v,(k,n)=>valid(k)&&int(n,100000)&&n>0));
  if(key==='learn-stage')return JSON.stringify(filter(v,(k,x)=>/^[\w-]{1,80}:\d{1,4}$/.test(k)&&x===true));
  if(key==='learn-days'){
    const days=filter(v,(k,x)=>/^\d{1,6}$/.test(k)&&valid(x?.concept)&&(!x.question||valid(x.question)));
    return JSON.stringify(Object.fromEntries(Object.entries(days).map(([k,x])=>[k,{concept:x.concept,question:x.question||''}])));
  }
  if(key==='learn-history')return JSON.stringify(asArray(v).map(session).filter(Boolean));
  if(key==='learn-quiz'&&session(v))return JSON.stringify(session(v));
  return '';
}
export function cleanProfile(fieldsIn){
  const out={};
  for(const k of allowed){
    const v=cleanValue(k,fieldsIn?.[k]);
    if(v)out[k]=v;
  }
  return out;
}
export function guestSnapshot(storage,selected=Object.keys(groups)){
  const result={};
  for(const g of selected){
    if(!Object.hasOwn(groups,g))continue;
    for(const k of groups[g]){
      const v=storage.getItem('infodiff-'+k)??(k==='learn-saved'?storage.getItem('infodiff-learn-learn-saved'):null);
      if(v)result[k]=v;
    }
  }
  return cleanProfile(result);
}
export function counts(p){
  const val=k=>parse(p[k],[]),b=val('reader-v1');
  return {learned:val('learn-learned').length,saved:val('learn-saved').length,
    sessions:papers(p).length,read:val('read').length,favs:val('favs').length,later:b.saved?.length||0,
    following:b.follows?.length||0,feeds:b.feeds?.length||0,settings:groups.settings.filter(k=>p[k]).length};
}
function papers(p){
  const rows=asArray(parse(p['learn-history'])),legacy=parse(p['learn-quiz']);
  if(legacy&&!rows.some(r=>r.uid===legacy.uid))rows.push(legacy);
  return rows;
}
function mergeRows(a,b){
  const map=new Map();
  for(const row of [...a,...b]){
    const old=map.get(row.uid);
    if(!old){map.set(row.uid,row);continue}
    if(old.submitted&&row.submitted&&(!eq(row.answers,old.answers)||!eq(row.ids,old.ids))){
      const key=('copy-'+row.at+'-'+row.uid).slice(0,80);
      map.set(key,{...row,uid:key});
    }else if(!old.submitted&&(row.submitted||row.at>old.at))map.set(row.uid,row);
  }
  return [...map.values()].sort((x,y)=>x.at-y.at||x.uid.localeCompare(y.uid));
}
function keyed(before,local,cloud,id,combine){
  const toMap=xs=>new Map(xs.map(v=>[id(v),v]));
  const a=toMap(before),l=toMap(local),r=toMap(cloud),out=[];
  for(const key of new Set([...r.keys(),...l.keys()])){
    const prev=a.get(key),left=l.get(key),right=r.get(key);
    const v=eq(left,prev)?right:eq(right,prev)||eq(left,right)?left:
      left==null?right:right==null?left:combine?combine(left,right,prev):right;
    if(v!=null)out.push(v);
  }
  return out;
}
function checkSize(data,limit){
  if(data.length>limit)throw Error('合并后超出阅读列表容量。请先单独导出并整理，原副本仍保留。');
  return data;
}
const ids=(b,l,r)=>keyed(b,l,r,x=>x);
function books(base,left,right){
  const b=cleanBook(base),l=cleanBook(left),r=cleanBook(right);
  return {
    follows:checkSize(ids(b.follows,l.follows,r.follows),80),
    feeds:checkSize(keyed(b.feeds,l.feeds,r.feeds,x=>x.url,(x,y)=>x.at>y.at?x:y),24),
    saved:checkSize(keyed(b.saved,l.saved,r.saved,x=>x.url,(x,y,old)=>{
      const out={...y};
      for(const k of ['note','done','group']){
        if(y[k]===old?.[k])out[k]=x[k];
        else if(k==='note'&&x.note&&x.note!==old?.note&&x.note!==y.note&&!y.note.includes(x.note)){
          out.note=y.note?y.note+'\n\n另一份笔记\n'+x.note:x.note;
          if(out.note.length>2400)throw Error('同一篇文章在两端都有长笔记，请先导出整理。');
        }
      }
      return out;
    }),400)
  };
}
// Three-way merge. Keeping the last common state prevents a stale device from
// re-adding a bookmark or a learned mark deliberately removed elsewhere.
export function mergeProfiles(base={},local={},cloud={}){
  const out={},value=(o,k,f)=>parse(o[k],f);
  for(const key of allowed){
    if(key==='learn-history'||key==='learn-quiz')continue;
    const b=base[key],l=local[key],r=cloud[key];
    let next=l===b?r:r===b||l===r?l:r;
    if(l!==b&&r!==b&&l!==r){
      const get=(o,f)=>value(o,key,f);
      if(sets.includes(key))next=JSON.stringify(ids(get(base,[]),get(local,[]),get(cloud,[])));
      if(maps.includes(key)){
        const [a,x,y]=[get(base,{}),get(local,{}),get(cloud,{})];
        const entries=keyed(Object.entries(a),Object.entries(x),Object.entries(y),p=>p[0],
          (left,right)=>key==='learn-viewed'&&left[1]>right[1]?left:right);
        next=JSON.stringify(Object.fromEntries(entries));
      }
      if(key==='reader-v1')next=JSON.stringify(books(get(base,{}),get(local,{}),get(cloud,{})));
      if(key==='plan-copy')throw Error('两台设备同时改了私人计划副本，请先分别下载保留。');
    }
    if(next)out[key]=next;
  }
  const rows=mergeRows(papers(local),papers(cloud));
  if(rows.length)out['learn-history']=JSON.stringify(rows);
  // The latest answer sheet already lives in history. Avoid a second stale mutable slot.
  return out;
}
export const sameProfile=(a,b)=>allowed.every(k=>a[k]===b[k]);
