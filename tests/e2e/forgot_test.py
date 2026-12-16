import os, sys, tempfile
import sys; import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mocks import *
recover=[]
def sb2(route):
    r=route.request
    if "/auth/v1/recover" in r.url and r.method=="POST":
        recover.append(json.loads(r.post_data or "{}")); return route.fulfill(status=200,headers=H,content_type="application/json",body="{}")
    if r.method=="OPTIONS": return route.fulfill(status=204,headers=H)
    return sb(route)
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={"width":390,"height":844}); errs=[]
    pg.on("pageerror",lambda e:errs.append(str(e)))
    pg.route("**/fonts.*/**",lambda r:r.abort()); pg.route("**/graphql.anilist.co/**",lambda r:r.abort()); pg.route("**/api.tenrai.org/**",tenrai); pg.route("**mock.supabase.co/**",sb2)
    pg.goto(BASE); pg.wait_for_selector(".avatar-btn"); pg.locator(".avatar-btn").click(); pg.get_by_role("menuitem",name="Log in or sign up").click()
    pg.get_by_role("button",name="Forgot password?").click()
    check(pg.locator(".modal input[type=password]").count()==0,"reset form has no password field")
    check("Reset your password" in pg.locator(".modal").inner_text(),"reset heading")
    pg.get_by_label("Email").fill("tex@example.com"); pg.locator(".modal button[type=submit]").click()
    pg.wait_for_selector(".auth-notice"); check("reset link" in pg.locator(".auth-notice").inner_text(),"confirmation notice shown")
    check(len(recover)==1 and recover[0].get("email")=="tex@example.com","reset request sent for the email")
    pg.pause if False else None
    pg.get_by_role("button",name="Back to log in").click(); check(pg.get_by_label("Password").is_visible() and pg.get_by_role("button",name="Forgot password?").is_visible(),"back to login shows password and forgot link")
    pg.get_by_role("button",name="New here? Create an account").click(); check(pg.get_by_role("button",name="Forgot password?").count()==0,"no forgot link on sign up")
    check(not errs,"no page errors %s"%errs); b.close()
print("\nALL PASS" if not problems else "\nFAILED %d"%len(problems)); sys.exit(1 if problems else 0)
