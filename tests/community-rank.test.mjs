import test from 'node:test';
import assert from 'node:assert/strict';
import { communityPlatforms, communityItems } from '../community-rank.mjs';

const run = (id, data, limit) => communityItems(id, { readJSON: async () => data, limit });

test('社区平台使用唯一标识和公开来源，未知项和空额度不发起网络请求', async () => {
  assert.equal(new Set(communityPlatforms.map(p => p.id)).size, 7);
  for (const p of communityPlatforms) {
    assert.ok(p.name && p.description && p.url.startsWith('https://'));
    assert.equal(p.kind, p.id === 'wiki-zh' ? 'cn' : 'intl');
  }
  const readJSON = () => assert.fail('不应请求');
  assert.deepEqual(await communityItems('other',{readJSON}), []);
  assert.deepEqual(await communityItems('devto',{readJSON, limit:0}), []);
});

test('论文和模型读取官方趋势榜，保留低票领先项与有效名次，拒绝畸形 ID', async () => {
  const papers = await communityItems('hf-papers', {limit:2, readJSON: async (url, opts) => {
    assert.equal(new URL(url).searchParams.get('sort'),'trending');
    assert.ok(opts.timeoutMs <= 12000 && opts.headers.Accept === 'application/json');
    return [
      {paper:{id:'2601.12345',title:'Paper\n A',upvotes:0},numComments:2},
      {paper:{id:'../../redirect',title:'坏网址'}},
      {paper:{id:'2601.12345',title:'重复'}},
      {paper:{id:'2601.0031',title:'Paper B',upvotes:80}},
      {paper:{id:'2601.0032',title:'超过上限'}},
    ];
  }});
  assert.deepEqual(papers.map(p=>[p.rank,p.title,p.hot]),[[1,'Paper A','0 赞 · 2 评论'],[4,'Paper B','80 赞']]);
  assert.equal(papers[0].url,'https://huggingface.co/papers/2601.12345');
  const models = await run('hf-models',[null,{id:'brand/a?url=1'}, {id:'brand/a-2.0',trendingScore:964.5999999,likes:0}]);
  assert.deepEqual(models,[{rank:3,title:'brand/a-2.0',url:'https://huggingface.co/brand/a-2.0',hot:'趋势分 964.6 · 0 赞'}]);
});

test('Stack Overflow 解码代码标题且保留署名、许可，不信任伪装链接', async () => {
  const question = {
    title:'&lt;div&gt; &amp; &#x23; &#39; &#9999999;', link:'https://stackoverflow.com/questions/123/slug',
    owner:{display_name:'A&amp;B',link:'https://stackoverflow.com/users/42/ab'},
    answer_count:0, view_count:1024, content_license:'CC BY-SA 4.0',
  };
  const rows = await run('stackoverflow',{items:[
    {...question,link:'https://stackoverflow.com.fake.site/questions/42'},
    {...question,link:'https://a:pass@stackoverflow.com/questions/42'},
    question,
  ]});
  assert.deepEqual(rows,[{
    title:"<div> & # ' &#9999999;", url:question.link, author:'A&B', authorUrl:question.owner.link,
    hot:'0 回答 · 1,024 浏览', license:'CC BY-SA 4.0', rank:3,
  }]);
});

test('Lobsters 链接指向讨论页，DEV 限近 7 天，缺失热度不伪造数字', async () => {
  const discussions = await run('lobsters',[
    {title:'Article',url:'javascript:void(0)',comments_url:'https://lobste.rs/s/abc123/slug',score:-1,comment_count:0},
    {title:'bad',comments_url:'javascript:alert(1)'},
  ]);
  assert.deepEqual(discussions,[{rank:1,title:'Article',url:'https://lobste.rs/s/abc123/slug',hot:'-1 分 · 0 评论'}]);
  const rows = await communityItems('devto',{readJSON:async url => {
    assert.equal(new URL(url).searchParams.get('top'),'7');
    return [null,{title:'spam',url:'https://untrusted.example/a/b'},{title:'Blog',url:'https://dev.to/user/slug'}];
  }});
  assert.deepEqual(rows,[{title:'Blog',url:'https://dev.to/user/slug',hot:'',rank:3}]);
});

function daily(url, articles) {
  const [project,,year,month,day] = new URL(url).pathname.split('/').slice(-5);
  return {items:[{project:project.replace(/\.org$/,''),year,month,day,articles}]};
}

test('日榜剔除首页和管理页，保留原始名次和 UTC 日期，正确编码词条特殊字符', async () => {
  const calls = [];
  const rows = await communityItems('wiki-zh',{readJSON:async (url,opts) => {
    assert.match(opts.headers['User-Agent'],/github\.com\/wuge1481\/infodiff/);
    calls.push(url);
    if (calls.length===1) throw Error('HTTP 404');
    return daily(url,['Wikipedia:首页','Special:Search','Main_Page','..','词条_C#'].map((article,i)=>({article,views:1200,rank:i+1})));
  }});
  const dates=calls.map(url=>url.slice(-10).replaceAll('/','-'));
  assert.equal(Date.parse(dates[0])-Date.parse(dates[1]),86400000);
  assert.deepEqual(rows,[{
    title:'词条 C#', url:'https://zh.wikipedia.org/wiki/'+encodeURIComponent('词条_C#'), rank:5,
    hot:dates[1].slice(5)+' · 1,200 次浏览', sourceDate:dates[1], dataUrl:calls[1],
  }]);
});

test('日期不匹配、请求限流或其他网络故障都交给调用方回退', async () => {
  await assert.rejects(run('wiki-en',{items:[{project:'en.wikipedia.org',articles:[{}]}]}),/日期/);
  let calls=0;
  await assert.rejects(communityItems('wiki-en',{readJSON:async()=>{calls++;throw Error('HTTP 429');}}),/429/);
  assert.equal(calls,1);
  await assert.rejects(communityItems('hf-models',{readJSON:async()=>{throw Error('timeout');}}),/timeout/);
});
