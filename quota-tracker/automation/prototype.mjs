import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {digest} from './binding.mjs';
const exec=promisify(execFile);
export async function prototypePreflight(cfg){
 const spec=cfg.prototype;
 if(!spec||!path.isAbsolute(spec.directory)||!['collectorSha256','uiaSha256'].every(k=>/^[0-9a-f]{64}$/i.test(spec[k]||'')))throw Error('configure_pinned_prototype');
 const names=['collect-quota.mjs','uia-read.ps1'],bytes=await Promise.all(names.map(n=>fs.readFile(path.join(spec.directory,n))));
 if(bytes.some((raw,i)=>digest(raw)!==spec[['collectorSha256','uiaSha256'][i]].toLowerCase()))throw Error('prototype_sha_mismatch');
 return {names,bytes};
}
export function parseClaudePlan(raw){
 if(!raw||!Array.isArray(raw.rows)||raw.rows.length!==2||!Number.isFinite(Date.parse(raw.observedAt)))throw Error('claude_plan_invalid');
 const take=(kind)=>{
  const rows=raw.rows.filter(x=>typeof x==='string'&&x.length<=180&&kind.test(x));
  if(rows.length!==1)throw Error('claude_plan_ambiguous');
  const matches=[...rows[0].matchAll(/(?:已使用\s*(\d+(?:\.\d+)?)\s*%|(\d+(?:\.\d+)?)\s*%\s*used)/gi)];
  if(matches.length!==1)throw Error('claude_usage_ambiguous');
  const value=Number(matches[0][1]??matches[0][2]);if(!Number.isFinite(value)||value<0||value>100)throw Error('claude_usage_invalid');
  return {value,mode:'used'};
 };
 return {trackerId:'claude',weekly:take(/^本週|^Weekly/i),short:take(/^5\s*小時|^5[- ]hour|^目前工作階段|^Current session/i),observedAt:new Date(raw.observedAt).toISOString()};
}
export function parseGeminiPlan(raw){
 if(!raw||!Array.isArray(raw.rows)||raw.rows.length!==2||!Number.isFinite(Date.parse(raw.observedAt)))throw Error('gemini_plan_invalid');
 const take=kind=>{const a=raw.rows.filter(x=>typeof x==='string'&&x.length<=200&&kind.test(x));if(a.length!==1||/剩餘|remaining/i.test(a[0]))throw Error('gemini_plan_ambiguous');const m=[...a[0].matchAll(/(?<![.\d-])(\d+(?:\.\d+)?)\s*%/g)];if(m.length!==1)throw Error('gemini_amount_ambiguous');const v=Number(m[0][1]);if(!Number.isFinite(v)||v<0||v>100)throw Error('gemini_amount_invalid');return {value:v,mode:'used'}};
 return {trackerId:'gemini',weekly:take(/^每週上限|^Weekly limit/i),short:take(/^目前使用量|^Current usage/i),observedAt:new Date(raw.observedAt).toISOString()};
}
export async function runPrototype(cfg){
 const {names,bytes}=await prototypePreflight(cfg);
 // New Claude version: the usage panel is under Settings, not directly in the profile menu.
 // Optional exact local profile label; do not click arbitrary elements or modify settings.
 let claude;const label=cfg.prototype.claudeMenuLabel;
 if(process.platform==='win32'&&typeof label==='string'&&label.length>0&&label.length<=80){
  const helper=fileURLToPath(new URL('./providers/prepare-claude.ps1',import.meta.url));
  try{const pre=await exec('pwsh.exe',['-NoProfile','-NonInteractive','-File',helper,'-MenuLabel',label],{timeout:15000,windowsHide:true,maxBuffer:4096});claude=parseClaudePlan(JSON.parse(pre.stdout))}catch{/* original collector independently reports pending */}
 }
 const temp=await fs.mkdtemp(path.join(os.tmpdir(),'quota-prototype-run-'));
 try{
  await Promise.all(names.map((n,i)=>fs.writeFile(path.join(temp,n),bytes[i],{flag:'wx',mode:0o600})));
  const start=Date.now();
  // Prototype exits 1 on partial results, but never accept an absent/stale file.
  try{await exec(process.execPath,[path.join(temp,names[0])],{cwd:temp,timeout:95000,maxBuffer:128*1024,windowsHide:true})}catch(e){if(e.code!==1)throw Error('prototype_failed_or_timed_out')}
  const output=path.join(temp,'last-collect.json'),stat=await fs.stat(output);
  if(stat.mtimeMs+10<start||!stat.isFile()||stat.size>65536)throw Error('prototype_output_invalid');
  const raw=JSON.parse(await fs.readFile(output,'utf8'));
  if(Date.parse(raw.observedAt)<start-1000)throw Error('prototype_not_fresh');
  // The reviewed original may mark a partial weekly-only Claude result ok. Prefer the independently scoped
  // two-window read only when its original short window is absent, never manufacture a reset time.
  if(claude&&Array.isArray(raw.providers)&&Array.isArray(raw.records)){
   const match=raw.providers.filter(p=>p.trackerId==='claude');
   if(match.length===1&&(match[0].status!=='ok'||!match[0].record?.short)){
    Object.assign(match[0],{status:'ok',requiresComputerUse:false,source:'app-uia',record:claude});
    raw.records=raw.records.filter(r=>r.trackerId!=='claude');raw.records.push(claude);raw.okCount=raw.providers.filter(p=>p.status==='ok').length;
   }
  }
  const gs=raw.providers?.filter(x=>x.trackerId==='gemini');
  if(process.platform==='win32'&&gs?.length===1&&(gs[0].status!=='ok'||!gs[0].record?.short)){
   try{const helper=fileURLToPath(new URL('./providers/read-gemini-visible.ps1',import.meta.url));const p=await exec('pwsh.exe',['-NoProfile','-NonInteractive','-File',helper],{timeout:12000,windowsHide:true,maxBuffer:8192});const g=parseGeminiPlan(JSON.parse(p.stdout));
    Object.assign(gs[0],{status:'ok',requiresComputerUse:false,source:'chrome-uia',record:g});raw.records=raw.records.filter(r=>r.trackerId!=='gemini');raw.records.push(g);raw.okCount=raw.providers.filter(p=>p.status==='ok').length;
    // The fallback has a fresh observation later than the original aggregate stamp.
    raw.observedAt=new Date().toISOString();
   }catch{/* keep honest pending */}
  }
  return raw;
 }finally{await fs.rm(temp,{recursive:true,force:true})}
}
