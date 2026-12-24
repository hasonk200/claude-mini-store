// Real update CLI + 3 separate browser launches, only synthetic data and loopback.
import http from 'node:http';
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {fixture} from './snapshot-fixture.mjs';
import {openBrowser,trackerPage} from '../lib.mjs';
const exec=promisify(execFile),auto=fileURLToPath(new URL('../',import.meta.url)),root=path.resolve(auto,'..');
const temp=await fs.mkdtemp(path.join(os.tmpdir(),'qt-bridge-'));
process.env.LOCALAPPDATA=temp;
if(process.env.CHROMIUM)process.env.QUOTA_TEST_CHROMIUM=process.env.CHROMIUM;
const server=http.createServer(async(req,res)=>{try{
 const pathname=new URL(req.url,'http://localhost').pathname;
 const p=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
 if(!p.startsWith(root+path.sep))throw Error();
 res.setHeader('content-type',p.endsWith('.js')?'text/javascript':p.endsWith('.css')?'text/css':p.endsWith('.html')?'text/html':'application/octet-stream');
 res.end(await fs.readFile(p));
}catch{res.writeHead(404).end()}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const cfg={trackerUrl:'http://127.0.0.1:'+server.address().port+'/?mode=agent&quotaEnv=test',providers:{'gpt-plus':{codexPoolConfirmed:true}}};
const cfgFile=path.join(temp,'config.json'),snap=path.join(temp,'synthetic-snapshot.json');
const invoke=async(...more)=>{
 const win=process.platform==='win32';
 const argv=win?['-NoProfile','-NonInteractive','-File',path.join(auto,'update-quota.ps1'),'-Config',cfgFile,'-Snapshot',snap,...(more.includes('--dry-run')?['-DryRun']:[])]:[path.join(auto,'cli.mjs'),'update','--config',cfgFile,'--snapshot',snap,...more];
 return JSON.parse((await exec(win?'pwsh.exe':process.execPath,argv,{timeout:30000})).stdout.trim());
};
let ctx;
try{
 await fs.writeFile(cfgFile,JSON.stringify(cfg));
 ctx=await openBrowser(cfg);
 const page=await trackerPage(ctx,cfg,true);
 const names=['gpt plus','Claude','Gemini','Antigravity','Muse'];
 const seed={version:1,active:'q0',trackers:names.map((name,i)=>({id:'q'+i,name,weekDay:1,weekTime:'07:35',sessionHours:5,warnAt:80,sessionResetAt:null,modeW:'used',modeS:'used',autoReset:false,icon:'auto',iconData:'',stopped:false,logs:[]}))};
 await page.evaluate(seed=>localStorage.setItem('quota-tracker-v1',JSON.stringify(seed)),seed);
 await page.reload();await page.getByTestId('agent-open-round').click();await page.waitForURL(/mode=agent/);
 assert.equal(await page.evaluate(()=>window.QuotaRuntime.production),false);
 await ctx.close();ctx=null;await fs.writeFile(snap,JSON.stringify(fixture()));
 const dry=await invoke('--dry-run');assert.equal(dry.collected,5);assert.equal(dry.batchSubmissions,0);assert.equal(dry.completed,0);
 const t=performance.now(),commit=await invoke(),ms=Math.round(performance.now()-t);
 assert.equal(commit.completed,5);assert.equal(commit.batchSubmissions,1);assert.equal(commit.dryRun,false);
 const repeat=await invoke();assert.equal(repeat.completed,5);assert.equal(repeat.batchSubmissions,0);assert.equal(repeat.STOP_ALL_ACTIONS,true);
 ctx=await openBrowser(cfg);const p=await trackerPage(ctx,cfg);
 const logs=await p.evaluate(()=>JSON.parse(localStorage.getItem('quota-tracker-v1')).trackers.map(t=>t.logs.length));
 assert.deepEqual(logs,[1,1,1,1,1]);
 console.log(JSON.stringify({test:'synthetic prototype snapshot via CLI; loopback only',dryRunWrites:0,firstBatch:1,repeatWrites:0,storedRows:5,fixtureCliMs:ms}));
}finally{if(ctx)await ctx.close();await new Promise(r=>server.close(r));await fs.rm(temp,{recursive:true,force:true})}
