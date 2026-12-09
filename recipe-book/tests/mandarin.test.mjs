import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { toMandarin } from '../js/lib/mandarin.js';
import { setLang, toHans, toOut, L } from '../js/i18n.js';
import { SEED_RECIPES } from '../js/seed.js';
import { SEED_GUIDES } from '../js/guides-seed.js';
import { sanitizeRecipe } from '../js/lib/recipe.js';
import { sanitizeGuide, guideForName } from '../js/lib/guides.js';
import { searchRecipes, searchByFridge } from '../js/lib/search.js';
import { keepUntranslated } from '../js/l10n.js';

test('規則冇重複（重複會令前面嗰條無效）', () => {
  const src = readFileSync(new URL('../js/lib/mandarin.js', import.meta.url), 'utf8');
  const body = src.slice(src.indexOf('const RULES = `') + 15, src.indexOf('`;'));
  const keys = body.split('\n').filter((l) => l.indexOf('=') > 0).map((l) => l.slice(0, l.indexOf('=')));
  const dup = keys.filter((k, i) => keys.indexOf(k) !== i);
  assert.deepEqual(dup, []);
});

test('廣東話 → 简体普通話', () => {
  const cases = {
    '呢個食譜冇材料可以加。': '这个食谱没有材料可以加。',
    '雪櫃有乜': '冰箱里有什么',
    '薯仔 2 個': '土豆 2 个',
    '撳「加新食譜」自己寫': '点「新建食谱」自己写',
    '儲存唔到，請再試一次。': '保存失败，请再试一次。',
    '熱鑊落油，爆香蒜蓉': '热锅放油，爆香蒜蓉',
    '排骨冷水落鍋，大火煲滾': '排骨冷水下锅，大火烧开',
    '熄火冚蓋焗 10 分鐘': '关火盖上盖子焖 10 分钟',
    '焗爐 200°C 焗 20 分鐘': '烤箱 200°C 烤 20 分钟',
    '用鹽、黑胡椒同一小撮糖調味': '用盐、黑胡椒和一小撮糖调味',
    '每家番茄酸度唔同': '每家番茄酸度不同',
    '小朋友最愛': '小朋友最爱',
    '加入最愛': '加入收藏',
    '香港叫「梅頭」，內地叫「梅花肉」': '香港叫「梅头」，内地叫「梅花肉」',
  };
  for (const [canto, cn] of Object.entries(cases)) assert.equal(toHans(canto), cn, canto);
});

test('本身係普通話（简体）嘅字唔會俾改壞', () => {
  for (const s of ['同时加入盐，先炒香，再放入食用油', '不同的食谱', '耐心等待十分钟', '世界上最好吃的焗饭', '鸡蛋打匀后倒入锅中']) {
    assert.equal(toMandarin(s), s, s);
  }
  assert.equal(toMandarin('關係'), '關係'.replace('關係', '关系'));
});

test('L() 第三個參數：简体模式直接用普通話寫法', () => {
  setLang('zh-Hans');
  try {
    assert.equal(L('易', 'Easy', '简单'), '简单');
    assert.equal(toOut(L('今日', 'Today')), '今天');
  } finally {
    setLang('zh-Hant');
  }
  assert.equal(L('易', 'Easy', '简单'), '易');
  assert.equal(toOut('今日'), '今日');
});

test('用普通話叫法搜尋、雪櫃模式、食材筆記都配得到', () => {
  const recipes = SEED_RECIPES.map((r) => sanitizeRecipe(r));
  const hit = searchRecipes(recipes, '土豆').map((x) => x.recipe.seed);
  assert.ok(hit.includes('tomato-beef-brisket'), hit.join());
  const fridge = searchByFridge(recipes, '土豆 鸡蛋', []).map((x) => x.recipe.seed);
  assert.ok(fridge.includes('di-san-xian'), fridge.join());
  const guides = SEED_GUIDES.map((g) => sanitizeGuide(g));
  assert.equal(guideForName('鸡翅', guides)?.seed, 'chicken-wings');
  assert.equal(guideForName('猪排', guides)?.seed, 'pork-loin');
  assert.equal(guideForName('梅花肉', guides)?.seed, 'pork-butt');
});

test('简体模式儲存：冇改過嘅欄位放返繁體廣東話原文', () => {
  const old = sanitizeRecipe(SEED_RECIPES.find((r) => r.seed === 'tomato-egg'));
  setLang('zh-Hans');
  try {
    const shown = { ...old, title: toHans(old.title), steps: old.steps.map(toHans), tips: toHans(old.tips) };
    const edited = { ...shown, title: '我的番茄炒蛋' };
    const out = keepUntranslated(edited, old, shown, sanitizeRecipe);
    assert.equal(out.title, '我的番茄炒蛋');
    assert.deepEqual(out.steps, old.steps);
    assert.equal(out.tips, old.tips);
  } finally {
    setLang('zh-Hant');
  }
});
