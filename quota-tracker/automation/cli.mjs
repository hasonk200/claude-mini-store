import {snapshotRead} from './snapshot.mjs';import {lockUpdate} from './run-lock.mjs';
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath}from'node:url';import {createInterface}from'node:readline/promises';
import {syncRound} from './sync.mjs';
import {checkTrackerUrl,collect,keys,openBrowser,readJson,stateDir,trackerPage} from './lib.mjs';
const here=path.dirname(fileURLToPath(import.meta.url));
const args=process.argv.slice(2),cmd=args.shift();
function arg(n){const i=args.indexOf(n);return i>=0?args[i+1]:undefined}
const cfgFile=arg('--config')||path.join(here,'config.json');let cfg;
let ctx,unlock;const out=x=>console.log(JSON.stringify(x,null,2));
try{
 if(arg('--config')&&!fs.existsSync(cfgFile))throw Error('config_not_found');
 cfg=readJson(fs.existsSync(cfgFile)?cfgFile:path.join(here,'config.example.json'));
 const snapshot=arg('--snapshot');
 if(args.includes('--snapshot')&&(!snapshot||snapshot.startsWith('--')))throw Error('snapshot_path_required');
 const read=ids=>snapshot?snapshotRead(readJson(path.resolve(snapshot)),ids,cfg):collect(ids,cfg,ctx);
 if(cmd==='setup'){
  unlock=await lockUpdate(stateDir());ctx=await openBrowser(cfg,true);await trackerPage(ctx,cfg,true);
  console.log('Use this dedicated browser to sign in yourself. Start a round using the owner control. You may also sign into provider usage pages in this profile. No password is collected. After setup press Enter.');
  const rl=createInterface({input:process.stdin,output:process.stdout});await rl.question('');rl.close();
 }else if(cmd==='collect'){
  const runId=arg('--run-id'),selected=(arg('--pending')||'').split(',').filter(Boolean);
  if(!runId||!selected.length||selected.some(k=>!keys.includes(k)))throw Error('supply_owner_run_id_and_pending_ids');
  if(!cfg.trackerUrl)throw Error('confirm_current_subscription_settings');
  checkTrackerUrl(cfg.trackerUrl);
  unlock=await lockUpdate(stateDir());ctx=await openBrowser(cfg);
  const page=await trackerPage(ctx,cfg),status=await page.evaluate(()=>window.quota.getStatus());
  if(!status.settingsKnown||runId!==status.runId)throw Error('confirm_current_subscription_settings');
  const pending=selected.filter(id=>status.pending.includes(id));
  const r=await read([...new Set(pending)]),payload={version:1,runId,records:r.records};
  let file=null;if(r.records.length){const dir=stateDir();fs.mkdirSync(dir,{recursive:true});file=path.join(dir,'quota-'+Date.now()+'-'+process.pid+'.json');fs.writeFileSync(file,JSON.stringify(payload,null,2),{flag:'wx',mode:0o600})}
  out({file,collected:r.records.length,submitted:0,pending:r.pending,requiresComputerUse:r.pending.length>0,sources:r.sources});
 }else if(cmd==='update'){
  unlock=await lockUpdate(stateDir());ctx=await openBrowser(cfg);let p=await trackerPage(ctx,cfg);
  const expected=checkTrackerUrl(cfg.trackerUrl);
  function verifyPage(){const u=new URL(p.url());if(u.origin!==expected.origin||u.pathname!==expected.pathname||u.searchParams.get('mode')!=='agent')throw Error('tracker_page_changed')}
  const browserCall=(fn,arg)=>{verifyPage();return p.evaluate(fn,arg)};
  out(await syncRound({status:async()=>{const s=await browserCall(()=>window.quota.getStatus());if(!s.settingsKnown)throw Error('confirm_current_subscription_settings');return s},receipt:id=>browserCall(id=>window.quota.getReceipt(id),id),preview:d=>browserCall(x=>window.quota.preview(x),d),submit:d=>browserCall(x=>window.quota.submit(x),d),read,dryRun:args.includes('--dry-run')}));
 }else throw Error('unknown_command');
}catch(e){console.error('QUOTA_STOP: '+(/^[a-z][a-z0-9_]{1,80}$/.test(e.message)?e.message:'setup_or_browser_error_check_receipt'));process.exitCode=1}
finally{try{if(ctx)await ctx.close()}finally{if(unlock)await unlock()}}
