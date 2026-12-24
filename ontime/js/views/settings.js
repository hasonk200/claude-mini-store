import { aiAutoPrefsCard } from '../ai-auto-prefs.js';
import { aiSettingsCard } from '../ai-settings.js';
import { esc, icon, seg } from '../ui.js';
import { fmtTime, dateKey, dayStart, DAY } from '../time.js';
import { status, demoMode } from '../store.js';
import { sleepWorkdayChanges, JOB_KINDS, jobKind, jobShort, nextJobColor, autoJobShort, JOB_SHORT_MIN, JOB_SHORT_MAX } from '../logic.js';
import { syncState } from '../sync.js';
import { pageHead } from './shared.js';

const PAY = { hourly: '時薪', perOrder: '按單（整次實收）', none: '不計薪' };
// 工作顏色：橙、綠意思不變；第 3 份工作起有多 4 種，月曆、色條同圖例就分得開。
const COLOR_NAME = { work: '橙色（主要工作）', deliv: '綠色（外送／第二份）', blue: '藍色', purple: '紫色', slate: '灰藍色', pink: '粉紅色' };

function jobsCard(data, ui) {
  const editing = ui.jobEdit ? data.jobs.find((j) => j.id === ui.jobEdit) : null;
  const list = data.jobs.map((j) => {
    const used = data.sessions.some((s) => s.jobId === j.id);
    return `<li><i class="sw k-${jobKind(j)}"></i><div><strong>${esc(j.name)}</strong><span>簡稱「${esc(jobShort(j))}」 · ${PAY[j.payMode] || ''}${j.payMode === 'hourly' && j.rate != null ? ` · $${esc(j.rate)}/小時` : ''}</span></div>
      <button type="button" class="btn btn-line btn-sm" data-action="job-edit" data-id="${esc(j.id)}" aria-label="修改 ${esc(j.name)}">修改</button>
      ${used ? '' : `<button type="button" class="icon-btn icon-btn-sm" data-action="job-delete" data-id="${esc(j.id)}" aria-label="刪除 ${esc(j.name)}">${icon('trash', 16)}</button>`}</li>`;
  }).join('');
  const j = editing || {};
  const color = editing ? jobKind(editing) : nextJobColor(data.jobs);
  return `<section class="card" aria-label="工作設定"><div class="card-head"><h2 class="card-title">工作設定</h2></div>
    ${list ? `<ul class="plain-list job-list">${list}</ul>` : '<p class="muted">還沒有工作。第一次按「上班」時會自動建立「我的工作」。</p>'}
    <details class="more"${editing ? ' open' : ''}><summary>${editing ? `修改「${esc(j.name)}」` : '新增工作'}</summary>
    <form class="form" data-form="job"><input type="hidden" name="id" value="${esc(j.id || '')}">
      <div class="field-pair"><label class="field"><span>名稱</span><input name="name" value="${esc(j.name || '')}" placeholder="例如：倉庫夜班" required></label>
      <label class="field"><span>簡稱（可選）</span><input name="short" value="${esc(j.short || '')}" minlength="${JOB_SHORT_MIN}" maxlength="${JOB_SHORT_MAX}" placeholder="${j.name ? `自動：${esc(autoJobShort(j.name))}` : '例如：物流倉、外送'}" aria-describedby="job-short-help"></label></div>
      <p class="fine" id="job-short-help">${JOB_SHORT_MIN}–${JOB_SHORT_MAX} 個字，月曆、色條、圖例、篩選用；唔填就自動用名稱頭幾個字。</p>
      <div class="field-pair"><label class="field"><span>顏色</span><select name="color">${JOB_KINDS.map((k) => `<option value="${k}"${k === color ? ' selected' : ''}>${COLOR_NAME[k]}</option>`).join('')}</select></label>
      <label class="field"><span>計算方式</span><select name="payMode">${Object.entries(PAY).map(([k, v]) => `<option value="${k}"${(j.payMode || 'hourly') === k ? ' selected' : ''}>${v}</option>`).join('')}</select></label></div>
      <label class="field" data-job-rate ${j.payMode && j.payMode!=='hourly'?'hidden':''}><span>每小時薪金（時薪工作）</span><input type="number" name="rate" step="0.01" min="0" value="${esc(j.rate ?? '')}" inputmode="decimal"></label>
      <p class="fine">改時薪只影響之後的出勤；舊紀錄保留當時的計薪快照。</p>
      <div class="btn-wrap"><button class="btn btn-ink" type="submit">${editing ? '儲存修改' : '新增工作'}</button>${editing ? '<button class="btn btn-line" type="button" data-action="job-cancel">取消</button>' : ''}</div>
    </form></details></section>`;
}

function cloudCard() {
  if (demoMode) return '<section class="card"><h2 class="card-title">雲端同步</h2><p>示範模式的紀錄只存在這部裝置。</p></section>';
  const sy = syncState();
  const T = { off: '未開啟', signin: '未登入', loading: '正在連線…', cloud: '已同步', error: '同步失敗', offline: '離線中', full: '雲端空間不足' };
  const signed = !!sy.user;
  return `<section class="card" aria-label="雲端同步"><div class="card-head"><h2 class="card-title">雲端同步</h2><span class="chip ${sy.status === 'cloud' ? 'chip-real' : 'chip-plan'}">${sy.status==='cloud' && sy.pending?'待同步':T[sy.status] || ''}</span></div>
    ${signed ? `<div class="status-line"><i class="dot ${sy.status === 'cloud' ? 'k-ok' : 'is-warn'}"></i><div><strong>${esc(sy.user.name || sy.user.email)}</strong><span>${esc(sy.user.email)}${sy.lastSync ? ` · 最後同步 ${fmtTime(sy.lastSync)}` : ''}</span></div></div>` : ''}
    <p class="fine">${signed ? `待同步 ${sy.pending} 筆 · ${sy.lastSync ? '上次成功 '+dateKey(sy.lastSync)+' '+fmtTime(sy.lastSync) : '等候首次上傳'}` : `本機有 ${sy.pending} 筆紀錄或修改；登入後可核對雲端。`}</p>
    ${['offline','error','full'].includes(sy.status) ? '<button class="btn btn-line" data-action="sync-retry">檢查網絡後再試同步</button>' : ''}
    ${sy.message ? `<p class="fine">${esc(sy.message)}</p>` : ''}
    <p class="fine">用 Google 帳戶登入後，紀錄會同步到雲端；換手機或電腦登入同一個帳戶就能看到。沒有網絡時照樣記錄，連線後自動上傳。</p>
    <div class="btn-wrap">${signed
      ? '<button type="button" class="btn btn-line" data-action="sync-out">登出同步</button>'
      : `<button type="button" class="btn btn-ink" data-action="sync-in"${sy.status === 'loading' ? ' disabled' : ''}>${icon('user', 18, 2)}用 Google 登入同步</button>`}</div>
    <p class="fine">第一次登入時，雲端已有的紀錄為準，再加入這部裝置上獨有的紀錄。兩部裝置同時修改同一筆紀錄時，以最後儲存的為準。</p>
  </section>`;
}

// 「上次匯出：N 天前」：按日曆日計；示範模式唔記錄匯出，所以唔顯示。
export function lastExportText(lastExport, now) {
  if (demoMode) return '匯出 JSON／CSV';
  if (!lastExport) return '仲未匯出過';
  const days = Math.round((dayStart(dateKey(now)) - dayStart(dateKey(lastExport))) / DAY);
  return days <= 0 ? '上次匯出：今日' : `上次匯出：${days} 天前`;
}

// 資料與備份（P13）：備份、還原、維護三個摺疊區（備份預設打開，開閂會記住）；
// 頂部兩段說明合成一段（每句都保留）；7 個動作全部保留，每粒掣下面照舊有一行說明。
function dataCard(data, ui = {}, lastExport = null, now = Date.now()) {
  const st = status();
  const counts = `${data.sessions.length} 次出勤 · ${data.sleeps.length} 筆睡眠 · ${data.meals.length} 餐`;
  const changes = sleepWorkdayChanges(data).length;
  const resetLine = changes
    ? `有 ${changes} 筆睡眠的所屬工作日是舊版寫死的，重新計算會依入睡時間歸屬。`
    : '全部睡眠的所屬工作日都已是最新。';
  const fold = (key, open, title, sub) => `<details class="set-fold" data-pref="${key}"${open ? ' open' : ''}><summary><h3 class="set-group">${title}</h3><span class="set-fold-sub">${sub}</span></summary>`;
  return `<section class="card" aria-label="資料與備份"><div class="card-head"><h2 class="card-title">資料與備份</h2></div>
    <div class="status-line"><i class="dot ${st.saveError ? 'is-warn' : 'k-ok'}"></i><div><strong>${st.saveError ? esc(st.saveError) : '已儲存在這部裝置'}</strong><span>${counts}${st.lastSaved ? ` · 最後儲存 ${fmtTime(st.lastSaved)}` : ''}</span></div></div>
    <p class="fine">紀錄先存在這個瀏覽器，沒有網絡也能用；${st.persisted === true ? '已受保護：瀏覽器不會在空間不足時自動清除這些紀錄。' : '瀏覽器可能在空間不足時清除本機紀錄，請定期匯出備份或登入雲端同步。'}清除網站資料或換裝置前，請先匯出備份。</p>
    ${fold('setBackup', ui.setBackup !== false, '備份', lastExportText(lastExport, now))}
    <div class="set-list">
      ${setRow('export-json', 'download', '匯出 JSON 備份', '全部紀錄同用餐相片，可以搬去另一部裝置', true)}
      ${setRow('export-full-csv', 'download', '匯出完整 CSV 備份', '一樣可以還原全部資料')}
      ${setRow('export-csv', 'chart', '匯出工時報表 CSV', '全部日期、全部工作，俾試算表睇，唔用嚟還原')}
    </div></details>
    ${fold('setRestore', !!ui.setRestore, '還原', '匯入備份、臨時版、匯入前嘅備份')}
    <div class="set-list">
      <fieldset class="radio-row set-radio"><legend>先揀匯入方式</legend>
        <label><input type="radio" name="importMode" value="merge" checked> 合併：加入備份的紀錄；同一筆用較新的版本</label>
        <label><input type="radio" name="importMode" value="replace"> 取代：用備份覆蓋目前資料</label>
      </fieldset>
      <label class="set-row">${setIcon('upload')}<span class="set-txt"><strong>匯入 JSON／完整 CSV 備份</strong><small>會按上面揀選嘅方式還原檔案</small></span>${icon('right', 16, 2)}<input type="file" accept=".csv,.json,application/json,text/csv" data-action="import-json" hidden></label>
      ${setRow('temp-open', 'list', '從臨時版匯入', '將臨時版記低嘅紀錄搬入嚟')}
      ${setRow('recovery-download', 'cloud', '下載本機安全備份', '匯入、清除或更換帳戶前保留的上一份紀錄')}
    </div></details>
    ${fold('setMaint', !!ui.setMaint, '維護', changes ? `${changes} 筆睡眠歸屬可以重新計算` : '睡眠歸屬已是最新')}
    <div class="set-list">
      ${setRow('sleep-wd-reset', 'moon', `重新計算睡眠歸屬${changes ? `（${changes} 筆）` : ''}`, `${resetLine}手動指定過的不受影響。`)}
    </div></details>
  </section>`;
}

// 設定清單行：左邊圖示、中間標題同說明、右邊箭咀；primary 用實色圖示突出最常用嗰個。
const setIcon = (ic, primary = false) => `<span class="set-ic${primary ? ' is-primary' : ''}" aria-hidden="true">${icon(ic, 18, 2)}</span>`;
const setRow = (action, ic, title, sub, primary = false) => `<button type="button" class="set-row" data-action="${action}">${setIcon(ic, primary)}<span class="set-txt"><strong>${title}</strong><small>${sub}</small></span>${icon('right', 16, 2)}</button>`;

function reminderCard(prefs = {}) {
  const options = [
    ['sleep', '睡眠提醒', '瞓醒後 20 小時未記睡眠'],
    ['home', '到家提醒', '收工後 3 小時未記到家'],
    ['meal', '用餐提醒', '上一餐後 6 小時未記用餐'],
    ['income', '收入提醒', '按單班次收工後 48 小時內仍未填收入'],
    ['backup', '備份提醒', '只存本機時，超過 14 日未匯出備份'],
  ];
  const onCount = options.filter(([k]) => prefs?.[k] !== false).length;
  return `<details class="card card-fold" aria-label="漏記提醒"><summary><div><h2 class="card-title">漏記提醒</h2><span class="muted small">已開啟 ${onCount} / ${options.length} 項 · 可匯出行事曆提醒</span></div></summary>
    <div class="card-fold-body">
    <div class="reminder-list">${options.map(([key, label, detail]) => `
      <label class="reminder-row">
        <span><strong id="reminder-${key}">${label}</strong><small id="reminder-${key}-detail">${detail}</small></span>
        <input type="checkbox" role="switch" data-action="reminder-set" data-key="${key}" aria-labelledby="reminder-${key}" aria-describedby="reminder-${key}-detail"${prefs?.[key] !== false ? ' checked' : ''}>
        <span class="reminder-state" aria-hidden="true"><span class="when-on">已開啟</span><span class="when-off">已關閉</span></span>
      </label>`).join('')}</div>
    <button class="btn btn-line" data-action="export-ics">匯出行事曆提醒</button>
    <p class="fine">手機行事曆會在排班下班後 30 分鐘及計畫瞓醒時間提示。更改計畫後可重新匯出。</p>
    </div></details>`;
}

export function settingsView(ctx) {
  const { data, ui } = ctx;
  const st = data.settings;
  const ver = ui.appVersion;
  const profileSub = `${st.name ? `${esc(st.name)} · ` : ''}去程 ${esc(st.commuteOutMin ?? 45)} 分／回程 ${esc(st.commuteBackMin ?? 45)} 分`;
  return `${pageHead('我的', '個人設定、工作與資料', '', { me: false })}
    <div class="grid-2">
      <div class="stack">
        <details class="card card-fold" aria-label="個人設定"><summary><div><h2 class="card-title">個人設定</h2><span class="muted small">${profileSub}</span></div></summary>
          <div class="card-fold-body"><form class="form" data-form="settings">
            <label class="field"><span>稱呼（選填）</span><input name="name" value="${esc(st.name || '')}"></label>
            <div class="field-pair"><label class="field"><span>預估去程（分鐘）</span><input type="number" name="commuteOutMin" min="0" max="300" value="${esc(st.commuteOutMin ?? 45)}"></label>
            <label class="field"><span>預估回程（分鐘）</span><input type="number" name="commuteBackMin" min="0" max="300" value="${esc(st.commuteBackMin ?? 45)}"></label></div>
            <p class="fine">只用來估算睡前未安排時間；實際通勤以你的打卡為準。</p>
            <button class="btn btn-ink" type="submit">儲存</button>
          </form></div></details>
        <section class="card" aria-label="外觀"><div class="card-head"><h2 class="card-title">外觀</h2></div>
          ${seg('theme', '顏色模式', [['auto', '跟隨系統'], ['light', '淺色'], ['dark', '深色']], st.theme || 'auto')}
          <p class="fine">深色模式適合夜班和睡前使用。首頁時間帶同頁頂底色會跟時段（夜晚、清晨、日間、黃昏）轉色。</p>
          <label class="reminder-row is-pref"><span><strong id="scene-label">首頁街景插畫</strong><small id="scene-detail">喺首頁最頂加一幅會跟時間變化嘅街景</small></span><input type="checkbox" role="switch" data-action="hero-toggle" aria-labelledby="scene-label" aria-describedby="scene-detail"${ui.heroCollapsed ? '' : ' checked'}><span class="reminder-state" aria-hidden="true"><span class="when-on">已開啟</span><span class="when-off">已關閉</span></span></label>
        </section>
        ${jobsCard(data, ui)}
      </div>
      <div class="stack">
        ${reminderCard(st.reminders)}
        ${cloudCard()}
        ${aiSettingsCard(demoMode)}
        ${demoMode?'':aiAutoPrefsCard()}
        ${dataCard(data, ui, ctx.lastExport, ctx.now)}
        <details class="card card-fold" aria-label="安裝與示範"><summary><div><h2 class="card-title">安裝與示範</h2><span class="muted small">版本 ${esc(ver)} · PWA 安裝、示範與重置</span></div></summary>
          <div class="card-fold-body">
          <p class="fine">在手機瀏覽器選「加到主畫面」，就可以像 App 一樣開啟；首次開啟後可以離線使用。</p>
          <div class="btn-wrap">${ui.canInstall ? '<button type="button" class="btn btn-ink" data-action="install">安裝 App</button>' : ''}
          <button type="button" class="btn btn-line" data-action="demo">${demoMode ? '重置示範資料' : '載入示範資料'}</button>
          <button type="button" class="btn btn-danger" data-action="clear-all">清除所有資料</button></div>
          <p class="fine">示範模式有獨立資料，清除個人紀錄前會自動保存完整備份。</p>
          <p class="fine">目前版本：<strong>${esc(ver)}</strong></p>
          </div></details>
      </div>
    </div>`;
}
