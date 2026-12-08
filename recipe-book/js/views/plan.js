// 餐單：一個星期，每日四餐。手機逐日一張卡；電腦係一個表，可以拖放；闊螢幕右邊仲有食譜可以直接拖入去。
import { html, cls } from '../dom.js';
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

function entryChip(e) {
  const r = e.recipeId ? getRecipe(e.recipeId) : null;
  return html`<li class=${cls('entry', e.done && 'is-done')} data-key=${`e-${e.id}`} draggable="true" data-entry=${e.id}>
    <button type="button" class="entry-btn" data-act="plan-entry" data-id=${e.id} aria-label=${`${mealLabel(e.meal)}：${e.title}，${e.servings} 人份${e.done ? '，煮好咗' : ''}`}>
      <span class="entry-photo">${r ? photo(r) : photo({ title: e.title, glaze: 'celadon' })}</span>
      <span class="entry-text">
        <span class="entry-meal">${mealLabel(e.meal)}</span>
        <span class="entry-title">${e.title}</span>
        <span class="entry-meta">${e.done ? html`${icon('check')}煮好咗` : `${e.servings} 人份`}</span>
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
      ${isToday ? html`<span class="today-tag">今日</span>` : ''}
    </h2>
    <div class="day-meals">
      ${MEALS.map((m) => {
        const list = mine.filter((e) => e.meal === m.id);
        return html`<div class=${cls('slot', `slot-${m.id}`, !list.length && 'is-empty')} data-drop="slot" data-date=${d} data-meal=${m.id}>
          <span class="slot-label" aria-hidden="true">${m.label}</span>
          ${list.length ? html`<ul class="slot-list">${list.map(entryChip)}</ul>` : ''}
          <button type="button" class="slot-add" data-act="plan-add" data-date=${d} data-meal=${m.id} aria-label=${`加${weekdayLabel(d)}${m.label}`}>${icon('plus')}</button>
        </div>`;
      })}
    </div>
    <button type="button" class="day-add" data-act="plan-add" data-date=${d} data-meal="dinner">${icon('plus')}<span>加餸</span></button>
  </section>`;
}

function picker() {
  const q = ui.planQ || '';
  const list = searchRecipes(state.recipes, q, { sort: q ? 'smart' : 'often' }).map((x) => x.recipe).slice(0, 60);
  return html`<aside class="plan-picker" aria-label="食譜（拖入表格）">
    <h2 class="picker-title">拖食譜入去</h2>
    <label class="search">
      ${icon('search')}<span class="sr-only">搜尋食譜</span>
      <input type="search" data-input="plan-q" value=${q} placeholder="搜尋食譜" autocomplete="off">
    </label>
    <ul class="picker-list">
      ${list.map((r) => html`<li data-key=${`pr-${r.id}`} draggable="true" data-recipe=${r.id}>
        <button type="button" class="picker-row" data-act="plan-pick-recipe" data-id=${r.id} title="撳一下揀日子，或者拖入表格">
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
    toast(`已搬去${weekdayLabel(date)}${mealLabel(meal)}`, { action: { label: '復原', run: () => updatePlan(old.id, { date: old.date, meal: old.meal }) } });
  } else if (drag.recipe) {
    const r = getRecipe(drag.recipe);
    if (!r) return;
    const entry = await addPlan({ date, meal, recipeId: r.id });
    toast(`已加入${weekdayLabel(date)}${mealLabel(meal)}：${r.title}`, { action: { label: '復原', run: () => removePlan(entry.id) } });
  }
  buzz(8);
}

export default {
  title: () => '餐單',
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
          <h1 class="page-title" id="page-title" tabindex="-1">餐單</h1>
          <p class="page-sub">${entries.length ? `呢個星期排咗 ${entries.length} 餐${done ? `，煮好咗 ${done} 餐` : ''}` : '一次排好成個星期，買餸都快啲'}</p>
        </div>
      </header>

      <div class="week-nav">
        <a class="icon-btn" href=${href('/plan', { week: addDays(weekStart, -7) })} aria-label="上一個星期">${icon('back')}</a>
        <p class="week-label" aria-live="polite"><strong>${weekRangeLabel(weekStart)}</strong>${isThisWeek ? html`<span class="week-tag">今個星期</span>` : ''}</p>
        <a class="icon-btn" href=${href('/plan', { week: addDays(weekStart, 7) })} aria-label="下一個星期">${icon('next')}</a>
        ${isThisWeek ? '' : html`<a class="btn btn-ghost btn-sm" href="#/plan">返今個星期</a>`}
      </div>

      <div class="plan-tools">
        <button type="button" class="btn btn-soft" data-act="plan-templates" data-week=${weekStart}>${icon('book')}<span>套用一週菜單</span></button>
        <button type="button" class="btn btn-ghost" data-act="plan-shop" data-week=${weekStart} disabled=${toCook ? null : ''}>${icon('basket')}<span>材料加入買餸清單</span></button>
        <button type="button" class="btn btn-ghost danger" data-act="plan-clear" data-week=${weekStart} disabled=${entries.length ? null : ''}>${icon('trash')}<span>清空呢個星期</span></button>
      </div>

      <div class="plan-layout">
        <div class="week">
          <div class="week-cols" aria-hidden="true"><span></span>${MEALS.map((m) => html`<span>${m.label}</span>`)}</div>
          ${days.map((d) => dayCard(d, entries))}
        </div>
        ${picker()}
      </div>
      <p class="plan-hint muted">${icon('info')}撳一餐可以改人數、搬日子或者標示煮好；用電腦可以直接拖嚟拖去。</p>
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
        toast('呢個星期嘅材料已經加咗入買餸清單。', {
          action: {
            label: '再加一次',
            run: async () => {
              const again = await addPlanToShopping(dates, { again: true });
              toast(`再加咗 ${again.recipes} 個食譜嘅材料`, { action: { label: '睇清單', run: () => go('/shopping') } });
            },
          },
        });
        return;
      }
      if (!res.recipes) {
        toast('呢個星期冇未煮嘅食譜。');
        return;
      }
      const note = res.already ? `；${res.already} 餐之前已經加過` : '';
      toast(`已加入 ${res.recipes} 個食譜嘅材料（${res.added.length} 樣）${note}`, { action: { label: '睇清單', run: () => go('/shopping') } });
    },
    async 'plan-clear'({ week }) {
      const ok = await confirmDialog({ title: '清空呢個星期？', body: `${weekRangeLabel(week)} 排咗嘅餐會全部移除（幾秒內可以復原）。`, confirmLabel: '清空', danger: true });
      if (!ok) return;
      const removed = await clearWeek(week);
      toast(`已清空 ${removed.length} 餐`, { action: { label: '復原', run: () => restoreEntries(removed) } });
    },
  },
};
