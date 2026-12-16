// 2.51（第 4 批 B，第 3 部份）其他分頁：
// P10 睡眠頁用主睡眠（午睡唔搶位）、計畫預設最常見時段、日期只寫一次；
// P6 用餐頁未到時間嘅計畫收埋做精簡列表（⋯ 入面提早確認／改時間／取消）；
// P7 班表頁分「一週作息／排班」、工作簡稱、月曆字至少 12px；
// P11 統計頁日曆日收入「進階」、匯出淡色、篩選一行；P13 我的 › 資料與備份三個摺疊區；
// P12 補完：矮手機今天頁次要掣同「補登其他時間」排同一行。
// 每項都驗「功能冇少」：舊掣、舊動作仍然喺度，只係搬位或者收埋。
// 執行：npm test（時區已由 tests/_tz.mjs 統一設定）
import './_tz.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { emptyData, replaceAll, get, undo } from '../js/store.js';
import { at, addDays, dateKey, HOUR, MIN, DAY, fmtTime } from '../js/time.js';
import { autoJobShort, jobShort, JOB_SHORT_MIN, JOB_SHORT_MAX, isLongSleep, LONG_SLEEP_MS, MAIN_SLEEP_MS, mainSleeps, sleepToReuse, typicalSleepSlot, currentWorkday, sleepWorkday } from '../js/logic.js';
import { confirmMeal, saveJob, parseBackup } from '../js/actions.js';
import { todayView } from '../js/views/today.js';
import { weekView } from '../js/views/week.js';
import { sleepView } from '../js/views/sleep.js';
import { mealsView, PLAN_SHOW } from '../js/views/meals.js';
import { statsView } from '../js/views/stats.js';
import { settingsView, lastExportText } from '../js/views/settings.js';
import { sheetView } from '../js/views/sheet.js';

const count = (html, s) => html.split(s).length - 1;
const J = (id, name, color, extra = {}) => ({ id, name, color, payMode: 'hourly', rate: 20, ...extra });
const ses = (id, jobId, a, b, extra = {}) => ({ id, jobId, shiftId: null, start: a, end: b, breaks: [], payMode: 'hourly', rate: 20, income: null, orders: null, note: '', ...extra });
const slp = (id, a, b, extra = {}) => ({ id, start: a, end: b, planStart: null, planEnd: null, note: '', ...extra });
const plan = (id, a, b) => ({ id, start: null, end: null, planStart: a, planEnd: b, note: '' });
const meal = (id, name, t, confirmed, extra = {}) => ({ id, name, place: '', note: '', start: t, end: null, confirmed, ...extra });
const shift = (id, jobId, a, b) => ({ id, jobId, start: a, end: b });
const fresh = (d) => { replaceAll({ ...emptyData(), ...d }, { tombstone: false }); return get(); };
const LONG = 'Mississauga 物流倉 夜更分揀（長工）';
const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const css = readFileSync(new URL('../css/app.css', import.meta.url), 'utf8').replace(/\r\n/g, '\n');

// ---------- P7 工作簡稱 ----------

test('P7 簡稱：唔填就自動 —— 中文開頭取頭 4 個中文字；英文開頭取第一個字（太長截到 7 個加「…」）', () => {
  assert.equal(autoJobShort(LONG), 'Mississ…');
  assert.equal(autoJobShort('外送 Uber Eats／DoorDash'), '外送');
  assert.equal(autoJobShort('週末活動場地搬運臨時工（有得做先通知）'), '週末活動');
  assert.equal(autoJobShort('私人補習（中學數學）'), '私人補習');
  assert.equal(autoJobShort('Uber Eats'), 'Uber');
  assert.equal(autoJobShort('7-11 夜更'), '7-11');
  assert.equal(autoJobShort("McDonald's"), 'McDonal…');
  assert.equal(autoJobShort('Deliveroo'), 'Deliver…', '9 個字母超過 8 個就截');
  assert.equal(autoJobShort('Costco12'), 'Costco12', '啱啱 8 個唔截');
  assert.equal(autoJobShort(''), '工作');
  assert.equal(autoJobShort('   '), '工作');
  assert.equal(autoJobShort(null), '工作');
  assert.equal(JOB_SHORT_MIN, 2);
  assert.equal(JOB_SHORT_MAX, 6);
});

test('P7 簡稱：有填就用自己填嘅（前後空白唔計）；清空就返去自動', () => {
  assert.equal(jobShort({ name: LONG, short: '物流倉' }), '物流倉');
  assert.equal(jobShort({ name: LONG, short: '  物流倉 ' }), '物流倉');
  assert.equal(jobShort({ name: LONG, short: '' }), 'Mississ…');
  assert.equal(jobShort({ name: LONG }), 'Mississ…');
  assert.equal(jobShort(null), '工作');
});

test('P7 簡稱：儲存工作會保留簡稱；備份還原都唔會丟', () => {
  fresh({ jobs: [J('j1', LONG, 'work')] });
  saveJob({ id: 'j1', name: LONG, short: '物流倉', color: 'work', payMode: 'hourly', rate: 21.5 });
  assert.equal(get().jobs[0].short, '物流倉');
  assert.equal(get().jobs[0].rate, 21.5, '其他欄位照存');
  const back = parseBackup(JSON.stringify({ app: 'ONTIME', data: get() }));
  assert.equal(back.jobs[0].short, '物流倉');
  saveJob({ id: 'j1', name: LONG, short: '', color: 'work', payMode: 'hourly', rate: 21.5 });
  assert.equal(jobShort(get().jobs[0]), 'Mississ…', '清空簡稱就返去自動');
});

// ---------- P10 睡眠：主睡眠、計畫預設、日期只寫一次 ----------

const SNOW = at('2026-12-10', '15:40');
// 夜班：每日朝早瞓到下晝（08:31–15:02），最近一日 18:50 再小睡 36 分鐘。工作日由夜班決定（前一晚開工）。
function nightSleeper(extra = {}) {
  const sessions = [];
  const sleeps = [];
  for (let i = 1; i <= 7; i++) {
    const k = addDays('2026-12-10', -i);
    sessions.push(ses(`w${i}`, 'j1', at(addDays(k, -1), '21:00'), at(k, '07:00')));
    sleeps.push(slp(`m${i}`, at(k, i === 3 ? '08:40' : '08:31'), at(k, '15:02')));
  }
  sleeps.push(slp('nap', at('2026-12-09', '18:50'), at('2026-12-09', '19:26')));
  return fresh({ jobs: [J('j1', '倉庫', 'work')], sessions, sleeps, ...extra });
}

test('P10 主睡眠：瞓夠 3 個鐘先算（同「瞓醒喇」嘅「同上次一樣」一樣）；自己勾咗「當作分界」嘅短睡眠都算', () => {
  assert.equal(LONG_SLEEP_MS, 3 * HOUR);
  assert.equal(MAIN_SLEEP_MS, 4 * HOUR, '工作日分界仍然係 4 個鐘，兩樣唔好混埋');
  const t = at('2026-12-09', '08:00');
  assert.ok(isLongSleep({ start: t, end: t + 3 * HOUR }));
  assert.ok(!isLongSleep({ start: t, end: t + 3 * HOUR - MIN }));
  assert.ok(isLongSleep({ start: t, end: t + HOUR, mainSleep: true }));
  assert.ok(!isLongSleep({ start: t, end: null }), '未瞓醒唔算');
  assert.ok(!isLongSleep({ start: null, end: null, planStart: t, planEnd: t + 8 * HOUR }), '計畫唔算');
  const d = nightSleeper();
  assert.deepEqual(mainSleeps(d, 2).map((s) => s.id), ['m1', 'm2'], '36 分鐘午睡唔會排第一');
  assert.ok(!mainSleeps(d).some((s) => s.id === 'nap'));
});

test('P10 計畫預設：最近 7 次主睡眠最常見嘅時段（半個鐘一格），執到 15 分鐘；冇主睡眠就冇預設', () => {
  const d = nightSleeper();
  assert.deepEqual(typicalSleepSlot(d), { start: '08:30', end: '15:00', ms: 390 * MIN, count: 7, of: 7 });
  // 最近 2 晚改咗 23:00 瞓：08:30 嗰格仲係最多（5 次），所以仍然用 08:30。
  const mix = fresh({
    sleeps: [
      ...[1, 2].map((i) => slp(`n${i}`, at(addDays('2026-12-10', -i), '23:00'), at(addDays('2026-12-10', 1 - i), '07:00'))),
      ...[3, 4, 5, 6, 7].map((i) => slp(`d${i}`, at(addDays('2026-12-10', -i), '08:31'), at(addDays('2026-12-10', -i), '15:02')))
    ]
  });
  assert.equal(typicalSleepSlot(mix).start, '08:30');
  assert.equal(typicalSleepSlot(mix).count, 5);
  // 打和：揀最近嗰格。
  const tie = fresh({ sleeps: [slp('a', at('2026-12-09', '23:00'), at('2026-12-10', '07:00')), slp('b', at('2026-12-08', '08:30'), at('2026-12-08', '15:00'))] });
  assert.equal(typicalSleepSlot(tie).start, '23:00');
  assert.equal(typicalSleepSlot(tie).end, '07:00', '跨午夜：結束時間照計');
  assert.equal(typicalSleepSlot(fresh({ sleeps: [slp('nap', at('2026-12-09', '18:50'), at('2026-12-09', '19:26'))] })), null, '得午睡就冇預設');
  assert.equal(typicalSleepSlot(fresh({})), null);
});

test('P10 睡眠頁頂：大字係上一次主睡眠；之後嘅小睡用細字講；「瞓醒咗」由最後一次瞓醒計', () => {
  const d = nightSleeper();
  const html = sleepView({ data: d, now: SNOW, ui: { drafts: {} }, wd: currentWorkday(d, SNOW), isDesktop: false });
  assert.match(html, /<span class="sh-label">上一次主睡眠<\/span><span class="sh-big">6<small>h<\/small> 31<small>m<\/small><\/span>/);
  assert.match(html, /<span class="sh-sub">週三 12\/9 08:31 → 15:02 · 之後小睡 36m（18:50） · 瞓醒咗 20h 14m<\/span>/);
  // 冇午睡：照叫「上一次睡眠」。
  const plain = fresh({ sleeps: [slp('a', at('2026-12-09', '23:00'), at('2026-12-10', '07:00'))] });
  const p = sleepView({ data: plain, now: SNOW, ui: { drafts: {} }, wd: '2026-12-09', isDesktop: false });
  assert.match(p, /<span class="sh-label">上一次睡眠<\/span>/);
  assert.match(p, /週三 12\/9 23:00 → 週四 07:00 · 瞓醒咗 8h 40m/);
  // 兩次小睡：講次數同總共。
  const two = nightSleeper();
  two.sleeps.push(slp('nap2', at('2026-12-10', '09:00'), at('2026-12-10', '09:20')));
  const t2 = sleepView({ data: fresh(two), now: SNOW, ui: { drafts: {} }, wd: '2026-12-09', isDesktop: false });
  assert.match(t2, /之後小睡 2 次，共 56m/);
});

test('P10 睡眠計畫卡：下一次計畫寫喺標題（撳筆仔改）；下面清單唔再重複；「沿用」用主睡眠', () => {
  const d = nightSleeper({ });
  d.sleeps.push(plan('p1', at('2026-12-11', '08:30'), at('2026-12-11', '15:00')), plan('p2', at('2026-12-12', '23:00'), at('2026-12-13', '07:00')));
  const data = fresh(d);
  const html = sleepView({ data, now: SNOW, ui: { drafts: {} }, wd: '2026-12-09', isDesktop: false });
  assert.match(html, /<h2 class="card-title">週五 12\/11 08:30 → 15:00<\/h2><\/div><button type="button" class="icon-btn icon-btn-sm" data-action="sleep-open" data-id="p1" aria-label="修改下一次計畫">/);
  assert.doesNotMatch(html, /<li class="row-click" data-action="sleep-open" data-id="p1">/, '下一次計畫唔會喺清單再出現');
  assert.match(html, /<li class="row-click" data-action="sleep-open" data-id="p2">.*週六 12\/12 23:00 → 週日 12\/13 07:00/s, '之後嘅計畫照列');
  assert.match(html, /data-action="sleep-reuse">沿用最近一次主睡眠 08:31–15:02<\/button>/);
  assert.match(html, /data-action="plan-clock">設定睡眠計畫<\/button>/, '設定計畫掣照舊');
  // 冇計畫：標題「未設定」、有「計畫」標籤，冇筆仔。
  const none = sleepView({ data: nightSleeper(), now: SNOW, ui: { drafts: {} }, wd: '2026-12-09', isDesktop: false });
  assert.match(none, /<h2 class="card-title">未設定<\/h2><\/div><span class="chip chip-plan">計畫<\/span>/);
});

test('P10 「設定睡眠計畫」預設：用最常見嘅主睡眠時段（唔係 36 分鐘午睡）；改舊計畫照用佢自己嘅時間', () => {
  const d = nightSleeper();
  const html = sheetView({ data: d, now: SNOW, ui: { drafts: {}, sheet: { type: 'plan-clock' } } });
  assert.match(html, /name="date" value="2026-12-11"/, '08:30 已經過咗，就係聽日');
  assert.match(html, /name="start" value="08:30"/);
  assert.match(html, /name="end" value="15:00"/);
  assert.match(html, /<p class="fine">預設用你最近 7 次主睡眠最常見嘅時段（午睡唔計），可以隨便改。<\/p>/);
  assert.equal(count(html, 'type="date"'), 1);
  assert.equal(count(html, 'type="time"'), 2);
  // 改舊計畫：用計畫自己嘅日期時間，唔顯示「預設」說明。
  d.sleeps.push(plan('p2', at('2026-12-12', '23:00'), at('2026-12-13', '07:00')));
  const edit = sheetView({ data: fresh(d), now: SNOW, ui: { drafts: {}, sheet: { type: 'plan-clock', id: 'p2' } } });
  assert.match(edit, /修改睡眠計畫/);
  assert.match(edit, /name="date" value="2026-12-12"/);
  assert.match(edit, /name="start" value="23:00"/);
  assert.match(edit, /name="end" value="07:00"/);
  assert.doesNotMatch(edit, /預設用你最近/);
  assert.match(edit, /data-action="sleep-delete" data-id="p2"/, '刪除計畫掣照舊');
  // 完全冇紀錄：一個鐘後瞓、瞓 8 個鐘（舊做法）。
  const empty = sheetView({ data: fresh({}), now: SNOW, ui: { drafts: {}, sheet: { type: 'plan-clock' } } });
  assert.match(empty, /name="date" value="2026-12-10"/);
  assert.match(empty, /name="start" value="16:40"/);
  assert.match(empty, /name="end" value="00:40"/);
  assert.doesNotMatch(empty, /預設用你最近/);
});

test('P10 「沿用最近一次」：抄主睡眠（3 個鐘以上），唔會抄咗午睡；未有主睡眠就照舊抄最近一覺，個掣唔會唔見', () => {
  // 撳落去同睡眠頁個掣用同一個 helper，顯示嘅時間同實際抄嘅一定一樣。
  assert.match(app, /'sleep-reuse': \(\) => \{[\s\S]{0,260}const last = sleepToReuse\(d\);/);
  const d = nightSleeper();
  assert.equal(sleepToReuse(d).id, 'm1', '有午睡喺後面，都係抄主睡眠');
  // 只記過小睡（例如啱啱開始用）：照舊抄最近嗰一覺，掣寫「最近一次睡眠」。
  const naps = fresh({ sleeps: [slp('n1', at('2026-12-08', '13:00'), at('2026-12-08', '14:30')), slp('n2', at('2026-12-09', '18:50'), at('2026-12-09', '19:26'))] });
  assert.equal(sleepToReuse(naps).id, 'n2');
  const html = sleepView({ data: naps, now: SNOW, ui: { drafts: {} }, wd: '2026-12-09', isDesktop: false });
  assert.match(html, /data-action="sleep-reuse">沿用最近一次睡眠 18:50–19:26<\/button>/);
  // 完全冇瞓完嘅紀錄（得計畫或者進行中）：冇得沿用，掣唔出（同以前一樣）。
  const none = fresh({ sleeps: [plan('p', at('2026-12-11', '08:30'), at('2026-12-11', '15:00')), slp('open', at('2026-12-10', '14:00'), null)] });
  assert.equal(sleepToReuse(none), null);
  assert.doesNotMatch(sleepView({ data: none, now: SNOW, ui: { drafts: {} }, wd: '2026-12-10', isDesktop: false }), /data-action="sleep-reuse"/);
});

test('P10 最近的睡眠：日期只寫一次 —— 夜班朝早瞓、下晝醒只寫一次；跨午夜先寫瞓醒日期；讀屏標籤照讀齊', () => {
  const d = nightSleeper();
  d.sleeps.push(slp('x', at('2026-12-02', '23:00'), at('2026-12-03', '07:00')));
  const data = fresh(d);
  const wd = sleepWorkday(data.sleeps.find((s) => s.id === 'm2'), data);
  assert.equal(wd, '2026-12-07', '前提：12/8 朝早嗰覺屬於 12/7 夜班嘅工作日');
  const phone = sleepView({ data, now: SNOW, ui: { drafts: {} }, wd: '2026-12-09', isDesktop: false });
  const row = (id) => phone.match(new RegExp(`data-id="${id}"[\\s\\S]*?</button></li>`))[0];
  assert.match(row('m2'), /<strong>週一 12\/7<\/strong><small>工作日<\/small>/);
  assert.match(row('m2'), /<strong>08:31 → 15:02<\/strong><small>入睡 週二 12\/8<\/small>/);
  assert.doesNotMatch(row('m2'), /瞓醒 週二 12\/8/, '同一日唔講兩次');
  assert.match(row('m2'), /aria-label="修改睡眠：週二 12\/8 08:31 到 週二 12\/8 15:02，6h 31m"/, '讀屏照讀齊');
  assert.match(row('nap'), /<strong>18:50 → 19:26<\/strong><span class="rec-dur">|<strong>18:50 → 19:26<\/strong><\/span>/);
  const desk = sleepView({ data, now: SNOW, ui: { drafts: {} }, wd: '2026-12-09', isDesktop: true });
  const tr = desk.match(/<tr class="row-click" data-action="sleep-open" data-id="m2">[\s\S]*?<\/tr>/)[0];
  assert.match(tr, /<td>週二 12\/8 08:31<\/td>\s*<td>15:02<\/td>/);
});

// ---------- P6 用餐：未到時間嘅計畫收埋 ----------

const MNOW = at('2026-12-10', '12:10');
function mealData() {
  const up = [['u1', '晚餐', '2026-12-10', '18:00'], ['u2', '午餐', '2026-12-11', '12:00'], ['u3', '晚餐', '2026-12-11', '18:00'], ['u4', '午餐', '2026-12-12', '12:00'],
    ['u5', '晚餐', '2026-12-12', '18:00'], ['u6', '午餐', '2026-12-13', '12:00'], ['u7', '晚餐', '2026-12-13', '18:00']];
  return fresh({
    meals: [
      meal('c1', '早餐', at('2026-12-10', '07:30'), true),
      meal('o1', '舊早餐', at('2026-12-10', '08:00'), false),
      meal('d1', '午餐', at('2026-12-10', '12:00'), false),
      ...up.map(([id, n, k, t]) => meal(id, n, at(k, t), false, { place: id === 'u1' ? '公司' : '' }))
    ]
  });
}

test('P6 到咗時間嘅計畫：大卡問「吃了沒？」（已經吃了／沒有吃／改時間）；超過 3 個鐘嘅唔再彈卡', () => {
  const d = mealData();
  const html = mealsView({ data: d, now: MNOW, ui: { drafts: {} }, wd: '2026-12-10', isDesktop: false });
  assert.equal(count(html, 'class="card card-suggest"'), 1);
  assert.match(html, /<section class="card card-suggest" aria-label="午餐 12:00 吃了沒？">/);
  assert.match(html, /<strong class="suggest-title">午餐 12:00 吃了沒？<\/strong>/);
  assert.match(html, /<button type="button" class="btn btn-ink" data-action="meal-confirm" data-id="d1" aria-label="午餐已經吃了">已經吃了<\/button>/);
  assert.match(html, /<button type="button" class="btn btn-line" data-action="meal-delete" data-id="d1" aria-label="午餐沒有吃">沒有吃<\/button>/);
  assert.match(html, /data-action="meal-open" data-id="d1">時間唔啱？改時間<\/button>/);
  assert.doesNotMatch(html, /data-action="meal-confirm" data-id="o1"/, '08:00 嗰餐已過 3 個鐘：喺列表見到，唔再彈卡');
  assert.match(html, /data-action="meal-open" data-id="o1"/, '舊計畫仍然喺工作日列表，可以撳入去改');
});

test('P6 未到時間嘅計畫：一張「之後的計畫」卡，每餐一行；唔會用大掣問「確認已吃」；頭 5 個之後收埋', () => {
  const d = mealData();
  const html = mealsView({ data: d, now: MNOW, ui: { drafts: {} }, wd: '2026-12-10', isDesktop: false });
  assert.match(html, /<section class="card card-flush plan-card" aria-label="之後的計畫">/);
  assert.match(html, /<span class="count-pill">7 個<\/span>/);
  assert.equal(PLAN_SHOW, 5);
  assert.equal(count(html, '<li class="plan-row'), 7);
  assert.match(html, /<details class="plan-more-fold" data-pref="mealPlansMore"><summary>之後再有 2 個<\/summary>/);
  assert.match(html, /<button type="button" class="plan-main" data-action="meal-open" data-id="u1" aria-label="修改計畫：晚餐 週四 12\/10 18:00">/);
  assert.match(html, /<span class="plan-when"><strong>18:00<\/strong><small>週四 12\/10<\/small><\/span>\s*<span class="plan-what"><strong>晚餐<\/strong><small>公司<\/small><\/span>/);
  assert.match(html, /<button type="button" class="icon-btn plan-more" data-action="row-menu" data-key="meal:u1" aria-expanded="false" aria-label="晚餐 18:00：更多">/);
  for (let i = 1; i <= 7; i++) assert.doesNotMatch(html, new RegExp(`data-action="meal-confirm"[^>]*data-id="u${i}"`), `u${i} 未到時間，唔會一開頁就問`);
  assert.doesNotMatch(html, /plan-acts/, '⋯ 預設收埋');
  assert.doesNotMatch(html, /確認已吃/);
});

test('P6 ⋯ 打開：提早確認（記低現在）、改時間、取消這個計畫；只開一行；收埋咗嗰 2 個打開時個摺疊會自己打開', () => {
  const d = mealData();
  const html = mealsView({ data: d, now: MNOW, ui: { drafts: {}, rowMenu: 'meal:u2' }, wd: '2026-12-10', isDesktop: false });
  assert.equal(count(html, 'class="plan-acts"'), 1);
  assert.match(html, /<li class="plan-row is-open">/);
  assert.match(html, /data-key="meal:u2" aria-expanded="true" aria-controls="pm-u2"/);
  assert.match(html, /<div class="plan-acts" id="pm-u2" role="group" aria-label="午餐 12:00">/);
  assert.match(html, /<button type="button" class="btn btn-soft btn-sm" data-action="meal-confirm" data-now="1" data-id="u2">提早確認（記低現在）<\/button>/);
  assert.match(html, /<button type="button" class="btn btn-line btn-sm" data-action="meal-open" data-id="u2">改時間<\/button>/);
  assert.match(html, /<button type="button" class="btn btn-text-danger btn-sm" data-action="meal-delete" data-id="u2">取消這個計畫<\/button>/);
  const rest = mealsView({ data: d, now: MNOW, ui: { drafts: {}, rowMenu: 'meal:u7' }, wd: '2026-12-10', isDesktop: false });
  assert.match(rest, /<details class="plan-more-fold" data-pref="mealPlansMore" open>/);
  const pref = mealsView({ data: d, now: MNOW, ui: { drafts: {}, mealPlansMore: true }, wd: '2026-12-10', isDesktop: false });
  assert.match(pref, /data-pref="mealPlansMore" open>/, '記住上次打開咗');
});

test('P6 排位：手機＝到時間 → 工作日紀錄 → 之後的計畫 → 補記；電腦＝左邊紀錄、右邊計畫＋表單', () => {
  const d = mealData();
  const phone = mealsView({ data: d, now: MNOW, ui: { drafts: {} }, wd: '2026-12-10', isDesktop: false });
  const at_ = (h, s) => h.indexOf(s);
  const seq = ['card-suggest', 'data-action="wd-shift"', 'class="rec-list"', 'plan-card', 'aria-label="補記或安排一餐"'].map((s) => at_(phone, s));
  assert.ok(seq.every((x) => x > 0));
  assert.deepEqual([...seq].sort((a, b) => a - b), seq);
  const desk = mealsView({ data: d, now: MNOW, ui: { drafts: {} }, wd: '2026-12-10', isDesktop: true });
  const cols = desk.split('</div><div class="stack">');
  assert.equal(cols.length, 2);
  assert.ok(cols[0].includes('card-suggest') && cols[0].includes('class="rec-list"'));
  assert.ok(cols[1].indexOf('plan-card') < cols[1].indexOf('補記或安排一餐'));
  assert.ok(!cols[0].includes('plan-card'));
});

test('P6 冇未到時間嘅計畫：唔出「之後的計畫」卡', () => {
  const d = fresh({ meals: [meal('c1', '早餐', at('2026-12-10', '07:30'), true)] });
  const html = mealsView({ data: d, now: MNOW, ui: { drafts: {} }, wd: '2026-12-10', isDesktop: false });
  assert.doesNotMatch(html, /plan-card/);
  assert.doesNotMatch(html, /card-suggest/);
});

test('P6 提早確認：一次過確認＋搬去現在；冇結束時間就繼續留空（唔作一個）；有就長度不變；復原一撳返晒轉頭', () => {
  mealData();
  const before = get().meals.find((m) => m.id === 'u1');
  confirmMeal('u1', MNOW);
  const m = get().meals.find((x) => x.id === 'u1');
  assert.equal(m.confirmed, true);
  assert.equal(m.start, MNOW);
  assert.equal(m.end, null);
  assert.ok(undo());
  const back = get().meals.find((x) => x.id === 'u1');
  assert.equal(back.start, before.start);
  assert.equal(back.confirmed, false);
  // 有結束時間：一齊搬，長度不變。
  fresh({ meals: [meal('e1', '晚餐', at('2026-12-10', '18:00'), false, { end: at('2026-12-10', '18:30') })] });
  confirmMeal('e1', MNOW);
  const e = get().meals[0];
  assert.equal(e.start, MNOW);
  assert.equal(e.end - e.start, 30 * MIN);
  // 冇 t：同以前一樣，只係確認，時間不變。
  fresh({ meals: [meal('d1', '午餐', at('2026-12-10', '12:00'), false)] });
  confirmMeal('d1');
  assert.equal(get().meals[0].start, at('2026-12-10', '12:00'));
  assert.equal(get().meals[0].confirmed, true);
});

test('P6 app：⋯ 開關記喺 ui.rowMenu（重畫唔收埋、轉頁收埋、Esc 收埋）；提早確認傳現在時間', () => {
  assert.match(app, /'row-menu': \(el\) => \{ ui\.rowMenu = ui\.rowMenu === el\.dataset\.key \? null : el\.dataset\.key; render\(\); \}/);
  assert.match(app, /if \(el\.dataset\.now\) \{ const t = nowFn\(\); act\.confirmMeal\(el\.dataset\.id, t\); toastUndo\(`已確認，記低現在 \$\{fmtTime\(t\)\}`\); return; \}/);
  assert.match(app, /ui\.sleepSaved = null;\n {2}ui\.rowMenu = null;/, '轉頁收埋');
  assert.match(app, /e\.key === 'Escape' && ui\.rowMenu/);
  assert.match(app, /mealPlansMore: 'ontime-meal-plans-more'/);
});

// ---------- P7 班表頁 ----------

const WNOW = at('2026-12-10', '12:00');
function weekData() {
  return fresh({
    jobs: [J('j1', LONG, 'work'), J('j2', '外送 Uber Eats／DoorDash', 'deliv', { short: '外送' }), J('j3', '私人補習（中學數學）', 'blue')],
    shifts: [shift('h1', 'j1', at('2026-12-08', '21:00'), at('2026-12-09', '07:00')), shift('h2', 'j3', at('2026-12-09', '17:30'), at('2026-12-09', '19:30')), shift('h3', 'j1', at('2026-12-10', '08:00'), at('2026-12-10', '16:00'))],
    sessions: [ses('s1', 'j1', at('2026-12-07', '21:00'), at('2026-12-08', '07:00')), ses('s2', 'j1', at('2026-12-10', '08:00'), null, { shiftId: 'h3' })],
    templates: [{ id: 't1', name: '', jobId: 'j1', start: '21:00', end: '07:00' }, { id: 't2', name: '外送晚市', jobId: 'j2', start: '17:00', end: '22:00' }]
  });
}
const wk = (d, ui = {}, isDesktop = false) => weekView({ data: d, now: WNOW, ui: { weekOffset: 0, weekMode: 'workday', ...ui }, wd: currentWorkday(d, WNOW), isDesktop });

test('P7 分頁：預設「一週作息」（橫條圖＋本週工時）；「排班」先有複製上一週、範本、月曆；兩邊都有同一條週導航', () => {
  const d = weekData();
  const life = wk(d);
  assert.match(life, /<div class="seg" role="group" aria-label="顯示"><button type="button" data-action="seg" data-seg="weekTab" data-value="life" aria-pressed="true">一週作息<\/button><button type="button" data-action="seg" data-seg="weekTab" data-value="plan" aria-pressed="false">排班<\/button><\/div>/);
  assert.match(life, /class="wk-grid"/);
  assert.match(life, /kpi-card wk-kpi/);
  assert.match(life, /data-seg="weekMode" data-value="workday"/, '按工作日／按日曆日照舊');
  assert.doesNotMatch(life, /cal-grid|data-action="copy-week"|tpl-list/);
  const pl = wk(d, { weekTab: 'plan' });
  assert.match(pl, /data-value="plan" aria-pressed="true">排班/);
  assert.match(pl, /<button type="button" class="btn btn-line btn-sm" data-action="copy-week" data-week="2026-12-07" aria-label="預覽：複製上一週的班表">預覽<\/button>/);
  assert.match(pl, /<strong>複製上一週的班表<\/strong><span>11\/30–12\/6 → 12\/7–12\/13 · 已有班次或休假的日子會跳過<\/span>/);
  assert.match(pl, /class="cal-grid"/);
  assert.match(pl, /data-action="batch-toggle"/, '多選日期照舊');
  assert.match(pl, /data-form="tpl-add"|class="tpl-list"/);
  assert.doesNotMatch(pl, /class="wk-grid"|wk-kpi/);
  for (const h of [life, pl]) {
    assert.match(h, /<div class="day-nav wk-nav"><button type="button" class="icon-btn" data-action="week-shift" data-dir="-1" aria-label="上一週">/);
    assert.match(h, /<strong>12\/7 – 12\/13<\/strong><span>本週<\/span>/);
    assert.match(h, /data-action="week-shift" data-dir="1" aria-label="下一週"/);
  }
  assert.match(wk(d, { weekOffset: -1 }), /<strong>11\/30 – 12\/6<\/strong><span>上一週<\/span>/);
  assert.match(wk(d, { weekOffset: 3 }), /<span>3 週後<\/span>/);
});

test('P7 排班分頁排位：手機＝複製 → 月曆 → 範本；電腦＝複製＋範本並排，月曆喺下面', () => {
  const d = weekData();
  const phone = wk(d, { weekTab: 'plan' });
  const p = ['wk-copy', 'class="card month"', 'tpl-list'].map((s) => phone.indexOf(s));
  assert.deepEqual([...p].sort((a, b) => a - b), p);
  const desk = wk(d, { weekTab: 'plan' }, true);
  assert.match(desk, /<div class="grid-1-2"><section class="card row-card wk-copy">[\s\S]*?class="tpl-list"[\s\S]*?<\/div><section class="card month"/);
});

test('P7 簡稱：色條、左欄、圖例、本週工時、月曆、範本都用簡稱；完整名稱喺 title；「預計」照寫「預計」', () => {
  const d = weekData();
  const life = wk(d, { weekMode: 'calendar' });
  assert.match(life, new RegExp(`title="${LONG} 21:00–07:00"><span>Mississ… 21:00–07:00</span>`));
  assert.match(life, /<span>Mississ… 08:00–12:00<\/span>/);
  assert.match(life, /<span>預計 12:00–16:00<\/span>/, '進行中嘅預計部份照寫「預計」');
  assert.doesNotMatch(life, /<span>Mississ… 12:00–16:00<\/span>/);
  assert.match(life, new RegExp(`<span title="${LONG}"><i class="sw k-work"></i>Mississ…</span>`));
  assert.match(life, /<span title="外送 Uber Eats／DoorDash"><i class="sw k-deliv"><\/i>外送<\/span>/, '自己填咗簡稱就用自己嘅');
  assert.match(life, /<span title="私人補習（中學數學）"><i class="sw k-blue"><\/i>私人補習<\/span>/);
  const lw = wk(d);
  assert.match(lw, new RegExp(`<span>12/8<span class="wk-day-note" title="${LONG}"> · Mississ…</span></span>`));
  assert.match(lw, /<strong class="c-lime">3<\/strong><span>Mississ… 2 · 私人補習 1<\/span>/);
  const pl = wk(d, { weekTab: 'plan' });
  assert.match(pl, new RegExp(`title="${LONG} 21:00"><span class="cal-chip-name">Mississ… </span>21:00</span>`));
  assert.match(pl, /<span class="chip chip-soft">Mississ… 2<\/span><span class="chip chip-soft">私人補習 1<\/span>/);
  assert.match(pl, /<div><strong>Mississ…<\/strong><span>21:00–07:00（隔日）<\/span><\/div>/, '範本冇名就用工作簡稱');
  assert.match(pl, /<strong>外送晚市<\/strong>/, '範本自己有名就用自己嘅');
  assert.match(pl, new RegExp(`<option value="j1">${LONG}</option>`), '揀工作嘅選單仍然寫完整名稱');
});

test('P7 有 HTML 字元嘅工作名同簡稱：兩個分頁都唔會出現未跳脫嘅 HTML', () => {
  const d = weekData();
  d.jobs[0].name = '<img src=x onerror=alert(1)>夜班';
  d.jobs[1].short = '<b>x';
  const data = fresh(d);
  for (const ui of [{}, { weekTab: 'plan' }, { weekMode: 'calendar' }]) {
    const h = wk(data, ui);
    assert.ok(!/<img src=x|<b>x/.test(h), JSON.stringify(ui));
  }
  const st = statsView({ data, now: WNOW, ui: { statsPeriod: 'week', statsOffset: 0 }, isDesktop: false });
  assert.ok(!/<img src=x|<b>x/.test(st));
});

test('P7 app：記住分頁；「#/week?tab=plan」直接去排班；今天頁「班表／排班」掣去排班分頁', () => {
  assert.match(app, /weekTab: loadPref\('ontime-week-tab'\) === 'plan' \? 'plan' : 'life'/);
  assert.match(app, /if \(el\.dataset\.seg === 'weekTab'\) savePref\('ontime-week-tab', el\.dataset\.value\);/);
  assert.match(app, /const tab = new URLSearchParams\(query\)\.get\('tab'\);/);
  assert.match(app, /history\.replaceState\(null, '', '#\/week'\);/);
  // 有下一班：「班表」；完全冇排班：「排班」。兩個都直接去排班分頁。
  const next = fresh({ jobs: [J('j1', '倉庫', 'work')], shifts: [shift('h1', 'j1', at('2026-12-11', '21:00'), at('2026-12-12', '07:00'))] });
  const t1 = todayView({ data: next, now: at('2026-12-10', '20:00'), ui: {}, wd: '2026-12-10', isDesktop: false });
  assert.match(t1, /href="#\/week\?tab=plan">班表<\/a>/);
  const none = fresh({ jobs: [J('j1', '倉庫', 'work')] });
  const t2 = todayView({ data: none, now: at('2026-12-10', '20:00'), ui: {}, wd: '2026-12-10', isDesktop: false });
  assert.match(t2, /<span>可以在「班表 › 排班」加入<\/span><\/div><a class="btn btn-soft btn-sm" href="#\/week\?tab=plan">排班<\/a>/);
  for (const h of [t1, t2]) assert.doesNotMatch(h, /href="#\/week">/);
});

test('P7 CSS：月曆字最少 12px；手機左欄唔寫工作名；範本兩欄等寬', () => {
  const block = css.slice(css.indexOf('/* 2.51（4B）P7'));
  assert.match(block, /\.cal-chip, \.cal-off, \.cal-sleep \{ font-size: 12px; \}/);
  assert.match(block, /\.cal-chip \{ padding: 2px 1px; font-size: 12px;/);
  assert.match(block, /\.cal-sleep \{ font-size: 12px;/);
  assert.match(block, /\.cal-num \{ min-width: 18px; height: 20px; font-size: 12px; \}/);
  assert.match(block, /\.wk-day-note \{ display: none; \}/);
  assert.match(block, /\.tpl-list \{ display: grid; grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/);
  // 之後再冇任何規則將月曆字改返細過 12px。
  const after = css.slice(css.indexOf('/* 2.51（4B）P7'));
  assert.doesNotMatch(after, /\.cal-(chip|sleep|off|num)[^{]*\{[^}]*font-size: (9|10|11)(\.\d+)?px/);
  // 375 闊：計畫虛線用 outline（唔食闊度）；揀咗嘅格內距少 1px 抵銷粗邊框，時間「21:00」唔會被切
  assert.match(block, /\.cal-cell \{ padding: 4px 2px; \}\n {2}\.cal-cell\.is-selected \{ padding: 3px 1px; \}/);
  assert.match(block, /\.cal-chip\.is-plan \{ border: 0; outline: 1px dashed var\(--c\); outline-offset: -1px; \}/);
});

test('P7 速度：資料多（兩年）都可以喺 0.4 秒內畫完排班分頁', () => {
  const now = at('2026-12-10', '13:35');
  const d = { ...emptyData(), jobs: [J('job', '夜班', 'work')] };
  for (let i = 600; i > 0; i--) {
    const k = addDays(dateKey(now), -i);
    const start = at(k, '21:00');
    d.sessions.push(ses(`s${i}`, 'job', start, start + 12 * HOUR));
    d.shifts.push(shift(`h${i}`, 'job', start, start + 12 * HOUR));
    d.sleeps.push(slp(`sl${i}`, start + 13 * HOUR, start + 20 * HOUR));
  }
  const t0 = performance.now();
  weekView({ data: d, now, ui: { weekOffset: 0, weekMode: 'workday', weekTab: 'plan' }, wd: currentWorkday(d, now) });
  assert.ok(performance.now() - t0 < 400);
});

// ---------- 設定：簡稱欄、資料與備份 ----------

test('P7 設定：工作表單有「簡稱（可選）」2–6 個字；改舊工作時提示自動會變咩；新增時有例子', () => {
  const d = weekData();
  const add = settingsView({ data: d, ui: {} });
  assert.match(add, /<label class="field"><span>簡稱（可選）<\/span><input name="short" value="" minlength="2" maxlength="6" placeholder="例如：物流倉、外送" aria-describedby="job-short-help"><\/label>/);
  assert.match(add, /<p class="fine" id="job-short-help">2–6 個字，月曆、色條、圖例、篩選用；唔填就自動用名稱頭幾個字。<\/p>/);
  const edit = settingsView({ data: d, ui: { jobEdit: 'j1' } });
  assert.match(edit, /name="short" value="" minlength="2" maxlength="6" placeholder="自動：Mississ…"/);
  const own = settingsView({ data: d, ui: { jobEdit: 'j2' } });
  assert.match(own, /name="short" value="外送"/);
  for (const f of ['name="name"', 'name="color"', 'name="payMode"', 'name="rate"', 'data-job-rate']) assert.match(add, new RegExp(f), `${f} 照舊`);
  assert.match(app, /if \(short && \(\[\.\.\.short\]\.length < JOB_SHORT_MIN \|\| \[\.\.\.short\]\.length > JOB_SHORT_MAX\)\)/);
  assert.match(app, /name: f\.name\.value\.trim\(\), short, color: f\.color\.value/);
});

test('P13 資料與備份：備份、還原、維護三個摺疊區（備份預設打開）；7 個動作一個都冇少', () => {
  const d = weekData();
  const html = settingsView({ data: d, ui: {} });
  assert.match(html, /<details class="set-fold" data-pref="setBackup" open><summary><h3 class="set-group">備份<\/h3><span class="set-fold-sub">仲未匯出過<\/span><\/summary>/);
  assert.match(html, /<details class="set-fold" data-pref="setRestore"><summary><h3 class="set-group">還原<\/h3>/);
  assert.match(html, /<details class="set-fold" data-pref="setMaint"><summary><h3 class="set-group">維護<\/h3>/);
  for (const a of ['export-json', 'export-full-csv', 'export-csv', 'import-json', 'temp-open', 'recovery-download', 'sleep-wd-reset']) assert.equal(count(html, `data-action="${a}"`), 1, a);
  assert.match(html, /name="importMode" value="merge" checked/);
  assert.match(html, /name="importMode" value="replace"/);
  assert.match(html, /紀錄先存在這個瀏覽器，沒有網絡也能用；/);
  assert.match(html, /請定期匯出備份或登入雲端同步|已受保護/);
  assert.match(html, /清除網站資料或換裝置前，請先匯出備份。/);
  const opened = settingsView({ data: d, ui: { setBackup: false, setRestore: true, setMaint: true } });
  assert.match(opened, /data-pref="setBackup"><summary>/);
  assert.match(opened, /data-pref="setRestore" open>/);
  assert.match(opened, /data-pref="setMaint" open>/);
  assert.match(app, /setBackup: 'ontime-set-backup', setRestore: 'ontime-set-restore', setMaint: 'ontime-set-maint'/);
  assert.match(app, /setBackup: loadPref\('ontime-set-backup'\) !== 'closed'/);
});

test('P13 「上次匯出」：今日／N 天前（按日曆日）／仲未匯出過', () => {
  const now = at('2026-12-10', '09:00');
  assert.equal(lastExportText(null, now), '仲未匯出過');
  assert.equal(lastExportText(at('2026-12-10', '00:10'), now), '上次匯出：今日');
  assert.equal(lastExportText(at('2026-12-09', '23:50'), now), '上次匯出：1 天前');
  assert.equal(lastExportText(at('2026-11-26', '12:00'), now), '上次匯出：14 天前');
  const html = settingsView({ data: fresh({}), now, ui: {}, lastExport: at('2026-12-07', '20:00') });
  assert.match(html, /<span class="set-fold-sub">上次匯出：3 天前<\/span>/);
  assert.match(app, /lastExport: store\.demoMode \? null : backupInfo\(\)\.lastExport/);
});

// ---------- P11 統計 ----------

test('P11 統計：日曆日柱狀圖收入「進階：按日曆日看」（預設收起、記住）；匯出淡色、位置不變', () => {
  const d = weekData();
  const html = statsView({ data: d, now: WNOW, ui: { statsPeriod: 'week', statsOffset: 0 }, isDesktop: true });
  assert.match(html, /<details class="card card-fold" aria-label="每個日曆日的工時" data-pref="statsCal"><summary><div><h2 class="card-title">進階：按日曆日看<\/h2>/);
  assert.match(html, /<div class="bars ">/, '柱狀圖仲喺度，只係收埋');
  assert.match(html, /這裡按實際發生的日曆日計/);
  assert.match(statsView({ data: d, now: WNOW, ui: { statsPeriod: 'week', statsOffset: 0, statsCal: true }, isDesktop: true }), /data-pref="statsCal" open>/);
  assert.match(html, /<div class="page-head-tools">[\s\S]*<button type="button" class="btn btn-line btn-sm" data-action="export-csv">/);
  assert.doesNotMatch(html, /btn-ink btn-sm" data-action="export-csv"/);
  assert.match(app, /statsCal: 'ontime-stats-cal'/);
});

test('P11 統計：篩選用簡稱排成一行（完整名稱喺 title）；手機出勤卡都用簡稱', () => {
  const d = weekData();
  d.sessions.push(ses('s9', 'j2', at('2026-12-09', '17:00'), at('2026-12-09', '22:00')));
  const data = fresh(d);
  const desk = statsView({ data, now: WNOW, ui: { statsPeriod: 'week', statsOffset: 0, statsJob: 'all' }, isDesktop: true });
  assert.match(desk, /<div class="filter-row" role="group" aria-label="只看邊份工作"><button type="button" class="btn btn-sm btn-ink" data-action="stats-job" data-id="all" aria-pressed="true" title="全部工作">全部<\/button>/);
  assert.match(desk, new RegExp(`data-action="stats-job" data-id="j1" aria-pressed="false" title="${LONG}">Mississ…</button>`));
  assert.match(desk, /data-id="j2" aria-pressed="false" title="外送 Uber Eats／DoorDash">外送<\/button>/);
  assert.match(desk, new RegExp(`<i class="sw k-work"></i>${LONG}</span>`), '電腦表格照寫完整名稱');
  const phone = statsView({ data, now: WNOW, ui: { statsPeriod: 'week', statsOffset: 0 }, isDesktop: false });
  assert.match(phone, new RegExp(`<span class="dot-label" title="${LONG}"><i class="sw k-work"></i>Mississ…</span>`));
});

// ---------- P12 補完：今天頁 ----------

test('P12 今天頁：次要掣同「補登其他時間」包埋（平時排法不變）；下一班嘅工作名可以截短', () => {
  const now = at('2026-12-10', '03:08');
  const d = fresh({
    jobs: [J('j1', LONG, 'work')],
    shifts: [shift('h1', 'j1', at('2026-12-09', '21:00'), at('2026-12-10', '07:00'))],
    sessions: [ses('s1', 'j1', at('2026-12-09', '20:52'), null, { shiftId: 'h1', breaks: [{ start: at('2026-12-10', '03:00'), end: null }] })]
  });
  const html = todayView({ data: d, now, ui: {}, wd: currentWorkday(d, now), isDesktop: false });
  assert.match(html, /<div class="status-foot"><div class="btn-row"><button type="button" class="btn btn-ghost-dark" data-action="step" data-step="clockOut">記錄下班<\/button><\/div><div class="status-links"><button type="button" class="link-ink" data-action="open-record">補登其他時間<\/button><\/div><\/div>/);
  assert.match(html, /data-action="break"[^>]*>結束休息 · 現在<\/button>/, '主掣照舊');
  const free = fresh({ jobs: [J('j1', LONG, 'work')], shifts: [shift('h1', 'j1', at('2026-12-10', '21:00'), at('2026-12-11', '07:00'))] });
  const f = todayView({ data: free, now: at('2026-12-10', '20:02'), ui: {}, wd: '2026-12-10', isDesktop: false });
  assert.match(f, new RegExp(`下一班 週四 12/10 21:00 · <span class="status-sub-job">${LONG}</span>`));
  assert.match(css, /\.status-foot \{ display: contents; \}/);
  assert.match(css, /@media \(max-width: 1023px\) and \(max-height: 700px\) \{\n {2}\.dayhero:not\(\.is-wide\):not\(\.tl-band\) \.status-foot:has\(> \.btn-row > :only-child\) \{ display: flex;/);
});
