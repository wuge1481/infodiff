// Only these learning keys may be exported. Personal notes, site preferences and credentials stay out.
import {hasAccountField,profileRead,profileWrite} from './account-scope.js?v=51';
const prefix='infodiff-learn-';
const volatile=new Map();
const bad=new Set();
const list=x=>Array.isArray(x)?x:[];
const validId=x=>typeof x==='string'&&/^[a-zA-Z0-9][\w-]{0,79}$/.test(x);
const validStage=x=>typeof x==='string'&&/^[\w-]{1,80}:\d{1,4}$/.test(x);
const distinct=xs=>[...new Set(xs)];
const integer=(n,max)=>Number.isSafeInteger(n)&&n>=0&&n<=max;
const choice=x=>integer(x,3);
const day=86400000;
const validDay=n=>integer(n,100000)&&n>0;
function visits(map){
  return Object.fromEntries(Object.entries(map||{}).filter(([id,n])=>validId(id)&&validDay(n)));
}
function days(map){
  return Object.fromEntries(Object.entries(map||{}).filter(([k,v])=>String(Number(k))===k&&validDay(Number(k))&&
    validId(v?.concept)&&(!v.question||validId(v.question))).map(([k,v])=>[k,{concept:v.concept,question:v.question||''}]));
}
export const viewed=()=>visits(readLearning('viewed',{}));
export const dailyPicks=()=>days(readLearning('days',{}));
export function markViewed(id,today,question){
  if(!validId(id)||!validDay(today))return false;
  const prior=viewed();
  let ok=prior[id]===today||writeLearning('viewed',{...prior,[id]:today});
  if(question!==undefined){
    const history=dailyPicks();
    if(!history[today])ok=writeLearning('days',{...history,[today]:{concept:id,question:question||''}})&&ok;
  }
  return ok;
}
export const currentWeek=()=>Math.floor((Date.now()+8*3600000)/(day*7));
export const startOfWeek=week=>new Date(week*day*7).toISOString().slice(0,10);
export const hasProblem=()=>!!volatile.size||!!bad.size;

// Successful writes never shadow another tab's newer values. Retain a session copy on failure.
export function readLearning(key,fallback=null){
  if(volatile.has(key))return volatile.get(key);
  try{
    const field='learn-'+key;
    const raw=hasAccountField(field)?profileRead(field):localStorage.getItem(prefix+key);
    const value=raw?JSON.parse(raw):fallback;
    bad.delete(key);
    return value;
  }catch{
    if(typeof window!=='undefined')bad.add(key);
    return fallback;
  }
}
export function writeLearning(key,value){
  const text=JSON.stringify(value);
  if(hasAccountField('learn-'+key))return profileWrite('learn-'+key,text);
  try{
    localStorage.setItem(prefix+key,text);
    if(localStorage.getItem(prefix+key)===text){
      volatile.delete(key);bad.delete(key);
      return true;
    }
  }catch{/* show a persistent warning and offer an export */}
  volatile.set(key,JSON.parse(text));
  return false;
}
export function readList(key){
  const raw=readLearning(key);
  const legacy=raw==null&&key==='saved'&&!hasAccountField('learn-saved')?readLearning('learn-saved'):null;
  return distinct(list(raw??legacy).filter(validId));
}
export function readStages(){
  const raw=readLearning('stage',{});
  return Object.fromEntries(Object.keys(raw||{}).filter(k=>validStage(k)&&raw[k]===true).map(k=>[k,true]));
}
function session(x){
  if(!x||!integer(x.week,100000)||x.week>currentWeek()+1)return null;
  const at=integer(x.at,8640000000000000)?x.at:x.week*7*day;
  const uid=validId(x.uid)?x.uid:'old-'+x.week;
  if(!x.ids&&integer(x.total,5)&&x.total>0&&integer(x.score,x.total)){
    return {uid,at,week:x.week,total:x.total,score:x.score};
  }
  if(!Array.isArray(x.ids)||!x.ids.length||x.ids.length>5||!x.ids.every(validId)||
     distinct(x.ids).length!==x.ids.length||!Array.isArray(x.answers)||x.answers.length!==x.ids.length||
     x.answers.some(v=>v!==null&&!choice(v))||typeof x.submitted!=='boolean'||(x.submitted&&x.answers.includes(null)))return null;
  if(x.practice&&(x.ids.length!==1||!x.submitted))return null;
  return {uid,at,week:x.week,ids:[...x.ids],answers:[...x.answers],submitted:x.submitted,...(x.practice?{practice:true}:{})};
}
function combine(rows){
  const seen=new Map();
  for(const raw of rows){
    const item=session(raw);
    if(!item)continue;
    const old=seen.get(item.uid);
    if(!old||(!old.submitted&&(item.submitted||item.at>=old.at)))seen.set(item.uid,item);
  }
  return [...seen.values()].sort((a,b)=>a.at-b.at);
}
export function journal(){
  // Read the previous single-week slot even when its week has already ended.
  return combine([...list(readLearning('history')),readLearning('quiz')]);
}
export function currentPaper(week){
  return journal().findLast(x=>!x.practice&&x.week===week);
}
const newId=()=>globalThis.crypto?.randomUUID?.()||'r'+Date.now()+'-'+Math.floor(Math.random()*1e9);
export function recordQuiz(quiz,submitted=false){
  const sessions=journal(),last=sessions.findLast(x=>!x.practice&&x.week===quiz.week);
  const ids=quiz.picks.map(q=>q.id);
  const reuse=last&&!last.submitted&&ids.every((id,i)=>last.ids?.[i]===id)&&last.ids?.length===ids.length;
  const next=session({uid:reuse?last.uid:newId(),week:quiz.week,at:Date.now(),ids,answers:quiz.answers,submitted});
  if(!next)return false;
  const wrote=writeLearning('history',combine([...sessions,next]));
  // On quota failure do not replace the only durable copy of a previous week's paper.
  if(!wrote)return false;
  return writeLearning('quiz',next);
}
export function recordPractice(id,answer){
  const next=session({uid:newId(),week:currentWeek(),at:Date.now(),ids:[id],answers:[answer],submitted:true,practice:true});
  return !!next&&writeLearning('history',[...journal(),next]);
}
export function questionHistory(sessions,questions){
  const out=new Map(questions.map(q=>[q.id,{q,attempts:[],state:'new'}]));
  for(const row of sessions)row.ids?.forEach((id,i)=>{
    const item=out.get(id),a=row.answers[i];
    if(!item||!choice(a))return;
    if(!row.submitted){
      item.draft=a;if(!item.attempts.length)item.state='draft';
      return;
    }
    const right=a===item.q.answer;
    item.attempts.push({answer:a,at:row.at,right,week:row.week,practice:!!row.practice});
    item.state=right?'right':'wrong';
    if(!right)item.onceWrong=true;
    delete item.draft;
  });
  return [...out.values()];
}
export function learningBackup(){
  return {type:'infodiff-learning',version:1,learned:readList('learned'),saved:readList('saved'),
    stages:Object.keys(readStages()),sessions:journal(),viewed:viewed(),days:dailyPicks()};
}
export function parseBackup(input){
  const b=JSON.parse(input);
  if(b?.type!=='infodiff-learning'||b.version!==1||!['learned','saved','stages','sessions'].every(k=>Array.isArray(b[k]))||
     !b.learned.every(validId)||!b.saved.every(validId)||!b.stages.every(validStage)||!b.sessions.every(s=>validId(s?.uid)&&session(s)))throw Error('无法识别学习备份');
  return {learned:distinct(b.learned),saved:distinct(b.saved),stages:distinct(b.stages),sessions:combine(b.sessions),
    viewed:visits(b.viewed),days:days(b.days)};
}
export function mergeBackup(backup){
  const current=learningBackup(),results=[];
  for(const k of ['learned','saved'])results.push(writeLearning(k,distinct([...current[k],...backup[k]])));
  results.push(writeLearning('stage',Object.fromEntries(distinct([...current.stages,...backup.stages]).map(k=>[k,true]))));
  const sessions=combine([...backup.sessions,...current.sessions]);
  results.push(writeLearning('history',sessions));
  const view={...current.viewed};
  for(const [id,date] of Object.entries(visits(backup.viewed)))view[id]=Math.max(view[id]||0,date);
  results.push(writeLearning('viewed',view),writeLearning('days',{...days(backup.days),...current.days}));
  return results.every(Boolean);
}
