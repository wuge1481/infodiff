import assert from 'node:assert/strict';
import test from 'node:test';
import {createGenerator} from '../generation.mjs';
import {ruleBrief, canUseRules} from '../rule-brief.mjs';

const remote={AI_BASE_URL:'https://provider.invalid/v1',AI_MODEL:'model',AI_API_KEY:'offline-cloud',DEEPSEEK_API_KEY:'offline-deepseek'};
const ok=async()=>JSON.stringify({choices:[{message:{content:'{"items":[]}'}}]});

test('显式开启本机服务时只使用数字环回地址，不发送任意云端密钥',async()=>{
  for(const [LOCAL_AI,port] of [['ollama',11434],['lmstudio',1234]]) {
    const service=createGenerator({...remote,LOCAL_AI,LOCAL_AI_MODEL:'local-model'},async(url,init)=>{
      assert.equal(url,'http://127.0.0.1:'+port+'/v1/chat/completions');
      assert.equal(init.headers.Authorization,undefined);
      assert.equal(init.redirect,'error');
      assert.equal(JSON.parse(init.body).model,'local-model');
      assert.doesNotMatch(JSON.stringify(init),/offline-cloud|offline-deepseek/);
      return ok();
    });
    assert.equal(service.enabled,true);
    assert.deepEqual(await service.generate('system','question'),{items:[]});
    assert.equal(service.stats.mode,'local');
  }
});

test('错误或危险配置停在规则模式，自定义服务不接收 DeepSeek 的专用凭据',async t=>{
  const send=t.mock.fn(ok);
  for(const values of [
    {LOCAL_AI:'ollama'}, {LOCAL_AI:'unknown',LOCAL_AI_MODEL:'model'},
    {LOCAL_AI:'lmstudio',LOCAL_AI_MODEL:'model',LOCAL_AI_PORT:'8080@other.invalid'},
    {LOCAL_AI:'lmstudio',LOCAL_AI_MODEL:'model',LOCAL_AI_PORT:'65536'},
    {AI_BASE_URL:'https://user@model.invalid'},{AI_BASE_URL:'http://model.invalid'},
    {AI_API_KEY:''},{AI_BASE_URL:'https://model.invalid/query?key=x'},
    {AI_CALL_LIMIT:'0'},{AI_CALL_LIMIT:'bad'},{AI_CALL_LIMIT:'101'}
  ]) {
    const service=createGenerator({...remote,...values},send);
    assert.equal(service.enabled,false);
    await assert.rejects(service.generate('system','data'));
  }
  assert.equal(send.mock.callCount(),0);
});

test('预算包括模型出错和非 JSON 输出，并发调用不能多花一次',async t=>{
  const send=t.mock.fn(async()=>'{bad');
  const service=createGenerator({...remote,AI_CALL_LIMIT:'2'},send);
  await Promise.all([1,2,3].map(()=>assert.rejects(service.generate('s','q'))));
  assert.equal(send.mock.callCount(),2);
  assert.deepEqual(service.stats,{mode:'remote',limit:2,calls:2,failed:2,blocked:1});
  assert.doesNotMatch(JSON.stringify(service),/offline-cloud|offline-deepseek/);
});

test('纯规则摘要能聚类提取关键词，拒绝旧材料、重复链接及危险链接',()=>{
  const title='国际空间站完成新一轮轨道调整';
  const news=[{name:'自然学科',subs:[
    {stale:true,items:[{title:'旧链接',url:'https://old.invalid'}]},
    {name:'航天',items:[
      {title,summary:'原站摘要',url:'https://news.invalid/a',source:'新闻'},
      {title:'重复链接',url:'https://news.invalid/a'},
      {title:'不可用链接',url:'javascript:void(0)'},
      {title:'账号信息',url:'https://user:pass@other.invalid'},
    ]},
  ]}];
  const hot=[{name:'快讯',items:[
    {title:'另外一件不同的话题',url:'https://news.invalid/b'},
    {title:title+'任务',url:'https://hot.invalid/topic'}
  ]}];
  const brief=ruleBrief(news,hot);
  assert.equal(brief.method,'rules');
  assert.equal(brief.items.length,2);
  const item=brief.items[0];
  assert.equal(item.sources.length,2);
  assert.ok(item.tags.length);
  assert.match(item.overview,/原站摘要/);
  assert.equal(item.importance,undefined);
  assert.equal(ruleBrief([],hot.map(p=>({...p,stale:true}))),null);
});

test('规则不覆盖同日或未来的模型稿，规则稿和上期内容可以更新',()=>{
  const old={date:'2026-12-21',items:[{}]};
  assert.equal(canUseRules(old,'2026-12-21'),false);
  assert.equal(canUseRules(old,'2026-12-20'),false);
  assert.equal(canUseRules(old,'2026-12-22'),true);
  assert.equal(canUseRules({...old,method:'rules'},'2026-12-21'),true);
});
