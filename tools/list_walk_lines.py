"""
CHAIR FLYING - list every line the Holding Practice walk-through can say, for make_holding_voices.py.

The lines are made in holding.js from each practice hold, so this runs the app's own code: it opens
the app in a browser, makes thousands of random holds (with the VOR step on), and saves every line
(as shown -> as said) to tools/holding-walk-lines.json, and the ones a fix with its own voice can say
(VOICE in holding.js) to its own list, like holding-walk-lines-fingr.json. Run it after changing the
walk-through in holding.js, then record:
  python -m http.server 8765            (in the project folder, in another window)
  python tools/list_walk_lines.py       (needs: pip install playwright, and Edge or Chromium)
  %USERPROFILE%\\.chair-flying-voices\\.venv\\Scripts\\python tools\\make_holding_voices.py
and the fix's own voice with make_holding_voices_elevenlabs.py (that one costs credits).
"""
import json
import os

from playwright.sync_api import sync_playwright

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "holding-walk-lines%s.json")
JS = """(() => {
  var H = ChairFlyingHolding._test, out = { "": {} };
  Object.keys(H.voice).forEach(function (id) { out["-" + id.toLowerCase()] = {}; });
  for (var i = 0; i < 40000; i++) {
    var id = H.all[i % H.all.length];
    var sc = H.make(H.place(id), { tas: [80, 90, 100, 120][i % 4], wind: (i >> 2) % 2 === 0, callsign: "Pipistrel 388EA" });
    var own = out["-" + id.toLowerCase()] || {};
    H.questions(sc).forEach(function (q) { (q.walk || []).forEach(function (b) { own[b.t] = out[""][b.t] = H.sayable(sc, b.t); }); });
  }
  // Said when going over a mistake at the end (the screen shows the details).
  Object.keys(out).forEach(function (k) { H.reviewSays.forEach(function (t) { out[k][t] = t; }); });
  return out;
})()"""

with sync_playwright() as p:
    try:
        browser = p.chromium.launch(channel="msedge")
    except Exception:
        browser = p.chromium.launch()
    page = browser.new_context(service_workers="block").new_page()
    page.add_init_script("localStorage.setItem('holdingPrefs', JSON.stringify({ vor: '1' }))")   # (its own empty browser, not yours)
    page.goto("http://localhost:8765/")
    page.wait_for_function("window.ChairFlyingHolding")
    lines = page.evaluate(JS)
    browser.close()
for fix, said in lines.items():
    with open(OUT % fix, "w", encoding="utf-8", newline="\n") as f:
        json.dump(dict(sorted(said.items())), f, indent=1)
    print("%d lines -> %s" % (len(said), OUT % fix))
