import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SEED_RECIPES, MENU_TEMPLATES } from '../js/seed.js';
import { PHOTOS } from '../js/photos.js';
import { sanitizeRecipe } from '../js/lib/recipe.js';
import { parseIngredients } from '../js/lib/ingredients.js';
import { findDurations } from '../js/lib/steps.js';

const root = fileURLToPath(new URL('..', import.meta.url));

test('seed recipes survive sanitizeRecipe with their ids', () => {
  const ids = new Set();
  for (const r of SEED_RECIPES) {
    const clean = sanitizeRecipe(r);
    assert.ok(clean, r.title);
    assert.equal(clean.id, r.id);
    assert.equal(clean.seed, r.seed);
    assert.equal(clean.title, r.title);
    assert.equal(clean.steps.length, r.steps.length, `${r.title} steps`);
    assert.ok(!ids.has(r.id), `duplicate ${r.id}`);
    ids.add(r.id);
  }
  assert.equal(SEED_RECIPES.length, 31);
});

test('every seed ingredient line has a name and an amount', () => {
  for (const r of SEED_RECIPES) {
    for (const it of parseIngredients(r.ingredients)) {
      if (it.type !== 'item') continue;
      assert.ok(it.name && it.name.length <= 12, `${r.title}: name「${it.name}」from「${it.raw}」`);
      assert.ok(it.qty != null || it.vague, `${r.title}: no amount in「${it.raw}」`);
    }
  }
});

test('step timers are sensible (15 s to 3 h)', () => {
  for (const r of SEED_RECIPES) {
    for (const s of r.steps) {
      for (const d of findDurations(s)) {
        assert.ok(d.seconds >= 15 && d.seconds <= 3 * 3600, `${r.title}:「${d.text}」in「${s.slice(0, 30)}…」`);
      }
    }
  }
});

test('seed photos exist on disk and carry a credit', () => {
  for (const [key, p] of Object.entries(PHOTOS)) {
    assert.ok(SEED_RECIPES.some((r) => r.seed === key), `photo for unknown recipe ${key}`);
    assert.match(p.src, /^photos\/[a-z0-9-]+\.webp$/);
    assert.ok(existsSync(root + p.src), `missing ${p.src}`);
    assert.ok(p.credit && p.credit.length > 4, `credit for ${key}`);
  }
});

test('menu templates cover a whole week and point at seed recipes', () => {
  const ids = new Set(SEED_RECIPES.map((r) => r.id));
  for (const t of MENU_TEMPLATES) {
    assert.deepEqual(Object.keys(t.days).map(Number).sort(), [0, 1, 2, 3, 4, 5, 6], t.name);
    for (const day of Object.values(t.days)) {
      assert.ok(day.items.length > 0);
      for (const it of day.items) {
        assert.ok(ids.has(it.recipeId), `${t.name}: ${it.recipeId}`);
        assert.equal(it.meal, 'dinner');
      }
    }
  }
});
