"""Run against localhost only. No credentials, uploads or production stores."""
import asyncio
from datetime import datetime
import os
import shutil
from playwright.async_api import async_playwright, expect
from browser_checks import create_context, fixture, serve, state


async def scenario(browser, url, zone, local_reset):
    seed = fixture()
    now = datetime.fromisoformat('2026-12-31T00:00:00+00:00')
    prior = int(now.timestamp()*1000) - 18*3600000
    t = seed['trackers'][0]
    t.update(weekDay=3, weekTime='23:00')
    t['logs'][0].update(t=prior, w=61)
    seed['duet'] = dict(weekLimit=500, dayLimit=75, weekDay=3, weekTime='23:00', week=75,
                        weekAt=prior, day=8, dayAt=prior, at=prior, logged=prior)
    seed['duetLogs'] = [dict(id='old', t=prior, w=75, d=8, dt=prior, r=None, wl=500)]
    ctx, _, errors = await create_context(browser, url, 390, 844, seed, zone=zone)
    try:
        page = await ctx.new_page()
        page.set_default_timeout(6000)
        await page.clock.set_fixed_time(now)
        await page.goto(url+'/')
        await page.locator('[data-duet]').first.click()
        for hero, amount in [('#uHero','15%'),('#hero','61%')]:
            if hero == '#hero':
                await page.locator('#trackerSel').select_option('t_001')
            await expect(page.locator(hero+' .big')).to_have_text(amount)
            stats = page.locator(hero+' .stats div:last-child')
            await expect(stats.locator('b')).to_have_text('4小時 0分鐘')
            await expect(stats.locator('small')).to_have_text(local_reset + ('' if zone == 'America/Toronto' else '（本地）'))
            assert await page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        await page.locator('#openSettings').click()
        await page.locator('#remToggle').click()
        await page.locator('#remH').fill('4')
        await page.locator('#remApply').click()
        await expect(page.locator('#sDay')).to_have_value('3')
        await expect(page.locator('#sTime')).to_have_value('23:00')
        await page.locator('#sClose').click()
        assert (await state(page))['trackers'][0]['logs'] == t['logs']
        await page.locator('#inWeeklyReset').check()
        await page.locator('#addBtn').click()
        saved = (await state(page))['trackers'][0]
        assert (saved['weekDay'],saved['weekTime']) == (3,'19:00')
        assert saved['logs'][-1]['t'] == int(now.timestamp()*1000)
        assert not errors, errors
        print(zone, local_reset, '4 hours, 61%, Duet 15%, schedule and manual event OK')
    finally:
        await ctx.close()


async def main():
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(executable_path=os.environ.get('CHROMIUM') or shutil.which('chromium'))
        try:
            with serve() as url:
                await scenario(browser, url, 'America/Toronto', '週三 12/30 23:00')
                await scenario(browser, url, 'Asia/Hong_Kong', '週四 12/31 12:00')
                await scenario(browser, url, 'America/Vancouver', '週三 12/30 21:00')
        finally:
            await browser.close()


if __name__ == '__main__':
    asyncio.run(main())
