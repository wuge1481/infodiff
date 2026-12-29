import {routes,titles} from './career-paths.js?v=51';
import {references} from './career-references.js?v=51';
import {esc,external,icon,matches} from './ui.js?v=51';

export const gates={
  P:'执业准入',C:'按任务核证',T:'专项训练',S:'技能与作品',R:'学科与研究',M:'选任与经历',G:'先细分岗位'
};
const synonyms={
  pilot:'飞行员 机长 副驾驶 航司 大改驾 大毕改 招飞',crew:'空乘 空姐 空少',cabinSec:'空保 空中安全员',
  hr:'招聘 人事 HR',audit:'财会 财务 财经 税务',procure:'供应商 采购管理',
  ai:'AI 算法 机器学习',software:'程序员 IT 开发 前端 后端',data:'数据分析 SQL',
  chip:'芯片 IC',law:'法考 法律',digitalMarket:'电商 新媒体 运营',accounting:'财务',
  visual:'平面设计 数字设计 UI',secure:'网安 网络安全',auto:'工业自动化',
  publicDoctor:'公共卫生',fireCert:'中控 消防证',electric:'电工证',welding:'焊接',
  teachSchool:'教资 师范',teachKid:'教资 师范',medImage:'影像技师 放射技师',
  civilRole:'考公 国考',publicUnit:'考编 事业编',stateFirm:'国企 央企'
};
const normalize=name=>String(name).normalize('NFKC').replace(/[\s·]/g,'').replace(/[,，]/g,'、');
const exact=new Map();
for(const [key,rows] of Object.entries(titles))for(const name of rows)exact.set(name,key);
const special={
  麻醉科医师:'临床医学、麻醉学',放射科医师:'临床医学、医学影像学',
  超声科医师:'临床医学、医学影像学',精神科医师:'临床医学、精神医学',
  临床检验科医师:'临床医学',临床和口腔医师:'临床医学、口腔医学',
  摄影记者:'新闻学、摄影、网络与新媒体',网络编辑:'网络与新媒体、新闻学、编辑出版学',
  数学研究人员:'数学与应用数学、信息与计算科学、统计学',
  化学研究人员:'化学、应用化学、材料化学',生物学研究人员:'生物科学、生物技术、生态学',
  教育学研究人员:'教育学、教育技术学、心理学',哲学研究人员:'哲学、逻辑学、伦理学',
  经济学研究人员:'经济学、经济统计学、金融学',管理学研究人员:'管理科学、工商管理、公共管理类',
  特殊教育教师:'特殊教育、教育学、学科对口专业',小学教师:'小学教育、教育学、学科对口专业',
  数据库运行管理员:'计算机科学与技术、软件工程、信息管理与信息系统',
  管理咨询专业人员:'工商管理、经济学、管理科学、金融学',
  商务数据分析师:'统计学、信息管理与信息系统、工商管理、电子商务',
  手机维修工:'应用电子技术、现代通信技术',会计专业人员:'会计学、财务管理、审计学',
  销售和营销部门经理:'市场营销、工商管理、电子商务',财务部门经理:'财务管理、会计学、审计学',
  人事部门经理:'人力资源管理、工商管理、劳动与社会保障',
  计算机服务部门经理:'计算机科学与技术、软件工程、信息管理与信息系统',
  银行清算专业人员:'金融学、会计学、金融科技',银行金融市场业务专业人员:'金融学、金融工程、经济学、统计学',
  银行信贷员:'金融学、经济学、会计学、工商管理',信贷审核专业人员:'金融学、财务管理、会计学、法学',
  民航机场专用设备机务员:'民航运输服务、机电一体化技术、机械工程',机场运行指挥员:'机场运行服务与管理、交通运输',
  医保经办专业人员:'医疗保险、劳动与社会保障、公共事业管理、卫生信息管理',
  保险理赔专业人员:'保险学、法学、临床医学、车辆工程',会展设计师:'会展设计、环境设计、视觉传达设计',
  轨道交通列车司机:'铁道机车运用与维护、城市轨道车辆应用技术',
  其他企业中高级管理人员:'工商管理、管理科学、行业对口专业',
  中药师:'中药学、中药制药',中医推拿医师:'针灸推拿学、中医学',
  眼镜验光师:'眼视光学、眼视光技术',汽车代驾员:'汽车服务工程、交通运输、驾驶培训',
  美容师:'美容美体艺术、人物形象设计',美发师:'人物形象设计、美容美体艺术',
  美甲师:'人物形象设计、美容美体艺术',制图员:'工程制图方向、机械设计制造及其自动化、建筑工程技术'
};
const cache=new Map();
export function careerEntry(name){
  const keyName=normalize(name),key=exact.get(keyName)||'unknown';
  if(cache.has(keyName))return cache.get(keyName);
  const [type,label,study,gate,start,links=[]]=routes[key];
  const majors=Object.hasOwn(special,keyName)?special[keyName]:key==='doctor'?'临床医学':study;
  const out={key,type,label,gate,start,links,majors,kind:gates[type],aliases:synonyms[key]||'',
    search:[majors,label,gates[type],synonyms[key]||''].join(' ')};
  if(key!=='unknown')cache.set(keyName,out);
  return out;
}
const sourceLink=key=>{
  const [label,url]=references[key];
  return external(url,esc(label)+' '+icon('arrow',13));
};
const advice=`<details class="cg-method">
  <summary>专业、门槛和证件怎样看</summary>
  <p>按中国内地就业场景整理。这里列的是可考虑的本科、职教专业或培养方向，来自编辑对工作内容的归纳。用人单位的专业目录、代码、学历与实际工作范围决定具体条件。工资调查不包含毕业专业或就业概率。</p>
  <p>“执业准入”表示从事相应执业活动有明确的资格要求。“按任务核证”表示仅部分业务或岗位需要。其他标签概括常见准备重点，不能据此推断免证或专业不限。</p>
  <p>合并统计项须先细分。招聘样本仅适用于所示批次。报名前按公告日期核对法规施行时间、专业名称、学历认证、实践年限和证书适用范围。</p>
  <div class="w-sources">`+['major','voc','catalog','special'].map(sourceLink).join('')+'</div></details>';

export function careerDetail(name,{compact=false,method=true}={}){
  const info=careerEntry(name);
  const {type,label,kind,majors,gate,start,links,key}=info;
  const extra=key==='pilot'?`<div class="cg-pilot"><strong>非飞行专业也可以先查招飞简章</strong>
    <p>海航 2025 年大改驾招聘曾接受艺体类以外的专业，理工科优先。这是历史样本，不能代表其他批次。先确认学历和届别能否报名，再看英语、体检、培训费用与退出条款。</p>
    <p>驾驶员审定新版自 2027 年 1 月 1 日施行，体检合格证新版自 2027 年 7 月 1 日施行。请按报考或执业时点选用。</p></div>`:'';
  return `<section class="cg-detail`+(compact?' cg-compact':'')+'" data-entry="'+type+'">'+
    '<div class="cg-head"><span class="cg-type cg-'+type+'">'+kind+'</span><strong>'+esc(label)+'</strong></div>'+
    '<dl><div><dt>专业方向</dt><dd>'+esc(majors)+'</dd></div>'+
    '<div><dt>准入与门槛</dt><dd>'+esc(gate)+'</dd></div>'+
    '<div><dt>怎么起步</dt><dd>'+esc(start)+'</dd></div></dl>'+extra+
    (links.length?'<div class="w-sources cg-links">'+links.map(sourceLink).join('')+'</div>':'')+
    (method?advice:'')+'</section>';
}
export const careerMethod=()=>advice;

// Deduplicate labels only in the directory. Never merge pay distributions,
// wage samples or salary ranks across years, regions or occupational levels.
let current;
export function careerDirectory(wages,surveys,version){
  if(current&&current.source===wages&&current.version===version)return current;
  const records=new Map(),majors=new Set();
  for(const [source,rows] of Object.entries(wages)){
    for(const [id,name] of rows){
      const title=normalize(name);
      if(!records.has(title)){
        const info=careerEntry(name);
        const choices=info.key==='unknown'?[]:info.majors.split('、').filter(s=>!s.includes('简章')&&!s.includes('对口专业'));
        for(const term of choices)majors.add(term);
        records.set(title,{name,info,choices,tables:[]});
      }
      records.get(title).tables.push({source,id,label:surveys[source][0]});
    }
  }
  // Management appointments and aggregate labels make poor first
  // examples of entry routes. Keep survey order within each group.
  const group=r=>r.info.type==='M'?1:r.info.type==='G'?2:0;
  const rows=[...records.values()].sort((a,b)=>group(a)-group(b));
  const terms=[...majors].sort(new Intl.Collator('zh-Hans-CN').compare);
  current={source:wages,version,rows,terms};
  return current;
}

export function matchCareers(directory,{major='',gate=''},query=''){
  return directory.rows.filter(({name,info,choices})=>
    (!major||choices.includes(major))&&(!gate||gate===info.type)&&matches(query,name,info.search));
}
