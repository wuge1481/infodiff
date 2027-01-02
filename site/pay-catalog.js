// Immutable 2025 reference tables remain available if the optional regional file is offline.
import {wages as original,national} from './work-data.js?v=55';

const keyName=k=>typeof k==='string'&&/^[a-z][a-zA-Z0-9]{0,30}$/.test(k)&&
  !Object.hasOwn(Object.prototype,k)&&!['ns','np','whArchive','history','salary','hours','regions','atlas','service','paths','national','benefits'].includes(k);
const text=(s,n=120)=>typeof s==='string'&&s.length>0&&s.length<=n&&!/[<>{}\u0000-\u001f]/.test(s)&&!/^[=+@-]/.test(s);
const digest=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const date=s=>typeof s==='string'&&/^20\d\d-\d\d-\d\d$/.test(s)&&new Date(s+'T00:00Z').toJSON()?.slice(0,10)===s;
export function official(url){
  if(!text(url,1800)||!/^https:\/\/[a-z0-9.-]+\.gov\.cn(?:\/|$)/.test(url)||/[\\\s]/.test(url))return false;
  try{
    const u=new URL(url);
    return !u.username&&!u.password&&!u.port&&!u.hash&&!/(?:token|password|cookie|api_key)=/i.test(u.search);
  } catch{return false;}
}
const requireValid=(test,code)=>{if(!test)throw Error('地区薪酬档案校验失败 · '+code);};
function checkAlternates(src){
  if(src.alternates==null&&src.mirrorChecks==null)return;
  const routes=src.alternates;
  requireValid(Array.isArray(routes)&&routes.length<=8&&Number.isInteger(src.routeVersion)&&
    routes.every(r=>text(r.title,60)&&official(r.url)&&date(r.checked)&&(!r.success||date(r.success))&&
      ['notice','reprint'].includes(r.kind)&&['hit','empty','failed'].includes(r.state)&&
      (r.basis===undefined||r.kind==='notice'&&r.basis==='average')&&
      (!r.issue||safeIssue(r.issue))&&Array.isArray(r.matches)&&r.matches.length<=6&&
      (r.state==='failed'||(r.state==='hit')===!!r.matches.length)&&
      r.matches.every(x=>text(x.label,90)&&official(x.url)&&new URL(x.url).origin===new URL(r.url).origin)),
    '补充渠道');
  const checks=src.mirrorChecks??{};
  requireValid(typeof checks==='object'&&!Array.isArray(checks)&&Object.keys(checks).length<=routes.length*8&&
    Object.entries(checks).every(([url,until])=>official(url)&&date(until)&&
      routes.some(r=>r.kind==='reprint'&&new URL(r.url).origin===new URL(url).origin)),'转载复核');
  requireValid(src.pending.every(x=>!x.alternate||routes.some(r=>r.url===x.alternate&&
    r.kind==='reprint'&&new URL(r.url).origin===new URL(x.url).origin)),'转载候选');
}
const money=v=>Number.isSafeInteger(v)&&v>=1000&&v<=30000000;
const positive=s=>Array.isArray(s)&&s.length>=1&&s.length<=4&&s.every((x,i)=>
  Number.isFinite(x)&&x>0&&(!i||x<s[i-1]));
const labels=['中类','小类','细类','分职业','部分职业','紧缺技能工种','生产制造职业','数字职业','细类同名摘录','中类同名摘录','职业细类 · 指导值'];
const normalized=s=>s.normalize('NFKC').replace(/\s|[★※*]/gu,'').replace(/(?:S\/L|L\/S|[LS]{1,2})$/u,'');
const valueKey=r=>r.slice(1,6).join('/');
const safeIssue=s=>typeof s==='string'&&/^[a-z]{2,22}$/.test(s);

// Names are local to one agency + one classification. Stable numbers keep old bookmarks working
// after a report changes the row order. Reject a collision rather than merge unrelated jobs.
function stableNumber(name){
  let h=2166136261;
  for(let i=0;i<name.length;i++)h=Math.imul(h^name.charCodeAt(i),16777619);
  return (h>>>0)%800000000+100000000;
}
function indexRows(tables,key) {
  const source=original[key]||[], lookup=new Map(source.map(r=>[normalized(r[1]),r]));
  const ids=new Map(), reportYears=new Map();
  for(const t of tables){
    const names=new Set();
    const lines=t.rows.map(row=>{
      requireValid(Array.isArray(row)&&row.length===8&&text(row[0],84)&&/[\u3400-\u9fff]/u.test(row[0])&&
        row.slice(1,6).every((x,i)=>money(x)&&(!i||x>=row[i]))&&
        typeof row[6]==='string'&&/^[0-9-]{1,16}$/.test(row[6])&&
        Number.isInteger(row[7])&&row[7]>=0&&row[7]<=250,'工资行');
      const title=normalized(row[0]),prior=lookup.get(title);
      requireValid(title&&!names.has(title),'同表重名');
      names.add(title);
      const id=prior?.[0]??stableNumber(title);
      requireValid(!ids.has(id)||ids.get(id)===title,'岗位索引');
      ids.set(id,title);
      if(source.length&&t.year===2025){
        requireValid(prior&&valueKey(row)===prior.slice(2,7).join('/'),'2025 快照不一致');
      }
      if(key==='gd')requireValid(prior,'广东细类需复核');
      return {id,name:prior?.[1]??row[0],values:row.slice(1,6),seq:row[6],page:row[7],year:t.year};
    });
    if(t.year===2025&&source.length)requireValid(lines.length===source.length,'旧表缺行');
    reportYears.set(t.year,{...t,lines});
  }
  return reportYears;
}

export const areaOrder='北京 天津 河北 山西 内蒙古 辽宁 吉林 黑龙江 上海 江苏 浙江 安徽 福建 江西 山东 河南 湖北 湖南 广东 广西 海南 重庆 四川 贵州 云南 西藏 陕西 甘肃 青海 宁夏 新疆'.split(' ');
function readYears(book){
  const base='https://www.stats.gov.cn/sj/ndsj/';
  requireValid(book?.home===base&&date(book.checked)&&date(book.next)&&(!book.success||date(book.success))&&
    Array.isArray(book.errors)&&book.errors.every(safeIssue)&&Array.isArray(book.pending)&&
    Array.isArray(book.editions)&&book.editions.length>=10,'统计年鉴');
  const editions=new Map();
  for(const [i,edition] of book.editions.entries()){
    const {year}=edition;
    requireValid(year===2016+i&&year<2100,'年鉴年份');
    for(const type of ['non','private']){
      const {rows,url,sha256}=edition[type]||{},cols=type==='non'?20:19;
      requireValid(official(url)&&url.startsWith(base+(year+1)+'/html/')&&url.endsWith('.jpg')&&digest(sha256)&&
        Array.isArray(rows)&&rows.length===32&&rows.every((line,index)=>Array.isArray(line)&&line.length===cols&&
          line.every(n=>index&&n==null||money(n)))&&rows.slice(1).filter(r=>r[0]!=null).length>=30,'年鉴地区行业表');
      if(year===2024||year===2025){
        const at=(type==='non'?1:3)+(2025-year);
        requireValid(rows[0].every((n,j)=>n===national[j][at]),'年鉴全国数值');
      }
    }
    editions.set(year,edition);
  }
  const last=book.editions.at(-1).year;
  requireValid(book.pending.every((n,i)=>n===last+i+1&&n<2100),'年鉴待核年份');
  return {...book,editions,last,years:[...editions.keys()]};
}

// Auxiliary series have different populations. They never enter indexRows or the salary leaderboard.
const auxiliary=new Map([
  ['bj',['offers','rsj.beijing.gov.cn']],['jl',['cities','hrss.jl.gov.cn']],['sh',['skills','rsj.sh.gov.cn']]
]);
const columns=['low','q1','median','q3','high'];
const chartGroups=['industry','sector','cluster','urgent'];
function readSupplements(src){
  if(!Object.hasOwn(src,'supplements'))return;
  const [kind,host]=auxiliary.get(src.id)||[];
  const link=url=>official(url)&&new URL(url).hostname===host;
  requireValid(kind&&Array.isArray(src.supplements)&&src.supplements.length>0,'补充资料');
  const urls=new Set();
  let previous=1999;
  for(const t of src.supplements){
    requireValid(t?.source===src.id&&t.kind===kind&&Number.isInteger(t.year)&&t.year>previous&&t.year<2100&&
      link(t.url)&&!urls.has(t.url)&&date(t.published)&&t.year<=Number(t.published.slice(0,4))&&digest(t.sha256)&&
      (t.reviewed===undefined||t.reviewed===true)&&(t.reportedHigh===undefined||kind==='skills'&&t.reportedHigh===true)&&
      Array.isArray(t.rows)&&t.rows.length>0&&t.rows.length<=800,'补充资料年度');
    previous=t.year;
    urls.add(t.url);
    const suffix=kind==='offers'?'.pdf':kind==='cities'?'.docx':'';
    requireValid(suffix?link(t.attachment)&&t.attachment.toLowerCase().endsWith(suffix):t.attachment===undefined,'补充资料附件');
    if(t.figures!==undefined)requireValid(kind==='skills'&&t.reviewed&&t.figures&&!Array.isArray(t.figures)&&
      Object.entries(t.figures).every(([k,f])=>chartGroups.includes(k)&&link(f?.url)&&f.url.endsWith('.png')&&digest(f.sha256)&&
        t.rows.some(r=>r.group===k)),'补充资料图表');
    const names=new Set(),codes=new Set();
    for(const [i,r] of t.rows.entries()){
      const group=kind==='skills'?r?.group:'';
      const key=group+'/'+r?.name;
      const available=columns.filter(k=>r&&Object.hasOwn(r,k));
      requireValid(text(r?.name,60)&&/^[\u3400-\u9fff、]+$/u.test(r.name)&&!names.has(key)&&
        (available.length||money(r.mean))&&available.every((k,j)=>money(r[k])&&(!j||r[k]>=r[available[j-1]]))&&
        (!Object.hasOwn(r,'mean')||money(r.mean)),'补充资料数值');
      names.add(key);
      if(kind==='offers'){
        requireValid(Object.keys(r).every(k=>['name','median','code','need','mark','page','seq'].includes(k))&&
          money(r.median)&&typeof r.code==='string'&&(!r.code||/^\d(?:-\d\d){3,4}$/.test(r.code)&&!codes.has(r.code))&&
          ['一般','比较','非常'].includes(r.need)&&['','S','L','L/S','S/L'].includes(r.mark)&&
          r.seq===i+1&&Number.isInteger(r.page)&&r.page>0&&r.page<=60&&(!i||r.page>=t.rows[i-1].page),'招聘年薪');
        if(r.code)codes.add(r.code);
      }else if(kind==='cities'){
        requireValid(Object.keys(r).every(k=>['name','mean',...columns].includes(k))&&available.length===5&&
          money(r.mean)&&/(市|州|管委会)$/.test(r.name),'地区分位数');
      }else{
        requireValid(Object.keys(r).every(k=>['name','group','median','mean','low','high','sector'].includes(k))&&
          (chartGroups.includes(group)?t.figures?.[group]:['total','grade','job','short'].includes(group))&&
          (['cluster','urgent'].includes(group)?text(r.sector,30):r.sector===undefined),'技能人才');
      }
    }
  }
}

export function readCatalog(data){
  requireValid(data?.version===1&&Array.isArray(data.sources)&&data.sources.length&&
    Array.isArray(data.tables)&&data.tables.length,'文件');
  const {sources,tables,floors}=data;
  requireValid(date(floors?.asOf)&&Array.isArray(floors.urls)&&floors.urls.length>=2&&floors.urls.every(official)&&
    Array.isArray(floors.rows)&&floors.rows.length===32&&floors.rows.every(([p,m,h])=>
      text(p,12)&&positive(m)&&positive(h)&&m.every(v=>v>500&&v<30000)&&h.every(v=>v>1&&v<300)),'最低工资参考');
  const provinces=new Set(floors.rows.map(r=>r[0]));
  requireValid(provinces.delete('深圳')&&provinces.size===31,'省区市');
  const bySource=new Map(),owners=new Map();
  for(const src of sources){
    requireValid(keyName(src.id)&&!bySource.has(src.id)&&(provinces.has(src.province)||['川渝','长三角'].includes(src.province))&&
      text(src.place,16)&&text(src.issuer,60)&&official(src.home)&&Array.isArray(src.keys)&&src.keys.length&&
      ['pending','ok','review','unavailable','partial'].includes(src.state)&&
      ['checked','success','next','recheck'].every(k=>src[k]==null||date(src[k]))&&
      (!src.references||Array.isArray(src.references)&&src.references.every(a=>text(a.title)&&official(a.url)&&text(a.note)))&&
      Array.isArray(src.errors)&&src.errors.every(safeIssue)&&Array.isArray(src.pending)&&
      src.pending.every(a=>official(a.url)&&text(a.label,90)&&date(a.seen)&&safeIssue(a.issue)&&(!a.checked||date(a.checked))),'公告目录');
    for(const key of src.keys){
      requireValid(keyName(key)&&!owners.has(key),'分表编号');
      owners.set(key,src);
    }
    checkAlternates(src);
    readSupplements(src);
    bySource.set(src.id,src);
  }
  const groups=new Map();
  for(const t of tables){
    const list=groups.get(t.key)||[];
    requireValid(owners.has(t.key)&&owners.get(t.key).id===t.source&&labels.includes(t.level)&&
      Number.isInteger(t.year)&&t.year>=2000&&t.year<=2099&&official(t.url)&&(!t.attachment||official(t.attachment))&&
      (!t.area||text(t.area,16))&&(!t.hashBasis||t.hashBasis==='rows'&&t.reviewed===true)&&
      digest(t.sha256)&&(!t.moreHashes||t.moreHashes.every(digest))&&(!t.published||date(t.published))&&
      (!t.omitted||t.omitted.every(x=>/^\d{1,6}$/.test(x)))&&(!t.edges||t.edges==='highLow')&&
      !list.some(o=>o.year===t.year||o.level!==t.level||o.edges!==t.edges||o.area!==t.area)&&
      Array.isArray(t.rows)&&t.rows.length>0&&t.rows.length<=2500,'年度调查');
    list.push(t);
    groups.set(t.key,list);
  }
  const entries=new Map();
  for(const [key,group] of groups){
    const editions=indexRows(group,key);
    const source=owners.get(key);
    const latest=editions.get(Math.max(...editions.keys()));
    const kind=['中类','小类','细类'].includes(latest.level)?'职业'+latest.level:latest.level;
    entries.set(key,{source,editions,latest,name:(latest.area||source.place)+' · '+kind});
  }
  const byProvince=areaOrder.map(p=>sources.find(s=>s.province===p&&s.place===p));
  requireValid(byProvince.every(Boolean),'省级来源');
  return {sources,entries,bySource,provinces,floors,byProvince,yearbook:readYears(data.yearbook)};
}

export function editionSource(t,point,source) {
  const page=point?.page||0,seq=point?.seq||'';
  const jump=url=>page&&/\.pdf(?:[?]|$)/i.test(url)?url+'#page='+page:url;
  return {title:source.issuer+(t.published?' · '+t.published:'')+(page?' · PDF 第 '+page+' 页':'')+
    (seq?' · 编号 '+seq:'')+(t.reviewed?' · 图表核录':''),
    url:t.attachment?t.url:jump(t.url),attachment:t.attachment?jump(t.attachment):''};
}
