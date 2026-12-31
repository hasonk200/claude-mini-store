"""Offline overview and detail checks. Run via python3 qa/dual_limits.py."""
import asyncio
import os
import shutil
from datetime import datetime

from browser_checks import create_context, fixture, serve, async_playwright, state

# Wednesday 22:00, Toronto. The short window crosses the local date boundary.
NOW = int(datetime.fromisoformat("2026-12-31T03:00:00+00:00").timestamp() * 1000)
HOUR = 3600000


def tracker(i, weekday=3, clock='23:00', weekly=100, short=100, left=3, hours=5):
    t = fixture()['trackers'][i]
    t.update(weekDay=weekday, weekTime=clock, sessionHours=hours,
             sessionResetAt=NOW+left*HOUR if left is not None else None)
    t['logs'][0].update(t=NOW-60000, w=weekly, s=short, r=t['sessionResetAt'])
    return t


async def check(browser, url, trackers, expected, *, duet=None, detail=None, width=390, dark=False):
    seed = {'version':1,'trackers':trackers,'active':trackers[0]['id']}
    if duet:
        seed['duet'] = duet
    ctx, _, errors = await create_context(browser, url, width, 860, seed)
    try:
        page = await ctx.new_page()
        await page.emulate_media(color_scheme='dark' if dark else 'light')
        await page.clock.set_fixed_time(datetime.fromisoformat('2026-12-31T03:00:00+00:00'))
        await page.goto(url+'/')
        head = await page.locator('#ovBody .say h2').inner_text()
        assert all(part in head for part in expected), (head, expected)
        assert await page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        if detail:
            await page.locator('#vtabs [data-view=detail]').click()
            block = page.locator('#sessionBlock')
            assert await block.locator('.cell').count() == detail
            assert await block.locator('.cell.today').count() == 1
            assert await block.locator('.cell-labels').evaluate(
                'e => e.scrollWidth <= e.clientWidth + 1 && Array.from(e.children).every(c=>c.scrollWidth<=c.clientWidth+1)')
            if trackers[0]['logs'][0]['s'] is None:
                assert (await block.locator('.mid').inner_text()).strip() == '—'
            assert await page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        assert not errors, errors
        assert await state(page) == seed
    finally:
        await ctx.close()


async def scenarios(browser, url):
    # Both caps bind. The later reset determines estimated availability.
    await check(browser,url,[tracker(0)],['gpt plus','12月31日','01:00'])
    await check(browser,url,[tracker(0,left=0.5)],['gpt plus','12月30日','23:00'])
    await check(browser,url,[tracker(0),tracker(1,4,'00:00',short=25)],['Claude','00:00'])
    await check(browser,url,[tracker(0,left=None)],['未有'])
    await check(browser,url,[tracker(0,weekly=20)],['gpt plus','01:00'])
    await check(browser,url,[tracker(0,short=10)],['gpt plus','23:00'])
    # Weekly reset reached one minute after the saved reading, short cap still active.
    await check(browser,url,[tracker(0,clock='22:00')],['用晒'])
    await check(browser,url,[tracker(0,weekly=None)],['用晒'])
    await check(browser,url,[tracker(0,weekly=None,short=10)],['未更新'])
    await check(browser,url,[tracker(0,left=None),tracker(1,4,'00:00',short=20)],['Claude','00:00'])
    await check(browser,url,[tracker(0,5,'00:00')],['1月1日','00:00'])
    paused=tracker(0)
    paused['stopped']=True
    await check(browser,url,[paused,tracker(1,weekly=44,short=20)],['Claude','56%'])
    await check(browser,url,[paused],['停訂'])
    duet=dict(weekDay=3,weekTime='23:00',weekLimit=500,week=500,weekAt=NOW,
              dayLimit=75,day=75,dayAt=NOW,dayResetAt=NOW+5*HOUR,at=NOW)
    await check(browser,url,[paused],['Claude Duet','03:00'],duet=duet)
    for width, dark, hours in [(320,True,12),(375,False,24),(390,True,13),(1280,False,5)]:
        await check(browser,url,[tracker(0,short=None,weekly=50,hours=hours)],
                    ['50%'],detail=hours,width=width,dark=dark)


async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or shutil.which('chromium'))
        try:
            with serve() as url:
                await scenarios(b,url)
        finally:
            await b.close()
    print('Dual limits and session bars OK')


if __name__ == '__main__':
    asyncio.run(main())
