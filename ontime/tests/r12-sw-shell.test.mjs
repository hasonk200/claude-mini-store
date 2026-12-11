// R12：Service Worker 外殼一律用安裝嗰陣下載嗰套檔案，唔會喺背景將新檔寫入舊版快取（2026-12 健檢 B10）。
// 執行：npm test
import './_tz.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import vm from 'node:vm';

const src = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');

function loadSW({ cached = {}, online = true } = {}) {
  const listeners = {};
  const puts = [];
  const fetched = [];
  const cache = {
    match: async (req) => cached[typeof req === 'string' ? req : new URL(req.url).pathname] || undefined,
    put: async (req) => { puts.push(req.url || req); },
    addAll: async () => {}
  };
  const ctx = {
    self: { addEventListener: (type, fn) => { listeners[type] = fn; }, clients: { claim: async () => {} } },
    caches: { open: async () => cache, keys: async () => [], delete: async () => true },
    location: { origin: 'https://example.test' },
    URL,
    Request: class { constructor(u) { this.url = u; } },
    Response: { error: () => 'error-response' },
    fetch: async (req) => { fetched.push(req.url); if (!online) throw new Error('offline'); return { ok: true, clone() { return this; }, body: 'network' }; }
  };
  vm.runInNewContext(src, ctx);
  return { listeners, puts, fetched };
}

async function respond(sw, url, mode = 'no-cors') {
  let res;
  sw.listeners.fetch({ request: { method: 'GET', url, mode }, respondWith: (p) => { res = p; } });
  return res;
}

test('外殼檔案有快取：直接用快取，唔會背景下載再寫入（避免新舊混埋）', async () => {
  const sw = loadSW({ cached: { '/js/app.js': 'cached-app' } });
  const res = await respond(sw, 'https://example.test/js/app.js');
  assert.equal(res, 'cached-app');
  assert.deepEqual(sw.fetched, [], '唔使上網');
  assert.deepEqual(sw.puts, [], '唔會寫快取');
});

test('唔喺快取嘅檔案：用網絡，唔寫入外殼快取；離線導覽返 index.html', async () => {
  const sw = loadSW({ cached: { './index.html': 'cached-index' } });
  const res = await respond(sw, 'https://example.test/tests/hero-gallery.html');
  assert.equal(res.body, 'network');
  assert.deepEqual(sw.puts, []);
  const off = loadSW({ cached: { './index.html': 'cached-index' }, online: false });
  assert.equal(await respond(off, 'https://example.test/somewhere', 'navigate'), 'cached-index');
});

test('外殼清單入面每個檔案都存在，js 資料夾每個檔案都有入清單（唔係離線會開唔到）', () => {
  const shell = [...src.matchAll(/'\.\/([^']*)'/g)].map((m) => m[1]).filter(Boolean);
  for (const f of shell) assert.ok(existsSync(new URL(`../${f}`, import.meta.url)), `外殼缺檔案：${f}`);
  for (const dir of ['js', 'js/views']) {
    for (const f of readdirSync(new URL(`../${dir}/`, import.meta.url)).filter((x) => x.endsWith('.js'))) {
      assert.ok(shell.includes(`${dir}/${f}`), `${dir}/${f} 未加入 sw.js 嘅外殼清單`);
    }
  }
});

