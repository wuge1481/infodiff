import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const shell=readFileSync(new URL('../site/sw.js',import.meta.url),'utf8');
const version=shell.match(/infodiff-reader-v(\d+)/)[1];
const mod=name=>import('../site/'+name+'.js?v='+version);
const {careerEntry,careerDetail,careerDirectory,matchCareers,gates}=await mod('career-guide');
const {routes,titles}=await mod('career-paths');
const {references}=await mod('career-references');
const core=await mod('work-core');
const {hourRank,hourState}=await mod('work-hours');
const {installReports,seriesNames,dataset,payLink}=await mod('pay-history');
const {workPage}=await mod('work-board');
const raw=JSON.parse(readFileSync(new URL('../site/data/pay-reports.json',import.meta.url),'utf8'));
installReports(raw);
const directory=()=>careerDirectory(core.wages,core.surveys,core.catalog);
const page=(hash,query='',prefs={})=>{
  const prev=globalThis.location;
  try{
    globalThis.location={hash};
    return workPage({view:'careers',query,work:{...core.boardState('careers',hash),...prefs}});
  }finally{if(prev)globalThis.location=prev;else delete globalThis.location;}
};

test('职业专业目录仅合并名称，所有原表及历史档案保留独立行和调查入口',()=>{
  const dir=directory(),flat=dir.rows.flatMap(r=>r.tables);
  assert.ok(dir.rows.length>=1400&&dir.terms.length>=300);
  assert.equal(flat.length,core.totalCount);
  assert.equal(new Set(flat.map(x=>x.source+'/'+x.id)).size,flat.length);
  const labels=new Set(Object.keys(seriesNames).flatMap(k=>dataset(k).mix?[]:dataset(k).list.map(row=>row.name)));
  assert.ok(labels.size>=1473);
  // Future publications can add unfamiliar titles. Keep them visible
  // as pending review instead of guessing a license or blocking ingestion.
  assert.ok([...labels].filter(name=>careerEntry(name).key!=='unknown').length>=1473);
  for(const row of dir.rows)assert.ok(row.info.majors&&row.info.gate&&row.info.start);
  assert.equal(careerEntry('其他拟新增医师岗').key,'unknown');
  assert.match(careerDetail('未归类岗位'),/不能推断学历/);
  assert.doesNotMatch(careerDetail('<img src=x onerror=bad>'),/<img/);
  assert.equal(careerEntry('__proto__').key,'unknown');
  assert.equal(careerEntry(' 飞 行 驾驶员 '),careerEntry('飞行驾驶员'));
});

test('名称不重复，门槛与专业不混用，准入类别附可复核出处',()=>{
  const seen=new Set();
  for(const [k,list] of Object.entries(titles)){
    const [type,label,majors,gate,start,refs=[]]=routes[k];
    assert.ok(gates[type]&&label&&majors&&gate&&start&&list.length,k);
    if(type==='P')assert.ok(refs.length,k);
    for(const ref of refs)assert.ok(references[ref]?.[1],ref);
    for(const name of list){
      assert.equal(careerEntry(name).key,k,name);
      assert.ok(!seen.has(name),name);seen.add(name);
    }
  }
  for(const [label,url] of Object.values(references)){
    assert.ok(label);assert.equal(new URL(url).protocol,'https:');
  }
  for(const name of ['飞行驾驶员','航空安全员','内科医师','社区护士','律师'])assert.equal(careerEntry(name).type,'P');
  for(const name of ['电工','焊工'])assert.equal(careerEntry(name).type,'C');
  for(const name of ['公务员','事业单位','国有企业'])assert.equal(careerEntry(name).type,'M');
  assert.equal(careerEntry('计算机软件工程技术人员').type,'S');
  assert.equal(careerEntry('放射科医师').majors,'临床医学、医学影像学');
  assert.notEqual(careerEntry('中药师').majors,careerEntry('中医推拿医师').majors);
  const pilot=careerDetail('飞行驾驶员');
  for(const value of ['大改驾','历史样本','执照','体检','英语','2027 年 1 月','2027 年 7 月','noopener noreferrer',references.recruit[1]])assert.ok(pilot.includes(value),value);
});

test('专业、门槛与关键词组合，岗位筛选不改变工资与工时的组内位置',()=>{
  const dir=directory();
  const skills=matchCareers(dir,{major:'工商管理',gate:'S'});
  assert.ok(skills.length>10);
  assert.ok(skills.every(r=>r.choices.includes('工商管理')&&r.info.type==='S'));
  assert.equal(matchCareers(dir,{major:'工商管理',gate:'P'},'飞行员').length,0);
  assert.equal(matchCareers(dir,{major:'飞行技术'},'大改驾')[0].name,'飞行驾驶员');
  assert.ok(matchCareers(dir,{},'程序员').some(r=>r.name==='计算机程序设计员'));
  for(const [fn,w] of [[core.salaryRows,core.boardState('careers','#careers/gd')],[hourRank,hourState('#careers/hours/jobs/gd')]]){
    const id=r=>r.row.name||r.row[1],original=fn(w);
    for(const q of ['工商管理','飞行员']){
      const list=fn(w,q);
      assert.ok(list.length);
      for(const item of list)assert.equal(item.rank,original.find(r=>id(r)===id(item)).rank);
    }
  }
  const other=skills.find(row=>row.tables.some(t=>t.source!=='gd'));
  const {source,id}=other.tables.find(t=>t.source!=='gd');
  const state=core.boardState('careers','#careers/'+source);
  assert.ok(core.salaryRows(state,'工商管理').some(r=>r.row[0]===id));
});

test('薪酬、准入目录、同表对比、工时、公共岗位与历年对照使用同一份说明，行业均值无虚构准入',()=>{
  const pilot='飞行驾驶员';
  const selected=directory().rows.find(r=>r.name===pilot);
  const {source,id}=selected.tables.find(t=>t.source==='gd');
  const history=payLink({key:source,a:id,unit:'year'});
  for(const hash of ['#careers/gd/'+id,'#careers/hours/jobs/gd/'+id,history]){
    const html=page(hash);
    assert.ok(html.includes(pilot)&&html.includes('大改驾'),hash);
  }
  const list=page('#careers/majors','飞行员');
  assert.match(list,/href="#careers\/gd\/2165"/);assert.match(list,/其他本科专业依当期简章/);
  assert.doesNotMatch(page('#careers/majors','<script>'),/<script>/);
  assert.match(page('#careers/majors','',{major:'法学'}),/跨专业机会/);
  assert.match(careerDetail('航空安全员'),/体检合格证/);
  const compare=page('#careers/gd','',{picked:[id,2054]});
  assert.match(compare,/入行条件/);assert.match(compare,/准入类型/);
  assert.equal((page('#careers/service').match(/cg-compact/g)||[]).length,3);
  assert.doesNotMatch(page('#careers/national'),/class="cg-detail/);
  for(const name of ['career-guide','career-paths','career-references'])assert.ok(shell.includes('./'+name+'.js?v='+version));
});
