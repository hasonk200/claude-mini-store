const { test, expect, open, saved } = require('./helpers.cjs');
const sky = (page) => page.evaluate(() => window.JournalScene3D.describe().sky);
test('winter island, weather controls and three ducks leave the journal alone', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.clock.setFixedTime(new Date('2026-12-26T18:00:00Z'));
  await open(page, 'island');
  await expect(page.locator('#island-world')).toHaveClass(/is-3d/);
  const before = await saved(page);
  await page.locator('#island-detail').click();
  await expect(page.locator('#tour-place')).toBeVisible();
  await page.locator('[data-tour="1"]').click();
  await expect(page.locator('#tour-place')).toHaveText('觀星書屋');
  await page.locator('[data-tour="-1"]').click();
  await page.locator('#island-detail').click();
  const find = (id) => page.locator('[data-duck="' + id + '"]');
  const lights = page.locator('[data-weather=aurora]');
  await expect(page.locator('[data-world-time=cycle]')).toBeHidden();
  expect(await sky(page)).toMatchObject({ snow: true, aurora: 0 });
  await expect(lights).toHaveAttribute('aria-pressed', 'false');
  await lights.click();
  expect(await sky(page)).toMatchObject({ aurora: 1, light: 2 });
  await lights.click();
  expect((await sky(page)).aurora).toBe(0);
  await page.locator('[data-weather=snow]').click();
  expect((await sky(page)).snow).toBe(false);
  await page.locator('[data-world-time=dusk]').click();
  expect((await sky(page)).light).toBe(1);
  await page.locator('#island-pins').click();
  await expect(page.locator('.stop-home')).toHaveCSS('opacity', '0');
  await find(0).click();
  await find(0).press('Enter');
  await expect(page.locator('#flock-note')).toContainText('1/3');
  await find(1).click();
  await find(2).click();
  await expect(page.locator('#flock-note')).toContainText('許個願');
  expect((await sky(page)).wish).toBe(0.5);
  expect(await saved(page)).toEqual(before);
  await page.locator('#quiet-toggle').click();
  await expect(lights).toBeHidden();
  await expect(find(0)).toBeHidden();
});
test('the accelerated clock changes the light on the same canvas and respects reduced motion', async ({
  page,
}) => {
  test.slow();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 420, height: 740 });
  await open(page, 'island');
  await expect(page.locator('#island-world')).toHaveClass(/is-3d/);
  const canvas = await page.locator('#island-world canvas').elementHandle();
  await page.locator('[data-world-time=cycle]').click();
  await expect(page.locator('#island-season')).toContainText('96 秒');
  await expect.poll(async () => (await sky(page)).light, { timeout: 25000 }).toBeGreaterThan(0);
  await page.locator('[data-world-time=night]').click();
  await expect.poll(async () => (await sky(page)).light, { timeout: 15000 }).toBeGreaterThan(1.5);
  expect(await canvas.evaluate((el) => el.isConnected)).toBe(true);
  // Compare only the 3D artwork. The floating companion and translucent DOM
  // labels are composited separately and can round differently on Windows.
  await page.locator('#island-pins').click();
  await page.addStyleTag({ content: '#buddy { visibility: hidden }' });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.locator('[data-world-time=cycle]')).toBeHidden();
  // Rebuilding the still scene can take several seconds on software WebGL.
  await expect.poll(async () => (await sky(page)).light, { timeout: 20000 }).toBe(2);
  const stage = page.locator('#island-world canvas');
  // The new light value is set before the browser composites the rebuilt canvas.
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  const first = await stage.screenshot();
  await page.waitForTimeout(800);
  expect(first.equals(await stage.screenshot())).toBe(true);
});

test('the standalone postcard viewer renders offline and downloads a clean PNG', async ({
  page,
}) => {
  const { buildPreview } = require('../../scripts/island-preview.cjs');
  const fs = require('node:fs');
  const url = 'http://127.0.0.1:4173/Heartland-Island.html';
  const requests = [];
  page.on('request', (r) => {
    if (r.url().startsWith('http')) requests.push(r.url());
  });
  await page.route(url, (route) =>
    route.fulfill({ contentType: 'text/html; charset=utf-8', body: buildPreview() }),
  );
  await page.goto(url);
  await expect(page.locator('#help')).toBeHidden();
  await expect(page.locator('canvas')).toBeVisible();
  await expect(page.locator('#island-detail')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.duck-hit').first()).toBeHidden();
  await page.locator('[data-tour="1"]').click();
  await expect(page.locator('#tour-place')).toHaveText('觀星書屋');
  await page.locator('#island-detail').click();
  await page.locator('[data-world-time=night]').click();
  await page.locator('#island-pins').click();
  await page.locator('[data-duck="0"]').click();
  await expect(page.locator('#flock-note')).toContainText('1 / 3');
  const pending = page.waitForEvent('download', { timeout: 15000 });
  await page.locator('#photo').click();
  const download = await pending;
  expect(download.suggestedFilename()).toBe('Heartland-night.png');
  const data = fs.readFileSync(await download.path());
  expect(data.readUInt32BE(16)).toBe(1800);
  expect(data.length).toBeGreaterThan(100000);
  await page.locator('[data-world-time=day]').click();
  await expect(page.locator('#island-season')).toContainText('日光');
  expect(requests).toEqual([url]);
});
