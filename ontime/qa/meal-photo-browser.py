"""Fixture-only PWA integration check; reads/writes no account. Prereqs: Playwright, Pillow, Chromium.
Run from ontime/: python qa/meal-photo-browser.py [path/to/chromium].
"""
import io, sys, threading, contextlib, functools, shutil
from pathlib import Path
from datetime import datetime, timezone
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from PIL import Image
from playwright.sync_api import sync_playwright, expect

class Handler(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
    def end_headers(self):
        self.send_header('Cache-Control','no-store')
        return super().end_headers()

def fixture(color, exif=False):
    im=Image.new('RGB',(14,8),color); out=io.BytesIO()
    if exif:
        e=Image.Exif();e[34665]={36867:'2026:12:22 18:00:00',36881:'-05:00'}
        im.save(out,format='JPEG',exif=e)
    else: im.save(out,format='JPEG')
    return out.getvalue()

def run():
    root=Path(__file__).resolve().parents[1]
    server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory=root))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    base='http://127.0.0.1:'+str(server.server_port)+'/'
    chrome=sys.argv[1] if len(sys.argv)>1 else shutil.which('chromium')
    with sync_playwright() as p:
      browser=p.chromium.launch(executable_path=chrome,args=['--no-sandbox','--disable-dev-shm-usage'])
      context=browser.new_context(viewport={'width':390,'height':844},timezone_id='America/Toronto')
      errors=[];outgoing=[]
      def network(route):
          u=route.request.url
          if u.startswith(base) or u.startswith(('data:','blob:')): return route.continue_()
          if u.startswith('https://fonts.googleapis.com/'): return route.fulfill(status=200,content_type='text/css',body='')
          outgoing.append(u.split('?')[0]);return route.abort()
      context.route('**/*',network)
      page=context.new_page();page.on('pageerror',lambda e:errors.append(str(e)))
      page.goto(base+'#/meals',wait_until='networkidle')
      expect(page.locator('[data-photo-picker]')).to_have_count(1)
      page.evaluate("async()=>{await navigator.serviceWorker.ready;if(!navigator.serviceWorker.controller)await new Promise(r=>navigator.serviceWorker.addEventListener('controllerchange',r,{once:true}));}")
      # OS share target dispatch is emulated by an actual top-level multipart navigation under the worker.
      def share(color,metadata=False):
          with page.expect_navigation(wait_until='domcontentloaded'):
              page.evaluate("""b64=>{const f=document.createElement('form');f.enctype='multipart/form-data';f.method='POST';f.action='share-photo';
                const inp=document.createElement('input');inp.type='file';inp.name='photo';const dt=new DataTransfer();
                const b=Uint8Array.from(atob(b64),x=>x.charCodeAt(0));dt.items.add(new File([b],'fixture.jpg',{type:'image/jpeg'}));
                inp.files=dt.files;f.append(inp);document.body.append(f);f.submit();}""",__import__('base64').b64encode(fixture(color,metadata)).decode())
      def rows():
          return page.evaluate("async()=>{const s=await import('./js/store.js');return s.get().meals.map(({photo,...m})=>({...m,hasLocalPhoto:!!photo}));}")
      def add(t,name):
          return page.evaluate("""async args=>{const a=await import('./js/actions.js');const s=await import('./js/store.js');const id=a.saveMeal({start:args[0],name:args[1],confirmed:true});await s.flush();return id;}""",[t,name])
      def cachekeys():
          return page.evaluate("async()=>{const c=await caches.open('ontime-share-inbox');return(await c.keys()).length}")
      t=int(datetime(2026,12,22,23,0,tzinfo=timezone.utc).timestamp()*1000)
      # Synthetic clock is only used on a future actual test date. All fixtures are deliberately generic.
      a=add(t-5*60000,'測試餐'); b=add(t+15*60000,'另一餐')
      # Interrupting the network cannot lose a shared image; query reopens cached shell.
      context.set_offline(True); share('red',True)
      expect(page.get_by_text('飯相屬於邊一餐？')).to_be_visible()
      assert len(rows())==2 and all(not r['hasLocalPhoto'] for r in rows())
      page.locator('[data-photo-command=attach][data-photo-id="'+b+'"]').click()
      expect(page.get_by_text('飯相已存本機')).to_be_visible(); assert cachekeys()==0
      assert next(r for r in rows() if r['id']==b)['hasLocalPhoto']
      assert not next(r for r in rows() if r['id']==a)['hasLocalPhoto']
      page.locator('[data-photo-command=separate]').click()
      expect(page.get_by_text('已改為獨立一餐',exact=False)).to_be_visible()
      assert len(rows())==3 and not next(r for r in rows() if r['id']==b)['hasLocalPhoto']
      page.locator('[data-photo-command=undo]').click()
      expect(page.locator('[data-photo-command=undo]')).to_have_count(0)
      assert len(rows())==2 and all(not r['hasLocalPhoto'] for r in rows())
      share('blue',False);expect(page.get_by_text('飯相屬於邊一餐？')).to_be_visible()
      assert '收相時間' in page.locator('.photo-share-status').inner_text()
      page.locator('[data-photo-command=cancel]').click()
      expect(page.locator('.photo-share-status')).to_have_count(0)
      assert cachekeys()==0 and len(rows())==2
      # Picker is available even where native share is absent. An EXIF photo well outside of an
      # existing meal can be added; attachment uses the built-in compressor and normal data store.
      page.evaluate("""async()=>{const a=await import('./js/actions.js');const s=await import('./js/store.js'); for(const m of s.get().meals.slice())a.deleteMeal(m.id);await s.flush();}""")
      page.locator('[data-photo-picker]').set_input_files({'name':'fixture.jpg','mimeType':'image/jpeg','buffer':fixture('green',True)})
      expect(page.get_by_text('飯相已存本機')).to_be_visible()
      saved=rows();assert len(saved)==1 and saved[0]['start']==t and saved[0]['hasLocalPhoto']
      page.evaluate("""async()=>{const a=await import('./js/actions.js');const s=await import('./js/store.js');a.saveMeal({id:s.get().meals[0].id,name:'手動改名'});await s.flush();}""")
      page.locator('[data-photo-command=undo]').click()
      expect(page.get_by_text('這一餐已被修改',exact=False)).to_be_visible()
      assert rows()[0]['name']=='手動改名' and rows()[0]['hasLocalPhoto']
      page.reload(wait_until='domcontentloaded');expect(page.locator('[data-photo-picker]')).to_have_count(1);assert rows()[0]['name']=='手動改名'
      assert not errors,errors;assert not outgoing,outgoing
      print('PASS: Chromium 390x844, controlled offline share POST/303 and fallback picker, EXIF/no-EXIF, ambiguous choice, consumed/cancelled inbox cleanup, split/targeted undo, conflict and disk reload; no external data calls or pageerror.')
      context.close();browser.close()
    server.shutdown();server.server_close()
if __name__=='__main__':run()
