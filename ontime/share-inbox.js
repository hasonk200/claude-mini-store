// Classic service worker support: original photos are local, short-lived and never fetched by URL.
(function (worker) {
  'use strict';
  const CACHE = 'ontime-share-inbox';
  const TTL = 10 * 60 * 1000, LIMIT = 16*1024*1024, MAX_ITEMS = 4;
  const allowedType = t => /^(image\/(jpeg|png|webp|avif|heic|heif))$/i.test(t);
  const keyFor = (scope, id) => new URL('_local-photo-inbox/' + id, scope).href;
  const rid = () => crypto.randomUUID();
  const allowedId = id => /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(id || '');
  const redirect = (scope,key,value) => {
    const page = new URL('index.html', scope); page.searchParams.set(key,value); page.hash='/meals';
    return Response.redirect(page.href,303);
  };
  async function prune(cache, now) {
    const live=[];
    for(const req of await cache.keys()){
      const stored=await cache.match(req), at=Number(stored?.headers.get('X-OnTime-Received'));
      if(!Number.isFinite(at)||at<=0||at>now||now-at>=TTL)await cache.delete(req); else live.push(req);
    }
    return live;
  }
  // Content-Length can be absent. Bound actual bytes *before* parsing a multipart payload.
  async function boundedForm(req) {
    if(!/^multipart\/form-data\s*;/i.test(req.headers.get('content-type') || ''))throw Error('format');
    const max=LIMIT+64*1024;
    if(Number(req.headers.get('content-length')) > max)throw Error('size');
    const reader=req.body?.getReader(); if(!reader)throw Error('format');
    const chunks=[]; let total=0;
    try {
      for(;;){const {done,value}=await reader.read(); if(done)break; total+=value.byteLength;
        if(total>max){await reader.cancel(); throw Error('size');} chunks.push(value);}
    } finally { reader.releaseLock(); }
    return new Response(new Blob(chunks),{headers:{'Content-Type':req.headers.get('content-type')}}).formData();
  }
  // Serialise the cap check and insert across all in-flight share events on this worker.
  let writes=Promise.resolve();
  function queued(fn){const result=writes.then(fn,fn);writes=result.catch(()=>{});return result;}
  async function receive(req,scope) {
    let reason='unavailable';
    try {
      const origin=req.headers.get('Origin'), site=req.headers.get('Sec-Fetch-Site');
      if((origin && origin!=='null' && origin!==new URL(scope).origin) || site==='cross-site')return redirect(scope,'photoError','source');
      const form=await boundedForm(req);
      const photos=form.getAll('photo');
      if(photos.length!==1)throw Error('one');
      const f=photos[0];
      if(!(f instanceof Blob) || !allowedType(f.type) || !f.size)throw Error('format');
      if(f.size>LIMIT)throw Error('size');
      return await queued(async()=>{
      const cache=await caches.open(CACHE), now=Date.now();
      if((await prune(cache,now)).length>=MAX_ITEMS)throw Error('full');
      const id=rid();
      // Multipart serialization does not preserve a File's original lastModified.
      // Never claim the receiving browser's timestamp is a capture time.
      await cache.put(keyFor(scope,id),new Response(f,{headers:{
        'Content-Type':f.type,'X-OnTime-Received':String(now),'Cache-Control':'no-store'
      }}));
      return redirect(scope,'sharedPhoto',id);
      });
    }catch(err){if(['format','size','one','full'].includes(err?.message))reason=err.message;}
    return redirect(scope,'photoError',reason);
  }
  worker.OnTimeShareInbox=Object.freeze({receive,prune,keyFor,allowedId,CACHE,TTL,LIMIT});
})(self);
