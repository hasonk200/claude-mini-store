// R11：雲端同步嘅真實流程（2026-12 健檢 T1、B3、B7、B8、B9）。
// 用記憶體入面嘅假 Firebase（登入、Firestore 文件、交易、即時監聽），唔會連網、唔會掂真帳戶。
// 執行：npm test
import './_tz.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';

// ---------- 假瀏覽器環境 ----------
const ls = new Map();
globalThis.localStorage = { getItem: (k) => (ls.has(k) ? ls.get(k) : null), setItem: (k, v) => ls.set(k, String(v)), removeItem: (k) => ls.delete(k) };
globalThis.window = globalThis;
globalThis.addEventListener = () => {};
globalThis.document = { addEventListener() {}, visibilityState: 'visible', querySelector: () => null, createElement: () => ({}), head: { appendChild() {} } };
Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true, writable: true });

// ---------- 假 Firebase ----------
const cloud = {
  docs: new Map(), // 路徑 → 文件內容
  watchers: new Map(), // 路徑 → [callback]
  failTx: 0, // 之後幾次交易當網絡失敗
  writes: 0,
  write(path, data) {
    this.docs.set(path, data);
    this.writes++;
    for (const cb of this.watchers.get(path) || []) setImmediate(() => cb(snap(path)));
  }
};
const snap = (path) => ({ exists: cloud.docs.has(path), data: () => cloud.docs.get(path), metadata: { hasPendingWrites: false, fromCache: false } });
function ref(path) {
  return {
    path,
    collection: (name) => ({ doc: (id) => ref(`${path}/${name}/${id}`) }),
    get: async () => snap(path),
    set: async (data) => cloud.write(path, data),
    delete: async () => { cloud.docs.delete(path); },
    onSnapshot(cb) {
      const list = cloud.watchers.get(path) || [];
      list.push(cb);
      cloud.watchers.set(path, list);
      setImmediate(() => cb(snap(path)));
      return () => cloud.watchers.set(path, (cloud.watchers.get(path) || []).filter((x) => x !== cb));
    }
  };
}
const firestore = {
  collection: (name) => ({ doc: (id) => ref(`${name}/${id}`) }),
  async runTransaction(fn) {
    if (cloud.failTx > 0) { cloud.failTx--; throw Object.assign(new Error('offline'), { code: 'unavailable' }); }
    const pending = [];
    await fn({ get: async (r) => snap(r.path), set: (r, data) => pending.push([r.path, data]) });
    for (const [p, d] of pending) cloud.write(p, d);
  }
};
let authCb = null;
let current = null;
let nextUser = null;
const auth = {
  setPersistence: async () => {},
  onAuthStateChanged(cb) { authCb = cb; setImmediate(() => cb(current)); },
  async signInWithPopup() { current = nextUser; await authCb(current); },
  async signOut() { current = null; await authCb(null); }
};
globalThis.firebase = {
  apps: [],
  initializeApp(cfg, name) { const app = { name, auth: () => auth, firestore: () => firestore }; this.apps.push(app); return app; },
  auth: { Auth: { Persistence: { LOCAL: 'local' } }, GoogleAuthProvider: class { setCustomParameters() {} } },
  firestore: { FieldValue: { serverTimestamp: () => 'server-time' } }
};

const store = await import('../js/store.js');
const sync = await import('../js/sync.js');
const { emptyData, replaceAll, update, get, getRaw, visible } = store;

const tick = () => new Promise((r) => setImmediate(r));
async function until(check, label, ms = 3000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (check()) return; await new Promise((r) => setTimeout(r, 10)); }
  assert.fail(`等唔到：${label}（狀態 ${JSON.stringify(sync.syncState().status)}）`);
}
const cloudData = (uid) => {
  const d = cloud.docs.get(`users/${uid}/apps/ontime`);
  return d ? JSON.parse(d.json) : null;
};
const seen = (full, k = 'meals') => visible(full)[k].map((x) => x.id).sort();
const U1 = { uid: 'u1', displayName: '我', email: 'me@example.test' };
const U2 = { uid: 'u2', displayName: '另一個', email: 'other@example.test' };
const NOW = Date.now();

sync.initSync();

test('登入：雲端同本機逐筆合併，兩邊最後都齊晒', async () => {
  replaceAll({ ...emptyData(), meals: [{ id: 'local', start: NOW, name: '本機', updatedAt: NOW }] }, { tombstone: false });
  cloud.docs.set('users/u1/apps/ontime', { json: JSON.stringify({ ...emptyData(), meals: [{ id: 'cloud', start: NOW, name: '雲端', updatedAt: NOW }] }) });
  nextUser = U1;
  await sync.signIn();
  await until(() => sync.syncState().status === 'cloud', '登入後同步完成');
  assert.deepEqual(seen(getRaw()), ['cloud', 'local']);
  assert.deepEqual(seen(cloudData('u1')), ['cloud', 'local']);
  assert.equal(ls.get('ontime-sync-owner'), 'u1', '記低呢部裝置嘅紀錄屬於 u1');
  assert.ok(sync.syncState().usage > 0 && sync.syncState().usage < 0.01, '有計雲端用量');
});

test('另一部裝置改咗雲端：即時收到，同本機合併', async () => {
  const other = cloudData('u1');
  other.meals.push({ id: 'phone', start: NOW, name: '手機加嘅', updatedAt: NOW + 10 });
  cloud.write('users/u1/apps/ontime', { json: JSON.stringify(other) });
  await until(() => get().meals.some((m) => m.id === 'phone'), '收到手機加嘅一餐');
});

test('多倫多跨年夜班到香港再同步，保留手動班日、秒數及收入', async () => {
  const { workdayOfSession, sessionWorkMs } = await import('../js/logic.js');
  const tz = process.env.TZ;
  const start = Date.parse('2026-12-31T23:45:30-05:00');
  const id = 'travel';
  const remote = () => cloudData('u1').sessions.find(s => s.id === id);
  try {
    update(d => d.sessions.push({ id, start, end:start+7200000, breaks:[],
      workdayManual:true, workdayDate:'2026-12-31', payMode:'perOrder', income:42, orders:3 }));
    await sync.retrySync();
    await until(() => remote()?.start === start, '多倫多上傳夜班');
    process.env.TZ = 'Asia/Hong_Kong';
    const other = cloudData('u1');
    const row = other.sessions.find(s => s.id === id);
    row.updatedAt++;
    row.note = '跨年夜班';
    cloud.write('users/u1/apps/ontime', { json: JSON.stringify(other) });
    const local = () => get().sessions.find(s => s.id === id);
    await until(() => local()?.note === row.note, '香港接收修改');
    assert.equal(new Date(local().start).getDate(), 1);
    assert.equal(workdayOfSession(local(), get()), '2026-12-31');
    assert.equal(sessionWorkMs(local(), start+7200000), 7200000);
    assert.equal(local().income, 42);
    update(d => { d.sessions.find(s => s.id === id).orders = 4; });
    await sync.retrySync();
    await until(() => remote()?.orders === 4, '香港回傳單數');
    assert.equal(remote().start, start);
    assert.equal(remote().workdayDate, '2026-12-31');
  } finally {
    process.env.TZ = tz;
    update(d => { d.sessions = d.sessions.filter(s => s.id !== id); });
    await sync.retrySync();
  }
});

test('B7 刪咗有相片嘅餐：雲端相片文件都會刪走；移除相片都一樣', async () => {
  update((d) => {
    d.meals.push({ id: 'p1', start: NOW, name: '有相', photo: 'data:image/jpeg;base64,AAAA' });
    d.meals.push({ id: 'p2', start: NOW, name: '有相二', photo: 'data:image/jpeg;base64,BBBB' });
  });
  await sync.retrySync();
  await until(() => cloud.docs.has('users/u1/apps/ontime-photo-p1') && cloud.docs.has('users/u1/apps/ontime-photo-p2'), '相片上傳咗');
  assert.equal(cloudData('u1').meals.find((m) => m.id === 'p1').hasPhoto, true);
  assert.equal(cloudData('u1').meals.find((m) => m.id === 'p1').photo, null, '主文件唔放相片');
  update((d) => {
    d.meals = d.meals.filter((m) => m.id !== 'p1');
    const p2 = d.meals.find((m) => m.id === 'p2');
    p2.photo = null; p2.hasPhoto = false;
  });
  await sync.retrySync();
  await until(() => !cloud.docs.has('users/u1/apps/ontime-photo-p1'), '刪餐之後相片文件冇咗');
  await until(() => !cloud.docs.has('users/u1/apps/ontime-photo-p2'), '移除相片之後相片文件冇咗');
  assert.ok(cloudData('u1').meals.find((m) => m.id === 'p1').deletedAt, '雲端留低刪除標記');
});

test('B3 刪除標記只留編號同時間，35 日後舊裝置合併都唔會復活', () => {
  const t0 = NOW - 35 * 86400000;
  replaceAll({ ...emptyData(), meals: [{ id: 'old', start: t0, name: '舊餐', note: '好長嘅備註', updatedAt: t0 - 1 }] }, { tombstone: false });
  const staleDevice = structuredClone(getRaw()); // 一部好耐冇開嘅電腦
  update((d) => { d.meals = d.meals.filter((m) => m.id !== 'old'); });
  const tomb = getRaw().meals.find((m) => m.id === 'old');
  assert.deepEqual(Object.keys(tomb).sort(), ['deletedAt', 'id', 'updatedAt'], '標記唔再帶住成筆內容');
  // 雲端經過 35 日：舊規則（30 日）會清走標記，而家保留一年。
  const cloudLater = store.purge(structuredClone(getRaw()), tomb.deletedAt + 35 * 86400000);
  assert.ok(cloudLater.meals.some((m) => m.id === 'old'), '35 日後標記仲喺度');
  assert.deepEqual(seen(sync.mergeData(staleDevice, cloudLater)).filter((id) => id === 'old'), [], '舊裝置合併後都係刪除咗');
  assert.equal(store.purge(cloudLater, tomb.deletedAt + 366 * 86400000).meals.some((m) => m.id === 'old'), false, '一年之後先清走');
});

test('B3 舊版留低、帶住成筆內容嘅刪除標記：合併時縮細，時間戳不變', () => {
  const fat = { id: 'f', start: 1, name: '舊版標記', note: 'x'.repeat(500), deletedAt: NOW - 1000, updatedAt: NOW - 1000 };
  const out = store.purge({ ...emptyData(), meals: [fat] }, NOW);
  assert.deepEqual(out.meals[0], { id: 'f', deletedAt: NOW - 1000, updatedAt: NOW - 1000 });
});

test('T1 上傳失敗：狀態變「同步失敗」，自動再試成功後變返「已同步」', async (t) => {
  await until(() => sync.syncState().status === 'cloud' && sync.syncState().pending === 0, '之前嘅同步做完');
  // 上一次上傳寫雲端時排咗即時監聽回音（setImmediate）。先等佢哋行完，
  // 唔係回音會喺下面「上傳失敗」之後先到，當咗係雲端新資料，令狀態即刻變返「已同步」（全套一齊跑時間中出現）。
  for (let i = 0; i < 10; i++) await tick();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  cloud.failTx = 1;
  update((d) => { d.rests.push({ id: 'retry-me', start: NOW, end: NOW + 60000, note: '' }); });
  const p = sync.retrySync();
  await p;
  for (let i = 0; i < 20; i++) await tick();
  assert.equal(sync.syncState().status, 'error');
  assert.equal(cloudData('u1').rests.some((r) => r.id === 'retry-me'), false);
  t.mock.timers.tick(5000); // 第一次再試：5 秒後
  for (let i = 0; i < 50 && sync.syncState().status !== 'cloud'; i++) await tick();
  t.mock.timers.reset();
  assert.equal(sync.syncState().status, 'cloud');
  assert.equal(cloudData('u1').rests.some((r) => r.id === 'retry-me'), true, '再試之後上咗雲端');
});

test('B9 雲端上限按 bytes 計：中文多嘅資料，字數未到但 bytes 超過就停，唔會寫壞', async () => {
  await until(() => sync.syncState().status === 'cloud', '之前嘅同步做完');
  const before = cloud.docs.get('users/u1/apps/ontime').json;
  update((d) => { d.meals.push({ id: 'huge', start: NOW, name: '長備註', note: '飯'.repeat(340000) }); }); // 34 萬字 ≈ 1.02 MB
  await sync.retrySync();
  await until(() => sync.syncState().status === 'full', '狀態變雲端已滿');
  assert.equal(cloud.docs.get('users/u1/apps/ontime').json, before, '雲端主文件冇被改');
  assert.ok(sync.syncState().usage > 1);
  update((d) => { d.meals = d.meals.filter((m) => m.id !== 'huge'); });
  await sync.retrySync();
  await until(() => sync.syncState().status === 'cloud', '刪走之後恢復同步');
});

test('B8 換帳戶：本機紀錄屬於另一個帳戶，先問；揀「取消」就登出、乜都唔寫', async () => {
  await sync.signOut();
  assert.equal(sync.syncState().status, 'off');
  const asked = [];
  sync.onAccountSwitch(async (u) => { asked.push(u.email); return 'cancel'; });
  const writes = cloud.writes;
  nextUser = U2;
  await sync.signIn();
  await until(() => asked.length === 1, '有問用家');
  await until(() => sync.syncState().status === 'off', '取消後登出');
  assert.deepEqual(asked, ['other@example.test']);
  assert.equal(cloud.docs.has('users/u2/apps/ontime'), false, '冇將 u1 嘅紀錄寫入 u2');
  assert.equal(cloud.writes, writes);
  assert.equal(ls.get('ontime-sync-owner'), 'u1');
});

test('B8 換帳戶揀「只用雲端資料」：未能先備份本機（呢度冇 IndexedDB）就唔換、登出，本機紀錄原封不動', async () => {
  const mine = seen(getRaw());
  sync.onAccountSwitch(async () => 'cloud');
  cloud.docs.set('users/u2/apps/ontime', { json: JSON.stringify({ ...emptyData(), meals: [{ id: 'u2meal', start: NOW, name: 'u2 嘅', updatedAt: NOW }] }) });
  nextUser = U2;
  await sync.signIn();
  await until(() => sync.syncState().status === 'error', '話俾用家知未能備份');
  assert.match(sync.syncState().message, /未能先備份/);
  assert.deepEqual(seen(getRaw()), mine, '本機紀錄冇變');
  assert.deepEqual(seen(cloudData('u2')), ['u2meal'], 'u2 雲端冇被寫入');
});

test('B8 換帳戶揀「合併」：照舊合併，並記低新擁有者', async () => {
  await sync.signOut();
  sync.onAccountSwitch(async () => 'merge');
  nextUser = U2;
  await sync.signIn();
  await until(() => sync.syncState().status === 'cloud', '合併完成');
  assert.ok(seen(cloudData('u2')).includes('u2meal'));
  assert.ok(seen(cloudData('u2')).includes('local'));
  assert.equal(ls.get('ontime-sync-owner'), 'u2');
  await sync.signOut();
});

test('換帳戶未確認前，本機修改和手動重試都不會寫入新帳戶', async () => {
  const original = cloudData('u1');
  const count = cloud.writes;
  let decide;
  sync.onAccountSwitch(() => new Promise(resolve => { decide = resolve; }));
  nextUser = U1;
  const pending = sync.signIn();
  await until(() => !!decide, '等候用家確認');
  update(d => { d.meals.push({ id: 'hold', name: '未同步', start: NOW }); });
  await sync.retrySync();
  assert.equal(cloud.writes, count);
  assert.deepEqual(cloudData('u1'), original);
  decide('cancel');
  await pending;
  assert.equal(ls.get('ontime-sync-owner'), 'u2');
  assert.equal(sync.syncState().status, 'off');
});

test('現有雲端文件讀不到時暫停，不能當作空白並覆蓋，修好後能重試', async () => {
  const path = 'users/u2/apps/ontime';
  const original = cloud.docs.get(path);
  const writes = cloud.writes;
  nextUser = U2;
  cloud.docs.set(path, { json: JSON.stringify({ ...emptyData(), meals: 'bad' }) });
  await sync.signIn();
  assert.equal(sync.syncState().status, 'error');
  assert.match(sync.syncState().message, /暫停同步/);
  await sync.retrySync();
  assert.equal(cloud.writes, writes);
  cloud.docs.set(path, original);
  await sync.retrySync();
  await until(() => sync.syncState().status === 'cloud', '修復後重試同步');
  assert.ok(seen(cloudData('u2')).includes('hold'));
  await sync.signOut();
});
