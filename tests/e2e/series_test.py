import os, sys, tempfile
import os, sys, tempfile
import json, sys
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright
BASE="http://localhost:4173/"; problems=[]
def check(c,m):
    print(("PASS " if c else "FAIL ")+m)
    if not c: problems.append(m)
names=["Gintama Season 4","Gintama°","Gintama: Enchousen","Gintama The Movie: The Final Chapter","Naruto","Bleach","Cowboy Bebop","Mushishi","Frieren","Monster","Clannad","Haikyuu"]
POOL=[{"mal_id":100+i,"title":n,"title_english":n,"score":8.5-i*0.01,"members":100000,"genres":[{"name":"Comedy"}],"images":{},"synopsis":"s","type":"TV"} for i,n in enumerate(names)]
EXTRA=[{"mal_id":200+i,"title":n,"title_english":n,"score":7,"members":90000,"genres":[{"name":"Drama"}],"images":{},"synopsis":"s","type":"TV"} for i,n in enumerate(["Gintama: Silver Soul Arc","Erased","Steins;Gate","Death Note","Toradora","Violet Evergarden","Anohana","Your Name"])]
ALL=POOL+EXTRA
H={"access-control-allow-origin":"*"}
def tenrai(route):
    u=urlparse(route.request.url); q={k:v[0] for k,v in parse_qs(u.query).items()}; path=u.path.split("/v1",1)[1]
    if path=="/genres/anime": body={"data":[]}
    elif path.startswith("/anime/") and path.endswith("/full"): body={"data":next(a for a in ALL if a["mal_id"]==int(path.split("/")[2]))}
    else: body={"data":ALL[:int(q.get("limit",12))],"pagination":{"has_next_page":False}}
    route.fulfill(status=200,content_type="application/json",headers=H,body=json.dumps(body))
def titles(pg): return pg.locator("article.anime-tile .card-title").all_inner_texts()
def settle(pg):
    pg.wait_for_timeout(250); pg.wait_for_function("document.querySelectorAll('.skeleton').length===0 && document.querySelectorAll('article.anime-tile').length>0",timeout=30000)
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={"width":1180,"height":950}); errs=[]
    pg.on("pageerror",lambda e:errs.append(str(e)))
    pg.route("**/fonts.*/**",lambda r:r.abort()); pg.route("**/graphql.anilist.co/**",lambda r:r.abort()); pg.route("**/api.tenrai.org/**",tenrai)
    pg.goto(BASE + "#/?browse=1"); pg.reload(); settle(pg)
    t=titles(pg); check(sum("Gintama" in x for x in t)==1,"baseline shows one Gintama entry, not every season: %s"%[x for x in t if "Gintama" in x])
    card=pg.locator("article.anime-tile",has=pg.locator(".card-title",has_text="Gintama°")).first
    card.get_by_role("button",name="Not for me").click(); pg.wait_for_timeout(300)
    t=titles(pg); check(not any("Gintama" in x for x in t),"all Gintama entries vanish immediately: %s"%[x for x in t if "Gintama" in x])
    check(len(t)>=7 and "Naruto" in t,"other shows stay")
    check("same series" in pg.locator(".undo-note").inner_text().lower() or "seasons or movies" in pg.locator(".undo-note").inner_text(),"note explains series hiding")
    pg.reload(); settle(pg)
    check(not any("Gintama" in x for x in titles(pg)),"still hidden after reload / re-fetch (also the one beyond page 1)")
    pg.get_by_role("button",name="Show different ones").click(); settle(pg)
    check(not any("Gintama" in x for x in titles(pg)),"no Gintama on other pages either")
    pg.reload(); settle(pg)
    # undo: rate again via details toggles it off
    pg.goto(BASE+"#/anime/101"); pg.wait_for_selector(".rate-row")
    pg.get_by_role("button",name="Not for me").click(); pg.goto(BASE + "#/?browse=1"); pg.reload(); settle(pg)
    check(sum("Gintama" in x for x in titles(pg))==1,"removing the rating brings the series back")
    check(not errs,"no page errors %s"%errs); b.close()
print("\nALL PASS" if not problems else "\nFAILED %d"%len(problems)); sys.exit(1 if problems else 0)
