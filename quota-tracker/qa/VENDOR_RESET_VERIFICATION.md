# Vendor reset verification · 2026-12-25

Baseline: `c7faec93090eb9c49be7842849d1b5c2aa046809`; candidate: `feat/quota-window-vendor-reset`. No real account, SDK connection, provider quota claim, production Firestore access or Pages deployment in these checks.

| Test | Actual outcome |
| --- | --- |
| `node --test tests/*.test.cjs manual-sync.test.cjs` | 48 passed, 0 failed. Strict literal zero/100, event vs observed timestamp, GPT's new local-calendar cycle across DST and unchanged other providers. |
| `python qa/vendor_reset_checks.py` | Pass in local IndexedDB and two isolated browser profiles sharing the synthetic Firestore double. Visible Preview and Submit exercised; replay/parallel commits return one row. Rejects changed/unpreviewed inputs, direct programmable reset writes and replaying the occurrence in a new round. Mixed row results work. |
| Existing `qa/browser_checks.py --suite local` | Pass: 1280×800 and 390×844, six timing trials using synthetic inputs, idempotency, refresh, partial success, returned machine receipts. |
| Existing `--suite cloud` | Pass: concurrent and disconnected fake devices, lost acknowledgement, manual/agent race, five new server receipts, 253 **synthetic** previous records preserved. No live service or rules test. |
| Existing `--suite manual` | Pass: 6 isolated five-entry trials, both viewport sizes; original seeded records retained, zero uncaught errors. |
| Manual visual comparison | Served untouched base and candidate from separate loopback origins with identical seeded records and clock. Overview / detail / settings × desktop / mobile × light / dark: **12/12** identical pixel images and accessible trees (normalising test origin only). |
  
Test browser: isolated headless Chromium 158.0.8127.0; Node 24.24.0. The system Chromium launcher pointed to a missing executable; used a temporary packaged Chromium for QA, not a new project dependency. These are web acceptance checks, not fresh readings from the five Windows programs. The Windows process must still refuse an old site when it cannot find the per-provider reset marker. No repository job, browser test or unattended action should write a real reset or open a real run to prove deployment.
