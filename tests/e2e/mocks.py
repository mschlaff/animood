"""Shared Playwright mocks: a fake Supabase (auth + user_data) and a tiny Tenrai."""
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
    route.fulfill(status=200,content_type="application/json",headers=H,body=json.dumps({"data":POOL,"pagination":{"has_next_page":False}}))

