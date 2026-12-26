// 特定发布渠道的字段映射。仅接收已配置的公开列表，不跟随返回值去请求其他接口。
const rows = value => Array.isArray(value) ? value : [];
const dayMs = 86400000;

function calendarDay(day) {
  return typeof day==='string' && /^\d{4}-\d\d-\d\d$/.test(day) &&
    Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0,10)===day;
}

// 两个索引都只接受 Nature Reviews Drug Discovery 本刊的 DOI 和正式出版日。
// Europe PMC 的 firstPublicationDate 可能来自纸刊月份。只用明确的电子出版日。
function journal(payload,crossref) {
  const articles=[];
  for (const row of rows(crossref ? payload?.message?.items : payload?.resultList?.result)) {
    if (!row) continue;
    const journal=row.journalInfo?.journal;
    const ids=crossref ? rows(row.ISSN) : [journal?.issn,journal?.essn];
    if (!ids.some(id=>id==='1474-1776'||id==='1474-1784')) continue;
    if (crossref && row.type!=='journal-article') continue;
    const id=String(crossref?row.DOI:row.doi).match(/^10\.1038\/([sd]41573-\d{3}-\d{5}-[0-9a-z])$/i)?.[1];
    const parts=row['published-online']?.['date-parts']?.[0];
    const day=crossref ? rows(parts).map(n=>String(n).padStart(2,'0')).join('-') : row.electronicPublicationDate;
    if (!id || !calendarDay(day)) continue;
    articles.push({
      title:crossref?rows(row.title)[0]:row.title,
      url:'https://www.nature.com/articles/'+id.toLowerCase(),publishedAt:day
    });
  }
  return articles;
}

function who(payload,zh,now) {
  const items=[];
  for (const record of rows(payload?.value)) {
    const slug=record?.ItemDefaultUrl, time=record?.PublicationDateAndTime;
    if (typeof slug!=='string' || !/^\/\d\d-\d\d-\d{4}-[A-Za-z0-9][\w.()'-]{0,499}$/.test(slug)) continue;
    const [,d,m,y]=slug.match(/^\/(\d\d)-(\d\d)-(\d{4})-/);
    const day=y+'-'+m+'-'+d;
    if (!calendarDay(day) || typeof time!=='string' || !calendarDay(time.slice(0,10)) ||
        !/T\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(time)) continue;
    const at=Date.parse(time);
    // 旧文修改不能变成新发布。标题页日期允许时区造成的一天差异。
    if (!Number.isFinite(at) || at>now || Math.abs(at-Date.parse(day))>=2*dayMs) continue;
    items.push({title:record.Title, url:'https://www.who.int'+(zh?'/zh':'')+'/news/item'+slug,
      publishedAt:new Date(at).toISOString(), lang:zh?'zh':'en'});
  }
  return items;
}

const visibleMarkup=text=>text.replace(/<!--[\s\S]*?-->|<(script|style|template)\b[^>]*>[\s\S]*?<\/\1>/gi,'');

function solidot(text,now) {
  const items=[];
  for (const card of visibleMarkup(text).split(/<div\s+class=["']block_m["']\s*>/i).slice(1)) {
    const head=card.split(/<div\s+class=["']p_content["']/i,1)[0];
    const heading=head.match(/<h2>([\s\S]*?)<\/h2>/i)?.[1];
    const link=heading?.match(/<a\s+href=["']\/story\?sid=([1-9]\d{0,10})["']\s*>([^<]+)<\/a>\s*$/i);
    const time=head.match(/发表于\s*(\d{4})年(\d\d)月(\d\d)日\s+(\d\d)时(\d\d)分/);
    if (!link || !time) continue;
    const [,year,month,day,hour,minute]=time;
    const date=year+'-'+month+'-'+day;
    if (!calendarDay(date) || Number(hour)>23 || Number(minute)>59) continue;
    const at=Date.parse(date+'T'+hour+':'+minute+':00+08:00');
    if (at>now) continue;
    items.push({title:link[2],url:'https://www.solidot.org/story?sid='+link[1],publishedAt:new Date(at).toISOString()});
  }
  return items;
}

function people(text) {
  const html=visibleMarkup(text);
  const items=[];
  // 保留 HTTPS 首页实际给出的时政原文地址，仅接受该频道的日期型文章路径。
  for (const [,attrs,body] of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi)) {
    const url=attrs.match(/\shref\s*=\s*["'](https?:\/\/politics\.people\.com\.cn\/n1\/\d{4}\/\d{4}\/c\d+-\d+\.html)["']/i)?.[1];
    if (!url) continue;
    const [,y,m,d]=url.match(/\/n1\/(\d{4})\/(\d\d)(\d\d)\//i);
    const day=y+'-'+m+'-'+d;
    if (calendarDay(day)) items.push({url,title:body,publishedAt:day});
  }
  return items;
}

// 采用正式发布时刻，排除每天更新的 next、草稿、测试版及重新编辑的旧说明。
function mdnReleases(payload,npm,now) {
  const prefix='https://github.com/mdn/browser-compat-data/releases/tag/';
  const pkg='@mdn/browser-compat-data';
  if (npm && payload?.name!==pkg) return [];
  const releases=npm ? Object.entries(payload.time||{}).map(([version,time])=>({
    tag_name:'v'+version, published_at:time, valid:payload.versions?.[version]?.name===pkg
  })) : rows(payload);
  return releases.flatMap(row=>{
    const tag=row?.tag_name, time=row?.published_at;
    if (typeof tag!=='string' || !/^v\d+\.\d+\.\d+$/.test(tag)) return [];
    if (npm ? !row.valid : row.draft!==false || row.prerelease!==false || row.html_url!==prefix+tag) return [];
    if (typeof time!=='string' || !calendarDay(time.slice(0,10)) || !Number.isFinite(Date.parse(time)) || Date.parse(time)>now) return [];
    const url=npm?'https://www.npmjs.com/package/'+pkg+'/v/'+tag.slice(1):row.html_url;
    const refs=[...String(row.body||'').matchAll(/^- `([\w.-]{2,76})`/gm)].slice(0,3).map(m=>m[1]);
    return [{url,title:'MDN 浏览器兼容性数据 '+tag,publishedAt:new Date(time).toISOString(),lang:'zh',
      summary:refs.length?'涉及的兼容性条目包括 '+refs.join('、')+'。':''}];
  });
}

export function channelItems(format,text,now,cleanTitle) {
  let records;
  switch (format) {
    case 'mdn-releases': case 'mdn-npm': records=mdnReleases(JSON.parse(text),format==='mdn-npm',now);break;
    case 'solidot': records=solidot(text,now);break;
    case 'people-politics': records=people(text);break;
    case 'who': case 'who-zh': records=who(JSON.parse(text),format==='who-zh',now);break;
    case 'nrd-pmc': case 'nrd-crossref': records=journal(JSON.parse(text),format==='nrd-crossref');break;
    default: return null;
  }
  const today=new Date(now+8*3600000).toISOString().slice(0,10);
  return records.flatMap(item=>{
    const title=typeof item.title==='string'?cleanTitle(item.title).slice(0,300):'';
    if (!title || item.publishedAt.slice(0,10)>today) return [];
    return [{summary:'',...item,title}];
  });
}
