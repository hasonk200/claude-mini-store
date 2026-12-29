import test from 'node:test';import assert from 'node:assert/strict';import {weeklyInstant,weeklyText} from '../providers/weekly-reset.mjs';import {codex} from '../providers/readers.mjs';
const t='2026-12-29T18:00:00Z';
test('explicit weekday / clock; preserve existing clock if only weekday known',()=>{
 assert.deepEqual(weeklyText(['Resets Tuesday at 9:10 PM'],t),{weeklyResetDay:2,weeklyResetClock:'21:10'});
 assert.deepEqual(weeklyText(['週日重置'],t),{weeklyResetDay:0});
 for(const v of [['Resets in 4 hours'],['Resets Tuesday','Resets Thursday'],['Reset Wednesday at 25:00'],['every week']])assert.deepEqual(weeklyText(v,t),{});
 for(const v of ['2026-12-29T17:59:00Z','2027-03-02T17:59:00Z',undefined,null])assert.deepEqual(weeklyInstant(v,t),{});
});
test('only the 10080-minute bucket can update the GPT weekly schedule',()=>{
 const raw={rateLimits:{limitId:'codex',planType:'plus',primary:{windowDurationMins:300,usedPercent:23,resetsAt:Date.parse(t)/1000+300},secondary:{windowDurationMins:10080,usedPercent:62}}};
 const a=codex(raw,t);assert.ok(a.resetAt);assert.equal(a.weeklyResetAt,undefined);
 raw.rateLimits.secondary.resetsAt=Date.parse(t)/1000+3*86400;
 const r=codex(raw,t);assert.equal(r.weeklyResetAt,'2027-01-01T18:00:00.000Z');assert.notEqual(r.weeklyResetAt,r.resetAt);
});
