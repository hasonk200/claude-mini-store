import { defaultDay, addDays, keyOf, parseKey } from '../shared/dates.mjs';

const HB_M = Math.pow(0.5, 1 / 14);

// Keep exactly the original 400-day lookback and exponential weighting, even when
// a habit predates it. Seed the preceding six local dates to match its first week.
function hbStrength(h, until) {
  const upto = until || defaultDay();
  const log = h.log || {};
  let first;
  for (const day of Object.keys(log)) if (first === undefined || day < first) first = day;
  if (!first || first > upto) return 0;
  const cutoff = addDays(upto, -400);
  const start = first < cutoff ? cutoff : first;
  const date = parseKey(addDays(start, -6));
  const week = Array(7).fill(0);
  let count = 0,
    strength = 0,
    cursor = 0;
  for (let offset = -6; offset <= 400; offset++) {
    const day = keyOf(date);
    if (day > upto) break;
    const done = log[day] ? 1 : 0;
    count += done - week[cursor];
    week[cursor] = done;
    cursor = (cursor + 1) % 7;
    if (offset >= 0) strength = strength * HB_M + Math.min(1, count / h.freq) * (1 - HB_M);
    date.setDate(date.getDate() + 1);
  }
  return Math.round(strength * 100);
}

export { hbStrength };
