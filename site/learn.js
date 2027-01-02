import { esc, matches, external } from './ui.js?v=54';
import { currentWeek as weekNo, currentPaper, readList, readStages, writeLearning, recordQuiz, recordPractice,
  learningBackup, parseBackup, mergeBackup, markViewed } from './study-log.js?v=54';
import { todaysLesson, recommendationBar, lessonTasks } from './study-today.js?v=54';
import {signedIn,returnPath,syncLabel} from './account-scope.js?v=54';
import { studyDay } from './study-schedule.js?v=54';
import { renderBank, tagline, backupTools } from './study-bank.js?v=54';

// 「计算机通识」板块：每日一词 / 知识地图 / 学习路径 / 每周小测 / 资源库 / 进度。
// 概念覆盖 AI 专题与计算机基础（网络、安全、硬件、编程、算法）。
// 游客沿用旧键。登录后使用独立进度，首次合并由用户选择。

const LEVELS = { 1: '入门', 2: '进阶', 3: '实战' };
const PITFALLS = {
  token: '不同模型分词器差异很大，中文「1 字 ≈ 多少 token」并非固定值（常见约 0.5–1.5 个），精确计费应看对应厂商的分词统计。',
  'context-window': '窗口写着 1M tokens 不代表塞满就能完美回忆——长文本中间信息仍可能被忽略（Lost in the Middle），关键指令宜放开头或结尾。',
  hallucination: '大模型语气越笃定，不代表事实越准确；遇到具体日期、数字、法律条文和论文引用务必回溯原链接核实。',
  rag: 'RAG 只能降低编造概率，若检索阶段召回了过时或无关切片，模型依然会「一本正经地依据错材料作答」。',
  agent: '并不是套个循环就叫好用——缺乏护栏与验证条件的 Agent 容易反复犯错或无限空转烧 Token。',
  mcp: 'MCP 只是统一的连接协议，本身不保证工具安全；接入第三方 MCP 服务前需审阅它能读写哪些本地文件或凭据。',
  quantization: '更低比特（如 Q4）虽省显存，但数学推理和严谨代码任务掉点往往比闲聊更明显，选型前应实测目标任务。',
  evaluation: '榜单第一只代表在「那套测试集与设置」下第一，公开题集可能被污染，人类偏好榜也受回答长度与语气影响。',
  rlhf: 'RLHF 让回答更讨喜、更礼貌，但也可能带来「迎合用户」（被反驳就放弃正确答案）的副作用。',
  cot: '思维链能提升复杂推理准确率，但并非所有简单问答都需要长思考，过度思考既慢又费额度。',
  'open-weights': '「开放权重」不等于「完全开源」（代码/训练数据不一定公开，商用许可也有条框），部署前务必核对 LICENSE。',
  prompt: '堆砌「你是世界顶级专家」不如直接给清目标、输入边界、反例与输出格式，效果更稳定。',
  memory: '模型的「长期记忆」大多靠外部数据库或文件注入上下文实现，模型权重本身不会因你聊天而实时改写。',
  'function-calling': '模型只负责生成「想调用的参数 JSON」，真正执行操作的是宿主程序——务必在宿主侧校验权限与参数合法性。',
  ip: 'IP 地址不是网速，也不是病毒；家庭宽带的公网 IP 常是多人共享的，重启光猫可能就会变化。',
  dns: '改 DNS 只是换一本「电话簿」，不能绕过网络管制；遇到解析失败先检查网络，或临时换成公共 DNS（如 1.1.1.1）排查。',
  'http-https': '地址栏的小锁只说明「连接已加密」，不代表网站是正规机构——钓鱼网站也能申请 HTTPS 证书，输入密码前仍要核对域名拼写。',
  vpn: 'VPN 不是隐身衣：它只加密「设备到 VPN 服务器」这一段，服务商和目的地仍可能看到你的访问；来路不明的免费 VPN 更危险。',
  password: '短信两步验证比只用密码安全，但不如验证器 App 或硬件密钥；重要账号（邮箱、支付）优先用验证器 App 或通行密钥（Passkey）。',
  phishing: '钓鱼站常用拼得很像的域名（如 paypa1.com）；不要回拨短信里的「客服电话」，自己从官方 App 或官网找入口。',
  encryption: '加密保护的是传输和存储过程；如果你自己把密码或验证码交给了骗子，再强的加密也救不回来。',
  gpu: '显存大不等于一定快，还受算力、内存带宽和量化精度影响；也别只看显卡名字里的数字。',
  ram: '「一键清理内存」大多是心理安慰：系统会自己管理内存，真不够用就加内存或关掉占资源大的程序。',
  disk: '机械硬盘放着不用也可能坏，SSD 长期断电也可能丢数据；任何单块硬盘都不是备份，重要数据至少再存一份。',
  algorithm: '大 O 描述的是「数据量变大时耗时的增长趋势」，不是实际毫秒数；数据量很小时，简单算法可能反而更快。',
  'big-o': 'O(log n) 不是固定时间，而是「数据量每翻一倍、最多多一步左右」，所以 100 万条也只需约 20 次比较。',
  cache: '缓存过期时间（TTL）没设好，就会出现「改了内容用户还看到旧页面」；强制刷新通常能解决本地缓存问题。',
  database: '索引能加速查询，但会拖慢写入并占用空间，不是建得越多越好。',
  api: 'API Key 不能写进前端代码或公开仓库，否则任何人都能盗用你的额度；泄露后要立刻去后台作废重建。',
  recursion: '递归一定要写终止条件，否则会无限调用把自己「撑爆」（栈溢出）；数据量很大时也可能不如循环省内存。',
};
const QUIZ_CONCEPT = {
  q1: 'token', q2: 'context-window', q3: 'embedding', q4: 'training-inference', q5: 'attention',
  q6: 'moe', q7: 'quantization', q8: 'rlhf', q9: 'structured-output', q10: 'cot',
  q11: 'rag', q12: 'system-prompt', q13: 'agent', q14: 'mcp', q15: 'function-calling',
  q16: 'memory', q17: 'alignment', q18: 'guardrails', q19: 'privacy', q20: 'evaluation',
};
const ui = { area: 'all', resLevel: 'all', pick: '', quiz: null, bank:'all', page:0, retry:'', imported:null, message:'' };
let currentData = null;

const todayBJ = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const mapPageSize=80;
let visibleLesson=null;
// 保留原有周次及旧版成绩。答过题后按题目 id 恢复，追加题目时答案不会错位。
function weeklyQuiz(questions) {
  const week = weekNo();
  if (!Array.isArray(questions)) return null;
  const bank = new Map(questions.filter(q => q?.id && q.q && Array.isArray(q.options)
    && q.options.length === 4 && Number.isInteger(q.answer) && q.answer >= 0 && q.answer < 4).map(q => [q.id, q]));
  if (!bank.size) return null;
  const saved=currentPaper(week);
  const all = [...bank.values()], count = Math.min(5, all.length);
  const pinned = Array.isArray(saved?.ids) && saved.ids.length > 0 && saved.ids.length <= 5
    && new Set(saved.ids).size === saved.ids.length && saved.ids.every(id => bank.has(id));
  const picks = pinned ? saved.ids.map(id => bank.get(id))
    : Array.from({ length: count }, (_, i) => all[(week * 5 + i) % all.length]);
  const answers = picks.map((q, i) => {
    const a = pinned && saved.answers?.[i];
    return Number.isInteger(a) && a >= 0 && a < q.options.length ? a : null;
  });
  const legacy = saved && !saved.ids && saved.total === count
    && Number.isInteger(saved.score) && saved.score >= 0 && saved.score <= count;
  const done = legacy || (saved?.submitted === true && answers.every(a => a !== null));
  const score = legacy ? saved.score : picks.filter((q, i) => q.answer === answers[i]).length;
  return { week, picks, answers, done, legacy, score };
}
const saveQuiz=recordQuiz;
const answerCount = quiz => quiz.answers.filter(a => a !== null).length;
const conceptOf = question => question.concept || QUIZ_CONCEPT[question.id];

function markDaily(main) {
  const plan=visibleLesson;
  const el=main.querySelector('#learn-daily');
  if(!el||!plan?.concept||el.dataset?.concept!==plan.concept.id||!plan.personal||plan.day!==studyDay())return;
  if(ui.shown===plan.concept.id&&ui.shownDay===plan.day)return;
  ui.shown=plan.concept.id;ui.shownDay=plan.day;
  if(!markViewed(plan.concept.id,plan.day,plan.question?.q.id||''))ui.shown='';
}

function tag(areaName, level) {
  return `<span class="learn-tags"><span class="learn-tag area">${esc(areaName)}</span><span class="learn-tag level-${esc(level)}">${esc(LEVELS[level] || '入门')}</span></span>`;
}

function relatedChips(concept, byId, terms) {
  const ids = Array.isArray(concept.related) ? concept.related.filter(id => byId.has(id)) : [];
  if (!ids.length) return '';
  return `<div class="learn-related"><small>相关概念</small>${ids.map(id =>
    `<button class="chip" data-learn-act="goto" data-id="${esc(id)}">${esc(terms.get(id) || id)}</button>`).join('')}</div>`;
}

function conceptBody(c, ctx, daily = false) {
  const { byId, terms, learned, saved, areaName } = ctx;
  const learnedOn = learned.has(c.id), savedOn = saved.has(c.id);
  return `${tag(areaName(c.area), c.level)}
    ${daily ? `<h3>${esc(c.term)}</h3>` : ''}
    <p class="learn-oneliner">${esc(c.oneLiner || '')}</p>
    <div class="learn-quote"><b>打个比方</b><p>${esc(c.analogy || '')}</p></div>
    <p class="learn-detail">${esc(c.detail || '')}</p>
    <div class="learn-note"><b>为什么重要</b>${esc(c.why || '')}</div>
    <div class="learn-note"><b>举个例子</b>${esc(c.example || '')}</div>
    ${PITFALLS[c.id] ? `<div class="learn-note pitfall"><b>常见误区</b>${esc(PITFALLS[c.id])}</div>` : ''}
    <div class="learn-actions">
      <button class="learn-btn${learnedOn ? ' on' : ''}" data-learn-act="learn" data-id="${esc(c.id)}" aria-pressed="${learnedOn}">${learnedOn ? '✓ 学会了' : '标记学会'}</button>
      <button class="learn-btn${savedOn ? ' on' : ''}" data-learn-act="save" data-id="${esc(c.id)}" aria-pressed="${savedOn}">${savedOn ? '★ 已收藏' : '☆ 收藏'}</button>
      <button class="learn-btn" data-learn-act="ask" data-id="${esc(c.id)}">向 AI 提问</button>
      ${ctx.practice.has(c.id)?`<a class="learn-btn" href="#learn/bank/${esc(ctx.practice.get(c.id))}">练习这道题 ↗</a>`:''}
      ${!daily && ui.quiz?.done && !ui.quiz.legacy && ui.quiz.picks.some(q => conceptOf(q) === c.id)
        ? '<button class="learn-btn" data-learn-act="jump" data-v="quiz">返回小测</button>' : ''}
    </div>
    ${relatedChips(c, byId, terms)}`;
}

function conceptDetails(c, ctx) {
  return `<details class="learn-item" data-cid="${esc(c.id)}">
    <summary><span class="learn-item-term">${esc(c.term)}${ctx.learned.has(c.id)?'<small class="study-check"> ✓ 已学会</small>':''}</span><span class="learn-item-line">${esc(c.oneLiner || '')}</span><span class="learn-tag level-${esc(c.level)}">${esc(LEVELS[c.level] || '入门')}</span></summary>
    <div class="learn-item-body">${conceptBody(c, ctx)}</div>
  </details>`;
}

function renderQuiz(ctx) {
  if (!ui.quiz) return '';
  const { picks, answers, done, score, legacy } = ui.quiz;
  const heading = `<h2 tabindex="-1">每周小测 <small>${picks.length} 题 · 每周四轮换</small></h2>`;
  if (done) {
    const rows = legacy ? '<p class="note">旧版仅保留了成绩，可重做本周题目查看逐题解析。</p>' : picks.map((q, i) => {
      const cid = conceptOf(q);
      const back = cid && ctx.byId.has(cid)
        ? `<button class="chip learn-back" data-learn-act="goto" data-id="${esc(cid)}">回看概念：${esc(ctx.terms.get(cid) || cid)} ↗</button>`
        : '';
      return `<div class="learn-q done">
      <p><b>${i + 1}. ${esc(q.q)}</b></p>
      <div class="learn-opts">${q.options.map((o, j) => {
        const selected = j === answers[i], right = j === q.answer;
        return `<span class="${right ? 'right' : selected ? 'wrong' : ''}">${esc(o)}${right ? ' ✓ 正解' : ''}${selected ? ' · 你的选择' : ''}</span>`;
      }).join('')}</div>
      <p class="learn-explain">${esc(q.explain || '')} ${back}</p></div>`;
    }).join('');
    return `<section class="panel block learn-block" id="learn-quiz">
      ${heading}
      <p class="learn-score">本周成绩 <b>${score} / ${picks.length}</b> ${score === picks.length ? '🎉 全对！' : score && score >= picks.length - 1 ? '不错！' : '没关系，回去看看知识地图再试一次。'}</p>
      ${rows}
      <button class="more" data-learn-act="quiz-retry">再做一次</button>
    </section>`;
  }
  const rows = picks.map((q, i) => `<fieldset class="learn-q">
    <legend>${i + 1}. ${esc(q.q)}</legend>
    <div class="learn-opts">
      ${q.options.map((o, j) => `<label><input type="radio" name="lq${i}" value="${j}" data-learn-quiz="${i}" ${answers[i] === j ? 'checked' : ''}><span>${esc(o)}</span></label>`).join('')}
    </div></fieldset>`).join('');
  return `<section class="panel block learn-block" id="learn-quiz">
    ${heading}
    <p class="note"><span data-learn-count aria-live="polite">已答 ${answerCount(ui.quiz)}/${picks.length}</span> · 答完查看解析，可随时回来继续。</p>
    ${rows}
    <button class="solid learn-submit" data-learn-act="quiz-submit">提交答案</button>
  </section>`;
}

function renderResources(data, q) {
  const res = data.resources || [];
  const matched = res.filter(r => matches(q, r.name, r.note, r.type, r.level, r.lang));
  if (!matched.length) return '';
  const list = matched.filter(r => ui.resLevel === 'all' || r.level === ui.resLevel);
  const chips = ['all', '入门', '进阶'].map(l => `<button class="chip" data-learn-act="res" data-v="${l}" aria-pressed="${ui.resLevel === l}">${l === 'all' ? '全部' : l}</button>`).join('');
  return `<section class="panel block learn-block" id="learn-res">
    <h2>资源库 <small>显示 ${list.length}/${matched.length} 个</small></h2>
    <div class="chips learn-filter">${chips}</div>
    ${list.length ? '' : '<p class="note">这个难度没有匹配的资源，请切换到「全部」。</p>'}
    <div class="learn-res-list">
      ${list.map(r => `<div class="learn-res">
        <div class="learn-res-head">${external(r.url, esc(r.name))}
          <span class="learn-tag">${esc(r.type || '资源')}</span>
          <span class="learn-tag">${esc(r.level || '')}</span>
          ${r.free ? '<span class="learn-tag free">免费</span>' : ''}
        </div>
        <small class="learn-res-meta">${esc([r.lang, r.duration].filter(Boolean).join(' · '))}</small>
        ${r.note ? `<p class="learn-res-note">${esc(r.note)}</p>` : ''}
      </div>`).join('')}
    </div>
  </section>`;
}

function renderPaths(data, ctx) {
  const paths = data.paths || [];
  if (!paths.length) return '';
  const stages = readStages();
  let done = 0, total = 0;
  const cards = paths.map(p => {
    const rows = (p.stages || []).map((s, i) => {
      const key = p.id + ':' + i;
      const checked = stages[key] === true;
      if (checked) done++;
      total++;
      const cs = (s.concepts || []).map(id => ctx.byId.has(id)
        ? `<button class="chip" data-learn-act="goto" data-id="${esc(id)}">${esc(ctx.terms.get(id) || id)}</button>` : '').join('');
      return `<li class="learn-stage${checked ? ' done' : ''}">
        <label class="learn-check"><input type="checkbox" data-learn-stage="${esc(key)}" ${checked ? 'checked' : ''}><span>${esc(s.name)}</span></label>
        <p class="learn-stage-goal">${esc(s.goal || '')}</p>
        <div class="learn-related">${cs}</div>
        <p class="learn-task"><b>动手</b>${esc(s.task || '')}</p>
      </li>`;
    }).join('');
    return `<article class="learn-path">
      <h3>${esc(p.name)} <small>${esc(String(p.weeks || '') + ' 周 · ' + (p.audience || ''))}</small></h3>
      <p class="learn-goal">${esc(p.goal || '')}</p>
      <ol class="learn-stages">${rows}</ol>
    </article>`;
  }).join('');
  return `<section class="panel block learn-block" id="learn-paths">
    <h2>学习路径 <small>勾选完成 ${done}/${total} 段</small></h2>
    <p class="note">路径进度记入${signedIn()?'当前账号':'本机游客记录'}，可以按自己的节奏学习。</p>
    <div class="learn-path-list">${cards}</div>
  </section>`;
}

export function renderLearn(data, state, empty) {
  if (!data || !Array.isArray(data.concepts) || !data.concepts.length) return empty ? empty('学习内容暂时不可用') : '';
  currentData = data;
  const q = (state && state.query) || '';
  const concepts = data.concepts;
  const byId = new Map(concepts.map(c => [c.id, c]));
  const terms = new Map(concepts.map(c => [c.id, c.term]));
  const areas = data.areas || [];
  const areaName = id => (areas.find(a => a.id === id) || {}).name || id;
  const learned = new Set(readList('learned').filter(id => byId.has(id)));
  const saved = new Set(readList('saved').filter(id => byId.has(id)));
  const practice=new Map();
  for(const item of data.quiz||[])if(!practice.has(conceptOf(item)))practice.set(conceptOf(item),item.id);
  const plan=visibleLesson=todaysLesson(data,learned,ui);
  const ctx = { byId, terms, learned, saved, areaName, practice, plan };
  const [,page,part='']=(globalThis.location?.hash||'').split('/');
  if(ui.retry!==part)ui.retry='';
  const quiz = ui.quiz = weeklyQuiz(data.quiz);
  const stages = readStages();
  const stageKeys = (data.paths || []).flatMap(p => (p.stages || []).map((_, i) => p.id + ':' + i));
  const doneCount = stageKeys.filter(k => stages[k] === true).length;
  const jump = (id, label) => `<button class="learn-link" data-learn-act="jump" data-v="${id}">${label}</button>`;

  const head = `<h1 id="learn" tabindex="-1">${esc(data.title || '计算机通识')}</h1>
  <div class="lesson-intro"><p class="note">${esc((data.intro || '').replace('进度只存在这台设备的浏览器里。',''))}</p>
    <a class="account-link" href="./account.html${returnPath(globalThis.location?.hash||'#learn')}">${signedIn()?'我的账号 · <span data-sync-state>'+syncLabel()+'</span>':'游客 · 登录或迁移进度'} ↗</a></div>${tagline()}
  <div class="learn-progress panel">
    ${jump('learned', `已学会 <b>${learned.size}/${concepts.length}</b>`)}
    ${jump('saved', `收藏 <b>${saved.size}</b>`)}
    ${quiz ? jump('quiz', `本周小测 <b>${quiz.done ? quiz.score + '/' + quiz.picks.length : answerCount(quiz) ? '继续答题' : '未做'}</b>`) : ''}
    ${stageKeys.length ? jump('paths', `路径完成 <b>${doneCount}/${stageKeys.length}</b> 段`) : ''}
    ${quiz?`<a class="learn-link study-open" href="#learn/bank">全部题库 <b>${data.quiz.length}</b></a>`:''}
    ${jump('map', '知识地图')}
    ${data.resources?.length ? jump('res', '资源库') : ''}
    <span class="learn-progress-links"><a href="#news">今日新闻</a> · <a href="#airank">AI 模型榜</a> · <a href="#digest">今日解读</a></span>
  </div>`;

  if(page==='bank'&&quiz)return head+renderBank(data,ctx,ui,q,part,conceptOf);
  const single=page==='card'&&byId.has(part)&&!q;
  if(single)ui.area='all';
  if (q) {
    const hits = concepts.filter(c => matches(q, c.term, c.oneLiner, c.analogy, c.detail, c.why, c.example));
    const resHTML = renderResources(data, q);
    return head + (hits.length
      ? `<section class="panel block learn-block" id="learn-map"><h2>概念搜索 <small>${hits.length} 条</small></h2><div class="learn-list">${hits.map(c => conceptDetails(c, ctx)).join('')}</div></section>`
      : (resHTML ? '' : (empty ? empty('没有找到相关概念或资源') : ''))) + resHTML;
  }

  const daily=plan.concept;
  const dailyHTML = daily ? `<section class="panel block learn-block learn-daily" id="learn-daily" data-concept="${esc(daily.id)}">
    ${recommendationBar(plan)}
    <div class="learn-head"><h2>每日一词 <small>${todayBJ()} · ${esc(plan.reason)}</small></h2>${plan.next?'<button class="more" data-learn-act="next">换一个</button>':''}</div>
    <div class="learn-card">
      ${conceptBody(daily, ctx, true)}
    </div>
  </section>` : '';

  const filter = ui.area === 'all';
  const progress = ui.area === 'saved' ? saved : ui.area === 'learned' ? learned : null;
  const shown = concepts.filter(c => progress ? progress.has(c.id) : ui.area==='unlearned'?!learned.has(c.id):filter || c.area === ui.area);
  if(single)ui.mapPage=Math.floor(shown.findIndex(c=>c.id===part)/mapPageSize);
  const pageCount=Math.ceil(shown.length/mapPageSize);
  ui.mapPage=Math.max(0,Math.min(ui.mapPage||0,pageCount-1));
  const slice=shown.slice(ui.mapPage*mapPageSize,(ui.mapPage+1)*mapPageSize);
  const areaChip = a => `<button class="chip" data-learn-act="area" data-v="${esc(a.id)}" aria-pressed="${ui.area === a.id}">${esc(a.name)} ${concepts.filter(c => c.area === a.id).length}</button>`;
  const areaGroups = [...new Set(areas.map(a => a.group).filter(Boolean))];
  const mapChips = `<div class="chips learn-filter"><button class="chip" data-learn-act="area" data-v="all" aria-pressed="${filter}">全部 ${concepts.length}</button>
    <button class="chip" data-learn-act="area" data-v="unlearned" aria-pressed="${ui.area==='unlearned'}">未学会 ${concepts.length-learned.size}</button>
    <button class="chip" data-learn-act="area" data-v="saved" aria-pressed="${ui.area === 'saved'}">已收藏 ${saved.size}</button>
    <button class="chip" data-learn-act="area" data-v="learned" aria-pressed="${ui.area === 'learned'}">已学会 ${learned.size}</button>` +
    (areaGroups.length ? '' : areas.map(areaChip).join('')) + '</div>' +
    areaGroups.map(g => `<div class="chips learn-filter learn-area-group"><span class="learn-group-label">${esc(g)}</span>${areas.filter(a => a.group === g).map(areaChip).join('')}</div>`).join('');
  const mapHTML = `<section class="panel block learn-block" id="learn-map">
    <h2>知识地图 <small>${areas.length} 个领域 · ${concepts.length} 个概念</small></h2>
    ${mapChips}
    ${shown.length ? '' : '<p class="note">这里还没有概念。切换到「全部」，展开词条即可收藏或标记学会。</p>'}
    <div class="learn-list">${slice.map(c => conceptDetails(c, ctx)).join('')}</div>
    ${pageCount>1?`<div class="study-actions">
    ${ui.mapPage?'<button class="chip" data-learn-act="map-back">上一页</button>':''}
    <span>${ui.mapPage+1} / ${pageCount}</span>
    ${ui.mapPage+1<pageCount?'<button class="chip" data-learn-act="map-more">下一页</button>':''}</div>`:''}
  </section>`;

  const dailyTask=quiz?lessonTasks(plan,data):'';
  return head + dailyHTML + dailyTask + mapHTML + renderPaths(data, ctx) + renderQuiz(ctx) + backupTools(ui.imported,ui.message) + renderResources(data, '');
}

function askAI(text, notify) {
  const panel = document.querySelector('#qaPanel');
  const input = document.querySelector('#qaInput');
  if (!input) return;
  if (panel?.hidden) document.querySelector('#qaFab')?.click();
  // 先让读者核对服务和费用，不覆盖已有草稿或自动发送。
  if (!input.value.trim()) input.value = text;
  else notify('已保留原问题，清空后可重新填入');
  input.focus();
}

export function initLearn({ main, state, render, notify = () => {} }) {
  if (initLearn.bound) return;
  initLearn.bound = true;
  const storageWarning = '浏览器存储不可用，进度仅本次有效';
  const cardFor = id => main.querySelector(`details[data-cid="${CSS.escape(id)}"]`);
  function refresh(selector) {
    const open = Array.from(main.querySelectorAll('details[data-cid][open]'), card => card.dataset.cid);
    render();
    for (const id of open) {
      const card = cardFor(id);
      if (card) card.open = true;
    }
    if (selector) main.querySelector(selector)?.focus({ preventScroll: true });
  }
  function show(target) {
    if (!target) return;
    target.tabIndex = -1;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'start' });
  }
  function resetSearch() {
    if (!state?.query) return;
    state.query = '';
    document.querySelector('#search').value = '';
  }
  function checkWeek() {
    if (ui.quiz?.week === weekNo()) return true;
    refresh();
    show(main.querySelector('#learn-quiz h2'));
    notify('小测已换新，请开始本周的题目');
    return false;
  }

  if(typeof window!=='undefined'){
    window.addEventListener('infodiff-profile-changed',e=>{
      if(state?.view==='learn'&&e.detail?.some(k=>k.startsWith('learn-')))refresh();
    });
    window.addEventListener('storage',e=>{
      if(state?.view==='learn'&&(e.key===null||e.key.startsWith('infodiff-learn-')&&!['infodiff-learn-viewed','infodiff-learn-days'].includes(e.key)))refresh();
    });
    window.addEventListener('pageshow',e=>{if(e.persisted&&state?.view==='learn')refresh()});
    const roll=()=>{
      if(state?.view!=='learn'||!visibleLesson||visibleLesson.day===studyDay()||document.hidden)return;
      if(document.activeElement?.matches('input,textarea,select')||main.querySelector('.study-detail'))return;
      refresh();
    };
    document.addEventListener('visibilitychange',roll);
    setInterval(roll,60000);
    main.addEventListener('toggle',e=>{
      const card=e.target;
      if(card.open&&card.matches?.('details[data-cid]')&&main.contains(card)&&visibleLesson?.personal){
        if(!markViewed(card.dataset.cid,studyDay()))notify(storageWarning);
      }
    },true);
    if('IntersectionObserver' in window){
      const observer=new IntersectionObserver(events=>{
        for(const e of events)if(e.isIntersecting&&main.contains(e.target))markDaily(main);
      },{threshold:.12});
      const track=new MutationObserver(()=>{
        observer.disconnect();
        const el=main.querySelector('#learn-daily .learn-card h3');
        if(el)observer.observe(el);
      });
      track.observe(main,{childList:true});
    }
  }
  main.addEventListener('click', e => {
    const btn = e.target.closest('[data-learn-act]');
    if (!btn) return;
    const act = btn.dataset.learnAct;
    if(act==='mode'){
      ui.pick='';ui.shown='';
      if(!writeLearning('recommendation',btn.dataset.v==='rotate'?'rotate':'personal'))notify(storageWarning);
      refresh('[data-learn-act="mode"][aria-pressed="true"]');
    }else if(act==='open-bank'){
      e.preventDefault();
      ui.bank=btn.dataset.v;ui.page=0;
      if(location.hash==='#learn/bank'){refresh();show(main.querySelector('#learn-bank h2'))}
      else location.hash='#learn/bank';
    }else if(act==='map-back'||act==='map-more'){
      ui.mapPage+=act==='map-back'?-1:1;
      history.replaceState(null,'','#learn/map');refresh();show(main.querySelector('#learn-map h2'));
    }else if(act==='bank'||act==='page'){
      if(act==='bank'){ui.bank=btn.dataset.v;ui.page=0}
      else ui.page=Number(btn.dataset.v)||0;
      history.replaceState(null,'','#learn/bank');
      refresh();
      show(main.querySelector('#learn-bank h2'));
    }else if(act==='practice'||act==='practice-again'){
      const id=act==='practice'?btn.dataset.id:btn.dataset.v;
      if(!currentData?.quiz?.some(q=>q.id===id))return;
      ui.retry=act==='practice-again'?id:'';
      if(globalThis.location?.hash.endsWith('/review'))history.replaceState(null,'','#learn/bank/'+encodeURIComponent(id));
      if(act==='practice'&&!recordPractice(id,Number(btn.dataset.v)))notify(storageWarning);
      refresh();
      show(main.querySelector('.study-detail h3'));
    }else if(act==='export'){
      const payload=JSON.stringify(learningBackup(),null,2);
      const a=document.createElement('a');
      a.href=URL.createObjectURL(new Blob([payload],{type:'application/json'}));
      a.download='信息差-学习进度-'+todayBJ()+'.json';
      a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    }else if(act==='import'){
      main.querySelector('[data-study-file]')?.click();
    }else if(act==='merge'||act==='cancel-import'){
      ui.message=act==='merge'&&ui.imported?(mergeBackup(ui.imported)?'已合并到本机。':storageWarning):'已取消导入。';
      ui.imported=null;
      refresh('[data-learn-act="import"]');
      notify(ui.message);
    }else if (act === 'learn' || act === 'save') {
      const key = act === 'learn' ? 'learned' : 'saved';
      const cur = [...new Set(readList(key))];
      const id = btn.dataset.id;
      const i = cur.indexOf(id);
      // An outdated tab showing "mark" must not undo a mark another tab just wrote.
      const remove=btn.getAttribute?.('aria-pressed')==='true';
      if(remove&&i>=0)cur.splice(i,1);
      else if(!remove&&i<0)cur.push(id);
      const ok = writeLearning(key, cur);
      if (!ok) notify(storageWarning);
      else notify(act === 'learn' ? (remove ? '已取消「学会了」' : '已标记学会 ✓') : (remove ? '已取消收藏' : '已收藏 ☆'));
      const section = btn.closest('.learn-daily') ? '#learn-daily' : '#learn-map';
      refresh(`${section} [data-learn-act="${act}"][data-id="${CSS.escape(id)}"]`);
      if (section === '#learn-map' && !cardFor(id)) show(main.querySelector('#learn-map h2'));
    } else if (act === 'next') {
      ui.pick=visibleLesson?.next?.id||'';
      refresh('[data-learn-act="next"]');
    } else if (act === 'area' || act === 'res') {
      if (act === 'area') {
        if(globalThis.location?.hash.startsWith('#learn/card/'))history.replaceState(null,'','#learn/map');
        ui.area = btn.dataset.v;ui.mapPage=0;
      }
      else ui.resLevel = btn.dataset.v;
      refresh(`[data-learn-act="${act}"][aria-pressed="true"]`);
    } else if (act === 'jump') {
      const v = btn.dataset.v;
      if(btn.tagName==='A')e.preventDefault();
      const progress = v === 'saved' || v === 'learned'||v==='unlearned';
      if (progress || v === 'map') ui.area = progress ? v : 'all';
      ui.mapPage=0;
      resetSearch();
      if(globalThis.location?.hash.startsWith('#learn/card/'))history.replaceState(null,'','#learn/'+(progress?'map':v));
      refresh();
      if(globalThis.location?.hash.startsWith('#learn/bank')){
        location.hash='#learn/'+(progress?'map':v);
        return;
      }
      if(!progress)history.replaceState(null,'','#learn/'+v);
      show(main.querySelector(`#learn-${progress ? 'map' : v} h2`));
    } else if (act === 'goto') {
      const id = btn.dataset.id;
      if (!cardFor(id)) {
        resetSearch();
        ui.area = 'all';
        ui.mapPage=Math.max(0,Math.floor(currentData.concepts.findIndex(c=>c.id===id)/mapPageSize));
        if(globalThis.location?.hash.startsWith('#learn/card/'))history.replaceState(null,'','#learn/map');
        refresh();
      }
      const card = cardFor(id);
      if (card) {
        card.open = true;
        card.querySelector('summary').focus({ preventScroll: true });
        card.scrollIntoView({ block: 'start' });
      }
    } else if (act === 'ask') {
      const c = currentData?.concepts.find(x => x.id === btn.dataset.id);
      if (c) askAI(`用大白话解释「${c.term}」，给我一个生活中的类比，并举一个实际例子。`, notify);
    } else if (act === 'quiz-submit' || act === 'quiz-retry') {
      if (!checkWeek()) return;
      const { picks, answers } = ui.quiz;
      const submit = act === 'quiz-submit';
      const missing = answers.indexOf(null);
      if (submit && missing !== -1) {
        notify(`第 ${missing + 1} 题还没答，请答完后再提交`);
        const input = main.querySelector(`[data-learn-quiz="${missing}"]`);
        input?.focus({ preventScroll: true });
        input?.closest('fieldset').scrollIntoView({ block: 'center' });
        return;
      }
      if (!submit) answers.fill(null);
      const ok = saveQuiz(ui.quiz, submit);
      refresh();
      show(main.querySelector('#learn-quiz h2'));
      if (!ok) notify(storageWarning);
      else if (submit) notify(`本周小测 ${ui.quiz.score} / ${picks.length}`);
    }
  });

  main.addEventListener('change', async e => {
    if(e.target.matches('[data-study-day]')){
      const day=e.target.value;
      if(e.target.validity.valid&&day)location.hash='#learn/bank/date/'+day;
      return;
    }
    if(e.target.matches('[data-study-file]')){
      const f=e.target.files?.[0];
      if(!f)return;
      ui.imported=null;
      try{
        if(f.size>12*1024*1024)throw Error();
        ui.imported=parseBackup(await f.text());ui.message='';
      }catch{ui.message='无法识别这个学习备份，原进度未改动。'}
      if(state.view==='learn'){
        refresh('[data-learn-act="merge"]');
        show(main.querySelector('.study-backup'));
      }
      return;
    }
    if (e.target.matches('[data-learn-stage]')) {
      const key = e.target.dataset.learnStage;
      const stages = readStages();
      if (e.target.checked) stages[key] = true; else delete stages[key];
      const ok = writeLearning('stage', stages);
      if (!ok) notify(storageWarning);
      refresh(`[data-learn-stage="${CSS.escape(key)}"]`);
      return;
    }
    if (e.target.matches('[data-learn-quiz]') && checkWeek()) {
      const quiz = ui.quiz;
      quiz.answers[Number(e.target.dataset.learnQuiz)] = Number(e.target.value);
      if (!saveQuiz(quiz)){ notify(storageWarning);refresh(); }
      main.querySelector('[data-learn-count]').textContent = `已答 ${answerCount(quiz)}/${quiz.picks.length}`;
      main.querySelector('[data-learn-act="jump"][data-v="quiz"] b').textContent = '继续答题';
    }
  });
}

// 只解析本站提供的公开章节。旧版 #learn-map 和新书签 #learn/map 都有效。
function learnAnchor(hash='') {
  const [root,part]=hash.split(/[/?&-]/);
  if(root!=='#learn')return '';
  if(part==='card')return 'learn-map';
  return ['daily','map','paths','res','quiz','bank'].includes(part)?'learn-'+part:'learn';
}
function focusLearn(main,hash) {
  const id=learnAnchor(hash);
  if(!id||document.querySelector('dialog[open]')||
    document.activeElement?.matches('input,textarea,select,[contenteditable]'))return;
  const title=main.querySelector('#learn');
  if(!title)return;
  if(id==='learn'||id==='learn-daily')markDaily(main);
  const [,part,key]=hash.split('/');
  const card=part==='card'&&key&&main.querySelector('details[data-cid="'+CSS.escape(key)+'"]');
  if(card)card.open=true;
  const target=card?.querySelector?.('summary')||(id==='learn-bank'&&main.querySelector(key==='date'?'.study-calendar>summary':'.study-detail h3'))||
    (id==='learn'?title:main.querySelector('#'+id+' h2')||title);
  target.tabIndex=-1;
  target.focus({preventScroll:true});
  const header=document.querySelector('.topbar')?.getBoundingClientRect();
  const top=Math.max(0,target.getBoundingClientRect().top+window.scrollY-(header?.bottom||0)-18);
  window.scrollTo({top,behavior:'instant'});
}

export {learnAnchor,focusLearn};
