import os, sys, tempfile
import os, sys, tempfile
import json, sys
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright
BASE="http://localhost:4173/"; problems=[]
def check(c,m):
    print(("PASS " if c else "FAIL ")+m)
    if not c: problems.append(m)
H={"access-control-allow-origin":"*"}
def show(i,title,score,genres,streaming=None):
    return {"mal_id":i,"title":title,"title_english":title,"score":score,"members":100000,"genres":[{"name":g} for g in genres],"images":{},"synopsis":"A story.","type":"TV","year":2015,"streaming":streaming or []}
POOL=[show(100,"Blood Arena",8.9,["Action","Horror"],[{"name":"Crunchyroll","url":"https://example.com/cr"}]),
      show(101,"Quiet Meadow",7.6,["Slice of Life","Iyashikei"]),
      show(102,"Plain Show",7.0,["Comedy"])]+[show(110+i,"Filler %d"%i,7.5,["Comedy"]) for i in range(20)]
al_mode={"v":"links"}
def anilist(route):
    if al_mode["v"]=="down": return route.abort()
    body=json.dumps({"data":{"Media":{"id":1,"idMal":101,"title":{"english":"Quiet Meadow","romaji":"Q"},"coverImage":{},"externalLinks":[{"site":"Netflix","url":"https://example.com/nf","type":"STREAMING","isDisabled":False},{"site":"Twitter","url":"https://example.com/tw","type":"SOCIAL","isDisabled":False},{"site":"Dead","url":"https://example.com/x","type":"STREAMING","isDisabled":True}],"genres":[],"tags":[]}}})
    if json.loads(route.request.post_data or "{}").get("variables",{}).get("idMal")==102: body=json.dumps({"data":{"Media":{"id":2,"idMal":102,"title":{"english":"Plain Show"},"coverImage":{},"externalLinks":[],"genres":[],"tags":[]}}})
    route.fulfill(status=200,content_type="application/json",headers=H,body=body)
def tenrai(route):
    u=urlparse(route.request.url); q={k:v[0] for k,v in parse_qs(u.query).items()}; path=u.path.split("/v1",1)[1]
    if path=="/genres/anime": body={"data":[]}
    elif path.startswith("/anime/") and path.endswith("/full"): body={"data":next(a for a in POOL if a["mal_id"]==int(path.split("/")[2]))}
    else: body={"data":POOL,"pagination":{"has_next_page":False}}
    route.fulfill(status=200,content_type="application/json",headers=H,body=json.dumps(body))
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={"width":420,"height":900}); errs=[]
    pg.on("pageerror",lambda e:errs.append(str(e)))
    pg.route("**/fonts.*/**",lambda r:r.abort()); pg.route("**/graphql.anilist.co/**",anilist); pg.route("**/api.tenrai.org/**",tenrai)
    pg.goto(BASE+"#/anime/100"); pg.wait_for_selector(".watch-panel")
    pg.wait_for_selector(".watch-links a"); l=pg.locator(".watch-links a")
    check(l.count()==1 and "Crunchyroll" in l.first.inner_text() and l.first.get_attribute("href")=="https://example.com/cr" and l.first.get_attribute("target")=="_blank","links from the main provider shown")
    check("depends on your country" in pg.locator(".watch-panel").inner_text(),"country note shown")
    pg.goto(BASE+"#/anime/101"); pg.wait_for_selector(".watch-links a")
    t=pg.locator(".watch-links").inner_text(); check("Netflix" in t and "Twitter" not in t and "Dead" not in t,"AniList fallback: streaming only, no social or disabled links: "+t.replace("\n"," "))
    pg.goto(BASE+"#/anime/102"); pg.wait_for_selector("text=No streaming links are listed"); check(True,"empty state message")
    al_mode["v"]="down"
    pg.goto(BASE+"#/anime/102"); pg.reload(); pg.wait_for_selector("text=No streaming links are listed"); check(True,"AniList down: graceful empty state")
    al_mode["v"]="links"
    # mood ranking on Home
    pg.goto(BASE + "#/?browse=1"); pg.wait_for_selector("article.anime-tile")
    pg.get_by_role("button",name="Calm").click(); pg.wait_for_timeout(300)
    pg.wait_for_function("document.querySelectorAll('.skeleton').length===0 && document.querySelectorAll('article.anime-tile').length>0",timeout=20000)
    first=pg.locator("article.anime-tile .card-title").first.inner_text()
    check(first=="Quiet Meadow","Calm puts the iyashikei show first despite a lower score (got %s)"%first)
    check("Calm: Iyashikei" in pg.locator("article.anime-tile").first.inner_text(),"why chip explains the match")
    pg.get_by_role("button",name="Intense").click(); pg.wait_for_timeout(300)
    pg.wait_for_function("document.querySelectorAll('.skeleton').length===0 && document.querySelectorAll('article.anime-tile').length>0",timeout=20000)
    check(pg.locator("article.anime-tile .card-title").first.inner_text()=="Blood Arena","Intense puts the action/horror show first")
    pg.goto(BASE+"#/anime/101"); pg.wait_for_selector(".feels"); check("Calm" in pg.locator(".feels").inner_text(),"details 'feels like' uses the richer signals")
    check(not errs,"no page errors %s"%errs); b.close()
print("\nALL PASS" if not problems else "\nFAILED %d"%len(problems)); sys.exit(1 if problems else 0)
