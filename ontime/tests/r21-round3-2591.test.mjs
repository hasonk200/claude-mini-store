// 2.59.1：撞更提示、示範資料、統計空白期間。主要計法唔變。
import './_tz.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { emptyData } from '../js/store.js';
import { demoData } from '../js/actions.js';
import { shiftsDuring } from '../js/planning.js';
import { statsView } from '../js/views/stats.js';
import { at, addDays, HOUR } from '../js/time.js';

const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');

test('睡眠計畫撞更：搵到重疊嘅排班，頭尾相接唔算；提示可以照樣儲存', () => {
  const sh = (id, a, b) => ({ id, jobId: 'j', start: a, end: b });
  const data = { ...emptyData(), shifts: [sh('n', at('2026-12-24', '21:00'), at('2026-12-25', '09:00')), sh('d', at('2026-12-26', '18:00'), at('2026-12-26', '23:00'))] };
  const ids = (a, b) => shiftsDuring(data, a, b).map((s) => s.id);
  assert.deepEqual(ids(at('2026-12-25', '01:00'), at('2026-12-25', '08:00')), ['n']);
  assert.deepEqual(ids(at('2026-12-25', '09:00'), at('2026-12-25', '17:00')), []);
  assert.deepEqual(ids(at('2026-12-25', '08:00'), at('2026-12-25', '01:00')), [], '時間倒轉交返俾原本檢查');
  assert.match(app, /action: 'plan-anyway'[\s\S]{0,120}cancelLabel: back \? '返回修改'/);
});

test('原裝示範資料：任何一日打開，實際睡眠、出勤都唔會重疊，睡眠計畫唔會撞更，冇零分鐘紀錄', () => {
  for (let i = 0; i < 14; i++) for (const hm of ['00:20', '10:35', '18:30', '22:10']) {
    const now = at(addDays('2026-12-20', i), hm);
    const d = demoData(now);
    const real = [...d.sessions, ...d.sleeps.filter((s) => s.start != null)].map((x) => [x.start, x.end ?? now]).sort((a, b) => a[0] - b[0]);
    for (const [a, b] of real) assert.ok(b > a, `${i} ${hm}`);
    for (let k = 1; k < real.length; k++) assert.ok(real[k][0] >= real[k - 1][1], `第 ${i} 日 ${hm} 重疊`);
    for (const p of d.sleeps.filter((s) => s.start == null)) assert.deepEqual(shiftsDuring(d, p.planStart, p.planEnd), [], `第 ${i} 日 ${hm} 計畫撞更`);
  }
});

test('統計：嗰段冇班就講上一次出勤，並有掣去上一段；從未出勤就唔出', () => {
  const now = at('2026-12-23', '12:00');
  const ui = { statsPeriod: 'week', statsOffset: 0, statsJob: 'all' };
  const start = at('2026-12-19', '18:00');
  const data = { ...emptyData(), jobs: [{ id: 'j', name: '外送', payMode: 'perOrder' }], sessions: [{ id: 's', jobId: 'j', start, end: start + 4 * HOUR, breaks: [], payMode: 'perOrder', income: null, orders: null }] };
  assert.match(statsView({ data, now, ui, isDesktop: true }), /上一次出勤係 週六 12\/19[\s\S]{0,200}data-action="stats-shift" data-dir="-1">睇上一週/);
  assert.doesNotMatch(statsView({ data: emptyData(), now, ui, isDesktop: true }), /上一次出勤/);
});
