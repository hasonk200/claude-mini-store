// Service worker：快取 App 外殼、字體同相片，冇網都開到。食譜資料存喺 IndexedDB，唔喺呢度。
// 版本：主.次.修。改功能或者畫面 → 升次版；只係修錯字或者微調 → 升修訂版。
// 呢個字串都係快取名，改咗先會令舊快取失效，用家先拎到新檔。記得同 js/views/settings.js 嘅 APP_VERSION 一齊改。
const VERSION = '1.2.0';
const CACHE = `recipe-book-${VERSION}`;
const FONT_CACHE = 'recipe-book-fonts';
const PHOTO_CACHE = 'recipe-book-photos';
const SHELL = [
  './', './index.html', './manifest.webmanifest', './css/app.css', './js/app.js', './js/ctx.js', './js/db.js', './js/dom.js',
  './js/guides-en.js', './js/guides-seed.js', './js/i18n.js', './js/icons.js', './js/l10n.js', './js/photos.js', './js/router.js',
  './js/seed-en.js', './js/seed.js', './js/store.js', './js/timers.js',
  './js/ui.js', './js/lib/backup.js', './js/lib/dates.js', './js/lib/guides.js', './js/lib/hans.js', './js/lib/ingredients.js', './js/lib/mandarin.js', './js/lib/markdown.js',
  './js/lib/recipe.js', './js/lib/search.js', './js/lib/share.js', './js/lib/shopping.js', './js/lib/steps.js', './js/lib/text.js',
  './js/views/cook.js', './js/views/editor.js', './js/views/guides.js', './js/views/library.js', './js/views/parts.js',
  './js/views/plan.js', './js/views/recipe.js', './js/views/settings.js', './js/views/share.js', './js/views/sheets.js',
  './js/views/shopping.js', './js/views/today.js', './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png',
  './icons/icon-maskable-512.png', './icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  // cache: 'reload' 繞過瀏覽器嘅 HTTP 快取，確保裝到嘅係新檔。
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))));
});

// 只清「煮意」自己嘅舊版快取；同一個網域其他 App（例如 ontime）嘅快取唔好郁。
const isOldCache = (k) => k.startsWith('recipe-book-') && ![CACHE, FONT_CACHE, PHOTO_CACHE].includes(k);

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter(isOldCache).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (e) => {
  if (e.data === 'skip-waiting') self.skipWaiting();
  if (e.data === 'get-version' && e.source) e.source.postMessage({ type: 'version', version: VERSION });
});

// 先用快取，背景再攞新嘅（字體同相片唔會成日變）。
async function cacheFirst(cacheName, req) {
  const c = await caches.open(cacheName);
  const hit = await c.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === 'opaque') c.put(req, res.clone());
  return res;
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(
      caches.open(FONT_CACHE).then(async (c) => {
        const hit = await c.match(req);
        const net = fetch(req)
          .then((res) => {
            if (res.ok || res.type === 'opaque') c.put(req, res.clone());
            return res;
          })
          .catch(() => hit || Response.error());
        return hit || net;
      }),
    );
    return;
  }
  if (url.origin !== location.origin) return;
  const scope = new URL(self.registration.scope);
  if (!url.pathname.startsWith(scope.pathname)) return;
  if (url.pathname.startsWith(`${scope.pathname}photos/`)) {
    e.respondWith(cacheFirst(PHOTO_CACHE, req).catch(() => Response.error()));
    return;
  }
  // 外殼：先用快取，背景更新；離線開頁就返去 index.html。
  e.respondWith(
    caches.open(CACHE).then(async (c) => {
      const hit = await c.match(req, { ignoreSearch: req.mode === 'navigate' });
      const net = fetch(req).then((res) => {
        if (res.ok && res.type === 'basic') c.put(req, res.clone());
        return res;
      });
      if (hit) {
        e.waitUntil(net.then(() => {}, () => {}));
        return hit;
      }
      try {
        return await net;
      } catch {
        if (req.mode === 'navigate') return (await c.match('./index.html')) || Response.error();
        return Response.error();
      }
    }),
  );
});

// 撳計時器通知：返去已經開咗嘅 App（去返煮緊嗰個食譜），冇開就開一個新視窗。
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const hash = typeof e.notification.data?.url === 'string' && e.notification.data.url.startsWith('#/') ? e.notification.data.url : '#/';
  e.waitUntil(
    (async () => {
      const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const mine = list.find((c) => c.url.startsWith(self.registration.scope));
      if (mine) {
        await mine.focus();
        mine.postMessage({ type: 'open', url: hash });
        return;
      }
      await self.clients.openWindow(`${self.registration.scope}${hash}`);
    })(),
  );
});
