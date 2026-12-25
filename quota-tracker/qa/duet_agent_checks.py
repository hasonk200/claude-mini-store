#!/usr/bin/env python3
"""Synthetic USD Duet tests. Local and Firestore test double; no account."""
import asyncio,json,os,shutil
from datetime import datetime,timezone,timedelta
from playwright.async_api import async_playwright,expect
from browser_checks import create_context,fixture,state,serve
from agent_checks import owner_run,status,api,wrap,rows,open_batch,get_done
from vendor_reset_checks import actionable
from firestore_fixture import FakeCloud

def now():return datetime.now(timezone.utc).replace(microsecond=0)
def ts(d):return d.isoformat()
def monetary(week=85.36,day=8.57):
    return {'trackerId':'claude-duet','observedAt':ts(now()),'duet':{'weeklyUsedUsd':week,'dayUsedUsd':day,'weekLimitUsd':500,'dayLimitUsd':75}}
async def launch6(ctx,url,cloud):
    p=await ctx.new_page();await p.goto(url+'/?mode=owner'+('&quotaEnv=test' if cloud else ''))
    await p.get_by_test_id('owner-include-duet').check()
    await p.get_by_test_id('agent-open-round').click()
    await p.wait_for_url('**mode=agent**')
    await p.wait_for_function('async()=>!!(window.quota&&(await quota.getStatus()).runId)')
    s=await status(p);assert s['includeDuet'] and s['total']==6 and 'claude-duet'in s['pending']
    return p,s['runId']
async def suite(browser,url,cloud):
    seed=fixture();at=int((now()-timedelta(hours=2)).timestamp()*1000);end=at+86400000
    seed['duet']={'weekLimit':500,'dayLimit':75,'weekDay':2,'weekTime':'22:15','week':64,'weekAt':at,'day':7,'dayAt':at,'dayResetAt':end,'at':at,'logged':at,'opaque':'preserve'}
    seed['duetLogs']=[{'id':'original','t':at,'w':64,'d':7,'dt':at,'r':end,'wl':500,'note':'old'}]
    backend=FakeCloud(seed) if cloud else None
    ctx,_,issues=await create_context(browser,url,1280,800,seed)
    try:
        if backend:await backend.install(ctx,url,'first')
        p,r=await launch6(ctx,url,cloud)
        await expect(p.locator('#agent-duet-run-mode')).to_have_text('DUET_RUN_REQUIRED');await expect(p.locator('#agent-duet-pending')).to_have_text('DUET_PENDING')
        async def export():return json.loads(backend.docs[backend.base]['json']) if backend else await state(p)
        bad=monetary();bad['duet']['dayUsedUsd']=-2
        mixed=await actionable(p,wrap(r,[*rows(),bad]),'both')
        assert 'claude-duet · 未提交' in mixed,mixed
        await get_done(p,5);s=await status(p);assert not s['complete'] and s['pending']==['claude-duet']
        assert not await p.locator('#agent-completion').is_visible()
        reading=monetary();payload=wrap(r,[reading])
        assert 'DUET_USD: 85.36/8.57' in await actionable(p,payload)
        assert (await api(p,'submit',payload))['results'][0]['status']=='invalid'
        before=await export()
        mismatch=monetary();mismatch['duet']['weekLimitUsd']=499
        assert '未提交' in await actionable(p,wrap(r,[mismatch]),'both')
        assert await export()==before
        d=p.locator('#agent-duet');await d.locator('summary').click()
        await p.locator('#duet-ai-weeklyUsedUsd').fill('85.36');await p.locator('#duet-ai-dayUsedUsd').fill('8.57')
        await p.locator('#duet-ai-weekLimitUsd').fill('500');await p.locator('#duet-ai-dayLimitUsd').fill('75')
        await p.locator('#duet-ai-observedAt').fill(reading['observedAt'])
        await p.locator('#duet-ai-preview').click();await expect(p.locator('#duet-ai-result')).to_contain_text('DUET_USD: 85.36/8.57')
        await p.locator('#duet-ai-submit').click();await get_done(p,6)
        s=await status(p);assert s['complete'] and s['duetReceipt']['currency']=='USD',s
        await expect(p.locator('#agent-duet-receipt')).to_contain_text('DUET_USD: 85.36/8.57');await expect(p.locator('#agent-duet-pending')).to_have_text('DUET_RECORDED')
        out=await export();assert out['trackers']==before['trackers'] and out['duetLogs'][0]==seed['duetLogs'][0]
        assert len(out['duetLogs'])==2 and out['duetLogs'][-1]['w']==85.36 and out['duetLogs'][-1]['d']==8.57
        assert out['duet']['weekTime']=='22:15' and out['duet']['weekDay']==2 and out['duet']['opaque']=='preserve'
        assert out['duet']['weekLimit']==500 and out['duet']['dayLimit']==75
        assert (await api(p,'submit',payload))['results'][0]['status']=='replay'
        await p.reload();await get_done(p,6);assert (await status(p))['duetReceipt']
        # Optional next round: uncheck preference, progress stays 5/5.
        owner=await ctx.new_page();await owner.goto(url+'/?mode=owner'+('&quotaEnv=test' if cloud else ''))
        await expect(owner.get_by_test_id('owner-include-duet')).to_be_enabled();assert await owner.get_by_test_id('owner-include-duet').is_checked()
        await owner.get_by_test_id('owner-include-duet').uncheck();await owner.get_by_test_id('agent-new-round').click();await owner.wait_for_url('**mode=agent**')
        await owner.wait_for_function('async old=>window.quota&&(await quota.getStatus()).runId!==old&&!!(await quota.getStatus()).runId',arg=r)
        s=(await status(owner));r2=s['runId'];assert not s['includeDuet'] and s['total']==5
        await actionable(owner,wrap(r2,rows()),'both');await get_done(owner,5)
        assert (await status(owner))['duetPending']
        await asyncio.sleep(1.1);weekly=monetary(90,None)
        await expect(owner.locator('#agent-duet-run-mode')).to_have_text('DUET_RUN_OPTIONAL')
        peer_ctx=None
        try:
            if cloud:
                peer_ctx,_,peer_issues=await create_context(browser,url,1280,800,seed)
                await backend.install(peer_ctx,url,'second');peer=await peer_ctx.new_page()
            else:peer=await ctx.new_page();peer_issues=[]
            await peer.goto(url+'/?mode=agent'+('&quotaEnv=test' if cloud else ''))
            await peer.wait_for_function('async id=>window.quota&&(await quota.getStatus()).runId===id',arg=r2)
            for page in [owner,peer]:assert 'DUET_USD: 90/null' in await actionable(page,wrap(r2,[weekly]))
            from vendor_reset_checks import commit
            result=await asyncio.gather(commit(owner),commit(peer))
            assert all('DUET_USD: 90/null' in v for v in result),result
            assert not peer_issues,peer_issues
        finally:
            if peer_ctx:await peer_ctx.close()
        updated=await export();assert updated['duetLogs'][-1]['dt']==out['duetLogs'][-1]['dt']
        assert updated['duetLogs'][-1]['d']==8.57 and updated['duetLogs'][-1]['w']==90 and len(updated['duetLogs'])==3
        s=await status(owner);assert s['complete'] and s['completed']==5 and s['duetReceipt']['weeklyUsedUsd']==90
        assert (await api(owner,'submit',payload))['results'][0]['status']=='replay'
        # Old bound round cannot gain a fresh record after the owner changes it.
        assert (await api(owner,'submit',wrap(r,[monetary(99,5)])))['results'][0]['status']=='conflict'
        assert not issues,issues
        # Manual UI exposes true dollar reading and working history.
        m=await ctx.new_page();await m.goto(url+('/?quotaEnv=test' if cloud else '/'))
        if cloud:await m.wait_for_function('()=>document.body.innerText.includes("同步到 Firebase")')
        await m.locator('[data-duet]').first.click()
        await expect(m.locator('#duetPage')).to_be_visible()
        assert await m.locator('#uWeek').input_value()=='90'
        print('Duet '+('mock cloud' if cloud else 'local')+': 6/6 required, 5/5 optional, stored dollar history, separate retry, cap mismatch, replay/reload, real manual reading: PASS',flush=True)
    finally:await ctx.close()
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM') or shutil.which('chromium'))
        try:
            with serve() as url:
                await suite(b,url,False);await suite(b,url,True)
        finally:await b.close()
if __name__=='__main__':asyncio.run(main())
