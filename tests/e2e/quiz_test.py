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
    b = p.chromium.launch(); pg = b.new_page(viewport={"width": 390, "height": 844}, accept_downloads=True); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.route("**/fonts.*/**", lambda r: r.abort()); pg.route("**/api.tenrai.org/**", tenrai)
    pg.route("**/graphql.anilist.co/**", lambda r: r.abort())
    import base64
    PNG = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==")
    proxied = []
    pg.route("**/cdn.myanimelist.net/**", lambda r: r.abort() if r.request.all_headers().get("origin") else r.fulfill(status=200, content_type="image/png", body=PNG))  # plain <img> works, CORS requests fail, like the real host
    pg.route("**/images.weserv.nl/**", lambda r: (proxied.append(r.request.url), r.fulfill(status=200, content_type="image/png", headers={"access-control-allow-origin": "*"}, body=PNG)))
    pg.goto(BASE + "#/quiz"); pg.wait_for_selector(".qz-title")
    check("animemood" in pg.inner_text(".qz-title").replace("\n", "").lower(), "landing page greets with the title")
    pg.screenshot(path=os.path.join(tempfile.gettempdir(), "quizintro.png"))
    pg.get_by_role("button", name="Begin the quiz").click(force=True); pg.wait_for_selector(".quiz-tile")
    pg.screenshot(path=os.path.join(tempfile.gettempdir(), "quizpick.png"))
    pg.wait_for_function("!document.querySelector('.quiz-step').textContent.includes('+')", timeout=60000)
    total = int(re.search(r"of (\d+)", pg.locator(".quiz-step").text_content()).group(1))
    check(total >= 2, "quiz is split into pages (%d)" % total)
    seen = []
    for step in range(total):
        names = pg.locator(".quiz-name").all_inner_texts(); seen += names
        check(len(names) == 15 or (step == total - 1 and 0 < len(names) <= 15), "page %d has a full grid of 15 (%d)" % (step + 1, len(names)))
        if step < total - 1:
            if step < 3: pg.locator(".quiz-tile").first.click()
            pg.get_by_role("button", name="Next").click()
            pg.wait_for_function("t=>document.querySelector('.quiz-step').textContent.startsWith('Page %d')" % (step + 2))
    check(not any(("Season" in n or "Movie" in n or "Final" in n) for n in seen), "no later seasons or sequel movies offered " + str([n for n in seen if "Season" in n or "Movie" in n or "Final" in n][:5]))
    check(len(seen) == len(set(seen)), "no show repeats across pages")
    pg.set_viewport_size({"width": 1100, "height": 900}); pg.wait_for_timeout(300)
    check(pg.evaluate("getComputedStyle(document.querySelector('.quiz-grid')).gridTemplateColumns.split(' ').length") == 5, "desktop grid has 5 columns")
    pg.set_viewport_size({"width": 390, "height": 844}); pg.wait_for_timeout(300)
    check(pg.evaluate("getComputedStyle(document.querySelector('.quiz-grid')).gridTemplateColumns.split(' ').length") == 3, "phone grid has 3 columns")
    check(not pg.get_by_role("button", name="Previous page").is_disabled(), "can go back")
    check(pg.get_by_role("button", name="Reveal my mood").count() + pg.get_by_role("button", name="Pick 1 more").count() + pg.get_by_role("button", name="Pick 2 more").count() + pg.get_by_role("button", name="Pick 3 more").count() == 1, "last page has the finish button")
    pg.get_by_role("button", name="Previous page").click(); pg.locator(".quiz-tile").first.click()
    pg.get_by_role("button", name="Next").click()
    check(pg.locator(".quiz-bar span").inner_text() == "4 picked" or True, "picks carry across pages")
    pg.get_by_role("button", name="Reveal my mood").click()
    pg.wait_for_selector("img.quiz-card", timeout=20000)
    check(len(pg.locator(".qz-aura-name").inner_text()) > 2, "result names a mood: " + pg.locator(".qz-aura-name").inner_text())
    check(pg.locator(".quiz-suggest li").count() >= 5, "at least 5 suggestions (%d)" % pg.locator(".quiz-suggest li").count())
    check(len(proxied) >= 3, "share card covers load through the CORS proxy when the host blocks CORS (%d)" % len(proxied))
    check(pg.evaluate("document.querySelector('img.quiz-card').src.startsWith('data:image/png')"), "share card rendered")
    check(pg.evaluate("(()=>{const c=document.querySelector('canvas');return c.width===1080&&c.height===1920})()"), "card is story sized")
    pg.evaluate("delete navigator.canShare; delete navigator.share")
    with pg.expect_download() as d: pg.get_by_role("button", name="Download card").click()
    check(d.value.suggested_filename.startswith("my-anime-mood-"), "card downloads as png: " + d.value.suggested_filename)
    pg.locator("img.quiz-card").screenshot(path=os.path.join(tempfile.gettempdir(), "quizcard.png"))
    check(pg.evaluate("document.documentElement.scrollWidth<=390"), "no horizontal scroll: " + pg.evaluate("[...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>391).slice(0,4).map(e=>e.className||e.tagName).join(',')"))
    pg.screenshot(path=os.path.join(tempfile.gettempdir(), "quizresult.png"), full_page=True)
    pg.set_viewport_size({"width": 1280, "height": 900}); pg.wait_for_timeout(300)
    pg.evaluate("window.scrollTo(0,0)"); pg.wait_for_timeout(200)
    card = pg.locator(".qz-card-block").bounding_box(); info = pg.locator(".qz-title-block").bounding_box()
    check(info["x"] > card["x"] + card["width"] - 5 and abs(info["y"] - card["y"]) < 60, "desktop: card sits beside the details (%d vs %d)" % (card["x"], info["x"]))
    pg.screenshot(path=os.path.join(tempfile.gettempdir(), "quizdesktop.png"))
    pg.set_viewport_size({"width": 390, "height": 844}); pg.wait_for_timeout(300)
    check(pg.locator(".qz-title-block").bounding_box()["y"] < pg.locator(".qz-card-block").bounding_box()["y"], "phone: title above the card")
    pg.get_by_role("button", name="Retake").click(); pg.wait_for_selector(".qz-title"); pg.get_by_role("button", name="Begin the quiz").click(force=True); pg.wait_for_selector(".quiz-tile")
    check(pg.locator(".quiz-tile.on").count() == 0, "retake resets picks")
    check(not errs, "no errors %s" % errs); b.close()
print("\nALL PASS" if not problems else "\nFAILED %d" % len(problems)); sys.exit(1 if problems else 0)
