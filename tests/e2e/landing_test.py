import json, os, sys, tempfile
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(__file__))
from mocks import BASE, H, check, problems

calls = []
def tenrai(route):
    u = route.request.url; calls.append(u)
    show = lambda i: {"mal_id": 100 + i, "title": "Show%dx" % i, "score": 8, "members": 500000, "genres": [{"name": "Drama"}], "images": {}, "synopsis": "s", "type": "TV"}
    data = show(1) if u.split("?")[0].endswith("/full") else [show(i) for i in range(24)]
    route.fulfill(status=200, headers=H, content_type="application/json", body=json.dumps({"data": data, "pagination": {"has_next_page": False}}))

shot = lambda pg, n: pg.screenshot(path=os.path.join(tempfile.gettempdir(), n))
top = lambda pg: pg.locator("#mood-input").bounding_box()["y"]
plain = lambda pg: pg.locator(".section-bar, .tier-toggle, .genre-filter, .taste-invite, .taste-row, a.card-link, .skeleton").count() == 0
with sync_playwright() as p:
    b = p.chromium.launch()
    for name, w, h in [("phone", 390, 844), ("small", 360, 640), ("desktop", 1200, 900)]:
        calls.clear(); errs = []
        pg = b.new_context(viewport={"width": w, "height": h}).new_page()
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.route("**/fonts.*/**", lambda r: r.abort()); pg.route("**/api.tenrai.org/**", tenrai); pg.route("**/graphql.anilist.co/**", lambda r: r.abort("failed"))
        pg.goto(BASE); pg.wait_for_selector("#mood-input"); pg.wait_for_timeout(500)
        check(plain(pg) and not calls, "%s: home is only the check-in, nothing is fetched" % name)
        y0 = top(pg); limit = h - (90 if w < 760 else 0)
        check(h * 0.45 < y0 and y0 + 50 < limit, "%s: text box sits mid to low and is visible (%d of %d)" % (name, y0, h))
        check(pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), "%s: no horizontal overflow" % name)
        rows = pg.evaluate("Object.values([...document.querySelectorAll('.chat .chip')].reduce((r, c) => { const y = Math.round(c.getBoundingClientRect().top / 10); r[y] = (r[y] || 0) + 1; return r; }, {}))")
        check(sum(rows) == 8 and len(set(rows)) == 1, "%s: every row of moods is full %s" % (name, rows))
        check(pg.locator(".chat > .cloud").first.inner_text().split("\n") == ["How's your heart", "feeling today?"], "%s: the question splits evenly" % name)
        link = pg.locator(".just-browse").bounding_box()
        check(link["y"] + link["height"] < (h - 82 if w < 760 else h), "%s: nothing hides behind the nav bar" % name)
        shot(pg, "landing-%s.png" % name)

        pg.fill("#mood-input", "tired and a bit lonely"); pg.keyboard.press("Enter")
        pg.wait_for_function("document.querySelector('.chat').getAnimations().length > 0", timeout=3000)
        mid = top(pg); pg.wait_for_selector("a.card-link", timeout=20000); pg.wait_for_timeout(800)
        check(top(pg) <= mid <= y0 + 1 and top(pg) < y0 - (30 if h < 700 else 80), "%s: the box floats up (%d -> %d -> %d)" % (name, y0, mid, top(pg)))
        check(pg.locator(".tier-toggle").is_visible() and pg.locator(".genre-filter").is_visible(), "%s: picks, sorting and filters appear" % name)
        shot(pg, "landing-open-%s.png" % name)

        # open a show further down, come back to the same spot, then Back again to the plain check-in
        pg.locator("a.card-link").nth(9).scroll_into_view_if_needed()
        pg.evaluate("window.addEventListener('click', () => { window.__y = window.scrollY; }, { capture: true, once: true })")
        pg.locator("a.card-link").nth(9).click(); pg.wait_for_selector(".details-title", timeout=20000)
        pg.go_back(); pg.wait_for_selector("a.card-link", timeout=20000); pg.wait_for_timeout(500)
        y, back = pg.evaluate("window.__y"), pg.evaluate("window.scrollY")
        check(y > 100 and abs(y - back) < 60, "%s: back from a show keeps the picks and the place (%d -> %d)" % (name, y, back))
        pg.go_back(); pg.wait_for_selector(".is-landing"); check(plain(pg), "%s: Back again returns to the check-in" % name)

        pg.get_by_role("button", name="Cozy").click(); pg.wait_for_selector("a.card-link", timeout=20000)
        pg.reload(); pg.wait_for_selector("a.card-link", timeout=20000)
        check("Cozy" in pg.inner_text(".section-title"), "%s: a mood chip works and survives a refresh" % name)
        pg.get_by_role("link", name="Home", exact=True).locator("visible=true").click(); pg.wait_for_selector(".is-landing")
        check(plain(pg), "%s: the Home button returns to the check-in" % name)
        pg.get_by_role("button", name="Just show me something").click(); pg.wait_for_selector("a.card-link", timeout=20000)
        check("Today's" in pg.inner_text(".section-title"), "%s: can browse without a mood" % name)
        check(not errs, "%s: no page errors %s" % (name, errs))
    b.close()
print("RESULT:", "ALL PASSED" if not problems else "FAILURES: %s" % problems)
sys.exit(1 if problems else 0)
