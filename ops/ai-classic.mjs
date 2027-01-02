// 在有完整历史的开发副本中运行 node ops/ai-classic.mjs [--check]。
// 仅提取指定提交的 AI 榜单，无网络访问，不改动每日快照和历史分卷。
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {currentIndex,indexExport} from '../site/consensus.js';
import {currentV2,exportV2} from '../site/consensus-v2.js';

const commit='77d326681dbfe798227870b4453a566c8e6afa7d';
const root=new URL('../',import.meta.url);
const target=new URL('site/ai-classic-snapshot.js',root);
const raw=JSON.parse(execFileSync('git',['show',commit+':site/data/airank.json'],{
  cwd:root,windowsHide:true,maxBuffer:4*1024*1024,encoding:'utf8'
}));
const json=JSON.stringify;
const digest=createHash('sha256').update(json(raw)).digest('hex');
const pick=(obj,fields)=>Object.fromEntries(fields.filter(k=>Object.hasOwn(obj,k)).map(k=>[k,obj[k]]));
const data={...pick(raw,['date','updatedAt','schemaVersion','stale']),boards:{}};
const lines=[
  '// 由 node ops/ai-classic.mjs 从 site/data/airank.json 提取。原分和名次保留原值。',
  '// Data from BenchLM.ai · CC BY-NC 4.0　/　Vals AI、LMArena · CC BY 4.0',
  'export const classicCommit='+json(commit)+';',
  'export const classicDigest='+json(digest)+';',
  'export function readClassic() {',
  '  const data='+json(data)+';'
];

function include(key,primary=false) {
  const original=(primary?raw:raw.boards)[key];
  const board=pick(original,[
    'title','source','metric','metricLabel','unit','description','url','methodUrl','attribution',
    'license','licenseUrl','rankingMode','generatedAt','date','updatedAt','stale'
  ]);
  const fields=['name','rank',board.metric,'company','country'];
  if(primary||key==='fresh')fields.push('vendor','open','openRouterId','priceIn','priceOut','tieredPrice');
  if(key.startsWith('arena'))fields.push('lower','upper','votes');
  const path=(primary?'data.':'data.boards.')+key;
  lines.push('  '+path+'='+json(board)+';');
  board.items=original.items.map(row=>pick(row,fields));
  lines.push('  '+path+'.items=[',board.items.map(row=>'    '+json(row)).join(',\n'),'  ];');
  (primary?data:data.boards)[key]=board;
}
for(const key of ['benchlm','epoch','intelligence'])include(key,true);
for(const key of ['valsIndex','simpleBench','arcPrize'])include(key);
// 保留观察名单与独立偏好页。它们不参加六源评分。
for(const key of ['fresh','arenaText','arenaChinese','arenaWebdev'])include(key);
lines.push('  return data;','}','');

// 按完整原件和精简副本分别计算，分数、同分档、原分、来源、对照与移除试算必须完全一致。
assert.deepEqual(indexExport(currentIndex(data)),indexExport(currentIndex(raw)));
assert.deepEqual(exportV2(data),exportV2(raw));
for(const calculate of [currentIndex,currentV2]){
  const project=d=>[...calculate(d).ranked,...calculate(d).watch].map(r=>[
    r.id,r.name,r.company,r.country,r.open,r.listed,r.quote?.priceIn,r.quote?.priceOut,r.quote?.tieredPrice,
    ...[...r.results].map(([k,p])=>[k,p.rank,p.score])
  ]);
  assert.deepEqual(project(data),project(raw));
}
const output=lines.join('\n');
if(process.argv.includes('--check'))assert.equal(readFileSync(target,'utf8'),output);
else writeFileSync(target,output);
console.log(data.date,'v1',currentIndex(data).ranked.length,'v2',currentV2(data).ranked.length,Buffer.byteLength(output),'bytes');
