const test=require('node:test'),assert=require('node:assert/strict'),C=require('../agent-core.js');
const now=Date.parse('2026-12-25T23:00:00Z'),r={trackerId:'claude-duet',observedAt:new Date(now-1000).toISOString(),
  duet:{weeklyUsedUsd:85.36,dayUsedUsd:8.57,weekLimitUsd:500,dayLimitUsd:75}};
const run={runId:'trial-1',trackers:C.trackers(['Claude','gpt plus','Gemini','Antigravity','Muse'].map((name,i)=>({id:'r'+i,name}))),receipts:{}};
const ev=x=>C.evaluate(x,run,now);
test('separate USD, not percentages, literal dollar values and one source key',()=>{
  const z=ev(r);assert.equal(z.weeklyUsedUsd,85.36);assert.equal(z.dayUsedUsd,8.57);assert.equal(z.sourceId,'@duet');assert.equal(z.currency,'USD');assert.equal(z.recordId,'qa2:trial-1:claude-duet');assert.ok(!('weeklyUsed'in z));});
test('weekly-only or daily-only USD preserved; over cap permitted when observed',()=>{
  assert.equal(ev({...r,duet:{weeklyUsedUsd:501}}).dayUsedUsd,null);
  assert.equal(ev({...r,duet:{dayUsedUsd:0}}).weeklyUsedUsd,null);
  assert.equal(ev({...r,duet:{dayUsedUsd:0}}).dayUsedUsd,0);});
test('reject guessed date, invalid caps, percentage fields and no readings',()=>{
  for(const d of [{},{weeklyUsedUsd:null},{weeklyUsedUsd:1.001},{dayUsedUsd:-1},{dayUsedUsd:'0'},{dayUsedUsd:8,dayLimitUsd:0},{dayUsedUsd:8,dayResetAt:'2026-12-26T00:00'},{dayUsedUsd:8,dayResetAt:'2026-12-29T00:00Z'},{weeklyUsedUsd:5,dayResetAt:'2026-12-26T00:00Z'},{weekly:{value:10,mode:'used'}}])
    assert.throws(()=>ev({...r,duet:d}));
  for(const a of [{weekly:{value:0,mode:'used'}},{vendorFullReset:{confirmed:true,occurredAt:r.observedAt}}])assert.throws(()=>ev({...r,...a}));
  assert.throws(()=>C.evaluate(r,run,now+600001));
});
test('old rounds count five; enabled rounds count six, Duet independently locks',()=>{
  const row=C.record(r,run),ordinary=Object.fromEntries(run.trackers.map(t=>[t.trackerId,{trackerId:t.trackerId}]));
  const a={...run,receipts:ordinary},b={...a,includeDuet:true};
  assert.equal(C.status(a).total,5);assert.equal(C.status(a).complete,true);
  assert.equal(C.status(b).total,6);assert.equal(C.status(b).complete,false);assert.deepEqual(C.status(b).pending,['claude-duet']);
  const c={...b,receipts:{...ordinary,'claude-duet':row}};
  assert.equal(C.status(c).completed,6);assert.equal(C.status(c).complete,true);
  assert.equal(C.status(c).duetReceipt,row);assert.equal(C.status({...c,includeDuet:false}).completed,5);
});
test('same-run exact dollar payload replays; altered dollars/caps or date conflict',()=>{
  const done={...run,receipts:{'claude-duet':C.record(r,run)}};
  assert.equal(C.evaluate(r,done,now+86400000).status,'replay');
  assert.equal(C.evaluate({...r,duet:{...r.duet,dayUsedUsd:8}},done,now).status,'conflict');
  assert.equal(C.evaluate({...r,duet:{...r.duet,weekLimitUsd:501}},done,now).status,'conflict');
});
