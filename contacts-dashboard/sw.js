// Service Worker：快取 App 外殼同字體，冇網都開到。聯絡人資料存喺 IndexedDB，唔喺呢度。
// 版本：改功能或者畫面升次版；只修錯字、註解升修訂版。呢個字串亦係快取名，改咗舊快取先會清走。
const VERSION = '1.0.0';
const CACHE = `contacts-dashboard-${VERSION}`;
const FONT_CACHE = 'contacts-dashboard-fonts';
const SHELL = [
  './', './index.html', './manifest.webmanifest', './css/app.css',
  './js/app.js', './js/store.js', './js/model.js', './js/logic.js', './js/actions.js', './js/ui.js', './js/icons.js',
  './js/forms.js', './js/files.js', './js/vcard.js', './js/csv.js', './js/demo.js',
  './js/views/overview.js', './js/views/people.js', './js/views/follow.js', './js/views/manage.js',
  './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  // cache: 'reload' 繞過瀏覽器嘅 HTTP 快取，確保裝到新檔
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))));
});

// 只清自己嘅舊快取；同一個網域其他 App 嘅快取唔好郁
const isOld = (k) => k.startsWith('contacts-dashboard-') && k !== CACHE && k !== FONT_CACHE;
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter(isOld).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('message', (e) => {
  if (e.data === 'skip-waiting') self.skipWaiting();
  if (e.data === 'get-version' && e.source) e.source.postMessage({ type: 'version', version: VERSION });
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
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
  // 外殼：先用快取，背景更新；離線開頁就用返 index.html
  e.respondWith(caches.open(CACHE).then(async (c) => {
    const hit = await c.match(req, { ignoreSearch: req.mode === 'navigate' });
    const net = fetch(req).then((res) => { if (res.ok) c.put(req, res.clone()); return res; });
    if (hit) { net.catch(() => {}); return hit; }
    try { return await net; } catch { return (await c.match('./index.html')) || Response.error(); }
  }));
});
