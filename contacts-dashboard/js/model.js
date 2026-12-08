// 資料格式：聯絡人、聯絡紀錄、群組、設定。
// 每筆紀錄都有 updatedAt；刪除只係加 deletedAt（方便復原同埋之後同步），180 日後先真正清走。
import { cleanBirthday, norm } from './logic.js';

export const APP = 'contacts-dashboard';
export const DATA_VERSION = 1;
export const GROUP_LIMIT = 8;
export const KEEP_TOMBSTONES = 180 * 86400000;
export const LOG_TYPES = ['call', 'msg', 'meet', 'email', 'other'];
export const PHONE_LABELS = ['手提', '住宅', '公司', 'WhatsApp', '傳真', '其他'];
export const EMAIL_LABELS = ['個人', '公司', '其他'];

export function uid(prefix) {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

const str = (v, max = 200) => (v == null ? '' : String(v)).replace(/\u0000/g, '').trim().slice(0, max);
const num = (v, d = 0) => (Number.isFinite(+v) ? +v : d);

export function defaultGroups(now = Date.now()) {
  return [
    ['g_family', '家人'],
    ['g_friends', '朋友'],
    ['g_school', '舊同學'],
    ['g_work', '同事'],
    ['g_life', '生活服務'],
  ].map(([id, name], i) => ({ id, name, color: i, createdAt: now, updatedAt: now }));
}

export function defaultSettings() {
  return { theme: 'auto', layout: 'auto', sort: 'name', updatedAt: 0 };
}

export function emptyData(now = Date.now()) {
  return { v: DATA_VERSION, contacts: [], logs: [], groups: defaultGroups(now), settings: defaultSettings(), meta: { createdAt: now } };
}

function cleanList(list, labels, max) {
  if (!Array.isArray(list)) return [];
  return list
    .map((x) => (typeof x === 'string' ? { label: '', value: x } : x))
    .filter((x) => x && str(x.value))
    .slice(0, max)
    .map((x) => ({ label: str(x.label, 20) || labels[0], value: str(x.value, 120) }));
}

export function cleanContact(raw, now = Date.now()) {
  if (!raw || typeof raw !== 'object') return null;
  const name = str(raw.name, 120);
  if (!name || !str(raw.id, 80)) return null;
  const c = {
    id: str(raw.id, 80),
    name,
    nick: str(raw.nick, 60),
    org: str(raw.org, 120),
    title: str(raw.title, 120),
    phones: cleanList(raw.phones, PHONE_LABELS, 12),
    emails: cleanList(raw.emails, EMAIL_LABELS, 12),
    address: str(raw.address, 400),
    bday: cleanBirthday(raw.bday, now),
    groups: Array.isArray(raw.groups) ? [...new Set(raw.groups.map((g) => str(g, 80)).filter(Boolean))].slice(0, 16) : [],
    fav: !!raw.fav,
    cadence: Math.max(0, Math.min(3650, Math.round(num(raw.cadence)))),
    snoozeUntil: num(raw.snoozeUntil) || 0,
    notes: str(raw.notes, 4000),
    photo: !!raw.photo,
    createdAt: num(raw.createdAt, now) || now,
    updatedAt: num(raw.updatedAt, now) || now,
  };
  if (raw.demo) c.demo = true;
  if (raw.deletedAt) c.deletedAt = num(raw.deletedAt);
  return c;
}

export function cleanLog(raw, now = Date.now()) {
  if (!raw || typeof raw !== 'object' || !str(raw.id, 80) || !str(raw.cid, 80)) return null;
  const at = num(raw.at);
  if (!at) return null;
  const l = {
    id: str(raw.id, 80),
    cid: str(raw.cid, 80),
    type: LOG_TYPES.includes(raw.type) ? raw.type : 'other',
    at,
    note: str(raw.note, 1000),
    createdAt: num(raw.createdAt, now) || now,
    updatedAt: num(raw.updatedAt, now) || now,
  };
  if (raw.demo) l.demo = true;
  if (raw.deletedAt) l.deletedAt = num(raw.deletedAt);
  return l;
}

export function cleanGroup(raw, now = Date.now()) {
  if (!raw || !str(raw.id, 80) || !str(raw.name, 40)) return null;
  const g = {
    id: str(raw.id, 80),
    name: str(raw.name, 40),
    color: Math.max(0, Math.min(GROUP_LIMIT - 1, Math.round(num(raw.color)))),
    createdAt: num(raw.createdAt, now) || now,
    updatedAt: num(raw.updatedAt, now) || now,
  };
  if (raw.deletedAt) g.deletedAt = num(raw.deletedAt);
  return g;
}

// 讀取或者匯入時用：唔啱格式嘅紀錄跳過，缺少嘅設定補返預設。
export function normalizeData(raw, now = Date.now()) {
  if (!raw || typeof raw !== 'object') return emptyData(now);
  const uniq = (list, clean) => {
    const m = new Map();
    for (const x of Array.isArray(list) ? list : []) {
      const y = clean(x, now);
      if (y && (!m.has(y.id) || y.updatedAt >= m.get(y.id).updatedAt)) m.set(y.id, y);
    }
    return [...m.values()];
  };
  const groups = Array.isArray(raw.groups) ? uniq(raw.groups, cleanGroup) : defaultGroups(now);
  const s = { ...defaultSettings(), ...(raw.settings && typeof raw.settings === 'object' ? raw.settings : {}) };
  const settings = {
    theme: ['auto', 'light', 'dark'].includes(s.theme) ? s.theme : 'auto',
    layout: ['auto', 'desktop', 'phone'].includes(s.layout) ? s.layout : 'auto',
    sort: ['name', 'recent', 'stale', 'added'].includes(s.sort) ? s.sort : 'name',
    updatedAt: num(s.updatedAt),
  };
  return {
    v: DATA_VERSION,
    contacts: uniq(raw.contacts, cleanContact),
    logs: uniq(raw.logs, cleanLog),
    groups,
    settings,
    meta: { createdAt: num(raw.meta?.createdAt, now) || now, demoCleared: !!raw.meta?.demoCleared },
  };
}

export const live = (list) => list.filter((x) => !x.deletedAt);

// 刪除標記保留 180 日；之後連埋屬於已刪除聯絡人嘅紀錄一齊清走。
export function purge(data, now = Date.now()) {
  const old = (x) => x.deletedAt && now - x.deletedAt > KEEP_TOMBSTONES;
  const gone = new Set(data.contacts.filter(old).map((c) => c.id));
  return {
    ...data,
    contacts: data.contacts.filter((c) => !old(c)),
    logs: data.logs.filter((l) => !old(l) && !gone.has(l.cid)),
    groups: data.groups.filter((g) => !old(g)),
  };
}

// 新增或者搵返同名群組（匯入 vCard 嘅 CATEGORIES 用）。超過 8 個群組就唔再開新。
export function ensureGroups(data, names, now = Date.now()) {
  const ids = [];
  for (const raw of names) {
    const name = str(raw, 40);
    if (!name) continue;
    const alive = live(data.groups);
    let g = alive.find((x) => norm(x.name) === norm(name));
    if (!g && alive.length < GROUP_LIMIT) {
      const used = new Set(alive.map((x) => x.color));
      const color = [...Array(GROUP_LIMIT).keys()].find((i) => !used.has(i)) ?? 0;
      g = { id: uid('g'), name, color, createdAt: now, updatedAt: now };
      data.groups.push(g);
    }
    if (g && !ids.includes(g.id)) ids.push(g.id);
  }
  return ids;
}
