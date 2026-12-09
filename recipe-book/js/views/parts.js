// 各頁共用嘅小部件：相片、食譜卡、時間份量、最愛按鈕、頁頭、空白提示、篩選藥丸。
import { html, raw, cls } from '../dom.js';
import { L } from '../i18n.js';
import { icon } from '../icons.js';
import { photoURL } from '../store.js';
import { escapeHtml } from '../lib/text.js';
import { totalMinutes, minutesLabel, difficultyLabel } from '../lib/recipe.js';

/** 相片；冇相就顯示字牌（釉色底＋一隻大字）。 */
export function photo(item, { size = 'sm', eager = false, alt = '', cls: extra = '', glaze, mark } = {}) {
  const url = photoURL(item?.photo, size);
  if (url) {
    return html`<img class=${cls('photo', extra)} src=${url} alt=${alt} loading=${eager ? 'eager' : 'lazy'} decoding="async" width="600" height="450" fetchpriority=${eager ? 'high' : null}>`;
  }
  const g = glaze || item?.glaze || 'cobalt';
  const ch = mark || item?.mark || [...String(item?.name || item?.title || '食')][0];
  return html`<div class=${cls('photo', 'tile', `glaze-${g}`, extra)} role=${alt ? 'img' : null} aria-label=${alt || null} aria-hidden=${alt ? null : 'true'}><span>${ch}</span></div>`;
}

/** 「約 45 分鐘」「2 人份」：每項有自己嘅圖示，唔用中間點串埋。 */
export function metaRow(r, { difficulty = false, servings } = {}) {
  const min = totalMinutes(r);
  return html`<ul class="meta">
    ${min ? html`<li>${icon('clock')}<span>${L(`約 ${minutesLabel(min)}`, `About ${minutesLabel(min)}`)}</span></li>` : ''}
    <li>${icon('people')}<span>${L(`${servings || r.servings} 人份`, `Serves ${servings || r.servings}`)}</span></li>
    ${difficulty ? html`<li>${icon('flame')}<span>${difficultyLabel(r.difficulty)}</span></li>` : ''}
  </ul>`;
}

/** 「♡ 加入最愛」藥丸按鈕（跟用戶畀嘅參考截圖）；variant 'icon' 淨係心形，放喺相片上面。 */
export function favButton(r, { variant = 'pill' } = {}) {
  const on = Boolean(r.favorite);
  if (variant === 'icon') {
    return html`<button type="button" class=${cls('fav-icon', on && 'on')} data-act="fav" data-id=${r.id} aria-pressed=${on ? 'true' : 'false'} aria-label=${L('加入最愛', 'Favourite')}>${icon(on ? 'heartFill' : 'heart')}</button>`;
  }
  return html`<button type="button" class=${cls('fav-pill', on && 'on')} data-act="fav" data-id=${r.id} aria-pressed=${on ? 'true' : 'false'}>${icon(on ? 'heartFill' : 'heart')}<span>${on ? L('已加入最愛', 'Favourited') : L('加入最愛', 'Favourite')}</span></button>`;
}

/** 食譜卡：相片在上，宋體菜名，一行簡介，時間、份量，最愛按鈕。成張卡撳落去都會開食譜。 */
export function recipeCard(r, { eager = false, extra = '', level = 3 } = {}) {
  const H = level === 2 ? 'h2' : 'h3';
  return html`<article class="card" data-key=${`card-${r.id}`}>
    <div class="card-photo">${photo(r, { eager })}</div>
    <div class="card-body">
      <${H} class="card-title"><a class="card-link" href=${`#/recipe/${r.id}`}>${r.title}</a></${H}>
      ${r.summary ? html`<p class="card-summary">${r.summary}</p>` : ''}
      ${extra}
      ${metaRow(r)}
      ${favButton(r)}
    </div>
  </article>`;
}

/** 橫向捲動用嘅細卡（今日頁）。 */
export function miniCard(r) {
  const min = totalMinutes(r);
  return html`<li class="mini" data-key=${`mini-${r.id}`}>
    <a class="mini-link" href=${`#/recipe/${r.id}`}>
      <span class="mini-photo">${photo(r)}</span>
      <span class="mini-title">${r.title}</span>
      ${min ? html`<span class="mini-meta">${icon('clock')}${L(`約 ${minutesLabel(min)}`, `${minutesLabel(min)}`)}</span>` : ''}
    </a>
  </li>`;
}

/** 頁頭：標題＋右邊按鈕；back 係冇上一頁時返去嘅地方。 */
export function pageHead(title, { sub = '', actions = '', back = null } = {}) {
  return html`<header class="page-head">
    ${back ? html`<button type="button" class="icon-btn back-btn" data-act="back" data-fallback=${back} aria-label=${L('返回', 'Back')}>${icon('back')}</button>` : ''}
    <div class="page-head-text">
      <h1 class="page-title" id="page-title" tabindex="-1">${title}</h1>
      ${sub ? html`<p class="page-sub">${sub}</p>` : ''}
    </div>
    ${actions ? html`<div class="page-actions">${actions}</div>` : ''}
  </header>`;
}

/** 空白提示：講清楚發生乜事、下一步做乜。 */
export function emptyState({ title, body = '', action = '' }) {
  return html`<div class="empty">
    <p class="empty-title">${title}</p>
    ${body ? html`<p class="empty-body">${body}</p>` : ''}
    ${action ? html`<div class="empty-action">${action}</div>` : ''}
  </div>`;
}

const dataAttrs = (data) =>
  raw(
    Object.entries(data)
      .filter(([, v]) => v != null)
      .map(([k, v]) => ` data-${k}="${escapeHtml(v)}"`)
      .join(''),
  );

/** 篩選藥丸：有 href 就係連結（換頁），冇就係 toggle 按鈕。 */
export function chip(label, { pressed = false, act = null, data = {}, iconName = '', link = '' } = {}) {
  const inner = html`${iconName ? icon(iconName) : ''}<span>${label}</span>`;
  if (link) return html`<a class=${cls('chip', pressed && 'on')} href=${link} aria-current=${pressed ? 'true' : null}>${inner}</a>`;
  return html`<button type="button" class=${cls('chip', pressed && 'on')} data-act=${act} aria-pressed=${pressed ? 'true' : 'false'}${dataAttrs(data)}>${inner}</button>`;
}

export { dataAttrs };
