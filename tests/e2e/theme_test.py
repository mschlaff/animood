import os, sys, tempfile, json
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(__file__))
from mocks import BASE, check, problems, tenrai

NAMES = ["Sora", "Yoru", "Mikan", "Sakura", "Midori", "Ube", "Cafe"]

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 1100, "height": 900})
    pg = ctx.new_page()
    pg.route("**/fonts.*/**", lambda r: r.abort())
    pg.route("**/api.tenrai.org/**", tenrai)
    pg.route("**/graphql.anilist.co/**", lambda r: r.abort("failed"))
    pg.goto(BASE + "#/profile")
    pg.wait_for_selector(".theme-grid")
    names = pg.locator(".theme-opt").all_inner_texts()
    check([n.strip() for n in names] == NAMES, "Seven themes, Sora first: %s" % names)
    check(pg.get_by_role("radio", name="Sora").get_attribute("aria-checked") == "true", "Sora is the default")
    bg = lambda: pg.evaluate("getComputedStyle(document.body).backgroundImage")
    navy = lambda: pg.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--navy').trim()")
    seen = {"Sora": bg()}
    check(navy() == "#1b2a4a", "Sora keeps the original navy")
    for n in NAMES[1:]:
        pg.get_by_role("radio", name=n).click()
        pg.wait_for_timeout(100)
        seen[n] = bg()
        check(pg.evaluate("document.documentElement.dataset.theme") == n.lower(), "%s applied" % n)
    check(len(set(seen.values())) == 7, "Every theme has its own page background")
    pg.get_by_role("radio", name="Mikan").click()
    stored = json.loads(pg.evaluate("localStorage.getItem('animood:profile')"))
    check(stored.get("theme") == "mikan", "Theme saved in the profile %s" % stored)
    pg.reload(); pg.wait_for_selector(".theme-grid")
    check(pg.evaluate("document.documentElement.dataset.theme") == "mikan", "Theme remembered after reload")
    pg.goto(BASE); pg.wait_for_timeout(400)
    check(pg.evaluate("document.documentElement.dataset.theme") == "mikan", "Theme applies on the other pages")
    check(pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), "No horizontal overflow")
    pg.screenshot(path=os.path.join(tempfile.gettempdir(), "theme-mikan.png"))
    pg.goto(BASE + "#/profile"); pg.get_by_role("radio", name="Yoru").click(); pg.goto(BASE); pg.wait_for_timeout(400)
    pg.screenshot(path=os.path.join(tempfile.gettempdir(), "theme-yoru.png"))
    b.close()

print("RESULT:", "ALL PASSED" if not problems else "FAILURES: %s" % problems)
sys.exit(1 if problems else 0)
