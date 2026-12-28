// Runs inside the existing update job. No scheduler, user secrets or extra repository writes.
import {spawnSync} from 'node:child_process';
import {existsSync,mkdtempSync,rmSync,readFileSync,renameSync} from 'node:fs';
import {isDeepStrictEqual} from 'node:util';
import {readCatalog} from './site/pay-catalog.js';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

// Apply exactly the same checks as the reader before replacing the verified archive.
export function checkPayUpdate(before,after){
  const ready=readCatalog(after);
  const tables=new Map(after.tables.map(t=>[t.key+'/'+t.year,t]));
  if(!isDeepStrictEqual(before.floors,after.floors)||
    before.sources.some(s=>!ready.bySource.has(s.id)||s.supplements?.some(t=>
      !isDeepStrictEqual(t,ready.bySource.get(s.id).supplements?.find(x=>x.year===t.year))))||
    before.tables.some(t=>!isDeepStrictEqual(t,tables.get(t.key+'/'+t.year)))||
    before.yearbook.editions.some(t=>!isDeepStrictEqual(t,ready.yearbook.editions.get(t.year)))){
    throw Error('拒绝删除或改写历史薪酬档案');
  }
}

export function updatePay(root,ci=process.env.GITHUB_ACTIONS==='true'){
  const script=join(root,'pay','collect.py');
  if(!existsSync(script))return false;
  const env={PYTHONUTF8:'1',PYTHONDONTWRITEBYTECODE:'1'};
  for(const key of ['PATH','SYSTEMROOT','WINDIR','TEMP','TMP','TMPDIR','HOME','LANG','VIRTUAL_ENV']){
    if(process.env[key])env[key]=process.env[key];
  }
  const python=process.platform==='win32'?'python':'python3';
  const run=(args,timeout)=>spawnSync(python,args,{cwd:root,env,windowsHide:true,encoding:'utf8',
    stdio:['ignore','pipe','pipe'],timeout,maxBuffer:256*1024});
  const check=run([script,'--due'],20000);
  if(check.status!==0){
    console.warn('地区薪酬检查不可用，沿用已验证的公开档案。需要 Python 3.10+。');
    return false;
  }
  const due=check.stdout.trim();
  if(due==='no')return true;
  if(!['yes','images'].includes(due))return false;
  let scratch,stage;
  try{
    if(ci){
      scratch=mkdtempSync(join(tmpdir(),'infodiff-pay-'));
      const install=file=>run(['-m','pip','--isolated','install','--disable-pip-version-check','--no-deps',
        '--no-input','--only-binary=:all:','--require-hashes','--target',scratch,'-r',join(root,'pay',file)],75000);
      if(install('requirements.txt').status!==0)console.warn('PDF、DOC 或 XLS 读取器安装未完成，继续检查通知、网页、DOCX 与 XLSX。');
      if(due==='images'&&install('images.txt').status!==0)console.warn('未能安装年鉴读取器，沿用已核年鉴。');
      env.PYTHONPATH=scratch;
    }
    const dir=join(root,'site','data'),current=join(dir,'pay-reports.json');
    stage=mkdtempSync(join(dir,'.pay-'));
    const path=join(stage,'candidate.json');
    const result=run([script,'--candidate',path],335000);
    if(result.status!==0||!existsSync(path))throw Error('pay collection');
    checkPayUpdate(JSON.parse(readFileSync(current)),JSON.parse(readFileSync(path)));
    renameSync(path,current);
    console.log('各地薪酬目录检查\n'+result.stdout.trim());
    return true;
  }catch{
    console.warn('地区薪酬更新未完成，沿用旧档案。');
    return false;
  }finally{
    if(stage)rmSync(stage,{recursive:true,force:true});
    if(scratch)rmSync(scratch,{recursive:true,force:true});
  }
}
