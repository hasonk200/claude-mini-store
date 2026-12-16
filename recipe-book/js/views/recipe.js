// 食譜詳情：大相、按鈕、材料（份量同單位可以轉）、做法（時間變計時器、材料顯示份量）、貼士、出處。
import { html, cls } from '../dom.js';
import { L } from '../i18n.js';
import { icon } from '../icons.js';
import { ui, rerender, go } from '../ctx.js';
import { state, getRecipe, updateSettings, markCooked, addRecipeToShopping, photoInfo, today, tomorrow } from '../store.js';
import { categoryLabel, recipeToText } from '../lib/recipe.js';
import { parseIngredients, scaleItem, convertItem, formatAmount, formatItemLine, ingredientItems, isLatinText } from '../lib/ingredients.js';
import { segmentStep } from '../lib/steps.js';
import { guideForName } from '../lib/guides.js';
import { relativeDay } from '../lib/dates.js';
import { encodeRecipe } from '../lib/share.js';
import { startTimer, timerFor } from '../timers.js';
import { photo, metaRow, favButton, emptyState } from './parts.js';
import { toast, shareOrCopy, copyText, buzz } from '../ui.js';

export const UNIT_MODES = [
  { id: 'original', get label() { return L('原本', 'As written'); } },
  { id: 'metric', get label() { return L('克', 'Grams'); } },
  { id: 'imperial', get label() { return L('磅', 'Pounds'); } },
  { id: 'hk', get label() { return L('斤兩', 'Catty'); } },
];

export const servingsOf = (r) => ui.servings[r.id] || r.servings;

/** 按人數同單位轉好嘅材料（保留分組標題）。 */
export function scaledIngredients(r, servings = servingsOf(r)) {
  const factor = r.servings ? servings / r.servings : 1;
  return parseIngredients(r.ingredients).map((x) => (x.type === 'item' ? convertItem(scaleItem(x, factor), state.settings.units) : x));
}

/** 計時器標籤：時間前面嗰句（「蓋好燜」「Cover and simmer」）＋時間。 */
export function timerLabel(stepText, seg) {
  const before = stepText.slice(0, seg.index).split(/[，。、；！？,.;!?\n]/u).pop().trim();
  const clause = isLatinText(before)
    ? before.replace(/\s+(for|about|another|around)$/i, '').split(/\s+/).slice(-4).join(' ')
    : [...before].slice(-8).join('');
  return `${clause ? `${clause} ` : ''}${seg.text}`.trim();
}

// 材料名後面跟住呢啲字（薑「片」、蔥「絲」）係同一個詞，份量要放喺成個詞後面。
const CUT_SUFFIX = /^[片絲粒碎蓉末段塊條頭汁粉丁]/u;
const squash = (v) => String(v).replace(/\s+/g, '');

/** 一步嘅內容：時間變成計時按鈕，提到嘅材料顯示份量（原文已經寫咗份量、或者「少許」就唔重複）。 */
export function stepContent(r, text, items, { big = false } = {}) {
  const segs = segmentStep(text, items).map((x) => ({ ...x }));
  const out = [];
  for (let i = 0; i < segs.length; i++) {
    const seg = segs[i];
    if (seg.kind === 'time') {
      const label = timerLabel(text, seg);
      const t = timerFor(r.id, label);
      const running = t && t.state !== 'done';
      out.push(html`<button type="button" class=${cls('time-chip', running && 'running', big && 'big')} data-act="timer" data-seconds=${seg.duration.seconds} data-label=${label} data-id=${r.id} aria-label=${running ? L(`${label}：計緊`, `${label}: running`) : L(`開始計時 ${seg.text}`, `Start a ${seg.text} timer`)}>${icon('timer')}<span>${seg.text}</span>${running ? html`<span class="time-chip-state">${L('計緊', 'running')}</span>` : ''}</button>`);
    } else if (seg.kind === 'ing') {
      let word = seg.text;
      const next = segs[i + 1];
      const suffix = next?.kind === 'text' ? next.text.match(CUT_SUFFIX) : null;
      if (suffix) {
        word += suffix[0];
        next.text = next.text.slice(suffix[0].length);
      }
      const amount = seg.item.qty != null ? formatAmount(seg.item) : '';
      const prev = segs[i - 1];
      const dup = amount && prev?.kind === 'text' && squash(prev.text).endsWith(squash(amount));
      out.push(html`<span class="ing-ref">${word}${amount && !dup ? html`<span class="ing-ref-amt">${amount}</span>` : ''}</span>`);
    } else if (seg.text) {
      out.push(seg.text);
    }
  }
  return out;
}

function ingredientList(r, items) {
  return html`<ul class="ing-list">
    ${items.map((it, i) => {
      if (it.type === 'group') return html`<li class="ing-group" data-key=${`g${i}`}>${it.name}</li>`;
      const g = guideForName(it.name, state.guides);
      return html`<li class="ing" data-key=${`i${i}`}>
        <span class="ing-name">${it.name}${g
          ? html`<a class="guide-link" href=${`#/guide/${g.id}`} title=${L(`食材筆記：${g.name}`, `Notes: ${g.name}`)}>${icon('note')}<span class="sr-only">${L(`食材筆記：${g.name}`, `Notes: ${g.name}`)}</span></a>${g.english && g.english !== it.name ? html`<span class="ing-en" lang=${isLatinText(g.english) ? 'en' : 'zh-Hant-HK'}>${g.english}</span>` : ''}`
          : ''}</span>
        <span class="leader" aria-hidden="true"></span>
        <span class="ing-amt">${formatAmount(it)}</span>
        ${it.note ? html`<span class="ing-note">${it.note}</span>` : ''}
      </li>`;
    })}
  </ul>`;
}

function credit(r) {
  const info = photoInfo(r);
  if (!info) return '';
  if (info.own || !info.source) return html`<p class="photo-credit">${L(info.credit, info.own ? 'Photo: our own' : info.credit.replace(/^相片：/, 'Photo: ').replace('／', ' / '))}</p>`;
  return L(
    html`<p class="photo-credit">相片：<a href=${info.source} target="_blank" rel="noopener">${info.author}</a>／<a href=${info.licenseUrl} target="_blank" rel="noopener">${info.license}</a>（已裁切）</p>`,
    html`<p class="photo-credit">Photo: <a href=${info.source} target="_blank" rel="noopener">${info.author}</a> / <a href=${info.licenseUrl} target="_blank" rel="noopener">${info.license}</a> (cropped)</p>`,
  );
}

export default {
  title: (route) => getRecipe(route.id)?.title || L('食譜', 'Recipe'),
  render(route) {
    const r = getRecipe(route.id);
    if (!r) {
      return html`<div class="narrow">${emptyState({
        title: L('搵唔到呢個食譜', 'Recipe not found'),
        body: L('可能已經刪咗，或者連結唔完整。', 'It may have been deleted, or the link is incomplete.'),
        action: html`<a class="btn btn-ghost" href="#/recipes">${L('返去食譜', 'Back to recipes')}</a>`,
      })}</div>`;
    }
    const servings = servingsOf(r);
    const items = scaledIngredients(r, servings);
    const plainItems = items.filter((x) => x.type === 'item');
    const cooked = r.cooked || [];
    const last = cooked[cooked.length - 1];
    const cookedToday = last === today();

    return html`<article class="recipe" data-key=${`recipe-${r.id}`}>
      <div class="recipe-hero">
        <div class="hero-photo">
          ${photo(r, { size: 'lg', eager: true, alt: r.title })}
          <div class="hero-bar">
            <button type="button" class="icon-btn on-photo" data-act="back" data-fallback="/recipes" aria-label=${L('返回', 'Back')}>${icon('back')}</button>
            <span class="hero-bar-gap"></span>
            ${favButton(r, { variant: 'icon' })}
            <button type="button" class="icon-btn on-photo" data-act="recipe-more" data-id=${r.id} aria-label=${L('更多', 'More')}>${icon('more')}</button>
          </div>
        </div>
        <div class="hero-info">
          <p class="eyebrow-cat"><a href=${`#/recipes?cat=${r.category}`}>${categoryLabel(r.category)}</a></p>
          <h1 class="recipe-title" id="page-title" tabindex="-1">${r.title}</h1>
          ${r.zhTitle && r.zhTitle !== r.title ? html`<p class="recipe-zh" lang="zh-Hant-HK">${r.zhTitle}</p>` : ''}
          ${r.summary ? html`<p class="recipe-summary">${r.summary}</p>` : ''}
          ${metaRow(r, { difficulty: true, servings })}
          ${r.tags.length ? html`<ul class="tags">${r.tags.map((t) => html`<li><a href=${`#/recipes?q=${encodeURIComponent(t)}`}>#${t}</a></li>`)}</ul>` : ''}
          <div class="recipe-actions">
            <a class="btn btn-primary btn-lg" href=${`#/cook/${r.id}`}>${icon('pot')}<span>${L('開始煮', 'Start cooking')}</span></a>
            ${favButton(r)}
            <button type="button" class="btn btn-ghost" data-act="plan-sheet" data-id=${r.id}>${icon('calendar')}<span>${L('加入餐單', 'Add to plan')}</span></button>
            <button type="button" class="btn btn-ghost" data-act="to-shopping" data-id=${r.id}>${icon('basket')}<span>${L('加入買餸', 'Add to shopping')}</span></button>
            <button type="button" class="btn btn-ghost" data-act="share" data-id=${r.id}>${icon('share')}<span>${L('分享', 'Share')}</span></button>
            <button type="button" class="btn btn-ghost desktop-only" data-act="recipe-more" data-id=${r.id}>${icon('more')}<span>${L('更多', 'More')}</span></button>
          </div>
          <p class="cooked-line">
            ${cooked.length
              ? html`<span>${L(`煮過 ${cooked.length} 次・上次：${relativeDay(last, today())}`, `Cooked ${cooked.length} time${cooked.length === 1 ? '' : 's'} · last: ${relativeDay(last, today())}`)}</span>`
              : html`<span>${L('未煮過', 'Not cooked yet')}</span>`}
            ${cookedToday
              ? html`<span class="cooked-today">${icon('check')}${L('今日煮咗', 'Cooked today')}</span>`
              : html`<button type="button" class="link-btn" data-act="cooked" data-id=${r.id}>${L('今日煮咗', 'I cooked this today')}</button>`}
          </p>
          ${credit(r)}
        </div>
      </div>

      <div class="recipe-body">
        <section class="ingredients" aria-labelledby="ing-title">
          <div class="block-head">
            <h2 class="block-title" id="ing-title">${L('材料', 'Ingredients')}</h2>
            <div class="stepper" role="group" aria-label=${L('人數', 'Servings')}>
              <button type="button" class="stepper-btn" data-act="servings" data-id=${r.id} data-d="-1" aria-label=${L('少一人', 'One fewer')} disabled=${servings <= 1 ? '' : null}>${icon('minus')}</button>
              <output class="stepper-value" aria-live="polite">${L(`${servings} 人份`, `Serves ${servings}`)}</output>
              <button type="button" class="stepper-btn" data-act="servings" data-id=${r.id} data-d="1" aria-label=${L('多一人', 'One more')} disabled=${servings >= 50 ? '' : null}>${icon('plus')}</button>
            </div>
          </div>
          <div class="seg seg-small units" role="group" aria-label=${L('重量單位', 'Weight units')}>
            ${UNIT_MODES.map((u) => html`<button type="button" class=${cls('seg-btn', state.settings.units === u.id && 'on')} data-act="units" data-units=${u.id} aria-pressed=${state.settings.units === u.id ? 'true' : 'false'}>${u.label}</button>`)}
          </div>
          ${servings !== r.servings ? html`<p class="scaled-note">${L(`份量已按 ${servings} 人份計（原本 ${r.servings} 人份）。`, `Amounts scaled for ${servings} (originally ${r.servings}). `)}<button type="button" class="link-btn" data-act="servings-reset" data-id=${r.id}>${L('還原', 'Reset')}</button></p>` : ''}
          ${items.length ? ingredientList(r, items) : html`<p class="muted">${L('未寫材料。', 'No ingredients yet.')}</p>`}
        </section>

        <section class="steps" aria-labelledby="steps-title">
          <h2 class="block-title" id="steps-title">${L('做法', 'Method')}</h2>
          ${r.steps.length
            ? html`<ol class="step-list">
                ${r.steps.map((s, i) => html`<li class="step" data-key=${`s${i}`}><span class="step-no" aria-hidden="true">${i + 1}</span><p class="step-text">${stepContent(r, s, plainItems)}</p></li>`)}
              </ol>`
            : html`<p class="muted">${L('未寫做法。', 'No steps yet.')}</p>`}
          ${r.tips ? html`<aside class="tips" aria-labelledby="tips-title"><h3 class="tips-title" id="tips-title">${L('小貼士', 'Tips')}</h3><p>${r.tips}</p></aside>` : ''}
          ${r.notes ? html`<aside class="tips notes"><h3 class="tips-title">${L('我的筆記', 'My notes')}</h3><p>${r.notes}</p></aside>` : ''}
          ${r.source ? html`<p class="source">${L(`來源：${r.source}`, `Source: ${r.source}`)}</p>` : ''}
        </section>
      </div>
    </article>`;
  },
  actions: {
    servings({ id, d }) {
      const r = getRecipe(id);
      if (!r) return;
      ui.servings[id] = Math.min(50, Math.max(1, servingsOf(r) + Number(d)));
      buzz(6);
      rerender();
    },
    'servings-reset'({ id }) {
      delete ui.servings[id];
      rerender();
    },
    units({ units }) {
      updateSettings({ units });
    },
    async cooked({ id }) {
      const r = await markCooked(id);
      if (r) toast(L(`已記低今日煮咗「${r.title}」`, `Noted: you cooked “${r.title}” today`));
    },
    timer({ seconds, label, id }) {
      const r = getRecipe(id);
      startTimer({ seconds: Number(seconds), label, recipeId: id, recipeTitle: r?.title || '' });
    },
    'plan-sheet'({ id }) {
      const r = getRecipe(id);
      if (!r) return;
      // 晚上 8 點之後，預設排聽日晚餐。
      ui.sheet = { kind: 'add-plan', recipeId: id, date: new Date().getHours() >= 20 ? tomorrow() : today(), meal: 'dinner', servings: servingsOf(r) };
      rerender();
    },
    async 'to-shopping'({ id }) {
      const r = getRecipe(id);
      if (!r) return;
      const { added, skipped } = await addRecipeToShopping(r, servingsOf(r));
      toast(
        added.length
          ? L(
              `已加入買餸清單：${added.length} 樣${skipped.length ? `（${skipped.join('、')} 係常備材料，冇加）` : ''}`,
              `Added ${added.length} item${added.length === 1 ? '' : 's'} to the shopping list${skipped.length ? ` (skipped pantry items: ${skipped.join(', ')})` : ''}`,
            )
          : skipped.length
            ? L(`全部都係常備材料（${skipped.join('、')}），冇加入清單。可以喺設定改。`, `Everything is a pantry item (${skipped.join(', ')}), so nothing was added. You can change this in Settings.`)
            : L('呢個食譜冇材料可以加。', 'This recipe has no ingredients to add.'),
        { action: added.length ? { label: L('睇清單', 'View list'), run: () => go('/shopping') } : null },
      );
    },
    async share({ id }) {
      const r = getRecipe(id);
      if (!r) return;
      const payload = await encodeRecipe(r);
      const url = `${location.origin}${location.pathname}#/share/${payload}`;
      const res = await shareOrCopy({
        title: r.title,
        text: L(`${r.title}${r.summary ? `：${r.summary}` : ''}\n用「煮意」打開就可以加入你嘅食譜：`, `${r.title}${r.summary ? `: ${r.summary}` : ''}\nOpen in 煮意 to add it to your recipes:`),
        url,
      });
      if (res === 'copied') toast(L('已複製分享連結，可以貼去 WhatsApp。', 'Share link copied. Paste it into any chat.'));
      else if (res === 'failed') toast(L('複製唔到連結，請長按網址列自己複製。', 'Couldn’t copy the link. Long-press the address bar to copy it.'));
    },
    'recipe-more'({ id }) {
      ui.sheet = { kind: 'recipe-more', recipeId: id };
      rerender();
    },
    async 'copy-text'({ id }) {
      const r = getRecipe(id);
      if (!r) return;
      const items = scaledIngredients(r).filter((x) => x.type === 'item').map(formatItemLine);
      const ok = await copyText(recipeToText(r, { items, servings: servingsOf(r) }));
      ui.sheet = null;
      rerender();
      toast(ok ? L('已複製食譜文字', 'Recipe text copied') : L('複製唔到，請再試一次。', 'Couldn’t copy. Please try again.'));
    },
  },
};

export { ingredientItems };
