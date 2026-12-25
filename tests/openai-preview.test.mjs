import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

// Run the actual browser request helper in isolation with fake endpoint responses.
// No browser storage, real service keys, or network access.
const src=readFileSync(new URL('../site/assistant.js',import.meta.url),'utf8')
  .replace(/^import .*$/gm,'').replace('export { initAssistant };','globalThis.testAnswer=answer;');
test('问答助手仅发送明确选择的 Worker 服务；本机不发请求，失败不换模型',async()=>{
  const calls=[];let fail=false;
  const realm=vm.createContext({AbortSignal, fetch:async(url,opts)=>{
    const body=JSON.parse(opts.body);
    calls.push({url,body,headers:opts.headers});
    if(fail) return new Response('{}',{status:500});
    return Response.json({answer:'模拟回答',provider:body.provider==='openai'?'OpenAI · Luna':'DeepSeek'});
  }});
  vm.runInContext(src,realm);
  const worker={kind:'worker',base:'https://worker.invalid',key:'synthetic-proxy-token'};
  const run=choice=>realm.testAnswer('简报测试',{},null,worker,choice);
  assert.equal(await run('local'),'');
  assert.equal(calls.length,0);
  assert.equal((await run('openai')).provider,'OpenAI · Luna');
  assert.equal(calls.length,1);
  assert.equal(calls[0].body.provider,'openai');
  fail=true;
  assert.equal(await run('openai'),'');
  assert.equal(calls.length,2);
  assert.equal(calls[1].body.provider,'openai');
  fail=false;
  assert.equal((await run('deepseek')).provider,'DeepSeek');
  assert.equal(calls.length,3);
  assert.equal(calls[2].body.provider,'deepseek');
  assert.equal(calls[2].body.question,calls[0].body.question);
  assert.equal(await run('local'),'');
  assert.equal(calls.length,3);
});
