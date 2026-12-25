// AI 福利数据：社区整理的平台赠送/免费额度（含时效），与海外免费 API 的可用性探测。
// 全部来自公开仓库；每个来源独立容错，失败时沿用上一次成功的 perks.json 并标注 stale。
// 不抓取、不保存任何个人账号信息；活动与额度随时会变，页面只做索引，以官方页面为准。
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(__dirname, "site", "data");
const OUT = join(DATA_DIR, "perks.json");

const RAW = "https://raw.githubusercontent.com/";
const SOURCES = {
  cn: {
    name: "FreeLLM-API-KeyHub",
    repo: "guihuashaoxiang/FreeLLM-API-KeyHub",
    path: "README.md",
    home: "https://github.com/guihuashaoxiang/FreeLLM-API-KeyHub",
  },
  freellm: {
    name: "freellm.net 免费 LLM API 状态目录",
    repo: "open-free-llm-api/awesome-freellm-apis",
    path: "status.json",
    home: "https://github.com/open-free-llm-api/awesome-freellm-apis",
  },
  mnfst: {
    name: "awesome-free-llm-apis",
    repo: "mnfst/awesome-free-llm-apis",
    path: "data.json",
    home: "https://github.com/mnfst/awesome-free-llm-apis",
  },
};

const log = (...a) => console.log("[perks]", ...a);
const warn = (...a) => console.warn("[perks]", ...a);

function readJson(file) {
  try { return JSON.parse(readFileSync(file, "utf8")); } catch { return null; }
}

function safeHttp(raw) {
  try {
    const u = new URL(String(raw || "").trim());
    if (!/^https?:$/.test(u.protocol) || u.username || u.password) return "";
    return u.href;
  } catch { return ""; }
}

// 抓取：先 raw，再（有令牌时）GitHub contents API，超时 15 秒。
async function fetchSourceText(source) {
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || "";
  const attempts = [{ url: RAW + source.repo + "/main/" + source.path }];
  if (token) attempts.push({
    url: `https://api.github.com/repos/${source.repo}/contents/${source.path}?ref=main`,
    headers: { Authorization: "Bearer " + token, Accept: "application/vnd.github.raw" },
  });
  let lastError = "unknown";
  for (const attempt of attempts) {
    try {
      const r = await fetch(attempt.url, {
        headers: { "User-Agent": "infodiff-perks", ...(attempt.headers || {}) },
        signal: AbortSignal.timeout(15000),
      });
      if (!r.ok) { lastError = "HTTP " + r.status; continue; }
      const text = await r.text();
      if (text && text.trim()) return text;
      lastError = "empty";
    } catch (e) { lastError = e.name === "TimeoutError" ? "timeout" : (e.message || "fetch failed"); }
  }
  throw new Error(source.name + ": " + lastError);
}

// ---------- Markdown 清理 ----------
function plain(value = "") {
  return String(value)
    .replace(/\\\|/g, "|")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\*\*|__|~~/g, "")
    .replace(/`+/g, "")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/\p{Extended_Pictographic}|\uFE0F/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

function extractLink(cell = "") {
  const s = String(cell);
  const m = s.match(/\]\((https?:[^)\s]+)\)/);
  if (m) return m[1];
  const bare = s.match(/https?:\/\/[^\s)]+/);
  return bare ? bare[0] : "";
}

// 剥离邀请/推广链接，只保留平台官方入口。
function officialUrl(raw) {
  try {
    const u = new URL(raw);
    if (!/^https?:$/.test(u.protocol) || u.username || u.password) return "";
    const first = u.pathname.split("/").filter(Boolean)[0] || "";
    const referralParam = [...u.searchParams.keys()].some(k => /^(ref|aff|invite|invite_code|aff_code|referral|code)$/i.test(k));
    if (/^(i|invite|inv|r|refer|referral|aff)$/i.test(first) || /invite|referral/i.test(u.pathname) || referralParam) {
      return u.origin + "/";
    }
    const cleanPath = u.pathname.replace(/\/+$/, "");
    return u.origin + cleanPath + "/";
  } catch { return ""; }
}

function pad(n) { return String(n).padStart(2, "0"); }

function findDates(text, now) {
  const out = new Set();
  const add = (y, m, d) => {
    y = Number(y); m = Number(m); d = Number(d);
    if (!(y >= 2020 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31)) return;
    const t = Date.UTC(y, m - 1, d, 15, 59, 59); // 北京时间当日 23:59:59
    if (!Number.isFinite(t)) return;
    out.add(t);
  };
  for (const re of [/(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/g, /(\d{4})年(\d{1,2})月(\d{1,2})日?/g]) {
    for (const m of text.matchAll(re)) add(m[1], m[2], m[3]);
  }
  const bjYear = new Date(now.getTime() + 8 * 3600000).getUTCFullYear();
  for (const m of text.matchAll(/(\d{1,2})月(\d{1,2})日/g)) {
    let t = Date.UTC(bjYear, Number(m[1]) - 1, Number(m[2]), 15, 59, 59);
    if (t < now.getTime() - 60 * 86400000) t = Date.UTC(bjYear + 1, Number(m[1]) - 1, Number(m[2]), 15, 59, 59);
    out.add(new Date(t).getUTCFullYear(), new Date(t).getUTCMonth() + 1, new Date(t).getUTCDate());
  }
  return [...out].sort((a, b) => a - b);
}

function statusOf(validity, expiresAt, now) {
  if (expiresAt) {
    if (expiresAt < now.getTime()) return "expired";
    if (expiresAt - now.getTime() <= 7 * 86400000) return "ending";
    return "active";
  }
  const v = validity || "";
  if (/以官方|以官网|以控制台|为准|待核实|未公布|未查到/.test(v)) return "unverified";
  if (/永久|长期|持续/.test(v)) return "active";
  if (/领取|开通|注册|激活|每次|每[日周月]|重置|有效期/.test(v)) return "active";
  return "unverified";
}

function hasMeaningfulStudent(text) {
  if (!text) return false;
  if (/未查到|未找到|无学生|没有学生|无校园|暂无|不适用|N\/A|none/i.test(text)) return false;
  if (/已(?:经)?(?:终止|停止|下线|结束|取消)|停止(?:接受|兑换|申请)|已下线|已过期/.test(text)) return false;
  return true;
}

function verifiedDateOf(note) {
  const m = note.match(/核实于\s*(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/)
    || note.match(/(\d{4})年(\d{1,2})月(\d{1,2})日/);
  return m ? `${m[1]}-${pad(m[2])}-${pad(m[3])}` : "";
}

// ---------- 解析社区维护的中文福利表（Part 1） ----------
function parseDomestic(markdown, now) {
  const start = markdown.search(/^##\s*Part\s*1/m);
  const body = start >= 0 ? markdown.slice(start) : markdown;
  const end = body.search(/^##\s*Part\s*2/m);
  const part = end >= 0 ? body.slice(0, end) : body;
  const blocks = part.split(/^###\s+/m).slice(1);
  const out = [];
  for (const block of blocks) {
    const firstLine = block.split("\n", 1)[0].trim();
    const heading = firstLine.match(/^\d+[.、]\s*(.+)$/);
    if (!heading) continue;
    const rows = {};
    for (const line of block.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("|")) continue;
      const cells = trimmed.replace(/^\|/, "").replace(/\|\s*$/, "").split("|");
      if (cells.length < 2) continue;
      const key = plain(cells[0]).replace(/[:\s]+$/, "");
      if (!key || /^[-:]+$/.test(key)) continue;
      rows[key] = cells.slice(1).join("|").trim();
    }
    const nameCell = rows["平台名称"] || heading[1];
    const name = plain(nameCell) || plain(heading[1]);
    if (!name) continue;
    const rawLink = extractLink(nameCell) || extractLink(heading[1]);
    const url = rawLink ? officialUrl(rawLink) : "";
    const benefit = plain(rows["注册福利"] || "");
    const validity = plain(rows["有效期"] || "");
    const referral = plain(rows["邀请/拉新奖励"] || rows["邀请奖励"] || rows["拉新奖励"] || rows["邀请福利"] || "");
    const student = plain(rows["学生福利"] || "");
    const requirement = plain(rows["前置条件"] || "");
    const note = plain(rows["备注"] || "");
    const extra = Object.entries(rows)
      .filter(([k]) => !["平台名称", "注册福利", "有效期", "邀请/拉新奖励", "邀请奖励", "拉新奖励", "邀请福利", "学生福利", "前置条件", "备注"].includes(k))
      .map(([k, v]) => `${k}：${plain(v)}`).join("；");
    // “实访核实于 2026-12-12”这类是核实日期而不是截止日期，不能当作有效期。
    const validityForDates = validity
      .replace(/(?:实访|核实于|核实|更新于|检查于|查看于|收录于)\s*\d{4}\s*[-/.年]\s*\d{1,2}\s*[-/.月]\s*\d{1,2}\s*日?/g, "");
    const dates = findDates(validityForDates, now);
    const expiresAt = dates.length ? dates[dates.length - 1] : null;
    const status = statusOf(validity, expiresAt, now);
    out.push({
      id: "cn-" + String(out.length + 1).padStart(2, "0"),
      name, url, benefit, validity,
      expiresAt: expiresAt ? new Date(expiresAt).toISOString().slice(0, 10) : "",
      status,
      referral, student, requirement, note: extra ? [note, extra].filter(Boolean).join("；") : note,
      verifiedAt: verifiedDateOf(note),
      hasStudent: hasMeaningfulStudent(student),
    });
  }
  const rank = { ending: 0, active: 1, unverified: 2, expired: 3 };
  out.sort((a, b) => (rank[a.status] ?? 9) - (rank[b.status] ?? 9) || String(b.verifiedAt).localeCompare(String(a.verifiedAt)));
  return out;
}

// ---------- 合并海外免费 API：freellm 探测状态 + mnfst 收录信息 ----------
const GLOBAL_STATUS = { operational: "ok", degraded: "partial", offline: "down", unverified: "unverified" };
function normName(name = "") {
  return String(name).toLowerCase().replace(/\([^)]*\)/g, "").replace(/[^a-z0-9]/g, "");
}

function parseGlobal(freellmRaw, mnfstRaw) {
  const freellm = freellmRaw && Array.isArray(freellmRaw.providers) ? freellmRaw.providers : null;
  const mnfst = mnfstRaw && Array.isArray(mnfstRaw.providers) ? mnfstRaw.providers : null;
  const map = new Map();
  if (freellm) for (const p of freellm) {
    const name = p.provider || p.name || "";
    const key = normName(name);
    if (!key) continue;
    map.set(key, {
      name,
      status: GLOBAL_STATUS[String(p.status || "").toLowerCase()] || "unverified",
      statusRaw: p.status || "",
      freeModels: Number.isFinite(p.free_models_count) ? p.free_models_count : null,
      probe: { ok: p.probe_ok ?? null, failing: p.probe_failing ?? null, untested: p.probe_untested ?? null },
      maxContext: Number.isFinite(p.max_context) ? p.max_context : null,
      sum: plain(p.tagline || ""),
      detail: "",
      models: [],
      country: "", flag: "",
      url: safeHttp(p.api_key_url) || safeHttp(p.url) || "",
      baseUrl: safeHttp(p.base_url) || "",
      sources: ["freellm"],
    });
  }
  if (mnfst) for (const p of mnfst) {
    const name = p.name || "";
    const key = normName(name);
    if (!key) continue;
    const models = (Array.isArray(p.models) ? p.models : []).map(m => m && (m.name || m.id)).filter(Boolean).slice(0, 8);
    const existing = map.get(key);
    const url = safeHttp(p.url) || "";
    if (existing) {
      existing.detail = plain(p.description || "");
      existing.country = p.country || existing.country;
      existing.flag = p.flag || existing.flag;
      existing.models = models;
      existing.url = existing.url || url;
      existing.baseUrl = existing.baseUrl || safeHttp(p.baseUrl);
      existing.sources.push("mnfst");
    } else {
      map.set(key, {
        name,
        status: "unverified",
        statusRaw: "",
        freeModels: null,
        probe: { ok: null, failing: null, untested: null },
        maxContext: null,
        sum: plain(p.description || ""),
        detail: plain(p.description || ""),
        models,
        country: p.country || "",
        flag: p.flag || "",
        url,
        baseUrl: safeHttp(p.baseUrl),
        sources: ["mnfst"],
      });
    }
  }
  const rank = { ok: 0, partial: 1, unverified: 2, down: 3 };
  return [...map.values()].sort((a, b) => (rank[a.status] ?? 9) - (rank[b.status] ?? 9) || (b.freeModels ?? -1) - (a.freeModels ?? -1)).map((item, i) => ({
    id: "gl-" + String(i + 1).padStart(2, "0"), ...item,
  }));
}

async function main() {
  if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true });
  const now = new Date();
  const previous = readJson(OUT);
  const sourcesOut = [];
  const sourceInfo = (id, status, count, extra = {}) => {
    const s = SOURCES[id];
    sourcesOut.push({ id, name: s.name, home: s.home, status, count, ...extra });
  };

  // 1) 社区中文福利表
  let domestic = [];
  try {
    const text = await fetchSourceText(SOURCES.cn);
    const items = parseDomestic(text, now);
    if (!items.length) throw new Error("没有解析到平台表格");
    domestic = items;
    sourceInfo("cn", "ok", items.length);
    log(`社区福利表 ${items.length} 个平台（即将到期 ${items.filter(i => i.status === "ending").length}，已结束 ${items.filter(i => i.status === "expired").length}）`);
  } catch (e) {
    if (Array.isArray(previous?.domestic) && previous.domestic.length) {
      domestic = previous.domestic.map(it => ({ ...it, stale: true }));
      sourceInfo("cn", "stale", domestic.length);
      warn("社区福利表抓取失败，沿用旧版:", e.message);
    } else {
      sourceInfo("cn", "error", 0);
      warn("社区福利表抓取失败且无旧版可沿用:", e.message);
    }
  }

  // 2) 海外免费 API（两个来源独立容错）
  let freellmData = null, mnfstData = null;
  let freellmOk = false, mnfstOk = false;
  try {
    freellmData = JSON.parse(await fetchSourceText(SOURCES.freellm));
    freellmOk = Array.isArray(freellmData.providers);
    if (!freellmOk) throw new Error("providers 字段缺失");
  } catch (e) { warn("freellm 状态目录抓取失败:", e.message); }
  try {
    mnfstData = JSON.parse(await fetchSourceText(SOURCES.mnfst));
    mnfstOk = Array.isArray(mnfstData.providers);
    if (!mnfstOk) throw new Error("providers 字段缺失");
  } catch (e) { warn("mnfst 目录抓取失败:", e.message); }

  let global = [];
  if (freellmOk || mnfstOk) {
    global = parseGlobal(freellmOk ? freellmData : null, mnfstOk ? mnfstData : null);
    sourceInfo("freellm", freellmOk ? "ok" : "error", freellmData?.summary?.total_providers ?? 0,
      freellmOk ? { updatedAt: freellmData.catalog_updated_at || "", dashboard: safeHttp(freellmData.dashboard_url) } : {});
    sourceInfo("mnfst", mnfstOk ? "ok" : "error", mnfstData?.lastUpdated ? undefined : undefined);
    // 记录 mnfst 的更新时间与入库数量
    const mn = sourcesOut[sourcesOut.length - 1];
    mn.count = Array.isArray(mnfstData?.providers) ? mnfstData.providers.length : 0;
    if (mnfstOk) mn.updatedAt = mnfstData.lastUpdated || "";
    if (!freellmOk && Array.isArray(previous?.global) && previous.global.length) {
      // 只有 freellm 失败：用旧版中的 freellm 字段补齐较难，直接沿用旧版并标注 stale 更诚实。
      global = previous.global.map(it => ({ ...it, stale: true }));
      const idx = sourcesOut.findIndex(s => s.id === "freellm");
      if (idx >= 0) sourcesOut[idx] = { ...sourcesOut[idx], status: "stale", count: previous.global.length };
    }
    log(`海外免费 API 合并 ${global.length} 家（freellm ${freellmOk ? "ok" : "失败"}，mnfst ${mnfstOk ? "ok" : "失败"}）`);
  } else if (Array.isArray(previous?.global) && previous.global.length) {
    global = previous.global.map(it => ({ ...it, stale: true }));
    sourceInfo("freellm", "stale", previous.global.length);
    sourceInfo("mnfst", "stale", previous.global.length);
    warn("海外免费 API 两个来源都失败，沿用旧版");
  } else {
    sourceInfo("freellm", "error", 0);
    sourceInfo("mnfst", "error", 0);
  }

  const out = {
    schemaVersion: 1,
    updatedAt: now.toISOString(),
    domestic,
    global,
    sources: sourcesOut,
    note: "活动、额度与探测结果会随时变化；本页为社区资料索引，参与前请打开官方页面核对条款。",
  };
  writeFileSync(OUT, JSON.stringify(out, null, 2) + "\n");
  log(`写入 ${OUT}：平台福利 ${domestic.length} 条，海外 API ${global.length} 家`,
    sourcesOut.map(s => `${s.id}=${s.status}`).join(" "));
}

main().catch(e => { warn("生成失败:", e.message); process.exit(1); });
