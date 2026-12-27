// 在本地分卷上复算权重敏感度，不抓取、不写回。可指定截止日，便于复核特定版本的样本。
import {readFileSync} from 'node:fs';
import {buildTrend} from '../site/trend-data.js';
import {sensitivity} from '../site/consensus-v2.js';
import {dateOK,validBook,validCatalog,summarize} from '../site/track-record.js';

const read=name=>JSON.parse(readFileSync(new URL('../site/data/'+name+'.json',import.meta.url),'utf8'));
const catalog=read('ai-history'),cut=process.argv[2]||'';
if(!validCatalog(catalog)||cut&&!dateOK(cut))throw Error('需要有效的历史分卷和可选截止日 YYYY-MM-DD');
const books=catalog.months.map(m=>{
  const b=read('ai-history-'+m.key);
  if(!validBook(b)||Object.entries(summarize(b)).some(([k,v])=>m[k]!==v))throw Error('请先核对分卷 '+m.key);
  return b;
});
const series=buildTrend({catalog,books,missing:[]},{range:'all',metric:'v2'});
const totals=['六源等权','AA 和 SimpleBench 半权'].map(name=>({name,tests:0,topChanged:0,sum:0,n:0}));
let days=0,changed=0;
function compare(rows,active,acc){
  for(const k of active){
    acc.tests++;
    let top=false;
    for(const r of rows){
      const rank=r.without[k],diff=Math.abs(rank-r.rank);
      acc.sum+=diff;acc.n++;
      if(diff&&(r.rank<=3||rank<=3))top=true;
    }
    if(top)acc.topChanged++;
  }
}
for(const point of series.days){
  if(cut&&point.date>cut||point.v2.size<3)continue;
  days++;
  const rows=[...point.v2.byId.values()];
  const alt=sensitivity(rows,point.v2.active);
  if(alt.topChanged)changed++;
  compare(rows,point.v2.active,totals[0]);
  compare([...alt.byId.values()],point.v2.active,totals[1]);
  console.log(point.date,rows.length+' 个模型',alt.changed+' 个换位',alt.topChanged?'前三有变化':'前三顺序不变');
}
console.log('有可用前三的日终快照',days,'天，改变权重后前三有变化',changed,'天');
for(const t of totals)console.log(t.name,'移除单个来源时前三变化',t.topChanged+'/'+t.tests,
  '平均名次偏移',t.n?(t.sum/t.n).toFixed(4):'—','（'+t.sum+'/'+t.n+'）');
