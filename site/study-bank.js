import {esc,matches} from './ui.js?v=54';
import {dailyPicks,startOfWeek,hasProblem} from './study-log.js?v=54';
import {reviewLink,dueText} from './study-today.js?v=54';
import {signedIn} from './account-scope.js?v=54';
import {dateName,intervals} from './study-schedule.js?v=54';

const status={new:'未做',right:'已答对',wrong:'答错待练',draft:'有草稿'};
const date=ms=>new Date(ms+8*3600000).toISOString().slice(0,10);
const button=(act,v,text,pressed)=>`<button type="button" class="chip" data-learn-act="${act}" data-v="${esc(v)}" aria-pressed="${!!pressed}">${esc(text)}</button>`;
const link=id=>'#learn/bank/'+encodeURIComponent(id);
export const tagline=()=>hasProblem()?'<p class="study-alert" role="alert">浏览器未能完整读写进度。请在关闭页面前导出学习备份。</p>':'';
export function backupTools(staged,note){
  return `<div class="study-backup">
    <div><b>${signedIn()?'账号学习记录':'本机学习记录'}</b><p>${signedIn()?'仅导出当前账号下的学习进度。':'游客记录只在这个浏览器内。换浏览器前请导出，或登录并选择合并。'}学习备份是明文文件，请自行保管。 <a href="./account.html#learn/bank">账号与同步 ↗</a></p></div>
    <div class="study-actions">
      <button type="button" class="chip" data-learn-act="export">导出进度</button>
      <button type="button" class="chip" data-learn-act="import">导入备份</button>
      <input type="file" hidden data-study-file accept=".json,application/json" aria-label="选择学习备份">
    </div>
    ${staged?`<div class="study-confirm">文件有 ${staged.learned.length} 个已学会标记、${staged.saved.length} 个收藏、${staged.sessions.length} 条答题记录。会合并到${signedIn()?'当前账号':'本机游客记录'}。
      ${button('merge','','确认合并',false)} ${button('cancel-import','','取消',false)}</div>`:''}
    ${note?`<p role="status">${esc(note)}</p>`:''}
  </div>`;
}

function paperCard(row,questions){
  const info=row.ids?.map((id,i)=>({q:questions.get(id),id,a:row.answers[i]}));
  const week=startOfWeek(row.week);
  if(!info)return `<p>${week} · 旧版仅保存总分 ${row.score} / ${row.total}</p>`;
  const complete=info.filter(({a})=>a!==null).length;
  const mark=info.filter(({a,q})=>q&&q.answer===a).length;
  return `<details class="study-paper"><summary>${week} 起 · ${row.submitted?(info.every(r=>r.q)?'得分 '+mark:'已提交'):'草稿 '+complete} / ${info.length}</summary>
    ${info.map(({q,id,a})=>q?`<a href="${link(id)}"><b>${a===null?'未选':row.submitted?(a===q.answer?'正确':'答错'):'草稿'}</b><span>${esc(q.q)}${a===null?'':`<small>当时的选择 · ${esc(q.options[a])}</small>`}</span></a>`:'<small>这道题在当前课程副本中不可用，已保留记录。</small>').join('')}
    </details>`;
}

export function renderBank(data,ctx,ui,query,part,conceptOf){
  const {sessions,rows:all,due,pending}=ctx.plan,questions=new Map(data.quiz.map(q=>[q.id,q]));
  const answered=all.filter(x=>x.attempts.length).length;
  const filters={all:['全部',()=>true],new:['未做',x=>x.state==='new'],draft:['草稿',x=>x.state==='draft'],
    done:['已做',x=>x.attempts.length>0],wrong:['错题',x=>x.onceWrong],again:['待订正',x=>x.state==='wrong'],
    due:['到期复习',x=>x.review.ready],later:['以后复习',x=>x.review.due!==null&&!x.review.ready]};
  const mode=Object.hasOwn(filters,ui.bank)?ui.bank:'all';
  const matching=all.filter(x=>matches(query,x.q.q,ctx.terms.get(conceptOf(x.q)),ctx.areaName(x.q.area)));
  const subset=matching.filter(filters[mode][1]);
  if(mode==='due'||mode==='later')subset.sort((a,b)=>a.review.due-b.review.due);
  const chosen=all.find(x=>x.q.id===part);
  const pageSize=12,index=subset.indexOf(chosen);
  const start=index<0?Math.max(0,Math.min(Math.floor(Math.max(0,subset.length-1)/pageSize),ui.page))*pageSize:Math.floor(index/pageSize)*pageSize;
  const attempts=sessions.filter(s=>!s.practice).reverse();
  const next=matching.find(r=>r.state==='new'&&r!==chosen);
  const revisit=due.find(r=>r!==chosen);
  const q=chosen?.q,last=chosen?.attempts.at(-1);
  const cid=q&&conceptOf(q);
  const testing=!!last&&(ui.retry===part||globalThis.location?.hash.endsWith('/review'));
  const showSolution=last&&!testing;
  const open=r=>mode==='due'?reviewLink(r.q.id):link(r.q.id);
  const adjacent=i=>subset[i]?`<a class="chip" href="${open(subset[i])}">${i<index?'上一题':'下一题'}</a>`:'';
  const detail=q?`<article class="study-detail" data-reading>
    <div class="study-actions"><span>${esc(ctx.areaName(q.area))}</span><b>${testing?'独立复习':status[chosen.state]}</b>
       ${!testing&&cid&&ctx.byId.has(cid)?`<a href="#learn/card/${esc(cid)}">回看 ${esc(ctx.terms.get(cid))} ↗</a>`:''}
    </div>
    <h3 tabindex="-1">${esc(q.q)}</h3>
    <div class="study-options">${q.options.map((label,i)=>{
      const selected=last?.answer===i;
      const cls=showSolution?(q.answer===i?'is-right':selected?'is-wrong':''):'';
      const tag=showSolution?(q.answer===i?' · 正确答案':'')+(selected?' · 你的选择':''):!testing&&chosen.draft===i?' · 小测草稿':'';
      return `<button class="${cls}" data-learn-act="practice" data-id="${esc(q.id)}" data-v="${i}" ${showSolution?'disabled':''}><b>${'ABCD'[i]}</b>${esc(label)}${tag}</button>`;
    }).join('')}</div>
    ${showSolution?`<p class="study-explain"><b>${last.right?'答对了':'再想一想'}</b>　${esc(q.explain)}</p>`:
      '<p>选中一个答案即记录本次练习。独立练习不会替你提交小测或标记概念。</p>'}
    ${!testing&&chosen.onceWrong?`<p class="study-cycle">${chosen.review.complete?'本轮复习已完成。以后仍可随时重做。':
      '间隔复习 · 已完成 '+chosen.review.stage+' / '+intervals.length+' 次 · '+(chosen.review.ready?'现在可以复习':dateName(chosen.review.due)+' 再练')}</p>`:''}
    <div class="study-actions">
      ${showSolution?button('practice-again',part,'再做一次',false):''}
      ${showSolution&&revisit?`<a class="chip" href="${reviewLink(revisit.q.id)}">下一道复习 →</a>`:''}
      ${index<0?'':adjacent(index-1)+adjacent(index+1)}
      <a class="chip" href="#learn/bank">返回题库</a>
    </div>
    ${chosen.attempts.length&&!testing?`<details class="study-paper"><summary>历次作答 · ${chosen.attempts.length} 次</summary>
      ${chosen.attempts.slice().reverse().map(a=>`<p>${date(a.at)} · ${a.practice?'独立练习':'每周小测'} · ${a.right?'答对':'答错'} · ${esc(q.options[a.answer])}</p>`).join('')}</details>`:''}
    </article>`:'';
  return `<section class="panel block learn-block" id="learn-bank">
    <div class="study-head"><h2>题库与复习 <small>已做 ${answered} / ${all.length}</small></h2>
    <div class="study-actions">${next?`<a href="${link(next.q.id)}">练一道未完成的题 →</a>`:''}<a href="#learn/quiz">本周小测</a></div></div>
    <progress max="${all.length||1}" value="${answered}" aria-label="已做进度"></progress>
    ${pending.length?`<div class="lesson-review-line"><b>错题复习</b><span>${due.length?due.length+' 道已到期':'下次复习 · '+dateName(pending[0].review.due)}</span>
      ${due.length?`<a class="chip" href="${reviewLink(due[0].q.id)}">开始复习 →</a>`:''}</div>`:''}
    <p>每天的推荐和周四轮换的 5 题都来自这里。所有题目都能随时练习，错题订正后仍可在「错题」回看。</p>
    ${datesPanel(data,ctx,all)}
    <div class="chips learn-filter">${Object.entries(filters).map(([k,[label,test]])=>button('bank',k,label+' '+matching.filter(test).length,mode===k)).join('')}</div>
    ${detail}
    ${subset.length?`<div class="study-list">${subset.slice(start,start+pageSize).map(({q,state,attempts,onceWrong,review})=>
      `<a href="${mode==='due'?reviewLink(q.id):link(q.id)}" ${q.id===part?'aria-current="page"':''}><span class="study-badge ${state}">${onceWrong&&state==='right'?'已订正':status[state]}</span>
      <span>${esc(q.q)}<small>${esc(ctx.areaName(q.area))} · ${esc(ctx.terms.get(conceptOf(q))||'综合')}${attempts.length?' · '+attempts.length+' 次':''}${onceWrong?' · '+dueText(review):''}</small></span><b aria-hidden="true">›</b></a>`).join('')}</div>`:
        '<p class="note">这一组没有匹配的题目。可以切回全部，或清除搜索。</p>'}
    ${subset.length>pageSize?`<div class="study-actions">${start?button('page',start/pageSize-1,'上一页',false):''}
      <small>${start+1}–${Math.min(subset.length,start+pageSize)} / ${subset.length}</small>
      ${start+pageSize<subset.length?button('page',start/pageSize+1,'下一页',false):''}</div>`:''}
    <details class="study-paper"><summary>小测记录 · ${attempts.length} 份</summary>
      <p>按周保留已提交和未完成的答卷。换周后，草稿仍能逐题打开练习。旧版已覆盖的历史答卷无法从公开题库还原。</p>
      ${attempts.map(s=>paperCard(s,questions)).join('')}
    </details>
    ${backupTools(ui.imported,ui.message)}
  </section>`;
}

const millis=86400000;
const isDate=s=>typeof s==='string'&&/^20\d\d-\d\d-\d\d$/.test(s)&&new Date(s).toJSON()?.slice(0,10)===s;
export function dailyHistory(data,day){
  if(!isDate(day)||!Array.isArray(data.rotation))return null;
  const eras=data.rotation.filter(e=>isDate(e.since)&&e.since<=day);
  const concepts=eras.flatMap(b=>b.concepts),quiz=eras.flatMap(b=>b.quiz);
  if(!concepts.length||!quiz.length)return null;
  const index=Date.parse(day)/millis;
  return {concept:concepts[index%concepts.length],
    question:day>=data.questionSince?quiz[index%quiz.length]:'',
    weekly:Array.from({length:Math.min(5,quiz.length)},(_,i)=>quiz[(Math.floor(index/7)*5+i)%quiz.length])};
}

function datesPanel(data,ctx,all){
  const start=data.rotation?.[0]?.since,today=date(Date.now());
  if(!isDate(start)||start>today)return '';
  const tail=globalThis.location?.hash?.match(/^#learn\/bank\/date\/(\d{4}-\d\d-\d\d)$/)?.[1];
  const selected=isDate(tail)&&tail>=start&&tail<=today?tail:today;
  const items=dailyHistory(data,selected);
  if(!items)return '';
  const jump=(n,title)=>{
    const target=new Date(Date.parse(selected)+n*millis).toISOString().slice(0,10);
    return target>=start&&target<=today?`<a class="chip" href="#learn/bank/date/${target}">${title}</a>`:'';
  };
  const question=id=>{
    const entry=all.find(q=>q.q.id===id);
    return entry?`<a class="study-old" href="${link(id)}"><small>${status[entry.state]}</small>${esc(entry.q.q)}</a>`:'';
  };
  const word=ctx.byId.get(items.concept);
  const custom=dailyPicks()[Date.parse(selected)/millis],card=ctx.byId.get(custom?.concept);
  return `<details class="study-paper study-calendar" data-reading ${tail?'open':''}>
    <summary>按日期回看 · 每日一词、练习和小测</summary>
    <div class="study-actions">${jump(-1,'前一天')}<input aria-label="推荐日期" type="date" data-study-day min="${start}" max="${today}" value="${selected}">
      ${jump(1,'后一天')}${selected!==today?`<a class="chip" href="#learn/bank/date/${today}">今天</a>`:''}</div>
    ${card?`<p>当天首次打开的个性化推荐</p><a class="study-old" href="#learn/card/${esc(card.id)}"><small>${ctx.learned.has(card.id)?'已学会':'知识点'}</small>${esc(card.term)}</a>${question(custom.question)}`:''}
    <p>当天的统一推荐</p>
    ${word?`<a class="study-old" href="#learn/card/${esc(word.id)}"><small>${ctx.learned.has(word.id)?'已学会':'每日一词'}</small>${esc(word.term)}</a>`:''}
    ${items.question?question(items.question):'<p>当时只有每日一词和每周小测。</p>'}
    <details class="study-paper"><summary>当周推荐的 ${items.weekly.length} 题</summary>${items.weekly.map(question).join('')}</details>
    <p>按北京时间和当日最后一版题库还原，标记显示本机当前进度。换题、更新前看到的内容或已锁定的小测可能不同。实际答卷见下方「小测记录」。</p>
  </details>`;
}
