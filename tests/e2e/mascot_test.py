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
        pg.goto(BASE + "#/?browse=1"); pg.wait_for_selector("a.card-link", timeout=20000)
        m = pg.locator(".mascot-home")
        check(m.is_visible() and m.evaluate(LOADED), "%s: mascot visible on home" % name)
        check(m.evaluate("el => getComputedStyle(el).zIndex") == "0" and pg.evaluate("document.querySelectorAll('.mascot').length") == 1, "%s: one mascot, behind the content" % name)
        if name == "phone":
            check(m.bounding_box()["width"] > 250, "phone: mascot is large (%d px)" % m.bounding_box()["width"])
        check(pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), "%s: no horizontal overflow on home" % name)
        pg.screenshot(path=os.path.join(tempfile.gettempdir(), "mascot-home-%s.png" % name))
        for route in ["#/quiz", "#/watchlist", "#/timeline"]:
            pg.goto(BASE + route); pg.wait_for_timeout(400)
            check(pg.locator(".mascot").count() == 0, "%s: no mascot on %s" % (name, route))
        ctx.close()
    b.close()
print("RESULT:", "ALL PASSED" if not problems else "FAILURES: %s" % problems)
sys.exit(1 if problems else 0)
