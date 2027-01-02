import {esc,icon,matches} from './ui.js?v=54';

export const shortSections=[['digest','今日'],['news','资讯'],['rankings','榜单'],['tools','工具'],['desk','我的']];
export const hubGroups={
  rankings:[
    ['硬件与购机','chip',[
      ['hardware','硬件性能榜','显卡、处理器、手机与外设'],['hardware/value','性价比榜','同一指标，每百元能换来多少性能'],
      ['hardware/market','价格行情','看同款涨跌、历史中位价与大盘'],['hardware/build','模拟装机','按预算选件，核对接口与尺寸']]],
    ['人工智能','sparkle',[
      ['airank','AI 模型总榜','v3 八维体验、v2 经典版与 v1 得票率'],['airank/value','AI 性价比','按用量、月预算与能力要求选模型'],
      ['trends','模型走势','版本、价格与历史名次'],['benchmarks','原始榜单','按来源查看评测']]],
    ['职业与收入','list',[
      ['careers','职业薪酬','工资分位、工时、门槛与晋升'],['income','赚钱榜','按技能和时间找起步机会']]],
    ['资讯与娱乐','flame',[
      ['daily','新闻日榜','今日值得关注的事件'],['weekly','周榜','回看一周要闻'],['monthly','月榜','回看本月焦点'],
      ['hot','全网热搜','查看各平台热点'],['anime/ratings','番剧口碑榜','新番评分与评价人数']]]
  ],
  tools:[
    ['选择与比较','chip',[
      ['hardware/build','模拟装机','自己选件、核价、导出配置'],['hardware/market','硬件行情','对比同款历史报价'],['models','模型实验室','按需求比较 AI 模型'],
      ['careers','职业指南','专业、门槛和实际工时'],['income','收入指南','寻找兼职与实践机会']]],
    ['日常与学习','calendar',[
      ['learn','计算机通识','每日一题与错题复习'],['weather','天气','查看各地预报'],['anime','新番时间线','按星期追踪更新'],
      ['steam','游戏简报','浏览商店与游戏动态'],['perks','AI 福利','额度与活动']]],
    ['开源与服务','grid',[
      ['github','GitHub 项目','发现开源项目'],['plugins','DSH 插件','查看插件动态'],['status','数据状态','检查来源和更新时间'],
      ['community','开源共建','参与项目与反馈问题']]]
  ]
};
export function sectionFor(view){
  if(['digest','news','rankings','tools','desk'].includes(view))return view;
  if(['pulse','news','hot','changes','outside','timeline','globe','annals','papers','threads'].includes(view))return 'news';
  if(['hardware','airank','trends','benchmarks','careers','income','daily','weekly','monthly'].includes(view))return 'rankings';
  if(['library','follow','subscriptions','community','status'].includes(view))return 'desk';
  return 'tools';
}
export function compactOrder(original,pins){
  const after=pins.filter(x=>original.some(([k])=>k===x)&&x!=='digest').slice(0,2);
  return ['digest',...new Set([...after,...shortSections.slice(1).map(([k])=>k)])];
}
export function hubPage(_,state,empty){
  const ranking=state.view==='rankings';
  const groups=hubGroups[state.view].map(([title,glyph,rows])=>[title,glyph,
    rows.filter(r=>matches(state.query,title,...r))]).filter(g=>g[2].length);
  return `<div class="shelf">
    <header><div><h1>${ranking?'榜单':'工具'}</h1><p>${ranking?'按主题查看数据、评测与趋势':'从装机、学习到每天的实用查询'}</p></div>
      <button data-open-directory>${icon('search',16)}找其他栏目</button></header>
    ${groups.map(([title,glyph,rows],group)=>`<section>
      <h2>${icon(glyph,19)}${title}</h2>
      <div>${rows.map(([id,name,note],i)=>`<a href="#${id}" class="${group===0&&i===0&&!state.query?'is-feature':''}">
        ${group===0&&i===0&&!state.query?chipArt():''}<span><strong>${esc(name)}</strong><small>${esc(note)}</small></span>${icon('arrow',17)}
      </a>`).join('')}</div></section>`).join('')||empty()}
  </div>`;
}
// A single original trace illustration for the featured hardware shortcut.
export function chipArt(){
  const paths=Array.from({length:7},(_,i)=>`<path d="M${62+i*9} 63 V${46-i*4} l${i<3?-16:16} -16 v-16"/>`).join('');
  return `<svg aria-hidden="true" class="shelf-chip" viewBox="0 0 180 180" fill="none" stroke="currentColor">
    ${[0,90,180,270].map(t=>`<g transform="rotate(${t} 90 90)">${paths}</g>`).join('')}
    <rect x="58" y="58" width="64" height="64" rx="7" stroke-width="2"/>
    <rect x="67" y="67" width="46" height="46" rx="3"/>
    <path d="M74 76h32v28H74z M91 76v28 M74 92h17 M98 76v28"/>
  </svg>`;
}
