// 雲端同步：用 Google 登入 Firebase，把資料存到 Firestore 的 users/{uid}/apps/ontime。
// 本機 IndexedDB 仍然是主要儲存；雲端是同一帳戶在不同裝置之間的副本。
// 相片另外存成 users/{uid}/apps/ontime-photo-{mealId}，避免主文件超過 Firestore 1 MB 上限。
import * as store from './store.js';

const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyC5oYfE0rMpPkibjV4Rcmh6qQbO4cUfw10',
  authDomain: 'dicky-quota-tracker-2026.firebaseapp.com',
  projectId: 'dicky-quota-tracker-2026',
  storageBucket: 'dicky-quota-tracker-2026.firebasestorage.app',
  messagingSenderId: '842127145324',
  appId: '1:842127145324:web:9fa42fb22d04a9d9c59b49'
};
const SDK = '12.19.0';
const FLAG = 'ontime-sync-on';

let fb = null;
let auth = null;
let db = null;
let user = null;
let unsub = null;
let pushTimer = null;
let applyingRemote = false;
let lastPushed = '';
let pushing = false;
let pushAgain = false;
// 失敗後自動再試：5 秒、15 秒、30 秒、1 分、2 分，之後每 5 分鐘，直到成功。
const RETRY_STEPS = [5, 15, 30, 60, 120, 300].map((s) => s * 1000);
let retryTimer = null;
let retryN = 0;
let relistenTimer = null;
let relistenN = 0;
let lastResume = 0;
const uploadedPhotos = new Map();
const listeners = new Set();
const state = { status: 'off', user: null, lastSync: null, message: '' };

let acknowledged = new Map();
export function syncVersions(data) {
  const versions = new Map();
  for (const key of store.RECORD_KEYS) for (const row of data[key] || []) {
    versions.set(key+'/'+store.keyOf(row),row.updatedAt ?? 0);
  }
  if (data.settings.updatedAt) versions.set('settings',data.settings.updatedAt);
  return versions;
}
export function pendingCount(data, known) {
  let count=0;
  for (const [k,v] of syncVersions(data)) if (!known.has(k) || known.get(k)!==v) count++;
  return count;
}
function acknowledge(data) {
  acknowledged=syncVersions(data);
  state.lastSync=Date.now();
  try {localStorage.setItem('ontime-sync-checkpoint:'+user.uid,JSON.stringify([state.lastSync,[...acknowledged]]));} catch {}
}
export const syncState = () => ({...state,pending:pendingCount(store.getRaw(),acknowledged)});
export function onSync(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function set(patch) { Object.assign(state, patch); for (const fn of listeners) fn(state); }

// 逐筆合併兩份資料：同一筆紀錄取 updatedAt 較新的一份（一樣新時以 primary 為準）；
// 只在一邊有的紀錄都保留；刪除標記也會合併，所以刪除在各裝置都生效。
export function mergeData(primary, secondary) {
  const out = structuredClone(primary);
  for (const k of store.RECORD_KEYS) {
    const map = new Map((out[k] || []).map((x) => [store.keyOf(x), x]));
    for (const x of secondary[k] || []) {
      const key = store.keyOf(x);
      const cur = map.get(key);
      if (!cur || (x.updatedAt || 0) > (cur.updatedAt || 0)) {
        // 保留本機已有的相片，避免雲端版本（沒有相片）把它清走
        const keep = cur && cur.photo && !x.photo && x.hasPhoto !== false && !x.deletedAt ? { ...x, photo: cur.photo } : x;
        map.set(key, structuredClone(keep));
      }
    }
    out[k] = [...map.values()];
  }
  if ((secondary.settings?.updatedAt || 0) > (out.settings?.updatedAt || 0)) out.settings = { ...secondary.settings };
  return store.purge(out);
}

// 上傳前移除相片，只留下「有相片」的標記。
export function stripPhotos(data) {
  const out = structuredClone(data);
  for (const m of out.meals) {
    if (m.photo) { m.hasPhoto = true; m.photo = null; } else m.hasPhoto = !!m.hasPhoto && !m.deletedAt;
  }
  return out;
}

// 套用雲端資料時，把本機已有的相片放回去。
function withLocalPhotos(remote, local) {
  const photos = new Map(local.meals.filter((m) => m.photo).map((m) => [m.id, m.photo]));
  for (const m of remote.meals) if (m.hasPhoto && !m.photo && photos.has(m.id)) m.photo = photos.get(m.id);
  return remote;
}

function loadScript(src) {
  return new Promise((resolve, reject) => {
    // 之前載入失敗（訊號差）留低嘅舊標籤要拎走，唔係就會當咗已經載好，之後點試都唔得。
    document.querySelector(`script[src="${src}"]`)?.remove();
    const s = document.createElement('script');
    s.src = src;
    s.onload = resolve;
    s.onerror = () => { s.remove(); reject(new Error('load')); };
    document.head.appendChild(s);
  });
}

// 載入同步程式：同時只會有一次；全部準備好先當完成，中途失敗下次會由頭再試。
let starting = null;
function ensureFirebase() {
  if (fb) return Promise.resolve();
  if (!starting) starting = startFirebase().finally(() => { starting = null; });
  return starting;
}
async function startFirebase() {
  const base = `https://www.gstatic.com/firebasejs/${SDK}`;
  if (!window.firebase?.apps) await loadScript(`${base}/firebase-app-compat.js`);
  if (!window.firebase?.auth) await loadScript(`${base}/firebase-auth-compat.js`);
  if (!window.firebase?.firestore) await loadScript(`${base}/firebase-firestore-compat.js`);
  const f = window.firebase;
  const app = f.apps.find((a) => a.name === 'ontime') || f.initializeApp(FIREBASE_CONFIG, 'ontime');
  const a = app.auth();
  const d = app.firestore();
  await a.setPersistence(f.auth.Auth.Persistence.LOCAL);
  auth = a; db = d; fb = f;
  a.onAuthStateChanged(onUser);
}

// 開 App 時連唔到 Google 伺服器：按同一個節奏自動再試，唔使重新整理。
let syncWanted = false;
let bootTimer = null;
let bootN = 0;
function boot() {
  clearTimeout(bootTimer);
  if (!syncWanted || fb) return;
  ensureFirebase().then(() => { bootN = 0; }).catch(() => {
    if (!syncWanted || fb) return;
    const offline = navigator.onLine === false;
    set({ status: offline ? 'offline' : 'error', message: offline ? '離線中，連線後會自動同步' : '連不上 Google 伺服器，稍後會自動再試' });
    bootTimer = setTimeout(boot, RETRY_STEPS[Math.min(bootN++, RETRY_STEPS.length - 1)]);
  });
}

const mainDoc = () => db.collection('users').doc(user.uid).collection('apps').doc('ontime');
const photoDoc = (id) => db.collection('users').doc(user.uid).collection('apps').doc(`ontime-photo-${id}`);

function parseRemote(snap) {
  const body = snap.data() || {};
  try { return store.normalize(JSON.parse(body.json)); } catch { return null; }
}

function applyRemote(remote) {
  const local = store.getRaw();
  const next = withLocalPhotos(mergeData(local, remote), local);
  if (JSON.stringify(stripPhotos(next)) === JSON.stringify(stripPhotos(local))) { fetchMissingPhotos(next); return; }
  applyingRemote = true;
  store.replaceAll(next, { tombstone: false });
  applyingRemote = false;
  fetchMissingPhotos(next);
}

async function fetchMissingPhotos(data) {
  const owner=user;
  for (const m of data.meals) {
    if (user!==owner) return;
    if (!m.hasPhoto || m.photo || !user) continue;
    try {
      const snap = await photoDoc(m.id).get();
      const photo = snap.exists ? snap.data().data : null;
      if (user!==owner) return;
      if (!photo || !store.get().meals.some(y=>y.id===m.id && y.hasPhoto && !y.photo && y.updatedAt===m.updatedAt)) continue;
      uploadedPhotos.set(m.id, photo);
      applyingRemote = true;
      store.replaceAll({ ...store.getRaw(), meals: store.getRaw().meals.map((y) => (y.id === m.id && !y.photo ? { ...y, photo } : y)) }, { tombstone: false });
      applyingRemote = false;
    } catch { /* 相片讀不到時，保留其他資料 */ }
  }
}

// 即時收另一部裝置嘅改動。斷咗（例如手機瞓咗、網絡一閃）會自動重新連線，唔使重新整理。
function listen(u) {
  if (user !== u || !db) return;
  if (unsub) { unsub(); unsub = null; }
  clearTimeout(relistenTimer);
  const ref = mainDoc();
  unsub = ref.onSnapshot((s) => {
    relistenN = 0;
    if (user!==u || !s.exists || s.metadata.hasPendingWrites || s.metadata.fromCache) return;
    const body = s.data() || {};
    if (body.json === lastPushed) return;
    const remote = parseRemote(s);
    if (remote) {
      applyRemote(remote);
      acknowledge(remote);
      set({ status: 'cloud', message: '' });
      // 雲端少了本機較新的紀錄時，把合併結果寫回去
      if (JSON.stringify(stripPhotos(store.getRaw())) !== JSON.stringify(stripPhotos(remote))) push();
    }
  }, (e) => {
    if (user !== u) return;
    unsub = null;
    set({ status: 'error', message: e?.code === 'permission-denied' ? '雲端拒絕存取，請確認 Firestore 規則' : '暫時連不上雲端，稍後會自動再連' });
    if (e?.code === 'permission-denied') return;
    clearTimeout(relistenTimer);
    relistenTimer = setTimeout(() => { listen(u); push(true); }, RETRY_STEPS[Math.min(relistenN++, RETRY_STEPS.length - 1)]);
  });
}

function scheduleRetry() {
  clearTimeout(retryTimer);
  if (!user) return;
  retryTimer = setTimeout(() => push(true), RETRY_STEPS[Math.min(retryN++, RETRY_STEPS.length - 1)]);
}
function stopRetry() {
  clearTimeout(retryTimer); retryTimer = null; retryN = 0;
  clearTimeout(relistenTimer); relistenTimer = null; relistenN = 0;
}

// App 由背景返嚟、重新連線：即刻同雲端對一次（讀最新、合併、有需要先寫），監聽斷咗就重新連。
function resume() {
  if (!fb) { bootN = 0; boot(); return; }
  if (!user || !db) return;
  const now = Date.now();
  if (now - lastResume < 15000) return;
  lastResume = now;
  if (!unsub) listen(user);
  return push(true);
}

async function onUser(u) {
  if (u?.uid !== user?.uid) {
    acknowledged=new Map(); state.lastSync=null; lastPushed=''; uploadedPhotos.clear();
    try {
      const saved=u && JSON.parse(localStorage.getItem('ontime-sync-checkpoint:'+u.uid));
      if(saved) { acknowledged=new Map(saved[1]); state.lastSync=saved[0]; }
    } catch {}
  }
  user = u || null;
  stopRetry();
  if (unsub) { unsub(); unsub = null; }
  if (!user) {
    set({ status: 'signin', user: null });
    return;
  }
  set({ status: 'loading', user: { name: user.displayName || '', email: user.email || '' } });
  try {
    const ref = mainDoc();
    const snap = await ref.get();
    if (user!==u) return;
    if (snap.exists) {
      const remote = parseRemote(snap);
      if (remote) {
        // 第一次在這部裝置登入：雲端為準，再加入只存在本機的紀錄。
        applyRemote(remote);
      }
    }
    await push(true);
    if (user!==u) return;
    listen(u);
  } catch (e) {
    if (user !== u) return;
    set({ status: 'error', message: e?.code === 'permission-denied' ? '雲端拒絕存取，請確認 Firestore 規則' : '暫時連不上雲端，稍後會自動再試' });
    if (e?.code !== 'permission-denied') { clearTimeout(relistenTimer); relistenTimer = setTimeout(() => onUser(u), RETRY_STEPS[Math.min(relistenN++, RETRY_STEPS.length - 1)]); }
  }
}

async function uploadPhotos(data,owner) {
  for (const m of data.meals) {
    if (user!==owner) return;
    if (!m.photo) continue;
    if (uploadedPhotos.get(m.id) === m.photo) continue;
    try {
      await photoDoc(m.id).set({ data: m.photo, updatedAt: fb.firestore.FieldValue.serverTimestamp() });
      uploadedPhotos.set(m.id, m.photo);
    } catch { throw Error('photo-upload'); }
  }
}

async function push(force = false) {
  if (!user || !db) return;
  const owner=user;
  if (pushing) { pushAgain = true; return; }
  const data = store.getRaw();
  if (!force && JSON.stringify(stripPhotos(data)) === lastPushed) return;
  pushing = true;
  try {
    // 交易：先讀雲端最新版本，逐筆合併後才寫回，另一部裝置剛寫入的紀錄不會被蓋掉。
    const ref = mainDoc();
    let merged = data;
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (user!==owner) throw Error('account-changed');
      const remote = snap.exists ? parseRemote(snap) : null;
      merged = remote ? mergeData(store.getRaw(), remote) : store.purge(store.getRaw());
      const json = JSON.stringify(stripPhotos(merged));
      if (json.length > 950000) throw Object.assign(new Error('full'), { code: 'full' });
      lastPushed = json;
      if (snap.exists && (snap.data() || {}).json === json) return; // 雲端已經一樣，唔使寫
      tx.set(ref, { json, app: 'ONTIME', updatedAt: fb.firestore.FieldValue.serverTimestamp() });
    });
    if (user!==owner) return;
    if (JSON.stringify(stripPhotos(merged)) !== JSON.stringify(stripPhotos(store.getRaw()))) applyRemote(merged);
    await uploadPhotos(merged,owner);
    if (user!==owner) return;
    acknowledge(merged);
    clearTimeout(retryTimer); retryTimer = null; retryN = 0;
    set({ status: 'cloud', message: '' });

  } catch (e) {
    if (user!==owner) return;
    lastPushed = '';
    if (e?.code === 'full') { set({ status: 'full', message: '雲端空間不足：請匯出備份，再刪除舊紀錄' }); return; }
    set({ status: navigator.onLine ? 'error' : 'offline', message: navigator.onLine ? '同步失敗，稍後會自動再試' : '離線中，連線後會自動上傳' });
    if (e?.code !== 'permission-denied') scheduleRetry();
  } finally {
    pushing = false;
    if (pushAgain) { pushAgain = false; push(); }
  }
}

export async function signIn() {
  try {
    set({ status: 'loading' });
    syncWanted = true;
    clearTimeout(bootTimer);
    await ensureFirebase();
    localStorage.setItem(FLAG, '1');
    const provider = new fb.auth.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    try {
      await auth.signInWithPopup(provider);
    } catch (e) {
      if (['auth/popup-blocked', 'auth/cancelled-popup-request', 'auth/operation-not-supported-in-environment'].includes(e?.code)) {
        await auth.signInWithRedirect(provider);
      } else if (e?.code === 'auth/popup-closed-by-user') {
        set({ status: user ? 'cloud' : 'signin' });
      } else throw e;
    }
  } catch (e) {
    set({ status: 'error', message: e?.message === 'load' ? '連不上 Google 伺服器，請檢查網絡後再試' : e?.code === 'auth/unauthorized-domain' ? '這個網址還沒加入 Firebase 的授權網域' : '登入失敗，請再試' });
  }
}

// 同步狀態面板的「再試一次」：已登入就立即上傳一次；未登入就走登入流程。
export function retrySync() {
  if (user) { lastResume = 0; retryN = 0; relistenN = 0; return resume(); }
  return signIn();
}

export async function signOut() {
  try { await auth?.signOut(); } catch { /* 忽略 */ }
  try { localStorage.removeItem(FLAG); } catch { /* 忽略 */ }
  syncWanted = false;
  clearTimeout(bootTimer);
  lastPushed = '';
  stopRetry();
  set({ status: 'off', user: null });
}

export function initSync() {
  store.subscribe(() => {
    if (applyingRemote || !user) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => push(), 800);
  });
  window.addEventListener('online', () => {
    lastResume = 0;
    resume();
  });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') resume(); });
  window.addEventListener('pageshow', (e) => { if (e.persisted) resume(); });
  try { syncWanted = localStorage.getItem(FLAG) === '1'; } catch { /* 忽略 */ }
  boot();
}
