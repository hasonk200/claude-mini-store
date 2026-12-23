import {desktopRead} from './providers/desktop.mjs';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import {fileURLToPath} from 'node:url';
import {execFile,spawn} from 'node:child_process';import {promisify} from 'node:util';import {createInterface} from 'node:readline';
import {agy,codex,claudeExport,usageText} from './providers/readers.mjs';
const here=path.dirname(fileURLToPath(import.meta.url)), exec=promisify(execFile);
export const keys=['gpt-plus','claude','gemini','antigravity','muse'];
const fail=m=>{throw Error(m)};
const clock=()=>new Date().toISOString();
export function stateDir(){return path.join(process.env.LOCALAPPDATA||os.homedir(),'QuotaTrackerV2')}
function smallFile(file,max=65536){const stat=fs.statSync(file);if(!stat.isFile()||stat.size>max)fail('invalid_input_file');return fs.readFileSync(file,'utf8').replace(/^\uFEFF/,'')}
export function readJson(file){return JSON.parse(smallFile(file))}
const hosts={'gpt-plus':['chatgpt.com'],claude:['claude.ai'],gemini:['gemini.google.com'],antigravity:['antigravity.google.com'],muse:[]};
function validUrl(input,allowed){const u=new URL(input);if(u.protocol!=='https:'||!allowed.includes(u.hostname)||u.username||u.password||u.port)fail('unapproved_origin');return u}
export function checkTrackerUrl(s){const u=new URL(s);const local=['127.0.0.1','localhost','[::1]'].includes(u.hostname); if(u.username||u.password||u.searchParams.get('mode')!=='agent'||!((u.protocol==='https:'&&u.hostname==='hasonk200.github.io'&&!u.port&&u.pathname==='/claude-mini-store/quota-tracker/')||(local&&['http:','https:'].includes(u.protocol))))fail('invalid_tracker_url');return u}
export async function openBrowser(cfg,setup=false){
 let chromium;try{({chromium}=await import('playwright'))}catch{fail('install_local_playwright')}
 // No CDP socket, profile attach, cookies(), storageState(), or regular browser profile.
 const target=checkTrackerUrl(cfg.trackerUrl),local=target.hostname!=='hasonk200.github.io';
 const browser=local&&process.env.QUOTA_TEST_CHROMIUM?{executablePath:process.env.QUOTA_TEST_CHROMIUM}:{channel:cfg.browserChannel||'chrome'};
 const ctx=await chromium.launchPersistentContext(path.join(stateDir(),local?'isolated-test-browser':'isolated-browser'),{...browser,headless:!setup,timeout:15000});
 if(local&&target.searchParams.get('quotaEnv')==='test')await ctx.route('**/*',r=>new URL(r.request().url()).origin===target.origin?r.continue():r.abort());
 return ctx;
}
export async function trackerPage(ctx,cfg,setup=false){
 const u=checkTrackerUrl(cfg.trackerUrl),p=await ctx.newPage();if(setup)u.searchParams.set('mode','owner');await p.goto(u.href,{waitUntil:'domcontentloaded',timeout:18000});
 if(new URL(p.url()).origin!==u.origin||new URL(p.url()).pathname!==u.pathname)fail('tracker_redirected');
 if(!setup)await p.waitForFunction(()=>typeof window.quota?.getStatus==='function',null,{timeout:10000});
 return p;
}
async function panelText(ctx,id,d){
 if(!ctx||!d?.url||!d.panelName)fail('dom_not_configured');
 const u=validUrl(d.url,hosts[id]),p=await ctx.newPage();
 try{
  await p.goto(u.href,{waitUntil:'domcontentloaded',timeout:12000});
  const final=new URL(p.url()); if(final.origin!==u.origin || final.pathname!==u.pathname)fail('login_or_redirect');
  const region=d.role==='main' && id==='gemini' && u.pathname==='/usage'?p.getByRole('main'):p.getByRole(d.role||'region',{name:d.panelName,exact:true});
  await region.waitFor({state:'visible',timeout:3500});
  if(await region.count()!==1)fail('ambiguous_panel');
  if(d.accountLabel){let b=p.getByRole('button',{name:d.accountLabel,exact:true});if(await b.count()!==1||!await b.isVisible())fail('account_not_confirmed')}
  if(new URL(p.url()).origin!==u.origin||new URL(p.url()).pathname!==u.pathname)fail('page_changed');
  const s=await region.innerText({timeout:2000});if(!s.trim()||s.length>8192)fail('invalid_usage_region');return (!s.trim().toLowerCase().startsWith(d.panelName.toLowerCase())?d.panelName+'\n':'')+s;
 }finally{await p.close()}
}
const argsForApp={windowsHide:true,timeout:9000,maxBuffer:512*1024,encoding:'utf8',shell:false};
function command(name){return process.platform==='win32'?name+'.exe':name}
function codexFile(){if(process.platform!=='win32')return 'codex';
 const arch={x64:'x64',arm64:'arm64'}[process.arch],target={x64:'x86_64',arm64:'aarch64'}[process.arch];
 const loc=path.join(process.env.APPDATA||'','npm','node_modules','@openai','codex','node_modules','@openai','codex-win32-'+arch,'vendor',target+'-pc-windows-msvc','bin','codex.exe');
 return fs.existsSync(loc)?loc:'codex.exe';
}
async function codexRead(){
 const js=process.platform==='win32'?path.join(process.env.APPDATA||'','npm','node_modules','@openai','codex','bin','codex.js'):null;
 const useNode=js&&fs.existsSync(js);
 const child=spawn(useNode?process.execPath:codexFile(),[...(useNode?[js]:[]),'app-server','--listen','stdio://'],{shell:false,windowsHide:true,stdio:['pipe','pipe','ignore']});
 const rl=createInterface({input:child.stdout}), send=o=>child.stdin.write(JSON.stringify(o)+'\n');
 try {return await new Promise((resolve,reject)=>{
  const done=(f,x)=>{clearTimeout(timer);f(x)},timer=setTimeout(()=>done(reject,Error('codex_timeout')),8500);
  child.once('error',()=>done(reject,Error('codex_unavailable')));child.once('exit',()=>done(reject,Error('codex_exit')));
  child.stdin.on('error',()=>done(reject,Error('codex_io')));
  rl.on('line',line=>{if(line.length>65536)return done(reject,Error('large_reply'));
   let m;try{m=JSON.parse(line)}catch{return}
   if(m.id===1){if(m.error)return done(reject,Error('codex_initialize'));send({method:'initialized',params:{}});send({method:'account/rateLimits/read',id:2})}
   if(m.id===2){if(m.error)return done(reject,Error('codex_read'));done(resolve,m.result)}
  });
  send({method:'initialize',id:1,params:{clientInfo:{name:'quota_tracker',version:'2.0'},capabilities:{}}});
 })}finally{rl.close();child.stdin.end();if(child.exitCode===null){const killer=setTimeout(()=>child.kill(),1500);killer.unref();child.once('close',()=>clearTimeout(killer))}}
}
export async function official(id,opt){
 if(id==='antigravity' && opt.useAgy!==false){let out;try{out=await exec(command('agy'),['usage','--json'],argsForApp)}catch(e){const loc=path.join(process.env.LOCALAPPDATA||'','agy','bin','agy.exe');if(e.code!=='ENOENT'||process.platform!=='win32'||!fs.existsSync(loc))throw e;out=await exec(loc,['usage','--json'],argsForApp)}return agy(JSON.parse(out.stdout),clock())}
 if(id==='gpt-plus'&&opt.codexPoolConfirmed===true)return codex(await codexRead(),clock());
 if(id==='claude'&&opt.claudeExportConfirmed===true)return claudeExport(readJson(path.join(stateDir(),'claude-quota.json')),clock());
 fail('official_not_configured');
}
async function uia(id,u){
 if(process.platform!=='win32'||!u?.panelName||!u?.processName)fail('uia_not_configured');
 if(!u.windowTitle && !/^(Claude|ChatGPT|Muse|Antigravity)$/i.test(u.processName))fail('window_title_required');
 if(!/^(Claude|ChatGPT|Muse|Antigravity|msedge|chrome|firefox)$/i.test(u.processName))fail('unapproved_process');
 // Named parameters only. Do not override Windows execution policy or change user settings.
 const args=['-NoProfile','-NonInteractive','-File',path.join(here,'providers','read-uia.ps1'),'-ProcessName',u.processName,...(u.windowTitle?['-WindowTitle',u.windowTitle]:[]),'-PanelName',u.panelName];
 let out;try{out=await exec('pwsh.exe',args,argsForApp)}catch(e){if(e.code!=='ENOENT')throw e;out=await exec('powershell.exe',args,argsForApp)}
 return usageText(id,out.stdout,clock());
}
async function ocr(id,config){
 // Image must be a user-supplied fresh crop of this provider's usage panel only.
 if(!config?.png||!path.isAbsolute(config.png)||path.extname(config.png).toLowerCase()!=='.png')fail('ocr_not_configured');
 const s=fs.statSync(config.png),age=Date.now()-s.mtimeMs;if(!s.isFile()||s.size>2_000_000||age<0||age>120000)fail('stale_or_large_crop');
 const {stdout}=await exec(command('tesseract'),[config.png,'stdout','-l',config.lang||'eng','--psm','6'],argsForApp);
 return usageText(id,stdout,s.mtime.toISOString());
}
export async function collect(ids,cfg,ctx){
 // Only foreground readers share a queue; CLIs and background DOM can run concurrently.
 let queue=Promise.resolve();
 const serial=action=>{const result=queue.then(action);queue=result.catch(()=>{});return result};
 const rows=await Promise.all(ids.map(async trackerId=>{
 const t0=performance.now(),opt=cfg.providers?.[trackerId]||{},attempts=[];
 if(!keys.includes(trackerId))return{trackerId,pending:true,attempts:['unsupported_provider']};
 const fns={official:()=>official(trackerId,opt),uia:()=>serial(()=>uia(trackerId,opt.uia)),desktop:()=>serial(()=>desktopRead(trackerId,opt.desktop)),dom:async()=>usageText(trackerId,await panelText(ctx,trackerId,opt.dom),clock()),ocr:()=>ocr(trackerId,opt.ocr)};
 for(const source of (trackerId==='gemini'?['official','dom','desktop','uia','ocr']:['official','desktop','uia','dom','ocr'])){const fn=fns[source];
  try{const record=await fn();return{trackerId,source,elapsedMs:Math.round(performance.now()-t0),record}}catch(e){
   // Never include command output, personal page text, or paths in failure reports.
   const code=/^[a-z][a-z0-9_]{1,60}$/.test(e.message)?e.message:'unavailable_or_unrecognized';
   attempts.push(source+':'+code);
  }
 }
 return{trackerId,pending:true,elapsedMs:Math.round(performance.now()-t0),attempts};
 }));
 return {records:rows.filter(r=>r.record).map(r=>r.record),sources:rows.map(({record,...v})=>v),pending:rows.filter(r=>r.pending).map(r=>r.trackerId)};
}
