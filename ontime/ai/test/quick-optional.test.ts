import test from 'node:test';import assert from 'node:assert/strict';
import {runTelegramBridge,telegramUpdate} from '../src/telegram.js';
import {createGeminiMedia} from '../src/quick-media.js';
import {aiAutoPrefsCard} from '../../js/ai-auto-prefs.js';
const NOW=Date.parse('2026-12-23T07:00:00Z'),n=NOW/1000,owner='11022';
function telegramRealistic(){const calls:any[]=[], user={id:+owner,is_bot:false},chat={id:+owner,type:'private'};return {
 calls,user,chat, message:{chat,from:user,date:n,message_id:321,text:'我開工'},
 port:{now:()=>NOW,post:async(path:string,body:any)=>{calls.push({path,body});return {ok:true,status:'needs_confirmation',proposalId:'f'.repeat(64),preview:[{collection:'work',after:{start:NOW}}],spokenSummary:'請先核對'};},file:async(id:string,max:number)=>{calls.push({id,max});return Buffer.from('synthetic image bytes')},upload:async(id:string,bytes:Buffer,requestId:string)=>{calls.push({id,requestId});return {status:'committed',changeId:'c'.repeat(64),spokenSummary:'已附加'};}}};}
test('Telegram bridge is inert by default; no other chat, group, channel or forwarded authority',async()=>{
 await assert.rejects(runTelegramBridge({}),/disabled/);const f=telegramRealistic();
 for(const m of [{...f.message,chat:{id:+owner,type:'group'}},{...f.message,from:{id:1}},{...f.message,forward_origin:{type:'user'}},{...f.message,date:n-660}])assert.equal(await telegramUpdate({update_id:42,message:m},owner,f.port),null);
 assert.deepEqual(f.calls,[]);
});
test('Telegram owner text first produces a visible preview, confirmation uses exact proposal only',async()=>{
 const f=telegramRealistic();const out=await telegramUpdate({update_id:1,message:f.message},owner,f.port);
 assert.equal(f.calls[0].path,'/api/v1/ingest');assert.equal(f.calls[0].body.autoCommit,false);assert.ok(out?.text.includes('start'));
 const data=out!.buttons![0].callback_data;assert.ok(data.length<=64);
 await telegramUpdate({update_id:2,callback_query:{from:f.user,data,message:{chat:f.chat,date:n}}},owner,f.port);
 assert.equal(f.calls[1].path,'/api/v1/proposals/'+('f'.repeat(64))+'/confirm');assert.equal(f.calls[1].body.confirmed,true);
});
test('Telegram never downloads media before one-file consent; messages without original evidence do nothing',async()=>{
 const f=telegramRealistic(),original={...f.message,text:undefined,voice:{file_id:'voice_fixture_id',file_size:15000,mime_type:'audio/ogg'}};
 const p=await telegramUpdate({update_id:3,message:original},owner,f.port);assert.equal(f.calls.length,0);assert.equal(p?.replyTo,321);
 const cb={from:f.user,data:'media:one',message:{date:n,chat:f.chat,reply_to_message:original}};
 const bad=await telegramUpdate({update_id:4,callback_query:{...cb,message:{date:n,chat:f.chat}}},owner,f.port);assert.match(bad!.text,/未下載/);assert.equal(f.calls.length,0);
 await telegramUpdate({update_id:4,callback_query:cb},owner,f.port);assert.equal(f.calls[1].body.mediaConsent,true);assert.equal(f.calls[1].body.autoCommit,false);
 await telegramUpdate({update_id:5,callback_query:cb},owner,f.port);assert.equal(f.calls[3].body.requestId,f.calls[1].body.requestId);
});
test('Telegram upload requires explicit meal, separate click; no media to model',async()=>{
 const f=telegramRealistic(),orig={...f.message,text:undefined,caption:'相片入帳 meal:meal_known',photo:[{file_id:'photo_fixture',file_size:27000}]};
 const p=await telegramUpdate({update_id:6,message:orig},owner,f.port);assert.equal(p!.buttons![0].callback_data,'photo:one');assert.equal(f.calls.length,0);
 await telegramUpdate({update_id:7,callback_query:{from:f.user,data:'photo:one',message:{chat:f.chat,date:n,reply_to_message:orig}}},owner,f.port);assert.equal(f.calls[1].id,'meal_known');assert.equal(f.calls.filter(x=>x.path==='/api/v1/ingest').length,0);
});
function fakeDb(){const store=new Map<string,any>();const ref=(path:string):any=>({path,doc:(id:string)=>ref(path+'/'+id),collection:(id:string)=>ref(path+'/'+id),update:async(data:any)=>store.set(path,{...store.get(path),...data})});return {store,collection:ref,runTransaction:async(fn:any)=>{const todo:Function[]=[];const tx={get:async(ref:any)=>({exists:store.has(ref.path),data:()=>store.get(ref.path)}),create:(r:any,v:any)=>todo.push(()=>store.set(r.path,v)),set:(r:any,v:any)=>todo.push(()=>store.set(r.path,v))};const out=await fn(tx);todo.forEach(x=>x());return out;}};}
test('opt-in external model charges a slot once; cached suggestion does not send bytes twice, daily cap enforced',async()=>{
 const db=fakeDb(), env={ONTIME_GEMINI_KEY:'fixture-only',ONTIME_ENABLE_EXTERNAL_MEDIA:'true',ONTIME_MEDIA_DAILY_LIMIT:'1'};let calls=0;let body='';
 assert.throws(()=>createGeminiMedia(db as any,{...env,ONTIME_MEDIA_DAILY_LIMIT:'0'}));
 const provider=createGeminiMedia(db as any,env,async(u,options)=>{calls++;body=String(options?.body);assert.ok(String(u).startsWith('https://generativelanguage.googleapis.com/'));return Response.json({candidates:[{content:{parts:[{text:'{"kind":"command","text":"我起身"}'}]}}]})})!;
 const session={uid:'fixture-user-private',grantId:'fixture-grant-private',requestId:'receipt_1234'},input={text:'',media:{images:[{mimeType:'image/jpeg',data:'fixture-binary'}]}};
 const one=await provider.interpret(input,session);assert.equal(calls,1);assert.ok(!body.includes(session.uid)&&!body.includes(session.grantId));assert.deepEqual(await provider.interpret(input,session),one);assert.equal(calls,1);
 await assert.rejects(provider.interpret({...input,text:'different'},session),/media_request_reused/);await assert.rejects(provider.interpret(input,{...session,requestId:'receipt_2222'}),/media_daily_cap/);
 assert.ok(!JSON.stringify([...db.store.values()]).includes('fixture-binary'));
});
test('uncertain external failure never repeats a model attempt, no raw vendor error in response',async()=>{
 const db=fakeDb();let calls=0;const p=createGeminiMedia(db as any,{ONTIME_ENABLE_EXTERNAL_MEDIA:'true',ONTIME_MEDIA_DAILY_LIMIT:'2',ONTIME_GEMINI_KEY:'fake'},async()=>{calls++;throw Error('PRIVATE-DIARY-TEXT')})!;
 const k={uid:'fixture-user',requestId:'err_request',grantId:'test'},v={text:'',media:{images:[]}};
 for(let n=0;n<2;n++)await assert.rejects(p.interpret(v,k),/media_attempt_unconfirmed/);assert.equal(calls,1);
});
test('owner prefs UI exposes six independent switches and two mappings; starts unloaded',()=>{
 const s=aiAutoPrefsCard();assert.equal((s.match(/data-q-trigger=/g)??[]).length,6);assert.equal((s.match(/data-q-map=/g)??[]).length,2);assert.ok(s.includes('data-quick-fields hidden disabled'));
});
