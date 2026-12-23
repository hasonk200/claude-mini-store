import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
export const digest=x=>createHash('sha256').update(x).digest('hex');
// Must be called under the local update lock. Store digests, never source text or usage values.
export async function ledger(dir){
 const file=path.join(dir,'snapshot-bindings.json');
 let data;try{data=JSON.parse(await fs.readFile(file,'utf8'))}catch(e){if(e.code!=='ENOENT')throw Error('snapshot_ledger_unreadable');data={version:1,snapshots:{},runs:{}}}
 if(data.version!==1||!data.snapshots||!data.runs)throw Error('snapshot_ledger_invalid');
 async function save(){const tmp=file+'.'+randomUUID()+'.tmp';await fs.writeFile(tmp,JSON.stringify(data),{flag:'wx',mode:0o600});await fs.rename(tmp,file)}
 async function bind(runId,raw,payload,dryRun,preview){
  if(!/^quota-[a-z0-9-]{1,100}$/i.test(runId))throw Error('invalid_run_id');
  const canonical=r=>({trackerId:r.trackerId,weekly:r.weekly?{mode:r.weekly.mode,value:r.weekly.value}:null,short:r.short?{mode:r.short.mode,value:r.short.value}:null,observedAt:r.observedAt,resetAt:r.resetAt??null});
  const fingerprint=digest(JSON.stringify({observedAt:raw.observedAt,records:(raw.records||[]).map(canonical).sort((a,b)=>String(a.trackerId).localeCompare(String(b.trackerId)))}));
  const keys=[fingerprint,...payload.records.map(r=>'row:'+digest(JSON.stringify(canonical(r))))];
  if(keys.some(k=>data.snapshots[k]&&data.snapshots[k]!==runId))throw Error('snapshot_already_bound_to_other_run');
  const payloadHash=digest(JSON.stringify(payload)),previewHash=preview===null?null:digest(JSON.stringify(preview));
  const key=runId,prev=data.runs[key];
  // A separate explicit confirmation must match the dry run exactly; do not silently use newly replaced file.
  if(prev?.phase==='preview'&&(prev.fingerprint!==fingerprint||prev.payloadHash!==payloadHash||prev.previewHash!==previewHash))throw Error('snapshot_changed_since_preview');
  for(const k of keys)data.snapshots[k]=runId;data.runs[key]={fingerprint,payloadHash,previewHash,phase:preview===null?'export':dryRun?'preview':'reserved'};
  await save();
  return payloadHash;
 }
 async function submitted(runId,receipt){if(!data.runs[runId])return; data.runs[runId].phase='receipt'; await save()}
 async function discardPreview(runId){const r=data.runs[runId];if(r?.phase==='preview'){r.phase='discarded';await save()}}
 async function pendingAttempt(runId){const r=data.runs[runId];return r?.phase==='reserved'}
 return{bind,submitted,pendingAttempt,discardPreview};
}
