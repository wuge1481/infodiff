import {test} from 'node:test';
import assert from 'node:assert/strict';
import {deflateRawSync,crc32} from 'node:zlib';
import {epochFiles,epochBoards,parseEpoch} from '../epoch-tasks.mjs';
import {epochTasks} from '../site/fair-core.js';

const date='2026-11-30',stamp=date+'T03:00:00.000Z';
function inputs(){
  return new Map([
    ['model_metadata.csv','model_version,display_name,organization\nx_max,X (Max),Lab\ny_high,Y (High),Lab\nz_low,Z (Medium),Lab\nfree,Free Max,Lab\nw_max,"W (with fallback, Max)",Lab\n'],
    ['benchmark_metadata.csv','source_file,scale\n'+epochTasks.map(t=>t[2]+'.csv,1.0').join('\n')],
    ...epochTasks.map(([, ,file])=>[file+'.csv',
      `Model version,mean_score,Best score (across scorers),Organization,stderr,Started at
x_max,0.45,1.0,Lab,0.1,${stamp}
y_high,0,0.9,Lab,0,${stamp}
z_low,1,1,Lab,0,${stamp}
w_max,1,1,Lab,0,${stamp}
free,1,1,Lab,0,${stamp}`])
  ]);
}
function zip(files){
  const chunks=[],entries=[];
  let off=0;
  for(const [name,csv] of files){
    const path=Buffer.from(name),body=Buffer.from(csv),data=deflateRawSync(body);
    const local=Buffer.alloc(30),central=Buffer.alloc(46);
    local.writeUInt32LE(0x04034b50);
    local.writeUInt16LE(8,8);
    local.writeUInt32LE(crc32(body),14);
    local.writeUInt32LE(data.length,18);
    local.writeUInt32LE(body.length,22);
    local.writeUInt16LE(path.length,26);
    central.writeUInt32LE(0x02014b50);
    local.copy(central,6,4,30);
    central.writeUInt32LE(off,42);
    chunks.push(local,path,data);
    entries.push(central,path);
    off+=local.length+path.length+data.length;
  }
  const directory=Buffer.concat(entries),end=Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(files.size,8);
  end.writeUInt16LE(files.size,10);
  end.writeUInt32LE(directory.length,12);end.writeUInt32LE(off,16);
  return Buffer.concat([...chunks,directory,end]);
}

test('Epoch 只读官方内部表，必须双重确认推理档且同厂商，保留开测日期与标准误',async()=>{
  const raw=zip(inputs());
  const data=await epochBoards(async(url,options)=>{
    assert.equal(options.encoding,'buffer');
    assert.equal(url,'https://epoch.ai/data/benchmark_data.zip');
    return raw;
  });
  assert.equal(Object.keys(data).length,10);
  assert.equal(data.runQA.date,date);
  assert.deepEqual(data.runQA.items.map(r=>[r.name,r.score,r.stderr,r.run]),[['X (Max)',45,10,date],['Y (High)',0,0,date]]);
  assert.equal(data.runQA.revision,data.runEBR.revision);
  assert.equal(data.runQA.license,'CC BY 4.0');
});
test('Epoch 单表结构破损、校验和错误、重复样本和外部文件均不当作内部成绩',()=>{
  const all=inputs();
  all.set('simpleqa_verified_external.csv','different');
  assert.equal(epochFiles(zip(all)).size,12);
  const raw=zip(all);
  const start=raw.readUInt32LE(raw.length-6);
  raw[start+16]^=1;
  assert.throws(()=>epochFiles(raw));
  assert.throws(()=>epochFiles(Buffer.alloc(0)));
  assert.throws(()=>epochFiles(Buffer.alloc(8*1024*1024+1)));
  const key='simpleqa_verified.csv';
  for(const change of [s=>s.replace('0.45','3'),s=>s.replace('0.45',''),s=>s.replace('mean_score','best'),
    s=>s.replace('Lab,0.1','Other,0.1'),s=>s+'\n'+s.split('\n')[1]]){
    const copy=inputs();copy.set(key,change(copy.get(key)));
    assert.throws(()=>parseEpoch(copy,'abc',stamp));
  }
  all.delete(key);
  assert.throws(()=>epochFiles(zip(all)));
});
