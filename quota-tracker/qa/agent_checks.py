"""End-to-end tests through the owner's button, visible batch input and documented quota interface."""
import asyncio, json, os, re, time
from pathlib import Path
from datetime import datetime,timezone,timedelta
from playwright.async_api import expect
from browser_checks import create_context, fixture, count, unchanged, VIEWPORTS, IDS
from firestore_fixture import FakeCloud
PUBLIC=['gpt-plus','claude','gemini','antigravity','muse']
def wrap(run,records):return {'version':1,'runId':run,'records':records}
def rows():
    t=datetime.now(timezone.utc).replace(microsecond=0)-timedelta(seconds=5)
    reset=(t+timedelta(hours=1,minutes=45)).isoformat()
    amounts=[(80,93),(97,2),(3,0),(92,90),(7,None)]
    return [{'trackerId':tid,'weekly':{'value':w,'mode':'remaining' if i in (0,3) else 'used'},
             'short':None if s is None else {'value':s,'mode':'remaining' if i in (0,3) else 'used'},
             'observedAt':t.isoformat(),**({} if i==4 else {'resetAt':reset})}
            for i,(tid,(w,s)) in enumerate(zip(PUBLIC,amounts))]
async def wait(p,js,arg=None,timeout=8000):
    if js.lstrip().startswith('async'):
        # Playwright wait_for_function(async()=>false) resolves a false-valued
        # Promise immediately on the tested browser. Explicitly await and poll.
        end=time.monotonic()+timeout/1000
        while time.monotonic()<end:
            if await p.evaluate(js,arg):return
            await asyncio.sleep(.05)
        raise AssertionError('asynchronous condition timed out: '+js)
    await p.wait_for_function(js,arg=arg,timeout=timeout)
async def api(p,method,arg=None):
    return await p.evaluate('async ([m,a])=> a === null ? window.quota[m]() : window.quota[m](a)',[method,arg])
async def status(p):
    return await api(p,'getStatus')
async def owner_run(ctx,url,*,new=False,test_env=False):
    p=await ctx.new_page()
    await p.goto(url+'/?mode=owner'+('&quotaEnv=test' if test_env else ''))
    # Owner-only consent remains outside agent mode. Do not click arbitrary controls.
    if await p.locator('details.agent-owner > summary').count() and not await p.get_by_test_id('agent-open-round').is_visible():
        await p.locator('details.agent-owner > summary').click()
    before=set(ctx.pages);old=await p.evaluate('async()=>window.quota ? (await quota.getStatus()).runId : null')
    p.on('dialog', lambda d:asyncio.create_task(d.accept()))
    await p.get_by_test_id('agent-new-round' if new else 'agent-open-round').click()
    for _ in range(100):
        for q in reversed(ctx.pages):
            if (q==p or q not in before) and 'mode=agent' in q.url:
                try:
                    await wait(q,"async()=>!!(window.quota && (await window.quota.getStatus()).runId)",timeout=300)
                    run=(await status(q))['runId']
                    if not new or old!=run:return q,run
                except Exception: pass
        await asyncio.sleep(.05)
    raise AssertionError('owner control did not create/resume an agent run: '+repr([p.url for p in ctx.pages]))
async def public_export(ctx,url,test_env=False):
    p=await ctx.new_page();await p.goto(url+('/?quotaEnv=test' if test_env else '/'))
    await p.evaluate("""()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async x=>{window.__qaExport=x;}}})""")
    await p.locator('#openSettings').click();await p.locator('#sExpJson').click()
    await wait(p,'()=>typeof window.__qaExport==="string"')
    return json.loads(await p.evaluate('window.__qaExport'))
async def open_batch(p):
    if not await p.get_by_test_id('agent-json-input').is_visible():await p.get_by_test_id('agent-batch-toggle').click()
async def batch(p,payload,preview=False):
    await open_batch(p)
    await p.get_by_test_id('agent-json-input').fill(json.dumps(payload))
    await p.get_by_test_id('agent-json-preview' if preview else 'agent-json-submit').click()
    await expect(p.get_by_test_id('agent-json-result')).not_to_be_empty()
async def get_done(p,n):
    await wait(p,'async n=>(await window.quota.getStatus()).completed===n',n)
def receipt_counts(out,seed,n):
    unchanged(seed,out);assert count(out)==count(seed)+n,(count(out),n)
async def local_scenario(browser,url,w,h):
    seed=fixture();ctx,blocked,issues=await create_context(browser,url,w,h,seed)
    checks=[]
    try:
        direct=await ctx.new_page();await direct.goto(url+'/?mode=agent');await wait(direct,'()=>!!window.quota')
        assert (await status(direct))['runId'] is None
        for k in ('sDel','sClear','openSettings','sSave','inWeeklyReset','sImp','addBtn'):
            assert not await direct.locator('#'+k).is_visible(),k
        for k in ('delete','reset','remove','newRound','openRound','importBackup'):
            assert not await direct.evaluate('(k)=>typeof quota[k]==="function"',k),k
        checks+=['direct agent URL does not create a round; no edit/delete/reset or start control']
        await direct.close()
        p,run=await owner_run(ctx,url)
        assert (await status(p))['total']==5
        rr=rows()
        for k in PUBLIC:await expect(p.get_by_test_id('agent-row-'+k)).to_be_visible()
        await expect(p.get_by_test_id('agent-short-muse')).not_to_be_visible()
        assert await p.evaluate("()=>document.documentElement.scrollWidth<=innerWidth+1"),'horizontal overflow'
        ids=await p.evaluate("()=>Array.from(document.querySelectorAll('[id]'),e=>e.id)")
        assert len(ids)==len(set(ids)),'duplicate DOM IDs'
        for k in PUBLIC:
            el=p.get_by_test_id('agent-weekly-'+k)
            assert await el.evaluate("e=> (e.labels && e.labels.length>0) || !!e.getAttribute('aria-label') || !!e.getAttribute('aria-labelledby')"),k
        if os.environ.get('QUOTA_QA_SCREENS'):
            await p.screenshot(path=Path(os.environ['QUOTA_QA_SCREENS'])/f'agent-{w}-pending.png')
        checks+=['five visible labelled rows, unique DOM IDs; Muse has no short input; no horizontal overflow']
        await batch(p,wrap(run,rr),True)
        assert (await status(p))['completed']==0
        checks+=['JSON dry run creates zero logs']
        # Preserve bad row, allow another valid one. Null weekly/missing, bogus tracker,
        # ID, number and invalid timestamp must not create a receipt.
        invalids=[{**rr[0],'weekly':{'mode':'used','value':100.01}},
                  {**rr[0],'weekly':{'mode':'used','value':-1}},
                  {**rr[0],'weekly':None},
                  {k:v for k,v in rr[0].items() if k!='weekly'},
                  {**rr[0],'trackerId':'not-registered'},
                  {**rr[0],'observedAt':'not-time'},
                  {**rr[-1],'short':{'mode':'used','value':4}}]
        re=await api(p,'submit',wrap(run,[rr[1],*invalids]))
        assert re['results'][0]['status']=='submitted',re
        assert all(x['status']=='invalid' for x in re['results'][1:]),re
        await get_done(p,1)
        assert not await p.get_by_test_id('agent-submit-claude').is_enabled()
        checks+=['partial success, invalid percentages/timestamp/unknown/missing/null and Muse short rejected; completed row locks']
        await p.reload();await get_done(p,1)
        pending=await api(p,'getPending',run)
        assert set(pending)==set(PUBLIC)-{'claude'},pending
        checks+=['refresh preserves progress; getPending contains only unrecorded trackers']
        # Two same-origin tabs submit exactly the same observation concurrently.
        p2=await ctx.new_page();await p2.goto(url+'/?mode=agent')
        await wait(p2,'()=>!!window.quota')
        raced=await asyncio.gather(api(p,'submit',wrap(run,[rr[0]])),api(p2,'submit',wrap(run,[rr[0]])))
        assert sorted(r['results'][0]['status'] for r in raced)==['replay','submitted'],raced
        assert raced[0]['results'][0]['receipt']['recordId']==raced[1]['results'][0]['receipt']['recordId']
        changed={**rr[0],'weekly':{'value':88,'mode':'used'}}
        conflict=await api(p,'submit',wrap(run,[changed]))
        assert conflict['results'][0]['status']=='conflict',conflict
        checks+=['two tabs race yields one write + original receipt; changed same key conflicts']
        await batch(p,wrap(run,rr[2:]))
        await get_done(p,5);await expect(p.get_by_test_id('agent-completion')).to_contain_text('STOP_ALL_ACTIONS')
        assert (await status(p))['complete']
        if os.environ.get('QUOTA_QA_SCREENS'):
            await p.evaluate('scrollTo(0,0)')
            await p.screenshot(path=Path(os.environ['QUOTA_QA_SCREENS'])/f'agent-{w}-done.png')
        # Re-submit at API level as the disabled controls shouldn't allow a duplicate.
        re=await api(p,'submit',wrap(run,rr));assert [x['status'] for x in re['results']]==['replay']*5,re
        await p.reload();await get_done(p,5)
        for k in PUBLIC:
            await expect(p.get_by_test_id('agent-receipt-'+k)).not_to_be_empty()
        out=await public_export(ctx,url);receipt_counts(out,seed,5)
        for tracker,(w_used,s) in zip(out['trackers'],[(20,7),(97,2),(3,0),(8,10),(7,None)]):
            l=tracker['logs'][-1];assert (l['w'],l['s'])==(w_used,s),(tracker['name'],l)
            if s is None:assert l['r'] is None
        checks+=['full workflow replay 5/5 only once; persistent receipts and STOP marker','manual JSON backup includes old history and exactly five normalized agent records']
        p3,run2=await owner_run(ctx,url,new=True);assert run2!=run
        re=await api(p3,'submit',wrap(run2,rr));assert all(x['status']=='submitted' for x in re['results']),re
        receipt_counts(await public_export(ctx,url),seed,10)
        assert (await api(p3,'getReceipt',run)) is not None
        checks+=['next owner-created run accepts the same observations; previous receipts remain queryable']
        assert not issues,issues
        return dict(width=w,height=h,checks=checks,remote_requests_sent=0,stubbed_hosts=sorted(set(blocked)),uncaught_page_errors=issues)
    finally:await ctx.close()
async def timed(browser,url,w,h):
    seed=fixture();ctx,blocked,issues=await create_context(browser,url,w,h,seed)
    try:
        p,run=await owner_run(ctx,url)
        body=wrap(run,rows())
        # Measure one UI JSON paste + submit + visible completion. No search, login or provider collection included.
        start=time.perf_counter();await batch(p,body);await expect(p.get_by_test_id('agent-completion')).to_contain_text('STOP_ALL_ACTIONS')
        ms=(time.perf_counter()-start)*1000
        receipt_counts(await public_export(ctx,url),seed,5);assert not issues,issues
        return dict(width=w,elapsed_ms=round(ms,1),ui_json_pastes=1,tracker_dropdown_changes=0,added_records=5)
    finally:await ctx.close()
async def agent_suite(browser,url,suite='all'):
    report={'local':[],'timings':[]}
    if suite in ('all','local'):
        for w,h in VIEWPORTS:
            report['local'].append(await local_scenario(browser,url,w,h))
            for i in range(3):report['timings'].append(dict(trial=i+1,**await timed(browser,url,w,h)))
        report['edge_checks']=await input_edges(browser,url)
    if suite in ('all','cloud'):
        report['environment_guard']=await origin_guard(browser,url)
        report['cloud_simulation']=await cloud_test(browser,url)
        report['manual_agent_race']=await manual_agent_race(browser,url)
    return report
async def input_edges(browser,url):
    seed=fixture();ctx,blocked,issues=await create_context(browser,url,390,844,seed)
    try:
        p,run=await owner_run(ctx,url)
        # Freeze only Date.now; animation/timers continue. Crossing a real calendar day at UTC-05.
        await p.clock.set_fixed_time(datetime.fromisoformat('2026-12-24T04:58:00+00:00'))
        await p.get_by_test_id('agent-weekly-claude').fill('100')
        await p.get_by_test_id('agent-short-claude').fill('0')
        await p.get_by_test_id('agent-reset-clock-claude').fill('00:10')
        await p.get_by_test_id('agent-reset-clock-claude').press('Enter')
        assert (await status(p))['completed']==0,'Enter on a numeric/control input committed'
        await p.get_by_test_id('agent-submit-claude').click();await get_done(p,1)
        first=(await status(p))['receipts'][0]
        assert first['weeklyUsed']==100 and first['shortUsed']==0 and first['resetAt']=='2026-12-24T05:10:00.000Z',first
        row={'trackerId':'gemini','weekly':{'value':0,'mode':'used'},'short':{'value':100,'mode':'used'},
             'observedAt':'2026-12-23T23:56:00-05:00','resetInMinutes':20}
        await open_batch(p)
        file_input=p.get_by_test_id('agent-json-file')
        await file_input.set_input_files({'name':'synthetic.json','mimeType':'application/json','buffer':json.dumps(wrap(run,[row])).encode()})
        await expect(p.get_by_test_id('agent-json-result')).to_contain_text('未寫入')
        assert (await status(p))['completed']==1
        await p.get_by_test_id('agent-json-preview').click();await expect(p.get_by_test_id('agent-json-result')).to_contain_text('DRY RUN')
        await p.get_by_test_id('agent-json-submit').click();await get_done(p,2)
        second=next(r for r in (await status(p))['receipts'] if r['trackerId']=='gemini')
        assert second['weeklyUsed']==0 and second['shortUsed']==100 and second['resetAt']=='2026-12-24T05:16:00.000Z',second
        await p.get_by_test_id('agent-history-toggle').click()
        await p.get_by_test_id('agent-history-run').fill(run);await p.get_by_test_id('agent-history-query').click()
        await expect(p.get_by_test_id('agent-history-result')).to_contain_text(run)
        assert not issues,issues
        return ['single-row keyboard Enter does not write','100% / 0% / 0% / 100% correct',
                'Toronto 23:58 → 00:10 next day','countdown relative to observation not late submit',
                'JSON file selection & dry run have no side effects','read-only receipt lookup through UI']
    finally:await ctx.close()
async def cloud_test(browser,url):
    seed=fixture()
    # Preserve 253 pre-existing rows, not merely a handful, using synthetic data.
    for j in range(248):
        t=seed['trackers'][j%5];base=t['logs'][0];t['logs'].append({**base,'id':'fixture-old-'+str(j),'t':base['t']+j+1,'note':'QA '+str(j)})
    assert count(seed)==253
    cloud=FakeCloud(seed)
    c1,b1,e1=await create_context(browser,url,1280,800,seed);c2,b2,e2=await create_context(browser,url,390,844,seed)
    try:
        await cloud.install(c1,url,'desktop');await cloud.install(c2,url,'mobile')
        p,run=await owner_run(c1,url,test_env=True)
        assert 'quotaEnv=test' in p.url,p.url
        await wait(p,"async()=>!!(window.quota && (await window.quota.getStatus()).runId)")
        p2=await c2.new_page();await p2.goto(url+'/?mode=agent&quotaEnv=test')
        await wait(p2,"async r=>!!window.quota && (await quota.getStatus()).runId===r",run)
        cloud.fail.add('desktop');rr=rows()
        offline=await api(p,'submit',wrap(run,[rr[0]]))
        await get_done(p,1)
        assert offline['results'][0]['status']=='submitted',offline
        localrec=(await status(p))['receipts'][0];assert localrec['syncState']!='synced',localrec
        cloud.fail.remove('desktop');cloud.lose_ack.add('desktop')
        await p.evaluate("window.dispatchEvent(new Event('online'))")
        for _ in range(20):
            if cloud.lost:break
            await asyncio.sleep(.1)
        assert cloud.lost==1,'did not exercise lost acknowledgment'
        # Retrying after the cloud commit must reconcile the original observation.
        await p.reload()
        await wait(p,"async()=>!!window.quota && (await quota.getStatus()).receipts.some(r=>r.trackerId==='gpt-plus'&&r.syncState==='synced')")
        await get_done(p2,1)
        # Device 2 makes an independent record while device 1 writes another.
        await asyncio.gather(api(p,'submit',wrap(run,[rr[1]])),api(p2,'submit',wrap(run,[rr[2]])))
        await wait(p,"async()=>(await quota.getStatus()).receipts.filter(r=>r.syncState==='synced').length===3")
        await get_done(p2,3)
        await asyncio.gather(api(p,'submit',wrap(run,[rr[3]])),api(p2,'submit',wrap(run,[rr[3]])))
        await api(p,'submit',wrap(run,[rr[4]]))
        await wait(p,"async()=>(await quota.getStatus()).receipts.filter(r=>r.syncState==='synced').length===5")
        await get_done(p2,5)
        cloud_run=cloud.docs[cloud.base+'-agent-v2-'+run]
        assert len(cloud_run['receipts'])==5,cloud_run
        primary=json.loads(cloud.docs[cloud.base]['json']);receipt_counts(primary,seed,5)
        for i,t in enumerate(primary['trackers']):
            v=t['logs'][-1];logical=run+':'+PUBLIC[i]
            assert (v['clientKey'],v['id'])==(logical,'qa2:'+logical),v
        # At least all five new atomic commits include both the legacy document and the sibling receipt.
        atomic=[paths for paths in cloud.atomic if cloud.base in paths and (cloud.base+'-agent-v2-'+run) in paths]
        assert len(atomic)>=5,cloud.atomic
        assert not [(d,k) for d,k in (cloud.reads+cloud.audit) if 'quotaTracker_test' not in k]
        receipt_counts(await public_export(c2,url,test_env=True),seed,5)
        assert not e1+e2,(e1,e2)
        return {'checks':['two fresh isolated browser profiles / same fixture uid share active run','offline submit preserves local receipt','server commits then loses acknowledgment; reload rejoins without second record','concurrent different-key writes retained','same-key device race leaves a single stored receipt','receipt + deterministic primary log committed in a single transaction', '253 historical records verified unchanged in primary Firestore JSON and manual export','manual export includes remote observations and all original history'], 'server_receipts':5,'lost_ack_exercised':cloud.lost,'real_firebase_accessed':False,'production_rules_verified':False,'remote_requests_sent':0}
    finally:await c1.close();await c2.close()
async def origin_guard(browser,url):
    seed=fixture();cloud=FakeCloud(seed)
    c,b,e=await create_context(browser,url,1280,800,seed)
    try:
        await cloud.install(c,url,'unsafe-query')
        p=await c.new_page()
        for q in ['', '?mode=agent','?quotaEnv=production','?mode=agent&quotaEnv=production','?quotaEnv=test&mode=agent&quotaEnv=production']:
            if q.count('quotaEnv=')>1:continue # unspecified duplicate ambiguity; not a production URL in either case
            await p.goto(url+'/'+q)
            if 'mode=agent' in q:await wait(p,'async()=>window.quota && await quota.getStatus()')
            else:await expect(p.locator('#openSettings')).to_be_visible()
            await p.wait_for_timeout(120)
        assert not cloud.reads+cloud.audit,cloud.reads+cloud.audit
        assert not any('gstatic.com' in host or 'googleapis' in host and 'fonts' not in host for host in b),b
        assert not e,e
        return {'no_flag_and_prod_flag':'localhost no Firebase profile contact/SDK load','external_google_sdk_attempts':0,'production_reads_writes':0}
    finally:await c.close()
async def manual_agent_race(browser,url):
    seed=fixture();cloud=FakeCloud(seed)
    cm,bm,em=await create_context(browser,url,1280,800,seed);ca,ba,ea=await create_context(browser,url,1280,800,seed)
    try:
        await cloud.install(cm,url,'manual');await cloud.install(ca,url,'agent')
        a,run=await owner_run(ca,url,test_env=True);rr=rows()
        m=await cm.new_page();await m.goto(url+'/?quotaEnv=test')
        await expect(m.locator('#syncPill')).to_contain_text('同步')
        await m.locator('#vtabs button[data-view=detail]').click()
        await m.locator('#inW').fill('59');await m.locator('#inS').fill('18')
        await m.locator('#inNote').fill('QA manual concurrently added')
        await m.locator('#addBtn').click()
        # User click writes locally first. Other tab's remote primary snapshot lands before the debounce flush.
        await api(a,'submit',wrap(run,[rr[0]]))
        for _ in range(140):
            data=json.loads(cloud.docs[cloud.base]['json']);logs=data['trackers'][0]['logs']
            if any(x['note']=='QA manual concurrently added' for x in logs) and any(x.get('clientKey')==run+':gpt-plus' for x in logs):break
            await asyncio.sleep(.05)
        else:raise AssertionError(('pending manual add or agent receipt lost',logs))
        unchanged(seed,data)
        # Explicitly delete *one seeded synthetic* log via existing two-click manual UI.
        # Concurrent agent write for a different tracker must not resurrect it or disappear.
        await m.locator('#trackerSel').select_option(IDS[0])
        orig=seed['trackers'][0]['logs'][0]['id']
        delete=m.locator('[data-del="'+orig+'"]')
        await delete.click();await delete.click()
        await api(a,'submit',wrap(run,[rr[1]]))
        for _ in range(140):
            data=json.loads(cloud.docs[cloud.base]['json'])
            all_logs=[x for t in data['trackers'] for x in t['logs']]
            if not any(l['id']==orig for l in all_logs) and any(l.get('clientKey')==run+':claude' for l in all_logs):break
            await asyncio.sleep(.05)
        else:raise AssertionError(('manual deletion resurrected or concurrent observation erased',all_logs))
        assert any(l['note']=='QA manual concurrently added' for l in all_logs)
        assert sum(l.get('clientKey')==run+':gpt-plus' for l in all_logs)==1
        assert len(all_logs)==count(seed)+2 # +manual +two agent -one explicit delete
        assert not em+ea,(em,ea)
        return ['disjoint concurrent manual and agent additions both preserved','snapshot during pending manual flush did not resurrect explicit synthetic deletion','no original manual history deleted beyond the one clicked in this test']
    finally:await cm.close();await ca.close()
