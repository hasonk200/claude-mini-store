import test from 'node:test';import assert from 'node:assert/strict';import os from 'node:os';import fs from 'node:fs/promises';import path from 'node:path';import {digest} from '../binding.mjs';import {runPrototype,prototypePreflight} from '../prototype.mjs';
test('direct collector uses pinned copies, accepts fresh partial, never consumes old original snapshot',async()=>{const d=await fs.mkdtemp(path.join(os.tmpdir(),'quota-proto-fixture-'));try{
 const source="import{writeFileSync}from'node:fs';writeFileSync(new URL('./last-collect.json',import.meta.url),JSON.stringify({observedAt:new Date().toISOString(),dryRun:true,providers:[],records:[]}));process.exit(1);",helper='# fixture';
 await fs.writeFile(path.join(d,'collect-quota.mjs'),source);await fs.writeFile(path.join(d,'uia-read.ps1'),helper);await fs.writeFile(path.join(d,'last-collect.json'),'old file');
 const cfg={prototype:{directory:d,collectorSha256:digest(source),uiaSha256:digest(helper)}};
 const r=await runPrototype(cfg);assert.equal(r.dryRun,true);assert.equal(await fs.readFile(path.join(d,'last-collect.json'),'utf8'),'old file');
 await fs.writeFile(path.join(d,'uia-read.ps1'),'altered');await assert.rejects(prototypePreflight(cfg),/sha_mismatch/);
}finally{await fs.rm(d,{recursive:true,force:true})}});
