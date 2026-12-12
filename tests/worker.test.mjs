import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/worker.js';

const news = {categories:[{name:'科技', subs:[{name:'应用', items:[
  {id:'n1', title:'News', titleZh:'新闻标题', source:'测试报', summary:'新闻摘要'}
]}]}]};
const hot = {platforms:[{name:'测试榜', items:[{id:'h1', title:'热搜标题'}]}]};
const digest = {summary:'今日摘要', items:[]};

// 所有请求均在内存中响应，无需网络或真实服务配置。
async function run(t, body, data = {news, hot, digest}, path = 'explain',
  services = {CUSTOM_BASE_URL:'https://model.invalid', CUSTOM_API_KEY:'mock'}) {
  const calls = [];
  let prompt;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const name = new URL(url).pathname.split('/').pop();
    calls.push(name);
    if (name === 'completions') {
      if (services.DEEPSEEK_API_KEY) assert.equal(new URL(url).origin,'https://api.deepseek.com');
      prompt = JSON.parse(options.body).messages[1].content;
      return Response.json({choices:[{message:{content:'测试回答'}}]});
    }
    const file = data[name.replace(/\.json$/, '')];
    if (file instanceof Error) throw file;
    return file instanceof Response ? file : Response.json(file);
  });
  const request = new Request('https://worker.invalid/' + path, {
    method:'POST', headers:{Origin:'https://reader.invalid'}, body:JSON.stringify(body)
  });
  const response = await worker.fetch(request, {
    ALLOW_ORIGIN:'https://reader.invalid', ...services
  });
  return {status:response.status, result:await response.json(), calls, prompt};
}

test('代理只配置 DeepSeek 时，自动模式仍能问答和详解', async t => {
  const services = {DEEPSEEK_API_KEY:'offline-test'};
  for (const [path,body] of [['chat',{question:'今日要点'}],['explain',{id:'n1'}]]) {
    const {status,result} = await run(t,body,undefined,path,services);
    assert.equal(status,200);
    assert.deepEqual(result,{provider:'DeepSeek',answer:'测试回答'});
    t.mock.restoreAll();
  }
});

test('新闻命中后直接详解，跳过热搜和简报', async t => {
  const {status, result, calls, prompt} = await run(t, {id:'n1'}, {news});
  assert.equal(status, 200);
  assert.deepEqual(result, {answer:'测试回答', provider:'自定义'});
  assert.deepEqual(calls, ['news.json','completions']);
  assert.match(prompt, /新闻标题\n来源: 测试报\n摘要: 新闻摘要/);
});

test('新闻未命中后查询热搜，保留平台名', async t => {
  const {status, calls, prompt} = await run(t, {id:'h1'});
  assert.equal(status, 200);
  assert.deepEqual(calls, ['news.json','hot.json','completions']);
  assert.match(prompt, /热搜标题\n来源: 测试榜/);
});

test('新闻网络失败时仍可详解热搜', async t => {
  const {status, calls} = await run(t, {id:'h1'}, {news:new Error('offline'), hot});
  assert.equal(status, 200);
  assert.deepEqual(calls, ['news.json','hot.json','completions']);
});

test('两份数据正常且均未命中时返回 404，不调用模型', async t => {
  const {status, calls, result} = await run(t, {id:'missing'});
  assert.equal(status, 404);
  assert.equal(result.error, '找不到该新闻');
  assert.deepEqual(calls, ['news.json','hot.json']);
});

test('新闻返回 HTTP 错误且热搜未命中时不误报条目不存在', async t => {
  const {status, calls, result} = await run(t, {id:'n1'}, {news:Response.json(news, {status:503}), hot});
  assert.equal(status, 500);
  assert.match(result.error, /暂时不可用/);
  assert.deepEqual(calls, ['news.json','hot.json']);
});

test('新闻未命中且热搜 JSON 损坏时不调用模型', async t => {
  const {status, calls} = await run(t, {id:'h1'}, {news, hot:new Response('bad json')});
  assert.equal(status, 500);
  assert.deepEqual(calls, ['news.json','hot.json']);
});

test('跳过缺少条目的分组，其他新闻仍可详解', async t => {
  const categories = [{subs:[{}]}, ...news.categories];
  const {status, calls} = await run(t, {id:'n1'}, {news:{categories}});
  assert.equal(status, 200);
  assert.deepEqual(calls, ['news.json','completions']);
});

test('未提供 id 时不发出请求', async t => {
  const {status, calls} = await run(t, {});
  assert.equal(status, 400);
  assert.deepEqual(calls, []);
});

test('普通问答继续使用新闻、热搜和简报', async t => {
  const {status, calls, prompt} = await run(t, {question:'今天有什么大事？'}, undefined, 'chat');
  assert.equal(status, 200);
  assert.deepEqual(calls, ['news.json','hot.json','digest.json','completions']);
  assert.match(prompt, /今日摘要/);
  assert.match(prompt, /热搜标题/);
  assert.match(prompt, /News/);
});
