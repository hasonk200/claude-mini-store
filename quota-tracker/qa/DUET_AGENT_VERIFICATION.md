# Claude Duet and vendor reset · final cross-site acceptance

All checks use generated local records and/or a Firestore compatibility test double. No personal or production record was viewed or written. Read-only verification of pre-deployment public code found the old percentage-only agent schema.

## Verified scope

- **53/53 Node tests**: existing parsing, transaction/merge helpers, reset and money validation; exact USD vs percentages, missing values, safe cents, cap limits, calendar arithmetic, deterministic keys, required/optional progress.
- **Vendor reset browser test (2 cases)**: IndexedDB local + isolated mock Firestore devices; trusted preview and submit, concurrent clicks, stale and replayed event refusal, target-specific seven-day handling, original history, old short reset cleared only for explicit GPT full-reset row.
- **Duet browser test (2 cases × 2 final consecutive runs = 4 passes)**: required 6/6 vs default 5/5, regular five committed despite an invalid Duet row, cap mismatch rejected, explicit standalone confirmation, visible required/pending markers, persisted monetary receipt after refresh, two contexts race on the same optional USD row; one append, not two. Missing 24-hour value retains earlier dated observation. Manual Duet page displays exact saved USD.
- Existing local, cloud, manual Playwright suites: real localhost browser flows, desktop 1280×800 and mobile 390×844; six synthetic manual trials; fake-device contention and lost ACK; 253 generated history records retained in local/UI/export/remote simulation.
- Additional manual audit (2 viewports): navigate Overview, Duet, standard Detail and Settings; type dollars, previous/next week, change Duet limit without adding a log, two-tap deletion, JSON and CSV export, restore synthetic backup, reload retaining records.
- Final visual parity (`python qa/visual_base_compare.py`): 12/12 manual base/candidate screenshot and accessibility comparisons identical (Overview/Detail/Settings, desktop/mobile, light/dark; test origin normalized). Full prior code and final candidate served independently. All browser regressions re-ran successfully after the corrected asynchronous polling.

## Corrected issues found during inspection

1. Existing agent-only schema rejected the separate monetary account altogether. Added strict single-record USD form/JSON, optional by default and explicitly required for an owner-selected new round. Does not create a duplicate percentage tracker. One same-run key and remote transaction.
2. A confirmed GPT reset could leave a previous **future** short countdown visible in legacy history recomputation. Clear that forecast on the explicit full-reset marker only; ordinary readings, other providers, and old unmarked manual reset records retain original semantics.
3. Common decimal USD values can be falsely rejected by floating-point JSON Schema validators for `multipleOf: 0.01`. Runtime checks integer cents using bounded roundoff; JSON Schema documents this rule without that nonportable keyword. Exact 0/100 requirement for vendor resets avoids silently rounding tiny nonzero balances to zero.
4. Playwright's asynchronous wait helper had a real QA defect: direct reproduction showed `wait_for_function("async()=>false")` returned a false-valued handle immediately on the test browser, racing the intended receipt confirmation. The test helper now explicitly awaits and polls its result; no receipt is marked passed before a true condition.
5. Prior Duet summary-only records and a fresh monetary observation could have been lost by writing just a new percentage tracker. Read and carry the existing `duetLogs` and `duet` fields. If the 24-hour amount is unknown, retain the dated prior value without giving it a fresh validity period.

## Scope and remaining limitations (do not claim live tests)

- Actual external provider UI readings, Windows UIA timings and retries are validated separately by the Windows integration. This web test never opens or clicks live account controls.
- No real Firestore authorization/rules test and no production write. Existing cloud document paths remain identical; one nullable receipt field per run and one legacy Duet log per observed monetary row; no migration.
- Duet schedule/caps stay under owner settings. A bare weekday/time or inferred date is not a verified reset timestamp. Missing date shows blank, not invented. Caps supplied by an agent must match saved settings; if vendor changes them, verify manually before recording the new amount.
- Old default five-source clients remain compatible. An opted-in six-source owner run needs the new compatible local workflow and cannot be marked done as five. The site exposes exact DOM markers for both mode and Duet receipts.
- The existing manual backup JSON includes all Duet records; the ordinary per-tracker CSV export remains percentage-oriented; it is not a new monetary CSV export feature.
- This does not change release/merge permissions, provider quotas, Firebase security rules, unrelated apps or the live owner's active run.
