import {esc} from './ui.js?v=42';
import {readLearning,viewed,dailyPicks,journal,questionHistory} from './study-log.js?v=42';
import {chooseLesson,studyDay,scheduleQuestions,dateName,intervals} from './study-schedule.js?v=42';

export const reviewLink=id=>'#learn/bank/'+encodeURIComponent(id)+'/review';
export const dueText=(r,today=studyDay())=>r.complete?'已完成本轮复习':r.ready?
  (r.due===today?'今天复习':'已到复习日'):r.due==null?'':r.due===today+1?'明天复习':dateName(r.due).slice(5)+' 复习';
export function todaysLesson(data,learned,ui){
  const day=studyDay();
  if(ui.day!==day){ui.day=day;ui.pick=''}
  const personal=readLearning('recommendation')!=='rotate';
  const sessions=journal(),schedule=scheduleQuestions(questionHistory(sessions,data.quiz||[]),day);
  const picked=chooseLesson({concepts:data.concepts,learned,views:viewed(),...schedule,today:day,
    personal,pick:ui.pick,pin:dailyPicks()[day]});
  return {...picked,...schedule,sessions,personal,day};
}
export function recommendationBar(plan){
  const mode=(k,label,on)=>`<button type="button" class="chip" data-learn-act="mode" data-v="${k}" aria-pressed="${on}">${label}</button>`;
  return `<div class="lesson-bar">
    <div class="lesson-modes" role="group" aria-label="每日推荐方式">${mode('personal','按进度推荐',plan.personal)}${mode('rotate','统一轮换',!plan.personal)}</div>
    <div class="lesson-tally"><a href="#learn/map" data-learn-act="jump" data-v="unlearned">未学会 <b>${plan.unread}</b></a>
    <a href="#learn/bank" data-learn-act="open-bank" data-v="new">未做 <b>${plan.fresh}</b></a>
    <a href="#learn/bank" data-learn-act="open-bank" data-v="due">到期复习 <b>${plan.due.length}</b></a></div>
  </div>`;
}
export function lessonTasks(plan,course){
  const row=plan.question;
  const next=plan.pending[0],count=plan.due.length;
  const example=next?.q;
  const text=example?count?esc(example.q):dueText(next.review)+' · '+esc(example.q):'有错题时，从次日开始安排复习。';
  const more=count>1?'另有 '+(count-1)+' 道待复习':'';
  const review=count?`<a class="learn-btn" href="${reviewLink(example.id)}">开始复习 →</a>`:'';
  return `<div class="lesson-pair">
    <article class="lesson-tile lesson-new">
      <header><b>每日一题</b><small>${row?esc(plan.label):'已全部做过'}</small></header>
      <p>${row?esc(row.q.q):'今天的新题都做完了，可以按计划复习。'}</p>
      <footer>${row?`<a class="learn-btn" href="${row.attempts.length?reviewLink(row.q.id):'#learn/bank/'+encodeURIComponent(row.q.id)}">去练习 →</a>`:''}
      <a href="#learn/bank">全部题库</a></footer>
    </article>
    <article class="lesson-tile lesson-review">
      <header><b>错题复习</b><small>${count?'到期 '+count+' 道':next?'下次 '+dateName(next.review.due):'暂无到期'}</small></header>
      <p>${text}</p>
      <footer>${review}<a href="#learn/bank" data-learn-act="open-bank" data-v="${count?'due':'wrong'}">${more||'回看错题'}</a></footer>
    </article>
  </div>
  <div class="lesson-foot"><details><summary>推荐和复习怎样安排？</summary><p>按进度推荐时，先挑还没打开、也未标记学会的知识点，新题优先从未做的题里选。打开知识卡和标记学会分开计算。每天按北京时间换一批，没赶上也能随时回看。选「统一轮换」可以查看公共推荐。</p>
  <p>答错后从明天开始复习。到期答对后，下次间隔依次为 3、7、14、30 天。连续通过 ${intervals.length} 次后结束本轮，再答错就从 1 天重新开始。提前答对不跳级，晚几天做也可以。未提交的小测不计分。</p></details>
  ${course.rotation?`<a href="#learn/bank/date/${dateName(plan.day)}">按日期回看 →</a>`:''}</div>`;
}