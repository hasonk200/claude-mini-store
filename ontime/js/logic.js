// 作息規則：純函式，不碰畫面和儲存，方便測試。
// data = { jobs, shifts, sessions, journeys, meals, sleeps, dayMarks, settings }
import { MIN, HOUR, daysBetween, dateKey, dayStart, dayEnd, addDays, wdOfKey, at, fmtTime, fmtDur } from './time.js';

export const STEPS = ['out', 'ride', 'arrive', 'clockIn', 'clockOut', 'ride2', 'home'];
export const STEP_LABEL = {
  out: '出門', ride: '上車', arrive: '抵達', clockIn: '上班', clockOut: '下班',
  leave: '離開', ride2: '上車', home: '到家'
};
const JOURNEY_FIELDS = new Set(['out', 'ride', 'arrive', 'leave', 'ride2', 'home']);

// ---------- 區間 ----------
export function mergeIntervals(list) {
  const xs = list.filter((x) => x && x[1] > x[0]).map((x) => [x[0], x[1]]).sort((a, b) => a[0] - b[0]);
  const out = [];
  for (const x of xs) {
    const last = out[out.length - 1];
    if (last && x[0] <= last[1]) last[1] = Math.max(last[1], x[1]);
    else out.push(x);
  }
  return out;
}

export function clip(intervals, a, b) {
  return intervals.map(([s, e]) => [Math.max(s, a), Math.min(e, b)]).filter(([s, e]) => e > s);
}

export const totalOf = (intervals) => mergeIntervals(intervals).reduce((n, [s, e]) => n + (e - s), 0);

// ---------- 已驗證標記 ----------
// 通用：rec[key] = { start: true, ... }。
export const isFlag = (rec, key, field) => !!(rec && rec[key] && rec[key][field]);
export function markFlag(rec, key, field, on) {
  if (!rec || !field) return;
  if (on) { rec[key] = { ...(rec[key] || {}), [field]: true }; return; }
  if (!rec[key]) return;
  const a = { ...rec[key] };
  delete a[field];
  if (Object.keys(a).length) rec[key] = a; else delete rec[key];
}

// ---------- 已驗證 ----------
// 你手動打勾、確認「這個時間是對的」：rec.verified = { start: true, ... }。沒有標記 = 還沒驗證。
// 改時間不會自動取消打勾，要不要保留由你決定。
export const isVerified = (rec, field) => isFlag(rec, 'verified', field);

// 時間線上的一個事件，對應的時間有沒有某個標記（目前只有 verified 已驗證）。計畫不算。
function eventFlag(data, e, key) {
  if (e.plan || !e.ref) return false;
  const { type, id, field } = e.ref;
  if (type === 'journey') return isFlag(data.journeys.find((x) => x.id === id), key, field);
  if (type === 'session') {
    const s = data.sessions.find((x) => x.id === id);
    if (field === 'break') return isFlag((s?.breaks || []).find((b) => b.start === e.t), key, 'start');
    return isFlag(s, key, field);
  }
  if (type === 'sleep') return isFlag(data.sleeps.find((x) => x.id === id), key, field);
  if (type === 'rest') return isFlag((data.rests || []).find((x) => x.id === id), key, field);
  if (type === 'meal') return isFlag(data.meals.find((x) => x.id === id), key, 'start');
  return false;
}
export const eventVerified = (data, e) => eventFlag(data, e, 'verified');

// ---------- 出勤 ----------
// ---------- 工作日：由主睡眠起床開始，到下一次主睡眠起床為止 ----------
export const MAIN_SLEEP_MS = 4 * HOUR;
const DAY_REACH_MS = 36 * HOUR;

// 起床的日期就是新一天的名字；凌晨 4 點前起床，仍用前一天的日期。
export function dayKeyOfWake(t) {
  return new Date(t).getHours() < 4 ? addDays(dateKey(t), -1) : dateKey(t);
}

const boundaryCache = new WeakMap();
// 主睡眠的起床時間（排序）；間隔少於 30 分鐘的睡眠先合併，再看是否滿 4 小時。
export function dayBoundaries(data) {
  const sleeps = data.sleeps;
  const sig = sleeps.reduce((n, x) => n + (x.start || 0) + (x.end || 0) + (x.mainSleep ? 1 : 0), sleeps.length);
  const hit = boundaryCache.get(sleeps);
  if (hit && hit.sig === sig) return hit.out;
  const done = sleeps.filter((x) => x.start != null && x.end != null && x.end > x.start)
    .map((x) => [x.start, x.end, x.mainSleep === true])
    .sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const [a, b, forced] of done) {
    const last = merged[merged.length - 1];
    if (last && a - last[1] < 30 * MIN) {
      last[1] = Math.max(last[1], b);
      last[2] = last[2] || forced;
    } else merged.push([a, b, forced]);
  }
  // 使用者手動標「當作工作日分界」的睡眠，即使不到 4 小時也算。
  const out = merged.filter(([a, b, forced]) => forced || b - a >= MAIN_SLEEP_MS).map(([, b]) => b);
  boundaryCache.set(sleeps, { sig, out });
  return out;
}

// 某一刻屬於哪個工作日；附近沒有主睡眠紀錄時回傳 null，由呼叫者用舊規則。
export function dayOf(data, t) {
  return dayOfIn(dayBoundaries(data), t);
}
// 同 dayOf 一樣，但用預先計好嘅起床邊界（一次過計好多筆時用，唔使逐筆重新檢查睡眠紀錄）。
function dayOfIn(bs, t) {
  let lo = 0;
  let hi = bs.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (bs[mid] <= t) { found = mid; lo = mid + 1; } else hi = mid - 1;
  }
  if (found < 0 || t - bs[found] > DAY_REACH_MS) return null;
  return dayKeyOfWake(bs[found]);
}

// 補登時揀咗嘅工作日（workdayManual）優先；即時按掣的紀錄才用起床邊界推算。
export const workdayOfSession = (s, data, bs) => (s.workdayManual && s.workdayDate) || (data && dayOfIn(bs || dayBoundaries(data), s.start)) || dateKey(s.start);
// 補舊班時收工留空 = 「待補收工」（endPending）：不是正在上班，也不會把工時一路算到現在。
// 只有「收工留空、又沒標待補」的才是進行中的那一班。
export const OPEN_LIMIT = 16 * HOUR;
export const isOpenSession = (s) => s.end == null && !s.endPending;
// 計算用的結束時間：已收工用收工；待補收工當作未知（不計工時）；進行中算到現在。
export const sessionEndAt = (s, now) => s.end ?? (s.endPending ? s.start : now);
export const activeSession = (data) => data.sessions.find(isOpenSession) || null;

export function breakIntervals(s, now) {
  return (s.breaks || []).map((b) => [b.start, b.end ?? now]);
}

export function sessionWorkIntervals(s, now) {
  const end = sessionEndAt(s, now);
  const base = [[s.start, end]];
  const breaks = mergeIntervals(clip(breakIntervals(s, now), s.start, end));
  return subtract(base, breaks);
}

export function subtract(base, cuts) {
  let out = mergeIntervals(base);
  for (const [cs, ce] of mergeIntervals(cuts)) {
    const next = [];
    for (const [s, e] of out) {
      if (ce <= s || cs >= e) next.push([s, e]);
      else {
        if (cs > s) next.push([s, cs]);
        if (ce < e) next.push([ce, e]);
      }
    }
    out = next;
  }
  return out;
}

export const sessionWorkMs = (s, now) => totalOf(sessionWorkIntervals(s, now));

export function shiftOf(data, s) {
  return s && s.shiftId ? data.shifts.find((x) => x.id === s.shiftId) || null : null;
}

// 提早下班：進行中那班有對應排班，而且現在比排班下班早 30 分鐘以上，就回傳 { shift, ms }（ms = 還差幾耐）。
// 冇排班、或者正常時間下班，回傳 null（唔使確認）。
export const EARLY_OUT_MS = 30 * MIN;
export function earlyClockOut(data, now) {
  const s = activeSession(data);
  const sh = s ? shiftOf(data, s) : null;
  if (!sh || sh.end == null || sh.end - now < EARLY_OUT_MS) return null;
  return { shift: sh, ms: sh.end - now };
}

export function jobOf(data, id) {
  return data.jobs.find((j) => j.id === id) || null;
}

// 工作顏色：「work」（橙）和「deliv」（綠）沿用原本意思；第 3 份工作起有多 4 種可揀，
// 唔會再同第 1 份撞色。未知或舊資料一律當橙色，所以舊紀錄唔使搬資料。
export const JOB_KINDS = ['work', 'deliv', 'blue', 'purple', 'slate', 'pink'];
export const isJobKind = (k) => JOB_KINDS.includes(k);
export function jobKind(job) {
  return isJobKind(job?.color) ? job.color : 'work';
}
// 新工作預設用未用過嘅第一隻顏色；全部用晒先返去橙色。
export function nextJobColor(jobs = []) {
  const used = new Set(jobs.map(jobKind));
  return JOB_KINDS.find((k) => !used.has(k)) || 'work';
}

// 工作簡稱：月曆、色條、圖例、篩選掣用（長名喺手機會擠扁）。
// 自己填咗（2–6 個字）就用；冇填就自動：中文（或日韓文）開頭攞頭 4 個字，遇到空格、符號就停；
// 英文開頭攞第一個字，8 個字母以內原樣，太長就截 7 個加「…」。完整名稱照舊用喺列表、面板同提示。
export const JOB_SHORT_MIN = 2;
export const JOB_SHORT_MAX = 6;
const CJK_CHAR = /[぀-ヿ㐀-䶿一-鿿豈-﫿가-힯]/u;
export function autoJobShort(name) {
  const s = String(name ?? '').trim();
  if (!s) return '工作';
  const chars = [...s];
  if (CJK_CHAR.test(chars[0])) {
    let out = '';
    for (const c of chars) {
      if (!CJK_CHAR.test(c) || [...out].length >= 4) break;
      out += c;
    }
    return out;
  }
  const word = [...(s.split(/[\s／/（(，,、·・|]+/u)[0] || s)];
  return word.length <= 8 ? word.join('') : `${word.slice(0, 7).join('')}…`;
}
export function jobShort(job) {
  const own = String(job?.short ?? '').trim();
  return own || autoJobShort(job?.name);
}

// 為「現在上班」找合適的排班：前後四小時內、還沒有實際出勤連結的班次。
export function shiftForClockIn(data, t) {
  const used = new Set(data.sessions.map((s) => s.shiftId).filter(Boolean));
  let best = null;
  for (const sh of data.shifts) {
    if (used.has(sh.id)) continue;
    const d = Math.abs(sh.start - t);
    if (d <= 4 * HOUR && (!best || d < Math.abs(best.start - t))) best = sh;
  }
  return best;
}

// ---------- 補登：時間都扣在「班次」上 ----------
// 班次 = 一筆出勤（session）。補登時先選班次，只填「時：分」，日期由班次決定，不會跑去「現在」。
export const SHIFT_FAR_MS = 12 * HOUR;
const PRE_STEPS = new Set(['out', 'ride', 'arrive', 'clockIn']);
export const SHIFT_BOUND_STEPS = new Set(['out', 'ride', 'arrive', 'clockIn', 'break', 'clockOut', 'leave', 'ride2', 'home']);

// 這一步「通常」落在班次的哪個時間附近（選日期、預設時間都靠它）。
function stepAnchor(step, s) {
  const end = s.end ?? s.start + 8 * HOUR;
  if (PRE_STEPS.has(step)) return s.start;
  if (step === 'break') return s.start + (end - s.start) / 2;
  return end;
}

// 預設時間：還沒有這一步時，放在班次附近合理的位置（不是「現在」）。
const DEFAULT_OFFSET = { out: -45 * MIN, ride: -30 * MIN, arrive: -5 * MIN, clockIn: 0, break: 0, clockOut: 0, leave: 5 * MIN, ride2: 10 * MIN, home: 40 * MIN };
export function defaultStepTime(step, s) {
  return Math.round((stepAnchor(step, s) + (DEFAULT_OFFSET[step] || 0)) / MIN) * MIN;
}

// 你只打「時：分」，這個函式找出最合理的日期：前後一天裡，離這一步通常位置最近的那一個。
// 例如班次 23:00→07:00，打下班 07:05 → 隔天 07:05；打出門 22:20 → 班次當天 22:20。
export function resolveStepTime(step, hhmm, s) {
  if (!s || !SHIFT_BOUND_STEPS.has(step) || !hhmm) return null;
  const ref = stepAnchor(step, s);
  const base = dateKey(ref);
  let best = null;
  for (const k of [addDays(base, -1), base, addDays(base, 1)]) {
    const t = at(k, hhmm);
    if (Number.isNaN(t)) return null;
    if (best == null || Math.abs(t - ref) < Math.abs(best - ref)) best = t;
  }
  return best;
}

// 這個時間離班次（上班到下班）有多遠；在班次裡面是 0。
export function shiftDistance(t, s) {
  const end = s.end ?? s.start;
  if (t < s.start) return s.start - t;
  if (t > end) return t - end;
  return 0;
}

// 最近用過的班次時段（HH:MM–HH:MM），新增班次時一按就填好。
export function recentShiftRanges(data, n = 3) {
  const seen = [];
  for (const x of [...data.sessions].sort((a, b) => b.start - a.start)) {
    if (x.end == null) continue;
    const key = `${fmtClock(x.start)}–${fmtClock(x.end)}`;
    if (!seen.some((r) => r.key === key)) seen.push({ key, from: fmtClock(x.start), to: fmtClock(x.end) });
    if (seen.length >= n) break;
  }
  return seen;
}

// ---------- 通勤與這一趟 ----------
export function journeyOfSession(data, s) {
  return s ? data.journeys.find((j) => j.sessionId === s.id) || null : null;
}

const JOURNEY_KEYS = ['out', 'ride', 'arrive', 'leave', 'ride2', 'home'];
// 還沒掛到出勤的行程（例如只補登了「到家」）屬於哪個工作日。
// 寫低咗 workdayDate 就用佢：新資料有 workdayManual 標記；舊資料冇標記但一樣照用，
// 咁升級之後歸屬唔會跳去第二日。冇寫低先自動推算。
export function journeyWorkday(j, data) {
  if (j.workdayDate) return j.workdayDate;
  return journeyAutoWorkday(j, data);
}

// 自動推算：行程最早嗰個時間，按起床邊界；冇邊界就用日期。
export function journeyAutoWorkday(j, data) {
  const t = JOURNEY_KEYS.map((k) => j[k]).find((v) => v != null);
  if (t == null) return null;
  return (data && dayOf(data, t)) || dateKey(t);
}

export function standaloneJourneys(data, wd) {
  const ids = new Set(data.sessions.map((s) => s.id));
  return data.journeys.filter((j) => (!j.sessionId || !ids.has(j.sessionId)) && journeyWorkday(j, data) === wd);
}

function journeyFirstTime(j) {
  return ['out', 'ride', 'arrive', 'leave', 'ride2', 'home'].map((k) => j[k]).find((v) => v != null) ?? j.created ?? null;
}

// 現在這一趟：進行中的出勤，或還沒到家的通勤。
export function currentCycle(data, now) {
  const s = activeSession(data);
  if (s) return { session: s, journey: journeyOfSession(data, s) };
  let best = null;
  for (const j of data.journeys) {
    if (j.home != null) continue;
    const t0 = journeyFirstTime(j);
    const session = j.sessionId ? data.sessions.find((x) => x.id === j.sessionId) : null;
    const ref = session?.end ?? t0;
    if (ref == null || now - ref > 16 * HOUR) continue;
    if (!best || (t0 ?? 0) > (best.t0 ?? 0)) best = { journey: j, session, t0 };
  }
  return best ? { session: best.session || null, journey: best.journey } : { session: null, journey: null };
}

export function stepValue(cycle, step) {
  if (step === 'clockIn') return cycle.session?.start ?? null;
  if (step === 'clockOut') return cycle.session?.end ?? null;
  return cycle.journey?.[step] ?? null;
}

// 下一個要記錄的環節：最後一個已記錄環節之後的第一個空格。
export function nextStep(cycle) {
  let last = -1;
  STEPS.forEach((st, i) => { if (stepValue(cycle, st) != null) last = i; });
  for (let i = last + 1; i < STEPS.length; i++) {
    if (stepValue(cycle, STEPS[i]) == null) return STEPS[i];
  }
  return null;
}

export function statusOf(cycle, data, now) {
  const sleeping = latestOpenSleep(data);
  if (sleeping) return { key: 'sleep', title: '睡眠中', since: sleeping.start };
  const s = cycle.session;
  if (s && isOpenSession(s)) {
    const onBreak = (s.breaks || []).find((b) => b.end == null);
    if (onBreak) return { key: 'break', title: '休息中', since: onBreak.start };
    return { key: 'work', title: '工作中', since: s.start };
  }
  const resting = activeRest(data);
  if (resting) return { key: 'rest', title: '休息中', since: resting.start };
  const j = cycle.journey;
  if (j) {
    if (s && s.end != null) {
      if (j.ride2 != null) return { key: 'ride2', title: '回程中', since: j.ride2 };
      return { key: 'off', title: '已下班', since: s.end };
    }
    if (j.arrive != null) return { key: 'arrive', title: '已抵達', since: j.arrive };
    if (j.ride != null) return { key: 'ride', title: '搭車中', since: j.ride };
    if (j.out != null) return { key: 'out', title: '已出門', since: j.out };
  }
  return { key: 'free', title: '自由時間', since: null };
}

// ---------- 睡眠歸屬 ----------
export function inferSleepWorkday(t, data) {
  let best = null;
  for (const s of data.sessions) {
    if (s.start > t) continue;
    const ok = s.end != null ? (s.end <= t + 30 * MIN && t - s.end <= 24 * HOUR) : t - s.start <= 16 * HOUR;
    if (ok && (!best || s.start > best.start)) best = s;
  }
  if (!best) {
    for (const sh of data.shifts) {
      if (sh.start > t) continue;
      if (sh.end <= t + 30 * MIN && t - sh.end <= 24 * HOUR && (!best || sh.start > best.start)) best = sh;
    }
  }
  return best ? dateKey(best.start) : dateKey(t);
}

// 只有使用者手動指定（workdayManual）才採用寫下來的日期；
// 舊資料沒有標記，先照舊保留，等使用者在設定頁按「重新計算」才改成自動。
export function sleepWorkday(sl, data) {
  const t = sl.start ?? sl.planStart;
  if (sl.workdayManual) return sl.workdayDate || dateKey(t);
  if (sl.workdayDate === null) return dateKey(t);
  if (sl.workdayDate) return sl.workdayDate;
  return dayOf(data, t) || inferSleepWorkday(t, data);
}

// 進行中的睡眠取「最晚開始」那一筆；wakeUp 與畫面都靠它，避免關到舊紀錄。
export function latestOpenSleep(data) {
  return data.sleeps.filter((s) => s.start != null && s.end == null).sort((a, b) => b.start - a.start)[0] || null;
}

// 畫面上嘅「主睡眠」：瞓夠 3 個鐘（同「瞓醒喇」嘅「同上次一樣」一樣），或者自己勾咗「當作工作日分界」。
// 睡眠頁頂大字、睡眠計畫預設、「沿用」都用佢，唔會俾 36 分鐘嘅午睡搶咗位（午睡照記、照計）。
// 注意：工作日分界另外用上面嘅 MAIN_SLEEP_MS（4 個鐘），兩樣唔好混埋。
export const LONG_SLEEP_MS = 3 * HOUR;
export const isLongSleep = (s) => s?.start != null && s?.end != null && (s.end - s.start >= LONG_SLEEP_MS || s.mainSleep === true);
// 已完成嘅主睡眠，最近瞓醒嗰覺排先。
export function mainSleeps(data, limit = Infinity) {
  return data.sleeps.filter(isLongSleep).sort((a, b) => b.end - a.end).slice(0, limit);
}
// 「沿用最近一次」抄邊一覺：最近一次主睡眠（午睡唔計）；未有主睡眠（例如啱啱開始用、只記過小睡）
// 就照舊用最近一次睡眠，個掣唔會因此唔見。睡眠頁個掣同埋撳落去嘅動作都用呢個，顯示同實際抄嘅一定一樣。
export function sleepToReuse(data) {
  return mainSleeps(data, 1)[0] || data.sleeps.filter((s) => s.start != null && s.end != null).sort((a, b) => b.end - a.end)[0] || null;
}
// 睡眠計畫預設：最近 7 次主睡眠入面最常見嘅入睡時段（每半個鐘一格，打和揀最近嗰格），
// 用嗰格最近一次嘅入睡時間同長度，執到 15 分鐘（例如 08:31–15:03 → 08:30–15:00）。
export function typicalSleepSlot(data) {
  const list = mainSleeps(data, 7);
  if (!list.length) return null;
  const minOfDay = (t) => { const d = new Date(t); return d.getHours() * 60 + d.getMinutes(); };
  const slot = (t) => Math.round(minOfDay(t) / 30) % 48;
  const count = new Map();
  for (const s of list) count.set(slot(s.start), (count.get(slot(s.start)) || 0) + 1);
  const best = Math.max(...count.values());
  const pick = list.find((s) => count.get(slot(s.start)) === best);
  const q15 = (m) => Math.round(m / 15) * 15;
  const startMin = q15(minOfDay(pick.start)) % (24 * 60);
  const lenMin = Math.max(15, q15((pick.end - pick.start) / MIN));
  const hm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  return { start: hm(startMin), end: hm((startMin + lenMin) % (24 * 60)), ms: lenMin * MIN, count: best, of: list.length };
}

// 獨立休息（不屬於任何班別，不扣工時）。
export function activeRest(data) {
  return (data.rests || []).filter((r) => r.start != null && r.end == null).sort((a, b) => b.start - a.start)[0] || null;
}

// 休息歸屬：手動指定（workdayManual + workdayDate）優先，同用餐、睡眠一致；冇先自動推算。
export const restAutoWorkday = (r, data) => dayOf(data, r.start) || dateKey(r.start);
export const restWorkday = (r, data) => (r.workdayManual && r.workdayDate) || restAutoWorkday(r, data);

// 補登防撳錯：面板頂部工作日係預設（冇特登改過），但同按時間自動計嘅唔一樣，就要先問。
export const needsWorkdayConfirm = ({ wd, auto, touched }) => !!wd && !!auto && wd !== auto && !touched;

// 補登「起床」要找哪一筆：這天進行中 → 任何進行中 → 這天最後一筆完成的。
// 進行中的紀錄一律優先，避免改到已完成的小睡。
export function sleepEndTarget(data, wd) {
  const inWd = data.sleeps
    .filter((s) => s.start != null && sleepWorkday(s, data) === wd)
    .sort((a, b) => b.start - a.start);
  return inWd.find((s) => s.end == null) || latestOpenSleep(data) || inWd[0] || null;
}

// 舊資料裡被自動寫死的歸屬，列出重算後會改變的紀錄（給「重新計算」預覽用）。
export function sleepWorkdayChanges(data) {
  const out = [];
  for (const sl of data.sleeps) {
    if (sl.workdayManual || sl.workdayDate == null) continue;
    const t = sl.start ?? sl.planStart;
    const to = dayOf(data, t) || inferSleepWorkday(t, data);
    if (to !== sl.workdayDate) out.push({ id: sl.id, from: sl.workdayDate, to, start: t });
  }
  return out;
}

// ---------- 目前的工作日 ----------
// 16 小時例外：最後一次起床（或下班）之後超過 16 小時，又沒有新的班或睡眠，就視為新的一天，
// 避免沒有排班、沒有記錄時一直卡在舊的工作日。睡著或上班中時不套用。
const WAKE_GAP = 16 * HOUR;
export function currentWorkday(data, now) {
  const byWake = dayOf(data, now);
  const awakeIdle = !data.sleeps.some((x) => x.start != null && x.end == null)
    && !data.sessions.some((x) => x.start <= now && (isOpenSession(x) || (x.end != null && x.end > now)));
  if (awakeIdle) {
    const lastEnd = Math.max(
      0,
      ...dayBoundaries(data).filter((t) => t <= now),
      ...data.sessions.filter((x) => x.end != null && x.end <= now).map((x) => x.end)
    );
    const newShift = data.shifts.some((sh) => sh.start > lastEnd && sh.start <= now);
    if (now - lastEnd > WAKE_GAP && !newShift) return dateKey(now);
  }
  if (byWake) return byWake;
  const s = activeSession(data) || data.sessions.find((x) => x.start <= now && x.end != null && x.end > now);
  if (s) return workdayOfSession(s, data);
  const sleeping = latestOpenSleep(data);
  if (sleeping) return sleepWorkday(sleeping, data);
  const cyc = currentCycle(data, now);
  if (cyc.session) return workdayOfSession(cyc.session, data);
  if (cyc.journey) {
    const sh = data.shifts
      .filter((x) => x.start >= (cyc.journey.out ?? now) - HOUR)
      .sort((a, b) => a.start - b.start)[0];
    if (sh && sh.start - now < 6 * HOUR) return dateKey(sh.start);
    return dateKey(cyc.journey.out ?? now);
  }
  const done = data.sessions
    .filter((x) => x.end != null && x.end <= now && now - x.end <= 36 * HOUR)
    .sort((a, b) => b.end - a.end)[0];
  if (done) {
    const started = data.shifts.find((sh) => sh.start > done.end && sh.start <= now);
    return started ? dateKey(started.start) : workdayOfSession(done, data);
  }
  const upcoming = data.shifts
    .filter((sh) => sh.start > now && sh.start - now <= 24 * HOUR)
    .sort((a, b) => a.start - b.start)[0];
  if (upcoming) return dateKey(upcoming.start);
  return dateKey(now);
}

// ---------- 工作日範圍與事件 ----------
export function sessionsOfWorkday(data, wd) {
  const bs = dayBoundaries(data);
  return data.sessions.filter((s) => workdayOfSession(s, data, bs) === wd).sort((a, b) => a.start - b.start);
}

// 一次過計好每筆紀錄屬邊個工作日（週頁、月曆、用餐頁用）。
// 結果同逐筆叫 sessionsOfWorkday／mealWorkday／sleepWorkday 一模一樣，
// 但唔使每一日、每一餐都重新掃晒全部班次同睡眠：資料多嗰陣快好多。
// 只用嚟畫畫面：拎到之後唔好改 data。
export function workdayIndex(data, now) {
  let byWd = null;
  let meals = null;
  let sleeps = null;
  const sessionsOf = (wd) => {
    if (!byWd) {
      byWd = new Map();
      const bs = dayBoundaries(data);
      for (const s of data.sessions) {
        const k = workdayOfSession(s, data, bs);
        if (!byWd.has(k)) byWd.set(k, []);
        byWd.get(k).push(s);
      }
      for (const list of byWd.values()) list.sort((a, b) => a.start - b.start);
    }
    return (byWd.get(wd) || []).slice();
  };
  return {
    sessionsOf,
    mealWorkday(m) {
      if (!meals) meals = new Map(data.meals.map((x) => [x, mealWorkday(x, data, now, sessionsOf)]));
      return meals.get(m) ?? mealWorkday(m, data, now, sessionsOf);
    },
    sleepWorkday(sl) {
      if (!sleeps) sleeps = new Map(data.sleeps.map((x) => [x, sleepWorkday(x, data)]));
      return sleeps.get(sl) ?? sleepWorkday(sl, data);
    }
  };
}

export function shiftsOfWorkday(data, wd) {
  return data.shifts.filter((sh) => dateKey(sh.start) === wd).sort((a, b) => a.start - b.start);
}

// 這個工作日由哪次起床開始、到哪次起床結束（沒有主睡眠紀錄時回傳 null）。
export function wakeSpan(data, wd) {
  const bs = dayBoundaries(data);
  const i = bs.findIndex((b) => dayKeyOfWake(b) === wd);
  if (i < 0) return null;
  let j = i + 1;
  while (j < bs.length && dayKeyOfWake(bs[j]) === wd) j++;
  return { start: bs[i], end: j < bs.length ? bs[j] : null };
}

export function workdaySpan(data, wd, now) {
  const ws = wakeSpan(data, wd);
  if (ws) {
    let end = ws.end;
    if (end == null) {
      const open = data.sleeps.find((x) => x.start != null && x.end == null && x.start >= ws.start);
      end = Math.max(now, open?.planEnd ?? 0, ws.start + 16 * HOUR);
    }
    const first = new Date(ws.start - 30 * MIN);
    first.setMinutes(0, 0, 0);
    return [first.getTime(), end + 30 * MIN];
  }
  const times = [];
  for (const s of sessionsOfWorkday(data, wd)) {
    times.push(s.start, sessionEndAt(s, now));
    const j = journeyOfSession(data, s);
    if (j) for (const k of JOURNEY_FIELDS) if (j[k] != null) times.push(j[k]);
  }
  for (const sh of shiftsOfWorkday(data, wd)) times.push(sh.start, sh.end);
  for (const sl of data.sleeps) {
    if (sleepWorkday(sl, data) !== wd) continue;
    const a = sl.start ?? sl.planStart;
    const b = sl.end ?? (sl.start != null ? now : sl.planEnd);
    if (a != null) times.push(a);
    if (b != null) times.push(b);
  }
  if (!times.length) return [dayStart(wd), dayEnd(wd)];
  // 由第一件事前半小時開始，到最後一件事後半小時；至少顯示 16 小時。
  const first = new Date(Math.min(...times) - 30 * MIN);
  first.setMinutes(0, 0, 0);
  const a = first.getTime();
  const b = Math.max(Math.max(...times) + 30 * MIN, a + 16 * HOUR);
  return [a, b];
}

// 用餐歸屬：你手動指定的工作日（workdayManual + workdayDate）優先，跟睡眠、班次一致；
// 冇指定（包括舊資料）就照舊自動推算。
// sessionsOf：可以傳入預先計好嘅「某工作日有邊幾班」（見 workdayIndex），結果一樣，只係快啲。
export function mealWorkday(meal, data, now, sessionsOf) {
  if (meal.workdayManual && meal.workdayDate) return meal.workdayDate;
  return mealAutoWorkday(meal, data, now, sessionsOf);
}

// 自動推算：起床邊界 → 前一日跨午夜的班有冇包住 → 用餐日期。
export function mealAutoWorkday(meal, data, now, sessionsOf = (wd) => sessionsOfWorkday(data, wd)) {
  const byWake = dayOf(data, meal.start);
  if (byWake) return byWake;
  const wd = dateKey(meal.start);
  const prev = addDays(wd, -1);
  // 前一個工作日的班次可能跨過午夜，要先看它有沒有包住這一餐。
  for (const s of sessionsOf(prev)) {
    const j = journeyOfSession(data, s);
    const end = Math.max(sessionEndAt(s, now), j?.home ?? 0, j?.leave ?? 0);
    if (meal.start >= (j?.out ?? s.start) && meal.start <= end) return prev;
  }
  return wd;
}

const ICON_OF = {
  out: 'door', ride: 'bus', arrive: 'pin', clockIn: 'bag', clockOut: 'flag', leave: 'walk', ride2: 'bus', home: 'home'
};
const KIND_OF = { out: 'commute', ride: 'commute', arrive: 'commute', clockIn: 'work', clockOut: 'work', leave: 'commute', ride2: 'commute', home: 'home' };

export function workdayEvents(data, wd, now) {
  const ev = [];
  const sessions = sessionsOfWorkday(data, wd);
  for (const s of sessions) {
    const job = jobOf(data, s.jobId);
    const jKind = jobKind(job);
    const sh = shiftOf(data, s);
    const j = journeyOfSession(data, s);
    if (j) {
      for (const k of ['out', 'ride', 'arrive']) {
        if (j[k] != null) ev.push({ t: j[k], step: k, kind: KIND_OF[k], icon: ICON_OF[k], title: k === 'ride' ? '去程搭車' : STEP_LABEL[k], detail: k === 'ride' ? rideDetail(j, 'ride') : undefined, ref: { type: 'journey', id: j.id, field: k } });
      }
    }
    ev.push({ t: s.start, step: 'clockIn', kind: jKind, icon: 'bag', title: `上班 · ${job?.name ?? '工作'}`, ref: { type: 'session', id: s.id, field: 'start' } });
    for (const b of s.breaks || []) {
      ev.push({ t: b.start, kind: 'break', icon: 'cup', title: '休息', detail: b.end ? fmtDur(b.end - b.start) : '進行中', ref: { type: 'session', id: s.id, field: 'break' } });
    }
    if (s.end != null) {
      ev.push({ t: s.end, step: 'clockOut', kind: jKind, icon: 'flag', title: '下班', detail: `本班 ${fmtShort(sessionWorkMs(s, now))}`, ref: { type: 'session', id: s.id, field: 'end' } });
    } else if (s.endPending) {
      ev.push({ t: s.start, step: 'clockOut', kind: jKind, icon: 'flag', title: '待補收工', detail: '收工時間未知，點這裡補上', plan: true, pending: true, ref: { type: 'session', id: s.id, field: 'end' } });
    } else if (sh) {
      ev.push({ t: sh.end, step: 'clockOut', kind: jKind, icon: 'flag', title: '預計下班', plan: true, ref: { type: 'session', id: s.id, field: 'end' } });
    }
    if (j) {
      for (const k of ['leave', 'ride2', 'home']) {
        if (j[k] != null) ev.push({ t: j[k], step: k, kind: KIND_OF[k], icon: ICON_OF[k], title: k === 'ride2' ? '回程搭車' : STEP_LABEL[k], detail: k === 'ride2' ? rideDetail(j, 'ride2') : undefined, ref: { type: 'journey', id: j.id, field: k } });
      }
    }
  }
  // 還沒有出勤的行程也要顯示，不然補登了會「看不到」。
  for (const j of standaloneJourneys(data, wd)) {
    for (const k of JOURNEY_KEYS) {
      if (j[k] == null) continue;
      const title = k === 'ride' ? '去程搭車' : k === 'ride2' ? '回程搭車' : STEP_LABEL[k];
      ev.push({ t: j[k], step: k, kind: KIND_OF[k], icon: ICON_OF[k], title, detail: k === 'ride' || k === 'ride2' ? rideDetail(j, k) : undefined, ref: { type: 'journey', id: j.id, field: k } });
    }
  }
  const usedShifts = new Set(sessions.map((s) => s.shiftId));
  for (const sh of shiftsOfWorkday(data, wd)) {
    if (usedShifts.has(sh.id)) continue;
    const job = jobOf(data, sh.jobId);
    const jKind = jobKind(job);
    ev.push({ t: sh.start, kind: jKind, icon: 'bag', title: `預計上班 · ${job?.name ?? '工作'}`, plan: true, ref: { type: 'shift', id: sh.id } });
    ev.push({ t: sh.end, kind: jKind, icon: 'flag', title: '預計下班', plan: true, ref: { type: 'shift', id: sh.id } });
  }
  for (const sl of data.sleeps) {
    if (sleepWorkday(sl, data) !== wd) continue;
    if (sl.start != null) {
      ev.push({ t: sl.start, kind: 'sleep', icon: 'moon', title: '入睡', detail: sl.end ? `睡了 ${fmtShort(sl.end - sl.start)}` : '睡眠中', ref: { type: 'sleep', id: sl.id, field: 'start' } });
      if (sl.end != null) {
        const next = dayBoundaries(data).includes(sl.end) ? dayKeyOfWake(sl.end) : null;
        const title = next && next !== wd ? `瞓醒 · ${wdOfKey(next)}工作日開始` : '瞓醒';
        ev.push({ t: sl.end, kind: 'sleep', icon: 'sun', title, ref: { type: 'sleep', id: sl.id, field: 'end' } });
      }
      else if (sl.planEnd != null) ev.push({ t: sl.planEnd, kind: 'sleep', icon: 'sun', title: '預計瞓醒', detail: '計畫時間，發生前不計入睡眠時數', plan: true, ref: { type: 'sleep', id: sl.id, field: 'end' } });
    } else if (sl.planStart != null) {
      ev.push({ t: sl.planStart, kind: 'sleep', icon: 'moon', title: '預計入睡', plan: true, ref: { type: 'sleep', id: sl.id, field: 'start' } });
      if (sl.planEnd != null) ev.push({ t: sl.planEnd, kind: 'sleep', icon: 'sun', title: '預計瞓醒', plan: true, ref: { type: 'sleep', id: sl.id, field: 'end' } });
    }
  }
  for (const r of data.rests || []) {
    if (r.start == null || restWorkday(r, data) !== wd) continue;
    ev.push({
      t: r.start, kind: 'break', icon: 'cup', title: '休息',
      detail: r.end ? fmtDur(r.end - r.start) : '進行中',
      ref: { type: 'rest', id: r.id, field: 'start' }
    });
  }
  const idx = workdayIndex(data, now);
  for (const m of data.meals) {
    if (idx.mealWorkday(m) !== wd) continue;
    const during = sessions.some((s) => m.start >= s.start && m.start <= sessionEndAt(s, now));
    ev.push({
      t: m.start, kind: 'meal', icon: 'meal', title: (m.name || '用餐') + (during ? '（工作中）' : ''),
      detail: m.end ? `${fmtClock(m.start)}–${fmtClock(m.end)}` : '', plan: !m.confirmed, ref: { type: 'meal', id: m.id }
    });
  }
  for (const e of ev) e.verified = eventVerified(data, e);
  return ev.sort((a, b) => a.t - b.t);
}

function fmtClock(t) {
  const d = new Date(t);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function fmtShort(ms) {
  const m = Math.round(ms / MIN);
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`;
}

// ---------- 區間（給時間軸和統計） ----------
// 回傳 [{kind, a, b, plan, label}]
export function intervalsAround(data, from, to, now) {
  const out = [];
  // jobId：畫面要用工作簡稱時用（例如週頁色條）；通勤、睡眠、用餐冇。
  const push = (kind, a, b, plan = false, label = '', jobId = null) => {
    if (a == null || b == null || b <= a) return;
    if (b <= from || a >= to) return;
    out.push({ kind, a, b, plan, label, ...(jobId ? { jobId } : {}) });
  };
  for (const s of data.sessions) {
    const job = jobOf(data, s.jobId);
    const kind = jobKind(job);
    const actualEnd = s.endPending && s.end == null ? s.start : s.end ?? Math.max(now, s.start);
    for (const [a, b] of sessionWorkIntervals({ ...s, end: actualEnd }, now)) push(kind, a, b, false, job?.name ?? '', s.jobId);
    if (isOpenSession(s)) {
      const sh = shiftOf(data, s);
      if (sh && sh.end > now) push(kind, now, sh.end, true, '預計', s.jobId);
    }
    const j = journeyOfSession(data, s);
    if (j) {
      const go = j.arrive ?? (j.out != null ? s.start : null);
      if (j.out != null) push('commute', j.out, go);
      const from2 = j.leave ?? s.end;
      if (from2 != null && j.home != null) push('commute', from2, j.home);
    }
  }
  const used = new Set(data.sessions.map((s) => s.shiftId));
  for (const sh of data.shifts) {
    if (used.has(sh.id)) continue;
    const job = jobOf(data, sh.jobId);
    push(jobKind(job), sh.start, sh.end, true, job?.name ?? '', sh.jobId);
  }
  for (const sl of data.sleeps) {
    if (sl.start != null) {
      push('sleep', sl.start, sl.end ?? Math.max(now, sl.start));
      if (sl.end == null && sl.planEnd != null && sl.planEnd > now) push('sleep', now, sl.planEnd, true);
    } else if (sl.planStart != null && sl.planEnd != null) push('sleep', sl.planStart, sl.planEnd, true);
  }
  for (const m of data.meals) push('meal', m.start, m.end ?? m.start + 20 * MIN, !m.confirmed);
  return out;
}

export function calendarAllocation(data, key, now) {
  const a = dayStart(key);
  const b = dayEnd(key);
  const items = intervalsAround(data, a, b, now).filter((x) => !x.plan);
  const by = (kinds) => totalOf(clip(items.filter((x) => kinds.includes(x.kind)).map((x) => [x.a, x.b]), a, b));
  const all = totalOf(clip(items.map((x) => [x.a, x.b]), a, b));
  const end = Math.min(b, Math.max(a, now));
  return {
    work: by(JOB_KINDS),
    commute: by(['commute']),
    sleep: by(['sleep']),
    meal: by(['meal']),
    unscheduled: Math.max(0, end - a - totalOf(clip(items.map((x) => [x.a, x.b]), a, end))),
    total: all,
    length: b - a
  };
}

// 把出勤工時按日曆日拆開。
export function splitWorkByDay(s, now) {
  const out = {};
  for (const [a, b] of sessionWorkIntervals(s, now)) {
    let t = a;
    while (t < b) {
      const k = dateKey(t);
      const e = Math.min(b, dayEnd(k));
      out[k] = (out[k] || 0) + (e - t);
      t = e;
    }
  }
  return out;
}

// ---------- 睡前預算 ----------
export function nextSleepPlan(data, now) {
  return data.sleeps
    .filter((s) => s.start == null && s.planStart != null && s.planStart > now && s.planStart - now <= 8 * 24 * HOUR)
    .sort((a, b) => a.planStart - b.planStart)[0] || null;
}

// 首頁「需要補的紀錄」：由畫面排優先次序同分頁，每項都帶補登要用的工作日和步驟。
export function pendingItems(data, now) {
  const out = [];
  for (const s of data.sessions) {
    if (s.end != null || !s.endPending) continue;
    const job = jobOf(data, s.jobId);
    out.push({ kind: 'pending-end', sid:s.id, t: s.start, wd: workdayOfSession(s, data), step: 'clockOut', job: job?.name ?? '工作' });
  }
  // 剛收工、超過回程時間還沒記到家。
  const backMs = (data.settings?.commuteBackMin ?? 45) * MIN;
  for (const s of data.sessions) {
    if (s.end == null || s.end > now || now - s.end > 16 * HOUR) continue;
    const j = journeyOfSession(data, s);
    if (j && j.home == null && now - (j.leave ?? s.end) > backMs) out.push({ kind: 'home', t: s.end, wd: workdayOfSession(s, data), step: 'home' });
  }
  const sleeping = data.sleeps.some((x) => x.start != null && x.end == null);
  const slept = data.sleeps.some((x) => x.start != null && x.start < now && (x.end ?? now) > now - 24 * HOUR);
  if (!sleeping && !slept) out.push({ kind: 'sleep', t: now - 24 * HOUR, wd: null, step: 'sleepPair' });
  for (const m of data.meals) {
    if (m.confirmed || m.start > now - 30 * MIN || now - m.start > 24 * HOUR) continue;
    out.push({ kind: 'meal', t: m.start, id: m.id, name: m.name || '用餐' });
  }
  return out.sort((a, b) => b.t - a.t);
}

// 新表單的預設時間：看的是現在這個工作日就用現在；
// 切到別的工作日（例如今天頁往回看週六）就沿用那一天的日期，時間先用現在的時：分。
export function timeOnWorkday(data, wd, now) {
  if (!wd || wd === currentWorkday(data, now)) return now;
  return at(wd, `${String(new Date(now).getHours()).padStart(2, '0')}:${String(new Date(now).getMinutes()).padStart(2, '0')}`);
}

// 新增班次：開工日期要落在工作日當天，或者隔天（午夜後才開工的夜班）。
// 不在這範圍就回傳開工那天的日期，讓畫面問清楚要歸到哪一個工作日。
export function shiftDateMismatch(wd, start) {
  const k = dateKey(start);
  return k === wd || k === addDays(wd, 1) ? null : k;
}

// 進行中那一班估計幾點收工（只用來估算，不是收工紀錄）。
// 次序：你填的預計收工（expectedEnd）→ 排班的下班時間；已經過了的不算。
export function workEndEstimate(data, s, now) {
  if (s.expectedEnd != null && s.expectedEnd > now) return { at: s.expectedEnd, source: 'expected' };
  const sh = shiftOf(data, s);
  if (sh && sh.end > now) return { at: sh.end, source: 'shift' };
  return { at: null, reason: sh ? 'overtime' : 'no-shift' };
}

// 最近 16 小時內收工的一班（用來估回程）。
function latestEndedSession(data, now) {
  let best = null;
  for (const x of data.sessions) {
    if (x.end == null || x.end > now || now - x.end > 16 * HOUR) continue;
    if (!best || x.end > best.end) best = x;
  }
  return best;
}

export function beforeBedBudget(data, now) {
  if (data.sleeps.some((s) => s.start != null && s.end == null)) return { state: 'sleeping' };
  const plan = nextSleepPlan(data, now);
  if (!plan) return { state: 'unset' };
  const target = plan.planStart;
  const st = data.settings || {};
  const goMs = (st.commuteOutMin ?? 45) * MIN;
  const backMs = (st.commuteBackMin ?? 45) * MIN;
  const busy = [];
  let workEnd = null;
  const s = activeSession(data);
  if (s) {
    // 正在上班：要知道幾點收工才估得到。先用你填的「預計收工」，再用排班；
    // 兩樣都沒有（或排班已過、仍未收工）就講明估算不到，不把整段當成自由時間。
    const end = workEndEstimate(data, s, now);
    if (end.at == null) {
      return { state: 'unknown-end', reason: end.reason, session: s, target, plan, countdown: target - now };
    }
    workEnd = { ...end, session: s };
    busy.push([now, end.at]);
    const j = journeyOfSession(data, s);
    if (!j || j.home == null) busy.push([end.at, end.at + backMs]);
  } else {
    // 收了工但還沒記到家（包括完全沒有行程紀錄）：回程時間也要扣。
    const last = latestEndedSession(data, now);
    if (last) {
      const j = journeyOfSession(data, last);
      if (!j || j.home == null) busy.push([now, Math.max(now, (j?.leave ?? last.end) + backMs)]);
    }
  }
  const used = new Set(data.sessions.map((x) => x.shiftId));
  for (const sh of data.shifts) {
    if (used.has(sh.id) || sh.end <= now || sh.start >= target) continue;
    busy.push([sh.start - goMs, sh.start], [sh.start, sh.end], [sh.end, sh.end + backMs]);
  }
  for (const m of data.meals) {
    if (!m.confirmed) continue;
    busy.push([m.start, m.end ?? m.start + 20 * MIN]);
  }
  for (const sl of data.sleeps) {
    if (sl === plan || sl.start != null || sl.planStart == null || sl.planEnd == null) continue;
    busy.push([sl.planStart, sl.planEnd]);
  }
  const occupied = totalOf(clip(busy, now, target));
  return { state: 'ok', target, plan, countdown: target - now, free: Math.max(0, target - now - occupied), workEnd };
}

// ---------- 睡眠統計 ----------
export function sleepByWorkday(data, now) {
  const map = {};
  for (const sl of data.sleeps) {
    if (sl.start == null || sl.end == null) continue;
    const wd = sleepWorkday(sl, data);
    (map[wd] = map[wd] || []).push([sl.start, sl.end]);
  }
  const out = {};
  for (const k of Object.keys(map)) out[k] = totalOf(map[k]);
  return out;
}

export function sleepAverage(data, keys, now) {
  const by = sleepByWorkday(data, now);
  const vals = keys.map((k) => by[k]).filter((v) => v != null);
  return { avg: vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null, count: vals.length };
}

// ---------- 收入 ----------
// 分平台係可選嘅補充（session.split），總數仍然以 income／orders 為準。
// 加埋唔等於總數（例如之後由 Muse 或者舊版改過總數）就當冇分平台，唔會顯示過時嘅數。
export const PAY_PLATFORMS = [['uber', 'Uber'], ['doordash', 'DoorDash']];
const roundCents = (n) => Math.round(n * 100) / 100;
export function splitTotal(split, field) {
  const vals = PAY_PLATFORMS.map(([k]) => split?.[k]?.[field]).filter((v) => Number.isFinite(v) && v >= 0);
  return vals.length ? roundCents(vals.reduce((a, v) => a + v, 0)) : null;
}
export function paySplit(s) {
  if (!s?.split || typeof s.split !== 'object') return null;
  const totals = ['income', 'orders'].map((f) => [f, splitTotal(s.split, f)]);
  if (totals.every(([, t]) => t == null) || totals.some(([f, t]) => t != null && t !== s[f])) return null;
  return Object.fromEntries(PAY_PLATFORMS.map(([k]) => [k, Object.fromEntries(['income', 'orders'].map((f) => {
    const v = s.split[k]?.[f];
    return [f, Number.isFinite(v) && v >= 0 ? v : null];
  }))]));
}

export function sessionPay(s, now) {
  if (s.payMode === 'hourly') {
    if (s.endPending || s.rate == null) return null;
    return (sessionWorkMs(s, now) / HOUR) * s.rate;
  }
  if (s.payMode === 'perOrder') return s.income ?? null;
  return 0;
}

export function periodStats(data, fromKey, toKey, now) {
  const a = dayStart(fromKey);
  const b = dayStart(toKey);
  const sessions = data.sessions.filter((s) => s.start >= a && s.start < b);
  let workMs = 0;
  let hourlyPay = 0;
  let hourlyKnown = true;
  let income = 0;
  let incomeKnown = 0;
  let orders = 0;
  let perOrderCount = 0;
  // byDay / carryByDay 按「日曆日」：所有跟期間重疊的班都計（例如週日 23:00 開、週一 07:00 收的夜班，週一那 7 小時也算），
  // 但只留期間內的日子。carryByDay 是其中「前一天開的班帶過來」的部分。
  // workMs、收入、班數仍然按「開班日期」，跨期間的班只算在開班那一段。
  const byDay = {};
  const carryByDay = {};
  for (const s of data.sessions) {
    if (s.start >= b || sessionEndAt(s, now) <= a) continue;
    for (const [k, v] of Object.entries(splitWorkByDay(s, now))) {
      if (k < fromKey || k >= toKey) continue;
      byDay[k] = (byDay[k] || 0) + v;
      if (k !== dateKey(s.start)) carryByDay[k] = (carryByDay[k] || 0) + v;
    }
  }
  for (const s of sessions) {
    workMs += sessionWorkMs(s, now);
    if (s.payMode === 'hourly') {
      const p = sessionPay(s, now);
      if (p == null) hourlyKnown = false; else hourlyPay += p;
    } else if (s.payMode === 'perOrder') {
      perOrderCount++;
      if (s.income != null) { income += s.income; incomeKnown++; }
      if (s.orders != null) orders += s.orders;
    }
  }
  let commuteMs = 0;
  for (const x of intervalsAround(data, a, b, now)) if (x.kind === 'commute' && !x.plan) commuteMs += Math.min(x.b, b) - Math.max(x.a, a);
  return { sessions, workMs, hourlyPay, hourlyKnown, income, incomeKnown, perOrderCount, orders, byDay, carryByDay, commuteMs };
}

// ---------- 清醒時間與近 24 小時睡眠 ----------
export function awakeSince(data, now) {
  const last = data.sleeps.filter((s) => s.end != null && s.end <= now).sort((a, b) => b.end - a.end)[0];
  return last ? { since: last.end, ms: now - last.end } : null;
}

export function sleepLast24h(data, now) {
  const from = now - 24 * HOUR;
  const parts = mergeIntervals(clip(data.sleeps.filter((s) => s.start != null).map((s) => [s.start, s.end ?? now]), from, now));
  return { ms: parts.reduce((n, [a, b]) => n + (b - a), 0), parts, from };
}

// ---------- 用餐 ----------
// 上一餐：已確認、已經開始的最近一餐；以結束時間計（沒有結束時間就用開始時間）。
export function lastMeal(data, now) {
  const done = data.meals.filter((m) => m.confirmed !== false && m.start <= now)
    .map((m) => ({ meal: m, at: Math.min(m.end ?? m.start, now) }))
    .sort((a, b) => b.at - a.at)[0];
  return done ? { ...done, ms: now - done.at } : null;
}

// 最近常吃：最近 recent 筆用餐裡，某個欄位最常出現的前 n 個（忽略空白和大小寫差異）。
// 搭車的交通工具選項，以及最近用過的上車地點。
export const RIDE_MODES = ['巴士', '地鐵', '電車', '步行', '單車', '開車', '其他'];
export function recentPlaces(data, n = 5) {
  const counts = new Map();
  for (const j of [...data.journeys].reverse()) {
    for (const v of [j.rideFrom, j.ride2From]) {
      const t = String(v || '').trim();
      if (!t) continue;
      const c = counts.get(t.toLowerCase()) || { value: t, count: 0 };
      c.count++;
      counts.set(t.toLowerCase(), c);
    }
  }
  return [...counts.values()].sort((a, b) => b.count - a.count).slice(0, n).map((c) => c.value);
}
export const rideDetail = (j, k) => [j?.[`${k}Mode`], j?.[`${k}From`]].filter(Boolean).join(' · ');

export function frequentMealValues(data, field, n = 5, recent = 30) {
  const counts = new Map();
  for (const m of [...data.meals].sort((a, b) => b.start - a.start).slice(0, recent)) {
    const v = String(m[field] || '').trim();
    if (!v) continue;
    const key = v.toLowerCase();
    const c = counts.get(key) || { value: v, count: 0, last: 0 };
    c.count++;
    c.last = Math.max(c.last, m.start);
    counts.set(key, c);
  }
  return [...counts.values()].sort((a, b) => b.count - a.count || b.last - a.last).slice(0, n).map((c) => c.value);
}

// ---------- 一撳就記：瞓醒、食飯 ----------
// 設計原則：你只答「幾點」或者「幾耐之前」，日期由現在倒數返去，唔使自己揀日期。

// 某個鐘數（HH:MM）在 ref 之前最近一次出現的時間；inclusive 時可以等於 ref。
// 用日曆日逐日往回找，夏令時間轉換那天也不會差一小時。
export function lastClockBefore(hhmm, ref, { inclusive = false } = {}) {
  if (!hhmm || ref == null) return null;
  let k = dateKey(ref);
  for (let i = 0; i < 3; i++) {
    const t = at(k, hhmm);
    if (t != null && (inclusive ? t <= ref : t < ref)) return t;
    k = addDays(k, -1);
  }
  return null;
}

// 起身時間的快捷：啱啱、15 分鐘前、半個鐘前、1 個鐘前。
export const WAKE_AGO = [['now', 0, '啱啱'], ['m15', 15, '15 分鐘前'], ['m30', 30, '半個鐘前'], ['m60', 60, '1 個鐘前']];
// 「瞓咗幾耐」的快捷（小時）。
export const SLEEP_DUR_H = [1, 2, 6, 7, 8];
export const QUICK_WAKE_ERROR = {
  'no-wake': '請輸入瞓醒時間',
  'no-start': '揀一個入睡時間，或者自己打',
  'before-start': '瞓醒時間要晚過入睡時間',
  overlap: '同另一筆睡眠重疊咗，請揀另一個時間',
  'too-long': '超過 24 個鐘，時間係咪打錯？'
};

// 「我瞓醒喇」面板的全部計算：起身時間、入睡時間的候選、揀中的那一個、可以不可以存。
// sel = { wakeSel, wakeTime, startSel, startTime }；全部留空就用預設（啱啱起身、最似的入睡時間）。
// 一覺不會超過 24 小時，所以入睡時間只會落在「起身前 24 小時內、上一筆睡眠之後」，日期只有一個答案。
export function quickWakeState(data, now, sel = {}) {
  const open = latestOpenSleep(data);
  const wakeSel = sel.wakeSel || 'now';
  const ago = WAKE_AGO.find(([k]) => k === wakeSel);
  const wake = wakeSel === 'custom'
    ? (sel.wakeTime ? lastClockBefore(sel.wakeTime, now, { inclusive: true }) : null)
    : now - (ago ? ago[1] : 0) * MIN;
  const base = { open, wakeSel, wake, options: [], startSel: null, start: null };
  if (wake == null) return { ...base, error: 'no-wake' };
  // 已經撳過「現在入睡」：入睡時間已經有，只需要起身時間。
  if (open) {
    if (wake <= open.start) return { ...base, start: open.start, error: 'before-start' };
    if (wake - open.start > 24 * HOUR) return { ...base, start: open.start, error: 'too-long' };
    return { ...base, start: open.start, error: null };
  }
  const done = data.sleeps.filter((s) => s.start != null && s.end != null);
  const prevEnd = done.filter((s) => s.end <= wake).reduce((m, s) => Math.max(m, s.end), -Infinity);
  const floor = Math.max(wake - 24 * HOUR, prevEnd);
  const valid = (t) => t != null && t < wake && t >= floor;
  const options = [];
  // 同上次一樣：最近一次主睡眠的入睡鐘數。
  const lastMain = done.filter((s) => s.end <= wake && s.end - s.start >= 3 * HOUR).sort((a, b) => b.end - a.end)[0];
  if (lastMain) {
    const d = new Date(lastMain.start);
    const hhmm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    const t = lastClockBefore(hhmm, wake);
    if (valid(t)) options.push({ key: 'last', label: '同上次一樣', t });
  }
  // 到家後半個鐘：最近一次到家（沒有到家紀錄就用下班時間）。
  let home = null;
  for (const j of data.journeys) if (j.home != null && j.home < wake && j.home >= floor && (home == null || j.home > home)) home = j.home;
  if (home == null) for (const s of data.sessions) if (s.end != null && s.end < wake && s.end >= floor && (home == null || s.end > home)) home = s.end;
  if (home != null && valid(home + 30 * MIN)) options.push({ key: 'home', label: '到家後半個鐘', t: home + 30 * MIN });
  for (const h of SLEEP_DUR_H) {
    const t = wake - h * HOUR;
    options.push({ key: `d${h}`, label: `${h} 個鐘`, t, dur: h, disabled: !valid(t) });
  }
  let startSel = sel.startSel || null;
  let start = null;
  if (startSel === 'custom') start = sel.startTime ? lastClockBefore(sel.startTime, wake) : null;
  else {
    // 未揀過：預先揀最似的那一個（同上次 → 到家後），讓你睇一眼就可以存。
    // 若「同上次一樣」計出不足 3 小時，但「到家後半個鐘」落在 4–12 小時合理區間，優先預選「到家後半個鐘」。
    let opt = options.find((o) => o.key === startSel && !o.disabled);
    if (!opt && !sel.startSel) {
      const lastOpt = options.find((o) => o.key === 'last');
      const homeOpt = options.find((o) => o.key === 'home');
      const preferHome = lastOpt && homeOpt && (wake - lastOpt.t < 3 * HOUR) && (wake - homeOpt.t >= 4 * HOUR && wake - homeOpt.t <= 12 * HOUR);
      opt = preferHome ? homeOpt : (lastOpt || homeOpt);
    }
    startSel = opt ? opt.key : null;
    start = opt ? opt.t : null;
  }
  let error = null;
  if (start == null) error = 'no-start';
  else if (start >= wake) error = 'before-start';
  else if (wake - start > 24 * HOUR) error = 'too-long';
  else if (data.sleeps.some((s) => s.start != null && s.start < wake && (s.end ?? now) > start)) error = 'overlap';
  return { open: null, wakeSel, wake, options, startSel, start, error };
}

// 首頁主掣建議：按場合估你而家最可能想記乜。
//  wake = 我瞓醒喇（好耐冇睡眠紀錄，中間有一大段空白，多數係瞓咗未記）
//  step = 通勤／上班下一步（正在返工途中，或者快到開工時間）
//  sleep = 去瞓（啱啱收工返到屋企，或者已經醒咗好耐）
//  meal = 食咗飯（好耐冇食）
const SILENT_GAP = 4 * HOUR;
// 最後一次瞓醒（lastWake），同最後一次「肯定醒住」的紀錄（lastSeen：瞓醒、上下班、通勤任何一步、已食的餐、休息）。
// 冇紀錄就係 -Infinity。首頁主掣同時間帶「可能在睡」共用。
export function lastSeenAwake(data, now) {
  const lastWake = data.sleeps.filter((s) => s.end != null && s.end <= now).reduce((m, s) => Math.max(m, s.end), -Infinity);
  let lastSeen = lastWake;
  const see = (t) => { if (t != null && t <= now && t > lastSeen) lastSeen = t; };
  for (const s of data.sessions) { see(s.start); see(s.end); }
  for (const j of data.journeys) for (const k of JOURNEY_KEYS) see(j[k]);
  for (const m of data.meals) if (m.confirmed !== false) see(m.start);
  for (const r of data.rests || []) { see(r.start); see(r.end); }
  return { lastWake, lastSeen };
}
export function homeSuggestion(data, now, cycle = currentCycle(data, now)) {
  if (latestOpenSleep(data)) return 'wakeNow';
  if (activeSession(data)) return 'step';
  if (cycle.journey && nextStep(cycle)) return 'step';
  const { lastWake, lastSeen } = lastSeenAwake(data, now);
  const hasAny = lastSeen > -Infinity;
  if (hasAny && now - lastSeen >= SILENT_GAP && now - lastWake >= 18 * HOUR) return 'wake';
  const outMs = ((data.settings?.commuteOutMin ?? 45) + 120) * MIN;
  if (data.shifts.some((sh) => sh.end > now && sh.start - now <= outMs)) return 'step';
  const lastEnd = data.sessions.filter((s) => s.end != null && s.end <= now).reduce((m, s) => Math.max(m, s.end), -Infinity);
  if ((lastEnd > lastWake && now - lastEnd <= 6 * HOUR) || (lastWake > -Infinity && now - lastWake >= 14 * HOUR)) return 'sleep';
  const lm = lastMeal(data, now);
  if (hasAny && (!lm || lm.ms >= 5 * HOUR)) return 'meal';
  return 'step';
}


// ---------- 整趟：七個時間一次過填 ----------
// 同臨時版（commute-log-temp）一樣嘅做法：一個實際日期，下面七格鐘數，由上而下，
// 鐘數細過上一格就當係隔天。原有、冇改過嘅格保持原本嘅時間，唔會因為改第二格而走位。
export const TRIP_JOURNEY_STEPS = ['out', 'ride', 'arrive', 'ride2', 'home'];
const TRIP_GAP_MAX = 16 * HOUR;
// 撞班時講清楚撞到邊一班、點樣處理（補登、時間線、整趟面板共用）。
export function otherShiftInfo(x, data) {
  return { id: x.id, start: x.start, end: x.end ?? null, open: x.end == null && !x.endPending, wd: workdayOfSession(x, data) };
}
export function overlapText(o) {
  const day = `${wdOfKey(o.wd)} ${fmtMDKey(o.wd)}`;
  if (o.open) return `${day} 那班 ${fmtTime(o.start)} 開工後未記下班，請先補那班的下班時間`;
  return `同 ${day} 那班（${fmtTime(o.start)}–${o.end != null ? fmtTime(o.end) : '待補'}）時間重疊`;
}

// 整趟面板：已存好嘅一趟，係咪成趟（全部原有時間）一齊搬咗同一個日數。係就回傳日數（正 = 推後），否則 0。
// 用嚟喺改「實際日期」或者撳「夜班隔天」之後提醒，免得以為只係改一格。
export function tripMoveDays(st) {
  if (!st?.exists) return 0;
  const both = STEPS.filter((k) => st.orig[k] != null && st.times[k] != null);
  if (!both.length) return 0;
  const diffs = both.map((k) => st.times[k] - st.orig[k]);
  if (diffs.some((x) => Math.abs(x - diffs[0]) > 2 * HOUR)) return 0;
  return Math.round(diffs[0] / (24 * HOUR));
}
const fmtMDKey = (key) => `${Number(key.slice(5, 7))}/${Number(key.slice(8, 10))}`;

export const TRIP_ERROR = {
  empty: '最少填一個時間',
  'no-clock-in': '有「下班」就要有「上班」時間',
  'zero-shift': '上班和下班時間相同，請確認這一班的時間',
  'break-outside': '修改後有休息落在班次以外，請先調整休息或班次時間',
  'need-clock-in': '這一班的「上班」時間不可以留空；想刪除整趟請用下面的「刪除這一趟」',
  order: '時間次序不對',
  gap: '相隔太耐，時間或者日期係咪打錯？',
  future: '這個時間還未到，不可以預先記',
  overlap: '同另一班的上班時間重疊',
  'has-open': '另一班還未下班，請先補那一班的下班時間',
  'clear-end': '這班不是最近一班，不可以清空下班時間（會變成一直上班到現在）',
  missing: '找不到這一趟，可能已經刪除',
  bad: '有時間看不懂，請用 24 小時制，例如 1830'
};

// 一個工作日入面嘅每一趟：有出勤嘅（連同佢嘅通勤），加上未掛到出勤嘅獨立通勤。
export function tripsOfWorkday(data, wd) {
  const out = sessionsOfWorkday(data, wd).map((s) => ({ session: s, journey: journeyOfSession(data, s) }));
  for (const j of standaloneJourneys(data, wd)) out.push({ session: null, journey: j });
  return out;
}

export function findTrip(data, { sessionId = null, journeyId = null } = {}) {
  const session = sessionId ? data.sessions.find((x) => x.id === sessionId) || null : null;
  const journey = session ? journeyOfSession(data, session) : journeyId ? data.journeys.find((x) => x.id === journeyId) || null : null;
  return { session, journey };
}

export function tripTimes(trip) {
  const o = {};
  for (const k of STEPS) o[k] = stepValue(trip, k);
  return o;
}

const tripClock = (t) => (t == null ? '' : fmtTime(t));

// 七格鐘數 → 真實時間。orig = 原有時間；typed = 每格 'HH:MM' 或 ''；anchorKey = 第一格嗰日。
// rechain：你改咗實際日期，全部重新由嗰日排落去。
// 原有、冇改過嘅格照用原本嘅時間——除非佢同上一格次序唔啱（早過上一格，或者遲咗成日以上），
// 即係舊紀錄嘅日期本身記錯咗：呢啲格會按次序重新排，並且喺 repaired 入面列出嚟，等畫面講清楚。
export function resolveTripDetail(orig, typed, anchorKey, { rechain = false } = {}) {
  const times = {};
  const repaired = [];
  const same = (k) => !rechain && orig[k] != null && typed[k] === tripClock(orig[k]);
  const fits = (k, prev) => prev == null || (orig[k] >= prev && orig[k] - prev < 24 * HOUR);
  let prev = null;
  // 上一格係咪原有紀錄：只有「原有對原有」次序唔啱先算舊資料記錯；你啱啱改嘅格令到次序唔啱，就照報錯畀你睇。
  let prevOrig = true;
  STEPS.forEach((k, i) => {
    const hh = typed[k];
    if (!hh) { times[k] = null; return; }
    let t;
    if (same(k) && (fits(k, prev) || !prevOrig)) t = orig[k];
    else if (prev != null) {
      t = at(dateKey(prev), hh);
      if (t < prev) t = at(addDays(dateKey(prev), 1), hh);
      if (same(k)) repaired.push(k);
    } else {
      // 上面冇嘢可以跟：下面有原有時間就貼住佢之前；乜都冇就用實際日期。
      const nextK = STEPS.slice(i + 1).find((x) => typed[x] && same(x));
      t = nextK ? lastClockBefore(hh, orig[nextK], { inclusive: true }) : at(anchorKey, hh);
    }
    times[k] = t;
    if (t != null) { prev = t; prevOrig = same(k); }
  });
  return { times, repaired };
}
export const resolveTrip = (orig, typed, anchorKey, opts) => resolveTripDetail(orig, typed, anchorKey, opts).times;

// 整趟搬日與改單一鐘數要分清：跨午夜把 23:55 改成 00:05，唔等於全班推後一天。
// 保留當地鐘數（轉夏令時間嗰日唔一定有 24 小時），預覽同儲存都用同一個投影。
export function tripDetails(session, times) {
  const start = session?.start;
  let days = start != null && times.clockIn != null ? daysBetween(dateKey(start), dateKey(times.clockIn)) : 0;
  if (days && (Math.abs(times.clockIn - start) < 12 * HOUR ||
      (session.end != null && times.clockOut != null && daysBetween(dateKey(session.end), dateKey(times.clockOut)) !== days))) days = 0;
  const move = t => {
    if (!days || t == null) return t;
    const date = new Date(t);
    return date.setDate(date.getDate() + days);
  };
  const breaks = (session?.breaks || []).map(b => ({ ...b, start: move(b.start), end: move(b.end) }));
  return { days, move, breaks };
}

export function breakOutside(session, start, end, breaks = session?.breaks || []) {
  return breaks.some((b, i) => {
    const was = session.breaks[i];
    // 舊版容許班外休息；保留原有資料，唔好令舊班次無法修改。
    if (was.start < session.start || (session.end != null && (was.end ?? was.start) > session.end)) return false;
    return b.start < start || (end != null && (b.start >= end || b.end > end)) || (b.end != null && b.end <= b.start);
  });
}

// 可以存就回傳 null；否則 { reason, step, prev }。
export function checkTrip(data, { sessionId = null, journeyId = null, times }, now) {
  if (journeyId && !data.journeys.some(j => j.id === journeyId)) return { reason: 'missing' };
  const filled = STEPS.filter((k) => times[k] != null);
  if (!filled.length) return { reason: 'empty' };
  const session = sessionId ? data.sessions.find((x) => x.id === sessionId) : null;
  if (sessionId && !session) return { reason: 'missing' };
  if (session && times.clockIn == null) return { reason: 'need-clock-in', step: 'clockIn' };
  if (times.clockOut != null && times.clockIn == null) return { reason: 'no-clock-in', step: 'clockOut' };
  for (let i = 1; i < filled.length; i++) {
    const a = filled[i - 1];
    const b = filled[i];
    if (times[b] < times[a]) return { reason: 'order', step: b, prev: a };
    if (times[b] - times[a] > TRIP_GAP_MAX && !(a === 'clockIn' && b === 'clockOut')) return { reason: 'gap', step: b, prev: a };
  }
  const late = filled.find((k) => times[k] > now);
  if (late) return { reason: 'future', step: late };
  if (times.clockIn != null) {
    if (times.clockOut === times.clockIn) return { reason: 'zero-shift', step: 'clockOut' };
    if (session && breakOutside(session, times.clockIn, times.clockOut, tripDetails(session, times).breaks)) {
      return { reason: 'break-outside', step: 'clockOut' };
    }
    const a = times.clockIn;
    const b = times.clockOut ?? (now - a > OPEN_LIMIT ? a : now);
    const others = data.sessions.filter((x) => x.id !== sessionId);
    const hit = others.find((x) => x.start < b && sessionEndAt(x, now) > a);
    if (hit) return { reason: 'overlap', step: 'clockIn', other: otherShiftInfo(hit, data) };
    const open = times.clockOut == null && now - a <= OPEN_LIMIT ? others.find(isOpenSession) : null;
    if (open) return { reason: 'has-open', step: 'clockOut', other: otherShiftInfo(open, data) };
    if (session && session.end != null && times.clockOut == null) {
      const later = others.some((x) => x.start > session.start);
      if (later || now - a > OPEN_LIMIT) return { reason: 'clear-end', step: 'clockOut' };
    }
  }
  return null;
}

export function tripErrorText(err) {
  if (!err) return '';
  const base = TRIP_ERROR[err.reason] || '這一趟存不到';
  if ((err.reason === 'overlap' || err.reason === 'has-open') && err.other) return overlapText(err.other);
  if (err.reason === 'order' && err.step && err.prev) return `「${STEP_LABEL[err.step]}」早過「${STEP_LABEL[err.prev]}」，${base}`;
  if (err.reason === 'gap' && err.step && err.prev) return `「${STEP_LABEL[err.step]}」早過「${STEP_LABEL[err.prev]}」，或者兩個時間${base}`;
  if (err.reason === 'future' && err.step) return `「${STEP_LABEL[err.step]}」${base.replace('這個時間', '的時間')}`;
  return base;
}

// 原有已填嘅時間係咪全部打咗「已驗證」。
export function tripAllVerified(trip) {
  const orig = tripTimes(trip);
  const filled = STEPS.filter((k) => orig[k] != null);
  return filled.length > 0 && filled.every((k) => (k === 'clockIn' ? isVerified(trip.session, 'start') : k === 'clockOut' ? isVerified(trip.session, 'end') : isVerified(trip.journey, k)));
}

// 去程、上班、回程各用咗幾耐（有齊頭尾先計）。
export function tripSummary(times) {
  const go = times.out != null && (times.clockIn ?? times.arrive) != null ? (times.clockIn ?? times.arrive) - times.out : null;
  const work = times.clockIn != null && times.clockOut != null ? times.clockOut - times.clockIn : null;
  const back = times.clockOut != null && times.home != null ? times.home - times.clockOut : null;
  return { go, work, back };
}

// 漏記睡眠嘅提示：呢一趟係即場撳掣記嘅（冇手動指定工作日），但開始嘅時候距離上一次起床已經超過 20 個鐘，
// 多數係中間瞓咗冇記，所以先會計咗入前一個工作日。回傳建議嘅工作日（開始嗰日），唔使提示就回傳 null。
const MISSED_SLEEP_GAP = 20 * HOUR;
export function tripWorkdaySuggestion(data, trip) {
  const s = trip.session;
  const j = trip.journey;
  if (s ? s.workdayManual : !j || j.workdayDate) return null;
  const first = s ? s.start : TRIP_JOURNEY_STEPS.map((k) => j[k]).find((v) => v != null);
  if (first == null) return null;
  const cur = s ? workdayOfSession(s, data) : journeyWorkday(j, data);
  const own = dateKey(first);
  if (cur === own) return null;
  const last = dayBoundaries(data).filter((b) => b <= first).pop();
  if (last == null || first - last <= MISSED_SLEEP_GAP) return null;
  return own;
}

// 整趟面板嘅全部計算。sh = { wd, sessionId, journeyId, isNew, vals, anchor, wdTo }。
export function tripState(data, sh, now) {
  const trip = sh.isNew ? { session: null, journey: null } : findTrip(data, sh);
  const orig = tripTimes(trip);
  const first = STEPS.map((k) => orig[k]).find((v) => v != null);
  const origAnchor = first != null ? dateKey(first) : null;
  const vals = {};
  for (const k of STEPS) vals[k] = sh.vals && sh.vals[k] !== undefined ? sh.vals[k] : tripClock(orig[k]);
  // 新的一趟、未揀過實際日期：工作日由起床開始（凌晨 4 點前起床仍算前一日），
  // 所以第一格如果係凌晨 4 點前嘅鐘數，就係工作日嘅隔天凌晨，唔係當日凌晨。
  const firstTyped = STEPS.map((k) => vals[k]).find((v) => v);
  const autoAnchor = firstTyped && firstTyped < '04:00' ? addDays(sh.wd, 1) : sh.wd;
  const anchor = sh.anchor || origAnchor || autoAnchor;
  const rechain = origAnchor != null && anchor !== origAnchor;
  const { times, repaired } = resolveTripDetail(orig, vals, anchor, { rechain });
  const error = STEPS.some((k) => vals[k] === null) ? { reason: 'bad' } : checkTrip(data, { sessionId: sh.isNew ? null : sh.sessionId, journeyId: sh.isNew ? null : sh.journeyId, times }, now);
  const firstT = STEPS.map((k) => times[k]).find((v) => v != null);
  const rows = STEPS.map((k) => {
    const t = times[k];
    const off = t != null && firstT != null ? Math.round((dayStart(dateKey(t)) - dayStart(dateKey(firstT))) / (24 * HOUR)) : 0;
    return { step: k, t, off, kept: t != null && t === orig[k], repaired: repaired.includes(k), was: orig[k] };
  });
  const wd0 = trip.session ? workdayOfSession(trip.session, data) : trip.journey ? journeyWorkday(trip.journey, data) : sh.wd;
  const dirty = STEPS.some((k) => times[k] !== orig[k]) || (sh.wdTo && sh.wdTo !== wd0);
  const suggest = sh.wdTo ? null : tripWorkdaySuggestion(data, trip);
  return { trip, orig, vals, anchor, origAnchor, anchorAuto: !sh.anchor, rechain, times, rows, repaired, error, summary: tripSummary(times), workday: sh.wdTo || wd0, wd0, dirty, suggest, exists: !!(trip.session || trip.journey) };
}
