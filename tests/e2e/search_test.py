import json, os, sys, tempfile
from urllib.parse import parse_qs, urlparse
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(__file__))
from mocks import BASE, H, check, problems

asked = []       # title searches sent to AniList: (query, page)
state = {"down": False}

def media(i, title):
    return {"id": 70000 + i, "idMal": 7000 + i, "title": {"romaji": title, "english": title, "native": "蟲師"}, "coverImage": {}, "averageScore": 85, "popularity": 9000, "episodes": 26,
            "seasonYear": 2005, "status": "FINISHED", "format": "TV", "description": "A quiet tale.", "genres": ["Mystery"], "tags": [], "studios": {"nodes": []}, "siteUrl": "x", "externalLinks": []}

def anilist(route):
    if state["down"]: return route.abort("failed")
    if route.request.method == "OPTIONS": return route.fulfill(status=204, headers=H)
    v = json.loads(route.request.post_data)["variables"]
    out = []
    if "search" in v:
        asked.append((v["search"], v["page"]))
        if v["search"].lower().startswith("mushi"):
            out = [media(i, "Mushishi" if i == 0 else "Mushishi Season %d" % (i + 1)) for i in range(24)] if v["page"] == 1 else [media(100 + i, "Mushi extra %d" % i) for i in range(5)]
    route.fulfill(status=200, headers=H, content_type="application/json", body=json.dumps({"data": {"Page": {"media": out}}}))

def tenrai(route):
    u = urlparse(route.request.url); q = {k: v[0] for k, v in parse_qs(u.query).items()}
    show = lambda i, t: {"mal_id": i, "title": t, "score": 8, "members": 500000, "genres": [{"name": "Drama"}], "images": {}, "synopsis": "s", "type": "TV"}
    if u.path.endswith("/full"): data = show(7000, "Mushishi")
    elif "q" in q: data = [show(8000, "Backup Hit")] if q["q"] == "backup" else []
    else: data = [show(100 + i, "Home%dx" % i) for i in range(12)]
    route.fulfill(status=200, headers=H, content_type="application/json", body=json.dumps({"data": data, "pagination": {"has_next_page": False}}))

def page(b, w, h):
    pg = b.new_context(viewport={"width": w, "height": h}).new_page()
    pg.route("**/fonts.*/**", lambda r: r.abort()); pg.route("**/api.tenrai.org/**", tenrai); pg.route("**/graphql.anilist.co/**", anilist)
    return pg

cards = lambda pg: pg.locator("a.card-link").count()
fits = lambda pg: pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
with sync_playwright() as p:
    b = p.chromium.launch(); pg = page(b, 390, 844); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(BASE + "#/?browse=1"); pg.wait_for_selector("a.card-link", timeout=20000)
    check(fits(pg), "Top bar with the search button fits a phone")
    pg.get_by_role("link", name="Search by title").click()
    box = pg.get_by_role("textbox", name="Anime title")
    box.press_sequentially("Mushishi", delay=40)
    pg.wait_for_selector("a.card-link", timeout=20000)
    check(asked == [("Mushishi", 1)], "Typing sends one search, after a pause: %s" % asked)
    check(pg.locator(".card-title").first.inner_text() == "Mushishi" and cards(pg) == 24, "Best match first, every season listed (%d)" % cards(pg))
    check("q=Mushishi" in pg.url, "Search is in the URL")
    pg.screenshot(path=os.path.join(tempfile.gettempdir(), "search-phone.png"))

    pg.get_by_role("button", name="Show more results").click()
    pg.wait_for_function("document.querySelectorAll('a.card-link').length === 29", timeout=20000)
    check(pg.get_by_role("button", name="Show more results").count() == 0, "No more button on the last page")

    pg.locator("a.card-link").nth(26).scroll_into_view_if_needed()
    pg.evaluate("window.addEventListener('click', () => { window.__y = window.scrollY; }, { capture: true, once: true })")  # Playwright may scroll again before it clicks
    pg.locator("a.card-link").nth(26).click(); pg.wait_for_selector(".details-title", timeout=20000)
    pg.go_back(); pg.wait_for_function("document.querySelectorAll('a.card-link').length === 29", timeout=20000); pg.wait_for_timeout(300)
    y, back = pg.evaluate("window.__y"), pg.evaluate("window.scrollY")
    check(y > 500 and abs(back - y) < 60, "Back returns to the same results and place (%d -> %d)" % (y, back))
    check(box.input_value() == "Mushishi", "Back keeps the text in the box")

    box.fill("zzzz"); pg.wait_for_selector("text=No shows called", timeout=20000)
    check(cards(pg) == 0, "No match says so instead of showing old results")
    pg.get_by_role("button", name="Clear search").click(); pg.wait_for_function("!location.hash.includes('q=')")
    check(cards(pg) == 0 and pg.locator("text=No shows called").count() == 0, "Clearing empties the page")
    check(fits(pg), "No horizontal overflow")

    # AniList unreachable: the MyAnimeList data answers
    state["down"] = True
    box.fill("backup"); pg.wait_for_selector("text=Backup Hit", timeout=20000)
    check(cards(pg) == 1, "Falls back when AniList is down")
    state["down"] = False

    # a title typed into the mood box points here
    pg = page(b, 1100, 900); pg.goto(BASE + "#/?browse=1"); pg.wait_for_selector("a.card-link", timeout=20000)
    pg.fill("#mood-input", "Mushishi"); pg.keyboard.press("Enter")
    pg.get_by_role("link", name="Looking for a show called").click(); pg.wait_for_selector("text=Mushishi Season 2", timeout=20000)
    check(pg.get_by_role("textbox", name="Anime title").input_value() == "Mushishi", "Mood box hands an unread title to search")
    pg.screenshot(path=os.path.join(tempfile.gettempdir(), "search-desktop.png"))
    check(not errs, "no page errors %s" % errs)
    b.close()
print("RESULT:", "ALL PASSED" if not problems else "FAILURES: %s" % problems)
sys.exit(1 if problems else 0)
