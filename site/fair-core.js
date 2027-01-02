// 只用厂商与完整版本作跨表对照。去掉分隔符差异，但保留小数点、日期、预览版和产品名 Max。
export const levels=['Max','XHigh','High','Medium','Low','Minimal'];
export const panel=[
  ['hle','综合推理','HLE','hard_reasoning'],
  ['frontiercode','软件开发','FrontierCode','coding'],
  ['briefcase','办公执行','Briefcase','agentic'],
  ['omniscience','知识问答','Omniscience','knowledge']
];
export const checks=[
  ['critpt','科学推理','CritPt','hard_reasoning'],
  ['automationbench','自动化','AutomationBench','agentic'],
  ['gdp-pdf','文档任务','GDP-PDF','agentic'],
  ['arc-agi','抽象推理','ARC-AGI','hard_reasoning'],
  ['aa-lcr','长文推理','AA-LCR','long_context'],
  ['gpqa','科学问答','GPQA','hard_reasoning']
];
export const expanded=[...panel,...checks.slice(0,4)];
// 仅供逐项查看。不同工具和任务不能借道单项表混入固定组。
export const extra={
  'terminal-bench':'终端（含工具）','terminal-bench-science':'科学终端（含工具）',
  'arc-agi-3':'ARC-AGI-3',aime:'AIME',gdpval:'GDPval','mmmu-pro':'MMMU-Pro','tau-bench':'τ-bench',
  ifbench:'IFBench',deepswe:'DeepSWE','mmlu-pro':'MMLU-Pro','vals-tax-agent':'财税助手',
  'vals-legal-research':'法律研究','vibe-code':'交互编程',frontiermath:'FrontierMath',
  simpleqa:'SimpleQA','epoch-game-puzzles':'游戏谜题',harvey:'Harvey',
  'vals-code-migration':'代码迁移','vals-excel-modeling':'Excel 建模','vals-finance-agent':'金融助手',
  'analyst-agent':'分析助手','enterprise-ops':'企业运营','livebench-math':'LiveBench 数学',
  'livebench-coding':'LiveBench 编程','livebench-language':'LiveBench 语言',
  'livebench-data':'LiveBench 数据','multi-swe-bench':'多语言软件维护',
  'livebench-reasoning':'LiveBench 推理','livebench-instructions':'LiveBench 指令',
  livecodebench:'LiveCodeBench',itbench:'ITBench','swe-rebench':'SWE-rebench',
  gmmlu:'GMMLU','apex-agents':'APEX-Agents','swe-atlas-test-writing':'SWE Atlas 测试',
  'swe-atlas-qna':'SWE Atlas 问答','swe-bench-pro':'SWE-bench Pro',math500:'MATH-500',
  'enigma-eval':'EnigmaEval','swe-atlas-refactoring':'SWE Atlas 重构'
};
export const allMarks=[...panel,...checks,...Object.entries(extra).map(([k,s])=>[k,s,k])];
export const reading=[
  ['zhFollow','中文指令遵从','指令'],['zhRead','阅读理解','阅读'],
  ['zhExtract','信息抽取','抽取'],['zhIdiom','成语理解','成语'],
  ['zhGlyph','汉字字形','字形'],['zhPoem','诗词匹配','诗词']
];
export const service=[['tauAir','TAU-airline','航空'],['tauRetail','TAU-retail','零售']];
export const agentTasks=[
  ['taskTerminal','同工具终端','Mini-SWE-agent 执行 Terminal-Bench 4.1 任务，固定工具。'],
  ['taskProgram','程序重建','ProgramBench 从头重建程序，用测试检验功能。'],
  ['taskMigration','跨语言迁移','Code Migration v1.1 在另一种编程语言中重写程序，按测试评分。'],
  ['taskProof','数学形式化','Autoform-Hard 用 Lean 4 检验形式化结果。'],
  ['taskDesktop','桌面办公','CUA-bench Work 操作专业桌面应用，保留原表计分单位。'],
  ['terminalBench','终端系统','Terminal-Bench 公布的是模型和工具的组合成绩。'],
  ['runSpire','长程决策','Epoch AI 的 SpireClimb 在电脑操作环境中测试长程决策，当前行仅列选定档位。'],
  ['tauAir','航空客服','τ-bench 航空业务模拟。'],['tauRetail','零售客服','τ-bench 零售业务模拟。']
];
export const arenaTasks=[
  ['effText','文本偏好','text_style_control','overall','arenaText'],
  ['effChinese','中文偏好','text_style_control','chinese','arenaChinese'],
  ['effWeb','网页开发','webdev','overall','arenaWebdev'],
  ['effDoc','文档偏好','document_style_control','overall','arenaDocument'],
  ['effLong','长提问','text_style_control','longer_query','arenaLongQuery'],
  ['effVisual','视觉偏好','vision_style_control','overall'],
  ['effAgent','任务反馈','agent_task_outcome_explicit','overall']
];
export const effortKey=level=>'fair'+level;
export const mean=arr=>arr.length?arr.reduce((sum,s)=>sum+s,0)/arr.length:null;
const score=x=>Number.isFinite(x)&&x>=0&&x<=100;
const canonical=s=>String(s||'').normalize('NFKC').trim().toLowerCase().replace(/[ _‐‑—–-]+/g,'-');
const orgs=new Map(Object.entries({
  '月之暗面':'moonshot','moonshot-ai':'moonshot','深度求索':'deepseek','阿里巴巴':'alibaba',qwen:'alibaba',
  '腾讯':'tencent','智谱ai':'z.ai',zai:'z.ai','小米':'xiaomi','阶跃星辰':'stepfun','百度':'baidu'
}));
const lab=s=>orgs.get(canonical(s))||canonical(s);
export const suffix=/\s+\((max|xhigh|high|med(?:ium)?|low|min(?:imal)?)\)$/i;
export function setting(name){
  const match=suffix.exec(name||'');
  if(!match)return '';
  return ({med:'Medium',min:'Minimal'})[match[1].toLowerCase()]||
    levels.find(k=>k.toLowerCase()===match[1].toLowerCase())||'';
}
export function identity(r){
  const org=lab(r.company);
  if(!org||org==='unknown'||org==='未知')return '';
  let title=String(r.name||'').trim().replace(suffix,'');
  if(r.agent&&r.model)title=r.model;
  if(org==='anthropic'&&/^(Opus|Fable|Sonnet|Haiku) /i.test(title))title='Claude '+title;
  return title?org+'/'+canonical(title):'';
}
export function rankItems(items){
  const sorted=items.filter(r=>score(r.score)).sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name,'en'));
  let rank;
  return sorted.map((r,i)=>{
    if(!i||sorted[i-1].score!==r.score)rank=i+1;
    return {...r,rank};
  });
}
export function issue(board,asOf,maxDays=45){
  if(!board?.items?.length)return '未收录';
  if(board.stale||board.sample)return '已沿用，暂停比较';
  const stamp=board.date||board.updatedAt?.slice(0,10);
  const valid=x=>/^\d{4}-\d\d-\d\d$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
  const days=(Date.parse(asOf)-Date.parse(stamp))/86400000;
  if(!valid(stamp)||!valid(asOf)||days< -1)return '日期异常';
  return days>maxDays?'数据过期':'';
}
export const available=(data,key)=>data.stale||data.sample?'整期沿用':issue(data.boards?.[key],data.date,/^(?:zh|tau)/.test(key)?90:45);

// 固定题组只接受每个分项都有效的版本，未测不会变成 0 或拿不同的分母去排。
export function panelScore(values,without=-1,parts=panel){
  const vals=parts.map(([k])=>values?.[k]);
  if(!vals.every(score))return null;
  return +mean(vals.filter((_,i)=>i!==without)).toFixed(8);
}
export function levelBoard(data,level,parts=panel){
  const key=effortKey(level),board=data.boards?.[key],why=available(data,key);
  if(why)return {board,why,ranked:[],all:[]};
  const seen=new Map();
  for(const r of board.items){
    if(!r.name||!r.uid||r.effort!==level||!identity(r))continue;
    seen.set(r.uid,seen.has(r.uid)?null:{...r,score:panelScore(r.marks,-1,parts)});
  }
  const all=[...seen.values()].filter(Boolean);
  const ranked=rankItems(all);
  if(ranked.length<2)return {board,why:'同档完整成绩不足两款',ranked:[],all};
  const tests=parts.map((_,i)=>new Map(rankItems(ranked.map(r=>({...r,score:panelScore(r.marks,i,parts)}))).map(r=>[r.uid,r.rank])));
  for(const r of ranked){
    r.without=tests.map(t=>t.get(r.uid));
    const ranks=[r.rank,...r.without];
    r.minRank=Math.min(...ranks);r.maxRank=Math.max(...ranks);
  }
  return {board,why:'',ranked,all};
}

// 只允许同一次 ReLE 发布的固定分项参与计算，防止同日重试把两版拼在一起。
export function combined(data,parts){
  const inputs=parts.map(([key])=>data.boards?.[key]);
  const bad=parts.find(([key])=>available(data,key));
  const first=inputs[0];
  const why=bad?bad[1]+' · '+available(data,bad[0]):
    !first.revision||inputs.some(b=>b.revision!==first.revision||b.date!==first.date)?'各分项版本不一致':'';
  if(why)return {why,ranked:[],all:[],board:first};
  const joint=new Map();
  inputs.forEach((board,j)=>{
    const key=parts[j][0];
    for(const r of board.items){
      const id=identity(r);
      if(!id||!score(r.score))continue;
      if(!joint.has(id))joint.set(id,{name:r.name,company:r.company,uid:id,marks:{}});
      const item=joint.get(id);
      item.marks[key]=Object.hasOwn(item.marks,key)?null:r.score;
    }
  });
  const all=[...joint.values()];
  for(const r of all){
    const marks=parts.map(([k])=>r.marks[k]);
    r.score=marks.every(score)?+mean(marks).toFixed(8):null;
  }
  const ranked=rankItems(all);
  return {why:ranked.length<2?'共同样本不足两款':'',ranked:ranked.length<2?[]:ranked,all,board:first};
}

export const epochTasks=[
  ['runQA','事实问答','simpleqa_verified','SimpleQA Verified'],
  ['runAIME','模拟数学赛','otis_mock_aime_2024_2025','OTIS Mock AIME 2024-2025'],
  ['runGPQA','科学问答','gpqa_diamond','GPQA Diamond'],
  ['runMath','前沿数学 1–3','frontiermath_tiers_1_3_v2','FrontierMath v2 · 1–3'],
  ['runMath4','前沿数学 4','frontiermath_tier_4_v2','FrontierMath v2 · 4'],
  ['runChess','棋局解题','chess_puzzles','Chess Puzzles'],
  ['runMystery','谜题推断','mystery_game_puzzles','Mystery Game Puzzles'],
  ['runSpatial','空间装配','furniture_assembly','Furniture Assembly'],
  ['runEBR','EBR-bench','ebr_bench','EBR-bench'],
  ['runSpire','长程决策','spireclimb','SpireClimb']
];
export const directTasks=[...arenaTasks,...epochTasks,['mathArena','数学竞赛'],['simpleBench','常识题'],['terminalBench','终端系统']];
export function samples(board,key){
  const grouped=new Map();
  for(const row of board?.items||[]){
    if(!Number.isFinite(row.score)||!row.name||/多模型路由/.test(row.note))continue;
    const id=identity(row),level=setting(row.name);
    if(!level||!id)continue;
    if((key.startsWith('eff')||key.startsWith('arena'))&&!(Number.isSafeInteger(row.votes)&&row.votes>=50))continue;
    const tool=key==='terminalBench'?row.agent:'';
    if(key==='terminalBench'&&!tool)continue;
    const slot=JSON.stringify([id,level,tool]);
    grouped.set(slot,grouped.has(slot)?null:{...row,id,level,tool});
  }
  return [...grouped.values()].filter(Boolean);
}
export function direct(data,task){
  const [key,,,,legacy]=task;
  // 新榜暂不可用时，仅在明确标出覆盖范围后使用当日有限样本。
  const actual=legacy&&available(data,key)&&!available(data,legacy)?legacy:key;
  const board=data.boards?.[actual],why=available(data,actual);
  return {board,why,key:actual,partial:key!==actual,items:why?[]:samples(board,actual)};
}
export function matchPair(test,a,b,level){
  const find=who=>test.items.filter(r=>r.id===identity(who));
  const left=find(a),right=find(b);
  const pairs=[];
  for(const x of left)for(const y of right)if(x.level===y.level&&x.level===level&&x.tool===y.tool)pairs.push([x,y]);
  return {left,right,pairs};
}

// 对照组从未进入固定组计分。两种方案只能用完全相同的产品集合接受检查。
export function checkPanels(data){
  const rows=[];
  for(const level of levels){
    const core=levelBoard(data,level).ranked;
    const wide=levelBoard(data,level,expanded).ranked;
    if(wide.length<5)continue;
    const first=new Map(core.map(r=>[r.uid,r.score]));
    const byId=new Map(wide.map(r=>[identity(r),r]));
    for(const task of arenaTasks){
      const t=direct(data,task);
      if(t.partial||t.why)continue;
      const sample=t.items.filter(r=>r.level===level&&byId.has(r.id)).map(r=>{
        const row=byId.get(r.id);
        return {actual:r.score,core:first.get(row.uid),wide:row.score,lo:r.lower,hi:r.upper};
      }).filter(r=>Number.isFinite(r.core));
      if(sample.length<5)continue;
      const row={level,key:task[0],name:task[1],date:t.board.date,n:sample.length,pairs:0,core:0,wide:0,separate:0};
      for(let i=0;i<sample.length;i++)for(const b of sample.slice(i+1)){
        const a=sample[i];
        if(a.actual===b.actual)continue;
        row.pairs++;
        if(a.lo>b.hi||b.lo>a.hi)row.separate++;
        for(const k of ['core','wide']){
          row[k]+=a[k]===b[k] ? 0.5 : Number(Math.sign(a[k]-b[k])===Math.sign(a.actual-b.actual));
        }
      }
      if(row.pairs)rows.push(row);
    }
  }
  return rows;
}
