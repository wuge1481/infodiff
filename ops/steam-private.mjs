// Runs in an isolated, read-only Actions job. No checkout credentials,
// shared files, console payloads, model calls, artifacts or profile access.
import {pathToFileURL} from 'node:url';
import {keyTag,cleanLibrary,sealLibrary,maxGames} from '../site/steam-box.js';

const api='https://api.steampowered.com/';
const account='https://infodiff-sync.pages.dev/v1/account';
const site='https://wuge1481.github.io';
const fail=()=>Error('私人库暂时无法更新。');
const phases=['配置校验','服务核对','游戏清单读取','本地加密','密文投递'];
async function json(send,url,init,cap=65536){
  const response=await send(url,{...init,credentials:'omit',referrerPolicy:'no-referrer',
    redirect:'error',cache:'no-store',signal:AbortSignal.timeout(25000)});
  if(!response.ok||response.redirected||!response.body||Number(response.headers.get('content-length'))>cap)throw fail();
  const reader=response.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});
  let raw='',size=0;
  try{
    for(;;){
      const {value,done}=await reader.read();
      if(done)break;
      if((size+=value.length)>cap)throw fail();
      raw+=decoder.decode(value,{stream:true});
    }
    return JSON.parse(raw+decoder.decode());
  }finally{await reader.cancel().catch(()=>{})}
}

export async function collectLibrary(send,id,steamKey){
  if(!/^\d{17}$/.test(id)||!steamKey)throw fail();
  const raw=await json(send,api+'IPlayerService/GetOwnedGames/v1/?steamid='+id+
    '&include_appinfo=1&include_played_free_games=1&format=json',
    {headers:{'x-webapi-key':steamKey}},12*1024*1024);
  const {game_count:count,games}=raw?.response||{};
  // Missing scope, a private response and a truncated list are never a
  // successful empty update. An explicit zero count is a valid library.
  const rows=count===0&&games==null?[]:games;
  if(!Array.isArray(rows)||rows.length>maxGames||count!==rows.length)throw fail();
  const data=cleanLibrary({v:1,games:rows.map(g=>({appid:g.appid,name:g.name,
    minutes:g.playtime_forever,last:g.rtime_last_played}))});
  const top=[...data.games].sort((a,b)=>(b.minutes||0)-(a.minutes||0)).slice(0,10);
  let cursor=0;
  async function details(){
    while(cursor<top.length){
      const g=top[cursor++];
      try{
        // Only the public app ID goes to the news endpoint.
        const raw=await json(send,api+'ISteamNews/GetNewsForApp/v2/?appid='+g.appid+
          '&count=3&maxlength=180&format=json',{},512*1024);
        if(raw?.appnews?.appid!==g.appid||!Array.isArray(raw.appnews.newsitems))continue;
        g.news=raw.appnews.newsitems.slice(0,3).map(x=>({title:x?.title,date:x?.date}));
      }catch{/* Optional updates do not block library refresh. */}
    }
  }
  await Promise.all([details(),details(),details()]);
  return cleanLibrary(data);
}
export async function publishLibrary(env,send=fetch,now=Date.now){
  const token=env.LIBRARY_UPLOAD?.trim(),secret=env.LIBRARY_CONTENT?.trim();
  if(!token&&!secret)return 'disabled';
  let phase=0;
  try{
    if(![token,secret].every(s=>typeof s==='string'&&/^[\w-]{43}$/.test(s))||secret===token)throw fail();
    const tag=await keyTag(secret);
    const call=(action,fields={})=>json(send,account,{method:'POST',
      headers:{Origin:site,Authorization:'Bearer '+token,'Content-Type':'application/json'},
      body:JSON.stringify({action,tag,...fields})});
    phase=1;
    const gate=await call('steam-prepare');
    if(gate?.ready===false)return 'disabled';
    if(gate?.ready!==true)throw fail();
    phase=2;
    const stamp=now();
    const data=await collectLibrary(send,env.STEAM_ID?.trim(),env.STEAM_API_KEY?.trim());
    phase=3;
    const box=await sealLibrary(secret,data,stamp);
    phase=4;
    if((await call('steam-put',{stamp,box}))?.stamp!==stamp)throw fail();
    return 'updated';
  }catch{throw Object.assign(fail(),{phase})}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const state=await publishLibrary(process.env);
    console.log(state==='disabled'?'本部署未配置私人库。':'私人库密文已更新。');
  }catch(error){
    const stage=phases[Number.isInteger(error?.phase)?error.phase:0]||phases[0];
    console.error('私人库暂时无法更新，未完成的步骤为'+stage+'。公开发布独立进行。');
    process.exitCode=1;
  }
}
