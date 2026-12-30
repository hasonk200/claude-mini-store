import { checkBackup, decodeCSV } from './backup.js';
export { checkBackup };
// 使用者動作：每個函式只改它負責的那一筆資料。
import { update, get, getRaw, uid, replaceAll, emptyData, mergeRecords, RECORD_KEYS, keyOf } from './store.js';
import { mergeData } from './sync.js';
import { isLegacyBackup, convertLegacy } from './legacy.js';
import { MIN, HOUR, dateKey, at, addDays, fmtTime, fromInputs } from './time.js';
import { sessionEndAt, sessionWorkMs, splitWorkByDay, jobOf, journeyOfSession, paySplit, PAY_PLATFORMS } from './logic.js';
import { createRecordActions } from './record-actions.js';

// Only the UI owns click debouncing and browser persistence. Server calls use a new action set per revision.
export const {
  tripJobId, tripPayMode, recordStep, toggleBreak, toggleRest,
  findWorkdayTargets, createShift, setStepTime, setVerified, refTimeProblem,
  checkRefTime, setRefTime, setExpectedEnd, startSleep, wakeUp,
  addSleepPlan, checkSleepPair, saveSleepPair, saveSleepPlan, sleepPlanClashes, setSleepWorkday,
  resetSleepWorkdays, deleteSleep, addRest, deleteRest, saveMeal,
  quickMeal, moveMeal, quickWake, confirmMeal, deleteMeal,
  saveJob, deleteJob, saveTemplate, deleteTemplate, shiftFromTemplate,
  applyTemplate, markDaysOff, deleteShift, toggleDayOff, setSessionIncome, deleteSession,
  deleteRef, saveTrip, writeTrip, saveSleepBatch, deleteTrip,
  saveSettings,
} = createRecordActions({ get, update, uid, recentSteps: new Map() });

// ---------- 匯入與匯出 ----------
export function exportJSON() {
  return JSON.stringify({ app: 'ONTIME', exportedAt: new Date().toISOString(), data: getRaw() }, null, 2);
}

export function parseBackup(text) {
  const input = String(text).replace(/^\uFEFF/, '');
  const obj = input.startsWith('OnTime CSV') ? decodeCSV(input) : JSON.parse(input);
  if (isLegacyBackup(obj)) return checkBackup(convertLegacy(obj));
  const raw = obj && obj.app === 'ONTIME' && obj.data ? obj.data : obj;
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.sessions) || !Array.isArray(raw.sleeps)) {
    throw new Error('這不是 ONTIME 的備份檔');
  }
  return checkBackup(raw);
}

// Use the same winner (including ties) as sync. A skipped merge must leave undo and recovery intact.
export function previewMerge(incoming, local = getRaw()) {
  const { out, took } = mergeRecords(local, incoming);
  let skipped = 0, removed = 0;
  for (const k of RECORD_KEYS) {
    const winners = new Map(out[k].map(x => [keyOf(x), x]));
    for (const x of incoming[k]) if (!x.deletedAt && winners.get(keyOf(x))?.deletedAt) skipped++;
    for (const x of local[k]) if (!x.deletedAt && winners.get(keyOf(x))?.deletedAt) removed++;
  }
  return { changed: took > 0, skipped, removed };
}

export function importJSON(text, mode = 'replace') {
  return importBackup(parseBackup(text), mode);
}

export function importBackup(incoming, mode) {
  if (mode === 'replace') {
    // A fresh install has no local history to retire or re-stamp.
    const raw = getRaw();
    const empty = emptyData();
    const fresh = Object.keys(empty).every(k => JSON.stringify(raw[k]) === JSON.stringify(empty[k]));
    replaceAll(incoming, { tombstone: !fresh, undoable: true });
    return;
  }
  // 合併：逐筆比較，較新的版本勝出；只在一邊有的紀錄都保留。
  if (!previewMerge(incoming).changed) return;
  replaceAll(mergeData(getRaw(), incoming), { undoable: true });
}

const csvCell = (v) => {
  let s = v == null ? '' : String(v);
  // 試算表只應視工作名、備註等為文字；數值欄仍可直接計算。
  if (typeof v === 'string' && /^\s*[=+@-]/.test(s)) s = "'" + s;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function exportCSV(now = Date.now(), sessions = get().sessions) {
  const d = get();
  const rows = [['上班日', '工作', '上班', '下班', '工時(小時)', '各日曆日工時', '休息(分鐘)', '去程(分鐘)', '回程(分鐘)', '計算方式', '時薪', '計薪', '實收', '訂單數', '備註', '去程交通', '去程上車處', '回程交通', '回程上車處', ...PAY_PLATFORMS.flatMap(([, name]) => [`${name} 實收`, `${name} 訂單數`])]];
  for (const s of [...sessions].sort((a, b) => a.start - b.start)) {
    const job = jobOf(d, s.jobId);
    const j = journeyOfSession(d, s);
    const work = sessionWorkMs(s, now);
    const split = Object.entries(splitWorkByDay(s, now)).map(([k, v]) => `${k} ${(v / HOUR).toFixed(2)}`).join('; ');
    const brk = Math.max(0, sessionEndAt(s, now) - s.start - work);
    const go = j && j.out != null ? ((j.arrive ?? s.start) - j.out) / MIN : '';
    const back = j && j.home != null ? (j.home - (j.leave ?? s.end ?? j.home)) / MIN : '';
    const bySite = s.payMode === 'perOrder' ? paySplit(s) : null;
    const pay = !s.endPending && s.payMode === 'hourly' && s.rate != null ? ((work / HOUR) * s.rate).toFixed(2) : '';
    rows.push([
      dateKey(s.start), job?.name ?? '', `${dateKey(s.start)} ${fmtTime(s.start)}`, s.end ? `${dateKey(s.end)} ${fmtTime(s.end)}` : s.endPending ? '待補收工' : '進行中',
      s.endPending ? '' : (work / HOUR).toFixed(2), split, s.endPending ? '' : Math.round(brk / MIN), go === '' ? '' : Math.round(go), back === '' ? '' : Math.round(back),
      { hourly: '時薪', perOrder: '按單', none: '不計薪' }[s.payMode] ?? '', s.rate ?? '', pay,
      s.payMode === 'perOrder' ? (s.income ?? '未填') : '', s.payMode === 'perOrder' ? (s.orders ?? '未填') : '', s.note ?? '',
      j?.rideMode ?? '', j?.rideFrom ?? '', j?.ride2Mode ?? '', j?.ride2From ?? '',
      ...PAY_PLATFORMS.flatMap(([k]) => [bySite?.[k].income ?? '', bySite?.[k].orders ?? ''])
    ]);
  }
  return '﻿' + rows.map((r) => r.map(csvCell).join(',')).join('\n');
}

export function clearAll() {
  replaceAll(emptyData(), { undoable: true });
}

// ---------- 示範資料：以「現在」為準，建立一個進行中的夜班 ----------
export function demoData(now = Date.now()) {
  const d = emptyData();
  const today = dateKey(now);
  const night = { id: 'job_demo_night', name: '倉庫夜班', color: 'work', payMode: 'hourly', rate: 20 };
  const deliv = { id: 'job_demo_deliv', name: '外送', color: 'deliv', payMode: 'perOrder', rate: null };
  d.jobs.push(night, deliv);
  d.templates.push({ id: 'tpl_demo_n', jobId: night.id, name: '夜班', start: '21:00', end: '09:00' });
  d.templates.push({ id: 'tpl_demo_d', jobId: deliv.id, name: '外送晚市', start: '18:00', end: '23:00' });
  // 「現在」所在的夜班：如果現在早於 21:00，就把上班日放在前一天，讓畫面顯示跨午夜的情境。
  const curWd = fromInputs(today, fmtTime(now)) >= at(today, '21:00') ? today : addDays(today, -1);
  for (let i = -10; i <= 10; i++) {
    const key = addDays(curWd, i);
    const wd = new Date(at(key, '12:00')).getDay();
    if (wd === 3 || wd === 0) { d.dayMarks.push({ date: key, kind: 'off' }); continue; }
    if (wd === 6) {
      const sh = { id: uid('sh'), jobId: deliv.id, start: at(key, '18:00'), end: at(key, '23:00') };
      d.shifts.push(sh);
      if (sh.end < now) {
        d.sessions.push({ id: uid('ses'), jobId: deliv.id, shiftId: sh.id, start: sh.start + 5 * MIN, end: sh.end - 10 * MIN, breaks: [], payMode: 'perOrder', rate: null, income: i % 2 ? 86.5 : null, orders: i % 2 ? 11 : null, note: '' });
      }
      continue;
    }
    const sh = { id: uid('sh'), jobId: night.id, start: at(key, '21:00'), end: at(addDays(key, 1), '09:00') };
    d.shifts.push(sh);
    if (sh.start > now) continue;
    const jitter = ((i * 7) % 5) * MIN;
    const s = { id: uid('ses'), jobId: night.id, shiftId: sh.id, start: sh.start - 2 * MIN - jitter, end: sh.end < now ? sh.end + 4 * MIN : null, breaks: [], payMode: 'hourly', rate: 20, income: null, orders: null, note: '' };
    if (at(addDays(key, 1), '03:30') < now) s.breaks.push({ start: at(addDays(key, 1), '03:00'), end: at(addDays(key, 1), '03:30') });
    d.sessions.push(s);
    const j = { id: uid('jr'), sessionId: s.id, out: s.start - 46 * MIN, ride: s.start - 37 * MIN, arrive: s.start - 11 * MIN, leave: null, ride2: null, home: null };
    if (s.end) { j.ride2 = s.end + 12 * MIN; j.home = s.end + 54 * MIN; }
    if (j.home && j.home > now) { j.home = null; if (j.ride2 > now) j.ride2 = null; }
    d.journeys.push(j);
    d.meals.push({ id: uid('meal'), name: '宵夜', place: '公司休息室', note: '', photo: null, start: at(addDays(key, 1), '01:10'), end: at(addDays(key, 1), '01:35'), confirmed: at(addDays(key, 1), '01:10') < now });
    const sleepStart = at(addDays(key, 1), '12:00') + ((i * 11) % 30) * MIN;
    // 週六傍晚有外送更：之前嗰覺最遲 17:00 醒，示範資料先唔會瞓緊覺又返緊工。
    const wakeBy = wd === 5 ? at(addDays(key, 1), '17:00') : Infinity;
    const sleepEnd = Math.min(sleepStart + (6.5 + ((i * 3) % 4) * 0.5) * HOUR, wakeBy);
    if (sleepEnd < now && i !== -6) d.sleeps.push({ id: uid('slp'), start: sleepStart, end: sleepEnd, planStart: null, planEnd: null, note: '' });
    else if (sleepStart > now) d.sleeps.push({ id: uid('slp'), start: null, end: null, planStart: at(addDays(key, 1), '12:00'), planEnd: Math.min(at(addDays(key, 1), '20:00'), wakeBy), note: '' });
  }
  d.settings.name = '示範';
  return d;
}

export function loadDemo(now = Date.now()) {
  replaceAll(demoData(now));
}
