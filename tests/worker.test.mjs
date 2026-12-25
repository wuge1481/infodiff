import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/worker.js';

const news = {categories:[{name:'科技', subs:[{name:'应用', items:[
  {id:'n1', title:'News', titleZh:'新闻标题', source:'测试报', summary:'新闻摘要'}
]}]}]};
const hot = {platforms:[{name:'测试榜', items:[{id:'h1', title:'热搜标题'}]}]};
const digest = {summary:'今日摘要', items:[]};
const token = 'test'.repeat(8);
const origin = 'https://reader.invalid';
const services = {CUSTOM_BASE_URL:'https://model.invalid', CUSTOM_API_KEY:'mock'};

function invoke(path, {method = 'POST', headers, body, env} = {}) {
  const request = new Request('https://worker.invalid/' + path, {
    method, headers:{
      Origin:origin, 'Content-Type':'application/json', Authorization:'Bearer ' + token, ...headers,
    }, body,
  });
  return worker.fetch(request, {
    ALLOW_ORIGIN:origin, WORKER_ACCESS_TOKEN:token, ...env,
  });
}

// 所有请求均在内存中响应，无需网络或真实服务配置。
async function run(t, body, data = {news, hot, digest}, path = 'explain',
  env = services) {
  const calls = [];
  let prompt;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const name = new URL(url).pathname.split('/').pop();
    calls.push(name);
    if (name === 'completions') {
      if (env.DEEPSEEK_API_KEY) assert.equal(new URL(url).origin,'https://api.deepseek.com');
      prompt = JSON.parse(options.body).messages[1].content;
      return Response.json({choices:[{message:{content:'测试回答'}}]});
    }
    const file = data[name.replace(/\.json$/, '')];
    if (file instanceof Error) throw file;
    return file instanceof Response ? file : Response.json(file);
  });
  const response = await invoke(path, {body:JSON.stringify(body),env});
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

test('预检只允许名单中的确切来源，多个来源按实际请求响应', async t => {
  const outbound = t.mock.method(globalThis,'fetch',async () => Response.error());
  const env = {...services, ALLOW_ORIGIN:'https://first.invalid, ' + origin + ', '};
  const preflight = await invoke('providers',{method:'OPTIONS',headers:{Authorization:''},env});
  assert.equal(preflight.status,204);
  assert.equal(preflight.headers.get('Access-Control-Allow-Origin'),origin);
  assert.equal(preflight.headers.get('Vary'),'Origin');
  assert.match(preflight.headers.get('Access-Control-Allow-Headers'),/Authorization/);
  assert.match(preflight.headers.get('Access-Control-Allow-Methods'),/GET/);
  for (const Origin of ['', 'null', 'https://other.invalid']) {
    const response = await invoke('providers',{method:'GET',headers:{Origin},env});
    assert.equal(response.status,403);
    assert.equal(response.headers.get('Access-Control-Allow-Origin'),null);
  }
  const response = await invoke('providers',{method:'GET',env:{...env,KIMI_API_KEY:'test'}});
  assert.equal(response.headers.get('Cache-Control'),'no-store');
  assert.deepEqual(await response.json(),{configured:['kimi','custom']});
  assert.equal(outbound.mock.callCount(),0);
});

test('未配置独立访问令牌或凭证不符，拒绝问答、详解和服务查询', async t => {
  const outbound = t.mock.method(globalThis,'fetch',async () => Response.error());
  const limit = t.mock.fn(async () => ({success:true}));
  for (const path of ['providers','explain','chat']) {
    const input = path==='providers' ? {method:'GET'} : {body:JSON.stringify({id:'n1',question:'测试'})};
    for (const [env, Authorization, status] of [
      [{WORKER_ACCESS_TOKEN:undefined},'Bearer '+token,503],
      [{WORKER_ACCESS_TOKEN:token.slice(1)},'Bearer '+token.slice(1),503],
      [{CUSTOM_API_KEY:token},'Bearer '+token,503],
      [{},'',401], [{},'Bearer '+'z'.repeat(token.length),401],
    ]) {
      const result = await invoke(path,{...input,headers:{Authorization},
        env:{...services,AI_RATE_LIMITER:{limit},...env}});
      assert.equal(result.status,status);
      assert.ok(!(await result.text()).includes(token));
    }
  }
  assert.equal(outbound.mock.callCount(),0);
  assert.equal(limit.mock.callCount(),0);
});

test('拒绝不支持的路由、错误服务、畸形和超长输入，按字节限制无长度声明的请求', async t => {
  const outbound = t.mock.method(globalThis,'fetch',async () => Response.error());
  const valid = JSON.stringify({question:'测试'});
  for (const [path, options, status] of [
    ['other',{body:valid},404], ['prefix/chat',{body:valid},404],
    ['chat',{method:'GET'},405], ['providers',{},405],
    ['chat',{body:valid,headers:{'Content-Type':'text/plain'}},415],
    ['chat',{body:'{'},400], ['chat',{body:'null'},400],
    ['chat',{body:JSON.stringify({question:[]})},400],
    ['chat',{body:JSON.stringify({question:'测试',provider:'unknown'})},400],
    ['chat',{body:JSON.stringify({question:'q'.repeat(2001)})},400],
    ['explain',{body:JSON.stringify({id:'x'.repeat(2049)})},400],
    ['chat',{body:valid,headers:{'Content-Length':'16385'}},413],
    ['chat',{body:JSON.stringify({question:'测试',extra:'字'.repeat(6000)})},413],
  ]) {
    const response = await invoke(path,{...options,env:{...services,DEEPSEEK_API_KEY:'test'}});
    assert.equal(response.status,status);
  }
  assert.equal(outbound.mock.callCount(),0);
});

test('问答和详解共用限流计数，超限或绑定故障时不发请求', async t => {
  const outbound = t.mock.method(globalThis,'fetch',async () => Response.error());
  const limit = t.mock.fn(async () => ({success:false}));
  const env = {...services, AI_RATE_LIMITER:{limit}};
  const body = JSON.stringify({question:'测试',id:'n1'});
  for (const path of ['chat','explain']) {
    const response = await invoke(path,{env,body});
    assert.equal(response.status,429);
  }
  assert.deepEqual(limit.mock.calls.map(c=>c.arguments[0]),[{key:'infodiff-ai'},{key:'infodiff-ai'}]);
  limit.mock.mockImplementation(async () => { throw new Error('private details'); });
  const failure = await invoke('chat',{env,body});
  assert.equal(failure.status,503);
  assert.doesNotMatch(await failure.text(),/private details/);
  assert.equal(outbound.mock.callCount(),0);
});

test('代理拒绝无效自定义地址，不向数据源转发任何凭证，上游跳转或异常只返回通用错误', async t => {
  const outbound = t.mock.method(globalThis,'fetch',async (url, options) => {
    if (url.endsWith('news.json')) return Response.json(news);
    return Response.redirect('https://other.invalid/',307);
  });
  const body = JSON.stringify({id:'n1',provider:'custom'});
  for (const base of ['http://model.invalid', 'https://user@model.invalid', 'https://model.invalid/?q=x',
    'https://model.invalid/#fragment']) {
    const response = await invoke('explain',{body,env:{...services,CUSTOM_BASE_URL:base}});
    assert.equal(response.status,400);
  }
  assert.equal(outbound.mock.callCount(),0);
  const env = {...services,AI_RATE_LIMITER:{limit:async () => ({success:true})}};
  const response = await invoke('explain',{body,env});
  assert.equal(response.status,500);
  assert.equal(outbound.mock.callCount(),2);
  const [snapshot,model] = outbound.mock.calls.map(c=>c.arguments[1]);
  for (const options of [snapshot,model]) {
    assert.equal(options.redirect,'manual');
    assert.ok(options.signal instanceof AbortSignal);
  }
  assert.equal(snapshot.headers,undefined);
  assert.equal(model.headers.Authorization,'Bearer '+services.CUSTOM_API_KEY);
  outbound.mock.mockImplementation(async () => { throw new Error('private details'); });
  const error = await invoke('chat',{env,body:JSON.stringify({question:'测试'})});
  assert.equal(error.status,500);
  assert.doesNotMatch(await error.text(),/private details/);
});

test('独立部署按数据目录推断来源，来源白名单不改变读取目录，畸形配置拒绝外发', async t => {
  const trace = [];
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    const u=new URL(url);
    if (u.hostname==='model.invalid') return Response.json({choices:[{message:{content:'ok'}}]});
    trace.push([url,options.headers]);
    return Response.json(news);
  });
  const body=JSON.stringify({id:'n1', DATA_BASE:'https://ignore.invalid'});
  for (const DATA_BASE of ['https://key@reader.invalid/','http://reader.invalid','https://reader.invalid/?secret']) {
    assert.equal((await invoke('explain',{body,env:{...services,DATA_BASE}})).status,503);
  }
  const env={...services,DATA_BASE:origin+'/reader/data/',ALLOW_ORIGIN:undefined};
  assert.equal((await invoke('explain',{body,env,headers:{Origin:'https://other.invalid'}})).status,403);
  assert.equal((await invoke('explain',{body,env})).status,200);
  assert.equal((await invoke('explain',{body,env:{...services,DATA_BASE:'https://data.invalid/site/data'}})).status,200);
  assert.deepEqual(trace,[[origin+'/reader/data/news.json',undefined],['https://data.invalid/site/data/news.json',undefined]]);
});

test('OpenAI 三档均仅显式选择、使用固定模型和标准速度；自动仍选原服务', async t => {
  const env={DEEPSEEK_API_KEY:'fake-deepseek',OPENAI_API_KEY:'fake-openai'};
  const trace=[];
  const specs={
    openai:['gpt-6-luna','none',600,'OpenAI · Luna'],
    'openai-sol':['gpt-6.2-sol','low',2400,'OpenAI · Sol'],
    'openai-astra':['gpt-6.3-astra','max',8192,'OpenAI · Astra Max'],
  };
  let selected='openai';
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    const u=new URL(url);
    trace.push({u,options});
    if(u.hostname==='api.openai.com'){
      assert.equal(u.pathname,'/v1/responses');
      assert.equal(options.headers.Authorization,'Bearer fake-openai');
      assert.equal(options.redirect,'manual');
      const b=JSON.parse(options.body);
      const [model,effort,cap,label]=specs[selected];
      assert.equal(b.model,model);
      assert.deepEqual(b.reasoning,{effort});
      assert.equal(b.max_output_tokens,cap);
      assert.equal(b.service_tier,'default');
      assert.equal(b.store,false);
      assert.match(b.input,/今日摘要|新闻标题/);
      return Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:label+' 测试回答'}]}]});
    }
    if(u.hostname==='api.deepseek.com'){
      assert.equal(options.headers.Authorization,'Bearer fake-deepseek');
      return Response.json({choices:[{message:{content:'DeepSeek 测试回答'}}]});
    }
    assert.equal(options.headers,undefined);
    return Response.json({news,hot,digest}[u.pathname.split('/').pop().replace('.json','')]);
  });
  const list=await invoke('providers',{method:'GET',env});
  assert.deepEqual(await list.json(),{configured:['deepseek','openai','openai-sol','openai-astra']});
  assert.equal(trace.length,0);
  for(const [provider,[,,,label]] of Object.entries(specs)){
    selected=provider;
    for(const [path,input] of [['chat',{question:'今天要点'}],['explain',{id:'n1'}]]){
      const body={...input,provider,model:'unauthorized-model',reasoning:{effort:'persistent'},max_output_tokens:999999,service_tier:'ultrafast'};
      const res=await invoke(path,{body:JSON.stringify(body),env});
      assert.equal(res.status,200);
      assert.deepEqual(await res.json(),{answer:label+' 测试回答',provider:label});
    }
  }
  const res=await invoke('chat',{body:JSON.stringify({question:'测试'}),env});
  assert.deepEqual(await res.json(),{answer:'DeepSeek 测试回答',provider:'DeepSeek'});
  const n=trace.length;
  for(const provider of ['auto','local','ultra','gpt-6.3-astra','constructor','__proto__', ['openai-astra']]){
    const r=await invoke('chat',{body:JSON.stringify({question:'测试',provider}),env:{OPENAI_API_KEY:'fake-openai'}});
    assert.equal(r.status,400);
  }
  assert.equal(trace.length,n);
});

test('OpenAI 余额不足/超限、未配置或使用模型密钥作令牌时，不自动调用其他模型', async t => {
  const calls=[];
  const env={DEEPSEEK_API_KEY:'fake-deepseek',OPENAI_API_KEY:'fake-openai'};
  t.mock.method(globalThis,'fetch',async(url)=>{
    calls.push(url);
    if(url.endsWith('news.json')) return Response.json(news);
    return Response.json({error:{code:'credit_balance_exhausted'}},{status:429});
  });
  for(const provider of ['openai','openai-sol','openai-astra']){
    const body=JSON.stringify({provider,id:'n1'});
    const before=calls.length;
    const fail=await invoke('explain',{env,body});
    assert.equal(fail.status,500);
    assert.deepEqual(calls.slice(before).filter(u=>u.startsWith('https://api.')),['https://api.openai.com/v1/responses']);
    assert.doesNotMatch(await fail.text(),/fake-openai|credit_balance_exhausted/);
    const after=calls.length;
    assert.equal((await invoke('explain',{env:{DEEPSEEK_API_KEY:'fake-deepseek'},body})).status,400);
    assert.equal((await invoke('explain',{env:{...env,OPENAI_API_KEY:token},body})).status,503);
    assert.equal(calls.length,after);
  }
});

test('Astra 到达输出上限时不展示不完整答案，也不发起重试', async t => {
  const calls=[];
  t.mock.method(globalThis,'fetch',async(url)=>{
    calls.push(url);
    if(url.endsWith('news.json')) return Response.json(news);
    return Response.json({status:'incomplete',incomplete_details:{reason:'max_output_tokens'},output:[{type:'reasoning'},{type:'message',content:[{type:'output_text',text:'不完整回答'}]}]});
  });
  const env={OPENAI_API_KEY:'offline-key',DEEPSEEK_API_KEY:'offline-other'};
  const res=await invoke('explain',{env,body:JSON.stringify({provider:'openai-astra',id:'n1'})});
  assert.equal(res.status,500);
  assert.doesNotMatch(await res.text(),/不完整回答/);
  assert.deepEqual(calls.filter(u=>u.startsWith('https://api.')),['https://api.openai.com/v1/responses']);
});
