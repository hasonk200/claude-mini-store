/* Quota Agent v1 wire format. No network, credentials, storage or DOM here. */
(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.QuotaCore = api;
})(globalThis, () => {
  'use strict';
  const fail = m => { throw new Error(m); };
  const own = (o,k) => Object.prototype.hasOwnProperty.call(o,k);
  function keys(o, allowed) {
    if (!o || typeof o !== 'object' || Array.isArray(o)) fail('需要 JSON 物件');
    for (const k of Object.keys(o)) if (!allowed.includes(k)) fail('未知欄位：'+k);
  }
  const safeId = s => typeof s === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,95}$/.test(s);
  const alias = name => {
    const v = String(name).trim().toLowerCase().replace(/[\s_-]+/g,'');
    return {gptplus:'gpt-plus',chatgptplus:'gpt-plus',chatgpt:'gpt-plus',claude:'claude',gemini:'gemini',antigravity:'antigravity',muse:'muse'}[v];
  };
  function trackers(list) {
    if (!Array.isArray(list)) return [];
    const active = list.filter(t => t && !t.stopped);
    const out = active.map(t=> {
      if (!safeId(t.id)) fail('追蹤項目 ID 無效：'+t.name);
      const provider = alias(t.name);
      return {trackerId: typeof provider==='string' ? provider:'t-'+t.id, sourceId:t.id, name:String(t.name),hasShort:provider!=='muse'};
    });
    if (new Set(out.map(t=>t.trackerId)).size!==out.length) fail('追蹤名稱有歧義，請先喺人工模式改名');
    if (out.length>100) fail('每輪最多 100 個追蹤項目');
    return out;
  }
  function percent(x,field) {
    if (x===null) fail(field+' 係 null；需要實際讀數');
    keys(x,['value','mode']);
    if (!['used','remaining'].includes(x.mode) || typeof x.value!=='number' || !Number.isFinite(x.value) || x.value<0 || x.value>100) fail(field+' 需要 0–100 同 used/remaining');
    return Number((x.mode==='remaining'?100-x.value:x.value).toFixed(8));
  }
  function isoTime(s) {
    if(typeof s!=='string') fail('時間需連日期及時區');
    const m=/^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)(?::(\d\d)(?:\.(\d{1,3}))?)?(Z|[+-]\d\d:\d\d)$/.exec(s);
    if(!m) fail('時間需用 ISO 日期及 Z 或 UTC offset');
    const [y,mo,d,h,mi,se]=m.slice(1,7).map(x=>Number(x||0));
    if(y<1970||mo<1||mo>12||d<1||d>new Date(Date.UTC(y,mo,0)).getUTCDate()||h>23||mi>59||se>59) fail('無效日期／時間');
    const zone=m[8]; if (zone!=='Z' && (+zone.slice(1,3)>14 || +zone.slice(-2)>59 || (+zone.slice(1,3)===14 && +zone.slice(-2)!==0))) fail('無效 UTC offset');
    const t=Date.parse(s);if(!Number.isFinite(t))fail('無效時間');return t;
  }
  function offsetOf(s) {
    const z=s.match(/(Z|([+-])(\d\d):(\d\d))$/);
    return z[1]==='Z'?0:((+z[3])*60+(+z[4]))*(z[2]==='-'?-1:1);
  }
  function nextClock(r,t) {
    if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(r.resetClock))fail('重設鐘點需用 HH:mm');
    const [h,m]=r.resetClock.split(':').map(Number);
    if(!r.timeZone){
      const off=offsetOf(r.observedAt)*60000, wall=new Date(t+off);
      let x=Date.UTC(wall.getUTCFullYear(),wall.getUTCMonth(),wall.getUTCDate(),h,m)-off;
      if(x<=t)x+=86400000; return x;
    }
    const f=new Intl.DateTimeFormat('en-CA',{timeZone:r.timeZone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
    const wall=x=>{
      const p=Object.fromEntries(f.formatToParts(x).filter(p=>p.type!=='literal').map(p=>[p.type,Number(p.value)]));
      return Date.UTC(p.year,p.month-1,p.day,p.hour,p.minute);
    };
    const current=new Date(wall(t));
    let target=Date.UTC(current.getUTCFullYear(),current.getUTCMonth(),current.getUTCDate(),h,m);
    if(target<=wall(t))target+=86400000;
    const offsets=[...new Set([-36,-12,0,12,36].map(n=>{const x=target+n*3600000;return wall(x)-x;}))];
    const possible=offsets.map(d=>target-d).filter(x=>wall(x)===target&&x>t);
    if(possible.length!==1) fail('夏令時間鐘點不存在或有兩個答案，請提供完整 resetAt');
    return possible[0];
  }
  function envelope(d){
    keys(d,['version','runId','records']);
    if(d.version!==1||!safeId(d.runId)||!Array.isArray(d.records)||d.records.length<1||d.records.length>100) fail('無效版本、runId 或筆數（1–100）');
  }
  function record(r, run) {
    keys(r,['trackerId','observedAt','weekly','short','resetAt','resetClock','resetInMinutes','timeZone','vendorFullReset']);
    const t=run.trackers.find(t=>t.trackerId===r.trackerId);
    if(!t) fail('未知或不屬本輪嘅 trackerId');
    if(!own(r,'weekly'))fail('缺少每週讀數');const w=percent(r.weekly,'每週');
    let s=null;
    if(t.hasShort){if(!own(r,'short'))fail('缺少短期讀數');s=percent(r.short,'短期');}
    else if(r.short!=null)fail('此項冇短期額度');
    const observed=isoTime(r.observedAt);
    const supplied=['resetAt','resetClock','resetInMinutes'].filter(k=>own(r,k));
    if(supplied.length>1)fail('重設時間只可選一種表示');
    if(r.timeZone!==undefined && (typeof r.timeZone!=='string'|| !r.timeZone || !own(r,'resetClock')))fail('timeZone 只用於鐘點');
    let reset=null;
    if(r.resetAt!=null)reset=isoTime(r.resetAt);
    if(own(r,'resetInMinutes')){
      if(!Number.isFinite(r.resetInMinutes)||!Number.isSafeInteger(r.resetInMinutes)||r.resetInMinutes<=0||r.resetInMinutes>10080)fail('倒數分鐘必須係 1–10080 整數');
      reset=observed+r.resetInMinutes*60000;
    }
    if(own(r,'resetClock'))reset=nextClock(r,observed);
    if(!t.hasShort && reset!==null) fail('此項冇短期重設時間');
    if(reset!==null && reset<=observed)fail('重設必須遲過採集時間');
    const normalized={trackerId:t.trackerId,sourceId:t.sourceId,clientKey:run.runId+':'+t.trackerId,recordId:'qa2:'+run.runId+':'+t.trackerId,weeklyUsed:w,shortUsed:s,observedAt:new Date(observed).toISOString(),resetAt:reset===null?null:new Date(reset).toISOString()};
    if(own(r,'vendorFullReset')){
      const event=r.vendorFullReset;
      keys(event,['confirmed','occurredAt']);
      if(event.confirmed!==true || !own(event,'occurredAt')) fail('廠家歸零需要明確確認同實際發生時間');
      if(!['gpt-plus','claude','gemini','antigravity','muse'].includes(t.trackerId))fail('此供應商未支援廠家歸零');
      const when=isoTime(event.occurredAt);
      if(when>observed)fail('歸零時間不可遲過採集時間');
      const full=p=>p.value===(p.mode==='used'?0:100); // Do not round a small nonzero reading to a confirmed zero.
      if(!full(r.weekly) || (t.trackerId==='gpt-plus'&&(!full(r.short)||reset!==null)))fail('讀數唔符合廠家歸零；不可推測歸零或覆蓋實際讀數');
      normalized.vendorFullResetAt=new Date(when).toISOString();
    }
    return normalized;
  }
  // Legacy tracker schedules are local-calendar weekday + HH:mm. Mirror its
  // weekStart/addDays semantics: 7 calendar days, not 168 hours across DST.
  function resetCycle(when){
    const event=new Date(when),next=new Date(event);
    const pad=n=>String(n).padStart(2,'0');
    next.setSeconds(0,0);next.setDate(next.getDate()+7);
    return {day:event.getDay(),clock:pad(event.getHours())+':'+pad(event.getMinutes()),next:next.getTime()};
  }
  const same = (a,b)=>['sourceId','trackerId','weeklyUsed','shortUsed','observedAt','resetAt','recordId'].every(k=>a[k]===b[k]) && (a.vendorFullResetAt??null)===(b.vendorFullResetAt??null);
  function evaluate(r,run,now=Date.now()) {
    const rec=record(r,run);
    const existing=run.receipts[rec.trackerId];
    if(existing) return {trackerId:rec.trackerId,status:same(existing,rec)?'replay':'conflict',disposition:same(existing,rec)?'DUPLICATE_SKIPPED':'CONFLICT',receipt:existing,...(!same(existing,rec)?{error:'同輪同項已有不同內容，未覆蓋'}:{})};
    if(Date.parse(rec.observedAt)>now+60000) fail('採集時間唔可以喺將來');
    if(rec.vendorFullResetAt){
      const when=isoTime(rec.vendorFullResetAt),observed=isoTime(rec.observedAt);
      if(when>now || observed>now || now-observed>600000 || now>=resetCycle(when).next)
        fail('歸零／採集時間已過期或在將來；唔會改動週期');
    }
    if(rec.resetAt!==null && Date.parse(rec.resetAt)<=now) fail('該項已過重設時間，請重新採集');
    return {trackerId:rec.trackerId,status:'ready',...rec};
  }
  function status(run){
    if(!run)return {runId:null,trackers:[],receipts:[],completed:0,total:0,pending:[],complete:false};
    const receipts=run.trackers.map(t=>run.receipts[t.trackerId]).filter(Boolean);
    const pending=run.trackers.filter(t=>!own(run.receipts,t.trackerId)).map(t=>t.trackerId);
    return {runId:run.runId,trackers:run.trackers,receipts,completed:receipts.length,total:run.trackers.length,pending,complete:pending.length===0};
  }
  return Object.freeze({trackers,safeId,isoTime,envelope,record,evaluate,same,status,resetCycle});
});
