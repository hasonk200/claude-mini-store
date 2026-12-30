#!/usr/bin/env python3
"""Isolated browser checks. A new ephemeral Chromium profile, local static server only.
Install Playwright for Python and Chromium (or set CHROMIUM). No attached browser,
credentials, production data, hosting access, Firebase project or emulator required.
"""
from __future__ import annotations
import argparse, asyncio, functools, json, os, shutil, threading, time
from zoneinfo import ZoneInfo
from contextlib import contextmanager
from datetime import datetime, timezone, timedelta
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
from playwright.async_api import async_playwright, expect

APP = Path(__file__).resolve().parents[1]
KEY = 'quota-tracker-v1'
IDS = ['t_001', 't_002', 't_003', 't_004', 't_005']
NAMES = ['gpt plus', 'Claude', 'Gemini', 'antigravity', 'muse']
VIEWPORTS = [(1280,800),(390,844)]
def iso(d): return d.isoformat(timespec='milliseconds')
def fixture():
    now = int(time.time()*1000)
    reset_day=(datetime.now(ZoneInfo('America/Toronto')).weekday()+1-3)%7
    return {'version':1,'active':IDS[0],'trackers':[
        {'id':tid,'name':n,'weekDay':reset_day,'weekTime':'07:35','sessionHours':5,
         'warnAt':81,'sessionResetAt':None,'modeW':'used','modeS':'used',
         'autoReset':False,'icon':'auto','iconData':'','stopped':False,
         'logs':[{'id':'preserve-'+tid,'t':now-24*3600*1000,'s':None,'w':13,
                  'r':None,'weeklyReset':False,'note':'QA fixture · 歷史資料'}]} for tid,n in zip(IDS,NAMES)]}
class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
@contextmanager
def serve():
    server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(QuietHandler,directory=str(APP)))
    thread=threading.Thread(target=server.serve_forever,daemon=True)
    thread.start()
    try: yield 'http://127.0.0.1:'+str(server.server_port)
    finally: server.shutdown();server.server_close();thread.join()
async def create_context(browser,url,w,h,seed,extra='',*,zone='America/Toronto'):
    ctx=await browser.new_context(viewport={'width':w,'height':h},timezone_id=zone,locale='zh-HK',service_workers='block',reduced_motion='reduce')
    blocked=[]
    async def local_only(route):
        u=route.request.url
        if u.startswith(url+'/') or u.startswith(('data:', 'blob:')):
            await route.continue_()
        else:
            blocked.append(urlsplit(u).netloc)
            # CDN is deliberately absent; substitute an empty script/stylesheet.
            await route.fulfill(status=200,body='',content_type='application/javascript' if route.request.resource_type=='script' else 'text/plain')
    await ctx.route('**/*',local_only)
    # Only initialize an empty fixture origin; a reload/new tab must not reset it.
    await ctx.add_init_script('if (location.origin === '+json.dumps(url)+') { if (!localStorage.getItem('+json.dumps(KEY)+')) localStorage.setItem('+json.dumps(KEY)+', '+json.dumps(json.dumps(seed,ensure_ascii=False))+');'+extra+'}')
    issues=[]
    ctx.on('page',lambda p:p.on('pageerror',lambda e:issues.append(str(e))))
    return ctx,blocked,issues
async def state(pg): return await pg.evaluate('(k) => JSON.parse(localStorage.getItem(k))',KEY)
def unchanged(seed,latest):
    for t in seed['trackers']:
        out=next(s for s in latest['trackers'] if s['id']==t['id'])
        for item in t['logs']: assert item in out['logs'], 'original history lost/edited for '+t['name']
def count(s): return sum(len(t['logs']) for t in s['trackers'])
async def manual(browser,url,w,h):
    seed=fixture()
    ctx,blocked,issues=await create_context(browser,url,w,h,seed)
    try:
        p=await ctx.new_page();await p.goto(url+'/')
        await expect(p.locator('#overviewView')).to_be_visible()
        await p.locator('#vtabs button[data-view=detail]').click()
        start=time.perf_counter()
        # Time only five-scripted-entry UI flow, not account collection or human dwell time.
        for i,tid in enumerate(IDS):
            await p.locator('#trackerSel').select_option(tid)
            await p.locator('#inW').fill(str(i*25))
            await p.locator('#inS').fill('' if i==4 else str(i))
            await p.locator('#addBtn').click()
        ms=round((time.perf_counter()-start)*1000,1)
        out=await state(p);assert count(out)==count(seed)+5
        unchanged(seed,out)
        for i,t in enumerate(out['trackers']):
            assert (t['logs'][-1]['w'],t['logs'][-1]['s'])==(i*25,None if i==4 else i)
        await p.reload();assert count(await state(p))==count(seed)+5
        await p.locator('#openSettings').click();await expect(p.locator('#settings')).to_be_visible()
        await p.locator('#sClose').click()
        assert not issues,issues
        return {'input_ui_ms':ms,'new_records':5,'retained_originals':5,'remote_requests_sent':0,'stubbed_hosts':sorted(set(blocked)),'uncaught_page_errors':issues}
    finally: await ctx.close()
async def main():
    ap=argparse.ArgumentParser();ap.add_argument('--suite',choices=('manual','local','cloud','parity','all'),default='all');ap.add_argument('--json',type=Path);ap.add_argument('--screenshots',type=Path);args=ap.parse_args()
    if args.screenshots:
        args.screenshots.mkdir(parents=True,exist_ok=True);os.environ['QUOTA_QA_SCREENS']=str(args.screenshots.resolve())
    results={'fixture_only':True,'network':'localhost only','manual':[]}
    async with async_playwright() as pl:
        exe=os.environ.get('CHROMIUM') or shutil.which('chromium') or shutil.which('google-chrome')
        browser=await pl.chromium.launch(executable_path=exe,headless=True)
        try:
            results['chromium']=browser.version
            with serve() as url:
                if args.suite in ('manual','all'):
                    for w,h in VIEWPORTS:
                        for i in range(3):
                            results['manual'].append(dict(width=w,trial=i+1,**await asyncio.wait_for(manual(browser,url,w,h),45)))
                if args.suite in ('all','parity'):
                    from manual_parity import parity_suite
                    results['manual_parity']=await asyncio.wait_for(parity_suite(browser,url),120)
                if args.suite not in ('manual','parity'):
                    from agent_checks import agent_suite
                    results['agent']=await asyncio.wait_for(agent_suite(browser,url,args.suite),160)
        finally: await browser.close()
    body=json.dumps(results,ensure_ascii=False,indent=2)
    if args.json: args.json.write_text(body+'\n')
    print(body)
if __name__=='__main__':asyncio.run(main())
