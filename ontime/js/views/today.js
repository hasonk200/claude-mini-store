import { reminders, staleJourney } from '../planning.js';
import { esc, icon, bubble, durHTML, STEP_ICON, STEP_KIND, seg, stateTag, verifyToggle } from '../ui.js';
import { dateKey, fmtTime, wdOf, fmtDayMD, wdOfKey, fmtMD, MIN, HOUR, fmtDur, fmtDurLong, toDateInput, toTimeInput } from '../time.js';
import {
  STEPS, STEP_LABEL, lastMeal, awakeSince, sleepLast24h, currentCycle, nextStep, statusOf, beforeBedBudget, shiftOf, sessionWorkMs,
  workdaySpan, workdayEvents, jobOf, shiftsOfWorkday, currentWorkday, pendingItems, activeSession, workEndEstimate,
  homeSuggestion, latestOpenSleep
} from '../logic.js';
import { findWorkdayTargets } from '../actions.js';
import { ribbon, legend, dayBand, phaseOf, phaseName, syncSummary } from './shared.js';
import { heroHTML } from './hero.js';

export function heroFor(data, wd, cycle, now, compact = false, collapsed = false) {
  const st = statusOf(cycle, data, now);
  const s = cycle.session;
  const sh = s ? shiftOf(data, s) : null;
  const hour = new Date(now).getHours();
  const late = hour >= 21 || hour < 5;
  const H = {
    work: sh && sh.end > now ? `工作中，還有 ${fmtDurLong(sh.end - now)}。` : `工作中，已經 ${fmtDurLong(s ? sessionWorkMs(s, now) : 0)}。`,
    break: '休息一下，喝口水。',
    off: '下班了，準備回家。',
    ride2: '回家路上，慢慢來。',
    ride: '在路上，準時到。',
    out: '出門了，路上小心。',
    arrive: '到了，準備上班。',
    sleep: '好好睡一覺。',
    free: late ? '晚安，好好休息。' : '今天，留點時間給自己。'
  };
  const b = beforeBedBudget(data, now);
  const upcoming = data.shifts.filter((x) => x.start > now).sort((x, y) => x.start - y.start)[0];
  let line = '';
  if (b.state === 'ok') line = `睡前還有 ${fmtDur(b.free)} 未安排`;
  else if (b.state === 'unknown-end') line = `距離入睡 ${fmtDur(b.countdown)} · 收工時間未知`;
  else if (b.state === 'unset' && awakeSince(data, now)) line = `距離上次記錄起床 ${fmtDur(awakeSince(data, now).ms)}`;
  else if (st.key === 'sleep') line = `入睡 ${fmtTime(st.since)} · 已睡 ${fmtDur(now - st.since)}`;
  else if (upcoming) line = `下一班 ${wdOf(upcoming.start)} ${fmtTime(upcoming.start)}`;
  return heroHTML({ state: st.key, now, headline: H[st.key] || '', line, eyebrow: `ONTIME · ${wdOfKey(wd)}工作日`, compact, collapsed });
}

function stepValues(data, wd, cycle) {
  const useCycle = cycle.session || cycle.journey;
  const tg = findWorkdayTargets(data, wd);
  const s = useCycle ? cycle.session : tg.session;
  const j = useCycle ? cycle.journey : tg.journey;
  const sh = (s && shiftOf(data, s)) || tg.shift;
  const st = data.settings;
  const plan = {
    out: sh ? sh.start - (st.commuteOutMin ?? 45) * MIN : null,
    clockIn: sh?.start ?? null,
    clockOut: sh?.end ?? null,
    home: sh ? sh.end + (st.commuteBackMin ?? 45) * MIN : null
  };
  const val = (k) => (k === 'clockIn' ? s?.start : k === 'clockOut' ? s?.end : j?.[k]) ?? null;
  return { val, plan, session: s, journey: j, shift: sh };
}

function stepper(data, wd, cycle, now) {
  const { val, plan } = stepValues(data, wd, cycle);
  const active = cycle.session || cycle.journey;
  const next = active ? nextStep(cycle) : null;
  let doneCount = 0;
  STEPS.forEach((k, i) => { if (val(k) != null) doneCount = i + 1; });
  const items = STEPS.map((k) => {
    const v = val(k);
    const isCur = k === next;
    const p = plan[k];
    const time = v != null ? fmtTime(v) : p != null ? fmtTime(p) : '—';
    const note = v != null ? wdOf(v) : p != null ? '計畫' : '未記錄';
    return `<li class="step${v != null ? ' is-done' : ''}${isCur ? ' is-current' : ''}" data-action="open-trip" data-wd="${wd}" data-step="${k}">
      ${bubble(STEP_ICON[k], STEP_KIND[k], { done: v != null, current: isCur, empty: v == null && !isCur, size: 'lg', iconSize: 20 })}
      <span class="step-label">${STEP_LABEL[k]}</span>
      <span class="step-time">${time}</span>
      <span class="step-note">${note}</span>
    </li>`;
  }).join('');
  const prog = Math.max(0, doneCount - 1) / (STEPS.length - 1) * 100;
  return `<ol class="stepper" style="--prog:${prog.toFixed(1)}%">${items}</ol>`;
}

function statusCard(data, wd, cycle, now, manual = false, bare = false) {
  const st = statusOf(cycle, data, now);
  const s = cycle.session;
  const sh = s ? shiftOf(data, s) : null;
  let sub = '';
  let progress = '';
  if (st.key === 'sleep') sub = `入睡 ${wdOf(st.since)} ${fmtTime(st.since)} · 已睡 ${fmtDurLong(now - st.since)}`;
  else if (st.key === 'work' || st.key === 'break') {
    const worked = sessionWorkMs(s, now);
    sub = `上班 ${wdOf(s.start)} ${fmtTime(s.start)} · 已工作 ${fmtDurLong(worked)}`;
    if (st.key === 'break') sub = `休息開始 ${fmtTime(st.since)} · ${fmtDurLong(now - st.since)}`;
    if (sh) {
      const p = Math.min(100, Math.max(0, ((now - s.start) / (sh.end - s.start)) * 100));
      progress = `<div class="progress"><div class="progress-bar"><i style="width:${p.toFixed(1)}%"></i></div><div class="progress-legend"><span>上班 ${wdOf(s.start)} ${fmtTime(s.start)}</span><span>預計下班 ${wdOf(sh.end)} ${fmtTime(sh.end)}</span></div></div>`;
    }
  } else if (st.key === 'rest') sub = `休息開始 ${fmtTime(st.since)} · ${fmtDurLong(now - st.since)}`;
  else if (st.since) sub = `${{ out: '出門', ride: '上車', arrive: '抵達', off: '下班', ride2: '上車' }[st.key] || ''} ${wdOf(st.since)} ${fmtTime(st.since)}`;
  else {
    const upcoming = data.shifts.filter((x) => x.start > now).sort((a, b) => a.start - b.start)[0];
    sub = upcoming ? `下一班 ${wdOf(upcoming.start)} ${fmtMD(dateKey(upcoming.start))} ${fmtTime(upcoming.start)} · ${esc(jobOf(data, upcoming.jobId)?.name ?? '')}` : '目前沒有排班';
  }

  // 主掣跟場合變：瞓醒、去瞓、食飯、通勤下一步，估你而家最可能想記邊樣；其他一樣一撳就到。
  const buttons = [];
  let wakeFix = '';
  if (st.key === 'sleep') {
    buttons.push(`<button type="button" class="btn btn-lime btn-block main-act" data-action="wake">現在起床</button>`);
    wakeFix = '<button type="button" class="link-ink" data-action="quick-wake">唔係啱啱起身？改起身時間</button>';
  } else {
    const ns = nextStep(cycle) || 'out';
    const sug = homeSuggestion(data, now, cycle);
    const nowTag = manual ? ' · 現在' : '';
    const main = sug === 'wake' ? ['quick-wake', '', '我瞓醒喇']
      : sug === 'sleep' ? ['sleep-start', '', '去瞓 · 現在入睡']
      : sug === 'meal' ? ['quick-meal', '', '食咗飯 · 現在']
      : ['step', ` data-step="${ns}"`, `記錄${STEP_LABEL[ns]} · 現在`];
    buttons.push(`<button type="button" class="btn btn-lime btn-block main-act" data-action="${main[0]}"${main[1]}>${main[2]}</button>`);
    const alt = [];
    if (main[0] !== 'step') alt.push([ns, `記錄${STEP_LABEL[ns]}`]);
    if (ns === 'out') alt.push(['clockIn', '直接上班']);
    if (ns === 'ride') alt.push(['arrive', '步行直接抵達']);
    if (ns === 'arrive') alt.push(['clockIn', '直接上班']);
    if (ns === 'ride2') alt.push(['home', '直接到家']);
    const altHTML = alt.map(([k, l]) => `<button type="button" class="btn btn-ghost-dark" data-action="step" data-step="${k}">${l}${nowTag}</button>`).join('');
    // 休息一律可以按：上班中記的是班內休息，沒班時記獨立休息。
    const resting = st.key === 'break' || st.key === 'rest';
    const brk = `<button type="button" class="btn btn-ghost-dark" data-action="break">${resting ? '結束休息' : '開始休息'}${nowTag}</button>`;
    buttons.push(`<div class="btn-row">${altHTML}${brk}</div>`);
  }
  // 切到別的工作日時，這張卡的按鈕仍然是「記錄現在」；講清楚，補舊日請用補登。
  const nowNote = manual ? `<div class="status-now-note">這裡的按鈕記錄的是<strong>現在 ${wdOf(now)} ${fmtMD(dateKey(now))} ${fmtTime(now)}</strong>，不是 ${wdOfKey(wd)} ${fmtMD(wd)}。</div>` : '';
  const stale = staleJourney(data, now, cycle);
  const staleNote = stale ? `<div class="stale-banner" role="status"><strong>${fmtTime(stale.t)} ${STEP_LABEL[stale.step]}，已過 ${fmtDurLong(stale.ms)} 仲未上班</strong><span>呢趟係咪冇返工，或者漏記咗上班？</span><div class="btn-pair"><button type="button" class="btn btn-sm btn-ghost-dark" data-action="open-trip" data-jid="${esc(stale.journey.id)}" data-wd="${wd}" data-step="clockIn">補記呢趟</button><button type="button" class="btn btn-sm btn-ghost-dark" data-action="stale-clear" data-jid="${esc(stale.journey.id)}">當冇返工・清除</button></div></div>` : '';
  if (bare) {
    const job = s ? jobOf(data, s.jobId)?.name ?? '' : '';
    return `<div class="status-body">
    <div class="status-main"><div class="status-title">${esc(st.title)}${job ? `<span class="status-job">${esc(job)}</span>` : ''}</div><div class="status-sub">${sub}</div></div>
    ${progress}
    ${staleNote}
    ${nowNote}
    ${buttons.join('')}
    <div class="status-links">${wakeFix}<button type="button" class="link-ink" data-action="open-record">${manual ? `補登 ${wdOfKey(wd)} ${fmtMD(wd)} 的時間` : '補登其他時間'}</button></div>
  </div>`;
  }
  return `<section class="card card-ink status-card" aria-label="現在狀態">
    <div class="status-top"><span class="live-dot"></span>現在狀態<span class="spacer"></span><span class="muted-ink">${esc(s ? jobOf(data, s.jobId)?.name ?? '' : '')}</span></div>
    <div class="status-main"><div class="status-title">${esc(st.title)}</div><div class="status-sub">${sub}</div></div>
    ${progress}
    ${staleNote}
    ${nowNote}
    ${buttons.join('')}
    ${wakeFix}
    <button type="button" class="link-ink" data-action="open-record">${manual ? `補登 ${wdOfKey(wd)} ${fmtMD(wd)} 的時間` : '補登其他時間'}</button>
  </section>`;
}

function budgetCards(data, now) {
  const b = beforeBedBudget(data, now);
  if (b.state === 'sleeping') {
    return `<section class="metric-pair"><div class="card metric"><span class="metric-label">睡前未安排</span><span class="metric-value">—</span><span class="metric-note">正在睡眠</span><button class="btn btn-soft metric-btn" data-action="plan-clock">設定睡眠計畫</button></div><div class="card metric"><span class="metric-label">距離預計入睡</span><span class="metric-value">—</span><span class="metric-note">起床後重新計算</span></div></section>`;
  }
  const countdown = `<div class="card metric"><span class="metric-label">距離預計入睡</span>${durHTML(b.countdown, 'metric-value')}<span class="metric-note">${wdOf(b.target)} ${fmtTime(b.target)} · 仍含工作</span></div>`;
  if (b.state === 'unknown-end') {
    // 正在上班但不知道幾點收工：不估空檔，只保留倒數，讓你補一個預計收工時間。
    const why = b.reason === 'overtime' ? '已過排班的下班時間，還沒收工' : '這一班沒有排班，不知道幾點收工';
    return `<section class="metric-pair">
    <div class="card metric"><span class="metric-label">睡前未安排</span><span class="metric-value metric-text">收工時間未知</span><span class="metric-note">${why}</span><button type="button" class="btn btn-soft btn-sm metric-btn" data-action="expected-end-open" data-id="${esc(b.session.id)}">填預計收工</button></div>
    ${countdown}
  </section>`;
  }
  if (b.state === 'unset') {
    // 睡眠紀錄不齊時，不顯示「已清醒很久」或「睡了 0 小時」這種誤導的大數字。
    const aw = awakeSince(data, now);
    const sl = sleepLast24h(data, now);
    const span = 24 * HOUR;
    const bars = sl.parts.map(([x, y]) => `<i style="left:${(((x - sl.from) / span) * 100).toFixed(1)}%;width:${(((y - x) / span) * 100).toFixed(1)}%"></i>`).join('');
    const addSleep = '<button type="button" class="btn btn-soft btn-sm metric-btn" data-action="open-record" data-step="sleepPair">補記睡眠</button>';
    const unknown = '<span class="metric-value metric-text">未記錄</span>';
    const awNote = !aw ? '還沒有起床紀錄' : `上次記錄起床 ${wdOf(aw.since)} ${fmtMD(dateKey(aw.since))} ${fmtTime(aw.since)}${aw.ms > 20 * HOUR ? ' · 可能漏記了睡眠' : ''}`;
    return `<section class="metric-pair">
    <div class="card metric"><span class="metric-label">距離上次記錄起床</span>${aw ? durHTML(aw.ms, 'metric-value') : unknown}<span class="metric-note">${awNote}</span>${!aw || aw.ms > 20 * HOUR ? addSleep : ''}<button type="button" class="btn btn-soft metric-btn" data-action="plan-clock">設定睡眠計畫</button></div>
    <div class="card metric k-sleep-soft"><span class="metric-label">過去 24 小時睡了</span>${sl.parts.length ? `${durHTML(sl.ms, 'metric-value c-sleep')}<span class="sleep24" aria-hidden="true">${bars}</span><span class="metric-note">分 ${sl.parts.length} 段 · 只計有記錄的睡眠</span>` : `${unknown}<span class="metric-note">這 24 小時沒有睡眠紀錄</span>${addSleep}`}</div>
  </section>`;
  }
  const we = b.workEnd;
  const workNote = we?.source === 'expected'
    ? `已扣工作（預計 ${fmtTime(we.at)} 收工）、通勤、已確認用餐 <button type="button" class="link-inline" data-action="expected-end-open" data-id="${esc(we.session.id)}">改</button>`
    : '已扣工作、通勤、已確認用餐';
  return `<section class="metric-pair">
    <div class="card metric"><span class="metric-label">睡前未安排</span>${durHTML(b.free, 'metric-value c-sleep')}<span class="metric-note">${workNote}</span></div>
    ${countdown}
  </section>`;
}

export function lastMealLine(data, now) {
  const lm = lastMeal(data, now);
  if (!lm) return '<div class="last-meal">還沒有用餐紀錄</div>';
  const long = lm.ms >= 6 * HOUR;
  return `<div class="last-meal${long ? ' is-long' : ''}">${icon('clock', 15, 2)}<span>距離上一餐已過 <b>${fmtDurLong(lm.ms)}</b> · 上一餐 ${esc(lm.meal.name || '用餐')} ${wdOf(lm.at)} ${fmtTime(lm.at)}</span><button type="button" class="link-inline" data-action="meal-quick-open" data-id="${esc(lm.meal.id)}" aria-label="修改上一餐的時間">改</button></div>`;
}

// 提醒動作用返類別顏色同圖示：起身係晨光橙、食飯係用餐紅、到家係到家綠、收入係外送綠。
const ACT_KIND = { 'quick-wake': 'wake', 'sleep-catchup': 'wake', 'quick-meal': 'meal', 'meal-open': 'meal', 'open-trip': 'home', 'income-open': 'deliv', 'sleep-start': 'sleep' };
const ACT_ICON = { 'quick-wake': 'sun', 'sleep-catchup': 'sun', 'quick-meal': 'meal', 'meal-open': 'meal', 'open-trip': 'home', 'income-open': 'wallet', 'sleep-start': 'moon' };

// 首頁「需要補的紀錄」：待補收工、未記到家、未記錄睡眠、計畫中但未確認的餐。
export function pendingCard(data, now) {
  const brandNew = !data.sessions.length && !data.journeys.length && !data.sleeps.length && !data.meals.length && !(data.rests || []).length;
  if (brandNew) {
    return '<section class="card welcome-card" aria-label="開始記錄"><h2 class="card-title">開始記第一筆</h2><p class="muted small">撳上面主掣開始出門或上班，或者喺上面三粒快捷掣記低啱啱嗰覺同上一餐。</p></section>';
  }
  const extra = reminders(data, now);
  const items = pendingItems(data,now).filter(x=>x.kind==='pending-end' || x.kind==='sleep' && data.settings.reminders?.sleep!==false && !extra.some(r=>r.action==='quick-wake' || r.action==='sleep-catchup'));
  for(const m of data.meals.filter(m=>m.confirmed===false && m.start<=now).sort((a,b)=>b.start-a.start)) items.push({kind:'meal',t:m.start,id:m.id,name:m.name||'用餐'});
  items.unshift(...extra);
  if (!items.length) return '';
  const when = (t) => `${wdOf(t)} ${fmtMD(dateKey(t))} ${fmtTime(t)}`;
  const rows = items.map((x) => {
    if (x.action) return `<li class="todo-row is-act"><span class="todo-ic act-${ACT_KIND[x.action] || 'work'}" aria-hidden="true">${icon(ACT_ICON[x.action] || 'clock', 18, 2)}</span><div class="todo-text"><strong>${esc(x.title)}</strong><span>${x.action === 'income-open' ? '收工 ' : ''}${when(x.t)}</span></div><button type="button" class="btn btn-soft act-${ACT_KIND[x.action] || 'work'}" data-action="${x.action}" data-id="${esc(x.id||'')}" data-sid="${esc(x.sid||'')}" data-wd="${esc(x.wd||'')}" data-step="${esc(x.step||'')}">${x.label}</button></li>`;
    if (x.kind === 'sleep') {
      return `<li class="todo-row is-act"><span class="todo-ic act-wake" aria-hidden="true">${icon('sun', 18, 2)}</span><div class="todo-text"><strong>過去 24 小時未記睡眠</strong><span>瞓醒可以用「瞓醒喇」補低</span></div><button type="button" class="btn btn-soft act-wake" data-action="quick-wake" aria-label="補上睡眠：我瞓醒喇">瞓醒喇</button></li>`;
    }
    const [tag, title, note] = x.kind === 'pending-end' ? [stateTag('pending'), `${x.job} 收工時間`, `${when(x.t)} 上班`]
      : x.kind === 'home' ? [stateTag('pending'), '到家時間', `${when(x.t)} 下班`]
      : [stateTag('plan'), `${x.name} ${fmtTime(x.t)}`, `${wdOf(x.t)} ${fmtMD(dateKey(x.t))} · 吃了嗎？`];
    const btn = x.kind === 'meal'
      ? `<button type="button" class="btn btn-soft btn-sm" data-action="meal-confirm" data-id="${esc(x.id)}" aria-label="${esc(x.name)}已經吃了">已經吃了</button><button type="button" class="btn btn-line btn-sm" data-action="meal-open" data-id="${esc(x.id)}">改時間</button>`
      : `<button type="button" class="btn btn-soft btn-sm" data-action="open-trip" data-sid="${esc(x.sid||'')}"${x.wd ? ` data-wd="${x.wd}"` : ''} data-step="${x.step}" aria-label="補上${esc(title)}">補上</button>`;
    return `<li class="todo-row">${tag}<div class="todo-text"><strong>${esc(title)}</strong><span>${note}</span></div>${btn}</li>`;
  }).join('');
  return `<section class="card todo-card" aria-label="需要補的紀錄"><div class="card-head"><h2 class="card-title">需要補的紀錄</h2><span class="count-pill">${items.length} 項</span></div><ul class="todo-list">${rows}</ul></section>`;
}

// 首頁「下一件事」：預計下班或下一班、下一餐，然後是睡前空檔和距離入睡。
function nextCard(data, now) {
  // 「需要補的紀錄」已經提咗上一餐，呢度就唔再講多次。
  const mealDue = reminders(data, now).some((r) => r.action === 'quick-meal');
  const rows = [];
  const s = activeSession(data);
  if (s) {
    const we = workEndEstimate(data, s, now);
    rows.push(`<li class="todo-row">${stateTag('plan')}<div class="todo-text"><strong>${we.at ? `下班 ${fmtTime(we.at)}` : '下班時間未知'}</strong><span>${we.at ? `${wdOf(we.at)} ${fmtMD(dateKey(we.at))} · ${we.source === 'expected' ? '你填的預計收工' : '按排班'}` : '這班沒有排班或已超時'}</span></div></li>`);
  } else {
    const up = data.shifts.filter((x) => x.start > now).sort((a, b) => a.start - b.start)[0];
    rows.push(up
      ? `<li class="todo-row">${stateTag('plan')}<div class="todo-text"><strong>下一班 ${wdOf(up.start)} ${fmtMD(dateKey(up.start))} ${fmtTime(up.start)}</strong><span>${esc(jobOf(data, up.jobId)?.name ?? '工作')}</span></div><a class="btn btn-soft btn-sm" href="#/week">班表</a></li>`
      : `<li class="todo-row">${stateTag('none', '未排班')}<div class="todo-text"><strong>目前沒有排班</strong><span>可以在「一週與班表」加入</span></div><a class="btn btn-soft btn-sm" href="#/week">排班</a></li>`);
  }
  // 只顯示未到點的下一餐（已到點嘅由「需要補的紀錄」處理，唔再重複）。
  const meal = data.meals.filter((m) => !m.confirmed && m.start > now).sort((a, b) => a.start - b.start)[0];
  rows.push(meal
    ? `<li class="todo-row">${stateTag('plan')}<div class="todo-text"><strong>${esc(meal.name || '用餐')} ${fmtTime(meal.start)}</strong><span>${wdOf(meal.start)} ${fmtMD(dateKey(meal.start))} · 工作中用餐不扣休息</span></div><button type="button" class="btn btn-soft btn-sm" data-action="meal-confirm" data-id="${esc(meal.id)}" aria-label="${esc(meal.name || '用餐')}已經吃了">已經吃了</button></li>`
    : `<li class="todo-row">${stateTag('none', '未安排')}<div class="todo-text"><strong>下一餐</strong><span>還沒安排</span></div><a class="btn btn-soft btn-sm" href="#/meals">用餐／安排</a></li>`);
  return `<section class="card next-card" aria-label="下一件事"><div class="card-head"><h2 class="card-title">下一件事</h2></div><ul class="todo-list">${rows.join('')}</ul>${mealDue ? '' : lastMealLine(data, now)}</section>`;
}

// 手機首頁頂部：一行內有工作日切換、現在時間、同步入口和「我的」。
function compactHead(ctx, wd, isAuto) {
  const { data, now } = ctx;
  const other = wd !== currentWorkday(data, now);
  const sum = syncSummary(ctx.sync?.state, ctx.sync?.status);
  const dot = sum.tone === 'warn' ? 'is-warn' : sum.tone === 'ok' ? 'k-ok' : 'is-off';
  return `<header class="today-head is-compact">
    <h1 class="sr-only">今天</h1>
    <div class="day-switch" role="group" aria-label="切換工作日">
      <button type="button" class="icon-btn" data-action="wd-shift" data-dir="-1" aria-label="前一個工作日">${icon('left', 18, 2)}</button>
      <div class="wd-label" aria-live="polite"><strong>${wdOfKey(wd)}工作日 · ${fmtMD(wd)}</strong><small>現在 ${other ? `${wdOf(now)} ${fmtMD(dateKey(now))} ` : ''}${fmtTime(now)}</small></div>
      <button type="button" class="icon-btn" data-action="wd-shift" data-dir="1" aria-label="下一個工作日">${icon('right', 18, 2)}</button>
    </div>
    ${isAuto ? '' : '<button type="button" class="btn btn-line btn-sm" data-action="wd-auto">回到現在</button>'}
    <span class="spacer"></span>
    <button type="button" class="sync-chip" data-action="sync-open" aria-label="同步狀態：${esc(sum.line)}，點開看詳情" title="${esc(sum.line)}">${icon('cloud', 20, 1.9)}<i class="dot ${dot}" aria-hidden="true"></i></button>
    <a class="avatar" href="#/settings" aria-label="我的：設定與資料">${icon('user', 22, 1.8)}</a>
  </header>`;
}

// 一撳就記：食咗飯、瞓醒喇、去瞓。永遠喺狀態卡下面同一個位置，唔使入表格。
// 睡眠中唔顯示（主掣已經係「現在起床」）。
export function lifeTiles(data, now) {
  if (latestOpenSleep(data)) return '';
  const lm = lastMeal(data, now);
  const aw = awakeSince(data, now);
  const mealNote = !lm ? '一撳記低現在' : lm.ms < 5 * MIN ? '啱啱記低咗' : `上一餐 <span class="nw">${fmtDur(lm.ms)} 前</span>`;
  const wakeNote = aw && aw.ms < 20 * HOUR ? `上次起身 <span class="nw">${fmtDur(aw.ms)} 前</span>` : '記返啱啱嗰覺';
  return `<section class="life-tiles" aria-label="一撳就記">
    <button type="button" class="tile life-tile lt-meal" data-action="quick-meal"><span class="tile-icon k-meal">${icon('meal', 22)}</span><strong>食咗飯</strong><small>${mealNote}</small></button>
    <button type="button" class="tile life-tile lt-wake" data-action="quick-wake"><span class="tile-icon k-wake">${icon('sun', 22)}</span><strong>瞓醒喇</strong><small>${wakeNote}</small></button>
    <button type="button" class="tile life-tile lt-sleep" data-action="sleep-start"><span class="tile-icon k-sleep">${icon('moon', 22)}</span><strong>去瞓</strong><small>而家開始計</small></button>
  </section>`;
}

export function refKey(r) {
  return `${r.type}:${r.id}:${r.field || ''}`;
}

function eventTable(data, wd, now, ui) {
  const ev = workdayEvents(data, wd, now);
  if (!ev.length) return `<section class="card"><h2 class="card-title">這個工作日的紀錄</h2><p class="muted">還沒有紀錄。按「新增記錄」或上面的主按鈕開始。</p></section>`;
  const sel = ev.find((e) => refKey(e.ref) === ui.selRef) || ev[ev.length - 1];
  const rows = ev.map((e) => {
    const on = e === sel;
    const src = e.plan ? stateTag('plan') : stateTag('real');
    return `<tr class="${on ? 'is-selected' : ''}">
      <td class="t-time${e.plan ? ' is-plan-text' : ''}">${fmtTime(e.t)}${e.verified ? '<i class="vf-dot" title="已驗證">✓</i>' : ''}</td>
      <td class="muted">${wdOf(e.t)} ${fmtMD(dateKey(e.t))}</td>
      <td><button type="button" class="row-btn" data-action="select-ref" data-ref="${esc(refKey(e.ref))}" aria-pressed="${on}">${bubble(e.icon, e.kind, { plan: e.plan, size: 'sm', iconSize: 15 })}${esc(e.title)}</button></td>
      <td class="t-right">${src}</td>
    </tr>`;
  }).join('');
  const r = sel.ref;
  const editable = ['journey', 'session', 'sleep', 'meal', 'shift'].includes(r.type) && r.field !== 'break';
  const canVerify = r.type !== 'shift' && !sel.plan;
  const canDelete = ['journey', 'session', 'sleep', 'meal', 'shift', 'rest'].includes(r.type);
  const inspector = `<aside class="card inspector" aria-label="選取的紀錄">
    <span class="eyebrow">選取的紀錄</span>
    <div class="inspector-title">${bubble(sel.icon, sel.kind, { plan: sel.plan, iconSize: 18 })}<div><strong>${esc(sel.title)}</strong><span>${sel.plan ? '計畫時間 · 尚未發生，不計入實際時數' : '實際時間'}</span></div></div>
    <dl class="dl"><dt>實際日期</dt><dd>${wdOf(sel.t)} ${fmtMD(dateKey(sel.t))} ${fmtTime(sel.t)}</dd><dt>所屬工作日</dt><dd>${fmtDayMD(wd)}</dd>${sel.detail ? `<dt>備註</dt><dd>${esc(sel.detail)}</dd>` : ''}</dl>
    ${editable ? `<form class="form" data-form="ref-time">
      <input type="hidden" name="type" value="${esc(r.type)}"><input type="hidden" name="id" value="${esc(r.id)}"><input type="hidden" name="field" value="${esc(r.field || '')}"><input type="hidden" name="origT" value="${esc(sel.t)}">
      <div class="field-pair"><label class="field"><span>日期</span><input type="date" name="date" value="${toDateInput(sel.t)}" required></label>
      <label class="field"><span>時間</span><input type="time" name="time" value="${toTimeInput(sel.t)}" required></label></div>
      ${canVerify ? verifyToggle(sel.verified) : ''}
      <button class="btn btn-ink btn-block" type="submit">${sel.plan && r.type !== 'shift' ? '更新時間' : '修改這個時間'}</button>
    </form>` : ''}
    ${canDelete ? `<button type="button" class="btn btn-line btn-block" data-action="edit-ref" data-ref="${esc(refKey(r))}" data-t="${esc(sel.t)}" data-title="${esc(sel.title)}" data-plan="${sel.plan ? 1 : 0}">更多修改／刪除</button>` : ''}
    <p class="fine">只會改這一個時間；其他打卡、收入、休息與備註保持不變。</p>
  </aside>`;
  return `<div class="grid-2-1">
    <section class="card card-flush"><div class="card-head"><h2 class="card-title">這個工作日的紀錄</h2><span class="muted small">點一行查看或修改</span></div>
      <div class="table-wrap"><table class="table"><thead><tr><th scope="col">時間</th><th scope="col">實際日期</th><th scope="col">事件</th><th scope="col" class="t-right">來源</th></tr></thead><tbody>${rows}</tbody></table></div></section>
    ${inspector}
  </div>`;
}

// 首頁主角：一日 24 小時嘅時間帶，連埋現在狀態同主掣。底色跟時段（夜晚、清晨、日間、黃昏）。
function dayHero(ctx, wd, cycle, a, b, isAuto, other, steps = '') {
  const { data, now, isDesktop } = ctx;
  const nav = `<div class="day-switch" role="group" aria-label="切換工作日">
      <button type="button" class="icon-btn" data-action="wd-shift" data-dir="-1" aria-label="前一個工作日">${icon('left', 18, 2)}</button>
      <div class="wd-label" aria-live="polite"><strong>${wdOfKey(wd)}工作日 · ${fmtMD(wd)}</strong><small>${wdOf(a)} ${fmtTime(a)}–${wdOf(b)} ${fmtTime(b)}</small></div>
      <button type="button" class="icon-btn" data-action="wd-shift" data-dir="1" aria-label="下一個工作日">${icon('right', 18, 2)}</button>
    </div>`;
  const clock = `<div class="dh-clock"><b>${fmtTime(now)}</b><small>${phaseName(now)} · ${wdOf(now)} ${fmtMD(dateKey(now))}</small></div>`;
  const back = isAuto ? '' : '<button type="button" class="btn btn-sm dh-back" data-action="wd-auto">回到現在</button>';
  const band = isDesktop
    ? `${ribbon(data, a, b, now, { lanes: true })}${legend(true, data)}`
    : dayBand(data, a, b, now);
  return `<section class="dayhero${isDesktop ? ' is-wide' : ''}" data-phase="${phaseOf(now)}" aria-label="今日時間帶同現在狀態">
    <div class="dh-head">${nav}${back}${clock}</div>
    <div class="dh-band">${band}</div>${steps ? `
    <div class="dh-steps" role="group" aria-label="這趟通勤與出勤"><div class="dh-steps-head"><h2>這趟通勤與出勤</h2><button type="button" class="link-inline" data-action="open-trip" data-wd="${wd}">整趟修改</button></div>${steps}</div>` : ''}
    <div class="dh-status">${statusCard(data, wd, cycle, now, other, true)}</div>
  </section>`;
}

function topBar(ctx) {
  const sum = syncSummary(ctx.sync?.state, ctx.sync?.status);
  const dot = sum.tone === 'warn' ? 'is-warn' : sum.tone === 'ok' ? 'k-ok' : 'is-off';
  const showTag = sum.tone === 'warn' || sum.short === '待同步';
  return `<header class="today-top">
    <h1>今天</h1>
    <span class="spacer"></span>
    <button type="button" class="sync-chip${showTag ? ' has-label' : ''}" data-action="sync-open" aria-label="同步狀態：${esc(sum.line)}，點開看詳情" title="${esc(sum.line)}">${icon('cloud', 20, 1.9)}${showTag ? `<span class="sync-chip-text">${esc(sum.short)}</span>` : ''}<i class="dot ${dot}" aria-hidden="true"></i></button>
    <a class="avatar" href="#/settings" aria-label="我的：設定與資料">${icon('user', 22, 1.8)}</a>
  </header>`;
}

export function todayView(ctx) {
  const { data, now, ui, isDesktop } = ctx;
  const wd = ctx.wd;
  const cycle = currentCycle(data, now);
  const [a, b] = workdaySpan(data, wd, now);
  const isAuto = !ui.wd;
  const other = wd !== currentWorkday(data, now);

  const stepCard = `<section class="card" aria-label="這趟通勤與出勤"><div class="card-head"><h2 class="card-title">這趟通勤與出勤</h2><button type="button" class="btn btn-soft btn-sm" data-action="open-trip" data-wd="${wd}">整趟修改</button></div>${stepper(data, wd, cycle, now)}</section>`;
  const status = statusCard(data, wd, cycle, now, other);
  const tiles = lifeTiles(data, now);
  const todo = pendingCard(data, now);
  // 睡前時間：有計畫可以計時先放上面；冇睡眠計畫（兩格都係「未記錄」）就收入「詳細」，唔好成日提你漏咗。
  const budgetState = beforeBedBudget(data, now).state;
  const budgetUp = budgetState === 'ok' || budgetState === 'unknown-end';
  const budget = budgetCards(data, now);
  const next = `${nextCard(data, now)}${budgetUp ? budget : ''}`;
  // 正在返工途中／上班中：通勤進度有用，放上面；其餘時間收入「詳細」。
  const stepUp = !!(cycle.session || cycle.journey);
  const more = (inner) => `<details class="today-more" data-pref="todayMore"${ui.todayMore ? ' open' : ''}><summary class="section-label">詳細<span class="today-more-hint">通勤進度、睡眠數字</span></summary><div class="today-more-body">${inner}</div></details>`;

  // 次序：時間帶＋現在狀態（主掣）→ 一撳就記 → 需要補的紀錄 → 下一件事；詳細收起。
  // 電腦版：通勤進度縮細放入時間帶框入面（色條下面），唔再獨立一張卡。
  const hero = dayHero(ctx, wd, cycle, a, b, isAuto, other, isDesktop ? stepper(data, wd, cycle, now) : '');
  if (isDesktop) {
    const head = `<header class="today-head">
    <div class="today-head-text"><h1>今天</h1></div>
  </header>`;
    return `${head}
      ${hero}
      <div class="grid-today">
        <div class="stack today-main">${tiles}${todo}</div>
        <div class="today-side">${nextCard(data, now)}${budget}</div>
      </div>
      ${eventTable(data, wd, now, ui)}`;
  }
  return `${topBar(ctx)}${hero}${tiles}${todo}${stepUp ? stepCard : ''}${next}${budgetState==='unset' ? '<button class="btn btn-soft btn-block" data-action="plan-clock">設定睡眠計畫</button>' : ''}${more(`${budgetUp ? '' : budget}${stepUp ? '' : stepCard}`)}`;
}
