"""Offline UI acceptance: replay PWA owner consent; only synthetic identities.
Run with Playwright locally; optional CHROMIUM_BIN points to an installed Chromium.
No production request is allowed through the route interceptor.
"""
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
import json
import os
from threading import Thread
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright, expect

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_): pass

def main():
    root = Path(__file__).resolve().parents[2]
    server = ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=root))
    thread = Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        origin = "http://127.0.0.1:" + str(server.server_address[1])
        with sync_playwright() as pw:
            options = {"headless": True}
            if os.getenv("CHROMIUM_BIN"): options["executable_path"] = os.environ["CHROMIUM_BIN"]
            browser = pw.chromium.launch(**options)
            try:
                for width, choice, can_write in [(390, "read", True), (1280, "deny", False)]:
                    context = browser.new_context(viewport={"width": width, "height": 844})
                    page = context.new_page()
                    errors, events = [], []
                    page.on("pageerror", lambda e: errors.append(str(e)))
                    def route(req):
                        u = urlparse(req.request.url)
                        if u.netloc == urlparse(origin).netloc:
                            return req.continue_()
                        if u.netloc == "muse.example":
                            return req.fulfill(status=200, content_type="text/plain", body="SIMULATED CALLBACK")
                        if u.hostname != "northamerica-northeast2-dicky-orbit-notes-2026.cloudfunctions.net":
                            raise AssertionError("Unanticipated network host: " + str(u.hostname))
                        hdr = {"Access-Control-Allow-Origin": origin, "Access-Control-Allow-Methods":"GET,POST,OPTIONS",
                               "Access-Control-Allow-Headers":"Authorization,Content-Type", "Cache-Control":"no-store"}
                        if req.request.method == "OPTIONS":
                            return req.fulfill(status=204,headers=hdr)
                        assert req.request.headers["authorization"] == "Bearer fake-owner-token"
                        events.append((req.request.method,u.path))
                        if req.request.method == "GET":
                            payload = {"destination":"muse.example","name":"muse.example","canWrite":can_write}
                        else:
                            assert req.request.post_data_json == {"choice":choice}
                            payload = {"redirect":"https://muse.example/callback?"+("error=access_denied" if choice=="deny" else "code=one-use-fixture")}
                        return req.fulfill(status=200, headers=hdr,content_type="application/json",body=json.dumps(payload))
                    page.route("**/*", route)
                    page.add_init_script("""(() => {
                      const user={getIdToken:async()=> 'fake-owner-token'};
                      const a={currentUser:user,authStateReady:async()=>{}};
                      const app={name:'ontime',options:{projectId:'dicky-quota-tracker-2026',appId:'1:842127145324:web:9fa42fb22d04a9d9c59b49'},auth:()=>a};
                      window.firebase={apps:[app],auth:{},initializeApp:()=>app};
                    })()""")
                    page.goto(origin + "/connect.html")
                    expect(page.locator("#login")).to_be_hidden()
                    assert events == []
                    page.goto(origin + "/connect.html#request=" + "R"*43)
                    page.reload()  # fragment-only changes on an already-open static page do not re-import its module
                    expect(page.locator("#login")).to_be_visible()
                    expect(page.locator("#choices")).to_be_hidden()
                    assert events == []
                    page.locator("#login").click()
                    expect(page.locator("#destination")).to_have_text("授權後返回：muse.example")
                    if not can_write: expect(page.locator("#write")).to_be_hidden()
                    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
                    page.locator("#"+choice).click()
                    page.wait_for_url("https://muse.example/callback?*")
                    assert len(events)==2 and events[-1][0]=="POST" and not errors
                    print(f"{width}px: consent {choice}, expected callback, no preventable scrolling or JS errors; no live network")
                    context.close()
            finally:
                browser.close()
    finally:
        server.shutdown()
        server.server_close()

if __name__=="__main__":main()

