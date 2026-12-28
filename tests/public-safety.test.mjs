import test from "node:test";
import assert from "node:assert/strict";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { assertPublicSite, safeError, sourceScreen, containsCredential } from "../public-safety.mjs";
import { collectNews } from "../rss.mjs";

function site(t) {
  const dir = mkdtempSync(join(tmpdir(), "infodiff-safety-"));
  t.after(() => rmSync(dir, {recursive:true, force:true}));
  const root = join(dir, "site");
  mkdirSync(join(root, "history"), {recursive:true});
  return root;
}

test("全目录检查覆盖历史和页面资源，允许普通来源链接与配置名称", t => {
  const root = site(t);
  const path = join(root, "history", "entry.json");
  writeFileSync(path, JSON.stringify({link:"https://example.org/?keyword=public", text:"输入 API Key"}));
  assert.doesNotThrow(() => assertPublicSite(root, {AI_MODEL:"public", ZHIHU_COOKIE:"lang=zh; theme=dark"}));
  for (const value of [
    "sk-" + "Z".repeat(30), "ghp_" + "A".repeat(35), "AIza" + "B".repeat(35),
    "-----BEGIN " + "RSA PRIVATE KEY-----", "Bearer " + "y".repeat(30),
    "https://example.org/path?api_key=" + "x".repeat(24),
    "https://reader:mock-password@example.org/", {apiKey:"x".repeat(24)},
  ]) {
    writeFileSync(path, JSON.stringify(value));
    assert.throws(() => assertPublicSite(root), /疑似凭据/);
  }
});

test("检查本轮实际值、URL 转义、Cookie 片段和 Basic 认证，不回显原文", t => {
  const root = site(t);
  const env = {
    STEAM_ID:"account-only", ZHIHU_COOKIE:"language=zh; session=internal-demo-session",
    AI_API_KEY:"not-a-key?=offline", REDDIT_CLIENT_ID:"offline-id", REDDIT_CLIENT_SECRET:"offline-secret",
  };
  for (const value of [env.STEAM_ID, encodeURIComponent(env.AI_API_KEY), "internal-demo-session",
    Buffer.from(env.REDDIT_CLIENT_ID + ":" + env.REDDIT_CLIENT_SECRET).toString("base64")]) {
    writeFileSync(join(root,"app.js"), value);
    assert.throws(() => assertPublicSite(root, env), error =>
      safeError(error).includes("阻止发布") && !safeError(error).includes(value));
  }
});

test("独立校验先拦截私有文件，再做业务检查", t => {
  const root = site(t);
  for (const name of ["validate.mjs","public-safety.mjs"]) {
    copyFileSync(new URL("../" + name, import.meta.url), join(root, "..", name));
  }
  writeFileSync(join(root, ".dev.vars.local"), "synthetic-marker");
  const result = spawnSync(process.execPath, ["validate.mjs"], {cwd:join(root,".."), env:{}, encoding:"utf8"});
  assert.ifError(result.error);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /私有配置/);
  assert.doesNotMatch(result.stderr, /synthetic-marker|\.dev\.vars|meta\.json/);
});

test("仅记录已知错误类型和 HTTP 状态，不附带敏感内容", () => {
  assert.equal(safeError(new Error("HTTP 429")), "HTTP 429");
  assert.equal(safeError(new Error("HTTP 403 simulated-content")), "操作失败，详细信息已隐藏");
  assert.equal(safeError(new SyntaxError("simulated-content")), "数据格式无效");
});

test("私有账号备份改名后和本机数据库都不得进入公开站点", t => {
  const root=site(t),path=join(root,'history','renamed.json');
  for(const body of [
    {format:'infodiff-account',v:1,box:'synthetic-marker'},
    {format:'infodiff-private-plan',v:1},
    {type:'infodiff-learning',version:1},
    {format:'infodiff-reader',version:1},
  ]){
    writeFileSync(path,JSON.stringify(body));
    assert.throws(()=>assertPublicSite(root),e=>/私有/.test(safeError(e))&&!safeError(e).includes('synthetic-marker'));
  }
  writeFileSync(path,'{}');
  writeFileSync(join(root,'accounts-v1.sqlite-wal'),'synthetic-marker');
  assert.throws(()=>assertPublicSite(root),/私有/);
});

test('外部疑似凭据整条隔离，安全新闻补位，快照与日志中均无原条目', async t=>{
  const guard=sourceScreen(), root=site(t);
  const sample='sk-'+'hardware-industry-news-2026';
  const privateUrl='https://example.org/'+sample;
  assert.ok(containsCredential(privateUrl));
  const candidate=(name,url,body='')=>'<item><title>'+name+'</title><link>'+url+'</link><description>'+body+'</description></item>';
  const source='<rss><channel>'+
    candidate('拦截甲',privateUrl)+candidate('拦截乙','https://example.org/b','Bearer '+'Y'.repeat(25))+
    candidate('公开行业资讯','https://example.org/a')+candidate('行业解读','https://example.org/c')+
    '</channel></rss>';
  const messages=[],log=m=>messages.push(m);
  const feeds=[{name:'技术',url:'https://example.org/rss'}];
  const news=await collectNews([{id:'demo',subs:[{id:'tech',feeds}]}],
    {accept:guard.accept,readText:async()=>source,limit:2,log,warn:log});
  const group=news[0].subs[0];
  assert.deepEqual(group.items.map(i=>i.title),['公开行业资讯','行业解读']);
  assert.equal(group.sources[0].count,2);
  assert.equal(group.sources[0].kept,2);
  assert.equal(guard.check(),2);
  assert.doesNotMatch(JSON.stringify([messages,news]),/拦截甲|拦截乙|hardware-industry|Y{25}/);
  const file=join(root,'news.json');
  writeFileSync(file,JSON.stringify(news));
  assert.doesNotThrow(()=>assertPublicSite(root));
  writeFileSync(file,JSON.stringify({url:privateUrl}));
  assert.throws(()=>assertPublicSite(root),/已阻止发布/);
});

test('外部条目命中真实配置时，即使已被过滤也必须停止，不泄露命中值', ()=>{
  const marker='demo-private-value?=',guard=sourceScreen({REDDIT_CLIENT_SECRET:marker});
  assert.equal(guard.accept({url:'https://example.org/?q='+encodeURIComponent(marker)}),false);
  assert.equal(guard.accept({title:'公开资料'}),true);
  assert.throws(guard.check,e=>/已阻止发布/.test(safeError(e))&&!/demo-private/.test(safeError(e)));
});
