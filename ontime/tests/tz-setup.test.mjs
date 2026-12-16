import './_tz.mjs';
// T2（第 5 批）：測試唔再靠指令前面嘅 TZ=...（Windows 唔識呢種寫法），而係每個測試檔自己 import ./_tz.mjs。
// 執行：npm test（時區已由 tests/_tz.mjs 統一設定）
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const dir = new URL('./', import.meta.url);

test('T2：每個測試檔第一個 import 都係 ./_tz.mjs，喺任何時區、任何系統跑都一樣', () => {
  const files = readdirSync(dir).filter((f) => f.endsWith('.test.mjs'));
  assert.ok(files.length > 40, `搵到 ${files.length} 個測試檔`);
  const bad = files.filter((f) => {
    const first = readFileSync(new URL(f, dir), 'utf8').match(/^import\s.*$/m);
    return !first || !/^import\s+'\.\/_tz\.mjs';\s*$/.test(first[0]);
  });
  assert.deepEqual(bad, [], '呢啲測試檔第一個 import 唔係 ./_tz.mjs');
});

test('T2：測試入面嘅本地時間係多倫多（夏令時間結束嗰日有 25 個鐘）', () => {
  assert.equal(Intl.DateTimeFormat().resolvedOptions().timeZone, 'America/Toronto');
  const a = new Date(2026, 10, 1).getTime();
  const b = new Date(2026, 10, 2).getTime();
  assert.equal((b - a) / 3600000, 25);
  assert.equal(new Date(2026, 6, 1).getTimezoneOffset(), 240);
});

test('T2：package.json 嘅 npm test 唔再用 TZ=...，Windows 都跑到', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(pkg.scripts.test, 'node --test tests/*.test.mjs');
  assert.doesNotMatch(pkg.scripts.test, /TZ=/);
});
