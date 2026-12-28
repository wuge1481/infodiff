import {routes,skills} from './income-data.js?v=41';

// 三种方案都可切换。只给出练习与核验顺序，不能代替对工作地或岗位资格的确认。
export const tracks=[
  {time:4,name:'碎片时间',range:'每周少于 5 小时',idea:'先完成一个小样，核实工时和付款方。'},
  {time:8,name:'零垫付起步',range:'每周 5–10 小时',idea:'优先能反复交付的小单或校内岗位。只用现有设备。'},
  {time:15,name:'积累实习经验',range:'每周超过 10 小时',idea:'把样品做成项目案例，按出勤条件筛选实习。'}
];
export function trackIndex(hours) {
  return hours<5?0:hours<=10?1:2;
}
export function estimate(plan) {
  const billable=4*plan.time*plan.paid/100;
  return {billable,rate:plan.goal?Math.ceil((plan.goal+plan.cost)*100/billable)/100:0};
}
export function shortlist(plan) {
  const track=trackIndex(plan.time);
  const eligible=routes.filter(r=>{
    if(plan.remote&&!(r.type==='service'||r.id==='evaluation'))return false;
    if(['python','research'].includes(r.id)&&(plan.days<4||plan.time<28))return false;
    if(['film','cut','short','evaluation-office'].includes(r.id)&&(!plan.days||track<2))return false;
    if(r.id==='qa'&&(plan.days<5||plan.time<35))return false;
    if(track<2&&r.type==='intern'&&r.id!=='evaluation')return false;
    if(track===0&&(['office','event','evaluation'].includes(r.id)||r.effort>2))return false;
    return !plan.ready.length||plan.ready.includes(r.type);
  });
  return eligible.map(r=>{
    const overlap=r.skill.filter(k=>plan.skills.includes(k));
    const reasons=overlap.map(k=>skills[k]);
    const fit=track===2?r.type==='intern':track===1?r.repeat:r.effort===1;
    if(fit)reasons.push(['样品小','可重复交付','有实习案例'][track]);
    if(r.low!=null)reasons.push('有报酬样本');
    const score=(overlap.length?6:0)+overlap.length+(fit?4:0)+(r.low!=null?1:0);
    return {item:r,reasons,score};
  }).sort((a,b)=>b.score-a.score||a.item.effort-b.item.effort);
}
