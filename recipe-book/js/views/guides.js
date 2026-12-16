// 食材筆記：每個部位一頁（點揀、點切、煮乜好），自動連去用到佢嘅食譜。
// 匯出三個畫面：列表（預設）、內容 guideView、編輯 guideEditorView。
import { html, raw, cls } from '../dom.js';
import { L, isEn, toOut } from '../i18n.js';
import { icon } from '../icons.js';
import { ui, rerender, go, back, href } from '../ctx.js';
import { state, getGuide, saveGuide, deleteGuide, restoreGuide, photoInfo, addShoppingText } from '../store.js';
import { GUIDE_GROUPS, guideGroupLabel, searchGuides, relatedRecipes, relatedGuides } from '../lib/guides.js';
import { renderMarkdown, markdownSummary } from '../lib/markdown.js';
import { photo, miniCard, emptyState, chip } from './parts.js';
import { pickPhoto } from './editor.js';
import { toast, confirmDialog } from '../ui.js';

const GROUP_GLAZE = { pork: 'copper', beef: 'amber', chicken: 'celadon', seafood: 'cobalt', veg: 'celadon', other: 'cobalt' };
// 英文介面：字牌照用中文名第一個字（「豬」比「P」好睇）。
const guidePhoto = (g, opts = {}) => photo(g, { glaze: GROUP_GLAZE[g.group], mark: [...(isEn() && g.english ? g.english : g.name)][0], ...opts });
// 第二個名（中文介面係英文名；英文介面係中文名）
const altLang = () => (isEn() ? 'zh-Hant-HK' : 'en');
// 「又叫」：简体轉咗普通話用字之後，幾個別名可能變成同一個字（例如五花腩、五花肉），亦可能同個名一樣，要執走。
function aliasLine(g) {
  const name = toOut(g.name);
  const seen = new Set([name]);
  const list = g.aliases.filter((a) => {
    const shown = toOut(a);
    if (seen.has(shown)) return false;
    seen.add(shown);
    return true;
  });
  return list.length ? html`<p class="guide-aliases"><span>${L('又叫', 'Also called')}</span>${list.join(L('、', ', '))}</p>` : '';
}

function guideCard(g) {
  return html`<article class="card guide-card" data-key=${`gc-${g.id}`}>
    <div class="card-photo">${guidePhoto(g)}</div>
    <div class="card-body">
      <h3 class="card-title"><a class="card-link" href=${`#/guide/${g.id}`}>${g.name}</a></h3>
      ${g.english ? html`<p class="guide-en" lang=${altLang()}>${g.english}</p>` : ''}
      <p class="card-summary">${markdownSummary(g.body, 60)}</p>
    </div>
  </article>`;
}

// ---------- 列表 ----------

export default {
  title: () => L('食材筆記', 'Cuts & ingredients'),
  render(route) {
    const q = route.query.q || '';
    const group = route.query.group || '';
    const list = searchGuides(state.guides, q, { group });
    const grouped = !q && !group;
    return html`<div class="guides">
      <header class="page-head">
        <div class="page-head-text">
          <h1 class="page-title" id="page-title" tabindex="-1">${L('食材筆記', 'Cuts & ingredients')}</h1>
          <p class="page-sub">${L('邊個部位做乜餸、點揀、點切，買餸前睇一睇', 'Which cut suits which dish, how to pick it and how to cut it. Have a look before you shop.')}</p>
        </div>
        <div class="page-actions"><a class="btn btn-primary" href="#/guide-new">${icon('plus')}<span>${L('加筆記', 'Add note')}</span></a></div>
      </header>
      <label class="search">
        ${icon('search')}<span class="sr-only">${L('搜尋食材筆記', 'Search notes')}</span>
        <input type="search" data-input="guide-q" value=${q} placeholder=${L('例如：豬柳、牛腩、雞髀、Tenderloin', 'e.g. tenderloin, brisket, chicken thigh, 牛腩')} autocomplete="off" enterkeyhint="search">
      </label>
      <div class="chips scroll" role="group" aria-label=${L('分類', 'Categories')}>
        ${chip(L('全部', 'All'), { link: href('/guides', { q }), pressed: !group })}
        ${GUIDE_GROUPS.filter((g) => state.guides.some((x) => x.group === g.id)).map((g) => chip(g.label, { link: href('/guides', { q, group: g.id }), pressed: group === g.id }))}
      </div>
      ${!list.length
        ? state.guides.length
          ? emptyState({
              title: L(`搵唔到「${q}」`, `Nothing found for “${q}”`),
              body: L('試吓用中文或者英文名，或者撳「加筆記」自己寫一個。', 'Try the Chinese or English name, or tap “Add note” to write one.'),
              action: html`<a class="btn btn-ghost" href="#/guides">${L('睇晒全部', 'Show all')}</a>`,
            })
          : emptyState({
              title: L('未有食材筆記', 'No notes yet'),
              body: L('可以喺設定還原內建嘅筆記，或者自己寫。', 'Restore the built-in notes in Settings, or write your own.'),
              action: html`<a class="btn btn-primary" href="#/guide-new">${L('加筆記', 'Add note')}</a>`,
            })
        : grouped
          ? GUIDE_GROUPS.map((g) => {
              const items = list.filter((x) => x.group === g.id);
              if (!items.length) return '';
              return html`<section class="guide-group" data-key=${`gg-${g.id}`} aria-labelledby=${`gh-${g.id}`}>
                <h2 class="block-title" id=${`gh-${g.id}`}>${g.label}<span class="count">${items.length}</span></h2>
                <div class="grid cards guide-grid">${items.map(guideCard)}</div>
              </section>`;
            })
          : html`<p class="result-count" role="status">${L(`搵到 ${list.length} 個筆記`, `${list.length} note${list.length === 1 ? '' : 's'} found`)}</p><div class="grid cards guide-grid">${list.map(guideCard)}</div>`}
    </div>`;
  },
  inputs: {
    'guide-q'(value, el, route) {
      go('/guides', { q: value.trim() ? value : '', group: route.query.group || '' }, { replace: true });
    },
  },
};

// ---------- 內容 ----------

function credit(g) {
  const info = photoInfo(g, 'guide');
  if (!info) return '';
  if (!info.source) return html`<p class="photo-credit">${L(info.credit, String(info.credit).replace(/^相片：/, 'Photo: ').replace('／', ' / '))}</p>`;
  return L(
    html`<p class="photo-credit">相片：<a href=${info.source} target="_blank" rel="noopener">${info.author}</a>／<a href=${info.licenseUrl} target="_blank" rel="noopener">${info.license}</a>（已裁切）</p>`,
    html`<p class="photo-credit">Photo: <a href=${info.source} target="_blank" rel="noopener">${info.author}</a> / <a href=${info.licenseUrl} target="_blank" rel="noopener">${info.license}</a> (cropped)</p>`,
  );
}

function sideList(current) {
  return html`<nav class="guide-side" aria-label=${L('其他食材筆記', 'Other notes')}>
    ${GUIDE_GROUPS.map((grp) => {
      const items = state.guides.filter((g) => g.group === grp.id);
      if (!items.length) return '';
      return html`<div class="side-group">
        <p class="side-title">${grp.label}</p>
        <ul>${items.map((g) => html`<li><a class=${cls('side-link', g.id === current && 'on')} href=${`#/guide/${g.id}`} aria-current=${g.id === current ? 'page' : null}>${g.name}</a></li>`)}</ul>
      </div>`;
    })}
  </nav>`;
}

export const guideView = {
  title: (route) => getGuide(route.id)?.name || L('食材筆記', 'Cuts & ingredients'),
  render(route) {
    const g = getGuide(route.id);
    if (!g) {
      return html`<div class="narrow">
        <h1 class="sr-only" id="page-title" tabindex="-1">${L('搵唔到呢個筆記', 'Note not found')}</h1>
        ${emptyState({ title: L('搵唔到呢個筆記', 'Note not found'), body: L('可能已經刪咗。', 'It may have been deleted.'), action: html`<a class="btn btn-ghost" href="#/guides">${L('返去食材筆記', 'Back to notes')}</a>` })}
      </div>`;
    }
    const recipes = relatedRecipes(g, state.recipes, state.guides);
    const others = relatedGuides(g, state.guides);
    return html`<div class="guide-page" data-key=${`guide-${g.id}`}>
      ${sideList(g.id)}
      <article class="guide-article">
        <div class="guide-hero">
          <div class="hero-photo">
            ${guidePhoto(g, { size: 'lg', eager: true, alt: g.photo ? g.name : '' })}
            <div class="hero-bar">
              <button type="button" class="icon-btn on-photo" data-act="back" data-fallback="/guides" aria-label=${L('返回', 'Back')}>${icon('back')}</button>
            </div>
          </div>
          <div class="hero-info">
            <p class="eyebrow-cat"><a href=${href('/guides', { group: g.group })}>${guideGroupLabel(g.group)}</a></p>
            <h1 class="recipe-title" id="page-title" tabindex="-1">${g.name}</h1>
            ${g.english ? html`<p class="guide-en big" lang=${altLang()}>${g.english}</p>` : ''}
            ${aliasLine(g)}
            <div class="btn-row">
              <a class="btn btn-ghost" href=${`#/guide-edit/${g.id}`}>${icon('edit')}<span>${L('編輯', 'Edit')}</span></a>
              <button type="button" class="btn btn-ghost" data-act="guide-shop" data-id=${g.id}>${icon('basket')}<span>${L('加入買餸', 'Add to shopping')}</span></button>
              <button type="button" class="btn btn-ghost danger" data-act="guide-delete" data-id=${g.id}>${icon('trash')}<span>${L('刪除', 'Delete')}</span></button>
            </div>
            ${credit(g)}
          </div>
        </div>

        <div class="md">${raw(renderMarkdown(g.body))}</div>

        ${recipes.length
          ? html`<section class="block" aria-labelledby="gr-title">
              <div class="block-head"><h2 class="block-title" id="gr-title">${L('用到佢嘅食譜', 'Recipes that use it')}</h2><span class="muted">${L(`${recipes.length} 個`, `${recipes.length}`)}</span></div>
              <ul class="mini-row">${recipes.map(miniCard)}</ul>
            </section>`
          : ''}
        ${others.length
          ? html`<section class="block" aria-labelledby="go-title">
              <h2 class="block-title" id="go-title">${L('相關筆記', 'Related notes')}</h2>
              <div class="chips wrap">${others.map((o) => chip(o.name, { link: `#/guide/${o.id}` }))}</div>
            </section>`
          : ''}
      </article>
    </div>`;
  },
  actions: {
    async 'guide-shop'({ id }) {
      const g = getGuide(id);
      if (!g) return;
      const added = await addShoppingText(g.name.replace(/[？?].*$/, ''));
      toast(added.length ? L(`已將「${added[0]}」加入買餸清單`, `Added “${added[0]}” to the shopping list`) : L('加唔到買餸清單。', 'Couldn’t add to the shopping list.'), { action: added.length ? { label: L('睇清單', 'View list'), run: () => go('/shopping') } : null });
    },
    async 'guide-delete'({ id }) {
      const g = getGuide(id);
      if (!g) return;
      const ok = await confirmDialog({
        title: L(`刪除「${g.name}」？`, `Delete “${g.name}”?`),
        body: L('刪除之後幾秒內仲可以復原；內建筆記亦可以喺設定還原。', 'You can undo for a few seconds. Built-in notes can also be restored in Settings.'),
        confirmLabel: L('刪除', 'Delete'),
        danger: true,
      });
      if (!ok) return;
      const removed = await deleteGuide(id);
      go('/guides', {}, { replace: true });
      toast(L(`已刪除「${g.name}」`, `Deleted “${g.name}”`), { action: { label: L('復原', 'Undo'), run: () => restoreGuide(removed) } });
    },
  },
};

// ---------- 編輯 ----------

const GDRAFT_KEY = 'recipe-book:guide-draft';
const blankGuide = () => ({ name: '', english: '', group: 'pork', aliases: '', body: '', photo: null, photoCredit: null });
const toGuideForm = (g) => ({ name: g.name || '', english: g.english || '', group: g.group || 'other', aliases: (g.aliases || []).join(L('、', ', ')), body: g.body || '', photo: g.photo || null, photoCredit: g.photoCredit || null });

let gTimer = null;
function persistGuide() {
  clearTimeout(gTimer);
  gTimer = setTimeout(() => {
    if (!ui.guideDraft?.dirty) return;
    try {
      localStorage.setItem(GDRAFT_KEY, JSON.stringify({ key: ui.guideDraft.key, data: ui.guideDraft.data }));
    } catch {
      /* ignore */
    }
  }, 300);
}

function forgetGuide() {
  clearTimeout(gTimer);
  try {
    localStorage.removeItem(GDRAFT_KEY);
  } catch {
    /* ignore */
  }
  ui.guideDraft = null;
}

function guideDraftFor(route) {
  const key = route.id || 'new';
  if (ui.guideDraft?.key === key) return ui.guideDraft;
  const g = route.id ? getGuide(route.id) : null;
  if (route.id && !g) return null;
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(GDRAFT_KEY) || 'null');
  } catch {
    saved = null;
  }
  if (saved && saved.key === key && saved.data) ui.guideDraft = { key, data: { ...blankGuide(), ...saved.data }, dirty: true, restored: true, tab: 'edit', error: '' };
  else ui.guideDraft = { key, data: g ? toGuideForm(g) : blankGuide(), dirty: false, restored: false, tab: 'edit', error: '' };
  return ui.guideDraft;
}

export const guideEditorView = {
  title: (route) => (route.id ? L('編輯筆記', 'Edit note') : L('加食材筆記', 'New note')),
  render(route) {
    const d = guideDraftFor(route);
    if (!d) {
      return html`<div class="narrow">
        <h1 class="sr-only" id="page-title" tabindex="-1">${L('搵唔到筆記', 'Note not found')}</h1>
        ${emptyState({ title: L('搵唔到呢個筆記', 'Note not found'), action: html`<a class="btn btn-ghost" href="#/guides">${L('返去食材筆記', 'Back to notes')}</a>` })}
      </div>`;
    }
    const v = d.data;
    const isNew = !route.id;
    return html`<div class="editor guide-editor" data-key=${`ge-${d.key}`}>
      <header class="page-head">
        <button type="button" class="icon-btn back-btn" data-act="gdraft-cancel" aria-label=${L('返回', 'Back')}>${icon('back')}</button>
        <div class="page-head-text"><h1 class="page-title" id="page-title" tabindex="-1">${isNew ? L('加食材筆記', 'New note') : L('編輯筆記', 'Edit note')}</h1></div>
        <div class="page-actions"><button type="submit" form="guide-form" class="btn btn-primary">${icon('check')}<span>${L('儲存', 'Save')}</span></button></div>
      </header>
      ${d.restored ? html`<div class="notice">${icon('info')}<p>${L('已經還原你上次未儲存嘅修改。', 'We restored the changes you hadn’t saved last time.')}</p><button type="button" class="link-btn" data-act="gdraft-discard">${L('放棄修改', 'Discard changes')}</button></div>` : ''}

      <form class="editor-form" id="guide-form" data-submit="gdraft-save" novalidate>
        <div class="photo-field">
          <div class="photo-field-img">${guidePhoto({ ...v, name: v.name || '食' }, { size: 'lg' })}</div>
          <div class="photo-field-actions">
            <button type="button" class="btn btn-ghost" data-act="gdraft-photo">${icon('camera')}<span>${v.photo ? L('換相', 'Change photo') : L('加相片', 'Add photo')}</span></button>
            ${v.photo ? html`<button type="button" class="btn btn-ghost danger" data-act="gdraft-photo-remove">${icon('trash')}<span>${L('移除相片', 'Remove photo')}</span></button>` : ''}
          </div>
        </div>
        <div class=${cls('field', d.error && 'has-error')}>
          <label class="field-label" for="g-name">${L('名稱', 'Name')}</label>
          <input id="g-name" data-input="gdraft" data-field="name" value=${v.name} maxlength="40" placeholder=${L('例如：牛腩', 'e.g. Beef brisket')} autocomplete="off" required aria-invalid=${d.error ? 'true' : null} aria-describedby=${d.error ? 'g-name-err' : null}>
          ${d.error ? html`<p class="field-error" id="g-name-err">${L('要寫名稱先可以儲存。', 'Add a name before saving.')}</p>` : ''}
        </div>
        <div class="field-row">
          <div class="field">
            <label class="field-label" for="g-english">${L('英文名', 'Chinese name')}</label>
            <input id="g-english" data-input="gdraft" data-field="english" value=${v.english} maxlength="80" placeholder=${L('例如：Beef Brisket', 'e.g. 牛腩')} autocomplete="off" lang=${altLang()}>
          </div>
          <div class="field">
            <label class="field-label" for="g-group">${L('分類', 'Category')}</label>
            <span class="select-wrap"><select id="g-group" data-change="gdraft" data-field="group">
              ${GUIDE_GROUPS.map((x) => html`<option value=${x.id} selected=${v.group === x.id ? '' : null}>${x.label}</option>`)}
            </select></span>
          </div>
        </div>
        <div class="field">
          <label class="field-label" for="g-aliases">${L('又叫（其他名）', 'Also called (other names)')}</label>
          <input id="g-aliases" data-input="gdraft" data-field="aliases" value=${v.aliases} maxlength="300" placeholder=${L('例如：坑腩、爽腩', 'e.g. flank, brisket point')} autocomplete="off">
          <p class="field-help">${L('用頓號或者逗號分開。食譜材料寫呢啲名，都會自動連到呢頁。', 'Separate with commas. Recipe ingredients with these names link to this page automatically.')}</p>
        </div>
        <div class="field">
          <div class="field-label-row">
            <label class="field-label" for="g-body">${L('筆記內容', 'Note')}</label>
            <div class="seg seg-small md-tabs" role="group" aria-label=${L('編輯或預覽', 'Edit or preview')}>
              <button type="button" class=${cls('seg-btn', d.tab === 'edit' && 'on')} data-act="gdraft-tab" data-tab="edit" aria-pressed=${d.tab === 'edit' ? 'true' : 'false'}>${L('編輯', 'Edit')}</button>
              <button type="button" class=${cls('seg-btn', d.tab === 'preview' && 'on')} data-act="gdraft-tab" data-tab="preview" aria-pressed=${d.tab === 'preview' ? 'true' : 'false'}>${L('預覽', 'Preview')}</button>
            </div>
          </div>
          <div class=${cls('md-split', `show-${d.tab}`)}>
            <textarea id="g-body" class="md-source" data-input="gdraft" data-field="body" rows="18" placeholder=${L('例如：\n## 點揀\n- 揀肥瘦相間\n\n## 點煮\n**炆**：慢火 1.5 小時', 'For example:\n## How to pick\n- Look for even marbling\n\n## How to cook\n**Braise**: low heat for 1.5 hours')}>${v.body}</textarea>
            <div class="md md-preview" aria-label=${L('預覽', 'Preview')}>${v.body.trim() ? raw(renderMarkdown(v.body)) : html`<p class="muted">${L('寫咗內容就會喺度見到效果。', 'Your note will show up here as you write.')}</p>`}</div>
          </div>
          <p class="field-help">${L('「## 」開標題、「- 」開列點、「**粗體**」、「| 欄 | 欄 |」做表格。', '“## ” starts a heading, “- ” a bullet, “**bold**” for bold, and “| col | col |” makes a table.')}</p>
        </div>
        <div class="editor-bar">
          ${!isNew ? html`<button type="button" class="btn btn-ghost danger" data-act="guide-delete" data-id=${route.id}>${icon('trash')}<span>${L('刪除', 'Delete')}</span></button>` : ''}
          <span class="editor-bar-gap"></span>
          <button type="button" class="btn btn-ghost" data-act="gdraft-cancel">${L('取消', 'Cancel')}</button>
          <button type="submit" class="btn btn-primary">${icon('check')}<span>${L('儲存', 'Save')}</span></button>
        </div>
      </form>
    </div>`;
  },
  leave() {
    if (ui.guideDraft && !ui.guideDraft.dirty) ui.guideDraft = null;
    else if (ui.guideDraft) ui.guideDraft.restored = true;
  },
  inputs: {
    gdraft(value, el) {
      const d = ui.guideDraft;
      if (!d) return;
      d.data[el.dataset.field] = value;
      d.dirty = true;
      if (d.error && el.dataset.field === 'name' && value.trim()) d.error = '';
      persistGuide();
      rerender();
    },
  },
  changes: {
    gdraft(value, el) {
      const d = ui.guideDraft;
      if (!d) return;
      d.data[el.dataset.field] = value;
      d.dirty = true;
      persistGuide();
      rerender();
    },
  },
  actions: {
    'gdraft-tab'({ tab }) {
      if (!ui.guideDraft) return;
      ui.guideDraft.tab = tab === 'preview' ? 'preview' : 'edit';
      rerender();
    },
    'gdraft-photo'() {
      const d = ui.guideDraft;
      if (!d) return;
      pickPhoto((ref) => {
        if (ui.guideDraft !== d) return;
        d.data.photo = ref;
        d.data.photoCredit = null;
        d.dirty = true;
        persistGuide();
        rerender();
      });
    },
    'gdraft-photo-remove'() {
      const d = ui.guideDraft;
      if (!d) return;
      d.data.photo = null;
      d.data.photoCredit = null;
      d.dirty = true;
      persistGuide();
      rerender();
    },
    'gdraft-discard'() {
      forgetGuide();
      rerender();
      toast(L('已放棄修改', 'Changes discarded'));
    },
    async 'gdraft-cancel'(_, el, route) {
      if (ui.guideDraft?.dirty) {
        const ok = await confirmDialog({
          title: L('唔儲存就離開？', 'Leave without saving?'),
          body: L('你改咗嘅嘢會冇咗。', 'Your changes will be lost.'),
          confirmLabel: L('唔儲存', 'Don’t save'),
          cancelLabel: L('繼續編輯', 'Keep editing'),
          danger: true,
        });
        if (!ok) return;
      }
      forgetGuide();
      back(route.id ? `/guide/${route.id}` : '/guides');
    },
    'guide-delete': guideView.actions['guide-delete'],
  },
  submits: {
    async 'gdraft-save'(fd, form, route) {
      const d = ui.guideDraft;
      if (!d) return;
      if (!d.data.name.trim()) {
        d.error = 'name';
        rerender();
        requestAnimationFrame(() => document.getElementById('g-name')?.focus());
        toast(L('要寫名稱先可以儲存。', 'Add a name before saving.'));
        return;
      }
      const saved = await saveGuide({ ...d.data, id: route.id || undefined });
      if (!saved) {
        toast(L('儲存唔到，請再試一次。', 'Couldn’t save. Please try again.'));
        return;
      }
      forgetGuide();
      go(`/guide/${saved.id}`, {}, { replace: true });
      toast(route.id ? L('已儲存修改', 'Changes saved') : L(`已加入「${saved.name}」`, `Added “${saved.name}”`));
    },
  },
};
