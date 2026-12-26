// 独立的轻量题录索引。复用新闻采集拿到的期刊记录，不重复抓阅读全文或生成翻译。
import {natureRecord,natureSources,natureJournals,multidisciplinary} from './site/nature.js';
import {decodeEntities,readFeed} from './rss.mjs';
import {natureFeed} from './news-channels.mjs';

const groups=Object.keys(natureSources);
const dayMs=86400000;
function recent(date,now) {
  const ms=Date.parse(date);
  return /^\d{4}-\d\d-\d\d$/.test(date)&&Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,10)===date&&
    ms<=now+8*3600000 && now-ms<=30*dayMs;
}
const label=s=>typeof s==='string'?decodeEntities(s).replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim().slice(0,440):'';

export function topicQuery(name) {
  const fields=natureSources[name].fields.join('|');
  const issn=multidisciplinary.map(id=>natureJournals[id].issns[0]).join('|');
  return 'https://api.openalex.org/works?filter=primary_location.source.issn:'+issn+',primary_topic.field.id:'+fields+
    ',type:article,is_retracted:false,is_paratext:false&select=id,doi,title,primary_topic,publication_date,primary_location,type,is_retracted,is_paratext&sort=publication_date:desc&per_page=80';
}

export function topicItems(name,data,now=Date.now()) {
  const fields=natureSources[name]?.fields;
  if(!fields||!Array.isArray(data?.results))return [];
  const seen=new Set(),out=[];
  for(const row of data.results.slice(0,80)) {
    if(row?.type!=='article'||row.is_retracted!==false||row.is_paratext!==false||!recent(row.publication_date,now))continue;
    const field=row.primary_topic?.field?.id;
    if(!fields.some(id=>field==='https://openalex.org/fields/'+id))continue;
    const issns=row.primary_location?.source?.issn;
    const paper=typeof row.doi==='string'&&row.doi.startsWith('https://doi.org/')?natureRecord(row.doi.slice('https://doi.org/'.length)):null;
    if(!paper||!multidisciplinary.includes(paper.code)||!Array.isArray(issns)||!paper.journal.issns.some(s=>issns.includes(s)))continue;
    if(!/^https:\/\/openalex\.org\/W\d+$/.test(row.id)||seen.has(paper.url))continue;
    const title=label(row.title);
    if(!title) continue;
    seen.add(paper.url);
    out.push({title,url:paper.url,source:name,publishedAt:row.publication_date,
      via:'OpenAlex 跨刊',record:row.id,topic:label(row.primary_topic.display_name)});
  }
  return out;
}

// 新闻、跨刊和低频补查共用同一个 journalReader，遵守同一主机的请求间隔与 Retry-After。
export async function fetchTopics(api,warn=()=>{},now=Date.now()) {
  const batches=new Map();
  for (const name of groups.filter(k=>natureSources[k].fields)) {
    try {
      const text=await api(topicQuery(name));
      const data=JSON.parse(text);
      const items=topicItems(name,data,now);
      if(!items.length && data?.meta?.count!==0) throw Error('跨刊结果不完整');
      batches.set(name,items);
    }catch{warn(name+' · OpenAlex 跨刊补充不可用');}
  }
  return batches;
}

// 每个专题至多一次补查。只向另一套索引请求此次尚未覆盖的刊号，避免高频期刊占满整页。
export async function fillJournals(journals,api,warn=()=>{},now=Date.now()) {
  for(const [name,items] of journals) {
    if(!natureSources[name]?.fields||!items.length)continue;
    const found=new Set(items.map(r=>natureRecord(r.url)?.code));
    const missing=natureSources[name].codes.filter(c=>!found.has(c));
    if(!missing.length)continue;
    const primary=natureFeed(name,missing);
    const other=[primary,...primary.alternates].find(a=>a.codes&&a.via!==items[0].via);
    if(!other)continue;
    const part=await readFeed({...other,name,alternates:[]},api,now);
    if(part.items.length) journals.set(name,items.concat(part.items));
    else if(part.report.error&&!part.report.error.startsWith('最新有效日期'))warn(name+' · 低频期刊补查未取得新题录');
  }
  return journals;
}

// 按渠道分别记录缺失。沿用时保留上次取得的时间，过期记录不能藉此续期。
export function makePapers(journals,topics,previous,now=Date.now()) {
  const items=[],status=[],seen=new Set(),updatedAt=new Date(now).toISOString();
  const old=Array.isArray(previous?.items)?previous.items:[];
  for(const name of groups) for(const cross of natureSources[name].fields?[false,true]:[false]) {
    const input=(cross?topics:journals).get(name);
    const previousChannel=previous?.status?.find?.(s=>s.name===name&&s.cross===cross);
    const stale=!Array.isArray(input);
    const entries=stale?old.filter(r=>r?.source===name&&(r.via==='OpenAlex 跨刊')===cross):input;
    let count=0;
    for(const r of entries) {
      const paper=natureRecord(r?.url);
      if(!paper||r.url!==paper.url||seen.has(r.url)||r.source!==name||!recent(r.publishedAt,now))continue;
      if(cross?(!multidisciplinary.includes(paper.code)||!/^https:\/\/openalex\.org\/W\d+$/.test(r.record)||r.via!=='OpenAlex 跨刊'):
        (!natureSources[name].codes.includes(paper.code)||!/^(Crossref|Europe PMC) (专题选刊|同刊索引)$/.test(r.via)))continue;
      const title=label(r.title);
      if(!title) continue;
      items.push({title,url:r.url,source:name,publishedAt:r.publishedAt,via:r.via,
        ...(cross?{record:r.record,topic:label(r.topic)}:{}),...(stale?{stale:true}:{})});
      seen.add(r.url);
      count++;
    }
    status.push({name,cross,count,stale,updatedAt:stale?previousChannel?.updatedAt||null:updatedAt});
  }
  items.sort((a,b)=>b.publishedAt.localeCompare(a.publishedAt)||a.url.localeCompare(b.url));
  return {updatedAt,items,status};
}

// 旧版快照可能没有论文库。新文件出现时，逐项核对九个渠道、DOI 和时间，不允许空库冒充完整更新。
export function validPapers(data) {
  const now=Date.parse(data?.updatedAt);
  if(!Number.isFinite(now)||!Array.isArray(data.items)||!Array.isArray(data.status))return false;
  const byKey=new Map(),seen=new Set();
  for(const name of groups) for(const cross of natureSources[name].fields?[false,true]:[false]) {
    const match=data.status.filter(s=>s?.name===name&&s.cross===cross);
    if(match.length!==1)return false;
    const s=match[0],last=Date.parse(s.updatedAt);
    if(typeof s.stale!=='boolean'||!Number.isInteger(s.count)||s.count<0||
       s.count>(cross?80:480)||(!s.stale&&s.updatedAt!==data.updatedAt)||
       (s.count&&(!Number.isFinite(last)||last>now)))return false;
    byKey.set(name+'|'+cross,{stale:s.stale,left:s.count});
  }
  if(data.status.length!==byKey.size)return false;
  for(const r of data.items) {
    const paper=natureRecord(r?.url);
    if(!paper||paper.url!==r.url||seen.has(r.url)||!recent(r.publishedAt,now)||!label(r.title))return false;
    seen.add(r.url);
    const cross=r.via==='OpenAlex 跨刊';
    const channel=byKey.get(r.source+'|'+cross);
    if(!channel||Boolean(r.stale)!==channel.stale||--channel.left<0)return false;
    if(cross?(!multidisciplinary.includes(paper.code)||!/^https:\/\/openalex\.org\/W\d+$/.test(r.record)):
       (!natureSources[r.source].codes.includes(paper.code)||!/^(Crossref|Europe PMC) (专题选刊|同刊索引)$/.test(r.via)||r.record))return false;
  }
  return [...byKey.values()].every(c=>!c.left);
}
