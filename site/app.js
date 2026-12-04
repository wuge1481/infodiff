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
    const fav = isFav(it.url);
    const read = isRead(it.url);
    return `
      <a class="card ${read ? "read" : ""}" href="${esc(it.url)}" target="_blank" rel="noopener noreferrer" data-url="${esc(it.url)}">
        <div class="card-title">
          <span class="zh">${esc(mainTitle)}</span>
          ${mt ? '<span class="mt-badge">机翻</span>' : ""}
          ${orig ? `<span class="orig">${esc(orig)}</span>` : ""}
        </div>
        ${it.summary ? `<p class="card-summary">${esc(it.summary)}</p>` : ""}
        <div class="card-meta">
          <span class="source-tag">${esc(it.source || "来源")}</span>
          <span>${timeAgo(it.publishedAt)}</span>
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
      </section>`;
  }

  // ---------- 渲染: 今日解读 ----------
  function renderDigest() {
    const d = state.data.digest;
    if (!d || !d.items || !d.items.length) {
      return `<section class="section">
        <div class="section-head"><span class="icon">🧠</span> 今日解读 <span class="ai-badge">AI 生成</span></div>
        <div class="empty">AI 解读尚未生成。配置 API 后每天自动生成。</div>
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
          ? `<div class="digest-row"><span class="dlabel">📎 依据</span><span class="src-links">${it.sources.map((s) => `<a class="src-link" href="${esc(s.url)}" target="_blank" rel="noopener noreferrer" title="${esc(s.title)}">${esc(s.source)}</a>`).join(" · ")}</span></div>`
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
    return `
      <section class="section">
        <div class="section-head"><span class="icon">🧠</span> 今日解读 <span class="ai-badge">AI 生成</span>${staleBadge}
          <button class="copy-btn" data-copy-digest title="复制简报,方便分享">📋 复制简报</button>
        </div>
        <div class="digest-summary">${esc(d.summary || "")}</div>
        <div class="sub-chips">${chips}</div>
        ${items}
        ${extraHtml}
        <p class="digest-note">解读基于当天热搜与新闻的标题/摘要由 AI 自动整理, 每条附依据链接; 未对原文全文做事实核验, 重要信息请点回原文核实。</p>
      </section>`;
  }

  // ---------- 渲染: 每日总榜 ----------
  function renderDaily() {
    const d = state.data.daily;
    if (!d || !d.items || !d.items.length) {
      return `<section class="section">
        <div class="section-head"><span class="icon">🌙</span> 每日总榜</div>
        <div class="empty">每日总榜每晚 23:30(北京时间)生成当天全天总结。今天的第一份将在今晚出炉。</div>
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
          ? `<div class="digest-row"><span class="dlabel">📎 依据</span><span class="src-links">${it.sources.map((s) => `<a class="src-link" href="${esc(s.url)}" target="_blank" rel="noopener noreferrer" title="${esc(s.title)}">${esc(s.source)}</a>`).join(" · ")}</span></div>`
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
    return `
      <section class="section">
        <div class="section-head"><span class="icon">🌙</span> 每日总榜 <span class="ai-badge">AI 量化</span>${staleBadge}</div>
        <div class="digest-summary">${esc(d.summary || "")}</div>
        ${sections}
        <p class="digest-note">每晚 23:30(北京时间)生成全天总结;重要性为 AI 综合评分(影响面/深远度/关注度),低于 50 分的事件自动不收录;每条附依据链接。</p>
      </section>`;
  }

  // ---------- 主渲染 ----------
  function render() {
    if (!state.data) return;
    let html = "";
    if (state.view === "weather") html = renderWeather();
    else if (state.view === "hot") html = renderHot();
    else if (state.view === "digest") html = renderDigest();
    else if (state.view === "daily") html = renderDaily();
    else html = renderNews();
    main.innerHTML = html;
  }

  function renderNav() {
    const cats = state.data.news.categories;
    const items = [
      { id: "digest", label: "🧠 解读", view: "digest" },
      { id: "daily", label: "🌙 总榜", view: "daily" },
      { id: "all", label: "全部", view: "news", categoryId: "all" },
      ...cats.map((c) => ({ id: c.id, label: `${c.icon} ${c.name}`, view: "news", categoryId: c.id })),
      { id: "weather", label: "🌦️ 天气", view: "weather" },
      { id: "hot", label: "🔥 热搜", view: "hot" },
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
    else if (id === "all") { state.view = "news"; state.categoryId = "all"; state.subId = "all"; }
    else if (id === "weather") state.view = "weather";
    else if (id === "hot") state.view = "hot";
    else { state.view = "news"; state.categoryId = id; state.subId = "all"; }
    renderNav(); render();
  });

  main.addEventListener("click", (e) => {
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
          txt += `${i + 1}. ${it.topic}\n  发生了什么: ${it.overview}\n  为什么重要: ${it.why}\n  意味着什么: ${it.implication}${it.next ? `\n  接下来关注: ${it.next}` : ""}\n\n`;
        });
        navigator.clipboard.writeText(txt).then(() => {
          copyBtn.textContent = "✅ 已复制";
          setTimeout(render, 1200);
        }).catch(() => { copyBtn.textContent = "复制失败, 请手动选择"; });
      }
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
      const [meta, news, weather, hot, digest, daily] = await Promise.all([
        fetch("./data/meta.json", { cache: "no-store" }).then((r) => r.json()),
        fetch("./data/news.json", { cache: "no-store" }).then((r) => r.json()),
        fetch("./data/weather.json", { cache: "no-store" }).then((r) => r.json()),
        fetch("./data/hot.json", { cache: "no-store" }).then((r) => r.json()),
        fetch("./data/digest.json", { cache: "no-store" }).then((r) => r.json()).catch(() => null),
        fetch("./data/daily.json", { cache: "no-store" }).then((r) => r.json()).catch(() => null),
      ]);
      state.data = { meta, news, weather, hot, digest, daily };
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

  async function askAI(q) {
    qaAdd("user", esc(q));
    const thinking = qaAdd("sys", "思考中…");
    const key = getKey();
    if (!key) {
      thinking.innerHTML = localSearchAnswer(q);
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

  qaFab.addEventListener("click", () => qaPanel.classList.toggle("hidden"));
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
    const cur = getKey();
    const v = prompt(cur ? "当前已有 key。粘贴新 key(留空并确定则清除):" : "粘贴你的 DeepSeek API key(sk- 开头)。它只保存在你这个浏览器里,不会上传到任何服务器:", cur || "");
    if (v === null) return;
    setKey(v.trim());
    qaAdd("sys", v.trim() ? "🔑 key 已保存(仅存本机浏览器),现在可以自由提问了。" : "🔑 key 已清除,将使用数据内检索。");
  });

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }
  load();
})();
