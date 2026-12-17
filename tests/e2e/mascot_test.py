import os, sys, tempfile
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(__file__))
from mocks import BASE, check, problems, tenrai

LOADED = "el => el.complete && el.naturalWidth > 100"
with sync_playwright() as p:
    b = p.chromium.launch()
    for name, w, h in [("desktop", 1200, 900), ("phone", 390, 844)]:
        ctx = b.new_context(viewport={"width": w, "height": h})
        pg = ctx.new_page()
        pg.route("**/fonts.*/**", lambda r: r.abort())
        pg.route("**/api.tenrai.org/**", tenrai)
        pg.route("**/graphql.anilist.co/**", lambda r: r.abort("failed"))
        pg.goto(BASE); pg.wait_for_selector("a.card-link", timeout=20000)
        shown = pg.locator(".mascot-home" if name == "desktop" else ".mascot-greet")
        check(shown.is_visible() and shown.evaluate(LOADED), "%s: mascot visible on home" % name)
        check(pg.locator(".mascot-greet" if name == "desktop" else ".mascot-home").is_hidden(), "%s: only one home mascot shows" % name)
        check(pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), "%s: no horizontal overflow on home" % name)
        pg.screenshot(path=os.path.join(tempfile.gettempdir(), "mascot-home-%s.png" % name))
        pg.goto(BASE + "#/quiz"); pg.wait_for_selector(".mascot-quiz")
        check(pg.locator(".mascot-quiz").evaluate(LOADED), "%s: mascot on the quiz landing" % name)
        check(pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), "%s: no horizontal overflow on quiz" % name)
        pg.screenshot(path=os.path.join(tempfile.gettempdir(), "mascot-quiz-%s.png" % name))
        pg.goto(BASE + "#/watchlist"); pg.wait_for_selector(".mascot-state")
        check(pg.locator(".mascot-state").evaluate(LOADED), "%s: mascot on an empty page" % name)
        ctx.close()
    b.close()
print("RESULT:", "ALL PASSED" if not problems else "FAILURES: %s" % problems)
sys.exit(1 if problems else 0)
