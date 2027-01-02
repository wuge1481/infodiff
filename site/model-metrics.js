import {matches} from './ui.js?v=52';
import {localModels} from './catalog.js?v=52';
import {hardware, reference} from './model-cards.js?v=52';

export const dimensions={
  benchlm:'BenchLM 综合',epoch:'Epoch ECI',intelligence:'AA 智能指数',benchGecko:'BenchGecko 综合',
  benchlm_reasoning:'推理',benchlm_math:'数学',benchlm_coding:'编程',benchlm_agentic:'智能体',
  benchlm_instructionFollowing:'指令遵循',benchlm_multimodalGrounded:'多模态理解',benchlm_knowledge:'知识',
};
export const media={imageGen:'文生图',imageEdit:'单图编辑',multiImageEdit:'多图编辑',textToVideo:'文生视频',
  imageToVideo:'图生视频',videoEdit:'视频编辑',tts:'语音合成',musicGen:'歌曲生成'};
export const tracks={
  mix:'综合能力',value:'性价比',free:'免费 API',local:'本地部署',zh:'中文对话',code:'编程',agent:'智能体',
  growth:'进步速度',trust:'可靠性',media:'影音生成',all:'全部档案',
};
export const defaults={benchlm:40,epoch:30,intelligence:30};
export const presets={
  current:{name:'当期综合',weights:{benchGecko:40,epoch:30,intelligence:30}},
  balanced:{name:'综合均衡',weights:defaults},
  research:{name:'研究与推理',weights:{benchlm_knowledge:25,benchlm_reasoning:45,benchlm_math:30}},
  develop:{name:'开发与工具',weights:{benchlm_coding:50,benchlm_agentic:35,benchlm_instructionFollowing:15}},
  vision:{name:'图文分析',weights:{benchlm_multimodalGrounded:60,benchlm_reasoning:25,benchlm_instructionFollowing:15}},
};
export const valid=Number.isFinite;
const own=(o,k)=>typeof k==='string' && Object.hasOwn(o,k);
const text=v=>typeof v==='string'?v.trim():'';
const within=(n,max,otherwise)=>Number.isInteger(n)&&n>=0&&n<=max ? n : otherwise;
export function readSettings(raw={}) {
  const weights=Object.fromEntries(Object.keys(dimensions).map(k=>[k,within(raw?.weights?.[k],100,0)]));
  const pick=(key,options,def)=>options.includes(raw?.[key])?raw[key]:def;
  return {
    track:own(tracks,raw?.track)?raw.track:'mix',
    media:own(media,raw?.media)?raw.media:'imageGen',
    weights:Object.values(weights).some(Boolean)?weights:{...defaults},
    input:within(raw?.input,1e9,1000000),output:within(raw?.output,1e9,250000),
    vram:within(raw?.vram,512,16)||16,variant:pick('variant',['auto','Q4_K_M','Q8_0'],'auto'),
    context:pick('context',[2048,4096,8192,16384,32768],8192),
    minContext:pick('minContext',[0,8192,32768,128000,512000,1000000],0),
    access:pick('access',['any','open','free'],'any'),
    region:pick('region',['any','中国','美国','other'],'any'),
    freshOnly:raw?.freshOnly===true, minAnswer:pick('minAnswer',[0,90,95,99],0),
  };
}

// 离线意图匹配。只应用识别到的有限选项，无法识别的文字不会作为远程提示词发送。
export function suggest(question) {
  const line=question.normalize('NFKC').toLowerCase();
  const memory=line.match(/(?:^|\D)([1-9]\d{0,2})\s*(?:gi?b|g|吉)(?:显存)?/);
  const base=readSettings();
  const local=memory || /本地|显卡|显存|离线部署/.test(line);
  const mediaMatch=[['imageEdit',/修图|图像编辑/],['imageToVideo',/图生视频/],['textToVideo',/视频/],
    ['imageGen',/绘画|图像|生图|海报/],['musicGen',/音乐|歌曲|配乐/],['tts',/语音|朗读|配音/]].find(([,re])=>re.test(line));
  const code=/编程|代码|开发|程序|coding/.test(line),free=/免费|零成本|不花钱/.test(line);
  if (local && mediaMatch) return {settings:{...base,track:'all',access:'open'},
    search:({imageEdit:'修图',imageToVideo:'图生视频',textToVideo:'视频',imageGen:'文生图',musicGen:'音乐',tts:'语音'})[mediaMatch[0]],
    hint:'已查找开放权重创作工具。视觉和音频管线所需显存各异，请核对模型卡。'};
  if (local) {
    const vram=memory?Number(memory[1]):base.vram;
    if (vram>512) return null;
    return {settings:{...base,track:'local',vram},hint:'按 '+vram+' GiB 可用显存初筛。列出的开放权重文本模型支持中文、写作和编程。'};
  }
  if (mediaMatch) return {settings:{...base,track:'media',media:mediaMatch[0]},hint:'按生成任务查看同一评测中的表现。'};
  if (free) return {settings:{...base,track:'free'},hint:'只核对文本输入、输出报价。免费额度和服务状态请打开提供方页面确认。'};
  if (/便宜|成本|性价比|省钱|预算/.test(line))
    return {settings:{...base,track:'value',weights:code?presets.develop.weights:base.weights},hint:'按自定用量计算每美元可获得的相对分。'};
  const track=[['trust',/可靠|幻觉|摘要|事实/],['agent',/智能体|工具调用|agent/],['code',/编程|代码|开发|程序|coding/],
    ['zh',/中文|写作|文案/],['growth',/迭代|进步/],['mix',/综合|数学|推理|科研|图文/]].find(([,re])=>re.test(line))?.[0];
  if (!track) return null;
  if (/数学|推理|科研/.test(line)) base.weights=presets.research.weights;
  else if (/图文/.test(line)) base.weights=presets.vision.weights;
  return {settings:{...base,track},hint:'已匹配「'+tracks[track]+'」方向，请结合原始评测选型。'};
}
export function profileCost(row,{input,output}) {
  if (![row.priceIn,row.priceOut,input,output].every(n=>valid(n)&&n>=0)) return null;
  const total=(row.priceIn*input+row.priceOut*output)/1e6;
  return valid(total)?total:null;
}

// 单并发、全 GPU 和 FP16 KV。固定余量仅用于初筛，具体后端可能需要更多缓冲。
export function estimate(row,settings) {
  const {vram,context,variant}=settings;
  if (context>row.contextLength) return null;
  const kv=2*2*context*row.layers*row.kvHeads*row.headDim;
  for (const format of (variant==='auto'?['Q8_0','Q4_K_M']:[variant])) {
    const bytes=row.variants?.[format];
    if (!valid(bytes) || bytes<=0) continue;
    const total=(bytes+kv)/2**30+1.5;
    if (total<=vram) return {format,bytes,kv,total,available:vram-total};
  }
  return null;
}

// 仅在具有同一精确版本标识时跨源联结。保留付费和免费渠道、工具系统、推理配置的区别。
function identity(key,b,r,name) {
  if (text(r.openRouterId)) return 'router/'+r.openRouterId;
  if (key==='benchlm' || key.startsWith('benchlm_')) return 'benchlm/'+JSON.stringify([r.company,r.model||name]);
  if (key==='hardware' || key==='creative') return 'hf/'+r.hfId.toLowerCase();
  if (key==='summaryConsistency' && hardware.items.some(x=>x.hfId.toLowerCase()===name.toLowerCase())) return 'hf/'+name.toLowerCase();
  if (b.source==='LMArena' && ['arenaText','arenaChinese','arenaWebdev'].includes(key)) return 'arena/'+JSON.stringify([r.company,name]);
  return key+'/'+JSON.stringify([r.company,name,r.model,r.agent,r.rank]);
}

// 来源口径或型号后缀变动时先不合并。族内比较只使用同一份 ECI 中有发布日期的版本。
const families=[
  ['OpenAI',/^GPT-\d+(?:\.\d+)?(?: (Astra|Sol|Terra|Luna|Pro))?$/i,'GPT'],
  ['Anthropic',/^Claude (Opus|Haiku|Sonnet|Fable) \d+(?:\.\d+)?$/i,'Claude'],
  ['Google',/^Gemini \d+(?:\.\d+)? (Flash|Pro|Neon|Carbon|Hydrogen|Argon)$/i,'Gemini'],
  ['DeepSeek',/^DeepSeek V\d+(?:\.\d+)? (Flash|Pro)(?: \d{4})?$/i,'DeepSeek'],
  ['Z.ai',/^GLM-\d+(?:\.\d+)?$/i,'GLM'],
  ['Alibaba',/^Qwen\s?\d+(?:\.\d+)?[- ](Max|Plus)$/i,'Qwen'],
  ['xAI',/^Grok \d+(?:\.\d+)?$/i,'Grok'],
];
function groupReleases(profiles) {
  const groups=new Map(), changes=new Map();
  for (const p of profiles.values()) {
    const r=p.records.get('epoch')?.row;
    if (!r || !valid(r.eci) || !/^\d{4}-\d{2}-\d{2}$/.test(r.releaseDate)) continue;
    const time=Date.parse(r.releaseDate+'T00:00:00Z');
    if (!valid(time) || !new Date(time).toISOString().startsWith(r.releaseDate)) continue;
    for (const [company,pattern,family] of families) {
      const match=r.company===company && pattern.exec(r.name);
      if (!match) continue;
      const key=family+(match[1]?' '+match[1]:'');
      if (!groups.has(key)) groups.set(key,[]);
      groups.get(key).push({id:p.id,name:r.name,eci:r.eci,date:r.releaseDate,time});
      break;
    }
  }
  for (const [family,rows] of groups) {
    if (rows.length<2) continue;
    rows.sort((a,b)=>a.time-b.time);
    const unique=rows.filter((x,i)=>rows[i-1]?.time!==x.time && rows[i+1]?.time!==x.time);
    for (let i=0;i<unique.length;i++) {
      const older=unique[i-1], current=unique[i];
      const days=older?(current.time-older.time)/86400000:0;
      const delta=older ? current.eci-older.eci : null;
      changes.set(current.id,{family,versions:unique,older,current,days,delta,perMonth:days ? delta*30/days : null});
    }
  }
  return changes;
}

const cache=new WeakMap();
export function buildLab(data) {
  if (cache.has(data)) return cache.get(data);
  const profiles=new Map(),boards=new Map(),matrix=new Map();
  const raw={hardware,creative:localModels};
  for (const k of ['benchlm','epoch','intelligence','livebench','text','image','video','music']) raw[k]=data[k];
  for (const [key,b] of Object.entries(data.boards||{})) if (!own(raw,key)&&key!=='__proto__') raw[key]=b;
  for (const [key,b] of Object.entries(reference)) if (!raw[key]?.items?.some(x=>valid(x?.score))) raw[key]=b;
  let count=0;
  for (const [key,b] of Object.entries(raw)) {
    if (!Array.isArray(b?.items)) continue;
    const board={key,title:b.title||key,source:b.source||key,url:b.url,date:b.date||text(b.updatedAt).slice(0,10),
      sample:!!b.sample,stale:!!b.stale||(!['hardware','creative'].includes(key)&&!b.sample&&!!data.stale),
      unit:b.unit,methodUrl:b.methodUrl,license:b.license,licenseUrl:b.licenseUrl,records:[]};
    for (const row of b.items) {
      if (!row || typeof row!=='object') continue;
      const name=text(row.name)||text(row.model);
      if (!name) continue;
      const id=identity(key,b,row,name);
      const title=name.replace(/^([^:]+):\s+/, (m,prefix)=>[row.company,row.vendor].includes(prefix)?'':m);
      if (!profiles.has(id)) profiles.set(id,{id,name:title,records:new Map(),info:{}});
      const profile=profiles.get(id);
      if (profile.records.has(key)) continue;
      const value=row[b.metric||'score'];
      const record={row,value:valid(value)?value:null,board,id};
      board.records.push(record);
      profile.records.set(key,record);
      for (const field of ['company','country','openRouterId','hfId','priceUrl','freeUrl','open','free','releaseDate',
          'params','arch','license','priceIn','priceOut','contextLength','maxOutputTokens','tieredPrice','inputModalities',
          'outputModalities','reasoningType','weightsUrl','purpose','url','task','variants','layers','kvHeads','headDim','billions']) {
        const v=row[field];
        if (v!=null && v!=='' && v!=='未知' && profile.info[field]==null) profile.info[field]=v;
      }
      count++;
    }
    if (board.records.length) boards.set(key,board);
    if (!own(dimensions,key)) continue;
    // 平分采用并列名次的中点；只在同一原榜的当前收录样本内换算。
    const sorted=board.records.filter(r=>valid(r.value)).sort((a,b)=>b.value-a.value);
    if (sorted.length<2) continue;
    for (let i=0;i<sorted.length;) {
      let j=i+1;
      while(j<sorted.length && sorted[j].value===sorted[i].value) j++;
      const percentile=100*(1-(i+j-1)/2/(sorted.length-1));
      for(let n=i;n<j;n++) {
        const record=sorted[n];
        record.percentile=percentile;
        if (!matrix.has(record.id)) matrix.set(record.id,{});
        matrix.get(record.id)[key]=percentile;
      }
      i=j;
    }
  }
  const db={profiles,boards,matrix,changes:groupReleases(profiles),count};
  cache.set(data,db);
  return db;
}

export function weighted(point,weights) {
  let sum=0,total=0;
  for (const key of Object.keys(dimensions)) {
    const weight=weights[key];
    if (!valid(weight) || !(weight>0)) continue;
    if (!valid(point?.[key])) return null;
    sum+=weight*point[key];
    total+=weight;
  }
  return total ? sum/total : null;
}

export function trackSources(db,s) {
  const code=({zh:'arenaChinese',code:'benchlm_coding',agent:'benchlm_agentic',growth:'epoch',
    trust:'summaryConsistency',media:s.media,local:'hardware',free:'freeApi'})[s.track];
  if (code) return [code];
  return ['mix','value'].includes(s.track)?Object.keys(dimensions).filter(k=>s.weights[k]>0):[];
}
function canUse(item,s) {
  const r=item.profile.info;
  if (s.access==='open' && r.open!==true) return false;
  if (s.access==='free' && !r.free && !r.freeUrl) return false;
  if (s.minContext && !(r.contextLength>=s.minContext)) return false;
  if (s.region!=='any' && (s.region==='other' ? !r.country||['中国','美国'].includes(r.country) : s.region!==r.country)) return false;
  if (s.freshOnly && item.legacy) return false;
  return true;
}
function searchProfile(p,query) {
  if (!query) return true;
  const r=p.info;
  return matches(query,p.name,r.company,r.country,r.license,r.openRouterId,r.hfId,r.params,r.arch,
    r.open?'开放权重':'',r.free||r.freeUrl?'免费 API':'',
    [...p.records.values()].map(x=>[x.row.name,x.row.purpose,x.board.title,x.board.source].join(' ')));
}
export function selectedRows(db,s,query='') {
  const keys=trackSources(db,s),rows=[];
  const special=!['all','mix','value','free','local','growth'].includes(s.track);
  const freeList=db.boards.has('freeApi');
  for (const profile of db.profiles.values()) {
    const {id,records,info}=profile;
    const record=records.get(keys[0]), cost=profileCost(info,s);
    const selected=keys.length?keys.map(k=>records.get(k)).filter(Boolean):[...records.values()];
    const item={profile,record,cost,score:null,legacy:selected.some(x=>x.board.stale||x.board.sample)};
    if (special) {
      if (!valid(record?.value)) continue;
      if (s.track==='trust' && s.minAnswer && !(record.row.answerRate>=s.minAnswer)) continue;
      item.score=record.value;
    } else if (s.track==='mix' || s.track==='value') {
      const score=weighted(db.matrix.get(id),s.weights);
      if (!valid(score) || (s.track==='value' && !(cost>0))) continue;
      item.composite=score;
      item.score=s.track==='value'?score/cost:score;
    } else if (s.track==='free') {
      if (freeList ? !record : !info.free && !info.freeUrl) continue;
      if (!record) item.legacy=true;
      // 如果只有付费型号附加的免费链接，不能假设两个端点的限制相同。
      item.score=info.free && valid(info.contextLength)?info.contextLength:null;
    } else if (s.track==='local') {
      if (!record) continue;
      item.memory=estimate(info,s);
      if (!item.memory) continue;
      item.score=info.billions;
    } else if (s.track==='growth') {
      const change=db.changes.get(id);
      if (!valid(change?.perMonth)) continue;
      item.change=change;
      item.score=change.perMonth;
    }
    rows.push(item);
  }
  rows.sort((a,b)=>(b.score??-Infinity)-(a.score??-Infinity)||a.profile.name.localeCompare(b.profile.name,'zh-CN'));
  let rank;
  for(const [i,row] of rows.entries()) {
    if (!valid(row.score)) continue;
    if (!i || row.score!==rows[i-1].score) rank=i+1;
    row.rank=rank;
  }
  const results=rows.filter(row=>canUse(row,s)&&searchProfile(row.profile,query));
  return {results,total:rows.length,keys};
}
