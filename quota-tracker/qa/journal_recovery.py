"""Regression: kill the editor while a different tab holds the local write lock.
Run with CHROMIUM=/path/to/chrome python3 qa/journal_recovery.py.
"""
import asyncio
import os
import shutil

from browser_checks import async_playwright, create_context, fixture, serve, state, unchanged

LOCK = "quota-tracker-v2-local-v1"
PREFIX = "quota-manual-v2:local%3Abrowser:"


async def scenario(browser, url):
    seed = fixture()
    context, _, errors = await create_context(browser, url, 390, 844, seed)
    try:
        holder = await context.new_page()
        await holder.goto(url + "/")
        await holder.evaluate("""name => new Promise(acquired => {
          navigator.locks.request(name, () => new Promise(release => {
            window.releaseLock = release;
            acquired(true);
          }));
        })""", LOCK)
        editor = await context.new_page()
        await editor.goto(url + "/")
        await editor.locator('#vtabs button[data-view=detail]').click()
        # Offline, only the write-ahead journal can reach disk.
        await context.set_offline(True)
        try:
            await editor.locator('#inW').fill("81")
            await editor.locator('#addBtn').click()
            assert await editor.evaluate("prefix => Object.keys(localStorage).some(k=>k.startsWith(prefix))", PREFIX)
            assert await state(holder) == seed
            await editor.close()
            await holder.evaluate("releaseLock()")
            assert await state(holder) == seed
            await holder.close()
        finally:
            await context.set_offline(False)
        # The guest packet must not be applied to a different owner's cache,
        # even when the app receives a reconnect notification.
        other = await context.new_page()
        await other.add_init_script("""
          if (location.protocol === 'http:') {
            localStorage.setItem('quota-manual-v2-last-owner','firebase:other');
          }
        """)
        await other.goto(url + "/")
        await other.evaluate("""async key => {
          window.dispatchEvent(new Event('online'));
          await navigator.locks.request(key, () => {});
        }""", LOCK)
        assert await state(other) == seed
        assert await other.evaluate("prefix => Object.keys(localStorage).some(k=>k.startsWith(prefix))", PREFIX)
        await other.evaluate("localStorage.setItem('quota-manual-v2-last-owner','local:browser')")
        await other.close()
        # A new tab should recover the reading without another edit or network event.
        for _ in range(2):
            page = await context.new_page()
            await page.goto(url + "/")
            await page.wait_for_function("""prefix => !Object.keys(localStorage)
                .some(k=>k.startsWith(prefix))""", arg=PREFIX, timeout=4000)
            latest = await state(page)
            unchanged(seed, latest)
            logs = latest['trackers'][0]['logs']
            assert len(logs) == 2 and logs[-1]['w'] == 81
            await page.close()
        assert not errors, errors
    finally:
        await context.close()


async def main():
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch(
            executable_path=os.environ.get("CHROMIUM") or shutil.which("chromium"))
        try:
            with serve() as url:
                await scenario(browser, url)
        finally:
            await browser.close()
    print("Local pending edit recovered once, including after a second restart.")


if __name__ == "__main__":
    asyncio.run(main())
