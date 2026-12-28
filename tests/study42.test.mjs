import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {updateLearn} from '../learn-update.mjs';
import {studyDay,dateName,reviewPlan,scheduleQuestions,chooseLesson} from '../site/study-schedule.js';
import {dailyPicks,viewed,markViewed,mergeBackup,learningBackup,parseBackup,questionHistory} from '../site/study-log.js';
import {renderLearn} from '../site/learn.js';
const d=JSON.parse(readFileSync(new URL('../site/data/learn.json',import.meta.url)));
const day=86400000,first=Date.parse('2026-12-28T15:59:59.999Z');
const date=studyDay(first);
const attempt=(n,right)=>({at:first+n*day,right});
function install(t,name,value) {
  const original=Object.getOwnPropertyDescriptor(globalThis,name);
  Object.defineProperty(globalThis,name,{value,configurable:true});
  t.after(()=>original?Object.defineProperty(globalThis,name,original):delete globalThis[name]);
}

test('超过旧上限后每周分批追加，生成输入有界，跨窗口全量去重，原序与历史内容永久保留',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'course42-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const file=join(dir,'learn.json'),count=2000;
  const concepts=Array.from({length:count},(_,i)=>({...d.concepts[0],id:'topic-'+i,term:'新知识'+i,area:d.areas[i%d.areas.length].id}));
  const quiz=concepts.map((c,i)=>({...d.quiz[0],id:'test-'+i,concept:c.id,area:c.area,q:'考查第'+i+'个知识点？'}));
  const before={...d,updatedAt:'2026-01-01',concepts,quiz,rotation:[{since:'2026-01-01',concepts:concepts.map(c=>c.id),quiz:quiz.map(q=>q.id)}]};
  writeFileSync(file,JSON.stringify(before));
  let calls=0;
  const generator={enabled:true,async generate(system,user){
    const {existingTerms,areas,recentQuestions}=JSON.parse(user);
    assert.ok(existingTerms.length<=64&&areas.length===d.areas.length&&recentQuestions.length<=10);
    const unseen=concepts.find(c=>!existingTerms.some(e=>e.id===c.id));
    const id=Number(unseen.id.slice(6));calls++;
    const add=Array.from({length:5},(_,j)=>({...concepts[j],id:'item-'+calls+'-'+j,term:'术语'+calls+'号'+j}));
    return {concepts:[{...unseen,id:'dupe-'+calls},...add],quiz:[
      {...quiz[id],q:quiz[id].q.replace('？',' ?'),id:'dup-q-'+calls},
      {...quiz[0],concept:add[4].id,id:'missing',q:'引用未入库的条目'},
      ...add.map(c=>({...quiz[1],id:'q-'+c.id,concept:c.id,q:'请解释'+c.term+'？'}))]};
  }};
  for(let i=0;i<6;i++){
    const now=first+i*day*7;
    await updateLearn({file,generator,now});
    await updateLearn({file,generator,now:now+5*day});
  }
  assert.equal(calls,6);
  const result=JSON.parse(readFileSync(file));
  for(const k of ['concepts','quiz']){
    assert.deepEqual(result[k].slice(0,count),before[k]);
    assert.equal(result[k].length,2024);
    assert.deepEqual(result[k].map(row=>row.id),result.rotation.flatMap(b=>b[k]));
  }
});

test('按北京时间跨日，纠错不跳级，漏做保留，复习间隔从实际达标日期开始，五次后毕业',()=>{
  assert.equal(studyDay(first+1),date+1);
  assert.equal(dateName(date),'2026-12-28');
  const answers=[attempt(0,false),attempt(0,true)];
  assert.equal(reviewPlan(answers,date).ready,false);
  assert.equal(reviewPlan(answers,date+1).ready,true);
  assert.equal(reviewPlan(answers,date+20).due,date+1);
  for(const [n,gap] of [[2,3],[5,7],[12,14],[26,30]]){
    answers.push(attempt(n,true),attempt(n,true));
    assert.equal(reviewPlan(answers,date+n).due,date+n+gap);
  }
  answers.push(attempt(56,true));
  assert.equal(reviewPlan(answers,date+60).complete,true);
  answers.push(attempt(61,false));
  assert.deepEqual(reviewPlan(answers,date+61),{stage:0,due:date+62,ready:false,complete:false});
  assert.equal(reviewPlan([attempt(0,true)],date+62).due,null);
});

test('未学优先，未打开优先，草稿和错题均不抢新题，待复习依次排列',()=>{
  const concepts=[{id:'a'},{id:'b'},{id:'c'}],quiz=concepts.map(c=>({id:c.id,answer:1}));
  const sessions=[{at:first,submitted:true,ids:['a'],answers:[0]},{at:first,submitted:false,ids:['b'],answers:[0]}];
  const schedule=scheduleQuestions(questionHistory(sessions,quiz),date+1);
  const input={concepts,views:{b:date},learned:new Set(['a']),today:date+1,...schedule};
  const plan=chooseLesson(input);
  assert.equal(plan.concept.id,'c');
  assert.equal(plan.question.q.id,'c');
  assert.equal(plan.fresh,1);
  assert.equal(plan.reviewCount,1);
  assert.deepEqual(schedule.due.map(r=>r.q.id),['a']);
  assert.equal(chooseLesson({...input,learned:new Set(['a','c'])}).concept.id,'b');
  assert.equal(chooseLesson({...input,pin:{concept:'a',question:'a'}}).question.q.id,'c');
  assert.equal(chooseLesson({...input,personal:false}).concept,concepts[(date+1)%3]);
  const allDone=chooseLesson({...input,learned:new Set(['a','b','c'])});
  assert.ok(allDone.concept);assert.equal(allDone.unread,0);
});

test('只保留确实打开过的个人推荐，换题保留第一条，新旧备份能合并',t=>{
  const store=new Map();
  install(t,'localStorage',{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)});
  assert.equal(markViewed('dns',date,'q1'),true);
  assert.equal(markViewed('vpn',date,'q2'),true);
  assert.deepEqual(dailyPicks()[date],{concept:'dns',question:'q1'});
  const old=learningBackup();
  delete old.viewed;delete old.days;
  assert.equal(mergeBackup(parseBackup(JSON.stringify(old))),true);
  const next=learningBackup();
  next.viewed.dns=date-1;next.viewed.vpn=date+1;
  next.days[date+1]={concept:'phishing',question:'q-sec-2'};
  assert.ok(mergeBackup(parseBackup(JSON.stringify(next))));
  assert.equal(viewed().dns,date);
  assert.equal(viewed().vpn,date+1);
  assert.equal(dailyPicks()[date+1].question,'q-sec-2');
  assert.equal(markViewed('<img>',date),false);
});

test('复习入口先做再看解析，往期答卷仍可回看，长题库能用直达链接打开末页',t=>{
  t.mock.method(Date,'now',()=>first+day);
  const quiz=d.quiz.find(q=>q.id==='q-sec-2');
  const old={uid:'answer',week:Math.floor(date/7),ids:[quiz.id],at:first,answers:[(quiz.answer+1)%4],practice:true,submitted:true};
  install(t,'localStorage',{getItem:k=>k==='infodiff-learn-history'?JSON.stringify([old]):null});
  const loc={hash:'#learn/bank/'+quiz.id+'/review'};install(t,'location',loc);
  const html=renderLearn(d,{});
  assert.match(html,/独立复习/);assert.doesNotMatch(html,/正确答案|你的选择|历次作答/);
  loc.hash='#learn/bank/'+quiz.id;
  assert.match(renderLearn(d,{}),/正确答案/);
  const large={...d,concepts:Array.from({length:402},(_,i)=>({...d.concepts[0],id:'t-'+i}))};
  loc.hash='#learn/card/t-401';
  const page=renderLearn(large,{});
  assert.match(page,/data-cid="t-401"/);
  assert.equal((page.match(/data-cid="/g)||[]).length,2);
});
