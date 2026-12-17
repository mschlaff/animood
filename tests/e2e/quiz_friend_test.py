import re
import os, sys, json, tempfile
sys.path.insert(0, os.path.dirname(__file__))
from playwright.sync_api import sync_playwright
from mocks import check, problems, BASE, H

def item(i, title, year, typ="TV", genres=("Slice of Life",)):
    return {"mal_id": i, "title": title, "title_english": title, "images": {"webp": {"large_image_url": "https://cdn.myanimelist.net/x/%d.webp" % i}},
            "score": 8.0, "year": year, "type": typ, "synopsis": "A gentle tale.", "genres": [{"name": g} for g in genres], "themes": [], "studios": [], "episodes": 12}

def tenrai(route):
    url = route.request.url
    if "/genres/anime" in url:
        body = {"data": [{"mal_id": n, "name": g} for n, g in [(1, "Action"), (2, "Adventure"), (4, "Comedy"), (8, "Drama"), (10, "Fantasy"), (22, "Romance"), (30, "Sports"), (36, "Slice of Life"), (40, "Psychological"), (41, "Suspense")]]}
    else:
        g = int(url.split("genres=")[1].split("&")[0].replace("%2C", ",").split(",")[0]) if "genres=" in url else 0
        base = 100 * (g + 1)
        h = hash(url) % 100000
        data = [item(base + i, "Show%d_%d" % (hash(url) % 100000, i), 2010 + i) for i in range(24)]
        data += [item(base + 50, "Show%d_0 Season 2" % h, 2015), item(base + 51, "Show%d_0 the Movie" % h, 2012, "Movie"), item(base + 52, "Show%d_1 2nd Season" % h, 2020), item(base + 53, "Show%d_1 Final Season" % h, 2022)]
        body = {"data": data, "pagination": {"has_next_page": False}}
    route.fulfill(status=200, content_type="application/json", headers=H, body=json.dumps(body))


with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={"width": 390, "height": 844}); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.route("**/fonts.*/**", lambda r: r.abort()); pg.route("**/api.tenrai.org/**", tenrai); pg.route("**/graphql.anilist.co/**", lambda r: r.abort())
    pg.route("**/cdn.myanimelist.net/**", lambda r: r.abort()); pg.route("**/images.weserv.nl/**", lambda r: r.abort()); pg.route("**/wsrv.nl/**", lambda r: r.abort())

    # a link with nonsense in it is ignored
    pg.goto(BASE + "#/quiz?with=banana"); pg.wait_for_selector(".qz-title")
    check(pg.locator(".qz-friend").count() == 0, "A bad challenge link shows no friend banner")

    pg.goto(BASE + "#/quiz?with=calm.90-cozy.60-dreamy.30"); pg.wait_for_selector(".qz-friend")
    check("A friend got" in pg.inner_text(".qz-friend"), "Landing shows the friend's mood: %s" % pg.inner_text(".qz-friend"))
    pg.get_by_role("button", name="Begin the quiz").click(force=True); pg.wait_for_selector(".quiz-tile")
    pg.wait_for_function("!document.querySelector('.quiz-step').textContent.includes('+')", timeout=60000)
    total = int(re.search(r"of (\d+)", pg.locator(".quiz-step").text_content()).group(1))
    for step in range(total):
        if step < 3: pg.locator(".quiz-tile").first.click()
        if step < total - 1:
            pg.get_by_role("button", name="Next").click()
            pg.wait_for_function("t=>document.querySelector('.quiz-step').textContent.startsWith('Page %d')" % (step + 2))
    pg.get_by_role("button", name="Reveal my mood").click()
    pg.wait_for_selector(".qz-match", timeout=60000)
    txt = pg.inner_text(".qz-match")
    pct = int(re.search(r"(\d+)% match", txt).group(1))
    check(15 <= pct <= 99, "Result shows a match percentage (%d%%): %s" % (pct, txt.replace("\n", " | ")))
    check("Your friend is" in txt, "Names both moods")
    link = pg.evaluate("document.querySelector('.qz-x').getAttribute('href')")
    check("with%3D" in link or "with=" in link, "Share link carries my result so the friend can compare: %s" % link[:160])
    check(pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), "No horizontal overflow")
    check(not errs, "no page errors %s" % errs)

    # no friend link: no match card
    pg.goto(BASE + "#/quiz"); pg.reload(); pg.wait_for_selector(".qz-title")
    check(pg.locator(".qz-friend").count() == 0, "Plain quiz link has no friend banner")
    b.close()
print("RESULT:", "ALL PASSED" if not problems else "FAILURES: %s" % problems)
sys.exit(1 if problems else 0)
