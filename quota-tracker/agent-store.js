/* Append-only runs live beside, never inside, the legacy Firebase JSON blob.
   A single IDB readwrite transaction serializes tabs; Firestore transactions
   arbitrate devices. Both use (runId,trackerId) as the logical primary key. */
(function(){
'use strict';
const C=window.QuotaCore, DOC=window.QuotaRuntime.docName, META=DOC+'-agent-v2-meta', PREFIX=DOC+'-agent-v2-';
const mode=new URLSearchParams(location.search).get('mode'),isAgent=mode==='agent',isOwner=mode==='owner';
const key=window.QuotaRuntime.key;
let dbP,scope=null,cloud=null,active=null,cache=new Map(),identity=0,catalog=null,masterOff,metaOff,runOff,remoteId=null;
let readyResolve,ready=new Promise(r=>readyResolve=r);
let msg='',channel;
try{channel=new BroadcastChannel(key('quota-agent-v2'));}catch{}
function notice(){window.dispatchEvent(new Event('quota:change'));}
function ping(){channel?.postMessage({scope});notice();}
function fail(s){throw new Error(s);}
function db(){
  if(!dbP)dbP=new Promise((resolve,reject)=>{
    const req=indexedDB.open(key('quota-agent-v2'),1);
    req.onupgradeneeded=()=>{req.result.createObjectStore('runs');req.result.createObjectStore('meta');};
    req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
  });return dbP;
}
async function tx(stores,mode,fn){
  const d=await db();return new Promise((resolve,reject)=>{
    const t=d.transaction(stores,mode);let value,err;
    const get=(s,k,cb)=>{const q=t.objectStore(s).get(k);q.onsuccess=()=>{try{cb(q.result);}catch(e){err=e;t.abort();}};};
    const put=(s,k,v)=>t.objectStore(s).put(v,k);
    t.oncomplete=()=>resolve(value);t.onabort=()=>reject(err||t.error||Error('瀏覽器儲存已取消'));t.onerror=()=>{};
    try{fn({get,put,store:s=>t.objectStore(s),result:v=>value=v});}catch(e){err=e;t.abort();}
  });
}
const read=(store,key)=>tx([store],'readonly',q=>q.get(store,key,q.result));
async function allRuns(s){
  return tx(['runs'],'readonly',q=>{
    const req=q.store('runs').getAll(IDBKeyRange.bound([s,''],[s,'\uffff']));
    req.onsuccess=()=>q.result(req.result);
  });
}
const makeId=()=>'quota-'+new Date().toISOString().slice(0,10)+'-'+crypto.randomUUID();
const timeout=(p,ms=7500)=>new Promise((resolve,reject)=>{const id=setTimeout(()=>reject(Error('雲端尚未確認')),ms);Promise.resolve(p).then(v=>{clearTimeout(id);resolve(v);},e=>{clearTimeout(id);reject(e);});});
const signed=()=>scope?.startsWith('firebase:');
function isCurrent(n){return identity===n;}
function assertCurrent(n){if(!isCurrent(n))fail('登入身份已改變，已停止');}
const cleanErr=e=>String(e?.message||e).slice(0,200);
function listSource(){
  return catalog?.trackers||[];
}
function asBody(x){return Array.isArray(x)?{trackers:x}:x?.trackers?x:null;}
function currentBody(){
  if(scope?.startsWith('local:'))return legacyLocal()||catalog;
  return catalog;
}
function policy(){return scope?.startsWith('offline:')||scope?.startsWith('unavailable:')?null:C.catalog(currentBody());}
function checkOn(p,id,source){
  if(!p)fail('未讀到訂閱設定，請稍後再試');
  if(!C.allowed(p,id,source))fail('追蹤已停用，略過掃描及寫入');
}
function currentRun(r){return C.effective(r,policy());}
function viewOf(r,p){
  const view=C.status(C.effective(r,p));
  return {...view,settingsKnown:!!p,enabledIds:p?[...p.all.filter(t=>C.allowed(p,t.trackerId)).map(t=>t.trackerId),...(p.duetStopped?[]:[C.DUET_ID])]:[],stoppedTrackers:p?.stopped||[],weeklySchedules:Object.fromEntries((currentBody()?.trackers||[]).map(t=>[t.id,{day:t.weekDay,time:t.weekTime}])),duetSchedule:currentBody()?.duet?{day:currentBody().duet.weekDay,time:currentBody().duet.weekTime}:null,duetStopped:p?.duetStopped===true,
    complete:view.complete&&!!p};

}
async function refresh(s=scope,n=identity){
  if(!s)return;
  const [id,runs]=await Promise.all([read('meta',s),allRuns(s)]);
  if(!isCurrent(n))return;cache=new Map(runs.map(r=>[r.runId,r]));active=id||null;notice();
}
async function mergeCloud(s,n,remote,setActive=false){
  if(!isCurrent(n)||!remote||!C.safeId(remote.runId)||!Array.isArray(remote.trackers)||!remote.receipts)return;
  const run=await tx(['runs','meta'],'readwrite',q=>q.get('runs',[s,remote.runId],prev=>{
    const receipts={...prev?.receipts},conflicts={...prev?.conflicts};
    for(const tr of [...remote.trackers,...(remote.inactiveAtStart||[]),{trackerId:C.DUET_ID}]){
      const v=remote.receipts[tr.trackerId];if(!v)continue;
      if(receipts[tr.trackerId]&&!C.same(receipts[tr.trackerId],v))conflicts[tr.trackerId]='本機觀察值與另一裝置不同；保留雲端原收據';
      receipts[tr.trackerId]={...v,syncState:'synced'};
    }
    const merged={...remote,receipts,conflicts};
    q.put('runs',[s,remote.runId],merged);if(setActive)q.put('meta',s,remote.runId);q.result(merged);
  }));
  if(isCurrent(n)){cache.set(run.runId,run);if(setActive)active=run.runId;notice();}
  return run;
}
function watch(id,s,n){
  if(remoteId===id)return;
  if(runOff)runOff();remoteId=id;
  if(!C.safeId(id))return;
  runOff=cloud.doc(PREFIX+id).onSnapshot(snap=>{
    if(!isCurrent(n)||remoteId!==id||!snap.exists)return;
    mergeCloud(s,n,snap.data(),true).then(()=>drain()).catch(e=>{msg=cleanErr(e);notice();});
  },e=>{if(isCurrent(n)){msg=cleanErr(e);notice();}});
}
async function pullHistory(id,s,n){
  // Completed ancestors are immutable. Read only missing ancestors, not every
  // historical receipt on every refresh. Listen only to the active run.
  const seen=new Set();
  while(id&&isCurrent(n)&&C.safeId(id)&&!seen.has(id)){
    seen.add(id);let r=await read('runs',[s,id]);
    if(!r||!C.status(r).complete||Object.values(r.receipts).some(v=>v.syncState==='pending')){
      const snap=await timeout(cloud.doc(PREFIX+id).get());assertCurrent(n);if(!snap.exists)break;
      r=await mergeCloud(s,n,snap.data(),false);
    }
    id=r?.previous;
  }
}
async function activate(kind,uid,fb,source){
  const s=kind+':'+(uid||'browser');
  if(s===scope){if(!fb)catalog=asBody(source)||catalog;notice();return;}
  const n=++identity;masterOff?.();metaOff?.();runOff?.();remoteId=null;masterOff=metaOff=runOff=null;
  scope=s;cloud=fb;active=null;cache=new Map();catalog=asBody(source);msg='';notice();
  await refresh(s,n);assertCurrent(n);
  if(fb){
    masterOff=fb.doc(DOC).onSnapshot(snap=>{if(!isCurrent(n))return;
      try{catalog=(!snap.metadata?.fromCache&&snap.exists)?asBody(JSON.parse(snap.data().json)):null;}catch{catalog=null;}
      notice();
    },()=>{if(isCurrent(n)){catalog=null;notice();}});
    const cb=async snap=>{
      if(!isCurrent(n)||!snap.exists)return;
      const id=snap.data()?.active;
      if(!C.safeId(id))return;
      watch(id,s,n);
      await pullHistory(id,s,n);
    };
    metaOff=fb.doc(META).onSnapshot(snap=>cb(snap).catch(e=>{if(isCurrent(n)){msg=cleanErr(e);notice();}}),e=>{if(isCurrent(n)){msg=cleanErr(e);notice();}});
    // Recover outstanding receipts after a browser crash / reopening.
    drain();
  }else await drain();
}
const tracksFrom=asBody;
function legacyLocal(){try{return tracksFrom(JSON.parse(localStorage.getItem(key('quota-tracker-v1'))));}catch{return null;}}
function localOwner(){try{return localStorage.getItem(key('quota-agent-last-source'));}catch{return null;}}
function rememberOwner(uid){try{localStorage.setItem(key('quota-agent-last-source'),uid);}catch{}}
function doneReady(){readyResolve?.();readyResolve=null;notice();}
window.quotaAgentIdentity = async function(kind,uid,fb,src){
  try{await activate(kind,uid,fb,src);}finally{doneReady();}
};
async function startAgentOnly(){
  // Read only the existing tracker catalog. Never initializes/saves the old
  // quotaTracker document, never starts a run or opens a sign-in popup.
  const claude=window.QuotaRuntime.claude(),firebase=window.QuotaRuntime.firebase();
  if(claude?.use){
    try{const [d,u]=await Promise.all([claude.use('db'),claude.use('user')]);const id=await u.id();
      if(id){const snap=await d.doc('data/users/'+id+'/tracker').get();const list=snap.exists?tracksFrom(JSON.parse(snap.data().json)):legacyLocal();await window.quotaAgentIdentity('embedded',id,null,list);return;}}
    catch{ /* try the same Firebase identity as the manual app */ }
  }
  if(!firebase){
    if(window.QuotaRuntime.production && localOwner()) await window.quotaAgentIdentity('offline',localOwner(),null,[]);
    else await window.quotaAgentIdentity('local',null,null,legacyLocal());
    return;
  }
  try{
    if(!firebase.apps.length)firebase.initializeApp(window.quotaFirebaseConfig);
    const auth=firebase.auth(),db=firebase.firestore();await auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL);
    auth.onAuthStateChanged(async u=>{
      // Invalidate old token immediately, including while the new catalog loads.
      if(u){rememberOwner(u.uid);const ref=db.collection('users').doc(u.uid).collection('apps');
        try{await window.quotaAgentIdentity('firebase',u.uid,ref,null);}catch(e){msg=cleanErr(e);doneReady();}
      }else await window.quotaAgentIdentity('local',null,null,localOwner()?[]:legacyLocal());
    });
  }catch(e){msg=cleanErr(e);await window.quotaAgentIdentity('unavailable',null,null,[]);}
}
async function ownerStart(force=false,includeDuet=false){
  if(!isOwner)fail('只可由持有人開輪頁開新一輪');await ready;
  const n=identity,s=scope,fb=cloud,p=policy(),tracks=fb?[]:p?.all.filter(t=>C.allowed(p,t.trackerId))||[];
  if(!fb&&!p)fail('未讀到訂閱設定');
  const fresh={runId:makeId(),createdAt:new Date().toISOString(),trackers:tracks,inactiveAtStart:p?.stopped||[],previous:null,receipts:{},...(includeDuet?{includeDuet:true}:{})};
  let run;
  if(fb){
    const meta=fb.doc(META);run=await fb.firestore.runTransaction(async tr=>{
      assertCurrent(n);const [m,master]=await Promise.all([tr.get(meta),tr.get(fb.doc(DOC))]),id=m.exists?m.data().active:null;
      if(!master.exists)fail('先喺人工模式確認追蹤項目已同步');
      const p=C.catalog(JSON.parse(master.data().json));if(!p)fail('未讀到訂閱設定');
      if(id){const snap=await tr.get(fb.doc(PREFIX+id));if(!snap.exists)fail('雲端收據索引不完整');
        const existing=snap.data();if(!force||!viewOf(existing,p).complete)return existing;
        tr.set(fb.doc(PREFIX+id),{closedRoster:C.effective(existing,p).trackers,closedIncludeDuet:C.effective(existing,p).includeDuet},{merge:true});
      }
      fresh.trackers=p.all.filter(t=>C.allowed(p,t.trackerId));fresh.inactiveAtStart=p.stopped;
      fresh.previous=id;tr.set(fb.doc(PREFIX+fresh.runId),fresh);tr.set(meta,{active:fresh.runId});return fresh;
    });
    await mergeCloud(s,n,run,true);watch(run.runId,s,n);
  }else{
    if(!s?.startsWith('local:')&&!s?.startsWith('embedded:'))fail('未核實儲存身份');
    run=await tx(['runs','meta'],'readwrite',q=>q.get('meta',s,id=>{
      const choose=prev=>{if(prev){if(!force||!viewOf(prev,p).complete){q.result(prev);return;}
          const v=C.effective(prev,p);q.put('runs',[s,id],{...prev,closedRoster:v.trackers,closedIncludeDuet:v.includeDuet});}
        fresh.previous=id||null;q.put('runs',[s,fresh.runId],fresh);q.put('meta',s,fresh.runId);q.result(fresh);};
      if(id)q.get('runs',[s,id],choose);else choose(null);
    }));
    assertCurrent(n);active=run.runId;cache.set(run.runId,run);
  }
  assertCurrent(n);ping();return viewOf(run,policy());
}
// Never normalize or replace unrelated fields/history in the legacy blob.
function appendLog(body,record){
  const target=body?.trackers?.find(t=>t.id===record.sourceId);
  if(!target||!Array.isArray(target.logs))fail('追蹤項目已刪除或資料格式有變；未寫入');
  checkOn(C.catalog(body),record.trackerId,record.sourceId);
  const event=record.vendorFullResetAt, rolling=Boolean(event&&record.trackerId==='gpt-plus');
  const occurred=event?C.isoTime(event):null, when=rolling?occurred:Date.parse(record.observedAt);
  const prior=target.logs.find(row=>row.id===record.recordId||row.clientKey===record.clientKey);
  if(prior){
    if(prior.t!==when||prior.w!==record.weeklyUsed||
       (prior.vendorFullResetAt??null)!==(event??null)||Boolean(prior.weeklyReset)!==rolling||
       prior.s!==record.shortUsed||prior.r!==(record.resetAt?Date.parse(record.resetAt):null))
      fail('歷史記錄有相同 key 但數值不符，未覆蓋');
    return false;
  }
  const r=record.resetAt?Date.parse(record.resetAt):null;
  if(event){
    if(target.stopped||!C.trackers([target]).some(t=>t.trackerId===record.trackerId))
      fail('追蹤項目身份或狀態已改變；未寫入');
    // Includes manual reset events. Never replay a previous cycle or undo a newer event.
    const last=target.logs.reduce((n,l)=>{
      const at=l.vendorFullResetAt?Date.parse(l.vendorFullResetAt):
        l.weeklyReset||l.note==='重置歸零（到期日不變）'?l.t:null;
      return Number.isFinite(at)?Math.max(n,at):n;
    },-Infinity);
    if(occurred<=last)fail('此供應商已有同一或更新嘅歸零記錄；未寫入');
    if(rolling&&target.logs.some(l=>l.t>occurred&&(l.w>0||l.s>0)))
      fail('歸零後已有較新非零讀數；唔會倒寫週期');
    if(rolling){const c=C.resetCycle(occurred);target.weekDay=c.day;target.weekTime=c.clock;}
  }
  const schedule=C.weeklySchedule(record),observed=Date.parse(record.observedAt);
  // A credit/reset event is its own policy: Claude keeps its cycle; GPT starts its new seven days.
  if(!event&&schedule&&observed>=Number(target.weekScheduleObservedAt||0)&&
      !target.logs.some(l=>l.t>observed)&&(!record.weeklyResetAt||Date.parse(record.weeklyResetAt)>Date.now())){
    Object.assign(target,schedule,{weekScheduleObservedAt:observed});
  }
  target.logs.push({id:record.recordId,clientKey:record.clientKey,t:when,w:record.weeklyUsed,s:record.shortUsed,r,
    weeklyReset:rolling,note:event?(rolling?'廠家每週額度歸零（新七日週期）':'重置歸零（到期日不變）'):'AI 協作',
    ...(event?{vendorFullResetAt:event}:{}),...Object.fromEntries(['weeklyResetAt','weeklyResetDay','weeklyResetClock'].filter(k=>record[k]!=null).map(k=>[k,record[k]]))});
  target.logs.sort((a,b)=>a.t-b.t);
  let cur=null;for(const l of target.logs){if(l.weeklyReset&&l.vendorFullResetAt)cur=null;else if(l.r!=null)cur=l.r;else if(l.s!=null&&cur!=null&&l.t>=cur)cur=null;}
  target.sessionResetAt=cur;return true;
}
async function remoteWrite(s,n,id,records){
  assertCurrent(n);const ref=cloud.doc(PREFIX+id),legacy=cloud.doc(DOC);
  const data=await timeout(ref.firestore.runTransaction(async tr=>{
    assertCurrent(n);const [snap,original]=await Promise.all([tr.get(ref),tr.get(legacy)]);
    if(!snap.exists||!original.exists)fail('雲端未有本輪或原始追蹤文件；不會憑空建立');
    const r=snap.data(),body=JSON.parse(original.data().json);
    const added={},blocked=[];const p=C.catalog(body);if(!p)fail('未讀到訂閱設定');let changed=false;
    for(const record of records){
      if(!C.allowed(p,record.trackerId,record.sourceId)){blocked.push(record.trackerId);continue;}
      const slot=[...r.trackers,...(r.inactiveAtStart||[])].find(t=>t.trackerId===record.trackerId&&t.sourceId===record.sourceId);
      if(!slot)fail('追蹤項目身份已改變');
      if(r.receipts[record.trackerId])continue; // also respect manual deletion after a receipt
      changed=appendLog(body,record)||changed;
      const v={...record};delete v.syncState;added[slot.trackerId]=v;
    }
    if(changed)tr.set(legacy,{json:JSON.stringify(body),updatedAt:window.QuotaRuntime.firebase().firestore.FieldValue.serverTimestamp()},{merge:true});
    if(Object.keys(added).length)tr.set(ref,{receipts:added},{merge:true});
    return {run:{...r,receipts:{...r.receipts,...added}},blocked};
  }));
  assertCurrent(n);
  if(data.blocked.length)await tx(['runs'],'readwrite',q=>q.get('runs',[s,id],r=>{
    if(r){for(const k of data.blocked)if(r.receipts[k]?.syncState==='pending')delete r.receipts[k];q.put('runs',[s,id],r);}
  }));
  return mergeCloud(s,n,data.run);
}
async function materializeLocal(s,n){
  const work=async()=>{
    assertCurrent(n);const runs=await allRuns(s);assertCurrent(n);
    const pending=runs.flatMap(r=>Object.values(r.receipts).filter(v=>v.syncState==='staging').map(v=>[r.runId,v]));
    if(!pending.length)return;
    const raw=localStorage.getItem(key('quota-tracker-v1'));
    if(!raw)fail('本機未有人工模式追蹤清單；請先開人工模式');
    const body=JSON.parse(raw);let changed=false;
    const p=C.catalog(body);if(!p)fail('未讀到訂閱設定');
    for(const [,v] of pending)if(C.allowed(p,v.trackerId,v.sourceId))changed=appendLog(body,v)||changed;
    if(changed)localStorage.setItem(key('quota-tracker-v1'),JSON.stringify(body));
    // Crash after materialization is safe: log id and receipt key are stable.
    for(const [id,v] of pending)await tx(['runs'],'readwrite',q=>q.get('runs',[s,id],r=>{
      const row=r?.receipts?.[v.trackerId];
      if(row?.syncState==='staging'&&C.same(v,row)){if(C.allowed(p,v.trackerId,v.sourceId))row.syncState='local';else delete r.receipts[v.trackerId];q.put('runs',[s,id],r);}
    }));
    window.dispatchEvent(new Event('quota:local-write'));
  };
  if(navigator.locks)return navigator.locks.request(key('quota-tracker-v2-local-v1'),work);
  // Without an inter-tab lock, the IDB rows remain staged, never a false success.
  fail('瀏覽器不支援 Web Locks，未能安全寫入本機歷史記錄');
}
let drainJob=null;
function drain(){
  if(!scope||(cloud&&navigator.onLine===false))return Promise.resolve();
  if(drainJob&&drainJob.n===identity)return drainJob.promise;
  const n=identity,s=scope,job={n};
  job.promise=(async()=>{
    try{
      if(!cloud){
        if(s.startsWith('local:')||s.startsWith('embedded:'))await materializeLocal(s,n);
        return;
      }
      if(navigator.onLine===false)return;
      const rs=await allRuns(s);for(const r of rs){
        assertCurrent(n);const rows=Object.values(r.receipts).filter(v=>v.syncState==='pending');
        if(rows.length)await remoteWrite(s,n,r.runId,rows);
      }
    }catch(e){if(isCurrent(n)){msg=cleanErr(e);notice();}}
    finally{if(drainJob===job)drainJob=null;}
  })();drainJob=job;return job.promise;
}
window.addEventListener('storage',e=>{if(e.key===key('quota-tracker-v1'))notice();});
window.addEventListener('online',()=>drain());
if(channel)channel.onmessage=e=>{if(e.data?.scope===scope)refresh().then(()=>drain()).catch(()=>{});};
window.addEventListener('visibilitychange',()=>{if(!document.hidden&&scope)refresh().then(()=>drain()).catch(()=>{});});
async function status(id){
  await ready;const s=scope,n=identity;
  const wanted=id||await read('meta',s);assertCurrent(n);
  let r=wanted?await read('runs',[s,wanted]):null;assertCurrent(n);
  if(id&&!r)fail('搵唔到本輪收據');
  const current=await read('meta',s);assertCurrent(n);
  if(id&&id!==current&&cloud&&navigator.onLine!==false&&r&&!r.receipts[C.DUET_ID]){
    // An earlier 5/5 run may have gained the optional monetary receipt on
    // another device before the owner opened a new round.
    try{const remote=await timeout(cloud.doc(PREFIX+id).get());assertCurrent(n);if(remote.exists)r=await mergeCloud(s,n,remote.data());}catch(e){assertCurrent(n);}
  }
  const p=policy(),live=!wanted||wanted===current;
  const view=live?viewOf(r,p):C.status(r?.closedRoster?{...r,trackers:r.closedRoster,includeDuet:r.closedIncludeDuet}:r);
  return {...view,duetPending:Boolean(r&&live&&C.allowed(p,C.DUET_ID)&&!r.receipts[C.DUET_ID]),createdAt:r?.createdAt??null,syncInfo:msg,scopeType:s?.split(':')[0],conflicts:r?.conflicts||{}};
}
async function ordinary(d,write){
  C.envelope(d);await ready;const s=scope,n=identity;
  if(!s||s.startsWith('unavailable:')||s.startsWith('offline:'))fail('未核實儲存身份');
  const results=await tx(['meta','runs'],write?'readwrite':'readonly',q=>q.get('meta',s,id=>{
    q.get('runs',[s,d.runId],r=>{
      if(!r)fail('本機未有此輪；先同步');
      let changed=false;const rows=d.records.map(input=>{
        try{
          if(id===d.runId)checkOn(policy(),input.trackerId);
          const result=C.evaluate(input,id===d.runId?currentRun(r):r);
          if(result.status!=='ready')return result;
          if(id!==d.runId)fail('只可重讀舊收據，唔可補寫舊輪');
          if(!write)return result;
          const {status:_,...v}=result;v.syncState=signed()?'pending':'staging';
          r.receipts[v.trackerId]=v;changed=true;return {trackerId:v.trackerId,status:'submitted',receipt:v};
        }catch(e){return {trackerId:typeof input?.trackerId==='string'?input.trackerId:null,status:'invalid',error:cleanErr(e)};}
      });
      if(write&&changed)q.put('runs',[s,d.runId],r);q.result(rows);
    });
  }));
  assertCurrent(n);
  if(write){
    await refresh(s,n);ping();
    // A local receipt is durable immediately. Cloud acknowledgement is a
    // separate state; reconnect never appends a second row.
    if(drainJob?.n===n)await drainJob.promise;
    await drain();
    if(!cloud)await refresh(s,n);
    assertCurrent(n);const latest=await read('runs',[s,d.runId]);
    for(const row of results)if(row.receipt){
      const winner=latest?.receipts[row.trackerId];if(winner){
        if(!C.same(row.receipt,winner)){row.status='conflict';row.error='另一裝置已提交不同內容，未覆蓋';}
        if(winner.syncState==='staging'){row.status='invalid';row.error=msg||'本機歷史未確認，收據已保留待補寫';}
        row.receipt=winner;
      }else{row.status='invalid';row.error=C.allowed(policy(),row.trackerId)?'未能確認記錄，請重新讀取':'追蹤已停用';delete row.receipt;}
    }
  }
  return {runId:d.runId,results};
}
// Append in the same legacy money history as the manual Duet editor. Source
// amounts and optional limits are separate from standard model percentages.
function appendDuet(body,record){
  checkOn(C.catalog(body),C.DUET_ID);
  if((body.duet!=null&&(typeof body.duet!=='object'||Array.isArray(body.duet)))||
     (body.duetLogs!=null&&!Array.isArray(body.duetLogs)))fail('原有 Duet 資料格式有變；未寫入');
  const logs=[...(body.duetLogs||[])],old=body.duet||{};
  const weekLimit=old.weekLimit??500,dayLimit=old.dayLimit??75;
  if(!Number.isFinite(weekLimit)||weekLimit<=0||!Number.isFinite(dayLimit)||dayLimit<=0)
    fail('現有 Duet 金額上限無效，請持有人核實');
  if((record.weekLimitUsd!==null&&record.weekLimitUsd!==weekLimit)||
     (record.dayLimitUsd!==null&&record.dayLimitUsd!==dayLimit))
    fail('Duet 額度同現有設定唔一致；唔會改設定');
  const prior=logs.find(l=>l.id===record.recordId||l.clientKey===record.clientKey);
  const t=C.isoTime(record.observedAt);
  if(prior){
    const seen={...record,...prior.observation};
    if(!prior.observation||!C.same(seen,record)||prior.t!==t||
      prior.w!==record.weeklyUsedUsd||prior.wl!==weekLimit||
      (record.dayUsedUsd!==null&&prior.d!==record.dayUsedUsd))fail('Duet 歷史同收據唔一致；未寫入');
    return false;
  }
  // Materialize an earlier editor's summary-only reading if it is real and
  // absent from history, matching the old manual duetHistory() behavior.
  const lastAt=Math.max(old.weekAt||0,old.dayAt||0);
  if(lastAt&&old.logged!==lastAt&&!logs.some(l=>l.t===lastAt))
    logs.push({id:'d'+lastAt,t:lastAt,w:old.week??null,d:old.day??null,dt:old.dayAt??null,r:old.dayResetAt??null,wl:weekLimit,note:''});
  logs.sort((a,b)=>a.t-b.t);
  const latest=logs.at(-1);
  if(latest?.t>=t||lastAt>=t)fail('Duet 已有同時間或較新讀數；唔會倒寫');
  // A missing 24-hour reading neither grants another day nor erases it.
  // Carry earlier values with exactly their original observation/reset time.
  const inherited=record.dayUsedUsd===null;
  const d=inherited?(latest?(latest.d??null):(old.day??null)):record.dayUsedUsd;
  const dt=d===null?null:inherited?(latest?(latest.dt??null):(old.dayAt??null)):t;
  const r=d===null?null:inherited?(latest?(latest.r??null):(old.dayResetAt??null)):record.dayResetAt===null?null:C.isoTime(record.dayResetAt);
  const observation=Object.fromEntries(['trackerId','sourceId','recordId','observedAt','currency','weeklyUsedUsd','dayUsedUsd','weekLimitUsd','dayLimitUsd','dayResetAt','weeklyResetAt','weeklyResetDay','weeklyResetClock'].filter(k=>Object.hasOwn(record,k)).map(k=>[k,record[k]]));
  logs.push({id:record.recordId,clientKey:record.clientKey,t,w:record.weeklyUsedUsd,d,dt,r,wl:weekLimit,note:'AI 協作 · Claude Duet USD',observation});
  const week=logs.filter(l=>l.w!==null&&l.w!==undefined).at(-1);
  body.duetLogs=logs;
  const schedule=C.weeklySchedule(record);
  body.duet={weekLimit,dayLimit,weekDay:3,weekTime:'23:00',...old,...(schedule&&t>=Number(old.weekScheduleObservedAt||0)?{...schedule,weekScheduleObservedAt:t}:{}),
    week:week?.w??null,weekAt:week?.t??null,day:d,dayAt:dt,dayResetAt:r,
    logged:Math.max(week?.t||0,dt||0),at:Math.max(Date.now(),old.at||0)};
  return true;
}
// Owner-confirmed vendor events never enter the offline outbox. A failed check
// cannot create a "pending" receipt or silently degrade into a normal zero.
async function specialRecord(d,input,write,gesture){
  const s=scope,n=identity,id=d.runId,fb=cloud;
  const cached=await read('runs',[s,id]);assertCurrent(n);
  if(!cached)fail('本機未有此輪；先同步');
  if(id===active)checkOn(policy(),input.trackerId);
  const pre=C.evaluate(input,id===active?currentRun(cached):cached);
  if(pre.status!=='ready')return pre;
  if(write&&!gesture)fail(input.trackerId===C.DUET_ID?'Duet 金額必須先預覽再明確確認提交':'廠家歸零必須先預覽再由批量提交掣確認');
  function apply(run,current,body,syncState){
    assertCurrent(n);
    if(!run||!body)fail('未核實原有追蹤資料，未寫入');
    const p=C.catalog(body);if(current===id)checkOn(p,input.trackerId);
    const check=C.evaluate(input,current===id?C.effective(run,p):run);
    if(check.status!=='ready')return {result:check,changed:false};
    if(current!==id)fail('只可記低今輪嘅歸零事件');
    const {status:_,...record}=check;
    const changed=(record.trackerId===C.DUET_ID?appendDuet:appendLog)(body,record); // In-memory copy, including in preview.
    if(!write)return {result:check,changed:false};
    const receipt={...record,syncState}, result={trackerId:record.trackerId,status:'submitted',receipt};
    return {result,changed,record};
  }
  if(fb){
    if(navigator.onLine===false)fail('記錄廠家歸零要連線確認；不會排隊補寫');
    const ref=fb.doc(PREFIX+id),master=fb.doc(DOC),meta=fb.doc(META);
    const outcome=await timeout(ref.firestore.runTransaction(async tr=>{
      assertCurrent(n);
      const [a,b,m]=await Promise.all([tr.get(ref),tr.get(master),tr.get(meta)]);
      if(!a.exists||!b.exists||!m.exists)fail('雲端尚未確認本輪或原始資料');
      const run=a.data(),body=JSON.parse(b.data().json);
      const out=apply(run,m.data().active,body,'synced');
      if(write&&out.record){
        // Include meta in the read set: opening another run invalidates a stale transaction.
        if(out.changed)tr.set(master,{json:JSON.stringify(body),updatedAt:window.QuotaRuntime.firebase().firestore.FieldValue.serverTimestamp()},{merge:true});
        tr.set(ref,{receipts:{[out.record.trackerId]:out.record}},{merge:true});
        run.receipts={...run.receipts,[out.record.trackerId]:out.record};
      }
      return {result:out.result,run};
    }));
    assertCurrent(n);if(write){await mergeCloud(s,n,outcome.run);ping();}
    return outcome.result;
  }
  if(!s?.startsWith('local:')||!navigator.locks)fail('未能核實可安全寫入嘅本機環境');
  const out=await navigator.locks.request(key('quota-tracker-v2-local-v1'),()=>tx(['runs','meta'],write?'readwrite':'readonly',q=>q.get('meta',s,current=>
    q.get('runs',[s,id],run=>{
      const raw=localStorage.getItem(key('quota-tracker-v1'));
      const body=raw&&JSON.parse(raw),v=apply(run,current,body,'local');
      if(write&&v.record){
        // Stable event key recovers a crash between localStorage and IDB without appending twice.
        if(v.changed)localStorage.setItem(key('quota-tracker-v1'),JSON.stringify(body));
        run.receipts[v.record.trackerId]=v.result.receipt;q.put('runs',[s,id],run);
      }
      q.result(v.result);
    }))));
  if(write){await refresh(s,n);ping();window.dispatchEvent(new Event('quota:local-write'));}
  return out;
}
async function process(d,write,allowed=null){
  C.envelope(d);
  const special=r=>r&&typeof r==='object'&&(r.trackerId===C.DUET_ID||Object.hasOwn(r,'vendorFullReset'));
  if(!d.records.some(special))return ordinary(d,write);
  await ready;
  const results=[];
  // Isolate misconfigured/unconfirmed event rows. Successful independent rows
  // can be safely replayed even if one provider's reset was rejected.
  for(const r of d.records){
    try{
      const out=special(r)?await specialRecord(d,r,write,Boolean(allowed?.has(r.trackerId))):(await ordinary({...d,records:[r]},write)).results[0];
      results.push(out);
    }catch(e){results.push({trackerId:typeof r?.trackerId==='string'?r.trackerId:null,status:'invalid',error:cleanErr(e)});}
  }
  return {runId:d.runId,results};
}
let reviewedVendorBatch=null;
const clicked=(e,...ids)=>isAgent&&e instanceof Event&&e.isTrusted&&e.type==='click'&&ids.some(id=>e.currentTarget===document.getElementById(id));
async function previewBatch(d,e){
  const authorised=clicked(e,'agent-json-preview','duet-ai-preview'),n=identity;
  if(!authorised)return process(d,false);
  reviewedVendorBatch=null;
  const copy=structuredClone(d),text=JSON.stringify(copy),out=await process(copy,false);
  const eligible=r=>r.status==='ready'&&(r.vendorFullResetAt||r.trackerId===C.DUET_ID);
  if(isCurrent(n)&&out.results.some(eligible))reviewedVendorBatch={text,n,at:Date.now(),ids:new Set(out.results.filter(eligible).map(r=>r.trackerId))};
  return out;
}
function submitBatch(d,e){
  const copy=structuredClone(d);
  let allowed=null;
  if(clicked(e,'agent-json-submit','duet-ai-submit')){
    const p=reviewedVendorBatch;reviewedVendorBatch=null;
    if(p&&p.n===identity&&Date.now()-p.at<600000&&p.text===JSON.stringify(copy))allowed=p.ids;
  }
  return process(copy,true,allowed);
}
window.quota=Object.freeze({
  listTrackers:async()=>{const st=await status();return st.runId?st.trackers:C.trackers(listSource());},
  getStatus:()=>status(),getReceipt:id=>status(id),getPending:async id=>(await status(id)).pending,
  validate:d=>process(d,false),preview:previewBatch,submit:submitBatch
});
if(isOwner||isAgent)window.addEventListener('DOMContentLoaded',()=>{
  if(isAgent)window.mountQuotaAgent();
  else mountOwner();
  startAgentOnly().catch(e=>{msg=cleanErr(e);doneReady();});
});
function mountOwner(){
  // Separate opt-in control plane; no run is opened until the owner clicks.
  document.title='Quota Tracker · 持有人開輪';
  const main=document.createElement('main');main.id='quota-agent-root';main.className='qa-page qa-owner-page';
  const header=document.createElement('header');header.className='qa-head';
  const label=document.createElement('div');
  const kicker=document.createElement('p');kicker.className='qa-kicker';kicker.textContent='QUOTA TRACKER / OWNER';
  const title=document.createElement('h1');title.textContent='開始一輪額度更新';
  const hint=document.createElement('p');hint.className='qa-intro';hint.textContent='先核對本輪，然後揀繼續或者開下一輪。';
  label.append(kicker,title,hint);
  const home=document.createElement('a'),back=new URL(location.href);back.searchParams.delete('mode');home.href=back.href;home.textContent='返回主頁';home.className='btn ghost';
  header.append(label,home);
  const round=window.QuotaRoundDisplay.roundSummary('owner');
  const summary=document.createElement('p');summary.className='qa-owner-notice';summary.setAttribute('role','status');summary.setAttribute('aria-live','polite');
  const actions=document.createElement('section');actions.className='qa-owner-actions';actions.setAttribute('aria-label','開輪操作');
  const actionText=document.createElement('div');const actionTitle=document.createElement('h2');actionTitle.textContent='下一步';
  const actionHelp=document.createElement('p');actionHelp.textContent='程式只會記錄本輪未完成項目。首次使用請先喺主頁設定追蹤項目及登入。';actionText.append(actionTitle,actionHelp);
  const buttons=document.createElement('div');buttons.className='qa-actions';
  const open=Object.assign(document.createElement('button'),{type:'button',textContent:'開啟／繼續本輪',className:'btn primary'});
  const next=Object.assign(document.createElement('button'),{type:'button',textContent:'開始下一輪',className:'btn primary',hidden:true});
  open.dataset.testid='agent-open-round';next.dataset.testid='agent-new-round';
  const pref=document.createElement('label');pref.className='qa-help';
  const duet=document.createElement('input');duet.id='owner-include-duet';duet.dataset.testid=duet.id;duet.type='checkbox';
  try{duet.checked=localStorage.getItem(key('quota-next-include-duet'))==='yes';}catch{}
  const explanation=document.createElement('span');explanation.textContent=' 新一輪包括 Claude Duet（USD），只計仍有訂閱嘅項目';
  duet.addEventListener('change',()=>{try{localStorage.setItem(key('quota-next-include-duet'),duet.checked?'yes':'no');}catch{}});
  pref.append(duet,explanation);actionText.append(pref);
  buttons.append(open,next);actions.append(actionText,buttons);
  main.append(header,round.panel,actions,summary);document.body.append(main);
  let busy=false;
  async function show(){if(busy)return;const data=await status();if(busy)return;
    round.update(data);
    summary.textContent=data.runId ? (data.complete?'本輪已完成，可以安全開下一輪。':'本輪未完成，請繼續本輪。') : '未有進行中嘅批次。';
    next.hidden=!data.complete;duet.disabled=Boolean(data.duetStopped||!data.settingsKnown||(data.runId&&!data.complete));explanation.textContent=data.duetStopped?' Claude Duet 已停用':' 新一輪包括 Claude Duet（USD）';
    open.textContent=data.complete?'查看本輪':'開啟／繼續本輪';
    open.classList.toggle('primary',!data.complete);
  }
  async function start(force){if(busy)return;busy=true;open.disabled=next.disabled=true;
    try{await ownerStart(force,duet.checked);const u=new URL(location.href);u.searchParams.set('mode','agent');location.assign(u);}
    catch(e){summary.textContent='未能開輪：'+cleanErr(e);busy=false;open.disabled=next.disabled=false;}
  }
  open.onclick=()=>start(false);next.onclick=()=>start(true);
  const showError=e=>{round.update(null,true);summary.textContent=cleanErr(e);};
  window.addEventListener('quota:change',()=>show().catch(showError));show().catch(showError);
}
})();
