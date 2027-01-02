// 旧模板只更换评分输入。缓存同一份数据，让 v1、v2 和对照页共用原有评分缓存。
import {readClassic} from './ai-classic-snapshot.js?v=53';
export {classicCommit,classicDigest} from './ai-classic-snapshot.js?v=53';

let historical;
export function classicData() {
  return historical??=readClassic();
}

// 只撤去替代来源。原榜是否过期、是否沿用，仍由原有的时效与样本规则判断。
const originals=new WeakMap();
export function originalSources(data) {
  if(!data?.boards||!Object.hasOwn(data.boards,'benchGecko'))return data;
  if(!originals.has(data)){
    const {benchGecko,...boards}=data.boards;
    originals.set(data,{...data,boards});
  }
  return originals.get(data);
}
