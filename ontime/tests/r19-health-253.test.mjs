// 2.53：從出勤、排班、備份及報表操作驗證；不連接外部服務。
import './_tz.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyData, get, getRaw, replaceAll, undo } from '../js/store.js';
import { HOUR, MIN, at } from '../js/time.js';
import { sessionWorkMs, sessionPay, pendingItems, tripState } from '../js/logic.js';
import { tripWorkBreakMs } from '../js/planning.js';
import {
  addSleepPlan, applyTemplate, checkBackup, deleteMeal, exportCSV, importJSON, markDaysOff,
  parseBackup, recordStep, saveMeal, saveSleepPlan, saveTrip, setRefTime, toggleDayOff
} from '../js/actions.js';
import { backupCSV } from '../js/backup.js';
import { statsSelection, statsView, tripCard } from '../js/views/stats.js';
import { weekView } from '../js/views/week.js';
import { mealPreview } from '../js/views/meals.js';

const day = '2026-12-15';
const now = at('2026-12-16', '09:00');
const start = at(day, '21:00');
const end = at('2026-12-16', '07:00');
const job = { id: 'j', name: '夜班', payMode: 'hourly', rate: 20, color: 'work' };
const session = { id: 's', jobId: 'j', start, end, payMode: 'hourly', rate: 20, breaks: [] };
const fresh = patch => {
  replaceAll({ ...emptyData(), jobs: [job], ...patch }, { tombstone: false });
  return get();
};
const stats = { statsPeriod: 'week', statsOffset: 0, statsJob: 'all' };

test('整趟搬日：休息、預計收工、離開跟當地鐘數一起移；預覽、實收與復原一致', () => {
  const br = { start: start + 4 * HOUR, end: start + 4.5 * HOUR, verified: { start: true } };
  const old = { ...session, breaks: [br], expectedEnd: end, shiftId: 'plan' };
  const d = fresh({ sessions: [old], journeys: [{ id: 'q', sessionId: 's', leave: end + 5 * MIN }],
    shifts: [{ id: 'plan', jobId: 'j', start, end }] });
  const st = tripState(d, { sessionId: 's', wd: day, anchor: '2026-12-14' }, now);
  assert.equal(st.error, null);
  assert.equal(tripWorkBreakMs(st), 30 * MIN);
  assert.ok(saveTrip({ sessionId: 's', times: st.times }, now).ok);
  const [s] = get().sessions;
  assert.equal(sessionWorkMs(s, now), 9.5 * HOUR);
  assert.equal(sessionPay(s, now), 190);
  assert.equal(s.breaks[0].start, at(day, '01:00'));
  assert.deepEqual(s.breaks[0].verified, br.verified);
  assert.equal(s.expectedEnd, at(day, '07:00'));
  assert.equal(s.shiftId, null);
  assert.equal(get().journeys[0].leave, at(day, '07:05'));
  assert.ok(undo());
  assert.deepEqual(get().sessions[0].breaks, [br]);
});

test('轉夏令時間的夜班：按鐘數搬休息，唔係固定加 24 小時', () => {
  fresh({ sessions: [{ ...session, start: at('2026-03-06', '21:00'), end: at('2026-03-07', '07:00'),
    breaks: [{ start: at('2026-03-07', '03:10'), end: at('2026-03-07', '03:40') }] }] });
  const times = { clockIn: at('2026-03-07', '21:00'), clockOut: at('2026-03-08', '07:00') };
  assert.ok(saveTrip({ sessionId: 's', times }, now).ok);
  assert.equal(get().sessions[0].breaks[0].start, at('2026-03-08', '03:10'));
  assert.equal(sessionWorkMs(get().sessions[0], now), 8.5 * HOUR);
});

test('只改一次打卡：不能把原有休息移出班次，不能存零工時；已被移除的行程不可復活', () => {
  fresh({ sessions: [{ ...session, breaks: [{ start: end - HOUR, end: end - 30 * MIN }] }] });
  const times = { clockIn: start, clockOut: end - 2 * HOUR };
  assert.equal(saveTrip({ sessionId: 's', times }, now).reason, 'break-outside');
  assert.equal(setRefTime({ type: 'session', id: 's', field: 'end' }, times.clockOut, { now }).reason, 'break-outside');
  assert.equal(saveTrip({ times: { clockIn: end, clockOut: end } }, now).reason, 'zero-shift');
  assert.equal(saveTrip({ journeyId: 'gone', times: { out: start } }, now).reason, 'missing');
  assert.equal(get().sessions[0].end, end);
});

test('預覽和報表共用實際休息時間，合併重疊、收工時自動結束最後一段', () => {
  const d = fresh({ sessions: [{ ...session, end: null, breaks: [
    { start: start + HOUR, end: start + 2 * HOUR },
    { start: start + 90 * MIN, end: start + 2 * HOUR },
    { start: end - 30 * MIN, end: null }
  ] }] });
  const st = tripState(d, { sessionId: 's', wd: day, vals: { clockOut: '07:00' } }, now);
  assert.equal(tripWorkBreakMs(st), 90 * MIN);
  assert.ok(saveTrip({ sessionId: 's', times: st.times }, now).ok);
  assert.equal(exportCSV(now).split('\n')[1].split(',')[6], '90');
});

test('重新開 PWA 捷徑不重複打卡，連班開新一趟不覆寫上一趟', () => {
  fresh({ sessions: [{ ...session, end: null }] });
  assert.equal(recordStep('clockIn', now).reason, 'already-working');
  assert.equal(recordStep('out', now).reason, 'already-working');
  assert.equal(get().sessions.length, 1);
  fresh({ sessions: [session], journeys: [{ id: 'q', sessionId: 's', out: start - HOUR }] });
  assert.ok(recordStep('out', now).ok);
  assert.equal(get().journeys.length, 2);
  assert.equal(get().journeys[0].out, start - HOUR);
  assert.ok(recordStep('clockIn', now + HOUR).ok);
  assert.equal(get().journeys[1].sessionId, get().sessions[1].id);
});

test('大量用餐計畫不會擠走漏收工提醒；手機和桌面都可以直接補收工', () => {
  const pending = { ...session, end: null, endPending: true };
  const d = fresh({ sessions: [pending], meals: Array.from({ length: 6 }, (_, i) =>
    ({ id: String(i), start: now - (i + 1) * HOUR, confirmed: false })) });
  assert.ok(pendingItems(d, now).some(m => m.kind === 'pending-end'));
  assert.equal(sessionPay(pending, now), null);
  for (const isDesktop of [true, false]) {
    const html = statsView({ data: d, now, ui: stats, isDesktop });
    assert.match(html, /待補收工/);
    assert.match(html, /data-step="clockOut">補收工/);
    assert.doesNotMatch(html, /進行中/);
  }
  const row = exportCSV(now).split('\n')[1].split(',');
  assert.equal(row[3], '待補收工');
  assert.equal(row[4], '');
  assert.equal(row[11], '');
});

test('凌晨開工，前一晚出門標「前一天」；未有該份工作的週次不會假裝冇紀錄', () => {
  const s = { ...session, start: at('2026-12-16', '00:10') };
  const d = fresh({ sessions: [s], journeys: [{ id: 'q', sessionId: 's', out: at(day, '23:20') }] });
  assert.match(tripCard(d, s, now), /前一天/);
  const ui = { ...stats, statsJob: 'old' };
  assert.equal(statsSelection(d, ui, now).jobFilter, 'all');
  assert.doesNotMatch(statsView({ data: d, ui, now }), /這段期間沒有出勤紀錄/);
});

test('統計匯出只含畫面明細，保留 0 元、備註換行，設定仍可匯出全部日期', () => {
  const d = fresh({
    jobs: [job, { ...job, id: 'k', name: '外送', payMode: 'perOrder' }],
    sessions: [session, { ...session, id: 'x', jobId: 'k', payMode: 'perOrder', income: 0, note: '  +額外\r文字' },
      { ...session, id: 'early', start: start - 7 * 24 * HOUR, end: end - 7 * 24 * HOUR }]
  });
  const { filtered } = statsSelection(d, { ...stats, statsJob: 'k' }, now);
  assert.deepEqual(filtered.map(s => s.id), ['x']);
  const csv = exportCSV(now, filtered);
  assert.match(csv, /外送/);
  assert.doesNotMatch(csv, /夜班/);
  assert.match(csv, /,"'  \+額外\r文字",/);
  assert.equal(exportCSV(now).split('\n').length, 4);
});

test('範本同時碰到休假、前一晚跨日、同日分班，準確回報真正新增數量，無操作不清復原', () => {
  fresh({ dayMarks: [{ date: day, kind: 'off' }],
    templates: [{ id: 'tpl', jobId: 'j', start: '06:00', end: '11:00' }],
    shifts: [{ id: 'a', jobId: 'j', start, end }, { id: 'b', jobId: 'j',
      start: at('2026-12-17', '11:00'), end: at('2026-12-17', '16:00') }] });
  assert.equal(applyTemplate('tpl', [day, '2026-12-16', '2026-12-17', '2026-12-17']), 1);
  assert.equal(get().shifts.length, 3);
  assert.equal(get().dayMarks.length, 1);
  assert.equal(applyTemplate('tpl', ['2026-12-17']), 0);
  assert.ok(undo());
  assert.equal(get().shifts.length, 2);
  assert.equal(markDaysOff(['2026-12-17', '2026-12-18']), 1);
  assert.equal(toggleDayOff('2026-12-17'), false);
  assert.ok(toggleDayOff('2026-12-18'));
});

test('刪除排班後，實際夜班仍在週工時、月曆；未設定工作時可直接去新增', () => {
  const d = fresh({ sessions: [{ ...session, shiftId: 'gone' }] });
  const ui = { weekOffset: 0, weekMode: 'workday', calDay: day };
  const render = data => weekView({ data, now, wd: day, ui });
  assert.match(render(d), /<strong>10h(?: 00m)?<\/strong><span>工時/);
  ui.weekTab = 'plan';
  assert.match(render(d), /class="cal-chip k-work" title="夜班 21:00"/);
  assert.match(render(emptyData()), /href="#\/settings"/);
});

test('轉鐘不存在的班次時間、睡眠計畫重疊不會保存；相鄰計畫可以保存', () => {
  fresh({ templates: [{ id: 'tpl', jobId: 'j', start: '02:15', end: '05:00' }] });
  assert.equal(applyTemplate('tpl', ['2026-03-08']), 0);
  const a = addSleepPlan(start, end);
  assert.ok(a.ok);
  assert.equal(addSleepPlan(start + HOUR, end + HOUR).reason, 'overlap');
  const b = addSleepPlan(end, end + HOUR);
  assert.ok(b.ok);
  assert.equal(saveSleepPlan(b.id, start + HOUR, end).reason, 'overlap');
  assert.equal(get().sleeps.length, 2);
});

test('未來的餐顯示並儲存成計畫，刪除後遲來的相片不能把舊餐寫回', () => {
  fresh();
  assert.match(mealPreview(get(), now + HOUR, now), /用餐計畫/);
  const id = saveMeal({ start: now + HOUR, confirmed: true, verified: { start: true } }, now);
  assert.equal(get().meals[0].confirmed, false);
  assert.ok(!get().meals[0].verified);
  deleteMeal(id);
  assert.equal(saveMeal({ id, photo: 'data:image/png;base64,YQ==' }, now), null);
  assert.equal(get().meals.length, 0);
});

test('毀損資料不會被靜默清空或取代，舊版缺省欄及刪除標記仍可還原', () => {
  fresh({ sessions: [session] });
  const before = structuredClone(getRaw());
  for (const patch of [
    { meals: {} }, { sessions: [session, session] }, { shifts: [{ start, end }] },
    { sleeps: [{ id: 'sl', start: '昨日' }] }, { dayMarks: [{ date: '2026-02-30' }] },
    { sessions: [{ ...session, breaks: [null] }] }, { sessions: [{ ...session, breaks: {} }] },
    { sessions: [{ ...session, income: 'not a number' }] }, { meals: [{ id: 'm', start, photo: '不是本機相片' }] }
  ]) {
    assert.throws(() => importJSON(JSON.stringify({ ...before, ...patch })), /格式不正確/);
    assert.deepEqual(getRaw(), before);
  }
  const old = { sessions: [session], sleeps: [{ id: 'deleted', deletedAt: now }] };
  assert.deepEqual(checkBackup(old).meals, []);
  assert.deepEqual(parseBackup(backupCSV(checkBackup(old))).sleeps, old.sleeps);
});
