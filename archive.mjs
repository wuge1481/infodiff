// 所有归档都按北京时间落盘。日榜允许凌晨补跑，简报和原始数据保留自己的日期。
const DAY = 86400000;
const HOUR = 3600000;

export function beijingDate(value) {
  const t = new Date(value).getTime();
  return Number.isFinite(t) ? new Date(t + 8 * HOUR).toISOString().slice(0, 10) : "";
}

export function boardDateAt(value) {
  return beijingDate(new Date(value).getTime() - 2 * HOUR);
}

export function precedingDay(day, offset) {
  return new Date(Date.parse(day + "T00:00Z") - offset * DAY).toISOString().slice(0, 10);
}

export function belongsTo(day, name, record) {
  if (!record || record.stale) return false;
  if (name === "digest.json" || name === "daily.json") {
    return record.date === day && Array.isArray(record.items) && record.items.length > 0;
  }
  return !!record.updatedAt && beijingDate(record.updatedAt) === day;
}

// 新快照跨日、过期或缺失时，先保留已验证的存档，再尝试从 Git 找回当天的记录。
export function selectSnapshot(day, name, current, prior, fromGit) {
  if (belongsTo(day, name, current)) return current;
  if (belongsTo(day, name, prior)) return prior;
  const historic = fromGit(day, name);
  return belongsTo(day, name, historic) ? historic : null;
}
