const test = require('node:test');
const assert = require('node:assert/strict');
const {weekStart, weekDayAt, dayIndex, resetCycle, weeklySchedule} = require('../agent-core.js');

for (const zone of ['America/Toronto','Asia/Hong_Kong','America/Vancouver','UTC']) {
  test('same cycle on a device in '+zone, () => {
    const prior=process.env.TZ;
    try {
      process.env.TZ=zone;
      const t={weekDay:3,weekTime:'23:00'};
      const instant=Date.parse('2026-12-31T04:00Z');
      const prev=weekStart(t,instant-1);
      assert.equal(prev,Date.parse('2026-12-24T04:00Z'));
      assert.equal(weekDayAt(t,prev,7),instant);
      assert.equal(weekStart(t,instant),instant);
      assert.equal(weekDayAt(t,instant,-7),prev);
      assert.equal(dayIndex(t,prev,instant-1),6);
      assert.equal(dayIndex(t,instant,instant),0);
      assert.deepEqual(weeklySchedule({weeklyResetAt:new Date(instant).toISOString()}),t);
      assert.deepEqual(resetCycle(instant+42000),{day:3,clock:'23:00',next:Date.parse('2027-01-07T04:00Z')});
    } finally {
      if (prior===undefined) delete process.env.TZ;
      else process.env.TZ=prior;
    }
  });
}
for (const [date,hours] of [['2026-03-07T17:00Z',167],['2026-10-31T16:00Z',169]]) {
  test('the week starting '+date+' lasts '+hours+' hours', () => {
    const t={weekDay:6,weekTime:'12:00'};
    const start=Date.parse(date);
    const next=start+hours*3600000;
    assert.equal(weekDayAt(t,start,7),next);
    assert.equal(weekStart(t,next-1),start);
    assert.equal(weekStart(t,next),next);
    for(let i=1;i<=6;i++){
      const boundary=weekDayAt(t,start,i);
      assert.equal(dayIndex(t,start,boundary-1),i-1);
      assert.equal(dayIndex(t,start,boundary),i);
    }
  });
}
test('02:30 spring gap shifts just once, 01:30 fall repeat starts once',()=>{
  const t={weekDay:0,weekTime:'02:30'};
  const gap=Date.parse('2026-03-08T07:30Z');
  assert.equal(weekStart(t,gap-1), Date.parse('2026-03-01T07:30Z'));
  assert.equal(weekStart(t,gap),gap);
  assert.equal(weekDayAt(t,gap,7), Date.parse('2026-03-15T06:30Z'));
  const early=Date.parse('2026-11-01T05:30Z');
  for (const at of [early,early+1800000,early+3600000])
    assert.equal(weekStart({...t,weekTime:'01:30'},at),early);
});
