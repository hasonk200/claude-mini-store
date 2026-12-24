import fs from 'node:fs';
import path from 'node:path';
// OS lifetime is not inferred from wall time. Fail closed if a process crashed.
export async function lockUpdate(dir){
 fs.mkdirSync(dir,{recursive:true});const name=path.join(dir,'update.lock');
 let h;try{h=await fs.promises.open(name,'wx',0o600)}catch(e){if(e.code==='EEXIST')throw Error('update_already_active_or_stale_lock');throw e}
 try{await h.writeFile(JSON.stringify({pid:process.pid,startedAt:new Date().toISOString()}))}catch(e){await h.close();await fs.promises.unlink(name);throw e}
 let released=false;return async()=>{if(released)return;released=true;await h.close();await fs.promises.unlink(name)};
}
