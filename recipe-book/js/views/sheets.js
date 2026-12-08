// 彈出面板：手機由底部升上嚟，電腦喺中間出。內容由 ui.sheet.kind 決定。
import { html, cls } from '../dom.js';
import { icon } from '../icons.js';
import { ui, rerender, go } from '../ctx.js';
import {
  state, getRecipe, duplicateRecipe, deleteRecipe, restoreRecipe, addPlan, updatePlan, removePlan, restorePlan, planFor,
  applyTemplate, restoreEntries, updateShopping, removeShopping, restoreShopping, importBackup, today,
} from '../store.js';
import { MENU_TEMPLATES } from '../seed.js';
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
  if (n === 0) return '今日';
  if (n === 1) return '聽日';
  if (n === 2) return '後日';
  return weekdayLabel(iso);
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
    <button type="button" class="icon-btn" data-act="sheet-close" aria-label="關閉">${icon('close')}</button>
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
        <span class="day-chip-top">${dayWord(d).replace('星期', '週')}</span>
        <span class="day-chip-date">${monthDayLabel(d)}</span>
      </button>`;
    })}
  </div>`;
}

function mealSeg(selected, act, extra = {}) {
  return html`<div class="seg seg-fill" role="group" aria-label="邊一餐">
    ${MEALS.map((m) => html`<button type="button" class=${cls('seg-btn', m.id === selected && 'on')} data-act=${act} data-field="meal" data-value=${m.id} data-meal=${m.id} data-id=${extra.id || null} aria-pressed=${m.id === selected ? 'true' : 'false'}>${m.label}</button>`)}
  </div>`;
}

const stepper = (value, act, extra = {}) => html`<div class="stepper" role="group" aria-label="人數">
  <button type="button" class="stepper-btn" data-act=${act} data-d="-1" data-id=${extra.id || null} aria-label="少一人" disabled=${value <= 1 ? '' : null}>${icon('minus')}</button>
  <output class="stepper-value" aria-live="polite">${value} 人份</output>
  <button type="button" class="stepper-btn" data-act=${act} data-d="1" data-id=${extra.id || null} aria-label="多一人" disabled=${value >= 50 ? '' : null}>${icon('plus')}</button>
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
        <li><a class="menu-row" href=${`#/edit/${r.id}`}>${icon('edit')}<span>編輯食譜</span></a></li>
        <li><button type="button" class="menu-row" data-act="sheet-duplicate" data-id=${r.id}>${icon('copy')}<span>複製一份<small>想改內建食譜又想保留原本，就複製一份先改</small></span></button></li>
        <li><button type="button" class="menu-row" data-act="sheet-copy-text" data-id=${r.id}>${icon('note')}<span>複製食譜文字<small>可以貼去 WhatsApp 或者筆記</small></span></button></li>
        <li><button type="button" class="menu-row" data-act="sheet-print">${icon('print')}<span>列印</span></button></li>
        <li><button type="button" class="menu-row danger" data-act="sheet-delete-recipe" data-id=${r.id}>${icon('trash')}<span>刪除食譜</span></button></li>
      </ul>`,
    );
  },

  'add-plan'(s) {
    const r = getRecipe(s.recipeId);
    if (!r) return null;
    const days = Array.from({ length: 7 }, (_, i) => addDays(today(), i));
    if (!days.includes(s.date)) days.unshift(s.date);
    const existing = planFor(s.date).filter((e) => e.meal === s.meal);
    return frame(
      '加入餐單',
      html`${recipeStrip(r)}
        <fieldset class="field"><legend class="field-label">邊日</legend>${dayChips(days, s.date, 'sheet-set')}</fieldset>
        <fieldset class="field"><legend class="field-label">邊一餐</legend>${mealSeg(s.meal, 'sheet-set')}</fieldset>
        <div class="field field-inline"><span class="field-label">人數</span>${stepper(s.servings, 'sheet-servings')}</div>
        ${existing.length ? html`<p class="sheet-hint">${icon('info')}嗰餐已經有：${existing.map((e) => e.title).join('、')}</p>` : ''}
        <div class="sheet-actions">
          <button type="button" class="btn btn-primary btn-lg btn-block" data-act="sheet-add-plan">${icon('calendar')}<span>加入${dayWord(s.date)}${mealLabel(s.meal)}</span></button>
        </div>`,
    );
  },

  'plan-pick'(s) {
    const q = s.q || '';
    let list = searchRecipes(state.recipes, q, { sort: q ? 'smart' : 'often' }).map((x) => x.recipe);
    if (!q) list = [...list.filter((r) => r.favorite), ...list.filter((r) => !r.favorite)];
    list = list.slice(0, 40);
    return frame(
      `揀${dayWord(s.date)}${mealLabel(s.meal)}`,
      html`${mealSeg(s.meal, 'sheet-set')}
        <label class="search sheet-search">
          ${icon('search')}<span class="sr-only">搜尋食譜</span>
          <input type="search" data-input="sheet-q" value=${q} placeholder="搜尋食譜，或者直接打（例如：出街食）" autocomplete="off" enterkeyhint="done" autofocus=${isWide() ? '' : null}>
        </label>
        ${q.trim() ? html`<button type="button" class="pick-row pick-free" data-act="sheet-pick-text">${icon('plus')}<span>加入「${q.trim()}」<small>唔使食譜，例如出街食、外賣</small></span></button>` : ''}
        ${list.length
          ? html`<ul class="pick-list">
              ${list.map((r) => html`<li data-key=${`pk-${r.id}`}><button type="button" class="pick-row" data-act="sheet-pick" data-id=${r.id}>
                <span class="pick-row-photo">${photo(r)}</span>
                <span class="pick-row-text"><span class="pick-row-title">${r.title}</span>${metaRow(r)}</span>
                ${r.favorite ? html`<span class="pick-row-fav" aria-label="最愛">${icon('heartFill')}</span>` : ''}
              </button></li>`)}
            </ul>`
          : html`<p class="muted">搵唔到食譜。可以撳上面直接加入「${q}」。</p>`}`,
      { sub: monthDayLabel(s.date) },
    );
  },

  'plan-entry'(s) {
    const e = state.plan.find((x) => x.id === s.entryId);
    if (!e) return null;
    const r = e.recipeId ? getRecipe(e.recipeId) : null;
    const week = weekDates(startOfWeek(e.date, state.settings.weekStartsOn));
    return frame(
      e.title,
      html`${r
          ? html`${recipeStrip(r)}
              <div class="btn-row">
                <a class="btn btn-primary" href=${`#/cook/${r.id}`}>${icon('pot')}<span>開始煮</span></a>
                <a class="btn btn-ghost" href=${`#/recipe/${r.id}`}>睇做法</a>
              </div>`
          : ''}
        <div class="field field-inline"><span class="field-label">人數</span>${stepper(e.servings, 'sheet-entry-servings', { id: e.id })}</div>
        <fieldset class="field"><legend class="field-label">搬去另一日</legend>${dayChips(week, e.date, 'sheet-entry-move', { id: e.id })}</fieldset>
        <fieldset class="field"><legend class="field-label">或者另一餐</legend>${mealSeg(e.meal, 'sheet-entry-move', { id: e.id })}</fieldset>
        <div class="btn-row">
          <button type="button" class=${cls('btn', e.done ? 'btn-ghost' : 'btn-done')} data-act="sheet-entry-done" data-id=${e.id}>${icon('check')}<span>${e.done ? '標示返未煮' : '標示煮好咗'}</span></button>
          <button type="button" class="btn btn-ghost danger" data-act="sheet-entry-remove" data-id=${e.id}>${icon('trash')}<span>喺餐單移除</span></button>
        </div>`,
      { sub: `${weekdayLabel(e.date)} ${monthDayLabel(e.date)}・${mealLabel(e.meal)}` },
    );
  },

  templates(s) {
    const days = weekDates(s.weekStart);
    return frame(
      '套用一週菜單',
      html`<p class="sheet-lead">會加入 ${weekRangeLabel(s.weekStart)} 嘅晚餐，之後可以逐日再改。</p>
        ${MENU_TEMPLATES.map((t) => html`<section class="tpl" data-key=${`tpl-${t.id}`}>
          <h3 class="tpl-name">${t.name}</h3>
          <p class="tpl-note">${t.note}</p>
          <ol class="tpl-days">
            ${days.map((d) => {
              const day = t.days[weekdayIndex(d)];
              const titles = day ? day.items.map((it) => getRecipe(it.recipeId)?.title).filter(Boolean) : [];
              return html`<li><span class="tpl-day">${weekdayShort(d)}</span><span class="tpl-dishes">${titles.join(' ＋ ') || '（休息）'}</span></li>`;
            })}
          </ol>
          ${t.tips?.length ? html`<details class="tpl-tips"><summary>小貼士</summary><ul>${t.tips.map((x) => html`<li>${x}</li>`)}</ul></details>` : ''}
          <div class="btn-row">
            <button type="button" class="btn btn-primary" data-act="sheet-apply-tpl" data-id=${t.id}>加入呢個星期</button>
            <button type="button" class="btn btn-ghost" data-act="sheet-apply-tpl" data-id=${t.id} data-replace="1">取代原有晚餐</button>
          </div>
        </section>`)}`,
    );
  },

  'shop-item'(s) {
    const it = state.shopping.find((x) => x.id === s.id);
    if (!it) return null;
    return frame(
      '改買餸項目',
      html`<form class="form" data-submit="sheet-shop-item" data-id=${it.id}>
        <label class="field"><span class="field-label">名稱</span><input name="name" value=${it.name} required maxlength="40" autocomplete="off"></label>
        <label class="field"><span class="field-label">份量</span><input name="amount" value=${formatParts(it.parts)} placeholder="例如：1 盒、300 克" maxlength="40" autocomplete="off"></label>
        <label class="field"><span class="field-label">備註</span><input name="note" value=${it.note || ''} placeholder="例如：揀大隻、要新鮮" maxlength="80" autocomplete="off"></label>
        <label class="field"><span class="field-label">類別</span>
          <span class="select-wrap"><select name="aisle">${AISLES.map((a) => html`<option value=${a.id} selected=${a.id === it.aisle ? '' : null}>${a.label}</option>`)}</select></span>
        </label>
        ${it.sources?.length ? html`<p class="sheet-hint">${icon('book')}用喺：${it.sources.map((x) => x.title).join('、')}</p>` : ''}
        <div class="sheet-actions split">
          <button type="button" class="btn btn-ghost danger" data-act="sheet-shop-remove" data-id=${it.id}>${icon('trash')}<span>刪除</span></button>
          <button type="submit" class="btn btn-primary">儲存</button>
        </div>
      </form>`,
    );
  },

  import(s) {
    const c = s.counts;
    return frame(
      '匯入備份',
      html`<p class="sheet-lead">備份檔入面有 ${c.recipes} 個食譜、${c.guides} 個食材筆記、${c.plan} 項餐單、${c.shopping} 樣買餸。你想點樣匯入？</p>
        <ul class="menu-list">
          <li><button type="button" class="menu-row" data-act="sheet-import" data-mode="merge">${icon('download')}<span>合併<small>保留你而家嘅資料，再加入備份入面嘅（同一個食譜會用較新嗰個）</small></span></button></li>
          <li><button type="button" class="menu-row danger" data-act="sheet-import" data-mode="replace">${icon('undo')}<span>全部換成備份<small>而家嘅食譜、餐單同買餸清單會被取代</small></span></button></li>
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
    toast(`已加入${dayWord(s.date)}${mealLabel(s.meal)}：${r.title}`, {
      action: { label: '復原', run: () => removePlan(entry.id) },
    });
  },
  async 'sheet-duplicate'({ id }) {
    const copy = await duplicateRecipe(id);
    closeSheet();
    if (copy) {
      go(`/recipe/${copy.id}`);
      toast(`已複製一份「${copy.title}」`);
    }
  },
  async 'sheet-copy-text'({ id }) {
    const r = getRecipe(id);
    if (!r) return;
    const items = scaledIngredients(r).filter((x) => x.type === 'item').map(formatItemLine);
    const ok = await copyText(recipeToText(r, { items, servings: servingsOf(r) }));
    closeSheet();
    toast(ok ? '已複製食譜文字' : '複製唔到，請再試一次。');
  },
  'sheet-print'() {
    closeSheet();
    setTimeout(() => window.print(), 250);
  },
  async 'sheet-delete-recipe'({ id }) {
    const r = getRecipe(id);
    if (!r) return;
    closeSheet();
    const ok = await confirmDialog({ title: `刪除「${r.title}」？`, body: '餐單入面已經排咗嘅會保留名稱。刪除之後幾秒內仲可以復原。', confirmLabel: '刪除', danger: true });
    if (!ok) return;
    const removed = await deleteRecipe(id);
    go('/recipes', {}, { replace: true });
    toast(`已刪除「${r.title}」`, {
      action: {
        label: '復原',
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
    toast(`已加入${weekdayLabel(s.date)}${mealLabel(s.meal)}：${r.title}`, { action: { label: '復原', run: () => removePlan(entry.id) } });
  },
  async 'sheet-pick-text'() {
    const s = ui.sheet;
    const title = (s?.q || '').trim().slice(0, 80);
    if (!title) return;
    const entry = await addPlan({ date: s.date, meal: s.meal, title });
    closeSheet();
    toast(`已加入${weekdayLabel(s.date)}${mealLabel(s.meal)}：${title}`, { action: { label: '復原', run: () => removePlan(entry.id) } });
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
    toast(`已搬去${weekdayLabel(patch.date || e.date)}${mealLabel(patch.meal || e.meal)}`);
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
    if (removed) toast(`已移除「${removed.title}」`, { action: { label: '復原', run: () => restorePlan(removed) } });
  },
  async 'sheet-apply-tpl'({ id, replace }) {
    const s = ui.sheet;
    if (!s) return;
    const days = new Set(weekDates(s.weekStart));
    const before = new Set(state.plan.map((e) => e.id));
    const removed = replace ? state.plan.filter((e) => days.has(e.date) && e.meal === 'dinner') : [];
    if (replace && removed.length) {
      closeSheet();
      const ok = await confirmDialog({ title: '取代呢個星期嘅晚餐？', body: `原本排咗嘅 ${removed.length} 項晚餐會被換走（可以復原）。`, confirmLabel: '取代', danger: true });
      if (!ok) return;
    }
    const n = await applyTemplate(id, s.weekStart, { replace: Boolean(replace) });
    const added = state.plan.filter((e) => !before.has(e.id)).map((e) => e.id);
    if (ui.sheet) closeSheet();
    toast(n ? `已加入 ${n} 餐` : '呢個星期已經有晒呢啲餸', {
      action: n || removed.length
        ? {
            label: '復原',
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
    if (removed.length) toast(`已刪除「${removed[0].name}」`, { action: { label: '復原', run: () => restoreShopping(removed) } });
  },
  async 'sheet-import'({ mode }) {
    const s = ui.sheet;
    if (!s?.data) return;
    closeSheet();
    if (mode === 'replace') {
      const ok = await confirmDialog({ title: '全部換成備份？', body: '而家嘅食譜、餐單同買餸清單會被取代，冇得復原。建議先匯出一個備份。', confirmLabel: '全部換成備份', danger: true });
      if (!ok) return;
    }
    const res = await importBackup(s.data, mode);
    if (!res.ok) toast(res.error || '匯入唔到，個檔案可能唔係「煮意」嘅備份。');
    else toast(mode === 'replace' ? '已換成備份入面嘅資料' : `已匯入：新增 ${res.added} 個、更新 ${res.updated} 個食譜`);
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
    const name = String(fd.get('name') || '').trim().slice(0, 40) || it.name;
    const amount = String(fd.get('amount') || '').trim();
    let parts = it.parts;
    if (amount !== formatParts(it.parts)) {
      const parsed = amount ? parseIngredientLine(`${name} ${amount}`) : null;
      parts = parsed && (parsed.qty != null || parsed.vague) ? addPart([], parsed) : amount ? [{ qty: null, qtyMax: null, unit: '', vague: amount }] : [];
    }
    await updateShopping(id, { name, parts, note: String(fd.get('note') || '').trim().slice(0, 80), aisle: String(fd.get('aisle') || it.aisle) });
    closeSheet();
    toast('已更新');
  },
};
