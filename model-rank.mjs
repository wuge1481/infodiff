// 公开榜单保持各自的分数、名次和原始链接，不跨榜折算。
import { loadLiveBench } from './livebench.mjs';

export const AIRANK_VERSION = 5;
const routerUrl = 'https://openrouter.ai/api/v1/models';
const benchUrl = 'https://benchlm.ai/data/leaderboard.json';
const epochUrl = 'https://epoch.ai/data/eci_scores.csv';
const aaUrl = 'https://artificialanalysis.ai/leaderboards/models';

const benchCategories = {
  coding:['编程','coding'], reasoning:['推理','reasoning'], math:['数学','math'],
  agentic:['智能体','agentic'], knowledge:['知识','knowledge'], multilingual:['多语言','multilingual'],
  instructionFollowing:['指令遵循','instruction-following'], multimodalGrounded:['多模态理解','multimodal-grounded'],
};
const aaIndices = {
  intelligence_index:'智能指数', coding_index:'编程', agentic_index:'智能体', multilingual_index:'多语言',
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
  const inputModalities = m.architecture?.input_modalities;
  const outputModalities = m.architecture?.output_modalities;
  return {
    openRouterId:m.id, priceUrl:'https://openrouter.ai/' + m.id,
    priceIn, priceOut, tieredPrice:m.pricing?.overrides?.length ? true : undefined,
    free:priceIn > 0 || priceOut > 0 ? false : priceIn === 0 && priceOut === 0 ? true : null,
    open:typeof m.is_open_weight === 'boolean' ? m.is_open_weight : null,
    hfId:supportedId(m.hugging_face_id) ? m.hugging_face_id : undefined,
    contextLength:number(m.context_length), inputModalities, outputModalities,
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
      description:'按 OpenRouter 收录的 Artificial Analysis 指数在本站排序，同分并列。数值仅在本榜内比较。',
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
function benchBoards(data, lookup) {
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
      url:'https://benchlm.ai/' + path, dataUrl:benchUrl, methodUrl:'https://benchlm.ai/methodology',
      attribution:'Data from BenchLM.ai', license:data.license, licenseUrl:data.licenseUrl,
      rankingMode:data.rankingMode, date:data.generatedAt?.slice(0,10), generatedAt:data.generatedAt,
      items:items.sort((a,b)=>a.rank-b.rank).slice(0,category ? 30 : 60),
    };
  }
  return boards;
}

// Epoch 的机构、版本等列可能包含逗号或换行，支持双引号和 CSV 转义。
function parseCsv(csv) {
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

const top = ['text','image','intelligence','benchlm','epoch','livebench','video','music'];
export function hasRankings(data) {
  return [...top.map(key=>data?.[key]), ...Object.values(data?.boards || {})].some(b=>b?.items?.length && !b.stale);
}
const options = {timeoutMs:45000, headers:{'User-Agent':'infodiff'}};

export async function fetchModelRank({readJSON,readText,previous,recover=()=>null,warn=()=>{},retry=false}) {
  const old = previous?.schemaVersion === AIRANK_VERSION ? previous : null;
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
  const router = key=>['text','image','intelligence'].includes(key) || key.startsWith('arena_') || key.startsWith('aa_');
  const bench = key=>key === 'benchlm' || key.startsWith('benchlm_');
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
  const refreshRouter = needs(router,['text','image','intelligence']);
  const refreshBench = needs(bench,['benchlm']);
  const refreshEpoch = needs(epoch,['epoch']);
  // 只重试 BenchLM 或 ECI 时也要重新读取完整的价格映射，避免从已截取的榜单反推唯一匹配。
  await load('OpenRouter',router,refreshRouter || refreshBench || refreshEpoch,
    async()=>routerBoards(await readJSON(routerUrl,options),lookup));
  await Promise.all([
    load('BenchLM',bench,refreshBench || refreshRouter,async()=>benchBoards(await readJSON(benchUrl,options),lookup)),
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
