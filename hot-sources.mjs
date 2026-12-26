import {parseRSS, publicLink, gnewsUrl} from './rss.mjs';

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
// Reddit 原生 API 未获授权时，用 Google 新闻收录的 Reddit 帖子作真实可点击的替代视图：
// 按社区逐条查询、轮流出条；标题/链接来自 Google 新闻，不冒称 Reddit 原榜票数。
export const redditGnewsSubs=[
  'technology','worldnews','science','artificial','LocalLLaMA','singularity','gaming','pcgaming',
  'Steam','todayilearned','Futurology','movies','anime','programming','selfhosted','personalfinance'
];
const redditGnewsAge=3*86400000;
export function redditGnewsRows(entries,sub,now=Date.now()){
  const rows=[];
  for(const e of entries||[]){
    const url=publicLink(e?.url);
    if(!url||!/^https:\/\/news\.google\.com\/rss\/articles\//.test(url)) continue;
    const title=String(e?.title||'').replace(/\s*[-–—]\s*Reddit\s*$/i,'').replace(/\s+/g,' ').trim();
    if(!title||/nsfw|porn|gonewild/i.test(title)) continue;
    const t=Date.parse(e?.publishedAt);
    if(!Number.isFinite(t)||now-t>redditGnewsAge||t-now>3600000) continue;
    rows.push({title,url,community:'r/'+sub,publishedAt:new Date(t).toISOString(),hot:''});
  }
  return rows;
}
export function interleaveReddit(groups){
  const rows=[],seen=new Set();
  const width=Math.max(0,...groups.map(g=>g.length));
  for(let round=0;round<width;round++){
    for(const g of groups){
      const r=g[round];
      if(!r) continue;
      const key=r.title.toLowerCase();
      if(seen.has(key)) continue;
      seen.add(key);rows.push(r);
      if(rows.length>=60) return rows;
    }
  }
  return rows;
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

// 仅已获授权的应用使用 OAuth。原榜的链接指向讨论，避免把外链或 HN 分数当成 Reddit 口径。
export async function redditBoard({readJSON,readText,clientId,clientSecret,now=Date.now(),gnewsDelayMs=1500}) {
  const page='https://www.reddit.com/r/technology+worldnews+science/';
  let note='未配置获批的 Reddit API 访问';
  if(clientId && clientSecret){
    const ua={'User-Agent':'node:infodiff:17 (https://github.com/wuge1481/infodiff)'};
    try {
      const token=await readJSON('https://www.reddit.com/api/v1/access_token',{
        method:'POST',redirect:'error',body:'grant_type=client_credentials',
        headers:{...ua,Authorization:'Basic '+Buffer.from(clientId+':'+clientSecret).toString('base64'),'Content-Type':'application/x-www-form-urlencoded'}
      });
      if(!token?.access_token||typeof token.access_token!=='string')throw Error('OAuth');
      const data=await readJSON('https://oauth.reddit.com/r/technology+worldnews+science/hot?limit=25',{
        headers:{...ua,Authorization:'Bearer '+token.access_token},redirect:'error'
      });
      const rows=[];
      for(const [i,entry] of (data?.data?.children||[]).entries()){
        const p=entry?.data;
        if(!p||p.over_18||p.stickied||p.removed_by_category||typeof p.title!=='string'||!p.title.trim())continue;
        const m=String(p.permalink||'').match(/^\/r\/(technology|worldnews|science)\/comments\/([a-z0-9]+)\//i);
        if(!m)continue;
        rows.push({title:p.title,url:'https://www.reddit.com'+m[0],rank:i+1,community:'r/'+m[1],
          hot:Number.isFinite(p.score)?'▲'+p.score:''});
      }
      if(rows.length)return {rows,extra:{url:page,description:'Reddit 科技、世界新闻与科学社区的 Hot 原榜，保留原始顺序。'}};
      note='原榜没有可显示的讨论';
    }catch{note='本轮未能取得已授权的原榜'}
  }
  if(typeof readText==='function'){
    try{
      const groups=[];
      let limited=false;
      for(const [i,sub] of redditGnewsSubs.entries()){
        if(i&&gnewsDelayMs>0)await new Promise(r=>setTimeout(r,gnewsDelayMs));
        let xml;
        try{xml=await readText(gnewsUrl({gnews:'site:reddit.com/r/'+sub+' when:2d',hl:'en-US',gl:'US'}));}
        catch(e){
          // 收到限流或服务暂停，保留已取到的社区，不再发起其余社区请求。
          if(/^HTTP (429|503)$/.test(e.message)||e.deferred){limited=true;break;}
          continue;
        }
        const rows=redditGnewsRows(parseRSS(xml),sub,now);
        if(rows.length)groups.push(rows);
      }
      const rows=interleaveReddit(groups);
      if(rows.length)return {rows,extra:{url:'https://news.google.com/search?q=site%3Areddit.com&hl=en-US&gl=US&ceid=US:en',
        description:note+'。以下是 Google 新闻近 3 天收录的 Reddit 帖子（'+groups.length+' 个社区轮流出条；标题、时间与链接来自 Google 新闻，不含票数与评论数），点击标题可查看收录页。'}};
      note+=limited?'（Google 新闻暂缓请求，改用 HN 备用视图）':'（Google 新闻暂无 Reddit 收录，改用 HN 备用视图）';
    }catch{note+='（Google 新闻 Reddit 收录本轮失败，改用 HN 备用视图）';}
  }
  const rows=redditMentions(await readJSON(redditIndex),now);
  return {rows,extra:{name:'Reddit 讨论 · HN 收录',alternate:true,
    url:'https://hn.algolia.com/?query=reddit.com&sort=byDate&type=story&searchBy=url',
    description:note+'。以下是 Hacker News 近 14 天收录的 Reddit 讨论，标题、时间和分数来自 HN。点击标题查看原帖。'}};
}
