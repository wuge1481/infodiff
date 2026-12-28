import test from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { renderAnime } from '../site/anime.js';

const now = Date.parse('2026-12-31T16:04Z'); // 北京时间 2027 年元旦，周五
const ep = iso => ({ airingAt: Date.parse(iso)/1000, episode: 2 });
const base = {
  id: 1, title: 'Example', titleNative:'原作', start:'2026-11-01', genres:['Sci-Fi'], studio:'Studio M',
  cover:'https://s4.anilist.co/real.jpg', siteUrl:'https://anilist.co/anime/1', next:ep('2026-12-31T16:05Z'),
};
const data = {
  today:'2026-12-30',
  quarters:[{ key:'2026-FALL', stale:true, items:[
    base,
    { id:2, title:'下周同一天', next:ep('2027-01-07T16:00Z') },
    { id:3, title:'已完结', start:'2026-11-06', weekday:5, cover:'https://s4.anilist.co.example.org/a.jpg' },
    { id:4, title:'已过期', next:ep('2026-12-31T16:04Z'), weekday:5, airing:'旧的放送时间' },
  ] }],
  week:{ days:[{ weekday:4, items:[{ ...base, ...base.next }] }] },
  bangumi:{ status:'ok', days:[{ weekday:6, items:[
    { name:'原作', nameCn:'星海', airDate:base.start },
    { name:'原作', nameCn:'前传', airDate:'2025-11-01' },
  ] }] },
};
const render = (state, source = data) => renderAnime(source, state, () => '无匹配', now);

test('下一话按北京日历日分组，跨年与下周同一星期不混淆，回退季度保留未来放送', () => {
  const html = render({ group:'next', filter:'5' });
  assert.match(html, /下一话 2/);
  assert.equal(html.match(/anime-today/g).length, 1);
  assert.match(html, /2027-01-01 周五.*今天/);
  assert.match(html, /00:05 · 第 2 话/);
  assert.match(html, /2027-01-08 周五/);
  assert.ok(html.indexOf('星海') < html.indexOf('下周同一天'));
  assert.doesNotMatch(html, /已过期|已完结/);
  assert.match(render({ group:'next', filter:'4' }), /无匹配/);
});

test('季度按下一话筛选，中文名严格匹配原名与日期，中文类型与工作室可组合搜索', () => {
  const all = render({});
  assert.match(all, /已完结/);
  assert.doesNotMatch(all, /旧的放送时间|前传|example\.org/);
  assert.match(all, /loading="lazy"[^>]+referrerpolicy="no-referrer"/);
  assert.match(all, /anime-placeholder/);
  const html = render({ group:'quarter', filter:'5', query:'星海 科幻 studio' });
  assert.match(html, /季度番表 1/);
  assert.match(html, /下一话 1/);
  assert.match(html, /今天 00:05/);
  assert.doesNotMatch(html, /已完结|已过期|下周同一天/);
  assert.match(render({ group:'quarter', filter:'5' }), /季度番表 2/);
  assert.match(render({ query:'前传' }), /data-group="bangumi" aria-pressed="true"/);
  assert.match(render({ group:'bangumi', filter:'5' }), /无匹配/);
  assert.match(render({}, {}), /data-retry/);
});

test('独立运行抓取脚本，跨年切季度，日期不补齐，空响应沿用旧数据且只写临时目录', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'infodiff-anime-'));
  t.after(() => rmSync(cwd, { recursive:true, force:true }));
  copyFileSync(new URL('../anime.mjs', import.meta.url), join(cwd, 'anime.mjs'));
  copyFileSync(new URL('../anime-ratings.mjs', import.meta.url), join(cwd, 'anime-ratings.mjs'));
  copyFileSync(new URL('../mal-archive.mjs', import.meta.url), join(cwd, 'mal-archive.mjs'));
  mkdirSync(join(cwd, 'site/data'), { recursive:true });
  const file = join(cwd,'site/data/anime.json');
  writeFileSync(file, JSON.stringify(data));
  const mock = `
    const now = ${now};
    globalThis.Date = class extends Date {
      constructor(...args) { super(...args.length ? args : [now]); }
      static now() { return now; }
    };
    globalThis.setTimeout = resolve => resolve();
    globalThis.fetch = async (url, opts) => {
      if (url.includes('bgm.tv')) return Response.json([{ weekday:{id:3}, items:[] }]);
      const {season} = JSON.parse(opts.body).variables;
      const media = season === 'FALL' ? [] : [
        {id:10, title:{native:'待定'}, startDate:{year:2027,month:4,day:null}},
        {id:11, title:{native:'待定年'}, startDate:{year:2027}, endDate:{year:2027,month:2,day:29}},
      ];
      return Response.json({data:{Page:{media}}});
    };
    await import('./anime.mjs');
  `;
  const result = spawnSync(process.execPath, ['--input-type=module','-'], {cwd, input:mock, encoding:'utf8', timeout:10000});
  assert.equal(result.status, 0, result.stderr);
  const snapshot = JSON.parse(readFileSync(file, 'utf8'));
  assert.equal(snapshot.today, '2027-01-01');
  assert.equal(snapshot.focusKey, '2027-WINTER');
  assert.deepEqual(snapshot.quarters.map(q => q.key), ['2026-FALL','2027-WINTER','2027-SPRING']);
  assert.equal(snapshot.quarters[0].stale, true);
  assert.equal(snapshot.quarters[0].items[3].next, undefined);
  assert.equal(snapshot.bangumi.status, 'stale');
  assert.equal(snapshot.bangumi.count, 2);
  const [month, year] = snapshot.quarters[1].items;
  assert.equal(month.start, '2027-04');
  assert.equal(month.weekday, null);
  assert.equal(year.start, '2027');
  assert.equal(year.end, '2027-02');
  assert.deepEqual(snapshot.week.days[4].items.map(it => it.id), [1,2]);
});
