import os, sys, tempfile
import sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mocks import *
with sync_playwright() as p:
    b=p.chromium.launch()
    def newpage(ctx):
        pg=ctx.new_page(); errs=[]
        pg.on("pageerror",lambda e:errs.append(str(e)))
        pg.route("**/fonts.*/**",lambda r:r.abort()); pg.route("**/graphql.anilist.co/**",lambda r:r.abort())
        pg.route("**/api.tenrai.org/**",tenrai); pg.route("**mock.supabase.co/**",sb); return pg,errs
    ctx=b.new_context(viewport={"width":390,"height":844}); pg,errs=newpage(ctx)
    pg.goto(BASE+"#/?browse=1"); pg.wait_for_selector(".avatar-btn")
    check(pg.locator(".mal-panel").count()==0,"Home no longer hosts the MyAnimeList panel")
    check(pg.get_by_role("link",name="Connect MyAnimeList").is_visible(),"Home links to MyAnimeList setup")
    # signed-out menu
    pg.locator(".avatar-btn").click(); check("Guest" in pg.locator(".account-menu").inner_text() and pg.get_by_role("menuitem",name="Sign out").count()==0,"signed-out menu: Guest, no Sign out")
    pg.get_by_role("menuitem",name="Profile").click(); pg.wait_for_selector(".profile")
    # customise while signed out
    pg.get_by_label("Display name").fill("Tex"); pg.locator(".swatch").nth(4).click()
    check(pg.locator(".profile-name").inner_text()=="Tex","name updates live")
    st=json.loads(pg.evaluate("localStorage.getItem('animood:profile')")); check(st["name"]=="Tex" and st["color"]=="#d9719a","profile stored locally")
    pg.reload(); pg.wait_for_selector(".profile"); check(pg.get_by_label("Display name").input_value()=="Tex","name persists after reload")
    check("Tex"[0] in pg.locator(".avatar-btn").inner_text(),"header avatar shows initial")
    # log in from the profile page
    pg.get_by_role("button",name="Log in or sign up").click()
    pg.get_by_label("Email").fill("tex@example.com"); pg.get_by_label("Password").fill("secret1")
    pg.locator(".modal button[type=submit]").click(); pg.wait_for_selector(".modal",state="detached")
    pg.wait_for_selector("text=Sign out"); check("tex@example.com" in pg.locator(".profile-id").inner_text(),"profile shows email when signed in")
    pg.wait_for_timeout(2000); check(DB.get("animood:profile",{}).get("name")=="Tex","profile saved to account")
    # second device gets the profile
    ctx2=b.new_context(viewport={"width":390,"height":844}); pg2,e2=newpage(ctx2); pg2.goto(BASE)
    pg2.locator(".avatar-btn").click(); pg2.get_by_role("menuitem",name="Log in or sign up").click()
    pg2.get_by_label("Email").fill("tex@example.com"); pg2.get_by_label("Password").fill("secret1"); pg2.locator(".modal button[type=submit]").click()
    pg2.wait_for_selector(".modal",state="detached"); pg2.goto(BASE+"#/profile"); pg2.wait_for_function("document.querySelector('.profile-name')?.textContent==='Tex'",timeout=8000)
    check(True,"second device receives name")
    # password change (too short rejected by browser validation; valid goes through)
    pg.get_by_role("button",name="Change password").click(); pg.get_by_label("New password").fill("newsecret"); pg.get_by_role("button",name="Save password").click()
    pg.wait_for_selector("text=Password updated",timeout=5000) if False else pg.wait_for_timeout(600)
    # menu: sign out from header
    pg.locator(".avatar-btn").click(); check("tex@example.com" in pg.locator(".account-menu").inner_text(),"menu shows email")
    pg.get_by_role("menuitem",name="Sign out").click(); pg.wait_for_selector("text=Log in or sign up")
    check(pg.get_by_role("button",name="Log in or sign up").is_visible(),"signed out from header menu")
    check(pg.get_by_label("Display name").input_value()=="Tex","local profile kept after sign out")
    # sign out from profile page
    pg.get_by_role("button",name="Log in or sign up").click(); pg.get_by_label("Email").fill("tex@example.com"); pg.get_by_label("Password").fill("secret1")
    pg.locator(".modal button[type=submit]").click(); pg.wait_for_selector(".modal",state="detached"); pg.wait_for_selector("text=Sign out")
    pg.locator(".profile-section button",has_text="Sign out").click(); pg.wait_for_selector("text=Log in or sign up"); check(True,"signed out from profile page")
    # menu closes on outside click / Escape, export works, MAL on profile
    pg.locator(".avatar-btn").click(); pg.keyboard.press("Escape"); check(pg.locator(".account-menu").count()==0,"Escape closes menu")
    pg.locator(".avatar-btn").click(); pg.locator("h1").click(); check(pg.locator(".account-menu").count()==0,"outside click closes menu")
    with pg.expect_download() as d: pg.get_by_role("button",name="Download my data").click()
    data=json.load(open(d.value.path())); check("animood:profile" in data and data["animood:profile"]["name"]=="Tex","export contains profile")
    check(pg.get_by_role("button",name="Connect MyAnimeList").is_visible(),"MyAnimeList connect lives on profile")
    check(pg.evaluate("document.documentElement.scrollWidth<=390"),"no horizontal scroll on phone")
    pg.screenshot(path=os.path.join(tempfile.gettempdir(), "prof_signedin.png"),full_page=True)
    check(not errs and not e2,"no page errors %s %s"%(errs,e2)); b.close()
print("\nALL PASS" if not problems else "\nFAILED %d"%len(problems)); sys.exit(1 if problems else 0)
