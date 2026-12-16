import os, sys, json
sys.path.insert(0, os.path.dirname(__file__))
from playwright.sync_api import sync_playwright
from mocks import check, problems, BASE, H

def item(i, title, year):
    return {"mal_id": i, "title": title, "title_english": title, "images": {"webp": {"large_image_url": "https://cdn.myanimelist.net/x/%d.webp" % i}},
            "score": 8.0, "year": year, "type": "TV", "synopsis": "A tale.", "genres": [{"name": "Drama"}], "themes": [], "studios": [], "episodes": 12}

def tenrai(route):
    url = route.request.url
    if "/genres/anime" in url: body = {"data": [{"mal_id": n, "name": g} for n, g in [(1, "Action"), (4, "Comedy"), (8, "Drama"), (10, "Fantasy"), (36, "Slice of Life")]]}
    else:
        g = int(url.split("genres=")[1].split("&")[0].replace("%2C", ",").split(",")[0]) if "genres=" in url else 0
        body = {"data": [item(1000 * (g + 1) + i, "Other %d-%d" % (g, i), 2010 + i) for i in range(20)], "pagination": {"has_next_page": False}}
    route.fulfill(status=200, content_type="application/json", headers=H, body=json.dumps(body))

def anilist(route):
    if route.request.method == "OPTIONS":
        route.fulfill(status=204, headers={"access-control-allow-origin": "*", "access-control-allow-headers": "content-type,accept", "access-control-allow-methods": "POST"}); return
    ids = json.loads(route.request.post_data)["variables"].get("ids", [])
    media = [{"id": i, "idMal": i, "title": {"english": "Mine " + chr(97 + i // 26) + chr(97 + i % 26) + "xyz"}, "coverImage": {"large": "https://cdn.myanimelist.net/m/%d.webp" % i}, "episodes": 12, "genres": ["Slice of Life"], "tags": []} for i in ids]
    route.fulfill(status=200, content_type="application/json", headers={"access-control-allow-origin": "*"}, body=json.dumps({"data": {"Page": {"media": media}}}))

ENTRIES = {str(i): ["completed", 10 - (i % 5), 12] for i in range(1, 31)}
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={"width": 390, "height": 844}); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.route("**/fonts.*/**", lambda r: r.abort()); pg.route("**/api.tenrai.org/**", tenrai); pg.route("**/graphql.anilist.co/**", anilist)
    pg.route("**/cdn.myanimelist.net/**", lambda r: r.abort())
    pg.goto(BASE); pg.evaluate("e=>localStorage.setItem('animood:mal',JSON.stringify({hideSeen:true,entries:e,seeds:[]}))", ENTRIES)
    pg.goto(BASE + "#/quiz"); pg.reload(); pg.wait_for_selector(".qz-title")
    pg.get_by_role("button", name="Begin the quiz").click(force=True); pg.wait_for_selector(".quiz-tile")
    total = int(pg.locator(".quiz-step").text_content().split(" of ")[1]); mine = 0
    for step in range(total):
        names = pg.locator(".quiz-name").all_inner_texts()
        check(len(names) == 15, "page %d has exactly 15 (%d)" % (step + 1, len(names)))
        n = sum(1 for x in names if x.startswith("Mine")); mine += n
        check(n >= 3, "page %d has shows from your list (%d)" % (step + 1, n))
        if step < total - 1:
            pg.get_by_role("button", name="Next").click(); pg.wait_for_function("t=>document.querySelector('.quiz-step').textContent.startsWith('Page %d')" % (step + 2))
    check(total == 5, "five full pages (%d)" % total)
    check(not errs, "no errors %s" % errs); b.close()
print("\nALL PASS" if not problems else "\nFAILED %d" % len(problems)); sys.exit(1 if problems else 0)
