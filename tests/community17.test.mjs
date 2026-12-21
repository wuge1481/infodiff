import test from 'node:test';
import assert from 'node:assert/strict';
import { communityItems } from '../community-rank.mjs';

const at=Date.now()-3_600_000;
const run=(id,data)=>communityItems(id,{readJSON:async()=>data});
const community={
  actor_id:'https://lemmy.world/c/technology',id:21,visibility:'Public',
  nsfw:false,removed:false,deleted:false,hidden:false,
};
function topic(id, override={}, group={}) {
  return {
    creator:{name:'private'},
    community:{...community,...group},
    post:{id,community_id:21,deleted:false,removed:false,nsfw:false,published:new Date(at).toISOString(),
      name:'Tech news',url:'https://outside.example.org/',body:'private',...override},
    counts:{post_id:id,comments:0,score:-2},
  };
}

test('Lemmy 只收公开科技讨论，保留排名和真实净分，不转存正文、用户或外链',async()=>{
  let requests=0;
  const rows=await communityItems('lemmy-tech',{readJSON:async(url,opts)=>{
    requests++;
    assert.equal(url,'https://lemmy.world/api/v3/post/list?community_name=technology&sort=Hot&limit=30');
    assert.equal(opts.headers.Accept,'application/json');
    return {posts:[null, topic(5),topic(5),{...topic(6),counts:{post_id:5,score:200}}]};
  }});
  assert.equal(requests,1);
  const common={title:'Tech news',publishedAt:new Date(at).toISOString()};
  assert.deepEqual(rows,[
    {...common,rank:2,url:'https://lemmy.world/post/5',hot:'-2 分 · 0 评论'},
    {...common,rank:4,url:'https://lemmy.world/post/6',hot:''},
  ]);
});

test('Lemmy 排除错社区、非公开、敏感、移除、时间异常和格式无效的帖子',async()=>{
  const posts=[
    topic('../9'),topic(0),topic(1,{community_id:8}),topic(1,{}, {actor_id:'https://lemmy.world.evil.org/c/technology'}),
    topic(2,{}, {visibility:'LocalOnly'}),topic(2,{}, {hidden:true}),topic(2,{nsfw:true}),topic(2,{nsfw:undefined}),
    topic(4,{deleted:true}),topic(4,{removed:true}),topic(5,{published:'?'}),
    ...[-31,1].map(n=>topic(6,{published:new Date(at+n*86400000).toISOString()})),
  ];
  assert.deepEqual(await run('lemmy-tech',{posts}),[]);
  assert.deepEqual(await run('lemmy-tech',{posts:{}}),[]);
  await assert.rejects(communityItems('lemmy-tech',{readJSON:async()=>{throw Error('HTTP 429');}}),/429/);
});

const question={
  title:'Time &amp; gravity',creation_date:Math.floor(at/1000),link:'https://physics.stackexchange.com/questions/45/foo',
  question_id:45,owner:{user_id:43,link:'https://physics.stackexchange.com/users/43/foo',display_name:'A&amp;B'},
  answer_count:2,view_count:2000,content_license:'CC BY-SA 4.0',
};

test('Physics 保留开放提问的作者、原链接、授权和名次，拒绝不完整或跨站署名',async()=>{
  const items=[
    {closed_date:1},{locked_date:1},{content_license:undefined},{content_license:'other'},
    {owner:{}},{owner:{...question.owner,user_id:12}},{owner:{...question.owner,link:'https://physics.stackexchange.com.evil.org/users/43/foo'}},
    {question_id:11},{creation_date:100},{link:'https://stackoverflow.com/questions/45/foo'}, {},
  ].map(changes=>({...question,...changes}));
  const rows=await communityItems('physics',{readJSON:async url=>{
    assert.equal(url,'https://api.stackexchange.com/2.3/questions?site=physics&sort=hot&order=desc&pagesize=30');
    return {items};
  }});
  assert.deepEqual(rows,[{
    title:'Time & gravity',rank:11,author:'A&B',authorUrl:question.owner.link,url:question.link,
    publishedAt:new Date(question.creation_date*1000).toISOString(),license:'CC BY-SA 4.0',hot:'2 回答 · 2,000 浏览',
  }]);
});

test('Stack Exchange 请求退避适用于同一轮的另一站点，其他域名不受影响',async()=>{
  let calls=0;
  const readJSON=async()=>{calls++;return {backoff:60,items:[],posts:[]};};
  await communityItems('stackoverflow',{readJSON});
  await assert.rejects(communityItems('physics',{readJSON}),/429/);
  assert.equal(calls,1);
  await communityItems('lemmy-tech',{readJSON});
  assert.equal(calls,2);
});

test('两种热榜均限制 30 天新鲜度，允许少量时钟偏差',async t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.UTC(2026,9,1)});
  for (const [seconds,expected] of [[-30*86400-1,0],[-30*86400,1],[900,1],[901,0]]) {
    const ms=Date.now()+seconds*1000;
    const posts=[topic(8,{published:new Date(ms).toISOString()})];
    const items=[{...question,creation_date:ms/1000}];
    assert.equal((await run('lemmy-tech',{posts})).length,expected);
    assert.equal((await run('physics',{items})).length,expected);
  }
});
