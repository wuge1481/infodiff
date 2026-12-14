// 按原站顺序展示，点赞、推荐和评分仅作补充，不据此重排。
export const cnPlatforms = [
  { id:'thepaper', name:'澎湃热榜', kind:'cn', url:'https://www.thepaper.cn/',
    description:'澎湃新闻首页热榜，附文章点赞数。' },
  { id:'cnblogs', name:'博客园 10 天推荐榜', kind:'cn', url:'https://www.cnblogs.com/aggsite/topdiggs',
    description:'博客园最近 10 天推荐排行，附推荐次数。' },
  { id:'taptap', name:'TapTap 安卓热门榜', kind:'cn', url:'https://www.taptap.cn/top/download',
    description:'TapTap 安卓热门榜，按站内热门名次展示。' },
  { id:'bangumi-anime', name:'Bangumi 动画总榜', kind:'cn', url:'https://bangumi.tv/anime/browser?sort=rank',
    description:'番组计划动画总排名，附用户评分，覆盖历年作品。' },
  { id:'zhihu-daily', name:'知乎日报 · 最新', kind:'cn', url:'https://daily.zhihu.com/',
    description:'知乎日报最新一期的选文，按原刊顺序展示，附期刊日期。' },
];

const options = {timeoutMs:10000};
const number = value => /^\d{1,15}$/.test(String(value)) && Number.isSafeInteger(+value);
const idOK = value => number(value) && +value > 0;
const entities = {amp:'&', quot:'"', apos:"'", lt:'<', gt:'>', nbsp:' '};
function titleText(text) {
  if (typeof text !== 'string') return '';
  return text.replace(/&(amp|quot|apos|lt|gt|nbsp|#\d{1,6}|#x[\da-f]{1,5});/gi, (_,key) => {
    if (key[0] !== '#') return entities[key.toLowerCase()];
    return String.fromCodePoint(Number(key.slice(1).replace(/^x/i,'0x')));
  }).replace(/\s+/g,' ').trim().slice(0,240);
}

function blogs(html) {
  const rows = [];
  for (const [,body] of html.matchAll(/<article\b[^>]*class="post-item"[^>]*>([\s\S]*?)<\/article>/gi)) {
    const link = body.match(/<a\b[^>]*class="post-item-title"[^>]*href="(https:\/\/www\.cnblogs\.com\/[\w.-]+\/p\/\d+[^"\s]*)"[^>]*>([^<]+)<\/a>/i);
    if (!link) continue;
    const count = body.match(/id="digg_count_\d+"[^>]*>\s*(\d+)\s*</)?.[1];
    rows.push({title:link[2],url:link[1],hot:number(count) ? count+' 推荐' : ''});
  }
  return rows;
}

function tapTap(html) {
  const rows = [];
  // 页面同时包含预约榜和其它分类，按热门榜的原站标识及对应游戏 ID 选卡片。
  for (const [,app,body] of html.matchAll(/<a\b[^>]*href="\/app\/(\d+)\?os=android"[^>]*data-scroll-restore-anchor="hot:\1"[^>]*>([\s\S]*?)<\/a>/g)) {
    const rank = body.match(/class="ranking-card__rank-number"[^>]*>(\d+)</)?.[1];
    const title = body.match(/<span class="ranking-card__title(?: [^"]*)?"[^>]*>([^<]+)<\/span>/)?.[1];
    if (idOK(app) && idOK(rank)) rows.push({rank:+rank,title,url:'https://www.taptap.cn/app/'+app+'?os=android',hot:'安卓热门'});
  }
  return rows;
}

function anime(html) {
  const rows = [];
  for (const [,body] of html.matchAll(/<li\b[^>]*id="item_\d+"[^>]*>([\s\S]*?)<\/li>/g)) {
    const link = body.match(/<a href="\/subject\/(\d+)" class="l">([^<]+)<\/a>/);
    const rank = body.match(/<span class="rank"><small>Rank\s*<\/small>(\d+)<\/span>/)?.[1];
    if (!link || !idOK(rank) || !idOK(link[1])) continue;
    const score = body.match(/<small class="fade">(\d+(?:\.\d+)?)<\/small>/)?.[1];
    rows.push({rank:+rank,title:link[2],url:'https://bangumi.tv/subject/'+link[1],hot:score && +score<=10 ? score+' 分' : ''});
  }
  return rows;
}

// 两个同站入口提供同一期数据。只在它们都不可用时读取公开首页的正文链接。
async function zhihuDaily(readJSON,readText) {
  for(const host of ['daily.zhihu.com','news-at.zhihu.com']) {
    try {
      const issue=await readJSON('https://'+host+'/api/4/news/latest',options);
      if(!Array.isArray(issue?.stories)||!/^\d{8}$/.test(issue.date)) continue;
      const date=String(issue.date).replace(/(\d{4})(\d{2})(\d{2})/,'$1-$2-$3');
      if(!Number.isFinite(Date.parse(date))||!new Date(date).toISOString().startsWith(date)) continue;
      const rows=issue.stories.filter(r=>idOK(r?.id)&&titleText(r.title)).map(r=>({
        title:r.title,url:'https://daily.zhihu.com/story/'+r.id,hot:date+' 选文'
      }));
      if(rows.length) return rows;
    } catch { /* 尝试下一个公开入口 */ }
  }
  if(!readText) return [];
  const html=await readText('https://daily.zhihu.com/',options);
  if(typeof html!=='string'||html.length>2_000_000) return [];
  const rows=[];
  for(const [,id,body] of html.matchAll(/<a\b[^>]*href="\/story\/(\d+)"[^>]*>([\s\S]*?)<\/a>/g)) {
    const title=body.match(/<span class="title">([^<]+)<\/span>/)?.[1];
    if(idOK(id)&&title) rows.push({title,url:'https://daily.zhihu.com/story/'+id,hot:'官网首页选文'});
  }
  return rows;
}

export async function cnItems(id, { readJSON, readText, limit = 15 }) {
  const platform = cnPlatforms.find(p => p.id === id);
  if (!platform || !Number.isSafeInteger(limit) || limit < 1) return [];
  let rows;
  if (id === 'thepaper') {
    const news = (await readJSON('https://cache.thepaper.cn/contentapi/wwwIndex/rightSidebar', options))?.data?.hotNews;
    if (!Array.isArray(news)) return [];
    rows = news.filter(n => idOK(n?.contId)).map(n => ({
      title:n.name, url:'https://www.thepaper.cn/newsDetail_forward_'+n.contId,
      hot:number(n.praiseTimes) ? n.praiseTimes+' 赞' : '',
    }));
  } else if (id === 'zhihu-daily') {
    rows=await zhihuDaily(readJSON,readText);
  } else {
    const html = await readText(platform.url, options);
    if (typeof html !== 'string' || html.length > 2_000_000) return [];
    rows = id === 'cnblogs' ? blogs(html) : id === 'taptap' ? tapTap(html) : anime(html);
  }
  const seen = new Set(), items = [];
  for (const row of rows) {
    const title = titleText(row.title);
    if (!title || seen.has(row.url)) continue;
    seen.add(row.url);
    items.push({rank:items.length+1,...row,title});
    if (items.length === limit) break;
  }
  return items;
}
