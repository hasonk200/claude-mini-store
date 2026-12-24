// No storage/credentials here. A completed batch is a hard stop, even across runs.
export async function syncRound({status,receipt,preview,submit,read,dryRun=false}){
 const start=performance.now();let batchSubmissions=0;
 const before=await status(); if(!before?.runId||!Array.isArray(before.pending))throw Error('owner_must_start_run');
 const id=before.runId;
 if(before.complete||!before.pending.length)return{runId:id,batchSubmissions,elapsedMs:Math.round(performance.now()-start),completed:before.completed,pending:[],requiresComputerUse:false,STOP_ALL_ACTIONS:true};
 const r=await read(before.pending);
 // An individual provider may fail; only successful pending IDs go into this one envelope.
 const valid=r.records.filter(x=>before.pending.includes(x.trackerId)),payload={version:1,runId:id,records:valid};
 let result=null;
 if(valid.length){if((await status()).runId!==id)throw Error('run_changed');
  result=await preview(payload);
  if(!dryRun&&result.results.some(x=>x.status==='ready')){batchSubmissions++;result=await submit(payload);}
 }
 // Never resubmit on timeout. Original receipt, not whichever run is active now.
 const after=await receipt(id);
 if(after.runId!==id||!Array.isArray(after.pending))throw Error('run_changed_check_original_receipt');
 const failed=new Set([...(r.pending||[]),...(result?.results||[]).filter(x=>x.status==='invalid').map(x=>x.trackerId)]);
 const manual=after.pending.filter(k=>failed.has(k));
 return{runId:id,dryRun,collected:valid.length,batchSubmissions,elapsedMs:Math.round(performance.now()-start),completed:after.completed,pending:after.pending,requiresComputerUse:manual.length>0,computerUseFor:manual,sources:r.sources,result,STOP_ALL_ACTIONS:after.complete};
}
