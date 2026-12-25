#!/usr/bin/env python3
"""Isolated Chromium + synthetic five-provider fixtures, local and two-device mock cloud."""
import asyncio, json, os, shutil, time
from datetime import datetime, timezone, timedelta
from zoneinfo import ZoneInfo
from playwright.async_api import async_playwright, expect
from browser_checks import fixture,create_context,serve,state,unchanged,count
from agent_checks import owner_run,open_batch,wrap,rows,get_done,status,api
from firestore_fixture import FakeCloud

def stamp(d):return d.isoformat(timespec='milliseconds').replace('+00:00','Z')
def full(i,normal,when):
    r={**normal[i],'weekly':{'mode':'remaining','value':100},'vendorFullReset':{'confirmed':True,'occurredAt':when}}
    if i==0:r.update(short={'mode':'used','value':0});r.pop('resetAt',None)
    return r
async def actionable(page,data,move='preview'):
    await open_batch(page)
    await page.locator('#agent-json-input').fill(json.dumps(data,ensure_ascii=False))
    await page.locator('#agent-json-preview').click()
    await expect(page.locator('#agent-json-result')).to_contain_text('DRY RUN')
    if move=='both':await commit(page)
    return await page.locator('#agent-json-result').inner_text()
async def commit(p):
    await p.locator('#agent-json-submit').click()
    await expect(p.locator('#agent-json-result')).to_contain_text('提交結果')
    return await p.locator('#agent-json-result').inner_text()
async def suite(browser,url,online):
    seed=fixture()
    seed['trackers'][0]['kept_field']='opaque-preserved'
    # Real pre-reset reading with a now-stale future short-window forecast.
    previous=seed['trackers'][0]['logs'][0]
    previous['s']=6;previous['r']=int((datetime.now(timezone.utc)+timedelta(hours=1)).timestamp()*1000)
    seed['trackers'][0]['sessionResetAt']=previous['r']
    backend=FakeCloud(seed) if online else None
    ctx,blocked,errors=await create_context(browser,url,1280,800,seed)
    ctx2=None
    try:
        if online:await backend.install(ctx,url,'first')
        pg,run=await owner_run(ctx,url,test_env=online)
        normal=rows()
        when=stamp(datetime.now(timezone.utc)-timedelta(hours=2,seconds=23))
        event=full(0,normal,when);payload=wrap(run,[event]);marker='VENDOR_FULL_RESET_AT: '+when
        peek=lambda: json.loads(backend.docs[backend.base]['json']) if online else state(pg)
        async def export():
            v=peek()
            return await v if asyncio.iscoroutine(v) else v
        await actionable(pg,payload)
        assert marker in await pg.locator('#agent-json-result').inner_text()
        assert await export()==seed
        # No write via programmable API, even after the visible button preview.
        r=await api(pg,'submit',payload)
        assert r['results'][0]['status']=='invalid',r
        # Changing the payload after preview invalidates confirmation.
        other={**event,'vendorFullReset':{'confirmed':True,'occurredAt':stamp(datetime.now(timezone.utc)-timedelta(hours=1))}}
        await pg.locator('#agent-json-input').fill(json.dumps(wrap(run,[other])))
        assert '未提交' in await commit(pg)
        assert await export()==seed
        # Preview the same confirmed event on another tab/device and click both native controls.
        if online:
            ctx2,_,errs2=await create_context(browser,url,1280,800,seed)
            await backend.install(ctx2,url,'second')
            peer=await ctx2.new_page()
        else:peer=await ctx.new_page();errs2=[]
        await peer.goto(url+'/?mode=agent'+('&quotaEnv=test' if online else ''))
        await peer.wait_for_function('async id=>window.quota&&(await quota.getStatus()).runId===id',arg=run)
        for p in (pg,peer):assert marker in await actionable(p,payload)
        texts=await asyncio.gather(commit(pg),commit(peer))
        assert all(marker in t for t in texts),texts
        await get_done(pg,1);o=await export();unchanged(seed,o)
        assert count(o)==count(seed)+1 and o['trackers'][1:]==seed['trackers'][1:],o
        g=o['trackers'][0];log=g['logs'][-1]
        src=datetime.fromisoformat(when.replace('Z','+00:00')).astimezone(ZoneInfo('America/Toronto'))
        assert (g['weekDay'],g['weekTime'])==((src.weekday()+1)%7,src.strftime('%H:%M')) and g['kept_field']=='opaque-preserved'
        assert log['weeklyReset'] and log['vendorFullResetAt']==when and log['w']==0 and log['s']==0 and log['r'] is None and g['sessionResetAt'] is None
        assert log['t']==round(src.timestamp()*1000)
        assert marker in await pg.locator('#agent-receipt-gpt-plus').text_content()
        assert (await api(pg,'submit',payload))['results'][0]['status']=='replay'
        assert (await api(pg,'submit',wrap(run,[normal[0]])))['results'][0]['status']=='conflict'
        assert (await export())==o
        # Ensure a bad reset event cannot block an ordinary, independent successful provider.
        bad={**full(1,normal,when),'weekly':{'mode':'used','value':3}}
        text=await actionable(pg,wrap(run,[bad,normal[2]]),'both')
        assert 'claude · 未提交' in text and 'gemini · 已記錄' in text and marker not in text,text
        # All other opt-in providers preserve their own week schedule and real short data.
        others=[full(i,normal,when) for i in (1,3,4)]
        text=await actionable(pg,wrap(run,others),'both')
        assert text.count(marker)==3,text
        await get_done(pg,5);done=await export();unchanged(seed,done)
        assert count(done)==count(seed)+5
        for i,t in enumerate(done['trackers'][1:],1):
            before=seed['trackers'][i];last=t['logs'][-1]
            assert (t['weekDay'],t['weekTime'])==(before['weekDay'],before['weekTime'])
            assert (last.get('vendorFullResetAt')==when)==(i!=2) and last['weeklyReset'] is False
            expected=[None,2,0,10,None][i]
            assert last['s']==expected and (last['r'] is None)==(i==4),(i,last)
        if online:
            # Each reset write atomically touched the existing legacy + run documents.
            assert any(set(w)=={backend.base,backend.base+'-agent-v2-'+run} for w in backend.atomic)
        # A new run may log ordinary identical values but not reanchor to the same old occurrence.
        newer,r2=await owner_run(ctx,url,new=True,test_env=online)
        assert r2!=run
        old=await actionable(newer,wrap(r2,[event]),'both')
        assert '未提交' in old and marker not in old,old
        assert (await status(newer))['completed']==0 and await export()==done
        # Offline cloud path: do not stage a privileged event or write any model data.
        if online:
            backend.fail.add('first')
            newerEvent={**event,'vendorFullReset':{'confirmed':True,'occurredAt':stamp(datetime.now(timezone.utc)-timedelta(minutes=2))}}
            assert '未提交' in await actionable(newer,wrap(r2,[newerEvent]),'both')
            backend.fail.clear()
            assert (await status(newer))['completed']==0 and await export()==done
        assert not errors and not errs2,(errors,errs2)
        print(('mock Firestore' if online else 'local IndexedDB')+
              ': preview parity, trusted click, 2-tab/device race, atomic log/receipt, mixed success, current run only, '
              'cross-run duplicate refusal, independent windows, no real requests: PASS',flush=True)
    finally:
        if ctx2:await ctx2.close()
        await ctx.close()
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM') or shutil.which('chromium'))
        try:
            with serve() as url:
                await suite(b,url,False)
                await suite(b,url,True)
        finally:await b.close()
if __name__=='__main__':asyncio.run(main())
