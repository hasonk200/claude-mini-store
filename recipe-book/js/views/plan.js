// 餐單：一個星期，每日四餐。手機逐日一張卡；電腦係一個表，可以拖放；闊螢幕右邊仲有食譜可以直接拖入去。
import { html, cls } from '../dom.js';
import { L } from '../i18n.js';
import { icon } from '../icons.js';
import { ui, rerender, go, href } from '../ctx.js';
import { state, getRecipe, today, addPlan, updatePlan, removePlan, clearWeek, restoreEntries, addPlanToShopping } from '../store.js';
import { MEALS, mealLabel, weekdayLabel, monthDayLabel, weekRangeLabel, startOfWeek, weekDates, addDays, isISODate } from '../lib/dates.js';
import { searchRecipes } from '../lib/search.js';
import { photo } from './parts.js';
import { toast, confirmDialog, buzz } from '../ui.js';

const weekOf = (route) => {
  const ws = state.settings.weekStartsOn;
  const q = route.query.week;
  return startOfWeek(q && isISODate(q) ? q : today(), ws);
};

function entryChip(entry) {
  const r = entry.recipeId ? getRecipe(entry.recipeId) : null;
  // 有食譜就用食譜而家嘅名（跟語言轉）；冇就用排餐時寫低嘅名。
  const e = r ? { ...entry, title: r.title } : entry;
  return html`<li class=${cls('entry', e.done && 'is-done')} data-key=${`e-${e.id}`} draggable="true" data-entry=${e.id}>
    <button type="button" class="entry-btn" data-act="plan-entry" data-id=${e.id} aria-label=${L(`${mealLabel(e.meal)}：${e.title}，${e.servings} 人份${e.done ? '，煮好咗' : ''}`, `${mealLabel(e.meal)}: ${e.title}, serves ${e.servings}${e.done ? ', cooked' : ''}`)}>
      <span class="entry-photo">${r ? photo(r) : photo({ title: e.title, glaze: 'celadon' })}</span>
      <span class="entry-text">
        <span class="entry-meal">${mealLabel(e.meal)}</span>
        <span class="entry-title">${e.title}</span>
        <span class="entry-meta">${e.done ? html`${icon('check')}${L('煮好咗', 'Cooked')}` : L(`${e.servings} 人份`, `Serves ${e.servings}`)}</span>
      </span>
    </button>
  </li>`;
}

function dayCard(d, entries) {
  const isToday = d === today();
  const mine = entries.filter((e) => e.date === d);
  return html`<section class=${cls('day', isToday && 'is-today', !mine.length && 'is-empty')} data-key=${`day-${d}`} aria-labelledby=${`dh-${d}`}>
    <h2 class="day-head" id=${`dh-${d}`}>
      <span class="day-name">${weekdayLabel(d)}</span>
      <span class="day-date">${monthDayLabel(d)}</span>
      ${isToday ? html`<span class="today-tag">${L('今日', 'Today')}</span>` : ''}
    </h2>
    <div class="day-meals">
      ${MEALS.map((m) => {
        const list = mine.filter((e) => e.meal === m.id);
        return html`<div class=${cls('slot', `slot-${m.id}`, !list.length && 'is-empty')} data-drop="slot" data-date=${d} data-meal=${m.id}>
          <span class="slot-label" aria-hidden="true">${m.label}</span>
          ${list.length ? html`<ul class="slot-list">${list.map(entryChip)}</ul>` : ''}
          <button type="button" class="slot-add" data-act="plan-add" data-date=${d} data-meal=${m.id} aria-label=${L(`加${weekdayLabel(d)}${m.label}`, `Add ${weekdayLabel(d)} ${m.label.toLowerCase()}`)}>${icon('plus')}</button>
        </div>`;
      })}
    </div>
    <button type="button" class="day-add" data-act="plan-add" data-date=${d} data-meal="dinner">${icon('plus')}<span>${L('加餸', 'Add a dish')}</span></button>
  </section>`;
}

function picker() {
  const q = ui.planQ || '';
  const list = searchRecipes(state.recipes, q, { sort: q ? 'smart' : 'often' }).map((x) => x.recipe).slice(0, 60);
  return html`<aside class="plan-picker" aria-label=${L('食譜（拖入表格）', 'Recipes (drag into the table)')}>
    <h2 class="picker-title">${L('拖食譜入去', 'Drag a recipe in')}</h2>
    <label class="search">
      ${icon('search')}<span class="sr-only">${L('搜尋食譜', 'Search recipes')}</span>
      <input type="search" data-input="plan-q" value=${q} placeholder=${L('搜尋食譜', 'Search recipes')} autocomplete="off">
    </label>
    <ul class="picker-list">
      ${list.map((r) => html`<li data-key=${`pr-${r.id}`} draggable="true" data-recipe=${r.id}>
        <button type="button" class="picker-row" data-act="plan-pick-recipe" data-id=${r.id} title=${L('撳一下揀日子，或者拖入表格', 'Tap to pick a day, or drag into the table')}>
          <span class="picker-photo">${photo(r)}</span>
          <span class="picker-name">${r.title}</span>
          ${icon('grip', 'picker-grip')}
        </button>
      </li>`)}
    </ul>
  </aside>`;
}

// ---------- 拖放（電腦） ----------

let dragging = null;

function onDragStart(e) {
  const entry = e.target.closest?.('[data-entry]');
  const recipe = e.target.closest?.('[data-recipe]');
  if (!entry && !recipe) return;
  dragging = entry ? { entry: entry.dataset.entry } : { recipe: recipe.dataset.recipe };
  e.dataTransfer.effectAllowed = entry ? 'move' : 'copy';
  e.dataTransfer.setData('text/plain', entry ? entry.dataset.entry : recipe.dataset.recipe);
  document.body.classList.add('is-dragging');
}

function slotFrom(e) {
  return e.target.closest?.('[data-drop="slot"]') || null;
}

function onDragOver(e) {
  const slot = slotFrom(e);
  if (!slot || !dragging) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = dragging.entry ? 'move' : 'copy';
  document.querySelectorAll('.slot.drop-on').forEach((s) => s !== slot && s.classList.remove('drop-on'));
  slot.classList.add('drop-on');
}

function clearDrag() {
  dragging = null;
  document.body.classList.remove('is-dragging');
  document.querySelectorAll('.slot.drop-on').forEach((s) => s.classList.remove('drop-on'));
}

async function onDrop(e) {
  const slot = slotFrom(e);
  const drag = dragging;
  clearDrag();
  if (!slot || !drag) return;
  e.preventDefault();
  const { date, meal } = slot.dataset;
  if (drag.entry) {
    const old = state.plan.find((x) => x.id === drag.entry);
    if (!old || (old.date === date && old.meal === meal)) return;
    await updatePlan(drag.entry, { date, meal });
    toast(L(`已搬去${weekdayLabel(date)}${mealLabel(meal)}`, `Moved to ${weekdayLabel(date)} ${mealLabel(meal).toLowerCase()}`), { action: { label: L('復原', 'Undo'), run: () => updatePlan(old.id, { date: old.date, meal: old.meal }) } });
  } else if (drag.recipe) {
    const r = getRecipe(drag.recipe);
    if (!r) return;
    const entry = await addPlan({ date, meal, recipeId: r.id });
    toast(L(`已加入${weekdayLabel(date)}${mealLabel(meal)}：${r.title}`, `Added to ${weekdayLabel(date)} ${mealLabel(meal).toLowerCase()}: ${r.title}`), { action: { label: L('復原', 'Undo'), run: () => removePlan(entry.id) } });
  }
  buzz(8);
}

export default {
  title: () => L('餐單', 'Meal plan'),
  enter() {
    document.addEventListener('dragstart', onDragStart);
    document.addEventListener('dragover', onDragOver);
    document.addEventListener('drop', onDrop);
    document.addEventListener('dragend', clearDrag);
  },
  leave() {
    document.removeEventListener('dragstart', onDragStart);
    document.removeEventListener('dragover', onDragOver);
    document.removeEventListener('drop', onDrop);
    document.removeEventListener('dragend', clearDrag);
    clearDrag();
  },
  render(route) {
    const weekStart = weekOf(route);
    const days = weekDates(weekStart);
    const set = new Set(days);
    const entries = state.plan.filter((e) => set.has(e.date));
    const thisWeek = startOfWeek(today(), state.settings.weekStartsOn);
    const isThisWeek = weekStart === thisWeek;
    const toCook = entries.filter((e) => e.recipeId && !e.done && e.date >= today()).length;
    const done = entries.filter((e) => e.done).length;
    return html`<div class="plan">
      <header class="page-head">
        <div class="page-head-text">
          <h1 class="page-title" id="page-title" tabindex="-1">${L('餐單', 'Meal plan')}</h1>
          <p class="page-sub">${entries.length
            ? L(`呢個星期排咗 ${entries.length} 餐${done ? `，煮好咗 ${done} 餐` : ''}`, `${entries.length} meal${entries.length === 1 ? '' : 's'} planned this week${done ? `, ${done} cooked` : ''}`)
            : L('一次排好成個星期，買餸都快啲', 'Plan the whole week at once and shopping gets quicker')}</p>
        </div>
      </header>

      <div class="week-nav">
        <a class="icon-btn" href=${href('/plan', { week: addDays(weekStart, -7) })} aria-label=${L('上一個星期', 'Previous week')}>${icon('back')}</a>
        <p class="week-label" aria-live="polite"><strong>${weekRangeLabel(weekStart)}</strong>${isThisWeek ? html`<span class="week-tag">${L('今個星期', 'This week')}</span>` : ''}</p>
        <a class="icon-btn" href=${href('/plan', { week: addDays(weekStart, 7) })} aria-label=${L('下一個星期', 'Next week')}>${icon('next')}</a>
        ${isThisWeek ? '' : html`<a class="btn btn-ghost btn-sm" href="#/plan">${L('返今個星期', 'Back to this week')}</a>`}
      </div>

      <div class="plan-tools">
        ${toCook ? html`<button type="button" class="btn btn-primary" data-act="plan-shop" data-week=${weekStart}>${icon('basket')}<span>${L('材料加入買餸清單', 'Add ingredients to shopping')}</span></button>` : ''}
        <button type="button" class="btn btn-soft" data-act="plan-templates" data-week=${weekStart}>${icon('book')}<span>${L('套用一週菜單', 'Use a weekly menu')}</span></button>
      </div>

      <div class="plan-layout">
        <div class="week">
          <div class="week-cols" aria-hidden="true"><span></span>${MEALS.map((m) => html`<span>${m.label}</span>`)}</div>
          ${days.map((d) => dayCard(d, entries))}
        </div>
        ${picker()}
      </div>
      <div class="plan-foot">
        <p class="plan-hint muted">${icon('info')}${L('撳一餐可以改人數、搬日子或者標示煮好；用電腦可以直接拖嚟拖去。', 'Tap a meal to change servings, move it, or mark it cooked. On a computer you can drag meals around.')}</p>
        ${entries.length ? html`<button type="button" class="btn btn-ghost btn-sm danger" data-act="plan-clear" data-week=${weekStart}>${icon('trash')}<span>${L('清空呢個星期', 'Clear this week')}</span></button>` : ''}
      </div>
    </div>`;
  },
  inputs: {
    'plan-q'(value) {
      ui.planQ = value;
      rerender();
    },
  },
  actions: {
    'plan-add'({ date, meal }) {
      ui.sheet = { kind: 'plan-pick', date, meal: meal || 'dinner', q: '' };
      rerender();
    },
    'plan-entry'({ id }) {
      ui.sheet = { kind: 'plan-entry', entryId: id };
      rerender();
    },
    'plan-pick-recipe'({ id }) {
      const r = getRecipe(id);
      if (!r) return;
      ui.sheet = { kind: 'add-plan', recipeId: id, date: today(), meal: 'dinner', servings: r.servings };
      rerender();
    },
    'plan-templates'({ week }) {
      ui.sheet = { kind: 'templates', weekStart: week };
      rerender();
    },
    async 'plan-shop'({ week }) {
      const t = today();
      const dates = weekDates(week).filter((d) => d >= t);
      const res = await addPlanToShopping(dates);
      if (!res.recipes && res.already) {
        toast(L('呢個星期嘅材料已經加咗入買餸清單。', 'This week’s ingredients are already on the shopping list.'), {
          action: {
            label: L('再加一次', 'Add again'),
            run: async () => {
              const again = await addPlanToShopping(dates, { again: true });
              toast(L(`再加咗 ${again.recipes} 個食譜嘅材料`, `Added ingredients for ${again.recipes} more recipe${again.recipes === 1 ? '' : 's'}`), { action: { label: L('睇清單', 'View list'), run: () => go('/shopping') } });
            },
          },
        });
        return;
      }
      if (!res.recipes) {
        toast(L('呢個星期冇未煮嘅食譜。', 'Nothing left to cook this week.'));
        return;
      }
      const note = res.already ? L(`；${res.already} 餐之前已經加過`, `; ${res.already} meal${res.already === 1 ? ' was' : 's were'} added before`) : '';
      toast(L(`已加入 ${res.recipes} 個食譜嘅材料（${res.added.length} 樣）${note}`, `Added ingredients for ${res.recipes} recipe${res.recipes === 1 ? '' : 's'} (${res.added.length} item${res.added.length === 1 ? '' : 's'})${note}`), { action: { label: L('睇清單', 'View list'), run: () => go('/shopping') } });
    },
    async 'plan-clear'({ week }) {
      const ok = await confirmDialog({
        title: L('清空呢個星期？', 'Clear this week?'),
        body: L(`${weekRangeLabel(week)} 排咗嘅餐會全部移除（幾秒內可以復原）。`, `All meals planned for ${weekRangeLabel(week)} will be removed (you can undo for a few seconds).`),
        confirmLabel: L('清空', 'Clear'),
        danger: true,
      });
      if (!ok) return;
      const removed = await clearWeek(week);
      toast(L(`已清空 ${removed.length} 餐`, `Cleared ${removed.length} meal${removed.length === 1 ? '' : 's'}`), { action: { label: L('復原', 'Undo'), run: () => restoreEntries(removed) } });
    },
  },
};
