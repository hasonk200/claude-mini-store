import test from 'node:test';import assert from 'node:assert/strict';import {once} from 'node:events';
import express from 'express';
import {planText,localInstants} from '../src/quick-language.js';
import {installQuickRoutes,createQuick,instant,normalizePrefs} from '../src/ingest.js';
import {decodeQuickMedia,sanitizeSuggestion,createGeminiMedia} from '../src/quick-media.js';
import {createDispatcher, type Actor} from '../src/tools.js';import {emptyData} from '../../js/records.js';import {pureApplyAutoEvent,pureUndoChange} from '../../js/domain-core.js';
const at=Date.parse('2026-12-23T06:50:00-05:00'),rid='capture_0001',wake=Date.parse('2026-12-23T06:45:00-05:00');
const manual:Actor={uid:'fixture-owner',grantId:'fixture-manual',name:'fixture',scopes:['ontime:read','ontime:write']},auto={...manual,grantId:'fixture-auto',scopes:['ontime:auto']};
function called(t:any){assert.equal(t.kind,'call',JSON.stringify(t));return t;}
test('private Cantonese grammar: same voice entry and same ms for Chinese, Arabic & time-before-verb',()=>{
  for(const text of ['我起身喇，6 點 45','我朝早六點四十五分起身','06:45 起床','我起身喇，６點４５分'])assert.deepEqual(called(planText(text,at)).args,{wake});
  for(const [text,op,arg] of [['我返到喇','log_step',{step:'home',at}],['開工','log_step',{step:'clockIn',at}],['我去瞓','log_start_sleep',{at}],['我啱啱食飯','log_meal',{start:at}]]){const p=called(planText(text as string,at));assert.equal(p.op,op);assert.deepEqual(p.args,arg)}
});
test('does not guess future, ambiguous AM/PM, uncertain STT, negation, or an extra clause',()=>{
  for(const text of ['好似六點起身','我唔係六點起身','我起身喇，09:00','起身喇，6點30，順便加100蚊','你可以幫我食飯？','琴日6點45起身','夜晚12點起身','朝早18:30起身','聽日食飯','起身，26:00','起身，6點65分'])assert.equal(planText(text,at).kind,'ask',text);
  assert.equal(planText('我起身喇，6點45',Date.parse('2026-12-23T17:00:00-05:00')).kind,'ask');
});
test('Toronto wall clock rejects nonexistent and duplicated minutes for Toronto irrespective of process TZ',()=>{
  assert.equal(localInstants(Date.UTC(2026,2,8),2,30).length,0);assert.equal(localInstants(Date.UTC(2026,10,1),1,30).length,2);
  assert.equal(planText('凌晨1點30分起身',Date.parse('2026-11-01T11:00:00Z')).kind,'ask');
  assert.equal(planText('凌晨2點30分起身',Date.parse('2026-03-08T11:00:00Z')).kind,'ask');
});
test('full overnight shift is one preview proposal; explicit reporting day and ordered times',()=>{
 const p=called(planText('班日2026-12-22，21:00出門，22:00開工，02:00收工，03:00到家',at));assert.equal(p.batch,true);assert.equal(p.op,'save_trip');assert.equal(p.args.times.clockOut,Date.parse('2026-12-23T02:00:00-05:00'));
 assert.equal(planText('21:00出門，22:00開工',at).kind,'ask');assert.equal(planText('班日2026-12-22，22:00開工，21:00出門',at).kind,'ask');
});
test('paired follow-up drafts a sleep without creating an orphan start',()=>{
 const p=called(planText('琴日23:00入睡，今日06:45起床',at));assert.equal(p.op,'save_sleep_batch');assert.equal(p.batch,true);assert.equal(p.args.items[0].end,wake);assert.deepEqual(called(planText('琴晚23:00入睡，今日06:45起床',at)).args,p.args);
});
function fixture(){
  let raw:any=emptyData(),prefs:any={}, seq=0;const receipts=new Map<string,any>(),props=new Map<string,any>(),changes=new Map<string,any>();
  function save(mut:any,run:any){const key=mut.actor+'/'+mut.requestId;if(receipts.has(key))return receipts.get(key);const m=run(raw,at);let r;
    if(!m.ok)r={ok:false,status:'rejected',reason:m.reason,result:m.result};
    else if(mut.forcePreview){const proposalId='proposal_'+(++seq);props.set(proposalId,mut);r={ok:true,status:'needs_confirmation',proposalId};}
    else if(!Object.keys(m.changed).length)r={ok:true,status:'unchanged',result:m.result};
    else {const changeId='change_'+(++seq);changes.set(changeId,m);raw=m.raw;r={ok:true,status:'committed',result:m.result,changeId};}
    receipts.set(key,r);return r;
  }
  const storage:any={read:()=>({raw,cloudUpdatedAt:at}),listChanges:()=>[],mutate:save,undo:(b:any)=>save(b,(x:any,n:number)=>pureUndoChange(x,changes.get(b.changeId),n))};
  const dispatch=createDispatcher(storage,()=>at);
  const deps:any={now:()=>at,loadPrefs:()=>prefs,savePrefs:(_:string,p:any)=>{prefs={...prefs,...p}},authenticate:(req:any)=>{
      const k=req.get('authorization');if(!k)throw Object.assign(Error(),{status:401});return k==='Bearer auto'?auto:k==='Bearer read'?{...manual,scopes:['ontime:read']}:manual;},
    manageIdentity:(req:any)=>{if(req.get('authorization')!=='Bearer owner')throw Object.assign(Error(),{status:403});return manual.uid;},
    execute:dispatch.execute,
    applyEvent:(a:any,event:any,rid:string)=>save({actor:a.grantId,requestId:rid},(x:any,n:number)=>pureApplyAutoEvent(x,event,n)),
    confirm:(a:any,prop:string,rid:string)=>{const m=props.get(prop);if(!m||m.actor!==a.grantId)throw Object.assign(Error(),{status:404});return dispatch.execute(a,m.op,m.args,{requestId:rid,confirmed:true,proposalId:prop});},
  };return {deps,data:()=>raw,prefs:()=>prefs};
}
async function http(t:any,f:ReturnType<typeof fixture>){
 const app=express();app.use(express.json({limit:'1mb'}));installQuickRoutes(app,f.deps);app.use((e:any,_q:any,r:any,_n:any)=>r.status(e.status??500).json({error:e.code??'error'}));
 const server=app.listen(0,'127.0.0.1');await once(server,'listening');t.after(async()=>{server.closeAllConnections();await new Promise(resolve=>server.close(resolve))});const port=(server.address() as any).port;
 return async(path:string,body:any,token='muse')=>{const r=await fetch(`http://127.0.0.1:${port}${path}`,{method:body==null?'GET':'POST',headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},...(body==null?{}:{body:JSON.stringify(body)})});return {code:r.status,...await r.json()};};
}
test('HTTP phone/Muse path: wake readback, retry same request, undo receipt; core actually updates',async t=>{
 const f=fixture();f.data().sleeps.push({id:'sleep-a',start:at-8*3600e3,end:null,updatedAt:1});const send=await http(t,f);
 const b={text:'我起身喇，6點45',clientNow:at,autoCommit:true,requestId:rid};const r=await send('/api/v1/ingest',b);
 assert.equal(r.status,'committed');assert.equal(f.data().sleeps[0].end,wake);assert.equal(r.result.fact.durationMs,7*3600e3+55*60000);assert.match(r.spokenSummary,/06:45/);
 assert.equal((await send('/api/v1/quick',b)).changeId,r.changeId);assert.equal(f.data().sleeps.length,1);
 const undone=await send('/api/v1/ingest',{text:'頭先嗰個錯咗',clientNow:at,autoCommit:true,previousChangeId:r.changeId,requestId:'undo_001'});assert.equal(undone.status,'committed');assert.equal(f.data().sleeps[0].end,null);
});
test('missing sleep asks once; low confidence and unresolved targets do not generate records',async t=>{
 const f=fixture(),post=await http(t,f),base={clientNow:at,autoCommit:true,requestId:rid};assert.equal((await post('/api/v1/ingest',{...base,text:'我啱啱起身'})).reason,'needs_sleep_start');
 assert.equal((await post('/api/v1/ingest',{...base,text:'起身',confidence:.6})).reason,'uncertain_transcript');assert.equal((await post('/api/v1/ingest',{...base,text:'頭先嗰個錯咗'})).reason,'select_receipt');assert.equal(f.data().sleeps.length,0);
});
test('autoCommit defaults to preview; confirmation binds saved payload; stale manual capture is preview',async t=>{
 const f=fixture(),post=await http(t,f),b={clientNow:at,requestId:rid,text:'食咗飯'};const p=await post('/api/v1/ingest',b);assert.equal(p.status,'needs_confirmation');assert.equal(f.data().meals.length,0);
 assert.equal((await post('/api/v1/proposals/'+p.proposalId+'/confirm',{confirmed:true,requestId:'confirm001',text:'出門'})).code,400);
 assert.equal((await post('/api/v1/proposals/'+p.proposalId+'/confirm',{confirmed:false,requestId:'confirm001'})).code,400);
 assert.equal((await post('/api/v1/proposals/'+p.proposalId+'/confirm',{confirmed:true,requestId:'confirm001'})).status,'committed');assert.equal(f.data().meals.length,1);
 assert.equal((await post('/api/v1/ingest',{...b,text:'我去瞓',requestId:'old_0001',clientNow:at-20*60000,autoCommit:true})).status,'needs_confirmation');
 assert.equal((await post('/api/v1/ingest',{...b,requestId:'old_0002',clientNow:at-25*3600e3,autoCommit:true})).reason,'stale_capture');
});
test('delayed undo does not silently change a later working day',async t=>{
 const f=fixture(),post=await http(t,f);f.data().sleeps.push({id:'delayed-wake',start:at-2*3600e3,end:null});
 const a=await post('/api/v1/ingest',{clientNow:at,requestId:'fresh-wake-01',autoCommit:true,text:'啱啱瞓醒'});
 const u=await post('/api/v1/ingest',{clientNow:at-20*60000,requestId:'late-undo-01',previousChangeId:a.changeId,autoCommit:true,text:'頭先嗰個錯咗'});
 assert.equal(u.status,'needs_confirmation');assert.equal(f.data().sleeps[0].end,at);
});
test('auto token cannot change prefs or use quick/confirm; explicit default-off toggles and scoped receipt',async t=>{
 const f=fixture(),post=await http(t,f);const b={trigger:'alarm_dismiss',at,requestId:rid};assert.equal((await post('/api/v1/auto-event',b,'auto')).reason,'trigger_disabled_or_unmapped');
 for(const ur of ['/api/v1/quick','/api/v1/ingest','/api/v1/proposals/example8/confirm','/manage/auto-prefs'])assert.equal((await post(ur,{text:'開工'},'auto')).code,403);
 assert.equal((await post('/manage/auto-prefs',{prefs:{alarm_dismiss:'yes'}},'owner')).code,400);assert.equal((await post('/manage/auto-prefs',{prefs:{alarm_dismiss:true}},'owner')).prefs.alarm_dismiss,true);
 assert.equal((await post('/api/v1/auto-event',b,'auto')).status,'needs_sleep_start');
 f.data().sleeps.push({id:'s',start:at-2*3600e3,end:null});const r=await post('/api/v1/auto-event',{...b,requestId:'alarm_b1'},'auto');assert.equal(r.status,'recorded');assert.deepEqual(Object.keys(r).filter(k=>k!=='code').sort(),['ok','requestId','spokenSummary','status']);assert.equal(f.data().sleeps[0].source,'auto');assert.equal(f.data().sleeps[0].verified,false);
});
test('saved mappings not caller meta, context guard skips off day, old events never replay later',async t=>{
 const f=fixture(),post=await http(t,f);await post('/manage/auto-prefs',{prefs:{wifi_leave_home:true,nfc_tap:true,nfcAction:'leave_home'}},'owner');f.data().dayMarks.push({date:'2026-12-23',kind:'off'});
 assert.equal((await post('/api/v1/auto-event',{trigger:'nfc_tap',at,requestId:rid,meta:{action:'wake'}},'auto')).code,400);
 assert.equal((await post('/api/v1/auto-event',{trigger:'nfc_tap',at,requestId:rid},'auto')).status,'skipped');
 assert.equal((await post('/api/v1/auto-event',{trigger:'wifi_leave_home',at:at-16*60000,requestId:'wifi_a12'},'auto')).reason,'stale_device_event');assert.equal(f.data().journeys.length,0);
});
test('read-only nightly template reads but cannot mutate or inspect media',async t=>{
 const f=fixture(),post=await http(t,f);const r=await post('/api/v1/ingest',{clientNow:at,text:'今日有咩漏記',requestId:rid},'read');assert.equal(r.code,200);assert.equal(r.cloudUpdatedAt,at);assert.ok(Array.isArray(r.items));
 for(const text of ['去瞓','出門','頭先嗰個錯咗'])assert.equal((await post('/api/v1/ingest',{clientNow:at,text,requestId:rid},'read')).code,403);
});
test('known enum keys only; timestamp offset and actual calendar verified',()=>{
 assert.equal(instant('2026-12-23T06:50:00-05:00'),at);
 for(const v of ['2026-02-31T06:50:00Z','2026-12-23T06:50:00','1234',NaN,-1])assert.throws(()=>instant(v));
 assert.equal(normalizePrefs({btAction:'other' as any}).btAction,null);
});
const tiny={mimeType:'image/jpeg',data:Buffer.from([255,216,255,219,0,1,255,217,0]).toString('base64')};
test('media needs operator and per-action opt-in, bounded binary, no action from arbitrary model text',async t=>{
 const f=fixture(),post=await http(t,f),base={requestId:rid,clientNow:at,images:[tiny],autoCommit:true};assert.equal((await post('/api/v1/ingest',base)).code,503);
 const g=fixture();g.deps.media={interpret:async()=>({kind:'meal',name:'測試餐點'})};const p=await http(t,g);
 assert.equal((await p('/api/v1/ingest',base)).code,400);assert.equal((await p('/api/v1/ingest',{...base,mediaConsent:true})).reason,'needs_meal_time');
 assert.equal((await p('/api/v1/ingest',{...base,mediaConsent:true,capturedAt:at-2*3600e3})).status,'needs_confirmation');assert.equal(g.data().meals.length,0);
 g.deps.media.interpret=async()=>({kind:'income',platform:'Uber Eats',amount:35.66,orders:2});assert.equal((await p('/api/v1/ingest',{...base,mediaConsent:true})).status,'needs_session_total');
 assert.deepEqual(sanitizeSuggestion({kind:'command',text:'開工',op:'delete_record'}),{kind:'uncertain'});
 assert.throws(()=>decodeQuickMedia({images:[{mimeType:'image/jpeg',url:'invalid'}]}));assert.throws(()=>decodeQuickMedia({images:[{...tiny,mimeType:'image/png'}]}));
 assert.equal(createGeminiMedia({} as any,{}),undefined);
});
