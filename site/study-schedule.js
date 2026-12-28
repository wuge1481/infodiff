// Civil days in Beijing. A same-day correction is useful practice, not a spaced recall.
export const intervals=[1,3,7,14,30];
export const studyDay=(ms=Date.now())=>Math.floor((ms+8*3600000)/86400000);
export const dateName=n=>new Date(n*86400000).toISOString().slice(0,10);

export function reviewPlan(attempts,today=studyDay()){
  let stage=-1,due=null;
  for(const attempt of attempts){
    const day=studyDay(attempt.at);
    if(!attempt.right){
      stage=0;
      due=day+intervals[0];
    }else if(due!==null&&day>=due){
      stage++;
      due=stage===intervals.length?null:day+intervals[stage];
    }
  }
  return {stage,due,ready:due!==null&&due<=today,complete:stage===intervals.length};
}

export function scheduleQuestions(history,today=studyDay()){
  const rows=history.map(item=>({...item,review:reviewPlan(item.attempts,today)}));
  const pending=rows.filter(x=>x.review.due!==null).sort((a,b)=>
    a.review.due-b.review.due||a.review.stage-b.review.stage||a.q.id.localeCompare(b.q.id));
  return {rows,pending,due:pending.filter(r=>r.review.ready)};
}

export function chooseLesson({concepts,learned,views={},rows,due,today=studyDay(),personal=true,pick='',pin={}}){
  const rotate=list=>list.length?list[today%list.length]:null;
  const unread=concepts.filter(c=>!learned.has(c.id));
  const unseen=unread.filter(c=>!views[c.id]);
  const candidates=unseen.length?unseen:unread.length?unread:concepts;
  const fresh=rows.filter(r=>r.state==='new');
  const drafts=rows.filter(r=>r.state==='draft');
  const first=personal&&unread.length?unread:concepts;
  let concept=rotate(concepts),question=rotate(rows),reason='统一轮换',label='统一轮换';
  if(personal){
    const min=candidates.reduce((n,c)=>Math.min(n,views[c.id]||0),Infinity);
    concept=first.find(c=>c.id===pin.concept)||rotate(candidates.filter(c=>(views[c.id]||0)===min));
    reason=!unread.length?'知识回顾':concept&&views[concept.id]?'尚未学会':'初次推荐';
    // A separate due queue must never displace today's unseen exercise.
    if(fresh.length){
      question=fresh.find(r=>r.q.id===pin.question)||rotate(fresh);
      label='还没做过';
    }else if(drafts.length){
      question=rotate(drafts);label='有小测草稿';
    }else{
      const past=rows.filter(r=>!r.review.ready&&r.review.due===null)
        .sort((a,b)=>a.attempts.at(-1).at-b.attempts.at(-1).at);
      question=past[0]||null;label='温故练习';
    }
  }
  const replacement=first.find(c=>c.id===pick);
  if(replacement){concept=replacement;reason=personal?(learned.has(concept.id)?'知识回顾':'尚未学会'):reason}
  const queue=personal?[...first].sort((a,b)=>(views[a.id]||0)-(views[b.id]||0)):first;
  const start=queue.indexOf(concept),oldest=queue[0];
  const next=queue.length>1?((views[oldest.id]||0)<(views[concept.id]||0)&&personal?oldest:
    queue[(start+1)%queue.length]):null;
  return {concept,next,reason,question,label,unread:unread.length,fresh:fresh.length,reviewCount:due.length};
}
