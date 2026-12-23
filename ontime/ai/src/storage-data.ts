// Firestore storage boundaries; never accept a user-supplied document path.
import { createHash } from 'node:crypto';
import { gzipSync, gunzipSync } from 'node:zlib';
import { emptyData, normalize } from '../../js/records.js';
import type { DocumentSnapshot } from 'firebase-admin/firestore';

export const DAY = 86_400_000;
export const RETENTION = 14 * DAY;
export const CLOUD_MAX = 1_000_000;
const MAX_PACK = 5_000_000, CHUNK = 180_000;
export type Row = Record<string, any>;
export type Delta = Record<string, {key:string, before:Row|null, after:Row|null}[]>;
export type DomainResult = {ok:boolean;raw?:Row;result?:any;reason?:string;changed?:Delta;stampedAt?:number;photosToDelete?:string[]};
export type DomainOperation = (raw:any, now:number)=>DomainResult;
export type WriteReq = { uid:string;actor:string;requestId:string;op:string;args:Row;confirmed?:boolean;proposalId?:string;forcePreview?:boolean };
export const fail = (status:number, code:string): never => { throw Object.assign(new Error(code),{status,statusCode:status,code}); };
const safeKey = (s:unknown): s is string => typeof s==='string' && /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(s);
export function scopedPath(uid:string, docId:string) {
  if(!safeKey(uid) || typeof docId!=='string' || (docId!=='ontime' && (!docId.startsWith('ontime-photo-') || !safeKey(docId.slice('ontime-photo-'.length))))) return fail(403,'forbidden-app-path');
  return 'users/'+uid+'/apps/'+docId;
}
export function userRoot(uid:string) {
  if(!safeKey(uid)) return fail(403,'invalid-owner');
  return 'ontimeAiUsers/'+uid;
}
export function photoPath(uid:string, id:string) {
  if(!safeKey(id)) return fail(403,'invalid-photo-id');
  return scopedPath(uid,'ontime-photo-'+id);
}
export function assertId(s:string) { if(typeof s!=='string' || !/^[a-f0-9]{64}$/.test(s)) fail(400,'invalid-change-id'); return s; }
export const hash = (v:string|Buffer) => createHash('sha256').update(v).digest('hex');
export function canonical(v:unknown):string {
  if(Array.isArray(v))return '['+v.map(canonical).join(',')+']';
  if(v!==null&&typeof v==='object') return '{'+Object.keys(v).sort().filter(k=>(v as Row)[k]!==undefined).map(k=>JSON.stringify(k)+':'+canonical((v as Row)[k])).join(',')+'}';
  return JSON.stringify(v) ?? 'null';
}
export function validateRequest(r:WriteReq) {
  userRoot(r.uid);
  if(typeof r.actor!=='string' || !r.actor.length || r.actor.length>180 || !/^[A-Za-z0-9_-]{1,64}$/.test(r.op)) fail(400,'invalid-command-identity');
  if(typeof r.requestId!=='string' || !/^[A-Za-z0-9][A-Za-z0-9_:.~-]{0,127}$/.test(r.requestId)) fail(400,'request-id-required');
  if(!r.args || typeof r.args!=='object' || Array.isArray(r.args) || Buffer.byteLength(canonical(r.args))>32000) fail(400,'invalid-command-arguments');
  if(Boolean(r.proposalId)!==Boolean(r.confirmed)) fail(400,'confirmation-requires-proposal-id');
  if(r.proposalId) assertId(r.proposalId);
}
const fmt = new Intl.DateTimeFormat('en-CA',{timeZone:'America/Toronto',year:'numeric',month:'2-digit',day:'2-digit'});
export const localDate=(ms:number)=>fmt.format(ms);
const millis=(d:any):number|null=>typeof d?.toMillis==='function'?d.toMillis():d instanceof Date?d.getTime():typeof d==='number'?d:null;
export function sourceState(s:DocumentSnapshot) {
  const data=s.data(); let raw:any=emptyData(),original:string|null=null;
  if(s.exists) {
    if((data?.app && data.app!=='ONTIME') || typeof data?.json!=='string' || Buffer.byteLength(data.json)>CLOUD_MAX) return fail(409,'unsupported-cloud-document');
    original=data.json;
    try {
      const parsed=JSON.parse(data.json);
      if(!parsed || Array.isArray(parsed) || typeof parsed!=='object' || (parsed.version!=null && parsed.version!==1) || !Array.isArray(parsed.sessions) || !Array.isArray(parsed.meals)) return fail(409,'unsupported-cloud-document');
      for(const k of Object.keys(emptyData())) if(Array.isArray((emptyData() as Row)[k]) && parsed[k]!=null && !Array.isArray(parsed[k])) return fail(409,'unsupported-cloud-document');
      raw=normalize(parsed);
    }catch { return fail(409,'unsupported-cloud-document'); }
  }
  const t=s.updateTime;
  return {raw,original,revision:hash(original??'MISSING'),version:s.exists?String(t?.seconds)+':'+String(t?.nanoseconds):'missing',cloudUpdatedAt:millis(data?.updatedAt)};
}
export function stripCloud(raw:Row) {
  const out=structuredClone(raw);
  for(const m of out.meals??[]) {
    if(m.photo) { m.hasPhoto=true;m.photo=null; } else if(!m.deletedAt && m.hasPhoto) m.hasPhoto=true;
    // Preserve the shape of compact tombstones. Legacy browsers may add hasPhoto:false.
    if(m.deletedAt && m.hasPhoto) m.hasPhoto=false;
  }
  const json=JSON.stringify(out);
  if(Buffer.byteLength(json)>CLOUD_MAX) return fail(413,'cloud-document-full');
  return json;
}
export function pack(obj:unknown) {
  const input=Buffer.from(JSON.stringify(obj));
  if(input.length>MAX_PACK) return fail(413,'change-too-large-split-request');
  const data=gzipSync(input,{level:3}), parts:Buffer[]=[];
  for(let i=0;i<data.length;i+=CHUNK) parts.push(data.subarray(i,i+CHUNK));
  return {parts,descriptor:{n:parts.length,sha:hash(data)}};
}
export function unpack(parts:Buffer[], proof:{n:number;sha:string}){
  if(!proof || !Number.isSafeInteger(proof.n)||proof.n<1||proof.n>32||parts.length!==proof.n) return fail(503,'journal-integrity-check-failed');
  const data=Buffer.concat(parts);
  if(hash(data)!==proof.sha) return fail(503,'journal-integrity-check-failed');
  return JSON.parse(gunzipSync(data,{maxOutputLength:MAX_PACK}).toString('utf8'));
}
export function checkedPhoto(uri:unknown) {
  if(typeof uri!=='string'||uri.length>350_000) return fail(409,'unsupported-cloud-photo');
  const m=/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(uri);
  if(!m || m[2].length%4 || Buffer.byteLength(m[2],'base64')>262144) return fail(409,'unsupported-cloud-photo');
  return {mimeType:m[1],data:m[2]};
}
const temporalFields=['start','end','at','out','ride','arrive','leave','ride2','home','expectedEnd','planStart','planEnd','workdayDate','date'];
const rowTimes=(r:Row|null):unknown[]=>!r||r.deletedAt?[]:[...temporalFields.map(k=>r[k]),...(Array.isArray(r.breaks)?r.breaks.flatMap((b:any)=>[b?.start,b?.end]):[])];
export function risks(op:string,changed:Delta,now:number) {
  const rows=Object.values(changed).flat();
  const day=new Date(localDate(now)+'T12:00:00Z');day.setUTCDate(day.getUTCDate()-7);const cutoff=day.toISOString().slice(0,10);
  const reasons:string[]=[];
  if(op==='delete_record'||(op!=='undo_change'&&rows.some(x=>x.before&&!x.before.deletedAt&&(!x.after||x.after.deletedAt))))reasons.push('delete');
  if(rows.length>2)reasons.push('more-than-two-records');
  if(rows.some(x=>[...rowTimes(x.before),...rowTimes(x.after)].some(v=>typeof v==='number'&&Number.isFinite(v)&&v<now-7*DAY || typeof v==='string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && v<cutoff)))reasons.push('older-than-seven-days');
  return reasons;
}
const allFlags=['alarm_dismiss','wifi_leave_home','wifi_join_home','sleep_focus_on','bt_car_connect','nfc_tap'];
export const defaults:Readonly<Row>=Object.freeze(Object.fromEntries([...allFlags.map(k=>[k,false]),['btAction',null],['nfcAction',null]]));
export function preferencePatch(value:unknown):Row {
  if(!value||typeof value!=='object'||Array.isArray(value)) return fail(400,'invalid-prefs');
  const out:Row={};
  for(const [k,v] of Object.entries(value)) {
    if(allFlags.includes(k) && typeof v==='boolean')out[k]=v;
    else if((k==='btAction'||k==='nfcAction')&&[null,'leave_home','join_home','start_sleep','wake'].includes(v))out[k]=v;
    else return fail(400,'invalid-trigger-preference');
  }
  return out;
}
