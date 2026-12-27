import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {wages,national} from '../site/work-data.js';
import {archive} from '../site/pay-series.js';
import {payState,payView,payLink,years,dataset,sourceAt,seriesNames,csv} from '../site/pay-history.js';
import {historyView} from '../site/work-history.js';

const view=route=>payView(payState('#careers/history/'+route));
const render=route=>historyView({pay:payState('#careers/history/'+route),limit:18},'');

test('静态调查键继续对应原职业和行业，历史行可定位到来源且年度内唯一',()=>{
  const identity=[Object.entries(wages).map(([k,t])=>[k,t.map(r=>r.slice(0,2))]),national.map(x=>x[0])];
  assert.equal(createHash('sha256').update(JSON.stringify(identity)).digest('hex'),
    '9dc40dc72d219491f803a7bca71f0e177d94a96a5760a6a9ebaa1a57088f3a50','改键或改名后需重新核对跨年对应关系');
  let local=0,sectors=0;
  for(const [key,part] of Object.entries(archive))for(const [year,raw] of Object.entries(part)){
    const {roles,mix}=dataset(key);
    assert.equal(raw.length,new Set(raw.map(row=>row[0])).size,key+' '+year);
    for(const row of raw){
      const rec=roles.get(row[0])?.points.get(+year);
      assert.ok(rec,key+' '+year+' '+row[0]);
      assert.deepEqual(rec.values,row.slice(1,mix?2:6));
      assert.equal(row.length,mix?2:8);
      assert.ok(rec.values.every((x,i)=>Number.isInteger(x)&&x>0&&(!i||x>=rec.values[i-1])));
      const ref=sourceAt(key,rec);
      assert.equal(new URL(ref.url).protocol,'https:');
      if(rec.page)assert.ok((ref.attachment||ref.url).endsWith('#page='+rec.page));
      if(key==='gd')assert.ok(rec.seq>0&&rec.page>0);
      if(mix)sectors++;else local++;
    }
  }
  assert.deepEqual([local,sectors],[2984,156]);
});

test('六年职业 P50、逐年同比和累计独立，月额显示不影响原值，分享可回读',()=>{
  const route='#careers/history/gd/2054/2154/p50/month/2023';
  const cfg=payState(route),v=payView(cfg);
  assert.equal(payLink(cfg),route);
  assert.equal(v.lines.length,2);
  const a=v.lines[0];
  assert.deepEqual(a.points.map(x=>x.value),[136500,140600,153100,178200,149300,162000]);
  assert.equal(a.points[0].change,null);
  assert.equal(a.points[4].change.toFixed(1),'-16.2');
  assert.equal(a.points[5].change.toFixed(1),'8.5');
  assert.equal(a.growth.toFixed(1),'18.7');
  assert.equal(v.common,215);
  assert.equal(a.points.at(-1).rank,2);
  assert.match(a.points[3].source.title,/转存/);
  assert.equal(a.points[3].source.attachment.split('#')[1],'page=10');
  assert.equal(new URL(a.points[3].source.url).hostname,'www.zc.gov.cn');
  assert.match(historyView({pay:cfg,limit:18},''),/14,850/);
  const out=csv(v);
  assert.equal(out.trim().split('\r\n').length,13);
  assert.match(out,/136500/);
  assert.doesNotMatch(out,/14,850|localStorage|account/);
  const p90=view('gd/2054/-/p90/year/2023');
  assert.equal(p90.lines[0].last.value,313800);
  assert.ok(p90.moves.every((m,i)=>!i||m.change<=p90.moves[i-1].change));
  assert.ok(p90.moves.every(m=>m.current>0&&m.prior>0));
});

test('缺一年断线且不计算跨年同比，武汉旧表只给出处，不插值或借用别的分类',()=>{
  const v=view('gd/2017'),points=v.lines[0].points;
  const i=points.findIndex((p,i)=>i&&p.value==null&&points[i-1].value);
  assert.ok(i>=1);
  assert.equal(points.find((p,j)=>j>i&&p.value!=null).change,null);
  assert.ok(points.every(p=>p.rank==null));
  for(const key of ['wh','whDigital']){
    assert.equal(view(key).multiple,0);
    assert.equal(view(key).lines[0].growth,null);
    assert.equal(view(key).moves.length,0);
    assert.doesNotMatch(render(key),/<polyline|<polygon/);
    assert.match(render(key),/查看 2022 年旧表/);
  }
  assert.deepEqual(view('jnDigital/1').lines[0].points.map(x=>x.value),[null,null,null,null,114700,99800]);
  assert.match(view('jn/3').lines[0].first.source.title,/第三方转存/);
});

test('全国私营与非私营只比较同口径年平均工资，合计和未公布的行业不排名',()=>{
  const ns=view('ns/0/9'),np=view('np/0/9');
  assert.deepEqual(ns.lines[0].points.map(p=>p.value),[97379,106837,114029,120698,124110,129441]);
  assert.deepEqual(np.lines[0].points.map(p=>p.value),[57727,62884,65237,68340,69476,71590]);
  assert.equal(ns.moves.length,19);
  assert.equal(np.moves.length,18);
  assert.ok(!np.moves.some(r=>r.id===0||r.id===19));
  assert.ok(np.lines[0].points.every(p=>p.rank==null));
  assert.ok(np.lines[1].points.every(p=>p.rank>=1&&p.rank<=18));
  assert.ok(view('np/19').cfg.missing);
  assert.ok(view('gd/2054/2054').cfg.missing);
  assert.ok(view('__proto__/9999').cfg.missing);
  assert.equal(view('ns/0/-/p90/year/2022').metric,'年平均工资');
  assert.doesNotMatch(render('np/0'),/>P50</);
});

test('历史搜索不改动同一调查的曲线或跨表匹配，所有当前条目保留原有 2025 数据',()=>{
  let multiple=0;
  for(const key of Object.keys(seriesNames).filter(key=>key!=='whArchive')){
    const {mix,list}=dataset(key);
    for(const r of list){
      const point=r.points.get(years.at(-1));
      assert.deepEqual(point.values,mix?[national[r.id][key==='np'?3:1]]:r.raw.slice(2,7));
      if(!mix&&r.points.size>=2)multiple++;
    }
  }
  assert.equal(multiple,889);
  const cfg=payState('#careers/history/gd/2054');
  assert.deepEqual(payView(cfg,'程序员').lines,payView(cfg).lines);
  assert.ok(payView(cfg,'程序员').matched.some(r=>r.id===2054));
  assert.equal(payView(cfg,'绝不会匹配__').matched.length,0);
  assert.match(render('gd/2054'),/<polygon/);
  assert.doesNotMatch(render('gd/2054/2154'),/<polygon/);
});

test('武汉旧表原序号与同名交叉引用独立保留，不推算跨表增长',()=>{
  const old=view('whArchive');
  assert.equal(old.list.length,167);
  assert.equal(old.cfg.year,2022);
  for(const [i,row] of old.list.entries()){
    assert.equal(row.id,i+1);
    assert.equal(row.points.size,1);
    assert.ok(row.points.get(2022).values.every((v,k,a)=>v>0&&(!k||a[k-1]<=v)));
  }
  const current=view('whDigital/2021003');
  assert.equal(current.related.length,1);
  const ref=current.related[0];
  const link=payLink({key:ref.key,a:ref.id,year:2022});
  const earlier=payView(payState(link));
  assert.equal(earlier.lines[0].name,current.lines[0].name);
  assert.equal(earlier.lines[0].first.year,2022);
  assert.equal(current.lines[0].first.year,2025);
  assert.equal(earlier.lines[0].growth,null);
  assert.equal(earlier.related[0].id,2021003);
  assert.ok(render('whDigital/2021003').includes(link));
});
