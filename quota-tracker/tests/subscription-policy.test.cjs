const test=require('node:test'),a=require('node:assert/strict'),C=require('../agent-core.js');
const tracked=[{id:'aa',name:'Claude'},{id:'bb',name:'Gemini'}];
test('paused ordinary and Duet sources are omitted; either can resume in the current round',()=>{
 const run={runId:'r',trackers:C.trackers(tracked.slice(0,1)),inactiveAtStart:C.trackers(tracked.slice(1)),receipts:{},includeDuet:true};
 const stopped=C.catalog({trackers:tracked.map(t=>({...t,stopped:true})),duet:{stopped:true}});
 a.equal(C.allowed(null,'claude'),false);a.equal(C.allowed(stopped,'claude-duet'),false);
 a.deepEqual(C.status(C.effective(run,stopped)).pending,[]);a.equal(C.status(C.effective(run,stopped)).complete,true);
 a.deepEqual(C.status(C.effective(run,C.catalog({trackers:tracked,duet:{stopped:true}}))).pending,['claude','gemini']);
 a.deepEqual(C.status(C.effective(run,C.catalog({trackers:tracked,duet:{stopped:false}}))).pending,['claude','gemini','claude-duet']);
});
test('actual Toronto calendar follows both DST offsets and leaves unknown clocks alone',()=>{
 a.deepEqual(C.weeklySchedule({weeklyResetAt:'2026-03-09T01:30:00Z'}),{weekDay:0,weekTime:'21:30'});
 a.deepEqual(C.weeklySchedule({weeklyResetAt:'2026-11-02T01:30:00Z'}),{weekDay:0,weekTime:'20:30'});
 a.deepEqual(C.weeklySchedule({weeklyResetDay:0}),{weekDay:0});a.equal(C.weeklySchedule({resetAt:'2026-01-01T12:00Z'}),null);
});
