import {weeklyText} from './weekly-reset.mjs';
// Per-provider Windows accessibility readers. No browser credentials or Firestore access.
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
const exec=promisify(execFile);
const spec={
 claude:['-Mode','app','-ProcessName','Claude','-ExePathPattern','*WindowsApps\\Claude_*','-IncludeInteractiveLabels','-ClosePopupAfter','-ScopeRegex','^您的使用量|^您的方案|^Your usage|^Your plan','-ScopeMax','30'],
 gemini:['-Mode','chrome','-UrlPart','gemini.google.com/usage','-TabTitle','用量','-ScopeRegex','^用量上限|^目前使用量|^Usage limits|^Current usage','-ScopeMax','25'],
 muse:['-Mode','app','-ProcessName','Muse','-InvokeButtons','^設定$;^設定\\s*Ctrl\\+,','-ClosePopupAfter','-ScopeRegex','^免費方案|^Free plan','-ScopeMax','8'],
};
const bad=s=>{throw Error(s)};
function amount(lines,allowBare){
 const text=lines.join(' ');if(/剩餘|remaining|left/i.test(text))bad('conflicting_or_unknown_units');
 const hits=[...text.matchAll(/(?<![.\d-])(-?\d+(?:\.\d+)?)\s*[%％]/g)];
 if(hits.length!==1||(!allowBare&&!/已使用|used/i.test(text)))bad('missing_or_ambiguous_percentage');
 const value=Number(hits[0][1]);if(!Number.isFinite(value)||value<0||value>100)bad('invalid_percentage');
 return {mode:'used',value};
}
export function parseClock(line){
 if(!line)return {};
 const m=line.match(/(?:將?於|在|resets?\s+(?:at\s+)?)(?:\s*)(?:(\d{1,2})月(\d{1,2})日)?\s*(上午|下午|am|pm)?\s*(\d{1,2}):([0-5]\d)\s*(am|pm)?\s*(?:重設|重置|$)/i);
 if(!m)return {};
 const half=(m[3]||m[6]||'').toLowerCase();let hour=Number(m[4]);
 if(hour>23||half&&(hour<1||hour>12))bad('invalid_reset_clock');
 if(half)hour=hour%12+(/下午|pm/.test(half)?12:0);
 return {resetClock:String(hour).padStart(2,'0')+':'+m[5],timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone,...(m[1]?{month:+m[1],day:+m[2]}:{})};
}
export function desktopRecord(id,texts,observedAt){
 if(!spec[id]||!Array.isArray(texts)||texts.some(x=>typeof x!=='string'||x.length>240))bad('invalid_scoped_panel');
 const a=texts.slice(0,id==='muse'?8:32);const cut=a.findIndex(s=>/由我們為您負擔|Claude Duet|額外用量|extra usage|usage covered/i.test(s));
 const lines=cut<0?a:a.slice(0,cut);
 if(id==='muse'){if(!/^(免費方案|free plan)/i.test(lines[0]||''))bad('missing_free_scope');return {trackerId:id,observedAt,weekly:amount(lines,false),short:null}}
 const sh=id==='gemini'?/目前使用量|current usage/i:/目前工作階段|current session/i;
 const wk=id==='gemini'?/每週上限|weekly limit/i:/^本週|^Weekly/i;
 const counts={s:[],w:[]};let k;let foundS=0,foundW=0;
 for(const l of lines){if(sh.test(l)){k='s';foundS++}else if(wk.test(l)){k='w';foundW++}if(k)counts[k].push(l)}
 if(foundS!==1||foundW!==1)bad('missing_or_ambiguous_window');
 const resetLine=counts.s.find(l=>/重設|重置|reset/i.test(l));
 const {month,day,...reset}=parseClock(resetLine);
 if(month){const now=new Date(observedAt),next=new Date(now);const [h,m]=reset.resetClock.split(':').map(Number);next.setHours(h,m,0,0);if(next<=now)next.setDate(next.getDate()+1);if(next.getMonth()+1!==month||next.getDate()!==day)bad('reset_date_mismatch')}
 return {trackerId:id,observedAt,weekly:amount(counts.w,true),short:amount(counts.s,true),...reset,...weeklyText(counts.w,observedAt)};
}
export async function desktopRead(id,opt={}){
 if(process.platform!=='win32'||!spec[id]||opt.enabled!==true)bad('desktop_uia_not_enabled');
 const args=[...spec[id]];
 if(id==='claude'&&opt.menuLabel){
  if(!/^[\p{L}\p{N} ._@-]{1,80}$/u.test(opt.menuLabel))bad('invalid_menu_label');
  args.push('-InvokeButtons','^'+opt.menuLabel.replaceAll('.','\\.')+'$;^使用量|^Usage');
 }
 const helper=fileURLToPath(new URL('./desktop-quota.ps1',import.meta.url));
 const argv=['-NoProfile','-NonInteractive','-File',helper,...args,'-PrivateSliceOnly'];
 const opts={shell:false,windowsHide:true,timeout:22000,maxBuffer:16384,encoding:'utf8'};
 // Same shell selection as the original automation: use installed PowerShell 7, never relax policy.
 let result;try{result=await exec('pwsh.exe',argv,opts)}catch(e){if(e.code!=='ENOENT')throw e;result=await exec('powershell.exe',argv,opts)}
 const {stdout}=result;
 const r=JSON.parse(stdout.trim());if(!r.ok)bad('desktop_panel_unavailable');
 return desktopRecord(id,r.texts,new Date().toISOString());
}
