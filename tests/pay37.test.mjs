import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {official,readCatalog} from '../site/pay-catalog.js?v=53';
import {wages as legacy,national} from '../site/work-data.js?v=53';
import {catalog,reportError,boardState,surveys,latestYear,columnLabels,wages,totalCount,
  salaryRows,industryRows,ranked} from '../site/work-core.js?v=53';
import {installReports,payState,payLink,payView,dataset,csv} from '../site/pay-history.js?v=53';
import {historyView} from '../site/work-history.js?v=53';
import {inventory,regionView} from '../site/pay-regions.js?v=53';

const root=fileURLToPath(new URL('../',import.meta.url));
const read=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url)));
const raw=read('site/data/pay-reports.json'), registry=read('pay/sources.json');
const copy=()=>structuredClone(raw);
const get=(hash)=>payState('#careers/history/'+hash);
const report=k=>raw.tables.find(t=>t.key===k);

test('地区目录逐一对应，历史不与旧版 2025 年表重复计数，跨省联合调查单列',()=>{
  assert.equal(installReports(raw),true);
  assert.equal(installReports(raw),false);
  assert.equal(catalog.provinces.size,31);
  assert.equal(catalog.sources.length,registry.length);
  for(const s of registry){
    const record=catalog.bySource.get(s.id);
    assert.equal(record.home,s.lists[0]);
    assert.deepEqual(record.keys,s.tables.map(t=>t.key));
    assert.ok(s.lists.every(official));
    if(s.feed)assert.ok(official(s.feed));
  }
  for(const p of catalog.provinces)assert.ok(raw.sources.some(s=>s.province===p&&s.place===p));
  const {places,covered,records}=inventory();
  assert.equal(places.length,33);
  assert.equal(records.length,registry.length);
  assert.equal(covered,places.filter(p=>catalog.provinces.has(p.name)&&p.groups.length).length);
  assert.ok(covered>=22);
  assert.ok(raw.tables.length>=92);
  assert.ok(raw.tables.every(t=>!t.attachment?.includes('afc=')));
  assert.ok(raw.tables.filter(t=>t.reviewed).length>=7);
  assert.equal(totalCount,Object.values(wages).reduce((n,rows)=>n+rows.length,0));
  assert.equal(totalCount,records.flatMap(r=>r.groups).reduce((n,g)=>n+g.total,0));
  assert.equal(catalog.floors.rows.length,32);
  for(const [key,rows] of Object.entries(legacy)){
    const ds=dataset(key);
    for(const [id,name,...fields] of rows){
      const r=ds.roles.get(id);
      assert.equal(r.name,name);
      assert.deepEqual(r.points.get(2025).values,fields.slice(0,5));
    }
  }
  for(const [key,g] of catalog.entries){
    const t=dataset(key);
    for(const [year,e] of g.editions)for(const r of e.lines){
      const found=t.roles.get(r.id).points.get(year);
      assert.deepEqual(found.values,r.values);
    }
    assert.equal(t.last,latestYear(key));
    assert.equal(wages[key].length,g.latest.lines.length);
  }
});

test('逐年口径和原件定位可复核，倒序五档按表头处理，指引表端点不冒充 P10/P90',()=>{
  const item=raw.tables.find(t=>t.key==='delta'&&t.year===2024).rows[0];
  assert.deepEqual(item.slice(0,6),['冶金工程技术人员',61774,105796,138905,179547,215989]);
  assert.deepEqual(columnLabels('chifeng'),['低位数','P25','P50','P75','高位数']);
  assert.deepEqual(columnLabels('fj'),['P10','P25','P50','P75','P90']);
  const f=dataset('fj');
  assert.ok([2022,2023,2024,2025].every(y=>f.observed.includes(y)));
  const first=f.list.find(r=>r.name==='企业单位负责人');
  const cfg=get('fj/'+first.id+'/-/p50/month/2025');
  const a=payView(cfg), mid=a.lines[0].points.find(p=>p.year===2025);
  assert.equal(mid.value,96000);
  assert.equal(first.points.get(2024).values[2],88800);
  assert.ok(Math.abs(mid.change-(96000/88800-1)*100)<1e-10);
  assert.ok(official(mid.source.url));
  assert.deepEqual(payState(payLink(cfg)),cfg);
  const out=csv(a);
  assert.ok(out.includes(mid.source.url));
  assert.match(out,/96000/);
  assert.ok(!out.includes('undefined'));
  assert.match(historyView({pay:cfg,limit:18},'',a),/年度对比/);
  assert.ok(dataset('baoshan').common.length>0);
  assert.equal(report('leshan').level,'中类同名摘录');
  assert.ok(!report('leshan').rows.some(r=>r[0]==='专业技术人员'||r[0]==='企业负责人'));
  assert.ok(raw.tables.some(t=>t.key==='hangzhou'&&t.year===2023&&t.rows.some(r=>r[0]==='广播电影电视及演艺设备工程技术人员')));
  assert.ok(raw.tables.some(t=>t.key==='zj'&&t.omitted?.includes('294')));
  assert.ok(raw.tables.some(t=>t.key==='dongguan'&&t.omitted?.includes('353')));
});

test('隔年不制造同比或完整组名次，新增报告次序变化不改旧书签，未列出的职业保留',()=>{
  const future=copy();
  const sample=structuredClone(future.tables.find(t=>t.key==='leshan'&&t.year===2024));
  const old=dataset('leshan').list[0];
  const link=payLink(get('leshan/'+old.id+'/-/p75/month/2024'));
  const gone=dataset('leshan').list[1];
  sample.year=2026;
  sample.rows=sample.rows.filter((r,i)=>i!==1).reverse().map(([label,...v])=>[label,...v.slice(0,5).map(n=>n+7),...v.slice(5)]);
  future.tables.push(sample);
  try{
    assert.ok(installReports(future));
    const ds=dataset('leshan');
    assert.equal(latestYear('leshan'),2026);
    assert.deepEqual(ds.axis,[2024,2025,2026]);
    assert.equal(ds.roles.get(gone.id).points.size,1);
    assert.ok(!wages.leshan.some(r=>r[0]===gone.id));
    const cfg=payState(link), v=payView(cfg);
    assert.equal(cfg.a,old.id);
    assert.equal(cfg.year,2024);
    assert.equal(v.common,0);
    assert.deepEqual(v.lines[0].points.map(p=>p.value),[old.points.get(2024).values[3],null,old.points.get(2024).values[3]+7]);
    assert.equal(v.lines[0].points[2].change,null);
    assert.equal(v.lines[0].points[2].rank,null);
    assert.equal(payView({...cfg,year:2026}).moves.length,0);
    const html=historyView({pay:cfg,limit:18},'',v);
    assert.doesNotMatch(html,/<polyline|NaN|Infinity/);
  } finally { installReports(raw); }
});

test('拒绝不完整、重复、调包和危险来源，加载失败后保留最后一次可用档案',()=>{
  const safe=catalog,old=wages.fj;
  for(const modify of [
    x=>x.tables.push(x.tables[0]),x=>x.tables[0].rows.reverse().push(x.tables[0].rows[0]),
    x=>x.tables[0].rows[0][3]=1,
    x=>x.tables[0].rows[0][0]='=虚构公式',x=>x.tables[0].rows[0][0]='<script>测试',
    x=>x.tables[0].url='javascript:alert(1)',x=>x.sources[0].home='https://x.gov.cn.invalid/',
    x=>x.sources[0].keys.push('constructor'),x=>x.tables[0].year='2025',
    x=>x.sources[0].pending.push({url:'https://x.gov.cn/',label:'不可信链接',seen:'2024-02-31',issue:'queued'}),
    x=>x.tables.find(t=>t.key==='wh'&&t.year===2025).rows.pop(),
    x=>x.floors.rows.pop()
  ]){
    const bad=copy();
    modify(bad);
    assert.throws(()=>readCatalog(bad));
    assert.equal(installReports(bad),false);
    assert.equal(reportError,true);
    assert.equal(catalog,safe);
    assert.equal(wages.fj,old);
  }
  assert.equal(installReports(raw),false);
  assert.equal(reportError,false);
  for(const url of ['https://a.gov.cn/?api_key=private','http://a.gov.cn/b','https://a.gov.cn@a.gov.cn/x','//a.gov.cn/x']){
    assert.equal(official(url),false);
  }
});

test('按地区和职业检索，保留所在样本原名次，联合制造业不计入全省',()=>{
  const all=boardState('careers','#careers/regions');
  const y=boardState('careers','#careers/regions/yn');
  assert.equal(y.region,'yn');
  const result=regionView(y,'工程技术人员');
  assert.match(result,/保山/);
  assert.doesNotMatch(result,/#careers\/fj\//);
  assert.doesNotMatch(regionView(all,'<img src=x>'),/<img src=x>/);
  assert.match(regionView({...all,region:'delta'},''),/上海青浦、江苏吴江、浙江嘉善/);
  const invalid=boardState('careers','#careers/regions/constructor');
  assert.equal(invalid.region,'all');
  const w=boardState('careers','#careers/fj');
  const list=salaryRows(w);
  const picked=list[Math.floor(list.length/2)];
  assert.ok(salaryRows(w,picked.row[1]).some(r=>r.rank===picked.rank&&r.row[0]===picked.row[0]));
  assert.equal(boardState('careers','#careers/fj/'+picked.row[0]).focus,picked.row[0]);
  assert.ok(Object.hasOwn(surveys,'gd'));
  assert.deepEqual(ranked([7,7,2,1],v=>v).map(r=>r.rank),[1,1,3,4]);
  for(const sector of ['2','4']){
    const i=+sector;
    const bases=national.slice(1).filter(r=>r[i]>0&&r[i-1]!=null);
    for(const {row,rank} of industryRows({sector})){
      assert.equal(rank,1+bases.filter(r=>r[i-1]/r[i]>row[i-1]/row[i]).length);
    }
  }
});

test('省级公告分列城市，三档参考链接不进五档名次，保留原名称与正确工资年度',()=>{
  assert.ok(inventory().covered>=25);
  assert.ok(raw.tables.length>=113);
  assert.ok(raw.tables.reduce((n,t)=>n+t.rows.length,0)>=10482);
  const xt=regionView({region:'xz'},'拉萨');
  assert.match(xt,/拉萨 · 职业小类/);
  assert.ok(!xt.includes('P10'));
  for (const key of ['lhasa','rikaze','changdu']){
    assert.ok(dataset(key).observed.includes(2022));
    assert.ok(dataset(key).observed.includes(2023));
    assert.equal(columnLabels(key)[0],'低位数');
    const val=payView(get(key+'/-/-/p10/year/2023'));
    assert.ok(csv(val).includes('低位数（元/年）'));
    assert.match(val.lines[0].points.find(p=>p.year===2023).source.attachment,/\.pdf#page=\d+$/);
  }
  assert.ok(dataset('hl').observed.includes(2022));
  assert.equal(report('hnDetail').level,'细类同名摘录');
  const allY=raw.tables.filter(t=>t.key==='yantai');
  for(const [year,count] of [[2022,206],[2023,202],[2024,194]]){
    const t=allY.find(t=>t.year===year);
    assert.equal(t.rows.length,count);
    assert.equal(+t.published.slice(0,4),year+1);
    assert.ok(t.reviewed&&t.rows.every(r=>r[7]>=4&&r[7]<=13));
  }
  assert.ok(!allY.some(t=>t.year===2021));
  const y=payView(get('yantai')).lines[0].points.find(p=>p.year===2024);
  assert.ok(!y.source.url.includes('#page='));
  assert.ok(catalog.bySource.get('yantai').references.some(r=>r.title.includes('2021')));
  assert.equal(installReports(copy()),false);
  for(const mutate of [
    a=>a.sources.find(s=>s.id==='yantai').references[0].url='https://example.invalid/2021',
    a=>a.tables.find(t=>t.key==='lhasa').area='异地',
    a=>a.tables.find(t=>t.key==='lhasa').hashBasis='mixed'
  ]){
    const invalid=copy();mutate(invalid);
    assert.throws(()=>readCatalog(invalid));
  }
});

test('全国行业历史继承年鉴，旧六期逐项对齐，自动接上新一期和原件',()=>{
  for(const key of ['ns','np']){
    const series=dataset(key),type=key==='ns'?'non':'private';
    assert.deepEqual(series.axis,catalog.yearbook.years);
    for(const [year,e] of catalog.yearbook.editions){
      for(const row of series.list)assert.equal(row.points.get(year).values[0],e[type].rows[0][row.id]);
    }
    const cfg=get(key+'/9/-/mean/year/2016');
    const v=payView(cfg);
    assert.match(v.lines[0].points[0].source.url,/\/2017\/html\//);
    assert.ok(historyView({pay:cfg,limit:18},'',v).includes('#careers/atlas/cn/9/'+type+'/2016/'));
  }
  const future=copy(),edition=structuredClone(future.yearbook.editions.at(-1));
  const year=++edition.year;
  for(const kind of ['non','private'])edition[kind].url=edition[kind].url.replace('/'+year+'/','/'+(year+1)+'/');
  edition.non.rows[0][0]+=1234;
  edition.non.rows[0][1]=2222222;
  future.yearbook.editions.push(edition);
  try{
    assert.ok(installReports(future));
    assert.equal(dataset('ns').last,year);
    assert.equal(payView(get('ns/0')).lines[0].last.value,edition.non.rows[0][0]);
    assert.equal(industryRows({sector:'1'})[0].row[1],2222222);
  }finally{installReports(raw);}
});

test('新增目录保留本地口径，长图的同名冲突剔除，千位分隔符不改变金额',()=>{
  assert.ok(raw.sources.length>=66&&raw.tables.length>=128);
  assert.ok(raw.tables.reduce((n,t)=>n+t.rows.length,0)>=11691);
  for(const src of registry)assert.deepEqual(catalog.bySource.get(src.id).references,src.references);
  const archive=(key,year)=>raw.tables.find(t=>t.key===key&&t.year===year);
  const nt=archive('nantong',2025);
  assert.equal(nt.published,'2026-12-09');
  assert.deepEqual(nt.rows[0].slice(0,6),['科学研究人员',70020,84729,100107,121833,161250]);
  assert.equal(archive('yanchengDetail',2023).level,'细类同名摘录');
  assert.equal(archive('yancheng',2024).level,'中类');
  assert.ok(catalog.bySource.get('zhongwei').references.some(r=>r.separate&&r.note.includes('金额单位')));
  assert.deepEqual([2022,2023,2024].map(y=>archive('huangshi',y).rows.length),[48,41,44]);
  const detail=archive('hnDetail',2021);
  assert.ok(detail.reviewed&&detail.rows.length===92&&detail.rows.every(r=>+r[6]<193));
  assert.ok(catalog.bySource.get('hn').references.some(r=>r.note.includes('193')&&r.note.includes('220')));
});

test('固定湖南五个工资年和 38 个共同职业，区分工资不变与相对名次变化',()=>{
  // Freeze the comparison window even when later editions enter the real archive.
  const sample=copy();
  sample.tables=sample.tables.filter(t=>t.key!=='hn'||t.year>=2020&&t.year<=2024);
  installReports(sample);
  try{
    const cfg=get('hn/697977670');
    const view=payView(cfg),line=view.lines[0];
    assert.equal(line.name,'工程技术人员');
    assert.equal(view.common,38);
    assert.deepEqual(line.points.map(p=>[p.year,p.value,p.rank]),[
      [2020,52900,8],[2021,57300,5],[2022,57000,4],[2023,60000,3],[2024,60000,5]
    ]);
    assert.equal(line.last.change,0);
    assert.equal(payView(cfg,'科学研究人员').lines[0].last.rank,5);
  }finally{installReports(raw);}
});

test('宁夏三年按同名和完整年度组排名，空白与补充估算不作零工资',()=>{
  const keep=copy();
  keep.tables=keep.tables.filter(t=>t.key!=='nx'||t.year>=2023&&t.year<=2025);
  installReports(keep);
  try{
    const periods=keep.tables.filter(t=>t.key==='nx');
    assert.deepEqual(periods.map(t=>[t.year,t.rows.length,t.omitted]),[
      [2023,67,['5']],[2024,67,['39']],[2025,67,['39']]
    ]);
    assert.ok(periods.every(t=>t.rows.every(row=>+row[6]<=68&&!t.omitted.includes(row[6]))));
    const line=payView(get('nx/697977670'));
    assert.equal(line.common,49);
    assert.deepEqual(line.lines[0].points.map(p=>[p.year,p.value,p.rank]),[
      [2023,80400,11],[2024,88000,7],[2025,91200,9]
    ]);
    for(const q of ['烟草及其制品加工人员','飞机和船舶技术人员']){
      const r=dataset('nx').list.find(r=>r.name===q);
      const p=payView(get('nx/'+r.id)).lines[0].points;
      assert.ok(p.every(a=>a.rank==null)&&p.some(a=>a.value==null)&&p.some(a=>a.value>0));
    }
  }finally{installReports(raw);}
});

test('天津早期、全体与新毕业人员分榜，按实际工资年对齐八期来源',()=>{
  const keep=copy();
  const windows=new Map([['tjEarly',[2018,2019]],['tj',[2020,2025]],['tjGraduates',[2021,2025]]]);
  keep.tables=keep.tables.filter(t=>!windows.has(t.key)||
    t.year>=windows.get(t.key)[0]&&t.year<=windows.get(t.key)[1]);
  installReports(keep);
  try{
    assert.ok(inventory().covered>=27);
    assert.ok(keep.tables.length>=144&&keep.tables.reduce((n,t)=>n+t.rows.length,0)>=12465);
    const old=payView(get('tjEarly/697977670'));
    assert.deepEqual(old.lines[0].points.map(p=>[p.year,p.value]),[[2018,93501],[2019,98158]]);
    const city=payView(get('tj/697977670')),grad=payView(get('tjGraduates/697977670'));
    assert.equal(city.common,41);
    assert.deepEqual(city.lines[0].points.map(p=>[p.year,p.value]),
      [[2020,78547],[2021,86273],[2022,85739],[2023,85739],[2024,85739],[2025,89333]]);
    assert.equal(grad.common,4);
    assert.deepEqual(grad.lines[0].points.map(p=>[p.year,p.value,p.rank]),[
      [2021,84000,2],[2022,74572,2],[2023,83305,2],[2024,87420,2],[2025,82481,3]
    ]);
    assert.equal(grad.lines[0].last.source.url,city.lines[0].last.source.url);
    assert.match(grad.lines[0].last.source.title,/2026-10-22/);
    assert.equal(wages.tjGraduates.length,6);
    assert.equal(wages.tj.length,57);
    assert.match(csv(grad),/天津新毕业人员/);
    assert.ok(grad.lines[0].points.every(p=>p.source.attachment.endsWith('.docx')));
    assert.equal(payState(payLink(grad.cfg)).key,'tjGraduates');
  }finally{installReports(raw);}
});

test('甘肃六期保留原编号和职业分类变化，跨年只用完整同名职业排名',()=>{
  const sample=copy();
  sample.tables=sample.tables.filter(t=>t.key!=='gs'||t.year>=2020&&t.year<=2025);
  installReports(sample);
  try{
    const tables=sample.tables.filter(t=>t.key==='gs');
    assert.equal(tables.length,6);
    assert.deepEqual(tables.map(t=>t.rows.length),[39,41,50,47,46,55]);
    assert.ok(tables.every(t=>t.hashBasis==='rows'&&t.reviewed&&t.level==='中类'&&
      t.source==='gs'&&t.published.startsWith(String(t.year+1))&&t.url.startsWith('https://rst.gansu.gov.cn/')));
    assert.ok(inventory().covered>=28);
    assert.ok(catalog.bySource.get('gs').references.some(r=>r.note.includes('2015 版')&&r.note.includes('2022 版')));
    const view=payView(get('gs/697977670'));
    assert.equal(view.lines[0].name,'工程技术人员');
    assert.equal(view.common,24);
    assert.deepEqual(view.lines[0].points.map(p=>[p.year,p.value,p.rank,p.seq]),[
      [2020,64800,5,'1'],[2021,68200,6,'1'],[2022,69400,6,'1'],
      [2023,93700,4,'1'],[2024,79600,6,'1'],[2025,79500,6,'202']
    ]);
    assert.deepEqual(view.lines[0].points.map(p=>p.source.url),tables.map(t=>t.url));
    const list=dataset('gs').list;
    assert.equal(list.length,67);
    const byName=name=>payView(get('gs/'+list.find(r=>r.name===name).id)).lines[0];
    for(const [name,years] of [['办事人员',[2020,2021]],['行政办事及辅助人员',[2022,2023,2024,2025]],
        ['采矿人员',[2023,2025]]]){
      const points=byName(name).points;
      assert.deepEqual(points.filter(p=>p.value!=null).map(p=>p.year),years);
      assert.ok(points.every(p=>p.rank==null));
    }
    const mine=byName('采矿人员').last;
    assert.deepEqual(mine.values,[53800,86900,125700,166700,238800]);
    assert.equal(mine.change,null);
    assert.ok(csv(view).includes('编号 202'));
  }finally{installReports(raw);}
});

test('本机存在 Python 3.10+ 时一起离线检查工资抓取、异常恢复和回填',t=>{
  const bin=process.platform==='win32'?'python':'python3';
  const opts={cwd:root,encoding:'utf8',windowsHide:true,timeout:60000};
  const check=spawnSync(bin,['-c','import sys; sys.exit(sys.version_info<(3,10))'],opts);
  if(check.status!==0)return t.skip('仅 Node 环境，无 Python 3.10+');
  const run=spawnSync(bin,['-B','-X','utf8','-m','unittest','discover','-s','pay','-p','test_*.py'],opts);
  assert.ifError(run.error);
  assert.equal(run.status,0,run.stderr);
  assert.match(run.stderr,/Ran \d+ tests/);
});
