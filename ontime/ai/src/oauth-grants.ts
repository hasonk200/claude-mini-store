/** Opaque, hashed credentials. OAuth transport/PKCE are handled by the MCP SDK.
 * No ambient user, cookies or global data. Transactions consume a code exactly
 * once; every resource request rechecks the live owner grant and its audience.
 */
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { Timestamp, type Firestore, type Transaction } from 'firebase-admin/firestore';
import type { OAuthServerProvider } from '@modelcontextprotocol/sdk/server/auth/provider.js';
import { InvalidClientMetadataError, InvalidGrantError, InvalidRequestError, InvalidScopeError, InvalidTokenError } from '@modelcontextprotocol/sdk/server/auth/errors.js';
import type { OAuthClientInformationFull, OAuthTokens } from '@modelcontextprotocol/sdk/shared/auth.js';

export const READ = 'ontime:read', WRITE = 'ontime:write', AUTO = 'ontime:auto';
const DAY = 86_400_000, CODE_TTL = 2 * 60_000, REQUEST_TTL = 10 * 60_000;
const bearer = () => randomBytes(32).toString('base64url');
const hash = (s: string) => createHash('sha256').update(s).digest('hex');
const validToken = (s: unknown): s is string => typeof s === 'string' && /^[a-zA-Z0-9_-]{43}$/.test(s);
const validGrant = (s: unknown): s is string => typeof s === 'string' && /^[a-f0-9-]{36}$/.test(s);

export interface Actor { uid: string; name: string; grantId: string; scopes: string[] }
export interface AccessConfig {
  issuer: URL; consentPage: URL; redirectUris: string[]; ownerUid: string;
}
export class AccessError extends Error {
  status: number; code: string;
  constructor(status: number, message: string, code='invalid_request') { super(message); this.status=status; this.code=code; }
}
export type Mode = 'read'|'write'|'auto';
const rights = (mode: Mode): string[] => mode === 'auto' ? [AUTO] : mode === 'write' ? [READ, WRITE] : [READ];
interface Approval {
  uid: string; clientId: string; name: string; callback: string; challenge: string;
  scopes: string[]; state: string|null; expiresAt: number;
}
interface Grant {
  id: string; clientId: string; kind: 'mcp'|'api'; name: string; scopes: string[];
  createdAt: number; expiresAt: number; revokedAt: number|null;
}
interface Cred {
  uid: string; grantId: string; clientId: string; kind: 'access'|'refresh';
  scopes: string[]; audience: string; expiresAt: number; usedAt?: number;
}

export function createGrantService(db: Firestore, cfg: AccessConfig) {
  const resource = new URL('mcp',cfg.issuer), rest = new URL('api/v1',cfg.issuer);
  const col = (name: string) => db.collection('ontimeAiOAuth').doc('v1').collection('ontimeAi_'+name);
  const owner = (uid: string) => {
    if (uid !== cfg.ownerUid) throw new AccessError(403,'This account is not enabled.','forbidden');
    return db.collection('ontimeAiUsers').doc(uid);
  };
  const grants = (uid: string) => owner(uid).collection('grants');
  const expiring = <T extends {expiresAt:number}>(v:T) => ({...v,expireAt:Timestamp.fromMillis(v.expiresAt)});
  const checkResource = (u?: URL) => {
    if (u?.href !== resource.href) throw new InvalidRequestError('OnTime MCP resource must be supplied exactly.');
  };
  // Registration is bounded by a deployment-time EXACT callback allow-list.
  // Re-registering the same public OAuth client writes nothing to Firestore.
  // Identity/name is derived from the approved callback, not an untrusted name.
  const clients = cfg.redirectUris.map(uri => ({
    client_id:'ontime-'+hash(uri).slice(0,40), client_name:new URL(uri).host,
    redirect_uris:[uri], token_endpoint_auth_method:'none' as const,
    grant_types:['authorization_code','refresh_token'], response_types:['code']
  }));
  const clientById = (id: string) => clients.find(c=>c.client_id === id);
  const expired = (v:{expiresAt:number}|undefined, now=Date.now()) => !v || !(v.expiresAt > now);
  const put = (tx:Transaction, raw:string, cred:Cred) => tx.create(col('tokens').doc(hash(raw)),expiring(cred));
  const issue = (tx:Transaction, grant:Grant, uid:string, scopes:string[], now:number):OAuthTokens => {
    const seconds = Math.min(3600,Math.floor((grant.expiresAt-now)/1000));
    if (seconds<1) throw new InvalidGrantError('OnTime connection expired.');
    const value=bearer(), refresh=bearer();
    const shared={uid,grantId:grant.id,clientId:grant.clientId,scopes,audience:resource.href};
    put(tx,value,{...shared,kind:'access',expiresAt:now+seconds*1000});
    put(tx,refresh,{...shared,kind:'refresh',expiresAt:grant.expiresAt});
    return {access_token:value,token_type:'Bearer',refresh_token:refresh,scope:scopes.join(' '),expires_in:seconds};
  };
  const validateScopes = (wanted:string[]|undefined, allowed:string[]) => {
    if (wanted?.some(v=>!allowed.includes(v))) throw new InvalidScopeError('Scope is not authorized.');
  };
  const sameCode = (a:Approval|undefined, clientId:string) => {
    if (!a || a.uid!==cfg.ownerUid || expired(a) || a.clientId!==clientId || !cfg.redirectUris.includes(a.callback))
      throw new InvalidGrantError('Invalid or expired authorization code.');
    return a;
  };
  const provider: OAuthServerProvider = {
    // Ask the SDK to give the verifier to our provider: the consuming transaction
    // below validates S256 before a code is ever exchanged.
    skipLocalPkceValidation: true,
    clientsStore:{
      async getClient(id) { return clientById(id) as OAuthClientInformationFull|undefined; },
      async registerClient(request) {
        if ((request.token_endpoint_auth_method??'none')!=='none' || request.redirect_uris.length!==1) {
          throw new InvalidClientMetadataError('Use a public client, PKCE S256 and one approved exact callback.');
        }
        const client=clients.find(c=>c.redirect_uris[0]===request.redirect_uris[0]);
        if (!client) throw new InvalidClientMetadataError('Callback is not enabled by the operator.');
        return client as OAuthClientInformationFull;
      }
    },
    async authorize(client,params,res) {
      checkResource(params.resource);
      if (!clientById(client.client_id)?.redirect_uris.includes(params.redirectUri) || !validToken(params.codeChallenge)
        || params.state && params.state.length>1024) throw new InvalidRequestError('Invalid consent request.');
      validateScopes(params.scopes, [READ,WRITE]);
      const item:Approval = {
        uid:cfg.ownerUid,clientId:client.client_id,name:client.client_name??'OnTime client',callback:params.redirectUri,
        challenge:params.codeChallenge,scopes:params.scopes?.includes(WRITE)?[READ,WRITE]:[READ],
        state:params.state??null,expiresAt:Date.now()+REQUEST_TTL
      };
      const id=bearer(); await col('requests').doc(hash(id)).create(expiring(item));
      const page=new URL(cfg.consentPage); page.hash=new URLSearchParams({request:id}).toString();
      res.redirect(302,page.href);
    },
    async challengeForAuthorizationCode(client,raw) {
      if (!validToken(raw)) throw new InvalidGrantError('Invalid authorization code.');
      return sameCode((await col('codes').doc(hash(raw)).get()).data() as Approval|undefined,client.client_id).challenge;
    },
    async exchangeAuthorizationCode(client,raw,_verifier,callback,requestedResource) {
      checkResource(requestedResource);
      if (!validToken(raw)) throw new InvalidGrantError('Invalid authorization code.');
      // Validate S256 at the same boundary as one-time code consumption. The
      // SDK's alternative in-router-only path does not pass a verifier here.
      if (!_verifier || !/^[A-Za-z0-9._~-]{43,128}$/.test(_verifier)) throw new InvalidGrantError('Missing code verifier.');
      const challenge=createHash('sha256').update(_verifier).digest('base64url');
      const ref=col('codes').doc(hash(raw));
      return db.runTransaction(async tx=>{
        const a=sameCode((await tx.get(ref)).data() as Approval|undefined,client.client_id);
        if(a.callback!==callback || a.challenge!==challenge) throw new InvalidGrantError('Code does not match the request.');
        const now=Date.now(), uid=cfg.ownerUid;
        const g:Grant={id:randomUUID(),name:a.name,kind:'mcp',clientId:client.client_id,scopes:a.scopes,createdAt:now,expiresAt:now+90*DAY,revokedAt:null};
        tx.delete(ref); tx.create(grants(uid).doc(g.id),g);
        return issue(tx,g,uid,g.scopes,now);
      });
    },
    async exchangeRefreshToken(client,raw,asked,uri) {
      checkResource(uri);
      if(!validToken(raw)) throw new InvalidGrantError('Invalid refresh token.');
      const ref=col('tokens').doc(hash(raw));
      const pair=await db.runTransaction(async tx=>{
        const now=Date.now(), t=(await tx.get(ref)).data() as Cred|undefined;
        if(!t || t.kind!=='refresh'||expired(t,now)||t.clientId!==client.client_id||t.audience!==resource.href) throw new InvalidGrantError('Invalid refresh token.');
        const gf=grants(t.uid).doc(t.grantId), g=(await tx.get(gf)).data() as Grant|undefined;
        if(!g||g.revokedAt!==null||expired(g,now)) throw new InvalidGrantError('Connection revoked or expired.');
        if(t.usedAt) { tx.update(gf,{revokedAt:now}); return null; } // replay revokes the family
        validateScopes(asked,t.scopes); validateScopes(asked,g.scopes);
        tx.update(ref,{usedAt:now}); return issue(tx,g,t.uid,asked??t.scopes,now);
      });
      if(!pair) throw new InvalidGrantError('Refresh token already consumed. Reconnect.');
      return pair;
    },
    async verifyAccessToken(raw) {
      if(!validToken(raw)) throw new InvalidTokenError('Invalid OnTime bearer.');
      const token=(await col('tokens').doc(hash(raw)).get()).data() as Cred|undefined;
      const now=Date.now();
      if(!token||token.uid!==cfg.ownerUid||token.kind!=='access'||expired(token,now)) throw new InvalidTokenError('Invalid or expired OnTime bearer.');
      const g=(await grants(token.uid).doc(token.grantId).get()).data() as Grant|undefined;
      if(!g||g.revokedAt!==null||g.clientId!==token.clientId||expired(g,now)) throw new InvalidTokenError('Connection unavailable.');
      const scopes=token.scopes.filter(s=>g.scopes.includes(s));
      return {token:raw,clientId:g.clientId,resource:new URL(token.audience),scopes,expiresAt:token.expiresAt/1000,
        extra:{uid:token.uid,grantId:g.id,name:g.name,scopes}};
    },
    async revokeToken(client,input) {
      if(!validToken(input.token)) return;
      const row=(await col('tokens').doc(hash(input.token)).get()).data() as Cred|undefined;
      if(row?.clientId===client.client_id && row.uid===cfg.ownerUid) await revoke(row.uid,row.grantId);
    }
  };
  const requestRef=(id:string)=>{
    if(!validToken(id)) throw new AccessError(404,'No such consent request.','not_found');
    return col('requests').doc(hash(id));
  };
  const currentRequest=(data:Approval|undefined)=>{
    if(!data||data.uid!==cfg.ownerUid||expired(data)||!clientById(data.clientId)?.redirect_uris.includes(data.callback))
      throw new AccessError(404,'Request expired or callback disabled.','not_found');
    return data;
  };
  async function pending(uid:string,id:string){
    owner(uid);
    const d=currentRequest((await requestRef(id).get()).data() as Approval|undefined);
    return {name:d.name,destination:new URL(d.callback).host,canWrite:d.scopes.includes(WRITE),expiresAt:d.expiresAt};
  }
  async function decision(uid:string,id:string,choice:'read'|'write'|'deny'){
    owner(uid);
    const ref=requestRef(id);
    return db.runTransaction(async tx=>{
      const a=currentRequest((await tx.get(ref)).data() as Approval|undefined);
      if(choice==='write'&&!a.scopes.includes(WRITE)) throw new AccessError(400,'Cannot upgrade a read-only request.');
      const url=new URL(a.callback);
      url.searchParams.set('iss',cfg.issuer.href);
      if(a.state!==null) url.searchParams.set('state',a.state);
      if(choice==='deny') url.searchParams.set('error','access_denied');
      else {
        const raw=bearer();
        tx.create(col('codes').doc(hash(raw)),expiring({...a,scopes:rights(choice),expiresAt:Date.now()+CODE_TTL}));
        url.searchParams.set('code',raw);
      }
      tx.delete(ref);return {redirect:url.href};
    });
  }
  async function mint(uid:string,name:string,mode:Mode) {
    const ref=grants(uid), id=randomUUID(), now=Date.now(), token=bearer(), expiresAt=now+30*DAY;
    const g:Grant={id,clientId:id,name,kind:'api',scopes:rights(mode),createdAt:now,expiresAt,revokedAt:null};
    await db.runTransaction(async tx=>{
      tx.create(ref.doc(id),g);
      put(tx,token,{uid,grantId:id,clientId:id,scopes:g.scopes,kind:'access',audience:rest.href,expiresAt});
    });
    return {id,token,expiresAt};
  }
  async function list(uid:string){
    const rows=await grants(uid).orderBy('createdAt','desc').limit(100).get();
    return {grants:rows.docs.map(doc=>{
      const {id,name,kind,scopes,createdAt,expiresAt,revokedAt}=doc.data() as Grant;
      return {id,name,kind,scopes,createdAt,expiresAt,revokedAt};
    })};
  }
  async function revoke(uid:string,id:string){
    if(!validGrant(id)) throw new AccessError(404,'No such connection.','not_found');
    const ref=grants(uid).doc(id);
    await db.runTransaction(async tx=>{
      const row=(await tx.get(ref)).data() as Grant|undefined;
      if(!row) throw new AccessError(404,'No such connection.','not_found');
      if(row.revokedAt===null) tx.update(ref,{revokedAt:Date.now()});
    });
  }
  return {provider,pending,decision,mint,list,revoke,resource,rest};
}

