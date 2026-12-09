// 編輯食譜：所有欄位、相片、貼上整段食譜自動拆開、即時預覽；草稿自動保存，唔怕唔小心離開。
import { html, cls } from '../dom.js';
import { L } from '../i18n.js';
import { icon } from '../icons.js';
import { ui, rerender, go, back } from '../ctx.js';
import { getRecipe, saveRecipe, deleteRecipe, restoreRecipe, savePhoto } from '../store.js';
import { CATEGORIES, DIFFICULTY, GLAZES, blankRecipe, parseRecipeText, sanitizeRecipe, suggestMark } from '../lib/recipe.js';
import { parseIngredients, formatAmount } from '../lib/ingredients.js';
import { parseSteps, findDurations } from '../lib/steps.js';
import { photo, metaRow, emptyState } from './parts.js';
import { toast, confirmDialog } from '../ui.js';

const DRAFT_KEY = 'recipe-book:draft';

/** 揀相（手機會問影相定揀相）；處理好就 onRef('idb:…')。 */
export function pickPhoto(onRef) {
  const input = document.getElementById('photo-input');
  if (!input) return;
  input.value = '';
  input.onchange = async () => {
    const file = input.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast(L('請揀一張相片。', 'Please pick a photo.'));
      return;
    }
    try {
      onRef(await savePhoto(file));
    } catch {
      toast(L('讀唔到呢張相，試吓揀另一張。', 'Couldn’t read that photo. Try another one.'));
    }
  };
  input.click();
}

// ---------- 草稿 ----------

const toForm = (r) => ({
  title: r.title || '',
  summary: r.summary || '',
  category: r.category || 'main',
  tags: (r.tags || []).join(L('、', ', ')),
  servings: r.servings ?? 2,
  prepMinutes: r.prepMinutes ?? '',
  cookMinutes: r.cookMinutes ?? '',
  difficulty: r.difficulty || 1,
  ingredients: r.ingredients || '',
  steps: (r.steps || []).join('\n'),
  tips: r.tips || '',
  notes: r.notes || '',
  source: r.source || '',
  photo: r.photo || null,
  photoCredit: r.photoCredit || null,
  mark: r.mark || '',
  glaze: r.glaze || 'cobalt',
});

function loadSaved() {
  try {
    const d = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
    return d && typeof d.key === 'string' && d.data && typeof d.data === 'object' ? d : null;
  } catch {
    return null;
  }
}

let saveTimer = null;
function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    if (!ui.draft?.dirty) return;
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ key: ui.draft.key, data: ui.draft.data, at: Date.now() }));
    } catch {
      /* 私密模式：只喺記憶體 */
    }
  }, 300);
}

function forget() {
  clearTimeout(saveTimer);
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {
    /* ignore */
  }
  ui.draft = null;
}

function takeShared() {
  try {
    const text = sessionStorage.getItem('recipe-book:shared');
    sessionStorage.removeItem('recipe-book:shared');
    return text || '';
  } catch {
    return '';
  }
}

function fillFromText(d, text) {
  const p = parseRecipeText(text);
  if (p.title) d.data.title = p.title;
  if (p.summary) d.data.summary = p.summary;
  if (p.ingredients) d.data.ingredients = p.ingredients;
  if (p.steps.length) d.data.steps = p.steps.join('\n');
  if (p.tips) d.data.tips = p.tips;
  d.dirty = true;
  return p;
}

/** 攞（或者開）而家呢個網址嘅草稿。編輯緊嘅食譜唔存在就回傳 null。 */
function draftFor(route) {
  const key = route.id || 'new';
  if (ui.draft?.key === key) return ui.draft;
  const r = route.id ? getRecipe(route.id) : null;
  if (route.id && !r) return null;
  const saved = loadSaved();
  if (saved && saved.key === key) {
    ui.draft = { key, data: { ...toForm(blankRecipe()), ...saved.data }, dirty: true, restored: true, paste: '', pasteOpen: false, error: '' };
  } else {
    ui.draft = { key, data: toForm(r || blankRecipe()), dirty: false, restored: false, paste: '', pasteOpen: !r, error: '' };
  }
  if (!route.id && route.query.from === 'share') {
    const shared = takeShared();
    if (shared) {
      ui.draft.paste = shared;
      ui.draft.pasteOpen = true;
      const p = fillFromText(ui.draft, shared);
      const n = parseIngredients(p.ingredients).filter((x) => x.type === 'item').length;
      ui.draft.parsedNote = L(
        `已經由分享嘅內容拆開：${n} 樣材料、${p.steps.length} 個步驟。請檢查一下先儲存。`,
        `Filled in from what you shared: ${n} ingredient${n === 1 ? '' : 's'}, ${p.steps.length} step${p.steps.length === 1 ? '' : 's'}. Check it over before saving.`,
      );
      persist();
    }
  }
  return ui.draft;
}

const toInput = (data, id) => ({ ...data, id, tags: data.tags, steps: data.steps, mark: data.mark || suggestMark(data.title, data.ingredients) });

// ---------- 畫面 ----------

function field(label, control, { help = '', id = '', error = '' } = {}) {
  return html`<div class=${cls('field', error && 'has-error')}>
    <label class="field-label" for=${id || null}>${label}</label>
    ${control}
    ${error ? html`<p class="field-error" id=${`${id}-err`}>${error}</p>` : ''}
    ${help ? html`<p class="field-help">${help}</p>` : ''}
  </div>`;
}

const text = (name, value, attrs = {}) =>
  html`<input id=${`f-${name}`} type=${attrs.type || 'text'} data-input="draft" data-field=${name} value=${value ?? ''} placeholder=${attrs.placeholder || null} maxlength=${attrs.max || null} inputmode=${attrs.inputmode || null} min=${attrs.min ?? null} autocomplete="off" required=${attrs.required ? '' : null} aria-invalid=${attrs.invalid ? 'true' : null} aria-describedby=${attrs.invalid ? `f-${name}-err` : null}>`;

const area = (name, value, rows, placeholder) =>
  html`<textarea id=${`f-${name}`} data-input="draft" data-field=${name} rows=${rows} placeholder=${placeholder}>${value}</textarea>`;

function ingredientSummary(textValue) {
  const parsed = parseIngredients(textValue);
  const items = parsed.filter((x) => x.type === 'item');
  if (!items.length) return '';
  const noAmount = items.filter((x) => x.qty == null && !x.vague).length;
  return L(
    `認得 ${items.length} 樣材料${noAmount ? `，其中 ${noAmount} 樣冇寫份量` : ''}`,
    `Found ${items.length} ingredient${items.length === 1 ? '' : 's'}${noAmount ? `, ${noAmount} without an amount` : ''}`,
  );
}

function stepSummary(textValue) {
  const steps = parseSteps(textValue);
  if (!steps.length) return '';
  const timers = steps.reduce((n, s) => n + findDurations(s).length, 0);
  return L(
    `${steps.length} 個步驟${timers ? `，${timers} 個時間會變成計時掣` : ''}`,
    `${steps.length} step${steps.length === 1 ? '' : 's'}${timers ? `, ${timers} time${timers === 1 ? '' : 's'} will become timer buttons` : ''}`,
  );
}

function preview(d) {
  const clean = sanitizeRecipe(toInput(d.data, 'preview')) || { ...blankRecipe(), title: L('（未有名）', '(untitled)'), id: 'preview', tags: [] };
  const items = parseIngredients(d.data.ingredients);
  const steps = parseSteps(d.data.steps);
  return html`<aside class="editor-preview" aria-label=${L('預覽', 'Preview')}>
    <p class="preview-label">${L('預覽', 'Preview')}</p>
    <div class="preview-card">
      ${photo(clean, { alt: '' })}
      <h3 class="card-title">${d.data.title || L('（未有名）', '(untitled)')}</h3>
      ${d.data.summary ? html`<p class="card-summary">${d.data.summary}</p>` : ''}
      ${metaRow(clean, { difficulty: true })}
    </div>
    <h4 class="preview-head">${L('材料', 'Ingredients')}</h4>
    ${items.length
      ? html`<ul class="preview-ing">
          ${items.map((it) =>
            it.type === 'group'
              ? html`<li class="ing-group">${it.name}</li>`
              : html`<li><span>${it.name}</span><span class=${cls('preview-amt', it.qty == null && !it.vague && 'warn')}>${formatAmount(it) || L('冇份量', 'no amount')}</span></li>`,
          )}
        </ul>`
      : html`<p class="muted">${L('未有材料。', 'No ingredients yet.')}</p>`}
    <h4 class="preview-head">${L('做法', 'Method')}</h4>
    ${steps.length
      ? html`<ol class="preview-steps">${steps.map((s) => html`<li>${s}</li>`)}</ol>`
      : html`<p class="muted">${L('未有做法。', 'No steps yet.')}</p>`}
  </aside>`;
}

export default {
  title: (route) => (route.id ? L('編輯食譜', 'Edit recipe') : L('加新食譜', 'New recipe')),
  render(route) {
    const d = draftFor(route);
    if (!d) {
      return html`<div class="narrow">
        <h1 class="sr-only" id="page-title" tabindex="-1">${L('搵唔到食譜', 'Recipe not found')}</h1>
        ${emptyState({ title: L('搵唔到呢個食譜', 'Recipe not found'), body: L('可能已經刪咗。', 'It may have been deleted.'), action: html`<a class="btn btn-ghost" href="#/recipes">${L('返去食譜', 'Back to recipes')}</a>` })}
      </div>`;
    }
    const isNew = !route.id;
    const v = d.data;
    const ingNote = ingredientSummary(v.ingredients);
    const stepNote = stepSummary(v.steps);
    return html`<div class="editor" data-key=${`editor-${d.key}`}>
      <header class="page-head">
        <button type="button" class="icon-btn back-btn" data-act="draft-cancel" aria-label=${L('返回', 'Back')}>${icon('back')}</button>
        <div class="page-head-text"><h1 class="page-title" id="page-title" tabindex="-1">${isNew ? L('加新食譜', 'New recipe') : L('編輯食譜', 'Edit recipe')}</h1></div>
        <div class="page-actions"><button type="submit" form="editor-form" class="btn btn-primary">${icon('check')}<span>${L('儲存', 'Save')}</span></button></div>
      </header>

      ${d.restored
        ? html`<div class="notice">${icon('info')}<p>${L('已經還原你上次未儲存嘅修改。', 'We restored the changes you hadn’t saved last time.')}</p><button type="button" class="link-btn" data-act="draft-discard">${L('放棄修改', 'Discard changes')}</button></div>`
        : ''}
      ${d.parsedNote ? html`<div class="notice notice-ok">${icon('check')}<p>${d.parsedNote}</p></div>` : ''}

      <section class=${cls('paste-box', d.pasteOpen && 'open')}>
        <button type="button" class="paste-toggle" data-act="draft-paste-toggle" aria-expanded=${d.pasteOpen ? 'true' : 'false'} aria-controls="paste-panel">
          ${icon('copy')}<span><strong>${L('貼上成個食譜，自動拆開', 'Paste a whole recipe and we’ll split it up')}</strong><small>${L('由 WhatsApp、網頁或者筆記複製，唔使逐格打', 'Copy it from a chat, website or notes. No need to type each field.')}</small></span>${icon('down', 'paste-chev')}
        </button>
        ${d.pasteOpen
          ? html`<div class="paste-panel" id="paste-panel">
              <textarea class="input" data-input="draft-paste" rows="7" aria-label=${L('貼上食譜', 'Paste a recipe')} placeholder=${L('例如：\n蒸水蛋\n材料：\n雞蛋 3 隻\n暖水 1 杯\n做法：\n1. 蛋打勻加暖水\n2. 隔水蒸 10 分鐘', 'For example:\nSteamed egg\nIngredients:\n3 eggs\n1 cup warm water\nMethod:\n1. Beat the eggs with the warm water\n2. Steam for 10 minutes')}>${d.paste}</textarea>
              <button type="button" class="btn btn-soft" data-act="draft-paste-apply" disabled=${d.paste.trim() ? null : ''}>${icon('shuffle')}<span>${L('拆開並填入下面', 'Split it and fill in below')}</span></button>
            </div>`
          : ''}
      </section>

      <div class="editor-grid">
        <form class="editor-form" id="editor-form" data-submit="draft-save" novalidate>
          <div class="photo-field">
            <div class="photo-field-img">${photo(toInput(v, 'x'), { size: 'lg', alt: v.photo ? L('食譜相片', 'Recipe photo') : '' })}</div>
            <div class="photo-field-actions">
              <button type="button" class="btn btn-ghost" data-act="draft-photo">${icon('camera')}<span>${v.photo ? L('換相', 'Change photo') : L('加相片', 'Add photo')}</span></button>
              ${v.photo ? html`<button type="button" class="btn btn-ghost danger" data-act="draft-photo-remove">${icon('trash')}<span>${L('移除相片', 'Remove photo')}</span></button>` : ''}
              ${!v.photo ? html`<p class="field-help">${L('冇相都得，會用一隻字做封面。', 'No photo? No problem. A single character is used as the cover.')}</p>` : ''}
            </div>
          </div>

          ${field(L('菜名', 'Dish name'), text('title', v.title, { placeholder: L('例如：蒸水蛋', 'e.g. Steamed egg'), max: 80, required: true, invalid: d.error === 'title' }), { id: 'f-title', error: d.error === 'title' ? L('要寫菜名先可以儲存。', 'Add a dish name before saving.') : '' })}
          ${field(L('一句簡介', 'Short description'), text('summary', v.summary, { placeholder: L('例如：滑過豆腐，十分鐘有得食', 'e.g. Silkier than tofu, ready in ten minutes'), max: 300 }), { id: 'f-summary' })}

          <div class="field-row">
            <div class="field">
              <label class="field-label" for="f-category">${L('分類', 'Category')}</label>
              <span class="select-wrap"><select id="f-category" data-change="draft" data-field="category">
                ${CATEGORIES.map((c) => html`<option value=${c.id} selected=${v.category === c.id ? '' : null}>${c.label}</option>`)}
              </select></span>
            </div>
            <fieldset class="field">
              <legend class="field-label">${L('難度', 'Difficulty')}</legend>
              <div class="seg seg-fill" role="group">
                ${DIFFICULTY.map((x) => html`<button type="button" class=${cls('seg-btn', Number(v.difficulty) === x.id && 'on')} data-act="draft-set" data-field="difficulty" data-value=${x.id} aria-pressed=${Number(v.difficulty) === x.id ? 'true' : 'false'}>${x.label}</button>`)}
              </div>
            </fieldset>
          </div>

          <div class="field-row three">
            ${field(L('人數', 'Serves'), text('servings', v.servings, { type: 'number', inputmode: 'numeric', min: 1 }), { id: 'f-servings' })}
            ${field(L('準備（分鐘）', 'Prep (min)'), text('prepMinutes', v.prepMinutes, { type: 'number', inputmode: 'numeric', min: 0, placeholder: '10' }), { id: 'f-prepMinutes' })}
            ${field(L('煮（分鐘）', 'Cook (min)'), text('cookMinutes', v.cookMinutes, { type: 'number', inputmode: 'numeric', min: 0, placeholder: '20' }), { id: 'f-cookMinutes' })}
          </div>

          ${field(L('材料', 'Ingredients'), area('ingredients', v.ingredients, 9, L('一行一樣，例如：\n雞翼 8 隻\n生抽 2 湯匙\n## 醃料\n糖 1 茶匙', 'One per line, e.g.\n8 chicken wings\n2 tbsp light soy sauce\n## Marinade\n1 tsp sugar')), {
            id: 'f-ingredients',
            help: html`${L('一行一樣，份量寫喺後面；用「## 醃料」分組。', 'One per line, with the amount before or after. Use “## Marinade” to make a group. ')}${ingNote ? html`<strong class="parse-note">${icon('check')}${ingNote}</strong>` : ''}`,
          })}
          ${field(L('做法', 'Method'), area('steps', v.steps, 9, L('一行一步，例如：\n雞翼用醃料醃 15 分鐘\n落鑊煎至兩面金黃', 'One step per line, e.g.\nMarinate the wings for 15 minutes\nPan-fry until golden on both sides')), {
            id: 'f-steps',
            help: html`${L('一行一步。寫「蒸 10 分鐘」會自動變成計時掣。', 'One step per line. Writing “steam for 10 minutes” turns into a timer button. ')}${stepNote ? html`<strong class="parse-note">${icon('check')}${stepNote}</strong>` : ''}`,
          })}
          ${field(L('小貼士', 'Tips'), area('tips', v.tips, 3, L('例如：蛋液過篩會更滑', 'e.g. Strain the egg for a silkier finish')), { id: 'f-tips' })}
          ${field(L('我的筆記', 'My notes'), area('notes', v.notes, 3, L('例如：屋企人鍾意甜啲，糖加多半茶匙', 'e.g. The family likes it sweeter, add ½ tsp more sugar')), { id: 'f-notes', help: L('只係你自己睇，分享食譜時唔會傳出去。', 'Just for you. Not included when you share the recipe.') })}
          ${field(L('標籤', 'Tags'), text('tags', v.tags, { placeholder: L('例如：家常、快手、送飯', 'e.g. home-style, quick, goes with rice'), max: 200 }), { id: 'f-tags', help: L('用頓號、逗號或者空格分開。', 'Separate with commas.') })}
          ${field(L('來源', 'Source'), text('source', v.source, { placeholder: L('例如：媽媽、某某網站', 'e.g. Mum, a website'), max: 300 }), { id: 'f-source' })}

          ${!v.photo
            ? html`<fieldset class="field">
                <legend class="field-label">${L('冇相時嘅封面', 'Cover without a photo')}</legend>
                <div class="glaze-row">
                  <span class="glaze-preview">${photo({ title: v.title, mark: v.mark || suggestMark(v.title, v.ingredients), glaze: v.glaze })}</span>
                  <div class="glaze-controls">
                    <label class="glaze-mark"><span>${L('封面字', 'Character')}</span><input class="input" data-input="draft" data-field="mark" value=${v.mark} maxlength="2" placeholder=${suggestMark(v.title, v.ingredients)} autocomplete="off"></label>
                    <div class="glaze-swatches" role="group" aria-label=${L('顏色', 'Colour')}>
                      ${GLAZES.map((g) => html`<button type="button" class=${cls('swatch', `glaze-${g.id}`, v.glaze === g.id && 'on')} data-act="draft-set" data-field="glaze" data-value=${g.id} aria-pressed=${v.glaze === g.id ? 'true' : 'false'} title=${g.label}><span class="sr-only">${g.label}</span></button>`)}
                    </div>
                  </div>
                </div>
              </fieldset>`
            : ''}

          <div class="editor-bar">
            ${!isNew ? html`<button type="button" class="btn btn-ghost danger" data-act="draft-delete">${icon('trash')}<span>${L('刪除', 'Delete')}</span></button>` : ''}
            <span class="editor-bar-gap"></span>
            <button type="button" class="btn btn-ghost" data-act="draft-cancel">${L('取消', 'Cancel')}</button>
            <button type="submit" class="btn btn-primary">${icon('check')}<span>${L('儲存', 'Save')}</span></button>
          </div>
        </form>
        ${preview(d)}
      </div>
    </div>`;
  },
  leave() {
    if (ui.draft && !ui.draft.dirty) ui.draft = null;
    else if (ui.draft) {
      ui.draft.parsedNote = '';
      ui.draft.restored = true;
    }
  },
  inputs: {
    draft(value, el) {
      if (!ui.draft) return;
      ui.draft.data[el.dataset.field] = value;
      ui.draft.dirty = true;
      if (ui.draft.error && el.dataset.field === 'title' && value.trim()) ui.draft.error = '';
      persist();
      rerender();
    },
    'draft-paste'(value) {
      if (!ui.draft) return;
      ui.draft.paste = value;
      rerender();
    },
  },
  changes: {
    draft(value, el) {
      if (!ui.draft) return;
      ui.draft.data[el.dataset.field] = value;
      ui.draft.dirty = true;
      persist();
      rerender();
    },
  },
  actions: {
    'draft-set'({ field, value }) {
      if (!ui.draft || !['difficulty', 'glaze'].includes(field)) return;
      ui.draft.data[field] = field === 'difficulty' ? Number(value) : value;
      ui.draft.dirty = true;
      persist();
      rerender();
    },
    'draft-photo'() {
      const d = ui.draft;
      if (!d) return;
      pickPhoto((ref) => {
        if (ui.draft !== d) return;
        d.data.photo = ref;
        d.data.photoCredit = null;
        d.dirty = true;
        persist();
        rerender();
      });
    },
    'draft-photo-remove'() {
      if (!ui.draft) return;
      ui.draft.data.photo = null;
      ui.draft.data.photoCredit = null;
      ui.draft.dirty = true;
      persist();
      rerender();
    },
    'draft-paste-toggle'() {
      if (!ui.draft) return;
      ui.draft.pasteOpen = !ui.draft.pasteOpen;
      rerender();
    },
    async 'draft-paste-apply'() {
      const d = ui.draft;
      if (!d?.paste.trim()) return;
      const hasContent = d.data.title.trim() || d.data.ingredients.trim() || d.data.steps.trim();
      if (hasContent) {
        const ok = await confirmDialog({
          title: L('用貼上嘅內容取代？', 'Replace with the pasted recipe?'),
          body: L('菜名、材料、做法同小貼士會換成貼上嘅內容。', 'The name, ingredients, method and tips will be replaced by what you pasted.'),
          confirmLabel: L('取代', 'Replace'),
        });
        if (!ok) return;
      }
      const p = fillFromText(d, d.paste);
      const n = parseIngredients(p.ingredients).filter((x) => x.type === 'item').length;
      d.pasteOpen = false;
      d.parsedNote = p.title || n || p.steps.length
        ? L(`已經拆開：${n} 樣材料、${p.steps.length} 個步驟。請檢查一下先儲存。`, `Split into ${n} ingredient${n === 1 ? '' : 's'} and ${p.steps.length} step${p.steps.length === 1 ? '' : 's'}. Check it over before saving.`)
        : '';
      persist();
      rerender();
      if (!p.title && !n && !p.steps.length) toast(L('拆唔到內容，試吓喺材料同做法前面加「材料：」「做法：」。', 'Couldn’t split that. Try adding “Ingredients:” and “Method:” headings.'));
    },
    'draft-discard'() {
      const key = ui.draft?.key;
      forget();
      if (key) {
        rerender();
        toast(L('已放棄修改', 'Changes discarded'));
      }
    },
    async 'draft-cancel'(_, el, route) {
      const d = ui.draft;
      if (d?.dirty) {
        const ok = await confirmDialog({
          title: L('唔儲存就離開？', 'Leave without saving?'),
          body: L('你改咗嘅嘢會冇咗。', 'Your changes will be lost.'),
          confirmLabel: L('唔儲存', 'Don’t save'),
          cancelLabel: L('繼續編輯', 'Keep editing'),
          danger: true,
        });
        if (!ok) return;
      }
      forget();
      back(route.id ? `/recipe/${route.id}` : '/recipes');
    },
    async 'draft-delete'(_, el, route) {
      const r = getRecipe(route.id);
      if (!r) return;
      const ok = await confirmDialog({ title: L(`刪除「${r.title}」？`, `Delete “${r.title}”?`), body: L('刪除之後幾秒內仲可以復原。', 'You can undo for a few seconds.'), confirmLabel: L('刪除', 'Delete'), danger: true });
      if (!ok) return;
      forget();
      const removed = await deleteRecipe(r.id);
      go('/recipes', {}, { replace: true });
      toast(L(`已刪除「${r.title}」`, `Deleted “${r.title}”`), {
        action: {
          label: L('復原', 'Undo'),
          run: async () => {
            await restoreRecipe(removed);
            go(`/recipe/${r.id}`);
          },
        },
      });
    },
  },
  submits: {
    async 'draft-save'(fd, form, route) {
      const d = ui.draft;
      if (!d) return;
      if (!d.data.title.trim()) {
        d.error = 'title';
        rerender();
        requestAnimationFrame(() => document.getElementById('f-title')?.focus());
        toast(L('要寫菜名先可以儲存。', 'Add a dish name before saving.'));
        return;
      }
      const saved = await saveRecipe(toInput(d.data, route.id || undefined));
      if (!saved) {
        toast(L('儲存唔到，請再試一次。', 'Couldn’t save. Please try again.'));
        return;
      }
      forget();
      go(`/recipe/${saved.id}`, {}, { replace: true });
      toast(route.id ? L('已儲存修改', 'Changes saved') : L(`已加入「${saved.title}」`, `Added “${saved.title}”`));
    },
  },
};
