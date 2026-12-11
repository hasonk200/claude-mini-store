// 所有測試都用多倫多時區計（有夏令時間切換，最容易捉到跨日、DST 嘅錯）。
// 每個 *.test.mjs 第一個 import 就係呢個檔，令時區喺任何 App 程式行之前已經設好：
// 唔理部電腦設咗咩時區、用 Windows 定 Mac，直接打 `npm test` 或 `node --test tests/*.test.mjs` 都得出同一個結果。
// tests/tz-setup.test.mjs 會檢查新加嘅測試檔有冇漏咗呢行。
process.env.TZ = 'America/Toronto';
