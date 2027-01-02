import { safeUrl, matches } from './ui.js?v=53';

// 只用公开标题和明确引用的链接。哈希用于本机比较，不把阅读记录提交给服务器。
export function keyOf(value) {
  let n=2166136261;
  for(let i=0;i<value.length;i++) n=Math.imul(n^value.charCodeAt(i),16777619);
  return (n>>>0).toString(36);
}
const canonical=raw=>{
  const url=safeUrl(raw);
  if(!url)return '';
  const u=new URL(url);
  u.hash='';
  for(const k of [...u.searchParams.keys()]) if(/^(utm_|fbclid$|gclid$|spm$)/i.test(k)) u.searchParams.delete(k);
  return u.href;
};
const terms=text=>new Set((String(text).normalize('NFKC').toLowerCase()
  .match(/[\u3400-\u9fff]+|[a-z][a-z0-9.+#-]{2,}|\d{3,}/g)||[]).flatMap(s=>
    /^[a-z0-9]/.test(s)?[s]:Array.from({length:s.length-1},(_,i)=>s.slice(i,i+2))))
function similar(a,b) {
  let same=0;
  for(const t of a) if(b.has(t))same++;
  const n=Math.min(a.size,b.size);
  return (a.size>0&&a.size===b.size&&a.size===same&&same>=2) || (same>=4 && same>=n*.55 && same*2>=(a.size+b.size)*.38) || (same>=3 && same===n && n*2>=Math.max(a.size,b.size));
}
export function aligned(a,b){return similar(terms(a),terms(b))}
export const reportKind=(url,title,channel)=>{
  const host=new URL(url).hostname;
  if(/传言|网传|传闻|据传|疑似|未经证实|传出|rumou?r/i.test(title)) return '待核实';
  if(/(^|\.)(gov\.cn|gov|europa\.eu|un\.org|who\.int|esa\.int|openai\.com|anthropic\.com|blog\.google|microsoft\.com|deepseek\.com|developer\.apple\.com)$/i.test(host)) return '机构原站';
  if(/转载|转引|援引|综合报道|据.{1,10}报道/.test(title))return '转引线索';
  if(channel==='hot')return '榜单讨论';
  return host==='news.google.com'?'聚合条目':'报道';
};
export function entries(data) {
  const out=[];
  function add(i,source,category,channel,stale=false) {
    const url=safeUrl(i.url);
    const title=String(i.titleZh||i.title||'').trim();
    if(!title||!url)return;
    const host=new URL(url).hostname.replace(/^www\./,'');
    const via=host==='news.google.com' && i.title?.match(/ - ([^-]{1,45})$/)?.[1];
    out.push({url,title,original:i.titleZh?i.title:'',source:via||source||host,
      category,channel,stale,rank:i.rank,publishedAt:i.publishedAt,summary:i.summaryZh||i.summary,
      id:keyOf(canonical(url)),host,kind:reportKind(url,title,channel)});
  }
  for(const c of data.news?.categories||[])for(const s of c.subs)for(const it of s.items)
    add(it,it.source,s.name,'news',s.stale);
  for(const p of data.hot?.platforms||[]) for(const it of p.items)
    add(it,p.name,p.name,'hot',p.stale);
  return out;
}
export function coverage(list){
  const hosts=new Set(),sources=new Set(), headlines=new Set();
  let repeated=0,primary=0;
  for(const item of list){
    sources.add(item.source);
    const key=item.title.replace(/ - [^-]{1,45}$/,'').replace(/\s|[，。,.！!？?]/g,'').toLowerCase();
    if(headlines.has(key)){repeated++;continue;}
    headlines.add(key);
    if(item.kind==='机构原站')primary++;
    if(item.kind==='报道'||item.kind==='机构原站')hosts.add(item.host);
  }
  return {channels:sources.size,domains:hosts.size,repeated,primary};
}

// 用简报的来源为锚，再把高度重叠的标题与组内首条比较，避免相似度沿链条漂移。
export function cluster(data,rows=entries(data)){
  const groups=[],byUrl=new Map(),used=new Set(),index=new Map();
  for(const it of rows){
    const url=canonical(it.url);
    if(!byUrl.has(url)||it.channel==='news')byUrl.set(url,it);
  }
  function start(title,info={}){
    const group={title,info,items:[],tokens:terms(title)};
    groups.push(group);
    for(const term of group.tokens){
      if(!index.has(term))index.set(term,[]);
      index.get(term).push(group);
    }
    return group;
  }
  function push(g,it){
    const k=canonical(it.url);
    if(!k||used.has(k))return;
    used.add(k);g.items.push(it);
  }
  for(const topic of data.digest?.items||[]){
    if(!topic.topic)continue;
    const g=start(topic.topic,{overview:topic.overview,category:topic.category});
    for(const s of topic.sources||[]){
      const url=canonical(s.url);
      if(!url||used.has(url))continue;
      const it=byUrl.get(url);
      if(it) push(g,it);
      else if(s.title) push(g,{title:s.title,url:s.url,source:s.source||new URL(url).hostname,
        host:new URL(url).hostname,id:keyOf(url),kind:'简报引文',channel:'brief'});
    }
  }
  for(const it of rows){
    if(used.has(canonical(it.url)))continue;
    const tok=terms(it.title),candidates=new Set();
    for(const term of tok)for(const g of index.get(term)||[]) candidates.add(g);
    const group=[...candidates].find(g=>similar(tok,g.tokens));
    push(group||start(it.title),it);
  }
  return groups.filter(g=>g.items.length).map(g=>{
    const c=coverage(g.items);
    return {...g,...c,id:keyOf(g.title)};
  }).sort((a,b)=>b.channels-a.channels||b.domains-a.domains||b.items.length-a.items.length);
}

export function diff(rows,previous){
  const marks=new Map(previous?.marks||[]);
  const unique=new Map(rows.filter(r=>!r.stale).map(r=>[r.id,r]));
  const added=[],moved=[],changed=[];
  for(const r of unique.values()){
    const was=marks.get(r.id);
    if(!was)added.push(r);
    else if(was[0]!==keyOf(r.title))changed.push(r);
    else if(was[1]>0 && r.rank>0 && was[1]!==r.rank)moved.push({...r,was:was[1]});
  }
  return {added,changed,moved:moved.sort((a,b)=>(b.was-b.rank)-(a.was-a.rank)),
    marks:[...unique.values()].map(r=>[r.id,[keyOf(r.title),Number(r.rank)||0]])};
}
export function outside(rows,read,keywords){
  const views=new Map(),per=new Map();
  for(const r of rows)if(read.has(r.url))views.set(r.category,(views.get(r.category)||0)+1);
  const fresh=rows.filter(r=>!read.has(r.url)&&!r.stale&&!keywords.some(k=>matches(k,r.title,r.source)));
  fresh.sort((a,b)=>(views.get(a.category)||0)-(views.get(b.category)||0));
  return {views,items:fresh.filter(r=>{
    if(per.has(r.category))return false;
    per.set(r.category,true);return true;
  })};
}

// 标题地名线索，不代表作者、媒体、事件精确所在地。一条可同时涉及多个地区。
export const regions=[
 ['中国',105,35,/中国|国内首|北京|上海|广州|深圳|香港|澳门|台湾|南京|成都|杭州|黑龙江|广东|重庆|河南|湖北|江苏|新疆|山东|海南|四川|湖南|天津|辽宁|陕西|福建|贵州|西藏|云南|哈尔滨|\bChina\b/i],
 ['日本',139,36,/日本|东京|北海道|大阪|\bJapan\b/i],['韩国',127,36,/韩国|首尔|南韩|\bKorea\b/i],
 ['东南亚',106,6,/新加坡|泰国|越南|缅甸|马来西亚|菲律宾|印尼|印度尼西亚|柬埔寨|东盟|东南亚/],
 ['南亚',77,20,/印度(?!尼西亚)|巴基斯坦|斯里兰卡|尼泊尔|孟加拉|阿富汗|\bIndia\b/i],
 ['西亚',47,30,/以色列|伊朗|叙利亚|沙特|中东|加沙|巴勒斯坦|迪拜|黎巴嫩|伊拉克|阿联酋|也门|卡塔尔|土耳其/],
 ['俄罗斯',90,60,/俄罗斯|莫斯科|俄方|俄军|俄乌|\bRussia\b/i],
 ['东欧',26,48,/乌克兰|基辅|俄乌|波兰|匈牙利|捷克|白俄罗斯/],
 ['欧洲',4,50,/欧洲|欧盟|欧元区|英国|法国|德国|意大利|西班牙|伦敦|巴黎|柏林|荷兰|丹麦|挪威|芬兰|瑞典|瑞士|葡萄牙|比利时|\bEurope\b/i],
 ['非洲',18,2,/非洲|埃及|南非|尼日利亚|摩洛哥|肯尼亚|苏丹|索马里|刚果|埃塞俄比亚/],
 ['美国',-99,39,/美国|美方|美军|中美|白宫|华盛顿|纽约|硅谷|加州|美联储|美股|\bUSA\b|\bUnited States\b/i],
 ['加拿大',-107,60,/加拿大|多伦多|温哥华|\bCanada\b/i],
 ['拉美与加勒比',-62,-12,/巴西|拉美|拉丁美洲|智利|委内瑞拉|阿根廷|古巴|哥伦比亚|墨西哥|秘鲁|厄瓜多尔/],
 ['大洋洲',138,-26,/澳大利亚|新西兰|悉尼|澳洲|大洋洲|\bAustralia\b/i]
];
// On a first offline visit a phone may have only the briefing, without the
// full news list. Keep these references local to the map: one per topic,
// never extra corroboration or an extra copy of a URL already present.
export function mapEntries(data,rows=entries(data)){
  if(rows.some(r=>r.channel==='news'))return rows;
  const result=rows.slice(),seen=new Set(rows.map(r=>canonical(r.url)));
  for(const item of data.digest?.items||[]){
    if(typeof item?.topic!=='string'||!item.topic.trim()||!Array.isArray(item.sources))continue;
    const first=item.sources.find(s=>safeUrl(s?.url));
    const url=safeUrl(first?.url),key=canonical(url);
    if(!key||seen.has(key))continue;
    seen.add(key);
    result.push({id:keyOf(key),channel:'digest',source:'简报',category:first.source||'',
      title:item.topic.trim(),original:first.title||'',url,stale:!!data.digest.stale});
  }
  return result;
}
export function locate(rows){
  const result=regions.map(([name,lon,lat])=>({name,lon,lat,items:[]}));
  const rest={name:'未定位',items:[]};
  for(const it of rows){
    let found=false;
    regions.forEach((r,i)=>{
      if(r[3].test(it.title)){result[i].items.push(it);found=true;}
    });
    if(!found)rest.items.push(it);
  }
  return [...result,rest];
}
