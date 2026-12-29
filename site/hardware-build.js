import {available,channels,localDay,marketRow,names,sourceOf} from './hardware-core.js?v=51';

export const slots=['cpu','mb','gpu','ram','ssd','hdd','cooler','psu','case','monitor','mouse','keyboard','headset','pad'];
// An external drive may be budgeted as an accessory, but cannot fill the
// ordinary desktop's internal boot-drive requirement.
const drive=k=>k==='hdd'||k==='ssd';
export const externalDrive=row=>drive(row?.kind)&&
  /原装移动|移动(?:式)?(?:机械|固态)?(?:硬盘|存储|SSD|HDD)|外置|外接|便携(?:式)?(?:硬盘|固态|存储)|\b(?:EXTERNAL|PORTABLE)\b/i.test(row.name||'');
export const missingPart=k=>k==='ssd'?'内置系统盘（固态或机械）':names[k];
export const required=['cpu','mb','ram','ssd','cooler','psu','case'];
export const essentials=slots.slice(0,9);
export const maxQty=k=>['ram','ssd','hdd','monitor'].includes(k)?4:1;
export const emptyBuild=()=>({version:1,budget:10000,parts:{}});
const number=(v,max)=>typeof v==='number'&&Number.isFinite(v)&&v>0&&v<=max;
const money=v=>number(v,999999)&&Math.abs(v*100-Math.round(v*100))<1e-6;
const invalid=()=>Error('请使用本页导出的装机清单，并检查价格、数量或商品链接。');
// Never fetch pasted URLs. Rebuild only canonical public product addresses
// and discard referral parameters, account state, fragments and short links.
export function productURL(input){
  if(typeof input!=='string'||input.length>2048||/[\u0000-\u0020\\]/.test(input))return '';
  let url;
  try{url=new URL(input);}catch{return '';}
  if(url.protocol!=='https:'||url.username||url.password||url.port)return '';
  const {hostname:h,pathname:p}=url;
  const product=p.match(/^\/(?:product\/)?([a-zA-Z0-9_-]{6,64})\.html$/)?.[1];
  if(h==='item.jd.com'&&product&&(/^\/product\//.test(p)||/^[1-9]\d{5,14}$/.test(product)))return url.origin+p;
  const mobile=h==='item.m.jd.com'&&p.match(/^\/product\/([1-9]\d{5,14})\.html$/);
  if(mobile)return 'https://item.jd.com/'+mobile[1]+'.html';
  const id=url.searchParams.get('id');
  if(['item.taobao.com','detail.tmall.com'].includes(h)&&p==='/item.htm'&&/^[1-9]\d{5,17}$/.test(id))
    return url.origin+p+'?id='+id;
  if(h==='product.suning.com'&&/^\/\d{5,14}\/\d{5,18}\.html$/.test(p))return url.origin+p;
  if(h==='diannaobaojia.com'&&/^\/p\/[a-z]+-[a-f\d]{10}\.html$/.test(p))return url.origin+p;
  if(h==='detail.zol.com.cn'&&/^\/[a-zA-Z_]+\/index\d{4,9}\.shtml$/.test(p))return url.origin+p;
  return '';
}
export function parseOffer(text,items=[]){
  const raw=String(text).trim();
  if(!raw||raw.length>2500)return null;
  const href=raw.match(/https:\/\/[a-zA-Z0-9._?&/%=#~+-]+/)?.[0];
  const url=productURL(href);
  if(href&&!url)return null;
  const p=raw.replace(href||'','').match(/(?:[¥￥]|(?:实付|报价|到手价|折后|售价)\s*[:：]?\s*)\s*([\d,]+(?:\.\d{1,2})?)(?![\d.万])/);
  const quote=Number(p?.[1]?.replaceAll(',',''));
  const found=url?items.flatMap(item=>[item,marketRow(item,'jd')]).find(row=>row&&sourceOf(row)===url):null;
  return url||money(quote)?{url,quote:money(quote)?quote:null,found}:null;
}
export function decodeBuild(value,items){
  if(typeof value!=='string'||value.length>30000)throw invalid();
  const obj=JSON.parse(value);
  if(!obj||obj.version!==1||!money(obj.budget)||!obj.parts||typeof obj.parts!=='object'||Array.isArray(obj.parts)||
    Object.keys(obj).some(k=>!['version','budget','parts'].includes(k)))throw invalid();
  const result=emptyBuild();
  result.budget=obj.budget;
  const byId=new Map(items.map(x=>[x.id,x]));
  for(const [k,p] of Object.entries(obj.parts)){
    if(!slots.includes(k)||!p||typeof p!=='object'||Object.keys(p).some(n=>!['id','market','qty','price','url','sku'].includes(n))||
      byId.get(p.id)?.kind!==k||!Object.hasOwn(channels,p.market)||!Number.isInteger(p.qty)||!number(p.qty,maxQty(k))||
      p.price!==undefined&&!money(p.price)||p.url!==undefined&&(!p.url||productURL(p.url)!==p.url)||
      p.market==='jd'&&!/^[1-9]\d{5,14}$/.test(p.sku)||p.market!=='jd'&&(p.sku||byId.get(p.id).source!==p.market))throw invalid();
    if(p.url){
      const linked=parseOffer(p.url,items)?.found;
      if(linked&&linked.id!==p.id)throw invalid();
    }
    const part={id:p.id,market:p.market,qty:p.qty};
    if(p.market==='jd')part.sku=p.sku;
    if(p.price)part.price=p.price;
    if(p.url)part.url=p.url;
    result.parts[k]=part;
  }
  return result;
}
export function chosen(row,qty=1){
  if(!row||!slots.includes(row.kind)||!Object.hasOwn(channels,row.source))throw invalid();
  return {id:row.id,market:row.source,qty,...(row.source==='jd'?{sku:row.jd.sku}:{})};
}
export function checkBuild(lines){
  const find=k=>lines.find(x=>x.kind===k);
  const attrs=k=>find(k)?.row?.attrs||{};
  const cpu=attrs('cpu'),mb=attrs('mb'),ram=attrs('ram'),gpu=attrs('gpu'),psu=attrs('psu'),box=attrs('case');
  const errors=[],verify=[],checked=[];
  function compare(a,b,test,good,bad,unsure){
    if(!a||!b)verify.push(unsure);
    else if(!test(a,b))errors.push(bad);
    else checked.push(good);
  }
  if(find('cpu')&&find('mb')){
    compare(cpu.socket,mb.socket,(a,b)=>a===b,'处理器与主板插槽相同',
      '处理器用 '+cpu.socket+'，主板用 '+mb.socket+'，插槽不同。','请确认处理器和主板插槽。');
    verify.push('核实主板 CPU 支持列表、出厂 BIOS 和散热扣具。');
    if(heavy(find('cpu').row)&&entry(find('mb').row))
      verify.push('高负载处理器搭配入门级主板，请重点核实持续供电和功耗限制。');
  }
  if(find('ram')){
    if(ram.mobile)errors.push('所选内存为笔记本规格，请改选台式机内存。');
    if(ram.ecc)verify.push('请核对主板是否支持所选 ECC 或注册内存。');
    for(const [other,obj] of [['mb',mb],['cpu',cpu]]){
      if(find(other))compare(obj.ddr,ram.ddr,(a,b)=>a.includes(b),names[other]+'支持 '+ram.ddr,
        names[other]+'与所选 '+ram.ddr+' 内存不匹配。','请核对'+names[other]+'支持的内存代际。');
    }
    if(find('mb')&&mb.maxRam&&ram.gb&&ram.gb*find('ram').qty>mb.maxRam)errors.push('内存容量超过主板标注的上限。');
    if(find('mb')&&mb.slots&&find('ram').qty*(ram.modules||1)>mb.slots)errors.push('内存数量已经超过主板插槽数。');
    if(find('mb'))verify.push('套条按整套计价，请核实每套条数、插槽和稳定频率。');
  }
  if(find('psu')&&find('gpu'))verify.push('确认整机功耗余量、供电插头类型和线材要求。');
  if(find('gpu')&&find('psu'))compare(psu.watt,gpu.recommended,(a,b)=>a>=b,'额定功率达到显卡建议值',
    '额定功率低于该显卡标注的 '+gpu.recommended+' W 建议值。','核对整机峰值功耗、显卡建议电源及供电插头。');
  if(!find('gpu')&&find('cpu')){
    if(cpu.noGraphics)errors.push('该处理器标注无核显，需要另外配置显卡。');
    else verify.push('未选独立显卡，请确认处理器有核显且主板有对应视频接口。');
  }
  if(find('case')&&find('gpu'))compare(box.clearance,gpu.length,(a,b)=>a>=b,'显卡长度未超过标称限长',
    '显卡超过机箱标注的限长。','核对显卡长度、厚度和安装冷排后的机箱空间。');
  if(find('case')&&find('mb')){
    const formats=['ITX','MATX','ATX','EATX'];
    if(formats.includes(box.board)&&formats.includes(mb.board)&&formats.indexOf(mb.board)>formats.indexOf(box.board))
      verify.push('主板可能大于机箱标称板型，购买前请查机箱兼容清单。');
    else verify.push('核对主板规格、机箱板型和散热器高度。');
  }
  if(lines.some(l=>externalDrive(l.row)))verify.push('移动硬盘按外设计价。请另外核实内置系统盘和外接接口。');
  if(lines.some(l=>drive(l.kind)&&!externalDrive(l.row)))verify.push('请确认存储接口、盘位和共享通道限制。');
  return {errors,verify,checked};
}
export function totals(build,items,day=localDay()){
  const byId=new Map(items.map(o=>[o.id,o])),lines=[];
  let sum=0,unit=0;
  for(const kind of slots){
    const p=build.parts[kind];if(!p)continue;
    const base=byId.get(p.id);
    const current=marketRow(base,p.market);
    const valid=!!current&&available(current,day)&&(p.market!=='jd'||current.jd?.sku===p.sku);
    const quote=p.price??(valid?current.price:null);
    const subtotal=quote?Math.round(p.qty*quote*100)/100:null;
    const accessory=!essentials.includes(kind)||externalDrive(base);
    if(subtotal){sum+=Math.round(subtotal*100);if(!accessory)unit+=Math.round(subtotal*100);}
    lines.push({...p,kind,row:base,accessory,live:valid?current:null,quote,subtotal,link:p.url||(valid?sourceOf(current):'')});
  }
  const systemDisk=lines.some(l=>drive(l.kind)&&l.row&&!l.accessory);
  const missing=required.filter(k=>k==='ssd'?!systemDisk:!build.parts[k]);
  return {lines,sum:sum/100,unit:unit/100,remaining:Math.round(build.budget*100-sum)/100,
    unknown:lines.filter(x=>!x.quote).length,missing,mixed:new Set(lines.map(x=>x.price?'manual':x.market)).size>1,
    ...checkBuild(lines)};
}
export function draftText(build,items,day=localDay()){
  const list=totals(build,items,day);
  return ['装机清单 · '+day,...list.lines.map(l=>names[l.kind]+'　'+(l.row?.name||'待核对')+' × '+l.qty+'　'+
    (l.quote?'¥'+l.subtotal+'（'+(l.price?'自填':channels[l.market])+'）':'待核价')+(l.link?'\n'+l.link:'')),
    '已知小计 ¥'+list.sum+'　预算 ¥'+build.budget+(list.unknown?'　另有 '+list.unknown+' 项待核价':''),
    ...(list.missing.length?['尚缺 '+list.missing.map(missingPart).join('、')]:[]),...list.errors,...list.verify,
    '参考报价未计运费、装机费或补税，确认型号、保修及结算价后再购买。'].join('\n');
}

// Keep conservative presets separate from hard physical conflicts.
const heavy=x=>!!x&&(x.attrs.cores>=12||/(?:\dK[FST]?|[79][ -]?\d{4}X|X3D|[79] [23]\d\dK)/i.test(x.name));
const entry=x=>!!x&&/(?:H610|H810|A520|A620)/i.test(x.name);
// A starting point, not an electrical or physical fit guarantee. Keep the
// same quote basis across a preset and leave missing checks visible.
export function suggest(data,budget,focus='games',day=localDay()){
  if(!money(budget)||!['games','work','study'].includes(focus))return null;
  const priced=data.items.filter(x=>x.source==='channel'&&available(x,day)).sort((a,b)=>a.price-b.price||a.id.localeCompare(b.id));
  const pool=(kind,accept=()=>true)=>priced.filter(x=>x.kind===kind&&accept(x));
  const mark=x=>data.marks[x.score];
  const cpus=pool('cpu',x=>['AM4','AM5','LGA1700','LGA1851'].includes(x.attrs.socket)&&
    mark(x)?.scores.multiCore&&mark(x)?.launch>='2021'&&x.attrs.ddr?.length&&
    (focus!=='study'||!x.attrs.noGraphics&&/集显|核显/.test(x.name)&&!heavy(x)&&x.attrs.cores<=10&&
      /^(?:i[35]|r(?:yzen)?[35]|u(?:ltra|1tra) ?5)/i.test(x.name)));
  const gpus=focus==='study'?[null]:pool('gpu',x=>mark(x)?.scores.rasterization&&mark(x).launch>='2022'&&
    !/专业|二手|改装|涡轮|特殊版/.test(x.name)&&
    (x.attrs.vram||0)>=8);
  const boards=pool('mb',x=>x.attrs.socket&&x.attrs.ddr?.length&&x.attrs.board!=='EATX');
  const memory=pool('ram',x=>x.attrs.gb>=16&&!x.attrs.mobile&&!x.attrs.ecc&&x.attrs.speed>=2666);
  const ssds=pool('ssd',x=>!externalDrive(x)&&x.attrs.gb>=500&&x.attrs.read>=1500);
  const boxes=pool('case',x=>!/ITX|迷你|MINI|小机箱|办公|商运/i.test(x.name)&&x.price>=95);
  const psus=pool('psu',x=>x.attrs.watt>=450&&/ATX ?3|金牌|白金|铜牌|80PLUS/i.test(x.name+' '+x.spec));
  const coolers=pool('cooler',x=>/双塔|单塔|风冷|CR1000/i.test(x.name)&&!/专用/.test(x.name));
  if(!ssds.length||!coolers.length||!boxes.length)return null;
  let best=null,weight=-Infinity;
  for(const cpu of cpus){
    for(const ddr of cpu.attrs.ddr){
      const demanding=heavy(cpu);
      const mb=boards.find(b=>b.attrs.socket===cpu.attrs.socket&&b.attrs.ddr.includes(ddr)&&
        (demanding?!entry(b)&&b.price>=(cpu.attrs.cores>=16?720:440):!entry(b)||focus==='study')&&
        !/背插|特殊|工作站/.test(b.name));
      const base=memory.find(r=>r.attrs.ddr===ddr);
      if(!mb||!base)continue;
      const cabinet=boxes.find(c=>!c.attrs.board||c.attrs.board==='ATX'||c.attrs.board===mb.attrs.board);
      if(!cabinet)continue;
      const cooler=coolers.find(c=>c.price>=(demanding?125:75)&&(!demanding||/双塔/.test(c.name))&&
        !(cpu.attrs.socket.startsWith('AM')&&/Intel/i.test(c.name)));
      if(!cooler)continue;
      for(const gpu of gpus){
        const need=gpu?gpu.attrs.recommended||(/5090|4090/.test(gpu.name)?1000:/5080|4080|5070\s*ti|9070\s*xt/i.test(gpu.name)?850:750):450;
        const psu=psus.find(p=>p.attrs.watt>=need&&(!gpu||/ATX ?3|金牌/i.test(p.name+' '+p.spec)));
        if(!psu)continue;
        const fixed=cpu.price+mb.price+cooler.price+psu.price+cabinet.price+(gpu?.price||0);
        if(fixed+base.price+ssds[0].price>budget)continue;
        const ram=memory.find(r=>r.attrs.ddr===ddr&&r.attrs.gb>=(focus==='work'?32:16)&&
          fixed+r.price+ssds[0].price<=budget)||base;
        const ssd=ssds.find(s=>s.attrs.gb>=1000&&fixed+ram.price+s.price<=budget)||ssds[0];
        const used=fixed+ram.price+ssd.price;
        const cm=mark(cpu).scores,gm=gpu?mark(gpu).scores:{};
        const score=focus==='work'?cm.multiCore*.62+(gm.compute||gm.rasterization)*.38+(ram.attrs.gb>=32?8:0):
          focus==='games'?(cm.gaming||cm.singleCore||cm.multiCore)*.3+gm.rasterization*.7:
          (cm.singleCore||cm.multiCore)*.65+cm.multiCore*.35-Math.max(0,used-3000)/100;
        const gain=score+(ssd.attrs.gb>=1000?3:0)-used/budget*(focus==='study'?28:4);
        if(gain<=weight)continue;
        const parts={};
        for(const row of [cpu,mb,gpu,ram,ssd,cooler,psu,cabinet])if(row)parts[row.kind]=chosen(row);
        const trial={version:1,budget,parts};
        if(totals(trial,priced,day).errors.length)continue;
        weight=gain;best=trial;
      }
    }
  }
  return best;
}
