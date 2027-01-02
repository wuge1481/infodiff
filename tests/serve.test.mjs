import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { runInNewContext } from "node:vm";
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

test("模拟 PWA 安装，核对入口、模块和图标都在预缓存内", async () => {
  const sw = await (await fetch(base + "/sw.js")).text();
  const events = {};
  const files = new Map();
  const self = {
    registration: { scope: base + "/" },
    addEventListener(name, fn) { events[name] = fn; },
    skipWaiting() {},
  };
  const cache = {
    async put(request, response) { files.set(request.url, await response.text()); },
    async addAll(requests) {
      for (const { url } of requests) {
        assert.equal(new URL(url).origin, base);
        const response = await fetch(url);
        assert.equal(response.status, 200, url);
        const body = await response.arrayBuffer();
        assert.ok(body.byteLength, url);
        files.set(url, new TextDecoder().decode(body));
      }
    }
  };
  let version;
  const caches = { async open(key) { version = key.match(/-v(\d+)$/)?.[1]; return cache; } };
  runInNewContext(sw, {self, caches, URL, Request, fetch});
  let pending;
  events.install({waitUntil(promise) { pending = promise; }});
  await pending;
  assert.ok(version, "缺少缓存版本");
  const check = (path, parent) => {
    const url = new URL(path, parent);
    url.hash=''; // A fragment is never part of the HTTP request or Cache API key.
    assert.ok(files.has(url.href), `未预缓存 ${url.href}`);
    if (url.searchParams.has("v")) assert.equal(url.searchParams.get("v"), version, path);
  };
  const html = files.get(base + "/index.html");
  assert.ok(html && html === files.get(base + "/"));
  for (const [,path] of html.matchAll(/(?:href|src)=["'](\.\/[^"']+)["']/g)) check(path,base);
  for (const [url,body] of files) {
    if (new URL(url).pathname.endsWith(".js")) {
      for (const [,path] of body.matchAll(/from\s+["'](\.\.?\/[^"']+)["']/g)) check(path,url);
    } else if (new URL(url).pathname.endsWith(".webmanifest")) {
      for (const icon of JSON.parse(body).icons) check(icon.src,url);
    }
  }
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

test("首页与目录缓存版本不一致时只安装匹配的版本，两者均过时则保留原工作线程", async () => {
  const sw = await readFile(new URL('../site/sw.js',import.meta.url),'utf8');
  const current = await readFile(new URL('../site/index.html',import.meta.url),'utf8');
  const account = await readFile(new URL('../site/account.html',import.meta.url),'utf8');
  const plan = await readFile(new URL('../site/plan.html',import.meta.url),'utf8');
  const games = await readFile(new URL('../site/games.html',import.meta.url),'utf8');
  const bench = await readFile(new URL('../site/benchlm.html',import.meta.url),'utf8');
  const screen = await readFile(new URL('../site/screen.html',import.meta.url),'utf8');
  const pair = await readFile(new URL('../site/pair.html',import.meta.url),'utf8');
  const old = current.replace(/app\.js\?v=\d+/, 'app.js?v=0');
  for (const good of ['/index.html','/',null,'mixed-plan','mixed-account','mixed-pair','mixed-screen','mixed-games','mixed-bench']) {
    let install, pending, activated=false;
    const pages=new Map();
    const self={
      registration:{scope:base+'/'},
      addEventListener(event, fn) { if(event==='install') install=fn; },
      skipWaiting() { activated=true; }
    };
    const caches={open:async()=>({
      async addAll(list) {
        assert.ok(list.every(r=>!['/','/index.html'].includes(new URL(r.url).pathname)));
      },
      async put(r,response){ pages.set(new URL(r.url).pathname,await response.text()); }
    })};
    const mock=async r=>{
      const path=new URL(r.url).pathname;
      if(path==='/games.html')return new Response(good==='mixed-games'?old:games);
      if(path==='/benchlm.html')return new Response(good==='mixed-bench'?old:bench);
      if(path==='/screen.html')return new Response(good==='mixed-screen'?old:screen);
      if(path==='/pair.html')return new Response(good==='mixed-pair'?old:pair);
      if(path==='/plan.html')return new Response(good==='mixed-plan'?old:plan);
      if(path==='/account.html')return new Response(good==='mixed-account'?old:account);
      return new Response(good?.startsWith('mixed-')||path===good?current:old);
    };
    runInNewContext(sw,{self,caches,URL,Request,fetch:mock});
    install({waitUntil(p){pending=p;}});
    if (good?.startsWith('mixed-')) {
      await assert.rejects(pending,good==='mixed-bench'?/原榜页版本/:good==='mixed-games'?/游戏库页版本/:good==='mixed-account'?/账号页版本/:good==='mixed-pair'?/扫码页版本/:good==='mixed-screen'?/确认页版本/:/私人页版本/);
      assert.equal(activated,false);
      assert.equal(pages.size,0);
    } else if (good) {
      await pending;
      assert.equal(pages.get('/plan.html'),plan);
      assert.equal(pages.get('/account.html'),account);
      assert.equal(pages.get('/pair.html'),pair);
      assert.equal(pages.get('/screen.html'),screen);
      assert.equal(pages.get('/games.html'),games);
      assert.equal(pages.get('/benchlm.html'),bench);
      assert.equal(pages.get('/'),current);
      assert.equal(pages.get('/index.html'),current);
      assert.equal(activated,true);
    } else {
      await assert.rejects(pending,/首页版本/);
      assert.equal(pages.size,0);
      assert.equal(activated,false);
    }
  }
});

test("离线账号短链接和完整链接共用已验证页面，不缓存同步请求", async () => {
  const sw = await readFile(new URL('../site/sw.js',import.meta.url),'utf8');
  const scope = base + '/infodiff/';
  let handler;
  const self = {registration:{scope},addEventListener(name,fn){ if(name==='fetch')handler=fn; }};
  const matches=[];
  const caches={open:async()=>({
    async match(request){
      matches.push(request.href);
      return new Response('account');
    }
  })};
  runInNewContext(sw,{self,caches,URL,Request,fetch(){throw Error('offline')}});
  function visit(path,method='GET',mode='navigate'){
    let result;
    handler({request:{url:scope+path,method,mode},respondWith(p){result=p;}});
    return result;
  }
  for(const page of ['account','account.html','account?from=bookmark']){
    const answer=await visit(page);
    assert.equal(await answer.text(),'account');
  }
  assert.equal(matches.length,3);
  assert.equal(new Set(matches).size,1);
  assert.match(matches[0].slice(scope.length),/^account\.html\?v=\d+$/);
  assert.equal(visit('account','GET','cors'),undefined);
  assert.equal(visit('account/other'),undefined);
  assert.equal(visit('v1/account','POST','cors'),undefined);
  assert.equal(matches.length,3);
});

test('本机和自托管站点支持旧账号书签，扫码相机只在两个入口允许',async()=>{
  const short=await fetch(base+'/account?from=bookmark');
  assert.equal(short.status,200);
  assert.equal(await short.text(),await (await fetch(base+'/account.html')).text());
  for(const path of ['/account','/','/plan.html','/screen.html?v=52','/games.html','/pair.html']){
    const r=await fetch(base+path);
    assert.equal(r.headers.get('x-frame-options'),'DENY');
    assert.match(r.headers.get('content-security-policy'),/frame-ancestors 'none'/);
    const header=r.headers.get('permissions-policy');
    assert.ok(header.includes(/screen|pair/.test(path)?'camera=(self)':'camera=()'));
    assert.ok(header.includes('microphone=()'));
  }
});
