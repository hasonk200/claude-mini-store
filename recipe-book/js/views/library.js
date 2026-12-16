// 食譜：搜尋、分類、最愛、快手菜、排序；「雪櫃有乜」用手頭材料搵餸。
import { html, cls } from '../dom.js';
import { L } from '../i18n.js';
import { icon } from '../icons.js';
import { go, href } from '../ctx.js';
import { state } from '../store.js';
import { CATEGORIES } from '../lib/recipe.js';
import { SORTS, searchRecipes, searchByFridge } from '../lib/search.js';
import { ingredientItems, isLatinText } from '../lib/ingredients.js';
import { isPantry, canonicalName } from '../lib/shopping.js';
import { splitTerms } from '../lib/text.js';
import { recipeCard, emptyState, chip } from './parts.js';

const keep = (q, patch) => ({ q: q.q, cat: q.cat, fav: q.fav, quick: q.quick, sort: q.sort, mode: q.mode, ...patch });

// 英文材料名揀主角字：pork ribs → pork、rib；形容詞同做法唔要。
const EN_SKIP = new Set([
  'fresh', 'large', 'small', 'medium', 'minced', 'chopped', 'sliced', 'diced', 'dried', 'ground', 'light', 'dark', 'boneless',
  'skinless', 'cooked', 'raw', 'whole', 'thinly', 'finely', 'and', 'the', 'for', 'optional', 'frozen', 'cold', 'hot', 'warm',
  'plain', 'white', 'red', 'green', 'black', 'extra', 'virgin', 'spring', 'baby', 'shredded', 'grated', 'peeled', 'leftover',
]);
const singular = (w) => (/ies$/.test(w) ? w.replace(/ies$/, 'y') : /(o|ch|sh|x)es$/.test(w) ? w.replace(/es$/, '') : /[^s]s$/.test(w) ? w.slice(0, -1) : w);
// 回傳 [[合併用嘅鍵, 掣上面顯示嘅字]]
function fridgeWords(name) {
  if (!isLatinText(name)) {
    const n = canonicalName(name);
    const label = name.replace(/(碎|片|絲|粒|段|末|蓉|丁)$/u, '') || name;
    return n && n.length <= 4 ? [[n, [...label].length <= 4 ? label : n]] : [];
  }
  return name.toLowerCase().split(/[^a-z]+/).filter((w) => w.length >= 3 && !EN_SKIP.has(w)).map((w) => [singular(w), singular(w)]);
}

let commonCache = { key: '', list: [] };
/** 食譜入面最常見嘅材料（雪櫃模式快速加）。 */
function commonIngredients() {
  const key = state.recipes.map((r) => `${r.updatedAt}${r.translated ? 'e' : ''}`).join(',');
  if (commonCache.key === key) return commonCache.list;
  const count = new Map();
  const labels = new Map();
  for (const r of state.recipes) {
    const seen = new Set();
    for (const it of ingredientItems(r.ingredients)) {
      if (isPantry(it.name, state.settings.pantry)) continue;
      for (const [n, label] of fridgeWords(it.name)) {
        if (seen.has(n)) continue;
        seen.add(n);
        if (!labels.has(n)) labels.set(n, label);
        count.set(n, (count.get(n) || 0) + 1);
      }
    }
  }
  const list = [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([n]) => labels.get(n));
  commonCache = { key, list };
  return list;
}

function fridgeView(q) {
  const results = searchByFridge(state.recipes, q.q || '', state.settings.pantry);
  const terms = splitTerms(q.q || '');
  return html`
    <p class="muted fridge-help">${L('打低雪櫃有乜（用空格分開），排最前嘅係最少嘢要買嘅餸。鹽、糖、豉油呢啲常備材料唔計。', 'Type what’s in your fridge (separate with spaces). Dishes that need the fewest extra things come first. Pantry basics like salt, sugar and soy sauce don’t count.')}</p>
    <div class="chips wrap" role="group" aria-label=${L('常見材料', 'Common ingredients')}>
      ${commonIngredients().map((n) => chip(n, { act: 'fridge-add', data: { name: n }, pressed: terms.includes(n) }))}
    </div>
    ${!terms.length
      ? ''
      : results.length
        ? html`<p class="result-count" role="status">${L(`搵到 ${results.length} 個食譜`, `${results.length} recipe${results.length === 1 ? '' : 's'} found`)}</p>
            <div class="grid cards">
              ${results.map(({ recipe, match }) =>
                recipeCard(recipe, {
                  extra: html`<p class="fridge-match">
                    <span class="have">${icon('check')}${L(`有：${match.have.join('、')}`, `Have: ${match.have.join(', ')}`)}</span>
                    ${match.missing.length ? html`<span class="missing">${L(`仲欠：${match.missing.join('、')}`, `Still need: ${match.missing.join(', ')}`)}</span>` : html`<span class="have-all">${L('材料齊晒！', 'You have everything!')}</span>`}
                  </p>`,
                }),
              )}
            </div>`
        : emptyState({
            title: L('冇食譜用到呢啲材料', 'No recipes use these ingredients'),
            body: L('試吓少打一兩樣，或者用材料嘅常見叫法（例如「豬肉」「番茄」）。', 'Try fewer items, or use common names like “pork” or “tomato”.'),
          })}`;
}

function listView(q) {
  const results = searchRecipes(state.recipes, q.q || '', {
    category: q.cat || '',
    favorites: q.fav === '1',
    maxMinutes: q.quick === '1' ? 30 : 0,
    sort: q.sort || (q.q ? 'smart' : 'new'),
  });
  const filtered = Boolean(q.q || q.cat || q.fav || q.quick);
  return html`
    <div class="chips scroll" role="group" aria-label=${L('分類', 'Categories')}>
      ${chip(L('全部', 'All'), { link: href('/recipes', keep(q, { cat: '' })), pressed: !q.cat })}
      ${CATEGORIES.map((c) => chip(c.label, { link: href('/recipes', keep(q, { cat: c.id })), pressed: q.cat === c.id }))}
    </div>
    <div class="filter-row">
      ${chip(L('我的最愛', 'Favourites'), { link: href('/recipes', keep(q, { fav: q.fav === '1' ? '' : '1' })), pressed: q.fav === '1', iconName: q.fav === '1' ? 'heartFill' : 'heart' })}
      ${chip(L('30 分鐘內', 'Under 30 min'), { link: href('/recipes', keep(q, { quick: q.quick === '1' ? '' : '1' })), pressed: q.quick === '1', iconName: 'clock' })}
    </div>
    <div class="result-bar">
      <p class="result-count" role="status">${filtered
        ? L(`搵到 ${results.length} 個食譜`, `${results.length} recipe${results.length === 1 ? '' : 's'} found`)
        : L(`共 ${results.length} 個食譜`, `${results.length} recipe${results.length === 1 ? '' : 's'}`)}</p>
      <label class="sort">
        <span class="sr-only">${L('排序', 'Sort')}</span>
        <select data-change="lib-sort">
          ${SORTS.map((s) => html`<option value=${s.id} selected=${(q.sort || (q.q ? 'smart' : 'new')) === s.id ? '' : null}>${s.label}</option>`)}
        </select>
      </label>
    </div>
    ${results.length
      ? html`<div class="grid cards">${results.map(({ recipe }, i) => recipeCard(recipe, { eager: i < 2 }))}</div>`
      : state.recipes.length
        ? emptyState({
            title: q.q ? L(`搵唔到「${q.q}」`, `Nothing found for “${q.q}”`) : L('冇食譜啱呢啲條件', 'No recipes match these filters'),
            body: L('試吓其他字眼，或者清除篩選。', 'Try other words, or clear the filters.'),
            action: html`<a class="btn btn-ghost" href="#/recipes">${L('清除篩選', 'Clear filters')}</a>`,
          })
        : emptyState({
            title: L('仲未有食譜', 'No recipes yet'),
            body: L('撳「加新食譜」自己寫，或者直接貼上 WhatsApp 傳嚟嘅食譜。', 'Tap “New recipe” to write one, or paste a recipe someone sent you.'),
            action: html`<a class="btn btn-red" href="#/new">${icon('plus')}<span>${L('加新食譜', 'New recipe')}</span></a>`,
          })}`;
}

export default {
  title: (route) => (route.query.mode === 'fridge' ? L('雪櫃有乜', 'What’s in the fridge') : L('食譜', 'Recipes')),
  render(route) {
    const q = route.query;
    const fridge = q.mode === 'fridge';
    return html`<div class="library">
      <header class="page-head">
        <div class="page-head-text"><h1 class="page-title" id="page-title" tabindex="-1">${L('食譜', 'Recipes')}</h1></div>
        <div class="seg" role="group" aria-label=${L('搵食譜方法', 'How to find recipes')}>
          <a class=${cls('seg-btn', !fridge && 'on')} href=${href('/recipes', keep(q, { mode: '', q: fridge ? '' : q.q }))} aria-current=${!fridge ? 'page' : null}>${L('搵食譜', 'Search')}</a>
          <a class=${cls('seg-btn', fridge && 'on')} href=${href('/recipes', { mode: 'fridge' })} aria-current=${fridge ? 'page' : null}>${icon('fridge')}${L('雪櫃有乜', 'Fridge')}</a>
        </div>
      </header>
      <label class="search">
        ${icon(fridge ? 'fridge' : 'search')}
        <span class="sr-only">${fridge ? L('雪櫃有乜材料', 'Ingredients in your fridge') : L('搜尋食譜', 'Search recipes')}</span>
        <input type="search" data-input="lib-q" value=${q.q || ''} placeholder=${fridge ? L('例如：雞蛋 番茄 豬肉', 'e.g. egg tomato pork') : L('搜尋菜名、材料或標籤', 'Search dishes, ingredients or tags')} enterkeyhint="search" autocomplete="off">
      </label>
      ${fridge ? fridgeView(q) : listView(q)}
      <a class="fab" href="#/new">${icon('plus')}<span>${L('加新食譜', 'New recipe')}</span></a>
    </div>`;
  },
  inputs: {
    'lib-q'(value, el, route) {
      go('/recipes', keep(route.query, { q: value.trim() ? value : '' }), { replace: true });
    },
  },
  changes: {
    'lib-sort'(value, el, route) {
      go('/recipes', keep(route.query, { sort: value }), { replace: true });
    },
  },
  actions: {
    'fridge-add'({ name }, el, route) {
      const terms = (route.query.q || '').split(/\s+/).filter(Boolean);
      const next = terms.includes(name) ? terms.filter((t) => t !== name) : [...terms, name];
      go('/recipes', { mode: 'fridge', q: next.join(' ') }, { replace: true });
    },
  },
};
