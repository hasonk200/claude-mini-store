// vCard（.vcf）讀寫：iPhone、Android、Google 通訊錄匯出嘅 2.1 / 3.0 / 4.0 都讀得。
// 匯出用 3.0（iPhone、Android、Google 都收），中文直接用 UTF-8。
import { cleanBirthday, isCJK, onlyDigits } from './logic.js';

// ---------- 檔案編碼 ----------
// 先睇 BOM；冇就試 UTF-8，唔啱再試 Big5（舊香港手機）同 Windows-1252。
export function decodeFile(buf) {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const tryDec = (enc, fatal, b = bytes) => { try { return new TextDecoder(enc, { fatal }).decode(b); } catch { return null; } };
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return tryDec('utf-8', false, bytes.subarray(3));
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return tryDec('utf-16le', false, bytes.subarray(2));
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return tryDec('utf-16be', false, bytes.subarray(2));
  return tryDec('utf-8', true) ?? tryDec('big5', true) ?? tryDec('windows-1252', false) ?? '';
}

// ---------- 解析 ----------
function splitUnquoted(s, sep) {
  const out = [];
  let cur = '', q = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '"') { q = !q; cur += ch; continue; }
    if (ch === '\\' && sep !== ':' && i + 1 < s.length) { cur += ch + s[++i]; continue; }
    if (ch === sep && !q) { out.push(cur); cur = ''; continue; }
    cur += ch;
  }
  out.push(cur);
  return out;
}

function logicalLines(text) {
  const raw = String(text).replace(/\r\n?/g, '\n').split('\n');
  const out = [];
  for (const line of raw) {
    const prev = out.length ? out[out.length - 1] : null;
    // quoted-printable 行尾有「=」= 下一行接住
    if (prev != null && /quoted-printable/i.test(prev.slice(0, prev.indexOf(':') + 1 || prev.length)) && /=$/.test(prev)) {
      out[out.length - 1] = prev.slice(0, -1) + line.replace(/^[ \t]/, '');
      continue;
    }
    // 3.0/4.0 摺行：下一行以空格或者 tab 開頭
    if (prev != null && /^[ \t]/.test(line)) { out[out.length - 1] = prev + line.slice(1); continue; }
    out.push(line);
  }
  return out.filter((l) => l.trim() !== '');
}

function parseLine(line) {
  let i = 0, q = false;
  for (; i < line.length; i++) {
    if (line[i] === '"') q = !q;
    else if (line[i] === ':' && !q) break;
  }
  if (i >= line.length) return null;
  const head = line.slice(0, i), value = line.slice(i + 1);
  const parts = splitUnquoted(head, ';');
  let name = parts.shift().trim();
  let group = '';
  const dot = name.lastIndexOf('.');
  if (dot > 0) { group = name.slice(0, dot).toLowerCase(); name = name.slice(dot + 1); }
  const params = { type: [] };
  for (const p of parts) {
    const eq = p.indexOf('=');
    if (eq < 0) {
      const v = p.trim().toLowerCase();
      if (['quoted-printable', 'base64', 'b', '8bit', '7bit'].includes(v)) params.encoding = v;
      else if (v) params.type.push(v);
      continue;
    }
    const k = p.slice(0, eq).trim().toLowerCase();
    const v = p.slice(eq + 1).trim().replace(/^"|"$/g, '');
    if (k === 'type') params.type.push(...v.toLowerCase().split(',').map((x) => x.trim()).filter(Boolean));
    else params[k] = v;
  }
  if (params.encoding) params.encoding = params.encoding.toLowerCase();
  return { group, name: name.toUpperCase(), params, value };
}

const UTF8 = new TextEncoder();
function decodeQP(s, charset) {
  const bytes = [];
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '=' && /^[0-9a-f]{2}$/i.test(s.slice(i + 1, i + 3))) { bytes.push(parseInt(s.slice(i + 1, i + 3), 16)); i += 2; }
    else {
      for (const b of UTF8.encode(ch)) bytes.push(b);
    }
  }
  const u8 = new Uint8Array(bytes);
  try { return new TextDecoder(charset || 'utf-8').decode(u8); } catch { return new TextDecoder('utf-8').decode(u8); }
}

const unescapeText = (s) => s.replace(/\\([\\;,nN:])/g, (_, c) => (c === 'n' || c === 'N' ? '\n' : c));

// 結構欄位（N、ADR、ORG）用分號分開；每段再解碼。
function components(prop) {
  const qp = prop.params.encoding === 'quoted-printable';
  return splitUnquoted(prop.value, ';').map((part) => (qp ? decodeQP(part, prop.params.charset) : unescapeText(part)).trim());
}
function textValue(prop) {
  if (prop.params.encoding === 'quoted-printable') return decodeQP(prop.value, prop.params.charset).trim();
  return unescapeText(prop.value).trim();
}

const APPLE_LABEL = /^_\$!<(.+)>!\$_$/;
function phoneLabel(types, custom) {
  if (custom) {
    const m = APPLE_LABEL.exec(custom);
    const c = (m ? m[1] : custom).trim();
    const k = c.toLowerCase();
    if (k === 'mobile' || k === 'iphone') return '手提';
    if (k === 'home') return '住宅';
    if (k === 'work') return '公司';
    if (k === 'main') return '主要';
    if (k === 'other') return '其他';
    if (c) return c.slice(0, 20);
  }
  const t = types.join(',');
  if (/cell|mobile|iphone/.test(t)) return '手提';
  if (/fax/.test(t)) return '傳真';
  if (/home/.test(t)) return '住宅';
  if (/work/.test(t)) return '公司';
  if (/main/.test(t)) return '主要';
  if (/pager/.test(t)) return '傳呼機';
  if (/other/.test(t)) return '其他';
  return '手提';
}
function emailLabel(types, custom) {
  if (custom) {
    const m = APPLE_LABEL.exec(custom);
    const k = (m ? m[1] : custom).trim().toLowerCase();
    if (k === 'work') return '公司';
    if (k === 'home') return '個人';
    if (k === 'other') return '其他';
    if (k) return (m ? m[1] : custom).trim().slice(0, 20);
  }
  const t = types.join(',');
  if (/work/.test(t)) return '公司';
  if (/other/.test(t)) return '其他';
  return '個人';
}

export function parseBirthday(raw, params = {}) {
  const s = String(raw || '').trim();
  let m = /^(?:(\d{4})|--)-?(\d{2})-?(\d{2})/.exec(s.replace(/\//g, '-'));
  if (!m) return null;
  let y = m[1] ? +m[1] : null;
  if (y === 1604 || params['x-apple-omit-year'] || y === 0) y = null;
  return cleanBirthday({ m: +m[2], d: +m[3], y });
}

function photoFrom(prop) {
  const v = prop.value.replace(/\s+/g, '');
  if (/^data:image\/(jpeg|jpg|png|gif|webp);base64,/i.test(v)) return v.replace(/^data:image\/jpg/i, 'data:image/jpeg');
  const enc = prop.params.encoding;
  if (enc === 'b' || enc === 'base64') {
    const t = (prop.params.type.find((x) => /jpe?g|png|gif|webp/.test(x)) || 'jpeg').replace('jpg', 'jpeg');
    if (/^[A-Za-z0-9+/=]+$/.test(v) && v.length > 100) return `data:image/${t};base64,${v}`;
  }
  return null;
}

// 一個檔案可以有好多張卡。回傳未清理嘅聯絡人（之後交俾 model.cleanContact）。
export function parseVCards(text) {
  const out = [];
  let props = null;
  for (const line of logicalLines(text)) {
    const p = parseLine(line);
    if (!p) continue;
    if (p.name === 'BEGIN' && /vcard/i.test(p.value)) { props = []; continue; }
    if (p.name === 'END' && /vcard/i.test(p.value)) { if (props) { const c = cardToContact(props); if (c) out.push(c); } props = null; continue; }
    if (props) props.push(p);
  }
  return out;
}

function cardToContact(props) {
  const labels = new Map();
  for (const p of props) if (p.name === 'X-ABLABEL' && p.group) labels.set(p.group, textValue(p));
  const c = { name: '', nick: '', org: '', title: '', phones: [], emails: [], address: '', bday: null, notes: '', groupNames: [], photoData: null, cadence: 0, fav: false };
  let n = null, label = '';
  for (const p of props) {
    switch (p.name) {
      case 'FN': c.name = textValue(p); break;
      case 'N': n = components(p); break;
      case 'NICKNAME': c.nick = textValue(p).split(',')[0].trim(); break;
      case 'ORG': c.org = components(p).filter(Boolean).join(' '); break;
      case 'TITLE': c.title = textValue(p); break;
      case 'ROLE': if (!c.title) c.title = textValue(p); break;
      case 'TEL': {
        const v = textValue(p).replace(/^tel:/i, '');
        if (onlyDigits(v).length >= 3) c.phones.push({ label: phoneLabel(p.params.type, labels.get(p.group)), value: v });
        break;
      }
      case 'EMAIL': {
        const v = textValue(p).replace(/^mailto:/i, '');
        if (v.includes('@')) c.emails.push({ label: emailLabel(p.params.type, labels.get(p.group)), value: v });
        break;
      }
      case 'ADR': {
        const [pobox, ext, street, city, region, code, country] = components(p);
        const line = [[ext, street].filter(Boolean).join(' '), city, [region, code].filter(Boolean).join(' '), country, pobox]
          .map((x) => (x || '').replace(/\s*\n\s*/g, ', ').trim()).filter(Boolean).join(', ');
        if (line && !c.address) c.address = line;
        break;
      }
      case 'LABEL': if (!label) label = textValue(p).replace(/\s*\n\s*/g, ', '); break;
      case 'BDAY': c.bday = parseBirthday(textValue(p), p.params); break;
      case 'NOTE': c.notes = textValue(p); break;
      case 'CATEGORIES': c.groupNames = textValue(p).split(',').map((x) => x.trim()).filter(Boolean); break;
      case 'PHOTO': if (!c.photoData) c.photoData = photoFrom(p); break;
      case 'X-KEEP-IN-TOUCH': c.cadence = Math.max(0, Math.round(+textValue(p) || 0)); break;
      case 'X-CONTACTS-STAR': c.fav = textValue(p) === '1'; break;
      default: break;
    }
  }
  if (!c.address && label) c.address = label;
  if (!c.name && n) {
    const [family = '', given = '', middle = '', prefix = '', suffix = ''] = n;
    c.name = isCJK([...(family + given)][0]) ? `${family}${given}`.trim() : [prefix, given, middle, family, suffix].filter(Boolean).join(' ');
  }
  if (!c.name) c.name = c.org || c.nick || c.phones[0]?.value || c.emails[0]?.value || '';
  if (!c.name) return null;
  return c;
}

// ---------- 輸出 ----------
const esc = (s) => String(s ?? '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');

// 每行最多 75 個位元組，唔會切開一個中文字。
export function foldLine(line) {
  const out = [];
  let cur = '', bytes = 0;
  for (const ch of line) {
    const cp = ch.codePointAt(0);
    const b = cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4;
    const limit = out.length ? 74 : 75;
    if (bytes + b > limit) { out.push(cur); cur = ''; bytes = 0; }
    cur += ch; bytes += b;
  }
  out.push(cur);
  return out.join('\r\n ');
}

function splitName(name) {
  const s = String(name || '').trim();
  const chars = [...s];
  if (isCJK(chars[0]) && chars.length >= 2 && chars.length <= 4 && chars.every(isCJK)) return [chars[0], chars.slice(1).join('')];
  const words = s.split(/\s+/);
  if (words.length > 1 && !isCJK(chars[0])) return [words[words.length - 1], words.slice(0, -1).join(' ')];
  return ['', s];
}

const PHONE_TYPE = { 手提: 'CELL', 住宅: 'HOME', 公司: 'WORK', 傳真: 'FAX', 主要: 'MAIN' };

export function toVCard(c, { groupNames = [], photo = null } = {}) {
  const L = ['BEGIN:VCARD', 'VERSION:3.0'];
  const [family, given] = splitName(c.name);
  L.push(`FN:${esc(c.name)}`);
  L.push(`N:${esc(family)};${esc(given)};;;`);
  if (c.nick) L.push(`NICKNAME:${esc(c.nick)}`);
  if (c.org) L.push(`ORG:${esc(c.org)}`);
  if (c.title) L.push(`TITLE:${esc(c.title)}`);
  c.phones.forEach((p, i) => {
    const t = PHONE_TYPE[p.label];
    if (t) L.push(`TEL;TYPE=${t}${i === 0 ? ',PREF' : ''}:${esc(p.value)}`);
    else { L.push(`item${i + 1}.TEL${i === 0 ? ';TYPE=PREF' : ''}:${esc(p.value)}`); L.push(`item${i + 1}.X-ABLabel:${esc(p.label)}`); }
  });
  c.emails.forEach((e) => L.push(`EMAIL;TYPE=INTERNET,${e.label === '公司' ? 'WORK' : e.label === '其他' ? 'OTHER' : 'HOME'}:${esc(e.value)}`));
  if (c.address) L.push(`ADR;TYPE=HOME:;;${esc(c.address)};;;;`);
  if (c.bday) {
    const md = `${String(c.bday.m).padStart(2, '0')}-${String(c.bday.d).padStart(2, '0')}`;
    L.push(c.bday.y ? `BDAY:${c.bday.y}-${md}` : `BDAY;X-APPLE-OMIT-YEAR=1604:1604-${md}`);
  }
  if (c.notes) L.push(`NOTE:${esc(c.notes)}`);
  if (groupNames.length) L.push(`CATEGORIES:${groupNames.map((g) => esc(g)).join(',')}`);
  if (c.cadence) L.push(`X-KEEP-IN-TOUCH:${c.cadence}`);
  if (c.fav) L.push('X-CONTACTS-STAR:1');
  if (photo) {
    const m = /^data:image\/(jpeg|png);base64,(.+)$/.exec(photo);
    if (m) L.push(`PHOTO;ENCODING=b;TYPE=${m[1].toUpperCase()}:${m[2]}`);
  }
  L.push('END:VCARD');
  return L.map(foldLine).join('\r\n');
}
