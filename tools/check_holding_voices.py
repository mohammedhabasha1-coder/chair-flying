"""
CHAIR FLYING - check that every line Holding Practice can say has its recording.

Run it after adding or rewording anything that is spoken (it changes nothing and costs nothing):
  python -m http.server 8765               (in the project folder, in another window)
  python tools/check_holding_voices.py     (needs: pip install playwright, and Edge or Chromium)
It runs the app's own code on thousands of random holds (with the VOR step on), and the results, and lists
each clearance piece and walk-through line with no clip. A fix with its own voice (VOICE in holding.js)
must have that voice for everything. Ends with an error if anything is missing.
"""
import os
import sys

from playwright.sync_api import sync_playwright

HOLDING = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "voices", "holding")
JS = """(async () => {
  var H = ChairFlyingHolding._test, idx = await (await fetch("voices/holding/index.json", { cache: "no-store" })).json();
  var own = {}, calls = {}, need = {}, seen = {};
  Object.keys(idx).forEach(function (k) { var f = "holding/" + idx[k]; (own[f] = own[f] || []).push(k); });
  function has(files, v) { return files && files.every(function (f) { return !v || (own[f] || []).some(function (k) { return k.indexOf(v + "|") === 0; }); }); }
  for (var i = 0; i < 60000; i++) {
    var id = i % 2 && H.voice[H.all[(i >> 1) % H.all.length]] === undefined ? Object.keys(H.voice)[0] : H.all[(i >> 1) % H.all.length], v = H.voice[id] || "";
    var sc = H.make(H.place(id), { tas: [80, 90, 100, 120][i % 4], wind: (i >> 2) % 2 === 0, callsign: ["Pipistrel 388EA", "Pipistrel 227AT"][(i >> 3) % 2] });
    var c = (v || "first voice") + " | " + H.clearance(sc);
    if (!(c in seen)) { seen[c] = 1; if (!has(H.files(sc), v)) calls[c] = 1; }
    var lines = H.reviewSays.slice();
    H.questions(sc).forEach(function (q) { (q.walk || []).forEach(function (b) { lines.push(b.say || b.t); }); });
    lines.forEach(function (t) {
      var k = (v || "first voice") + " | " + t;
      if (k in need) return;
      need[k] = has(H.teach(sc, t), v) ? 0 : H.sayable(sc, t).length;
    });
  }
  return { calls: Object.keys(calls), nCalls: Object.keys(seen).length, lines: need, files: Object.keys(own) };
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
    page.wait_for_timeout(1500)                     # (the app loads its own list of clips)
    r = page.evaluate(JS)
    browser.close()
missing = {k: n for k, n in r["lines"].items() if n}
gone = [f for f in r["files"] if not os.path.exists(os.path.join(HOLDING, f.split("/")[1]))]
print("%d walk-through lines and %d clearances checked" % (len(r["lines"]), r["nCalls"]))
for k in sorted(missing):
    print("NO CLIP:", k)
for k in r["calls"][:20]:
    print("CLEARANCE NOT FULLY RECORDED:", k)
for f in gone:
    print("FILE MISSING:", f)
if missing:
    print("%d lines missing, about %d credits at ElevenLabs for the ones in its voices" %
          (len(missing), sum(n for k, n in missing.items() if not k.startswith("first voice"))))
if missing or r["calls"] or gone:
    sys.exit(1)
print("Everything has its recording.")
