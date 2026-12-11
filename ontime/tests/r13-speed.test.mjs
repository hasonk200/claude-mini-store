// R13：資料多嗰陣都要快（2026-12 健檢 U1）。
// workdayIndex 一次過計好每筆紀錄屬邊個工作日：結果一定要同逐筆計一模一樣；週頁同時間線唔可以再慢返。
// 執行：npm test
import './_tz.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyData } from '../js/store.js';
import { workdayIndex, sessionsOfWorkday, mealWorkday, sleepWorkday, workdayEvents, currentWorkday } from '../js/logic.js';
import { weekView } from '../js/views/week.js';
import { timelineView } from '../js/views/timeline.js';
import { mealsView } from '../js/views/meals.js';
import { addDays, at, dateKey } from '../js/time.js';

const H = 3600e3;
const now = at('2026-12-10', '13:35');

// 兩年夜班：每日一班（有通勤）、一覺主睡眠、三餐；每 5 日有一日冇記睡眠（考自動推算嘅後備規則）。
function denseData(days = 600) {
  const d = { ...emptyData(), jobs: [{ id: 'job', name: '夜班', color: 'work', payMode: 'hourly', rate: 20 }] };
  for (let i = days; i > 0; i--) {
    const k = addDays(dateKey(now), -i);
    const start = at(k, '21:00');
    const end = start + 12 * H;
    d.sessions.push({ id: `s${i}`, jobId: 'job', start, end, breaks: [], payMode: 'hourly', rate: 20 });
    d.journeys.push({ id: `j${i}`, sessionId: `s${i}`, out: start - 50 * 60e3, ride: null, arrive: start - 10 * 60e3, leave: null, ride2: null, home: end + 45 * 60e3 });
    if (i % 5) d.sleeps.push({ id: `sl${i}`, start: end + 70 * 60e3, end: end + 8 * H, planStart: null, planEnd: null, note: '' });
    for (const [n, off] of [['早餐', 9.5], ['晚餐', 18.5], ['宵夜', 25]]) {
      d.meals.push({ id: `m${i}${n}`, name: n, start: at(k, '00:00') + off * H, end: null, confirmed: true });
    }
  }
  d.meals.push({ id: 'manual', name: '手動', start: now - 30 * H, confirmed: true, workdayManual: true, workdayDate: '2026-12-01' });
  return d;
}

test('workdayIndex：每一班、每一餐、每一覺嘅工作日，同逐筆計完全一樣', () => {
  const data = denseData(120);
  const idx = workdayIndex(data, now);
  for (const m of data.meals) assert.equal(idx.mealWorkday(m), mealWorkday(m, data, now), m.id);
  for (const s of data.sleeps) assert.equal(idx.sleepWorkday(s), sleepWorkday(s, data), s.id);
  const keys = new Set(data.sessions.map((s) => dateKey(s.start)));
  for (const k of [...keys, addDays(dateKey(now), 3)]) {
    assert.deepEqual(idx.sessionsOf(k).map((s) => s.id), sessionsOfWorkday(data, k).map((s) => s.id), k);
  }
  const outside = { id: 'draft', start: now, confirmed: false };
  assert.equal(idx.mealWorkday(outside), mealWorkday(outside, data, now), '唔喺資料入面嘅草稿都照計');
  assert.notEqual(idx.sessionsOf(dateKey(now)), idx.sessionsOf(dateKey(now)), '每次俾一個新陣列，唔怕被改');
});

test('資料多（兩年、約 3,000 筆）：週頁、時間線、用餐頁、事件列表都喺 0.4 秒內畫完', () => {
  const data = denseData(600);
  const wd = currentWorkday(data, now);
  const time = (fn) => { const t0 = performance.now(); fn(); return performance.now() - t0; };
  const ms = {
    week: time(() => weekView({ data, now, ui: { weekOffset: -1, weekMode: 'workday' }, wd })),
    timeline: time(() => timelineView({ data, now, ui: { tlMode: 'workday' }, wd })),
    meals: time(() => mealsView({ data, now, ui: {}, wd })),
    events: time(() => workdayEvents(data, wd, now))
  };
  for (const [k, v] of Object.entries(ms)) assert.ok(v < 400, `${k} 用咗 ${Math.round(v)} ms（之前要 1 秒以上）`);
});
