"""Deterministic Firestore compat *test double*: never touches a real SDK or network.
Independent browser contexts share this in-process store; revision-checked commits,
recursive set/merge, get/onSnapshot and selectable transport failures are modelled.
This is not an authorization/rules emulator; live compatibility is separately noted.
"""
import copy, json

def merge(old, patch):
    out=copy.deepcopy(old)
    for k,v in patch.items():
        if isinstance(v,dict) and isinstance(out.get(k),dict):out[k]=merge(out[k],v)
        else:out[k]=copy.deepcopy(v)
    return out
class FakeCloud:
    def __init__(self,seed,uid='fixture-owner'):
        self.uid=uid; self.base='users/'+uid+'/apps/quotaTracker_test'
        self.docs={self.base:{'json':json.dumps(seed,ensure_ascii=False)}}
        self.versions={self.base:1}
        self.audit=[];self.reads=[];self.atomic=[];self.fail=set();self.lose_ack=set();self.lost=0
    async def install(self,ctx,url,device):
        def transport(source,request):
            kind=request['type']
            if device in self.fail:return {'error':'unavailable'}
            if kind=='get':
                k=request['key'];self.reads.append((device,k));return {'data':copy.deepcopy(self.docs.get(k)),'version':self.versions.get(k,0)}
            if any(self.versions.get(k,0)!=v for k,v in request['read'].items()):return {'error':'aborted'}
            self.atomic.append([w['key'] for w in request['writes']])
            for w in request['writes']:
                k=w['key'];self.docs[k]=merge(self.docs.get(k,{}),w['data']) if w.get('merge') else copy.deepcopy(w['data'])
                self.versions[k]=self.versions.get(k,0)+1;self.audit.append((device,k))
            if device in self.lose_ack and request['writes']:
                self.lose_ack.remove(device);self.lost+=1;return {'error':'unavailable'}
            return {'ok':True}
        await ctx.expose_binding('qaTransaction',transport)
        await ctx.add_init_script('if(location.origin==='+json.dumps(url)+'){'+SCRIPT.replace('FIXTURE_OWNER',self.uid)+'}')
SCRIPT="""
const account={uid:'FIXTURE_OWNER',email:'fixture@example.invalid'};
const auth={currentUser:account, setPersistence:async()=>{}, onAuthStateChanged:cb=>{queueMicrotask(()=>cb(auth.currentUser));return ()=>{};}};
async function call(message) {const r=await window.qaTransaction(message);if(r.error){let e=new Error(r.error);e.code=r.error;throw e;}return r;}
const snapshot=(key,r)=>({exists:r.data!==null,id:key.split('/').at(-1),data:()=>r.data,metadata:{fromCache:false,hasPendingWrites:false}});
class Ref {
 constructor(k){this.path=k;this.id=k.split('/').at(-1)}
 get firestore(){return db}
 collection(k){return new Ref(this.path+'/'+k)}
 doc(k){return new Ref(this.path+'/'+k)}
 async get(){return snapshot(this.path,await call({type:'get',key:this.path}))}
 async set(data,options={}){return call({type:'commit',read:{},writes:[{key:this.path,data,merge:!!options.merge}]})}
 onSnapshot(fn,err){let last=-1,done=false;
   const poll=async()=>{try{let r=await call({type:'get',key:this.path});if(!done && r.version!==last){last=r.version;fn(snapshot(this.path,r));}}catch(e){/* transient disconnection: listener stays attached */}};
   poll();const id=setInterval(poll,100);return ()=>{done=true;clearInterval(id)};
 }
}
const db={collection:k=>new Ref(k),doc:k=>new Ref(k),
 async runTransaction(f){for(let i=0;i<8;i++){
   const read={},writes=[];
   const tx={get:async ref=>{let r=await call({type:'get',key:ref.path});read[ref.path]=r.version;return snapshot(ref.path,r)},
    set:(ref,data,opts={})=>{writes.push({key:ref.path,data,merge:!!opts.merge});return tx},
    update:(ref,data)=>{writes.push({key:ref.path,data,merge:true});return tx}};
   const result=await f(tx);try{await call({type:'commit',read,writes});return result;}catch(e){if(e.code!=='aborted')throw e;}
 }throw Error('transaction retry limit');}};
const authFn=()=>auth;authFn.Auth={Persistence:{LOCAL:'local'}};const dbFn=()=>db;dbFn.FieldValue={serverTimestamp:()=>Date.now()};
window.__QUOTA_TEST_FIREBASE__={apps:[{}],initializeApp:()=>{},auth:authFn,firestore:dbFn};
"""
