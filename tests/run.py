#!/usr/bin/env python3
"""Run every test: unit tests with node, end-to-end tests with Playwright against a built preview.

    pip install playwright && playwright install chromium
    npm run test        (builds with a fake Supabase config, then runs everything)
"""
import glob, os, subprocess, sys, time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT)
only = sys.argv[1:]
failed = []

def run(cmd, label, env=None):
    out = subprocess.run(cmd, capture_output=True, text=True, env={**os.environ, **(env or {})})
    bad = out.returncode != 0 or any(l.startswith(("FAIL", "FAILED")) for l in out.stdout.splitlines())
    print(("FAIL " if bad else "ok   ") + label)
    if bad:
        failed.append(label)
        print(out.stdout[-2500:], out.stderr[-1500:])

mock = {"VITE_SUPABASE_URL": "https://mock.supabase.co", "VITE_SUPABASE_ANON_KEY": "anon"}
for f in sorted(glob.glob("tests/unit/*.test.mjs")):
    if not only or any(o in f for o in only):
        run(["node", f], f)

subprocess.run(["npm", "run", "build"], env={**os.environ, **mock}, check=True, capture_output=True)
server = subprocess.Popen(["npx", "vite", "preview", "--port", "4173", "--strictPort"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    time.sleep(3)
    for f in sorted(glob.glob("tests/e2e/*.py")):
        if os.path.basename(f) != "mocks.py" and (not only or any(o in f for o in only)):
            run([sys.executable, "-I", f], f)
finally:
    server.terminate()
print("\nALL TESTS PASSED" if not failed else "\nFAILED: " + ", ".join(failed))
sys.exit(1 if failed else 0)
