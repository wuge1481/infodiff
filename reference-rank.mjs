// 独立评测原榜。只解析公开的榜单数据，不执行外部脚本，也不采集试题、对话或模型回答。
import {collectBoards} from './lab-rank.mjs';

const simple='https://simple-bench.com/';
const math='https://matharena.ai/';
const terminal='https://www.tbench.ai/';
const eq='https://eqbench.com/';
const label=v=>typeof v==='string' && v.trim().length<=160 && !/[<>\x00-\x1f]/.test(v) ? v.trim() : '';
const pct=v=>Number.isFinite(v)&&v>=0&&v<=100;
const positive=v=>Number.isSafeInteger(v)&&v>0;
const day=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\d$/.test(v)&&
  Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const stamp=v=>typeof v==='string'&&day(v.slice(0,10))&&Number.isFinite(Date.parse(v))?v.slice(0,10):undefined;
const round=v=>Math.round(v*100)/100;
function unique(items,key) {
  const seen=new Set();
  return items.filter(r=>{
    const id=key(r);
    if (seen.has(id)) throw Error('重复评测配置');
    seen.add(id);
    return true;
  });
}
function ranked(items,metric='score') {
  let rank=0;
  return items.sort((a,b)=>b[metric]-a[metric]).map((r,i)=>{
    if (!i || r[metric]!==items[i-1][metric]) rank=i+1;
    return {...r,rank};
  });
}
function choice(text) {
  // 只接受多项选择表的固定字段，不把人类基线、开放题或模型定价读为成绩。
  const block=text.match(/(?:^|\n)\s*const\s+leaderboardData\s*=\s*\[([\s\S]*?)\]\s*;/)?.[1]||'';
  const results=[],dates=[];
  for (const line of block.split('\n')) {
    if(!line.trim()) continue;
    const m=line.match(/^\s*\{\s*rank:\s*"(-|\d+(?:st|nd|rd|th))",\s*model:\s*"([^"]+)",\s*score:\s*"(\d+(?:\.\d+)?)%",\s*organization:\s*"([^"]*)",\s*dateAdded:\s*(?:"([\d-]+)"|null)\s*\},?\s*$/);
    if(!m) throw Error('SimpleBench 表头或格式已变化');
    if(m[1]==='-') continue;
    const name=label(m[2]),score=Number(m[3]),company=label(m[4]);
    if (!name||!company||!pct(score)||(m[5]&&!day(m[5]))) throw Error('SimpleBench 记录不完整');
    if(m[5])dates.push(m[5]);
    results.push({name,company,score,purpose:'常识推理',note:m[5]?'收录于 '+m[5]:''});
  }
  return {
    title:'SimpleBench · 常识推理',source:'SimpleBench',metric:'score',metricLabel:'AVG@5',unit:'%',domain:'text',
    url:simple,date:dates.sort().at(-1),
    description:'日常场景的多项选择题，取五次作答的平均正确率。仅含模型，排除人类基线和开放题。按公布成绩重排，同分并列。日期为最新收录日。',
    items:ranked(unique(results,r=>r.company+'|'+r.name))
  };
}
function mathematics(text) {
  const raw=text.match(/(?:^|\n)\s*const\s+releasePoints\s*=\s*(\[[^\n]*\])\s*;/)?.[1];
  const list=JSON.parse(raw);
  if(!Array.isArray(list)||!text.includes('Expected performance')) throw Error('数学榜口径不明');
  const items=list.flatMap(row=>{
    const name=label(row?.name),company=label(row?.creator);
    if(!name||!company||!pct(row.capability)||!day(row.release_date)||!label(row.slug)||!/^[\w-]+$/.test(row.slug))return [];
    return [{name,company,score:round(row.capability),releaseDate:row.release_date,
      url:math+'models/'+row.slug,purpose:'数学竞赛',note:'含缺测估计，模型发布日期 '+row.release_date}];
  });
  return {
    title:'MathArena · 数学竞赛',source:'MathArena',metric:'score',metricLabel:'预期表现',unit:'%',domain:'research',
    url:math,description:'按 MathArena 公布的预期表现排序。活跃竞赛按题等权，未实测题目由原站用项目反应理论估计。配置分列，不等同于任一场竞赛的实际正确率。',
    items:ranked(unique(items,r=>r.url))
  };
}
function term(text) {
  // 页面可能把 JSON 拆成多个片段。只拼接标为文本的 JSON 字符串。
  const parts=[];
  for (const m of text.matchAll(/self\.__next_f\.push\((\[1,"[^\n]*?"\])\)<\/script>/g)) {
    parts.push(JSON.parse(m[1])[1]);
  }
  const lines=parts.join('').split('\n').filter(s=>/^[\da-f]+:\{"leaderboard":\{"id":/i.test(s));
  const objects=lines.map(s=>JSON.parse(s.slice(s.indexOf(':')+1))).filter(o=>o.leaderboard?.package==='terminal-bench/terminal-bench');
  if(objects.length!==1)throw Error('终端任务榜版本不明确');
  const {leaderboard:board,rows}=objects[0];
  const name=label(board.title);
  if(!/^Terminal-Bench \d+(?:\.\d+){1,2}$/.test(name)||board.rank_by?.[0]?.accessor!=='metrics.accuracy'||
      board.rank_by[0].direction!=='desc'||!Array.isArray(rows))throw Error('终端任务榜指标已变化');
  const items=rows.flatMap(row=>{
    const m=row?.metadata,stats=row?.metrics;
    if(row?.status!=='display'||row.leaderboard_id!==board.id||!positive(row.rank)||!positive(stats?.n_trials)||!pct(stats?.accuracy))return [];
    const model=label(m?.model_display?.label),agent=label(m?.agent_display?.label),company=label(m?.model_org?.label);
    if(!model||!agent||!company)return [];
    const effort=label(m.reasoning_effort);
    const spread=stats.accuracy_ci95_half_width;
    const note=[m.is_router?'多模型路由':'',effort&&'推理档位 '+effort,stats.n_trials+' 次试验',
      pct(spread)?'95% 区间半宽 '+spread+' 个百分点':''].filter(Boolean).join(' · ');
    return [{rank:row.rank,name:model+' × '+agent+(effort?' ('+effort+')':''),model,company,agent,
      score:stats.accuracy,purpose:'终端智能体',note}];
  });
  return {title:name+' · 终端任务',source:'Terminal-Bench',metric:'score',metricLabel:'解决率',unit:'%',domain:'code',
    url:terminal,date:stamp(board.updated_at),
    description:'保留官方展示的模型、执行工具、推理档位和名次。解决率属于整套配置，不能单独归因于基础模型。各版任务难度不同。',
    items:items.sort((a,b)=>a.rank-b.rank)};
}
function emotion(text) {
  const source=text.match(/(?:^|\n)\s*const\s+EQBENCH4_DATA\s*=\s*(\{[\s\S]*\})\s*;\s*$/)?.[1];
  const data=JSON.parse(source);
  if(!stamp(data?.generated_at)||!Array.isArray(data.models)) throw Error('EQ-Bench 数据不完整');
  const items=data.models.flatMap(row=>{
    const name=label(row?.display);
    if(!name||!positive(row.rank)||!positive(row.n_scenarios)||!Number.isFinite(row.elo))return [];
    const interval=Number.isFinite(row.ci_low)&&Number.isFinite(row.ci_high)&&row.ci_low<=row.elo&&row.elo<=row.ci_high;
    return [{rank:row.rank,name,elo:row.elo,purpose:'情境对话',note:row.n_scenarios+' 个模拟情境',
      ...(interval?{lower:row.ci_low,upper:row.ci_high}:{})}];
  });
  return {title:'EQ-Bench 4 · 情境对话',source:'EQ-Bench',metric:'elo',metricLabel:'Elo',domain:'text',
    url:eq,date:stamp(data.generated_at),description:'按原站情境对话评测的 Elo 排序。受模拟情境和裁判偏好影响，仅供对话风格参考。日期为原站生成日。',
    items:unique(items,r=>r.name).sort((a,b)=>a.rank-b.rank)};
}

const sources={
  simpleBench:[simple+'static/js/leaderboard-data.js',choice,20],
  terminalBench:[terminal,term,5],
  mathArena:[math,mathematics,15],
  eqBench:[eq+'eqbench4/eqbench4_data.js',emotion,5]
};
export const referenceKeys=Object.keys(sources);
export function parseReference(key,text,now=new Date().toISOString()) {
  if(!Object.hasOwn(sources,key)||typeof text!=='string'||Buffer.byteLength(text)>5*1024*1024)throw Error('评测页格式或大小异常');
  const [dataUrl,parse,min]=sources[key];
  const board=parse(text);
  if(board.items.length<min||board.date>now.slice(0,10)) throw Error('评测行数或日期异常');
  return {...board,dataUrl,updatedAt:now};
}
export async function referenceBoards(read,previous={},warn=()=>{},retry=false) {
  const jobs=referenceKeys.map(key=>[key,async()=>{
    const old=previous[key];
    if(retry&&old?.items?.length&&!old.stale)return old;
    const next=parseReference(key,await read(sources[key][0],{timeoutMs:22000}));
    if(old?.items?.length&&old.title===next.title&&next.items.length<old.items.length/2)throw Error('评测样本骤减');
    return next;
  }]);
  return collectBoards(jobs,previous,warn);
}
