// Everything up to saving runs in this PWA: no image analysis, analytics or external network requests.
import { captureTime } from './exif.js';
import { esc, icon } from './ui.js';
const MIN = 60000;
const WINDOW = 90*MIN, LIMIT=16*1024*1024, INBOX='ontime-share-inbox', TTL=10*MIN;
const idOK = id=>/^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i.test(id || '');
const sourceText={exif:'拍攝時間',file:'檔案時間',now:'收相時間（未確認）',manual:'手動時間'};
const reasons={source:'請從相簿重新分享，或在這裡直接揀相。',one:'一次只可以分享一張飯相。',format:'請揀 JPEG、PNG、WebP 或此裝置可以開啟的相片。',size:'原相超過 16 MiB，請先裁細或匯出較細的相片。',full:'暫存區已滿，請先完成手上的飯相，或者直接揀相。',unavailable:'呢張相未能讀到，冇改任何一餐。可以直接在這裡揀相。',storage:'相片未確認寫入裝置。請檢查空間後重試，唔好刪原相。',account:'帳戶仍在載入或已改變，冇再修改；請等同步穩定後重新揀相。',changed:'這一餐已被修改，為免蓋過新內容，冇作更改。',busy:'請先完成或取消手上的飯相。'};
const fmt=t=>new Intl.DateTimeFormat('zh-HK',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(t);
const whenInput=t=>{const d=new Date(t);return new Date(t-d.getTimezoneOffset()*MIN).toISOString().slice(0,16);};
const exact=(a,b)=>a && b && a.id===b.id && a.updatedAt===b.updatedAt && JSON.stringify(a)===JSON.stringify(b);
const safeMime=t=>/^image\/(jpeg|png|webp|heic|heif|avif)$/i.test(t);
const drawBtn=(cmd,label,id='')=>`<button type="button" class="btn btn-line btn-sm" data-photo-command="${cmd}"${id?' data-photo-id="'+esc(id)+'"':''}>${label}</button>`;
const card=(body)=>`<section class="card photo-share-status" aria-label="飯相入帳" aria-live="polite">${body}</section>`;

// Occupied includes cloud photos that are not downloaded yet. Planned meals are never silently confirmed.
export function eligibleMeals(meals, time) {
  return meals.filter(m=>!m.deletedAt && m.confirmed!==false && Number.isFinite(m.start) && Math.abs(m.start-time)<=WINDOW && !m.photo && !m.hasPhoto)
    .sort((a,b)=>Math.abs(a.start-time)-Math.abs(b.start-time)||a.start-b.start||String(a.id).localeCompare(String(b.id)));
}
export function smartPhotoPlan(meals,time,source,bitmap) {
  const duplicate=meals.find(m=>!m.deletedAt&&m.photo===bitmap&&Number.isFinite(m.start)&&Math.abs(m.start-time)<=WINDOW);
  if(duplicate)return {kind:'duplicate',id:duplicate.id};
  const candidates=eligibleMeals(meals,time);
  const occupied=meals.some(m=>!m.deletedAt&&Number.isFinite(m.start)&&Math.abs(m.start-time)<=WINDOW&&(m.hasPhoto||m.photo||m.confirmed===false));
  return {kind:source==='now'||candidates.length>1||(!candidates.length&&occupied)?'choose':candidates.length?'attach':'new',candidates};
}
export function renderPhotoPanel(p) {
  if(!p)return '';
  if(p.status==='working')return card('正在裝置上整理相片…');
  if(p.status==='error')return card(`<p>${esc(reasons[p.reason] || reasons.unavailable)}</p>${drawBtn('close','知道了')}`);
  if(p.status==='done')return card(`<h2 class="card-title">${p.duplicate?'呢張相之前已存低':'飯相已存本機'}</h2><p class="fine">${esc(p.label)}。雲端狀態以同步面板為準。</p><div class="btn-wrap">${drawBtn('edit','改這一餐／時間',p.id)}${p.canMove?drawBtn('separate','改為獨立一餐'):''}${p.canUndo?drawBtn('undo','復原這次加相'):''}${drawBtn('vision','AI 認菜（可選）',p.id)}${drawBtn('muse','複製給 Muse 的指令')}${drawBtn('close','完成')}</div>${p.hint?`<p class="fine">${esc(p.hint)}</p>`:''}`);
  if(p.status==='choose')return card(`<h2 class="card-title">飯相屬於邊一餐？</h2><p class="fine">${esc(sourceText[p.source])}：${esc(fmt(p.time))}。未有變更，唔會覆蓋已有相片。</p>
    <div class="btn-wrap">${p.candidates.map(m=>drawBtn('attach',esc(fmt(m.start))+' · '+esc(m.name||'用餐'),m.id)).join('')}${drawBtn('new','獨立開新一餐')}${drawBtn('cancel','唔加入')}</div>
    <label class="field"><span>改相片時間，重新配對</span><input type="datetime-local" data-photo-time value="${esc(whenInput(p.time))}"></label>`);
  return '';
}
export function photoImportControl() {
  return `<label class="btn btn-line btn-block file-btn">${icon('camera',16,2)} 揀張飯相 · 自動對餐<input class="sr-only" type="file" accept="image/jpeg,image/png,image/webp,image/heif,image/heic,image/avif" data-photo-picker></label>`;
}
async function pruneLocalInbox() {
  if(!globalThis.caches || !(await caches.has(INBOX)))return null;
  const c=await caches.open(INBOX), now=Date.now();
  for(const req of await c.keys()) {
    const h=await c.match(req), at=Number(h?.headers.get('X-OnTime-Received'));
    if(!Number.isFinite(at)||at<=0||at>now||now-at>=TTL)await c.delete(req);
  }
  return c;
}

export function installMealPhotoShare({ui,store,actions,render,toast,now,compressPhoto,ownerKey,openMeal,describePhoto}) {
  let pending=null, receipt=null, busy=false;
  const show=p=>{ui.photoShare=p;render();};
  const remove=async p=>{if(p?.key && globalThis.caches && await caches.has(INBOX))await (await caches.open(INBOX)).delete(p.key);};
  const stripQuery=()=>{const u=new URL(location.href);u.searchParams.delete('sharedPhoto');u.searchParams.delete('photoError');history.replaceState(null,'',u);};
  // A cleanup error must never describe an already-durable write as a failed save.
  const consume=async p=>{let clean=true;try {await remove(p);} catch {clean=false;} stripQuery();return clean;};
  const cleanupNotice=()=>toast('飯相已存；原相暫存會在下次開啟時清理');
  const localOK=()=>store.status().persistent&&!store.status().saveError;
  const check=owner=>{if(owner == null || owner!==ownerKey())throw Error('account');};
  const err=e=>Object.hasOwn(reasons,e?.message)?e.message:'unavailable';
  const find=id=>store.get().meals.find(m=>m.id===id);
  const choose=p=> {const c=eligibleMeals(store.get().meals,p.time);show({status:'choose',candidates:c.map(m=>({id:m.id,start:m.start,name:m.name})),time:p.time,source:p.source});};
  const done=(id,label,dup=false)=>show({status:'done',id,label,duplicate:dup,canUndo:!!receipt&&!dup,canMove:!!receipt?.before&&!dup});
  async function flush() { await store.flush(); if(!localOK())throw Error('storage'); }

  async function commit(p,id=null,{automatic=false}={}) {
    if(p!==pending)return;
    const write=async()=>{
      await store.refreshFromDisk(); check(p.owner); if(!store.status().persistent)throw Error('storage');
      const meals=store.get().meals;
      const prior=meals.find(m=>m.photoImportId===p.id);
      const plan=smartPhotoPlan(meals,p.time,p.source,p.bitmap);
      if(prior||plan.kind==='duplicate') {
        if(prior)await flush();
        const mid=prior?.id || plan.id;
        const clean=await consume(p); check(p.owner); pending=null;receipt=null;done(mid,fmt(find(mid)?.start || p.time),true);if(!clean)cleanupNotice();return;
      }
      // Re-evaluate inside the same keyed lock. If another tab/cloud listener filled a meal, don't overwrite it.
      if(automatic && !['attach','new'].includes(plan.kind)) {choose(p);return;}
      if(automatic) id=plan.kind==='attach'?plan.candidates[0].id:null;
      const before=id?find(id):null;
      if(id && !eligibleMeals(meals,p.time).some(m=>m.id===id)){ choose(p);return; }
      const opts={photo:p.bitmap,hasPhoto:true,photoImportId:p.id};
      const mid=actions.saveMeal(id?{id,...opts}:{start:p.time,end:null,confirmed:true,verified:{start:false},...opts},now());
      const after=structuredClone(find(mid)); await flush(); check(p.owner);
      if(!exact(after,find(mid)))throw Error('changed');
      receipt={id:mid,before:before?structuredClone(before):null,after,owner:p.owner,time:p.time};
      const clean=await consume(p);check(p.owner);pending=null;done(mid,`${before?'已配對':'已新增'} ${fmt(after.start)} · ${after.name || '用餐'}`);if(!clean)cleanupNotice();
    };
    if(navigator.locks?.request) await navigator.locks.request('ontime-meal-photo-write',write);
    else if(p.key) { // Installed-share browsers normally support Web Locks. Never race shared tabs without it.
      throw Error('unavailable');
    } else await write();
  }
  async function begin(file,{id=crypto.randomUUID(),key=null,lastModified=0}={}) {
    if(pending||busy){toast(reasons.busy);return;}
    busy=true;receipt=null; const owner=ownerKey();
    try {
      if(!file || !safeMime(file.type) || file.size<=0)throw Error('format'); if(file.size>LIMIT)throw Error('size');
      check(owner); if(!store.status().persistent)throw Error('storage'); show({status:'working'});
      const [{time,source},bitmap]=await Promise.all([captureTime(file,lastModified,now()),compressPhoto(file)]);
      if(!/^data:image\/jpeg;base64,/.test(bitmap))throw Error('format');
      check(owner); pending={owner,id,key,time,source,bitmap}; await commit(pending,null,{automatic:true});
    } catch(e){ pending=null;receipt=null;show({status:'error',reason:err(e)}); }
    finally{busy=false;}
  }
  async function reviseReceipt(separate=false) {
    const r=receipt;if(!r)return;
    await store.refreshFromDisk();check(r.owner);
    if(!exact(find(r.id),r.after)){receipt=null;throw Error('changed');}
    let newId;
    store.update(d=>{
      const i=d.meals.findIndex(m=>m.id===r.id);if(i<0 || !exact(d.meals[i],r.after))throw Error('changed');
      if (r.before) d.meals[i]=structuredClone(r.before); else d.meals.splice(i,1);
      if(separate){
        newId=store.uid('meal'); d.meals.push({id:newId,start:r.time,end:null,confirmed:true,verified:{start:false},name:'',place:'',note:'',
          photo:r.after.photo,hasPhoto:true,photoImportId:r.after.photoImportId});
      }
    });
    const after=newId?structuredClone(find(newId)):null; await flush();
    check(r.owner);
    if(newId){receipt={...r,id:newId,before:null,after};done(newId,'已改為獨立一餐 · '+fmt(r.time));}
    else{receipt=null;show(null);toast('已復原這次飯相變更');}
  }
  async function command(c,id) {
    if(busy)return;busy=true;
    try{
      if(c==='cancel'||c==='close'){if(c==='cancel')await remove(pending);stripQuery();pending=receipt=null;show(null);return;}
      if(c==='edit'){openMeal(id);return;}
      if(c==='undo'||c==='separate'){await reviseReceipt(c==='separate');return;}
      if(c==='vision'){
        if(store.demoMode||!describePhoto){toast('相片分析未啟用，飯相保留在原餐次。');return;}
        const owner=ownerKey();check(owner);
        const before=find(id);if(!before||before.name||!before.photo){toast('請先同步相片，或在餐次內修改已有菜名。');return;}
        const consent=window.confirm('只將這一餐已同步的相片發送到 Google Gemini 認菜名？可能產生 API 用量；不傳其他餐、備註、GPS 或帳戶資料。結果不會自動寫入。');
        if(!consent)return;
        if(navigator.onLine===false){toast('離線中，未有將相片送出。');return;}
        try{
          const result=await describePhoto(id);
          const b64=before.photo.split(',')[1]||'';
          const bytes=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));
          const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
          if(result?.mealId!==id || result.photoSha256!==hash){toast('雲端同本機相片仍未一致；冇改菜名。');return;}
          check(owner);if(!exact(before,find(id))){toast(reasons.changed);return;}
          if(!result.name){toast('未能肯定菜式，冇改菜名。');return;}
          if(!window.confirm('AI 建議菜名：「'+result.name+'」。要寫入這一餐？'))return;
          check(owner);if(!exact(before,find(id))){toast(reasons.changed);return;}
          const form=[...document.querySelectorAll('form[data-form="meal"]')].find(f=>f.elements.namedItem('id')?.value===id);
          if(form){
            const input=form.elements.namedItem('name');
            if(!input||input.value.trim()){toast('表格已有菜名，未覆蓋。');return;}
            input.value=result.name;input.dispatchEvent(new Event('input',{bubbles:true}));
            toast('已填入菜名；按「儲存修改」先寫入');return;
          }
          actions.saveMeal({id,name:result.name},now());await flush();toast('已按你確認的菜名儲存');
        } catch(e) {toast(esc(e?.message || '相片分析暫時不可用；飯相仍已保存。'));}
        return;
      }
      if(c==='muse'){
        const view=ui.photoShare, mid=view?.id, owner=ownerKey();if(!mid)return;check(owner);
        const prompt='請只讀 OnTime 餐次 '+mid+' 的飯相，建議一道菜名。睇唔清就講唔肯定，唔好估餐廳或地點，等我確認先改。';
        try{await navigator.clipboard.writeText(prompt);toast('已複製文字；未有向 Muse 傳送相片');}
        catch{if(view===ui.photoShare && owner===ownerKey())show({...view,hint:prompt});}
        return;
      }
      if((c==='attach'||c==='new') && pending)await commit(pending,c==='attach'?id:null);
    }catch(e){show({status:'error',reason:err(e)});pending=receipt=null;}finally{busy=false;}
  }
  document.addEventListener('click',e=>{
    const el=e.target.closest?.('[data-photo-command]'); if(el){e.preventDefault();void command(el.dataset.photoCommand,el.dataset.photoId);}
  });
  document.addEventListener('change',e=>{
    const el=e.target;
    if(el.matches?.('[data-photo-picker]') && el.files?.[0]){
      const f=el.files[0];el.value='';void begin(f,{lastModified:f.lastModified}); return;
    }
    if(el.matches?.('[data-photo-time]')&&pending&&!busy){
      const v=new Date(el.value).getTime();
      if(!Number.isFinite(v)||v>now()+5*MIN||v<=0){toast('請填有效、唔係將來嘅時間'); return;}
      pending.time=v; pending.source='manual';choose(pending);
    }
  });
  void (async()=>{
    const params=new URL(location.href).searchParams, id=params.get('sharedPhoto');
    try {
      const c=await pruneLocalInbox();
      if(params.has('photoError')){show({status:'error',reason:params.get('photoError')});stripQuery();return;}
      if(!id)return;
      if(store.demoMode || !idOK(id) || !c)throw Error('unavailable');
      const base=new URL('.',location.href), key=new URL('_local-photo-inbox/'+id,base).href;
      const stored=await c.match(key); if(!stored)throw Error('unavailable');
      await begin(await stored.blob(),{id,key});
    } catch(e){if(id)show({status:'error',reason:err(e)});}
  })();
  // A confirmed account change invalidates the old inbox choice and undo receipt.
  // Keep neither candidate names nor prior photo data in the new account's UI.
  return () => { pending=null;receipt=null;ui.photoShare=null; };
}
