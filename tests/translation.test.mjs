import test from "node:test";
import assert from "node:assert/strict";
import { applyTranslation } from "../translation.mjs";

const feed = (news, hot = []) => ({
  categories: [{ subs: [{ items: news }] }],
  platforms: [{ kind: "intl", items: hot }],
});
const original = { lang: "en", title: "Title", summary: "The original summary text", url: "https://example.org" };
const saved = { ...original, titleZh: "标题", summaryZh: "摘要", machineTranslated: true };

test("同一原文复用新闻、热搜译文，完全命中时不调用翻译", async () => {
  const article = { ...original, url: "https://example.org/next" };
  const hot = { title: "Title" };
  const stats = await applyTranslation(feed([article], [hot]), feed([saved]), assert.fail, assert.fail);
  assert.deepEqual(stats.titles, { total: 1, done: 1, reused: 1 });
  assert.deepEqual(stats.summaries, stats.titles);
  assert.equal(article.summaryZh, "摘要");
  assert.equal(article.titleZh, "标题");
  assert.equal(hot.titleZh, "标题");
  assert.equal(hot.machineTranslated, true);
});

test("上轮译文全空时可从再前一轮恢复，缺少历史则正常发起翻译", async () => {
  const article = { ...original };
  const empty = feed([{ ...original, titleZh: "", summaryZh: "" }]);
  await applyTranslation(feed([article]), empty, assert.fail, () => feed([saved]));
  assert.deepEqual(article, saved);
  const stats = await applyTranslation(feed([{ ...original }]), empty, async () => new Map(), () => null);
  assert.equal(stats.titles.done, 0);
  assert.equal(stats.summaries.done, 0);
});

test("相同网址的标题和摘要独立失效，接口失败保留未变字段，重复项只请求一次", async () => {
  const renamed = { ...original, title: "Title!", machineTranslated: true };
  const updated = { ...original, summary: original.summary + "!" };
  const carried = { ...saved };
  const calls = [];
  const stats = await applyTranslation(
    feed([renamed, updated, carried], [{ title: renamed.title }]), feed([carried]),
    async texts => { calls.push(texts); return new Map([[texts[0], ""]]); }
  );
  assert.deepEqual(calls, [[renamed.title], [updated.summary]]);
  assert.deepEqual(stats.titles, { total: 2, done: 1, reused: 1 });
  assert.deepEqual(stats.summaries, stats.titles);
  assert.deepEqual(carried, saved);
  assert.equal(renamed.machineTranslated, false);
  assert.equal(renamed.titleZh, "");
  assert.equal(renamed.summaryZh, "摘要");
  assert.equal(updated.titleZh, "标题");
  assert.equal(updated.summaryZh, "");
});

test("首轮跳过中文、国内榜单和短摘要，空白译文与原文回显不算成功", async () => {
  const zh = { lang: "zh", title: "国内" };
  const article = { ...original, summary: "short", machineTranslated: false };
  const hot = { title: "Latest" };
  const current = feed([zh, article], [hot]);
  current.platforms.push({ kind: "local", items: [zh] });
  const stats = await applyTranslation(current, {}, async texts => {
    assert.deepEqual(texts, [article.title, hot.title]);
    return new Map([[article.title, "新标题"], [hot.title, hot.title]]);
  });
  assert.deepEqual(stats.titles, { total: 2, done: 1, reused: 0 });
  assert.equal(stats.summaries.total, 0);
  assert.equal(article.machineTranslated, true);
  assert.equal(hot.titleZh, "");
  assert.equal(zh.titleZh, undefined);
});

test("摘要限额按未命中条目计算，超过限额的缺口计入统计", async () => {
  const items = Array.from({ length: 62 }, (_, i) => ({ ...original, summary: original.summary + i }));
  const old = feed([{ ...saved, summary: items[0].summary }, { ...items[1], summaryZh: "  " }]);
  const stats = await applyTranslation(feed(items), old, async texts => {
    assert.deepEqual(texts, items.slice(1, 61).map(it => it.summary));
    return new Map(texts.map(t => [t, "新摘要"]));
  });
  assert.deepEqual(stats.summaries, { total: 62, done: 61, reused: 1 });
  assert.equal(items[0].summaryZh, "摘要");
  assert.equal(items[61].summaryZh, "");
});
