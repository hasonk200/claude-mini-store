import type { Express, Request, Response, RequestHandler } from 'express';
import { mcpAuthRouter, getOAuthProtectedResourceMetadataUrl } from '@modelcontextprotocol/sdk/server/auth/router.js';
import { InvalidTokenError } from '@modelcontextprotocol/sdk/server/auth/errors.js';
import type { Firestore } from 'firebase-admin/firestore';
import { AccessError, createGrantService, READ, WRITE, AUTO, type Actor, type AccessConfig, type Mode } from './oauth-grants.js';
export { READ,WRITE,AUTO,AccessError,type Actor };
export const DEFAULT_CONSENT_PAGE='https://hasonk200.github.io/claude-mini-store/ontime/connect.html';
interface Options {
  db: Firestore; verifyIdToken: (token:string,checkRevoked:boolean)=>Promise<{uid:string}>;
  issuer: string; consentPage: string; ownerUid: string; redirectUris: string[];
  local?: boolean;
}
const localHost = new Set(['localhost','127.0.0.1','[::1]']);
function trustedUrl(s:string,local:boolean,allowQuery=false) {
  const u=new URL(s);
  if(!(u.protocol==='https:'||local&&u.protocol==='http:'&&localHost.has(u.hostname)) ||
     u.username||u.password||u.hash||!allowQuery&&u.search) throw new Error('Invalid public URL configuration.');
  return u;
}
export function accessConfig(o: Pick<Options,'issuer'|'consentPage'|'ownerUid'|'redirectUris'|'local'>):AccessConfig {
  const local=!!o.local;
  const issuer=trustedUrl(o.issuer,local), consentPage=trustedUrl(o.consentPage,local);
  if(issuer.pathname!=='/'||!consentPage.pathname.endsWith('/connect.html')) throw new Error('Issuer must be a dedicated HTTPS root and app must use connect.html.');
  if(typeof o.ownerUid!=='string'||!(/^[A-Za-z0-9_:.@-]{1,128}$/).test(o.ownerUid)||o.ownerUid==='.'||o.ownerUid==='..')
    throw new Error('A single explicit owner UID is required.');
  if(!Array.isArray(o.redirectUris)||o.redirectUris.length>16) throw new Error('Invalid exact callback list.');
  for(const uri of o.redirectUris) {
    const u=trustedUrl(uri,local,true);
    if(u.href!==uri||uri.length>2048||uri.includes('*')||['code','state','iss','error'].some(k=>u.searchParams.has(k)))
      throw new Error('A callback must be exact, canonical and without reserved parameters.');
  }
  return {issuer,consentPage,ownerUid:o.ownerUid,redirectUris:[...new Set(o.redirectUris)]};
}
function originGuard(allowed:string|undefined):RequestHandler {return (req,res,next)=>{
  const o=req.get('Origin');
  if(!allowed||o!==allowed) return void res.status(403).set('Cache-Control','no-store').json({error:'forbidden_origin'});
  res.vary('Origin');
  res.set({'Access-Control-Allow-Origin':o,'Access-Control-Allow-Methods':'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Max-Age':'300','Cache-Control':'no-store'});
  if(req.method==='OPTIONS') return void res.sendStatus(204);
  next();
};}
const fail = (status:number,code:string) => new AccessError(status,code,code);
const tokenIn = (req:Request) => {
  const value=req.get('Authorization')?.match(/^Bearer ([^\s,]+)$/i)?.[1];
  if(!value||value.length>9000) throw fail(401,'invalid_token');
  return value;
};
export function requireScopes(actor:Actor,needed:string[]) {
  if(needed.some(s=>!actor.scopes.includes(s))) throw fail(403,'insufficient_scope');
}
const argsError=()=>fail(400,'invalid_input');
function allowedBody(body:unknown,keys:string[]):body is Record<string,unknown> {
  return !!body&&typeof body==='object'&&!Array.isArray(body)&&Object.keys(body).every(k=>keys.includes(k));
}
const wrap=(fn:(req:Request,res:Response)=>Promise<unknown>):RequestHandler=>(req,res,next)=>{
  Promise.resolve(fn(req,res)).catch(next);
};
/** Mount AFTER small body parsers, BEFORE operations. No identity or URL from
 * an input body is ever substituted for the bearer/issuer/consent configuration.
 * Missing deployment config fails closed (no default UID and no paid requests).
 */
export function mountAccess(app:Express,opts:Options) {
  let cfg:AccessConfig|undefined;
  try { cfg=accessConfig(opts); } catch { /* don't reveal invalid environment values to clients */ }
  // The only cross-origin consumer of /manage is our *fixed* PWA origin.
  let ownerOrigin: string|undefined;
  try { ownerOrigin=trustedUrl(opts.consentPage,!!opts.local).origin; } catch { /* deny all */ }
  app.use('/manage', originGuard(ownerOrigin));
  const unavailable = ():never=>{throw fail(503,'ontime_not_configured');};
  if(!cfg) {
    app.use((_req,res)=>{res.status(503).set('Cache-Control','no-store').json({error:'ontime_not_configured'});});
    return {authenticate:async(_req:Request,_aud:'mcp'|'rest'):Promise<Actor>=>unavailable(),
      authenticateOwner:async(_req:Request):Promise<Actor>=>unavailable(),requireScopes,
      mcpUrl:'',mcpChallenge:'Bearer realm="OnTime"'};
  }
  const secure = createGrantService(opts.db,cfg);
  const mcpChallenge='Bearer resource_metadata="'+getOAuthProtectedResourceMetadataUrl(secure.resource)+'", scope="'+READ+' '+WRITE+'"';
  // RFC 9207: tell clients that every success/denial at their exact callback carries iss.
  app.get('/.well-known/oauth-authorization-server',(_req,res,next)=>{
    const json=res.json.bind(res);
    res.json=(data:unknown)=>json({...data as object,authorization_response_iss_parameter_supported:true,token_endpoint_auth_methods_supported:['none'],revocation_endpoint_auth_methods_supported:['none']});
    next();
  });
  app.use('/authorize',(_req,res,next)=>{
    const original=res.redirect.bind(res);
    res.redirect=((x:number|string,y?:string)=>{
      const status=typeof x==='number'?x:302;const target=new URL(y??String(x),cfg.issuer);
      if(target.searchParams.has('error'))target.searchParams.set('iss',cfg.issuer.href);
      return original(status,target.href);
    }) as Response['redirect'];
    next();
  });
  // No implicit grants, passwords, or arbitrary client-metadata URL fetching.
  app.use(mcpAuthRouter({provider:secure.provider,issuerUrl:cfg.issuer,resourceServerUrl:secure.resource,
    scopesSupported:[READ,WRITE],resourceName:'OnTime'}));
  const authenticateOwner=async(req:Request):Promise<Actor>=>{
    if(req.get('Origin')!==cfg.consentPage.origin) throw fail(403,'forbidden_origin');
    const token=tokenIn(req);
    let identity:{uid:string};
    try {identity=await opts.verifyIdToken(token,true);} catch {throw fail(401,'invalid_owner_token');}
    if(identity.uid!==cfg.ownerUid) throw fail(403,'account_not_enabled');
    return {uid:identity.uid,grantId:'ontime-owner',name:'OnTime owner',scopes:[READ,WRITE]};
  };
  const authenticate=async(req:Request,aud:'mcp'|'rest'):Promise<Actor>=>{
    const raw=tokenIn(req);
    let info;
    try {info=await secure.provider.verifyAccessToken(raw);}
    catch(e) {if(e instanceof InvalidTokenError) throw fail(401,'invalid_token'); throw e;}
    if(info.resource?.href!==(aud==='mcp'?secure.resource.href:secure.rest.href)) throw fail(401,'wrong_audience');
    if(aud==='mcp'&&!info.scopes.includes(READ)) throw fail(403,'insufficient_scope');
    return info.extra as unknown as Actor;
  };
  app.get('/manage/config',wrap(async(req,res)=>{
    await authenticateOwner(req);res.json({mcpUrl:secure.resource.href,scopes:[READ,WRITE,AUTO]});
  }));
  app.get('/manage/requests/:id',wrap(async(req,res)=>{
    const a=await authenticateOwner(req);res.json(await secure.pending(a.uid,String(req.params.id)));
  }));
  app.post('/manage/requests/:id/decision',wrap(async(req,res)=>{
    const a=await authenticateOwner(req),body=req.body;
    if(!allowedBody(body,['choice']) || !['read','write','deny'].includes(String(body.choice)))throw argsError();
    res.json(await secure.decision(a.uid,String(req.params.id),body.choice as 'read'|'write'|'deny'));
  }));
  app.get('/manage/grants',wrap(async(req,res)=>{
    res.json(await secure.list((await authenticateOwner(req)).uid));
  }));
  app.post('/manage/tokens',wrap(async(req,res)=>{
    const a=await authenticateOwner(req),body=req.body;
    if(!allowedBody(body,['name','mode']) || typeof body.name!=='string'||!body.name.trim()||body.name.trim().length>80 ||
      !['read','write','auto'].includes(String(body.mode))) throw argsError();
    res.status(201).json(await secure.mint(a.uid,body.name.trim(),body.mode as Mode));
  }));
  app.delete('/manage/grants/:id',wrap(async(req,res)=>{
    await secure.revoke((await authenticateOwner(req)).uid,String(req.params.id));res.sendStatus(204);
  }));
  return {authenticate,authenticateOwner,requireScopes,mcpUrl:secure.resource.href,mcpChallenge};
}

