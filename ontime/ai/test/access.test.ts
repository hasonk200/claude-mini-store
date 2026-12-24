import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import express from 'express';
import type { Firestore } from 'firebase-admin/firestore';
import { accessConfig, mountAccess, requireScopes, READ, WRITE, AUTO } from '../src/access.js';

// Small deterministic Firestore adapter for protocol tests. Under the emulator
// command the identical HTTP tests also run against the real admin/firestore SDK.
function fakeDb() {
  const rows=new Map<string,Record<string,any>>();
  function ref(path:string):any{return {path,get:async()=>({data:()=>rows.get(path)}),
    create:async(v:any)=>{assert.ok(!rows.has(path));rows.set(path,v);},collection:(s:string)=>col(path+'/'+s)};}
  function col(path:string):any{
    return {doc:(id:string)=>ref(path+'/'+id),orderBy:()=>col(path),limit:()=>col(path),get:async()=>({docs:[...rows].filter(([k])=>k.startsWith(path+'/')&&!k.slice(path.length+1).includes('/')).map(([,v])=>({data:()=>v}))})};
  }
  let queue=Promise.resolve();
  return { rows, db:{collection:col,runTransaction:(fn:any)=>{
    const op=queue.then(async()=>{
      const writes:(()=>void)[]=[];
      const value=await fn({get:(r:any)=>r.get(),create:(r:any,v:any)=>writes.push(()=>{assert.ok(!rows.has(r.path));rows.set(r.path,v);}),
        delete:(r:any)=>writes.push(()=>rows.delete(r.path)),update:(r:any,v:any)=>writes.push(()=>rows.set(r.path,{...rows.get(r.path),...v}))});
      for(const w of writes)w();return value;
    });
    queue=op.then(()=>undefined,()=>undefined);return op;
  }} as unknown as Firestore };
}
const origin='https://pwa.example',consentPage=origin+'/ontime/connect.html',callback='https://muse.example/on-time/callback';
test('configuration is owner-specific and refuses path issuers or shared wildcard callbacks',()=>{
  const c={issuer:'https://service.example',consentPage,ownerUid:'synthetic-owner',redirectUris:[callback]};
  assert.equal(accessConfig(c).issuer.href,'https://service.example/');
  for(const patch of [{issuer:'https://service.example/function'},{ownerUid:''},{redirectUris:['https://muse.example/*']},{redirectUris:[callback+'#wrong']},{consentPage:'https://pwa.example/'},{redirectUris:[callback+'?state=1']}])assert.throws(()=>accessConfig({...c,...patch}));
  assert.throws(()=>requireScopes({uid:'s',grantId:'g',name:'auto',scopes:[AUTO]},[WRITE]));
});
async function protocol(t:any,db:Firestore,rows?:Map<string,any>){
  const app=express();app.use(express.json({limit:'64kb'}));
  const server=app.listen(0,'127.0.0.1');await once(server,'listening');
  t.after(async()=>{server.closeAllConnections();await new Promise<void>(resolve=>server.close(()=>resolve()));});
  const base='http://127.0.0.1:'+(server.address() as AddressInfo).port;
  const owner='fixture-owner', service=mountAccess(app,{db,verifyIdToken:async(token,revoked)=>{
    assert.equal(revoked,true);if(token==='demo-id')return{uid:owner};if(token==='demo-other')return{uid:'other'};throw Error('synthetic non-owner token');
  },ownerUid:owner,local:true,consentPage,issuer:base,redirectUris:[callback]});
  app.post('/mcp',async(req,res)=>{const a=await service.authenticate(req,'mcp');res.json(a);});
  app.post('/api/v1/test',async(req,res)=>{const a=await service.authenticate(req,'rest');res.json(a);});
  app.use((e:any,_req:any,res:any,_next:any)=>res.status(e.status||500).json({error:e.code||'unexpected'}));
  const call=(path:string,opts:RequestInit={})=>fetch(base+path,{...opts,redirect:'manual'});
  const admin=(path:string,method='GET',body?:any,token='demo-id',from=origin)=>call(path,{method,headers:{Origin:from,Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
  const discover=await(await call('/.well-known/oauth-protected-resource/mcp')).json();
  assert.equal(discover.resource,base+'/mcp');assert.deepEqual(discover.authorization_servers,[base+'/']);
  const metadata=await(await call('/.well-known/oauth-authorization-server')).json();
  assert.equal(metadata.issuer,base+'/');assert.equal(metadata.authorization_response_iss_parameter_supported,true);assert.deepEqual(metadata.code_challenge_methods_supported,['S256']);assert.deepEqual(metadata.token_endpoint_auth_methods_supported,['none']);
  assert.equal((await admin('/manage/config','GET',undefined,'demo-other')).status,403);
  assert.equal((await admin('/manage/config','GET',undefined,'demo-id','https://not-registered.example')).status,403);
  assert.equal((await admin('/manage/config','GET',undefined,'not-an-id-token')).status,401);
  assert.equal((await(await admin('/manage/config')).json()).mcpUrl,base+'/mcp');
  const register=(uri:string)=>call('/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({client_name:'unverified display name',redirect_uris:[uri],token_endpoint_auth_method:'none',grant_types:['authorization_code','refresh_token']})});
  assert.equal((await register('https://not-registered.example/callback')).status,400);
  const created=await register(callback);assert.equal(created.status,201);const client=await created.json();
  assert.equal(client.client_name,'muse.example');assert.equal(client.client_secret,undefined);
  const verifier='S'.repeat(64),challenge=createHash('sha256').update(verifier).digest('base64url');
  const start=async(scope:string)=>{
    const params=new URLSearchParams({client_id:client.client_id,redirect_uri:callback,
      response_type:'code',code_challenge:challenge,code_challenge_method:'S256',scope,
      state:'fixture-user-state',resource:base+'/mcp'});
    const r=await call('/authorize?'+params.toString());
    assert.equal(r.status,302);const to=new URL(r.headers.get('Location')!);
    assert.equal(to.origin,origin);return new URLSearchParams(to.hash.slice(1)).get('request')!;
  };
  const token=(args:Record<string,string>)=>call('/token',{method:'POST',body:new URLSearchParams({client_id:client.client_id,resource:base+'/mcp',...args})});
  const use=(path:string,bearer:string)=>call(path,{method:'POST',headers:{Authorization:'Bearer '+bearer}});
  const done=async(id:string,choice:string)=>admin('/manage/requests/'+id+'/decision','POST',{choice});
  let id=await start(READ);
  assert.equal((await(await admin('/manage/requests/'+id)).json()).canWrite,false);
  assert.equal((await done(id,'write')).status,400);
  const denied=new URL((await(await done(id,'deny')).json()).redirect);
  assert.equal(denied.searchParams.get('error'),'access_denied');assert.equal(denied.searchParams.get('iss'),base+'/');
  id=await start(READ+' '+WRITE);
  const dest=new URL((await(await done(id,'read')).json()).redirect);
  assert.equal(dest.origin,'https://muse.example');assert.equal(dest.searchParams.get('iss'),base+'/');assert.equal(dest.searchParams.get('state'),'fixture-user-state');
  assert.equal((await done(id,'read')).status,404);
  const exchange={grant_type:'authorization_code',code_verifier:verifier,redirect_uri:callback,code:dest.searchParams.get('code')!};
  assert.equal((await token({...exchange,code_verifier:'T'.repeat(64)})).status,400);
  const first=await token(exchange);assert.equal(first.status,200);const oauth=await first.json();assert.deepEqual(oauth.scope,READ);
  assert.equal((await token(exchange)).status,400);
  assert.deepEqual((await(await use('/mcp',oauth.access_token)).json()).scopes,[READ]);
  assert.equal((await use('/api/v1/test',oauth.access_token)).status,401);
  const rotated=await token({grant_type:'refresh_token',refresh_token:oauth.refresh_token});assert.equal(rotated.status,200);
  const next=await rotated.json();assert.notEqual(oauth.refresh_token,next.refresh_token);
  assert.equal((await token({grant_type:'refresh_token',refresh_token:oauth.refresh_token})).status,400);
  assert.equal((await use('/mcp',next.access_token)).status,401);
  const minted=await admin('/manage/tokens','POST',{mode:'auto',name:'Own macro'});assert.equal(minted.status,201);const m=await minted.json();
  const actor=await(await use('/api/v1/test',m.token)).json();assert.equal(actor.uid,owner);assert.equal(actor.grantId,m.id);assert.deepEqual(actor.scopes,[AUTO]);
  assert.equal((await use('/mcp',m.token)).status,401);
  const directory=await(await admin('/manage/grants')).json();assert.ok(directory.grants.some((g:any)=>g.id===m.id));
  assert.ok(!JSON.stringify(directory).includes(m.token));
  if(rows){const serialized=JSON.stringify([...rows]);for(const secret of [m.token,oauth.refresh_token,oauth.access_token,next.refresh_token,exchange.code])assert.ok(!serialized.includes(secret));}
  assert.equal((await admin('/manage/grants/'+m.id,'DELETE')).status,204);
  assert.equal((await use('/api/v1/test',m.token)).status,401);
}
test('HTTP MCP authorization-code + consent + refresh rotation and REST scope/revoke round trip (in-memory fixtures)',async t=>{
  const {db,rows}=fakeDb();await protocol(t,db,rows);
});
const emulator=process.env.FIRESTORE_EMULATOR_HOST;
test('same end-to-end authorization flow against Firestore Emulator (never real database)',{skip:!emulator},async t=>{
  assert.match(emulator!,/^(127\.0\.0\.1|localhost|\[::1\]):\d+$/);
  const {initializeApp,deleteApp}=await import('firebase-admin/app'),{getFirestore}=await import('firebase-admin/firestore');
  const fb=initializeApp({projectId:'demo-ontime-ai'},'ontime-auth-test-'+process.pid);
  t.after(()=>deleteApp(fb));await protocol(t,getFirestore(fb));
});

