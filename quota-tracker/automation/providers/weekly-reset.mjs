// The caller passes only the verified weekly bucket. Ambiguous text produces no schedule change.
const days={sun:0,mon:1,tue:2,wed:3,thu:4,fri:5,sat:6};
export function weeklyInstant(value,observedAt){
 const t=typeof value==='number'&&Number.isSafeInteger(value)?value*1000:
   typeof value==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d{1,3})?)?(?:Z|[+-]\d\d:\d\d)$/.test(value)?Date.parse(value):NaN;
 const delta=t-Date.parse(observedAt);
 return delta>0&&delta<=169*3600000?{weeklyResetAt:new Date(t).toISOString()}:{};
}
export function weeklyText(lines,observedAt){
 const matches=lines.filter(s=>typeof s==='string'&&/reset|重置|重設/i.test(s));
 if(matches.length!==1)return {};
 const s=matches[0].trim();
 const instant=s.match(/^(?:resets?(?: at)?|重設|重置)\s*[:：]?\s*(\d{4}-\d\d-\d\dT[^\s]+)$/i);
 if(instant)return weeklyInstant(instant[1],observedAt);
 const en=s.match(/^resets?\s+(?:on\s+)?(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|Mon|Tue|Wed|Thu|Fri|Sat|Sun)(?:\s*,?\s*(?:at\s+)?(\d{1,2}):([0-5]\d)\s*(am|pm)?)?$/i);
 const zh=s.match(/^(?:將於|将于|於|于)?(?:星期|週|周)([日天一二三四五六])(?:\s*(上午|下午)?\s*(\d{1,2}):([0-5]\d))?\s*(?:重置|重設)$/);
 if(!en&&!zh)return {};
 const day=en?days[en[1].slice(0,3).toLowerCase()]:Math.max(0,'日一二三四五六'.indexOf(zh[1]));
 let h=en?en[2]:zh[3],m=en?en[3]:zh[4],half=en?en[4]:zh[2];
 if(h==null)return {weeklyResetDay:day};
 h=Number(h);if(half){if(h<1||h>12)return {};h=h%12+(/pm|下午/i.test(half)?12:0);}else if(h>23)return {};
 return {weeklyResetDay:day,weeklyResetClock:String(h).padStart(2,'0')+':'+m};
}
