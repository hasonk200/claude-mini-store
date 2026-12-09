// App 資料：食譜、食材筆記、餐單、買餸清單、設定、自己影的相。所有寫入都經過呢度，之後通知畫面更新。

import { openDatabase } from './db.js';
import { sanitizeRecipe } from './lib/recipe.js';
import { SEED_RECIPES, MENU_TEMPLATES } from './seed.js';
import { SEED_GUIDES, GUIDE_PHOTOS } from './guides-seed.js';
import { PHOTOS } from './photos.js';
import { sanitizeGuide, mergeGuides } from './lib/guides.js';
import { addToList, DEFAULT_PANTRY } from './lib/shopping.js';
import { ingredientItems, parseIngredientLine, scaleItem } from './lib/ingredients.js';
import { toISODate, addDays, weekDates, weekdayIndex } from './lib/dates.js';
import { buildBackup, readBackup, mergeRecipes, sanitizePlanEntry } from './lib/backup.js';
import { localRecipe, localGuide, keepUntranslated } from './l10n.js';
import { L } from './i18n.js';

const SETTINGS_KEY = 'recipe-book:settings';
const SEED_VERSION = 1;
const GUIDE_SEED_VERSION = 1;

export const DEFAULT_SETTINGS = {
  units: 'original', // original | metric | imperial | hk
  weekStartsOn: 1, // 1 = 星期一，0 = 星期日
  pantry: DEFAULT_PANTRY,
  includePantry: false,
  keepAwake: true,
  sound: true,
  theme: 'auto', // auto | light | dark
  lang: 'auto', // auto | zh-Hant | zh-Hans | en
};

export const state = {
  ready: false,
  persistent: true,
  recipes: [],
  plan: [],
  shopping: [],
  guides: [],
  settings: typeof localStorage === 'undefined' ? { ...DEFAULT_SETTINGS } : loadSettings(),
};

// 資料庫入面嘅原本內容；state.recipes／state.guides 係按語言翻譯咗、俾畫面用嘅版本。
const raw = { recipes: [], guides: [] };

/** 語言轉咗或者資料變咗：重新整理畫面用嘅版本。 */
export function relocalize() {
  state.recipes = raw.recipes.map(localRecipe);
  state.guides = raw.guides.map(localGuide);
}

const listeners = new Set();
export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function emit(what) {
  if (what === 'recipes' || what === 'guides' || what === 'sync') relocalize();
  for (const fn of listeners) fn(what);
}

let db = null;
let channel = null;
const tellOtherTabs = (stores) => channel?.postMessage({ stores });

// ---------- 設定 ----------

function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
    const s = { ...DEFAULT_SETTINGS, ...saved };
    if (!['original', 'metric', 'imperial', 'hk'].includes(s.units)) s.units = 'original';
    if (![0, 1].includes(s.weekStartsOn)) s.weekStartsOn = 1;
    if (!Array.isArray(s.pantry)) s.pantry = DEFAULT_PANTRY;
    s.pantry = s.pantry.filter((x) => typeof x === 'string' && x.trim()).slice(0, 60);
    if (!['auto', 'light', 'dark'].includes(s.theme)) s.theme = 'auto';
    if (!['auto', 'zh-Hant', 'zh-Hans', 'en'].includes(s.lang)) s.lang = 'auto';
    return s;
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function updateSettings(patch) {
  state.settings = { ...state.settings, ...patch };
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(state.settings));
  } catch {
    /* 私密模式：只在今次有效 */
  }
  tellOtherTabs(['settings']);
  emit('settings');
}

// ---------- 開始 ----------

async function reload(stores = ['recipes', 'plan', 'shopping', 'guides', 'settings']) {
  if (stores.includes('recipes')) raw.recipes = (await db.all('recipes')).map((r) => sanitizeRecipe(r)).filter(Boolean);
  if (stores.includes('plan')) state.plan = (await db.all('plan')).map(sanitizePlanEntry).filter(Boolean);
  if (stores.includes('shopping')) state.shopping = (await db.all('shopping')).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  if (stores.includes('guides')) raw.guides = (await db.all('guides')).map((g) => sanitizeGuide(g)).filter(Boolean).sort((a, b) => a.createdAt - b.createdAt);
  if (stores.includes('settings')) state.settings = loadSettings();
  relocalize();
}

async function seedIfNeeded() {
  const meta = await db.get('meta', 'seed');
  if (meta && meta.version >= SEED_VERSION) return;
  const existing = new Set((await db.all('recipes')).map((r) => r.id));
  const deleted = new Set(meta?.deleted || []);
  const now = Date.now();
  const fresh = SEED_RECIPES.filter((r) => !existing.has(r.id) && !deleted.has(r.id)).map((r, i) =>
    sanitizeRecipe({ ...r, createdAt: now - i * 1000, updatedAt: now - i * 1000 }),
  );
  await db.putMany('recipes', fresh);
  await db.put('meta', { key: 'seed', version: SEED_VERSION, deleted: [...deleted] });
}

async function seedGuidesIfNeeded() {
  const meta = await db.get('meta', 'guides-seed');
  if (meta && meta.version >= GUIDE_SEED_VERSION) return;
  const existing = new Set((await db.all('guides')).map((g) => g.id));
  const deleted = new Set(meta?.deleted || []);
  const now = Date.now();
  const fresh = SEED_GUIDES.filter((g) => !existing.has(g.id) && !deleted.has(g.id)).map((g, i) =>
    sanitizeGuide({ ...g, createdAt: now + i, updatedAt: now + i }),
  );
  await db.putMany('guides', fresh);
  await db.put('meta', { key: 'guides-seed', version: GUIDE_SEED_VERSION, deleted: [...deleted] });
}

/** 清走冇食譜用緊、而且放咗超過一日嘅相（例如編輯時揀咗但冇儲存）。 */
async function cleanupPhotos() {
  const used = new Set([...raw.recipes, ...raw.guides].map((r) => r.photo).filter((p) => p?.startsWith('idb:')).map((p) => p.slice(4)));
  const old = Date.now() - 86400000;
  for (const rec of await db.all('photos')) {
    if (!used.has(rec.id) && (rec.createdAt || 0) < old) await db.delete('photos', rec.id).catch(() => {});
  }
}

export async function init() {
  db = await openDatabase();
  state.persistent = db.persistent;
  state.settings = loadSettings();
  try {
    await seedIfNeeded();
    await seedGuidesIfNeeded();
  } catch {
    /* 寫唔到就算，下次再試 */
  }
  await reload();
  cleanupPhotos().catch(() => {});
  if (typeof BroadcastChannel === 'function') {
    channel = new BroadcastChannel('recipe-book');
    channel.onmessage = async (e) => {
      await reload(e.data?.stores);
      emit('sync');
    };
  }
  if (db.persistent && navigator.storage?.persist) navigator.storage.persist().catch(() => {});
  state.ready = true;
}

// ---------- 食譜 ----------

/** 畫面用（已按語言翻譯）。 */
export const getRecipe = (id) => state.recipes.find((r) => r.id === id) || null;
/** 資料庫入面嘅原本版本（改資料用）。 */
const rawRecipe = (id) => raw.recipes.find((r) => r.id === id) || null;

/** 儲存（新增或修改）。回傳清理後的食譜；資料唔啱回傳 null。 */
export async function saveRecipe(input) {
  const old = input.id ? rawRecipe(input.id) : null;
  const now = Date.now();
  let clean = sanitizeRecipe({ ...old, ...input, createdAt: old?.createdAt ?? now, updatedAt: now }, { keepId: Boolean(old) || Boolean(input.id) });
  if (!clean) return null;
  // 喺英文模式改內建食譜：冇改過嘅欄位保留原文（之後仲可以跟語言轉）。
  if (old) clean = keepUntranslated(clean, old, getRecipe(old.id), sanitizeRecipe);
  await db.put('recipes', clean);
  const i = raw.recipes.findIndex((r) => r.id === clean.id);
  if (i >= 0) raw.recipes[i] = clean;
  else raw.recipes.push(clean);
  if (old?.photo && old.photo !== clean.photo) await dropPhoto(old.photo);
  tellOtherTabs(['recipes']);
  emit('recipes');
  return clean;
}

async function patchRecipe(id, patch) {
  const r = rawRecipe(id);
  if (!r) return null;
  const next = { ...r, ...patch };
  await db.put('recipes', next);
  raw.recipes[raw.recipes.indexOf(r)] = next;
  tellOtherTabs(['recipes']);
  emit('recipes');
  return next;
}

export const toggleFavorite = (id) => patchRecipe(id, { favorite: !rawRecipe(id)?.favorite });

export function markCooked(id, iso = toISODate(new Date())) {
  const r = rawRecipe(id);
  if (!r) return null;
  const cooked = [...new Set([...(r.cooked || []), iso])].sort();
  return patchRecipe(id, { cooked });
}

export async function deleteRecipe(id) {
  const r = rawRecipe(id);
  if (!r) return;
  await db.delete('recipes', id);
  raw.recipes = raw.recipes.filter((x) => x.id !== id);
  // 相片暫時留低（可以復原），一日後由 cleanupPhotos 清走。
  if (r.seed) {
    const meta = (await db.get('meta', 'seed')) || { key: 'seed', version: SEED_VERSION, deleted: [] };
    await db.put('meta', { ...meta, deleted: [...new Set([...(meta.deleted || []), id])] });
  }
  tellOtherTabs(['recipes']);
  emit('recipes');
  return r;
}

/** 復原啱啱刪除嘅食譜。 */
export async function restoreRecipe(r) {
  if (!r) return;
  await db.put('recipes', r);
  raw.recipes = [...raw.recipes.filter((x) => x.id !== r.id), r];
  if (r.seed) {
    const meta = await db.get('meta', 'seed');
    if (meta) await db.put('meta', { ...meta, deleted: (meta.deleted || []).filter((x) => x !== r.id) });
  }
  tellOtherTabs(['recipes']);
  emit('recipes');
}

/** 複製一份（例如想改內建食譜但保留原本）。 */
export function duplicateRecipe(id) {
  const r = getRecipe(id);
  if (!r) return null;
  const { id: _id, seed: _seed, ...rest } = r;
  return saveRecipe({ ...rest, title: L(`${r.title}（副本）`, `${r.title} (copy)`).slice(0, 80), favorite: false, cooked: [] });
}

/** 還原刪除咗或者未有嘅內建食譜（唔會覆蓋你改過的版本）。回傳加返幾多個。 */
export async function restoreSeeds() {
  const have = new Set(raw.recipes.map((r) => r.id));
  const now = Date.now();
  const fresh = SEED_RECIPES.filter((r) => !have.has(r.id)).map((r) => sanitizeRecipe({ ...r, createdAt: now, updatedAt: now }));
  await db.putMany('recipes', fresh);
  await db.put('meta', { key: 'seed', version: SEED_VERSION, deleted: [] });
  raw.recipes.push(...fresh);
  tellOtherTabs(['recipes']);
  emit('recipes');
  return fresh.length;
}

// ---------- 自己影的相 ----------

const photoUrls = new Map();
const photoLoading = new Set();

const SMALL = new Map([...Object.values(PHOTOS), ...Object.values(GUIDE_PHOTOS)].map((p) => [p.src, p.small || p.src]));

/** 內建相片嘅出處（如果食譜或者食材筆記仲用緊內建嘅相）。 */
export function photoInfo(item, kind = 'recipe') {
  const p = item?.seed ? (kind === 'guide' ? GUIDE_PHOTOS : PHOTOS)[item.seed] : null;
  return p && item.photo === p.src ? p : null;
}

/**
 * 相片路徑 → 可以放入 <img> 的網址。size 'sm'：列表用嘅細圖。
 * 自己影的相要由資料庫讀，未讀到先回傳 null（讀到之後會通知畫面再畫）。
 */
export function photoURL(ref, size) {
  if (!ref) return null;
  if (ref.startsWith('photos/')) return size === 'sm' ? SMALL.get(ref) || ref : ref;
  if (!ref.startsWith('idb:')) return null;
  const id = ref.slice(4);
  if (photoUrls.has(id)) return photoUrls.get(id);
  if (!photoLoading.has(id) && db) {
    photoLoading.add(id);
    db.get('photos', id)
      .then((rec) => {
        if (rec?.blob) {
          photoUrls.set(id, URL.createObjectURL(rec.blob));
          emit('photo');
        }
      })
      .catch(() => {})
      .finally(() => photoLoading.delete(id));
  }
  return null;
}

/** 把相縮細（最長 1600px）再存入資料庫，回傳 'idb:…'。 */
export async function savePhoto(file) {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => createImageBitmap(file));
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  canvas.getContext('2d').drawImage(bitmap, 0, 0, w, h);
  bitmap.close?.();
  const blob = await new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/webp', 0.82));
  const finalBlob = blob && blob.type === 'image/webp' ? blob : await new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.85));
  const id = `ph_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  await db.put('photos', { id, blob: finalBlob, type: finalBlob.type, createdAt: Date.now() });
  photoUrls.set(id, URL.createObjectURL(finalBlob));
  return `idb:${id}`;
}

async function dropPhoto(ref) {
  if (!ref?.startsWith('idb:')) return;
  const id = ref.slice(4);
  if (raw.recipes.some((r) => r.photo === ref) || raw.guides.some((g) => g.photo === ref)) return;
  await db.delete('photos', id).catch(() => {});
  const url = photoUrls.get(id);
  if (url) URL.revokeObjectURL(url);
  photoUrls.delete(id);
}

// ---------- 食材筆記 ----------

export const getGuide = (id) => state.guides.find((g) => g.id === id) || null;
const rawGuide = (id) => raw.guides.find((g) => g.id === id) || null;

export async function saveGuide(input) {
  const old = input.id ? rawGuide(input.id) : null;
  const now = Date.now();
  let clean = sanitizeGuide({ ...old, ...input, createdAt: old?.createdAt ?? now, updatedAt: now }, { keepId: Boolean(old) || Boolean(input.id) });
  if (!clean) return null;
  if (old) clean = keepUntranslated(clean, old, getGuide(old.id), sanitizeGuide);
  await db.put('guides', clean);
  raw.guides = [...raw.guides.filter((g) => g.id !== clean.id), clean].sort((a, b) => a.createdAt - b.createdAt);
  if (old?.photo && old.photo !== clean.photo) await dropPhoto(old.photo);
  tellOtherTabs(['guides']);
  emit('guides');
  return clean;
}

export async function deleteGuide(id) {
  const g = rawGuide(id);
  if (!g) return null;
  await db.delete('guides', id);
  raw.guides = raw.guides.filter((x) => x.id !== id);
  if (g.seed) {
    const meta = (await db.get('meta', 'guides-seed')) || { key: 'guides-seed', version: GUIDE_SEED_VERSION, deleted: [] };
    await db.put('meta', { ...meta, deleted: [...new Set([...(meta.deleted || []), id])] });
  }
  tellOtherTabs(['guides']);
  emit('guides');
  return g;
}

export async function restoreGuide(g) {
  if (!g) return;
  await db.put('guides', g);
  raw.guides = [...raw.guides.filter((x) => x.id !== g.id), g].sort((a, b) => a.createdAt - b.createdAt);
  if (g.seed) {
    const meta = await db.get('meta', 'guides-seed');
    if (meta) await db.put('meta', { ...meta, deleted: (meta.deleted || []).filter((x) => x !== g.id) });
  }
  tellOtherTabs(['guides']);
  emit('guides');
}

/** 還原內建嘅食材筆記（唔會覆蓋你改過嘅）。 */
export async function restoreSeedGuides() {
  const have = new Set(raw.guides.map((g) => g.id));
  const now = Date.now();
  const fresh = SEED_GUIDES.filter((g) => !have.has(g.id)).map((g, i) => sanitizeGuide({ ...g, createdAt: now + i, updatedAt: now + i }));
  await db.putMany('guides', fresh);
  await db.put('meta', { key: 'guides-seed', version: GUIDE_SEED_VERSION, deleted: [] });
  raw.guides = [...raw.guides, ...fresh];
  tellOtherTabs(['guides']);
  emit('guides');
  return fresh.length;
}

// ---------- 餐單 ----------

const planId = () => `p_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

async function savePlan() {
  await db.replaceAll('plan', state.plan);
  tellOtherTabs(['plan']);
  emit('plan');
}

export function planFor(date) {
  return state.plan.filter((e) => e.date === date);
}

export async function addPlan({ date, meal = 'dinner', recipeId = null, title = '', servings }) {
  const r = recipeId ? getRecipe(recipeId) : null;
  const entry = sanitizePlanEntry({ id: planId(), date, meal, recipeId, title: title || r?.title || '', servings: servings || r?.servings || 2, done: false });
  if (!entry) return null;
  state.plan = [...state.plan, entry];
  await savePlan();
  return entry;
}

export async function updatePlan(id, patch) {
  state.plan = state.plan.map((e) => (e.id === id ? sanitizePlanEntry({ ...e, ...patch }) || e : e));
  await savePlan();
}

export async function removePlan(id) {
  const old = state.plan.find((e) => e.id === id);
  state.plan = state.plan.filter((e) => e.id !== id);
  await savePlan();
  return old;
}

export async function restorePlan(entry) {
  if (!entry) return;
  state.plan = [...state.plan, entry];
  await savePlan();
}

/** 套用菜單範本到某一週。replace：先清走嗰週原有的晚餐。回傳加咗幾多項。 */
export async function applyTemplate(templateId, weekStart, { replace = false } = {}) {
  const t = MENU_TEMPLATES.find((x) => x.id === templateId);
  if (!t) return 0;
  const days = weekDates(weekStart);
  let plan = replace ? state.plan.filter((e) => !(days.includes(e.date) && e.meal === 'dinner')) : [...state.plan];
  let added = 0;
  for (const date of days) {
    const day = t.days[weekdayIndex(date)];
    if (!day) continue;
    for (const it of day.items) {
      const r = getRecipe(it.recipeId);
      if (!r) continue;
      if (plan.some((e) => e.date === date && e.meal === it.meal && e.recipeId === r.id)) continue;
      plan.push(sanitizePlanEntry({ id: planId(), date, meal: it.meal, recipeId: r.id, title: r.title, servings: r.servings, done: false }));
      added++;
    }
  }
  state.plan = plan;
  await savePlan();
  return added;
}

export async function clearWeek(weekStart) {
  const days = new Set(weekDates(weekStart));
  const removed = state.plan.filter((e) => days.has(e.date));
  state.plan = state.plan.filter((e) => !days.has(e.date));
  await savePlan();
  return removed;
}

export async function restoreEntries(entries) {
  state.plan = [...state.plan, ...entries];
  await savePlan();
}

// ---------- 買餸清單 ----------

async function saveShopping() {
  await db.replaceAll('shopping', state.shopping);
  tellOtherTabs(['shopping']);
  emit('shopping');
}

function scaledItems(recipe, servings) {
  const factor = servings && recipe.servings ? servings / recipe.servings : 1;
  return ingredientItems(recipe.ingredients).map((it) => scaleItem(it, factor));
}

/** 把一個食譜的材料加入清單。回傳 { added, skipped }。 */
export async function addRecipeToShopping(recipe, servings) {
  const { list, added, skipped } = addToList(state.shopping, scaledItems(recipe, servings), {
    source: { id: recipe.id, title: recipe.title },
    pantry: state.settings.pantry,
    includePantry: state.settings.includePantry,
  });
  state.shopping = list;
  await saveShopping();
  return { added, skipped };
}

/** 餐單入面，呢幾日仲未煮、材料又未加入清單嘅餐。 */
export const unshoppedPlan = (dates) => state.plan.filter((e) => dates.includes(e.date) && !e.done && e.recipeId && !e.shopped && getRecipe(e.recipeId));

/**
 * 把一段日子的餐單材料加入清單（未煮的）。
 * 已經加過嘅餐會跳過，免得撳兩次份量變雙倍；again: true 就照加。
 * 回傳 { recipes, already, added, skipped }：already 係因為加過而跳過嘅餐數。
 */
export async function addPlanToShopping(dates, { again = false } = {}) {
  let list = state.shopping;
  const added = new Set();
  const skipped = new Set();
  const done = new Set();
  let recipes = 0;
  let already = 0;
  for (const e of state.plan) {
    if (!dates.includes(e.date) || e.done || !e.recipeId) continue;
    const r = getRecipe(e.recipeId);
    if (!r) continue;
    if (e.shopped && !again) {
      already++;
      continue;
    }
    recipes++;
    done.add(e.id);
    const res = addToList(list, scaledItems(r, e.servings), {
      source: { id: r.id, title: r.title },
      pantry: state.settings.pantry,
      includePantry: state.settings.includePantry,
    });
    list = res.list;
    res.added.forEach((x) => added.add(x));
    res.skipped.forEach((x) => skipped.add(x));
  }
  if (!recipes) return { recipes, already, added: [], skipped: [] };
  state.shopping = list;
  state.plan = state.plan.map((e) => (done.has(e.id) ? { ...e, shopped: true } : e));
  await saveShopping();
  await savePlan();
  return { recipes, already, added: [...added], skipped: [...skipped] };
}

/** 自己打字加一樣（例如「雞蛋 1 盒」）。 */
export async function addShoppingText(text) {
  const lines = String(text || '').split(/[\n、，,]+/).map((s) => s.trim()).filter(Boolean);
  const items = lines.map(parseIngredientLine).filter(Boolean);
  if (!items.length) return [];
  const { list, added } = addToList(state.shopping, items, { includePantry: true });
  state.shopping = list;
  await saveShopping();
  return added;
}

export async function updateShopping(id, patch) {
  state.shopping = state.shopping.map((x) => (x.id === id ? { ...x, ...patch } : x));
  await saveShopping();
}

export async function removeShopping(ids) {
  const set = new Set([].concat(ids));
  const removed = state.shopping.filter((x) => set.has(x.id));
  state.shopping = state.shopping.filter((x) => !set.has(x.id));
  await saveShopping();
  return removed;
}

export async function restoreShopping(items) {
  state.shopping = [...state.shopping, ...items].sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  await saveShopping();
}

// ---------- 備份 ----------

const blobToDataURL = (blob) =>
  new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(fr.result);
    fr.onerror = () => reject(fr.error);
    fr.readAsDataURL(blob);
  });

export async function exportBackup() {
  const photos = {};
  for (const rec of await db.all('photos')) {
    const ref = `idb:${rec.id}`;
    if (raw.recipes.some((r) => r.photo === ref) || raw.guides.some((g) => g.photo === ref)) photos[rec.id] = await blobToDataURL(rec.blob);
  }
  return buildBackup({ recipes: raw.recipes, plan: state.plan, shopping: state.shopping, guides: raw.guides, settings: state.settings, photos });
}

/** 匯入備份。mode：merge（合併）或 replace（全部換成備份）。 */
export async function importBackup(data, mode = 'merge') {
  const res = readBackup(data);
  if (!res.ok) return res;
  for (const [id, url] of Object.entries(res.photos)) {
    const blob = await (await fetch(url)).blob();
    await db.put('photos', { id, blob, type: blob.type, createdAt: Date.now() });
  }
  let recipes;
  let added = res.recipes.length;
  let updated = 0;
  if (mode === 'replace') {
    recipes = res.recipes;
    await db.replaceAll('recipes', recipes);
    await db.replaceAll('plan', res.plan);
    await db.replaceAll('shopping', res.shopping);
    if (res.guides) await db.replaceAll('guides', res.guides);
  } else {
    ({ recipes, added, updated } = mergeRecipes(raw.recipes, res.recipes));
    await db.replaceAll('recipes', recipes);
    const planIds = new Set(state.plan.map((e) => e.id));
    await db.replaceAll('plan', [...state.plan, ...res.plan.filter((e) => !planIds.has(e.id))]);
    const shopIds = new Set(state.shopping.map((e) => e.id));
    await db.replaceAll('shopping', [...state.shopping, ...res.shopping.filter((e) => !shopIds.has(e.id))]);
    if (res.guides) await db.replaceAll('guides', mergeGuides(raw.guides, res.guides).guides);
  }
  const s = res.settings || {};
  const keep = {};
  for (const k of Object.keys(DEFAULT_SETTINGS)) if (k in s) keep[k] = s[k];
  if (Object.keys(keep).length) {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...state.settings, ...keep }));
    } catch {
      /* ignore */
    }
  }
  await reload();
  tellOtherTabs(['recipes', 'plan', 'shopping', 'guides', 'settings']);
  emit('all');
  return { ok: true, added, updated, dropped: res.dropped };
}

export const today = () => toISODate(new Date());
export const tomorrow = () => addDays(today(), 1);
