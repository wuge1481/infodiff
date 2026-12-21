// 独立部署的可选反馈表单。只写入纯文本，不读取 KV，不调用模型，不记录来访者身份。
const REQUEST_LIMIT = 20 * 1024;
const CHAR_LIMIT = 2000;
const TTL_SECONDS = 7 * 24 * 3600;
const headers = {
  "Content-Type":"text/html; charset=utf-8",
  "Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
  "X-Content-Type-Options":"nosniff",
  "X-Frame-Options":"DENY",
  "Cache-Control":"no-store",
  // 同源表单提交需要 Origin，离开本站则不发送来源信息。
  "Referrer-Policy":"same-origin",
  "X-Robots-Tag":"noindex, nofollow",
};

const form = `
  <h1>给维护者留言</h1>
  <p>无需登录。请描述复现步骤、设备类型或建议，不要填写姓名、账号、联系方式、密钥或未公开的安全细节。</p>
  <form action="/submit" method="post" accept-charset="UTF-8" autocomplete="off">
    <label for="message">反馈内容</label>
    <textarea id="message" name="message" maxlength="2000" rows="8" required placeholder="你遇到了什么？希望怎样改进？"></textarea>
    <p class="privacy">此服务只把文字保存在维护者的私有存储中，7 天后过期。不公开留言、不接入 AI、不提供回复。网络和托管服务仍可能处理访问记录，不能保证完全匿名。</p>
    <label class="agree"><input type="checkbox" name="consent" value="yes" required>我了解保存方式，确认内容不含敏感信息。</label>
    <button type="submit">提交反馈</button>
  </form>`;

// 所有传入的文案都是固定常量，页面永不回显提交内容或异常信息。
function page(status, content, extra={}) {
  const markup = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1"><title>每日信息差 · 意见反馈</title>
  <style>
  :root{color-scheme:light dark;--fg:#142934;--muted:#436276;--line:#bed4d7;--paper:white;--bg:#edf5f4;--accent:#08665c}
  @media(prefers-color-scheme:dark){:root{--fg:#e2f2f2;--muted:#abc5c9;--line:#476969;--paper:#17292d;--bg:#0e1d21;--accent:#7ce0c7}}
  *{box-sizing:border-box} body{margin:0;padding:clamp(12px,5vw,68px) 12px;font:16px/1.65 system-ui,sans-serif;background:var(--bg);color:var(--fg)}
  main{margin:auto;max-width:610px;border:1px solid var(--line);background:var(--paper);padding:clamp(18px,5vw,42px);border-radius:18px}
  b,a{color:var(--accent)} h1{font-size:1.75rem;line-height:1.35;margin:.75em 0 .5em}
  p{color:var(--muted)}label{font-weight:600}textarea{display:block;margin-top:8px;width:100%;resize:vertical;border-radius:10px;padding:12px;font:inherit;background:var(--bg);color:inherit;border:1px solid var(--line)}
  .agree,.privacy{font-size:.92rem;font-weight:400}.agree{display:flex;gap:8px;align-items:flex-start}input{margin:5px 0 0;min-width:16px;height:16px}
  button{margin-top:22px;padding:.65em 1.25em;font:inherit;color:var(--paper);background:var(--accent);border:none;border-radius:8px;cursor:pointer}
  </style></head><body><main><b>每日信息差　/　意见反馈</b>${content}</main></body></html>`;
  return new Response(markup,{status,headers:{...headers,...extra}});
}

function error(status, text) {
  return page(status,'<h1>'+text+'</h1><a href="/">返回反馈页</a>');
}

async function readMessage(request) {
  if (!request.body) return '';
  if (Number(request.headers.get('Content-Length'))>REQUEST_LIMIT) throw new RangeError();
  const reader=request.body.getReader();
  const buffer=new Uint8Array(REQUEST_LIMIT);
  let length=0;
  for (;;) {
    const {done,value}=await reader.read();
    if (done) break;
    if (length+value.byteLength>REQUEST_LIMIT) {
      reader.cancel().catch(()=>{});
      throw new RangeError();
    }
    buffer.set(value,length);
    length+=value.byteLength;
  }
  const encoded=new TextDecoder('utf-8',{fatal:true}).decode(buffer.subarray(0,length));
  const params=new URLSearchParams(encoded);
  if ([...params.keys()].length!==2 || params.get('consent')!=='yes') return '';
  const message=(params.get('message')||'').replace(/\r\n?/g,'\n').trim();
  if (message.length>CHAR_LIMIT) throw new RangeError();
  if (/[\u0000-\u0008\u000b-\u001f\u007f\ufffd]/u.test(message)) return '';
  return message;
}

export default {
  async fetch(request,env) {
    if (env.FEEDBACK_ENABLED!=='true' || typeof env.FEEDBACK_KV?.put!=='function' ||
        typeof env.FEEDBACK_RATE_LIMITER?.limit!=='function') return error(503,'意见反馈暂未开放');
    const url=new URL(request.url);
    if (url.protocol!=='https:' || url.search) return error(400,'请直接访问安全反馈页');
    if (url.pathname==='/') return request.method==='GET' ? page(200,form) : error(405,'请求方式不支持');
    if (url.pathname==='/thanks' && request.method==='GET') {
      return page(200,'<h1>已收到，谢谢！</h1><p>可以关闭本页，回到原来的看板。</p><a href="/">再写一条</a>');
    }
    if (url.pathname!=='/submit') return error(404,'页面不存在');
    if (request.method!=='POST') return error(405,'请求方式不支持');
    const site=request.headers.get('Sec-Fetch-Site');
    if (request.headers.get('Origin')!==url.origin || (site && site!=='same-origin')) {
      return error(403,'请在本站的反馈页提交');
    }
    if (!/^application\/x-www-form-urlencoded(?:\s*;\s*charset=utf-8)?$/i.test(request.headers.get('Content-Type')||'')) {
      return error(415,'仅接收网页表单');
    }
    try {
      const result=await env.FEEDBACK_RATE_LIMITER.limit({key:'feedback-submit'});
      if (result?.success===false) return error(429,'当前留言较多，请稍后再试');
      if (result?.success!==true) return error(503,'暂时无法提交');
    } catch { return error(503,'暂时无法提交'); }
    let message;
    try { message=await readMessage(request); }
    catch (err) { return err instanceof RangeError ? error(413,'留言过长，请缩短内容') : error(400,'请核对文字编码'); }
    if (!message) return error(400,'请填写有效留言并确认保存方式');
    if (/\b(?:sk-[\w-]{20,}|AIza[\w-]{35}|gh[oprsu]_[\w-]{25,}|github_pat_[\w-]{40,}|Bearer\s+\S{15,})|-----BEGIN [A-Z ]*PRIVATE KEY-----/i.test(message)) {
      return error(400,'请移除疑似凭据后再提交');
    }
    try {
      await env.FEEDBACK_KV.put('note:'+crypto.randomUUID(),message,{expirationTtl:TTL_SECONDS});
    } catch { return error(503,'提交未确认，请稍后再试'); }
    return new Response(null,{status:303,headers:{...headers,Location:'/thanks'}});
  },
};
