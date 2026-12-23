// Full phone HTTPS path with production grant verifier, repository, domain, and proposal gate.
// Uses a synthetic PWA owner token/DB by default. Emulator path never falls through to cloud.
import './toronto.mjs';
import assert from 'node:assert/strict';import {test,type TestContext} from 'node:test';
import express from 'express';import {createServer} from 'node:http';import {once} from 'node:events';import type {AddressInfo} from 'node:net';
import type {Firestore} from 'firebase-admin/firestore';
import {createApp} from '../src/app.js';import {mountAccess} from '../src/access.js';import {makeQuickExtension} from '../src/quick-extension.js';
import {quickAwareJson} from '../src/quick-body.js';import {OnTimeStorage,assertAppPath} from '../src/storage.js';import {fixtureDatabase} from './storage-memory.js';import {emptyData} from '../../js/records.js';
const stamp=Date.parse('2026-12-23T11:50:00Z'),wake=Date.parse('2026-12-23T11:45:00Z'),start=wake-7*3600_000;
async function journey(t:TestContext,source:Firestore,journal:Firestore,uid:string,token:string,verify:(s:string,check:boolean)=>Promise<{uid:string}>){
 const origin='https://pwa.example',server=createServer();server.listen(0,'127.0.0.1');await once(server,'listening');const base='http://127.0.0.1:'+(server.address() as AddressInfo).port;
 t.after(async()=>{server.closeAllConnections();await new Promise<void>(ok=>server.close(()=>ok()))});const now=()=>stamp;
 server.on('request',createApp({issuer:base,ownerOrigin:origin,clock:now,storage:new OnTimeStorage(source,journal,{now,serverTimestamp:()=>new Date(stamp)}),
   mountIdentity:app=>mountAccess(app,{db:journal,verifyIdToken:verify,ownerUid:uid,issuer:base,consentPage:origin+'/ontime/connect.html',redirectUris:[],local:true}),extension:makeQuickExtension(undefined,now)}));
 async function req(path:string,b?:any,access=token,status=200,owner=false){const r=await fetch(base+path,{method:b?'POST':'GET',headers:{Authorization:'Bearer '+access,...(owner?{Origin:origin}:{}),...(b?{'Content-Type':'application/json'}:{})},body:b?JSON.stringify(b):undefined});const json=await r.json();assert.equal(r.status,status,path+': '+JSON.stringify(json));return json;}
 const mint=(mode:string)=>req('/manage/tokens',{mode,name:'Synthetic phone '+mode},token,201,true);
 const read=await mint('read'),write=await mint('write'),event=await mint('auto');
 const main=source.doc(assertAppPath(uid,'ontime'));await main.set({app:'ONTIME',json:JSON.stringify({...emptyData(),sleeps:[{id:'sleep-quick',start,end:null,updatedAt:start}]}),updatedAt:new Date(start)});
 async function data(){return JSON.parse((await main.get()).get('json'));}
 const command={text:'我起身喇，6點45',clientNow:stamp,requestId:'quick-life-cycle-0001',autoCommit:true};
 await req('/api/v1/ingest',command,event.token,403);await req('/api/v1/quick',command,read.token,403);
 const r=await req('/api/v1/ingest',command,write.token);assert.equal(r.status,'committed');assert.equal((await data()).sleeps[0].end,wake);assert.match(r.spokenSummary,/7h 00m/);assert.equal((await req('/api/v1/quick',command,write.token)).changeId,r.changeId);
 const undo=await req('/api/v1/ingest',{text:'頭先嗰個錯咗',clientNow:stamp,requestId:'quick-undo-0001',autoCommit:true,previousChangeId:r.changeId},write.token);assert.equal(undo.status,'committed');assert.equal((await data()).sleeps[0].end,null);
 const meal=await req('/api/v1/quick',{text:'我啱啱食飯',clientNow:stamp,requestId:'meal-preview-quick1'},write.token);assert.equal(meal.status,'needs_confirmation');assert.equal((await data()).meals.length,0);
 const conf={requestId:'meal-confirm-quick1',confirmed:true};const ok=await req('/api/v1/proposals/'+meal.proposalId+'/confirm',conf,write.token);assert.equal(ok.status,'committed');assert.equal((await data()).meals.length,1);
 const old=await req('/manage/auto-prefs',undefined,token,200,true);assert.equal(old.prefs.alarm_dismiss,false);
 const e={trigger:'alarm_dismiss',at:stamp,requestId:'device-event-quick01'};
 assert.equal((await req('/api/v1/auto-event',e,event.token)).status,'skipped');await req('/manage/auto-prefs',{prefs:{alarm_dismiss:true}},token,200,true);
 const a=await req('/api/v1/auto-event',e,event.token);assert.equal(a.status,'recorded');assert.equal((await data()).sleeps[0].end,stamp);assert.equal((await data()).sleeps[0].verified,false);assert.equal(a.changeId,undefined);
 assert.deepEqual(await req('/api/v1/auto-event',e,event.token),a);await req('/api/v1/ingest',{text:'今日有咩漏記',clientNow:stamp,requestId:'evening-read-only'},read.token);
 const list=await req('/manage/grants',undefined,token,200,true);const grants=Array.isArray(list)?list:list.grants;assert.ok(Array.isArray(grants));
 const grant=grants.find((x:any)=>x.name==='Synthetic phone auto');assert.ok(grant);const resp=await fetch(base+'/manage/grants/'+grant.id,{method:'DELETE',headers:{Authorization:'Bearer '+token,Origin:origin}});assert.equal(resp.status,204);
 await req('/api/v1/auto-event',e,event.token,401);
}
test('production quick extension: real PAT gate + storage + native OnTime readback + undo/prefs/revoke (isolated memory)',async t=>{
 const id='fixture-identity';await journey(t,fixtureDatabase(),fixtureDatabase(),'quick-owner',id,async(s,check)=>{assert.equal(s,id);assert.equal(check,true);return {uid:'quick-owner'}});
});
const host=process.env.FIRESTORE_EMULATOR_HOST,authHost=process.env.FIREBASE_AUTH_EMULATOR_HOST;
test('phone journey with Firebase Auth and two separate Firestore emulator projects; no live services', {skip:!host||!authHost,timeout:90_000},async t=>{
 const local=/^(127\.0\.0\.1|localhost|\[::1\]):\d+$/;assert.match(host!,local);assert.match(authHost!,local);
 const {initializeApp,deleteApp}=await import('firebase-admin/app'),{getAuth}=await import('firebase-admin/auth'),{getFirestore}=await import('firebase-admin/firestore');
 const seq=process.pid+'-'+Date.now(),a=initializeApp({projectId:'demo-ontime-ai'},'quick-A'+seq),b=initializeApp({projectId:'demo-ontime-quick-journal'},'quick-B'+seq),source=getFirestore(a),journal=getFirestore(b),auth=getAuth(a);
 t.after(async()=>{await Promise.all([source.terminate(),journal.terminate()]);await Promise.all([deleteApp(a),deleteApp(b)]);});
 const rr=await fetch('http://'+authHost+'/identitytoolkit.googleapis.com/v1/accounts:signUp?key=synthetic',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({returnSecureToken:true})});assert.equal(rr.status,200);const account=await rr.json();
 await journey(t,source,journal,account.localId,account.idToken,(s,check)=>auth.verifyIdToken(s,check));
});
test('same size gate holds on normal streams and simulated Gen2 pre-parsed/rawBody requests',async t=>{
 const app=express();app.use((req,r,n)=>{if(req.get('fixture-body')==='yes'){(req as any).rawBody=Buffer.alloc(Number(req.get('raw-count'))||200);req.body={value:'X'.repeat(Number(req.get('parsed-count'))||20)};}n()});app.use(quickAwareJson());app.use((_q,r)=>r.json({ok:true}));
 const server=app.listen(0,'127.0.0.1');await once(server,'listening');t.after(async()=>{server.closeAllConnections();await new Promise<void>(ok=>server.close(()=>ok()));});
 const base='http://127.0.0.1:'+(server.address() as AddressInfo).port;
 async function check(path:string,opts:any,code:number){const r=await fetch(base+path,{method:'POST',headers:{'content-type':'application/json',...opts.h},body:JSON.stringify(opts.b??{})});assert.equal(r.status,code,path);}
 await check('/api/v1/quick',{b:{text:'x'.repeat(110_000)}},200);await check('/api/v1/log_meal',{b:{text:'x'.repeat(110_000)}},413);
 await check('/api/v1/ingest',{b:{text:'x'.repeat(790_000)}},413);await check('/api/v1/ingest',{h:{'fixture-body':'yes','raw-count':'790000'}},413);await check('/api/v1/ingest',{h:{'fixture-body':'yes','parsed-count':'790000'}},413);
 await check('/api/v1/log_meal',{h:{'fixture-body':'yes','parsed-count':'100000'}},413);await check('/api/v1/quick',{h:{'fixture-body':'yes','parsed-count':'140000'}},200);
});
