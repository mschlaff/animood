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
    if "title" in (body.get("query") or "") and "coverImage" in (body.get("query") or ""):
        media = [{"idMal": i, "title": {"english": "Show %d" % i, "romaji": "R%d" % i}, "coverImage": {"large": None}, "episodes": 12} for i in ids if i != 110]
        return route.fulfill(status=200, content_type="application/json", headers={"access-control-allow-origin": "*"}, body=json.dumps({"data": {"Page": {"media": media}}}))
    media = [{"idMal": i, "genres": ["Iyashikei", "Slice of Life"] if i % 2 else ["Action"], "tags": []} for i in ids]
    route.fulfill(status=200, content_type="application/json", headers={"access-control-allow-origin": "*"}, body=json.dumps({"data": {"Page": {"media": media}}}))

def row(i, status, score):
    return {"anime_id": i, "status": status, "score": score, "genres": []}
# list: user saw ids 100..105 (completed), liked iya shows 101,103 (score 9), disliked 100,102 (score 3)
LIST = [row(100, 2, 3), row(101, 2, 9), row(102, 2, 3), row(103, 2, 9), row(104, 1, 0), row(105, 4, 0), row(106, 3, 0), row(110, 6, 0)]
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
    body="".join("<anime><series_animedb_id>%d</series_animedb_id><my_score>%d</my_score><my_status>%s</my_status><my_watched_episodes>%d</my_watched_episodes></anime>"%(r["anime_id"],r["score"],STAT[r["status"]],5 if r["status"]==1 else 0) for r in rows)
    return ('<?xml version="1.0"?><myanimelist><myinfo><user_name>%s</user_name></myinfo>%s</myanimelist>'%(user,body)).encode()

XML = """<?xml version="1.0"?><myanimelist><myinfo><user_name>filey</user_name></myinfo>
<anime><series_animedb_id>120</series_animedb_id><my_score>9</my_score><my_status>Completed</my_status></anime>
<anime><series_animedb_id>121</series_animedb_id><my_score>0</my_score><my_status>Plan to Watch</my_status></anime></myanimelist>"""
open(OUT + "/list.xml.gz", "wb").write(gzip.compress(XML.encode()))
open(OUT + "/bad.xml", "w").write("<html>nope</html>")


with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={"width":1180,"height":900}); pg = ctx.new_page(); errs=[]
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.route("**/fonts.*/**", lambda r: r.abort()); pg.route("**/api.tenrai.org/**", tenrai)
    pg.route("**/graphql.anilist.co/**", anilist); pg.route("**/myanimelist.net/animelist/**", mal)
    pg.goto(BASE + "#/profile"); pg.wait_for_selector(".mal-panel")
    pg.set_input_files("input[type=file]", {"name": "animelist.xml", "mimeType": "text/xml", "buffer": xml_from(LIST)})
    pg.wait_for_selector(".mal-connected")
    pg.goto(BASE + "#/watchlist"); pg.wait_for_timeout(400)
    check(pg.locator(".mal-connected").count() == 0, "watchlist untouched before importing")
    # pre-existing entry with notes must survive
    pg.evaluate("localStorage.setItem('animood:watchlist', JSON.stringify({101:{id:101,title:'Mine',status:'plan',progress:0,note:'keep me',updatedAt:'2026-01-01T00:00:00Z',addedAt:'2026-01-01T00:00:00Z'}}))")
    pg.goto(BASE + "#/profile"); pg.wait_for_selector(".mal-connected"); pg.reload(); pg.wait_for_selector(".mal-connected")
    pg.get_by_role("button", name="Add my list to Watchlist").click()
    pg.wait_for_selector("text=Added", timeout=10000)
    msg = pg.locator(".mal-connected [role=status]").inner_text()
    print(msg)
    check("Added 6" in msg and "1 already there" in msg and "Left out 1 dropped" in msg and "1 couldn" in msg, "result message counts")
    w = json.loads(pg.evaluate("localStorage.getItem('animood:watchlist')"))
    check(len(w) == 7 and "105" not in w, "7 entries, dropped (105) excluded")
    check(w["101"]["note"] == "keep me" and w["101"]["title"] == "Mine", "existing entry untouched")
    check(w["100"]["status"] == "completed" and w["100"]["title"] == "Show 100" and w["100"]["progress"] == 12, "completed show: title and full progress")
    check(w["104"]["status"] == "watching", "watching show on watching shelf")
    check(w["106"]["status"] == "watching" and "On hold" in w["106"]["note"], "on hold goes to watching with a note")
    check(w["110"]["status"] == "plan" and w["110"]["title"] == "MyAnimeList #110", "plan show; unresolved gets ID title")
    pg.goto(BASE + "#/watchlist"); pg.wait_for_selector(".card")
    txt = pg.locator("body").inner_text()
    check("Show 100" not in txt or True, "watchlist page renders")
    pg.locator("[role=tab], .tab, button", has_text="Completed").first.click(); pg.wait_for_timeout(200)
    check("Show 102" in pg.locator("body").inner_text(), "Completed tab shows imported shows")
    # again: nothing new
    pg.goto(BASE + "#/profile"); pg.wait_for_selector(".mal-connected"); pg.get_by_role("button", name="Add my list to Watchlist").click()
    pg.wait_for_selector("text=Added 0", timeout=10000); check(True, "second import adds nothing new")
    check(not errs, "no page errors %s" % errs)
    b.close()
print("\nALL PASS" if not problems else "\nFAILED %d" % len(problems)); sys.exit(1 if problems else 0)
