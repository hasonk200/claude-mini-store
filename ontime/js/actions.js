import { clockRange } from './planning.js';
import { checkBackup, decodeCSV } from './backup.js';
export { checkBackup };
// 使用者動作：每個函式只改它負責的那一筆資料。
import { update, get, getRaw, uid, replaceAll, emptyData } from './store.js';
import { mergeData } from './sync.js';
import { isLegacyBackup, convertLegacy } from './legacy.js';
import { MIN, HOUR, dateKey, at, addDays, fmtTime, fromInputs } from './time.js';
import {
  currentCycle, activeSession, OPEN_LIMIT, isOpenSession, sessionEndAt, otherShiftInfo, shiftForClockIn, sessionsOfWorkday, shiftsOfWorkday,
  journeyOfSession, sessionWorkMs, splitWorkByDay, jobOf, sleepWorkday, latestOpenSleep, sleepEndTarget, standaloneJourneys, markFlag,
  sleepWorkdayChanges, activeRest, mealAutoWorkday, restAutoWorkday, journeyAutoWorkday, checkTrip, tripDetails, breakOutside, TRIP_JOURNEY_STEPS
} from './logic.js';

// 歸屬工作日（用餐、休息、獨立通勤共用）：workday = undefined 唔改；null 改返自動；
// 日期 = 想歸去嗰日——同自動推算一樣就唔標手動（保持自動）。
function applyWorkday(rec, workday, auto) {
  if (workday === undefined) return;
  if (workday && workday !== auto) { rec.workdayDate = workday; rec.workdayManual = true; }
  else { delete rec.workdayDate; delete rec.workdayManual; }
}

function ensureJob(d) {
  if (!d.jobs.length) d.jobs.push({ id: uid('job'), name: '我的工作', color: 'work', payMode: 'hourly', rate: null });
  return d.jobs[0];
}

function matchingShift(d,t,wdHint) {
  let sh = shiftForClockIn(d, t);
  if (!sh && wdHint) sh = shiftsOfWorkday(d, wdHint).find((x) => !d.sessions.some((s) => s.shiftId === x.id)) || null;
  return sh;
}
export function tripJobId(d, trip, wd, t, chosenJobId = null) {
  if (chosenJobId && d.jobs.some((j) => j.id === chosenJobId)) return chosenJobId;
  if (trip.session) return trip.session.jobId;
  const shift = matchingShift(d, t, wd);
  return (shift && d.jobs.find((j) => j.id === shift.jobId)?.id) ?? d.jobs[0]?.id ?? null;
}
export function tripPayMode(d, trip, wd, t, chosenJobId = null) {
  if (chosenJobId) {
    const picked = d.jobs.find((j) => j.id === chosenJobId);
    if (picked) return picked.payMode;
  }
  if (trip.session) return trip.session.payMode;
  const shift = matchingShift(d,t,wd);
  return (shift && d.jobs.find(j=>j.id===shift.jobId)?.payMode) ?? d.jobs[0]?.payMode ?? 'hourly';
}
function newSession(d, t, wdHint, chosenJobId = null) {
  const sh = matchingShift(d,t,wdHint);
  const picked = chosenJobId ? d.jobs.find((j) => j.id === chosenJobId) || null : null;
  const job = picked || (sh && d.jobs.find((j) => j.id === sh.jobId)) || ensureJob(d);
  const s = {
    id: uid('ses'), jobId: job.id, shiftId: sh && sh.jobId === job.id ? sh.id : null, start: t, end: null, breaks: [],
    payMode: job.payMode, rate: job.rate ?? null, income: null, orders: null, note: ''
  };
  d.sessions.push(s);
  return s;
}

// 防連點／長按快捷鍵：同一個步驟 1.5 秒內只記一次。
const RECENT_STEPS = new Map();
const STEP_GAP_MS = 1500;

// 上班或入睡時，把還開著的獨立休息自動結束，避免時間軸一直顯示「進行中」。
function closeOpenRest(d, t) {
  for (const r of d.rests || []) if (r.start != null && r.end == null && t > r.start) r.end = t;
}

// 首頁主按鈕：記錄下一個環節。
export function recordStep(step, t = Date.now()) {
  const now = Date.now();
  if (now - (RECENT_STEPS.get(step) || 0) < STEP_GAP_MS) return { ok: false, reason: 'too-fast' };
  // PWA 捷徑會開新頁，單靠上面的防連點擋不到重複打卡。
  const cycle = currentCycle(get(), t);
  const working = cycle.session && isOpenSession(cycle.session);
  if (working && (step === 'clockIn' || step === 'out')) return { ok: false, reason: 'already-working' };
  if (step === 'out' && cycle.journey && !cycle.session) return { ok: false, reason: 'already-out' };
  if (step === 'clockOut' && (!working || t <= cycle.session.start)) return { ok: false, reason: 'no-session' };
  RECENT_STEPS.set(step, now);
  update((d) => {
    if (step === 'clockIn') closeOpenRest(d, t);
    const cyc = currentCycle(d, t);
    let j = cyc.journey ? d.journeys.find((x) => x.id === cyc.journey.id) : null;
    let s = cyc.session ? d.sessions.find((x) => x.id === cyc.session.id) : null;
    // 連續兩班：上一次收工後未記到家，唔可以覆寫之前嘅去程。
    if (s?.end != null && (step === 'out' || step === 'clockIn')) { s = null; j = null; }
    if (step === 'clockIn') {
      s = newSession(d, t);
      if (j && !j.sessionId) j.sessionId = s.id;
      if (!j) d.journeys.push({ id: uid('jr'), sessionId: s.id, out: null, ride: null, arrive: null, leave: null, ride2: null, home: null });
      return;
    }
    if (step === 'clockOut') {
      if (!s) return;
      s.end = t;
      for (const b of s.breaks || []) if (b.end == null) b.end = t;
      return;
    }
    if (!j) {
      j = { id: uid('jr'), sessionId: s?.id ?? null, out: null, ride: null, arrive: null, leave: null, ride2: null, home: null };
      d.journeys.push(j);
    }
    j[step] = t;
  });
  return { ok: true };
}

export function toggleBreak(t = Date.now()) {
  update((d) => {
    const s = activeSession(d);
    if (!s) return;
    const open = s.breaks.find((b) => b.end == null);
    if (open) open.end = t;
    else s.breaks.push({ start: t, end: null });
  });
}

// 獨立休息：不屬於任何班別，不影響工時。1 分鐘內再按結束視作誤按並取消該筆。
export function toggleRest(t = Date.now()) {
  let opened = false;
  let canceled = false;
  update((d) => {
    const r = activeRest(d);
    if (r) {
      if (t - r.start >= MIN) r.end = t;
      else {
        d.rests = d.rests.filter((x) => x.id !== r.id);
        canceled = true;
      }
    } else {
      d.rests.push({ id: uid('rst'), start: t, end: null, note: '' });
      opened = true;
    }
  });
  return { ok: true, opened, canceled };
}

// ---------- 補登：只改一個欄位 ----------
export function findWorkdayTargets(d, wd) {
  const s = sessionsOfWorkday(d, wd)[0] || null;
  let j = s ? journeyOfSession(d, s) : null;
  if (!j) j = standaloneJourneys(d, wd)[0] || null;
  const sleeps = d.sleeps.filter((x) => sleepWorkday(x, d) === wd);
  const sleep = sleeps.filter((x) => x.start != null).sort((a, b) => b.start - a.start)[0] || sleeps[0] || null;
  const shift = shiftsOfWorkday(d, wd)[0] || null;
  return { session: s, journey: j, sleep, shift };
}

const STEP_ORDER = ['out', 'ride', 'arrive', 'clockIn', 'clockOut', 'leave', 'ride2', 'home'];
function checkStepOrder(s, j, step, t) {
  const idx = STEP_ORDER.indexOf(step);
  if (idx < 0) return null;
  const valOf = (k) => (k === 'clockIn' ? s?.start : k === 'clockOut' ? s?.end : j?.[k]);
  for (let i = 0; i < idx; i++) {
    const prev = valOf(STEP_ORDER[i]);
    if (prev != null && t < prev) return { reason: 'order', step, prev: STEP_ORDER[i] };
  }
  for (let i = idx + 1; i < STEP_ORDER.length; i++) {
    const next = valOf(STEP_ORDER[i]);
    if (next != null && t > next) return { reason: 'order', step: STEP_ORDER[i], prev: step };
  }
  return null;
}

function checkSessionOverlap(d, { id = null, start, end = null, now = Date.now() }) {
  const session = id ? d.sessions.find(x => x.id === id) : null;
  if (session && breakOutside(session, start, end)) return { reason: 'break-outside' };
  const b = end ?? (now - start > OPEN_LIMIT ? start : now);
  const others = d.sessions.filter((x) => x.id !== id);
  const hit = others.find((x) => x.start < b && sessionEndAt(x, now) > start);
  if (hit) return { reason: 'overlap', other: otherShiftInfo(hit, d) };
  const open = end == null && now - start <= OPEN_LIMIT ? others.find(isOpenSession) : null;
  if (open) return { reason: 'has-open', other: otherShiftInfo(open, d) };
  return null;
}

// 新增班次：先建立一班出勤（開工、收工可以先空著收工），之後的時間都扣在這一班上。
// 補很久以前的班又不填收工：標成「待補收工」，不當作現在還在上班。
export function createShift(wd, start, end = null, now = Date.now(), extra = {}) {
  if (start == null || Number.isNaN(start)) return { ok: false, reason: 'bad-time' };
  if (end != null && end <= start) return { ok: false, reason: 'before-clock-in' };
  if (start > now || (end != null && end > now)) return { ok: false, reason: 'future' };
  const ov = checkSessionOverlap(get(), { start, end, now });
  if (ov) return { ok: false, ...ov };
  let id = null;
  update((d) => {
    const s = newSession(d, start, wd, extra.jobId || null);
    s.workdayDate = wd;
    s.workdayManual = true;
    s.end = end;
    if (end == null && now - start > OPEN_LIMIT) s.endPending = true;
    const sj = standaloneJourneys(d, wd)[0];
    if (sj) {
      const compatPre = ['out', 'ride', 'arrive'].every((k) => sj[k] == null || sj[k] <= start);
      const compatPost = ['leave', 'ride2', 'home'].every((k) => sj[k] == null || (end != null && sj[k] >= end));
      if (compatPre && compatPost) {
        const realJ = d.journeys.find((x) => x.id === sj.id);
        if (realJ && !realJ.sessionId) { realJ.sessionId = s.id; delete realJ.workdayDate; delete realJ.workdayManual; }
      }
    }
    id = s.id;
  });
  return { ok: true, id };
}

// extra.sessionId：指定班次。有指定就一定寫進這一班，不再自己猜是哪一班。
export function setStepTime(wd, step, t, extra = {}) {
  const now = extra.now ?? Date.now();
  if (t == null || Number.isNaN(t)) return { ok: false, reason: 'bad-time' };
  if (t > now) return { ok: false, reason: 'future' };
  if ((step === 'break' || step === 'clockIn') && extra.end != null && extra.end > now) return { ok: false, reason: 'future' };
  let result = { ok: true };
  // extra.verified：true = 已驗證、false = 取消、undefined = 不改。
  const mark = (rec, field) => {
    if (extra.verified !== undefined) markFlag(rec, 'verified', field, extra.verified);
  };
  update((d) => {
    const tg = findWorkdayTargets(d, wd);
    const anchored = extra.sessionId != null && step !== 'sleepStart' && step !== 'sleepEnd';
    const s = anchored
      ? d.sessions.find((x) => x.id === extra.sessionId) || null
      : tg.session ? d.sessions.find((x) => x.id === tg.session.id) : null;
    let j = anchored
      ? (s ? d.journeys.find((x) => x.sessionId === s.id) || null : null)
      : tg.journey ? d.journeys.find((x) => x.id === tg.journey.id) : null;
    if (anchored && !s) { result = { ok: false, reason: 'no-session' }; return; }
    if (step === 'clockIn') {
      if (s && s.end != null && t >= s.end) { result = { ok: false, reason: 'after-clock-out' }; return; }
      if (!s && extra.end != null && extra.end <= t) { result = { ok: false, reason: 'before-clock-in' }; return; }
      const ord = checkStepOrder(s, j, 'clockIn', t);
      if (ord) { result = { ok: false, ...ord }; return; }
      const ov = checkSessionOverlap(d, { id: s?.id ?? null, start: t, end: s ? s.end : (extra.end ?? null), now });
      if (ov) { result = { ok: false, ...ov }; return; }
      // 補登：你揀了哪一個工作日，這班就固定屬於那一天，不會跑去別日。
      const target = s || newSession(d, t, wd);
      target.start = t;
      target.workdayDate = wd;
      target.workdayManual = true;
      if (!s) {
        target.end = extra.end ?? null;
        if (target.end == null && now - t > OPEN_LIMIT) target.endPending = true;
      }
      if (j && !j.sessionId) { j.sessionId = target.id; delete j.workdayDate; delete j.workdayManual; }
      mark(target, 'start');
      return;
    }
    if (step === 'clockOut') {
      if (!s) { result = { ok: false, reason: 'no-session' }; return; }
      if (t <= s.start) { result = { ok: false, reason: 'before-clock-in' }; return; }
      const ord = checkStepOrder(s, j, 'clockOut', t);
      if (ord) { result = { ok: false, ...ord }; return; }
      const ov = checkSessionOverlap(d, { id: s.id, start: s.start, end: t, now });
      if (ov) { result = { ok: false, ...ov }; return; }
      s.end = t;
      for (const b of s.breaks || []) if (b.end == null) b.end = t;
      delete s.endPending;
      mark(s, 'end');
      return;
    }
    if (step === 'break') {
      if (!s) { result = { ok: false, reason: 'no-session' }; return; }
      const end = extra.end ?? null;
      if (end != null && end <= t) { result = { ok: false, reason: 'break-end-before-start' }; return; }
      s.breaks = s.breaks || [];
      // 優先用原本開始時間找這一段，改開始鐘數才不會變成多出一筆；找不到才看同開始時間或未結束的休息。
      const orig = extra.origStart != null ? s.breaks.find((b) => b.start === extra.origStart) : null;
      const same = s.breaks.find((b) => b.start === t);
      const forgotten = s.end != null ? s.breaks.find((b) => b.end == null) : null;
      let b = orig || same || forgotten;
      if (b) { b.start = t; b.end = end; }
      else { b = { start: t, end }; s.breaks.push(b); }
      mark(b, 'start');
      if (end != null) mark(b, 'end'); else markFlag(b, 'verified', 'end', false);
      return;
    }
    if (step === 'sleepStart' || step === 'sleepEnd') {
      let sl = tg.sleep ? d.sleeps.find((x) => x.id === tg.sleep.id) : null;
      let touched = null;
      if (step === 'sleepStart') {
        // 同時只能有一筆進行中的睡眠。
        const open = latestOpenSleep(d);
        if (open && (!sl || open.id !== sl.id)) { result = { ok: false, reason: 'sleeping' }; return; }
        if (sl && sl.start == null) {
          // 計畫轉為實際：保留原本的計畫時間，歸屬交給自動推算。
          sl.start = t;
          if (!sl.workdayManual) delete sl.workdayDate;
          touched = sl.id;
        } else if (sl && sl.end == null) {
          // 更正進行中的入睡時間。
          sl.start = t;
          touched = sl.id;
        } else if (sl && extra.replace) {
          // 使用者明確選擇「取代這天最後一筆」。
          sl.start = t;
          if (sl.end != null && sl.end <= t) sl.end = null;
          if (!sl.workdayManual) delete sl.workdayDate;
          touched = sl.id;
        } else {
          // 這天可以有多段睡眠（小睡＋主睡眠），預設新增一筆。
          const rec = { id: uid('slp'), start: t, end: null, planStart: null, planEnd: null, note: '' };
          d.sleeps.push(rec);
          touched = rec.id;
        }
      } else {
        // 起床：先看所屬工作日，找不到就關掉進行中的那一筆（它可能被算到別的日期）。
        const target = sleepEndTarget(d, wd) || sl;
        if (!target) { result = { ok: false, reason: 'missing' }; return; }
        const x = d.sleeps.find((y) => y.id === target.id);
        if (!x) { result = { ok: false, reason: 'missing' }; return; }
        if (x.start == null) x.start = x.planStart;
        if (x.start == null) { result = { ok: false, reason: 'missing-start' }; return; }
        if (t <= x.start) { result = { ok: false, reason: 'before-start' }; return; }
        x.end = t;
        touched = x.id;
      }
      const rec = d.sleeps.find((y) => y.id === touched);
      mark(rec, step === 'sleepStart' ? 'start' : 'end');
      result = { ok: true, sleepId: touched };
      return;
    }
    const ord = checkStepOrder(s, j, step, t);
    if (ord) { result = { ok: false, ...ord }; return; }
    if (!j) {
      j = { id: uid('jr'), sessionId: s?.id ?? null, out: null, ride: null, arrive: null, leave: null, ride2: null, home: null };
      d.journeys.push(j);
    }
    j[step] = t;
    // 還沒有出勤時：你揀的工作日同按時間自動計的唔同，就記低並標手動；一樣就交返自動。
    if (!j.sessionId) applyWorkday(j, wd, journeyAutoWorkday(j, d));
    mark(j, step);
    if (step === 'ride' || step === 'ride2') {
      if (extra.from !== undefined) j[`${step}From`] = extra.from || null;
      if (extra.mode !== undefined) j[`${step}Mode`] = extra.mode || null;
    }
  });
  return result;
}

// 只改某個標記（目前只有 verified 已驗證），不動時間。t 用來找班內哪一段休息。
function setFlag(ref, key, on, t) {
  update((d) => {
    const { type, id, field } = ref;
    const mk = (rec, f) => markFlag(rec, key, f, on);
    if (type === 'journey') mk(d.journeys.find((x) => x.id === id), field);
    else if (type === 'session') {
      const s = d.sessions.find((x) => x.id === id);
      if (field === 'break') mk((s?.breaks || []).find((b) => b.start === t), 'start');
      else mk(s, field);
    } else if (type === 'sleep') mk(d.sleeps.find((x) => x.id === id), field);
    else if (type === 'rest') mk((d.rests || []).find((x) => x.id === id), field);
    else if (type === 'meal') mk(d.meals.find((x) => x.id === id), 'start');
  });
}

// 只改「已驗證」打勾（時間線上的小勾勾、修改面板用）。
export const setVerified = (ref, on, t) => setFlag(ref, 'verified', on, t);

// 修改單一時間之前先檢查：開始不能晚於結束、結束不能早於開始、不能在未來、同趟步驟不可亂序、不能撞班。
// 所有修改入口（補登、時間線、桌面面板）共用這套規則。回傳 null 代表可以存；
// 否則回傳 { reason, step?, prev?, other? }，畫面可以講清楚撞到邊一步、邊一班。
export function refTimeProblem(d, ref, t, now = Date.now()) {
  if (t == null || Number.isNaN(t)) return { reason: 'bad-time' };
  if (ref.type === 'session') {
    const s = d.sessions.find((x) => x.id === ref.id);
    if (!s) return { reason: 'missing' };
    if (t > now) return { reason: 'future' };
    if (ref.field === 'start' && s.end != null && t >= s.end) return { reason: 'after-clock-out' };
    if (ref.field === 'end' && t <= s.start) return { reason: 'before-clock-in' };
    if (ref.field === 'start' || ref.field === 'end') {
      const j = journeyOfSession(d, s);
      const ord = checkStepOrder(s, j, ref.field === 'start' ? 'clockIn' : 'clockOut', t);
      if (ord) return ord;
      const ov = checkSessionOverlap(d, { id: s.id, start: ref.field === 'start' ? t : s.start, end: ref.field === 'end' ? t : s.end, now });
      if (ov) return ov;
    }
  } else if (ref.type === 'journey') {
    const j = d.journeys.find((x) => x.id === ref.id);
    if (!j) return { reason: 'missing' };
    if (t > now) return { reason: 'future' };
    const s = j.sessionId ? d.sessions.find((x) => x.id === j.sessionId) || null : null;
    const ord = checkStepOrder(s, j, ref.field, t);
    if (ord) return ord;
  } else if (ref.type === 'sleep') {
    const s = d.sleeps.find((x) => x.id === ref.id);
    if (!s) return { reason: 'missing' };
    if (s.start != null && (ref.field === 'start' || (ref.field === 'end' && s.end != null)) && t > now) return { reason: 'future' };
    if (s.start != null) {
      if (ref.field === 'start' && s.end != null && t >= s.end) return { reason: 'after-end' };
      if (ref.field === 'end' && s.end != null && t <= s.start) return { reason: 'before-start' };
    } else {
      if (ref.field === 'start' && s.planEnd != null && t >= s.planEnd) return { reason: 'after-end' };
      if (ref.field === 'end' && s.planStart != null && t <= s.planStart) return { reason: 'before-start' };
    }
  } else if (ref.type === 'rest') {
    const r = (d.rests || []).find((x) => x.id === ref.id);
    if (!r) return { reason: 'missing' };
    if (t > now) return { reason: 'future' };
    if (ref.field === 'start' && r.end != null && t >= r.end) return { reason: 'after-end' };
    if (ref.field === 'end' && r.start != null && t <= r.start) return { reason: 'before-start' };
  } else if (ref.type === 'meal') {
    const m = d.meals.find((x) => x.id === ref.id);
    if (!m) return { reason: 'missing' };
    if (m.confirmed !== false && t > now) return { reason: 'future' };
  }
  return null;
}
export const checkRefTime = (d, ref, t, now = Date.now()) => refTimeProblem(d, ref, t, now)?.reason ?? null;


// 直接改某一筆事件（時間線、桌面檢視面板用）。不合理的時間不寫入，回傳 { ok: false, reason }。
export function setRefTime(ref, t, extra = {}) {
  const bad = refTimeProblem(get(), ref, t, extra.now ?? Date.now());
  if (bad) return { ok: false, ...bad };
  update((d) => {
    if (ref.type === 'journey') {
      const j = d.journeys.find((x) => x.id === ref.id);
      if (!j) return;
      j[ref.field] = t;
      // 有班次的行程跟班次走；獨立行程先可以改歸屬。
      if (!j.sessionId) applyWorkday(j, extra.workday, journeyAutoWorkday(j, d));
      if (ref.field === 'ride' || ref.field === 'ride2') {
        if (extra.mode !== undefined) j[`${ref.field}Mode`] = extra.mode || null;
        if (extra.from !== undefined) j[`${ref.field}From`] = extra.from || null;
      }
    } else if (ref.type === 'session') {
      const s = d.sessions.find((x) => x.id === ref.id);
      if (s && (ref.field === 'start' || ref.field === 'end')) s[ref.field] = t;
      if (s && ref.field === 'end') {
        delete s.endPending;
        for (const b of s.breaks || []) if (b.end == null) b.end = t;
      }
      if (s && ref.field === 'break' && extra.origT != null) {
        const b = (s.breaks || []).find((x) => x.start === extra.origT);
        if (b) { const len = b.end != null ? b.end - b.start : null; b.start = t; if (len != null) b.end = t + len; }
      }
    } else if (ref.type === 'rest') {
      const r = d.rests.find((x) => x.id === ref.id);
      if (r) { r[ref.field] = t; applyWorkday(r, extra.workday, restAutoWorkday(r, d)); }
    } else if (ref.type === 'sleep') {
      const s = d.sleeps.find((x) => x.id === ref.id);
      if (!s) return;
      if (extra.mainSleep !== undefined) s.mainSleep = !!extra.mainSleep;
      if (ref.field === 'start') { if (s.start == null) s.planStart = t; else s.start = t; }
      if (ref.field === 'end') { if (s.start == null || s.end == null) s.planEnd = t; else s.end = t; }
    } else if (ref.type === 'meal') {
      const m = d.meals.find((x) => x.id === ref.id);
      if (m) { const len = (m.end ?? m.start) - m.start; m.start = t; if (m.end != null) m.end = t + len; }
    } else if (ref.type === 'shift') {
      const sh = d.shifts.find((x) => x.id === ref.id);
      if (sh) { const len = sh.end - sh.start; sh.start = t; sh.end = t + len; }
    }
  });
  if (extra.verified !== undefined && ref.type !== 'shift') setVerified(ref, extra.verified, t);
  return { ok: true };
}

// 預計收工：只用來估算睡前空檔，不是收工紀錄（不會寫入 end，也不影響工時）。
// t = null 代表清除。
export function setExpectedEnd(sessionId, t, now = Date.now()) {
  const s = get().sessions.find((x) => x.id === sessionId);
  if (!s) return { ok: false, reason: 'missing' };
  if (t != null) {
    if (Number.isNaN(t)) return { ok: false, reason: 'bad-time' };
    if (t <= s.start) return { ok: false, reason: 'before-clock-in' };
    if (t <= now) return { ok: false, reason: 'expected-past' };
  }
  update((d) => {
    const x = d.sessions.find((y) => y.id === sessionId);
    if (!x) return;
    if (t == null) delete x.expectedEnd; else x.expectedEnd = t;
  });
  return { ok: true };
}

// ---------- 睡眠 ----------
export function startSleep(t = Date.now()) {
  if (latestOpenSleep(get())) return { ok: false, reason: 'sleeping' };
  update((d) => {
    closeOpenRest(d, t);
    const plan = d.sleeps
      .filter((s) => s.start == null && s.planStart != null && Math.abs(s.planStart - t) < 6 * HOUR)
      .sort((a, b) => Math.abs(a.planStart - t) - Math.abs(b.planStart - t))[0];
    if (plan) {
      plan.start = t;
      // 計畫上的歸屬只是當時的推算，除非使用者手動指定過，否則交給自動規則。
      if (!plan.workdayManual) delete plan.workdayDate;
    } else {
      d.sleeps.push({ id: uid('slp'), start: t, end: null, planStart: null, planEnd: null, note: '' });
    }
  });
  return { ok: true };
}

export function wakeUp(t = Date.now()) {
  const s = latestOpenSleep(get());
  if (!s) return { ok: false, reason: 'missing' };
  if (t <= s.start) return { ok: false, reason: 'before-start' };
  update((d) => {
    const x = d.sleeps.find((y) => y.id === s.id);
    if (x && t > x.start) x.end = t;
  });
  return { ok: true };
}

function sleepPlanProblem(start, end, id = null) {
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 'bad-time';
  if (end <= start) return 'before-start';
  const overlap = get().sleeps.some(s => s.id !== id && s.start == null && s.planStart != null && s.planStart < end && s.planEnd > start);
  return overlap ? 'overlap' : null;
}

export function addSleepPlan(start, end, wd) {
  const reason = sleepPlanProblem(start, end);
  if (reason) return { ok: false, reason };
  const id = uid('slp');
  update((d) => {
    d.sleeps.push({ id, start: null, end: null, planStart: start, planEnd: end, workdayDate: wd ?? undefined, note: '' });
  });
  return { ok: true, id };
}

// ---------- 睡眠成對補記／修改：入睡和起床一次過寫入，不會留下「半筆」進行中的睡眠 ----------
// 回傳 null 代表可以存。end = null 只容許用在「本來就進行中」的那一筆。
export function checkSleepPair(d, start, end, { id = null, now = Date.now() } = {}) {
  if (start == null || Number.isNaN(start)) return 'bad-time';
  const self = id ? d.sleeps.find((x) => x.id === id) : null;
  if (id && !self) return 'missing';
  if (end == null) {
    if (!self || self.start == null || self.end != null) return 'bad-time';
    if (start > now) return 'future';
  } else {
    if (Number.isNaN(end)) return 'bad-time';
    if (end <= start) return 'before-start';
    if (end - start > 24 * HOUR) return 'too-long';
    if (end > now) return 'future';
  }
  const e = end ?? now;
  const clash = d.sleeps.find((x) => x.id !== id && x.start != null && x.start < e && (x.end ?? now) > start);
  return clash ? 'overlap' : null;
}

export function saveSleepPair({ id = null, start, end, mainSleep }, now = Date.now()) {
  const bad = checkSleepPair(get(), start, end, { id, now });
  if (bad) return { ok: false, reason: bad };
  let sid = id;
  update((d) => {
    let s = id ? d.sleeps.find((x) => x.id === id) : null;
    if (!s) {
      s = { id: uid('slp'), start: null, end: null, planStart: null, planEnd: null, note: '' };
      d.sleeps.push(s);
      sid = s.id;
    }
    s.start = start;
    s.end = end;
    // 改了時間，歸屬交給自動推算；你手動指定過的工作日保持不變。
    if (!s.workdayManual) delete s.workdayDate;
    if (mainSleep !== undefined) s.mainSleep = !!mainSleep;
  });
  const v = get();
  const rec = v.sleeps.find((x) => x.id === sid);
  return { ok: true, id: sid, wd: sleepWorkday(rec, v), ms: (end ?? now) - start };
}

// 修改睡眠計畫（未發生的入睡／起床）。
export function saveSleepPlan(id, planStart, planEnd) {
  const reason = sleepPlanProblem(planStart, planEnd, id);
  if (reason) return { ok: false, reason };
  if (!get().sleeps.some((x) => x.id === id && x.start == null)) return { ok: false, reason: 'missing' };
  update((d) => {
    const s = d.sleeps.find((x) => x.id === id);
    if (s) { s.planStart = planStart; s.planEnd = planEnd; }
  });
  return { ok: true, id };
}

// 手動指定所屬工作日（null = 按入睡日期）。只有這裡會設定 workdayManual。
export function setSleepWorkday(id, wd) {
  update((d) => {
    const s = d.sleeps.find((x) => x.id === id);
    if (!s) return;
    s.workdayDate = wd;
    s.workdayManual = true;
  });
}

// 清掉舊資料被自動寫死的歸屬，之後全部即時推算；手動指定的不動。
// 回傳「歸屬真的改變」的筆數，與設定頁的預覽一致。
export function resetSleepWorkdays() {
  const changed = sleepWorkdayChanges(get()).length;
  update((d) => {
    for (const s of d.sleeps) {
      if (s.workdayManual) continue;
      // workdayDate === null 是使用者明確選的「按入睡日期」，保留。
      if (s.workdayDate != null) delete s.workdayDate;
    }
  });
  return changed;
}

export function deleteSleep(id) {
  update((d) => { d.sleeps = d.sleeps.filter((x) => x.id !== id); });
}

// 補登一段獨立休息（冇班次時）：開始、結束一齊填。workday 同用餐一樣。
export function addRest({ start, end, workday, verified }, now = Date.now()) {
  if (start == null || end == null || Number.isNaN(start) || Number.isNaN(end)) return { ok: false, reason: 'bad-time' };
  if (end <= start) return { ok: false, reason: 'before-start' };
  if (end > now) return { ok: false, reason: 'future' };
  let id = null;
  update((d) => {
    const r = { id: uid('rst'), start, end, note: '' };
    if (verified) markFlag(r, 'verified', 'start', true);
    applyWorkday(r, workday, restAutoWorkday(r, d));
    d.rests.push(r);
    id = r.id;
  });
  return { ok: true, id };
}

export function deleteRest(id) {
  update((d) => { d.rests = d.rests.filter((x) => x.id !== id); });
}

// ---------- 用餐 ----------
// 回傳這一餐的 id（新增時是新的 id），方便畫面把它標亮。
// workday：undefined = 不改歸屬；null = 改返自動；'YYYY-MM-DD' = 想歸去嗰日。
// 想歸去嘅日子同自動推算一樣，就唔標手動（保持自動）。
export function saveMeal({ workday, ...meal }, now = Date.now()) {
  let id = meal.id;
  if (id && !get().meals.some(m => m.id === id)) return null;
  if (meal.start > now) { meal.confirmed = false; meal.verified = undefined; }
  update((d) => {
    const i = d.meals.findIndex((m) => m.id === meal.id);
    let m;
    if (i >= 0) m = d.meals[i] = { ...d.meals[i], ...meal };
    else { id = uid('meal'); m = { id, confirmed: true, name: '', place: '', note: '', photo: null, ...meal }; d.meals.push(m); }
    applyWorkday(m, workday, mealAutoWorkday(m, d, now));
  });
  return id;
}

// 一撳「食咗飯」：只記開始時間，其他之後想加先加。2 分鐘內重複撳只記一次。
export function quickMeal(t = Date.now()) {
  const dup = get().meals.find((m) => m.confirmed !== false && Math.abs(m.start - t) < 2 * MIN);
  if (dup) return { ok: false, reason: 'dup', id: dup.id };
  const id = saveMeal({ start: t, end: null, confirmed: true }, t);
  return { ok: true, id };
}

// 只改一餐的開始時間（「唔係啱啱食？」）；有結束時間就一齊移，長度不變。歸屬未手動指定就跟新時間自動計。
export function moveMeal(id, t, now = Date.now()) {
  if (t == null || Number.isNaN(t)) return { ok: false, reason: 'bad-time' };
  if (t > now) return { ok: false, reason: 'future' };
  if (!get().meals.some((m) => m.id === id)) return { ok: false, reason: 'missing' };
  update((d) => {
    const m = d.meals.find((x) => x.id === id);
    if (!m) return;
    if (m.end != null) m.end += t - m.start;
    m.start = t;
  });
  return { ok: true, id };
}

// 「我瞓醒喇」：有進行中的睡眠就幫它收尾；沒有就入睡、起床一次過寫入。
export function quickWake({ start, wake }, now = Date.now()) {
  const open = latestOpenSleep(get());
  if (open) {
    if (wake == null || wake <= open.start) return { ok: false, reason: 'before-start' };
    if (wake > now) return { ok: false, reason: 'future' };
    return saveSleepPair({ id: open.id, start: open.start, end: wake }, now);
  }
  return saveSleepPair({ start, end: wake }, now);
}

// 確認食咗。有 t（例如計畫餐「提早食咗，記做現在」）就一齊搬去 t：同 moveMeal 一樣長度不變，
// 本身冇結束時間就繼續留空（唔好自己作一個出嚟）。一次過改，「復原」一撳就返晒轉頭。
export function confirmMeal(id, t) {
  update((d) => {
    const m = d.meals.find((x) => x.id === id);
    if (!m) return;
    m.confirmed = true;
    if (t != null) { if (m.end != null) m.end += t - m.start; m.start = t; }
  });
}

export function deleteMeal(id) {
  update((d) => { d.meals = d.meals.filter((m) => m.id !== id); });
}

// ---------- 工作與班表 ----------
export function saveJob(job) {
  update((d) => {
    const i = d.jobs.findIndex((j) => j.id === job.id);
    if (i >= 0) d.jobs[i] = { ...d.jobs[i], ...job };
    else d.jobs.push({ id: uid('job'), color: 'work', payMode: 'hourly', rate: null, ...job });
  });
}

// 刪除未開過工嘅工作：連同佢嘅班表同範本。有出勤紀錄嘅工作唔准刪（保留收入同工時）。
export function deleteJob(id) {
  const d0 = get();
  if (!d0.jobs.some((j) => j.id === id)) return { ok: false, reason: 'missing' };
  if (d0.sessions.some((s) => s.jobId === id)) return { ok: false, reason: 'used' };
  const shifts = d0.shifts.filter((s) => s.jobId === id).length;
  const templates = d0.templates.filter((t) => t.jobId === id).length;
  update((d) => {
    d.jobs = d.jobs.filter((j) => j.id !== id);
    d.shifts = d.shifts.filter((s) => s.jobId !== id);
    d.templates = d.templates.filter((t) => t.jobId !== id);
  });
  return { ok: true, shifts, templates };
}

export function saveTemplate(tpl) {
  update((d) => {
    const i = d.templates.findIndex((t) => t.id === tpl.id);
    if (i >= 0) d.templates[i] = { ...d.templates[i], ...tpl };
    else d.templates.push({ id: uid('tpl'), ...tpl });
  });
}

export function deleteTemplate(id) {
  update((d) => { d.templates = d.templates.filter((t) => t.id !== id); });
}

// 範本的結束時間早於開始時間時，代表在隔日結束。
export function shiftFromTemplate(tpl, key) {
  return clockRange(key, tpl.start, tpl.end);
}

export function applyTemplate(tplId, keys) {
  const data = get();
  const tpl = data.templates.find((t) => t.id === tplId);
  if (!tpl || !data.jobs.some(j => j.id === tpl.jobId)) return 0;
  const additions = [];
  for (const key of new Set(keys)) {
    if (!key) continue;
    const range = shiftFromTemplate(tpl, key);
    if (!range || data.dayMarks.some(m => m.date === key)) continue;
    const overlaps = (s) => s.start < range.end && s.end > range.start;
    if (data.shifts.some(overlaps) || additions.some(overlaps)) continue;
    additions.push({ id: uid('sh'), jobId: tpl.jobId, ...range });
  }
  if (additions.length) update(d => { d.shifts.push(...additions); });
  return additions.length;
}

export function markDaysOff(keys) {
  const data = get();
  const taken = new Set([...data.dayMarks.map(m => m.date), ...data.shifts.map(s => dateKey(s.start))]);
  const additions = [...new Set(keys)].filter(key => !taken.has(key));
  if (additions.length) update(d => { d.dayMarks.push(...additions.map(date => ({ date, kind: 'off' }))); });
  return additions.length;
}

export function deleteShift(id) {
  update((d) => { d.shifts = d.shifts.filter((s) => s.id !== id); });
}

export function toggleDayOff(key) {
  if (!get().dayMarks.some(m => m.date === key)) return markDaysOff([key]) === 1;
  update(d => { d.dayMarks = d.dayMarks.filter(m => m.date !== key); });
  return true;
}

// ---------- 收入 ----------
export function setSessionIncome(id, patch) {
  update((d) => {
    const s = d.sessions.find((x) => x.id === id);
    if (s) Object.assign(s, patch);
  });
}

export function deleteSession(id) {
  update((d) => {
    d.sessions = d.sessions.filter((s) => s.id !== id);
    // 同一次出勤的行程一起刪，避免留下看不見的孤兒紀錄。
    d.journeys = d.journeys.filter((j) => j.sessionId !== id);
  });
}

// 時間線／面板的「刪除這一筆」。t 只用來定位班內某一段休息。
export function deleteRef(ref, t, now = Date.now()) {
  if (!ref || !ref.id) return { ok: false, reason: 'missing' };
  if (ref.type === 'sleep') { deleteSleep(ref.id); return { ok: true }; }
  if (ref.type === 'meal') { deleteMeal(ref.id); return { ok: true }; }
  if (ref.type === 'shift') { deleteShift(ref.id); return { ok: true }; }
  if (ref.type === 'rest') { deleteRest(ref.id); return { ok: true }; }
  if (ref.type === 'session') {
    if (ref.field === 'break') {
      update((d) => {
        const s = d.sessions.find((x) => x.id === ref.id);
        if (!s) return;
        const i = (s.breaks || []).findIndex((b) => b.start === t);
        if (i >= 0) s.breaks.splice(i, 1);
      });
      return { ok: true };
    }
    // 刪「下班」只清掉下班時間，這班回到進行中；要刪整班請刪「上班」。
    if (ref.field === 'end') {
      const data = get();
      const target = data.sessions.find((x) => x.id === ref.id);
      if (!target) return { ok: false, reason: 'missing' };
      if (target.end == null) return { ok: false, reason: 'no-end' };
      // 只有最後一班可以清空：舊班清空會變成「一直工作到現在」，工時與薪水會爆掉。
      const later = data.sessions.some((x) => x.id !== target.id && x.start > target.start);
      if (later) return { ok: false, reason: 'not-latest' };
      // 就算是最後一班，下班超過 24 小時也不能清空（三天前的班一樣會算到現在）。
      if (now - target.end > 24 * HOUR) return { ok: false, reason: 'too-old' };
      let cleared = false;
      update((d) => {
        const s = d.sessions.find((x) => x.id === ref.id);
        if (!s || s.end == null) return;
        s.end = null;
        cleared = true;
      });
      return cleared ? { ok: true } : { ok: false, reason: 'no-end' };
    }
    deleteSession(ref.id);
    return { ok: true };
  }
  if (ref.type === 'journey') {
    update((d) => {
      const j = d.journeys.find((x) => x.id === ref.id);
      if (!j) return;
      j[ref.field] = null;
      const left = ['out', 'ride', 'arrive', 'leave', 'ride2', 'home'].some((k) => j[k] != null);
      if (!left) d.journeys = d.journeys.filter((x) => x.id !== j.id);
    });
    return { ok: true };
  }
  return { ok: false, reason: 'unknown' };
}

// ---------- 整趟：七個時間一次過存 ----------
// times = { out, ride, arrive, clockIn, clockOut, ride2, home }（null = 留空／清除）。
// 一次過寫入，要麼全部存到，要麼完全唔郁。verified：true／false = 全部已填嘅時間一齊打勾／取消；undefined = 唔改。
export function saveTrip({ sessionId = null, journeyId = null, wd, wdTo = null, times, verified, pay, jobId = null }, now = Date.now()) {
  const bad = checkTrip(get(), { sessionId, journeyId, times }, now);
  if (bad) return { ok: false, ...bad };
  let result;
  update(d => { result = writeTrip(d, { sessionId, journeyId, wd, wdTo, times, verified, pay, jobId }, now); });
  return result;
}

// Caller validates the complete trip before entering a single store transaction.
export function writeTrip(d, { sessionId = null, journeyId = null, wd, wdTo, times, verified, pay, jobId = null }, now) {
  const out = { ok: true, sessionId, journeyId };
  let s = sessionId ? d.sessions.find((x) => x.id === sessionId) || null : null;
  let j = s ? d.journeys.find((x) => x.sessionId === s.id) || null : journeyId ? d.journeys.find((x) => x.id === journeyId) || null : null;
  const day = wdTo || wd;
  if (!s && times.clockIn != null) {
    s = newSession(d, times.clockIn, day, jobId);
    s.workdayDate = day;
    s.workdayManual = true;
  } else if (s && jobId && jobId !== s.jobId) {
    // 只有使用者明確改選另一份工作時才更新計薪快照，既有紀錄不改動時保持原本快照。
    const nextJob = d.jobs.find((x) => x.id === jobId);
    if (nextJob) {
      s.jobId = nextJob.id;
      s.payMode = nextJob.payMode;
      s.rate = nextJob.rate ?? null;
      if (s.shiftId) {
        const linked = d.shifts.find((sh) => sh.id === s.shiftId);
        if (!linked || linked.jobId !== nextJob.id) s.shiftId = null;
      }
    }
  }
  if (s) {
    const details = tripDetails(s, times);
    if (details.days) {
      s.breaks = details.breaks;
      if (s.expectedEnd != null) s.expectedEnd = details.move(s.expectedEnd);
      if (j?.leave != null) j.leave = details.move(j.leave);
      if (s.shiftId) {
        const shift = d.shifts.find(sh => sh.id === s.shiftId);
        if (!shift || times.clockIn >= shift.end || times.clockOut != null && times.clockOut <= shift.start) s.shiftId = null;
      }
    }
    s.start = times.clockIn;
    if (times.clockOut != null) {
      s.end = times.clockOut;
      delete s.endPending;
      for (const b of s.breaks || []) if (b.end == null) b.end = times.clockOut;
    } else {
      s.end = null;
      if (now - s.start > OPEN_LIMIT) s.endPending = true; else delete s.endPending;
    }
    if (wdTo) { s.workdayDate = wdTo; s.workdayManual = true; }
    out.sessionId = s.id;
  }
  const anyJourney = TRIP_JOURNEY_STEPS.some((k) => times[k] != null);
  if (!j && anyJourney) {
    j = { id: uid('jr'), sessionId: s?.id ?? null, out: null, ride: null, arrive: null, leave: null, ride2: null, home: null };
    d.journeys.push(j);
    if (!s) { j.workdayDate = day; j.workdayManual = true; }
  }
  if (j) {
    for (const k of TRIP_JOURNEY_STEPS) j[k] = times[k] ?? null;
    if (j.leave != null && (
      (times.clockOut != null && j.leave < times.clockOut) ||
      (times.ride2 != null && j.leave > times.ride2) ||
      (times.home != null && j.leave > times.home)
    )) {
      j.leave = null;
      markFlag(j, 'verified', 'leave', false);
    }
    if (s && !j.sessionId) { j.sessionId = s.id; delete j.workdayDate; delete j.workdayManual; }
    if (!j.sessionId && wdTo) { j.workdayDate = wdTo; j.workdayManual = true; }
    const left = ['out', 'ride', 'arrive', 'leave', 'ride2', 'home'].some((k) => j[k] != null);
    if (!left && !j.sessionId) d.journeys = d.journeys.filter((x) => x.id !== j.id);
    else out.journeyId = j.id;
  }
  if (verified !== undefined) {
    if (s) { markFlag(s, 'verified', 'start', verified); markFlag(s, 'verified', 'end', verified && s.end != null); }
    if (j) {
      for (const k of TRIP_JOURNEY_STEPS) markFlag(j, 'verified', k, verified && j[k] != null);
      if (j.leave != null) markFlag(j, 'verified', 'leave', verified);
    }
  }
  if (s?.payMode === 'perOrder' && pay) Object.assign(s, pay);
  return out;
}

// 批次補記多日睡眠：先逐筆與彼此驗證（含不重疊、不超過 24 小時、不在未來），全過才單次寫入，方便一次復原。
export function saveSleepBatch(items, now = Date.now()) {
  if (!Array.isArray(items) || !items.length) return { ok: false, reason: 'empty' };
  const base = get();
  const sim = { ...base, sleeps: [...base.sleeps] };
  for (let i = 0; i < items.length; i++) {
    const { start, end } = items[i];
    const bad = end == null ? 'bad-time' : checkSleepPair(sim, start, end, { now });
    if (bad) return { ok: false, reason: bad, index: i };
    sim.sleeps.push({ id: `_batch_${i}`, start, end, planStart: null, planEnd: null, note: '' });
  }
  const ids = [];
  update((d) => {
    for (const { start, end } of items) {
      const id = uid('slp');
      d.sleeps.push({ id, start, end, planStart: null, planEnd: null, note: '' });
      ids.push(id);
    }
  });
  return { ok: true, count: ids.length, ids };
}

// 刪除整趟：出勤連同佢嘅通勤一齊刪；獨立通勤就刪嗰段通勤。
export function deleteTrip({ sessionId = null, journeyId = null }) {
  if (sessionId) { deleteSession(sessionId); return { ok: true }; }
  if (!journeyId) return { ok: false, reason: 'missing' };
  update((d) => { d.journeys = d.journeys.filter((x) => x.id !== journeyId); });
  return { ok: true };
}

// ---------- 設定 ----------
export function saveSettings(patch) {
  update((d) => { d.settings = { ...d.settings, ...patch }; });
}

// ---------- 匯入與匯出 ----------
export function exportJSON() {
  return JSON.stringify({ app: 'ONTIME', exportedAt: new Date().toISOString(), data: getRaw() }, null, 2);
}

export function parseBackup(text) {
  const input = String(text).replace(/^\uFEFF/, '');
  const obj = input.startsWith('OnTime CSV') ? decodeCSV(input) : JSON.parse(input);
  if (isLegacyBackup(obj)) return checkBackup(convertLegacy(obj));
  const raw = obj && obj.app === 'ONTIME' && obj.data ? obj.data : obj;
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.sessions) || !Array.isArray(raw.sleeps)) {
    throw new Error('這不是 ONTIME 的備份檔');
  }
  return checkBackup(raw);
}

export function importJSON(text, mode = 'replace') {
  const incoming = parseBackup(text);
  if (mode === 'replace') {
    // A fresh install has no local history to retire or re-stamp.
    const raw = getRaw();
    const empty = emptyData();
    const fresh = Object.keys(empty).every(k => JSON.stringify(raw[k]) === JSON.stringify(empty[k]));
    replaceAll(incoming, { tombstone: !fresh, undoable: true });
    return;
  }
  // 合併：逐筆比較，較新的版本勝出；只在一邊有的紀錄都保留。
  replaceAll(mergeData(getRaw(), incoming), { undoable: true });
}

const csvCell = (v) => {
  let s = v == null ? '' : String(v);
  // 試算表只應視工作名、備註等為文字；數值欄仍可直接計算。
  if (typeof v === 'string' && /^\s*[=+@-]/.test(s)) s = "'" + s;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function exportCSV(now = Date.now(), sessions = get().sessions) {
  const d = get();
  const rows = [['上班日', '工作', '上班', '下班', '工時(小時)', '各日曆日工時', '休息(分鐘)', '去程(分鐘)', '回程(分鐘)', '計算方式', '時薪', '計薪', '實收', '訂單數', '備註', '去程交通', '去程上車處', '回程交通', '回程上車處']];
  for (const s of [...sessions].sort((a, b) => a.start - b.start)) {
    const job = jobOf(d, s.jobId);
    const j = journeyOfSession(d, s);
    const work = sessionWorkMs(s, now);
    const split = Object.entries(splitWorkByDay(s, now)).map(([k, v]) => `${k} ${(v / HOUR).toFixed(2)}`).join('; ');
    const brk = Math.max(0, sessionEndAt(s, now) - s.start - work);
    const go = j && j.out != null ? ((j.arrive ?? s.start) - j.out) / MIN : '';
    const back = j && j.home != null ? (j.home - (j.leave ?? s.end ?? j.home)) / MIN : '';
    const pay = !s.endPending && s.payMode === 'hourly' && s.rate != null ? ((work / HOUR) * s.rate).toFixed(2) : '';
    rows.push([
      dateKey(s.start), job?.name ?? '', `${dateKey(s.start)} ${fmtTime(s.start)}`, s.end ? `${dateKey(s.end)} ${fmtTime(s.end)}` : s.endPending ? '待補收工' : '進行中',
      s.endPending ? '' : (work / HOUR).toFixed(2), split, s.endPending ? '' : Math.round(brk / MIN), go === '' ? '' : Math.round(go), back === '' ? '' : Math.round(back),
      { hourly: '時薪', perOrder: '按單', none: '不計薪' }[s.payMode] ?? '', s.rate ?? '', pay,
      s.payMode === 'perOrder' ? (s.income ?? '未填') : '', s.payMode === 'perOrder' ? (s.orders ?? '未填') : '', s.note ?? '',
      j?.rideMode ?? '', j?.rideFrom ?? '', j?.ride2Mode ?? '', j?.ride2From ?? ''
    ]);
  }
  return '﻿' + rows.map((r) => r.map(csvCell).join(',')).join('\n');
}

export function clearAll() {
  replaceAll(emptyData(), { undoable: true });
}

// ---------- 示範資料：以「現在」為準，建立一個進行中的夜班 ----------
export function demoData(now = Date.now()) {
  const d = emptyData();
  const today = dateKey(now);
  const night = { id: 'job_demo_night', name: '倉庫夜班', color: 'work', payMode: 'hourly', rate: 20 };
  const deliv = { id: 'job_demo_deliv', name: '外送', color: 'deliv', payMode: 'perOrder', rate: null };
  d.jobs.push(night, deliv);
  d.templates.push({ id: 'tpl_demo_n', jobId: night.id, name: '夜班', start: '21:00', end: '09:00' });
  d.templates.push({ id: 'tpl_demo_d', jobId: deliv.id, name: '外送晚市', start: '18:00', end: '23:00' });
  // 「現在」所在的夜班：如果現在早於 21:00，就把上班日放在前一天，讓畫面顯示跨午夜的情境。
  const curWd = fromInputs(today, fmtTime(now)) >= at(today, '21:00') ? today : addDays(today, -1);
  for (let i = -10; i <= 10; i++) {
    const key = addDays(curWd, i);
    const wd = new Date(at(key, '12:00')).getDay();
    if (wd === 3 || wd === 0) { d.dayMarks.push({ date: key, kind: 'off' }); continue; }
    if (wd === 6) {
      const sh = { id: uid('sh'), jobId: deliv.id, start: at(key, '18:00'), end: at(key, '23:00') };
      d.shifts.push(sh);
      if (sh.end < now) {
        d.sessions.push({ id: uid('ses'), jobId: deliv.id, shiftId: sh.id, start: sh.start + 5 * MIN, end: sh.end - 10 * MIN, breaks: [], payMode: 'perOrder', rate: null, income: i % 2 ? 86.5 : null, orders: i % 2 ? 11 : null, note: '' });
      }
      continue;
    }
    const sh = { id: uid('sh'), jobId: night.id, start: at(key, '21:00'), end: at(addDays(key, 1), '09:00') };
    d.shifts.push(sh);
    if (sh.start > now) continue;
    const jitter = ((i * 7) % 5) * MIN;
    const s = { id: uid('ses'), jobId: night.id, shiftId: sh.id, start: sh.start - 2 * MIN - jitter, end: sh.end < now ? sh.end + 4 * MIN : null, breaks: [], payMode: 'hourly', rate: 20, income: null, orders: null, note: '' };
    if (at(addDays(key, 1), '03:30') < now) s.breaks.push({ start: at(addDays(key, 1), '03:00'), end: at(addDays(key, 1), '03:30') });
    d.sessions.push(s);
    const j = { id: uid('jr'), sessionId: s.id, out: s.start - 46 * MIN, ride: s.start - 37 * MIN, arrive: s.start - 11 * MIN, leave: null, ride2: null, home: null };
    if (s.end) { j.ride2 = s.end + 12 * MIN; j.home = s.end + 54 * MIN; }
    if (j.home && j.home > now) { j.home = null; if (j.ride2 > now) j.ride2 = null; }
    d.journeys.push(j);
    d.meals.push({ id: uid('meal'), name: '宵夜', place: '公司休息室', note: '', photo: null, start: at(addDays(key, 1), '01:10'), end: at(addDays(key, 1), '01:35'), confirmed: at(addDays(key, 1), '01:10') < now });
    const sleepStart = at(addDays(key, 1), '12:00') + ((i * 11) % 30) * MIN;
    const sleepEnd = sleepStart + (6.5 + ((i * 3) % 4) * 0.5) * HOUR;
    if (sleepEnd < now && i !== -6) d.sleeps.push({ id: uid('slp'), start: sleepStart, end: sleepEnd, planStart: null, planEnd: null, note: '' });
    else if (sleepStart > now) d.sleeps.push({ id: uid('slp'), start: null, end: null, planStart: at(addDays(key, 1), '12:00'), planEnd: at(addDays(key, 1), '20:00'), note: '' });
  }
  d.settings.name = '示範';
  return d;
}

export function loadDemo(now = Date.now()) {
  replaceAll(demoData(now));
}
