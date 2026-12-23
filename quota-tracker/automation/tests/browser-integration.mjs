// Run separately after npm ci. Every provider response/identity is a fixture; never contact live services.
import http from 'node:http';import fs from 'node:fs/promises';import path from 'node:path';import{fileURLToPath}from'node:url';import assert from'node:assert/strict';import{chromium}from'playwright';
import{collect,trackerPage}from'../lib.mjs';import{usageText}from'../providers/readers.mjs';import{syncRound}from'../sync.mjs';
const folder=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const server=http.createServer(async(req,res)=>{try{let n=new URL(req.url,'http://test').pathname;let p=path.resolve(folder,'.'+(n==='/'?'/index.html':n));if(!p.startsWith(folder+path.sep))throw Error();res.setHeader('content-type',p.endsWith('.js')?'text/javascript':p.endsWith('.css')?'text/css':p.endsWith('.html')?'text/html':'application/octet-stream');res.end(await fs.readFile(p))}catch{res.writeHead(404).end()}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
let b;
try{
 b=await chromium.launch({headless:true,...(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{})});const ctx=await b.newContext({serviceWorkers:'block'});
 const urls={'gpt-plus':'https://chatgpt.com/usage',claude:'https://claude.ai/settings/usage',gemini:'https://gemini.google.com/usage',antigravity:'https://antigravity.google.com/usage'};
 const texts={'gpt-plus':'5-hour limit 93% remaining\nResets in 55m\nWeekly limit 80% remaining',claude:'Current session\n2% used\nResets in 30m\nWeekly limits\n97% used\nDuet\n$42',gemini:'Weekly limit 3% used\n5-hour limit 0% used\nResets in 15m',antigravity:'Weekly limit 92% remaining\n5-hour limit 90% remaining\nResets in 17m\nClaude and GPT models\nWeekly limit 33% remaining'};
 const labels={'gpt-plus':'Usage limits',claude:'Your plan',gemini:'Usage limits',antigravity:'Gemini Models'};
 const cfg={trackerUrl:origin+'/?mode=agent',providers:{}};
 for(const[id,url]of Object.entries(urls))cfg.providers[id]={useAgy:false,dom:{url,panelName:labels[id],role:id==='gemini'?'main':'region'}};
 await ctx.route('**/*',async route=>{const u=route.request().url(),id=Object.keys(urls).find(k=>urls[k]===u);
 if(u.startsWith(origin+'/'))await route.continue();
 else if(id){const tag=id==='gemini'?'main':'section';await route.fulfill({contentType:'text/html',body:'<'+tag+' aria-label="'+labels[id]+'"><h2>'+labels[id]+'</h2>'+texts[id].split('\n').map(s=>'<p>'+s+'</p>').join('')+'</'+tag+'>'})}
 else await route.fulfill({body:'',contentType:route.request().resourceType()==='script'?'text/javascript':'text/plain'})});
 const names=['gpt plus','Claude','Gemini','Antigravity','Muse'];const seed={version:1,active:'q0',trackers:names.map((name,i)=>({id:'q'+i,name,weekDay:1,weekTime:'07:35',sessionHours:5,warnAt:80,sessionResetAt:null,modeW:'used',modeS:'used',autoReset:false,icon:'auto',iconData:'',stopped:false,logs:[]}))};
 await ctx.addInitScript(({origin,seed})=>{if(location.origin===origin&&!localStorage.getItem('quota-tracker-v1'))localStorage.setItem('quota-tracker-v1',JSON.stringify(seed))},{origin,seed});
 const owner=await trackerPage(ctx,cfg,true);await owner.getByTestId('agent-open-round').click();await owner.waitForURL(/mode=agent/);const run=await owner.evaluate(()=>window.quota.getStatus());
 const p=await trackerPage(ctx,cfg);let writes=0,reads=0;
 const fn={status:()=>p.evaluate(()=>quota.getStatus()),receipt:id=>p.evaluate(id=>quota.getReceipt(id),id),preview:d=>p.evaluate(d=>quota.preview(d),d),submit:d=>{writes++;return p.evaluate(d=>quota.submit(d),d)},read:async ids=>{reads++;return collect(ids,cfg,ctx)}};
 const t=performance.now(),first=await syncRound(fn),ms=Math.round(performance.now()-t);
 assert.equal(first.runId,run.runId);assert.equal(writes,1);assert.equal(first.completed,4);assert.deepEqual(first.computerUseFor,['muse']);assert.equal(first.sources.filter(x=>x.source==='dom').length,4);
 const m=usageText('muse','Free plan 7% used',new Date().toISOString());await p.evaluate(d=>quota.submit(d),{version:1,runId:run.runId,records:[m]});const replay=await syncRound(fn);assert.equal(replay.STOP_ALL_ACTIONS,true);assert.equal(writes,1);assert.equal(reads,1);
 console.log(JSON.stringify({test:'localhost only, four intercepted DOM providers + synthetic manual Muse',fixtureMs:ms,batchedWrites:writes,replayProviderReads:0,receiptCount:replay.completed}));
}finally{if(b)await b.close();server.close()}
