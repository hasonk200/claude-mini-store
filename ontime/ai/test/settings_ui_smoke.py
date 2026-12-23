"""Open the real /#/settings entry in two clean Chromium profiles.
CHROMIUM_BIN overrides the Playwright executable; optional QA_SCREENSHOT_DIR
captures redacted, synthetic screenshots. No production or external network.
"""
import json
import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

class Local(SimpleHTTPRequestHandler):
    def log_message(self, *args): pass

HOST = "northamerica-northeast2-dicky-orbit-notes-2026.cloudfunctions.net"
MOCK_GRANT = "fixture-muse"
CHANGE = "c" * 64
PROPOSAL = "e" * 64
TOKEN = "demo_" + ("r" * 55)  # Synthetic; never copied, logged or exported.
MOCK_IDENTITY = """(() => {const fake={name:'ontime',options:{
  projectId:'dicky-quota-tracker-2026',appId:'1:842127145324:web:9fa42fb22d04a9d9c59b49'},
  auth:()=>({currentUser:{getIdToken:async()=> 'fixture-settings-id'},authStateReady:async()=>{}})};
  window.firebase={apps:[fake],auth:{},initializeApp:()=>fake};
})()"""

def verify(browser, origin, width, height):
    cx = browser.new_context(viewport={"width":width,"height":height},has_touch=width<600,
                             is_mobile=width<600,device_scale_factor=1,locale="zh-HK",
                             timezone_id="America/Toronto",service_workers="block")
    page = cx.new_page()
    page.set_default_timeout(6000)
    failures, events = [], []
    state = {"revoked":False,"undone":False,"new":False}
    def intercept(route):
        req=route.request; u=urlsplit(req.url)
        if u.netloc==urlsplit(origin).netloc: return route.continue_()
        if u.hostname=="fonts.googleapis.com" and req.resource_type=="stylesheet":
            return route.fulfill(status=200,content_type="text/css",body="/* offline font fallback fixture */")
        if u.hostname!=HOST or not u.path.startswith("/ontimeApi/manage/"):
            failures.append("unexpected attempted external URL: "+str(u.hostname));return route.abort()
        headers={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Methods":"GET,POST,DELETE,OPTIONS",
                 "Access-Control-Allow-Headers":"Authorization,Content-Type","Cache-Control":"no-store"}
        if req.method=="OPTIONS": return route.fulfill(status=204,headers=headers)
        path=u.path.removeprefix("/ontimeApi")
        assert req.headers.get("authorization")=="Bearer fixture-settings-id"
        events.append((req.method,path,None if req.method!="POST" else req.post_data_json))
        code=200
        if path=="/manage/config":
            data={"mcpUrl":"https://muse-fixture.invalid/mcp"}
        elif path=="/manage/grants":
            grants=[] if state["revoked"] else [{"id":MOCK_GRANT,"name":"床頭 Muse（測試）","scopes":["ontime:read","ontime:write"]}]
            if state["new"]: grants.append({"id":"fixture-macro","name":"手機自動打卡（測試）","scopes":["ontime:auto"]})
            data={"grants":grants}
        elif path=="/manage/changes":
            expired={"op":"log_meal","changeId":"d"*64,"stampedAt":1793644200000,
                     "changedCount":1,"undoAvailable":False}
            current={"op":"log_wake_up","changeId":CHANGE,"stampedAt":1798016400000,
                     "changedCount":1,"undoAvailable":True}
            data={"items":[expired] if state["undone"] else [current,expired]}
        elif path=="/manage/auto-prefs":  # Present when PR4 is layered on top.
            data={"prefs":{}}
        elif path=="/manage/grants/"+MOCK_GRANT and req.method=="DELETE":
            state["revoked"]=True;code=204;data=None
        elif path=="/manage/changes/"+CHANGE+"/undo" and req.method=="POST":
            if req.post_data_json.get("confirmed"):
                assert req.post_data_json["proposalId"]==PROPOSAL
                state["undone"]=True;data={"ok":True,"status":"committed","spokenSummary":"已核實復原。"}
            else:
                assert req.post_data_json.get("requestId")
                data={"ok":True,"status":"needs_confirmation","proposalId":PROPOSAL,
                      "reasons":["older-than-seven-days"],"changedCount":1}
        elif path=="/manage/tokens" and req.method=="POST":
            assert req.post_data_json=={"name":"手機自動打卡（測試）","mode":"auto"}
            state["new"]=True;data={"id":"fixture-macro","token":TOKEN}
        else:
            failures.append("unexpected mocked management path "+path);return route.abort()
        return route.fulfill(status=code,headers=headers,content_type="application/json",body=None if code==204 else json.dumps(data))
    cx.route("**/*",intercept)
    page.add_init_script(MOCK_IDENTITY)
    page.on("pageerror",lambda e:failures.append(str(e)))
    def no_overflow(stage):
        metrics=page.evaluate("""() => [innerWidth,document.documentElement.scrollWidth,
            document.querySelector('[data-ai-panel]').getBoundingClientRect().right]""")
        assert metrics[1]<=metrics[0]+1 and metrics[2]<=metrics[0]+1, (width,stage,metrics)
    def screenshot(name):
        dest=os.getenv("QA_SCREENSHOT_DIR")
        if dest:
            root=Path(dest);root.mkdir(parents=True,exist_ok=True)
            page.screenshot(path=str(root/f"settings-{width}-{name}.png"),animations="disabled")
    try:
        page.goto(origin+"/#/settings",wait_until="networkidle")
        expect(page.get_by_role("heading",name="我的",exact=True)).to_be_visible()
        panel=page.locator("[data-ai-panel]");summary=panel.locator(":scope > summary")
        expect(summary).to_be_visible();assert not panel.evaluate("n=>n.open");assert not events
        summary.click();expect(panel.locator("[data-ai-links]")).to_be_hidden();assert not events
        panel.locator('[data-ai-act="load"]').click()
        expect(panel.locator("[data-ai-grants]")).to_contain_text("床頭 Muse（測試）")
        expect(panel.locator("[data-ai-history]")).to_contain_text("起身")
        expect(panel.locator("[data-ai-history]")).to_contain_text("已過 14 日復原期限")
        expect(panel.locator('[data-ai-act="undo"]')).to_have_count(1)
        assert panel.locator('[data-ai-act="undo"]').get_attribute("data-id")==CHANGE
        expect(panel.locator("[data-ai-url]")).to_have_value("https://muse-fixture.invalid/mcp")
        no_overflow("open");screenshot("open")
        rev=panel.locator('[data-ai-act="revoke"][data-id="'+MOCK_GRANT+'"]')
        page.once("dialog",lambda d:d.dismiss());rev.click()
        assert not any(x[0]=="DELETE" for x in events)
        page.once("dialog",lambda d:d.accept());rev.click()
        expect(panel.locator("[data-ai-grants]")).to_have_text("未有已授權連線。")
        und=panel.locator('[data-ai-act="undo"]')
        page.once("dialog",lambda d:d.dismiss());und.click()
        assert not any(x[0]=="POST" and x[1].endswith("/undo") for x in events)
        # Two separate visible confirmations in this example (old change).
        seen=[]
        def agree(dialog):
            seen.append(dialog.message);dialog.accept()
        page.on("dialog",agree);und.click()
        expect(panel.locator("[data-ai-status]")).to_have_text("已核實復原。")
        page.remove_listener("dialog",agree)
        assert len(seen)==2 and "仍未寫入" in seen[1]
        requests=[r[2] for r in events if r[1].endswith("/undo")]
        assert len(requests)==2 and requests[0]["requestId"]==requests[1]["requestId"]
        assert state["undone"]
        panel.get_by_text("建立捷徑專用憑證",exact=True).click()
        expect(panel.locator("[data-ai-mode]")).to_have_value("auto")
        panel.locator("[data-ai-name]").fill("手機自動打卡（測試）")
        page.once("dialog",lambda d:d.accept());panel.locator('[data-ai-act="make"]').click()
        secret=panel.locator("[data-ai-secret]")
        expect(secret).to_have_text(TOKEN);expect(panel.locator("[data-ai-grants]")).to_contain_text("手機自動打卡（測試）")
        no_overflow("one-use-synthetic-token")
        assert TOKEN not in page.evaluate("JSON.stringify(localStorage)+JSON.stringify(sessionStorage)+document.cookie")
        summary.click();expect(secret).to_be_hidden()
        summary.click();assert secret.text_content()==""
        screenshot("after")
        assert len([x for x in events if x[0]=="DELETE"])==1
        assert not failures,failures
        print(f"PASS {width}×{height}: real /#/settings, no initial AI calls; loaded named grant, confirmed revoke, preview+undo with same id, scoped one-time token, no overflow/JS errors. Mocked HTTPS only.")
    finally: cx.close()

def main():
    server=ThreadingHTTPServer(("127.0.0.1",0),partial(Local,directory=Path(__file__).resolve().parents[2]))
    thread=Thread(target=server.serve_forever,daemon=True);thread.start()
    try:
        with sync_playwright() as p:
            opts={"headless":True}
            if os.getenv("CHROMIUM_BIN"):opts["executable_path"]=os.environ["CHROMIUM_BIN"]
            browser=p.chromium.launch(**opts)
            try:
                for w,h in [(1280,800),(390,844)]:
                    verify(browser,"http://127.0.0.1:"+str(server.server_port),w,h)
            finally:browser.close()
    finally:
        server.shutdown();server.server_close()

if __name__=="__main__":main()
