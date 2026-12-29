import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {checkPayUpdate} from '../pay-update.mjs';
import {readCatalog,areaOrder} from '../site/pay-catalog.js?v=49';
import {catalog,useReports} from '../site/work-core.js?v=49';
import {atlasState,atlasLink,atlasView,atlasRows,atlasCSV} from '../site/pay-atlas.js?v=49';

const raw=JSON.parse(readFileSync(new URL('../site/data/pay-reports.json',import.meta.url)));
const copy=()=>structuredClone(raw);
const config=path=>atlasState('#careers/atlas/'+path);

test('年鉴独立加载并保留逐年观测空格，核对两个单位类别的全国行',()=>{
  assert.match(atlasView({}),/内置全国行业榜/);
  assert.ok(useReports(raw));
  assert.deepEqual(catalog.byProvince.map(p=>p.province),areaOrder);
  const b=catalog.yearbook;
  assert.deepEqual(b.years.slice(0,10),[2016,2017,2018,2019,2020,2021,2022,2023,2024,2025]);
  const first=b.years.slice(0,10).map(y=>b.editions.get(y));
  const cells=first.flatMap(e=>[...e.non.rows.slice(1),...e.private.rows.slice(1)]).flat();
  assert.equal(cells.length,12090);
  assert.equal(cells.filter(n=>n!=null).length,12003);
  assert.ok(cells.every(n=>n===null||Number.isSafeInteger(n)&&n>0));
  for(const e of first){
    for(const k of ['non','private']){
      assert.equal(e[k].rows.length,32);
      assert.ok(e[k].rows.every(row=>row.length===(k==='non'?20:19)));
      assert.ok(e[k].url.includes('/'+(e.year+1)+'/html/'));
    }
    assert.equal(e.private.rows[9][2],null);
  }
  assert.equal(b.editions.get(2025).non.rows[0][0],129441);
  assert.equal(b.editions.get(2025).private.rows[0][0],71590);
  assert.equal(b.editions.get(2025).non.rows[9][0],250196);
  assert.equal(b.editions.get(2024).non.rows[9][0],239557);
});

test('省榜排除全国，行业榜排除合计，选中项可查准确名次和年额，筛选不重排',()=>{
  const cfg=config('bj/0/non/2025/areas/value/cn');
  const all=atlasRows(cfg),only=atlasRows(cfg,'北京');
  assert.equal(all.total,31);
  assert.equal(all.current,2);
  assert.equal(only.count,31);
  assert.equal(only.rows.length,1);
  assert.equal(only.rows[0].rank,2);
  assert.equal(all.rows[0].row.name,'上海');
  assert.equal(all.rows[1].row.value,232740);
  assert.equal(all.rows[1].row.previous,224608);
  assert.equal(all.now.other,129441);
  assert.equal(all.rows[1].row.rate,(232740-224608)/224608);
  const sectors=atlasRows(config('cn/9/non/2025/sectors/value/cn'));
  assert.equal(sectors.count,19);
  assert.equal(sectors.now.other,null);
  assert.equal(sectors.rows[0].row.value,248752);
  assert.ok(!sectors.rows.some(r=>r.row.name==='合计'));
  const privateRows=atlasRows(config('cn/0/private/2025/sectors/value/sh'));
  assert.equal(privateRows.count,18);
  assert.equal(privateRows.current,null);
  assert.equal(privateRows.rows[0].row.name,'金融业');
});

test('缺年、缺列或缺上期时不参与同比；不跨缺口连线和排名',()=>{
  const cfg=config('xz/0/private/2017/areas/value/cn');
  const data=atlasRows(cfg);
  assert.equal(data.current,null);
  assert.equal(data.now.value,null);
  assert.equal(data.count,30);
  assert.equal(data.rows.at(-1).row.id,'xz');
  assert.equal(data.rows.at(-1).rank,null);
  const gaps=atlasRows({...cfg,by:'rise',year:2020});
  assert.ok(gaps.now.value>0);
  assert.equal(gaps.now.previous,null);
  assert.equal(gaps.current,null);
  assert.equal(gaps.rows.at(-1).row.rate,null);
  const empty=atlasRows({...cfg,by:'drop',year:2016});
  assert.equal(empty.count,0);
  assert.ok(empty.rows.every(r=>r.rank===null));
  const qh=atlasView({atlas:config('qh/16/private/2017/areas/rise/qh')});
  assert.match(qh,/本年度该项无公布值/);
  assert.match(qh,/d="M0 [\d.]+ M[\d.]+ /);
  assert.doesNotMatch(qh,/undefined|NaN|Infinity/);
});

test('未舍入的同比决定顺序，相等并列，搜索保留完整样本名次',()=>{
  const data=copy(),last=data.yearbook.editions.find(t=>t.year===2025),prev=data.yearbook.editions.find(t=>t.year===2024);
  for(const i of [1,2,3,4]){
    last.non.rows[i][0]=i===2?150001:i===4?74000:150000;
    prev.non.rows[i][0]=100000;
  }
  assert.ok(useReports(data));
  try{
    const d=atlasRows(config('bj/0/non/2025/areas/rise/cn'));
    assert.deepEqual(d.rows.slice(0,3).map(r=>r.rank),[1,2,2]);
    assert.equal(d.rows[0].row.id,'tj');
    assert.equal(d.rows[3].rank,4);
    assert.equal(atlasRows({...d.cfg,by:'drop'},'山西').rows[0].rank,1);
  }finally{useReports(raw);}
});

test('分享链接限已知字段，整榜和走势导出保留单位、原表及缺值',()=>{
  const cfg=config('xz/0/private/2017/areas/value/bj');
  assert.deepEqual(atlasState(atlasLink(cfg)),cfg);
  assert.deepEqual(config('__proto__/91/toString/1000/constructor/constructor/__proto__'),atlasState());
  assert.equal(config('cn/19/private').sector,0);
  assert.doesNotMatch(atlasView({atlas:cfg},'<script>'),/<script>/);
  const table=atlasCSV(cfg),history=atlasCSV(cfg,true);
  assert.equal(table.trim().split('\n').length,32);
  assert.equal(history.trim().split('\n').length,catalog.yearbook.years.length+1);
  assert.match(table,/2017,西藏,合计,城镇私营单位,,,,年平均工资,,https:/);
  assert.match(history,/2017,西藏,合计,城镇私营单位,,,,北京,\d+,https:/);
  assert.doesNotMatch(table+history,/undefined|NaN|Infinity/);
});

test('自动更新不能删除或改写旧年度、错用年鉴链接、挪动全国值或接受缺行',()=>{
  const data=copy();
  data.sources[0].checked='2027-04-01';
  checkPayUpdate(raw,data);
  for(const edit of [
    a=>a.yearbook.editions.splice(2,1),
    a=>a.yearbook.editions[0].private.rows[4][0]++,
    a=>a.tables.splice(2,1),
    a=>a.tables[1].url='https://www.stats.gov.cn/another'
  ]){
    const bad=copy();edit(bad);
    assert.throws(()=>checkPayUpdate(raw,bad));
  }
  for(const edit of [
    b=>b.editions[9].non.rows[0][0]++,
    b=>b.editions[0].non.rows.splice(2,1),
    b=>b.editions[0].private.url=b.editions[1].private.url,
    b=>b.editions[0].private.rows[1].push(99333),
    b=>b.editions[0].private.rows[1][0]=0,
    b=>b.pending=[b.editions.at(-1).year+2]
  ]){
    const bad=copy();edit(bad.yearbook);
    assert.throws(()=>readCatalog(bad));
  }
  const newer=copy(),next=structuredClone(newer.yearbook.editions.at(-1));
  ++next.year;
  for(const type of ['non','private'])next[type].url=next[type].url.replace('/'+next.year+'/', '/'+(next.year+1)+'/');
  newer.yearbook.editions.push(next);
  checkPayUpdate(raw,newer);
  assert.equal(readCatalog(newer).yearbook.last,next.year);
});
