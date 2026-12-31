/* v1-compatible, intent-based synchronisation for the existing human editor.
 * The old JSON field and all unrecognised fields are kept. We journal only
 * deliberate edits, then rebase those edits on the LATEST JSON in a transaction.
 * Acknowledgements are metadata beside json; they are not part of a backup.
 */
(function(g,f){const x=f();if(typeof module!=='undefined'&&module.exports)module.exports=x;else g.QuotaManualSync=x;})(globalThis,()=>{
  'use strict';
  const copy=x=>x===undefined?undefined:JSON.parse(JSON.stringify(x));
  const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
  const unsafe=k=>['__proto__','constructor','prototype'].includes(k);
  const same=(a,b)=>{
    if(a===b)return true;
    if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
    const ka=Object.keys(a),kb=Object.keys(b);return ka.length===kb.length&&ka.every(k=>own(b,k)&&same(a[k],b[k]));
  };
  function fail(message,code='manual-conflict'){const e=new Error(message);e.code=code;throw e;}
  function indexed(a) {
    if(!Array.isArray(a))fail('Invalid v1 list','manual-invalid');
    const m=new Map();
    for(const item of a){if(!item||typeof item!=='object'||typeof item.id!=='string'||!item.id||m.has(item.id))fail('Invalid or duplicate v1 ID; no cloud write','manual-invalid');m.set(item.id,item);}
    return m;
  }
  function changes(a,b,omit){
    const result=[];
    for(const k of new Set([...Object.keys(a),...Object.keys(b)])){
      if(omit.includes(k)||unsafe(k)||same(a[k],b[k]))continue;
      result.push({k,...(own(a,k)?{from:copy(a[k])}:{}),...(own(b,k)?{to:copy(b[k])}:{})});
    }return result;
  }
  function listDiff(a,b,sub){
    const left=indexed(a),right=indexed(b);const out=[];
    for(const [id,v] of left)if(!right.has(id))out.push({id,drop:copy(v)});
    for(const [id,v] of right){
      if(!left.has(id)){out.push({id,add:copy(v)});continue;}
      const prev=left.get(id);
      const fields=changes(prev,v,sub?['id',sub,'sessionResetAt']:['id']);
      const edits=sub?listDiff(prev[sub]||[],v[sub]||[],null):[];
      if(fields.length||edits.length)out.push({id,fields,edits});
    }
    return out;
  }
  function diff(a,b){
    const fields=changes(a,b,['trackers']);
    const items=listDiff(a.trackers,b.trackers,'logs');
    return fields.length||items.length?{fields,items}:null;
  }
  function mergeRecords(now,from,to){
    const map=l=>new Map((Array.isArray(l)?l:[]).filter(x=>x&&typeof x.id==='string'&&x.id).map(x=>[x.id,x]));
    const out=map(now),was=map(from),next=map(to);
    for(const id of was.keys())if(!next.has(id))out.delete(id);
    for(const [id,v] of next)if(!same(was.get(id),v))out.set(id,copy(v));
    return [...out.values()].sort((a,b)=>a.t-b.t);
  }
  function fields(dest,list){
    for(const d of list){
      if(unsafe(d.k))fail('Unsafe field','manual-invalid');
      const now=dest[d.k];
      if(same(now,d.to))continue;
      // Duet's limits and latest reading: two devices never block each other, the later save stands.
      if(d.k==='duet'){
        const flip=!!d.from?.stopped!==!!d.to?.stopped;
        if(flip){dest.duet={...copy(now||d.to),stopped:d.to.stopped,at:Math.max(now?.at||0,d.to.at||0)};continue;}
        if(own(d,'to')&&!now?.stopped&&!((now?.at||0)>(d.to.at||0))){
          dest.duet=copy(d.to);if(own(now||{},'stopped'))dest.duet.stopped=now.stopped;
        }
        continue;
      }
      // Its history is a list of records: add, change and remove only the ones this device touched.
      if(d.k==='duetLogs'){if(dest.duet?.stopped)continue;dest.duetLogs=mergeRecords(now,d.from,d.to);continue;}
      // Active view is intentionally last local selection. All other edits to
      // the same field must be reconciled instead of destroying remote work.
      if(d.k!=='active' && !same(now,d.from))fail('Concurrent edit: '+d.k);
      if(own(d,'to'))dest[d.k]=copy(d.to);else delete dest[d.k];
    }
  }
  function resetFromLogs(t){
    let r=null;
    for(const l of t.logs){if(l.weeklyReset&&l.vendorFullResetAt)r=null;else if(l.r!=null)r=l.r;else if(l.s!=null&&r!=null&&l.t>=r)r=null;}
    t.sessionResetAt=r;
  }
  // Old files may omit optional defaults introduced by the UI normalizer.
  // Check every field actually present remotely (including unknown fields).
  function dropMatches(raw,observed){
    if(raw===observed)return true;
    if(!raw||!observed||typeof raw!=='object'||typeof observed!=='object')return false;
    if(Array.isArray(raw)){
      if(!Array.isArray(observed)||raw.length!==observed.length)return false;
      // The screen sorts logs by time; ordering alone must not block a delete.
      if(raw.every(v=>v&&v.id)&&observed.every(v=>v&&v.id)){
        const o=indexed(observed);return raw.every(v=>o.has(v.id)&&dropMatches(v,o.get(v.id)));
      }
    }
    return Object.keys(raw).every(k=>own(observed,k)&&dropMatches(raw[k],observed[k]));
  }
  function listApply(current,edits,sub){
    const m=indexed(current);
    for(const e of edits){const v=m.get(e.id);
      if(own(e,'drop')){
        if(!v)continue;
        // Never let an old "delete tracker" erase records arriving during debounce.
        if(!dropMatches(v,e.drop))fail('Concurrent edit to a removed '+(sub?'tracker':'log'));
        m.delete(e.id);
      }else if(own(e,'add')){
        if(v&&!same(v,e.add))fail('Conflicting ID: '+e.id);
        if(!v)m.set(e.id,copy(e.add));
      }else{
        if(!v)fail('Edited '+(sub?'tracker':'record')+' no longer exists');
        fields(v,e.fields);
        if(sub&&e.edits.length&&!v.stopped){
          v[sub]=listApply(v[sub]||[],e.edits,null).sort((a,b)=>a.t-b.t);resetFromLogs(v);
        }
      }
    }return [...m.values()];
  }
  function apply(state,p){
    const x=copy(state);fields(x,p.fields);x.trackers=listApply(x.trackers,p.items,'logs');
    if(!x.trackers.length)fail('Refusing empty tracker state');
    if(!x.trackers.some(t=>t.id===x.active))x.active=x.trackers[0].id;
    return x;
  }
  function parseDoc(snap){
    if(!snap.exists)return null;const d=snap.data();
    if(!d||typeof d.json!=='string')fail('Existing quota data not readable; no write','manual-invalid');
    let x;try{x=JSON.parse(d.json);}catch{fail('Existing quota JSON not readable; no write','manual-invalid');}
    indexed(x.trackers);for(const t of x.trackers)indexed(t.logs||[]);
    const a=d.manualV2Acks||{};
    for(const [k,v] of Object.entries(a))if(unsafe(k)||!Number.isSafeInteger(v)||v<0)fail('Invalid sync metadata','manual-invalid');
    return {state:x,acks:{...a}};
  }
  const PREFIX='quota-manual-v2:';
  class Journal {
    constructor(storage,scope,writer,namespace=PREFIX){
      this.st=storage;this.scope=scope;this.prefix=namespace+encodeURIComponent(scope)+':';this.writer=writer;this.seq=0;this.volatile=new Map();
    }
    put(p){
      if(!p)return;
      const packet={w:this.writer,n:++this.seq,at:Date.now(),p};
      const k=this.prefix+this.writer+':'+packet.n;this.volatile.set(k,packet);
      // Retain and flush in-memory if storage quota exceeded. Caller may warn.
      try{this.st.setItem(k,JSON.stringify(packet));return true;}catch{return false;}
    }
    entries(){
      const out=new Map(this.volatile);
      for(let i=0;i<this.st.length;i++){
        const k=this.st.key(i);if(!k||!k.startsWith(this.prefix))continue;
        let v;try{v=JSON.parse(this.st.getItem(k));}catch{fail('Journal not readable; no write','manual-invalid');}
        if(!v||typeof v.w!=='string'||unsafe(v.w)||!Number.isSafeInteger(v.n)||v.n<1||!v.p)fail('Invalid journal entry','manual-invalid');
        out.set(k,v);
      }
      // Sequence numbers are authoritative within a writer. A clock correction
      // can otherwise put n+1 before n, even in an already persisted journal.
      // Clamp only the sorting key, preserving raw timestamps and interleaving
      // independent writers as before when their clocks are monotonic.
      const last=new Map();
      return [...out.entries()].sort((a,b)=>a[1].n-b[1].n).map(entry=>{
        const {w,at}=entry[1];
        if(!Number.isFinite(at))fail('Invalid journal timestamp','manual-invalid');
        const time=Math.max(last.get(w)??at,at);
        last.set(w,time);
        return {time,entry};
      }).sort((a,b)=>a.time-b.time||a.entry[1].w.localeCompare(b.entry[1].w)||a.entry[1].n-b.entry[1].n)
        .map(x=>x.entry);
    }
    ack(map){
      for(const [k,v] of this.entries())if((map[v.w]||0)>=v.n){this.volatile.delete(k);this.st.removeItem(k);}
    }
  }
  function rebase(base,entries){
    let state=base.state;const acks={...base.acks};let dirty=false;
    for(const [,v] of entries){if((acks[v.w]||0)>=v.n)continue;
      // One writer's journals are monotonically ordered. Reject a gap rather
      // than skipping a missing intent and marking a later intent committed.
      if(v.n!==(acks[v.w]||0)+1)fail('Incomplete pending journal','manual-invalid');
      state=apply(state,v.p);acks[v.w]=v.n;dirty=true;
    }return {state,acks,dirty};
  }
  async function commit(db,ref,seed,entries,stamp,stillCurrent=()=>true,allowCreate=true){
    if(!db||typeof db.runTransaction!=='function')fail('No atomic backend','manual-no-transaction');
    return db.runTransaction(async t=>{
      if(!stillCurrent())fail('Account changed','manual-account');
      const snap=await t.get(ref);
      if(!stillCurrent())fail('Account changed','manual-account');
      if(!snap.exists&&!allowCreate)fail('Remote document disappeared; refusing to restore a stale snapshot');
      const prior=parseDoc(snap)||{state:copy(seed),acks:{}};
      const out=rebase(prior,entries);
      if(out.dirty||!snap.exists)t.set(ref,{json:JSON.stringify(out.state),manualV2Acks:out.acks,updatedAt:stamp()},{merge:true});
      return out;
    });
  }
  return Object.freeze({copy,same,diff,apply,parseDoc,Journal,rebase,commit,PREFIX});
});
