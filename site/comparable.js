// Fixed-panel checks reuse the saved v2 reference population. Neither filters nor common
// participants get to change the normalization, missing observations or official v1/v2 order.
import {sourceDefinitions as ballots} from './consensus.js?v=53';
import {tierWidth} from './consensus-v2.js?v=53';

const order=ballots.map(b=>b.key);
const primary=new Set(ballots.filter(b=>b.primary).map(b=>b.key));
const enough=keys=>keys.length>=4&&keys.filter(k=>primary.has(k)).length>=2;
const measured=(row,k)=>Number.isFinite(row?.standard?.[k]);
const score=(row,keys)=>keys.reduce((s,k)=>s+row.standard[k],0)/keys.length;
const tolerance=1e-10;
const sign=x=>Math.abs(x)<=tolerance?0:Math.sign(x);
const cache=new WeakMap();

export function matchedPair(left,right){
  const keys=order.filter(k=>measured(left,k)&&measured(right,k));
  const missing=keys.length<4?'sources':!enough(keys)?'primary':'';
  if(missing)return {keys,missing,left:null,right:null,delta:null,reversed:false};
  const a=score(left,keys),b=score(right,keys),delta=a-b;
  return {keys,missing:'',left:a,right:b,delta,reversed:sign(delta)*sign(left.score-right.score)===-1,
    close:Math.abs(delta)<=tierWidth+tolerance};
}

function panels(index){
  const sources=order.filter(k=>index.active.includes(k));
  const options=[];
  for(let mask=1;mask<(1<<sources.length);mask++){
    const keys=sources.filter((_,i)=>mask&(1<<i));
    if(!enough(keys))continue;
    const n=index.ranked.filter(r=>keys.every(k=>measured(r,k))).length;
    if(n>=2)options.push({keys,n,mask});
  }
  // Pick by availability alone. Prefer more shared sources on a tie, then the fixed ballot order.
  return options.sort((a,b)=>b.n-a.n||b.keys.length-a.keys.length||a.mask-b.mask);
}

export function inspectPanel(index){
  if(cache.has(index))return cache.get(index);
  const options=panels(index);
  const totals={pairs:0,thin:0,missingPrimary:0,eligible:0,reversals:0,close:0};
  const examples=[];
  for(let i=0;i<index.ranked.length;i++){
    const a=index.ranked[i];
    for(const b of index.ranked.slice(i+1)){
      const pair=matchedPair(a,b);
      totals.pairs++;
      if(pair.missing==='sources')totals.thin++;
      else if(pair.missing)totals.missingPrimary++;
      else{
        totals.eligible++;
        if(pair.reversed){
          totals.reversals++;
          if(pair.close)totals.close++;
          if(examples.length<5)examples.push({a,b,pair});
        }
      }
    }
  }
  const result={options,totals,examples};
  cache.set(index,result);
  return result;
}

function positioned(rows,metric){
  const result=new Map();
  let last=Infinity,rank=0;
  for(const [i,r] of rows.entries()){
    if(last-r[metric]>tolerance){rank=i+1;last=r[metric];}
    result.set(r.id,rank);
  }
  return result;
}

export function commonPanel(index,selection=''){
  const {options}=inspectPanel(index);
  const requested=selection?options.find(o=>o.keys.join(',')===selection):null;
  const keys=(requested||options[0])?.keys||[];
  const missing=!!selection&&!requested;
  const items=[],excluded=[];
  for(const model of index.ranked){
    const absent=keys.filter(k=>!measured(model,k));
    if(!keys.length||absent.length){excluded.push({id:model.id,name:model.name,absent});continue;}
    items.push({id:model.id,name:model.name,company:model.company,overall:model.rank,original:model.score,
      standard:Object.fromEntries(keys.map(k=>[k,model.standard[k]])),score:score(model,keys)});
  }
  // First restrict v2 to exactly these entrants, keeping the original order and ties.
  const baseline=positioned(items,'original');
  items.sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name,'en'));
  const ranks=positioned(items,'score');
  let tier=0,anchor=Infinity,changed=0;
  for(const item of items){
    if(anchor-item.score>tierWidth+tolerance){tier++;anchor=item.score;}
    const rank=ranks.get(item.id),before=baseline.get(item.id);
    if(rank!==before)changed++;
    Object.assign(item,{rank,tier,before,delta:before-rank});
  }
  return {keys,missing,items,excluded,changed};
}

export function exportCommon(index,selection){
  const {items,keys,excluded,changed}=commonPanel(index,selection);
  return {method:'infodiff-ai-v2-common',date:index.asOf,keys,weight:'equal-complete',
    reference:'infodiff-ai-v2',baseline:'v2 within the same entrants',tierWidth,
    changed,items,excluded,pairAudit:inspectPanel(index).totals};
}
