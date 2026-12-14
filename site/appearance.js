import { icon, esc, prefs } from './ui.js';
import { scenes } from './artwork.js?v=11';
import { vistas } from './cosmos.js?v=11';
import { terrain } from './atlas.js?v=11';

const presets = {
  atlas:['松石山岚','#086454','system','sans',18,'none'],
  orbit:['星际轨道','#7960d8','dark','sans',21,'dots'],
  ink:['宣纸水墨','#943432','light','serif',5,'paper'],
  ocean:['晴空海湾','#096dbe','light','sans',24,'none'],
  sunset:['落日公路','#bc4a21','light','serif',13,'paper'],
  pixel:['像素远征','#6646ae','dark','mono',2,'grid'],
  sakura:['春日花信','#a42e66','light','serif',25,'none'],
  classic:['经典 v10','#4359ee','system','sans',18,'none']
};
const art = {atlas:terrain,...scenes,...vistas};
const modes={system:'跟随系统',light:'浅色',dark:'深色'};
const fonts={sans:'现代黑体',serif:'人文宋体',mono:'等宽数字'};
const patterns={none:'纯色',dots:'星点',grid:'方格',paper:'纸纹'};
const density={compact:'紧凑',normal:'标准',relaxed:'宽松'};
const hex = /^#[0-9a-f]{6}$/i;
const validPhoto = uri=>typeof uri==='string' && /^data:image\/(?:webp|jpeg|png);base64,[a-zA-Z0-9+/=]+$/.test(uri);
function preset(name='atlas') {
  const [,accent,mode,font,round,pattern]=presets[name];
  return {name,accent,mode,font,round,pattern,cover:name==='classic'?'atlas':name,size:100,density:'normal'};
}
function settings(d={},photo=false) {
  const base=preset(Object.hasOwn(presets,d?.name)?d.name:'atlas');
  if(!d || typeof d!=='object') return base;
  if(Object.hasOwn(modes,d.mode)) base.mode=d.mode;
  if(base.name==='classic') return base;
  for (const [key,options] of Object.entries({font:fonts,pattern:patterns,density,cover:art})) {
    if(Object.hasOwn(options,d[key])) base[key]=d[key];
  }
  if(photo && d.cover==='photo') base.cover='photo';
  if(typeof d.accent==='string' && hex.test(d.accent)) base.accent=d.accent;
  if(Number.isInteger(d.size)) base.size=Math.max(90,Math.min(120,d.size));
  if(Number.isInteger(d.round)) base.round=Math.max(0,Math.min(28,d.round));
  return base;
}
function coverURI(k) {
  const svg=art[k].includes('xmlns=')?art[k]:art[k].replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" ');
  return 'url("data:image/svg+xml,'+encodeURIComponent(svg)+'")';
}
function identity() {
  let config;
  try { config=JSON.parse(prefs.get('look')); } catch { /* 兼容旧偏好 */ }
  if(!config) {
    config=preset(prefs.get('edition')==='classic'?'classic':'atlas');
    config.mode=prefs.get('theme')||'system';
  }
  const saved=prefs.get('wallpaper');
  return {value:settings(config,validPhoto(saved)),photo:validPhoto(saved)?saved:''};
}
function initStudio({state,render,theme,notify}) {
  const root=document.documentElement;
  const light=matchMedia('(prefers-color-scheme: dark)');
  const panel=document.getElementById('studio');
  const get=key=>panel.querySelector(key);
  const saved=identity();
  let current=saved.value, photo=saved.photo, draft, draftPhoto;
  const key=document.getElementById('editionBtn');
  key.title='外观与背景';
  key.setAttribute('aria-label',key.title);
  key.innerHTML='<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18c4 0 0-5 3.5-5H18c6 0 3-13-6-13Z"/><g fill="currentColor" stroke="none"><circle cx="7" cy="12" r="1.45"/><circle cx="10" cy="7.8" r="1.45"/><circle cx="15.4" cy="8.4" r="1.45"/></g></svg>';
  function draw(d,uri) {
    const was=state.classic;
    state.classic=d.name==='classic';
    root.dataset.edition=state.classic?'classic':'atlas';
    document.getElementById('editionCss').media=state.classic?'not all':'all';
    const night=d.mode==='system'?light.matches:d.mode==='dark';
    root.dataset.theme=night?'dark':'light';
    root.dataset.skin=d.name;
    root.dataset.cover=d.cover;
    root.dataset.font=d.font;
    root.dataset.density=d.density;
    root.dataset.pattern=d.pattern;
    root.style.setProperty('--custom',d.accent);
    root.style.setProperty('--radius',d.round+'px');
    root.style.setProperty('--scale',d.size+'%');
    root.style.setProperty('--cover-art',d.cover==='photo'&&uri?'url("'+uri+'")':coverURI(d.cover));
    theme();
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
  const swatch=(id)=>`<span class="spaint" style="background-image:${id==='classic'?'linear-gradient(135deg,#b4d4ff,#455aeb)':esc(coverURI(id))}"></span>`;
  const slider=(name,label,min,max,step)=>`<label class="slider">${label}<input type="range" name="${name}" min="${min}" max="${max}" step="${step}"><output></output></label>`;
  function fill() {
    panel.innerHTML=`<div class="shead"><div><small>APPEARANCE</small><h2 id="studioTitle">外观与背景</h2></div>
      <button data-dismiss aria-label="关闭外观面板">${icon('close',21)}</button></div>
      <div class="sbody">
      <div class="sgrid">${Object.entries(presets).map(([k,[name]])=>`<button data-choose="name" value="${k}">${swatch(k)}${name}</button>`).join('')}</div>
      <h3>明暗模式</h3><div class="srow">${choices('mode',modes)}</div>
      <div class="customize">
      <h3>封面插画</h3><div class="sart">${Object.keys(art).map(k=>`<button title="${presets[k][0]}" aria-label="${presets[k][0]}" data-choose="cover" value="${k}">${swatch(k)}</button>`).join('')}</div>
      <div class="sfile"><label>选择本机图片<input aria-label="自选封面" id="photo" type="file" accept="image/jpeg,image/png,image/webp"></label>
        <button data-choose="cover" value="photo">我的封面</button><button data-forget>移除图片</button></div>
      <small id="sinfo" role="status">图片缩小后只保存在当前浏览器。</small>
      <h3>页面底纹</h3><div class="srow">${choices('pattern',patterns)}</div>
      <h3>主色</h3><div class="spalette">${['#086454','#075fa8','#5e4ac8','#b54172','#bc4a21','#67493e','#354248'].map(c=>`<button style="background:${c}" aria-label="主色 ${c}" data-choose="accent" value="${c}"></button>`).join('')}<label>自选<input type="color" name="accent" aria-label="自选主色"></label></div>
      <h3>字体</h3><div class="srow">${choices('font',fonts)}</div>
      <h3>内容密度</h3><div class="srow">${choices('density',density)}</div>
      ${slider('size','字号',90,120,5)}${slider('round','圆角',0,28,1)}
      </div><p class="sclassic">经典版保留 v10 布局。选择其他风格可单独调整字体、底纹和封面。</p>
      </div><div class="sfoot"><button data-choose="name" value="atlas">恢复默认</button><button data-dismiss>取消</button><button class="solid" data-save>保存外观</button></div>`;
  }
  function preview() {
    draw(draft,draftPhoto);
    for(const btn of panel.querySelectorAll('[data-choose]')) btn.setAttribute('aria-pressed',String(draft[btn.dataset.choose]===btn.value));
    get('.customize').hidden=state.classic;
    get('.sclassic').hidden=!state.classic;
    for(const input of panel.querySelectorAll('input[name]')) {
      input.value=draft[input.name];
      if(input.type==='range') input.nextElementSibling.textContent=input.value+(input.name==='size'?'%':'px');
    }
    get('[value=photo]').hidden=get('[data-forget]').hidden=!draftPhoto;
  }
  function open() {
    draft={...current};
    draftPhoto=photo;
    if(!get('.shead')) fill();
    preview();
    get('.sbody').scrollTop=0;
    panel.showModal();
  }
  function cancel() {
    draw(current,photo);
    panel.close();
  }
  key.onclick=document.getElementById('editionText').onclick=open;
  panel.addEventListener('cancel',e=>{e.preventDefault();cancel()});
  panel.onclick=e=>{
    const button=e.target.closest('button');
    if(!button) return;
    const ds=button.dataset;
    if('dismiss' in ds) return cancel();
    if('save' in ds) {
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
    if(ds.choose==='name') draft=preset(button.value);
    else if(ds.choose) draft[ds.choose]=button.value;
    preview();
  };
  panel.oninput=e=>{
    const input=e.target;
    if(!input.name) return;
    draft[input.name]=input.type==='range'?Number(input.value):input.value;
    preview();
  };
  panel.onchange=async e=>{
    if(e.target.id!=='photo') return;
    const file=e.target.files?.[0];
    if(!file) return;
    e.target.value='';
    const msg=get('#sinfo');
    get('[data-save]').disabled=true;
    try {
      if (!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>12*1024*1024) throw new Error();
      const image=await createImageBitmap(file);
      const canvas=document.createElement('canvas');
      const ratio=Math.min(1,1440/image.width,960/image.height);
      canvas.width=Math.max(1,Math.round(image.width*ratio));
      canvas.height=Math.max(1,Math.round(image.height*ratio));
      canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
      image.close();
      if(!panel.open||state.classic) return;
      draftPhoto=canvas.toDataURL('image/webp',.83);
      draft.cover='photo';
      msg.textContent='图片仅存本机，保存外观后生效。';
      preview();
    } catch { msg.textContent='请选择 12 MB 以内可读取的 JPG、PNG 或 WebP 图片。'; }
    finally {get('[data-save]').disabled=false}
  };
  light.addEventListener('change',()=>panel.open?preview():draw(current,photo));
  document.getElementById('themeBtn').onclick=()=>{
    current.mode=root.dataset.theme==='dark'?'light':'dark';
    draw(current,photo);
    save();
  };
  draw(current,photo);
}

export { initStudio, settings, preset };
