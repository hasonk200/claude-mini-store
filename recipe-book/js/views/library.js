// 食譜：搜尋、分類、最愛、快手菜、排序；「雪櫃有乜」用手頭材料搵餸。
import { html, cls } from '../dom.js';
import { icon } from '../icons.js';
import { go, href } from '../ctx.js';
import { state } from '../store.js';
import { CATEGORIES } from '../lib/recipe.js';
import { SORTS, searchRecipes, searchByFridge } from '../lib/search.js';
import { ingredientItems } from '../lib/ingredients.js';
import { isPantry, canonicalName } from '../lib/shopping.js';
import { splitTerms } from '../lib/text.js';
import { recipeCard, emptyState, chip } from './parts.js';

const keep = (q, patch) => ({ q: q.q, cat: q.cat, fav: q.fav, quick: q.quick, sort: q.sort, mode: q.mode, ...patch });

let commonCache = { key: '', list: [] };
/** 食譜入面最常見嘅材料（雪櫃模式快速加）。 */
function commonIngredients() {
  const key = state.recipes.map((r) => r.updatedAt).join(',');
  if (commonCache.key === key) return commonCache.list;
  const count = new Map();
  for (const r of state.recipes) {
    const seen = new Set();
    for (const it of ingredientItems(r.ingredients)) {
      if (isPantry(it.name, state.settings.pantry)) continue;
      const n = canonicalName(it.name);
      if (!n || n.length > 4 || seen.has(n)) continue;
      seen.add(n);
      count.set(n, (count.get(n) || 0) + 1);
    }
  }
  const list = [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([n]) => n);
  commonCache = { key, list };
  return list;
}

function fridgeView(q) {
  const results = searchByFridge(state.recipes, q.q || '', state.settings.pantry);
  const terms = splitTerms(q.q || '');
  return html`
    <p class="muted fridge-help">打低雪櫃有乜（用空格分開），排最前嘅係最少嘢要買嘅餸。鹽、糖、豉油呢啲常備材料唔計。</p>
    <div class="chips wrap" role="group" aria-label="常見材料">
      ${commonIngredients().map((n) => chip(n, { act: 'fridge-add', data: { name: n }, pressed: terms.includes(n) }))}
    </div>
    ${!terms.length
      ? ''
      : results.length
        ? html`<p class="result-count" role="status">搵到 ${results.length} 個食譜</p>
            <div class="grid cards">
              ${results.map(({ recipe, match }) =>
                recipeCard(recipe, {
                  extra: html`<p class="fridge-match">
                    <span class="have">${icon('check')}有：${match.have.join('、')}</span>
                    ${match.missing.length ? html`<span class="missing">仲欠：${match.missing.join('、')}</span>` : html`<span class="have-all">材料齊晒！</span>`}
                  </p>`,
                }),
              )}
            </div>`
        : emptyState({ title: '冇食譜用到呢啲材料', body: '試吓少打一兩樣，或者用材料嘅常見叫法（例如「豬肉」「番茄」）。' })}`;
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
    <div class="chips scroll" role="group" aria-label="分類">
      ${chip('全部', { link: href('/recipes', keep(q, { cat: '' })), pressed: !q.cat })}
      ${CATEGORIES.map((c) => chip(c.label, { link: href('/recipes', keep(q, { cat: c.id })), pressed: q.cat === c.id }))}
    </div>
    <div class="filter-row">
      ${chip('我的最愛', { link: href('/recipes', keep(q, { fav: q.fav === '1' ? '' : '1' })), pressed: q.fav === '1', iconName: q.fav === '1' ? 'heartFill' : 'heart' })}
      ${chip('30 分鐘內', { link: href('/recipes', keep(q, { quick: q.quick === '1' ? '' : '1' })), pressed: q.quick === '1', iconName: 'clock' })}
    </div>
    <div class="result-bar">
      <p class="result-count" role="status">${filtered ? `搵到 ${results.length} 個食譜` : `共 ${results.length} 個食譜`}</p>
      <label class="sort">
        <span class="sr-only">排序</span>
        <select data-change="lib-sort">
          ${SORTS.map((s) => html`<option value=${s.id} selected=${(q.sort || (q.q ? 'smart' : 'new')) === s.id ? '' : null}>${s.label}</option>`)}
        </select>
      </label>
    </div>
    ${results.length
      ? html`<div class="grid cards">${results.map(({ recipe }, i) => recipeCard(recipe, { eager: i < 2 }))}</div>`
      : state.recipes.length
        ? emptyState({
            title: q.q ? `搵唔到「${q.q}」` : '冇食譜啱呢啲條件',
            body: '試吓其他字眼，或者清除篩選。',
            action: html`<a class="btn btn-ghost" href="#/recipes">清除篩選</a>`,
          })
        : emptyState({
            title: '仲未有食譜',
            body: '撳「加新食譜」自己寫，或者直接貼上 WhatsApp 傳嚟嘅食譜。',
            action: html`<a class="btn btn-red" href="#/new">${icon('plus')}<span>加新食譜</span></a>`,
          })}`;
}

export default {
  title: (route) => (route.query.mode === 'fridge' ? '雪櫃有乜' : '食譜'),
  render(route) {
    const q = route.query;
    const fridge = q.mode === 'fridge';
    return html`<div class="library">
      <header class="page-head">
        <div class="page-head-text"><h1 class="page-title" id="page-title" tabindex="-1">食譜</h1></div>
        <div class="seg" role="group" aria-label="搵食譜方法">
          <a class=${cls('seg-btn', !fridge && 'on')} href=${href('/recipes', keep(q, { mode: '', q: fridge ? '' : q.q }))} aria-current=${!fridge ? 'page' : null}>搵食譜</a>
          <a class=${cls('seg-btn', fridge && 'on')} href=${href('/recipes', { mode: 'fridge' })} aria-current=${fridge ? 'page' : null}>${icon('fridge')}雪櫃有乜</a>
        </div>
      </header>
      <label class="search">
        ${icon(fridge ? 'fridge' : 'search')}
        <span class="sr-only">${fridge ? '雪櫃有乜材料' : '搜尋食譜'}</span>
        <input type="search" data-input="lib-q" value=${q.q || ''} placeholder=${fridge ? '例如：雞蛋 番茄 豬肉' : '搜尋菜名、材料或標籤'} enterkeyhint="search" autocomplete="off">
      </label>
      ${fridge ? fridgeView(q) : listView(q)}
      <a class="fab" href="#/new">${icon('plus')}<span>加新食譜</span></a>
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
