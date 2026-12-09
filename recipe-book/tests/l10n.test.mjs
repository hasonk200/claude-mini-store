import test from 'node:test';
import assert from 'node:assert/strict';
import { SEED_RECIPES, MENU_TEMPLATES } from '../js/seed.js';
import { SEED_GUIDES } from '../js/guides-seed.js';
import { RECIPES_EN, TEMPLATES_EN } from '../js/seed-en.js';
import { GUIDES_EN } from '../js/guides-en.js';
import { sanitizeRecipe } from '../js/lib/recipe.js';
import { sanitizeGuide, guideForName } from '../js/lib/guides.js';
import { parseIngredients, ingredientItems } from '../js/lib/ingredients.js';
import { setLang } from '../js/i18n.js';
import { localRecipe, localGuide, localTemplates } from '../js/l10n.js';
import { toSimplified } from '../js/lib/hans.js';
import { normalize } from '../js/lib/text.js';

const groups = (text) => parseIngredients(text).filter((x) => x.type === 'group').length;
const lines = (text) => parseIngredients(text).filter((x) => x.type !== 'group').length;
const recipes = SEED_RECIPES.map((r) => sanitizeRecipe(r));
const guides = SEED_GUIDES.map((g) => sanitizeGuide(g));

test('每個內建食譜都有英文版，材料行數同分組一樣', () => {
  assert.deepEqual(Object.keys(RECIPES_EN).sort(), SEED_RECIPES.map((r) => r.seed).sort());
  for (const r of SEED_RECIPES) {
    const en = RECIPES_EN[r.seed];
    assert.ok(en.title && en.summary && en.source, r.seed);
    assert.equal(lines(en.ingredients), lines(r.ingredients), `${r.seed} 材料行數`);
    assert.equal(groups(en.ingredients), groups(r.ingredients), `${r.seed} 分組`);
    assert.equal(en.steps.length, r.steps.length, `${r.seed} 步驟數`);
    assert.doesNotMatch(JSON.stringify(en), /[一-鿿]/u, `${r.seed} 仲有中文字`);
  }
});

test('英文模式：食譜翻譯晒，仲記住中文菜名；改過嘅欄位唔會俾英文蓋過', () => {
  setLang('en');
  try {
    const r = recipes.find((x) => x.seed === 'tomato-egg');
    const en = localRecipe(r);
    assert.equal(en.title, 'Tomato and Egg Stir-fry');
    assert.equal(en.zhTitle, r.title);
    const edited = localRecipe({ ...r, title: '我嘅番茄炒蛋' });
    assert.equal(edited.title, '我嘅番茄炒蛋');
    assert.equal(edited.summary, RECIPES_EN['tomato-egg'].summary);
  } finally {
    setLang('zh-Hant');
  }
  assert.equal(localRecipe(recipes[0]), recipes[0]);
});

test('每篇內建食材筆記都有英文版，英文模式照樣用中文別名配對', () => {
  assert.deepEqual(Object.keys(GUIDES_EN).sort(), SEED_GUIDES.map((g) => g.seed).sort());
  setLang('en');
  try {
    const gs = guides.map(localGuide);
    assert.equal(gs.find((g) => g.seed === 'pork-butt').name, 'Pork Butt (Shoulder Butt)');
    assert.equal(guideForName('梅頭', gs)?.seed, 'pork-butt');
    assert.equal(guideForName('pork spare ribs', gs)?.seed, 'pork-ribs');
    assert.equal(guideForName('beef tenderloin', gs), null);
    assert.equal(guideForName('chicken stock', gs), null);
    // 每個內建食譜：中英文配到嘅筆記一樣
    for (const r of recipes) {
      const zhHits = ingredientItems(r.ingredients).map((it) => guideForName(it.name, guides)?.seed).filter(Boolean);
      const enHits = ingredientItems(localRecipe(r).ingredients).map((it) => guideForName(it.name, gs)?.seed).filter(Boolean);
      assert.deepEqual(enHits.sort(), zhHits.sort(), r.seed);
    }
  } finally {
    setLang('zh-Hant');
  }
});

test('菜單範本有英文版，日子對得上', () => {
  assert.deepEqual(Object.keys(TEMPLATES_EN).sort(), MENU_TEMPLATES.map((t) => t.id).sort());
  setLang('en');
  try {
    for (const t of localTemplates()) {
      const en = TEMPLATES_EN[t.id];
      assert.equal(t.name, en.name);
      for (const d of Object.keys(t.days)) assert.equal(t.days[d].note, en.days[d], `${t.id} ${d}`);
    }
  } finally {
    setLang('zh-Hant');
  }
});

test('简体：轉換後配對同搜尋照樣搵到繁體', () => {
  assert.equal(toSimplified('豬排骨'), '猪排骨');
  assert.equal(normalize('猪排骨'), normalize('豬排骨'));
  assert.equal(guideForName('猪排骨', guides)?.seed, 'pork-ribs');
  assert.equal(guideForName('鸡中翼', guides)?.seed, 'chicken-wings');
});
