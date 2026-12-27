import {archive,wuhan2022} from './pay-series.js?v=36';
import {wages,national} from './work-data.js?v=36';
import {surveys,nationalURL,percentile,roleSearch} from './work-core.js?v=36';
import {matches} from './ui.js?v=36';

// 键为工资年度。链接为发布页或原表，末列是有独立地址的附件。
const material={
  gd:{
    2020:['省人社厅 · 2021 报告','https://hrss.gd.gov.cn/attachment/0/490/490578/3943139.pdf'],
    2021:['省人社厅 · 2022 报告','https://hrss.gd.gov.cn/attachment/0/515/515071/4121412.pdf'],
    2022:['省人社厅 · 2023 报告','https://hrss.gd.gov.cn/attachment/0/546/546000/4396324.pdf'],
    2023:['政府发布说明 · 附件为本地宝转存','https://www.zc.gov.cn/gk/zdly/jycyxxgk/gzdt/content/post_9998794.html','https://imgbdb4.bendibao.com/gzbdb/job/202411/28/20241128195554_47648.pdf'],
    2024:['省人社厅 · 阳春市转存','https://www.yangchun.gov.cn/yjycrsj/attachment/0/84/84695/931045.pdf']
  },
  cq:{
    2020:['市人社局 · 表 1','https://rlsbj.cq.gov.cn/zwxx_182/tzgg/202112/t20211217_10187629.html'],
    2021:['市人社局 · 表 2','https://rlsbj.cq.gov.cn/zwxx_182/tzgg/202209/t20220906_11078171.html'],
    2022:['市人社局 · 表 2','https://rlsbj.cq.gov.cn/zwxx_182/tzgg/202309/t20230911_12323833.html'],
    2023:['市人社局 · 表 2','https://rlsbj.cq.gov.cn/zwxx_182/tzgg/202408/t20240827_13558626.html'],
    2024:['市人社局 · 表 2','https://rlsbj.cq.gov.cn/zwxx_182/tzgg/202508/t20250801_14865923.html']
  },
  jn:{
    2022:['市人社局 · 附件为第三方转存','https://jnhrss.jinan.gov.cn/col79741/art/2023/art_79741_4796620.html','https://file.m12333.cn/upfile/download/924315e5-0df1-a39f-b818-51150a9bc827.pdf'],
    2023:['市人社局 · 职业小类','https://jnhrss.jinan.gov.cn/col18578/art/2024/art_18578_4804205.html','https://jnhrss.jinan.gov.cn/cms_files/jcms1/web16/site/attach/0/3e008b60526946a6a464b1d0c156a312.pdf'],
    2024:['市人社局 · 表 1','https://jnhrss.jinan.gov.cn/col18578/art/2025/art_18578_4814322.html','https://jnhrss.jinan.gov.cn/cms_files/complat3/1573/attach/202510/f3fc198942bd4a51b58dce5c931c84af.docx']
  },
  jnDigital:{2024:['市人社局 · 表 2','https://jnhrss.jinan.gov.cn/col18578/art/2025/art_18578_4814322.html','https://jnhrss.jinan.gov.cn/cms_files/complat3/1573/attach/202510/f3fc198942bd4a51b58dce5c931c84af.docx']}
};
export const olderWuhan='https://rsj.wuhan.gov.cn/zwgk_17/fdzdgknr/sjfb/2023_48053/202311/t20231103_2293938.html';
const earlyIndustry={ns:'https://www.stats.gov.cn/sj/zxfb/202302/t20230203_1901472.html',np:'https://www.stats.gov.cn/xxgk/sjfb/zxfb2020/202205/t20220520_1857636.html'};
const combined='https://www.stats.gov.cn/sj/zxfb/202405/t20240520_1950434.html';
export const years=[2020,2021,2022,2023,2024,2025];
export const seriesNames={...Object.fromEntries(Object.entries(surveys).map(([k,v])=>[k,v[0]])),
  whArchive:'武汉 · 2022 年职业旧表',ns:'全国 · 城镇非私营单位',np:'全国 · 城镇私营单位'};
const cache=new Map();
const industry=key=>key==='ns'||key==='np';
const isNumber=Number.isFinite;
const positions=Object.fromEntries(percentile.map((p,i)=>[p.toLowerCase(),i]));
const asId=s=>typeof s==='string'&&/^(0|[1-9]\d{0,8})$/.test(s)?+s:null;

function dataset(key) {
  if(!Object.hasOwn(seriesNames,key))throw Error('未知工资调查');
  if(cache.has(key))return cache.get(key);
  const mix=industry(key),col=key==='ns'?1:3;
  const roles=new Map();
  const create=(id,name,raw)=>roles.set(id,{id,name,raw,points:new Map()});
  const add=(id,year,values,page=0,seq=0)=>{
    const r=roles.get(id);
    if(r&&values.every(isNumber))r.points.set(year,{year,values,page,seq});
  };
  if(key==='whArchive') {
    for(const r of wuhan2022){
      create(r[0],r[1],r);
      add(r[0],2022,r.slice(2,7),0,r[0]);
    }
  } else if(mix) {
    national.forEach((r,id)=>{
      if(!isNumber(r[col]))return;
      create(id,id?r[0]:'全部行业合计',r);
      add(id,2024,[r[col+1]]);
      add(id,2025,[r[col]]);
    });
  } else {
    for(const r of wages[key]){
      create(r[0],r[1],r);
      add(r[0],2025,r.slice(2,7),key==='gd'?r[7]:0,key==='gd'?r[0]%1000:0);
    }
  }
  for(const [year,rows] of Object.entries(archive[key]||{})){
    for(const row of rows)add(row[0],+year,row.slice(1,mix?2:6),row[6],row[7]);
  }
  const list=[...roles.values()];
  const common=list.filter(r=>(!mix||r.id!==0)&&r.points.size===years.length);
  const set={mix,roles,list,common};
  cache.set(key,set);
  return set;
}

function sourceAt(key,point) {
  const {year,page,seq}=point;
  if(key==='whArchive')return {title:'市人社局 · 2022 年原表 · 序 '+seq,url:olderWuhan};
  if(industry(key)) {
    const url=year<2022?earlyIndustry[key]:year<2024?combined:nationalURL;
    return {title:'国家统计局 · 表 '+(year<2022||key==='ns'?'2':'5'),url};
  }
  const [label,web,file]=year===2025?surveys[key].slice(1):material[key][year];
  const jump=url=>page?url.split('#')[0]+'#page='+page:url;
  return {title:label+(page?' · 第 '+page+' 页':'')+(seq?' · 序 '+seq:''),
    url:file?web:jump(web),attachment:file?jump(file):''};
}

function payState(hash='') {
  const [,,sample,a,b,metric,unit,year]=hash.split('/');
  const key=Object.hasOwn(seriesNames,sample)?sample:'gd';
  const {roles,mix,list}=dataset(key);
  const primary=roles.get(asId(a))||roles.get(key==='gd'?2054:0)||list.find(r=>r.points.size>1)||list[0];
  const alt=roles.get(asId(b));
  return {key,a:primary.id,b:alt&&alt!==primary?alt.id:null,
    metric:mix?'mean':Object.hasOwn(positions,metric)?metric:'p50',
    unit:unit==='month'?'month':'year',year:years.includes(+year)?+year:key==='whArchive'?2022:years.at(-1),
    missing:!!(sample&&!Object.hasOwn(seriesNames,sample)||a&&asId(a)!==primary.id||b&&b!=='-'&&(!alt||alt===primary))};
}

function payLink({key,a,b,metric,unit,year}) {
  const path=['#careers','history',key,a];
  if(b!=null||metric&&metric!=='p50'&&metric!=='mean'||unit==='month'||year&&year!==(key==='whArchive'?2022:years.at(-1))){
    path.push(b??'-',metric||(industry(key)?'mean':'p50'),unit||'year',year||years.at(-1));
  }
  return path.join('/');
}
const percent=(a,b)=>a>0&&isNumber(b)?(b/a-1)*100:null;
function payView(cfg,q='') {
  const {key,metric}=cfg;
  const {list,roles,common,mix}=dataset(key);
  const col=mix?0:positions[metric];
  const matched=list.filter(r=>key==='gd'?roleSearch(r.raw,q):matches(q,r.name));
  const lines=[cfg.a,cfg.b].filter(id=>roles.has(id)).map(id=>{
    const row=roles.get(id);
    const points=years.map(year=>{
      const rec=row.points.get(year),value=rec?.values[col];
      if(!rec)return {year,value:null};
      const prior=row.points.get(year-1)?.values[col];
      const rank=common.length>=2&&common.includes(row)?1+common.filter(x=>x.points.get(year).values[col]>value).length:null;
      return {...rec,value,rank,change:percent(prior,value),source:sourceAt(key,rec)};
    });
    const hits=points.filter(p=>isNumber(p.value));
    const first=hits[0],last=hits.at(-1),count=hits.length;
    return {id,name:row.name,points,count,first,last,growth:count>1?percent(first.value,last.value):null};
  });
  // 旧表未单列数字职业，也未提供现行代码。同名仅交叉引用，不跨表计算变化。
  const related=[];
  const alt=key==='whArchive'?'whDigital':key==='whDigital'?'whArchive':'';
  if(alt)for(const line of lines){
    const equivalent=dataset(alt).list.filter(r=>r.name===line.name);
    if(equivalent.length===1){
      const row=equivalent[0],rec=[...row.points.values()][0];
      related.push({id:row.id,key:alt,name:row.name,year:rec.year,value:rec.values[col]});
    }
  }
  const moves=[];
  for(const r of list) {
    if(mix&&!r.id)continue;
    const current=r.points.get(cfg.year)?.values[col],prior=r.points.get(cfg.year-1)?.values[col];
    const change=percent(prior,current);
    if(change!=null)moves.push({id:r.id,name:r.name,current,prior,change});
  }
  moves.sort((a,b)=>b.change-a.change||b.current-a.current);
  let rank=0;
  for(const [i,item] of moves.entries()){
    if(!i||moves[i-1].change!==item.change)rank=i+1;
    item.rank=rank;
  }
  return {cfg,mix,lines,matched,list,moves,related,common:common.length,metric:mix?'年平均工资':metric.toUpperCase(),
    multiple:list.filter(r=>r.points.size>1).length};
}

function csv(view){
  const head=['调查表','项目','工资年度',...(view.mix?['平均工资（元/年）']:percentile.map(p=>p+'（元/年）')),
    '所选指标','同比（%）','完整六年组名次','完整六年组数量','原表','发布页或原表网址','附件'];
  const rows=[head];
  for(const line of view.lines)for(const p of line.points){
    rows.push([seriesNames[view.cfg.key],line.name,p.year,...(p.values||Array(view.mix?1:5).fill('')),
      view.metric,p.change?.toFixed(2),p.rank,p.rank?view.common:'',p.source?.title,p.source?.url,p.source?.attachment]);
  }
  // 全部单元格均来自本地核对过的静态表。负数仅用于百分比。
  const cell=v=>'"'+String(v??'').replaceAll('"','""')+'"';
  return '\ufeff'+rows.map(r=>r.map(cell).join(',')).join('\r\n')+'\r\n';
}

export {payState,payLink,payView,csv,dataset,sourceAt};
