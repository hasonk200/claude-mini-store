// 食材筆記：每個部位／食材一頁（點揀、點切、煮乜好）。檢查、配對食譜、搜尋。純函式。
import { L } from '../i18n.js';
import { clip, normalize, splitTerms } from './text.js';
import { toMandarin } from './mandarin.js';
import { ingredientItems } from './ingredients.js';
import { isPhotoRef } from './recipe.js';

export const GUIDE_GROUPS = [
  { id: 'pork', get label() { return L('豬肉', 'Pork'); } },
  { id: 'beef', get label() { return L('牛肉', 'Beef'); } },
  { id: 'chicken', get label() { return L('雞和家禽', 'Chicken & poultry'); } },
  { id: 'seafood', get label() { return L('魚和海鮮', 'Fish & seafood'); } },
  { id: 'veg', get label() { return L('蔬菜', 'Vegetables'); } },
  { id: 'other', get label() { return L('其他', 'Other'); } },
];
export const GUIDE_GROUP_IDS = GUIDE_GROUPS.map((g) => g.id);
export const guideGroupLabel = (id) => (GUIDE_GROUPS.find((g) => g.id === id) || GUIDE_GROUPS[GUIDE_GROUPS.length - 1]).label;

let counter = 0;
const newGuideId = () => `g_${Date.now().toString(36)}${(counter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const num = (v, fallback) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= 0 && n <= 8.64e15 ? n : fallback;
};

/** 別名：用頓號、逗號或者換行分開。 */
export function splitAliases(input) {
  const list = Array.isArray(input) ? input : String(input || '').split(/[\n,，、;；/／]+/u);
  return [...new Set(list.map((a) => clip(String(a).trim(), 30)).filter(Boolean))].slice(0, 20);
}

/** 清理一頁食材筆記；冇名就回傳 null。 */
export function sanitizeGuide(input, { keepId = true, now = Date.now() } = {}) {
  if (!input || typeof input !== 'object') return null;
  const name = clip(input.name, 40);
  if (!name) return null;
  const id = keepId && typeof input.id === 'string' && /^[a-z0-9_-]{1,80}$/i.test(input.id) ? input.id : newGuideId();
  return {
    id,
    name,
    english: clip(input.english, 80),
    group: GUIDE_GROUP_IDS.includes(input.group) ? input.group : 'other',
    aliases: splitAliases(input.aliases),
    body: clip(input.body, 20000),
    photo: isPhotoRef(input.photo) ? input.photo : null,
    photoCredit: clip(input.photoCredit, 300) || null,
    createdAt: num(input.createdAt, now),
    updatedAt: num(input.updatedAt, now),
    ...(typeof input.seed === 'string' && input.seed ? { seed: clip(input.seed, 40) } : {}),
  };
}

/** 一頁筆記用嚟配對材料名嘅字（最少兩個字，避免「牛」配中「牛油」）。 */
export function guideTerms(guide) {
  // zhAliases：英文模式下內建筆記嘅中文別名（見 l10n.js），中文材料名照樣配得到。
  const terms = [guide.name, guide.english, ...(guide.aliases || []), ...(guide.zhAliases || [])]
    .flatMap((t) => String(t || '').split(/[（）()／/、,，]/u))
    .flatMap((t) => [t, toMandarin(t)]) // 普通話叫法（例如「鸡翅」）都配得到
    .map(normalize)
    .filter((t) => t.length >= 2);
  return [...new Set(terms)].sort((a, b) => b.length - a.length);
}

// 材料名有第二種肉嘅字（例如「牛排骨」）就唔好配去豬肉筆記。
// 已 normalize（細楷、冇空格），所以英文寫「chickenstock」咁樣。
const ANIMAL = {
  pork: /豬|pork|bacon/u,
  beef: /牛(?!油|奶)|beef/u,
  chicken: /雞(?!蛋|湯|粉|精)|chicken(?!stock|broth|powder|bouillon)/u,
  seafood: /魚|蝦|蟹|蠔|帶子|蜆|fish(?!sauce)|salmon|tuna|prawn|shrimp|crab|scallop|clam|mussel|oyster(?!sauce)/u,
};
const otherAnimal = (n, group) => Object.entries(ANIMAL).some(([g, re]) => g !== group && re.test(n)) && !(ANIMAL[group]?.test(n) ?? false);

/** 材料名 → 最啱嘅食材筆記（冇就 null）。完全一樣優先，其次係材料名包含筆記嘅名或別名，長嘅字優先。 */
export function guideForName(name, guides) {
  const n = normalize(name);
  if (!n) return null;
  let best = null;
  let bestScore = 0;
  for (const g of guides) {
    const foreign = ANIMAL[g.group] ? otherAnimal(n, g.group) : false;
    for (const t of guideTerms(g)) {
      const score = n === t ? 1000 + t.length : !foreign && n.includes(t) ? t.length : 0;
      if (score > bestScore) {
        best = g;
        bestScore = score;
      }
    }
  }
  return best;
}

/** 用到呢樣食材嘅食譜（睇材料，唔睇步驟）。 */
export function relatedRecipes(guide, recipes, guides = [guide]) {
  return recipes.filter((r) => ingredientItems(r.ingredients).some((it) => guideForName(it.name, guides)?.id === guide.id));
}

/** 互相提到嘅其他筆記（例如對比表）。 */
export function relatedGuides(guide, guides) {
  const own = normalize(`${guide.name}${guide.body}`);
  const myName = normalize(guide.name);
  return guides.filter((g) => {
    if (g.id === guide.id) return false;
    const other = normalize(`${g.name}${g.body}`);
    return (myName.length >= 2 && other.includes(myName)) || (normalize(g.name).length >= 2 && own.includes(normalize(g.name)));
  });
}

/** 搜尋筆記：名、英文名、別名、內文。回傳排好次序嘅筆記。 */
export function searchGuides(guides, query, { group } = {}) {
  const terms = splitTerms(query);
  const scored = [];
  for (const g of guides) {
    if (group && g.group !== group) continue;
    if (!terms.length) {
      scored.push({ g, s: 1 });
      continue;
    }
    const name = normalize(`${g.name}${g.english}`);
    const aliases = normalize([...(g.aliases || []), ...(g.zhAliases || [])].join(' '));
    const body = normalize(g.body);
    let total = 0;
    for (const t of terms) {
      const s = (name.includes(t) ? 10 : 0) + (aliases.includes(t) ? 6 : 0) + (body.includes(t) ? 1 : 0);
      if (!s) {
        total = 0;
        break;
      }
      total += s;
    }
    if (total) scored.push({ g, s: total });
  }
  const order = (g) => GUIDE_GROUP_IDS.indexOf(g.group);
  return scored.sort((a, b) => b.s - a.s || order(a.g) - order(b.g) || a.g.createdAt - b.g.createdAt).map((x) => x.g);
}

/** 合併筆記（匯入備份用）：同 id 用較新嘅版本。 */
export function mergeGuides(existing, incoming) {
  const byId = new Map(existing.map((g) => [g.id, g]));
  let added = 0;
  let updated = 0;
  for (const g of incoming) {
    const old = byId.get(g.id);
    if (!old) {
      byId.set(g.id, g);
      added++;
    } else if ((g.updatedAt || 0) > (old.updatedAt || 0)) {
      byId.set(g.id, g);
      updated++;
    }
  }
  return { guides: [...byId.values()], added, updated };
}
