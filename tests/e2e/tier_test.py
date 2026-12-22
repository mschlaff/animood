import os, sys, tempfile
import os, sys, tempfile
import json, re, sys
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright

BASE = "http://localhost:4173/"
MOODS = ["Calm", "Energetic", "Nostalgic", "Melancholy", "Hopeful", "Intense", "Cozy", "Dreamy"]
problems = []

def check(cond, msg):
    print(("PASS " if cond else "FAIL ") + msg)
    if not cond:
        problems.append(msg)

# --- Tenrai mock: genre names spelled differently; multi-genre combos return nothing -----
T_GENRES = [(1, "Action"), (2, "Adventure"), (4, "Comedy"), (8, "Drama"), (10, "Fantasy"), (14, "Horror"),
            (22, "Romance"), (30, "Sports"), (36, "Slice-of-Life"), (41, "Suspense"), (5, "Avant-Garde")]
T_THEMES = [(63, "Iyashikei"), (19, "Music"), (40, "Psychological")]
MEMBER_SPREAD = [900000, 400000, 200000, 120000, 60000, 30000, 18000, 9000, 4000, 1500]

tenrai_calls = []
real_curve = {"on": False}  # when on, /anime sorted by members follows a rank curve like the real site

def t_anime(i, genre_id, members):
    return {"mal_id": genre_id * 1000 + i, "title": "T-%d-%d" % (genre_id, i), "score": 7.0 + (i % 20) / 10,
            "members": members, "genres": [{"name": "G%d" % genre_id}], "images": {}, "synopsis": "s"}

def tenrai(route):
    url = route.request.url
    tenrai_calls.append(url)
    u = urlparse(url)
    q = {k: v[0] for k, v in parse_qs(u.query).items()}
    path = u.path.split("/v1", 1)[1]
    if path == "/genres/anime":
        lst = T_THEMES if q.get("filter") == "themes" else T_GENRES
        body = {"data": [{"mal_id": i, "name": n} for i, n in lst]}
    elif path == "/top/anime":
        body = {"data": [t_anime(i, 99, MEMBER_SPREAD[i % 10]) for i in range(12)], "pagination": {"has_next_page": True}}
    elif path == "/anime":
        g = q.get("genres", "")
        if real_curve["on"] and q.get("order_by") == "members":
            page = int(q.get("page", 1))
            data = []
            for i in range(25):
                r = (page - 1) * 25 + i + 1
                m = int(4e9 / r ** 1.5)
                data.append({"mal_id": 800000 + r, "title": "R-%d" % r, "score": 7.5, "members": m, "genres": [{"name": "G"}], "images": {}, "synopsis": "s"})
            body = {"data": data, "pagination": {"has_next_page": True}}
        elif "," in g:
            body = {"data": [], "pagination": {"has_next_page": False}}   # strict combos come back empty
        else:
            gid = int(g)
            page = int(q.get("page", 1))
            body = {"data": [t_anime(page * 100 + i, gid, MEMBER_SPREAD[i % 10]) for i in range(25)],
                    "pagination": {"has_next_page": True}}
    else:
        route.fulfill(status=404, body="{}"); return
    route.fulfill(status=200, content_type="application/json", headers={"access-control-allow-origin": "*"}, body=json.dumps(body))

# --- AniList mock: multi genre/tag combos empty; honours popularity range -------------------
al_vars = []
thin = {"on": False}  # when on, the tight niche band holds only 2 shows

def anilist(route):
    req = route.request
    if req.method == "OPTIONS":
        route.fulfill(status=204, headers={"access-control-allow-origin": "*", "access-control-allow-headers": "content-type,accept", "access-control-allow-methods": "POST"}); return
    body = json.loads(req.post_data)
    v = body["variables"]
    if "popMin" in v or "popMax" in v or "sort" in v: al_vars.append(v)  # list queries only (not the sequel lookups)
    n = len(v.get("genres") or []) + len(v.get("tags") or [])
    media = []
    if n <= 1:
        lo = v.get("popMin") or 0
        hi = v.get("popMax") or 2_000_000
        for i in range(2 if thin["on"] and hi <= 8000 else 12):
            pop = int(lo + (hi - lo) * (i + 1) / 13)
            media.append({"id": 50000 + len(al_vars) * 100 + i, "idMal": 70000 + len(al_vars) * 100 + i,
                          "title": {"english": "AL-%d-%d" % (len(al_vars), i)}, "coverImage": {}, "averageScore": 70 + i,
                          "popularity": pop, "genres": v.get("genres") or [], "tags": [], "studios": {"nodes": []}})
    route.fulfill(status=200, content_type="application/json", headers={"access-control-allow-origin": "*"},
                  body=json.dumps({"data": {"Page": {"media": media}}}))

def fans_to_int(label):
    m = re.match(r"([\d.]+)([KM]?) fans", label)
    n = float(m.group(1))
    return int(n * {"": 1, "K": 1_000, "M": 1_000_000}[m.group(2)])

def run_moods(pg, tier_label, tier_word):
    pg.get_by_role("radio", name=tier_label).click()
    for mood in MOODS:
        pg.get_by_role("button", name=mood, exact=True).click()
        pg.wait_for_selector(".section-title:has-text('%s %s')" % (mood, tier_word), timeout=30000)
        pg.wait_for_timeout(250); pg.wait_for_function("document.querySelectorAll('.skeleton').length === 0 && (document.querySelectorAll('a.card-link').length > 0 || document.querySelector('section[aria-live] .state'))", timeout=60000)
        n = pg.locator("a.card-link").count()
        extra = "" if n else " | state: " + pg.inner_text("section[aria-live]")[:200].replace("\n", " / ")
        check(n > 0, "%s / %s -> %d cards%s" % (tier_label, mood, n, extra))

with sync_playwright() as p:
    b = p.chromium.launch()

    # ---- Scenario A: both providers up, strict combos empty everywhere ----
    ctx = b.new_context(viewport={"width": 1180, "height": 900})
    pg = ctx.new_page()
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.route("**/fonts.*/**", lambda r: r.abort())
    pg.route("**/api.tenrai.org/**", tenrai)
    pg.route("**/graphql.anilist.co/**", anilist)
    pg.goto(BASE + "#/?browse=1")
    pg.wait_for_selector("a.card-link", timeout=20000)
    check(pg.get_by_role("radio", name="Popular").get_attribute("aria-checked") == "true", "Popular is the default tier")
    check(pg.locator(".fans").count() > 0, "Cards show fan counts")

    run_moods(pg, "Popular", "picks")
    cozy_calls = [c for c in tenrai_calls if "order_by=members" in c]
    check(len(cozy_calls) > 0, "Popular tier sorts Tenrai by members")

    al_vars.clear()
    run_moods(pg, "Hidden gem", "hidden gems")
    check(all(v.get("popMin") == 6000 and v.get("popMax") == 80000 for v in al_vars), "Hidden gem asks AniList for 6K-80K fans")
    counts = [fans_to_int(t) for t in pg.locator(".fans").all_inner_texts()]
    check(counts and all(6000 <= c <= 80000 for c in counts), "Hidden gem cards are within range %s" % counts[:5])

    al_vars.clear()
    run_moods(pg, "Truly niche", "niche finds")
    check(all(v.get("popMin") == 300 and v.get("popMax") == 8000 for v in al_vars), "Truly niche asks AniList for 300-8K fans")
    pg.screenshot(path=os.path.join(tempfile.gettempdir(), "tiers-desktop.png"))

    pg.reload()
    pg.wait_for_selector("a.card-link", timeout=20000)
    check(pg.get_by_role("radio", name="Truly niche").get_attribute("aria-checked") == "true", "Tier choice remembered after reload")
    check("niche finds" in pg.inner_text(".section-title"), "Heading reflects the tier (and keeps the mood you were on)")
    check(not errs, "No page errors %s" % errs)
    ctx.close()

    # ---- Scenario B: AniList down, gem tier -> Tenrai with member band filter ----
    ctx = b.new_context(viewport={"width": 1180, "height": 900})
    pg = ctx.new_page()
    pg.route("**/fonts.*/**", lambda r: r.abort())
    pg.route("**/api.tenrai.org/**", tenrai)
    pg.route("**/graphql.anilist.co/**", lambda r: r.abort("failed"))
    pg.goto(BASE + "#/?browse=1")
    pg.wait_for_selector("a.card-link", timeout=20000)
    pg.get_by_role("radio", name="Hidden gem").click()
    for mood in ["Nostalgic", "Cozy"]:
        pg.get_by_role("button", name=mood, exact=True).click()
        pg.wait_for_selector(".section-title:has-text('%s hidden gems')" % mood, timeout=30000)
        pg.wait_for_timeout(250); pg.wait_for_function("document.querySelectorAll('.skeleton').length === 0 && (document.querySelectorAll('a.card-link').length > 0 || document.querySelector('section[aria-live] .state'))", timeout=60000)
        counts = [fans_to_int(t) for t in pg.locator(".fans").all_inner_texts()]
        check(counts and all(15000 <= c <= 250000 for c in counts), "AniList down: %s gems via Tenrai in 15K-250K band %s" % (mood, sorted(set(counts))))
    ctx.close()

    # ---- Scenario C: AniList down, members curve puts the start page too popular: niche and gem still find their band ----
    for label, word, lo, hi in [("Truly niche", "niche finds", 500, 30000), ("Hidden gem", "hidden gems", 15000, 250000)]:
        real_curve["on"] = True
        ctx = b.new_context(viewport={"width": 1180, "height": 900})
        pg = ctx.new_page()
        pg.route("**/fonts.*/**", lambda r: r.abort())
        pg.route("**/api.tenrai.org/**", tenrai)
        pg.route("**/graphql.anilist.co/**", lambda r: r.abort("failed"))
        pg.goto(BASE + "#/?browse=1")
        pg.wait_for_selector("a.card-link", timeout=20000)
        pg.get_by_role("radio", name=label).click()
        pg.wait_for_selector(".section-title:has-text(\"Today's %s\")" % word, timeout=30000)
        pg.wait_for_timeout(250); pg.wait_for_function("document.querySelectorAll('.skeleton').length === 0 && (document.querySelectorAll('a.card-link').length > 0 || document.querySelector('section[aria-live] .state'))", timeout=60000)
        counts = [fans_to_int(t) for t in pg.locator(".fans").all_inner_texts()]
        check(len(counts) >= 3 and all(lo <= c <= hi for c in counts), "AniList down, real-looking MAL: %s has cards in %d-%d %s" % (label, lo, hi, counts[:6]))
        ctx.close()
        real_curve["on"] = False

    # ---- Scenario D: the niche band is nearly empty: it loosens until a page is full ----
    thin["on"] = True
    ctx = b.new_context(viewport={"width": 1180, "height": 900})
    pg = ctx.new_page()
    pg.route("**/fonts.*/**", lambda r: r.abort())
    pg.route("**/api.tenrai.org/**", tenrai)
    pg.route("**/graphql.anilist.co/**", anilist)
    pg.goto(BASE + "#/?browse=1")
    pg.wait_for_selector("a.card-link", timeout=20000)
    pg.get_by_role("radio", name="Truly niche").click()
    pg.wait_for_selector(".section-title:has-text(\"Today's niche finds\")", timeout=30000)
    pg.wait_for_timeout(250); pg.wait_for_function("document.querySelectorAll('.skeleton').length === 0 && document.querySelectorAll('a.card-link').length > 0", timeout=60000)
    n = pg.locator("a.card-link").count()
    check(n >= 8, "Thin niche band loosens to a full page (%d cards)" % n)
    ctx.close()
    thin["on"] = False

    # ---- Mobile layout of the toggle ----
    m = b.new_context(viewport={"width": 360, "height": 780}, device_scale_factor=2)
    mp = m.new_page()
    mp.route("**/fonts.*/**", lambda r: r.abort())
    mp.route("**/api.tenrai.org/**", tenrai)
    mp.route("**/graphql.anilist.co/**", anilist)
    mp.goto(BASE + "#/?browse=1")
    mp.wait_for_selector("a.card-link", timeout=20000)
    mp.get_by_role("button", name="Cozy", exact=True).click()
    mp.wait_for_selector(".section-title:has-text('Cozy picks')", timeout=30000)
    mp.wait_for_timeout(250); mp.wait_for_function("document.querySelectorAll('.skeleton').length === 0 && (document.querySelectorAll('a.card-link').length > 0 || document.querySelector('section[aria-live] .state'))", timeout=60000)
    check(mp.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), "Mobile 360px: no horizontal overflow")
    mp.locator(".tier-row").scroll_into_view_if_needed()
    mp.screenshot(path=os.path.join(tempfile.gettempdir(), "tiers-mobile.png"))
    m.close()
    b.close()

print("\nRESULT:", "ALL PASSED" if not problems else "FAILURES (%d): %s" % (len(problems), problems))
sys.exit(1 if problems else 0)
