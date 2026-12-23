// OnTime's request-local domain port. This module has no I/O, timers, mutable store or implicit timezone changes.
// Cloud entrypoints must select America/Toronto at process start; the PWA continues using its original local dates.
import { normalize, visible, stamp, RECORD_KEYS, keyOf } from './records.js';
import { createRecordActions } from './record-actions.js';
import { HOUR, MIN, dateKey, addDays, fmtTime, normTime, dayStart } from './time.js';
import {
  STEPS, activeSession, activeRest, latestOpenSleep, currentCycle, currentWorkday, statusOf,
  workdayEvents, workdayOfSession, findTrip, tripTimes, resolveTripDetail, stepValue, journeyOfSession,
  markFlag, pendingItems
} from './logic.js';
import { copyWeek, reminders } from './planning.js';

const clone = (v) => structuredClone(v);
const own = (v, k) => Object.hasOwn(v, k);
const record = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const time = (t) => Number.isSafeInteger(t) && t > 0 && Number.isFinite(new Date(t).getTime());
const failure = (reason, info = {}) => ({ ok: false, reason, ...info });
const success = (info = {}) => ({ ok: true, ...info });
const rkeys = new Set(RECORD_KEYS);
const day = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && dateKey(dayStart(v)) === v;
const fieldList = (v, keys) => record(v) && Object.keys(v).every(k => keys.includes(k));
const clockError = (t, now, allowFuture = false) => !time(t) ? 'bad-time' : !allowFuture && t > now ? 'future' : null;
const steps = ['out','ride','arrive','clockIn','clockOut','leave','ride2','home'];
const refFields = {
  session: ['start','end','break'], journey: ['out','ride','arrive','leave','ride2','home'],
  sleep: ['start','end'], rest: ['start','end'], meal: ['start'], shift: ['start','end']
};
const refCollection = {session:'sessions', journey:'journeys', sleep:'sleeps', rest:'rests', meal:'meals', shift:'shifts'};
const findById = (d,k,id) => typeof id === 'string' ? d[k].find(x=>x.id === id) : null;
const pick = (v, keys) => Object.fromEntries(keys.filter(k=>own(v,k) && v[k] !== undefined).map(k=>[k,v[k]]));
function validRef(d, ref, deletion = false) {
  if (!record(ref) || !own(refFields,ref.type) || !findById(d,refCollection[ref.type],ref.id)) return 'missing';
  if (!ref.field && (['shift','meal'].includes(ref.type) || (deletion && ['sleep','rest'].includes(ref.type)))) return null;
  return refFields[ref.type].includes(ref.field) ? null : 'bad-field';
}
// JSON object member order is not significant across providers. Snapshots are JSON records, not opaque binaries.
const canonical = (v) => JSON.stringify(v,(_,x)=>record(x) ? Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])) : x);
function changes(before, after) {
  const changed = {};
  for (const k of RECORD_KEYS) {
    const old = new Map(before[k].map(x=>[keyOf(x),x]));
    const rows = [];
    for (const x of after[k]) {
      const key = keyOf(x), o = old.get(key) || null;
      if (canonical(o) !== canonical(x)) rows.push({ key, before:o && clone(o), after:clone(x) });
    }
    if (rows.length) changed[k] = rows;
  }
  return changed;
}
const emptyResult = (raw, result, now) => ({
  ok: result?.ok !== false, raw, result, ...(result?.reason ? {reason:result.reason} : {}),
  changed:{}, touchedKeys:[], photosToDelete:[], stampedAt:now
});

/**
 * Run a trusted synchronous mutator(draft, actions, uid). Its changes are committed together or not at all.
 * Do not pass this primitive to tools: public callers use the narrow pure* commands below.
 * The input, incl old tombstones, is never mutated. Same input+now+command yields the same IDs and result.
 */
export function applyDomainMutation(rawData, mutator, now = Date.now()) {
  const before = normalize(rawData);
  if (!time(now)) return emptyResult(before, failure('bad-time'), now);
  const used = new Set();
  for (const k of RECORD_KEYS) {
    const keys = new Set();
    for (const row of before[k]) {
      if (!record(row) || typeof keyOf(row) !== 'string' || !keyOf(row) || keys.has(keyOf(row)))
        return emptyResult(before,failure('invalid-stored-key',{collection:k}),now);
      keys.add(keyOf(row)); used.add(keyOf(row));
    }
  }
  const draft = clone(visible(before));
  let seq = 0;
  const uid = (prefix = 'id') => {
    let id;
    do { id = prefix + '_ai_' + now.toString(36) + '_' + (++seq).toString(36); } while (used.has(id));
    used.add(id); return id;
  };
  const actions = createRecordActions({ get:()=>draft, update:fn=>fn(draft), uid, clock:()=>now });
  const result = mutator(draft, actions, uid) ?? success();
  if (!record(result) || typeof result.then === 'function') throw new TypeError('A synchronous domain result is required');
  if (result.ok === false) return emptyResult(before, result, now);
  if (canonical(before.settings) !== canonical(draft.settings)) return emptyResult(before,failure('settings-not-supported'),now);
  const allowedTop = new Set(Object.keys(before));
  if (Object.keys(draft).some(k=>!allowedTop.has(k)) ||
      Object.keys(before).some(k=>!rkeys.has(k) && canonical(before[k])!==canonical(draft[k]))) {
    return emptyResult(before,failure('unexpected-data-field'),now);
  }
  for (const k of RECORD_KEYS) {
    const keys = new Set();
    if (!Array.isArray(draft[k])) return emptyResult(before,failure('invalid-record',{collection:k}),now);
    for (const x of draft[k]) {
      if (!record(x) || typeof keyOf(x)!=='string' || !keyOf(x) || x.deletedAt || keys.has(keyOf(x))) {
        return emptyResult(before,failure('invalid-record',{collection:k}),now);
      }
      keys.add(keyOf(x));
    }
  }
  let stampedAt = now;
  let raw = stamp(before,draft,stampedAt), changed = changes(before,raw);
  if (!Object.keys(changed).length) return emptyResult(before,result,now);
  for (const rows of Object.values(changed)) for (const {before:old} of rows) {
    if (Number.isSafeInteger(old?.updatedAt)) stampedAt=Math.max(stampedAt,old.updatedAt+1);
  }
  if (!time(stampedAt)) return emptyResult(before,failure('invalid-stored-revision'),now);
  if (stampedAt!==now) { raw=stamp(before,draft,stampedAt); changed=changes(before,raw); }
  const touchedKeys=Object.entries(changed).flatMap(([collection,rows])=>rows.map(({key})=>({collection,key})));
  const photosToDelete=(changed.meals || []).filter(({before:m,after:n})=>m && !m.deletedAt && (m.hasPhoto || m.photo) &&
    (n.deletedAt || (n.hasPhoto===false && !n.photo))).map(({key})=>key);
  return {ok:true,raw,result,changed,touchedKeys,photosToDelete,stampedAt};
}

const command = (run) => (raw, args = {}, now = Date.now()) =>
  applyDomainMutation(raw,(d,a,uid)=>record(args) ? run(d,a,args,now,uid) : failure('bad-arguments'),now);
function stepProblem(d, step, at, now) {
  const bad = clockError(at,now);
  if (bad) return bad;
  if (!steps.includes(step)) return 'bad-step';
  let cycle=currentCycle(d,at);
  const s=activeSession(d);
  // A finished shift without a home tap is not the start of a second shift.
  if (cycle.session?.end != null && at >= cycle.session.end && (step==='out'||step==='clockIn')) cycle={session:null,journey:null};
  const j=cycle.journey;
  if (step==='clockIn') {
    if (s) return 'has-open';
    if (d.sessions.some(x=>x.start<=at && (x.end??now)>at)) return 'overlap';
  } else if (step==='clockOut') {
    if (!s) return 'no-session';
    if (at<=s.start) return 'before-clock-in';
  } else if (j?.[step]!=null) return 'already-recorded';
  const pos = steps.indexOf(step);
  for (let i=0;i<steps.length;i++) {
    if (i===pos) continue;
    const prev = stepValue(cycle,steps[i]);
    if (prev!=null && (i<pos ? prev>at : prev<at)) return 'order';
  }
  return null;
}
export const pureRecordStep = command((d,a,{step,at},now)=>{
  const t=at??now,bad=stepProblem(d,step,t,now);
  return bad ? failure(bad) : a.recordStep(step,t);
});
export const pureToggleBreak = command((d,a,{at},now)=>{
  const t=at??now,s=activeSession(d), bad=clockError(t,now);
  if (bad || !s) return failure(bad || 'no-session');
  const open=s.breaks?.find(x=>x.end==null);
  if (t < s.start || (open && t <= open.start)) return failure('before-start');
  a.toggleBreak(t); return success({at:t,opened:!open});
});
export const pureToggleRest = command((d,a,{at},now)=>{
  const t=at??now, bad=clockError(t,now), r=activeRest(d);
  return bad || (r && t<r.start) ? failure(bad || 'before-start') : a.toggleRest(t);
});
export const pureStartSleep = command((d,a,{at},now)=>{
  const t=at??now,bad=clockError(t,now);
  if (bad) return failure(bad);
  if (d.sleeps.some(s=>time(s.start) && time(s.end) && s.start<=t && s.end>t)) return failure('overlap');
  return a.startSleep(t);
});
export const pureQuickWake = command((d,a,{wake,start},now)=>{
  const t=wake??now,bad=clockError(t,now);
  if (bad) return failure(bad);
  if (start!=null && !time(start)) return failure('bad-time');
  if (!latestOpenSleep(d) && start==null) return failure('needs_sleep_start');
  return a.quickWake({start,wake:t},now);
});
export const pureSaveSleepPair = command((d,a,p,now)=>{
  if (!time(p.start) || (p.end!=null && !time(p.end)) || (p.mainSleep!==undefined && typeof p.mainSleep!=='boolean')) return failure('bad-time');
  return a.saveSleepPair(p,now);
});
export const pureSaveSleepBatch = command((d,a,{items},now)=>{
  if (!Array.isArray(items) || !items.length || items.length>60 || items.some(x=>!record(x)||!time(x.start)||!time(x.end))) return failure('bad-items');
  return a.saveSleepBatch(items,now);
});
export const pureAddSleepPlan = command((d,a,p)=>{
  const start=p.planStart??p.start,end=p.planEnd??p.end;
  if (!time(start)||!time(end)||end<=start||(p.wd!=null && !day(p.wd))) return failure('bad-time');
  return a.addSleepPlan(start,end,p.wd);
});
export const pureSaveSleepPlan = command((d,a,{id,planStart,planEnd})=>
  time(planStart)&&time(planEnd) ? a.saveSleepPlan(id,planStart,planEnd) : failure('bad-time'));

export const pureSaveMeal = command((d,a,p,now)=>{
  const allowed=['id','start','end','name','place','note','confirmed','workday','verified'];
  if (!fieldList(p,allowed) || ['name','place','note'].some(k=>own(p,k) && (typeof p[k]!=='string' || p[k].length>2000))) return failure('bad-field');
  const existing=p.id==null ? null : findById(d,'meals',p.id);
  if (p.id!=null && !existing) return failure('missing');
  if (p.workday!=null && !day(p.workday)) return failure('bad-date');
  if (own(p,'confirmed') && typeof p.confirmed!=='boolean') return failure('bad-field');
  if (own(p,'start') && !time(p.start)) return failure('bad-time');
  const start=p.start??existing?.start,end=own(p,'end') ? p.end : existing?.end,confirmed=p.confirmed??existing?.confirmed??true;
  const bad=clockError(start,now,!confirmed) || (end!=null && (clockError(end,now,!confirmed) || (end<start && 'before-start')));
  if (bad) return failure(bad);
  const meal=pick(p,allowed.filter(k=>k!=='verified' && (k!=='id' || existing)));
  if ('verified' in p && typeof p.verified!=='boolean') return failure('bad-field');
  const id=a.saveMeal(meal,now);
  if (typeof p.verified==='boolean') a.setVerified({type:'meal',id},p.verified,start);
  return success({id});
});
export const pureQuickMeal = command((d,a,{at},now)=>{
  const t=at??now,bad=clockError(t,now);
  return bad ? failure(bad) : a.quickMeal(t);
});
export const pureConfirmMeal = command((d,a,{id,at},now)=>{
  const old=findById(d,'meals',id);
  if (!old) return failure('missing');
  const bad = clockError(at??old.start,now);
  if (bad) return failure(bad);
  a.confirmMeal(id,at); return success({id});
});
function incomePatch(p) {
  if (!fieldList(p,['income','orders']) || !Object.keys(p).length) return null;
  if (own(p,'income') && p.income!==null && !(Number.isFinite(p.income)&&p.income>=0)) return null;
  if (own(p,'orders') && p.orders!==null && !(Number.isSafeInteger(p.orders)&&p.orders>=0)) return null;
  return pick(p,['income','orders']);
}
export const pureSetSessionIncome = command((d,a,args)=>{
  const {id,verified,...p}=args, patch=incomePatch(p), s=findById(d,'sessions',id);
  if (!s || !patch || s.payMode!=='perOrder') return failure(!s?'missing':!patch?'bad-income':'not-per-order');
  if (verified!==undefined && typeof verified!=='boolean') return failure('bad-field');
  a.setSessionIncome(id,patch);
  if (verified!==undefined) for (const field of Object.keys(patch)) markFlag(s,'verified',field,verified);
  return success({id,...patch});
});
export const pureSetExpectedEnd = command((d,a,{id,at},now)=>
  at===null || time(at) ? a.setExpectedEnd(id,at,now) : failure('bad-time'));
export const pureSaveTrip = command((d,a,p,now)=>{
  if (!day(p.wd) || (p.wdTo!=null&&!day(p.wdTo))) return failure('bad-date');
  if (p.jobId!=null && !findById(d,'jobs',p.jobId)) return failure('missing-job');
  if (p.verified!==undefined && typeof p.verified!=='boolean') return failure('bad-field');
  if (p.pay!=null&&!incomePatch(p.pay)) return failure('bad-income');
  const trip=findTrip(d,p), orig=tripTimes(trip);
  if ((p.sessionId!=null && !trip.session) || (p.journeyId!=null && trip.journey?.id!==p.journeyId)) return failure('missing');
  if (trip.journey?.sessionId && !trip.session) return failure('needs-session-id');
  if (!fieldList(p.times,STEPS)||!Object.keys(p.times).length) return failure('bad-step');
  let times={...orig,...p.times};
  if (Object.values(p.times).some(t=>typeof t==='string')) {
    if (!Object.values(p.times).every(t=>t===null || (typeof t==='string'&&!!normTime(t)))) return failure('bad-time');
    const typed=Object.fromEntries(STEPS.map(k=>[k,own(p.times,k) ? (p.times[k]==null?'':normTime(p.times[k])) : orig[k]==null?'':fmtTime(orig[k])]));
    if (p.actualDate!=null && !day(p.actualDate)) return failure('bad-date');
    const first=STEPS.map(k=>orig[k]).find(t=>t!=null);
    const anchor=p.actualDate || (first!=null ? dateKey(first) : p.wd);
    times=resolveTripDetail(orig,typed,anchor,{rechain:p.actualDate!=null}).times;
    if (STEPS.some(k=>typed[k] && fmtTime(times[k])!==typed[k])) return failure('nonexistent-local-time');
  }
  if (Object.values(times).some(t=>t!=null && !time(t))) return failure('bad-time');
  return a.saveTrip({...p,times},now);
});
export const pureSetStepTime = command((d,a,{wd,step,at,extra={}},now)=>{
  if (!day(wd) || ![...steps,'sleepStart','sleepEnd','break'].includes(step)) return failure('bad-step');
  if (!time(at) || extra?.end!=null && !time(extra.end)) return failure('bad-time');
  if (!fieldList(extra,['sessionId','end','from','mode','origStart','verified','replace'])) return failure('bad-field');
  return a.setStepTime(wd,step,at,{...extra,now});
});
export const pureSetRefTime = command((d,a,{ref,at,extra={}},now)=>{
  const bad=validRef(d,ref);
  if (bad || !time(at)) return failure(bad || 'bad-time');
  if (!fieldList(extra,['origT','workday','mode','from','mainSleep','verified']) || (extra.workday!=null&&!day(extra.workday))) return failure('bad-field');
  if (ref.type==='shift') {
    const sh=findById(d,'shifts',ref.id), end=ref.field==='end' ? at : at+sh.end-sh.start, start=ref.field==='end' ? sh.start : at;
    if (!time(end)||end<=start) return failure('bad-time');
    if (d.shifts.some(other=>other.id!==sh.id && other.start<end && other.end>start)) return failure('overlap');
    Object.assign(sh,{start,end});return success({id:sh.id});
  }
  return a.setRefTime(ref,at,{...extra,now});
});
export const pureDeleteRef = command((d,a,{ref,at},now)=>{
  const bad=validRef(d,ref,true);
  if (bad) return failure(bad);
  if (ref.type==='session' && ref.field==='break' && !findById(d,'sessions',ref.id).breaks?.some(b=>b.start===at)) return failure('missing-break');
  return a.deleteRef(ref,at,now);
});

export const pureManageSchedule = command((d,a,p,now,uid)=>{
  switch(p.action) {
    case 'applyTemplate': {
      if (!findById(d,'templates',p.templateId)) return failure('missing-template');
      if (!Array.isArray(p.keys)||!p.keys.length||p.keys.length>62||!p.keys.every(day)) return failure('bad-date');
      return success({count:a.applyTemplate(p.templateId,p.keys)});
    }
    case 'copyLastWeek': {
      if (!day(p.week)) return failure('bad-date');
      const rows=copyWeek(d,p.week).filter(r=>!r.skip);
      for (const {jobId,start,end} of rows) d.shifts.push({id:uid('sh'),jobId,start,end});
      return success({count:rows.length});
    }
    case 'createShift': {
      if (!findById(d,'jobs',p.jobId)) return failure('missing-job');
      if (!time(p.start)||!time(p.end)||p.end<=p.start) return failure('bad-time');
      if (d.shifts.some(s=>s.start<p.end && s.end>p.start)) return failure('overlap');
      const id=uid('sh'); d.shifts.push({id,jobId:p.jobId,start:p.start,end:p.end});
      d.dayMarks=d.dayMarks.filter(m=>m.date!==dateKey(p.start));
      return success({id});
    }
    case 'deleteShift': {
      if (!findById(d,'shifts',p.id)) return failure('missing');
      a.deleteShift(p.id); return success({id:p.id});
    }
    case 'toggleDayOff': {
      if (!day(p.wd)) return failure('bad-date');
      return a.toggleDayOff(p.wd) ? success({wd:p.wd}) : failure('scheduled-shift');
    }
    default:return failure('unknown-action');
  }
});

// Auto events have a short validity window. A pending manual log is not an instruction
// to reinterpret yesterday's Wi-Fi/BT event using today's schedule. Preferences are checked by the API.
const autoKinds = ['wifi_leave_home','wifi_join_home','alarm_dismiss','sleep_focus_on','bt_car_connect','nfc_tap'];
export const pureApplyAutoEvent = command((d,a,{trigger,at,meta={}},now)=>{
  const skipped=(reason)=>success({status:'skipped',reason});
  if (!autoKinds.includes(trigger) || !record(meta)) return failure('unknown-trigger');
  const bad=clockError(at,now);
  if (bad) return failure(bad);
  if (now-at>15*MIN) return skipped('stale-event');
  if (RECORD_KEYS.some(k=>d[k].some(r=>time(r.autoEvents?.[trigger]) && Math.abs(at-r.autoEvents[trigger])<15*MIN)))
    return skipped('duplicate-within-15m');
  const action=({wifi_leave_home:'leave_home',wifi_join_home:'join_home',alarm_dismiss:'wake',sleep_focus_on:'start_sleep'})[trigger] ?? meta.action;
  if (!['leave_home','join_home','wake','start_sleep'].includes(action)) return skipped('unmapped-trigger');
  let target, field, outcome;
  if (action==='wake') {
    const open=latestOpenSleep(d);
    if (!open) return success({status:'needs_sleep_start',reason:'needs_sleep_start'});
    if (at-open.start<HOUR) return skipped('sleep-shorter-than-1h');
    outcome=a.quickWake({wake:at},now);
    target=open; field='end';
  } else if (action==='start_sleep') {
    if (latestOpenSleep(d) || activeSession(d) || d.sleeps.some(s=>s.start<=at && s.end>at)) return skipped('not-free-to-sleep');
    outcome=a.startSleep(at); target=latestOpenSleep(d); field='start';
  } else if (action==='leave_home') {
    const next=d.shifts.filter(s=>s.start>=at && s.start-at<=3*HOUR).sort((x,y)=>x.start-y.start)[0];
    if (!next) return skipped('no-scheduled-shift-within-3h');
    if (d.dayMarks.some(m=>m.kind==='off' && (m.date===dateKey(at)||m.date===dateKey(next.start)))) return skipped('day-off');
    const cycle=currentCycle(d,at);
    if (activeSession(d)||latestOpenSleep(d)||cycle.journey || d.sessions.some(s=>s.shiftId===next.id) ||
        d.journeys.some(j=>j.out!=null && j.out>=next.start-3*HOUR && j.out<=at)) return skipped('already-out-or-unavailable');
    outcome=a.recordStep('out',at); target=d.journeys.find(j=>j.out===at && !j.sessionId); field='out';
  } else {
    if (activeSession(d) || latestOpenSleep(d)) return skipped('still-working-or-asleep');
    const last=d.sessions.filter(s=>s.end!=null && s.end<=at && at-s.end<=4*HOUR).sort((x,y)=>y.end-x.end)[0];
    if (last) {
      const old=journeyOfSession(d,last);
      if (old?.home!=null) return skipped('already-home');
      outcome=a.setStepTime(workdayOfSession(last,d),'home',at,{sessionId:last.id,verified:false,now});
      target=d.journeys.find(j=>j.sessionId===last.id);
    } else {
      const j=currentCycle(d,at).journey;
      // Without a recent clock-out, require recorded return-leg evidence, not just an outbound commute.
      if (!j || j.home!=null || (j.ride2==null && j.leave==null)) return skipped('no-return-context');
      if (Math.max(j.ride2??0,j.leave??0)>at) return skipped('before-return');
      outcome=a.recordStep('home',at); target=j;
    }
    field='home';
  }
  if (outcome?.ok===false) return outcome;
  if (!target) return failure('target-missing');
  // Verification is per field in v2. Preserve e.g. an already verified sleep start when only the wake is automatic.
  markFlag(target,'verified',field,false);
  if (!target.verified || !Object.keys(target.verified).length) target.verified=false;
  target.source='auto';
  target.autoEvents={...(target.autoEvents||{}),[trigger]:at};
  return success({status:'recorded',trigger,at,id:target.id,field,verified:false,source:'auto',...(outcome?.wd ? {wd:outcome.wd,ms:outcome.ms} : {})});
});

function comparable(x) {
  if (!x) return 'null';
  // Sync normalizes the flags of stripped photos, including hasPhoto:false on tombstones.
  // Ignore only equivalent transport encodings. A genuine photo add/remove is still a conflicting edit.
  const y={...x};
  if (!y.photo) delete y.photo;
  if (y.hasPhoto===false) delete y.hasPhoto;
  return canonical(y);
}
// The entire change is rolled back or none of it. A matching millisecond alone is NOT proof of no manual edit.
export function pureUndoChange(rawData,changeRecord,now=Date.now()) {
  const current=normalize(rawData), pairs=changeRecord?.changed;
  const fail=(why,info={})=>emptyResult(current,failure(why,info),now);
  if (!record(pairs) || !time(changeRecord.stampedAt) || !time(now) || !Object.keys(pairs).length) return fail('invalid-change');
  const conflicts=[];
  for (const [k,rows] of Object.entries(pairs)) {
    if (!rkeys.has(k) || !Array.isArray(rows) || !rows.length) return fail('invalid-change');
    const seen=new Set();
    for (const row of rows) {
      if (!record(row) || typeof row.key!=='string' || seen.has(row.key) || !record(row.after) || keyOf(row.after)!==row.key ||
          !own(row,'before') || (row.before!==null && (!record(row.before)||keyOf(row.before)!==row.key))) return fail('invalid-change');
      seen.add(row.key);
      const observed=current[k].find(r=>keyOf(r)===row.key) || null;
      if (!observed || observed.updatedAt>changeRecord.stampedAt || comparable(observed)!==comparable(row.after)) {
        conflicts.push({collection:k,key:row.key});
      }
    }
  }
  if (conflicts.length) return {...fail('user-modified-since',{conflicts}),conflicts};
  return applyDomainMutation(current,d=>{
    for (const [k,rows] of Object.entries(pairs)) {
      const map=new Map(d[k].map(x=>[keyOf(x),x]));
      for (const {key,before} of rows) {
        if (!before || before.deletedAt) map.delete(key);
        else map.set(key,clone(before));
      }
      d[k]=[...map.values()];
    }
    return success({restored:Object.values(pairs).reduce((s,rows)=>s+rows.length,0)});
  },Math.max(now,changeRecord.stampedAt+1));
}

// Explicitly shape reads: immutable IDs for follow-up commands, never include photo bytes or the raw document.
/**
 * @param {any} raw Existing OnTime v1 JSON including tombstones.
 * @param {number} [now] Request time as Unix milliseconds.
 * @param {{cloudUpdatedAt?:number|null}} [options] Last server snapshot time (not current client time).
 */
export function buildAiContext(raw,now=Date.now(),{cloudUpdatedAt=null}={}) {
  const d=visible(normalize(raw)), workday=currentWorkday(d,now), today=dateKey(now), cycle=currentCycle(d,now);
  const open=latestOpenSleep(d), rest=activeRest(d);
  const asRef=(x)=>x?pick(x,['id','sessionId','start','end']):null;
  const timeline=[-2,-1,0].map(delta=>{
    const wd=addDays(workday,delta), items=workdayEvents(d,wd,now);
    return {wd,events:items.slice(-120),total:items.length,truncated:items.length>120};
  });
  const from=dayStart(today), to=dayStart(addDays(today,7));
  const upcoming=d.shifts.filter(x=>x.start>=from && x.start<to).sort((a,b)=>a.start-b.start);
  return {
    now,timezone:Intl.DateTimeFormat().resolvedOptions().timeZone,localDate:today,localTime:fmtTime(now),
    workday,cloudUpdatedAt,active:{status:statusOf(cycle,d,now),sleep:asRef(open),session:asRef(activeSession(d)),
      journey:cycle.journey?pick(cycle.journey,['id','sessionId','out','ride','arrive','leave','ride2','home']):null,rest:asRef(rest)},
    timeline,schedule:upcoming.slice(0,80).map(x=>pick(x,['id','jobId','start','end'])),scheduleTruncated:upcoming.length>80,
    reminders:reminders(d,now).slice(0,50),pending:pendingItems(d,now),
    jobs:d.jobs.slice(0,80).map(x=>pick(x,['id','name','payMode'])),jobsTruncated:d.jobs.length>80,
    templates:d.templates.slice(0,80).map(x=>pick(x,['id','name','jobId','start','end'])),templatesTruncated:d.templates.length>80
  };
}
