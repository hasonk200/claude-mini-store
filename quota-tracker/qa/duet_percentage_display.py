#!/usr/bin/env python3
"""Presentation-only Duet checks on fresh local fixture; no real account data."""
import asyncio,json,os,shutil
from datetime import datetime,timezone,timedelta
from playwright.async_api import async_playwright,expect
from browser_checks import create_context,fixture,state,serve
from agent_checks import owner_run,status,wrap,wait
from vendor_reset_checks import actionable

def seed_money(w,d):
    seed=fixture();obs=int((datetime.now(timezone.utc)-timedelta(minutes=2)).timestamp()*1000)
    seed['duet']={'weekLimit':500,'dayLimit':75,'weekDay':3,'weekTime':'23:00','week':w,'weekAt':obs if w is not None else None,'day':d,'dayAt':obs if d is not None else None,'dayResetAt':None,'logged':obs,'at':obs}
    if w is not None or d is not None:seed['duetLogs']=[{'id':'visual-fixture','t':obs,'w':w,'d':d,'dt':obs if d is not None else None,'r':None,'wl':500,'note':'QA'}]
    return seed
async def bigger(p,big,small):
    a=await p.locator(big).evaluate("e=>parseFloat(getComputedStyle(e).fontSize)")
    b=await p.locator(small).evaluate("e=>parseFloat(getComputedStyle(e).fontSize)")
    assert a>b*1.5,(a,b)
async def case(browser,url,width,height,theme):
    seed=seed_money(85.36,8.57);ctx,_,issues=await create_context(browser,url,width,height,seed)
    try:
        p=await ctx.new_page();await p.emulate_media(color_scheme=theme);await p.goto(url+'/')
        line=p.locator('[data-duet]').first
        await expect(line.locator('.sq')).to_contain_text('82.9')
        await expect(line).to_contain_text('每週已用 $85.36 / $500 USD')
        await expect(line).to_contain_text('24 小時已用 $8.57 / $75 USD')
        await line.click();await expect(p.locator('#uHero .big')).to_have_text('17.1%')
        await expect(p.locator('#uDay24 .mid')).to_have_text('11.4%')
        await bigger(p,'#uHero .big','#uHero .usedline');await bigger(p,'#uDay24 .mid','#uDay24 .duet-money-caption')
        await expect(p.locator('#uHero')).to_contain_text('$85.36 / $500 USD')
        await expect(p.locator('#uDay24')).to_contain_text('$8.57 / $75 USD')
        assert await p.evaluate('()=>document.documentElement.scrollWidth<=innerWidth+1')
        assert (await state(p))['duetLogs']==seed['duetLogs']
        pg,r=await owner_run(ctx,url)
        await pg.emulate_media(color_scheme=theme)
        await expect(pg.locator('#agent-duet-weekly-percent')).to_have_text('—')
        assert (await status(pg))['total']==5
        # Actual visual summary by confirmed one-row payload; both dollar caps
        # are observed, and machine marker remains stable for the Windows bridge.
        observed=datetime.now(timezone.utc).isoformat(timespec='milliseconds')
        data={'trackerId':'claude-duet','observedAt':observed,'duet':{'weeklyUsedUsd':85.36,'dayUsedUsd':8.57,'weekLimitUsd':500,'dayLimitUsd':75}}
        out=await actionable(pg,wrap(r,[data]),'both')
        assert 'DUET_USD: 85.36/8.57'in out
        await wait(pg,'async()=>!!(await quota.getStatus()).duetReceipt')
        await expect(pg.locator('#agent-duet-weekly-percent')).to_have_text('17.1%')
        await expect(pg.locator('#agent-duet-daily-percent')).to_have_text('11.4%')
        await expect(pg.locator('#agent-duet-weekly-money')).to_have_text('$85.36 / $500.00 USD')
        await expect(pg.locator('#agent-duet-daily-money')).to_have_text('$8.57 / $75.00 USD')
        await bigger(pg,'#agent-duet-weekly-percent','#agent-duet-weekly-money')
        assert await pg.evaluate('()=>document.documentElement.scrollWidth<=innerWidth+1')
        assert not issues,issues
        print(f'{width}x{height} {theme}: manual detail, overview, agent USD/percentage typography and exact receipt PASS',flush=True)
    finally:await ctx.close()
async def edge(browser,url):
    for w,d,wp,dp in [(None,None,'—','—'),(0,0,'0%','0%'),(550,90,'110%','120%')]:
        ctx,_,issues=await create_context(browser,url,390,844,seed_money(w,d))
        try:
            p=await ctx.new_page();await p.goto(url+'/');await p.locator('[data-duet]').first.click()
            await expect(p.locator('#uHero .big')).to_have_text(wp)
            await expect(p.locator('#uDay24 .mid')).to_have_text(dp)
            assert not issues,issues
        finally:await ctx.close()
    # Valid USD without verified caps, with missing day: no manufactured percent.
    ctx,_,_=await create_context(browser,url,390,844,fixture())
    try:
        p,r=await owner_run(ctx,url)
        obs=datetime.now(timezone.utc).isoformat(timespec='milliseconds')
        out=await actionable(p,wrap(r,[{'trackerId':'claude-duet','observedAt':obs,'duet':{'weeklyUsedUsd':0}}]),'both')
        assert 'DUET_USD: 0/null'in out
        await wait(p,'async()=>!!(await quota.getStatus()).duetReceipt')
        await expect(p.locator('#agent-duet-weekly-percent')).to_have_text('—')
        await expect(p.locator('#agent-duet-daily-percent')).to_have_text('—')
        await expect(p.locator('#agent-duet-weekly-money')).to_have_text('$0.00 / — USD')
        await expect(p.locator('#agent-duet-daily-money')).to_have_text('— / — USD')
    finally:await ctx.close()
    print('Unknown, literal zero, above limit, missing cap/day: PASS',flush=True)
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM') or shutil.which('chromium'))
        try:
            with serve() as url:
                for w,h in [(1280,800),(390,844)]:
                    for theme in ['light','dark']:await case(b,url,w,h,theme)
                await edge(b,url)
        finally:await b.close()
if __name__=='__main__':asyncio.run(main())
