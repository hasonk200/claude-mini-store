// 小工具：提示（可以復原）、確認對話框、複製、分享、震動。
import { escapeHtml } from './lib/text.js';
import { L, toOut } from './i18n.js';

// ---------- 提示 ----------

let toastTimer = null;
let toastAction = null;

/**
 * 底部提示。action：{ label: '復原', run: () => … }。
 * 同一時間只顯示一個；新嘅會取代舊嘅。
 */
export function toast(message, { action = null, duration = action ? 6000 : 3200, tone = '' } = {}) {
  const host = document.getElementById('toasts');
  if (!host) return;
  clearTimeout(toastTimer);
  toastAction = action;
  host.innerHTML = toOut(`<div class="toast${tone ? ` toast-${tone}` : ''}"><span class="toast-text">${escapeHtml(message)}</span>${
    action ? `<button type="button" class="toast-btn" data-toast-action>${escapeHtml(action.label)}</button>` : ''
  }<button type="button" class="toast-close" data-toast-close aria-label="${L('關閉提示', 'Dismiss')}">×</button></div>`);
  host.classList.add('show');
  toastTimer = setTimeout(hideToast, duration);
}

export function hideToast() {
  const host = document.getElementById('toasts');
  if (!host) return;
  host.classList.remove('show');
  toastAction = null;
  clearTimeout(toastTimer);
  setTimeout(() => {
    if (!host.classList.contains('show')) host.innerHTML = '';
  }, 250);
}

if (typeof document !== 'undefined') {
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-toast-action]')) {
      const a = toastAction;
      hideToast();
      a?.run();
    } else if (e.target.closest('[data-toast-close]')) hideToast();
  });
}

// ---------- 確認 ----------

/**
 * 確認對話框。回傳 Promise<boolean>。
 * confirmLabel 寫動作本身（例如「刪除」），danger 用紅色。
 */
export function confirmDialog({ title, body = '', confirmLabel = L('確定', 'OK'), cancelLabel = L('取消', 'Cancel'), danger = false }) {
  return new Promise((resolve) => {
    const dlg = document.getElementById('confirm');
    if (!dlg || typeof dlg.showModal !== 'function') {
      resolve(window.confirm(toOut(`${title}\n${body}`)));
      return;
    }
    dlg.innerHTML = toOut(`<form method="dialog" class="confirm-box">
      <h2 class="confirm-title" id="confirm-title">${escapeHtml(title)}</h2>
      ${body ? `<p class="confirm-body">${escapeHtml(body)}</p>` : ''}
      <div class="confirm-actions">
        <button type="submit" value="cancel" class="btn btn-ghost">${escapeHtml(cancelLabel)}</button>
        <button type="submit" value="ok" class="btn ${danger ? 'btn-danger' : 'btn-primary'}">${escapeHtml(confirmLabel)}</button>
      </div>
    </form>`);
    const done = () => {
      dlg.removeEventListener('close', done);
      resolve(dlg.returnValue === 'ok');
    };
    dlg.returnValue = '';
    dlg.addEventListener('close', done);
    dlg.showModal();
    dlg.querySelector(danger ? 'button[value="cancel"]' : 'button[value="ok"]')?.focus();
  });
}

// ---------- 面板（底部彈出／桌面置中） ----------

export function openSheetDialog() {
  const dlg = document.getElementById('sheet');
  if (dlg && !dlg.open) {
    dlg.showModal();
    // 第一個輸入格或者按鈕攞焦點
    requestAnimationFrame(() => (dlg.querySelector('[autofocus]') || dlg.querySelector('input, button, [href]'))?.focus());
  }
}

export function closeSheetDialog() {
  const dlg = document.getElementById('sheet');
  if (dlg?.open) dlg.close();
}

// ---------- 複製、分享 ----------

export async function copyText(input) {
  const text = toOut(input);
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;opacity:0;top:0;left:0';
    document.body.append(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    ta.remove();
    return ok;
  }
}

/** 用系統分享（手機）；冇就複製。回傳 'shared' | 'copied' | 'cancelled' | 'failed'。 */
export async function shareOrCopy({ title, text, url }) {
  if (navigator.share) {
    try {
      await navigator.share({ title: toOut(title), text: toOut(text), url });
      return 'shared';
    } catch (e) {
      if (e && e.name === 'AbortError') return 'cancelled';
    }
  }
  return (await copyText([text, url].filter(Boolean).join('\n'))) ? 'copied' : 'failed';
}

// ---------- 其他 ----------

export function buzz(pattern = 12) {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* 有啲瀏覽器唔俾 */
  }
}

/** 俾讀屏軟件讀出嘅訊息（唔顯示）。 */
export function announce(message) {
  const el = document.getElementById('announcer');
  if (!el) return;
  el.textContent = '';
  setTimeout(() => {
    el.textContent = toOut(message);
  }, 50);
}

export const prefersReducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
