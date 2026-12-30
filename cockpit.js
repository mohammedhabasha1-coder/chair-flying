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
  var AV = window.ChairFlyingAvionics, D = window.CHAIR_FLYING_COCKPIT, P3 = window.ChairFlyingPanel;
  if (!AV || !D || !P3) return;
  var noop = function () {};

  // Where your eyes go. A box on the panel (or on the console: c = 1) you lean in to, or a place to look from:
  // eye and the point looked at (feet from the airplane's middle: ahead, up, right), across = how wide a view.
  var R = P3.R, PILOT = [0.8, 1.0, -0.6];
  function grown(r, m) { return [r[0] - m, r[1] - m, r[2] + 2 * m, r[3] + 2 * m]; }
  var VIEWS = {
    all: { eye: [0.56, 1.12, -0.42], at: [2.75, -0.02, -0.08], across: 0.66, min: 0.46 },
    g3x: [145, 268, 992, 715], g5: R.g5, gmc: R.gmc, gnc: R.gnc, gnx: R.gnx, gtr: R.gtr, radios: [1203, 513, 580, 485],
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
    "g3x-baro": "Altimeter setting", "ref-alt": "Altitude", "ref-g5-alt": "Altitude", "ref-g5-baro": "Same setting on the G5", "g3x-hdg": "Heading bug", "ref-hdg": "Heading", "ref-g5-hdg": "Heading", "ref-ias": "Airspeed", "g3x-trim": "Trim pointer",
    "gx-xpdr": "Transponder", "gtr-tune": "TUNE knob", "gtr-swap": "Arrows: standby to active", "ref-com1": "COM 1, active", throttle: "Throttle", choke: "Choke", "c-flaps": "Flap lever, at {flaps}", brakelever: "Brake lever", valve: "Fuel valve: {valve}", pin: "Parachute handle: the pin is out"
  };
  var CHIPS = [["all", "Cockpit"], ["out", "Outside"], ["g3x", "G3X"], ["g5", "G5"], ["gmc", "Autopilot"], ["gnc", "COM 2"], ["gnx", "GPS"], ["gtr", "COM 1"], ["master", "Master"], ["switches", "Switches"], ["levers", "Levers"], ["c-flaps", "Flaps"], ["c-adjust", "Pedals"]];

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
  function begin(plane, sec, back, join) {
    var day = nextDay(), rwy = day.rwy;
    C = { plane: plane, hits: P3.hits(), day: day, back: back, A: AV.create(plane.tail), free: sec === "free", sec: sec === "free" ? 0 : +sec, step: 0, view: "all", cam: null, fast: 1, hi: [], k: 0, stops: [], since: 0, tagA: 0,
      s: 0, v: 0, limit: 0, marks: { ramp: 0, runup: 5000, hold: 5500, lined: 6000 }, drive: null, toe: false, toed: false, quiet: 0, heard: false, cap: null, talkT: 0, sound: soundOn(), look: 0, t: 0, last: 0, dirty: true };
    C.A.qnh = day.qnh; C.A.crs = day.hdg; C.A.oat = day.oat;
    C.setBaro = function (b) { C.A.baro = C.A.baro5 = clamp(b, 2800, 3100); C.A.baroSet = true; };
    C.clearTo = function (m) { C.limit = C.marks[m]; C.cleared = m; };
    C.driveTo = function (m) { C.drive = m; C.A.brake = false; };
    C.togo = function (m) { var d = C.marks[m] - C.s; return d < -70 ? "You're past the spot. Stop here." : d < 15 ? "You're there. Stop." : Math.round(d / 10) * 10 + " ft to go"; };
    C.stopped = function (m) { return C.s > C.marks[m] - 70 && C.v < 0.6; };                 // (a little past the run-up spot is fine too: your clearance goes on to the hold short line)
    var S = Snd(); S.setEnabled(C.sound); S.unlock(); S.flying(true);
    S.fetchClips(Object.keys(D.CALLS).map(clip));
    app.className = ""; app.innerHTML = '<div id="ckp"></div>';
    document.body.classList.add("cockpit");
    var Sc = Scn();
    if (Sc && Sc.start) {
      if (!join) Sc.start({ tail: plane.tail, runway: { id: rwy, dir: rwy === "36" ? "right" : "left", hdg: String(day.hdg) }, at: "hold-short" });
      var rd = Sc.ride && Sc.ride({ id: rwy, hdg: String(day.hdg), dir: "left" });
      if (rd) { C.marks = rd.marks; if (rd.from) C.cam = rd.from; }
      C.scene = document.body.classList.contains("flying");
    }
    document.body.classList.add("flying");
    if (!C.scene) toast0();
    preset(C.free ? 0 : C.sec);
    build();
    enter();
    C.raf = requestAnimationFrame(loop);
  }

  function toast0() { app.insertAdjacentHTML("afterbegin", '<div class="card">The 3D cockpit needs WebGL, which is off in this browser. The steps still work with "Do it for me".</div>'); }

  // Starting part way: everything the parts before it leave done.
  function preset(n) {
    var A = C.A, e = A.eng;
    if (n >= 1) { AV.allUp(A); }
    if (n >= 2) { A.key = "BOTH"; A.thr = 0.05; A.rock.nav = true; e.on = true; e.ran = 260; e.rpm = 1700; e.oilt = 126; e.ct = 135; e.egt = 900; e.oilp = 58; e.map = 13; A.volts = 13.9; }
    if (n >= 3) { A.com1.act = 121875; A.com1.sby = 118825; C.setBaro(C.day.qnh); A.bug = C.day.hdg; C.heard = true; C.clearTo("hold"); }
    if (n >= 4) C.s = C.marks.runup - 10;
    if (n >= 5) { A.brake = true; e.oilt = 152; e.ct = 160; }
    if (n >= 6) { A.flaps = 1; A.rock.pump = A.rock.ldg = true; e.oilt = 172; e.ct = 172; }
  }

  function close() {
    if (!C) return;
    var b = C.back;
    cancelAnimationFrame(C.raf); clearTimeout(C.repT); quietGuide();
    Snd().hush(); Snd().engine(0, false); Snd().flying(false);
    if (C.fr) C.fr.gone();
    ["ck", "ckbar", "ckcap", "ckpop", "cktoast", "ck-back"].forEach(function (id) { var e = $(id); if (e) e.remove(); });
    document.body.classList.remove("cockpit", "flying", "ck-out"); app.style.removeProperty("--panel-h");
    window.removeEventListener("resize", onResize); window.removeEventListener("keydown", onKey);
    if (Scn()) Scn().hide();
    C = null; b();
  }

  /* ---------------- the page around the picture ---------------- */

  function add(id, html, cls) { var d = document.createElement("div"); d.id = id; d.className = cls || ""; d.innerHTML = html; document.body.appendChild(d); return d; }
  function build() {
    var h = add("ck", '<canvas aria-label="The cockpit panel"></canvas>');
    cv = h.firstChild; g = cv.getContext("2d");
    add("ckbar", '<div class="ck-top"><button class="icon-btn" id="ck-quit">\u2715 Quit</button><span class="ck-title"></span><button class="icon-btn" id="ck-snd" aria-label="Sound">' + (C.sound ? "\ud83d\udd0a" : "\ud83d\udd07") + '</button>' + (Vg() ? '<button class="icon-btn" id="ck-voice"></button>' : "") + '</div>' +
      '<div class="ck-chips">' + CHIPS.map(function (c) { return '<button data-v="' + c[0] + '">' + c[1] + '</button>'; }).join("") + '</div>');
    add("ckcap", ""); add("ckpop", ""); add("cktoast", "");
    $("ck-quit").onclick = close;
    $("ck-snd").onclick = function () { C.sound = !C.sound; if (!C.sound) quietGuide(); Snd().setEnabled(C.sound); C.atis = null; soundButtons(); };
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
    pointer(cv);
    window.addEventListener("resize", onResize); window.addEventListener("keydown", onKey);
    onResize();
  }
  function soundButtons() {
    var v = $("ck-voice"); $("ck-snd").textContent = C.sound ? "\ud83d\udd0a" : "\ud83d\udd07";
    if (v) { v.textContent = guide() ? "Voice on" : "Voice off"; v.setAttribute("aria-pressed", !!guide()); }
  }
  function onKey(e) { if (e.key === "Escape") { if ($("ckpop").classList.contains("on")) pop(null); else if (C.fr && C.fr.on) C.fr.set(false); else setView("all"); } }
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
    C.k = k; C.held = 0; C.tagA = 0; setView(s.view || "all", true);
    C.near = s.near ? s.near === true ? s.hi : s.near : null; C.hi = s.hi || []; C.tags = s.tag;
  }
  // You're using something or looking round by yourself: no more moving on, and the step's own part is the one that's lit
  function settle() { var n = C.stops.length - 1; if (C.k < n) { C.k = n; C.hi = C.stops[n].hi || []; C.tags = C.stops[n].tag; } }
  function chips() {
    var on = null; document.querySelectorAll("#ckbar [data-v]").forEach(function (b) { var is = C.outside ? b.dataset.v === "out" : b.dataset.v === C.view; b.classList.toggle("on", is); if (is) on = b; });
    if (on) { var r = on.parentNode; r.scrollLeft = on.offsetLeft - r.offsetLeft - (r.clientWidth - on.offsetWidth) / 2; }       // (the row slides on a phone)
  }
  function toast(t, bad, ms) { var e = $("cktoast"); e.textContent = t; e.className = "on" + (bad ? " bad" : ""); clearTimeout(C.toastT); C.toastT = setTimeout(function () { e.className = ""; }, ms || 4200); }

  /* ---------------- the steps ---------------- */

  // The voice guide (game.js has the voice and its switch): with it on, a step's lines (tell) are said one by one, each when the
  // camera is at its part. The camera stays there till the line is over, and a step that's done moves on only then (a tap cuts it short).
  function Vg() { return window.ChairFlyingVoice; }
  function guide() { return C.sound && Vg() && Vg().on() ? Vg() : null; }
  function quietGuide() { C.tell = null; if (Vg()) Vg().stop(); }
  function startGuide(p) { quietGuide(); C.tellK = -1; if (p && p.tell && guide() && Vg().has(p.tell)) C.tell = p.tell; }
  function telling() { return !!C.tell && Vg().busy(); }
  function untold() { return !!C.tell && !C.outside && C.tellK < Math.min(C.k, C.tell.length - 1); }      // (this part's line is still to come)
  function tellNow(p) {
    if (!untold() || C.busy || C.atis || C.mend || (C.okT && !p.taxi) || (C.motion >= 0.25 && C.since < 5)) return;
    C.tellK = C.k; if (C.tell[C.k]) Vg().say(C.tell[C.k]);
  }

  function sec() { return D.SECTIONS[C.sec]; }
  function step() { return C.free || C.ended ? null : sec().steps[C.step]; }
  function enter(ms) {
    var p = step();
    startGuide(p);
    C.fast = 1; C.mend = C.fix = ""; C.okT = 0; C.drag = false; C.good = C.told = false; C.tried = {}; C.answered = false; C.rowsDone = {}; C.ring = null; C.drive = null; C.hi = []; C.stops = [];
    if (C.busy) { C.call = null; C.busy = false; C.A.tx = C.A.rx = 0; C.capEnd = C.t; Snd().hush(); }        // (you left in the middle of a call)
    document.querySelector("#ckbar .ck-title").textContent = C.plane.tail + (C.free ? "" : "  \u00b7  Rwy " + C.day.rwy);
    // (the ATIS plays on until you tune away from it, but its words are only on the screen for the steps about it)
    if (C.atis && C.words && p && p.words) C.words(); else endWords();
    if (p) {
      C.was = !!(p.ok && !p.hold && p.ok(C.A, C));
      C.opts = p.say ? shuffle([{ ok: 1, t: D.CALLS[p.say].text }].concat((p.wrong || []).map(function (w) { return { t: w }; }))) : null;
      C.stops = (p.first || []).concat([{ view: p.view, hi: p.hi, tag: p.tag, near: p.near }], p.wide && C.clr.w >= 700 ? [p.wide] : []); goStop(0);
      if (p.pop) pop(p.pop); else pop(null);
      if (p.shut && Scn() && Scn().doors) Scn().doors({ L: { handle: 0, open: 0 }, R: { handle: 0, open: 0 } });     // you came in through them
      C.lookT = 0;
      if (p.quiz) C.quiz = quiz(); if (p.test) C.A.gnx.page = "test";                // (also when you come back to it)
    }
    $("ckp").classList.remove("good"); panel(ms);                                 // (without the last step's check mark: the new words are measured)
  }
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function next(ms) {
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
    if (C.free) h = '<h2>Free play</h2><p class="ck-why">Everything works. Tap a part to zoom in, tap again to use it.</p>' + levers() + freeTalk();
    else if (C.ended) {
      var last = C.ended === "all", nx = D.SECTIONS[C.sec + 1];
      h = '<h2>' + (last ? "You're at the threshold" : esc(sec().name) + ": done") + '</h2><p class="ck-why">' + (last ? "Runway " + C.day.rwy + ", lined up and waiting for the takeoff clearance. From here it's Traffic Pattern." : "Next: " + esc(nx.name) + ".") + '</p>' +
        (last ? '<button class="big-btn primary" data-a="quit">Finish</button>' : '<button class="big-btn primary" data-a="nextsec">Carry on</button>') + '<button class="big-btn" data-a="free">Keep playing with the cockpit</button>';
    } else {
      var n = sec().steps.length;
      h = '<div class="progress"><div style="width:' + 100 * C.step / n + '%"></div></div><div class="ck-sec">' + esc(sec().name) + '<span>' + (C.step + 1) + " of " + n + '</span></div>' +
        '<h2>' + esc(fill(p.t)) + '</h2><p class="ck-why">' + esc(fill(p.why)) + '</p>';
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
    }
    e.innerHTML = h + (foot ? '<div class="ck-foot' + (!C.free && !C.ended && p.test ? " one" : "") + '">' + foot + '</div>' : ""); app.scrollTop = 0; syncLevers(); ready(); fitPanel();
  }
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
    if (!C) return;
    var b = ev.target.closest("[data-a],[data-l],[data-say],[data-q],[data-row],[data-free]"), p = step(), A = C.A;
    if (C.okT && telling()) Vg().stop();
    if (!b || b.disabled) return;
    if (Date.now() < C.quiet) { if (Date.now() < C.pump) C.quiet = Date.now() + 700; return; }                     // (still pumping the brakes: neither does the next press)
    var d = b.dataset;
    if (d.l) { buzz(); if (d.l === "f") A.flaps = +d.n; else if (d.l === "p") { A.brake = d.n === "1"; C.drive = null; } else A.valve = d.n === "1"; }
    else if (d.say !== undefined) say(+d.say, b);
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
    else if (d.a === "do") { p.go(A, C); if (!p.ok) next(); }
    else if (d.a === "fast") { C.fast = C.fast === 1 ? 4 : C.fast === 4 ? 12 : 1; b.textContent = "Faster: " + C.fast + "\u00d7"; }
    else if (d.a === "back") { C.step--; enter(); }
    else if (d.a === "nextsec") { C.ended = null; C.sec++; C.step = 0; enter(); }
    else if (d.a === "free") { quietGuide(); C.ended = null; C.free = true; C.good = false; $("ckp").classList.remove("good"); C.hi = []; C.stops = []; C.fast = 1; C.limit = Math.max(C.limit, 0); panel(); }
    else if (d.a === "clear") { C.clearTo("lined"); toast("Cleared all the way to the runway."); }
    else if (d.a === "quit") close();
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
    stopAtis(); quietGuide(); C.busy = true; C.A.tx = 99;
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
        var rt = fill(D.CALLS[reply].text); C.A.rx = n; cap(freq === 121875 ? "Ground" : "Tower", rt, 16);
        Snd().sayPieces([clip(reply)], rt, "tower", function () { if (gone()) return; C.A.rx = 0; C.busy = false; done(); });
      }, 900);
    });
  }
  function endWords() { if (C.capEnd > C.t + 1e6) C.capEnd = C.t; }
  function stopAtis() { endWords(); if (C.atis) { C.atis = null; C.A.rx = 0; Snd().hush(); } }
  function listen() {
    var A = C.A, n = 0;
    [1, 2].forEach(function (k) { var r = radio(k); if (r.on && r.c.act === 119925 && (A.mic === k || A.both)) n = k; });
    if (C.busy) return;
    if (!n || (C.tell && !step().words)) return stopAtis();                        // (with the voice guide, turned down once you've written it down)
    if (C.atis || (C.tell && (telling() || untold() || (!C.was && step().ok(A, C))))) return;               // (first the guide's words, then the ATIS)
    var tok = C.atis = {}, text = fill(D.CALLS.atis.text), start = C.t; A.rx = n;
    C.words = function () { cap("ATIS 119.925", text, step() ? 1e9 : 60); }; if (!step() || step().words) C.words();
    Snd().sayPieces([clip("atis")], text, "tower", function () {
      if (!C || C.atis !== tok) return;
      if (!C.sound) { setTimeout(function () { if (C && C.atis === tok) { C.heard = true; } }, 5000); return; }
      C.heard = true; A.rx = 0; setTimeout(function () { if (C && C.atis === tok) C.atis = null; }, 1800);
    });
    // (with the written words on the screen you can carry on before the recording ends)
    tok.t = start;
  }

  /* ---------------- using the panel ---------------- */

  function tune(c, d, lo, hi, key) {
    key = key || "sby"; var k = c[key], m = Math.floor(k / 1000), f = k % 1000;
    if (Math.abs(d) >= 1000) { m += d / 1000; if (m > hi) m = lo; if (m < lo) m = hi; } else f = (f + d + 1000) % 1000;
    c[key] = m * 1000 + f;
  }
  function swap(c) { var a = c.act; c.act = c.sby; c.sby = a; }
  function setPad(done) {
    var A = C.A, p = A.pad, c = A.g3xWin === "com2" ? A.com2 : A.com1;
    if (A.g3xWin === "xpdr") { if (p.length === 4) { A.xpdr.code = p; A.pad = ""; A.g3xWin = null; } else toast("Four digits, 0 to 7.", true); return; }
    if (p) {
      if (p.length === 5 && /[27]$/.test(p)) p += "5";
      var k = +(p + "000000").slice(0, 6);
      if (p.length < 4 || k < 118000 || k > 136975 || k % 25) { toast("That isn't a COM frequency (118.000 to 136.975).", true); A.pad = ""; return; }
      c.sby = k;
    }
    if (done) swap(c); A.pad = ""; A.g3xWin = null;
  }

  function squeeze() { C.toe = true; C.drive = null; if (C.v > 1) C.toed = true; else if (step() && step().brakes) toast("Get it rolling first: a little power."); }
  // What each tappable thing does. Returns false if it isn't something you use (just look at).
  function act(id) {
    var A = C.A, m;
    buzz(); if (id === "throttle") { toast("Drag the throttle up for more power."); return true; }
    function said(n, on) { toast(n + (on ? " breaker: in" : " breaker: out. Tap it again to push it in."), !on); }
    if ((m = /^brk-(.+)/.exec(id))) said(m[1], A.brk[m[1]] = !A.brk[m[1]]);
    else if ((m = /^r-(\w+)/.exec(id))) A.rock[m[1]] = !A.rock[m[1]];
    else if (id === "bat") A.bat = !A.bat; else if (id === "gen") A.gen = !A.gen;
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
    else if (id === "g3x-com1s") { A.g3xWin = "com1"; A.pad = ""; } else if (id === "g3x-com2s") { A.g3xWin = "com2"; A.pad = ""; } else if (id === "g3x-xpdr") { A.g3xWin = "xpdr"; A.pad = ""; }
    else if (id === "g3x-mic") A.mic = 3 - A.mic; else if (id === "g3x-both") A.both = !A.both; else if (id === "g3x-split") A.split = !A.split;
    else if (id === "g3x-baro" || id === "baro-knob") pop("baro"); else if (id === "g3x-hdg" || id === "hdg-knob") pop("hdg"); else if (id === "g3x-alt" || id === "alt-knob") pop("alt");
    else if (id === "mfd-eng") A.mfd = "eng"; else if (id === "mfd-map") A.mfd = "map"; else if (id === "mfd-fuel") A.mfd = "fuel";
    else if (id === "fc-minus") A.fc.rem = Math.max(0, Math.ceil(A.fc.rem * 2 - 1.001) / 2); else if (id === "fc-plus") A.fc.rem = Math.min(13, Math.floor(A.fc.rem * 2 + 1.001) / 2); else if (id === "fc-reset") A.fc.used = 0; else if (id === "g3x-eis") { if (A.g3xOk) { A.split = !A.split; A.mfd = "eng"; } }
    else if (id === "pad-back" || id === "g3x-back") { A.g3xWin = null; A.pad = ""; if (id === "g3x-back") A.split = false; }
    else if (id === "pad-ent") setPad(); else if (id === "pad-swap") setPad(true); else if (id === "pad-del") A.pad = A.pad.slice(0, -1);
    else if ((m = /^pad-(\d)$/.exec(id))) { if (A.pad.length < (A.g3xWin === "xpdr" ? 4 : 6)) A.pad += m[1]; }
    else if ((m = /^padf-(.+)/.exec(id))) A.pad = m[1].replace(".", "");
    else if ((m = /^xp-(\w+)/.exec(id))) { if (m[1] === "vfr") { A.xpdr.code = "1200"; A.pad = A.gnx.pad = ""; } else if (m[1] === "ident") A.gnx.ident = 18; else A.xpdr.mode = m[1]; }
    // GPS
    else if (id === "gnx-continue") A.gnx.page = A.gnx.page === "start" ? "test" : "home"; else if (id === "gx-xpdr") { A.gnx.page = "xpdr"; A.gnx.pad = ""; } else if (id === "gx-home") { if (A.gnx.page === "xpdr") A.gnx.page = "home"; }
    else if ((m = /^gx-(\d)$/.exec(id))) { if (A.gnx.pad.length < 4) A.gnx.pad += m[1]; if (A.gnx.pad.length === 4) { A.xpdr.code = A.gnx.pad; A.gnx.pad = ""; } }
    else if (id === "gx-del") A.gnx.pad = A.gnx.pad.slice(0, -1); else if (id === "gx-ent") { A.gnx.pad = ""; A.gnx.page = "home"; }
    // Radios
    else if (id === "gtr-swap") swap(A.com1); else if (id === "gnc-swap") swap(A.gncMode === "NAV" ? A.nav2 : A.com2); else if (id === "gtr-mon") A.com1.mon = !A.com1.mon; else if (id === "gnc-mon") A.com2.mon = !A.com2.mon;
    else if (id === "gnc-cn") A.gncMode = A.gncMode === "NAV" ? "COM" : "NAV"; else if (id === "gtr-tune") pop("com1"); else if (id === "gnc-tune") pop(A.gncMode === "NAV" ? "nav2" : "com2");
    else if (id === "gtr-pwr") { A.com1.vol = !A.com1.vol; toast("COM 1 " + (A.com1.vol ? "on" : "off")); } else if (id === "gnc-pwr") { A.com2.vol = !A.com2.vol; toast("COM 2 " + (A.com2.vol ? "on" : "off")); }
    else if ((m = /^ap-(\w+)/.exec(id))) { if (A.up.gmc > 2) A.ap = A.ap.indexOf(m[1]) >= 0 ? A.ap.replace(m[1], "").replace(/ +/g, " ").trim() : (A.ap + " " + m[1]).trim(); }
    else return false;
    settle(); return true;
  }
  // Press and hold on a radio's arrows: 121.5, the emergency frequency, goes active.
  function held(id) { var c = id === "gtr-swap" ? C.A.com1 : id === "gnc-swap" ? C.A.com2 : null; if (!c) return false; c.sby = c.act; c.act = 121500; toast("121.5 active: the emergency frequency."); return true; }

  // The little control box for things you turn
  function pop(kind) {
    var e = $("ckpop"), A = C.A; C.pop = kind; clearTimeout(C.repT);
    if (!e) return;
    if (kind !== "key" && A.key === "START") A.key = "BOTH";                         // (the key springs back)
    if (!kind) { e.className = ""; e.innerHTML = ""; return; }
    function row(t, bs) { return '<div class="ck-prow"><span>' + t + '</span>' + bs.map(function (b) { return '<button data-p="' + b[0] + '">' + b[1] + '</button>'; }).join("") + '</div>'; }
    var h = "";
    if (kind === "com1" || kind === "com2") h = '<b>' + kind.toUpperCase().replace("M", "M ") + ' standby</b><output></output>' + row("Outer knob", [["-1000", "\u2212 1 MHz"], ["1000", "+ 1 MHz"]]) + row("Inner knob", [["-25", "\u2212 25 kHz"], ["25", "+ 25 kHz"]]) + row("", [["swap", "\u2194 Make active"]]);
    else if (kind === "nav2") h = '<b>NAV 2 standby</b><output></output>' + row("Outer knob", [["-1000", "\u2212 1 MHz"], ["1000", "+ 1 MHz"]]) + row("Inner knob", [["-50", "\u2212 50 kHz"], ["50", "+ 50 kHz"]]) + row("", [["swap", "\u2194 Make active"]]);
    else if (kind === "baro") h = '<b>Altimeter setting</b><output></output>' + row("", [["-10", "\u2212 .10"], ["-1", "\u2212 .01"], ["1", "+ .01"], ["10", "+ .10"]]);
    else if (kind === "hdg") h = '<b>Heading bug</b><output></output>' + row("", [["-10", "\u2212 10"], ["-1", "\u2212 1"], ["1", "+ 1"], ["10", "+ 10"]]) + row("", [["sync", "Push: sync to heading"]]);
    else if (kind === "alt") h = '<b>Selected altitude</b><output></output>' + row("", [["-1000", "\u2212 1000"], ["-100", "\u2212 100"], ["100", "+ 100"], ["1000", "+ 1000"]]);
    else if (kind === "key") h = '<b>Ignition key</b>' + row("", [["OFF", "OFF"], ["R", "R"], ["L", "L"], ["BOTH", "BOTH"]]) + '<div class="ck-prow"><button id="ck-start" class="start">Hold: START</button></div>';
    e.innerHTML = '<button class="x" aria-label="Close">\u2715</button>' + h; e.className = "on";
    e.querySelector(".x").onclick = function () { pop(null); };
    e.querySelectorAll("[data-p]").forEach(function (b) {
      function go() { turn(kind, b.dataset.p); }
      b.onpointerdown = function (ev) { ev.preventDefault(); buzz(); go(); if (/^-?\d/.test(b.dataset.p)) C.repT = setTimeout(function rep() { go(); C.repT = setTimeout(rep, 90); }, 420); };
      b.onpointerup = b.onpointerleave = b.onpointercancel = function () { if (C) clearTimeout(C.repT); }; b.onclick = function (ev) { if (!ev.detail) go(); };
    });
    var s = $("ck-start");
    if (s) keep(s, function () { if (A.key !== "BOTH") { toast("Turn the key to BOTH first.", true); return false; } A.key = "START"; C.told = false; C.crank = 0; }, function () { if (A.key === "START") A.key = "BOTH"; });
    popText();
  }
  function turn(kind, v) {
    var A = C.A, d = +v;
    if (kind === "com1" || kind === "com2") v === "swap" ? swap(A[kind]) : tune(A[kind], d, 118, 136);
    else if (kind === "nav2") v === "swap" ? swap(A.nav2) : tune(A.nav2, d, 108, 117);
    else if (kind === "baro") C.setBaro(A.baro + d);
    else if (kind === "hdg") A.bug = v === "sync" ? Math.round((A.pos.hdg + 359) % 360) || 360 : (A.bug + d + 359) % 360 + 1;
    else if (kind === "alt") A.altSel = clamp(A.altSel + d, 0, 12000);
    else if (kind === "key") A.key = v;
    popText();
  }
  function popText() {
    var o = document.querySelector("#ckpop output"), A = C.A, k = C.pop;
    if (o) o.textContent = k === "baro" ? (A.baro / 100).toFixed(2) + " in" : k === "hdg" ? AV.hdg3(A.bug) + "\u00b0" : k === "alt" ? A.altSel + " ft" : AV.mhz(A[k].sby) + (AV.COM[AV.mhz(A[k].sby)] ? "  " + AV.COM[AV.mhz(A[k].sby)][2] : "");
    if (k === "key") document.querySelectorAll("#ckpop [data-p]").forEach(function (b) { b.classList.toggle("on", b.dataset.p === (A.key === "START" ? "BOTH" : A.key)); });
  }

  // Fingers and mouse: tap to use, drag to look around, pinch or scroll to zoom. Drag the throttle or the choke to move it.
  function pointer(el) {
    var P = {}, start = null, holdT, toeT;
    function n() { return Object.keys(P).length; }
    function cur() { return C.free2 || (C.free2 = { eye: C.cam.eye.slice(), yaw: C.cam.yaw, pit: C.cam.pit, tv: C.cam.tv }); }
    el.onpointerdown = function (e) {
      try { el.setPointerCapture(e.pointerId); } catch (err) { /* fine without it */ }
      P[e.pointerId] = [e.clientX, e.clientY]; clearTimeout(holdT); clearTimeout(toeT);
      if (e.button > 0) { start = { x: e.clientX, y: e.clientY, moved: true, lev: null }; return; }                       // (the other mouse buttons only look round)
      if (n() > 1) { if (start) start.moved = true; return; }
      var h = hitAt(e.clientX, e.clientY); start = { x: e.clientX, y: e.clientY, moved: false, lev: h && (h.id === "throttle" || h.id === "choke") ? h.id : null };
      if (h && /^trim-(dn|up)$/.test(h.id)) C.press = { d: h.id === "trim-up" ? 1 : -1, t: C.t };
      // (the brake lever: hold it and it brakes for as long as you do; a tap is the parking brake)
      if (h && h.id === "brakelever") toeT = setTimeout(function () { if (C && start && !start.moved) { start.toe = true; buzz(); squeeze(); } }, 250);
      if (h) holdT = setTimeout(function () { if (start && !start.moved && held(h.id)) start.moved = true; }, 1600);
    };
    el.onpointermove = function (e) {
      if (!P[e.pointerId]) { el.style.cursor = hitAt(e.clientX, e.clientY) ? "pointer" : "grab"; return; }
      var o = P[e.pointerId], dx = e.clientX - o[0], dy = e.clientY - o[1];
      if (n() === 1) {
        if (start && (start.toe || (!start.moved && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 9))) return;
        if (start) start.moved = true; C.press = null;
        if (start && start.lev) C.pull = C.pull || step() || true; else settle();        // (a lever's light stays on while you move it)
        if (start && start.lev) { var A = C.A, d = -dy / (C.clr.h * 0.45); if (start.lev === "throttle") { A.thr = clamp(A.thr + d, 0, 1); C.drive = null; } else A.choke = clamp(A.choke - d * 1.5, 0, 1); }
        else if (fly()) { if (C.pop) pop(null); C.fr.drag(C.free2, dx, dy, 2 * C.free2.tv / C.clr.h); }      // (its box would lie on the pad)
        else { var c = cur(), k = 2 * c.tv / C.clr.h; c.yaw = clamp(c.yaw - dx * k, -2.6, 2.6); c.pit = clamp(c.pit + dy * k, -1.45, 1.2); }
      } else {
        var ids = Object.keys(P), q = P[ids[0] == e.pointerId ? ids[1] : ids[0]], d0 = Math.hypot(o[0] - q[0], o[1] - q[1]), d1 = Math.hypot(e.clientX - q[0], e.clientY - q[1]);
        if (fly()) C.fr.pinch(C.free2, Math.max(20, d1) / Math.max(20, d0), dx / 2, dy / 2, 2 * C.free2.tv / C.clr.h, off((e.clientX + q[0]) / 2, (e.clientY + q[1]) / 2));
        else zoomAt((e.clientX + q[0]) / 2, (e.clientY + q[1]) / 2, d1 / Math.max(20, d0));
      }
      P[e.pointerId] = [e.clientX, e.clientY];
    };
    el.onpointerup = el.onpointercancel = function (e) {
      clearTimeout(holdT); clearTimeout(toeT); delete P[e.pointerId];
      if (C.pull) { var same = C.pull === step(); C.pull = null; if (same && C.k < C.stops.length - 1) goStop(C.stops.length - 1); }       // (let go of it: now what it did)
      if (start && start.toe) { C.toe = false; start.moved = true; } if (C.press) { if (C.press.ran && start) { start.moved = true; settle(); } C.press = null; } if (e.type === "pointerup" && start && !start.moved && !n()) tap(e.clientX, e.clientY); if (!n()) start = null;
    };
    el.addEventListener("wheel", function (e) {
      e.preventDefault(); var h = hitAt(e.clientX, e.clientY), k = h && { "gtr-tune": "com1", "gnc-tune": "com2", "hdg-knob": "hdg", "baro-knob": "baro", "alt-knob": "alt" }[h.id], d = e.deltaY < 0 ? 1 : -1;
      if (C.fr && C.fr.on && !(k && C.pop === k)) { if (fly()) C.fr.wheel(C.free2, e, off(e.clientX, e.clientY)); return; }      // (the free camera's button is on: the wheel flies, unless that knob's box is open)
      if (h && h.id === "throttle") { C.A.thr = clamp(C.A.thr + d * 0.01, 0, 1); C.drive = null; }
      else if (k) turn(k, k.slice(0, 3) === "com" ? d * (e.shiftKey ? 1000 : 25) : k === "alt" ? d * 100 : d); else if (fly()) C.fr.wheel(C.free2, e, off(e.clientX, e.clientY)); else zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.0015));
    }, { passive: false });
    el.addEventListener("contextmenu", function (e) { if (C && C.fr && C.fr.on) e.preventDefault(); });
    function off(px, py) { var r = C.clr; return [(px - r.x - r.w / 2) * 2 / r.h * C.free2.tv, (r.y + r.h / 2 - py) * 2 / r.h * C.free2.tv]; }      // (from the picture's middle, right and up, as tangents)
    // Zoom on the spot under the fingers. All the way out goes back to your seat.
    function zoomAt(px, py, f) {
      settle();
      var c = cur(), r = C.clr, t0 = c.tv, t1 = clamp(t0 / f, 0.035, 0.85), ox = (px - r.x - r.w / 2) * 2 / r.h, oy = (py - r.y - r.h / 2) * 2 / r.h;
      if (f < 1 && t0 / f > 0.86 && C.view !== "all") return setView("all");
      c.yaw += Math.atan(ox * t0) - Math.atan(ox * t1); c.pit -= Math.atan(oy * t0) - Math.atan(oy * t1); c.tv = t1;
    }
  }

  /* ---------------- where things are on the screen ---------------- */

  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function len(a) { return Math.sqrt(dot(a, a)); }
  // The way you're looking: ahead, right and up, as directions in the airplane
  function gaze() { var c = C.cam, cp = Math.cos(c.pit), sp = Math.sin(c.pit), cy = Math.cos(c.yaw), sy = Math.sin(c.yaw); return { f: [cy * cp, sp, sy * cp], r: [-sy, 0, cy], u: [-cy * sp, cp, -sy * sp] }; }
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
  function aboard() { var S = Scn(); return !S || !S.aboard || !!S.aboard(C.cam.eye); }
  function hitAt(px, py) {
    if (!C || !C.cam || !C.clr || C.outside || !aboard()) return null;
    var d = ray(px, py), best = null, size = 1e12, seen = {}, far = 1e9;
    LEVERS.forEach(function (l) {
      if (behind()) return;
      var L = leverAt(l[1]), s = L && onScreen(L.p), q = s ? Math.hypot(s[0] - px, s[1] - py) : 1e9, R = s ? Math.max(20, L.r * s[2]) : 1;
      if (q < R && q / R < far) { far = q / R; best = { id: l[0], px: 99, v: l[0] }; }
    });
    // (a number on the flap lever's label, once you're close enough to read it: the lever goes there)
    if (!behind() && Scn() && Scn().flapMark) [0, 1, 2, 3, 4, 5].forEach(function (n) {
      var s = onScreen(Scn().flapMark(n % 3, n < 3 ? -1 : 1)), R = s ? s[2] * 0.055 : 0, q = s ? Math.hypot(s[0] - px, s[1] - py) : 1e9;
      if (R > 9 && q < Math.max(14, R) && q / R < far) { far = q / R; best = { id: "flaps-" + n % 3, px: 99, v: "c-flaps" }; }
    });
    if (best) return best;
    allHits().forEach(function (h) {
      if (h.look) return;
      var key = (h.f || 0) + "/" + h.up, m = key in seen ? seen[key] : (seen[key] = meet(surf(h), d, h.up)); if (!m) return;
      var u = C.clr.h / 2 / C.cam.tv / m[2] * surf(h).s, q = h.w * u < 60 ? 7 / u : 0;             // u: pixels for each panel unit
      // (a little outside a small part still counts, but less than being on the one next to it)
      var e = Math.max(h.x - m[0], m[0] - h.x - h.w, h.y - m[1], m[1] - h.y - h.h, 0), z = h.w * h.h * (e ? 1 + 2 * e / q : 1);
      if (e <= q && z <= size) { best = h; size = z; h.px = Math.min(h.w, h.h) * u; }
    });
    return best;
  }
  function tap(px, py) {
    var h = hitAt(px, py), v = null, a = 1e12, d = ray(px, py), p = step(), R = 26, lit = null;
    // a tap on a part's name is a tap on the part; so is one right beside a part that's lit, however small it is from here
    var tag = C.tagA > 0.5 && (C.tagged || []).filter(function (q) { return px > q[0] - 5 && px < q[2] + 5 && py > q[1] - 5 && py < q[3] + 5; })[0];
    if (C.outside) return;
    if (tag) { if (!act(tag[5] === "c-flaps" ? "flaplever" : tag[5]) && VIEWS[tag[5]] && tag[5] !== C.view) setView(tag[5]); return; }
    if (!aboard()) return;
    if (p && !(h && h.px >= 15)) allHits().forEach(function (q) {
      if (q.look || C.hi.indexOf(q.id) < 0) return;
      var s = onScreen(P3.point(surf(q), q.x + q.w / 2, q.y + q.h / 2, q.up)), e = s ? Math.hypot(s[0] - px, s[1] - py) : 1e9; if (e < R) { R = e; lit = q; }
    });
    if (lit) { act(lit.id); return; }
    if (h && h.px >= 15) { act(h.id); return; }
    var flying = C.fr && C.fr.on, at = h && surf(h) ? meet(surf(h), d, h.up) : null;
    // too small to use from here (or nothing there): lean in to the part it's on
    [["g3x", "g5", "gmc", "gnc", "gnx", "gtr", "abrk", "trim"], ["master", "switches"]].forEach(function (list, n) {
      var m = meet(n ? P3.CONS : P3.FACE, d, 10); if (!m) return;
      list.forEach(function (k) { var r = VIEWS[k]; if (m[0] >= r[0] && m[0] <= r[0] + r[2] && m[1] >= r[1] && m[1] <= r[1] + r[3] && r[2] * r[3] < a) { v = k; a = r[2] * r[3]; if (flying) at = at || m; } });
    });
    // (the free camera stays yours: it only goes closer to the part you tapped, half of the way or a little more)
    if (flying) { a = at ? at[2] * len(d) : 0; if (a > 0.6 && fly()) C.fr.go(d.map(function (n) { return n / len(d); }), (a - 0.4) * 0.6); return; }
    if (h && h.v) v = h.v;
    if (v && v !== C.view) setView(v); else if (v && p) { if (C.free2) goStop(C.k); } else if (v && (C.free2 || C.near)) setView(C.view);      // (a miss during a step: stay close)
  }

  /* ---------------- each frame ---------------- */

  function loop(now) {
    if (!C) return;
    C.raf = requestAnimationFrame(loop);
    var dt = C.last ? Math.min(0.5, (now - C.last) / 1000) : 0; C.last = now;
    advance(dt);
    if (!C || document.hidden || C.outside) return;
    draw();
  }

  function advance(dt) {
    C.t += dt; camera(dt);
    var A = C.A, p = step(), i, n = Math.max(1, Math.ceil(dt / 0.1));
    for (i = 0; i < n; i++) { AV.tick(A, dt / n, C.fast); roll(dt / n); }
    listen();
    if (C.atis && C.t - C.atis.t > 14) C.heard = true;
    if (C.capEnd && C.t > C.capEnd) { $("ckcap").className = ""; C.capEnd = 0; }
    if (C.press && C.t - C.press.t > 0.35) { C.press.ran = true; A.tk = C.press.d; A.trim = clamp(A.trim + dt * 0.4 * A.tk, -1, 1); C.tkT = C.t + 0.1; }
    if (A.tk && C.t > C.tkT) A.tk = 0;
    A.hand = C.toe ? 0.7 : 0;                                                      // (the brake lever, while you hold Brakes)
    A.see = clamp((A.see || 0) + (behind() ? 2.5 : -2.5) * dt, 0, 1);
    A.demo = VIEWS[C.view] || !Scn() || !Scn().spotAt ? null : (Scn().spotAt(C.view) || {}).demo;      // (the pedals show how they're moved, and the sticks, with the flaperons and the elevator)
    engineWords(dt);
    C.lookT += dt;
    if (p) tellNow(p);
    if (!C.outside && C.k < C.stops.length - 1 && C.motion < 0.05 && !C.pull) { C.held += dt; if (C.held > (C.stops[C.k].s || 1.3) && !telling() && !untold()) goStop(C.k + 1); }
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
      var q = Sc.rideTo({ s: C.s, now: C.last, av: A, cab: C.cam, clear: C.clr, view: C.outside ? "chase" : "pilot", calm: !C.moving && !C.drag && !C.pull && !A.demo, stop: p && p.taxi ? C.marks[p.taxi] : C.free ? C.limit : 0 });
      if (q) { A.pos.x = q.x; A.pos.y = q.y; var dh = (q.hdg - A.pos.hdg + 540) % 360 - 180; A.pos.hdg = (A.pos.hdg + dh * (1 - Math.exp(-dt * 6)) + 360) % 360; if (dt > 0) C.turn = (C.turn || 0) + (dh * 6 - (C.turn || 0)) * Math.min(1, dt * 2); }
    } else Snd().engine(A.eng.rpm < 60 ? 0 : 0.2 + 0.8 * (A.eng.rpm - 1400) / 4100, A.eng.on);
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
    var A = C.A, want = A.brake || C.toe ? 0 : A.eng.rpm < 1800 ? clamp((A.eng.rpm - 1700) / 100 * 18, 0, 18) : clamp(18 + (A.eng.rpm - 1800) / 400 * 16, 18, 34), lim = C.limit;
    if (C.drive) {
      var m = C.marks[C.drive], left = m - 12 - C.s;
      if (!A.eng.on) { A.bat = A.valve = true; A.key = "BOTH"; A.eng.on = C.ran = true; A.eng.rpm = 1500; toast("The engine wasn't running: started again for you."); }
      if (left <= 0 || m > lim + 1) { if (m > lim + 1) toast("You don't have a clearance for that yet.", true); C.drive = null; A.thr = 0.04; A.brake = true; C.v = 0; }
      else { A.brake = false; var sp = Math.min(27, 4 + left * 0.25); A.thr += (clamp(0.055 + sp * 0.0008, 0.05, 0.075) - A.thr) * (1 - Math.exp(-dt * 2)); want = sp; }
    }
    C.v += (want - C.v) * (1 - Math.exp(-dt / (want < C.v ? (A.brake || C.toe ? 0.7 : 2.6) : 2.2)));
    if (C.v < 0.15 && want === 0) C.v = 0;
    C.s += C.v * dt * C.fast;
    if (C.s > lim) {
      C.s = lim;
      if (C.v > 1) toast(lim === 0 ? "Hold it: you don't have a taxi clearance yet. Brakes." : C.cleared === "hold" ? "Stop! That's the hold short line. Tower has to clear you across." : "That's the spot. Brakes on.", C.cleared !== "lined");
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
    clearArea(dt); C.since += dt;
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
    LEVERS.forEach(function (l) { var L = l[0] === id && leverAt(l[1]), s = L && onScreen(L.p); if (s) o.push({ c: s, r: Math.max(17, L.r * s[2]) }); });
    if (o.length || !Sc || !Sc.spotAt) return o;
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
  var SIDE = { "ref-rpm": "rlou", "ref-oilp": "rlou", "ref-oilt": "rlou", "ref-fuel": "rlou", "ref-volts": "rlou", "lamp-gen": "rlou", "lamp-bat": "lrou", "ref-hdg": "ourl", "ref-g5-hdg": "ourl", "g3x-hdg": "olru", "r-pump": "ourl", "r-ldg": "ourl", "r-nav": "ourl", rockers: "rlou", valve: "lour", key: "olru", b30: "lour", b25: "rolu", "ref-g5-baro": "rlou", "g3x-baro": "rlou" };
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
    var p = step(), ids = C.ring ? [C.ring] : p ? C.hi : C.view === "c-adjust" || C.view === "c-flaps" ? [C.view] : [], T = C.tags || {}, o = [];
    ids.forEach(function (id) {
      var S = shapes(id), b = S.length ? boxOf(S) : null; if (!b) return;
      var t = C.ring ? C.ringT : typeof T === "string" ? (o.length ? "" : T) : id in T ? T[id] : NAMES[id] || (Scn().spotAt && (Scn().spotAt(id) || {}).tag) || "";
      // (a part you can use in two places: the name goes by the first)
      o.push({ id: id, label: fill(t), shapes: S, box: b, by: S.length > 1 && S[0].soft && boxOf(S.slice(0, 1)) || b });
    });
    return o;
  }
  function draw() {
    var on = lights();
    g.setTransform(C.dpr, 0, 0, C.dpr, 0, 0); if (C.inked) g.clearRect(0, 0, C.W, C.H); C.inked = on.length > 0;
    if (!C.scene) { g.fillStyle = "#1b1f23"; g.fillRect(0, 0, C.W, C.H); }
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
    SECTIONS: D.SECTIONS, runway: function (r) { if (r) pickRwy = r; return pickRwy; }, begin: begin,
    _test: { get C() { return C; }, act: act, turn: turn, advance: advance, setView: setView, hits: allHits, hitAt: hitAt, onScreen: onScreen, tap: tap, draw: draw, VIEWS: VIEWS, P3: P3, goStop: goStop,
      lights: function () { return lights().map(function (l) { return { id: l.id, label: l.label, box: l.box.map(Math.round) }; }); } }
  };
})();
