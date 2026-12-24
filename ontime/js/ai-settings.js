// Settings are opt-in: rendering the card never signs in or contacts another service.
import { aiOwnerRequest } from './ai-owner.js';

export function aiSettingsCard(demo = false) {
  if (demo) return '';
  return `<details class="card card-fold" data-ai-panel><summary><div><h2 class="card-title">AI 連線與改動紀錄</h2><span class="muted small">Muse 連線、手機捷徑、查閱同復原</span></div></summary>
    <div class="card-fold-body">
      <p class="fine">平時照舊離線記。用 Muse 記低嘅改動會有回條；未同步嘅本機資料，AI 睇唔到。</p>
      <button type="button" class="btn btn-line" data-ai-act="load">查看連線同最近改動</button>
      <p class="fine" role="status" aria-live="polite" data-ai-status></p>
      <section class="ai-links" data-ai-links hidden><label class="field"><span>MCP 網址（支援 remote MCP 嘅客戶端用 OAuth 登入）</span><input data-ai-url readonly></label>
      <h3 class="set-group">已授權連線</h3><div class="ai-list" data-ai-grants></div><h3 class="set-group">最近 AI 改動</h3><div class="ai-list" data-ai-history></div>
      <details class="more"><summary>建立捷徑專用憑證</summary>
        <p class="fine">只限自己信任嘅裝置。Token 只顯示一次，唔好貼入聊天或網址；可隨時撤銷。</p>
        <label class="field"><span>名稱</span><input data-ai-name maxlength="80" value="我的捷徑" autocomplete="off"></label>
        <label class="field"><span>權限</span><select data-ai-mode><option value="auto">只限裝置自動打卡</option><option value="read">只准讀取</option><option value="write">讀取同修改</option></select></label>
        <button type="button" class="btn btn-line" data-ai-act="make">產生一次性顯示嘅 Token</button>
        <output data-ai-secret hidden></output>
      </details></section>
    </div></details>`;
}

const el=(d,tag,txt)=>{const n=d.createElement(tag);n.textContent=txt;return n;};
const line=(d,text)=>{const n=el(d,'div','');n.className='btn-wrap';n.append(el(d,'span',text));return n;};
const control=(d,label,action,id)=>{const n=el(d,'button',label);n.type='button';n.className='btn btn-line btn-sm';n.dataset.aiAct=action;n.dataset.id=id;return n;};
const stamp=ms=>Number.isFinite(ms)?new Intl.DateTimeFormat('zh-HK',{timeZone:'America/Toronto',dateStyle:'short',timeStyle:'short'}).format(ms):'時間未提供';
const opLabels={log_wake_up:'瞓醒',log_start_sleep:'入睡',log_step:'行程打卡',log_meal:'用餐',save_trip:'整趟行程',set_session_income:'更正收入',undo_change:'復原',delete_record:'刪除',auto_event:'裝置打卡',upload_photo:'加相'};
const randomId=()=>crypto.randomUUID();
// Event delegation survives OnTime's existing periodic render without background polling.
export function bindAiSettings(doc,request=aiOwnerRequest){
 const pending=new WeakMap(), timers=new WeakMap(), busy=new WeakSet();
 const clear=(panel)=>{const n=panel?.querySelector('[data-ai-secret]');if(!n)return;n.textContent='';n.hidden=true;clearTimeout(timers.get(panel));};
 async function refresh(panel,interactive){
  const cfg=await request('/manage/config',{interactive});
  const [grants,rows]=await Promise.all([request('/manage/grants'),request('/manage/changes')]);
  if(!panel.isConnected)return;
  panel.querySelector('[data-ai-url]').value=cfg.mcpUrl||'尚未設定';
  const list=panel.querySelector('[data-ai-grants]'),hist=panel.querySelector('[data-ai-history]');
  list.replaceChildren();hist.replaceChildren();
  const live=(grants.grants||[]).filter(x=>!x.revokedAt&&(!x.expiresAt||x.expiresAt>Date.now()));
  if(!live.length)list.textContent='未有已授權連線。';
  for(const g of live){const item=line(doc,g.name+' · '+(g.scopes||[]).join(' / '));item.append(control(doc,'撤銷','revoke',g.id));list.append(item);}
  const entries=rows.items||[];
  if(!entries.length)hist.textContent='未有 AI 改動。';
  for(const x of entries){const item=line(doc,stamp(x.stampedAt||x.createdAt)+' · '+(opLabels[x.op]||x.op||'改動'));const id=x.changeId||x.id;if(id&&x.undoAvailable===true)item.append(control(doc,'復原','undo',id));else item.append(el(doc,'small',x.undoAvailable===false?'已過 14 日復原期限':'未能核實復原期限'));hist.append(item);}
  panel.querySelector('[data-ai-links]').hidden=false;
 }
 doc.addEventListener('toggle',e=>{const p=e.target?.closest?.('[data-ai-panel]');if(p&&!e.target.open)clear(p);},true);
 doc.defaultView?.addEventListener('pagehide',()=>doc.querySelectorAll('[data-ai-panel]').forEach(clear));
 const handler=async(e)=>{
  const b=e.target.closest?.('[data-ai-act]'),p=b?.closest('[data-ai-panel]');if(!p||busy.has(p))return;
  const say=s=>{if(p.isConnected)p.querySelector('[data-ai-status]').textContent=s;};
  e.preventDefault();busy.add(p);b.disabled=true;const action=b.dataset.aiAct,id=b.dataset.id;
  try{
   if(action==='load'){say('核對中…');await refresh(p,true);say('已讀取最新狀態。');}
   if(action==='make'){
    const name=p.querySelector('[data-ai-name]').value.trim(),mode=p.querySelector('[data-ai-mode]').value;
    if(!name){say('先幫連線改個名。');return;}
    if(!doc.defaultView.confirm('建立「'+name+'」憑證，權限：'+p.querySelector('[data-ai-mode]').selectedOptions[0].textContent+'？'))return;
    clear(p);const a=await request('/manage/tokens',{method:'POST',body:{name,mode}});
    if(!p.isConnected)return;
    const out=p.querySelector('[data-ai-secret]');out.textContent=a.token;out.hidden=false;timers.set(p,setTimeout(()=>clear(p),60_000));
    say('Token 只顯示今次，60 秒後收起。');await refresh(p,false);
   }
   if(action==='revoke'){
    if(!doc.defaultView.confirm('撤銷這個連線？不能繼續讀寫，重新連線要再授權。'))return;
    await request('/manage/grants/'+encodeURIComponent(id),{method:'DELETE'});clear(p);await refresh(p,false);say('已撤銷。');
   }
   if(action==='undo'){
    if(!doc.defaultView.confirm('復原呢筆 AI 改動？如有人再改過，唔會覆蓋。'))return;
    const requestId=pending.get(b)||randomId();pending.set(b,requestId);
    const path='/manage/changes/'+encodeURIComponent(id)+'/undo';
    let r=await request(path,{method:'POST',body:{requestId}});
    if(r.proposalId&&r.status==='needs_confirmation'){
     const reasons={delete:'包含移除紀錄','more-than-two-records':'涉及多筆紀錄','older-than-seven-days':'涉及七日前紀錄'};
     const why=(r.reasons||[]).map(x=>reasons[x]||'需要覆核').join('、');
     if(!doc.defaultView.confirm('仍未寫入。'+why+'。核對後繼續？')){say('已保留原有紀錄。');return;}
     r=await request(path,{method:'POST',body:{requestId,confirmed:true,proposalId:r.proposalId}});
    }
    await refresh(p,false);say(r.spokenSummary||(r.status==='committed'?'已復原。':'未有改動。'));
   }
  }catch{say('未能核實。請檢查網絡、登入同 AI 服務設定；唔好當成已寫入。');}
  finally{busy.delete(p);if(b.isConnected)b.disabled=false;}
 };
 doc.addEventListener('click',handler);
}
