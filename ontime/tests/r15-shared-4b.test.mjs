// 2.51（第 4 批 B，第 2 部份）整趟面板與共用層：
// P2 整趟面板頂部縮細、合計搬去底部；P8 第 3 份工作起有自己顏色；
// P9「只存本機」、備份提醒、每頁「我的」入口、側欄次序；P14 用字（瞓醒、已核對、Xh Ym）。
// 執行：npm test（時區已由 tests/_tz.mjs 統一設定）
import './_tz.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { emptyData, replaceAll, get } from '../js/store.js';
import { at, MIN, HOUR, DAY, fmtDur, fmtDurLong } from '../js/time.js';
import { JOB_KINDS, isJobKind, jobKind, nextJobColor, intervalsAround, calendarAllocation, currentWorkday, tripErrorText } from '../js/logic.js';
import { backupReminder, BACKUP_EVERY, BACKUP_SNOOZE } from '../js/planning.js';
import { legend, ribbon, dayBand, pageHead, syncSummary } from '../js/views/shared.js';
import { todayView, pendingCard } from '../js/views/today.js';
import { timelineView } from '../js/views/timeline.js';
import { weekView } from '../js/views/week.js';
import { sleepView } from '../js/views/sleep.js';
import { mealsView } from '../js/views/meals.js';
import { statsView } from '../js/views/stats.js';
import { settingsView } from '../js/views/settings.js';
import { sheetView, openTripSheet, tripSumLine } from '../js/views/sheet.js';

const count = (html, s) => html.split(s).length - 1;
const J = (id, name, color, extra = {}) => ({ id, name, color, payMode: 'hourly', rate: 20, ...extra });
const ses = (id, jobId, a, b, extra = {}) => ({ id, jobId, shiftId: null, start: a, end: b, breaks: [], payMode: 'hourly', rate: 20, income: null, orders: null, note: '', ...extra });
const slp = (id, a, b) => ({ id, start: a, end: b, planStart: null, planEnd: null, note: '' });
const meal = (id, name, t, confirmed) => ({ id, name, place: '', note: '', start: t, end: null, confirmed });
const fresh = (d) => { replaceAll({ ...emptyData(), ...d }, { tombstone: false }); return get(); };

// 三份工：倉庫（橙）、外送（綠）、補習（藍，第 3 份）。補習週二 09:00–13:00。
const NOW = at('2026-12-10', '12:00');
function threeJobs() {
  return fresh({
    jobs: [J('j1', '倉庫', 'work'), J('j2', '外送', 'deliv', { payMode: 'perOrder', rate: null }), J('j3', '補習', 'blue')],
    sessions: [ses('s3', 'j3', at('2026-12-08', '09:00'), at('2026-12-08', '13:00'))],
    sleeps: [slp('z', at('2026-12-10', '00:30'), at('2026-12-10', '08:00'))]
  });
}

// ---------- P8 工作顏色 ----------

test('P8：工作顏色有 6 種；唔認得嘅顏色當橙色，唔會畫出冇樣式嘅「k-紅色」', () => {
  assert.deepEqual(JOB_KINDS, ['work', 'deliv', 'blue', 'purple', 'slate', 'pink']);
  assert.equal(jobKind({ color: 'blue' }), 'blue');
  assert.equal(jobKind({ color: 'deliv' }), 'deliv');
  assert.equal(jobKind({ color: 'red' }), 'work');
  assert.equal(jobKind({}), 'work');
  assert.equal(jobKind(null), 'work');
  assert.equal(jobKind(undefined), 'work');
  assert.ok(isJobKind('pink'));
  assert.ok(!isJobKind('commute'), '通勤唔係工作顏色');
  assert.ok(!isJobKind('sleep'));
});

test('P8：新工作自動揀第一隻未用嘅顏色（第 2 份綠、第 3 份藍）；六隻都用晒就返去橙色', () => {
  assert.equal(nextJobColor([]), 'work');
  assert.equal(nextJobColor(), 'work');
  assert.equal(nextJobColor([J('a', 'A', 'work')]), 'deliv');
  assert.equal(nextJobColor([J('a', 'A', 'work'), J('b', 'B', 'deliv')]), 'blue');
  assert.equal(nextJobColor([J('a', 'A', 'work'), J('b', 'B', 'blue')]), 'deliv', '揀第一隻未用嘅，唔係排最後嗰隻');
  assert.equal(nextJobColor([J('a', 'A', 'weird')]), 'deliv', '唔認得嘅顏色當咗橙色用緊');
  assert.equal(nextJobColor(JOB_KINDS.map((k, i) => J(`j${i}`, k, k))), 'work');
});

test('P8：「工作設定」顏色有 6 個選擇；新增第 3 份工預設藍色；修改時保留自己顏色', () => {
  const d = fresh({ jobs: [J('j1', '倉庫', 'work'), J('j2', '外送', 'deliv')] });
  const pick = (html) => html.match(/<select name="color">([\s\S]*?)<\/select>/)[1];
  const add = pick(settingsView({ data: d, ui: {} }));
  assert.equal(count(add, '<option'), 6);
  assert.equal(count(add, ' selected'), 1);
  assert.match(add, /<option value="blue" selected>藍色<\/option>/);
  for (const name of ['橙色（主要工作）', '綠色（外送／第二份）', '藍色', '紫色', '灰藍色', '粉紅色']) assert.ok(add.includes(`>${name}</option>`), name);
  const edit = pick(settingsView({ data: d, ui: { jobEdit: 'j2' } }));
  assert.match(edit, /<option value="deliv" selected>綠色（外送／第二份）<\/option>/);
  // 列表色塊用返工作嘅顏色。
  const list = settingsView({ data: threeJobs(), ui: {} });
  assert.match(list, /<li><i class="sw k-blue"><\/i><div><strong>補習<\/strong>/);
});

test('P8：藍色工作嘅時間照計入「工作」：時間段、日曆日分配、圖例、分行色條、時間帶標籤都用 k-blue', () => {
  const d = threeJobs();
  const a = at('2026-12-08', '00:00');
  const b = at('2026-12-09', '00:00');
  const seg = intervalsAround(d, a, b, NOW).find((x) => x.label === '補習');
  assert.equal(seg.kind, 'blue');
  assert.equal(seg.b - seg.a, 4 * HOUR);
  assert.equal(calendarAllocation(d, '2026-12-08', NOW).work, 4 * HOUR, '藍色工作都要計入工時');
  assert.match(legend(true, d), /<span><i class="sw k-blue"><\/i>補習<\/span>/);
  // 桌面分行色條：藍色一段喺「工作」嗰行，唔會因為唔認得而唔見咗。
  const lanes = ribbon(d, a, b, NOW, { lanes: true });
  const workLane = lanes.split('<div class="lane">').find((x) => x.includes('<span class="lane-name">工作</span>'));
  assert.match(workLane, /class="seg-bar k-blue"/);
  // 手機時間帶：藍色一段寫「上班」。
  const band = dayBand(d, at('2026-12-08', '06:00'), at('2026-12-08', '18:00'), NOW);
  assert.match(band, /class="band-seg k-blue"/);
  assert.match(band, /<span class="band-tag k-blue"[^>]*>上班<\/span>/);
});

test('P8：週頁、統計頁都畫到藍色工作', () => {
  const d = threeJobs();
  const wd = currentWorkday(d, NOW);
  const week = weekView({ data: d, now: NOW, ui: { weekOffset: 0, weekMode: 'workday' }, wd });
  assert.match(week, /class="seg-bar k-blue"/);
  assert.match(week, /<i class="sw k-blue"><\/i>補習/);
  const stats = statsView({ data: d, now: NOW, ui: { statsPeriod: 'week', statsOffset: 0 }, isDesktop: true });
  assert.match(stats, /<i class="sw k-blue"><\/i>補習/);
});

test('P8：整趟面板：藍色工作嗰組用藍色（is-tone k-blue）；橙色、綠色照舊', () => {
  const d = threeJobs();
  const html = (data, wd) => sheetView({ data, now: NOW, ui: { sheet: openTripSheet(data, wd, NOW) } });
  const blue = html(d, '2026-12-08');
  assert.match(blue, /class="trip-group is-work-group is-tone k-blue" data-trip-group="work"/);
  assert.match(blue, /data-work-kind="blue"/);
  assert.match(blue, /class="trip-step-ic k-blue"/);
  assert.match(blue, /class="chip-btn job-chip k-blue" data-action="trip-job" data-job="j3" aria-pressed="true"/);
  // 綠色（外送）保持原本 is-deliv；橙色唔加任何 class。
  const deliv = fresh({ ...d, sessions: [ses('s2', 'j2', at('2026-12-08', '17:00'), at('2026-12-08', '21:00'), { payMode: 'perOrder', rate: null })] });
  assert.match(html(deliv, '2026-12-08'), /class="trip-group is-work-group is-deliv" data-trip-group="work"/);
  const orange = fresh({ ...d, sessions: [ses('s1', 'j1', at('2026-12-08', '09:00'), at('2026-12-08', '17:00'))] });
  assert.match(html(orange, '2026-12-08'), /class="trip-group is-work-group" data-trip-group="work"/);
});

// ---------- P2 整趟面板 ----------

// 同 trip.test 一樣：夜班 20:58 → 09:04，出門 20:12，到家 09:50。
function nightTrip(extra = {}) {
  return fresh({
    jobs: [J('j', '夜班', 'work')],
    sessions: [ses('s1', 'j', at('2026-11-13', '20:58'), at('2026-11-14', '09:04'), extra)],
    journeys: [{ id: 'jr', sessionId: 's1', out: at('2026-11-13', '20:12'), ride: null, arrive: null, leave: null, ride2: null, home: at('2026-11-14', '09:50') }]
  });
}
const TRIP_NOW = at('2026-11-14', '12:00');
const tripHTML = (d, patch = {}) => sheetView({ data: d, now: TRIP_NOW, ui: { sheet: { ...openTripSheet(d, '2026-11-13', TRIP_NOW), ...patch } } });

test('P2：整趟面板頂部縮細：日期格預設收埋，撳「改日期」先打開；日期唔係當日／隔天就自動打開', () => {
  const d = nightTrip();
  const html = tripHTML(d);
  assert.match(html, /<header class="trip-hero">/);
  assert.match(html, /<h2 id="sheet-title" class="trip-title">整趟修改/);
  assert.match(html, /data-action="trip-date-toggle" aria-expanded="false">改日期<\/button>/);
  // 兩粒日期快捷掣、真正嘅日期格都仲喺度（只係收埋，冇刪）。
  assert.match(html, /data-action="trip-anchor-day" data-offset="0" aria-pressed="true">當日 11\/13/);
  assert.match(html, /data-action="trip-anchor-day" data-offset="1"/);
  assert.match(html, /<input type="date" name="anchor" value="2026-11-13" data-action="trip-anchor"/);
  const open = tripHTML(d, { showDate: true });
  assert.match(open, /<header class="trip-hero is-date-open">/);
  assert.match(open, /aria-expanded="true">收起日期<\/button>/);
  // 第一格日期係兩日前（唔係當日、唔係夜班隔天）：自動打開，唔使自己撳。
  assert.match(tripHTML(d, { anchor: '2026-11-11' }), /<header class="trip-hero is-date-open">/);
  // 自己撳過「收起日期」：之後重畫都跟你揀，唔會自己彈返出嚟。
  const closed = tripHTML(d, { anchor: '2026-11-11', showDate: false });
  assert.match(closed, /<header class="trip-hero">/);
  assert.match(closed, /aria-expanded="false">改日期<\/button>/);
  // 啱啱成趟搬咗日：一定打開，搬咗幾多日嘅說明要見到。
  const moved = tripHTML(d, { anchor: '2026-11-14', anchorShifted: true, anchorShiftNote: '成趟會一齊推後 1 日；只改一格請直接改那格' });
  assert.match(moved, /<header class="trip-hero is-date-open">/);
  assert.match(moved, /<small class="trip-shift-note" role="status">成趟會一齊推後 1 日；只改一格請直接改那格<\/small>/);
});

test('P2：揀趟次、揀工作縮成一行摘要（撳「改」打開）；打開咗會記住', () => {
  const d = nightTrip();
  const html = tripHTML(d);
  assert.match(html, /<details class="trip-pick" data-sheet-open="showPick"><summary><span class="trip-pick-sum">趟次 <strong>20:58–09:04<\/strong><\/span><span class="trip-pick-edit" aria-hidden="true">改<\/span><\/summary>/);
  // 選擇掣全部仲喺入面。
  assert.match(html, /data-action="trip-pick" data-sid="s1"/);
  assert.match(html, /data-action="trip-pick" data-new="1"/);
  // 搬咗入內容區，唔再霸住頂部。
  assert.ok(html.indexOf('class="trip-pick"') > html.indexOf('class="sheet-body trip-body"'));
  assert.match(tripHTML(d, { showPick: true }), /data-sheet-open="showPick" open>/);
  // 兩份工：摘要多一句「工作」。
  const two = fresh({ ...d, jobs: [...d.jobs, J('k', '外送', 'deliv')] });
  assert.match(tripHTML(two), /趟次 <strong>20:58–09:04<\/strong><span class="trip-sum-sep"> · <\/span>工作 <strong>夜班<\/strong>/);
});

test('P2：底部「儲存整趟」旁邊有一行短合計；詳細合計留喺內容區', () => {
  const html = tripHTML(nightTrip());
  assert.match(html, /<div class="trip-sum-line" data-trip-sum-line aria-live="polite">去 <strong>46m<\/strong><span class="trip-sum-sep"> · <\/span>班 <strong>12h 06m<\/strong><span class="trip-sum-sep"> · <\/span>回 <strong>46m<\/strong><\/div><button class="btn btn-ink btn-lg trip-submit" type="submit">儲存整趟<\/button>/);
  assert.match(html, /data-trip-sum>[\s\S]*去程 <strong>46m<\/strong> · 上班 <strong>12h 06m<\/strong> · 回程 <strong>46m<\/strong>/);
  // 有班內休息：短合計用淨工時。
  const brk = tripHTML(nightTrip({ breaks: [{ start: at('2026-11-14', '01:00'), end: at('2026-11-14', '01:30') }] }));
  assert.match(brk, /data-trip-sum-line aria-live="polite">去 <strong>46m<\/strong><span class="trip-sum-sep"> · <\/span>班 <strong>11h 36m<\/strong>/);
});

test('P2：短合計：未填就提你填頭尾；時間有錯就用紅字講原因', () => {
  assert.equal(tripSumLine({ error: null, summary: { go: null, work: null, back: null } }), '<span class="muted">填頭尾就計到用咗幾耐</span>');
  assert.equal(tripSumLine({ error: { reason: 'empty' }, summary: { go: null, work: null, back: null } }), '<span class="muted">填頭尾就計到用咗幾耐</span>');
  const err = { reason: 'future', step: 'home' };
  assert.equal(tripSumLine({ error: err, summary: {} }), `<span class="c-danger">${tripErrorText(err)}</span>`);
  assert.match(tripSumLine({ error: null, summary: { go: 52 * MIN, work: null, back: null } }), /^去 <strong>52m<\/strong>$/);
});

// ---------- P9 只存本機、備份提醒、「我的」入口 ----------

test('P9：冇開同步：灰點＋「只存本機」，唔再係綠點（好似已經安全咗）；已同步就唔使寫字', () => {
  const off = syncSummary({ status: 'off' });
  assert.equal(off.tone, 'off');
  assert.equal(off.short, '只存本機');
  assert.equal(off.local, true);
  assert.deepEqual(off.actions, ['signin', 'settings']);
  assert.match(off.detail, /匯出備份/);
  assert.equal(syncSummary({ status: 'cloud', user: {} }).local, undefined);
  const d = threeJobs();
  const wd = currentWorkday(d, NOW);
  const local = todayView({ data: d, now: NOW, ui: {}, wd, isDesktop: false, sync: { state: { status: 'off' }, status: {} } });
  assert.match(local, /class="sync-chip has-label"[^>]*>.*<span class="sync-chip-text">只存本機<\/span><i class="dot is-off"/);
  const cloud = todayView({ data: d, now: NOW, ui: {}, wd, isDesktop: false, sync: { state: { status: 'cloud', user: {} }, status: {} } });
  assert.match(cloud, /class="sync-chip"/);
  assert.doesNotMatch(cloud, /sync-chip-text/);
});

test('P9：備份提醒：只存本機、超過 14 日冇匯出先提；匯出咗重新計；「7 日後再提醒」真係 7 日', () => {
  assert.equal(BACKUP_EVERY, 14 * DAY);
  assert.equal(BACKUP_SNOOZE, 7 * DAY);
  assert.equal(backupReminder({}, NOW), null, '唔知幾時開始用：唔提');
  assert.equal(backupReminder(null, NOW), null);
  assert.equal(backupReminder({ firstSeen: NOW - 13 * DAY }, NOW), null, '13 日：未到');
  assert.deepEqual(backupReminder({ firstSeen: NOW - 14 * DAY }, NOW), { days: 14, never: true, since: NOW - 14 * DAY });
  const last = NOW - 20 * DAY - 5 * HOUR;
  assert.deepEqual(backupReminder({ firstSeen: NOW - 100 * DAY, lastExport: last }, NOW), { days: 20, never: false, since: last });
  assert.equal(backupReminder({ firstSeen: NOW - 100 * DAY, lastExport: NOW - 2 * DAY }, NOW), null, '兩日前先匯出過');
  // 暫不提醒：期間唔出，過咗就再出（唔會每次開 App 都彈）。
  assert.equal(backupReminder({ firstSeen: NOW - 30 * DAY, snoozeUntil: NOW + 1 }, NOW), null);
  assert.ok(backupReminder({ firstSeen: NOW - 30 * DAY, snoozeUntil: NOW }, NOW));
  // 有登入同步、或者喺「我的」閂咗備份提醒：唔提。
  assert.equal(backupReminder({ firstSeen: NOW - 30 * DAY }, NOW, { local: false }), null);
  assert.equal(backupReminder({ firstSeen: NOW - 30 * DAY }, NOW, { enabled: false }), null);
});

test('P9：備份提醒喺「需要補的紀錄」最尾一行：主掣「匯出備份」、細連結「7 日後再提醒」', () => {
  const d = threeJobs();
  const card = pendingCard(d, NOW, { backup: { days: 20, never: false } });
  assert.match(card, /<strong>已經 20 日冇匯出備份<\/strong><span>紀錄只存喺呢部裝置 · <button type="button" class="link-inline todo-link" data-action="backup-snooze">7 日後再提醒<\/button><\/span>/);
  assert.match(card, /class="btn btn-soft btn-sm act-backup" data-action="export-json">匯出備份<\/button>/);
  assert.match(pendingCard(d, NOW, { backup: { days: 15, never: true } }), /<strong>仲未匯出過備份<\/strong>/);
  assert.doesNotMatch(pendingCard(d, NOW, {}), /export-json/);
  // 唔急：排喺其他要補嘅嘢後面；多過 3 項就收入「再看 N 項」。
  const busy = fresh({ ...d, meals: [meal('m1', '早餐', NOW - 3 * HOUR, false), meal('m2', '午餐', NOW - 26 * HOUR, false), meal('m3', '晚餐', NOW - 20 * HOUR, false)] });
  const many = pendingCard(busy, NOW, { backup: { days: 20, never: false } });
  const [shown, more] = many.split('<details class="todo-more"');
  assert.doesNotMatch(shown, /export-json/);
  assert.match(more, /data-action="export-json"/);
  // 一筆紀錄都未有：冇嘢要備份，照舊顯示「開始記第一筆」。
  assert.doesNotMatch(pendingCard(fresh({}), NOW, { backup: { days: 15, never: true } }), /export-json/);
  // 今天頁由 ctx.backup 帶入。
  const wd = currentWorkday(d, NOW);
  assert.match(todayView({ data: d, now: NOW, ui: {}, wd, isDesktop: false, backup: { days: 20, never: false } }), /已經 20 日冇匯出備份/);
  assert.doesNotMatch(todayView({ data: d, now: NOW, ui: {}, wd, isDesktop: false }), /匯出備份<\/button>/);
});

test('P9：手機每頁右上角都有「我的」入口（我的頁自己就唔使）', () => {
  assert.match(pageHead('時間線', '副題'), /^<header class="page-head has-me">.*<a class="avatar page-me" href="#\/settings" aria-label="我的：設定與資料">/);
  const self = pageHead('我的', '副題', '', { me: false });
  assert.doesNotMatch(self, /page-me|has-me/);
  const d = threeJobs();
  const wd = currentWorkday(d, NOW);
  const pages = {
    timeline: timelineView({ data: d, now: NOW, ui: { tlMode: 'workday' }, wd }),
    week: weekView({ data: d, now: NOW, ui: { weekOffset: 0, weekMode: 'workday' }, wd }),
    sleep: sleepView({ data: d, now: NOW, ui: {}, wd, isDesktop: false }),
    meals: mealsView({ data: d, now: NOW, ui: {}, wd }),
    stats: statsView({ data: d, now: NOW, ui: { statsPeriod: 'week', statsOffset: 0 }, isDesktop: false })
  };
  for (const [name, html] of Object.entries(pages)) assert.equal(count(html, 'class="avatar page-me"'), 1, name);
  assert.equal(count(settingsView({ data: d, ui: {} }), 'page-me'), 0);
  // 今天頁本身已經有，唔會出兩個。
  assert.equal(count(todayView({ data: d, now: NOW, ui: {}, wd, isDesktop: false }), 'href="#/settings"'), 1);
});

test('P9：電腦版側欄次序同手機底部分頁一樣（今天、時間線、班表、用餐、睡眠、統計）', () => {
  const src = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  const side = JSON.parse(src.match(/const SIDEBAR = (\[[^\]]*\]);/)[1].replace(/'/g, '"'));
  const tabLine = src.match(/const TABBAR = \[(.*)\];/)[1];
  const tabs = [...tabLine.matchAll(/\['([^']*)'/g)].map((m) => m[1]).filter((r) => r !== '+');
  assert.deepEqual(side, ['today', 'timeline', 'week', 'meals', 'sleep', 'stats']);
  assert.deepEqual(side, tabs);
});

// ---------- P14 用字 ----------

test('P14：時長一律寫「Xh Ym」：唔夠 1 個鐘就只寫分鐘', () => {
  assert.equal(fmtDur(52 * MIN), '52m');
  assert.equal(fmtDur(9 * HOUR + 28 * MIN), '9h 28m');
  assert.equal(fmtDur(2 * HOUR + 5 * MIN), '2h 05m');
  assert.equal(fmtDur(3 * HOUR), '3h 00m');
  assert.equal(fmtDur(0), '0m');
  assert.equal(fmtDur(29.6 * MIN), '30m');
  assert.equal(fmtDur(null), '—');
  assert.equal(fmtDur(NaN), '—');
  assert.equal(fmtDurLong(3 * HOUR + 52 * MIN), '3h 52m', '長版同短版一樣，唔再有「3 小時 52 分」');
});

test('P14：畫面字一律用「瞓醒」「已核對」：程式（註解以外）冇起床／起身／已驗證／已對照', () => {
  const dirs = ['../js/', '../js/views/'];
  const files = dirs.flatMap((dir) => readdirSync(new URL(dir, import.meta.url)).filter((f) => f.endsWith('.js')).map((f) => new URL(dir + f, import.meta.url)));
  files.push(new URL('../sw.js', import.meta.url), new URL('../index.html', import.meta.url));
  const bad = [];
  for (const f of files) {
    readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
      const t = line.trim();
      if (t.startsWith('//') || t.startsWith('*') || t.startsWith('/*') || t.startsWith('<!--')) return;
      const code = line.replace(/\s\/\/\s.*$/, '');
      if (/起床|起身|已驗證|已對照/.test(code)) bad.push(`${f.pathname.split('/ontime/')[1]}:${i + 1}`);
    });
  }
  assert.ok(files.length > 15, '要真係掃到檔案');
  assert.deepEqual(bad, []);
  // 新字真係用咗。
  const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
  assert.match(read('../js/views/today.js'), /瞓醒喇 · 現在/);
  assert.match(read('../js/views/sleep.js'), /瞓醒喇 · 現在/);
  assert.match(read('../js/ui.js'), /已核對/);
  assert.match(read('../js/views/sheet.js'), /已核對追蹤 App/);
});
