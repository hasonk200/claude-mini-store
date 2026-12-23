import {ledger} from './binding.mjs';import {runPrototype,prototypePreflight} from './prototype.mjs';
import {snapshotRead} from './snapshot.mjs';import {lockUpdate} from './run-lock.mjs';
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath}from'node:url';import {createInterface}from'node:readline/promises';
import {roundFlow} from './round-flow.mjs';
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
 let raw;const read=async ids=>{if(snapshot||cmd==='one-click'){raw=snapshot?readJson(path.resolve(snapshot)):await runPrototype(cfg);return snapshotRead(raw,ids,cfg)}return collect(ids,cfg,ctx)};
 if(cmd==='setup'){
  unlock=await lockUpdate(stateDir());ctx=await openBrowser(cfg,true);await trackerPage(ctx,cfg,true);
  console.log('Use this dedicated browser to sign in yourself. Start a round using the owner control. You may also sign into provider usage pages in this profile. No password is collected. After setup press Enter.');
  const rl=createInterface({input:process.stdin,output:process.stdout});await rl.question('');rl.close();
 }else if(cmd==='collect'){
  const runId=arg('--run-id'),selected=(arg('--pending')||'').split(',').filter(Boolean);
  if(!runId||!selected.length||selected.some(k=>!keys.includes(k)))throw Error('supply_owner_run_id_and_pending_ids');
  unlock=await lockUpdate(stateDir());const r=await read([...new Set(selected)]),payload={version:1,runId,records:r.records};
  let file=null;if(r.records.length){const dir=stateDir();if(raw)await(await ledger(dir)).bind(runId,raw,payload,true,null);fs.mkdirSync(dir,{recursive:true});file=path.join(dir,'quota-'+Date.now()+'-'+process.pid+'.json');fs.writeFileSync(file,JSON.stringify(payload,null,2),{flag:'wx',mode:0o600})}
  out({file,collected:r.records.length,submitted:0,pending:r.pending,requiresComputerUse:r.pending.length>0,sources:r.sources});
 }else if(cmd==='update'||cmd==='one-click'){
  unlock=await lockUpdate(stateDir());const started=performance.now(),book=await ledger(stateDir());
  if(args.includes('--replace-preview')&&(cmd!=='update'||!snapshot||!args.includes('--dry-run')))throw Error('replace_preview_requires_snapshot_dry_run');
  if(cmd==='one-click'&&(snapshot||args.includes('--dry-run')))throw Error('one_click_requires_live_collection');
  if(cmd==='one-click')await prototypePreflight(cfg);
  ctx=await openBrowser(cfg);
  out(await roundFlow({ctx,cfg,book,oneClick:cmd==='one-click',dryRun:args.includes('--dry-run'),read,raw:()=>raw,started,replacePreview:args.includes('--replace-preview')}));
 }else throw Error('unknown_command');
}catch(e){console.error('QUOTA_STOP: '+(/^[a-z][a-z0-9_]{1,80}$/.test(e.message)?e.message:'setup_or_browser_error_check_receipt'));process.exitCode=1}
finally{
 let closed=true;
 if(ctx){let timer;try{await Promise.race([ctx.close(), new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('browser_close_timeout')),15000)})])}
 catch{closed=false;console.error('QUOTA_STOP: browser_close_timeout_lock_retained');process.exitCode=1}
 finally{clearTimeout(timer)}}
 if(closed&&unlock)await unlock();
 if(!closed)process.exit(1);
}
