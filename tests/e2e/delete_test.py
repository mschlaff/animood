import os, sys, tempfile
import sys; import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mocks import *
rpc={"mode":"missing","calls":0}
def sb2(route):
    r=route.request
    if "/rest/v1/rpc/delete_my_account" in r.url:
        if r.method=="OPTIONS": return route.fulfill(status=204,headers=H)
        rpc["calls"]+=1
        if rpc["mode"]=="missing": return route.fulfill(status=404,headers=H,content_type="application/json",body=json.dumps({"code":"PGRST202","message":"Could not find the function public.delete_my_account without parameters in the schema cache"}))
        return route.fulfill(status=204,headers=H)
    return sb(route)
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={"width":390,"height":844}); errs=[]
    pg.on("pageerror",lambda e:errs.append(str(e)))
    pg.route("**/fonts.*/**",lambda r:r.abort()); pg.route("**/graphql.anilist.co/**",lambda r:r.abort()); pg.route("**/api.tenrai.org/**",tenrai); pg.route("**mock.supabase.co/**",sb2)
    pg.goto(BASE+"#/profile"); pg.wait_for_selector(".profile")
    check(pg.get_by_role("button",name="Delete account").count()==0,"no delete option when signed out")
    pg.evaluate("localStorage.setItem('animood:moodlog', JSON.stringify([{id:'a',mood:'calm',at:new Date().toISOString(),note:''}]))"); pg.reload(); pg.wait_for_selector(".profile")
    pg.get_by_role("button",name="Log in or sign up").click(); pg.get_by_label("Email").fill("tex@example.com"); pg.get_by_label("Password").fill("secret1")
    pg.locator(".modal button[type=submit]").click(); pg.wait_for_selector(".modal",state="detached")
    pg.get_by_role("button",name="Delete account").click()
    btn=pg.get_by_role("button",name="Delete my account"); check(btn.is_disabled(),"confirm disabled until typed")
    pg.get_by_label("Type delete to confirm").fill("delet"); check(btn.is_disabled(),"still disabled for partial text")
    pg.get_by_label("Type delete to confirm").fill("delete"); btn.click(); pg.wait_for_selector(".mal-error")
    check("not set up" in pg.locator(".mal-error").inner_text() and rpc["calls"]==1,"missing SQL function explained, still signed in")
    check(pg.get_by_role("button",name="Sign out").count()>0,"still signed in after failure")
    rpc["mode"]="ok"; btn.click()
    pg.wait_for_selector("text=Log in or sign up"); check(rpc["calls"]==2,"deleted via rpc and signed out")
    check(pg.evaluate("localStorage.getItem('animood:moodlog')!==null"),"data on this device kept")
    check(not errs,"no errors %s"%errs); b.close()
print("\nALL PASS" if not problems else "\nFAILED %d"%len(problems)); sys.exit(1 if problems else 0)
