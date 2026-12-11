// 每日信息差看板 · 前端逻辑
(() => {
  const $ = (s) => document.querySelector(s);
  const main = $("#main");
  const navEl = $("#nav");
  const updatedAtEl = $("#updatedAt");
  const searchEl = $("#search");
  const themeBtn = $("#themeBtn");

  const state = {
    view: "digest",
    categoryId: "all",
    subId: "all",
    platformId: null,
    search: "",
    newsFilter: "all",
    digestCat: "all",
    histView: "",
    histDate: "",
    histData: null,
    histDates: [],
    refreshMin: 0,
    data: null,
    favs: new Set(JSON.parse(localStorage.getItem("infodiff-favs") || "[]")),
    read: new Set(JSON.parse(localStorage.getItem("infodiff-read") || "[]")),
    expanded: new Set(),
  };
  const saveFavs = () => localStorage.setItem("infodiff-favs", JSON.stringify([...state.favs]));
  const saveRead = () => localStorage.setItem("infodiff-read", JSON.stringify([...state.read]));
  const isFav = (u) => state.favs.has(u);
  const isRead = (u) => state.read.has(u);

  // ---------- 工具 ----------
  const esc = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function timeAgo(iso) {
    if (!iso) return "";
    const t = new Date(iso);
    if (isNaN(t)) return "";
    const diff = (Date.now() - t.getTime()) / 1000;
    if (diff < 0) return "刚刚";
    if (diff < 3600) return `${Math.max(1, Math.floor(diff / 60))} 分钟前`;
    if (diff < 86400) return `${Math.floor(diff / 3600)} 小时前`;
    if (diff < 172800) return "昨天";
    if (diff < 604800) return `${Math.floor(diff / 86400)} 天前`;
    return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
  }

  function matchesSearch(it) {
    const q = state.search.trim().toLowerCase();
    if (!q) return true;
    const hay = [it.title, it.titleZh, it.summary, it.source]
      .filter(Boolean).join(" ").toLowerCase();
    return hay.includes(q);
  }

  // ---------- 渲染: 新闻 ----------
  function itemCard(it) {
    const mt = it.machineTranslated && it.titleZh;
    const mainTitle = mt ? it.titleZh : it.title;
    const orig = mt && it.title !== it.titleZh ? it.title : null;
    const sum = it.summaryZh || it.summary;
    const fav = isFav(it.url);
    const read = isRead(it.url);
    return `
      <a class="card ${read ? "read" : ""}" href="${esc(it.url)}" target="_blank" rel="noopener noreferrer" data-url="${esc(it.url)}">
        <div class="card-title">
          <span class="zh">${esc(mainTitle)}</span>
          ${mt ? '<span class="mt-badge">机翻</span>' : ""}
          ${orig ? `<span class="orig">${esc(orig)}</span>` : ""}
        </div>
        ${sum ? `<p class="card-summary">${esc(sum)}</p>` : ""}
        <div class="card-meta">
          <span class="source-tag">${esc(it.source || "来源")}</span>
          <span>${timeAgo(it.publishedAt)}</span>
          <button class="detail-btn" data-detail="${esc(it.id || it.url)}" title="AI 详解">✨ 详解</button>
          <button class="star-btn ${fav ? "on" : ""}" data-star="${esc(it.url)}" title="${fav ? "取消收藏" : "收藏"}">${fav ? "★" : "☆"}</button>
          <span class="arrow">↗</span>
        </div>
      </a>`;
  }

  const COLLAPSE = 5;
  function subBlock(sub, key) {
    let items = sub.items.filter(matchesSearch);
    if (state.newsFilter === "unread") items = items.filter((it) => !isRead(it.url));
    if (state.newsFilter === "favs") items = items.filter((it) => isFav(it.url));
    if (!items.length && state.search) return "";
    const expanded = state.expanded.has(key);
    const shown = expanded ? items : items.slice(0, COLLAPSE);
    const moreBtn = items.length > COLLAPSE
      ? `<button class="expand-btn" data-expand="${esc(key)}">${expanded ? "收起 ▲" : `展开全部 ${items.length} 条 ▼`}</button>` : "";
    return `
      <div class="sub-block">
        <div class="sub-title">
          ${esc(sub.name)}
          <span class="count">${items.length} 条</span>
          ${sub.stale ? '<span class="stale-badge">沿用旧数据</span>' : ""}
        </div>
        ${shown.length ? shown.map(itemCard).join("") : '<div class="empty">暂无数据</div>'}
        ${moreBtn}
      </div>`;
  }

  function categorySection(cat) {
    return `
      <section class="section" data-cat="${esc(cat.id)}">
        <div class="section-head">
          <span class="icon">${cat.icon}</span> ${esc(cat.name)}
        </div>
        ${cat.subs.map((s) => subBlock(s, cat.id + "/" + s.id)).join("")}
      </section>`;
  }

  function filterChips() {
    return ["all", "unread", "favs"].map((f) => {
      const label = { all: "全部", unread: "未读", favs: "⭐ 收藏" }[f];
      const cnt = f === "favs" ? state.favs.size : "";
      return `<span class="chip ${state.newsFilter === f ? "active" : ""}" data-filter="${f}">${label}${cnt ? ` ${cnt}` : ""}</span>`;
    }).join("");
  }

  function renderNews() {
    const cats = state.data.news.categories;
    if (state.categoryId === "all") {
      return `
        <div class="sub-chips">${filterChips()}</div>
        ${cats.map(categorySection).join("")}`;
    }
    const cat = cats.find((c) => c.id === state.categoryId);
    if (!cat) return '<div class="empty">板块不存在</div>';
    const chips = ["all", ...cat.subs.map((s) => s.id)]
      .map((id) => {
        const label = id === "all" ? "全部" : cat.subs.find((s) => s.id === id).name;
        return `<span class="chip ${state.subId === id ? "active" : ""}" data-sub="${esc(id)}">${esc(label)}</span>`;
      }).join("");
    const subs = state.subId === "all" ? cat.subs : cat.subs.filter((s) => s.id === state.subId);
    return `
      <section class="section">
        <div class="section-head">
          <span class="icon">${cat.icon}</span> ${esc(cat.name)}
        </div>
        <div class="sub-chips">${filterChips()}</div>
        <div class="sub-chips">${chips}</div>
        ${subs.map((s) => subBlock(s, cat.id + "/" + s.id)).join("")}
      </section>`;
  }

  // ---------- 渲染: 天气 ----------
  function weatherCard(c) {
    if (!c.current) {
      return `<div class="weather-card"><div class="empty">${esc(c.name)} 暂无数据</div></div>`;
    }
    const days = (c.daily || []).slice(0, 7).map((d) => `
      <div class="wday" title="${esc(d.text)}">
        <span class="d-ico">${d.icon}</span>
        <div>${esc(String(d.date).slice(5))}</div>
        <div class="d-hi">${d.tmax}°</div>
        <div class="d-lo">${d.tmin}°</div>
      </div>`).join("");
    return `
      <div class="weather-card">
        <div class="weather-top">
          <div class="weather-now">
            <span class="weather-icon">${c.current.icon}</span>
            <div>
              <div class="weather-temp">${c.current.temp}°</div>
              <div class="weather-desc">${esc(c.current.text)}</div>
            </div>
          </div>
          <div class="weather-detail">
            <div>体感 ${c.current.apparent}°</div>
            <div>湿度 ${c.current.humidity}%</div>
            <div>风 ${c.current.wind} km/h</div>
          </div>
        </div>
        <div class="weather-days">${days}</div>
        ${c.stale ? '<div class="stale-badge" style="margin-top:10px">沿用旧数据</div>' : ""}
      </div>`;
  }

  function renderWeather() {
    return `
      <section class="section">
        <div class="section-head"><span class="icon">🌦️</span> 天气预报</div>
        <div class="weather-grid">${state.data.weather.cities.map(weatherCard).join("")}</div>
      </section>`;
  }

  // ---------- 渲染: 热搜 ----------
  function hotItem(it) {
    const mt = it.machineTranslated && it.titleZh;
    const mainTitle = mt ? it.titleZh : it.title;
    const orig = mt && it.title !== it.titleZh ? it.title : null;
    return `
      <li class="hot-item">
        <span class="hot-rank ${it.rank <= 3 ? "top" : ""}">${it.rank}</span>
        <div class="hot-title">
          <a href="${esc(it.url)}" target="_blank" rel="noopener noreferrer">
            <span class="zh">${esc(mainTitle)}</span>
            ${orig ? `<span class="orig">${esc(orig)}</span>` : ""}
          </a>
        </div>
        ${mt ? '<span class="mt-badge">机翻</span>' : ""}
        ${it.hot ? `<span class="hot-val">${esc(it.hot)}</span>` : ""}
      </li>`;
  }

  // ---------- 来源状态 ----------
  function sourceStatusHtml() {
    const rows = [];
    for (const p of state.data.hot.platforms) {
      let st = "✅", note = `${p.items.length} 条`;
      if (!p.items.length) { st = "❌"; note = "失败"; }
      else if (p.stale) { st = "⚠️"; note = `沿用旧数据 · ${p.items.length} 条`; }
      rows.push(`<div class="src-row">${st} ${esc(p.name)} <span>${note}</span></div>`);
    }
    let staleSubs = 0;
    for (const c of state.data.news.categories) for (const s of c.subs) if (s.stale) staleSubs++;
    const unt = state.data.meta.translation?.untranslated ?? 0;
    return `
      <details class="src-status">
        <summary>📡 来源状态 · 翻译情况</summary>
        <div class="src-grid">${rows.join("")}</div>
        <div class="src-note">翻译: ${unt === 0 ? "全部完成 ✅" : `${unt} 条未翻译(显示原文)⚠️`} · 新闻子类沿用旧数据 ${staleSubs} 个 · 数据时间 ${esc((state.data.meta.updatedAt || "").replace("T", " ").slice(0, 16))}</div>
      </details>`;
  }

  function renderHot() {
    const plats = state.data.hot.platforms;
    const cur = state.platformId || plats[0]?.id;
    const tabs = plats.map((p) =>
      `<span class="chip ${cur === p.id ? "active" : ""}" data-plat="${esc(p.id)}">${esc(p.name)}${p.stale ? " ⚠️" : ""}</span>`).join("");
    const plat = plats.find((p) => p.id === cur);
    const items = plat ? plat.items.filter(matchesSearch) : [];
    const list = plat && plat.kind === "intl"
      ? `<p style="font-size:12px;color:var(--text-faint);margin:0 0 8px">国外热榜 · 标题已机翻, 可点进原文</p>` : "";
    return `
      <section class="section">
        <div class="section-head"><span class="icon">🔥</span> 全平台热搜</div>
        <div class="hot-tabs">${tabs}</div>
        <p class="digest-note" style="margin-top:0">热搜反映关注度, 不等同于事件重要性。</p>
        ${plat ? `<div class="panel">${list}<ul class="hot-list">${items.map(hotItem).join("") || '<li class="empty">暂无数据</li>'}</ul></div>`
              : '<div class="empty">暂无热搜数据</div>'}
        ${sourceStatusHtml()}
      </section>`;
  }

  // 依据来源渲染: 热搜词条若能找到同事件的真实报道, 附「原始报道」标注与链接
  function srcLinkHtml(s) {
    const orig = s.original
      ? `<a class="src-orig" href="${esc(s.original.url)}" target="_blank" rel="noopener noreferrer" title="原始报道: ${esc(s.original.title)}">🔗原始:${esc(s.original.source)}</a>`
      : "";
    return `<button class="src-link" data-evidence="${esc(s.url)}" title="${esc(s.title)}">${esc(s.source)}</button>${orig}`;
  }

  // ---------- 渲染: 今日解读 ----------
  function renderDigest() {
    const hist = state.histView === "digest" && state.histData ? state.histData : null;
    const d = hist || state.data.digest;
    const histBadge = hist ? `<span class="stale-badge">📼 历史 · ${esc(hist.date)}</span>` : "";
    if (!d || !d.items || !d.items.length) {
      if (hist) {
        return historyChips("digest") + `<section class="section">
          <div class="section-head"><span class="icon">🧠</span> 今日解读</div>
          <div class="empty">该日没有解读存档。</div>
        </section>`;
      }
      const top = [];
      for (const p of state.data.hot?.platforms || []) {
        for (const it of (p.items || []).slice(0, 2)) top.push({ title: it.titleZh || it.title, url: it.url, source: p.name });
        if (top.length >= 10) break;
      }
      const list = top.map((t) => `<a class="card" href="${esc(t.url)}" target="_blank" rel="noopener noreferrer"><div class="card-title"><span class="zh">${esc(t.title)}</span></div><div class="card-meta"><span class="source-tag">${esc(t.source)}</span></div></a>`).join("");
      return `<section class="section">
        <div class="section-head"><span class="icon">🧠</span> 今日解读</div>
        <div class="digest-summary">AI 解读暂不可用, 当前为<strong>基础摘要模式</strong>: 以下为今天真实来源的热门条目(标题与链接), 未做 AI 分析。</div>
        ${list}
        <p class="digest-note">配置 AI 服务(或联系管理员)后, 将自动生成完整解读。</p>
      </section>`;
    }
    const catOf = (it) => it.category || "其他";
    const cats = [...new Set(d.items.map(catOf))];
    const chips = ["all", ...cats].map((c) => {
      const label = c === "all" ? "全部" : c;
      const cnt = c === "all" ? d.items.length : d.items.filter((it) => catOf(it) === c).length;
      return `<span class="chip ${state.digestCat === c ? "active" : ""}" data-dcat="${esc(c)}">${esc(label)} ${cnt}</span>`;
    }).join("");
    const cardHtml = (it, i) => {
      const srcLine = it.insufficient
        ? `<div class="digest-row"><span class="dlabel">📎 依据</span><span class="stale-badge">现有材料不足, 需核验原文</span></div>`
        : (it.sources && it.sources.length
          ? `<div class="digest-row"><span class="dlabel">📎 依据</span><span class="src-links">${it.sources.map(srcLinkHtml).join(" · ")}</span></div>`
          : "");
      return `
      <div class="digest-card">
        <div class="digest-topic"><span class="digest-num">${i + 1}</span>${esc(it.topic)}<span class="dtag cat">${esc(catOf(it))}</span>${(it.tags || []).map((t) => `<span class="dtag">${esc(t)}</span>`).join("")}</div>
        <div class="digest-row"><span class="dlabel">📌 发生了什么</span>${esc(it.overview)}</div>
        <div class="digest-row"><span class="dlabel">💡 为什么重要</span>${esc(it.why)}</div>
        <div class="digest-row"><span class="dlabel">🔮 意味着什么</span>${esc(it.implication)}</div>
        ${it.next ? `<div class="digest-row"><span class="dlabel">🗓 接下来关注什么</span>${esc(it.next)}</div>` : ""}
        ${srcLine}
      </div>`;
    };
    const filtered = state.digestCat === "all" ? d.items : d.items.filter((it) => catOf(it) === state.digestCat);
    const core = filtered.slice(0, 6);
    const extra = filtered.slice(6);
    const items = core.map((it, i) => cardHtml(it, i)).join("");
    const extraHtml = extra.length
      ? `<details class="more-details"><summary>📚 更多话题 (${extra.length} 条) —— 点击展开</summary>${extra.map((it, j) => cardHtml(it, 6 + j)).join("")}</details>`
      : "";
    const staleBadge = d.stale ? `<span class="stale-badge">⚠️ 旧版简报 · ${timeAgo(d.updatedAt || d.date)}</span>` : "";
    return historyChips("digest") + `
      <section class="section">
        <div class="section-head"><span class="icon">🧠</span> 今日解读 <span class="ai-badge">AI 生成</span>${staleBadge}${histBadge}
          <button class="copy-btn" data-copy-digest title="复制简报,方便分享">📋 复制简报</button>
        </div>
        <div class="digest-summary">${esc(d.summary || "")}</div>
        <div class="sub-chips">${chips}</div>
        ${items}
        ${extraHtml}
        <p class="digest-note">解读基于当天热搜与新闻的标题/摘要由 AI 自动整理, 每条附依据链接; 未对原文全文做事实核验, 重要信息请点回原文核实。</p>
      </section>`;
  }

  // ---------- 渲染: 榜单(日榜/周榜/历史共用) ----------
  function boardHtml(d, opts) {
    if (!d || !d.items || !d.items.length) {
      return `<section class="section">
        <div class="section-head"><span class="icon">${opts.icon}</span> ${opts.title}</div>
        <div class="empty">${opts.emptyText}</div>
      </section>`;
    }
    const tierConf = {
      S: { name: "🥇 最重要 · 前三", cls: "tier-s" },
      A: { name: "🥈 重要 · 前五", cls: "tier-a" },
      B: { name: "🥉 值得关注", cls: "tier-b" },
    };
    const card = (it) => {
      const srcLine = it.insufficient
        ? `<div class="digest-row"><span class="dlabel">📎 依据</span><span class="stale-badge">现有材料不足, 需核验原文</span></div>`
        : (it.sources && it.sources.length
          ? `<div class="digest-row"><span class="dlabel">📎 依据</span><span class="src-links">${it.sources.map(srcLinkHtml).join(" · ")}</span></div>`
          : "");
      return `
      <div class="digest-card">
        <div class="digest-topic"><span class="digest-num">${it.rank}</span>${esc(it.topic)}<span class="score-badge">重要性 ${it.importance}</span><span class="dtag cat">${esc(it.category || "其他")}</span></div>
        <div class="digest-row"><span class="dlabel">📌 发生了什么</span>${esc(it.overview)}</div>
        <div class="digest-row"><span class="dlabel">💡 为什么重要</span>${esc(it.why)}</div>
        <div class="digest-row"><span class="dlabel">🔮 意味着什么</span>${esc(it.implication)}</div>
        ${it.next ? `<div class="digest-row"><span class="dlabel">🗓 接下来关注什么</span>${esc(it.next)}</div>` : ""}
        ${srcLine}
      </div>`;
    };
    const sections = ["S", "A", "B"]
      .filter((t) => d.items.some((it) => it.tier === t))
      .map((t) => {
        const conf = tierConf[t];
        const items = d.items.filter((it) => it.tier === t);
        return `
        <div class="sub-block">
          <div class="sub-title">${conf.name} <span class="count">${items.length} 条</span></div>
          ${items.map(card).join("")}
        </div>`;
      }).join("");
    const staleBadge = d.stale ? `<span class="stale-badge">⚠️ 旧版 · ${timeAgo(d.updatedAt || d.date)}</span>` : "";
    const staleBanner = d.stale ? `<div class="stale-banner">⚠️ 这是旧版榜单(生成于 ${timeAgo(d.updatedAt || d.date)}), 数据可能已过期, 请切换最新日期查看。</div>` : "";
    return `
      <section class="section">
        <div class="section-head"><span class="icon">${opts.icon}</span> ${opts.title} <span class="ai-badge">AI 量化</span>${opts.badge || ""}${staleBadge}</div>
        ${staleBanner}
        <div class="digest-summary">${esc(d.summary || "")}</div>
        ${sections}
        <p class="digest-note">${opts.note}</p>
      </section>`;
  }

  function historyChips(view) {
    const dates = state.histDates || [];
    const chips = [["", "今天"], ...dates.map((d) => [d, d.slice(5)])]
      .map(([d, label]) => {
        const active = state.histView === view && state.histDate === d;
        return `<span class="chip ${active ? "active" : ""}" data-hist="${esc(view)}|${esc(d)}">${esc(label)}</span>`;
      }).join("");
    return `<div class="sub-chips">${chips}</div>`;
  }

  function renderDaily() {
    const hist = state.histView === "daily" && state.histData ? state.histData : null;
    const d = hist || state.data.daily;
    return historyChips("daily") + boardHtml(d, {
      icon: "🌙",
      title: hist ? "每日总榜(历史)" : "每日总榜",
      emptyText: hist ? "该日没有存档。" : "每日总榜每晚 23:30(北京时间)生成当天全天总结。今天的第一份将在今晚出炉。",
      badge: hist ? `<span class="stale-badge">📼 历史榜单 · 截止 ${esc(hist.date)} 23:30</span>` : "",
      note: "每晚 23:30(北京时间)生成全天总结;重要性为 AI 综合评分(影响面/深远度/关注度),低于 50 分的事件自动不收录;每条附依据链接。",
    });
  }

  function renderWeekly() {
    return boardHtml(state.data.weekly, {
      icon: "📅",
      title: "每周总榜",
      emptyText: "周榜每晚随日榜滚动更新, 覆盖最近 7 天。历史归档积累后即可生成。",
      badge: "",
      note: "周榜基于最近 7 天每日总榜滚动生成;重要性为 AI 综合评分, 低于 50 分不收录;每条附依据链接。",
    });
  }

  function renderMonthly() {
    return boardHtml(state.data.monthly, {
      icon: "🗓️",
      title: "每月总榜",
      emptyText: "月榜每晚随日榜滚动更新, 覆盖本月。本月归档积累后即可生成。",
      badge: "",
      note: "月榜基于本月每日总榜滚动生成;重要性为 AI 综合评分, 低于 50 分不收录;每条附依据链接。",
    });
  }

  function renderThreads() {
    const t = state.data.threads;
    if (!t || !t.threads || !t.threads.length) {
      return `<section class="section">
        <div class="section-head"><span class="icon">📜</span> 事件脉络</div>
        <div class="empty">事件脉络每晚随日榜滚动生成, 串联本月相关事件的来龙去脉。归档积累后即可生成。</div>
      </section>`;
    }
    const cards = t.threads.map((th, i) => {
      const events = (th.events || []).map((ev) => `<div class="tl-item"><span class="tl-date">${esc(ev.date.slice(5))}</span><span class="tl-topic">${esc(ev.topic)}</span></div>`).join("");
      const srcLine = th.insufficient
        ? `<div class="digest-row"><span class="dlabel">📎 依据</span><span class="stale-badge">现有材料不足, 需核验原文</span></div>`
        : (th.sources && th.sources.length
          ? `<div class="digest-row"><span class="dlabel">📎 依据</span><span class="src-links">${th.sources.map(srcLinkHtml).join(" · ")}</span></div>`
          : "");
      return `
      <div class="digest-card">
        <div class="digest-topic"><span class="digest-num">${i + 1}</span>${esc(th.title)}<span class="score-badge">重要性 ${th.importance}</span><span class="dtag cat">${esc(th.category || "其他")}</span></div>
        <div class="digest-row"><span class="dlabel">🧵 脉络</span>${esc(th.development)}</div>
        <div class="timeline">${events}</div>
        ${srcLine}
      </div>`;
    }).join("");
    const staleBadge = t.stale ? `<span class="stale-badge">⚠️ 旧版 · ${timeAgo(t.updatedAt || "")}</span>` : "";
    return `
      <section class="section">
        <div class="section-head"><span class="icon">📜</span> 事件脉络 <span class="ai-badge">AI 串联</span>${staleBadge}</div>
        <div class="digest-summary">${esc(t.summary || "")}</div>
        ${cards}
        <p class="digest-note">脉络由 AI 基于本月每日总榜串联整理, 只依据已收录材料; 时间线节点可点击查看依据原文。</p>
      </section>`;
  }

  // ---------- 渲染: GitHub 热门项目 ----------
  const LANG_COLORS = { JavaScript: "#f1e05a", TypeScript: "#3178c6", Python: "#3572A5", Java: "#b07219", "C++": "#f34b7d", C: "#555555", "C#": "#178600", Go: "#00ADD8", Rust: "#dea584", HTML: "#e34c26", CSS: "#563d7c", Vue: "#41b883", Kotlin: "#A97BFF", Swift: "#F05138", Ruby: "#701516", PHP: "#4F5D95", Shell: "#89e051", "Jupyter Notebook": "#DA5B0B", Dart: "#00B4AB", Scala: "#c22d40", Assembly: "#6E4C13", Lua: "#000080", R: "#198CE7", Zig: "#ec915c", HLSL: "#aace60", MDX: "#fcb32c", Astro: "#ff5a03", Svelte: "#ff3e00", Elixir: "#6e4a7e", Haskell: "#5e5086", Julia: "#a270ba", Clojure: "#db5855", Erlang: "#B83998", OCaml: "#ef7a08", Nix: "#7e7eff", Dockerfile: "#384d54" };
  function renderGithub() {
    const g = state.data.github;
    if (!g || !g.items || !g.items.length) {
      return `<section class="section"><div class="section-head"><span class="icon">⭐</span> GitHub 热门项目</div><div class="empty">每日抓取 GitHub Trending 真实榜单。暂无数据。</div></section>`;
    }
    const staleBadge = g.stale ? `<span class="stale-badge">⚠️ 旧版 · ${timeAgo(g.updatedAt)}</span>` : "";
    const cards = g.items.map((r, i) => `
      <div class="digest-card">
        <div class="digest-topic"><span class="digest-num">${i + 1}</span><a class="rank-link" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">${esc(r.repo)}</a>
          ${r.lang ? `<span class="lang-tag"><span class="lang-dot" style="background:${LANG_COLORS[r.lang] || "#8b949e"}"></span>${esc(r.lang)}</span>` : ""}<span class="dtag cat">★ ${r.stars}</span>${r.starsToday ? `<span class="dtag">今日 +${r.starsToday}</span>` : ""}</div>
        ${r.what ? `<div class="digest-row"><span class="dlabel">🤖 人话解释</span>${esc(r.what)}</div>` : ""}
        ${r.desc ? `<div class="digest-row"><span class="dlabel">📄 官方简介</span>${esc(r.desc.slice(0, 160))}</div>` : ""}
        ${r.note ? `<div class="digest-row"><span class="dlabel">⚠️ 注意</span>${esc(r.note)}</div>` : ""}
      </div>`).join("");
    return `
      <section class="section">
        <div class="section-head"><span class="icon">⭐</span> GitHub 热门项目 <span class="ai-badge">AI 注释</span>${staleBadge}</div>
        ${cards}
        <p class="digest-note">数据来自 GitHub Trending(每日抓取);「人话解释」与「注意」由 AI 基于项目自述生成, 未核验代码, 使用前请看项目说明。</p>
      </section>`;
  }

  // ---------- 渲染: DSH 插件榜 ----------
  const CAT_ICONS = { integration: "🔌", tooling: "🛠️", automation: "⚙️", ui: "🎨", theme: "🎨", workflow: "🔀", productivity: "📈", memory: "🧠", devtools: "🔧", mcp: "🔗", agent: "🤖", language: "🗣️", media: "🎬", data: "📊", security: "🔐", search: "🔍", utility: "🧰" };
  function renderPlugins() {
    const p = state.data.dshplugins;
    if (!p || !p.items || !p.items.length) {
      return `<section class="section"><div class="section-head"><span class="icon">🧩</span> DSH 插件榜</div><div class="empty">插件榜来自 DSH 社区插件目录(3 万+ 插件)。暂无数据。</div></section>`;
    }
    const tierConf = { T1: "🥇 第1梯队 · 前十", T2: "🥈 第2梯队", T3: "🥉 值得关注" };
    const card = (r) => `
      <div class="digest-card">
        <div class="digest-topic"><span class="digest-num">${r.rank}</span>${CAT_ICONS[r.category] || "🧩"} ${esc(r.name)} <span class="score-badge">热度 ${r.score}</span><span class="dtag cat">${esc(r.category)}</span></div>
        ${r.what ? `<div class="digest-row"><span class="dlabel">🤖 能干什么</span>${esc(r.what)}</div>` : ""}
        ${r.summary ? `<div class="digest-row"><span class="dlabel">📄 简介</span>${esc(r.summary.slice(0, 140))}</div>` : ""}
        <div class="digest-row"><span class="dlabel">📊 数据</span>社区星 ${r.stars}${r.downloads != null ? ` · 月下载 ${r.downloads}` : ""} · 均速 ${r.velocity} · 发布于 ${esc((r.added || r.publishedAt || "").slice(0, 10))}</div>
        ${r.note ? `<div class="digest-row"><span class="dlabel">⚠️ 注意</span>${esc(r.note)}</div>` : ""}
        <div class="digest-row"><span class="dlabel">🔗 链接</span><span class="src-links"><a class="src-link" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">GitHub</a><a class="src-link" href="https://www.npmjs.com/package/${esc(r.name)}" target="_blank" rel="noopener noreferrer">npm</a></span></div>
      </div>`;
    const sections = ["T1", "T2", "T3"].filter((t) => p.items.some((x) => x.tier === t)).map((t) => `
      <div class="sub-block">
        <div class="sub-title">${tierConf[t]} <span class="count">${p.items.filter((x) => x.tier === t).length} 个</span></div>
        ${p.items.filter((x) => x.tier === t).map(card).join("")}
      </div>`).join("");
    const staleBadge = p.stale ? `<span class="stale-badge">⚠️ 旧版 · ${timeAgo(p.updatedAt)}</span>` : "";
    return `
      <section class="section">
        <div class="section-head"><span class="icon">🧩</span> DSH 插件榜 <span class="ai-badge">AI 注释</span>${staleBadge}</div>
        <div class="digest-summary">社区插件目录共收录 ${p.total} 个插件。热度分 = 社区星 60% + npm 月下载 40%(对数归一);均速 = 按发布时长折算的热度(避免只比谁发得早)。</div>
        ${sections}
        <p class="digest-note">安装: DeepSeek Harness → 插件 → 发现, 或访问社区市场 dsh-plugin.org 搜索插件名。榜单数据来自社区目录, 建议优先第1梯队。</p>
      </section>`;
  }

  // ---------- 渲染: AI 模型榜 ----------
  const VEND_COLORS = ["#7c5cff", "#ff6b6b", "#4ecdc4", "#ffd166", "#06d6a0", "#f78fb3", "#3b82f6", "#f97316"];
  function vendorAvatar(vendor) {
    let h = 0;
    for (const ch of String(vendor || "")) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const c = VEND_COLORS[h % VEND_COLORS.length];
    const label = String(vendor || "?").slice(0, 1).toUpperCase();
    return `<span class="vend-avatar" style="background:${c}">${esc(label)}</span>`;
  }

  function renderAiRank() {
    const a = state.data.airank;
    if (!a || (!a.text && !a.image && !a.intelligence && !a.livebench)) {
      return `<section class="section"><div class="section-head"><span class="icon">🤖</span> AI 模型榜</div><div class="empty">每天聚合第三方 AI 榜单(OpenRouter Arena / Artificial Analysis / LiveBench)。暂无数据。</div></section>`;
    }
    const row = (r, extra) => `
      <div class="airank-row">
        <span class="ar-rank ${r.rank <= 3 ? "top3" : r.rank <= 10 ? "top10" : ""}">${r.rank}</span>
        <span class="ar-model">${vendorAvatar(r.vendor)}<span class="ar-name">${esc(r.name || r.model)}</span></span>
        <span class="ar-metric">${extra}</span>
        <span class="ar-badge ${r.open ? "open" : r.open === false ? "closed" : "na"}">${r.open ? "开源" : r.open === false ? "闭源" : "?"}</span>
      </div>`;
    const sec = (icon, title, src, items, extraFn, note) => {
      if (!items || !items.length) return "";
      return `<div class="sub-block">
        <div class="sub-title">${icon} ${title} <span class="count">${items.length} 个</span></div>
        ${items.map((r) => row(r, extraFn(r))).join("")}
        <div class="src-note">数据源: ${esc(src)}${note ? " · " + note : ""}</div>
      </div>`;
    };
    const domainCard = (icon, title, text, srcNote) => {
      if (!text) return "";
      return `<div class="sub-block">
        <div class="sub-title">${icon} ${title}</div>
        <div class="domain-card">${esc(text)}</div>
        <div class="src-note">${esc(srcNote)}</div>
      </div>`;
    };
    return `
      <section class="section">
        <div class="section-head"><span class="icon">🤖</span> AI 模型榜 <span class="ai-badge">每日聚合</span>${a.stale ? `<span class="stale-badge">⚠️ 旧版 · ${timeAgo(a.updatedAt)}</span>` : ""}</div>
        ${a.summary ? `<div class="digest-summary">${esc(a.summary)}</div>` : ""}
        ${sec("🧠", "文本综合榜", (a.text || {}).source, a.text?.items, (r) => `Elo ${r.elo} · 胜率 ${r.winRate}%${r.intelligence ? ` · 指数 ${r.intelligence}` : ""}`, "用户盲测对战, 反映综合偏好")}
        ${sec("🎨", "图像生成榜", (a.image || {}).source, a.image?.items, (r) => `Elo ${r.elo} · 胜率 ${r.winRate}%`, "文生图盲测对战")}
        ${a.video?.items?.length
          ? sec("🎬", "视频生成榜", a.video.source, a.video.items, (r) => r.elo != null ? `Elo ${r.elo}` : "—", "")
          : domainCard("🎬", "视频生成榜(领域版图)", a.domains?.video, "暂无可免费抓取的视频榜公开接口(官方被反爬/需注册 Artificial Analysis 免费 key);以下为 AI 整理版图, 可能滞后, 仅供了解")}
        ${a.music?.items?.length
          ? sec("🎵", "音乐生成榜", a.music.source, a.music.items, (r) => r.elo != null ? `Elo ${r.elo}` : "—", "")
          : domainCard("🎵", "音乐生成榜(领域版图)", a.domains?.music, "同上: 暂无免费公开接口;以下为 AI 整理版图, 可能滞后, 仅供了解")}
        ${sec("📈", "能力指数榜", (a.intelligence || {}).source, a.intelligence?.items, (r) => `指数 ${r.intelligence}`, "综合智商/能力指数")}
        ${sec("🧪", "LiveBench 客观分", a.livebench ? `${a.livebench.source}(${a.livebench.date})` : "", a.livebench?.items, (r) => `综合 ${r.overall}`, "固定题库客观评测, 开源模型为主")}
        <p class="digest-note">数据每日从 OpenRouter / Artificial Analysis / LiveBench 公开接口聚合(第三方原始数据, 未做二次加工); 名次即原始榜单名次。视频/音乐领域标注「版图」的为 AI 整理内容。</p>
      </section>`;
  }

  // ---------- 主渲染 ----------
  function render() {
    if (!state.data) return;
    let html = "";
    if (state.view === "weather") html = renderWeather();
    else if (state.view === "hot") html = renderHot();
    else if (state.view === "github") html = renderGithub();
    else if (state.view === "plugins") html = renderPlugins();
    else if (state.view === "airank") html = renderAiRank();
    else if (state.view === "digest") html = renderDigest();
    else if (state.view === "daily") html = renderDaily();
    else if (state.view === "weekly") html = renderWeekly();
    else if (state.view === "monthly") html = renderMonthly();
    else if (state.view === "threads") html = renderThreads();
    else html = renderNews();
    main.innerHTML = html;
  }

  function renderNav() {
    const cats = state.data.news.categories;
    const items = [
      { id: "digest", label: "🧠 解读", view: "digest" },
      { id: "daily", label: "🌙 总榜", view: "daily" },
      { id: "weekly", label: "📅 周榜", view: "weekly" },
      { id: "monthly", label: "🗓️ 月榜", view: "monthly" },
      { id: "threads", label: "📜 脉络", view: "threads" },
      { id: "all", label: "全部", view: "news", categoryId: "all" },
      ...cats.map((c) => ({ id: c.id, label: `${c.icon} ${c.name}`, view: "news", categoryId: c.id })),
      { id: "weather", label: "🌦️ 天气", view: "weather" },
      { id: "hot", label: "🔥 热搜", view: "hot" },
      { id: "github", label: "⭐ 项目", view: "github" },
      { id: "plugins", label: "🧩 插件", view: "plugins" },
      { id: "airank", label: "🤖 AI榜", view: "airank" },
    ];
    navEl.innerHTML = items.map((it) => {
      const active = state.view === it.view && (it.view !== "news" || state.categoryId === it.categoryId);
      return `<button class="nav-btn ${active ? "active" : ""}" data-nav="${esc(it.id)}">${esc(it.label)}</button>`;
    }).join("");
  }

  // ---------- 事件 ----------
  navEl.addEventListener("click", (e) => {
    const btn = e.target.closest(".nav-btn");
    if (!btn) return;
    const id = btn.dataset.nav;
    if (id === "digest") state.view = "digest";
    else if (id === "daily") state.view = "daily";
    else if (id === "weekly") state.view = "weekly";
    else if (id === "monthly") state.view = "monthly";
    else if (id === "threads") state.view = "threads";
    else if (id === "all") { state.view = "news"; state.categoryId = "all"; state.subId = "all"; }
    else if (id === "weather") state.view = "weather";
    else if (id === "hot") state.view = "hot";
    else if (id === "github") state.view = "github";
    else if (id === "plugins") state.view = "plugins";
    else if (id === "airank") state.view = "airank";
    else { state.view = "news"; state.categoryId = id; state.subId = "all"; }
    renderNav(); render();
  });

  main.addEventListener("click", async (e) => {
    const star = e.target.closest("[data-star]");
    if (star) {
      e.preventDefault(); e.stopPropagation();
      const u = star.dataset.star;
      if (state.favs.has(u)) state.favs.delete(u); else state.favs.add(u);
      saveFavs(); render();
      return;
    }
    const chip = e.target.closest(".chip[data-sub]");
    if (chip) { state.subId = chip.dataset.sub; render(); return; }
    const plat = e.target.closest(".chip[data-plat]");
    if (plat) { state.platformId = plat.dataset.plat; render(); return; }
    const fchip = e.target.closest(".chip[data-filter]");
    if (fchip) { state.newsFilter = fchip.dataset.filter; render(); return; }
    const dchip = e.target.closest(".chip[data-dcat]");
    if (dchip) { state.digestCat = dchip.dataset.dcat; render(); return; }
    const ex = e.target.closest("[data-expand]");
    if (ex) {
      const k = ex.dataset.expand;
      if (state.expanded.has(k)) state.expanded.delete(k); else state.expanded.add(k);
      render();
      return;
    }
    const copyBtn = e.target.closest("[data-copy-digest]");
    if (copyBtn) {
      const d = state.data.digest;
      if (d && d.items) {
        let txt = `【每日信息差 · ${d.date}】\n${d.summary || ""}\n\n`;
        d.items.forEach((it, i) => {
          txt += `${i + 1}. ${it.topic}\n  发生了什么: ${it.overview}\n  为什么重要: ${it.why}\n  意味着什么: ${it.implication}${it.next ? `\n  接下来关注: ${it.next}` : ""}`;
          const srcs = it.sources || [];
          if (srcs.length) {
            txt += `\n  依据:\n${srcs.map((s) => `    - [${s.source}] ${s.title} ${s.url}${s.original ? ` | 原始报道: ${s.original.source} ${s.original.url}` : ""}`).join("\n")}`;
          } else if (it.insufficient) {
            txt += `\n  依据: 现有材料不足, 需核验原文`;
          }
          txt += `\n\n`;
        });
        navigator.clipboard.writeText(txt).then(() => {
          copyBtn.textContent = "✅ 已复制";
          setTimeout(render, 1200);
        }).catch(() => { copyBtn.textContent = "复制失败, 请手动选择"; });
      }
      return;
    }
    const db = e.target.closest("[data-detail]");
    if (db) { e.preventDefault(); e.stopPropagation(); openDetail(db.dataset.detail); return; }
    const ev = e.target.closest("[data-evidence]");
    if (ev) { e.preventDefault(); openDetail(ev.dataset.evidence); return; }
    const hc = e.target.closest(".chip[data-hist]");
    if (hc) {
      const [view, date] = hc.dataset.hist.split("|");
      state.histView = view;
      state.histDate = date;
      if (!date) { state.histData = null; render(); return; }
      const file = view === "daily" ? "daily" : "digest";
      try {
        const r = await fetch(`./history/${date}/${file}.json`, { cache: "no-store" });
        state.histData = await r.json();
      } catch (err) { state.histData = null; }
      render();
      return;
    }
    const card = e.target.closest(".card[data-url]");
    if (card) {
      const u = card.dataset.url;
      if (!state.read.has(u)) { state.read.add(u); saveRead(); setTimeout(render, 300); }
    }
  });

  searchEl.addEventListener("input", () => { state.search = searchEl.value; render(); });

  // ---------- 自动刷新 ----------
  const refreshSel = $("#refreshSel");
  let refreshTimer = null;
  function applyRefresh() {
    const min = parseInt(refreshSel.value || "0", 10);
    state.refreshMin = min;
    localStorage.setItem("infodiff-refresh", String(min));
    if (refreshTimer) { clearInterval(refreshTimer); refreshTimer = null; }
    if (min > 0) refreshTimer = setInterval(() => load(), min * 60000);
  }
  if (refreshSel) {
    refreshSel.addEventListener("change", applyRefresh);
    const saved = parseInt(localStorage.getItem("infodiff-refresh") || "0", 10);
    refreshSel.value = String(saved);
    state.refreshMin = saved;
    if (saved > 0) refreshTimer = setInterval(() => load(), saved * 60000);
  }
  const refreshBtn = $("#refreshBtn");
  if (refreshBtn) {
    refreshBtn.addEventListener("click", async () => {
      refreshBtn.textContent = "⏳";
      await load();
      refreshBtn.textContent = "🔄";
    });
  }

  // ---------- 主题 ----------
  function applyTheme() {
    let t = localStorage.getItem("infodiff-theme");
    if (t !== "dark" && t !== "light") t = "dark";
    document.documentElement.dataset.theme = t;
    themeBtn.textContent = t === "dark" ? "☀️" : "🌙";
  }
  themeBtn.addEventListener("click", () => {
    const cur = document.documentElement.dataset.theme;
    const next = cur === "dark" ? "light" : "dark";
    localStorage.setItem("infodiff-theme", next);
    applyTheme();
  });
  applyTheme();

  // ---------- 加载 ----------
  async function load() {
    try {
      const [meta, news, weather, hot, digest, daily, weekly, monthly, threads, github, dshplugins, airank] = await Promise.all([
        fetch("./data/meta.json", { cache: "no-store" }).then((r) => r.json()),
        fetch("./data/news.json", { cache: "no-store" }).then((r) => r.json()),
        fetch("./data/weather.json", { cache: "no-store" }).then((r) => r.json()),
        fetch("./data/hot.json", { cache: "no-store" }).then((r) => r.json()),
        fetch("./data/digest.json", { cache: "no-store" }).then((r) => r.json()).catch(() => null),
        fetch("./data/daily.json", { cache: "no-store" }).then((r) => r.json()).catch(() => null),
        fetch("./data/weekly.json", { cache: "no-store" }).then((r) => r.json()).catch(() => null),
        fetch("./data/monthly.json", { cache: "no-store" }).then((r) => r.json()).catch(() => null),
        fetch("./data/threads.json", { cache: "no-store" }).then((r) => r.json()).catch(() => null),
        fetch("./data/github.json", { cache: "no-store" }).then((r) => r.json()).catch(() => null),
        fetch("./data/dshplugins.json", { cache: "no-store" }).then((r) => r.json()).catch(() => null),
        fetch("./data/airank.json", { cache: "no-store" }).then((r) => r.json()).catch(() => null),
      ]);
      state.data = { meta, news, weather, hot, digest, daily, weekly, monthly, threads, github, dshplugins, airank };
      const histIdx = await fetch("./history/index.json", { cache: "no-store" }).then((r) => r.json()).catch(() => null);
      state.histDates = (histIdx && histIdx.dates) || [];
      const t = new Date(meta.updatedAt);
      updatedAtEl.textContent = `更新于 ${isNaN(t) ? meta.updatedAt : t.toLocaleString("zh-CN", { hour12: false })} · ${meta.newsCount || 0} 条新闻`;
      renderNav();
      render();
    } catch (err) {
      main.innerHTML = `<div class="empty">数据加载失败: ${esc(err.message)}<br>请先运行 node fetch.mjs 生成数据。</div>`;
    }
  }
  // ---------- 问 AI ----------
  const qaFab = $("#qaFab");
  const qaPanel = $("#qaPanel");
  const qaMessages = $("#qaMessages");
  const qaQuicks = $("#qaQuicks");
  const qaInput = $("#qaInput");
  const getKey = () => localStorage.getItem("infodiff-dskey") || "";
  const setKey = (k) => { if (k) localStorage.setItem("infodiff-dskey", k); else localStorage.removeItem("infodiff-dskey"); };
  const getWorker = () => localStorage.getItem("infodiff-worker") || "";
  const setWorker = (w) => { if (w) localStorage.setItem("infodiff-worker", w); else localStorage.removeItem("infodiff-worker"); };
  const getProvider = () => localStorage.getItem("infodiff-provider") || "auto";

  const QUICK_QS = [
    "今天最值得关注的是什么?",
    "AI / 科技领域有什么新进展?",
    "财经和宏观方面有什么重要消息?",
    "国际上有什么大事?",
    "有哪些民生政策变化?",
    "珠海 / 澳门附近有什么消息?",
  ];

  function qaAdd(role, html) {
    const div = document.createElement("div");
    div.className = "qa-msg " + role;
    div.innerHTML = html;
    qaMessages.appendChild(div);
    qaMessages.scrollTop = qaMessages.scrollHeight;
    return div;
  }

  function buildContext() {
    const d = state.data;
    if (!d) return "";
    const parts = [];
    if (d.digest?.summary) parts.push("今日解读摘要: " + d.digest.summary);
    for (const it of (d.digest?.items || []).slice(0, 14)) {
      parts.push(`解读话题[${it.category || "其他"}]: ${it.topic} —— ${it.overview}`);
    }
    for (const p of d.hot?.platforms || []) {
      const titles = (p.items || []).slice(0, 8).map((x, i) => `${i + 1}. ${x.title}`).join("; ");
      if (titles) parts.push(`热搜[${p.name}]: ${titles}`);
    }
    for (const c of d.news?.categories || []) {
      for (const s of c.subs || []) {
        const titles = (s.items || []).slice(0, 5).map((x) => x.title).join("; ");
        if (titles) parts.push(`新闻[${c.name}/${s.name}]: ${titles}`);
      }
    }
    return parts.join("\n").slice(0, 9000);
  }

  function localSearchAnswer(q) {
    const tokens = q.split(/[\s,，。?？!！、]+/).filter((t) => t.length > 1);
    const hits = [];
    const seen = new Set();
    const addHit = (title, url, source, score) => {
      if (!title || !url || seen.has(url)) return;
      seen.add(url);
      hits.push({ title, url, source, score });
    };
    for (const c of state.data.news.categories) {
      for (const s of c.subs) {
        for (const it of s.items) {
          let score = 0;
          for (const t of tokens) {
            if ((it.title || "").includes(t)) score += 3;
            if ((it.summary || "").includes(t)) score += 1;
          }
          if (score > 0) addHit(it.title, it.url, s.name, score);
        }
      }
    }
    for (const p of state.data.hot.platforms) {
      for (const it of p.items) {
        let score = 0;
        for (const t of tokens) if ((it.title || "").includes(t)) score += 2;
        if (score > 0) addHit(it.titleZh || it.title, it.url, p.name, score);
      }
    }
    for (const it of state.data.digest?.items || []) {
      const hay = [it.topic, it.category, it.overview].filter(Boolean).join(" ");
      const score = tokens.reduce((n, t) => n + (hay.includes(t) ? 4 : 0), 0);
      if (score > 0) hits.push({ title: `${it.topic} —— ${it.overview}`, url: "", source: `今日解读·${it.category || ""}`, score });
    }
    hits.sort((a, b) => b.score - a.score);
    const top = hits.slice(0, 10);
    if (!top.length) {
      return `<div class="qa-sys">在今天的 ${state.data.news ? "144 条新闻与 31 个热搜平台" : "数据"}里没找到「${esc(q)}」相关的内容。换个词试试,或点 🔑 配置 key 让 AI 回答。</div>`;
    }
    return `<div class="qa-sys">数据内检索结果(未配置 key,关键词匹配):</div>` + top.map((h) =>
      h.url
        ? `<a class="qa-hit" href="${esc(h.url)}" target="_blank" rel="noopener noreferrer"><b>${esc(h.title)}</b><span>${esc(h.source)}</span></a>`
        : `<div class="qa-hit"><b>${esc(h.title)}</b><span>${esc(h.source)}</span></div>`).join("");
  }

  // 无密钥/代理不可用时的智能回答: 综合问题直接引用今日总榜/解读/天气
  function dailyTopHtml(items, limit) {
    return (items || []).slice(0, limit).map((it) => `
      <div class="qa-hit">
        <b>${esc(it.topic)}${it.importance ? ` <em>重要性 ${it.importance}</em>` : ""}</b>
        <span>${esc((it.overview || it.development || "").slice(0, 140))}</span>
        ${(it.sources || []).length ? `<span>📎 ${it.sources.map((s) => s.source).join(" · ")}</span>` : ""}
      </div>`).join("");
  }

  function smartAnswer(q) {
    const daily = state.data.daily;
    const digest = state.data.digest;
    if (/最值得关注|最重要|大事|关注什么|有什么热点|热点/.test(q)) {
      const src = daily && daily.items && daily.items.length ? daily : digest;
      if (src && src.items && src.items.length) {
        return `<div class="qa-sys">根据${daily && daily.items && daily.items.length ? "今日总榜" : "今日解读"}, 今天最值得关注的是(数据检索模式, 未调用 AI):</div>` + dailyTopHtml(src.items, 6);
      }
    }
    const catRules = [
      [/AI|人工智能|科技/, "科技/AI"],
      [/财经|经济|金融|市场|宏观|股票|货币|加息/, "财经/市场"],
      [/国际|时政|外交|政治|军事|战争|地缘/, "国际/时政"],
      [/民生|社会|政策|教育|住房|医疗|社保|养老/, "社会/民生"],
      [/健康|医学|疾病|癌症|疫苗|养生/, "健康/科学"],
      [/游戏|电竞|体育|足球|篮球|影视|电影|娱乐|明星|文娱/, "文娱/体育"],
    ];
    for (const [re, cat] of catRules) {
      if (re.test(q)) {
        const pool = ((daily && daily.items) || []).concat((digest && digest.items) || []);
        const hits = pool.filter((it) => (it.category || "其他") === cat);
        if (hits.length) {
          return `<div class="qa-sys">「${cat}」相关话题(数据检索模式, 未调用 AI):</div>` + dailyTopHtml(hits, 6);
        }
      }
    }
    if (/珠海|澳门/.test(q)) {
      const cities = (state.data.weather && state.data.weather.cities) || [];
      const rows = cities.map((c) => {
        if (!c.current) return "";
        const daily3 = (c.daily || []).slice(0, 3).map((d) => `${String(d.date).slice(5)} ${d.tmin}~${d.tmax}° ${d.text}`).join("; ");
        return `<div class="qa-hit"><b>${esc(c.name)}: ${c.current.temp}° ${esc(c.current.text)}</b><span>未来 3 天: ${esc(daily3)}</span></div>`;
      }).join("");
      return `<div class="qa-sys">天气(数据检索模式, 未调用 AI):</div>${rows || "<div class='qa-sys'>暂无天气数据</div>"}`;
    }
    return null;
  }

  async function askAI(q) {
    qaAdd("user", esc(q));
    const thinking = qaAdd("sys", "思考中…");
    const worker = getWorker();
    if (worker) {
      try {
        const resp = await fetch(worker.replace(/\/$/, "") + "/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ question: q, provider: getProvider() }),
        });
        const j = await resp.json();
        if (j.answer) {
          thinking.innerHTML = `<div class="qa-ai-text"></div>`;
          thinking.firstElementChild.textContent = j.answer;
          return;
        }
        throw new Error(j.error || "代理无回答");
      } catch (e) {
        // 代理失败 → 落回本地 key / 检索
      }
    }
    const key = getKey();
    if (!key) {
      thinking.innerHTML = smartAnswer(q) || localSearchAnswer(q);
      return;
    }
    try {
      const resp = await fetch("https://api.deepseek.com/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + key },
        body: JSON.stringify({
          model: "deepseek-chat",
          messages: [
            {
              role: "system",
              content: "你是「每日信息差看板」的智能助手。基于提供给你的当天数据(新闻标题、热搜、今日解读)回答用户问题。要求:回答简洁有条理,适当分点;只依据给定数据,数据中没有的内容要明说;不要编造。",
            },
            { role: "user", content: `当天数据:\n${buildContext()}\n\n用户问题:${q}` },
          ],
          max_tokens: 800,
          temperature: 0.4,
        }),
      });
      const j = await resp.json();
      const ans = j?.choices?.[0]?.message?.content || "没有拿到回答。";
      thinking.innerHTML = `<div class="qa-ai-text"></div>`;
      thinking.firstElementChild.textContent = ans;
    } catch (e) {
      thinking.innerHTML = `<div class="qa-sys">调用 AI 失败(${esc(e.message)}),已切换为数据内检索:</div>` + localSearchAnswer(q);
    }
  }

  const qaProvider = $("#qaProvider");
  async function refreshProviderOptions() {
    const worker = getWorker();
    const saved = getProvider();
    let options = [];
    if (worker) {
      try {
        const r = await fetch(worker.replace(/\/$/, "") + "/providers");
        const j = await r.json();
        const conf = j.configured || [];
        options = [
          { v: "auto", label: "自动选择", ok: conf.length > 0 },
          { v: "deepseek", label: "DeepSeek", ok: conf.includes("deepseek") },
          { v: "kimi", label: "Kimi", ok: conf.includes("kimi") },
          { v: "custom", label: "自定义接口", ok: conf.includes("custom") },
        ];
      } catch (e) { options = []; }
    }
    if (!options.length) {
      options = [
        { v: "deepseek", label: "DeepSeek(本地key)", ok: true },
        { v: "kimi", label: "Kimi", ok: false },
        { v: "custom", label: "自定义接口", ok: false },
      ];
    }
    qaProvider.innerHTML = options
      .map((o) => `<option value="${o.v}" ${o.ok ? "" : "disabled"} ${saved === o.v && o.ok ? "selected" : ""}>${o.label}${o.ok ? "" : " (未配置)"}</option>`)
      .join("");
    if (!options.some((o) => o.ok && o.v === saved)) {
      const firstOk = options.find((o) => o.ok);
      localStorage.setItem("infodiff-provider", firstOk ? firstOk.v : "deepseek");
    }
  }
  qaProvider.addEventListener("change", () => localStorage.setItem("infodiff-provider", qaProvider.value));
  qaFab.addEventListener("click", () => {
    qaPanel.classList.toggle("hidden");
    if (!qaPanel.classList.contains("hidden")) refreshProviderOptions();
  });
  refreshProviderOptions();
  $("#qaClose").addEventListener("click", () => qaPanel.classList.add("hidden"));
  qaQuicks.innerHTML = QUICK_QS.map((q) => `<button class="qa-quick">${esc(q)}</button>`).join("");
  qaQuicks.addEventListener("click", (e) => {
    const b = e.target.closest(".qa-quick");
    if (b) askAI(b.textContent);
  });
  $("#qaSend").addEventListener("click", () => {
    const q = qaInput.value.trim();
    if (!q) return;
    qaInput.value = "";
    askAI(q);
  });
  qaInput.addEventListener("keydown", (e) => { if (e.key === "Enter") $("#qaSend").click(); });
  $("#qaKeyBtn").addEventListener("click", () => {
    const w = prompt("(可选)AI 代理 Worker 地址, 如 https://xxx.workers.dev —— 留空表示不用代理(用浏览器本地 key):", getWorker());
    if (w === null) return;
    setWorker(w.trim());
    const cur = getKey();
    const v = prompt(w.trim() ? "代理已设置。浏览器本地 DeepSeek key(代理不可用时兜底, 留空清除):" : "粘贴你的 DeepSeek API key(sk- 开头, 仅存本机浏览器):", cur || "");
    if (v === null) return;
    setKey(v.trim());
    refreshProviderOptions();
    qaAdd("sys", (w.trim() ? "🔗 代理已设置。 " : "") + (v.trim() ? "🔑 本地 key 已保存。" : "🔑 本地 key 已清除。"));
  });

  // ---------- 单条新闻 AI 详解 ----------
  const detailModal = $("#detailModal");
  const detailTitle = $("#detailTitle");
  const detailBody = $("#detailBody");
  const detailLink = $("#detailLink");

  function findItemById(id) {
    for (const c of state.data.news.categories) {
      for (const s of c.subs) {
        const it = s.items.find((x) => x.id === id || x.url === id);
        if (it) return it;
      }
    }
    for (const p of state.data.hot.platforms) {
      const it = p.items.find((x) => x.id === id || x.url === id);
      if (it) return it;
    }
    return null;
  }

  async function openDetail(id) {
    const item = findItemById(id);
    if (!item) return;
    detailTitle.textContent = item.titleZh || item.title;
    detailLink.href = item.url;
    detailBody.innerHTML = '<div class="qa-sys">✨ 正在生成详解…</div>';
    detailModal.classList.remove("hidden");
    const worker = getWorker();
    if (worker) {
      try {
        const resp = await fetch(worker.replace(/\/$/, "") + "/explain", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: item.id || item.url, provider: getProvider() }),
        });
        const j = await resp.json();
        if (j.answer) {
          detailBody.innerHTML = `<div class="qa-ai-text"></div>`;
          detailBody.firstElementChild.textContent = j.answer;
          return;
        }
      } catch (e) { /* 落回 */ }
    }
    const key = getKey();
    if (key) {
      try {
        const resp = await fetch("https://api.deepseek.com/chat/completions", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: "Bearer " + key },
          body: JSON.stringify({
            model: "deepseek-chat",
            messages: [
              { role: "system", content: "你是「每日信息差看板」的编辑助手。基于给定的单条新闻材料,生成简短准确的中文详解,分点说明:事件本身、背景、为什么值得关注、接下来看什么;只依据材料,材料不足时明确写「现有材料不足,需核验原文」;不要编造。" },
              { role: "user", content: `新闻材料:\n标题: ${item.titleZh || item.title}\n来源: ${item.source}\n摘要: ${item.summaryZh || item.summary || "无"}\n链接: ${item.url}` },
            ],
            max_tokens: 700,
            temperature: 0.4,
          }),
        });
        const j = await resp.json();
        const ans = j?.choices?.[0]?.message?.content || "";
        if (ans) {
          detailBody.innerHTML = `<div class="qa-ai-text"></div>`;
          detailBody.firstElementChild.textContent = ans;
          return;
        }
      } catch (e) { /* 落回 */ }
    }
    detailBody.innerHTML = `<p>${esc(item.summaryZh || item.summary || "暂无摘要")}</p><p class="digest-note">AI 详解不可用(未配置 key/代理), 当前为基础摘要模式。</p>`;
  }

  $("#detailClose").addEventListener("click", () => detailModal.classList.add("hidden"));
  detailModal.addEventListener("click", (e) => { if (e.target === detailModal) detailModal.classList.add("hidden"); });

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }
  load();
})();
