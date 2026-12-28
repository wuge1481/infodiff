// Independent encrypted profile store. No analytics, cookies, request logs or third-party calls.
const maxBody=1451000;
const token=/^[A-Za-z0-9_-]{43}$/;
async function verifier(proof){
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(proof));
  return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
}
async function payload(req){
  if(Number(req.headers.get('content-length'))>maxBody||!req.body)return null;
  const reader=req.body.getReader(), decoder=new TextDecoder('utf8',{fatal:true});
  let length=0,body='';
  try{
    for(;;){
      const {done,value}=await reader.read();if(done)break;
      length+=value.byteLength;if(length>maxBody)return null;
      body+=decoder.decode(value,{stream:true});
    }
    return JSON.parse(body+decoder.decode());
  }catch{return null}
  finally{reader.cancel().catch(()=>{})}
}
export async function serveAccount(req,env){
  const origin=req.headers.get('origin');
  const url=new URL(req.url);
  const allowed=!!origin&&origin===env.SITE_ORIGIN&&origin!=='null';
  const headers={
    'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
    'Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'",
    'Referrer-Policy':'no-referrer','Vary':'Origin',
    'Content-Type':'application/json; charset=utf-8'
  };
  const reply=(code=200,data={})=>new Response(JSON.stringify(data),{status:code,headers});
  if(!allowed||url.pathname!=='/v1/account'||url.search)return reply(403);
  headers['Access-Control-Allow-Origin']=origin;
  if(req.method==='OPTIONS'){
    return new Response(null,{status:204,headers:{...headers,'Access-Control-Allow-Methods':'POST',
      'Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Max-Age':'600'}});
  }
  if(req.method!=='POST'||!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers.get('content-type')||''))return reply(400);
  try{
    const ip=req.headers.get('CF-Connecting-IP')||'local';
    if(!env.SYNC_DB||!env.LOGIN_RATE||!env.NEW_RATE)return reply(503);
    if(!(await env.LOGIN_RATE.limit({key:ip})).success)return reply(429);
    const auth=req.headers.get('authorization')||'';
    if(!auth.startsWith('Bearer ')||!token.test(auth.slice(7)))return reply(401);
    const request=await payload(req);
    if(!request||typeof request!=='object'||Array.isArray(request))return reply(400);
    const {action,id,revision,box,next}=request;
    if(typeof id!=='string'||!/^[0-9a-f]{32}$/.test(id)||!Number.isSafeInteger(revision)||revision<0||revision>1e12)return reply(400);
    const writes=action==='create'||action==='write'||action==='rotate';
    if(writes&&(typeof box!=='string'||box.length<40||box.length>1450000||!/^[A-Za-z0-9_-]+$/.test(box)))return reply(400);
    if(action==='rotate'&&(typeof next!=='string'||!token.test(next)))return reply(400);
    const expected=['action','id','revision',...(writes?['box']:[]),...(action==='rotate'?['next']:[])];
    if(Object.keys(request).some(k=>!expected.includes(k)))return reply(400);
    const hash=await verifier(auth.slice(7));
    const stmt=(sql,...params)=>env.SYNC_DB.prepare(sql).bind(...params);
    if(action==='create'){
      if(revision!==0)return reply(400);
      if(!(await env.NEW_RATE.limit({key:ip})).success||!(await env.NEW_RATE.limit({key:'all'})).success)return reply(429);
      const created=await stmt('INSERT INTO accounts_v1 (id,proof,rev,box) VALUES (?,?,1,?) ON CONFLICT(id) DO NOTHING RETURNING rev',id,hash,box).first();
      return created?.rev===1?reply(201,{revision:1}):reply(409);
    }
    const current=await stmt('SELECT rev FROM accounts_v1 WHERE id=? AND proof=?',id,hash).first();
    if(!current)return reply(401);
    if(action==='read'){
      if(revision===current.rev)return reply(200,{revision});
      const row=await stmt('SELECT rev,box FROM accounts_v1 WHERE id=? AND proof=?',id,hash).first();
      if(!row)return reply(401);
      return reply(200,{revision:row.rev,box:row.box});
    }
    if(!['write','rotate','delete'].includes(action))return reply(400);
    if(!revision||current.rev!==revision)return reply(409);
    const update=action==='delete'?
      stmt('DELETE FROM accounts_v1 WHERE id=? AND proof=? AND rev=? RETURNING rev',id,hash,revision):
      stmt('UPDATE accounts_v1 SET box=?,rev=rev+1,proof=? WHERE id=? AND proof=? AND rev=? RETURNING rev',
        box,action==='rotate'?await verifier(next):hash,id,hash,revision);
    // D1 changes can include accounting triggers. Only the returned profile row proves the revision matched.
    const result=await update.first();
    if(result?.rev!==(action==='delete'?revision:revision+1))return reply(409);
    return reply(200,{revision:action==='delete'?0:revision+1});
  }catch(error){
    return reply(/CHECK constraint failed.*used/i.test(String(error?.message))?507:503);
  }
}
export default {fetch:serveAccount};
