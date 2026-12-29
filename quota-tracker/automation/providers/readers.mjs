import {weeklyInstant,weeklyText} from './weekly-reset.mjs';
// Pure functions: do not navigate, change settings, or read credentials.
const bad = msg => { throw Error(msg) };
const one = (xs, name) => xs.length === 1 ? xs[0] : bad('missing_or_ambiguous_' + name);
const n = (x,max=100) => typeof x === 'number' && Number.isFinite(x) && x>=0 && x<=max ? x : bad('invalid_percentage');
const pct = (value,mode) => ({value:n(value),mode});
const rec = (id,weekly,short,observedAt,reset={}) => ({trackerId:id,weekly,short,observedAt,...reset});
function futureIso(s,obs) {
 if(typeof s!=='string'|| !/(Z|[+-]\d\d:\d\d)$/i.test(s) || !Number.isFinite(Date.parse(s)) || Date.parse(s)<=Date.parse(obs)) bad('stale_or_invalid_reset');
 return new Date(s).toISOString();
}
export function agy(raw,obs){
 const group=one((raw?.command?.data?.groups||[]).filter(g=>/^gemini models$/i.test(g.name)),'gemini_group');
 const bucket=k=>one((group.buckets||[]).filter(b=>b.window===k),'bucket_'+k);
 const a=bucket('weekly'),b=bucket('5h');
 return rec('antigravity',pct(+(n(a.remaining_fraction,1)*100).toFixed(6),'remaining'),pct(+(n(b.remaining_fraction,1)*100).toFixed(6),'remaining'),obs,{resetAt:futureIso(b.reset_time,obs),...weeklyInstant(a.reset_time,obs)});
}
export function codex(raw,obs){
 const b=raw?.rateLimitsByLimitId?.codex ?? raw?.rateLimits;
 if(!b||b.limitId!=='codex'||(b.planType && b.planType!=='plus')) bad('wrong_or_unconfirmed_quota_pool');
 const by=m=>one([b.primary,b.secondary].filter(x=>x?.windowDurationMins===m),'window_'+m);
 const w=by(10080),s=by(300);
 if(!Number.isSafeInteger(s.resetsAt)) bad('invalid_reset');
 return rec('gpt-plus',pct(w.usedPercent,'used'),pct(s.usedPercent,'used'),obs,{resetAt:futureIso(new Date(s.resetsAt*1000).toISOString(),obs),...weeklyInstant(w.resetsAt,obs)});
}
export function claudeExport(raw,now){
 if(raw?.source!=='claude-statusline' || !/(Z|[+-]\d\d:\d\d)$/.test(raw.observedAt||'') || !Number.isFinite(Date.parse(raw.observedAt)) || Date.parse(now)-Date.parse(raw.observedAt)>120000 || Date.parse(raw.observedAt)>Date.parse(now)) bad('stale_export');
 const {seven_day:w,five_hour:s}=raw.rate_limits||{};
 if(!Number.isSafeInteger(s?.resets_at)) bad('invalid_reset');
 return rec('claude',pct(w?.used_percentage,'used'),pct(s?.used_percentage,'used'),raw.observedAt,{resetAt:futureIso(new Date(s.resets_at*1000).toISOString(),now),...weeklyInstant(w?.resets_at,raw.observedAt)});
}
const groups={
 claude:/^(?:your plan|plan usage limits?|您的方案|你的方案|您的方案用量)$/i,
 antigravity:/^gemini models$/i,
 muse:/^(?:free plan|免費方案|免费方案)(?=\s|$|[:：])/i,
};
const sectionEnd=/^(?:Duet\b|additional tokens?\b|extra usage\b|usage credits?\b|AI credits?\b|model credits?\b|Claude and GPT models\b|Only Fable\b|Fable only\b|額外代幣|額外用量|額外額度|其他用量|額外用量|额外用量)/i;
const wk=/^(?:weekly(?: usage limits?| limits?| usage)?|week(?:ly)? limit remaining|7[- ]day(?: limit)?|每週(?:用量|限制|限額)?|每周(?:用量|限制|限额)?|一週(?:用量|限制)?)(?=$|[\s:：|（(])/i;
const sh=/^(?:5[- ]?(?:hour|h)(?: usage limits?| limits?| usage)?|five[- ]hour(?: limit)?|current session|short[- ]term(?: limit| usage)?|目前工作階段|當前工作階段|目前時段|目前使用階段|短期(?:限制|用量)?|5\s*(?:小時|小时)(?:限制|用量)?)(?=$|[\s:：|（(])/i;
const used=/(?:\bused\b|\bconsumed\b|已用|已使用|已消耗)/i, remain=/(?:\bremaining\b|\bleft\b|剩餘|剩余|剩低)/i;
function pickPercent(lines, basis){
 const s=lines.join(' ');
 const hits=[...s.matchAll(/(?<![\d.+-])(\d{1,3}(?:\.\d+)?)\s*[%％]/g)];
 if(hits.length!==1) bad('ambiguous_or_missing_percentage');
 const u=used.test(s),r=remain.test(s);
 if(u&&r)bad('conflicting_units');
 const mode=u?'used':r?'remaining':basis;
 if(!mode)bad('missing_unit');
 return pct(Number(hits[0][1]),mode);
}
function resetOf(lines,obs){
 const rs=lines.filter(x=>/(?:reset|refresh|重設|重置|刷新)/i.test(x));
 const reset=one(rs,'reset_line');
 const iso=reset.match(/\b\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d{1,3})?)?(?:Z|[+-]\d\d:\d\d)\b/);
 if(iso)return {resetAt:futureIso(iso[0],obs)};
 const time=reset.match(/(?:\b(?:at|resets?)\s*[:：]?\s*|(?:重設|重置|刷新)(?:時間)?\s*[:：]?\s*)(\d{1,2}):([0-5]\d)\s*(am|pm)?\s*$/i);
 if(time){
  let h=Number(time[1]);const ap=time[3]?.toLowerCase();
  if(h>23||ap&&(h<1||h>12))bad('invalid_clock');
  if(ap)h=h%12+(ap==='pm'?12:0);
  return {resetClock:String(h).padStart(2,'0')+':'+time[2],timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone};
 }
 const dur=reset.match(/^(?:(?:resets?|refresh(?:es)?)\s+(?:in\s+)?|(?:距離重設|重設倒數|重置倒數|還有|還剩|剩餘)\s*[:：]?\s*)(?:(\d{1,2})\s*(?:h(?:ours?)?|小時|小时)\s*)?(?:(\d{1,3})\s*(?:m(?:in(?:ute)?s?)?|分鐘|分钟)\s*)?(?:後(?:重設|重置)|后重置)?$/i);
 if(dur&&(dur[1]||dur[2])){
  const v=Number(dur[1]||0)*60+Number(dur[2]||0);
  if(v<1||v>300||(dur[1]&&Number(dur[2]||0)>=60))bad('invalid_reset_countdown');return {resetInMinutes:v};
 }
 bad('unrecognized_reset');
}
export function usageText(id,text,obs){
 if(typeof text!=='string'||text.length>8192)bad('invalid_usage_region');
 let lines=text.split(/[\r\n]+/).map(x=>x.trim()).filter(Boolean);
 const marker=groups[id]; if(marker){
  const ix=one(lines.map((v,i)=>marker.test(v)?i:-1).filter(i=>i>=0),'scope');
  lines=lines.slice(ix);
 }
 const end=lines.findIndex(l=>sectionEnd.test(l)); if(end>=0) lines=lines.slice(0,end);
 if(id==='muse')return rec(id,pickPercent(lines,'used'),null,obs);
 if(!['gpt-plus','claude','gemini','antigravity'].includes(id))bad('unknown_provider');
 const positions=lines.map((v,i)=>wk.test(v)?{i,k:'w'}:sh.test(v)?{i,k:'s'}:null).filter(Boolean);
 const group=k=>{const p=one(positions.filter(p=>p.k===k),'period_'+k);return lines.slice(p.i,positions.find(q=>q.i>p.i)?.i ?? lines.length)};
 const sw=group('s');
 return rec(id,pickPercent(group('w'),id==='claude'?'used':null),pickPercent(sw,id==='claude'?'used':null),obs,{...resetOf(sw,obs),...weeklyText(group('w'),obs)});
}
