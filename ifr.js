/*
  CHAIR FLYING - Garmin and IFR practice, four parts:
    1. the Garmin screens alone, from straight ahead and already on, on the ramp or in the air (a "bench" of cockpit.js)
    2. clearances: hear one, write it down, get it checked
    3. the charts: a guided tour of each, and questions
    4. an approach from "expect it" to the runway or the missed approach, on those same screens
  What's said and asked, and where things stand on the charts, is in ifr-data.js. Practice only.
*/
(function () {
  "use strict";
  var I = window.CHAIR_FLYING_IFR, D = window.CHAIR_FLYING_DATA; if (!I || !D) return;
  var app, goHome = function () {}, P = load(), clock = 0, stopPage = null;
  function $(id) { return document.getElementById(id); }
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function mod(a, n) { return ((a % n) + n) % n; }
  function off(a, b) { return mod(a - b + 180, 360) - 180; }      // from b to a, the short way: + is to the right
  function load() { var p = {}; try { p = JSON.parse(localStorage.getItem("chair-flying-ifr")) || {}; } catch (e) { /* none yet */ } return p; }
  function keep() { try { localStorage.setItem("chair-flying-ifr", JSON.stringify(P)); } catch (e) { /* private window */ } }
  function plane() { return D.airplanes.filter(function (p) { return p.tail === P.tail; })[0] || D.airplanes.filter(function (p) { return p.tail === "N388EA"; })[0] || D.airplanes[0]; }
  function rate() { var r = +P.rate; return r >= 50 && r <= 200 ? r : 100; }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function short() { return plane().tail.replace(/^N/, ""); }
  function each(sel, fn) { Array.prototype.forEach.call(app.querySelectorAll(sel), fn); }

  /* ---------------- the voices ---------------- */
  function Snd() { return window.ChairFlyingSound || null; }
  function hush() { if (Snd()) Snd().hush(); }
  function say(files, text, who, after, live) {
    var S = Snd(); if (!S || !S.sayPieces) { if (after) setTimeout(after, 1200); return; }
    S.unlock(); S.setEnabled(true); S.hush(); S.sayPieces(files.map(function (f) { return "ifr/" + f + ".mp3"; }), text, who, after || null, rate() / 100, !!live);
  }
  function speedRow() { return '<div class="if-speed"><span>Voice speed</span><input type="range" id="if-rate" min="50" max="200" step="5" value="' + rate() + '" aria-label="Voice speed"><b id="if-pct">' + rate() + '%</b></div>'; }
  function speedOn() { var e = $("if-rate"); if (e) e.oninput = function () { P.rate = +e.value; keep(); $("if-pct").textContent = rate() + "%"; if (Snd() && Snd().setRate) Snd().setRate(rate() / 100); }; }

  /* ---------------- the pages ---------------- */
  function leave() { hush(); clearTimeout(clock); if (stopPage) { stopPage(); stopPage = null; } document.body.classList.remove("if-wide", "if-on"); }
  function page(title, back, html, wide) {
    leave(); app = $("app"); document.body.classList.add("if-on"); if (wide) document.body.classList.add("if-wide"); app.classList.remove("enter");
    app.innerHTML = '<div class="topbar"><button class="icon-btn" id="if-back">\u2039 Back</button><div class="title">' + esc(title) + '</div></div>' + html; window.scrollTo(0, 0);
    $("if-back").onclick = function () { leave(); back(); };
  }
  function big(id, t, sub, cls) { return '<button class="big-btn' + (cls ? " " + cls : "") + '" id="' + id + '">' + t + (sub ? '<span class="sub">' + sub + '</span>' : "") + '</button>'; }
  function chips(name, list, now) { return '<div class="chips if-chips" role="group">' + list.map(function (c) { return '<button class="chip" data-' + name + '="' + c[0] + '" aria-pressed="' + (String(c[0]) === String(now)) + '">' + c[1] + '</button>'; }).join("") + '</div>'; }
  function old() { return Date.now() > Date.UTC(2027, 0, 21, 9); }
  function validNote() { return '<p class="footer-note">FAA charts, valid ' + I.VALID.toLowerCase().replace(/\b(dec|jan)\b/g, function (m) { return m.charAt(0).toUpperCase() + m.slice(1); }) + (old() ? ". <b>These have run out: fine for practice, not for flying.</b>" : ".") + '<br>Practice only. The clearances are made up. Never use this page to fly.</p>'; }

  function home() {
    page("Garmin and IFR practice", goHome, '<h1>Garmin and IFR practice</h1><p class="lead">The screens from your airplane, real McKinney charts, and made-up clearances to copy.</p>' +
      '<h3>Airplane</h3>' + chips("tail", D.airplanes.map(function (p) { return [p.tail, esc(p.tail)]; }), plane().tail) +
      '<h3>What do you want to practice?</h3>' +
      big("if-screens", "Play with the Garmin screens", "G3X, G5, GPS, radios and autopilot. Everything is already on") +
      big("if-clr", "Copy a clearance", "Hear a CRAFT, taxi or approach clearance, write it down, see if you got it right") +
      big("if-plates", "Read the charts", "Approach plates and departures, explained piece by piece. Then a quiz") +
      big("if-fly", "Fly an approach", "From \u201cexpect the approach\u201d to the runway: load it, set it up, tick it off in the air") + validNote());
    each("[data-tail]", function (b) { b.onclick = function () { P.tail = b.dataset.tail; keep(); each("[data-tail]", function (q) { q.setAttribute("aria-pressed", String(q === b)); }); }; });
    $("if-screens").onclick = function () { leave(); screens(); }; $("if-clr").onclick = clearances; $("if-plates").onclick = plates; $("if-fly").onclick = drills;
  }

  /* ---------------- a chart you can move and zoom ---------------- */
  function Plate(box, key) {
    var p = I.PLATES[key], x = 0, y = 0, k = 1, fingers = {}, gap = 0, moved = false, here = null;
    box.className = "if-plate"; box.innerHTML = '<div class="if-sheet" style="width:' + p.w + 'px;height:' + p.h + 'px"><img src="plates/' + p.f + '.webp" alt="' + esc(p.n) + ' chart" draggable="false" width="' + p.w + '" height="' + p.h + '"><div class="if-marks"></div></div>' +
      '<div class="if-zoom"><button aria-label="Closer">+</button><button aria-label="Farther">\u2212</button><button aria-label="Whole chart">\u2922</button></div>';
    var sheet = box.firstChild, marks = sheet.lastChild;
    function W() { return box.clientWidth || 300; } function H() { return box.clientHeight || 300; }
    function whole() { return Math.min(W() / p.w, H() / p.h); }
    function put(smooth) {
      k = clamp(k, whole(), 3); var w = p.w * k, h = p.h * k; x = w <= W() ? (W() - w) / 2 : clamp(x, W() - w, 0); y = h <= H() ? (H() - h) / 2 : clamp(y, H() - h, 0);
      sheet.classList.toggle("glide", !!smooth); sheet.style.transform = "translate(" + x + "px," + y + "px) scale(" + k + ")"; marks.style.setProperty("--b", 3 / k + "px");
    }
    function zoom(f, px, py, smooth) { var was = k; k = clamp(k * f, whole(), 3); x = px - (px - x) * k / was; y = py - (py - y) * k / was; put(smooth); }
    // rs: the spots to light up. close: also go there
    function look(rs, close) {
      here = rs; marks.innerHTML = (rs || []).map(function (r) { return '<i style="left:' + r[0] + 'px;top:' + r[1] + 'px;width:' + r[2] + 'px;height:' + r[3] + 'px"' + (rs.length === 1 ? ' class="one"' : "") + '></i>'; }).join("");
      if (!rs || !rs.length || !close) { if (!rs || !rs.length) { k = whole(); } put(true); return; }
      var a = 1e9, b = 1e9, c = 0, d = 0; rs.forEach(function (r) { a = Math.min(a, r[0]); b = Math.min(b, r[1]); c = Math.max(c, r[0] + r[2]); d = Math.max(d, r[1] + r[3]); });
      k = clamp(Math.min(W() * 0.86 / (c - a), H() * 0.72 / (d - b)), whole(), 1.45); x = W() / 2 - (a + c) / 2 * k; y = H() / 2 - (b + d) / 2 * k; put(true);
    }
    function pt(e) { var r = box.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
    sheet.addEventListener("pointerdown", function (e) { fingers[e.pointerId] = pt(e); gap = 0; moved = false; try { sheet.setPointerCapture(e.pointerId); } catch (q) { /* fine */ } });
    sheet.addEventListener("pointermove", function (e) {
      var was = fingers[e.pointerId], now, ids = Object.keys(fingers); if (!was) return; now = pt(e);
      if (ids.length === 1) { x += now.x - was.x; y += now.y - was.y; moved = true; fingers[e.pointerId] = now; put(); }
      else { fingers[e.pointerId] = now; var a = fingers[ids[0]], b = fingers[ids[1]], g = Math.hypot(a.x - b.x, a.y - b.y); if (gap) zoom(g / gap, (a.x + b.x) / 2, (a.y + b.y) / 2); gap = g; }
    });
    function up(e) { delete fingers[e.pointerId]; gap = 0; } sheet.addEventListener("pointerup", up); sheet.addEventListener("pointercancel", up);
    sheet.addEventListener("dblclick", function (e) { var q = pt(e); zoom(k > whole() * 1.6 ? 0.01 : 2.4, q.x, q.y, true); });
    box.addEventListener("wheel", function (e) { e.preventDefault(); var q = pt(e); zoom(Math.exp(clamp(-e.deltaY, -120, 120) * 0.0022), q.x, q.y); }, { passive: false });
    var z = box.lastChild.children; z[0].onclick = function () { zoom(1.5, W() / 2, H() / 2, true); }; z[1].onclick = function () { zoom(1 / 1.5, W() / 2, H() / 2, true); }; z[2].onclick = function () { k = whole(); put(true); };
    function sized() { if (!box.isConnected) { window.removeEventListener("resize", sized); return; } if (here && here.length) look(here, true); else { k = whole(); put(); } }
    window.addEventListener("resize", sized); k = whole(); put();
    return { look: look, sized: sized };
  }
  // The chart over everything else (from a clearance, or in the air)
  function chartOver(key, rs, done) {
    var e = document.createElement("div"); e.className = "if-over"; e.setAttribute("role", "dialog"); e.setAttribute("aria-label", I.PLATES[key].n);
    e.innerHTML = '<div class="if-overtop"><b>' + esc(I.PLATES[key].n) + '</b><button class="icon-btn">\u2715 Close</button></div><div></div>'; document.body.appendChild(e);
    var pl = Plate(e.lastChild, key); if (rs) pl.look(rs, false); function shut() { document.removeEventListener("keydown", onkey, true); e.remove(); if (done) done(); }
    function onkey(ev) { if (ev.key === "Escape") { ev.stopPropagation(); shut(); } } document.addEventListener("keydown", onkey, true);
    e.querySelector(".icon-btn").onclick = shut; e.querySelector(".icon-btn").focus(); return shut;
  }

  /* ---------------- 2. clearances ---------------- */
  var KINDS = [["mix", "Mix"], ["craft", "CRAFT"], ["taxi", "Taxi"], ["apr", "Approach"]], tally = { ok: 0, all: 0, n: 0 }, lately = [];
  function up(t) { return " " + String(t).toUpperCase().replace(/[.,;:\u2192>\-\/]+/g, function (m) { return /^[.\/]$/.test(m) ? m : " "; }).replace(/\s+/g, " ").trim() + " "; }
  function digits(t) { return String(t).replace(/\D/g, ""); }
  // Hundreds or thousands of feet, as pilots jot them: 30, 3, 3000 and 3,000 are the same
  function feet(t) { return (String(t).replace(/(\d),(\d{3})/g, "$1$2").match(/\d+(\.\d+)?/g) || []).map(function (n) { var v = +n; return v >= 1000 ? v : v < 20 && v !== 10 ? v * 1000 : v * 100; }); }
  function apart(a, b) { var d = [], i, j, t, w; for (i = 0; i <= a.length; i++) d[i] = [i]; for (j = 0; j <= b.length; j++) d[0][j] = j; for (i = 1; i <= a.length; i++) for (j = 1; j <= b.length; j++) { t = a[i - 1] === b[j - 1] ? 0 : 1; w = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + t); d[i][j] = w; } return d[a.length][b.length]; }
  // A fix you only heard: nobody can know how it's spelled, so close is right
  function heard(typed, fix) { var t = typed.replace(/[^A-Z]/g, ""), snd = (I.say("[" + fix + "]") || "").toUpperCase().replace(/[^A-Z]/g, ""); function near(f) { return t.length > 2 && (apart(t, f) <= (f.length > 4 ? 2 : 1) || t.slice(0, 3) === f.slice(0, 3)); } return near(fix) || !!snd && near(snd); }
  // What you wrote in one box against what was said: { ok, note }
  function grade(f, typed) {
    var t = up(typed), e = t.trim() === "", v, d, q, L;
    if (f.t === "short") { q = t.replace(/\b(RWY|RW|RUNWAY|HS|HOLD|SHORT|OF)\b/g, " ").replace(/BRAVO/g, "B").replace(/ALPHA/g, "A").replace(/\bHS(?=\w)/g, "").replace(/\s/g, ""); v = /^(|NONE|NO|NOTHING|N\/A|NA|X|0)$/.test(q); return f.v ? { ok: q === f.v, note: v ? "They did say one. It always has to be read back." : "" } : { ok: v, note: "Nothing was said about holding short this time." }; }
    if (e) return { ok: false, note: "Left empty." };
    if (f.t === "place") { v = f.ok.some(function (o) { return t.indexOf(o) >= 0; }) || !!f.snd && heard(t.replace(/ /g, ""), f.snd); return { ok: v }; }
    // (a clearance that stops short: "Tyler" alone could be the airport or the VOR)
    if (f.t === "limit") { v = f.ok.some(function (o) { return t.indexOf(o) >= 0; }); q = /VOR|V OR/.test(t) || t.indexOf(" " + f.ok[0] + " ") >= 0; d = /AIRPORT|\bAPT?\b|\bARPT\b/.test(t); return { ok: v && q && !d, part: v, note: v && (!q || d) ? "The VOR, not the airport. Write which one: they can share a name." : "" }; }
    if (f.t === "words") { q = f.all.filter(function (g) { return !g[1].some(function (o) { return t.indexOf(o) >= 0 || /\d/.test(o) && t.replace(/ /g, "").indexOf(o) >= 0; }); }); return { ok: !q.length, part: q.length < f.all.length, note: q.length ? "Missing: " + q.map(function (g) { return g[0]; }).join(", ") + "." : "" }; }
    if (f.t === "alt") { q = " " + String(typed).toUpperCase() + " "; L = feet(f.v.length > 1 ? q.replace(/\b(IN )?10 ?(MIN(UTES)?|M)?\b(?![,.]?\d)/g, " ") : q); v = L[0] === f.v[0] && (f.v.length < 2 ? L.length === 1 : L.length === 2 && L[1] === f.v[1]); return { ok: v, part: L[0] === f.v[0], note: !v && L[0] === f.v[0] && f.v.length > 1 ? "The first one is right. What could you expect later?" : "" }; }
    if (f.t === "freq") { q = digits(t).replace(/0+$/, ""); d = digits(f.v).replace(/0+$/, ""); return { ok: q === d || "1" + q === d }; }
    if (f.t === "code") { q = digits(t).slice(0, 4); return { ok: q === f.v, note: /[89]/.test(q) && f.n === "Transponder" ? "A squawk code only has the digits 0 to 7." : "" }; }
    if (f.t === "hdg") {
      q = digits(t); v = q.length > 0 && (q === f.v || q.length < 3 && (q + "0" === f.v || "0" + q === f.v || "0" + q + "0" === f.v)); d = /\bL|LEFT/.test(t) ? "L" : /\bR|RIGHT/.test(t) ? "R" : ""; if (!d && /\d ?L\b/.test(t)) d = "L"; if (!d && /\d ?R\b/.test(t)) d = "R";
      if (!v || !f.turn) return { ok: v }; return d === f.turn ? { ok: true } : { ok: false, part: true, note: d ? "The heading is right, the turn is the other way." : "The heading is right. Write which way to turn too: L or R." };
    }
    if (f.t === "route") { q = t.replace(/\b(VIA|TAXI|THEN|ON)\b/g, " ").replace(/ALPHA/g, "A").replace(/BRAVO/g, "B").replace(/CHARLIE/g, "C").replace(/[^A-Z0-9]/g, ""); return { ok: q === f.v, part: q !== f.v && (f.v.indexOf(q) === 0 || q.indexOf(f.v) === 0), note: q !== f.v && f.v.indexOf(q) === 0 ? "A good start, but there was more." : "" }; }
    if (f.t === "pos") { q = (t.match(/\d+/) || [""])[0]; v = heard(t.replace(/\d|\bMI\b|MILES?|\bNM\b|FROM/g, " ").replace(/ /g, ""), f.fix); return { ok: +q === f.mi && v, part: +q === f.mi || v, note: +q !== f.mi ? "Check the miles." : v ? "" : "The miles are right. Which fix?" }; }
    return { ok: false };
  }
  function pick(kind) {
    var L = I.CLEARANCES.filter(function (c) { return kind === "mix" || c.kind === kind; }), want; if (kind === "mix") { want = ["craft", "taxi", "apr"][Math.floor(Math.random() * 3)]; L = L.filter(function (c) { return c.kind === want; }); }
    if (L.some(function (c) { return c.rare; })) { want = !lately.slice(-8).some(function (i) { return /^s\d/.test(i); }) && Math.random() < 0.12; L = L.filter(function (c) { return !!c.rare === want; }); }      // (a clearance that stops short of where you filed: uncommon, as it is for real)
    var fresh = L.filter(function (c) { return lately.indexOf(c.id) < 0; }); if (!fresh.length) { lately = lately.slice(-1); fresh = L.filter(function (c) { return c.id !== lately[0]; }); }
    var c = fresh[Math.floor(Math.random() * fresh.length)]; lately.push(c.id); return c;
  }
  function words(t) { return esc(I.show(t)); }
  function callsign() { return "Pipistrel " + short(); }
  var WHO = { gnd: "McKinney Ground", app: "Lone Star Approach", twr: "McKinney Tower" }, TAG = { craft: "An IFR clearance, before departure", taxi: "A taxi clearance", apr: "An approach clearance, in the air" };
  function clearances() { clearance(pick(P.kind || "mix")); }
  function clearance(c) {
    var kind = P.kind || "mix", paper = !!P.paper, heardIt = 0, checked = false, me = I.tail(plane());
    page("Copy a clearance", home, chips("kind", KINDS, kind) + '<div class="card if-clr"><div class="if-tag">' + TAG[c.kind] + '</div>' +
      big("if-hear", "\u25B6  Hear it", "", "primary") + speedRow() + '<div class="if-seg" role="group" aria-label="How you write it down"><button data-p="0"' + (paper ? "" : ' class="on"') + '>Type it here</button><button data-p="1"' + (paper ? ' class="on"' : "") + '>Write it on paper</button></div>' +
      (paper ? '<p class="lead if-paper">Write it on your kneeboard as you would in the airplane' + (c.kind === "craft" ? ": C, R, A, F, T down the side." : ".") + ' Then check yourself.</p>' + (c.filed ? '<div class="if-hints"><button type="button" class="chip if-hint" data-h="filed">Hint: where did I file to?</button><button type="button" class="chip if-hint" data-h="route">Hint: which departure did I file?</button></div>' : "") : '<div class="if-boxes' + (c.kind === "craft" ? " craft" : "") + '">' + c.f.map(function (f, i) { return '<label><b>' + (c.kind === "craft" ? f.k : "") + '</b><span>' + esc(f.n) + '</span><input id="if-f' + i + '" autocomplete="off" autocorrect="off" autocapitalize="characters" spellcheck="false" placeholder="' + esc(f.ph) + '"' + (/^(alt|freq|code)$/.test(f.t) ? ' inputmode="' + (f.t === "code" ? "numeric" : "decimal") + '"' : "") + '></label>' + (i < 2 && c.filed ? '<div class="if-hints">' + (i ? '<button type="button" class="chip if-hint" data-h="route">Hint: which departure did I file?</button>' : '<button type="button" class="chip if-hint" data-h="filed">Hint: where did I file to?</button>') + '</div>' : ""); }).join("") + '</div>' +
        '<p class="if-help">Shorthand is fine: 30 is 3,000, GARL6 TYR, L210.</p>') + '</div><div id="if-out">' + big("if-check", paper ? "Show me what it was" : "Check it", "", "primary") + '</div><p class="if-tally" id="if-tally"></p>');
    // What you filed: for real you know that before they say a word. What they say is what counts
    each(".if-hint", function (b) { b.onclick = function (ev) {
      var r = b.dataset.h === "route", p = document.createElement("p"); ev.preventDefault(); p.className = "if-filed"; p.innerHTML = (r ? "You filed " : "You filed to ") + "<b>" + esc(c[b.dataset.h]) + "</b>." + (r && c.chart ? ' <button type="button" class="if-link">See the chart</button>' : ""); b.replaceWith(p);
      if (r && c.chart) p.querySelector("button").onclick = function () { chartOver(c.chart); };
    }; });
    function score() { $("if-tally").textContent = tally.n ? "So far: " + tally.ok + " of " + tally.all + " right, in " + tally.n + (tally.n === 1 ? " clearance" : " clearances") : ""; }
    function hear() { heardIt++; $("if-hear").textContent = "\u21BB  Say again"; say(["cs-" + c.who + "-" + me, c.id], callsign() + ", " + I.show(c.text), "tower", null, true); }
    score(); speedOn(); $("if-hear").onclick = hear;
    each("[data-kind]", function (b) { b.onclick = function () { P.kind = b.dataset.kind; keep(); clearances(); }; });
    each("[data-p]", function (b) { b.onclick = function () { P.paper = b.dataset.p === "1"; keep(); hush(); clearance(c); }; });
    each(".if-boxes input", function (e, i, all) { e.onkeydown = function (ev) { if (ev.key !== "Enter") return; ev.preventDefault(); if (i < all.length - 1) all[i + 1].focus(); else if (!checked) check(); }; });
    if (Snd()) Snd().fetchClips(["ifr/cs-" + c.who + "-" + me + ".mp3", "ifr/" + c.id + ".mp3", "ifr/" + c.id + "-r.mp3"]);
    $("if-check").onclick = check;
    function after(list) {      // what it was, how it's read back, and on
      var right = list.filter(function (r) { return r.ok; }).length, all = right === list.length;
      $("if-out").innerHTML = '<div class="card if-was"><h3>' + (paper ? "What it was" : all ? "All right. Well copied." : right + " of " + list.length + " right") + '</h3>' +
        (paper ? '<p class="if-help">Tap each one you got.</p>' + c.f.map(function (f, i) { return '<button class="if-mark" data-m="' + i + '" aria-pressed="false"><i></i><span>' + esc(f.n) + '</span><b>' + esc(f.a) + '</b></button>'; }).join("") : "") +
        '<p class="if-said"><small>' + WHO[c.who] + ' said</small>' + esc(callsign()) + ", " + words(c.text) + '</p><p class="if-said you"><small>You read back</small>' + words(c.back).replace(/\.$/, "") + ", " + esc(short()) + '.</p>' +
        '<div class="if-row"><button class="chip" id="if-back2">\u25B6 Hear the read-back</button>' + (c.chart ? '<button class="chip" id="if-chart">See the chart</button>' : "") + '</div>' + (c.tip ? '<p class="if-tip">' + words(c.tip) + '</p>' : "") + '</div>' + big("if-next", "Next clearance", "", "primary") + big("if-same", "Same one again");
      $("if-back2").onclick = function () { say([c.id + "-r", "cs-pilot-" + me], I.show(c.back) + " " + short(), "pilot", null, true); }; if (c.chart) $("if-chart").onclick = function () { chartOver(c.chart); };
      $("if-next").onclick = function () { clearance(pick(kind)); setTimeout(function () { if ($("if-hear")) $("if-hear").click(); }, 250); }; $("if-same").onclick = function () { clearance(c); };
      each("[data-m]", function (b) { b.onclick = function () { var on = b.getAttribute("aria-pressed") !== "true"; b.setAttribute("aria-pressed", String(on)); tally.ok += on ? 1 : -1; score(); }; });
    }
    function check() {
      if (!paper && !heardIt && !c.f.some(function (f, i) { return $("if-f" + i).value.trim(); })) { hear(); return; }
      checked = true; hush(); var list = c.f.map(function (f, i) { return paper ? { ok: false } : grade(f, $("if-f" + i).value); });
      if (!paper) list.forEach(function (r, i) { var e = $("if-f" + i), n = document.createElement("em"); e.readOnly = true; e.parentNode.className = r.ok ? "ok" : r.part ? "part" : "no"; n.textContent = r.ok ? c.f[i].a : c.f[i].a + (r.note ? ".  " + r.note : ""); e.parentNode.appendChild(n); });
      tally.n++; tally.all += list.length; tally.ok += list.filter(function (r) { return r.ok; }).length; after(list); score();
      if (!paper) { var w = app.querySelector(".if-boxes"); w.scrollIntoView({ block: "start", behavior: "smooth" }); } else $("if-out").scrollIntoView({ block: "start", behavior: "smooth" });
    }
  }

  /* ---------------- 3. the charts ---------------- */
  var GROUPS = [["Approaches", ["IL18", "R18", "R36", "VDA"]], ["Departures", ["GARL6", "JPOOL8", "KING5", "TEX5"]], ["On the ground", ["AD"]]];
  function plates() {
    page("Read the charts", home, '<h1>Read the charts</h1><p class="lead">Never read a plate before? Start with the ILS. It goes through every part of the page.</p>' + big("if-quiz", "Quiz me", "8 questions. You find the answer on the chart", "primary") +
      GROUPS.map(function (g) { return '<h3>' + g[0] + '</h3>' + g[1].map(function (k) { var n = (I.TOURS[k] || []).length; return '<button class="big-btn" data-c="' + k + '">' + esc(I.PLATES[k].n) + '<span class="sub">' + (n ? "Guided, " + n + " stops" : k === "AD" ? "The taxiways in the taxi clearances" : "To look at: its clearances are in the CRAFT practice") + '</span></button>'; }).join(""); }).join("") + validNote());
    $("if-quiz").onclick = function () { quiz(""); }; each("[data-c]", function (b) { b.onclick = function () { tour(b.dataset.c, 0); }; });
  }
  function two(title, back, key) { page(title, back, '<div class="if-two"><div id="if-plate"></div><div id="if-side"></div></div>', true); return Plate($("if-plate"), key); }
  function asked(k) { return I.QUIZ.filter(function (q) { return !k || q.c === k; }); }
  function tour(key, at) {
    var T = I.TOURS[key] || [], pl = two(I.PLATES[key].n, plates, key), n = at;
    function stop() {
      var s = T[n], side = $("if-side"); hush();
      if (!T.length) { side.innerHTML = '<div class="card"><h2>' + esc(I.PLATES[key].n) + '</h2><p>Drag to move it. Zoom with the wheel or two fingers.</p></div>' + (asked(key).length ? big("if-q", "Quiz me on this chart") : "") + big("if-all", "Other charts"); more(); return; }
      if (!s) { pl.look(null); side.innerHTML = '<div class="card"><h2>That\u2019s the whole chart.</h2><p>Now see what stuck. Or look around on your own: drag it, and zoom with the wheel or two fingers.</p></div>' + big("if-q", "Quiz me on this chart", asked(key).length + " questions", "primary") + big("if-re", "Once more from the start") + big("if-all", "Other charts"); more(); return; }
      pl.look(s[1], true); side.innerHTML = '<div class="progress"><div style="width:' + 100 * (n + 1) / T.length + '%"></div></div><div class="card if-stop"><small>' + (n + 1) + " of " + T.length + '</small><h2>' + esc(s[0]) + '</h2><p>' + esc(s[2]) + '</p></div>' +
        '<div class="if-nav"><button class="icon-btn" id="if-prev"' + (n ? "" : " disabled") + '>\u2039 Back</button><button class="chip" id="if-voice" aria-pressed="' + !!P.voice + '">' + (P.voice ? "\ud83d\udd0a Voice on" : "\ud83d\udd07 Read it to me") + '</button><button class="icon-btn if-go" id="if-fwd">Next \u203a</button></div>' + (P.voice ? speedRow() : "");
      $("if-prev").onclick = function () { n--; stop(); }; $("if-fwd").onclick = function () { n++; stop(); }; $("if-voice").onclick = function () { P.voice = !P.voice; keep(); stop(); }; speedOn(); if (P.voice) read();
    }
    function read() { say(["tour-" + key.toLowerCase() + "-" + (n + 1)], T[n][2], "teacher", null, true); if (Snd() && T[n + 1]) Snd().fetchClips(["ifr/tour-" + key.toLowerCase() + "-" + (n + 2) + ".mp3"]); }
    function more() { if ($("if-q")) $("if-q").onclick = function () { quiz(key); }; if ($("if-re")) $("if-re").onclick = function () { n = 0; stop(); }; if ($("if-all")) $("if-all").onclick = plates; }
    function keys(e) { if (e.key === "ArrowRight" && $("if-fwd")) $("if-fwd").click(); else if (e.key === "ArrowLeft" && $("if-prev") && n) $("if-prev").click(); } document.addEventListener("keydown", keys); stopPage = function () { document.removeEventListener("keydown", keys); };
    stop();
  }
  function quiz(key) {
    var L = shuffle(asked(key)).slice(0, 8), n = 0, good = 0, missed = []; if (!key) L.sort(function (a, b) { return a.c < b.c ? -1 : a.c > b.c ? 1 : 0; });
    function ask() {
      var q = L[n], pl, O, side, looked = false; if (!q) return end();
      pl = two((key ? "" : "Quiz: ") + I.PLATES[q.c].n, key ? function () { tour(key, 0); } : plates, q.c); O = shuffle(q.o.map(function (t, i) { return [t, !i]; })); side = $("if-side");
      side.innerHTML = '<div class="progress"><div style="width:' + 100 * n / L.length + '%"></div></div><div class="card if-stop"><small>Question ' + (n + 1) + " of " + L.length + '</small><h2>' + esc(q.q) + '</h2></div>' + O.map(function (o, i) { return '<button class="big-btn if-ans" data-o="' + i + '">' + esc(o[0]) + '</button>'; }).join("") + '<button class="chip" id="if-where">Where do I look?</button><div id="if-why"></div>';
      $("if-where").onclick = function () { looked = true; pl.look([q.r], true); this.hidden = true; };
      each("[data-o]", function (b) { b.onclick = function () {
        var ok = O[+b.dataset.o][1]; each("[data-o]", function (e) { e.disabled = true; if (O[+e.dataset.o][1]) e.classList.add("right"); }); if (!ok) { b.classList.add("wrong"); missed.push(q); } else if (!looked) good++; else missed.push(q);
        pl.look([q.r], true); $("if-where").hidden = true; $("if-why").innerHTML = '<div class="card"><b>' + (ok ? "Right." : "Not this one.") + '</b> ' + esc(q.w) + '</div>' + big("if-nx", n < L.length - 1 ? "Next question" : "See how you did", "", "primary"); $("if-nx").onclick = function () { n++; ask(); }; $("if-nx").scrollIntoView({ block: "nearest", behavior: "smooth" });
      }; });
    }
    function end() {
      page("Quiz", plates, '<h1>' + good + " of " + L.length + '</h1><p class="lead">' + (good === L.length ? "All of them, without a hint." : "Right on your own. Here are the others:") + '</p>' + missed.map(function (q, i) { return '<div class="card"><b>' + esc(q.q) + '</b><br>' + esc(q.o[0]) + '. <span class="if-help">' + esc(q.w) + '</span><br><button class="chip" data-s="' + i + '">Show it on the chart</button></div>'; }).join("") + big("if-more", "More questions", "", "primary") + big("if-all", "Back to the charts"));
      $("if-more").onclick = function () { quiz(key); }; $("if-all").onclick = plates; each("[data-s]", function (b) { b.onclick = function () { var q = missed[+b.dataset.s]; chartOver(q.c, [q.r]); }; });
    }
    ask();
  }

  /* ---------------- the airplane in the air ---------------- */
  // Flat miles from McKinney, as the GPS has them: x east, y north, t a true direction. What's shown as a heading is 3.12 less (magnetic)
  var RAD = Math.PI / 180, VAR = 3.12, AX = 2.12, FT = 6076.12;
  function GPS() { return window.ChairFlyingGPS; } function AP() { return window.ChairFlyingAP; } function G3() { return window.ChairFlyingG3X; }
  // A runway's final approach course: where its threshold is, the way it goes, and how high the 3 degree path is there
  var FINAL = { "18": { x: 0.02, y: 0.58, c: 182.12, h: 629 }, "36": { x: -0.02, y: -0.58, c: 2.12, h: 639 } };
  function finalAt(F, r) { var f = FINAL[r], u = f.c * RAD, dx = F.x - f.x, dy = F.y - f.y; return { d: -(dx * Math.sin(u) + dy * Math.cos(u)), xtk: -(dx * Math.cos(u) - dy * Math.sin(u)), c: f.c, alt: f.h + Math.max(0, -(dx * Math.sin(u) + dy * Math.cos(u))) * 318.4 }; }      // d: miles to go, xtk: how far the course is to your right
  function Flight(A, o) {
    var F = A.fly = { ias: o.ias || 90, tas: 90, pitch: 2, bank: 0, vs: 0, x: o.x, y: o.y, trk: o.hdg + VAR, sim: 0, rwy: o.rwy || "18", hand: { lat: "hdg", hdg: o.hdg, ver: "alt", alt: o.alt, ias: o.ias || 90 } }, baseOat = A.oat;
    function shown() { return A.elev - 9 + (A.baro - A.qnh) * 10; }
    F.alt = shown; F.hdg = function () { return mod(Math.round(F.trk - VAR) - 1, 360) + 1; }; F.fin = function () { return finalAt(F, F.rwy); };
    function place() { var x = F.x * 6087.3 / FT, y = F.y * 6065.2 / FT, s = Math.sin(AX * RAD), c = Math.cos(AX * RAD); A.pos.x = (x * s + y * c) * FT; A.pos.y = (x * c - y * s) * FT; A.pos.hdg = mod(F.trk - AX, 360); }
    // The way the GPS wants you to go (true): along the leg, or round its hold
    F.track = function () {
      var G = GPS(), n = G && G.nav(A), s = G && G.state(A), h, r, L, i, b = 0, d = 1e9, e, want; if (!n) return F.trk;
      if (s.ho) {
        h = s.ho.h; r = G._t.racetrack(A, h, s.ho.done ? null : F.hoTrk === undefined ? F.hoTrk = F.trk : F.hoTrk); L = s.ho.done || !r.way ? r.round : r.way;
        L = fine(L); if (F.hoL !== (s.ho.done ? 1 : 0)) { F.hoL = s.ho.done ? 1 : 0; F.hoI = 0; }
        for (i = F.hoI; i < Math.min(L.length, F.hoI + 14); i++) { e = Math.hypot(L[i][0] - F.x, L[i][1] - F.y); if (e < d) { d = e; b = i; } } F.hoI = b; if (b >= L.length - 3) F.hoI = 0;
        e = L[Math.min(L.length - 1, b + 3)]; if (b >= L.length - 4) return mod(h.crs + aim(h.w, h.crs), 360); return mod(Math.atan2(e[0] - F.x, e[1] - F.y) / RAD, 360);
      }
      F.hoTrk = undefined; F.hoL = -1; want = n.here === undefined || n.here === null ? n.crs : n.here; return want + clamp(n.xtk * 60, -45, 45);
    };
    function aim(w, c) { var u = c * RAD, q = -((F.x - w.x) * Math.cos(u) - (F.y - w.y) * Math.sin(u)); return clamp(q * 60, -45, 45); }
    function fine(L) { var o = [L[0]], i, j, a, b, m; for (i = 1; i < L.length; i++) { a = L[i - 1]; b = L[i]; m = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.1)); for (j = 1; j <= m; j++) o.push([a[0] + (b[0] - a[0]) * j / m, a[1] + (b[1] - a[1]) * j / m]); } return o; }
    function byHand() {
      var H = F.hand, b, v, f, n, g; if (H.lat === "gps" && GPS() && GPS().nav(A)) b = off(F.track(), F.trk); else if (H.lat === "fin" || H.lat === "gps") { f = F.fin(); b = off(f.c + clamp(f.xtk * 90, -40, 40), F.trk); } else b = off(H.hdg + VAR, F.trk);
      if (H.ver === "path") { f = F.fin(); v = -A.gs * 5.307 + clamp((f.alt - A.elev) * 6, -400, 400); } else v = (H.alt - shown()) * 6; return { bank: clamp(b * 1.2, -20, 20), vs: clamp(v, -900, 700) };
    }
    function step(dt) {
      var ap = AP().state(A), c = ap.ap ? AP().command(A) : byHand(), w;
      F.bank += clamp(c.bank - F.bank, -8 * dt, 8 * dt); F.vs += (c.vs - F.vs) * (1 - Math.exp(-dt / 2)); w = ap.ap && ap.ver === "IAS" ? ap.ref : F.hand.ias; F.ias += (w - F.ias) * (1 - Math.exp(-dt / 7));
      F.tas = F.ias * (1 + 0.016 * A.elev / 1000); A.gs = F.tas; F.trk = mod(F.trk + 1091 * Math.tan(F.bank * RAD) / F.tas * dt, 360); F.pitch = 1 + F.vs / (F.ias * 1.768);
      var d = A.gs * dt / 3600; F.x += d * Math.sin(F.trk * RAD); F.y += d * Math.cos(F.trk * RAD); A.elev = Math.max(600, A.elev + F.vs * dt / 60); F.sim += dt; place(); if (GPS()) { GPS().kit.follow(A); } AP().tick(A);
    }
    F.go = function (dt) { var n = Math.max(1, Math.ceil(dt / 0.2)), i; for (i = 0; i < n; i++) step(dt / n); A.thr = F.vs > 150 ? 0.92 : F.vs < -150 ? 0.34 : 0.6; A.oat = Math.round(baseOat - 3.5 * (A.elev - 589) / 1000); };
    F.freeze = function () { F.held = true; };
    A.elev = o.alt + 9 - (A.baro - A.qnh) * 10; A.gs = F.tas = F.ias * (1 + 0.016 * A.elev / 1000); A.thr = 0.6; place(); return F;
  }
  function ground(A, was) { A.fly = null; A.pos.x = was.x; A.pos.y = was.y; A.pos.hdg = was.hdg; A.elev = was.elev; A.gs = 0; A.thr = 0.05; A.oat = was.oat; }

  /* ---------------- what you can be asked to do on the screens, and how it's checked ---------------- */
  function num(n) { return I.num(n); }
  function grp(A) { var s = GPS().state(A), w = s.fpl.filter(function (q) { return q.grp && q.grp.t === "A"; })[0]; return w ? w.grp : null; }
  function onway(A, code) { var g = grp(A); return !!g && g.e[0] === code; }
  // The GPS's next key on the way to somewhere, from whatever page it's on
  function gpsKey(A, to, code, tr) {
    var G = GPS(), s = G.state(A), pg = G.kit.top(s), i, L; if (s.pop) return s.pop.k !== "box" ? "gp-popno" : to === "mis" && s.pop.keys.length > 1 ? "gp-box~1" : "gp-box~0"; if (pg.p === "home") return "gp-icon~proc";
    if (pg.p === "proc") return to === "load" ? "gp-pset~A" : { vtf: "gp-pvtf", go: "gp-pago", mis: "gp-pmis" }[to];
    if (to === "load" && pg.p === "pset" && pg.k === "A") return !pg.apt ? "gp-papt" : !pg.e || pg.e[0] !== code ? "gp-plist" : (pg.tr || "") !== tr ? "gp-ptr" : "gp-pload";
    if (to === "load" && pg.p === "ppick" && pg.l) { L = pg.l; for (i = 0; i < L.length; i++) if (L[i].e ? L[i].e[0] === code : L[i].v === tr || L[i].w && L[i].w.id === tr) return "gp-ppick~" + i; }
    return "gx-home";
  }
  function boxed(A) { var n = 3, s = GPS().state(A); while (n-- && s.pop && s.pop.k === "box") window.ChairFlyingCockpit.press("gp-box~0"); }      // (its question: yes)
  function radio(A) { return window.ChairFlyingRadios.state(A).c; }
  var TASK = {
    hdg: function (h) { h = +h; return { knob: function (A) { return AP().state(A).lat !== "HDG" || Math.abs(off(A.bug, h)) <= 1; }, t: "Heading bug to " + ("00" + h).slice(-3), how: "Turn the HDG knob on the autopilot panel. With HDG lit, the airplane turns to the bug.", view: "gmc", hi: function (A) { return AP().state(A).lat === "HDG" || !AP().state(A).ap ? ["hdg-knob"] : ["ap-HDG"]; }, ok: function (A) { var s = AP().state(A); return Math.abs(off(A.bug, h)) <= 1 && (!s.ap || s.lat === "HDG"); }, go: function (A) { var s = AP().state(A); A.bug = h; if (s.ap && s.lat !== "HDG") AP().key(A, "HDG"); }, must: true }; },
    alt: function (a, why) { return { knob: function (A) { return A.altSel === a; }, t: "ALT SEL to " + num(a), how: why || "Turn the ALT SEL knob. This is only where it will stop: it doesn't go there yet.", view: "gmc", hi: ["alt-knob"], ok: function (A) { return A.altSel === a; }, go: function (A) { A.altSel = a; } }; },
    down: function (a) { return { t: "Start down", how: "Press VS, then roll the wheel toward DN to about -500. It levels off by itself at " + num(a) + ".", view: "gmc", hi: function (A) { return AP().state(A).ver === "VS" ? ["gmc-wheel"] : ["ap-VS"]; }, ok: function (A, F) { var s = AP().state(A); return !s.ap || Math.abs(F.alt() - a) < 130 || (s.ver === "VS" || s.ver === "PIT") && s.ref < 0 && F.alt() > a || s.ver === "IAS"; }, go: function (A) { var s = AP().state(A); if (!s.ap) return; if (s.ver !== "VS") AP().key(A, "VS"); s.ref = -500; }, must: true }; },
    atis: function () { return { t: "Get the ATIS", how: "119.925 is waiting in COM 2. Press its swap key and listen. You keep hearing Approach on COM 1.", view: "gnc", hi: ["gnc-swap"], ok: function (A, F, C) { return !!C.heard; }, go: function (A, F, C) { C.heard = true; } }; },
    baro: function () { return { t: "Set the altimeter", how: "To the setting in the ATIS. Tap it on the G3X, next to the altitude. Or turn the G5's knob.", view: "g3x", hi: ["g3x-baro", "baro-knob"], ok: function (A) { return A.baro === A.qnh; }, go: function (A, F, C, api) { api.baro(A.qnh); } }; },
    load: function (code, name, tr) { return { t: "Load the " + name + " in the GPS", how: tr ? "PROC, Approach, pick it, then Transition: " + tr + ". Then Load Approach." : /^I/.test(code) ? "PROC, Approach, pick it, Transition: Vectors, Load Approach. It asks if you know it's only for monitoring: OK. You fly the needle of the NAV radio, and the GPS shows you where you are." : "PROC, Approach, pick it, Transition: Vectors. Then Load Approach. Loading doesn't change where you're going yet.", view: "gnx", hi: function (A) { return [gpsKey(A, "load", code, tr)]; }, ok: function (A) { var g = grp(A); return onway(A, code) && (g.tr || "") === tr; }, go: function (A) { var G = GPS(), pr = G.kit.MORE.procs, s = G.state(A), pg, e, act = window.ChairFlyingCockpit.press; act("gx-home"); act("gp-proc"); act("gp-pset~A"); pg = G.kit.top(s); pg.apt = pr.apt("KTKI"); e = pr.approaches(pg.apt).filter(function (q) { return q[0] === code; })[0]; pg.e = e; pg.tr = tr; act("gp-pload"); boxed(A); }, must: true }; },
    mins: function (n, what) { return { t: "Minimums: " + n, how: (what || "") + "On the G3X tap the compass, then Minimums, type " + n + " and Enter.", view: "g3x", hi: function (A) { var w = G3().state(A).w, t = w[w.length - 1]; return !t ? ["g3m-hsi"] : t.p === "pfd" ? ["g3m-mins"] : t.p === "num" ? ["g3m-enter"] : ["g3m-back"]; }, ok: function (A) { return G3().state(A).mins === n; }, go: function (A) { G3().state(A).mins = n; } }; },
    sby: function (k, f, n) { return { t: n + " ready: " + f + " in COM 1's standby", how: "You'll need it in a few minutes. Turn COM 1's big knob for 118, the small one for .825. Or tap the knob and type it.", view: "gtr", hi: ["gtr-tune"], ok: function (A) { return A.com1.sby === k || A.com1.act === k; }, go: function (A) { A.com1.sby = k; } }; },
    swap: function (k, n) { return { t: "COM 1 to " + n, how: "Press COM 1's swap key. Then call them.", view: "gtr", hi: function (A) { return A.com1.sby === k ? ["gtr-swap"] : ["gtr-tune"]; }, ok: function (A) { return A.com1.act === k; }, go: function (A) { A.com1.sby = A.com1.act; A.com1.act = k; }, must: true }; },
    plate: function (key, what) { return { t: "Brief the chart", how: what, chart: key, ok: function (A, F, C, api, D1) { return !!D1.looked; }, go: function () {} }; },
    vtf: function () { return { t: "Activate vectors to final", how: "GPS: PROC, Activate Vectors to Final. Now it draws the final course as one long line, and the needle shows how far you are from it.", view: "gnx", hi: function (A) { return [gpsKey(A, "vtf")]; }, ok: function (A) { return !!GPS().state(A).vtf; }, go: function (A) { var act = window.ChairFlyingCockpit.press; act("gx-home"); act("gp-proc"); act("gp-pvtf"); boxed(A); }, must: true }; },
    direct: function (fix) { return { t: "Activate the approach", how: "GPS: PROC, Activate Approach. It takes you straight to " + fix + ", where the approach begins.", view: "gnx", hi: function (A) { return [gpsKey(A, "go")]; }, ok: function (A) { var n = GPS().nav(A); return !!n && n.w.id === fix && onway(A, "R18"); }, go: function (A) { var act = window.ChairFlyingCockpit.press; act("gx-home"); act("gp-proc"); act("gp-pago"); boxed(A); }, must: true }; },
    apr: function () { return { t: "Press APR", how: "GPS and GP show in white on the G3X: armed. The autopilot turns onto the final course by itself, then follows the glidepath down.", view: "gmc", hi: ["ap-APR"], ok: function (A) { var s = AP().state(A); return s.va === "GP" || s.ver === "GP"; }, go: function (A) { var s = AP().state(A); if (!s.ap) AP().key(A, "AP"); if (s.va !== "GP" && s.ver !== "GP") AP().key(A, "APR"); }, must: true }; },
    nav1: function () { return { t: "NAV to 109.35", how: "On the COM 2 radio press C/N: now the knob tunes the NAV side. Turn to 109.35 and press swap. The letters should be IEFE.", view: "gnc", hi: function (A) { return A.nav2.sby === 109350 ? ["gnc-swap"] : A.gncMode === "NAV" ? ["gnc-tune"] : ["gnc-cn", "gnc-tune"]; }, ok: function (A) { return A.nav2.act === 109350; }, go: function (A) { A.nav2.sby = A.nav2.act; A.nav2.act = 109350; }, must: true }; },
    needle: function () { return { t: "Show the localizer's needle", how: "Press OBS on the same radio. The needle comes alive when you get close to the course.", view: "gnc", hi: ["gnc-obs"], ok: function (A) { return radio(A).pg === "obs"; }, go: function (A) { radio(A).pg = "obs"; } }; },
    apOff: function () { return { t: "Autopilot off", how: "In this app the autopilot only follows the GPS, not the localizer. So press AP: your instructor flies the needle, and you watch it.", view: "gmc", hi: ["ap-AP"], ok: function (A) { return !AP().state(A).ap; }, go: function (A) { if (AP().state(A).ap) AP().key(A, "AP"); }, must: true }; },
    missed: function () { return { t: "Activate the missed approach", how: "GPS: PROC, Activate Missed Approach. Until you do, it stays suspended at the runway and doesn't show you the way.", view: "gnx", hi: function (A) { return [gpsKey(A, "mis")]; }, ok: function (A) { return !!GPS().state(A).ma; }, go: function (A) { var act = window.ChairFlyingCockpit.press; act("gx-home"); act("gp-proc"); act("gp-pmis"); boxed(A); }, must: true }; },
    apUp: function () { return { t: "Autopilot back on: NAV, and climb", how: "Press AP, then NAV, then IAS to climb at a steady speed.", view: "gmc", hi: function (A) { var s = AP().state(A); return !s.ap ? ["ap-AP"] : s.lat !== "GPS" && s.la !== "GPS" ? ["ap-NAV"] : ["ap-IAS"]; }, ok: function (A, F) { var s = AP().state(A); return s.ap && (s.lat === "GPS" || s.la === "GPS") && (s.ver === "IAS" || s.ver === "VS" && s.ref > 0 || s.ver === "ALT" && Math.abs(F.alt() - A.altSel) < 150 || s.ver === "PIT" && s.ref > 2); }, go: function (A) { var s = AP().state(A); if (!s.ap) AP().key(A, "AP"); if (s.lat !== "GPS" && s.la !== "GPS") AP().key(A, "NAV"); if (s.ver !== "IAS") AP().key(A, "IAS"); }, must: true }; }
  };

  /* ---------------- 1. only the screens ---------------- */
  var TRY = [["Heading bug to 270", "HDG knob, autopilot panel", "gmc", ["hdg-knob"], function (A) { return A.bug === 270; }], ["ALT SEL to 3,000", "ALT SEL knob", "gmc", ["alt-knob"], function (A) { return A.altSel === 3000; }], ["Flight director on", "FD key. Yellow bars show on the G3X", "gmc", ["ap-FD"], function (A) { return AP().state(A).fd; }],
    ["Get the ATIS", "119.925, on either radio", "gnc", ["gnc-tune", "gnc-swap"], function (A, C) { return !!C.heard; }], ["Load an approach", "PROC, Approach", "gnx", ["gx-home"], function (A) { return !!grp(A); }], ["Set the minimums to 776", "On the G3X: compass, then Minimums", "g3x", ["g3m-hsi"], function (A) { return G3().state(A).mins === 776; }],
    ["Squawk 4621", "On the GPS: the XPDR key", "gnx", ["gx-xpdr"], function (A) { return String(A.xpdr && A.xpdr.code || A.xpdr) === "4621"; }], ["Open the G3X\u2019s map", "MENU and the right half of the screen", "g3x", ["g3x-split"], function (A) { return !!A.split; }]];
  function screens() {
    var api, C, F = null, was, spd = 1, t = 0, done = {}, last = 0;
    function A() { return api.A; }
    function pick3(n, list, now) { return '<div class="if-seg" role="group">' + list.map(function (q) { return '<button data-' + n + '="' + q[0] + '"' + (String(now) === String(q[0]) ? ' class="on"' : "") + '>' + q[1] + '</button>'; }).join("") + '</div>'; }
    var B = {
      title: "Garmin screens", html: function () {
        var h = F && F.hand, on = F && AP().state(A()).ap; return '<h2>Garmin screens</h2><p class="ck-why">Everything is on and works. Tap a screen to come closer, tap again to use it. Turn a knob by dragging round it, or with the mouse wheel over it.</p>' + pick3("air", [["0", "On the ramp"], ["1", "In the air"]], F ? 1 : 0) +
          (F ? '<div class="ck-live" id="if-live"></div>' + (on ? '<p class="ck-why">The autopilot flies what you set on its panel.</p>' : '<p class="ck-why">Your instructor flies what you ask for here. Press AP to let the autopilot do it.</p>' + [["hdg", "Heading", ("00" + h.hdg).slice(-3)], ["alt", "Altitude", num(h.alt)], ["ias", "Speed", h.ias + " kt"]].map(function (q) { return '<div class="if-step"><span>' + q[1] + '</span><button data-s="' + q[0] + '" data-d="-1" aria-label="' + q[1] + ' less">\u2212</button><b>' + q[2] + '</b><button data-s="' + q[0] + '" data-d="1" aria-label="' + q[1] + ' more">+</button></div>'; }).join("")) + speeds(spd) : "") +
          '<details class="if-try"' + (P.tryOpen ? " open" : "") + '><summary>Things to try (' + Object.keys(done).length + " of " + TRY.length + ' done)</summary>' + TRY.map(function (q, i) { return '<button class="if-task' + (done[i] ? " ok" : "") + '" data-t="' + i + '"><i></i><span>' + q[0] + '<small>' + q[1] + '</small></span></button>'; }).join("") + '</details>' + '<div class="ck-row"><button data-plate="1">Charts</button></div>';
      },
      open: function (a, c) { api = a; C = c; was = { x: A().pos.x, y: A().pos.y, hdg: A().pos.hdg, elev: A().elev, oat: A().oat }; api.panel(); },
      shown: function (e) { var d = e.querySelector("details"); if (d) d.ontoggle = function () { P.tryOpen = d.open; keep(); }; live(); },
      click: function (ev) {
        var b = ev.target.closest("button"), h; if (!b) return;
        if (b.dataset.air) { if (b.dataset.air === "1" && !F) F = Flight(A(), { x: 6, y: -6, hdg: 330, alt: 3000 }); else if (b.dataset.air === "0" && F) { if (AP().state(A()).ap) AP().key(A(), "AP"); ground(A(), was); F = null; } api.panel(); }
        else if (b.dataset.k) { spd = +b.dataset.k; api.panel(); }
        else if (b.dataset.s) { h = F.hand; if (b.dataset.s === "hdg") h.hdg = mod(Math.round(h.hdg / 10) * 10 + 10 * b.dataset.d - 1, 360) + 1; else if (b.dataset.s === "alt") h.alt = clamp(h.alt + 500 * b.dataset.d, 1500, 9500); else h.ias = clamp(h.ias + 5 * b.dataset.d, 60, 105); api.panel(); }
        else if (b.dataset.t) { h = TRY[+b.dataset.t]; api.view(h[2]); api.mark(h[3]); }
        else if (b.dataset.plate) { B.shut = chartMenu(); }
      },
      tick: function (dt) {
        var ap; if (F && spd) { A().clock += dt * (spd - 1); F.go(dt * spd); } t += dt; if (t - last < 0.25) return; last = t; live(); ap = F && AP().state(A()).ap; var news = false; TRY.forEach(function (q, i) { if (!done[i] && q[4](A(), C)) { done[i] = true; news = true; if (C.hi && C.hi[0] === q[3][0]) api.mark([]); } });
        if (F && B.ap !== undefined && ap !== B.ap) { news = true; if (!ap) { F.hand.hdg = F.hdg(); F.hand.alt = Math.round(F.alt() / 100) * 100; } } B.ap = ap; if (news) api.panel();
      },
      gone: function () { if (B.shut) B.shut(); }
    };
    function live() { var e = $("if-live"); if (e && F) e.textContent = ("00" + F.hdg()).slice(-3) + "\u00b0  \u00b7  " + num(Math.round(F.alt() / 20) * 20) + " ft  \u00b7  " + Math.round(F.ias) + " kt"; }
    window.ChairFlyingCockpit.begin(plane(), "free", home, false, B);
  }
  function speeds(now) { return '<div class="if-seg if-time" role="group" aria-label="How fast time goes"><span>Time</span>' + [[0, "\u275A\u275A"], [1, "1\u00d7"], [2, "2\u00d7"], [4, "4\u00d7"], [8, "8\u00d7"]].map(function (q) { return '<button data-k="' + q[0] + '"' + (now === q[0] ? ' class="on"' : "") + (q[0] ? "" : ' aria-label="Pause"') + '>' + q[1] + '</button>'; }).join("") + '</div>'; }
  function chartMenu() {
    var e = document.createElement("div"); e.className = "if-over"; e.innerHTML = '<div class="if-overtop"><b>Charts</b><button class="icon-btn">\u2715 Close</button></div><div class="if-list">' + GROUPS.map(function (g) { return g[1].map(function (k) { return '<button class="big-btn" data-c="' + k + '">' + esc(I.PLATES[k].n) + '</button>'; }).join(""); }).join("") + '</div>'; document.body.appendChild(e);
    var shut = null; e.onclick = function (ev) { var b = ev.target.closest("button"); if (!b) return; if (b.dataset.c) { e.hidden = true; shut = chartOver(b.dataset.c, null, function () { e.remove(); }); } else e.remove(); }; return function () { e.remove(); if (shut) shut(); };
  }

  /* ---------------- 4. fly an approach ---------------- */
  // Each stage: when it begins (F: the airplane), what's said, what you do. hand: what the instructor flies when the autopilot is off
  function dist(F, w) { return Math.hypot(F.x - w[0], F.y - w[1]); }
  function lined(F) { var f = F.fin(); return Math.abs(f.xtk) < 0.3 && Math.abs(off(f.c, F.trk)) < 20 && f.d > 0; }
  function setup(code, name, tr, da, key, brief, more) { return { n: "Expect it: set it up now", txt: "\u201cExpect\u201d isn\u2019t a clearance, so you keep flying the heading and altitude you have. But now you know what\u2019s coming. Do all of this before it gets busy.", list: [TASK.atis(), TASK.baro(), TASK.plate(key, brief)].concat(more || [], [TASK.load(code, name, tr), TASK.mins(da, more ? "The ILS goes down to 776. " : "With LPV on the GPS. "), TASK.sby(118825, "118.825", "Tower")]), next: "Set up. Fly on and wait for Approach." }; }
  function vectors(o) {
    return [{ n: "Do what they say first", call: o.c + "-1", rb: "Heading " + o.h1 + ", " + num(o.alt) + ", expect the " + o.name, txt: "Fly first. Turn, then start down.", list: [TASK.hdg(o.h1), TASK.alt(o.alt), TASK.down(o.alt)], hand: { lat: "hdg", hdg: +o.h1, ver: "alt", alt: o.alt }, next: "" },
      setup(o.code, o.name, "", o.da, o.key, o.brief, o.more),
      { n: "Base turn", when: o.base, call: o.c + "-2", rb: (o.turn === "L" ? "Left " : "Right ") + o.h2, txt: "They turn you toward the final course. Only the heading changes.", list: [TASK.hdg(o.h2)], hand: { lat: "hdg", hdg: +o.h2, ver: "alt", alt: o.alt }, next: "Next: the turn to join the final course, and the clearance." },
      { n: "Cleared for the approach", when: o.clr, call: o.c + "-3", rb: (o.turn === "L" ? "Left " : "Right ") + o.h3 + ", " + num(o.alt) + " until established, cleared " + o.name, txt: o.ils ? "PTAC: position, turn, altitude, cleared. Stay at " + num(o.alt) + " until the needle is in the middle. The GPS is only there to look at: the ILS comes from the NAV radio." : "PTAC: position, turn, altitude, cleared. Stay at " + num(o.alt) + " until you\u2019re on the final course. Then the glidepath takes you down.", list: [TASK.hdg(o.h3), TASK.vtf()].concat(o.ils ? [] : [TASK.apr()]), hand: { lat: "hdg", hdg: +o.h3, ver: "alt", alt: o.alt }, next: "Watch the needle come in from the side." }];
  }
  function finals(o) {
    return [].concat(o.ils ? [{ n: "The needle is coming in", when: function (F) { return Math.abs(F.fin().xtk) < 0.75; }, txt: "You\u2019re about to cross the localizer. Turn onto 179 when the needle moves to the middle.", list: [TASK.apOff()], hand: { lat: "fin", ver: "alt", alt: o.alt, ias: 80 }, next: "On the localizer. Next: the glide slope." }] : [],
      [{ n: "Established: over to Tower", when: function (F) { return lined(F); }, call: "x-tower", rb: "118.825", txt: "On the final course. Approach hands you over.", list: [TASK.swap(118825, "Tower, 118.825")], land: true, hand: { lat: "fin", ver: "path", ias: 80 }, next: "Next: the glidepath." },
        { n: "Going down", when: function (F) { return F.fin().d < o.faf && F.vs < -200; }, txt: o.check, list: [TASK.alt(o.miss, "The glidepath doesn\u2019t look at ALT SEL any more. So set it for the missed approach now: " + num(o.miss) + ".")], hand: { lat: "fin", ver: "path", ias: 75 }, next: "Down to " + o.da + ". Look for the runway." }]);
  }
  var NOILS = "Check five things: RNAV 18, final course 179, LPV down to 776, IKOTY at 2,300, and missed: climb to 3,000, direct ONEME.";
  var DRILLS = {
    r18: { n: "RNAV 18, with vectors", sub: "The most common one. Approach gives you headings to the final course", key: "R18", rwy: "18", da: 776, miss: 3000, code: "R18", at: { x: 7, y: 5.5, hdg: 330, alt: 4000 }, back: "x-back", hold: "ONEME",
      st: function () { var o = { c: "x-r18", code: "R18", name: "RNAV 18", key: "R18", da: 776, miss: 3000, alt: 3000, h1: "360", h2: "270", h3: "210", turn: "L", faf: 5.3, brief: NOILS, base: function (F) { return F.y > 12.2; }, clr: function (F) { return F.x < 2.35; }, check: "At IKOTY you should be at 2,300, and the GPS should say LPV. If it says LNAV, stop at 920 instead." }; return vectors(o).concat(finals(o)); } },
    r36: { n: "RNAV 36, with vectors", sub: "From the south", key: "R36", rwy: "36", da: 789, miss: 3000, code: "R36", at: { x: -7, y: -5, hdg: 210, alt: 4000 }, back: "x-back", hold: "VELCI",
      st: function () { var o = { c: "x-r36", code: "R36", name: "RNAV 36", key: "R36", da: 789, miss: 3000, alt: 3000, h1: "180", h2: "090", h3: "030", turn: "L", faf: 4.3, brief: "Check five things: RNAV 36, final course 359, LPV down to 789, ILEZY at 2,000, and missed: climb to 3,000, direct VELCI.", base: function (F) { return F.y < -11.2; }, clr: function (F) { return F.x > -2.5; }, check: "At ILEZY you should be at 2,000, and the GPS should say LPV. If it says LNAV, stop at 940 instead." }; return vectors(o).concat(finals(o)); } },
    i18: { n: "ILS 18, with vectors", sub: "The same idea, but the needles come from the NAV radio", key: "IL18", rwy: "18", da: 776, miss: 2400, code: "I18", at: { x: -6.5, y: 4, hdg: 30, alt: 3500 }, back: "x-backi", hold: "BRDJE",
      st: function () { var o = { ils: true, c: "x-i18", code: "I18", name: "ILS 18", key: "IL18", da: 776, miss: 2400, alt: 2400, h1: "360", h2: "090", h3: "150", turn: "R", faf: 5.2, brief: "Check five things: ILS 18, I-EFE on 109.35, final course 179, down to 776, and missed: 1,500, then left to 2,400 on heading 360, R-042 to BRDJE.", more: [TASK.nav1(), TASK.needle()], base: function (F) { return F.y > 10.4; }, clr: function (F) { return F.x > -2; }, check: "You meet the glide slope near JIPUK, at 2,100. If your altitude is far off there, something is wrong: go missed." }; return vectors(o).concat(finals(o)); } },
    k18: { n: "RNAV 18 from KARLA", sub: "No vectors: the GPS flies the whole way in, from the initial fix", key: "R18", rwy: "18", da: 776, miss: 3000, code: "R18", at: { x: 17, y: 19.5, hdg: 240, alt: 4000 }, back: "x-back", hold: "ONEME",
      st: function () { var o = { miss: 3000, da: 776, alt: 3000, faf: 5.3, check: "At IKOTY you should be at 2,300, and the GPS should say LPV. If it says LNAV, stop at 920 instead." }; return [{ n: "Do what they say first", call: "x-k18-1", rb: "3,000, expect RNAV 18, KARLA", txt: "Your heading stays as it is. Start down.", list: [TASK.alt(3000), TASK.down(3000)], hand: { lat: "hdg", hdg: 240, ver: "alt", alt: 3000 }, next: "" },
        setup("R18", "RNAV 18", "KARLA", 776, "R18", NOILS + " From KARLA it\u2019s 258 at 3,000 to VELCI."),
        { n: "Direct KARLA, cleared", when: function (F) { return F.y < 18.2; }, call: "x-k18-3", rb: "Direct KARLA, cross it at 3,000, cleared RNAV 18", txt: "This time you\u2019re cleared for all of it. The GPS takes you through KARLA and VELCI, and you stay at 3,000 until the glidepath.", list: [TASK.direct("KARLA"), TASK.apr()], hand: { lat: "gps", ver: "alt", alt: 3000 }, next: "KARLA, then left turn VELCI, then the final course." }].concat(finals(o)); } }
  };
  function drills() {
    var how = P.how || "guide", end = P.end || "land";
    page("Fly an approach", home, '<h1>Fly an approach</h1><p class="lead">You\u2019re in the air with the autopilot on. Approach talks to you. You set up the screens and tick things off.</p><h3>How?</h3>' + chips("how", [["guide", "Guided"], ["own", "On your own"]], how) + '<p class="if-help" id="if-hw"></p><h3>At the minimums</h3>' + chips("end", [["land", "You see the runway"], ["miss", "You go missed"], ["any", "Surprise me"]], end) +
      '<h3>Which one?</h3>' + Object.keys(DRILLS).map(function (k) { return '<button class="big-btn" data-d="' + k + '">' + DRILLS[k].n + '<span class="sub">' + DRILLS[k].sub + '</span></button>'; }).join("") + validNote());
    function hw() { $("if-hw").textContent = how === "guide" ? "The airplane waits while you do each step, and you can ask where things are." : "The airplane doesn\u2019t wait. What you forget, your instructor does, and you see it at the end."; }
    hw(); each("[data-how]", function (b) { b.onclick = function () { P.how = how = b.dataset.how; keep(); each("[data-how]", function (q) { q.setAttribute("aria-pressed", String(q === b)); }); hw(); }; }); each("[data-end]", function (b) { b.onclick = function () { P.end = end = b.dataset.end; keep(); each("[data-end]", function (q) { q.setAttribute("aria-pressed", String(q === b)); }); }; });
    each("[data-d]", function (b) { b.onclick = function () { leave(); drill(b.dataset.d, how === "own", end); }; });
  }
  function drill(key, own, end) {
    var d = DRILLS[key], L = d.st(), n = -1, st = null, api, C, F, spd = 2, t = 0, last = 0, D1 = { looked: false }, log = [], talking = false, over = "", shut = null, show = null, since = 0, nagged = false, goMiss = end === "miss" || end === "any" && Math.random() < 0.5, missed = false, me = I.tail(plane()), landed = false, sent = false;
    function A() { return api.A; }
    function call(id, after) {
      var c = I.CALLS[id], text = callsign() + ", " + I.show(c[1]), S = Snd(), gen = C; talking = true; C.busy = true; if (!st || st.call !== id) api.cap(WHO[c[0]], text, 60);      // (the words of a stage's own call stand in the panel)
      D1.call = id;
      function done() { if (api.on() !== gen) return; talking = false; C.busy = false; if (!st || st.call !== id) api.cap(WHO[c[0]], text, 4); since = t; if (after) after(); } if (!S || !S.sayPieces || !api.sound()) { setTimeout(done, 3500); return; }
      S.sayPieces(["ifr/cs-" + c[0] + "-" + me + ".mp3", "ifr/" + id + ".mp3"], text, "tower", done, rate() / 100);
    }
    function undone() { return st ? st.list.filter(function (q) { return !q.done; }) : []; }
    function begin(s) {      // the next stage. What was left undone in the one before, your instructor does
      if (st) undone().forEach(function (q) { fix(q); }); n++; st = s; st.list.forEach(function (q) { log.push(q); }); since = t; nagged = false; show = null; api.mark([]); if (s.hand) Object.keys(s.hand).forEach(function (k) { F.hand[k] = s.hand[k]; });
      if (s.call) call(s.call, s.after); api.panel();
    }
    function fix(q) { q.go(A(), F, C, api, D1); q.done = true; q.how2 = "no"; }
    function look() {      // has something been done?
      var news = false; if (!st) return; st.list.forEach(function (q) {
        var ok = q.how2 !== "no" && q.ok(A(), F, C, api, D1); if (q.knob && !q.knob(A()) && q.done && q.how2 !== "no") { q.done = false; q.at = 0; news = true; return; } if (q.done) return; if (!ok) { q.at = 0; return; } if (!q.at) q.at = t; if (q.knob && t - q.at < 0.8) return;      // (a knob: once it has come to rest there)
        q.done = true; q.how2 = q.how2 || "yes"; news = true; if (show === q) { show = null; api.mark([]); var u = undone()[0]; if (!own && C.view !== "all" && !(u && u.view === q.view)) api.view("all"); }
      });
      if (show) { var ids = typeof show.hi === "function" ? show.hi(A()) : show.hi; if (ids.join() !== D1.ids) { D1.ids = ids.join(); api.mark(ids); } } if (news) api.panel();
    }
    function frozen() { return !own && (talking || undone().length > 0) || !!over; }
    var MISS = [{ n: "Go missed", call: "x-missed", txt: "At " + d.da + " and no runway: you don\u2019t stay to look. Your instructor adds power and climbs straight ahead. You do the rest.", list: [TASK.missed(), TASK.alt(d.miss, "The altitude of the missed approach."), TASK.apUp(), TASK.swap(124300, "Approach, 124.3")], hand: { lat: "hdg", hdg: d.rwy === "18" ? 179 : 359, ver: "alt", alt: d.miss, ias: 76 }, next: "Climbing. Next: " + d.hold + " and its hold.", after: null },
      { n: "On the way to " + d.hold, when: function (F) { return F.miss > 15; }, call: d.back, rb: num(d.miss) + ", hold as published", txt: "The published hold is part of the missed approach. The GPS already has it.", list: [], next: "At " + d.hold + " it goes into the hold by itself." },
      { n: "In the hold", when: function () { return !!GPS().state(A()).ho; }, txt: "", list: [], next: "Time to think: try again, or go somewhere else? Tell Approach.", hold: true }];
    function finish() { api.mark([]); show = null; n = 99; st = { n: "Done", list: [], end: true }; hush(); api.panel(); }
    function atDA() {
      undone().forEach(fix); if (!goMiss) { landed = true; over = "land"; api.panel(); return; }
      missed = true; if (AP().state(A()).ap) AP().key(A(), "AP"); F.miss = 0; F.vs = 300; L = L.concat(MISS); begin(L[n + 1]);
    }
    function sayLand() { if (sent) return; sent = true; call(d.rwy === "18" ? "x-land18" : "x-land36"); }
    function lineOf() { var f = F.fin(), s = ("00" + F.hdg()).slice(-3) + "\u00b0  \u00b7  " + num(Math.round(F.alt() / 20) * 20) + " ft  \u00b7  " + Math.round(F.ias) + " kt"; return s + (n > 2 && !missed && f.d > 0 ? "  \u00b7  " + f.d.toFixed(1) + " NM to go" : ""); }
    function debrief() {
      var all = log, g = all.filter(function (q) { return q.how2 === "yes"; }).length; return '<h2>' + (landed ? "Runway in sight" : "In the hold at " + d.hold) + '</h2><p class="ck-why">' + (landed ? "You\u2019re at " + d.da + " with the runway ahead. Autopilot off, and land by eye." : "That\u2019s the whole missed approach.") + '</p><div class="ck-live">' + g + " of " + all.length + ' on your own</div>' + big("if-again", "Fly it again", "", "primary") + big("if-other", "Another approach") + all.map(function (q) { return '<div class="if-task ' + (q.how2 === "yes" ? "ok" : q.how2 === "help" ? "help" : "no") + '"><i></i><span>' + esc(q.t) + (q.how2 === "help" ? "<small>With a hint</small>" : q.how2 === "no" ? "<small>Your instructor did it. " + esc(q.how) + "</small>" : "") + '</span></div>'; }).join("");
    }
    var B = {
      rwy: d.rwy, title: d.n, html: function () {
        if (!st) return ""; if (st.end) return debrief(); if (over === "land") return '<h2>' + d.da + ': look up</h2><p class="ck-why">You see the runway lights, and you\u2019re in a good place to land. So you may go below ' + d.da + '.</p><p class="ck-why">Without them? Power, climb, missed approach. No waiting.</p>' + big("if-end", "Finish", "", "primary");
        var u = undone(), first = u[0], txt = st.txt; if (st.hold) { var h = GPS().state(A()).ho; txt = h ? "The entry here is " + (h.entry === "direct" ? "direct: over the fix, just turn into the hold." : h.entry + ". The GPS works it out from your heading.") : ""; }
        return '<div class="ck-sec"><span>' + (own ? "On your own" : "Guided") + '</span><span>' + (missed ? "Missed approach" : "Step " + Math.min(n + 1, L.length) + " of " + L.length) + '</span></div><h2>' + esc(st.n) + '</h2>' + (st.call ? '<div class="if-atc"><p>\u201c' + esc(I.show(I.CALLS[st.call][1])) + '\u201d</p>' + (st.rb ? '<p class="rb">You: ' + esc(st.rb) + ", " + short() + '.</p>' : "") + '<button id="if-rep">\u21BB Say again</button></div>' : "") + '<p class="ck-why">' + esc(u.length || !st.next ? txt : st.next) + '</p>' +
          st.list.map(function (q) { var at = q === first && !own || show === q; return '<div class="if-task ' + (q.done ? q.how2 === "yes" ? "ok" : q.how2 === "help" ? "ok" : "no" : at ? "now" : "") + '"><i></i><span>' + esc(q.t) + (at ? '<small>' + esc(q.how) + '</small>' : "") + (q.done ? "" : q.chart ? '<button data-open="1">Open the chart</button>' : at ? '<button data-where="' + st.list.indexOf(q) + '">Show me where</button>' : own ? '<button data-where="' + st.list.indexOf(q) + '">Help</button>' : "") + '</span></div>'; }).join("") +
          '<div class="ck-live" id="if-live"></div>' + (!own && u.length ? '<p class="if-help">The airplane waits for you.</p>' : speeds(spd)) + '<div class="ck-row"><button id="if-pl">Chart</button></div>';
      },
      open: function (a, c) {
        var s; api = a; C = c; var Z = A(); Z.com1.act = 124300; Z.com1.sby = 121875; Z.com2.act = 121500; Z.com2.sby = 119925; Z.both = true; Z.mic = 1; api.baro(Z.qnh + (Z.qnh > 3000 ? -8 : 8)); F = Flight(Z, { x: d.at.x, y: d.at.y, hdg: d.at.hdg, alt: d.at.alt, rwy: d.rwy }); Z.bug = d.at.hdg; Z.altSel = d.at.alt;
        s = GPS().state(Z); s.fpl = [GPS().kit.MORE.procs.apt("KTKI")]; GPS().kit.direct(Z, s.fpl[0]);      // (on your way to McKinney, direct)
        AP().key(Z, "AP"); AP().key(Z, "HDG"); AP().key(Z, "ALT"); s = AP().state(Z); s.ref = s.base = d.at.alt; s.va = ""; if (Snd()) Snd().fetchClips(L.filter(function (q) { return q.call; }).map(function (q) { return "ifr/" + q.call + ".mp3"; }).concat(["app", "twr"].map(function (w) { return "ifr/cs-" + w + "-" + me + ".mp3"; }))); setTimeout(function () { if (api.on() === C) begin(L[0]); }, 900);
      },
      shown: function (box) { var e = $("if-live"), q, r; if (e) e.textContent = lineOf(); if (!box || !(q = box.querySelector(".if-task.now")) || !box.querySelector(".if-task.ok, .if-task.no")) return; r = q.getBoundingClientRect(); var a = $("app").getBoundingClientRect(); if (r.bottom > a.bottom - 8) $("app").scrollTop += r.bottom - a.bottom + 14; },      // (on a phone: what's next stays in sight)
      click: function (ev) {
        var b = ev.target.closest("button"), q; if (!b) return;
        if (b.dataset.k) { spd = +b.dataset.k; api.panel(); } else if (b.dataset.where) { q = st.list[+b.dataset.where]; q.how2 = "help"; show = q; D1.ids = ""; api.view(q.view || "all"); look(); api.panel(); } else if (b.dataset.open || b.id === "if-pl") { over = "chart"; shut = chartOver(d.key, null, function () { over = ""; shut = null; D1.looked = true; look(); }); }
        else if (b.id === "if-rep") { if (!talking) call(st.call); } else if (b.id === "if-end") { over = ""; finish(); } else if (b.id === "if-again") { api.close(); drill(key, own, end); } else if (b.id === "if-other") { api.close(); drills(); }
      },
      tick: function (dt) {
        t += dt; if (st && !st.end && !frozen()) { var k = talking || own && undone().some(function (q) { return q.must; }) ? Math.min(1, spd) : spd; if (k) { A().clock += dt * (k - 1); F.go(dt * k); if (missed) F.miss += dt * k; } } if (t - last < 0.2) return; last = t; if (!st || st.end || over === "land") return; look(); B.shown();
        if (over || talking) return; var f = F.fin(), u = undone(), x = L[n + 1];
        if (!missed && n > 2 && F.alt() <= d.da + 12 && f.d < 2.5) return atDA();
        if (st.land && !u.length && !sent && A().com1.act === 118825) return sayLand();
        if (own && t - since > 25 && u.some(function (q) { return q.must; }) && !st.list.some(function (q) { return q.chart; })) { if (!nagged && u.some(function (q) { return /^Heading/.test(q.t); })) { nagged = true; call("x-again"); return; } if (t - since > (nagged ? 20 : 25)) { u.forEach(fix); api.toast("Your instructor did it for you this time."); api.panel(); return; } }
        if (!missed && n > 2 && AP().state(A()).ap && f.d > 0 && f.d < 12 && Math.abs(f.xtk) > 0.9 && passed(f) && !u.length) { AP().key(A(), "AP"); F.hand.lat = "fin"; F.hand.ver = f.d < d.faf ? "path" : "alt"; api.toast("It went through the final course. Your instructor is taking it back.", true); }
        if (!missed && st.list.length && F.alt() < 1900 && f.d > 6 && AP().state(A()).ver !== "GP") { if (AP().state(A()).ap) AP().key(A(), "AP"); F.hand.ver = "alt"; F.hand.alt = d.miss; api.toast("Too low for this far out. Your instructor climbs back up.", true); }
        if (st.hold) { if (F.holdT === undefined) F.holdT = F.sim; x = GPS().state(A()).ho; if (!x || x.done && F.sim - F.holdT > 150 || F.sim - F.holdT > 700) finish(); return; }
        if (x && (own || !u.length) && (x.when ? x.when(F) : own ? !u.length || t - since > 40 : true)) begin(x);
      },
      gone: function () { if (shut) shut(); }
    };
    function passed(f) { var s = d.at.x < 0 ? 1 : -1; return f.c > 90 ? f.xtk * s > 0 : f.xtk * s < 0; }      // (on the far side of the course from where you came)
    window.ChairFlyingCockpit.begin(plane(), "free", drills, false, B); B.peek = function () { return { F: F, st: st, n: n, log: log, over: over, talking: talking, api: api }; }; window.ChairFlyingIFR._b = B; 
  }

  window.ChairFlyingIFR = { open: function (back) { app = $("app"); goHome = back; home(); }, _t: { pick: pick, grade: grade, drill: drill, screens: screens, clearance: clearance, quiz: quiz, tour: tour, drills: DRILLS, home: home, plates: plates, tally: tally } };
})();
