// Muse-compatible entry path, synthetic records only. This exercises the actual
// MCP SDK over HTTP, not Muse's proprietary speech recognizer or hosted service.
import './toronto.mjs';
import assert from 'node:assert/strict';
import {test, type TestContext} from 'node:test';
import {createHash,randomBytes} from 'node:crypto';
import {createServer} from 'node:http';
import {once} from 'node:events';
import type {AddressInfo} from 'node:net';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import type {Firestore} from 'firebase-admin/firestore';
import {createApp} from '../src/app.js';
import {mountAccess} from '../src/access.js';
import {OnTimeStorage,assertAppPath} from '../src/storage.js';
import {emptyData,normalize,visible} from '../../js/records.js';
import {fixtureDatabase} from './storage-memory.js';

const origin='https://pwa.example',callback='https://muse.example/synthetic/callback';
const stamp=Date.parse('2026-12-23T12:00:00Z'),start=Date.parse('2026-12-23T04:45:00Z'),wake=Date.parse('2026-12-23T11:45:00Z');
const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aSYoAAAAASUVORK5CYII=';
type Identity={uid:string;idToken:string;verify:(token:string,checkRevoked?:boolean)=>Promise<{uid:string}>};

async function journey(t:TestContext,source:Firestore,journal:Firestore,identity:Identity) {
  const {uid,idToken,verify}=identity;
  const server=createServer();server.listen(0,'127.0.0.1');await once(server,'listening');
  t.after(async()=>{server.closeAllConnections();await new Promise<void>(resolve=>server.close(()=>resolve()));});
  const base='http://127.0.0.1:'+(server.address() as AddressInfo).port;
  const now=()=>stamp;
  const app=createApp({issuer:base,ownerOrigin:origin,clock:now,
    storage:new OnTimeStorage(source,journal,{now,serverTimestamp:()=>new Date(now())}),
    mountIdentity:app=>mountAccess(app,{db:journal,verifyIdToken:verify,ownerUid:uid,issuer:base,
      consentPage:origin+'/ontime/connect.html',redirectUris:[callback],local:true})});
  server.on('request',app);
  // Native PWA wire document incl a legitimate 1px synthetic photo; no live user.
  const main=source.doc(assertAppPath(uid,'ontime'));
  const seed={...emptyData(),meals:[{id:'sampleMeal',start:start-60000,name:'合成測試',confirmed:true,hasPhoto:true,updatedAt:start}]};
  await main.set({app:'ONTIME',json:JSON.stringify(seed),updatedAt:new Date(start)});
  await source.doc(assertAppPath(uid,'ontime-photo-sampleMeal')).set({data:'data:image/png;base64,'+png});
  const pwaRead=async()=>visible(normalize(JSON.parse((await main.get()).get('json'))));
  const request=(path:string,opts:RequestInit={})=>fetch(base+path,{...opts,redirect:'manual'});
  const owner=(path:string,body?:Record<string,unknown>)=>request(path,{method:body?'POST':'GET',headers:{
    Origin:origin,Authorization:'Bearer '+idToken,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
  const json=async(r:Response,status=200)=>{assert.equal(r.status,status,r.status+' '+new URL(r.url).pathname);return r.json();};
  // Discovery -> DCR -> S256 consent -> exchange, all against the running app.
  const meta=await json(await request('/.well-known/oauth-protected-resource/mcp'));
  assert.equal(meta.resource,base+'/mcp');assert.equal(meta.authorization_servers[0],base+'/');
  const md=await json(await request('/.well-known/oauth-authorization-server'));
  assert.deepEqual(md.code_challenge_methods_supported,['S256']);
  const reg=await json(await request('/register',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({client_name:'Synthetic Muse protocol client',redirect_uris:[callback],token_endpoint_auth_method:'none',grant_types:['authorization_code','refresh_token']})}),201);
  const verifier=randomBytes(48).toString('base64url'),challenge=createHash('sha256').update(verifier).digest('base64url');
  const auth=await request('/authorize?'+new URLSearchParams({client_id:reg.client_id,redirect_uri:callback,response_type:'code',
    code_challenge:challenge,code_challenge_method:'S256',scope:'ontime:read ontime:write',state:'fixture-state',resource:meta.resource}));
  assert.equal(auth.status,302);
  const page=new URL(auth.headers.get('location')!);assert.equal(page.origin+page.pathname,origin+'/ontime/connect.html');
  const pending='/manage/requests/'+new URLSearchParams(page.hash.slice(1)).get('request');
  assert.equal((await json(await owner(pending))).canWrite,true);
  const redirect=new URL((await json(await owner(pending+'/decision',{choice:'write'}))).redirect);
  assert.equal(redirect.origin+redirect.pathname,callback);assert.equal(redirect.searchParams.get('state'),'fixture-state');
  const tokens=await json(await request('/token',{method:'POST',body:new URLSearchParams({grant_type:'authorization_code',client_id:reg.client_id,
    redirect_uri:callback,code_verifier:verifier,code:redirect.searchParams.get('code')!,resource:meta.resource})}));
  const client=new Client({name:'muse-compatible-synthetic-client',version:'1.0'});
  const transport=new StreamableHTTPClientTransport(new URL(meta.resource),{requestInit:{headers:{Authorization:'Bearer '+tokens.access_token}}});
  await client.connect(transport);
  try{
    const tools=(await client.listTools()).tools;assert.equal(tools.length,19);
    for(const name of ['get_now_context','get_timeline','log_wake_up','get_meal_photo','undo_change'])assert.ok(tools.some(x=>x.name===name),name);
    const use=async(name:string,args:Record<string,unknown>={})=>{
      const out=await client.callTool({name,arguments:args});
      const first=(out.content as any[])[0];assert.equal(first.type,'text');return JSON.parse(first.text);
    };
    const ctx=await use('get_now_context');assert.equal(ctx.timezone,'America/Toronto');assert.equal(ctx.active.sleep,null);
    const noStart=await use('log_wake_up',{wake,requestId:'missing-start-0001'});assert.equal(noStart.reason,'needs_sleep_start');
    assert.match(noStart.spokenSummary,/幾點瞓/);assert.equal((await main.get()).get('json'),JSON.stringify(seed));
    assert.equal((await use('log_start_sleep',{at:start,requestId:'begin-sleep-0001'})).status,'committed');
    const args={wake,requestId:'wakeup-0645-0001'},r=await use('log_wake_up',args);
    assert.equal(r.status,'committed');assert.match(r.changeId,/^[0-9a-f]{64}$/);
    assert.equal(r.result.fact.durationMs,7*3600000);assert.deepEqual(r.result.fact.times,{start,end:wake});
    assert.match(r.spokenSummary,/06:45/);assert.ok(r.result.fact.workday);
    assert.deepEqual(await use('log_wake_up',args),r); // retry after lost response, no double recording
    const native=await pwaRead();assert.equal(native.sleeps.length,1);
    assert.equal(native.sleeps[0].id,r.result.fact.id);assert.equal(native.sleeps[0].end,wake);
    // Separately scoped REST token reads the same committed native timeline.
    const reader=await json(await owner('/manage/tokens',{name:'Fixture timeline',mode:'read'}),201);
    const timeline=await json(await request('/api/v1/get_timeline',{method:'POST',headers:{'Content-Type':'application/json',
      Authorization:'Bearer '+reader.token},body:JSON.stringify({from:'2026-12-22',to:'2026-12-23'})}));
    assert.equal(timeline.days.length,2);assert.ok(JSON.stringify(timeline.days).includes(r.result.fact.id));
    const pic=await client.callTool({name:'get_meal_photo',arguments:{mealId:'sampleMeal'}});
    assert.deepEqual((pic.content as any[])[0],{type:'image',mimeType:'image/png',data:png});
    const changes=(await use('list_changes')).items;
    assert.equal(changes.filter((x:any)=>x.changeId===r.changeId).length,1);
    const undo=await use('undo_change',{changeId:r.changeId,requestId:'undo-wakeup-0001'});
    assert.equal(undo.status,'committed');
    const restored=await pwaRead();assert.equal(restored.sleeps.length,1);
    assert.equal(restored.sleeps[0].end??null,null);assert.equal(restored.sleeps[0].start,start);
    assert.equal(restored.meals[0].name,'合成測試');assert.equal((await use('get_now_context')).active.sleep.id,r.result.fact.id);
  }finally{await client.close();}
}

test('Muse-compatible MCP SDK HTTP: owner consent → 06:45 wake → receipt, retry, REST/PWA, photo, undo (offline fixture)',async t=>{
  const uid='fixture-owner';await journey(t,fixtureDatabase(),fixtureDatabase(),{uid,idToken:'fake-identity-local-only',verify:async(token,check)=>{
    assert.equal(check,true);assert.equal(token,'fake-identity-local-only');return{uid};}});
});
const fsHost=process.env.FIRESTORE_EMULATOR_HOST,authHost=process.env.FIREBASE_AUTH_EMULATOR_HOST;
test('Muse protocol journey with Firebase Auth emulator + two independent demo Firestore projects (loopback only)',
  {skip:!fsHost||!authHost,timeout:90_000},async t=>{
    // Never instantiate Admin SDK unless ALL network targets are local emulators.
    const local=/^(?:localhost|127\.0\.0\.1|\[::1\]):[0-9]+$/;assert.match(fsHost!,local);assert.match(authHost!,local);
    const {initializeApp,deleteApp}=await import('firebase-admin/app'),{getAuth}=await import('firebase-admin/auth'),
      {getFirestore}=await import('firebase-admin/firestore');
    const suffix=process.pid+'-'+Date.now();
    const a=initializeApp({projectId:'demo-ontime-ai'},'muse-auth-'+suffix),b=initializeApp({projectId:'demo-ontime-orbit'},'muse-journal-'+suffix);
    const dbA=getFirestore(a),dbB=getFirestore(b),auth=getAuth(a);
    t.after(async()=>{await Promise.all([dbA.terminate(),dbB.terminate()]);await Promise.all([deleteApp(a),deleteApp(b)]);});
    const signUp=await fetch('http://'+authHost+'/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-fixture',
      {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({returnSecureToken:true})});
    assert.equal(signUp.status,200);const account=await signUp.json();assert.ok(account.localId&&account.idToken);
    await journey(t,dbA,dbB,{uid:account.localId,idToken:account.idToken,verify:(token,check)=>auth.verifyIdToken(token,check)});
});
