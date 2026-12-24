/** Optional owner-run polling bridge. Inert on import; never creates a bot,
 * webhook, service account, schedule or external subscription. No raw message log. */
import {readFile,writeFile,mkdir,rename} from 'node:fs/promises';
import {homedir} from 'node:os';import {join} from 'node:path';import {pathToFileURL} from 'node:url';
const BASE='https://northamerica-northeast2-dicky-orbit-notes-2026.cloudfunctions.net/ontimeApi';
const plainId=(x:any)=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,96}$/.test(x);
const within=(sec:any,now:number)=>Number.isSafeInteger(sec)&&sec*1000<=now&&now-sec*1000<=10*60_000;
const button=(label:string,data:string)=>({text:label,callback_data:data});
/** Local callback encoding for real change/proposal hashes. No bearer in links or button data. */
function encodeId(id:any){if(!plainId(id))return null;const s=/^[a-f0-9]{64}$/.test(id)?'h'+Buffer.from(id,'hex').toString('base64url'):'s'+id;return s.length<=59?s:null;}
function decodeId(s:string){if(s[0]==='h'&&/^[a-zA-Z0-9_-]{43}$/.test(s.slice(1))){const b=Buffer.from(s.slice(1),'base64url');if(b.length===32&&b.toString('base64url')===s.slice(1))return b.toString('hex');}return s[0]==='s'&&plainId(s.slice(1))?s.slice(1):null;}
export interface TelegramPort{
 post(path:string,body:any):Promise<any>;upload(id:string,bytes:Buffer,requestId:string):Promise<any>;
 file(id:string,limit:number):Promise<Buffer>;now?:()=>number;
}
type Reply={text:string,replyTo?:number,buttons?:{text:string,callback_data:string}[]};
function receipt(r:any,photo=false):Reply{
 let text=typeof r?.spokenSummary==='string'?r.spokenSummary:'未核實已寫入，請查看 OnTime。';const actions=[];
 if(r?.status==='needs_confirmation'){
   const key=encodeId(r.proposalId);
   if(Array.isArray(r.preview)){
     const small=JSON.stringify(r.preview,null,1);text+='\n'+small.slice(0,2700);
     if(small.length>2700)text+='\n預覽太長；請到 OnTime 核對。';
     else if(key)actions.push(button('確認呢份草稿',(photo?'f:':'p:')+key));
   } else text+='\n未有完整預覽；請返 OnTime 核對，不會直接確認。';
 }
 if(r?.status==='committed'&&r?.changeId){const k=encodeId(r.changeId);if(k)actions.push(button('復原呢一筆','u:'+k));}
 if(r?.suggestedName)text+='\n參考餐名：'+String(r.suggestedName).slice(0,100);
 if(r?.status==='needs_session_total')text+='\n平台小計（未寫入）：'+JSON.stringify(r.extracted).slice(0,200);
 return {text:text.slice(0,3500),buttons:actions};
}
function attachment(m:any){
 if(m?.voice&&typeof m.voice.file_id==='string'&&typeof m.voice.file_size==='number'&&m.voice.file_size<=256*1024)
   return {id:m.voice.file_id,kind:'audio',mime:m.voice.mime_type==='audio/mp4'?'audio/mp4':'audio/ogg'};
 const p=Array.isArray(m?.photo)?m.photo.filter((x:any)=>typeof x.file_id==='string'&&Number.isInteger(x.file_size)&&x.file_size>0&&x.file_size<=256*1024).at(-1):null;
 return p?{id:p.file_id,kind:'image',mime:'image/jpeg'}:null;
}
// Fetching only owner-private getUpdates results obviates a public webhook; forwarded material is never authority.
export async function telegramUpdate(update:any,owner:string,api:TelegramPort):Promise<Reply|null>{
 if(!/^\d{1,18}$/.test(owner)||!Number.isSafeInteger(update?.update_id)||update.update_id<0)return null;
 const now=(api.now??Date.now)(),cb=update.callback_query,m=cb?cb.message:update.message,from=cb?cb.from:m?.from;
 if(!m||m.chat?.type!=='private'||String(m.chat.id)!==owner||String(from?.id)!==owner||from?.is_bot||m.forward_origin||m.via_bot||m.sender_chat||!within(m.date,now))return null;
 const requestId='telegram_'+String(update.update_id).padStart(12,'0');
 if(cb){
   const ck=typeof cb.data==='string'?cb.data:'';const cmd=ck.slice(0,2),key=decodeId(ck.slice(2));
   if(['p:','u:','f:'].includes(cmd)&&key){
     const r=cmd==='u:'?await api.post('/api/v1/undo_change',{changeId:key,requestId,preview:true}):cmd==='f:'?await api.post('/api/v1/upload-photo/confirm',{proposalId:key,requestId}):await api.post('/api/v1/proposals/'+key+'/confirm',{confirmed:true,requestId});return receipt(r);
   }
   if(ck!=='media:one'&&ck!=='photo:one')return null;
   const orig=m.reply_to_message;
   if(orig?.chat?.type!=='private'||String(orig?.chat?.id)!==owner||String(orig?.from?.id)!==owner||orig?.from?.is_bot||orig.forward_origin||!within(orig.date,now))return {text:'原訊息未能核實或已過期，未下載或寫入。'};
   const a=attachment(orig);if(!a)return {text:'請先把單一錄音／相片縮小到 256 KiB 內。'};
   const bound=typeof orig.caption==='string'?orig.caption.match(/^相片入帳\s+meal:([A-Za-z0-9_-]{1,96})$/):null;
   if(ck==='photo:one'&&(!bound||a.kind!=='image'))return null;
   // Bind a repeated press to the same original message, not the fresh callback update ID.
   const mediaReq='telegram_media_'+String(orig.message_id).padStart(12,'0');const bytes=await api.file(a.id,256*1024);
   if(ck==='photo:one')return receipt(await api.upload(bound![1],bytes,mediaReq),true);
   return receipt(await api.post('/api/v1/ingest',{clientNow:orig.date*1000,requestId:mediaReq,mediaConsent:true,autoCommit:false,
     ...(a.kind==='image'?{images:[{mimeType:a.mime,data:bytes.toString('base64')}]}:{audioMimeType:a.mime,audioBase64:bytes.toString('base64')})}));
 }
 if(m.voice||m.photo){
   if(!attachment(m))return {text:'呢份附件太大或未支援，請改用 OnTime 餐次選相／手機聽寫。'};
   const isUpload=typeof m.caption==='string'&&/^相片入帳\s+meal:[A-Za-z0-9_-]{1,96}$/.test(m.caption)&&!!m.photo;
   return {text:isUpload?'將呢張相加到指定 OnTime 餐次？唔會送模型。':'今次把附件送到 Google 識別做草稿？未確認唔下載；唔想分享可以用手機聽寫或 OnTime 選相。',replyTo:m.message_id,buttons:[button(isUpload?'附加呢張相':'同意今次辨識',isUpload?'photo:one':'media:one')]};
 }
 if(typeof m.text!=='string'||m.text.length>500)return null;
 return receipt(await api.post('/api/v1/ingest',{requestId,clientNow:m.date*1000,text:m.text,autoCommit:false}));
}
async function limitedBody(r:Response,limit:number){
 if(!r.ok||!r.body||Number(r.headers.get('content-length'))>limit)throw Error('remote_response_rejected');const reader=r.body.getReader(),chunks:Uint8Array[]=[];let size=0;
 try{while(true){const row=await reader.read();if(row.done)break;size+=row.value.byteLength;if(size>limit){await reader.cancel();throw Error('response_too_large');}chunks.push(row.value);}}finally{reader.releaseLock();}
 return Buffer.concat(chunks,size);
}
export async function runTelegramBridge(cfg=process.env){
 if(cfg.ONTIME_ENABLE_TELEGRAM!=='true')throw Error('telegram_disabled');
 const owner=cfg.TELEGRAM_OWNER_CHAT_ID??'',bot=cfg.TELEGRAM_BOT_TOKEN??'',token=cfg.ONTIME_TELEGRAM_REST_TOKEN??'';
 if(!/^\d{1,18}$/.test(owner)||!/^\d{4,20}:[A-Za-z0-9_-]{20,150}$/.test(bot)||!token||token.length>2048||/\s/.test(token))throw Error('telegram_not_configured');
 const dir=join(homedir(),'.local','state','ontime-telegram'),state=join(dir,'offset-'+owner+'-'+bot.split(':')[0]);await mkdir(dir,{recursive:true,mode:0o700});
 let offset=0;try{const saved=Number((await readFile(state,'utf8')).trim());if(!Number.isSafeInteger(saved)||saved<0)throw Error('invalid_offset');offset=saved;}catch(e:any){if(e.code!=='ENOENT')throw Error('unreadable_offset');}
 async function tg(method:string,body:any){const r=await fetch('https://api.telegram.org/bot'+bot+'/'+method,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(40_000)});const x=JSON.parse((await limitedBody(r,2*1024*1024)).toString());if(!x.ok)throw Error('telegram_api_error');return x.result;}
 const port:TelegramPort={
   async post(path,body){const r=await fetch(BASE+path,{method:'POST',headers:{Authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(20_000)});return JSON.parse((await limitedBody(r,512*1024)).toString());},
   async upload(id,bytes,rid){if(!plainId(id))throw Error('invalid_meal');const r=await fetch(BASE+'/api/v1/upload-photo?preview=true&mealId='+encodeURIComponent(id),{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'image/jpeg','Idempotency-Key':rid},body:new Uint8Array(bytes),redirect:'error',signal:AbortSignal.timeout(20_000)});return JSON.parse((await limitedBody(r,512*1024)).toString());},
   async file(id,limit){if(!plainId(id))throw Error('invalid_file_id');const f=await tg('getFile',{file_id:id});if(typeof f.file_path!=='string'||!/^(?:photos|voice)\/[a-zA-Z0-9_-]+\.[a-zA-Z0-9]{2,5}$/.test(f.file_path)||f.file_size>limit)throw Error('attachment_rejected');return limitedBody(await fetch('https://api.telegram.org/file/bot'+bot+'/'+f.file_path,{redirect:'error',signal:AbortSignal.timeout(10_000)}),limit);},
 };
 while(true){const updates=await tg('getUpdates',{offset,limit:10,timeout:25,allowed_updates:['message','callback_query']});
   if(!Array.isArray(updates))throw Error('unrecognised_update_list');
   for(const u of updates){if(!Number.isSafeInteger(u.update_id)||u.update_id<offset)continue;
     let reply:Reply|null=null;try{reply=await telegramUpdate(u,owner,port);}catch{const m=u.callback_query?.message??u.message,f=u.callback_query?.from??m?.from;if(m?.chat?.type==='private'&&String(m.chat.id)===owner&&String(f?.id)===owner)reply={text:'未能確認結果。請打開 OnTime 檢查回條，唔好重新建立同一事件。'};}
     if(reply)await tg('sendMessage',{chat_id:owner,text:reply.text,...(reply.replyTo?{reply_parameters:{message_id:reply.replyTo,allow_sending_without_reply:false}}:{}),...(reply.buttons?.length?{reply_markup:{inline_keyboard:[reply.buttons]}}:{})});
     if(u.callback_query?.id&&String(u.callback_query?.from?.id)===owner)await tg('answerCallbackQuery',{callback_query_id:u.callback_query.id});
     offset=u.update_id+1;await writeFile(state+'.next',String(offset),{mode:0o600});await rename(state+'.next',state);
   }
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href&&process.argv.includes('--serve')){
 runTelegramBridge().catch(()=>{console.error('Telegram bridge stopped. Check deployment, owner and secret configuration. No sensitive data was logged.');process.exitCode=1;});
}
