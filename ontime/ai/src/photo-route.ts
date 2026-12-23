import express, {type Express,type Request,type RequestHandler} from 'express';
import {describeMealPhoto, optionalGeminiVision, normalizeMealImage, uploadLimit, PhotoError, type VisionProvider, type MealPhoto} from './photo-tools.js';
type Principal={uid:string;grantId:string;scopes:string[]};
type Storage = {
  readPhoto(uid:string,id:string):Promise<MealPhoto|null>;
  attachPhoto(opts:{uid:string;actor:string;requestId:string;mealId:string;jpegDataUri:string;forcePreview?:boolean}):Promise<unknown>;
  confirmProposal(opts:{uid:string;actor:string;requestId:string;proposalId:string}):Promise<unknown>;
  getProposal(uid:string,actor:string,id:string):Promise<{op?:unknown}|null>;
};
type Hooks={gate:{authenticate(q:Request,aud:'rest'):Promise<Principal>};owner(q:Request):Promise<Principal>;storage:Storage;identify?:VisionProvider|null};
const validId=(x:unknown):x is string=>typeof x==='string'&&/^[a-zA-Z\d_-]{1,128}$/.test(x);
const idempotency=(x:unknown):x is string=>typeof x==='string'&&/^[a-zA-Z\d_-]{8,96}$/.test(x);
function deny(s:number,c:string):never{throw new PhotoError(s,c);}
const authPhoto=(gate:Hooks['gate']):RequestHandler=>async(q,r,next)=>{
  try{const a=await gate.authenticate(q,'rest');if(!a.scopes.includes('ontime:write'))deny(403,'insufficient_scope');r.locals.photoActor=a;next();}
  catch(e){next(e);}
};
const onlyKeys=(input:unknown,ks:string[])=>!!input&&typeof input==='object'&&!Array.isArray(input)&&Object.keys(input).every(k=>ks.includes(k));
export function mountPhotos(app:Express,h:Hooks){
  const storage=h.storage;
  app.post('/manage/describe-meal-photo',async(q,r)=>{
    const a=await h.owner(q);
    if(!onlyKeys(q.body,['mealId','consent']) || !validId(q.body.mealId))deny(400,'invalid-photo-request');
    r.json(await describeMealPhoto({uid:a.uid,mealId:q.body.mealId,consent:q.body.consent,getPhoto:(uid,id)=>storage.readPhoto(uid,id),identify:h.identify===null?undefined:(h.identify||optionalGeminiVision())}));
  });
  // Images use a separate authenticated binary request; never raise the ordinary JSON limit.
  // This endpoint requires a known empty meal. Devices can instead use the offline PWA picker.
  app.post('/api/v1/upload-photo',authPhoto(h.gate),
    (q,r,next)=>{if(q.get('Content-Encoding') && q.get('Content-Encoding')!=='identity')return next(new PhotoError(415,'unsupported-encoding'));
      if(Number(q.get('Content-Length'))>uploadLimit)return next(new PhotoError(413,'photo-size'));next();},
    express.raw({type:['image/jpeg','image/png','image/webp'],limit:uploadLimit,inflate:false}),
    async(q,r)=>{
      const a=r.locals.photoActor as Principal;
      const mealId=q.query.mealId,preview=q.query.preview,requestId=q.get('Idempotency-Key');
      if(!validId(mealId)||!idempotency(requestId)||!Object.keys(q.query).every(k=>['mealId','preview'].includes(k))||(preview!==undefined&&preview!=='true'&&preview!=='false'))deny(400,'invalid-photo-request');
      const mime=(q.get('Content-Type')||'').split(';',1)[0].toLowerCase().trim();
      if(!['image/jpeg','image/png','image/webp'].includes(mime))deny(415,'photo-format');
      const raw=q.body instanceof Buffer?q.body:(q as Request & {rawBody?:Buffer}).rawBody;
      if(!Buffer.isBuffer(raw))return deny(422,'photo-body-required');
      const jpeg=await normalizeMealImage(raw,mime);
      r.json(await storage.attachPhoto({uid:a.uid,actor:a.grantId,requestId:requestId!,mealId:mealId as string,jpegDataUri:'data:image/jpeg;base64,'+jpeg.toString('base64'),forcePreview:preview==='true'}));
    });
  app.post('/api/v1/upload-photo/confirm',authPhoto(h.gate),async(q,r)=>{
    const a=r.locals.photoActor as Principal;
    const k=q.get('Idempotency-Key'),id=q.body?.requestId??k,p=q.body?.proposalId;
    if(!onlyKeys(q.body,['proposalId','requestId'])||!idempotency(id)||!validId(p)||(k&&k!==id))deny(400,'invalid-photo-confirmation');
    const prior=await storage.getProposal(a.uid,a.grantId,p);
    if(!prior||prior.op!=='upload_photo')deny(404,'no_photo_proposal');
    r.json(await storage.confirmProposal({uid:a.uid,actor:a.grantId,requestId:id,proposalId:p}));
  });
}
