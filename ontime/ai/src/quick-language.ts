/** The small private fast path is intentionally a grammar, not a general assistant.
 * Unknown words, two possible hours or a DST overlap ask instead of guessing. */
export const ZONE = 'America/Toronto';
const MIN = 60000, HOUR = 60 * MIN;
const formatter = new Intl.DateTimeFormat('en-CA-u-ca-gregory-nu-latn', {
  timeZone: ZONE, hourCycle:'h23',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',
});
function parts(ms:number) {
  const p = Object.fromEntries(formatter.formatToParts(ms).map(x=>[x.type, x.value]));
  return {y:+p.year,m:+p.month,d:+p.day,h:+p.hour,i:+p.minute};
}
function dayOf(t:number) { const p=parts(t); return Date.UTC(p.y,p.m-1,p.d); }
function calendar(day:number){return new Date(day).toISOString().slice(0,10);}
const DAY=24*HOUR;
// Sampling both sides of a transition finds all offsets. A skipped clock minute has no candidate.
export function localInstants(day:number,h:number,i:number):number[] {
  const naive=day+h*HOUR+i*MIN, offs=new Set<number>();
  for(const probe of [naive-DAY,naive,naive+DAY]){
    const p=parts(probe); offs.add(Date.UTC(p.y,p.m-1,p.d,p.h,p.i)-probe);
  }
  return [...offs].map(offset=>naive-offset).filter(t=>dayOf(t)===day&&parts(t).h===h&&parts(t).i===i).sort((a,b)=>a-b);
}
export type QuickPlan = {kind:'call',op:string,args:Record<string,unknown>,label:string, batch?:boolean}
  | {kind:'ask',reason:string,spokenSummary:string} | {kind:'undo'};
const ask=(reason:string,spokenSummary:string):QuickPlan=>({kind:'ask',reason,spokenSummary});
const unclear=()=>ask('needs_clarification','未有改紀錄。可以講「我朝早六點四十五分起身」，或者用 Muse 處理複雜補記。');
const amb=()=>ask('ambiguous_time','未有改紀錄。係朝早定夜晚？如果係轉冬令時間嗰晚，請補 UTC offset。');
const missing=()=>ask('missing_time','未有改紀錄。請補日期同時間，或者講「啱啱」。');
function num(raw:string):number {
  if(/^\d{1,2}$/.test(raw)) return Number(raw);
  const s=raw.replace(/兩/g,'二').replace(/〇/g,'零'), digits='零一二三四五六七八九';
  if(s.length===1 && digits.includes(s))return digits.indexOf(s);
  if(/^[一二三四五六七八九]?十[一二三四五六七八九]?$/.test(s)){
    const [a,b]=s.split('十'); return (a?digits.indexOf(a):1)*10+(b?digits.indexOf(b):0);
  }
  if(/^[零一二三四五六七八九]{2}$/.test(s)) return digits.indexOf(s[0])*10+digits.indexOf(s[1]);
  return NaN;
}
const DIG='[0-9零〇一二兩三四五六七八九十]{1,3}';
const timePattern=new RegExp(`^(?:(凌晨|清晨|早上|早晨|朝早|上午|中午|下晝|下午|傍晚|夜晚|夜晩|晚上))?(${DIG})(?:(:)(\\d{2})|[點点時时](?:(半|一刻|三刻)|(${DIG})分?)?)$`);
const days:Record<string,number>={今日:0,今天:0,琴日:-1,尋日:-1,昨日:-1,昨天:-1,前日:-2,前天:-2};
type When={t:number}|{err:QuickPlan};
function when(raw:string, now:number, defaultDay=dayOf(now), requireTime=false, min?:number):When {
  let s=raw.trim().replace(/^琴晚|^尋晚|^昨晚/,'琴日夜晚').replace(/^今朝/,'今日朝早').replace(/^今晩|^今晚/,'今日夜晚'), day=defaultDay, explicit=false;
  const ds=s.match(/^(今日|今天|琴日|尋日|昨日|昨天|前日|前天)/);
  if(ds){day=dayOf(now)+days[ds[1]]*DAY; s=s.slice(ds[1].length);explicit=true;}
  if(!s||/^(啱啱|啱先|剛才|剛剛|而家|現在|依家)$/.test(s))return !explicit&&!requireTime?{t:now}:{err:missing()};
  const m=s.match(timePattern); if(!m)return {err:unclear()};
  let h=num(m[2]);const i=m[3]?+m[4]:m[5]?({半:30,一刻:15,三刻:45} as Record<string,number>)[m[5]]:m[6]?num(m[6]):0;
  if(!Number.isInteger(h)||!Number.isInteger(i)||h>23||i>59)return {err:missing()};
  let hrs=[h];
  if(m[1]){
    const part=m[1], pm=['下晝','下午','傍晚','夜晚','夜晩','晚上'].includes(part);
    if(h===0 && part!=='凌晨' || h>12 && !pm)return {err:amb()};
    // 「琴晚23:00」 is unambiguous; 「夜晚12點」 may mean midnight on either date.
    if(h===12 && !['中午','凌晨'].includes(part))return {err:amb()};
    if(part==='中午' && ![11,12,1,2].includes(h))return {err:amb()};
    h=h>12?h:part==='凌晨'&&h===12?0:(pm||part==='中午'&&h<11)?h+12:h;hrs=[h];
  } else if(!m[3] && h>=1 && h<=12) hrs=[h%12,h%12+12];
  // An explicit HH:MM is always 24-hour; bare spoken hours (「六點」) aren't.
  function matching(whichDay:number, hour:number):number[]|null {
    const v=localInstants(whichDay,hour,i); return v.length===1?v:null;
  }
  const same=hrs.map(hour=>matching(day,hour));
  if(same.some(x=>!x))return {err:amb()};
  let choices=same.flat() as number[];
  if(hrs.length>1){
    // Do not silently reinterpret a reported time many hours after the event.
    if(explicit||requireTime||defaultDay!==dayOf(now))return {err:amb()};
    choices=choices.filter(t=>t<=now && now-t<=2*HOUR);
    if(choices.length!==1)return {err:amb()};
  }
  let t=choices[0];
  if(min!=null && t<min && !explicit){
    const next=matching(day+DAY,parts(t).h); if(!next)return {err:amb()};t=next[0];
  }
  if(t>now)return {err:ask('future_time','呢個時間仲未到，未寫入。請講返實際日期同時間。')};
  return {t};
}
const vocabulary=[
  ['log_wake_up','起身','起身|起床|瞓醒|訓醒|睡醒|醒咗'],
  ['log_start_sleep','入睡','去瞓|去訓|去睡|瞓覺|訓覺|入睡|瞓|訓'],
  ['log_step','clockIn','開始返工|打卡上班|開工|上班'],
  ['log_step','clockOut','打卡下班|收工|下班'],
  ['log_step','home','返到屋企|返屋企喇|返到喇|返到啦|返到|到家|到屋企'],
  ['log_step','out','出門口|離開屋企|出門'],
  ['log_step','arrive','返到公司|到公司|到咗公司'],
  ['log_meal','用餐','食咗飯|食咗餐飯|食飯|用餐|吃飯|吃了飯'],
] as const;
const padWords=/^(?:我|幫我記低|幫我記|幫我|記低|記返|記下|請記錄)+/;
const tail=/[喇啦呀啊了嘞𠺘。！!]+$/u;
function clause(text:string){
  const s=text.replace(padWords,'').trim();
  for(const [op,label,pattern] of vocabulary){
    const match=new RegExp(`(${pattern})`,'u').exec(s); if(!match)continue;
    const before=s.slice(0,match.index).replace(padWords,'');
    const after=s.slice(match.index+match[0].length).replace(/^[喇啦呀啊了嘞,，、：:：。\s]+/u,'').replace(tail,'');
    if(before && after)return null;
    return {op,label,time:(before||after).replace(/[，,。]$/,'')};
  }
  return null;
}
export function planText(input:string, now:number):QuickPlan {
  if(typeof input!=='string'||!Number.isFinite(now))return unclear();
  let s=input.normalize('NFKC').trim().replace(/\s+/g,'').replace(tail,'');
  if(!s || s.length>500 || /[?？]|可能|好似|唔知|唔肯定|可能是|或者|未確定|記錯|唔係|不是|唔好|不要|未起|唔想/.test(s)) return unclear();
  if(/^(?:幫我)?(?:復原上一筆|撤銷上一筆|撤回上一筆|頭先嗰個錯咗|還原頭先嗰筆)$/.test(s))return {kind:'undo'};
  if(/^(?:睇下|睇吓|睇返|查下|查看)?(?:今日|今天)?(?:有咩漏記|有冇漏記|漏記|漏咗啲咩|待補紀錄)$/.test(s)) return {kind:'call',op:'list_missing_records',args:{},label:'漏記'};
  if(/^(?:睇下|睇吓|睇返|查下|查看)?(?:今日|今天|而家)(?:狀態|紀錄|記錄)$/.test(s))return {kind:'call',op:'get_now_context',args:{},label:'今日狀態'};
  // Trip drafts cannot infer a past shift's reporting day from the calendar day.
  const wd=s.match(/^班日(\d{4}-\d{2}-\d{2})[:,，]?/); if(wd)s=s.slice(wd[0].length);
  const split=s.split(/[、,，；;]|然後|跟住/).filter(Boolean);
  if(split.length>1 && split.every(x=>!!clause(x))){
    const [first,second]=split.map(x=>clause(x)!);
    if(split.length===2 && !wd && first.op==='log_start_sleep'&&second.op==='log_wake_up'){
      const a=when(first.time,now,dayOf(now),true), b=when(second.time,now,dayOf(now),true);
      if('err' in a)return a.err;if('err' in b)return b.err;
      if(a.t>=b.t||b.t-a.t>24*HOUR)return ask('invalid_sleep_pair','入睡同起床次序未能確認，未寫入。');
      return {kind:'call',op:'save_sleep_batch',args:{items:[{start:a.t,end:b.t}]},label:'補記一段睡眠',batch:true};
    }
    if(!wd)return ask('needs_workday','成段行程未寫入。請補「班日 YYYY-MM-DD」，每一步講 24 小時制時間。');
    const day=Date.parse(wd[1]+'T00:00:00Z'); if(!Number.isFinite(day)||calendar(day)!==wd[1])return missing();
    if(split.length>7)return unclear();
    const times:Record<string,number>={}, order=['out','ride','arrive','clockIn','clockOut','ride2','home'];
    let lastIndex=-1, prev:number|undefined, localDay=day;
    for(const x of split){const c=clause(x)!;const idx=order.indexOf(c.label);
      if(c.op!=='log_step'||idx<=lastIndex || times[c.label]!==undefined)return unclear();
      const r=when(c.time,now,localDay,true,prev);if('err' in r)return r.err;
      if(prev!=null&&r.t<prev || r.t-(Object.values(times)[0]??r.t)>36*HOUR) return ask('invalid_order','時間次序未能確定，未有寫入。');
      times[c.label]=r.t;lastIndex=idx;prev=r.t;localDay=dayOf(r.t);
    }
    return {kind:'call',op:'save_trip',args:{wd:wd[1],times},label:'成班行程',batch:true};
  }
  if(wd)return unclear(); const c=clause(s); if(!c)return unclear();
  const r=when(c.time,now); if('err' in r)return r.err;
  return {kind:'call',op:c.op,label:c.label,args:c.op==='log_wake_up'?{wake:r.t}:c.op==='log_meal'?{start:r.t}:c.op==='log_step'?{step:c.label,at:r.t}:{at:r.t}};
}
