import type {Express, NextFunction, Request, Response} from 'express';
import {planText} from './quick-language.js';
import {decodeQuickMedia, interpretQuickMedia, type MediaInput, type QuickMediaProvider, type Suggestion} from './quick-media.js';

export const TRIGGERS = ['alarm_dismiss','wifi_leave_home','wifi_join_home','bt_car_connect','nfc_tap','sleep_focus_on'] as const;
export type Trigger=typeof TRIGGERS[number];
const ACTIONS=['leave_home','join_home','start_sleep','wake'] as const;
export type Mapping=typeof ACTIONS[number];
type Prefs=Partial<Record<Trigger,boolean>>&{btAction?:Mapping|null,nfcAction?:Mapping|null};
export interface QuickActor {uid:string;scopes:readonly string[];grantId?:string;name?:string}
export type ToolResponse=Record<string,any>;
type Awaitable<T>=T|Promise<T>;
export type QuickDeps<A extends QuickActor=QuickActor> = {
  authenticate:(req:Request)=>Awaitable<A>;
  execute:(actor:A,op:string,args:Record<string,unknown>,opts:{requestId:string,preview:boolean})=>Awaitable<ToolResponse>;
  applyEvent:(actor:A,event:{trigger:Trigger,at:number,meta?:{action:Mapping}},requestId:string)=>Awaitable<ToolResponse>;
  confirm:(actor:A,proposalId:string,requestId:string)=>Awaitable<ToolResponse>;
  loadPrefs:(uid:string)=>Awaitable<Prefs>;
  savePrefs:(uid:string,patch:Prefs)=>Awaitable<unknown>;
  manageIdentity:(req:Request)=>Awaitable<string|{uid:string}>;
  media?:QuickMediaProvider; now?:()=>number;
};
const defaults={alarm_dismiss:false,wifi_leave_home:false,wifi_join_home:false,bt_car_connect:false,nfc_tap:false,sleep_focus_on:false,btAction:null,nfcAction:null};
export function quickError(status:number, code:string){return Object.assign(new Error(code),{status,code});}
function bag(obj:unknown):obj is Record<string,any>{return obj!==null && typeof obj==='object'&&!Array.isArray(obj)&&[Object.prototype,null].includes(Object.getPrototypeOf(obj));}
function fields(obj:unknown,names:readonly string[]){if(!bag(obj)||Object.keys(obj).some(x=>!names.includes(x)))throw quickError(400,'invalid_fields');return obj;}
function id(value:unknown){if(typeof value!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_-]{7,95}$/.test(value))throw quickError(400,'invalid_request_id');return value;}
function ref(value:unknown){if(typeof value!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/.test(value)||value.includes('..'))throw quickError(400,'invalid_reference');return value;}
/** UTC epoch milliseconds, or a full timestamp with timezone. Bare DC/browser local times are rejected. */
export function instant(value:unknown){
  if(typeof value==='number' && Number.isSafeInteger(value) && value>=946684800000&&value<=4102444800000)return value;
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(value))throw quickError(400,'invalid_timestamp');
  const date=value.slice(0,10), midnight=Date.parse(date+'T00:00:00Z'),n=Date.parse(value);
  if(!Number.isFinite(midnight)||new Date(midnight).toISOString().slice(0,10)!==date||!Number.isFinite(n)||n<946684800000||n>4102444800000)throw quickError(400,'invalid_timestamp');return n;
}
function permit(actor:QuickActor,...scopes:string[]){if(!actor?.uid||!scopes.some(x=>actor.scopes.includes(x)))throw quickError(403,'insufficient_scope');}
export function normalizePrefs(input:Prefs|null|undefined):Required<Prefs> {
  const p:any={...defaults};for(const key of TRIGGERS)p[key]=input?.[key]===true;
  for(const key of ['btAction','nfcAction'] as const) if(ACTIONS.includes(input?.[key] as Mapping))p[key]=input![key];return p;
}
function patchPrefs(obj:unknown):Prefs{
  const p=fields(obj,[...TRIGGERS,'btAction','nfcAction']);if(!Object.keys(p).length)throw quickError(400,'empty_prefs');
  for(const [k,v] of Object.entries(p)){
    if(TRIGGERS.includes(k as Trigger)?typeof v!=='boolean':v!==null&&!ACTIONS.includes(v))throw quickError(400,'invalid_pref');
  }return p;
}
function reply(reason:string,spokenSummary:string,status='needs_clarification'){
  return {ok:false,status,reason,spokenSummary};
}
// A missing receipt/unknown state is never spoken as a successful write.
function envelope(r:ToolResponse, rid:string, isRead=false){
  if(!r||typeof r!=='object')throw quickError(503,'invalid_operation_result');
  let s = typeof r.spokenSummary==='string' ? r.spokenSummary : '';
  if(!s){const status=r.status;
    if(r.result?.status==='needs_sleep_start'||r.reason==='needs_sleep_start')s='未有寫入。琴晚大約幾點瞓？';
    else if(status==='needs_confirmation')s='有一份未寫入嘅草稿。請核對日期、時間同項目，再確認。';
    else if(status==='committed' && r.ok===true && r.changeId)s='已寫入 OnTime，可以憑今次回條復原。';
    else if(status==='unchanged'||r.result?.status==='skipped')s='今次冇改動 OnTime 紀錄。';
    else if(isRead && r.ok!==false)s='已讀取資料，冇改動任何紀錄。';
    else s='未能確認已寫入，請睇回條，唔好當成已記錄。';
  }
  return {...r,requestId:rid,spokenSummary:s};
}
const READ=new Set(['list_missing_records','get_now_context']);
export function createQuick<A extends QuickActor>(d:QuickDeps<A>){
  const clock=d.now??Date.now;
  async function ingest(a:A,raw:unknown){
    permit(a,'ontime:read','ontime:write');
    const b=fields(raw,['text','clientNow','autoCommit','requestId','confidence','previousChangeId','audioBase64','audioMimeType','images','mediaConsent','capturedAt']);
    const rid=id(b.requestId), at=instant(b.clientNow), now=clock();
    if(b.autoCommit!==undefined&&typeof b.autoCommit!=='boolean'||b.mediaConsent!==undefined&&typeof b.mediaConsent!=='boolean')throw quickError(400,'invalid_flag');
    if(b.text!==undefined && (typeof b.text!=='string'||b.text.length>500))throw quickError(400,'invalid_text');
    if(b.confidence!==undefined&&(typeof b.confidence!=='number'||!Number.isFinite(b.confidence)||b.confidence<0||b.confidence>1))throw quickError(400,'invalid_confidence');
    if(b.confidence!==undefined&&b.confidence<.85)return {...reply('uncertain_transcript','辨識唔夠清楚，未寫入。請打字或講多次。'),requestId:rid};
    if(at>now+30_000||now-at>24*3600_000) return {...reply('stale_capture','裝置時間相差太遠或待送已超過一日。請核對實際時間，唔會自動補寫。'),requestId:rid};
    let text=(b.text??'').trim(), alwaysPreview=false;
    if(b.audioBase64!==undefined || b.images!==undefined || b.audioMimeType!==undefined || b.mediaConsent===true){
      permit(a,'ontime:write');if(!d.media)throw quickError(503,'media_disabled');
      if(b.mediaConsent!==true)throw quickError(400,'explicit_media_consent_required');
      // No history, location, UIDs, private tokens or session IDs are sent to the optional processor.
      const media:MediaInput=decodeQuickMedia(b); const suggestion:Suggestion=await interpretQuickMedia(d.media,{text,media},{uid:a.uid,grantId:a.grantId??'session',requestId:rid});
      if(suggestion.kind==='uncertain')return {...reply('uncertain_media','相片或語音唔夠清楚，冇寫入。請直接講明內容。'),requestId:rid};
      if(suggestion.kind==='income'){
        // OnTime stores a session TOTAL. A platform screenshot alone isn't proof it is the total.
        return {ok:true,status:'needs_session_total',requestId:rid,extracted:{platform:suggestion.platform,amount:suggestion.amount,orders:suggestion.orders},spokenSummary:'資料只係相中嘅平台小計，未寫入。請在 Muse 核對班次、其他平台同全班總額。'};
      }
      if(suggestion.kind==='meal'){
        if(b.capturedAt===undefined)return {...reply('needs_meal_time','估到餐點但唔知係幾時食，未寫入。請補實際時間。'),suggestedName:suggestion.name,requestId:rid};
        const start=instant(b.capturedAt);if(start>now)throw quickError(400,'future_meal_time');
        return envelope(await d.execute(a,'log_meal',{start,name:suggestion.name},{requestId:rid,preview:true}),rid);
      }
      text=suggestion.text;alwaysPreview=true;
    } else if(b.capturedAt!==undefined)throw quickError(400,'unexpected_capture_time');
    if(!text)throw quickError(400,'text_required');
    const plan=planText(text,at);
    if(plan.kind==='ask')return {...reply(plan.reason,plan.spokenSummary),requestId:rid};
    if(plan.kind==='undo'){
      permit(a,'ontime:write');if(!b.previousChangeId)return {...reply('select_receipt','請揀返頭先嗰張 AI 回條先復原，唔會憑估揀一筆。'),requestId:rid};
      return envelope(await d.execute(a,'undo_change',{changeId:ref(b.previousChangeId)},{requestId:rid,preview:alwaysPreview||b.autoCommit!==true||now-at>15*60_000}),rid);
    }
    if(b.previousChangeId!==undefined)throw quickError(400,'unused_reference');
    const read=READ.has(plan.op);permit(a,read?'ontime:read':'ontime:write');
    const out=await d.execute(a,plan.op,plan.args,{requestId:rid,preview:!read&&(b.autoCommit!==true||alwaysPreview||plan.batch===true||now-at>15*60_000)});
    if(plan.op==='log_wake_up' && plan.args.start===undefined && out.status==='rejected' && ['bad-time','missing','needs_sleep_start'].includes(out.reason??out.result?.reason)){
      return {...out,...reply('needs_sleep_start','未有進行中嘅睡眠，冇寫入。琴晚大約幾點瞓？'),requestId:rid};
    }
    return envelope(out,rid,read);
  }
  async function event(a:A,raw:unknown){
    permit(a,'ontime:auto','ontime:write');const b=fields(raw,['requestId','at','trigger']),rid=id(b.requestId),at=instant(b.at),now=clock();
    if(!TRIGGERS.includes(b.trigger))throw quickError(400,'invalid_trigger');const trigger=b.trigger as Trigger;
    if(at>now||now-at>15*60_000)return {ok:true,status:'skipped',reason:'stale_device_event',spokenSummary:'裝置事件過期或時間未到，冇寫入。',requestId:rid};
    const prefs=normalizePrefs(await d.loadPrefs(a.uid));
    const action=trigger==='nfc_tap'?prefs.nfcAction:trigger==='bt_car_connect'?prefs.btAction:undefined;
    if(!prefs[trigger] || (trigger==='nfc_tap'||trigger==='bt_car_connect')&&!action)return {ok:true,status:'skipped',reason:'trigger_disabled_or_unmapped',spokenSummary:'呢個觸發器未啟用或未指定動作，冇寫入。',requestId:rid};
    const out=await d.applyEvent(a,{trigger,at,...(action?{meta:{action}}:{})},rid);
    // auto-only grants must not learn an owner's diary/records/change IDs or previews.
    if(!a.scopes.includes('ontime:read')&&!a.scopes.includes('ontime:write')){
      const st=out.result?.status, code=st==='needs_sleep_start'?'needs_sleep_start':st==='skipped'||out.status==='unchanged'?'skipped':out.ok===true && out.status==='committed'?'recorded':'not_recorded';
      return {ok:code!=='not_recorded',status:code,requestId:rid,spokenSummary:{recorded:'已自動記低，標記為未核對。',needs_sleep_start:'未有寫入。琴晚大約幾點瞓？',skipped:'未符合打卡條件，冇寫入。',not_recorded:'未能確認已記錄，請打開 OnTime。'}[code]};
    }return envelope(out,rid);
  }
  return {ingest,event, async confirm(a:A,proposalId:unknown,raw:unknown){permit(a,'ontime:write');const b=fields(raw,['confirmed','requestId']);if(b.confirmed!==true)throw quickError(400,'explicit_confirmation_required');const rid=id(b.requestId);return envelope(await d.confirm(a,ref(proposalId),rid),rid);}};
}
export function installQuickRoutes<A extends QuickActor>(app:Express,d:QuickDeps<A>){
  const q=createQuick(d);
  const route=(fn:(req:Request)=>Promise<unknown>)=>async (req:Request,res:Response,next:NextFunction)=>{
    try {res.set('Cache-Control','no-store');if(req.method==='POST'&&!req.is('application/json'))throw quickError(415,'json_required');res.json(await fn(req));}catch(e){next(e);}
  };
  app.post(['/api/v1/quick','/api/v1/ingest'],route(async req=>q.ingest(await d.authenticate(req),req.body)));
  app.post('/api/v1/auto-event',route(async req=>q.event(await d.authenticate(req),req.body)));
  app.post('/api/v1/proposals/:id/confirm',route(async req=>q.confirm(await d.authenticate(req),req.params.id,req.body)));
  async function managedUid(req:Request){const identity=await d.manageIdentity(req);const uid=typeof identity==='string'?identity:identity?.uid;if(!uid)throw quickError(401,'authentication_required');return uid;}
  app.get('/manage/auto-prefs',route(async req=>({prefs:normalizePrefs(await d.loadPrefs(await managedUid(req)))})));
  app.post('/manage/auto-prefs',route(async req=>{const uid=await managedUid(req);const b=fields(req.body,['prefs']);await d.savePrefs(uid,patchPrefs(b.prefs));return {prefs:normalizePrefs(await d.loadPrefs(uid))};}));
}
