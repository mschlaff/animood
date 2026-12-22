import os, sys, tempfile
import os, sys, tempfile
import json, gzip, sys
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright

BASE = "http://localhost:4173/"
import tempfile
OUT = tempfile.mkdtemp()
problems = []
def check(c, m):
    print(("PASS " if c else "FAIL ") + m)
    if not c: problems.append(m)

def mk(i, kind):
    genres, score = {"iya": (["Iyashikei", "Slice of Life"], 7.6), "act": (["Action", "Suspense"], 8.8)}[kind]
    return {"mal_id": 100 + i, "title": "%s-%d" % (kind.capitalize(), i), "score": score, "members": 200000 - i * 1000,
            "genres": [{"name": g} for g in genres], "images": {}, "synopsis": "A story.", "type": "TV"}
POOL = []
for n in range(20):
    POOL += [mk(len(POOL), "act"), mk(len(POOL) + 1, "iya")]   # ids 100..139

def tenrai(route):
    u = urlparse(route.request.url); q = {k: v[0] for k, v in parse_qs(u.query).items()}
    path = u.path.split("/v1", 1)[1]
    if path == "/genres/anime": body = {"data": []}
    elif path.startswith("/anime/") and path.endswith("/full"):
        body = {"data": next(a for a in POOL if a["mal_id"] == int(path.split("/")[2]))}
    else: body = {"data": POOL[: int(q.get("limit", 12))], "pagination": {"has_next_page": False}}
    route.fulfill(status=200, content_type="application/json", headers={"access-control-allow-origin": "*"}, body=json.dumps(body))

# AniList genre lookup for seeds
def anilist(route):
    body = json.loads(route.request.post_data or "{}")
    ids = body.get("variables", {}).get("ids") or []
    media = [{"idMal": i, "genres": ["Iyashikei", "Slice of Life"] if i % 2 else ["Action"], "tags": []} for i in ids]
    route.fulfill(status=200, content_type="application/json", headers={"access-control-allow-origin": "*"}, body=json.dumps({"data": {"Page": {"media": media}}}))

def row(i, status, score):
    return {"anime_id": i, "status": status, "score": score, "genres": []}
# list: user saw ids 100..105 (completed), liked iya shows 101,103 (score 9), disliked 100,102 (score 3)
LIST = [row(100, 2, 3), row(101, 2, 9), row(102, 2, 3), row(103, 2, 9), row(104, 2, 0), row(105, 4, 0), row(110, 6, 0)]
mode = {"v": "ok"}
def mal(route):
    u = urlparse(route.request.url); name = u.path.split("/")[2]
    h = {"access-control-allow-origin": "*"}
    if mode["v"] == "block": return route.abort()
    if name == "ghost": return route.fulfill(status=404, headers=h, body="no")
    if name == "secret": return route.fulfill(status=403, headers=h, body="no")
    off = int(parse_qs(u.query).get("offset", ["0"])[0])
    route.fulfill(status=200, content_type="application/json", headers=h, body=json.dumps(LIST if off == 0 else []))


STAT={1:"Watching",2:"Completed",3:"On-Hold",4:"Dropped",6:"Plan to Watch"}
def xml_from(rows, user="tex"):
    body="".join("<anime><series_animedb_id>%d</series_animedb_id><my_score>%d</my_score><my_status>%s</my_status><my_watched_episodes>%d</my_watched_episodes></anime>"%(r["anime_id"],r["score"],STAT[r["status"]],0) for r in rows)
    return ('<?xml version="1.0"?><myanimelist><myinfo><user_name>%s</user_name></myinfo>%s</myanimelist>'%(user,body)).encode()
def payload(rows,name="animelist.xml",user="tex"):
    return {"name":name,"mimeType":"text/xml","buffer":xml_from(rows,user)}

XML = """<?xml version="1.0"?><myanimelist><myinfo><user_name>filey</user_name></myinfo>
<anime><series_animedb_id>120</series_animedb_id><my_score>9</my_score><my_status>Completed</my_status></anime>
<anime><series_animedb_id>121</series_animedb_id><my_score>0</my_score><my_status>Plan to Watch</my_status></anime></myanimelist>"""
open(OUT + "/list.xml.gz", "wb").write(gzip.compress(XML.encode()))
open(OUT + "/bad.xml", "w").write("<html>nope</html>")

def titles(pg): return pg.locator("article.anime-tile .card-title").all_inner_texts()
def settle(pg):
    pg.wait_for_timeout(300)
    pg.wait_for_function("document.querySelectorAll('.skeleton').length === 0 && document.querySelectorAll('article.anime-tile').length > 0", timeout=30000)

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 1180, "height": 950})
    pg = ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.route("**/fonts.*/**", lambda r: r.abort())
    pg.route("**/api.tenrai.org/**", tenrai)
    pg.route("**/graphql.anilist.co/**", anilist)
    pg.route("**/myanimelist.net/animelist/**", mal)
    pg.goto(BASE + "#/?browse=1"); settle(pg)
    before = titles(pg)
    check(len(before) == 12 and "Act-0" in before, "baseline 12 picks incl. Act-0 (id 100)")

    pg.goto(BASE + "#/profile")
    check(pg.get_by_role("link", name="export page").count() == 1 and pg.get_by_label("MyAnimeList username or profile link").count() == 0, "panel explains the export steps; no username box")
    # bad files
    pg.set_input_files("input[type=file]", OUT + "/bad.xml"); pg.wait_for_selector(".mal-error")
    check("export" in pg.locator(".mal-error").inner_text().lower(), "wrong file rejected")
    pg.set_input_files("input[type=file]", {"name": "empty.xml", "mimeType": "text/xml", "buffer": xml_from([])}); pg.wait_for_function("document.querySelector('.mal-error')?.textContent.includes('no anime')")
    check(True, "empty export explained")
    # gz export connects, username from file
    pg.set_input_files("input[type=file]", OUT + "/list.xml.gz"); pg.wait_for_selector(".mal-connected")
    check("filey" in pg.locator(".mal-connected").inner_text(), "gz export connects with username from file")
    pg.get_by_role("button", name="Disconnect").click(); pg.get_by_role("button", name="Tap again to disconnect").click()
    check(pg.get_by_role("button", name="Connect MyAnimeList").is_visible(), "disconnect works")

    # xml export success
    pg.set_input_files("input[type=file]", payload(LIST))
    pg.wait_for_selector(".mal-connected")
    txt = pg.locator(".mal-connected").inner_text()
    pg.goto(BASE + "#/?browse=1"); settle(pg)
    check("tex" in txt and "6 seen" in txt.replace("\n", " "), "connected summary: " + txt.replace("\n", " | "))
    after = titles(pg)
    for gone in ["Act-0", "Iya-1", "Act-2", "Iya-3", "Act-4", "Iya-5"]:
        check(gone not in after, "seen show hidden: " + gone)
    check("Act-10" in after, "plan-to-watch show (110) kept visible")
    check(len(after) == 12, "still 12 cards after hiding, got %d" % len(after))
    check("Hid " in pg.locator(".seen-note").inner_text(), "hid-count note shown")
    check("from MyAnimeList" in pg.locator(".taste-row").inner_text(), "taste chip counts MAL seeds")
    saved = json.loads(pg.evaluate("localStorage.getItem('animood:mal')"))
    check(saved["username"] == "tex" and saved["hideSeen"] is True and len(saved["seeds"]) >= 2 and saved["source"] == "file", "stored data ok")

    # toggle off => seen shows return
    pg.goto(BASE + "#/profile"); pg.get_by_label("Hide shows I've seen").uncheck(); pg.goto(BASE + "#/?browse=1"); settle(pg)
    check("Act-4" in titles(pg), "toggle off brings seen shows back")
    pg.goto(BASE + "#/profile"); pg.get_by_label("Hide shows I've seen").check(); pg.goto(BASE + "#/?browse=1"); settle(pg)
    check("Act-0" not in titles(pg), "toggle on hides again")

    # persistence + details pill
    pg.reload(); settle(pg)
    check("Act-0" not in titles(pg), "persists after reload")
    pg.goto(BASE + "#/profile"); check(pg.locator(".mal-connected").is_visible(), "profile shows connection after reload")
    pg.goto(BASE + "#/anime/101"); pg.wait_for_selector(".rate-row")
    check("scored it 9/10" in pg.locator(".mal-seen").inner_text(), "details shows MAL status and score")

    # own watchlist completed hides too
    pg.goto(BASE + "#/?browse=1"); settle(pg)
    tgt = titles(pg)[0]
    pg.evaluate("""(t) => { const id = 130; const w = {}; w[id] = {id, title:'x', status:'completed', progress:0}; localStorage.setItem('animood:watchlist', JSON.stringify(w)); window.dispatchEvent(new StorageEvent('storage', {key:'animood:watchlist'})); }""", tgt)
    pg.reload(); settle(pg)
    check("Act-30" not in titles(pg), "show completed in own watchlist is hidden")

    # mobile
    pg.set_viewport_size({"width": 360, "height": 780}); pg.reload(); settle(pg)
    check(pg.evaluate("document.documentElement.scrollWidth <= 360"), "no horizontal scroll at 360px")
    check(not errs, "no page errors: %s" % errs)
    b.close()
print("\nALL PASS" if not problems else "\nFAILED: %d" % len(problems))
sys.exit(1 if problems else 0)
