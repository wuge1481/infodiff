import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/feedback.js';

const origin='https://feedback.invalid';
const text='匿名行文内容\n<b>纯文本</b>';
const params=message=>new URLSearchParams({message,consent:'yes'}).toString();

function feedback(t) {
  const put=t.mock.fn(async()=>{});
  const limit=t.mock.fn(async()=>({success:true}));
  const network=t.mock.method(globalThis,'fetch',async()=>{throw new Error('不应联系任何服务')});
  const invoke=({path='/submit',method='POST',body=params(text),headers={},env={}}={})=>{
    const request=new Request(origin+path,{
      method,body:method==='GET'?undefined:body,
      headers:{'Content-Type':'application/x-www-form-urlencoded',Origin:origin,
        'User-Agent':'PrivateBrowser',Cookie:'private=one','CF-Connecting-IP':'192.0.2.10',...headers}
    });
    return worker.fetch(request,{
      FEEDBACK_ENABLED:'true',FEEDBACK_KV:{put},FEEDBACK_RATE_LIMITER:{limit},...env
    });
  };
  t.after(()=>assert.equal(network.mock.callCount(),0));
  return {put,limit,invoke};
}

test('仅站主明确启用且具备存储和限流后才开放，无读取端点',async t=>{
  const {put,limit,invoke}=feedback(t);
  for (const env of [{FEEDBACK_ENABLED:undefined},{FEEDBACK_ENABLED:'false'},{FEEDBACK_KV:{}},{FEEDBACK_RATE_LIMITER:{}}]) {
    assert.equal((await invoke({env})).status,503);
    assert.equal((await invoke({env,path:'/',method:'GET'})).status,503);
  }
  const page=await invoke({method:'GET',path:'/'});
  assert.equal(page.status,200);
  assert.match(await page.text(),/action="\/submit"/);
  assert.match(page.headers.get('Content-Security-Policy'),/frame-ancestors 'none'/);
  assert.equal(page.headers.get('Cache-Control'),'no-store');
  assert.equal((await invoke({method:'GET',path:'/notes'})).status,404);
  assert.equal((await invoke({method:'GET',path:'/submit'})).status,405);
  assert.equal(limit.mock.callCount(),0);
  assert.equal(put.mock.callCount(),0);
});

test('只保留纯文本和有效期，不转存身份、请求头或日志，也不在响应中反射内容',async t=>{
  const {put,limit,invoke}=feedback(t);
  const result=await invoke();
  assert.equal(result.status,303);
  assert.equal(result.headers.get('Location'),'/thanks');
  assert.equal(result.headers.has('Set-Cookie'),false);
  const destination=await invoke({method:'GET',path:'/thanks'});
  assert.doesNotMatch(await destination.text(),/匿名行文内容|PrivateBrowser|192\.0/);
  assert.equal(put.mock.callCount(),1);
  const [key,content,options]=put.mock.calls[0].arguments;
  assert.match(key,/^note:[a-f0-9-]{36}$/);
  assert.equal(content,text);
  assert.deepEqual(options,{expirationTtl:7*86400});
  assert.deepEqual(limit.mock.calls[0].arguments,[{key:'feedback-submit'}]);
});

test('拒绝跨站和错误类型，限制字段、字符及实际字节，拦截疑似密钥',async t=>{
  const {put,invoke}=feedback(t);
  for (const [options,status] of [
    [{headers:{Origin:''}},403],[{headers:{Origin:'null'}},403],[{headers:{Origin:origin+'.other'}},403],
    [{headers:{'Sec-Fetch-Site':'cross-site'}},403],[{headers:{'Content-Type':'application/json'}},415],
    [{path:'/submit?from=test'},400],[{body:'message=oops'},400],[{body:'message=x&consent=yes&email=a'},400],
    [{body:params(' ')},400],[{body:params('x'.repeat(2001))},413],[{body:params('测试'.repeat(2000))},413],
    [{body:params('sk-'+'z'.repeat(40))},400],[{body:params('a\u0000b')},400]
  ]) assert.equal((await invoke(options)).status,status);
  assert.equal(put.mock.callCount(),0);
});

test('限流故障时不写入，存储错误不泄露详情',async t=>{
  const {put,limit,invoke}=feedback(t);
  limit.mock.mockImplementation(async()=>({success:false}));
  assert.equal((await invoke()).status,429);
  limit.mock.mockImplementation(async()=>{throw new Error('secret')});
  assert.equal((await invoke()).status,503);
  assert.equal(put.mock.callCount(),0);
  limit.mock.mockImplementation(async()=>({success:true}));
  put.mock.mockImplementation(async()=>{throw new Error('secret')});
  const response=await invoke();
  assert.equal(response.status,503);
  assert.doesNotMatch(await response.text(),/secret/);
});
