// 本地预览服务器(零依赖)
// 用法: node serve.mjs  然后浏览器打开 http://127.0.0.1:8787
import http from "node:http";
import { createReadStream } from "node:fs";
import { realpathSync } from "node:fs";
import { realpath, stat } from "node:fs/promises";
import { join, extname, sep } from "node:path";
import { pipeline } from "node:stream/promises";
import { pathToFileURL } from "node:url";

const defaultRoot = new URL("./site", import.meta.url);
const mime = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".gz": "application/gzip",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

function fail(res, status) {
  res.writeHead(status, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" });
  res.end(`${status} ${http.STATUS_CODES[status]}`);
}

// 浏览器有 ETag 时优先比较它。HTTP 日期只精确到秒，可能漏掉同一秒内的修改。
function unchanged(headers, etag, mtimeMs) {
  const tags = headers["if-none-match"];
  if (tags !== undefined) {
    return tags.split(",").some(tag => tag.trim() === "*" || tag.trim().replace(/^W\//, "") === etag);
  }
  return Math.floor(mtimeMs / 1000) * 1000 <= Date.parse(headers["if-modified-since"]);
}

async function serve(req, res, root) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Content-Security-Policy", "frame-ancestors 'none'; base-uri 'none'; object-src 'none'");
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
  const camera=/^\/(?:pair|screen)\.html(?:\?|$)/.test(req.url)?"(self)":"()";
  res.setHeader("Permissions-Policy", "camera="+camera+", microphone=(), geolocation=(), payment=(), usb=()");
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.setHeader("Allow", "GET, HEAD");
    return fail(res, 405);
  }
  const path = decodeURIComponent(req.url.split("?", 1)[0]);
  if (!path.startsWith("/") || /[\\:\0]/.test(path)) return fail(res, 400);
  if (path.split("/").includes("..")) return fail(res, 403);
  const file = await realpath(join(root, path === "/" ? "index.html" : path === "/account" ? "account.html" : path));
  if (!file.startsWith(root + sep)) return fail(res, 403);
  const info = await stat(file);
  if (!info.isFile()) return fail(res, 404);

  const etag = `"${info.size}-${info.mtimeMs}"`;
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("ETag", "W/" + etag);
  res.setHeader("Last-Modified", info.mtime.toUTCString());
  if (unchanged(req.headers, etag, info.mtimeMs)) {
    res.writeHead(304);
    return res.end();
  }
  res.writeHead(200, {
    "Content-Type": mime[extname(file).toLowerCase()] || "application/octet-stream",
    "Content-Length": info.size,
  });
  if (req.method === "HEAD") return res.end();
  await pipeline(createReadStream(file), res);
}

export function createPreviewServer(directory = defaultRoot) {
  const root = realpathSync.native(directory);
  return http.createServer((req, res) => {
    serve(req, res, root).catch(error => {
      if (res.destroyed || res.headersSent) return res.destroy();
      if (error instanceof URIError) return fail(res, 400);
      if (["ENOENT", "ENOTDIR", "ENAMETOOLONG"].includes(error.code)) return fail(res, 404);
      if (["EACCES", "EPERM"].includes(error.code)) return fail(res, 403);
      fail(res, 500);
    });
  });
}

if (process.argv[1] && pathToFileURL(await realpath(process.argv[1]).catch(()=>process.argv[1])).href === import.meta.url) {
  const host = process.env.INFODIFF_HOST || "127.0.0.1";
  createPreviewServer().listen(8787, host, () => console.log(`预览: http://${host}:8787`));
}
