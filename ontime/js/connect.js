import { aiOwnerRequest } from './ai-owner.js';

const id=new URLSearchParams(location.hash.slice(1)).get('request');
const el=s=>document.getElementById(s);
const valid=!!id&&/^[A-Za-z0-9_-]{43}$/.test(id);
let destination='', busy=false;
const say=msg=>{el('status').textContent=msg;};
function lock(b) {
  busy=b;
  for(const key of ['login','read','write','deny'])el(key).disabled=b;
}
if(!valid || window.top!==window.self) {
  say(!valid?'連線要求無效。請在 Muse 或相容工具重新按連接。':'請在新分頁直接開啟真正嘅 OnTime 授權頁。');
  el('login').hidden=true;
} else {
  el('login').onclick=async()=>{
    if(busy)return;lock(true);
    try {
      const p=await aiOwnerRequest('/manage/requests/'+id,{interactive:true});
      destination=p.destination;el('name').textContent=p.name;
      el('destination').textContent='授權後返回：'+destination;
      say('請核對接收授權嘅網站，再揀權限。');
      el('write').hidden=!p.canWrite;el('choices').hidden=false;el('login').hidden=true;
    } catch(e) {say(e.message||'未能取得授權要求。');}
    finally {lock(false);}
  };
  for(const choice of ['read','write','deny']) el(choice).onclick=async()=>{
    if(busy||!destination)return;lock(true);
    try {
      const r=await aiOwnerRequest('/manage/requests/'+id+'/decision',{method:'POST',body:{choice}});
      const url=new URL(r.redirect);
      if(url.protocol!=='https:'||url.host!==destination||url.username||url.password) throw new Error('回程網址不符。請關閉此頁。');
      // One-shot grants: never retry this mutation after an uncertain response.
      say(choice==='deny'?'已拒絕，返回工具。':'已確認，返回工具。');
      history.replaceState(null,'',location.pathname);location.replace(url.href);
    } catch(e) {
      say((e.message||'未能核實結果。')+' 請返回工具重新連接，或在 OnTime 設定查看。');
      el('choices').hidden=true;
    }
  };
}

