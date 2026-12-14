// LiveBench 独立于每日 AI 解读，允许单独重试及保留上次的测评日期。
const api = 'https://api.github.com/repos/LiveBench/livebench.github.io/contents/public';
const options = { timeoutMs:30000, headers:{'User-Agent':'infodiff', Accept:'application/vnd.github+json'} };

function parseRows(csv) {
  const [header,...lines] = csv.trim().split(/\r?\n/);
  const columns = header.split(',').map(s=>s.trim());
  const rows = [];
  for (const line of lines) {
    const cells = line.split(',');
    const model = cells[0].trim();
    if (!model) continue;
    const scores = {};
    let sum = 0, count = 0;
    for (let i=1; i<columns.length; i++) {
      const value = Number(cells[i]);
      if (!cells[i]?.trim() || !Number.isFinite(value)) continue;
      scores[columns[i]] = value;
      sum += value;
      count++;
    }
    if (count) rows.push({model, overall:+(sum/count).toFixed(1), scores});
  }
  return rows.sort((a,b)=>b.overall-a.overall).slice(0,20).map((r,i)=>({rank:i+1,...r}));
}

export async function loadLiveBench(read, previous, recover, warn) {
  try {
    const listing = await read(api,options);
    const latest = listing.filter(x=>/^table_\d{4}_\d{2}_\d{2}\.csv$/.test(x.name))
      .sort((a,b)=>b.name.localeCompare(a.name))[0];
    if (!latest) throw new Error('没有找到评分表');
    const file = await read(latest.url,options);
    const items = parseRows(Buffer.from(file.content || '', 'base64').toString('utf8'));
    if (!items.length) throw new Error('评分表为空');
    return {date:latest.name.slice(6,-4).replaceAll('_','-'),source:'LiveBench',items};
  } catch (error) {
    const old = previous?.items?.length ? previous : recover();
    if (!old?.items?.length) {
      warn('LiveBench 暂不可用，' + error.message);
      return null;
    }
    warn('LiveBench 沿用上次结果，' + error.message);
    return {...old, source:'LiveBench（沿用上次结果）', stale:true};
  }
}
