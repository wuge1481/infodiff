import {prefs,safeUrl,matches} from './ui.js?v=18';
import {aligned,keyOf} from './signals.js?v=18';

export const text=(v,n=160)=>typeof v==='string'?v.trim().slice(0,n):'';
const items=x=>Array.isArray(x)?x:[];
const unique=(xs,k=x=>x)=>[...new Map(xs.map(x=>[k(x),x])).values()];
export function feedUrl(raw){
  const url=safeUrl(raw);
  if(!url.startsWith('https://')||url.length>1600||/[?&](key|api[_-]?key|password|token|access_token|auth)=/i.test(url))return '';
  const host=new URL(url).hostname.replace(/\.$/,'');
  if(!host.includes('.')||host.startsWith('[')||/^\d+\.\d+\.\d+\.\d+$|(^|\.)(local|internal|localhost|test|lan|home)$/i.test(host))return '';
  return url;
}
function article(x){
  const url=safeUrl(x?.url);
  if(!url||url.length>2400||!text(x.title))return null;
  return {url,title:text(x.title,300),source:text(x.source,80),summary:text(x.summary,650),
    publishedAt:text(x.publishedAt,42)};
}
export function cleanBook(raw={}){
  return {
    follows:unique(items(raw?.follows).slice(0,80).map(x=>text(x,96)).filter(Boolean)),
    saved:unique(items(raw?.saved).slice(0,400).flatMap(x=>{
      const a=article(x);return a?[{...a,group:text(x.group,30),note:text(x.note,2400),done:x.done===true}]:[];
    }),x=>x.url),
    feeds:unique(items(raw?.feeds).slice(0,24).flatMap(x=>{
      const url=feedUrl(x?.url);
      return url?[{url,name:text(x.name,80)||new URL(url).hostname,at:text(x.at,42),
        rows:items(x.rows).slice(0,16).map(article).filter(Boolean)}]:[];
    }),x=>x.url)
  };
}
export const loadBook=()=>{try{return cleanBook(JSON.parse(prefs.get('reader-v1','{}')))}catch{return cleanBook()}};
export function hitFollow(it,keyword){
  const title=it.title||it.topic||'';
  return matches(keyword,title,it.original,it.source,it.category,it.summary)|| (keyword.length>=6 && aligned(title,keyword));
}
export function buildExport(book,read,favs,layout){
  return JSON.stringify({format:'infodiff-reader',version:1,book:cleanBook(book),
    read:[...read].slice(-3000).map(safeUrl).filter(Boolean),favs:[...favs].slice(-1000).map(safeUrl).filter(Boolean),layout},null,2);
}
export function parseExport(input){
  if(input.length>4000000)throw Error('文件过大');
  const x=JSON.parse(input);
  if(x?.format!=='infodiff-reader'||x.version!==1||!Array.isArray(x.book?.saved)||!Array.isArray(x.book.feeds)||!Array.isArray(x.book.follows))throw Error('不支持的阅读文件');
  return {book:cleanBook(x.book),layout:x.layout,
    read:items(x.read).slice(-3000).map(safeUrl).filter(Boolean),favs:items(x.favs).slice(-1000).map(safeUrl).filter(Boolean)};
}
export function saveFile(name,data,type='application/json'){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([data],{type}));
  a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}

// 只解析 XML 中的纯文本。绝不向 DOM 注入订阅中的 HTML、媒体或脚本。
export function parseFeed(xml,url){
  if(xml.length>1_500_000||/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error('请使用无 DTD、1.5 MB 以内的订阅文件');
  const doc=new DOMParser().parseFromString(xml,'application/xml');
  if(doc.querySelector('parsererror')||!['rss','feed','RDF'].includes(doc.documentElement.localName))throw Error('文件不是有效的 RSS / Atom');
  const extract=(node,keys)=>text([...node.children].find(c=>keys.includes(c.localName))?.textContent,800).replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();
  const root=doc.querySelector('channel')||doc.documentElement;
  const name=text(extract(root,['title']),80)||new URL(url).hostname;
  const rows=[];
  for(const el of doc.querySelectorAll('item, entry')){
    const link=[...el.children].find(c=>c.localName==='link'&&(!c.getAttribute('rel')||c.getAttribute('rel')==='alternate'));
    const raw=link?.getAttribute('href')||link?.textContent?.trim()||extract(el,['guid']);
    if(!raw)continue;
    let href;
    try{href=new URL(raw,url).href}catch{continue}
    const stamp=Date.parse(extract(el,['pubDate','published','updated','date']));
    const a=article({title:extract(el,['title']),url:href,summary:extract(el,['description','summary','content']),
      publishedAt:Number.isFinite(stamp)?new Date(stamp).toISOString():'',source:name});
    if(a&&!rows.some(r=>r.url===a.url))rows.push(a);
    if(rows.length===16)break;
  }
  if(!rows.length)throw Error('订阅里没有带标题和链接的条目');
  return {url,name,rows,at:new Date().toISOString()};
}
export async function readFeed(raw){
  const url=feedUrl(raw);
  if(!url)throw Error('仅支持无凭据的公开 HTTPS 订阅地址');
  const r=await fetch(url,{mode:'cors',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',
    cache:'no-store',signal:AbortSignal.timeout(12000)});
  if(!r.ok||!r.body)throw Error('无法读取订阅');
  const reader=r.body.getReader(),decoder=new TextDecoder();
  let total=0,xml='';
  for(;;){
    const {value,done}=await reader.read();
    if(done)break;
    total+=value.byteLength;
    if(total>1_500_000){await reader.cancel();throw Error('订阅文件过大')}
    xml+=decoder.decode(value,{stream:true});
  }
  return parseFeed(xml+decoder.decode(),url);
}
export function feedRows(book){
  return book.feeds.flatMap(feed=>feed.rows.map(row=>({...row,id:keyOf(row.url)})));
}
