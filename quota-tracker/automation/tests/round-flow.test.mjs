import test from 'node:test';import assert from 'node:assert/strict';import {roundFlow} from '../round-flow.mjs';
const cfg={trackerUrl:'http://localhost:9999/?mode=agent&quotaEnv=test'};
function mock({complete=false,syncState='local',scopeType='local'}={}){
 let run=complete?'quota-prev':null,url='',clicked=[],submitted=0,done=complete;
 const status=()=>({runId:run,scopeType,complete:done,completed:done?1:0,pending:done?[]:['muse'],receipts:done?[{syncState}]:[]});
 const page={goto:async href=>{url=href},url:()=>url,waitForFunction:async()=>{},waitForURL:async fn=>assert.ok(fn(new URL(url))),getByTestId:n=>({click:async()=>{clicked.push(n);run='quota-next';done=false;url=cfg.trackerUrl}}),evaluate:async(fn,arg)=>{
  const text=String(fn);if(text.includes('quota.getStatus')||text.includes('quota.getReceipt'))return status();
  if(text.includes('quota.preview'))return {runId:run,results:[{status:'ready'}]};
  if(text.includes('quota.submit')){submitted++;done=true;return {results:[{status:'submitted'}]}}
  throw Error('unexpected_call');
 }};
 return {ctx:{newPage:async()=>page},clicked,get submits(){return submitted}};
}
const book={pendingAttempt:async()=>false,bind:async()=>{},submitted:async()=>{}};
const run=m=>roundFlow({ctx:m.ctx,cfg,book,oneClick:true,dryRun:false,raw:()=>null,read:async()=>({records:[{trackerId:'muse'}],pending:[],sources:[]})});
test('one click opens first owner round and submits once',async()=>{const m=mock();const r=await run(m);assert.deepEqual(m.clicked,['agent-open-round']);assert.equal(m.submits,1);assert.equal(r.STOP_ALL_ACTIONS,true)});
test('one click can open next only when previous receipt confirmed',async()=>{const m=mock({complete:true});await run(m);assert.deepEqual(m.clicked,['agent-new-round']);const n=mock({complete:true,syncState:'pending'});await assert.rejects(run(n),/previous_round_sync_pending/);assert.equal(n.submits,0)});
test('one click refuses unexpected storage identity before writing',async()=>{const m=mock({scopeType:'firebase'});await assert.rejects(run(m),/isolated_local_storage_required/);assert.equal(m.submits,0)});
