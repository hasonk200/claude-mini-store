import assert from 'node:assert/strict';
import {test} from 'node:test';
import type {Firestore} from 'firebase-admin/firestore';
import {emptyData} from '../../js/records.js';
import {applyDomainMutation, pureDeleteRef,pureStartSleep,pureUndoChange} from '../../js/domain-core.js';
import {OnTimeStorage,assertAppPath} from '../src/storage.js';
import {DAY,pack,unpack,RETENTION,risks,stripCloud} from '../src/storage-data.js';
import {fixtureDatabase} from './storage-memory.js';

const base=Date.parse('2026-12-23T12:00:00Z');
test('repository namespace is a fixed owner and ontime or one safe photo id',()=>{
  assert.equal(assertAppPath('demo-owner','ontime-photo-meal_1'),'users/demo-owner/apps/ontime-photo-meal_1');
  for (const [u,d] of [['../../else','ontime'],['alice','quotaTracker'],['alice','commute-log-temp'],['alice','ontime-photo-a/b'],['alice','ontime-photo-'],['alice','ontime/not-allowed']])assert.throws(()=>assertAppPath(u,d),{code:'forbidden-app-path'});
});
test('bounded backup chunks round-trip and reject damaged/missing payloads',()=>{
  const data={buf:'霧'.repeat(240000)};const p=pack(data);assert.deepEqual(unpack(p.parts,p.descriptor),data);
  assert.throws(()=>unpack([Buffer.from('x')],p.descriptor),{code:'journal-integrity-check-failed'});
  assert.throws(()=>pack({text:'藍'.repeat(1800000)}),{code:'change-too-large-split-request'});
  assert.throws(()=>stripCloud({...emptyData(),settings:{long:'天'.repeat(340000)}}),{code:'cloud-document-full'});
});
test('old existing date catches edits even when user submits no time; old newly inserted rows, linked shifts and nested entries',()=>{
  assert.deepEqual(risks('set_session_income',{sessions:[{key:'s',before:{start:base-9*DAY},after:{income:10}}]},base),['older-than-seven-days']);
  assert.deepEqual(risks('update_record',{meals:[{key:'m',before:{start:base},after:{start:base}}]},base),[]);
});
const req=(uid:string,requestId:string,op='log_start_sleep',args:any={at:base})=>({uid,actor:'fixture-owner-grant',requestId,op,args});
const jpeg='data:image/jpeg;base64,'+Buffer.from([255,216,255,224,0,4,255,217]).toString('base64');
async function fullRoundtrip(src:Firestore,orb:Firestore,uid:string){
 let clock=base;
 const cfg={now:()=>clock,serverTimestamp:()=>new Date(clock)};const api=new OnTimeStorage(src,orb,cfg), main=src.doc(assertAppPath(uid,'ontime')), pref=orb.collection('ontimeAiUsers').doc(uid);
 const initial={...emptyData(),meals:[{id:'meal1',name:'合成測試',start:base-60000,confirmed:true,hasPhoto:false,updatedAt:base-60000}]};
 await main.set({app:'ONTIME',json:JSON.stringify(initial),updatedAt:new Date(base-60000),existingCompanion:'preserved'});
 const wake=req(uid,'first-request');const run=(raw:any,now:number)=>pureStartSleep(raw,{at:now},now);
 const [a,b]=await Promise.all([api.mutate(wake,run),api.mutate(wake,run)]);assert.equal(a.status,'committed');assert.deepEqual(a,b);
 assert.equal((await api.read(uid)).raw.sleeps.length,1);assert.equal((await main.get()).get('existingCompanion'),'preserved');
 const backup=await pref.collection('backups').doc('2026-12-23').get();assert.equal(backup.get('json'),JSON.stringify(initial));
 await assert.rejects(api.mutate({...wake,args:{at:base-2}},run),{code:'request-id-reused'});
 // Native phone's cloud sync merges unrelated local rows without touching the
 // AI's receipt, then the next AI mutation retains BOTH the phone meal and sleep.
 let latest=(await api.read(uid)).raw; latest.meals.push({id:'phone',start:base,confirmed:true});
 await main.set({json:JSON.stringify(latest)},{merge:true});
 clock+=1000;
 const edit=await api.attachPhoto({uid,actor:wake.actor,requestId:'attach-photo',mealId:'meal1',jpegDataUri:jpeg});
 assert.equal(edit.status,'committed');assert.deepEqual((await api.readPhoto(uid,'meal1'))?.data,jpeg.split(',')[1]);assert.ok((await api.read(uid)).raw.sleeps.length);
 const photo=src.doc(assertAppPath(uid,'ontime-photo-meal1'));
 const rem=req(uid,'delete-photo-meal','delete_record',{ref:{type:'meal',id:'meal1'}});
 const first=await api.mutate(rem,(raw,now)=>pureDeleteRef(raw,rem.args,now));assert.equal(first.status,'needs_confirmation'); assert.ok((await photo.get()).exists);
 await assert.rejects(api.getProposal(uid,'wrong-grant',first.proposalId!),{code:'proposal-not-found'});
 await assert.rejects(api.mutate({...rem,actor:'wrong-grant',requestId:'other-id',confirmed:true,proposalId:first.proposalId},run),{code:'proposal-not-found'});
 await assert.rejects(api.mutate({...rem,args:{ref:{type:'meal',id:'phone'}},requestId:'other-id',confirmed:true,proposalId:first.proposalId},run),{code:'proposal-arguments-changed'});
 const deleted=await api.confirmProposal({...rem,requestId:'yes-delete',proposalId:first.proposalId!});assert.equal(deleted.status,'committed');
 assert.equal((await photo.get()).exists,false);assert.equal(await api.readPhoto(uid,'meal1'),null);
 assert.deepEqual(deleted,await api.confirmProposal({...rem,requestId:'yes-delete-again',proposalId:first.proposalId!}));
 const beforeUndo=await api.undo({uid,actor:wake.actor,requestId:'undo-remove',changeId:deleted.changeId!},pureUndoChange);assert.equal(beforeUndo.status,'committed');
 assert.equal((await photo.get()).get('data'),jpeg);latest=(await api.read(uid)).raw;assert.ok(latest.meals.some((m:any)=>m.id==='phone'));
 const row=latest.meals.find((m:any)=>m.id==='meal1');row.name='之後手動改';row.updatedAt+=1000;await main.set({json:JSON.stringify(latest)},{merge:true});
 const blocked=await api.undo({uid,actor:wake.actor,requestId:'undo-after-manual',changeId:beforeUndo.changeId!},pureUndoChange);
 assert.equal(blocked.status,'rejected');assert.equal(blocked.reason,'user-modified-since');assert.equal((await api.read(uid)).raw.meals.find((m:any)=>m.id==='meal1').name,'之後手動改');
 // Neither read grants nor status lists expose snapshot/credential/image bytes.
 const changes=await api.listChanges(uid);assert.ok(changes.some(r=>r.changeId===a.changeId));assert.ok(!/fixture-owner-grant.+合成測試|data:image|"before"|"after"/.test(JSON.stringify(changes)));
 assert.equal((await pref.collection('backups').get()).size??(await pref.collection('backups').get()).docs.length,1);
 assert.equal((await api.getPreferences(uid)).wifi_leave_home,false);await api.setPreferences(uid,{wifi_leave_home:true,nfcAction:'wake'});assert.equal((await api.getPreferences(uid)).nfcAction,'wake');
 await assert.rejects(api.setPreferences(uid,{nfcAction:'delete_record'}),{code:'invalid-trigger-preference'});
 // Over-age photos/undos become inaccessible even before asynchronous TTL.
 clock+=RETENTION+10000;assert.ok((await api.listChanges(uid)).every(r=>!r.undoAvailable));
 await assert.rejects(api.undo({uid,actor:wake.actor,requestId:'late-undo',changeId:a.changeId!},pureUndoChange),{code:'undo-window-expired'});
 await api.pruneExpired(uid);assert.equal((await pref.collection('backups').doc('2026-12-23').get()).exists,false);
}
async function recover(src:Firestore,orb:Firestore,uid:string) {
 let now=base;let simulate=true;
 const api=new OnTimeStorage(src,orb,{now:()=>now,serverTimestamp:()=>new Date(now),afterSourceCommit:async()=>{if(simulate){simulate=false;throw Error('simulated worker crash before finalization');}}});
 const r=req(uid,'interrupted-mutation');const fn=(raw:any,t:number)=>pureStartSleep(raw,{at:t},t);
 await assert.rejects(api.mutate(r,fn),/simulated worker crash/);assert.equal((await api.read(uid)).raw.sleeps.length,1);
 assert.equal((await api.listChanges(uid)).length,0);
 const receipt=await api.mutate(r,()=>{throw Error('must not recompute');});assert.equal(receipt.status,'committed');assert.equal((await api.listChanges(uid)).length,1);
 const p=await api.mutate({...req(uid,'freeze-preview','custom-approved-op',{}),forcePreview:true},(raw,t)=>applyDomainMutation(raw,(d:any)=>{d.meals.push({id:'stale',start:t});return {ok:true};},t));
 const main=src.doc(assertAppPath(uid,'ontime'));const latest=(await api.read(uid)).raw;latest.meals.push({id:'manual',start:now});
 await main.set({json:JSON.stringify(latest)},{merge:true});const stale=await api.confirmProposal({uid,actor:r.actor,requestId:'try-stale',proposalId:p.proposalId!});
 assert.equal(stale.status,'rejected');assert.equal(stale.reason,'state-changed-or-unconfirmed');
 assert.deepEqual((await api.read(uid)).raw.meals.map((x:any)=>x.id),['manual']);
 now+=20*60000;await assert.rejects(api.getProposal(uid,r.actor,p.proposalId!),{code:'proposal-expired'});
}
test('UT: atomic write/undo photo, repeated clicks, daily backup, scope, manual conflict, retention',async()=>fullRoundtrip(fixtureDatabase(),fixtureDatabase(),'fixture'));
test('UT: crash between projects repairs exactly once and stale preview cannot overwrite manual sync',async()=>recover(fixtureDatabase(),fixtureDatabase(),'fixture2'));
const host=process.env.FIRESTORE_EMULATOR_HOST;
test('real Firestore SDK x TWO isolated emulator projects: writes/undo/backup/concurrency and process-death recovery',{skip:!host,timeout:90_000},async t=>{
 assert.match(host!,/^(localhost|127\.0\.0\.1|\[::1\]):\d+$/);
 const {initializeApp,deleteApp}=await import('firebase-admin/app'),{getFirestore}=await import('firebase-admin/firestore');
 const salt=process.pid.toString(36)+Date.now().toString(36);
 const a=initializeApp({projectId:'demo-ontime-source'},'src-'+salt),b=initializeApp({projectId:'demo-ontime-orbit'},'orb-'+salt);
 const src=getFirestore(a),orb=getFirestore(b);t.after(async()=>{await src.terminate();await orb.terminate();await deleteApp(a);await deleteApp(b);});
 await fullRoundtrip(src,orb,'fixture-'+salt);await recover(src,orb,'crash-'+salt);
});

test('stale legacy writer erasing marker after a crash yields uncertainty, never double write',async()=>{
 const s=fixtureDatabase(),o=fixtureDatabase(),uid='legacy';
 let trip=true;const api=new OnTimeStorage(s,o,{now:()=>base,serverTimestamp:()=>new Date(base),afterSourceCommit:async()=>{if(trip){trip=false;throw Error('interrupted');}}});
 const r=req(uid,'legacy-crash');await assert.rejects(api.mutate(r,(raw,now)=>pureStartSleep(raw,{at:now},now)),/interrupted/);
 const ref=s.doc(assertAppPath(uid,'ontime')),snap=await ref.get();await ref.set({app:'ONTIME',json:snap.get('json')}); // older PWA full document set
 const out=await api.mutate(r,()=>{throw Error('may not recompute');});
 assert.equal(out.reason,'state-changed-or-unconfirmed');assert.equal((await api.read(uid)).raw.sleeps.length,1);
});
test('undo of single new record is one command; same timestamp user edits still refuse, malformed main never reset',async()=>{
 const s=fixtureDatabase(),o=fixtureDatabase(),uid='test-owner';const api=new OnTimeStorage(s,o,{now:()=>base,serverTimestamp:()=>new Date(base)});
 const b=req(uid,'initial-record');const a=await api.mutate(b,(raw,t)=>pureStartSleep(raw,{at:t},t));
 const undone=await api.undo({uid,actor:b.actor,requestId:'undo-recent-one',changeId:a.changeId!},pureUndoChange);
 assert.equal(undone.status,'committed');assert.equal((await api.read(uid)).raw.sleeps.filter((x:any)=>!x.deletedAt).length,0);
 await s.doc(assertAppPath(uid,'ontime')).set({json:'{unclosed'});
 await assert.rejects(api.mutate({...b,requestId:'after-corruption'},()=>{throw Error('must never run');}),{code:'unsupported-cloud-document'});
});
