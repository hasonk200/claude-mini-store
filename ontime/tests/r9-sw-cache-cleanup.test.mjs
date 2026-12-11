// R9：Service Worker 啟用新版時，只清 OnTime 自己的舊快取，不刪同網域其他 App 的快取。
// 執行：npm test（時區已由 tests/_tz.mjs 統一設定）
import './_tz.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const src = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');

function loadSW(keys) {
  const listeners = {};
  const deleted = [];
  const ctx = {
    self: { addEventListener: (type, fn) => { listeners[type] = fn; }, clients: { claim: async () => {} } },
    caches: { keys: async () => keys, delete: async (k) => { deleted.push(k); return true; } },
    location: { origin: 'https://example.test' }, URL, Request: class {}, Response: {}, fetch: async () => {}
  };
  vm.runInNewContext(src, ctx);
  return { listeners, deleted, version: src.match(/const VERSION = '([^']+)'/)[1] };
}

test('版本號是 2.50.2', () => {
  assert.equal(loadSW([]).version, '2.50.2');
});

test('activate：刪 ontime 舊版快取，保留目前版本、字體和其他 App 的快取', async () => {
  const keys = ['ontime-2.24.0', 'ontime-2.25.0', 'ontime-2.26.0', 'ontime-2.27.0', 'ontime-2.28.0', 'ontime-2.29.0', 'ontime-2.30.0', 'ontime-2.31.0', 'ontime-2.32.0', 'ontime-2.33.0', 'ontime-2.34.0', 'ontime-2.35.0', 'ontime-2.36.0', 'ontime-2.37.0', 'ontime-2.37.1', 'ontime-2.38.0', 'ontime-2.39.0', 'ontime-2.40.0', 'ontime-2.41.0', 'ontime-2.42.0', 'ontime-2.43.0', 'ontime-2.44.0', 'ontime-2.45.0', 'ontime-2.45.1', 'ontime-2.46.0', 'ontime-2.47.0', 'ontime-2.48.0', 'ontime-2.48.1', 'ontime-2.49.0', 'ontime-2.50.0', 'ontime-2.50.1', 'ontime-2.50.2', 'ontime-fonts', 'commute-log-temp', 'heartland-journal-v3'];
  const sw = loadSW(keys);
  let done;
  sw.listeners.activate({ waitUntil: (p) => { done = p; } });
  await done;
  assert.deepEqual(sw.deleted.sort(), ['ontime-2.24.0', 'ontime-2.25.0', 'ontime-2.26.0', 'ontime-2.27.0', 'ontime-2.28.0', 'ontime-2.29.0', 'ontime-2.30.0', 'ontime-2.31.0', 'ontime-2.32.0', 'ontime-2.33.0', 'ontime-2.34.0', 'ontime-2.35.0', 'ontime-2.36.0', 'ontime-2.37.0', 'ontime-2.37.1', 'ontime-2.38.0', 'ontime-2.39.0', 'ontime-2.40.0', 'ontime-2.41.0', 'ontime-2.42.0', 'ontime-2.43.0', 'ontime-2.44.0', 'ontime-2.45.0', 'ontime-2.45.1', 'ontime-2.46.0', 'ontime-2.47.0', 'ontime-2.48.0', 'ontime-2.48.1', 'ontime-2.49.0', 'ontime-2.50.0', 'ontime-2.50.1']);
});
