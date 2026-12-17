import test from 'node:test';
import assert from 'node:assert/strict';
import {archiveNavigation, copyText, renderBrief} from '../site/brief.js';
import {renderHot, renderNews} from '../site/feeds.js';

const day = '2026-12-11';
const items = [
  {topic:'主题甲', category:'科技', overview:'内容甲', sources:[{source:'示例', title:'标题',url:'https://example.org/a'}]},
  {topic:'主题乙', category:'财经', overview:'内容乙'}
];
const brief = {date:day, items, summary:'整期概览'};
const reader = {view:'digest', date:'', query:'', category:'all', data:{digest:brief}};

test('归档索引迟到、重复或缺少直链日期，仍按日期定位相邻期',()=>{
  const state = {...reader,date:'2026-12-07'};
  assert.deepEqual(archiveNavigation(state),{dates:[state.date],older:undefined,newer:''});
  const dates = ['2026-12-05','2026-12-10','2026-12-10','无日期','2026-12-08'];
  state.data = {history:{dates}};
  assert.deepEqual(archiveNavigation(state),{
    dates:['2026-12-10','2026-12-08',state.date,'2026-12-05'],older:'2026-12-05',newer:'2026-12-08'
  });
  assert.equal(archiveNavigation({...state,date:'2026-12-05'}).older,undefined);
  assert.equal(archiveNavigation({...state,date:'2026-12-10'}).newer,'');
});

test('最新日榜与当日归档重叠时，连续翻阅不重复同一天',()=>{
  const other = '2026-12-10';
  const state = {...reader,view:'daily',data:{daily:{date:day},history:{dates:[day,other]}}};
  assert.deepEqual(archiveNavigation(state),{dates:[day,other],older:other,newer:undefined});
  assert.equal(archiveNavigation({...state,date:other}).newer,'');
});

test('页面和筛选复制都保留归档日期、正文日期及旧版提示',()=>{
  const state = {...reader,date:'2026-12-12',category:'科技'};
  const stale = {...brief,stale:true};
  const text = copyText(stale,state);
  assert.ok(text.startsWith('【每日信息差 · 2026-12-11】'));
  for (const result of [text,renderBrief(stale,state,assert.fail)]) {
    assert.match(result,/归档于 2026-12-12，简报标注日期为 2026-12-11 · 沿用旧版/);
  }
  assert.match(text,/主题甲/);
  assert.ok(text.includes('https://example.org/a'));
  assert.doesNotMatch(text,/主题乙|整期概览/);
  assert.match(copyText(brief,reader),/整期概览/);
  assert.doesNotMatch(copyText(brief,{...reader,date:day,query:'乙'}),/主题甲|整期概览|归档于|沿用旧版/);
});

test('热搜直达后保留当前平台，折叠平台不影响全局检索',()=>{
  const platforms = Array.from({length:9},(_,i)=>({id:'p'+i,name:'站点'+i,items:[{title:'话题'+i}]}));
  const state = {platform:'p8',query:'',expansions:new Set()};
  const html = renderHot({platforms},state,assert.fail);
  assert.match(html,/data-platform="p8" aria-pressed="true"/);
  assert.doesNotMatch(html,/data-platform="p7"/);
  assert.match(renderHot({platforms},{...state,query:'话题7'},assert.fail),/话题7/);
  state.expansions.add('platforms');
  assert.match(renderHot({platforms},state,assert.fail),/data-platform="p7"/);
});

test('新闻列表隐藏重复摘要，保留不同的正文与原文链接',()=>{
  const state = {query:'',filter:'all',sub:'all',group:'all',expansions:new Set(),favs:new Set(),read:new Set()};
  const news = [{title:'消息 - 日报',summary:'消息 日报',url:'https://example.org/a'},
    {title:'消息 - 日报',summary:'有新进展',url:'https://example.org/b'}];
  const html = renderNews({categories:[{subs:[{items:news}]}]},state,assert.fail);
  assert.doesNotMatch(html,/<p>消息 日报<\/p>/);
  assert.match(html,/<p>有新进展<\/p>/);
  assert.ok(html.includes('href="https://example.org/a"'));
});

test('跨分类的同一原文只显示一份收藏，筛选第二分类仍可找到',()=>{
  const item = {title:'跨分类报道',url:'https://example.org/story'};
  const data = {categories:[{id:'c',subs:['应用','研究'].map(name=>({id:name,name,items:[item]}))}]};
  const state = {query:'',filter:'favs',sub:'all',group:'all',expansions:new Set(),favs:new Set([item.url]),read:new Set()};
  const count = s=>renderNews(data,s,assert.fail).match(/data-star/g)?.length;
  assert.equal(count(state),1);
  assert.equal(count({...state,query:'研究'}),1);
  assert.equal(count({...state,sub:'研究'}),1);
  assert.equal(count({...state,filter:'all'}),2);
});

test('补齐归档后，入口日期落后时前后翻阅保持时间顺序',()=>{
  const dates=['2026-12-16','2026-12-15','2026-12-14','2026-12-13'];
  const state={view:'daily',data:{daily:{date:dates[2]},history:{dates}}};
  assert.deepEqual(archiveNavigation(state),{dates,older:dates[3],newer:dates[1]});
  assert.equal(archiveNavigation({...state,date:dates[3]}).newer,'');
  assert.equal(archiveNavigation({...state,date:dates[0]}).newer,undefined);
});
