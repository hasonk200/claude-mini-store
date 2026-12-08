import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aisleFor, isPantry, canonicalName, addPart, formatParts, addToList, groupByAisle, listToText } from '../js/lib/shopping.js';
import { ingredientItems } from '../js/lib/ingredients.js';

test('貨架分類：長關鍵字優先', () => {
  const cases = {
    雞蛋: 'chilled', 雞粉: 'sauce', 雞翼: 'meat', 蠔油: 'sauce', 牛油: 'chilled', 牛油果: 'veg', 番茄醬: 'sauce', 番茄: 'veg',
    豆腐: 'chilled', 豆瓣醬: 'sauce', 冬菇: 'staple', 三文魚: 'seafood', 魚露: 'sauce', 午餐肉: 'staple', 橄欖油: 'sauce',
    乾辣椒: 'staple', 尖椒: 'veg', 花椒: 'sauce', 泡菜: 'chilled', 魚蛋: 'frozen', 紫菜: 'staple', 米酒: 'sauce', 可樂: 'other',
  };
  for (const [name, aisle] of Object.entries(cases)) assert.equal(aisleFor(name), aisle, name);
});

test('常備材料只比對完整名稱和別名', () => {
  assert.equal(isPantry('鹽'), true);
  assert.equal(isPantry('食用油'), true);
  assert.equal(isPantry('白胡椒粉'), true);
  assert.equal(isPantry('蠔油'), false, '蠔油不是油');
  assert.equal(isPantry('清水', []), true, '水永遠略過');
  assert.equal(isPantry('生抽', ['鹽']), false, '自訂清單冇生抽');
});

test('合併用的名稱', () => {
  assert.equal(canonicalName('豬肉碎'), canonicalName('豬肉片'));
  assert.equal(canonicalName('蒜蓉'), canonicalName('蒜頭'));
  assert.equal(canonicalName('西紅柿'), canonicalName('番茄'));
  assert.notEqual(canonicalName('西蘭花'), canonicalName('西蘭'));
});

test('份量合併：同單位相加、重量換算、不同件數分開', () => {
  let parts = addPart([], { qty: 300, unit: '克' });
  parts = addPart(parts, { qty: 0.5, unit: '斤' });
  assert.equal(formatParts(parts), '600 克');
  parts = addPart(parts, { qty: 1, unit: '公斤' });
  assert.equal(formatParts(parts), '1.6 公斤');
  let eggs = addPart([], { qty: 2, unit: '隻' });
  eggs = addPart(eggs, { qty: 3, unit: '隻' });
  eggs = addPart(eggs, { qty: 1, unit: '盒' });
  assert.equal(formatParts(eggs), '5 隻 + 1 盒');
  let vague = addPart([], { qty: null, vague: '少許' });
  assert.equal(formatParts(vague), '少許');
  vague = addPart(vague, { qty: 1, unit: '茶匙' });
  assert.equal(formatParts(vague), '1 茶匙', '有數字就唔顯示少許');
  const range = addPart(addPart([], { qty: 2, qtyMax: 3, unit: '片' }), { qty: 1, unit: '片' });
  assert.equal(formatParts(range), '3–4 片');
});

test('加入清單：合併、略過常備材料、記住來源、已買的另開一項', () => {
  const a = ingredientItems('番茄 3 個\n雞蛋 4 隻\n鹽 少許\n清水 100 毫升');
  const b = ingredientItems('番茄 2 個\n糖 1 茶匙');
  let res = addToList([], a, { source: { id: 'r1', title: '番茄炒蛋' } });
  assert.deepEqual(res.skipped, ['鹽']);
  res = addToList(res.list, b, { source: { id: 'r2', title: '羅宋湯' } });
  const tomato = res.list.find((x) => x.name === '番茄');
  assert.equal(formatParts(tomato.parts), '5 個');
  assert.deepEqual(tomato.sources.map((s) => s.title), ['番茄炒蛋', '羅宋湯']);
  assert.equal(res.list.some((x) => x.name === '清水'), false);
  tomato.checked = true;
  res = addToList(res.list, ingredientItems('番茄 1 個'), { source: { id: 'r3', title: '沙律' } });
  assert.equal(res.list.filter((x) => x.name === '番茄').length, 2);
  const manual = addToList([], ingredientItems('鹽 1 包'));
  assert.equal(manual.list.length, 1, '手動加入的常備材料唔會略過');
});

test('分組及轉成文字', () => {
  const { list } = addToList([], ingredientItems('雞翼 8 隻\n菜心 1 斤\n生抽 2 湯匙'), { includePantry: true, source: { id: 'x', title: 'x' } });
  assert.deepEqual(groupByAisle(list).map((g) => g.id), ['veg', 'meat', 'sauce']);
  const text = listToText(list, { title: '買餸' });
  assert.match(text, /【肉類】\n□ 雞翼 8 隻/);
});
