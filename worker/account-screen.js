// Reverse login. Public screens, the logged-in scanner and the recipient have
// separate credentials. Check authority again in each state-changing query.
const is=(re,x)=>typeof x==='string'&&re.test(x);
const idOK=x=>is(/^[0-9a-f]{32}$/,x);
const digest=x=>is(/^[0-9a-f]{64}$/,x);
const proof=x=>is(/^[\w-]{43}$/,x);
const lifetime=180000;
const master='EXISTS(SELECT 1 FROM accounts_v1 WHERE id=? AND proof=?)';
const active=`((issuer='' AND `+master+`) OR EXISTS(SELECT 1 FROM login_devices_v1 d
  JOIN login_signers_v1 a ON a.room=d.room WHERE d.room=issuer AND d.owner=?
  AND d.grant_hash=? AND d.expires>?))`;

export const screenActions=new Set(['pair-screen','pair-watch','pair-stop','pair-ready','pair-redeem',
  'pair-enable','pair-bind','pair-report','pair-send','pair-deny','pair-reset']);

export async function screenRequest(q,hash,stmt,reply,limit,verifier,now=Date.now()){
  const {id,room,action}=q;
  const fields=(...keys)=>Object.keys(q).length===keys.length+1&&keys.every(k=>Object.hasOwn(q,k));
  const bad=()=>reply(400),gone=()=>reply(410);
  const ttl=r=>({remaining:Math.max(0,r.expires-Date.now())});
  const status=r=>r?reply(200,ttl(r)):gone();
  if(action!=='pair-reset'&&!idOK(room))return bad();
  if(action==='pair-screen'){
    if(!fields('room','scan','trust')||!digest(q.scan)||typeof q.trust!=='boolean')return bad();
    // Bound anonymous storage separately from account registrations. No
    // identity or profile query is performed on behalf of a polling tab.
    if(!await limit('screen')||!await limit('pool'))return reply(429);
    await stmt('DELETE FROM login_screens_v1 WHERE expires<=?',now).run();
    const trust=Number(q.trust);
    await stmt(`INSERT OR IGNORE INTO login_screens_v1(room,poll_hash,scan_hash,trusted,expires)
      SELECT ?,?,?,?,? WHERE (SELECT COUNT(*) FROM login_screens_v1)<512
      AND NOT EXISTS(SELECT 1 FROM login_devices_v1 WHERE room=?)
      AND NOT EXISTS(SELECT 1 FROM login_pairs_v1 WHERE room=?)`,room,hash,q.scan,trust,now+lifetime,room,room).run();
    const row=await stmt(`SELECT expires FROM login_screens_v1 WHERE room=? AND poll_hash=?
      AND scan_hash=? AND trusted=? AND expires>?`,room,hash,q.scan,trust,now).first();
    return row?reply(201,ttl(row)):reply(429);
  }
  if(action==='pair-watch'){
    if(!fields('room'))return bad();
    const row=await stmt(`SELECT expires,phone,receipt,trusted,envelope FROM login_screens_v1
      WHERE room=? AND poll_hash=? AND expires>?`,room,hash,now).first();
    return row?reply(200,{...ttl(row),phone:row.phone,receipt:row.receipt,
      trust:!!row.trusted,envelope:row.envelope}):gone();
  }
  if(action==='pair-stop'){
    if(!fields('room'))return bad();
    await stmt('DELETE FROM login_screens_v1 WHERE room=? AND poll_hash=?',room,hash).run();
    return reply();
  }
  if(action==='pair-ready'){
    if(!fields('room','receipt')||!proof(q.receipt))return bad();
    // The screen must possess both the polling secret and its private key.
    return status(await stmt(`UPDATE login_screens_v1 SET ready=1 WHERE room=? AND poll_hash=?
      AND receipt=? AND expires>? RETURNING expires`,room,hash,await verifier(q.receipt),now).first());
  }
  if(!idOK(id))return bad();
  if(action==='pair-redeem'){
    if(!fields('room','id'))return bad();
    await stmt(`UPDATE login_screens_v1 SET accepted=? WHERE room=? AND owner=? AND
      grant_hash=? AND ready=1 AND envelope IS NOT NULL AND accepted IS NULL AND expires>?
      AND issuer_end>? AND (SELECT COUNT(*) FROM login_devices_v1 WHERE owner=? AND expires>?)<8`,
      now,room,id,hash,now,now,id,now).run();
    const row=await stmt(`SELECT created,expires FROM login_devices_v1
      WHERE room=? AND owner=? AND grant_hash=? AND expires>?`,room,id,hash,now).first();
    return row?reply(200,{created:row.created,expires:row.expires}):gone();
  }
  if(action==='pair-reset'){
    if(!fields('id'))return bad();
    if(!await stmt('SELECT 1 FROM accounts_v1 WHERE id=? AND proof=?',id,hash).first())return reply(401);
    // Clear pending deliveries first. Deleting a signer also invalidates
    // any request it just bound while the owner was ending all grants.
    for(const table of ['login_screens_v1','login_pairs_v1','login_devices_v1']){
      await stmt('DELETE FROM '+table+' WHERE owner=? AND '+master,id,id,hash).run();
    }
    return reply();
  }
  if(action==='pair-enable'){
    if(!fields('id','room','grant')||!digest(q.grant))return bad();
    if(!await limit('verify'))return reply(429);
    await stmt(`INSERT OR IGNORE INTO login_signers_v1(room)
      SELECT room FROM login_devices_v1 WHERE owner=? AND room=? AND grant_hash=? AND expires>? AND `+master,
      id,room,q.grant,now,id,hash).run();
    const row=await stmt(`SELECT d.expires FROM login_devices_v1 d JOIN login_signers_v1 a ON a.room=d.room
      WHERE d.owner=? AND d.room=? AND d.grant_hash=? AND d.expires>? AND `+master,
      id,room,q.grant,now,id,hash).first();
    return row?reply(200,{expires:row.expires}):reply(401);
  }
  if(action==='pair-bind'){
    if(!fields('id','room','scan','phone','trust','receipt')||!proof(q.scan)||!digest(q.receipt)||
      !is(/^B[\w-]{86}$/,q.phone)||typeof q.trust!=='boolean')return bad();
    const scan=await verifier(q.scan),trust=Number(q.trust);
    const screen=await stmt(`SELECT expires FROM login_screens_v1
      WHERE room=? AND scan_hash=? AND trusted=? AND expires>?`,room,scan,trust,now).first();
    if(!screen)return gone();
    const source=await stmt(`SELECT '' AS issuer,? AS until,1 AS ok FROM accounts_v1 WHERE id=? AND proof=?
      UNION ALL SELECT d.room AS issuer,d.expires AS until,a.room IS NOT NULL AS ok FROM login_devices_v1 d
      LEFT JOIN login_signers_v1 a ON a.room=d.room WHERE owner=? AND grant_hash=? AND expires>?`,
      now+32*86400000,id,hash,id,hash,now).first();
    if(!source)return reply(401);
    if(!source.ok)return reply(428,ttl(screen));
    await stmt('DELETE FROM login_screens_v1 WHERE owner=? AND expires<=?',id,now).run();
    await stmt('DELETE FROM login_devices_v1 WHERE owner=? AND expires<=?',id,now).run();
    if(await stmt(`SELECT 1 FROM login_screens_v1 WHERE owner=? AND room<>? AND expires>?
      UNION ALL SELECT 1 FROM login_pairs_v1 WHERE owner=? AND expires>?`,id,room,now,id,now).first())return reply(423);
    const count=await stmt('SELECT COUNT(*) AS n FROM login_devices_v1 WHERE owner=? AND expires>?',id,now).first();
    if(count.n>=8)return reply(409);
    const auth=source.issuer?`EXISTS(SELECT 1 FROM login_devices_v1 d
      JOIN login_signers_v1 a ON a.room=d.room WHERE d.room=? AND d.owner=? AND d.grant_hash=? AND d.expires>?)`:master;
    const args=source.issuer?[source.issuer,id,hash,now]:[id,hash];
    const row=await stmt(`UPDATE OR IGNORE login_screens_v1 SET owner=?,issuer=?,issuer_end=?,
      expires=MIN(expires,?),phone=?,receipt=? WHERE room=? AND scan_hash=? AND trusted=? AND expires>?
      AND (owner IS NULL OR (owner=? AND issuer=? AND phone=? AND receipt=?)) AND `+auth+' RETURNING expires',
      id,source.issuer,source.until,source.until,q.phone,q.receipt,room,scan,trust,now,
      id,source.issuer,q.phone,q.receipt,...args).first();
    return row?reply(200,{...ttl(row),until:source.issuer?source.until:null}):gone();
  }
  const auth=[id,hash,id,hash,now];
  if(action==='pair-report'){
    if(!fields('room','id'))return bad();
    const row=await stmt(`SELECT expires,ready,grant_hash IS NOT NULL AS approved FROM login_screens_v1
      WHERE room=? AND owner=? AND expires>? AND `+active,room,id,now,...auth).first();
    if(row)return reply(200,{...ttl(row),ready:!!row.ready,approved:!!row.approved});
    const granted=await stmt(`SELECT 1 FROM login_devices_v1 WHERE room=? AND owner=? AND expires>? AND
      (`+master+` OR EXISTS(SELECT 1 FROM login_devices_v1 d JOIN login_signers_v1 a ON a.room=d.room
      WHERE d.owner=? AND d.grant_hash=? AND d.expires>?))`,room,id,now,...auth).first();
    return granted?reply(200,{connected:true}):gone();
  }
  if(action==='pair-send'){
    if(!fields('id','room','receipt','grant','envelope')||!digest(q.receipt)||!digest(q.grant)||
      !is(/^[\w-]{102}$/,q.envelope))return bad();
    return status(await stmt(`UPDATE login_screens_v1 SET grant_hash=?,envelope=?
      WHERE room=? AND owner=? AND receipt=? AND ready=1 AND expires>?
      AND (grant_hash IS NULL OR (grant_hash=? AND envelope=?)) AND `+active+' RETURNING expires',
      q.grant,q.envelope,room,id,q.receipt,now,q.grant,q.envelope,...auth).first());
  }
  if(action==='pair-deny'){
    if(!fields('id','room'))return bad();
    await stmt('DELETE FROM login_screens_v1 WHERE room=? AND owner=? AND '+active,room,id,...auth).run();
    return reply();
  }
  return bad();
}
