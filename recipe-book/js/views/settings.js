// 設定：外觀、單位、煮食、常備材料、備份、安裝、相片出處。
import { html, cls } from '../dom.js';
import { icon } from '../icons.js';
import { ui, rerender } from '../ctx.js';
import { state, updateSettings, exportBackup, restoreSeeds, restoreSeedGuides, today } from '../store.js';
import { readBackup } from '../lib/backup.js';
import { DEFAULT_PANTRY } from '../lib/shopping.js';
import { PHOTOS } from '../photos.js';
import { SEED_RECIPES } from '../seed.js';
import { GUIDE_PHOTOS, SEED_GUIDES } from '../guides-seed.js';
import { UNIT_MODES } from './recipe.js';
import { pageHead } from './parts.js';
import { toast } from '../ui.js';

export const APP_VERSION = '1.0.0';

const THEMES = [
  { id: 'auto', label: '跟系統' },
  { id: 'light', label: '淺色' },
  { id: 'dark', label: '深色' },
];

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
  if (!state.persistent) return '呢個瀏覽模式（例如私密瀏覽）唔可以長期儲存，關咗就會唔見。記得匯出備份。';
  const s = ui.storage;
  if (!s) return '資料只存喺呢部機，唔會上傳。';
  const used = s.usage != null ? `用咗 ${mb(s.usage)}。` : '';
  return `${used}${s.persisted ? '已經設定長期保存，瀏覽器唔會自動清走。' : '資料存喺呢部機；空間唔夠時瀏覽器有機會清走，建議間中匯出備份。'}`;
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
  if (typeof Notification === 'undefined') return html`<span class="muted">呢個瀏覽器唔支援</span>`;
  if (Notification.permission === 'granted') return html`<span class="set-ok">${icon('check')}已開</span>`;
  if (Notification.permission === 'denied') return html`<span class="muted">已封鎖，要喺瀏覽器設定開返</span>`;
  return html`<button type="button" class="btn btn-ghost" data-act="notify">${icon('bell')}<span>開通知</span></button>`;
}

function installBlock() {
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  if (standalone) return html`<p class="set-ok">${icon('check')}已經安裝咗，可以喺主畫面直接開。</p>`;
  return html`${ui.installPrompt ? html`<button type="button" class="btn btn-primary" data-act="install">${icon('download')}<span>安裝到呢部機</span></button>` : ''}
    <ul class="install-tips">
      <li><strong>iPhone／iPad（Safari）</strong>：撳底部「分享」${icon('share')}，再揀「加至主畫面」。</li>
      <li><strong>Android（Chrome）</strong>：撳右上角「⋮」，再揀「安裝應用程式」或「加至主畫面」。</li>
      <li><strong>電腦（Chrome／Edge）</strong>：撳網址列右邊嘅安裝圖示。</li>
    </ul>
    <p class="set-help">裝咗之後冇網都開到，計時器亦可以喺背景提你。</p>`;
}

function credits() {
  const recipes = SEED_RECIPES.map((r) => ({ title: r.title, p: PHOTOS[r.seed] })).filter((x) => x.p && x.p.source);
  const guides = SEED_GUIDES.map((g) => ({ title: g.name, p: GUIDE_PHOTOS[g.seed] })).filter((x) => x.p && x.p.source);
  const line = (x) => html`<li><span class="credit-title">${x.title}</span>：<a href=${x.p.source} target="_blank" rel="noopener">${x.p.author}</a>／<a href=${x.p.licenseUrl} target="_blank" rel="noopener">${x.p.license}</a></li>`;
  return html`<details class="credits">
    <summary>相片出處（${recipes.length + guides.length} 張來自 Wikimedia Commons）</summary>
    <p class="set-help">以下相片用開放授權，已經裁切同縮細。其餘相片由用戶提供。</p>
    <ul>${recipes.map(line)}${guides.map(line)}</ul>
  </details>`;
}

export default {
  title: () => '設定',
  enter(route) {
    if (route.query.focus) setTimeout(() => document.getElementById(route.query.focus)?.scrollIntoView({ block: 'start' }), 160);
  },
  render() {
    loadStorage();
    const s = state.settings;
    return html`<div class="settings narrow">
      ${pageHead('設定', { sub: '只會改呢部機嘅設定' })}

      <section class="set-group" aria-labelledby="s-look">
        <h2 class="set-title" id="s-look">外觀</h2>
        ${row('顏色', '揀「跟系統」，夜晚會自動轉深色。', seg('theme', THEMES, s.theme))}
      </section>

      <section class="set-group" aria-labelledby="s-cook">
        <h2 class="set-title" id="s-cook">煮食</h2>
        ${row('重量單位', '「斤兩」用港式：1 斤 = 600 克，1 兩 = 37.5 克。', seg('units', UNIT_MODES, s.units))}
        ${row('星期由邊日開始', '影響餐單點樣排。', seg('weekStartsOn', [{ id: 1, label: '星期一' }, { id: 0, label: '星期日' }], s.weekStartsOn))}
        ${row('煮食模式螢幕長開', '開住煮食模式時，螢幕唔會自己熄。', toggle('keepAwake', '煮食模式螢幕長開'))}
        ${row('計時器響聲', '時間到會響同震；熄咗就淨係震。', toggle('sound', '計時器響聲'))}
        ${row('通知', 'App 喺背景時，計時完都會提你。', notifyControl())}
      </section>

      <section class="set-group" id="pantry" aria-labelledby="s-pantry">
        <h2 class="set-title" id="s-pantry">常備材料</h2>
        <p class="set-help">屋企一定有嘅嘢（鹽、糖、生抽…），加入買餸清單時會略過。</p>
        <ul class="pantry-chips">
          ${s.pantry.map((p) => html`<li data-key=${`pt-${p}`}><span class="chip">${p}<button type="button" class="chip-x" data-act="pantry-remove" data-name=${p} aria-label=${`移除「${p}」`}>${icon('close')}</button></span></li>`)}
        </ul>
        <form class="inline-form" data-submit="pantry-add" autocomplete="off">
          <label class="sr-only" for="pantry-input">加常備材料</label>
          <input class="input" id="pantry-input" name="name" maxlength="20" placeholder="例如：蠔油">
          <button type="submit" class="btn btn-ghost">${icon('plus')}<span>加入</span></button>
        </form>
        ${row('常備材料都加入清單', '開咗之後，鹽、糖呢啲都會照加。', toggle('includePantry', '常備材料都加入清單'))}
        <button type="button" class="link-btn" data-act="pantry-reset">還原預設常備材料</button>
      </section>

      <section class="set-group" aria-labelledby="s-data">
        <h2 class="set-title" id="s-data">資料同備份</h2>
        <p class="set-help">${storageText()}</p>
        <div class="btn-row">
          <button type="button" class="btn btn-primary" data-act="export-backup">${icon('download')}<span>匯出備份</span></button>
          <button type="button" class="btn btn-ghost" data-act="import-backup">${icon('upload')}<span>匯入備份</span></button>
        </div>
        <p class="set-help">備份包括食譜、自己影嘅相、食材筆記、餐單、買餸清單同設定。換機或者清瀏覽器資料之前記得匯出。</p>
        ${row('還原示範食譜', '刪咗嘅內建食譜會加返；你改過嘅唔會變。', html`<button type="button" class="btn btn-ghost" data-act="restore-seeds">還原</button>`)}
        ${row('還原內建食材筆記', '刪咗嘅內建筆記會加返；你改過嘅唔會變。', html`<button type="button" class="btn btn-ghost" data-act="restore-guides">還原</button>`)}
      </section>

      <section class="set-group" aria-labelledby="s-install">
        <h2 class="set-title" id="s-install">安裝到手機或電腦</h2>
        ${installBlock()}
      </section>

      <section class="set-group" aria-labelledby="s-about">
        <h2 class="set-title" id="s-about">關於</h2>
        <p>煮意 ${APP_VERSION}。所有資料只存喺你部機，唔會上傳去任何地方。</p>
        ${credits()}
      </section>
    </div>`;
  },
  actions: {
    set({ key, value }) {
      if (key === 'weekStartsOn') updateSettings({ weekStartsOn: Number(value) === 0 ? 0 : 1 });
      else if (key === 'theme' && THEMES.some((t) => t.id === value)) updateSettings({ theme: value });
      else if (key === 'units' && UNIT_MODES.some((u) => u.id === value)) updateSettings({ units: value });
    },
    toggle({ key }) {
      if (!['keepAwake', 'sound', 'includePantry'].includes(key)) return;
      updateSettings({ [key]: !state.settings[key] });
    },
    async notify() {
      try {
        const res = await Notification.requestPermission();
        toast(res === 'granted' ? '已開通知' : '冇開到通知。');
      } catch {
        toast('開唔到通知。');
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
      toast(`已移除「${name}」`, { action: { label: '復原', run: () => updateSettings({ pantry: [...state.settings.pantry, name] }) } });
    },
    'pantry-reset'() {
      updateSettings({ pantry: [...DEFAULT_PANTRY] });
      toast('已還原預設常備材料');
    },
    async 'export-backup'() {
      const data = await exportBackup();
      const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `煮意備份-${today()}.json`;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      toast(`已下載備份（${data.recipes.length} 個食譜）`);
    },
    'import-backup'() {
      const input = document.getElementById('backup-input');
      if (!input) return;
      input.value = '';
      input.onchange = async () => {
        const file = input.files?.[0];
        if (!file) return;
        if (file.size > 80e6) {
          toast('個檔案太大，唔似係「煮意」嘅備份。');
          return;
        }
        let data;
        try {
          data = JSON.parse(await file.text());
        } catch {
          toast('讀唔到呢個檔案，請揀「煮意」匯出嘅 .json 備份。');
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
      toast(n ? `已加返 ${n} 個示範食譜` : '示範食譜全部都喺度。');
    },
    async 'restore-guides'() {
      const n = await restoreSeedGuides();
      toast(n ? `已加返 ${n} 個食材筆記` : '內建食材筆記全部都喺度。');
    },
  },
  submits: {
    'pantry-add'(fd, form) {
      const name = String(fd.get('name') || '').trim().slice(0, 20);
      if (!name) return;
      if (!state.settings.pantry.includes(name)) updateSettings({ pantry: [...state.settings.pantry, name] });
      const input = form.querySelector('input');
      if (input) input.value = '';
      toast(`已加入常備材料：${name}`);
    },
  },
};
