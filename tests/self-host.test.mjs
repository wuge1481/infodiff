import assert from 'node:assert/strict';
import test from 'node:test';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { once } from 'node:events';
import { nextRefresh } from '../self-host.mjs';
import { createPreviewServer } from '../serve.mjs';
import { backup, readBackup, writeData } from '../snapshots.mjs';

test('每日计划使用北京时间，延后执行不连发，允许跨午夜及自定义计划',()=>{
  const at=date=>Date.parse('2026-12-21T'+date+':00+08:00');
  assert.equal(nextRefresh(at('00:00')),at('00:30'));
  assert.equal(nextRefresh(at('07:30')),at('12:30'));
  assert.equal(nextRefresh(at('23:40')),at('00:30')+86400000);
  assert.equal(nextRefresh(at('07:30'),'09:00,08:00'),at('08:00'));
  assert.throws(()=>nextRefresh(at('00:00'),'29:99'));
});

function fixture(t) {
  const dir=mkdtempSync(join(tmpdir(),'infodiff-self-host-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true,maxRetries:3}));
  const source=join(dir,'repo'), site=join(source,'site');
  mkdirSync(join(site,'data'),{recursive:true});
  for (const name of ['self-host.mjs','weekly-series.mjs','offline-index.mjs','serve.mjs','snapshots.mjs','public-safety.mjs','validate.mjs']) {
    copyFileSync(new URL('../'+name,import.meta.url),join(source,name));
  }
  for (const name of ['series-updates.js','track-record.js','consensus.js','rescue-store.js','pay-catalog.js','work-data.js','data/pay-reports.json']) {
    copyFileSync(new URL('../site/'+name,import.meta.url),join(site,name));
  }
  cpSync(new URL('../site/icons',import.meta.url),join(site,'icons'),{recursive:true});
  writeFileSync(join(site,'index.html'),'<h1>original</h1>');
  const data={
    meta:{updatedAt:'2026-12-21T00:00:00Z',newsCount:1},
    news:{categories:[1,2].map(i=>({id:i,name:'新闻',subs:[{items:[{title:'测试',url:'https://example.org'}]}]}))},
    weather:{cities:[]}, hot:{platforms:[]}, steam:{myGames:{games:[{name:'旧版测试记录'}]}}
  };
  for (const [name,payload] of Object.entries(data)) writeFileSync(join(site,'data',name+'.json'),JSON.stringify(payload));
  const command=(home,args,success=true)=>{
    const run=spawnSync(process.execPath,['self-host.mjs',...args],{
      cwd:source,env:{INFODIFF_HOME:home},encoding:'utf8',timeout:20000,windowsHide:true
    });
    assert.ifError(run.error);
    assert.equal(run.status,success?0:1,run.stderr);
    return run;
  };
  return {dir,site,source,command};
}

test('在临时副本执行刷新、回滚、异机恢复、静态导出与本机访问，数据源未被改写',async t=>{
  const {dir,source,site,command}=fixture(t);
  const first=join(dir,'first'), other=join(dir,'other');
  const read=folder=>JSON.parse(readFileSync(join(folder,'data','meta.json'),'utf8')).newsCount;
  const live=join(first,'current');
  const dump=join(dir,'static');
  writeFileSync(join(source,'fetch.mjs'),"import fs from 'node:fs';const f='site/data/meta.json';const m=JSON.parse(fs.readFileSync(f));m.newsCount=2;fs.writeFileSync(f,JSON.stringify(m));");
  writeFileSync(join(source,'extras.mjs'),"import fs from 'node:fs';fs.writeFileSync('site/data/extra.json','{}');");
  for (const name of ['anime','perks']) {
    const data=name==='anime'?{quarters:[],week:{days:[]},bangumi:{days:[]}}:{domestic:[],global:[],sources:[]};
    writeFileSync(join(source,name+'.mjs'),"import fs from 'node:fs';fs.writeFileSync('site/data/"+name+".json',"+JSON.stringify(JSON.stringify(data))+");");
  }
  command(first,['refresh']);
  for (const name of ['anime','perks']) assert.ok(existsSync(join(live,'data',name+'.json')));
  assert.equal(read(live),2);
  // A minimal archive without history can still start, but must never advertise a complete set.
  assert.equal(existsSync(join(live,'data','offline.json')),false);
  assert.equal(read(site),1);
  assert.ok(existsSync(join(live,'data','extra.json')));
  const pay=join(live,'data','pay-reports.json');
  const salary=readFileSync(pay,'utf8');
  rmSync(pay);
  // 已启动过的旧版本只有原有数据，升级时从随包快照补上缺失的栏目。
  const lesson=JSON.stringify({areas:[],concepts:[],paths:[],resources:[],quiz:[]});
  writeFileSync(join(site,'data','learn.json'),lesson);
  writeFileSync(join(site,'data','perks.json'),JSON.stringify({domestic:[{name:'随包内容'}],global:[],sources:[]}));
  command(first,['export',join(dir,'upgrade')]);
  assert.equal(readFileSync(join(dir,'upgrade','data','pay-reports.json'),'utf8'),salary);
  assert.equal(readFileSync(join(dir,'upgrade','data','learn.json'),'utf8'),lesson);
  assert.deepEqual(JSON.parse(readFileSync(join(dir,'upgrade','data','perks.json'))).domestic,[]);
  const backups=join(first,'backups');
  const auto=join(backups,readdirSync(backups)[0]);
  command(first,['backup']);
  const manual=join(backups,readdirSync(backups).find(n=>n.startsWith('manual-')));
  writeFileSync(join(source,'fetch.mjs'),"import fs from 'node:fs';fs.writeFileSync('site/data/meta.json','{}');");
  command(first,['refresh'],false);
  assert.equal(read(live),2);
  command(first,['restore',auto]);
  assert.equal(read(live),1);
  const bad=join(dir,'truncated.gz');
  writeFileSync(bad,readFileSync(manual).subarray(0,10));
  command(first,['restore',bad],false);
  assert.equal(read(live),1);
  writeFileSync(join(site,'index.html'),'<h1>new</h1>');
  command(other,['restore',manual]);
  command(other,['export',dump]);
  assert.equal(read(dump),2);
  assert.equal(JSON.parse(readFileSync(join(dump,'data','steam.json'),'utf8')).myGames,null);
  assert.equal(readFileSync(join(dump,'index.html'),'utf8'),'<h1>new</h1>');
  assert.equal(existsSync(join(dump,'backups')),false);
  command(other,['export',dump],false);
  const server=createPreviewServer(join(other,'current'));
  server.listen(0,'127.0.0.1');
  t.after(()=>server.close());
  await once(server,'listening');
  const base='http://127.0.0.1:'+server.address().port;
  assert.equal((await (await fetch(base+'/data/meta.json')).json()).newsCount,2);
  assert.equal((await fetch(base+'/update.lock')).status,404);
});

test('备份拒绝敏感内容和目录穿越，自动轮换不删除手动备份', t=>{
  const {dir,site}=fixture(t);
  const folder=join(dir,'backups');
  const manual=backup(site,folder);
  for (let i=0;i<9;i++) backup(site,folder,true);
  assert.equal(readdirSync(folder).length,8);
  const records=readBackup(manual);
  assert.equal(JSON.parse(records.find(item=>item.path==='data/steam.json').content).myGames,null);
  assert.throws(()=>writeData([...records,{path:'data/../../unsafe.json',content:'{}'}],dir));
  assert.equal(existsSync(join(dir,'unsafe.json')),false);
  writeFileSync(join(site,'data','secret.json'),JSON.stringify({apiKey:'x'.repeat(30)}));
  assert.throws(()=>backup(site,folder),/阻止发布/);
});

test('先启动本机账号也可在默认目录首次恢复公开服务，独立数据库不会进入导出',t=>{
  const {dir,source}=fixture(t);
  const user=join(dir,'isolated-user'),home=join(user,'.infodiff'),dump=join(dir,'out');
  mkdirSync(join(home,'standby'),{recursive:true});
  writeFileSync(join(home,'accounts-v1.sqlite'),'local-only');
  writeFileSync(join(home,'standby','profiles.sqlite'),'second-only');
  const run=()=>spawnSync(process.execPath,['--input-type=module','-e',[
    "import {homedir} from 'node:os'",
    "import {main} from './self-host.mjs'",
    'if(homedir()!==process.env.HOME)process.exit(90)',
    "await main('export',process.env.OUT)"
  ].join(';')],{cwd:source,env:{HOME:user,USERPROFILE:user,OUT:dump},encoding:'utf8',timeout:20000,windowsHide:true});
  writeFileSync(join(home,'unrelated'),'keep');
  assert.match(run().stderr,/需要专用空目录/);
  rmSync(join(home,'unrelated'));
  const result=run();assert.equal(result.status,0,result.stderr);
  assert.ok(existsSync(join(dump,'index.html')));
  assert.ok(!readdirSync(dump,{recursive:true}).some(f=>/sqlite|standby|account-quota/i.test(f)));
  assert.equal(readFileSync(join(home,'accounts-v1.sqlite'),'utf8'),'local-only');
  assert.equal(readFileSync(join(home,'standby','profiles.sqlite'),'utf8'),'second-only');
});

test('备份、恢复以及重新装载页面时不改写已发布的快照元数据',t=>{
  const {dir,site,command}=fixture(t);
  const home=join(dir,'public'),out=join(dir,'export');
  const meta=join(site,'data','meta.json');
  const original=JSON.parse(readFileSync(meta,'utf8'));
  original.release={shell:46,data:'b'.repeat(24)};
  const archived=JSON.stringify(original)+'\n';
  writeFileSync(meta,archived);
  writeFileSync(join(site,'index.html'),'<script src="./app.js?v=55"></script>');
  writeFileSync(join(site,'data','ci-probe.json'),archived);
  command(home,['backup']);
  const backups=join(home,'backups');
  const saved=join(backups,readdirSync(backups).find(f=>f.startsWith('manual-')));
  writeFileSync(join(site,'data','ci-probe.json'),'{}');
  command(home,['restore',saved]);
  command(home,['export',out]);
  for(const path of [join(home,'current'),out]){
    for(const file of ['meta.json','ci-probe.json'])
      assert.equal(readFileSync(join(path,'data',file),'utf8'),archived);
  }
});
