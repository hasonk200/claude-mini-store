// 今日：今餐食乜（一張大相，每 10 秒自動換一道）、今日餐單、我的最愛、快手菜、買餸清單、食材筆記。
import { html, cls } from '../dom.js';
import { L, LANGS, lang } from '../i18n.js';

const langShort = () => (LANGS.find((x) => x.id === lang()) || LANGS[0]).short;
import { icon } from '../icons.js';
import { ui, rerender } from '../ctx.js';
import { state, getRecipe, today, planFor, addPlan, removePlan, updatePlan, markCooked } from '../store.js';
import { MEALS, mealForTime, mealLabel, dayLabel } from '../lib/dates.js';
import { pickSuggestion, searchRecipes } from '../lib/search.js';
import { photo, metaRow, favButton, miniCard, emptyState } from './parts.js';
import { toast, buzz } from '../ui.js';

// ---------- 自動換菜 ----------
// 每 10 秒換下一道。滑鼠停喺卡上、用鍵盤揀緊卡入面嘅掣、開咗底部選單、卡唔喺畫面、App 喺背景，都會暫停。
const AUTO_MS = 10000;
let autoTimer = null;
let elapsed = 0;
let lastTick = 0;
const canHover = () => typeof matchMedia === 'function' && matchMedia('(hover: hover)').matches;

function held(el) {
  if (!el || document.hidden || ui.sheet || ui.pickPaused) return true;
  if (canHover() && el.matches(':hover')) return true;
  if (el.querySelector(':focus-visible')) return true;
  const r = el.getBoundingClientRect();
  const visible = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0);
  return visible < r.height * 0.5;
}

function tickAuto() {
  const now = performance.now();
  const dt = Math.min(now - lastTick, 1000);
  lastTick = now;
  const el = document.querySelector('.pick');
  const bar = el?.querySelector('.pick-auto-bar');
  if (held(el)) {
    el?.classList.add('is-held');
    return;
  }
  el.classList.remove('is-held');
  elapsed += dt;
  if (elapsed >= AUTO_MS) {
    nextPick();
    return;
  }
  bar?.style.setProperty('--auto', (elapsed / AUTO_MS).toFixed(3));
}

function startAuto() {
  stopAuto();
  elapsed = 0;
  lastTick = performance.now();
  autoTimer = setInterval(tickAuto, 200);
}

function stopAuto() {
  clearInterval(autoTimer);
  autoTimer = null;
}

/** 換下一道（自動或者撳「換一個」）。 */
function nextPick() {
  elapsed = 0;
  const meal = currentMeal();
  const seen = ui.pick?.seen || [];
  const r = pickSuggestion(state.recipes, { meal, todayIso: today(), exclude: seen.length >= state.recipes.length - 1 ? [ui.pick?.id] : seen });
  if (r) ui.pick = { meal, id: r.id, seen: [...seen, r.id].slice(-12), turn: (ui.pick?.turn || 0) + 1 };
  rerender();
}

function currentMeal() {
  return ui.pick?.meal || mealForTime(new Date());
}

function suggestion(meal) {
  let r = ui.pick && ui.pick.meal === meal ? getRecipe(ui.pick.id) : null;
  if (!r) {
    r = pickSuggestion(state.recipes, { meal, todayIso: today(), exclude: ui.pick?.seen || [] });
    if (r) ui.pick = { meal, id: r.id, seen: [...(ui.pick?.meal === meal ? ui.pick.seen : []), r.id].slice(-12), turn: ui.pick?.turn || 0 };
  }
  return r;
}

function planList(day) {
  const entries = planFor(day).sort((a, b) => MEALS.findIndex((m) => m.id === a.meal) - MEALS.findIndex((m) => m.id === b.meal));
  if (!entries.length) {
    return L(
      html`<p class="muted">今日未排餐單。撳上面「加入餐單」，或者去<a href="#/plan">餐單</a>一次排好成個星期。</p>`,
      html`<p class="muted">Nothing planned for today. Tap “Add to today” above, or plan the whole week in <a href="#/plan">Plan</a>.</p>`,
    );
  }
  return html`<ul class="plan-today">
    ${entries.map((entry) => {
      const r = entry.recipeId ? getRecipe(entry.recipeId) : null;
      const e = r ? { ...entry, title: r.title } : entry;
      return html`<li class=${cls('plan-row', e.done && 'is-done')} data-key=${`pt-${e.id}`}>
        <span class="plan-row-photo">${r ? photo(r) : photo({ title: e.title })}</span>
        <span class="plan-row-text">
          <span class="plan-row-meal">${mealLabel(e.meal)}</span>
          ${r ? html`<a class="plan-row-title" href=${`#/recipe/${r.id}`}>${e.title}</a>` : html`<span class="plan-row-title">${e.title}</span>`}
        </span>
        <button type="button" class=${cls('check-btn', e.done && 'on')} data-act="today-done" data-id=${e.id} aria-pressed=${e.done ? 'true' : 'false'} aria-label=${L(`${e.title}：煮好咗`, `${e.title}: cooked`)}>${icon('check')}</button>
      </li>`;
    })}
  </ul>`;
}

export default {
  title: () => L('今日', 'Today'),
  enter() {
    startAuto();
  },
  leave() {
    stopAuto();
  },
  render() {
    const day = today();
    const meal = currentMeal();
    const m = MEALS.find((x) => x.id === meal);
    const r = suggestion(meal);
    const favs = state.recipes.filter((x) => x.favorite).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 12);
    const quick = searchRecipes(state.recipes, '', { maxMinutes: 30, sort: 'quick' }).slice(0, 10).map((x) => x.recipe);
    const toBuy = state.shopping.filter((x) => !x.checked).length;
    const inPlan = r ? planFor(day).some((e) => e.recipeId === r.id && e.meal === meal) : false;

    return html`<div class="today">
      <header class="today-head">
        <div>
          <p class="today-date">${dayLabel(day)}</p>
          <h1 class="page-title" id="page-title" tabindex="-1">${m.question}</h1>
        </div>
        <div class="today-tools phone-only">
          <button type="button" class="lang-btn" data-act="cycle-lang" aria-label=${L('轉語言', 'Change language')}>${icon('globe')}<span>${langShort()}</span></button>
          <a class="icon-btn" href="#/settings" aria-label=${L('設定', 'Settings')}>${icon('sliders')}</a>
        </div>
      </header>

      <div class="seg meal-seg" role="group" aria-label=${L('揀邊一餐', 'Choose a meal')}>
        ${MEALS.map((x) => html`<button type="button" class=${cls('seg-btn', x.id === meal && 'on')} data-act="meal" data-meal=${x.id} aria-pressed=${x.id === meal ? 'true' : 'false'}>${x.label}</button>`)}
      </div>

      ${r
        ? html`<section class="pick" aria-labelledby="pick-title" data-key=${`pick-${r.id}`}>
            <a class="pick-photo" href=${`#/recipe/${r.id}`} tabindex="-1" aria-hidden="true">${photo(r, { size: 'lg', eager: true, cls: `turn-${(ui.pick?.turn || 0) % 2}` })}</a>
            <div class="pick-body">
              <h2 class="pick-title" id="pick-title"><a href=${`#/recipe/${r.id}`}>${r.title}</a></h2>
              ${r.summary ? html`<p class="pick-summary">${r.summary}</p>` : ''}
              ${metaRow(r, { difficulty: true })}
              <div class="pick-actions">
                <button type="button" class="btn btn-soft" data-act="shuffle">${icon('shuffle')}<span>${L('換一個', 'Another')}</span></button>
                <a class="btn btn-ghost" href=${`#/recipe/${r.id}`}>${L('睇做法', 'See recipe')}</a>
                ${inPlan
                  ? html`<span class="btn btn-done" aria-live="polite">${icon('check')}<span>${L(`已加入${mealLabel(meal)}`, `Added to ${mealLabel(meal).toLowerCase()}`)}</span></span>`
                  : html`<button type="button" class="btn btn-primary" data-act="pick-plan" data-id=${r.id} data-meal=${meal}>${icon('calendar')}<span>${L(`加入今日${mealLabel(meal)}`, `Add to today’s ${mealLabel(meal).toLowerCase()}`)}</span></button>`}
                ${favButton(r)}
              </div>
              <div class="pick-auto">
                <span class="pick-auto-track" aria-hidden="true"><span class="pick-auto-bar"></span></span>
                <button type="button" class="pick-auto-btn" data-act="pick-auto" aria-pressed=${ui.pickPaused ? 'true' : 'false'}>
                  ${icon(ui.pickPaused ? 'play' : 'pause')}<span>${ui.pickPaused ? L('已暫停自動換', 'Auto-switch paused') : L('每 10 秒換一道', 'New dish every 10s')}</span>
                </button>
              </div>
            </div>
          </section>`
        : emptyState({
            title: L('仲未有食譜', 'No recipes yet'),
            body: L('加你第一個食譜，或者喺設定還原示範食譜。', 'Add your first recipe, or restore the sample recipes in Settings.'),
            action: html`<a class="btn btn-red" href="#/new">${icon('plus')}<span>${L('加新食譜', 'New recipe')}</span></a>`,
          })}

      <section class="block" aria-labelledby="today-plan">
        <div class="block-head"><h2 class="block-title" id="today-plan">${L('今日餐單', 'Today’s plan')}</h2><a class="block-more" href="#/plan">${L('成個星期', 'Whole week')}</a></div>
        ${planList(day)}
      </section>

      <section class="block" aria-labelledby="today-favs">
        <div class="block-head"><h2 class="block-title" id="today-favs">${L('我的最愛', 'Favourites')}</h2><a class="block-more" href="#/recipes?fav=1">${L('全部最愛', 'All favourites')}</a></div>
        ${favs.length
          ? html`<ul class="mini-row">${favs.map(miniCard)}</ul>`
          : html`<p class="muted">${L('撳食譜上面嘅「♡ 加入最愛」，常煮嘅餸就會排喺呢度。', 'Tap “♡ Favourite” on a recipe and your go-to dishes will line up here.')}</p>`}
      </section>

      <section class="block" aria-labelledby="today-quick">
        <div class="block-head"><h2 class="block-title" id="today-quick">${L('30 分鐘有得食', 'Ready in 30 minutes')}</h2><a class="block-more" href="#/recipes?quick=1">${L('更多快手菜', 'More quick dishes')}</a></div>
        <ul class="mini-row">${quick.map(miniCard)}</ul>
      </section>

      <div class="today-links">
        <a class="link-card" href="#/shopping">
          ${icon('basket')}
          <span><strong>${L('買餸清單', 'Shopping list')}</strong><span class="muted">${toBuy ? L(`仲有 ${toBuy} 樣未買`, `${toBuy} item${toBuy === 1 ? '' : 's'} to buy`) : L('清單係空嘅', 'The list is empty')}</span></span>
        </a>
        <a class="link-card" href="#/guides">
          ${icon('cleaver')}
          <span><strong>${L('食材筆記', 'Cuts & ingredients')}</strong><span class="muted">${L(`${state.guides.length} 個部位：點揀、點切、煮乜好`, `${state.guides.length} cuts: how to pick, cut and cook them`)}</span></span>
        </a>
      </div>
    </div>`;
  },
  actions: {
    meal({ meal }) {
      elapsed = 0;
      ui.pick = { meal, id: null, seen: [] };
      rerender();
    },
    shuffle() {
      buzz(8);
      nextPick();
    },
    'pick-auto'() {
      ui.pickPaused = !ui.pickPaused;
      elapsed = 0;
      rerender();
    },
    async 'pick-plan'({ id, meal }) {
      const r = getRecipe(id);
      if (!r) return;
      const entry = await addPlan({ date: today(), meal, recipeId: id });
      toast(L(`已將「${r.title}」加入今日${mealLabel(meal)}`, `Added “${r.title}” to today’s ${mealLabel(meal).toLowerCase()}`), {
        action: { label: L('復原', 'Undo'), run: async () => { await removePlan(entry.id); } },
      });
    },
    async 'today-done'({ id }) {
      const e = state.plan.find((x) => x.id === id);
      if (!e) return;
      await updatePlan(id, { done: !e.done });
      if (!e.done && e.recipeId) await markCooked(e.recipeId, e.date);
      buzz(8);
    },
  },
};

