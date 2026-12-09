const VERSION = '1.1.0';
const CACHE = 'washing-guide-' + VERSION;
const PHOTOS = ['tee','tee-print','jeans','undies','socks','towels','sport','leggings','heattech','wool','cashmere','lace','silk','hosiery','down','sequin','leather','x-basket','x-detergent','x-pegs','x-balls','x-label','x-machine'].map(p => './photos/' + p + '.webp');
const SHELL = ['./','./index.html','./manifest.webmanifest','./icons/icon.svg','./icons/icon-192.png','./icons/icon-512.png', ...PHOTOS];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u,{cache:'reload'}))))));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('washing-guide-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const u = new URL(e.request.url);
  if (u.origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async c => {
    const hit = await c.match(e.request,{ignoreSearch:e.request.mode==='navigate'});
    const net = fetch(e.request).then(r => { if (r.ok) c.put(e.request,r.clone()); return r; });
    if (hit) { net.catch(()=>{}); return hit; }
    try { return await net; } catch { return (await c.match('./index.html')) || Response.error(); }
  }));
});
