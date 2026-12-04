// 每日信息差看板 · 前端逻辑
(() => {
  const $ = (s) => document.querySelector(s);
  const main = $("#main");
  const navEl = $("#nav");
  const updatedAtEl = $("#updatedAt");
  const searchEl = $("#search");
  const themeBtn = $("#themeBtn");

  const state = {
    view: "news",
    categoryId: "all",
    subId: "all",
    platformId: null,
    search: "",
    newsFilter: "all",
    refreshMin: 0,
    data: null,
    favs: new Set(JSON.parse(localStorage.getItem("infodiff-favs") || "[]")),
    read: new Set(JSON.parse(localStorage.getItem("infodiff-read") || "[]")),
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

  function subBlock(sub) {
    let items = sub.items.filter(matchesSearch);
    if (state.newsFilter === "unread") items = items.filter((it) => !isRead(it.url));
    if (state.newsFilter === "favs") items = items.filter((it) => isFav(it.url));
    if (!items.length && state.search) return "";
    return `
      <div class="sub-block">
        <div class="sub-title">
          ${esc(sub.name)}
          <span class="count">${items.length} 条</span>
          ${sub.stale ? '<span class="stale-badge">沿用旧数据</span>' : ""}
        </div>
        ${items.length ? items.map(itemCard).join("") : '<div class="empty">暂无数据</div>'}
      </div>`;
  }

  function categorySection(cat) {
    return `
      <section class="section" data-cat="${esc(cat.id)}">
        <div class="section-head">
          <span class="icon">${cat.icon}</span> ${esc(cat.name)}
        </div>
        ${cat.subs.map(subBlock).join("")}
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
        ${subs.map(subBlock).join("")}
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
    const items = d.items.map((it, i) => `
      <div class="digest-card">
        <div class="digest-topic"><span class="digest-num">${i + 1}</span>${esc(it.topic)}${(it.tags || []).map((t) => `<span class="dtag">${esc(t)}</span>`).join("")}</div>
        <div class="digest-row"><span class="dlabel">📌 发生了什么</span>${esc(it.overview)}</div>
        <div class="digest-row"><span class="dlabel">💡 为什么重要</span>${esc(it.why)}</div>
        <div class="digest-row"><span class="dlabel">🔮 意味着什么</span>${esc(it.implication)}</div>
        ${it.next ? `<div class="digest-row"><span class="dlabel">🗓 接下来关注什么</span>${esc(it.next)}</div>` : ""}
      </div>`).join("");
    return `
      <section class="section">
        <div class="section-head"><span class="icon">🧠</span> 今日解读 <span class="ai-badge">AI 生成</span>
          <button class="copy-btn" data-copy-digest title="复制简报,方便分享">📋 复制简报</button>
        </div>
        <div class="digest-summary">${esc(d.summary || "")}</div>
        ${items}
        <p class="digest-note">解读基于当天热搜与新闻的标题/摘要由 AI 自动整理,未对原文全文做事实核验;重要信息请点回原文核实。</p>
      </section>`;
  }

  // ---------- 主渲染 ----------
  function render() {
    if (!state.data) return;
    let html = "";
    if (state.view === "weather") html = renderWeather();
    else if (state.view === "hot") html = renderHot();
    else if (state.view === "digest") html = renderDigest();
    else html = renderNews();
    main.innerHTML = html;
  }

  function renderNav() {
    const cats = state.data.news.categories;
    const items = [
      { id: "digest", label: "🧠 解读", view: "digest" },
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
    if (t !== "dark" && t !== "light") {
      t = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    }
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
      const [meta, news, weather, hot, digest] = await Promise.all([
        fetch("./data/meta.json").then((r) => r.json()),
        fetch("./data/news.json").then((r) => r.json()),
        fetch("./data/weather.json").then((r) => r.json()),
        fetch("./data/hot.json").then((r) => r.json()),
        fetch("./data/digest.json").then((r) => r.json()).catch(() => null),
      ]);
      state.data = { meta, news, weather, hot, digest };
      const t = new Date(meta.updatedAt);
      updatedAtEl.textContent = `更新于 ${isNaN(t) ? meta.updatedAt : t.toLocaleString("zh-CN", { hour12: false })} · ${meta.newsCount || 0} 条新闻`;
      renderNav();
      render();
    } catch (err) {
      main.innerHTML = `<div class="empty">数据加载失败: ${esc(err.message)}<br>请先运行 node fetch.mjs 生成数据。</div>`;
    }
  }
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }
  load();
})();
