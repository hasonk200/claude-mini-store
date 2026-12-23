import './_tz.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { emptyData, visible, mergeRecords } from '../js/records.js';
import * as c from '../js/domain-core.js';
import * as ui from '../js/actions.js';
import * as store from '../js/store.js';
import { HOUR, MIN, at, dateKey } from '../js/time.js';
import { currentWorkday, isVerified, periodStats, workdayEvents } from '../js/logic.js';

const t=(day,hh)=>at(day,hh), D='2026-10-20', next='2026-10-21', now=t(D,'12:00');
const job={id:'j',name:'外送',payMode:'perOrder',rate:null,color:'deliv'};
const fixture=(parts={})=>({...emptyData(),jobs:[structuredClone(job)],...structuredClone(parts)});
const auto=(raw,trigger,at,meta={})=>c.pureApplyAutoEvent(raw,{trigger,at,meta},at);
test('server import creates no browser singleton, timers, channel or indexedDB connection',()=>{
  const href=new URL('../js/domain-core.js',import.meta.url).href;
  execFileSync(process.execPath,['--input-type=module','-e',
    `globalThis.BroadcastChannel=class {constructor(){throw Error('browser channel')}};globalThis.setTimeout=()=>{throw Error('timer')};Object.defineProperty(globalThis,'indexedDB',{get(){throw Error('indexedDB')}});await import(${JSON.stringify(href)})`],{timeout:3000});
});
test('pure action leaves raw untouched, preserves tombstones, and generates stable transaction-local keys',()=>{
  const raw=fixture({rests:[{id:'old',deletedAt:now-1,updatedAt:now-1}]});
  const clone=structuredClone(raw), a=c.pureQuickMeal(raw,{at:now},now), b=c.pureQuickMeal(raw,{at:now},now);
  assert.deepEqual(a,b);
  assert.deepEqual(raw,clone); assert.equal(a.result.id,a.changed.meals[0].key); assert.equal(a.changed.meals[0].before,null);
  assert.deepEqual(a.touchedKeys,[{collection:'meals',key:a.result.id}]); assert.deepEqual(a.raw.rests,raw.rests);
  const dup=c.pureQuickMeal(a.raw,{at:now+1000},now+1000);
  assert.equal(dup.reason,'dup'); assert.deepEqual(dup.changed,{});
  assert.notEqual(c.pureQuickMeal(a.raw,{at:now-3*MIN},now).result.id,a.result.id);
});
test('browser quick-wake and request-only quick-wake agree on manual workday, elapsed time, and the edited row',()=>{
  const d=fixture({sleeps:[{id:'s',start:t(D,'23:40'),end:null,workdayManual:true,workdayDate:D,updatedAt:100}]});
  const wake=t(next,'07:20');
  store.replaceAll(d,{tombstone:false}); const uiResult=ui.quickWake({wake},wake);
  const out=c.pureQuickWake(d,{wake},wake);
  assert.deepEqual(out.result,uiResult); assert.equal(out.result.ms,460*MIN);assert.deepEqual(out.result.wd,D);
  assert.deepEqual({...out.raw.sleeps[0],updatedAt:0},{...store.getRaw().sleeps[0],updatedAt:0});
  assert.equal(c.pureQuickWake(fixture(),{wake},wake).reason,'needs_sleep_start');
});
test('DST, fall-back repeated hour and two consecutive overnight jobs follow native PWA rules',()=>{
  let data=fixture();
  const windows=[
    ['2026-10-31','2026-11-01'],['2026-11-01','2026-11-02']
  ];
  for (const [wd,last] of windows) {
    const start=t(wd,'22:00'),end=t(last,'07:00'), r=c.pureSaveTrip(data,{wd,jobId:'j',times:{clockIn:'22:00',clockOut:'07:00'}},end);
    assert.equal(r.ok,true);data=r.raw;
    assert.equal(data.sessions.at(-1).end,end);assert.equal(data.sessions.at(-1).start,start);
    assert.equal(c.buildAiContext(data,end).workday,currentWorkday(visible(data),end));
  }
  assert.equal(periodStats(visible(data),'2026-10-31','2026-11-03',t('2026-11-03','09:00')).workMs,19*HOUR);
  const s=c.pureSaveSleepPair(fixture(),{start:t('2026-03-07','23:00'),end:t('2026-03-08','07:00')},t('2026-03-08','07:00'));
  assert.equal(s.result.ms,7*HOUR);
  assert.equal(c.pureSaveTrip(fixture(),{wd:'2026-03-08',times:{clockIn:'02:30',clockOut:'06:00'}},now).reason,'nonexistent-local-time');
});
test('trip backfill rejects clashes/future/bad references and partial edits preserve omitted steps',()=>{
  const d=fixture(), ts={out:t(D,'06:00'),clockIn:t(D,'07:00'),clockOut:t(D,'09:00'),home:t(D,'09:30')};
  const a=c.pureSaveTrip(d,{wd:D,times:ts},now);
  assert.equal(a.ok,true);assert.equal(c.pureSaveTrip(a.raw,{wd:D,times:{clockIn:t(D,'08:00'),clockOut:t(D,'10:00')}},now).reason,'overlap');
  assert.equal(c.pureSaveTrip(d,{wd:D,times:{clockIn:now+MIN}},now).reason,'future');
  assert.equal(c.pureSaveTrip(d,{wd:D,journeyId:'absent',times:ts},now).reason,'missing');
  const edit=c.pureSaveTrip(a.raw,{wd:D,sessionId:a.result.sessionId,times:{home:t(D,'10:00')}},now);
  assert.equal(edit.raw.sessions[0].start,ts.clockIn);assert.equal(edit.raw.journeys[0].out,ts.out);
  const inc=c.pureSetSessionIncome(edit.raw,{id:a.result.sessionId,income:24.50,orders:2},now);
  assert.equal(c.pureSetSessionIncome(inc.raw,{id:a.result.sessionId,orders:2,verified:true},now).raw.sessions[0].verified.orders,true);
  assert.equal(inc.raw.sessions[0].income,24.50); assert.equal(inc.raw.sessions[0].orders,2);
  assert.equal(c.pureSetSessionIncome(inc.raw,{id:a.result.sessionId,end:now},now).reason,'bad-income');
});
test('deployed snapshots can represent photo presence differently; deletion reports the ID and undo restores the data',()=>{
  const d=fixture({meals:[{id:'m',start:now-5*MIN,hasPhoto:true,photo:null,confirmed:true,updatedAt:now-1}]});
  const r=c.pureDeleteRef(d,{ref:{type:'meal',id:'m'}},now);
  assert.equal(c.pureSaveMeal(d,{id:'m',start:null},now).reason,'bad-time');
  assert.deepEqual(r.photosToDelete,['m']); assert.equal(r.raw.meals[0].deletedAt,now);
  const cloud=structuredClone(r.raw);cloud.meals[0].hasPhoto=false;
  const undo=c.pureUndoChange(cloud,r,now-1);
  assert.equal(undo.ok,true);assert.equal(undo.raw.meals[0].hasPhoto,true);assert.equal(undo.raw.meals[0].updatedAt,now+1);
  const denied=c.pureSetRefTime(d,{ref:{type:'meal',id:'m',field:'id'},at:now},now);
  assert.equal(denied.reason,'bad-field');assert.deepEqual(denied.raw.meals,d.meals);
});
test('undo refuses manual edits including same-timestamp content changes and preserves concurrent unrelated rows',()=>{
  const base=fixture();const ai=c.pureSaveMeal(base,{start:now,name:'午餐'},now);
  const edited=structuredClone(ai.raw); edited.meals[0].name='手動名';
  const denied=c.pureUndoChange(edited,ai,now+MIN);assert.equal(denied.reason,'user-modified-since');
  assert.deepEqual(denied.conflicts,[{collection:'meals',key:ai.result.id}]);assert.equal(denied.raw.meals[0].name,'手動名');
  const offline=fixture({rests:[{id:'local',start:now-3000,end:now,updatedAt:now+5}]});
  const merged=mergeRecords(ai.raw,offline).out;
  const u=c.pureUndoChange(merged,ai,now+MIN);
  assert.equal(u.raw.rests[0].id,'local');assert.equal(visible(u.raw).meals.length,0);
});
test('applying or undoing an invalid multirow action never commits a partial draft',()=>{
  const d=fixture();
  const r=c.applyDomainMutation(d,x=>{x.meals.push({id:'m',start:now});return {ok:false,reason:'stop'}},now);
  assert.equal(r.ok,false);assert.equal(r.raw.meals.length,0);
  const batch=c.pureSaveSleepBatch(d,{items:[{start:now-5*HOUR,end:now-HOUR},{start:now-2*HOUR,end:now}]},now);
  assert.equal(batch.reason,'overlap');assert.equal(batch.raw.sleeps.length,0);
  const good=c.pureSaveSleepBatch(d,{items:[{start:now-5*HOUR,end:now-3*HOUR},{start:now-2*HOUR,end:now}]},now);
  assert.equal(good.result.count,2);
  good.raw.sleeps[1].note='手改';
  const refused=c.pureUndoChange(good.raw,good,now+MIN);
  assert.equal(refused.reason,'user-modified-since');assert.equal(visible(refused.raw).sleeps.length,2);
});
test('wifi departure needs schedule within 3h and no day off; guards deduplicate and mark source+field',()=>{
  const shift={id:'sh',jobId:'j',start:now+2*HOUR,end:now+6*HOUR};
  const off=auto(fixture({shifts:[shift],dayMarks:[{date:D,kind:'off'}]}),'wifi_leave_home',now);
  assert.equal(off.result.reason,'day-off');assert.deepEqual(off.changed,{});
  assert.equal(auto(fixture(),'wifi_leave_home',now).result.status,'skipped');
  const go=auto(fixture({shifts:[shift]}),'wifi_leave_home',now);
  assert.equal(go.result.status,'recorded');assert.equal(go.raw.journeys[0].source,'auto');assert.equal(go.raw.journeys[0].verified,false);
  const repeat=auto(go.raw,'wifi_leave_home',now+2*MIN);assert.equal(repeat.result.reason,'duplicate-within-15m');assert.deepEqual(repeat.changed,{});
  assert.equal(c.pureApplyAutoEvent(fixture(),{trigger:'nfc_tap',at:now},now+HOUR).result.reason,'stale-event');
  assert.equal(auto(fixture(),'nfc_tap',now).result.reason,'unmapped-trigger');
});
test('home attaches to the specific most recent closed session (even if another same-day job is present)',()=>{
  const sess=(id,end)=>({id,start:end-HOUR,end,breaks:[],jobId:'j'});
  const d=fixture({sessions:[sess('first',now-9*HOUR),sess('last',now-2*HOUR)]});
  const h=auto(d,'wifi_join_home',now);
  assert.equal(h.result.status,'recorded');assert.equal(h.raw.journeys[0].sessionId,'last');assert.equal(h.raw.journeys[0].home,now);
  assert.equal(auto(h.raw,'wifi_join_home',now+MIN).result.reason,'duplicate-within-15m');
  assert.equal(auto(fixture({sessions:[sess('old',now-5*HOUR)]}),'wifi_join_home',now).result.status,'skipped');
  assert.equal(auto(fixture({journeys:[{id:'out',out:now-HOUR}]}),'wifi_join_home',now).result.status,'skipped');
});
test('alarm only closes actual ≥1h sleep; pending answers never invent a sleep and do not erase verification on other fields',()=>{
  assert.equal(auto(fixture(),'alarm_dismiss',now).result.status,'needs_sleep_start');
  const short=auto(fixture({sleeps:[{id:'s',start:now-30*MIN,end:null}]}),'alarm_dismiss',now);
  assert.equal(short.result.status,'skipped');assert.equal(short.raw.sleeps[0].end,null);
  const d=fixture({sleeps:[{id:'s',start:now-2*HOUR,end:null,verified:{start:true}}]});
  const done=auto(d,'alarm_dismiss',now);
  assert.equal(done.result.status,'recorded');assert.equal(isVerified(done.raw.sleeps[0],'start'),true);assert.equal(isVerified(done.raw.sleeps[0],'end'),false);
});
test('a session end older than 24 hours is not silently reopened',()=>{
  const d=fixture({sessions:[{id:'s',start:now-35*HOUR,end:now-25*HOUR,breaks:[],jobId:'j'}]});
  const r=c.pureDeleteRef(d,{ref:{type:'session',id:'s',field:'end'}},now);
  assert.equal(r.reason,'too-old');assert.deepEqual(r.raw.sessions,d.sessions);
});
test('schedule operations distinguish planned shifts from attendance and preserve skips while copying',()=>{
  let d=fixture({templates:[{id:'tpl',jobId:'j',name:'Night',start:'21:00',end:'06:00'}]});
  d=c.pureManageSchedule(d,{action:'applyTemplate',templateId:'tpl',keys:['2026-10-12','2026-10-13']},now).raw;
  assert.equal(d.shifts[0].end,t('2026-10-13','06:00'));
  d=c.pureManageSchedule(d,{action:'toggleDayOff',wd:'2026-10-20'},now).raw;
  const r=c.pureManageSchedule(d,{action:'copyLastWeek',week:'2026-10-19'},now);
  assert.equal(r.result.count,1);assert.equal(visible(r.raw).sessions.length,0);
  const sh=c.pureManageSchedule(r.raw,{action:'createShift',jobId:'j',start:t('2026-10-21','15:00'),end:t('2026-10-21','18:00')},now);
  assert.ok(sh.result.id);assert.equal(sh.raw.sessions.length,0);
  assert.equal(c.pureManageSchedule(sh.raw,{action:'deleteShift',id:sh.result.id},now).ok,true);
});
test('context uses PWA timelines, 7 civil days, carries sync freshness and never leaks binary meal photos',()=>{
  const base=fixture({meals:[{id:'m',start:now-2*MIN,name:'麵',photo:'data:image/foo;private-photo-bytes',confirmed:true}]});
  const r=c.buildAiContext(base,now,{cloudUpdatedAt:now-MIN});
  assert.equal(r.cloudUpdatedAt,now-MIN);assert.equal(r.timeline.length,3);assert.equal(r.timezone,'America/Toronto');
  assert.deepEqual(r.timeline.at(-1).events,workdayEvents(base,r.workday,now));
  assert.ok(!JSON.stringify(r).includes('private-photo-bytes'));assert.equal(dateKey(now),r.localDate);
});

test('Muse honours overlapping sleep-plan refusal without creating a false success receipt',()=>{
  const first=c.pureAddSleepPlan(fixture(),{start:now+HOUR,end:now+3*HOUR},now);
  assert.ok(first.ok);assert.equal(first.result.id,first.raw.sleeps[0].id);
  const again=c.pureAddSleepPlan(first.raw,{start:now+2*HOUR,end:now+4*HOUR},now);
  assert.equal(again.ok,false);assert.equal(again.reason,'overlap');
  assert.deepEqual(again.changed,{});assert.deepEqual(again.raw.sleeps,first.raw.sleeps);
});
test('Muse starts a second journey after a completed night shift; it cannot overwrite the old commute or double clock in',()=>{
  const end=now-HOUR, first={id:'first',jobId:'j',start:end-9*HOUR,end,breaks:[]};
  const journey={id:'go1',sessionId:'first',out:first.start-HOUR};
  const go=c.pureRecordStep(fixture({sessions:[first],journeys:[journey]}),{step:'out',at:now},now);
  assert.ok(go.ok);assert.equal(go.raw.journeys.length,2);assert.deepEqual(go.raw.journeys[0],journey);
  const next=c.pureRecordStep(go.raw,{step:'clockIn',at:now+MIN},now+MIN);
  assert.ok(next.ok);assert.equal(next.raw.sessions.length,2);assert.equal(next.raw.journeys[1].sessionId,next.raw.sessions[1].id);
  const duplicate=c.pureRecordStep(next.raw,{step:'clockIn',at:now+2*MIN},now+2*MIN);
  assert.equal(duplicate.ok,false);assert.deepEqual(duplicate.changed,{});
});
test('Muse moves an overnight break with the complete trip and keeps paid hours intact',()=>{
  const first=at('2026-10-18','21:00'), last=at('2026-10-19','07:00');
  const d=fixture({sessions:[{id:'n',jobId:'j',start:first,end:last,breaks:[{start:first+4*HOUR,end:first+4.5*HOUR}]}]});
  const r=c.pureSaveTrip(d,{wd:'2026-10-18',sessionId:'n',times:{clockIn:at('2026-10-19','21:00'),clockOut:at('2026-10-20','07:00')}},now);
  assert.ok(r.ok);const s=r.raw.sessions[0];
  assert.deepEqual(s.breaks,[{start:at('2026-10-20','01:00'),end:at('2026-10-20','01:30')}]);
  assert.equal((s.end-s.start)-(s.breaks[0].end-s.breaks[0].start),9.5*HOUR);
});
test('Muse reports how many template shifts were actually inserted and refuses to mark a working day off',()=>{
  const tpl={id:'tpl',jobId:'j',start:'09:00',end:'17:00'};
  const d=fixture({templates:[tpl],dayMarks:[{date:D,kind:'off'}]});
  const r=c.pureManageSchedule(d,{action:'applyTemplate',templateId:'tpl',keys:[D,next,next]},now);
  assert.ok(r.ok);assert.equal(r.result.count,1);assert.equal(r.raw.shifts.length,1);
  const off=c.pureManageSchedule(r.raw,{action:'toggleDayOff',wd:next},now);
  assert.equal(off.ok,false);assert.equal(off.reason,'scheduled-shift');assert.deepEqual(off.changed,{});
});
