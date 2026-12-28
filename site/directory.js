import {esc, icon, matches, prefs} from './ui.js?v=41';

// 与路由共用栏目名，子栏目也能从这里直达。帮助词只参与本机检索。
const aliases={
  digest:'简报 摘要 今日解读', pulse:'信息差 多源对照', news:'分类资讯 信息源', hot:'热门 趋势',
  daily:'每日榜单 总榜', weekly:'每周', monthly:'每月', threads:'事件追踪',
  globe:'地图 国家', annals:'历史上的今天', changes:'最近变化', timeline:'时间线',
  airank:'AI 模型榜单 排行',trends:'AI 版本对比 走势 排名 历史 能力 价格 变化 趋势 历年原榜 半年 全年 Arena SWE-bench',benchmarks:'各平台评测 原榜',papers:'期刊 论文 DOI 自然 学科', models:'AI 对比 价格', perks:'优惠 免费 额度 学生 API',
  careers:'薪酬 工资 职业榜 工时 时薪 性价比 通勤 工作时间 就业 晋升 稳定 福利 公务员 职位',income:'赚钱榜 收入 在校生 兼职 副业 实习 勤工 私人计划',
  learn:'学习 知识 问答 小测 题库 复习 每日一题 错题 课程', anime:'动画 动漫 番剧 番组 放送 追番 口碑榜 评分 Bangumi AniList MyAnimeList',
  github:'开源 发现', steam:'Steam 游戏 特惠', weather:'城市 气温',
  desk:'我的', library:'收藏 笔记 阅读', follow:'关键词', subscriptions:'RSS 订阅',
  status:'数据 来源 健康', community:'开源 反馈',
};

export function findSections(groups,query) {
  return groups.map(([title,glyph,entries])=>[title,glyph,
    Object.entries(entries).filter(([id,name])=>matches(query,name,id,title,aliases[id]))])
    .filter(([, ,links])=>links.length);
}

// 在不同字号、字体、窗口宽度下都给当前栏目和「全部」留出位置。
export function visibleSections(width, widths, active, gap) {
  const keep=new Set([active]);
  let room=width-(widths[active]||0)-gap;
  for (let i=0;i<widths.length;i++) {
    if (i===active) continue;
    if (room<widths[i]+gap) break;
    room-=widths[i]+gap;
    keep.add(i);
  }
  return keep;
}

function validPins(sections,pins) {
  const valid=new Set(sections.slice(1).map(([id])=>id));
  return [...new Set(pins)].filter(id=>valid.has(id)).slice(0,2);
}

export function pinnedOrder(sections,pins) {
  const first=validPins(sections,pins);
  return [sections[0][0], ...first,...sections.slice(1).map(([id])=>id).filter(id=>!first.includes(id))];
}

export function initDirectory({sections,boards,research,personal,tools,modelViews,state}) {
  const nav=document.querySelector('#nav'), button=document.querySelector('#allSections');
  const dialog=document.querySelector('#directory'), input=document.querySelector('#findSection');
  const list=document.querySelector('#dirList');
  const groups=[
    ['今日与榜单','calendar',{digest:'今日解读',news:'分类新闻',papers:'Nature 论文',hot:'全网热搜',...boards}],
    ['探索信息差','globe',research],
    ['AI 与学习','sparkle',{...modelViews,perks:'AI 福利',learn:'计算机通识'}],
    ['职业与收入','list',{careers:'职业榜',income:'赚钱榜'}],
    ['发现','grid',{anime:'新番时间线',github:tools.github,plugins:tools.plugins,weather:tools.weather,steam:tools.steam}],
    ['我的','bookmark',personal],
  ];
  const editor=document.querySelector('#dirPins'), toggle=document.querySelector('#editSections');
  let pins=validPins(sections,prefs.list('nav-pins'));
  const byId=new Map(sections.map(([id,label])=>{
    const link=document.createElement('a');
    link.href='#'+id;
    const text=document.createElement('span');
    text.textContent=label;
    link.append(text);
    return [id,link];
  }));
  let links, active;
  function reorder() {
    links=pinnedOrder(sections,pins).map(id=>byId.get(id));
    for (const link of links) nav.insertBefore(link,button);
    active=Math.max(0,links.findIndex(link=>link.hasAttribute('aria-current')));
  }
  reorder();
  let lastLayout='';
  function resize() {
    const room=nav.getBoundingClientRect().width-button.getBoundingClientRect().width;
    const gap=parseFloat(getComputedStyle(nav).columnGap)||12;
    const layout=[room,gap,getComputedStyle(links[active]).fontSize].join('/');
    if (layout===lastLayout) return;
    lastLayout=layout;
    const focused=links.indexOf(document.activeElement);
    for (const link of links) if (link.hidden) link.hidden=false;
    const widths=links.map(link=>link.firstElementChild.getBoundingClientRect().width);
    const keep=visibleSections(room,widths,active,gap);
    links.forEach((link,i)=>{if (!keep.has(i)) link.hidden=true;});
    if (focused>=0 && !keep.has(focused)) button.focus({preventScroll:true});
  }
  function refresh() {
    lastLayout='';
    resize();
  }
  // 视口改变时直接排版。字体加载、侧栏和其他局部尺寸变化仍由观察器处理。
  window.addEventListener('resize',resize);
  const observer=new ResizeObserver(resize);
  observer.observe(nav);
  observer.observe(button);
  document.fonts?.ready.then(refresh);
  function setActive(section) {
    active=Math.max(0,links.indexOf(byId.get(section)));
    links.forEach((link,i)=>{
      if (i===active) link.setAttribute('aria-current','page');
      else link.removeAttribute('aria-current');
    });
    refresh();
    if (dialog.open) draw();
  }

  function draw() {
    const results=findSections(groups,input.value);
    list.innerHTML=results.map(([title,glyph,entries])=>
      `<section><h3>${icon(glyph,16)}${esc(title)}</h3><div>${entries.map(([id,name])=>
        `<a href="#${id}" ${id===state.view?'aria-current="page"':''}>${esc(name)}</a>`).join('')}</div></section>`
    ).join('') || '<p class="note" role="status">没有匹配的栏目，换个关键词试试。</p>';
    list.scrollTop=0;
  }
  const choices=editor.querySelector('div'), status=editor.querySelector('[role=status]');
  choices.innerHTML=sections.slice(1).map(([id,label])=>
    `<button data-pin="${id}">${esc(label)}</button>`).join('');
  let saved=true;
  function updatePins() {
    for (const item of choices.children) item.setAttribute('aria-pressed',String(pins.includes(item.dataset.pin)));
    const names=pins.map(id=>byId.get(id).textContent);
    status.textContent=(names.length?'已置顶 '+names.join('、'):'沿用默认顺序')+(saved?' · 本浏览器生效':' · 浏览器无法保存，仅本次有效');
  }
  choices.onclick=e=>{
    const id=e.target.closest('button')?.dataset.pin;
    if (!id) return;
    if (pins.includes(id)) pins=pins.filter(key=>key!==id);
    else if (pins.length<2) pins.push(id);
    else {status.textContent='已置顶两个栏目，请先取消一个。';return;}
    saved=prefs.set('nav-pins',JSON.stringify(pins));
    updatePins();
    reorder();
    refresh();
  };
  function editing(on) {
    toggle.textContent=on?'完成':'自定导航';
    toggle.setAttribute('aria-pressed',String(on));
    editor.hidden=!on;
    input.parentElement.hidden=list.hidden=on;
    if (on) updatePins();
  }
  toggle.onclick=()=>editing(editor.hidden);
  function open(keyboard=false) {
    editing(false);
    input.value='';
    draw();
    dialog.showModal();
    button.setAttribute('aria-expanded','true');
    if (keyboard || matchMedia('(pointer:fine)').matches) input.focus();
  }
  button.onclick=()=>open();
  dialog.querySelector('[data-icon=close]').onclick=()=>dialog.close();
  dialog.onclose=()=>button.setAttribute('aria-expanded','false');
  dialog.addEventListener('click',e=>{
    if(e.target.closest('a') && !e.ctrlKey && !e.metaKey && !e.shiftKey) dialog.close();
    if(e.target!==dialog) return;
    const r=dialog.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom) dialog.close();
  });
  input.oninput=draw;
  input.addEventListener('keydown',e=>{
    if (e.isComposing) return;
    if (e.key==='Enter') {
      // 关闭对话框会把焦点还给入口。拦截回车默认行为，避免在同一次按键中重新打开。
      e.preventDefault();
      if (input.value.trim()) list.querySelector('a')?.click();
    }
    if (e.key==='ArrowDown') {e.preventDefault();list.querySelector('a')?.focus();}
  });
  document.addEventListener('keydown',e=>{
    if (!(e.ctrlKey||e.metaKey) || e.altKey || e.shiftKey || e.key.toLowerCase()!=='k' ||
        e.isComposing || document.querySelector('dialog[open]') ||
        e.target.closest('input,textarea,select,[contenteditable]')) return;
    e.preventDefault();
    open(true);
  });
  return {setActive};
}
