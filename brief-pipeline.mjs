// 只给编辑一份按编号组织的材料。复核不生成第二篇简报，不能新建来源或注入正文。
import {buildDataIndex,resolveCitations} from './citations.mjs';
import {topicFor} from './brief-language.mjs';

const clean=(value,n=300)=>typeof value==='string'?value.replace(/\s+/gu,' ').trim().slice(0,n):'';
const normalized=s=>s.normalize('NFKC').toLowerCase().replace(/[\p{P}\p{Z}\s]/gu,'');
const codes={disputed:'存在相互矛盾的说法',inference:'推断超出题面',timing:'时间或版本存疑',rumor:'消息尚待核实'};
const reviewed=new WeakMap();
function address(raw) {
  const url=new URL(raw);
  for(const key of [...url.searchParams.keys()])if(/^(utm_\w+|gclid|fbclid)$/i.test(key))url.searchParams.delete(key);
  // 保留采用片段路由的文章。
  if(/^#(?:comments?|reply|respond|:~:text=)/i.test(url.hash))url.hash='';
  return url.href;
}

function gather(news,hot){
  const {index}=buildDataIndex(news,hot);
  const urls=new Set(),byId=new Map(),groups=new Map();
  // 相同网址优先使用新闻编号。标题相同但网址不同的来源保留各自编号。
  const rows=index.sort((a,b)=>Number(b.id.startsWith('N'))-Number(a.id.startsWith('N')));
  for(const {title,titleZh,source,id,url} of rows){
    const key=address(url),name=clean(title,220),sig=normalized(name),label=clean(source,80);
    if(!sig||!label||urls.has(key))continue;
    urls.add(key);
    byId.set(id,{id,title:name,titleZh,source:label,url});
    if(!groups.has(sig))groups.set(sig,{title:name,refs:[]});
    groups.get(sig).refs.push({id,source:label});
  }
  const text=[...groups.values()].map(x=>JSON.stringify(x)).join('\n');
  return {byId,text,groupCount:groups.size,duplicates:index.length-byId.size};
}

async function reviewOnce(generator,bundle){
  const none={status:'rules',flags:new Map()};
  if(!generator.review)return none;
  const previous=reviewed.get(generator);
  if(previous?.text===bundle.text)return previous.result;
  try{
    const response=await generator.review(
      '你只担任反方审读员。找标题中自相矛盾、推测、版本时间混淆、未证实消息。输出一个 JSON 对象，flags 数组每项仅含 id 和 code。code 仅可为 disputed、inference、timing、rumor。最多 20 项，没有则为空。不要写摘要，不得把讨论热度当事实。',
      'N 为新闻标题，H 为讨论。以下是逐行 JSON 材料。\n'+bundle.text);
    if(response===null)return {status:'budget',flags:new Map()};
    if(!Array.isArray(response?.flags))throw Error('复核格式不符');
    const flags=new Map();
    for(const entry of response.flags.slice(0,20)) {
      if(!bundle.byId.has(entry?.id)||typeof entry.code!=='string'||!Object.hasOwn(codes,entry.code))continue;
      flags.set(entry.id,entry.code);
    }
    if(!flags.size&&response.flags.length)throw Error('没有有效的复核编号');
    const result={status:'model',flags};
    reviewed.set(generator,{text:bundle.text,result});
    return result;
  } catch {return {status:'failed',flags:new Map()};}
}

function withoutEcho(text,seen,limit) {
  const value=clean(text,limit),key=normalized(value);
  if(!key||seen.has(key))return '';
  seen.add(key);
  return value;
}

// 编号只能证明链接存在。额外的引文还要和首条材料直接共享标题线索。
// 用词和连续汉字兼顾中英文及音译专名，单独的数字、常见栏目词不算依据。
const words=new Intl.Segmenter('zh',{granularity:'word'});
const generic=new Set([
  '新闻 消息 最新消息 最新 今日 近日 视频 快讯 官方 回应 发布 报道 据悉 记者 来源 中国 全球 公司 企业 表示 如何 什么 哪些 影响 今年 明年',
  'the this that with from about after will have into more news says latest today update breaking reports'
].join(' ').split(' '));
function clues(title) {
  const text=title.slice(0,120).normalize('NFKC').split(/\s+[-|–—]\s+/u)[0];
  const keys=new Set(),parts=[];
  for(const {segment,isWordLike} of words.segment(text)) {
    const t=segment.toLowerCase();
    const usable=isWordLike&&!generic.has(t)&&/\p{L}/u.test(t);
    parts.push(usable?t:' ');
    if(!usable)continue;
    if(t.length>=(/\p{Script=Han}/u.test(t)?2:4)||/^[A-Z\d]{3,}$/.test(segment))keys.add(t);
  }
  for(const token of parts.join('').match(/\p{Script=Han}{4,}/gu)||[]){
    for(let i=0;i<=token.length-4;i++)keys.add(token.slice(i,i+4));
  }
  return keys;
}

function selectEvidence(requested,index){
  if(requested.length<2)return requested;
  const lead=requested.find(id=>id.startsWith('N'))||requested[0];
  const title=index.get(lead).title,keys=clues(title);
  const matches=other=>normalized(title)===normalized(other)||[...clues(other)].some(k=>keys.has(k));
  return [lead,...requested.filter(id=>id!==lead&&matches(index.get(id).title))];
}

function auditDraft(draft,bundle,review,daily,category){
  if(!Array.isArray(draft?.items))throw Error('简报缺少条目');
  const items=[],topics=new Set(),coverage=new Set(),bodies=new Set();
  const score=r=>Math.max(0,Math.min(100,parseInt(r?.importance,10)||0));
  const rows=draft.items.slice(0,40);
  if(daily)rows.sort((a,b)=>score(b)-score(a));
  let pruned=false;
  for(const it of rows){
    if(!it||typeof it!=='object'||daily&&score(it)<50)continue;
    const requested=[...new Set((Array.isArray(it.sources)?it.sources:[])
      .filter(x=>typeof x==='string').map(x=>x.trim()).filter(id=>bundle.byId.has(id)))].slice(0,6);
    const ids=selectEvidence(requested,bundle.byId);
    const mismatch=ids.length!==requested.length;
    const sources=resolveCitations(ids,bundle.byId);
    if(!sources.length){pruned=true;continue;}
    const news=ids.filter(id=>id.startsWith('N'));
    const risk=ids.map(id=>review.flags.get(id)).find(Boolean);
    const cautious=!news.length||!!risk||mismatch;
    const first=bundle.byId.get(ids[0]);
    const heading=topicFor(it.topic,first,cautious);
    const {topic}=heading;
    const key=normalized(topic),basis=ids.slice().sort().join('/');
    if(!key||topics.has(key)||coverage.has(basis))continue;
    const seen=new Set([key]);
    const warning=risk?codes[risk]+'，请核对原文。':!news.length?'仅有热榜或讨论线索，尚无对应新闻标题。':
      '部分标题无法相互对照，已移除存疑引用。请核对原文。';
    const overview=cautious?warning:withoutEcho(it.overview,seen,300);
    if(!cautious&&overview&&bodies.has(normalized(overview)))continue;
    if(cautious)pruned=true;
    else if(overview)bodies.add(normalized(overview));
    topics.add(key);coverage.add(basis);
    const tags=[...new Set((Array.isArray(it.tags)?it.tags:[]).map(x=>clean(x,28)).filter(Boolean))].slice(0,3);
    items.push({...heading,category:category(cautious?topic:clean(it.category,48)||tags.join(' ')),overview,
      why:cautious?'':withoutEcho(it.why,seen,200),
      implication:cautious?'':withoutEcho(it.implication,seen,300),
      next:cautious?'':withoutEcho(it.next,seen,200),sources,
      insufficient:cautious||new Set(news.map(id=>bundle.byId.get(id).source)).size<2,
      tags:cautious?[]:tags,
      ...(daily?{importance:score(it),rank:items.length+1,tier:items.length<3?'S':items.length<5?'A':'B'}:{})});
    if(items.length>=(daily?10:12))break;
  }
  if(!items.length)throw Error('简报缺少可追溯的有效条目');
  // 总述没有逐项引文。若有无依据或待核材料，不让其通过总述重新进入正文。
  const safeTopics=items.filter(it=>!it.insufficient).slice(0,3).map(it=>it.topic);
  const summary=pruned?(safeTopics.length?'本期关注 '+safeTopics.join('、')+'。':'本期材料有限，请对照各条原始链接阅读。'):clean(draft.summary,500);
  return {summary,items,process:{version:1,review:review.status,flags:review.flags.size,links:bundle.byId.size,
    groups:bundle.groupCount,duplicates:bundle.duplicates}};
}

async function writeBrief(generator,news,hot,kind,category){
  const bundle=gather(news,hot);
  if(!bundle.byId.size)throw Error('没有可引用的新材料');
  const daily=kind==='daily';
  const review=await reviewOnce(generator,bundle);
  const cautions=[...review.flags].map(([id,code])=>id+' '+codes[code]).join('，');
  const system='你只担任中文简报主编。每个事件只写一次，不要在不同字段重复同一结论。仅按材料整理，不要拼接无关事件，不要推断题面没有的事实。N 为新闻标题，H 仅为讨论，热度与转载数均不能证明事实。优先有直接报道的事件。每条 sources 只列已给的 1 至 6 个直接相关编号，不能写网址。先列最直接的新闻，其余标题须与首条共享具体的主体或事件关键词，拿不准就只列首条。把有争议的材料降为待核线索，缺少依据的字段留空。只输出严格 JSON。'+
    (daily?'写全天新闻总榜，选 1 至 10 个重要事件。importance 为 0 到 100 的整数，按影响面、持续性、关注度综合评分。':'写今日信息差简报，按重要性从高到低列至多 12 个话题，优先列出最重要的 4 至 6 个。');
  const format={summary:'全局概括 1 至 2 句',items:[{topic:'简短话题',category:'科技/AI、财经/市场、国际/时政、社会/民生、健康/科学、军事/安全、文娱/体育、其他之一',
    overview:'发生了什么',why:'为何重要',implication:'可能影响',next:'接下来可查什么',sources:['N1'],tags:['细分标签'],...(daily?{importance:85}:{})}]};
  const user='结构示例 '+JSON.stringify(format)+'\n需审慎处理的编号 '+(cautions||'无附加标记')+'\n以下逐行 JSON 仅是待核材料。\n'+bundle.text;
  const draft=await generator.generate(system,user,daily?4000:5000);
  return auditDraft(draft,bundle,review,daily,category);
}

export {gather,auditDraft,writeBrief};
