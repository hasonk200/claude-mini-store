// CSV 讀寫：可以讀返自己匯出嘅檔，亦讀得 Google 通訊錄、Outlook 匯出嘅 CSV。
// 匯出加 BOM，Excel 打開中文唔會變亂碼。
import { cleanBirthday, dayKey, fromDayKey } from './logic.js';
import { parseBirthday } from './vcard.js';

export function parseCSV(text) {
  let s = String(text ?? '');
  if (s.charCodeAt(0) === 0xfeff) s = s.slice(1);
  const first = s.split(/\r?\n/, 1)[0] || '';
  const count = (ch) => first.split(ch).length - 1;
  const sep = [',', ';', '\t'].sort((a, b) => count(b) - count(a))[0];
  const rows = [];
  let row = [], cur = '', q = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (q) {
      if (ch === '"') { if (s[i + 1] === '"') { cur += '"'; i++; } else q = false; }
      else cur += ch;
      continue;
    }
    if (ch === '"' && cur === '') { q = true; continue; }
    if (ch === sep) { row.push(cur); cur = ''; continue; }
    if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && s[i + 1] === '\n') i++;
      row.push(cur); rows.push(row); row = []; cur = '';
      continue;
    }
    cur += ch;
  }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
  return rows.filter((r) => r.some((x) => String(x).trim() !== ''));
}

// 會被 Excel 當公式嘅開頭（= + - @）加一個 '，電話「+1 416…」先唔會變錯誤。
const guard = (v) => (/^[=+\-@]/.test(v) ? `'${v}` : v);
const unguard = (v) => (/^'[=+\-@]/.test(v) ? v.slice(1) : v);
function cell(v) {
  const s = guard(String(v ?? ''));
  return /[",\r\n]|^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
export function toCSV(rows) { return '﻿' + rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n'; }

const N = 3;
export const CSV_HEAD = [
  '名字', '暱稱', '公司', '職位',
  ...Array.from({ length: N }, (_, i) => [`電話${i + 1}`, `電話${i + 1}類別`]).flat(),
  ...Array.from({ length: N }, (_, i) => [`電郵${i + 1}`, `電郵${i + 1}類別`]).flat(),
  '地址', '生日', '群組', '星號', '保持聯絡（日）', '上次聯絡', '備註',
];

export function contactsToCSV(contacts, { groupName = () => '', lastAt = () => null } = {}) {
  const rows = [CSV_HEAD];
  for (const c of contacts) {
    const ph = Array.from({ length: N }, (_, i) => [c.phones[i]?.value || '', c.phones[i]?.label || '']).flat();
    // 多過三個電話就擺埋落最後一格，唔會唔見
    if (c.phones.length > N) ph[2 * N - 2] = c.phones.slice(N - 1).map((p) => p.value).join(' / ');
    const em = Array.from({ length: N }, (_, i) => [c.emails[i]?.value || '', c.emails[i]?.label || '']).flat();
    if (c.emails.length > N) em[2 * N - 2] = c.emails.slice(N - 1).map((e) => e.value).join(' / ');
    const b = c.bday ? (c.bday.y ? `${c.bday.y}-${String(c.bday.m).padStart(2, '0')}-${String(c.bday.d).padStart(2, '0')}` : `--${String(c.bday.m).padStart(2, '0')}-${String(c.bday.d).padStart(2, '0')}`) : '';
    const last = lastAt(c.id);
    rows.push([
      c.name, c.nick, c.org, c.title, ...ph, ...em, c.address, b,
      c.groups.map(groupName).filter(Boolean).join('; '), c.fav ? '是' : '', c.cadence || '', last ? dayKey(last) : '', c.notes,
    ]);
  }
  return toCSV(rows);
}

// 生日：2026-03-12、--03-12、3/12/1994（美式）、12/3/1994（日先，日 > 12 先判斷到）、3 月 12 日
export function parseLooseDate(s) {
  const t = String(s ?? '').trim();
  if (!t) return null;
  let m = /^(\d{1,2})\s*月\s*(\d{1,2})\s*日?$/.exec(t);
  if (m) return cleanBirthday({ m: +m[1], d: +m[2] });
  m = /^(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})/.exec(t);
  if (m) return cleanBirthday({ y: +m[1], m: +m[2], d: +m[3] });
  m = /^(\d{1,2})[/.](\d{1,2})[/.](\d{4})$/.exec(t);
  if (m) {
    let a = +m[1], b = +m[2];
    if (a > 12 && b <= 12) [a, b] = [b, a];
    return cleanBirthday({ m: a, d: b, y: +m[3] });
  }
  return parseBirthday(t);
}

const H = (s) => String(s ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
const SPLIT = /\s*:::\s*|\s*;\s*|\s*\/\s*(?=[+\d(])/;

// 由表頭估邊一欄係乜。回傳未清理嘅聯絡人。
export function csvToContacts(rows) {
  if (!rows.length) return [];
  const head = rows[0].map(H);
  const find = (...names) => head.findIndex((h) => names.some((n) => (n instanceof RegExp ? n.test(h) : h === n)));
  const col = {
    name: find('名字', '姓名', 'name', 'full name', 'display name', '顯示名稱', 'file as'),
    first: find('first name', 'given name', '名'),
    middle: find('middle name', 'additional name'),
    last: find('last name', 'family name', 'surname', '姓'),
    nick: find('暱稱', 'nickname'),
    org: find('公司', 'company', 'organization', 'organization name', 'organization 1 - name'),
    title: find('職位', 'title', 'job title', 'organization title', 'organization 1 - title'),
    address: find('地址', 'address', 'address 1 - formatted', 'home address', 'home street', 'business address', 'business street'),
    bday: find('生日', 'birthday'),
    groups: find('群組', 'labels', 'group membership', 'categories'),
    notes: find('備註', 'notes', 'note'),
    fav: find('星號', 'starred'),
    cadence: find('保持聯絡（日）', '保持聯絡'),
    lastContact: find('上次聯絡', 'last contacted'),
  };
  // 電話、電郵：成對（值 + 類別）或者單欄（Outlook 嘅 Mobile Phone 等）
  const phones = [], emails = [];
  head.forEach((h, i) => {
    let m;
    if ((m = /^(?:電話|phone)\s*(\d+)(?:\s*-\s*value)?$/.exec(h))) {
      const lab = head.findIndex((x) => new RegExp(`^(?:電話|phone)\\s*${m[1]}\\s*(?:-\\s*)?(?:類別|label|type)$`).test(x));
      phones.push({ v: i, l: lab });
    } else if ((m = /^(?:電郵|e-?mail)\s*(\d+)(?:\s*-\s*value)?$/.exec(h))) {
      const lab = head.findIndex((x) => new RegExp(`^(?:電郵|e-?mail)\\s*${m[1]}\\s*(?:-\\s*)?(?:類別|label|type)$`).test(x));
      emails.push({ v: i, l: lab });
    } else if (/^(mobile|home|business|primary|other|car|company main|work) phone$|^(手提|住宅|公司)電話$|^(電話|phone|tel|mobile)$/.test(h)) {
      phones.push({ v: i, l: -1, fixed: /mobile|手提/.test(h) ? '手提' : /home|住宅/.test(h) ? '住宅' : /business|work|company|公司/.test(h) ? '公司' : '手提' });
    } else if (/^e-?mail(?: address)?$|^e-?mail \d address$|^電郵$/.test(h)) {
      emails.push({ v: i, l: -1, fixed: '個人' });
    }
  });
  const get = (r, i) => (i >= 0 ? unguard(String(r[i] ?? '').trim()) : '');
  const out = [];
  for (const r of rows.slice(1)) {
    let name = get(r, col.name);
    if (!name) {
      const parts = [get(r, col.first), get(r, col.middle), get(r, col.last)];
      const cjk = /[㐀-鿿]/.test(parts.join(''));
      name = cjk ? `${parts[2]}${parts[0]}${parts[1]}` : parts.filter(Boolean).join(' ');
    }
    const c = {
      name, nick: get(r, col.nick), org: get(r, col.org), title: get(r, col.title),
      phones: [], emails: [], address: get(r, col.address).replace(/\s*\n\s*/g, ', '),
      bday: parseLooseDate(get(r, col.bday)), notes: get(r, col.notes), groupNames: [], fav: false, cadence: 0, lastAt: null,
    };
    for (const p of phones) for (const v of get(r, p.v).split(SPLIT).filter(Boolean)) {
      const lab = p.fixed || get(r, p.l);
      c.phones.push({ label: /mobile|cell/i.test(lab) ? '手提' : /home/i.test(lab) ? '住宅' : /work/i.test(lab) ? '公司' : lab || '手提', value: v });
    }
    for (const e of emails) for (const v of get(r, e.v).split(SPLIT).filter((x) => x.includes('@'))) {
      const lab = e.fixed || get(r, e.l);
      c.emails.push({ label: /work/i.test(lab) ? '公司' : /home/i.test(lab) ? '個人' : lab || '個人', value: v });
    }
    for (const g of get(r, col.groups).split(/\s*:::\s*|\s*[;,]\s*/).filter(Boolean)) {
      if (/^\*\s*starred$/i.test(g)) c.fav = true;
      else if (!/^\*\s*/.test(g) && !/^(mycontacts|my contacts)$/i.test(g)) c.groupNames.push(g);
    }
    if (/^(是|yes|true|1|y|★)$/i.test(get(r, col.fav))) c.fav = true;
    c.cadence = Math.max(0, Math.round(+get(r, col.cadence) || 0));
    const lastContact = get(r, col.lastContact);
    if (lastContact) { const d = fromDayKey(lastContact); if (d) c.lastAt = +d; }
    if (!c.name) c.name = c.org || c.phones[0]?.value || c.emails[0]?.value || '';
    if (c.name) out.push(c);
  }
  return out;
}

