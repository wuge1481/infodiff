import {parseRSS, publicLink} from './rss.mjs';

export function platformResult(p,rows,limit=15,extra={}) {
  const seen=new Set(),items=[];
  for(const row of rows) {
    const url=publicLink(row?.url);
    const title=typeof row?.title==='string'?row.title.trim():'';
    if(!url||!title||seen.has(url)) continue;
    seen.add(url);
    items.push({...row,title,url,rank:Number.isInteger(row.rank)&&row.rank>0?row.rank:items.length+1});
    if(items.length>=limit) break;
  }
  if(!items.length) throw new Error('没有有效条目');
  const {id,name,kind,url,description}=p;
  return {id,name,kind,url,description,...extra,items,stale:false,updatedAt:new Date().toISOString()};
}

export function trendRows(xml,geo='US') {
  return parseRSS(xml).map(({title,traffic},index)=>({
    title, rank:index+1, hot:traffic,
    url:'https://trends.google.com/trends/explore?date=now%201-d&geo='+encodeURIComponent(geo)+'&q='+encodeURIComponent(title)
  }));
}

// 备用视图只接受 HN 索引中的 Reddit 帖子。它的分值、标题和收录日均来自 HN。
export const redditIndex='https://hn.algolia.com/api/v1/search_by_date?tags=story&restrictSearchableAttributes=url&query=reddit.com&hitsPerPage=100';
export function redditMentions(data,now=Date.now()) {
  const posts=new Map();
  const hits=Array.isArray(data?.hits)?data.hits:[];
  for(const hit of hits) {
    const link=publicLink(hit?.url);
    if(!link||typeof hit.title!=='string'||!hit.title.trim()) continue;
    const u=new URL(link);
    if(!/^(?:(?:www|old|np|new|m)\.)?reddit\.com$/i.test(u.hostname)) continue;
    const path=u.pathname.match(/^\/r\/([\w]+)\/comments\/([a-z0-9]+)(?:\/|$)/i);
    if(!path || /nsfw|porn|gonewild/i.test(path[1]+' '+hit.title)) continue;
    const collected=Date.parse(hit.created_at);
    if(!Number.isFinite(collected)||now-collected>14*86400000||now<collected) continue;
    const points=Number.isFinite(hit.points)?hit.points:0;
    const post=path[2].toLowerCase();
    if(posts.has(post)&&posts.get(post).points>=points) continue;
    const url='https://www.reddit.com/r/'+path[1]+'/comments/'+post+'/';
    posts.set(post,{title:hit.title,url,hot:'HN ▲'+points,points,collected,community:'r/'+path[1],
      discussion:Number.isSafeInteger(Number(hit.objectID))?'https://news.ycombinator.com/item?id='+hit.objectID:''});
  }
  return [...posts.values()].sort((a,b)=>b.points-a.points||b.collected-a.collected)
    .map(({points,collected,...it},i)=>({...it,rank:i+1,publishedAt:new Date(collected).toISOString()}));
}
export function mergeHot(fresh,old) {
  const previous=new Map((old?.platforms||[]).map(p=>[p.id,p]));
  return fresh.map(p=>{
    if(p.items.length) return p;
    const last=previous.get(p.id);
    if(!last?.items?.length) return {...p,stale:true};
    // 沿用上次内容时，保留它的来源和首次采集日期，勿给旧榜重新计时。
    return {...last,stale:true,error:p.error,
      updatedAt:last.updatedAt||(!last.stale?old.updatedAt:null)};
  });
}
