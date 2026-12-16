// 食譜資料：分類、釉色、檢查與清理、自動揀碗上的字、由文字匯入。純函式。
import { L } from '../i18n.js';
import { clip } from './text.js';
import { parseSteps } from './steps.js';
import { ingredientItems } from './ingredients.js';
import { isISODate } from './dates.js';

export const CATEGORIES = [
  { id: 'main', get label() { return L('餸菜', 'Mains'); } },
  { id: 'veg', get label() { return L('蔬菜', 'Veg'); } },
  { id: 'rice', get label() { return L('粉麵飯', 'Rice & noodles'); } },
  { id: 'soup', get label() { return L('湯', 'Soup'); } },
  { id: 'snack', get label() { return L('小食', 'Snacks'); } },
  { id: 'dessert', get label() { return L('甜品', 'Desserts'); } },
  { id: 'drink', get label() { return L('飲品', 'Drinks'); } },
  { id: 'breakfast', get label() { return L('早餐', 'Breakfast'); } },
];
export const CATEGORY_IDS = CATEGORIES.map((c) => c.id);
export const categoryLabel = (id) => (CATEGORIES.find((c) => c.id === id) || CATEGORIES[0]).label;

export const GLAZES = [
  { id: 'cobalt', get label() { return L('青花', 'Cobalt'); } },
  { id: 'celadon', get label() { return L('青瓷', 'Celadon'); } },
  { id: 'copper', get label() { return L('釉裡紅', 'Copper red'); } },
  { id: 'amber', get label() { return L('醬釉', 'Soy brown'); } },
];
export const GLAZE_IDS = GLAZES.map((g) => g.id);

export const DIFFICULTY = [
  { id: 1, get label() { return L('易', 'Easy', '简单'); } },
  { id: 2, get label() { return L('中', 'Medium', '中等'); } },
  { id: 3, get label() { return L('考功夫', 'Tricky', '有难度'); } },
];
export const difficultyLabel = (n) => (DIFFICULTY.find((d) => d.id === n) || DIFFICULTY[0]).label;

const DEFAULT_GLAZE = { main: 'cobalt', veg: 'celadon', rice: 'amber', soup: 'celadon', snack: 'copper', dessert: 'copper', drink: 'amber', breakfast: 'cobalt' };
export const defaultGlaze = (category) => DEFAULT_GLAZE[category] || 'cobalt';

// 碗上寫的字：優先揀主要食材。
const MARK_CHARS = '雞鴨鵝豬牛羊魚蝦蟹蛋菜豆腐麵粉飯粥湯茶奶糖餅包瓜菇椒薯米骨翼排肉茄蔥薑蒜芋筍藕梨橙檸芒椰咖';

/** 由名稱和材料揀一隻字放在碗上。 */
export function suggestMark(title, ingredientsText = '') {
  const t = String(title || '').replace(/\s+/g, '');
  // 名稱最後幾個字通常是菜式的主角：「豉油雞翼」→「翼」不如「雞」，所以由頭揀第一個主角字。
  for (const ch of t) if (MARK_CHARS.includes(ch)) return ch;
  const first = ingredientItems(ingredientsText)[0];
  if (first) for (const ch of first.name) if (MARK_CHARS.includes(ch)) return ch;
  const any = [...t].find((ch) => /\p{Script=Han}/u.test(ch));
  return any || '食';
}

export function totalMinutes(r) {
  const p = Number(r.prepMinutes) || 0;
  const c = Number(r.cookMinutes) || 0;
  return p + c || null;
}

/** 「1 小時 20 分鐘」「45 分鐘」 */
export function minutesLabel(min) {
  if (!min) return '';
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (!h) return L(`${m} 分鐘`, `${m} min`);
  return m ? L(`${h} 小時 ${m} 分鐘`, `${h} hr ${m} min`) : L(`${h} 小時`, `${h} hr`);
}

let counter = 0;
export function newId(prefix = 'r') {
  return `${prefix}_${Date.now().toString(36)}${(counter++).toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

const num = (v, min, max, fallback = null) => {
  if (v === '' || v == null) return fallback;
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
};

const PHOTO_RE = /^(photos\/[a-z0-9][a-z0-9-]{0,80}\.(?:webp|jpg|jpeg|png)|idb:[a-z0-9_-]{1,80})$/i;
/** 相片路徑係咪合格：App 內建嘅 photos/… 或者自己影嘅 idb:…。 */
export const isPhotoRef = (v) => typeof v === 'string' && PHOTO_RE.test(v);

/**
 * 清理一個由外面來的食譜（匯入、分享連結、備份）。不合格回傳 null。
 * 所有字串都限制長度；不認識的欄位丟掉。顯示時另外會做 HTML 轉義。
 */
export function sanitizeRecipe(input, { keepId = true, now = Date.now() } = {}) {
  if (!input || typeof input !== 'object') return null;
  const title = clip(input.title, 80);
  if (!title) return null;
  const category = CATEGORY_IDS.includes(input.category) ? input.category : 'main';
  const steps = (Array.isArray(input.steps) ? input.steps : parseSteps(input.steps))
    .map((s) => clip(s, 2000))
    .filter(Boolean)
    .slice(0, 60);
  const tags = (Array.isArray(input.tags) ? input.tags : String(input.tags || '').split(/[,，、\s]+/))
    .map((t) => clip(String(t).replace(/^#/, ''), 20))
    .filter(Boolean);
  const cooked = (Array.isArray(input.cooked) ? input.cooked : []).filter(isISODate).slice(-200);
  const id = keepId && typeof input.id === 'string' && /^[a-z0-9_-]{1,80}$/i.test(input.id) ? input.id : newId();
  const mark = [...clip(input.mark, 4)][0] || suggestMark(title, input.ingredients);
  return {
    id,
    title,
    summary: clip(input.summary, 300),
    category,
    tags: [...new Set(tags)].slice(0, 12),
    servings: num(input.servings, 1, 50, 2),
    prepMinutes: num(input.prepMinutes, 0, 1440),
    cookMinutes: num(input.cookMinutes, 0, 2880),
    difficulty: num(input.difficulty, 1, 3, 1),
    ingredients: clip(input.ingredients, 8000),
    steps,
    tips: clip(input.tips, 3000),
    source: clip(input.source, 300),
    mark,
    glaze: GLAZE_IDS.includes(input.glaze) ? input.glaze : defaultGlaze(category),
    photo: typeof input.photo === 'string' && PHOTO_RE.test(input.photo) ? input.photo : null,
    photoCredit: clip(input.photoCredit, 300) || null,
    favorite: Boolean(input.favorite),
    cooked: [...new Set(cooked)].sort(),
    notes: clip(input.notes, 3000),
    createdAt: num(input.createdAt, 0, 8.64e15, now),
    updatedAt: num(input.updatedAt, 0, 8.64e15, now),
    ...(typeof input.seed === 'string' && input.seed ? { seed: clip(input.seed, 40) } : {}),
  };
}

/** 空白食譜（新增用）。 */
export function blankRecipe() {
  return {
    title: '', summary: '', category: 'main', tags: [], servings: 2, prepMinutes: null, cookMinutes: null, difficulty: 1,
    ingredients: '', steps: [], tips: '', source: '', mark: '', glaze: 'cobalt', photo: null, photoCredit: null,
    favorite: false, cooked: [], notes: '',
  };
}

// ---------- 由文字匯入 ----------

const SECTION_WORDS = [
  ['ingredients', /^(?:準備)?(?:材料|食材|用料|配料|主料|所需材料|ingredients?)$/iu],
  ['steps', /^(?:做法|步驟|步骤|方法|烹調|烹飪|製法|煮法|烹調步驟|烹飪步驟|詳細步驟|instructions?|method|directions?|steps?|cooking steps)$/iu],
  ['tips', /^(?:貼士|小貼士|小提示|提示|注意|注意事項|心得|備註|筆記|tips?|notes?)$/iu],
];

const EMOJI_RE = /[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{20E3}]/gu;
const cleanLine = (line) =>
  line
    .replace(EMOJI_RE, '')
    .replace(/\*\*|__|`/g, '')
    .replace(/^\s*>\s?/, '')
    .replace(/[​-‏⁠]/g, '')
    .trim();

function sectionOf(line) {
  const bare = line.replace(/^#{1,6}\s*/, '').replace(/[【】\[\]「」：:｜|]/g, ' ').trim();
  const head = bare.split(/\s+/)[0] || '';
  for (const [kind, re] of SECTION_WORDS) if (re.test(bare) || re.test(head)) return kind;
  return null;
}

/**
 * 把一段貼上的食譜（WhatsApp、網頁、筆記）分成名稱、簡介、材料、步驟、貼士。
 * 認得「材料／做法／小貼士」之類的標題；沒有標題時，有份量的行當材料，其餘當步驟。
 */
export function parseRecipeText(text) {
  const lines = String(text || '').split(/\r?\n/).map(cleanLine);
  let title = '';
  const summary = [];
  const ingredients = [];
  const steps = [];
  const tips = [];
  let section = null;
  let stepHeading = null;
  let sawSection = false;
  for (const line of lines) {
    if (!line) continue;
    const kind = sectionOf(line);
    if (kind) {
      section = kind;
      sawSection = true;
      stepHeading = null;
      continue;
    }
    if (!title) {
      title = line.replace(/^#{1,6}\s*/, '').replace(/[【】]/g, '').trim();
      continue;
    }
    if (/^[-—=_*]{3,}$/.test(line)) continue;
    if (section === 'ingredients') {
      ingredients.push(/^#{1,6}\s*/.test(line) ? `## ${line.replace(/^#{1,6}\s*/, '')}` : line);
    } else if (section === 'steps') {
      if (/^#{1,6}\s*/.test(line)) {
        stepHeading = line.replace(/^#{1,6}\s*/, '').replace(/^[①-⑳\d]+[.、)\s]*/u, '').trim();
        steps.push({ head: stepHeading, body: [] });
      } else if (stepHeading && steps.length) {
        steps[steps.length - 1].body.push(line.replace(/^\s*[-*•・●]\s*/, ''));
      } else {
        steps.push({ head: '', body: [line] });
      }
    } else if (section === 'tips') {
      tips.push(line.replace(/^\s*[-*•・●]\s*/, ''));
    } else {
      summary.push(line);
    }
  }
  // 沒有任何標題：有份量的行當材料，其餘當步驟。
  if (!sawSection) {
    const rest = summary.splice(0);
    for (const line of rest) {
      const items = ingredientItems(line);
      const looksLikeIngredient = items.length === 1 && (items[0].qty != null || items[0].vague) && line.length <= 30;
      if (looksLikeIngredient) ingredients.push(line);
      else steps.push({ head: '', body: [line] });
    }
  }
  const stepTexts = steps
    .map((s) => {
      const body = parseSteps(s.body.join('\n')).join(' ');
      if (s.head && body) return `${s.head}：${body}`;
      return s.head || body;
    })
    .filter(Boolean);
  return {
    title: clip(title, 80),
    summary: clip(summary.join(' '), 300),
    ingredients: ingredients.join('\n'),
    steps: stepTexts,
    tips: tips.join('\n'),
  };
}

/** 食譜轉成純文字（分享、複製用）。 */
export function recipeToText(r, { items, servings } = {}) {
  const lines = [r.title];
  if (r.summary) lines.push(r.summary);
  lines.push('', L(`材料（${servings || r.servings} 人份）`, `Ingredients (serves ${servings || r.servings})`));
  lines.push(...(items || []));
  lines.push('', L('做法', 'Method'));
  r.steps.forEach((s, i) => lines.push(`${i + 1}. ${s}`));
  if (r.tips) lines.push('', L('小貼士', 'Tips'), r.tips);
  return lines.join('\n');
}
