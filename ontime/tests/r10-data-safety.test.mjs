// R10：資料安全（2026-12 健檢 B2、S1）。
// B2：刪除工作會連帶刪班表同範本，所以要講清楚刪幾多、可以復原；有出勤嘅工作唔准刪。
// S1：紀錄編號、數字欄位放入 HTML 屬性前一定要跳脫；匯入備份時擋走有 HTML 字元嘅編號。
// 執行：npm test
import './_tz.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { replaceAll, getRaw, get, visible, emptyData, undo } from '../js/store.js';
import { deleteJob, deleteTemplate, parseBackup, checkBackup } from '../js/actions.js';
import { currentWorkday } from '../js/logic.js';
import { todayView } from '../js/views/today.js';
import { timelineView } from '../js/views/timeline.js';
import { weekView } from '../js/views/week.js';
import { sleepView } from '../js/views/sleep.js';
import { mealsView } from '../js/views/meals.js';
import { statsView } from '../js/views/stats.js';
import { settingsView } from '../js/views/settings.js';
import { sheetView } from '../js/views/sheet.js';

const H = 3600e3;
const now = Date.parse('2026-11-13T12:00');

test('B2 刪除工作：連同班表、範本一齊刪，回報數量，可以一步復原', () => {
  replaceAll({
    ...emptyData(),
    jobs: [{ id: 'j1', name: '倉庫' }, { id: 'j2', name: '外送' }],
    shifts: Array.from({ length: 20 }, (_, i) => ({ id: `sh${i}`, jobId: 'j1', start: now + i * 24 * H, end: now + i * 24 * H + 8 * H })).concat([{ id: 'other', jobId: 'j2', start: now, end: now + H }]),
    templates: [{ id: 't1', jobId: 'j1', name: '夜班', start: '21:00', end: '09:00' }]
  }, { tombstone: false });
  const r = deleteJob('j1');
  assert.deepEqual(r, { ok: true, shifts: 20, templates: 1 });
  let d = visible(getRaw());
  assert.deepEqual(d.jobs.map((j) => j.id), ['j2']);
  assert.deepEqual(d.shifts.map((s) => s.id), ['other'], '其他工作嘅班表唔受影響');
  assert.equal(d.templates.length, 0);
  assert.equal(undo(), true);
  d = visible(getRaw());
  assert.equal(d.jobs.length, 2);
  assert.equal(d.shifts.length, 21);
  assert.equal(d.templates.length, 1);
});

test('B2 有出勤紀錄嘅工作唔准刪；搵唔到嘅工作回報 missing', () => {
  replaceAll({
    ...emptyData(),
    jobs: [{ id: 'j1', name: '倉庫' }],
    sessions: [{ id: 's1', jobId: 'j1', start: now - 9 * H, end: now - H, breaks: [] }]
  }, { tombstone: false });
  assert.deepEqual(deleteJob('j1'), { ok: false, reason: 'used' });
  assert.equal(get().jobs.length, 1);
  assert.deepEqual(deleteJob('nope'), { ok: false, reason: 'missing' });
});

test('B2 刪除範本可以復原', () => {
  replaceAll({ ...emptyData(), jobs: [{ id: 'j1', name: 'x' }], templates: [{ id: 't1', jobId: 'j1', start: '09:00', end: '17:00' }] }, { tombstone: false });
  deleteTemplate('t1');
  assert.equal(get().templates.length, 0);
  assert.equal(undo(), true);
  assert.equal(get().templates.length, 1);
});

test('B2 刪除工作嘅掣：先問清楚，再彈「復原」', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  const handler = src.slice(src.indexOf("'job-delete':"), src.indexOf("'job-delete':") + 1500);
  assert.match(handler, /confirmFirst\(/);
  assert.match(handler, /toastUndo\(/);
  assert.match(src, /'tpl-delete': \(el\) => \{[^\n]*toastUndo\(/);
});

// ---------- S1 ----------
const X = 'x"><img src=x onerror=alert(1)>';
function evilData() {
  return {
    ...emptyData(),
    jobs: [
      { id: `${X}j1`, name: '倉庫', color: 'work', payMode: 'hourly', rate: `20"><img src=x onerror=alert(1)>` },
      { id: `${X}j2`, name: '外送', color: 'deliv', payMode: 'perOrder', rate: null }
    ],
    shifts: [{ id: `${X}sh`, jobId: `${X}j1`, start: now + 8 * H, end: now + 16 * H }],
    sessions: [
      { id: `${X}se`, jobId: `${X}j1`, start: now - 20 * H, end: now - 12 * H, breaks: [], payMode: 'hourly', rate: 20 },
      { id: `${X}se2`, jobId: `${X}j2`, start: now - 30 * H, end: now - 26 * H, breaks: [], payMode: 'perOrder', rate: null, income: 50, orders: `5<img src=x onerror=alert(1)>` }
    ],
    journeys: [{ id: `${X}jr`, sessionId: `${X}se`, out: now - 21 * H, ride: null, arrive: now - 20.2 * H, leave: null, ride2: null, home: null }],
    meals: [
      { id: `${X}m1`, name: '午餐', place: '', note: '', start: now - H, end: null, confirmed: false },
      { id: `${X}m2`, name: '早餐', place: '', note: '', start: now - 3 * H, end: now - 2.5 * H, confirmed: true }
    ],
    sleeps: [
      { id: `${X}sl`, start: now - 11 * H, end: now - 4 * H, planStart: null, planEnd: null, note: '' },
      { id: `${X}sp`, start: null, end: null, planStart: now + 20 * H, planEnd: now + 28 * H, note: '' }
    ],
    rests: [{ id: `${X}r`, start: now - 2 * H, end: now - 1.5 * H, note: '' }],
    templates: [{ id: `${X}t`, jobId: `${X}j1`, name: '夜班', start: '21:00', end: '09:00' }],
    settings: { ...emptyData().settings, commuteOutMin: '45"><img src=x onerror=alert(1)>' }
  };
}

test('S1 有 HTML 字元嘅編號同數字：每一頁都唔會出現未跳脫嘅 <img', () => {
  const data = evilData();
  const wd = currentWorkday(data, now);
  const pages = {
    today: todayView({ data, now, ui: {}, wd, isDesktop: false }),
    timeline: timelineView({ data, now, ui: { tlMode: 'workday' }, wd }),
    week: weekView({ data, now, ui: { weekOffset: 0, weekMode: 'workday', showTemplates: true }, wd }),
    sleepPhone: sleepView({ data, now, ui: {}, wd, isDesktop: false }),
    sleepDesk: sleepView({ data, now, ui: {}, wd, isDesktop: true }),
    meals: mealsView({ data, now, ui: {}, wd: currentWorkday(data, now - 3 * H) }),
    mealsPending: mealsView({ data, now, ui: {}, wd }),
    stats: statsView({ data, now, ui: { statsPeriod: 'week', statsOffset: 0 }, isDesktop: true }),
    settings: settingsView({ data, ui: {} }),
    mealSheet: sheetView({ data, now, ui: { drafts: {}, sheet: { type: 'meal', id: `${X}m2` } } }),
    sleepSheet: sheetView({ data, now, ui: { drafts: {}, sheet: { type: 'sleep', id: `${X}sl` } } })
  };
  for (const [name, html] of Object.entries(pages)) {
    assert.equal(typeof html, 'string', name);
    assert.ok(!/<img src=x/.test(html), `${name} 有未跳脫嘅 HTML`);
  }
  // 確認真係有畫到啲紀錄（唔係空白頁先過）。
  assert.ok(pages.settings.includes('x&quot;&gt;&lt;img'), 'settings 要畫到工作');
  assert.ok(pages.mealsPending.includes('x&quot;&gt;&lt;img'), '用餐頁要畫到未確認嘅一餐');
});

test('S1 匯入：編號有 HTML 字元、日期格式唔啱，成個備份唔匯入', () => {
  const ok = { ...emptyData(), meals: [{ id: 'meal_abc-1', start: now, name: '午餐' }], dayMarks: [{ date: '2026-11-13', kind: 'off' }] };
  assert.equal(parseBackup(JSON.stringify({ app: 'ONTIME', data: ok })).meals.length, 1);
  const legacyLike = { ...emptyData(), jobs: [{ id: '0f8c1c2e-6a8b-4c55-9b7e-1d2f3a4b5c6d', name: 'x' }] };
  assert.equal(checkBackup(legacyLike).jobs.length, 1, 'UUID 編號照收');
  for (const bad of [
    { meals: [{ id: 'm2"><img src=x onerror=alert(1)>', start: now }] },
    { shifts: [{ id: 'ok', jobId: 'j<1>', start: now, end: now + H }] },
    { sleeps: [{ id: 'ok', start: now, end: now + H, workdayDate: '2026-11-13"><b>' }] },
    { dayMarks: [{ date: '<script>', kind: 'off' }] },
    { meals: [{ id: 'has space', start: now }] }
  ]) {
    const text = JSON.stringify({ app: 'ONTIME', data: { ...emptyData(), ...bad } });
    assert.throws(() => parseBackup(text), /ONTIME 備份有格式不正確的紀錄/);
  }
});

// ---------- B4 ----------
test('B4 合併匯入：同一筆用較新版本，一步復原返匯入前嘅樣', async () => {
  const { importJSON, clearAll } = await import('../js/actions.js');
  const mine = { id: 'm1', start: now, name: '午餐', updatedAt: 100 };
  replaceAll({ ...emptyData(), meals: [mine, { id: 'm2', start: now - H, name: '早餐', updatedAt: 100 }] }, { tombstone: false });
  const backup = { ...emptyData(), meals: [{ ...mine, name: '改過的午餐', updatedAt: 200 }, { id: 'm3', start: now + H, name: '下午茶', updatedAt: 50 }] };
  importJSON(JSON.stringify({ app: 'ONTIME', data: backup }), 'merge');
  let meals = get().meals.map((m) => `${m.id}:${m.name}`).sort();
  assert.deepEqual(meals, ['m1:改過的午餐', 'm2:早餐', 'm3:下午茶']);
  assert.equal(undo(), true, '合併之後可以復原');
  meals = get().meals.map((m) => `${m.id}:${m.name}`).sort();
  assert.deepEqual(meals, ['m1:午餐', 'm2:早餐']);
  // 復原係新嘅修改：m3 留刪除標記，m1 帶新時間戳，雲端合併唔會再帶返嚟。
  const raw = getRaw();
  assert.ok(raw.meals.find((m) => m.id === 'm3').deletedAt);
  assert.ok(raw.meals.find((m) => m.id === 'm1').updatedAt > 200);
  // 清除全部都可以復原。
  clearAll();
  assert.equal(get().meals.length, 0);
  assert.equal(undo(), true);
  assert.equal(get().meals.length, 2);
});

test('B4 合併匯入嘅掣：先留安全備份，提示有「復原」；字眼講清楚會用較新版本', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  const apply = src.slice(src.indexOf('function applyImport('), src.indexOf('let jobToDelete'));
  assert.match(apply, /afterRecovery\(\(\) => \{\s*act\.importBackup\(incoming, mode\);[\s\S]*?toastUndo\(/);
  const html = settingsView({ data: emptyData(), ui: {} });
  assert.match(html, /合併：加入備份的紀錄；同一筆用較新的版本/);
  assert.doesNotMatch(html, /只加入新的紀錄/);
});

// ---------- B1 ----------
test('B1 mergeRecords：較新嘅勝、一樣新用自己、刪除標記會傳過去、冇新嘢 took=0', async () => {
  const { mergeRecords } = await import('../js/store.js');
  const mine = { ...emptyData(), meals: [{ id: 'a', name: '舊', updatedAt: 1 }, { id: 'b', name: '我', updatedAt: 5 }], rests: [{ id: 'r', start: 1, updatedAt: 1 }] };
  const disk = { ...emptyData(), meals: [{ id: 'a', name: '新', updatedAt: 2 }, { id: 'b', name: '佢', updatedAt: 5 }, { id: 'c', name: '另一個分頁加嘅', updatedAt: 3 }], rests: [{ id: 'r', start: 1, deletedAt: 9, updatedAt: 9 }] };
  const { out, took } = mergeRecords(mine, disk);
  assert.equal(took, 3);
  assert.deepEqual(out.meals.map((m) => `${m.id}:${m.name}`).sort(), ['a:新', 'b:我', 'c:另一個分頁加嘅']);
  assert.ok(out.rests[0].deletedAt, '另一個分頁刪咗，呢邊都要刪');
  assert.equal(mergeRecords(out, mine).took, 0, '自己寫落去嘅舊版本唔算新嘢');
  assert.equal(mergeRecords(mine, mine).out.meals, mine.meals, '冇新嘢就用返同一個陣列，唔使重畫');
});

test('B1 另一個分頁嘅紀錄收入嚟之後按「復原」：只還原自己上一步，唔會刪走人哋嘅紀錄', async () => {
  const { absorb, update } = await import('../js/store.js');
  replaceAll({ ...emptyData(), meals: [{ id: 'm0', start: now - 5 * H, name: '早餐', updatedAt: 1 }] }, { tombstone: false });
  update((d) => { d.rests.push({ id: 'rB', start: now, end: null, note: '' }); }); // 分頁 B 自己開始休息
  const fromTabA = structuredClone(getRaw());
  fromTabA.meals.push({ id: 'mA', start: now, name: '分頁 A 嘅午餐', updatedAt: Date.now() + 5 });
  assert.equal(absorb(fromTabA), 1, '收到分頁 A 新加嘅一餐');
  assert.equal(get().meals.length, 2);
  assert.equal(undo(), true);
  assert.equal(get().rests.length, 0, '自己嘅休息復原咗');
  assert.deepEqual(get().meals.map((m) => m.id).sort(), ['m0', 'mA'], '分頁 A 嘅一餐仲喺度');
});

test('B1 復原「修改」：改返舊內容、帶新時間戳；冇嘢好復原就回 false', async () => {
  const { update, canUndo } = await import('../js/store.js');
  replaceAll({ ...emptyData(), settings: { ...emptyData().settings, name: '舊名', updatedAt: 1 }, meals: [{ id: 'm', start: now, name: '午餐', updatedAt: 1 }] }, { tombstone: false });
  assert.equal(canUndo(), false);
  update((d) => { d.meals[0].name = '晚餐'; d.settings.name = '新名'; });
  assert.equal(canUndo(), true);
  assert.equal(undo(), true);
  assert.equal(get().meals[0].name, '午餐');
  assert.ok(get().meals[0].updatedAt > 1);
  assert.equal(get().settings.name, '舊名');
  assert.equal(undo(), false);
});
