// 設定：匯入、匯出、群組、外觀、資料。
import { esc, avatar, groupDot } from '../ui.js';
import { icon } from '../icons.js';
import { findDuplicates, relDay } from '../logic.js';
import { GROUP_LIMIT } from '../model.js';

export const APP_VERSION = '1.0.0';

const seg = (act, value, cur, label, ic) => `<button type="button" role="radio" class="seg" data-act="${act}" data-value="${value}" aria-checked="${cur === value}">${ic ? icon(ic, 16) : ''}${label}</button>`;

export function render(ctx, { backend, demo, narrow, sync, lastBackup }) {
  const dups = findDuplicates(ctx.contacts);
  const s = ctx.data.settings;
  const storage = backend === 'idb' ? '儲存喺呢部機（瀏覽器資料庫），離線都用得。' : backend === 'local' ? '儲存喺呢部機（瀏覽器儲存空間，容量細啲，建議唔好放太多相片）。' : '呢個瀏覽器唔俾儲存，關咗頁面資料就會唔見。用之前請匯出備份。';
  return `<div class="page manage">
    <header class="page-head"><div><h1 class="h1" tabindex="-1">設定</h1><p class="lead">匯入、匯出、群組同外觀。資料只會存喺你呢部機。</p></div></header>
    <div class="manage-grid">
      <section class="panel" id="sec-import" aria-labelledby="m-imp">
        <header class="panel-head"><h2 id="m-imp">匯入</h2></header>
        <div class="opt-list">
          <button type="button" class="opt" data-act="import-vcf">${icon('mobile', 22)}<span><b>手機通訊錄（.vcf）</b><small>iPhone、Android、Google 通訊錄匯出嘅檔案</small></span>${icon('right', 18)}</button>
          <button type="button" class="opt" data-act="import-csv">${icon('file', 22)}<span><b>試算表（.csv）</b><small>Excel、Google 通訊錄、Outlook，或者呢度匯出嘅 CSV</small></span>${icon('right', 18)}</button>
          <button type="button" class="opt" data-act="restore">${icon('undo', 22)}<span><b>還原完整備份（.json）</b><small>會取代而家全部資料；之後都可以復原</small></span>${icon('right', 18)}</button>
        </div>
        <details class="how"><summary>點樣由手機匯出通訊錄？</summary>
          <ul>
            <li><b>iPhone</b>：「聯絡人」App 撳左上角「列表」，長按「所有聯絡人」，揀「匯出」，存做 .vcf。或者喺電腦開 iCloud 通訊錄，全選後匯出 vCard。</li>
            <li><b>Android</b>：「聯絡人」App 嘅設定入面揀「匯出」，存做 .vcf 檔。</li>
            <li><b>Google 通訊錄</b>：喺電腦開 Google 通訊錄，撳「匯出」，揀 vCard 或者 Google CSV。</li>
          </ul>
          <p class="fine">同名、同電話或者同電郵嘅人唔會重複加入，只會補返未有嘅資料。匯入之前會俾你睇清楚。</p>
        </details>
      </section>

      <section class="panel" aria-labelledby="m-exp">
        <header class="panel-head"><h2 id="m-exp">匯出同備份</h2></header>
        <div class="opt-list">
          <button type="button" class="opt" data-act="export-vcf">${icon('download', 22)}<span><b>全部聯絡人（.vcf）</b><small>可以匯入 iPhone、Android 或者 Google 通訊錄</small></span>${icon('right', 18)}</button>
          <button type="button" class="opt" data-act="export-csv">${icon('file', 22)}<span><b>試算表（.csv）</b><small>用 Excel 或者 Google 試算表開</small></span>${icon('right', 18)}</button>
          <button type="button" class="opt" data-act="backup">${icon('cloud', 22)}<span><b>完整備份（.json）</b><small>包括聯絡紀錄、提醒、群組同相片。換機之前做一次</small></span>${icon('right', 18)}</button>
        </div>
        <p class="fine">${lastBackup ? `上次完整備份：${esc(relDay(lastBackup, ctx.now))}。` : '呢部機未做過完整備份。'}</p>
      </section>

      <section class="panel" id="sec-groups" aria-labelledby="m-grp">
        <header class="panel-head"><h2 id="m-grp">群組</h2><span class="muted">${ctx.groups.length} / ${GROUP_LIMIT}</span></header>
        <ul class="glist">${ctx.groups.map((g) => {
          const n = ctx.contacts.filter((c) => c.groups.includes(g.id)).length;
          return `<li class="grow">
            <button type="button" class="gcolor" data-act="group-color" data-id="${esc(g.id)}" aria-label="改 ${esc(g.name)} 嘅顏色">${groupDot(g, 'gdot-lg')}</button>
            <label class="sr" for="gname-${esc(g.id)}">群組名</label>
            <input class="ginput" id="gname-${esc(g.id)}" data-group="${esc(g.id)}" value="${esc(g.name)}" maxlength="40" autocomplete="off">
            <span class="muted nowrap">${n} 位</span>
            <button type="button" class="icon-btn" data-act="group-del" data-id="${esc(g.id)}" aria-label="刪除群組 ${esc(g.name)}">${icon('trash', 18)}</button>
          </li>`;
        }).join('')}</ul>
        ${ctx.groups.length < GROUP_LIMIT ? `<form class="gadd" data-form="group-add"><label class="sr" for="gnew">新群組名</label><input id="gnew" name="name" placeholder="新群組，例如「球友」" maxlength="40" autocomplete="off"><button class="btn" type="submit">${icon('plus', 18)}加</button></form>` : `<p class="fine">最多 ${GROUP_LIMIT} 個群組，咁樣顏色先分得清楚。</p>`}
      </section>

      <section class="panel" aria-labelledby="m-look">
        <header class="panel-head"><h2 id="m-look">外觀</h2></header>
        <div class="field"><span class="field-k">主題</span><div class="segs" role="radiogroup" aria-label="主題">${seg('theme', 'auto', s.theme, '跟系統', 'auto')}${seg('theme', 'light', s.theme, '淺色', 'sun')}${seg('theme', 'dark', s.theme, '深色', 'moon')}</div></div>
        <div class="field"><span class="field-k">版面</span><div class="segs" role="radiogroup" aria-label="版面">${seg('layout', 'auto', s.layout, '自動', 'auto')}${narrow ? '' : seg('layout', 'desktop', s.layout, '桌面版', 'monitor')}${seg('layout', 'phone', s.layout, '手機版', 'mobile')}</div>
          <p class="fine">${narrow ? '螢幕太窄，用唔到桌面版。' : '「手機版」喺電腦會用手機嘅闊度顯示，方便預覽。'}</p></div>
      </section>

      <section class="panel" aria-labelledby="m-data">
        <header class="panel-head"><h2 id="m-data">資料</h2></header>
        <p class="fine">${esc(storage)}</p>
        ${sync || ''}
        ${demo ? `<div class="note-box"><p><b>而家有示範資料</b>（虛構嘅聯絡人同紀錄）。開始用之前清走佢，你自己加嘅人唔會受影響。</p><button type="button" class="btn" data-act="demo-clear">清走示範資料</button></div>` : `<div class="row-btns"><button type="button" class="btn btn-ghost btn-sm" data-act="demo-load">載入示範資料</button></div>`}
        <h3 class="h3">可能重複</h3>
        ${dups.length ? `<ul class="dups">${dups.map((g) => `<li><span class="dup-names">${g.map((c) => `${avatar(c, ctx.photos, 28)}<span>${esc(c.name)}</span>`).join('')}</span><button type="button" class="btn btn-sm" data-act="merge" data-ids="${esc(g.map((c) => c.id).join(','))}">${icon('merge', 16)}合併</button></li>`).join('')}</ul>` : '<p class="empty-line">冇發現重複（比較電話尾 8 位、電郵同名）。</p>'}
        <h3 class="h3">清除</h3>
        <p class="fine">刪除全部聯絡人、紀錄同相片。做之前建議先匯出完整備份。</p>
        <button type="button" class="btn btn-ghost danger" data-act="clear-all">${icon('trash', 18)}清除全部資料</button>
      </section>

      <section class="panel desk-only" aria-labelledby="m-keys">
        <header class="panel-head"><h2 id="m-keys">快捷鍵</h2></header>
        <dl class="keys-list">
          <div><dt><kbd>/</kbd></dt><dd>搜尋聯絡人</dd></div>
          <div><dt><kbd>N</kbd></dt><dd>新增聯絡人</dd></div>
          <div><dt><kbd>L</kbd></dt><dd>記一筆（喺聯絡人頁就記低嗰位）</dd></div>
          <div><dt><kbd>J</kbd> <kbd>K</kbd></dt><dd>喺名單上下揀</dd></div>
          <div><dt><kbd>E</kbd> <kbd>S</kbd></dt><dd>編輯、加或者取消星號</dd></div>
          <div><dt><kbd>1</kbd>–<kbd>4</kbd></dt><dd>總覽、聯絡人、跟進、設定</dd></div>
          <div><dt><kbd>Esc</kbd></dt><dd>收起面板</dd></div>
        </dl>
      </section>
    </div>
    <p class="fine about">聯絡人儀表板 ${APP_VERSION}。資料唔會上載，只存喺呢部機。</p>
  </div>`;
}
