import {returnPath} from './account-scope.js?v=53';
import {esc} from './ui.js?v=53';
import {icon} from './pair-ui.js?v=53';
import {displayNumber,accountNumber} from './account-crypto.js?v=53';
import {endpoint,cloudOrigin} from './account-config.js?v=53';
import {counts,guestSnapshot,planCopy,label} from './account-data.js?v=53';
import {localIds,signOutDevice,pulseKey} from './account-device.js?v=53';
import {readFile,supported,chooseFile} from './account-file.js?v=53';
import {prepare,activate,startSession} from './account-session.js?v=53';
import {saveFile} from './reader-store.js?v=53';

const $=s=>document.querySelector(s),surface=$('#surface'),status=$('#feedback');
const localServer=endpoint&&endpoint===location.origin&&location.protocol==='http:';
const standby=endpoint===location.origin&&location.protocol==='https:';
const allowPair=!!endpoint&&!localServer&&location.protocol==='https:';
const remote=localServer?'本机共享服务':standby?'自托管服务':'云端';
const back='./'+returnPath(location.hash);
$('#back').href=back;
if('scrollRestoration' in history)history.scrollRestoration='manual';
let session=null,staged=null,ids=[],previous=[],tab='device',working=false,run=0,leaving=false;
const button=(act,text,cls='')=>`<button type="button" class="${cls}" data-act="${act}">${text}</button>`;
const submit=label=>`<button type="submit" class="primary">${label}</button>`;
const secret=(id,label,autocomplete='current-password')=>`<label class="field">${label}
  <input id="${id}" type="password" required spellcheck="false" autocomplete="${autocomplete}" minlength="12" maxlength="256" placeholder="至少 12 个字符"></label>`;
const file=(id,label)=>`<label class="field">${label}<input type="file" id="${id}" accept=".json,application/json" required></label>`;
const check=(id,title,note='',checked=false)=>`<label class="check"><input type="checkbox" id="${id}" ${checked?'checked':''}>
   <span><strong>${title}</strong>${note?'<br>'+note:''}</span></label>`;
const amount=(n,label)=>`<span><b>${Number(n)||0}</b>${label}</span>`;
const accountId=id=>`<div class="login-id"><code id="number">${displayNumber(id)}</code>${button('copy','复制账号')}</div>`;
function feedback(text='',error=false){
  status.textContent=text;status.hidden=!text;status.className=error?'bad':'';
  if(error&&text)status.focus({preventScroll:false});
}
function message(error){
  return error instanceof DOMException?'浏览器未能完成操作。请检查存储空间、权限和网络。':
    error instanceof SyntaxError?'文件格式不正确，原记录未改动。':
    /[\u4e00-\u9fff]/.test(error?.message||'')?error.message:'操作未完成，请检查浏览器存储和网络。';
}
function intro(title,subtitle,badge,c){
  $('#title').textContent=title;$('#badge').textContent=badge;
  $('#subtitle').textContent=subtitle;
  $('#summary').innerHTML=c?`<div class="meter">${amount(c.learned,'已学会')}${amount(c.sessions,'练习和小测')}${amount(c.favs,'收藏')}${amount(c.later,'稍后读')}</div>`:'';
}
function guest(){
  try{return counts(guestSnapshot(localStorage))}
  catch{return null}
}
function sections(prefix,enabled){
  const local=guest();
  if(!local)return '<p class="caution">本机游客记录暂时无法读取。请先导出自己的进度。</p>';
  const note={study:`${local.learned} 个已学会 · ${local.saved} 张收藏卡 · ${local.sessions} 份练习与小测`,
    library:`${local.favs} 个收藏 · ${local.later} 篇稍后读及笔记 · ${local.read} 条已读 · ${local.following} 个关注 · ${local.feeds} 项订阅`,
    settings:`${local.settings} 项设置，包含主题、昼夜时间、导航、布局和模型选型条件`};
  return Object.entries(label).map(([key,value])=>check(prefix+key,value,note[key],enabled&&key==='study')).join('');
}
const selected=prefix=>Object.keys(label).filter(k=>$('#'+prefix+k)?.checked);
const exclude='<p>问答密钥、服务地址、聊天、自选照片及私人计划不会自动合并。游客原件仍留在此浏览器，退出后会恢复游客视图。</p>';
function guidance(){
  return `<section class="box"><h2>${endpoint&&!localServer?'在手机和电脑上接着用':'换浏览器时怎么做'}</h2>
    <ol class="info">
      <li><b>01　先在有进度的浏览器打开</b>创建账号并勾选要带走的游客记录。已有账号可登录后合并。${endpoint?'要自动接续，请勾选「启用'+remote+'同步」，或登录后点「连接'+remote+'」。':''}</li>
      <li><b>02　记好账号和独立口令</b>系统分配随机账号，无需手机号和邮箱。请用密码管理器保存两者。忘记口令无法重置。</li>
      <li><b>03　在另一个浏览器继续</b>${allowPair?'新电脑点「用手机确认登录」，已登录的手机到账号中心扫一扫。若手机还没登录，在已登录的电脑点「手机扫码登录」，扫码后由电脑确认。两边的数字必须相同。':endpoint?'在「登录」选择「'+remote+'」，输入同一编号和口令。请勿再创建第二个账号。':'选「导出加密账号」，把文件带到新浏览器，点「从文件恢复」并输入口令。文件是导出时的副本。'}</li>
    </ol>
    <p class="tint">${localServer?'本服务只供这台电脑的浏览器使用。请一直使用同一条 127.0.0.1 地址。':endpoint?'同步时学习、阅读与偏好会在本机加密。只有登录并启用同步才会传输。':'当前是本机加密账号。此站尚未连接云服务。' + (supported()?'电脑上可以手动授权共用一份加密文件。':'换浏览器时请用加密文件迁移。')}</p>
    <p class="sub">无需创建账号也能继续在<a href="${back}">游客模式</a>使用全部公开功能。</p></section>`;
}
function showLogin(mode=tab){
  staged=null;tab=mode;run++;
  const create=tab==='create',fromFile=tab==='file';
  intro('账号与同步','收藏、学习进度和阅读偏好，和你的账号放在一起。','个人空间 · 游客');
  const options=[['device','登录'],['create','创建账号'],['file','从文件恢复']];
  const tabs=options.map(([id,name])=>`<button type="button" data-tab="${id}" aria-pressed="${tab===id}">${name}</button>`).join('');
  const last=ids.length===1?displayNumber(ids[0]):'';
  surface.innerHTML=`<section class="box">
    ${standby?'<p class="caution">这里是独立自托管站，账号库与原站分开。仅在你信任并核对过的域名使用。可从原站导出的加密文件恢复，连接前先备份。</p>':''}
    ${location.hash==='#steam'&&endpoint===cloudOrigin?'<p class="tint">首次绑定私人游戏库请用本站账号口令登录。已绑定的账号可扫码登录。</p>':''}
    <div class="switch" role="group" aria-label="账号操作">${tabs}</div>
    ${allowPair&&tab==='device'?'<div class="pair-routes"><button type="button" class="pair-scan" data-act="screen">'+icon('pc')+'用手机确认登录<span>在这台电脑显示二维码</span></button><a class="pair-scan" href="./pair.html">'+icon('scan')+'扫一扫登录<span>用这台手机扫描电脑</span></a></div>':''}
    ${endpoint&&!localServer&&!fromFile?'<p class="'+(create?'tint':'sub')+'">'+(create?'另一台设备已有云端账号？点上方「登录」即可接续。':'手动登录请用每日信息差分配的 32 位账号和独立口令，无需邮箱或 Cloudflare 密码。')+'</p>':''}
    <form id="loginForm">
      ${create?'<h2>设置独立口令</h2><p>下一步会生成一个随机账号。请使用长且唯一的口令，不要复用私人计划或其他网站的密码。</p>':
        fromFile?file('fromFile','加密账号文件')+'<p>请选择账号中心导出的 JSON 文件。原有同账号记录将保留，确认前不会写入。</p>':
        `<label class="field">账号<input id="loginId" list="localList" type="text" required maxlength="48" autocomplete="username" spellcheck="false" autocapitalize="none" value="${last}" placeholder="粘贴账号或选择本机记录"></label>
        <datalist id="localList">${ids.map(id=>'<option value="'+displayNumber(id)+'"></option>').join('')}</datalist>
        ${endpoint?`<label class="field">登录方式<select id="method"><option value="cloud">${remote} · 获取最新记录</option><option value="device">仅解锁本机副本</option></select><small>在此浏览器创建但未连接服务时，选择「仅解锁本机副本」。</small></label>`:
        '<p>解锁保存在这个浏览器里的加密账号。第一次换到这里，请选「从文件恢复」。</p>'}` }
      ${secret('pass',create?'新口令':'账号口令',create?'new-password':undefined)}
      ${create?secret('repeat','再次输入','new-password'):''}
      ${submit(create?'生成账号，选择迁移内容':fromFile?'解密并预览':'登录并预览')}
    </form>
    <p class="sub">口令只在本机使用。请勿将口令或备份发到公开留言板。</p>
  </section>${guidance()}`;
}
function preview(){
  const {source,id,summary,record}=staged;
  const creating=source==='create';
  intro(creating?'保存好你的账号':'确认账号资料',creating?'先复制账号并妥善保存。尚未导入这台设备上的游客记录。':'下面是这个账号现有的记录，可以再选择要合并的游客内容。','登录预览',creating?null:summary);
  surface.innerHTML=`<section class="box">
    <h2>${creating?'新账号':'账号编号'}</h2>${accountId(id)}
    <p class="sub">登录需要完整账号和独立口令。账号文件能带走编号和密文，不能替代口令。</p>
    <form id="confirmForm">
      ${record.keepPrevious?'<p class="caution">本机还有同编号的旧副本，新口令无法打开它。确认登录后会单独保留旧密文。可用旧口令在「备份与隐私」里合并未同步的记录。</p>':''}
      <hr class="divider"><h3>合并本机游客记录</h3>
      ${sections('first-',creating)}
      ${exclude}
      <hr class="divider">
      ${creating&&endpoint?check('connectNow','启用'+remote+'同步','本次所选资料与此后登录期间的学习、阅读和偏好将加密同步。',false):
        record.service&&source!=='cloud'?'<p class="tint">本次只解锁本机副本，自动同步已暂停。可在账号中心恢复。</p>':
        record.service?'<p class="tint">该账号已连接'+remote+'，登录后会自动同步账号内的学习、阅读和偏好。选择的游客记录也会合并并加密同步。</p>':
          '<p class="tint">仅在本机加密保存。换设备前请导出加密账号文件。</p>'}
      ${check('trust','在这台设备上保持登录 30 天','默认限本标签页，最长 24 小时。公用设备请勿勾选。')}
      ${creating?'<label class="check"><input required type="checkbox" id="noted"><strong>我已保存账号，知道口令无法找回</strong></label>':''}
      ${submit(creating?'确认创建':'确认登录')}
    </form><div class="actions">${button('cancel','取消')}</div></section>
    <section class="box"><h2>记录怎样合并</h2><ul class="info">
    <li><b>本机与账号分开</b>不勾选的游客资料不会进入账号。登录后新增的资料属于此账号，退出后不会留在游客页面。</li>
    <li><b>保留两边的进度</b>相同答卷只算一次，学会和收藏合并。两端的不同笔记尽量一同保留。同一设置冲突时优先已有账号值。</li>
    <li><b>不要在公共设备保持登录</b>已解锁时，能操作浏览器的人也可以查看内容和导出文件。离开前务必退出。</li>
    </ul></section>`;
}
const dateText=ms=>ms?new Date(ms).toLocaleString('zh-CN',{hour12:false}):'尚未同步';
function statusLine(){
  if(!session||!$('#syncState'))return;
  const s=session.status();
  $('#planNote').textContent=s.plan?'已有加密副本':'尚未备份';
  $('#planActions').hidden=!s.plan;
  $('#planForm .primary').textContent=s.plan?'确认替换副本':'添加密文副本';
  const desc=s.warning||s.cloudError||(!s.local?'正在加密保存…':s.busy?'正在同步…':s.paused?'同步已暂停。改动只保存在本机。':s.service||s.file?
    s.pending?'已在本机保留，等待同步。':'已同步 · '+dateText(s.checked):'已加密保存在本机。换浏览器前请导出账号文件。');
  const line=$('#syncState');line.textContent=desc;line.className=s.warning||s.cloudError?'caution':'tint';
  intro('我的账号','在这里接续学习，迁移收藏，管理账号和本机副本。',s.file?'共用文件 · 已登录':s.service?remote+' · 已登录':'本机加密 · 已登录',s.counts);
}
function pairPanel(s){
  if(!allowPair||!s.service)return '';
  const scan=s.paused?'':'<a class="pair-scan" href="./screen.html">'+icon('scan')+'扫一扫 · 确认新电脑<span>仅给自己的电脑授权</span></a>';
  if(s.paired)return scan+`<div class="pair-note">${icon('phone')} 扫码设备 · ${esc(s.deviceTag)}<br>授权至 ${dateText(s.expires)}。首次确认新电脑时需在本机核验一次口令。管理设备、修改口令或删除账号时，请在原设备上操作。</div>`;
  if(s.paused)return '<p class="sub">恢复同步后可为手机扫码登录或管理扫码设备。</p>';
  return scan+`<section class="pair-launch">
    <button type="button" data-act="pair" class="pair-open"><span class="pair-tile">${icon('qr')}</span>
      <span><strong>手机扫码登录</strong><small>同步这个账号的学习、阅读和偏好</small></span><span aria-hidden="true">›</span></button>
    <div class="pair-bar"><span>仅给自己的设备授权</span>${button('devices','扫码设备')}</div>
  </section>`;
}
async function steamSettings(slot,after=''){
  if(!slot||!session)return;
  const own=++steamVersion;
  const signed=session.status(),wanted=location.hash==='#steam';
  if(!wanted&&!after){
    slot.hidden=false;
    slot.innerHTML='<details><summary>私人游戏库</summary><p>仅已绑定的账号可在线查看，不进入公开快照和个人备份。</p><div class="actions"><a href="#steam">绑定或管理游戏库 →</a></div></details>';
    return;
  }
  slot.hidden=false;
  slot.innerHTML='<h2>私人游戏库</h2><p role="status">正在核对账号…</p>';
  slot.scrollIntoView({block:'center'});
  let content;
  if(!signed.service||signed.paused||signed.file){
    content='<p>请先将账号连接到正式站并恢复同步。只解锁本机副本时不能查看私人游戏库。</p>';
  }else try{
    const state=await session.steamState();
    if(state.bound){
      content=`<p class="tint">${after==='bound'?'绑定成功。文件已经用过，可以从本机移除。':'仅当前账号及其有效授权设备可见。'}</p>
        <p>${state.stamp?'上次更新于 '+esc(dateText(state.stamp)):'首次更新尚未完成。'} 游戏列表单独加密，不写入离线包或账号导出文件。</p>
        <div class="actions"><a class="primary" id="openGames" href="./games.html">打开我的游戏库 →</a></div>
        ${signed.paired?'<p class="sub">管理绑定需使用口令登录的设备。</p>':`<details class="sub"><summary class="danger">停止更新并移除游戏库</summary>
          <p>此操作清除服务端当前游戏库和绑定。要重新启用，需要维护者重新配置并签发新文件。不会删除 Steam 里的游戏。</p>
          <form id="steamOffForm">${secret('steamPass','当前网站口令')}${submit('移除私人游戏库')}</form></details>`}`;
    }else if(signed.paired){
      content='<p>此账号还没有绑定游戏库。首次绑定请在用本站口令登录的设备上完成。</p>';
    }else{
      content=`${after==='off'?'<p class="tint">游戏库已移除，私人更新已停止。</p>':''}
        <p>请先核对要绑定的账号。启用后，登录同一账号的电脑和手机都能查看，包括通过扫码授权的设备。</p>
        <form id="steamBindForm">
          ${file('steamLink','选择专用绑定文件 Steam-Link.json')}
          <p>只选自己保管的文件。请勿上传账号备份或输入 Steam 密钥。</p>
          ${check('steamAgree','绑定到当前账号 · 尾号 '+esc(signed.id.slice(-8)),'一个文件只能成功绑定一次。')}
          ${submit('确认绑定我的游戏库')}
        </form>`;
    }
  }catch{
    content='<p class="caution">暂时无法核对绑定状态，请检查登录和连接。已绑定的设备无需重复选文件。</p><div class="actions">'+button('steam-retry','重新核对')+'</div>';
  }
  if(!slot.isConnected||own!==steamVersion)return;
  slot.innerHTML='<h2>私人游戏库</h2>'+content;
  if(after==='bound')slot.querySelector('#openGames')?.focus({preventScroll:true});
  slot.scrollIntoView({block:'center'});
}
let steamVersion=0;
window.addEventListener('hashchange',()=>{
  if(session&&$('#steam'))void steamSettings($('#steam'));
});
function showAccount(){
  if(!session)return;
  const s=session.status();
  surface.innerHTML=`<div class="stack">
  <section class="box">
    <div class="bar"><h2>账号编号</h2>${button('logout','退出登录')}</div>${accountId(s.id)}
    <p class="sub">${s.trust?'这台设备可保持登录 30 天。':'限本标签页，刷新可继续使用。关闭标签页后需重新登录。'}</p>
    <p id="syncState" role="status"></p>
    ${pairPanel(s)}
    <div class="actions"><a class="primary" href="${back}">继续使用 →</a>${(s.service||s.file)&&!s.paused?button('sync','立即同步'):''}${s.service?button(s.paused?'resume':'pause',s.paused?'恢复同步':'暂停同步'):''}${button('download','导出加密账号')}</div>
    ${!s.service&&supported()?`<details id="linkFile" class="sub" ${s.file?'open':''}><summary>${s.file?'正在共用加密文件':'多浏览器共用加密文件'}</summary>
      <p>先「导出加密账号」，在另一浏览器用同一份文件恢复。两边都在此选择这份文件并允许读写。仅限这个账号。</p>
      <p>登录期间有改动会自动写回，也会检查文件更新。轮流使用，切换前请点「立即同步」。避免两边同时改或用网盘覆盖。另留一份独立备份。</p>
      <p>退出登录或解除关联会停止写入，文件仍在原处。重新登录后需要再次选择文件。</p>
      <div class="actions">${button('link',s.file?'重新授权文件':'选取文件并启用自动同步','primary')}${s.file?button('unlink','解除关联'):''}</div>
    </details>`:''}
    ${!s.service&&!s.file&&endpoint?`<details class="sub" ${localServer?'':'open'}><summary>连接${remote}</summary><p>将本账号已有内容和以后新增的学习、阅读及设置加密同步。这个账号若已在服务端存在，将核对口令后合并。</p>
      <div class="actions">${button('connect','确认连接并同步','primary')}</div></details>`:''}
  </section>
  ${endpoint===cloudOrigin?'<section class="box" hidden id="steam"></section>':''}
  <section class="box"><h2>补充本机游客记录</h2><p>旧浏览器里还有记录时，在那边登录同一账号即可选择合并。</p>
    <form id="mergeForm">${sections('merge-',false)}${exclude}${submit('合并已选内容')}</form></section>
  </div>
  <div class="stack"><section class="box"><h2>备份与隐私</h2>
    <p>加密账号文件需要独立口令才能打开。它保留导出时的进度、收藏、笔记和设置。新浏览器可以从登录页直接恢复。</p>
    <hr class="divider">
    <details><summary>合并同一账号的加密备份</summary>
      <form id="fileForm">${file('accountFile','选择文件')}
        <label class="field">旧文件口令（使用当前口令时留空）<input id="filePass" type="password" autocomplete="off" maxlength="256"></label>
        ${submit('核对账号并合并')}</form>
    </details>
    ${previous.length?`<details><summary>合并改口令前的本机副本 · ${previous.length} 份</summary>
      <p>只在本浏览器保留。请用当时的口令打开。合并后仍保留这份旧密文，删除本机账号副本时一起清理。</p>
      <form id="previousForm"><label class="field">选择旧副本<select id="previous">
        ${previous.map((id,i)=>'<option value="'+esc(id)+'">副本 '+(i+1)+' · '+esc(id.slice(-8))+'</option>').join('')}</select></label>
        ${secret('previousPass','旧口令')}${submit('解锁并合并旧进度')}</form></details>`:''}
    <details><summary>私人计划 · <span id="planNote"></span></summary>
      <p>私人计划继续使用原来的独立口令。这里只保存你手动加入的密文文件，不读取计划原件。需要还原时，下载副本，再到<a href="./plan.html">私人计划</a>导入。</p>
      <div class="actions" id="planActions" hidden>${button('plan-download','下载计划密文')}${button('plan-remove','移除密文','danger')}</div>
      <form id="planForm">${file('planFile','选择计划的加密文件')}${submit(s.plan?'确认替换副本':'添加密文副本')}</form>
    </details>
    ${s.paired?'':`<details><summary>更换账号口令</summary>
      <p>旧备份仍使用原口令。请在修改后重新导出，其他设备需重新登录。</p>
      <form id="rotateForm">${secret('oldPass','当前口令')}${secret('newPass','新口令','new-password')}${secret('againPass','再次输入','new-password')}${submit('确认更换')}</form>
    </details>
    <details><summary class="danger">删除账号或本机副本</summary>
      <p class="caution">请先导出备份。删除云端账号也会移除它绑定的私人游戏库。删除不能撤销，不影响游客记录、独立私人计划或其他设备已有的本地文件。</p>
      <form id="deleteForm">
      ${s.service&&!s.paused?check('deleteOnline','同时删除服务端账号','不勾选时只移除此浏览器的加密副本。'):''}
      <label class="field">输入账号末 8 位以确认<input type="text" id="suffix" autocomplete="off" required maxlength="8"></label>
      ${secret('deletePass','当前口令')}${submit('检查并删除')}</form>
    </details>`}
  </section>
  <section class="box"><h3>同步范围</h3><p>学习记录和推荐、收藏、笔记、关注、公开订阅、已读、导航、主题、昼夜偏好与模型选型条件。</p>
    <p>问答密钥、聊天、服务地址和自选照片只留在当前设备。请勿在笔记、订阅或其他字段中填写密钥或敏感身份资料。</p></section>
  </div>`;
  statusLine();
  void steamSettings($('#steam'));
}

function go(){
  leaving=true;
  location.reload();
}
function requireChoices(prefix){
  const keys=selected(prefix);
  if(!keys.length)throw Error('请至少选择一组要合并的记录。');
  return keys;
}
function resetPreview(){
  staged=null;
  showLogin(tab);
}
async function submitForm(id){
  switch(id){
    case 'loginForm':{
      const password=$('#pass').value;
      if(tab==='create'&&$('#repeat').value!==password)throw Error('两次口令不一致。');
      const source=tab==='device'?$('#method')?.value||'device':tab;
      const number=tab==='device'?accountNumber($('#loginId').value):'';
      const pack=tab==='file'?await readFile($('#fromFile').files[0]):undefined;
      try{staged=await prepare({number,password,source,pack,onRetry:()=>feedback('连接暂时中断，正在重新获取账号记录…')})}
      catch(error){
        if(source==='cloud'&&ids.includes(number)&&[401,402,403,408,429,500,502,503,504,507].includes(error.status))
          throw Error(error.message+' 此浏览器有同号记录，可选择「仅解锁本机副本」。若从未启用同步，请解锁后再连接'+remote+'。');
        throw error;
      }
      feedback();preview();
      const attempt=++run;
      setTimeout(()=>{
        if(attempt===run&&staged&&!working&&!leaving){
          resetPreview();
          feedback('预览已超时，请重新输入口令。',true);
        }
      },600000);
      window.scrollTo(0,0);
      return;
    }
    case 'confirmForm':
      if(!staged)throw Error('请重新登录。');
      await activate(staged,{include:selected('first-'),trust:$('#trust').checked,register:!!$('#connectNow')?.checked});
      staged=null;
      return go();
    case 'mergeForm':
      await session.mergeGuest(requireChoices('merge-'));
      showAccount();
      return '已合并选定的游客记录，原件仍留在这个浏览器。';
    case 'fileForm':
      await session.importFile(await readFile($('#accountFile').files[0]),$('#filePass').value);
      showAccount();
      return '已合并同一账号的加密文件。';
    case 'previousForm':
      await session.recover($('#previous').value,$('#previousPass').value);
      showAccount();return '已合并改口令前的本机进度。';
    case 'steamBindForm':{
      if(!$('#steamAgree').checked)throw Error('请先核对目标账号并勾选确认。');
      const picker=$('#steamLink'),item=picker.files?.[0];
      picker.value='';
      if(!item||item.size>512)throw Error('请选择专用绑定文件 Steam-Link.json。');
      await session.steamBind(await item.text());
      return steamSettings($('#steam'),'bound');
    }
    case 'steamOffForm':{
      if(!confirm('确认停止私人更新并删除已保存的游戏库？原绑定文件无法复用。'))return;
      await session.steamOff($('#steamPass').value);
      return steamSettings($('#steam'),'off');
    }
    case 'planForm':{
      const item=$('#planFile').files[0];
      if(!item||item.size>36000)throw Error('请选择私人计划导出的加密文件。');
      const copy=planCopy(await item.text());
      if(session.status().plan&&!confirm('要用所选密文替换账号内的计划副本吗？请确认已另存旧副本。'))return;
      await session.savePlan(copy);
      showAccount();
      return '已保存计划密文。原计划和独立口令未更改。';
    }
    case 'rotateForm':
      if($('#newPass').value!==$('#againPass').value)throw Error('两次输入的新口令不一致。');
      if(!confirm('更换后其他设备需重新登录。请保留原口令以读取以前导出的备份。'))return;
      await session.changePassword($('#oldPass').value,$('#newPass').value);
      alert('口令已更新。请重新导出加密账号文件。');
      return go();
    case 'deleteForm':{
      if($('#suffix').value.toLowerCase()!==session.status().id.slice(-8))throw Error('账号末 8 位不符。');
      const online=!!$('#deleteOnline')?.checked;
      if(!confirm(online?'确定永久删除服务端账号和本浏览器副本吗？':'确定删除此浏览器中的账号副本吗？请确认已备份。'))return;
      await session.remove($('#deletePass').value,online);
      return go();
    }
  }
}
async function action(name){
  if(name==='cancel'){resetPreview();return}
  if(name==='copy'){
    const number=$('#number');
    try{await navigator.clipboard.writeText(number.textContent);return '账号已复制，请与口令一起妥善保存。'}
    catch{window.getSelection()?.selectAllChildren(number);return '已选中账号，请手动复制。'}
  }
  if(name==='unlock-again'){
    await signOutDevice();return go();
  }
  if(name==='screen'&&allowPair&&!session){
    const {showScreen}=await import('./pair-desktop.js?v=53');
    showScreen(go);return;
  }
  if(!session)return;
  const s=session.status();
  switch(name){
    case 'steam-retry':return steamSettings($('#steam'));
    case 'pair':case 'devices':{
      if(!allowPair||s.paired||s.paused||!s.service)return;
      const {showPairing}=await import('./account-pair-host.js?v=53');
      showPairing(session,name==='devices');return;
    }
    case 'logout':
      if((s.file||s.service&&!s.paused)&&(s.pending||!s.local)){
        try{await session.sync()}catch{
          if(!confirm('还有改动未同步，退出后仅保留在此浏览器的加密副本里。仍要退出吗？'))return;
        }
      }
      await session.logout();
      return go();
    case 'download':
      saveFile('infodiff-account-'+s.id.slice(-8)+'-'+new Date().toISOString().slice(0,10)+'.json',await session.exportFile());
      return '已请求下载加密账号文件。请确认文件已保存，恢复时还需要口令。';
    case 'link':{
      const handle=await chooseFile();
      await session.linkFile(handle);showAccount();
      return '已核对并关联此账号文件。换浏览器前请确认完成同步。';
    }
    case 'unlink':
      if(s.pending&&!confirm('有尚未写入文件的改动。解除关联后只保留在本机，确认继续吗？'))return;
      await session.unlinkFile();showAccount();return '已停止读写文件。';
    case 'pause':case 'resume':
      try{await session.pauseSync(name==='pause')}finally{showAccount()}
      return name==='pause'?'已暂停同步。':'已恢复同步。';
    case 'sync':
      await session.sync();
      if(session.status().pending)await session.sync();
      if(session.status().pending)return '仍有本机改动等待同步，请暂时保留这个页面。';
      return '已核对最新同步版本。';
    case 'connect':
      await session.connect();showAccount();return '已连接'+remote+'。';
    case 'plan-download':
      if(!s.plan)throw Error('没有可下载的计划副本。');
      saveFile('infodiff-private-plan.json',session.readPlan());
      return '已请求下载私人计划密文。';
    case 'plan-remove':
      if(!confirm('要移除账号中的计划副本吗？独立私人计划不会被删除。'))return;
      await session.savePlan('');showAccount();return '已移除计划密文副本。';
  }
}
async function handle(task,form){
  if(working||leaving)return;
  working=true;
  feedback();
  surface.setAttribute('aria-busy','true');
  const locked=[...surface.querySelectorAll('button:not(:disabled)')];
  locked.forEach(b=>{b.disabled=true});
  try{
    const result=await task();
    if(result){feedback(result);status.focus()}
  }catch(error){
    if(error?.name!=='AbortError')feedback(message(error),true);
  }finally{
    for(const el of form?.querySelectorAll('input[type=password]')||[])el.value='';
    locked.forEach(b=>{b.disabled=false});
    surface.removeAttribute('aria-busy');
    working=false;
  }
}
surface.addEventListener('submit',event=>{
  event.preventDefault();
  handle(()=>submitForm(event.target.id),event.target);
});
surface.addEventListener('click',event=>{
  const b=event.target.closest('button');
  if(!b||working||leaving)return;
  if(b.dataset.tab){feedback();showLogin(b.dataset.tab);return}
  if(b.dataset.act)handle(()=>action(b.dataset.act));
});
window.addEventListener('infodiff-account-status',statusLine);
window.addEventListener('pagehide',e=>{
  if(e.persisted){document.body.hidden=true;surface.replaceChildren();staged=null}
});
window.addEventListener('pageshow',e=>{if(e.persisted)go()});
window.addEventListener('storage',e=>{
  if(!session&&!working&&!leaving&&e.key===pulseKey&&e.newValue?.startsWith('in-'))go();
});
async function init(){
  if(window.top!==window.self){
    surface.textContent='请在浏览器中直接打开账号中心。';return;
  }
  if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>{});
  try{
    ids=await localIds();
    session=await startSession();
    if(session){previous=await session.previous();showAccount()}else showLogin(ids.length||endpoint&&!localServer?'device':'create');
  }catch(error){
    surface.innerHTML='<section class="box"><h2>本机账号暂时无法打开</h2><p>请检查浏览器是否允许本站使用本机存储，或退出后用账号口令重新登录。原加密副本会保留。</p><div class="actions">'+button('unlock-again','退出本机登录')+'<a href="'+back+'">返回看板</a></div></section>';
    feedback(message(error),true);
  }
}
init();
