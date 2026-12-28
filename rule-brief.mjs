// 无模型模式只摘录带原文链接的新材料。相似标题聚在一起，不把转载数解释成事实可信度。
import {topicFor} from './brief-language.mjs';
const clean = text => String(text || '').normalize('NFKC').replace(/\s+/g,' ').trim();
const segmenter = new Intl.Segmenter('zh-CN',{granularity:'word'});
const stop = new Set('一个 一个 新的 如何 为什么 今天 昨日 今日 今年 关于 什么 这些 这是 我们 相关 最新 报道 发布 表示 来自 官方 消息 记者 中国 the a and for from with that this how are new was'.split(' '));

function titleFeatures(title) {
  const words = [];
  const pairs = new Set();
  const normalized = title.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
  for (let i=1;i<normalized.length;i++) pairs.add(normalized.slice(i-1,i+1));
  for (const {segment,isWordLike} of segmenter.segment(title)) {
    const term=segment.toLowerCase();
    if (isWordLike && term.length>=2 && term.length<=24 && !stop.has(term) && !/^\d+$/.test(term)) words.push(segment);
  }
  return {normalized,pairs,words:[...new Set(words)]};
}

function similar(a,b) {
  if (a.normalized===b.normalized) return true;
  const min=Math.min(a.pairs.size,b.pairs.size);
  if (min<6 || min*2.5<Math.max(a.pairs.size,b.pairs.size)) return false;
  let overlap=0;
  for (const pair of a.pairs) if (b.pairs.has(pair)) overlap++;
  return overlap/min>=0.65 && 2*overlap/(a.pairs.size+b.pairs.size)>=0.52;
}

export function ruleBrief(categories, platforms, limit=12) {
  const seen=new Set(), groups=[];
  function add(it,source,category,position,isNews) {
    const heading=topicFor('',{title:it?.title||it?.titleZh,titleZh:it?.titleZh},true);
    // Clipped display headings can hide a different ending. Cluster on the full source field.
    const title=clean(heading.topicTranslation==='source'?it?.titleZh:it?.title||it?.titleZh).slice(0,150);
    if (title.length<4 || !it?.url) return;
    let url;
    try { url=new URL(it.url); } catch { return; }
    if (!/^https?:$/.test(url.protocol) || url.username || url.password || seen.has(url.href)) return;
    seen.add(url.href);
    const features=titleFeatures(title);
    const entry={
      title,heading,original:clean(it.title||title).slice(0,150),source:clean(source || url.hostname).slice(0,80),url:url.href,category,
      description:clean(it.summaryZh || it.summary).slice(0,180),isNews,position,...features,
    };
    let cluster=groups.find(g=>similar(g[0],entry));
    if (!cluster) groups.push(cluster=[]);
    cluster.push(entry);
  }
  for (const c of categories) for (const s of c.subs) {
    if (s.stale) continue;
    s.items.slice(0,12).forEach((it,i)=>add(it,it.source||s.name,s.name||c.name,i,true));
  }
  for (const p of platforms) {
    if (p.stale) continue;
    p.items.slice(0,10).forEach((it,i)=>add(it,p.name,'热搜',i,false));
  }
  if (!groups.length) return null;
  const weight=g=>new Set(g.map(x=>x.source)).size*100+(g[0].isNews?20:0)-g[0].position;
  const buckets = new Map(groups.map(g=>[g,weight(g)]));
  groups.sort((a,b)=>buckets.get(b)-buckets.get(a));
  const items=groups.slice(0,limit).map((group,i)=>{
    const first=group[0], frequencies=new Map();
    for (const x of group) for (const term of x.words) frequencies.set(term,(frequencies.get(term)||0)+1);
    const tags=[...frequencies.keys()].sort((a,b)=>frequencies.get(b)-frequencies.get(a)).slice(0,3);
    const sources=group.slice(0,6).map(({original,source,url})=>({title:original,source,url}));
    const excerpt=group.find(x=>x.description && x.description!==x.title);
    const overview=excerpt ? excerpt.source+' 摘要 · '+excerpt.description :
      group.length>1 ? group[1].source+' 的相关标题 · '+group[1].title : first.source+' 的标题摘录，详情请阅读原文。';
    return {rank:i+1,...first.heading,category:first.category,overview,sources,tags,insufficient:group.length===1};
  });
  return {
    method:'rules',
    summary:'按标题相似度整理本轮 '+seen.size+' 条链接，优先展示多来源话题。关联可能有误，内容未经独立核实。',
    items,
  };
}

// 同日已有模型解读时不以规则稿覆盖。规则稿可在后续恢复模型时重新生成。
export function canUseRules(previous,date) {
  if (!previous?.items?.length) return true;
  if (previous.date>date) return false;
  return previous.date!==date || previous.method==='rules';
}
