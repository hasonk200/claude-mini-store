import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toISODate, addDays, startOfWeek, weekDates, weekRangeLabel, relativeDay, mealForTime, isISODate, daysBetween } from '../js/lib/dates.js';
import { searchRecipes, fridgeMatch, searchByFridge, pickSuggestion } from '../js/lib/search.js';

test('日期', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(startOfWeek('2026-12-10', 1), '2026-12-07', '星期一開始');
  assert.equal(startOfWeek('2026-12-10', 0), '2026-12-06', '星期日開始');
  assert.equal(weekDates('2026-12-07').length, 7);
  assert.equal(weekRangeLabel('2026-12-07'), '12月7日至13日');
  assert.equal(weekRangeLabel('2026-11-30'), '11月30日至12月6日');
  assert.equal(weekRangeLabel('2026-12-28'), '2026年12月28日至1月3日', '跨年就寫年份');
  assert.equal(relativeDay('2026-12-07', '2026-12-08'), '尋日');
  assert.equal(relativeDay('2026-11-20', '2026-12-08'), '2 個星期前');
  assert.equal(daysBetween('2026-03-07', '2026-03-09'), 2, '夏令時間轉換不影響');
  assert.equal(isISODate('2026-02-30'), false);
  assert.equal(toISODate(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
  assert.equal(mealForTime(new Date(2026, 0, 1, 7)), 'breakfast');
  assert.equal(mealForTime(new Date(2026, 0, 1, 23)), 'supper');
  assert.equal(mealForTime(new Date(2026, 0, 1, 2)), 'supper');
});

const R = (id, title, ingredients, extra = {}) => ({
  id, title, ingredients, summary: '', tags: [], steps: [], tips: '', notes: '', category: 'main', favorite: false,
  cooked: [], createdAt: 1, updatedAt: 1, prepMinutes: 10, cookMinutes: 10, ...extra,
});
const recipes = [
  R('a', '番茄炒蛋', '番茄 3 個\n雞蛋 4 隻\n蔥 1 條\n鹽 少許', { tags: ['快手'] }),
  R('b', '豉油雞翼', '雞翼 8 隻\n生抽 2 湯匙\n薑 3 片', { favorite: true, cookMinutes: 30 }),
  R('c', '蒸水蛋', '雞蛋 3 隻\n清水 300 毫升', { category: 'veg' }),
];

test('搜尋：名稱、材料、標籤、簡體', () => {
  assert.deepEqual(searchRecipes(recipes, '蛋').map((x) => x.recipe.id).sort(), ['a', 'c']);
  assert.equal(searchRecipes(recipes, '鸡翼')[0].recipe.id, 'b', '簡體字都搵到');
  assert.equal(searchRecipes(recipes, '快手')[0].recipe.id, 'a');
  assert.deepEqual(searchRecipes(recipes, '番茄 雞翼'), [], '多個字詞要全部對到');
  assert.deepEqual(searchRecipes(recipes, '', { favorites: true }).map((x) => x.recipe.id), ['b']);
  assert.deepEqual(searchRecipes(recipes, '', { maxMinutes: 20 }).map((x) => x.recipe.id).sort(), ['a', 'c']);
  assert.deepEqual(searchRecipes(recipes, '', { category: 'veg' }).map((x) => x.recipe.id), ['c']);
});

test('雪櫃有乜：欠得少的排前', () => {
  const m = fridgeMatch(recipes[0], ['蛋', '番茄'], ['鹽']);
  assert.deepEqual(m.missing, ['蔥']);
  const res = searchByFridge(recipes, '雞蛋 番茄', ['鹽']);
  assert.deepEqual(res.map((x) => x.recipe.id), ['c', 'a']);
});

test('推介：合呢餐、避開啱啱煮過、可以排除', () => {
  const seq = [0.01, 0.5, 0.99];
  for (const x of seq) {
    const r = pickSuggestion(recipes, { meal: 'dinner', todayIso: '2026-12-08', random: () => x });
    assert.ok(r && ['a', 'b', 'c'].includes(r.id));
  }
  const notB = pickSuggestion(recipes, { exclude: ['b'], random: () => 0.999 });
  assert.notEqual(notB.id, 'b');
  assert.equal(pickSuggestion([], {}), null);
  const all = pickSuggestion(recipes, { exclude: ['a', 'b', 'c'], random: () => 0 });
  assert.ok(all, '全部見過就重新開始');
});
