// 每周给「计算机通识」板块补充新概念与新题（覆盖 AI 专题与计算机基础；需模型配置；失败不改动现有数据）。
// 由 GitHub Actions 在抓取后执行；7 天内已更新则跳过。
import { readFileSync, writeFileSync } from "node:fs";
import { createGenerator } from "./generation.mjs";

const FILE = "site/data/learn.json";
const WEEK = 7 * 86400000;
const MAX_CONCEPTS = 120;
const MAX_QUIZ = 80;

async function send(url, { method = "POST", headers = {}, body, timeoutMs = 120000 } = {}) {
  const res = await fetch(url, { method, headers, body, signal: AbortSignal.timeout(timeoutMs), redirect: "error" });
  if (!res.ok) throw new Error("HTTP " + res.status);
  return await res.text();
}

const generator = createGenerator(process.env, send);
if (!generator.enabled) { console.log("learn-update: 未启用模型，跳过"); process.exit(0); }

let data;
try { data = JSON.parse(readFileSync(FILE, "utf8")); } catch { console.log("learn-update: 读取 learn.json 失败，跳过"); process.exit(0); }

const updatedAt = Date.parse((data.updatedAt || "") + "T00:00:00Z");
if (Number.isFinite(updatedAt) && Date.now() - updatedAt < WEEK) { console.log("learn-update: 7 天内已更新，跳过"); process.exit(0); }

const areas = (data.areas || []).map(a => a.id);
const areaInfo = (data.areas || []).map(a => ({
  id: a.id, name: a.name, desc: a.desc || "", group: a.group || "",
  count: (data.concepts || []).filter(c => c.area === a.id).length,
}));
const existingTerms = new Set((data.concepts || []).map(c => String(c.term || "").toLowerCase().trim()));
const conceptIds = new Set((data.concepts || []).map(c => c.id));
const quizIds = new Set((data.quiz || []).map(q => q.id));
const roomC = Math.max(0, MAX_CONCEPTS - (data.concepts || []).length);
const roomQ = Math.max(0, MAX_QUIZ - (data.quiz || []).length);
if (!roomC && !roomQ) { console.log("learn-update: 题库/概念已达上限，跳过"); process.exit(0); }

const system = "你是计算机通识课程编辑（覆盖 AI 专题与计算机基础：网络、安全、硬件、操作系统、编程、算法等）。根据已有概念与各领域覆盖数量（areas[].count），优先从概念较少的领域补充 4 个全新的计算机通识概念卡（term 不能与已有重复，尽量覆盖至少 2 个不同领域），并补充 4 道全新选择题（紧扣这些概念或常见 AI / 计算机通识知识）。面向想学计算机通识的普通人，中文、通俗、准确、不编造。只输出严格 JSON。";
const user = JSON.stringify({
  areas: areaInfo,
  existingTerms: [...existingTerms].slice(0, 120),
  output: {
    concepts: [{ id: "kebab-case 唯一英文 id", term: "中文名（English）", area: "areas 之一的 id", level: 1, oneLiner: "一句话解释", analogy: "生活化类比", detail: "补充说明", why: "为什么重要", example: "例子", related: [] }],
    quiz: [{ id: "q-唯一id", q: "题干", options: ["A", "B", "C", "D"], answer: 0, explain: "解析", area: "areas 之一的 id", concept: "对应概念 id" }],
  },
});
let out;
try { out = await generator.generate(system, user, 3200); } catch (e) { console.log("learn-update: 模型生成失败，保留现有内容: " + e.message); process.exit(0); }

const str = (v, max = 400) => typeof v === "string" ? v.trim().slice(0, max) : "";
const addedC = [], addedQ = [];
for (const c of Array.isArray(out?.concepts) ? out.concepts : []) {
  const id = str(c?.id, 40).toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/^-+|-+$/g, "");
  const term = str(c?.term, 60);
  if (!id || !term || conceptIds.has(id) || existingTerms.has(term.toLowerCase())) continue;
  if (!areas.includes(c?.area)) continue;
  const level = [1, 2, 3].includes(Number(c?.level)) ? Number(c.level) : 1;
  const item = {
    id, term, area: c.area, level,
    oneLiner: str(c.oneLiner, 120), analogy: str(c.analogy, 200), detail: str(c.detail, 400),
    why: str(c.why, 200), example: str(c.example, 260),
    related: (Array.isArray(c.related) ? c.related : []).map(x => str(x, 40)).filter(Boolean).slice(0, 4),
  };
  if (!item.oneLiner || !item.analogy || !item.detail) continue;
  conceptIds.add(id); existingTerms.add(term.toLowerCase()); addedC.push(item);
  if (addedC.length >= 4) break;
}
for (const q of Array.isArray(out?.quiz) ? out.quiz : []) {
  const id = str(q?.id, 40).toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/^-+|-+$/g, "");
  const text = str(q?.q, 200);
  const opts = (Array.isArray(q?.options) ? q.options : []).map(x => str(x, 120)).filter(Boolean);
  const answer = Number(q?.answer);
  if (!id || !text || opts.length !== 4 || !Number.isInteger(answer) || answer < 0 || answer > 3 || quizIds.has(id)) continue;
  if (!areas.includes(q?.area)) continue;
  const concept = str(q?.concept, 40);
  quizIds.add(id);
  addedQ.push({ id, q: text, options: opts, answer, explain: str(q?.explain, 300), area: q.area, ...(conceptIds.has(concept) ? { concept } : {}) });
  if (addedQ.length >= 4) break;
}
const newC = addedC.slice(0, roomC), newQ = addedQ.slice(0, roomQ);
if (!newC.length && !newQ.length) { console.log("learn-update: 本轮没有通过校验的新内容，保留现有内容"); process.exit(0); }

data.concepts = (data.concepts || []).concat(newC);
data.quiz = (data.quiz || []).concat(newQ);
data.updatedAt = new Date().toISOString().slice(0, 10);
writeFileSync(FILE, JSON.stringify(data, null, 2));
console.log(`learn-update: 新增 ${newC.length} 个概念 / ${newQ.length} 道题（共 ${data.concepts.length} 概念 / ${data.quiz.length} 题）`);
