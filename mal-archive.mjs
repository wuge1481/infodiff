// Read only scores, voter counts, IDs and dates of the small seasonal selection.
// The Git revision dates this edition of the table. Rows in it refresh in batches.
const project='meesvandongen/anime-dataset';
const feed='https://github.com/'+project+'/commits/main/data/anime.csv.atom';
const latest='https://api.github.com/repos/'+project+'/commits?path=data%2Fanime.csv&per_page=1';
const maxAge=7*86400000;
const iso=d=>/^\d{4}-\d\d-\d\d$/.test(d)&&new Date(d+'T00:00Z').toJSON()?.slice(0,10)===d;
const validSha=s=>typeof s==='string'&&/^[a-f0-9]{40}$/.test(s);

export function recentSnapshot(value,today){
  return !!value&&validSha(value.revision)&&iso(value.date)&&iso(today)&&value.date<=today&&
    Date.parse(today)-Date.parse(value.date)<=maxAge;
}
async function locate(read,today){
  try{
    const atom=await read(feed,280000,'application/atom+xml');
    const entry=atom.match(/<entry>([\s\S]*?)<\/entry>/)?.[1]||'';
    const revision=entry.match(/<id>tag:github\.com,2008:Grit::Commit\/([a-f0-9]{40})<\/id>/)?.[1];
    const date=entry.match(/<updated>(\d{4}-\d\d-\d\d)T/)?.[1];
    if(recentSnapshot({revision,date},today))return {revision,date};
  }catch{/* Another public index of the same repo can confirm the revision. */}
  const [row]=JSON.parse(await read(latest,200000,'application/json'));
  const snap={revision:row?.sha,date:row?.commit?.committer?.date?.slice(0,10)};
  if(!recentSnapshot(snap,today))throw Error('没有近七天的 MAL 档案');
  return snap;
}

// Stream one logical CSV record at a time. Titles may include commas, quotes and newlines.
function* records(raw){
  let field='',row=[],quoted=false;
  for(let i=0;i<=raw.length;i++){
    const c=raw[i];
    if(field.length>24000||row.length>64)throw Error('档案列过长');
    if(c==='"'){
      if(quoted&&raw[i+1]==='"'){field+='"';i++}
      else quoted=!quoted;
    }else if(!quoted&&(c===','||c==='\n'||i===raw.length)){
      row.push(field.trim());field='';
      if(c!==','){
        if(row.length>1||row[0])yield row;
        row=[];
      }
    }else field+=c;
  }
  if(quoted)throw Error('档案引号未闭合');
}
export function snapshotRows(raw,list,date){
  if(typeof raw!=='string'||!iso(date))throw Error('档案格式');
  const rows=records(raw),header=rows.next().value||[];
  const names=['id','mean','num_scoring_users','start_date','status','rating'];
  const cols=names.map(n=>header.indexOf(n));
  if(cols.includes(-1)||new Set(header).size!==header.length)throw Error('档案缺列');
  const items=new Set(list.filter(it=>it.start<=date).map(it=>it.idMal).filter(n=>Number.isSafeInteger(n)&&n>0));
  const found=new Map(),seen=new Set();
  for(const fields of rows){
    if(fields.length!==header.length)throw Error('档案列数');
    const id=Number(fields[cols[0]]);
    if(!items.has(id)||String(id)!==fields[cols[0]])continue;
    // Even if one copy is malformed, an ambiguous ID cannot supply a score.
    if(seen.has(id)){found.delete(id);continue}
    seen.add(id);
    const [,mean,num,start,status,rating]=cols.map(k=>fields[k]);
    if(!iso(start)||start>date||!['currently_airing','finished_airing'].includes(status)||
      !['g','pg','pg_13','r','r+'].includes(rating)||!/^[1-9]\d{0,8}$/.test(num)||
      !/^\d{1,2}(?:\.\d{1,3})?$/.test(mean)||+mean<=0||+mean>10||+num>100000000)continue;
    found.set(id,{mal_id:id,score:+mean,scored_by:+num,aired:{from:start}});
  }
  return [...found.values()];
}
export async function loadMalSnapshot(list,today,read){
  const snapshot=await locate(read,today);
  const url='https://raw.githubusercontent.com/'+project+'/'+snapshot.revision+'/data/anime.csv';
  const csv=await read(url,8500000,'text/csv, text/plain, application/octet-stream');
  const rows=snapshotRows(csv,list,snapshot.date);
  if(!rows.length)throw Error('档案无匹配');
  return {snapshot,rows};
}
