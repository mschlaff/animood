import json, os, sys
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(__file__))
from mocks import BASE, H, check, problems

def show(i, genres):
    return {"mal_id": 5000 + i, "title": "S-%d" % i, "score": 8, "members": 1000, "genres": [{"name": g} for g in genres], "images": {}, "synopsis": "s", "type": "TV"}

def tenrai(route):
    u = route.request.url
    page = int(u.split("page=")[1].split("&")[0]) if "page=" in u else 1
    gs = [["Comedy"], ["Horror"], ["Romance"], ["Action"]]
    data = [show((page - 1) * 12 + i, gs[((page - 1) * 12 + i) % 4]) for i in range(12)]
    route.fulfill(status=200, headers=H, content_type="application/json", body=json.dumps({"data": data, "pagination": {"has_next_page": True}}))

ready = "document.querySelectorAll('.skeleton').length === 0 && document.querySelectorAll('a.card-link').length > 0"
with sync_playwright() as p:
    b = p.chromium.launch()

    # --- randomised front page: opening the site again starts at a different place ---
    firsts = set()
    ctx = b.new_context(viewport={"width": 1100, "height": 900}); pg = ctx.new_page()
    pg.route("**/fonts.*/**", lambda r: r.abort()); pg.route("**/api.tenrai.org/**", tenrai); pg.route("**/graphql.anilist.co/**", lambda r: r.abort("failed"))
    pg.add_init_script("sessionStorage.setItem('animood:random', '1')")
    pg.goto(BASE + "#/?browse=1")
    for _ in range(10):
        pg.wait_for_selector("a.card-link", timeout=20000); pg.wait_for_function(ready)
        firsts.add(tuple(pg.locator("a.card-link").evaluate_all("els => els.map(e => e.getAttribute('href'))")))
        pg.reload()
    ctx.close()
    check(len(firsts) >= 3, "Front page differs between visits (%d different lists in 10 loads)" % len(firsts))

    # --- survey ---
    ctx = b.new_context(viewport={"width": 1100, "height": 900}); pg = ctx.new_page()
    pg.route("**/fonts.*/**", lambda r: r.abort()); pg.route("**/api.tenrai.org/**", tenrai); pg.route("**/graphql.anilist.co/**", lambda r: r.abort("failed"))
    pg.goto(BASE + "#/?browse=1"); pg.wait_for_selector("a.card-link", timeout=20000)
    check(pg.locator(".taste-invite").is_visible(), "First visit offers the taste survey")
    pg.get_by_role("link", name="Take the survey").click(); pg.wait_for_selector(".taste-page")
    pg.get_by_role("group", name="Moods").get_by_role("button", name="Cozy").click()
    pg.get_by_role("group", name="Genres you love").get_by_role("button", name="Comedy").click()
    pg.get_by_role("group", name="Genres you love").get_by_role("button", name="Horror").click()
    pg.get_by_role("group", name="Genres you can't stand").get_by_role("button", name="Horror").click()
    check(pg.get_by_role("group", name="Genres you love").locator(".genre-chip.on").all_inner_texts() == ["Comedy"], "A genre can't be both loved and hated")
    pg.get_by_role("button", name="Save my taste").click(); pg.wait_for_selector("a.card-link", timeout=20000); pg.wait_for_function(ready)
    prof = json.loads(pg.evaluate("localStorage.getItem('animood:profile')"))
    check(prof["taste"] == {"moods": ["cozy"], "likes": ["Comedy"]} and prof["avoidGenres"] == ["Horror"], "Saved in the profile %s" % prof)
    check(pg.locator(".taste-invite").count() == 0, "Invite goes away once the survey is done")
    check(all("Horror" not in t for t in pg.locator(".card").all_inner_texts()), "Disliked genre is hidden from picks")
    check("taste survey" in pg.inner_text(".taste-row"), "Taste chip mentions the survey: %s" % pg.inner_text(".taste-row")[:80])
    first = pg.locator(".card").first.inner_text()
    check("Because you like Comedy" in pg.inner_text("body"), "Picks explain the lean toward Comedy")

    # profile can edit / clear it
    pg.goto(BASE + "#/profile"); pg.get_by_role("button", name="Clear my likes").click()
    check(json.loads(pg.evaluate("localStorage.getItem('animood:profile')")).get("taste") is None, "Clear my likes removes it")
    ctx.close()

    # --- not now ---
    ctx = b.new_context(); pg = ctx.new_page()
    pg.route("**/fonts.*/**", lambda r: r.abort()); pg.route("**/api.tenrai.org/**", tenrai); pg.route("**/graphql.anilist.co/**", lambda r: r.abort("failed"))
    pg.goto(BASE + "#/?browse=1"); pg.wait_for_selector(".taste-invite"); pg.get_by_role("button", name="Not now").click()
    pg.reload(); pg.wait_for_selector("a.card-link", timeout=20000)
    check(pg.locator(".taste-invite").count() == 0, "Not now is remembered")
    ctx.close()
    b.close()

print("RESULT:", "ALL PASSED" if not problems else "FAILURES: %s" % problems)
sys.exit(1 if problems else 0)
