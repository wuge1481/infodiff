// 公开榜单保持各自的分数、名次和原始链接，不跨榜折算。
import { loadLiveBench } from './livebench.mjs';
import { arenaBoard } from './lab-rank.mjs';

export const AIRANK_VERSION = 6;
const routerUrl = 'https://openrouter.ai/api/v1/models';
const geckoUrl = 'https://benchgecko.ai/api/v1/models?sort=avg_score&limit=200';
const epochUrl = 'https://epoch.ai/data/eci_scores.csv';
const aaUrl = 'https://artificialanalysis.ai/leaderboards/models';

const benchCategories = {
  coding:['编程','coding'], reasoning:['推理','reasoning'], math:['数学','math'],
  agentic:['智能体','agentic'], knowledge:['知识','knowledge'], multilingual:['多语言','multilingual'],
  instructionFollowing:['指令遵循','instruction-following'], multimodalGrounded:['多模态理解','multimodal-grounded'],
};
const aaIndices = {
  intelligence_index:'智能指数', coding_index:'编程', agentic_index:'智能体', coding_agent_index:'编程智能体', multilingual_index:'多语言',
  engineering_index:'工程', finance_and_accounting_index:'财务与会计', strategy_and_ops_index:'战略与运营',
  legal_index:'法律', healthcare_and_medical_index:'医疗健康', economics_index:'经济学',
  openness_index:'开放度', decision_index:'决策',
};
// 同一个模型可参加多个竞技场，每个 (arena, category) 都有自己的 Elo 和排名。
const arenaTracks = {
  models: {
    website:['网页生成 · HTML','code/website'], image:['图像生成','image/image'],
    imageediting:['图像编辑','image/image-to-image'], gamedev:['游戏开发 · HTML','code/game-dev'],
    codecategories:['HTML 综合','code/code'], '3d':['3D 设计 · HTML','code/3d-design'], svg:['SVG','code/svgs'],
    dataviz:['数据可视化'], uicomponent:['界面组件'], asciiart:['字符画'], logo:['标志设计'],
    graphicdesign:['平面设计'], video:['视频生成','video/video'], music:['音乐生成'], tts:['语音合成'],
  },
  agents: {
    webapps:['前端开发','code/webapps'], fullstack:['全栈开发','code/fullstack'], blender3d:['Blender','code/blender'],
    mobileapps:['移动应用','code/mobileapps'], androidnative:['安卓原生应用','code/android'],
    agenticgamedev:['游戏开发 · Three.js','code/agentic-game-dev'], godotgamedev:['游戏开发 · Godot','code/godot-game-dev'],
    codetovideo:['代码生成视频','code/code-to-video'], spreadsheet:['电子表格','office/spreadsheet'],
    pdf:['PDF','?board=agon_pdf&section=pdf&tab=office'], codeart:['代码艺术','?board=agon_code_art&section=art'],
    htmlslides:['HTML 幻灯片','office/agentic-html-slides'], 'python-pptxslides':['Python 幻灯片','office/agentic-slides'],
  },
};

function number(raw) {
  if (typeof raw !== 'number' && !(typeof raw === 'string' && raw.trim())) return null;
  return Number.isFinite(Number(raw)) ? Number(raw) : null;
}
const positiveRank = n => Number.isInteger(n) && n > 0;
const supportedId = id => typeof id === 'string' && /^[\w.-]+\/[\w.-]+(?::[\w-]+)?$/.test(id);
function price(raw) {
  const n = number(raw);
  return n != null && n >= 0 ? Number((n * 1e6).toPrecision(8)) : null;
}

// 厂商别名仅用于确定同一机构和展示地区，不由模型名片段猜测归属。
const locations = [
  ['美国','🇺🇸','United States of America',['OpenAI','Anthropic','Google','Meta','Amazon','Microsoft','NVIDIA','xAI','IBM','Thinking Machines Lab','LiquidAI','Reflection AI']],
  ['中国','🇨🇳','China',['Alibaba','DeepSeek','Z.ai','Tencent','Baidu','Xiaomi','Moonshot AI','StepFun','MiniMax','ByteDance','InclusionAI']],
  ['法国','🇫🇷','France',['Mistral']],
  ['韩国','🇰🇷','South Korea',['Upstage','KT']],
  ['加拿大','🇨🇦','Canada',['Cohere']],
  ['英国','🇬🇧','United Kingdom',[]],
  ['阿联酋','🇦🇪','United Arab Emirates',[]],
];
const normalize = text => String(text || '').trim().toLowerCase().replace(/[\s_-]+/g, '');
const companies = new Map(locations.flatMap(([, , , names])=>names.map(name=>[normalize(name),name])));
const aliases = new Map(Object.entries({
  qwen:'Alibaba', metallama:'Meta', mistralai:'Mistral', thinkingmachines:'Thinking Machines Lab',
  liquid:'LiquidAI', reflection:'Reflection AI', googledeepmind:'Google', metaai:'Meta', moonshot:'Moonshot AI',
  'z.ai(zhipuai)':'Z.ai', zhipuai:'Z.ai', zai:'Z.ai', kimi:'Moonshot AI', grok:'xAI', microsoftai:'Microsoft',
}));
export function vendorMeta(vendor, origin) {
  const key = normalize(vendor);
  const company = aliases.get(key) || companies.get(key) || String(vendor || '').trim() || '未知';
  const place = locations.find(([, , country, names])=>origin ? country === origin : names.includes(company));
  return {company, country:place?.[0] || origin || '未知', flag:place?.[1] || '🌐'};
}
function routerFields(m) {
  const priceIn = price(m.pricing?.prompt);
  const priceOut = price(m.pricing?.completion);
  const maxOutput = number(m.top_provider?.max_completion_tokens);
  const inputModalities = m.architecture?.input_modalities;
  const outputModalities = m.architecture?.output_modalities;
  return {
    openRouterId:m.id, priceUrl:'https://openrouter.ai/' + m.id,
    priceIn, priceOut, tieredPrice:m.pricing?.overrides?.length ? true : undefined,
    free:priceIn > 0 || priceOut > 0 ? false : priceIn === 0 && priceOut === 0 ? true : null,
    open:typeof m.is_open_weight === 'boolean' ? m.is_open_weight : null,
    hfId:supportedId(m.hugging_face_id) ? m.hugging_face_id : undefined,
    contextLength:number(m.context_length), inputModalities, outputModalities,
    maxOutputTokens:positiveRank(maxOutput) ? maxOutput : undefined,
  };
}
function purposes(fields, track) {
  const tags = new Set(track ? [track] : []);
  const inputs = fields.inputModalities || [];
  const outputs = fields.outputModalities || [];
  if (inputs.includes('image')) tags.add('图像理解');
  if (inputs.includes('audio')) tags.add('音频理解');
  if (inputs.includes('video')) tags.add('视频理解');
  if (outputs.includes('image')) tags.add('图像生成');
  if (outputs.includes('audio')) tags.add('音频生成');
  if (outputs.includes('text')) tags.add('文本生成');
  return [...tags].join('/');
}

// 保留数字、版本标点和配置后缀，只有同机构、同全名、唯一的型号才补充价格。
function matchKey(company, name) {
  return normalize(company) + '/' + String(name).trim().toLowerCase().replace(/[\s_-]+/g,'-');
}
function selectModels(models) {
  const base = new Map();
  for (const m of models) {
    if (!supportedId(m?.id)) continue;
    const canonical = m.canonical_slug || m.id.replace(/:(batch|tee|free)$/i,'');
    const entry = base.get(canonical) || {};
    if (!entry.model || !m.id.includes(':')) entry.model = m;
    if (m.id.endsWith(':free') && price(m.pricing?.prompt) === 0 && price(m.pricing?.completion) === 0) {
      entry.freeUrl = 'https://openrouter.ai/' + m.id;
    }
    base.set(canonical, entry);
  }
  return [...base.values()];
}
function routerBoards(json, lookup) {
  const boards = {};
  const indices = new Map(), arenas = new Map();
  // 免费路由按原始 ID 单独列出。不能将付费主路由的上下文上限带入免费版。
  const routes=new Map();
  for (const m of json.data) {
    if (!supportedId(m?.id) || (m.id.includes(':') && !m.id.endsWith(':free'))) continue;
    const fields=routerFields(m);
    if (!fields.free || !positiveRank(fields.contextLength) || !fields.outputModalities?.includes('text')
        || (m.pricing?.request!=null && number(m.pricing.request)!==0)) continue;
    const name=m.name || m.id;
    const vendor=name.includes(': ') ? name.split(': ')[0] : m.id.split('/')[0];
    routes.set(m.id,{...fields,...vendorMeta(vendor),model:m.id,name,url:fields.priceUrl,purpose:purposes(fields,'免费路由')});
  }
  const free=[...routes.values()].sort((a,b)=>b.contextLength-a.contextLength);
  if (free.length) {
    for (const [i,row] of free.entries()) row.rank=i && free[i-1].contextLength===row.contextLength ? free[i-1].rank : i+1;
    boards.freeApi={
      title:'免费 API · 上下文',source:'OpenRouter',metric:'contextLength',metricLabel:'上下文',unit:' tokens',domain:'text',
      url:'https://openrouter.ai/models?max_price=0',dataUrl:routerUrl,methodUrl:'https://openrouter.ai/docs/api-reference/limits',
      description:'只纳入输入与输出文本报价均为零的路由，按上下文长度排序。限额、可用性及其他模态费用以平台为准。',
      items:free,
    };
  }
  for (const {model:m, freeUrl} of selectModels(json.data)) {
    const vendor = m.name?.includes(': ') ? m.name.split(': ')[0] : m.id.split('/')[0];
    const meta = vendorMeta(vendor);
    const fields = {...routerFields(m),freeUrl};
    const name = m.name || m.id;
    const key = matchKey(meta.company, name.replace(/^[^:]+:\s+/, ''));
    lookup.set(key, lookup.has(key) ? null : fields);
    const row = {model:m.id, name, vendor, ...meta, ...fields, url:fields.priceUrl};
    const aa = m.benchmarks?.artificial_analysis;
    for (const [index, title] of Object.entries(aaIndices)) {
      const intelligence = number(aa?.[index]);
      if (intelligence == null || intelligence < 0) continue;
      if (!indices.has(index)) indices.set(index, []);
      indices.get(index).push({...row, intelligence, purpose:purposes(fields, index === 'intelligence_index' ? '' : title)});
    }
    for (const entry of m.benchmarks?.design_arena || []) {
      const {arena,category,rank} = entry;
      const elo = number(entry.elo);
      if (!positiveRank(rank) || elo == null || !Object.hasOwn(arenaTracks, arena) ||
          !Object.hasOwn(arenaTracks[arena], category)) continue;
      const [title, path] = arenaTracks[arena][category];
      const id = arena === 'models' && category === 'website' ? 'text' :
        arena === 'models' && category === 'image' ? 'image' : 'arena_' + arena + '_' + category;
      if (!arenas.has(id)) {
        const link = path && !path.startsWith('?') ? '/' + path : path || '';
        arenas.set(id, {
          title:(arena === 'agents' ? '智能体 · ' : '') + title,
          source:'DesignArena · OpenRouter', arena, category, metric:'elo',
          url:'https://intelligence.ai/leaderboard' + link, dataUrl:routerUrl,
          description:'人类盲评偏好，只收录 OpenRouter 返回的模型。保留该赛道原始名次，名次可能不连续。',
          items:[],
        });
      }
      const winRate = number(entry.win_rate);
      arenas.get(id).items.push({...row, rank, elo, winRate:winRate >= 0 && winRate <= 100 ? winRate : null,
        purpose:purposes(fields, title), intelligence:number(aa?.intelligence_index)});
    }
  }
  for (const [index, rows] of indices) {
    rows.sort((a,b)=>b.intelligence-a.intelligence);
    let rank = 0;
    const general = index === 'intelligence_index';
    boards[general ? 'intelligence' : 'aa_' + index] = {
      title:'AA · ' + aaIndices[index], source:'Artificial Analysis · OpenRouter', metric:'intelligence',
      url:general ? 'https://openrouter.ai/rankings?benchmark=intelligence' : aaUrl, dataUrl:routerUrl, index,
      description:index === 'coding_agent_index'
        ? '按 OpenRouter 收录的 Artificial Analysis 编程智能体指数排序，同分并列。反映编程智能体任务，不能直接当作基础模型的代码通过率。'
        : '按 OpenRouter 收录的 Artificial Analysis 指数在本站排序，同分并列。数值仅在本榜内比较。',
      items:rows.slice(0,general ? 50 : 20).map((row,i)=>{
        if (!i || row.intelligence !== rows[i-1].intelligence) rank = i+1;
        return {...row,rank};
      }),
    };
  }
  for (const [key,board] of arenas) {
    board.items = board.items.sort((a,b)=>a.rank-b.rank).slice(0,30);
    boards[key] = board;
  }

  // 新模型: 近 30 天上架(按 OpenRouter created 字段), 不编造名次; 无指数/票数的也列出。
  const cutoff = Date.now() / 1000 - 30 * 86400;
  const fresh = new Map();
  for (const m of json.data) {
    if (!supportedId(m?.id) || !Number.isFinite(m.created) || m.created < cutoff || m.id.includes(':')) continue;
    const canon = m.canonical_slug || m.id;
    if (fresh.has(canon)) continue;
    const vendor = m.name?.includes(': ') ? m.name.split(': ')[0] : m.id.split('/')[0];
    const fields = routerFields(m);
    const label = m.name || m.id;
    fresh.set(canon, {
      ...fields, ...vendorMeta(vendor), model: m.id, name: label, vendor, url: fields.priceUrl,
      purpose: purposes(fields, '新模型'), created: new Date(m.created * 1000).toISOString().slice(0, 10),
      intelligence: number(m.benchmarks?.artificial_analysis?.intelligence_index),
    });
  }
  if (fresh.size) {
    const rows = [...fresh.values()].sort((a, b) => b.created.localeCompare(a.created));
    boards.fresh = {
      title: '新模型 · 近 30 天上架', source: 'OpenRouter', metric: 'created',
      url: 'https://openrouter.ai/models?order=newest', dataUrl: routerUrl,
      description: '按 OpenRouter 上架时间列出的近 30 天新模型, 不是质量排名; 无指数/票数的模型同样列出, 缺失即未收录。',
      date: rows[0].created,
      items: rows.slice(0, 50).map((r) => ({ ...r, note: '上架 ' + r.created })),
    };
  }
  return boards;
}

function addRouter(row, lookup, track) {
  const fields = lookup.get(matchKey(row.company, row.name)) || {};
  return {
    ...fields, ...row,
    contextLength:row.contextLength ?? fields.contextLength,
    open:row.open ?? fields.open ?? null,
    purpose:purposes(fields, track),
  };
}
// 只在离线核对历史授权副本时调用。旧接口已撤下，线上不再请求或续期。
export function benchArchive(data, models=[]) {
  const lookup=new Map();
  routerBoards({data:models},lookup);
  const boards = {};
  const groups = [['', data.items], ...Object.keys(benchCategories).map(id=>[id,data.categories?.[id]])];
  for (const [category, list] of groups) {
    if (!Array.isArray(list)) continue;
    const [label,path] = benchCategories[category] || ['综合',''];
    const items = [];
    for (const x of list) {
      // 分类榜的 displayScore 仍是综合分，score 才对应当前类别。名次还受证据规则影响。
      const score = number(x.score);
      if (!positiveRank(x.rank) || !x.model?.trim() || score == null || x.rankingEligible === false) continue;
      if (x.category && x.category !== category) continue;
      const interval = x.scoreInterval90;
      items.push(addRouter({
        name:x.model.trim(), model:x.slug, vendor:x.creator, ...vendorMeta(x.creator),
        rank:x.rank, score, sourceType:x.sourceType,
        open:x.sourceType === 'Open Weight' ? true : x.sourceType === 'Proprietary' ? false : null,
        contextLength:number(x.contextWindowTokens), reasoningType:x.reasoningType,
        evidenceStatus:x.evidenceStatus, trustedBenchmarkCount:number(x.trustedBenchmarkCount),
        scoreInterval90:Number.isFinite(interval?.lower) && Number.isFinite(interval?.upper) ?
          {lower:interval.lower,upper:interval.upper} : undefined,
        url:/^https:\/\/benchlm\.ai\/models\/[\w.-]+\/?$/.test(x.url) ? x.url :
          x.slug ? 'https://benchlm.ai/models/' + encodeURIComponent(x.slug) : undefined,
      }, lookup, category ? label : ''));
    }
    if (!items.length) continue;
    boards[category ? 'benchlm_' + category : 'benchlm'] = {
      title:'BenchLM · ' + label, source:'BenchLM · BenchAlign', metric:'score', category,
      description:'按 BenchLM 发布的顺序展示。分数为聚合估计，90% 区间表示分数的不确定性，不能据此确定名次。',
      url:'https://benchlm.ai/' + path, methodUrl:'https://benchlm.ai/methodology',
      attribution:'Data from BenchLM.ai', license:data.license, licenseUrl:data.licenseUrl,
      rankingMode:data.rankingMode, date:data.generatedAt?.slice(0,10), generatedAt:data.generatedAt,
      items:items.sort((a,b)=>a.rank-b.rank).slice(0,category ? 30 : 60),
    };
  }
  return boards;
}

// 只存 BenchGecko 自行计算的综合分和名次，不复制 scores 里的第三方单项。
// 同分仍保留上游公布的名次。无名次项的 avg_score 可能是占位的 0。
export function geckoBoard(data,lookup=new Map(),asOf=new Date().toISOString().slice(0,10)) {
  const date=data?.as_of;
  const age=(Date.parse(asOf)-Date.parse(date))/86400000;
  if(data?.source!=='BenchGecko'||!Array.isArray(data.data)||data.meta?.page!==1||
     data.meta.limit!==200||!Number.isSafeInteger(data.meta.total)||
     data.data.length!==Math.min(data.meta.total,data.meta.limit)||
     !/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(age)||age< -1||age>45||
     new Date(date).toISOString().slice(0,10)!==date||
     typeof data.attribution!=='string'||!data.attribution.includes('Source: BenchGecko'))throw Error('来源、日期、分页或署名无效');
  const items=[],seen=new Set(),slugs=new Set();
  for(const r of data.data) {
    if(r&&r.rank===null)continue;
    if(!r)throw Error('综合榜条目缺失');
    const name=typeof r.name==='string'?r.name.trim():'';
    const vendor=typeof r.provider==='string'?r.provider.trim():'';
    const score=r.avg_score,slug=r.slug;
    if(!positiveRank(r.rank)||!Number.isFinite(score)||score<0||score>100||
       !name||name.length>180||!vendor||vendor.length>90||typeof slug!=='string'||
       !/^[a-z0-9][a-z0-9._-]{0,119}$/.test(slug))throw Error('综合分条目无效');
    const meta=vendorMeta(vendor==='Alibaba Qwen'&&r.provider_slug==='alibaba'?'Alibaba':vendor);
    const key=matchKey(meta.company,name);
    if(seen.has(key)||slugs.has(slug))throw Error('型号重复');
    seen.add(key);slugs.add(slug);
    items.push(addRouter({name,vendor,...meta,rank:r.rank,score,model:slug,
      url:'https://benchgecko.ai/model/'+slug},lookup,'综合评测'));
  }
  items.sort((a,b)=>a.rank-b.rank);
  // 防止只收到截断页、空壳页或 API 改换排序列时误发布。
  if(items.length<20||items[0].rank!==1||
     items.some((x,i)=>i&&(x.score>items[i-1].score||x.rank===items[i-1].rank&&x.score!==items[i-1].score))||
     items[0].score===items.at(-1).score)throw Error('综合榜覆盖或顺序异常');
  return {title:'BenchGecko 综合',source:'BenchGecko',metric:'score',date,
    description:'BenchGecko 将各项评测缩放到 0–100 后取均值。模型参测项目不同，综合分可能与其他来源共享底层评测。仅收录官方接口首页有名次的型号。',
    attribution:'Source: BenchGecko',url:'https://benchgecko.ai/',methodUrl:'https://benchgecko.ai/methodology',
    dataUrl:geckoUrl,license:'API 使用条款',licenseUrl:'https://benchgecko.ai/terms',items};
}

// Epoch 的机构、版本等列可能包含逗号或换行，支持双引号和 CSV 转义。
export function parseCsv(csv) {
  const rows = [];
  let cells = [], value = '', quoted = false;
  for (let i=0;i<=csv.length;i++) {
    const ch = csv[i];
    if (ch === '"') {
      if (quoted && csv[i+1] === '"') { value += '"'; i++; }
      else quoted = !quoted;
    } else if (!quoted && (ch === ',' || ch === '\n' || i === csv.length)) {
      cells.push(value.trim());
      value = '';
      if (ch !== ',') { rows.push(cells); cells = []; }
    } else value += ch;
  }
  if (quoted) throw new Error('CSV 引号未闭合');
  return rows;
}

function epochBoards(csv, lookup) {
  const [header, ...rows] = parseCsv(csv);
  const items = [];
  for (const cells of rows) {
    const get = key=>cells[header.indexOf(key)];
    const name = get('Display name') || get('Model');
    const eci = number(get('eci'));
    if (!name || eci == null) continue;
    const access = get('Accessibility group');
    const vendor = get('Organization');
    const country = get('Country (of organization)') || get('Country');
    items.push(addRouter({
      model:get('Model'), name, eci, vendor, ...vendorMeta(vendor,country),
      releaseDate:get('date'), eciLow:number(get('eci_ci_low')), eciHigh:number(get('eci_ci_high')),
      access:get('Model accessibility'), open:access === 'Open weights' ? true : access === 'Closed weights' ? false : null,
      url:'https://epoch.ai/eci',
    },lookup));
  }
  if (!items.length) return {};
  items.sort((a,b)=>b.eci-a.eci);
  return {epoch:{
    title:'Epoch · 能力指数', source:'Epoch AI · ECI', metric:'eci',
    url:'https://epoch.ai/eci', dataUrl:epochUrl, methodUrl:'https://epoch.ai/data/eci-documentation/methodology',
    description:'综合不同难度的基准测试估计模型能力，按公开 ECI 数值排序。指数没有百分制上限。',
    items:items.slice(0,50).map((row,i)=>({...row,rank:i+1})),
  }};
}

const hhemSource='https://github.com/vectara/hallucination-leaderboard';
const hhemRaw='https://raw.githubusercontent.com/vectara/hallucination-leaderboard/main/README.md';
// 只读取 Vectara 发布的摘要评估表。数据集、评估器、回答率都影响解读。
export function summaryBoard(raw) {
  const date=raw.match(/^Last updated on ([A-Z][a-z]+ \d{1,2}, \d{4})\s*$/m)?.[1];
  const time=Date.parse(date+' UTC');
  const header='|Model|Hallucination Rate|Factual Consistency Rate|Answer Rate|Average Summary Length (Words)|';
  const lines=raw.split(/\r?\n/).map(s=>s.trim());
  const start=lines.indexOf(header);
  if (start<0 || !Number.isFinite(time) || !/^\|[-:|]+$/.test(lines[start+1])) throw new Error('评估表结构变化');
  const items=[], seen=new Set();
  for (const line of lines.slice(start+2)) {
    if (!line.startsWith('|')) break;
    const fields=line.slice(1,-1).split('|').map(s=>s.trim());
    const [model,rate,consistent,answered,length]=fields;
    if (fields.length!==5 || !model || model.length>160 || seen.has(model) || !line.endsWith('|')
      || ![rate,consistent,answered].every(x=>/^\d+(?:\.\d+)?\s*%$/.test(x) && parseFloat(x)<=100)
      || Math.abs(parseFloat(rate)+parseFloat(consistent)-100)>0.11 || !(number(length)>0))
      throw new Error('评估表内容变化');
    seen.add(model);
    const vendor=model.includes('/') ? model.split('/')[0] : '';
    items.push({name:model,model,...vendorMeta(vendor),purpose:'摘要一致性',score:parseFloat(consistent),
      hallucination:parseFloat(rate),answerRate:parseFloat(answered),avgWords:number(length)});
  }
  if (!items.length) throw new Error('评估为空');
  items.sort((a,b)=>b.score-a.score);
  for (const [i,item] of items.entries()) item.rank=i && item.score===items[i-1].score ? items[i-1].rank : i+1;
  return {
    title:'摘要事实一致性',source:'Vectara · HHEM',domain:'text',metric:'score',metricLabel:'一致率',unit:'%',
    url:hhemSource,dataUrl:hhemRaw,license:'Apache-2.0',licenseUrl:hhemSource+'/blob/main/LICENSE',
    date:new Date(time).toISOString().slice(0,10),
    description:'按原文摘要的事实一致率排序。还应参照回答率与摘要长度。仅评价这一摘要任务，不能推断通用问答的正确率。',
    items,
  };
}

const top = ['text','image','intelligence','benchlm','epoch','livebench','video','music'];
export const archivedBenchKey=key=>key==='benchlm'||key.startsWith('benchlm_');
export const missingRankSource=ai=>['text','image','intelligence','epoch','livebench'].some(k=>!ai[k]?.items?.length||ai[k].stale)
  || !ai.boards?.benchGecko?.items?.length
  || Object.entries(ai.boards||{}).some(([key,b])=>!archivedBenchKey(key)&&b?.stale);
export function hasRankings(data) {
  return [...top.map(key=>data?.[key]), ...Object.values(data?.boards || {})].some(b=>b?.items?.length && !b.stale);
}
const options = {timeoutMs:45000, headers:{'User-Agent':'infodiff'}};

export async function fetchModelRank({readJSON,readText,previous,recover=()=>null,warn=()=>{},retry=false}) {
  // schema 6 只恢复解读和架构标注，v5 的原始分榜仍能在上游故障时按旧日期回退。
  const old = previous?.schemaVersion===AIRANK_VERSION ||
    (AIRANK_VERSION===6 && previous?.schemaVersion===5) ? previous : null;
  const out = {
    text:null, image:null, intelligence:null, benchlm:null, epoch:null, livebench:null,
    video:null, music:null, domains:null, landscape:null, summary:'', boards:{},
  };
  const lookup = new Map();
  const existing = {...old?.boards};
  for (const key of top) if (old?.[key]) existing[key] = old[key];
  function save(key, board) {
    if (top.includes(key)) out[key] = board;
    else out.boards[key] = board;
  }
  const router = key=>['text','image','intelligence','freeApi','fresh'].includes(key) || key.startsWith('arena_') || key.startsWith('aa_');
  const gecko = key=>key === 'benchGecko';
  // 2026-12-31 后仅保留先前下载的授权副本，不改其原始日期、原分和署名。
  for (const [key,board] of Object.entries(existing)) {
    if (archivedBenchKey(key)) save(key,{...board,stale:true});
  }
  const epoch = key=>key === 'epoch';
  // 每个来源单独保留日期。若只缺一组，同日重试不会改写可用榜单的抓取时间。
  const needs = (accepts, required) => !retry || required.some(key=>!existing[key]?.items?.length)
    || Object.keys(existing).some(key=>accepts(key) && existing[key].stale);
  async function load(label, accepts, refresh, request) {
    const keys = Object.keys(existing).filter(accepts);
    let fresh = {};
    if (!refresh) {
      for (const key of keys) save(key,existing[key]);
      return;
    }
    try {
      fresh = await request();
      if (!Object.keys(fresh).length) throw new Error('空榜或格式不匹配');
    } catch (error) {
      warn(label + ' 暂不可用，' + error.message);
    }
    for (const key of keys) if (!fresh[key]) save(key,{...existing[key], stale:true});
    const updatedAt = new Date().toISOString();
    for (const [key,board] of Object.entries(fresh)) save(key,{...board,updatedAt});
  }
  const live = retry && old?.livebench?.items?.length && !old.livebench.stale ? old.livebench :
    loadLiveBench(readJSON, previous?.livebench, recover, warn, readText);
  const codingAgent = key=>key === 'aa_coding_agent_index';
  const refreshRouter = needs(key=>router(key) && !codingAgent(key),['text','image','intelligence']);
  const refreshGecko = needs(gecko,['benchGecko']);
  const refreshEpoch = needs(epoch,['epoch']);
  // 重试综合源时读取完整价格映射，避免从已截取的榜单反推唯一匹配。
  const refreshRoutes = refreshRouter || refreshGecko || refreshEpoch || !existing.freeApi?.items?.length || !existing.fresh?.items?.length;
  const readRouter = async()=>routerBoards(await readJSON(routerUrl,options),lookup);
  await load('OpenRouter',router,refreshRoutes,readRouter);
  // 同日只缺新专题时保留已发布的主榜和解读，不触发额外的 Epoch 请求或生成调用。
  if (!refreshRoutes && needs(codingAgent,['aa_coding_agent_index'])) {
    await load('AA 编程智能体',codingAgent,true,async()=>{
      const {aa_coding_agent_index} = await readRouter();
      return aa_coding_agent_index ? {aa_coding_agent_index} : {};
    });
  }
  await Promise.all([
    load('Arena 中文',k=>k==='arenaChinese',needs(k=>k==='arenaChinese',['arenaChinese']),async()=>({
      arenaChinese:await arenaBoard(readText,{
        config:'text_style_control',category:'chinese',title:'LMArena · 中文对话',domain:'text',purpose:'中文对话',
        url:'https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset/viewer/text_style_control/latest',
        description:'中文分类下的风格校正对战偏好，保留原始配置及票数。文风偏好和知识题正确率需分别解读。',
      }),
    })),
    load('Vectara',k=>k==='summaryConsistency',needs(k=>k==='summaryConsistency',['summaryConsistency']),async()=>({
      summaryConsistency:summaryBoard(await readText(hhemRaw,{timeoutMs:15000,headers:{Accept:'text/plain'}})),
    })),
    load('BenchGecko',gecko,refreshGecko || (refreshRouter && lookup.size>0 &&
      !existing.benchGecko?.items?.some(item=>item.openRouterId)),async()=>{
      const board=geckoBoard(await readJSON(geckoUrl,options),lookup);
      if(existing.benchGecko?.date>board.date)throw Error('日期早于上次成功快照');
      return {benchGecko:board};
    }),
    load('Epoch',epoch,refreshEpoch || refreshRouter,async()=>epochBoards(await readText(epochUrl,options),lookup)),
  ]);
  const board = await live;
  if (board) {
    out.livebench = {
      title:'LiveBench 任务均分', metric:'overall', url:'https://livebench.ai/',
      description:'保留旧版快照的任务均分，未按类别重新计分。',
      ...board, items:board.items.map(row=>({
        name:row.model, ...vendorMeta(row.vendor), ...row,
      })),
    };
  }
  return out;
}

// 允许省略厂商前缀，限唯一的完整型号。保留后缀、推理档位和版本号。
export function exactModel(rows){
  const norm=s=>typeof s==='string'?s.normalize('NFKC').toLowerCase().trim():'';
  const suffix=s=>s.replace(/^[^:]+:\s*/,'');
  const full=new Map(),short=new Map();
  for(const row of rows){
    const name=norm(row?.name);
    if(!name)continue;
    const label=suffix(name);
    const prev=full.get(name);
    if(prev&&(prev.model||prev.company)!==(row.model||row.company))full.set(name,null);
    else if(!full.has(name))full.set(name,row);
    short.set(label,short.has(label)&&short.get(label)!==name?null:name);
  }
  return value=>{
    const key=norm(value);
    if(!key)return null;
    if(full.has(key))return full.get(key);
    return key.includes(':')?null:full.get(short.get(key))||null;
  };
}
