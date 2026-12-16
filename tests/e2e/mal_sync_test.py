import os, sys, tempfile
import os, sys, tempfile
import json, sys, time, base64
from playwright.sync_api import sync_playwright
BASE="http://localhost:4173/"; problems=[]
def check(c,m):
    print(("PASS " if c else "FAIL ")+m)
    if not c: problems.append(m)
def b64(o): return base64.urlsafe_b64encode(json.dumps(o).encode()).decode().rstrip("=")
UID="11111111-1111-1111-1111-111111111111"
def session(email):
    now=int(time.time())
    tok=b64({"alg":"HS256","typ":"JWT"})+"."+b64({"sub":UID,"email":email,"aud":"authenticated","role":"authenticated","exp":now+3600,"iat":now})+".sig"
    user={"id":UID,"aud":"authenticated","role":"authenticated","email":email,"app_metadata":{},"user_metadata":{},"created_at":"2026-01-01T00:00:00Z","identities":[{"id":"x"}]}
    return {"access_token":tok,"token_type":"bearer","expires_in":3600,"expires_at":now+3600,"refresh_token":"r","user":user}, user
DB={}   # key -> value (server)
puts=[]
confirm={"on":False}
H={"access-control-allow-origin":"*","access-control-allow-headers":"*","access-control-allow-methods":"*"}
def sb(route):
    r=route.request; u=r.url
    if r.method=="OPTIONS": return route.fulfill(status=204,headers=H)
    if "/auth/v1/token" in u:
        body=json.loads(r.post_data or "{}")
        if body.get("password")!="secret1": return route.fulfill(status=400,headers=H,content_type="application/json",body=json.dumps({"code":400,"error_code":"invalid_credentials","msg":"Invalid login credentials"}))
        s,_=session(body["email"]); return route.fulfill(status=200,headers=H,content_type="application/json",body=json.dumps(s))
    if "/auth/v1/signup" in u:
        body=json.loads(r.post_data or "{}")
        s,user=session(body["email"])
        if confirm["on"]: return route.fulfill(status=200,headers=H,content_type="application/json",body=json.dumps(user))
        return route.fulfill(status=200,headers=H,content_type="application/json",body=json.dumps(s))
    if "/auth/v1/logout" in u: return route.fulfill(status=204,headers=H)
    if "/auth/v1/user" in u:
        _,user=session("tex@example.com"); return route.fulfill(status=200,headers=H,content_type="application/json",body=json.dumps(user))
    if "/rest/v1/user_data" in u:
        if r.method=="GET":
            return route.fulfill(status=200,headers=H,content_type="application/json",body=json.dumps([{"key":k,"value":v} for k,v in DB.items()]))
        rows=json.loads(r.post_data or "[]"); puts.append([x["key"] for x in rows])
        for x in rows: DB[x["key"]]=x["value"]
        return route.fulfill(status=201,headers=H,body="")
    route.fulfill(status=404,headers=H,body="{}")

POOL=[{"mal_id":100+i,"title":"T-%d"%i,"score":8,"members":1000,"genres":[{"name":"Drama"}],"images":{},"synopsis":"s","type":"TV"} for i in range(12)]
def tenrai(route):
    if "/anime/" in route.request.url and route.request.url.split("?")[0].endswith("/full"):
        i=int(route.request.url.split("/anime/")[1].split("/")[0]); a=next(x for x in POOL if x["mal_id"]==i)
        return route.fulfill(status=200,content_type="application/json",headers=H,body=json.dumps({"data":a}))
    route.fulfill(status=200,content_type="application/json",headers=H,body=json.dumps({"data":POOL,"pagination":{"has_next_page":False}}))


MAL={"username":"tex","source":"profile","importedAt":"2026-12-15T10:00:00Z","hideSeen":True,"entries":{"101":["completed",9],"102":["plan",0]},"seeds":[{"id":101,"v":1,"genres":["Drama"]}]}
with sync_playwright() as p:
    b=p.chromium.launch()
    def newpage(ctx):
        pg=ctx.new_page(); errs=[]
        pg.on("pageerror",lambda e:errs.append(str(e)))
        pg.route("**/fonts.*/**",lambda r:r.abort()); pg.route("**/graphql.anilist.co/**",lambda r:r.abort())
        pg.route("**/api.tenrai.org/**",tenrai); pg.route("**mock.supabase.co/**",sb); return pg,errs
    def login(pg):
        pg.wait_for_selector(".avatar-btn"); pg.locator(".avatar-btn").click(); pg.get_by_role("menuitem",name="Log in or sign up").click()
        pg.get_by_label("Email").fill("tex@example.com"); pg.get_by_label("Password").fill("secret1")
        pg.locator(".modal button[type=submit]").click(); pg.wait_for_selector(".modal",state="detached")
    ctx=b.new_context(); pg,e1=newpage(ctx); pg.goto(BASE); pg.wait_for_selector(".avatar-btn")
    pg.evaluate("m=>localStorage.setItem('animood:mal',JSON.stringify(m))",MAL); pg.reload()
    login(pg); pg.wait_for_timeout(1500)
    check(DB.get("animood:mal",{}).get("username")=="tex" and DB["animood:mal"]["entries"]["101"]==["completed",9],"MAL connection uploaded to account at login")
    ctx2=b.new_context(); pg2,e2=newpage(ctx2); pg2.goto(BASE); login(pg2)
    pg2.goto(BASE+"#/profile"); pg2.wait_for_selector(".mal-connected",timeout=8000)
    check("tex" in pg2.locator(".mal-connected").inner_text(),"second device shows MAL connected after login")
    pg2.goto(BASE+"#/anime/101"); pg2.wait_for_selector(".mal-seen",timeout=8000)
    check("scored it 9/10" in pg2.locator(".mal-seen").inner_text(),"second device knows the score")
    # disconnect on device 2 syncs
    pg2.goto(BASE+"#/profile"); pg2.wait_for_selector(".mal-connected"); pg2.get_by_role("button",name="Disconnect").click(); pg2.get_by_role("button",name="Tap again to disconnect").click()
    pg2.wait_for_timeout(2200)
    check(DB.get("animood:mal","missing") is None,"disconnect clears it in the account")
    check(not e1 and not e2,"no page errors")
    b.close()
print("\nALL PASS" if not problems else "\nFAILED %d"%len(problems)); sys.exit(1 if problems else 0)
