// 「煮意」主程式：開 App、轉頁、畫畫面、處理按鈕。
// 畫面全部由 views/*.js 嘅 render() 砌出嚟，再用 morph() 只改有變嘅地方。
import { html, morph, cls } from './dom.js';
import { icon } from './icons.js';
import { ui, setRenderer, go, back, trackHistory } from './ctx.js';
import { parseHash, TABS, tabOf } from './router.js';
import { state, init, subscribe, toggleFavorite, getRecipe } from './store.js';
import { initTimers, configureTimers, onTimersChange } from './timers.js';
import { toast, openSheetDialog, closeSheetDialog, buzz, announce } from './ui.js';
import todayView from './views/today.js';
import libraryView from './views/library.js';
import recipeView from './views/recipe.js';
import cookView from './views/cook.js';
import editorView from './views/editor.js';
import planView from './views/plan.js';
import shoppingView from './views/shopping.js';
import guidesView, { guideView, guideEditorView } from './views/guides.js';
import settingsView from './views/settings.js';
import shareView from './views/share.js';
import { renderSheet, sheetActions, sheetInputs, sheetSubmits } from './views/sheets.js';
import { emptyState } from './views/parts.js';

const notFound = {
  title: () => '搵唔到呢頁',
  render: () => html`<div class="narrow">
    <h1 class="sr-only" id="page-title" tabindex="-1">搵唔到呢頁</h1>
    ${emptyState({ title: '搵唔到呢頁', body: '條連結可能唔完整，或者呢頁已經搬咗。', action: html`<a class="btn btn-primary" href="#/">返今日</a>` })}
  </div>`,
};

const VIEWS = {
  today: todayView,
  library: libraryView,
  recipe: recipeView,
  cook: cookView,
  editor: editorView,
  plan: planView,
  shopping: shoppingView,
  guides: guidesView,
  guide: guideView,
  guideEditor: guideEditorView,
  settings: settingsView,
  share: shareView,
  notFound,
};
const viewOf = (route) => VIEWS[route.name] || notFound;

const navEl = document.getElementById('nav');
const mainEl = document.getElementById('main');
const sheetEl = document.getElementById('sheet');
const sheetBody = document.getElementById('sheet-body');

// ---------- 導航 ----------

function navMarkup(route) {
  const active = tabOf(route);
  const toBuy = state.shopping.filter((x) => !x.checked).length;
  return html`<a class="brand" href="#/">
      <span class="brand-mark" aria-hidden="true">煮</span>
      <span class="brand-name">煮意</span>
    </a>
    <ul class="tabs">
      ${TABS.map((t) => {
        const on = t.id === active;
        const badge = t.id === 'shopping' ? toBuy : 0;
        return html`<li><a class=${cls('tab', on && 'on')} href=${`#${t.path}`} aria-current=${on ? 'page' : null}>
          ${icon(t.icon)}<span class="tab-label">${t.label}</span>${badge
            ? html`<span class="tab-badge" aria-hidden="true">${badge > 99 ? '99+' : badge}</span><span class="sr-only">（${badge} 樣未買）</span>`
            : ''}
        </a></li>`;
      })}
    </ul>
    <div class="nav-foot">
      <a class="btn btn-red nav-new" href="#/new">${icon('plus')}<span>加新食譜</span></a>
      <a class=${cls('tab', 'tab-settings', active === 'settings' && 'on')} href="#/settings" aria-current=${active === 'settings' ? 'page' : null}>${icon('sliders')}<span class="tab-label">設定</span></a>
    </div>`;
}

const loadingMarkup = () => html`<div class="loading" aria-busy="true">
  <span class="sr-only">載入緊…</span>
  <div class="skel skel-title"></div><div class="skel skel-photo"></div><div class="skel skel-line"></div><div class="skel skel-line short"></div>
</div>`;

// ---------- 畫畫面（同一格合併成一次） ----------

let queued = false;
const afterRender = [];

function scheduleRender() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(flush);
}
setRenderer(scheduleRender);

function flush() {
  queued = false;
  const route = ui.route;
  const view = viewOf(route);
  document.body.classList.toggle('is-full', view.layout === 'full');
  morph(navEl, navMarkup(route));
  morph(mainEl, ui.loading ? loadingMarkup() : view.render(route));
  const sheet = !ui.loading && ui.sheet ? renderSheet(ui.sheet) : null;
  if (sheet) {
    sheetEl.dataset.kind = ui.sheet.kind;
    morph(sheetBody, sheet);
    openSheetDialog();
  } else {
    ui.sheet = null;
    closeSheetDialog();
  }
  const t = ui.loading ? '' : view.title(route);
  document.title = t && t !== '今日' ? `${t} · 煮意` : '煮意';
  for (const fn of afterRender.splice(0)) fn();
}

// ---------- 轉頁 ----------

if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
const scrolls = new Map();
let currentIdx = 0;
let current = { view: null, key: '' };

window.addEventListener('scroll', () => scrolls.set(currentIdx, window.scrollY), { passive: true });

function enterRoute(route) {
  const view = viewOf(route);
  const key = `${route.name}:${route.id || ''}`;
  if (current.key === key) return;
  try {
    current.view?.leave?.();
  } catch (err) {
    console.error(err);
  }
  current = { view, key };
  try {
    view.enter?.(route);
  } catch (err) {
    console.error(err);
  }
}

function onRoute() {
  const isNewEntry = !(history.state && typeof history.state.idx === 'number');
  trackHistory();
  currentIdx = history.state?.idx ?? 0;
  const prev = ui.route;
  const route = parseHash(location.hash);
  ui.route = route;
  const samePage = prev.path === route.path;
  if (!samePage) ui.sheet = null;
  enterRoute(route);
  scheduleRender();
  if (samePage) return;
  afterRender.push(() => {
    const saved = isNewEntry ? null : scrolls.get(currentIdx);
    window.scrollTo(0, saved ?? 0);
    const h = document.getElementById('page-title');
    (h || mainEl).focus({ preventScroll: true });
  });
}
window.addEventListener('hashchange', onRoute);

// ---------- 按鈕、輸入 ----------

const GLOBAL = {
  actions: {
    async fav({ id }) {
      const r = await toggleFavorite(id);
      if (!r) return;
      buzz(8);
      announce(r.favorite ? `已將「${r.title}」加入最愛` : `已將「${r.title}」移出最愛`);
    },
    back({ fallback }) {
      back(fallback || '/');
    },
  },
  inputs: {},
  changes: {},
  submits: {},
};
const SHEET = { actions: sheetActions, inputs: sheetInputs, changes: {}, submits: sheetSubmits };

function handlerFor(kind, name, el) {
  if (!name) return null;
  const view = viewOf(ui.route);
  const inSheet = Boolean(el.closest('#sheet'));
  return (inSheet && SHEET[kind][name]) || view[kind]?.[name] || SHEET[kind][name] || GLOBAL[kind][name] || null;
}

async function run(fn, ...args) {
  try {
    await fn(...args);
  } catch (err) {
    console.error(err);
    toast('出咗啲問題，請再試一次。');
  }
}

document.addEventListener('click', (e) => {
  if (e.target.closest('.skip-link')) {
    e.preventDefault();
    mainEl.focus();
    return;
  }
  const el = e.target.closest('[data-act]');
  if (!el || el.closest('#timers')) return;
  if (el.disabled || el.getAttribute('aria-disabled') === 'true') return;
  const fn = handlerFor('actions', el.dataset.act, el);
  if (!fn) return;
  e.preventDefault();
  run(fn, { ...el.dataset }, el, ui.route, e);
});

document.addEventListener('input', (e) => {
  const el = e.target.closest('[data-input]');
  if (!el) return;
  const fn = handlerFor('inputs', el.dataset.input, el);
  if (fn) run(fn, el.type === 'checkbox' ? el.checked : el.value, el, ui.route, e);
});

document.addEventListener('change', (e) => {
  const el = e.target.closest('[data-change]');
  if (!el) return;
  const fn = handlerFor('changes', el.dataset.change, el);
  if (fn) run(fn, el.type === 'checkbox' ? el.checked : el.value, el, ui.route, e);
});

document.addEventListener('submit', (e) => {
  const form = e.target.closest('form[data-submit]');
  if (!form) return;
  e.preventDefault();
  const fn = handlerFor('submits', form.dataset.submit, form);
  if (fn) run(fn, new FormData(form), form, ui.route, e);
});

document.addEventListener('keydown', (e) => {
  if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
  if (document.querySelector('dialog[open]')) return;
  const typing = e.target.closest('input, textarea, select, [contenteditable]');
  if (e.key === '/' && !typing) {
    const search = mainEl.querySelector('.search input');
    if (search) {
      e.preventDefault();
      search.focus();
      return;
    }
  }
  const view = viewOf(ui.route);
  if (view.keydown?.(e, ui.route)) e.preventDefault();
});

// 面板：撳背景或者 Esc 關閉
sheetEl.addEventListener('close', () => {
  if (ui.sheet) {
    ui.sheet = null;
    scheduleRender();
  }
});
sheetEl.addEventListener('click', (e) => {
  if (e.target === sheetEl) {
    ui.sheet = null;
    closeSheetDialog();
    scheduleRender();
  }
});

// ---------- 主題 ----------

const darkMQ = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
function applyTheme() {
  const t = state.settings.theme;
  const root = document.documentElement;
  if (t === 'light' || t === 'dark') root.dataset.theme = t;
  else delete root.dataset.theme;
  const dark = t === 'dark' || (t !== 'light' && darkMQ?.matches);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0E1628' : '#EFF3F2');
}
darkMQ?.addEventListener?.('change', applyTheme);

// ---------- 由其他 App 分享過嚟（手機「分享到煮意」） ----------

function takeSharedText() {
  const sp = new URLSearchParams(location.search);
  const parts = ['title', 'text', 'url'].map((k) => (sp.get(k) || '').trim()).filter(Boolean);
  if (!parts.length) return;
  try {
    sessionStorage.setItem('recipe-book:shared', [...new Set(parts)].join('\n').slice(0, 20000));
  } catch {
    /* 私密模式 */
  }
  history.replaceState(null, '', `${location.pathname}#/new?from=share`);
}

// ---------- Service worker（離線、更新） ----------

function registerSW() {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  const hadController = Boolean(navigator.serviceWorker.controller);
  const ready = (worker) => {
    ui.updateReady = true;
    toast('有新版本，撳「更新」就用到。', { action: { label: '更新', run: () => worker.postMessage('skip-waiting') }, duration: 20000 });
  };
  navigator.serviceWorker
    .register('sw.js')
    .then((reg) => {
      if (reg.waiting && hadController) ready(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const w = reg.installing;
        w?.addEventListener('statechange', () => {
          if (w.state === 'installed' && navigator.serviceWorker.controller) ready(w);
        });
      });
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) reg.update().catch(() => {});
      });
    })
    .catch(() => {});
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloading) return;
    reloading = true;
    location.reload();
  });
  navigator.serviceWorker.addEventListener('message', (e) => {
    if (e.data?.type === 'open' && typeof e.data.url === 'string' && e.data.url.startsWith('#/')) location.hash = e.data.url;
  });
}

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  ui.installPrompt = e;
  scheduleRender();
});

// ---------- 開 App ----------

async function boot() {
  takeSharedText();
  applyTheme();
  trackHistory();
  currentIdx = history.state?.idx ?? 0;
  ui.route = parseHash(location.hash);
  enterRoute(ui.route);
  scheduleRender();
  try {
    await init();
  } catch (err) {
    console.error(err);
    toast('開唔到資料庫，今次改嘅嘢可能唔會儲存。', { duration: 9000 });
  }
  ui.loading = false;
  applyTheme();
  configureTimers({
    sound: state.settings.sound,
    onOpen: (t) => {
      if (t?.recipeId && getRecipe(t.recipeId) && ui.route.name !== 'cook') go(`/cook/${t.recipeId}`);
    },
  });
  initTimers();
  subscribe((what) => {
    if (['settings', 'all', 'sync'].includes(what)) {
      applyTheme();
      configureTimers({ sound: state.settings.sound });
    }
    scheduleRender();
  });
  onTimersChange(scheduleRender);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) scheduleRender(); // 隔咗夜返嚟，「今日」要更新
  });
  scheduleRender();
  if (!state.persistent) toast('呢個瀏覽模式唔可以長期儲存資料（例如私密瀏覽），關咗就會唔見。', { duration: 9000 });
  registerSW();
}

boot();
