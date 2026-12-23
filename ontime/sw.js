// Service Worker：快取 App 外殼和字體，讓 App 可以離線開啟。個人紀錄存在 IndexedDB，不在這裡。
// 版本：主.次.修（semver）。主版 2 代表目前這一代；次版延續舊的流水號（原本 v17）。
// 改功能或畫面 → 升次版；只修錯字、註解或微調 → 升修訂版。
// 這個字串也是快取名稱，改了才會讓舊快取失效、使用者拿到新檔。
// 發版要同 js/app.js 嘅 APP_VERSION、package.json 嘅 version 一齊改（tests/r9-sw-cache-cleanup.test.mjs 會核對）。
const VERSION = '2.58.0';
const CACHE = `ontime-${VERSION}`;
const SHELL = [
  './', './index.html', './manifest.webmanifest', './css/app.css',
  './js/theme-boot.js', './js/app.js', './js/store.js', './js/sync.js', './js/legacy.js', './js/backup.js', './js/planning.js', './js/temp-import.js', './js/views/planning.js', './js/actions.js', './js/domain-core.js', './js/record-actions.js', './js/records.js', './js/logic.js', './js/time.js', './js/ui.js',
  './js/views/shared.js', './js/views/today.js', './js/views/hero.js', './js/views/commute-art.js', './js/views/timeline.js', './js/views/week.js',
  './js/views/sleep.js', './js/views/meals.js', './js/views/stats.js', './js/views/settings.js', './js/views/sheet.js',
  './js/ai-owner.js', './js/connect.js', './js/ai-settings.js', './js/ai-auto-prefs.js', './connect.html', './css/ai-consent.css',
  './share-inbox.js', './js/exif.js', './js/meal-photo-share.js',
  './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png',
  './fonts/ibm-plex-sans-latin-400-normal.woff2', './fonts/ibm-plex-sans-latin-500-normal.woff2', './fonts/ibm-plex-sans-latin-600-normal.woff2', './fonts/ibm-plex-sans-latin-700-normal.woff2',
  './fonts/ibm-plex-sans-condensed-latin-500-normal.woff2', './fonts/ibm-plex-sans-condensed-latin-600-normal.woff2', './fonts/ibm-plex-sans-condensed-latin-700-normal.woff2'
];
if (typeof importScripts === 'function') importScripts('share-inbox.js');
const FONT_CACHE = 'ontime-fonts';

self.addEventListener('install', (e) => {
  // cache: 'reload' 繞過瀏覽器的 HTTP 快取，確保新版本裝到的是新檔案。
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))));
});

// 只清 OnTime 自己的舊版快取；同一網域其他 App（例如 commute-log-temp）的快取不要動。
const isOldOntimeCache = (k) => k.startsWith('ontime-') && k !== CACHE && k !== FONT_CACHE && k !== 'ontime-share-inbox';

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter(isOldOntimeCache).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('message', (e) => {
  if (e.data === 'skip-waiting') self.skipWaiting();
  if (e.data === 'get-version' && e.source) e.source.postMessage({ type: 'version', version: VERSION });
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method === 'POST' && self.OnTimeShareInbox
      && req.mode === 'navigate' && req.url === new URL('share-photo', self.registration.scope).href) {
    e.respondWith(self.OnTimeShareInbox.receive(req,self.registration.scope)); return;
  }
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open(FONT_CACHE).then(async (c) => {
      const hit = await c.match(req);
      const net = fetch(req).then((res) => { if (res.ok || res.type === 'opaque') c.put(req, res.clone()); return res; }).catch(() => hit);
      return hit || net;
    }));
    return;
  }
  if (url.origin !== location.origin) return;
  // 外殼：一律用今次安裝嗰套檔案，唔會一半新一半舊（舊版背景更新會將新檔寫入舊快取）。
  // 新檔案靠升 VERSION：新 Service Worker 安裝時整套重新下載，用家撳「更新」就換晒。
  // 唔喺外殼清單嘅檔案行網絡；頁面導覽離線時回到 index.html。
  e.respondWith(caches.open(CACHE).then(async (c) => {
    const hit = await c.match(req, { ignoreSearch: req.mode === 'navigate' });
    if (hit) return hit;
    try { return await fetch(req); } catch { return (await c.match('./index.html')) || Response.error(); }
  }));
});
