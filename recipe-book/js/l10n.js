// 內建內容（示範食譜、菜單範本、食材筆記）嘅英文版。
//
// 只翻譯用戶未改過嘅欄位：例如你改咗「糖醋排骨」嘅做法，做法就照你寫嘅顯示，
// 其餘冇改過嘅（菜名、材料……）照樣跟語言轉。

import { isEn, isHans } from './i18n.js';
import { toSimplified } from './lib/hans.js';
import { SEED_RECIPES, MENU_TEMPLATES } from './seed.js';
import { SEED_GUIDES } from './guides-seed.js';
import { RECIPES_EN, TEMPLATES_EN } from './seed-en.js';
import { GUIDES_EN } from './guides-en.js';
import { sanitizeRecipe } from './lib/recipe.js';
import { sanitizeGuide } from './lib/guides.js';

const RECIPE_FIELDS = ['title', 'summary', 'ingredients', 'steps', 'tips', 'tags', 'source'];
const GUIDE_FIELDS = ['name', 'english', 'aliases', 'body'];
const same = (a, b) => JSON.stringify(a ?? '') === JSON.stringify(b ?? '');

let recipeOriginals = null;
let guideOriginals = null;
const recipeOriginal = (key) => {
  recipeOriginals ||= new Map(SEED_RECIPES.map((r) => [r.seed, sanitizeRecipe(r)]));
  return recipeOriginals.get(key);
};
const guideOriginal = (key) => {
  guideOriginals ||= new Map(SEED_GUIDES.map((g) => [g.seed, sanitizeGuide(g)]));
  return guideOriginals.get(key);
};

function translate(item, en, orig, fields) {
  if (!en || !orig) return item;
  let out = null;
  for (const f of fields) {
    if (en[f] == null || !same(item[f], orig[f])) continue;
    out ||= { ...item, translated: true };
    out[f] = en[f];
  }
  return out || item;
}

/** 食譜 → 畫面用嘅版本（英文模式翻譯內建食譜；記低原本中文菜名）。 */
export function localRecipe(r) {
  if (!isEn() || !r?.seed) return r;
  const out = translate(r, RECIPES_EN[r.seed], recipeOriginal(r.seed), RECIPE_FIELDS);
  if (out !== r && out.title !== r.title) out.zhTitle = r.title;
  return out;
}

/** 食材筆記 → 畫面用嘅版本。英文模式下，名用英文，副題顯示中文名（去香港街市講得出）。 */
export function localGuide(g) {
  if (!isEn() || !g?.seed) return g;
  const out = translate(g, GUIDES_EN[g.seed], guideOriginal(g.seed), GUIDE_FIELDS);
  // 記低中文別名：配對中文材料名、用中文搜尋都仲搵到（唔會顯示，亦唔會儲存）。
  if (out !== g && out.aliases !== g.aliases) out.zhAliases = g.aliases;
  return out;
}

/** 菜單範本。 */
export function localTemplate(t) {
  const en = isEn() ? TEMPLATES_EN[t.id] : null;
  if (!en) return t;
  const days = {};
  for (const [d, day] of Object.entries(t.days)) days[d] = { ...day, note: en.days?.[d] ?? day.note };
  return { ...t, name: en.name ?? t.name, note: en.note ?? t.note, tips: en.tips ?? t.tips, days };
}
export const localTemplates = () => MENU_TEMPLATES.map(localTemplate);

/**
 * 儲存時用：用戶喺英文模式打開內建食譜，冇改過嘅欄位（同顯示出嚟嘅英文一樣）放返原文落資料庫，
 * 咁轉返中文時仲係中文。clean：準備儲存嘅版本；old：資料庫原本；shown：畫面顯示緊嘅版本。
 */
export function keepUntranslated(clean, old, shown, sanitize) {
  // 简体模式：表格顯示嘅係简体；冇改過嘅欄位（= 原文轉简体）放返繁體原文。
  if (isHans() && old) {
    const out = { ...clean };
    const fields = 'title' in old ? [...RECIPE_FIELDS, 'notes'] : GUIDE_FIELDS;
    for (const f of fields) {
      if (!same(clean[f], old[f]) && JSON.stringify(clean[f] ?? '') === toSimplified(JSON.stringify(old[f] ?? ''))) out[f] = old[f];
    }
    return out;
  }
  if (!old?.seed || !shown || shown === old || !shown.translated) return clean;
  const shownClean = sanitize(shown);
  if (!shownClean) return clean;
  const fields = 'title' in old ? RECIPE_FIELDS : GUIDE_FIELDS;
  const out = { ...clean };
  for (const f of fields) if (same(clean[f], shownClean[f]) && !same(shown[f], old[f])) out[f] = old[f];
  return out;
}
