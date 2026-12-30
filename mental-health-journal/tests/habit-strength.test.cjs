const test = require('node:test');
const assert = require('node:assert/strict');

test('rolling habit score preserves the original formula across DST, leap day and 400-day cutoff', async () => {
  const { addDays } = await import('../js/shared/dates.mjs');
  const { hbStrength } = await import('../js/model/habits.mjs');
  const decay = Math.pow(0.5, 1 / 14);
  const previous = (h, end) => {
    let d = Object.keys(h.log).sort()[0];
    if (!d) return 0;
    const cutoff = addDays(end, -400);
    if (d < cutoff) d = cutoff;
    let s = 0;
    for (; d <= end; d = addDays(d, 1)) {
      let n = 0;
      for (let i = 0; i < 7; i++) if (h.log[addDays(d, -i)]) n++;
      s = s * decay + Math.min(1, n / h.freq) * (1 - decay);
    }
    return Math.round(s * 100);
  };
  const start = '2024-02-24';
  const log = {};
  for (let i = 0; i < 540; i++) if (i % 7 < 3 || i % 17 === 0) log[addDays(start, i)] = i % 9 !== 0;
  for (const freq of [1, 3, 7])
    for (const at of [0, 2, 6, 7, 15, 270, 400, 406, 500, 800]) {
      const h = { freq, log },
        end = addDays(start, at);
      assert.equal(hbStrength(h, end), previous(h, end), freq + ' per week on ' + end);
    }
  assert.equal(hbStrength({ log: {}, freq: 1 }, start), 0);
  assert.equal(hbStrength({ log: { '2027-01-01': true }, freq: 1 }, start), 0);
});
