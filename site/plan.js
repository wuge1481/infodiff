import {slot,cleanPlan,newLock,pack,unpack,idleMs,maxFile} from './plan-store.js?v=49';
import {tracks,trackIndex,shortlist,estimate} from './plan-guide.js?v=49';
import {skills,types,rate} from './income-data.js?v=49';

if(window.self===window.top){
const $=id=>document.getElementById(id);
const root=$('workspace'),gate=$('gate');
const status=(message,bad=false)=>{$('status').textContent=message;$('status').classList.toggle('warning',bad);};
let active=null,version=0,importing=null,timer,available=true,seen=null;
const supported=window.isSecureContext&&!!window.crypto?.subtle;
function stored() {
  try{return localStorage.getItem(slot);}
  catch{available=false;return null;}
}
function note(message='',bad=false) {
  if(!active)status(message,bad);
  if(active&&$('saved')) {
    $('saved').textContent=message;
    $('saved').classList.toggle('warning',bad);
  }
}
function clearPasswords() {
  $('phrase').value=$('repeat').value='';
}
function lock(message='',bad=false) {
  version++;
  clearTimeout(timer);
  active=null;
  importing=null;
  clearPasswords();
  $('file').value='';
  root.replaceChildren();
  root.hidden=$('lock').hidden=true;
  gate.hidden=window.top!==window.self;
  if(gate.hidden)return status('请在独立窗口打开私人计划。',true);
  seen=stored();
  const has=seen!==null;
  $('repeatBox').hidden=has;
  $('phrase').disabled=$('enter').disabled=!supported||!available;
  $('enter').textContent=has?'解锁':'创建并解锁';
  $('entryTitle').textContent=has?'解锁本机计划':'创建私人计划';
  $('tip').textContent=has?'输入创建时的口令即可在此浏览器继续。':'每个浏览器用户配置只保存一份计划。请使用单独的口令。';
  $('cancel').hidden=true;
  $('choose').hidden=!supported||!available;
  $('forget').open=false;
  $('forget').hidden=!has;
  if(!supported||!available)status('本机加密或存储不可用，当前仅可临时试用。',true);
  else status(message,bad);
}
function touch() {
  if(!active)return;
  clearTimeout(timer);
  active.last=Date.now();
  timer=setTimeout(()=>lock('闲置 5 分钟，已锁定。'),idleMs);
}
function enter(plan,secret,raw) {
  version++;
  clearPasswords();
  $('file').value='';
  importing=null;
  active={plan,secret,raw,save:0,last:Date.now()};
  gate.hidden=$('forget').hidden=true;
  $('lock').hidden=root.hidden=false;
  status('');
  layout();
  touch();
  note(secret?'已加密保存在本机':'临时试用，锁定后清空，不会保存。');
  $('time').focus({preventScroll:true});
}
async function authenticate(event) {
  event.preventDefault();
  if(active||!supported||!available||$('enter').disabled)return;
  const attempt=++version,password=$('phrase').value,copy=importing;
  const first=seen===null&&!copy;
  if(first&&Array.from(password.trim()).length<12)return status('请使用至少 12 个字符的独立口令。',true);
  if(first&&password!==$('repeat').value)return status('两次口令不一致，请再次确认。',true);
  clearPasswords();
  $('enter').disabled=true;
  status('正在本机处理…');
  try {
    const {plan,lock:key}=first?{plan:cleanPlan(),lock:await newLock(password)}:await unpack(copy||seen,password);
    if(attempt!==version||document.hidden)return;
    if(copy&&seen!==null&&!confirm('导入会覆盖现有的本机私人计划。确认已备份并继续吗？'))return lock('已取消，现有计划未改变。');
    let raw=seen;
    if(copy||first)raw=await pack(plan,key);
    if(attempt!==version||document.hidden)return;
    if(stored()!==seen)return lock('另一页面已修改计划，请重新解锁。',true);
    if(copy||first) {
      try{localStorage.setItem(slot,raw);}
      catch{return lock('保存失败。请检查浏览器存储权限和剩余空间。',true);}
    }
    enter(plan,key,raw);
  } catch {
    if(attempt===version)status(first?'创建失败，请确认本机加密可用。':'口令不匹配或备份损坏，未改动本机记录。',true);
  } finally {
    if(attempt===version)$('enter').disabled=false;
  }
}

// Only the freshest write may commit. A final encryption may finish after locking,
// but never overwrite a different tab, a subsequent unlock or a deletion.
async function save(session) {
  if(!session?.secret)return;
  const sequence=++session.save;
  note('正在加密…');
  try {
    const raw=await pack(session.plan,session.secret);
    if(sequence!==session.save||active&&active!==session)return;
    if(stored()!==session.raw) {
      if(active===session)lock('本机计划已改变，请重新解锁。',true);
      return;
    }
    localStorage.setItem(slot,raw);
    session.raw=raw;
    if(active===session)note('已加密保存在本机');
    else if(!active&&seen!==raw) {
      seen=raw;
      if(!$('enter').disabled&&!importing)status('已加密保存并锁定。');
    }
  } catch {
    if(active===session&&sequence===session.save)note('保存失败，请在离开前导出加密备份。',true);
    else if(!active)status('上次保存失败，最后的修改可能未保存。',true);
  }
}
async function backup() {
  const session=active;
  if(!session?.secret)return;
  try {
    const box=await pack(session.plan,session.secret);
    if(session!==active)return;
    const link=document.createElement('a');
    link.href=URL.createObjectURL(new Blob([box],{type:'application/json'}));
    link.download='infodiff-plan.json';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),30000);
    note('已生成加密文件，恢复时需要当前口令。');
  }catch{if(active===session)note('暂时无法生成备份。',true);}
}
$('entry').addEventListener('submit',authenticate);
$('try').onclick=()=>{if(!active)enter(cleanPlan(),null,null);};
$('choose').onclick=()=>$('file').click();
$('cancel').onclick=()=>lock('已取消导入。');
$('file').onchange=async()=>{
  const file=$('file').files[0];
  if(!file||active)return;
  lock();
  const attempt=version;
  try {
    if(!file.size||file.size>maxFile)throw Error();
    const value=await file.text();
    if(attempt!==version||active)return;
    if(!value.trim())throw Error();
    importing=value;
    $('entryTitle').textContent='导入加密计划';
    $('tip').textContent='仅在本机读取文件。请用导出时的口令解锁，验证通过后才会保存。';
    $('repeatBox').hidden=true;
    $('choose').hidden=$('forget').hidden=true;
    $('cancel').hidden=false;
    $('enter').textContent='验证并导入';
    $('phrase').focus();
  }catch{if(attempt===version)status('无法读取，请选择有效的加密备份。',true);}
};
$('erase').onclick=()=>{
  if(active||seen===null||!confirm('确认永久删除本机的私人计划？此操作无法撤销。'))return;
  if(stored()!==seen)return lock('本机内容已改变，请重新确认。',true);
  try{localStorage.removeItem(slot);lock('本机私人计划已删除。');}
  catch{status('未能删除，请检查存储权限。',true);}
};
$('lock').onclick=()=>lock(active?.secret?'已锁定。':'临时内容已清空。');
window.addEventListener('storage',event=>{
  if(event.key===slot||event.key===null)lock('其他标签页已更改本机记录，请重新解锁。');
});
window.addEventListener('pagehide',()=>lock());
window.addEventListener('pageshow',event=>{if(event.persisted)lock();});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden)lock('已锁定，请重新输入口令。');
  else if(active&&Date.now()-active.last>=idleMs)lock('已锁定。');
});
for(const name of ['input','pointerdown','keydown','scroll'])document.addEventListener(name,touch,{capture:true,passive:true});


function field(id,label,hint,max) {
  return `<label class="field">${label}<input id="${id}" type="text" autocomplete="off" spellcheck="false" maxlength="${max}" placeholder="${hint}"></label>`;
}
function number(id,label,min,max,unit) {
  return `<label class="field">${label}<span class="num"><input id="${id}" type="number" inputmode="numeric" autocomplete="off"
    placeholder="${min||'选填'}" min="${min}" max="${max}" step="1"><span>${unit}</span></span></label>`;
}
function choices(kind,list) {
  return `<div class="options choices">${Object.entries(list).map(([k,v])=>`<label><input type="checkbox" data-set="${kind}" value="${k}">${v}</label>`).join('')}</div>`;
}
const personal=['area','school','field','notes'];
const numeric=['time','goal','paid','cost','days'];
function layout() {
  const {plan:p,secret}=active;
  // Static catalog labels only. All personal text goes to form values, never parsed as markup.
  root.innerHTML=`<div class="savebar"><p id="saved" role="status"></p>
      ${secret?'<button id="backup" type="button">导出加密备份</button>':'<button id="stop" type="button">退出试用</button>'}</div>
    <section class="block start"><h2>这周能腾出多少时间？</h2>
      <div class="tracks">${tracks.map((t,i)=>`<button type="button" data-track="${i}"><strong>${t.name}</strong><span>${t.range}</span></button>`).join('')}</div>
      <p id="strategy"></p></section>
    <div class="workgrid">
      <div class="side">
        <section class="block">
          <h2>时间与目标</h2>
          <div class="fields">
            ${number('time','每周可用',1,40,'小时')}${number('days','每周能到岗',0,5,'整天')}
            ${number('goal','每月希望结余',0,100000,'元')}${number('cost','每月预计开销',0,50000,'元')}
            ${number('paid','可计费时间占比',10,100,'%')}
          </div>
          <div class="calc" id="calc" aria-live="polite"></div>
          <p>按 4 周保守试算，扣除交通、材料等成本。将通勤、找单和修改计入总工时。未计税费，也不承诺有足够订单。</p>
        </section>
        <section class="block"><h2>我的技能和偏好</h2>
          ${choices('skills',skills)}
          <label class="tick"><input id="remote" type="checkbox">只考虑可远程尝试的方向</label>
          <label class="tick"><input id="split" type="checkbox">学习地和工作地的规则可能不同</label>
          <h3>已核实可参与的工作类型</h3>
          <p>可以先不选。只有查过学校规定和实际工作地的适用要求后，再勾选相应类型。</p>
          ${choices('ready',types)}
        </section>
        <details class="block" id="personal"><summary>私人资料与笔记 · 选填</summary>
          <p>仅供自己查阅。地点、学校和专业不会送去搜索，也不会自动推断就业资格。</p>
          ${field('area','常住或求职范围','可只写大致范围',60)}
          ${field('school','就读单位','可留空',80)}
          ${field('field','专业或希望发展的方向','可留空',80)}
          <label class="field">本机笔记<textarea id="notes" rows="7" spellcheck="false" autocomplete="off" maxlength="1500" placeholder="记录可用时间、需要核验的条件和下一次跟进日期"></textarea></label>
        </details>
      </div>
      <div class="side">
        <section class="block suggestions"><div class="kicker"><i></i>只在这里排序</div><h2>这周先试哪一件</h2>
          <p id="caution"></p>
          <div id="ideas"></div><div id="steps"></div>
          <details><summary>筛选和建议依据</summary>
            <p>先按已核实的类型、远程偏好、时间和到岗天数过滤。技能匹配加 6，每项匹配再加 1。适合当前时间方案加 4，有报酬样本加 1。同分时练习工作量小的在前。分数只用于安排练习顺序。</p>
            <p>短时先做小样，5–10 小时优先可重复交付，超过 10 小时优先实习案例。全周实习需有足够整天，具体以最新岗位条件为准。未确认工作资格前只安排练习。</p>
          </details>
        </section>
        <section class="block"><h2>核验前不付款</h2>
          <p>确认实际付款方、交付范围、修改次数、验收与结算日期，留存书面约定。拒绝押金、培训贷、代收转账、刷单、代写和出租账号。</p>
          <p>有风险就暂停。遇到纠纷，保留证据并向学校或工作地主管部门咨询。</p>
        </section>
      </div>
    </div>`;
  for(const k of [...personal,...numeric])$(k).value=p[k]||'';
  for(const k of ['split','remote'])$(k).checked=p[k];
  for(const el of root.querySelectorAll('[data-set]'))el.checked=p[el.dataset.set].includes(el.value);
  preview();
}
function preview() {
  const p=active.plan,track=trackIndex(p.time);
  for(const btn of root.querySelectorAll('[data-track]'))btn.setAttribute('aria-pressed',String(+btn.dataset.track===track));
  $('strategy').textContent=tracks[track].idea+' 下方可改为实际小时数。';
  const {rate:target,billable}=estimate(p);
  $('calc').textContent=`每月约有 ${billable.toFixed(1)} 小时可计费。`+
    (p.goal?`要达到目标，平均每个计费小时至少需收 ${target.toFixed(2)} 元。`:'填上月目标，可反推需要的计费时薪。');
  const list=shortlist(p);
  const cautions=[];
  if(p.split)cautions.push('分别确认就读地、实际履约地和线上接单的规则。学生身份本身不能证明具备有偿工作资格。');
  if(!p.ready.length)cautions.push('当前仅供练习。先向学校或当地主管部门核实资格，再考虑有偿工作。');
  if(p.time>8&&p.ready.includes('campus'))cautions.push('可用时间不等于可排班工时。校内岗位须另行核实工时上限。');
  if(p.days*7>p.time)cautions.push('到岗天数和总时间可能不匹配，建议检查每班时长。');
  $('caution').textContent=cautions.join(' ')||'这里只列出你标记过的类型，具体单位和岗位要求还要单独核实。';
  const first=list.find(x=>x.item.id===p.choice)||list[0];
  if(!first) {
    $('ideas').textContent='暂时没有符合这些条件的方案。可调整时间、技能或远程偏好，保留真实的资格限制。';
    $('steps').replaceChildren();
    return;
  }
  const show=list.slice(0,3);
  if(!show.includes(first))show.push(first);
  $('ideas').innerHTML=show.map(({item:r,reasons})=>`<button type="button" data-route="${r.id}" aria-pressed="${first.item===r}">
    <span><strong>${r.title}</strong><small>${reasons.join(' · ')||types[r.type]}</small></span><b>${first.item===r?'已选':'选择'}</b></button>`).join('');
  const r=first.item;
  const todo=[
    p.ready.length?'再核实具体岗位的资格、班次和保障。':'核实这一类型的工作资格与学校规定。',
    r.sample,p.ready.length?r.lead:'整理 3 条同类公开公告，列出工时、要求和计薪方式。',
    p.ready.length?r.settle:'在练习稿中列出范围、修改和结算条款，暂不承接付费工作。'
  ];
  $('steps').innerHTML=`<div class="focus"><strong>${r.title}</strong>
    <p>${r.low==null?rate(r):'单份公告样本 · '+rate(r)}。${r.limit}</p>
    <p>可积累的方向 · ${r.next}</p></div>
    <h3>行动清单</h3>${todo.map((text,i)=>`<label class="task"><input type="checkbox" data-done="${r.id}-${i+1}" ${p.done.includes(r.id+'-'+(i+1))?'checked':''}><span>${text}</span></label>`).join('')}`;
}


function update(data,refresh=true) {
  active.plan=cleanPlan({...active.plan,...data});
  if(refresh)preview();
  if(active.secret)save(active);
}
root.addEventListener('input',event=>{
  if(!active)return;
  const el=event.target,k=el.id;
  if(personal.includes(k))return update({[k]:el.value},false);
  if(numeric.includes(k)) {
    if(!el.validity.valid||el.value===''&&+el.min>0) {
      $('calc').textContent=`请输入 ${el.min} 至 ${el.max} 的整数，当前输入尚未保存。`;
      return;
    }
    return update({[k]:Number(el.value),...(['time','days'].includes(k)?{choice:''}:{})});
  }
  if(k==='split'||k==='remote')return update({[k]:el.checked,choice:''});
  const set=el.dataset.set,done=el.dataset.done;
  if(set) {
    const patch={[set]:Array.from(root.querySelectorAll(`[data-set="${set}"]:checked`),x=>x.value),choice:''};
    if(set==='ready')patch.done=active.plan.done.filter(x=>x.endsWith('-2'));
    update(patch);
  }
  if(done)update({done:el.checked?[...active.plan.done,done]:active.plan.done.filter(x=>x!==done)},false);
});
root.addEventListener('change',event=>{
  const el=event.target;
  if(active&&numeric.includes(el.id)&&(!el.validity.valid||el.value===''&&+el.min>0)) {
    el.value=active.plan[el.id];
    preview();
    note('超出范围，已保留原来的数值。',true);
  }
});
root.addEventListener('click',event=>{
  const btn=event.target.closest('button');
  if(!active||!btn)return;
  const {track,route}=btn.dataset;
  if(track!==undefined) {
    const time=tracks[track].time;
    $('time').value=time;
    update({time,choice:''});
  } else if(route) {
    update({choice:route});
    root.querySelector('[data-route][aria-pressed=true]')?.focus({preventScroll:true});
  } else if(btn.id==='backup')backup();
  else if(btn.id==='stop')lock('临时内容已清空。');
});
lock();
}
