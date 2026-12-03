// 2.50.2：同步失敗會自動再試、即時監聽斷咗會自動重連、由背景返嚟即刻對一次（唔使重新整理）。
// 真正嘅流程用假 Firebase 喺瀏覽器測過（見 PR）；呢度鎖住關鍵寫法，免得之後改走。
// 執行：TZ=America/Toronto node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../js/sync.js', import.meta.url), 'utf8');
const fn = (name) => src.slice(src.indexOf(`function ${name}(`), src.indexOf('\n}\n', src.indexOf(`function ${name}(`)) + 2);

test('上傳失敗：排定自動再試（5 秒起，最長每 5 分鐘），成功就清走', () => {
  assert.match(src, /const RETRY_STEPS = \[5, 15, 30, 60, 120, 300\]\.map/);
  const push = fn('push');
  assert.match(push, /catch \(e\) \{[\s\S]*scheduleRetry\(\);/, '失敗要排再試');
  assert.match(push, /acknowledge\(merged\);\s*clearTimeout\(retryTimer\); retryTimer = null; retryN = 0;/, '成功要清走再試');
  assert.match(push, /'full'[\s\S]*return; \}/, '雲端滿咗唔好不停再試');
  assert.match(fn('scheduleRetry'), /setTimeout\(\(\) => push\(true\)/);
});

test('即時監聽出錯：自動重新連線，並補一次同步', () => {
  const listen = fn('listen');
  assert.match(listen, /\(e\) => \{[\s\S]*unsub = null;[\s\S]*relistenTimer = setTimeout\(\(\) => \{ listen\(u\); push\(true\); \}/);
  assert.match(listen, /permission-denied'\) return;/, '權限問題唔好不停重連');
});

test('由背景返嚟或者重新上線：即刻同雲端對一次；15 秒內唔重複；雲端一樣就唔寫', () => {
  assert.match(src, /addEventListener\('visibilitychange', \(\) => \{ if \(document\.visibilityState === 'visible'\) resume\(\); \}\)/);
  assert.match(src, /addEventListener\('pageshow'/);
  const resume = fn('resume');
  assert.match(resume, /now - lastResume < 15000\) return;/);
  assert.match(resume, /if \(!unsub\) listen\(user\);\s*return push\(true\);/);
  assert.match(fn('push'), /\.json === json\) return; \/\/ 雲端已經一樣，唔使寫/);
});

test('登出或者換帳戶：停晒再試計時器', () => {
  assert.match(fn('stopRetry'), /clearTimeout\(retryTimer\)[\s\S]*clearTimeout\(relistenTimer\)/);
  assert.match(src, /user = u \|\| null;\s*stopRetry\(\);/);
  assert.match(src, /lastPushed = '';\s*stopRetry\(\);\s*set\(\{ status: 'off'/);
});

test('提示講真話：「稍後會自動再試」而家真係會再試', () => {
  assert.match(src, /同步失敗，稍後會自動再試/);
  assert.doesNotMatch(src, /'同步失敗，稍後會再試'/);
});
