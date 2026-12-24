const ids=['gpt-plus','claude','antigravity','gemini','muse'];
export function fixture(now=Date.now()){
 const observedAt=new Date(now-1000).toISOString(),resetAt=new Date(now+60000).toISOString();
 const providers=ids.map((id,i)=>{const m=id==='antigravity'?'remaining':'used';
 return {trackerId:id,status:'ok',requiresComputerUse:false,source:['codex-app-server','app-uia','agy-cli','chrome-uia','app-uia'][i],record:{trackerId:id,weekly:{value:i?i:0,mode:m},short:id==='muse'?null:{value:100,mode:m},resetAt,observedAt},meta:id==='gpt-plus'?{limitId:'codex',planType:'plus',poolWarning:null}:{}}});
 return {dryRun:true,observedAt,providers,records:providers.map(p=>structuredClone(p.record))};
}
