// 材料解析、份量縮放、單位換算、數字格式。純函式。
// 中文、简体同英文寫法都認得（2 tbsp soy sauce、3 cloves garlic, minced、Salt to taste）。
//
// 一行材料可以寫成：
//   雞翼 8 隻        生抽 2 湯匙（老抽亦可）     200g 豬肉碎      兩湯匙生抽
//   鹽 少許          糖 1/2 茶匙                 薑 2-3 片        水 1 杯半
//   ## 醃料          醃料：                       【醬汁】
//   醃料：生抽 1 茶匙、糖 ½ 茶匙、生粉 1 茶匙   （同一行寫晒一組）

import { toSimplified } from './hans.js';
import { isEn } from '../i18n.js';

// ---------- 單位 ----------

// dim：mass 重量、vol 容量、count 件數。g / ml 是換算成克或毫升的倍數。
// decimal：顯示小數而不是分數（例如 1.3 磅，而不是 1⅓ 磅）。metric：公制，大數字會湊整。
// en：英文顯示（單數、眾數）。
const UNIT_DEFS = [
  { name: '克', dim: 'mass', g: 1, metric: true, en: ['g'], aliases: ['g', 'gm', 'gram', 'grams', '公克'] },
  { name: '公斤', dim: 'mass', g: 1000, metric: true, en: ['kg'], aliases: ['kg', 'kgs', '千克'] },
  { name: '斤', dim: 'mass', g: 604.79, decimal: true, en: ['catty', 'catties'], aliases: ['catty', 'catties'] },
  { name: '兩', dim: 'mass', g: 37.8, decimal: true, en: ['tael', 'taels'], aliases: ['両', 'tael', 'taels'] },
  { name: '磅', dim: 'mass', g: 453.592, decimal: true, en: ['lb'], aliases: ['lb', 'lbs', 'pound', 'pounds'] },
  { name: '安士', dim: 'mass', g: 28.3495, decimal: true, en: ['oz'], aliases: ['oz', 'ounce', 'ounces', '盎司'] },
  { name: '毫升', dim: 'vol', ml: 1, metric: true, en: ['ml'], aliases: ['ml', 'mL', 'cc', '亳升'] },
  { name: '公升', dim: 'vol', ml: 1000, metric: true, en: ['L'], aliases: ['升', 'l', 'L', 'litre', 'liter', 'litres', 'liters'] },
  { name: '杯', dim: 'vol', ml: 250, en: ['cup', 'cups'], aliases: ['cup', 'cups', '量杯'] },
  { name: '湯匙', dim: 'vol', ml: 15, en: ['tbsp'], aliases: ['湯羹', '大匙', 'tbsp', 'tbs', 'tablespoon', 'tablespoons'] },
  { name: '茶匙', dim: 'vol', ml: 5, en: ['tsp'], aliases: ['小匙', 'tsp', 'teaspoon', 'teaspoons'] },
  { name: '小撮', dim: 'count', en: ['pinch', 'pinches'], aliases: ['撮', 'pinch', 'pinches'] },
  // 件數：不換算，只縮放。
  ...[
    '隻', '個', '條', '片', '粒', '棵', '塊', '根', '顆', '瓣', '束', '把', '包', '罐', '盒', '碗',
    '小碗', '支', '枝', '張', '件', '份', '段', '朵', '頭', '球', '袋', '樽', '瓶', '滴', '餅', '扎',
    '紮', '排', '盒', '格', '底', '片段',
  ].map((name) => ({ name, dim: 'count', aliases: [] })),
  // 英文件數單位：[單數, 眾數, 其他寫法…]
  ...[
    ['clove', 'cloves'], ['slice', 'slices'], ['can', 'cans', 'tin', 'tins'], ['pack', 'packs', 'packet', 'packets'],
    ['bunch', 'bunches'], ['stalk', 'stalks'], ['sprig', 'sprigs'], ['head', 'heads'], ['sheet', 'sheets'],
    ['bag', 'bags'], ['bottle', 'bottles'], ['drop', 'drops'], ['stick', 'sticks'], ['leaf', 'leaves'],
    ['strip', 'strips'], ['block', 'blocks'], ['fillet', 'fillets'], ['piece', 'pieces', 'pc', 'pcs'],
    ['handful', 'handfuls'], ['bowl', 'bowls'], ['box', 'boxes'], ['cube', 'cubes'], ['knob', 'knobs'],
    ['dash', 'dashes'], ['rasher', 'rashers'], ['thumb', 'thumbs'], ['scoop', 'scoops'],
  ].map(([one, many, ...rest]) => ({ name: one, dim: 'count', en: [one, many], aliases: [many, ...rest] })),
];

const UNIT_INDEX = new Map();
for (const def of UNIT_DEFS) {
  // 简体寫法（汤匙、只、个、条）一樣認得。
  const keys = [def.name, ...def.aliases];
  for (const key of [...keys, ...keys.map(toSimplified)]) {
    if (!UNIT_INDEX.has(key.toLowerCase())) UNIT_INDEX.set(key.toLowerCase(), def);
  }
}

/** 取得單位資料；不認識的單位回傳 null。 */
export function unitInfo(unit) {
  if (!unit) return null;
  return UNIT_INDEX.get(String(unit).toLowerCase()) || null;
}

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const isLatin = (s) => /^[a-z]/i.test(s);
// 長的單位先比對（「小撮」先過「撮」、「公斤」先過「斤」）。英文單位後面不可以緊接英文字母（避免 2 garlic 當成 2 g）。
const UNIT_SOURCE = [...UNIT_INDEX.keys()]
  .sort((a, b) => b.length - a.length)
  .map((u) => (isLatin(u) ? `${escapeRe(u)}(?![a-z])` : escapeRe(u)))
  .join('|');

// ---------- 數字 ----------

const FRAC_GLYPHS = { '½': 1 / 2, '⅓': 1 / 3, '⅔': 2 / 3, '¼': 1 / 4, '¾': 3 / 4, '⅛': 1 / 8, '⅜': 3 / 8, '⅝': 5 / 8, '⅞': 7 / 8, '⅕': 1 / 5 };
const FRAC_CLASS = Object.keys(FRAC_GLYPHS).join('');
const CN_DIGITS = { 零: 0, 〇: 0, 一: 1, 二: 2, 兩: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };

const ARABIC = `(?:\\d+\\s+\\d+\\/\\d+|\\d+\\/\\d+|\\d+(?:\\.\\d+)?[${FRAC_CLASS}]?|[${FRAC_CLASS}])`;
const CHINESE = `(?:[零〇一二兩两三四五六七八九十百千]+|半)`;
const RANGE_SEP = `(?:\\s*(?:-|–|—|~|～|至|到)\\s*|\\s+to\\s+)`;
const APPROX_WORDS = '約|约|大約|大约|大概|差不多|approximately|approx\\.?|about(?![a-z])|around(?![a-z])|~|～';
const APPROX = `(?:${APPROX_WORDS})?`;
const VAGUE_ZH = ['少許', '適量', '足量', '少量', '些少', '隨意', '按口味', '隨口味', '一點點', '一點', '一些', '酌量', '小量', '視乎口味'];
const VAGUE_EN = ['to taste', 'as needed', 'as required', 'for frying', 'for garnish', 'to serve', 'a pinch', 'a little', 'a dash', 'a splash', 'a handful', 'a few', 'some', 'optional'];
const VAGUE = [...new Set([...VAGUE_ZH, ...VAGUE_ZH.map(toSimplified)])]
  .concat(VAGUE_EN.map((w) => `${w}(?![a-z])`))
  .sort((a, b) => b.length - a.length)
  .join('|');

/** 中文數字：一、兩、十二、二十五、一百、半。不認識回傳 NaN。 */
export function parseChineseNumber(text) {
  if (text === '半') return 0.5;
  let total = 0;
  let digit = null;
  for (const ch of text) {
    if (ch in CN_DIGITS) digit = CN_DIGITS[ch];
    else if (ch === '十') { total += (digit ?? 1) * 10; digit = null; }
    else if (ch === '百') { total += (digit ?? 1) * 100; digit = null; }
    else if (ch === '千') { total += (digit ?? 1) * 1000; digit = null; }
    else return NaN;
  }
  if (digit !== null) total += digit;
  return total;
}

/** 單一數量字串 → 數字：「1 1/2」「1½」「0.5」「½」「兩」「十二」。 */
export function parseNumber(text) {
  const s = String(text).trim();
  if (!s) return NaN;
  let m = s.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (m) return Number(m[1]) + Number(m[2]) / Number(m[3]);
  m = s.match(/^(\d+)\/(\d+)$/);
  if (m) return Number(m[2]) === 0 ? NaN : Number(m[1]) / Number(m[2]);
  m = s.match(new RegExp(`^(\\d+(?:\\.\\d+)?)?([${FRAC_CLASS}])?$`));
  if (m && (m[1] || m[2])) return (m[1] ? Number(m[1]) : 0) + (m[2] ? FRAC_GLYPHS[m[2]] : 0);
  return parseChineseNumber(s);
}

// ---------- 解析一行 ----------

const QTY_UNIT_RE = new RegExp(
  `${APPROX}\\s*(${ARABIC}|${CHINESE})(?:${RANGE_SEP}(${ARABIC}|${CHINESE}))?\\s*(${UNIT_SOURCE})?(半)?`,
  'iu',
);
const LEADING_RE = new RegExp(`^(${APPROX})\\s*(${ARABIC}|${CHINESE})(?:${RANGE_SEP}(${ARABIC}|${CHINESE}))?\\s*(${UNIT_SOURCE})?(半)?\\s*(.*)$`, 'iu');
const TRAILING_RE = new RegExp(`^(.*?)\\s*(${APPROX})\\s*(${ARABIC}|${CHINESE})(?:${RANGE_SEP}(${ARABIC}|${CHINESE}))?\\s*(${UNIT_SOURCE})?(半)?$`, 'iu');
const UNIT_HALF_RE = new RegExp(`^(.*?)\\s*(${UNIT_SOURCE})半$`, 'iu'); // 「斤半」= 1.5 斤
const VAGUE_END_RE = new RegExp(`^(.*?)\\s*(${VAGUE})$`, 'iu');
const VAGUE_START_RE = new RegExp(`^(${VAGUE})\\s*(.+)$`, 'iu');
const BULLET_RE = /^\s*(?:[-*•・●▪◦‧]|\d+[.、)）](?!\d)|[①-⑳]|[（(]\d+[)）])\s*/u;
const PAREN_RE = /[（(]([^（）()]*)[)）]/gu;
const isChineseNum = (s) => /^[零〇一二兩两三四五六七八九十百千半]+$/u.test(s);

function buildQty({ approx, a, b, unit, half }) {
  const isCnA = isChineseNum(a);
  // 中文數字一定要跟單位，否則「八角」「五香粉」「三文魚」會被當成數量。
  if (isCnA && !unit) return null;
  let qty = parseNumber(a);
  let qtyMax = b != null && b !== '' ? parseNumber(b) : null;
  if (!Number.isFinite(qty)) return null;
  if (qtyMax != null && !Number.isFinite(qtyMax)) qtyMax = null;
  if (half) {
    qty += 0.5;
    if (qtyMax != null) qtyMax += 0.5;
  }
  if (qtyMax != null && qtyMax <= qty) qtyMax = null;
  const info = unitInfo(unit);
  return { qty, qtyMax, unit: info ? info.name : '', approx: Boolean(approx && approx.trim()) };
}

function emptyItem(raw) {
  return { type: 'item', raw, name: '', qty: null, qtyMax: null, unit: '', note: '', approx: false, vague: '' };
}

/** 只解析「數量＋單位」部分，例如「8 隻」「少許」。成功回傳 { qty, qtyMax, unit, approx, vague }。 */
export function parseAmount(text) {
  const s = String(text || '').trim();
  if (!s) return null;
  const v = s.match(new RegExp(`^(${VAGUE})$`, 'iu'));
  if (v) return { qty: null, qtyMax: null, unit: '', approx: false, vague: v[1] };
  const m = s.match(new RegExp(`^${QTY_UNIT_RE.source}$`, 'iu'));
  if (!m) {
    const uh = s.match(new RegExp(`^(${UNIT_SOURCE})半$`, 'iu'));
    if (uh) return { qty: 1.5, qtyMax: null, unit: unitInfo(uh[1]).name, approx: false, vague: '' };
    return null;
  }
  const approx = new RegExp(`^(?:${APPROX_WORDS})`, 'iu').test(s) ? 'y' : '';
  const q = buildQty({ approx, a: m[1], b: m[2], unit: m[3], half: m[4] });
  return q ? { ...q, vague: '' } : null;
}

/** 解析一行材料。回傳 { type: 'item', name, qty, qtyMax, unit, note, approx, vague, raw }。 */
export function parseIngredientLine(line) {
  const raw = String(line ?? '').trim();
  const item = emptyItem(raw);
  if (!raw) return null;

  let text = raw
    .slice(0, 200)
    .replace(BULLET_RE, '')
    .replace(/(\d),(?=\d{3}(?!\d))/g, '$1') // 1,000 → 1000
    .replace(/[。．.!！]+$/u, '')
    .trim();
  const notes = [];
  text = text.replace(PAREN_RE, (_, inner) => {
    if (inner.trim()) notes.push(inner.trim());
    return ' ';
  }).replace(/\s+/g, ' ').trim();

  // 「雞翼 8 隻，洗淨」：逗號之後當備註。
  const comma = text.search(/[，,；;]/u);
  if (comma > 0) {
    const rest = text.slice(comma + 1).trim();
    if (rest) notes.unshift(rest);
    text = text.slice(0, comma).trim();
  }
  // 「雞翼：8 隻」
  text = text.replace(/[：:]\s*/u, ' ').trim();

  let m;
  if ((m = text.match(VAGUE_END_RE)) && m[1].trim()) {
    item.name = m[1].trim();
    item.vague = m[2];
  } else if ((m = text.match(VAGUE_START_RE))) {
    item.vague = m[1];
    item.name = m[2].replace(/^of\s+/i, '').trim(); // a pinch of salt
  } else if ((m = text.match(TRAILING_RE)) && m[1].trim() && (m[5] || !isChineseNum(m[3]))) {
    const q = buildQty({ approx: m[2], a: m[3], b: m[4], unit: m[5], half: m[6] });
    if (q) {
      Object.assign(item, q);
      item.name = m[1].trim();
    } else item.name = text;
  } else if ((m = text.match(UNIT_HALF_RE)) && m[1].trim()) {
    item.name = m[1].trim();
    item.qty = 1.5;
    item.unit = unitInfo(m[2]).name;
  } else if ((m = text.match(LEADING_RE)) && m[6].trim()) {
    const q = buildQty({ approx: m[1], a: m[2], b: m[3], unit: m[4], half: m[5] });
    if (q) {
      Object.assign(item, q);
      item.name = m[6].trim();
    } else item.name = text;
  } else {
    // 數量在中間：「生抽 2 湯匙 調味」
    const mid = text.match(new RegExp(`^(.+?)\\s+${QTY_UNIT_RE.source}\\s+(.+)$`, 'iu'));
    if (mid && mid[4]) {
      const q = buildQty({ approx: '', a: mid[2], b: mid[3], unit: mid[4], half: mid[5] });
      if (q) {
        Object.assign(item, q);
        item.name = mid[1].trim();
        notes.push(mid[6].trim());
      } else item.name = text;
    } else item.name = text;
  }

  item.name = item.name.replace(/^of\s+/i, '').replace(/\s+/g, ' ').trim(); // 2 cups of flour
  item.note = notes.filter(Boolean).join(isLatinText(item.name) ? ', ' : '，');
  if (!item.name) item.name = raw;
  return item;
}

const GROUP_HASH_RE = /^#{1,3}\s*(.+?)\s*$/u;
const GROUP_BRACKET_RE = /^[【\[〔「]\s*(.+?)\s*[】\]〕」][：:]?$/u;
const GROUP_COLON_RE = /^([^：:\d]{1,10})[：:]\s*(.*)$/u;

/** 解析整段材料文字。回傳 [{ type: 'group', name } | item, ...]。 */
export function parseIngredients(text) {
  const out = [];
  const lines = String(text || '').split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    let m;
    if ((m = line.match(GROUP_HASH_RE))) {
      out.push({ type: 'group', name: m[1] });
      continue;
    }
    if ((m = line.match(GROUP_BRACKET_RE))) {
      out.push({ type: 'group', name: m[1] });
      continue;
    }
    if ((m = line.match(GROUP_COLON_RE))) {
      const head = m[1].trim();
      const rest = m[2].trim();
      if (!rest) {
        out.push({ type: 'group', name: head });
        continue;
      }
      // 「雞翼：8 隻」是一樣材料；「醃料：生抽 1 茶匙、糖 1 茶匙」是一組。
      if (!parseAmount(rest)) {
        const parts = rest.split(/[、，,；;]/u).map((p) => p.trim()).filter(Boolean);
        const parsed = parts.map(parseIngredientLine).filter(Boolean);
        if (parsed.length > 1 || (parsed.length === 1 && (parsed[0].qty != null || parsed[0].vague))) {
          out.push({ type: 'group', name: head });
          out.push(...parsed);
          continue;
        }
      }
    }
    const item = parseIngredientLine(line);
    if (item) out.push(item);
  }
  return out;
}

/** 只要材料（不要分組標題）。 */
export function ingredientItems(text) {
  return parseIngredients(text).filter((x) => x.type === 'item');
}

// ---------- 縮放與換算 ----------

/** 按份量縮放一樣材料。 */
export function scaleItem(item, factor) {
  if (!item || item.type !== 'item' || item.qty == null || !(factor > 0) || factor === 1) return item;
  return { ...item, qty: item.qty * factor, qtyMax: item.qtyMax != null ? item.qtyMax * factor : null };
}

const G_PER = (name) => UNIT_INDEX.get(name.toLowerCase()).g;

/**
 * 重量單位換算。mode：original 照原本、metric 克／公斤、imperial 磅／安士、hk 斤／兩。
 * 太少的份量（例如 5 克糖）不換成兩或安士，保持原本單位。
 */
export function convertItem(item, mode) {
  if (!item || item.type !== 'item' || item.qty == null || !mode || mode === 'original') return item;
  const info = unitInfo(item.unit);
  if (!info || info.dim !== 'mass') return item;
  const grams = item.qty * info.g;
  let target = item.unit;
  if (mode === 'metric') target = grams >= 1000 ? '公斤' : '克';
  else if (mode === 'imperial') target = grams >= G_PER('磅') * 0.9 ? '磅' : grams >= G_PER('安士') / 2 ? '安士' : info.metric ? item.unit : '克';
  else if (mode === 'hk') target = grams >= G_PER('斤') * 0.9 ? '斤' : grams >= G_PER('兩') / 2 ? '兩' : info.metric ? item.unit : '克';
  if (target === item.unit) return item;
  const f = info.g / G_PER(target);
  return { ...item, qty: item.qty * f, qtyMax: item.qtyMax != null ? item.qtyMax * f : null, unit: target, converted: true };
}

// ---------- 顯示 ----------

// 杯、匙可以用到八分之一；件數只用到四分之一和三分之一（2.6 隻蛋顯示 2½）。
const SPOON_FRACTIONS = [
  [0, ''], [1 / 8, '⅛'], [1 / 4, '¼'], [1 / 3, '⅓'], [3 / 8, '⅜'], [1 / 2, '½'],
  [5 / 8, '⅝'], [2 / 3, '⅔'], [3 / 4, '¾'], [7 / 8, '⅞'], [1, ''],
];
const COUNT_FRACTIONS = [[0, ''], [1 / 4, '¼'], [1 / 3, '⅓'], [1 / 2, '½'], [2 / 3, '⅔'], [3 / 4, '¾'], [1, '']];

const trimZeros = (s) => (s.includes('.') ? s.replace(/\.?0+$/, '') : s);

function fractionText(n, table, tolerance) {
  const whole = Math.floor(n + 1e-9);
  const frac = n - whole;
  let best = null;
  for (const [value, glyph] of table) {
    const d = Math.abs(frac - value);
    if (d <= tolerance && (!best || d < Math.abs(frac - best[0]))) best = [value, glyph];
  }
  if (!best) return null;
  if (best[0] === 1) return String(whole + 1);
  if (best[0] === 0) return String(whole);
  return whole > 0 ? `${whole}${best[1]}` : best[1];
}

/** 數字顯示：公制大數湊整；磅、斤用一個小數位；杯匙和件數用分數（1½、¾）。 */
export function formatNumber(n, unit) {
  if (n == null || !Number.isFinite(n)) return '';
  const info = unitInfo(unit);
  if (info && info.metric) {
    if (n >= 100) return String(Math.round(n / 5) * 5);
    if (n >= 10) return String(Math.round(n));
    return trimZeros(n.toFixed(1)) || '0';
  }
  if (info && info.decimal) {
    if (info.name === '兩') return trimZeros((Math.round(n * 2) / 2).toFixed(1));
    const oneDp = n.toFixed(1);
    return trimZeros(Number(oneDp) === 0 ? n.toFixed(2) : oneDp);
  }
  if (info && info.dim === 'vol') {
    return fractionText(n, SPOON_FRACTIONS, 0.04) ?? trimZeros(n.toFixed(n < 1 ? 2 : 1));
  }
  // 件數或沒有單位：先試三分之一，否則湊到最近的四分之一。
  if (n >= 20) return String(Math.round(n));
  return fractionText(n, COUNT_FRACTIONS, 0.04) ?? fractionText(Math.round(n * 4) / 4, COUNT_FRACTIONS, 0.001) ?? String(n);
}

const CJK_RE = /[\u3400-\u9fff\uf900-\ufaff]/u;
/** 冇中文字（英文材料名）。 */
export const isLatinText = (s) => !CJK_RE.test(String(s || ''));

/** 單位顯示：中文材料用中文單位；英文材料用英文單位，夠數就用眾數（2 cloves、½ cup）。 */
export function unitLabel(unit, qty, latin = isEn()) {
  const info = unitInfo(unit);
  if (!info) return unit || '';
  if (!latin || !info.en) return info.name;
  const [one, many] = info.en;
  return qty != null && qty > 1 && many ? many : one;
}

// 單位語言跟材料名：英文名用英文單位；冇名（買餸清單份量）就跟介面語言。
const latinFor = (item, name) => {
  const n = name ?? item.name;
  return n ? isLatinText(n) : isEn();
};

/** 份量文字：「8 隻」「2–3 片」「約 200 克」「少許」；英文材料：「2 cloves」「about 200 g」。 */
export function formatAmount(item, name) {
  if (!item || item.type !== 'item') return '';
  if (item.qty == null) return item.vague || '';
  const latin = latinFor(item, name);
  const a = formatNumber(item.qty, item.unit);
  const b = item.qtyMax != null ? formatNumber(item.qtyMax, item.unit) : '';
  const num = b && b !== a ? `${a}–${b}` : a;
  const unit = item.unit ? ` ${unitLabel(item.unit, item.qtyMax ?? item.qty, latin)}` : '';
  return `${item.approx ? (latin ? 'about ' : '約 ') : ''}${num}${unit}`;
}

/** 一行文字（分享、買餸清單用）：「雞翼 8 隻（洗淨）」；英文：「3 cloves garlic (minced)」「Salt to taste」。 */
export function formatItemLine(item) {
  const amount = formatAmount(item);
  if (isLatinText(item.name)) {
    let line = `${item.name}${amount ? ` ${amount}` : ''}`;
    if (item.qty != null) line = `${amount} ${item.name}`;
    else if (/^a (pinch|dash|splash|handful)$/i.test(item.vague)) line = `${item.vague} of ${item.name}`;
    else if (/^(a little|a few|some)$/i.test(item.vague)) line = `${item.vague} ${item.name}`;
    return `${line}${item.note ? ` (${item.note})` : ''}`;
  }
  return `${item.name}${amount ? ` ${amount}` : ''}${item.note ? `（${item.note}）` : ''}`;
}
