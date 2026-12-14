// LiveBench 独立于每日 AI 解读，允许单独重试及保留上次的测评日期。
const api = 'https://api.github.com/repos/LiveBench/livebench.github.io/contents/public';
const raw = 'https://raw.githubusercontent.com/LiveBench/livebench.github.io/main/';
const repo = 'https://github.com/LiveBench/livebench.github.io/blob/main/';
const options = { timeoutMs:30000, headers:{'User-Agent':'infodiff', Accept:'application/vnd.github+json'} };

const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;

// 与上游 src/Table/Averaging.js 一致，先平均类别内的有效任务，再等权平均各类别。
function parseRows(csv, groups) {
  const [header,...lines] = csv.trim().split(/\r?\n/);
  const columns = header.split(',').map(s=>s.trim());
  if (groups && (!Object.keys(groups).length || Object.values(groups).some(tasks =>
    !Array.isArray(tasks) || !tasks.length || tasks.some(t => !columns.includes(t))))) {
    throw new Error('任务分类与评分表不匹配');
  }
  const rows = [];
  for (const line of lines) {
    const cells = line.split(',');
    const model = cells[0].trim();
    if (!model) continue;
    const scores = {};
    for (let i=1; i<columns.length; i++) {
      const value = Number(cells[i]);
      if (!cells[i]?.trim() || !Number.isFinite(value)) continue;
      scores[columns[i]] = value;
    }
    if (!Object.keys(scores).length) continue;
    const categories = {};
    for (const [name, tasks] of Object.entries(groups || {})) {
      categories[name] = mean(tasks.map(task => scores[task]).filter(Number.isFinite));
    }
    const overall = mean(Object.values(groups ? categories : scores));
    if (!Number.isFinite(overall)) continue;
    for (const key of Object.keys(categories)) categories[key] = +categories[key].toFixed(2);
    rows.push({model, name:model, overall:+overall.toFixed(2), scores, categories});
  }
  return rows.sort((a,b)=>b.overall-a.overall).map((r,i)=>({rank:i+1,...r}));
}

// 只读取上游模型链接表中的明确字段，绝不执行远程脚本。
function annotateModels(items, text) {
  const byId = new Map();
  for (const block of text.split(/(?=^    "[^"\n]+"\s*:\s*\{)/m)) {
    const id = block.match(/^\s*"([^"]+)"\s*:\s*\{/s)?.[1];
    const vendor = block.match(/\borganization:\s*"([^"]+)"/)?.[1];
    if (!id || !vendor) continue;
    const url = block.match(/\burl:\s*"(https:\/\/[^\s"]+)"/)?.[1];
    const open = block.match(/\bopenweight:\s*(true|false)\b/)?.[1];
    const meta = {vendor, url, open:open ? open === 'true' : null};
    byId.set(id,meta);
    for (const [,variant] of block.matchAll(/\brawName:\s*"([^"]+)"/g)) byId.set(variant,meta);
  }
  for (const row of items) Object.assign(row,byId.get(row.model));
}

async function readTable(read, readText) {
  try {
    const listing = await read(api,options);
    const latest = listing.filter(x=>/^table_\d{4}_\d{2}_\d{2}\.csv$/.test(x.name))
      .sort((a,b)=>b.name.localeCompare(a.name))[0];
    if (!latest) throw new Error('没有找到评分表');
    const groupName = latest.name.replace('table_', 'categories_').replace('.csv', '.json');
    const categoryFile = listing.find(x=>x.name===groupName);
    const content = async file => Buffer.from((await read(file.url, options)).content || '', 'base64').toString('utf8');
    const [csv, config] = await Promise.all([content(latest), categoryFile && content(categoryFile)]);
    return {date:latest.name.slice(6,-4),csv,config};
  } catch (error) {
    // GitHub Contents 接口可能限流。改读同一仓库网站的默认版本和完整的同日文件。
    if (!readText) throw error;
    const app = await readText(raw + 'src/App.js',options);
    const value = app.match(/\[selectedDate,\s*setSelectedDate\]\s*=\s*useState\(['"](\d{4}-\d{2}-\d{2})['"]\)/)?.[1];
    if (!value) throw error;
    const date = value.replaceAll('-','_');
    const [csv, config] = await Promise.all([
      readText(raw + 'public/table_' + date + '.csv',options),
      readText(raw + 'public/categories_' + date + '.json',options),
    ]);
    return {date,csv,config};
  }
}

export async function loadLiveBench(read, previous, recover, warn, readText) {
  try {
    const {date,csv,config} = await readTable(read,readText);
    const items = parseRows(csv, config == null ? null : JSON.parse(config));
    if (!items.length) throw new Error('评分表为空');
    if (readText) {
      try {
        annotateModels(items,await readText(raw + 'src/Table/modelLinks.js',options));
      } catch {
        warn('LiveBench 模型链接暂不可用，保留原始型号和分数');
      }
    }
    return {
      date:date.replaceAll('_','-'), source:'LiveBench', items,
      title:config ? 'LiveBench 综合' : 'LiveBench 任务均分', metric:'overall',
      description:config ? '先求每类任务的平均分，再对所有类别等权平均。保留模型原始推理配置。'
        : '该版本未提供同日分类表，仅展示有效任务的简单均分。',
      url:'https://livebench.ai/', dataUrl:repo + 'public/table_' + date + '.csv',
      categoriesUrl:config ? repo + 'public/categories_' + date + '.json' : undefined,
      methodUrl:repo + 'src/Table/Averaging.js', modelsUrl:repo + 'src/Table/modelLinks.js',
      updatedAt:new Date().toISOString(),
    };
  } catch (error) {
    const old = previous?.items?.length ? previous : recover?.();
    if (!old?.items?.length) {
      warn('LiveBench 暂不可用，' + error.message);
      return null;
    }
    warn('LiveBench 沿用上次结果，' + error.message);
    return {...old, source:'LiveBench（沿用上次结果）', stale:true};
  }
}
