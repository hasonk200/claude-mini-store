// 搜尋、雪櫃配對、今餐推介。純函式。
import { L, isEn } from '../i18n.js';
import { normalize, splitTerms } from './text.js';
import { toMandarin } from './mandarin.js';
import { ingredientItems } from './ingredients.js';
import { isPantry, canonicalName } from './shopping.js';
import { totalMinutes } from './recipe.js';
import { daysBetween } from './dates.js';

const cache = new WeakMap();

/** 每個食譜的搜尋資料（按物件快取）。 */
function indexOf(recipe) {
  let idx = cache.get(recipe);
  if (idx && idx.updatedAt === recipe.updatedAt) return idx;
  const items = ingredientItems(recipe.ingredients);
  idx = {
    updatedAt: recipe.updatedAt,
    title: normalize(recipe.title),
    alt: normalize(recipe.zhTitle || ''), // 英文介面：中文原名都搜到
    tags: (recipe.tags || []).map(normalize),
    ingredients: items.map((i) => normalize(i.name)),
    summary: normalize(recipe.summary),
    body: normalize(`${(recipe.steps || []).join(' ')} ${recipe.tips || ''} ${recipe.notes || ''}`),
    // 普通話叫法：打「土豆」都搵到「薯仔」（材料、菜名、標籤）
    cn: normalize(toMandarin(`${recipe.title} ${(recipe.tags || []).join(' ')} ${items.map((i) => i.name).join(' ')}`)),
    items,
  };
  cache.set(recipe, idx);
  return idx;
}

/** 一個食譜對一組字詞的分數；有字詞完全搵唔到就回傳 0。 */
export function scoreRecipe(recipe, terms) {
  if (!terms.length) return 1;
  const idx = indexOf(recipe);
  let total = 0;
  for (const t of terms) {
    let s = 0;
    if (idx.title === t) s += 30;
    else if (idx.title.startsWith(t)) s += 18;
    else if (idx.title.includes(t)) s += 12;
    else if (idx.alt && idx.alt.includes(t)) s += 12;
    if (idx.tags.some((x) => x === t)) s += 8;
    else if (idx.tags.some((x) => x.includes(t))) s += 5;
    if (idx.ingredients.some((x) => x === t)) s += 6;
    else if (idx.ingredients.some((x) => x.includes(t))) s += 4;
    if (idx.summary.includes(t)) s += 2;
    if (idx.body.includes(t)) s += 1;
    if (!s && idx.cn.includes(t)) s += 4;
    if (!s) return 0;
    total += s;
  }
  return total;
}

export const SORTS = [
  { id: 'smart', get label() { return L('最合適', 'Best match'); } },
  { id: 'recent', get label() { return L('最近煮過', 'Recently cooked'); } },
  { id: 'often', get label() { return L('最常煮', 'Most cooked'); } },
  { id: 'quick', get label() { return L('最快煮好', 'Quickest'); } },
  { id: 'new', get label() { return L('最新加入', 'Newest'); } },
  { id: 'name', get label() { return L('名稱', 'Name'); } },
];

const lastCooked = (r) => (r.cooked && r.cooked.length ? r.cooked[r.cooked.length - 1] : '');
const collators = {};
const collatorFor = (loc) => (typeof Intl === 'undefined' ? null : (collators[loc] ||= new Intl.Collator(loc)));

/**
 * 搜尋與篩選。opts：{ category, favorites, maxMinutes, sort }。
 * 回傳 [{ recipe, score }]。
 */
export function searchRecipes(recipes, query, opts = {}) {
  const terms = splitTerms(query);
  const out = [];
  for (const r of recipes) {
    if (opts.category && r.category !== opts.category) continue;
    if (opts.favorites && !r.favorite) continue;
    if (opts.maxMinutes) {
      const t = totalMinutes(r);
      if (!t || t > opts.maxMinutes) continue;
    }
    const score = scoreRecipe(r, terms);
    if (score > 0) out.push({ recipe: r, score });
  }
  const sort = opts.sort || 'smart';
  const by = {
    smart: (a, b) => b.score - a.score || Number(b.recipe.favorite) - Number(a.recipe.favorite) || b.recipe.updatedAt - a.recipe.updatedAt,
    recent: (a, b) => lastCooked(b.recipe).localeCompare(lastCooked(a.recipe)) || b.recipe.updatedAt - a.recipe.updatedAt,
    often: (a, b) => (b.recipe.cooked?.length || 0) - (a.recipe.cooked?.length || 0) || b.score - a.score,
    quick: (a, b) => (totalMinutes(a.recipe) || 9999) - (totalMinutes(b.recipe) || 9999),
    new: (a, b) => b.recipe.createdAt - a.recipe.createdAt,
    name: (a, b) => {
      const c = collatorFor(isEn() ? 'en' : 'zh-Hant-HK');
      return c ? c.compare(a.recipe.title, b.recipe.title) : a.recipe.title.localeCompare(b.recipe.title);
    },
  }[sort] || ((a, b) => b.score - a.score);
  return out.sort(by);
}

// ---------- 雪櫃有乜 ----------

/**
 * 用手頭有的材料配對食譜。常備材料（鹽、糖、油……）不計。
 * 回傳 { have: [材料名], missing: [材料名], total, ratio }。
 */
export function fridgeMatch(recipe, haveTerms, pantry) {
  const items = indexOf(recipe).items.filter((i) => !isPantry(i.name, pantry));
  const terms = haveTerms.map((t) => canonicalName(t)).filter(Boolean);
  const plain = haveTerms.map((t) => normalize(t)).filter((t) => t.length >= 2);
  const have = [];
  const missing = [];
  for (const it of items) {
    const n = canonicalName(it.name);
    const cn = normalize(toMandarin(it.name)); // 普通話叫法，例如「土豆」對「薯仔」
    const ok = terms.some((t) => n.includes(t) || (t.length >= 2 && t.includes(n))) || plain.some((t) => cn.includes(t));
    (ok ? have : missing).push(it.name);
  }
  return { have, missing, total: items.length, ratio: items.length ? have.length / items.length : 0 };
}

/** 雪櫃模式：至少有一樣材料對得上，欠得越少越前。 */
export function searchByFridge(recipes, query, pantry) {
  const terms = splitTerms(query);
  if (!terms.length) return [];
  return recipes
    .map((recipe) => ({ recipe, match: fridgeMatch(recipe, terms, pantry) }))
    .filter((x) => x.match.have.length > 0)
    .sort((a, b) => a.match.missing.length - b.match.missing.length || b.match.ratio - a.match.ratio || b.match.have.length - a.match.have.length);
}

// ---------- 今餐推介 ----------

const MEAL_FIT = {
  breakfast: ['breakfast', 'drink', 'snack'],
  lunch: ['rice', 'main', 'breakfast', 'snack'],
  dinner: ['main', 'rice', 'soup', 'veg'],
  supper: ['snack', 'rice', 'dessert', 'drink'],
};

export const fitsMeal = (recipe, meal) => (MEAL_FIT[meal] || MEAL_FIT.dinner).includes(recipe.category);

/**
 * 揀一個推介。偏好：合呢餐、收藏、好耐冇煮；啱啱煮過或者啱啱見過的會少啲機會。
 * random 可以注入（測試用）。
 */
export function pickSuggestion(recipes, { meal = 'dinner', todayIso, exclude = [], random = Math.random } = {}) {
  if (!recipes.length) return null;
  const skip = new Set(exclude);
  let pool = recipes.filter((r) => !skip.has(r.id));
  if (!pool.length) pool = recipes.slice();
  const weights = pool.map((r) => {
    let w = fitsMeal(r, meal) ? 3 : 0.35;
    if (r.favorite) w *= 2;
    const last = lastCooked(r);
    if (last && todayIso) {
      const ago = daysBetween(last, todayIso);
      if (ago <= 2) w *= 0.2;
      else if (ago <= 6) w *= 0.6;
      else if (ago >= 21) w *= 1.4;
    }
    return w;
  });
  const sum = weights.reduce((a, b) => a + b, 0);
  let x = random() * sum;
  for (let i = 0; i < pool.length; i++) {
    x -= weights[i];
    if (x <= 0) return pool[i];
  }
  return pool[pool.length - 1];
}
