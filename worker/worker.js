// ============================================================
// 知隙 · AI 代理 Worker (Cloudflare Workers, 免费)
// 功能: ① 基于当天数据的问答(/chat) ② 单条新闻 AI 详解(/explain)
// 安全: 所有 key 只存 Worker 环境变量, 前端只提交问题/新闻ID
// 部署步骤:
//   1. dash.cloudflare.com → Workers 与 Pages → 创建 Worker
//   2. 粘贴本文件, 部署
//   3. 设置环境变量(必填至少一个 AI 服务的 key):
//        DEEPSEEK_API_KEY        DeepSeek key
//        KIMI_API_KEY            Moonshot Kimi key (可选)
//        CUSTOM_BASE_URL / CUSTOM_API_KEY / CUSTOM_MODEL  自定义 OpenAI 兼容接口 (可选)
//        ALLOW_ORIGIN            默认 https://wuge1481.github.io
//   4. 把 Worker 地址(如 https://xxx.workers.dev)填到网页「问 AI」的 🔑 设置里
// ============================================================

const DATA_BASE = "https://wuge1481.github.io/infodiff/data";

function allow(env) {
  return (env.ALLOW_ORIGIN || "https://wuge1481.github.io").split(",").map((s) => s.trim());
}

function cors(env) {
  const origin = allow(env)[0];
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin",
  };
}

function providerOf(env, name) {
  if (name === "kimi") {
    return env.KIMI_API_KEY
      ? { base: "https://api.moonshot.cn/v1", key: env.KIMI_API_KEY, model: env.KIMI_MODEL || "kimi-latest", name: "Kimi" }
      : null;
  }
  if (name === "custom") {
    return env.CUSTOM_BASE_URL && env.CUSTOM_API_KEY
      ? { base: env.CUSTOM_BASE_URL, key: env.CUSTOM_API_KEY, model: env.CUSTOM_MODEL || "gpt-4o-mini", name: "自定义" }
      : null;
  }
  return env.DEEPSEEK_API_KEY
    ? { base: "https://api.deepseek.com", key: env.DEEPSEEK_API_KEY, model: "deepseek-chat", name: "DeepSeek" }
    : null;
}

async function aiChat(env, provider, system, user, maxTokens) {
  const resp = await fetch(provider.base.replace(/\/$/, "") + "/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + provider.key },
    body: JSON.stringify({
      model: provider.model,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      temperature: 0.4,
      max_tokens: maxTokens || 800,
    }),
  });
  if (!resp.ok) throw new Error(`AI 上游错误 HTTP ${resp.status}`);
  const j = await resp.json();
  const ans = (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || "";
  if (!ans) throw new Error("AI 返回为空");
  return ans;
}

async function readDataFile(name, signal) {
  const response = await fetch(`${DATA_BASE}/${name}.json`, { cache: "no-store", signal });
  if (!response.ok) throw new Error(`读取 ${name} 失败 HTTP ${response.status}`);
  return response.json();
}

async function loadData() {
  const [news, hot, digest] = await Promise.all([
    readDataFile("news"),
    readDataFile("hot"),
    readDataFile("digest").catch(() => null),
  ]);
  return { news, hot, digest };
}

function buildContext(data) {
  const parts = [];
  if (data.digest && data.digest.summary) parts.push("今日解读摘要: " + data.digest.summary);
  for (const it of (data.digest && data.digest.items) || []) {
    parts.push(`解读话题[${it.category || "其他"}]: ${it.topic} —— ${it.overview}`);
  }
  for (const p of (data.hot && data.hot.platforms) || []) {
    const t = (p.items || []).slice(0, 8).map((x, i) => `${i + 1}. ${x.title}`).join("; ");
    if (t) parts.push(`热搜[${p.name}]: ${t}`);
  }
  for (const c of (data.news && data.news.categories) || []) {
    for (const s of c.subs || []) {
      const t = (s.items || []).slice(0, 5).map((x) => x.title).join("; ");
      if (t) parts.push(`新闻[${c.name}/${s.name}]: ${t}`);
    }
  }
  return parts.join("\n").slice(0, 9000);
}

// 详解以新闻为主。未命中或新闻暂时不可用时再查热搜，给生成回答留出时间。
async function findItemById(id) {
  let incomplete = false;
  for (const name of ["news", "hot"]) {
    try {
      const data = await readDataFile(name, AbortSignal.timeout(5000));
      const groups = name === "news" ? data.categories.flatMap(c => c.subs) : data.platforms;
      if (!Array.isArray(groups)) {
        incomplete = true;
        continue;
      }
      for (const group of groups) {
        if (!Array.isArray(group?.items)) {
          incomplete = true;
          continue;
        }
        const item = group.items.find(x => x?.id === id);
        if (item) return name === "news" ? item : { ...item, source: group.name };
      }
    } catch {
      incomplete = true;
    }
  }
  // 只有两份数据均可用时才能确认条目不存在。
  if (incomplete) throw new Error("新闻或热搜暂时不可用，请稍后重试");
  return null;
}

export default {
  async fetch(request, env) {
    const headers = cors(env);
    const origin = request.headers.get("Origin") || "";
    if (!allow(env).includes(origin)) {
      return new Response("origin not allowed", { status: 403, headers });
    }
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers });
    }
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname.endsWith("/providers")) {
      const configured = ["deepseek", "kimi", "custom"].filter((p) => providerOf(env, p));
      return Response.json({ configured }, { headers });
    }
    if (request.method !== "POST") {
      return new Response("POST only", { status: 405, headers });
    }
    try {
      const body = await request.json();
      const providerName = body.provider || "auto";
      let provider = null;
      if (providerName === "auto") {
        provider = providerOf(env, "deepseek") || providerOf(env, "kimi") || providerOf(env, "custom");
      } else {
        provider = providerOf(env, providerName);
      }
      if (!provider) {
        return Response.json({ error: "所选 AI 服务未配置" }, { status: 400, headers });
      }

      if (url.pathname.endsWith("/explain")) {
        // 单条新闻详解: 前端只提交新闻 ID, 由服务器重新查找材料
        const id = String(body.id || "");
        if (!id) return Response.json({ error: "缺少 id" }, { status: 400, headers });
        const item = await findItemById(id);
        if (!item) return Response.json({ error: "找不到该新闻" }, { status: 404, headers });
        const sys =
          "你是「每日信息差看板」的编辑助手。基于给定的单条新闻材料,生成简短、准确的中文详解,分点说明:事件本身、背景、为什么值得关注、接下来看什么。只依据材料,材料不足时明确写「现有材料不足,需核验原文」,不要编造。";
        const user = `新闻材料:\n标题: ${item.titleZh || item.title}\n来源: ${item.source || "未知"}\n摘要: ${item.summaryZh || item.summary || "无"}\n链接: ${item.url || ""}`;
        const answer = await aiChat(env, provider, sys, user, 700);
        return Response.json({ answer, provider: provider.name }, { headers });
      }

      // /chat: 基于当天数据问答
      const q = String(body.question || "");
      if (!q) return Response.json({ error: "缺少 question" }, { status: 400, headers });
      const data = await loadData();
      const sys =
        "你是「每日信息差看板」的智能助手。基于提供的当天数据(新闻标题、热搜、今日解读)回答用户问题。要求:简洁有条理,适当分点;只依据给定数据,数据中没有的内容要明说;不要编造。";
      const user = `当天数据:\n${buildContext(data)}\n\n用户问题:${q}`;
      const answer = await aiChat(env, provider, sys, user, 800);
      return Response.json({ answer, provider: provider.name }, { headers });
    } catch (e) {
      return Response.json({ error: String((e && e.message) || e) }, { status: 500, headers });
    }
  },
};
