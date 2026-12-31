'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const M=require('./manual-sync.js');
const clone=M.copy;
const log=(id,n)=>({id,t:n,s:0,w:n%100,r:null,weeklyReset:false,note:''});
const seed=()=>({version:1,active:'a',appExtension:{untouched:true},trackers:[{id:'a',name:'A',sessionResetAt:null,extra:['must stay'],logs:Array.from({length:253},(_,i)=>({...log('h'+i,i),origin:'legacy '+i}))},{id:'b',name:'B',sessionResetAt:null,logs:[]}]});
const intent=(s,fn)=>{let x=clone(s);fn(x);return M.diff(s,x);};
const p=(w,n,patch,at=n)=>['key'+w+n,{w,n,p:patch,at}];
const base=s=>({state:s,acks:{}});
class Storage{constructor(){this.m=new Map();}get length(){return this.m.size;}key(i){return [...this.m.keys()][i];}setItem(k,v){this.m.set(k,v);}getItem(k){return this.m.get(k)??null;}removeItem(k){this.m.delete(k);}}
function fake(doc){const ref={},store={doc,writes:0,fail:false};store.runTransaction=async fn=>{let pending;
 const r=await fn({get:async k=>({exists:!!store.doc,data:()=>clone(store.doc)}),set:(k,data,opts)=>{assert.deepEqual(opts,{merge:true});pending=data;}});
 if(pending){store.doc={...store.doc,...clone(pending)};store.writes++;}
 if(store.fail){store.fail=false;throw Error('lost ACK, commit on server');}
 return r;};return [store,ref];}
test('253 old log objects + arbitrary unknown fields preserved byte-for-byte during disjoint concurrent appends',()=>{
 const s=seed(),a=intent(s,x=>x.trackers[0].logs.push(log('a1',300))),b=intent(s,x=>x.trackers[0].logs.push({...log('q',301),clientKey:'r:q'}));
 const next=M.apply(M.apply(s,b),a);
 assert.deepEqual(next.trackers[0].logs.slice(0,253),s.trackers[0].logs);
 assert.equal(next.trackers[0].logs.length,255);assert.deepEqual(next.appExtension,s.appExtension);
 assert.equal(next.trackers[0].logs.at(-1).clientKey,'r:q');assert.deepEqual(s,seed());
});
test('manual clear removes only known logs, retains incoming agent log',()=>{
 const s=seed(),other=clone(s);other.trackers[0].logs.push(log('A',500));
 const delta=intent(s,x=>{x.trackers[0].logs=[];});
 assert.deepEqual(M.apply(other,delta).trackers[0].logs.map(l=>l.id),['A']);
});
test('manual stale delete of tracker with incoming logs refuses entire write',()=>{
 const s=seed(),other=clone(s);other.trackers[1].logs.push(log('incoming',12));
 const delta=intent(s,x=>x.trackers.pop());
 assert.throws(()=>M.apply(other,delta),{code:'manual-conflict'});assert.equal(other.trackers.length,2);
});
test('deleted tracker never resurrected by stale tab',()=>{
 const s=seed(),other=clone(s);other.trackers.pop();
 assert.throws(()=>M.apply(other,intent(s,x=>x.trackers[1].logs.push(log('stale',9)))),{code:'manual-conflict'});
});
test('disjoint settings merge without erasing remote updates; differing edits of same field conflict',()=>{
 const s=seed(),other=clone(s);other.trackers[0].name='Remote';other.trackers[0].extension2={x:1};
 const draft=M.apply(other,intent(s,x=>x.trackers[0].warnAt=75));assert.equal(draft.trackers[0].name,'Remote');assert.equal(draft.trackers[0].warnAt,75);
 assert.throws(()=>M.apply(other,intent(s,x=>x.trackers[0].name='Local')),{code:'manual-conflict'});
});
test('lost commit acknowledgement + later user deletes record: retry does not resurrect',async()=>{
 const s=seed(),[store,ref]=fake({json:JSON.stringify(s),otherDocField:'x'});
 const en=[p('A',1,intent(s,x=>x.trackers[0].logs.push(log('x',300))))];
 store.fail=true;await assert.rejects(M.commit(store,ref,s,en,()=>0));
 const after=JSON.parse(store.doc.json);after.trackers[0].logs.pop();store.doc.json=JSON.stringify(after);
 const result=await M.commit(store,ref,s,en,()=>1);
 assert.equal(result.state.trackers[0].logs.length,253);assert.equal(store.writes,1);assert.equal(store.doc.otherDocField,'x');
});
test('inflight transaction captures first edit; second edit remains after first ack and reload',async()=>{
 const s=seed(),[store,ref]=fake({json:JSON.stringify(s)}),persist=new Storage();
 const a=new M.Journal(persist,'uid1','tab1');const a1=clone(s);a1.trackers[1].logs.push(log('A',12));
 a.put(M.diff(s,a1));const first=a.entries();
 const a2=clone(a1);a2.trackers[1].logs.push(log('B',13));a.put(M.diff(a1,a2));
 const one=await M.commit(store,ref,s,first,()=>0);a.ack(one.acks);
 const recover=new M.Journal(persist,'uid1','anotherTab');
 assert.equal(recover.entries().length,1);assert.equal(recover.entries()[0][1].n,2);
 const render=M.rebase(one,recover.entries());
 assert.deepEqual(render.state.trackers[1].logs.map(l=>l.id),['A','B']);
 await M.commit(store,ref,s,recover.entries(),()=>1);recover.ack(store.doc.manualV2Acks);
 assert.equal(recover.entries().length,0);
});
test('account switch blocks mid-transaction writes and isolates journal by user',async()=>{
 const s=seed(),st=new Storage();new M.Journal(st,'uid1','one').put(intent(s,x=>x.active='b'));
 assert.equal(new M.Journal(st,'uid2','two').entries().length,0);
 const [store,ref]=fake({json:JSON.stringify(s)});let checks=0;
 await assert.rejects(M.commit(store,ref,s,[],()=>0,()=>++checks===1),{code:'manual-account'});assert.equal(store.writes,0);
});
test('unreadable legacy JSON / duplicate IDs / incomplete journal fail closed',async()=>{
 const [store,ref]=fake({json:'{ broken'});await assert.rejects(M.commit(store,ref,seed(),[],()=>0),{code:'manual-invalid'});assert.equal(store.writes,0);
 const s=seed();s.trackers[0].logs.push(s.trackers[0].logs[0]);
 assert.throws(()=>M.parseDoc({exists:true,data:()=>({json:JSON.stringify(s)})}),{code:'manual-invalid'});
 assert.throws(()=>M.rebase(base(seed()),[p('a',2,{fields:[],items:[]})]),{code:'manual-invalid'});
});
test('rejects non-atomic cloud instead of blind-set fallback',async()=>{await assert.rejects(M.commit({set(){throw Error('forbidden');}},{},seed(),[],()=>0),{code:'manual-no-transaction'});});
test('volatile journal does not disappear if localStorage is full',()=>{
 const st=new Storage();st.setItem=()=>{throw Error('QuotaExceeded');};
 const j=new M.Journal(st,'uid','a');assert.equal(j.put(intent(seed(),x=>x.active='b')),false);assert.equal(j.entries().length,1);
});
test('editing other fields never changes legacy order or adds package defaults',async()=>{
 const s=seed();delete s.trackers[0].sessionResetAt;s.trackers[0].logs.reverse();
 const [store,ref]=fake({json:JSON.stringify(s)});const change=intent(s,x=>x.trackers[0].name='Changed');
 const out=await M.commit(store,ref,s,[p('a',1,change)],()=>0);
 assert.deepEqual(out.state.trackers[0].logs,s.trackers[0].logs);assert.equal('sessionResetAt' in out.state.trackers[0],false);
});
test('can delete historical sparse rows through a normalizer, but fails when unseen future fields exist',()=>{
 const raw=seed();raw.trackers[0].logs=[{id:'x',t:1,w:0}];
 const shown=clone(raw);shown.trackers[0].logs[0]={...shown.trackers[0].logs[0],s:null,r:null,weeklyReset:false,note:''};
 const d=intent(shown,x=>x.trackers[0].logs=[]);assert.equal(M.apply(raw,d).trackers[0].logs.length,0);
 raw.trackers[0].logs[0].unseen='remote change';assert.throws(()=>M.apply(raw,d),{code:'manual-conflict'});
});
test('test/preview journal cannot acknowledge a production pending intent, even for same mock uid',()=>{
 const st=new Storage(),prod=new M.Journal(st,'uid','writer'),sandbox=new M.Journal(st,'uid','writer','private-preview:');
 prod.put(intent(seed(),x=>x.active='b'));assert.equal(sandbox.entries().length,0);
 sandbox.ack({writer:1});assert.equal(prod.entries().length,1);
});
test('manual pending edit cannot recreate an existing server doc deleted by another device',async()=>{
 const [store,ref]=fake(undefined),s=seed();
 await assert.rejects(M.commit(store,ref,s,[p('a',1,intent(s,x=>x.active='b'))],()=>0,()=>true,false),{code:'manual-conflict'});
 assert.equal(store.writes,0);
});
test('Duet reading: first save adds it, nothing else moves; old data without it gives no change',()=>{
 const s=seed();assert.equal(M.diff(s,clone(s)),null);
 const add=intent(s,x=>{x.duet={week:9.44,at:10};});
 const other=clone(s);other.trackers[0].logs.push(log('q',301));
 const out=M.apply(other,add);
 assert.deepEqual(out.duet,{week:9.44,at:10});assert.deepEqual(out.trackers,other.trackers);assert.deepEqual(out.appExtension,s.appExtension);
});
test('Duet reading: the later save stands whichever device syncs first, and never blocks a tracker edit',()=>{
 const s=seed();s.duet={week:1,at:1};
 const early=intent(s,x=>{x.duet={week:5,at:20};x.trackers[0].name='改名';}),late=intent(s,x=>{x.duet={week:8,at:30};});
 for(const order of [[early,late],[late,early]]){
  const out=order.reduce((x,d)=>M.apply(x,d),s);
  assert.deepEqual(out.duet,{week:8,at:30});assert.equal(out.trackers[0].name,'改名');
 }
});
const rec=(id,t,w)=>({id,t,w,d:null,dt:null,r:null,wl:500,note:''});
test('Duet history: records from two devices join, in time order, whichever syncs first',()=>{
 const s=seed();s.duet={week:1,at:1};s.duetLogs=[rec('x',1,1)];
 const a=intent(s,x=>{x.duetLogs.push(rec('a',20,5));x.duet={week:5,at:20};}),b=intent(s,x=>{x.duetLogs.push(rec('b',30,8));x.duet={week:8,at:30};x.trackers[0].name='改名';});
 for(const order of [[a,b],[b,a]]){
  const out=order.reduce((x,d)=>M.apply(x,d),s);
  assert.deepEqual(out.duetLogs.map(l=>l.id),['x','a','b']);assert.equal(out.duet.week,8);assert.equal(out.trackers[0].name,'改名');
 }
});
test('Duet history: a delete removes only that record; a first save reaches a file that never had one',()=>{
 const s=seed();s.duetLogs=[rec('x',1,1),rec('y',2,2)];
 const del=intent(s,x=>{x.duetLogs=x.duetLogs.filter(l=>l.id!=='x');}),other=clone(s);other.duetLogs.push(rec('z',3,3));
 assert.deepEqual(M.apply(other,del).duetLogs.map(l=>l.id),['y','z']);
 const old=seed(),first=intent(old,x=>{x.duetLogs=[rec('x',1,1)];});
 const out=M.apply(old,first);assert.deepEqual(out.duetLogs,[rec('x',1,1)]);assert.deepEqual(out.trackers,old.trackers);
 assert.deepEqual(M.apply(out,first),out);
});

test('a backwards clock does not strand a complete journal on the next open',async()=>{
 const s=seed(), st=new Storage(), j=new M.Journal(st,'browser','phone');
 const next=clone(s);next.trackers[1].name='first';
 j.put(M.diff(s,next));
 j.put(intent(next,x=>x.trackers[1].name='second'));
 // Simulate packets already on disk from an older app version.
 for(const [k,v] of j.entries())st.setItem(k,JSON.stringify({...v,at:300-v.n*100}));
 const recovered=new M.Journal(st,'browser','newtab'),pending=recovered.entries();
 assert.deepEqual(pending.map(([,v])=>[v.n,v.at]),[[1,200],[2,100]]);
 const [db,ref]=fake({json:JSON.stringify(s)});
 const result=await M.commit(db,ref,s,pending,()=>1);
 assert.equal(result.state.trackers[1].name,'second');
 assert.deepEqual(result.acks,{phone:2});
 await M.commit(db,ref,s,pending,()=>2);
 assert.equal(db.writes,1);
 recovered.ack(result.acks);assert.equal(st.length,0);
});
test('replay keeps unrelated writers interleaved, with deterministic ties and real gaps rejected',()=>{
 const st=new Storage(),j=new M.Journal(st,'browser','tab');
 const add=(w,n,at)=>st.setItem(j.prefix+w+':'+n,JSON.stringify({w,n,at,p:{fields:[],items:[]}}));
 add('a',3,10);add('b',2,50);add('a',1,20);add('b',1,30);add('a',2,40);
 assert.deepEqual(j.entries().map(([,v])=>v.w+v.n),['a1','b1','a2','a3','b2']);
 assert.deepEqual(M.rebase(base(seed()),j.entries()).acks,{a:3,b:2});
 st.removeItem(j.prefix+'a:2');
 assert.throws(()=>M.rebase(base(seed()),j.entries()),{code:'manual-invalid'});
});
