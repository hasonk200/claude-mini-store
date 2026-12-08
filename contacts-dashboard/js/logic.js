// 純函式：日期、生日、保持聯絡、搜尋、排序、統計、重複。
// 冇 DOM，Node 測試可以直接 import。所有日期都用「本地時間」計，唔用 toISOString。

export const DAY = 86400000;
const pad = (n) => String(n).padStart(2, '0');

// ---------- 日期 ----------
export function startOfDay(t) { const d = new Date(t); d.setHours(0, 0, 0, 0); return d; }
export function addDays(t, n) { const d = new Date(t); d.setDate(d.getDate() + n); return d; }
// 由 a 到 b 相隔幾多個本地日（b 較遲就係正數）。夏令時間嗰日 23 或 25 個鐘都計一日。
export function dayDiff(a, b) { return Math.round((startOfDay(b) - startOfDay(a)) / DAY); }
export function dayKey(t) { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
// 'YYYY-MM-DD' 當本地日期，預設放喺中午，避免時區令日期跳一日。
export function fromDayKey(k, hour = 12) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(k || ''));
  if (!m) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3], hour);
  return d.getMonth() === +m[2] - 1 ? d : null;
}
// 一個星期由星期一開始。
export function weekStart(t) { const d = startOfDay(t); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d; }

export const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];
export function fmtDate(t, opt = {}) {
  const d = new Date(t);
  let s = `${d.getMonth() + 1} 月 ${d.getDate()} 日`;
  if (opt.year) s = `${d.getFullYear()} 年 ${s}`;
  if (opt.weekday) s += ` 星期${WEEKDAYS[d.getDay()]}`;
  return s;
}
export function fmtShort(t) { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()}`; }
export function fmtTime(t) { const d = new Date(t); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; }

// 「今日／尋日／3 日前／2 個月後」
export function relDay(t, now) {
  const n = dayDiff(t, now);
  if (n === 0) return '今日';
  if (n === 1) return '尋日';
  if (n === 2) return '前日';
  if (n === -1) return '聽日';
  if (n === -2) return '後日';
  const a = Math.abs(n);
  const span = a < 60 ? `${a} 日` : a < 730 ? `${Math.round(a / 30.44)} 個月` : `${Math.floor(a / 365.25)} 年`;
  return n > 0 ? `${span}前` : `${span}後`;
}
// 「45 日」「3 個月」「2 年」
export function spanText(days) {
  const a = Math.abs(Math.round(days));
  if (a < 60) return `${a} 日`;
  if (a < 730) return `${Math.round(a / 30.44)} 個月`;
  return `${Math.floor(a / 365.25)} 年`;
}

// ---------- 生日 ----------
const MONTH_DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
export function isLeap(y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }
// 整理生日：月日一定要啱；年份唔啱（或者係 iPhone 用嚟代表「冇年份」嘅 1604）就當冇年份。
export function cleanBirthday(b, now = new Date()) {
  if (!b) return null;
  const m = Math.trunc(+b.m), d = Math.trunc(+b.d);
  if (!(m >= 1 && m <= 12) || !(d >= 1 && d <= MONTH_DAYS[m - 1])) return null;
  let y = b.y == null || b.y === '' ? null : Math.trunc(+b.y);
  if (y != null && (!(y >= 1900 && y <= new Date(now).getFullYear()) || (m === 2 && d === 29 && !isLeap(y)))) y = null;
  return y ? { m, d, y } : { m, d };
}
// 2 月 29 日生日喺平年當 2 月 28 日。
export function birthdayOn(b, year) { return new Date(year, b.m - 1, b.m === 2 && b.d === 29 && !isLeap(year) ? 28 : b.d); }
export function nextBirthday(b, now) {
  const t = startOfDay(now);
  let n = birthdayOn(b, t.getFullYear());
  if (n < t) n = birthdayOn(b, t.getFullYear() + 1);
  return n;
}
export function birthdayInfo(b, now) {
  if (!b) return null;
  const next = nextBirthday(b, now);
  return { next, days: dayDiff(now, next), age: b.y ? next.getFullYear() - b.y : null };
}
export function fmtBirthday(b) { return b ? `${b.m} 月 ${b.d} 日` : ''; }
export function upcomingBirthdays(contacts, now, within = 30) {
  const out = [];
  for (const c of contacts) {
    const info = birthdayInfo(c.bday, now);
    if (info && info.days <= within) out.push({ c, ...info });
  }
  return out.sort((a, b) => a.days - b.days || a.c.name.localeCompare(b.c.name));
}

// ---------- 保持聯絡 ----------
export const CADENCES = [
  { days: 0, label: '唔使提我' },
  { days: 7, label: '每星期' },
  { days: 14, label: '每兩星期' },
  { days: 30, label: '每個月' },
  { days: 90, label: '每三個月' },
  { days: 180, label: '每半年' },
  { days: 365, label: '每年' },
];
export function cadenceLabel(days) {
  return CADENCES.find((c) => c.days === days)?.label ?? (days ? `每 ${days} 日` : '唔使提我');
}
// 「就快到」嘅提早日數：每星期提早 1 日，每個月 6 日，最多 7 日。
export function soonWindow(cadence) { return Math.min(7, Math.max(1, Math.round(cadence * 0.2))); }

// 每位聯絡人最近一次紀錄（cid → log）
export function lastContacts(logs) {
  const m = new Map();
  for (const l of logs) {
    if (l.deletedAt) continue;
    const cur = m.get(l.cid);
    if (!cur || l.at > cur.at) m.set(l.cid, l);
  }
  return m;
}

// 狀態：none 冇設定、never 設咗但未有紀錄、snoozed 暫停中、overdue 過咗、soon 就快、ok 未到
export function followState(c, last, now) {
  const cad = +c.cadence || 0;
  const since = last ? dayDiff(last.at, now) : null;
  if (!cad) return { kind: 'none', since };
  if (c.snoozeUntil && c.snoozeUntil > +now) return { kind: 'snoozed', since, until: c.snoozeUntil };
  if (!last) return { kind: 'never', since: null };
  const due = addDays(startOfDay(last.at), cad);
  const left = dayDiff(now, due);
  if (left < 0) return { kind: 'overdue', since, due, over: -left };
  if (left <= soonWindow(cad)) return { kind: 'soon', since, due, left };
  return { kind: 'ok', since, due, left };
}

// 跟進清單：過咗嘅排最耐嗰個先；就快到嘅排最快到期先。
export function followLists(contacts, logs, now) {
  const last = lastContacts(logs);
  const out = { overdue: [], soon: [], never: [], snoozed: [], last };
  for (const c of contacts) {
    const s = followState(c, last.get(c.id), now);
    if (out[s.kind]) out[s.kind].push({ c, s, last: last.get(c.id) || null });
  }
  out.overdue.sort((a, b) => b.s.over - a.s.over || a.c.name.localeCompare(b.c.name));
  out.soon.sort((a, b) => a.s.left - b.s.left || a.c.name.localeCompare(b.c.name));
  out.never.sort((a, b) => compareContacts(a.c, b.c));
  out.snoozed.sort((a, b) => a.s.until - b.s.until);
  return out;
}

// ---------- 搜尋 ----------
export function norm(s) { return String(s ?? '').normalize('NFKC').toLowerCase().trim(); }
export function onlyDigits(s) { return String(s ?? '').replace(/\D+/g, ''); }
export function latinize(s) { return String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, ''); }

function termScore(c, t, groupNames) {
  const name = norm(c.name), nick = norm(c.nick);
  if (name.startsWith(t) || nick.startsWith(t)) return 100;
  const ln = norm(latinize(c.name));
  if (ln.split(/\s+/).some((w) => w.startsWith(t))) return 80;
  if (name.includes(t) || nick.includes(t) || ln.includes(t)) return 60;
  if (norm(c.org).includes(t) || norm(c.title).includes(t)) return 40;
  const d = onlyDigits(t);
  if (d.length >= 3 && /^[\d\s\-()+.]+$/.test(t) && (c.phones || []).some((p) => onlyDigits(p.value).includes(d))) return 50;
  if ((c.emails || []).some((e) => norm(e.value).includes(t))) return 35;
  if (groupNames.some((g) => norm(g).includes(t))) return 20;
  if (norm(c.address).includes(t)) return 15;
  if (norm(c.notes).includes(t)) return 10;
  return 0;
}
// 0 = 唔中；數字越大越前。空白分隔嘅每個字都要中。
export function searchScore(c, q, groupNames = []) {
  const terms = norm(q).split(/\s+/).filter(Boolean);
  if (!terms.length) return 1;
  let total = 0;
  for (const t of terms) {
    const s = termScore(c, t, groupNames);
    if (!s) return 0;
    total += s;
  }
  return total;
}
// 搵出名入面要標示嘅位置（只標名字，唔標電話）
export function matchRange(text, q) {
  const terms = norm(q).split(/\s+/).filter(Boolean);
  const n = norm(text);
  for (const t of terms) {
    const i = n.indexOf(t);
    if (i >= 0 && n.length === String(text).length) return [i, i + t.length];
  }
  return null;
}

// ---------- 排序同索引（英文 A–Z，中文按姓氏筆劃）----------
const CJK = /[㐀-鿿豈-﫿\u{20000}-\u{3134f}]/u;
export const isCJK = (ch) => CJK.test(ch || '');
let cols = null;
function collators() {
  if (cols) return cols;
  const make = (loc, opt) => { try { return new Intl.Collator(loc, opt); } catch { return new Intl.Collator(undefined, opt); } };
  const stroke = make('zh-Hant-u-co-stroke');
  const latin = make('en', { sensitivity: 'base', numeric: true });
  // CLDR 筆劃排序喺每個筆劃數前面有一個分界字串（U+FDD0 加點字符號）。用佢逐個比較就知道筆劃數。
  const boundary = (n) => '﷐' + String.fromCharCode(0x2800 + n);
  const count = (ch) => {
    let lo = 1, hi = 64, n = 0;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (stroke.compare(boundary(mid), ch) <= 0) { n = mid; lo = mid + 1; } else hi = mid - 1;
    }
    return n;
  };
  let ok = false;
  try { ok = count('一') === 1 && count('王') === 4 && count('陳') === 11 && count('黃') === 12; } catch { ok = false; }
  cols = { stroke, latin, count, ok };
  return cols;
}
const strokeCache = new Map();
export function strokeCount(ch) {
  const c = collators();
  if (!c.ok) return 0;
  if (!strokeCache.has(ch)) strokeCache.set(ch, c.count(ch));
  return strokeCache.get(ch);
}
export function strokeSupported() { return collators().ok; }

const firstChar = (name) => [...String(name ?? '').trim()][0] || '';
const sectionCache = new Map();
// rank：A–Z = 1–26，中文 = 100 + 筆劃，其他符號 = 999
export function sectionOf(name) {
  const key0 = String(name ?? '');
  if (sectionCache.has(key0)) return sectionCache.get(key0);
  const ch = firstChar(name);
  const L = latinize(ch).toUpperCase();
  let s;
  if (/^[A-Z]$/.test(L)) s = { key: L, label: L, short: L, rank: L.charCodeAt(0) - 64, kind: 'latin' };
  else if (isCJK(ch)) {
    const n = strokeCount(ch);
    s = n ? { key: 's' + n, label: `${n} 劃`, short: String(n), rank: 100 + n, kind: 'cjk' }
      : { key: 'cjk', label: '中文', short: '中', rank: 100, kind: 'cjk' };
  } else s = { key: '#', label: '#', short: '#', rank: 999, kind: 'other' };
  if (sectionCache.size > 5000) sectionCache.clear();
  sectionCache.set(key0, s);
  return s;
}
export function compareNames(a, b) {
  const sa = sectionOf(a), sb = sectionOf(b);
  if (sa.rank !== sb.rank) return sa.rank - sb.rank;
  const c = collators();
  return (sa.kind === 'cjk' ? c.stroke : c.latin).compare(String(a), String(b));
}
export function compareContacts(a, b) { return compareNames(a.name, b.name) || String(a.id).localeCompare(String(b.id)); }

// 頭像文字：中文名用最後兩個字（通常係名），英文名用首尾字母。
export function avatarText(name) {
  const s = String(name ?? '').trim();
  if (!s) return '?';
  const chars = [...s];
  if (isCJK(chars[0])) {
    const cjk = chars.filter(isCJK);
    return cjk.length <= 2 ? cjk.join('') : cjk.slice(-2).join('');
  }
  const letters = s.split(/\s+/).map((w) => [...latinize(w)].find((ch) => /[a-z0-9]/i.test(ch)) || '').filter(Boolean);
  if (!letters.length) return chars[0];
  return (letters[0] + (letters.length > 1 ? letters[letters.length - 1] : '')).toUpperCase();
}

// ---------- 聯絡方式連結 ----------
export function telHref(v) { const s = String(v ?? '').replace(/[^\d+]/g, ''); return s ? 'tel:' + s : ''; }
export function smsHref(v) { const s = String(v ?? '').replace(/[^\d+]/g, ''); return s ? 'sms:' + s : ''; }
// WhatsApp 要國家碼：有「+」就照用；10 位數當北美（+1）；8 位數當香港（+852）。
export function waNumber(v) {
  const raw = String(v ?? '').trim();
  const d = onlyDigits(raw);
  if (!d) return '';
  if (raw.startsWith('+')) return d;
  if (raw.startsWith('00')) return d.slice(2);
  if (d.length === 10) return '1' + d;
  if (d.length === 8) return '852' + d;
  return d;
}
export function waHref(v) { const n = waNumber(v); return n.length >= 8 ? 'https://wa.me/' + n : ''; }
export function mapHref(addr) { const a = String(addr ?? '').trim(); return a ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(a) : ''; }

// ---------- 統計 ----------
export function weekly(logs, now, weeks = 12) {
  const first = addDays(weekStart(now), -7 * (weeks - 1));
  const rows = Array.from({ length: weeks }, (_, i) => ({ start: addDays(first, 7 * i), count: 0 }));
  for (const l of logs) {
    if (l.deletedAt || l.at < +first || l.at > +now) continue;
    const i = Math.floor(dayDiff(first, l.at) / 7);
    if (i >= 0 && i < weeks) rows[i].count++;
  }
  return rows;
}
export function channelCounts(logs, now, days = 90) {
  const from = +addDays(startOfDay(now), -(days - 1));
  const m = new Map();
  for (const l of logs) {
    if (l.deletedAt || l.at < from || l.at > +now) continue;
    m.set(l.type, (m.get(l.type) || 0) + 1);
  }
  return [...m].map(([type, count]) => ({ type, count })).sort((a, b) => b.count - a.count);
}
// [from, to) 期間有聯絡過嘅人
export function reachedSet(logs, from, to) {
  const s = new Set();
  for (const l of logs) if (!l.deletedAt && l.at >= +from && l.at < +to) s.add(l.cid);
  return s;
}

// ---------- 重複 ----------
export function phoneKey(v) { const d = onlyDigits(v); return d.length >= 7 ? d.slice(-8) : ''; }
function contactKeys(c) {
  const keys = [];
  for (const p of c.phones || []) { const k = phoneKey(p.value); if (k) keys.push('p:' + k); }
  for (const e of c.emails || []) { const k = norm(e.value); if (k.includes('@')) keys.push('e:' + k); }
  const n = norm(c.name).replace(/\s+/g, '');
  if (n) keys.push('n:' + n);
  return keys;
}
// 同電話（尾 8 位）、同電郵或者同名就當「可能重複」，用 union-find 分組。
export function findDuplicates(contacts) {
  const parent = new Map(contacts.map((c) => [c.id, c.id]));
  const find = (x) => { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x); } return x; };
  const seen = new Map();
  for (const c of contacts) {
    for (const k of contactKeys(c)) {
      if (seen.has(k)) parent.set(find(c.id), find(seen.get(k)));
      else seen.set(k, c.id);
    }
  }
  const groups = new Map();
  for (const c of contacts) {
    const r = find(c.id);
    if (!groups.has(r)) groups.set(r, []);
    groups.get(r).push(c);
  }
  return [...groups.values()].filter((g) => g.length > 1);
}

// 將 inc 嘅資料補入 base：空嘅欄位補上，電話／電郵／群組合併，備註唔同就加喺後面。
export function mergeContact(base, inc) {
  const out = structuredClone(base);
  let changed = false;
  for (const f of ['nick', 'org', 'title', 'address']) {
    if (!out[f] && inc[f]) { out[f] = inc[f]; changed = true; }
  }
  if (!out.bday && inc.bday) { out.bday = { ...inc.bday }; changed = true; }
  else if (out.bday && inc.bday && !out.bday.y && inc.bday.y && out.bday.m === inc.bday.m && out.bday.d === inc.bday.d) { out.bday = { ...inc.bday }; changed = true; }
  out.phones = out.phones || [];
  for (const p of inc.phones || []) {
    const k = phoneKey(p.value) || onlyDigits(p.value);
    if (k && !out.phones.some((x) => (phoneKey(x.value) || onlyDigits(x.value)) === k)) { out.phones.push({ ...p }); changed = true; }
  }
  out.emails = out.emails || [];
  for (const e of inc.emails || []) {
    if (e.value && !out.emails.some((x) => norm(x.value) === norm(e.value))) { out.emails.push({ ...e }); changed = true; }
  }
  for (const g of inc.groups || []) {
    if (!out.groups.includes(g)) { out.groups.push(g); changed = true; }
  }
  if (inc.notes && !norm(out.notes).includes(norm(inc.notes))) {
    out.notes = out.notes ? `${out.notes}\n${inc.notes}` : inc.notes;
    changed = true;
  }
  if (inc.cadence && !out.cadence) { out.cadence = inc.cadence; changed = true; }
  return { changed, contact: out };
}

// 匯入前先睇清楚：邊啲係新、邊啲會補資料、邊啲一模一樣。
export function planImport(existing, incoming) {
  const byKey = new Map();
  for (const c of existing) for (const k of contactKeys(c)) if (!k.startsWith('n:')) byKey.set(k, c);
  const byName = new Map(existing.map((c) => [norm(c.name).replace(/\s+/g, ''), c]));
  const plan = { add: [], update: [], same: [] };
  const touched = new Map();
  const incsOf = new Map();
  for (const inc of incoming) {
    let base = null;
    for (const k of contactKeys(inc)) if (!k.startsWith('n:') && byKey.has(k)) { base = byKey.get(k); break; }
    if (!base) {
      const n = norm(inc.name).replace(/\s+/g, '');
      const cand = byName.get(n);
      // 同名而且兩邊都冇電話電郵，先當係同一個人
      if (cand && !(cand.phones || []).length && !(cand.emails || []).length) base = cand;
    }
    if (!base) { plan.add.push(inc); continue; }
    if (!incsOf.has(base.id)) incsOf.set(base.id, []);
    incsOf.get(base.id).push(inc);
    const cur = touched.get(base.id) || base;
    const { changed, contact } = mergeContact(cur, inc);
    if (changed) touched.set(base.id, contact);
    else if (!touched.has(base.id)) plan.same.push(inc);
  }
  for (const [id, next] of touched) plan.update.push({ base: existing.find((c) => c.id === id), next, incs: incsOf.get(id) });
  return plan;
}
