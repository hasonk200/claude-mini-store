import test from 'node:test';import assert from 'node:assert/strict';import {agy,codex,claudeExport,usageText}from'../providers/readers.mjs';import {checkTrackerUrl,collect}from'../lib.mjs';
const obs='2026-12-23T23:43:00-05:00',end='2026-12-24T00:13:00-05:00',ss=Date.parse(end)/1000;
const quotas={command:{data:{groups:[{name:'Claude and GPT models',buckets:[]},{name:'Gemini Models',buckets:[{window:'weekly',remaining_fraction:.8},{window:'5h',remaining_fraction:0,reset_time:end}]}]}}};
test('Antigravity: exact group; official fraction + ISO reset; zero is valid',()=>{const r=agy(quotas,obs);assert.deepEqual(r.weekly,{value:80,mode:'remaining'});assert.equal(r.short.value,0);assert.equal(r.resetAt,new Date(end).toISOString())});
test('Antigravity refuses undocumented/count-only or duplicate buckets',()=>{let x=structuredClone(quotas);x.command.data.groups[1].buckets[0].remaining_fraction=null;assert.throws(()=>agy(x,obs));x=structuredClone(quotas);x.command.data.groups.push(x.command.data.groups[1]);assert.throws(()=>agy(x,obs))});
test('Codex identifies window by minutes not order',()=>{const r=codex({rateLimits:{limitId:'codex',primary:{usedPercent:0,windowDurationMins:10080},secondary:{usedPercent:100,windowDurationMins:300,resetsAt:ss}}},obs);assert.equal(r.weekly.value,0);assert.equal(r.short.value,100)});
test('reject different or unidentifiable subscription',()=>{assert.throws(()=>codex({rateLimits:{limitId:'codex_other'}},obs));assert.throws(()=>codex({rateLimits:{limitId:'codex',planType:'business'}},obs))});
test('Claude statusline: use only subscription periods even with Duet dollars',()=>{const v={source:'claude-statusline',observedAt:obs,rate_limits:{five_hour:{used_percentage:20,resets_at:ss},seven_day:{used_percentage:97},spend_limit:{used_percentage:77}}};assert.equal(claudeExport(v,obs).weekly.value,97);assert.throws(()=>claudeExport(v,end))});
test('Claude display: scope Your plan, truncate additional charges',()=>{const r=usageText('claude','Your plan\nCurrent session\n2% used\nResets in 1h 2m\nWeekly limits\n97% used\nDuet\n$12.00 88%',obs);assert.equal(r.resetInMinutes,62);assert.equal(r.weekly.value,97)});
test('Gemini: identify 0% with explicit basis; keep clock for site timezone handling',()=>{const r=usageText('gemini','Usage limits\n5-hour limit\n0% used\nResets at 12:13 AM\nWeekly limit\n80% remaining',obs);assert.equal(r.resetClock,'00:13');assert.equal(r.short.value,0);assert.equal(r.weekly.mode,'remaining')});
test('ChatGPT UI: no weekly/short inversion',()=>{const r=usageText('gpt-plus','5-hour limit 93% remaining\nResets at 1:50 PM\nWeekly limit 80% remaining',obs);assert.equal(r.weekly.value,80);assert.equal(r.short.value,93);assert.equal(r.resetClock,'13:50')});
test('Antigravity GUI ignores other model pool',()=>{const r=usageText('antigravity','Gemini Models\nWeekly limit 92% remaining\n5-hour limit 90% remaining\nReset in 49m\nClaude and GPT models\nWeekly limit 15% remaining',obs);assert.equal(r.weekly.value,92)});
test('Muse: distinguish free plan from extra tokens and never invent 5h',()=>{const r=usageText('muse','免費方案\n已使用 7%\n額外代幣\n99% used',obs);assert.equal(r.weekly.value,7);assert.equal(r.short,null);assert.ok(!('resetAt'in r))});
for(const [name,id,msg] of [
 ['ambiguous %','gemini','Weekly limit 2% used 3% used\n5-hour limit 2% used\nResets in 5m'],
 ['missing basis','gpt-plus','Weekly limit 90%\n5-hour limit 90%\nResets in 5m'],
 ['unread weekly','gemini','Weekly limit —\n5-hour limit 0% used\nResets in 5m'],
 ['expired ISO','gemini','Weekly limit 2% used\n5-hour limit 0% used\nReset 2025-01-02T01:01:00Z'],
 ['paid Muse panel','muse','Power plan\n99% used'],
 ['bad percentage','gpt-plus','Weekly limit -3% remaining\n5-hour limit 2% used\nReset in 7m'],
 ['oversized region','muse','Free plan\n'+('a'.repeat(8193))]])test(name,()=>assert.throws(()=>usageText(id,msg,obs)));
test('tracker domain pinned, no similarly-named hosts or credentials',()=>{assert.doesNotThrow(()=>checkTrackerUrl('https://hasonk200.github.io/claude-mini-store/quota-tracker/?mode=agent'));for(const u of ['https://hasonk200.github.io.evil.com/claude-mini-store/quota-tracker/?mode=agent','https://user@hasonk200.github.io/claude-mini-store/quota-tracker/?mode=agent','https://hasonk200.github.io/other/?mode=agent','https://hasonk200.github.io/claude-mini-store/quota-tracker/'])assert.throws(()=>checkTrackerUrl(u))});
test('unavailable provider is individually pending, not fake zero',async()=>{const r=await collect(['muse','unknown'],{providers:{}},null);assert.deepEqual(r.records,[]);assert.deepEqual(r.pending,['muse','unknown'])});

test('reject a days countdown rather than parsing only its tail',()=>assert.throws(()=>usageText('gemini','Weekly usage limit 3% used\n5-hour usage limit 4% used\nResets in 1d 3h',obs)));
test('reject conflicting absolute time offsets, out of range or uncertain counters',()=>{for(const text of ['Weekly limit 103% used','Weekly limit 9% used 8% remaining','Weekly limit ?% used'])assert.throws(()=>usageText('gpt-plus',text+'\n5-hour limit 20% used\nResets at 15:50',obs))});
