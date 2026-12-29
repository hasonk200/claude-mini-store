// Consume the user's local prototype envelope; never import logs, UI text or raw diagnostics.
const sources={claude:'app-uia','gpt-plus':'codex-app-server',gemini:'chrome-uia',antigravity:'agy-cli',muse:'app-uia'};
const timestamp=s=>typeof s==='string'&&/T.*(?:Z|[+-]\d\d:\d\d)$/.test(s)?Date.parse(s):NaN;
function fresh(s,now){const delta=now-timestamp(s);return Number.isFinite(delta)&&delta>=-5000&&delta<=120000}
function percent(p,mode){if(!p||p.mode!==mode||typeof p.value!=='number'||!Number.isFinite(p.value)||p.value<0||p.value>100)throw Error('invalid_amount');return {value:p.value,mode}}
export function snapshotRead(snapshot,ids,cfg={},now=Date.now()){
 const records=[],pending=[],summary=[];
 const topValid=snapshot?.dryRun===true&&fresh(snapshot.observedAt,now)&&Array.isArray(snapshot.providers)&&snapshot.providers.length<=20&&Array.isArray(snapshot.records)&&snapshot.records.length<=20;
 for(const id of [...new Set(ids)]){
  try{
   if(!topValid)throw Error('stale_or_invalid_snapshot');
   const rows=snapshot.providers.filter(x=>x?.trackerId===id),copies=snapshot.records.filter(x=>x?.trackerId===id);
   if(rows.length!==1||copies.length!==1)throw Error('not_uniquely_reported');
   const x=rows[0],a=x.record,b=copies[0];
   if(x.status!=='ok'||x.requiresComputerUse!==false||x.source!==sources[id]||!a||a.trackerId!==id)throw Error('source_not_confirmed');
   if(!fresh(a.observedAt,now)||timestamp(a.observedAt)>timestamp(snapshot.observedAt)+5000)throw Error('stale_observation');
   if(id==='gpt-plus'&&(cfg.providers?.[id]?.codexPoolConfirmed!==true||x.meta?.limitId!=='codex'||x.meta?.poolWarning!=null||(x.meta?.planType!=null&&x.meta.planType!=='plus')))throw Error('confirm_codex_pool');
   const pick=v=>{
    const mode=id==='antigravity'?'remaining':'used';
    const rec={trackerId:id,observedAt:v.observedAt,weekly:percent(v.weekly,mode)};
    if(id==='muse'){if(v.short!==null)throw Error('muse_cannot_have_short');rec.short=null}
    else{rec.short=percent(v.short,mode);if(v.resetAt!=null){if(!(timestamp(v.resetAt)>Math.max(now,timestamp(v.observedAt))))throw Error('invalid_short_reset');rec.resetAt=v.resetAt}}
    for(const k of ['weeklyResetAt','weeklyResetDay','weeklyResetClock'])if(Object.hasOwn(v,k))rec[k]=v[k];
    return rec;
   };
   const rec=pick(a);if(JSON.stringify(rec)!==JSON.stringify(pick(b)))throw Error('inconsistent_snapshot');
   records.push(rec);summary.push({trackerId:id,source:x.source,status:'ok'});
  }catch(e){pending.push(id);summary.push({trackerId:id,status:'pending',reason:e.message})}
 }
 return {records,pending,sources:summary,requiresComputerUse:pending.length>0};
}
