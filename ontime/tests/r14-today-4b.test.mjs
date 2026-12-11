// 2.51（第 4 批 B）今天頁：主掣唔重複、提早下班先問、需要補的紀錄最多 3 項、漏按去瞓講清楚。
// 執行：npm test（時區已由 tests/_tz.mjs 統一設定）
import './_tz.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyData } from '../js/store.js';
import { at, HOUR, MIN } from '../js/time.js';
import { earlyClockOut, homeSuggestion, currentWorkday, workdayEvents } from '../js/logic.js';
import { todayView, pendingCard, mainChoice } from '../js/views/today.js';
import { sheetView } from '../js/views/sheet.js';

const count = (html, s) => html.split(s).length - 1;
const job = { id: 'j', name: '倉庫夜班', color: 'work', payMode: 'hourly', rate: 20 };
const ses = (id, a, b, extra = {}) => ({ id, jobId: 'j', shiftId: null, start: a, end: b, breaks: [], payMode: 'hourly', rate: 20, income: null, orders: null, note: '', ...extra });
const slp = (id, a, b) => ({ id, start: a, end: b, planStart: null, planEnd: null, note: '' });
const meal = (id, name, t, confirmed) => ({ id, name, place: '', note: '', start: t, end: null, confirmed });

// 夜班 21:00–07:00，凌晨 03:00 開始小休未完。
function breakData() {
  const d = emptyData();
  d.jobs = [job];
  d.shifts = [{ id: 'sh', jobId: 'j', start: at('2026-12-09', '21:00'), end: at('2026-12-10', '07:00') }];
  d.sessions = [ses('s', at('2026-12-09', '21:00'), null, { shiftId: 'sh', breaks: [{ start: at('2026-12-10', '03:00'), end: null }] })];
  d.sleeps = [slp('z', at('2026-12-09', '08:30'), at('2026-12-09', '15:00'))];
  return d;
}

test('P1：小休中，主掣係「結束休息 · 現在」；「記錄下班」退做次要掣；休息掣唔會出兩粒', () => {
  const d = breakData();
  const now = at('2026-12-10', '03:08');
  const html = todayView({ data: d, now, ui: {}, wd: currentWorkday(d, now), isDesktop: false });
  assert.match(html, /class="btn btn-lime btn-block main-act" data-action="break">結束休息 · 現在/);
  assert.match(html, /class="btn btn-ghost-dark" data-action="step" data-step="clockOut">記錄下班/);
  assert.doesNotMatch(html, /main-act" data-action="step"/);
  assert.equal(count(html, 'data-action="break"'), 1);
  // 冇休息時照舊：主掣係記錄下班，旁邊有「開始休息」。
  d.sessions[0].breaks[0].end = at('2026-12-10', '03:30');
  const after = todayView({ data: d, now: at('2026-12-10', '03:40'), ui: {}, wd: currentWorkday(d, now), isDesktop: false });
  assert.match(after, /main-act" data-action="step" data-step="clockOut">記錄下班 · 現在/);
  assert.match(after, /data-action="break">開始休息/);
});

test('P1：提早下班確認只喺「有排班」而且「早 30 分鐘或以上」先問', () => {
  const d = breakData();
  const r = earlyClockOut(d, at('2026-12-10', '03:08'));
  assert.equal(r.shift.id, 'sh');
  assert.equal(r.ms, 3 * HOUR + 52 * MIN);
  assert.ok(earlyClockOut(d, at('2026-12-10', '06:30')), '啱啱早 30 分鐘都要問');
  assert.equal(earlyClockOut(d, at('2026-12-10', '06:31')), null, '早 29 分鐘當正常收工');
  assert.equal(earlyClockOut(d, at('2026-12-10', '07:20')), null, '過咗排班下班時間唔問');
  d.sessions[0].shiftId = null;
  assert.equal(earlyClockOut(d, at('2026-12-10', '03:08')), null, '冇對應排班唔問');
  d.sessions = [];
  assert.equal(earlyClockOut(d, at('2026-12-10', '03:08')), null, '冇上班唔問');
});

test('P1：確認框個「確認下班」掣帶住 data-step，撳落去直接記錄下班；「取消」只係關面板', () => {
  const d = breakData();
  const sheet = { type: 'confirm', title: '提早下班？', body: '距離排班 07:00 還有 3h 52m，確定現在下班？', confirm: '確認下班', tone: 'ink', action: 'step', step: 'clockOut' };
  const html = sheetView({ data: d, now: at('2026-12-10', '03:08'), ui: { sheet } });
  assert.match(html, /<p>距離排班 07:00 還有 3h 52m，確定現在下班？<\/p>/);
  assert.match(html, /class="btn btn-ink" data-action="step" data-step="clockOut" data-confirmed="1">確認下班/);
  assert.match(html, /data-action="close-sheet">取消/);
  // 其他確認框唔受影響（冇 data-step）。
  const del = sheetView({ data: d, now: at('2026-12-10', '03:08'), ui: { sheet: { type: 'confirm', title: '刪除？', body: 'x', confirm: '刪除', action: 'trip-delete' } } });
  assert.match(del, /data-action="trip-delete" data-confirmed="1">刪除/);
});

// 漏按去瞓：週四夜班收工 07:00、07:45 到家，之後冇紀錄；週五 16:00 打開。
function forgotData() {
  const d = emptyData();
  d.jobs = [job];
  d.sessions = [ses('n1', at('2026-11-11', '21:00'), at('2026-11-12', '07:00')), ses('n2', at('2026-11-12', '21:00'), at('2026-11-13', '07:00'))];
  d.journeys = [{ id: 'h1', sessionId: 'n1', home: at('2026-11-12', '07:50') }, { id: 'h2', sessionId: 'n2', home: at('2026-11-13', '07:45') }];
  d.sleeps = [slp('a', at('2026-11-11', '09:00'), at('2026-11-11', '17:00')), slp('b', at('2026-11-12', '09:10'), at('2026-11-12', '17:30'))];
  return d;
}

test('P5：漏按去瞓時講清楚「看來你剛睡醒」，時間帶有一段淡色「可能在睡」，而且包住而家', () => {
  const d = forgotData();
  const now = at('2026-11-13', '16:00');
  assert.equal(homeSuggestion(d, now), 'wake');
  const html = todayView({ data: d, now, ui: {}, wd: currentWorkday(d, now), isDesktop: false });
  assert.match(html, /<div class="status-title">看來你剛睡醒<\/div><div class="status-sub">按「我瞓醒喇」補上這一覺，就會開始週五工作日<\/div>/);
  assert.doesNotMatch(html, /status-title">自由時間/);
  assert.match(html, /class="band-seg k-sleep is-maybe"[^>]*title="可能在睡 07:45–16:00/);
  assert.match(html, /class="band-tag k-sleep is-plan is-maybe"[^>]*>可能在睡<\/span>/);
  assert.match(html, /class="band-now"/, '時間帶一定見到「而家」');
  // 電腦版：睡眠嗰行都有同一段。
  const desk = todayView({ data: d, now, ui: {}, wd: currentWorkday(d, now), isDesktop: true });
  assert.match(desk, /class="seg-bar k-sleep is-maybe"/);
  // 正常情況（啱啱到家）冇呢段。
  const normal = todayView({ data: d, now: at('2026-11-13', '08:00'), ui: {}, wd: currentWorkday(d, at('2026-11-13', '08:00')), isDesktop: false });
  assert.doesNotMatch(normal, /is-maybe/);
  assert.doesNotMatch(normal, /看來你剛睡醒/);
});

test('P3：同一個動作一個畫面只出一粒掣：提醒同主掣／快捷掣一樣就只寫提示；上一餐併入計畫餐嗰行', () => {
  const d = forgotData();
  d.meals = [meal('done', '早餐', at('2026-11-13', '06:00'), true), meal('lunch', '午餐', at('2026-11-13', '12:00'), false)];
  const now = at('2026-11-13', '16:00');
  const html = todayView({ data: d, now, ui: {}, wd: currentWorkday(d, now), isDesktop: false });
  // 瞓醒：主掣一粒 + 淡化嘅快捷格一粒；提醒唔再有第三粒。
  assert.equal(count(html, 'data-action="quick-wake"'), 2);
  assert.match(html, /可能漏記咗瞓覺<\/strong><span>[^<]+<\/span><\/div><span class="todo-hint">↑ 用上面主掣<\/span>/);
  // 食飯：只有快捷格一粒；「上一餐已過」併入「午餐 12:00 吃了沒？」嗰行。
  assert.equal(count(html, 'data-action="quick-meal"'), 1);
  assert.match(html, /<strong>午餐 12:00 吃了沒？<\/strong><span>週五 11\/13 · 上一餐已過 [^<]+ · <button type="button" class="link-inline todo-link" data-action="meal-open" data-id="lunch"/);
  assert.equal(count(html, 'data-action="meal-confirm" data-id="lunch"'), 1);
});

// 好多嘢要補：漏記睡眠、未記到家、外送收入、兩個近排計畫餐、兩個舊計畫餐，仲有一個未到時間嘅計畫餐。
function busyData() {
  const d = emptyData();
  d.jobs = [job, { id: 'dl', name: '外送', color: 'deliv', payMode: 'perOrder', rate: null }];
  d.sessions = [ses('w', at('2026-11-15', '20:00'), at('2026-11-15', '23:00')), ses('d1', at('2026-11-16', '10:00'), at('2026-11-16', '14:00'), { jobId: 'dl', payMode: 'perOrder', rate: null })];
  d.journeys = [{ id: 'jw', sessionId: 'w', out: at('2026-11-15', '19:20'), arrive: at('2026-11-15', '19:50'), leave: at('2026-11-15', '23:05'), home: at('2026-11-15', '23:40') }];
  d.sleeps = [slp('a', at('2026-11-15', '00:30'), at('2026-11-15', '08:00'))];
  d.meals = [
    meal('done', '早餐', at('2026-11-16', '09:00'), true),
    meal('p1', '晚餐', at('2026-11-16', '17:00'), false),
    meal('p2', '午餐', at('2026-11-15', '12:00'), false),
    meal('o1', '宵夜', at('2026-11-13', '23:00'), false),
    meal('o2', '早餐', at('2026-11-12', '08:00'), false),
    meal('f1', '夜宵', at('2026-11-16', '20:30'), false)
  ];
  return d;
}

test('P4：最多先顯示 3 項（睡眠 > 到家 > 收入 > 用餐），其餘收入「再看 N 項」；超過 48 小時嘅計畫餐收入「舊計畫 N 個」', () => {
  const d = busyData();
  const now = at('2026-11-16', '18:00');
  const choice = mainChoice(d, now);
  assert.equal(choice.action, 'quick-wake');
  const card = pendingCard(d, now, { main: choice.action, tiles: true });
  assert.match(card, /<span class="count-pill">5 項<\/span>/);
  const [top, rest] = card.split('<details class="todo-more" data-pref="todoMore">');
  const order = ['可能漏記咗瞓覺', '未記到家', '工作日收入未填'].map((s) => top.indexOf(s));
  assert.ok(order.every((p) => p > 0) && order[0] < order[1] && order[1] < order[2], '頭 3 項按急迫排');
  assert.doesNotMatch(top, /吃了沒？/);
  assert.match(rest, /<summary>再看 2 項<\/summary>/);
  assert.match(rest, /晚餐 17:00 吃了沒？<\/strong><span>週一 11\/16 · 上一餐已過/);
  assert.match(rest, /午餐 12:00 吃了沒？/);
  const old = card.split('<details class="todo-more todo-old" data-pref="todoOld">')[1];
  assert.match(old, /<summary>舊計畫 2 個<small>超過 48 小時未確認，唔會自動當食咗<\/small><\/summary>/);
  assert.match(old, /宵夜 23:00 吃了沒？/);
  assert.match(old, /data-action="meal-confirm" data-id="o2"/);
  // 每一行最多一粒掣：計畫餐係「已經吃了」＋「改時間」小連結。
  for (const id of ['p1', 'p2', 'o1', 'o2']) {
    assert.equal(count(card, `data-action="meal-confirm" data-id="${id}"`), 1);
    assert.equal(count(card, `class="link-inline todo-link" data-action="meal-open" data-id="${id}"`), 1);
  }
  assert.doesNotMatch(card, /btn btn-line btn-sm" data-action="meal-open"/);
  // 未到時間嘅計畫餐唔喺度出現。
  assert.doesNotMatch(card, /data-id="f1"/);
  // 記住展開：ui.todoMore／todoOld。
  assert.match(pendingCard(d, now, { main: 'quick-wake', ui: { todoMore: true, todoOld: true } }), /data-pref="todoMore" open>[\s\S]*data-pref="todoOld" open>/);
});

test('P4：只剩舊計畫時，卡仍然喺度但寫「而家冇急嘢要補」，舊計畫收埋', () => {
  const d = emptyData();
  d.sleeps = [slp('a', at('2026-11-16', '00:30'), at('2026-11-16', '08:00'))];
  d.meals = [meal('done', '早餐', at('2026-11-16', '09:00'), true), meal('o1', '宵夜', at('2026-11-13', '23:00'), false)];
  const card = pendingCard(d, at('2026-11-16', '11:00'));
  assert.match(card, /而家冇急嘢要補。/);
  assert.doesNotMatch(card, /count-pill/);
  assert.match(card, /<summary>舊計畫 1 個/);
});

test('下一件事：未到時間嘅計畫餐唔問「已經吃了」，改做「改時間」', () => {
  const d = busyData();
  const now = at('2026-11-16', '18:00');
  const html = todayView({ data: d, now, ui: {}, wd: currentWorkday(d, now), isDesktop: false });
  const next = html.slice(html.indexOf('aria-label="下一件事"'));
  assert.match(next, /<strong>夜宵 20:30<\/strong>[\s\S]*?data-action="meal-open" data-id="f1"[^>]*>改時間<\/button>/);
  assert.equal(count(html, 'data-action="meal-confirm" data-id="f1"'), 0);
});

test('電腦版今天頁：紀錄表只列最近 5 項，另有「前往時間線查看全部（共 N 項）」', () => {
  const d = busyData();
  const now = at('2026-11-16', '18:00');
  const wd = '2026-11-15';
  const ev = workdayEvents(d, wd, now);
  assert.ok(ev.length > 5, `要有多過 5 項先驗到（而家 ${ev.length} 項）`);
  const html = todayView({ data: d, now, ui: { wd }, wd, isDesktop: true });
  assert.equal(count(html, 'data-action="select-ref"'), 5);
  assert.match(html, new RegExp(`<a class="btn btn-line btn-sm" href="#/timeline">前往時間線查看全部（共 ${ev.length} 項）</a>`));
  assert.match(html, /最近 5 項 · 點一行查看或修改/);
  // 預設揀最近一項（最後一行）。
  const rows = [...html.matchAll(/<tr class="([^"]*)">/g)].map((m) => m[1]);
  assert.deepEqual(rows, ['', '', '', '', 'is-selected']);
});
