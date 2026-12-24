"""Optional Chromium smoke checks: python tests/browser-health.py (Playwright)."""
import csv
import io
import json
import os
import re
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import expect, sync_playwright


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


@contextmanager
def isolated(browser, width=390, dark=False):
    errors = []
    context = browser.new_context(
        viewport={"width": width, "height": 810}, locale="zh-HK",
        timezone_id="America/Toronto", is_mobile=width < 600, has_touch=width < 600,
        color_scheme="dark" if dark else "light", reduced_motion="reduce"
    )
    context.set_default_timeout(6000)
    context.on("page", lambda p: p.on("pageerror", lambda error: errors.append(str(error))))
    context.route(re.compile(r"^https?://(?!127\.0\.0\.1:)"), lambda r: r.abort())
    try:
        yield context.new_page()
        assert not errors, errors
    finally:
        context.close()


def open_app(p, query):
    p.goto(base + query)
    p.wait_for_selector("#view .card, #view .page-head")


def navigate(p, route):
    p.evaluate("r => location.hash = '/' + r", route)
    p.wait_for_function(
        """r => document.querySelector('[data-route=' + r + '][aria-current=page]') &&
                document.querySelector('#view').innerText.length > 20""", arg=route
    )


def state(p):
    return p.evaluate("async () => (await import('./js/store.js')).get()")


def flush(p):
    p.evaluate("async () => (await import('./js/store.js')).flush()")


def click(p, action):
    p.locator('[data-action="' + action + '"]:visible').first.click()


def download(p, action):
    with p.expect_download() as dl:
        click(p, action)
    return dl.value.path().read_bytes()


def report(p):
    return list(csv.reader(io.StringIO(download(p, "export-csv").decode("utf-8-sig"))))


def pages(p):
    open_app(p, demo + "#/today")
    for page in ["today", "timeline", "week", "sleep", "meals", "stats", "settings"]:
        navigate(p, page)
        p.evaluate("document.fonts.ready")
        assert p.evaluate("document.documentElement.scrollWidth <= innerWidth"), page
        if page == "week":
            p.locator("[data-seg=weekTab][data-value=plan]").click()
            assert p.evaluate("document.documentElement.scrollWidth <= innerWidth"), "plan"


def phone_header(p, width):
    open_app(p, demo + "#/today")
    p.evaluate("document.fonts.ready")
    metrics = p.evaluate('() => { const host=document.querySelector(".dayhero .dh-head"); const d=host.querySelector(".day-switch").getBoundingClientRect(), c=host.querySelector(".dh-clock").getBoundingClientRect(); return { overlapY:Math.min(d.bottom,c.bottom)-Math.max(d.top,c.top), overlapX:d.right-c.left, width:document.documentElement.scrollWidth, font:parseFloat(getComputedStyle(host.querySelector(".dh-clock small")).fontSize)}; }')
    assert metrics["overlapY"] > 0 and metrics["overlapX"] <= 1 and metrics["width"] <= width and metrics["font"] >= 12, (width, metrics)


def night(p):
    open_app(p, "?nosw&now=2026-12-15T21:00")
    p.locator("[data-action=step][data-step=clockIn]").first.click()
    flush(p)
    open_app(p, "?nosw&now=2026-12-15T21:15&do=clockIn")
    assert len(state(p)["sessions"]) == 1
    expect(p.locator("#toast")).to_contain_text("已經上班")
    for clock in ["01:00", "01:30"]:
        open_app(p, "?nosw&now=2026-12-16T" + clock)
        click(p, "break")
        flush(p)
    open_app(p, "?nosw&now=2026-12-16T07:00")
    p.locator("[data-action=step][data-step=clockOut]").first.click()
    flush(p)
    navigate(p, "stats")
    expect(p.locator("#view")).to_contain_text("9h 30m")
    rows = report(p)
    assert len(rows) == 2 and rows[1][4] == "9.50" and rows[1][6] == "30"
    navigate(p, "timeline")
    click(p, "open-trip")
    p.wait_for_selector("#sheet-host input[name=t_clockIn]")


def reports_and_backup(p):
    open_app(p, demo + "#/stats")
    p.locator("[data-seg=statsPeriod][data-value=month]").click()
    p.locator("[data-action=stats-job][data-id=job_demo_deliv]").click()
    rows = report(p)
    assert len(rows) > 1 and all("外送" in r[1] and r[0].startswith("2026-12") for r in rows[1:])
    navigate(p, "settings")
    expected = len(state(p)["sessions"])
    assert len(report(p)) == expected + 1 > len(rows)
    raw = download(p, "export-full-csv")
    assert len(json.loads(download(p, "export-json"))["data"]["sessions"]) == expected
    open_app(p, "?nosw#/settings")
    assert not state(p)["sessions"]
    p.locator("[data-pref=setRestore] summary").click()
    field = p.locator("[data-action=import-json]")
    field.set_input_files({"name": "ontime.csv", "mimeType": "text/csv", "buffer": raw})
    expect(p.locator("#toast")).to_contain_text("已合併備份")
    assert len(state(p)["sessions"]) == expected
    field.set_input_files({"name": "bad.json", "mimeType": "application/json",
                           "buffer": b'{"meals":1,"sessions":[],"sleeps":[]}'})
    expect(p.locator("#toast")).to_contain_text("格式不正確")
    assert len(state(p)["sessions"]) == expected


def planning(p):
    open_app(p, demo + "#/week?tab=plan")
    data = state(p)
    first = next(m["date"] for m in data["dayMarks"] if m["date"] >= "2026-12-16")
    p.locator('[data-action=cal-pick][data-key="' + first + '"]').click()
    click(p, "tpl-apply")
    expect(p.locator("#toast")).to_contain_text("未建立班次")
    assert state(p)["shifts"] == data["shifts"]
    click(p, "day-off")
    click(p, "tpl-apply")
    assert len(state(p)["shifts"]) == len(data["shifts"]) + 1
    click(p, "undo")
    assert len(state(p)["shifts"]) == len(data["shifts"])


def meals_and_sleep(p):
    open_app(p, "?now=2026-12-16T09:00&nosw#/meals")
    p.locator("[data-pref=mealFill] > summary").click()
    form = p.locator("[data-form=meal]").first
    form.locator("[name=start]").fill("12:05")
    form.locator("[name=name]").fill("午餐")
    expect(form.locator("[data-meal-preview]")).to_contain_text("用餐計畫")
    form.locator("button[type=submit]").click()
    expect(p.locator('[aria-label="之後的計畫"]')).to_contain_text("午餐")
    assert not state(p)["meals"][0]["confirmed"]
    navigate(p, "sleep")
    for start, end in [("12:00", "19:00"), ("13:00", "20:00")]:
        click(p, "plan-clock")
        form = p.locator("[data-form=plan-clock]")
        form.locator("[name=start]").fill(start)
        form.locator("[name=end]").fill(end)
        form.locator("button.btn-ink").click()
        assert len(state(p)["sleeps"]) == 1
    expect(p.locator("#toast")).to_contain_text("已經有睡眠計畫")


def account_isolation(p):
    open_app(p, "?nosw&do=meal")
    flush(p)
    old = p.context.new_page()
    open_app(old, "?nosw")
    before = state(old)["meals"]
    assert len(before) == 1
    # Exercise the shared photo entry point as well: an old account's receipt or menu
    # must not remain accessible after the local dataset changes.
    navigate(p, "meals")
    p.evaluate("""async () => {
        const cv=document.createElement('canvas');cv.width=6;cv.height=4;
        const b=await new Promise(r=>cv.toBlob(r,'image/png'));
        const dt=new DataTransfer();dt.items.add(new File([b], 'meal.png', {type:'image/png',lastModified:Date.now()-1000}));
        const picker=document.querySelector('[data-photo-picker]');
        picker.files=dt.files;picker.dispatchEvent(new Event('change',{bubbles:true}));
    }""")
    expect(p.locator('[data-photo-command=undo]')).to_be_visible()
    flush(p)
    before = state(p)["meals"]
    assert len(before) == 1 and before[0].get('hasPhoto')
    # A synthetic auth callback and in-memory Firestore. Never log in to a real account.
    p.evaluate("""() => {
      let observer;
      const doc = {json: JSON.stringify({
        sessions: [], sleeps: [], meals: [{id: 'cloud-only', start: 1800000, name: '第二個帳戶'}]
      })};
      const ref = {collection: () => ({doc: () => ref}), get: async () => ({exists: true, data: () => doc}),
        onSnapshot: () => () => {}};
      const db = {collection: ref.collection, runTransaction: fn => fn({
        get: ref.get, set: (_, data) => { window.writes.push(data); doc.json = data.json; }
      })};
      const auth = {
        setPersistence: async () => {}, onAuthStateChanged: fn => {observer = fn;},
        signInWithPopup: async () => observer({uid: 'two', email: 'two@example.test'}),
        signOut: async () => observer(null)
      };
      window.writes = [];
      window.firebase = {
        apps: [{name:'ontime', auth: () => auth, firestore: () => db}],
        auth: {Auth:{Persistence:{LOCAL:'local'}}, GoogleAuthProvider:class {setCustomParameters(){}}},
        firestore: {FieldValue: {serverTimestamp: () => 0}}
      };
      localStorage.setItem('ontime-sync-owner','one');
    }""")
    p.evaluate("async () => {window.signing = (await import('./js/sync.js')).signIn()}")
    p.wait_for_selector("[data-action=switch-cloud]")
    assert not p.evaluate("window.writes")
    expect(p.locator("#toast")).not_to_be_visible()
    click(p, "switch-cloud")
    p.evaluate("window.signing")
    assert [m["id"] for m in state(p)["meals"]] == ["cloud-only"]
    previous = p.evaluate("async () => (await import('./js/store.js')).readRecovery()")
    assert previous["meals"] == before
    expect(p.locator("[data-photo-command]")).to_have_count(0)
    old.wait_for_selector("[data-reload-account]")
    old.evaluate("""async () => {
      const s = await import('./js/store.js');
      s.update(d => { d.settings.name = 'stale'; }); await s.flush();
    }""")
    assert all(before[0]["id"] not in x["json"] for x in p.evaluate("window.writes"))
    p.evaluate("async () => (await import('./js/sync.js')).signOut()")
    old.locator("[data-reload-account]").click()
    old.wait_for_selector("#view .card")
    assert [m["id"] for m in state(old)["meals"]] == ["cloud-only"]
    assert state(old)["settings"]["name"] != "stale"


def offline(p):
    open_app(p, "?do=meal")
    p.wait_for_function("'serviceWorker' in navigator")
    p.wait_for_function("navigator.serviceWorker.controller != null")
    flush(p)
    expected = state(p)
    p.context.set_offline(True)
    p.reload()
    p.wait_for_selector("#view .card")
    assert state(p) == expected
    navigate(p, "meals")
    assert len(state(p)["meals"]) == 1


if __name__ == "__main__":
    root = Path(__file__).resolve().parents[1]
    demo = "?demo=1&nosw&now=2026-12-16T07:50"
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Handler, directory=root)) as server:
        base = "http://127.0.0.1:%s/" % server.server_port
        Thread(target=server.serve_forever, daemon=True).start()
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))
            for width, dark in [(360, True), (390, False), (1280, False)]:
                with isolated(browser, width, dark) as page:
                    pages(page)
                print("PASS pages", width)
            for width in [412, 430]:
                with isolated(browser, width) as page:
                    phone_header(page, width)
                print("PASS clock stays beside workday", width)
            for case in [night, reports_and_backup, planning, meals_and_sleep, account_isolation, offline]:
                with isolated(browser, dark=True) as page:
                    case(page)
                print("PASS", case.__name__)
            browser.close()
        server.shutdown()
