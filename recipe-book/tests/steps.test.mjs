import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findDurations, formatDuration, formatClock, findMentions, segmentStep, parseSteps } from '../js/lib/steps.js';
import { parseIngredients } from '../js/lib/ingredients.js';

const secs = (t) => findDurations(t).map((d) => [d.seconds, d.secondsMax]);

test('找出步驟中的時間', () => {
  assert.deepEqual(secs('轉小火燜 25–35 分鐘'), [[1500, 2100]]);
  assert.deepEqual(secs('燉 1 小時 30 分鐘'), [[5400, null]]);
  assert.deepEqual(secs('燉兩個半鐘'), [[9000, null]]);
  assert.deepEqual(secs('焗半小時'), [[1800, null]]);
  assert.deepEqual(secs('個半鐘'), [[5400, null]]);
  assert.deepEqual(secs('每面煎 2-3 min'), [[120, 180]]);
  assert.deepEqual(secs('炒 30 秒'), [[30, null]]);
  assert.deepEqual(secs('煮十分鐘'), [[600, null]]);
  assert.deepEqual(secs('煮 15 分鐘，再焗 10 分鐘'), [[900, null], [600, null]]);
  assert.deepEqual(secs('牛扒煎到五分熟'), [], '五分熟不是時間');
  assert.deepEqual(secs('浸 4 小時或過夜'), [[14400, null]]);
});

test('時間顯示', () => {
  assert.equal(formatDuration(5400), '1 小時 30 分鐘');
  assert.equal(formatDuration(45), '45 秒');
  assert.equal(formatClock(245000), '4:05');
  assert.equal(formatClock(3729000), '1:02:09');
  assert.equal(formatClock(-5), '0:00');
});

test('步驟提到的材料：長名優先、短講法、不重疊', () => {
  const items = parseIngredients('豬排骨 500 克\n薑 3 片\n生抽 2 湯匙\n清水 300 毫升\n食用油 1 湯匙\n蠔油 1 湯匙\n蒜頭 3 瓣');
  const names = findMentions('排骨下鍋，加薑片，再加生抽同蠔油，蒜爆香後下油', items).map((h) => h.item.name);
  assert.deepEqual(names, ['豬排骨', '薑', '生抽', '蠔油', '蒜頭', '食用油']);
});

test('步驟切段：時間和材料', () => {
  const items = parseIngredients('雞翼 8 隻\n生抽 2 湯匙');
  const seg = segmentStep('雞翼加生抽醃 15 分鐘', items);
  assert.deepEqual(seg.map((s) => s.kind), ['ing', 'text', 'ing', 'text', 'time']);
  assert.equal(seg.map((s) => s.text).join(''), '雞翼加生抽醃 15 分鐘');
});

test('整理貼上的步驟', () => {
  assert.deepEqual(parseSteps('1. 洗米\n2、加水\n\n步驟三：煮飯\n① 盛起\nStep 5: serve\n1.5 杯水加入'), ['洗米', '加水', '煮飯', '盛起', 'serve', '1.5 杯水加入']);
});
