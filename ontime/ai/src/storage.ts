// Two different Firestores cannot share a transaction. Stage immutable inputs in
// Orbit before touching OnTime; atomically commit the data, image and receipt
// marker in OnTime; publish the journal only after reading that marker back.
// A crashed worker resumes the original stored plan, never regenerating IDs.
import {applyDomainMutation} from '../../js/domain-core.js';
import type { Firestore,Transaction,DocumentSnapshot } from 'firebase-admin/firestore';
import { checkedPhoto, localDate, RETENTION, canonical, hash, validateRequest, userRoot,
  scopedPath, photoPath, assertId, fail, sourceState, stripCloud, pack, unpack, risks, defaults, preferencePatch } from './storage-data.js';
import type {Row,WriteReq,Delta,DomainResult,DomainOperation} from './storage-data.js';
export {scopedPath as assertAppPath} from './storage-data.js';

type Receipt = {ok:boolean,status:'committed'|'unchanged'|'needs_confirmation'|'rejected', changeId?:string,proposalId?:string,stampedAt?:number,changedCount?:number, result?:any, reason?:string, reasons?:string[],expiresAt?:number,preview?:any[]};
type Proof={n:number;sha:string};
type ImageEdit={id:string;before:string|null;after:string|null;version:string};
type Plan={original:string|null; next:string; version:string; changed:Delta; images:ImageEdit[]; result:any; stampedAt:number; changedCount:number;};
type AfterImage={id:string;before:string|null;after:string|null};
type Marker={token:string;day:string;first:boolean};
type Opts={ now?:()=>number;serverTimestamp?:()=>any; afterSourceCommit?:()=>Promise<void> };
const TTL=RETENTION, PREVIEW_TTL=10*60_000, MAX_PENDING=16, RECORD_COLLECTIONS=['jobs','shifts','sessions','journeys','meals','sleeps','rests','dayMarks','templates','settings'];
const realId=(rid:string)=>hash('OnTime request v1:'+rid);
const docVersion=(s:DocumentSnapshot)=>s.exists?String(s.updateTime?.seconds)+':'+String(s.updateTime?.nanoseconds):'missing';
const countDelta=(c:Delta)=>Object.values(c).reduce((n,rows)=>n+rows.length,0);
const storedReceipt=(d:Row):Receipt=>JSON.parse(d.receiptJson);
const resultJson=(v:any)=>v==null?null:JSON.parse(JSON.stringify(v));
const MAX_SUMMARY=64_000;
function sanitizeResult(result:any) {
  const v=resultJson(result);
  if(v!=null&&Buffer.byteLength(JSON.stringify(v))>MAX_SUMMARY) return fail(413,'result-too-large');
  return v;
}
function markersOf(s:DocumentSnapshot): Record<string,Marker> {
  const value=s.data()?.ontimeAiPending ?? {};
  if(typeof value!=='object'||Array.isArray(value)||Object.keys(value).length>MAX_PENDING) return fail(409,'unrecognized-ai-markers');
  for (const [id,v] of Object.entries(value)) {
    assertId(id);
    if(!v||typeof v!=='object'||(v as Marker).token?.length!==64||!/^\d{4}-\d{2}-\d{2}$/.test((v as Marker).day)||typeof (v as Marker).first!=='boolean') return fail(409,'unrecognized-ai-markers');
  }
  return value;
}
function previewRows(delta:Delta) {
  const summary=(r:Row|null)=>r?Object.fromEntries(Object.entries(r).filter(([k,v])=>['start','end','planStart','planEnd','income','orders','date','workdayDate','verified','kind','out','ride','arrive','leave','ride2','home','deletedAt','name'].includes(k)&&['number','boolean','string'].includes(typeof v)).map(([k,v])=>[k,typeof v==='string'?v.slice(0,100):v])):null;
  return Object.entries(delta).flatMap(([collection,rows])=>rows.map(x=>({collection,key:x.key,before:summary(x.before),after:summary(x.after)}))).slice(0,12);
}

export class OnTimeStorage {
  private source:Firestore; private journal:Firestore;private now:()=>number;private options:Opts;
  constructor(ontimeDb:Firestore, orbitDb:Firestore,options:Opts={}){
    if(ontimeDb===orbitDb)fail(503,'distinct-projects-required');
    this.source=ontimeDb;this.journal=orbitDb;this.options=options;this.now=options.now??Date.now;
  }
  private sourceRef(uid:string){return this.source.doc(scopedPath(uid,'ontime'));}
  private meta(uid:string,collection:string,id:string){return this.journal.doc(userRoot(uid)+'/'+collection+'/'+id);}
  private async timestamp(){return this.options.serverTimestamp?this.options.serverTimestamp():(await import('firebase-admin/firestore')).FieldValue.serverTimestamp();}
  async read(uid:string){const {raw,cloudUpdatedAt,revision}=sourceState(await this.sourceRef(uid).get());return {raw,cloudUpdatedAt,revision};}
  async readPhoto(uid:string,mealId:string){
    const ref=this.source.doc(photoPath(uid,mealId));
    return this.source.runTransaction(async t=>{
      const main=sourceState(await t.get(this.sourceRef(uid)));
      if(!main.raw.meals.some((m:Row)=>m.id===mealId&&!m.deletedAt&&m.hasPhoto))return null;
      const s=await t.get(ref);return !s.exists?null:checkedPhoto(s.get('data'));
    },{readOnly:true});
  }
  async getPreferences(uid:string){
    const body=(await this.meta(uid,'settings','autoPrefs').get()).data()??{};
    return {...defaults,...preferencePatch(body)};
  }
  async setPreferences(uid:string,value:Row){
    const patch=preferencePatch(value), ref=this.meta(uid,'settings','autoPrefs');
    return this.journal.runTransaction(async t=>{
      const prefs={...defaults,...preferencePatch((await t.get(ref)).data()??{}),...patch}; t.set(ref,prefs); return prefs;
    });
  }
  async listChanges(uid:string,limit=20){
    const n=Number.isInteger(limit)?Math.max(1,Math.min(limit,50)):20;
    const docs=await this.journal.collection(userRoot(uid)+'/changes').orderBy('committedAt','desc').limit(n).get();
    return docs.docs.filter(s=>s.get('status')==='committed').map(s=>({changeId:s.id,op:s.get('op'),actor:s.get('actor'),stampedAt:s.get('stampedAt'),changedCount:s.get('changedCount'),undoAvailable:s.get('retainUntilMs')>this.now()}));
  }
  async getProposal(uid:string,actor:string,proposalId:string){
    const snap=await this.meta(uid,'proposals',assertId(proposalId)).get(), p=snap.data();
    if(!p||p.actor!==actor) return fail(404,'proposal-not-found');
    if(!Number.isFinite(p.expiresAtMs)||p.expiresAtMs<=this.now()) return fail(409,'proposal-expired');
    return {op:p.op as string,args:JSON.parse(p.argsJson) as Row,expiresAt:p.expiresAtMs as number};
  }
  // Best-effort per-owner pruning is a fallback for active accounts; configure
  // the narrow TTL fields described in STORAGE.md for inactive accounts.
  async pruneExpired(uid:string,limit=16) {
    const n=Number.isInteger(limit)?Math.min(50,Math.max(1,limit)):16,now=this.now();
    for(const k of ['backups','ontimeAiPayloads','proposals']){
      const stale=await this.journal.collection(userRoot(uid)+'/'+k).where('ontimeAiExpiresAt','<=',new Date(now)).limit(n).get();
      if(stale.empty)continue;
      const bat=this.journal.batch();
      for(const obj of stale.docs)bat.delete(obj.ref,{lastUpdateTime:obj.updateTime});
      await bat.commit();
    }
  }
  // Chunks prevent large snapshots/undo payloads/photographs from crossing the
  // 1 MiB Firestore document limit. No images ever appear in main.json.
  private writeParts(t:Transaction,uid:string,id:string,kind:'staged'|'undo',bytes:Buffer[],expires:number){
    bytes.forEach((buf,i)=>t.create(this.meta(uid,'ontimeAiPayloads',id+'-'+kind+'-'+i),{bytes:buf,ontimeAiExpiresAt:new Date(expires)}));
  }
  private async readParts(uid:string,id:string,kind:'staged'|'undo',p:Proof) {
    if(!p||!Number.isSafeInteger(p.n)||p.n<1||p.n>32)return fail(503,'journal-integrity-check-failed');
    const docs=await this.journal.getAll(...Array.from({length:p.n},(_,i)=>this.meta(uid,'ontimeAiPayloads',id+'-'+kind+'-'+i)));
    return unpack(docs.map(d=>{const buf=d.get('bytes');if(!(buf instanceof Uint8Array))return fail(503,'journal-payload-not-available');return Buffer.from(buf);}),p);
  }
  private async buildPlan(uid:string,s:DocumentSnapshot,out:DomainResult,restore:AfterImage[]=[], add?:{id:string,uri:string}):Promise<Plan>{
    const base=sourceState(s),raw=structuredClone(out.raw),delta:Delta=structuredClone(out.changed??{});
    if(!raw||Object.keys(delta).some(k=>!RECORD_COLLECTIONS.includes(k)))return fail(422,'invalid-domain-change');
    const restoreById=new Map(restore.map(x=>[x.id,x]));
    const deletes=new Set<string>(), sourceMeals:Map<string,Row>=new Map(base.raw.meals.map((m:Row)=>[m.id,m]));
    // An unrelated edit cannot remove a published photograph. Only an actual
    // meal tombstone, or reversing an explicit photo change, may remove it.
    for(const m of raw.meals??[]) {
      const old=sourceMeals.get(m.id);
      if(old?.hasPhoto&&!old.deletedAt) {
        if(m.deletedAt)deletes.add(m.id);
        else if(!restoreById.has(m.id))m.hasPhoto=true;
      }
      if(m.photo) return fail(422,'use-photo-share-target');
    }
    for(const x of delta.meals??[]){
      const m=raw.meals.find((r:Row)=>r.id===x.key);
      if(m)x.after=structuredClone(m);
    }
    const photoIds=[...new Set([...deletes,...restoreById.keys(),...(add?[add.id]:[])])].sort();
    if(photoIds.length>4)return fail(413,'split-photo-changes');
    const images:ImageEdit[]=[];
    if(photoIds.length) {
      const snaps=await this.source.getAll(...photoIds.map(id=>this.source.doc(photoPath(uid,id))));
      for(let i=0;i<photoIds.length;i++){
        const id=photoIds[i],snap=snaps[i];const before=snap.exists?snap.get('data'):null;
        if(before!=null)checkedPhoto(before);
        const rev=restoreById.get(id);
        if(add?.id===id && before!==null)return fail(409,'photo-already-exists');
        const after=add?.id===id?add.uri:rev?rev.before:null;
        if(rev && before!==rev.after)return fail(409,'photo-modified-since');
        if(!rev && deletes.has(id) && before===null)return fail(409,'expected-photo-not-yet-synced');
        if(after!=null)checkedPhoto(after);
        images.push({id,before,after,version:docVersion(snap)});
      }
    }
    return {original:base.original,next:stripCloud(raw),version:base.version,changed:delta,stampedAt:out.stampedAt??this.now(),result:sanitizeResult(out.result),changedCount:countDelta(delta),images};
  }
  private async finish(uid:string,id:string,marker:Marker):Promise<Receipt>{
    const change=this.meta(uid,'changes',id),doc=(await change.get()).data();
    if(!doc || doc.token!==marker.token) return fail(503,'receipt-not-verifiable');
    if(doc.status==='committed')return storedReceipt(doc);
    if(doc.status!=='prepared')return fail(503,'receipt-not-verifiable');
    let plan:Plan;
    try {plan=await this.readParts(uid,id,'staged',doc.stageProof);}
    catch(err){const fresh=(await change.get()).data();if(fresh?.status==='committed'&&fresh.token===marker.token)return storedReceipt(fresh);throw err;}
    const now=this.now(), retainUntil=now+TTL;
    const undo=pack({changed:plan.changed,stampedAt:plan.stampedAt,images:plan.images.map(({id,before,after})=>({id,before,after}))});
    const response:Receipt={ok:true,status:'committed',changeId:id,stampedAt:plan.stampedAt,changedCount:plan.changedCount,result:plan.result};
    const daily=this.meta(uid,'backups',marker.day);
    return this.journal.runTransaction(async t=>{
      const live=(await t.get(change)).data();
      if(!live||live.token!==marker.token)return fail(503,'receipt-not-verifiable');
      if(live.status==='committed')return storedReceipt(live);
      const saved=marker.first?await t.get(daily):null;
      if(marker.first && !saved?.exists) t.create(daily,{json:plan.original,hadDocument:plan.original!==null,sha256:hash(plan.original??'MISSING'),changeId:id,ontimeAiExpiresAt:new Date(retainUntil)});
      // Real daily snapshot existed in the write-ahead plan before the source
      // write. Only the first actually committed command may publish it.
      this.writeParts(t,uid,id,'undo',undo.parts,retainUntil);
      for(let i=0;i<doc.stageProof.n;i++)t.delete(this.meta(uid,'ontimeAiPayloads',id+'-staged-'+i));
      t.update(change,{status:'committed',receiptJson:JSON.stringify(response),committedAt:now,stampedAt:plan.stampedAt,changedCount:plan.changedCount,undoProof:undo.descriptor,retainUntilMs:retainUntil});
      return response;
    });
  }
  // Writing a second command repairs unfinished receipts before it evicts any
  // marker. A recovery never writes the original mutation a second time.
  private async cleanupMarkers(uid:string,s:DocumentSnapshot) {
    const proven=new Set<string>();
    for (const [id,m] of Object.entries(markersOf(s))) {await this.finish(uid,id,m);proven.add(id);}
    return proven;
  }
  private async apply(uid:string,id:string):Promise<Receipt>{
    const change=this.meta(uid,'changes',id),head=(await change.get()).data();
    if(!head) return fail(503,'missing-command-journal');
    if(head.status==='committed'||head.status==='no-change')return storedReceipt(head);
    if(head.status!=='prepared')return head.receiptJson?storedReceipt(head):fail(409,'confirmation-required');
    const ref=this.sourceRef(uid),before=await ref.get(),existing=markersOf(before)[id];
    if(existing)return this.finish(uid,id,existing);
    let plan:Plan;
    try {plan=await this.readParts(uid,id,'staged',head.stageProof);}
    catch(err){const current=(await change.get()).data();if(current?.status==='committed')return storedReceipt(current);throw err;}
    if(head.applyUntilMs<=this.now())return fail(409,'prepared-command-expired');
    const proven=await this.cleanupMarkers(uid,before);
    const stamp=await this.timestamp();
    let marker:Marker;
    try {
      marker=await this.source.runTransaction(async t=>{
        const s=await t.get(ref), all=markersOf(s);
        if(all[id])return all[id];
        // Exact source version (not a client timestamp). Even a legacy PWA that
        // erased a marker cannot cause a duplicate: uncertain => stop/review.
        if(docVersion(s)!==plan.version||sourceState(s).original!==plan.original)return fail(409,'state-changed-or-unconfirmed');
        const assignedDay=localDate(this.now()), first=s.data()?.ontimeAiDay?.day!==assignedDay;
        const m:Marker={token:head.token,day:assignedDay,first};
        const next=Object.fromEntries(Object.entries(all).filter(([k])=>!proven.has(k)));
        if(Object.keys(next).length>=MAX_PENDING)return fail(503,'pending-journal-full');
        next[id]=m;
        const pics=plan.images.map(im=>this.source.doc(photoPath(uid,im.id)));
        const snaps=pics.length?await t.getAll(...pics):[];
        for(let i=0;i<pics.length;i++) {
          const im=plan.images[i];if(docVersion(snaps[i])!==im.version || (snaps[i].exists?snaps[i].get('data'):null)!==im.before)return fail(409,'photo-modified-since');
        }
        t.set(ref,{json:plan.next,app:'ONTIME',updatedAt:stamp,ontimeAiPending:next,ontimeAiDay:{day:assignedDay}},{mergeFields:['json','app','updatedAt','ontimeAiPending','ontimeAiDay']});
        for(let i=0;i<pics.length;i++){
          const im=plan.images[i];if(im.after===null)t.delete(pics[i]);else t.set(pics[i],{data:im.after,updatedAt:stamp});
        }
        return m;
      });
    }catch(err:any) {
      const r=(await change.get()).data();if(r?.status==='committed')return storedReceipt(r);
      if(err?.code==='state-changed-or-unconfirmed'||err?.code==='photo-modified-since')return {ok:false,status:'rejected',reason:err.code,changeId:id};
      throw err;
    }
    if(this.options.afterSourceCommit)await this.options.afterSourceCommit();
    // Readback also lets a retried/parallel finalizer return the same response.
    const seen=markersOf(await ref.get())[id];
    if(!seen||seen.token!==marker.token){
      const current=(await change.get()).data();if(current?.status==='committed')return storedReceipt(current);
      return fail(503,'commit-unconfirmed-do-not-resubmit');
    }
    const receipt=await this.finish(uid,id,seen);
    await this.pruneExpired(uid).catch(()=>undefined);return receipt;
  }

  async mutate(req:WriteReq,domain:DomainOperation):Promise<Receipt>{return this.process(req,domain,[]);}
  // The HTTP route must decode, strip metadata and re-encode any incoming bytes
  // before calling. Identity and size are checked here too. No overwrite.
  async attachPhoto(req:{uid:string;actor:string;requestId:string;mealId:string;jpegDataUri:string;forcePreview?:boolean}):Promise<Receipt>{
    photoPath(req.uid,req.mealId);const image=checkedPhoto(req.jpegDataUri), bytes=Buffer.from(image.data,'base64');
    if(image.mimeType!=='image/jpeg'||bytes.length<8||bytes[0]!==255||bytes[1]!==216||bytes[2]!==255||bytes.at(-2)!==255||bytes.at(-1)!==217)return fail(422,'normalized-jpeg-required');
    const r:WriteReq={uid:req.uid,actor:req.actor,requestId:req.requestId,op:'upload_photo',args:{mealId:req.mealId,photoSha256:hash(bytes)},forcePreview:req.forcePreview};
    return this.process(r,(raw,now)=>applyDomainMutation(raw,(d:Row)=>{
      const meal=d.meals.find((m:Row)=>m.id===req.mealId);
      if(!meal)return {ok:false,reason:'meal-not-found'};
      if(meal.photo||meal.hasPhoto)return {ok:false,reason:'photo-already-exists'};
      meal.hasPhoto=true;return {ok:true,mealId:req.mealId};
    },now) as DomainResult,[],{id:req.mealId,uri:req.jpegDataUri});
  }
  // Callers MUST authorize the bound operation's scope before calling; never
  // offer this generic helper to an auto-only grant.
  async confirmProposal(req:{uid:string;actor:string;requestId:string;proposalId:string}):Promise<Receipt>{
    const p=await this.getProposal(req.uid,req.actor,req.proposalId);
    return this.process({...req,op:p.op,args:p.args,confirmed:true},()=>fail(500,'never-recompute-proposal'),[]);
  }
  async undo(req:{uid:string;actor:string;requestId:string;changeId:string;confirmed?:boolean;proposalId?:string;forcePreview?:boolean},
    reverse:(raw:any,change:any,now:number)=>DomainResult):Promise<Receipt>{
    const command:WriteReq={uid:req.uid,actor:req.actor,requestId:req.requestId,op:'undo_change',args:{changeId:assertId(req.changeId)},confirmed:req.confirmed,proposalId:req.proposalId,forcePreview:req.forcePreview};
    validateRequest(command);
    // Replay a finished undo even after the original undo window expires.
    const stamped=(await this.meta(req.uid,'requests',realId(req.requestId)).get()).data();
    if(stamped && (await this.meta(req.uid,'changes',stamped.id).get()).get('status')==='committed')return this.process(command,()=>fail(409,'already-finalized'),[]);
    const c=(await this.meta(req.uid,'changes',req.changeId).get()).data();
    if(!c||c.status!=='committed')return fail(404,'change-not-found');
    if(c.retainUntilMs<=this.now())return fail(409,'undo-window-expired');
    const saved=await this.readParts(req.uid,req.changeId,'undo',c.undoProof);
    return this.process(command,(raw,now)=>reverse(raw,saved,now),saved.images);
  }
  private async process(req:WriteReq,domain:DomainOperation,restore:AfterImage[],add?:{id:string,uri:string}):Promise<Receipt>{
    validateRequest(req);
    const {uid,actor,op,args}=req, now=this.now(), rid=realId(req.requestId), request=this.meta(uid,'requests',rid);
    const signature=hash(canonical({actor,op,args})), id=req.proposalId??rid,change=this.meta(uid,'changes',id), proposal=this.meta(uid,'proposals',id);
    const existing=(await request.get()).data();
    if(existing&&(existing.signature!==signature||existing.id!==id))return fail(409,'request-id-reused');
    if(req.proposalId && existing) {
      const already=(await change.get()).data();if(already?.status==='committed'&&already.signature===signature)return storedReceipt(already);
    }
    if(req.proposalId){
      const bound=await this.getProposal(uid,actor,req.proposalId);
      if(bound.op!==op||canonical(bound.args)!==canonical(args))return fail(409,'proposal-arguments-changed');
      await this.journal.runTransaction(async t=>{
        const [c,r,p]=await t.getAll(change,request,proposal);
        if(!c.exists||c.get('signature')!==signature||!p.exists||p.get('actor')!==actor||p.get('expiresAtMs')<=this.now())return fail(409,'proposal-expired-or-invalid');
        if(r.exists&&(r.get('signature')!==signature||r.get('id')!==id))return fail(409,'request-id-reused');
        if(!r.exists)t.create(request,{signature,id});
        if(c.get('status')==='proposed')t.update(change,{status:'prepared'});
      });
      return this.apply(uid,id);
    }
    if(existing)return this.apply(uid,id);
    const source=await this.sourceRef(uid).get();
    await this.cleanupMarkers(uid,source);
    const outcome=domain(structuredClone(sourceState(source).raw),now);
    if(!outcome||typeof outcome.ok!=='boolean')return fail(500,'invalid-domain-outcome');
    const n=countDelta(outcome.changed??{});
    let response:Receipt|undefined, plan:Plan|undefined, binary:ReturnType<typeof pack>|undefined,reasons:string[]=[];
    if(!outcome.ok||n===0) {
      response={ok:outcome.ok,status:outcome.ok?'unchanged':'rejected',result:sanitizeResult(outcome.result),...(outcome.reason?{reason:outcome.reason}:{})};
    } else {
      plan=await this.buildPlan(uid,source,outcome,restore,add);
      reasons=risks(op,plan.changed,now);
      if(req.forcePreview)reasons.push('requested-preview');
      if(reasons.length)response={ok:true,status:'needs_confirmation',proposalId:id,changedCount:n,reasons,preview:previewRows(plan.changed),expiresAt:now+PREVIEW_TTL};
      binary=pack(plan);
    }
    await this.journal.runTransaction(async t=>{
      const [r,c]=await t.getAll(request,change);
      if(r.exists){if(r.get('signature')!==signature||r.get('id')!==id)return fail(409,'request-id-reused');return;}
      if(c.exists)return fail(409,'command-identity-conflict');
      t.create(request,{signature,id});
      if(!binary){t.create(change,{status:'no-change',op,actor,signature,receiptJson:JSON.stringify(response)});return;}
      this.writeParts(t,uid,id,'staged',binary.parts,now+(reasons.length?PREVIEW_TTL+DAY_MARGIN:TTL));
      t.create(change,{status:reasons.length?'proposed':'prepared',op,actor,signature,token:hash(signature+':'+binary.descriptor.sha),stageProof:binary.descriptor,applyUntilMs:now+PREVIEW_TTL,...(response?{receiptJson:JSON.stringify(response)}:{}),createdAtMs:now});
      if(reasons.length)t.create(proposal,{actor,op,argsJson:JSON.stringify(args),expiresAtMs:now+PREVIEW_TTL,ontimeAiExpiresAt:new Date(now+PREVIEW_TTL)});
    });
    return this.apply(uid,id);
  }
}
const DAY_MARGIN=86_400_000;
