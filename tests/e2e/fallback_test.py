import os, sys, tempfile
import os, sys, tempfile
import json, re, sys
from playwright.sync_api import sync_playwright

BASE = "http://localhost:4173/"
problems = []

def check(cond, msg):
    print(("PASS " if cond else "FAIL ") + msg)
    if not cond:
        problems.append(msg)

def al_media(i, title, genres, tags=()):
    return {
        "id": 1000 + i, "idMal": i, "title": {"romaji": title + " R", "english": title, "native": "テスト"},
        "coverImage": {"extraLarge": None, "large": None}, "averageScore": 80 + i, "episodes": 12,
        "seasonYear": 2021, "status": "FINISHED", "format": "TV",
        "description": "First line.<br><br>A <i>gentle</i> story &amp; more.",
        "genres": genres, "tags": [{"name": t, "rank": 90, "isMediaSpoiler": False} for t in tags],
        "studios": {"nodes": [{"name": "Studio AL"}]}, "siteUrl": "https://anilist.co/anime/%d" % (1000 + i),
    }

MEDIA = [al_media(1, "Paper Moon", ["Slice of Life", "Comedy"], ["Iyashikei"]),
         al_media(2, "Static Bloom", ["Drama", "Music"]),
         al_media(3, "Voltage Heart", ["Action", "Sports"])]

al_bodies = []

def anilist(route):
    req = route.request
    if req.method == "OPTIONS":
        route.fulfill(status=204, headers={"access-control-allow-origin": "*", "access-control-allow-headers": "content-type,accept", "access-control-allow-methods": "POST"})
        return
    body = json.loads(req.post_data)
    al_bodies.append(body)
    v = body["variables"]
    if "Media(" in body["query"] and "Page(" not in body["query"]:
        m = next((x for x in MEDIA if x["idMal"] == v.get("idMal")), None)
        data = {"Media": m}
    else:
        data = {"Page": {"media": MEDIA}}
    route.fulfill(status=200, content_type="application/json", headers={"access-control-allow-origin": "*"}, body=json.dumps({"data": data}))

with sync_playwright() as p:
    b = p.chromium.launch()

    # Scenario A: Tenrai unreachable (like the dead Jikan host) -> AniList
    ctx = b.new_context(viewport={"width": 1180, "height": 900})
    pg = ctx.new_page()
    errors, warns = [], []
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.on("console", lambda m: warns.append(m.text) if m.type == "warning" else None)
    pg.route("**/fonts.*/**", lambda r: r.abort())
    tenrai_hits = []
    pg.route("**/api.tenrai.org/**", lambda r: (tenrai_hits.append(r.request.url), r.abort("failed")))
    pg.route("**/graphql.anilist.co/**", anilist)
    pg.goto(BASE + "#/?browse=1")
    pg.wait_for_selector("a.card-link", timeout=20000)
    check(pg.locator("a.card-link").count() == 3, "A: Today's picks load from AniList when Tenrai fails")
    check(any("Tenrai failed" in w for w in warns), "A: fallback logged a warning")
    pg.get_by_role("button", name="Cozy", exact=True).click()
    pg.wait_for_selector(".section-title:has-text('Cozy picks')")
    for _ in range(80):  # old cards linger for a frame, so wait until the Cozy query has actually gone out and loading is over
        if any(x["variables"].get("tags") == ["Iyashikei"] for x in al_bodies if "Page(" in x["query"]): break
        pg.wait_for_timeout(250)
    pg.wait_for_function("document.querySelectorAll('.skeleton').length===0 && document.querySelectorAll('a.card-link').length>0", timeout=20000)
    check(pg.locator("a.card-link").count() >= 1, "A: Cozy picks load")
    vs = [x["variables"] for x in al_bodies if "Page(" in x["query"]]
    check(any(v.get("tags") == ["Iyashikei"] for v in vs), "A: Cozy maps Iyashikei to an AniList tag")
    check(any(v.get("genres") == ["Slice of Life", "Comedy"] for v in vs), "A: Cozy maps Slice of Life + Comedy to genres")
    check(any("Horror" in (v.get("genresNot") or []) and "Thriller" in (v.get("genresNot") or []) for v in vs), "A: excludes Horror + Suspense(->Thriller)")
    hits_before = len(tenrai_hits)
    pg.locator("a.card-link").first.click()
    pg.wait_for_selector(".details-title", timeout=20000)
    check(pg.url.endswith("#/anime/1"), "A: details route uses MAL id")
    syn = pg.inner_text(".synopsis")
    check("<" not in syn and "&amp;" not in syn and "gentle story & more" in syn, "A: synopsis HTML cleaned")
    link = pg.get_by_role("link", name="MyAnimeList").first.get_attribute("href")
    check(link == "https://myanimelist.net/anime/1", "A: MyAnimeList link preserved (%s)" % link)
    check(len(tenrai_hits) == hits_before, "A: sticks with AniList after fallback (no repeat Tenrai calls)")
    check(not errors, "A: no page errors %s" % errors)
    ctx.close()

    # Scenario B: Tenrai works (Jikan v4 schema) -> used directly, AniList untouched
    ctx = b.new_context()
    pg = ctx.new_page()
    pg.route("**/fonts.*/**", lambda r: r.abort())
    al_calls = []
    pg.route("**/graphql.anilist.co/**", lambda r: (al_calls.append(r.request.post_data or ''), r.abort()))
    def tenrai(r):
        path = r.request.url.split("/v1", 1)[1]
        if path.startswith("/top/anime"):
            data = {"data": [{"mal_id": 9, "title": "Tenrai Top", "genres": [{"name": "Drama"}], "score": 9.1, "images": {}}]}
        else:
            data = {"data": []}
        r.fulfill(status=200, content_type="application/json", headers={"access-control-allow-origin": "*"}, body=json.dumps(data))
    pg.route("**/api.tenrai.org/**", tenrai)
    pg.goto(BASE + "#/?browse=1")
    pg.wait_for_selector("a.card-link", timeout=20000)
    check("Tenrai Top" in pg.inner_text(".grid"), "B: Tenrai used when reachable")
    check(all("relations" in q for q in al_calls), "B: AniList only asked about sequels (no lists) when Tenrai works")
    ctx.close()

    # Scenario C: everything down -> friendly error, no crash
    ctx = b.new_context()
    pg = ctx.new_page()
    pg.route("**/fonts.*/**", lambda r: r.abort())
    pg.route("**/api.tenrai.org/**", lambda r: r.abort("failed"))
    pg.route("**/graphql.anilist.co/**", lambda r: r.abort("failed"))
    pg.goto(BASE + "#/?browse=1")
    pg.wait_for_selector("button:has-text('Try again')", timeout=20000)
    check(pg.locator("text=couldn't reach the anime database").count() == 1, "C: all providers down shows retry message")
    ctx.close()
    b.close()

print("\nRESULT:", "ALL PASSED" if not problems else "FAILURES: %s" % problems)
sys.exit(1 if problems else 0)
