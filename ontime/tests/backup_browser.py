"""Run CHROMIUM=/path/to/chrome python3 tests/backup_browser.py with Python Playwright.
Only temporary browser contexts and the ontime-demo database are used.
"""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread
import os, json, shutil
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def download(page, action, path):
    with page.expect_download() as event:
        page.locator(f'[data-action="{action}"]').click()
    event.value.save_as(path)


def open_section(page, key):
    panel = page.locator(key)
    if not panel.evaluate('el => el.open'):
        panel.locator('summary').first.click()


def check(browser, origin, path, zone, original=None):
    ctx = browser.new_context(viewport={'width':390,'height':844}, timezone_id=zone,
                              reduced_motion='reduce', service_workers='block')
    ctx.route('**/*', lambda r: r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
    page = ctx.new_page()
    page.set_default_timeout(5000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(origin+'/?demo=1&nosw&now=2026-12-29T23:00#/settings')
    expect(page.locator('.demo-banner')).to_be_visible()
    page.evaluate("async()=> (await import('./js/store.js')).flush()")
    def raw():
        return page.evaluate("async()=> (await import('./js/store.js')).get()")
    def undo():
        return page.evaluate("async()=> (await import('./js/store.js')).canUndo()")
    def select(name):
        page.locator('[data-action="import-json"]').set_input_files(path/name)
    def recovery():
        download(page,'recovery-download',path/'recover.json')
        return json.loads((path/'recover.json').read_text())['data']
    def cleared():
        open_section(page,'details[aria-label="安裝與示範"]')
        page.locator('[data-action="clear-all"]').click()
        page.locator('[data-action="clear-all"][data-confirmed]').click()
        expect(page.locator('#toast')).to_contain_text('已備份並清除')
        assert not raw()['sessions'] and undo()
    if original is None:
        download(page,'export-json',path/'backup.json')
        download(page,'export-full-csv',path/'backup.csv')
        original = json.loads((path/'backup.json').read_text())['data']
        assert original == raw() and original['sessions'] and original['meals']
        cleared()
        open_section(page,'[data-pref="setRestore"]')
        assert recovery() == original
        select('backup.json')
        expect(page.locator('#toast')).to_contain_text('沒有變更')
        assert undo() and not raw()['sessions'] and recovery() == original
        page.evaluate("async()=> (await import('./js/store.js')).undo()")
        assert len(raw()['sessions']) == len(original['sessions'])
        cleared()
        saved = recovery()
        partial_data = json.loads((path/'backup.json').read_text())
        partial_data['data']['meals'].append(dict(original['meals'][0],id='extra'))
        (path/'mixed.json').write_text(json.dumps(partial_data))
        select('mixed.json')
        expect(page.get_by_role('alertdialog')).to_contain_text('會略過')
        page.get_by_role('button',name='取消').click()
        assert not raw()["meals"] and recovery() == saved and undo()
        select('mixed.json')
        page.evaluate("async()=> (await import('./js/store.js')).update(d=>d.settings.name='新改動')")
        page.locator('[data-action="import-confirm"]').click()
        expect(page.locator('#toast')).to_contain_text('資料剛有更新')
        assert not raw()['meals']
        select('mixed.json')
        page.locator('[data-action="import-confirm"]').click()
        expect(page.locator('#toast')).to_contain_text('已合併')
        assert [x['id'] for x in raw()['meals']]==['extra']
        page.locator('#toast [data-action="undo"]').click()
        assert not raw()['meals']
        file = 'backup.json'
    else:
        open_section(page,'[data-pref="setRestore"]')
        file = 'backup.csv'
    page.locator('input[value="replace"][name=importMode]').check()
    select(file)
    page.locator('[data-action="import-confirm"]').click()
    expect(page.locator('#toast')).to_contain_text('已還原完整備份')
    page.evaluate("async()=> (await import('./js/store.js')).flush()")
    page.reload()
    expect(page.locator('.demo-banner')).to_be_visible()
    def content(data):
        return {k:[{a:b for a,b in x.items() if a!='updatedAt'} for x in rows]
                for k,rows in data.items() if isinstance(rows,list)}
    assert content(raw()) == content(original)
    assert raw()['settings']['name'] == original['settings']['name']
    assert page.evaluate('async()=> (await indexedDB.databases()).map(d=>d.name)') == ['ontime-demo']
    assert not errors, errors
    print(zone, file, len(original['sessions']), 'sessions,', len(original['meals']), 'meals, all record lists preserved')
    ctx.close()
    return original


if __name__ == '__main__':
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(ROOT))) as server, TemporaryDirectory() as tmp:
        Thread(target=server.serve_forever,daemon=True).start()
        origin='http://127.0.0.1:'+str(server.server_port)
        try:
            with sync_playwright() as pw:
                browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM') or shutil.which('chromium'))
                seed=check(browser,origin,Path(tmp),'America/Toronto')
                check(browser,origin,Path(tmp),'Asia/Hong_Kong',seed)
                browser.close()
        finally:
            server.shutdown()
