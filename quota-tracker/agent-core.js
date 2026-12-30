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
  // A subscription flag is a user setting; never infer it from a zero, old receipt or a missing reading.
  function catalog(body){
    if(!body||!Array.isArray(body.trackers))return null;
    const rows=body.trackers.map(t=>({...t,stopped:false})), all=trackers(rows);
    const stopped=all.filter((_,i)=>Boolean(body.trackers[i].stopped));
    return {all,stopped,duetStopped:body.duet?.stopped===true};
  }
  function allowed(policy,id,sourceId){
    if(!policy)return false;
    if(id===DUET_ID)return !policy.duetStopped;
    return policy.all.some(t=>t.trackerId===id&&(!sourceId||t.sourceId===sourceId))&&!policy.stopped.some(t=>t.trackerId===id);
  }
  function effective(run,policy){
    if(!run)return run;
    const members=[...run.trackers,...(run.inactiveAtStart||[])];
    return {...run,trackers:members.filter(t=>allowed(policy,t.trackerId,t.sourceId)),includeDuet:!!(run.includeDuet&&allowed(policy,DUET_ID))};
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
  const DUET_ID='claude-duet';
  function money(v,field,limit=false){
    if(v==null&&!limit)return null;
    if(typeof v!=='number'||!Number.isFinite(v)||v<0||v>1000000||(limit&&v<=0)||
       Math.abs(v*100-Math.round(v*100))>1e-8)fail(field+' 需為有效美元金額，最多兩位小數');
    return Math.round(v*100)/100;
  }
  function weeklyInput(r,observed){
    const normalized={};
    if(own(r,'weeklyResetAt')){
      const t=isoTime(r.weeklyResetAt);
      if(t<=observed||t-observed>169*3600000||own(r,'weeklyResetDay')||own(r,'weeklyResetClock'))fail('每週重設日期有誤或重複');
      normalized.weeklyResetAt=new Date(t).toISOString();
    }else if(own(r,'weeklyResetDay')||own(r,'weeklyResetClock')){
      if(!Number.isInteger(r.weeklyResetDay)||r.weeklyResetDay<0||r.weeklyResetDay>6)fail('請核對每週重設日');
      normalized.weeklyResetDay=r.weeklyResetDay;
      if(own(r,'weeklyResetClock')){if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(r.weeklyResetClock))fail('每週重設時間需用 HH:mm');normalized.weeklyResetClock=r.weeklyResetClock;}
    }
    return normalized;
  }
  function duetRecord(r,run){
    keys(r,['trackerId','observedAt','duet','weeklyResetAt','weeklyResetDay','weeklyResetClock']);
    const d=r.duet;
    keys(d,['weeklyUsedUsd','dayUsedUsd','weekLimitUsd','dayLimitUsd','dayResetAt']);
    const weeklyUsedUsd=money(d.weeklyUsedUsd,'每週已用'),dayUsedUsd=money(d.dayUsedUsd,'24 小時已用');
    if(weeklyUsedUsd===null&&dayUsedUsd===null)fail('Duet 至少需要一個實際 USD 讀數');
    const t=isoTime(r.observedAt),end=d.dayResetAt==null?null:isoTime(d.dayResetAt);
    if(end!==null&&(dayUsedUsd===null||end<=t||end-t>26*3600000))fail('24 小時重設需有實際讀數同有效未來日期；唔好估鐘點');
    const weekLimitUsd=d.weekLimitUsd==null?null:money(d.weekLimitUsd,'每週上限',true);
    const dayLimitUsd=d.dayLimitUsd==null?null:money(d.dayLimitUsd,'24 小時上限',true);
    return {trackerId:DUET_ID,sourceId:'@duet',recordId:'qa2:'+run.runId+':'+DUET_ID,
      clientKey:run.runId+':'+DUET_ID,observedAt:new Date(t).toISOString(),currency:'USD',
      ...weeklyInput(r,t),weeklyUsedUsd,dayUsedUsd,weekLimitUsd,dayLimitUsd,dayResetAt:end===null?null:new Date(end).toISOString()};
  }
  function record(r, run) {
    if(r?.trackerId===DUET_ID)return duetRecord(r,run);
    keys(r,['trackerId','observedAt','weekly','short','resetAt','resetClock','resetInMinutes','timeZone','vendorFullReset','weeklyResetAt','weeklyResetDay','weeklyResetClock']);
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
    Object.assign(normalized,weeklyInput(r,observed));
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
  // All weekly settings are Toronto weekday + HH:mm, regardless of device zone.
  // A pseudo-UTC date carries the wall clock only. Convert back before comparing instants.
  const DAY=86400000, HOUR=3600000;
  const formatter=new Intl.DateTimeFormat('en-CA',{
    timeZone:'America/Toronto',year:'numeric',month:'2-digit',day:'2-digit',
    hourCycle:'h23',hour:'2-digit',minute:'2-digit'
  });
  function torontoWall(at){
    const fields={};
    for(const {type,value} of formatter.formatToParts(at))if(type!=='literal')fields[type]=Number(value);
    return Date.UTC(fields.year,fields.month-1,fields.day,fields.hour,fields.minute);
  }
  // Calendar arithmetic follows Date's compatible policy. Choose the earlier occurrence
  // in autumn. A non-existent spring clock advances by the gap for that date only.
  function instant(wall){
    const prior=wall-DAY,offset=torontoWall(prior)-prior;
    const candidate=wall-offset,actual=torontoWall(candidate);
    if(actual===wall)return candidate;
    const adjusted=candidate+wall-actual;
    return torontoWall(adjusted)===wall?adjusted:candidate;
  }
  function atClock(wall,days,clock){
    const [h,m]=clock.split(':').map(Number);
    return instant((Math.floor(wall/DAY)+days)*DAY+h*HOUR+m*60000);
  }
  function weekStart(t,at){
    const wall=torontoWall(at),diff=(new Date(wall).getUTCDay()-t.weekDay+7)%7;
    const clock=t.weekTime||'00:00';
    const current=atClock(wall,-diff,clock);
    return current<=at?current:atClock(wall,-diff-7,clock);
  }
  function weekDayAt(t,start,days){
    return days===0?start:atClock(torontoWall(start),days,t.weekTime||'00:00');
  }
  function dayIndex(t,start,now){
    const wall=torontoWall(start);
    let i=Math.max(0,Math.min(6,Math.floor((now-start)/DAY)));
    if(i>0&&now<atClock(wall,i,t.weekTime))i--;
    else if(i<6&&now>=atClock(wall,i+1,t.weekTime))i++;
    return i;
  }
  function resetCycle(when){
    const wall=torontoWall(new Date(when)),d=new Date(wall);
    return {day:d.getUTCDay(),clock:d.toISOString().slice(11,16),next:instant(wall+7*DAY)};
  }
  const same = (a,b)=>a.trackerId===DUET_ID||b.trackerId===DUET_ID?
    ['sourceId','trackerId','recordId','observedAt','currency','weeklyUsedUsd','dayUsedUsd','weekLimitUsd','dayLimitUsd','dayResetAt'].every(k=>a[k]===b[k])&&['weeklyResetAt','weeklyResetDay','weeklyResetClock'].every(k=>(a[k]??null)===(b[k]??null)):
    ['sourceId','trackerId','weeklyUsed','shortUsed','observedAt','resetAt','recordId'].every(k=>a[k]===b[k]) && ['vendorFullResetAt','weeklyResetAt','weeklyResetDay','weeklyResetClock'].every(k=>(a[k]??null)===(b[k]??null));
  function evaluate(r,run,now=Date.now()) {
    const rec=record(r,run);
    const existing=run.receipts[rec.trackerId];
    if(existing) return {trackerId:rec.trackerId,status:same(existing,rec)?'replay':'conflict',disposition:same(existing,rec)?'DUPLICATE_SKIPPED':'CONFLICT',receipt:existing,...(!same(existing,rec)?{error:'同輪同項已有不同內容，未覆蓋'}:{})};
    if(Date.parse(rec.observedAt)>now+60000) fail('採集時間唔可以喺將來');
    if(rec.trackerId===DUET_ID){
      const observed=isoTime(rec.observedAt);
      if(observed>now||now-observed>600000||(rec.dayResetAt!==null&&isoTime(rec.dayResetAt)<=now))fail('Duet 採集已過期或日期未核實');
    }
    if(rec.vendorFullResetAt){
      const when=isoTime(rec.vendorFullResetAt),observed=isoTime(rec.observedAt);
      if(when>now || observed>now || now-observed>600000 || now>=resetCycle(when).next)
        fail('歸零／採集時間已過期或在將來；唔會改動週期');
    }
    if(rec.weeklyResetAt&&Date.parse(rec.weeklyResetAt)<=now)fail('本週已重設，請重新採集');
    if(rec.resetAt!==null && Date.parse(rec.resetAt)<=now) fail('該項已過重設時間，請重新採集');
    return {trackerId:rec.trackerId,status:'ready',...rec};
  }
  function weeklySchedule(r,zone='America/Toronto'){
    if(r.weeklyResetAt){
      const parts=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:zone,weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(r.weeklyResetAt)).map(p=>[p.type,p.value]));
      return {weekDay:['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].indexOf(parts.weekday),weekTime:parts.hour+':'+parts.minute};
    }
    return Number.isInteger(r.weeklyResetDay)?{weekDay:r.weeklyResetDay,...(r.weeklyResetClock?{weekTime:r.weeklyResetClock}:{})}:null;
  }
  function status(run){
    if(!run)return {runId:null,trackers:[],receipts:[],completed:0,total:0,pending:[],complete:false,duetReceipt:null};
    const includeDuet=run.includeDuet===true;
    const trackers=includeDuet?[...run.trackers,{trackerId:DUET_ID,sourceId:'@duet',name:'Claude Duet (USD)',kind:'duet',hasShort:false}]:run.trackers;
    const receipts=trackers.map(t=>run.receipts[t.trackerId]).filter(Boolean);
    const pending=trackers.filter(t=>!own(run.receipts,t.trackerId)).map(t=>t.trackerId);
    return {runId:run.runId,trackers,receipts,completed:receipts.length,total:trackers.length,pending,complete:pending.length===0,includeDuet,duetReceipt:run.receipts[DUET_ID]||null};
  }
  return Object.freeze({weekStart,weekDayAt,dayIndex,weeklySchedule,catalog,allowed,effective,trackers,safeId,isoTime,envelope,record,evaluate,same,status,resetCycle,DUET_ID});
});
