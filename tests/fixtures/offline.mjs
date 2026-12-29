// 仅由接管演练的子进程预加载。阻断外网与 Git 回填，不访问本机凭据。
import childProcess from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';
import { writeFileSync } from 'node:fs';

if (!['success','unavailable','no-key','rules'].includes(process.env.DRILL)) throw new Error('仅由接管演练启动');
childProcess.execSync = childProcess.execFileSync = () => { throw new Error('无 Git 历史'); };
syncBuiltinESMExports();
// 演练要核验新日榜。白天不会生成日榜，凌晨又会查找不存在的昨日快照。
// 只在离线子进程模拟北京时间 21:30，保留耗时统计和传入日期的真实行为。
const Clock=Date;
const offset=Clock.parse('2026-05-20T13:30:00Z')-Clock.now();
globalThis.Date=class extends Clock {
  static now(){return Clock.now()+offset}
  constructor(...args){super(...(args.length?args:[Clock.now()+offset]))}
};
const timer = globalThis.setTimeout;
globalThis.setTimeout = (fn, ms, ...args) => timer(fn, ms < 10000 ? 0 : ms, ...args);

const models = [];
globalThis.fetch = async (url, options = {}) => {
  if (['rules','success'].includes(process.env.DRILL) && String(url)==='https://openai.com/news/rss.xml') {
    const blocked='<item><title>隔离测试专用样本</title><link>https://offline.invalid/bad?token='+'q'.repeat(30)+'</link></item>';
    return new Response('<rss><channel>'+blocked+'<item><title>开源软件可持续性研讨会发布日程</title><link>https://offline.invalid/item</link><description>新日程</description></item></channel></rss>');
  }
  if (process.env.DRILL === 'no-key' && String(url) === 'https://openrouter.ai/api/v1/models') {
    const prices = [{}, {prompt:'0',completion:'0'}, {prompt:'0.000000001',completion:'0'}, {prompt:'-1',completion:''}];
    return Response.json({data:prices.map((pricing,i)=>({
      id:'example/'+i,pricing,benchmarks:{design_arena:[{arena:'models',category:'website',rank:i+1,elo:1200-i}]}
    }))});
  }
  if (!String(url).endsWith('/chat/completions')) throw new Error('模拟信源不可达');
  models.push(String(url));
  if (process.env.DRILL !== 'success') return new Response(null, {status:503});
  if (options.headers?.Authorization !== 'Bearer offline-test') return new Response(null, {status:401});
  const content = JSON.stringify({summary:'离线演练',items:[{topic:'模拟解读',sources:['N1']}]});
  return Response.json({choices:[{message:{content}}]});
};
process.on('exit', () => writeFileSync('model-calls.json', JSON.stringify(models)));
