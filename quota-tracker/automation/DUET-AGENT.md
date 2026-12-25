# Claude Duet · AI write contract

Duet is **USD**, with weekly allowance and a 24-hour allowance, not percentages or the regular Claude five-hour pool. The owner can choose "新一輪包括 Claude Duet（USD）" on the ?mode=owner page. The preference is stored in the browser, pinned when the new round starts, and cannot be changed mid-round. Existing rounds and untouched preferences still count the normal five; these may optionally add a single distinct Duet record before opening the next round. Required rounds wait for six authenticated receipts; no one must relog the successful five because the sixth needs retry.

## Example

```json
{
  "version": 1,
  "runId": "<existing active run>",
  "records": [{
    "trackerId": "claude-duet",
    "observedAt": "2026-12-25T17:45:00-05:00",
    "duet": {
      "weeklyUsedUsd": 85.36,
      "dayUsedUsd": 8.57,
      "weekLimitUsd": 500,
      "dayLimitUsd": 75
    }
  }]
}
```

These are example amounts; never invent them or use percentages. Both usage values may use integer dollars or cents; at least one must be observed. A real zero is accepted; unknown is null or omitted. Omit `dayResetAt` unless it is verified as an exact, offset-qualified ISO timestamp for a current 24-hour period; bare weekday/time is not evidence of a calendar date. Optional cap figures must match existing Duet settings. They do **not** change caps, schedule or provider quotas. An omitted 24-hour reading preserves the previous observed 24-hour amount and its original timestamp (never extends its window). A reading cannot replace a more recent observation.

## Submission and receipts

- Open the existing agent mode. Fill the separate Claude Duet USD panel (enter the verified observation date and values), then click Preview and Confirm, or submit the batch JSON with the visible Preview and Submit controls. A mixed payload may include ordinary percentage readings. If the ordinary five are already locked in a five-item round, the batch form permits only the distinct supplementary Duet row.
- Programmatic calls can inspect status, validate or preview. A new USD row requires the same reviewed JSON and actual UI confirmation. A retry with identical completed content returns the original receipt without mutation.
- Readable stable markers on the active page: `#agent-duet-run-mode` (`DUET_RUN_REQUIRED` / `DUET_RUN_OPTIONAL`); `#agent-duet-pending` (`DUET_PENDING` / `DUET_RECORDED` / `DUET_UNAVAILABLE`). The batch result line and the dedicated receipt display `DUET_USD: 85.36/8.57` (unknown is `null`) linked to trackerId `claude-duet`.
- In JSON status, `includeDuet:true` means required. Only opted-in runs include a sixth `trackers`/progress/pending item. `duetReceipt` and `duetPending` separately expose the optional state; `duetPending` is true only in the currently active run. `sourceId:'@duet'`, `currency:'USD'`, canonical amount fields, deterministic record key; never interpret its totals as percentages.
- History uses the existing `duetLogs` and `duet` fields, no new database or public endpoint. Successful monetary records share the existing run's durable receipt and idempotent key in the same confirmed transaction. Offline or mismatched updates fail independently and do not queue a privileged write.

## Older published code

Older sites reject this new row schema. The Windows integration should stop on any missing mode/result marker rather than inventing values, assuming success, dropping fields, or writing using the percent entry. No real data or new round is needed to verify the site's loaded source version.
