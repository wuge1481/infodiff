const icons = {
  chip:'M5 5h14v14H5zM9 9h6v6H9zM8 2v3m4-3v3m4-3v3M8 19v3m4-3v3m4-3v3M2 8h3m-3 4h3m-3 4h3M19 8h3m-3 4h3m-3 4h3',
  lock:'M7 10h10q2 0 2 2v7q0 2-2 2H7q-2 0-2-2v-7q0-2 2-2M8 10V7a4 4 0 0 1 8 0v3M12 14v3',
  globe:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2c-6 6-6 14 0 20 6-6 6-14 0-20Z',
  grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  search:'M18 18l4 4M19 11a8 8 0 1 1-16 0 8 8 0 1 1 16 0',
  moon:'M20.7 14.1A9.1 9.1 0 0 1 9.9 3.3 9.1 9.1 0 1 0 20.7 14.1Z',
  sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
  refresh:'M20 10a8.3 8.3 0 0 0-14-4L3 9m0-6v6h6m-5 5a8.3 8.3 0 0 0 14 4l3-3m0 6v-6h-6',
  close:'M5 5l14 14M19 5 5 19', down:'m6 9 6 6 6-6', right:'m9 6 6 6-6 6',
  arrow:'M6 18 18 6M7 6h11v11', back:'M12 20V4m-7 7 7-7 7 7',
  copy:'M10 8h9q2 0 2 2v10q0 2-2 2h-9q-2 0-2-2V10q0-2 2-2ZM4 16q-2 0-2-2V4q0-2 2-2h10q2 0 2 2',
  calendar:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M7 3v4m10-4v4M3 10h18M8 14h1m3 0h1m3 0h1M8 17h1m3 0h1',
  bookmark:'M6 3h12q1 0 1 1v17l-7-4-7 4V4q0-1 1-1Z',
  sparkle:'M10 4C11 10 12 12 18 13C12 14 11 16 10 22C9 16 8 14 2 13C8 12 9 10 10 4ZM18 2v6m-3-3h6',
  flame:'M12 22c-8 0-11-9-5-15 0 3 2 4 2 4s4-3 3-9c4 2 8 8 8 12 0 4-3 8-8 8Zm0 0c-4 0-4-5 1-9 0 2 2 3 2 5 0 2-1 4-3 4Z',
  cloud:'M7 19a5 5 0 0 1-1-10 7 7 0 0 1 13 2 4 4 0 0 1-1 8H7Z',
  settings:'M3 7h4m5 0h9M3 17h9m5 0h4M12 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Zm5 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z',
  link:'M9 14a5 5 0 0 0 7 0l4-4a5 5 0 0 0-7-7l-2 2m2 14-2 2a5 5 0 0 1-7-7l4-4a5 5 0 0 1 7 0',
  list:'M8 5h13M8 12h13M8 19h13M3 5h.5M3 12h.5M3 19h.5',
  clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7v5l3 2',
  pin:'M19 10c0 5-7 12-7 12S5 15 5 10a7 7 0 1 1 14 0ZM14.5 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
};

function icon(name, size = 18) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[name]}"/></svg>`;
}
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c =>
  ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);

function safeUrl(raw) {
  try {
    const url = new URL(raw);
    if (!url.username && !url.password && ['http:', 'https:'].includes(url.protocol)) return url.href;
  } catch { /* Invalid feed URL */ }
  return '';
}
function external(url, html, cls='') {
  const href = safeUrl(url);
  return href ? `<a class="${cls}" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${html}</a>` : `<span>${html}</span>`;
}
function chip(key, value, label, active) {
  return `<button class="chip" data-${key}="${esc(value)}" aria-pressed="${active}">${esc(label)}</button>`;
}
function matches(query, ...fields) {
  if (!query) return true;
  const content = fields.flat().filter(Boolean).join(' ').normalize('NFKC').toLowerCase();
  return query.normalize('NFKC').toLowerCase().trim().split(/\s+/).every(t => content.includes(t));
}
function dayLabel(day) {
  if (!/^\d{4}-\d\d-\d\d$/.test(day)) return '';
  return new Date(day+'T12:00:00+08:00').toLocaleDateString('zh-CN', {
    month:'long', day:'numeric', weekday:'long', timeZone:'Asia/Shanghai'
  });
}
function stamp(iso) {
  if (!iso || isNaN(Date.parse(iso))) return '';
  return new Date(iso).toLocaleString('zh-CN', {
    month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', hourCycle:'h23', timeZone:'Asia/Shanghai'
  });
}
function timeAgo(iso) {
  // 对只给出日期的出版记录不推测具体时刻。
  if (/^\d{4}-\d\d-\d\d$/.test(iso)) return iso.slice(5).replace('-','/');
  if (!iso || isNaN(Date.parse(iso))) return '';
  const mins = Math.floor((Date.now()-Date.parse(iso))/60000);
  if (mins < 1) return '刚刚';
  if (mins < 60) return `${mins} 分钟前`;
  if (mins < 1440) return `${Math.floor(mins/60)} 小时前`;
  return stamp(iso).slice(0,5);
}

// 私密浏览或配额用尽时，保留本页会话中的操作。
import {hasAccountField,profileRead,profileWrite} from './account-scope.js?v=52';
const memory = new Map();
const prefs = {
  get(name, fallback='') {
    if(hasAccountField(name))return profileRead(name)??fallback;
    if (memory.has(name)) return memory.get(name);
    try { return localStorage.getItem('infodiff-'+name) ?? fallback; } catch { return fallback; }
  },
  set(name, value) {
    if(hasAccountField(name))return profileWrite(name,value);
    memory.set(name, value);
    try {
      if (value === '') localStorage.removeItem('infodiff-'+name);
      else localStorage.setItem('infodiff-'+name, value);
      return true;
    } catch { return false; }
  },
  list(name) {
    try {
      const value = JSON.parse(this.get(name, '[]'));
      if (Array.isArray(value)) return value;
    } catch { /* legacy data */ }
    return [];
  }
};

export { icon, esc, safeUrl, external, chip, matches, dayLabel, stamp, timeAgo, prefs };
