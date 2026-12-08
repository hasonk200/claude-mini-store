import test from 'node:test';
import assert from 'node:assert/strict';
import { renderMarkdown, markdownSummary } from '../js/lib/markdown.js';
import { sanitizeGuide, guideForName, relatedRecipes, relatedGuides, searchGuides, splitAliases, mergeGuides } from '../js/lib/guides.js';
import { SEED_GUIDES } from '../js/guides-seed.js';
import { SEED_RECIPES } from '../js/seed.js';
import { buildBackup, readBackup } from '../js/lib/backup.js';

const guides = SEED_GUIDES.map((g) => sanitizeGuide(g));

test('markdown: headings, nested lists, bold, rules and quotes', () => {
  const out = renderMarkdown('## 推介\n\n- **中式**\n  - 炸豬扒：外脆\n  - 回鍋肉\n- 西式\n\n---\n\n> 提提你\n\n普通一段\n第二行');
  assert.match(out, /<h3>推介<\/h3>/);
  assert.match(out, /<ul><li><strong>中式<\/strong><ul><li>炸豬扒：外脆<\/li><li>回鍋肉<\/li><\/ul><\/li><li>西式<\/li><\/ul>/);
  assert.match(out, /<hr>/);
  assert.match(out, /<blockquote>提提你<\/blockquote>/);
  assert.match(out, /<p>普通一段<br>第二行<\/p>/);
});

test('markdown: the user’s ● ○ bullets and numbered lists', () => {
  const out = renderMarkdown('● **中式：**\n\n○ **炸豬扒**：切厚片\n\n○ **回鍋肉**\n\n1. 第一\n2. 第二');
  assert.match(out, /<ul><li><strong>中式：<\/strong><ul><li><strong>炸豬扒<\/strong>：切厚片<\/li><li><strong>回鍋肉<\/strong><\/li><\/ul><\/li><\/ul>/);
  assert.match(out, /<ol><li>第一<\/li><li>第二<\/li><\/ol>/);
});

test('markdown: tables get a header row and row headers', () => {
  const out = renderMarkdown('| 特徵 | 大里脊 | 小里脊 |\n|---|---|---|\n| **口感** | 實 | 嫩 |');
  assert.match(out, /<thead><tr><th scope="col">特徵<\/th><th scope="col">大里脊<\/th><th scope="col">小里脊<\/th><\/tr><\/thead>/);
  assert.match(out, /<tr><th scope="row"><strong>口感<\/strong><\/th><td>實<\/td><td>嫩<\/td><\/tr>/);
});

test('markdown: everything is escaped, links keep only their text', () => {
  const out = renderMarkdown('<img src=x onerror=alert(1)> [網站](javascript:alert(1)) **<b>粗</b>**');
  assert.ok(!out.includes('<img'));
  assert.ok(!out.includes('javascript:'));
  assert.match(out, /&lt;img src=x onerror=alert\(1\)&gt; 網站 <strong>&lt;b&gt;粗&lt;\/b&gt;<\/strong>/);
});

test('markdown summary skips headings and bullets', () => {
  assert.equal(markdownSummary('## 推介\n- **特點：** 好嫩'), '特點： 好嫩');
  assert.equal(markdownSummary(''), '');
  assert.equal(markdownSummary('一二三四五六', 3), '一二三…');
});

test('seed guides are valid and keep their ids', () => {
  assert.equal(guides.length, SEED_GUIDES.length);
  for (const [i, g] of guides.entries()) {
    assert.equal(g.id, SEED_GUIDES[i].id);
    assert.ok(g.body.length > 50, g.name);
  }
  // 用戶冇寫嘅筆記頁頂一定要講明係 App 補嘅
  for (const g of guides.filter((x) => !['guide-pork-loin', 'guide-pork-tenderloin', 'guide-pork-loin-vs-tenderloin'].includes(x.id))) {
    assert.match(g.body.split('\n')[0], /^> 呢頁係「煮意」幫你補嘅基本建議/, g.name);
  }
});

test('ingredient names find the right guide, and butter is not beef', () => {
  assert.equal(guideForName('豬柳', guides)?.name, '豬小里脊');
  assert.equal(guideForName('豬柳片', guides)?.name, '豬小里脊');
  assert.equal(guideForName('豬扒', guides)?.name, '豬大里脊');
  assert.equal(guideForName('pork tenderloin', guides)?.name, '豬小里脊');
  assert.equal(guideForName('Sirloin Tip Roast', guides)?.name, '後腿腱子肉');
  assert.equal(guideForName('牛油', guides), null);
  assert.equal(guideForName('豬排骨', guides)?.name, '豬排骨', 'pork ribs now have their own page, not the loin page');
  assert.equal(guideForName('免治豬肉', guides), null);
  assert.equal(guideForName('牛排骨', guides), null, 'beef ribs are not the pork ribs guide');
  assert.equal(guideForName('排骨', guides)?.name, '豬排骨');
  assert.equal(guideForName('五花肉片', guides)?.name, '五花腩');
  assert.equal(guideForName('雞中翼', guides)?.name, '雞翼');
  assert.equal(guideForName('雞髀扒', guides)?.name, '雞髀肉');
  assert.equal(guideForName('三文魚扒', guides)?.name, '魚柳');
  assert.equal(guideForName('Flat Iron Steak', guides)?.name, '牛板腱');
  assert.equal(guideForName('雞蛋', guides), null);
});

test('every seed guide photo exists and carries a credit', async () => {
  const { existsSync } = await import('node:fs');
  const root = new URL('..', import.meta.url);
  for (const g of SEED_GUIDES) {
    if (!g.photo) continue;
    assert.match(g.photo, /^photos\/g-[a-z0-9-]+\.webp$/);
    assert.ok(existsSync(new URL(g.photo, root)), g.photo);
    assert.ok(existsSync(new URL(g.photo.replace('.webp', '-sm.webp'), root)), `${g.photo} small`);
    assert.ok(g.photoCredit && g.photoCredit.length > 4, g.name);
  }
  assert.ok(SEED_GUIDES.filter((g) => g.photo).length >= 13);
});

test('guides link to the recipes that use them and to each other', () => {
  const recipes = SEED_RECIPES;
  const tender = guides.find((g) => g.name === '豬小里脊');
  const loin = guides.find((g) => g.name === '豬大里脊');
  assert.deepEqual(relatedRecipes(tender, recipes, guides).map((r) => r.title), ['青椒炒肉絲']);
  assert.deepEqual(relatedRecipes(loin, recipes, guides).map((r) => r.title), ['綠咖喱豬扒飯']);
  const compare = guides.find((g) => g.name.includes('定'));
  assert.ok(relatedGuides(tender, guides).includes(compare));
  assert.ok(relatedGuides(compare, guides).includes(loin));
});

test('guide search and aliases', () => {
  assert.equal(searchGuides(guides, '豬柳')[0].name, '豬小里脊');
  assert.equal(searchGuides(guides, 'sirloin')[0].name, '後腿腱子肉');
  assert.equal(searchGuides(guides, '').length, guides.length);
  assert.equal(searchGuides(guides, '', { group: 'beef' }).length, 4);
  assert.deepEqual(splitAliases('豬柳、腰柳, 腰柳\nTenderloin'), ['豬柳', '腰柳', 'Tenderloin']);
  assert.equal(sanitizeGuide({ name: '' }), null);
  assert.equal(sanitizeGuide({ name: '雞髀', group: 'nope' }).group, 'other');
});

test('backups carry guides; old backups without guides leave them alone', () => {
  const data = JSON.parse(JSON.stringify(buildBackup({ recipes: [], plan: [], shopping: [], guides, settings: {} })));
  const back = readBackup(data);
  assert.equal(back.guides.length, guides.length);
  delete data.guides;
  assert.equal(readBackup(data).guides, null);
  const newer = { ...guides[0], body: '新版', updatedAt: guides[0].updatedAt + 10 };
  const merged = mergeGuides(guides, [newer, { ...guides[1], updatedAt: 0 }]);
  assert.equal(merged.updated, 1);
  assert.equal(merged.guides.find((g) => g.id === guides[0].id).body, '新版');
});
