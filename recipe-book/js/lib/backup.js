// 備份：匯出成一個 JSON 檔，匯入時逐項檢查。純函式。
import { L } from '../i18n.js';
import { sanitizeRecipe, newId } from './recipe.js';
import { isISODate, MEAL_IDS } from './dates.js';
import { AISLE_IDS, canonicalName } from './shopping.js';
import { clip } from './text.js';
import { unitInfo } from './ingredients.js';
import { sanitizeGuide } from './guides.js';

export const BACKUP_APP = 'recipe-book';
export const BACKUP_VERSION = 1;

export function buildBackup({ recipes, plan, shopping, guides = [], settings, photos = {}, now = new Date() }) {
  return {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    exportedAt: now.toISOString(),
    recipes,
    plan,
    shopping,
    guides,
    settings,
    photos,
  };
}

const num = (v, min, max, fallback) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};
const safeId = (v, prefix) => (typeof v === 'string' && /^[a-z0-9_-]{1,80}$/i.test(v) ? v : newId(prefix));

export function sanitizePlanEntry(e) {
  if (!e || typeof e !== 'object' || !isISODate(e.date)) return null;
  const recipeId = typeof e.recipeId === 'string' && /^[a-z0-9_-]{1,80}$/i.test(e.recipeId) ? e.recipeId : null;
  const title = clip(e.title, 80);
  if (!recipeId && !title) return null;
  return {
    id: safeId(e.id, 'p'),
    date: e.date,
    meal: MEAL_IDS.includes(e.meal) ? e.meal : 'dinner',
    recipeId,
    title,
    servings: Math.round(num(e.servings, 1, 50, 2)),
    done: Boolean(e.done),
    shopped: Boolean(e.shopped),
  };
}

function sanitizePart(p) {
  if (!p || typeof p !== 'object') return null;
  const qty = p.qty == null ? null : num(p.qty, 0, 1e6, null);
  const qtyMax = p.qtyMax == null ? null : num(p.qtyMax, 0, 1e6, null);
  const unit = unitInfo(p.unit) ? unitInfo(p.unit).name : '';
  const vague = clip(p.vague, 12);
  if (qty == null && !vague) return null;
  return { qty, qtyMax: qty != null && qtyMax != null && qtyMax > qty ? qtyMax : null, unit, vague };
}

export function sanitizeShopItem(it) {
  if (!it || typeof it !== 'object') return null;
  const name = clip(it.name, 60);
  if (!name) return null;
  return {
    id: safeId(it.id, 's'),
    key: canonicalName(name),
    name,
    parts: (Array.isArray(it.parts) ? it.parts : []).map(sanitizePart).filter(Boolean).slice(0, 8),
    note: clip(it.note, 120),
    aisle: AISLE_IDS.includes(it.aisle) ? it.aisle : 'other',
    checked: Boolean(it.checked),
    sources: (Array.isArray(it.sources) ? it.sources : [])
      .filter((s) => s && typeof s.id === 'string' && typeof s.title === 'string')
      .map((s) => ({ id: clip(s.id, 80), title: clip(s.title, 80) }))
      .slice(0, 20),
    createdAt: num(it.createdAt, 0, 8.64e15, Date.now()),
  };
}

const DATA_URL_RE = /^data:image\/(?:webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/;

/**
 * 讀備份。回傳 { ok: true, recipes, plan, shopping, guides, settings, photos, dropped } 或 { ok: false, error }。
 * error 用來直接顯示給用戶。
 */
export function readBackup(data) {
  if (!data || typeof data !== 'object') return { ok: false, error: L('呢個檔案唔係煮意嘅備份（讀唔到 JSON 內容）。', 'This file isn’t a 煮意 backup (no JSON content found).') };
  if (data.app !== BACKUP_APP) return { ok: false, error: L('呢個檔案唔係煮意嘅備份。請揀由「設定 › 匯出備份」下載嘅檔案。', 'This file isn’t a 煮意 backup. Pick a file saved from Settings › Export backup.') };
  if (typeof data.version !== 'number' || data.version > BACKUP_VERSION) {
    return { ok: false, error: L('呢個備份係由較新版本嘅煮意匯出。請先更新 App 再匯入。', 'This backup came from a newer version of 煮意. Update the app first, then import.') };
  }
  const rawRecipes = Array.isArray(data.recipes) ? data.recipes : [];
  const recipes = rawRecipes.map((r) => sanitizeRecipe(r)).filter(Boolean);
  const photos = {};
  for (const [id, url] of Object.entries(data.photos && typeof data.photos === 'object' ? data.photos : {})) {
    if (/^[a-z0-9_-]{1,80}$/i.test(id) && typeof url === 'string' && url.length < 12e6 && DATA_URL_RE.test(url)) photos[id] = url;
  }
  // 自己影的相如果備份入面冇，就唔好指住一張唔存在的相。
  for (const r of recipes) if (r.photo && r.photo.startsWith('idb:') && !photos[r.photo.slice(4)]) r.photo = null;
  const plan = (Array.isArray(data.plan) ? data.plan : []).map(sanitizePlanEntry).filter(Boolean);
  const shopping = (Array.isArray(data.shopping) ? data.shopping : []).map(sanitizeShopItem).filter(Boolean);
  // 舊備份冇食材筆記：guides 係 null，匯入時唔好當成「全部刪除」。
  const guides = Array.isArray(data.guides) ? data.guides.map((g) => sanitizeGuide(g)).filter(Boolean) : null;
  for (const g of guides || []) if (g.photo && g.photo.startsWith('idb:') && !photos[g.photo.slice(4)]) g.photo = null;
  const settings = data.settings && typeof data.settings === 'object' ? data.settings : {};
  return { ok: true, recipes, plan, shopping, guides, settings, photos, dropped: rawRecipes.length - recipes.length };
}

/**
 * 合併食譜：同一個 id 用較新的版本；新的加入。
 * 回傳 { recipes, added, updated }。
 */
export function mergeRecipes(existing, incoming) {
  const byId = new Map(existing.map((r) => [r.id, r]));
  let added = 0;
  let updated = 0;
  for (const r of incoming) {
    const old = byId.get(r.id);
    if (!old) {
      byId.set(r.id, r);
      added++;
    } else if ((r.updatedAt || 0) > (old.updatedAt || 0)) {
      byId.set(r.id, r);
      updated++;
    }
  }
  return { recipes: [...byId.values()], added, updated };
}
