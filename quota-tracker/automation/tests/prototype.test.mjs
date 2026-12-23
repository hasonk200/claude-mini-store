import test from 'node:test';import assert from 'node:assert/strict';import os from 'node:os';import fs from 'node:fs/promises';import path from 'node:path';import {digest} from '../binding.mjs';import {runPrototype,prototypePreflight,parseClaudePlan,parseGeminiPlan} from '../prototype.mjs';
test('direct collector uses pinned copies, accepts fresh partial, never consumes old original snapshot',async()=>{const d=await fs.mkdtemp(path.join(os.tmpdir(),'quota-proto-fixture-'));try{
 const source="import{writeFileSync}from'node:fs';writeFileSync(new URL('./last-collect.json',import.meta.url),JSON.stringify({observedAt:new Date().toISOString(),dryRun:true,providers:[],records:[]}));process.exit(1);",helper='# fixture';
 await fs.writeFile(path.join(d,'collect-quota.mjs'),source);await fs.writeFile(path.join(d,'uia-read.ps1'),helper);await fs.writeFile(path.join(d,'last-collect.json'),'old file');
 const cfg={prototype:{directory:d,collectorSha256:digest(source),uiaSha256:digest(helper)}};
 const r=await runPrototype(cfg);assert.equal(r.dryRun,true);assert.equal(await fs.readFile(path.join(d,'last-collect.json'),'utf8'),'old file');
 await fs.writeFile(path.join(d,'uia-read.ps1'),'altered');await assert.rejects(prototypePreflight(cfg),/sha_mismatch/);
}finally{await fs.rm(d,{recursive:true,force:true})}});

test('Claude new promotional twofold label does not confuse percentages or fabricate reset',()=>{const raw={observedAt:new Date().toISOString(),rows:['5 小時限制2 倍2 倍使用量，至 1月3日 止已使用 0%','本週將於 週五，上午 9:00 重設已使用 42%']};const r=parseClaudePlan(raw);assert.equal(r.short.value,0);assert.equal(r.weekly.value,42);assert.ok(!('resetAt' in r));assert.throws(()=>parseClaudePlan({...raw,rows:[raw.rows[0],raw.rows[0]]}))});

test('Gemini fallback only accepts its distinct exact labeled usage rows',()=>{const raw={observedAt:new Date().toISOString(),rows:['目前使用量 0% 將於下午 12:00 重設','每週上限 7%']};assert.equal(parseGeminiPlan(raw).short.value,0);assert.throws(()=>parseGeminiPlan({...raw,rows:['目前使用量 0%','每週上限 7% remaining']}));});

test('Windows DateTime fractional precision normalizes to the unchanged website schema',()=>{const r=parseGeminiPlan({observedAt:'2026-12-23T18:00:00.1234567Z',rows:['目前使用量 0%','每週上限 7%']});assert.equal(r.observedAt,'2026-12-23T18:00:00.123Z')});
