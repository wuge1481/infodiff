import {test} from 'node:test';
import assert from 'node:assert/strict';
import {snapshotRows,loadMalSnapshot,recentSnapshot} from '../mal-archive.mjs';
import {collectRatings} from '../anime-ratings.mjs';
import {readScores,rankScores,scoreLinks} from '../site/anime-scores.js';
const revision='c'.repeat(40),date='2026-12-27',today='2026-12-28',snapshot={revision,date};
const it={id:17,idMal:55,titleNative:'星空',start:'2026-10-03',status:'RELEASING',score:81,votes:120};
const csv='id,title,mean,num_list_users,num_scoring_users,start_date,rating,status\n'+
  '55,"x,\n""y""",8.71,34000,352,2026-10-03,pg_13,currently_airing\n'+
  '56,"x",7.4,1041,85,2026-10-04,r,finished_airing\n';
const list=[it,{...it,id:18,idMal:56,start:'2026-10-04'}];
const rows=snapshotRows(csv,list,date);
const data=()=>({today,quarters:[{year:2026,season:'FALL',items:list}],sources:[]});
const pause=async()=>{},fail=async()=>{throw Error('HTTP 502')},archive=async()=>({snapshot,rows});

test('备用只接受近期成对的 Git 日期与版本，按评分人数取数，限制目标作品和评级',async()=>{
  assert.ok(recentSnapshot(snapshot,today));
  for(const bad of [{date:'2026-12-29'},{date:'2026-12-20'},{revision:'../a'},{date:'2026-02-29'}])
    assert.ok(!recentSnapshot({...snapshot,...bad},today));
  assert.equal(rows[0].scored_by,352);
  assert.equal(snapshotRows(csv,[it],date).length,1);
  assert.equal(snapshotRows(csv.replace('55,"x','55,invalid,0,0,0,2026-10-03,pg_13,currently_airing\n55,"x'),[it],date).length,0);
  for(const bad of [csv.replace('pg_13','rx'),csv.replace('352','0'),csv.replace('currently_airing','not_yet_aired'),
    csv+'55,x,8,354,101,2026-10-03,r,currently_airing\n'])assert.equal(snapshotRows(bad,[it],date).length,0);
  for(const bad of ['id,title\n',csv.replace('num_scoring_users','num_list_users'),csv+'"unfinished'])assert.throws(()=>snapshotRows(bad,list,date));
  const read=async u=>{
    if(u.endsWith('.atom'))return '<entry><id>tag:github.com,2008:Grit::Commit/'+revision+'</id><updated>'+date+'T09:18:00Z</updated></entry>';
    assert.ok(u.includes('/'+revision+'/data/anime.csv'));return csv;
  };
  assert.deepEqual(await loadMalSnapshot(list,today,read),{snapshot,rows});
  const viaApi=async u=>u.includes('api.github.com')?JSON.stringify([{sha:revision,commit:{committer:{date}}}]):u.endsWith('.atom')?fail():read(u);
  assert.deepEqual(await loadMalSnapshot(list,today,viaApi),{snapshot,rows});
  await assert.rejects(()=>loadMalSnapshot(list,'2027-01-12',viaApi));
});
test('优先实时记录。同站不重复，档案明确标注，跨日失败只能显示旧值',async()=>{
  const snap=data();
  await collectRatings(snap,{}, {read:fail,pause,archive});
  const score=readScores(it,snap.ratings.entries[it.id],today);
  assert.equal(snap.ratings.mal.snapshot.count,2);
  assert.equal(rankScores([{...it,scores:score}])[0].value,8.41);
  assert.match(scoreLinks({scores:score}),/档案 12-27/);
  const same=data();same.quarters[0].items=[it];
  await collectRatings(same,snap,{read:fail,pause,archive:assert.fail});
  assert.equal(same.ratings.mal.snapshot.count,1);
  assert.equal(same.ratings.entries[it.id].mal.stale,undefined);
  const old={...data(),today:'2026-12-29'};
  await collectRatings(old,snap,{read:fail,pause,archive:fail});
  assert.ok(old.ratings.entries[it.id].mal.stale);
  assert.equal(rankScores([{...it,scores:readScores(it,old.ratings.entries[it.id],old.today)}]).length,0);
  const mix=data();
  await collectRatings(mix,{}, {pause,archive,read:async u=>u.includes('jikan')?{data:[{...rows[0],score:8.01}]}:fail()});
  assert.equal(mix.ratings.entries[17].mal.score,8.01);
  assert.equal(mix.ratings.entries[18].mal.match,'snapshot');
  assert.equal(mix.ratings.mal.snapshot.count,1);
  const changed=data();changed.quarters[0].items=[{...it,start:'2026-12-05'},list[1]];
  await collectRatings(changed,{}, {read:fail,pause,archive});
  assert.equal(changed.ratings.entries[17],undefined);
});
