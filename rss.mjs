import {natureRecord} from './site/nature.js';
import {channelItems} from './news-channels.mjs';

// 只取订阅中明确返回的条目；不会把订阅导航或登录页面当成新闻。
export function decodeEntities(s) {
  return String(s).replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&nbsp;/g, ' ')
    .replace(/&#(x[\da-f]+|\d+);/gi, (_,n)=>{
      const code=/^x/i.test(n)?parseInt(n.slice(1),16):Number(n);
      return code>0 && code<=0x10ffff && (code<0xd800||code>0xdfff)?String.fromCodePoint(code):'�';
    });
}
export function publicLink(value,base) {
  if(typeof value!=='string'||!value.trim()||value.trim().startsWith('#')) return '';
  try {
    const u=new URL(value.trim(),base);
    if(!/^https?:$/.test(u.protocol)||u.username||u.password) return '';
    return u.href;
  } catch {return ''}
}
const clean=s=>s.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();
function cleanSummary(raw) {
  let s = clean(raw);
  if (!s) return '';
  // 清理 Hacker News RSS 固定元数据模板（避免浪费翻译额度及污染阅读摘要）
  if (/^Article URL:\s*\S+[\s\S]*Comments URL:/i.test(s)) return '';
  // 清理 WordPress RSS 尾部模板（如 "... The post Title appeared first on ..." 或截断尾巴）
  s = s.replace(/\s*The post\b[\s\S]*?(?:appeared first on\b[\s\S]*|[….]\s*)$/i, '').trim();
  return s;
}
const body=(s,name)=>s.match(new RegExp('<'+name+'(?:\\s[^>]*)?>([\\s\\S]*?)<\\/'+name+'>','i'))?.[1]||'';
const tag=(s,name)=>decodeEntities(body(s,name)).trim();
const attr=(s,name)=>decodeEntities(s.match(new RegExp('\\s'+name+'\\s*=\\s*["\\x27]([^"\\x27]*)["\\x27]','i'))?.[1]||'');
function linkFor(block,base) {
  const links=block.match(/<link\b[^>]*>/gi)||[];
  for(const l of links) {
    const rel=attr(l,'rel');
    if(rel&&rel!=='alternate') continue;
    const href=publicLink(attr(l,'href'),base);
    if(href) return href;
  }
  const link=tag(block,'link');
  if(link) return publicLink(link,base);
  const guid=tag(block,'guid')||tag(block,'id');
  return publicLink(guid)||publicLink(attr(block.split('>')[0],'rdf:about'),base);
}
export function parseRSS(xml,base) {
  const out=[];
  const blocks=xml.match(/<(item|entry)(?=[\s>])[^>]*>[\s\S]*?<\/\1>/gi)||[];
  for(const b of blocks) {
    const title=clean(tag(b,'title')),url=linkFor(b,base);
    if(!title||!url) continue;
    const summary=cleanSummary(tag(b,'description')||tag(b,'summary')||tag(b,'content:encoded')||tag(b,'content'));
    const date=Date.parse(tag(b,'pubDate')||tag(b,'published')||tag(b,'updated')||tag(b,'dc:date'));
    const publisher=publicLink(attr(b.match(/<source\b[^>]*>/i)?.[0]||'','url'));
    out.push({title,url,summary:summary.length>220?summary.slice(0,220)+'…':summary,
      publishedAt:Number.isFinite(date)?new Date(date).toISOString():null,
      publisher,traffic:clean(tag(b,'ht:approx_traffic'))});
  }
  return out;
}
export function gnewsUrl({gnews,hl='zh-CN',gl='CN'}) {
  const ceid=gl+':'+(hl.startsWith('zh')?'zh-Hans':'en');
  return 'https://news.google.com/rss/search?q='+encodeURIComponent(gnews)+'&hl='+hl+'&gl='+gl+'&ceid='+ceid;
}
function fromDomain(url,domain) {
  if(!url) return false;
  const host=new URL(url).hostname;
  return host===domain||host.endsWith('.'+domain);
}
const maxAge=30*86400000;
function wallstreet(text) {
  const state=text.match(/<script[^>]*>\s*__SSR__\s*=\s*([\s\S]*?)\s*;?\s*<\/script>/i);
  const list=state?JSON.parse(state[1])?.state?.default?.children?.default?.data?.items:JSON.parse(text)?.data?.items;
  if(!Array.isArray(list)) return [];
  return list.flatMap(({resource_type,resource:r})=>{
    const url=publicLink(r?.uri);
    if(resource_type!=='article'||!url||!fromDomain(url,'wallstreetcn.com')||
        !r.title?.trim()||!Number.isSafeInteger(r.display_time)) return [];
    const date=new Date(r.display_time*1000);
    if(!Number.isFinite(date.valueOf())) return [];
    return [{title:clean(r.title),url,summary:clean(String(r.content_short||'')).slice(0,220),publishedAt:date.toISOString()}];
  });
}
// 两个栏目复用原站首页。只取公开文章字段，不转存作者资料或原始响应。
export const geekParkApi='https://mainssl.geekpark.net/api/v2';
export function geekParkPosts(text,now=Date.now()){
  const rows=JSON.parse(text)?.homepage_posts;
  if(!Array.isArray(rows))return [];
  const seen=new Set(),posts=[];
  for(const item of rows){
    const p=item?.post;
    if(!p||p.state!=='published'||p.hidden||!Number.isSafeInteger(p.id)||p.id<=0||seen.has(p.id))continue;
    const date=Date.parse(p.published_at);
    const title=typeof p.title==='string'?clean(decodeEntities(p.title)):'';
    if(!title||!Number.isFinite(date)||date>now||now-date>maxAge)continue;
    seen.add(p.id);
    posts.push({title,url:'https://www.geekpark.net/news/'+p.id,publishedAt:new Date(date).toISOString(),
      summary:clean(decodeEntities(p.abstract||'')).slice(0,220),
      hot:Number.isSafeInteger(p.views)&&p.views>=0?'👀 '+p.views:''});
  }
  return posts;
}
function readList(text,attempt,now,index,accept) {
  const {url,domain,format,publisher,dated}=attempt;
  let rows;
  if(format==='wallstreet') rows=wallstreet(text);
  else if(format==='geekpark') rows=geekParkPosts(text,now);
  else rows=channelItems(attempt,text,now,title=>clean(decodeEntities(title)),index)??parseRSS(text,url);
  const seen=new Set();
  let newestOld='';
  const list=rows.filter(it=>{
    if(fromDomain(it.url,'fiercepharma.com')&&/^\/(resource|sponsored|premium)\//i.test(new URL(it.url).pathname)) return false;
    if(it.url===url||seen.has(it.url)||!accept(it)) return false;
    if(publisher&&!fromDomain(it.url,publisher))return false;
    if((publisher||dated)&&(!it.publishedAt||!it.url.startsWith('https://')))return false;
    if(attempt.journalCode&&natureRecord(it.url)?.code!==attempt.journalCode)return false;
    if(attempt.paths&&!attempt.paths.some(path=>new URL(it.url).pathname.startsWith(path)))return false;
    if(publisher==='ign.com'&&!new URL(it.url).pathname.startsWith('/articles/'))return false;
    // 索引的发布方字段仅能证明该索引自己的跳转链接，不能为任意外链背书。
    if(domain&&!fromDomain(it.url,domain)&&!(fromDomain(it.url,'news.google.com')&&fromDomain(it.publisher,domain))) return false;
    if(it.publishedAt) {
      const age=now-Date.parse(it.publishedAt);
      if(age>maxAge) {
        if(it.publishedAt>newestOld) newestOld=it.publishedAt;
        return false;
      }
      if(age< -86400000 || ((publisher||dated) && age<0)) return false;
    }
    seen.add(it.url);
    return true;
  }).sort((a,b)=>(b.publishedAt||'').localeCompare(a.publishedAt||''));
  const error=newestOld?'最新有效日期 '+newestOld.slice(0,10)+'，已超过 30 天':
    /^\s*(?:<!doctype html|<html[\s>])/i.test(text)?'返回网页，未取得订阅':'没有近期有效条目';
  return {list,error};
}
const reason=e=>e.journalPause?'索引暂缓请求，等待恢复':e.deferred&&/^HTTP (429|503)$/.test(e.message)?'Google 新闻暂缓请求（'+e.message+'）':
  /^HTTP \d{3}$/.test(e.message)?e.message:
  ['TimeoutError','AbortError'].includes(e.name)?'请求超时':e instanceof SyntaxError?'返回内容格式异常':'暂时无法连接';

function channels(feed) {
  const api=feed.format==='wallstreet'||feed.format==='geekpark';
  const first={...feed,url:feed.url||gnewsUrl(feed),via:feed.via||(api?'原站接口':feed.url?'RSS':'Google 新闻'),
    domain:feed.gnews?.match(/^site:([\w.-]+)(?:\s|$)/)?.[1]};
  const attempts=[first,...(feed.alternates||[])];
  if(feed.syndicated&&feed.publisher) attempts.push({url:feed.syndicated,publisher:feed.publisher,via:'发行方 RSS · FeedBurner',syndicated:true});
  if(feed.mirror) attempts.push({url:feed.mirror,format:feed.format,via:'原站网页'});
  if(feed.fallback) attempts.push({
    url:gnewsUrl({...feed,gnews:['site:'+feed.fallback,feed.keywords].filter(Boolean).join(' ')}),
    domain:feed.fallback,via:'Google 新闻',dated:!!feed.publisher||feed.format==='people-politics'
  });
  return attempts;
}

export async function readFeed(feed,readText,now=Date.now(),accept=()=>true) {
  const attempts=channels(feed);
  const report={name:feed.name,url:attempts[0].home||attempts[0].url,via:attempts[0].via,count:0};
  const read=async attempt=>{
    const text=await readText(attempt.url,{timeoutMs:10000,encoding:attempt.encoding});
    const index=attempt.format==='mdn-firefox'?await readText(attempt.home,{timeoutMs:10000}):null;
    return readList(text,attempt,now,index,accept);
  };
  for(const [index,attempt] of attempts.entries()) {
    let message;
    try {
      const {list,error}=await read(attempt);
      if(list.length) {
        // 同一条 WHO 新闻如果已有官方中文稿，优先直链中文。翻译缺席时保留英文最新报道。
        if(attempt.format==='who') {
          const zh=attempts.find(a=>a.format==='who-zh');
          if(zh) {
            const other=await read(zh).catch(()=>null);
            const translations=new Map(other?.list.map(row=>[row.url.replace('/zh/news/','/news/'),row]));
            for(const [i,item] of list.entries()) {
              const native=translations.get(item.url);
              if(native) list[i]={...native,publishedAt:item.publishedAt};
            }
          }
        }
        report.count=list.length;
        report.via=attempt.via||'RSS';
        report.url=attempt.home||attempt.url;
        if(index&&!attempt.syndicated) report.backup=true;
        if(attempt.name&&attempt.name!==feed.name) {
          // 跨来源接替须使用实际发布方署名，沿用首选失败信息供状态页与历史链接查询。
          report.name=attempt.name;
          report.error=feed.name+' · '+report.error;
        }
        const items=list.slice(0,attempt.codes?240:12).map(({title,url,summary,publishedAt,lang})=>({
          title,url,summary,publishedAt,source:report.name,
          lang:lang||attempt.lang||feed.lang||(/[\u3400-\u9fff]/.test(title)?'zh':'en'),machineTranslated:false,
          ...(report.via!=='RSS'?{via:report.via}:{})
        }));
        return {report,items};
      }
      message=error;
    } catch(e) {message=reason(e)}
    if(index) report.backupError=message;
    else report.error=message;
  }
  return {report,items:[]};
}

// 先给每个可用来源一个位置，再按轮次补足，避免高频聚合源挤掉低频原站。
export function chooseArticles(results,limit) {
  const queues=results.filter(r=>r.items.length).map(({items})=>{
    // 专题先展示各刊的最近一篇，完整候选保留在论文页。其余来源的顺序不变。
    if(!items[0]?.via?.endsWith('专题选刊'))return items.slice();
    const seen=new Set(),first=[],rest=[];
    for(const item of items){
      const code=natureRecord(item.url)?.code;
      (seen.has(code)?rest:first).push(item);
      seen.add(code);
    }
    return first.concat(rest);
  });
  const urls=new Set(),titles=new Set(),items=[];
  for(let i=0;i<4 && items.length<limit;i++) {
    queues.sort((a,b)=>(b[0]?.publishedAt||'').localeCompare(a[0]?.publishedAt||''));
    for(const queue of queues) {
      while(queue.length&&items.length<limit) {
        const it=queue.shift();
        const key=it.title.normalize('NFKC').toLowerCase().replace(/\s+[-–—]\s+[^-–—]{1,32}$/,'').replace(/\s/g,'');
        if(urls.has(it.url)||titles.has(key)) continue;
        items.push(it);
        urls.add(it.url);
        titles.add(key);
        break;
      }
    }
  }
  return items;
}
// 新闻与社区索引共用一条 Google 新闻队列，其他站点不受影响。
export function pacedReader(readText,gapMs=3000,{clock=Date.now,sleep=ms=>new Promise(r=>setTimeout(r,ms))}={}) {
  let pending=Promise.resolve(), next=0, retries=2, consecutive=0, slow=0, status=429;
  const limited=async(url,opts)=>{
    for(let attempt=0;;attempt++) {
      const wait=next-clock();
      if(wait>30000) throw Object.assign(new Error('HTTP '+status),{deferred:true});
      if(wait>0) await sleep(wait);
      next=clock()+gapMs*(slow>0?2:1);
      try {
        const text=await readText(url,opts);
        consecutive=0;
        if(slow>0) slow--;
        return text;
      } catch(e) {
        if(e.message!=='HTTP 429'&&e.message!=='HTTP 503') throw e;
        status=Number(e.message.slice(-3));
        consecutive++;
        const header=e.retryAfter;
        const after=header&&/^\d+$/.test(header)?Number(header)*1000:Date.parse(header)-clock();
        // 无等待提示时主动降速。连续三次受限，暂停至少一分钟，不逐条空等。
        if(!Number.isFinite(after)||consecutive>1) slow=5;
        const cooldown=consecutive>=3?60000:0;
        const backoff=Number.isFinite(after)?after:6000*consecutive;
        next=clock()+Math.max(gapMs,backoff,cooldown);
        if(attempt||status===503||consecutive>1||retries<=0||next-clock()>30000) throw e;
        retries--;
      }
    }
  };
  return (url,opts)=>{
    if(!url.startsWith('https://news.google.com/')) return readText(url,opts);
    const task=pending.then(()=>limited(url,opts));
    pending=task.catch(()=>{});
    return task;
  };
}

// 期刊元数据与 Google 新闻互不排队。每个服务只允许一个在途请求，
// 限流期间直接切换到另一个索引，不阻塞其余新闻来源。
export function journalReader(readText,{clock=Date.now,sleep=ms=>new Promise(r=>setTimeout(r,ms))}={}) {
  const queues=new Map();
  return (url,opts)=>{
    const host=['https://api.crossref.org/','https://www.ebi.ac.uk/europepmc/','https://api.openalex.org/'].find(prefix=>url.startsWith(prefix));
    if (!host) return readText(url,opts);
    if (!queues.has(host)) queues.set(host,{pending:Promise.resolve(),next:0,blocked:0});
    const lane=queues.get(host);
    const task=lane.pending.then(async()=>{
      if (clock()<lane.blocked) throw Object.assign(new Error('HTTP 429'),{journalPause:true});
      const wait=lane.next-clock();
      if (wait>0) await sleep(wait);
      lane.next=clock()+1100;
      try {
        return await readText(url,{...opts,timeoutMs:23000,headers:{Accept:'application/json','User-Agent':'infodiff/30 (https://github.com/wuge1481/infodiff)'}});
      } catch(e) {
        if (e.message==='HTTP 429'||e.retryAfter) {
          const until=/^\d+$/.test(e.retryAfter)?clock()+Number(e.retryAfter)*1000:Date.parse(e.retryAfter);
          lane.blocked=Math.max(lane.next,Number.isFinite(until)?until:clock()+60000);
        }
        throw e;
      }
    });
    lane.pending=task.catch(()=>{});
    return task;
  };
}

// 只在同一索引后续已恢复时补取先前受限的查询。总共最多五路，每路补取一次。
async function recoverSearch(groups,read,log) {
  const failed=[];
  let eligible=0;
  for(const {sub,results} of groups) {
    for(const [i,feed] of sub.feeds.entries()) {
      const r=results[i].report;
      if(r.count&&r.via==='Google 新闻') eligible=failed.length;
      if(feed.gnews&&!feed.url&&!r.count&&/^HTTP (429|503)$/.test(r.error)) failed.push({feed,results,i});
    }
  }
  for(const {feed,results,i} of failed.slice(0,Math.min(5,eligible))) {
    const fresh=await read(feed);
    if(!fresh.report.count) break;
    results[i]=fresh;
    log('索引恢复后补取 '+feed.name+' '+fresh.report.count+' 条');
  }
}

export async function collectNews(categories,{readText,limit,delay=0,log=()=>{},warn=()=>{},sharedReader,onPapers,journalRead,accept}) {
  const reader=journalRead??journalReader(sharedReader??(delay?pacedReader(readText):readText));
  const output=[],groups=[];
  const now=Date.now();
  const read=feed=>readFeed(feed,reader,now,accept);
  for(const {id,name,icon,subs} of categories) {
    const dest={id,name,icon,subs:[]};
    output.push(dest);
    for(const sub of subs) {
      const results=[];
      // 限制每批请求数，保留配置顺序。单源异常不阻塞其余分类。
      for(let i=0;i<sub.feeds.length;i+=3) {
        const chunk=sub.feeds.slice(i,i+3);
        results.push(...await Promise.all(chunk.map(read)));
        if(delay) await new Promise(resolve=>setTimeout(resolve,delay));
      }
      groups.push({sub,results,dest});
    }
  }
  await recoverSearch(groups,read,log);
  for(const {sub,results,dest} of groups) {
    if(onPapers) for(const {report,items} of results) {
      if(items.some(item=>natureRecord(item.url)))onPapers(report,items);
    }
    const items=chooseArticles(results,limit);
    const sources=results.map(({report})=>{
      const kept=items.filter(it=>it.source===report.name).length;
      const status=report.count?report.via+' '+report.count+' 条，选入 '+kept+' 条':
        report.error+(report.backupError?'，备用 '+report.backupError:'');
      (report.count?log:warn)('新闻 '+report.name+' '+(report.backup?'备用 ':'')+status);
      return {...report,kept};
    });
    dest.subs.push({id:sub.id,name:sub.name,items,sources,stale:!items.length});
  }
  return output;
}
