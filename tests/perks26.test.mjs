import test from 'node:test';
import assert from 'node:assert/strict';
import { parseDomestic, combineGlobal } from '../perks.mjs';
import { renderPerks } from '../site/perks.js';

const now = new Date('2026-12-26T07:00:00Z');
const render = (data, filter = 'all', query = '', time = now) =>
  renderPerks(data, { filter, query }, () => '<div>没有结果</div>', time);
const table = (validity, url = 'https://site.example/page.html', note = '核实于 2026年12月12日') => `## Part 1
### 1. 测试平台
| 字段 | 详情 |
| --- | --- |
| 平台名称 | [测试平台](${url}) |
| 注册福利 | 免费测试 |
| 有效期 | ${validity} |
| 备注 | ${note} |
| 邀请奖励 | 邀请码 ABCD |
| 邀请注册入口 | 邀请码 ABCD |
| 学生福利 | 开源项目可申请资助 |
## Part 2
### 2. 其它内容`;

test('福利截止日只采用完整有效日期，不把核实日、开始日或缺年份的日期顺延', () => {
  const [row] = parseDomestic(table('2026-10-01 至 2026年12月31日'), now);
  assert.equal(row.expiresAt, '2026-12-31');
  assert.equal(row.status, 'ending');
  assert.equal(parseDomestic(table('2027-01-02'), now)[0].status, 'ending');
  assert.equal(row.verifiedAt, '2026-12-12');
  assert.equal(row.note, '核实于 2026年12月12日');
  assert.equal(row.hasStudent, false);
  assert.equal(row.referral, "邀请码");
  assert.equal(row.url, 'https://site.example/page.html');
  for (const value of ['核实于 2026-12-10', '活动有效期至 2月28日', '2026年2月29日', '2026-02-31', '2026年12月15日起']) {
    const [item] = parseDomestic(table(value), now);
    assert.equal(item.expiresAt, '', value);
    assert.equal(item.status, 'unverified', value);
  }
  const [expired] = parseDomestic(table('活动至 2025年12月28日', 'https://site.example/i/code', '2026年1月1日变更'), now);
  assert.equal(expired.status, 'expired');
  assert.equal(expired.verifiedAt, '');
  assert.equal(expired.url, 'https://site.example/');
});

test('北京午夜后重算旧快照，已过期活动退出学生福利且不改写输入', () => {
  const domestic = [{ name:'校园', expiresAt:'2026-12-26', hasStudent:true, status:'active', stale:true }];
  const before = render({ domestic }, 'student', '', Date.parse('2026-12-26T15:59:59.999Z'));
  assert.match(before, /今天截止/);
  assert.match(before, /沿用旧版/);
  const after = Date.parse('2026-12-26T16:00:00.000Z');
  assert.match(render({ domestic }, 'student', '', after), /显示 0 \/ 1 条/);
  assert.match(render({ domestic }, 'expired', '', after), /perk-badge expired/);
  assert.equal(domestic[0].status, 'active');
});

test('平台筛选和搜索数量一致，跨目录搜索提供切换入口，兼容旧链接与 Markdown', () => {
  const domestic = [
    { name:'A', referral:'邀请码 ABCD', url:'https://site.example/ai.html/', note:'规则；字段：详情；邀请注册入口：邀请码 ABCD',
      status:'unverified', hasStudent:true, student:'开源项目可申请资助' },
    { name:'B', status:'active', hasStudent:true, student:'在校生' },
    { name:'C', status:'active' },
  ];
  const data = { domestic, global:[{ name:'OnlyAPI', models:['Model-One'] }] };
  const html = render(data);
  assert.match(html, /href="https:\/\/site\.example\/ai\.html"/);
  assert.doesNotMatch(html, /字段：详情|ABCD/);
  assert.match(html, /学生福利 1/);
  assert.match(render(data,'student'), /显示 1 \/ 3 条/);
  assert.match(render(data,'active','在校生'), /显示 1 \/ 3 条/);
  assert.match(render(data,'all','model-one'), /查看免费 API中的 1 条结果/);
  assert.match(render(data,'global','model-one'), /显示 1 \/ 1 条/);
  assert.match(render(null), /data-retry/);
});

test('API 按实际探测结果分组，未测和探测失败分开显示，不把占位文本当模型', () => {
  const global = [
    { name:'Bad', status:'partial', probe:{ ok:0, failing:35, untested:0 } },
    { name:'Some', status:'ok', probe:{ ok:1, failing:0, untested:7 } },
    { name:'All', probe:{ ok:3, failing:0, untested:0 }, models:['Model-A', '+ 55 more models'] },
    { name:'No', probe:{ ok:0, failing:0, untested:3 } },
  ];
  const merged = combineGlobal({ providers:global.map(row => ({
    provider:row.name, status:'Degraded', probe_ok:row.probe.ok,
    probe_failing:row.probe.failing, probe_untested:row.probe.untested,
  })) });
  assert.deepEqual(Object.fromEntries(merged.global.map(row => [row.name, row.status])),
    { Bad:'down', Some:'partial', All:'ok', No:'unverified' });
  assert.ok(merged.global.every(row => row.statusRaw === 'Degraded'));
  for (const [i, filter] of ['down','partial','ok','unknown'].entries()) {
    const html = render({ global }, filter);
    assert.match(html, /显示 1 \/ 4 条/);
    assert.ok(html.includes('>' + global[i].name + '<'));
    assert.doesNotMatch(html, /55 more/);
  }
  assert.match(render({ global }, 'partial'), /未测 <b>7/);
});

test('外部文本转义，拒绝无效入口，保留用户检查跳转域名的机会', () => {
  const html = render({ global:[
    { name:'<script>', url:'javascript:alert(1)', models:['<img>'], detail:'<svg>' },
    { name:'拒绝凭据', url:'https://name:pass@evil.example/' },
    { name:'平台', url:'https://site.example/profile' },
  ] }, 'global');
  assert.doesNotMatch(html, /<script>|<img>|<svg>|javascript:|evil\.example/);
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /class="perk-region">site\.example/);
  assert.match(html, /rel="noopener noreferrer"/);
});

test('任一免费 API 目录失效都只沿用自身，另一侧的新增、更新与移除仍生效', () => {
  const free = { catalog_updated_at:'2026-12-23', providers:[
    { provider:'Merged', probe_ok:1, api_key_url:'https://site.example/key' },
    { provider:'FreeOnly', probe_ok:2 },
  ] };
  const mn = { lastUpdated:'2026-12-22', providers:[
    { name:'Merged', description:'旧说明', url:'https://site.example/docs' },
    { name:'DirectoryOnly', description:'目录独有' },
  ] };
  const prev = combineGlobal(free, mn);
  assert.equal(prev.global.length, 3);
  const first = combineGlobal({ providers:[] }, { providers:[
    { name:'Merged', description:'新说明' }, { name:'New' },
  ] }, prev);
  assert.deepEqual(first.sources.map(s => [s.status, s.count]), [['stale',2],['ok',2]]);
  assert.equal(first.sources[0].updatedAt, '2026-12-23');
  const merged = first.global.find(it => it.name === 'Merged');
  assert.equal(merged.detail, '新说明');
  assert.deepEqual(merged.staleSources, ['freellm']);
  assert.ok(first.global.some(it => it.name === 'New' && !it.stale));
  assert.ok(!first.global.some(it => it.name === 'DirectoryOnly'));
  const second = combineGlobal({ providers:[{ provider:'NewAPI' }] }, null, prev);
  assert.equal(second.global.find(it => it.name === 'Merged').url, 'https://site.example/docs');
  assert.ok(second.global.some(it => it.name === 'NewAPI' && !it.stale));
  assert.ok(second.global.some(it => it.name === 'DirectoryOnly' && it.stale));
  const both = combineGlobal(null, null, prev);
  assert.deepEqual(both.sources.map(s => [s.status, s.count]), [['stale',2],['stale',2]]);
  assert.equal(both.global.length, 3);
  assert.deepEqual(combineGlobal(null, null).sources.map(s => s.status), ['error','error']);
});
