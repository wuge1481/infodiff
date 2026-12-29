// 数据校验: 抓取结果写入前/后检查 schema 完整性, 防止脏数据破坏前端
// 用法: node validate.mjs   (退出码 0=通过, 1=失败)
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { assertPublicSite, safeError } from "./public-safety.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA = join(__dirname, "site", "data");
const errors = [];

// 在内容校验和错误输出前检查整个 Pages 目录，包括历史和前端资源。
try { assertPublicSite(join(__dirname, "site")); }
catch (error) {
  console.error("[validate]", safeError(error));
  process.exit(1);
}

const check = (cond, msg) => { if (!cond) errors.push(msg); };

function read(name) {
  try { return JSON.parse(readFileSync(join(DATA, name), "utf8")); }
  catch (e) { errors.push(`无法读取 ${name}: ${safeError(e)}`); return null; }
}

// Pre-v50 self-hosted backups may predate this optional module.
if(existsSync(join(DATA,'hardware.json'))){
  try{
    const {assertHardware}=await import('./hardware-update.mjs');
    assertHardware(read('hardware.json'));
  }catch{errors.push('硬件报价或评分档案校验失败');}
}

try {
  const {readCatalog}=await import('./site/pay-catalog.js');
  const reports=read('pay-reports.json');
  const pay=readCatalog(reports);
  for(const t of reports.tables.filter(t=>t.hashBasis==='rows')){
    check(createHash('sha256').update(JSON.stringify(t.rows)).digest('hex')===t.sha256,
      '核录薪酬行与校验值不符 '+t.key+' '+t.year);
  }
  check([...pay.provinces].every(area=>pay.sources.some(s=>s.place===area&&s.province===area)),
    '地区薪酬缺少省级目录');
} catch (e) { errors.push('地区薪酬档案不可用 '+safeError(e)); }

const meta = read("meta.json");
const news = read("news.json");
const weather = read("weather.json");
const hot = read("hot.json");

// meta
check(meta && typeof meta.updatedAt === "string" && !isNaN(new Date(meta.updatedAt)), "meta.updatedAt 无效");
check(meta && typeof meta.newsCount === "number", "meta.newsCount 缺失");

// 独立论文库仅在新版抓取后出现。旧备份仍能单独恢复。
if (existsSync(join(DATA, "papers.json"))) {
  const {validPapers} = await import("./papers.mjs");
  check(validPapers(read("papers.json")), "论文索引的渠道、日期、题录或数量异常");
}

// 老备份可能只有当期榜，存在历史文件时逐月校验并核对索引。
if (readdirSync(DATA).some(f=>/^ai-history(?:-\d{4}-\d\d)?\.json$/.test(f))) {
  try {
    const {verifyArchive} = await import("./model-history.mjs");
    check(verifyArchive(DATA), "模型历史与月度索引不一致");
  } catch (e) { errors.push("模型历史无效 " + safeError(e)); }
}

// 可选的静态历年分卷。旧版备份没有 series 目录，现有目录须与索引一致。
const series=join(__dirname,'site','series');
if (existsSync(series)) {
  try {
    const {validIndex,filePath}=await import('./site/history-archive.js');
    const {validateSupplements}=await import('./weekly-series.mjs');
    validateSupplements(join(__dirname,'site'));
    const catalog=JSON.parse(readFileSync(join(series,'catalog.json'),'utf8'));
    if(!validIndex(catalog))throw new Error('index');
    const files=new Set(readdirSync(series).filter(f=>f.endsWith('.json.gz')));
    for(const t of catalog.tracks) {
      const file=filePath(t).split('/').pop();
      if(!files.delete(file))throw new Error('missing');
      const raw=readFileSync(join(series,file));
      const hash=createHash('sha256').update(gunzipSync(raw,{maxOutputLength:8*1024*1024})).digest('hex');
      check(raw.length===t.bytes&&hash===t.sha256,'模型历年分卷校验失败');
    }
    check(!files.size&&existsSync(join(series,'NOTICE.txt')),'模型历年分卷或署名不完整');
  } catch(e) { errors.push('模型历年档案无效 '+safeError(e)); }
}

// news
if (news && Array.isArray(news.categories)) {
  check(news.categories.length >= 2, `新闻大类数量异常: ${news.categories?.length ?? 0}`);
  let total = 0;
  for (const c of news.categories) {
    check(c.id && c.name && Array.isArray(c.subs), `分类「${c.name || c.id}」结构异常`);
    for (const s of c.subs || []) {
      check(Array.isArray(s.items), `子类「${s.name}」items 缺失`);
      for (const it of s.items || []) {
        check(it.title && it.url, `条目缺少 title/url (来源 ${it.source || "?"})`);
        total++;
      }
    }
  }
  if (total === 0) errors.push("新闻总条目为 0");
} else if (news) {
  errors.push("news.categories 缺失或非数组");
}

// weather
if (weather && Array.isArray(weather.cities)) {
  for (const c of weather.cities) {
    const ok = c.current && typeof c.current.temp === "number";
    check(ok || c.stale === true, `天气「${c.name}」无数据且未标记 stale`);
  }
} else if (weather) {
  errors.push("weather.cities 缺失或非数组");
}

// hot
if (hot && Array.isArray(hot.platforms)) {
  for (const p of hot.platforms) {
    check(Array.isArray(p.items), `热搜平台「${p.name}」items 缺失`);
    for (const it of p.items || []) {
      check(it.title && it.url, `热搜条目缺少 title/url (${p.name})`);
    }
  }
} else if (hot) {
  errors.push("hot.platforms 缺失或非数组");
}

// 自托管可从没有新栏目的旧备份升级。检查存在的文件是否能被阅读器加载。
if (existsSync(join(DATA,"learn.json"))) {
  const course=read("learn.json");
  for (const key of ["areas","concepts","paths","resources","quiz"]) {
    check(Array.isArray(course?.[key]),"learn."+key+" 缺失或非数组");
  }
  if(course.rotation!=null){
    const validDay=s=>typeof s==='string'&&/^20\d\d-\d\d-\d\d$/.test(s)&&new Date(s).toJSON()?.slice(0,10)===s;
    const batches=course.rotation;
    check(validDay(course.questionSince)&&Array.isArray(batches)&&batches.length>0&&
      batches.every((r,i)=>validDay(r.since)&&(!i||r.since>batches[i-1].since)),'通识推荐批次日期异常');
    for(const k of ['concepts','quiz']){
      const history=batches.flatMap(b=>b[k]);
      check(new Set(history).size===history.length&&history.length===course[k].length&&
        history.every((id,i)=>typeof id==='string'&&/^[a-zA-Z0-9][\w-]{0,79}$/.test(id)&&id===course[k][i]?.id),
        '通识旧编号缺失、重复或重排，追加内容时请保留原顺序并登记新批次 '+k);
    }
  }
  if (Array.isArray(course?.quiz)) for (const q of course.quiz) {
    check(q?.id && q.q && Array.isArray(q.options) && q.options.length>=2 &&
      q.options.every(option=>typeof option==="string" && option.trim()) &&
      Number.isInteger(q.answer) && q.answer>=0 && q.answer<q.options.length, "通识题缺少有效题干、选项或答案");
  }
}
if (existsSync(join(DATA,"perks.json"))) {
  const perks=read("perks.json");
  for (const key of ["domestic","global"]) {
    check(Array.isArray(perks?.[key]) && perks[key].every(item=>item?.name), "perks."+key+" 目录结构异常");
  }
}

// anime：允许单个来源失败（空季度 / Bangumi 不可用），但结构必须在
const anime = existsSync(join(DATA, "anime.json")) ? read("anime.json") : null;
if (anime) {
  check(Array.isArray(anime.quarters), "anime.quarters 缺失或非数组");
  for (const q of anime.quarters || []) {
    check(Array.isArray(q.items), `新番季度「${q.key || q.title || "?"}」items 缺失`);
    for (const it of q.items || []) check(it.id && it.title && it.siteUrl, `新番条目缺少 id/title/siteUrl (${q.key || "?"})`);
  }
  check(anime.week && Array.isArray(anime.week.days), "anime.week.days 缺失或非数组");
  check(anime.bangumi && Array.isArray(anime.bangumi.days), "anime.bangumi.days 缺失或非数组");
  if(anime.ratings){
    const {entries,version}=anime.ratings;
    const shows=new Map();
    for(const q of anime.quarters)for(const it of q.items){
      if(!q.stale||!shows.has(it.id))shows.set(it.id,it);
      check(it.votes==null||Number.isSafeInteger(it.votes)&&it.votes>0,'AniList 评分人数异常');
    }
    check(version===1&&entries&&typeof entries==='object'&&!Array.isArray(entries),'新番评分结构异常');
    for(const key of ['bgm','mal']){
      const meta=anime.ratings[key],used=new Set();
      check(['ok','partial','empty','stale','error'].includes(meta?.status)&&meta?.checked===anime.today,'评分采集状态异常 '+key);
      let archived=0;
      const snapshot=meta?.snapshot;
      const editionAge=Date.parse(anime.today)-Date.parse(snapshot?.date);
      if(snapshot)check(key==='mal'&&/^[a-f0-9]{40}$/.test(snapshot.revision)&&
        /^\d{4}-\d\d-\d\d$/.test(snapshot.date)&&new Date(snapshot.date).toJSON()?.slice(0,10)===snapshot.date&&
        editionAge>=0&&editionAge<=7*86400000&&Number.isInteger(snapshot.count)&&snapshot.count>0,'MAL 备用档案异常');
      for(const [id,row] of Object.entries(entries||{})){
        const it=shows.get(Number(id)),r=row?.[key];
        check(it&&it.start===row?.start&&it.start<=anime.today&&it.status!=='NOT_YET_RELEASED','跨站条目首播日异常 '+id);
        if(!r)continue;
        check(Number.isSafeInteger(r.id)&&r.id>0&&!used.has(r.id)&&(key==='bgm'?['ids','exact'].includes(r.match):r.id===it?.idMal),'跨站作品编号异常 '+id);
        used.add(r.id);
        check(Number.isFinite(r.score)&&r.score>0&&r.score<=10&&Number.isSafeInteger(r.count)&&r.count>0&&r.count<=1e8,'跨站评分或人数异常 '+id);
        const age=Date.parse(anime.today)-Date.parse(r.asOf);
          const fromSnapshot=key==='mal'&&r.match==='snapshot'&&!r.stale;
          if(fromSnapshot){
            archived++;
            check(snapshot?.date===r.asOf&&age<=7*86400000,'MAL 日期与快照不符 '+id);
          }
          check(/^\d{4}-\d\d-\d\d$/.test(r.asOf)&&r.asOf>=it?.start&&age>=0&&age<=14*86400000&&
            (!age||r.stale===true||fromSnapshot),'跨站评分日期异常 '+id);
      }
        check(archived===(snapshot?.count??0),'档案人数或作品数不符 '+key);
    }
  }
}

// HTTP 200 仍可能是空文件。检查 PNG 文件头、像素尺寸、图像数据和结束符。
for (const side of [192, 512]) {
  const name = `icon-${side}.png`;
  try {
    const png = readFileSync(join(__dirname, "site", "icons", name));
    check(png.length > 45 && png.toString("hex", 0, 8) === "89504e470d0a1a0a"
      && png.toString("ascii", 12, 16) === "IHDR" && png.readUInt32BE(16) === side
      && png.readUInt32BE(20) === side && png.includes("IDAT")
      && png.toString("ascii", -8 + png.length, png.length - 4) === "IEND", `${name} 无效或尺寸不符`);
  } catch { errors.push(`${name} 不可读`); }
}

const historyDir = join(__dirname,"site","history");
if (existsSync(historyDir)) {
  for (const day of readdirSync(historyDir).filter(s=>/^\d{4}-\d\d-\d\d$/.test(s))) {
    for (const name of ["daily.json", "digest.json"]) {
      const file = join(historyDir,day,name);
      if (!existsSync(file)) continue;
      try {
        const data = JSON.parse(readFileSync(file,"utf8"));
        check(data.date === day, `${day}/${name} 内部日期 ${data.date} 与目录不符`);
      } catch { errors.push(`${day}/${name} 读取失败`); }
    }
  }
}

if (errors.length) {
  console.error("[validate] 失败:");
  for (const e of errors) console.error("  - " + e);
  process.exit(1);
}
console.log("[validate] OK: 数据校验通过");
