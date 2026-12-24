import { esc, icon, seg } from '../ui.js';
import {
  dateKey, fmtTime, fmtMD, wdOfKey, addDays, weekStartKey, dayStart, HOUR, fmtDur, monthStartKey, fromKey, pad
} from '../time.js';
import {
  intervalsAround, shiftsOfWorkday, jobOf, sessionWorkMs, sleepByWorkday, workdayIndex, jobKind, isJobKind, jobShort
} from '../logic.js';
import { pageHead, pct } from './shared.js';

// idx：weekView 一次過計好嘅工作日歸屬（logic.js workdayIndex），7 日同月曆共用。
function workdaySubset(data, k, idx) {
  return {
    ...data,
    sessions: idx.sessionsOf(k),
    shifts: shiftsOfWorkday(data, k),
    sleeps: data.sleeps.filter((s) => idx.sleepWorkday(s) === k),
    meals: data.meals.filter((m) => idx.mealWorkday(m) === k)
  };
}

function weekAxis(data, days, now, idx) {
  let minOff = 18 * HOUR;
  let maxOff = 0;
  let any = false;
  for (const k of days) {
    const base = dayStart(k);
    const sub = workdaySubset(data, k, idx);
    for (const x of intervalsAround(sub, base - 12 * HOUR, base + 48 * HOUR, now)) {
      if (x.kind === 'sleep' || x.kind === 'meal') continue;
      any = true;
      minOff = Math.min(minOff, x.a - base);
      maxOff = Math.max(maxOff, x.b - base);
    }
  }
  const start = any ? Math.max(0, Math.floor(minOff / (2 * HOUR)) * 2 * HOUR) : 0;
  let len = Math.max(24 * HOUR, Math.ceil((maxOff + 3 * HOUR - start) / (2 * HOUR)) * 2 * HOUR);
  len = Math.min(len, 32 * HOUR);
  return { start, len };
}

function weekGrid(data, ws, mode, now, idx, wd = dateKey(now)) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(ws, i));
  const activeKey = mode === 'workday' ? wd : dateKey(now);
  const axis = mode === 'workday' ? weekAxis(data, days, now, idx) : { start: 0, len: 24 * HOUR };
  const ticks = [];
  for (let h = axis.start; h <= axis.start + axis.len; h += 2 * HOUR) ticks.push(h);
  const head = ticks.map((h, i) => {
    const hour = (h / HOUR) % 24;
    const mid = mode === 'workday' && h === 24 * HOUR;
    const shift = i === 0 ? '0' : i === ticks.length - 1 ? '-100%' : '-50%';
    return `<span class="tick-label${mid ? ' is-mid' : ''}" style="left:${(((h - axis.start) / axis.len) * 100).toFixed(2)}%;transform:translateX(${shift})">${mid ? '00:00 隔日' : pad(hour) + ':00'}</span>`;
  }).join('');
  const rows = days.map((k) => {
    const base = dayStart(k) + axis.start;
    const end = base + axis.len;
    const src = mode === 'workday' ? workdaySubset(data, k, idx) : data;
    const items = intervalsAround(src, base, end, now);
    const off = data.dayMarks.some((m) => m.date === k);
    const grid = ticks.filter((h, i) => i > 0 && i < ticks.length - 1 && (h / HOUR) % 4 === 0)
      .map((h) => `<div class="tick-line${h % (24 * HOUR) === 0 ? ' is-mid' : ''}" style="left:${(((h - axis.start) / axis.len) * 100).toFixed(2)}%"></div>`).join('');
    const segs = items.map((x) => {
      const s = Math.max(x.a, base);
      const e = Math.min(x.b, end);
      const w = ((e - s) / axis.len) * 100;
      const cont = mode === 'calendar' && x.a < base ? '接續' : '';
      // 色條上面用工作簡稱（長名會截到「Mississa…」）；完整名稱喺 title。「預計」照寫「預計」。
      const job = x.jobId ? jobOf(data, x.jobId) : null;
      const short = job && x.label === job.name ? jobShort(job) : x.label || '';
      const label = w > 12 ? (cont || `${short} ${fmtTime(x.a)}–${fmtTime(x.b)}`.trim()) : '';
      let plan;
      if (isJobKind(x.kind)) {
        plan = data.shifts.find(sh=>sh.start===x.a && sh.end===x.b);
        if (!plan) {
          const session = src.sessions.find(s=>s.shiftId && s.start<=x.a && (s.end ?? now)>=x.b);
          plan = session && data.shifts.find(sh=>sh.id===session.shiftId);
        }
      }
      const tag = plan ? 'button' : 'div';
      return `<${tag} ${plan?`type="button" data-action="shift-editor" data-id="${esc(plan.id)}" aria-label="修改 ${fmtMD(dateKey(plan.start))} ${fmtTime(plan.start)} 班表"`:''} class="seg-bar k-${x.kind}${x.plan ? ' is-plan' : ''}${x.kind === 'meal' ? ' is-thin' : ''}" style="left:${pct(s, base, end)};width:${w.toFixed(2)}%" title="${esc(x.label || '')} ${fmtTime(x.a)}–${fmtTime(x.b)}"><span>${esc(label)}</span></${tag}>`;
    }).join('');
    const nowLine = now >= base && now < end ? `<div class="now-line" style="left:${pct(now, base, end)}"></div>` : '';
    // 左欄：手機只寫「週一 12/7」；電腦再加工作簡稱（或者休假），完整名稱喺 title。
    const firstJob = shiftsOfWorkday(data, k).map((sh) => jobOf(data, sh.jobId)).filter(Boolean)[0];
    const note = off ? '休假' : firstJob ? jobShort(firstJob) : '';
    return `<div class="wk-row${k === activeKey ? ' is-today' : ''}">
      <div class="wk-day"><strong>${wdOfKey(k)}</strong><span>${fmtMD(k)}${note ? `<span class="wk-day-note"${firstJob && !off ? ` title="${esc(firstJob.name)}"` : ''}> · ${esc(note)}</span>` : ''}</span></div>
      <div class="wk-track${off && mode === 'workday' ? ' is-off' : ''}">${grid}${segs}${off && !segs ? '<span class="lane-empty">休假 · 不排班</span>' : ''}${nowLine}</div>
    </div>`;
  }).join('');
  return `<div class="wk-scroll-wrap"><div class="table-wrap"><div class="wk-grid"><div class="wk-row wk-head"><div class="wk-day"></div><div class="wk-track-head">${head}</div></div>${rows}</div></div></div>`;
}

function weekSummary(data, ws, now, idx) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(ws, i));
  let planned = 0;
  const count = Object.create(null);
  const recorded = new Set(data.sessions.map(s => s.shiftId).filter(Boolean));
  for (const k of days) {
    for (const sh of shiftsOfWorkday(data, k)) {
      if (!recorded.has(sh.id)) planned += sh.end - sh.start;
      // 按工作計（唔係按名），顯示簡稱。
      const job = jobOf(data, sh.jobId);
      const key = job?.id ?? '';
      count[key] = count[key] || { name: job ? jobShort(job) : '工作', n: 0 };
      count[key].n += 1;
    }
    // 已刪除、移動嘅班表仍可能被出勤紀錄引用；實際工時按工作日計一次。
    for (const s of idx.sessionsOf(k)) planned += sessionWorkMs(s, now);
  }
  const off = days.filter((k) => data.dayMarks.some((m) => m.date === k)).length;
  const plans = days.filter((k) => data.sleeps.some((s) => idx.sleepWorkday(s) === k)).length;
  const jobs = Object.values(count).map((c) => `${esc(c.name)} ${c.n}`).join(' · ') || '沒有排班';
  return `<section class="card card-ink kpi-card wk-kpi"><span class="muted-ink">本週工時（實際 + 計畫）</span>
    <div class="kpi-grid">
      <div><strong>${fmtDur(planned)}</strong><span>工時</span></div>
      <div><strong class="c-lime">${Object.values(count).reduce((a, b) => a + b.n, 0)}</strong><span>${jobs}</span></div>
      <div><strong>${off}</strong><span>休假日</span></div>
      <div><strong>${plans} / 7</strong><span>有睡眠紀錄或計畫</span></div>
    </div></section>`;
}

function templatesCard(data, ui) {
  if (!data.templates.length && !data.shifts.length && !ui.showTemplates) {
    return `<section class="card row-card"><div class="row-card-text"><strong>範本</strong><span>需要預先排班時才用</span></div><button type="button" class="btn btn-line btn-sm" data-action="show-templates">範本 ›</button></section>`;
  }
  const tpls = data.templates.map((t) => {
    const job = jobOf(data, t.jobId);
    return `<div class="tpl k-${jobKind(job)}"><i class="sw k-${jobKind(job)}"></i><div><strong>${esc(t.name || (job ? jobShort(job) : '班次'))}</strong><span>${esc(t.start)}–${esc(t.end)}${t.end <= t.start ? '（隔日）' : ''}</span></div><button type="button" class="icon-btn icon-btn-sm" data-action="tpl-delete" data-id="${esc(t.id)}" aria-label="刪除範本 ${esc(t.name)}">${icon('trash', 16)}</button></div>`;
  }).join('');
  const jobOpts = data.jobs.map((j) => `<option value="${esc(j.id)}">${esc(j.name)}</option>`).join('');
  return `<section class="card"><div class="card-head"><h2 class="card-title">範本</h2><span class="muted small">在月曆選日期後套用</span></div>
    <div class="tpl-list">${tpls || '<p class="muted">還沒有範本。</p>'}</div>
    ${data.jobs.length ? `<details class="more"><summary>新增範本</summary><form class="form" data-form="tpl-add">
      <div class="field-pair"><label class="field"><span>名稱</span><input name="name" placeholder="例如：夜班" required></label>
      <label class="field"><span>工作</span><select name="jobId">${jobOpts}</select></label></div>
      <div class="field-pair"><label class="field"><span>開始</span><input type="time" name="start" value="21:00" required></label>
      <label class="field"><span>結束</span><input type="time" name="end" value="09:00" required></label></div>
      <p class="fine">結束早於開始時，會自動當作隔日結束。</p>
      <button class="btn btn-ink" type="submit">儲存範本</button></form></details>`
      : '<p class="muted">先到「我的 › 工作設定」新增一份工作。</p><a class="btn btn-soft" href="#/settings">新增工作</a>'}
  </section>`;
}

function monthCalendar(data, ui, now, idx) {
  const mk = ui.monthKey || monthStartKey(dateKey(now));
  const first = fromKey(mk);
  const gridStart = weekStartKey(mk);
  const sleepBy = sleepByWorkday(data, now);
  const sel = new Set(ui.batch ? ui.batchDays : ui.calDay ? [ui.calDay] : []);
  const jobCount = Object.create(null);
  const cells = [];
  for (let i = 0; i < 42; i++) {
    const k = addDays(gridStart, i);
    const inMonth = fromKey(k).getMonth() === first.getMonth();
    if (i >= 35 && !inMonth && i % 7 === 0) break;
    const shifts = shiftsOfWorkday(data, k);
    const sessions = idx.sessionsOf(k);
    const off = data.dayMarks.some((m) => m.date === k);
    if (inMonth) for (const sh of shifts) { const job = jobOf(data, sh.jobId); const key = job?.id ?? ''; jobCount[key] = jobCount[key] || { name: job ? jobShort(job) : '工作', n: 0 }; jobCount[key].n += 1; }
    // 月曆格：電腦寫「簡稱 17:30」；手機只寫完整「17:30」（字至少 12px），完整名稱喺 title。
    const chips = shifts.map((sh) => {
      const job = jobOf(data, sh.jobId);
      const done = sessions.some((s) => s.shiftId === sh.id);
      return `<span class="cal-chip k-${jobKind(job)}${done ? '' : ' is-plan'}" title="${esc(job?.name ?? '')} ${fmtTime(sh.start)}"><span class="cal-chip-name">${esc(job ? jobShort(job) : '')} </span>${fmtTime(sh.start)}</span>`;
    }).join('') + sessions.filter((s) => !shifts.some(sh => sh.id === s.shiftId)).map((s) => {
      const job = jobOf(data, s.jobId);
      return `<span class="cal-chip k-${jobKind(job)}" title="${esc(job?.name ?? '工作')} ${fmtTime(s.start)}"><span class="cal-chip-name">${esc(job ? jobShort(job) : '工作')} </span>${fmtTime(s.start)}</span>`;
    }).join('');
    const sl = sleepBy[k];
    const slShort = sl ? `${Math.round(sl / (30 * 60000)) / 2}h` : '';
    cells.push(`<button type="button" class="cal-cell${inMonth ? '' : ' is-out'}${k === dateKey(now) ? ' is-today' : ''}${sel.has(k) ? ' is-selected' : ''}" data-action="cal-pick" data-key="${k}" ${shifts.length===1 ? `data-shift="${esc(shifts[0].id)}"` : ''} aria-pressed="${sel.has(k)}" aria-label="${fmtMD(k)} ${wdOfKey(k)}">
      <span class="cal-top"><span class="cal-num">${Number(k.slice(8))}</span>${sl ? `<span class="cal-sleep"><span class="cal-sleep-full">睡 ${fmtDur(sl).replace(' ', '')}</span><span class="cal-sleep-short">${slShort}</span></span>` : ''}</span>
      ${chips}${off ? '<span class="cal-off">休假</span>' : ''}
    </button>`);
  }
  const summary = Object.values(jobCount).map((c) => `<span class="chip chip-soft">${esc(c.name)} ${c.n}</span>`).join('');
  const offCount = data.dayMarks.filter((m) => m.date.startsWith(mk.slice(0, 7))).length;
  return `<section class="card month" aria-label="月曆">
    <div class="month-head">
      <div class="month-nav"><button type="button" class="icon-btn" data-action="month-shift" data-dir="-1" aria-label="上一個月">${icon('left', 18, 2)}</button><h2>${first.getFullYear()} 年 ${first.getMonth() + 1} 月</h2><button type="button" class="icon-btn" data-action="month-shift" data-dir="1" aria-label="下一個月">${icon('right', 18, 2)}</button></div>
      <div class="month-tools">${summary}${offCount ? `<span class="chip chip-soft">休假 ${offCount}</span>` : ''}<button type="button" class="btn btn-sm ${ui.batch ? 'btn-ink' : 'btn-line'}" data-action="batch-toggle" aria-pressed="${ui.batch}">${ui.batch ? '完成多選' : '多選日期'}</button></div>
    </div>
    <div class="cal-week">${['一', '二', '三', '四', '五', '六', '日'].map((d) => `<span>週${d}</span>`).join('')}</div>
    <div class="cal-grid">${cells.join('')}</div>
    ${dayPanel(data, ui, now)}
  </section>`;
}

function dayPanel(data, ui, now) {
  const keys = ui.batch ? ui.batchDays : ui.calDay ? [ui.calDay] : [];
  if (!keys.length) return `<div class="day-panel muted">${ui.batch ? '點選要排班的日期，再套用範本。' : '點一天查看或修改那天的班次。'}</div>`;
  const tplBtns = data.templates.map((t) => `<button type="button" class="btn btn-soft btn-sm" data-action="tpl-apply" data-id="${esc(t.id)}">套用「${esc(t.name)}」</button>`).join('');
  if (ui.batch) {
    return `<div class="day-panel"><strong>已選 ${keys.length} 天</strong><div class="btn-wrap">${tplBtns || '<span class="muted">先建立範本</span>'}<button type="button" class="btn btn-line btn-sm" data-action="batch-off">標記休假</button><button type="button" class="btn btn-line btn-sm" data-action="batch-clear">清除選取</button><button type="button" class="btn btn-line" data-action="batch-remove">清除所選日的排班</button></div></div>`;
  }
  const k = keys[0];
  const shifts = shiftsOfWorkday(data, k);
  const off = data.dayMarks.some((m) => m.date === k);
  const list = shifts.map((sh) => {
    const job = jobOf(data, sh.jobId);
    const done = data.sessions.some((s) => s.shiftId === sh.id);
    const timeStr = `${fmtTime(sh.start)} → ${wdOfKey(dateKey(sh.end))} ${fmtTime(sh.end)}`;
    return `<li><button type="button" class="btn btn-line shift-btn" data-action="shift-editor" data-id="${esc(sh.id)}"><span class="shift-btn-top"><i class="sw k-${jobKind(job)}"></i><strong>${esc(job?.name || '工作')}</strong>${done ? '<span class="chip chip-real">已有出勤</span>' : ''}</span><span class="shift-btn-time">${timeStr}</span></button></li>`;
  }).join('');
  return `<div class="day-panel">
    <div class="day-panel-head"><strong>${wdOfKey(k)} ${fmtMD(k)}${k === dateKey(now) ? ' · 今天' : ''}</strong><button type="button" class="btn btn-line btn-sm" data-action="day-off" data-key="${k}">${off ? '取消休假' : '標記休假'}</button></div>
    ${list ? `<ul class="shift-list">${list}</ul>` : `<p class="muted">${off ? '休假，沒有排班。' : '沒有排班。'}</p>`}
    <div class="btn-wrap">${tplBtns}</div>
    ${data.jobs.length ? `<button type="button" class="btn btn-line" data-action="shift-editor" data-key="${k}">加入自訂班次</button>` : '<a class="btn btn-line" href="#/settings">先到「我的」新增工作</a>'}
  </div>`;
}

// 一頁分兩個分頁（P7）：「一週作息」＝回顧（橫條圖、本週工時）；「排班」＝做排班（複製上一週、範本、月曆、多選）。
// 兩個都保留，記住上次揀邊個；兩邊共用同一條「‹ 12/7 – 12/13 ›」。
export function weekView(ctx) {
  const { data, now, ui } = ctx;
  const idx = workdayIndex(data, now);
  const ws = addDays(weekStartKey(ctx.wd), ui.weekOffset * 7);
  const we = addDays(ws, 6);
  const tab = ui.weekTab === 'plan' ? 'plan' : 'life';
  const n = ui.weekOffset || 0;
  const rel = n === 0 ? '本週' : n === -1 ? '上一週' : n === 1 ? '下一週' : `${Math.abs(n)} 週${n < 0 ? '前' : '後'}`;
  const nav = `<div class="day-nav wk-nav"><button type="button" class="icon-btn" data-action="week-shift" data-dir="-1" aria-label="上一週">${icon('left', 18, 2)}</button><div class="day-nav-text"><strong>${fmtMD(ws)} – ${fmtMD(we)}</strong><span>${rel}</span></div><button type="button" class="icon-btn" data-action="week-shift" data-dir="1" aria-label="下一週">${icon('right', 18, 2)}</button></div>`;
  const head = pageHead('一週作息與班表', tab === 'plan' ? '複製上一週、範本、月曆都喺呢度' : '實際、計畫、休假一起看', seg('weekTab', '顯示', [['life', '一週作息'], ['plan', '排班']], tab));
  if (tab === 'plan') {
    const prev = addDays(ws, -7);
    const copy = `<section class="card row-card wk-copy"><div class="wk-copy-main"><div class="row-card-text"><strong>複製上一週的班表</strong><span>${fmtMD(prev)}–${fmtMD(addDays(prev, 6))} → ${fmtMD(ws)}–${fmtMD(we)} · 已有班次或休假的日子會跳過</span></div><button type="button" class="btn btn-line btn-sm" data-action="copy-week" data-week="${ws}" aria-label="預覽：複製上一週的班表">預覽</button></div>${nav}</section>`;
    const cal = monthCalendar(data, ui, now, idx);
    const tpl = templatesCard(data, ui);
    return `${head}${ctx.isDesktop ? `<div class="grid-1-2">${copy}${tpl}</div>${cal}` : `${copy}${cal}${tpl}`}`;
  }
  const legendJobs = data.jobs.length ? data.jobs : [{ name: '工作', color: 'work' }];
  return `${head}${nav}
    <section class="card"><div class="wk-note-row">${seg('weekMode', '排列方式', [['workday', '按工作日'], ['calendar', '按日曆日']], ui.weekMode)}<span class="wk-swipe-hint mobile-only">左右滑動看整日 →</span></div><p class="muted small wk-note">${ui.weekMode === 'workday' ? '每行是一個工作日；夜班和下班後的事不會被午夜切開。' : '每行是一個日曆日 00:00–24:00；夜班在午夜切開，標示「接續」。'}</p>${weekGrid(data, ws, ui.weekMode, now, idx, ctx.wd)}
    <div class="legend">${legendJobs.map((j) => `<span title="${esc(j.name)}"><i class="sw k-${jobKind(j)}"></i>${esc(jobShort(j))}</span>`).join('')}<span><i class="sw k-commute"></i>通勤</span><span><i class="sw k-sleep"></i>睡眠</span><span><i class="sw k-meal"></i>用餐</span><span><i class="sw is-plan-sw"></i>計畫</span></div></section>
    ${weekSummary(data, ws, now, idx)}`;
}
