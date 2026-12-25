# Vendor-confirmed quota resets (Quota Window)
This records a provider action that already happened. It never resets or controls an account. No date, holiday, number falling, zero reading or future API reset timestamp is proof of a promotion. Ordinary rows including zero remain unchanged.

Add **only to a provider row explicitly confirmed by the operator**:
```json
"vendorFullReset": {"confirmed":true,"occurredAt":"2026-12-25T12:34:00-05:00"}
```
Use a true, current snapshot and the same active run. The event is editable and must not be after collection. Source date/time and real 0%-used (100%-remaining) weekly availability are mandatory. The observation must be no more than ten minutes old and the event must still be in the current seven-day window. Don't use the next **short** `resetAt` timestamp for a past event.

- **gpt-plus:** both current readings must show 0% used; do not supply a future short reset. The event's date and minute set the existing local weekly schedule. The next deadline is seven *calendar* days later at that time (local/DST; the legacy schedule has minute precision). The log, verified confirmation, and same-round receipt are persisted together; other settings and historical readings are retained.
- **Claude / Gemini / Antigravity / Muse:** the marked provider's weekly reading becomes zero without changing its weekly reset day/time. Keep the actual short-window observation and its optional reset deadline; Muse has neither. Other providers in the batch remain ordinary unless the operator separately confirmed them.
- **Entry:** preview the exact JSON in the agent page, then confirm via its visible submit button. Old sites fail on the unknown key. Each accepted preview and receipt includes `VENDOR_FULL_RESET_AT: <UTC ISO>` on the corresponding provider's result line. The native Windows UI should require that marker for each selected provider, and never delete a rejected flag to force acceptance. API-only submission cannot create a new reset record. A used, changed, stale or unconfirmed snapshot does not silently mutate the schedule. A mix of ordinary and invalid reset rows reports each one separately.
- **Failure:** check the bound run's receipts before retrying after any timeout. Same run + provider + content replays the existing receipt. Different content conflicts; previous reset occurrences cannot be resubmitted in another run. No automatic offline replay of reset actions. Ordinary offline-capable entries still work as before.
- **Scope:** no new round, no live quota entry, no production test. The existing manual web controls have not been changed.

Isolated tests:
```sh
node --test tests/*.test.cjs manual-sync.test.cjs
python qa/vendor_reset_checks.py
```
