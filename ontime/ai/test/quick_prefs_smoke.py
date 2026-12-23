"""Device opt-ins via the real Settings entry, with NO live sign-in/network.
Run after stacking PRs: CHROMIUM_BIN=/usr/bin/chromium python test/quick_prefs_smoke.py
--standalone-card only for testing a PR4 card on its parent before shell hooks land.
"""
import argparse
import json
import os
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright
from settings_ui_smoke import Local, HOST, MOCK_IDENTITY


def run(browser, origin, width, height, allow_fixture):
    c = browser.new_context(viewport={"width": width, "height": height},
                            has_touch=width < 600, is_mobile=width < 600,
                            service_workers="block", timezone_id="America/Toronto")
    page = c.new_page()
    page.add_init_script(MOCK_IDENTITY)
    touched, errors, prefs = [], [], {}
    fail_save = False
    locator = "[data-quick-prefs]"

    def intercept(r):
        u = urlsplit(r.request.url)
        if u.netloc == urlsplit(origin).netloc:
            return r.continue_()
        if u.hostname == "fonts.googleapis.com" and r.request.resource_type == "stylesheet":
            return r.fulfill(status=200, content_type="text/css", body="/* fixture: no web fonts */")
        if u.hostname != HOST or u.path != "/ontimeApi/manage/auto-prefs":
            errors.append("unexpected external destination: " + str(u.hostname))
            return r.abort()
        hs = {"Access-Control-Allow-Headers": "Authorization,Content-Type",
              "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
              "Access-Control-Allow-Origin": origin, "Cache-Control": "no-store"}
        if r.request.method == "OPTIONS":
            return r.fulfill(status=204, headers=hs)
        assert r.request.headers.get("authorization") == "Bearer fixture-settings-id"
        touched.append(r.request.method)
        if r.request.method == "POST":
            if fail_save:
                return r.fulfill(status=503, headers=hs, content_type="application/json", body='{"error":"fixture"}')
            patch = r.request.post_data_json["prefs"]
            assert len(patch) == 8 and "nfc_tap" in patch and patch["nfcAction"] == "wake"
            prefs.update(patch)
        return r.fulfill(status=200, headers=hs, content_type="application/json", body=json.dumps({"prefs": prefs}))

    c.route("**/*", intercept)
    page.on("pageerror", lambda e: errors.append(str(e)))
    try:
        page.goto(origin + "/#/settings", wait_until="networkidle")
        card = page.locator(locator)
        page.get_by_role("heading", name="我的", exact=True).wait_for()
        using_fixture = False
        if not card.count() and allow_fixture:
            using_fixture = True
            page.evaluate("""async () => {const m=await import('/js/ai-auto-prefs.js');
               const anchor=document.querySelector('[data-ai-panel]');
               anchor.insertAdjacentHTML('afterend',m.aiAutoPrefsCard());m.bindAutoPrefs(document);}""")
        expect(card).to_have_count(1)
        card.locator("summary").click()
        assert not touched
        fields = card.locator("fieldset")
        expect(fields).to_be_hidden()
        card.locator("[data-quick-load]").click()
        expect(fields).to_be_enabled()
        expect(card.get_by_role("switch")).to_have_count(6)
        assert touched == ["GET"] and not card.locator("input:checked").count()
        for row in card.locator(".reminder-row").all():
            box = row.bounding_box()
            assert box and box["height"] >= 44 and box["x"] + box["width"] <= width + 1
        card.locator('[data-q-trigger="nfc_tap"]').check()
        card.locator("[data-quick-save]").click()
        expect(card.locator("[data-quick-note]")).to_contain_text("揀一個動作")
        assert touched == ["GET"]
        card.locator('[data-q-map="nfcAction"]').select_option("wake")
        card.locator("[data-quick-save]").click()
        expect(card.locator("[data-quick-note]")).to_contain_text("已儲存")
        assert touched == ["GET", "POST"]
        card.locator("[data-quick-load]").click()
        expect(card.locator("[data-quick-note]")).to_contain_text("已讀取")
        expect(card.locator('[data-q-trigger="nfc_tap"]')).to_be_checked()
        expect(card.locator('[data-q-map="nfcAction"]')).to_have_value("wake")
        card.locator('[data-q-trigger="alarm_dismiss"]').check()
        fail_save = True
        card.locator("[data-quick-save]").click()
        expect(card.locator("[data-quick-note]")).to_contain_text("未核實")
        expect(fields).to_be_hidden()
        assert not prefs["alarm_dismiss"] and touched == ["GET", "POST", "GET", "POST"]
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
        assert not errors, errors
        print(f"PASS {width}×{height} {'pre-hook card' if using_fixture else 'real /#/settings'}: six default-off controls, 44px label rows, no implicit requests, NFC mapping, save/reload and unconfirmed failure.")
    finally:
        c.close()


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--standalone-card", action="store_true")
    args = p.parse_args()
    server = ThreadingHTTPServer(("127.0.0.1", 0), partial(Local, directory=Path(__file__).resolve().parents[2]))
    Thread(target=server.serve_forever, daemon=True).start()
    try:
        with sync_playwright() as pw:
            opts = {"headless": True}
            if os.getenv("CHROMIUM_BIN"):
                opts["executable_path"] = os.environ["CHROMIUM_BIN"]
            browser = pw.chromium.launch(**opts)
            try:
                for width, height in [(1280, 800), (390, 844)]:
                    run(browser, "http://127.0.0.1:" + str(server.server_port), width, height, args.standalone_card)
            finally:
                browser.close()
    finally:
        server.shutdown()
        server.server_close()
