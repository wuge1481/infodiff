// Only describe public data, never executable code or a user-selected file.
import {createHash} from 'node:crypto';
import {lstatSync,readFileSync,readdirSync,renameSync,writeFileSync} from 'node:fs';
import {join,sep} from 'node:path';
import {indexPath,rescuePath,validateMap} from './site/rescue-store.js';

export function offlineMap(site){
  const files=[];
  for(const folder of ['data','history','series']){
    const dir=join(site,folder);
    if(!lstatSync(dir).isDirectory())throw Error('公开数据目录不可用');
    for(const name of readdirSync(dir,{recursive:true}).sort()){
      const path=folder+'/'+name.split(sep).join('/');
      if(!rescuePath(path))continue;
      const file=join(site,path);
      if(!lstatSync(file).isFile())throw Error('只接受普通数据文件');
      const data=readFileSync(file);
      files.push({path,bytes:data.length,sha256:createHash('sha256').update(data).digest('hex')});
    }
  }
  const meta=JSON.parse(readFileSync(join(site,'data/meta.json'),'utf8'));
  // An older data archive can run under a newer reader. Inspect the
  // deployed entry for the cache edition without rewriting the archive.
  const entry=readFileSync(join(site,'index.html'),'utf8');
  const shell=Number(entry.match(/src="\.\/app\.js\?v=(\d+)"/)?.[1]);
  const release=meta.release?.data??createHash('sha256').update(JSON.stringify(files)).digest('hex').slice(0,24);
  const map={version:1,shell,release,updatedAt:meta.updatedAt,files};
  validateMap(map);
  return map;
}

export function stampOffline(site){
  const file=join(site,indexPath);
  const map=offlineMap(site);
  writeFileSync(file+'.tmp',JSON.stringify(map)+'\n');
  renameSync(file+'.tmp',file);
  return map;
}
