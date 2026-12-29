// 公开目录会进入 Git 历史和 Pages。拦截时不向日志写入路径、正文或凭据片段。
import { lstatSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";

class PublicationError extends Error {}

const privateFile = /^(?:\.env(?:\..*)?|\.dev\.vars(?:\..*)?|\.wrangler|\.git|\.npmrc|\.netrc|Steam-Link\.json|install\.sql|id_(?:rsa|dsa|ecdsa|ed25519)|credentials\.json|.*\.(?:pem|key|p12|pfx|jks|sqlite3?(?:-(?:wal|shm|journal))?))$/i;
const credentialPatterns = [
  /-----BEGIN (?:[A-Z0-9]+ )?PRIVATE KEY-----/,
  /\b(?:sk-[\w-]{20,}|AIza[\w-]{35}|(?:AKIA|ASIA)[A-Z0-9]{16}|gh[oprsu]_[\w-]{25,}|github_pat_[\w-]{40,}|hf_[\w-]{26,})/,
  /\b(?:Bearer|Basic)\s+[\w.+/~-]{16,}={0,2}/i,
  /\b(?:xai-[A-Za-z0-9]{28,}|xox[baprs]-[0-9a-zA-Z-]{30,}|glpat-[A-Za-z0-9_-]{20,})/,
  /\b(?:worker[_-]?(?:access[_-]?)?token|proxy[_-]?(?:key|token|auth)|token|secret)["']?\s*[:=]\s*["'][a-zA-Z0-9.+_/%~-]{12,}={0,2}["']/i,
  /(?:[?&#]|&amp;|%3[fF]|%26)(?:auth(?:orization)?|token|access[_-]?token|proxy[_-]?(?:key|token)|api[_-]?key|secret|client[_-]?secret|password|x-amz-(?:signature|credential))(?:=|%3d)[\w.%+~/=-]{10,}/i,
  /https?:\/\/[^/:@"'\s]{6,128}@[^/:\s"']+/i,
  /(?:^|[^\w])(?:[\w-]{0,24}api[_-]?key|client[_-]?secret|access[_-]?token|refresh[_-]?token|password|steam[_-]?id)["']?\s*[:=]\s*["'][\w.+/%=-]{12,}["']/i,
  /[?&](?:api[_-]?key|key|access[_-]?token|client[_-]?secret|password|steamid)=[\w.%+-]{12,}/i,
  /https?:\/\/[^/:@\s"']{1,128}:[^/@\s"']{4,256}@/i,
];

// 抓取时额外比对本轮实际使用的值。模型名、公开 API 地址不属于凭据。
function privateValues(env) {
  const values = new Set();
  function add(raw) {
    const value = raw?.trim();
    if (!value || value.length < 8) return;
    values.add(value);
    values.add(encodeURIComponent(value));
    values.add(JSON.stringify(value).slice(1, -1));
  }
  for (const name of ["AI_API_KEY", "DEEPSEEK_API_KEY", "STEAM_API_KEY", "STEAM_ID",
    "LIBRARY_UPLOAD", "LIBRARY_CONTENT", "INFODIFF_LIBRARY_UPLOAD", "INFODIFF_LIBRARY_CONTENT",
    "REDDIT_CLIENT_ID", "REDDIT_CLIENT_SECRET", "REDDIT_COOKIE", "ZHIHU_COOKIE",
    "WORKER_ACCESS_TOKEN", "PROXY_TOKEN", "AI_PROXY_TOKEN", "CLOUDFLARE_API_TOKEN", "GITHUB_TOKEN"]) add(env[name]);
  if (env.REDDIT_CLIENT_ID && env.REDDIT_CLIENT_SECRET) {
    add(Buffer.from(env.REDDIT_CLIENT_ID + ":" + env.REDDIT_CLIENT_SECRET).toString("base64"));
  }
  for (const cookie of [env.REDDIT_COOKIE, env.ZHIHU_COOKIE]) {
    for (const part of cookie?.split(";") || []) {
      // 不把语言、主题、短数字等常见偏好值当作会话令牌。
      const value = part.slice(part.indexOf("=") + 1).trim();
      if (value.length >= 16) add(value);
    }
  }
  return [...values];
}

export const containsCredential=content=>credentialPatterns.some(re=>re.test(content));

// 在选稿及调用翻译服务前隔离整条外部输入，不能通过删除参数来猜测公开链接。
// 上游异常可能被单个采集器捕获。命中本轮实际配置时记住它，在采集器外终止整轮。
export function sourceScreen(env = {}) {
  const secrets = privateValues(env);
  let unsafe = false, skipped = 0;
  return {
    accept(item) {
      const text = JSON.stringify(item);
      if (!text) return false;
      if (secrets.some(value => text.includes(value))) {
        unsafe = true;
        return false;
      }
      if (!containsCredential(text)) return true;
      skipped++;
      return false;
    },
    check() {
      if (unsafe) throw new PublicationError("采集内容含疑似凭据，已阻止发布，请在本地排查");
      return skipped;
    }
  };
}

export function assertPublicSite(directory,env={}){
  inspect(directory,env,false);
}
// Only the archive reader may accept a pre-v48 Steam file as INPUT. It
// removes myGames before copying. All destinations use assertPublicSite.
export function assertSnapshotSource(directory,env={}){
  inspect(directory,env,true);
}
function inspect(directory,env,historicalInput) {
  const secrets = privateValues(env);
  const checkText = content => secrets.some(value => content.includes(value)) || containsCredential(content);
  function visit(path) {
    const stat = lstatSync(path);
    if (stat.isDirectory()) {
      for (const name of readdirSync(path)) {
        if (privateFile.test(name)) throw new PublicationError("公开目录含私有配置或密钥文件，已阻止发布");
        visit(join(path, name));
      }
      return;
    }
    if (!stat.isFile()) throw new PublicationError("公开目录含链接或特殊文件，已阻止发布");
    const data = readFileSync(path);
    if (data.subarray(0,16).toString('ascii')==='SQLite format 3\0')
      throw new PublicationError("公开目录含私有数据库，已阻止发布");
    if (/"(?:format|type)"\s*:\s*"infodiff-(?:account|private-plan|reader|learning|steam-link)"/.test(data.toString("utf8")))
      throw new PublicationError("公开目录含私有备份，已阻止发布");
    if (/[\\/]steam\.json$/i.test(path)) {
      let record;
      try { record=JSON.parse(data.toString("utf8")); }
      catch { throw new PublicationError("公开商店数据格式错误，已阻止发布"); }
      if (!historicalInput&&record?.myGames!=null) throw new PublicationError("公开商店混入私人库，已阻止发布");
    }
    if (path.endsWith(".json.gz")) {
      let plain;
      try { plain = gunzipSync(data, {maxOutputLength: 8 * 1024 * 1024}).toString("utf8"); }
      catch { throw new PublicationError("公开目录含无效或过大的压缩分卷，已阻止发布"); }
      if (checkText(plain)||/"format"\s*:\s*"infodiff-steam-link"/.test(plain)) throw new PublicationError("公开目录含疑似凭据，已阻止发布，请在本地排查");
    }
    if (checkText(data.toString("utf8"))) {
      throw new PublicationError("公开目录含疑似凭据，已阻止发布，请在本地排查");
    }
  }
  visit(directory);
}

// 不回显第三方错误、JSON 解析片段、请求参数或调用堆栈。
export function safeError(error) {
  if (error instanceof PublicationError || /^HTTP [45]\d{2}$/.test(error?.message)) return error.message;
  if (error?.name === "AbortError" || error?.name === "TimeoutError") return "请求超时或已取消";
  if (error instanceof SyntaxError) return "数据格式无效";
  if (["ENOENT", "EACCES", "ENOSPC", "EPERM"].includes(error?.code)) return "文件操作失败 " + error.code;
  return "操作失败，详细信息已隐藏";
}
