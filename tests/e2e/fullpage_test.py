import json, os, sys
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(__file__))
from mocks import BASE, H, check, problems

# A top list that is mostly sequels: only 3 in 12 are first seasons. A page must still fill up.
def show(n):
    first = n % 4 == 0
    return {"mal_id": 9000 + n, "title": ("Tale%dq" % n) if first else ("Saga%dq Season 2" % n), "score": 8, "members": 40000, "genres": [{"name": "Drama"}], "images": {}, "synopsis": "s", "type": "TV"}

def tenrai(route):
    u = route.request.url
    page = int(u.split("page=")[1].split("&")[0]) if "page=" in u else 1
    route.fulfill(status=200, headers=H, content_type="application/json", body=json.dumps({"data": [show((page - 1) * 12 + i) for i in range(12)], "pagination": {"has_next_page": True}}))

with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={"width": 1100, "height": 900})
    pg.route("**/fonts.*/**", lambda r: r.abort()); pg.route("**/api.tenrai.org/**", tenrai); pg.route("**/graphql.anilist.co/**", lambda r: r.abort("failed"))
    pg.goto(BASE + "#/?browse=1")
    for tier in ["Popular", "Hidden gem"]:
        old = pg.locator("a.card-link").first.get_attribute("href") if pg.locator("a.card-link").count() else ""
        pg.get_by_role("radio", name=tier).click()
        # the previous tier's 12 cards can linger for a frame, so wait for different ones
        try: pg.wait_for_function("old => { const c = document.querySelectorAll('a.card-link'); return c.length === 12 && c[0].getAttribute('href') !== old; }", arg=old if tier != "Popular" else "", timeout=40000)
        except Exception: pass
        n = pg.locator("a.card-link").count()
        check(n == 12, "%s: a page is full even when most of the list is sequels (%d cards)" % (tier, n))
        check(all("Season 2" not in t for t in pg.locator("a.card-link .card-title").all_inner_texts()), "%s: no sequels shown" % tier)
    b.close()
print("RESULT:", "ALL PASSED" if not problems else "FAILURES: %s" % problems)
sys.exit(1 if problems else 0)
