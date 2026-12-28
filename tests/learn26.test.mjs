import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { updateLearn } from '../learn-update.mjs';
import { initLearn, renderLearn } from '../site/learn.js';

const concept = {
  id:'dns', term:'DNS', area:'net', level:1, oneLiner:'域名解析', analogy:'电话簿',
  detail:'查地址', why:'方便记忆', example:'访问网站', related:[],
};
const question = {
  id:'q-dns', q:'如何查地址？', options:['DNS','CPU','RAM','GPU'], answer:0,
  explain:'域名解析', area:'net', concept:'dns',
};
const course = {
  updatedAt:'2026-12-01', areas:[{id:'net',name:'网络'}], concepts:[concept], quiz:[question],
  paths:[{id:'a',name:'网络',stages:[{name:'第一段',concepts:['dns']}]}],
  resources:[{name:'网络速成',level:'入门',url:'https://example.org'}],
};
const day = 86400000;
const today = Date.parse('2026-12-07T16:00:00Z');
const week = Math.floor((today + 8 * 3600000) / (day * 7));

function install(t, key, value) {
  const prior = Object.getOwnPropertyDescriptor(globalThis, key);
  Object.defineProperty(globalThis, key, {value, configurable:true});
  t.after(() => prior ? Object.defineProperty(globalThis, key, prior) : delete globalThis[key]);
}

test('兼容旧收藏与成绩，排除无效进度和格式错误的本地分数', t => {
  t.mock.method(Date, 'now', () => today);
  const store = {
    'infodiff-learn-learn-saved':'["dns","removed"]',
    'infodiff-learn-learned':'["removed","dns","dns"]',
    'infodiff-learn-stage':'{"a:0":true,"old:0":true}',
    'infodiff-learn-quiz':JSON.stringify({week, total:1, score:1}),
  };
  install(t, 'localStorage', {getItem:k => store[k]});
  const html = renderLearn(course, {});
  assert.match(html, /已学会 <b>1\/1/);
  assert.match(html, /收藏 <b>1</);
  assert.match(html, /路径完成 <b>1\/1/);
  assert.match(html, /本周成绩 <b>1 \/ 1/);
  store['infodiff-learn-quiz'] = JSON.stringify({week, total:1, score:'<img>'});
  const fresh = renderLearn(course, {});
  assert.doesNotMatch(fresh, /<img>|本周成绩/);
  assert.match(fresh, /已答 0\/1/);
});

test('小测拦截漏答、保存草稿，增题不改已答试卷，重做保留原卷，换周另开新卷', t => {
  let now = today;
  t.mock.method(Date, 'now', () => now);
  const store = new Map();
  install(t, 'localStorage', {getItem:k => store.get(k), setItem:(k,v) => store.set(k,v)});
  install(t, 'CSS', {escape:String});
  const input = {value:'',focus(){}};
  const elements = {'#qaInput':input, '#qaPanel':{hidden:false}, '#qaForm':{requestSubmit:() => assert.fail('不能直接发送')}};
  install(t, 'document', {querySelector:key => elements[key]});
  const handlers = {}, notices = [], state = {query:''};
  const card = {dataset:{cid:'dns'},open:true};
  const main = {
    addEventListener:(k,v) => { handlers[k] = v; },
    querySelectorAll:() => card.open ? [card] : [],
    querySelector:key => key.startsWith('details') ? card : {focus(){}, scrollIntoView(){}, closest(){ return this; }},
  };
  const data = {...course, quiz:[question,{...question,id:'q-test',q:'选一项'}]};
  let html;
  function render() { html = renderLearn(data, state); card.open = false; }
  initLearn({main, state, render, notify:s => notices.push(s)});
  const click = (act, v) => handlers.click({target:{closest:() => ({dataset:{learnAct:act,v,id:'dns'},closest:() => null})}});
  const answer = (i, value) => handlers.change({target:{
    matches:s => s === '[data-learn-quiz]', dataset:{learnQuiz:String(i)}, value:String(value),
  }});
  render();
  click('quiz-submit');
  assert.match(notices.at(-1), /第 1 题/);
  assert.equal(store.size, 0);
  answer(0, 1);
  assert.equal(JSON.parse(store.get('infodiff-learn-quiz')).answers[0], 1);
  click('quiz-submit');
  assert.match(notices.at(-1), /第 2 题/);
  data.quiz.reverse().push({...question,id:'q-new',q:'新增题目'});
  render();
  assert.match(html, /已答 1\/2/);
  assert.match(html, /value="1" data-learn-quiz="0" checked/);
  assert.doesNotMatch(html.split('id="learn-quiz"')[1].split('</section>')[0], /新增题目/);
  assert.deepEqual(JSON.parse(store.get('infodiff-learn-quiz')).ids,['q-dns','q-test']);
  answer(1, 0);
  click('quiz-submit');
  assert.match(html, /本周成绩 <b>1 \/ 2/);
  assert.match(html, /class="wrong">CPU · 你的选择/);
  assert.match(html, /DNS ✓ 正解 · 你的选择/);
  assert.match(html, /返回小测/);
  click('quiz-retry');
  assert.match(html, /已答 0\/2/);
  answer(0, 1);
  now += 7 * day;
  answer(1, 0);
  assert.match(html, /已答 0\/3/);
  assert.match(notices.at(-1), /小测已换新/);
  const saved=JSON.parse(store.get('infodiff-learn-history'));
  assert.equal(saved.length,2);
  assert.equal(saved[0].submitted,true);
  assert.deepEqual(saved[0].answers,[1,0]);
  assert.deepEqual(saved[1].answers,[1,null]);
  click('res', '进阶');
  assert.match(html, /这个难度没有匹配的资源/);
  assert.match(html, /data-learn-act="res" data-v="all"/);
  click('res', 'all');
  assert.match(html, /网络速成/);
  card.open = true;
  click('save');
  assert.equal(card.open, true);
  click('jump','saved');
  assert.match(html, /已收藏 1/);
  click('ask');
  assert.match(input.value, /DNS/);
  input.value = '原有草稿';
  click('ask');
  assert.equal(input.value, '原有草稿');
});

function fixture(t, data) {
  const dir = mkdtempSync(join(tmpdir(), 'infodiff-learn-'));
  t.after(() => rmSync(dir, {force:true, recursive:true}));
  const file = join(dir, 'learn.json');
  writeFileSync(file, JSON.stringify(data));
  return file;
}

test('通识更新只接纳完整、唯一、答案有效且能回看概念的题目，按北京时间每周最多更新一次', async t => {
  const file = fixture(t, course);
  let calls = 0;
  const generator = {enabled:true, async generate() {
    calls++;
    const invalid = [
      {answer:null}, {answer:false}, {answer:4}, {explain:''}, {concept:'unknown'},
      {options:['A','','B','C','D']}, {options:['A','a','C','D']}, {q:question.q},
    ];
    return {
      concepts:[{...concept,id:'invalid',term:'缺失',example:''},
        {...concept,id:'wan',term:'广域网',related:['wan','dns','invalid','dns']}],
      quiz:[...invalid.map((patch,i) => ({...question,id:'bad-'+i,q:'题目'+i,...patch})),
        {...question,id:'valid',q:'新题目',concept:'wan'}, {...question,id:'dup',q:'新 题 目'}],
    };
  }};
  await updateLearn({file, generator, now:today});
  const data = JSON.parse(readFileSync(file,'utf8'));
  assert.equal(data.updatedAt,'2026-12-08');
  assert.deepEqual(data.quiz.map(q => q.id), ['q-dns','valid']);
  assert.deepEqual(data.concepts.map(c => c.id), ['dns','wan']);
  assert.deepEqual(data.concepts[1].related, ['dns']);
  await updateLearn({file, generator, now:today + 7 * day - 1});
  assert.equal(calls,1);
});

test('已达旧上限仍能追加，生成失败和无效内容不覆盖原文件', async t => {
  const concepts = Array.from({length:120}, (_,i) => ({...concept,id:'k-'+i,term:'条目'+i}));
  const file = fixture(t,{...course,concepts,quiz:[]});
  const initial = readFileSync(file,'utf8');
  for (const generate of [async () => { throw new Error('生成失败'); },
    async () => ({concepts:[{...concept,example:''}],quiz:[question]})]) {
    await updateLearn({file, now:today, generator:{enabled:true, generate}});
    assert.equal(readFileSync(file,'utf8'), initial);
  }
  await updateLearn({file,now:today,generator:{enabled:true,generate:async()=>({concepts:[concept],quiz:[question]})}});
  const next=JSON.parse(readFileSync(file,'utf8'));
  assert.equal(next.concepts.length,121);
  assert.deepEqual(next.concepts.slice(0,120),concepts);
  assert.equal(next.quiz[0].concept,'dns');
});
