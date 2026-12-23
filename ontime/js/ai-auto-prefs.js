// Same form language as Settings. This module does not sign in, read the cloud,
// or send any device state on render. The owner explicitly loads/saves a form.
import { aiOwnerRequest } from './ai-owner.js';
const triggers = [
  ['alarm_dismiss','熄鬧鐘 → 瞓醒','要有至少一小時進行中嘅睡眠'],
  ['wifi_leave_home','離家 Wi-Fi → 出門','未來三小時有班、當日非休假先記'],
  ['wifi_join_home','返到家中 Wi-Fi → 到家','有收工或回程紀錄先記'],
  ['sleep_focus_on','睡眠專注模式 → 入睡','不補作已過去的睡眠'],
  ['nfc_tap','拍指定 NFC 標籤','只接受下方選定嘅動作'],
  ['bt_car_connect','連上指定車用藍牙','只接受下方選定嘅動作'],
];
const choices = [['','未指定（不執行）'],['leave_home','離家／出門'],['join_home','返家／到家'],['start_sleep','入睡'],['wake','瞓醒']];
const mappings = [['nfcAction','NFC 動作'],['btAction','藍牙動作']];
export function aiAutoPrefsCard(){
  return `<details class="card card-fold" data-quick-prefs><summary><div><h2 class="card-title">裝置自動打卡</h2><span class="muted small">鬧鐘、Wi-Fi、NFC 等 · 預設全部關閉</span></div></summary><div class="card-fold-body">
    <p class="fine">手機捷徑需另外設定。自動記錄一律未核對；唔會同步你嘅位置或 Wi-Fi 名稱。</p>
    <button type="button" class="btn btn-line" data-quick-load>讀取雲端開關</button>
    <fieldset data-quick-fields hidden disabled><legend>今次要啟用嘅裝置事件</legend><div class="reminder-list">${triggers.map(([k,label,sub])=>`<label class="reminder-row auto-event-row"><span><strong>${label}</strong><small>${sub}</small></span><input type="checkbox" role="switch" data-q-trigger="${k}"><span class="reminder-state" aria-hidden="true"><span class="when-on">已開啟</span><span class="when-off">已關閉</span></span></label>`).join('')}</div>
    ${mappings.map(([k,label])=>`<label class="field"><span>${label}</span><select data-q-map="${k}">${choices.map(([v,desc])=>`<option value="${v}">${desc}</option>`).join('')}</select></label>`).join('')}
    <button type="button" class="btn btn-ink" data-quick-save>儲存裝置開關</button></fieldset><p class="fine" data-quick-note role="status" aria-live="polite"></p></div></details>`;
}
const installed = new WeakSet();
export function bindAutoPrefs(root=document,manage=aiOwnerRequest){
  if(installed.has(root))return;installed.add(root);
  root.addEventListener('click',async e=>{
    const btn=e.target.closest?.('button[data-quick-save],button[data-quick-load]');if(!btn)return;
    const card=btn.closest('[data-quick-prefs]');if(!card||card.dataset.busy==='yes')return;
    const group=card.querySelector('[data-quick-fields]'), note=card.querySelector('[data-quick-note]'), load=card.querySelector('[data-quick-load]');
    const save=btn.hasAttribute('data-quick-save');
    if(save && (group.hidden||group.disabled||!card.dataset.loaded))return;
    const prefs={};for(const n of group.querySelectorAll('[data-q-trigger]'))prefs[n.dataset.qTrigger]=n.checked;
    for(const n of group.querySelectorAll('[data-q-map]'))prefs[n.dataset.qMap]=n.value||null;
    if(save&&((prefs.nfc_tap&&!prefs.nfcAction)||(prefs.bt_car_connect&&!prefs.btAction))){note.textContent='請先為已開啟嘅 NFC／藍牙揀一個動作。';return;}
    group.disabled=true;load.disabled=true;card.dataset.busy='yes';note.textContent=save?'儲存中…':'讀取中…';
    try{
      const result=await manage('/manage/auto-prefs',save?{method:'POST',body:{prefs},interactive:true}:{interactive:true});
      if(!result?.prefs||typeof result.prefs!=='object')throw new Error('未收到有效設定，請重新載入。');
      for(const n of group.querySelectorAll('[data-q-trigger]'))n.checked=result.prefs[n.dataset.qTrigger]===true;
      for(const n of group.querySelectorAll('[data-q-map]'))n.value=result.prefs[n.dataset.qMap]??'';
      card.dataset.loaded='yes';group.hidden=false;note.textContent=save?'已儲存。未符合條件嘅事件仍然唔會記錄。':'已讀取。改動後請按儲存。';
    }catch(err){
      // If a save's response was lost, don't pretend the previous value or edits are authoritative.
      delete card.dataset.loaded;group.hidden=true;note.textContent='未核實最新開關，請重新讀取。'+(err?.message??'');
    }finally{group.disabled=group.hidden;load.disabled=false;delete card.dataset.busy;}
  });
}
