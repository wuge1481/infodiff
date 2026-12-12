import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { createPreviewServer } from "../serve.mjs";

const server = createPreviewServer();
let base;
before(async () => {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => {
  server.close();
  server.closeIdleConnections?.();
});

test("预览首页和带版本号的资源，HEAD 只发送响应头", async () => {
  const home = await fetch(base);
  assert.equal(home.status, 200);
  assert.equal(await home.text(), await readFile(new URL("../site/index.html", import.meta.url), "utf8"));
  for (const [path, mime] of [
    ["/app.js", "text/javascript"], ["/data/meta.json", "application/json"],
    ["/icons/icon-192.png", "image/png"], ["/manifest.webmanifest", "application/manifest+json"],
  ]) {
    const head = await fetch(base + path + "?v=test", { method: "HEAD" });
    assert.equal(head.status, 200);
    assert.equal(head.headers.get("content-type").split(";")[0], mime);
    assert.ok(Number(head.headers.get("content-length")) > 0);
    assert.equal(await head.text(), "");
  }
});

test("未修改的文件返回 304，ETag 与日期冲突时以 ETag 为准", async () => {
  const { headers } = await fetch(base, { method: "HEAD" });
  const time = headers.get("last-modified");
  const etag = headers.get("etag");
  for (const condition of [{ "If-None-Match": `"other", ${etag}` }, { "If-Modified-Since": time }]) {
    const cached = await fetch(base, { headers: condition });
    assert.equal(cached.status, 304);
    assert.equal(cached.headers.get("etag"), etag);
    assert.equal(await cached.text(), "");
  }
  const fresh = await fetch(base, { headers: { "If-None-Match": '"other"', "If-Modified-Since": time } });
  assert.equal(fresh.status, 200);
  assert.ok(await fresh.text());
});

test("异常请求返回对应状态码，服务继续响应", async () => {
  const post = await fetch(base, { method: "POST" });
  assert.equal(post.status, 405);
  assert.equal(post.headers.get("allow"), "GET, HEAD");
  for (const [path, status] of [
    ["/%zz", 400], ["/%00", 400], ["/..%2Fserve.mjs", 403],
    ["/data/", 404], ["/missing.json", 404], ["/index.html", 200],
  ]) {
    const response = await fetch(base + path);
    assert.equal(response.status, status, path);
    await response.text();
  }
});
