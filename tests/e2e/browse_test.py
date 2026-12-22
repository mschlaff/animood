import json, os, sys
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(__file__))
from mocks import BASE, H, check, problems

# 40 shows, a different title per page, genres cycling Comedy / Horror / Romance+Comedy
def show(i):
    g = [["Comedy"], ["Horror"], ["Romance", "Comedy"]][i % 3]
    return {"mal_id": 3000 + i, "title": "S-%d" % i, "score": 8, "members": 1000, "genres": [{"name": x} for x in g], "images": {}, "synopsis": "s", "type": "TV"}

def tenrai(route):
    u = route.request.url
    if u.split("?")[0].endswith("/full"):
        return route.fulfill(status=200, headers=H, content_type="application/json", body=json.dumps({"data": show(1)}))
    page = int(route.request.url.split("page=")[1].split("&")[0]) if "page=" in u else 1
    data = [show((page - 1) * 12 + i) for i in range(12)]
    route.fulfill(status=200, headers=H, content_type="application/json", body=json.dumps({"data": data, "pagination": {"has_next_page": True}}))

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 1100, "height": 900})
    pg = ctx.new_page()
    pg.route("**/fonts.*/**", lambda r: r.abort())
    pg.route("**/api.tenrai.org/**", tenrai)
    pg.route("**/graphql.anilist.co/**", lambda r: r.abort("failed"))
    pg.goto(BASE + "#/?browse=1"); pg.wait_for_selector("a.card-link", timeout=20000)
    titles = lambda: pg.locator(".card-title, .card h3, a.card-link").all_inner_texts()
    names = lambda: pg.locator("a.card-link").evaluate_all("els => els.map(e => e.getAttribute(\"href\"))")

    # --- same list after opening a show and coming back ---
    pg.get_by_role("button", name="Calm").click(); pg.wait_for_function("document.querySelectorAll('.skeleton').length === 0 && document.querySelectorAll('a.card-link').length > 0")
    pg.get_by_role("button", name="Show different ones").click(); pg.wait_for_function("document.querySelectorAll('.skeleton').length === 0 && document.querySelectorAll('a.card-link').length > 0")
    pg.wait_for_function("document.querySelectorAll('.skeleton').length === 0 && document.querySelectorAll('a.card-link').length > 0 && document.querySelector('a.card-link').getAttribute('href').endsWith('3012')", timeout=30000)  # page 2 starts at show 12
    before = names()
    heading = pg.inner_text(".section-title")
    pg.locator("a.card-link").nth(2).click(); pg.wait_for_selector(".details-title", timeout=20000)
    pg.go_back(); pg.wait_for_selector("a.card-link", timeout=20000)
    check(names() == before and before, "Back from a show shows the same list (%s ...)" % before[:2])
    check(pg.inner_text(".section-title") == heading, "Back keeps the mood and page: %s" % heading)

    # --- genre filter ---
    pg.get_by_role("button", name="Horror", exact=True).first.click()
    pg.wait_for_function("(() => { const c = Array.from(document.querySelectorAll('.card')).map(c => c.innerText); return c.length > 0 && c.every(t => t.includes('Horror')); })()", timeout=30000)
    got = pg.locator("a.card-link").count()
    tags = pg.locator(".card").all_inner_texts()
    check(got > 0 and all("Horror" in t for t in tags), "Genre filter keeps only Horror (%d cards)" % got)

    # --- never show ---
    pg.get_by_role("button", name="Horror", exact=True).first.click()  # filter off
    pg.get_by_role("button", name="Never show…").click()
    pg.locator(".avoid-panel").get_by_role("button", name="Horror", exact=True).click()
    pg.wait_for_function("(() => { const c = Array.from(document.querySelectorAll('.card')).map(c => c.innerText); return c.length > 0 && c.every(t => !t.includes('Horror')); })()", timeout=30000)
    check(all("Horror" not in t for t in pg.locator(".card").all_inner_texts()), "Never-show genre is gone from the list")
    stored = json.loads(pg.evaluate("localStorage.getItem('animood:profile')"))
    check(stored.get("avoidGenres") == ["Horror"], "Saved in the profile %s" % stored.get("avoidGenres"))

    # --- profile shows it and resets it ---
    pg.goto(BASE + "#/profile"); pg.wait_for_selector(".genre-chip.on")
    check(pg.locator(".genre-chip.on").all_inner_texts() == ["Horror"], "Profile shows the hidden genre")
    pg.get_by_role("button", name="Reset hidden genres").click()
    check(pg.locator(".genre-chip.on").count() == 0, "Reset clears them")
    check(json.loads(pg.evaluate("localStorage.getItem('animood:profile')")).get("avoidGenres") == [], "Reset is saved")
    check(pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), "No horizontal overflow")
    b.close()

print("RESULT:", "ALL PASSED" if not problems else "FAILURES: %s" % problems)
sys.exit(1 if problems else 0)
