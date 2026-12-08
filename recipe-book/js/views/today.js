// 今日：今餐食乜（一張大相）、今日餐單、我的最愛、快手菜、買餸清單、食材筆記。
import { html, cls } from '../dom.js';
import { icon } from '../icons.js';
import { ui, rerender } from '../ctx.js';
import { state, getRecipe, today, planFor, addPlan, removePlan, updatePlan, markCooked } from '../store.js';
import { MEALS, mealForTime, mealLabel, monthDayLabel, weekdayLabel } from '../lib/dates.js';
import { pickSuggestion, searchRecipes } from '../lib/search.js';
import { photo, metaRow, favButton, miniCard, emptyState } from './parts.js';
import { toast, buzz } from '../ui.js';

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
    return html`<p class="muted">今日未排餐單。撳上面「加入餐單」，或者去<a href="#/plan">餐單</a>一次排好成個星期。</p>`;
  }
  return html`<ul class="plan-today">
    ${entries.map((e) => {
      const r = e.recipeId ? getRecipe(e.recipeId) : null;
      return html`<li class=${cls('plan-row', e.done && 'is-done')} data-key=${`pt-${e.id}`}>
        <span class="plan-row-photo">${r ? photo(r) : photo({ title: e.title })}</span>
        <span class="plan-row-text">
          <span class="plan-row-meal">${mealLabel(e.meal)}</span>
          ${r ? html`<a class="plan-row-title" href=${`#/recipe/${r.id}`}>${e.title}</a>` : html`<span class="plan-row-title">${e.title}</span>`}
        </span>
        <button type="button" class=${cls('check-btn', e.done && 'on')} data-act="today-done" data-id=${e.id} aria-pressed=${e.done ? 'true' : 'false'} aria-label=${`${e.title}：煮好咗`}>${icon('check')}</button>
      </li>`;
    })}
  </ul>`;
}

export default {
  title: () => '今日',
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
          <p class="today-date">${monthDayLabel(day)} ${weekdayLabel(day)}</p>
          <h1 class="page-title" id="page-title" tabindex="-1">${m.question}</h1>
        </div>
        <a class="icon-btn phone-only" href="#/settings" aria-label="設定">${icon('sliders')}</a>
      </header>

      <div class="seg meal-seg" role="group" aria-label="揀邊一餐">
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
                <button type="button" class="btn btn-soft" data-act="shuffle">${icon('shuffle')}<span>換一個</span></button>
                <a class="btn btn-ghost" href=${`#/recipe/${r.id}`}>睇做法</a>
                ${inPlan
                  ? html`<span class="btn btn-done" aria-live="polite">${icon('check')}<span>已加入${mealLabel(meal)}</span></span>`
                  : html`<button type="button" class="btn btn-primary" data-act="pick-plan" data-id=${r.id} data-meal=${meal}>${icon('calendar')}<span>加入今日${mealLabel(meal)}</span></button>`}
                ${favButton(r)}
              </div>
            </div>
          </section>`
        : emptyState({
            title: '仲未有食譜',
            body: '加你第一個食譜，或者喺設定還原示範食譜。',
            action: html`<a class="btn btn-red" href="#/new">${icon('plus')}<span>加新食譜</span></a>`,
          })}

      <section class="block" aria-labelledby="today-plan">
        <div class="block-head"><h2 class="block-title" id="today-plan">今日餐單</h2><a class="block-more" href="#/plan">成個星期</a></div>
        ${planList(day)}
      </section>

      <section class="block" aria-labelledby="today-favs">
        <div class="block-head"><h2 class="block-title" id="today-favs">我的最愛</h2><a class="block-more" href="#/recipes?fav=1">全部最愛</a></div>
        ${favs.length
          ? html`<ul class="mini-row">${favs.map(miniCard)}</ul>`
          : html`<p class="muted">撳食譜上面嘅「♡ 加入最愛」，常煮嘅餸就會排喺呢度。</p>`}
      </section>

      <section class="block" aria-labelledby="today-quick">
        <div class="block-head"><h2 class="block-title" id="today-quick">30 分鐘有得食</h2><a class="block-more" href="#/recipes?quick=1">更多快手菜</a></div>
        <ul class="mini-row">${quick.map(miniCard)}</ul>
      </section>

      <div class="today-links">
        <a class="link-card" href="#/shopping">
          ${icon('basket')}
          <span><strong>買餸清單</strong><span class="muted">${toBuy ? `仲有 ${toBuy} 樣未買` : '清單係空嘅'}</span></span>
        </a>
        <a class="link-card" href="#/guides">
          ${icon('cleaver')}
          <span><strong>食材筆記</strong><span class="muted">${state.guides.length} 個部位：點揀、點切、煮乜好</span></span>
        </a>
      </div>
    </div>`;
  },
  actions: {
    meal({ meal }) {
      ui.pick = { meal, id: null, seen: [] };
      rerender();
    },
    shuffle() {
      const meal = currentMeal();
      const seen = ui.pick?.seen || [];
      const r = pickSuggestion(state.recipes, { meal, todayIso: today(), exclude: seen.length >= state.recipes.length - 1 ? [ui.pick?.id] : seen });
      if (r) ui.pick = { meal, id: r.id, seen: [...seen, r.id].slice(-12), turn: (ui.pick?.turn || 0) + 1 };
      buzz(8);
      rerender();
    },
    async 'pick-plan'({ id, meal }) {
      const r = getRecipe(id);
      if (!r) return;
      const entry = await addPlan({ date: today(), meal, recipeId: id });
      toast(`已將「${r.title}」加入今日${mealLabel(meal)}`, {
        action: { label: '復原', run: async () => { await removePlan(entry.id); } },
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

