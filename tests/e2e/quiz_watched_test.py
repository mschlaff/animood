import os, sys, re, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mocks import *

src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "src", "lib", "curated.js")).read()
TITLES = [a or b for a, b in re.findall(r"'([^']*)'|\"([^\"]*)\"", src)]
H2 = {"access-control-allow-origin": "*"}

def mid(t): return 90000 + abs(hash(t)) % 900000

LOOKUPS = []
def anilist(route):
    if route.request.method == "OPTIONS":
        route.fulfill(status=204, headers={"access-control-allow-origin": "*", "access-control-allow-headers": "content-type,accept", "access-control-allow-methods": "POST"}); return
    body = json.loads(route.request.post_data); data = {}
    if "search:" in body["query"]:
        LOOKUPS.append(len(body["variables"]))
        for k, t in body["variables"].items():
            data["m" + k[1:]] = {"media": [{"id": mid(t), "idMal": mid(t), "title": {"english": t}, "synonyms": [], "coverImage": {"large": ""}, "genres": ["Drama", "Slice of Life"], "tags": [], "format": "TV", "seasonYear": 2015, "averageScore": 80, "description": "x"}]}
    elif "relations" in body["query"]:
        data = {"Page": {"media": [{"idMal": i, "relations": {"edges": []}} for i in body["variables"].get("ids", [])]}}
    route.fulfill(status=200, content_type="application/json", headers=H2, body=json.dumps({"data": data}))

def run(pg):
    pg.goto(BASE + "#/quiz"); pg.reload(); pg.wait_for_selector(".qz-title")
    pg.get_by_role("button", name="Begin the quiz").click(force=True); pg.wait_for_selector(".quiz-tile")
    pg.wait_for_function("!document.querySelector('.quiz-step').textContent.includes('+')", timeout=60000)
    total = int(re.search(r"of (\d+)", pg.locator(".quiz-step").text_content()).group(1))
    for step in range(total):
        if step < 2:
            for i in range(3): pg.locator(".quiz-tile").nth(i).click()
        if step < total - 1:
            pg.get_by_role("button", name="Next").click(); pg.wait_for_function("t=>document.querySelector('.quiz-step').textContent.startsWith('Page %d')" % (step + 2))
    pg.get_by_role("button", name="Reveal my mood").click(); pg.wait_for_selector("img.quiz-card", timeout=20000)
    return [int(h.split("/anime/")[1]) for h in pg.locator(".quiz-suggest a").evaluate_all("els=>els.map(e=>e.getAttribute('href'))")]

WATCHED = {str(mid(t)): {"id": mid(t), "title": t, "status": "done", "progress": 0, "addedAt": "2026-01-01T00:00:00Z", "updatedAt": "2026-01-01T00:00:00Z"} for t in TITLES if t != "Spirited Away"}
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    pg = b.new_context(viewport={"width": 390, "height": 844}).new_page()
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.route("**/fonts.*/**", lambda r: r.abort()); pg.route("**/graphql.anilist.co/**", anilist); pg.route("**/api.tenrai.org/**", tenrai); pg.route("**mock.supabase.co/**", sb)
    pg.route("**/cdn.myanimelist.net/**", lambda r: r.abort())
    pg.goto(BASE); pg.evaluate("w=>localStorage.setItem('animood:watchlist',JSON.stringify(w))", WATCHED)
    out = run(pg)
    check(any(str(i) in WATCHED for i in out), "signed out: nothing is hidden (suggestions include listed shows %s)" % out)
    pg.locator(".avatar-btn").click(); pg.get_by_role("menuitem", name="Log in or sign up").click()
    pg.get_by_label("Email").fill("tex@example.com"); pg.get_by_label("Password").fill("secret1"); pg.locator(".modal button[type=submit]").click()
    pg.wait_for_selector(".modal", state="detached"); pg.wait_for_timeout(1500)
    first = len(LOOKUPS); check(first > 0, "first visit looks the shows up (%d requests)" % first)
    out = run(pg)
    check(len(LOOKUPS) - first < first, "second visit reuses saved shows (%d new lookups vs %d the first time)" % (len(LOOKUPS) - first, first))
    check(len(out) > 0 and not any(str(i) in WATCHED for i in out), "signed in: no watchlist shows suggested %s" % out)
    check(not errs, "no errors %s" % errs); b.close()
print("\nALL PASS" if not problems else "\nFAILED %d" % len(problems)); sys.exit(1 if problems else 0)
