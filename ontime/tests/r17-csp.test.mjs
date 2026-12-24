import './_tz.mjs';
// R17（第 5 批 S3）：安全設定（CSP）— 只准 App 自己嘅程式，同 Google 登入／Firebase 同步要用嘅網域；
// 唔准 inline script、onclick 類屬性。開機套深淺色嗰段由 inline script 搬咗去 js/theme-boot.js，做法一樣。
// 執行：npm test（時區已由 tests/_tz.mjs 統一設定）
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import vm from 'node:vm';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const html = read('index.html');
const sync = read('js/sync.js');

function policy() {
  const m = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/);
  assert.ok(m, 'index.html 要有 CSP meta');
  return Object.fromEntries(m[1].split(';').map((d) => d.trim().split(/\s+/)).filter((p) => p[0]).map(([k, ...v]) => [k, v]));
}

// 簡化版 CSP 網址比對：只睇外部網址（scheme-only 例如 https:、完整網域、*.網域）。
function allows(list, url) {
  const u = new URL(url);
  return list.some((src) => {
    if (src === u.protocol) return true;
    const m = src.match(/^([a-z]+:)\/\/(\*\.)?([^/]+)$/);
    if (!m || m[1] !== u.protocol) return false;
    return m[2] ? u.hostname.endsWith(`.${m[3]}`) : u.hostname === m[3];
  });
}

test('S3：CSP 放喺 <head> 最前，喺任何 link／script 之前（之前載入嘅嘢 CSP 管唔到）', () => {
  const at = html.indexOf('http-equiv="Content-Security-Policy"');
  assert.ok(at > 0 && at < html.indexOf('</head>'));
  assert.ok(at < html.indexOf('<link'), 'CSP 要喺第一個 <link> 之前');
  assert.ok(at < html.indexOf('<script'), 'CSP 要喺第一個 <script> 之前');
});

test('S3：script 唔准 inline、唔准任意網域；object、base、form 都鎖死', () => {
  const p = policy();
  assert.deepEqual(p['default-src'], ["'self'"]);
  const s = p['script-src'];
  assert.ok(s.includes("'self'"));
  for (const bad of ["'unsafe-inline'", '*', 'https:', 'http:', 'data:', 'blob:']) assert.ok(!s.includes(bad), `script-src 唔應該有 ${bad}`);
  assert.deepEqual(p['object-src'], ["'none'"]);
  assert.deepEqual(p['base-uri'], ["'self'"]);
  assert.deepEqual(p['form-action'], ["'self'"]);
  assert.deepEqual(p['worker-src'], ["'self'"], 'Service Worker 只可以用自己網域嘅檔');
});

test('S3：Google 登入、Firebase 同步、字型要用嘅網址全部喺准許範圍（唔會整壞同步）', () => {
  const p = policy();
  const sdk = sync.match(/const SDK = '([\d.]+)'/)[1];
  const authDomain = sync.match(/authDomain: '([^']+)'/)[1];
  for (const f of ['app', 'auth', 'firestore']) assert.ok(allows(p['script-src'], `https://www.gstatic.com/firebasejs/${sdk}/firebase-${f}-compat.js`), `Firebase ${f} SDK`);
  assert.ok(allows(p['script-src'], 'https://apis.google.com/js/api.js'), 'Google 登入載入程式（gapi）');
  assert.ok(allows(p['frame-src'], `https://${authDomain}/__/auth/iframe`), `登入用嘅 iframe（${authDomain}）`);
  for (const u of ['https://firestore.googleapis.com/google.firestore.v1.Firestore/Listen/channel', 'https://identitytoolkit.googleapis.com/v1/accounts:lookup', 'https://securetoken.googleapis.com/v1/token']) {
    assert.ok(allows(p['connect-src'], u), `同步／登入連線：${u}`);
  }
  assert.ok(allows(p['connect-src'], 'https://northamerica-northeast2-dicky-orbit-notes-2026.cloudfunctions.net/ontimeApi/manage/config'));
  assert.ok(!allows(p['connect-src'], 'https://unrelated-project.cloudfunctions.net/'));
  // Firestore 連線前會載入呢張 1px 圖測試網絡（本機模擬見到）
  assert.ok(allows(p['img-src'], 'https://www.google.com/images/cleardot.gif'));
  const fontCss = html.match(/<link rel="stylesheet" href="(https:[^"]+)"/)[1];
  assert.ok(allows(p['style-src'], fontCss), '中文字型 CSS');
  assert.ok(allows(p['font-src'], 'https://fonts.gstatic.com/s/notosanstc/v1/x.woff2'), '中文字型檔');
});

test('S3：唔相關嘅網域照擋（陌生 script、偷資料嘅連線、App 冇用到嘅 Realtime Database）', () => {
  const p = policy();
  assert.ok(!allows(p['script-src'], 'https://evil.example.com/x.js'));
  assert.ok(!allows(p['connect-src'], 'https://evil.example.com/steal'));
  assert.ok(!allows(p['connect-src'], 'wss://x.firebaseio.com/.ws'));
  assert.ok(!allows(p['frame-src'], 'https://evil.example.com/'));
});

test('S3：index.html 冇 inline script、冇 onclick 類屬性；開機套色嗰段喺 <head> 用普通 script 載入', () => {
  const tags = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)];
  assert.ok(tags.length >= 2);
  for (const [, attrs, body] of tags) {
    assert.match(attrs, /\ssrc="[^"]+"/, `每個 <script> 都要用 src：<script${attrs}>`);
    assert.equal(body.trim(), '', 'script 入面唔可以直接寫程式');
  }
  assert.doesNotMatch(html, /\son[a-z]+\s*=/i, 'index.html 唔可以有 onclick 類屬性');
  const boot = html.indexOf('<script src="js/theme-boot.js"></script>');
  assert.ok(boot > 0 && boot < html.indexOf('</head>'), 'theme-boot.js 要喺 <head> 直接載入（唔加 defer／async／module）');
  assert.ok(boot < html.indexOf('<script type="module" src="js/app.js">'), '要喺 App 主程式之前行');
  assert.ok(read('sw.js').includes("'./js/theme-boot.js'"), '離線外殼要有 theme-boot.js，唔係離線開會一閃白色');
});

test('S3：程式入面嘅畫面模板冇 onclick 類屬性、冇 javascript: 網址、冇 eval（CSP 下會失效）', () => {
  const files = ['js', 'js/views'].flatMap((d) => readdirSync(new URL(`../${d}/`, import.meta.url)).filter((f) => f.endsWith('.js')).map((f) => `${d}/${f}`));
  assert.ok(files.length > 15);
  for (const f of files) {
    const s = read(f);
    assert.doesNotMatch(s, /<[a-z][^<>]*\son[a-z]+\s*=/i, `${f} 有 onclick 類屬性`);
    assert.doesNotMatch(s, /javascript:/i, `${f} 有 javascript: 網址`);
    assert.doesNotMatch(s, /\beval\s*\(|\bnew Function\s*\(/, `${f} 用咗 eval`);
  }
});

// ---------- theme-boot.js：開 App 第一刻套用深淺色，同以前 inline script 做法一樣 ----------
function boot({ stored = null, prefersDark = false, storageThrows = false } = {}) {
  const meta = { content: '#EEF1F5', setAttribute(k, v) { this[k] = v; } };
  const root = { dataset: {} };
  const ctx = {
    localStorage: { getItem: (k) => { if (storageThrows) throw new Error('blocked'); return k === 'ontime-theme' ? stored : null; } },
    matchMedia: (q) => ({ matches: prefersDark && q === '(prefers-color-scheme: dark)' }),
    document: { documentElement: root, querySelector: (sel) => (sel === 'meta[name=theme-color]' ? meta : null) }
  };
  vm.runInNewContext(read('js/theme-boot.js'), ctx);
  return { theme: root.dataset.theme, color: meta.content };
}

test('S3：theme-boot — 揀咗深色／淺色就跟揀咗嘅，唔理系統', () => {
  assert.deepEqual(boot({ stored: 'dark', prefersDark: false }), { theme: 'dark', color: '#0B1018' });
  assert.deepEqual(boot({ stored: 'light', prefersDark: true }), { theme: 'light', color: '#EEF1F5' });
});

test('S3：theme-boot — 冇揀過（或者亂值）就跟系統；讀唔到 localStorage 都唔會出錯', () => {
  assert.deepEqual(boot({ prefersDark: true }), { theme: undefined, color: '#0B1018' });
  assert.deepEqual(boot({ prefersDark: false }), { theme: undefined, color: '#EEF1F5' });
  assert.deepEqual(boot({ stored: 'blue', prefersDark: true }), { theme: undefined, color: '#0B1018' });
  assert.deepEqual(boot({ storageThrows: true, prefersDark: true }), { theme: undefined, color: '#EEF1F5' });
});
