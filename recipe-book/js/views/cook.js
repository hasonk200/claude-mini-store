// 煮食模式：成個畫面得一步，大字；左右掃或者撳掣轉步；材料可以逐樣剔；螢幕唔會自己熄。
import { html, cls } from '../dom.js';
import { L } from '../i18n.js';
import { icon } from '../icons.js';
import { ui, rerender, go, back } from '../ctx.js';
import { state, getRecipe, markCooked, updatePlan, updateSettings, planFor, today } from '../store.js';
import { formatAmount } from '../lib/ingredients.js';
import { clip } from '../lib/text.js';
import { servingsOf, scaledIngredients, stepContent } from './recipe.js';
import { photo, emptyState } from './parts.js';
import { announce, buzz, toast } from '../ui.js';
import { startTimer } from '../timers.js';

/** 0 = 準備材料，1…n = 步驟，n+1 = 煮好。 */
const stepOf = (route, r) => {
  const n = Number.parseInt(route.query.step, 10);
  const max = r.steps.length + 1;
  if (!Number.isFinite(n)) return parseIngCount(r) ? 0 : 1;
  return Math.min(max, Math.max(0, n));
};

const parseIngCount = (r) => scaledIngredients(r).filter((x) => x.type === 'item').length;

const tickedOf = (id) => new Set(ui.cook.ticked[id] || []);

function checklist(r, items, { big = false } = {}) {
  const ticked = tickedOf(r.id);
  return html`<ul class=${cls('cook-checklist', big && 'big')}>
    ${items.map((it, i) => {
      if (it.type === 'group') return html`<li class="ing-group" data-key=${`cg${i}`}>${it.name}</li>`;
      const on = ticked.has(i);
      return html`<li data-key=${`ci${i}`}>
        <button type="button" class=${cls('tick-row', on && 'on')} data-act="cook-tick" data-id=${r.id} data-i=${i} aria-pressed=${on ? 'true' : 'false'}>
          <span class="tick-box" aria-hidden="true">${icon('check')}</span>
          <span class="tick-name">${it.name}</span>
          <span class="tick-amt">${formatAmount(it)}</span>
        </button>
      </li>`;
    })}
  </ul>`;
}

// ---------- 螢幕長開 ----------

let wakeLock = null;
let wantWake = false;

async function requestWake() {
  if (!wantWake || !('wakeLock' in navigator) || document.hidden) return;
  try {
    wakeLock = await navigator.wakeLock.request('screen');
    wakeLock.addEventListener('release', () => {
      wakeLock = null;
    });
  } catch {
    wakeLock = null;
  }
}

function releaseWake() {
  wantWake = false;
  wakeLock?.release().catch(() => {});
  wakeLock = null;
}

const onVisible = () => {
  if (!document.hidden && wantWake && !wakeLock) requestWake();
};

// ---------- 掃屏 ----------

let touch = null;
const onTouchStart = (e) => {
  const t = e.touches[0];
  touch = e.target.closest('.cook-stage') && e.touches.length === 1 ? { x: t.clientX, y: t.clientY, at: Date.now() } : null;
};
const onTouchEnd = (e) => {
  if (!touch) return;
  const t = e.changedTouches[0];
  const dx = t.clientX - touch.x;
  const dy = t.clientY - touch.y;
  const quick = Date.now() - touch.at < 800;
  touch = null;
  if (!quick || Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
  move(dx < 0 ? 1 : -1);
};

function move(delta) {
  const route = ui.route;
  if (route.name !== 'cook') return;
  const r = getRecipe(route.id);
  if (!r) return;
  const step = stepOf(route, r);
  const next = step + delta;
  if (next < 0 || next > r.steps.length) return; // 完成要撳「煮好喇」
  goStep(r, next);
}

function goStep(r, step) {
  go(`/cook/${r.id}`, { step }, { replace: true });
  buzz(6);
  if (step >= 1 && step <= r.steps.length) announce(L(`第 ${step} 步，共 ${r.steps.length} 步：${r.steps[step - 1]}`, `Step ${step} of ${r.steps.length}: ${r.steps[step - 1]}`));
  else if (step === 0) announce(L('準備材料', 'Get your ingredients ready'));
}

async function finish(r) {
  await markCooked(r.id);
  const entry = planFor(today()).find((e) => e.recipeId === r.id && !e.done);
  if (entry) await updatePlan(entry.id, { done: true });
  go(`/cook/${r.id}`, { step: r.steps.length + 1 }, { replace: true });
  announce(L('煮好喇！已經記低今日煮咗。', 'All done! Marked as cooked today.'));
}

export default {
  layout: 'full',
  title: (route) => {
    const r = getRecipe(route.id);
    return r ? L(`煮緊：${r.title}`, `Cooking: ${r.title}`) : L('煮食模式', 'Cook mode');
  },
  enter() {
    wantWake = Boolean(state.settings.keepAwake);
    requestWake();
    document.addEventListener('visibilitychange', onVisible);
    document.addEventListener('touchstart', onTouchStart, { passive: true });
    document.addEventListener('touchend', onTouchEnd, { passive: true });
  },
  leave() {
    releaseWake();
    document.removeEventListener('visibilitychange', onVisible);
    document.removeEventListener('touchstart', onTouchStart);
    document.removeEventListener('touchend', onTouchEnd);
    ui.cook.panel = false;
  },
  keydown(e) {
    if (e.target.closest('input, textarea, select, [contenteditable]')) return false;
    if (['ArrowRight', 'PageDown'].includes(e.key) || (e.key === ' ' && !e.target.closest('button, a'))) {
      move(1);
      return true;
    }
    if (['ArrowLeft', 'PageUp'].includes(e.key)) {
      move(-1);
      return true;
    }
    return false;
  },
  render(route) {
    const r = getRecipe(route.id);
    if (!r) {
      return html`<div class="cook cook-missing">${emptyState({
        title: L('搵唔到呢個食譜', 'Recipe not found'),
        action: html`<a class="btn btn-ghost" href="#/recipes">${L('返去食譜', 'Back to recipes')}</a>`,
      })}</div>`;
    }
    const n = r.steps.length;
    const step = stepOf(route, r);
    const servings = servingsOf(r);
    const items = scaledIngredients(r, servings);
    const plainItems = items.filter((x) => x.type === 'item');
    const ticked = tickedOf(r.id);
    const tickCount = plainItems.length ? items.filter((x, i) => x.type === 'item' && ticked.has(i)).length : 0;
    const done = step > n;
    const pct = done ? 100 : n ? Math.round((step / n) * 100) : 0;
    const counter = done ? L('煮好喇', 'Done') : step === 0 ? L('準備材料', 'Prep') : L(`第 ${step} 步／共 ${n} 步`, `Step ${step} of ${n}`);
    const panelOpen = ui.cook.panel;

    let stage;
    if (done) {
      stage = html`<div class="cook-done">
        <div class="cook-done-photo">${photo(r, { size: 'lg', alt: r.title })}</div>
        <p class="cook-done-badge">${icon('done')}</p>
        <h1 class="cook-done-title" id="page-title" tabindex="-1">${L('煮好喇！', 'All done!')}</h1>
        <p class="cook-done-text">${L(`已經記低今日煮咗「${r.title}」。慢慢食！`, `Marked “${r.title}” as cooked today. Enjoy your meal!`)}</p>
        <div class="cook-done-actions">
          <a class="btn btn-primary btn-lg" href=${`#/recipe/${r.id}`}>${L('返去食譜', 'Back to recipe')}</a>
          <a class="btn btn-ghost btn-lg" href="#/">${L('返今日', 'Go to Today')}</a>
        </div>
      </div>`;
    } else if (step === 0) {
      stage = html`<div class="cook-prep">
        <p class="cook-kicker">${L(`${servings} 人份・一樣樣攞出嚟，剔低`, `Serves ${servings} · set each one out and tick it off`)}</p>
        <h1 class="cook-step-title" id="page-title" tabindex="-1">${L('準備材料', 'Get ready')}</h1>
        ${plainItems.length ? checklist(r, items, { big: true }) : html`<p class="muted">${L('呢個食譜冇寫材料，直接開始啦。', 'No ingredients listed. Let’s just start.')}</p>`}
      </div>`;
    } else {
      const text = r.steps[step - 1];
      const nextText = r.steps[step];
      stage = html`<div class="cook-step">
        <p class="cook-kicker" aria-hidden="true">${L(`第 ${step} 步`, `Step ${step}`)}</p>
        <h1 class="sr-only" id="page-title" tabindex="-1">${L(`第 ${step} 步，共 ${n} 步`, `Step ${step} of ${n}`)}</h1>
        <p class="cook-text">${stepContent(r, text, plainItems, { big: true })}</p>
        ${nextText
          ? html`<p class="cook-next"><span>${L('下一步', 'Next')}</span>${clip(nextText, 46)}${[...nextText].length > 46 ? '…' : ''}</p>`
          : html`<p class="cook-next"><span>${L('最後一步', 'Last step')}</span>${L('完成之後撳「煮好喇」', 'Tap “Done” when you finish')}</p>`}
      </div>`;
    }

    return html`<div class=${cls('cook', step === 0 && 'at-prep', done && 'at-done', panelOpen && 'panel-open')} data-key=${`cook-${r.id}`}>
      <header class="cook-head">
        <button type="button" class="icon-btn" data-act="cook-exit" data-id=${r.id} aria-label=${L('離開煮食模式', 'Leave cook mode')}>${icon('close')}</button>
        <div class="cook-head-text">
          <p class="cook-recipe">${r.title}</p>
          <p class="cook-count">${counter}</p>
        </div>
        ${'wakeLock' in navigator
          ? html`<button type="button" class=${cls('icon-btn', 'wake-btn', state.settings.keepAwake && 'on')} data-act="cook-wake" aria-pressed=${state.settings.keepAwake ? 'true' : 'false'} aria-label=${L('螢幕長開', 'Keep screen on')} title=${state.settings.keepAwake ? L('螢幕長開：開咗', 'Keep screen on: on') : L('螢幕長開：熄咗', 'Keep screen on: off')}>${icon('wake')}</button>`
          : ''}
        ${!done && step > 0 && plainItems.length
          ? html`<button type="button" class=${cls('btn', 'btn-soft', 'cook-panel-btn', panelOpen && 'on')} data-act="cook-panel" aria-expanded=${panelOpen ? 'true' : 'false'} aria-controls="cook-panel">${icon('checklist')}<span>${L('材料', 'Ingredients')}</span>${tickCount ? html`<span class="badge">${tickCount}/${plainItems.length}</span>` : ''}</button>`
          : ''}
      </header>
      <div class="cook-progress" role="progressbar" aria-label=${L('進度', 'Progress')} aria-valuemin="0" aria-valuemax="100" aria-valuenow=${pct}><span style=${`width:${pct}%`}></span></div>

      <div class="cook-body">
        <section class="cook-stage" aria-live="polite">${stage}</section>
        ${!done && plainItems.length
          ? html`<aside class=${cls('cook-panel', panelOpen && 'open')} id="cook-panel" aria-label=${L('材料', 'Ingredients')}>
              <div class="cook-panel-head">
                <h2 class="cook-panel-title">${L('材料', 'Ingredients')}<span class="muted">${L(`${servings} 人份`, `serves ${servings}`)}</span></h2>
                <button type="button" class="icon-btn cook-panel-close" data-act="cook-panel" aria-label=${L('收起材料', 'Hide ingredients')}>${icon('close')}</button>
              </div>
              ${checklist(r, items)}
            </aside>`
          : ''}
      </div>

      ${done
        ? ''
        : html`<nav class="cook-nav" aria-label=${L('轉步', 'Steps')}>
            <button type="button" class="btn btn-ghost btn-lg" data-act="cook-step" data-id=${r.id} data-to=${step - 1} disabled=${step <= 0 ? '' : null}>${icon('back')}<span>${L('上一步', 'Back')}</span></button>
            ${step >= n
              ? html`<button type="button" class="btn btn-red btn-lg" data-act="cook-finish" data-id=${r.id}>${icon('check')}<span>${L('煮好喇', 'Done')}</span></button>`
              : html`<button type="button" class="btn btn-primary btn-lg" data-act="cook-step" data-id=${r.id} data-to=${step + 1}><span>${step === 0 ? L('開始第一步', 'Start step 1') : L('下一步', 'Next')}</span>${icon('next')}</button>`}
          </nav>`}
    </div>`;
  },
  actions: {
    // 步驟入面嘅「⏱ 10 分鐘」：撳一下開始計時（同食譜頁一樣）。
    timer({ seconds, label, id }) {
      const r = getRecipe(id);
      startTimer({ seconds: Number(seconds), label, recipeId: id, recipeTitle: r?.title || '' });
    },
    'cook-step'({ id, to }) {
      const r = getRecipe(id);
      if (r) goStep(r, Number(to));
    },
    async 'cook-finish'({ id }) {
      const r = getRecipe(id);
      if (r) await finish(r);
    },
    'cook-tick'({ id, i }) {
      const set = tickedOf(id);
      const k = Number(i);
      if (set.has(k)) set.delete(k);
      else set.add(k);
      ui.cook.ticked[id] = [...set];
      buzz(6);
      rerender();
    },
    'cook-panel'() {
      ui.cook.panel = !ui.cook.panel;
      rerender();
    },
    'cook-wake'() {
      const on = !state.settings.keepAwake;
      updateSettings({ keepAwake: on });
      if (on) {
        wantWake = true;
        requestWake();
        toast(L('螢幕會保持開啟，煮完自動還原。', 'The screen will stay on while you cook.'));
      } else {
        releaseWake();
        toast(L('已關閉螢幕長開。', 'Keep screen on is off.'));
      }
    },
    'cook-exit'({ id }) {
      back(`/recipe/${id}`);
    },
  },
};
