// 单人维护入口。只检查本地副本，测试中的网络限于本机预览和模拟响应。
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('./', import.meta.url));
const read = name => JSON.parse(readFileSync(new URL('./site/data/'+name+'.json', import.meta.url),'utf8'));

for (const args of [['validate.mjs'], ['--test']]) {
  const result = spawnSync(process.execPath, args, {cwd:root, stdio:'inherit'});
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status || 1);
}

const meta = read('meta');
console.log(`本地快照 ${meta.updatedAt}，新闻 ${meta.newsCount} 条，热搜 ${meta.hotPlatforms} 个平台`);
for (const name of ['digest','daily']) {
  try {
    const data = read(name);
    if (!Array.isArray(data.items) || !data.items.some(item => item?.topic?.trim())) {
      throw new Error('找不到有效话题');
    }
    console.log(`${name} 日期 ${data.date}，${data.items.length} 条，${data.stale ? '沿用旧版' : '未标旧版'}`);
  } catch (error) {
    console.warn(`请复核 ${name}.json，${error.message}。先检查数据源和最近的有效版本。`);
    process.exitCode = 1;
  }
}
console.log('以上结果仅适用于本地文件。请另行核对 Actions、线上更新时间与真实服务可用性。');
