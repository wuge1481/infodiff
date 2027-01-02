import { esc, matches, icon, external, stamp, prefs } from './ui.js?v=55';
import { localModels } from './catalog.js?v=55';
import { architecture, renderLandscape } from './discover.js?v=55';

const TOP_DIFF_BOARDS = ['intelligence', 'arenaText', 'arenaWebdev', 'benchGecko', 'benchlm'];
const DIFF_KEY = 'airank-prev-v1';
function daysOld(dateStr) {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const ms = Date.parse(dateStr + 'T00:00:00Z');
  if (!Number.isFinite(ms)) return null;
  const today = Date.parse(new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10) + 'T00:00:00Z');
  return Math.max(0, Math.round((today - ms) / 86400000));
}
function freshnessBadge(b) {
  const days = daysOld(b?.date);
  if (days === null) {
    const stamp=typeof b?.updatedAt==='string'?b.updatedAt.slice(0,10):'';
    return `<span class="afresh ${b?.stale?'warn':'none'}">${b?.stale?'沿用旧版 · ':''}来源未标日期${daysOld(stamp)!==null?' · 采集于 '+esc(stamp):''}</span>`;
  }
  if (b?.stale || days > 14) {
    const label = b?.stale ? `沿用旧版 · ${b.date}` : `${b.date} · 距今 ${days} 天`;
    return `<span class="afresh warn">${esc(label)}</span>`;
  }
  const cls = days <= 7 ? 'ok' : 'mid';
  const label = days === 0 ? `${b.date} · 今日` : `${b.date} · ${days} 天前`;
  return `<span class="afresh ${cls}">${esc(label)}</span>`;
}
function boardOptionLabel(b) {
  const days = daysOld(b?.date);
  const flag = b?.stale ? ' · 旧' : days === null ? ' · 无日期' : days > 14 ? ` · ${days}天前` : '';
  return b.title + flag;
}
function renderQuickPicks(all) {
  const byKey = key => all.find(b => b.key === key && b.items?.length && !b.stale);
  const pickOpen = () => {
    const pool = [byKey('intelligence'), byKey('arenaText'), byKey('benchGecko'), byKey('benchlm')].filter(Boolean);
    const src = pool[0];
    if (!src) return null;
    const rows = src.items.filter(r => r.open === true).slice(0, 3);
    return rows.length ? { board: src, rows } : null;
  };
  const cards = [];
  const intel = byKey('intelligence') || byKey('arenaText');
  if (intel) cards.push({ tag: '🧠 最强综合推理', board: intel, rows: intel.items.slice(0, 3), note: intel.title });
  const code = byKey('arenaWebdev') || byKey('sweBash') || byKey('benchlm_coding');
  if (code) cards.push({ tag: '💻 日常写代码 / 网页', board: code, rows: code.items.slice(0, 3), note: code.title });
  const open = pickOpen();
  if (open) cards.push({ tag: '💰 开源主力候选', board: open.board, rows: open.rows, note: `${open.board.title} · 开放权重` });
  const img = byKey('imageGen');
  const vid = byKey('textToVideo');
  if (img || vid) {
    const lead = [];
    if (img?.items[0]) lead.push({ ...img.items[0], name: '生图：' + img.items[0].name });
    if (vid?.items[0]) lead.push({ ...vid.items[0], name: '视频：' + vid.items[0].name });
    cards.push({ tag: '🎨 最强生图与视频', board: img || vid, rows: lead, note: [img && '文生图', vid && '文生视频'].filter(Boolean).join(' + ') });
  }
  if (!cards.length) return '';
  return `<section class="aquicks" aria-label="AI 榜一屏选型速查">${cards.map(c => `
    <article class="panel aquick">
      <div class="aquick-top"><b>${esc(c.tag)}</b>${freshnessBadge(c.board)}</div>
      <ol>${c.rows.map(r => `<li>${esc(r.name)}${known(r.priceIn) && known(r.priceOut) ? ` <small>$${r.priceIn}/$${r.priceOut}</small>` : ''}</li>`).join('')}</ol>
      <div class="aquick-foot"><small>${esc(c.note)}</small>${action('board', c.board.key, '查看原榜 →')}</div>
    </article>`).join('')}</section>`;
}
function renderModelDiff(all, data) {
  const curSnap = { date: data?.date || stamp(data?.updatedAt) || '', boards: {} };
  for (const k of TOP_DIFF_BOARDS) {
    const b = all.find(x => x.key === k && x.items?.length && !x.stale);
    if (!b) continue;
    curSnap.boards[k] = { title: b.title, ranks: Object.fromEntries(b.items.slice(0, 30).filter(r => known(r.rank)).map(r => [r.name, r.rank])) };
  }
  let prev = null;
  try { prev = JSON.parse(prefs.get(DIFF_KEY, 'null')); } catch { prev = null; }
  const moves = [];
  if (prev?.boards && prev.date && prev.date !== curSnap.date) {
    for (const [k, info] of Object.entries(curSnap.boards)) {
      const oldRanks = prev.boards[k]?.ranks;
      if (!oldRanks) continue;
      for (const [name, rank] of Object.entries(info.ranks)) {
        if (!(name in oldRanks)) moves.push({ type: 'new', board: info.title, name, rank, delta: 0 });
        else if (oldRanks[name] !== rank) moves.push({ type: oldRanks[name] > rank ? 'up' : 'down', board: info.title, name, rank, from: oldRanks[name], delta: oldRanks[name] - rank });
      }
    }
    moves.sort((a, b) => (a.type === 'new' ? -1 : b.type === 'new' ? 1 : Math.abs(b.delta) - Math.abs(a.delta)));
  }
  // 首次访问或日期变化时记录基线快照（仅存本机，不含敏感信息）
  if (!prev || (curSnap.date && prev.date !== curSnap.date && Object.keys(curSnap.boards).length)) {
    try { prefs.set(DIFF_KEY, JSON.stringify(curSnap)); } catch {}
  }
  // 从所有带真实 releaseDate 的记录提取最近 45 天内发布的新模型
  const seenNew = new Map();
  for (const b of all) {
    for (const r of b.items || []) {
      const d = daysOld(r.releaseDate);
      if (d !== null && d <= 45 && !seenNew.has(r.name)) {
        seenNew.set(r.name, { name: r.name, company: r.company || r.vendor || '', releaseDate: r.releaseDate, board: b.title, key: b.key });
      }
    }
  }
  const recentModels = [...seenNew.values()].sort((a, b) => b.releaseDate.localeCompare(a.releaseDate)).slice(0, 8);
  const diffBody = moves.length
    ? `<ul class="adiff-list">${moves.slice(0, 10).map(m => `<li><span class="adiff-tag ${m.type}">${m.type === 'new' ? '新进榜' : m.type === 'up' ? '↑' + m.delta : '↓' + Math.abs(m.delta)}</span><b>${esc(m.name)}</b><small>${esc(m.board)} · #${m.rank}${m.from ? `（原 #${m.from}）` : ''}</small></li>`).join('')}</ul>`
    : `<p class="adesc">${prev?.date && prev.date === curSnap.date ? `已记录基线日期 ${esc(prev.date)}；下次快照更新后自动显示排名升降与新进榜模型。` : '已在本机记录当前榜单基线；下次访问遇到新日期快照时将自动计算名次变动。'}</p>`;
  const recentBody = recentModels.length
    ? `<div class="adiff-recent"><h3>近 45 天收录新模型 <small>（按原榜 releaseDate）</small></h3><div class="adiff-chips">${recentModels.map(m => `<button class="chip" data-atlas="board" data-value="${esc(m.key)}">${esc(m.name)} <small>${esc(m.releaseDate.slice(5))}</small></button>`).join('')}</div></div>`
    : '';
  return `<details class="panel adiff" ${moves.length || recentModels.length ? 'open' : ''}>
    <summary><b>模型格局变动（Model Diff）</b><small>${moves.length ? `较 ${esc(prev.date)} 检测到 ${moves.length} 项变化` : recentModels.length ? `近 45 天收录 ${recentModels.length} 款新模型` : '基线已记录'}</small>${icon('down', 16)}</summary>
    <div class="adiff-body">${diffBody}${recentBody}</div>
  </details>`;
}

const labels = {all:'综合',text:'对话',code:'编程',image:'图像',video:'视频',voice:'语音',music:'音乐',research:'专业',local:'本地模型'};
const names = {benchlm:'BenchLM 综合',intelligence:'智能指数',epoch:'Epoch ECI',livebench:'LiveBench',text:'网页生成',image:'图像生成'};
const metrics = {score:'分数',elo:'Elo',eci:'ECI',overall:'综合分',intelligence:'智能指数',catalog:'参数规模',created:'上架日',tokens:'Token 用量'};
const links = [
  ['Artificial Analysis','https://artificialanalysis.ai/leaderboards/models','语言模型智能指数、推理速度与成本。本站智能指数经 OpenRouter 获取。'],
  ['BenchLM','https://benchlm.ai/methodology','多项基准聚合。点估计和区间一起看，分数接近不代表有显著差距。'],
  ['BenchGecko','https://benchgecko.ai/methodology','在各项评测换算到 0–100 后取均值。型号的评测覆盖不同，本站按官方发布名次展示。'],
  ['Arena','https://arena.ai/leaderboard','匿名模型对战，人类偏好与客观任务分开解读。'],
  ['Design Arena','https://www.designarena.ai/','按任务比较设计产物，网页和图像属于不同赛道。'],
  ['OpenRouter','https://openrouter.ai/models','模型版本、模态、上下文和路由报价。'],
  ['LiveBench','https://livebench.ai/','按题目类别看推理、数学、指令遵循与代码能力。'],
  ['Epoch AI','https://epoch.ai/benchmarks/eci','跨基准能力指数与估计区间。'],
  ['Vals AI','https://www.vals.ai/','金融、法律及科研等实际任务的专业表现。'],
  ['ARC Prize','https://arcprize.org/leaderboard','抽象推理。原榜保留系统配置与其他版本的备注。'],
  ['SimpleBench','https://simple-bench.com/','常识推理多项选择题，采用五次平均正确率。'],
  ['MathArena','https://matharena.ai/','竞赛题上的预期表现，含原站估计。'],
  ['Terminal-Bench','https://www.tbench.ai/','终端任务。成绩属于模型和执行工具的组合。'],
  ['EQ-Bench','https://eqbench.com/','情境对话模拟，保留原站 Elo 与评测区间。'],
  ['SWE-bench','https://www.swebench.com/','真实仓库问题解决率。工具环境与代理配置也影响成绩。'],
  ['Hugging Face','https://huggingface.co/models','发布者的权重、模型卡和许可协议。'],
  ['AI 图像盲测','https://artificialanalysis.ai/image/leaderboard','图像生成和编辑的外部参照。'],
  ['AI 视频盲测','https://artificialanalysis.ai/video/leaderboard','视频生成的外部参照。'],
  ['语音合成盲测','https://artificialanalysis.ai/text-to-speech/leaderboard','合成语音的人类听感偏好。']
];
function atlasState() {
  return {board:'',tier:'',region:'',access:'',cost:'',task:'',arch:'',order:'',compare:[],limit:30};
}
function domainFor(key,b) {
  if (key==='text'||key==='aa_coding_agent_index') return 'code';
  if (key==='arenaDocument'||key==='arenaLongQuery') return 'text';
  if (['benchGecko','benchlm','epoch','intelligence','livebench','fresh','usage'].includes(key)) return 'all';
  if (/^benchlm_/.test(key)) return /coding|agentic/.test(key)?'code':'text';
  if (key==='arcPrize'||key.startsWith('aa_')) return 'research';
  if (key.startsWith('arena_')) return /image|logo|graphicdesign/.test(key)?'image':'code';
  if (Object.hasOwn(labels,b.domain)) return b.domain;
  const hint=key+' '+b.title;
  if (/voice|tts|配音|语音/i.test(hint)) return 'voice';
  if (/music|音乐/i.test(hint)) return 'music';
  if (/video|视频/i.test(hint)) return 'video';
  if (/image|图像/i.test(hint)) return 'image';
  if (/code|web|编程|网页/i.test(hint)) return 'code';
  return 'text';
}
const known = v=>Number.isFinite(v);
function tierFor(rank) {
  return !known(rank)||rank<=0 ? '' : rank<=3?'T0':rank<=10?'T1':rank<=20?'T2':'T3';
}
const access = r=>r.open===true?'开放权重':r.open===false?'闭源':'开放性未知';
const cost = r=>r.freeUrl?'另有免费 API':r.free===true?'免费 API':r.free===false?'付费 API':r.task?'本地运行':'价格未知';
const price = v=>known(v)?'$'+v:'—';
const money = r=>known(r.priceIn)||known(r.priceOut)?`${price(r.priceIn)} / ${price(r.priceOut)}`:cost(r);
const context = n=>known(n)?new Intl.NumberFormat('zh-CN').format(n)+' tokens':'';
const tokens = v=>Array.isArray(v)?v.join(' / '):String(v||'');
const str = values=>values.filter(v=>v!==undefined&&v!==null&&v!=='').join(' · ');
const cleanName = r=>String(r.name||r.model||'').replace(/^([^:]+):\s+/, (m,org)=>[r.company,r.vendor].includes(org)?'':m);
const rowID=(b,r)=>JSON.stringify([b.key,r.url||'',r.model||'',r.name||'',r.agent||'']);
const boardCache=new WeakMap();
function makeBoards(data) {
  if (boardCache.has(data)) return boardCache.get(data);
  const out=[];
  const raw={};
  for(const key of Object.keys(names)) if(data[key]) raw[key]=data[key];
  for(const [key,b] of Object.entries(data.boards||{})) raw[key]=b;
  for(const key of ['video','music']) if(data[key]) raw[key]=data[key];
  raw.local=localModels;
  for (const [key,b] of Object.entries(raw)) {
    if (!Array.isArray(b?.items)) continue;
    // v10 的 models 含多个不同类别，无法恢复每条的原赛道。
    if (key==='text' && !b.title && data.schemaVersion<5) continue;
    const metric=b.metric||Object.keys(metrics).find(k=>known(b.items[0]?.[k]))||'score';
    const rows=b.items.filter(r=>(r?.name||r?.model) && (metric==='catalog'||(metric==='created'?/^\d{4}-\d\d-\d\d$/.test(r.created):known(r[metric]))));
    if (!rows.length) continue;
    const board={...b,key,metric,unit:b.unit||(key==='arcPrize'?'%':''),title:b.title||names[key]||b.source,domain:domainFor(key,b)};
    if(key==='benchlm'||key.startsWith('benchlm_'))delete board.dataUrl;
    board.items=rows.map(r=>{
      const rank=known(r.rank)?r.rank:null;
      const row={...r,profile:undefined,rank,rawName:r.name,name:cleanName(r),tier:tierFor(rank),value:r[metric],purpose:tokens(r.purpose)||labels[board.domain]};
      return {...row,id:rowID(board,row)};
    });
    out.push(board);
  }
  const leading=['benchGecko','benchlm','intelligence','epoch','livebench','fresh','usage','arcPrize','simpleBench','terminalBench','mathArena','eqBench','arenaText','arenaWebdev','imageGen','imageEdit','textToVideo','imageToVideo','tts','musicGen','valsIndex'];
  const priority=b=>leading.includes(b.key)?leading.indexOf(b.key):100;
  out.sort((x,y)=>priority(x)-priority(y));
  const profiles=new Map();
  for (const b of out.filter(t=>t.key.startsWith('benchlm_'))) {
    for (const item of b.items) {
      if (!item.model || !known(item.rank) || !known(item.value)) continue;
      if (!profiles.has(item.model)) profiles.set(item.model,[]);
      profiles.get(item.model).push({label:b.title.split('·').at(-1).trim(),rank:item.rank,score:item.value,url:b.url});
    }
  }
  const general=out.find(t=>t.key==='benchlm');
  for (const item of general?.items||[]) {
    item.profile=profiles.get(item.model)?.sort((x,y)=>x.rank-y.rank);
  }
  boardCache.set(data,out);
  return out;
}
const tests = {tier:r=>r.tier,region:r=>r.country,access,cost,task:r=>r.task?[labels[r.task]]:r.purpose.split(/\s*[/、]\s*/),arch:r=>r.arch};
function selectRows(b,filters,query) {
  const rows=b.items.filter(r=>Object.entries(tests).every(([k,get])=>!filters[k]||(k==='task'?get(r).includes(filters[k]):get(r)===filters[k])) &&
    matches(query,r.name,r.rawName,r.company,r.country,r.model,r.created,r.agent,r.note,r.purpose,r.arch,r.license,r.tier,access(r),cost(r),r.open===true?'开源':'',r.hfId,
      b.title,b.source,labels[b.domain],r.task && labels[r.task],r.profile?.map(p=>p.label),tokens(r.inputModalities),tokens(r.outputModalities)));
  if (filters.order) {
    const key=filters.order;
    const value=r=>known(r[key]) ? r[key]*(key==='contextLength'?-1:1) : Infinity;
    rows.sort((a,b)=>value(a)-value(b));
  }
  return rows;
}
function modelSet(data,state) {
  const all=makeBoards(data), a=state.atlas;
  const selected=all.find(b=>b.key===a.board)||all[0];
  const boards=all.filter(b=>b.domain===selected.domain);
  const pool=all.flatMap(b=>b.items.map(r=>({b,r})));
  const compare=a.compare.map(id=>pool.find(x=>id===x.r.id)).filter(Boolean);
  return {all,selected,boards,compare};
}
function option(value,label,chosen) {
  return `<option value="${esc(value)}"${value===chosen?' selected':''}>${esc(label)}</option>`;
}
function select(label,key,values,a) {
  if(!values.length) return '';
  return `<label><span>${label}</span><select data-dimension="${key}" aria-label="${label}">${option('','全部',a[key])}${values.map(v=>option(v,v,a[key])).join('')}</select></label>`;
}
function filterPanel(b,a) {
  const list=k=>[...new Set(b.items.flatMap(tests[k]).filter(Boolean))];
  const order=[['priceIn','输入价格从低到高'],['priceOut','输出价格从低到高'],['contextLength','上下文从长到短']]
    .filter(([k])=>b.items.some(r=>known(r[k])));
  return `<div class="afields">
    ${select('梯队','tier',list('tier'),a)}${select('地区','region',list('region'),a)}
    ${select('开放性','access',list('access'),a)}${select('使用成本','cost',list('cost'),a)}
    ${select('功能','task',list('task'),a)}${select('架构','arch',list('arch'),a)}
    ${order.length?`<label><span>排列</span><select data-dimension="order" aria-label="排列">${option('','原榜顺序',a.order)}${order.map(([v,t])=>option(v,t,a.order)).join('')}</select></label>`:''}
    <button data-atlas="clear">重置筛选</button></div>`;
}

// 仅作封面插图。线条与榜单数值无关。
function atlasArt(night=false,motion=false) {
  const curves=Array.from({length:36},(_,i)=>{
    const y=76+i*4.9;
    return `<path d="M0 ${y+62} Q137 ${y-38} 234 ${y+10} T404 ${y+9} C510 ${y-33} 519 ${y-113+i*1.6} 640 ${y-13} S765 ${y+120} 890 ${y-20}"/>`;
  }).join('');
  const stars=Array.from({length:39},(_,i)=>`<circle cx="${(i*373)%838}" cy="${(i*53)%155}" r="${i%4===1?1.5:.7}"/>`).join('');
  const shift=(values,seconds)=>motion?`<animateTransform attributeName="transform" type="translate" values="${values}" dur="${seconds}s" repeatCount="indefinite"/>`:'';
  const twinkle=motion?'<animate attributeName="opacity" values=".28;.94;.28" dur="5s" repeatCount="indefinite"/>':'';
  const body=night?
    `<g fill="#cff8ff" opacity=".78">${twinkle}${stars}</g>
      <path d="m250 50 36 -9 26 21 53 -32" stroke="#aecfff" stroke-opacity=".45" fill="none"/>
      <g fill="#e0fdff"><circle cx="250" cy="50" r="2"/><circle cx="286" cy="41" r="1.5"/><circle cx="312" cy="62" r="2"/><circle cx="365" cy="30" r="1.5"/></g>
      <g transform="translate(430 64)"><circle r="106" fill="url(#halo)"/>
        <path d="M14 -43A45 45 0 1 0 44 8A37 37 0 0 1 14 -43" fill="#dcfbff"/></g>
      ${motion?'<g opacity="0"><path d="M0 0l80 -28" stroke="url(#trail)" stroke-width="2"/><circle r="2" fill="#fff"/><animateTransform attributeName="transform" type="translate" values="590 -15;336 85;336 85" keyTimes="0;.16;1" dur="12s" repeatCount="indefinite"/><animate attributeName="opacity" values="0;1;0;0" keyTimes="0;.06;.16;1" dur="12s" repeatCount="indefinite"/></g>':''}`:
    `<g transform="translate(425 100)"><circle r="174" fill="url(#halo)"/>
        <g>${shift('0 0;0 -9;0 0',16)}<circle r="66" fill="url(#sol)"/></g></g>
     <g stroke="#fff8ce" stroke-width="2" stroke-linecap="round" fill="none">
        ${shift('-44 10;32 -4;-44 10',24)}
        <path d="M277 29q7 -1 12 6q4 -6 12 -7m-46 18q5 0 8 4q3 -5 9 -5m36 -27q5 0 8 5q3 -5 9 -6"/>
     </g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 840 228" preserveAspectRatio="xMidYMid slice">
   <defs>
    <linearGradient id="peaks"><stop stop-color="#82ffd8" stop-opacity="0"/><stop offset=".38" stop-color="${night?'#5c9fff':'#74e4bc'}"/><stop offset=".77" stop-color="${night?'#a5e6fd':'#dff9a6'}"/><stop offset="1" stop-color="#8bb7fb"/></linearGradient>
    <linearGradient id="sol" x2=".33" y2="1"><stop stop-color="#fff5c4"/><stop offset=".62" stop-color="#ffc171"/><stop offset="1" stop-color="#fe7756"/></linearGradient>
    <radialGradient id="halo"><stop stop-color="${night?'#7ac2ff':'#ffd681'}" stop-opacity=".52"/><stop offset="1" stop-color="#92e5d1" stop-opacity="0"/></radialGradient>
    <linearGradient id="trail"><stop stop-color="white"/><stop offset="1" stop-color="white" stop-opacity="0"/></linearGradient>
   </defs>
   ${body}
   <g transform="translate(425 102)" fill="none" stroke="#d4ffec" stroke-width=".65">
    <circle r="92" opacity=".36"/><circle r="118" stroke-dasharray="3 6" opacity=".58">${motion?'<animate attributeName="stroke-dashoffset" values="0;-45" dur="9s" repeatCount="indefinite"/>':''}</circle>
    <ellipse rx="252" ry="54" transform="rotate(-19)" opacity=".55"/>
   </g>
   <path fill="${night?'#102947':'#104742'}" d="M0 138Q137 38 234 86T404 85C510 43 519 -37 640 63S765 196 890 56V300H0Z"/>
   <g stroke="url(#peaks)" stroke-width="1" fill="none" opacity=".82">${curves}</g>
   <g fill="#f9ffbc"><circle cx="296" cy="95" r="3"/><circle cx="640" cy="63" r="3"/>
     <circle r="3" transform="translate(655 32)">${twinkle}</circle></g>
  </svg>`;
}
const symbols={
  all:'M4 20v-7h4v7m2 0V4h4v16m2 0V9h4v11H4',
  text:'M5 4h14q2 0 2 2v10q0 2-2 2H9l-5 3v-3q-1 0-1-2V6q0-2 2-2M7 9h10M7 13h6',
  image:'M3 4h18v16H3zM3 16l6-6 5 5 3-3 4 5M16 8h.01',
  video:'M3 6h12v12H3zM15 10l6-3v10l-6-3',
  code:'M7 7l-5 5 5 5m10-10 5 5-5 5M14 4l-4 16',
  voice:'M3 10v4m4-8v12m5-15v18m5-15v12m4-8v4',music:'M9 17V6l11-2v12M9 17a3 3 0 1 1-6 0 3 3 0 0 1 6 0m11-1a3 3 0 1 1-6 0 3 3 0 0 1 6 0M9 10l11-2',
  research:'M9 3h6m-5 0v7L4 19q-1 2 2 2h12q3 0 2-2l-6-9V3M8 15h8',
  local:'M3 4h18v13H3zM8 21h8m-4-4v4'
};
function symbol(k) {
  return `<svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true"><path d="${symbols[k]}"/></svg>`;
}
const action=(what,val,label,attr='')=>`<button data-atlas="${what}" data-value="${esc(val)}" ${attr}>${label}</button>`;
const mark = t=>`<span class="atier" data-tier="${t}">${t}</span>`;
function metric(r,b) {
  if(b.metric==='tokens')return new Intl.NumberFormat('zh-CN',{notation:'compact',maximumFractionDigits:1}).format(r.value);
  return b.metric==='catalog'?esc(r.params||'—'):esc(r.value)+esc(b.unit||'');
}
function interval(r) {
  if (known(r.lower)&&known(r.upper)) return '区间 '+r.lower+'–'+r.upper;
  const range=r.scoreInterval90;
  if (known(range?.lower)&&known(range?.upper)) return `90% 区间 ${range.lower}–${range.upper}`;
  if (known(r.eciLow)&&known(r.eciHigh)) return `ECI 区间 ${r.eciLow}–${r.eciHigh}`;
  return '';
}
function evidence(r) {
  const label=({supported:'多源支持',estimated:'估算'})[String(r.evidenceStatus).toLowerCase()];
  return str([label,known(r.trustedBenchmarkCount)?`${r.trustedBenchmarkCount} 项基准`:'']);
}
const shortOrg=r=>str([r.company,r.country]);
function row(r,b,selected,extent) {
  const org=r.company||r.name;
  const tone=Array.from(org).reduce((sum,c)=>sum+c.codePointAt(0),0)%6;
  const tag=Array.from(org.replace(/^[^a-zA-Z0-9\u4e00-\u9fa5]+/,''))[0]||org[0]||'·';
  const fraction=known(r.value)&&extent>0?Math.max(0,Math.min(100,100*r.value/extent)):0;
  const label=`${r.name} ${selected?'移出对比':'添加对比'}`;
  const hint=interval(r)||evidence(r)||(known(r.votes)?r.votes.toLocaleString('zh-CN')+' 票':'')||(known(r.winRate)?`胜率 ${r.winRate}%`:r.releaseDate);
  return `<div class="atlas-line">
    <div class="apos">${r.rank?`<b>${esc(String(r.rank).padStart(2,'0'))}</b>`:''}${r.tier?mark(r.tier):symbol(b.domain)}</div>
    <div class="aname"><span aria-hidden="true" class="monogram tone${tone}">${esc(tag.toUpperCase())}</span>
      <div>${action('inspect',r.id,esc(r.name))}<small>${esc(shortOrg(r))}</small></div></div>
    <div class="ascore"><strong>${metric(r,b)}</strong>
      ${known(r.value)?`<i aria-hidden="true"><span style="width:${fraction.toFixed(2)}%"></span></i>`:''}
      ${hint?`<small>${esc(hint)}</small>`:''}</div>
    <div class="apurpose">${esc(r.purpose)}<small>${esc(architecture(r,b.key)||context(r.contextLength)||evidence(r)||r.agent||'')}</small></div>
    <div class="aprice"><span class="${r.open===true?'unlocked':''}">${esc(access(r))}</span>${r.license?`<small>${esc(r.license)}</small>`:''}<small>${esc(money(r))}${r.tieredPrice?' 起':''}</small></div>
    <div class="aright">${action('pin',r.id,selected?'✓':'+',`aria-label="${esc(label)}" title="${esc(label)}" aria-pressed="${selected}"`)}
      ${action('inspect',r.id,icon('right',16),`aria-label="查看 ${esc(r.name)} 详情"`)}</div>
  </div>`;
}
function details(r,b) {
  const stats=[
    ['评测',b.title],['名次与分数',str([r.rank?'#'+r.rank:'',r.tier,b.metric==='catalog'?r.params:`${b.metricLabel||metrics[b.metric]||'分数'} ${r.value}${b.unit||''}`])],
    ['证据',str([evidence(r),r.preliminary?'初步结果':''])],['估计区间',interval(r)],['发布者',shortOrg(r)],['功能',r.purpose],['架构',architecture(r,b.key)||'未公开或未核实'],
    ['输入',tokens(r.inputModalities)],['输出',tokens(r.outputModalities)],['上下文',context(r.contextLength)],
    ['开放性',str([access(r),r.license])],['调用价格',money(r)+(known(r.priceIn)||known(r.priceOut)?' 美元／百万 token（输入 / 输出）'+(r.tieredPrice?'，阶梯起价':''):'')],
    ['版本',r.model!==r.name?r.model:''],['发布日期',r.releaseDate],['有效票数',r.votes],['不确定性',r.uncertainty],['评测样本',r.samples],['系统开放性',typeof r.systemOpen==='boolean'?(r.systemOpen?'开放':'未开放'):''],['提交日',r.date],['耗时',r.duration],['代理',r.agent],['代理机构',r.agentCompany],['推理配置',r.effort||r.reasoningType],
    ['单次成本',known(r.costPerTest)?price(r.costPerTest):''],['补充说明',r.note],['评测日期',b.date]
  ];
  const profile=r.profile?.length?'<h3>BenchLM 专项表现</h3>'+r.profile.map(p=>'<div class="apart">'+external(p.url,esc(p.label)+' ↗')+'<meter max="100" value="'+p.score+'"></meter><b>'+p.score+' <small>#'+p.rank+'</small></b></div>').join(''):'';
  const breakdown=Object.entries(r.categories||r.scores||{}).filter(([,v])=>known(v));
  const refs=[[r.url,'模型详情'],[r.priceUrl,'报价'],[r.freeUrl,'免费端点'],[r.hfId?'https://huggingface.co/'+r.hfId:'','模型卡'],[b.url,'原榜'],[b.dataUrl,'数据文件']].filter(([url],i,all)=>url&&all.findIndex(([v])=>url===v)===i);
  return `<dl>${stats.filter(([,v])=>v!=null && v!=='').map(([key,v])=>`<dt>${key}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
    ${profile}
    ${breakdown.length?`<h3>分项成绩</h3>${breakdown.map(([k,v])=>`<div class="apart"><span>${esc(k)}</span><meter max="100" value="${v}"></meter><b>${esc(v)}</b></div>`).join('')}`:''}
    <p class="arefs">${refs.map(([url,label])=>external(url,label+icon('arrow',15))).join('')}</p>`;
}
function comparison(list) {
  const entries=[['原榜',(r,b)=>b.title],['原始成绩',(r,b)=>metric(r,b)],['名次',r=>r.rank?'#'+r.rank:''],['梯队',r=>r.tier],['得分区间',interval],
    ['证据',evidence],['机构与地区',shortOrg],['用途',r=>r.purpose],['架构',(r,b)=>architecture(r,b.key)],['上下文',r=>context(r.contextLength)],
    ['开放性',access],['权重许可',r=>r.license],['费用',money],
    ['示例成本',r=>known(r.priceIn)&&known(r.priceOut)&&!r.tieredPrice?'$'+Number((r.priceIn+r.priceOut*.25).toFixed(6)):'']];
  return `<p class="note">各榜量纲不同，请在同一评测内比较成绩。示例成本按 100 万输入和 25 万输出 token 估算，不含折扣。</p>
    <div class="aversus"><table><thead><tr><th>模型</th>${list.map(({r})=>`<th>${esc(r.name)}</th>`).join('')}</tr></thead>
    <tbody>${entries.map(([label,fn])=>`<tr><th>${label}</th>${list.map(({r,b})=>`<td>${label==='原始成绩'?fn(r,b):esc(fn(r,b)||'—')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

function guide(boards) {
  return `<h3>梯队怎么算</h3>
    <p>按各榜原始名次分组，${mark('T0')} 前 3 名，${mark('T1')} 第 4–10 名，${mark('T2')} 第 11–20 名，${mark('T3')} 第 21 名起。并列继承相同梯队。没有名次的记录不分级。</p>
    <p>筛选和价格排序都不会改变梯队。条形长度表示原始分与本榜最高分的比例。分组只帮助浏览，不能证明差距显著，也不能跨赛道比较。</p>
    <h3>开放权重和费用</h3><p>可下载的权重仍受具体许可约束。免费 API 仅指该路由的输入与输出单价均为零。托管费、订阅和本机运行成本各自独立。价格按每百万 token 的输入 / 输出美元计。</p>
    <h3>数据来源</h3><p>每张榜的原始链接都在表头。下面也收录了未直接接入的外部评测入口。</p>
    ${links.map(([name,url,info])=>`<div class="alink">${external(url,esc(name)+icon('arrow',15))}<small>${esc(info)}</small></div>`).join('')}
    <h3>本期收录</h3>${boards.map(b=>`<div class="alink">${external(b.url,esc(b.title)+icon('arrow',14))}<small>${esc(str([b.source,b.items.length+' 条',b.attribution,b.license]))} ${freshnessBadge(b)}</small></div>`).join('')}`;
}
const attrs=Object.keys(tests).concat('order');
function atlasSelect(state,k,v) {
  if(!['board',...attrs].includes(k)) return;
  if(k==='board') state.atlas={...atlasState(),compare:state.atlas.compare};
  state.atlas[k]=v;
  state.atlas.limit=30;
}
function renderAtlas(data,state,empty) {
  const {all,selected:b,boards,compare}=modelSet(data,state);
  const a=state.atlas, active=attrs.filter(k=>a[k]).length;
  const domains=Object.keys(labels).filter(d=>all.some(t=>t.domain===d));
  const rows=selectRows(b,a,state.query);
  const isLocal=b.key==='local';
  const n=all.filter(x=>x.key!=='local').length;
  const count=all.filter(x=>x.key!=='local').reduce((sum,t)=>sum+t.items.length,0);
  const max=Math.max(0,...b.items.map(r=>r.value).filter(known));
  const menu=Object.entries(labels).map(([key,label])=>domains.includes(key)?
    action('board',all.find(t=>t.domain===key).key,symbol(key)+label,`aria-pressed="${key===b.domain}"`):'').join('');
  const match=state.query?all.filter(t=>t!==b).map(t=>[t,selectRows(t,{},state.query).length]).filter(([,n])=>n):[];
  const next=match.length?`<div class="asearch"><span>其他榜单也有匹配</span>${match.slice(0,a.moreMatches?undefined:5).map(([t,n])=>action('board',t.key,esc(t.title)+' · '+n)).join('')}${match.length>5?action('matches','',a.moreMatches?'收起':'展开全部 '+match.length+' 榜'):''}</div>`:'';
  const detailsOpen=a.filters;
  const refs=[[b.url,'原榜'],[b.methodUrl,'计分方法'],[b.dataUrl,'数据']].filter(([url],i,arr)=>url&&arr.findIndex(([v])=>v===url)===i);
  const bench=b.key==='benchlm'||b.key.startsWith('benchlm_');
  const gecko=data.boards?.benchGecko;
  return `<div class="atlas">
    <header class="ahead"><span class="contours" aria-hidden="true"></span><div class="atitle">
      <div class="akicker"><i></i> MODEL ATLAS <span>/</span> ${esc(data.date||stamp(data.updatedAt)||'模型图谱')}</div>
      <h1>AI 模型榜</h1>
      <div class="alede"><span>${n} 个榜单</span><span>${count.toLocaleString('zh-CN')} 条评测记录</span>${action('guide','',`来源与规则 ${icon('arrow',15)}`)}</div>
    </div>${action('edition','','外观设置','class="aedition" aria-label="外观设置，可切换经典版"')}</header>
    ${data.stale?'<p class="warn">本期更新失败，当前沿用上一份有效数据。</p>':''}
    ${a.board?`<p class="ix-return"><a href="#benchmarks">← 全部原榜与选型速查</a>
      ${a.board!==b.key?'该榜暂不可用，当前显示 '+esc(b.title):''}</p>`:
      renderQuickPicks(all)+renderModelDiff(all,data)+renderLandscape(data,state.query)}
    ${bench||gecko&&(!a.board||b.key==='benchGecko')?`<section class="ix-supply panel" aria-label="综合原榜">
      <div>${gecko?external('https://benchgecko.ai/','Source: BenchGecko'):''}
        <small>${bench?'本站保留 BenchLM 归档成绩，实时数据可在官方组件查看。':'BenchLM 实时榜与本站计分来源独立展示。'}</small></div>
      <nav>${bench&&gecko?'<a href="#benchmarks/benchGecko">BenchGecko 综合</a>':'<a href="#airank/v2/previous">旧六源回看</a>'}
        <a target="_blank" rel="noopener noreferrer" href="./benchlm.html?v=55#${bench?encodeURIComponent(b.category||'overall'):'overall'}">BenchLM 实时原榜 ↗</a></nav>
    </section>`:''}
    <div class="adomains" role="group" aria-label="模型领域">${menu}</div>
    <div class="atable panel">
      <div class="atools">
        <div class="achoose"><select aria-label="选择评测榜单" data-dimension="board">${boards.map(t=>option(t.key,boardOptionLabel(t),b.key)).join('')}</select>${icon('down',17)}</div>
        <small>${rows.length} / ${b.items.length} 条</small>
        ${action('filters','',icon('settings',16)+'筛选'+(active?' '+active:''),`aria-expanded="${!!detailsOpen}"`)}
        ${action('compare','',`对比${compare.length?' · '+compare.length:''}`,`class="aprimary"`)}
      </div>
      ${detailsOpen?filterPanel(b,a):''}
      <div class="abyline"><span>${esc(str([b.attribution||b.source]))}</span>${freshnessBadge(b)}
        ${refs.map(([url,label])=>external(url,label+icon('arrow',13))).join('')}
        ${b.licenseUrl?external(b.licenseUrl,esc(b.license)):esc(b.license||'')}
      </div>
      ${b.description?`<p class="adesc">${esc(b.description)}</p>`:''}
      ${['text','image','intelligence'].includes(b.key)&&b.items.some(r=>r.arch)?'<p class="adesc">架构由 AI 标注或按赛道推断，实际实现请核对厂商资料。</p>':''}
      ${next}
      ${rows.length?`<div class="atable-head"><span>${isLocal?'类别':b.metric==='created'?'上架':'排名'}</span><span>${isLocal?'模型与发布者':'模型 / 机构'}</span><span>${esc(b.metricLabel||metrics[b.metric]||'原始分')}</span><span>功能 / 架构与上下文</span><span>开放性 / 费用</span><span>对比</span></div>
        ${rows.slice(0,a.limit).map(r=>row(r,b,a.compare.includes(r.id),max)).join('')}
        ${rows.length>a.limit?action('more','','再看 '+Math.min(30,rows.length-a.limit)+' 条 '+icon('down',16),'class="aload"'):''}`
        :empty('当前榜单没有符合条件的记录')}
      <p class="afine">${isLocal?'本地运行的硬件与用电成本另计。':'梯队仅按原榜提供的名次分组。美元报价依次为每百万输入 / 输出 token，未知项不参与成本估算。'} ${action('guide','','查看来源与规则')}</p>
    </div>
    ${a.board?renderLandscape(data,state.query):''}
    ${compare.length?`<div class="atray">${compare.map(({r})=>action('pin',r.id,`<span>${esc(r.name)}</span>${icon('close',14)}`,`aria-label="移除 ${esc(r.name)}"`)).join('')}${action('compare','',`对比 ${compare.length} / 3`,'class="aprimary"')}</div>`:''}
    <dialog id="atlasDialog" aria-labelledby="atlasDialogTitle"></dialog>
  </div>`;
}
function atlasAction(data,state,button,render,notify) {
  const {atlas:act,value}=button.dataset;
  const dialog=document.querySelector('#atlasDialog');
  if (!dialog) return;
  const a=state.atlas;
  if (act==='edition') return document.querySelector('#editionBtn').click();
  if (act==='close') return dialog.close();
  if (['inspect','compare','guide'].includes(act)) {
    const {all,selected,compare}=modelSet(data,state);
    const r=selected.items.find(it=>it.id===value);
    if (act==='inspect' && !r) return;
    const title=act==='inspect'?r.name:act==='compare'?'模型对比':'来源与分级规则';
    const content=act==='inspect'?details(r,selected):act==='guide'?guide(all):
      compare.length>=2?comparison(compare):'<p>点击模型旁的「＋」选取 2 至 3 项。可以切换榜单继续添加。</p>';
    dialog.innerHTML=`<div class="adialogtop"><h2 id="atlasDialogTitle">${esc(title)}</h2>${action('close','',icon('close'),'aria-label="关闭" autofocus')}</div><div class="adialogbody">${content}</div>`;
    dialog.showModal();
    return;
  }
  if (act==='pin') {
    if (a.compare.includes(value)) a.compare=a.compare.filter(v=>v!==value);
    else if(a.compare.length<3) a.compare.push(value);
    else return notify('最多对比 3 项，请先移除一项');
  }
  if (act==='board') atlasSelect(state,'board',value);
  if (act==='filters') {
    a.filters=!a.filters;
  }
  if (act==='clear') state.atlas={...atlasState(),board:a.board,compare:a.compare};
  if (act==='more') a.limit+=30;
  if (act==='matches') a.moreMatches=!a.moreMatches;
  render();
  const match=document.querySelector(`[data-atlas="${act}"][data-value="${CSS.escape(value)}"]`);
  match?.focus({preventScroll:true});
}

export { atlasArt, atlasState, atlasAction, atlasSelect, renderAtlas, makeBoards, selectRows, tierFor };
