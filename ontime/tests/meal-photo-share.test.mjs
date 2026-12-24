import './_tz.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
import {captureTime,exifOriginal} from '../js/exif.js';
import {eligibleMeals,smartPhotoPlan,renderPhotoPanel} from '../js/meal-photo-share.js';

function fixture(date,offset,little=true) {
  const t=Buffer.alloc(128);t.write(little?'II':'MM');
  const u16=(p,n)=>t[little?'writeUInt16LE':'writeUInt16BE'](n,p),u32=(p,n)=>t[little?'writeUInt32LE':'writeUInt32BE'](n,p);
  u16(2,42);u32(4,8);u16(8,1);u16(10,0x8769);u16(12,4);u32(14,1);u32(18,28);
  u16(28,offset?2:1);
  [[0x9003,20,68,date],[0x9011,7,88,offset]].filter(x=>x[3]).forEach(([tag,len,p,txt],i)=>{
    let e=30+12*i;u16(e,tag);u16(e+2,2);u32(e+4,len);u32(e+8,p);t.write(txt,p);
  });
  const h=Buffer.from([255,216,255,225,0,0]);h.writeUInt16BE(8+t.length,4);
  return Buffer.concat([h,Buffer.from('Exif\0\0'),t,Buffer.from([255,217])]);
}
for(const little of [true,false])test('EXIF 原始時間、offset 與 endian '+little,()=>{
  assert.equal(exifOriginal(fixture('2026:11:01 01:30:00','-04:00',little)),Date.parse('2026-11-01T05:30:00Z'));
  assert.equal(exifOriginal(fixture('2026:11:01 01:30:00','-05:00',little)),Date.parse('2026-11-01T06:30:00Z'));
  assert.equal(exifOriginal(fixture('2026:12:10 18:13:45',null,little)),new Date(2026,11,10,18,13,45).getTime());
});
test('bad/oversized pointer, truncated EXIF, impossible wall clock fail closed',()=>{
  const x=fixture('2026:02:31 25:00:00','+08:00');assert.equal(exifOriginal(x),null);
  x.fill(255,24,28);assert.equal(exifOriginal(x),null);for(const n of [0,1,7,22,40])assert.equal(exifOriginal(x.subarray(0,n)),null);
});
test('clock order EXIF > original picker file date > explicitly unconfirmed now',async()=>{
  const now=Date.parse('2026-12-10T21:00:00Z'),t=Date.parse('2026-12-10T17:00:00Z'),
    file=new Blob([fixture('2026:12:10 12:00:00','-05:00')]);
  assert.deepEqual(await captureTime(file,now-1000,now),{source:'exif',time:t});
  assert.deepEqual(await captureTime(new Blob([]),now-123,now),{source:'file',time:now-123});
  assert.deepEqual(await captureTime(new Blob([]),now+3600000,now),{source:'now',time:now});
});
test('90m inclusive, sort, skip cloud-only/occupied, unconfirmed future plans and deleted rows',()=>{
  const time=1e9,m=(id,mins,p={})=>({id,start:time+mins*60000,...p});
  const rows=[m('old',-91),m('edge',90),m('close',-4),m('remote',1,{hasPhoto:true}),m('planned',1,{confirmed:false}),m('del',2,{deletedAt:1})];
  assert.deepEqual(eligibleMeals(rows,time).map(m=>m.id),['close','edge']);assert.equal(smartPhotoPlan(rows,time,'exif','f').kind,'choose');
  assert.equal(smartPhotoPlan([rows[2]],time,'exif','f').kind,'attach');
  assert.equal(smartPhotoPlan([],time,'file','f').kind,'new');
  assert.equal(smartPhotoPlan([],time,'now','f').kind,'choose');
  assert.equal(smartPhotoPlan([rows[3]],time,'exif','f').kind,'choose');
  assert.deepEqual(smartPhotoPlan([m('dup',1,{photo:'f'})],time,'exif','f'),{kind:'duplicate',id:'dup'});
});
test('choices render textual meal names safely; single meal action does not imply cloud success',()=>{
  const html=renderPhotoPanel({status:'choose',source:'now',time:1e9,candidates:[{id:'x',name:'Fish & rice',start:1e9}]});
  assert.match(html,/Fish &amp; rice/);assert.match(html,/未有變更/);
  assert.match(renderPhotoPanel({status:'done',id:'x',label:'s'}),/已存本機/);
});
function inbox() {
  const entries=new Map(),base='https://local.test/app/';
  const cache={keys:async()=>[...entries.keys()].map(k=>new Request(k)),put:async(k,v)=>entries.set(k,v),match:async k=>entries.get(k.url||k)?.clone(),delete:async k=>entries.delete(k.url||k)};
  const ctx={self:{},caches:{open:async()=>cache},Date,Blob,Request,Response,URL,crypto:webcrypto};
  vm.runInNewContext(readFileSync(new URL('../share-inbox.js',import.meta.url),'utf8'),ctx);
  const send=(file,other)=>{const f=new FormData(); if(file)f.append('photo',file,'fixture.jpg');if(other)f.append('photo',other,'other.jpg');
    return ctx.self.OnTimeShareInbox.receive(new Request(base+'share-photo',{method:'POST',body:f}),base);};
  return {api:ctx.self.OnTimeShareInbox,send,entries,base,cache};
}
test('share POST 303 → unique scoped receipts; no filenames, text or fabricated mtime in inbox',async()=>{
  const {send,entries}=inbox(),a=new Blob(['synthetic'],{type:'image/jpeg'});
  const responses=await Promise.all([send(a),send(a)]);assert.ok(responses.every(x=>x.status===303));assert.equal(entries.size,2);
  assert.notEqual(responses[0].headers.get('location'),responses[1].headers.get('location'));
  const more=await Promise.all(Array.from({length:5},()=>send(a)));assert.equal(entries.size,4);assert.equal(more.filter(x=>x.headers.get('location').includes('photoError=full')).length,3);
  for(const [k,v] of entries){assert.match(k,/^https:\/\/local\.test\/app\/_local-photo-inbox\/[a-f\d-]{36}$/);assert.equal(v.headers.get('content-disposition'),null);assert.equal(v.headers.get('last-modified'),null);}
});
test('no partial saves for unsupported/multiple/empty files; old temporary blobs pruned',async()=>{
  const {api,send,entries,cache,base}=inbox(),a=new Blob(['f'],{type:'image/jpeg'});
  for(const args of [[],[a,a],[new Blob(['x'],{type:'text/plain'})],[new Blob([],{type:'image/jpeg'})]]){
    const r=await send(...args);assert.match(r.headers.get('location'),/photoError=/);assert.equal(entries.size,0);}
  await cache.put(base+'expired',new Response(a,{headers:{'X-OnTime-Received':String(Date.now()-api.TTL-1)}}));await api.prune(cache,Date.now());assert.equal(entries.size,0);
});
