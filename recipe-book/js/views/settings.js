// 設定：外觀、單位、煮食、常備材料、備份、安裝、相片出處。
import { html, cls } from '../dom.js';
import { L, isEn, LANGS } from '../i18n.js';
import { icon } from '../icons.js';
import { ui, rerender } from '../ctx.js';
import { state, updateSettings, exportBackup, restoreSeeds, restoreSeedGuides, today } from '../store.js';
import { readBackup } from '../lib/backup.js';
import { DEFAULT_PANTRY, pantryLabel } from '../lib/shopping.js';
import { RECIPES_EN } from '../seed-en.js';
import { GUIDES_EN } from '../guides-en.js';
import { PHOTOS } from '../photos.js';
import { SEED_RECIPES } from '../seed.js';
import { GUIDE_PHOTOS, SEED_GUIDES } from '../guides-seed.js';
import { UNIT_MODES } from './recipe.js';
import { pageHead } from './parts.js';
import { toast } from '../ui.js';

export const APP_VERSION = '1.2.0';

const THEMES = [
  { id: 'auto', get label() { return L('跟系統', 'Auto'); } },
  { id: 'light', get label() { return L('淺色', 'Light'); } },
  { id: 'dark', get label() { return L('深色', 'Dark'); } },
];
// 語言名永遠用該語言自己寫（English 唔會變「英文」），等人一眼認得。
const LANG_OPTIONS = [{ id: 'auto', get label() { return L('跟系統', 'Auto'); } }, ...LANGS];

function seg(key, options, current) {
  return html`<div class="seg" role="group">
    ${options.map((o) => html`<button type="button" class=${cls('seg-btn', String(current) === String(o.id) && 'on')} data-act="set" data-key=${key} data-value=${o.id} aria-pressed=${String(current) === String(o.id) ? 'true' : 'false'}>${o.label}</button>`)}
  </div>`;
}

const toggle = (key, label) => {
  const on = Boolean(state.settings[key]);
  return html`<button type="button" class=${cls('switch', on && 'on')} role="switch" aria-checked=${on ? 'true' : 'false'} data-act="toggle" data-key=${key} aria-label=${label}><span class="switch-knob"></span></button>`;
};

function row(label, help, control, { id = null } = {}) {
  return html`<div class="set-row" id=${id}>
    <div class="set-text"><p class="set-label">${label}</p>${help ? html`<p class="set-help">${help}</p>` : ''}</div>
    <div class="set-control">${control}</div>
  </div>`;
}

const mb = (n) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : `${Math.max(0.1, n / 1e6).toFixed(1)} MB`);

function storageText() {
  if (!state.persistent) return L('呢個瀏覽模式（例如私密瀏覽）唔可以長期儲存，關咗就會唔見。記得匯出備份。', 'This browsing mode (e.g. private browsing) can’t keep data. It will be gone when you close it, so export a backup.');
  const s = ui.storage;
  if (!s) return L('資料只存喺呢部機，唔會上傳。', 'Your data stays on this device and is never uploaded.');
  const used = s.usage != null ? L(`用咗 ${mb(s.usage)}。`, `Using ${mb(s.usage)}. `) : '';
  return `${used}${s.persisted
    ? L('已經設定長期保存，瀏覽器唔會自動清走。', 'Saved permanently, so the browser won’t clear it.')
    : L('資料存喺呢部機；空間唔夠時瀏覽器有機會清走，建議間中匯出備份。', 'Data is stored on this device. The browser may clear it if space runs low, so export a backup now and then.')}`;
}

function loadStorage() {
  if (ui.storage !== undefined || !navigator.storage) return;
  ui.storage = null;
  Promise.all([navigator.storage.estimate?.().catch(() => ({})) || {}, navigator.storage.persisted?.().catch(() => false) || false]).then(([est, persisted]) => {
    ui.storage = { usage: est?.usage ?? null, persisted: Boolean(persisted) };
    rerender();
  });
}

function notifyControl() {
  if (typeof Notification === 'undefined') return html`<span class="muted">${L('呢個瀏覽器唔支援', 'Not supported in this browser')}</span>`;
  if (Notification.permission === 'granted') return html`<span class="set-ok">${icon('check')}${L('已開', 'On')}</span>`;
  if (Notification.permission === 'denied') return html`<span class="muted">${L('已封鎖，要喺瀏覽器設定開返', 'Blocked. Turn it back on in browser settings.')}</span>`;
  return html`<button type="button" class="btn btn-ghost" data-act="notify">${icon('bell')}<span>${L('開通知', 'Turn on')}</span></button>`;
}

function installBlock() {
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  if (standalone) return html`<p class="set-ok">${icon('check')}${L('已經安裝咗，可以喺主畫面直接開。', 'Installed. Open it straight from your home screen.')}</p>`;
  if (isEn()) {
    return html`${ui.installPrompt ? html`<button type="button" class="btn btn-primary" data-act="install">${icon('download')}<span>Install on this device</span></button>` : ''}
    <ul class="install-steps">
      <li><strong>iPhone / iPad (Safari)</strong>: tap “Share” ${icon('share')} at the bottom, then “Add to Home Screen”.</li>
      <li><strong>Android (Chrome)</strong>: tap “⋮” at the top right, then “Install app” or “Add to Home screen”.</li>
      <li><strong>Computer (Chrome / Edge)</strong>: click the install icon at the right of the address bar.</li>
    </ul>
    <p class="set-help">Once installed it works offline, and timers can alert you in the background.</p>`;
  }
  return html`${ui.installPrompt ? html`<button type="button" class="btn btn-primary" data-act="install">${icon('download')}<span>安裝到呢部機</span></button>` : ''}
    <ul class="install-tips">
      <li><strong>iPhone／iPad（Safari）</strong>：撳底部「分享」${icon('share')}，再揀「加至主畫面」。</li>
      <li><strong>Android（Chrome）</strong>：撳右上角「⋮」，再揀「安裝應用程式」或「加至主畫面」。</li>
      <li><strong>電腦（Chrome／Edge）</strong>：撳網址列右邊嘅安裝圖示。</li>
    </ul>
    <p class="set-help">裝咗之後冇網都開到，計時器亦可以喺背景提你。</p>`;
}

function credits() {
  const recipes = SEED_RECIPES.map((r) => ({ title: L(r.title, RECIPES_EN[r.seed]?.title || r.title), p: PHOTOS[r.seed] })).filter((x) => x.p && x.p.source);
  const guides = SEED_GUIDES.map((g) => ({ title: L(g.name, GUIDES_EN[g.seed]?.name || g.name), p: GUIDE_PHOTOS[g.seed] })).filter((x) => x.p && x.p.source);
  const line = (x) => html`<li><span class="credit-title">${x.title}</span>${L('：', ': ')}<a href=${x.p.source} target="_blank" rel="noopener">${x.p.author}</a>${L('／', ' / ')}<a href=${x.p.licenseUrl} target="_blank" rel="noopener">${x.p.license}</a></li>`;
  return html`<details class="credits">
    <summary>${L(`相片出處（${recipes.length + guides.length} 張來自 Wikimedia Commons）`, `Photo credits (${recipes.length + guides.length} from Wikimedia Commons)`)}</summary>
    <p class="set-help">${L('以下相片用開放授權，已經裁切同縮細。其餘相片由用戶提供。', 'These photos are openly licensed and have been cropped and resized. Other photos were provided by the user.')}</p>
    <ul>${recipes.map(line)}${guides.map(line)}</ul>
  </details>`;
}

export default {
  title: () => L('設定', 'Settings'),
  enter(route) {
    if (route.query.focus) setTimeout(() => document.getElementById(route.query.focus)?.scrollIntoView({ block: 'start' }), 160);
  },
  render() {
    loadStorage();
    const s = state.settings;
    return html`<div class="settings narrow">
      ${pageHead(L('設定', 'Settings'), { sub: L('只會改呢部機嘅設定', 'Only changes this device') })}

      <section class="set-group" aria-labelledby="s-look">
        <h2 class="set-title" id="s-look">${L('外觀同語言', 'Look & language')}</h2>
        ${row(L('語言', 'Language'), L('「跟系統」會跟瀏覽器語言。简体中文用普通話用字，由繁體自動轉換。', '“Auto” follows your browser. Simplified Chinese uses Mandarin wording, converted automatically from Traditional.'), seg('lang', LANG_OPTIONS, s.lang), { id: 'lang' })}
        ${row(L('顏色', 'Colour'), L('揀「跟系統」，夜晚會自動轉深色。', 'With “Auto”, it switches to dark at night.'), seg('theme', THEMES, s.theme))}
      </section>

      <section class="set-group" aria-labelledby="s-cook">
        <h2 class="set-title" id="s-cook">${L('煮食', 'Cooking')}</h2>
        ${row(L('重量單位', 'Weight units'), L('「斤兩」用港式：1 斤 = 600 克，1 兩 = 37.5 克。', '“Catty” uses Hong Kong units: 1 catty = 600 g, 1 tael = 37.5 g.'), seg('units', UNIT_MODES, s.units))}
        ${row(L('星期由邊日開始', 'Week starts on'), L('影響餐單點樣排。', 'Changes how the meal plan is laid out.'), seg('weekStartsOn', [{ id: 1, label: L('星期一', 'Monday') }, { id: 0, label: L('星期日', 'Sunday') }], s.weekStartsOn))}
        ${row(L('煮食模式螢幕長開', 'Keep screen on in cook mode'), L('開住煮食模式時，螢幕唔會自己熄。', 'The screen won’t turn off while cook mode is open.'), toggle('keepAwake', L('煮食模式螢幕長開', 'Keep screen on in cook mode')))}
        ${row(L('計時器響聲', 'Timer sound'), L('時間到會響同震；熄咗就淨係震。', 'Rings and vibrates when time’s up. Off means vibrate only.'), toggle('sound', L('計時器響聲', 'Timer sound')))}
        ${row(L('通知', 'Notifications'), L('App 喺背景時，計時完都會提你。', 'Get timer alerts even when the app is in the background.'), notifyControl())}
      </section>

      <section class="set-group" id="pantry" aria-labelledby="s-pantry">
        <h2 class="set-title" id="s-pantry">${L('常備材料', 'Pantry')}</h2>
        <p class="set-help">${L('屋企一定有嘅嘢（鹽、糖、生抽…），加入買餸清單時會略過。', 'Things you always have at home (salt, sugar, soy sauce…). They’re skipped when adding to the shopping list.')}</p>
        <ul class="pantry-chips">
          ${s.pantry.map((p) => html`<li data-key=${`pt-${p}`}><span class="chip">${pantryLabel(p)}<button type="button" class="chip-x" data-act="pantry-remove" data-name=${p} aria-label=${L(`移除「${p}」`, `Remove “${pantryLabel(p)}”`)}>${icon('close')}</button></span></li>`)}
        </ul>
        <form class="inline-form" data-submit="pantry-add" autocomplete="off">
          <label class="sr-only" for="pantry-input">${L('加常備材料', 'Add a pantry item')}</label>
          <input class="input" id="pantry-input" name="name" maxlength="20" placeholder=${L('例如：蠔油', 'e.g. oyster sauce')}>
          <button type="submit" class="btn btn-ghost">${icon('plus')}<span>${L('加入', 'Add')}</span></button>
        </form>
        ${row(L('常備材料都加入清單', 'Add pantry items too'), L('開咗之後，鹽、糖呢啲都會照加。', 'When on, salt, sugar and the like are added as well.'), toggle('includePantry', L('常備材料都加入清單', 'Add pantry items too')))}
        <button type="button" class="link-btn" data-act="pantry-reset">${L('還原預設常備材料', 'Reset pantry to defaults')}</button>
      </section>

      <section class="set-group" aria-labelledby="s-data">
        <h2 class="set-title" id="s-data">${L('資料同備份', 'Data & backup')}</h2>
        <p class="set-help">${storageText()}</p>
        <div class="btn-row">
          <button type="button" class="btn btn-primary" data-act="export-backup">${icon('download')}<span>${L('匯出備份', 'Export backup')}</span></button>
          <button type="button" class="btn btn-ghost" data-act="import-backup">${icon('upload')}<span>${L('匯入備份', 'Import backup')}</span></button>
        </div>
        <p class="set-help">${L('備份包括食譜、自己影嘅相、食材筆記、餐單、買餸清單同設定。換機或者清瀏覽器資料之前記得匯出。', 'A backup includes recipes, your own photos, cut notes, meal plan, shopping list and settings. Export one before changing phones or clearing browser data.')}</p>
        ${row(L('還原示範食譜', 'Restore sample recipes'), L('刪咗嘅內建食譜會加返；你改過嘅唔會變。', 'Brings back deleted built-in recipes. Your edits stay as they are.'), html`<button type="button" class="btn btn-ghost" data-act="restore-seeds">${L('還原', 'Restore')}</button>`)}
        ${row(L('還原內建食材筆記', 'Restore built-in notes'), L('刪咗嘅內建筆記會加返；你改過嘅唔會變。', 'Brings back deleted built-in cut notes. Your edits stay as they are.'), html`<button type="button" class="btn btn-ghost" data-act="restore-guides">${L('還原', 'Restore')}</button>`)}
      </section>

      <section class="set-group" aria-labelledby="s-install">
        <h2 class="set-title" id="s-install">${L('安裝到手機或電腦', 'Install on your phone or computer')}</h2>
        ${installBlock()}
      </section>

      <section class="set-group" aria-labelledby="s-about">
        <h2 class="set-title" id="s-about">${L('關於', 'About')}</h2>
        <p>${L(`煮意 ${APP_VERSION}。所有資料只存喺你部機，唔會上傳去任何地方。`, `煮意 ${APP_VERSION}. All your data stays on your device and is never uploaded anywhere.`)}</p>
        ${credits()}
      </section>
    </div>`;
  },
  actions: {
    set({ key, value }) {
      if (key === 'weekStartsOn') updateSettings({ weekStartsOn: Number(value) === 0 ? 0 : 1 });
      else if (key === 'theme' && THEMES.some((t) => t.id === value)) updateSettings({ theme: value });
      else if (key === 'units' && UNIT_MODES.some((u) => u.id === value)) updateSettings({ units: value });
      else if (key === 'lang' && LANG_OPTIONS.some((x) => x.id === value)) updateSettings({ lang: value });
    },
    toggle({ key }) {
      if (!['keepAwake', 'sound', 'includePantry'].includes(key)) return;
      updateSettings({ [key]: !state.settings[key] });
    },
    async notify() {
      try {
        const res = await Notification.requestPermission();
        toast(res === 'granted' ? L('已開通知', 'Notifications on') : L('冇開到通知。', 'Notifications weren’t turned on.'));
      } catch {
        toast(L('開唔到通知。', 'Couldn’t turn on notifications.'));
      }
      rerender();
    },
    async install() {
      const p = ui.installPrompt;
      if (!p) return;
      ui.installPrompt = null;
      await p.prompt();
      rerender();
    },
    'pantry-remove'({ name }) {
      updateSettings({ pantry: state.settings.pantry.filter((x) => x !== name) });
      toast(L(`已移除「${name}」`, `Removed “${pantryLabel(name)}”`), { action: { label: L('復原', 'Undo'), run: () => updateSettings({ pantry: [...state.settings.pantry, name] }) } });
    },
    'pantry-reset'() {
      updateSettings({ pantry: [...DEFAULT_PANTRY] });
      toast(L('已還原預設常備材料', 'Pantry reset to defaults'));
    },
    async 'export-backup'() {
      const data = await exportBackup();
      const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = L(`煮意備份-${today()}.json`, `recipes-backup-${today()}.json`);
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      toast(L(`已下載備份（${data.recipes.length} 個食譜）`, `Backup downloaded (${data.recipes.length} recipes)`));
    },
    'import-backup'() {
      const input = document.getElementById('backup-input');
      if (!input) return;
      input.value = '';
      input.onchange = async () => {
        const file = input.files?.[0];
        if (!file) return;
        if (file.size > 80e6) {
          toast(L('呢個檔案太大，唔似係「煮意」嘅備份。', 'That file is too big to be a 煮意 backup.'));
          return;
        }
        let data;
        try {
          data = JSON.parse(await file.text());
        } catch {
          toast(L('讀唔到呢個檔案，請揀「煮意」匯出嘅 .json 備份。', 'Couldn’t read that file. Pick a .json backup exported from 煮意.'));
          return;
        }
        const res = readBackup(data);
        if (!res.ok) {
          toast(res.error);
          return;
        }
        ui.sheet = { kind: 'import', data, counts: { recipes: res.recipes.length, guides: res.guides ? res.guides.length : 0, plan: res.plan.length, shopping: res.shopping.length } };
        rerender();
      };
      input.click();
    },
    async 'restore-seeds'() {
      const n = await restoreSeeds();
      toast(n ? L(`已加返 ${n} 個示範食譜`, `Restored ${n} sample recipe${n === 1 ? '' : 's'}`) : L('示範食譜全部都喺度。', 'All sample recipes are already here.'));
    },
    async 'restore-guides'() {
      const n = await restoreSeedGuides();
      toast(n ? L(`已加返 ${n} 個食材筆記`, `Restored ${n} note${n === 1 ? '' : 's'}`) : L('內建食材筆記全部都喺度。', 'All built-in notes are already here.'));
    },
  },
  submits: {
    'pantry-add'(fd, form) {
      const name = String(fd.get('name') || '').trim().slice(0, 20);
      if (!name) return;
      if (!state.settings.pantry.includes(name)) updateSettings({ pantry: [...state.settings.pantry, name] });
      const input = form.querySelector('input');
      if (input) input.value = '';
      toast(L(`已加入常備材料：${name}`, `Added to pantry: ${name}`));
    },
  },
};
