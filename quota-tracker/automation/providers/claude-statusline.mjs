// Optional status-line filter. Do not save the incoming envelope: it has unrelated metadata.
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
let raw=''; for await(const x of process.stdin){raw+=x;if(raw.length>2_000_000)process.exit(1)}
const limits=JSON.parse(raw).rate_limits; raw='';
if(!limits?.five_hour||!limits?.seven_day)process.exit(0);
const select=x=>({used_percentage:x.used_percentage,resets_at:x.resets_at});
const obj={source:'claude-statusline',observedAt:new Date().toISOString(),rate_limits:{five_hour:select(limits.five_hour),seven_day:select(limits.seven_day)}};
const dir=path.join(process.env.LOCALAPPDATA||os.tmpdir(),'QuotaTrackerV2');fs.mkdirSync(dir,{recursive:true,mode:0o700});
const file=path.join(dir,'claude-quota.json'), tmp=file+'.'+process.pid+'.tmp';fs.writeFileSync(tmp,JSON.stringify(obj),{mode:0o600});fs.renameSync(tmp,file);
console.log('5h '+limits.five_hour.used_percentage+'% | 7d '+limits.seven_day.used_percentage+'%');
