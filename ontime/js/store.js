// 資料層：先寫入本機 IndexedDB；所有修改都經過 update()，畫面再按最新資料重畫。
export const demoMode = typeof location !== 'undefined' && new URLSearchParams(location.search).has('demo');
const DB_NAME = demoMode ? 'ontime-demo' : 'ontime';
const STORE = 'kv';
const KEY = 'data-v1';

export function emptyData() {
  return {
    version: 1,
    jobs: [],
    shifts: [],
    sessions: [],
    journeys: [],
    meals: [],
    sleeps: [],
    rests: [],
    dayMarks: [],
    templates: [],
    settings: { name: '', commuteOutMin: 45, commuteBackMin: 45, theme: 'auto' }
  };
}

let data = emptyData();
const listeners = new Set();
let db = null;
let saveTimer = null;
let lastSaved = null;
let saveError = null;

function openDB() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in globalThis)) return reject(new Error('no-idb'));
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function idbGet(key) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const r = tx.objectStore(STORE).get(key);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

function idbPut(key, value) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function normalize(raw) {
  const base = emptyData();
  const out = { ...base, ...(raw || {}) };
  for (const k of ['jobs', 'shifts', 'sessions', 'journeys', 'meals', 'sleeps', 'rests', 'dayMarks', 'templates']) {
    out[k] = Array.isArray(out[k]) ? out[k] : [];
  }
  out.settings = { ...base.settings, ...(raw?.settings || {}) };
  return out;
}

export const RECORD_KEYS = ['jobs', 'shifts', 'sessions', 'journeys', 'meals', 'sleeps', 'rests', 'dayMarks', 'templates'];
export const keyOf = (x) => x.id ?? x.date;
// 刪除標記保留一年：一部超過一年都冇開過嘅裝置先有機會令已刪紀錄「復活」。
// 標記只留編號同時間（幾十個字），唔留成筆內容，所以留耐啲都唔會食雲端空間。
export const TOMBSTONE_DAYS = 365;
export const tombstoneOf = (x, deletedAt, updatedAt) => ({ ...(x.id != null ? { id: x.id } : { date: x.date }), deletedAt, updatedAt });

// 畫面和計算用的「可見資料」：濾走已刪除（deletedAt）的紀錄。
export function visible(full) {
  const out = { ...full };
  for (const k of RECORD_KEYS) out[k] = (full[k] || []).filter((x) => !x.deletedAt);
  return out;
}

let persisted = null;

export async function load() {
  try {
    db = await openDB();
    const saved = await idbGet(KEY);
    if (saved) setRaw(normalize(saved));
    if (channel) channel.onmessage = (e) => { if (e.data?.type === 'saved') refreshFromDisk(); };
  } catch (e) {
    saveError = '這個瀏覽器不能使用本機儲存，關閉頁面後紀錄會消失';
  }
  // 申請持久化儲存，避免手機空間不足時被瀏覽器自動清除。
  try {
    if (navigator.storage?.persist) {
      persisted = (await navigator.storage.persisted?.()) || (await navigator.storage.persist());
    }
  } catch { persisted = null; }
  return view;
}

let view = visible(data);
function setRaw(next) {
  data = next;
  view = visible(data);
}

export const get = () => view;
export const getRaw = () => data;
export const status = () => ({ lastSaved, saveError, persistent: !!db, persisted });

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function emit() {
  for (const fn of listeners) fn(view);
}

// 逐筆合併兩份完整資料（包括刪除標記）：同一筆取 updatedAt 較新嘅一份，一樣新就用 primary；
// 只喺一邊有嘅都保留。took 係由 secondary 拎咗幾多筆（0 即係 secondary 冇新嘢）。
// 唔會深層複製：紀錄物件一律當唔可改（每次修改都係新物件）。
export function mergeRecords(primary, secondary) {
  const out = { ...primary };
  let took = 0;
  for (const k of RECORD_KEYS) {
    const list = primary[k] || [];
    const map = new Map(list.map((x) => [keyOf(x), x]));
    let changed = false;
    for (const x of secondary[k] || []) {
      const key = keyOf(x);
      const cur = map.get(key);
      if (cur && (x.updatedAt || 0) <= (cur.updatedAt || 0)) continue;
      // 保留本機已有的相片，避免雲端版本（沒有相片）把它清走
      map.set(key, cur && cur.photo && !x.photo && x.hasPhoto !== false && !x.deletedAt ? { ...x, photo: cur.photo } : x);
      changed = true;
      took++;
    }
    out[k] = changed ? [...map.values()] : list;
  }
  if ((secondary.settings?.updatedAt || 0) > (primary.settings?.updatedAt || 0)) { out.settings = { ...secondary.settings }; took++; }
  return { out, took };
}

// 同一部機開咗幾個分頁／視窗：每個分頁記憶體入面都有一份資料。
// 儲存時喺同一個 IndexedDB 交易入面「讀最新 → 逐筆合併 → 寫返」，唔會蓋走其他分頁啱啱存嘅紀錄；
// 存完用 BroadcastChannel 通知其他分頁即刻讀返最新。
const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel(`ontime-store:${DB_NAME}`) : null;
channel?.unref?.(); // Node 測試環境：唔好因為呢條頻道令程式唔肯結束（瀏覽器冇呢個方法）
let saving = Promise.resolve();

function idbMergePut(mine) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    const os = tx.objectStore(STORE);
    let result = { out: mine, took: 0 };
    const r = os.get(KEY);
    r.onsuccess = () => {
      if (r.result) result = mergeRecords(mine, normalize(r.result));
      os.put(result.out, KEY);
    };
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

// 將另一個分頁（或者磁碟上）較新嘅紀錄收入記憶體；有新嘢先重畫。
export function absorb(disk) {
  const { out, took } = mergeRecords(data, disk);
  if (!took) return 0;
  setRaw(out);
  emit();
  return took;
}

// 其他分頁存咗嘢：讀返磁碟最新版本，收埋較新嘅紀錄。
export async function refreshFromDisk() {
  if (!db) return 0;
  try {
    const saved = await idbGet(KEY);
    return saved ? absorb(normalize(saved)) : 0;
  } catch { return 0; }
}

function persist() {
  const run = async () => {
    if (!db) return;
    const mine = data;
    try {
      const { out, took } = await idbMergePut(mine);
      lastSaved = Date.now();
      saveError = null;
      if (took) {
        // 等緊寫入嗰陣本分頁可能又改咗嘢：同最新嘅記憶體再合併一次，唔好蓋走。
        if (data === mine) setRaw(out); else setRaw(mergeRecords(data, out).out);
      }
      channel?.postMessage({ type: 'saved', at: lastSaved });
    } catch (e) {
      saveError = '儲存失敗：裝置空間可能不足';
    }
    emit();
  };
  saving = saving.then(run, run);
  return saving;
}

function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { saveTimer = null; persist(); }, 150);
}

// 比較修改前後：新增或改過的紀錄蓋上 updatedAt；被移除的紀錄改成刪除標記（deletedAt），方便各裝置逐筆合併。
export function stamp(prevFull, nextVisible, now = Date.now()) {
  const out = { ...nextVisible };
  for (const k of RECORD_KEYS) {
    const before = new Map((prevFull[k] || []).map((x) => [keyOf(x), x]));
    const kept = new Set();
    const list = (nextVisible[k] || []).map((x) => {
      const key = keyOf(x);
      kept.add(key);
      const old = before.get(key);
      if (old && !old.deletedAt && JSON.stringify({ ...old, updatedAt: 0 }) === JSON.stringify({ ...x, updatedAt: 0 })) return old;
      // 匯入備份時，備份裡本來就標了「已刪除」的紀錄要維持已刪除，不能被當成新增而復活。
      if (x.deletedAt) return old && old.deletedAt ? old : tombstoneOf(x, x.deletedAt, now);
      return { ...x, updatedAt: now, deletedAt: undefined };
    });
    for (const [key, old] of before) {
      if (kept.has(key)) continue;
      if (old.deletedAt) list.push(old);
      else list.push(tombstoneOf(old, now, now));
    }
    out[k] = list.map((x) => { const y = { ...x }; if (y.deletedAt === undefined) delete y.deletedAt; if (y.photo === undefined && 'photo' in y && y.deletedAt) delete y.photo; return y; });
  }
  if (JSON.stringify({ ...prevFull.settings, updatedAt: 0 }) !== JSON.stringify({ ...nextVisible.settings, updatedAt: 0 })) {
    out.settings = { ...nextVisible.settings, updatedAt: now };
  }
  return out;
}

// 清掉一年前的刪除標記；舊版留低、帶住成筆內容嘅標記順手縮細（時間戳不變，合併結果一樣）。
export function purge(full, now = Date.now()) {
  const out = { ...full };
  for (const k of RECORD_KEYS) {
    out[k] = (full[k] || [])
      .filter((x) => !x.deletedAt || now - x.deletedAt < TOMBSTONE_DAYS * 86400000)
      .map((x) => (x.deletedAt && Object.keys(x).length > 3 ? tombstoneOf(x, x.deletedAt, x.updatedAt) : x));
  }
  return out;
}

// mutator 修改「可見資料」的草稿；完成後自動蓋時間戳、保存並通知畫面。
// 復原只記住「上一次修改改過邊幾筆、改之前係點」，
// 咁其他分頁或者雲端喺中間合併入嚟嘅紀錄，復原時都唔會被誤刪。
let lastChange = null;
let stampedAt = 0;

function changeOf(before, after) {
  const lists = {};
  let n = 0;
  for (const k of RECORD_KEYS) {
    const old = new Map((before[k] || []).map((x) => [keyOf(x), x]));
    const rows = [];
    for (const x of after[k] || []) {
      const o = old.get(keyOf(x));
      if (o && o.updatedAt === x.updatedAt && o.deletedAt === x.deletedAt) continue;
      rows.push([keyOf(x), o || null]);
    }
    if (rows.length) { lists[k] = rows; n += rows.length; }
  }
  const settings = (before.settings?.updatedAt || 0) !== (after.settings?.updatedAt || 0) ? before.settings : undefined;
  return n || settings ? { lists, settings } : null;
}

export function update(mutator) {
  const before = data;
  const draft = structuredClone(view);
  mutator(draft);
  stampedAt = Date.now();
  setRaw(stamp(before, draft, stampedAt));
  lastChange = changeOf(before, data);
  scheduleSave();
  emit();
}

// 復原上一步（只保留一步）。
// 復原本身也是一次新的修改：剛新增的紀錄得到刪除標記、被刪或被改的紀錄以新的時間戳還原，
// 這樣雲端合併時不會把已復原的東西再帶回來。時間戳一定晚於被復原的那一次修改。
export function undo(now = Date.now()) {
  if (!lastChange) return false;
  const draft = structuredClone(view);
  for (const [k, rows] of Object.entries(lastChange.lists)) {
    const map = new Map(draft[k].map((x) => [keyOf(x), x]));
    for (const [key, old] of rows) {
      if (!old || old.deletedAt) map.delete(key);
      else map.set(key, structuredClone(old));
    }
    draft[k] = [...map.values()];
  }
  if (lastChange.settings) draft.settings = structuredClone(lastChange.settings);
  setRaw(stamp(data, draft, Math.max(now, stampedAt + 1)));
  lastChange = null;
  scheduleSave();
  emit();
  return true;
}

export const canUndo = () => !!lastChange;

// 取代整份資料（匯入、雲端合併後）；傳入的是包含刪除標記的完整資料。
// 整份取代。預設會替「被移除的紀錄」留下刪除標記，
// 否則雲端同步時會把它們從雲端再合併回來（取代等於沒發生）。
// undoable：用家自己做嘅匯入、清除，可以用「復原」一步還原；雲端合併就唔可以。
export function replaceAll(next, { tombstone = true, undoable = false } = {}) {
  const before = data;
  const now = Date.now();
  const clean = normalize(next);
  setRaw(tombstone ? stamp(data, clean, now) : clean);
  lastChange = undoable ? changeOf(before, data) : null;
  if (undoable) stampedAt = now;
  scheduleSave();
  emit();
}

export async function saveRecovery() {
  if (!db) throw Error('無法儲存安全備份');
  const raw = data;
  await idbPut('before-replace',raw);
  if (data !== raw) throw Error('資料剛有更新，請再確認一次');
}
export const readRecovery = () => db ? idbGet('before-replace') : null;

// 即刻寫入（例如 App 轉去背景、分頁就嚟關）：唔使等 150 毫秒。
export function flush() {
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; return persist(); }
  return saving;
}

export const uid = (p = 'id') => `${p}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
