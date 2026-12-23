// Only deliberate settings/consent actions call this helper. Merely opening
// OnTime never starts AI, signs in, syncs or talks to this service.
export const AI_SERVICE_BASE = 'https://northamerica-northeast2-dicky-orbit-notes-2026.cloudfunctions.net/ontimeApi';
const FIREBASE = Object.freeze({
  projectId: 'dicky-quota-tracker-2026',
  apiKey: 'AIzaSyC5oYfE0rMpPkibjV4Rcmh6qQbO4cUfw10',
  authDomain: 'dicky-quota-tracker-2026.firebaseapp.com',
  appId: '1:842127145324:web:9fa42fb22d04a9d9c59b49'
});
const SDK = '12.19.0';
let ready;
async function loadBit(which) {
  if (which === 'app' ? window.firebase?.apps : window.firebase?.auth) return;
  await new Promise((resolve,reject)=>{
    const el=document.createElement('script');
    el.src='https://www.gstatic.com/firebasejs/'+SDK+'/firebase-'+which+'-compat.js';
    el.onload=resolve;el.onerror=()=>{el.remove();reject(new Error('無法連接 Google 登入。'));};
    document.head.appendChild(el);
  });
}
async function start() {
  await loadBit('app');await loadBit('auth');
  const fb=window.firebase, app=fb.apps.find(a=>a.name==='ontime')||fb.initializeApp(FIREBASE,'ontime');
  if(app.options.projectId!==FIREBASE.projectId || app.options.appId!==FIREBASE.appId) throw new Error('OnTime 登入設定不符。');
  const auth=app.auth();
  // Do not start the ordinary OnTime sync engine or read the user's diary to
  // authorize access. This only waits for the existing account identity.
  if (typeof auth.authStateReady==='function') await auth.authStateReady();
  else await new Promise((resolve,reject)=>{
    let off;
    const done=(fn,v)=>{queueMicrotask(()=>off?.());fn(v);};
    off=auth.onAuthStateChanged(u=>done(resolve,u),e=>done(reject,e));
  });
  return auth;
}
export async function ownerIdToken(interactive=false) {
  if (typeof navigator!=='undefined' && navigator.onLine===false) throw new Error('離線中，未有更改任何連線。');
  if(!ready) ready=start().catch(e=>{ready=undefined;throw e;});
  const auth=await ready;
  if(!auth.currentUser && interactive) {
    const provider=new window.firebase.auth.GoogleAuthProvider();
    provider.setCustomParameters({prompt:'select_account'});
    try {await auth.signInWithPopup(provider);}
    catch(e) {
      // Never trust a caller-supplied return URL. Firebase handles sign-in;
      // an unavailable popup simply leaves the current consent request intact.
      if(e?.code==='auth/popup-blocked') throw new Error('彈出登入視窗被封鎖。請允許本頁彈出視窗，再按登入。');
      throw new Error('未完成 Google 登入，沒有授權。');
    }
  }
  if(!auth.currentUser) throw new Error('請先用 OnTime 嘅 Google 帳戶登入。');
  return auth.currentUser.getIdToken();
}
export function ownerUrl(path) {
  if(typeof path!=='string'||!/^\/manage\/[a-zA-Z0-9_/-]+$/.test(path)||path.includes('//')) throw new Error('無效管理路徑。');
  return AI_SERVICE_BASE+path;
}
export async function aiOwnerRequest(path,{method='GET',body,interactive=false}={}) {
  const url=ownerUrl(path);
  const token=await ownerIdToken(interactive);
  const r=await fetch(url,{method,credentials:'omit',cache:'no-store',redirect:'error',
    headers:{Authorization:'Bearer '+token,...(body===undefined?{}:{'Content-Type':'application/json'})},
    ...(body===undefined?{}:{body:JSON.stringify(body)})});
  if(!r.ok) {
    const errors={401:'登入已失效，請重新登入。',403:'此帳戶未獲允許，或網站來源不符。',404:'未找到要求，可能已過期或服務尚未部署。',409:'內容有更新，請重新查看。',503:'AI 服務尚未啟用。'};
    throw new Error(errors[r.status]||'伺服器未能完成要求（'+r.status+'）。');
  }
  return r.status===204?null:await r.json();
}

