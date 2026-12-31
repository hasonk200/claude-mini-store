// 聯絡人儀表板：開 App、計算、路由、版面（桌面版／平板／手機版）、所有掣同快捷鍵。
import { store, load, subscribe, setSetting, flushOnHide, clearUndo } from './store.js';
import { live, emptyData } from './model.js';
import { compareContacts, followLists, followState, upcomingBirthdays, dayKey, cadenceLabel } from './logic.js';
import { sprite, icon } from './icons.js';
import { initUI, toast, sheetKeys, sheetOpen, openMenu, closeMenu, confirmBox, copyText, esc, hideTip, focusKey, setGroupColors } from './ui.js';
import * as A from './actions.js';
import * as F from './forms.js';
import * as Overview from './views/overview.js';
import * as People from './views/people.js';
import * as Follow from './views/follow.js';
import * as Manage from './views/manage.js';

const LS = (k) => `contacts-dashboard:${k}`;
const lsGet = (k) => { try { return localStorage.getItem(LS(k)); } catch { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(LS(k), v); } catch { /* 存唔到就算 */ } };

const ROUTES = ['home', 'people', 'follow', 'manage'];
const VIEWS = { home: Overview, people: People, follow: Follow, manage: Manage };
const TITLES = { home: '總覽', people: '聯絡人', follow: '跟進', manage: '設定' };
const APP_TITLE = '聯絡人儀表板';

const ui = { q: '', filter: 'all', sort: 'name', selected: null, orbitTable: false, showAllLogs: null };
let route = parseRoute();
let layout = 'desktop';
let narrow = false;
let cleanup = null;
let painted = false;
let fromList = false;
let pendingAnchor = null;
let pendingFocusQ = false;
const scrollMem = new Map();

function parseRoute() {
  let h = location.hash.replace(/^#\/?/, '');
  try { h = decodeURIComponent(h); } catch { /* 保持原樣 */ }
  if (h.startsWith('contact-') && h.length > 8) return { name: 'people', id: h.slice(8) };
  return { name: ROUTES.includes(h) ? h : 'home', id: null };
}
const routeKey = (r) => `${r.name}:${r.id || ''}`;

// ---------- 計算（資料冇變就用返上次嘅結果）----------
let cache = { rev: -1, day: '', base: null };
function derive() {
  const now = new Date();
  const day = dayKey(now);
  if (cache.rev !== store.rev || cache.day !== day || !cache.base) {
    const d = store.data;
    const contacts = live(d.contacts).sort(compareContacts);
    const ids = new Set(contacts.map((c) => c.id));
    const logs = live(d.logs).filter((l) => ids.has(l.cid));
    const groups = live(d.groups);
    const follow = followLists(contacts, logs, now);
    setGroupColors(groups);
    cache = {
      rev: store.rev,
      day,
      base: {
        data: d,
        contacts,
        logs,
        groups,
        groupMap: new Map(groups.map((g) => [g.id, g])),
        byId: new Map(contacts.map((c) => [c.id, c])),
        follow,
        last: follow.last,
        stateOf: new Map(contacts.map((c) => [c.id, followState(c, follow.last.get(c.id), now)])),
        birthdays: upcomingBirthdays(contacts, now, 60),
        photos: store.photos,
      },
    };
  }
  return { ...cache.base, now, ui, route, layout };
}

// ---------- 版面同主題 ----------
function computeLayout() {
  const w = document.documentElement.clientWidth || innerWidth;
  const pref = store.data?.settings.layout || 'auto';
  const isNarrow = w < 760;
  let l;
  if (pref === 'phone' || isNarrow) l = 'phone';
  else if (pref === 'desktop') l = 'desktop';
  else l = w >= 1100 ? 'desktop' : 'tablet';
  return { layout: l, framed: l === 'phone' && !isNarrow, narrow: isNarrow };
}
function applyLayout() {
  const r = computeLayout();
  const root = document.documentElement;
  const changed = r.layout !== layout || root.hasAttribute('data-framed') !== r.framed || r.narrow !== narrow;
  layout = r.layout;
  narrow = r.narrow;
  root.dataset.layout = r.layout;
  root.toggleAttribute('data-framed', r.framed);
  lsSet('layout', store.data?.settings.layout || 'auto');
  return changed;
}
function applyTheme() {
  const t = store.data?.settings.theme || 'auto';
  const root = document.documentElement;
  if (t === 'light' || t === 'dark') { root.dataset.theme = t; root.dataset.themeOwn = '1'; }
  else if (root.dataset.themeOwn) { delete root.dataset.theme; delete root.dataset.themeOwn; }
  lsSet('theme', t);
  const dark = root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#0E1322' : '#FFFFFF');
}

// ---------- 畫面 ----------
const mainEl = () => document.getElementById('main');
const pageScroller = () => (layout === 'phone' ? document.scrollingElement : mainEl());

function banners(ctx) {
  let out = '';
  if (store.error) out += `<div class="banner bad" role="alert">${icon('alert', 18)}<span>${esc(store.error)}</span><button type="button" class="btn btn-sm" data-act="backup">匯出備份</button></div>`;
  if (store.backend === 'memory' && route.name === 'home') out += `<div class="banner warn">${icon('alert', 18)}<span>呢度唔可以儲存資料：重新整理或者關咗頁面，改動就會唔見。</span></div>`;
  const phoneDetail = layout === 'phone' && route.id;
  if (A.hasDemo() && route.name !== 'manage' && !phoneDetail) {
    out += `<div class="banner demo"><span><b>示範資料</b><span class="bn-long">入面嘅人同紀錄都係虛構嘅，俾你睇吓點用。</span><span class="bn-short">全部都係虛構嘅</span></span><button type="button" class="btn btn-sm" data-act="demo-clear">清走，開始用</button></div>`;
  }
  return out ? `<div class="banners">${out}</div>` : '';
}

function viewHTML(ctx) {
  if (route.name === 'manage') return Manage.render(ctx, { backend: store.backend, demo: A.hasDemo(), narrow, sync: '', lastBackup: +lsGet('lastBackup') || 0 });
  return VIEWS[route.name].render(ctx);
}

function titleFor(ctx) {
  const c = route.id && ctx.byId.get(route.id);
  return c ? `${c.name}｜${APP_TITLE}` : route.name === 'home' ? APP_TITLE : `${TITLES[route.name]}｜${APP_TITLE}`;
}

function render({ keep = false, animate = false } = {}) {
  const ctx = derive();
  const main = mainEl();
  const memo = keep ? {
    y: pageScroller().scrollTop,
    list: document.getElementById('plist-scroll')?.scrollTop ?? null,
    detail: document.getElementById('detail-pane')?.scrollTop ?? null,
    chips: document.querySelector('.filters')?.scrollLeft ?? null,
    focus: main.contains(document.activeElement) ? focusKey(document.activeElement) : null,
    caret: document.activeElement?.id === 'q' ? document.activeElement.selectionStart : null,
  } : null;
  cleanup?.();
  cleanup = null;
  hideTip();
  closeMenu();
  main.dataset.route = route.name;
  main.innerHTML = banners(ctx) + viewHTML(ctx);
  cleanup = VIEWS[route.name].mount?.(main, ctx, { animate }) || null;
  updateNav(ctx);
  document.title = titleFor(ctx);
  if (memo) {
    const l = document.getElementById('plist-scroll');
    if (l && memo.list != null) l.scrollTop = memo.list;
    const d = document.getElementById('detail-pane');
    if (d && memo.detail != null) d.scrollTop = memo.detail;
    const f = document.querySelector('.filters');
    if (f && memo.chips != null) f.scrollLeft = memo.chips;
    pageScroller().scrollTop = memo.y;
    if (memo.focus && !sheetOpen()) {
      const el = main.querySelector(memo.focus);
      if (el) {
        el.focus({ preventScroll: true });
        if (memo.caret != null && el.setSelectionRange) el.setSelectionRange(memo.caret, memo.caret);
      }
    }
  }
}

let queued = false;
function queueRender() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => { queued = false; render({ keep: true }); });
}

function updateNav(ctx) {
  for (const a of document.querySelectorAll('[data-nav]')) {
    if (a.dataset.nav === route.name) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  const over = ctx.follow.overdue.length;
  for (const b of document.querySelectorAll('[data-count=follow]')) {
    b.textContent = over > 99 ? '99+' : over || '';
    b.hidden = !over;
    b.title = over ? `${over} 位過咗預定時間` : '';
  }
  for (const b of document.querySelectorAll('[data-count=people]')) b.textContent = ctx.contacts.length || '';
  const st = document.getElementById('store-state');
  if (st) st.textContent = store.backend === 'memory' ? '呢度唔會儲存資料' : '資料只存喺呢部機';
}

// 搜尋時只換名單，唔換輸入框（手機鍵盤先唔會收埋）
function updateList() {
  const plist = document.getElementById('plist');
  if (!plist) return;
  const ctx = derive();
  const { html, index } = People.listInner(ctx, layout === 'phone' ? null : route.id || ui.selected);
  plist.innerHTML = html;
  const scroller = document.getElementById('plist-scroll');
  const body = scroller.parentElement;
  body.querySelector('.thumbs')?.remove();
  body.insertAdjacentHTML('beforeend', People.indexHTML(index));
  People.mount(mainEl());
  if (layout === 'phone') { if (scrollY > 0) scrollTo(0, 0); } else scroller.scrollTop = 0;
}

// ---------- 路由 ----------
function onRoute() {
  const prev = route;
  const next = parseRoute();
  scrollMem.set(routeKey(prev), pageScroller().scrollTop);
  route = next;
  if (next.id) {
    if (ui.showAllLogs !== next.id) ui.showAllLogs = null;
    if (layout !== 'phone') ui.selected = next.id;
  }
  fromList = layout === 'phone' && prev.name === 'people' && !prev.id && !!next.id;
  const samePeople = layout !== 'phone' && prev.name === 'people' && next.name === 'people';
  closeMenu();
  render({ keep: samePeople });
  if (samePeople) {
    const d = document.getElementById('detail-pane');
    if (d) d.scrollTop = 0;
    document.querySelector('#plist .row[aria-current]')?.scrollIntoView({ block: 'nearest' });
  } else {
    const back = next.name === 'people' && !next.id ? scrollMem.get(routeKey(next)) || 0 : 0;
    pageScroller().scrollTop = back;
    if (painted && !pendingFocusQ) mainEl().querySelector('h1[tabindex]')?.focus({ preventScroll: true });
  }
  if (pendingAnchor) {
    document.getElementById(pendingAnchor)?.scrollIntoView({ block: 'start' });
    pendingAnchor = null;
  }
  if (pendingFocusQ) { pendingFocusQ = false; document.getElementById('q')?.focus(); }
}

// ---------- 動作 ----------
function newContact() {
  F.openContactForm(derive(), null, { onSaved: (id) => { ui.selected = id; location.hash = `contact-${id}`; } });
}

async function deleteContact(c) {
  if (!c) return;
  const n = derive().logs.filter((l) => l.cid === c.id).length;
  const ok = await confirmBox({ title: `刪除 ${c.name}？`, text: esc(n ? `佢嘅 ${n} 筆聯絡紀錄都會一齊刪除。刪除之後可以撳「復原」。` : '刪除之後可以撳「復原」。'), ok: '刪除', danger: true });
  if (!ok || !A.deleteContact(c.id)) return;
  if (ui.selected === c.id) ui.selected = null;
  F.undoToast(`已刪除 ${c.name}`);
  if (route.id === c.id) location.hash = 'people';
}

function snoozeMenu(c, anchor) {
  if (!c) return;
  const go = (days, text) => () => { if (A.snooze(c.id, days)) F.undoToast(`${c.name}：${text}再提你`); };
  openMenu(anchor, [
    { label: '3 日後再提', icon: 'snooze', run: go(3, '3 日後') },
    { label: '1 星期後再提', icon: 'snooze', run: go(7, '1 星期後') },
    { label: '2 星期後再提', icon: 'snooze', run: go(14, '2 星期後') },
    { label: '1 個月後再提', icon: 'snooze', run: go(30, '1 個月後') },
  ], { title: `${c.name} 遲啲先提` });
}

function setCadence(c, days) {
  if (!c || (c.cadence || 0) === days) return;
  if (A.setCadence(c.id, days)) F.undoToast(days ? `${c.name}：${cadenceLabel(days)}提你一次` : `${c.name}：唔再提醒`);
}

function setFilter(v, el) {
  const isChip = el.classList.contains('chip');
  ui.filter = isChip && ui.filter === v && v !== 'all' ? 'all' : v;
  if (!isChip) ui.q = '';
  if (route.name === 'people' && !route.id) render({ keep: true });
  else if (route.name === 'people' && layout !== 'phone') { if (el.tagName !== 'A') render({ keep: true }); }
  else if (el.tagName !== 'A') location.hash = 'people';
}

function contactMenu(c, anchor) {
  if (!c) return;
  const ctx = derive();
  const st = ctx.stateOf.get(c.id)?.kind;
  openMenu(anchor, [
    { label: '記一筆', icon: 'check', run: () => F.openLogSheet(derive(), { cid: c.id }) },
    ...(['overdue', 'soon', 'never'].includes(st) ? [{ label: '遲啲先提', icon: 'snooze', run: () => snoozeMenu(c, anchor) }] : []),
    { label: c.fav ? '取消星號' : '加星號', icon: c.fav ? 'star' : 'starFill', run: () => A.toggleFav(c.id) },
    { label: '分享名片', icon: 'share', run: () => F.shareContact(derive(), c, anchor) },
    { label: '複製資料', icon: 'copy', run: () => copyText(F.contactText(ctx, c), `${c.name} 嘅資料`) },
    { sep: true },
    { label: '刪除聯絡人', icon: 'trash', danger: true, run: () => deleteContact(c) },
  ], { title: c.name });
}

function logMenu(id, anchor) {
  const log = derive().logs.find((l) => l.id === id);
  if (!log) return;
  openMenu(anchor, [
    { label: '修改紀錄', icon: 'edit', run: () => F.openLogSheet(derive(), { log }) },
    { label: '刪除紀錄', icon: 'trash', danger: true, run: () => { if (A.deleteLog(id)) F.undoToast('已刪除紀錄'); } },
  ], { title: '呢筆紀錄' });
}

function addMenu(anchor) {
  openMenu(anchor, [
    { label: '新增聯絡人', icon: 'plus', run: newContact },
    { label: '記一筆', hint: '打完電話、見完面', icon: 'check', run: () => F.openLogSheet(derive(), { cid: route.id || null }) },
    { label: '匯入手機通訊錄', icon: 'upload', run: () => F.startImport(derive(), 'vcf') },
  ], { title: '新增' });
}

async function groupDelete(g) {
  if (!g) return;
  const n = derive().contacts.filter((c) => c.groups.includes(g.id)).length;
  if (n) {
    const ok = await confirmBox({ title: `刪除群組「${g.name}」？`, text: esc(`入面 ${n} 位聯絡人唔會刪除，只係唔再屬於呢個群組。`), ok: '刪除群組', danger: true });
    if (!ok) return;
  }
  if (A.deleteGroup(g.id)) F.undoToast(`已刪除群組 ${g.name}`);
}

async function clearAll() {
  const ctx = derive();
  const ok = await confirmBox({ title: '清除全部資料？', text: esc(`${ctx.contacts.length} 位聯絡人、${ctx.logs.length} 筆紀錄同所有相片都會刪除。建議先匯出完整備份。`), ok: '全部清除', danger: true });
  if (ok && A.clearAll()) F.undoToast('已清除全部資料');
}

// 撳咗打電話／WhatsApp／電郵之後，問一句要唔要記低
let pendingTrack = null;
function afterContact(id, kind) {
  pendingTrack = { id, kind, at: Date.now() };
  setTimeout(() => { if (document.visibilityState === 'visible') offerTrack(); }, 1200);
}
function offerTrack() {
  const p = pendingTrack;
  if (!p || Date.now() - p.at > 3 * 3600e3 || sheetOpen()) return;
  pendingTrack = null;
  const c = derive().byId.get(p.id);
  if (!c) return;
  const type = p.kind === 'call' ? 'call' : p.kind === 'email' ? 'email' : 'msg';
  const text = type === 'call' ? `同 ${c.name} 講完電話？` : type === 'email' ? `寄咗電郵俾 ${c.name}？` : `同 ${c.name} 傾完？`;
  toast(text, { action: { label: '記低', run: () => F.openLogSheet(derive(), { cid: c.id, type }) }, ms: 15000 });
}

function onClick(e) {
  const track = e.target.closest('a[data-track]');
  if (track && !track.closest('#layer')) afterContact(track.dataset.id, track.dataset.track);
  const el = e.target.closest('[data-act]');
  if (!el || el.closest('#layer')) return;
  const act = el.dataset.act;
  const id = el.dataset.id;
  const ctx = derive();
  const c = id ? ctx.byId.get(id) : null;
  switch (act) {
    case 'new': newContact(); break;
    case 'edit': if (c) F.openContactForm(ctx, c); break;
    case 'log': F.openLogSheet(ctx, { cid: id || null }); break;
    case 'fav': if (c) A.toggleFav(c.id); break;
    case 'delete': deleteContact(c); break;
    case 'snooze': snoozeMenu(c, el); break;
    case 'unsnooze': if (c && A.unsnooze(c.id)) F.undoToast(`已恢復提醒：${c.name}`); break;
    case 'cadence': setCadence(c, +el.dataset.days || 0); break;
    case 'filter': setFilter(el.dataset.filter || 'all', el); break;
    case 'clear-search':
      ui.q = ''; ui.filter = 'all';
      render({ keep: true });
      document.getElementById('q')?.focus();
      break;
    case 'copy': copyText(el.dataset.text || '', el.dataset.what || ''); break;
    case 'share': if (c) F.shareContact(ctx, c, el); break;
    case 'contact-menu': contactMenu(c, el); break;
    case 'log-menu': logMenu(el.dataset.log, el); break;
    case 'all-logs': ui.showAllLogs = id; render({ keep: true }); break;
    case 'orbit-table': ui.orbitTable = !ui.orbitTable; render({ keep: true }); break;
    case 'import-vcf': F.startImport(ctx, 'vcf'); break;
    case 'import-csv': F.startImport(ctx, 'csv'); break;
    case 'restore': F.startImport(ctx, 'json'); break;
    case 'export-vcf': F.openExport(ctx, 'vcf'); break;
    case 'export-csv': F.openExport(ctx, 'csv'); break;
    case 'backup': F.openExport(ctx, 'json', { onSaved: () => { lsSet('lastBackup', String(Date.now())); queueRender(); } }); break;
    case 'demo-load': if (A.loadDemo()) { toast('已載入示範資料'); if (route.name === 'manage') location.hash = 'home'; } break;
    case 'demo-clear': if (A.clearDemo()) F.undoToast('已清走示範資料，可以開始加你自己嘅聯絡人'); break;
    case 'clear-all': clearAll(); break;
    case 'merge': F.openMerge(ctx, (el.dataset.ids || '').split(',')); break;
    case 'group-color': { const g = ctx.groupMap.get(id); if (g) F.openColorPicker(ctx, g); break; }
    case 'group-del': groupDelete(ctx.groupMap.get(id)); break;
    case 'theme': setSetting('theme', el.dataset.value); break;
    case 'layout': setSetting('layout', el.dataset.value); break;
    case 'add-menu': addMenu(el); break;
    case 'goto-groups': pendingAnchor = 'sec-groups'; break;
    case 'back': if (fromList) { e.preventDefault(); history.back(); } break;
    case 'shortcuts': F.openShortcuts(); break;
    default: break;
  }
}

function onInput(e) {
  if (e.target.id === 'q') { ui.q = e.target.value; updateList(); }
}

function onChange(e) {
  const t = e.target;
  if (t.id === 'sort') { ui.sort = t.value; setSetting('sort', t.value); return; }
  if (t.matches('.ginput')) {
    const g = derive().groupMap.get(t.dataset.group);
    const name = t.value.trim();
    if (!g) return;
    if (!name) { t.value = g.name; toast('群組要有名。'); return; }
    if (name !== g.name && A.renameGroup(g.id, name)) F.undoToast(`群組改名做「${name}」`);
  }
}

function onSubmit(e) {
  const form = e.target.closest('form[data-form]');
  if (!form || form.closest('#layer')) return;
  e.preventDefault();
  if (form.dataset.form === 'group-add') {
    const input = form.querySelector('input[name=name]');
    const name = input.value.trim();
    if (!name) { input.focus(); toast('打咗群組名先撳「加」。'); return; }
    if (derive().groups.some((g) => g.name.trim().toLowerCase() === name.toLowerCase())) { toast(`已經有「${name}」呢個群組。`); return; }
    if (!A.addGroup(name)) { toast('最多 8 個群組。'); return; }
    F.undoToast(`已新增群組「${name}」`);
    requestAnimationFrame(() => document.getElementById('gnew')?.focus());
  }
}

function step(dir) {
  const ctx = derive();
  const list = People.visible(ctx);
  if (!list.length) return;
  const cur = route.id || ui.selected;
  let i = list.findIndex((c) => c.id === cur);
  i = i < 0 ? (dir > 0 ? 0 : list.length - 1) : Math.max(0, Math.min(list.length - 1, i + dir));
  location.hash = `contact-${list[i].id}`;
}

function onKey(e) {
  if (sheetKeys(e)) return;
  if (e.key === 'Escape') { closeMenu(); hideTip(); }
  const t = e.target;
  if (t.closest?.('input, textarea, select, [contenteditable="true"]')) {
    if (t.id === 'q') {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (t.value) { t.value = ''; ui.q = ''; updateList(); } else t.blur();
      } else if (e.key === 'ArrowDown' || e.key === 'Enter') {
        const first = document.querySelector('#plist .row');
        if (first) { e.preventDefault(); if (e.key === 'Enter' && layout !== 'phone') location.hash = first.getAttribute('href').slice(1); else first.focus(); }
      }
    }
    return;
  }
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    const l = A.undo();
    toast(l ? `已復原：${l}` : '冇嘢可以復原');
    return;
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const ctx = derive();
  const cur = route.name === 'people' ? route.id || (layout !== 'phone' ? ui.selected : null) : null;
  const c = cur && ctx.byId.get(cur);
  switch (e.key) {
    case '/':
      e.preventDefault();
      if (route.name === 'people' && !(layout === 'phone' && route.id)) document.getElementById('q')?.focus();
      else { pendingFocusQ = true; location.hash = 'people'; }
      break;
    case 'n': case 'N': e.preventDefault(); newContact(); break;
    case 'l': case 'L': e.preventDefault(); F.openLogSheet(ctx, { cid: c ? c.id : null }); break;
    case 'e': case 'E': if (c) { e.preventDefault(); F.openContactForm(ctx, c); } break;
    case 's': case 'S': if (c) { e.preventDefault(); A.toggleFav(c.id); } break;
    case 'j': case 'J': case 'k': case 'K':
      if (route.name === 'people' && layout !== 'phone') { e.preventDefault(); step(e.key.toLowerCase() === 'j' ? 1 : -1); }
      break;
    case '1': case '2': case '3': case '4': location.hash = ROUTES[+e.key - 1]; break;
    case '?': F.openShortcuts(); break;
    default: break;
  }
}

// 拖個 .vcf／.csv／.json 落個視窗就匯入
function bindDrop() {
  let depth = 0;
  const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  const off = () => { depth = 0; document.documentElement.classList.remove('dropping'); };
  addEventListener('dragenter', (e) => { if (!hasFiles(e)) return; depth++; document.documentElement.classList.add('dropping'); });
  addEventListener('dragleave', () => { if (--depth <= 0) off(); });
  addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); });
  addEventListener('drop', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    off();
    const f = e.dataTransfer.files?.[0];
    if (f && !sheetOpen()) F.importFromFile(derive(), f);
  });
}

function registerSW() {
  if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol) || new URLSearchParams(location.search).has('nosw')) return;
  let inFrame = false;
  try { inFrame = window.top !== window; } catch { inFrame = true; }
  if (inFrame) return;
  const sw = navigator.serviceWorker;
  const hadController = !!sw.controller;
  let reloading = false;
  sw.addEventListener('controllerchange', () => {
    if (!hadController || reloading) return;
    reloading = true;
    location.reload();
  });
  sw.register('./sw.js').then((reg) => {
    const offer = () => toast('有新版本', { action: { label: '更新', run: () => (reg.waiting ? reg.waiting.postMessage('skip-waiting') : location.reload()) }, ms: 60000 });
    if (reg.waiting && sw.controller) offer();
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => { if (w.state === 'installed' && sw.controller) offer(); });
    });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
  }).catch(() => {});
}

// 由主畫面捷徑開（?do=new／?do=log）
function launchAction() {
  const p = new URLSearchParams(location.search);
  const act = p.get('do');
  if (!act) return;
  p.delete('do');
  const q = p.toString();
  history.replaceState(null, '', `${location.pathname}${q ? `?${q}` : ''}${location.hash}`);
  if (act === 'new') newContact();
  if (act === 'log') F.openLogSheet(derive(), {});
}

async function start() {
  document.body.insertAdjacentHTML('afterbegin', sprite());
  initUI();
  let fresh = false;
  try { ({ fresh } = await load()); } catch (e) { console.error(e); store.data = emptyData(); }
  // 第一次開：放示範資料（有標明），等你睇到完整嘅樣；一撳就清走
  if (fresh && !store.data.meta.demoCleared && !store.data.contacts.length) { A.loadDemo(); clearUndo(); }
  ui.sort = store.data.settings.sort;
  applyTheme();
  applyLayout();
  subscribe((reason) => {
    if (reason === 'settings') { applyTheme(); applyLayout(); }
    queueRender();
  });
  flushOnHide();
  addEventListener('hashchange', onRoute);
  let rt = null;
  addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { if (applyLayout()) render({ keep: true }); }, 120); });
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme);
  document.addEventListener('click', onClick);
  document.addEventListener('input', onInput);
  document.addEventListener('change', onChange);
  document.addEventListener('submit', onSubmit);
  document.addEventListener('keydown', onKey);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    if (cache.day !== dayKey(new Date())) render({ keep: true });
    offerTrack();
  });
  setInterval(() => { if (cache.day !== dayKey(new Date()) && !sheetOpen()) render({ keep: true }); }, 60000);
  bindDrop();
  render({ animate: true });
  document.documentElement.classList.add('ready');
  painted = true;
  launchAction();
  registerSW();
}

start();
