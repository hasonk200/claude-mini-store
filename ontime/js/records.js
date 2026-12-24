// Canonical pure record model. No IndexedDB, BroadcastChannel, timers or mutable application data.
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
