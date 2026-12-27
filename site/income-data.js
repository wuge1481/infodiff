// 公开案例按各自原单位记录。不能推断平均报价，也不做在招、录用或到账承诺。
export const evidence = {
  office:['华南理工大学 · 2026.09 · 已截止','https://www2.scut.edu.cn/aid/2026/0914/c9475a635273/page.htm'],
  desk:['北京大学 STL 图书馆 · 2026.05 · 已截止','https://lib.stl.pku.edu.cn/hiring_May_2026'],
  exam:['华南理工大学 · 2026.12 · 已截止','https://www2.scut.edu.cn/aid/2026/1208/c9500a642327/page.htm'],
  college:['长江大学农学院 · 2026 秋季 · 已截止','https://nxy.yangtzeu.edu.cn/info/1019/13405.htm'],
  media:['广州华商学院 · 2026 秋季 · 已截止','https://xsc.gzhs.edu.cn/info/1079/9888.htm'],
  model:['电子科技大学就业网 · 沐晨科技 2027 校招','https://jiuye.uestc.edu.cn/career/recruitment/online/g3ub9rzsm2v6'],
  short:['天津工业大学就业网 · 2026.04 校招样本','https://job.tiangong.edu.cn/correcruit/content/id/54522.html'],
  cut:['广东石油化工学院就业网 · 宣讲样本','https://job.gdupt.edu.cn/detail/career?id=683556'],
  film:['广州大学就业网 · 摄影剪辑招聘样本','https://jy.gzhu.edu.cn/index.php/web/Index/job-detail?id=156219'],
  test:['海南师范大学就业网 · 测试实习样本','https://jy.hainnu.edu.cn/index.php/web/Index/job-detail?id=7356']
};
export const unitText={hour:'小时',day:'天',month:'月',sample:'待询价'};
export const skills={sheet:'表格与数据',people:'沟通与组织',text:'写作与校对',media:'视觉与视频',code:'编程与工具',lang:'外语与翻译'};
export const types={campus:'校内岗位',intern:'企业实习',service:'小额服务'};

// 起步所需的连续时间是练习建议，岗位的真实出勤条件单列。
function item(id,title,type,skill,unit,low,high,source,limit,sample,lead,settle,next,job,effort,repeat) {
  return {id,title,type,skill,unit,low,high,source,limit,sample,lead,settle,next,job,effort,repeat};
}
export const routes=[
  item('office','资料整理与活动助理','campus',['sheet','people'],'hour',25.4,25.4,'office',
    '样本限本校本科生，工作日要能排出两个半天。','做一份有查重、分类和核对列的模拟名单。','查学校资助中心的办公助理、资料校对和接待岗位。','确认每周班次、工时登记人和发薪日，真实名单不放个人网盘。','行政协调与数据运营',3004,2,true),
  item('library','图书馆值班与借阅服务','campus',['people','lang'],'hour',20,20,'desk',
    '样本限校内学生，含英语咨询与排班。','写一页中英借阅问答和交接清单。','看图书馆、学习中心和校内学生助理公告。','问清闭馆时间、轮班要求、培训计时和返程安排。','读者服务与档案管理',2252,1,true),
  item('event','考务与短期活动执行','campus',['people'],'hour',25.4,25.4,'exam',
    '该次考务只招指定年级，需连续两天清晨到岗。','做一张场地、时间、负责人和物料核对表。','到校内官方勤工岗位页找会务、开放日或考务协助。','确认培训、搬运和候场是否计薪，拒绝接触或外传试题。','会展项目执行',4141,1,false),
  item('assistant','院办事务助理','campus',['people','sheet'],'month',600,600,'college',
    '单个学院当学期的月酬样本，金额视经费而定。','准备一份会议纪要模板和可排班时间。','从学院公告查教务、院办、学工办助理。','先查每月工时、临时任务与假期计薪，再比较时薪。','行政与人事',3004,1,true),
  item('support','机房与网络维护助理','campus',['code','people'],'month',300,300,'college',
    '仅限该学院当期岗位，具体报酬取决于经费。','用自有设备写一份故障现象、处理、验收的工单。','咨询校内信息中心或实验室是否招设备助理。','约定值班时段和权限，遇到账号与隐私问题交给管理员。','信息系统运维',2059,2,true),
  item('poster','海报与校园图文','campus',['media','text'],'sample',null,null,'media',
    '公告按校内勤工标准发放，未列具体金额。','用自有图形做一张海报和手机竖版，保留素材授权记录。','查宣传部门、场馆和学生事务部门的设计助理岗位。','核实稿费或工时、改稿次数，以及是否可收入个人作品集。','视觉设计与新媒体',4160,2,true),
  item('evaluation','AI 回答评测 · 线上','intern',['text','sheet'],'day',110,150,'model',
    '2027 届本科及以上的单家校招样本，须通过匹配与测试。线上也需核实实际工作地资格。','选 5 个可公开核对的问题，写预期答案、出处和错误分类。','到高校就业网检索模型评测、数据质检和内容评估。','先问每天计薪时长、返工与验收标准，拒绝付费入群或充值领任务。','质量评测与数据分析',2133,2,true),
  item('evaluation-office','AI 回答评测 · 驻场','intern',['text','sheet'],'day',150,260,'model',
    '与线上样本来自同一雇主，2027 届本科及以上，须到指定办公地点。','用公开知识做一张多轮对话的事实核验表。','申请前核实专业方向、实际办公地与周出勤天数。','书面确认入职培训、计薪天数与差旅成本，勿上传敏感数据。','模型应用与产品评估',2154,2,true),
  item('research','数据产品与研究实习','intern',['text','sheet'],'day',300,500,'model',
    '该样本要求现场每周至少 4 天、连续至少 3 个月，有院校与成绩要求。','把一个模糊需求拆成字段、标注规则、边界案例和验收表。','在就业网找研究实习、数据产品和质量评估，逐项对照投递要求。','先核对加班、出差、薪档条件和支付日，留好出勤证明。','数据产品与项目管理',2129,4,true),
  item('python','数据开发与自动化实习','intern',['code','sheet'],'day',300,500,'model',
    '同一校招中的技术岗位，要求 Python、现场每周至少 4 天、连续至少 3 个月，有院校与成绩要求。','写一个能检查缺失、重复和格式错误的脚本，附测试数据与说明。','用公开的小项目投递数据开发、工具开发或质量工程岗位。','明确测试任务范围和代码归属，不免费交付整套生产工具。','数据工程与软件开发',2155,4,true),
  item('short','短视频账号运营','intern',['media','text'],'day',150,150,'short',
    '2026 届校招中的实习价。转正收入另算。','做一个短脚本、分镜、样片和复盘表。','找品牌内容团队，附上原创脚本与演示链接。','明确素材版权、设备、每周产量和周末排期，拒绝借出个人账号。','全媒体运营',4244,3,true),
  item('cut','短视频剪辑实习','intern',['media'],'day',130,130,'cut',
    '宣讲样本要求独立剪辑、提交视频作品。','将自摄片段剪成两个不同节奏的 30 秒版本。','查高校就业网页的剪辑和后期实习。','先问素材授权、修改范围、加班与作品展示权限。','后期制作',2233,3,true),
  item('film','外景摄影与剪辑','intern',['media','lang'],'month',2000,3000,'film',
    '样本有相关专业、语言和作品集要求，实习 3 至 6 个月，每周协商 1 至 3 天。','用现有设备拍一段 45 秒场景短片，附脚本和授权清单。','找影像制作团队或品牌内容部门，展示自制作品。','问清出勤与实际月酬关系，确认交通、设备、肖像许可和现场保障。','商业摄影与剪辑',4174,3,true),
  item('qa','软件功能测试实习','intern',['code','text'],'sample',null,null,'test',
    '样本要求全职到岗，未以可比口径列出日薪。','给自己的小工具写 10 条用例，包含期望、结果、截图和复现步骤。','在校招平台搜功能测试、软件质量或测试助理。','确认带教、工作时段、工资和岗位期限，测试仅限获得授权的范围。','软件测试与质量管理',4091,2,true),
  item('sheet','订单整理与周报','service',['sheet'],'sample',null,null,null,
    '自拟服务，先用模拟数据验证需求，按表数和更新频次议价。','把 30 条模拟订单做成原表、清洗表和一页周报，标出重复记录。','向熟悉的小店或社团展示样表，先问哪张表每周最耗时间。','只收脱敏副本。约定行数、字段、一次修改和付款日，按小批次验收。','商务数据分析',4121,1,true),
  item('edit','双语菜单与资料校对','service',['lang','text'],'sample',null,null,null,
    '自拟服务，仅接能独立核验的语言与题材。','把一页自写菜单做成双语对照，核对金额、数字与术语。','向有实际多语需求的店铺展示一页前后对照。','按字数或页数定价，不处理代考、代写、机密或需持证的证明翻译。','翻译与本地化',2250,1,false),
  item('layout','演示稿与活动排版','service',['media','text'],'sample',null,null,null,
    '自拟服务，限合法授权的商业或活动资料。','用虚构活动做封面、时间线和图表三页，准备带水印预览。','给活动主办方看前后对照，先试一小页付费排版。','书面约定页数、源文件、字体授权和修改次数，不代写学业任务。','视觉设计',4160,1,false),
  item('shop','商品图与上架文案','service',['media','text'],'sample',null,null,null,
    '自拟服务，先用自己的物品，不囤货、不垫付采购款。','拍三张实物图，写一份规格和使用场景说明。','向小商家展示同一商品的主图、细节图和参数表。','按商品数量交付，核实图片和宣传授权，不刷单或代收款。','电商运营',4014,2,true),
  item('automation','表格自动化小工具','service',['code','sheet'],'sample',null,null,null,
    '自拟服务，先从单一文件格式、单一需求开始。','用模拟文件演示一键合并和错误提示，附一页使用说明。','给有固定月报需求的小团队演示，先确定能节约哪一道工序。','先按样例验收，约定支持期限，禁止索要真实账号和生产密钥。','程序设计与数据工程',4090,3,true),
  item('digest','公开信息核验简报','service',['text','sheet'],'sample',null,null,null,
    '自拟服务，需先找到愿为定期整理付费的读者。','给一个小行业做一页简报，每条附原始网页、日期和变化。','向社团或小团队展示样刊，询问哪类更新值得每周跟进。','仅使用允许引用的内容，约定篇数和核对范围，不搬运付费全文。','网络编辑与行业研究',2248,2,true)
];

export function rate(r) {
  if(r.low==null)return r.source?'公告未列可比金额':'待询价';
  return (r.low===r.high?r.low:r.low+'–'+r.high)+' 元/'+unitText[r.unit];
}

export function incomeOrder(unit,order='low') {
  const list=routes.filter(r=>r.unit===unit);
  if(unit==='sample')return list.sort((a,b)=>a.effort-b.effort);
  return list.sort((a,b)=>b[order]-a[order]);
}
