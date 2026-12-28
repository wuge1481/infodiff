// 只解析实际提供给生成器的编号。标题相似、同一媒体名都不能证明是同一篇报道。
import {publicLink} from './rss.mjs';

export function buildDataIndex(newsCategories,hotPlatforms) {
  const index=[],hotLines=[],newsLines=[];
  for(const p of hotPlatforms){
    if(p.stale)continue;
    for(const item of (p.items||[]).slice(0,10)){
      const url=publicLink(item.url);
      if(!url||!item.title)continue;
      const id='H'+(hotLines.length+1);
      index.push({id,title:item.title,titleZh:item.titleZh,source:p.name,url});
      hotLines.push(`[${id}] ${p.name} #${item.rank}: ${item.title}`);
    }
  }
  for(const cat of newsCategories)for(const sub of cat.subs){
    if(sub.stale)continue;
    for(const item of sub.items.slice(0,5)){
      const url=publicLink(item.url);
      if(!url||!item.title||newsLines.length>=120)continue;
      const id='N'+(newsLines.length+1);
      const source=item.source||sub.name;
      index.push({id,title:item.title,titleZh:item.titleZh,source,url});
      newsLines.push(`[${id}] ${cat.name}/${sub.name} · ${source}: ${item.title}`);
    }
  }
  const dataText='【热榜与讨论，需核验】\n'+hotLines.join('\n')+'\n\n【新闻标题】\n'+newsLines.join('\n');
  return {index,dataText};
}

export function archiveLine(ds,it,evidenceMap){
  const refs=[];
  for(const s of Array.isArray(it.sources)?it.sources:[]){
    if(!s?.source||!s.title||!publicLink(s.url))continue;
    const id='R'+(evidenceMap.size+1);
    evidenceMap.set(id,s);
    refs.push(id+' '+s.source);
    if(refs.length>=6)break;
  }
  return `[${ds} 总榜·${it.importance||'?'}分] ${it.topic} —— ${it.overview||''} | 依据编号: ${refs.join(', ')||'无'}`;
}

export function resolveCitations(ids,index,limit=6){
  const seen=new Set(),out=[];
  for(const id of Array.isArray(ids)?ids:[]){
    if(typeof id!=='string')continue;
    const row=index.get(id.trim());
    const url=publicLink(row?.url);
    if(!url||seen.has(url)||!row.title||!row.source)continue;
    seen.add(url);
    out.push({title:String(row.title).slice(0,120),source:row.source,url});
    if(out.length===limit)break;
  }
  return out;
}
