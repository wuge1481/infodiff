import {natureJournals,natureSources,natureRecord} from './site/nature.js';

// 特定发布渠道的字段映射。仅接收已配置的公开列表，不跟随返回值去请求其他接口。
const rows = value => Array.isArray(value) ? value : [];
const dayMs = 86400000;

function calendarDay(day) {
  return typeof day==='string' && /^\d{4}-\d\d-\d\d$/.test(day) &&
    Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0,10)===day;
}

// 两套独立的出版记录按刊号查询。专题取指定期刊合集，单刊不得回退到全站关键词。
export function natureFeed(name,codes=natureSources[name].codes) {
  const {path}=natureSources[name];
  const single=natureSources[name].codes.length===1;
  const journals=codes.map(code=>natureJournals[code]);
  // 为专题中低频期刊多取候选。单刊沿用原来的请求规模。
  const limit=single?36:Math.min(240,Math.max(36,codes.length*16));
  const filter=journals.map(j=>'issn:'+j.issns[0]).join(',');
  const query='('+journals.flatMap(j=>j.issns).map(id=>'ISSN:'+id).join(' OR ')+') SORT_DATE:y';
  const scope=single?'同刊索引':'专题选刊';
  const crossref={format:'nature-crossref',codes,via:'Crossref '+scope,
    url:'https://api.crossref.org/works?filter='+filter+',type:journal-article&sort=published-online&order=desc&rows='+limit+'&select=DOI,title,ISSN,container-title,type,published-online'};
  const pmc={format:'nature-pmc',codes,via:'Europe PMC '+scope,
    url:'https://www.ebi.ac.uk/europepmc/webservices/rest/search?query='+encodeURIComponent(query)+'&format=json&pageSize='+limit+'&resultType=core'};
  const rss={url:'https://www.nature.com/'+path+'.rss',publisher:'nature.com',paths:['/articles/'],via:'Nature 原站 RSS',
    ...(single?{journalCode:codes[0]}:{})};
  // 生命科学优先按 Europe PMC 的电子出版日检索。其余组优先采用出版者登记的日期。
  const [first,second]=name==='Nature 生命科学'?[pmc,crossref]:[crossref,pmc];
  return {name,...first,alternates:[second,rss]};
}

function journal(payload,crossref,codes) {
  const articles=[];
  for (const row of rows(crossref ? payload?.message?.items : payload?.resultList?.result)) {
    if (!row || (crossref && row.type!=='journal-article')) continue;
    const doi=crossref?row.DOI:row.doi;
    if (typeof doi!=='string' || !doi.startsWith('10.1038/')) continue;
    const paper=natureRecord(doi);
    if (!paper || !codes.includes(paper.code)) continue;
    const journal=row.journalInfo?.journal;
    const ids=crossref ? rows(row.ISSN) : [journal?.issn,journal?.essn];
    if (!paper.journal.issns.some(id=>ids.includes(id))) continue;
    // 不能把首次收录日、印刷月份或更新日期当成在线发表日期。
    const parts=row['published-online']?.['date-parts']?.[0];
    if (crossref && (rows(parts).length!==3 || !parts.every(Number.isInteger))) continue;
    const day=crossref ? parts.map(n=>String(n).padStart(2,'0')).join('-') : row.electronicPublicationDate;
    if (!calendarDay(day)) continue;
    articles.push({title:crossref?rows(row.title)[0]:row.title,url:paper.url,publishedAt:day});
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

// 版本发布日期来自 Mozilla，说明页必须实际出现在 MDN 目录中。预览版与维护版本不算正式发布。
function mdnNotes(text,index) {
  const releases=JSON.parse(text);
  if (!releases || typeof releases!=='object' || Array.isArray(releases)) return [];
  const items=[];
  const html=visibleMarkup(index);
  for (const [,version] of html.matchAll(/<a\b[^>]*?\shref=["']\/en-US\/docs\/Mozilla\/Firefox\/Releases\/(\d{2,4})["'][^>]*>\s*Firefox\s+\1(?:\s+\(Stable\))?\s*<\/a>/gi)) {
    const day=releases[version+'.0'];
    if (!calendarDay(day)) continue;
    items.push({title:'Firefox '+version+' 正式版开发者更新说明',lang:'zh',publishedAt:day,
      url:'https://developer.mozilla.org/en-US/docs/Mozilla/Firefox/Releases/'+version});
  }
  return items;
}

// 排除每天更新的 next、草稿、测试版及重新编辑的旧说明。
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

export function channelItems({format,codes},text,now,cleanTitle,index) {
  let records;
  switch (format) {
    case 'mdn-firefox': records=mdnNotes(text,index);break;
    case 'mdn-releases': case 'mdn-npm': records=mdnReleases(JSON.parse(text),format==='mdn-npm',now);break;
    case 'solidot': records=solidot(text,now);break;
    case 'people-politics': records=people(text);break;
    case 'who': case 'who-zh': records=who(JSON.parse(text),format==='who-zh',now);break;
    case 'nature-pmc': case 'nature-crossref': records=journal(JSON.parse(text),format==='nature-crossref',codes);break;
    default: return null;
  }
  const today=new Date(now+8*3600000).toISOString().slice(0,10);
  return records.flatMap(item=>{
    const title=typeof item.title==='string'?cleanTitle(item.title).slice(0,300):'';
    if (!title || item.publishedAt.slice(0,10)>today) return [];
    return [{summary:'',...item,title}];
  });
}
