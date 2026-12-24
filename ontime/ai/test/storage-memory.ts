// Test-only transactional, versioned in-memory adapter. Assertions below are
// also run against two distinct Firestore emulator projects; no live fallback.
import assert from 'node:assert/strict';
import type {Firestore} from 'firebase-admin/firestore';
type Row=Record<string,any>;
export function fixtureDatabase(){
  const rows=new Map<string,{value:Row,version:number}>();let rev=0,queue=Promise.resolve();
  const copy=(o:any)=>structuredClone(o);
  const snap=(path:string):any=>{const stored=rows.get(path),v=stored?.version??0, data=stored?copy(stored.value):undefined;
    return {exists:!!stored,id:path.split('/').at(-1),ref:ref(path),data:()=>data,get:(k:string)=>data?.[k],updateTime:stored?{seconds:v,nanoseconds:1}:undefined};};
  function ref(path:string):any{return{path,id:path.split('/').at(-1),collection:(id:string)=>col(path+'/'+id),get:async()=>snap(path),
    create:async(value:any)=>{if(rows.has(path))throw Object.assign(new Error('document already exists'),{code:6});rows.set(path,{value:copy(value),version:++rev});},
    set:async(value:any,opt:any={})=>{rows.set(path,{value:copy(opt.merge?{...rows.get(path)?.value,...value}:value),version:++rev});},
    delete:async()=>{rows.delete(path);}};}
  function col(path:string,filter?:(a:any)=>boolean,order?:string,n=1000):any{
    return {doc:(id:string)=>ref(path+'/'+id),where:(k:string,op:string,v:Date)=>{assert.equal(op,'<=');return col(path,(s:any)=>s.get(k)!=null&&+s.get(k)<=+v,order,n);},
      orderBy:(k:string,sort:string)=>{assert.equal(sort,'desc');return col(path,(s:any)=>s.get(k)!=null,k,n);},limit:(count:number)=>col(path,filter,order,count),
      get:async()=>{let docs=[...rows.keys()].filter(k=>k.startsWith(path+'/')&&!k.slice(path.length+1).includes('/')).map(snap);if(filter)docs=docs.filter(filter);if(order)docs.sort((a,b)=>b.get(order)-a.get(order));docs=docs.slice(0,n);return{docs,empty:docs.length===0};}};}
  const getAll=(...refs:any[])=>Promise.resolve(refs.map(r=>snap(r.path)));
  const runTransaction=(f:any)=>{const task=queue.then(async()=>{const writes:(()=>void)[]=[];
    const t={get:(r:any)=>r.get(),getAll,create:(r:any,d:Row)=>writes.push(()=>{assert.ok(!rows.has(r.path));rows.set(r.path,{value:copy(d),version:++rev});}),
      update:(r:any,d:Row)=>writes.push(()=>{assert.ok(rows.has(r.path));rows.set(r.path,{value:copy({...rows.get(r.path)?.value,...d}),version:++rev});}),
      set:(r:any,d:Row,o:any={})=>writes.push(()=>{rows.set(r.path,{value:copy(o.merge||o.mergeFields?{...rows.get(r.path)?.value,...d}:d),version:++rev});}),
      delete:(r:any)=>writes.push(()=>{rows.delete(r.path);})};
    const v=await f(t);for(const w of writes)w();return v;});
    queue=task.then(()=>undefined,()=>undefined);return task;};
  return {doc:ref,collection:col,getAll,runTransaction,batch:()=>{const removals:string[]=[];return{delete:(r:any)=>removals.push(r.path),commit:async()=>{for(const r of removals)rows.delete(r);}};}} as unknown as Firestore;
}
