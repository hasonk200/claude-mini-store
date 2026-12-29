"""Render pinned previous and candidate manual views against identical offline fixtures."""
from datetime import datetime, timezone
from io import BytesIO
import json, os, subprocess
from pathlib import Path
from PIL import Image, ImageChops
from playwright.async_api import expect
from browser_checks import APP, IDS, VIEWPORTS, create_context, fixture
# Production UI immediately before subscription-aware settings; earlier releases redesigned the dashboard.
BASE='3bc246ab1d627f8d6fe4f7a3f5102a7a4dcad310'
CLOCK=datetime(2026,12,23,17,0,0,tzinfo=timezone.utc)
async def render(browser,url,w,h,theme,seed,old_html=None):
    ctx,blocked,issues=await create_context(browser,url,w,h,seed)
    try:
        if old_html:
            await ctx.route(url+'/',lambda r:r.fulfill(status=200,body=old_html,content_type='text/html;charset=UTF-8'))
        p=await ctx.new_page()
        await p.clock.set_fixed_time(CLOCK)
        await p.emulate_media(color_scheme=theme)
        await p.goto(url+'/')
        await expect(p.locator('#overviewView')).to_be_visible()
        shots={};controls={}
        for mode in ('overview','detail','settings'):
            if mode=='detail':await p.locator('#vtabs button[data-view=detail]').click()
            elif mode=='settings':await p.locator('#openSettings').click()
            await p.evaluate('document.fonts.ready');await p.mouse.move(0,0)
            await p.evaluate("()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
            snap=await p.screenshot(animations='disabled',caret='hide')
            shots[mode]=snap
            # ARIA snapshot (roles, names, visible relations); ignore only clock icon animations.
            controls[mode]=await p.locator('body').aria_snapshot()
        assert not issues,issues
        return shots,controls
    finally:await ctx.close()
async def parity_suite(browser,url):
    """Original comes from git, never a production request; snapshots contain synthetic data only."""
    original=subprocess.check_output(['git','show',BASE+':quota-tracker/index.html'],cwd=APP)
    seed=fixture()
    for t in seed['trackers']:
        t['weekDay']=1;t['logs'][0]['t']=int(CLOCK.timestamp()*1000)-24*60*60*1000
    results=[]
    for w,h in VIEWPORTS:
        for theme in ('light','dark'):
            a,controls_a=await render(browser,url,w,h,theme,seed,original)
            b,controls_b=await render(browser,url,w,h,theme,seed)
            for mode in a:
                old=Image.open(BytesIO(a[mode])).convert('RGB');new=Image.open(BytesIO(b[mode])).convert('RGB')
                diff=ImageChops.difference(old,new)
                changed=sum(1 for rgb in diff.getdata() if rgb!=(0,0,0))
                same=controls_a[mode]==controls_b[mode]
                if changed or not same:
                    import difflib
                    print('manual parity discrepancy:',w,theme,mode,changed,diff.getbbox(),''.join(difflib.unified_diff(controls_a[mode].splitlines(True),controls_b[mode].splitlines(True)))[:4500],flush=True)
                results.append(dict(width=w,height=h,theme=theme,view=mode,changed_pixels=changed,accessible_tree_identical=same))
            if os.environ.get('QUOTA_QA_SCREENS'):
                # Keep the two representative after shots; baseline is independently reproducible.
                path=Path(os.environ['QUOTA_QA_SCREENS']);(path/f'manual-{w}-{theme}.png').write_bytes(b['overview'])
    assert all(r['changed_pixels']==0 and r['accessible_tree_identical'] for r in results),'manual pixel/ARIA comparison failed; see case output'
    return {'baseline':BASE,'fixed_clock':CLOCK.isoformat(),'cases':results,'external_requests_sent':0}
