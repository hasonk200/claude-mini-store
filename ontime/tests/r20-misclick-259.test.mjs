// 2.59：減少撳錯同重複記錄——新增選單、睡眠計畫取代、分平台收入、示範模式標示。
import './_tz.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { replaceAll, get, undo, emptyData } from '../js/store.js';
import { addSleepPlan, saveSleepPlan, sleepPlanClashes, setSessionIncome, saveTrip, exportCSV } from '../js/actions.js';
import { paySplit } from '../js/logic.js';
import { sheetView } from '../js/views/sheet.js';
import { incomeFields } from '../js/views/planning.js';
import { statsView } from '../js/views/stats.js';
import { syncSummary } from '../js/views/shared.js';
import { at, compactDate } from '../js/time.js';
import { aiSettingsCard } from '../js/ai-settings.js';

const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
const WD = '2026-12-22';
const now = at('2026-12-23', '12:00');
const job = { id: 'jd', name: '外送', payMode: 'perOrder', rate: null };
const ses = (o = {}) => ({ id: 's1', jobId: 'jd', shiftId: null, start: at(WD, '17:00'), end: at(WD, '21:00'), breaks: [], payMode: 'perOrder', rate: null, income: null, orders: null, note: '', workdayDate: WD, workdayManual: true, ...o });
const load = (o) => replaceAll({ ...emptyData(), jobs: [job], ...o });
const menu = () => sheetView({ data: get(), now, ui: { sheet: { type: 'add-menu', wd: WD } } });

test('新增選單：有已記嘅一趟就分開「改已記嗰趟」同「新增一趟」；新增一定係空白新趟', () => {
  load({ sessions: [ses()] });
  const html = menu();
  assert.match(html, /data-wd="2026-12-22" data-sid="s1" data-jid=""[\s\S]{0,900}改已記嗰趟 · 17:00–21:00 外送/);
  assert.match(html, /data-wd="2026-12-22" data-new="1"[\s\S]{0,900}新增一趟 · 返工＋通勤（整趟）/);
});

test('新增選單：未有紀錄就只得一個整趟入口；用餐先問，唔會一撳即記', () => {
  load({});
  const html = menu();
  assert.doesNotMatch(html, /改已記嗰趟|新增一趟/);
  assert.match(html, /data-new="1"/);
  assert.match(html, /data-action="meal-ask"/);
  assert.doesNotMatch(html, /data-action="quick-meal"/);
  assert.match(app, /'meal-ask': [\s\S]{0,700}action: 'quick-meal'[\s\S]{0,200}action: 'meal-other'[\s\S]{0,120}action: 'close-sheet'/);
});

test('睡眠計畫撞到舊計畫：預設照擋；揀取代先刪舊加新，一次復原返轉頭，實際睡眠唔郁', () => {
  const real = { id: 'r', start: at('2026-12-23', '01:00'), end: at('2026-12-23', '08:00'), planStart: null, planEnd: null };
  const plan = (id, a, b) => ({ id, start: null, end: null, planStart: a, planEnd: b });
  load({ sleeps: [real, plan('p1', at(WD, '23:00') + 86400000, at('2026-12-24', '07:00')), plan('p2', at('2026-12-25', '23:00'), at('2026-12-26', '07:00'))] });
  const a = at('2026-12-24', '01:00'), b = at('2026-12-24', '09:00');
  assert.deepEqual(addSleepPlan(a, b), { ok: false, reason: 'overlap' });
  assert.deepEqual(sleepPlanClashes(a, b).map((s) => s.id), ['p1']);
  const r = addSleepPlan(a, b, undefined, { replace: true });
  assert.equal(r.ok, true);
  assert.deepEqual(get().sleeps.map((s) => s.id).sort(), ['p2', 'r', r.id].sort());
  assert.deepEqual(get().sleeps.find((s) => s.id === 'r').start, real.start);
  undo();
  assert.deepEqual(get().sleeps.map((s) => s.id).sort(), ['p1', 'p2', 'r']);
  // 修改計畫撞到另一個：同樣要揀咗先取代。
  assert.equal(saveSleepPlan('p2', a, b).reason, 'overlap');
  assert.equal(saveSleepPlan('p2', a, b, { replace: true }).ok, true);
  assert.deepEqual(get().sleeps.map((s) => s.id).sort(), ['p2', 'r']);
  // 取代唔會放過無效時間。
  assert.equal(addSleepPlan(b, a, undefined, { replace: true }).reason, 'before-start');
});

test('分平台收入：總數係兩邊加埋；舊紀錄冇分平台照舊；只改總數會清走過時分項', () => {
  load({ sessions: [ses({ income: 80, orders: 10 })] });
  assert.equal(paySplit(get().sessions[0]), null, '舊紀錄');
  assert.match(incomeFields(get().sessions[0]), /name="income"[^>]*value="80">/);
  const split = { uber: { income: 50.1, orders: 6 }, doordash: { income: 30.2, orders: 4 } };
  setSessionIncome('s1', { income: 80.3, orders: 10, split });
  assert.deepEqual(paySplit(get().sessions[0]), split);
  assert.match(incomeFields(get().sessions[0]), /name="income"[^>]*value="80.3" readonly>/);
  const html = statsView({ data: get(), now, isDesktop: true, ui: { statsPeriod: 'week', statsOffset: 0, statsJob: 'all' } });
  assert.match(html, /Uber \$50\.10?（6 單） · DoorDash \$30\.20?（4 單）/);
  const [head, row] = exportCSV(now).split('\n').map((l) => l.split(','));
  assert.deepEqual(head.slice(-4), ['Uber 實收', 'Uber 訂單數', 'DoorDash 實收', 'DoorDash 訂單數']);
  assert.deepEqual(row.slice(-4), ['50.1', '6', '30.2', '4']);
  assert.equal(head.length, row.length);
  // Muse／舊版只識改總數：分項唔再啱，就唔好留低。
  setSessionIncome('s1', { income: 95 });
  assert.equal('split' in get().sessions[0], false);
  assert.equal(get().sessions[0].orders, 10);
  // 已部署嘅舊後端可能留低唔啱數嘅分項：畫面當冇。
  assert.equal(paySplit({ income: 95, orders: 10, split }), null);
  assert.equal(paySplit({ income: 1, split: { uber: { income: '<b>' } } }), null);
});

test('整趟面板儲存：分平台一齊存；冇分平台唔會多咗空欄', () => {
  load({ sessions: [ses()] });
  const times = { out: null, ride: null, arrive: null, clockIn: at(WD, '17:00'), clockOut: at(WD, '21:00'), ride2: null, home: null };
  assert.equal(saveTrip({ sessionId: 's1', wd: WD, times, pay: { income: 20, orders: 2, split: null } }, now).ok, true);
  assert.equal('split' in get().sessions[0], false);
  const split = { uber: { income: 20, orders: null }, doordash: { income: null, orders: null } };
  assert.equal(saveTrip({ sessionId: 's1', wd: WD, times, pay: { income: 20, orders: 2, split } }, now).ok, true);
  assert.deepEqual(paySplit(get().sessions[0]), split);
});

test('示範模式同真紀錄未登入：狀態文字唔同，示範唔會叫你登入', () => {
  const demo = syncSummary({ status: 'off' }, { demo: true });
  const real = syncSummary({ status: 'off' }, { demo: false });
  assert.notEqual(demo.line, real.line);
  assert.match(demo.line, /示範資料/);
  assert.deepEqual(demo.actions, []);
  assert.equal(syncSummary({ status: 'off' }, { demo: true, saveError: 'x' }).tone, 'warn', '存唔到仍然要先講');
});

test('休息未夠 1 分鐘講明原因；日期格識食 20261222', () => {
  assert.equal(compactDate('20261222'), '2026-12-22');
  // 月日年、日月年照打都唔會誤認。
  for (const x of ['12222026', '22122026', '20122026', '20260230', '2026122']) assert.equal(compactDate(x), null, x);
  assert.match(app, /未夠 1 分鐘，當撳錯，冇記低呢段休息/);
  assert.match(app, /input\[type="date"\]:not\(\[max\]\)[\s\S]{0,60}9999-12-31/);
});

test('AI 連線卡：小標題同內文用返設定頁嘅樣式，唔再係瀏覽器預設大標題', () => {
  const html = aiSettingsCard();
  assert.doesNotMatch(html, /<h3>/);
  assert.equal((html.match(/<h3 class="set-group">/g) || []).length, 2);
  const css = readFileSync(new URL('../css/app.css', import.meta.url), 'utf8');
  assert.match(css, /\.ai-links:not\(\[hidden\]\) \{ display: flex/);
});
