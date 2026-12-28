import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {updateLearn} from '../learn-update.mjs';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {renderLearn,learnAnchor} from '../site/learn.js';
import * as log from '../site/study-log.js';

const data=JSON.parse(read(new URL('../site/data/learn.json',import.meta.url)));
const q=data.quiz.find(q=>q.id==='q-sec-2');
const week=log.currentWeek();
function store(t,values={}){
  const before=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{value:{getItem:k=>values[k],setItem:(k,v)=>values[k]=v},configurable:true});
  t.after(()=>before?Object.defineProperty(globalThis,'localStorage',before):delete globalThis.localStorage);
  return values;
}
test('所有旧题和概念都能在课堂外练习，钓鱼题与学会标志分开，旧答卷跨周可回看',t=>{
  assert.equal(q.concept,'phishing');
  const saved=store(t,{'infodiff-learn-learned':'["phishing"]',
    'infodiff-learn-quiz':JSON.stringify({week:week-1,ids:[q.id,'q1'],answers:[0,null],submitted:false})});
  assert.ok(log.readList('learned').includes('phishing'));
  assert.equal(log.currentPaper(week),undefined);
  assert.equal(log.questionHistory(log.journal(),[q])[0].state,'draft');
  assert.ok(log.recordQuiz({week,picks:[q],answers:[q.answer]},true));
  const rows=log.journal();
  assert.equal(rows.length,2);
  assert.equal(rows[0].submitted,false);
  assert.equal(rows[1].submitted,true);
  assert.equal(log.readList('learned').length,1);
  log.recordPractice(q.id,(q.answer+1)%4);
  log.recordPractice(q.id,q.answer);
  const all=log.questionHistory(log.journal(),data.quiz);
  assert.equal(all.length,data.quiz.length);
  const sample=all.find(x=>x.q.id===q.id);
  assert.ok(sample.onceWrong);
  assert.equal(sample.state,'right');
  assert.equal(sample.attempts.length,3);
  assert.equal(all.filter(x=>x.state==='new').length,all.length-1);
  assert.ok(saved['infodiff-learn-history']);
  assert.equal(learnAnchor('#learn/bank/q-sec-2'),'learn-bank');
  assert.equal(learnAnchor('#learn/card/phishing'),'learn-map');
  assert.match(renderLearn(data,{}),/每日一题/);
});
test('旧版只有总分时仍保留，备份隔离其它设置，安全合并，多次导入不会重复',t=>{
  const saved=store(t,{'infodiff-learn-quiz':JSON.stringify({week:week-2,total:5,score:3}),
    'infodiff-learn-learned':'["phishing"]','infodiff-learn-learn-saved':'["ip"]',
    'infodiff-learn-stage':'{"abc:1":true}','infodiff-key':'private','infodiff-learn-injected':'private'});
  assert.ok(log.recordPractice(q.id,q.answer));
  const snapshot=JSON.stringify(log.learningBackup());
  assert.doesNotMatch(snapshot,/private|password/);
  const b=log.parseBackup(snapshot);
  assert.equal(b.sessions[0].score,3);
  assert.deepEqual(b.saved,['ip']);
  assert.throws(()=>log.parseBackup('{"type":"other"}'));
  assert.throws(()=>log.parseBackup(snapshot.replace('phishing','<script>')));
  for(const k of Object.keys(saved))if(k.startsWith('infodiff-learn-'))delete saved[k];
  log.writeLearning('learned',['dns']);
  assert.ok(log.mergeBackup(b));
  assert.ok(log.mergeBackup(b));
  assert.deepEqual(log.readList('learned'),['dns','phishing']);
  assert.equal(log.readStages()['abc:1'],true);
  assert.equal(log.journal().length,2);
});
test('另一标签刚写入的标记能立即读回，浏览器静默拒绝时仍可导出',t=>{
  const saved=store(t);
  assert.ok(log.writeLearning('learned',['ip']));
  saved['infodiff-learn-learned']='["ip","phishing"]';
  assert.deepEqual(log.readList('learned'),['ip','phishing']);
  const old=localStorage.setItem;
  localStorage.setItem=()=>{};
  assert.equal(log.writeLearning('learned',['ip','dns','phishing']),false);
  assert.ok(log.hasProblem());
  assert.deepEqual(log.learningBackup().learned,['ip','dns','phishing']);
  localStorage.setItem=old;
  assert.ok(log.writeLearning('learned',log.readList('learned')));
  assert.equal(log.hasProblem(),false);
});
test('超过原 80 题后继续追加，不能挤掉旧题、未做题或曾经关联的概念',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'study-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const file=join(dir,'learn.json');
  const next={...data,updatedAt:'2020-01-01',quiz:Array.from({length:81},(_,i)=>({...q,id:'old-'+i}))};
  next.rotation=[{since:next.updatedAt,concepts:data.concepts.map(c=>c.id),quiz:next.quiz.map(it=>it.id)}];
  writeFileSync(file,JSON.stringify(next));
  const generator={enabled:true,generate:async()=>({concepts:[],quiz:[{...q,id:'new',q:'新题'}]})};
  await updateLearn({file,generator});
  const result=JSON.parse(read(file));
  assert.deepEqual(result.quiz.slice(0,-1),next.quiz);
  assert.equal(result.quiz.length,82);
  assert.deepEqual(result.rotation.at(-1).quiz,['new']);
});
