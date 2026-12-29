import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {hoursByYear} from '../site/hour-data.js?v=47';
import {hourRank,hourState,hourView,industryHours,offerValue,roleHours} from '../site/work-hours.js';
import {catalog,totalCount,wages} from '../site/work-core.js?v=47';
import {installReports as useReports,sourceAt,dataset} from '../site/pay-history.js?v=47';
import {archive} from '../site/pay-series.js?v=47';
import {readCatalog} from '../site/pay-catalog.js';
import {regionView} from '../site/pay-regions.js';
const raw=JSON.parse(readFileSync(new URL('../site/data/pay-reports.json',import.meta.url)));

test('同年行业工资和工时逐项对齐。私营缺项不补零，合计不入榜',()=>{
  assert.ok(useReports(raw));
  for(const year of [2023,2024]){
    const data=hoursByYear[year];
    for(const key of ['hours','long'])assert.equal(data[key].length,20);
    assert.equal(data.occupationHours.length,7);
    assert.equal(data.occupationLong.length,7);
    assert.equal(data.hours[0],data.occupationHours[0]);
    assert.equal(data.long[0],data.occupationLong[0]);
    const h={...hourState(),year};
    for(const sector of ['non','private']){
      const rows=industryHours(year,sector);
      const salaries=catalog.yearbook.editions.get(year)[sector].rows[0];
      assert.equal(rows.length,sector==='non'?20:19);
      for(const r of rows){
        assert.equal(r.salary,salaries[r.id]);
        assert.equal(r.hourly,r.salary/(52*data.hours[r.id]));
      }
      const ranked=hourRank({...h,sector});
      assert.equal(ranked.length,rows.length-1);
      assert.ok(!ranked.some(({row})=>row.id===0));
      assert.ok(ranked[0].row.hourly>=ranked.at(-1).row.hourly);
    }
  }
  assert.deepEqual(industryHours(2025,'non'),[]);
  const row=hourRank(hourState(),'信息传输')[0];
  assert.equal(row.row.hours,45.2);
  assert.equal(row.row.long,29.7);
  assert.equal(row.row.hourly.toFixed(2),'101.67');
  assert.equal(hourRank({...hourState(),by:'long'})[0].row.long,18.8);
  assert.match(hourView({},'','#careers/hours'),/中国劳动统计年鉴/);
});
test('职业代码只用于可核对的大类，其他来源采用透明的统一情景',()=>{
  const h=hourState('#careers/hours/jobs/gd/2054');
  const pinned=hourRank(h);
  assert.equal(pinned.length,1);
  assert.equal(pinned[0].row.hours,44.5);
  assert.equal(pinned[0].rank,hourRank({...h,focus:0}).find(r=>r.row.id===2054).rank);
  const roles=Object.keys(wages).flatMap(s=>roleHours(hourState('#careers/hours/jobs/'+s)));
  assert.equal(roles.length,totalCount);
  const other=roleHours(hourState('#careers/hours/jobs/xining'));
  assert.ok(other.length>=30&&other.every(r=>r.long==null&&r.hours===40));
  assert.equal(roleHours({...h,source:'xining'}).length,0);
  assert.doesNotMatch(hourView({},'<svg onload=x>','#careers/hours/jobs/gd'),/<svg onload=x>/);
});
test('同样收入，长时工作或通勤会拉低每小时回报。输入无效时不显示无穷值',()=>{
  const a={salary:104000,hours:40,days:5,commute:0,weeks:52};
  assert.deepEqual(offerValue(a),{time:2080,salary:104000,hourly:50,net:50});
  assert.equal(offerValue({...a,commute:60}).time,2340);
  assert.ok(offerValue({...a,commute:90}).net<50);
  assert.ok(offerValue({...a,hours:48}).net<50);
  for(const invalid of [{hours:0},{days:8},{weeks:0},{commute:''},{salary:Infinity},{hours:168,commute:1}])
    assert.equal(offerValue({...a,...invalid}),null);
  const html=hourView({},'','#careers/hours/compare');
  assert.ok(html.includes('不进分享链接'));
  assert.doesNotMatch(html,/href=.*120000|action=|localStorage/);
});
test('官方补充与主渠道状态分栏，跨域伪造的备用条目不能进入档案',()=>{
  const copy=structuredClone(raw);
  const he=copy.sources.find(s=>s.id==='he');
  const page='https://www.chengan.gov.cn/zfxxgk/';
  he.state='unavailable';he.routeVersion=39;
  he.alternates=[{title:'成安县人社局',url:page,kind:'reprint',checked:'2026-12-28',state:'hit',matches:[{label:'河北省2024年部分职业工资指导价位',url:page+'2024/report.html'}]}];
  he.pending=[];
  assert.ok(useReports(copy));
  const html=regionView({region:'he',scope:'matches'},'');
  assert.match(html,/官方补充渠道/);assert.match(html,/暂时不可读/);assert.match(html,/成安县人社局/);
  he.mirrorChecks={'https://other.gov.cn/a':'2026-12-29'};
  assert.throws(()=>readCatalog(copy),/转载复核/);
  delete he.mirrorChecks;
  he.alternates[0].matches[0].url='https://other.gov.cn/a';
  assert.throws(()=>readCatalog(copy),/补充渠道/);
  useReports(raw);
  const mirror=catalog.entries.get('cq').editions.get(2024);
  assert.equal(mirror.rows.length,64);
  assert.equal(mirror.lines.length,archive.cq[2024].length);
  for(const {id,values} of mirror.lines){
    const prior=archive.cq[2024].find(r=>r[0]===id);
    assert.deepEqual(values,prior.slice(1,6));
    assert.deepEqual(dataset('cq').roles.get(id).points.get(2024).values,values);
  }
  const page2024=sourceAt('cq',{year:2024});
  assert.match(page2024.url,/rlsbj\.cq\.gov\.cn/);
  assert.equal(page2024.reprint,mirror.url);
  assert.equal(catalog.entries.get('xiningSmall').editions.get(2024).rows.length,219);
  assert.equal(catalog.entries.get('xining').editions.get(2024).rows.length,60);
});

test('宁波、温州使用调查年和市级样本，工时试算按职业中位数，旧年可查',()=>{
  useReports(raw);
  for(const [key,year,n] of [['ningbo',2025,384],['wenzhou',2024,360],['wenzhou',2023,390]]){
    const source=catalog.entries.get(key);
    const table=source.editions.get(year);
    assert.equal(source.source.province,'浙江');
    assert.equal(table.rows.length,n);
    assert.ok(table.url.startsWith(key==='ningbo'?'https://rsj.ningbo.gov.cn/':'https://hrss.wenzhou.gov.cn/'));
    assert.equal(table.attachment,undefined);
    assert.equal(table.published.slice(0,4),String(year+1));
    for(const [i,r] of table.rows.entries())assert.equal(r[6],String(i+1));
    const values=roleHours({...hourState(),source:key,schedule:'45'});
    assert.equal(values.length,source.latest.rows.length);
    assert.ok(values.every(v=>v.hours===45&&Number.isFinite(v.hourly)));
    const medians=new Map(source.latest.lines.map(row=>[row.id,row.values[2]]));
    assert.ok(values.every(v=>medians.get(v.id)===v.salary));
  }
  const edition=catalog.entries.get('wenzhou').editions.get(2024);
  assert.equal(edition.rows[155][0],'其他交通运输、仓储物流和邮政业服务人员');
  assert.equal(edition.rows[156][0],'前厅服务员');
  assert.equal(edition.rows[156][3],50247);
  assert.equal(edition.rows[156][7],17);
  assert.ok(edition.rows.every(r=>!r[0].endsWith('员员')));
});

test('统计局平均工资可以查看原文，不能伪作同口径转载',()=>{
  const copy=structuredClone(raw),src=copy.sources.find(r=>r.id==='dongguan');
  src.routeVersion=40;
  const route={title:'东莞市统计局 · 统计公报',url:'https://tjj.dg.gov.cn/tjzl/tjgb/',checked:'2026-12-28',
    kind:'notice',basis:'average',state:'hit',matches:[{label:'东莞市平均工资',url:'https://tjj.dg.gov.cn/tjzl/tjgb/content/post_4556758.html'}]};
  src.alternates=[route];
  assert.ok(useReports(copy));
  const html=regionView({region:src.id,scope:'matches'},'');
  assert.match(html,/平均工资参考 · 不入职业榜/);
  assert.match(html,/其中 0 个涉及职业薪酬/);
  route.kind='reprint';
  assert.throws(()=>readCatalog(copy),/补充渠道/);
  assert.ok(useReports(raw));
});

test('主目录不可用时单列仅补充可读和均未读取，省级行业参考不冒充城市调查',()=>{
  const copy=structuredClone(raw);
  for(const [i,src] of copy.sources.filter(s=>s.alternates?.length).entries()){
    src.state=i%3===0?'partial':'unavailable';
    for(const r of src.alternates){
      r.matches=[];r.state=i%3===1?'empty':'failed';
    }
  }
  assert.ok(useReports(copy));
  for(const scope of ['secondary','blocked']){
    const html=regionView({scope},'');
    const expected=copy.sources.filter(s=>s.alternates?.length&&s.state==='unavailable'&&
      s.alternates.some(r=>r.state==='empty')===(scope==='secondary'));
    const cards=html.split('<article class="pr-card">').slice(1);
    assert.equal(cards.length,expected.length);
    assert.ok(cards.every(h=>h.includes('国家统计局')&&h.includes('年省级行业均值')&&h.includes('年平均工资 →')));
  }
  const scq=copy.sources.find(s=>s.id==='scq');
  const area=regionView({scope:'all',region:scq.id},'');
  assert.match(area,/四川各行业年平均工资/);
  assert.match(area,/重庆各行业年平均工资/);
  useReports(raw);
});
