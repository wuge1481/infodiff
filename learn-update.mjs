// 每周给「计算机通识」板块补充新概念与新题。未启用、生成失败或内容无效时保留原文件。
import { existsSync, readFileSync, realpathSync, renameSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { createGenerator } from "./generation.mjs";

const WEEK = 7 * 86400000;
// Bound a single generation, never the lifetime collection. The model only gets
// a rotating sample. Validation still checks every archived term, id and question.
const BATCH = 4;
const CONTEXT = 64;
const str = (v, max) => typeof v === "string" ? v.trim().slice(0, max) : "";
const key = text => text.normalize("NFKC").toLowerCase().replace(/\s+/g, "");
const idOf = v => str(v, 40).toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/^-+|-+$/g, "");
const list = v => Array.isArray(v) ? v : [];
const titleKey = text => key(text).replace(/[\p{P}\p{Z}]/gu, "");

function context(data, day) {
  const counts = new Map(data.areas.map(a => [a.id, {id:a.id, name:str(a.name,50), count:0, questions:0}]));
  for (const c of data.concepts) if (counts.has(c.area)) counts.get(c.area).count++;
  for (const q of data.quiz) if (counts.has(q.area)) counts.get(q.area).questions++;
  const areas = [...counts.values()].sort((a,b)=>a.count-b.count || a.questions-b.questions);
  const {concepts,quiz} = data;
  const selected = new Set(concepts.slice(-16));
  const addWindow = (items, n) => {
    if (!items.length) return;
    const start = (day * Math.min(7, n)) % items.length;
    for (let i=0; i<Math.min(n, items.length) && selected.size<CONTEXT; i++) {
      selected.add(items[(start+i)%items.length]);
    }
  };
  for (const a of areas.slice(0,4)) addWindow(concepts.filter(c => c.area===a.id),8);
  addWindow(concepts, CONTEXT);
  return {
    areas,
    existingTerms: [...selected].map(({id,term}) => ({id,term:str(term,60)})),
    recentQuestions: quiz.slice(-10).map(q=>str(q.q,120)),
  };
}

async function send(url, { method = "POST", headers = {}, body, timeoutMs = 120000 } = {}) {
  const res = await fetch(url, { method, headers, body, signal: AbortSignal.timeout(timeoutMs), redirect: "error" });
  if (!res.ok) throw new Error("HTTP " + res.status);
  return await res.text();
}

export async function updateLearn({
  file = "site/data/learn.json", generator = createGenerator(process.env, send), now = Date.now(),
} = {}) {
  if (!generator.enabled) return console.log("learn-update: 未启用模型，跳过");
  let data;
  try { data = JSON.parse(readFileSync(file, "utf8")); }
  catch { return console.log("learn-update: 读取 learn.json 失败，跳过"); }
  if (!list(data?.areas).length || !Array.isArray(data.concepts) || !Array.isArray(data.quiz)) {
    return console.log("learn-update: 课程结构无效，跳过");
  }
  const today = new Date(now + 8 * 3600000).toISOString().slice(0, 10);
  if (Date.parse(today) - Date.parse(data.updatedAt) < WEEK) return console.log("learn-update: 7 天内已更新，跳过");
  if (Array.isArray(data.rotation) && data.rotation.at(-1)?.since >= today) return console.log("learn-update: 已登记当日或更晚批次，跳过");

  const areas = new Set(data.areas.map(a => a.id));
  const conceptIds = new Set(data.concepts.map(c => c.id));
  const quizIds = new Set(data.quiz.map(q => q.id));
  const terms = new Set(data.concepts.map(c => titleKey(c.term)));
  const questions = new Set(data.quiz.map(q => titleKey(q.q)));
  const system = `你是计算机通识课程编辑。优先从覆盖少的领域补充 ${BATCH} 张全新概念卡，尽量覆盖至少 2 个不同领域，并补充 ${BATCH} 道全新选择题。输入仅列出部分已有概念和近期题干，勿改写旧题凑数。优先给新概念配实际情境题。每题有四个不同选项，answer 是从 0 开始的正确选项索引，concept 必须引用已列出或本轮新增的概念 id。中文、通俗、准确、不编造。只输出严格 JSON。`;
  const user = JSON.stringify({
    ...context(data, Math.floor(Date.parse(today)/86400000)),
    output: {
      concepts: [{ id: "kebab-case 唯一英文 id", term: "中文名（English）", area: "areas 之一的 id", level: 1, oneLiner: "一句话解释", analogy: "生活化类比", detail: "补充说明", why: "为什么重要", example: "例子", related: [] }],
      quiz: [{ id: "q-唯一id", q: "题干", options: ["A", "B", "C", "D"], answer: 0, explain: "解析", area: "areas 之一的 id", concept: "对应概念 id" }],
    },
  });
  let out;
  try { out = await generator.generate(system, user, 3200); }
  catch { return console.log("learn-update: 模型生成失败，保留现有内容"); }

  const addedC = [], addedQ = [];
  for (const c of list(out?.concepts)) {
    if (addedC.length >= BATCH) break;
    const id = idOf(c?.id), term = str(c?.term, 60);
    if (!id || !titleKey(term) || conceptIds.has(id) || terms.has(titleKey(term)) || !areas.has(c.area)) continue;
    const level = [1, 2, 3].includes(c.level) ? c.level : 1;
    const item = {
      id, term, area: c.area, level,
      oneLiner: str(c.oneLiner, 120), analogy: str(c.analogy, 200), detail: str(c.detail, 400),
      why: str(c.why, 200), example: str(c.example, 260),
      related: [...new Set(list(c.related).map(idOf))],
    };
    if (!item.oneLiner || !item.analogy || !item.detail || !item.why || !item.example) continue;
    conceptIds.add(id);
    terms.add(titleKey(term));
    addedC.push(item);
  }
  for (const c of addedC) c.related = c.related.filter(id => id !== c.id && conceptIds.has(id)).slice(0, 4);
  for (const q of list(out?.quiz)) {
    if (addedQ.length >= BATCH) break;
    const id = idOf(q?.id), text = str(q?.q, 200), explain = str(q?.explain, 300);
    if (!id || !titleKey(text) || !explain || quizIds.has(id) || questions.has(titleKey(text)) || !areas.has(q.area)) continue;
    const options = list(q.options).map(x => str(x, 120));
    const answer = q.answer, concept = idOf(q.concept);
    if (options.length !== 4 || options.some(o => !o) || new Set(options.map(key)).size !== 4) continue;
    if (!Number.isInteger(answer) || answer < 0 || answer > 3 || !conceptIds.has(concept)) continue;
    quizIds.add(id);
    questions.add(titleKey(text));
    addedQ.push({ id, q: text, options, answer, explain, area: q.area, concept });
  }
  if (!addedC.length && !addedQ.length) return console.log("learn-update: 本轮没有通过校验的新内容，保留现有内容");

  data.concepts.push(...addedC);
  data.quiz.push(...addedQ);
  if(Array.isArray(data.rotation)){
    data.rotation.push({since:today,concepts:addedC.map(item=>item.id),quiz:addedQ.map(item=>item.id)});
  }
  data.updatedAt = today;
  writeFileSync(file + ".tmp", JSON.stringify(data, null, 2));
  renameSync(file + ".tmp", file);
  console.log(`learn-update: 新增 ${addedC.length} 个概念 / ${addedQ.length} 道题（共 ${data.concepts.length} 概念 / ${data.quiz.length} 题）`);
}

if (process.argv[1] && existsSync(process.argv[1]) && pathToFileURL(realpathSync.native(process.argv[1])).href === import.meta.url) {
  await updateLearn();
}
