// 本機儲存：優先用 IndexedDB；唔得就用 localStorage；再唔得就只放記憶體（關咗會唔見，會提你）。
// 相片另外一格一格存，主資料保持細細份。
import { normalizeData, emptyData, purge } from './model.js';

const DB_NAME = 'contacts-dashboard';
const LS_DATA = 'contacts-dashboard:data';
const LS_PHOTOS = 'contacts-dashboard:photos';

export const store = { data: null, photos: new Map(), backend: 'memory', error: '', rev: 0, savedAt: 0 };

const subs = new Set();
export function subscribe(fn) { subs.add(fn); return () => subs.delete(fn); }
function emit(reason) { store.rev++; for (const fn of subs) { try { fn(reason); } catch (e) { console.error(e); } } }

let idb = null;
function openIDB() {
  return new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) { reject(new Error('no-idb')); return; }
    const timer = setTimeout(() => reject(new Error('timeout')), 4000);
    let req;
    try { req = indexedDB.open(DB_NAME, 1); } catch (e) { clearTimeout(timer); reject(e); return; }
    req.onupgradeneeded = () => {
      const d = req.result;
      if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv');
      if (!d.objectStoreNames.contains('photos')) d.createObjectStore('photos');
    };
    req.onsuccess = () => { clearTimeout(timer); resolve(req.result); };
    req.onerror = () => { clearTimeout(timer); reject(req.error || new Error('idb')); };
    req.onblocked = () => { clearTimeout(timer); reject(new Error('blocked')); };
  });
}
const tx = (name, mode, fn) => new Promise((resolve, reject) => {
  const t = idb.transaction(name, mode);
  const s = t.objectStore(name);
  let out;
  Promise.resolve(fn(s)).then((r) => { out = r; });
  t.oncomplete = () => resolve(out);
  t.onerror = () => reject(t.error);
  t.onabort = () => reject(t.error || new Error('abort'));
});
const reqP = (r) => new Promise((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });

async function idbLoad() {
  const data = await tx('kv', 'readonly', (s) => reqP(s.get('data')));
  const photos = new Map();
  await tx('photos', 'readonly', (s) => new Promise((resolve, reject) => {
    const r = s.openCursor();
    r.onsuccess = () => { const c = r.result; if (!c) { resolve(); return; } photos.set(String(c.key), c.value); c.continue(); };
    r.onerror = () => reject(r.error);
  }));
  return { data, photos };
}

function lsGet(key) { try { const s = localStorage.getItem(key); return s ? JSON.parse(s) : null; } catch { return null; } }

export async function load() {
  let raw = null;
  try {
    idb = await openIDB();
    const r = await idbLoad();
    raw = r.data || null;
    store.photos = r.photos;
    store.backend = 'idb';
    // 之前用過後備（localStorage）就搬返入嚟
    if (!raw) { const old = lsGet(LS_DATA); if (old) { raw = old; const ph = lsGet(LS_PHOTOS); if (ph) for (const [k, v] of Object.entries(ph)) store.photos.set(k, v); } }
  } catch {
    idb = null;
    try {
      localStorage.setItem('contacts-dashboard:probe', '1');
      localStorage.removeItem('contacts-dashboard:probe');
      raw = lsGet(LS_DATA);
      const ph = lsGet(LS_PHOTOS);
      store.photos = new Map(ph ? Object.entries(ph) : []);
      store.backend = 'local';
    } catch { store.backend = 'memory'; }
  }
  store.data = purge(normalizeData(raw || emptyData()));
  // 清走已經冇人用嘅相片
  const ids = new Set(store.data.contacts.map((c) => c.id));
  for (const id of [...store.photos.keys()]) if (!ids.has(id)) { store.photos.delete(id); removePhotoStored(id); }
  return { fresh: !raw };
}

let saveTimer = null;
let photoDirty = false;
export function scheduleSave() { clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 250); }
export async function saveNow() {
  clearTimeout(saveTimer);
  saveTimer = null;
  const data = store.data;
  try {
    if (store.backend === 'idb') await tx('kv', 'readwrite', (s) => { s.put(JSON.parse(JSON.stringify(data)), 'data'); });
    else if (store.backend === 'local') {
      localStorage.setItem(LS_DATA, JSON.stringify(data));
      if (photoDirty) localStorage.setItem(LS_PHOTOS, JSON.stringify(Object.fromEntries(store.photos)));
    }
    photoDirty = false;
    store.savedAt = Date.now();
    if (store.error) { store.error = ''; emit('saved'); }
  } catch (e) {
    store.error = /quota/i.test(String(e?.name || e)) ? '呢部機嘅儲存空間唔夠，啱啱嘅改動未存到。刪走啲相片或者匯出備份再試。' : '啱啱嘅改動未存到。重新整理之前，請先匯出備份。';
    emit('error');
  }
}

function removePhotoStored(id) {
  if (store.backend === 'idb' && idb) tx('photos', 'readwrite', (s) => { s.delete(id); }).catch(() => {});
  else photoDirty = true;
}
function applyPhoto(id, url) {
  if (url) store.photos.set(id, url); else store.photos.delete(id);
  if (store.backend === 'idb' && idb) {
    tx('photos', 'readwrite', (s) => { if (url) s.put(url, id); else s.delete(id); }).catch(() => {
      store.error = '相片未存到（儲存空間可能唔夠）。';
      emit('error');
    });
  } else photoDirty = true;
}

// 每次改資料都經呢度：先影低改之前嘅樣（復原用），再改，再存。
const undoStack = [];
export function mutate(label, fn) {
  const before = JSON.stringify(store.data);
  const photoBefore = new Map();
  const ctx = {
    now: Date.now(),
    setPhoto(id, url) { if (!photoBefore.has(id)) photoBefore.set(id, store.photos.get(id) || null); applyPhoto(id, url); },
  };
  const result = fn(store.data, ctx);
  if (result === false) return false;
  undoStack.push({ label, before, photoBefore });
  if (undoStack.length > 30) undoStack.shift();
  scheduleSave();
  emit('change');
  return result === undefined ? true : result;
}
export function canUndo() { return undoStack.length > 0; }
// 第一次開 App 自動載入示範資料：唔應該俾人「復原」走。
export function clearUndo() { undoStack.length = 0; }
export function undo() {
  const u = undoStack.pop();
  if (!u) return null;
  store.data = JSON.parse(u.before);
  for (const [id, url] of u.photoBefore) applyPhoto(id, url);
  scheduleSave();
  emit('change');
  return u.label;
}

// 設定（主題、版面、排序）唔入復原紀錄。
export function setSetting(key, value) {
  store.data.settings[key] = value;
  store.data.settings.updatedAt = Date.now();
  scheduleSave();
  emit('settings');
}

export function flushOnHide() {
  const go = () => { if (saveTimer) saveNow(); };
  addEventListener('pagehide', go);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') go(); });
}
