const test=require('node:test'),a=require('node:assert/strict'),C=require('../agent-core.js');
const now=Date.parse('2026-12-25T23:00:00Z'),obs=new Date(now-30000).toISOString();
const pct=(value=0,mode='used')=>({value,mode});
const run={runId:'run-test',trackers:C.trackers(['gpt plus','Claude','Gemini','Antigravity','Muse','Test'].map((name,i)=>({id:'id'+i,name}))),receipts:{}};
const gpt={trackerId:'gpt-plus',observedAt:obs,weekly:pct(100,'remaining'),short:pct(),vendorFullReset:{confirmed:true,occurredAt:'2026-12-25T12:34:00-05:00'}};
const R=(x,clock=now)=>C.evaluate(x,run,clock);
test('holiday/zero is ordinary unless explicitly confirmed',()=>{const {vendorFullReset,...r}=gpt;const v=R(r);a.equal(v.status,'ready');a.ok(!('vendorFullResetAt'in v));});
test('event time is timezone-qualified and distinct from future short resets',()=>{const v=R(gpt);a.equal(v.vendorFullResetAt,'2026-12-25T17:34:00.000Z');a.equal(v.resetAt,null);a.notEqual(v.vendorFullResetAt,v.observedAt);});
for(const [why,bad] of Object.entries({noTime:{confirmed:true},noConfirmation:{occurredAt:obs},falseConfirmation:{confirmed:false,occurredAt:obs},unspecifiedZone:{confirmed:true,occurredAt:'2026-12-25T12:34'},extra:{...gpt.vendorFullReset,campaign:'xmas'},invalidDate:{...gpt.vendorFullReset,occurredAt:'2026-02-31T12:34:00Z'},afterCapture:{...gpt.vendorFullReset,occurredAt:new Date(now).toISOString()},previousWeek:{...gpt.vendorFullReset,occurredAt:new Date(now-8*86400000).toISOString()}})){
  test('reject invalid event: '+why,()=>a.throws(()=>R({...gpt,vendorFullReset:bad})));
}
test('expired snapshot and future observations fail; both GPT windows must agree',()=>{
  a.throws(()=>R(gpt,now+600001));a.throws(()=>R(gpt,now-60000));
  for(const bad of [{weekly:pct(1)},{weekly:pct(0.000000001)},{short:pct(99.999999999,'remaining')},{short:pct(1)},{short:null},{resetInMinutes:45}])a.throws(()=>R({...gpt,...bad}));
});
for(const name of ['claude','gemini','antigravity','muse']){
  test(name+' is independent; keep observed short reading + expiration (Muse: neither)',()=>{
    const row={...gpt,trackerId:name,short:name==='muse'?null:pct(7),...(name==='muse'?{}:{resetInMinutes:50})};
    const v=R(row);a.equal(v.shortUsed,name==='muse'?null:7);a.equal(v.resetAt!==null,name!=='muse');
    a.throws(()=>R({...row,weekly:pct(1)}));
  });
}
test('known provider only, not extensible tracker id',()=>a.throws(()=>R({...gpt,trackerId:'t-id5'})));
test('explicit reset participates in same canonical idempotency/conflict rules, even after aging',()=>{
  const receipt=C.record(gpt,run),done={...run,receipts:{'gpt-plus':receipt}};
  const {vendorFullReset,...plain}=gpt;
  a.equal(C.evaluate(gpt,done,now+9*86400000).status,'replay');
  a.equal(C.evaluate({...gpt,vendorFullReset:{confirmed:true,occurredAt:receipt.vendorFullResetAt}},done,now).status,'replay');
  a.equal(C.evaluate(plain,done,now).status,'conflict');
  a.equal(C.evaluate({...gpt,vendorFullReset:{confirmed:true,occurredAt:obs}},done,now).status,'conflict');
});
test('next weekly schedule uses local calendar date and minute, not 168-hour arithmetic across DST',()=>{
  const {spawnSync}=require('node:child_process');
  const r=spawnSync(process.execPath,['-e',`const C=require(${JSON.stringify(require.resolve('../agent-core.js'))});console.log(JSON.stringify(C.resetCycle('2026-03-04T12:34:23-05:00')))`],{env:{...process.env,TZ:'America/Toronto'},encoding:'utf8'});
  a.equal(r.status,0);a.deepEqual(JSON.parse(r.stdout),{day:3,clock:'12:34',next:Date.parse('2026-03-11T12:34:00-04:00')});
});
