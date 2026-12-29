// Pairing uses the existing POST-only gateway and its Origin, rate and size checks.
// The desktop authenticates with its owner proof. Phone requests each have a
// different role: scan capability, delivery receipt, then read/write device proof.
const is=(pattern,s)=>typeof s==='string'&&pattern.test(s);
const hex32=s=>is(/^[a-f0-9]{32}$/,s);
const digest=s=>is(/^[a-f0-9]{64}$/,s);
const lifetime=180000, maximum=8;
const ownerCheck='EXISTS(SELECT 1 FROM accounts_v1 WHERE id=? AND proof=?)';

export async function pairRequest(q,hash,stmt,reply,newInvitation,now=Date.now()){
  const {action,room,id}=q;
  const keys=names=>{
    const fields=['action',...names];
    return Object.keys(q).length===fields.length&&fields.every(k=>Object.hasOwn(q,k));
  };
  const gone=()=>reply(410);
  const left=expires=>Math.max(0,expires-Date.now());
  if(action!=='pair-list'&&!hex32(room))return reply(400);

  if(action==='pair-claim'){
    if(!keys(['room','phone','receipt','trust'])||!is(/^B[A-Za-z0-9_-]{86}$/,q.phone)||
       !digest(q.receipt)||typeof q.trust!=='boolean')return reply(400);
    const trust=Number(q.trust);
    // An interrupted claim can be retried by the same phone. A second
    // device must never displace the one whose code is being compared.
    const r=await stmt(`UPDATE login_pairs_v1 SET phone=?, receipt=?, trusted=?
      WHERE room=? AND scan_hash=? AND expires>? AND
      (phone IS NULL OR (phone=? AND receipt=? AND trusted=?)) RETURNING expires`,
      q.phone,q.receipt,trust,room,hash,now,q.phone,q.receipt,trust).first();
    return r?reply(200,{remaining:left(r.expires)}):gone();
  }
  if(action==='pair-receive'){
    if(!keys(['room']))return reply(400);
    const r=await stmt(`SELECT envelope,expires FROM login_pairs_v1
      WHERE room=? AND receipt=? AND expires>?`,room,hash,now).first();
    return r?reply(200,{envelope:r.envelope,remaining:left(r.expires)}):gone();
  }
  if(action==='pair-decline'){
    if(!keys(['room']))return reply(400);
    await stmt('DELETE FROM login_pairs_v1 WHERE room=? AND receipt=?',room,hash).run();
    return reply();
  }
  if(!hex32(id))return reply(400);
  if(action==='pair-finish'){
    if(!keys(['room','id']))return reply(400);
    // Only after the phone has opened the envelope can it supply both id
    // and device proof. The accept trigger creates at most one grant.
    await stmt(`UPDATE login_pairs_v1 SET accepted=?
      WHERE room=? AND owner=? AND grant_hash=? AND expires>? AND envelope IS NOT NULL
        AND accepted IS NULL AND (SELECT COUNT(*) FROM login_devices_v1 WHERE owner=? AND expires>?)<?`,
      now,room,id,hash,now,id,now,maximum).run();
    const r=await stmt(`SELECT created,expires FROM login_devices_v1
      WHERE room=? AND owner=? AND grant_hash=? AND expires>?`,room,id,hash,now).first();
    // A lost HTTP reply must not extend the grant on a retry.
    return r?reply(200,{created:r.created,expires:r.expires}):gone();
  }
  if(action==='pair-leave'){
    if(!keys(['room','id']))return reply(400);
    await stmt('DELETE FROM login_devices_v1 WHERE room=? AND owner=? AND grant_hash=?',room,id,hash).run();
    return reply();
  }

  if(!await stmt('SELECT 1 FROM accounts_v1 WHERE id=? AND proof=?',id,hash).first())return reply(401);
  if(action==='pair-start'){
    if(!keys(['room','id','scan'])||!digest(q.scan))return reply(400);
    if(!await newInvitation())return reply(429);
    await stmt('DELETE FROM login_pairs_v1 WHERE expires<=?',now).run();
    await stmt('DELETE FROM login_devices_v1 WHERE expires<=?',now).run();
    if(await stmt('SELECT 1 FROM login_screens_v1 WHERE (owner=? OR room=?) AND expires>?',id,room,now).first())return reply(423);
    const row=await stmt(`INSERT INTO login_pairs_v1(room,owner,scan_hash,expires)
      SELECT ?,id,?,? FROM accounts_v1 WHERE id=? AND proof=? AND
        (SELECT COUNT(*) FROM login_devices_v1 WHERE owner=? AND expires>?)<? AND
        NOT EXISTS(SELECT 1 FROM login_devices_v1 WHERE room=?)
      ON CONFLICT(owner) DO UPDATE SET room=excluded.room,scan_hash=excluded.scan_hash,
        expires=excluded.expires,phone=NULL,receipt=NULL,trusted=NULL,grant_hash=NULL,
        envelope=NULL,accepted=NULL RETURNING expires`,room,q.scan,now+lifetime,id,hash,id,now,maximum,room).first();
    return row?reply(201,{remaining:left(row.expires)}):reply(409);
  }
  if(action==='pair-state'){
    if(!keys(['room','id']))return reply(400);
    const row=await stmt(`SELECT expires,phone,receipt,trusted,grant_hash IS NOT NULL AS approved
      FROM login_pairs_v1 WHERE room=? AND owner=? AND expires>? AND `+ownerCheck,room,id,now,id,hash).first();
    if(row)return reply(200,{phone:row.phone,receipt:row.receipt,trust:!!row.trusted,
      approved:!!row.approved,remaining:left(row.expires)});
    const active=await stmt(`SELECT 1 FROM login_devices_v1 WHERE room=? AND owner=? AND expires>?
      AND `+ownerCheck,room,id,now,id,hash).first();
    return active?reply(200,{connected:true}):gone();
  }
  if(action==='pair-approve'){
    if(!keys(['room','id','receipt','grant','envelope'])||!digest(q.receipt)||!digest(q.grant)||
       !is(/^[A-Za-z0-9_-]{102}$/,q.envelope))return reply(400);
    const r=await stmt(`UPDATE login_pairs_v1 SET grant_hash=?,envelope=?
      WHERE room=? AND owner=? AND receipt=? AND phone IS NOT NULL AND expires>?
      AND grant_hash IS NULL AND `+ownerCheck+' RETURNING expires',
      q.grant,q.envelope,room,id,q.receipt,now,id,hash).first();
    return r?reply(200,{remaining:left(r.expires)}):gone();
  }
  if(action==='pair-list'){
    if(!keys(['id']))return reply(400);
    const rows=await stmt(`SELECT room,created,expires FROM login_devices_v1
      WHERE owner=? AND expires>? AND `+ownerCheck+' ORDER BY created DESC LIMIT 8',id,now,id,hash).all();
    return reply(200,{devices:rows.results});
  }
  if(action==='pair-cancel'||action==='pair-revoke'){
    if(!keys(['room','id']))return reply(400);
    await stmt('DELETE FROM login_pairs_v1 WHERE owner=? AND room=? AND '+ownerCheck,id,room,id,hash).run();
    if(action==='pair-revoke'){
      await stmt('DELETE FROM login_screens_v1 WHERE owner=? AND room=? AND '+ownerCheck,id,room,id,hash).run();
      await stmt('DELETE FROM login_devices_v1 WHERE owner=? AND room=? AND '+ownerCheck,id,room,id,hash).run();
    }
    return reply();
  }
  return reply(400);
}
