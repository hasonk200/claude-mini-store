// 畫面工具：安全的 HTML 模板，同一個細小的 DOM 對比更新（保留輸入焦點、捲動位置）。

import { escapeHtml } from './lib/text.js';
import { toOut, isHans } from './i18n.js';

const RAW = Symbol('raw');

/** 已經安全的 HTML（例如另一個 html`` 的結果）。 */
export function raw(s) {
  return { [RAW]: String(s ?? '') };
}

function toHtml(v) {
  if (v == null || v === false || v === true) return '';
  if (Array.isArray(v)) return v.map(toHtml).join('');
  if (typeof v === 'object' && RAW in v) return v[RAW];
  return escapeHtml(v);
}

/**
 * html`<p>${用戶文字}</p>`：插入的值一律轉義，除非用 raw() 或者係另一個 html``。
 * 屬性冇寫引號（class=${x}）會自動加引號；值係 null／undefined／false 就成個屬性唔要。
 */
export function html(strings, ...values) {
  let out = strings[0];
  for (let i = 0; i < values.length; i++) {
    const val = values[i];
    if (/=$/.test(strings[i])) {
      if (val == null || val === false) out = out.replace(/\s+[^\s=<>"']+=$/, '');
      else out += `"${toHtml(val)}"`;
    } else out += toHtml(val);
    out += strings[i + 1];
  }
  return raw(out);
}

export const str = (h) => (h && typeof h === 'object' && RAW in h ? h[RAW] : String(h ?? ''));

// 简体模式：畫面文字轉简体，但 data-* 屬性（程式用嘅鍵、名、計時器標籤）保持原文，比較先對得上。
const DATA_ATTR = /(\sdata-[\w-]+="[^"]*")/;
const outHtml = (s) => (isHans() ? s.split(DATA_ATTR).map((part, i) => (i % 2 ? part : toOut(part))).join('') : s);

/** 條件 class：cls('a', on && 'b') → "a b" */
export const cls = (...xs) => xs.filter(Boolean).join(' ');

// ---------- DOM 對比更新 ----------

const keyOf = (n) => (n.nodeType === 1 ? n.getAttribute('data-key') || (n.id ? `#${n.id}` : null) : null);

function syncAttributes(from, to) {
  const toAttrs = to.attributes;
  for (let i = 0; i < toAttrs.length; i++) {
    const { name, value } = toAttrs[i];
    if (from.getAttribute(name) !== value) from.setAttribute(name, value);
  }
  const fromAttrs = from.attributes;
  for (let i = fromAttrs.length - 1; i >= 0; i--) {
    const { name } = fromAttrs[i];
    if (!to.hasAttribute(name)) from.removeAttribute(name);
  }
}

function syncFormState(from, to) {
  const tag = from.tagName;
  if (tag === 'INPUT') {
    const type = from.type;
    if (type === 'checkbox' || type === 'radio') {
      const want = to.hasAttribute('checked');
      if (from.checked !== want) from.checked = want;
    } else if (type !== 'file') {
      const want = to.getAttribute('value') ?? '';
      // 用緊嘅輸入格唔好改（避免游標跳走），除非有 data-force。
      if (from.value !== want && (document.activeElement !== from || to.hasAttribute('data-force'))) from.value = want;
    }
  } else if (tag === 'TEXTAREA') {
    const want = to.textContent;
    if (from.value !== want && (document.activeElement !== from || to.hasAttribute('data-force'))) from.value = want;
  } else if (tag === 'SELECT') {
    const opt = to.querySelector('option[selected]');
    const want = opt ? opt.value : to.querySelector('option')?.value;
    if (want != null && from.value !== want) from.value = want;
  }
}

function morphNode(from, to) {
  if (from.nodeType !== to.nodeType || from.nodeName !== to.nodeName) {
    from.replaceWith(to.cloneNode(true));
    return;
  }
  if (from.nodeType === 3 || from.nodeType === 8) {
    if (from.nodeValue !== to.nodeValue) from.nodeValue = to.nodeValue;
    return;
  }
  if (from.hasAttribute('data-keep')) return; // 由 JS 自己管理的節點
  syncAttributes(from, to);
  if (from.tagName === 'TEXTAREA') {
    syncFormState(from, to);
    return;
  }
  morphChildren(from, to);
  syncFormState(from, to);
}

function morphChildren(fromParent, toParent) {
  const oldKeyed = new Map();
  for (let c = fromParent.firstChild; c; c = c.nextSibling) {
    const k = keyOf(c);
    if (k) oldKeyed.set(k, c);
  }
  let cursor = fromParent.firstChild;
  for (let next = toParent.firstChild; next; ) {
    const toChild = next;
    next = next.nextSibling;
    const k = keyOf(toChild);
    let match = null;
    if (k) {
      match = oldKeyed.get(k) || null;
      if (match) oldKeyed.delete(k);
    } else if (cursor && !keyOf(cursor) && cursor.nodeName === toChild.nodeName) {
      match = cursor;
    }
    if (match) {
      if (match !== cursor) fromParent.insertBefore(match, cursor);
      else cursor = cursor.nextSibling;
      morphNode(match, toChild);
    } else {
      fromParent.insertBefore(toChild.cloneNode(true), cursor);
    }
  }
  // 剩低嘅舊節點刪走
  while (cursor) {
    const n = cursor.nextSibling;
    cursor.remove();
    cursor = n;
  }
  for (const stale of oldKeyed.values()) if (stale.parentNode === fromParent) stale.remove();
}

const tpl = typeof document !== 'undefined' ? document.createElement('template') : null;

/** 把 target 的內容更新成 htmlString，只改有分別的地方。 */
export function morph(target, markup) {
  tpl.innerHTML = outHtml(str(markup));
  morphChildren(target, tpl.content);
}
