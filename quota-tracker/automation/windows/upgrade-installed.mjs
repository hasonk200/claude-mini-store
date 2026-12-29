// CLI for the separately installed Windows Quota Window. No account, network or quota data access.
import fs from 'node:fs';import path from 'node:path';import os from 'node:os';
import {fileURLToPath} from 'node:url';import {createHash,randomUUID} from 'node:crypto';
const opts=process.argv.slice(2),[flag,folder]=opts;
if(!['--check','--apply'].includes(flag)||opts.length!==2||!path.isAbsolute(folder))throw Error('Usage: node upgrade-installed.mjs --check|--apply ABSOLUTE_QUOTA_WINDOW_FOLDER');
const manifestDir=path.dirname(fileURLToPath(import.meta.url)),root=fs.realpathSync(folder);
const manifest=JSON.parse(fs.readFileSync(path.join(manifestDir,'quota-window-upgrade.json'),'utf8'));
const hash=b=>createHash('sha256').update(b).digest('hex'),tasks=[];
for(const name of ['quota-flow.mjs','quota-diagnostics.mjs','quota-flow.test.mjs','quota-oneclick.mjs','quota-window.ps1','claude-window.ps1','tracker-chrome.ps1']){
 const m=manifest[name],dst=path.join(root,name);if(!fs.lstatSync(dst).isFile())throw Error('Missing regular file: '+name);
 const source=fs.readFileSync(dst);if(hash(source)===m.after)continue;if(hash(source)!==m.before)throw Error('Local code differs. Nothing changed: '+name);
 let buf=source;for(const [offset,del,insert] of [...m.edits].reverse())buf=Buffer.concat([buf.subarray(0,offset),Buffer.from(insert),buf.subarray(offset+del)]);
 if(hash(buf)!==m.after)throw Error('Patch did not verify: '+name);tasks.push({dst,buf,source});
}
const resources={'weekly-reset.mjs':'providers/weekly-reset.mjs','quota-tracker-bridge-readers/lib.mjs':'lib.mjs'};
for(const n of ['weekly-reset.mjs','readers.mjs','desktop.mjs','read-uia.ps1','desktop-quota.ps1'])resources['quota-tracker-bridge-readers/providers/'+n]='providers/'+n;
for(const [name,src] of Object.entries(resources)){
 const dst=path.join(root,name),buf=fs.readFileSync(path.join(manifestDir,'..',src));
 for(let d=path.dirname(dst);d!==root;d=path.dirname(d))if(fs.existsSync(d)&&!fs.lstatSync(d).isDirectory())throw Error('Unexpected resource directory: '+name);
 if(fs.existsSync(dst)){if(!fs.lstatSync(dst).isFile()||!fs.readFileSync(dst).equals(buf))throw Error('Different existing resource. Nothing changed: '+name);continue;}
 tasks.push({dst,buf,source:null});
}
if(flag==='--check'||!tasks.length)console.log('Checked; '+tasks.length+' code files need updating.');
else{
 const backup=fs.mkdtempSync(path.join(os.tmpdir(),'quota-window-before-')),done=[];
 try{for(const t of tasks){fs.mkdirSync(path.dirname(t.dst),{recursive:true});
   if(t.source&&!fs.readFileSync(t.dst).equals(t.source)||!t.source&&fs.existsSync(t.dst))throw Error('Install interrupted: a file changed.');
   if(t.source)fs.writeFileSync(path.join(backup,path.basename(t.dst)),t.source,{flag:'wx'});
   const tmp=t.dst+'.'+randomUUID()+'.tmp';try{fs.writeFileSync(tmp,t.buf,{flag:'wx'});fs.renameSync(tmp,t.dst)}finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp)}
   done.push(t);if(hash(fs.readFileSync(t.dst))!==hash(t.buf))throw Error('Could not verify '+path.basename(t.dst));
 }
 console.log('Installed and re-read '+tasks.length+' files. Backup: '+backup);
 }catch(e){for(const t of done.reverse()){if(t.source)fs.writeFileSync(t.dst,t.source);else fs.unlinkSync(t.dst);}throw e;}
}
