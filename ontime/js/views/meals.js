import { photoImportControl, renderPhotoPanel } from '../meal-photo-share.js';
import { esc, icon, verifyToggle, stateTag } from '../ui.js';
import { dateKey, fmtTime, wdOf, fmtMD, wdOfKey, toDateInput, toTimeInput, MIN, HOUR, fromInputs, normTime } from '../time.js';
import { mealAutoWorkday, sessionsOfWorkday, frequentMealValues, timeOnWorkday, lastMeal, workdayIndex } from '../logic.js';
import { pageHead, dayNav, workdayField, workdayPreview } from './shared.js';

function chips(values, field) {
  if (!values.length) return '';
  return `<div class="chips" role="group" aria-label="最近常${field === 'name' ? '吃' : '去'}">${values.map((v) => `<button type="button" class="chip-btn" data-action="meal-fill" data-field="${field}" data-value="${esc(v)}">${esc(v)}</button>`).join('')}</div>`;
}

// 用餐表單：新增（頁面上、補登面板裡）和修改（面板）共用。
// 所有欄位先看草稿（ui.drafts[key]）：加相片、同步、重畫、切換分頁都不會清空未儲存的輸入。
// wd：補登面板頂部揀的工作日（新增時用）。修改一餐時會出「歸屬工作日」欄，可以改或「改返自動」。
export function mealForm({ data, now, ui, meal = null, key, defaultStart, inSheet = false, wd = null }) {
  const favNames = frequentMealValues(data, 'name');
  const favPlaces = frequentMealValues(data, 'place');
  const dr = ui.drafts?.[key] || {};
  const m = meal || {};
  const v = (k, fallback) => (k in dr ? dr[k] : fallback);
  const start = m.start ?? defaultStart ?? now;
  const date = v('date', toDateInput(start));
  const startT = v('start', toTimeInput(start));
  const endT = v('end', m.end ? toTimeInput(m.end) : '');
  const confirmed = v('confirmed', m.confirmed === false ? '0' : '1');
  const name = v('name', m.name || '');
  const place = v('place', m.place || '');
  const note = v('note', m.note || '');
  const verified = v('verified', !!m.verified?.start);
  const photo = 'photo' in dr ? dr.photo : m.photo ?? null;
  const t = fromInputs(date, normTime(startT) || '');
  // 歸屬工作日：sheet = 跟補登面板頂部；auto／manual = 修改一餐時嘅欄位狀態；冇 = 一律自動。
  const auto = t != null ? mealAutoWorkday({ start: t }, data, now) : null;
  const wdMode = meal ? v('wdMode', meal.workdayManual && meal.workdayDate ? 'manual' : 'auto') : wd ? 'sheet' : '';
  const wdValue = meal ? v('wd', wdMode === 'manual' ? meal.workdayDate : auto) : wd;
  const wdField = wdMode ? workdayField({ mode: wdMode, value: wdValue }) : '';
  // 新增時只顯示日期和開始時間；其他全部收入「更多」。修改一餐，或者已經填過其他欄位，才預設展開。
  const openMore = !!meal || name || place || note || photo || endT || confirmed === '0' || verified;
  const hasDraft = Object.keys(dr).length > 0;
  const foot = meal
    ? `<div class="sheet-foot"><button class="btn btn-meal btn-block btn-lg" type="submit" name="after" value="close">儲存修改</button></div>
      <button type="button" class="btn btn-text-danger btn-block" data-action="meal-delete" data-id="${esc(m.id)}">刪除這一餐</button>`
    : inSheet
      ? `<div class="sheet-foot btn-pair"><button class="btn btn-line btn-lg" type="submit" name="after" value="stay">儲存並繼續</button><button class="btn btn-ink btn-lg" type="submit" name="after" value="close">儲存並關閉</button></div>`
      : `<button class="btn btn-meal btn-block" type="submit">儲存這一餐</button>`;
  return `<form class="form" data-form="meal" data-draft="${esc(key)}">
      <input type="hidden" name="id" value="${esc(m.id || '')}">
      <div class="field-pair"><label class="field"><span>日期</span><input type="date" name="date" value="${esc(date)}" required></label>
      <label class="field"><span>開始</span><input type="time" name="start" value="${esc(startT)}" required></label></div>
      ${wdField}
      <div class="cross-note" data-meal-preview data-wd-preview aria-live="polite">${mealPreview(data, t, now, wdMode ? { wd: wdValue, mode: wdMode } : {})}</div>
        <div class="field-pair"><div class="stack-tight"><label class="field"><span>餐點</span><input name="name" value="${esc(name)}" placeholder="例如：便當"></label>${chips(favNames, 'name')}</div>
        <div class="stack-tight"><label class="field"><span>地點</span><input name="place" value="${esc(place)}" placeholder="例如：公司休息室"></label>${chips(favPlaces, 'place')}</div></div>
      <details class="more"${openMore ? ' open' : ''}><summary>更多：結束、狀態、相片</summary>
        <div class="field-pair"><label class="field"><span>結束（可空白）</span><input type="time" name="end" value="${esc(endT)}"></label>
        <label class="field"><span>狀態</span><select name="confirmed"><option value="1"${confirmed !== '0' ? ' selected' : ''}>已經吃了</option><option value="0"${confirmed === '0' ? ' selected' : ''}>只是計畫</option></select></label></div>
        ${verifyToggle(verified)}
        <label class="field"><span>備註</span><textarea name="note" rows="2">${esc(note)}</textarea></label>
        <div class="photo-field">
          ${photo ? `<img class="photo-preview" src="${esc(photo)}" alt="這一餐的相片">` : `<span class="photo-empty">${icon('camera', 22)}</span>`}
          <div class="btn-wrap"><label class="btn btn-line btn-sm file-btn">${icon('camera', 16, 2)}影相<input type="file" accept="image/*" capture="environment" data-action="meal-photo" hidden></label><label class="btn btn-line btn-sm file-btn">${icon('upload', 16, 2)}${photo ? '換張相' : '揀相'}<input type="file" accept="image/*" data-action="meal-photo" hidden></label>${photo ? '<button type="button" class="btn btn-line btn-sm" data-action="meal-photo-remove">移除</button>' : ''}</div>
          <span class="fine">相片會先在裝置上縮小，跟這一餐一起保存。</span>
          ${meal && photo && !name ? `<button type="button" class="btn btn-line btn-sm" data-photo-command="vision" data-photo-id="${esc(m.id)}">AI 認菜（可選）</button>` : ''}
        </div>
      </details>
      ${foot}
      ${!meal && hasDraft ? `<button type="button" class="btn btn-text btn-block" data-action="draft-clear" data-key="${esc(key)}">清除未儲存的內容</button>` : ''}
      <p class="fine center">工作中用餐也可以儲存，不會改動出勤、休息或薪資。</p>
    </form>`;
}

// 「會存成 週四 10/29 10:10 · 歸屬 週三 10/28 工作日（手動指定）」：補舊日的餐時一眼看到日期和歸屬。
// mode：sheet／manual 用 wd（同自動一樣就唔算手動）；auto 或冇就用自動推算。
export function mealPreview(data, t, now, { wd = null, mode = '' } = {}) {
  if (t == null || Number.isNaN(t)) return '';
  const auto = mealAutoWorkday({ start: t }, data, now);
  const wk = (mode === 'sheet' || mode === 'manual') && wd ? wd : auto;
  return workdayPreview(t, wk, auto) + (t > now ? ' · 未到時間，會儲存為用餐計畫' : '');
}

// 「之後的計畫」：一張卡，每餐一行（約 52px）：時間 · 名稱 · ⋯。頭 5 個直接顯示，其餘收入「之後再有 N 個」。
// ⋯ 打開嘅狀態記喺 ui.rowMenu，每分鐘重畫都唔會自己收埋。
export const PLAN_SHOW = 5;
function planCard(list, ui) {
  const row = (m) => {
    const name = esc(m.name || '用餐');
    const key = `meal:${m.id}`;
    const open = ui.rowMenu === key;
    const menuId = `pm-${esc(m.id)}`;
    return `<li class="plan-row${open ? ' is-open' : ''}"><div class="plan-line">
      <button type="button" class="plan-main" data-action="meal-open" data-id="${esc(m.id)}" aria-label="修改計畫：${name} ${wdOf(m.start)} ${fmtMD(dateKey(m.start))} ${fmtTime(m.start)}">
        <span class="plan-when"><strong>${fmtTime(m.start)}</strong><small>${wdOf(m.start)} ${fmtMD(dateKey(m.start))}</small></span>
        <span class="plan-what"><strong>${name}</strong>${m.place ? `<small>${esc(m.place)}</small>` : ''}</span></button>
      <button type="button" class="icon-btn plan-more" data-action="row-menu" data-key="${esc(key)}" aria-expanded="${open}"${open ? ` aria-controls="${menuId}"` : ''} aria-label="${name} ${fmtTime(m.start)}：更多">${icon('more', 20, 3)}</button></div>
      ${open ? `<div class="plan-acts" id="${menuId}" role="group" aria-label="${name} ${fmtTime(m.start)}">
        <button type="button" class="btn btn-soft btn-sm" data-action="meal-confirm" data-now="1" data-id="${esc(m.id)}">提早確認（記低現在）</button>
        <button type="button" class="btn btn-line btn-sm" data-action="meal-open" data-id="${esc(m.id)}">改時間</button>
        <button type="button" class="btn btn-text-danger btn-sm" data-action="meal-delete" data-id="${esc(m.id)}">取消這個計畫</button></div>` : ''}</li>`;
  };
  const shown = list.slice(0, PLAN_SHOW);
  const rest = list.slice(PLAN_SHOW);
  const restOpen = ui.mealPlansMore || rest.some((m) => ui.rowMenu === `meal:${m.id}`);
  const more = rest.length ? `<details class="plan-more-fold" data-pref="mealPlansMore"${restOpen ? ' open' : ''}><summary>之後再有 ${rest.length} 個</summary><ul class="plan-rows">${rest.map(row).join('')}</ul></details>` : '';
  return `<section class="card card-flush plan-card" aria-label="之後的計畫"><div class="card-head"><div><h2 class="card-title">之後的計畫</h2><span class="muted small">未到時間；到咗先問你食咗未</span></div><span class="count-pill">${list.length} 個</span></div>
    <ul class="plan-rows">${shown.map(row).join('')}</ul>${more}</section>`;
}

export function mealsView(ctx) {
  const { data, now, ui } = ctx;
  const wd = ctx.wd;
  const idx = workdayIndex(data, now);
  const meals = data.meals.filter((m) => idx.mealWorkday(m) === wd).sort((a, b) => a.start - b.start);
  // 計畫餐（未確認）分兩種：
  // - 到咗時間（3 個鐘內）：大卡問「吃了沒？」，掣同今天頁一樣（已經吃了／沒有吃／改時間）。
  // - 未到時間：唔用大掣問（未發生嘅事唔使問），收埋喺「之後的計畫」一張卡，每餐一行；
  //   ⋯ 入面有「提早確認（記低現在）」「改時間」「取消這個計畫」，功能一樣都冇少。
  const pending = data.meals.filter((m) => !m.confirmed && m.start >= now - 3 * HOUR).sort((a, b) => a.start - b.start);
  const due = pending.filter((m) => m.start <= now);
  const upcoming = pending.filter((m) => m.start > now);
  const sessions = sessionsOfWorkday(data, wd);
  const dueHTML = due.map((m) => {
    const name = esc(m.name || '用餐');
    return `<section class="card card-suggest" aria-label="${name} ${fmtTime(m.start)} 吃了沒？"><div class="card-head"><span class="eyebrow c-meal">計畫 · 未確認</span><span class="muted small">${wdOf(m.start)} ${fmtMD(dateKey(m.start))}</span></div>
    <strong class="suggest-title">${name} ${fmtTime(m.start)} 吃了沒？</strong>
    <div class="btn-pair"><button type="button" class="btn btn-ink" data-action="meal-confirm" data-id="${esc(m.id)}" aria-label="${name}已經吃了">已經吃了</button><button type="button" class="btn btn-line" data-action="meal-delete" data-id="${esc(m.id)}" aria-label="${name}沒有吃">沒有吃</button></div>
    <button type="button" class="link-inline suggest-link" data-action="meal-open" data-id="${esc(m.id)}">時間唔啱？改時間</button></section>`;
  }).join('');
  const upcomingHTML = upcoming.length ? planCard(upcoming, ui) : '';
  const shownMeals = meals.filter((m) => m.confirmed || m.start <= now);
  const futureCount = meals.length - shownMeals.length;
  // 點整筆就打開修改；刪除放在修改面板裡（次要動作）。時間、內容、相片固定在同一位置。
  const list = shownMeals.map((m) => {
    const during = sessions.some((s) => m.start >= s.start && m.start <= (s.end ?? now));
    const fresh = ui.flash === `meal:${m.id}`;
    const overdue = !m.confirmed && m.start < now - 3 * HOUR && now - m.start <= 48 * HOUR;
    return `<li class="${fresh ? 'is-flash' : ''}"><button type="button" class="rec-row meal-row" data-action="meal-open" data-id="${esc(m.id)}" aria-label="修改這一餐：${esc(m.name || '用餐')} ${wdOf(m.start)} ${fmtTime(m.start)}">
      <span class="rec-date"><strong>${fmtTime(m.start)}</strong><small>${m.end ? `至 ${fmtTime(m.end)}` : wdOf(m.start)}</small></span>
      <span class="rec-span"><strong>${esc(m.name || '用餐')}</strong><small>${[m.place, m.note].filter(Boolean).map(esc).join(' · ') || `${wdOf(m.start)} ${fmtMD(dateKey(m.start))}`}</small>
        <span class="rec-tags">${m.workdayManual && m.workdayDate ? `<span class="chip chip-soft">手動歸屬</span>` : ''}${m.confirmed ? '' : overdue ? '<span class="chip chip-plan is-overdue">已過時間 · 未確認</span>' : stateTag('plan')}${during ? '<span class="chip chip-work">工作中</span>' : ''}${fresh ? '<span class="saved-tag" role="status">已更新</span>' : ''}</span></span>
      ${m.photo ? `<img class="rec-photo" src="${esc(m.photo)}" alt="">` : `<span class="rec-photo is-empty" aria-hidden="true">${icon('meal', 18)}</span>`}
    </button></li>`;
  }).join('');
  const futureHint = futureCount ? `<p class="fine meal-wd-future">這個工作日另有 ${futureCount} 個未到時間的計畫（見下方「之後的計畫」）</p>` : '';
  const listHTML = `${dayNav('wd-shift', `${wdOfKey(wd)}工作日 · ${fmtMD(wd)}`, `${shownMeals.length} 餐 · 點一餐可以修改`)}${list ? `<section class="card card-flush"><ul class="rec-list">${list}</ul>${futureHint}</section>` : `<div class="card"><p class="muted">${futureCount ? `這個工作日還沒有已用餐紀錄；另有 ${futureCount} 個未到時間的計畫（見下方「之後的計畫」）。` : '這個工作日還沒有用餐紀錄。'}</p></div>`}`;
  const hasDraft = Object.keys(ui.drafts?.['meal:new'] || {}).length > 0;
  const openFill = ui.mealFill || hasDraft;
  const formBody = mealForm({ data, now, ui, key: 'meal:new', defaultStart: timeOnWorkday(data, wd, now) });
  const form = ctx.isDesktop
    ? `<section class="card" aria-label="補記或安排一餐"><div class="card-head"><div><h2 class="card-title">補記或安排一餐</h2><span class="muted small">啱啱食完用上面的掣就得；這裡補舊的或者安排之後的</span></div></div>${formBody}</section>`
    : `<details class="card card-fold" aria-label="補記或安排一餐" data-pref="mealFill"${openFill ? ' open' : ''}><summary><div><h2 class="card-title">補記或安排一餐</h2><span class="muted small">啱啱食完用上面掣；這裡補舊餐或者安排下一餐</span></div></summary><div class="card-fold-body">${formBody}</div></details>`;
  // 手機：到時間嘅計畫 → 呢個工作日嘅紀錄 → 之後的計畫 → 補記表單（第一屏睇到真正嘅紀錄）。
  // 電腦：左邊到時間嘅計畫＋紀錄；右邊之後的計畫＋表單。
  const body = ctx.isDesktop
    ? `<div class="grid-2-1"><div class="stack">${dueHTML}${listHTML}</div><div class="stack">${upcomingHTML}${form}</div></div>`
    : `${dueHTML}${listHTML}${upcomingHTML}${form}`;
  // 頁頂：上一餐幾耐之前（大數字），一撳記低現在。超過 6 個鐘轉紅提你。
  const lm = lastMeal(data, now);
  const ago = lm ? `${Math.floor(lm.ms / HOUR)}<small>h</small> ${String(Math.floor((lm.ms % HOUR) / MIN)).padStart(2, '0')}<small>m</small>` : '—';
  const quick = `<section class="card meal-hero${lm && lm.ms >= 6 * HOUR ? ' is-long' : ''}" aria-label="一撳記一餐">
    <div class="sh-top"><span class="sh-label">${lm ? '距離上一餐' : '還沒有用餐紀錄'}</span><span class="sh-big">${ago}</span>
      ${lm ? `<span class="sh-sub">${esc(lm.meal.name || '用餐')} · ${wdOf(lm.at)} ${fmtMD(dateKey(lm.at))} ${fmtTime(lm.at)} <button type="button" class="link-inline" data-action="meal-quick-open" data-id="${esc(lm.meal.id)}" aria-label="修改上一餐的時間">改時間</button></span>` : '<span class="sh-sub">食完撳下面個掣，就會記低時間</span>'}</div>
    <button type="button" class="btn btn-meal btn-block btn-lg" data-action="quick-meal">食咗飯 · 記低現在</button>
    ${photoImportControl()}</section>`;
  return `${pageHead('用餐', '啱啱食完一撳就記，其他之後先加')}${renderPhotoPanel(ui.photoShare)}${quick}${body}`;
}
