import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeRecipe, suggestMark, parseRecipeText, totalMinutes, minutesLabel } from '../js/lib/recipe.js';
import { encodeRecipe, decodeRecipe, shareableFields } from '../js/lib/share.js';
import { readBackup, buildBackup, mergeRecipes, sanitizePlanEntry } from '../js/lib/backup.js';

test('清理食譜：限制長度、預設值、丟走不認識的欄位', () => {
  const r = sanitizeRecipe({ title: '  番茄炒蛋  ', steps: '1. 打蛋\n2. 炒', tags: '#快手, 家常', servings: '400', evil: '<script>', glaze: 'pink', photo: 'javascript:alert(1)' });
  assert.equal(r.title, '番茄炒蛋');
  assert.deepEqual(r.steps, ['打蛋', '炒']);
  assert.deepEqual(r.tags, ['快手', '家常']);
  assert.equal(r.servings, 50);
  assert.equal(r.evil, undefined);
  assert.equal(r.glaze, 'cobalt');
  assert.equal(r.photo, null);
  assert.equal(sanitizeRecipe({ title: '   ' }), null);
  assert.equal(sanitizeRecipe({ title: 'x', photo: 'photos/mapo-tofu.webp' }).photo, 'photos/mapo-tofu.webp');
});

test('碗上的字', () => {
  assert.equal(suggestMark('豉油雞翼'), '雞');
  assert.equal(suggestMark('番茄炒蛋'), '茄');
  assert.equal(suggestMark('羅宋湯'), '湯');
  assert.equal(suggestMark('Pancakes', '麵粉 200 克'), '麵');
});

test('時間', () => {
  assert.equal(totalMinutes({ prepMinutes: 10, cookMinutes: 20 }), 30);
  assert.equal(totalMinutes({}), null);
  assert.equal(minutesLabel(150), '2 小時 30 分鐘');
});

test('由文字匯入：認得標題', () => {
  const r = parseRecipeText('## 🍖 糖醋排骨\n酸甜開胃\n### 材料\n- 豬排骨：**500g**\n- 薑：3–4 片\n### 🍯 糖醋汁\n- 醋 4 湯匙\n## 做法\n### ① 排骨汆水\n排骨冷水下鍋。\n大火煮滾 2–3 分鐘。\n### ② 煎香\n煎 5 分鐘\n## 小貼士\n醋分兩次放');
  assert.equal(r.title, '糖醋排骨');
  assert.equal(r.summary, '酸甜開胃');
  assert.match(r.ingredients, /豬排骨：500g/);
  assert.match(r.ingredients, /## 糖醋汁/);
  assert.deepEqual(r.steps, ['排骨汆水：排骨冷水下鍋。 大火煮滾 2–3 分鐘。', '煎香：煎 5 分鐘']);
  assert.equal(r.tips, '醋分兩次放');
});

test('由文字匯入：冇標題都分到材料同步驟', () => {
  const r = parseRecipeText('番茄炒蛋\n番茄 3 個\n雞蛋 4 隻\n番茄切角，雞蛋打勻。\n先炒蛋，再炒番茄。');
  assert.equal(r.ingredients, '番茄 3 個\n雞蛋 4 隻');
  assert.equal(r.steps.length, 2);
});

test('分享連結：來回一致，私人資料唔會出去', async () => {
  const recipe = sanitizeRecipe({ id: 'mine', title: '豉油雞翼', ingredients: '雞翼 8 隻', steps: ['醃', '煮'], notes: '私人筆記', favorite: true, cooked: ['2026-12-01'], photo: 'idb:abc' });
  assert.equal(shareableFields(recipe).notes, undefined);
  assert.equal(shareableFields(recipe).photo, undefined);
  const code = await encodeRecipe(recipe);
  assert.match(code, /^[zj][A-Za-z0-9_-]+$/);
  const back = await decodeRecipe(code);
  assert.equal(back.title, '豉油雞翼');
  assert.deepEqual(back.steps, ['醃', '煮']);
  assert.notEqual(back.id, 'mine');
  assert.equal(back.favorite, false);
  assert.equal(back.notes, '');
  assert.equal(await decodeRecipe('zNOT_VALID'), null);
  assert.equal(await decodeRecipe(''), null);
});

test('備份：檢查來源與版本、丟走壞資料', () => {
  assert.equal(readBackup({ app: 'other' }).ok, false);
  assert.equal(readBackup({ app: 'recipe-book', version: 99 }).ok, false);
  const data = buildBackup({
    recipes: [{ id: 'r1', title: '蒸水蛋', photo: 'idb:p1' }, { title: '' }, { id: 'r2', title: '炒飯', photo: 'idb:missing' }],
    plan: [{ id: 'p1', date: '2026-12-08', meal: 'dinner', recipeId: 'r1' }, { date: 'bad' }],
    shopping: [{ name: '雞蛋', parts: [{ qty: 6, unit: '隻' }], aisle: 'chilled' }, { name: '' }],
    settings: { theme: 'dark' },
    photos: { p1: 'data:image/webp;base64,AAAA', bad: 'javascript:1' },
  });
  const res = readBackup(JSON.parse(JSON.stringify(data)));
  assert.equal(res.ok, true);
  assert.equal(res.recipes.length, 2);
  assert.equal(res.dropped, 1);
  assert.equal(res.recipes[0].photo, 'idb:p1');
  assert.equal(res.recipes[1].photo, null, '備份冇呢張相就唔好指住佢');
  assert.equal(res.plan.length, 1);
  assert.equal(res.shopping.length, 1);
  assert.deepEqual(Object.keys(res.photos), ['p1']);
  assert.equal(sanitizePlanEntry({ date: '2026-12-08', title: '出街食', meal: 'xxx' }).meal, 'dinner');
});

test('餐單項目記住材料加咗入買餸清單未', () => {
  assert.equal(sanitizePlanEntry({ date: '2026-12-08', recipeId: 'seed-gyudon', shopped: 1 }).shopped, true);
  assert.equal(sanitizePlanEntry({ date: '2026-12-08', recipeId: 'seed-gyudon' }).shopped, false);
});

test('合併食譜：較新的版本贏', () => {
  const res = mergeRecipes([{ id: 'a', updatedAt: 5 }, { id: 'b', updatedAt: 5 }], [{ id: 'a', updatedAt: 9 }, { id: 'b', updatedAt: 1 }, { id: 'c', updatedAt: 1 }]);
  assert.equal(res.added, 1);
  assert.equal(res.updated, 1);
  assert.equal(res.recipes.find((r) => r.id === 'b').updatedAt, 5);
});
