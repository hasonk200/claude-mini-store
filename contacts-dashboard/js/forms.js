// 表格同對話框：聯絡人、記一筆、匯入預覽、還原、匯出、分享、群組顏色、合併、快捷鍵。
import { esc, avatar, groupDot, openSheet, toast, confirmBox, openMenu, copyText } from './ui.js';
import { icon } from './icons.js';
import {
  CADENCES, cadenceLabel, dayKey, fromDayKey, addDays, startOfDay, fmtDate, relDay, spanText, isLeap,
  searchScore, phoneKey, norm, planImport,
} from './logic.js';
import { PHONE_LABELS, EMAIL_LABELS, GROUP_LIMIT } from './model.js';
import { parseVCards, decodeFile, toVCard } from './vcard.js';
import { parseCSV, csvToContacts, contactsToCSV } from './csv.js';
import { store } from './store.js';
import * as A from './actions.js';
import { LOG_META } from './views/overview.js';
import { pickFile, saveFile, fmtSize, shrinkImage } from './files.js';

let seq = 0;
const groupNames = (ctx, c) => c.groups.map((id) => ctx.groupMap.get(id)?.name).filter(Boolean);
const snap = (form) => JSON.stringify([...new FormData(form).entries()]);

export function undoToast(text) {
  toast(text, { action: { label: '復原', run: () => { const l = A.undo(); toast(l ? `已復原：${l}` : '冇嘢可以復原'); } } });
}

// ---------- 新增／編輯聯絡人 ----------
const DAYS_IN = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const daysIn = (m, y) => (m === 2 && y && !isLeap(y) ? 28 : DAYS_IN[m - 1] || 31);

function labelSelect(labels, cur, aria) {
  const opts = !cur || labels.includes(cur) ? labels : [cur, ...labels];
  return `<select aria-label="${aria}">${opts.map((l) => `<option${l === cur ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
}
function multiRow(kind, item = { label: '', value: '' }) {
  const phone = kind === 'phones';
  return `<div class="mrow">
    ${labelSelect(phone ? PHONE_LABELS : EMAIL_LABELS, item.label, phone ? '電話類別' : '電郵類別')}
    <input name="${phone ? 'phone' : 'email'}" type="${phone ? 'tel' : 'email'}" inputmode="${phone ? 'tel' : 'email'}" autocomplete="off" value="${esc(item.value)}" placeholder="${phone ? '電話號碼' : '電郵地址'}" aria-label="${phone ? '電話號碼' : '電郵地址'}" maxlength="120">
    <button type="button" class="icon-btn" data-remove aria-label="${phone ? '移除呢個電話' : '移除呢個電郵'}">${icon('x', 18)}</button>
  </div>`;
}

function dupOf(ctx, selfId, { name, phones, emails }) {
  const pk = phones.map(phoneKey).filter(Boolean);
  const ek = emails.map(norm).filter((e) => e.includes('@'));
  const nk = norm(name).replace(/\s+/g, '');
  for (const c of ctx.contacts) {
    if (c.id === selfId) continue;
    if (pk.length && c.phones.some((p) => pk.includes(phoneKey(p.value)))) return { c, why: '電話' };
    if (ek.length && c.emails.some((e) => ek.includes(norm(e.value)))) return { c, why: '電郵' };
    if (nk && norm(c.name).replace(/\s+/g, '') === nk) return { c, why: '名' };
  }
  return null;
}

export function openContactForm(ctx, c = null, { onSaved } = {}) {
  const isNew = !c;
  const v = c ? structuredClone(c) : { name: '', nick: '', org: '', title: '', phones: [], emails: [], address: '', bday: null, groups: [], fav: false, cadence: 0, notes: '' };
  const fid = `cf${++seq}`;
  const oldPhoto = c?.photo ? ctx.photos.get(c.id) || null : null;
  let photo; // undefined：冇改；null：移除；字串：新相
  const curPhoto = () => (photo === undefined ? oldPhoto : photo);
  const avInner = () => (curPhoto() ? `<img src="${esc(curPhoto())}" alt="">` : `${icon('image', 26)}<span>加相片</span>`);
  const cads = CADENCES.some((k) => k.days === (v.cadence || 0)) ? CADENCES : [...CADENCES, { days: v.cadence, label: cadenceLabel(v.cadence) }];
  const Y = ctx.now.getFullYear();
  const body = `<form class="cform" id="${fid}" novalidate autocomplete="off">
    <div class="cf-top">
      <div class="cf-photo">
        <button type="button" class="cf-av" data-photo aria-label="${oldPhoto ? '換相片' : '加相片'}">${avInner()}</button>
        <button type="button" class="link cf-rm" data-photo-rm ${oldPhoto ? '' : 'hidden'}>移除相片</button>
      </div>
      <div class="cf-names">
        <label class="fld"><span class="fld-k">名字</span><input name="name" value="${esc(v.name)}" maxlength="120" required aria-describedby="${fid}-ne" enterkeyhint="next"></label>
        <p class="err" id="${fid}-ne" hidden></p>
        <label class="fld"><span class="fld-k">暱稱 <small>聯絡圈會用一兩個字嘅暱稱</small></span><input name="nick" value="${esc(v.nick)}" maxlength="60"></label>
      </div>
    </div>
    <p class="dup" data-dup hidden></p>
    <fieldset class="fs"><legend>電話</legend>
      <div class="multi" data-multi="phones">${(v.phones.length ? v.phones : [{ label: PHONE_LABELS[0], value: '' }]).map((p) => multiRow('phones', p)).join('')}</div>
      <button type="button" class="link add-row" data-add="phones">${icon('plus', 16)}加多個電話</button>
    </fieldset>
    <fieldset class="fs"><legend>電郵</legend>
      <div class="multi" data-multi="emails">${(v.emails.length ? v.emails : [{ label: EMAIL_LABELS[0], value: '' }]).map((e) => multiRow('emails', e)).join('')}</div>
      <button type="button" class="link add-row" data-add="emails">${icon('plus', 16)}加多個電郵</button>
      <p class="err" id="${fid}-ee" hidden></p>
    </fieldset>
    <div class="two">
      <label class="fld"><span class="fld-k">公司</span><input name="org" value="${esc(v.org)}" maxlength="120"></label>
      <label class="fld"><span class="fld-k">職位</span><input name="title" value="${esc(v.title)}" maxlength="120"></label>
    </div>
    <label class="fld"><span class="fld-k">地址</span><textarea name="address" rows="2" maxlength="400">${esc(v.address)}</textarea></label>
    <fieldset class="fs"><legend>生日</legend>
      <div class="bday">
        <select name="bm" aria-label="月"><option value="">月</option>${Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}"${v.bday?.m === i + 1 ? ' selected' : ''}>${i + 1} 月</option>`).join('')}</select>
        <select name="bd" aria-label="日"><option value="">日</option>${Array.from({ length: 31 }, (_, i) => `<option value="${i + 1}"${v.bday?.d === i + 1 ? ' selected' : ''}>${i + 1} 日</option>`).join('')}</select>
        <input name="by" inputmode="numeric" maxlength="4" placeholder="年份（可以唔填）" aria-label="出生年份，可以唔填" value="${v.bday?.y || ''}">
      </div>
      <p class="err" id="${fid}-be" hidden></p>
    </fieldset>
    <fieldset class="fs"><legend>群組</legend>
      ${ctx.groups.length ? `<div class="gpick">${ctx.groups.map((g) => `<label class="chip chip-check"><input type="checkbox" name="groups" value="${esc(g.id)}"${v.groups.includes(g.id) ? ' checked' : ''}>${groupDot(g)}${esc(g.name)}</label>`).join('')}</div>` : '<p class="fine">未有群組，可以喺「設定」加。</p>'}
    </fieldset>
    <fieldset class="fs"><legend>保持聯絡</legend>
      <div class="segs segs-wrap">${cads.map((k) => `<label class="seg"><input type="radio" name="cadence" value="${k.days}"${(v.cadence || 0) === k.days ? ' checked' : ''}>${esc(k.label)}</label>`).join('')}</div>
      <p class="fine">揀咗之後，過咗時間未聯絡就會喺「跟進」提你。</p>
    </fieldset>
    <label class="check"><input type="checkbox" name="fav"${v.fav ? ' checked' : ''}><span>加星號，排喺名單最頂</span></label>
    <label class="fld"><span class="fld-k">備註</span><textarea name="notes" rows="3" maxlength="4000" placeholder="例如：鍾意食辣、個女叫 Mia、四月搬屋">${esc(v.notes)}</textarea></label>
  </form>`;
  let start = '';
  let goTo = null;
  const s = openSheet({
    title: isNew ? '新增聯絡人' : `編輯 ${esc(v.name)}`,
    body,
    size: 'l',
    foot: `<button type="button" class="btn btn-ghost" data-close>取消</button><button type="submit" form="${fid}" class="btn btn-primary">${isNew ? '加入' : '儲存'}</button>`,
    initialFocus: isNew ? 'input[name=name]' : undefined,
    isDirty: () => photo !== undefined || snap(form) !== start,
    onClose: () => { if (goTo) location.hash = `contact-${goTo}`; },
  });
  const form = s.el.querySelector('form');
  start = snap(form);
  const $ = (sel) => form.querySelector(sel);
  const showErr = (id, text, focusEl) => {
    const p = form.querySelector(`#${fid}-${id}`);
    p.textContent = text; p.hidden = !text;
    if (text && focusEl) { focusEl.focus(); focusEl.setAttribute('aria-invalid', 'true'); }
  };
  const rows = (kind) => [...form.querySelectorAll(`[data-multi=${kind}] .mrow`)].map((r) => ({ label: r.querySelector('select').value, value: r.querySelector('input').value.trim() })).filter((x) => x.value);
  const fixDays = () => {
    const m = +$('[name=bm]').value, y = +$('[name=by]').value || 0;
    const max = m ? daysIn(m, y >= 1900 ? y : 0) : 31;
    for (const o of $('[name=bd]').options) if (o.value) o.disabled = +o.value > max;
  };
  fixDays();
  let dupTimer = null;
  const checkDup = () => {
    clearTimeout(dupTimer);
    dupTimer = setTimeout(() => {
      const d = dupOf(ctx, c?.id, { name: $('[name=name]').value, phones: rows('phones').map((p) => p.value), emails: rows('emails').map((e) => e.value) });
      const box = $('[data-dup]');
      box.hidden = !d;
      box.innerHTML = d ? `${icon('alert', 18)}<span>同「${esc(d.c.name)}」嘅${d.why}一樣，可能係同一個人。</span><button type="button" class="link" data-go="${esc(d.c.id)}">睇吓佢</button>` : '';
    }, 250);
  };

  form.addEventListener('input', (e) => {
    goTo = null;
    if (e.target.name === 'name' && e.target.value.trim()) { showErr('ne', ''); e.target.removeAttribute('aria-invalid'); }
    if (['name', 'phone', 'email'].includes(e.target.name)) checkDup();
    if (e.target.name === 'by') fixDays();
  });
  form.addEventListener('change', (e) => { if (e.target.name === 'bm') fixDays(); });
  form.addEventListener('click', async (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    if (t.dataset.add) {
      const box = form.querySelector(`[data-multi=${t.dataset.add}]`);
      box.insertAdjacentHTML('beforeend', multiRow(t.dataset.add));
      box.lastElementChild.querySelector('input').focus();
    } else if ('remove' in t.dataset) {
      const row = t.closest('.mrow');
      const box = row.parentElement;
      if (box.children.length > 1) row.remove(); else row.querySelector('input').value = '';
      box.querySelector('input')?.focus();
      checkDup();
    } else if ('photo' in t.dataset) {
      const file = await pickFile('image/*');
      if (!file) return;
      t.classList.add('busy');
      try {
        photo = await shrinkImage(file, 256);
        t.innerHTML = avInner();
        $('[data-photo-rm]').hidden = false;
      } catch {
        toast('呢張相讀唔到。請揀 JPG 或者 PNG 相片再試。', { tone: 'bad' });
      }
      t.classList.remove('busy');
    } else if ('photoRm' in t.dataset) {
      photo = null;
      $('[data-photo]').innerHTML = avInner();
      t.hidden = true;
      $('[data-photo]').focus();
    } else if (t.dataset.go) {
      goTo = t.dataset.go;
      s.close('nav');
    }
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const name = String(fd.get('name') || '').trim();
    for (const id of ['ne', 'ee', 'be']) showErr(id, '');
    if (!name) { showErr('ne', '要有名字先可以儲存。', $('[name=name]')); return; }
    const emails = rows('emails');
    const badEmail = emails.find((x) => !/^[^\s@]+@[^\s@]+$/.test(x.value));
    if (badEmail) {
      const el = [...form.querySelectorAll('[name=email]')].find((i) => i.value.trim() === badEmail.value);
      showErr('ee', `「${badEmail.value}」唔似電郵地址，要有 @，例如 name@example.com。`, el);
      return;
    }
    const m = +fd.get('bm') || 0, d = +fd.get('bd') || 0;
    const yRaw = String(fd.get('by') || '').trim();
    const y = +yRaw || 0;
    if ((m && !d) || (!m && d)) { showErr('be', '生日要揀齊月同日；唔記得就兩樣都留空。', $(m ? '[name=bd]' : '[name=bm]')); return; }
    if (yRaw && (!/^\d{4}$/.test(yRaw) || y < 1900 || y > Y)) { showErr('be', `年份要係 1900 至 ${Y} 嘅四位數字，或者留空。`, $('[name=by]')); return; }
    if (m && d > daysIn(m, y)) { showErr('be', `${y ? `${y} 年` : ''}${m} 月冇 ${d} 號。`, $('[name=bd]')); return; }
    const input = {
      id: c?.id,
      name,
      nick: String(fd.get('nick') || '').trim(),
      org: String(fd.get('org') || '').trim(),
      title: String(fd.get('title') || '').trim(),
      phones: rows('phones'),
      emails,
      address: String(fd.get('address') || '').trim(),
      bday: m ? { m, d, y } : null,
      groups: fd.getAll('groups').map(String),
      fav: fd.get('fav') === 'on',
      cadence: +fd.get('cadence') || 0,
      notes: String(fd.get('notes') || '').trim(),
    };
    if (!isNew && input.cadence !== (c.cadence || 0)) input.snoozeUntil = 0;
    const id = A.saveContact(input, photo);
    if (!id) { toast('儲存唔到，請再試一次。', { tone: 'bad' }); return; }
    goTo = null;
    s.close('saved');
    onSaved?.(id, isNew);
    undoToast(isNew ? `已加入 ${name}` : `已儲存 ${name}`);
  });
  return s;
}

// ---------- 記一筆 ----------
export function openLogSheet(ctx, { cid = null, type = 'call', log = null } = {}) {
  const editing = !!log;
  let pick = editing ? log.cid : (cid && ctx.byId.has(cid) ? cid : null);
  const today = startOfDay(ctx.now);
  const at0 = editing ? new Date(log.at) : new Date(ctx.now);
  const k0 = dayKey(at0);
  const quick = [['今日', 0], ['尋日', 1], ['前日', 2]].map(([label, n]) => ({ label, key: dayKey(addDays(today, -n)) }));
  const isQuick = quick.some((q) => q.key === k0);
  const fid = `lf${++seq}`;
  const t0 = editing ? log.type : type;

  const options = (q) => {
    let list;
    if (q.trim()) {
      list = ctx.contacts
        .map((c) => [c, searchScore(c, q, groupNames(ctx, c))])
        .filter(([, sc]) => sc > 0)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6)
        .map(([c]) => c);
    } else {
      const due = [...ctx.follow.overdue, ...ctx.follow.soon].map((x) => x.c);
      const recent = [...ctx.last.values()].sort((a, b) => b.at - a.at).map((l) => ctx.byId.get(l.cid)).filter(Boolean);
      list = [...new Set([...due, ...recent, ...ctx.contacts])].slice(0, 6);
    }
    if (!list.length) return `<li class="who-none">${q.trim() ? `搵唔到「${esc(q.trim())}」。試吓打名入面其中一個字。` : '未有聯絡人。'}</li>`;
    return list.map((c) => {
      const st = ctx.stateOf.get(c.id);
      const last = ctx.last.get(c.id);
      const sub = st?.kind === 'overdue' ? `過咗預定時間 ${spanText(st.over)}` : st?.kind === 'soon' ? (st.left === 0 ? '今日到期' : `仲有 ${st.left} 日到期`) : last ? `上次：${relDay(last.at, ctx.now)}` : '未有紀錄';
      return `<li><button type="button" class="who-opt" data-pick="${esc(c.id)}">${avatar(c, ctx.photos, 34)}<span class="who-t"><b>${esc(c.name)}</b><small class="${st?.kind === 'overdue' ? 'st-over' : st?.kind === 'soon' ? 'st-soon' : ''}">${esc(sub)}</small></span></button></li>`;
    }).join('');
  };
  const whoHTML = () => {
    const c = pick && ctx.byId.get(pick);
    if (c) {
      const last = ctx.last.get(c.id);
      return `<div class="who-sel">${avatar(c, ctx.photos, 42)}<span class="who-t"><b>${esc(c.name)}</b><small>${last ? `上次聯絡：${esc(relDay(last.at, ctx.now))}` : '未有紀錄'}</small></span>${editing ? '' : '<button type="button" class="btn btn-sm btn-ghost" data-who-change>換人</button>'}</div>`;
    }
    return `<label class="search"><span class="sr">同邊個聯絡</span>${icon('search', 18)}<input data-who-q type="search" placeholder="同邊個聯絡？打名或者電話" autocomplete="off" enterkeyhint="search"></label>
      <ul class="who-list" data-who-list aria-label="揀聯絡人">${options('')}</ul>`;
  };
  const body = `<form class="lform" id="${fid}" novalidate>
    <div class="who" data-who>${whoHTML()}</div>
    <fieldset class="fs"><legend>點樣聯絡</legend>
      <div class="segs segs-type">${Object.entries(LOG_META).map(([k, m]) => `<label class="seg seg-ic"><input type="radio" name="type" value="${k}"${k === t0 ? ' checked' : ''}>${icon(m.icon, 18)}<span>${m.label}</span></label>`).join('')}</div>
    </fieldset>
    <fieldset class="fs"><legend>幾時</legend>
      <div class="segs segs-when">${quick.map((q) => `<label class="seg"><input type="radio" name="when" value="${q.key}"${q.key === k0 ? ' checked' : ''}>${q.label}</label>`).join('')}<label class="seg"><input type="radio" name="when" value="pick"${isQuick ? '' : ' checked'}>${icon('calendar', 16)}揀日子</label></div>
      <input type="date" name="date" class="date-in" value="${k0}" max="${dayKey(today)}" aria-label="日期"${isQuick ? ' hidden' : ''}>
    </fieldset>
    <label class="fld"><span class="fld-k">傾咗乜 <small>可以唔填</small></span><textarea name="note" rows="3" maxlength="1000" placeholder="例如：佢下個月搬屋，記得問新地址">${esc(log?.note || '')}</textarea></label>
    <p class="err" data-err role="alert" hidden></p>
  </form>`;
  let start = '';
  const s = openSheet({
    title: editing ? '修改紀錄' : '記一筆',
    body,
    size: 'm',
    foot: `<button type="button" class="btn btn-ghost" data-close>取消</button><button type="submit" form="${fid}" class="btn btn-primary">${editing ? '儲存' : '記低'}</button>`,
    // 手機唔好一開就彈鍵盤：建議名單已經喺度，撳一下就揀到
    initialFocus: pick ? (editing ? 'textarea' : 'input[name=type]:checked') : matchMedia('(pointer: fine)').matches ? '[data-who-q]' : undefined,
    isDirty: () => snap(form) !== start || (!editing && pick !== cid && !!pick),
  });
  const form = s.el.querySelector('form');
  start = snap(form);
  const who = form.querySelector('[data-who]');
  const err = (text) => { const p = form.querySelector('[data-err]'); p.textContent = text; p.hidden = !text; };
  const setPick = (id) => {
    pick = id;
    who.innerHTML = whoHTML();
    err('');
    if (pick) form.querySelector('input[name=type]:checked')?.focus();
    else who.querySelector('[data-who-q]')?.focus();
  };
  form.addEventListener('input', (e) => {
    if (e.target.matches('[data-who-q]')) form.querySelector('[data-who-list]').innerHTML = options(e.target.value);
  });
  form.addEventListener('keydown', (e) => {
    if (!e.target.matches('[data-who-q]')) return;
    if (e.key === 'Enter') { e.preventDefault(); const first = form.querySelector('[data-pick]'); if (first) setPick(first.dataset.pick); }
    if (e.key === 'ArrowDown') { e.preventDefault(); form.querySelector('[data-pick]')?.focus(); }
  });
  form.querySelector('[data-who]').addEventListener('keydown', (e) => {
    const opt = e.target.closest('[data-pick]');
    if (!opt || !['ArrowDown', 'ArrowUp'].includes(e.key)) return;
    e.preventDefault();
    const all = [...form.querySelectorAll('[data-pick]')];
    const i = all.indexOf(opt) + (e.key === 'ArrowDown' ? 1 : -1);
    if (i < 0) form.querySelector('[data-who-q]').focus(); else all[Math.min(i, all.length - 1)].focus();
  });
  form.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.pick) setPick(b.dataset.pick);
    if ('whoChange' in b.dataset) setPick(null);
  });
  form.addEventListener('change', (e) => {
    if (e.target.name === 'when') {
      const di = form.querySelector('[name=date]');
      di.hidden = e.target.value !== 'pick';
      if (!di.hidden) { di.focus(); try { di.showPicker?.(); } catch { /* 有啲瀏覽器唔俾 */ } }
    }
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    if (!pick) { err('揀咗同邊個聯絡先可以記低。'); form.querySelector('[data-who-q]')?.focus(); return; }
    const when = String(fd.get('when') || '');
    const key = when === 'pick' ? String(fd.get('date') || '') : when;
    const day = fromDayKey(key, 0);
    if (!day) { err('請揀一個日子。'); form.querySelector('[name=date]').focus(); return; }
    if (day > today) { err('唔可以揀未來嘅日子。記低已經發生咗嘅聯絡就得。'); form.querySelector('[name=date]').focus(); return; }
    let at;
    if (editing && key === k0) at = log.at;
    else if (!editing && key === dayKey(today)) at = Date.now();
    else {
      const base = editing ? new Date(log.at) : new Date();
      day.setHours(base.getHours(), base.getMinutes(), 0, 0);
      at = Math.min(+day, Date.now());
    }
    const t = String(fd.get('type') || 'other');
    const note = String(fd.get('note') || '').trim();
    const ok = editing ? A.updateLog(log.id, { type: t, at, note }) : A.addLog({ cid: pick, type: t, at, note });
    if (!ok) { err('記唔到，請再試一次。'); return; }
    s.close('saved');
    const c = ctx.byId.get(pick);
    if (editing) { undoToast('已修改紀錄'); return; }
    let msg = `已記低：${LOG_META[t].verb(c.name)}`;
    if (c.cadence) msg += `。下次大約 ${fmtDate(addDays(Math.max(at, ctx.last.get(c.id)?.at || 0), c.cadence))}`;
    undoToast(msg);
  });
  return s;
}

// ---------- 匯入 ----------
const ACCEPT = { vcf: '.vcf,.vcard,text/vcard,text/x-vcard', csv: '.csv,text/csv', json: '.json,application/json' };
export const kindOf = (name = '') => (/\.json$/i.test(name) ? 'json' : /\.(csv|txt)$/i.test(name) ? 'csv' : /\.(vcf|vcard)$/i.test(name) ? 'vcf' : '');

export async function startImport(ctx, kind) {
  const file = await pickFile(ACCEPT[kind] || '');
  if (file) await importFromFile(ctx, file, kindOf(file.name) || kind);
}

export async function importFromFile(ctx, file, kind = kindOf(file.name)) {
  if (!kind) { toast('呢種檔案用唔到。請揀 .vcf、.csv 或者備份 .json 檔。', { tone: 'bad', ms: 7000 }); return; }
  if (file.size > 60 * 1024 * 1024) { toast('檔案太大（超過 60 MB）。試吓匯出時唔包相片。', { tone: 'bad' }); return; }
  let text = '';
  try { text = decodeFile(await file.arrayBuffer()); } catch { text = ''; }
  if (!text) { toast('讀唔到呢個檔案。請再揀一次。', { tone: 'bad' }); return; }
  if (kind === 'json') { await restoreFlow(ctx, text); return; }
  let rows = [];
  try { rows = kind === 'csv' ? csvToContacts(parseCSV(text)) : parseVCards(text); } catch { rows = []; }
  if (!rows.length) {
    toast(kind === 'csv' ? '呢個 CSV 入面搵唔到聯絡人。第一行要係欄名，例如「名字」「電話」或者 Name、Phone。' : '呢個檔案入面搵唔到聯絡人。請揀由通訊錄匯出嘅 .vcf 檔。', { tone: 'bad', ms: 8000 });
    return;
  }
  openImportPreview(ctx, planImport(ctx.contacts, rows), file.name);
}

function diffText({ base, next, incs = [] }) {
  const bits = [];
  const np = next.phones.length - base.phones.length;
  const ne = next.emails.length - base.emails.length;
  if (np > 0) bits.push(`${np} 個電話`);
  if (ne > 0) bits.push(`${ne} 個電郵`);
  if (!base.bday && next.bday) bits.push('生日');
  if (!base.address && next.address) bits.push('地址');
  if (!base.org && next.org) bits.push('公司');
  if ((next.notes || '') !== (base.notes || '')) bits.push('備註');
  if (incs.some((i) => i.groupNames?.length)) bits.push('群組');
  if (!base.photo && incs.some((i) => i.photoData)) bits.push('相片');
  return bits.length ? `補返 ${bits.join('、')}` : '補返資料';
}

function openImportPreview(ctx, plan, filename) {
  const { add, update, same } = plan;
  if (!add.length && !update.length) {
    toast(`「${filename}」入面 ${same.length} 位都已經有晒，冇嘢要匯入。`, { ms: 6000 });
    return;
  }
  const sub = (inc) => [inc.phones?.[0]?.value, inc.emails?.[0]?.value, inc.org].filter(Boolean).slice(0, 2).join('，');
  const body = `<dl class="imp-sum">
      <div><dt>新聯絡人</dt><dd>${add.length}</dd></div>
      <div><dt>補返資料</dt><dd>${update.length}</dd></div>
      <div><dt>已經有晒</dt><dd>${same.length}</dd></div>
    </dl>
    ${add.length ? `<section class="imp-sec"><header class="imp-head"><h3>新聯絡人</h3><button type="button" class="link" data-all>全部唔揀</button></header>
      <p class="fine">唔想要嘅（例如水電師傅、送貨）可以剔走。</p>
      <ul class="imp-list">${add.map((inc, i) => `<li><label class="imp-row"><input type="checkbox" value="${i}" checked><span class="imp-t"><b>${esc(inc.name)}</b>${sub(inc) ? `<small>${esc(sub(inc))}</small>` : ''}</span>${inc.photoData ? `<span class="muted">${icon('image', 16)}</span>` : ''}</label></li>`).join('')}</ul></section>` : ''}
    ${update.length ? `<section class="imp-sec"><h3>會補返資料</h3><p class="fine">只會加入未有嘅電話、電郵、生日等，原有資料唔會改。</p>
      <ul class="imp-names">${update.map((u) => `<li><b>${esc(u.base.name)}</b><small>${esc(diffText(u))}</small></li>`).join('')}</ul></section>` : ''}`;
  const s = openSheet({
    title: `匯入「${esc(filename)}」`,
    body,
    size: 'm',
    foot: `<button type="button" class="btn btn-ghost" data-close>取消</button><button type="button" class="btn btn-primary" data-go></button>`,
  });
  const go = s.el.querySelector('[data-go]');
  const boxes = () => [...s.body.querySelectorAll('.imp-list input')];
  const chosen = () => boxes().filter((b) => b.checked).map((b) => add[+b.value]);
  const label = () => {
    const n = chosen().length;
    go.textContent = n && update.length ? `加入 ${n} 位，補資料 ${update.length} 位` : n ? `加入 ${n} 位` : update.length ? `補資料 ${update.length} 位` : '揀咗先匯入';
    go.disabled = !n && !update.length;
    const all = s.body.querySelector('[data-all]');
    if (all) all.textContent = n ? '全部唔揀' : '全部揀返';
  };
  label();
  s.body.addEventListener('change', label);
  s.body.addEventListener('click', (e) => {
    if (!e.target.closest('[data-all]')) return;
    const on = !chosen().length;
    for (const b of boxes()) b.checked = on;
    label();
  });
  go.addEventListener('click', async () => {
    const pickAdd = chosen();
    go.disabled = true;
    go.textContent = '處理緊…';
    // 相片縮細先存，慳位
    const incs = [...pickAdd, ...update.flatMap((u) => u.incs || [])].filter((i) => i.photoData);
    for (const inc of incs) {
      if (inc.photoData.length < 40000 && /^data:image\/(jpeg|png);/.test(inc.photoData)) continue;
      try { inc.photoData = await shrinkImage(inc.photoData, 256); } catch { inc.photoData = null; }
    }
    const r = A.applyImport({ add: pickAdd, update, same }, `匯入 ${filename}`);
    s.close('ok');
    if (!r) { toast('匯入唔到，請再試一次。', { tone: 'bad' }); return; }
    undoToast(`已匯入：新增 ${r.added} 位${r.updated ? `，補資料 ${r.updated} 位` : ''}`);
    if (location.hash !== '#people') location.hash = 'people';
  });
}

async function restoreFlow(ctx, text) {
  let json = null;
  try { json = JSON.parse(text); } catch { json = null; }
  if (!json || json.app !== 'contacts-dashboard' || !json.data || !Array.isArray(json.data.contacts)) {
    toast('呢個唔係聯絡人儀表板嘅備份。請揀由「完整備份」匯出嘅 .json 檔。', { tone: 'bad', ms: 8000 });
    return;
  }
  const n = json.data.contacts.filter((c) => c && !c.deletedAt).length;
  const m = (json.data.logs || []).filter((l) => l && !l.deletedAt).length;
  const when = json.exportedAt ? `，${fmtDate(json.exportedAt, { year: true })}匯出` : '';
  const ok = await confirmBox({
    title: '用呢個備份取代而家嘅資料？',
    text: esc(`備份入面有 ${n} 位聯絡人、${m} 筆紀錄${when}。而家嘅 ${ctx.contacts.length} 位聯絡人會被取代；還原之後仍然可以撳「復原」返轉頭。`),
    ok: '還原',
    danger: true,
  });
  if (!ok) return;
  const r = A.restoreBackup(json);
  if (r) undoToast(`已還原：${r.contacts} 位聯絡人、${r.logs} 筆紀錄`);
}

// ---------- 匯出 ----------
export function buildExport(ctx, kind) {
  const date = dayKey(ctx.now);
  if (kind === 'vcf') {
    const text = ctx.contacts.map((c) => toVCard(c, { groupNames: groupNames(ctx, c), photo: c.photo ? ctx.photos.get(c.id) : null })).join('\r\n') + '\r\n';
    return { text, filename: `聯絡人-${date}.vcf`, mime: 'text/vcard', what: `${ctx.contacts.length} 位聯絡人` };
  }
  if (kind === 'csv') {
    const text = contactsToCSV(ctx.contacts, { groupName: (id) => ctx.groupMap.get(id)?.name || '', lastAt: (id) => ctx.last.get(id)?.at || null });
    return { text, filename: `聯絡人-${date}.csv`, mime: 'text/csv', what: `${ctx.contacts.length} 位聯絡人` };
  }
  const ids = new Set(store.data.contacts.map((c) => c.id));
  const photos = Object.fromEntries([...store.photos].filter(([id]) => ids.has(id)));
  const text = JSON.stringify({ app: 'contacts-dashboard', version: 1, exportedAt: Date.now(), data: store.data, photos });
  return { text, filename: `聯絡人備份-${date}.json`, mime: 'application/json', what: `${ctx.contacts.length} 位聯絡人、${ctx.logs.length} 筆紀錄、${Object.keys(photos).length} 張相片` };
}

const EXPORT_NOTE = {
  vcf: 'iPhone：喺「檔案」App 打開，撳「加入全部聯絡人」。Android：喺「聯絡人」App 揀「匯入」。Google 通訊錄：撳「匯入」揀呢個檔。',
  csv: '用 Excel、Numbers 或者 Google 試算表打開。中文唔會變亂碼。',
  json: '換機或者清瀏覽器資料之前做一次。之後喺「設定 → 還原完整備份」揀返呢個檔。',
};

export function openExport(ctx, kind, { onSaved } = {}) {
  if (kind !== 'json' && !ctx.contacts.length) { toast('未有聯絡人可以匯出。'); return; }
  const x = buildExport(ctx, kind);
  const size = new Blob([x.text]).size;
  const s = openSheet({
    title: kind === 'json' ? '完整備份' : kind === 'csv' ? '匯出試算表' : '匯出聯絡人',
    size: 's',
    kind: 'dialog',
    body: `<p class="lead">${esc(x.what)}</p>
      <dl class="file-meta"><div><dt>檔名</dt><dd>${esc(x.filename)}</dd></div><div><dt>大小</dt><dd>${fmtSize(size)}</dd></div></dl>
      <p class="fine">${esc(EXPORT_NOTE[kind])}</p>`,
    foot: `<button type="button" class="btn btn-ghost" data-copy>${icon('copy', 18)}複製內容</button><button type="button" class="btn btn-primary" data-save>${icon('download', 18)}下載</button>`,
    initialFocus: '[data-save]',
  });
  const note = s.el.querySelector('.fine');
  const copyBtn = s.el.querySelector('[data-copy]');
  const saveBtn = s.el.querySelector('[data-save]');
  copyBtn.addEventListener('click', async () => {
    const ok = await copyText(x.text, kind === 'json' ? '備份內容' : '檔案內容');
    if (ok) { s.close('ok'); if (kind === 'json') onSaved?.(); return; }
    // 連複製都唔得：直接擺內容出嚟，俾人自己揀晒再複製
    if (!s.el.querySelector('.raw-out')) {
      const ta = document.createElement('textarea');
      ta.className = 'raw-out';
      ta.readOnly = true;
      ta.rows = 6;
      ta.value = x.text;
      ta.setAttribute('aria-label', '檔案內容');
      note.after(ta);
      ta.focus();
      ta.select();
    }
  });
  saveBtn.addEventListener('click', async () => {
    const r = await saveFile(x.filename, x.text, x.mime);
    if (r === 'saved') { s.close('ok'); toast(`已下載 ${x.filename}`); onSaved?.(); return; }
    if (r === 'declined') { toast('冇下載。想要嘅話可以再撳一次，或者用「複製內容」。'); return; }
    if (r === 'busy') { toast('已經有個下載確認開緊，處理咗先再試。'); return; }
    // 呢度下載唔到：收埋「下載」，教人用「複製內容」
    const ext = x.filename.split('.').pop();
    saveBtn.hidden = true;
    copyBtn.classList.replace('btn-ghost', 'btn-primary');
    copyBtn.focus();
    note.classList.add('note-warn');
    note.textContent = r === 'type'
      ? `呢度唔可以下載 .${ext} 檔。撳「複製內容」，貼入記事本，儲存做「${x.filename}」就得；或者喺自己部機打開呢個 App 再下載。`
      : `呢度下載唔到檔案。撳「複製內容」，貼入記事本，儲存做「${x.filename}」就得。`;
  });
}

// ---------- 分享一位聯絡人 ----------
export function contactText(ctx, c) {
  const lines = [c.name];
  if (c.org || c.title) lines.push([c.title, c.org].filter(Boolean).join('，'));
  for (const p of c.phones) lines.push(`${p.label || '電話'}：${p.value}`);
  for (const e of c.emails) lines.push(`${e.label || '電郵'}：${e.value}`);
  if (c.address) lines.push(`地址：${c.address}`);
  return lines.join('\n');
}

export function shareContact(ctx, c, anchor) {
  const vcf = toVCard(c, { groupNames: [], photo: c.photo ? ctx.photos.get(c.id) : null }) + '\r\n';
  const fname = `${c.name.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'contact'}.vcf`;
  const items = [];
  try {
    const file = new File([vcf], fname, { type: 'text/vcard' });
    if (navigator.canShare?.({ files: [file] })) items.push({ label: '用其他 App 分享', icon: 'share', run: () => navigator.share({ files: [file], title: c.name }).catch(() => {}) });
  } catch { /* 唔支援 File */ }
  items.push({ label: '下載名片（.vcf）', icon: 'download', run: async () => {
    const r = await saveFile(fname, vcf, 'text/vcard');
    if (r === 'saved') toast(`已下載 ${fname}`);
    else if (r === 'busy') toast('已經有個下載確認開緊，處理咗先再試。');
    else if (r === 'type') toast('呢度唔可以下載 .vcf 名片，可以改用「複製資料」。', { tone: 'bad', ms: 7000 });
    else if (r === 'failed') toast('呢度下載唔到，可以改用「複製資料」。', { tone: 'bad' });
  } });
  items.push({ label: '複製資料（文字）', icon: 'copy', run: () => copyText(contactText(ctx, c), `${c.name} 嘅資料`) });
  openMenu(anchor, items, { title: `分享 ${c.name}` });
}

// ---------- 群組顏色 ----------
export function openColorPicker(ctx, g) {
  const used = new Map(ctx.groups.map((x) => [x.color, x]));
  const s = openSheet({
    title: `${esc(g.name)} 用咩顏色`,
    size: 's',
    kind: 'dialog',
    body: `<div class="swatches" role="radiogroup" aria-label="顏色">${Array.from({ length: GROUP_LIMIT }, (_, i) => {
      const u = used.get(i);
      return `<button type="button" role="radio" class="swatch" data-color="${i}" aria-checked="${g.color === i}" style="--g:var(--g${i})"><i aria-hidden="true"></i><span>${u ? (u.id === g.id ? '而家用緊' : esc(u.name)) : '未用'}</span></button>`;
    }).join('')}</div><p class="fine">揀咗其他群組用緊嘅顏色，兩個群組會對調。</p>`,
    initialFocus: '[aria-checked=true]',
  });
  s.body.addEventListener('click', (e) => {
    const b = e.target.closest('[data-color]');
    if (!b) return;
    const i = +b.dataset.color;
    s.close('ok');
    if (i !== g.color) A.recolorGroup(g.id, i);
  });
}

// ---------- 合併重複 ----------
export function openMerge(ctx, ids) {
  const list = ids.map((id) => ctx.byId.get(id)).filter(Boolean);
  if (list.length < 2) return;
  const logsOf = (id) => ctx.logs.filter((l) => l.cid === id).length;
  const score = (c) => c.phones.length + c.emails.length + (c.bday ? 1 : 0) + (c.notes ? 1 : 0) + (c.photo ? 1 : 0) + logsOf(c.id) * 2;
  const best = [...list].sort((a, b) => score(b) - score(a))[0];
  const fid = `mg${++seq}`;
  const s = openSheet({
    title: '合併重複嘅聯絡人',
    size: 's',
    body: `<form id="${fid}" class="merge"><p class="lead">揀留低邊一位。其他人嘅電話、電郵、群組、備註同聯絡紀錄會搬過去，之後刪走其他人。</p>
      <div class="merge-list">${list.map((c) => `<label class="merge-opt"><input type="radio" name="keep" value="${esc(c.id)}"${c.id === best.id ? ' checked' : ''}>${avatar(c, ctx.photos, 40)}<span class="who-t"><b>${esc(c.name)}</b><small>${esc([c.phones[0]?.value, c.emails[0]?.value].filter(Boolean).join('，') || '冇電話同電郵')}，${logsOf(c.id)} 筆紀錄</small></span></label>`).join('')}</div></form>`,
    foot: `<button type="button" class="btn btn-ghost" data-close>取消</button><button type="submit" form="${fid}" class="btn btn-primary">${icon('merge', 18)}合併</button>`,
  });
  s.el.querySelector('form').addEventListener('submit', (e) => {
    e.preventDefault();
    const keep = new FormData(e.target).get('keep');
    const others = list.map((c) => c.id).filter((id) => id !== keep);
    s.close('ok');
    if (A.mergeInto(keep, others)) undoToast(`已合併到 ${ctx.byId.get(keep)?.name || ''}`);
  });
}

// ---------- 快捷鍵 ----------
export function openShortcuts() {
  const k = (keys, text) => `<div><dt>${keys.map((x) => `<kbd>${x}</kbd>`).join(' ')}</dt><dd>${text}</dd></div>`;
  openSheet({
    title: '快捷鍵',
    size: 's',
    kind: 'dialog',
    body: `<dl class="keys-list">
      ${k(['/'], '搜尋聯絡人')}${k(['N'], '新增聯絡人')}${k(['L'], '記一筆（喺聯絡人頁就記低嗰位）')}
      ${k(['J', 'K'], '喺名單上下揀')}${k(['E'], '編輯')}${k(['S'], '加或者取消星號')}
      ${k(['1', '2', '3', '4'], '總覽、聯絡人、跟進、設定')}${k(['Ctrl', 'Z'], '復原上一步')}${k(['Esc'], '收起面板')}${k(['?'], '顯示呢個說明')}
    </dl>`,
  });
}
