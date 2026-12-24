import type {Firestore} from 'firebase-admin/firestore';
import type {ServiceHooks} from './app.js';
import {isTool,ToolError,type Actor} from './tools.js';
import {installQuickRoutes} from './ingest.js';
import {createGeminiMedia} from './quick-media.js';
/** Production mounts one extension, using exactly the same grants, validators,
 * ownership checks, durable proposal/undo and storage path as the MCP tools. */
export function makeQuickExtension(orbitDb?:Firestore,clock=Date.now):NonNullable<ServiceHooks['extension']>{
  const media=orbitDb?createGeminiMedia(orbitDb):undefined;
  return (app,x)=>installQuickRoutes<Actor>(app,{
    now:clock,media,
    authenticate:req=>x.gate.authenticate(req,'rest'),
    manageIdentity:req=>x.gate.authenticateOwner(req),
    execute:(actor,op,args,ctl)=>{if(!isTool(op))throw new ToolError(400,'unknown_operation');return x.execute(actor,op,args,ctl);},
    applyEvent:x.applyEvent,confirm:x.confirm,loadPrefs:uid=>x.storage.getPreferences(uid),savePrefs:(uid,p)=>x.storage.setPreferences(uid,p),
  });
}
