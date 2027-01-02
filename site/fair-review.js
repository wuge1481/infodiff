import {esc,external} from './ui.js?v=55';
import {questions,paper,grade,sections} from './fair-paper.js?v=55';
import {fairAudit as audit} from './fair-audit.js?v=55';

const pct=(n,d)=>d?(100*n/d).toFixed(1)+'%':'—';
const sum=(arr,k)=>arr.reduce((s,t)=>s+t[k],0);
const stat=(label,v,hint)=>`<div><span>${label}</span><strong>${v}</strong><small>${hint}</small></div>`;
const table=(caption,heads,rows)=>`<div class="fa-scroll" role="region" tabindex="0" aria-label="${caption}">
  <table><caption>${caption}</caption><thead><tr>${heads.map(h=>`<th scope="col">${h}</th>`).join('')}</tr></thead>
  <tbody>${rows.map(row=>`<tr>${row.map((v,i)=>i?`<td>${v}</td>`:`<th scope="row">${v}</th>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const tests={arenaText:'文本偏好',arenaChinese:'中文偏好',arenaWebdev:'网页开发',arenaLongQuery:'长提问',
  arenaDocument:'文档偏好',mathArena:'数学竞赛',simpleBench:'常识题',terminalBench:'终端系统'};
const source=sha=>'https://github.com/wuge1481/infodiff/blob/'+sha+'/site/data/airank.json';
const archive='https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset/tree/';
const rele='https://github.com/jeinlee1991/chinese-llm-benchmark/tree/';
const leaders=t=>`<b>${t.score.toFixed(2)}%</b> ${t.first.map(esc).join('、')}`;
function currentView(rows){
  return `<section class="panel fa-box"><h3>本期核对 · 四项和八项谁更贴近偏好？</h3>
    <p>仅取同时具备两种评分、同一明确档位、同一 Arena 原表的至少 5 款模型。以下均为当前发布的对照，不参与调权。结果相同或只差一两对时，样本不足以选出更好的方案。</p>
    ${rows.length?table('原表与两组评分的先后同序率',['档位','原表','日期','模型','可判对数','区间分离','四项','八项'],
    rows.map(r=>[r.level,r.name,esc(r.date),r.n,r.pairs,r.separate,pct(r.core,r.pairs),pct(r.wide,r.pairs)])):'<p>暂无满足条件的同档对照。</p>'}
    <p>实际同分跳过，预测同分算半次。区间分离是原始分数区间不重叠的模型对数，仅帮助理解不确定性。各档用同一套筛选条件，不能用这些小样本推断全部用户喜好。</p></section>`;
}
export function historyView(live){
  const {site:{total:t,points,tasks,usable,snapshots},months,tracks}=audit;
  const comparisons=months.filter(m=>m.peer),agreement=comparisons.reduce((s,m)=>s+m.peer.agreed/m.peer.pairs,0);
  const stable=months.filter(m=>m.same===6).length;
  return `<section class="fa-hero fa-audit"><div class="fa-meta"><span>RETROSPECTIVE　/　历史回测</span>
      <button data-fa-export="audit">导出复算摘要 ↓</button></div>
    <h2>换个档位，名次会变吗？</h2>
    <p>取 ${points[0].date} 至 ${points.at(-1).date} 站内记录。${snapshots} 份有效快照中 ${usable} 份可复算 v3，每天取最后一份可用快照。</p>
    <div class="fa-stats">${stat('去重任务表',t.sheets,points.length+' 天 · '+tasks.length+' 个项目')}
    ${stat('条件可对齐',pct(t.matched,t.pairs),t.matched+' / '+t.pairs+' 个模型对')}
    ${stat('同档后逆序',t.flips+' 次','占 '+t.checks+' 次有胜负比较的 '+pct(t.flips,t.checks))}</div>
    </section>
    ${currentView(live)}
    <section class="panel fa-box"><h3>v3 在哪些任务上混合了配置？</h3>
      <p>每张表只取综合场景的入榜模型。两边都有明确档位但档位或工具对不上，共 ${t.mismatch} 对。至少一边档位未知，共 ${t.unknown} 对。两类都不判胜负。</p>
      ${table('当期同表中的模型配对',['任务','表数','模型对','未标档','条件不同','可对齐','逆序 / 可判'],tasks.map(r=>
        [tests[r.key],r.sheets,r.pairs,r.unknown,r.mismatch,r.matched,r.flips+' / '+r.checks]))}
      <p>每个共同档位和工具各比较一次，跳过 ${t.ties} 次同分。逆序指该任务分项与 v3 将不同配置取中位数后的结果相反。样本含重复型号，不能推算为总榜错误率。</p>
      <details><summary>逐日模型数量与当日快照</summary>
      ${table('未跨日去重',['日期','综合榜首','入榜','对齐 / 总对数'],[...points].reverse().map(r=>[
        external(source(r.sha),r.date),esc(r.first),r.models,r.matched+' / '+r.pairs]))}</details>
    </section>
    <section class="panel fa-box"><h3>换档后，同一对模型谁更靠前？</h3>
      <p>另查 ${external(archive+audit.arena,'Arena 历史档案')} 的 ${sum(tracks,'periods')} 期原表。按档案当日名称、同厂商和完整型号核对，只取明示档位且至少 50 票或观测的配置。</p>
      ${table('同一任务、同一日、至少两个共同档位',['原榜','可用期 / 总期','首次可用','多档模型对','换档互换先后'],
        tracks.map(r=>[esc(r.name),r.used+' / '+r.periods,r.start||'—',r.multi,r.multi?r.reversals:'—']))}
      <p>换档后有胜有负才记一次。共 ${sum(tracks,'multi')} 对可核对，${sum(tracks,'reversals')} 对出现反转，数据集中于用户任务反馈。其他表没有足够的多档样本。跨日期可重复出现。</p>
      <details><summary>旧命名、两款新模型与时间边界</summary>
        <p>旧表的短横线后缀可能属于产品名。只有同日同厂同前缀有两档时才在附加检查中拆分，这样可用期由 ${sum(tracks,'used')} 增至 ${sum(tracks.map(t=>t.legacy),'used')}。</p>
        <p>上述档案中 GPT-6.3 Astra 与 Claude Opus 5.6 同时有明示档位的记录共 ${sum(tracks,'both')} 期，档位相同的有 ${sum(tracks,'same')} 期。更晚的实时表见「原表核对」。</p>
      </details>
    </section>
    <section class="panel fa-box"><h3>中文与客服任务 · 2026 年逐月回看</h3>
      <p>从 ${external(rele+months[0].sha,'ReLE Benchmark Team')} 的 12 个固定版本各取 8 张表。中文按六项、模拟客服按两项等权，要求同版全部有成绩。点击月份看对应版本。</p>
      ${table('完整样本数与并列榜首',['月份','中文','中文六项第一','客服','模拟客服第一'],
        months.map(r=>[external(rele+r.sha,r.date.slice(0,7)),r.zh.n,leaders(r.zh),r.agent.n,leaders(r.agent)]))}
      <p>固定参照池后，逐一去掉任意一项都能保住中文第一的有 ${stable} 个月。${comparisons.length} 个月可以和发布日之前或当日最近的 Arena 中文偏好表核对，月均同序率 ${pct(agreement,comparisons.length)}。</p>
      <details><summary>中文能力和偏好是否一致</summary><p>只核对双方同厂同版本且未标档的模型，至少 5 款，Arena 表不早于 45 天。未标档不能证明配置相同。按月等权、同分略过、月份间样本有重叠。</p>
        ${table('原榜日期与中文同序率',['ReLE 日期','Arena 日期','共同模型','同序 / 可判','同序率','去项仍第一'],
          comparisons.map(({date,same,peer:p})=>[date,p.day,p.n,p.agreed+' / '+p.pairs,pct(p.agreed,p.pairs),same+' / 6']))}
      </details></section>
    <aside class="fa-note">本站旧快照缺少本期 UnifyBench 的逐档四项、八项及统一工具的 Vals 任务原表。以上回测检验历史配置差异和可取得的专项，不用今天的分数倒填旧榜。${external('https://github.com/wuge1481/infodiff/blob/main/ops/check-fair.mjs','复算脚本')} · ${external(source(audit.head),'数据终点')}</aside>`;
}

// 以当前页面状态为键，只在内存保留本页输入。路由切换后不能从新状态读回上次答卷。
const drafts=new WeakMap();
const slots=['A','B'];
function outcome(texts){
  const results=texts.map(grade);
  const cell=(r,i)=>!r?.hits?'—':(r.hits[i]?'✓ ':'× ')+esc(r.answers[i].slice(0,60)||'空');
  const short=results.map((r,i)=>`<div><b>${slots[i]} 卷　${r?.hits?r.n+' / '+questions.length+'　'+r.score+'%':''}</b>
    <p>${r?.hits?sections.map((s,j)=>s+' '+r.groups[j]+'/6').join(' · '):r?.error||'等待粘贴'}</p></div>`).join('');
  return `<div class="fa-results">${short}</div>`+(results.some(r=>r?.hits)?
    `<details><summary>逐题对照和判分依据</summary>
    ${table('试卷 01',['题序','A 卷','B 卷','答案','判分说明'],questions.map(([,a,h],i)=>[i+1,cell(results[0],i),cell(results[1],i),esc(a),esc(h)]))}
    </details>`:'');
}
export function exam(cfg){
  const texts=drafts.get(cfg)||['',''];
  return `<section class="panel fa-box fa-paper">
    <div class="fa-head"><h3>同题自测 · 中文短卷 01</h3><button data-fa-paper="copy">复制完整试卷</button></div>
    <p>让两款模型用相同档位，在空白会话各独立答一次。把原始 JSON 答案贴到 A、B 两栏。可以只测一款。</p>
    <details data-fa-question><summary>查看 24 道原创题与作答要求</summary><textarea aria-label="完整试卷" spellcheck="false" readonly>${esc(paper)}</textarea></details>
    <div class="fa-answers">${slots.map((s,i)=>`<label>${s} 卷<textarea data-fa-answer="${i}" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" maxlength="6000" placeholder="粘贴纯 JSON 数组">${esc(texts[i])}</textarea></label>`).join('')}</div>
    <div class="fa-head"><button data-fa-paper="check">本机判分</button><button data-fa-paper="clear">清空答卷</button></div>
    <div data-fa-outcome aria-live="polite">${drafts.has(cfg)?outcome(texts):''}</div>
    <p>四组各六题，每题一分，要求严格匹配字词和格式。只供个人试验，不能代表全部中文能力。答卷只留在当前页面内存，离开本页即清除，不上传、不计入公榜。</p>
  </section>`;
}
export function initExam({main,state,notify}){
  const active=()=>state.view==='airank'&&state.index?.edition==='fair'&&state.index.tab==='chinese';
  const boxes=()=>[...main.querySelectorAll('[data-fa-answer]')];
  const result=()=>main.querySelector('[data-fa-outcome]');
  main.addEventListener('input',e=>{
    if(!active()||!e.target.hasAttribute('data-fa-answer'))return;
    drafts.set(state.index,boxes().map(el=>el.value));
    result().textContent='';
  });
  main.addEventListener('click',async e=>{
    const act=e.target.closest('[data-fa-paper]')?.dataset.faPaper;
    if(!act||!active())return;
    if(act==='copy'){
      try{await navigator.clipboard.writeText(paper);notify('已复制题面，不含答案')}
      catch{
        const box=main.querySelector('[data-fa-question]');
        if(box){box.open=true;box.querySelector('textarea').select();notify('已选中试卷，请手动复制')}
      }
    }else if(act==='clear'){
      drafts.delete(state.index);
      for(const box of boxes())box.value='';
      result().textContent='已清空答卷';
    }else if(act==='check'){
      const texts=boxes().map(el=>el.value);
      drafts.set(state.index,texts);
      result().innerHTML=outcome(texts);
    }
  });
}
