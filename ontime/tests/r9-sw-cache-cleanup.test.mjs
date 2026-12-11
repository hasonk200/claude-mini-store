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

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

// V1（2026-12 健檢）：版本號以前要人手改三處，12/3 就試過改咗程式但冇升版本，舊手機收唔到「有新版本」。
// 而家由測試核對：sw.js、app.js、package.json、CHANGELOG、README 一定要講同一個版本，漏改一處就會失敗。
test('V1：版本號格式係 主.次.修，sw.js、app.js、package.json 三處一樣', () => {
  const sw = loadSW([]).version;
  assert.match(sw, /^\d+\.\d+\.\d+$/);
  assert.equal(read('js/app.js').match(/const APP_VERSION = '([^']+)'/)[1], sw, 'js/app.js 嘅 APP_VERSION');
  assert.equal(JSON.parse(read('package.json')).version, sw, 'package.json 嘅 version');
});

test('V1：CHANGELOG 最新一版同 README「最近更新」第一節，都係而家嘅版本', () => {
  const sw = loadSW([]).version;
  const cl = read('CHANGELOG.md').match(/^## (\d+\.\d+(?:\.\d+)?)\b/m)[1];
  assert.equal(cl, sw, 'CHANGELOG.md 最上面嘅版本（「未發佈」唔計）');
  const recent = read('README.md').split('## 最近更新')[1];
  assert.ok(recent, 'README 要有「最近更新」');
  assert.equal(recent.match(/^### (\d+\.\d+(?:\.\d+)?)\b/m)[1], sw, 'README「最近更新」第一節');
});

test('V1：設定頁顯示嘅版本就係 App 自己嘅版本，冇寫死舊版本做後備', () => {
  const settings = read('js/views/settings.js');
  assert.match(settings, /const ver = ui\.appVersion;/);
  assert.doesNotMatch(settings, /'\d+\.\d+\.\d+'/, 'settings.js 唔可以寫死版本號');
  assert.match(read('js/app.js'), /appVersion: APP_VERSION/, '一開 App 就有版本號（未等 Service Worker 回覆）');
});

// 舊版快取清單：發新版唔使改呢度，而家嘅版本自動由 sw.js 讀。
const OLD = ['ontime-2.24.0', 'ontime-2.25.0', 'ontime-2.26.0', 'ontime-2.27.0', 'ontime-2.28.0', 'ontime-2.29.0', 'ontime-2.30.0', 'ontime-2.31.0', 'ontime-2.32.0', 'ontime-2.33.0', 'ontime-2.34.0', 'ontime-2.35.0', 'ontime-2.36.0', 'ontime-2.37.0', 'ontime-2.37.1', 'ontime-2.38.0', 'ontime-2.39.0', 'ontime-2.40.0', 'ontime-2.41.0', 'ontime-2.42.0', 'ontime-2.43.0', 'ontime-2.44.0', 'ontime-2.45.0', 'ontime-2.45.1', 'ontime-2.46.0', 'ontime-2.47.0', 'ontime-2.48.0', 'ontime-2.48.1', 'ontime-2.49.0', 'ontime-2.50.0', 'ontime-2.50.1', 'ontime-2.50.2', 'ontime-2.51.0'];

test('activate：刪 ontime 舊版快取，保留目前版本、字體和其他 App 的快取', async () => {
  const current = `ontime-${loadSW([]).version}`;
  assert.ok(!OLD.includes(current), '而家嘅版本唔應該喺舊版清單入面（即係升咗版本）');
  const keys = [...OLD, current, 'ontime-fonts', 'commute-log-temp', 'heartland-journal-v3'];
  const sw = loadSW(keys);
  let done;
  sw.listeners.activate({ waitUntil: (p) => { done = p; } });
  await done;
  assert.deepEqual(sw.deleted.sort(), [...OLD].sort());
});
