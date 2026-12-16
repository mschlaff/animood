import os, sys, tempfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mocks import *

with sync_playwright() as p:
    b = p.chromium.launch()
    def newpage(ctx):
        pg = ctx.new_page(); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.route("**/fonts.*/**", lambda r: r.abort()); pg.route("**/graphql.anilist.co/**", lambda r: r.abort())
        pg.route("**/api.tenrai.org/**", tenrai); pg.route("**mock.supabase.co/**", sb)
        return pg, errs
    def login(pg, password="secret1"):
        pg.locator(".avatar-btn").click(); pg.get_by_role("menuitem", name="Log in or sign up").click()
        pg.get_by_label("Email").fill("tex@example.com"); pg.get_by_label("Password").fill(password)
        pg.locator(".modal button[type=submit]").click()
    ctx = b.new_context(viewport={"width": 1180, "height": 900}); pg, errs = newpage(ctx)
    DB["animood:watchlist"] = {"200": {"id": 200, "title": "Remote", "status": "plan", "progress": 0, "updatedAt": "2026-01-01T00:00:00Z"}}
    pg.goto(BASE); pg.wait_for_selector(".avatar-btn")
    pg.evaluate("localStorage.setItem('animood:watchlist', JSON.stringify({100:{id:100,title:'Local',status:'plan',progress:0,updatedAt:'2026-02-01T00:00:00Z'}}))")
    pg.reload(); pg.wait_for_selector(".avatar-btn")
    login(pg, "wrong1"); pg.wait_for_selector(".mal-error")
    check("do not match" in pg.locator(".mal-error").inner_text(), "wrong password message")
    pg.get_by_label("Password").fill("secret1"); pg.locator(".modal button[type=submit]").click(); pg.wait_for_selector(".modal", state="detached")
    pg.wait_for_function("JSON.stringify(Object.keys(JSON.parse(localStorage.getItem('animood:watchlist')||'{}')).sort())=='[\"100\",\"200\"]'", timeout=8000)
    check(True, "local and remote watchlists merged on this device")
    pg.wait_for_timeout(600)
    check(set(DB["animood:watchlist"].keys()) == {"100", "200"}, "merged result pushed to the account")
    n = len(puts)
    pg.goto(BASE + "#/anime/100"); pg.wait_for_selector(".rate-row")
    pg.get_by_role("button", name="Fits me").first.click(); pg.wait_for_timeout(2300)
    check(len(puts) > n and "animood:feedback" in DB, "rating pushed after the debounce")
    pg.goto(BASE + "#/profile"); check("Saved" in pg.locator(".profile").inner_text(), "profile shows saved status")
    ctx2 = b.new_context(viewport={"width": 1180, "height": 900}); pg2, errs2 = newpage(ctx2)
    pg2.goto(BASE); pg2.wait_for_selector(".avatar-btn"); login(pg2); pg2.wait_for_selector(".modal", state="detached")
    pg2.wait_for_function("(localStorage.getItem('animood:feedback')||'').length>2", timeout=8000)
    check(True, "second device receives ratings after login")
    pg.reload(); pg.wait_for_selector(".avatar-btn"); pg.locator(".avatar-btn").click()
    check("tex@example.com" in pg.locator(".account-menu").inner_text(), "session persists after reload")
    check(not errs and not errs2, "no page errors %s %s" % (errs, errs2))
    b.close()
print("\nALL PASS" if not problems else "\nFAILED %d" % len(problems)); sys.exit(1 if problems else 0)
