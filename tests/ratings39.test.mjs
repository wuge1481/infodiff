import {test} from 'node:test';
import assert from 'node:assert/strict';
import {countRatings,joinMal,joinBangumi,collectRatings} from '../anime-ratings.mjs';
import {readScores,rankScores,scoreLinks} from '../site/anime-scores.js';
import {renderAnime} from '../site/anime.js';

const today='2026-12-28';
const it={id:17,idMal:19,title:'星空',titleNative:'星空',status:'RELEASING',
  siteUrl:'https://anilist.co/anime/17',start:'2026-10-08',score:85,votes:140,popularity:10000};
const bgm={id:30,type:2,date:it.start,name:'星空',name_cn:'仰望星空',rating:{score:8,total:135}};
const mal={mal_id:19,score:8.02,scored_by:310,aired:{from:'2026-10-08T00:00:00+00:00'}};
const ids=[{sites:[{site:'aniList',id:'17'},{site:'bangumi',id:'30'},{site:'mal',id:'19'}]}];
const sample=()=>({today,quarters:[{key:'2026-FALL',title:'秋季',year:2026,season:'FALL',items:[it]}],
  sources:[],bangumi:{status:'ok',days:[]},week:{days:[]}});
const mock={pause:async()=>{},read:async u=>u.includes('githubusercontent')?ids:{data:u.includes('bgm.tv')?[bgm]:[mal]}};

test('只对评分分布人数求和，拒绝重复分箱、空分箱和无效人数',()=>{
  assert.equal(countRatings([{score:20,amount:2},{score:80,amount:12}]),14);
  for(const bad of [null,[],[{score:5,amount:10}],[{score:100,amount:1},{score:100,amount:2}],[{score:40,amount:-1}]])
    assert.equal(countRatings(bad),null);
  assert.equal(readScores({...it,votes:null},null,today)[0].count,null);
});

test('数据库匹配须核对作品编号、原名与日期，拒绝续集、标识冲突及未开播作品',()=>{
  const pair=(s=bgm,rows=[],a=[it])=>joinBangumi(a,[s],rows,today);
  assert.equal(pair().get(17).match,'exact');
  assert.equal(pair({...bgm,name:'另一译名'},ids).get(17).match,'ids');
  assert.equal(pair({...bgm,date:'2025-10-08'},ids).size,0);
  assert.equal(pair({...bgm,id:35},ids).size,0);
  assert.equal(pair(bgm,ids,[{...it,idMal:29}]).size,0);
  assert.equal(pair(bgm,ids,[{...it,status:'NOT_YET_RELEASED'}]).size,0);
  assert.equal(pair(bgm,[],[it,{...it,id:34}]).size,0);
  assert.equal(joinBangumi([it],[bgm,{...bgm,id:33}],[],today).size,0);
  assert.equal(joinMal([it],[mal],today).get(17).count,310);
  assert.equal(joinMal([it],[{...mal,mal_id:22}],today).size,0);
  assert.equal(joinMal([it],[{...mal,scored_by:0}],today).size,0);
  assert.equal(joinMal([it],[{...mal,aired:{from:'2025-10-08'}}],today).size,0);
});

test('同日复用，断流保留旧分但不参与排名，超过 14 天撤下，恢复后自动补上',async()=>{
  const first=sample();await collectRatings(first,{},mock);
  const failed={read:async()=>{calls++;throw Error('HTTP 429')},pause:async()=>{}};
  let calls=0;
  const cached=sample();await collectRatings(cached,first,failed);
  assert.equal(calls,0);assert.deepEqual(cached.ratings.entries,first.ratings.entries);
  const second={...sample(),today:'2026-12-29'};await collectRatings(second,cached,failed);
  assert.equal(calls,3);
  const e=second.ratings.entries[17];
  assert.ok(e.bgm.stale&&e.mal.stale);
  const scores=readScores(it,e,second.today);
  assert.equal(rankScores([{...it,scores}]).length,0);
  assert.match(scoreLinks({scores}),/旧值 2026-12-28/);
  const later={...sample(),today:'2027-01-12'};await collectRatings(later,second,failed);
  assert.deepEqual(later.ratings.entries,{});
  const back={...sample(),today:later.today};await collectRatings(back,later,mock);
  assert.equal(back.ratings.entries[17].bgm.asOf,later.today);
});

test('多站中位数、两站均值、站点门槛、分差和并列名次均按合格来源计算',async()=>{
  const data=sample();await collectRatings(data,null,mock);
  const info=data.ratings.entries[17];
  const scores=readScores(it,info,today);
  const items=[{...it,scores}];
  assert.equal(rankScores(items)[0].value,8.02);
  assert.equal(rankScores(items,'spread')[0].value,.5);
  assert.equal(rankScores(items,'ani')[0].value,8.5);
  assert.equal(rankScores(items,'mal',300)[0].value,8.02);
  assert.equal(rankScores(items,'all',200).length,0);
  assert.equal(rankScores(items,'bgm',136).length,0);
  items.push({id:18,scores:scores.slice(0,2)},{id:31,scores:scores.slice(0,2)});
  assert.deepEqual(rankScores(items).map(x=>[x.rank,x.value]),[[1,8.25],[1,8.25],[3,8.02]]);
  const page=renderAnime(data,{group:'ratings',query:'仰望'},()=>'',Date.parse(today));
  for(const token of ['仰望星空','8.02','https://bgm.tv/subject/30','https://myanimelist.net/anime/19','310 人','CC BY 4.0'])
    assert.ok(page.includes(token),token);
  assert.ok(!page.includes('10000'));
  assert.equal(readScores(it,{...info,start:'2024-01-01'},today).length,1);
  assert.equal(readScores({...it,start:'2027-01-01'},info,today).length,0);
  assert.equal(readScores({...it,idMal:130},info,today).length,2);
});
