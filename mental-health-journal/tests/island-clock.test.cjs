const test = require('node:test');
const assert = require('node:assert/strict');
test('Toronto winter and summer time are independent of the device', async () => {
  const { localSky } = await import('../js/scene3d/island-clock.mjs');
  assert.deepEqual(localSky(new Date('2026-12-26T05:00Z')), { hour: 0, winter: true });
  assert.deepEqual(localSky(new Date('2026-07-01T17:30Z')), { hour: 13.5, winter: false });
});
test('the loop wraps without snapping and passes both twilights', async () => {
  const { skyHour, phase, shade } = await import('../js/scene3d/island-clock.mjs');
  assert.equal(skyHour('auto', 8, 10), 8);
  assert.equal(skyHour('cycle', 8, 96), 13);
  assert.equal(shade(0), shade(24));
  assert.equal(shade(6.25), 1);
  for (const mode of ['day', 'dusk', 'night']) assert.equal(phase(skyHour(mode, 0, 0)), mode);
  const level = (t) => shade(skyHour('cycle', 0, t / 10));
  for (let i = 0; i < 960; i++) assert.ok(Math.abs(level(i + 1) - level(i)) < 0.031);
});
