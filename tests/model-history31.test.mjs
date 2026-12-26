import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {buildIndex} from '../site/consensus.js';
import {refreshHistory,verifyArchive} from '../model-history.mjs';
import {newBook,legacyNames,takeSnapshot,validBook,validCatalog} from '../site/track-record.js';
import {daily,pack} from './fixtures/trends.mjs';

const read=p=>JSON.parse(readFileSync(p,'utf8'));
function temporary(t) {
  const root=mkdtempSync(join(tmpdir(),'trends-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const dir=join(root,'site','data');
  mkdirSync(dir,{recursive:true});
  return {root,dir};
}
test('真实 Git 批量回补中文快照，排除重置，同一时刻不同提交保留，增量时补齐固定出处',t=>{
  if(spawnSync('git',['--version'],{windowsHide:true}).error?.code==='ENOENT')return t.skip('本机没有 Git，其他测试仍验证无 Git 模式');
  const {root,dir}=temporary(t),file=join(dir,'airank.json'),month=join(dir,'ai-history-2026-12.json');
  const git=(...args)=>execFileSync('git',['-c','user.name=Test','-c','user.email=test@example.invalid',
    '-c','commit.gpgsign=false','-c','core.autocrlf=false','-c','core.hooksPath=disabled-hooks',...args],
    {cwd:root,encoding:'utf8',windowsHide:true,stdio:['ignore','pipe','pipe']}).trim();
  git('init','-q');
  const commit=raw=>{
    if(raw)writeFileSync(file,JSON.stringify(raw,null,2));
    else rmSync(file);
    git('add','--','site/data/airank.json');
    git('commit','-qm','模拟快照');
    return git('rev-parse','HEAD');
  };
  const first=commit(daily('2026-12-24')),second=commit(daily('2026-12-24',1,[85,62,33]));
  commit(null);
  commit({...daily('2026-12-25',0),stale:true});
  const last=commit(daily());
  const fresh=daily('2026-12-26',11);
  const result=refreshHistory({root,current:fresh});
  assert.deepEqual(result,{imported:4,ignored:0,days:3,count:4,rankDays:3,priceDays:3});
  const book=read(month);
  assert.deepEqual(book.snapshots.map(s=>s.sha),[first,second,last,null]);
  assert.equal(book.models[0][1],'微星 1');
  assert.equal(book.snapshots[1].series.benchlm[0][1],85);
  const newSha=commit(fresh);
  const next=refreshHistory({root});
  assert.equal(next.count,4);
  assert.equal(next.imported,0);
  assert.equal(read(month).snapshots.at(-1).sha,newSha);
  const contents=readFileSync(month,'utf8');
  refreshHistory({root});
  assert.equal(readFileSync(month,'utf8'),contents);
  assert.ok(verifyArchive(dir));
  assert.deepEqual(read(month).snapshots.map(s=>s.backcast),[true,true,true,false]);
});
test('无 Git 的独立刷新能承接旧榜和跨月快照，拒绝损坏的分卷与缺页',t=>{
  const {root,dir}=temporary(t);
  const save=(current,previous)=>refreshHistory({root,current,previous,useGit:false});
  const first=daily('2026-12-31'),second=daily('2027-01-01');
  assert.equal(save(second,first).days,2);
  assert.equal(save(second).count,2);
  assert.equal(save({...daily('2027-01-02'),stale:true}).count,2);
  assert.equal(save(daily('2027-01-03')).count,3);
  assert.ok(verifyArchive(dir));
  const month=join(dir,'ai-history-2026-12.json'),original=read(month);
  assert.equal(original.snapshots[0].sha,null);
  writeFileSync(month,JSON.stringify({...original,models:[]}));
  assert.throws(()=>save(daily()),/分卷/);
  assert.deepEqual(read(month).models,[]);
  rmSync(month);
  assert.throws(()=>save(daily()),/分卷/);
});
test('v4 只按明确 slug 补足身份，历史回算沿用旧分数、旧价格，无日期和无名次不会补造',()=>{
  const rows=[1,2,3].map(i=>({model:'m'+i,company:'Moon',name:'Nova '+i,openRouterId:'moon/m'+i,score:900,priceIn:800}));
  const board={source:'BenchLM · BenchAlign',metric:'score',items:rows};
  const raw={schemaVersion:4,date:'2026-12-13',updatedAt:'2026-12-13T01:03:00Z',
    intelligence:{source:'Artificial Analysis · Intelligence Index',items:rows.map((r,i)=>({
      name:'Moon: '+r.name,vendor:r.company,model:r.openRouterId,intelligence:3-i,priceIn:i,priceOut:i*2}))},
    epoch:{source:'Epoch AI · ECI 能力指数',items:rows.map((r,i)=>({name:r.name,company:r.company,eci:100-i,rank:i+1}))},
    benchlm:{source:'BenchLM 聚合榜',items:rows.map((r,i)=>({name:r.model,company:r.model,score:9-i,rank:i+1}))}};
  const book=newBook('2026-12'),s=takeSnapshot(book,raw,null,legacyNames(board));
  assert.equal(s.ranked.length,3);
  assert.deepEqual(s.series.benchlm[0],[0,9,1]);
  assert.deepEqual(s.series.intelligence[0],[0,3]);
  assert.deepEqual(s.prices[0],[0,0,0,-1]);
  assert.ok(s.backcast&&s.legacy);
  assert.equal(book.models[0][0],'moon/m1');
  const duplicate=legacyNames({...board,items:[...rows,rows[0]]});
  assert.equal(duplicate.get('m1'),null);
  assert.equal(takeSnapshot(newBook('2026-12'),raw,null,duplicate).ranked.length,0);
  assert.equal(takeSnapshot(book,{...raw,updatedAt:null}),null);
  assert.equal(takeSnapshot(book,{...raw,updatedAt:'2026-12-13T18:00:00Z'}),null);
  assert.equal(takeSnapshot(book,{...raw,stale:true}),null);
  assert.equal(takeSnapshot(book,{...raw,landscape:{tiers:[{name:'虚构'}]},intelligence:null,epoch:null,benchlm:null}),null);
});
test('同一型号的矛盾报价和过时成绩不计入，保留单边价格、零元和准确的版本号',()=>{
  const raw=daily(),book=newBook('2026-12');
  raw.epoch.items[0].priceOut=99;
  for(const board of [raw.intelligence,raw.benchlm,raw.epoch])board.items[1].priceIn=null;
  raw.boards.fresh={updatedAt:raw.updatedAt,items:[{name:'微星 1',company:'月球',openRouterId:'moon/m1:free',priceIn:0,priceOut:0},
    {name:'微星 1',openRouterId:'moon/m1-1225',priceIn:.1234,priceOut:.23}]};
  raw.boards.aa_coding_index={title:'编程',metric:'intelligence',index:'coding_index',source:'Artificial Analysis · OpenRouter',
    items:raw.intelligence.items,date:'2024-04-01'};
  raw.boards.benchlm_math={title:'数学',metric:'score',category:'math',source:'BenchLM · BenchAlign',items:raw.benchlm.items,stale:true};
  const s=takeSnapshot(book,raw),prices=new Map(s.prices.map(([i,...p])=>[book.models[i][0],p]));
  assert.equal(prices.has('moon/m1'),false);
  assert.deepEqual(prices.get('moon/m2'),[null,1.25,0]);
  assert.deepEqual(prices.get('moon/m3'),[.03,2.5,1]);
  assert.deepEqual(prices.get('moon/m1:free'),[0,0,0]);
  assert.deepEqual(prices.get('moon/m1-1225'),[.1234,.23,0]);
  assert.ok(!s.series.aa_coding_index&&!s.series.benchlm_math);
});
test('现行投影与总榜 v1 排名、分数、对手和敏感度逐条相同，旁表 AA 不加入总榜',()=>{
  const raw=daily('2026-12-26',10,[79,80,60,10],6);
  raw.text={source:'DesignArena · OpenRouter',metric:'elo',category:'website',arena:'models',title:'网页生成',
    updatedAt:raw.updatedAt,items:[{openRouterId:'moon/m5',name:'微星 5',intelligence:37,elo:1650,rank:1}]};
  const index=buildIndex(raw);
  const {books:[book]}=pack(raw),s=book.snapshots[0];
  assert.deepEqual(s.ranked.map(([i,...info])=>[book.models[i][0],...info]),
    index.ranked.map(r=>[r.id,r.rank,r.score,r.pairs.size,r.best,r.worst]));
  assert.deepEqual(s.series.intelligence.at(-1).slice(1),[37,null,1]);
  assert.deepEqual(s.series.text[0].slice(1),[1650,1]);
  assert.equal(validBook(book),true);
});
test('校验分卷和目录的时序、索引、来源、价格和数值范围',()=>{
  const {books:[b],catalog}=pack();
  assert.ok(validCatalog(catalog)&&validBook(b));
  for(const fn of [
    s=>s.ranked[0][1]=0,s=>s.prices[1][1]=-1,s=>s.series.epoch[0][0]=256,s=>s.series.intelligence[0][1]='100',
    s=>s.prices.push(s.prices[0]),s=>s.sha='not-a-hash',s=>s.digest='<bad>',s=>s.sources.benchlm[0]='2026-02-31',
    s=>s.voters.push('experiment'),s=>s.date='2026-12-22',s=>s.backcast=!s.backcast
  ]) {
    const copy=structuredClone(b);
    fn(copy.snapshots[0]);
    assert.equal(validBook(copy),false,String(fn));
  }
  assert.equal(validBook({...b,snapshots:b.snapshots.slice().reverse()}),false);
  assert.equal(validCatalog({...catalog,months:[{...catalog.months[0],key:'../unsafe'}]}),false);
});
