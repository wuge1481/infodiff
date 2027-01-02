import {esc,icon} from './ui.js?v=55';
import {names,channels,available,marketRow,sourceOf,channelsFor,matchesOffer,metrics,metricInfo,rank} from './hardware-core.js?v=55';
import {slots,essentials,maxQty,totals,externalDrive,missingPart} from './hardware-build.js?v=55';
import {money,fmt,partTitle,priceTag,jump,act,glyph,specs,select,finder,link,addButton,queryLinks} from './hardware-view.js?v=55';

export const presets={games:'游戏优先',work:'多核创作',study:'办公学习'};
export const limitNum=(field,label,v)=>`<label class="hw-number">${label}<input data-hw-field="${field}" type="number" min="0.01" max="999999" inputmode="decimal" step=".01" required value="${v||''}"></label>`;
function slotRow(kind,line,liveButton){
  const p=line;
  const label=externalDrive(p?.row)?'移动硬盘':names[kind],logo=`<span class="hw-slot-name">${glyph(kind,20)}${label}</span>`;
  if(!p)return `<li>${logo}${act('pick',glyph('plus',15)+'选择'+label,kind,'hw-placeholder')}</li>`;
  return `<li class="has-part">
    ${logo}
    <div class="hw-part-name">${act('edit',`<strong>${esc(partTitle(p.row)||'暂缺型号')}</strong>`,kind,'hw-model')}
      <small>${p.price?'手动报价':channels[p.market]}${!p.price&&p.live?.date?' · '+p.live.date:''}${p.row?' · '+specs(p.row,3):''}</small>
      <div class="hw-links">${p.link?jump(p.link,p.url?'自选链接':p.market==='jd'?'京东商品':'报价页'):''}
        ${p.live?act('offer','比价',p.id,'hw-text',`data-market="${p.market}"`):''}${act('edit','修改单价 / 链接',kind,'hw-text')}${p.price?'':liveButton(kind,true,p.live)}</div>
    </div>
    <div class="hw-cost"><b>${money(p.subtotal)}</b>
      ${maxQty(kind)>1?select('qty-'+kind,label+'数量',Array.from({length:maxQty(kind)},(_,i)=>[String(i+1),'× '+(i+1)]),String(p.qty)):
        '<small>× 1</small>'}</div>
    <div class="hw-actions">${act('pick','换件',kind,'hw-text',`aria-label="更换${label}"`)}
    ${act('remove',icon('close',14),kind,'hw-round',`aria-label="移除${label}"`)}</div>
  </li>`;
}
export function budgetSummary(s,b){
  const balance=b.remaining;
  return `<section class="hw-index hw-budget">
    <div class="hw-pair"><h2>${b.unknown||b.missing.length?'已知小计':'预计总价'}</h2><span>已选 ${b.lines.length} 项</span></div>
    <div class="hw-level"><strong>${money(b.sum)}</strong></div>
    <progress value="${Math.min(s.draft.budget,b.sum)}" max="${s.draft.budget}" aria-label="已用预算"></progress>
    <div class="hw-pair"><span>预算 ${money(s.draft.budget)}</span><b class="${balance<0?'is-up':''}">${balance<0?'超出':'剩余'} ${money(Math.abs(balance))}</b></div>
    <div class="hw-pair"><span>主机 ${money(b.unit)}</span><span>外设 ${money(Math.round((b.sum-b.unit)*100)/100)}</span></div>
    <p>${b.unknown?b.unknown+' 项暂缺价格，未计入总价。':''}${b.mixed?'混合报价，税费口径不同。':''}${b.lines.some(l=>l.market==='channel'&&!l.price)?'渠道价未含税。':''}未计运费与装机费。</p>
  </section>`;
}
const notes=(title,rows,style)=>!rows.length?'':`<div class="hw-check-group ${style}"><strong>${title} · ${rows.length}</strong>
  <ul>${rows.map(msg=>`<li>${esc(msg)}</li>`).join('')}</ul></div>`;
export function buildPage(book,s,liveButton=()=> ''){
  const b=totals(s.draft,book.items),disabled=!b.lines.length?'disabled':'',row=kind=>slotRow(kind,b.lines.find(l=>l.kind===kind),liveButton);
  const unitSlot=k=>essentials.includes(k)&&!b.lines.some(l=>l.kind===k&&l.accessory);
  return `<div class="hw-layout hw-building">
    <div class="hw-stack">
      <section class="hw-card hw-presets">
        <div class="hw-pair"><h2>按预算搭配主机</h2>${s.undo?act('undo','撤销上一步','','hw-text'):''}</div>
        <div class="hw-pair hw-custom">${limitNum('budget','预算 ¥',s.draft.budget)}
          ${select('focus','使用场景',Object.entries(presets),s.focus)}
          ${act('suggest','生成配置','','hw-button hw-main')}</div>
        <p>按渠道报价试配，办公学习优先核显。会替换主机并保留外设，支持撤销。也可直接在下方手选。</p>
      </section>
      <section class="hw-card hw-parts"><div class="hw-pair"><h2>主机配件</h2>${act('paste',icon('link',15)+'粘贴商品链接','','hw-text')}</div>
        <ol>${essentials.filter(unitSlot).map(row).join('')}</ol></section>
      <section class="hw-card hw-parts"><h2>显示与外设</h2><ol>${slots.filter(x=>!unitSlot(x)).map(row).join('')}</ol></section>
    </div>
    <aside class="hw-rail">${budgetSummary(s,b)}
      <section class="hw-card hw-save">
        <h2>带走这份清单</h2>
        <div>${act('copy',icon('copy',16)+'复制文本','','hw-button',disabled)}
          ${act('save',glyph('download',16)+'导出','','hw-button',disabled)}
          ${act('import',glyph('upload',16)+'导入','','hw-button')}
          ${act('clear','清空','','hw-quiet',disabled)}</div>
        <input hidden type="file" accept=".json,application/json" data-hw-file>
        <p>仅保留在当前标签页内，刷新或关闭前请导出。导出保留型号、手填价和商品链接，导入后按最新报价重算。</p>
      </section>
      <section class="hw-card hw-checks"><h2>兼容性初检</h2>
        ${notes('需要调整',b.errors,'is-up')}
        ${b.missing.length?`<p>还需选择 ${b.missing.map(missingPart).join('、')}。</p>`:''}
        ${notes('已核对',b.checked,'is-down')}${notes('购买前核实',b.verify,'')}
        <p>仅检查有可靠参数的项目，不能保证整机兼容。</p>
      </section>
    </aside></div>`;
}
export function pickerOptions(book,kind,market){
  const choices=channelsFor(book,kind);
  const initial=choices.includes(market)?market:choices[0];
  return {kind,market:initial,by:'cheap',term:'',fit:true,count:32};
}
export function picker(book,s,p){
  const {kind,market,by,term,fit,count}=p;
  const label=names[kind],channelsHere=channelsFor(book,kind);
  const choices=[['cheap','价格从低到高'],['expensive','价格从高到低'],['value','每百元得分'],['score','指标从优到次']];
  const axes=metrics[kind].filter(k=>k!=='rank'&&channelsFor(book,kind,k).includes(market));
  const metric=axes.includes(p.axis)?p.axis:axes[0]||metrics[kind][0];
  const ranked=rank(book,{kind,metric,market,priced:true}),mapped=new Map();
  for(const r of ranked)for(const q of r.offers)mapped.set(q.id,r);
  const attrs=k=>book.items.find(x=>x.id===s.draft.parts[k]?.id)?.attrs||{};
  const filtered=row=>{
    if(!fit)return true;
    if(externalDrive(row))return false;
    const a=row.attrs,mb=attrs('mb'),cpu=attrs('cpu'),ram=attrs('ram');
    const socket=kind==='cpu'?mb.socket:cpu.socket;
    if(['cpu','mb'].includes(kind)){
      if(socket&&a.socket&&socket!==a.socket)return false;
      if(ram.ddr&&a.ddr&&!a.ddr.includes(ram.ddr))return false;
    }
    if(kind==='ram'&&(a.mobile||a.ddr&&[mb.ddr,cpu.ddr].some(mem=>mem&&!mem.includes(a.ddr))))return false;
    return true;
  };
  const rows=book.items.filter(x=>x.kind===kind).map(x=>marketRow(x,market))
    .filter(x=>x&&available(x)&&matchesOffer(x,term)&&filtered(x));
  const val=x=>(mapped.get(x.id)?.score||0)*100/x.price;
  rows.sort((a,b)=>(by==='value'?val(b)-val(a):by==='score'?(mapped.get(a.id)?.position||Infinity)-(mapped.get(b.id)?.position||Infinity):
    by==='expensive'?b.price-a.price:a.price-b.price)||a.price-b.price||a.id.localeCompare(b.id));
  return `<div class="hw-pick-controls">
    <div class="hw-controls">${finder(term,'搜索'+label+'型号或规格','term')}
      ${select('pick-market','备选件来源',channelsHere.map(k=>[k,channels[k]]),market)}
      ${axes.length?select('pick-axis','选件指标',axes.map(k=>[k,metricInfo[k][0]]),metric):''}
      ${select('pick-order','选件排序',axes.length?choices:choices.slice(0,2),axes.length?by:by==='expensive'?by:'cheap')}</div>
    ${['cpu','mb','ram'].includes(kind)?`<label class="hw-tick"><input type="checkbox" data-hw-field="fit" ${fit?'checked':''}>隐藏已知插槽或内存代际冲突项</label>`:''}
    ${['ssd','hdd'].includes(kind)?`<label class="hw-tick"><input type="checkbox" data-hw-field="fit" ${fit?'checked':''}>隐藏移动硬盘 · 外接存储不计作内置系统盘</label>`:''}
    <p>${rows.length} 款 · ${axes.length?'比较'+metricInfo[metric][0]+'时，缺少指标的型号排在末尾。':'这组商品暂时只能按单价排序。'}${market==='channel'?'渠道价格未含税。':''}</p>
    </div>
    <ol class="hw-candidates">${rows.slice(0,count).map(x=>{
      const r=mapped.get(x.id);
      return `<li><div><strong>${esc(partTitle(x))}</strong>
        <small>${externalDrive(x)?'外接存储 · ':''}${specs(x,6)}</small>
        <div class="hw-links">${jump(sourceOf(x),x.source==='jd'?'京东':'来源')}${r?`<span>${fmt(r.score)} 分 · ${fmt(val(x),2)} 分 / 百元</span>`:''}</div></div>
        <div><b>${money(x.price)}</b>${priceTag(x)}</div>
        ${addButton(x,false,s.draft.parts[kind]?'换用':'选择')}</li>`;
    }).join('')||'<li>没有匹配的近期报价，请换来源或调整筛选。</li>'}</ol>
    ${rows.length>count?act('more-parts','显示更多','','hw-button'):''}
    <p><a href="${link('performance',kind,market,metric)}">查看${label}榜单 ${icon('right',14)}</a></p>`;
}
const pasteBox=()=>`<label class="hw-formitem">粘贴商品分享内容
  <textarea data-hw-paste placeholder="京东、淘宝、天猫、苏宁或本站报价源的商品页，可附 ￥价格" rows="3" maxlength="2500"></textarea></label>`;
export function editPrice(p){
  const {row,kind}=p;
  return `<section class="hw-block">
    <h3>${esc(partTitle(row))}</h3>
    <p>${channels[p.market]}　${money(p.live?.price)}　${p.live?.date||'暂无近期报价'}</p>
    ${row?queryLinks(partTitle(row)):''}
    ${pasteBox()}${act('recognize','识别链接与金额',kind,'hw-button')}
    <label class="hw-formitem">商品链接<input type="url" data-hw-url maxlength="2048" autocomplete="off" placeholder="https://" value="${esc(p.url||'')}"></label>
    ${limitNum('price','手动单价 ¥',p.price).replace(' required','')}
    <p>识别只在本页完成。能匹配本站商品编号时可直接读出报价。其他链接需自行核对价格与型号。分享参数会被移除，空价格跟随定时更新。</p>
    <div class="hw-buttons">${act('store','保存',kind,'hw-button hw-main')}${act('restore','恢复定时报价',kind,'hw-quiet')}</div>
    </section>`;
}
export function pastePart(){
  return `<div class="hw-block">${pasteBox()}
    <p>识别已收录的京东、ZOL 或电脑报价网商品编号。全程在当前标签页处理，不访问粘贴网址。其他商品请先选件，再在清单里修改链接与到手价。</p>
    ${act('identify','匹配商品','','hw-button hw-main')}
    <div data-hw-match></div></div>`;
}
export function identified(row){
  return `<div class="hw-block"><strong>${esc(partTitle(row))}</strong>
    <p>${specs(row)}</p><p>${channels[row.source]}　${money(row.price)} · ${row.date}</p>
    ${addButton(row,false,'确认选用该报价')||'此项没有可用的装机报价'}</div>`;
}
