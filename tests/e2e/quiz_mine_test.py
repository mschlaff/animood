import re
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
        body = {"data": [item((hash(url) % 100000) * 100 + i, "Other %d-%d" % (hash(url) % 100000, i), 2010 + i) for i in range(24)], "pagination": {"has_next_page": False}}
    route.fulfill(status=200, content_type="application/json", headers=H, body=json.dumps(body))

def anilist(route):
    if route.request.method == "OPTIONS":
        route.fulfill(status=204, headers={"access-control-allow-origin": "*", "access-control-allow-headers": "content-type,accept", "access-control-allow-methods": "POST"}); return
    body = json.loads(route.request.post_data); ids = body["variables"].get("ids", [])
    if "search:" in body["query"]:  # hand-picked title lookups: answer every one with a show of that name, except "Nonexistent" ones
        data = {}
        for k, t in body["variables"].items():
            j = k[1:]
            if "Nonexistent" in t: data["m" + j] = {"media": []}; continue
            wrong = "Mismatch" in t
            data["m" + j] = {"media": [{"id": 90000 + abs(hash(t)) % 900000, "idMal": 90000 + abs(hash(t)) % 900000, "title": {"english": "Totally Other Show" if wrong else t}, "synonyms": [], "coverImage": {"large": "https://cdn.myanimelist.net/c.webp"},
                "genres": ["Drama"], "tags": [], "format": "TV", "seasonYear": 2015, "averageScore": 82, "description": "x"}]}
        route.fulfill(status=200, content_type="application/json", headers={"access-control-allow-origin": "*"}, body=json.dumps({"data": data})); return
    if "relations" in body["query"]:  # even ids have a prequel, so they must not be offered
        media = [{"idMal": i, "relations": {"edges": [{"relationType": "PREQUEL", "node": {"idMal": i + 1000}}] if i < 1000 and i % 2 == 0 else []}} for i in ids]
        route.fulfill(status=200, content_type="application/json", headers={"access-control-allow-origin": "*"}, body=json.dumps({"data": {"Page": {"media": media}}})); return
    media = [{"id": i, "idMal": i, "title": {"english": "Mine " + chr(97 + i // 26) + chr(97 + i % 26) + "xyz"}, "coverImage": {"large": "https://cdn.myanimelist.net/m/%d.webp" % i}, "episodes": 12, "genres": ["Slice of Life"], "tags": []} for i in ids]
    route.fulfill(status=200, content_type="application/json", headers={"access-control-allow-origin": "*"}, body=json.dumps({"data": {"Page": {"media": media}}}))

def mine_name(i): return "Mine " + chr(97 + i // 26) + chr(97 + i % 26) + "xyz"
ENTRIES = {str(i): ["completed", 10 - (i % 5), 12] for i in range(1, 51)}
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={"width": 390, "height": 844}); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.route("**/fonts.*/**", lambda r: r.abort()); pg.route("**/api.tenrai.org/**", tenrai); pg.route("**/graphql.anilist.co/**", anilist)
    pg.route("**/cdn.myanimelist.net/**", lambda r: r.abort())
    pg.goto(BASE); pg.evaluate("e=>localStorage.setItem('animood:mal',JSON.stringify({hideSeen:true,entries:e,seeds:[]}))", ENTRIES)
    pg.goto(BASE + "#/quiz"); pg.reload(); pg.wait_for_selector(".qz-title")
    pg.get_by_role("button", name="Begin the quiz").click(force=True); pg.wait_for_selector(".quiz-tile")
    pg.wait_for_function("!document.querySelector('.quiz-step').textContent.includes('+')", timeout=60000)
    total = int(re.search(r"of (\d+)", pg.locator(".quiz-step").text_content()).group(1)); mine = 0; shown = []
    for step in range(total):
        names = pg.locator(".quiz-name").all_inner_texts()
        check(len(names) == 15, "page %d has exactly 15 (%d)" % (step + 1, len(names)))
        n = sum(1 for x in names if x.startswith("Mine")); mine += n; shown += names
        check(step >= 5 or n >= 3, "page %d has shows from your list (%d)" % (step + 1, n))
        if step < total - 1:
            pg.get_by_role("button", name="Next").click(); pg.wait_for_function("t=>document.querySelector('.quiz-step').textContent.startsWith('Page %d')" % (step + 2))
    check(total == 10, "ten full pages (%d)" % total)
    check(all(t in shown for t in ["Tekkonkinkreet", "Btooom!", "Akudama Drive", "91 Days"]), "your named shows are always in the quiz, missing: " + str([t for t in ["Tekkonkinkreet", "Btooom!", "Akudama Drive", "91 Days"] if t not in shown]))
    check(not any(mine_name(i) in shown for i in range(2, 51, 2)), "shows that have a prequel are never offered")
    check(any(mine_name(i) in shown for i in range(1, 51, 2)), "first seasons from your list still are")
    check(not errs, "no errors %s" % errs); b.close()
print("\nALL PASS" if not problems else "\nFAILED %d" % len(problems)); sys.exit(1 if problems else 0)
