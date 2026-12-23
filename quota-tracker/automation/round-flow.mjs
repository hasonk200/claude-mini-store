import {checkTrackerUrl,trackerPage} from './lib.mjs';
import {syncRound} from './sync.mjs';
// Shared actual CLI orchestration and isolated verification.
export async function roundFlow({ctx,cfg,book,oneClick,dryRun,read,raw,started=performance.now(),replacePreview=false}){
  const expected=checkTrackerUrl(cfg.trackerUrl),prod=expected.hostname==='hasonk200.github.io'&&!expected.searchParams.has('quotaEnv');
  const verifyStatus=st=>{if(prod&&st.scopeType!=='firebase')throw Error('production_account_not_ready');if(!prod&&st.scopeType!=='local')throw Error('isolated_local_storage_required')};
  let p=await trackerPage(ctx,cfg,oneClick);
  if(oneClick){
   await p.waitForFunction(()=>typeof window.quota?.getStatus==='function');
   const st=await p.evaluate(()=>window.quota.getStatus());verifyStatus(st);
   if(st.complete&&st.receipts.some(r=>!['synced','local'].includes(r.syncState)))throw Error('previous_round_sync_pending');
   if(st.runId&&await book.pendingAttempt(st.runId)&&st.complete){await book.submitted(st.runId,st);return {runId:st.runId,recovered:true,completed:st.completed,batchSubmissions:0,STOP_ALL_ACTIONS:true};}
   else{
    await p.getByTestId(st.complete?'agent-new-round':'agent-open-round').click({timeout:10000});
    await p.waitForURL(u=>u.origin===expected.origin&&u.pathname===expected.pathname&&u.searchParams.get('mode')==='agent',{timeout:15000});
    await p.waitForFunction(()=>typeof window.quota?.getStatus==='function');
   }

  }
  function verifyPage(){const u=new URL(p.url());if(u.origin!==expected.origin||u.pathname!==expected.pathname||u.searchParams.get('mode')!=='agent')throw Error('tracker_page_changed')}
  const browserCall=(fn,arg)=>{verifyPage();return p.evaluate(fn,arg)};
  return {...await syncRound({verifyStatus,bind:async(id,payload,preview,dry)=>{if(raw()){if(replacePreview)await book.discardPreview(id);return book.bind(id,raw(),payload,dry,preview)}},recordReceipt:(id,st)=>raw()&&st.receipts.every(r=>['synced','local'].includes(r.syncState))?book.submitted(id,st):undefined,status:()=>browserCall(()=>window.quota.getStatus()),receipt:id=>browserCall(id=>window.quota.getReceipt(id),id),preview:d=>browserCall(x=>window.quota.preview(x),d),submit:d=>browserCall(x=>window.quota.submit(x),d),read,dryRun:dryRun}),totalMs:Math.round(performance.now()-started)};
}
