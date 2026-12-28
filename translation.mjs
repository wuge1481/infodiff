import {alreadyReadable,needsChinese,newsLabel} from './brief-language.mjs';
// 标题允许新闻和国际热搜共享，摘要单独匹配。只复用完全相同的原文。
function targets({ categories = [], platforms = [] }) {
  const news = categories.flatMap(c => c.subs.flatMap(s => s.items)).filter(it => it.lang === "en");
  const hot = platforms.filter(p => p.kind === "intl" && p.id !== "hf-models").flatMap(p => p.items);
  return { titles: news.concat(hot), summaries: news.filter(it => it.summary) };
}

async function translateField(items, previous, field, translateMany) {
  const zh = field + "Zh";
  const isTitle = field === "title";
  const cache = new Map();
  function remember(text, value) {
    if (text && typeof value === "string" && value.trim() && value.trim() !== text.trim() &&
        (!needsChinese(text)||/\p{Script=Han}/u.test(value))) {
      cache.set(text, isTitle?newsLabel(text,value):value);
    }
  }
  for (const item of previous) remember(item[field], item[zh]);

  // 限额只用于尚无译文的原文。超出限额的缺口也计入未翻译数。
  const texts = [...new Set(items.map(it => it[field]).filter(t => t && (isTitle ? !alreadyReadable(t) : t.length >= 20)))];
  const missing = texts.filter(text => !cache.has(text));
  const pending = isTitle ? missing : missing.slice(0, 60);
  if (pending.length) {
    const results = await translateMany(pending);
    for (const text of pending) remember(text, results.get(text));
  }

  for (const it of items) {
    it[zh] = cache.get(it[field]) || "";
    if (isTitle && (it.titleZh || "machineTranslated" in it)) it.machineTranslated = Boolean(it.titleZh);
  }
  return {
    total: texts.length,
    done: texts.filter(text => cache.has(text)).length,
    reused: texts.length - missing.length,
  };
}

export async function applyTranslation(current, previous, translateMany, loadPrior) {
  const items = targets(current);
  let old = targets(previous);
  if (loadPrior && old.titles.length && !old.titles.some(it => it.titleZh || it.summaryZh)) {
    const prior = loadPrior();
    if (prior) old = targets(prior);
  }
  const titles = await translateField(items.titles, old.titles, "title", translateMany);
  const summaries = await translateField(items.summaries, old.summaries, "summary", translateMany);
  return { titles, summaries };
}
