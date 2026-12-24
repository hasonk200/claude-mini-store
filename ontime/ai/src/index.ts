import {onRequest} from 'firebase-functions/v2/https';
import type {Express} from 'express';
import {createApp} from './app.js';
import {getFirebaseServices} from './firebase.js';
import {mountAccess} from './access.js';
import {makeQuickExtension} from './quick-extension.js';
import {OnTimeStorage} from './storage.js';

process.env.TZ='America/Toronto';
let service:Express|undefined;
const consentPage='https://hasonk200.github.io/claude-mini-store/ontime/connect.html';
export const ontimeApi=onRequest({region:'northamerica-northeast2',timeoutSeconds:60,maxInstances:2,minInstances:0,
 memory:'512MiB',invoker:'public',serviceAccount:'ontime-ai-runtime@dicky-orbit-notes-2026.iam.gserviceaccount.com'},(req,res)=>{
 // Before configuration, only the real OnTime origin may read the disabled-service response.
 if(req.path.startsWith('/manage/')&&req.get('Origin')===new URL(consentPage).origin){res.set('Access-Control-Allow-Origin',new URL(consentPage).origin).vary('Origin');}
 // Imports/discovery must work before configuration. Unconfigured deployments never serve data.
 try{
  if(!service){
   const issuer=process.env.ONTIME_AI_ISSUER||'',ownerUid=process.env.ONTIME_AI_OWNER_UID||'';
   const redirectUris=(process.env.ONTIME_AI_REDIRECT_URIS||'').split(',').map(x=>x.trim()).filter(Boolean);
   if(!ownerUid||!issuer||process.env.ONTIME_AI_ENABLED!=='true'){res.status(503).set('Cache-Control','no-store').json({error:'not_configured'});return;}
   const u=new URL(issuer);if(u.protocol!=='https:'||u.origin!==issuer.replace(/\/$/,'')||u.username||u.password)throw Error('issuer');
   const {orbitDb,ontimeDb,ontimeAuth}=getFirebaseServices();
   const storage=new OnTimeStorage(ontimeDb,orbitDb);
   service=createApp({storage,issuer,extension:makeQuickExtension(orbitDb),ownerOrigin:new URL(consentPage).origin,
    mountIdentity:app=>mountAccess(app,{db:orbitDb,verifyIdToken:token=>ontimeAuth.verifyIdToken(token,true),issuer,ownerUid,redirectUris,consentPage})});
  }
 }catch{res.status(503).set('Cache-Control','no-store').json({error:'not_configured'});return;}
 service(req,res);
});
