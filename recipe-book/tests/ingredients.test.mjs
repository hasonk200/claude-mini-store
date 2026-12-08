import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseIngredientLine, parseIngredients, parseAmount, parseNumber, parseChineseNumber,
  formatAmount, formatNumber, scaleItem, convertItem, formatItemLine,
} from '../js/lib/ingredients.js';

const pick = (line) => {
  const it = parseIngredientLine(line);
  return { name: it.name, qty: it.qty, qtyMax: it.qtyMax, unit: it.unit, vague: it.vague, note: it.note };
};

test('名稱在前、份量在後', () => {
  assert.deepEqual(pick('雞翼 8 隻'), { name: '雞翼', qty: 8, qtyMax: null, unit: '隻', vague: '', note: '' });
  assert.deepEqual(pick('番茄三個'), { name: '番茄', qty: 3, qtyMax: null, unit: '個', vague: '', note: '' });
  assert.deepEqual(pick('雞蛋 3'), { name: '雞蛋', qty: 3, qtyMax: null, unit: '', vague: '', note: '' });
  assert.equal(pick('冰糖 30 克。').qty, 30);
});

test('份量在前', () => {
  assert.deepEqual(pick('200g 豬肉碎'), { name: '豬肉碎', qty: 200, qtyMax: null, unit: '克', vague: '', note: '' });
  assert.deepEqual(pick('兩湯匙生抽'), { name: '生抽', qty: 2, qtyMax: null, unit: '湯匙', vague: '', note: '' });
  assert.deepEqual(pick('一小撮鹽'), { name: '鹽', qty: 1, qtyMax: null, unit: '小撮', vague: '', note: '' });
  assert.deepEqual(pick('1 1/2 cups milk'), { name: 'milk', qty: 1.5, qtyMax: null, unit: '杯', vague: '', note: '' });
  assert.equal(pick('2 garlic cloves').unit, '', '英文名開頭的字母不可以當成單位 g');
});

test('名稱裡的中文數字不會當成份量', () => {
  for (const [line, name] of [['五香粉 1 茶匙', '五香粉'], ['八角 2 粒', '八角'], ['三文魚 1 塊', '三文魚'], ['四季豆 200 克', '四季豆'], ['八角兩粒', '八角']]) {
    assert.equal(pick(line).name, name, line);
  }
  assert.equal(pick('五花腩').qty, null);
  assert.equal(pick('半肥瘦叉燒').name, '半肥瘦叉燒');
});

test('分數、範圍、半、約', () => {
  assert.equal(pick('糖 1/2 茶匙').qty, 0.5);
  assert.equal(pick('糖 ½ 茶匙').qty, 0.5);
  assert.deepEqual([pick('薑 2-3 片').qty, pick('薑 2-3 片').qtyMax], [2, 3]);
  assert.deepEqual([pick('薑 2 至 3 片').qty, pick('薑 2 至 3 片').qtyMax], [2, 3]);
  assert.equal(pick('水 1 杯半').qty, 1.5);
  assert.equal(pick('豬肉 半斤').qty, 0.5);
  assert.deepEqual([pick('豬肉 斤半').qty, pick('豬肉 斤半').unit], [1.5, '斤']);
  assert.equal(parseIngredientLine('豬肉 約 200 克').approx, true);
  assert.equal(parseIngredientLine('約 200 克 豬肉').approx, true);
  assert.equal(pick('1,000 克 麵粉').qty, 1000);
});

test('少許、適量', () => {
  assert.deepEqual(pick('鹽 少許'), { name: '鹽', qty: null, qtyMax: null, unit: '', vague: '少許', note: '' });
  assert.equal(pick('少許鹽').name, '鹽');
  assert.equal(pick('芫荽 適量').vague, '適量');
  assert.equal(pick('清水 足量').vague, '足量');
});

test('備註：括號、逗號', () => {
  assert.equal(pick('生抽 2 湯匙（老抽亦可）').note, '老抽亦可');
  assert.equal(pick('雞翼 8 隻，洗淨').note, '洗淨');
  assert.equal(pick('生抽 2 湯匙 調味').note, '調味');
  assert.equal(pick('雞翼：8 隻').qty, 8);
  assert.equal(pick('1. 雞翼 8 隻').name, '雞翼');
  assert.equal(pick('1.5 杯 水').qty, 1.5, '「1.5」不是編號');
});

test('分組：## 標題、【】、冒號，同一行一組', () => {
  const list = parseIngredients('## 醃料\n生抽 1 茶匙\n【醬汁】\n蠔油 1 湯匙\n芡汁：生粉 1 茶匙、水 2 湯匙\n醬汁：\n糖 1 茶匙');
  assert.deepEqual(list.map((x) => (x.type === 'group' ? `#${x.name}` : x.name)), ['#醃料', '生抽', '#醬汁', '蠔油', '#芡汁', '生粉', '水', '#醬汁', '糖']);
});

test('數字', () => {
  assert.equal(parseChineseNumber('十二'), 12);
  assert.equal(parseChineseNumber('二十五'), 25);
  assert.equal(parseChineseNumber('兩'), 2);
  assert.equal(parseNumber('1½'), 1.5);
  assert.equal(parseNumber('3/4'), 0.75);
  assert.equal(parseAmount('8 隻').qty, 8);
  assert.equal(parseAmount('少許').vague, '少許');
  assert.equal(parseAmount('生抽 1 茶匙'), null);
});

test('顯示份量：分數、公制湊整、磅一個小數', () => {
  assert.equal(formatNumber(0.5, '隻'), '½');
  assert.equal(formatNumber(2.6, '隻'), '2½');
  assert.equal(formatNumber(2.67, '個'), '2⅔');
  assert.equal(formatNumber(1.5, '杯'), '1½');
  assert.equal(formatNumber(0.125, '茶匙'), '⅛');
  assert.equal(formatNumber(333, '克'), '335');
  assert.equal(formatNumber(12.4, '克'), '12');
  assert.equal(formatNumber(7.5, '克'), '7.5');
  assert.equal(formatNumber(1.33, '磅'), '1.3');
  assert.equal(formatNumber(0.99, '斤'), '1');
  assert.equal(formatNumber(5.3, '兩'), '5.5');
  assert.equal(formatAmount(parseIngredientLine('薑 2-3 片')), '2–3 片');
  assert.equal(formatItemLine(parseIngredientLine('番茄 3 個（切角）')), '番茄 3 個（切角）');
});

test('按份量縮放', () => {
  const it = parseIngredientLine('雞翼 8 隻');
  assert.equal(scaleItem(it, 1.5).qty, 12);
  assert.equal(formatAmount(scaleItem(parseIngredientLine('糖 1 茶匙'), 0.5)), '½ 茶匙');
  assert.equal(scaleItem(parseIngredientLine('鹽 少許'), 3).vague, '少許', '少許不縮放');
  const r = scaleItem(parseIngredientLine('薑 2-3 片'), 2);
  assert.deepEqual([r.qty, r.qtyMax], [4, 6]);
});

test('重量換算：公制、磅、斤兩；太少不換', () => {
  const pork = parseIngredientLine('豬肉 300 克');
  assert.equal(formatAmount(convertItem(pork, 'imperial')), '10.6 安士');
  assert.equal(formatAmount(convertItem(pork, 'hk')), '8 兩');
  assert.equal(formatAmount(convertItem(scaleItem(pork, 2), 'hk')), '1 斤');
  assert.equal(formatAmount(convertItem(scaleItem(pork, 2), 'imperial')), '1.3 磅');
  assert.equal(formatAmount(convertItem(parseIngredientLine('牛肉 1 磅'), 'metric')), '455 克');
  assert.equal(formatAmount(convertItem(parseIngredientLine('糖 5 克'), 'hk')), '5 克');
  assert.equal(formatAmount(convertItem(parseIngredientLine('生抽 2 湯匙'), 'metric')), '2 湯匙', '容量不換');
  assert.equal(convertItem(pork, 'original'), pork);
});
