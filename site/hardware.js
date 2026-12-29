import {esc,icon} from './ui.js?v=51';
import {readable,names,channels,metrics,initialMarket,channelsFor,supported,available,marketRow,rank,marketSummary,localDay} from './hardware-core.js?v=51';
import {fetchQuotes,liveAllowed,overlay,ttl} from './hardware-live.js?v=51';
import {emptyBuild,totals,suggest,slots,chosen,draftText,decodeBuild,parseOffer,productURL,maxQty} from './hardware-build.js?v=51';
import {PAGE_SIZE,modes,link,act,top,summary,standings,marketList,rail,compareStrip,comparison,method,detail} from './hardware-view.js?v=51';
import {pickerOptions,picker,buildPage,budgetSummary,pastePart,editPrice,identified} from './hardware-parts.js?v=51';

const filters=()=>({brand:'',socket:'',ddr:'',floor:'',year:'',limit:0,offset:0,priced:false,comparable:false});
const s={mode:'performance',kind:'gpu',metric:'rasterization',market:'channel',query:'',compare:[],route:'',
  focus:'games',sort:'low',span:30,formula:'geometric',draft:emptyBuild(),undo:null,dirty:false,...filters()};
let results=[],market=null,current;
const validated=new WeakSet();
const packets=new Map(),errors=new Set(),checking=new Set();
const priceClock=stamp=>new Date(stamp+28800000).toISOString().slice(11,16);
export function quoteSummary(count,market){
  const total=count.channel+count.zol;
  const parts=['channel','zol'].filter(k=>count[k]).map(k=>channels[k]+' '+count[k]+' 款');
  // JD quotes belong to ZOL rows. They must not increase the model count.
  if(count.jd)parts.push('其中 '+count.jd+' 款有同编号京东价');
  if(market&&!count[market])parts.push('当前渠道未匹配');
  return '已核对 '+total+' 款（'+parts.join('，')+'）';
}
const liveButton=(kind,small=false,offer=null)=>{
  if(!liveAllowed(globalThis.location))return '';
  if(kind==='all')return '<span class="hw-live-note">选择品类后可核价</span>';
  if(!supported(kind))return '';
  const waiting=checking.has(kind),cached=Date.now()-packets.get(kind)?.at<ttl;
  const count=current?.coverage.get(kind),result=count&&(count.channel+count.zol);
  const done=small&&!offer?.checked?'该款沿用快照':result?'已核 '+priceClock(count.at):'';
  const text=waiting?'正在核价':errors.has(kind)?'重试核价':cached&&result?done:small?'核'+names[kind]+'价':'现在核价';
  return act('live',icon('refresh',14)+text,kind,'hw-button hw-live',
    (waiting?'disabled ':'')+(small&&cached&&result&&!offer?.checked?'data-cached-only ':'')+`title="只查询${names[kind]}品类，结果缓存 15 分钟"`);
};
function receipt(){
  if(s.mode==='build'||s.kind==='all'||!liveAllowed(globalThis.location))return '';
  if(errors.has(s.kind))return '<p class="hw-receipt" role="status">本次未取得可核实的报价，保留原有快照。请稍后再试。</p>';
  const info=current.coverage.get(s.kind);
  if(!info)return '';
  return `<p class="hw-receipt" role="status">${priceClock(info.at)} 核查 · ${quoteSummary(info,s.market)}。其余沿用定时快照。缓存 15 分钟，价格日期以来源为准。</p>`;
}

export function route(hash,book){
  const [,tab,key,supplier,axis]=hash.split('/');
  const mode=Object.hasOwn(modes,tab)?tab:'performance';
  const kind=mode==='market'&&(!key||key==='all')?'all':supported(key)?key:'gpu';
  let metric=metrics[kind]?.includes(axis)&&!(mode==='value'&&axis==='rank')?axis:metrics[kind]?.[0]||'';
  if(mode==='value'&&!channelsFor(book,kind,metric).length){
    metric=metrics[kind].find(m=>m!=='rank'&&channelsFor(book,kind,m).length)||metric;
  }
  const choices=kind==='all'?Object.keys(channels):channelsFor(book,kind,mode==='market'?null:metric);
  const market=choices.includes(supplier)?supplier:choices.includes(initialMarket(kind))?initialMarket(kind):choices[0]||initialMarket(kind);
  return {mode,kind,market,metric};
}
function reset(){
  Object.assign(s,filters());
  s.compare=[];
}
function updateRoute(hash,book){
  const next=route(hash,book);
  if(next.mode==='build')Object.assign(next,{kind:s.kind,market:s.market,metric:s.metric});
  if(s.kind!==next.kind||s.metric!==next.metric||s.market!==next.market)reset();
  Object.assign(s,next,{route:hash,offset:0,compare:[]});
}
const selected=()=>s.compare.map(id=>results.find(x=>x.id===id)).filter(Boolean);
export function page(snapshot,query=''){
  if(!validated.has(snapshot)){
    if(!readable(snapshot))throw Error('硬件数据未通过校验');
    validated.add(snapshot);
  }
  current=overlay(snapshot,packets);
  const book=current.book;
  if(s.route!==location.hash)updateRoute(location.hash,book);
  if(s.query!==query)s.offset=0;
  s.query=query;
  const rankMode=['performance','value'].includes(s.mode);
  results=rankMode?rank(book,s):[];
  market=s.mode==='build'?null:marketSummary(book,s.kind,s.market,s.span,localDay(),s.formula);
  const compared=selected();
  s.compare=compared.map(r=>r.id);
  if(rankMode&&s.offset>=results.length)s.offset=0;
  const body=s.mode==='build'?buildPage(book,s,liveButton):s.mode==='market'?
    `<div class="hw-layout"><div class="hw-stack">${summary(book,s,market,false)}${marketList(s,market)}</div>${rail(s,book,null)}</div>`:
    `<div class="hw-layout">${standings(book,s,results)}${rail(s,book,market)}</div>${compareStrip(compared)}`;
  return `<div id="hardware" class="hw">${top(book,s,s.mode==='build'?'':liveButton(s.kind))}${receipt()}${body}
    <dialog class="hw-drawer" aria-labelledby="hw-dialog-title">
      <header><h2 id="hw-dialog-title"></h2>${act('close',icon('close',18),'','hw-round','aria-label="关闭" autofocus')}</header>
      <div class="hw-dialog-body"></div>
      <div class="hw-message" role="status" hidden></div>
    </dialog></div>`;
}

// Lists only live in this JavaScript module. Never send them to the profile,
// a URL, storage sync or a merchant. Exports are initiated by the visitor.
function exportFile(){
  const url=URL.createObjectURL(new Blob([JSON.stringify(s.draft,null,2)+'\n'],{type:'application/json'}));
  const a=document.createElement('a');
  a.href=url;a.download='infodiff-pc-'+localDay()+'.json';a.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function changed(draft,dirty=true){
  s.undo=dirty?s.draft:null;
  s.draft=draft;
  s.dirty=dirty&&Object.keys(draft.parts).length>0;
  document.documentElement.toggleAttribute('data-hardware-draft',s.dirty);
}
function savePart(kind,part){
  const draft=structuredClone(s.draft);
  if(part)draft.parts[kind]=part;else delete draft.parts[kind];
  changed(draft);
}
export function mount({book:snapshot,main,render,notify,search,state}){
  const {book}=current;
  const root=main.querySelector('#hardware');
  const dialog=root.querySelector('dialog'),box=dialog.querySelector('.hw-dialog-body'),msg=dialog.querySelector('.hw-message');
  const field=k=>root.querySelector('[data-hw-field="'+CSS.escape(k)+'"]');
  const line=k=>totals(s.draft,book.items).lines.find(x=>x.kind===k);
  const valid=()=>state.view==='hardware'&&root.isConnected;
  let picked=null,inspect=null,imported=null,typing;
  function alert(text){
    if(dialog.open){msg.textContent=text;msg.hidden=false;}
    else notify(text);
  }
  function present(title,body,wide=false,keep=false){
    const y=keep?box.scrollTop:0;
    msg.hidden=true;
    dialog.querySelector('h2').textContent=title;
    box.innerHTML=body;
    dialog.classList.toggle('is-wide',wide);
    if(!dialog.open)dialog.showModal();
    box.scrollTop=y;
  }
  const close=()=>{if(dialog.open)dialog.close();};
  dialog.addEventListener('click',event=>{
    if(event.target!==dialog)return;
    const r=dialog.getBoundingClientRect();
    if(event.clientX<r.left||event.clientY<r.top||event.clientX>r.right||event.clientY>r.bottom)close();
  });
  function redraw(focus,scroll=false){
    if(!valid())return;
    const y=window.scrollY,active=focus&&root.querySelector(focus);
    const pos=active?.type==='search'?active.selectionStart:null;
    close();render();
    const next=main.querySelector('#hardware'),target=focus&&next?.querySelector(focus);
    if(target){
      target.focus({preventScroll:true});
      if(pos!=null&&target.type==='search')target.setSelectionRange(pos,pos);
    }
    if(scroll)next?.querySelector('#hw-table')?.scrollIntoView({block:'start'});
    else if(y!==window.scrollY)window.scrollTo(0,y);
  }
  function showDetail(r,active='',direct=false,axis=s.metric,keep=false){
    inspect={r,direct,active,axis};
    present('型号与价格',detail(book,s,r,active,direct,axis),false,keep);
  }
  function browse(){
    present('选择'+names[picked.kind],picker(book,s,picked),true,true);
  }
  function changeRoute(kind,market,metric,focus){
    const next=link(s.mode,kind,market,metric);
    const f=route(next,book);
    const target=link(f.mode,f.kind,f.market,f.metric);
    history.replaceState(history.state,'',target);
    updateRoute(target,book);
    search.value=state.query='';
    redraw(focus);
  }
  function changeKind(k){
    if(!supported(k)&&!(k==='all'&&s.mode==='market'))return;
    reset();changeRoute(k,initialMarket(k),metrics[k]?.[0],'[data-hw="kind"][data-key="'+k+'"]');
  }
  function checkPrice(input,blank=false){
    if(blank&&!input.value&&!input.validity.badInput)return null;
    if(!input.reportValidity()||!input.valueAsNumber)return false;
    return input.valueAsNumber;
  }
  function handleInput(event){
    const input=event.target;
    if(event.isComposing||!input.matches('input'))return;
    if(input.type==='range'){
      const chart=input.closest('.hw-chart');
      if(chart){
        const value=chart.querySelectorAll('li')[Number(input.value)]?.textContent;
        if(value){chart.querySelector('output').textContent=value;input.setAttribute('aria-valuetext',value);}
      }
      return;
    }
    const key=input.dataset.hwField;
    if(!['query','term'].includes(key))return;
    clearTimeout(typing);
    typing=setTimeout(()=>{
      if(!valid()||!input.isConnected||document.activeElement!==input&&key==='term')return;
      if(key==='query'){
        state.query=search.value=input.value.trim().slice(0,120);
        s.offset=0;redraw('[data-hw-field="query"]');
      }else if(dialog.open){
        picked.term=input.value;const pos=input.selectionStart;
        picked.count=32;browse();field('term').focus({preventScroll:true});field('term').setSelectionRange(pos,pos);
      }
    },130);
  }
  root.addEventListener('input',handleInput);
  root.addEventListener('compositionend',handleInput);
  root.addEventListener('change',async e=>{
    const input=e.target,key=input.dataset.hwField,v=input.value,focus=key?'[data-hw-field="'+CSS.escape(key)+'"]':'';
    if(input.hasAttribute('data-hw-file')){
      const f=input.files[0];input.value='';
      if(!f)return;
      if(f.size>30000)return alert('清单太大，请使用本页导出的 JSON');
      try{
        const draft=decodeBuild(await f.text(),book.items);
        if(!valid())return;
        imported=draft;
        const lines=totals(draft,book.items).lines;
        present('预览装机清单',`<section class="hw-block"><p>预算 ¥${draft.budget}，共 ${lines.length} 项。确认后替换当前清单，可撤销。</p>
          <ul>${lines.map(l=>`<li>${names[l.kind]} · ${esc(l.row.name)} × ${l.qty} ${l.price?' · 手填 ¥'+l.price:''}${l.url?' · '+esc(new URL(l.url).hostname):''}</li>`).join('')}</ul>
          ${act('accept-import','导入这份清单','','hw-button hw-main')}</section>`);
      }catch{alert('清单格式或型号不符。请检查文件。');}
      return;
    }
    if(!key||['query','term','price'].includes(key))return;
    if(key==='kind')return changeKind(v);
    if(key==='metric')return changeRoute(s.kind,s.market,v,focus);
    if(key==='market')return changeRoute(s.kind,v,s.metric,focus);
    if(key==='detail')return showDetail(inspect.r,v,inspect.direct,inspect.axis);
    if(key==='score-axis'){
      showDetail(inspect.r,inspect.active,inspect.direct,v,true);
      field(key)?.focus({preventScroll:true});
      return;
    }
    if(['pick-market','pick-order','pick-axis','fit'].includes(key)){
      if(key==='fit')picked.fit=input.checked;
      if(key==='pick-market')picked.market=v;
      if(key==='pick-order')picked.by=v;
      if(key==='pick-axis'){picked.axis=v;if(!['score','value'].includes(picked.by))picked.by='score';}
      if(key==='pick-market'&&!metrics[picked.kind].some(m=>m!=='rank'&&channelsFor(book,picked.kind,m).includes(v)))picked.by='cheap';
      picked.count=32;browse();field(key).focus({preventScroll:true});return;
    }
    if(key==='budget'){
      const budget=checkPrice(input);
      if(!budget){input.value=s.draft.budget;return;}
      if(budget!==s.draft.budget)changed({...s.draft,budget});
      // Do not replace a focused button between pointerdown and click.
      const bucket=root.querySelector('.hw-budget');
      if(bucket)bucket.outerHTML=budgetSummary(s,totals(s.draft,book.items));
      return;
    }
    if(key==='focus'){s.focus=v;return;}
    if(key.startsWith('qty-')){
      const k=key.slice(4);
      if(s.draft.parts[k]&&Number.isInteger(+v)&&+v>0&&+v<=maxQty(k))savePart(k,{...s.draft.parts[k],qty:+v});
    }else if(key==='limit'){
      if(!input.reportValidity())return;
      s.limit=+v||0;
    }else if(key==='span')s.span=+v;
    else if(['priced','comparable'].includes(key))s[key]=input.checked;
    else if(['brand','socket','ddr','floor','year','formula','sort'].includes(key))s[key]=v;
    else return;
    s.offset=0;redraw(focus);
  });
  function add(row){
    if(!row||!available(row)||!slots.includes(row.kind))return alert('该报价已失效，请另选');
    const prev=s.draft.parts[row.kind],same=prev&&prev.id===row.id&&prev.market===row.source&&prev.sku===(row.source==='jd'?row.jd.sku:undefined);
    if(same&&!prev.url&&!prev.price)return alert('清单里已有这一项');
    savePart(row.kind,chosen(row,same?prev.qty:1));
    redraw();
    notify((prev?'已更换':'已加入')+names[row.kind]+'，可在模拟装机中撤销');
  }
  const fromId=(id,source)=>marketRow(book.items.find(x=>x.id===id),source);
  root.addEventListener('click',async e=>{
    const button=e.target.closest('button[data-hw]');
    if(!button)return;
    e.stopPropagation();
    const {hw:action,key:id,market:source}=button.dataset;
    const focus=`[data-hw="${action}"][data-key="${CSS.escape(id||'')}"]`;
    msg.hidden=true;
    switch(action){
      case 'close':return close();
      case 'live':{
        if(!liveAllowed(location)||!supported(id)||checking.has(id))return;
        const kind=id;
        const prior=packets.get(kind);
        if(prior&&Date.now()-prior.at<ttl){
          const count=current.coverage.get(kind);
          const n=count?count.channel+count.zol:0;
          const left=Math.max(1,Math.ceil((prior.at+ttl-Date.now())/60000));
          if(s.mode==='build'&&button.hasAttribute('data-cached-only'))return alert('本件未匹配，沿用定时快照。约 '+left+' 分钟后可重查。');
          return alert(n?priceClock(prior.at)+' '+names[kind]+'已核对 '+n+' 款，约 '+left+' 分钟后可重查':'核价未匹配，新数据到达后可重查');
        }
        checking.add(kind);errors.delete(kind);button.disabled=true;button.textContent='正在核价';
        let message;
        try{
          const packet=await fetchQuotes(kind);
          const count=overlay(snapshot,new Map([[kind,packet]])).coverage.get(kind);
          if(!count||!(count.channel+count.zol))throw Error();
          packets.set(kind,packet);
          message=names[kind]+'已核对 '+(count.channel+count.zol)+' 款，未匹配的报价沿用快照';
        }catch{errors.add(kind);message=names[kind]+'核价暂不可用，保留现有快照';}
        finally{checking.delete(kind);}
        if(state.view==='hardware'){
          const active=main.querySelector('#hardware');
          const target=active?.querySelector('button[data-hw="live"][data-key="'+kind+'"]');
          if(target&&active&&!active.querySelector('dialog[open]')&&!active.contains(document.activeElement?.closest('input,textarea,select')||null))render();
          else if(target){target.disabled=false;target.textContent='现在核价';}
          notify(message);
        }
        return;
      }
      case 'method':return present('口径与来源',method(book));
      case 'kind':return changeKind(id);
      case 'reset':{
        reset();search.value=state.query='';redraw(focus);return;
      }
      case 'page':{
        s.offset=Math.max(0,s.offset+(id==='next'?1:-1)*PAGE_SIZE);return redraw(null,true);
      }
      case 'detail':{
        const row=results.find(x=>x.id===id);
        if(row)showDetail(row);return;
      }
      case 'offer':{
        const row=fromId(id,source);
        if(row)showDetail({id,name:row.name,offer:row},'',true);return;
      }
      case 'compare':{
        const index=s.compare.indexOf(id);
        if(index>=0)s.compare.splice(index,1);
        else if(s.compare.length>=3)return alert('最多可对比 3 款，请先移除一款');
        else if(results.some(r=>r.id===id))s.compare.push(id);
        return redraw(focus);
      }
      case 'clear-compare':s.compare=[];return redraw();
      case 'show-compare':return present('并排对比',comparison(s,selected()),true);
      case 'add':return add(fromId(id,source));
      case 'remove':savePart(id,null);return redraw();
      case 'clear':
        return present('清空清单',`<p>删除已选配件和自填价格，保留预算。</p>${act('clear-ok','确认清空','','hw-button hw-main')}`);
      case 'clear-ok':changed({...emptyBuild(),budget:s.draft.budget});return redraw();
      case 'pick':
        picked=pickerOptions(book,id,s.draft.parts[id]?.market||initialMarket(id));browse();return;
      case 'more-parts':picked.count+=32;browse();return;
      case 'edit':return present('修改'+names[id],editPrice(line(id)));
      case 'paste':return present('从链接选件',pastePart());
      case 'identify':{
        const parsed=parseOffer(box.querySelector('[data-hw-paste]').value,book.items);
        const target=box.querySelector('[data-hw-match]');
        target.innerHTML='';
        if(!parsed?.found)return alert('未收录这个商品编号。先手选对应型号，再粘贴链接与价格。');
        target.innerHTML=identified(parsed.found);return;
      }
      case 'recognize':{
        const parsed=parseOffer(box.querySelector('[data-hw-paste]').value,book.items);
        if(!parsed)return alert('未识别到支持的商品页或带 ¥ 的金额');
        const {found,url,quote}=parsed;
        if(found&&found.id!==s.draft.parts[id].id)return alert('链接对应另一个型号，请换件或核对链接');
        if(url)box.querySelector('[data-hw-url]').value=url;
        const amount=quote??(found&&available(found)?found.price:null);
        if(amount)field('price').value=amount;
        return alert(amount?'已填入金额，保存后采用固定单价。请核对商品。':'已识别链接，未查到报价。可在下方填写单价。');
      }
      case 'store':{
        const text=box.querySelector('[data-hw-url]').value.trim(),url=productURL(text);
        const price=checkPrice(field('price'),true);
        if(price===false)return;
        if(text&&!url)return alert('请使用支持的 HTTPS 商品原链接，暂不支持短链接');
        const found=url&&parseOffer(url,book.items)?.found;
        if(found&&found.id!==s.draft.parts[id].id)return alert('商品编号与所选型号不同，请核对后保存');
        const {price:old,url:past,...part}=s.draft.parts[id];
        if(price)part.price=price;
        if(url)part.url=url;
        savePart(id,part);return redraw();
      }
      case 'restore':{
        const {price,url,...part}=s.draft.parts[id];
        savePart(id,part);return redraw();
      }
      case 'undo':{
        if(!s.undo)return;
        const old=s.undo;changed(old);s.undo=null;return redraw();
      }
      case 'suggest':{
        const budget=checkPrice(field('budget'));
        if(!budget)return;
        const b=totals(s.draft,book.items);
        if(b.lines.some(l=>l.accessory&&l.kind==='ssd'))return alert('固态硬盘位选了移动硬盘。请先移除，再为主机试配内置固态硬盘。');
        if(b.lines.some(l=>l.accessory&&!l.quote))return alert('请先核对外设的价格');
        const left=Math.round((budget-b.sum+b.unit)*100)/100;
        const next=suggest(book,left,s.focus);
        if(!next)return alert('预算内没有满足初检的组合，请提高预算或手动选件。');
        next.budget=budget;
        for(const {kind,accessory} of b.lines)if(accessory)next.parts[kind]=s.draft.parts[kind];
        changed(next);redraw();return notify('已试配主机，请查看兼容性初检');
      }
      case 'import':return root.querySelector('[data-hw-file]').click();
      case 'accept-import':if(imported){changed(imported);redraw();}return;
      case 'save':exportFile();document.documentElement.removeAttribute('data-hardware-draft');return;
      case 'copy':{
        const text=draftText(s.draft,book.items);
        try{await navigator.clipboard.writeText(text);notify('已复制配置、报价和购买链接');}
        catch{present('手动复制',`<textarea readonly aria-label="装机清单" rows="12">${esc(text)}</textarea>`);box.querySelector('textarea').select();}
        return;
      }
    }
  });
}
