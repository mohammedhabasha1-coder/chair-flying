/*
  CHAIR FLYING - Cockpit and Radios: the inside part of the preflight.
  You sit in the 3D cabin (scene.js) in front of a panel of real parts (panel3d.js): tap a switch and it
  moves, tap a radio and it tunes, drag to look around. The screens and the engine are avionics.js, the
  steps and the radio calls are cockpit-data.js.

  VIEWS says where your eyes go for each part. What you can tap comes from panel3d.js (hits), the screens
  (SCREENS[n].hits) and the levers (LEVERS); a tap is followed from your eye into the cabin to find it.
  Every step goes close to its part, lights it up in yellow and says its name (NAMES, or the step's own tag).
*/
(function () {
  "use strict";
  var AV = window.ChairFlyingAvionics, D = window.CHAIR_FLYING_COCKPIT, P3 = window.ChairFlyingPanel, GPS = window.ChairFlyingGPS, G3 = window.ChairFlyingG3X;
  if (!AV || !D || !P3) return;
  var noop = function () {};

  // Where your eyes go. A box on the panel (or on the console: c = 1) you lean in to, or a place to look from:
  // eye and the point looked at (feet from the airplane's middle: ahead, up, right), across = how wide a view.
  var R = P3.R, PILOT = [0.8, 1.0, -0.6];
  function grown(r, m) { return [r[0] - m, r[1] - m, r[2] + 2 * m, r[3] + 2 * m]; }
  var VIEWS = {
    // (g3xr: the G3X's right half, where its pages are. With its keys under it if there's room)
    all: { eye: [0.56, 1.12, -0.42], at: [2.75, -0.02, -0.08], across: 0.66, min: 0.46 },
    g3x: [145, 268, 992, 715], get g3xr() { return C && C.clr && C.clr.w > 0.8 * C.clr.h ? [698, 346, 358, 504] : [698, 346, 380, 616]; }, g5: [R.g5[0] - 12, R.g5[1] - 4, R.g5[2] + 24, R.g5[3] + 38], gmc: R.gmc, gnc: grown(R.gnc, 32), gnx: grown(R.gnx, 32), gtr: grown(R.gtr, 32), radios: [1203, 513, 580, 485],
    master: [786, 1219, 426, 350, 1], ign: [956, 1250, 280, 250, 1], switches: [786, 1219, 426, 981, 1], breakers: [790, 1774, 418, 330, 1],
    flight: [145, 172, 1387, 814], abrk: grown(R.abrk, 16), trim: [-70, 345, 180, 570], elt: grown(R.elt, 12),
    ahead: { eye: [0.95, 1.12, -0.7], at: [7, 0.05, -0.6], across: 0.62, min: 0.44 }, final: { eye: [1.5, 0.78, -0.66], at: [7, 0.35, -0.55], across: 0.62, min: 0.44 }, throttle: { eye: [0.98, -0.03, -0.24], at: [1.87, -0.93, 0.0], across: 0.4 }, choke: { eye: [1.24, -0.12, -0.36], at: [2.08, -0.93, -0.07], across: 0.36 },
    trimclose: { eye: [1.46, -0.46, -0.38], at: [1.61, -1.17, 0.0], across: 0.42 }, trimswitch: { eye: [0.55, 0.75, -0.2], at: [2.0, -0.42, -0.45], across: 0.85 },
    levers: { eye: [0.7, 0.42, -0.34], at: [1.8, -1.02, -0.06], across: 0.55 }, brakelever: { eye: [0.62, 0.1, -0.34], at: [1.25, -1.06, -0.02], across: 0.42 },
    pin: { eye: [1.33, 0.93, -0.19], at: [0.06, 1.42, 0.3], across: 0.34 }, doors: { eye: [0.7, 0.95, 0.1], at: [1.4, -0.1, -1.7], across: 0.65 }, stick: { eye: [0.7, 0.9, -0.55], at: [1.9, -0.6, -0.8], across: 0.55 }
  };
  // The levers: where you take hold of them, and how far round that you can tap
  var LEVERS = [["throttle", "thr"], ["choke", "choke"], ["flaplever", "flap"], ["brakelever", "brake"], ["valve", "valve"], ["trim-dn", "trim-dn"], ["trim-up", "trim-up"]];
  var FLAPS = ["0", "+1", "+2"];
  // What each part is called, on its light
  var NAMES = {
    bat: "BAT master switch", gen: "GEN master switch", key: "Ignition key", rockers: "Switches", breakers: "Circuit breakers", "lamp-gen": "GEN FAIL light", "r-nav": "NAV/AC LIGHT switch", "r-ldg": "LANDING LIGHT switch", "r-pump": "FUEL PUMP switch", b30: "BAT 30: {b30}", b25: "GEN 25: {b25}",
    heat: "CABIN HEAT knob", elt: "ELT remote switch", airbrake: "Airbrake knob", "trim-dn": "Forward: nose down", "trim-up": "Back: nose up", "trim-lights": "TRIM lights", g3x: "G3X", g5: "G5", gnx: "GPS", gtr: "COM 1", gnc: "COM 2",
    "g3x-accept": "Continue", "gnx-continue": "Continue", "g3x-split": "{split}", "ref-volts": "Volts and amps", "g3x-eis": "Engine gauges", "ref-rpm": "RPM", "ref-oilp": "Oil pressure", "ref-oilt": "Oil temperature", "ref-fuel": "Fuel gauge", "ref-att": "Level, heading and altitude",
    "g3x-baro": "Altimeter setting", "ref-alt": "Altitude", "ref-g5-alt": "Altitude", "ref-g5-baro": "Same setting on the G5", "g3x-hdg": "Heading bug", "g3x-back": "BACK key", "g3m-bar": "The pages", "mfd-eng": "Engine", "ref-hdg": "Heading", "ref-g5-hdg": "Heading", "ref-ias": "Airspeed", "g3x-trim": "Trim pointer",
    "gx-xpdr": "Transponder", "gtr-tune": "TUNE knob", "gtr-swap": "Arrows: standby to active", "ref-com1": "COM 1, active", throttle: "Throttle", choke: "Choke", "c-flaps": "Flap lever, at {flaps}", brakelever: "Brake lever", valve: "Fuel valve: {valve}", pin: "Parachute handle: the pin is out"
  };
  var CHIPS = [["all", "Cockpit"], ["out", "Outside"], ["g3x", "G3X"], ["g5", "G5"], ["gmc", "Autopilot"], ["gnc", "COM 2"], ["gnx", "GPS"], ["gtr", "COM 1"], ["master", "Master"], ["switches", "Switches"], ["levers", "Levers"], ["c-flaps", "Flaps"], ["c-adjust", "Pedals"]];

  // (only the screens: what's on that panel, and where its buttons go)
  var FLAT = { g3x: 1, g5: 1, gmc: 1, gnc: 1, gnx: 1, gtr: 1 }, FCHIPS = [["all", "All screens"]].concat(CHIPS.filter(function (c) { return FLAT[c[0]]; }));

  var C = null, cv = null, g = null, app = document.getElementById("app");
  var Snd = function () { return window.ChairFlyingSound || { unlock: noop, setEnabled: noop, flying: noop, engine: noop, hush: noop, sayPieces: noop, fetchClips: noop }; };
  var Scn = function () { return window.ChairFlyingScene; };
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function $(id) { return document.getElementById(id); }
  function buzz() { if (navigator.vibrate) navigator.vibrate(12); }

  /* ---------------- the words ---------------- */

  function fill(t) {
    var d = C.day, v = { callsign: C.plane.callsign, rwy: d.rwy, hold: d.hold, Info: d.Info, time: d.time, wind: d.wind, sky: d.sky, temp: d.temp, dew: d.dew, alt: d.alt, notams: d.notams, hdg: AV.hdg3(d.hdg) + "\u00b0",
      flaps: FLAPS[C.A.flaps], valve: C.A.valve ? "OPEN" : "CLOSED", b30: C.A.bat30 ? "in" : "OUT", b25: C.A.gen25 ? "in" : "OUT", split: C.A.split ? "Full" : "Split", altnum: (d.qnh / 100).toFixed(2), other: d.rwy === "36" ? "18" : "36" };
    var r = D.ROUTES[d.rwy]; v.route = r.route; v.first = r.first; v.then = r.then; v.oroute = D.ROUTES[v.other].route;
    return String(t).replace(/\{(\w+)\}/g, function (m, k) { return k in v ? v[k] : m; });
  }
  // The recording of a call: atis-36a.mp3, gnd-36a-388ea.mp3, gnd-r-36-388ea.mp3 ... with the day if the ATIS letter or the wind is in it, or else the runway (tools/make_cockpit_voices.py names them the same way)
  function clip(id) {
    var day = /\{(Info|wind)\}/.test(D.CALLS[id].text);
    return "cockpit/" + id + (id === "prop" ? "" : "-" + (day ? C.day.id : C.day.rwy) + (id === "atis" ? "" : "-" + C.plane.tail.replace(/^N/, "").toLowerCase())) + ".mp3";
  }

  /* ---------------- opening it: pick a runway and where to start ---------------- */

  var pickRwy = "random";
  function soundOn() { try { return !(JSON.parse(localStorage.getItem("chairFlyingPrefs")) || {}).noSound; } catch (e) { return true; } }

  // Each time the next day in the list (for your runway), so the ATIS isn't the same one twice in a row
  var lastDay = null;
  function nextDay() {
    var ids = Object.keys(D.DAYS), k;
    try { lastDay = localStorage.getItem("chairFlyingDay") || lastDay; } catch (e) { }
    k = ids.indexOf(lastDay); if (k < 0) k = Math.floor(Math.random() * ids.length);
    do { k = (k + 1) % ids.length; } while (pickRwy !== "random" && D.DAYS[ids[k]].rwy !== pickRwy);
    lastDay = ids[k];
    try { localStorage.setItem("chairFlyingDay", lastDay); } catch (e) { }
    return D.DAYS[lastDay];
  }

  // join: carry on from the walk-around (you're already in the cabin, with the 3D view up)
  // bench: only the screens and radios, from straight ahead, already on (ifr.js: Garmin and IFR practice). It brings its own panel of words and buttons, and flies the airplane
  function begin(plane, sec, back, join, bench) {
    var was = pickRwy, day, rwy; if (bench && bench.rwy) pickRwy = bench.rwy; day = nextDay(); pickRwy = was; rwy = day.rwy;
    C = { plane: plane, hits: P3.hits(), day: day, back: back, A: AV.create(plane.tail), free: sec === "free", sec: sec === "free" ? 0 : +sec, step: 0, view: "all", cam: null, fast: 1, hi: [], k: 0, stops: [], since: 0, tagA: 0,
      s: 0, v: 0, limit: 0, turns: [], marks: { ramp: 0, call: 200, runup: 5000, hold: 5500, lined: 6000 }, drive: null, toe: false, toed: false, quiet: 0, heard: false, cap: null, talkT: 0, sound: soundOn(), look: 0, t: 0, last: 0, dirty: true };
    if (bench) { C.bench = bench; C.flat = true; C.hits = C.hits.filter(function (h) { return !h.f && (FLAT[h.v] || h.look && FLAT[h.id]); }); }
    C.A.qnh = day.qnh; C.A.crs = day.hdg; C.A.oat = day.oat;
    C.setBaro = function (b) { C.A.baro = C.A.baro5 = clamp(b, 2800, 3100); C.A.baroSet = true; };
    C.clearTo = function (m) { C.limit = C.marks[m]; C.cleared = m; };
    C.driveTo = function (m) { C.drive = m; C.A.brake = false; };
    C.togo = function (m) { var d = C.marks[m] - C.s; return d < -70 ? "You're past the spot. Stop here." : d < 15 ? "You're there. Stop." : Math.round(d / 10) * 10 + " ft to go"; };
    // (the next turn of your clearance before that spot, or how far the spot is)
    C.way = function (m) {
      var n = C.turns.filter(function (q) { return q.s > C.s && q.s < C.marks[m]; })[0], d = n && Math.round((n.s - C.s) / 10) * 10;
      return !n ? C.togo(m) : d > 60 ? "Next: " + n.way + " onto " + n.to + ", " + d + " ft" : "Turn " + n.way + " onto " + n.to;
    };
    C.stopped = function (m) { return C.s > C.marks[m] - (m === "call" ? 18 : 70) && C.v < 0.6; };                 // (a little past the run-up spot is fine too: your clearance goes on to the hold short line)
    var S = Snd(); S.setEnabled(C.sound); S.unlock(); S.flying(true);
    S.fetchClips(bench ? [clip("atis")] : Object.keys(D.CALLS).map(clip));
    app.className = ""; app.innerHTML = '<div id="ckp"></div>';
    document.body.classList.add("cockpit");
    var Sc = Scn();
    if (Sc && Sc.start && !bench) {
      if (!join) Sc.start({ tail: plane.tail, runway: { id: rwy, dir: rwy === "36" ? "right" : "left", hdg: String(day.hdg) }, at: "hold-short" });
      var rd = Sc.ride && Sc.ride({ id: rwy, hdg: String(day.hdg), dir: "left", first: D.ROUTES[rwy].first, then: D.ROUTES[rwy].then });
      if (rd) { C.marks = rd.marks; C.turns = rd.turns; if (rd.from) C.cam = rd.from; }
      C.scene = document.body.classList.contains("flying");
    }
    document.body.classList.add("flying");
    if (!C.scene && !bench) toast0();
    preset(bench ? 2 : C.free ? 0 : C.sec); if (bench) document.body.classList.add("bench");
    build(); if (bench) bench.open(API(), C);
    enter();
    C.raf = requestAnimationFrame(loop);
  }

  function toast0() { app.insertAdjacentHTML("afterbegin", '<div class="card">The 3D cockpit needs WebGL, which is off in this browser. The steps still work with "Do it for me".</div>'); }

  // Starting part way: everything the parts before it leave done.
  function preset(n) {
    var A = C.A, e = A.eng;
    if (n >= 1) { AV.allUp(A); }
    if (n >= 2) { A.key = "BOTH"; A.thr = 0.05; A.rock.nav = true; e.on = true; e.ran = 260; e.rpm = 1700; e.oilt = 126; e.ct = 135; e.egt = 900; e.oilp = 58; e.map = 13; A.volts = 13.9; }
    if (n >= 3) { A.com1.act = 121875; A.com1.sby = 118825; C.setBaro(C.day.qnh); A.bug = C.day.hdg; C.heard = true; }
    if (n >= 4) { C.clearTo("hold"); C.s = C.marks.runup - 10; }
    if (n >= 5) { A.brake = true; A.thr = 0.118; e.rpm = 2000; e.oilt = 152; e.ct = 160; }
    if (n >= 6) { A.flaps = 1; A.rock.pump = A.rock.ldg = true; e.oilt = 172; e.ct = 172; }
  }

  function close() {
    if (!C) return;
    var b = C.back;
    cancelAnimationFrame(C.raf); clearTimeout(C.repT); quietGuide();
    Snd().hush(); Snd().engine(0, false); Snd().flying(false);
    if (C.fr) C.fr.gone();
    ["ck", "ckbar", "ckcap", "ckpop", "cktoast", "ck-back"].forEach(function (id) { var e = $(id); if (e) e.remove(); });
    document.body.classList.remove("cockpit", "flying", "ck-out", "ck-low", "bench"); app.style.removeProperty("--panel-h");
    window.removeEventListener("resize", onResize); window.removeEventListener("keydown", onKey);
    if (Scn() && !C.flat) Scn().hide(); if (C.bench && C.bench.gone) C.bench.gone();
    C = null; b();
  }
  // What a bench can do with the cockpit
  function API() {
    return { A: C.A, day: C.day, plane: C.plane, close: close, panel: panel, view: setView, toast: toast, cap: cap, act: act, stopAtis: stopAtis, mark: function (ids, tags) { C.hi = ids || []; C.tags = tags; C.tagA = 0; }, near: function (ids) { C.near = ids; }, radio: radio, app: app, sound: function () { return C && C.sound; },
      on: function () { return C; }, touched: function () { touched(); mapped(); stirred(); }, baro: function (b) { C.setBaro(b); } };
  }

  /* ---------------- the page around the picture ---------------- */

  function add(id, html, cls) { var d = document.createElement("div"); d.id = id; d.className = cls || ""; d.innerHTML = html; document.body.appendChild(d); return d; }
  function build() {
    var h = add("ck", '<canvas aria-label="The cockpit panel"></canvas>');
    cv = h.firstChild; g = cv.getContext("2d");
    add("ckbar", '<div class="ck-top"><button class="icon-btn" id="ck-quit">\u2715 Quit</button><span class="ck-title"></span><button class="icon-btn" id="ck-snd" aria-label="Sound">' + (C.sound ? "\ud83d\udd0a" : "\ud83d\udd07") + '</button>' + (Vg() && !C.flat ? '<button class="icon-btn" id="ck-voice"></button>' : "") + '</div>' +
      '<div class="ck-chips">' + (C.flat ? FCHIPS : CHIPS).map(function (c) { return '<button data-v="' + c[0] + '">' + c[1] + '</button>'; }).join("") + '</div>');
    add("ckcap", ""); add("ckpop", ""); add("cktoast", "");
    $("ck-quit").onclick = close;
    $("ck-snd").onclick = function () { C.sound = !C.sound; if (!C.sound) quietGuide(); Snd().setEnabled(C.sound); C.atis = null; C.A.rx = C.A.rxs = 0; soundButtons(); };
    if ($("ck-voice")) $("ck-voice").onclick = function () {
      var on = !guide();
      if (on) { C.sound = true; Snd().setEnabled(true); } else quietGuide();
      Vg().set(on); soundButtons(); if (on) toast("The voice starts with the next step, or with Repeat.");
    };
    soundButtons();
    document.querySelectorAll("#ckbar [data-v]").forEach(function (b) { b.onclick = function () { setView(b.dataset.v); }; });
    if (C.scene && window.ChairFlyingFree) {                                          // the free camera (freecam.js)
      C.fr = window.ChairFlyingFree.make({ host: document.body, moved: fly, other: Scn().others, turned: function (on) { if (!on && C && C.free2 && C.free2.fly) { C.free2 = null; C.since = 0; C.calm = true; } } });
      C.fr.btn.classList.add("icon-btn"); $("ckbar").firstChild.insertBefore(C.fr.btn, $("ck-snd"));
      var bk = document.createElement("button"); bk.id = "ck-back"; bk.type = "button"; bk.hidden = true; bk.textContent = "\u21ba Reset view"; document.body.appendChild(bk);      // (there while the camera is yours: back to the step's view)
      bk.onclick = function () { if (step()) goStop(C.k); else setView(C.view, true); };
    }
    app.addEventListener("click", onPanel);
    pointer(cv); app.addEventListener("pointerdown", unlow); app.addEventListener("click", unlow, true);
    window.addEventListener("resize", onResize); window.addEventListener("keydown", onKey);
    onResize();
  }
  function soundButtons() {
    var v = $("ck-voice"); $("ck-snd").textContent = C.sound ? "\ud83d\udd0a" : "\ud83d\udd07";
    if (v) { v.textContent = guide() ? "Voice on" : "Voice off"; v.setAttribute("aria-pressed", !!guide()); }
  }
  function onKey(e) {
    // (digits go to whatever is waiting for a number: the little box, the GPS's or the G3X's number pad)
    var A = C.A, k = /^\d$/.test(e.key) ? e.key : { Backspace: "del", Delete: "del", Enter: "ent", ".": "dot", ",": "dot" }[e.key], t = e.target || {};
    if (k && !e.ctrlKey && !e.metaKey && !e.altKey && !/^(TEXTAREA|SELECT)$/.test(t.tagName) && !(t.tagName === "INPUT" && t.type !== "range") && !C.outside) {
      if (!A.typing && NUM[C.pop] && !turning(C.pop) && k !== "ent" && k !== "del") pop(C.pop, true);
      var pad = A.typing ? function () { type(k); } : null;
      if (pad) { e.preventDefault(); if (!e.repeat || k === "del") pad(); return; }
    }
    // (and letters too, to the G3X's or the GPS's keyboard page while you're close to it)
    if (glass3() && G3.win(A) && !A.typing && !(C.fr && C.fr.on) && !e.ctrlKey && !e.metaKey && !e.altKey && !/^(TEXTAREA|SELECT|INPUT)$/.test(t.tagName) && (G3.typed(A, e.key) || e.key === "Escape" && !$("ckpop").classList.contains("on") && G3.act(A, "g3x-back"))) { e.preventDefault(); mapped(); return; }
    if (gpsNear() && !A.typing && !(C.fr && C.fr.on) && !e.ctrlKey && !e.metaKey && !e.altKey && !/^(TEXTAREA|SELECT|INPUT)$/.test(t.tagName) && GPS.typed(A, e.key)) { e.preventDefault(); touched(); return; }
    if (e.key === "Escape") { if (A.typing && A.typing.gps) type("back"); else if ($("ckpop").classList.contains("on")) pop(null); else if (C.fr && C.fr.on) C.fr.set(false); else setView("all"); }
  }
  // While the free camera's button is on, the first key, drag or push on its pad takes the camera from where it is (from behind the
  // airplane too). A step, a button for a view or Free camera again takes it back
  function wide() { return clamp(0.7 * Math.max(60, C.clr.h) / C.clr.w, 0.315, 0.6); }
  function fly() {
    if (!C || !C.fr || !C.fr.on || !C.cam) return null;
    if (!C.free2 || !C.free2.fly) {
      if (C.outside) { C.outside = false; document.body.classList.remove("ck-out"); C.cam = (Scn().shownFrom && Scn().shownFrom(C.clr)) || { eye: [-36, 15, 0], yaw: 0, pit: -0.18, tv: wide() }; chips(); }
      settle(); C.free2 = { eye: C.cam.eye.slice(), yaw: C.cam.yaw, pit: C.cam.pit, tv: C.cam.tv, fly: true };
    }
    return C.free2;
  }
  function onResize() {
    if (!C || !cv) return;
    if ($("ckp") && $("ckp").firstChild) fitPanel();
    var dpr = Math.min(2, window.devicePixelRatio || 1), W = window.innerWidth, H = window.innerHeight;
    C.W = W; C.H = H; C.dpr = dpr; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    clearArea();
  }
  // The part of the window the steps and the buttons leave free
  function clearArea(dt) {
    var a = app.getBoundingClientRect(), b = $("ckbar").getBoundingClientRect(), c = { x: 0, y: b.bottom + 4, w: C.W, h: C.H - b.bottom - 4 };
    if (a.left > C.W * 0.45) c.w = a.left - 8; else c.h = a.top - c.y;
    var q = C.pop && $("ckpop"); c.full = c.h; if (q) c.h = Math.max(c.h * 0.4, c.h - q.offsetHeight - 14);          // (what you're turning stays in sight above its box)
    var o = C.clr;                                                                   // (that box opening or closing: the picture's middle glides there, and what you see keeps its size)
    if (o && dt && o.w === c.w && o.y === c.y && o.full === c.full && Math.abs(o.h - c.h) > 1) {
      q = c.h - o.h; c.h = Math.abs(q) < 3 ? c.h : o.h + Math.sign(q) * Math.max(1.5, Math.abs(q) * (1 - Math.exp(-dt / 0.09)));      // (never less than what counts as a change below)
      if (C.cam) C.cam.tv *= c.h / o.h; if (C.free2) C.free2.tv *= c.h / o.h;
    }
    if (!C.clr || Math.abs(C.clr.w - c.w) + Math.abs(C.clr.h - c.h) + Math.abs(C.clr.y - c.y) > 1) { C.clr = c; document.documentElement.style.setProperty("--ck-w", c.w + "px"); document.documentElement.style.setProperty("--ck-b", (C.H - c.y - c.full) + "px"); }
    return C.clr;
  }

  function setView(v, keep) {
    if (v === "out") { C.outside = true; document.body.classList.add("ck-out"); pop(null); settle(); C.free2 = C.near = null; if (C.fr) C.fr.rest(); }
    else { C.outside = false; document.body.classList.remove("ck-out"); C.view = v; C.free2 = C.near = null; if (C.fr) C.fr.rest(); C.since = 0; C.calm = !!keep; if (!keep) { pop(null); settle(); } }
    chips();
  }
  // A step can look at other parts first (first: [{ view, hi, tag, near, s }], s seconds at each), then at its own.
  function goStop(k) {
    var s = C.stops[k]; if (!s) return;
    C.k = k; C.held = 0; C.tagA = 0; setView(s.view || "all", true); if (step() && step().list) letters();
    C.near = s.near ? s.near === true ? s.hi : s.near : null; C.hi = s.hi || []; C.tags = s.tag;
  }
  // The takeoff briefing's films (film.js): the picture leaves the cockpit and shows our airplane from above the runway. A stop with film: ["low", 0] shows the
  // first part of that film, with cap written under it. It goes on once its part is over and Robert has finished. The picture fades out and in between.
  function filmStop() { var s = C && C.stops[C.k]; return s && s.film && !C.outside && !C.free2 && C.scene && window.ChairFlyingFilm && Scn().strip ? s : null; }
  function filming() { return !!C && !!(C.film || filmStop()); }
  function filmStep(dt) {
    var s = filmStop(), want = s ? s.film[0] : "", f = C.film, L = window.ChairFlyingFilm, run, from, to, i;
    C.veil = C.veil || 0;
    if (want !== (f ? f.kind : "")) {
      C.veil = Math.min(1, C.veil + dt / 0.28); if (C.veil < 1) return;
      if (f) { C.cam = null; C.capEnd = C.t; }                                     // (back in your seat)
      run = want && Scn().strip(); f = C.film = run ? L.make(want, run) : null; if (f) f.clock = 0;
    } else C.veil = Math.max(0, C.veil - dt / 0.4);
    if (!f || !s) return;
    for (i = 0, from = 0; i < s.film[1]; i++) from += f.parts[i]; to = from + f.parts[i];
    if (f.part !== i) { f.part = i; if (f.clock < from || f.clock > to) f.clock = from; C.held = 0; cap(s.who, s.cap, 9e5); }
    C.motion = 0; if (C.veil < 0.3) f.clock = still ? to : Math.min(to, f.clock + dt);
    f.over = f.clock >= to && (!still || C.held > 4);
    f.now = f.at(f.clock);
  }
  var still = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  // You're using something or looking round by yourself: no more moving on, and the step's own part is the one that's lit
  function settle() { var n = C.stops.length - 1; if (C.k < n) { C.k = n; C.hi = C.stops[n].hi || []; C.tags = C.stops[n].tag; } }
  // On an upright phone the G3X's pages get nearly the whole screen: the steps under it go down to their first line. Touch that line and they're back
  function low() {
    if (C.flat) return;
    var on = C.view === "g3xr" && !C.outside && !(C.free2 && C.free2.fly) && window.innerWidth / window.innerHeight < 1.1, o = C.clr; if (on === document.body.classList.contains("ck-low")) return;
    document.body.classList.toggle("ck-low", on); if (on) app.scrollTop = 0; clearArea(); if (o && C.cam) C.cam.tv *= C.clr.h / o.h;
  }
  function chips() {
    low();
    var on = null; document.querySelectorAll("#ckbar [data-v]").forEach(function (b) { var is = C.outside ? b.dataset.v === "out" : b.dataset.v === C.view.replace("g3xr", "g3x"); b.classList.toggle("on", is); if (is) on = b; });
    if (on) { var r = on.parentNode; r.scrollLeft = on.offsetLeft - r.offsetLeft - (r.clientWidth - on.offsetWidth) / 2; }       // (the row slides on a phone)
  }
  function unlow(e) { if (!C || !document.body.classList.contains("ck-low")) { if (e.type === "click" && C && C.t - (C.lowT || -9) < 0.6) { e.stopPropagation(); e.preventDefault(); } return; } e.preventDefault(); C.lowT = C.t; setView("g3x"); }
  function toast(t, bad, ms) { var e = $("cktoast"); e.textContent = t; e.className = "on" + (bad ? " bad" : ""); clearTimeout(C.toastT); C.toastT = setTimeout(function () { e.className = ""; }, ms || 4200); }

  /* ---------------- the steps ---------------- */

  // The voice guide (game.js has the voice and its switch): with it on, a step's lines (tell) are said one by one, each when the
  // camera is at its part. The camera stays there till the line is over, and a step that's done moves on only then (a tap cuts it short).
  function Vg() { return window.ChairFlyingVoice; }
  function guide() { return C.sound && Vg() && Vg().on() ? Vg() : null; }
  function quietGuide() { C.tell = null; if (Vg()) Vg().stop(); }
  function startGuide(p) { quietGuide(); C.tellK = -1; if (p && p.tell && guide() && Vg().has(p.tell)) C.tell = p.tell; }
  function quietLine() { if (telling()) Vg().stop(); }
  function telling() { return !!C.tell && Vg().busy(); }
  function untold() { return !!C.tell && !C.outside && C.tellK < Math.min(C.k, C.tell.length - 1); }      // (this part's line is still to come)
  function tellNow(p) {
    if (!untold() || C.busy || (C.atis && !C.atis.side) || C.mend || (C.okT && !p.taxi) || (C.motion >= 0.25 && C.since < 5) || (filmStop() && (!C.film || C.film.part !== filmStop().film[1] || C.veil > 0.3))) return;
    C.tellK = C.k; if (C.tell[C.k]) Vg().say(C.tell[C.k]);
  }

  function sec() { return D.SECTIONS[C.sec]; }
  // From the taxi on (and in free play) you may roll as far as where the tower sees you. Ground clears you further.
  function rolling() { if (C.free || C.sec >= 3) C.limit = Math.max(C.limit, C.marks.call); }
  function step() { return C.free || C.ended ? null : sec().steps[C.step]; }
  function enter(ms) {
    var p = step();
    rolling();
    startGuide(p);
    C.turnTo = 0; C.fast = 1; C.quick = 0; C.mend = C.fix = ""; C.okT = 0; C.bonus = false; C.drag = false; C.good = C.told = false; C.tried = {}; C.answered = false; C.rowsDone = {}; C.ring = null; C.drive = null; C.hi = []; C.stops = [];
    if (C.busy) { C.call = null; C.busy = false; C.A.tx = C.A.rx = 0; C.capEnd = C.t; Snd().hush(); }        // (you left in the middle of a call)
    document.querySelector("#ckbar .ck-title").textContent = (C.bench && C.bench.title || C.plane.tail) + (C.free ? "" : "  \u00b7  Rwy " + C.day.rwy);
    // (the ATIS plays on until you tune away from it, but its words are only on the screen for the steps about it)
    if (C.atis && C.words && p && p.words) C.words(); else endWords();
    if (p) {
      C.was = !!(p.ok && !p.hold && p.ok(C.A, C));
      C.opts = p.say ? shuffle([{ ok: 1, t: D.CALLS[p.say].text }].concat((p.wrong || []).map(function (w) { return { t: w }; }))) : null;
      C.stops = stopsOf(p); goStop(0);
      if (p.pop) pop(p.pop); else pop(null);
      if (p.shut && Scn() && Scn().doors) Scn().doors({ L: { handle: 0, open: 0 }, R: { handle: 0, open: 0 } });     // you came in through them
      C.lookT = 0;
      if (gpsOn() && (p.hi || []).indexOf("gx-xpdr") >= 0) GPS.act(C.A, "gx-home");      // (from any other page of the GPS: its key is on the Home page)
      if (p.quiz) C.quiz = quiz(); if (p.test) C.A.gnx.page = "test";                // (also when you come back to it)
    }
    $("ckp").classList.remove("good"); panel(ms);                                 // (without the last step's check mark: the new words are measured)
  }
  function stopsOf(p) {
    var q = p.on2 && atisCom() === 2 ? p.on2 : p;                                  // (the ATIS steps, with the ATIS on COM 2)
    return (p.first || []).concat([{ view: q.view, hi: q.hi, tag: q.tag, near: q.near }], p.wide && C.clr.w >= 700 ? [p.wide] : []);
  }
  // A step's bonus, not on the checklist: opened and closed with a button under the step's words. It doesn't move on while it's open.
  function bonusHtml(b) {
    if (!C.bonus) return '<button class="bonus-btn" data-a="bonus"><b>Bonus</b><span>' + esc(b.ask) + '</span></button>';
    return '<div class="card bonus-card" aria-live="polite"><div class="label">Bonus, not on the checklist</div><strong>' + esc(b.title) + '</strong>' + b.text.map(function (t) { return '<p>' + esc(t) + '</p>'; }).join("") +
      '<button class="bonus-btn" data-a="bonusdo">' + esc(b.on(C.A) ? b.undo : b.go) + '</button><button class="bonus-btn" data-a="bonus">Back to the step</button></div>';
  }
  function bonus(p, open, again) {      // (again: only drawn anew, without its words)
    C.bonus = open; if (open && !again) { startGuide(p.bonus); if (C.tell) stopAtis(); } else quietGuide(); C.stops = open ? [p.bonus.stop(C.A)] : stopsOf(p); goStop(0); panel();
    var e = document.querySelector("#ckp .bonus-card"); if (e && e.scrollIntoView) e.scrollIntoView({ block: "nearest" });
  }
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function next(ms) {
    if (step() && step().look) C.clearTo("lined");                                  // (final is clear: now you may roll across the line)
    if (C.step + 1 < sec().steps.length) { C.step++; return enter(ms); }
    if (C.sec + 1 < D.SECTIONS.length) { C.ended = "sec"; quietGuide(); C.hi = []; C.stops = []; pop(null); return panel(ms); }
    C.ended = "all"; quietGuide(); C.hi = []; C.stops = []; setView("all"); panel(ms);
  }
  function quiz() {
    var d = C.day, os = Object.keys(D.DAYS).map(function (k) { return D.DAYS[k]; }).filter(function (x) { return x.rwy !== d.rwy; }), o = os[Math.floor(Math.random() * os.length)];
    return [["Information", d.Info, o.Info], ["Runway", d.rwy, o.rwy], ["Altimeter", (d.qnh / 100).toFixed(2), (o.qnh / 100).toFixed(2)]].map(function (q) { return { q: q[0], a: q[1], o: Math.random() < 0.5 ? [q[1], q[2]] : [q[2], q[1]] }; });
  }

  // ms: how long its buttons don't take a press yet: it was meant for what stood there a moment ago
  function panel(ms) {
    var p = step(), e = $("ckp"), h = "", foot = "";
    C.quiet = Date.now() + (ms || 400); C.pump = ms > 1000 ? C.quiet + 1800 : 0;
    if (C.bench) h = C.bench.html(); else if (C.free) h = '<h2>Free play</h2><p class="ck-why">Everything works. Tap a part to zoom in, tap again to use it.</p>' + levers() + freeTalk();
    else if (C.ended) {
      var last = C.ended === "all", nx = D.SECTIONS[C.sec + 1];
      h = '<h2>' + (last ? "You're lined up" : esc(sec().name) + ": done") + '</h2><p class="ck-why">' + (last ? "Runway " + C.day.rwy + ", lined up and waiting for the takeoff clearance. From here it's Traffic Pattern." : "Next: " + esc(nx.name) + ".") + '</p>' +
        (last ? '<button class="big-btn primary" data-a="quit">Finish</button>' : '<button class="big-btn primary" data-a="nextsec">Carry on</button>') + '<button class="big-btn" data-a="free">Keep playing with the cockpit</button>';
    } else {
      var n = sec().steps.length;
      h = '<div class="progress"><div style="width:' + 100 * C.step / n + '%"></div></div><div class="ck-sec">' + esc(sec().name) + '<span>' + (C.step + 1) + " of " + n + '</span></div>' +
        '<h2>' + esc(fill(p.t)) + '</h2><p class="ck-why">' + esc(fill(p.why)) + '</p>';
      if (p.bonus) h += bonusHtml(p.bonus);
      if (p.list) h += '<div class="ck-abc">' + p.list.map(function (q, i) { return '<button data-abc="' + i + '"><b>' + q[0] + '</b>' + esc(q[1]) + '</button>'; }).join("") + '</div>';
      if (p.test) h += '<table class="ck-test">' + D.TEST.map(function (r, i) { return '<tr data-row="' + i + '"><td>' + r[0] + '</td><td>' + r[1] + '</td><td class="tick"></td></tr>'; }).join("") + '</table>';
      if (p.quiz) h += C.quiz.map(function (q, i) { return '<div class="ck-q"><span>' + q.q + '</span>' + q.o.map(function (o) { return '<button class="chip" data-q="' + i + '" data-o="' + o + '">' + o + '</button>'; }).join("") + '</div>'; }).join("");
      if (p.say) h += '<div class="ck-say">' + C.opts.map(function (o, i) { return '<button class="big-btn" data-say="' + i + '">\u201c' + esc(fill(o.t)) + '\u201d</button>'; }).join("") + '</div>';
      if (p.call) h += '<button class="big-btn primary" data-a="call">\u201c' + esc(D.CALLS[p.call].text) + '\u201d</button>';
      // (what the instruments say now, and the buttons that carry on, stay in sight at the bottom, however long the rest is;
      // the levers the step is about too)
      var brakes = p.lev && p.lev.indexOf("b") >= 0;
      if (p.lev) foot += levers(p.lev.replace("b", ""));
      if (p.live || brakes) foot += '<div class="ck-now">' + (p.live ? '<div class="ck-live" id="ck-live"></div>' : "") + (brakes ? '<button id="lv-toe">Hold: Brakes</button>' : "") + '</div>';
      if (C.was) foot += '<p class="ck-set">\u2713 Already set. Check it and carry on.</p>';
      if (p.hold || ((!p.ok || C.was) && !p.say && !p.call && !p.quiz)) foot += '<button class="big-btn primary" data-a="ok" id="ck-ok">Checked</button>';
      foot += '<div class="ck-row">' + '<button data-a="show">\u21bb Repeat</button>' + (p.go && !C.was ? '<button data-a="do">Do it for me</button>' : "") +
        (p.fast ? '<button data-a="fast" id="ck-fast">Faster: ' + C.fast + '\u00d7</button>' : "") + (C.step ? '<button data-a="back"' + (p.fast && p.go && !C.was ? ' class="bk" aria-label="Back a step">\u2039' : '>\u2039 Back') + '</button>' : "") + '</div>';
      if (C.bonus) foot = "";                                                      // (its own buttons are enough, and there's room for them)
    }
    e.innerHTML = h + (foot ? '<div class="ck-foot' + (!C.free && !C.ended && p.test ? " one" : "") + '">' + foot + '</div>' : ""); app.scrollTop = 0; syncLevers(); ready(); if (C.bench && C.bench.shown) C.bench.shown(e); if (p && p.list && !C.ended) letters(); fitPanel();
  }
  // The letters of a briefing (list: SAFETY): the one it's at is lit. Tap one to go to it
  function letters() { app.querySelectorAll("[data-abc]").forEach(function (b) { b.classList.toggle("on", +b.dataset.abc === C.k); }); }
  // On a phone the panel is 40 % of the window, and up to half of it (a bit more on a short one) for a step that needs the room
  function fitPanel() {
    app.style.removeProperty("--panel-h");
    var over = app.scrollHeight - app.clientHeight, H = window.innerHeight;
    if (window.innerWidth / H < 1.1 && over > 2) app.style.setProperty("--panel-h", Math.round(Math.min((H < 700 ? 0.56 : 0.5) * H, app.offsetHeight + over)) + "px");
    // (the buttons stand at its bottom edge, also when a step has little to say: always in the same place under your thumb)
    var f = document.querySelector("#ckp .ck-foot"), m = 0, i, gap; if (!f) return;
    f.style.marginTop = "";
    for (i = 0; i < 6; i++) {                    // (again and again: the margin of the words above melts into it)
      gap = app.getBoundingClientRect().bottom - f.getBoundingClientRect().bottom; if (gap < 1) break;
      f.style.marginTop = (m += Math.floor(gap)) + "px";
    }
  }

  function freeTalk() {
    return '<h3>Say on the radio</h3>' + ["gnd", "twr"].map(function (k) { return '<button class="big-btn" data-free="' + k + '">\u201c' + esc(fill(D.CALLS[k].text)) + '\u201d</button>'; }).join("") + '<div class="ck-row"><button data-a="clear">Clear me to the runway</button><button data-a="fast" id="ck-fast">Faster: 1\u00d7</button></div>';
  }
  // The button that says you've checked it. A step that waits for something (hold) or for all its lines (test) says what's
  // missing on the button itself, in grey, until it's there.
  function ready() {
    var b = $("ck-ok"), p = step(), n, ok = true, t; if (!b || !p) return;
    if (p.test) { n = Object.keys(C.rowsDone).length; ok = n === D.TEST.length; t = ok ? "They match" : "Tap all " + D.TEST.length + " lines (" + n + " done)"; }
    else if (p.hold) { ok = !!p.ok(C.A, C); t = ok ? "Checked" : (typeof p.need === "function" ? p.need(C.A) : p.need) || "Not there yet"; }
    else t = p.look ? "Final is clear" : "Checked";
    if (b.textContent !== t) b.textContent = t; if (b.disabled !== !ok) b.disabled = !ok;
  }
  // The levers by hand, only the ones a step is about: t throttle, c choke, f flaps, p parking brake, v fuel valve, b the brakes.
  // For the last three kinds the one that's lit is how it's set now; tap another to change it.
  function levers(w) {
    w = w || "tcfpvb";
    function has(k) { return w.indexOf(k) >= 0; }
    function pick(k, id, name, o) { return has(k) ? '<div class="ck-pick" id="' + id + '" role="group" aria-label="' + name + '"><span>' + name + '</span>' + o.map(function (q) { return '<button data-l="' + k + '" data-n="' + q[0] + '">' + q[1] + '</button>'; }).join("") + '</div>' : ""; }
    return '<div class="ck-lev">' + (has("t") ? '<label><span>Throttle <b id="lv-rpm"></b></span><input type="range" id="lv-thr" min="0" max="1000" step="1" aria-label="Throttle"></label>' : "") +
      (has("c") ? '<label><span>Choke <b id="lv-ch"></b></span><input type="range" id="lv-chk" min="0" max="100" aria-label="Choke"></label>' : "") +
      pick("f", "lv-flap", "Flaps", [[0, "0"], [1, "+1"], [2, "+2"]]) + pick("p", "lv-park", "Parking brake", [[1, "ON"], [0, "OFF"]]) + pick("v", "lv-valve", "Fuel valve", [[1, "OPEN"], [0, "CLOSED"]]) +
      (has("b") ? '<div class="ck-row"><button id="lv-toe">Hold: Brakes</button></div>' : "") + '</div>';
  }
  function syncLevers() {
    var A = C.A, box = app.querySelector(".ck-lev"), t = $("lv-thr"), c = $("lv-chk"), b = $("lv-toe");
    if (!box) return;
    if (t && !C.drag) t.value = Math.round(A.thr * 1000); if (c && !C.drag) c.value = Math.round(A.choke * 100);
    function put(id, s) { var b = $(id); if (b && b.textContent !== s) b.textContent = s; }
    put("lv-rpm", Math.round(A.eng.rpm / 10) * 10 + " RPM"); put("lv-ch", A.choke > 0.9 ? "ON" : A.choke < 0.05 ? "OFF" : Math.round(A.choke * 100) + "%");
    [["lv-flap", A.flaps], ["lv-park", A.brake ? 1 : 0], ["lv-valve", A.valve ? 1 : 0]].forEach(function (q) {
      var e = $(q[0]); if (e && e.now !== q[1]) { e.now = q[1]; e.querySelectorAll("button").forEach(function (b) { var is = +b.dataset.n === q[1]; b.classList.toggle("on", is); b.setAttribute("aria-pressed", is); }); }
    });
    if (b) { var pk = A.brake && !$("lv-park"); put("lv-toe", pk ? "Release parking brake" : "Hold: Brakes"); b.classList.toggle("park", pk); }      // (that's why it doesn't roll)
    if (box.set) return;
    box.set = true;
    if (t) t.oninput = function () { A.thr = t.value / 1000; C.drive = null; if (C.k < C.stops.length - 1) goStop(C.stops.length - 1); };
    if (c) c.oninput = function () { A.choke = this.value / 100; };
    [t, c].forEach(function (i) { if (!i) return; i.onpointerdown = function () { C.drag = true; }; i.onpointerup = i.onpointercancel = i.onchange = function () { C.drag = false; }; });
    if (b) keep(b, function () { if (b.classList.contains("park")) { act("brakelever"); return false; } squeeze(); }, function () { C.toe = false; });
  }
  // A button you hold: down when you press it, up when you let go, wherever your finger is by then and even if the button has gone
  function keep(b, down, up) {
    b.onpointerdown = function (ev) {
      ev.preventDefault(); if (down() === false) return;
      var id = ev.pointerId, me = C; b.classList.add("on");
      function off(e) {
        if (e.pointerId !== undefined && e.pointerId !== id) return;
        ["pointerup", "pointercancel", "blur"].forEach(function (n) { window.removeEventListener(n, off, true); }); b.classList.remove("on"); if (C && C === me) up();
      }
      ["pointerup", "pointercancel", "blur"].forEach(function (n) { window.addEventListener(n, off, true); });
    };
    b.oncontextmenu = function (e) { e.preventDefault(); };                         // (a long press isn't a right click here)
  }

  function onPanel(ev) {
    if (!C) return; if (C.bench) { if (Date.now() >= C.quiet) C.bench.click(ev); return; }
    var b = ev.target.closest("[data-a],[data-l],[data-say],[data-q],[data-row],[data-free],[data-abc]"), p = step(), A = C.A;
    if (C.okT && telling()) Vg().stop();
    if (!b || b.disabled) return;
    if (Date.now() < C.quiet) { if (Date.now() < C.pump) C.quiet = Date.now() + 700; return; }                     // (still pumping the brakes: neither does the next press)
    var d = b.dataset;
    if (d.l) { buzz(); if (d.l === "f") A.flaps = +d.n; else if (d.l === "p") { A.brake = d.n === "1"; C.drive = null; } else A.valve = d.n === "1"; }
    else if (d.abc !== undefined) { if (C.tell) C.tellK = +d.abc - 1; goStop(+d.abc); }
    else if (d.say !== undefined) say(+d.say, b);
    else if (d.free === "gnd" && !C.stopped("call")) toast(C.s > C.marks.call - 18 ? "Stop first, then call Ground." : "The tower can't see you behind the hangar. Taxi out to where the line ends, then call Ground.", true);
    else if (d.free) transmit(d.free, d.free + "-r", d.free === "gnd" ? 121875 : 118825, function () { C.clearTo(d.free === "gnd" ? "hold" : "lined"); });
    else if (d.row !== undefined) {
      var r = D.TEST[+d.row], w = app.querySelector(".ck-say1"); C.rowsDone[d.row] = true; C.ring = r[2]; C.ringT = r[0] + ": " + r[1]; b.querySelector(".tick").textContent = "\u2713";
      app.querySelectorAll("[data-row]").forEach(function (x) { x.classList.toggle("on", x === b); });
      if (w) w.remove(); b.insertAdjacentHTML("afterend", '<tr class="ck-say1"><td colspan="3">' + esc(r[3]) + '</td></tr>');        // (what to see there, right under the line)
      setView("g3x", true); C.near = [r[2]]; ready(); if (b.nextSibling.scrollIntoView) b.nextSibling.scrollIntoView({ block: "nearest" });
    } else if (d.q !== undefined) {
      var q = C.quiz[+d.q], good = d.o === q.a; b.classList.add(good ? "good" : "bad"); if (good) q.done = true;
      if (C.quiz.every(function (x) { return x.done; }) && !C.okT) C.okT = C.t + 0.8;
    } else if (d.a === "ok") next();
    else if (d.a === "show") { C.lookT = 0; startGuide(p); goStop(0); if (p.pop) pop(p.pop); }
    else if (d.a === "do") { p.go(A, C); if (p.spin) goStop(C.stops.length - 1); if (!p.ok) next(); }
    else if (d.a === "bonus") bonus(p, !C.bonus);
    else if (d.a === "bonusdo") { p.bonus.set(A, !p.bonus.on(A)); buzz(); bonus(p, true, true); }
    else if (d.a === "fast") { C.fast = C.fast === 1 ? 4 : C.fast === 4 ? 12 : 1; b.textContent = "Faster: " + C.fast + "\u00d7"; }
    else if (d.a === "back") { C.step--; enter(); }
    else if (d.a === "nextsec") { C.ended = null; C.sec++; C.step = 0; enter(); }
    else if (d.a === "free") { quietGuide(); C.ended = null; C.free = true; C.good = false; $("ckp").classList.remove("good"); C.hi = []; C.stops = []; C.fast = 1; rolling(); panel(); }
    else if (d.a === "clear") { C.clearTo("lined"); toast("Cleared all the way to the runway."); }
    else if (d.a === "quit") return close();
    else if (d.a === "call") { quietGuide(); cap("You", D.CALLS[p.call].text); Snd().sayPieces([clip(p.call)], D.CALLS[p.call].text, "callout"); C.okT = C.t + 1.6; }
    syncLevers();
  }

  /* ---------------- the radios ---------------- */

  function cap(who, text, keep) { var e = $("ckcap"); e.innerHTML = "<b>" + esc(who) + "</b> " + esc(text); e.className = text.length > 300 ? "on long" : "on"; C.capEnd = C.t + (keep || clamp(text.length / 13, 3, 24)); }
  function radio(n) { return n === 1 ? { c: C.A.com1, on: C.A.up.gtr > 3 } : { c: C.A.com2, on: C.A.up.gnc > 3 }; }
  function name(k) { var s = AV.COM[AV.mhz(k)]; return AV.mhz(k) + (s ? " (" + (s[0] + " " + s[2]).trim() + ")" : ""); }

  function say(i, b) {
    var p = step(), o = C.opts[i];
    if (C.busy) return;
    if (!o.ok) { b.classList.add("wrong"); toast("Not that one. " + fill(p.why), true); return; }
    transmit(p.say, p.reply, p.freq, function () { if (p.done) p.done(C.A, C); C.okT = C.t + 0.4; });
  }
  function transmit(id, reply, freq, done) {
    if (C.busy) return;
    var n = C.A.mic, r = radio(n), text = fill(D.CALLS[id].text), me = C;
    if (!r.on) return toast("COM " + n + " is off, so nothing goes out.", true);
    if (C.atis && C.atis.side) endWords(); else stopAtis(); quietGuide(); C.busy = true; C.A.tx = 99;      // (on the other COM the ATIS plays on, softer)
    var call = C.call = {}; function gone() { return C !== me || C.call !== call; }
    cap("You, " + AV.mhz(r.c.act), text);
    var ok = r.c.act === freq;
    Snd().sayPieces([clip(id)], text, "pilot", function () {
      if (gone()) return;
      C.A.tx = 0;
      if (!ok) { C.busy = false; cap("No answer", "You're talking on COM " + n + ", " + name(r.c.act) + ". You want " + name(freq) + ".", 8); return; }
      if (!reply) { C.busy = false; return done(); }
      setTimeout(function () {
        if (gone()) return;
        var rt = fill(D.CALLS[reply].text); C.A.rx = n; hush(n); cap(freq === 121875 ? "Ground" : "Tower", rt, 16);
        Snd().sayPieces([clip(reply)], rt, "tower", function () { if (gone()) return; C.A.rx = 0; C.busy = false; done(); });
      }, 900);
    });
  }
  // (its volume knob is all the way down, or nearly: say so, or it looks as if nobody answers)
  function hush(n) { if (RD.loud(radio(n).c) < 0.1) toast("COM " + n + "'s volume is turned down: turn its small knob up to hear it."); }
  function endWords() { if (C.capEnd > C.t + 1e6) C.capEnd = C.t; }
  function stopAtis() { endWords(); var a = C.atis; if (!a) return; C.atis = null; if (a.side) { C.A.rxs = 0; a.side.stop(); } else { C.A.rx = 0; Snd().hush(); } }
  // The COM you hear the ATIS on: the one you talk on, or the other one while both are on (0: neither)
  function atisCom() {
    var A = C.A, n = 0;
    [3 - A.mic, A.mic].forEach(function (k) { var r = radio(k); if (r.on && r.c.act === 119925 && (A.mic === k || A.both)) n = k; });
    return n;
  }
  function listen() {
    var A = C.A, n = atisCom(), other = n && n !== A.mic && C.sound && !!Snd().side, a = C.atis;
    if (a && a.side) {                                                             // (on the other COM: under the calls, and quiet while the voice guide talks)
      if (n !== a.n || !other) return stopAtis();
      a.side.level(telling() || untold() ? 0 : C.busy ? 0.35 : 1); return;
    }
    if (C.busy) return;
    if (!n || (a && other) || (C.tell && !step().words && !other)) return stopAtis();                        // (with the voice guide, turned down once you've written it down)
    if (a || (C.tell && (telling() || untold() || (!other && !C.was && step().ok(A, C))))) return;               // (first the guide's words, then the ATIS)
    var tok = C.atis = { n: n }, text = fill(D.CALLS.atis.text), start = C.t; if (other) A.rxs = n; else A.rx = n; hush(n);
    C.words = function () { cap("ATIS 119.925", text, step() ? 1e9 : 60); }; if (!step() || step().words) C.words();
    tok.t = start;
    if (other) tok.side = Snd().side(clip("atis"), function () {
      if (!C || C.atis !== tok) return;
      C.heard = true; A.rxs = 0; setTimeout(function () { if (C && C.atis === tok) C.atis = null; }, 1800);
    });
    if (tok.side) return;
    if (other) { A.rxs = 0; A.rx = n; }
    Snd().sayPieces([clip("atis")], text, "tower", function () {
      if (!C || C.atis !== tok) return;
      if (!C.sound) { setTimeout(function () { if (C && C.atis === tok) { C.heard = true; } }, 5000); return; }
      C.heard = true; A.rx = 0; setTimeout(function () { if (C && C.atis === tok) C.atis = null; }, 1800);
    });
    // (with the written words on the screen you can carry on before the recording ends: tok.t)
  }

  // How loud each radio is (its volume knob), the hiss while its squelch is open, and the Morse code of the NAV station
  function radioSound() {
    var A = C.A, S = Snd(), w = A.nav2.act + "/" + A.nav2.id + "/" + (A.up.gnc > 8.5), main = C.atis && !C.atis.side ? C.atis.n : A.mic, hiss = 0; if (!S.radio) return;
    function v(n) { return radio(n).on ? RD.loud(radio(n).c) : 0; }
    [1, 2].forEach(function (n) { if (radio(n).on && radio(n).c.sq && (n === A.mic || A.both) && !(A.tx > 0)) hiss = Math.max(hiss, v(n)); });
    if (w !== C.navW || C.t > (C.navT || 0)) { C.navW = w; C.navT = C.t + 2; w = A.nav2.id && A.up.gnc > 8.5 && RD.heard(A, A.nav2.act); C.navId = w ? w.id : ""; }
    S.radio(A.tx > 0 ? 1 : v(main), v(3 - main), telling() ? hiss * 0.4 : hiss, C.navId, telling() ? 0 : RD.loud(A.nav2));
  }

  /* ---------------- using the panel ---------------- */

  function swap(c) { var a = c.act; c.act = c.sby; c.sby = a; }
  function squeeze() { C.toe = true; C.drive = null; if (C.v > 1 || (C.limit && C.s > C.limit - 20)) C.toed = true; else if (step() && step().brakes) toast("Get it rolling first: a little power."); }
  // What each tappable thing does. Returns false if it isn't something you use (just look at).
  // A push button on the panel goes in under your finger, with a small click, and springs back out when you let go
  function click(kind) { var S = Snd(); if (S.click) S.click(kind); }
  function busyKeys() { for (var k in C.A.push) return true; return false; }
  function keyDown(id) { if (!P3.isKey(id)) return; var K = C.A.push || (C.A.push = {}); K[id] = { on: true, p: K[id] ? K[id].p : 0 }; click(); }
  function keyUp(id) { var k = C.A.push && C.A.push[id]; if (k && k.on) { k.on = false; setTimeout(function () { click("up"); }, Math.max(0, 100 - 1000 * (k.t || 0))); } }
  function act(id, down) {
    var A = C.A, m;
    if (P3.isKey(id) && !down) { keyDown(id); keyUp(id); } else if (/^(brk-|r-|bat$|gen$|b30$|b25$)/.test(id)) click("switch");
    buzz(); if (id === "throttle") { toast("Drag the throttle up for more power."); return true; }
    function said(n, on) { toast(n + (on ? " breaker: in" : " breaker: out. Tap it again to push it in."), !on); }
    if ((m = /^brk-(.+)/.exec(id))) said(m[1], A.brk[m[1]] = !A.brk[m[1]]);
    else if ((m = /^r-(\w+)/.exec(id))) A.rock[m[1]] = !A.rock[m[1]];
    else if (id === "bat") { A.bat = !A.bat; if (A.bat && C.free && !A.power) toast("Battery on. The screens stay dark for about 10 seconds."); } else if (id === "gen") A.gen = !A.gen;
    else if (id === "b30") said("BAT 30", A.bat30 = !A.bat30); else if (id === "b25") said("GEN 25", A.gen25 = !A.gen25);
    else if (id === "key") pop("key"); else if (id === "airbrake") A.airbrake = { RETR: "AUTO", AUTO: "EXT", EXT: "RETR" }[A.airbrake];
    else if (id === "trim-dn" || id === "trim-up") { A.tk = id === "trim-up" ? 1 : -1; A.trim = clamp(A.trim + 0.12 * A.tk, -1, 1); C.tkT = C.t + 0.3; } else if (id === "g3x-trim") A.trim = Math.abs(A.trim) < 0.13 ? 0 : A.trim - 0.12 * (A.trim > 0 ? 1 : -1);
    else if (id === "heat") A.heat = !A.heat;
    else if (id === "flaplever" || (m = /^flaps-(.)/.exec(id))) { A.flaps = m ? +m[1] : (A.flaps + 1) % 3; toast("Flaps " + FLAPS[A.flaps]); } else if (id === "brakelever" && step() && step().brakes && C.v > 1) { var me = C; squeeze(); setTimeout(function () { if (C === me) C.toe = false; }, 900); }      // (a short pull)
    else if (id === "brakelever") { A.brake = !A.brake; C.drive = null; toast("Parking brake " + (A.brake ? "on" : "off")); }
    else if (id === "valve") { A.valve = !A.valve; toast("Fuel valve " + (A.valve ? "open" : "closed")); }
    else if (id === "choke") A.choke = A.choke > 0.5 ? 0 : 1;
    // G3X
    else if (id === "g3x-accept") A.g3xOk = true;
    else if (id === "g3x-com1") swap(A.com1); else if (id === "g3x-com2") swap(A.com2);
    else if ((m = /^g3x-(com1|com2|xpdr)s?$/.exec(id))) { if (G3 && A.g3xOk) G3.open(A, m[1] === "xpdr" ? "xpdr" : "com", { n: m[1], txt: "" }); mapped(); }
    else if (id === "g3x-mic") A.mic = 3 - A.mic; else if (id === "g3x-both") { A.both = !A.both; toast(A.both ? "COM " + (3 - A.mic) + " is on too: you hear both. You talk on COM " + A.mic + "." : "You hear only COM " + A.mic + " now."); if (C.bonus) bonus(step(), true, true); }
    else if (/^g3x-(split|eis|nrst|dto|menu|back)$|^g3m-/.test(id)) { if (G3) G3.act(A, id); mapped(); } else if (id === "mfd-eng") { if (G3) G3.show(A, "eng"); mapped(); }
    else if (KNOBS[id]) knobTap(id);
    else if (TAP[id] && turning(TAP[id])) { goStop(C.stops.length - 1); toast("Use the knob for this one: turn it."); return true; }
    else if (TAP[id]) pop(TAP[id] === "com2" && A.gncMode === "NAV" ? "nav2" : TAP[id], true);
    else if (id === "mfd-fuel") A.mfd = "fuel";
    else if (id === "fc-minus") A.fc.rem = Math.max(0, Math.ceil(A.fc.rem * 2 - 1.001) / 2); else if (id === "fc-plus") A.fc.rem = Math.min(13, Math.floor(A.fc.rem * 2 + 1.001) / 2); else if (id === "fc-reset") A.fc.used = 0;
    // GPS
    else if (id === "gnx-continue") A.gnx.page = A.gnx.page === "start" ? "test" : "home"; else if (/^gp-|^gx-(xpdr|home)$/.test(id)) { if (gpsOn()) GPS.act(A, id); touched(); }
    else if (id === "gnx-fob" || id === "gnx-flow") { pop(null); if (C.clr.w < 700) pop(id.slice(4), true); else A.typing = { k: id.slice(4), s: "", gps: true }; }      // (on a phone the GPS's own number pad would be too small for a finger: there it's the little box)
    else if ((m = /^gn-(\w+)$/.exec(id))) type(m[1]);
    // Radios
    // (CLR and ENT also work on a frequency you're typing for that radio)
    else if ((id === "gnc-clr" || id === "gnc-ent") && A.typing && /^(com2|nav2)$/.test(A.typing.k)) type(id === "gnc-clr" ? "del" : "ent");
    else if (/^(gtr|gnc)-/.test(id)) { answer(RD.key(A, id), id); stirred(); }
    else if (id === "g5-pwr") { m = G5.power(A); if (m === "on") toast("G5 on."); else if (m) toast(A.up.g5 > 0 ? "The G5 is still starting." : "The G5 has no power."); stirred(); }
    else if ((m = /^ap-(\w+)/.exec(id))) autopilot(AP.key(A, m[1]));
    else if (P3.isKey(id)) return true;                                               // (no job here: it only goes in and out)
    else return false;
    if (C.view === "g3xr" && !A.split) { C.view = "g3x"; chips(); }                      // (the full flight screen: back from its right half)
    settle(); return true;
  }

  // The numbers a pilot can set. Tap one on its screen and type the new one, here or on the keyboard. n: its name, u: its unit, r: the lowest and the
  // highest, bad: what's said about any other. A reading the airplane measures itself can't be set, except the fuel in the tank: that's for practice
  var TAP = { "g3x-baro": "baro", "ref-g5-baro": "baro", "g3x-hdg": "hdg", "g3x-alt": "alt", "fc-set": "fcal", "ref-fuel": "tank", "ref-com1s": "com1", "gnc-sby": "com2" };
  var NUM = {
    fob: { n: "Fuel on board", u: "gal", r: [0, 13], bad: "The tank holds 13 gallons at most." }, flow: { n: "Fuel flow", u: "gal/hr", r: [0, 9.9], bad: "Between 0 and 9.9 gallons an hour." },
    fcal: { n: "Fuel remaining", u: "gal", r: [0, 13], bad: "The tank holds 13 gallons at most." }, tank: { n: "Fuel in the tank", u: "gal", r: [1, 13], bad: "Between 1 and 13 gallons." },
    baro: { n: "Altimeter setting", u: "in", r: [28, 31], bad: "Between 28.00 and 31.00 inches." }, hdg: { n: "Heading bug", u: "\u00b0", r: [0, 360], bad: "A heading is 1 to 360." },
    alt: { n: "Selected altitude", u: "ft", r: [0, 12000], bad: "Between 0 and 12,000 feet." }, com1: { n: "COM 1 standby", r: [118000, 136975] }, com2: { n: "COM 2 standby", r: [118000, 136975] }, nav2: { n: "NAV 2 standby", r: [108000, 117950] }
  };
  function comma(k) { return /^(com|nav)/.test(k) ? 3 : k === "baro" ? 2 : 0; }        // (after how many digits its point comes by itself)
  function type(c) {
    var A = C.A, t = A.typing, k, q, s, v; if (!t) return;
    k = t.k; q = NUM[k]; s = t.s;
    if (c === "back") { A.typing = null; if (!t.gps) pop(null); return; }
    if (c === "full") { A.gnx.fob = 13; A.typing = null; return; }
    if (c === "del") t.s = s.replace(/\.$/, "").slice(0, -1);
    else if (c === "dot") { if (s.indexOf(".") < 0 && !/^(hdg|alt)$/.test(k)) t.s = (s || "0") + "."; }
    else if (/^\d$/.test(c)) {
      if (comma(k) && s.length === comma(k)) s += ".";
      var d = s.split("."), room = d.length > 1 ? (/^(com|nav)/.test(k) ? 3 : k === "baro" ? 2 : 1) - d[1].length : (comma(k) || { hdg: 3, alt: 5 }[k] || 2) - s.length;
      if (room > 0) t.s = s + c;
    } else if (c === "ent") {
      if (s) {
        v = +s;
        if (/^(com|nav)/.test(k)) {
          v = Math.round(v * 1000); if (k !== "nav2" && /\.\d[27]$/.test(s)) v += 5;                      // (118.82 is short for 118.825)
          if (v < q.r[0] || v > q.r[1] || v % (k === "nav2" ? 50 : 25)) { t.s = ""; popText(); return toast(k === "nav2" ? "That isn't a NAV frequency (108.00 to 117.95)." : "That isn't a COM frequency (118.000 to 136.975).", true); }
          A[k].sby = v;
        } else if (!(v >= q.r[0] && v <= q.r[1])) { t.s = ""; popText(); return toast(q.bad, true); }
        else if (k === "baro") C.setBaro(Math.round(v * 100)); else if (k === "hdg") A.bug = v || 360; else if (k === "alt") A.altSel = Math.round(v / 10) * 10;
        else if (k === "tank") A.fuel = v; else if (k === "fcal") A.fc.rem = v; else A.gnx[k] = v;
      }
      A.typing = null; if (!t.gps) pop(null); return;
    }
    popText();
  }
  // Press and hold on a radio's arrows: 121.5, the emergency frequency, goes active. On the G3X's BACK key: split or full screen
  // (the G5's knob: the number you're setting goes to what it is now. Its power button, held for five seconds: off)
  function held(id) {
    if (id === "g3x-back") { if (G3) G3.held(C.A, id); mapped(); return true; }
    if (/^g3x-k[lr]$/.test(id)) { var q = G3 && G3.held(C.A, id); if (!q) return false; pushIn(id); toast(q); mapped(); stirred(); return true; }
    if (id === "g5-pwr") { if (!G5.off(C.A)) return false; toast("G5 off. Press its button to turn it on again."); stirred(); return true; }
    if (id === "baro-knob") { if (G5.knob(C.A, "hold", 0) !== "sync") return false; pushIn(id); toast("Set to what it is now."); stirred(); return true; }
    if (!/^(gtr|gnc)-swap$/.test(id) || !RD.hold(C.A, id)) return false; toast("121.5 active: the emergency frequency."); stirred(); return true;
  }
  var HOLD = { "g5-pwr": 5000 };

  /* ---------------- the knobs ---------------- */

  var RD = window.ChairFlyingRadios, AP = window.ChairFlyingAP, G5 = window.ChairFlyingG5;
  // Each one: what it is for turn(), how much one notch is, and how many degrees the knob turns for it (as panel3d.js draws it: it follows your finger).
  // The ones in P3.KNOB2 have two rings, and there a notch is one step of the outer or the inner one
  var KNOBS = {
    "hdg-knob": ["hdg", 1, 4], "baro-knob": ["baro", 1, 7], "alt-knob": ["alt", 100, 12], "gtr-pwr": ["vol1", 1, 13.5], "gnc-pwr": ["vol2", 1, 13.5], "gnc-nvol": ["voln", 1, 13.5], "gmc-wheel": ["wheel", 1, 9],
    "gtr-tune": ["com1", 1, 12], "gnc-tune": ["com2", 1, 12], "gnx-knob": ["gnx", 1, 12], "g3x-kl": ["g3x-kl", 1, 12], "g3x-kr": ["g3x-kr", 1, 12]
  };
  var KNOBOF = { nav2: "gnc-tune" }; Object.keys(KNOBS).forEach(function (id) { KNOBOF[KNOBS[id][0]] = id; });
  function kindOf(id) { var k = KNOBS[id]; return k ? id === "gnc-tune" && C.A.gncMode === "NAV" ? "nav2" : k[0] : ""; }
  // (scene.js draws the radios and the G5 at full speed for a moment)
  function stirred() { C.A.touch2 = performance.now() + 700; }
  // It has turned (ring 0: the outer one, or the only one. 1: the inner one)
  function wound(id, ring, d) { var K = C.A.kt || (C.A.kt = {}), q = K[id] || (K[id] = [0, 0]); q[ring] = (q[ring] + d * KNOBS[id][2]) % 360; }
  // It goes in, with its small click, and comes back out
  function pushIn(id) { var K = C.A.push || (C.A.push = {}); K[id] = { on: false, p: K[id] ? K[id].p : 0 }; click(); setTimeout(function () { click("up"); }, 110); }
  // The first tap on a knob opens its little box; with that open, a tap pushes the knob
  function knobTap(id) {
    var k = kindOf(id); if (C.pop !== k || C.A.typing) { pop(k); return; } if (!turning(k) && !(id === "gmc-wheel")) turn(k, "push");
  }
  // Does this line of sight meet a knob's round body, anywhere between the panel and its top?
  function onSide(h, d) { var b = P3.BODY[h.id], i, m; for (i = 0; i <= 8; i++) { m = meet(surf(h), d, b[1] + (b[2] - b[1]) * i / 8); if (m && Math.hypot(m[0] - h.x - h.w / 2, m[1] - h.y - h.h / 2) < b[0]) return true; } return false; }
  // Which of its two rings is under this spot? The inner one stands out: its top and its side count
  function ringAt(h, x, y) {
    var k = P3.KNOB2[h.id], d, m, i; if (!k) return ""; d = ray(x, y);
    for (i = 0; i <= 8; i++) { m = meet(surf(h), d, k[2] + (k[1] - k[2]) * i / 8); if (m && Math.hypot(m[0] - h.x - h.w / 2, m[1] - h.y - h.h / 2) < k[0] + 1.5) return "in"; } return "out";
  }
  // Why a key or a knob of the radios does nothing now
  function answer(w, id) {
    var n = /^gtr|com1/.test(id) ? 1 : 2; if (!w) return;
    toast({ off: "COM " + n + " is off, or still starting.", loc: "T/F is for a VOR. This is a localizer: OBS shows its needle.", full: "That list is full.", ics: "The intercom is off: turn it on first (FUNC, ICS CONFIG).", time: "Set a time first: push the knob, then turn it." }[w] || w, true);
  }
  function autopilot(w) { if (w === "cut" && Snd().tone) Snd().tone(); if (w) toast(AP.why(w), w !== "cut"); mapped(); stirred(); }

  // The little control box for things you turn
  // (keys: the box opens with its number keys instead of the knob's buttons)
  function pop(kind, keys) {
    var e = $("ckpop"), A = C.A, q = NUM[kind]; C.pop = kind; C.popM = kind === "baro" ? g5mode() : ""; clearTimeout(C.repT); A.typing = q && keys ? { k: kind, s: "" } : null;
    if (!e) return;
    if (kind !== "key" && A.key === "START") A.key = "BOTH";                         // (the key springs back)
    if (!kind) { e.className = ""; e.innerHTML = ""; return; }
    function row(t, bs) { return '<div class="ck-prow"><span>' + t + '</span>' + bs.map(function (b) { return '<button data-p="' + b[0] + '">' + b[1] + '</button>'; }).join("") + '</div>'; }
    var h = "";
    // (all in one row, so that on a phone the box doesn't cover what you're turning)
    function in5(a, b, s) { return row("", [["-" + b, "\u2212 " + a[1]], ["-" + s, "\u2212 " + a[0]], ["push", "Push<i>" + a[2] + "</i>"], [s, "+ " + a[0]], [b, "+ " + a[1]]]); }
    if (kind === "baro") h = C.popM ? row("", [["-1", "\u21ba"], ["push", "Push"], ["1", "\u21bb"]]) : in5([".01", ".10", "Menu"], "10", "1");      // (what it does depends on the G5's page)
    else if (VOL[kind]) h = row("", [["-1", "\u2212<i>Softer</i>"], ["1", "+<i>Louder</i>"], ["push", "Push<i>" + (kind === "voln" ? "Morse code" : "Squelch") + "</i>"]].concat(kind === "voln" ? [] : [["pwr", "On / off"]]));
    else if (kind === "wheel") h = row("", [["-1", "\u2193 Nose down"], ["1", "\u2191 Nose up"]]);
    else if (kind === "hdg") h = in5(["1", "10", "Sync"], "10", "1");
    else if (kind === "alt") h = in5(["100", "1000", "Sync"], "1000", "100");
    else if (P3.KNOB2[KNOBOF[kind]]) h = '<div class="ck-twin' + (q ? " six" : "") + '"><span>Outer knob</span><span></span><span>Inner knob</span>' + (q ? "<span></span>" : "") + [["out-", "\u21ba", "Outer knob: left"], ["out+", "\u21bb", "Outer knob: right"], ["push", "Push", "Push the knob"], ["in-", "\u21ba", "Inner knob: left"], ["in+", "\u21bb", "Inner knob: right"]].concat(q ? [["swap", "\u2194<i>Swap</i>", "Standby to active"]] : []).map(function (b) { return '<button data-p="' + b[0] + '" aria-label="' + b[2] + '">' + b[1] + '</button>'; }).join("") + '</div>';      // (one row, so that on a phone it doesn't cover the glass)
    else if (kind === "key") h = '<b>Ignition key</b>' + row("", [["OFF", "OFF"], ["R", "R"], ["L", "L"], ["BOTH", "BOTH"]]) + '<div class="ck-prow"><button id="ck-start" class="start">Hold: START</button></div>';
    var knob = !!h;
    if (q && keys) h = '<div class="ck-keys">' + ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "dot", "del", "ent"].map(function (k) { return '<button data-k="' + k + '"' + (k === "dot" && /^(hdg|alt)$/.test(kind) ? " disabled" : "") + (k === "del" ? ' aria-label="Delete the last digit"' : "") + '>' + ({ dot: ".", del: "\u232b", ent: "Enter" }[k] || k) + '</button>'; }).join("") + '</div>';
    if (VOL[kind] || kind === "wheel") h = '<b>' + (VOL[kind] || "Autopilot: the wheel") + '</b><output aria-live="polite"></output>' + h;
    if (q) h = '<b>' + (kind === "baro" && C.popM && !keys ? "The G5's knob" : q.n) + '</b><output aria-live="polite"></output>' + (knob && !turning(kind) && !C.popM ? '<button class="how">' + (keys ? "Use the knob" : "Type it") + '</button>' : "") + h;
    e.innerHTML = '<button class="x" aria-label="Close">\u2715</button>' + h; e.className = "on";
    e.querySelector(".x").onclick = function () { pop(null); };
    if (e.querySelector(".how")) e.querySelector(".how").onclick = function () { pop(kind, !keys); };
    e.querySelectorAll("[data-k]").forEach(function (b) { b.onpointerdown = function (ev) { ev.preventDefault(); buzz(); type(b.dataset.k); }; b.onclick = function (ev) { if (!ev.detail) type(b.dataset.k); }; });
    e.querySelectorAll("[data-p]").forEach(function (b) {
      function go() { turn(kind, b.dataset.p); }
      b.onpointerdown = function (ev) { ev.preventDefault(); buzz(); go(); if (/^-?\d|^(in|out)[+-]$/.test(b.dataset.p)) C.repT = setTimeout(function rep() { go(); C.repT = setTimeout(rep, 90); }, 420); };
      b.onpointerup = b.onpointerleave = b.onpointercancel = function () { if (C) clearTimeout(C.repT); }; b.onclick = function (ev) { if (!ev.detail) go(); };
    });
    var s = $("ck-start");
    if (s) keep(s, function () { if (A.key !== "BOTH") { toast("Turn the key to BOTH first.", true); return false; } A.key = "START"; C.told = false; C.crank = 0; }, function () { if (A.key === "START") A.key = "BOTH"; });
    popText();
  }
  var VOL = { vol1: "COM 1 volume", vol2: "COM 2 volume", voln: "NAV volume" };
  // What the G5's knob turns now: "" the altimeter setting, or its menu, a number, its heading bug
  function g5mode() { var s = G5.state(C.A); return G5.on(C.A) ? s.m || (s.hsi ? "hsi" : "") : ""; }
  // (is this step about turning that knob?)
  function turning(kind) { var p = step(); return !!p && !!kind && p.spin === kind; }
  // v: a number (how far, for a knob with one ring), "out+", "out-", "in+", "in-" (one notch of a ring), "push", or what else its box has
  function turn(kind, v) {
    var A = C.A, d = +v, m = /^(out|in|push)([+-])?$/.exec(v), s = m && m[2] === "-" ? -1 : 1, id = KNOBOF[kind], w, q; C.spun = C.t; C.turnTo = 0;
    if (v === "push" && id) pushIn(id);
    if (/^(com1|com2|nav2)$/.test(kind)) {
      if (v === "swap") { act(kind === "com1" ? "gtr-swap" : "gnc-swap"); return; } q = kind === "com1" ? 1 : 2;
      if (!m) { w = Math.abs(d) >= 1000 ? "out" : "in"; m = [v, w, "+"]; s = d < 0 ? -1 : 1; }
      if (m[2]) wound(id, m[1] === "in" ? 1 : 0, s); answer(RD.knob(A, q, m[1], s), kind); stirred();
    } else if (VOL[kind]) {
      q = kind === "vol1" ? "com1" : kind === "vol2" ? "com2" : "nav2";
      if (v === "pwr") { A[q].vol = !A[q].vol; w = A[q].vol ? "on" : "off"; } else if (v === "push") {
        if (q === "nav2") { A.nav2.id = !A.nav2.id; toast(A.nav2.id ? "Morse code on: ID on the screen, and you hear the station's letters if it comes in." : "Morse code off."); }
        else { A[q].sq = !A[q].sq; toast(A[q].sq ? "Squelch open: you hear the hiss, and weak stations. SQ stands on the screen." : "Squelch closed: quiet until somebody talks."); }
      } else w = RD.volume(A, q, d);
      if (w) { click("switch"); toast((q === "com1" ? "COM 1 " : "COM 2 ") + w); } stirred();
    } else if (kind === "baro") {
      w = A.baro; q = G5.knob(A, v === "push" ? "push" : "turn", d, function (n) { C.setBaro(A.baro + n); }); if (q === "off") { if (v === "push") toast("The G5 is off, or still starting."); else C.setBaro(A.baro + d); }
      if (v !== "push" && A.baro === w) wound(id, 0, d); stirred(); mapped();
    } else if (kind === "hdg") { if (v === "sync") pushIn(id); A.bug = v === "sync" || v === "push" ? Math.round((A.pos.hdg + 359) % 360) || 360 : (A.bug + d + 359) % 360 + 1; }
    else if (kind === "alt") A.altSel = clamp(v === "push" ? Math.round(AV.altOf(A, A.baro) / 10) * 10 : A.altSel + d, 0, 12000);
    else if (kind === "wheel") { if (!d) return; w = AP.wheel(A, d); A.wheel = (A.wheel || 0) + d; if (w) toast(AP.why(w), true); mapped(); stirred(); }
    else if (kind === "gnx") { if (gpsOn()) GPS.knob(A, m[1], s); if (m[2]) wound(id, m[1] === "in" ? 1 : 0, s); touched(); }
    else if (/^g3x-k/.test(kind)) { if (G3 && A.g3xOk && A.up.g3x > 9) G3.knob(A, kind.slice(5), m[1], s, C.setBaro); if (m[2]) wound(id, m[1] === "in" ? 1 : 0, s); mapped(); }
    else if (kind === "key") A.key = v;
    popText();
  }
  function popText() {
    var o = document.querySelector("#ckpop output"), A = C.A, k = C.pop, w, sp;
    // (the G5's knob does something else now, or the NAV/COM key was pressed: the box follows)
    if (!A.typing && (k === "baro" && g5mode() !== C.popM || k === "com2" && A.gncMode === "NAV" || k === "nav2" && A.gncMode !== "NAV")) return pop(k === "baro" ? k : A.gncMode === "NAV" ? "nav2" : "com2");
    if (o) o.className = A.typing && A.typing.s ? "typed" : A.typing ? "old" : "";
    if (o && A.typing && A.typing.s) o.textContent = A.typing.s + "_" + (NUM[k].u ? (k === "hdg" ? "" : " ") + NUM[k].u : "");
    else if (o && VOL[k]) { w = k === "vol1" ? A.com1 : k === "vol2" ? A.com2 : A.nav2; o.textContent = w.vol === false ? "Off" : w.lv + "%" + (w.sq ? ", squelch open" : w.id ? ", Morse code on" : ""); }
    else if (o && k === "wheel") { w = AP.line(A); o.textContent = !w || !w.lat ? "No mode on" : w.ver === "PIT" ? "PIT " + AP.state(A).ref.toFixed(1) + "\u00b0" : w.ref ? w.ver + " " + w.ref[0] + " " + w.ref[1].toLowerCase() : w.ver; }
    else if (o && k === "baro" && C.popM) { w = C.popM; o.textContent = w === "menu" ? "Menu" : w === "light" ? "Backlight" : w === "hsi" ? "Heading " + AV.hdg3(A.bug) + "\u00b0" : w === "set" ? { hdg: "Heading", alt: "Altitude", pit: "Pitch", crs: "Course" }[G5.state(A).w] + " " + G5.value(A, G5.state(A).w) : "Setup"; }
    else if (o) o.textContent = k === "fob" || k === "flow" ? A.gnx[k].toFixed(1) + " " + NUM[k].u : k === "fcal" ? A.fc.rem.toFixed(1) + " gal" : k === "tank" ? A.fuel.toFixed(1) + " gal" : k === "baro" ? (A.baro / 100).toFixed(2) + " in" : k === "hdg" ? AV.hdg3(A.bug) + "\u00b0" : k === "alt" ? A.altSel + " ft" : AV.mhz(A[k].sby) + (AV.COM[AV.mhz(A[k].sby)] ? "  " + AV.COM[AV.mhz(A[k].sby)][2] : "");
    if (/^(g3x-k|com|nav)/.test(k) && (sp = document.querySelectorAll("#ckpop .ck-twin span"))[2]) {
      if (k[0] === "g") { if (!G3) return; w = G3.roles(A); w = w["p" + k.slice(5)] ? w["p" + k.slice(5)].slice() : [w[k.slice(5)][1], w[k.slice(5)][0], "Push"]; } else w = RD.roles(A, k === "com1" ? 1 : 2);
      [["Outer: ", 0], ["Inner: ", 2]].forEach(function (q, i) { w[i] = q[0] + (w[i] || "nothing now"); if (sp[q[1]].textContent !== w[i]) sp[q[1]].textContent = w[i]; });
      sp = document.querySelector("#ckpop .ck-twin [data-p=push]"); if (sp && k[0] !== "g" && sp.lastChild.textContent !== w[2]) sp.innerHTML = "Push<i>" + esc(w[2]) + "</i>";
    }      // (what they do depends on the page)
    if (k === "key") document.querySelectorAll("#ckpop [data-p]").forEach(function (b) { b.classList.toggle("on", b.dataset.p === (A.key === "START" ? "BOTH" : A.key)); });
  }

  // Fingers and mouse: tap to use, drag to look around, pinch or scroll to zoom. Drag the throttle or the choke to move it.
  // A knob turns under your finger or the mouse: round it, as with the real one, or straight across it (to the right or up: clockwise). Of the ones with
  // two rings, the one you took hold of. The autopilot's wheel rolls up and down. Faster: more
  function grip(h, x, y, t) {
    var k = h && KNOBS[h.id], two = k && P3.KNOB2[h.id], g = two ? ringAt(h, x, y) : "", cx = k && h.x + h.w / 2, cy = k && h.y + h.h / 2, s = k && !(C.fr && C.fr.on) && onScreen(P3.point(surf(h), cx, cy, !two ? h.up : g === "in" ? two[2] : two[1])), r = s ? h.w / 2 * surf(h).s * s[2] : 0;
    if (!(r > (h && (/wheel|vol|pwr/.test(h.id) || C.pop === kindOf(h.id)) ? 8 : C.flat ? 11 : 18))) return null;      // (from far away a drag looks round, unless its box is open)
    if (g === "in") r *= two[0] / (h.w / 2);
    return { k: k, id: h.id, ring: g, x: s[0], y: s[1], r: r, at: [x, y], t: t, sum: 0, v: 0, off: 0, sgn: 1 };
  }
  function twist(K, x, y, t) {
    var a = [K.at[0] - K.x, K.at[1] - K.y], b = [x - K.x, y - K.y], m = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(m[0], m[1]), R = Math.hypot(a[0], a[1]), side = R > 1 ? (a[0] * m[1] - a[1] * m[0]) / R : 0, d, n, ms; if (!l) return;
    if (K.k[0] === "wheel") { K.at = [x, y]; K.sum += m[1]; n = Math.trunc(K.sum / K.k[2]); if (n) { K.sum -= n * K.k[2]; turn("wheel", String(n)); } return; }
    if (!K.way) K.way = R > 0.45 * K.r && Math.abs(side) > 0.7 * l ? "round" : [m[0] / l, m[1] / l, m[0] - m[1] < 0 ? -1 : 1];
    // (a straight swipe that began along the rim and goes on past the knob: it keeps turning the same way)
    else if (K.way === "round") { K.off = Math.max(0, K.off + l - 2 * Math.abs(side)); if (K.off > 30 && Math.hypot(b[0], b[1]) > 1.2 * K.r) K.way = [m[0] / l, m[1] / l, K.sgn]; }
    d = K.way !== "round" ? (m[0] * K.way[0] + m[1] * K.way[1]) * K.way[2] * 0.9 : Math.hypot(b[0], b[1]) < 0.25 * K.r || R < 0.25 * K.r ? 0 : Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]) * 180 / Math.PI;
    ms = Math.max(4, t - K.t); K.v += (Math.abs(d) / ms * 1000 - K.v) * Math.min(1, ms / 80); K.at = [x, y]; K.t = t; if (d) K.sgn = d < 0 ? -1 : 1;
    K.sum += d * (1 + clamp((K.v - 220) / 300, 0, 2)); n = Math.trunc(K.sum / K.k[2]); if (!n) return; K.sum -= n * K.k[2];
    if (!K.ring) turn(K.k[0], String(n * K.k[1])); else for (ms = Math.abs(n); ms > 0; ms--) turn(kindOf(K.id), K.ring + (n > 0 ? "+" : "-"));
  }
  var nearer = noop;
  function pointer(el) {
    var P = {}, start = null, holdT, toeT;
    function n() { return Object.keys(P).length; }
    function cur() { if (C.flat) return C.free2 || (C.free2 = { x: C.cam.x, y: C.cam.y, u: C.cam.u }); return C.free2 || (C.free2 = { eye: C.cam.eye.slice(), yaw: C.cam.yaw, pit: C.cam.pit, tv: C.cam.tv }); }
    el.onpointerdown = function (e) {
      if (filming()) { if (e.button <= 0) C.skip = [e.clientX, e.clientY]; return; }                  // (during a film: a tap goes on to its next part)
      try { el.setPointerCapture(e.pointerId); } catch (err) { /* fine without it */ }
      P[e.pointerId] = [e.clientX, e.clientY]; clearTimeout(holdT); clearTimeout(toeT);
      if (e.button > 0) { start = { x: e.clientX, y: e.clientY, moved: true, lev: null }; return; }                       // (the other mouse buttons only look round)
      if (n() > 1) {
        if (start && start.grip) { start.grip = null; C.drag = false; }
        if (start) { start.moved = true; if (start.key) { keyUp(start.key); start.key = ""; } if (start.gps) GPS.drop(C.A); start.gps = false;
          // (two fingers on a map, or one of them beside it: a small screen isn't big enough for both)
          var F = Object.keys(P).map(function (i) { return P[i]; }), mid = [(F[0][0] + F[1][0]) / 2, (F[0][1] + F[1][1]) / 2], m3 = glass3(mid[0], mid[1]) || glass3(F[0][0], F[0][1]) || glass3(F[1][0], F[1][1]);
          start.two = F.concat([mid]).some(function (q) { return glassAt(q[0], q[1]); }) && GPS.pinch(C.A, 1); if (!start.two && m3 && !(start.g3 && start.g3.map)) start.g3 = G3.under(C.A, m3[0], m3[1], true); start.dead = !!(start.two || start.g3 && start.g3.map); }
        return;
      }
      var h = hitAt(e.clientX, e.clientY); start = { x: e.clientX, y: e.clientY, moved: false, lev: h && (h.id === "throttle" || h.id === "choke") ? h.id : null };
      var on = C.outside ? "" : (big(h) && h) || litAt(e.clientX, e.clientY); if (on && P3.isKey(on.id) && !nameAt(e.clientX, e.clientY)) { start.key = on.id; keyDown(on.id); }
      if (on && !nameAt(e.clientX, e.clientY)) start.grip = grip(on, e.clientX, e.clientY, e.timeStamp);
      // (the GPS's glass: the key under your finger lights up, and lists and the map move with it)
      var at = !start.lev && !start.key && !start.grip && !nameAt(e.clientX, e.clientY) && glassAt(e.clientX, e.clientY);
      if (!at && !start.lev && !start.key && !start.grip && !nameAt(e.clientX, e.clientY) && (start.at3 = glass3(e.clientX, e.clientY))) { G3.press(C.A, h && h.id); start.g3 = G3.under(C.A, start.at3[0], start.at3[1]); if (G3.halt(start.g3)) { start.moved = true; G3.press(C.A, null); } mapped(); }
      if (at) { GPS.press(C.A, h && h.id); start.gps = GPS.grab(C.A, at[0], at[1]); if (start.gps === "stop") { start.moved = true; GPS.press(C.A, null); } if (C.fr && C.fr.on && !GPS.holds(C.A)) start.gps = false; start.at = at; touched(); }      // (the free camera leaves you the lists and the maps)
      if (h && /^trim-(dn|up)$/.test(h.id)) C.press = { d: h.id === "trim-up" ? 1 : -1, t: C.t };
      // (the brake lever: hold it and it brakes for as long as you do; a tap is the parking brake)
      if (h && h.id === "brakelever") toeT = setTimeout(function () { if (C && start && !start.moved) { start.toe = true; buzz(); squeeze(); } }, 250);
      if (h && h.id === "g5-pwr" && C.A.up.g5 >= 1) toeT = setTimeout(function () { if (C && start && !start.moved) toast("Keep holding: after five seconds the G5 goes off."); }, 1300);
      if (h) holdT = setTimeout(function () { if (start && !start.moved && held(h.id)) { start.moved = true; if (start.key) { keyUp(start.key); start.key = ""; } } }, HOLD[h.id] || 1600);
    };
    el.onpointermove = function (e) {
      if (!P[e.pointerId]) { el.style.cursor = hitAt(e.clientX, e.clientY) ? "pointer" : "grab"; return; }
      var o = P[e.pointerId], dx = e.clientX - o[0], dy = e.clientY - o[1];
      if (n() === 1 && start && start.dead) { /* the finger that's left of two on a map: it moves nothing */ }
      else if (n() === 1) {
        if (start && (start.toe || (!start.moved && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 9))) return;
        if (start) { if (!start.moved && start.at) GPS.press(C.A, null); if (!start.moved && start.at3) G3.press(C.A, null); start.moved = true; if (start.key) { keyUp(start.key); start.key = ""; } } C.press = null;
        if (start && start.grip) { settle(); C.drag = true; twist(start.grip, e.clientX, e.clientY, e.timeStamp); P[e.pointerId] = [e.clientX, e.clientY]; return; }
        if (start && start.gps) { var at = glassAt(e.clientX, e.clientY, true); if (at) { GPS.drag(C.A, at[0], at[1], at[0] - start.at[0], at[1] - start.at[1]); start.at = at; } touched(); P[e.pointerId] = [e.clientX, e.clientY]; return; }
        if (start && start.g3) { at = glass3(e.clientX, e.clientY, true); if (at) { G3.drag(C.A, start.g3, at[0] - start.at3[0], at[1] - start.at3[1]); start.at3 = at; } mapped(); P[e.pointerId] = [e.clientX, e.clientY]; return; }
        if (start && start.lev) C.pull = C.pull || step() || true; else settle();        // (a lever's light stays on while you move it)
        if (start && start.lev) { var A = C.A, d = -dy / (C.clr.h * 0.45); if (start.lev === "throttle") { A.thr = clamp(A.thr + d, 0, 1); C.drive = null; } else A.choke = clamp(A.choke - d * 1.5, 0, 1); }
        else if (fly()) { if (C.pop) pop(null); C.fr.drag(C.free2, dx, dy, 2 * C.free2.tv / C.clr.h); }      // (its box would lie on the pad)
        else if (C.flat) { c = cur(); c.x = clamp(c.x - dx / c.u, FV[0], FV[0] + FV[2]); c.y = clamp(c.y - dy / c.u, FV[1], FV[1] + FV[3]); }
        else { var c = cur(), k = 2 * c.tv / C.clr.h; c.yaw = clamp(c.yaw - dx * k, -2.6, 2.6); c.pit = clamp(c.pit + dy * k, -1.45, 1.2); }
      } else {
        var ids = Object.keys(P), q = P[ids[0] == e.pointerId ? ids[1] : ids[0]], d0 = Math.hypot(o[0] - q[0], o[1] - q[1]), d1 = Math.hypot(e.clientX - q[0], e.clientY - q[1]);
        if (start && start.g3 && start.g3.map && G3.pinch(C.A, start.g3, Math.max(20, d1) / Math.max(20, d0))) mapped();
        else if (start && start.two && gpsOn() && GPS.pinch(C.A, Math.max(20, d1) / Math.max(20, d0))) touched();
        else if (fly()) C.fr.pinch(C.free2, Math.max(20, d1) / Math.max(20, d0), dx / 2, dy / 2, 2 * C.free2.tv / C.clr.h, off((e.clientX + q[0]) / 2, (e.clientY + q[1]) / 2));
        else zoomAt((e.clientX + q[0]) / 2, (e.clientY + q[1]) / 2, d1 / Math.max(20, d0));
      }
      P[e.pointerId] = [e.clientX, e.clientY];
    };
    el.onpointerup = el.onpointercancel = function (e) {
      if (C.skip) { var sk = C.skip; C.skip = null; if (e.type === "pointerup" && filmStop() && Math.hypot(sk[0] - e.clientX, sk[1] - e.clientY) < 12) { quietLine(); goStop(C.k + 1); } return; }
      clearTimeout(holdT); clearTimeout(toeT); delete P[e.pointerId];
      if (C.pull) { var same = C.pull === step(); C.pull = null; if (same && C.k < C.stops.length - 1) goStop(C.stops.length - 1); }       // (let go of it: now what it did)
      if (start && start.grip) { if (start.moved) C.drag = false; if (!n()) start.grip = null; }
      if (start && start.key) keyUp(start.key);
      if (start && start.at3 && !n()) { G3.press(C.A, null); if (start.moved && !start.dead) G3.drop(start.g3); mapped(); }
      if (start && start.at && !n()) { GPS.drop(C.A, start.at[0], start.at[1], start.moved && e.type === "pointerup"); touched(); }
      if (start && start.toe) { C.toe = false; start.moved = true; } if (C.press) { if (C.press.ran && start) { start.moved = true; settle(); } C.press = null; } if (e.type === "pointerup" && start && !start.moved && !n()) tap(e.clientX, e.clientY, start.key); if (!n()) start = null;
    };
    el.addEventListener("wheel", function (e) {
      e.preventDefault(); if (filming()) return; var h = hitAt(e.clientX, e.clientY), fr = !!(C.fr && C.fr.on), lev = h && h.v === "throttle", same = e.timeStamp - (C.rolled || -1e9) < 400, r = e.deltaMode ? 33 : 1, dy = (e.deltaY || (e.shiftKey ? e.deltaX : 0)) * r;
      C.rolled = e.timeStamp; if (!same) C.rolls = ""; if (C.rolls === "cam") { roam(e, fr); return; }      // (while it keeps rolling it stays with what it began on: leaning in to a screen doesn't start to zoom its map)
      var at = !lev && glassAt(e.clientX, e.clientY), a3 = !at && !lev && glass3(e.clientX, e.clientY), kn = h && P3.KNOB2[h.id] && (!fr || C.pop && C.pop === kindOf(h.id)) ? kindOf(h.id) : "", on = at ? GPS.aim(C.A, at[0], at[1]) : a3 && G3.under(C.A, a3[0], a3[1], true);
      if (on || kn) {      // (on the glass of the GPS or the G3X: its map closer or further away, its list up and down, also with the free camera's button on. Over a knob with two rings: the one under the mouse turns, a notch at a time. With Shift: always the outer one)
        C.notch = (same ? C.notch || 0 : 0) - dy; var N = Math.abs(C.notch) < 50 ? 0 : C.notch > 0 ? 1 : -1; if (N) C.notch = 0; C.rolls = "on";
        if (!on) { if (N) turn(kn, (e.shiftKey ? "out" : ringAt(h, e.clientX, e.clientY)) + (N > 0 ? "+" : "-")); return; }
        if (e.ctrlKey && Math.abs(dy) < 50) { if (at) GPS.pinch(C.A, Math.exp(-dy * 0.012)); else G3.pinch(C.A, C.pin = same && C.pin && C.pin.map === on.map ? C.pin : on, Math.exp(-dy * 0.012)); }      // (two fingers on a touchpad come in like this)
        else if (at) GPS.wheel(C.A, at[0], at[1], N, dy * Math.min(1.2, GPS.W / gpsNear())); else G3.wheel(C.A, a3[0], a3[1], N, dy * Math.min(1.5, P3.SCREENS[0].w / howNear(P3.SCREENS[0])));
        if (at) touched(); else mapped(); return;
      }
      var k = h && KNOBS[h.id] ? KNOBS[h.id][0] : "", d = e.deltaY < 0 ? 1 : -1;
      if (fr && !(k && C.pop === k)) { roam(e, fr); return; }      // (the free camera's button is on: the wheel flies, unless that knob's box is open)
      if (h && h.id === "throttle") { C.A.thr = clamp(C.A.thr + d * 0.01, 0, 1); C.drive = null; }
      else if (k) {
        C.notch = (same ? C.notch || 0 : 0) - dy; if (Math.abs(C.notch) < 50) return; d = C.notch > 0 ? 1 : -1; C.notch = 0;
        C.run = e.timeStamp - (C.ran1 || -1e9) < 90 && C.runs === d ? (C.run || 0) + 1 : 0; C.ran1 = e.timeStamp; C.runs = d;
        turn(k, String(k === "alt" ? d * 100 : k === "hdg" && C.run > 2 ? 5 * d : k === "wheel" ? -d : d)); if (k === "hdg" && turning(k)) settle();
      } else roam(e, fr);
    }, { passive: false });
    function roam(e, fr) { C.rolls = "cam"; if (!fr) zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.0015)); else if (fly()) C.fr.wheel(C.free2, e, off(e.clientX, e.clientY)); }      // (the camera itself)
    el.addEventListener("contextmenu", function (e) { if (C && C.fr && C.fr.on) e.preventDefault(); });
    function off(px, py) { var r = C.clr; return [(px - r.x - r.w / 2) * 2 / r.h * C.free2.tv, (r.y + r.h / 2 - py) * 2 / r.h * C.free2.tv]; }      // (from the picture's middle, right and up, as tangents)
    nearer = function (px, py, f) { var n = 0, me = C; f = Math.pow(clamp(f, 1.3, 2.6), 1 / 12); (function go() { if (C !== me || n++ >= 12) return; zoomAt(px, py, f); requestAnimationFrame(go); })(); };
    // Zoom on the spot under the fingers. All the way out goes back to your seat.
    function zoomAt(px, py, f) {
      settle(); if (C.flat) return flatZoom(cur(), px, py, f);
      var c = cur(), r = C.clr, t0 = c.tv, t1 = clamp(t0 / f, 0.035, 0.85), ox = (px - r.x - r.w / 2) * 2 / r.h, oy = (py - r.y - r.h / 2) * 2 / r.h;
      if (f < 1 && t0 / f > 0.86 && C.view !== "all") return setView("all");
      c.yaw += Math.atan(ox * t0) - Math.atan(ox * t1); c.pit -= Math.atan(oy * t0) - Math.atan(oy * t1); c.tv = t1;
    }
  }

  /* ---------------- only the screens: the panel from straight ahead ---------------- */

  // The eye is 60 feet out, so that nothing leans: then all that's tapped, turned and lit works as it does in the cabin. x, y: the spot of the panel in the middle, u: pixels for each of its units
  var FV = [140, 58, 1652, 926], BACK = 60;
  function flatSpot(v) {
    var r = Array.isArray(v) ? v : FV, c = C.clr, m = r[5], x = r[0] + r[2] / 2, y = r[1] + r[3] / 2, u = 0.985 * Math.min(c.w / r[2], c.h / r[3]);
    if (m) { x = onto(x, c.w / 2 / u, m[0], m[2]); y = onto(y, c.h / 2 / u, m[1], m[3]); } return { x: x, y: y, u: u };
  }
  function flatCam(dt) {
    var w = C.free2 || flatSpot((C.near && around(C.near)) || (C.view === "all" ? FV : VIEWS[C.view])), c = C.cam, f = !c || C.free2 ? 1 : 1 - Math.exp(-dt / 0.16), m;
    if (!c) c = C.cam = { x: w.x, y: w.y, u: w.u }; m = Math.abs(w.x - c.x) + Math.abs(w.y - c.y) + Math.abs(w.u / c.u - 1) * 300; if (m < 0.4) f = 1;
    c.x += (w.x - c.x) * f; c.y += (w.y - c.y) * f; c.u *= Math.pow(w.u / c.u, f); c.eye = P3.point(P3.FACE, c.x, c.y, BACK / P3.FACE.s); c.tv = C.clr.h / 2 * P3.FACE.s / (BACK * c.u);
    C.moving = m > 0; C.motion = C.free2 ? 0 : m / 300;
  }
  function flatZoom(c, px, py, f) {
    var r = C.clr, all = flatSpot(FV).u, u = clamp(c.u * f, all, 9), ox = px - r.x - r.w / 2, oy = py - r.y - r.h / 2; if (f < 1 && c.u * f < all * 1.04) return setView("all");
    c.x = clamp(c.x + ox / c.u - ox / u, FV[0], FV[0] + FV[2]); c.y = clamp(c.y + oy / c.u - oy / u, FV[1], FV[1] + FV[3]); c.u = u;
  }
  var SHEET = null, KNOBART = {}, PXS = [192, 256, 384, 512, 640, 800, 1024, 1280, 1600, 2048];
  // A knob, seen from the front: its grooved rim (it turns), then its cap with the light on it (that stays)
  function knobArt(k, r, rim) {
    if (KNOBART[k]) return KNOBART[k]; var z = 5, R = r * z, W = Math.ceil(R * 2 + 12), a = document.createElement("canvas"), q = a.getContext("2d"), i, n = rim, b, G; a.width = a.height = W; q.translate(W / 2, W / 2);
    G = q.createRadialGradient(0, 0, R * 0.6, 0, 0, R); G.addColorStop(0, "#2a2e33"); G.addColorStop(0.86, "#3c4248"); G.addColorStop(1, "#15181b"); q.fillStyle = G; q.beginPath(); q.arc(0, 0, R, 0, 7); q.fill();
    for (i = 0; i < n; i++) { b = i * 2 * Math.PI / n; q.beginPath(); q.moveTo(Math.cos(b) * R * 0.84, Math.sin(b) * R * 0.84); q.lineTo(Math.cos(b) * R * 0.985, Math.sin(b) * R * 0.985); q.strokeStyle = "rgba(0,0,0,.75)"; q.lineWidth = z * 0.9; q.stroke(); }
    q.beginPath(); q.moveTo(0, -R * 0.8); q.lineTo(0, -R * 0.56); q.strokeStyle = "rgba(225,232,238,.55)"; q.lineWidth = z * 1.1; q.lineCap = "round"; q.stroke();
    return KNOBART[k] = a;
  }
  function knobAt(k, x, y, r, rim, ang, p) {
    var a = knobArt(k, r, rim), R = r * (1 - 0.05 * Math.max(0, p || 0)), G; g.save(); g.translate(x, y); g.fillStyle = "rgba(0,0,0,.45)"; g.beginPath(); g.arc(1.2, 2.6, R * 1.05, 0, 7); g.fill();
    g.save(); g.rotate((ang || 0) * Math.PI / 180); g.drawImage(a, -R - 1.2, -R - 1.2, 2 * R + 2.4, 2 * R + 2.4); g.restore();
    G = g.createLinearGradient(-R * 0.6, -R * 0.8, R * 0.5, R * 0.8); G.addColorStop(0, "rgba(255,255,255,.17)"); G.addColorStop(0.5, "rgba(255,255,255,0)"); G.addColorStop(1, "rgba(0,0,0,.28)"); g.fillStyle = G; g.beginPath(); g.arc(0, 0, R, 0, 7); g.fill(); g.restore();
  }
  function drawFlat() {
    var A = C.A, c = C.cam, r = C.clr, now = performance.now(), dpr = C.dpr, K = A.kt || {}, due = now - (C.scrT || 0) > 88, X = r.x + r.w / 2 - c.x * c.u, Y = r.y + r.h / 2 - c.y * c.u, lit = " " + A.ap + " ";
    if (!SHEET || SHEET.tail !== C.plane.tail) { SHEET = P3.paintFace(C.plane.tail, true, window.innerWidth < 700 ? 1.5 : 2).c; SHEET.tail = C.plane.tail; }
    P3.ease(A, Math.min(0.1, (now - (C.easeT || now)) / 1000) || 0.0001); C.easeT = now; g.fillStyle = "#0c0f12"; g.fillRect(0, 0, C.W, C.H);
    g.save(); g.beginPath(); g.rect(0, r.y - 4, r.w + (r.w < C.W ? 8 : 0), r.full + 8); g.clip(); g.translate(X, Y); g.scale(c.u, c.u); g.imageSmoothingQuality = "high"; g.drawImage(SHEET, -130, -40, 2260, 1290);
    P3.SCREENS.forEach(function (s) {
      var px = s.r[2] * c.u * dpr * 1.02, z = 0, touch3 = s.id === "gnx" ? A.touch : s.id === "g3x" ? A.touch3 : A.touch2; while (z < PXS.length - 1 && PXS[z] < px) z++; if (s.flv !== undefined && C.moving && !C.first) z = Math.max(z, s.flv);
      if (!C.painted || !s.c || s.c.width !== PXS[z] || touch3 > now || due) { P3.paintScreen(s, A, PXS[z]); s.flv = z; } g.drawImage(s.c, s.r[0], s.r[1], s.r[2], s.r[3]);
    });
    C.painted = true; if (due) C.scrT = now;
    // (a key that's pressed goes in: a little smaller and darker. Those of the autopilot that are on have their light on)
    C.hits.forEach(function (h) {
      if (!P3.isKey(h.id)) return; var p = P3.pushed(A, h.id), kx = SHEET.width / 2260, ky = SHEET.height / 1290, m = 0.045 * Math.max(0, p), on = h.id.slice(0, 3) === "ap-" && lit.indexOf(" " + h.id.slice(3) + " ") >= 0;
      if (p > 0.02) { g.fillStyle = "#050607"; g.fillRect(h.x, h.y, h.w, h.h); g.drawImage(SHEET, (h.x + 130) * kx, (h.y + 40) * ky, h.w * kx, h.h * ky, h.x + h.w * m, h.y + h.h * m, h.w * (1 - 2 * m), h.h * (1 - 2 * m)); g.fillStyle = "rgba(0,0,0," + 0.3 * p + ")"; g.fillRect(h.x, h.y, h.w, h.h); }
      if (on) { g.save(); g.shadowColor = "#eef6ff"; g.shadowBlur = 9 * c.u * dpr; g.strokeStyle = "#f4f9ff"; g.lineWidth = 2.6; AV.rr(g, h.x + 1.6, h.y + 1.6, h.w - 3.2, h.h - 3.2, 5); g.stroke(); g.restore(); }
    });
    function t(id) { return K[id] || [0, 0]; } function two(id, k, x, y, a, b) { knobAt(k + "o", x, y, a, 44, t(id)[0]); knobAt(k + "i", x, y, b, 30, t(id)[1], P3.pushed(A, id)); }
    two("g3x-kl", "3", 241.6, 923, 26, 17.5); two("g3x-kr", "3", 1040, 920, 26, 17.5); two("gnx-knob", "r", 1745, 821.7, 29, 17.6); two("gnc-tune", "r", 1739.7, 630.3, 29, 17.6); two("gtr-tune", "r", 1737, 951.7, 29, 17.6);
    knobAt("s", 1463, 471, 18.6, 30, A.baro * 7 + t("baro-knob")[0], P3.pushed(A, "baro-knob")); knobAt("h", 654.6, 137.8, 25.5, 24, A.bug * 4, P3.pushed(A, "hdg-knob")); knobAt("h", 1072.4, 136, 25.5, 24, A.altSel * 0.12, P3.pushed(A, "alt-knob"));
    [["gtr-pwr", 1243, 938.7, A.com1], ["gnc-pwr", 1255.7, 554.3, A.com2], ["gnc-nvol", 1254.7, 635, A.nav2]].forEach(function (q) { knobAt("v", q[1], q[2], 15.5, 26, q[3].vol === false ? -160 : q[3].lv * 2.7 - 135, P3.pushed(A, q[0])); });
    knobAt("b", 1642, 444, 29, 36, 0);      // (the air brake: only its look)
    // the autopilot's wheel: its ridges go up and down
    var wx = 931, wy = 119, ww = 26, wh = 92, i, a, G = g.createLinearGradient(0, wy, 0, wy + wh); G.addColorStop(0, "#08090a"); G.addColorStop(0.5, "#4a5158"); G.addColorStop(1, "#08090a"); g.fillStyle = G; AV.rr(g, wx, wy, ww, wh, 5); g.fill();
    for (i = -9; i <= 9; i++) { a = (i * 11 - ((A.wheel || 0) * 9) % 11) * Math.PI / 180; if (Math.abs(a) < 1.5) { g.fillStyle = "rgba(0,0,0," + (0.3 + 0.5 * Math.cos(a)) + ")"; g.fillRect(wx + 2, wy + wh / 2 + Math.sin(a) * wh * 0.47 - 1, ww - 4, 2.4 * Math.cos(a)); } }
    g.restore();
  }

  /* ---------------- where things are on the screen ---------------- */

  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function len(a) { return Math.sqrt(dot(a, a)); }
  // The way you're looking: ahead, right and up, as directions in the airplane
  function gaze() { if (C.flat) { var F = P3.FACE; return { f: [-F.n[0], -F.n[1], -F.n[2]], r: F.r, u: [-F.d[0], -F.d[1], -F.d[2]] }; } var c = C.cam, cp = Math.cos(c.pit), sp = Math.sin(c.pit), cy = Math.cos(c.yaw), sy = Math.sin(c.yaw); return { f: [cy * cp, sp, sy * cp], r: [-sy, 0, cy], u: [-cy * sp, cp, -sy * sp] }; }
  function ray(px, py) {
    var q = gaze(), r = C.clr, x = (px - r.x - r.w / 2) * 2 / r.h * C.cam.tv, y = -(py - r.y - r.h / 2) * 2 / r.h * C.cam.tv;
    return [0, 1, 2].map(function (i) { return q.f[i] + q.r[i] * x + q.u[i] * y; });
  }
  // A point in the cabin -> [x, y on the screen, how many pixels a foot is there], or null behind you
  function onScreen(p) {
    var q = gaze(), d = sub(p, C.cam.eye), z = dot(d, q.f), r = C.clr; if (z < 0.05) return null;
    var k = r.h / 2 / C.cam.tv / z; return [r.x + r.w / 2 + dot(d, q.r) * k, r.y + r.h / 2 - dot(d, q.u) * k, k];
  }
  function allHits() { var l = C.hits; P3.SCREENS.forEach(function (s) { if (s.hits) l = l.concat(s.hits); }); return l; }
  function surf(h) { return h.f ? P3.CONS : P3.FACE; }
  // Where a line of sight meets the panel (or the console) up at height h: [x, y] in panel units, and how far away
  function meet(P, d, h) {
    var o = P3.point(P, P.x0, P.y0, h), k = dot(d, P.n); if (k > -1e-4) return null;
    var t = dot(sub(o, C.cam.eye), P.n) / k, q = [0, 1, 2].map(function (i) { return C.cam.eye[i] + d[i] * t - o[i]; });
    return t > 0 ? [P.x0 + dot(q, P.r) / P.s, P.y0 + dot(q, P.d) / P.s, t] : null;
  }
  // Looking at the console behind the throttle and the choke? (They turn see-through then, and what you tap is what's behind them.)
  function behind() { var v = VIEWS[C.view]; return !!(v && v[4]) && !(C.free2 && C.free2.fly); }
  function leverAt(k) { var Sc = Scn(); return Sc && Sc.lever ? Sc.lever(k, C.A) : null; }
  // Is your eye in the cabin? (A step can look at the tail or the flaperons from outside: a tap there doesn't work the levers behind the skin.)
  function aboard() { var S = Scn(); return C.flat || !S || !S.aboard || !!S.aboard(C.cam.eye); }
  function hitAt(px, py) {
    if (filming() || !C || !C.cam || !C.clr || C.outside || !aboard()) return null;
    var d = ray(px, py), best = null, size = 1e12, seen = {}, far = 1e9, near = gpsNear(), near3 = howNear(P3.SCREENS[0]);
    LEVERS.forEach(function (l) {
      if (C.flat || behind()) return;
      var L = leverAt(l[1]), s = L && onScreen(L.p), q = s ? Math.hypot(s[0] - px, s[1] - py) : 1e9, R = s ? Math.max(20, L.r * s[2]) : 1;
      if (q < R && q / R < far) { far = q / R; best = { id: l[0], px: 99, v: l[0] }; }
    });
    // (a number on the flap lever's label, once you're close enough to read it: the lever goes there)
    if (!C.flat && !behind() && Scn() && Scn().flapMark) [0, 1, 2, 3, 4, 5].forEach(function (n) {
      var s = onScreen(Scn().flapMark(n % 3, n < 3 ? -1 : 1)), R = s ? s[2] * 0.055 : 0, q = s ? Math.hypot(s[0] - px, s[1] - py) : 1e9;
      if (R > 9 && q < Math.max(14, R) && q / R < far) { far = q / R; best = { id: "flaps-" + n % 3, px: 99, v: "c-flaps" }; }
    });
    if (best) return best;
    allHits().forEach(function (h) {
      if (h.look && !TAP[h.id] || touch(h.id) && !(h.id.slice(0, 3) === "g3m" ? near3 : near) && C.hi.indexOf(h.id) < 0) return;
      var key = (h.f || 0) + "/" + h.up, m = key in seen ? seen[key] : (seen[key] = meet(surf(h), d, h.up)); if (!m) return;
      var u = C.clr.h / 2 / C.cam.tv / m[2] * surf(h).s, q = h.w * u < 60 ? 7 / u : 0;             // u: pixels for each panel unit
      // (a little outside a small part still counts, but less than being on the one next to it)
      var e = Math.max(h.x - m[0], m[0] - h.x - h.w, h.y - m[1], m[1] - h.y - h.h, 0), z = h.w * h.h * (e ? 1 + 2 * e / q : 1);
      if (P3.KNOB2[h.id] && e < 1.2 * h.w && ringAt(h, px, py) === "in") e = z = 0;                    // (the inner knob of the two sticks far out: from the side you see it beside its foot)
      if (P3.BODY[h.id] && e && e < 3 * h.w && onSide(h, d)) e = z = 0;                                     // (and a knob's side is the knob too)
      if (e <= q && z <= size) { best = h; size = z; h.px = Math.min(h.w, h.h) * u; }
    });
    return best;
  }
  // The GPS (gps.js) is a touch screen: its keys, lists and map answer to your finger once you're close to it. From further away a tap leans in
  function touch(id) { return /^gp-|^gx-xpdr$|^g3m-/.test(id); }
  function gpsOn() { return !!GPS && !!C && AV.gnxPage(C.A) === "home"; }
  function gpsScreen() { return P3.SCREENS.filter(function (s) { return s.id === "gnx"; })[0]; }
  function gpsNear() { return gpsOn() ? howNear(gpsScreen()) : 0; }
  function howNear(s) {
    if (!C || !C.cam || !C.clr || C.outside || !aboard()) return 0;
    var r = s.r, p = s.hits && s.hits.length && onScreen(P3.point(P3.FACE, r[0] + r[2] / 2, r[1] + r[3] / 2, s.hits[0].up)), w = p ? p[2] * P3.FACE.s * r[2] : 0;
    return w > 0.42 * C.clr.w || w > (C.flat ? 330 : 480) ? w : 0;                                   // (how wide it is on your screen, in pixels)
  }
  // Where on its glass that is, in its own dots, or null (on: also beside it, for a finger that slid off)
  function glassAt(px, py, on) {
    if (!gpsNear()) return null;
    var s = gpsScreen(), r = s.r, m = meet(P3.FACE, ray(px, py), s.hits[0].up), u, v; if (!m) return null;
    u = (m[0] - r[0]) / r[2]; v = (m[1] - r[1]) / r[3]; return on || (u >= 0 && u <= 1 && v >= 0 && v <= 1) ? [u * GPS.W, v * GPS.H] : null;
  }
  // The same for the G3X (g3x.js). Without a spot: is it on, and are you close to it?
  function glass3(px, py, on) {
    var s = P3.SCREENS[0], r = s.r, m, u, v; if (!G3 || !C || C.A.up.g3x < 9 || !C.A.g3xOk || !howNear(s)) return null; if (px === undefined) return true;
    m = meet(P3.FACE, ray(px, py), s.hits[0].up); if (!m) return null; u = (m[0] - r[0]) / r[2]; v = (m[1] - r[1]) / r[3]; return on || (u >= 0 && u <= 1 && v >= 0 && v <= 1) ? [u * s.w, v * s.h] : null;
  }
  function mapped() { C.A.touch3 = performance.now() + 500; }
  function touched() { C.A.touch = performance.now() + 900; }      // (scene.js draws it at full speed for that long)
  // The name on a part's light, there
  function nameAt(px, py) { return C.tagA > 0.5 && (C.tagged || []).filter(function (q) { return px > q[0] - 5 && px < q[2] + 5 && py > q[1] - 5 && py < q[3] + 5; })[0]; }
  // Big enough to use from here? (A number that only opens its box for typing doesn't need to be as big as a button.)
  function big(h) { return !!h && h.px >= (TAP[h.id] ? 9 : 15); }
  // The part that's lit right beside there, however small it is from here
  function litAt(px, py) {
    var R = 26, lit = null; if (!(step() || C.flat) || !aboard()) return null;
    allHits().forEach(function (q) {
      if ((q.look && !TAP[q.id]) || C.hi.indexOf(q.id) < 0) return;
      var s = onScreen(P3.point(surf(q), q.x + q.w / 2, q.y + q.h / 2, q.up)), e = s ? Math.hypot(s[0] - px, s[1] - py) : 1e9; if (e < R) { R = e; lit = q; }
    });
    return lit;
  }
  // (down: the push button that went in under this finger)
  function tap(px, py, down) {
    var h = hitAt(px, py), v = null, a = 1e12, d = ray(px, py), p = step(), tag = nameAt(px, py), lit, at;
    if (C.outside) return;
    // a tap on a part's name is a tap on the part; so is one right beside a part that's lit
    if (tag) { if (!act(tag[5] === "c-flaps" ? "flaplever" : tag[5]) && VIEWS[tag[5]] && tag[5] !== C.view) setView(tag[5]); return; }
    if (!aboard()) return;
    lit = big(h) ? h : litAt(px, py);
    if (h && turning(TAP[h.id])) { act(h.id); return; }
    if (lit && KNOBS[lit.id] && turning(KNOBS[lit.id][0]) && !grip(lit, px, py, 0)) { goStop(C.stops.length - 1); return; }
    if (down) { act(down, true); return; }
    if (lit) { if (lit.id === "gp-map" && (at = glassAt(px, py))) { GPS.tapAt(C.A, at[0], at[1]); touched(); settle(); } else if (/^g3m-(map$|mm~)/.test(lit.id) && (at = glass3(px, py))) { G3.tap(C.A, at[0], at[1]); mapped(); settle(); } else act(lit.id); return; }
    var flying = C.fr && C.fr.on; at = h && surf(h) ? meet(surf(h), d, h.up) : null;
    // too small to use from here (or nothing there): lean in to the part it's on
    (C.flat ? [Object.keys(FLAT)] : [["g3x", "g5", "gmc", "gnc", "gnx", "gtr", "abrk", "trim"], ["master", "switches"]]).forEach(function (list, n) {
      var m = meet(n ? P3.CONS : P3.FACE, d, 10); if (!m) return;
      list.forEach(function (k) { var r = VIEWS[k]; if (m[0] >= r[0] && m[0] <= r[0] + r[2] && m[1] >= r[1] && m[1] <= r[1] + r[3] && r[2] * r[3] < a) { v = k; a = r[2] * r[3]; if (flying) at = at || m; } });
    });
    // (the free camera stays yours: it only goes closer to the part you tapped, half of the way or a little more)
    if (flying) { a = at ? at[2] * len(d) : 0; if (a > 0.6 && fly()) C.fr.go(d.map(function (n) { return n / len(d); }), (a - 0.4) * 0.6); return; }
    if (h && h.v) v = h.v;
    if (!C.flat && v === "g3x" && C.view.slice(0, 3) === "g3x" && C.view !== "g3xr" && C.A.split && (at = glass3(px, py)) && at[0] > 742 && at[1] < 750 && h && h.px > 3) { setView("g3xr"); return; }      // (its pages: closer to those first)
    if (C.view === "g3xr" && v === "g3x") v = "g3xr";
    if (p && p.spin && v !== C.view && C.motion > 0.2) return;
    if (v && v === C.view && h && !h.look && h.px > 5) nearer(px, py, 27 / h.px);                                       // (already there and still too small for a finger, as on a phone: closer to that spot)
    else if (v && v !== C.view) setView(v); else if (v && p) { if (C.free2) goStop(C.k); } else if (v && (C.free2 || C.near)) setView(C.view);      // (a miss during a step: stay close)
  }

  /* ---------------- each frame ---------------- */

  function loop(now) {
    if (!C) return;
    C.raf = requestAnimationFrame(loop);
    var dt = C.last ? Math.min(0.5, (now - C.last) / 1000) : 0; C.last = now;
    advance(dt);
    if (!C || document.hidden || (C.outside && !C.veil)) return;
    draw();
  }

  function advance(dt) {
    C.t += dt; camera(dt); filmStep(dt);
    var A = C.A, p = step(), i, n = Math.max(1, Math.ceil(dt / 0.1));
    // (a step with a long wait for the engine: the time runs as much faster as the step says when the wait begins, till it's over)
    if (p && p.quick) { i = p.quick(A); C.quick = i ? C.quick || i : 0; C.fast = C.quick || 1; }
    for (i = 0; i < n; i++) { AV.tick(A, dt / n, C.fast); if (p && p.warm && C.quick) A.eng.warm = Math.min(120, A.eng.warm + dt / n * C.fast); if (!C.flat) roll(dt / n); }
    if (C.bench) C.bench.tick(dt); if (!C) return;
    listen(); radioSound();
    if (C.atis && C.t - C.atis.t > 14) C.heard = true;
    if (C.capEnd && C.t > C.capEnd) { $("ckcap").className = ""; C.capEnd = 0; }
    if (C.press && C.t - C.press.t > 0.35) { C.press.ran = true; A.tk = C.press.d; A.trim = clamp(A.trim + dt * 0.4 * A.tk, -1, 1); C.tkT = C.t + 0.1; }
    if (A.tk && C.t > C.tkT) A.tk = 0;
    if (C.turnTo && C.motion < 0.05 && C.k === C.stops.length - 1) {                 // ("Do it for me": the heading knob turns there, the short way)
      i = (C.turnTo - A.bug + 540) % 360 - 180; C.turned = (C.turned || 0) + dt * 110; n = Math.min(Math.abs(i), Math.floor(C.turned)); C.turned -= Math.floor(C.turned); C.spun = C.t;
      A.bug = (A.bug + (i < 0 ? -n : n) + 359) % 360 + 1; if (n === Math.abs(i)) C.turnTo = 0;
    }
    A.hand = C.toe ? 0.7 : 0;                                                      // (the brake lever, while you hold Brakes)
    A.see = clamp((A.see || 0) + (behind() ? 2.5 : -2.5) * dt, 0, 1);
    A.demo = C.flat || VIEWS[C.view] || !Scn() || !Scn().spotAt ? null : (Scn().spotAt(C.view) || {}).demo;      // (the pedals show how they're moved, and the sticks, with the flaperons and the elevator)
    if (!C.flat) engineWords(dt);
    C.lookT += dt;
    if (p) tellNow(p);
    if (!C.outside && C.k < C.stops.length - 1 && C.motion < 0.05 && !C.pull) { C.held += dt; if ((C.stops[C.k].film && C.scene ? !!C.film && C.film.part === C.stops[C.k].film[1] && C.film.over : C.held > (C.stops[C.k].s || 1.3)) && !telling() && !untold()) goStop(C.k + 1); }
    if (p) {
      // (something has to be put right first, like a breaker that's out: the light goes there till it is)
      // (or a tap on the screen has brought up something else to look at: the camera goes there, also if you've moved it by hand meanwhile)
      if (p.mend || p.part) {
        var fm = p.mend && p.mend(A), fx = fm || (p.part && p.part(A)), fk = fx ? fx.hi[0] : "";
        if (fk !== C.fix) { var to = fm || C.mend || C.k === C.stops.length - 1; C.fix = fk; C.mend = fm ? fk : ""; i = C.stops.length - 1; C.stops[i] = fx || { view: p.view, hi: p.hi, tag: p.tag, near: p.near }; if (to) goStop(i); }
      }
      if (p.live && $("ck-live")) { var s = p.live(A, C); if (s !== C.liveS) { C.liveS = s; $("ck-live").textContent = s; } if (!$("ck-live").textContent) $("ck-live").textContent = s; }
      ready();
      // (it was right when you got here, and now you've changed it: then it's a step to do like any other)
      if (!C.was || p.ok(A, C) || C.drag || C.pull || C.toe) C.off = 0;
      else if ((C.off = (C.off || 0) + dt) > 0.3) { var y = app.scrollTop; C.was = false; C.off = 0; panel(); app.scrollTop = y; }
      // (not while you're still moving a lever: what's under your finger stays there)
      var pulling = C.drag || C.pull, is = p.ok && p.ok(A, C);
      if (p.ok && !p.hold && !C.was && !C.okT && is && !pulling) C.okT = C.t + 0.9;
      else if (p.ok && !p.hold && C.okT && (!is || pulling)) C.okT = 0;
      if (C.okT && (telling() || (p.taxi && untold()))) C.okT = Math.max(C.okT, C.t + 0.4);
      if (C.okT && C.bonus) C.okT = Math.max(C.okT, C.t + 0.4);
      C.good = !!C.okT || !!((p.hold || pulling) && is);                             // (then the light turns green)
      $("ckp").classList.toggle("good", C.good);
      // running up to where you should stop by hand: not at twelve times the speed
      if (C.fast > 1 && p.taxi && !C.drive && C.v > 1 && C.marks[p.taxi] - C.s < 200) { C.fast = 1; $("ck-fast").textContent = "Faster: 1\u00d7"; toast("Nearly there: back to normal speed.", false, 2000); }
      // (it moved on by itself: you may still be tapping the brakes, or about to press again)
      if (C.okT && C.t > C.okT) next(p.lev && p.lev.indexOf("b") >= 0 ? 1200 : 800);
    }
    if (!C) return;
    syncLevers();
    var Sc = Scn();
    if (C.scene && Sc.rideTo) {
      var q = Sc.rideTo({ s: C.s, now: C.last, av: A, cab: C.cam || { eye: PILOT, yaw: 0, pit: 0, tv: 0.6 }, film: C.film && !C.outside ? C.film.now : null, clear: C.clr, view: C.outside ? "chase" : "pilot", calm: !C.moving && !C.drag && !(C.t - C.spun < 0.4) && !C.pull && !A.demo && !busyKeys(), stop: p && p.taxi ? C.marks[p.taxi] : C.free ? C.limit : 0 });
      if (q) { A.pos.x = q.x; A.pos.y = q.y; var dh = (q.hdg - A.pos.hdg + 540) % 360 - 180; A.pos.hdg = (A.pos.hdg + dh * (1 - Math.exp(-dt * 6)) + 360) % 360; if (dt > 0) C.turn = (C.turn || 0) + (dh * 6 - (C.turn || 0)) * Math.min(1, dt * 2); }
    } else if (!C.flat) Snd().engine(A.eng.rpm < 60 ? 0 : 0.2 + 0.8 * (A.eng.rpm - 1400) / 4100, A.eng.on);
  }

  // What a student would want to know when the engine doesn't do what they expect
  function engineWords(dt) {
    var A = C.A, e = A.eng;
    if (e.on) C.ran = true;
    if (A.key === "START") {
      C.crank = (C.crank || 0) + dt; if (C.told || C.crank < 2.6) return;
      C.told = true;
      if (e.on) toast("It's running: let go of START.");
      else if (A.power) toast(!A.valve ? "It turns but won't fire: the fuel valve is closed." : A.thr >= 0.45 ? "It turns but won't fire: the throttle is too far open." : e.oilt <= 100 && A.choke <= 0.3 ? "It turns but won't fire: a cold engine needs the choke." : "It turns but won't fire yet.", true);
      else toast(A.bat ? "Nothing happens: the BAT 30 breaker is out." : "Nothing happens: the master is off.", true);
    } else if (C.ran && !e.on) { C.ran = false; toast(!A.valve ? "The engine quit: the fuel valve is closed. Open it, then key to START." : "The engine is off. To run it again: key to BOTH, then START.", true); }
  }

  // Rolling along the taxi line: the throttle pulls, the brakes hold, and you stop where your clearance ends.
  function roll(dt) {
    // (while you look down final it stands still, whatever the throttle does)
    var A = C.A, held = A.brake || C.toe || !!(step() && step().look), want = held ? 0 : A.eng.rpm < 1800 ? clamp((A.eng.rpm - 1700) / 100 * 18, 0, 18) : clamp(18 + (A.eng.rpm - 1800) / 400 * 16, 18, 34), lim = C.limit;
    if (C.drive) {
      var m = C.marks[C.drive], left = m - 12 - C.s;
      if (!A.eng.on) { A.bat = A.valve = true; A.key = "BOTH"; A.eng.on = C.ran = true; A.eng.rpm = 1500; toast("The engine wasn't running: started again for you."); }
      if (left <= 0 || m > lim + 1) { if (m > lim + 1) toast("You don't have a clearance for that yet.", true); C.drive = null; A.thr = 0.04; A.brake = true; C.v = 0; }
      else { A.brake = false; var sp = Math.min(27, 4 + left * 0.25); A.thr += (clamp(0.055 + sp * 0.0008, 0.05, 0.075) - A.thr) * (1 - Math.exp(-dt * 2)); want = sp; }
    }
    C.v += (want - C.v) * (1 - Math.exp(-dt / (want < C.v ? (held ? 0.7 : 2.6) : 2.2)));
    if (C.v < 0.15 && want === 0) C.v = 0;
    C.s += C.v * dt * C.fast;
    if (C.s > lim) {
      C.s = lim;
      if (C.v > 1) toast(lim === 0 ? "Hold it: not yet. Finish the checks before taxiing first. Brakes." : !C.cleared ? "Stop here. The tower can see you now: call Ground before you go on." : C.cleared === "hold" ? "Stop! That's the hold short line. Tower has to clear you across." : "That's the spot. Brakes on.", C.cleared !== "lined");
      C.v = 0;
    }
    A.gs = C.v / 1.688;
  }

  // A close-up of the parts lit now, with a little of the panel round them
  function around(ids) {
    var f = null, b = null, on = null;
    allHits().forEach(function (h) {
      if (ids.indexOf(h.id) < 0 || (f !== null && (h.f || 0) !== f)) return;
      f = h.f || 0; b = b ? [Math.min(b[0], h.x), Math.min(b[1], h.y), Math.max(b[2], h.x + h.w), Math.max(b[3], h.y + h.h)] : [h.x, h.y, h.x + h.w, h.y + h.h];
    });
    if (!b) return null;
    var w = b[2] - b[0], h = b[3] - b[1], m = clamp(0.75 * Math.min(w, h), f ? 105 : 90, 125);
    P3.SCREENS.forEach(function (s) { var r = s.r, x = b[0] + w / 2, y = b[1] + h / 2; if (!f && x > r[0] && x < r[0] + r[2] && y > r[1] && y < r[1] + r[3]) on = r; });
    return [b[0] - m, b[1] - m, w + 2 * m, h + 2 * m, f, on];
  }
  // Where a close-up looks, one way (across or down): x its part's middle, r how far you see each way, a and w the screen it's on. As much of the screen as fits, with the part still well inside the picture
  function onto(x, r, a, w) { var e = 45, to = 2 * r > w + 2 * e ? a + w / 2 : clamp(x, a - e + r, a + w + e - r); return clamp(to, x - 0.55 * r, x + 0.55 * r); }
  // A place to look from: one of ours, or one of the walk-around's (scene.js)
  function viewOf(v) { var Sc = Scn(), w = VIEWS[v] || (Sc && Sc.spotAt && Sc.spotAt(v)); return w || VIEWS.all; }
  // Where a view puts your eyes: eye, which way (yaw, pit) and how wide (tv: half the height, as a tangent)
  function spot(v) {
    var a = C.clr.w / Math.max(60, C.clr.h), eye, at, tv;
    if (Array.isArray(v)) {
      var P = v[4] ? P3.CONS : P3.FACE, w = v[2] * P.s, h = v[3] * P.s, ax = v[0] + v[2] / 2, ay = v[1] + v[3] / 2; tv = a > 1 ? 0.34 : 0.34 / a;
      var d = Math.max(h / 2 / tv, w / 2 / tv / a) * (v[4] ? 1.2 : 1.07), sc = v[5];
      // (a low, wide picture, as with a box open on a phone: not with your nose on the panel, where the knobs would lean out of it)
      if (!v[4] && a > 1.7) { var far = Math.max(h / 2 / tv, w / 2 / tv / 1.7) * 1.07; tv *= d / far; d = far; }
      if (sc) { ax = onto(ax, tv * a * d / P.s, sc[0], sc[2]); ay = onto(ay, tv * d / P.s, sc[1], sc[3]); }
      at = P3.point(P, ax, ay, 0); var to = sub(PILOT, at), l = len(to);            // a little from your own side, so you see its depth
      var up = v[4] ? [0, 0.22, -0.16] : [0, 0, 0];                                       // (over the throttle, which is in front of the console)
      var dir = [0, 1, 2].map(function (i) { return P.n[i] * 0.78 + to[i] / l * 0.22 + up[i]; }), n = len(dir);
      eye = [0, 1, 2].map(function (i) { return at[i] + dir[i] / n * d; });
    } else { eye = v.eye; at = v.at; tv = v.across ? clamp(v.across / a, v.min || 0.3, 0.8) : clamp(0.7 / a, 0.315, 0.6); }
    var q = sub(at, eye); return { eye: eye, yaw: Math.atan2(q[2], q[0]), pit: Math.atan2(q[1], Math.hypot(q[0], q[2])), tv: tv, r: len(q) };
  }
  // The steps' moves, and the ones to a part you tapped: planned ahead, at an even pace (freecam.js: route), out of the cabin and back in by the door's window.
  // w: where it should be now. When that's somewhere else all of a sudden, a new move sets off from wherever the camera is. own: a turn of the head on top of it
  function plain(w) { return [w.eye[0], w.eye[1], w.eye[2], w.yaw, w.pit, w.tv, w.r]; }
  function apart(a, b) { return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) + Math.abs(Math.atan2(Math.sin(a[3] - b[3]), Math.cos(a[3] - b[3]))) + Math.abs(a[4] - b[4]) + Math.abs(a[5] / b[5] - 1); }
  function gliding(w, own, dt) {
    var c = C.cam, W = plain(w), g = C.goal, r = C.clr, key = [C.view, (C.near || []).join(), r.w, r.full].join("|"), G = C.glide, q, m, k, i;
    // (the box over the panel opening or closing makes the picture lower bit by bit: that isn't a new place)
    if (!g || (apart(g.W, W) > 1e-4 && !(g.key === key && Math.abs(g.h - r.h) > 0.01))) {
      G = C.glide = set([c.eye[0], c.eye[1], c.eye[2], c.yaw - own, c.pit, c.tv, c.r || 2], W); G.W = W; G.t = 0; G.v = C.moved;
    }
    C.goal = { W: W, key: key, h: r.h };
    if (G) {
      G.t += dt;
      if (G.t >= G.T) { C.glide = G = null; C.moved = null; }
      else {
        q = G.at(G.t); k = G.done(G.t); m = (1 - Math.exp(-6 * G.t)) / 6 * (1 - k);
        for (i = 0; i < 7; i++) q[i] += k * (W[i] - G.W[i]) + (G.v && i < 5 ? G.v[i] * m : 0);
        if (dt > 0) { C.moved = G.last ? q.slice(0, 5).map(function (x, n) { return (x - G.last[n]) / dt; }) : null; G.last = q; }
      }
    }
    q = q || W; m = apart(q, W);
    k = apart([c.eye[0], c.eye[1], c.eye[2], c.yaw, c.pit, c.tv], [q[0], q[1], q[2], q[3] + own, q[4], q[5]]);
    c.eye = [q[0], q[1], q[2]]; c.yaw = q[3] + own; c.pit = q[4]; c.tv = q[5]; c.r = q[6];
    C.moving = m > 0 || k > 1e-6; C.motion = m + (dt > 0 ? 0.4 * Math.abs(own - (C.own || 0)) / dt : 0); C.own = own;
  }
  function set(A, W) {
    var Sc = Scn(), E = Sc && Sc.way, eye = [A[0], A[1], A[2]], to = [W[0], W[1], W[2]], v = E && len(sub(to, eye)) > 2 ? E(eye, to) : null, L = [], at = null, i, f, inn = Sc && Sc.aboard && Sc.aboard(eye) === 1 && Sc.aboard(to) === 1;
    function mid(a, b, t) { return [0, 1, 2].map(function (n) { return lerp(a[n], b[n], t); }); }
    function leg(a, b, n) { for (var j = L.length ? 1 : 0; j <= n; j++) L.push(mid(a, b, j / n)); }
    if (v) for (i = 1; i <= 16; i++) { at = mid(eye, v, i / 16); if (E(at, to, true) && (i > 15 || E(f = mid(eye, v, (i + 1) / 16), to, true))) { at = i > 15 ? at : f; break; } }
    if (at) { f = clamp(len(sub(at, eye)) / Math.max(0.1, len(sub(at, eye)) + len(sub(to, at))), 0.12, 0.88); leg(eye, at, Math.round(72 * f)); leg(at, to, 72 - Math.round(72 * f)); L.corner = true; } else leg(eye, to, 60);
    return window.ChairFlyingFree.route(L, A, W, function (q) { return inn && q[0] > 0.3 && Sc.aboard(q) === 1; }, C.calm ? 1 : 0.72);
  }
  function camera(dt) {
    clearArea(dt); C.since += dt; if (C.flat) return flatCam(dt);
    var fp = C.free2 && C.free2.fly ? C.free2 : null;
    if (fp) {                                                                         // (0.3 ft over the ground, which is 3.75 below the airplane's middle)
      C.fr.step(fp, dt, 0.3 - 3.75); fp.yaw = Math.atan2(Math.sin(fp.yaw), Math.cos(fp.yaw));
      if (fp.tv < wide() && !C.pop) fp.tv = Math.min(wide(), fp.tv + (wide() * 1.02 - fp.tv) * (1 - Math.exp(-dt / 0.35)));      // (from a close-up: back to the normal width)
    }
    if (C.cam) C.cam.free = !!fp;
    if ($("ck-back") && $("ck-back").hidden === !!fp) $("ck-back").hidden = !fp;
    var w = C.free2 || spot((C.near && around(C.near)) || viewOf(C.view)), c = C.cam, p = step(), t = C.lookT, own = 0;
    if (!C.free2 && p && p.look && C.view === "final") {                           // down final
      var q = Scn() && Scn().sight && Scn().sight("final"); if (q) own = Math.atan2(q[0].at[2], q[0].at[0]) * smooth(t / 1.2) - w.yaw;
    }
    if (!C.free2 && p && p.sweep && C.view === "ahead") own += lerp(lerp(0, -0.95, smooth((t - 2.6) / 1.5)), 0.95, smooth((t - 5) / 2.6)) * (1 - smooth((t - 8.6) / 1.5));   // left, right, and ahead again
    if (!c) { C.cam = { eye: w.eye.slice(), yaw: w.yaw + own, pit: w.pit, tv: w.tv, r: w.r }; C.moving = true; C.motion = 1; C.goal = C.glide = C.moved = null; return; }
    if (!C.free2 && !C.wayIn) return gliding(w, own, dt);
    var b4 = [c.eye[0], c.eye[1], c.eye[2], c.yaw, c.pit]; w.yaw += own; C.goal = C.glide = C.moved = null;
    // (yours, or on the way back from it)
    var far = Math.hypot(w.eye[0] - c.eye[0], w.eye[1] - c.eye[1], w.eye[2] - c.eye[2]), E = Scn() && Scn().way, m = 0;
    // (back from the free camera, from far away: with your eyes on the airplane until you're nearly in)
    C.wayIn = !!fp || (C.wayIn && far > 2);
    if (C.wayIn && !C.free2) {
      var bl = [0, 1, 2].map(function (i) { return w.eye[i] + 1.5 * [Math.cos(w.pit) * Math.cos(w.yaw), Math.sin(w.pit), Math.cos(w.pit) * Math.sin(w.yaw)][i] - c.eye[i]; }), bk = smooth((far - 2) / 3), by = Math.atan2(bl[2], bl[0]) - w.yaw;
      w.yaw += bk * Math.atan2(Math.sin(by), Math.cos(by)); w.pit = lerp(w.pit, Math.atan2(bl[1], Math.hypot(bl[0], bl[2])), bk);
    }
    var f = C.free2 ? 1 : 1 - Math.exp(-dt / ((C.calm ? lerp(1.4, 0.48, smooth(C.since / 0.9)) : 0.27) * lerp(1, 1.8, smooth((far - 3) / 4))));
    // (out for a look at the tail or a flaperon, and back in: by the door's window, not through the wall)
    if (far < 2 || C.free2 || !E) C.via = null; else if (C.viaTo !== C.view) C.via = E(c.eye, w.eye); else if (C.via && E(c.eye, w.eye, true)) C.via = null;
    C.viaTo = C.free2 ? null : C.view;                                               // (from the free camera, too)
    [0, 1, 2].forEach(function (i) { m += Math.abs(w.eye[i] - c.eye[i]); c.eye[i] += ((C.via || w.eye)[i] - c.eye[i]) * f; });
    var dy = Math.atan2(Math.sin(w.yaw - c.yaw), Math.cos(w.yaw - c.yaw));               // (the short way round)
    m += Math.abs(dy) + Math.abs(w.pit - c.pit) + Math.abs(w.tv / c.tv - 1);
    c.yaw += dy * f; c.pit += (w.pit - c.pit) * f; c.tv *= Math.pow(w.tv / c.tv, f);
    if (m <= 0.0012 && m > 0) { c.eye = w.eye.slice(); c.yaw = w.yaw; c.pit = w.pit; c.tv = w.tv; }      // (the last bit in one go, so the picture and the light on it both stand still)
    C.moving = m > 0; C.motion = m;
    if (!C.free2 && dt > 0) C.moved = [c.eye[0], c.eye[1], c.eye[2], c.yaw, c.pit].map(function (x, i) { return (x - b4[i]) / dt; });
  }

  /* ---------------- the yellow light on the part, and its name ---------------- */

  // One lit part, as shapes on the screen: { c: [x, y], r } a ring, { pts, shut, soft } a line or an outline. id: a part on
  // the panel or a screen, a lever, a place in the cabin (scene.js: closeSpots) or something outside ("sight-line" ...: sight)
  function shapes(id) {
    var o = [], Sc = Scn();
    allHits().forEach(function (h) {
      if (h.id !== id) return;
      var P = surf(h), at = onScreen(P3.point(P, h.x + h.w / 2, h.y + h.h / 2, h.up)), R = h.ring; if (!at) return;
      if (R) {                                                                      // (a knob or a dial: a ring round it and its lettering)
        var u = R.up + (R.on ? R.by * ((C.A.mv || {})[R.on] || 0) : 0), k = onScreen(P3.point(P, R.x, R.y, u)); if (k) o.push({ c: k, r: Math.max(15, R.r * P.s * k[2]) }); return;
      }
      var m = 6 / (at[2] * P.s), q = [[-m, -m], [h.w + m, -m], [h.w + m, h.h + m], [-m, h.h + m]].map(function (z) { return onScreen(P3.point(P, h.x + z[0], h.y + z[1], h.up)); });
      if (q.every(Boolean)) o.push({ pts: q, shut: true, soft: true });
    });
    LEVERS.forEach(function (l) { var L = !C.flat && l[0] === id && leverAt(l[1]), s = L && onScreen(L.p); if (s) o.push({ c: s, r: Math.max(17, L.r * s[2]) }); });
    if (o.length || C.flat || !Sc || !Sc.spotAt) return o;
    var M = /^sight-/.test(id) ? Sc.sight(id.slice(6)) : (Sc.spotAt(id) || {}).mark, G = gaze();
    (M || []).forEach(function (k) {
      var s, P, i, a, b, za, zb, run = [];
      if (k.at) { s = onScreen(k.at); if (s) o.push({ c: s, r: Math.max(15, k.r * s[2]) }); return; }
      P = k.poly ? k.poly.concat([k.poly[0]]) : k.line;                             // (what's behind you is cut off)
      function z(p) { return dot(sub(p, C.cam.eye), G.f) - 0.15; }
      for (i = 0; i < P.length; i++) {
        b = P[i]; zb = z(b);
        if (i && (za < 0) !== (zb < 0)) run.push(onScreen([0, 1, 2].map(function (n) { return lerp(a[n], b[n], za / (za - zb)); })));
        if (zb >= 0) run.push(onScreen(b));
        a = b; za = zb;
      }
      run = run.filter(Boolean); if (run.length > 1) o.push({ pts: run, shut: !!k.poly });
    });
    return o;
  }
  function boxOf(S) {
    var c = C.clr, b = [1e9, 1e9, -1e9, -1e9];
    S.forEach(function (s) { (s.c ? [[s.c[0] - s.r, s.c[1] - s.r], [s.c[0] + s.r, s.c[1] + s.r]] : s.pts).forEach(function (p) { b = [Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.max(b[2], p[0]), Math.max(b[3], p[1])]; }); });
    b = [Math.max(b[0], c.x), Math.max(b[1], c.y), Math.min(b[2], c.x + c.w), Math.min(b[3], c.y + c.h)];
    return b[2] > b[0] && b[3] > b[1] ? b : null;                                  // (the part of it you can see)
  }
  function trace(s) {
    g.beginPath();
    if (s.c) { g.arc(s.c[0], s.c[1], s.r, 0, 7); return; }
    var q = s.pts, n = q.length, i;
    if (!s.soft) { q.forEach(function (p, i) { if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); if (s.shut) g.closePath(); return; }
    g.moveTo((q[n - 1][0] + q[0][0]) / 2, (q[n - 1][1] + q[0][1]) / 2);
    for (i = 0; i < n; i++) { var a = q[i], b = q[(i + 1) % n]; g.arcTo(a[0], a[1], b[0], b[1], Math.min(10, Math.hypot(a[0] - b[0], a[1] - b[1]) / 3)); }
    g.closePath();
  }
  // The name goes beside the light: under it, over it, or to a side, where there's room and it covers no other light.
  // SIDE: parts with something to read right under them say which side to try first (u under, o over, r right, l left)
  var SIDE = { "ref-rpm": "rlou", "ref-oilp": "rlou", "ref-oilt": "rlou", "ref-fuel": "rlou", "ref-volts": "rlou", "lamp-gen": "rlou", "lamp-bat": "lrou", "ref-hdg": "ourl", "ref-g5-hdg": "ourl", "g3x-hdg": "olru", "hdg-knob": "luor", "r-pump": "ourl", "r-ldg": "ourl", "r-nav": "ourl", rockers: "rlou", valve: "lour", key: "olru", b30: "lour", b25: "rolu", "ref-g5-baro": "rlou", "g3x-baro": "rlou" };
  function tagAt(b, w, h, busy, side) {
    var c = C.clr, x = (b[0] + b[2]) / 2 - w / 2, y = (b[1] + b[3]) / 2 - h / 2, L = c.x + 6, R0 = c.x + c.w - w - 6, best = null;
    var P = { u: [x, b[3] + 13, "up"], o: [x, b[1] - 13 - h, "down"], r: [b[2] + 13, y, "left"], l: [b[0] - 13 - w, y, "right"] };
    var more = [14, -14, 28, -28], cx = (b[0] + b[2]) / 2;
    function past(k, q, Y) { return cx > k[0] - 8 && cx < k[2] + 8 && (q[2] === "up" ? k[3] > b[3] + 1 && k[1] < Y : q[2] === "down" && k[1] < b[1] - 1 && k[3] > Y + h); }
    (side || "uorl").split("").map(function (k) { return P[k]; }).concat(more.map(function (m) { return [P.l[0], y + m, "right"]; }), more.map(function (m) { return [P.r[0], y + m, "left"]; }),
      w * h < 0.06 * (b[2] - b[0]) * (b[3] - b[1]) ? [[x, b[3] - h - 9, ""], [x, c.y + c.h - h - 8, ""]] : []).some(function (q) {      // (inside it only when it's much bigger than its name)
      var beside = q[2] === "left" || q[2] === "right", X = beside ? q[0] : clamp(q[0], L, R0), Y = beside ? clamp(q[1], c.y + 6, c.y + c.h - h - 6) : q[1];
      if (X < L - 1 || X > R0 + 1 || Y < c.y + 4 || Y + h > c.y + c.h - 4) return false;
      if (q[2] && busy.some(function (k) { return X < k[2] + 4 && X + w > k[0] - 4 && Y < k[3] + 4 && Y + h > k[1] - 4 || past(k, q, Y); })) return false;
      best = [X, Y, X + w, Y + h, q[2]]; return true;
    });
    return best;
  }
  function lights() {
    var p = step(), ids = C.ring ? [C.ring] : p || C.flat ? C.hi : C.view === "c-adjust" || C.view === "c-flaps" ? [C.view] : [], T = C.tags || {}, o = [];
    if (typeof T === "function") T = T(C.A, C);
    ids.forEach(function (id) {
      var S = shapes(id), b = S.length ? boxOf(S) : null; if (!b) return;
      var t = C.ring ? C.ringT : typeof T === "string" ? (o.length ? "" : T) : id in T ? T[id] : NAMES[id] || (!C.flat && Scn().spotAt && (Scn().spotAt(id) || {}).tag) || "";
      // (a part you can use in two places: the name goes by the first)
      o.push({ id: id, label: fill(t), shapes: S, box: b, by: S.length > 1 && S[0].soft && boxOf(S.slice(0, 1)) || b });
    });
    return o;
  }
  // The words and lines on a film: the way it has flown, the height, and what's lit on the ground
  function drawFilm(F) {
    var Sc = Scn(), c = C.clr, last = null, m = F.me, busy = [], col = { g: "61,220,132", y: "255,213,74", w: "255,255,255", o: "255,150,60" };
    F.way.forEach(function (p) {
      var s = Sc.project(p); if (s && last) { g.beginPath(); g.moveTo(last[0], last[1]); g.lineTo(s[0], s[1]); g.strokeStyle = "rgba(" + (p[3] ? col.o : col.w) + ",.9)"; g.lineWidth = 3; g.stroke(); } last = s;
    });
    function label(x, y, lines, k, a) {
      g.font = '700 ' + (c.w < 480 ? 12.5 : 14) + 'px "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
      var w = Math.max.apply(null, lines.map(function (t) { return g.measureText(t).width; })) + 22, h = 9 + 18 * lines.length, i = 0, hit;
      x = clamp(x - w / 2, c.x + 6, c.x + c.w - w - 6); y = clamp(y - h / 2, c.y + 6, c.y + c.h - h - 6);
      hit = function () { return busy.filter(function (b) { return x < b[2] + 4 && x + w > b[0] - 4 && y < b[3] + 4 && y + h > b[1] - 4; })[0]; };
      while (hit() && i++ < 5) y = hit()[1] - h - 6;
      busy.push([x, y, x + w, y + h]); g.globalAlpha = a; g.fillStyle = "rgba(13,18,24,.88)"; AV.rr(g, x, y, w, h, 12); g.fill(); g.strokeStyle = "rgba(" + col[k] + ",.9)"; g.lineWidth = 1.5; g.stroke();
      g.textAlign = "center"; g.textBaseline = "middle"; lines.forEach(function (t, n) { g.fillStyle = n ? "#cfd8de" : "#fff"; g.fillText(t, x + w / 2, y + 14 + 18 * n); }); g.globalAlpha = 1;
    }
    var at = Sc.project([m.x, m.alt + 4 * m.size, m.y]); if (!at) return; busy.push([at[0] - 26, at[1] - 16, at[0] + 26, at[1] + 16]);      // (no label on top of the airplane)
    var up = Sc.project([m.x, m.alt + 4 * m.size + 7 * m.size, m.y]), top = (up ? Math.min(at[1], up[1]) : at[1]) - 34;
    // (its shadow on the ground is joined to it by a thin line, so you see how high it is)
    var gr = Sc.project([m.x, 0, m.y]); if (gr && m.alt > 40) { g.beginPath(); g.setLineDash([5, 5]); g.moveTo(at[0], at[1]); g.lineTo(gr[0], gr[1]); g.strokeStyle = "rgba(255,255,255,.6)"; g.lineWidth = 1.5; g.stroke(); g.setLineDash([]); }
    var tall = Math.round(F.up / 20) * 20, over = F.words.filter(function (w) { return w.me && w.a > 0.4; })[0];
    label(at[0], top, [over ? over.text : F.quit ? (tall ? "Engine out, " + F.kt + " kt" : F.kt > 0 ? "Down" : "Stopped") : tall ? "Climbing" : "Takeoff"].concat(tall ? ["Altimeter " + F.alt.toLocaleString("en-US"), tall.toLocaleString("en-US") + " ft above ground"] : []), F.quit ? "o" : "w", 1);
    F.words.forEach(function (w) { var s = !w.me && w.a > 0.02 && Sc.project(w.at); if (s && s[0] > c.x && s[0] < c.x + c.w && s[1] > c.y && s[1] < c.y + c.h) label(s[0], s[1], [w.text], w.col, w.a); });
  }
  function draw() {
    if (C.film || C.veil) {
      g.setTransform(C.dpr, 0, 0, C.dpr, 0, 0); g.clearRect(0, 0, C.W, C.H); C.inked = true; C.tagged = []; g.lineJoin = g.lineCap = "round";
      if (C.film && C.film.now && !C.outside) drawFilm(C.film.now);
      if (C.veil) { g.fillStyle = "rgba(10,14,18," + C.veil + ")"; g.fillRect(0, 0, C.W, C.H); }
      return;
    }
    var on = lights();
    g.setTransform(C.dpr, 0, 0, C.dpr, 0, 0); if (C.inked) g.clearRect(0, 0, C.W, C.H); C.inked = on.length > 0;
    if (C.flat) drawFlat(); else if (!C.scene) { g.fillStyle = "#1b1f23"; g.fillRect(0, 0, C.W, C.H); }
    var pu = 0.76 + 0.24 * Math.cos(C.t * Math.PI * 2 / 1.5), col = C.good ? "61,220,132" : "255,213,74", busy = on.map(function (l) { return l.box; }), words = $("ckcap");     // (green once it's right)
    if (words && words.classList.contains("on")) { var wr = words.getBoundingClientRect(); busy.push([wr.left, wr.top, wr.right, wr.bottom]); }
    g.lineJoin = g.lineCap = "round";
    on.forEach(function (l) {
      var big = (l.box[2] - l.box[0]) * (l.box[3] - l.box[1]) > 0.2 * C.clr.w * C.clr.h;
      l.shapes.forEach(function (s) {
        trace(s); g.strokeStyle = "rgba(" + col + "," + 0.3 * pu + ")"; g.lineWidth = 13; g.stroke();
        if (!big && (s.c || s.shut)) { g.fillStyle = "rgba(" + col + "," + 0.12 * pu + ")"; g.fill(); }
        g.strokeStyle = "rgba(" + col + "," + pu + ")"; g.lineWidth = 3; g.stroke();
      });
    });
    if (step() && step().spin === "hdg" && !C.good && !C.was && C.k === C.stops.length - 1 && C.motion < 0.3) on.forEach(function (l) {
      var s = l.shapes[0], w = (C.day.hdg - C.A.bug + 540) % 360 - 180 < 0 ? -1 : 1, i, a, q; if (l.id !== "hdg-knob" || !s || !s.c) return;
      for (i = 0; i < 3; i++) {
        a = w * (C.t * 1.5 + i * Math.PI * 2 / 3); q = clamp(s.r * 0.16, 6, 13); g.save(); g.translate(s.c[0] + s.r * Math.cos(a), s.c[1] + s.r * Math.sin(a)); g.rotate(a + w * Math.PI / 2);
        g.beginPath(); g.moveTo(q, 0); g.lineTo(-q * 0.8, -q); g.lineTo(-q * 0.3, 0); g.lineTo(-q * 0.8, q); g.closePath(); g.fillStyle = "rgb(" + col + ")"; g.strokeStyle = "rgba(13,18,24,.9)"; g.lineWidth = 3; g.stroke(); g.fill(); g.restore();
      }
    });
    C.tagA = clamp((C.tagA || 0) + (C.motion < 0.3 ? 0.07 : -0.15), 0, 1); C.tagged = [];
    if (C.tagA > 0) on.forEach(function (l) {
      if (!l.label) return;
      g.font = '700 13px "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
      var w = Math.min(g.measureText(l.label).width + 22, C.clr.w - 12), h = 27, q = tagAt(l.by, w, h, busy.concat(C.tagged), /^ref-/.test(l.id) && l.by[3] - l.by[1] > 1.8 * (l.by[2] - l.by[0]) ? "uolr" : SIDE[l.id]); if (!q) return;      // (a tall bar has the next one's right beside it)
      var x = q[0], y = q[1], ax = clamp((l.by[0] + l.by[2]) / 2, x + 15, x + w - 15), ay = clamp((l.by[1] + l.by[3]) / 2, y + 9, y + h - 9);
      g.globalAlpha = C.tagA; g.fillStyle = "rgba(13,18,24,.9)"; g.beginPath();
      if (q[4] === "up") { g.moveTo(ax - 8, y + 1); g.lineTo(ax, y - 8); g.lineTo(ax + 8, y + 1); } else if (q[4] === "down") { g.moveTo(ax - 8, y + h - 1); g.lineTo(ax, y + h + 8); g.lineTo(ax + 8, y + h - 1); }
      else if (q[4] === "left") { g.moveTo(x + 1, ay - 8); g.lineTo(x - 8, ay); g.lineTo(x + 1, ay + 8); } else if (q[4] === "right") { g.moveTo(x + w - 1, ay - 8); g.lineTo(x + w + 8, ay); g.lineTo(x + w - 1, ay + 8); }
      g.fill(); AV.rr(g, x, y, w, h, 13.5); g.fill(); g.strokeStyle = "rgba(" + col + ",.85)"; g.lineWidth = 1.4; g.stroke();
      g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(l.label, x + w / 2, y + h / 2 + 0.5, w - 14); g.globalAlpha = 1; C.tagged.push(q.slice(0, 4).concat(l.label, l.id));
    });
    if (C.pop) popText();
  }

  window.ChairFlyingCockpit = {
    // The preflight's own page lists the parts (game.js); it can start at one ("0" to "5"), or free play ("free").
    SECTIONS: D.SECTIONS, runway: function (r) { if (r) pickRwy = r; return pickRwy; }, begin: begin, press: function (id) { if (C) act(id); },
    _test: { get C() { return C; }, act: act, turn: turn, advance: advance, setView: setView, hits: allHits, hitAt: hitAt, onScreen: onScreen, tap: tap, draw: draw, VIEWS: VIEWS, P3: P3, goStop: goStop,
      lights: function () { return lights().map(function (l) { return { id: l.id, label: l.label, box: l.box.map(Math.round) }; }); } }
  };
})();
