import { icon, prefs } from './ui.js?v=34';
import { defaults, readSchedule, nightAt, validSchedule, nextMinute } from './daylight.js?v=34';
import { scenes, sceneArt } from './artwork.js?v=34';
import { vistas, vistaArt } from './cosmos.js?v=34';
import { atlasArt } from './atlas.js?v=34';
import { collections, illustration, seasons, seasonFor, seasonArt, activity } from './scenes.js?v=34';

const presets = {
  atlas:['松石山岚','#086454','system','sans',18,'none'],
  orbit:['星际轨道','#7960d8','dark','sans',21,'dots'],
  ink:['宣纸水墨','#943432','light','serif',5,'paper'],
  ocean:['晴空海湾','#096dbe','light','sans',24,'none'],
  sunset:['落日公路','#bc4a21','light','serif',13,'paper'],
  pixel:['像素远征','#6646ae','dark','mono',2,'grid'],
  sakura:['春日花信','#a42e66','light','serif',25,'none'],
  ...collections,
  classic:['经典 v10','#4359ee','system','sans',18,'none']
};
const art = {atlas:true,...scenes,...vistas,...collections};
const modes={system:'跟随系统',light:'浅色',dark:'深色'};
const fonts={sans:'现代黑体',serif:'人文宋体',mono:'等宽数字'};
const patterns={none:'纯色',dots:'星点',grid:'方格',paper:'纸纹'};
const density={compact:'紧凑',normal:'标准',relaxed:'宽松'};
const hex = /^#[0-9a-f]{6}$/i;
const validPhoto = uri=>typeof uri==='string' && /^data:image\/(?:webp|jpeg|png);base64,[a-zA-Z0-9+/=]+$/.test(uri);
function preset(name='atlas') {
  const [,accent,mode,font,round,pattern]=presets[name];
  return {...defaults,season:'off',seasonMotion:true,eco:false,name,accent,mode,font,round,pattern,cover:name==='classic'?'atlas':name,size:100,density:'normal'};
}
function settings(d={},photo=false) {
  const base=preset(typeof d?.name==='string' && Object.hasOwn(presets,d.name)?d.name:'atlas');
  if(!d || typeof d!=='object') return base;
  Object.assign(base,readSchedule(d));
  if(typeof d.mode==='string' && Object.hasOwn(modes,d.mode)) base.mode=d.mode;
  base.eco=d.eco===true;
  base.seasonMotion=d.seasonMotion!==false;
  if(typeof d.season==='string' && Object.hasOwn(seasons,d.season)) base.season=d.season;
  if(base.name==='classic') return base;
  for (const [key,options] of Object.entries({font:fonts,pattern:patterns,density,cover:art})) {
    if(typeof d[key]==='string' && Object.hasOwn(options,d[key])) base[key]=d[key];
  }
  if(photo && d.cover==='photo') base.cover='photo';
  if(typeof d.accent==='string' && hex.test(d.accent)) base.accent=d.accent;
  if(Number.isInteger(d.size)) base.size=Math.max(90,Math.min(120,d.size));
  if(Number.isInteger(d.round)) base.round=Math.max(0,Math.min(28,d.round));
  return base;
}

// 分享文件只携带排版、色彩和内置插画。导入不改变设备的定时、节能与动态偏好。
const shareKeys=['name','accent','font','round','pattern','cover','size','density','season'];
function exportLook(d) {
  const clean=settings(d,false);
  const look=Object.fromEntries(shareKeys.map(k=>[k,clean[k]]));
  return JSON.stringify({format:'infodiff-theme',version:1,look},null,2);
}
function importLook(text,local=preset()) {
  if(typeof text!=='string'||text.length>8192) throw new Error('文件过大');
  const pack=JSON.parse(text);
  if(!pack||pack.format!=='infodiff-theme'||pack.version!==1||Object.keys(pack).length!==3) throw new Error('文件格式不符');
  const {look}=pack;
  const clean=settings(look,false);
  if(!look||Object.keys(look).length!==shareKeys.length||shareKeys.some(k=>look[k]!==clean[k])) throw new Error('外观参数有误');
  const {scheduled,dayStart,nightStart,motion,mode,eco,seasonMotion}=settings(local);
  return {...clean,scheduled,dayStart,nightStart,motion,mode,eco,seasonMotion};
}
const asImage=svg=>'url("data:image/svg+xml,'+encodeURIComponent(svg)+'")';
const seasonCache=new Map();
function seasonalURI(season,night,motion) {
  if(season==='off') return 'none';
  const key=[season,night,motion].join('/');
  if(!seasonCache.has(key)) seasonCache.set(key,asImage(seasonArt(season,night,motion)));
  return seasonCache.get(key);
}
const sceneCache=new Map();
function coverURI(k,night=false,motion=false) {
  const key=[k,night,motion].join('/');
  if(!sceneCache.has(key)) {
    const svg=k==='atlas'?atlasArt(night,motion):Object.hasOwn(scenes,k)?
      sceneArt(k,night,motion):Object.hasOwn(vistas,k)?vistaArt(k,night,motion):illustration(k,night,motion);
    sceneCache.set(key,asImage(svg));
  }
  return sceneCache.get(key);
}
function identity() {
  let config;
  try { config=JSON.parse(prefs.get('look')); } catch { /* 兼容旧偏好 */ }
  if(!config) {
    config=preset(prefs.get('edition')==='classic'?'classic':'atlas');
    config.mode=prefs.get('theme')||'system';
    if(prefs.get('theme') || config.name==='classic') config.scheduled=false;
  }
  const saved=prefs.get('wallpaper');
  return {value:settings(config,validPhoto(saved)),photo:validPhoto(saved)?saved:''};
}
function initStudio({state,render,theme,notify}) {
  const root=document.documentElement;
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const light=matchMedia('(prefers-color-scheme: dark)');
  const panel=document.getElementById('studio');
  const get=key=>panel.querySelector(key);
  const saved=identity();
  let current=saved.value, photo=saved.photo, draft, draftPhoto;
  const key=document.getElementById('editionBtn');
  key.title='外观与背景';
  key.setAttribute('aria-label',key.title);
  key.innerHTML='<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18c4 0 0-5 3.5-5H18c6 0 3-13-6-13Z"/><g fill="currentColor" stroke="none"><circle cx="7" cy="12" r="1.45"/><circle cx="10" cy="7.8" r="1.45"/><circle cx="15.4" cy="8.4" r="1.45"/></g></svg>';
  let boundary, busy=false, generation=0;
  function wake() {
    const d=panel.open?draft:current;
    if(document.hidden) return;
    const night=nightAt(d,light.matches);
    if((root.dataset.theme==='dark')!==night || root.dataset.season!==seasonFor(d)) {
      if(panel.open) preview();
      else draw(current,photo);
    } else arm(d);
  }
  function arm(d) {
    clearTimeout(boundary);
    if(document.hidden) return;
    if(d.scheduled) boundary=setTimeout(wake,nextMinute());
    else if(d.season==='auto' && d.name!=='classic') {
      const now=new Date();
      boundary=setTimeout(wake,new Date(now.getFullYear(),now.getMonth(),now.getDate()+1)-now);
    }
  }
  function draw(d,uri) {
    const was=state.classic;
    state.classic=d.name==='classic';
    root.dataset.edition=state.classic?'classic':'atlas';
    document.getElementById('editionCss').media=state.classic?'not all':'all';
    const night=nightAt(d,light.matches);
    const season=seasonFor(d);
    const {motion,seasonal}=activity(d,reduce.matches,document.hidden);
    root.dataset.eco=d.eco || d.name==='eink'?'on':'off';
    root.dataset.season=season;
    root.dataset.seasonMotion=seasonal?'on':'off';
    root.style.setProperty('--season-art',seasonalURI(season,night,seasonal));
    root.dataset.motion=motion?'on':'off';
    root.dataset.theme=night?'dark':'light';
    root.dataset.skin=d.name;
    root.dataset.cover=d.cover;
    root.dataset.font=d.font;
    root.dataset.density=d.density;
    root.dataset.pattern=d.pattern;
    root.style.setProperty('--custom',d.accent);
    root.style.setProperty('--radius',d.round+'px');
    root.style.setProperty('--scale',d.size+'%');
    const background=d.cover==='photo'&&uri?'url("'+uri+'")':coverURI(d.cover,night,motion);
    root.style.setProperty('--cover-art',background);
    arm(d);
    theme();
    const toggle=document.getElementById('themeBtn');
    toggle.title=(night?'切换为白天':'切换为夜间')+(d.scheduled?'并关闭定时切换':'');
    toggle.setAttribute('aria-label',toggle.title);
    if(was!==state.classic && document.querySelector('main h1')) render();
    document.getElementById('editionText').textContent='外观与背景';
  }
  function save() {
    const ok=prefs.set('look',JSON.stringify(current));
    prefs.set('edition',current.name==='classic'?'classic':'atlas');
    prefs.set('theme',current.mode==='system'?'':current.mode);
    return ok;
  }
  const choices=(k,dict)=>Object.entries(dict).map(([id,label])=>`<button data-choose="${k}" value="${id}">${label}</button>`).join('');
  const swatch=id=>`<span class="spaint" data-paint="${id}"></span>`;
  const slider=(name,label,min,max,step)=>`<label class="slider">${label}<input type="range" name="${name}" min="${min}" max="${max}" step="${step}"><output></output></label>`;

  function fill() {
    panel.innerHTML=`<div class="shead"><div><small>APPEARANCE</small><h2 id="studioTitle">外观与背景</h2></div>
      <button data-dismiss aria-label="关闭外观面板">${icon('close',21)}</button></div>
      <div class="smini"><div><b id="slabel"></b><small id="ssub"></small></div></div>
      <nav class="sjump" aria-label="外观选项">
        <button data-goto="slooks">风格</button><button data-goto="sclock">昼夜与四季</button>
        <button data-goto="sdesign">自定义</button><button data-goto="sshare">分享</button>
      </nav>
      <div class="sbody">
        <h3 id="slooks" tabindex="-1">风格选集 <small>选择预览，保存后生效</small></h3>
        <div class="sgrid">${Object.entries(presets).map(([k,[name]])=>`<button data-choose="name" value="${k}">${swatch(k)}<span>${name}</span></button>`).join('')}</div>
        <h3 id="sclock" tabindex="-1">昼夜与四季</h3>
        <section class="sday" aria-label="昼夜与动态">
          <label class="sswitch">
            <span>按时间切换<small id="phase"></small></span>
            <input name="scheduled" type="checkbox" role="switch" aria-label="按时间切换" aria-controls="stimes">
          </label>
          <div id="stimes">
            <div class="shours">
              <label>${icon('sun',17)}白天<input name="dayStart" type="time" required aria-label="白天开始时间"></label>
              <label>${icon('moon',17)}夜间<input name="nightStart" type="time" required aria-label="夜间开始时间"></label>
            </div>
            <small id="stimeError" role="alert" hidden>请设置两个不同的有效时间。</small>
          </div>
          <div class="srow" id="smodes">${choices('mode',modes)}</div>
          <div id="sactivity">
            <label class="sswitch" id="smovement"><span>动态插画<small id="motionNote"></small></span>
              <input name="motion" type="checkbox" role="switch" aria-label="动态插画" aria-describedby="motionNote">
            </label>
            <fieldset class="sseasons"><legend>季节装饰</legend>
              <div class="srow">${choices('season',seasons)}</div>
              <small id="seasonNote"></small>
            </fieldset>
            <label class="sswitch" id="sweather"><span>动态季节<small>可单独保留静态花瓣、萤火、红叶或雪花</small></span>
              <input name="seasonMotion" type="checkbox" role="switch" aria-label="动态季节">
            </label>
          </div>
          <label class="sswitch" id="seco"><span>低功耗<small id="ecoNote"></small></span>
            <input name="eco" type="checkbox" role="switch" aria-label="低功耗" aria-describedby="ecoNote">
          </label>
        </section>
        <h3 id="sdesign" tabindex="-1">自定义</h3>
        <div class="customize">
          <h4>封面插画</h4>
          <div class="sart">${Object.keys(art).map(k=>`<button title="${presets[k][0]}" aria-label="${presets[k][0]}" data-choose="cover" value="${k}">${swatch(k)}</button>`).join('')}</div>
          <div class="sfile"><label>选择本机图片<input aria-label="自选封面" id="photo" type="file" accept="image/jpeg,image/png,image/webp"></label>
            <button data-choose="cover" value="photo">我的封面</button><button data-forget>移除图片</button></div>
          <small id="sinfo" role="status">图片缩小后只保存在当前浏览器。</small>
          <h4>页面底纹</h4><div class="srow">${choices('pattern',patterns)}</div>
          <h4>主色</h4><div class="spalette">${['#086454','#075fa8','#5e4ac8','#b54172','#bc4a21','#67493e','#354248'].map(c=>`<button style="background:${c}" aria-label="主色 ${c}" data-choose="accent" value="${c}"></button>`).join('')}<label>自选<input type="color" name="accent" aria-label="自选主色"></label></div>
          <h4>字体</h4><div class="srow">${choices('font',fonts)}</div>
          <h4>内容密度</h4><div class="srow">${choices('density',density)}</div>
          ${slider('size','字号',90,120,5)}${slider('round','圆角',0,28,1)}
        </div>
        <p class="sclassic">经典版保留 v10 布局。选择其他风格可调整字体、底纹、四季和封面。</p>
        <h3 id="sshare" tabindex="-1">分享外观</h3>
        <p class="ssharecopy">导出当前预览的配色、内置插画、季节与排版。不会分享本机照片、时间设置或其他资料。</p>
        <div class="sfile">
          <button data-download>导出主题</button>
          <label>导入预览<input type="file" id="importTheme" aria-label="导入主题文件" accept=".json,application/json"></label>
        </div>
        <small id="sresult" role="status"></small>
        <a class="sdesk" href="#desk" data-workspace>结束预览并打开自由工作台 ${icon('arrow',15)}</a>
      </div><div class="sfoot"><button data-defaults>恢复默认</button><button data-dismiss>取消</button><button class="solid" data-save>保存外观</button></div>`;
  }
  function preview() {
    draw(draft,draftPhoto);
    const night=root.dataset.theme==='dark';
    const valid=validSchedule(draft);
    get('#phase').textContent=(night?'当前夜间':'当前白天')+(draft.scheduled?' · 设备当地时间':'');
    get('#smodes').hidden=draft.scheduled;
    get('#stimes').hidden=!draft.scheduled;
    get('#stimeError').hidden=!draft.scheduled||valid;
    get('[data-save]').disabled=busy || (draft.scheduled&&!valid);

    const eink=draft.name==='eink';
    const pause=eink?'电子墨水模式保持静态':draft.eco?'低功耗已暂停动效':reduce.matches?'系统已要求减少动态效果，动画已暂停':'';
    const note=pause || (draft.cover==='photo'?'自选照片保持静态':draft.cover==='eink'?'电子墨水插画保持静态':'');
    get('#slabel').textContent=presets[draft.name][0];
    const season=root.dataset.season;
    const seasonLabel=season==='off'?'':seasons[season]+'季';
    get('#ssub').textContent=[night?'夜间':'白天',seasonLabel,pause?'静态':''].filter(Boolean).join(' · ');
    get('#sactivity').hidden=state.classic;
    get('#motionNote').textContent=note;
    get('[name=motion]').disabled=!!note;
    get('#sweather').hidden=season==='off';
    get('[name=seasonMotion]').disabled=!!pause;
    get('#seasonNote').textContent=draft.season==='auto'?'自动模式以设备月份为准，3、6、9、12 月分别入春、夏、秋、冬。':
      ({off:'按设备月份自动切换，或手动选择喜欢的季节。',spring:'春 · 风吹花瓣',summer:'夏 · 萤火微光',autumn:'秋 · 落叶随风',winter:'冬 · 飞雪轻盈'})[season];
    get('#ecoNote').textContent=eink?'电子墨水风格自动暂停动效和模糊效果。':'暂停插画和季节动画，关闭模糊、过渡和滚动动画。';
    get('[name=eco]').disabled=eink;
    get('[data-download]').disabled=busy;
    for(const item of panel.querySelectorAll('[data-paint]')) {
      const k=item.dataset.paint;
      if(item.dataset.preview===root.dataset.theme) continue;
      item.dataset.preview=root.dataset.theme;
      item.style.backgroundImage=k==='classic'?'linear-gradient(135deg,#b4d4ff,#455aeb)':coverURI(k,night,false);
    }
    for(const btn of panel.querySelectorAll('[data-choose]')) btn.setAttribute('aria-pressed',String(draft[btn.dataset.choose]===btn.value));
    get('.customize').hidden=state.classic;
    get('.sclassic').hidden=!state.classic;
    for(const input of panel.querySelectorAll('input[name]')) {
      if(input.type==='checkbox') input.checked=input.name==='eco'&&eink?true:draft[input.name];
      else if(input.value!==String(draft[input.name])) input.value=draft[input.name];
      if(input.type==='range') input.nextElementSibling.textContent=input.value+(input.name==='size'?'%':'px');
    }
    get('[value=photo]').hidden=get('[data-forget]').hidden=!draftPhoto;
  }
  function open() {
    draft={...current};
    draftPhoto=photo;
    if(!get('.shead')) fill();
    get('#sresult').textContent='';
    get('#sinfo').textContent='图片缩小后只保存在当前浏览器。';
    preview();
    panel.showModal();
    get('.sbody').scrollTop=0;
  }
  function cancel() {
    generation++; busy=false;
    draw(current,photo);
    panel.close();
  }
  key.onclick=document.getElementById('editionText').onclick=open;
  panel.addEventListener('cancel',e=>{e.preventDefault();cancel()});
  panel.onclick=e=>{
    if(e.target.closest('[data-workspace]')) return cancel();
    const button=e.target.closest('button');
    if(!button) return;
    const ds=button.dataset;
    if(ds.goto) {
      const section=get('#'+ds.goto);
      section.focus({preventScroll:true});
      section.scrollIntoView({block:'start'});
      return;
    }
    if('download' in ds) {
      const url=URL.createObjectURL(new Blob([exportLook(draft)],{type:'application/json'}));
      const link=document.createElement('a');
      link.href=url;
      link.download='infodiff-'+draft.name+'.json';
      panel.append(link);
      link.click();
      link.remove();
      setTimeout(()=>URL.revokeObjectURL(url),30000);
      get('#sresult').textContent=draft.cover==='photo'?'自选照片只留在本机。导出文件将使用内置插画。':'已生成主题文件，可通过社区分享。';
      return;
    }
    if('dismiss' in ds) return cancel();
    if('save' in ds) {
      if(!validSchedule(draft)) Object.assign(draft,readSchedule(draft));
      current=draft;
      const photoOk=draftPhoto===photo || prefs.set('wallpaper',draftPhoto);
      photo=draftPhoto;
      const ok=save();
      panel.close();
      notify(ok&&photoOk?'外观已保存':'本机存储不足，部分设置仅本次生效');
      return;
    }
    if('forget' in ds) {
      draftPhoto='';
      if(draft.cover==='photo') draft.cover=draft.name;
    }
    if('defaults' in ds) {draft=preset();get('#sresult').textContent='';}
    if(ds.choose==='name') {
      const {scheduled,dayStart,nightStart,motion,mode,season,seasonMotion,eco}=draft;
      draft={...preset(button.value),scheduled,dayStart,nightStart,motion,mode,season,seasonMotion,eco};
    }
    else if(ds.choose) draft[ds.choose]=button.value;
    preview();
  };
  panel.oninput=e=>{
    const input=e.target;
    if(!input.name) return;
    draft[input.name]=input.type==='range'?Number(input.value):input.type==='checkbox'?input.checked:input.value;
    preview();
  };
  panel.onchange=async e=>{
    const importing=e.target.id==='importTheme';
    if(!importing && e.target.id!=='photo') return;
    const file=e.target.files?.[0];
    if(!file) return;
    e.target.value='';
    const msg=get(importing?'#sresult':'#sinfo');
    const id=++generation;
    busy=true;
    get('[data-save]').disabled=true;
    try {
      if(importing) {
        if(file.size>8192) throw new Error();
        const text=await file.text();
        if(!panel.open||id!==generation) return;
        draft=importLook(text,draft);
        msg.textContent='已预览「'+presets[draft.name][0]+'」，保存后生效。';
        return;
      }
      if (!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>12*1024*1024) throw new Error();
      const image=await createImageBitmap(file);
      const canvas=document.createElement('canvas');
      const ratio=Math.min(1,1440/image.width,960/image.height);
      canvas.width=Math.max(1,Math.round(image.width*ratio));
      canvas.height=Math.max(1,Math.round(image.height*ratio));
      canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
      image.close();
      if(!panel.open||state.classic||id!==generation) return;
      draftPhoto=canvas.toDataURL('image/webp',.83);
      draft.cover='photo';
      msg.textContent='图片仅存本机，保存外观后生效。';
      preview();
    } catch {
      if(panel.open && id===generation) msg.textContent=importing?'无法读取主题。请选择 8 KB 以内由本站导出的 JSON 文件。':'请选择 12 MB 以内可读取的 JPG、PNG 或 WebP 图片。';
    } finally {
      if(id===generation) {busy=false;if(panel.open) preview();}
    }
  };
  const refresh=()=>panel.open?preview():draw(current,photo);
  light.addEventListener('change',refresh);
  reduce.addEventListener('change',refresh);
  document.addEventListener('visibilitychange',refresh);
  window.addEventListener('pageshow',wake);
  window.addEventListener('focus',wake);
  document.getElementById('themeBtn').onclick=()=>{
    if(current.scheduled) notify('已改为手动明暗，可在外观设置中恢复定时切换');
    current.scheduled=false;
    current.mode=root.dataset.theme==='dark'?'light':'dark';
    draw(current,photo);
    save();
  };
  draw(current,photo);
}

export { initStudio, settings, preset, importLook, exportLook };
