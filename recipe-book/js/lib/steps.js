// 步驟文字：找出時間（變成計時器）、找出提到的材料（煮食模式顯示份量）、整理貼上的步驟。純函式。
import { L } from '../i18n.js';
import { foldChar } from './text.js';

const NUM = '(?:\\d+(?:\\.\\d+)?|[零〇一二兩两三四五六七八九十百]+)';
const RANGE = `(${NUM})(?:\\s*(?:-|–|—|~|～|至|到)\\s*(${NUM}))?`;
const UNIT_MIN = '分鐘|分钟|分鍾|minutes?|mins?';
const UNIT_HOUR = '小時|小时|個鐘頭|個鐘|个钟头|个钟|鐘頭|hours?|hrs?';
const UNIT_SEC = '秒鐘|秒|seconds?|secs?';

const DURATION_RE = new RegExp(
  [
    `(?<halfhour>半(?:個|个)?(?:鐘頭|鐘|小時|小时))`,
    `(?<andhalf>(?:${NUM})?(?:個|个)半(?:鐘頭|鐘|小時|小时))`,
    `${RANGE}\\s*(?<unit>${UNIT_HOUR}|${UNIT_MIN}|${UNIT_SEC})(?![a-z])`,
  ].join('|'),
  'giu',
);

const CN = { 零: 0, 〇: 0, 一: 1, 二: 2, 兩: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };

function toNumber(s) {
  if (s == null || s === '') return NaN;
  if (/^\d/.test(s)) return Number(s);
  let total = 0;
  let digit = null;
  for (const ch of s) {
    if (ch in CN) digit = CN[ch];
    else if (ch === '十') { total += (digit ?? 1) * 10; digit = null; }
    else if (ch === '百') { total += (digit ?? 1) * 100; digit = null; }
    else return NaN;
  }
  return total + (digit ?? 0);
}

const unitSeconds = (unit) => {
  const u = unit.toLowerCase();
  if (/^(小時|小时|個鐘頭|個鐘|个钟头|个钟|鐘頭|hours?|hrs?)$/u.test(u)) return 3600;
  if (/^(秒鐘|秒|seconds?|secs?)$/u.test(u)) return 1;
  return 60;
};

/**
 * 找出步驟中的時間。回傳 [{ index, length, text, seconds, secondsMax }]。
 * 「1 小時 30 分鐘」會合併成一個；「15–20 分鐘」seconds 用較短的時間。
 */
export function findDurations(text) {
  const s = String(text || '');
  const found = [];
  DURATION_RE.lastIndex = 0;
  let m;
  while ((m = DURATION_RE.exec(s))) {
    let seconds = NaN;
    let secondsMax = null;
    if (m.groups.halfhour) seconds = 1800;
    else if (m.groups.andhalf) {
      const lead = m.groups.andhalf.match(new RegExp(`^(${NUM})`, 'u'));
      seconds = ((lead ? toNumber(lead[1]) : 1) + 0.5) * 3600;
    } else {
      const per = unitSeconds(m.groups.unit);
      seconds = toNumber(m[3]) * per;
      const max = m[4] != null ? toNumber(m[4]) * per : NaN;
      if (Number.isFinite(max) && max > seconds) secondsMax = max;
    }
    if (!Number.isFinite(seconds) || seconds <= 0 || seconds > 48 * 3600) continue;
    const per = m.groups.unit ? unitSeconds(m.groups.unit) : 3600;
    found.push({ index: m.index, length: m[0].length, text: m[0], seconds: Math.round(seconds), secondsMax: secondsMax && Math.round(secondsMax), per });
  }
  // 合併「1 小時 30 分鐘」「1 hour 30 min」
  const merged = [];
  for (const d of found) {
    const prev = merged[merged.length - 1];
    if (prev && !prev.secondsMax && !d.secondsMax && prev.per > d.per) {
      const gap = s.slice(prev.index + prev.length, d.index);
      if (/^\s*(?:又|零|and|,)?\s*$/iu.test(gap)) {
        prev.seconds += d.seconds;
        prev.length = d.index + d.length - prev.index;
        prev.text = s.slice(prev.index, prev.index + prev.length);
        continue;
      }
    }
    merged.push({ ...d });
  }
  return merged.map(({ per, ...rest }) => rest);
}

/** 計時器標籤：「15 分鐘」「1 小時 30 分鐘」「45 秒」。 */
export function formatDuration(seconds) {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const parts = [];
  if (h) parts.push(L(`${h} 小時`, `${h} hr`));
  if (m) parts.push(L(`${m} 分鐘`, `${m} min`));
  if (sec && !h) parts.push(L(`${sec} 秒`, `${sec} sec`));
  return parts.join(' ') || L('0 秒', '0 sec');
}

/** 倒數顯示：「4:05」「1:02:09」。 */
export function formatClock(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

// ---------- 步驟中提到的材料 ----------

// 位置不變的比較用字：只做一對一替換（異體字、简轉繁、細楷），所以 index 仍然對得上原文。
const fold = (s) => [...String(s)].map((ch) => foldChar(ch.toLowerCase())).join('');
const LATIN_END = /[a-z]$/;
const isWordChar = (ch) => /[a-z0-9]/.test(ch || '');

// 英文材料名：全名、單複數、後面幾個字（light soy sauce → soy sauce → sauce）。
function latinNamesFor(name) {
  const words = fold(name).replace(/[^a-z0-9\s'-]/g, ' ').split(/\s+/).filter(Boolean);
  const out = new Set();
  for (let k = words.length; k >= 1; k--) {
    const n = words.slice(words.length - k).join(' ');
    if (n.length < 3) continue;
    out.add(n);
    if (/ies$/.test(n)) out.add(n.replace(/ies$/, 'y'));
    else if (/(o|ch|sh|x)es$/.test(n)) out.add(n.replace(/es$/, ''));
    else if (/[^s]s$/.test(n)) out.add(n.slice(0, -1));
    else if (/y$/.test(n)) out.add(n.replace(/y$/, 'ies'));
    else out.add(`${n}s`);
  }
  return [...out];
}

const PREP_SUFFIX = /(碎|片|絲|粒|塊|段|末|蓉|茸|條|丁|球)$/u;
// 常見的「長名 → 步驟裡的短講法」。
const SHORT_NAMES = {
  清水: '水', 熱水: '水', 溫水: '水', 凍水: '水', 滾水: '水', 食用油: '油', 生油: '油', 植物油: '油',
  白糖: '糖', 砂糖: '糖', 細砂糖: '糖', 幼糖: '糖', 食鹽: '鹽', 幼鹽: '鹽', 雞蛋: '蛋', 蒜頭: '蒜',
  蒜瓣: '蒜', 薑片: '薑', 老薑: '薑', 青蔥: '蔥', 蔥花: '蔥', 京蔥: '蔥', 大蔥: '蔥',
};
const SINGLE_FIRST = new Set(['蒜', '薑', '蔥']);

function namesFor(name) {
  if (/^[\x00-\x7f]+$/.test(name)) return latinNamesFor(name);
  const base = fold(name).replace(/\s+/g, '');
  const out = new Set([base]);
  const noPrep = base.replace(PREP_SUFFIX, '');
  if (noPrep.length >= 2) out.add(noPrep);
  // 中文名詞的重點通常在後面：「豬排骨」→「排骨」、「板豆腐」→「豆腐」
  for (let len = base.length - 1; len >= 2; len--) out.add(base.slice(base.length - len));
  if (SHORT_NAMES[base]) out.add(SHORT_NAMES[base]);
  if (base.length <= 2 && SINGLE_FIRST.has(base[0])) out.add(base[0]);
  return [...out].filter((n) => n.length >= 2 || n === base || Object.values(SHORT_NAMES).includes(n) || SINGLE_FIRST.has(n));
}

/**
 * 找出步驟提到哪些材料。items 是 parseIngredients 的材料。
 * 回傳 [{ index, length, item }]，按出現次序；每樣材料只回傳第一次，長的名先配對，不重疊。
 */
export function findMentions(stepText, items) {
  const text = fold(stepText || '');
  const candidates = [];
  items.forEach((item, order) => {
    if (!item || item.type !== 'item' || !item.name) return;
    for (const n of namesFor(item.name)) candidates.push({ n, item, order });
  });
  candidates.sort((a, b) => b.n.length - a.n.length || a.order - b.order);
  const taken = new Array(text.length).fill(false);
  const seen = new Set();
  const hits = [];
  for (const c of candidates) {
    if (seen.has(c.item)) continue;
    let from = 0;
    while (from <= text.length - c.n.length) {
      const at = text.indexOf(c.n, from);
      if (at < 0) break;
      let free = true;
      // 英文字要成個字配對：onion 唔可以配到 onions 入面嘅一半（眾數另外有候選）。
      if (LATIN_END.test(c.n) && (isWordChar(text[at - 1]) || isWordChar(text[at + c.n.length]))) free = false;
      for (let i = at; free && i < at + c.n.length; i++) if (taken[i]) { free = false; break; }
      if (free) {
        for (let i = at; i < at + c.n.length; i++) taken[i] = true;
        hits.push({ index: at, length: c.n.length, item: c.item });
        seen.add(c.item);
        break;
      }
      from = at + 1;
    }
  }
  return hits.sort((a, b) => a.index - b.index);
}

/**
 * 把步驟切成片段，方便畫面標示：[{ kind: 'text'|'time'|'ing', text, ... }]。
 * 時間優先；材料不與時間重疊。
 */
export function segmentStep(stepText, items) {
  const text = String(stepText || '');
  const marks = [];
  for (const d of findDurations(text)) marks.push({ kind: 'time', index: d.index, length: d.length, duration: d });
  for (const h of findMentions(text, items)) {
    if (marks.some((m) => h.index < m.index + m.length && m.index < h.index + h.length)) continue;
    marks.push({ kind: 'ing', index: h.index, length: h.length, item: h.item });
  }
  marks.sort((a, b) => a.index - b.index);
  const out = [];
  let pos = 0;
  for (const m of marks) {
    if (m.index < pos) continue;
    if (m.index > pos) out.push({ kind: 'text', text: text.slice(pos, m.index) });
    out.push({ ...m, text: text.slice(m.index, m.index + m.length) });
    pos = m.index + m.length;
  }
  if (pos < text.length) out.push({ kind: 'text', text: text.slice(pos) });
  return out;
}

const STEP_PREFIX = /^\s*(?:(?:步驟|步骤|第)\s*[0-9０-９一二三四五六七八九十]+\s*(?:步)?\s*[：:.、)）]?|step\s*\d+\s*[:.)]?|\d+\s*[.、)）:：](?!\d)|[①-⑳]|[（(]\d+[)）]|[-*•・●▪◦‧])\s*/iu;

/** 整理貼上的步驟：一行一步，去掉「1.」「步驟一：」「①」等編號，略過空行。 */
export function parseSteps(text) {
  return String(text || '')
    .split(/\r?\n/)
    .map((line) => line.replace(STEP_PREFIX, '').trim())
    .filter(Boolean);
}
