"""Pictures and checks of quota-tracker at given refs. Made-up figures only, own local server, no account."""
import asyncio,json,subprocess,sys,threading,http.server,functools,traceback
from pathlib import Path
from playwright.async_api import async_playwright
HERE=Path(__file__).parent;OUT=Path('/tmp/out');OUT.mkdir(parents=True,exist_ok=True)
plan=json.loads((HERE/'plan.json').read_text())
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a):pass
def serve(ref):
    d=Path('/tmp/src')/ref.replace('/','_')
    if not d.exists():
        d.mkdir(parents=True)
        a=subprocess.run(['git','archive',ref,'quota-tracker'],check=True,capture_output=True).stdout
        subprocess.run(['tar','x','-C',str(d)],input=a,check=True)
    s=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Q,directory=str(d)))
    threading.Thread(target=s.serve_forever,daemon=True).start()
    return f'http://127.0.0.1:{s.server_port}/quota-tracker/'
OVER='''()=>{const w=document.documentElement.clientWidth,o=[];
if(document.documentElement.scrollWidth>w)o.push('PAGE '+document.documentElement.scrollWidth+'>'+w);
for(const e of document.querySelectorAll('body *')){const r=e.getBoundingClientRect();if(!r.width||e.closest('svg'))continue;
 if(r.right>w+1||r.left<-1)o.push('OUT '+e.tagName+'.'+e.className+'#'+e.id+' '+Math.round(r.left)+'..'+Math.round(r.right));
 const c=getComputedStyle(e);if(e.children.length===0&&e.textContent.trim()&&e.scrollWidth>e.clientWidth+1&&c.display!=='inline'&&c.overflow!=='visible')o.push('CUT '+e.className+' '+e.textContent.trim().slice(0,40));}
return [...new Set(o)].slice(0,30)}'''
async def main():
    log={};urls={};bad=0
    async with async_playwright() as pl:
        b=await pl.chromium.launch(channel='chrome')
        sem=asyncio.Semaphore(6)
        for j in plan['jobs']:
            if j['ref'] not in urls:urls[j['ref']]=serve(j['ref'])
        async def one(j):
          nonlocal bad
          async with sem:
            n=j['name'];r=log[n]={}
            try:
                ref=j['ref']
                c=await b.new_context(viewport={'width':j.get('w',390),'height':j.get('h',844)},device_scale_factor=j.get('scale',2),color_scheme=j.get('theme','light'),timezone_id='America/Toronto',locale='zh-HK',has_touch=j.get('w',390)<600)
                async def gate(route):
                    u=route.request.url
                    if u.startswith('http://127.0.0.1') or u.startswith('data:') or u.startswith('blob:') or u.startswith('https://fonts.g'):await route.continue_()
                    else:r.setdefault('blocked',[]).append(u);await route.abort()
                await c.route('**/*',gate)
                p=await c.new_page();errs=r['errors']=[]
                p.on('pageerror',lambda e:errs.append(str(e)))
                await p.clock.set_fixed_time(j.get('now',plan['now']))
                seed=plan['seeds'][j['seed']] if j.get('seed') else None
                view=j.get('view','overview')
                await p.goto(urls[ref]+'icons/icon.svg')
                await p.evaluate("([s,v])=>{localStorage.clear();if(s)localStorage.setItem('quota-tracker-v1',JSON.stringify(s));localStorage.setItem('quota-tracker-view',v)}",[seed,view])
                await p.goto(urls[ref]+j.get('query',''))
                await p.evaluate('document.fonts.ready')
                if j.get('css'):await p.add_style_tag(content=j['css'])
                await p.wait_for_timeout(700)
                for a in j.get('do',[]):
                    k=a[0]
                    if k=='click':await p.click(a[1])
                    elif k=='fill':await p.fill(a[1],a[2])
                    elif k=='select':await p.select_option(a[1],a[2])
                    elif k=='reload':await p.reload();await p.wait_for_timeout(500)
                    elif k=='wait':await p.wait_for_timeout(a[1])
                    elif k=='press':await p.keyboard.press(a[1])
                    elif k=='file':await p.set_input_files(a[1],{'name':'b.json','mimeType':'application/json','buffer':json.dumps(plan['seeds'][a[2]]).encode()})
                    elif k=='eval':r.setdefault('eval',[]).append(await p.evaluate(a[1]))
                    elif k=='text':r.setdefault('text',[]).append(await p.inner_text(a[1]))
                    elif k=='clock':await p.clock.set_fixed_time(a[1])
                await p.wait_for_timeout(400)
                r['overflow']=await p.evaluate(OVER)
                if j.get('dump'):r['dump']=await p.evaluate(j['dump'])
                if j.get('shot',True):
                    if j.get('clip'):await p.screenshot(path=OUT/(n+'.png'),clip=j['clip'],full_page=True)
                    elif j.get('el'):await p.locator(j['el']).first.screenshot(path=OUT/(n+'.png'))
                    else:await p.screenshot(path=OUT/(n+'.png'),full_page=j.get('full',True))
                await c.close()
            except Exception:
                bad+=1;r['FAILED']=traceback.format_exc()[-1500:]
        await asyncio.gather(*[one(j) for j in plan['jobs']])
        await b.close()
    from concurrent.futures import ThreadPoolExecutor
    def go(cmd):
        x=subprocess.run(cmd['sh'],shell=True,capture_output=True,text=True);log['$ '+cmd['name']]={'exit':x.returncode,'tail':(x.stdout+x.stderr)[-4000:]}
    with ThreadPoolExecutor(4) as ex:list(ex.map(go,plan.get('run',[])))
    (OUT/'log.json').write_text(json.dumps(log,ensure_ascii=False,indent=1));print(json.dumps(log,ensure_ascii=False,indent=1)[:60000])
asyncio.run(main())
