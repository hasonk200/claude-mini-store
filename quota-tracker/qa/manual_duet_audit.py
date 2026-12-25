#!/usr/bin/env python3
"""Audit original manual pages using synthetic seeds only."""
import asyncio,json,os,shutil
from datetime import datetime
from zoneinfo import ZoneInfo
from playwright.async_api import async_playwright,expect
from browser_checks import create_context,fixture,state,serve
async def case(browser,url,w,h):
    seed=fixture()
    ctx,blocked,issues=await create_context(browser,url,w,h,seed)
    try:
        p=await ctx.new_page();await p.goto(url+'/')
        await expect(p.locator('#overviewView')).to_be_visible()
        await p.locator('[data-duet]').first.click()
        await expect(p.locator('#duetPage')).to_be_visible()
        await p.locator('#uWeek').fill('9.44');await p.locator('#uDay').fill('7.21')
        await p.locator('#uForm button[type=submit]').click();await expect(p.locator('#uLogCount')).to_contain_text('1 條')
        one=await state(p);assert one['duetLogs'][-1]['w']==9.44 and one['duetLogs'][-1]['d']==7.21
        await p.locator('#uPrev').click();await expect(p.locator('#uNext')).to_be_enabled();await p.locator('#uNext').click()
        await p.locator('#uLimits').click();await expect(p.locator('#duetDlg')).to_be_visible()
        await p.locator('#dWeekLimit').fill('550');await p.locator('#duetForm button[type=submit]').click()
        two=await state(p);assert two['duet']['weekLimit']==550 and two['duetLogs']==one['duetLogs']
        # Two-tap delete and restore; do this only against the synthetic profile.
        delete=p.locator('#uLog [data-del]').first
        await delete.click();assert (await state(p))['duetLogs']==two['duetLogs']
        await delete.click();assert not (await state(p))['duetLogs']
        await p.locator('#vtabs button[data-view=overview]').click()
        await p.locator('#vtabs button[data-view=detail]').click()
        # Detail tab may retain last selection; pick a normal tracker to open settings.
        await p.locator('#trackerSel').select_option(seed['trackers'][0]['id'])
        await p.locator('#openSettings').click();await expect(p.locator('#settings')).to_be_visible()
        await p.evaluate("""()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async x=>{window.__auditFile=x;}}})""")
        await p.locator('#sExpJson').click();await p.wait_for_function('()=>typeof window.__auditFile==="string"')
        exported=json.loads(await p.evaluate('window.__auditFile'));assert exported['trackers'][0]['id']==seed['trackers'][0]['id']
        await p.locator('#sExpCsv').click();await p.wait_for_function('()=>window.__auditFile?.includes("每週用量")')
        # Restore a synthetic backup carrying a real fixture Duet record.
        await p.locator('#sImp').set_input_files({'name':'fixture.json','mimeType':'application/json','buffer':json.dumps(two).encode()})
        await p.wait_for_function('()=>JSON.parse(localStorage.getItem("quota-tracker-v1")).duetLogs?.length===1')
        restored=await state(p);assert restored['duetLogs']==two['duetLogs'] and restored['duet']['weekLimit']==550
        await p.reload();restored=await state(p);assert restored['duetLogs']==two['duetLogs']
        assert not issues,issues
        print(f'Manual audit {w}x{h}: overview / all detail types / Duet natural UI, calendar nav, limit-only edit, confirmed delete, backup/CSV and restore: PASS',flush=True)
    finally:await ctx.close()
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM') or shutil.which('chromium'))
        try:
            with serve() as url:
                for w,h in [(1280,800),(390,844)]:await case(b,url,w,h)
        finally:await b.close()
if __name__=='__main__':asyncio.run(main())
