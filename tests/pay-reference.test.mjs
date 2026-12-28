import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {checkPayUpdate} from '../pay-update.mjs';
import {readCatalog} from '../site/pay-catalog.js?v=41';
import {installReports} from '../site/pay-history.js?v=41';
import {boardState,catalog,totalCount} from '../site/work-core.js?v=41';
import {inventory,regionView} from '../site/pay-regions.js?v=41';
import {referenceRows,referenceCSV,referenceView} from '../site/pay-reference.js?v=41';

const raw=JSON.parse(readFileSync(new URL('../site/data/pay-reports.json',import.meta.url)));
const strip=structuredClone(raw);
for(const src of strip.sources)delete src.supplements;
const source=id=>catalog.bySource.get(id);
const get=(id,year)=>source(id).supplements.find(t=>t.year===year);
const query=(id,year,q)=>referenceRows(source(id),get(id,year),q);
const state=s=>boardState('careers','#careers/regions/'+s);
installReports(raw);

test('三地补充资料不改变职业榜数量、总表覆盖省份或行业分母，并兼容旧版缓存',()=>{
  const sizes=()=>[totalCount,inventory().covered,catalog.entries.size,catalog.yearbook.editions.size];
  const withExtra=sizes();
  const markup=regionView(state('bj/2025'));
  assert.match(markup,/技能岗位招聘年薪/);
  assert.match(markup,/data-w-key="y-2025" aria-pressed="true"/);
  assert.match(regionView(state(''),'人工智能训练师'),/#careers\/regions\/bj/);
  try{
    assert.ok(installReports(strip));
    assert.deepEqual(sizes(),withExtra);
    assert.doesNotMatch(regionView(state('bj/2025')),/class="pr-ref/);
  }finally{installReports(raw);}
  checkPayUpdate(strip,raw);
});

test('北京招聘年薪保留页码、原编号与紧缺标记，先排名再搜索，缺代码不自动接续',()=>{
  assert.deepEqual([2024,2025,2026].map(y=>get('bj',y).rows.length),[68,73,86]);
  const [job]=query('bj',2026,'人工智能训练师');
  assert.deepEqual([job.row.name,job.row.code,job.row.need,job.row.page,job.row.seq,job.rank,job.total],
    ['人工智能训练师','4-04-05-05','非常',4,25,27,86]);
  assert.equal(job.delta,22000/135000);
  assert.equal(query('bj',2026,'医疗陪诊师')[0].delta,null);
  for(const y of [2024,2025,2026]){
    const t=get('bj',y);
    for(const {rank,row:r,delta} of query('bj',y,'')){
      assert.equal(rank,1+t.rows.filter(a=>a.median>r.median).length);
      const prior=r.code&&get('bj',y-1)?.rows.find(x=>x.name===r.name&&x.code===r.code);
      assert.equal(delta,prior?(r.median-prior.median)/prior.median:null);
    }
  }
  const mod=structuredClone(source('bj'));
  mod.supplements=mod.supplements.filter(t=>t.year!==2025);
  assert.equal(referenceRows(mod,get('bj',2026),'人工智能训练师')[0].delta,null);
  assert.match(referenceView(mod,state('bj/2025')),/2025 未收录/);
  assert.match(referenceView(mod,state('bj/2024')),/PDF 第 1 页/);
});

test('吉林按行政地区读取，分位数与平均数独立，不把最低值解释成最低工资',()=>{
  const [place]=query('jl',2025,'长春');
  assert.equal(place.total,10);
  assert.deepEqual(place.row,{name:'长春市',low:37258,q1:51656,median:79923,q3:129136,high:211837,mean:108852});
  assert.match(source('jl').references[0].note,/P10、P25、P50、P75、P90/);
  assert.equal(query('jl',2025,'松原')[0].rank,2);
});

test('上海提供总体、岗位与等级原始数据。缺年不计算同比，只有高位数时不充当中位数',()=>{
  const src=source('sh');
  assert.equal(get('sh',2016).rows.length,7);
  assert.equal(query('sh',2019,'高技能人才').find(x=>x.row.name==='高技能人才').row.median,146056);
  const t=get('sh',2025);
  assert.equal(referenceRows(src,t,'','cluster').length,9);
  assert.equal(referenceRows(src,t,'','urgent').length,12);
  const first=query('sh',2025,'计算机程序设计员')[0];
  assert.deepEqual([first.row.median,first.row.high,first.rank],[325700,553800,null]);
  const grade=query('sh',2023,'高级技师')[0];
  assert.equal(grade.row.high,392200);
  assert.equal(grade.row.median,undefined);
  assert.equal(grade.delta,null);
  assert.ok(query('sh',2023,'').every(x=>x.rank==null));
  const view=referenceView(src,state('sh/2025/cluster'));
  assert.match(view,/计算机程序设计员/);
  assert.doesNotMatch(view,/焊工|class="ref-rank"/);
  assert.doesNotMatch(referenceView(src,state('sh/2025/__proto__'),'<img>'),/<img>|undefined|NaN/);
});

test('各地区 CSV 全年导出有独立的高位数和中位数列，均能回溯到人社部门',()=>{
  for(const id of ['bj','sh','jl']){
    const src=source(id);
    const csv=referenceCSV(src);
    assert.equal(csv.charCodeAt(0),65279);
    const rows=csv.trim().split(/\r?\n/).slice(1).map(line=>line.slice(1,-1).split('","'));
    assert.equal(rows.length,src.supplements.flatMap(a=>a.rows).length);
    for(const row of rows){
      const t=get(id,+row[2]);
      assert.equal(row.length,25);
      assert.equal(row[23],t.url);
      assert.ok(row[24].startsWith('https://'+new URL(t.url).hostname+'/'));
      const r=t.rows.find(r=>r.name===row[5]);
      assert.equal(row[8],String(r.median??''));
      assert.equal(row[t.reportedHigh?11:10],String(r.high??''));
      assert.equal(row[t.reportedHigh?10:11],'');
    }
  }
});

test('拒绝删除、重写、换站点、重复年份、分位倒挂或混淆分类',()=>{
  const clone=id=>{const after=structuredClone(raw);return [after,after.sources.find(s=>s.id===id)]};
  const [trim,bj]=clone('bj');
  bj.supplements.shift();
  assert.throws(()=>checkPayUpdate(raw,trim),/历史/);
  const [edited,sh]=clone('sh');
  sh.supplements[0].rows[0].median+=1;
  assert.throws(()=>checkPayUpdate(raw,edited),/历史/);
  for(const [id,change] of [
    ['bj',a=>a.push(a[0])],['bj',a=>a[0].attachment='https://unrelated.gov.cn/report.pdf'],
    ['bj',a=>a[0].rows[0].code='=123'],['bj',a=>a[0].rows[0].seq=0],
    ['jl',a=>a[0].rows[0].low=900000],['jl',a=>delete a[0].rows[0].mean],
    ['sh',a=>a.find(t=>t.year===2025).figures.cluster.url='javascript:alert(1)'],
    ['sh',a=>a[0].rows[0].group='offers'],['sh',a=>a[0].rows[0].name='=2+3']
  ]){
    const [after,src]=clone(id);
    change(src.supplements);
    assert.throws(()=>readCatalog(after),/校验失败/);
  }
});
