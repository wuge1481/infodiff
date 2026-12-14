// 全部读官方公开 JSON。热度列补充投票、浏览等数据，不以这些数字重排原榜。
export const communityPlatforms = [
  { id: 'hf-papers', name: 'Hugging Face 热门论文', kind: 'intl', url: 'https://huggingface.co/papers?sort=trending', description: 'Daily Papers 趋势榜，按平台热度排序。' },
  { id: 'hf-models', name: 'Hugging Face 模型趋势', kind: 'intl', url: 'https://huggingface.co/models?sort=trending', description: '按社区趋势分排序，反映关注度，不能代表模型能力。' },
  { id: 'stackoverflow', name: 'Stack Overflow 热问', kind: 'intl', url: 'https://stackoverflow.com/?tab=hot', description: '按 Stack Overflow 热门问题算法排序。' },
  { id: 'lobsters', name: 'Lobsters 热议', kind: 'intl', url: 'https://lobste.rs/', description: '首页热门技术讨论，点开查看社区评论与原文。' },
  { id: 'devto', name: 'DEV 社区周榜', kind: 'intl', url: 'https://dev.to/top/week', description: '近 7 天热门文章，按 DEV 社区的榜单顺序展示。' },
  ...['zh','en'].map(lang => ({
    id: 'wiki-' + lang, name: (lang === 'zh' ? '中文' : '英文') + '维基百科热读', kind: lang === 'zh' ? 'cn' : 'intl',
    url: `https://pageviews.wmcloud.org/topviews/?project=${lang}.wikipedia.org`,
    description: '维基百科 UTC 日浏览量，剔除首页与管理页面，保留原榜名次。',
  })),
];

// Stack Exchange 标题包含 HTML 实体，保留代码中的尖括号，前端仍须按文本渲染。
function decode(text) {
  if (typeof text !== 'string') return '';
  const entities = { amp:'&', lt:'<', gt:'>', quot:'"', apos:"'", nbsp:' ' };
  return text.replace(/&(amp|lt|gt|quot|apos|nbsp|#\d{1,7}|#x[\da-fA-F]{1,6});/g, (raw, key) => {
    if (key[0] !== '#') return entities[key];
    const n = key[1] === 'x' ? parseInt(key.slice(2),16) : Number(key.slice(1));
    return n >= 32 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : raw;
  });
}

function link(raw, host, pattern) {
  if (typeof raw !== 'string' || raw.length > 1500 || !URL.canParse(raw)) return;
  const url = new URL(raw);
  if (url.origin === 'https://' + host && !url.username && !url.password && pattern.test(url.pathname)) return url.href;
}

const count = (n, unit) => Number.isSafeInteger(n) && n >= 0 ? n.toLocaleString('zh-CN') + ' ' + unit : '';
const heat = (...parts) => parts.filter(Boolean).join(' · ');
const options = { timeoutMs: 12000, headers: { Accept:'application/json', 'User-Agent':'infodiff/1.0 (https://github.com/wuge1481/infodiff)' } };

async function wiki(lang, read) {
  // 日榜有发布延迟。仅在昨日尚无数据时回查前一日，采集失败由调用方沿用旧榜。
  const now = Date.now();
  const project = lang + '.wikipedia.org';
  for (const days of [1,2]) {
    const date = new Date(now - days * 86400000).toISOString().slice(0,10);
    const dataUrl = `https://wikimedia.org/api/rest_v1/metrics/pageviews/top/${project}/all-access/${date.replaceAll('-','/')}`;
    let result;
    try { result = await read(dataUrl, options); }
    catch (e) { if (days === 1 && e.message === 'HTTP 404') continue; throw e; }
    const day = result?.items?.[0];
    if (!day?.articles?.length) continue;
    // Wikimedia 请求使用完整域名，返回的项目标识通常省略 .org。
    if (![project, lang + '.wikipedia'].includes(day.project) || [day.year,day.month,day.day].join('-') !== date) {
      throw new Error('维基日榜日期或项目不匹配');
    }
    return day.articles.slice(0,150).map(row => {
      const title = row?.article;
      if (typeof title !== 'string' || /^(?:Main_Page|首页|首頁|\.{1,2})$|^(?:Special|Wikipedia|Help|Portal|Talk|File|Template|User|Category|MediaWiki|模块|维基百科|維基百科|特殊|分类|分類):/i.test(title)) return;
      if (!Number.isSafeInteger(row.rank) || row.rank < 1 || !Number.isSafeInteger(row.views) || row.views < 0) return;
      return {
        title:title.replaceAll('_',' '), rank:row.rank, url:`https://${project}/wiki/${encodeURIComponent(title)}`,
        hot:heat(date.slice(5),count(row.views,'次浏览')), sourceDate:date, dataUrl,
      };
    });
  }
  return [];
}

async function entries(id, read) {
  switch (id) {
    case 'hf-papers': {
      const rows = await read('https://huggingface.co/api/daily_papers?sort=trending&limit=30', options);
      return rows.map(r => {
        const p = r?.paper;
        if (typeof p?.id !== 'string' || !/^\d{4}\.\d{4,5}(?:v\d+)?$/.test(p.id)) return;
        return { title: p.title || r.title, url:'https://huggingface.co/papers/' + p.id, hot:heat(count(p.upvotes,'赞'),count(r.numComments,'评论')) };
      });
    }
    case 'hf-models': {
      const rows = await read('https://huggingface.co/api/models?sort=trendingScore&limit=30', options);
      return rows.map(r => {
        if (typeof r?.id !== 'string' || !/^[\w-][\w.-]*(?:\/[\w-][\w.-]*)?$/.test(r.id)) return;
        const score = Number.isFinite(r.trendingScore) ? '趋势分 ' + +r.trendingScore.toFixed(2) : '';
        return { title:r.id, url:'https://huggingface.co/' + r.id, hot:heat(score,count(r.likes,'赞')) };
      });
    }
    case 'stackoverflow': {
      const data = await read('https://api.stackexchange.com/2.3/questions?site=stackoverflow&sort=hot&order=desc&pagesize=30', options);
      return data.items.map(r => ({
        title:decode(r?.title), url:link(r?.link,'stackoverflow.com',/^\/questions\/\d+(?:\/|$)/),
        hot:heat(count(r?.answer_count,'回答'),count(r?.view_count,'浏览')),
        author:decode(r?.owner?.display_name), authorUrl:link(r?.owner?.link,'stackoverflow.com',/^\/users\/\d+/),
        license:r?.content_license,
      }));
    }
    case 'lobsters': {
      const rows = await read('https://lobste.rs/hottest.json', options);
      return rows.map(r => ({
        title:r?.title, url:link(r?.comments_url || r?.short_id_url,'lobste.rs',/^\/s\/[a-z0-9]+(?:\/|$)/),
        hot:heat(Number.isSafeInteger(r?.score) ? r.score+' 分' : '',count(r?.comment_count,'评论')),
      }));
    }
    case 'devto': {
      const rows = await read('https://dev.to/api/articles?top=7&per_page=30', options);
      return rows.map(r => ({
        title:r?.title, url:link(r?.url,'dev.to',/^\/[\w-]+\/[^/]+/),
        hot:heat(count(r?.public_reactions_count,'回应'),count(r?.comments_count,'评论')),
      }));
    }
    case 'wiki-zh': case 'wiki-en': return wiki(id.slice(-2),read);
    default: return [];
  }
}

export async function communityItems(id, {readJSON, limit = 15}) {
  if (!Number.isSafeInteger(limit) || limit < 1) return [];
  const rows = await entries(id, readJSON);
  const items = [], seen = new Set();
  for (const [index, row] of rows.entries()) {
    const title = typeof row?.title === 'string' ? row.title.replace(/\s+/g,' ').trim() : '';
    if (!title || !row.url || seen.has(row.url)) continue;
    seen.add(row.url);
    items.push({ ...row, title, rank:row.rank ?? index + 1 });
    if (items.length === limit) break;
  }
  return items;
}
