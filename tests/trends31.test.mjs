import test from 'node:test';
import assert from 'node:assert/strict';
import {daily,pack} from './fixtures/trends.mjs';
import {buildTrend,trendState,trendLink,trendCSV,compareRows,changeEvents,format,variation,loadTrends,sourceURL} from '../site/trend-data.js';
import {renderTrends} from '../site/model-trends.js';
import {axis,segments,xAt} from '../site/trend-chart.js';
import {createLoader} from '../site/data.js';
import {renderIndex,indexState} from '../site/index-board.js';

const a='moon/m1',b='moon/m2',cfg={a,b};
const display=(data,trends=cfg,query='')=>renderTrends(data,{trends,query});
test('日终取最后有效快照，保留同日早期观测，分享锁定型号、指标、时间和具体提交',()=>{
  const data=pack(daily(),daily('2026-12-25',10,[40,62,30]),daily('2026-12-26',11));
  const rev=data.books[0].snapshots[0].sha;
  const original={a,b,mode:'score',metric:'benchlm',range:'7',on:'2026-12-25',rev,to:'2026-12-26'};
  const fromLink=trendState(trendLink(original).slice('#trends/'.length));
  assert.deepEqual(fromLink,original);
  const view=buildTrend(data,fromLink);
  assert.equal(view.days.length,2);
  assert.equal(view.observations.length,3);
  assert.deepEqual(view.lines[0].hits.map(p=>p.value),[40,90]);
  assert.deepEqual(view.values(view.focus),[90,65]);
  assert.equal(view.focus.sha,rev);
  assert.ok(sourceURL(view.focus).endsWith('/'+rev+'/site/data/airank.json'));
  const html=display(data,fromLink);
  assert.match(html,/正在看日内记录/);
  assert.match(html,/历史回算/);
  assert.match(html,/role="slider"/);
  assert.match(html,/导出 CSV/);
  assert.doesNotMatch(html,/NaN|undefined|Infinity/);
});
test('固定对手按同日交集和每模型固定来源重新投票，不引入后来加入的选手或评测',()=>{
  const d1=daily('2026-12-23',2,[89,78,60]),d2=daily('2026-12-24',2,[89,78,60,95],5);
  const d3=daily('2026-12-25',2,[89,78,60],6);
  for(const d of [d2,d3])d.boards.valsIndex.items[0].score=0;
  const data=pack(d1,d2,d3),source=JSON.stringify(data);
  const basic=buildTrend(data,cfg),adjusted=buildTrend(data,{a,b,metric:'fixed'});
  assert.deepEqual(basic.lines[0].hits.map(p=>p.value),[1,2,1]);
  assert.equal(adjusted.cohort.size,3);
  assert.deepEqual(adjusted.lines[0].hits.map(p=>p.value),[1,1,1]);
  for(const result of adjusted.cohort.fixed.values()) {
    assert.deepEqual(result.get(a).keys,['benchlm','epoch','intelligence']);
    assert.equal(result.get(a).score,100);
    assert.equal(result.get(a).n,2);
  }
  assert.equal(JSON.stringify(data),source);
  const single=pack(d1);
  assert.equal(buildTrend(single,{a,b,metric:'fixed'}).lines[0].hits.length,0);
  assert.match(display(single,{a,b,metric:'fixed'}),/没有足够的共同成绩/);
});
test('某天缺分和整天缺档都会断开曲线，横轴按日历日，不用相邻分数补零',()=>{
  const mid=daily('2026-12-23');
  mid.epoch.items.shift();
  const data=pack(daily('2026-12-22'),mid,daily('2026-12-24'),daily('2026-12-27'));
  const v=buildTrend(data,{a,b,mode:'score',metric:'epoch'});
  assert.deepEqual(v.lines[0].series.map(p=>p.value),[91,null,91,91]);
  assert.deepEqual(segments(v.lines[0].series).map(p=>p.length),[1,1,1]);
  assert.deepEqual(segments(v.lines[1].series).map(p=>p.length),[3,1]);
  assert.equal(xAt(v.dates,'2026-12-24'),.4);
  assert.equal(xAt(['2026-12-23'],'2026-12-23'),.5);
  assert.equal(format('score','epoch',null),'—');
});
test('数字轴不倒置能力或价格，排名越小越靠上，单点和全零仍有有效范围',()=>{
  for(const [mode,values] of [['rank',[1]],['rank',[1,2]],['score',[43.2,43.3]],['score',[0]],
    ['price',[0,0]],['price',[.000005,.000056]],['rank',[2,38]],['price',[.4,.40000001]]]) {
    const {ticks,y}=axis(values,mode);
    assert.ok(ticks.length>=2&&ticks.length<=10);
    assert.ok(ticks.every(Number.isFinite));
    assert.ok(values.every(v=>y(v)>=-1e-7&&y(v)<=1+1e-7));
    assert.equal(y(ticks[0])<y(ticks.at(-1)),mode==='rank');
  }
});
test('价格按输入、输出、实际零元、组合用量分别展示，避免把精度变化误报为降价',()=>{
  const d1=daily(),d2=daily('2026-12-26');
  for(const s of [d2.intelligence,d2.benchlm,d2.epoch])s.items[0].priceIn=.005;
  const data=pack(d1,d2),view=buildTrend(data,{a,b,mode:'price',metric:'mix'});
  assert.deepEqual(view.values(view.days[0]),[0,.3275]);
  assert.deepEqual(view.values(view.days[1]),[.005,.3275]);
  assert.equal(format('price','mix',0),'$0');
  assert.equal(format('price','mix',undefined),'—');
  const change=(a,b,tier=0)=>variation('price','input',{date:'1',value:a,tier},{date:'2',value:b}).text;
  assert.equal(change(0,.005),'涨 $0.005');
  assert.equal(change(.03,0),'降 100%');
  assert.equal(change(.03,.034,-1),'精度不同');
  assert.equal(change(.12,.03),'降 75%');
  assert.equal(variation('rank','index',{date:'1',value:3},{date:'2',value:1}).text,'上升 2 名');
  assert.equal(variation('score','valsIndex',{date:'1',value:50},{date:'2',value:55},'%').text,'+5 个百分点');
});
test('新旧版本只对照同一个时间点，不拿已消失型号的末次成绩和当天新版本拼成一行',()=>{
  const d1=daily(),d2=daily('2026-12-26');
  for(const s of [d2.intelligence,d2.benchlm,d2.epoch])s.items[0].openRouterId='moon/m1-1226';
  const data=pack(d1,d2);
  const config={mode:'compare',a:'moon/m1-1226',b:a};
  const v=buildTrend(data,config);
  const rows=compareRows(v,v.focus);
  assert.deepEqual(rows.find(r=>r.key==='input').values,[0,null]);
  assert.deepEqual(rows.find(r=>r.key==='benchlm').values,[90,null]);
  assert.match(display(data,config),/0 项可比/);
  assert.match(display(data,config),/0 天共同收录/);
  assert.ok(display(data,config).includes('data-tr-jump="price/input"'));
});
test('导出带出处的逐次 CSV，模型名按表格公式和 HTML 两种环境分别转义',()=>{
  const sample=daily(),evil=' =1+2,"<img src=x onerror=x>"';
  for(const s of [sample.intelligence,sample.benchlm,sample.epoch])s.items[0].name=evil;
  const data=pack(sample),v=buildTrend(data,{a,b,mode:'score',metric:'benchlm'});
  const csv=trendCSV(v);
  assert.ok(csv.startsWith('\ufeff'));
  assert.ok(csv.includes("\"'=1+2,\"\"<img"));
  assert.match(csv,/CC BY-NC 4.0/);
  assert.match(csv,/github\.com\/wuge1481\/infodiff\/blob\//);
  assert.equal(csv.split('\r\n').length,4);
  const html=display(data,{...cfg,mode:'compare'},'<svg onload=evil>');
  assert.doesNotMatch(html,/<img|<svg onload/);
  assert.ok(html.includes('&lt;img'));
  assert.equal(trendState('mode=__proto__&on=2026-02-31&range=0&rev=bad').mode,'rank');
});
test('月度加载只请求选定日期范围，断网展示部分月份，刷新失败保留已有页，旧备份仅展示一期',async()=>{
  const sample=pack(daily('2026-10-24'),daily('2026-12-26'));
  const seen=[],load=async key=>{
    seen.push(key);
    if(key==='ai-history')return sample.catalog;
    if(key==='ai-history-2026-12')return sample.books[1];
    throw Error('不可用');
  };
  const recent=await loadTrends(load,trendState());
  assert.deepEqual(seen,['ai-history','ai-history-2026-12']);
  assert.deepEqual(recent.missing,[]);
  const all=await loadTrends(load,trendState('range=all'));
  assert.deepEqual(all.missing,['2026-10']);
  assert.match(display(all),/结果不完整/);
  await assert.rejects(loadTrends(load,trendState('range=all'),sample),/分卷缺失/);
  const old=await loadTrends(async key=>key==='airank'?daily():null,trendState());
  assert.ok(old.partial);
  assert.match(display(old),/仅展示当前一期/);
  const empty=await loadTrends(async key=>key==='airank'?{...daily(),stale:true}:null,trendState());
  assert.match(display(empty),/暂无可用快照/);
  const paths=[];
  const loader=createLoader(async path=>{paths.push(path);return path.endsWith('ai-history.json')?sample.catalog:sample.books[1];});
  const loaded=await loadTrends(loader.load,trendState());
  assert.deepEqual(paths,['./data/ai-history.json','./data/ai-history-2026-12.json']);
  assert.equal(loaded.books[0].snapshots.length,1);
});
test('总榜展开和两两对比可带着准确型号直达历史页',()=>{
  const data=daily();
  const render=parts=>renderIndex(data,{index:indexState(parts)},()=>'-');
  assert.match(render(['v2']),/#trends\/a=moon%2Fm1/);
  assert.match(render(['compare','moon%2Fm2','moon%2Fm1']),/#trends\/a=moon%2Fm2&amp;b=moon%2Fm1&amp;mode=compare/);
});

test('自选日期跨月，链接回读保留前后边界，单型号模式不会混入第二个型号',()=>{
  const data=pack(daily('2026-11-29'),daily('2026-11-30'),daily('2026-12-01'),daily('2026-12-02'));
  const cfg={a,b:'solo',mode:'price',metric:'input',range:'custom',from:'2026-11-30',to:'2026-12-01'};
  const v=buildTrend(data,trendState(trendLink(cfg).slice('#trends/'.length)));
  assert.deepEqual(v.dates,['2026-11-30','2026-12-01']);
  assert.deepEqual(v.selected,[a]);
  assert.equal(v.cfg.b,'solo');
  assert.doesNotMatch(trendCSV(v),/moon\/m2/);
  assert.match(display(data,cfg),/tr-custom/);
  assert.equal(buildTrend(data,{...cfg,mode:'compare'}).lines.length,2);
  const fixed=buildTrend(data,{...cfg,mode:'rank',metric:'fixed'});
  assert.equal(fixed.cohort.size,3);
});
test('变化记录只比较连续有值的同指标，跨缺档、舍入和同价不报涨跌',()=>{
  const raw=daily('2026-12-24'),last=daily('2026-12-25');
  for(const board of [last.epoch,last.intelligence,last.benchlm])board.items[0].priceIn=.14;
  const v=buildTrend(pack(raw,last,daily('2026-12-27')),{a,b,mode:'price',metric:'input'});
  assert.deepEqual(changeEvents(v),[{date:'2026-12-25',info:'A　$0 → $0.14'}]);
  assert.match(display(v.data,v.cfg),/最近变化/);
});
