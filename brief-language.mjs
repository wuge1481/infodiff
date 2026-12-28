// Display text never provides evidence. The merger and reviewer use unchanged original titles.
const clean=value=>typeof value==='string'?value.replace(/\s+/gu,' ').trim():'';
const han=s=>(s.match(/\p{Script=Han}/gu)||[]).length;
const address=/^(?:https?:\/\/)?(?:[a-z0-9-]+\.)+[a-z]{2,24}(?::\d+)?(?:[/?#]\S*)?$/iu;
export const alreadyReadable=value=>{
  const text=clean(value);
  return address.test(text)||han(text)>0&&!/[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Arabic}\p{Script=Hangul}\p{Script=Kana}\p{Script=Hiragana}]/u.test(text);
};
export function needsChinese(value){
  if(alreadyReadable(value))return false;
  const text=clean(value).replace(/https?:\/\/\S+|@[\w.]+/giu,'');
  if(han(text)>=2)return false;
  return (text.match(/\p{Script=Latin}{2,}/gu)||[]).length>=2 ||
    /[\p{Script=Cyrillic}\p{Script=Arabic}\p{Script=Hangul}\p{Script=Kana}\p{Script=Hiragana}]{3}/u.test(text);
}

export function headline(text,limit=80){
  let title=clean(text).replace(/\s+[-–—]\s*X$/iu,'')
    .replace(/\s*(?:📝\s*[:：]?\s*@[\w.]+\s*)?https?:\/\/t\.co\/\S+\s*$/iu,'').trim();
  if(title.length<=limit)return title;
  // Keep an intact sentence where possible and never split a supplementary character.
  const cut=title.slice(0,limit-1).replace(/[\uD800-\uDBFF]$/,'');
  const end=Math.max(...['。','！','？'].map(c=>cut.lastIndexOf(c)));
  if(end>=15)return cut.slice(0,end+1);
  return cut.replace(/[，、,:：；\s]+$/u,'')+'…';
}

// Only treat BREAKING as a label when the original actually contains a separate news prefix.
const breaking=/^BREAKING(?:\s+NEWS)?\s*(?:[|｜:：–—-]\s*)/iu;
export function newsLabel(original,value){
  if(!breaking.test(clean(original)))return value;
  return clean(value).replace(/^(?:打破|破坏|突发(?:新闻)?|重大新闻|爆炸性新闻|快讯|BREAKING(?:\s+NEWS)?)\s*[|｜:：–—-]\s*/iu,'快讯 · ');
}
function translatedHeading(original,value){
  const text=newsLabel(original,value);
  if(breaking.test(clean(original))&&/^快讯 · /u.test(text)&&clean(original).split(/\s+-\s+/).length>=3){
    const [first,...bullets]=text.split(/\s+-\s+/);
    if(bullets.length&&han(first)>=9)return headline(first);
  }
  return headline(text);
}
export function chineseTitle(original,value){
  const zh=clean(value);
  if(!needsChinese(original)||zh.length>420||han(zh)<2||zh===clean(original)||
     /MYMEMORY WARNING|QUERY LENGTH LIMIT|NO QUERY SPECIFIED|<[^>]+>|[\u202a-\u202e]/iu.test(zh))return '';
  return translatedHeading(original,zh);
}

export function topicFor(model,first,cautious){
  const draft=clean(model);
  const fromSource=cautious||!draft||needsChinese(draft);
  if(!fromSource)return {topic:headline(draft)};
  const translated=chineseTitle(first.title,first.titleZh);
  if(translated)return {topic:translated,topicTranslation:'source'};
  const topic=headline(first.title);
  return needsChinese(topic)?{topic,topicTranslation:'pending'}:{topic};
}

// Only send already public source headings, never a generated summary or the surrounding brief.
// Retry even when a stale same-day edition is reused. Missing translations never raise confidence.
export async function retryHeadings(brief,translate){
  let changed=false;
  for(const row of brief?.items||[]){
    const original=row.sources?.[0]?.title;
    if(row.topicTranslation!=='source'||!breaking.test(clean(original)))continue;
    const fixed=translatedHeading(original,row.topic);
    if(fixed&&fixed!==row.topic){row.topic=fixed;changed=true;}
  }
  const rows=(brief?.items||[]).filter(it=>needsChinese(it.topic));
  const targets=new Map();
  for(const item of rows){
    const raw=clean(item.sources?.[0]?.title);
    if(!needsChinese(raw))continue;
    const clipped=clean(item.topic).replace(/…$/u,'').trimEnd();
    if(clipped&&raw.startsWith(clipped))targets.set(item,raw);
  }
  let translations=new Map();
  if(targets.size){
    try{translations=await translate([...new Set(targets.values())].slice(0,12));}catch{/* keep originals */}
  }
  const used=new Set((brief?.items||[]).map(x=>x.topic));
  for(const item of rows){
    const title=targets.get(item);
    const zh=title&&chineseTitle(title,translations?.get?.(title));
    if(zh&&!used.has(zh)){
      used.add(zh);
      item.topic=zh;
      item.topicTranslation='source';
      changed=true;
    }else if(item.topicTranslation!=='pending'){
      item.topicTranslation='pending';
      changed=true;
    }
  }
  return {changed,missing:rows.filter(it=>needsChinese(it.topic)).length};
}
