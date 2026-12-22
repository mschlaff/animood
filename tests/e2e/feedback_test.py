import os, sys, tempfile
import os, sys, tempfile
import json, sys
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright

BASE = "http://localhost:4173/"
import tempfile
OUT = tempfile.mkdtemp()
problems = []

def check(cond, msg):
    print(("PASS " if cond else "FAIL ") + msg)
    if not cond:
        problems.append(msg)

# Pool of 24, interleaved so the first 12 contain 4 of each kind.
def mk(i, kind):
    genres, score = {"iya": (["Iyashikei", "Slice of Life"], 7.6),
                     "act": (["Action", "Suspense"], 8.8),
                     "dra": (["Drama", "Music"], 8.0)}[kind]
    return {"mal_id": 100 + i, "title": "%s-%d" % (kind.capitalize(), i), "score": score, "members": 200000 - i * 1000,
            "genres": [{"name": g} for g in genres], "images": {}, "synopsis": "A story.", "type": "TV"}

POOL = []
for n in range(8):
    POOL += [mk(len(POOL), "act"), mk(len(POOL) + 1, "iya"), mk(len(POOL) + 2, "dra")]

calls = []

def tenrai(route):
    url = route.request.url
    calls.append(url)
    u = urlparse(url)
    q = {k: v[0] for k, v in parse_qs(u.query).items()}
    path = u.path.split("/v1", 1)[1]
    if path == "/genres/anime":
        body = {"data": []}
    elif path.startswith("/anime/") and path.endswith("/full"):
        i = int(path.split("/")[2])
        body = {"data": next(a for a in POOL if a["mal_id"] == i)}
    else:
        body = {"data": POOL[: int(q.get("limit", 12))], "pagination": {"has_next_page": False}}
    route.fulfill(status=200, content_type="application/json", headers={"access-control-allow-origin": "*"}, body=json.dumps(body))

def titles(pg):
    return pg.locator("article.anime-tile .card-title").all_inner_texts()

def card(pg, title):
    return pg.locator("article.anime-tile", has=pg.locator(".card-title", has_text=title)).first

def settle(pg):
    pg.wait_for_timeout(250)
    pg.wait_for_function("document.querySelectorAll('.skeleton').length === 0 && document.querySelectorAll('article.anime-tile').length > 0", timeout=30000)

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 1180, "height": 950})
    pg = ctx.new_page()
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.route("**/fonts.*/**", lambda r: r.abort())
    pg.route("**/api.tenrai.org/**", tenrai)
    pg.route("**/graphql.anilist.co/**", lambda r: r.abort("failed"))
    pg.goto(BASE + "#/?browse=1")
    settle(pg)

    check("Fits me" in pg.inner_text("article.anime-tile"), "Cards show Fits me / Not for me buttons")
    check(pg.locator("text=Tap “Fits me” or “Not for me”").count() == 1, "First-run hint explains the buttons")
    check(pg.locator(".tag-reason").count() == 0, "No 'Because you like' tags before any rating")
    first_order = titles(pg)

    # 1. a feedback tap must not navigate
    iya = [t for t in titles(pg) if t.startswith("Iya")]
    check(len(iya) >= 3, "12 initial picks include several Iyashikei shows (%d)" % len(iya))
    card(pg, iya[0]).get_by_role("button", name="Fits me").click()
    check("/anime/" not in pg.url, "Tapping Fits me does not open the details page")
    check(card(pg, iya[0]).get_by_role("button", name="Fits me").get_attribute("aria-pressed") == "true", "Fits me shows as pressed")
    check("Learning your taste · 1 rating" in pg.inner_text(".taste-row"), "After 1 rating: 'Learning your taste · 1 rating'")
    check(titles(pg) == first_order, "Cards do not reorder under your finger after a tap")

    # 2. Not for me hides immediately, with undo
    act = [t for t in titles(pg) if t.startswith("Act")]
    card(pg, act[0]).get_by_role("button", name="Not for me").click()
    check(act[0] not in titles(pg), "Not for me hides the card immediately")
    check(pg.locator(".undo-note").count() == 1 and act[0] in pg.inner_text(".undo-note"), "Undo note names the hidden show")
    pg.get_by_role("button", name="Undo").click()
    check(act[0] in titles(pg), "Undo brings the card back")
    check("1 rating" in pg.inner_text(".taste-row"), "Undo removes the rating (still 1 rating)")

    # 3. build up taste: reject action, like a second Iyashikei
    card(pg, act[0]).get_by_role("button", name="Not for me").click()
    card(pg, iya[1]).get_by_role("button", name="Fits me").click()
    check("Tuned to you · 3 ratings" in pg.inner_text(".taste-row"), "After 3 ratings: 'Tuned to you · 3 ratings'")
    check("Iyashikei" in pg.inner_text(".taste-row") or "Slice of Life" in pg.inner_text(".taste-row"), "Chip says what you lean toward: %s" % pg.inner_text(".taste-row").replace("\n", " ")[:90])
    pg.screenshot(path=OUT + "/feedback-desktop.png", full_page=False)

    # 4. next load is re-ranked, from a bigger pool
    calls.clear()
    pg.get_by_role("button", name="Show different ones").click()
    settle(pg)
    sizes = [parse_qs(urlparse(c).query).get("limit", [""])[0] for c in calls if "/top/anime" in c or "/anime?" in c]
    check("24" in sizes, "Tuned: asks for a bigger candidate pool (limits %s)" % sizes)
    after = titles(pg)
    print("   after tuning:", after)
    check(act[0] not in after, "Rejected show stays hidden after reload")
    lead = after[:5]
    check(all(t.startswith("Iya") for t in lead), "Top 5 are all Iyashikei-style picks: %s" % lead)
    check(pg.locator(".tag-reason").count() >= 3, "Boosted picks explain themselves (%d 'Because you like ...' tags)" % pg.locator(".tag-reason").count())
    check(pg.locator(".tag-reason").first.inner_text().startswith("Because you like"), "Reason text: %r" % pg.locator(".tag-reason").first.inner_text())
    check(iya[0] not in after[:6] and iya[1] not in after[:6], "Shows you already rated 'fits' are not among the top picks (they drop down, off page 1 when there are enough fresh ones)")
    check(pg.locator("article.is-loved").count() == sum(1 for t in after if t in (iya[0], iya[1])), "Any already-loved show that is listed is outlined")

    # 5. persists
    pg.reload()
    settle(pg)
    check("Tuned to you · 3 ratings" in pg.inner_text(".taste-row"), "Ratings survive a reload")
    check(titles(pg)[0].startswith("Iya"), "Fresh page load is already tuned (first pick %s)" % titles(pg)[0])

    # 6. details page: buttons present, shared state
    card(pg, titles(pg)[0]).locator("a.card-link").click()
    pg.wait_for_selector(".details-title")
    check(pg.locator(".rate-row").count() == 1, "Details page has the Fits me / Not for me buttons")
    pg.locator(".rate-row").get_by_role("button", name="Fits me").click()
    pg.get_by_role("button", name="Back").click()
    pg.wait_for_selector("article.anime-tile")
    check("4 ratings" in pg.inner_text(".taste-row"), "Rating from the details page counts (4 ratings)")

    # 7. reset needs two taps
    pg.get_by_role("button", name="Reset taste").click()
    check(pg.get_by_role("button", name="Tap again to reset").count() == 1, "Reset asks for a second tap")
    pg.get_by_role("button", name="Tap again to reset").click()
    check(pg.locator("text=Tap “Fits me” or “Not for me”").count() == 1, "Reset clears all ratings")
    check(not errs, "No page errors %s" % errs)
    ctx.close()

    # mobile look
    m = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    mp = m.new_page()
    mp.route("**/fonts.*/**", lambda r: r.abort())
    mp.route("**/api.tenrai.org/**", tenrai)
    mp.route("**/graphql.anilist.co/**", lambda r: r.abort("failed"))
    mp.goto(BASE + "#/?browse=1")
    settle(mp)
    t0 = titles(mp)
    card(mp, [t for t in t0 if t.startswith("Iya")][0]).get_by_role("button", name="Fits me").click()
    check(mp.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), "Mobile: no horizontal overflow")
    mp.locator("article.anime-tile").first.scroll_into_view_if_needed()
    mp.evaluate("window.scrollTo(0, document.querySelector('.taste-row').getBoundingClientRect().top + window.scrollY - 70)")
    mp.screenshot(path=OUT + "/feedback-mobile.png")
    m.close()
    b.close()

print("\nRESULT:", "ALL PASSED" if not problems else "FAILURES (%d): %s" % (len(problems), problems))
sys.exit(1 if problems else 0)
