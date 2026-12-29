"""Actual owner controls, AI workspace & Firebase transaction fixture. No real account."""
import asyncio,json,os,shutil
from datetime import timedelta
from zoneinfo import ZoneInfo
from playwright.async_api import async_playwright,expect
from browser_checks import create_context,fixture,state,serve
from agent_checks import api,status,wait,wrap,rows
from firestore_fixture import FakeCloud
from duet_agent_checks import launch6,monetary,now
from vendor_reset_checks import actionable
async def run(b,url,cloud):
    seed=fixture();seed['duet']={'weekLimit':500,'dayLimit':75,'weekDay':2,'weekTime':'22:15','week':65,'day':8,'at':1}
    seed['duetLogs']=[{'id':'untouched','t':10000,'w':3,'d':1,'dt':1,'r':1,'wl':500}]
    backend=FakeCloud(seed) if cloud else None
    ctx,_,issues=await create_context(b,url,1280,800,seed)
    try:
        if backend:await backend.install(ctx,url,'first')
        a,r=await launch6(ctx,url,cloud)
        paid=wrap(r,[monetary()])
        assert 'DUET_USD:' in await actionable(a,paid)
        async def export():return json.loads(backend.docs[backend.base]['json']) if backend else await state(a)
        m=await ctx.new_page();await m.goto(url+('/?quotaEnv=test' if cloud else '/'))
        if cloud:await m.wait_for_function('()=>document.body.innerText.includes("同步到 Firebase")')
        await m.locator('[data-duet]').first.click();await m.locator('#openSettings').click()
        await m.locator('#dStopped').check();await m.locator('#duetForm button[type=submit]').click()
        await wait(a,'async()=> (await quota.getStatus()).duetStopped===true')
        await expect(a.locator('#agent-duet-pending')).to_have_text('DUET_DISABLED')
        await expect(m.locator('#uForm')).to_be_hidden()
        assert not await a.locator('#duet-ai-submit').is_visible()
        st=await status(a);assert st['total']==5 and 'claude' in st['pending'] and 'claude-duet' not in st['pending']
        before=await export();assert before['duetLogs']==seed['duetLogs']
        assert (await api(a,'submit',paid))['results'][0]['status']=='invalid'
        assert (await export())['duetLogs']==before['duetLogs']
        await m.locator('#trackerSel').select_option('t_003');await m.locator('#openSettings').click()
        await m.locator('#sStopped').check();await m.locator('#sSave').click()
        await expect(a.locator('#agent-row-gemini')).to_have_attribute('aria-disabled','true')
        assert not await a.locator('#agent-submit-gemini').count()
        st=await status(a);assert st['total']==4 and 'gemini' not in st['pending']
        assert (await api(a,'submit',wrap(r,[rows()[2]])))['results'][0]['status']=='invalid'
        remaining=rows()[0];date=(now()+timedelta(days=2)).replace(hour=20,minute=17,second=0)
        remaining['weeklyResetAt']=date.isoformat()
        assert (await api(a,'submit',wrap(r,[remaining])))['results'][0]['status']=='submitted'
        ed=date.astimezone(ZoneInfo('America/Toronto'));day=(ed.weekday()+1)%7;clock=ed.strftime('%H:%M')
        await wait(a,'async x=>(await quota.getStatus()).weeklySchedules.t_001.time===x',clock)
        await expect(a.locator('#agent-schedule-gpt-plus')).to_contain_text(clock)
        await m.locator('#trackerSel').select_option('t_001');await m.locator('#openSettings').click()
        await expect(m.locator('#sDay')).to_have_value(str(day));await expect(m.locator('#sTime')).to_have_value(clock)
        await m.locator('#sClose').click()
        await m.locator('#trackerSel').select_option('@duet');await m.locator('#resumeDuet').click()
        await m.locator('#dStopped').uncheck();await m.locator('#duetForm button[type=submit]').click()
        await wait(a,'async()=>!(await quota.getStatus()).duetStopped')
        assert 'claude-duet' in (await status(a))['pending']
        out=await export();assert out['duetLogs']==seed['duetLogs'] and out['trackers'][2]['logs']==seed['trackers'][2]['logs']
        other=monetary(88,4);other.update(weeklyResetDay=4,weeklyResetClock='11:27')
        assert 'DUET_USD:' in await actionable(a,wrap(r,[other]),'both')
        await expect(a.locator('#agent-schedule-claude-duet')).to_contain_text('11:27')
        out=await export();assert out['duet']['weekDay']==4 and out['duet']['weekTime']=='11:27' and out['duetLogs'][0]['id']=='untouched'
        assert not issues,issues
        print(('Mock Firebase' if cloud else 'Local')+': stop via settings → disabled UI / no stale writes / count; weekly receipt → AI and owner settings; resume retained history. PASS',flush=True)
    finally:await ctx.close()
async def main():
    async with async_playwright() as pl:
        b=await pl.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM') or shutil.which('chromium'))
        try:
            with serve() as url:
                for mode in [False,True]:await run(b,url,mode)
        finally:await b.close()
if __name__=='__main__':asyncio.run(main())
