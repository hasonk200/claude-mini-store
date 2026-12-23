import test from 'node:test';import assert from 'node:assert/strict';
import express,{type ErrorRequestHandler} from 'express';
import sharp from 'sharp';
import {describeMealPhoto, optionalGeminiVision, normalizeMealImage,canonical64,PhotoError} from '../src/photo-tools.js';
import {mountPhotos} from '../src/photo-route.js';
const img=()=>sharp({create:{width:1400,height:400,channels:3,background:'#be6330'}}).jpeg().withMetadata({orientation:1}).toBuffer();
test('fresh JPEG strips EXIF, fits both limits, rejects truncated or MIME mismatch',async()=>{
 const src=await img();assert.ok((await sharp(src).metadata()).exif);const out=await normalizeMealImage(src,'image/jpeg');
 const m=await sharp(out).metadata();assert.equal(m.width,1280);assert.equal(m.format,'jpeg');assert.equal(m.exif,undefined);assert.ok(out.length<=256*1024);
 for(const [data,t] of [[src,'image/png'],[src.subarray(0,32),'image/jpeg'],[Buffer.alloc(4*1024*1024+1),'image/jpeg']] as const)
    await assert.rejects(normalizeMealImage(data,t),PhotoError);
 assert.throws(()=>canonical64('untrusted@!'),PhotoError);
});
test('no consent or disabled backend: no picture is fetched and no origin is contacted',async()=>{
 let reads=0;const x={uid:'owner',mealId:'fixture',getPhoto:async()=>{reads++;return null}};
 await assert.rejects(describeMealPhoto({...x,consent:false}),{code:'one-photo-consent-required'});
 await assert.rejects(describeMealPhoto({...x,consent:true}),{code:'meal-vision-disabled'});assert.equal(reads,0);
 assert.equal(optionalGeminiVision({}),undefined);
});
test('recognition only suggests with fingerprint; uncertain remains null',async()=>{
 const pic=(await img()).toString('base64');const out=await describeMealPhoto({uid:'u',mealId:'x',consent:true,getPhoto:async(u,id)=>{assert.equal(u,'u'); assert.equal(id,'x');return {mimeType:'image/jpeg',data:pic};},
 identify:async bytes=>{assert.equal((await sharp(Buffer.from(bytes,'base64')).metadata()).exif,undefined);return {name:null};}});
 assert.equal(out.name,null);assert.equal(out.needsConfirmation,true);assert.equal(out.photoSha256.length,64);
});
test('provider seam uses fixed HTTPS destination and only one stripped JPEG; no outbound live call',async()=>{
 const send:typeof fetch=async(url,o)=>{assert.equal(url,'https://generativelanguage.googleapis.com/v1beta/models/gemini-test:generateContent');assert.equal(o?.redirect,'error');
 const input=JSON.parse(o?.body as string);assert.equal(input.contents[0].parts[1].inlineData.data,'AAAA');assert.ok(!String(o?.body).includes('private-user'));
 return Response.json({candidates:[{content:{parts:[{text:'{"name":"炒飯"}'}]}}]});};
 const f=optionalGeminiVision({ONTIME_MEAL_VISION:'gemini',ONTIME_MEAL_VISION_KEY:'test',ONTIME_MEAL_VISION_MODEL:'gemini-test'},send);
 assert.deepEqual(await f?.('AAAA'),{name:'炒飯'});
});
test('binary API scopes, sizes, explicit preview and confirmation; owner-only vision',async()=>{
 let writes=0, confirms=0;const app=express();app.use(express.json({limit:'96kb'}));
 mountPhotos(app,{identify:null,gate:{authenticate:async q=>({uid:'fixture',grantId:'device',scopes:q.get('authorization')==='write'?['ontime:write']:['ontime:read']})},owner:async q=>{if(q.get('authorization')!=='owner')throw new PhotoError(401,'owner');return {uid:'fixture',grantId:'owner',scopes:[]};},
 storage:{readPhoto:async()=>null,attachPhoto:async opts=>{writes++;assert.equal(opts.uid,'fixture');assert.equal(opts.mealId,'meal1');assert.equal(opts.forcePreview,true);return {status:'needs_confirmation',proposalId:'proposal1'};},getProposal:async(_,__,id)=>({op:id==='proposal1'?'upload_photo':'other'}),confirmProposal:async()=>{confirms++;return {status:'committed'};}}});
 app.use(((e:any,_q,r,_n)=>r.status(e.status||500).json({code:e.code})) as ErrorRequestHandler);
 const srv=app.listen(0,'127.0.0.1');await new Promise<void>(r=>srv.once('listening',r));try{
  const port=(srv.address() as any).port,base='http://127.0.0.1:'+port;
  const post=async(path:string,body:Buffer|string,mime:string,auth:string)=>fetch(base+path,{method:'POST',headers:{authorization:auth,'Idempotency-Key':'request-001','Content-Type':mime},body:body as BodyInit});
  for(const [body,mime,auth,status] of [[await img(),'image/jpeg','read',403],[Buffer.from('bad'),'image/jpeg','write',422],[Buffer.alloc(4*1024*1024+1),'image/jpeg','write',413],[Buffer.from('bad'),'text/plain','write',415]] as const)
   assert.equal((await post('/api/v1/upload-photo?mealId=meal1',body,mime,auth)).status,status);
  assert.equal(writes,0);
  const accepted=await post('/api/v1/upload-photo?mealId=meal1&preview=true',await img(),'image/jpeg','write');assert.equal(accepted.status,200);assert.equal((await accepted.json()).status,'needs_confirmation');assert.equal(writes,1);
  const c=await post('/api/v1/upload-photo/confirm',JSON.stringify({proposalId:'proposal1'}),'application/json','write');assert.equal(c.status,200);assert.equal(confirms,1);
  const bad=await post('/api/v1/upload-photo/confirm',JSON.stringify({proposalId:'otherop'}),'application/json','write');assert.equal(bad.status,404);assert.equal(confirms,1);
  assert.equal((await post('/manage/describe-meal-photo','{"mealId":"meal1","consent":true}','application/json','write')).status,401);
  assert.equal((await post('/manage/describe-meal-photo','{"mealId":"meal1","consent":true}','application/json','owner')).status,503);
 }finally{await new Promise<void>(r=>srv.close(()=>r()));}
});
