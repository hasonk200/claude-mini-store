// Explicit owner-authorized Windows source collection, never against production storage.
// QUOTA_PROTOTYPE_DIR points to reviewed local prototype. No quota values printed.
import http from 'node:http';import assert from 'node:assert/strict';import fs from 'node:fs/promises';import path from 'node:path';import os from 'node:os';import {fileURLToPath} from 'node:url';import {execFile} from 'node:child_process';import {promisify} from 'node:util';import {openBrowser,trackerPage,stateDir} from '../lib.mjs';import {ledger} from '../binding.mjs';import {snapshotRead} from '../snapshot.mjs';import {runPrototype} from '../prototype.mjs';import {roundFlow} from '../round-flow.mjs';
if(process.env.QUOTA_ISOLATED_QA==='1'){
 const local=JSON.parse(await fs.readFile(new URL('../config.json',import.meta.url),'utf8')).prototype;
 process.env.QUOTA_PROTOTYPE_DIR=local.directory;process.env.QUOTA_PROTOTYPE_SHA=local.collectorSha256;process.env.QUOTA_UIA_SHA=local.uiaSha256;
 if(local.claudeMenuLabel)process.env.QUOTA_CLAUDE_MENU_LABEL=local.claudeMenuLabel;
}
if(process.platform!=='win32'||!process.env.QUOTA_PROTOTYPE_DIR)throw Error('explicit_windows_live_test_required');
const exec=promisify(execFile),auto=fileURLToPath(new URL('../',import.meta.url)),root=path.resolve(auto,'..');
const temp=await fs.mkdtemp(path.join(os.tmpdir(),'quota-isolated-live-'));process.env.LOCALAPPDATA=temp;
if(process.env.CHROMIUM)process.env.QUOTA_TEST_CHROMIUM=process.env.CHROMIUM;
const server=http.createServer(async(req,res)=>{try{const n=new URL(req.url,'http://localhost').pathname,p=path.resolve(root,'.'+(n==='/'?'/index.html':n));if(!p.startsWith(root+path.sep))throw Error();res.setHeader('content-type',p.endsWith('.js')?'text/javascript':p.endsWith('.css')?'text/css':p.endsWith('.html')?'text/html':'application/octet-stream');res.end(await fs.readFile(p))}catch{res.writeHead(404).end()}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const cfg={trackerUrl:'http://127.0.0.1:'+server.address().port+'/?mode=agent&quotaEnv=test',prototype:{directory:process.env.QUOTA_PROTOTYPE_DIR,collectorSha256:process.env.QUOTA_PROTOTYPE_SHA,uiaSha256:process.env.QUOTA_UIA_SHA,claudeMenuLabel:process.env.QUOTA_CLAUDE_MENU_LABEL},providers:{'gpt-plus':{codexPoolConfirmed:true}}};
// Isolated GPT slot intentionally stands for Codex ONLY, never asserts equivalence to ChatGPT App.
let ctx,rounds=[];
try{
 const config=path.join(temp,'config.json');await fs.writeFile(config,JSON.stringify(cfg));
 console.log("QA_BROWSER_START");ctx=await openBrowser(cfg);console.log("QA_BROWSER_OPEN");const p=await trackerPage(ctx,cfg,true);console.log("QA_OWNER_PAGE");
 const seed={version:1,active:'q0',trackers:['gpt plus','Claude','Gemini','Antigravity','Muse'].map((name,i)=>({id:'q'+i,name,weekDay:1,weekTime:'07:35',sessionHours:5,warnAt:80,sessionResetAt:null,modeW:'used',modeS:'used',autoReset:false,icon:'auto',iconData:'',stopped:false,logs:[]}))};
 await p.evaluate(seed=>localStorage.setItem('quota-tracker-v1',JSON.stringify(seed)),seed);assert.equal(await p.evaluate(()=>window.QuotaRuntime.production),false);console.log("QA_READY");const book=await ledger(stateDir());
 for(let i=0;i<3;i++){const started=performance.now();let r;
  try{let raw;r=await roundFlow({ctx,cfg,book,oneClick:true,dryRun:false,raw:()=>raw,read:async ids=>{raw=await runPrototype(cfg);console.log(JSON.stringify({trial:i+1,collectorMs:raw.totalMs,readable:raw.okCount}));return snapshotRead(raw,ids,cfg)},started})}
  catch(e){console.log(JSON.stringify({trial:i+1,error:'one_click_failed',ms:Math.round(performance.now()-started),diagnostic:/^[a-z_]+$/.test(e.message)?e.message:'browser_or_source_failure'}));continue}
  const summary={trial:i+1,ms:Math.round(performance.now()-started),internalMs:r.totalMs,completed:r.completed,pending:r.pending,sources:r.sources?.map(s=>({id:s.trackerId,status:s.status,reason:s.reason,source:s.source})),invalid:r.result?.results?.filter(x=>x.status==='invalid').map(x=>({id:x.trackerId,error:x.error})),batch:r.batchSubmissions,ack:r.syncConfirmed,complete:r.STOP_ALL_ACTIONS,runId:r.runId};
  rounds.push(summary);console.log(JSON.stringify(summary));
 }
 const p2=await trackerPage(ctx,cfg);const counts=await p2.evaluate(()=>JSON.parse(localStorage.getItem('quota-tracker-v1')).trackers.map(t=>t.logs.length));
 console.log(JSON.stringify({counts,uniqueRounds:new Set(rounds.map(r=>r.runId)).size,completeTrials:rounds.filter(r=>r.complete&&r.completed===5).length,productionWrites:0,gptSlot:'Codex only; no App parity claim'}));
 if(rounds.every(r=>r.completed===5&&r.complete)&&rounds.length===3){assert.equal(new Set(rounds.map(r=>r.runId)).size,3);assert.deepEqual(counts,[3,3,3,3,3]);}
}finally{if(ctx){let timer;try{await Promise.race([ctx.close(),new Promise((_,reject)=>timer=setTimeout(()=>reject(Error('qa_browser_close_timeout')),15000))])}catch{console.log('QA_BROWSER_CLOSE_TIMEOUT');server.closeAllConnections();server.close();process.exit(1)}finally{clearTimeout(timer)}}server.closeAllConnections();await new Promise(r=>server.close(r));await fs.rm(temp,{recursive:true,force:true})}
