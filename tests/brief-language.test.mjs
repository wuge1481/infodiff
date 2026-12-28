import {test} from 'node:test';
import assert from 'node:assert/strict';
import {needsChinese,headline,topicFor,retryHeadings} from '../brief-language.mjs';
import {gather,writeBrief} from '../brief-pipeline.mjs';
import {applyTranslation} from '../translation.mjs';
import {copyText,renderBrief} from '../site/brief.js';
import {ruleBrief} from '../rule-brief.mjs';

const first={title:'A team of experimental OpenAI agents wrote love songs',titleZh:'一组实验性 OpenAI 智能体写了情歌。 📝：@author https://t.co/aB3 - X',url:'https://example.org/story',source:'报道',lang:'en'};
const other={title:'Video from another event released',titleZh:'另一件事的视频已发布',source:'周报',url:'https://example.org/item'};
const feed=(items=[first,other])=>[{name:'媒体',subs:[{name:'通讯',items}]}];
const mock=topics=>({generate:async()=>({items:topics.map(x=>({topic:'包装后的小道消息',importance:82,overview:'未核实断言',sources:['N1','N2'],...x}))})});
test('首条译文用于回退，机器翻译不会让原本无关的标题通过证据核对',async()=>{
  const news=feed([first,{...other,titleZh:first.titleZh}]);
  const {text}=gather(news,[]);
  assert.doesNotMatch(text,/情歌/);
  for(const kind of ['digest','daily']){
    const out=await writeBrief(mock([{}]),news,[],kind,String);
    const it=out.items[0];
    assert.equal(it.topic,'一组实验性 OpenAI 智能体写了情歌。');
    assert.equal(it.topicTranslation,'source');
    assert.ok(it.insufficient);
    assert.match(it.overview,/移除存疑引用/);
    assert.deepEqual(it.sources,[{source:first.source,title:first.title,url:first.url}]);
    assert.doesNotMatch(JSON.stringify(out),/未核实断言|包装后/);
    const state={view:kind,data:{history:{}},category:'all',query:'',mode:'summary'};
    assert.match(renderBrief(out,state,()=>''),/原题译文/);
    const copy=copyText(out,state);
    assert.match(copy,/写了情歌/);
    assert.match(copy,/experimental OpenAI/);
    assert.match(copy,/材料有限/);
  }
});
test('英文模型题与纯热榜、规则模式均可使用同源中文，已有中文题不替换',async()=>{
  const [{topic:a},{topic:b}]=(await writeBrief(mock([{sources:['N1'],topic:'实验与智能体'},{sources:['N2'],topic:'Video from another event',overview:'有关视频的说明'}]),feed(),[],'digest',String)).items;
  assert.equal(a,'实验与智能体'); assert.equal(b,other.titleZh);
  const hot=[{name:'讨论',items:[other]}];
  const item=(await writeBrief(mock([{sources:['H1']}]),[],hot,'digest',String)).items[0];
  assert.equal(item.topic,b); assert.match(item.overview,/仅有热榜/);
  const rules=ruleBrief([],hot);
  assert.equal(rules.items[0].topic,b);
  assert.equal(rules.items[0].sources[0].title,other.title);
});
test('沿用旧简报时只重译相匹配的公开原题，外文回显不算成功，内容、日期、链接与风险不变',async()=>{
  const digest={date:'2026-12-28',stale:true,items:[{topic:other.title.slice(0,14),sources:[other],insufficient:true,overview:'仍待核实'}]};
  assert.deepEqual(await retryHeadings(digest,async()=>{throw Error()}),{changed:true,missing:1});
  assert.deepEqual(await retryHeadings(digest,async()=>new Map([[other.title,'Video from a clip']])),{changed:false,missing:1});
  const r=await retryHeadings(digest,async ts=>{assert.deepEqual(ts,[other.title]);return new Map([[other.title,other.titleZh]])});
  assert.deepEqual(r,{changed:true,missing:0});
  assert.deepEqual(digest,{date:'2026-12-28',stale:true,items:[{topic:other.titleZh,topicTranslation:'source',sources:[other],insufficient:true,overview:'仍待核实'}]});
  await retryHeadings(digest,assert.fail);
  const mismatch={items:[{topic:'A different event',sources:[other]}]};
  await retryHeadings(mismatch,assert.fail);await retryHeadings(mismatch,assert.fail);
  assert.equal(mismatch.items[0].topic,'A different event');
});
test('缺译留原题，保留产品名、完整字符，拒绝报错文字和非中文缓存',async()=>{
  assert.ok(needsChinese(other.title));
  assert.equal(needsChinese('Claude Code 推出更新'),false);
  assert.ok(headline('新'.repeat(78)+'🌙作品').isWellFormed());
  assert.equal(topicFor('',{...first,titleZh:'MYMEMORY WARNING 翻译失败'},true).topicTranslation,'pending');
  const item={...first,titleZh:''};
  const {titles}=await applyTranslation({categories:feed([item])},{categories:feed([{...first,titleZh:'Another English title'}])},async()=>new Map([[first.title,'still English']]));
  assert.equal(titles.done,0);
  assert.equal(item.titleZh,'');
});

test('只将真正的突发新闻前缀修成快讯，重用当天标题也纠正误译，保留原文证据',async()=>{
  const title='BREAKING | Company releases new robot - More tools announced - Another line';
  const titleZh='打破|这家公司发布新款机器人 - 宣布更多工具 - 还有一条';
  const t=topicFor('',{title,titleZh},true);
  assert.equal(t.topic,'快讯 · 这家公司发布新款机器人');
  assert.equal(topicFor('',{title:'Breaking a speed record',titleZh:'打破世界速度纪录'},true).topic,'打破世界速度纪录');
  const row={topic:titleZh,topicTranslation:'source',sources:[{title}]};
  assert.deepEqual(await retryHeadings({items:[row]},assert.fail),{changed:true,missing:0});
  assert.equal(row.topic,t.topic);
  assert.equal(row.sources[0].title,title);
  const hot=[{kind:'intl',items:[{title},{title:'中文 词组'},{title:'example.org'}]}];
  const r=await applyTranslation({platforms:hot},{platforms:[{kind:'intl',items:[{title,titleZh}]}]},assert.fail);
  assert.deepEqual(r.titles,{total:1,done:1,reused:1});
  assert.ok(hot[0].items[0].titleZh.startsWith('快讯 · '));
});
