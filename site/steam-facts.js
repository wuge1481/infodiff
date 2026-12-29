// 同一套规则供抓取任务和旧快照阅读器使用。只读公开栏目，不读取个人库或账号会话。
const rows=value=>Array.isArray(value)?value:[];
const clean=(s,max=110)=>typeof s==='string'?s.replace(/https?:\/\/\S+/gi,'')
  .replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g,'').replace(/\s+/g,' ').trim().slice(0,max):'';
function newsItems(categories){
  const possible=[];
  for(const cat of rows(categories))for(const sub of rows(cat?.subs)){
    if(sub?.stale||sub?.id!=='esports'&&!/游戏|电竞|新游/.test(sub?.name))continue;
    for(const item of rows(sub.items)){
      const title=clean(item?.titleZh)||clean(item?.title);
      const summary=clean(item?.summaryZh)||clean(item?.summary);
      const source=clean(item?.source,38)||clean(sub.name,38);
      let url;
      try{url=new URL(item.url)}catch{continue}
      if(!/^https?:$/.test(url.protocol)||url.username||url.password||!source||title.length<5||
        /导购|优惠券|选购|不踩坑|领券|买[哪什]|哪个画质|广告|返利/.test(title))continue;
      if(!/\p{Script=Han}/u.test(title)||!/\p{Script=Han}/u.test(summary)||
         summary.length<14||summary.startsWith(title.slice(0,18))||title.startsWith(summary.slice(0,18)))continue;
      possible.push({topic:title,overview:summary,category:'动态',sources:[{title,source,url:url.href}]});
    }
  }
  const used=new Set(),items=[];
  for(const item of possible){
    const {title,source,url}=item.sources[0];
    if([title,source,url].some(k=>used.has(k)))continue;
    for(const k of [title,source,url])used.add(k);
    items.push(item);
    if(items.length===2)break;
  }
  return items;
}
const price=g=>Number.isFinite(g.price)&&g.price>0?g.price:null;
const percent=g=>Number.isInteger(g.discount)&&g.discount>=1&&g.discount<=100&&
  Number.isFinite(g.original)&&g.original>g.price&&(price(g)||g.price===0&&g.discount===100)?g.discount:0;
function label(g,category){
  const words=[clean(g.name,80)];
  if(category==='预告'){
    if(clean(g.release,40))words.push(clean(g.release,40));
  }else if(g.free===true)words.push('免费');
  else if(!g.price&&percent(g)===100)words.push('限时免费');
  else if(price(g)){
    words.push('¥'+g.price);
    if(percent(g))words.push('降价 '+g.discount+'%');
  }
  return words.join(' · ');
}
export function sourceBrief(store,categories=[]){
  const items=[],used=new Set();
  for(const [field,category,section,heading] of [
    ['specials','折扣','特价','本期特价精选'],
    ['newReleases','新品','新品','新上架游戏'],
    ['comingSoon','预告','即将推出','即将推出的游戏']
  ]){
    const games=rows(store?.[field]).filter(g=>Number.isSafeInteger(g?.appid)&&g.appid>0&&
        g.appid<=4294967295&&clean(g.name,80));
    if(field==='specials')games.sort((a,b)=>percent(b)-percent(a));
    const sources=[];
    for(const g of games){
      if(used.has(g.appid))continue;
      used.add(g.appid);
      sources.push({source:'Steam '+section,title:label(g,category),url:'https://store.steampowered.com/app/'+g.appid+'/'});
      if(sources.length===3)break;
    }
    if(sources.length)items.push({topic:heading,category,overview:sources.map(s=>s.title).join('　/　'),sources});
  }
  items.push(...newsItems(categories));
  if(!items.length)return null;
  return {method:'sources',asOf:store?.updatedAt||null,
    summary:'根据公开来源整理。'+(used.size?'价格和发售安排以商店页面为准。':''),items};
}
