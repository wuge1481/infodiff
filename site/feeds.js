import {natureRecord,natureSources,natureJournals} from './nature.js?v=40';
import { icon, esc, external, chip, matches, stamp, timeAgo } from './ui.js?v=40';

function weatherIcon(code) {
  const sun = code <= 2;
  const cloudy = code !== 0;
  const rain = code >= 51;
  return `<svg class="weather-icon" aria-hidden="true" width="45" height="40" viewBox="0 0 48 42">
    ${sun?`<g transform="translate(${cloudy?'28 14':'24 21'})">
      <circle r="9" fill="#ffbb38"/>
      <path d="M0-14v2M0 14v-2M14 0h-2M-14 0h2M10 10l-1.6-1.6M-10-10l1.6 1.6M10-10 8.4-8.4M-10 10l1.6-1.6" stroke="#f6ac22" stroke-width="2.5" stroke-linecap="round"/></g>`:''}
    ${cloudy?`<g transform="translate(${sun?'-3 4':'2 0'})">
      <path d="M12 30C1 30 2 17 10 17 12 5 30 6 31 17 40 16 42 30 33 30Z" fill="${rain?'#8cabe1':'#b0c6ef'}"/>
      <path d="M10 30C2 29 4 18 12 18 16 11 26 16 25 22 31 20 33 30 26 30Z" fill="#d2e2fc"/>
      ${rain?'<path d="m14 34-2 4m10-4-2 4m10-4-2 4" stroke="#5e91ef" stroke-width="3" stroke-linecap="round"/>':''}</g>`:''}
  </svg>`;
}
function cityRow(c) {
  const now = c.current, day = c.daily?.[0];
  return `<div class="city">${now ? weatherIcon(now.code):''}
    <div><b>${esc(c.name)}</b><small>${esc(now?.text||'暂无数据')}${c.stale?' · 旧数据':''}</small></div>
    ${now ? `<strong>${esc(now.temp)}°</strong>`:''}
    ${day?`<small>${esc(day.tmin)}° / ${esc(day.tmax)}°</small>`:''}</div>`;
}
function credit(it){
  const license=String(it.license||'').match(/^CC BY-SA (2\.5|3\.0|4\.0)$/);
  const by=it.author&&it.authorUrl?external(it.authorUrl,esc(it.author)):'';
  const rights=license?external('https://creativecommons.org/licenses/by-sa/'+license[1]+'/',esc(license[0])):'';
  const hn=it.discussion?external(it.discussion,'HN 讨论 ↗'):'';
  const parts=[by,rights,esc(it.community),hn].filter(Boolean);
  return parts.length?'<span class="post-author">'+parts.join(' · ')+'</span>':'';
}
function hotRows(items, compact=false) {
  return `<ol class="hot-list${compact?' compact':''}">${items.map(it=>
    `<li><i>${esc(it.rank)}</i>${external(it.url,`${esc(it.titleZh || it.title)}
      ${!compact && it.titleZh && it.titleZh!==it.title?`<small>机翻 · ${esc(it.title)}</small>`:''}`)}
      ${!compact?credit(it):''}
      ${!compact&&it.hot?`<small>${esc(it.hot)}</small>`:''}
    </li>`).join('')}</ol>`;
}
function sideRail(state) {
  const {weather,hot} = state.data;
  const tabs = hot?.platforms.filter(p=>p.items.length).slice(0,4) || [];
  const p = tabs.find(p=>p.id===state.peek)||tabs[0];
  return `${weather?.cities.length ? `<section class="panel widget">
    <a href="#weather" class="rail-head">${icon('cloud',20)}城市天气 ${icon('right',17)}</a>
    ${weather.cities.map(cityRow).join('')}</section>`:''}
    ${p ? `<section class="panel widget">
      <a href="#hot" class="rail-head hot-head">${icon('flame',20)}热搜快览 ${icon('right',17)}</a>
      <div class="segments">${tabs.map(t=>chip('peek',t.id,t.name.replace(/热搜|热榜|热点/g,''),t===p)).join('')}</div>
      ${p.stale ? '<small class="warn">沿用旧数据</small>':''}
      ${hotRows(p.items.slice(0,8),true)}
      <a href="#hot/${esc(p.id)}" class="more">查看${esc(p.name)}</a></section>`:''}`;
}
function renderWeather(data,state,empty) {
  const cities = data.cities.filter(c=>matches(state.query,c.name,c.current?.text,c.daily?.map(d=>d.text)));
  return `<h1>天气预报</h1><p class="note">${esc(stamp(data.updatedAt))} 更新 · 北京时间 · 公共参考城市，不读取定位　${external('https://www.weather.com.cn/','查询其他城市 ↗','more')}</p>
    <div class="weather-grid">${cities.map(c=>`<section class="panel forecast">
      ${cityRow(c)}
      ${c.current?`<p>体感 ${esc(c.current.apparent)}°　湿度 ${esc(c.current.humidity)}%　风速 ${esc(c.current.wind)} km/h</p>`:''}
      ${(c.daily||[]).slice(0,7).map(d=>`<div class="day">
        <span>${esc(d.date?.slice(5))}</span>${weatherIcon(d.code)}<span>${esc(d.text)}</span>
        <small title="降水概率">${d.precipProb==null?'':esc(d.precipProb)+'%'}</small>
        <b>${esc(d.tmin)}° / ${esc(d.tmax)}°</b></div>`).join('')}</section>`).join('')||empty()}</div>`;
}

// 将平台按用途放进同一个入口，保留小屏快捷键和直达链接。
const sections=[
  ['科技与开发','v2ex kr36 kr36-24h juejin huxiu dgtle geekpark ithome csdn cnblogs hellogithub github producthunt hn hf-papers hf-models stackoverflow lemmy-tech lobsters devto'],
  ['新闻与知识','toutiao tencent netease thepaper guokr zhihu-daily earthquake physics wiki-zh wiki-en'],
  ['文娱与游戏','bilibili hupu douban-movie acfun dongqiudi taptap bangumi-anime'],
  ['社交与趋势','weibo baidu zhihu douyin kuaishou tieba douban-group reddit gtrends']
];
function sourceState(p) {
  return !p.items.length?'暂无数据':p.stale?'沿用旧数据':p.alternate?'备用来源':'';
}
function platformPicker(platforms,current,state) {
  const open=state.expansions.has('platforms');
  const groups=sections.map(([title,ids])=>[title,platforms.filter(p=>ids.split(' ').includes(p.id))]);
  const other=platforms.filter(p=>!groups.some(([,rows])=>rows.includes(p)));
  if(other.length) groups.push(['其他平台',other]);
  const choice=p=>chip('platform',p.id,p.name+(!p.items.length?' · 空':p.stale?' · 旧':p.alternate?' · 备用':''),p===current);
  const quick=platforms.filter((p,i)=>i<6 || p===current);
  const button=platforms.length>6?`<button class="chip more-platforms" data-more="platforms" aria-expanded="${open}">${open?'收起平台':'全部平台 '+platforms.length}${icon('down',14)}</button>`:'';
  const section=([title,rows])=>`<div><h3>${title} <small>${rows.length}</small></h3><div class="chips">${rows.map(choice).join('')}</div></div>`;
  return `<div class="chips">${open?'':quick.map(choice).join('')}${button}</div>
    ${open?`<div class="panel platform-map">${groups.filter(([,rows])=>rows.length).map(section).join('')}</div>`:''}`;
}
function renderHot(data,state,empty) {
  const platforms=data.platforms;
  const current=platforms.find(p=>p.id===state.platform)||platforms.find(p=>p.items.length)||platforms[0];
  const list=state.query?platforms:current?[current]:[];
  const groups=list.map(p=>{
    const rows=p.items.filter(it=>matches(state.query,it.title,it.titleZh,p.name,it.author,it.community));
    if(!rows.length&&state.query&&!matches(state.query,p.name)) return '';
    const status=sourceState(p);
    const cache=p.stale&&p.items.length&&p.updatedAt?' · '+stamp(p.updatedAt):'';
    const note=p.items.length?p.description:p.error||'平台暂未返回可用内容';
    return `<section class="panel block platform-block"><h2>${esc(p.name)}
      ${status?`<small class="warn">${status}${esc(cache)}</small>`:''}
      ${p.url?external(p.url,'查看来源 ↗','source-link'):''}</h2>
      ${note?`<p class="source-note">${esc(note)}</p>`:''}
      ${p.id==='reddit'&&p.alternate?'<p class="source-note">也可直接看 <a href="#hot/lemmy-tech">科技社区</a> · <a href="#hot/physics">物理热问</a> · '+external('https://www.reddit.com/r/technology+worldnews+science/','Reddit 原站 ↗')+'</p>':''}
      ${rows.length?hotRows(rows):empty('本轮没有可展示的条目，可以选择其他平台。')}</section>`;
  }).join('');
  const available=platforms.filter(p=>p.items.length).length;
  const old=platforms.filter(p=>p.items.length&&p.stale).length;
  const alternatives=platforms.filter(p=>p.alternate&&!p.stale).length;
  const summary=[available+'/'+platforms.length+' 个平台有内容',old&&old+' 个沿用旧榜',alternatives&&alternatives+' 个使用备用来源'].filter(Boolean).join(' · ');
  return `<h1>全平台热搜</h1>
    <p class="note">${state.query?'正在搜索所有平台':summary}　${esc(stamp(data.updatedAt))} 更新</p>
    ${state.query?'':platformPicker(platforms,current,state)}
    ${groups||empty()}
    <details class="panel block" id="sourceStatus"><summary>来源与翻译状态 ${icon('down')}</summary>
      <div class="status-grid">${platforms.map(p=>`<a href="#hot/${esc(p.id)}">${esc(p.name)}　${p.items.length?p.items.length+' 条 ':''}${sourceState(p)}</a>`).join('')}</div>
      <p class="note" role="status"></p>
    </details>`;
}

// 只过滤状态卡片，不更改正文的学科、已读或来源筛选。
export function initNewsReport(main) {
  function apply(report) {
    const query=report.querySelector('[data-find-feed]').value.trim();
    const scope=report.querySelector('[data-feed-scope][aria-pressed=true]').dataset.feedScope;
    const box=report.querySelector('.feed-status');
    let visible=0;
    for (const row of box.children) {
      const url=row.querySelector('.feed-home')?.getAttribute('href')||'';
      row.hidden=(scope!=='all'&&scope!==row.dataset.feedState)||!matches(query,row.textContent,url);
      if(!row.hidden) visible++;
    }
    box.scrollTop=0;
    report.querySelector('[data-feed-result]').textContent=visible?'显示 '+visible+' 项':'没有匹配的来源，请更换关键词或筛选项';
  }
  main.addEventListener('input',e=>{
    if(e.target.matches('[data-find-feed]')) apply(e.target.closest('.feed-report'));
  });
  main.addEventListener('click',e=>{
    const target=e.target.closest('[data-feed-scope]');
    if (!target) return;
    const report=target.closest('.feed-report');
    for (const btn of report.querySelectorAll('[data-feed-scope]')) btn.setAttribute('aria-pressed',String(btn===target));
    apply(report);
  });
}

const feedState=f=>!f.count?'empty':f.backup?'alternate':'direct';
const newsLink=f=>'#news/'+encodeURIComponent(f.name);
const natureCoverage=f=>{
  const group=natureSources[f.name];
  if(!group?.codes || !f.count || !/^(Crossref|Europe PMC) /.test(f.via)) return '';
  const titles=group.codes.map(code=>natureJournals[code].title);
  const label=(titles.length===1?'期刊':'选刊范围')+' · '+esc(titles.join('、'));
  const key=group.key||'journals/'+group.codes[0];
  const link='<a class="paper-shelf" href="#papers/'+key+'">浏览论文 ↗</a>';
  return titles.length===1?'<p class="feed-publications">'+label+' '+link+'</p>':
    '<div class="paper-scope"><details><summary>'+titles.length+' 本选刊 '+icon('down',14)+'</summary><p class="feed-publications">'+label+'</p></details>'+link+'</div>';
};

// 收藏的地址仍可沿用。切换了发布者或内容类型时，先说明再由读者选择。
const mdnChannels=['WebKit 官方博客','Smashing Magazine','MDN 博客','MDN 开发者说明','MDN 兼容性数据'];
const gameChannels=['VG247','AUTOMATON 游戏新闻','RPG Site 游戏新闻','VGC 游戏报道'];
function relatedChannel(reports,selected) {
  if (!selected) return;
  const original=reports.find(f=>f.kept&&f.backup&&f.error?.startsWith(selected+' · '));
  if (original) return {channel:original,reason:original.error};
  const group=[mdnChannels,gameChannels].find(names=>names.includes(selected));
  const channel=group&&reports.find(f=>f.kept&&group.includes(f.name));
  if (channel) {
    const replaced=selected==='MDN 博客'||selected==='VG247';
    return {channel,reason:'「'+selected+'」'+(replaced?'已停止收录，以下是替代来源':'本轮未选入')};
  }
}

function sourceCard(f) {
  const status=feedState(f);
  const label=status==='empty'?'无数据':status==='alternate'?'备用渠道':'正常';
  const link=f.kept?`<a class="feed-open" href="${esc(newsLink(f))}">看 ${esc(f.kept)} 条 ${icon('right',14)}</a>`:'';
  const stats=f.count?`近 30 天 ${esc(f.count)} 条 · 选入 ${esc(f.kept||0)} 条`:'本轮未取得内容';
  const former=f.name!=='VG247' && gameChannels.includes(f.name)?'VG247':mdnChannels.includes(f.name)&&f.name!=='MDN 博客'?'MDN 博客':'';
  const reasons=[f.error&&'首选入口 · '+f.error,f.backupError&&(f.count?'此前的备用入口 · ':'备用入口 · ')+f.backupError].filter(Boolean);
  return `<div class="feed-entry" data-feed-state="${status}">
    <div>${external(f.url,esc(f.name)+' ↗','feed-home')}<b>${label}</b></div>
    <p>${esc(f.via)} · ${stats}</p>
    ${natureCoverage(f)}
    ${former?'<p class="source-note">接替原「'+former+'」栏目</p>':''}
    ${reasons.length?`<p class="feed-notice">${esc(reasons.join(' / '))}</p>`:''}
    ${link}</div>`;
}

function newsSources(subs,selected,limit) {
  const sources=subs.flatMap(s=>s.sources||[]);
  if(!sources.length) return '';
  const active=sources.filter(f=>f.count).length;
  const switched=sources.filter(f=>feedState(f)==='alternate').length;
  const counts=new Map();
  for(const item of subs.flatMap(s=>s.items)) counts.set(item.source,(counts.get(item.source)||0)+1);
  const options=Array.from(counts,([name,n])=>`<option value="${esc(name)}"${selected===name?' selected':''}>${esc(name)} · ${n}</option>`);
  if(selected&&!counts.has(selected)) options.unshift('<option selected value="'+esc(selected)+'">'+esc(selected)+' · 本轮未选入</option>');
  const order={empty:0,alternate:1,direct:2};
  const reports=sources.slice().sort((a,b)=>order[feedState(a)]-order[feedState(b)]);
  const scopes=[['all','全部',sources.length],['alternate','备用',switched],['empty','无数据',sources.length-active]];
  const selectedFeed=sources.find(f=>f.name===selected);
  // 旧分享地址只提示替代入口，不把另一家媒体的文章挂在旧署名下。
  const suggestion=selected&&!counts.has(selected)&&relatedChannel(reports,selected);
  return `<div class="source-tools"><label>新闻来源<select data-news-source aria-label="筛选新闻来源"><option value="">全部来源</option>${options.join('')}</select></label>
    <details class="feed-report"><summary>${active}/${sources.length} 个来源有内容${switched?' · '+switched+' 路备用':''} · 查看状态 ${icon('down',15)}</summary>
    <p class="source-note">统计本轮近 30 天内的可用条目。${Number.isInteger(limit)&&limit>0?'每个子类最多选入 '+limit+' 条，':''}同一来源在每个子类最多入选 4 条。未注明日期的原站条目也可入选。</p>
    ${sources.some(f=>f.name?.startsWith('X · '))?'<p class="source-note">X 条目由 Google 新闻按关键词收录，可能只是提及相关机构或个人。请打开原文核对作者。</p>':''}
    ${sources.some(f=>f.name==='新智元')?'<p class="source-note">中文 AI 报道现由新智元等来源提供。机器之心的旧订阅已停止公开返回文章，可前往 '+external('https://www.jiqizhixin.com/','机器之心原站 ↗')+' 阅读。</p>':''}
    <div class="feed-search"><input type="search" data-find-feed maxlength="80" placeholder="查来源、期刊、域名或错误原因" aria-label="搜索来源状态" autocomplete="off">
      <div role="group" aria-label="按抓取状态筛选">${scopes.map(([id,label,n])=>`<button data-feed-scope="${id}" aria-pressed="${id==='all'}">${label} ${n}</button>`).join('')}</div>
      <small role="status" data-feed-result>显示 ${reports.length} 项</small>
    </div>
    <div class="feed-status">${reports.map(sourceCard).join('')}</div></details></div>
    ${selectedFeed&&natureSources[selectedFeed.name]?.codes?.length>1?natureCoverage(selectedFeed):''}
    ${selectedFeed?.backup?`<p class="feed-channel">本轮来源为「${esc(selectedFeed.name)}」 · ${esc(selectedFeed.via)}${selectedFeed.error?`。首选入口 · ${esc(selectedFeed.error)}`:''}</p>`:''}
    ${suggestion?`<p class="feed-channel">${esc(suggestion.reason)}。<a href="${esc(newsLink(suggestion.channel))}">改看「${esc(suggestion.channel.name)}」 ↗</a></p>`:''}`;
}

function sourceReference(it) {
  // 官方文章可能限制访客访问。保留原文入口，并给读者可核对的出版记录。
  const paper=natureRecord(it.url);
  if (paper && it.url===paper.url) {
    // 两个索引的登记时间可能相差数天，不能把已收录的论文一律交给另一家查询。
    const pmc=it.via?.startsWith('Europe PMC ');
    const oa=it.via==='OpenAlex 跨刊'&&/^https:\/\/openalex\.org\/W\d+$/.test(it.record);
    const record=oa?it.record:pmc
      ? 'https://www.ebi.ac.uk/europepmc/webservices/rest/search?query='+encodeURIComponent('DOI:"'+paper.doi+'"')+'&format=json&pageSize=1&resultType=core'
      : 'https://api.crossref.org/works/'+paper.doi;
    const date=it.publishedAt?.slice(0,10);
    const published=/^\d{4}-\d\d-\d\d$/.test(date)?'<time datetime="'+date+'">'+date+'</time>':'';
    return `<div class="paper-record">
      <div><strong>${esc(paper.journal.title)}</strong>${published}${it.stale?'<small>沿用上次记录</small>':''}</div>
      ${oa&&it.topic?'<small>主主题 · '+esc(it.topic)+'</small>':''}
      <div><span class="paper-doi">${esc(paper.doi)}</span>
        <button type="button" data-copy-doi="${esc(paper.doi)}">${icon('copy',14)}<span aria-live="polite">复制 DOI</span></button>
        ${external(record,oa?'OpenAlex 题录 ↗':pmc?'Europe PMC 题录 ↗':'Crossref 题录 ↗','paper-link')}</div>
    </div>`;
  }
  if (it.source==='MDN 开发者说明') {
    return '<p class="source-note">日期采用 Firefox 正式版发布日期。另见'+external('https://github.com/mdn/browser-compat-data/releases','MDN 兼容性数据 ↗','more')+'。</p>';
  }
  if (it.url?.startsWith('http://politics.people.com.cn/')) {
    return `<p class="source-note">原站提供 HTTP 链接。浏览器若拦截，可从${external('https://www.people.com.cn/','人民网首页 ↗','more')}查找。</p>`;
  }
  return '';
}

function article(it,state) {
  const title = String(it.titleZh || it.title || '');
  const summary = it.summaryZh || it.summary;
  // 部分 RSS 摘要只是将标题与媒体名间的分隔符换成空格。
  const duplicate = summary===title || summary===title.replace(/\s+-\s+(?=[^-]+$)/,' ');
  const fav = state.favs.has(it.url);
  const translated = Boolean(it.titleZh && it.titleZh!==it.title);
  const meta = translated ? `<small>机翻 · 点击右下「原文」核对原题</small>` : '';
  const origBlock = translated
    ? `<div class="orig-box" hidden><small>英文原文</small><b>${esc(it.title)}</b>${it.summary && it.summary!==it.title?`<p>${esc(it.summary)}</p>`:''}</div>`
    : '';
  return `<article class="news-item${state.read.has(it.url)?' read':''}" data-url="${esc(it.url)}">
    ${external(it.url,`<h3>${esc(title)}</h3>${meta}${summary&&!duplicate?`<p>${esc(summary)}</p>`:''}`,'news-link')}
    ${origBlock}
    ${sourceReference(it)}
    <div class="actions"><small>${esc(it.source)}${it.source?.startsWith('X · ')?' · 关键词匹配，作者未核验':''}${it.via?` · 经${esc(it.via)}`:''}　${esc(timeAgo(it.publishedAt))}</small>
      ${translated?'<button type="button" data-orig aria-pressed="false">原文</button>':''}
      <button data-later>${state.saved?.(it.url)?'已存':'稍后读'}</button>
      <button data-detail>${icon('sparkle',16)}详解</button>
      <button data-star aria-pressed="${fav}" aria-label="${fav?'取消收藏':'收藏'}">${icon('bookmark',17)}</button>
    </div></article>`;
}

function renderNews(data,state,empty) {
  const cats = data.categories;
  const cat = cats.find(c=>c.id===state.group);
  const subs = cat?.subs || [];
  const filter = [['all','全部'],['unread','未读'],['favs',`收藏 ${state.favs.size}`]];
  const group = [['all','全部学科'],...cats.map(c=>[c.id,c.name])];
  const shownFavs = new Set();
  const content = (cat?[cat]:cats).map(c=>c.subs.map(s=>{
    if (state.sub!=='all' && state.sub!==s.id) return '';
    const key = [c.id,s.id].join('/');
    const items = s.items.filter(it=>{
      if(state.newsSource && it.source!==state.newsSource) return false;
      if (state.filter==='unread' && state.read.has(it.url)) return false;
      if (state.filter==='favs' && (!state.favs.has(it.url) || shownFavs.has(it.url))) return false;
      const paper=state.query&&natureRecord(it.url);
      if (!matches(state.query,it.title,it.titleZh,it.summary,it.summaryZh,it.source,c.name,s.name,paper?.doi,paper?.journal?.title)) return false;
      // 同一报道可以属于多个学科。仅合并已通过当前筛选的收藏，仍可按任一学科找到。
      if (state.filter==='favs') shownFavs.add(it.url);
      return true;
    });
    if (!items.length) return '';
    const open = state.expansions.has(key) || state.query || state.newsSource;
    return `<section class="panel block">
      <h2>${esc(s.name)} <small>${items.length} 条 ${s.stale?' · 沿用旧数据'+(s.previousAt?' '+stamp(s.previousAt):''):''}</small></h2>
      ${(open?items:items.slice(0,5)).map(it=>article(it,state)).join('')}
      ${!state.query && !state.newsSource && items.length>5?`<button class="more" data-more="${esc(key)}">${open?'收起':`展开剩余 ${items.length-5} 条`}</button>`:''}</section>`;
  }).join('')).join('');
  return `<h1>分类新闻</h1>
    <div class="filters">
      <div class="chips">${group.map(([v,t])=>chip('group',v,t,v===state.group)).join('')}</div>
      <div class="segments">${filter.map(([v,t])=>chip('filter',v,t,v===state.filter)).join('')}</div>
    </div>
    ${cat?`<div class="chips">${chip('sub','all','全部分类',state.sub==='all')}${subs.map(s=>chip('sub',s.id,s.name,state.sub===s.id)).join('')}</div>`:''}
    ${newsSources((cat?[cat]:cats).flatMap(c=>c.subs).filter(s=>state.sub==='all'||state.sub===s.id),state.newsSource,data.perSubMax)}
    ${content || empty(state.filter==='favs'&&!state.query?'当前新闻中没有符合条件的收藏。':'')}`;
}

export { article, renderNews, renderHot, renderWeather, sideRail };
