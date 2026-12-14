// 使用设备当地的钟表时间，不依赖时区偏移常量、网络或定位。
const defaults = {scheduled:true, dayStart:'06:30', nightStart:'18:30', motion:true};
const validTime = time=>typeof time==='string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
function validSchedule({dayStart,nightStart}) {
  return validTime(dayStart) && validTime(nightStart) && dayStart!==nightStart;
}
function readSchedule(d) {
  const result={...defaults};
  // 已保存旧版明暗模式的用户继续按原偏好显示。
  result.scheduled=d.scheduled===true;
  result.motion=d.motion!==false;
  if(validSchedule(d)) {
    result.dayStart=d.dayStart;
    result.nightStart=d.nightStart;
  }
  return result;
}
function nightAt(d, systemDark, now=new Date()) {
  if(!d.scheduled || !validSchedule(d)) return d.mode==='system'?systemDark:d.mode==='dark';
  const clock=[now.getHours(),now.getMinutes()].map(n=>String(n).padStart(2,'0')).join(':');
  const {dayStart,nightStart}=d;
  return dayStart<nightStart ? clock<dayStart || clock>=nightStart : clock>=nightStart && clock<dayStart;
}
// 对齐当地整分钟，避免 06:30:59 才切换。页面隐藏时由外部停止计时。
function nextMinute(now=new Date()) {
  return 60000 - now.getSeconds()*1000 - now.getMilliseconds();
}
export { defaults, readSchedule, validSchedule, nightAt, nextMinute };
