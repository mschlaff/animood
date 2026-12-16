import os, sys, tempfile
sys.path.insert(0, os.path.dirname(__file__))
from playwright.sync_api import sync_playwright
from mocks import tenrai, check, problems, BASE

with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={"width": 390, "height": 844}, accept_downloads=True); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.route("**/fonts.*/**", lambda r: r.abort()); pg.route("**/api.tenrai.org/**", tenrai)
    pg.route("**/graphql.anilist.co/**", lambda r: r.abort())
    pg.goto(BASE + "#/quiz"); pg.wait_for_selector(".quiz-tile")
    check(pg.locator(".quiz-tile").count() >= 3, "quiz shows shows to pick (%d)" % pg.locator(".quiz-tile").count())
    btn = pg.get_by_role("button", name="Pick 3 more"); check(btn.is_disabled(), "needs three picks first")
    for i in range(3): pg.locator(".quiz-tile").nth(i).click()
    check(pg.locator(".quiz-tile.on").count() == 3, "three picked")
    pg.get_by_role("button", name="Show my mood").click()
    pg.wait_for_selector(".quiz-mood"); pg.wait_for_selector("img.quiz-card", timeout=20000)
    check(len(pg.locator(".quiz-mood").inner_text()) > 2, "result names a mood: " + pg.locator(".quiz-mood").inner_text())
    check(pg.locator(".quiz-suggest li").count() > 0, "suggestions shown (%d)" % pg.locator(".quiz-suggest li").count())
    check(pg.evaluate("document.querySelector('img.quiz-card').src.startsWith('data:image/png')"), "share card rendered")
    check(pg.evaluate("(()=>{const c=document.querySelector('canvas');return c.width===1080&&c.height===1920})()"), "card is story sized")
    pg.evaluate("delete navigator.canShare; delete navigator.share")
    with pg.expect_download() as d: pg.get_by_role("button", name="Share or save card").click() if pg.get_by_role("button", name="Share or save card").count() else pg.get_by_role("button", name="Download card").click()
    check(d.value.suggested_filename.startswith("my-anime-mood-"), "card downloads as png: " + d.value.suggested_filename)
    pg.locator("img.quiz-card").screenshot(path=os.path.join(tempfile.gettempdir(), "quizcard.png"))
    check(pg.evaluate("document.documentElement.scrollWidth<=390"), "no horizontal scroll: " + pg.evaluate("[...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>391).slice(0,4).map(e=>e.className||e.tagName).join(',')"))
    pg.get_by_role("button", name="Retake quiz").click(); pg.wait_for_selector(".quiz-tile")
    check(pg.locator(".quiz-tile.on").count() == 0, "retake resets picks")
    check(not errs, "no errors %s" % errs); b.close()
print("\nALL PASS" if not problems else "\nFAILED %d" % len(problems)); sys.exit(1 if problems else 0)
