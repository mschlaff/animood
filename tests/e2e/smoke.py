import os, sys, tempfile
import os, sys, tempfile
import json, re, sys
from playwright.sync_api import sync_playwright

import tempfile
OUT = tempfile.mkdtemp()
BASE = "http://localhost:4173/"

def anime(i, title, genres, themes=()):
    return {
        "mal_id": i, "title": title + " (JP)", "title_english": title, "title_japanese": "テスト",
        "images": {"webp": {"large_image_url": "https://cdn.myanimelist.net/images/anime/x/%d.webp" % i}},
        "score": 8.0 + i / 100, "episodes": 12, "year": 2020 + (i % 5), "status": "Finished Airing", "type": "TV",
        "synopsis": ("A gentle story number %d about feelings and small moments. " % i) * 8,
        "genres": [{"name": g} for g in genres], "themes": [{"name": t} for t in themes],
        "studios": [{"name": "Studio Test"}], "url": "https://myanimelist.net/anime/%d" % i,
    }

ANIMES = [
    anime(1, "Paper Moon Diaries", ["Slice of Life", "Drama"], ["Iyashikei"]),
    anime(2, "Static Bloom", ["Drama", "Fantasy"]),
    anime(3, "Voltage Heart", ["Action", "Sports"]),
    anime(4, "Quiet Constellations", ["Fantasy", "Romance"], ["Iyashikei"]),
    anime(5, "Indigo Requiem", ["Drama"], ["Music"]),
    anime(6, "Marigold Drift", ["Adventure", "Fantasy"]),
]

GENRES = [(1, "Action"), (2, "Adventure"), (4, "Comedy"), (8, "Drama"), (10, "Fantasy"), (14, "Horror"),
          (22, "Romance"), (30, "Sports"), (36, "Slice of Life"), (41, "Suspense")]
THEMES = [(63, "Iyashikei"), (19, "Music"), (40, "Psychological")]

requests_seen = []

def handle(route):
    url = route.request.url
    requests_seen.append(url)
    path = url.split("api.tenrai.org/v1", 1)[1]
    if path.startswith("/genres/anime"):
        lst = THEMES if "themes" in path else GENRES
        body = {"data": [{"mal_id": i, "name": n} for i, n in lst]}
    elif path.startswith("/top/anime"):
        body = {"data": ANIMES}
    elif re.match(r"/anime/\d+/full", path):
        i = int(re.match(r"/anime/(\d+)/full", path).group(1))
        body = {"data": next(a for a in ANIMES if a["mal_id"] == i)}
    elif path.startswith("/anime?"):
        body = {"data": ANIMES[:4]}
    else:
        route.fulfill(status=404, body="{}")
        return
    route.fulfill(status=200, content_type="application/json", headers={"access-control-allow-origin": "*"}, body=json.dumps(body))

problems = []

def check(cond, msg):
    print(("PASS " if cond else "FAIL ") + msg)
    if not cond:
        problems.append(msg)

with sync_playwright() as p:
    browser = p.chromium.launch()
    ctx = browser.new_context(viewport={"width": 1180, "height": 900})
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append("pageerror: %s" % e))
    page.on("console", lambda m: errors.append("console.%s: %s" % (m.type, m.text)) if m.type == "error" and "myanimelist.net/images" not in m.text and "Failed to load resource" not in m.text else None)
    page.route("**/api.tenrai.org/v1/**", handle)
    page.route("**/graphql.anilist.co/**", lambda r: r.abort("failed"))
    page.route("**/fonts.*/**", lambda r: r.abort())
    page.route("**/cdn.myanimelist.net/**", lambda r: r.abort())

    page.goto(BASE + "#/?browse=1")
    page.wait_for_selector("a.card-link", timeout=15000)
    check(page.locator("a.card-link").count() == 6, "Home shows 6 top picks before any mood")
    check("Today's picks" in page.inner_text(".section-title"), "Home heading is Today's picks")
    page.screenshot(path=OUT + "/home-desktop.png", full_page=True)

    # chip flow
    before = page.locator("a.card-link .card-title").all_inner_texts()
    page.get_by_role("button", name="Cozy", exact=True).click()
    page.wait_for_selector(".section-title:has-text('Cozy picks')", timeout=15000)
    page.wait_for_function("b=>document.querySelectorAll('.skeleton').length===0 && [...document.querySelectorAll('a.card-link .card-title')].map(e=>e.innerText).join()!==b.join() && document.querySelectorAll('a.card-link').length>0", arg=before, timeout=30000)  # old cards can linger for a frame
    check(page.locator(".user-bubble").inner_text() == "feeling cozy", "Chip click shows user bubble 'feeling cozy'")
    check(page.locator("a.card-link").count() >= 1, "Cozy picks render cards")
    check(page.get_by_role("button", name="Cozy", exact=True).get_attribute("aria-pressed") == "true", "Cozy chip is pressed")
    page.screenshot(path=OUT + "/home-cozy.png", full_page=True)

    # save to timeline from home
    page.get_by_role("button", name="Save to timeline").click()
    check(page.get_by_role("button", name="Saved to timeline").is_visible(), "Home: Save to timeline confirms")

    # free-text flow
    page.fill("#mood-input", "I feel so tired and lonely tonight")
    page.keyboard.press("Enter")
    page.wait_for_selector(".section-title:has-text('Calm + Melancholy picks')", timeout=15000)
    page.wait_for_selector("a.card-link", timeout=15000)
    check("tired and lonely" in page.locator(".user-bubble").inner_text(), "Typed text appears as user bubble")
    title = page.inner_text(".section-title")
    check("Calm" in title and "Melancholy" in title, "Typed text mapped to Calm + Melancholy (got %r)" % title)

    # unreadable text
    page.fill("#mood-input", "zzzz qqqq")
    page.keyboard.press("Enter")
    page.wait_for_selector(".cloud:has-text(\"couldn't quite read\")", timeout=15000)
    check(True, "Unreadable text gets the gentle fallback message")

    # details
    page.wait_for_selector("a.card-link", timeout=15000)
    page.locator("a.card-link").first.click()
    page.wait_for_selector(".details-title", timeout=15000)
    check(page.inner_text(".details-title") != "", "Details page renders a title: %s" % page.inner_text(".details-title"))
    check(page.locator(".tag-mood").count() >= 1, "Details shows 'Feels like' mood tags")
    page.screenshot(path=OUT + "/details-desktop.png", full_page=True)
    page.get_by_role("button", name="Add to watchlist").click()
    check(page.get_by_role("button", name="In your watchlist").is_visible(), "Add to watchlist toggles state")
    page.get_by_role("button", name="Log this feeling").click()
    page.locator(".log-panel").get_by_role("button", name="Calm", exact=True).click()
    page.fill("#log-note", "Soft and slow, exactly right.")
    page.locator(".log-panel").get_by_role("button", name="Save to timeline").click()
    page.wait_for_selector(".notice", timeout=5000)
    check("mood timeline" in page.inner_text(".notice"), "Details: logging a feeling confirms")

    # watchlist
    page.get_by_role("link", name="Watchlist", exact=True).first.click()
    page.wait_for_selector(".chips[role=tablist]", timeout=5000)
    check(page.locator(".wl-card").count() == 0 and page.locator(".state .cloud").is_visible(), "Watching tab starts empty (new saves land in Plan to watch)")
    # entry starts as 'plan' → switch tab
    page.get_by_role("tab", name=re.compile("Plan to watch")).click()
    page.wait_for_selector(".wl-card", timeout=5000)
    page.get_by_label("One episode forward").click()
    page.get_by_role("tab", name=re.compile("Watching")).click()
    page.wait_for_selector(".wl-card", timeout=5000)
    check("1 / 12" in page.inner_text(".wl-progress-row"), "Progress +1 moves entry to Watching with 1 / 12")
    check(page.locator(".wl-selects select").nth(1).input_value() == "calm", "Logged mood synced into watchlist ('calm')")
    page.screenshot(path=OUT + "/watchlist-desktop.png", full_page=True)

    # timeline
    page.get_by_role("link", name="Timeline", exact=True).first.click()
    page.wait_for_selector(".tl-item", timeout=5000)
    check(page.locator(".tl-item").count() == 2, "Timeline has 2 entries (home save + details log), got %d" % page.locator(".tl-item").count())
    check(page.locator(".week-dot.filled").count() == 1, "Week strip marks today")
    page.screenshot(path=OUT + "/timeline-desktop.png", full_page=True)

    # persistence
    page.reload()
    page.wait_for_selector(".tl-item", timeout=5000)
    check(page.locator(".tl-item").count() == 2, "Timeline persists across reload (localStorage)")

    # mobile layout
    m = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    mp = m.new_page()
    mp.route("**/api.tenrai.org/v1/**", handle)
    mp.route("**/graphql.anilist.co/**", lambda r: r.abort("failed"))
    mp.route("**/fonts.*/**", lambda r: r.abort())
    mp.route("**/cdn.myanimelist.net/**", lambda r: r.abort())
    mp.on("pageerror", lambda e: errors.append("mobile pageerror: %s" % e))
    mp.goto(BASE + "#/?browse=1")
    mp.wait_for_selector("a.card-link", timeout=15000)
    check(mp.locator(".nav-bottom").is_visible() and not mp.locator(".nav-top").is_visible(), "Mobile shows bottom nav, hides top nav")
    check(mp.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), "Mobile: no horizontal overflow")
    mp.get_by_role("button", name="Dreamy", exact=True).click()
    mp.wait_for_selector(".section-title:has-text('Dreamy picks')", timeout=15000)
    mp.wait_for_selector("a.card-link", timeout=15000)
    mp.screenshot(path=OUT + "/home-mobile.png", full_page=False)
    mp.locator("a.card-link").first.click()
    mp.wait_for_selector(".details-title", timeout=15000)
    mp.screenshot(path=OUT + "/details-mobile.png", full_page=False)
    check(mp.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), "Mobile details: no horizontal overflow")

    browser.close()

print("\nJikan requests made:", len(requests_seen))
print("Console/page errors:", errors if errors else "none")
if errors:
    problems.append("console errors")
print("\nRESULT:", "ALL PASSED" if not problems else "FAILURES: %s" % problems)
sys.exit(1 if problems else 0)
