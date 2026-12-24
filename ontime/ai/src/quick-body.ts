import express,{type RequestHandler} from 'express';
/** Gen2 Functions Framework may deliver an already-parsed body as well as wire
 * bytes in req.rawBody. Enforce BOTH, not just Express's stream parser limit. */
export const QUICK_MEDIA_JSON_MAX=768*1024;
export const NORMAL_JSON_MAX=96*1024;
export function quickAwareJson():RequestHandler {
  const normal=express.json({limit:NORMAL_JSON_MAX}),media=express.json({limit:QUICK_MEDIA_JSON_MAX});
  return (req,res,next)=>{
    if(req.get('Content-Type')?.split(';',1)[0].trim().toLowerCase()!=='application/json')return next();
    const wide=req.method==='POST'&&/^\/api\/v1\/(?:ingest|quick)\/?$/i.test(req.path),max=wide?QUICK_MEDIA_JSON_MAX:NORMAL_JSON_MAX;
    const raw=(req as typeof req & {rawBody?:Buffer}).rawBody,header=req.get('Content-Length');
    try{
      if(header!=null&&!/^\d+$/.test(header))return res.status(400).json({error:'invalid_content_length'});
      if(Number(header)>max||raw&&raw.byteLength>max||req.body!==undefined&&Buffer.byteLength(JSON.stringify(req.body))>max)
        return res.status(413).json({error:'request_too_large'});
      if(req.body!==undefined&&(raw!==undefined||req.readableEnded))return next();
      return (wide?media:normal)(req,res,next);
    }catch{return res.status(400).json({error:'invalid_json'});}
  };
}
