import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {digest} from './binding.mjs';
const exec=promisify(execFile);
export async function prototypePreflight(cfg){
 const spec=cfg.prototype;
 if(!spec||!path.isAbsolute(spec.directory)||!['collectorSha256','uiaSha256'].every(k=>/^[0-9a-f]{64}$/i.test(spec[k]||'')))throw Error('configure_pinned_prototype');
 const names=['collect-quota.mjs','uia-read.ps1'],bytes=await Promise.all(names.map(n=>fs.readFile(path.join(spec.directory,n))));
 if(bytes.some((raw,i)=>digest(raw)!==spec[['collectorSha256','uiaSha256'][i]].toLowerCase()))throw Error('prototype_sha_mismatch');
 return {names,bytes};
}
export async function runPrototype(cfg){
 const {names,bytes}=await prototypePreflight(cfg);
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
  return raw;
 }finally{await fs.rm(temp,{recursive:true,force:true})}
}
