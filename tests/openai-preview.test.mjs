import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

// Run the actual browser request helper in isolation with fake endpoint responses.
// No browser storage, real service keys, or network access.
const src=readFileSync(new URL('../site/assistant.js',import.meta.url),'utf8')
  .replace(/^import .*$/gm,'').replace('export { initAssistant };','globalThis.testAnswer=answer;');
test('问答助手仅发送明确选择的 Worker 服务；本机不发请求，失败不换模型',async()=>{
  const calls=[];let fail=false, timeouts=[];
  const realm=vm.createContext({AbortSignal:{timeout:ms=>(timeouts.push(ms),AbortSignal.timeout(ms))}, fetch:async(url,opts)=>{
    const body=JSON.parse(opts.body);
    calls.push({url,body,headers:opts.headers});
    if(fail) return new Response('{}',{status:500});
    return Response.json({answer:'模拟回答',provider:({'openai':'OpenAI · Luna','openai-sol':'OpenAI · Sol','openai-astra':'OpenAI · Astra Max'})[body.provider]||'DeepSeek'});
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
  assert.equal((await run('openai-sol')).provider,'OpenAI · Sol');
  assert.equal(calls.at(-1).body.provider,'openai-sol');
  assert.equal(timeouts.at(-1),60000);
  assert.equal((await run('openai-astra')).provider,'OpenAI · Astra Max');
  assert.equal(calls.at(-1).body.provider,'openai-astra');
  assert.equal(timeouts.at(-1),110000);
  fail=true;
  assert.equal(await run('openai-astra'),'');
  assert.equal(calls.length,6);
  assert.equal(calls.at(-1).body.provider,'openai-astra');
  assert.equal(await run('local'),'');
  assert.equal(calls.length,6);
});

// Exercise the actual initAssistant event handlers with a minimal DOM adapter.
// This covers the provider list, warning visibility and reconnect behavior,
// without ever opening a live page or using a secret.
test('实际问答下拉只展示配置的档位，高价档必须主动选择，价格和重连提示同步',async()=>{
  const html=readFileSync(new URL('../site/index.html',import.meta.url),'utf8');
  const elements=new Map(Array.from(html.matchAll(/id="([^"]+)"/g),m=>[m[1],null]));
  class Element {
    constructor(){this.value='';this.hidden=true;this.children=[];this.checked=false;}
    replaceChildren(...items){this.children=items;this.value=items[0]?.value||'';}
    add(item){this.children.push(item);}
    get length(){return this.children.length;}
    append(...items){this.children.push(...items);}
    querySelector(){return new Element();}
    closest(){return new Element();}
    focus(){}
    setAttribute(){}
    toggleAttribute(name,on){this[name]=on;}
    setCustomValidity(){}
    reportValidity(){}
    showModal(){this.open=true;}
    close(){this.open=false;if(this.onclose)this.onclose();}
    scrollIntoView(){}
  }
  for(const id of elements.keys())elements.set(id,new Element());
  const $=selector=>{
    const id=selector.slice(1);
    assert.ok(elements.has(id),'HTML 缺失 '+selector);
    return elements.get(id);
  };
  const pref=new Map([['provider','openai-astra'],['worker','https://worker.invalid']]);
  const calls=[];
  let configured=['openai','openai-sol','openai-astra','deepseek','kimi','custom'];
  const uiSrc=src.replace('globalThis.testAnswer=answer;','globalThis.testUI=initAssistant;');
  const win={addEventListener(){}};win.top=win.self=win;
  const ctx=vm.createContext({AbortSignal,URL,
    Option:class {constructor(label,value){this.label=label;this.value=value;}},
    document:{addEventListener(){},createElement(){return new Element();}},
    window:win, localStorage:{getItem(){return null;}},
    prefs:{get:(k,d)=>pref.get(k)??d,set:(k,v)=>(pref.set(k,v),true)},
    presets:{},validBase:x=>x||'',
    fetch:async(url,opt)=>{
      calls.push({url,opt});
      return Response.json({configured});
    }
  });
  vm.runInContext(uiSrc,ctx);
  ctx.testUI({$,loadData:async()=>({}),configureRefresh(){},notify(){}});
  const connect=async()=>{
    $('#settingsBtn').onclick();
    $('#connection').value='worker';
    $('#connection').onchange();
    $('#worker').value='https://worker.invalid';
    $('#token').value='offline'.repeat(8);
    await $('#preferences').onsubmit({preventDefault(){}});
    // wait for lookup triggered by panel opening / form save to settle
    await new Promise(resolve=>setImmediate(resolve));
  };
  await connect();
  $('#qaFab').onclick();
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual($('#qaProvider').children.map(o=>o.value),['local','auto','deepseek','kimi','custom','openai','openai-sol','openai-astra']);
  assert.equal($('#qaProvider').value,'local');
  assert.equal($('#qaCostHint').hidden,true);
  for(const [id,price] of [['openai','0.10'],['openai-sol','2'],['openai-astra','8']]){
    $('#qaProvider').value=id;$('#qaProvider').onchange();
    assert.equal($('#qaCostHint').hidden,false);
    assert.ok($('#qaCostHint').textContent.includes('$'+price));
  }
  assert.equal(pref.get('provider'),'openai-astra');
  // Same-page panel re-opening keeps an explicit selection.
  $('#qaFab').onclick();$('#qaFab').onclick();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal($('#qaProvider').value,'openai-astra');
  // Reconnect cannot silently restore a high-cost provider.
  await connect();
  assert.equal($('#qaProvider').value,'local');
  assert.equal($('#qaCostHint').hidden,true);
  configured=['openai']; // older deployed Worker remains compatible
  $('#qaFab').onclick();$('#qaFab').onclick();
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual($('#qaProvider').children.map(o=>o.value),['local','auto','openai']);
  assert.ok(calls.every(call=>call.url.endsWith('/providers')));
});
