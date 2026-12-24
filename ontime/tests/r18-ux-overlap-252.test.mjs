// 2.52.0：視覺重疊修復、程式 Bug 清理、以及 7 頁 UX 整理驗收測試。
// 執行：npm test（時區已由 tests/_tz.mjs 統一設定）
import './_tz.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { emptyData, replaceAll, get } from '../js/store.js';
import { at, HOUR, MIN, fmtTime } from '../js/time.js';
import { currentWorkday, tripState, workdayEvents } from '../js/logic.js';
import { tripWorkBreakMs, missingSleepDays } from '../js/planning.js';
import { todayView } from '../js/views/today.js';
import { weekView } from '../js/views/week.js';
import { mealsView } from '../js/views/meals.js';
import { statsView } from '../js/views/stats.js';
import { timelineView } from '../js/views/timeline.js';
import { settingsView } from '../js/views/settings.js';
import { sheetView } from '../js/views/sheet.js';

const count = (html, s) => html.split(s).length - 1;
const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const sync = readFileSync(new URL('../js/sync.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const css = readFileSync(new URL('../css/app.css', import.meta.url), 'utf8').replace(/\r\n/g, '\n');

const J = (id, name, color, extra = {}) => ({ id, name, color, payMode: 'hourly', rate: 20, ...extra });
const ses = (id, jobId, a, b, extra = {}) => ({ id, jobId, shiftId: null, start: a, end: b, breaks: [], payMode: 'hourly', rate: 20, income: null, orders: null, note: '', ...extra });
const slp = (id, a, b, extra = {}) => ({ id, start: a, end: b, planStart: null, planEnd: null, note: '', ...extra });
const meal = (id, name, t, confirmed, extra = {}) => ({ id, name, place: '', note: '', start: t, end: null, confirmed, ...extra });
const shift = (id, jobId, a, b) => ({ id, jobId, start: a, end: b });
const fresh = (d) => { replaceAll({ ...emptyData(), ...d }, { tombstone: false }); return get(); };

test('2.52 Bug：進行中班次（未下班）嘅已完成休息唔再顯示 0m；儲存整趟 toast 用淨工時', () => {
  const now = at('2026-12-11', '03:20');
  const d = fresh({
    jobs: [J('j1', '機場夜班', 'purple')],
    sessions: [ses('s1', 'j1', at('2026-12-10', '20:54'), null, { breaks: [{ start: at('2026-12-11', '01:00'), end: at('2026-12-11', '01:30') }] })]
  });
  const st = tripState(d, { type: 'trip', wd: '2026-12-10', sessionId: 's1' }, now);
  assert.equal(tripWorkBreakMs(st), 30 * MIN);
  const shHtml = sheetView({ data: d, now, ui: { drafts: {}, sheet: { type: 'trip', wd: '2026-12-10', sessionId: 's1' } } });
  assert.match(shHtml, /已記 1 段 · 30m/);
  assert.match(app, /const netWork = st\.summary\.work != null \? Math\.max\(0, st\.summary\.work - tripWorkBreakMs\(st\)\) : null;/);
});

test('2.52 Bug：連續雙班時，missingSleepDays 唔會建議喺進行中或已排班時段瞓覺', () => {
  const now = at('2026-12-11', '03:20');
  const d = fresh({
    jobs: [J('del', '外送', 'deliv', { payMode: 'perOrder', rate: null }), J('air', '機場夜班', 'purple')],
    shifts: [shift('sh2', 'air', at('2026-12-10', '21:00'), at('2026-12-11', '07:00'))],
    sessions: [
      ses('s1', 'del', at('2026-12-10', '16:34'), at('2026-12-10', '19:22')),
      ses('s2', 'air', at('2026-12-10', '20:54'), null, { shiftId: 'sh2' })
    ],
    sleeps: [slp('sl1', at('2026-12-09', '09:00'), at('2026-12-09', '16:00'))]
  });
  const missing = missingSleepDays(d, now, 7);
  assert.ok(!missing.some((r) => r.wd === '2026-12-10'), '2026-12-10 仲返緊夜班，唔應該建議 20:25 入睡撞穿返工');
});

test('2.52 Bug：sync.js 登出後 onUser(null) 守住 syncWanted，唔會跳返待同步', () => {
  assert.match(sync, /if \(!user\) \{\s*set\(\{ status: syncWanted \? 'signin' : 'off', user: null \}\);\s*return;\s*\}/);
});

test('2.52 Bug：batch-off、tpl-apply、sleep-reuse 用 toastUndo，而且 sleep-reuse 擋住重疊計畫', () => {
  assert.match(app, /'batch-off':[\s\S]{0,160}toastUndo\('已更新休假'\)/);
  assert.match(app, /'tpl-apply':[\s\S]{0,180}toastUndo\(`已建立 \$\{keys\.length\} 天的班次`\)/);
  // 2.59：撞計畫會問「取代定保留」，統一由 savePlan 處理（儲存成功先出「復原」）。
  assert.match(app, /'sleep-reuse':[\s\S]{0,800}savePlan\(\{ start, end, done: `已建立計畫/);
  assert.match(app, /function savePlan\([\s\S]{0,1800}toastUndo\(done\)/);
});

test('2.52 Today：冇內容時唔出空「詳細」摺疊；nextCard 唔誤寫工作中；步進圖示跟工作色', () => {
  const now = at('2026-12-11', '03:20');
  const d = fresh({
    jobs: [J('j1', '機場夜班', 'purple')],
    shifts: [shift('h1', 'j1', at('2026-12-10', '21:00'), at('2026-12-11', '07:00'))],
    sessions: [ses('s1', 'j1', at('2026-12-10', '20:54'), null, { shiftId: 'h1' })],
    sleeps: [
      slp('z1', at('2026-12-10', '08:30'), at('2026-12-10', '15:30')),
      { id: 'p1', start: null, end: null, planStart: at('2026-12-11', '09:00'), planEnd: at('2026-12-11', '16:30'), note: '' }
    ],
    meals: [meal('m1', '早餐', at('2026-12-11', '08:00'), false)]
  });
  // 有進行中班次 + 已有睡眠計畫 -> detailed inner 為空 -> 唔 render empty today-more
  const workingHtml = todayView({ data: d, now, ui: {}, wd: currentWorkday(d, now), isDesktop: false });
  assert.doesNotMatch(workingHtml, /class="today-more"/);
  assert.doesNotMatch(workingHtml, /工作中用餐不扣休息/, '08:00 已經係下班後，唔應該寫成工作中用餐');
  assert.match(workingHtml, /k-purple/, '步進圖示跟工作色');

  // 冇計畫 + 冇工作 -> today-more 打開看得到詳細
  const unsetD = fresh({
    jobs: [J('j1', '機場夜班', 'purple')],
    sleeps: [slp('z1', at('2026-12-10', '08:30'), at('2026-12-10', '15:30'))]
  });
  const unsetHtml = todayView({ data: unsetD, now: at('2026-12-10', '18:00'), ui: {}, wd: '2026-12-10', isDesktop: false });
  assert.ok((unsetHtml.match(/data-action="plan-clock"/g) || []).length >= 2);
  assert.match(unsetHtml, /class="today-more"/);
});

test('2.52 Meals / Stats / Week / Timeline / Settings UX 整理驗證（零刪功能）', () => {
  const now = at('2026-12-10', '14:00');
  const d = fresh({
    jobs: [J('j1', '倉庫夜班', 'work'), J('j2', '外送', 'deliv', { payMode: 'perOrder', rate: null })],
    shifts: [shift('h1', 'j1', at('2026-12-10', '21:00'), at('2026-12-11', '07:00'))],
    sessions: [
      ses('s1', 'j1', at('2026-12-09', '21:00'), at('2026-12-10', '07:00')),
      ses('s2', 'j2', at('2026-12-10', '11:00'), at('2026-12-10', '13:30'), { payMode: 'perOrder', income: 120, orders: 6 })
    ],
    sleeps: [slp('z1', at('2026-12-09', '23:00'), at('2026-12-10', '07:00'))],
    meals: [
      meal('past', '早餐', at('2026-12-10', '08:00'), true),
      meal('over', '早茶', at('2026-12-10', '09:30'), false),
      meal('fut1', '晚餐', at('2026-12-10', '18:00'), false),
      meal('fut2', '宵夜', at('2026-12-10', '23:00'), false),
      meal('fut3', '翌日午', at('2026-12-11', '12:00'), false),
      meal('fut4', '翌日夜', at('2026-12-11', '19:00'), false)
    ]
  });

  // Meals：未到時間嘅未來計畫唔重複放喺 rec-list；3–48h 逾期顯示逾期標籤
  const mHtml = mealsView({ data: d, now, ui: { drafts: {} }, wd: '2026-12-10', isDesktop: false });
  const recSection = mHtml.split('class="rec-list"')[1].split('plan-card')[0];
  assert.doesNotMatch(recSection, /data-id="fut1"/);
  assert.match(recSection, /另有 4 個未到時間的計畫/);
  assert.match(recSection, /已過時間 · 未確認/);
  assert.match(mHtml, /plan-card[\s\S]*data-id="fut1"/);

  // Stats：篩選特定工作出小計；missingOrders 為 0 時唔顯示「0 班未填」
  const stHtml = statsView({ data: d, now, ui: { statsPeriod: 'week', statsOffset: 0, statsJob: 'j2' }, isDesktop: true });
  assert.match(stHtml, /<div class="filter-sum">目前篩選 <strong>外送<\/strong>：1 班 · 2h 30m · \$120/);
  assert.doesNotMatch(stHtml, /0 班未填/);

  // Week：workday 模式高亮真實工作日 ctx.wd
  const wHtml = weekView({ data: d, now: at('2026-12-11', '03:20'), ui: { weekOffset: 0, weekMode: 'workday' }, wd: '2026-12-10', isDesktop: false });
  assert.match(wHtml, /<div class="wk-row is-today">\s*<div class="wk-day"><strong>週四<\/strong><span>12\/10/);

  // Timeline & logic：工作事件帶工作顏色；超過 3 個未來計畫收入 details.tl-future；日曆模式統一外觀
  const ev = workdayEvents(d, '2026-12-10', now);
  assert.equal(ev.find((e) => e.title.includes('外送'))?.kind, 'deliv');
  const tlHtml = timelineView({ data: d, now, ui: { tlMode: 'workday' }, wd: '2026-12-10', isDesktop: false });
  assert.match(tlHtml, /class="tl-future"><summary>之後的計畫/);
  const calHtml = timelineView({ data: d, now, ui: { tlMode: 'calendar' }, wd: '2026-12-10', isDesktop: false });
  assert.match(calHtml, /dayhero tl-band tl-cal/);

  // Settings：工作清單顯示簡稱
  const setHtml = settingsView({ data: d, ui: {} });
  assert.match(setHtml, /簡稱「倉庫夜班」/);
});

test('2.52 CSS：表格靠右標題、睡眠泡泡不拉長、手機 44px、月統計刻度去重疊、白卡快捷掣與緊湊頂卡', () => {
  assert.match(css, /\.table th\.t-right \{ text-align: right; \}/);
  assert.match(css, /\.plain-list li \.bubble \{ flex: none; \}/);
  assert.match(css, /\.bars-dense \.bar-col:first-child \.bar-label[\s\S]*visibility: visible/);
  assert.match(css, /@media \(max-width: 1023px\) \{\s*\.trip-hero \.trip-day-pill,[\s\S]*min-height: 44px;/);
  assert.match(css, /\.life-tile \{ background: var\(--surface\); color: var\(--ink\);/);
  assert.match(css, /\.dayhero\.is-wide \{ grid-template-areas: "head head" "band status" "steps steps";/);
  assert.match(css, /\.dayhero \.lane-track \.seg-bar\.k-meal[\s\S]*border-radius: 999px;/);
});

test('2.52 Desktop 時間帶與圖例：使用工作簡稱（完整名稱放 title）', () => {
  const now = at('2026-12-10', '22:00');
  const d = fresh({
    jobs: [J('j1', '皮爾遜機場物流支援', 'purple', { short: '機場' }), J('j2', 'Uber Eats / DoorDash 外送', 'deliv', { short: '外送' })],
    sessions: [ses('s1', 'j1', at('2026-12-10', '16:00'), at('2026-12-10', '21:30'))]
  });
  const desk = todayView({ data: d, now, ui: {}, wd: '2026-12-10', isDesktop: true });
  assert.match(desk, /title="皮爾遜機場物流支援 16:00–21:30"><span>機場<\/span>/);
  assert.match(desk, /<span title="皮爾遜機場物流支援"><i class="sw k-purple"><\/i>機場<\/span>/);
  assert.match(desk, /<span title="Uber Eats \/ DoorDash 外送"><i class="sw k-deliv"><\/i>外送<\/span>/);
});
