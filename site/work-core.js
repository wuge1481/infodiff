import {careerEntry} from './career-guide.js?v=52';
import {readCatalog} from './pay-catalog.js?v=52';
import {wages as original,benefits,national} from './work-data.js?v=52';
import {describe,profiles} from './work-paths.js?v=52';
import {matches} from './ui.js?v=52';

export const pdf='https://imgbdb3.bendibao.com/szbdb/202611/06/20261106104431_76998.pdf';
export const nationalURL='https://www.stats.gov.cn/sj/zxfb/202605/t20260515_1963707.html';
const jn='https://jnhrss.jinan.gov.cn/col/col18578/art/2026/art_54e067ed4e1d4e3d939952aa4b74b08e.html';
const wh='https://rsj.wuhan.gov.cn/zwgk_17/fdzdgknr/sjfb/2026_48053/202612/t20261222_2901471.html';
const cq='https://rlsbj.cq.gov.cn/zwxx_182/tzgg/202608/t20260824_15970019.html';
export const legacySurveys={
  gd:['广东 · 职业细类','广东省人社厅 · 2026 年报告（本地宝转存）',pdf+'#page=9'],
  jn:['济南 · 职业小类','济南市人社局 · 附件表 1',jn],
  jnDigital:['济南 · 数字职业','济南市人社局 · 附件表 2',jn],
  wh:['武汉 · 职业中类','武汉市人社局 · 表 1',wh],
  whDigital:['武汉 · 数字职业','武汉市人社局 · 数字职业表',wh],
  cq:['重庆 · 职业中类','重庆市人社局 · 表 2',cq]
};
export const surveys={...legacySurveys}, wages={...original};
export let catalog=null, reportError=false, nationalRows=national;
let loaded;
export const latestYear=key=>Math.max(original[key]?2025:0,catalog?.entries.get(key)?.latest.year||0);
export const highLow=key=>catalog?.entries.get(key)?.latest.edges==='highLow';
export const columnLabels=key=>highLow(key)?['低位数','P25','P50','P75','高位数']:percentile;
export function useReports(raw){
  if(raw&&(raw===loaded||loaded&&JSON.stringify(raw)===JSON.stringify(loaded))){
    loaded=raw;reportError=false;return false;
  }
  // Build all indexes before installing anything. Keep the previous data on any failure.
  let next;
  try{next=readCatalog(raw);}catch{reportError=true;return false;}
  const lists={...original},names={...legacySurveys};
  const {editions,last}=next.yearbook;
  const current=editions.get(last),prior=editions.get(last-1);
  // The national summary and the regional table share a year and denominator.
  const country=last===2025?national:national.map(([name],i)=>[name,
    current.non.rows[0][i],prior.non.rows[0][i],
    current.private.rows[0][i]??null,prior.private.rows[0][i]??null]);
  for(const [key,group] of next.entries){
    const report=group.latest;
    if(original[key]&&report.year<=2025)continue;
    lists[key]=report.lines.map(r=>[r.id,r.name,...r.values,r.page,
      key==='gd'?original.gd.find(t=>t[0]===r.id)?.[8]||'':'']);
    names[key]=[group.name,group.source.issuer+' · '+report.year+' 年工资',report.url];
  }
  for(const k of Object.keys(surveys)){delete surveys[k];delete wages[k];}
  Object.assign(surveys,names);Object.assign(wages,lists);
  totalCount=Object.values(wages).reduce((n,x)=>n+x.length,0);
  loaded=raw;catalog=next;nationalRows=country;reportError=false;
  return true;
}
export const groups=['全部类别','单位负责人','专业技术','办事人员','社会与生活服务','农业生产','生产制造'];
export const facets={salary:'薪酬分布',majors:'专业与门槛',hours:'工时性价比',history:'薪酬历史',regions:'地区与来源',atlas:'省份行业榜',paths:'稳定与晋升',benefits:'福利投入',national:'全国行业',service:'公共岗位'};
export const measures={p50:'薪资中位',p90:'高位 P90',p10:'低位 P10',p75:'上四分位',p25:'下四分位'};
export const careerMeasures={steady:'稳定线索多',growth:'成长通道多',gates:'冲高门槛少',p90:'高位 P90',p50:'薪资中位'};
export const costs={2:'福利费用',4:'保险费用',6:'住房费用',3:'教育经费',5:'劳动保护'};
export const sectors={1:'非私营均值',3:'私营均值',2:'非私营增幅',4:'私营增幅'};
export let totalCount=Object.values(wages).reduce((n,x)=>n+x.length,0);
export const pathCount=Object.keys(profiles).length;
export const cap=18;
export const percentile=['P10','P25','P50','P75','P90'];
export const units={year:'万元 / 年',month:'元 / 月折算'};
export function amount(value,unit) {
  if(value==null)return '—';
  return unit==='month'?Math.round(value/12).toLocaleString('en-US'):(value/10000).toFixed(2);
}
export function boardState(view,hash) {
  const [,key,focus,yr,subset]=hash.replace(/^#/,'').split('/');
  const income=view==='income';
  const tab=income?(['hour','day','month','sample'].includes(key)?key:'all'):
    Object.hasOwn(facets,key)?key:'salary';
  const source=Object.hasOwn(surveys,key)?key:'gd';
  const id=income?/^[a-z-]{1,32}$/.test(focus)?focus:'':/^[1-9]\d{0,8}$/.test(focus)?+focus:0;
  return {tab,source,region:tab==='regions'&&catalog?.bySource.has(focus)?focus:'all',sort:tab==='paths'?'steady':'p50',unit:'year',group:'0',min:0,order:'low',
    refYear:tab==='regions'&&/^20\d\d$/.test(yr)?Number(yr):0,refGroup:tab==='regions'?subset||'':'',
    type:'',cost:'2',sector:'1',limit:cap,opened:new Set(id?[id]:[]),focus:id,picked:[]};
}

// 同组并列共用名次。先在当前样本内排名，再匹配关键词，便于搜索时保留位置。
export function ranked(list,value,asc=false,tie=()=>0) {
  const direction=asc?1:-1;
  const sorted=[...list].sort((a,b)=>(value(a)-value(b))*direction||tie(b)-tie(a));
  let rank=0;
  return sorted.map((row,i)=>{
    if(!i||value(sorted[i-1])!==value(row))rank=i+1;
    return {row,rank};
  });
}
const indexes={p10:2,p25:3,p50:4,p75:5,p90:6};
export function roleSearch(row,q,source='gd') {
  if(!q)return true;
  const guide=careerEntry(row[1]);
  // Keep partial job-title searches specific. A full major or familiar
  // alias also works here. The directory supports loose subject matching.
  const terms=guide.majors.split('、').includes(q.trim())?guide.majors:guide.aliases;
  if(source!=='gd')return matches(q,row[1],terms);
  const info=describe(row[0]);
  return matches(q,row[1],terms,info?Object.values(info).slice(3):[],row[0]===2154?'AI 算法 人工智能':'',
    row[0]===2054?'程序员 开发 前端 后端':'',row[0]===2157?'芯片 IC':'');
}
export function salaryRows(w,q='') {
  const paths=w.tab==='paths';
  const list=wages[w.source].filter(row=>{
    const [id]=row;
    if(paths&&(!profiles[id]||row[6]<w.min))return false;
    if(w.source!=='gd'||w.group==='0')return true;
    if(w.group==='detail')return !!profiles[id];
    return /^\d$/.test(w.group)?Math.floor(id/1000)===+w.group:row[8].includes(w.group);
  });
  const value=row=>Object.hasOwn(indexes,w.sort)?row[indexes[w.sort]]:describe(row[0])[w.sort].length;
  const rankedRows=ranked(list,value,w.sort==='gates',row=>row[4]);
  return rankedRows.filter(({row})=>(!w.focus||q||w.focus===row[0])&&
    roleSearch(row,q,w.source));
}
export function benefitRows(w,q='') {
  return ranked(benefits,row=>row[+w.cost]).filter(({row})=>matches(q,row[0]));
}
export function industryValue(row,key) {
  const i=+key;
  if(row[i]==null)return null;
  if(i%2)return row[i];
  return Math.round((row[i-1]/row[i]-1)*1000)/10;
}
export function industryRows(w,q='') {
  const i=+w.sector;
  // Compare unrounded ratios. Rounding is for the displayed rate only.
  return ranked(nationalRows.slice(1).filter(r=>r[i]!=null&&(i%2||r[i]>0&&r[i-1]!=null)),
    row=>i%2?row[i]:row[i-1]/row[i])
    .filter(({row})=>matches(q,row[0]));
}
