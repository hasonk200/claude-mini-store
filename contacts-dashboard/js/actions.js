// 使用者動作：全部經 store.mutate，所以每一步都可以「復原」。
import { store, mutate, undo as storeUndo } from './store.js';
import { uid, live, cleanContact, cleanLog, ensureGroups, normalizeData, GROUP_LIMIT, emptyData } from './model.js';
import { addDays, startOfDay, mergeContact } from './logic.js';
import { makeDemo } from './demo.js';

const find = (list, id) => list.find((x) => x.id === id);
export const getContact = (id) => { const c = find(store.data.contacts, id); return c && !c.deletedAt ? c : null; };

export function saveContact(input, photo) {
  const isNew = !input.id || !getContact(input.id);
  const id = isNew ? uid('c') : input.id;
  return mutate(isNew ? `加入 ${input.name}` : `修改 ${input.name}`, (d, ctx) => {
    const old = find(d.contacts, id);
    const next = cleanContact({ ...(old || {}), ...input, id, createdAt: old?.createdAt || ctx.now, updatedAt: ctx.now }, ctx.now);
    if (!next) return false;
    if (photo !== undefined) { ctx.setPhoto(id, photo); next.photo = !!photo; }
    if (old) Object.assign(old, next); else d.contacts.push(next);
    return id;
  });
}

export function deleteContact(id) {
  const c = getContact(id);
  if (!c) return false;
  return mutate(`刪除 ${c.name}`, (d, ctx) => {
    const x = find(d.contacts, id);
    x.deletedAt = ctx.now; x.updatedAt = ctx.now;
    for (const l of d.logs) if (l.cid === id && !l.deletedAt) { l.deletedAt = ctx.now; l.updatedAt = ctx.now; }
  });
}

export function toggleFav(id) {
  const c = getContact(id);
  if (!c) return false;
  return mutate(c.fav ? `取消星號 ${c.name}` : `加星號 ${c.name}`, (d, ctx) => {
    const x = find(d.contacts, id);
    x.fav = !x.fav; x.updatedAt = ctx.now;
  });
}

export function setCadence(id, days) {
  const c = getContact(id);
  if (!c) return false;
  return mutate(`改 ${c.name} 嘅提醒`, (d, ctx) => {
    const x = find(d.contacts, id);
    x.cadence = days; x.snoozeUntil = 0; x.updatedAt = ctx.now;
  });
}

export function addLog({ cid, type, at, note }) {
  const c = getContact(cid);
  if (!c) return false;
  return mutate(`記低同 ${c.name} 聯絡`, (d, ctx) => {
    const l = cleanLog({ id: uid('l'), cid, type, at, note, createdAt: ctx.now, updatedAt: ctx.now }, ctx.now);
    if (!l) return false;
    d.logs.push(l);
    const x = find(d.contacts, cid);
    if (x.snoozeUntil) { x.snoozeUntil = 0; x.updatedAt = ctx.now; }
    return l.id;
  });
}

export function updateLog(id, patch) {
  return mutate('修改紀錄', (d, ctx) => {
    const l = find(d.logs, id);
    if (!l || l.deletedAt) return false;
    const next = cleanLog({ ...l, ...patch, updatedAt: ctx.now }, ctx.now);
    if (!next) return false;
    Object.assign(l, next);
  });
}

export function deleteLog(id) {
  return mutate('刪除紀錄', (d, ctx) => {
    const l = find(d.logs, id);
    if (!l || l.deletedAt) return false;
    l.deletedAt = ctx.now; l.updatedAt = ctx.now;
  });
}

export function snooze(id, days) {
  const c = getContact(id);
  if (!c) return false;
  return mutate(`${c.name} 遲啲先提`, (d, ctx) => {
    const x = find(d.contacts, id);
    x.snoozeUntil = +addDays(startOfDay(ctx.now), days); x.updatedAt = ctx.now;
  });
}
export function unsnooze(id) {
  const c = getContact(id);
  if (!c) return false;
  return mutate(`恢復提醒 ${c.name}`, (d, ctx) => {
    const x = find(d.contacts, id);
    x.snoozeUntil = 0; x.updatedAt = ctx.now;
  });
}

// ---------- 群組 ----------
export function addGroup(name) {
  const n = String(name || '').trim().slice(0, 40);
  if (!n) return false;
  if (live(store.data.groups).length >= GROUP_LIMIT) return false;
  return mutate(`新增群組 ${n}`, (d, ctx) => ensureGroups(d, [n], ctx.now)[0] || false);
}
export function renameGroup(id, name) {
  const n = String(name || '').trim().slice(0, 40);
  if (!n) return false;
  return mutate(`群組改名做 ${n}`, (d, ctx) => {
    const g = find(d.groups, id);
    if (!g) return false;
    g.name = n; g.updatedAt = ctx.now;
  });
}
export function recolorGroup(id, color) {
  return mutate('改群組顏色', (d, ctx) => {
    const g = find(d.groups, id);
    const other = live(d.groups).find((x) => x.color === color && x.id !== id);
    if (!g) return false;
    if (other) { other.color = g.color; other.updatedAt = ctx.now; }
    g.color = color; g.updatedAt = ctx.now;
  });
}
export function deleteGroup(id) {
  const g = find(store.data.groups, id);
  if (!g) return false;
  return mutate(`刪除群組 ${g.name}`, (d, ctx) => {
    const x = find(d.groups, id);
    x.deletedAt = ctx.now; x.updatedAt = ctx.now;
    for (const c of d.contacts) if (c.groups.includes(id)) { c.groups = c.groups.filter((y) => y !== id); c.updatedAt = ctx.now; }
  });
}

// ---------- 示範資料 ----------
export const hasDemo = () => store.data.contacts.some((c) => c.demo && !c.deletedAt);
export function clearDemo() {
  return mutate('清走示範資料', (d) => {
    d.contacts = d.contacts.filter((c) => !c.demo);
    d.logs = d.logs.filter((l) => !l.demo);
    d.meta.demoCleared = true;
  });
}
export function loadDemo() {
  return mutate('載入示範資料', (d, ctx) => {
    const demo = makeDemo(ctx.now);
    const ids = new Set(demo.contacts.map((c) => c.id));
    d.contacts = d.contacts.filter((c) => !ids.has(c.id)).concat(demo.contacts);
    d.logs = d.logs.filter((l) => !l.demo).concat(demo.logs);
    for (const g of emptyData(ctx.now).groups) if (!find(d.groups, g.id) && live(d.groups).length < GROUP_LIMIT) d.groups.push(g);
    for (const g of d.groups) if (g.deletedAt && ['g_family', 'g_friends', 'g_school', 'g_work', 'g_life'].includes(g.id)) { delete g.deletedAt; g.updatedAt = ctx.now; }
    d.meta.demoCleared = false;
  });
}
export function clearAll() {
  return mutate('清除全部資料', (d, ctx) => {
    for (const c of d.contacts) ctx.setPhoto(c.id, null);
    const fresh = emptyData(ctx.now);
    d.contacts = []; d.logs = []; d.groups = fresh.groups;
    d.meta = { ...d.meta, demoCleared: true };
  });
}

// ---------- 匯入 ----------
// rows：已經過 cleanContact 前嘅資料（有 groupNames、photoData、lastAt）。plan 由 logic.planImport 計好。
export function applyImport(plan, label) {
  return mutate(label, (d, ctx) => {
    let added = 0, updated = 0;
    for (const inc of plan.add) {
      const id = uid('c');
      const groups = ensureGroups(d, inc.groupNames || [], ctx.now);
      const c = cleanContact({ ...inc, id, groups, photo: false, createdAt: ctx.now, updatedAt: ctx.now }, ctx.now);
      if (!c) continue;
      if (inc.photoData) { ctx.setPhoto(id, inc.photoData); c.photo = true; }
      d.contacts.push(c);
      if (inc.lastAt) d.logs.push({ id: uid('l'), cid: id, type: 'other', at: inc.lastAt, note: '匯入時嘅「上次聯絡」', createdAt: ctx.now, updatedAt: ctx.now });
      added++;
    }
    for (const { base, next, incs = [] } of plan.update) {
      const x = find(d.contacts, base.id);
      if (!x) continue;
      const groups = ensureGroups(d, incs.flatMap((i) => i.groupNames || []), ctx.now);
      const merged = cleanContact({ ...next, groups: [...new Set([...(x.groups || []), ...groups])], updatedAt: ctx.now }, ctx.now);
      if (!merged) continue;
      const photo = incs.find((i) => i.photoData)?.photoData;
      if (photo && !x.photo) { ctx.setPhoto(x.id, photo); merged.photo = true; }
      if (incs.some((i) => i.fav)) merged.fav = true;
      Object.assign(x, merged);
      updated++;
    }
    return { added, updated };
  });
}

// 完整備份還原：全部取代（可以復原）。
export function restoreBackup(json) {
  const data = normalizeData(json.data, Date.now());
  const photos = json.photos && typeof json.photos === 'object' ? json.photos : {};
  return mutate('還原備份', (d, ctx) => {
    for (const c of d.contacts) ctx.setPhoto(c.id, null);
    Object.assign(d, data);
    for (const c of d.contacts) {
      const p = photos[c.id];
      if (typeof p === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(p)) { ctx.setPhoto(c.id, p); c.photo = true; } else c.photo = false;
    }
    return { contacts: live(d.contacts).length, logs: live(d.logs).length };
  });
}

// 合併重複：留低 keep，其他人嘅資料補入去，紀錄搬過嚟，然後刪走其他人。
export function mergeInto(keepId, otherIds) {
  const keep = getContact(keepId);
  if (!keep) return false;
  return mutate(`合併到 ${keep.name}`, (d, ctx) => {
    let x = find(d.contacts, keepId);
    for (const oid of otherIds) {
      const o = find(d.contacts, oid);
      if (!o || o.deletedAt || oid === keepId) continue;
      x = Object.assign(x, mergeContact(x, o).contact);
      if (o.fav) x.fav = true;
      if (o.photo && !x.photo && store.photos.get(oid)) { ctx.setPhoto(keepId, store.photos.get(oid)); x.photo = true; }
      for (const l of d.logs) if (l.cid === oid && !l.deletedAt) { l.cid = keepId; l.updatedAt = ctx.now; }
      o.deletedAt = ctx.now; o.updatedAt = ctx.now;
    }
    x.updatedAt = ctx.now;
  });
}

export function undo() { return storeUndo(); }
