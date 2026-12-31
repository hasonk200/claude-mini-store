// 共用介面：跳脫文字、頭像、面板、確認框、選單、提示、圖表提示框。
import { icon } from './icons.js';
import { avatarText, relDay, fmtDate, cadenceLabel, spanText } from './logic.js';

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
export const attr = esc;

// 頭像底色跟第一個群組（同聯絡圈外圍嗰粒色點一樣），名單一眼認到係邊圈人；冇群組就用墨水藍。
const groupHue = new Map();
export function setGroupColors(groups) {
  groupHue.clear();
  for (const g of groups) groupHue.set(g.id, g.color);
}
const hueStyle = (c) => {
  const id = (c.groups || []).find((g) => groupHue.has(g));
  return id == null ? '' : `;--gc:var(--g${groupHue.get(id)})`;
};

export function avatar(c, photos, size = 40, extra = '') {
  const url = c.photo && photos?.get(c.id);
  const s = `width:${size}px;height:${size}px;font-size:${Math.round(size * (avatarText(c.name).length > 1 ? 0.36 : 0.42))}px`;
  if (url && /^data:image\/(jpeg|png|webp|gif);base64,/.test(url)) return `<span class="av has-photo ${extra}" style="${s}"><img src="${attr(url)}" alt="" loading="lazy" decoding="async"></span>`;
  return `<span class="av ${extra}" style="${s}${hueStyle(c)}" aria-hidden="true">${esc(avatarText(c.name))}</span>`;
}

export function groupDot(g, cls = '') {
  return g ? `<i class="gdot ${cls}" style="--g:var(--g${g.color})" aria-hidden="true"></i>` : '';
}

// 中文夾數字：數字前面加一個空格（「上次聯絡係 3 日前」；「今日」就唔使）
export const sp = (s) => (/^[0-9A-Za-z]/.test(s) ? ` ${s}` : s);

// 跟進狀態嘅短句（列表右邊用）
export function statusText(st, last, now) {
  switch (st?.kind) {
    case 'overdue': return { cls: 'st-over', text: `過咗 ${spanText(st.over)}` };
    case 'soon': return { cls: 'st-soon', text: st.left === 0 ? '今日到期' : `仲有 ${st.left} 日` };
    case 'never': return { cls: 'st-never', text: '未有紀錄' };
    case 'snoozed': return { cls: 'st-snooze', text: `暫停到 ${fmtDate(st.until)}` };
    default: return { cls: 'st-ok', text: last ? relDay(last.at, now) : '' };
  }
}
// 詳細頁嘅長句
export function statusSentence(c, st, last, now) {
  const since = last ? relDay(last.at, now) : '';
  switch (st?.kind) {
    case 'overdue': return `已經 ${spanText(st.since)}冇聯絡，過咗預定時間 ${spanText(st.over)}。`;
    case 'soon': return st.left === 0 ? `今日就到預定時間（${cadenceLabel(c.cadence)}）。` : `仲有 ${st.left} 日就到預定時間（${cadenceLabel(c.cadence)}）。`;
    case 'never': return `設咗${cadenceLabel(c.cadence)}提醒，但未有聯絡紀錄。記低上次幾時傾過，就會開始計。`;
    case 'snoozed': return `暫停提醒到 ${fmtDate(st.until, { weekday: true })}。`;
    case 'ok': return `上次聯絡係${sp(since)}，下次大約 ${fmtDate(st.due)}。`;
    default: return last ? `上次聯絡係${sp(since)}。冇設定提醒。` : '未有聯絡紀錄，亦冇設定提醒。';
  }
}

// 重畫之後用嚟搵返「同一個掣」，等鍵盤焦點唔會失咗。
export function focusKey(el) {
  if (!el || el === document.body || !el.getAttribute) return null;
  if (el.id) return `#${CSS.escape(el.id)}`;
  const q = (k) => { const v = el.getAttribute(k); return v == null ? '' : `[${k}="${CSS.escape(v)}"]`; };
  const act = q('data-act');
  if (act) return `${el.tagName.toLowerCase()}${act}${q('data-id')}${q('data-filter')}${q('data-days')}${q('data-value')}${q('data-log')}`;
  if (el.getAttribute('href')) return `a${q('href')}${q('data-track')}`;
  if (el.dataset?.nav) return q('data-nav');
  return null;
}

// ---------- 面板（手機由底部升上嚟；電腦喺中間）----------
let layer = null;
let toastBox = null;
let tip = null;
let seq = 0;
const openSheets = [];
export function initUI() {
  layer = document.getElementById('layer');
  toastBox = document.getElementById('toasts');
  tip = document.getElementById('tip');
}
export const sheetOpen = () => openSheets.length > 0;

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

// isDirty：有未儲存嘅改動就先問一句先收起（撳「儲存」或者程式自己收就唔問）。
const NO_ASK = new Set(['ok', 'force', 'pick', 'saved']);
export function openSheet({ title, body, foot = '', size = 'm', label = '', onClose, initialFocus, kind = 'sheet', isDirty }) {
  const id = `sh${++seq}`;
  const scrim = document.createElement('div');
  scrim.className = `scrim scrim-${kind}`;
  scrim.innerHTML = `<section class="sheet sheet-${size}" role="dialog" aria-modal="true" aria-labelledby="${id}-t" tabindex="-1">
    <div class="grip" aria-hidden="true"></div>
    <header class="sheet-head"><h2 class="sheet-title" id="${id}-t">${title}</h2>${label}<button type="button" class="icon-btn sheet-x" data-close aria-label="關閉">${icon('x')}</button></header>
    <div class="sheet-body">${body}</div>
    ${foot ? `<footer class="sheet-foot">${foot}</footer>` : ''}
  </section>`;
  const prev = document.activeElement;
  const prevKey = focusKey(prev);
  layer.appendChild(scrim);
  document.documentElement.classList.add('locked');
  const sheet = scrim.querySelector('.sheet');
  const api = {
    el: sheet, scrim, id,
    body: sheet.querySelector('.sheet-body'),
    foot: sheet.querySelector('.sheet-foot'),
    closed: false,
    close(reason) {
      if (api.closed || api.asking) return;
      if (isDirty && !NO_ASK.has(reason) && isDirty()) {
        api.asking = true;
        confirmBox({ title: '唔儲存就收起？', text: '你啱啱改咗嘅資料未儲存。', ok: '唔要啲改動', danger: true, cancel: '繼續編輯' })
          .then((yes) => { api.asking = false; if (yes) api.close('force'); });
        return;
      }
      api.closed = true;
      const i = openSheets.indexOf(api);
      if (i >= 0) openSheets.splice(i, 1);
      scrim.classList.add('out');
      const done = () => { scrim.remove(); if (!openSheets.length) document.documentElement.classList.remove('locked'); };
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) done(); else setTimeout(done, 180);
      onClose?.(reason);
      const back = prev && document.contains(prev) ? prev : prevKey && document.querySelector(prevKey);
      back?.focus?.({ preventScroll: true });
    },
  };
  openSheets.push(api);
  scrim.addEventListener('mousedown', (e) => { if (e.target === scrim) api.close('scrim'); });
  sheet.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) { e.preventDefault(); api.close('x'); } });
  // 手機：拖住頂部把手向下拉就收起
  const grip = sheet.querySelector('.grip');
  const head = sheet.querySelector('.sheet-head');
  let y0 = null, dy = 0;
  const down = (e) => { if (e.target.closest('button')) return; y0 = e.clientY; dy = 0; sheet.style.transition = 'none'; e.currentTarget.setPointerCapture?.(e.pointerId); };
  const move = (e) => { if (y0 == null) return; dy = Math.max(0, e.clientY - y0); sheet.style.transform = `translateY(${dy}px)`; };
  const up = () => { if (y0 == null) return; y0 = null; sheet.style.transition = ''; sheet.style.transform = ''; if (dy > 90) api.close('drag'); };
  for (const h of [grip, head]) { h.addEventListener('pointerdown', down); h.addEventListener('pointermove', move); h.addEventListener('pointerup', up); h.addEventListener('pointercancel', up); }
  requestAnimationFrame(() => {
    const f = (initialFocus && sheet.querySelector(initialFocus)) || (matchMedia('(pointer: fine)').matches && sheet.querySelector('.sheet-body input:not([type=checkbox]):not([type=radio]):not([type=file]),.sheet-body textarea')) || sheet;
    f.focus({ preventScroll: true });
  });
  return api;
}

export function topSheet() { return openSheets[openSheets.length - 1] || null; }

// 鍵盤：Esc 收起最上面嘅面板；Tab 唔會走出面板
export function sheetKeys(e) {
  const top = topSheet();
  if (!top) return false;
  if (e.key === 'Escape') { e.preventDefault(); top.close('esc'); return true; }
  if (e.key === 'Tab') {
    const items = [...top.el.querySelectorAll(FOCUSABLE)].filter((x) => x.offsetParent !== null);
    if (!items.length) { e.preventDefault(); return true; }
    const first = items[0], last = items[items.length - 1];
    if (e.shiftKey && (document.activeElement === first || !top.el.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && (document.activeElement === last || !top.el.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
    return true;
  }
  return false;
}

export function confirmBox({ title, text = '', ok = '確定', danger = false, cancel = '返回' }) {
  return new Promise((resolve) => {
    let answered = false;
    const s = openSheet({
      title: esc(title), size: 's', kind: 'dialog',
      body: text ? `<p class="lead">${text}</p>` : '',
      foot: `<button type="button" class="btn btn-ghost" data-close>${esc(cancel)}</button><button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-ok>${esc(ok)}</button>`,
      initialFocus: '[data-ok]',
      onClose: () => { if (!answered) resolve(false); },
    });
    s.el.querySelector('[data-ok]').addEventListener('click', () => { answered = true; resolve(true); s.close('ok'); });
  });
}

// 小選單：電腦喺按鈕旁邊彈出；手機由底部升上嚟。
export function openMenu(anchor, items, { title = '' } = {}) {
  closeMenu();
  const phone = document.documentElement.dataset.layout === 'phone';
  const html = items.map((it, i) => it.sep ? '<hr>' : `<button type="button" class="menu-item${it.danger ? ' danger' : ''}" data-i="${i}">${it.icon ? icon(it.icon, 18) : ''}<span>${esc(it.label)}</span>${it.hint ? `<small>${esc(it.hint)}</small>` : ''}</button>`).join('');
  if (phone) {
    const s = openSheet({ title: esc(title || '選擇'), body: `<div class="menu menu-sheet" role="menu">${html}</div>`, size: 's' });
    s.el.querySelector('.menu').addEventListener('click', (e) => {
      const b = e.target.closest('[data-i]');
      if (!b) return;
      s.close('pick');
      items[+b.dataset.i].run?.();
    });
    return;
  }
  const m = document.createElement('div');
  m.className = 'menu menu-pop';
  m.setAttribute('role', 'menu');
  m.innerHTML = html;
  document.body.appendChild(m);
  const r = anchor.getBoundingClientRect();
  const w = m.offsetWidth, h = m.offsetHeight;
  let x = Math.min(innerWidth - w - 8, Math.max(8, r.right - w));
  let y = r.bottom + 6;
  if (y + h > innerHeight - 8) y = Math.max(8, r.top - h - 6);
  m.style.left = `${x}px`; m.style.top = `${y}px`;
  const close = (e) => { if (!e || !m.contains(e.target)) closeMenu(); };
  m.addEventListener('click', (e) => {
    const b = e.target.closest('[data-i]');
    if (!b) return;
    closeMenu();
    items[+b.dataset.i].run?.();
  });
  m.addEventListener('keydown', (e) => {
    const all = [...m.querySelectorAll('.menu-item')];
    const i = all.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); all[(i + 1) % all.length].focus(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); all[(i - 1 + all.length) % all.length].focus(); }
    if (e.key === 'Escape') { e.preventDefault(); closeMenu(); anchor.focus(); }
  });
  setTimeout(() => { document.addEventListener('pointerdown', close, { capture: true }); addEventListener('resize', closeMenu, { once: true }); }, 0);
  menuState = { m, close, anchor };
  m.querySelector('.menu-item')?.focus();
}
let menuState = null;
export function closeMenu() {
  if (!menuState) return;
  document.removeEventListener('pointerdown', menuState.close, { capture: true });
  menuState.m.remove();
  menuState = null;
}

// ---------- 提示（底部）----------
let toastTimer = null;
export function toast(text, { action = null, ms = 5000, tone = '' } = {}) {
  clearTimeout(toastTimer);
  toastBox.innerHTML = `<div class="toast ${tone}" role="status"><span class="toast-text">${esc(text)}</span>${action ? `<button type="button" class="toast-btn">${esc(action.label)}</button>` : ''}<button type="button" class="toast-x" aria-label="收埋提示">${icon('x', 16)}</button></div>`;
  const el = toastBox.firstElementChild;
  requestAnimationFrame(() => el.classList.add('in'));
  const hide = () => { el.classList.remove('in'); setTimeout(() => el.remove(), 200); };
  el.querySelector('.toast-x').addEventListener('click', hide);
  if (action) el.querySelector('.toast-btn').addEventListener('click', () => { hide(); action.run(); });
  toastTimer = setTimeout(hide, ms);
  return hide;
}

// ---------- 圖表提示框 ----------
export function showTip(html, x, y) {
  tip.innerHTML = html;
  tip.hidden = false;
  const w = tip.offsetWidth, h = tip.offsetHeight;
  let left = x + 14, top = y - h - 12;
  if (left + w > innerWidth - 8) left = x - w - 14;
  if (top < 8) top = y + 16;
  tip.style.left = `${Math.max(8, left)}px`;
  tip.style.top = `${Math.max(8, top)}px`;
}
export function hideTip() { if (tip) tip.hidden = true; }

export async function copyText(text, what = '') {
  try { await navigator.clipboard.writeText(text); toast(what ? `已複製${what}` : '已複製'); return true; }
  catch {
    const ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    ta.remove();
    toast(ok ? (what ? `已複製${what}` : '已複製') : '呢個瀏覽器唔俾複製，請長按文字自己複製。');
    return ok;
  }
}
