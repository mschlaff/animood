import os, sys, tempfile
import os, sys, tempfile
import json, sys, datetime as dt
from playwright.sync_api import sync_playwright
BASE="http://localhost:4173/"; problems=[]
def check(c,m):
    print(("PASS " if c else "FAIL ")+m)
    if not c: problems.append(m)
now=dt.datetime.now()
def at(d,h=10): return (now.replace(hour=h,minute=0,second=0,microsecond=0)-dt.timedelta(days=d)).astimezone(dt.timezone.utc).isoformat().replace("+00:00","Z")
LOG=[{"id":"a","mood":"calm","at":at(0),"note":""},{"id":"b","mood":"calm","at":at(1),"note":""},{"id":"c","mood":"energetic","at":at(2),"note":""},{"id":"d","mood":"melancholy","at":at(9),"note":""}]
FB={"1":{"id":1,"v":1,"mood":"calm","genres":["Slice of Life","Iyashikei"],"title":"x"},"2":{"id":2,"v":1,"mood":"calm","genres":["Slice of Life"],"title":"y"}}
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={"width":390,"height":844}); errs=[]
    pg.on("pageerror",lambda e:errs.append(str(e))); pg.route("**/fonts.*/**",lambda r:r.abort())
    pg.goto(BASE+"#/timeline"); pg.wait_for_selector("text=How are you feeling right now?")
    check(pg.locator(".insights").count()==0,"no insights card when the journal is empty")
    pg.evaluate("([l,f])=>{localStorage.setItem('animood:moodlog',JSON.stringify(l));localStorage.setItem('animood:feedback',JSON.stringify(f));}",[LOG,FB]); pg.reload(); pg.wait_for_selector(".insights")
    t=pg.locator(".insights").inner_text()
    check("This week: 3 check-ins on 3 days, mostly Calm." in t,"this week recap: "+t.split("\n")[2] if len(t.split("\n"))>2 else t)
    check("Last week: 1 check-in on 1 day, mostly Melancholy." in t,"last week recap")
    check("3-day streak" in t,"streak chip")
    check(pg.locator(".mood-bars li").count()==3 and "Calm" in pg.locator(".mood-bars li").first.inner_text(),"mood bars, Calm first")
    check("When you feel Calm you like Slice of Life, Iyashikei." in t,"what fits you line")
    check(pg.evaluate("document.documentElement.scrollWidth<=390"),"no horizontal scroll")
    pg.screenshot(path=os.path.join(tempfile.gettempdir(), "insights.png"))
    check(not errs,"no errors %s"%errs); b.close()
print("\nALL PASS" if not problems else "\nFAILED %d"%len(problems)); sys.exit(1 if problems else 0)
