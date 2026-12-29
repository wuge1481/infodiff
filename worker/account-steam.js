// A single, explicitly provisioned private library. The publisher and
// a signed-in browser have separate capabilities. No public lookup by ID.
const field=(v,pattern)=>typeof v==='string'&&pattern.test(v);
const seal=v=>field(v,/^[A-Za-z0-9_-]{80,256}$/);
const shape=(o,...keys)=>Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const proof=(id,hash)=>[id,hash];
const host='EXISTS(SELECT 1 FROM accounts_v1 WHERE id=? AND proof=?)';

export async function steamRequest(input,hash,stmt,reply,verifier,limited){
  const {action,id,tag,stamp,box,claim,wrapped}=input;
  const now=Date.now();
  if(action==='steam-prepare'||action==='steam-put'){
    if(!field(tag,/^[a-f0-9]{64}$/))return reply(400);
    const issuer='slot=1 AND ingress=? AND key_tag=? AND (owner IS NOT NULL OR deadline>?)';
    const source=[hash,tag,now];
    if(action==='steam-prepare'){
      if(!shape(input,'action','tag'))return reply(400);
      const row=await stmt('SELECT ingress=? AND key_tag=? AS verified, owner IS NOT NULL OR deadline>? AS enabled FROM steam_private_v1 WHERE slot=1',...source).first();
      if(!row)return reply(200,{ready:false});
      return row.verified?reply(200,{ready:!!row.enabled}):reply(403);
    }
    if(!shape(input,'action','tag','stamp','box')||!Number.isSafeInteger(stamp)||
        stamp<now-15*60000||stamp>now+60000||
        !field(box,/^[A-Za-z0-9_-]{48,1320000}$/))return reply(400);
    // An old run cannot replace newer data or recreate a disconnected feed.
    const row=await stmt('UPDATE steam_private_v1 SET stamp=?,payload=? WHERE '+issuer+
      ' AND stamp<? RETURNING stamp',stamp,box,...source,stamp).first();
    if(!row){
      const same=await stmt('SELECT stamp FROM steam_private_v1 WHERE '+issuer+
        ' AND stamp=? AND payload=?',...source,stamp,box).first();
      if(!same)return reply(403);
    }
    return reply(200,{stamp});
  }
  if(!field(id,/^[0-9a-f]{32}$/))return reply(400);
  if(action==='steam-bind'||action==='steam-invite'){
    if(!field(claim,/^[A-Za-z0-9_-]{43}$/))return reply(400);
    if(!await limited())return reply(429);
    if(action==='steam-invite'){
      if(!shape(input,'action','id','claim'))return reply(400);
      const envelope=await stmt('SELECT wrapped FROM steam_private_v1 WHERE slot=1 AND owner IS NULL AND claim=? AND deadline>? AND '+host,
        await verifier(claim),now,...proof(id,hash)).first();
      return envelope?reply(200,envelope):reply(403);
    }
    if(!shape(input,'action','id','claim','wrapped')||!seal(wrapped))return reply(400);
    // Consume the one-time activation and bind the currently authenticated
    // master account in a single statement. QR tickets cannot bind.
    const row=await stmt(`UPDATE steam_private_v1 SET claim=NULL,owner=?,wrapped=?
      WHERE slot=1 AND owner IS NULL AND claim=? AND deadline>? AND `+host+
      ' RETURNING slot',id,wrapped,await verifier(claim),now,...proof(id,hash)).first();
    return row?reply(200,{bound:true}):reply(403);
  }
  if(!shape(input,'action','id'))return reply(400);
  if(action==='steam-off'){
    const row=await stmt('DELETE FROM steam_private_v1 WHERE owner=? AND '+host+
      ' RETURNING slot',id,...proof(id,hash)).first();
    return row?reply(200,{removed:true}):reply(403);
  }
  if(!['steam-state','steam-key','steam-read'].includes(action))return reply(400);
  const admin=action==='steam-key';
  const columns=action==='steam-read'?'s.stamp,s.wrapped,s.payload':admin?'s.wrapped':'s.stamp';
  const row=await stmt('SELECT '+columns+` FROM accounts_v1 AS a
    LEFT JOIN steam_private_v1 AS s ON s.owner=a.id WHERE a.id=? AND (a.proof=?`+
    (admin?'':` OR EXISTS(SELECT 1 FROM login_devices_v1 AS d WHERE
      d.owner=a.id AND d.grant_hash=? AND d.expires>?)`)+')',
    ...proof(id,hash),...(admin?[]:[hash,now])).first();
  if(!row)return reply(401);
  if((admin?row.wrapped:row.stamp)==null)return reply(200,{bound:false});
  return reply(200,{bound:true,...row});
}

// Password changes must not orphan the feed's key. Both conditional writes
// run in one D1 transaction, with the same account, proof and revision.
export async function rotateWithSteam(db,input,hash,nextProof,reply){
  const {id,revision,box,rewrap}=input;
  if(!rewrap||!shape(rewrap,'from','to')||!seal(rewrap.from)||!seal(rewrap.to)||
    rewrap.from===rewrap.to)return reply(400);
  const jobs=[
    db.prepare(`UPDATE steam_private_v1 SET wrapped=? WHERE owner=? AND wrapped=? AND
       EXISTS(SELECT 1 FROM accounts_v1 WHERE id=? AND proof=? AND rev=?) RETURNING slot`)
      .bind(rewrap.to,id,rewrap.from,id,hash,revision),
    db.prepare(`UPDATE accounts_v1 SET box=?,rev=rev+1,proof=? WHERE id=? AND proof=? AND rev=?
       AND EXISTS(SELECT 1 FROM steam_private_v1 WHERE owner=? AND wrapped=?) RETURNING rev`)
      .bind(box,nextProof,id,hash,revision,id,rewrap.to)
  ];
  const [,result]=await db.batch(jobs);
  return result.results?.[0]?.rev===revision+1?reply(200,{revision:revision+1}):reply(409);
}
