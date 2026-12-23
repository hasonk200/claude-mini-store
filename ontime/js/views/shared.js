// 幾個頁面共用的片段：時間軸色條、工作日標籤。
import { esc, icon, KIND } from '../ui.js';
import { dateKey, fmtTime, wdOf, wdOfKey, fmtDayMD, fmtMD, HOUR, addDays } from '../time.js';
import { intervalsAround, JOB_KINDS, jobKind, jobOf, jobShort } from '../logic.js';

const LANES = [
  ['work', '工作', JOB_KINDS],
  ['commute', '通勤', ['commute']],
  ['meal', '用餐', ['meal']],
  ['sleep', '睡眠', ['sleep']]
];
// 疊色次序：睡眠墊底，所有工作顏色同一層，通勤、用餐喺面。
const BAND_ORDER = { sleep: 0, ...Object.fromEntries(JOB_KINDS.map((k) => [k, 1])), commute: 2, meal: 3 };

export function pct(t, a, b) {
  return `${(((t - a) / (b - a)) * 100).toFixed(2)}%`;
}

function ticksFor(a, b, dense = true) {
  const out = [];
  const span = b - a;
  const step = span > 30 * HOUR || !dense ? 6 : 4;
  const d = new Date(a);
  d.setMinutes(0, 0, 0);
  if (d.getTime() < a) d.setHours(d.getHours() + 1);
  while (d.getTime() <= b) {
    const h = d.getHours();
    if (h % step === 0) {
      const t = d.getTime();
      out.push({ t, mid: h === 0, label: h === 0 ? `${wdOf(t)} 00:00` : fmtTime(t) });
    }
    d.setHours(d.getHours() + 1);
  }
  return out;
}

// 估算文字寬度，挑出不會互相重疊的刻度標籤；午夜標籤優先保留。
function textWidth(str) {
  let w = 0;
  for (const ch of str) w += /[\u0000-\u00ff]/.test(ch) ? 6.6 : 11.5;
  return w;
}

export function tickLabels(ticks, a, b, trackPx) {
  const items = ticks.map((t) => {
    const f = (t.t - a) / (b - a);
    const w = textWidth(t.label);
    const x = f * trackPx;
    let left = x - w / 2;
    let anchor = '-50%';
    if (left < 0) { left = Math.max(0, x); anchor = '0'; if (x + w > trackPx) { left = trackPx - w; } }
    if (left + w > trackPx) { left = x - w; anchor = '-100%'; }
    return { t, f, left, right: left + w, anchor };
  });
  const order = [...items].sort((p, q) => (q.t.mid ? 1 : 0) - (p.t.mid ? 1 : 0));
  const kept = [];
  for (const it of order) {
    if (kept.some((k) => it.left < k.right + 8 && it.right + 8 > k.left)) continue;
    kept.push(it);
  }
  return kept.sort((p, q) => p.f - q.f).map((it) => `<span class="tick-label${it.t.mid ? ' is-mid' : ''}" style="left:${(it.f * 100).toFixed(2)}%;transform:translateX(${it.anchor})">${esc(it.t.label)}</span>`).join('');
}

function segHTML(x, a, b, data = null) {
  const s = Math.max(x.a, a);
  const e = Math.min(x.b, b);
  const w = ((e - s) / (b - a)) * 100;
  const job = data && x.jobId ? jobOf(data, x.jobId) : null;
  const disp = job && x.label === job.name ? jobShort(job) : x.label;
  const label = w > 7 && disp ? `<span>${esc(disp)}</span>` : '';
  return `<div class="seg-bar k-${x.kind}${x.plan ? ' is-plan' : ''}" style="left:${pct(s, a, b)};width:${w.toFixed(2)}%" title="${esc(x.label || KIND[x.kind]?.label || '')} ${fmtTime(x.a)}–${fmtTime(x.b)}${x.plan ? '（計畫）' : ''}">${label}</div>`;
}

// 畫面時間帶專用：在 intervalsAround 之外，也把尚未掛到出勤的獨立通勤畫出來（不影響任何工時與通勤統計計算）。
export function bandItems(data, a, b, now) {
  const out = intervalsAround(data, a, b, now);
  const sessIds = new Set((data.sessions || []).map((s) => s.id));
  const add = (x, y) => {
    if (x == null || y == null || y <= x || y <= a || x >= b) return;
    out.push({ kind: 'commute', a: x, b: y, plan: false, label: '通勤' });
  };
  for (const j of data.journeys || []) {
    if (j.sessionId && sessIds.has(j.sessionId)) continue;
    const goEnd = j.arrive ?? j.ride;
    if (j.out != null && goEnd != null && goEnd > j.out) add(j.out, goEnd);
    else {
      const pt = j.arrive ?? j.ride ?? j.out;
      if (pt != null) add(pt, Math.min(pt + 15 * 60000, b));
    }
    const backStart = j.leave ?? j.ride2;
    if (backStart != null && j.home != null && j.home > backStart) add(backStart, j.home);
  }
  return out;
}

// 「可能在睡」：漏按去瞓時，由最後一次肯定醒住到而家嘅淡色一段（只係畫面提示，唔係紀錄，唔計任何時數）。
function maybeSeg(maybe, a, b) {
  if (!maybe || maybe.b <= a || maybe.a >= b || maybe.b <= maybe.a) return null;
  return { a: Math.max(maybe.a, a), b: Math.min(maybe.b, b) };
}
const MAYBE_TITLE = (m) => `可能在睡 ${fmtTime(m.a)}–${fmtTime(m.b)}（未記錄，撳「我瞓醒喇」補上）`;

// 單一色條（手機）或分行色條（桌面）。
export function ribbon(data, a, b, now, { lanes = false, maybe = null } = {}) {
  const items = bandItems(data, a, b, now);
  const mb = maybeSeg(maybe, a, b);
  const maybeHTML = mb ? `<div class="seg-bar k-sleep is-maybe" style="left:${pct(mb.a, a, b)};width:${(((mb.b - mb.a) / (b - a)) * 100).toFixed(2)}%" title="${esc(MAYBE_TITLE(mb))}">${lanes && (mb.b - mb.a) / (b - a) > 0.12 ? '<span>可能在睡</span>' : ''}</div>` : '';
  const ticks = ticksFor(a, b, lanes);
  const showNow = now > a && now < b;
  const nowMark = showNow ? `<div class="now-line" style="left:${pct(now, a, b)}"><span class="now-pill">現在 ${fmtTime(now)}</span></div>` : '';
  const grid = ticks.map((t) => `<div class="tick-line${t.mid ? ' is-mid' : ''}" style="left:${pct(t.t, a, b)}"></div>`).join('');
  const labels = tickLabels(ticks, a, b, 2000);
  if (!lanes) {
    const segs = items.sort((x, y) => (BAND_ORDER[x.kind] ?? 9) - (BAND_ORDER[y.kind] ?? 9)).map((x) => segHTML({ ...x, label: '' }, a, b)).join('');
    return `<div class="ribbon"><div class="ribbon-track">${grid}${maybeHTML}${segs}</div>${nowMark}<div class="ribbon-labels">${labels}</div></div>`;
  }
  const rows = LANES.map(([key, label, kinds]) => {
    const segs = items.filter((x) => kinds.includes(x.kind)).map((x) => segHTML(x, a, b, data)).join('');
    return `<div class="lane"><span class="lane-name">${label}</span><div class="lane-track">${grid}${key === 'sleep' ? maybeHTML : ''}${segs}</div></div>`;
  }).join('');
  const empty = items.length ? '' : '<div class="lanes-empty"><span>這段時間還沒有紀錄</span></div>';
  return `<div class="lanes${items.length ? '' : ' is-empty'}"><div class="lane-head"><span></span><div class="lane-labels">${labels}</div></div>${rows}<div class="lanes-now">${nowMark}${empty}</div></div>`;
}

export function legend(withPlan = true, data = null, { short = false } = {}) {
  const jobs = data && data.jobs.length ? data.jobs.map((j) => [jobKind(j), short ? jobShort(j) : j.name, j.name]) : [['work', '工作', '工作']];
  const items = [...jobs, ['commute', '通勤', ''], ['meal', '用餐', ''], ['sleep', '睡眠', '']];
  return `<div class="legend">${items.map(([k, l, full]) => `<span${short && full && full !== l ? ` title="${esc(full)}"` : ''}><i class="sw k-${k}"></i>${esc(l)}</span>`).join('')}${withPlan ? '<span><i class="sw is-plan-sw"></i>計畫</span><span><i class="sw is-unknown-sw"></i>未記錄</span>' : ''}</div>`;
}

export function wdLabel(wd) {
  return `${fmtDayMD(wd)}`;
}

// 同步狀態的摘要：首頁入口、側邊欄、同步面板共用。sy = syncState()，st = store.status()。
export function syncSummary(sy = {}, st = {}) {
  const time = (t) => (t ? fmtTime(t) : '');
  if (st.saveError) {
    return { tone: 'warn', short: '未能儲存', line: '未能儲存', detail: `${st.saveError}。請盡快到「我的」匯出備份。`, actions: ['settings'] };
  }
  // 示範模式：唔好同「真紀錄、未登入」寫到一樣。
  if (st.demo) return { tone: 'off', short: '示範資料', line: '示範資料，唔係真紀錄', detail: '入面改咩都唔會影響你自己嘅紀錄，亦唔會同步。要記真嘢，先撳頂部「返回我的紀錄」。', actions: [], local: true };
  if(sy.status==='cloud' && sy.pending>0) return {tone:'off',short:'待同步',line:`有 ${sy.pending} 筆修改待同步`,detail:'紀錄已存在裝置，連線後會上傳。',actions:['retry']};
  switch (sy.status) {
    case 'cloud': return { tone: 'ok', short: '已同步', line: '已同步到雲端', detail: `${sy.user?.email ? `${sy.user.email} · ` : ''}${sy.lastSync ? `最後同步 ${time(sy.lastSync)}` : ''}`, actions: ['settings'] };
    case 'loading': return { tone: 'off', short: '同步中', line: '正在同步…', detail: '已存在這部裝置，正在上傳到雲端。', actions: [] };
    case 'signin': return { tone: 'off', short: '待同步', line: '已存在這部裝置，待同步', detail: '雲端同步還沒登入。紀錄已安全存在這部裝置。', actions: ['signin'] };
    case 'offline': return { tone: 'off', short: '待同步', line: '已存在這部裝置，待同步', detail: sy.message || '離線中，連線後會自動上傳。', actions: ['retry'] };
    case 'error': return { tone: 'warn', short: '同步失敗', line: '已存在這部裝置，待同步', detail: sy.message || '同步失敗，稍後會再試。', actions: ['retry', 'settings'] };
    case 'full': return { tone: 'warn', short: '雲端已滿', line: '已存在這部裝置，待同步', detail: sy.message || '雲端空間不足：請匯出備份，再刪除舊紀錄。', actions: ['settings'] };
    // 冇開同步：灰點＋「只存本機」（之前係綠點，好似已經安全咗）。local 俾頂欄顯示字、俾備份提醒判斷。
    default: return { tone: 'off', short: '只存本機', line: '只存在這部裝置', detail: '沒有開雲端同步：紀錄已經儲存，但只在這部裝置。換機或清除瀏覽器資料前，請先到「我的」匯出備份。', actions: ['signin', 'settings'], local: true };
  }
}

// me：手機每頁右上角都有「我的」入口（之前只有今天頁有）；電腦版側欄已有「我的 · 資料」，CSS 會收埋。
export function pageHead(title, sub, right = '', { me = true } = {}) {
  const meLink = me ? `<a class="avatar page-me" href="#/settings" aria-label="我的：設定與資料">${icon('user', 22, 1.8)}</a>` : '';
  return `<header class="page-head${me ? ' has-me' : ''}"><div class="page-head-text"><h1>${esc(title)}</h1>${sub ? `<p class="sub">${sub}</p>` : ''}</div>${meLink}${right ? `<div class="page-head-tools">${right}</div>` : ''}</header>`;
}

export function dayNav(action, label, sub = '') {
  return `<div class="day-nav"><button type="button" class="icon-btn" data-action="${action}" data-dir="-1" aria-label="上一個">${icon('left', 18, 2)}</button><div class="day-nav-text"><strong>${esc(label)}</strong>${sub ? `<span>${esc(sub)}</span>` : ''}</div><button type="button" class="icon-btn" data-action="${action}" data-dir="1" aria-label="下一個">${icon('right', 18, 2)}</button></div>`;
}

export { addDays };

// ---------- 歸屬工作日（用餐、休息、獨立通勤共用）----------
// mode：sheet = 跟補登面板頂部的工作日；manual = 手動指定；auto = 自動推算。
// 「改返自動」按鈕一直都在，自動時收埋，揀日子時即時出返，唔使重畫成個面板。
export function workdayField({ mode, value }) {
  if (mode === 'sheet') return `<input type="hidden" name="wd" value="${esc(value || '')}"><input type="hidden" name="wdMode" value="sheet" data-keep>`;
  return `<div class="field-pair wd-pick"><label class="field"><span>歸屬工作日</span><input type="date" name="wd" value="${esc(value || '')}"></label>
    <div class="wd-pick-side"><input type="hidden" name="wdMode" value="${mode}" data-keep><button type="button" class="btn btn-line btn-sm" data-action="wd-auto"${mode === 'manual' ? '' : ' hidden'}>改返自動</button><span class="fine" data-wd-auto-note${mode === 'manual' ? ' hidden' : ''}>自動推算</span></div></div>`;
}

// 「會存成 週四 10/29 10:10 · 歸屬 週三 10/28 工作日（手動指定）」。
export function workdayPreview(t, wk, auto, extra = '') {
  if (t == null || Number.isNaN(t) || !wk) return '';
  return `會存成 <strong>${wdOf(t)} ${fmtMD(dateKey(t))} ${fmtTime(t)}</strong>${extra} · 歸屬 ${wdOfKey(wk)} ${fmtMD(wk)} 工作日${wk !== auto ? '（手動指定）' : ''}`;
}


// ---------- 全日時間帶（2.35）----------
// 一日嘅時段：決定首頁時間帶同頁頂背景嘅色調。只按鐘數，唔會閃，亦唔會自己郁。
export function phaseOf(t) {
  const h = new Date(t).getHours();
  return h >= 21 || h < 5 ? 'night' : h < 8 ? 'dawn' : h < 17 ? 'day' : 'dusk';
}
const PHASE_NAME = { night: '夜晚', dawn: '清晨', day: '日間', dusk: '黃昏' };
export const phaseName = (t) => PHASE_NAME[phaseOf(t)];

// 手機：一條橫向時間帶。上面係鐘數，中間係色條（睡眠、通勤、上班、食飯、計畫），下面係標籤，而家有一條指針。
const TAG = { sleep: '瞓', ...Object.fromEntries(JOB_KINDS.map((k) => [k, '上班'])), commute: '通勤', meal: '食' };
export function dayBand(data, a, b, now, { maybe = null } = {}) {
  const items = bandItems(data, a, b, now);
  const mb = maybeSeg(maybe, a, b);
  const ticks = ticksFor(a, b, true);
  const nowIn = now > a && now < b;
  const fNow = nowIn ? (now - a) / (b - a) : -1;
  // 「而家 HH:MM」膠囊大約佔 22% 闊度：隱藏會俾佢遮住嘅鐘數，唔會切半個數字。
  const nowLeft = fNow < 0 ? 1 : fNow < 0.12 ? fNow : fNow > 0.88 ? fNow - 0.24 : fNow - 0.12;
  const nowRight = fNow < 0 ? -1 : fNow < 0.12 ? fNow + 0.24 : fNow > 0.88 ? fNow : fNow + 0.12;
  const grid = ticks.map((t) => `<i class="band-tick${t.mid ? ' is-mid' : ''}" style="left:${pct(t.t, a, b)}"></i>`).join('');
  const hours = ticks.filter((t) => {
    if (!nowIn) return true;
    const f = (t.t - a) / (b - a);
    return f < nowLeft - 0.03 || f > nowRight + 0.03;
  }).map((t) => {
    const f = (t.t - a) / (b - a);
    const anchor = f < 0.04 ? '0' : f > 0.96 ? '-100%' : '-50%';
    return `<span class="band-hour${t.mid ? ' is-mid' : ''}" style="left:${(f * 100).toFixed(2)}%;transform:translateX(${anchor})">${t.mid ? '00' : esc(fmtTime(t.t).slice(0, 2))}</span>`;
  }).join('');
  const segs = items.sort((x, y) => (BAND_ORDER[x.kind] ?? 9) - (BAND_ORDER[y.kind] ?? 9)).map((x) => {
    const s0 = Math.max(x.a, a);
    const e0 = Math.min(x.b, b);
    const w = ((e0 - s0) / (b - a)) * 100;
    return `<span class="band-seg k-${x.kind}${x.plan ? ' is-plan' : ''}" style="left:${pct(s0, a, b)};width:${Math.max(w, 0.6).toFixed(2)}%" title="${esc(KIND[x.kind]?.label || '')} ${fmtTime(x.a)}–${fmtTime(x.b)}${x.plan ? '（計畫）' : ''}"></span>`;
  }).join('');
  const maybeHTML = mb ? `<span class="band-seg k-sleep is-maybe" style="left:${pct(mb.a, a, b)};width:${Math.max(((mb.b - mb.a) / (b - a)) * 100, 0.6).toFixed(2)}%" title="${esc(MAYBE_TITLE(mb))}"></span>` : '';
  // 標籤：同類別（例如班內休息拆開嘅兩段上班）唔重複畫兩次「上班」，騰出空位俾食飯同通勤。
  // 「可能在睡」排最前，有位就一定寫出嚟。
  const maybeCand = mb ? [{ x: { kind: 'sleep', maybe: true, plan: true }, mid: ((((mb.a + mb.b) / 2) - a) / (b - a)) * 100, w: ((mb.b - mb.a) / (b - a)) * 100 }] : [];
  const cand = [...maybeCand, ...items.filter((x) => TAG[x.kind]).map((x) => {
    const s0 = Math.max(x.a, a);
    const e0 = Math.min(x.b, b);
    const mid = (((s0 + e0) / 2 - a) / (b - a)) * 100;
    return { x, mid, w: ((e0 - s0) / (b - a)) * 100 };
  }).filter((c) => c.w >= 5 || c.x.kind === 'meal')].sort((p, q) => (q.x.maybe ? 1 : 0) - (p.x.maybe ? 1 : 0) || (p.x.plan ? 1 : 0) - (q.x.plan ? 1 : 0) || q.w - p.w);
  const tagText = (x) => (x.maybe ? '可能在睡' : TAG[x.kind]);
  const kept = [];
  const seenLabels = new Set();
  for (const c of cand) {
    const tagKey = c.x.maybe ? 'maybe' : `${TAG[c.x.kind]}:${c.x.plan ? 'p' : 'r'}`;
    if (seenLabels.has(tagKey)) continue;
    const half = (tagText(c.x).length * 3.4 + 2.4);
    if (kept.some((k) => Math.abs(k.mid - c.mid) < half + k.half)) continue;
    seenLabels.add(tagKey);
    kept.push({ ...c, half });
  }
  const tags = kept.map((c) => {
    const anchor = c.mid < 5 ? '0' : c.mid > 95 ? '-100%' : '-50%';
    return `<span class="band-tag k-${c.x.kind}${c.x.plan ? ' is-plan' : ''}${c.x.maybe ? ' is-maybe' : ''}" style="left:${c.mid.toFixed(2)}%;transform:translateX(${anchor})">${tagText(c.x)}</span>`;
  }).join('');
  const needle = nowIn ? `<span class="band-now" style="left:${pct(now, a, b)}"><b style="transform:translateX(${fNow < 0.12 ? '0' : fNow > 0.88 ? '-100%' : '-50%'})">而家 ${fmtTime(now)}</b></span>` : '';
  const label = `由 ${wdOf(a)} ${fmtTime(a)} 到 ${wdOf(b)} ${fmtTime(b)}；${items.filter((x) => !x.plan).length} 段紀錄${mb ? `；${fmtTime(mb.a)} 之後可能在睡（未記錄）` : ''}`;
  const emptyMsg = items.length || mb ? '' : '<span class="band-empty" aria-hidden="true">這段時間未有紀錄</span>';
  return `<div class="band" role="img" aria-label="${esc(label)}">
    <div class="band-hours" aria-hidden="true">${hours}</div>
    <div class="band-track">${grid}${maybeHTML}${segs}${emptyMsg}${needle}</div>
    <div class="band-tags" aria-hidden="true">${tags}</div>
  </div>`;
}
