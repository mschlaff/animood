import os, sys, tempfile
import os, sys, tempfile
import json, sys
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright
problems=[]
def check(c,m):
    print(("PASS " if c else "FAIL ")+m)
    if not c: problems.append(m)
MV_SYNOPSES=["Official music video for the band's single.","A MUSIC VIDEOS compilation.","Music-Video directed by X."]
def item(i, gid):
    kind=i%4
    base={"mal_id":gid*1000+i,"title":"Show%dx%d"%(gid,i),"score":8.0,"members":300000,"images":{},"genres":[],"type":"TV",
          "synopsis":"A normal story about friends and music."}
    if kind==1: base.update(type="Music", synopsis="", title="MV-type %d"%i)
    if kind==2: base.update(synopsis=MV_SYNOPSES[i%3], title="MV-desc %d"%i)
    return base
def tenrai(r):
    u=urlparse(r.request.url); q={k:v[0] for k,v in parse_qs(u.query).items()}; path=u.path.split("/v1",1)[1]
    if path=="/genres/anime": body={"data":[{"mal_id":36,"name":"Slice of Life"},{"mal_id":8,"name":"Drama"},{"mal_id":19,"name":"Music"}]}
    elif path=="/top/anime": body={"data":[item(i,99) for i in range(16)]}
    else: body={"data":[item(i,int(q.get("genres","1").split(",")[0])) for i in range(16)],"pagination":{"has_next_page":True}}
    r.fulfill(status=200,content_type="application/json",headers={"access-control-allow-origin":"*"},body=json.dumps(body))
al_q=[]
def anilist(r):
    if r.request.method=="OPTIONS":
        r.fulfill(status=204,headers={"access-control-allow-origin":"*","access-control-allow-headers":"content-type,accept","access-control-allow-methods":"POST"});return
    b=json.loads(r.request.post_data); al_q.append(b["query"])
    media=[]
    for i in range(12):
        m={"id":i+1,"idMal":5000+i,"title":{"english":"AL %d"%i},"coverImage":{},"averageScore":80,"popularity":20000,"genres":[],"tags":[],"studios":{"nodes":[]},"format":"TV","description":"Lovely tale."}
        if i%3==1: m.update(format="MUSIC",title={"english":"AL-MV-fmt %d"%i})
        if i%3==2: m.update(description="An animated <i>music video</i> for a song.",title={"english":"AL-MV-desc %d"%i})
        media.append(m)
    r.fulfill(status=200,content_type="application/json",headers={"access-control-allow-origin":"*"},body=json.dumps({"data":{"Page":{"media":media}}}))
def titles(pg): return pg.locator("a.card-link .card-title").all_inner_texts()
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page()
    pg.on("requestfailed",lambda r: print("requestfailed",r.url[:80],r.failure))
    pg.route("**/fonts.*/**",lambda r:r.abort()); pg.route("**/api.tenrai.org/**",tenrai); pg.route("**/graphql.anilist.co/**",anilist)
    pg.goto("http://localhost:4173/#/?browse=1"); pg.wait_for_selector("a.card-link",timeout=20000)
    t=titles(pg); check(t and not any("MV" in x for x in t),"Today's picks: no music videos (%d shown)"%len(t))
    pg.get_by_role("button",name="Melancholy",exact=True).click()
    pg.wait_for_selector(".section-title:has-text('Melancholy picks')"); pg.wait_for_function("document.querySelectorAll('.skeleton').length===0 && document.querySelectorAll('a.card-link').length>0",timeout=60000)
    try: pg.wait_for_function("document.querySelectorAll('a.card-link').length===12",timeout=30000)
    except Exception: pass
    t=titles(pg); check(len(t)==12 and not any("MV" in x for x in t),"Melancholy (Drama+Music): still 12 results, none are MVs (%d)"%len(t))
    pg.get_by_role("radio",name="Hidden gem").click()
    pg.wait_for_selector(".section-title:has-text('Melancholy hidden gems')"); pg.wait_for_selector("a.card-link .card-title:has-text('AL ')",timeout=60000)  # old cards can linger while loading
    t=titles(pg); check(t and not any("MV" in x for x in t),"Hidden gem via AniList: no MVs (%d shown)"%len(t))
    print("anilist queries seen:",len(al_q))
    check(al_q and all("format_not_in: [MUSIC]" in q for q in al_q if "Page(" in q and "relations" not in q),"AniList query excludes MUSIC format server-side")
    b.close()
print("\nRESULT:","ALL PASSED" if not problems else "FAILURES: %s"%problems); sys.exit(1 if problems else 0)
