// 計時器：可以同時開幾個；關咗 App 再開都記得；時間到有聲、有震、有通知。
// 計時條自己畫自己（#timers），唔會令成個畫面每秒重畫。
import { html, morph, cls } from './dom.js';
import { icon } from './icons.js';
import { formatClock, formatDuration } from './lib/steps.js';
import { announce, buzz, toast } from './ui.js';
import { L, toOut } from './i18n.js';

const KEY = 'recipe-book:timers';
const MAX = 8;

let timers = load();
let tick = null;
let audio = null;
let ringing = null;
const listeners = new Set();
let options = { sound: true, onOpen: null };

function load() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(list) ? list.filter((t) => t && typeof t.id === 'string' && Number.isFinite(t.total)).slice(0, MAX) : [];
  } catch {
    return [];
  }
}

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(timers));
  } catch {
    /* 私密模式 */
  }
}

function changed() {
  save();
  draw();
  schedule();
  for (const fn of listeners) fn();
}

export const onTimersChange = (fn) => (listeners.add(fn), () => listeners.delete(fn));
export const allTimers = () => timers.slice();
export const timerFor = (recipeId, label) => timers.find((t) => t.recipeId === recipeId && t.label === label) || null;

export function configureTimers(opts) {
  options = { ...options, ...opts };
}

const leftMs = (t, now = Date.now()) => (t.state === 'running' ? Math.max(0, t.endsAt - now) : t.state === 'paused' ? t.left : 0);

// ---------- 聲 ----------

function ensureAudio() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!audio) audio = new Ctx();
    if (audio.state === 'suspended') audio.resume().catch(() => {});
    return audio;
  } catch {
    return null;
  }
}

function beep(ctx, at, freq, len = 0.18) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = 'sine';
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(0.35, at + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, at + len);
  o.connect(g).connect(ctx.destination);
  o.start(at);
  o.stop(at + len + 0.02);
}

function ring() {
  if (ringing) return;
  const started = Date.now();
  const once = () => {
    if (options.sound) {
      const ctx = ensureAudio();
      if (ctx) {
        const t = ctx.currentTime + 0.02;
        beep(ctx, t, 880);
        beep(ctx, t + 0.22, 660);
        beep(ctx, t + 0.44, 880);
      }
    }
    buzz([220, 120, 220]);
    // 響一分鐘就停（計時條仍然顯示「時間到」）
    if (Date.now() - started > 60000) stopRing();
  };
  once();
  ringing = setInterval(once, 1600);
  flashTitle(true);
}

function stopRing() {
  clearInterval(ringing);
  ringing = null;
  flashTitle(false);
}

let titleTimer = null;
let savedTitle = '';
function flashTitle(on) {
  clearInterval(titleTimer);
  if (!on) {
    if (savedTitle) document.title = savedTitle;
    savedTitle = '';
    return;
  }
  savedTitle = savedTitle || document.title;
  let flip = false;
  titleTimer = setInterval(() => {
    flip = !flip;
    document.title = flip ? toOut(L('⏰ 時間到！', '⏰ Time’s up!')) : savedTitle;
  }, 1000);
}

async function notify(t) {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  const title = toOut(L(`時間到：${t.label}`, `Time’s up: ${t.label}`));
  const body = toOut(t.recipeTitle ? `${t.recipeTitle}` : L('計時完成', 'Timer finished'));
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) {
      await reg.showNotification(title, { body, tag: `timer-${t.id}`, renotify: true, requireInteraction: true, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', data: { url: t.recipeId ? `#/cook/${t.recipeId}` : '#/' } });
      return;
    }
  } catch {
    /* 用下面嘅方法 */
  }
  try {
    new Notification(title, { body, tag: `timer-${t.id}` });
  } catch {
    /* 手機瀏覽器要經 service worker */
  }
}

// ---------- 計時 ----------

function schedule() {
  const running = timers.some((t) => t.state === 'running');
  if (running && !tick) tick = setInterval(step, 250);
  if (!running && tick) {
    clearInterval(tick);
    tick = null;
  }
}

function step() {
  const now = Date.now();
  let finished = false;
  for (const t of timers) {
    if (t.state === 'running' && t.endsAt <= now) {
      t.state = 'done';
      t.doneAt = now;
      finished = true;
      announce(L(`時間到：${t.label}`, `Time’s up: ${t.label}`));
      notify(t);
    }
  }
  if (finished) {
    ring();
    changed();
  } else draw();
}

/** 開一個新計時器（如果同一個食譜同一個步驟已經有，就唔重複開）。 */
export function startTimer({ seconds, label, recipeId = null, recipeTitle = '' }) {
  ensureAudio(); // 要喺撳掣嗰下開聲音，iPhone 先肯出聲
  const existing = timerFor(recipeId, label);
  if (existing && existing.state !== 'done') {
    toast(L(`「${label}」已經喺度計緊`, `“${label}” is already running`));
    return existing;
  }
  if (existing) timers = timers.filter((t) => t !== existing);
  if (timers.length >= MAX) {
    toast(L('最多同時開 8 個計時器，請先停咗其中一個。', 'You can run up to 8 timers. Stop one first.'));
    return null;
  }
  const t = {
    id: `t_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    label,
    recipeId,
    recipeTitle,
    total: seconds,
    endsAt: Date.now() + seconds * 1000,
    left: seconds * 1000,
    state: 'running',
  };
  timers = [...timers, t];
  changed();
  buzz(10);
  maybeAskNotifications();
  return t;
}

let askedNotify = false;
function maybeAskNotifications() {
  if (askedNotify || typeof Notification === 'undefined' || Notification.permission !== 'default') return;
  askedNotify = true;
  toast(L('已開始計時。想喺 App 喺背景時都收到提示？', 'Timer started. Want an alert even when the app is in the background?'), {
    action: {
      label: L('開通知', 'Turn on'),
      run: () => Notification.requestPermission().catch(() => {}),
    },
    duration: 9000,
  });
}

function toggle(id) {
  const t = timers.find((x) => x.id === id);
  if (!t) return;
  if (t.state === 'running') {
    t.left = Math.max(0, t.endsAt - Date.now());
    t.state = 'paused';
  } else if (t.state === 'paused') {
    t.endsAt = Date.now() + t.left;
    t.state = 'running';
  }
  changed();
}

function addMinute(id) {
  const t = timers.find((x) => x.id === id);
  if (!t) return;
  if (t.state === 'running') t.endsAt += 60000;
  else if (t.state === 'paused') t.left += 60000;
  else {
    t.state = 'running';
    t.endsAt = Date.now() + 60000;
    if (!timers.some((x) => x.state === 'done')) stopRing();
  }
  t.total += 60;
  changed();
}

export function removeTimer(id) {
  timers = timers.filter((x) => x.id !== id);
  if (!timers.some((x) => x.state === 'done')) stopRing();
  changed();
}

// ---------- 畫面 ----------

function draw() {
  const host = document.getElementById('timers');
  if (!host) return;
  const now = Date.now();
  host.classList.toggle('has-timers', timers.length > 0);
  morph(
    host,
    timers.length
      ? html`<h2 class="sr-only">${L('計時器', 'Timers')}</h2>
          ${timers.map((t) => {
            const left = leftMs(t, now);
            const done = t.state === 'done';
            const pct = t.total ? Math.min(100, Math.max(0, 100 - (left / (t.total * 1000)) * 100)) : 100;
            return html`<div class=${cls('timer', done && 'is-done', t.state === 'paused' && 'is-paused')} data-key=${`t-${t.id}`} style=${`--p:${pct.toFixed(1)}%`}>
              <button type="button" class="timer-main" data-timer-act="open" data-id=${t.id} aria-label=${L(
                `${t.label}${t.recipeTitle ? `（${t.recipeTitle}）` : ''}：${done ? '時間到' : `仲有 ${formatDuration(Math.ceil(left / 1000))}`}`,
                `${t.label}${t.recipeTitle ? ` (${t.recipeTitle})` : ''}: ${done ? 'time’s up' : `${formatDuration(Math.ceil(left / 1000))} left`}`,
              )}>
                <span class="timer-time">${done ? L('時間到！', 'Done!') : formatClock(left)}</span>
                <span class="timer-label">${t.label}${t.recipeTitle ? html`<span class="timer-recipe">・${t.recipeTitle}</span>` : ''}</span>
              </button>
              ${done
                ? html`<button type="button" class="timer-btn timer-ok" data-timer-act="remove" data-id=${t.id}>${L('知道', 'OK')}</button>
                    <button type="button" class="timer-btn" data-timer-act="add" data-id=${t.id} aria-label=${L('再加 1 分鐘', 'Add 1 more minute')}>＋1</button>`
                : html`<button type="button" class="timer-btn" data-timer-act="toggle" data-id=${t.id} aria-label=${t.state === 'running' ? L('暫停', 'Pause') : L('繼續', 'Resume')}>${icon(t.state === 'running' ? 'pause' : 'play')}</button>
                    <button type="button" class="timer-btn" data-timer-act="add" data-id=${t.id} aria-label=${L('加 1 分鐘', 'Add 1 minute')}>＋1</button>
                    <button type="button" class="timer-btn" data-timer-act="remove" data-id=${t.id} aria-label=${L('取消計時', 'Cancel timer')}>${icon('close')}</button>`}
            </div>`;
          })}`
      : '',
  );
  // 計時條有幾高：等內容、浮動按鈕同提示可以讓位
  const h = timers.length ? `${host.offsetHeight + 10}px` : '0px';
  if (h !== lastHeight) {
    lastHeight = h;
    document.documentElement.style.setProperty('--timers-h', h);
  }
}
let lastHeight = '';

export function initTimers() {
  // 關咗 App 期間完咗嘅：十分鐘內完嘅照響，好耐之前嘅就靜靜雞標示完成。
  const now = Date.now();
  let lateRing = false;
  for (const t of timers) {
    if (t.state === 'running' && t.endsAt <= now) {
      t.state = 'done';
      t.doneAt = t.endsAt;
      if (now - t.endsAt < 10 * 60000) lateRing = true;
    }
  }
  document.getElementById('timers')?.addEventListener('click', (e) => {
    const b = e.target.closest('[data-timer-act]');
    if (!b) return;
    const id = b.dataset.id;
    const act = b.dataset.timerAct;
    if (act === 'toggle') toggle(id);
    else if (act === 'add') addMinute(id);
    else if (act === 'remove') removeTimer(id);
    else if (act === 'open') {
      const t = timers.find((x) => x.id === id);
      if (t?.state === 'done') stopRing();
      options.onOpen?.(t);
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) step();
  });
  changed();
  if (lateRing) ring();
}

/** 測試／除錯用：而家幾多個計時器喺度行。 */
export const runningCount = () => timers.filter((t) => t.state === 'running').length;
