// 彈出面板：手機由底部升上嚟，電腦喺中間出。內容由 ui.sheet.kind 決定。
import { html, cls } from '../dom.js';
import { L, isEn, toOut } from '../i18n.js';
import { localTemplates } from '../l10n.js';
import { icon } from '../icons.js';
import { ui, rerender, go } from '../ctx.js';
import {
  state, getRecipe, duplicateRecipe, deleteRecipe, restoreRecipe, addPlan, updatePlan, removePlan, restorePlan, planFor,
  applyTemplate, restoreEntries, updateShopping, removeShopping, restoreShopping, importBackup, today,
} from '../store.js';

import { MEALS, mealLabel, weekdayLabel, weekdayShort, monthDayLabel, addDays, weekDates, startOfWeek, weekRangeLabel, weekdayIndex, daysBetween } from '../lib/dates.js';
import { searchRecipes } from '../lib/search.js';
import { AISLES, formatParts, addPart } from '../lib/shopping.js';
import { parseIngredientLine, formatItemLine } from '../lib/ingredients.js';
import { recipeToText } from '../lib/recipe.js';
import { photo, metaRow } from './parts.js';
import { scaledIngredients, servingsOf } from './recipe.js';
import { toast, confirmDialog, copyText, buzz, closeSheetDialog } from '../ui.js';

/** 「今日」「聽日」「後日」，再遠就「星期四」。 */
export function dayWord(iso) {
  const n = daysBetween(today(), iso);
  if (n === 0) return L('今日', 'today');
  if (n === 1) return L('聽日', 'tomorrow');
  if (n === 2 && !isEn()) return '後日';
  return weekdayLabel(iso);
}

const cap = (s) => (isEn() ? s.charAt(0).toUpperCase() + s.slice(1) : s);
// 日子掣上面嗰行：「今日」「聽日」「週四」／Today、Tomorrow、Thu
function chipWord(iso) {
  const n = daysBetween(today(), iso);
  if (isEn()) return n === 0 || n === 1 ? cap(dayWord(iso)) : weekdayShort(iso);
  return dayWord(iso).replace('星期', '週');
}

export function closeSheet() {
  ui.sheet = null;
  closeSheetDialog();
  rerender();
}

const frame = (title, body, { sub = '' } = {}) => html`<div class="sheet-head">
    <div class="sheet-head-text">
      <h2 class="sheet-title" id="sheet-title">${title}</h2>
      ${sub ? html`<p class="sheet-sub">${sub}</p>` : ''}
    </div>
    <button type="button" class="icon-btn" data-act="sheet-close" aria-label=${L('關閉', 'Close')}>${icon('close')}</button>
  </div>
  <div class="sheet-content">${body}</div>`;

const recipeStrip = (r) => html`<div class="sheet-recipe">
  <span class="sheet-recipe-photo">${photo(r)}</span>
  <div><p class="sheet-recipe-title">${r.title}</p>${metaRow(r)}</div>
</div>`;

function dayChips(days, selected, act, extra = {}) {
  return html`<div class="day-chips">
    ${days.map((d) => {
      const on = d === selected;
      return html`<button type="button" class=${cls('day-chip', on && 'on', d === today() && 'is-today')} data-act=${act} data-date=${d} data-field="date" data-value=${d} aria-pressed=${on ? 'true' : 'false'} data-id=${extra.id || null}>
        <span class="day-chip-top">${chipWord(d)}</span>
        <span class="day-chip-date">${monthDayLabel(d)}</span>
      </button>`;
    })}
  </div>`;
}

function mealSeg(selected, act, extra = {}) {
  return html`<div class="seg seg-fill" role="group" aria-label=${L('邊一餐', 'Which meal')}>
    ${MEALS.map((m) => html`<button type="button" class=${cls('seg-btn', m.id === selected && 'on')} data-act=${act} data-field="meal" data-value=${m.id} data-meal=${m.id} data-id=${extra.id || null} aria-pressed=${m.id === selected ? 'true' : 'false'}>${m.label}</button>`)}
  </div>`;
}

const stepper = (value, act, extra = {}) => html`<div class="stepper" role="group" aria-label=${L('人數', 'Servings')}>
  <button type="button" class="stepper-btn" data-act=${act} data-d="-1" data-id=${extra.id || null} aria-label=${L('少一人', 'One fewer')} disabled=${value <= 1 ? '' : null}>${icon('minus')}</button>
  <output class="stepper-value" aria-live="polite">${L(`${value} 人份`, `Serves ${value}`)}</output>
  <button type="button" class="stepper-btn" data-act=${act} data-d="1" data-id=${extra.id || null} aria-label=${L('多一人', 'One more')} disabled=${value >= 50 ? '' : null}>${icon('plus')}</button>
</div>`;

const isWide = () => typeof matchMedia === 'function' && matchMedia('(min-width: 720px)').matches;

// ---------- 各種面板 ----------

const KINDS = {
  'recipe-more'(s) {
    const r = getRecipe(s.recipeId);
    if (!r) return null;
    return frame(
      r.title,
      html`<ul class="menu-list">
        <li><a class="menu-row" href=${`#/edit/${r.id}`}>${icon('edit')}<span>${L('編輯食譜', 'Edit recipe')}</span></a></li>
        <li><button type="button" class="menu-row" data-act="sheet-duplicate" data-id=${r.id}>${icon('copy')}<span>${L('複製一份', 'Duplicate')}<small>${L('想改內建食譜又想保留原本，就複製一份先改', 'Keep the original and change a copy instead')}</small></span></button></li>
        <li><button type="button" class="menu-row" data-act="sheet-copy-text" data-id=${r.id}>${icon('note')}<span>${L('複製食譜文字', 'Copy recipe text')}<small>${L('可以貼去 WhatsApp 或者筆記', 'Paste it into a chat or your notes')}</small></span></button></li>
        <li><button type="button" class="menu-row" data-act="sheet-print">${icon('print')}<span>${L('列印', 'Print')}</span></button></li>
        <li><button type="button" class="menu-row danger" data-act="sheet-delete-recipe" data-id=${r.id}>${icon('trash')}<span>${L('刪除食譜', 'Delete recipe')}</span></button></li>
      </ul>`,
    );
  },

  'add-plan'(s) {
    const r = getRecipe(s.recipeId);
    if (!r) return null;
    const days = Array.from({ length: 7 }, (_, i) => addDays(today(), i));
    if (!days.includes(s.date)) days.unshift(s.date);
    const existing = planFor(s.date)
      .filter((e) => e.meal === s.meal)
      .map((e) => ({ ...e, title: (e.recipeId && getRecipe(e.recipeId)?.title) || e.title }));
    return frame(
      L('加入餐單', 'Add to meal plan'),
      html`${recipeStrip(r)}
        <fieldset class="field"><legend class="field-label">${L('邊日', 'Day')}</legend>${dayChips(days, s.date, 'sheet-set')}</fieldset>
        <fieldset class="field"><legend class="field-label">${L('邊一餐', 'Meal')}</legend>${mealSeg(s.meal, 'sheet-set')}</fieldset>
        <div class="field field-inline"><span class="field-label">${L('人數', 'Serves')}</span>${stepper(s.servings, 'sheet-servings')}</div>
        ${existing.length ? html`<p class="sheet-hint">${icon('info')}${L(`嗰餐已經有：${existing.map((e) => e.title).join('、')}`, `Already planned: ${existing.map((e) => e.title).join(', ')}`)}</p>` : ''}
        <div class="sheet-actions">
          <button type="button" class="btn btn-primary btn-lg btn-block" data-act="sheet-add-plan">${icon('calendar')}<span>${L(`加入${dayWord(s.date)}${mealLabel(s.meal)}`, `Add to ${dayWord(s.date)}’s ${mealLabel(s.meal).toLowerCase()}`)}</span></button>
        </div>`,
    );
  },

  'plan-pick'(s) {
    const q = s.q || '';
    let list = searchRecipes(state.recipes, q, { sort: q ? 'smart' : 'often' }).map((x) => x.recipe);
    if (!q) list = [...list.filter((r) => r.favorite), ...list.filter((r) => !r.favorite)];
    list = list.slice(0, 40);
    return frame(
      L(`揀${dayWord(s.date)}${mealLabel(s.meal)}`, `Pick ${dayWord(s.date)}’s ${mealLabel(s.meal).toLowerCase()}`),
      html`${mealSeg(s.meal, 'sheet-set')}
        <label class="search sheet-search">
          ${icon('search')}<span class="sr-only">${L('搜尋食譜', 'Search recipes')}</span>
          <input type="search" data-input="sheet-q" value=${q} placeholder=${L('搜尋食譜，或者直接打（例如：出街食）', 'Search recipes, or just type (e.g. eating out)')} autocomplete="off" enterkeyhint="done" autofocus=${isWide() ? '' : null}>
        </label>
        ${q.trim() ? html`<button type="button" class="pick-row pick-free" data-act="sheet-pick-text">${icon('plus')}<span>${L(`加入「${q.trim()}」`, `Add “${q.trim()}”`)}<small>${L('唔使食譜，例如出街食、外賣', 'No recipe needed, e.g. eating out or takeaway')}</small></span></button>` : ''}
        ${list.length
          ? html`<ul class="pick-list">
              ${list.map((r) => html`<li data-key=${`pk-${r.id}`}><button type="button" class="pick-row" data-act="sheet-pick" data-id=${r.id}>
                <span class="pick-row-photo">${photo(r)}</span>
                <span class="pick-row-text"><span class="pick-row-title">${r.title}</span>${metaRow(r)}</span>
                ${r.favorite ? html`<span class="pick-row-fav" aria-label=${L('最愛', 'Favourite')}>${icon('heartFill')}</span>` : ''}
              </button></li>`)}
            </ul>`
          : html`<p class="muted">${L(`搵唔到食譜。可以撳上面直接加入「${q}」。`, `No recipes found. Tap above to add “${q}” as is.`)}</p>`}`,
      { sub: monthDayLabel(s.date) },
    );
  },

  'plan-entry'(s) {
    const e = state.plan.find((x) => x.id === s.entryId);
    if (!e) return null;
    const r = e.recipeId ? getRecipe(e.recipeId) : null;
    const week = weekDates(startOfWeek(e.date, state.settings.weekStartsOn));
    return frame(
      r ? r.title : e.title,
      html`${r
          ? html`${recipeStrip(r)}
              <div class="btn-row">
                <a class="btn btn-primary" href=${`#/cook/${r.id}`}>${icon('pot')}<span>${L('開始煮', 'Start cooking')}</span></a>
                <a class="btn btn-ghost" href=${`#/recipe/${r.id}`}>${L('睇做法', 'See recipe')}</a>
              </div>`
          : ''}
        <div class="field field-inline"><span class="field-label">${L('人數', 'Serves')}</span>${stepper(e.servings, 'sheet-entry-servings', { id: e.id })}</div>
        <fieldset class="field"><legend class="field-label">${L('搬去另一日', 'Move to another day')}</legend>${dayChips(week, e.date, 'sheet-entry-move', { id: e.id })}</fieldset>
        <fieldset class="field"><legend class="field-label">${L('或者另一餐', 'Or another meal')}</legend>${mealSeg(e.meal, 'sheet-entry-move', { id: e.id })}</fieldset>
        <div class="btn-row">
          <button type="button" class=${cls('btn', e.done ? 'btn-ghost' : 'btn-done')} data-act="sheet-entry-done" data-id=${e.id}>${icon('check')}<span>${e.done ? L('標示返未煮', 'Mark as not cooked') : L('標示煮好咗', 'Mark as cooked')}</span></button>
          <button type="button" class="btn btn-ghost danger" data-act="sheet-entry-remove" data-id=${e.id}>${icon('trash')}<span>${L('喺餐單移除', 'Remove from plan')}</span></button>
        </div>`,
      { sub: L(`${weekdayLabel(e.date)} ${monthDayLabel(e.date)}・${mealLabel(e.meal)}`, `${weekdayLabel(e.date)}, ${monthDayLabel(e.date)} · ${mealLabel(e.meal)}`) },
    );
  },

  templates(s) {
    const days = weekDates(s.weekStart);
    return frame(
      L('套用一週菜單', 'Use a weekly menu'),
      html`<p class="sheet-lead">${L(`會加入 ${weekRangeLabel(s.weekStart)} 嘅晚餐，之後可以逐日再改。`, `Adds dinners for ${weekRangeLabel(s.weekStart)}. You can change each day afterwards.`)}</p>
        ${localTemplates().map((t) => html`<section class="tpl" data-key=${`tpl-${t.id}`}>
          <h3 class="tpl-name">${t.name}</h3>
          <p class="tpl-note">${t.note}</p>
          <ol class="tpl-days">
            ${days.map((d) => {
              const day = t.days[weekdayIndex(d)];
              const titles = day ? day.items.map((it) => getRecipe(it.recipeId)?.title).filter(Boolean) : [];
              return html`<li><span class="tpl-day">${weekdayShort(d)}</span><span class="tpl-dishes">${titles.join(L(' ＋ ', ' + ')) || L('（休息）', '(night off)')}</span></li>`;
            })}
          </ol>
          ${t.tips?.length ? html`<details class="tpl-tips"><summary>${L('小貼士', 'Tips')}</summary><ul>${t.tips.map((x) => html`<li>${x}</li>`)}</ul></details>` : ''}
          <div class="btn-row">
            <button type="button" class="btn btn-primary" data-act="sheet-apply-tpl" data-id=${t.id}>${L('加入呢個星期', 'Add to this week')}</button>
            <button type="button" class="btn btn-ghost" data-act="sheet-apply-tpl" data-id=${t.id} data-replace="1">${L('取代原有晚餐', 'Replace planned dinners')}</button>
          </div>
        </section>`)}`,
    );
  },

  'shop-item'(s) {
    const it = state.shopping.find((x) => x.id === s.id);
    if (!it) return null;
    return frame(
      L('改買餸項目', 'Edit item'),
      html`<form class="form" data-submit="sheet-shop-item" data-id=${it.id}>
        <label class="field"><span class="field-label">${L('名稱', 'Name')}</span><input name="name" value=${it.name} required maxlength="40" autocomplete="off"></label>
        <label class="field"><span class="field-label">${L('份量', 'Amount')}</span><input name="amount" value=${formatParts(it.parts, it.name)} placeholder=${L('例如：1 盒、300 克', 'e.g. 1 box, 300 g')} maxlength="40" autocomplete="off"></label>
        <label class="field"><span class="field-label">${L('備註', 'Note')}</span><input name="note" value=${it.note || ''} placeholder=${L('例如：揀大隻、要新鮮', 'e.g. large ones, very fresh')} maxlength="80" autocomplete="off"></label>
        <label class="field"><span class="field-label">${L('類別', 'Aisle')}</span>
          <span class="select-wrap"><select name="aisle">${AISLES.map((a) => html`<option value=${a.id} selected=${a.id === it.aisle ? '' : null}>${a.label}</option>`)}</select></span>
        </label>
        ${it.sources?.length ? html`<p class="sheet-hint">${icon('book')}${L(`用喺：${it.sources.map((x) => x.title).join('、')}`, `Used in: ${it.sources.map((x) => x.title).join(', ')}`)}</p>` : ''}
        <div class="sheet-actions split">
          <button type="button" class="btn btn-ghost danger" data-act="sheet-shop-remove" data-id=${it.id}>${icon('trash')}<span>${L('刪除', 'Delete')}</span></button>
          <button type="submit" class="btn btn-primary">${L('儲存', 'Save')}</button>
        </div>
      </form>`,
    );
  },

  import(s) {
    const c = s.counts;
    return frame(
      L('匯入備份', 'Import backup'),
      html`<p class="sheet-lead">${L(
        `備份檔入面有 ${c.recipes} 個食譜、${c.guides} 個食材筆記、${c.plan} 項餐單、${c.shopping} 樣買餸。你想點樣匯入？`,
        `The backup has ${c.recipes} recipes, ${c.guides} notes, ${c.plan} planned meals and ${c.shopping} shopping items. How do you want to import it?`,
      )}</p>
        <ul class="menu-list">
          <li><button type="button" class="menu-row" data-act="sheet-import" data-mode="merge">${icon('download')}<span>${L('合併', 'Merge')}<small>${L('保留你而家嘅資料，再加入備份入面嘅（同一個食譜會用較新嗰個）', 'Keep your current data and add what’s in the backup (the newer copy of a recipe wins)')}</small></span></button></li>
          <li><button type="button" class="menu-row danger" data-act="sheet-import" data-mode="replace">${icon('undo')}<span>${L('全部換成備份', 'Replace everything')}<small>${L('而家嘅食譜、餐單同買餸清單會被取代', 'Your current recipes, meal plan and shopping list will be replaced')}</small></span></button></li>
        </ul>`,
    );
  },
};

/** 畫目前嘅面板；冇或者資料唔見咗就回傳 null。 */
export function renderSheet(sheet) {
  const fn = sheet && KINDS[sheet.kind];
  return fn ? fn(sheet) : null;
}

// ---------- 動作 ----------

export const sheetActions = {
  'sheet-close'() {
    closeSheet();
  },
  'sheet-set'({ field, value }) {
    if (!ui.sheet || !['date', 'meal'].includes(field)) return;
    ui.sheet = { ...ui.sheet, [field]: value };
    rerender();
  },
  'sheet-servings'({ d }) {
    if (!ui.sheet) return;
    ui.sheet = { ...ui.sheet, servings: Math.min(50, Math.max(1, (ui.sheet.servings || 2) + Number(d))) };
    buzz(6);
    rerender();
  },
  async 'sheet-add-plan'() {
    const s = ui.sheet;
    const r = getRecipe(s?.recipeId);
    if (!r) return;
    const entry = await addPlan({ date: s.date, meal: s.meal, recipeId: r.id, servings: s.servings });
    closeSheet();
    toast(L(`已加入${dayWord(s.date)}${mealLabel(s.meal)}：${r.title}`, `Added to ${dayWord(s.date)}’s ${mealLabel(s.meal).toLowerCase()}: ${r.title}`), {
      action: { label: L('復原', 'Undo'), run: () => removePlan(entry.id) },
    });
  },
  async 'sheet-duplicate'({ id }) {
    const copy = await duplicateRecipe(id);
    closeSheet();
    if (copy) {
      go(`/recipe/${copy.id}`);
      toast(L(`已複製一份「${copy.title}」`, `Made a copy: “${copy.title}”`));
    }
  },
  async 'sheet-copy-text'({ id }) {
    const r = getRecipe(id);
    if (!r) return;
    const items = scaledIngredients(r).filter((x) => x.type === 'item').map(formatItemLine);
    const ok = await copyText(recipeToText(r, { items, servings: servingsOf(r) }));
    closeSheet();
    toast(ok ? L('已複製食譜文字', 'Recipe text copied') : L('複製唔到，請再試一次。', 'Couldn’t copy. Please try again.'));
  },
  'sheet-print'() {
    closeSheet();
    setTimeout(() => window.print(), 250);
  },
  async 'sheet-delete-recipe'({ id }) {
    const r = getRecipe(id);
    if (!r) return;
    closeSheet();
    const ok = await confirmDialog({
      title: L(`刪除「${r.title}」？`, `Delete “${r.title}”?`),
      body: L('餐單入面已經排咗嘅會保留名稱。刪除之後幾秒內仲可以復原。', 'Meals already planned keep the name. You can undo for a few seconds.'),
      confirmLabel: L('刪除', 'Delete'),
      danger: true,
    });
    if (!ok) return;
    const removed = await deleteRecipe(id);
    go('/recipes', {}, { replace: true });
    toast(L(`已刪除「${r.title}」`, `Deleted “${r.title}”`), {
      action: {
        label: L('復原', 'Undo'),
        run: async () => {
          await restoreRecipe(removed);
          go(`/recipe/${id}`);
        },
      },
    });
  },
  async 'sheet-pick'({ id }) {
    const s = ui.sheet;
    const r = getRecipe(id);
    if (!s || !r) return;
    const entry = await addPlan({ date: s.date, meal: s.meal, recipeId: r.id });
    closeSheet();
    toast(L(`已加入${weekdayLabel(s.date)}${mealLabel(s.meal)}：${r.title}`, `Added to ${weekdayLabel(s.date)} ${mealLabel(s.meal).toLowerCase()}: ${r.title}`), { action: { label: L('復原', 'Undo'), run: () => removePlan(entry.id) } });
  },
  async 'sheet-pick-text'() {
    const s = ui.sheet;
    const title = (s?.q || '').trim().slice(0, 80);
    if (!title) return;
    const entry = await addPlan({ date: s.date, meal: s.meal, title });
    closeSheet();
    toast(L(`已加入${weekdayLabel(s.date)}${mealLabel(s.meal)}：${title}`, `Added to ${weekdayLabel(s.date)} ${mealLabel(s.meal).toLowerCase()}: ${title}`), { action: { label: L('復原', 'Undo'), run: () => removePlan(entry.id) } });
  },
  async 'sheet-entry-servings'({ id, d }) {
    const e = state.plan.find((x) => x.id === id);
    if (!e) return;
    await updatePlan(id, { servings: Math.min(50, Math.max(1, e.servings + Number(d))) });
    buzz(6);
  },
  async 'sheet-entry-move'({ id, date, meal }) {
    const e = state.plan.find((x) => x.id === id);
    if (!e) return;
    const patch = date ? { date } : { meal };
    await updatePlan(id, patch);
    toast(L(`已搬去${weekdayLabel(patch.date || e.date)}${mealLabel(patch.meal || e.meal)}`, `Moved to ${weekdayLabel(patch.date || e.date)} ${mealLabel(patch.meal || e.meal).toLowerCase()}`));
  },
  async 'sheet-entry-done'({ id }) {
    const e = state.plan.find((x) => x.id === id);
    if (!e) return;
    await updatePlan(id, { done: !e.done });
    closeSheet();
  },
  async 'sheet-entry-remove'({ id }) {
    const removed = await removePlan(id);
    closeSheet();
    if (removed) toast(L(`已移除「${removed.title}」`, `Removed “${removed.title}”`), { action: { label: L('復原', 'Undo'), run: () => restorePlan(removed) } });
  },
  async 'sheet-apply-tpl'({ id, replace }) {
    const s = ui.sheet;
    if (!s) return;
    const days = new Set(weekDates(s.weekStart));
    const before = new Set(state.plan.map((e) => e.id));
    const removed = replace ? state.plan.filter((e) => days.has(e.date) && e.meal === 'dinner') : [];
    if (replace && removed.length) {
      closeSheet();
      const ok = await confirmDialog({
        title: L('取代呢個星期嘅晚餐？', 'Replace this week’s dinners?'),
        body: L(`原本排咗嘅 ${removed.length} 項晚餐會被換走（可以復原）。`, `${removed.length} planned dinner${removed.length === 1 ? '' : 's'} will be replaced (you can undo).`),
        confirmLabel: L('取代', 'Replace'),
        danger: true,
      });
      if (!ok) return;
    }
    const n = await applyTemplate(id, s.weekStart, { replace: Boolean(replace) });
    const added = state.plan.filter((e) => !before.has(e.id)).map((e) => e.id);
    if (ui.sheet) closeSheet();
    toast(n ? L(`已加入 ${n} 餐`, `Added ${n} meal${n === 1 ? '' : 's'}`) : L('呢個星期已經有晒呢啲餸', 'This week already has these dishes'), {
      action: n || removed.length
        ? {
            label: L('復原', 'Undo'),
            run: async () => {
              for (const eid of added) await removePlan(eid);
              if (removed.length) await restoreEntries(removed);
            },
          }
        : null,
    });
  },
  async 'sheet-shop-remove'({ id }) {
    const removed = await removeShopping(id);
    closeSheet();
    if (removed.length) toast(L(`已刪除「${removed[0].name}」`, `Deleted “${removed[0].name}”`), { action: { label: L('復原', 'Undo'), run: () => restoreShopping(removed) } });
  },
  async 'sheet-import'({ mode }) {
    const s = ui.sheet;
    if (!s?.data) return;
    closeSheet();
    if (mode === 'replace') {
      const ok = await confirmDialog({
        title: L('全部換成備份？', 'Replace everything with the backup?'),
        body: L('而家嘅食譜、餐單同買餸清單會被取代，冇得復原。建議先匯出一個備份。', 'Your current recipes, meal plan and shopping list will be replaced. This can’t be undone, so export a backup first.'),
        confirmLabel: L('全部換成備份', 'Replace everything'),
        danger: true,
      });
      if (!ok) return;
    }
    const res = await importBackup(s.data, mode);
    if (!res.ok) toast(res.error || L('匯入唔到，呢個檔案可能唔係「煮意」嘅備份。', 'Couldn’t import. The file may not be a 煮意 backup.'));
    else toast(mode === 'replace' ? L('已換成備份入面嘅資料', 'Replaced with the backup') : L(`已匯入：新增 ${res.added} 個、更新 ${res.updated} 個食譜`, `Imported: ${res.added} new, ${res.updated} updated recipes`));
  },
};

export const sheetInputs = {
  'sheet-q'(value) {
    if (!ui.sheet) return;
    ui.sheet = { ...ui.sheet, q: value };
    rerender();
  },
};

export const sheetSubmits = {
  async 'sheet-shop-item'(fd, form) {
    const id = form.dataset.id;
    const it = state.shopping.find((x) => x.id === id);
    if (!it) return closeSheet();
    // 简体模式：輸入格顯示嘅係转换后嘅字，冇改過就保留原文。
    const typedName = String(fd.get('name') || '').trim().slice(0, 40);
    const name = !typedName || typedName === toOut(it.name) ? it.name : typedName;
    const amount = String(fd.get('amount') || '').trim();
    const shownAmount = formatParts(it.parts, it.name);
    let parts = it.parts;
    if (amount !== shownAmount && amount !== toOut(shownAmount)) {
      const parsed = amount ? parseIngredientLine(`${name} ${amount}`) : null;
      parts = parsed && (parsed.qty != null || parsed.vague) ? addPart([], parsed) : amount ? [{ qty: null, qtyMax: null, unit: '', vague: amount }] : [];
    }
    await updateShopping(id, { name, parts, note: String(fd.get('note') || '').trim().slice(0, 80), aisle: String(fd.get('aisle') || it.aisle) });
    closeSheet();
    toast(L('已更新', 'Updated'));
  },
};
