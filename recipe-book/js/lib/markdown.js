// 簡單 Markdown → HTML（食材筆記用）。支援：標題、清單（兩層）、編號清單、表格、引用、分隔線、粗體。
// 所有文字先轉義；唔支援連結同圖片，貼上嚟嘅 HTML 會照字面顯示。純函式。

import { escapeHtml } from './text.js';

const INVISIBLE = /[​-‍⁠﻿]/g;

function inline(text) {
  return escapeHtml(text)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/__(.+?)__/g, '<strong>$1</strong>')
    .replace(/!?\[([^\]]*)\]\((?:[^()]|\([^()]*\))*\)/g, '$1'); // 連結只留文字
}

const BULLET_RE = /^(\s*)(?:[-*+•●○◦▪]|\d+[.、)）])\s+(.*)$/u;
const SUB_BULLET_RE = /^(?:\s{2,}|\t)|^\s*[○◦]/u;
const HEADING_RE = /^(#{1,6})\s*(.+?)\s*#*$/;
const TABLE_RE = /^\s*\|.*\|\s*$/;
const TABLE_SEP_RE = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;

function cells(row) {
  return row.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
}

/** Markdown 文字 → 安全嘅 HTML 字串。 */
export function renderMarkdown(source) {
  const lines = String(source ?? '').replace(INVISIBLE, '').replace(/\r\n?/g, '\n').split('\n');
  const out = [];
  let para = [];
  let list = null; // { ordered, items: [{ html, sub: [] }] }

  const flushPara = () => {
    if (para.length) out.push(`<p>${para.map(inline).join('<br>')}</p>`);
    para = [];
  };
  const flushList = () => {
    if (!list) return;
    const tag = list.ordered ? 'ol' : 'ul';
    out.push(
      `<${tag}>${list.items
        .map((it) => `<li>${it.html}${it.sub.length ? `<ul>${it.sub.map((s) => `<li>${s}</li>`).join('')}</ul>` : ''}</li>`)
        .join('')}</${tag}>`,
    );
    list = null;
  };
  const flush = () => {
    flushPara();
    flushList();
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) {
      flushPara();
      // 空行之後如果唔係清單就收咗佢
      const next = lines.slice(i + 1).find((l) => l.trim());
      if (!next || !BULLET_RE.test(next)) flushList();
      continue;
    }
    let m;
    if ((m = line.match(HEADING_RE))) {
      flush();
      const level = m[1].length <= 3 ? 3 : 4;
      out.push(`<h${level}>${inline(m[2])}</h${level}>`);
      continue;
    }
    if (/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
      flush();
      out.push('<hr>');
      continue;
    }
    if (TABLE_RE.test(line)) {
      flush();
      const rows = [];
      while (i < lines.length && TABLE_RE.test(lines[i])) rows.push(lines[i++]);
      i--;
      const body = rows.filter((r) => !TABLE_SEP_RE.test(r)).map(cells);
      if (body.length) {
        const [head, ...rest] = body;
        out.push(
          `<div class="md-table"><table><thead><tr>${head.map((c) => `<th scope="col">${inline(c)}</th>`).join('')}</tr></thead><tbody>${rest
            .map((r) => `<tr>${r.map((c, j) => (j === 0 ? `<th scope="row">${inline(c)}</th>` : `<td>${inline(c)}</td>`)).join('')}</tr>`)
            .join('')}</tbody></table></div>`,
        );
      }
      continue;
    }
    if ((m = line.match(/^\s*>\s?(.*)$/))) {
      flush();
      const quote = [m[1]];
      while (i + 1 < lines.length && /^\s*>/.test(lines[i + 1])) quote.push(lines[++i].replace(/^\s*>\s?/, ''));
      out.push(`<blockquote>${quote.map(inline).join('<br>')}</blockquote>`);
      continue;
    }
    if ((m = line.match(BULLET_RE))) {
      flushPara();
      const ordered = /^\s*\d/.test(line);
      const isSub = SUB_BULLET_RE.test(line) && list && list.items.length;
      if (isSub) {
        list.items[list.items.length - 1].sub.push(inline(m[2]));
        continue;
      }
      if (list && list.ordered !== ordered) flushList();
      if (!list) list = { ordered, items: [] };
      list.items.push({ html: inline(m[2]), sub: [] });
      continue;
    }
    // 清單項目下面縮排嘅續行
    if (list && /^\s{2,}\S/.test(line) && !para.length) {
      const last = list.items[list.items.length - 1];
      if (last.sub.length) last.sub[last.sub.length - 1] += `<br>${inline(line.trim())}`;
      else last.html += `<br>${inline(line.trim())}`;
      continue;
    }
    flushList();
    para.push(line.trim());
  }
  flush();
  return out.join('\n');
}

/** 由 Markdown 抽第一段純文字（列表頁摘要用）。 */
export function markdownSummary(source, max = 60) {
  const text = String(source ?? '')
    .replace(INVISIBLE, '')
    .split('\n')
    .map((l) => l.trim())
    .find((l) => l && !/^(#|>|\||-{3,}|\*{3,})/.test(l));
  if (!text) return '';
  const plain = text.replace(/^(?:[-*+•●○◦▪]|\d+[.、)）])\s+/u, '').replace(/\*\*|__/g, '');
  return plain.length > max ? `${plain.slice(0, max)}…` : plain;
}
