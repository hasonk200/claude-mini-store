import { esc, icon, bubble, seg, stateTag } from '../ui.js';
import { dateKey, fmtTime, wdOf, fmtMD, wdOfKey, wdShort, fmtDur, addDays, weekStartKey, dayStart, dayEnd, HOUR, daysBetween } from '../time.js';
import {
  workdayEvents, workdaySpan, sessionsOfWorkday, splitWorkByDay, sessionWorkMs, calendarAllocation, intervalsAround, totalOf, clip, sleepWorkday, shiftsOfWorkday, wakeSpan
} from '../logic.js';
import { ribbon, legend, pageHead, dayNav, dayBand, phaseOf } from './shared.js';
import { refKey } from './today.js';
import { findWorkdayTargets } from '../actions.js';

function weekStrip(data, key, now) {
  const start = weekStartKey(key);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  return `<div class="week-strip" role="group" aria-label="本週">${days.map((k) => {
    const hasWork = sessionsOfWorkday(data, k).length || shiftsOfWorkday(data, k).length;
    const off = data.dayMarks.some((m) => m.date === k);
    const today = k === dateKey(now);
    return `<button type="button" data-action="tl-day" data-key="${k}" aria-pressed="${k === key}" class="${today ? 'is-today' : ''}">
      <span>${wdShort(k)}</span><strong>${Number(k.slice(8))}</strong><i class="dot ${hasWork ? 'k-work' : off ? 'is-off' : 'is-none'}"></i></button>`;
  }).join('')}</div>`;
}

function workdayList(data, wd, now) {
  const ev = workdayEvents(data, wd, now);
  if (!ev.length) return `<div class="card"><p class="muted">這個工作日還沒有紀錄或排班。</p><div class="btn-wrap"><button type="button" class="btn btn-ink" data-action="open-trip" data-wd="${wd}">補一整趟返工</button><button type="button" class="btn btn-line" data-action="open-record" data-wd="${wd}">補其他</button></div></div>`;
  const renderList = (list) => {
    let prevKey = wd;
    return list.map((e, i) => {
      let divider = '';
      const k = dateKey(e.t);
      if (k !== prevKey) {
        const label = k > wd ? `午夜 · 進入${wdOf(e.t)}，仍屬${wdOfKey(wd)}工作日`
          : k < wd ? `${wdOf(e.t)} ${fmtMD(k)} · 早於工作日 ${daysBetween(k, wd)} 天，仍屬${wdOfKey(wd)}工作日`
          : `${wdOfKey(wd)} ${fmtMD(wd)} · 工作日當天`;
        divider = `<li class="tl-divider${k < wd ? ' is-warn' : ''}"><span>${label}</span></li>`;
        prevKey = k;
      }
      const last = i === list.length - 1;
      return `${divider}<li class="tl-item${last ? ' is-last' : ''} k-${e.kind}">
        <div class="tl-time${e.plan ? ' is-plan-text' : ''}"><strong>${fmtTime(e.t)}</strong><span>${wdOf(e.t)}</span></div>
        <div class="tl-rail">${bubble(e.icon, e.kind, { plan: e.plan, iconSize: 18 })}<i></i></div>
        <button type="button" class="tl-body" data-action="edit-ref" data-ref="${esc(refKey(e.ref))}" data-t="${esc(e.t)}" data-title="${esc(e.title)}" data-plan="${e.plan ? 1 : 0}">
          <strong>${esc(e.title)}</strong>${e.detail ? `<span>${esc(e.detail)}</span>` : ''}${e.pending ? stateTag('pending') : e.plan ? stateTag('plan') : ''}${e.verified ? stateTag('verified') : ''}
        </button>
        <div class="tl-vf">${e.plan ? '' : verifyBtn(e)}</div>
      </li>`;
    }).join('');
  };
  const future = ev.filter((e) => e.plan && e.t > now);
  const splitFuture = future.length > 3;
  const mainEv = splitFuture ? ev.filter((e) => !(e.plan && e.t > now)) : ev;
  const items = renderList(mainEv);
  const futureHTML = splitFuture ? `<details class="tl-future"><summary>之後的計畫（${future.length} 項）</summary><ol class="tl">${renderList(future)}</ol></details>` : '';
  return `<div class="card"><div class="card-head"><h2 class="card-title">事件紀錄（${ev.length} 項）</h2><button type="button" class="btn btn-soft btn-sm" data-action="open-trip" data-wd="${wd}">整趟修改</button></div><p class="muted small tl-note">${verifiedNote(ev)}右邊圓圈剔咗即係已核對；點項目可以修改</p>${sessionsOfWorkday(data,wd).map(s=>{
    const j=data.journeys.find(x=>x.sessionId===s.id);
    const step=s.end==null?'clockOut':j?.home==null?'home':null;
    return step?`<button type="button" class="btn btn-line" data-action="open-trip" data-wd="${wd}" data-sid="${esc(s.id)}" data-step="${step}">${fmtTime(s.start)} 班 · 補記${step==='home'?'到家':'下班'}</button>`:'';
  }).join('')}<ol class="tl">${items}</ol>${futureHTML}</div>`;
}

// 這個工作日有幾個時間已經驗證（計畫不算）。
function verifiedNote(ev) {
  const real = ev.filter((e) => !e.plan);
  if (!real.length) return '';
  return `已核對 ${real.filter((e) => e.verified).length}／${real.length} · `;
}

// 時間旁邊的小勾勾：點一下打勾（已驗證），再點取消。
function verifyBtn(e) {
  return `<button type="button" class="vf-btn${e.verified ? ' is-on' : ''}" data-action="toggle-verified" data-ref="${esc(refKey(e.ref))}" data-t="${esc(e.t)}" data-on="${e.verified ? 1 : 0}" aria-pressed="${!!e.verified}" aria-label="${e.verified ? '取消已核對' : '標成已核對'}">${icon('check', 12, 3.4)}</button>`;
}

function workdaySummary(data, wd, now) {
  const sessions = sessionsOfWorkday(data, wd);
  const work = sessions.reduce((n, s) => n + sessionWorkMs(s, now), 0);
  const split = {};
  for (const s of sessions) for (const [k, v] of Object.entries(splitWorkByDay(s, now))) split[k] = (split[k] || 0) + v;
  const pending = sessions.filter((s) => s.endPending && s.end == null).length;
  // 有班次但收工未補：寫「待補收工」，不要寫成「沒有出勤」。
  const splitText = (Object.entries(split).map(([k, v]) => `${wdShort(k)} ${fmtDur(v)}`).join(' · ')
    || (pending ? '收工時間未知，補上後才計工時' : '沒有出勤')) + (pending && Object.keys(split).length ? ` · 另有 ${pending} 班待補收工` : '');
  const [a, b] = workdaySpan(data, wd, now);
  const items = intervalsAround(data, a, b, now).filter((x) => !x.plan);
  const commute = totalOf(items.filter((x) => x.kind === 'commute').map((x) => [x.a, x.b]));
  const sleeps = data.sleeps.filter((s) => sleepWorkday(s, data) === wd && s.start != null);
  const sleepMs = totalOf(sleeps.map((s) => [s.start, s.end ?? now]));
  const sleeping = sleeps.some((s) => s.end == null);
  // 三張摘要卡都可以點：打開「補登一個時間」，並直接選到最需要補的那一項。
  const tg = findWorkdayTargets(data, wd);
  const sess = tg.session;
  const jr = tg.journey;
  const workStep = pending ? 'clockOut' : !sess || sess.start == null ? 'clockIn' : sess.end == null ? 'clockOut' : 'clockIn';
  const commuteStep = ['out', 'arrive', 'home'].find((k) => jr?.[k] == null) || 'out';
  const card = (cls, label, value, note, action, step) =>
    `<button type="button" class="card mini mini-btn ${cls}" data-action="${action}" data-wd="${wd}" data-step="${step}" aria-label="修改${label}"><span>${label}</span><strong>${value}</strong><small>${note}</small></button>`;
  return `<section class="summary-3">
    ${card(pending && !work ? 'is-pending' : '', '工時', pending && !work ? '待補收工' : fmtDur(work), esc(splitText), 'open-trip', workStep)}
    ${card('', '通勤', fmtDur(commute), '只計有完整起止的路程', 'open-trip', commuteStep)}
    ${card('k-sleep-soft', '睡眠', sleeps.length ? fmtDur(sleepMs) : '—', sleeping ? '進行中，計至現在' : sleeps.length ? '實際' : '未記錄', 'open-record', 'sleepPair')}
  </section>`;
}

function calendarView(data, key, now, isDesktop = false) {
  const a = dayStart(key);
  const b = dayEnd(key);
  const al = calendarAllocation(data, key, now);
  const plannedSleep = totalOf(clip(intervalsAround(data, a, b, now).filter((x) => x.plan && x.kind === 'sleep').map((x) => [x.a, x.b]), a, b));
  const rows = [
    ['work', '工作', al.work, '跨日班次按實際日期拆開'],
    ['commute', '通勤', al.commute, '去程與回程'],
    ['sleep', '睡眠', al.sleep, plannedSleep ? `另有計畫 ${fmtDur(plannedSleep)}，未發生前不計入` : '只計實際紀錄'],
    ['meal', '用餐', al.meal, '與工作重疊的時間不重複計入合計'],
    ['none', '未安排／未記錄', al.unscheduled, now < b ? '計至現在；沒有紀錄的時間可能偏高' : '沒有紀錄的空檔']
  ];
  const heroBox = isDesktop
    ? `<div class="card"><div class="card-head"><h2 class="card-title">${wdOfKey(key)} ${fmtMD(key)}</h2><span class="muted small">00:00 → 24:00${al.length !== 24 * HOUR ? `（今天有 ${Math.round(al.length / HOUR)} 小時）` : ''}</span></div>${ribbon(data, a, b, now, { lanes: true })}${legend(false, data, { short: true })}</div>`
    : `<div class="dayhero tl-band tl-cal" data-phase="${phaseOf(now)}"><div class="tl-cal-head"><h2 class="card-title">${wdOfKey(key)} ${fmtMD(key)}</h2><span class="muted small">00:00 → 24:00${al.length !== 24 * HOUR ? `（今天有 ${Math.round(al.length / HOUR)} 小時）` : ''}</span></div>${dayBand(data, a, b, now)}${legend(false, data, { short: true })}</div>`;
  return `${heroBox}
  <ul class="card alloc">${rows.map(([k, l, v, n]) => `<li><i class="sw k-${k}"></i><div><strong>${l}</strong><span>${esc(n)}</span></div><b>${fmtDur(v)}</b></li>`).join('')}</ul>
  <p class="fine">過午夜嘅一更（或者一覺）會分開兩日畫：色條由 00:00 開始，即係前一日延續落嚟；去到 24:00，即係第二日先完。工時按實際日期分開；收入只歸在開始上班那天，不會算兩次。</p>`;
}

function spanText(data, key) {
  const ws = wakeSpan(data, key);
  if (!ws) return '沒有主睡眠紀錄時，按上班日期';
  return `由${wdOf(ws.start)} ${fmtTime(ws.start)} 瞓醒${ws.end ? ` 到${wdOf(ws.end)} ${fmtTime(ws.end)} 瞓醒` : ' 開始'}`;
}

export function timelineView(ctx) {
  const { data, now, ui } = ctx;
  const mode = ui.tlMode;
  const key = mode === 'workday' ? ctx.wd : (ui.calKey || dateKey(now));
  return `${pageHead('時間線', mode === 'workday' ? '把同一班的通勤、工作與睡眠接在一起' : '按日曆日查看 00:00–24:00')}
    ${seg('tlMode', '查看方式', [['workday', '工作日'], ['calendar', '日曆日']], mode)}
    ${weekStrip(data, key, now)}
    ${mode === 'workday'
      ? `${dayNav('tl-shift', `${wdOfKey(key)}工作日 · ${fmtMD(key)}`, spanText(data, key))}${ctx.isDesktop ? `<div class="card">${(() => { const [a, b] = workdaySpan(data, key, now); return ribbon(data, a, b, now, { lanes: true }); })()}${legend(true, data, { short: true })}</div>` : `<div class="dayhero tl-band" data-phase="${phaseOf(now)}">${(() => { const [a, b] = workdaySpan(data, key, now); return dayBand(data, a, b, now); })()}</div>`}<div class="grid-2-1 tl-grid">${workdayList(data, key, now)}<div class="stack">${workdaySummary(data, key, now)}</div></div>`
      : `${dayNav('tl-shift', `${wdOfKey(key)} ${fmtMD(key)}`, '日曆日')}${calendarView(data, key, now, ctx.isDesktop)}`}`;
}
