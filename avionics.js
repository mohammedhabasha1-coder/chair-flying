/*
  CHAIR FLYING - the avionics.
  The Alpha Trainer's electrics, engine and Garmin screens: what they do (tick) and what they
  show (draw). Laid out from the user's photos of N388EA's panel: a G3X Touch, a G5, a GMC 507
  autopilot panel, and the stack: GNC 255 (COM 2 / NAV 2), GNX 375 (GPS and transponder) and
  GTR 200 (COM 1). cockpit.js puts them in the panel you tap; scene.js uses the same pictures
  on the 3D panel. Nothing here touches the page.

  Gauge colours are the POH's markings (POH-162-0040-002, section 2). The engine numbers are a
  simple model tuned to the photo (2170 RPM: 14.4 in, 1.5 GPH, 77 psi, EGT 880). Start-up times
  are made up to feel like the real thing. Practice only.
*/
(function avionics() {
  "use strict";

  // The letters on the real screens' pages and top bar are DejaVu Sans Condensed. Verdana is its twin, only wider: T() squeezes whichever one the
  // device has to the same width and height.
  var FONT = '"DejaVu Sans Condensed",Verdana,"DejaVu Sans","Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif', FIT = {};
  var CY = "#5ceae6", MG = "#f46cf4", GN = "#6cf33a", YE = "#ffe21a", RD = "#f02626", WH = "#ffffff", AM = "#ffb52e";

  // McKinney and the stations nearby (FAA data effective 24 Dec 2026).
  var COM = {
    "119.925": ["KTKI", "ATIS", "ATIS"], "121.875": ["KTKI", "GND", "GROUND"], "118.825": ["KTKI", "TWR", "TOWER"],
    "122.950": ["KTKI", "UNI", "UNICOM"], "121.350": ["KTKI", "CLR", "CLEARANCE"], "124.300": ["LONE STAR", "APP", "APPROACH"],
    "121.500": ["", "EMERG", "EMERGENCY"]
  };
  var NAV = { "114.600": ["BYP", "VORTAC"], "116.200": ["CVE", "VOR"], "113.100": ["TTT", "VOR"], "110.500": ["IGVT", "ILS 17"] };
  var BREAKERS = [["PFD 1", "5"], ["PFD 2", "5"], ["ADAHRS", "2"], ["AP SERVO", "5"], ["AP PANEL", "2"],
    ["COM 1", "7\u00bd"], ["COM 2", "7\u00bd"], ["NAV", "4"], ["XPDR", "5"], ["EIS", "2"],
    ["AUDIO PANEL", "5"], ["AIR BRAKE", "2"], ["TRIM", "2"], ["ARINC", "2"], ["USB", "3"]];

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function hdg3(h) { h = Math.round(h) % 360; if (h <= 0) h += 360; return ("00" + h).slice(-3); }
  function mhz(k) { return (k / 1000).toFixed(3); }                    // 119925 -> "119.925"

  /* ---------------- the airplane's systems ---------------- */

  function create(tail) {
    var brk = {};
    BREAKERS.forEach(function (b) { brk[b[0]] = true; });
    return {
      tail: tail || "N388EA", t: 0, clock: 8 * 3600 + 32 * 60,
      bat: false, gen: false, key: "OFF", brk: brk, bat30: true, gen25: true,
      rock: { sock: false, pump: false, ldg: false, nav: false, ckpt: false },
      thr: 0, choke: 0, brake: true, flaps: 0, valve: true, trim: 0, airbrake: "RETR", heat: false,
      eng: { on: false, rpm: 0, map: 29.4, gph: 0, oilp: 0, oilt: 55, egt: 55, ct: 55, fuelp: 0, crank: 0, ran: 0, warm: 0 },
      fuel: 11, oat: 45, volts: 12.7, amps: 0, power: false,
      up: { g3x: 0, g5: 0, gnc: 0, gtr: 0, gnx: 0, gmc: 0, ahrs: 0 }, dark: 0,      // (dark: seconds with power, up to DARK)
      g3xOk: false,                                   // the G3X's start-up page accepted
      split: false, mfd: "eng",                       // the right half is up, and which of its pages (the windows over them: g3x.js)
      gnx: { page: "start", pad: "", ident: 0, fob: 0.7, flow: 3.5 },      // (fob, flow: the fuel on board and the fuel flow a pilot typed in: numbers, not gauges)
      typing: null,                                   // a number being typed: { k: which one, s: what's typed so far }
      g5bat: 0,                                       // the G5 on its own battery: seconds left until it goes off
      fc: { rem: 5.5, used: 0 },                      // the engine page's fuel calculator: numbers you put in yourself, not a gauge
      com1: { act: 122950, sby: 122925, vol: true, mon: false, lv: 50, sq: false }, com2: { act: 122950, sby: 118825, vol: true, mon: false, lv: 50, sq: false },      // (lv: how loud, 0 to 100. sq: the squelch held open)
      nav2: { act: 114600, sby: 110500, lv: 50, id: false }, gncMode: "COM", mic: 1, both: false, rx: 0, tx: 0,
      xpdr: { code: "1200", mode: "AUTO" },
      baro: 2992, baro5: 2992, baroSet: false, qnh: 3002,
      bug: 238, altSel: 1600, crs: 359, ap: "", pOff: 0,      // (ap: the lit keys of its panel, from autopilot.js. pOff: the airplane symbol moved up or down, set on the G5)
      elev: 589, pos: { x: 567, y: -1244, hdg: 90 }, gs: 0
    };
  }

  var G5_LEFT = 45.5;                                 // how long the G5 stays on once its power is gone (in the user's preflight video it shows 43 two seconds after)

  // The screens and radios stay dark this long after the power comes on: the first of them lights up at 10 seconds (the user's wish)
  var DARK = 9.4;
  function darkLeft(A) { return A.power && !A.up.g3x && !A.up.gnx ? Math.max(0, DARK + 0.6 - A.dark) : 0; }
  // What a number shows while you type a new one (with a little line behind it)
  function typed(A, k, s) { return A.typing && A.typing.k === k && A.typing.s ? A.typing.s + "_" : s; }

  function erpm(A) { return A.eng.rpm; }
  function g3xReady(A) { return A.up.g3x > 9 && A.g3xOk; }
  function airOk(A) { return A.up.ahrs > 9; }
  function attOk(A) { return A.up.ahrs > 19; }          // sky and ground come up, with AHRS ALIGN still over them
  function hdgOk(A) { return A.up.ahrs > 23; }          // the picture of the ground (green), with the runways
  function alignOk(A) { return A.up.ahrs > 27; }        // done: AHRS ALIGN is gone
  function gnxPage(A) { return A.up.gnx <= 0 ? "off" : A.up.gnx < 2 ? "black" : A.up.gnx < 9 ? "splash" : A.gnx.page; }
  function testing(A) { return gnxPage(A) === "test" && A.brk.ARINC; }     // the GPS sends its test picture to the G3X and G5
  // The GPS's word to the G3X and the G5 over the ARINC line. linked: it's up and talking. guide: where you're going, or null: name, dtk (the desired track),
  // brg, dis, dev (the needle: -1 to 1 is the full two dots, + is to the right), to, phase, xtk, rows (the flight plan), gp (the glidepath: null, or -1 to 1, + is above you).
  // On its Instrument Test page: the test picture.
  function linked(A) { return !!A.brk.ARINC && /^(home|test)$/.test(gnxPage(A)); }
  var PHASE = { "LNAV/VNAV": "L/VNAV", DPRT: "TERM", MAPR: "TERM", VISUAL: "APR" };      // (the words the G3X has for them, p. 71)
  function guide(A) {
    if (testing(A)) return { test: true, name: "GARMN", dtk: 150, brg: 135, dis: 10, dev: -0.5, to: true, phase: "LPV", gp: 0.5, xtk: 0, rows: [{ w: { id: "GARMN", k: "I" }, act: true, dtk: 150, dis: 10 }] };
    var G = typeof window === "undefined" ? null : window.ChairFlyingGPS, n = G && A.gps && linked(A) ? G.nav(A) : null; if (!n) return null;
    return { name: n.w.id, dtk: n.dtk, brg: n.brg, dis: n.dis, dev: n.xtk / n.full, to: n.to, phase: PHASE[n.phase] || n.phase || (n.term ? "TERM" : "ENR"), gp: n.gp ? n.gp.dev : null, xtk: Math.abs(n.xtk), rows: G.route(A), mode: n.obs ? "OBS" : n.susp ? "SUSP" : "" };
  }
  // The G3X's own pages and flight plan are g3x.js's. It follows the GPS, or its own flight plan
  function X3() { return typeof window === "undefined" ? null : window.ChairFlyingG3X || null; }
  function guideX(A) { var x = X3(); return x && x.src(A) !== "EXT" ? x.guide(A) : guide(A); }
  function gpsMsg(A) { var G = typeof window === "undefined" ? null : window.ChairFlyingGPS; return testing(A) || !!(G && A.gps && linked(A) && A.gps.msgs && A.gps.msgs.length); }      // the GPS has a message for you
  // The GPS's databases and the day each one runs out: its start page's list, for its Database Info page
  function dbs() { return [["Navigation", DB.nav, short2(DB.navEnd)], ["Basemap", DB.yr + "M1", ""], ["OBST/HOT", DB.yr + "B" + DB.n, short2(DB.end)], ["SafeTaxi", DB.yr + "S" + DB.n, short2(DB.end)], ["Terrain", "20T1", ""]]; }
  // What the altimeters read: a hundredth of an inch is about 10 ft.
  function altOf(A, b) { return A.elev - 9 + (b - A.qnh) * 10; }      // (a hair low, as real ones are: within the 75 ft you check for)

  // dt: seconds of real time. fast: how many times faster the engine warms up.
  function tick(A, dt, fast) {
    var e = A.eng, i, k;
    A.t += dt; A.clock += dt * (fast || 1);
    var genOn = A.gen && A.gen25 && e.on && e.rpm > 1600;
    A.power = (A.bat && A.bat30) || genOn;
    A.genFail = A.power && !genOn;
    var on = { g3x: A.brk["PFD 1"], g5: A.brk["PFD 2"], gnc: A.brk["COM 2"] && A.com2.vol, gtr: A.brk["COM 1"] && A.com1.vol,
      gnx: A.brk.XPDR, gmc: A.brk["AP PANEL"], ahrs: A.brk.ADAHRS };
    A.dark = !A.power ? 0 : A.up.g3x || A.up.gnx ? DARK : Math.min(DARK, A.dark + dt);
    var g5was = A.up.g5, wake = A.dark >= DARK; for (k in on) A.up[k] = A.power && on[k] && (wake || A.up[k]) ? A.up[k] + dt : 0;
    if (A.g5off) { A.up.g5 = 0; A.g5bat = 0; } else if (A.up.g5) { A.g5bat = 0; A.g5keep = false; } else if (g5was < 6.5) A.g5bat = 0; else if (A.g5keep) A.up.g5 = g5was + dt; else { A.g5bat = (A.g5bat || G5_LEFT) - dt; if (A.g5bat > 0) A.up.g5 = g5was + dt; else A.g5bat = 0; }      // power gone: the G5 counts down on its battery first
    if (!A.up.g3x) { A.g3xOk = false; A.split = false; A.baroSet = false; }
    if (!A.up.gnx) { A.gnx.page = "start"; A.gnx.pad = ""; if (A.typing && A.typing.gps) A.typing = null; }

    // The engine: it needs fuel, a magneto and the starter, and catches after a second and a half.
    var mags = A.key === "BOTH" || A.key === "START" || A.key === "R" || A.key === "L", cranking = A.key === "START" && A.power;
    if (cranking && !e.on) {
      e.crank += dt;
      if (e.crank > 1.5 && A.valve && A.fuel > 0.2 && A.thr < 0.45 && (e.oilt > 100 || A.choke > 0.3)) e.on = true;
    } else e.crank = 0;
    if (e.on && (!mags || !A.valve)) e.on = false;
    var want = !e.on ? (cranking ? 280 : 0) : 1420 + 4080 * Math.pow(A.thr, 0.92);
    if (e.on && (A.key === "R" || A.key === "L")) want -= (A.key === "R" ? 90 : 120) * want / 4000;    // the drop on one ignition circuit
    if (e.on && A.choke > 0.3 && e.oilt > 110) want -= 180 * A.choke;                                     // choke left on when it's warm
    k = 1 - Math.exp(-dt / (want > e.rpm ? 0.7 : 0.5));
    e.rpm += (want - e.rpm) * k;
    if (e.rpm < 5 && want === 0) e.rpm = 0;
    var r = clamp((e.rpm - 1400) / 4100, 0, 1), f = e.on ? 1 : 0, x = dt * (fast || 1);
    function to(name, v, tau, d) { e[name] += (v - e[name]) * (1 - Math.exp(-d / tau)); }
    to("map", f ? 11.7 + 15.6 * r : 29.4, 0.5, dt);
    to("gph", f ? 1.12 + 5.4 * Math.pow(r, 1.6) + A.choke * 0.4 : 0, 0.5, dt);
    to("fuelp", f || A.rock.pump && A.power ? 4.4 + (A.rock.pump ? 0.6 : 0) - 0.5 * r : 0, 0.6, dt);
    to("oilt", f ? 178 + 38 * r : A.oat + 10, f ? 260 / (0.7 + r) : 2400, x);
    to("ct", f ? 172 + 28 * r : A.oat + 10, f ? 200 / (0.7 + r) : 1800, x);
    to("egt", f ? 850 + 560 * Math.pow(r, 0.75) : A.oat + 10, f ? 7 : 60, dt);
    to("oilp", f ? clamp(43 + 14 * r + (190 - e.oilt) * 0.235, 20, 90) : cranking ? 12 : 0, f ? 1.8 : 1.2, dt);
    if (f) { e.ran += x; i = e.gph / 3600 * x; A.fuel = Math.max(0, A.fuel - i); A.fc.used += i; A.fc.rem = Math.max(0, A.fc.rem - i); A.gnx.fob = Math.max(0, A.gnx.fob - A.gnx.flow / 3600 * x); }
    var vw = !A.power ? 0 : genOn ? 13.9 : cranking ? 10.6 : 12.7 - (A.rock.ldg ? 0.2 : 0);
    A.volts += (vw - A.volts) * (1 - Math.exp(-dt / 0.6));
    A.amps = !A.power ? 0 : genOn ? 6.2 : -(5 + (A.rock.ldg ? 4 : 0) + (A.rock.nav ? 2 : 0) + (cranking ? 60 : 0));
    if (A.gnx.ident > 0) A.gnx.ident -= dt;
    return A;
  }

  /* ---------------- drawing helpers ---------------- */

  // px: 0.7 of it is a capital's height. x, y: the text's edge (or middle, see al), and a little under the capitals' middle. max: squeezed together to
  // fit in that width.
  function fit(g, w, px) {
    var m = FIT[w];
    if (!m) {
      g.save(); g.textAlign = "left"; g.textBaseline = "alphabetic"; g.font = w + " 100px " + FONT;
      var cap = g.measureText("H").actualBoundingBoxAscent || 72, d = g.measureText("0123456789").width / 10; g.restore();
      m = FIT[w] = [70 / cap, clamp((w === "normal" ? 55 : 60) / (d * 70 / cap), 0.7, 1.12)];
    }
    g.font = w + " " + (px * m[0]).toFixed(2) + "px " + FONT; return m[1];
  }
  function wide(g, s, px, w) { var k = fit(g, w || "bold", px); return g.measureText(s).width * k; }
  function T(g, s, x, y, px, col, al, w, max) {
    var k = fit(g, w || "bold", px), n; g.fillStyle = col || WH; g.textAlign = al || "left"; g.textBaseline = "alphabetic";
    if (max && (n = g.measureText(s).width * k) > max) k *= max / n;
    g.save(); g.translate(x, y + px * 0.276); g.scale(k, 1); g.fillText(s, 0, 0); g.restore();
  }

  // The flight screen's own letters: narrow and square, like the real G3X's and G5's. Drawn with a pen, so every device shows the same ones.
  // Each is 4.8 wide and 8.4 high (from the middle of the pen's line); the next one starts 7.1 further on.
  var PEN = {
    0: "M1.7 0H3.1Q4.8 0 4.8 1.7V6.7Q4.8 8.4 3.1 8.4H1.7Q0 8.4 0 6.7V1.7Q0 0 1.7 0Z", 1: "M.7 1.8L2.4 .2V8.4M.7 8.4H4.1",
    2: "M0 1.9V1.7Q0 0 1.7 0H3.1Q4.8 0 4.8 1.7V2.4Q4.8 3.6 4 4.4L.1 8.2V8.4H4.8", 3: "M0 1.6Q0 0 1.7 0H3Q4.7 0 4.7 1.7V2.4Q4.7 4.1 3 4.1H1.9M3 4.1Q4.8 4.1 4.8 5.8V6.7Q4.8 8.4 3.1 8.4H1.7Q0 8.4 0 6.8",
    4: "M3.7 8.4V0L0 5.8V6.2H5", 5: "M4.6 0H.3V3.7H3.1Q4.8 3.7 4.8 5.4V6.7Q4.8 8.4 3.1 8.4H1.7Q0 8.4 0 6.8", 6: "M4.7 1.6Q4.7 0 3.1 0H1.7Q0 0 0 1.7V6.7Q0 8.4 1.7 8.4H3.1Q4.8 8.4 4.8 6.7V5.5Q4.8 3.8 3.1 3.8H0",
    7: "M0 0H4.8V.7L2 8.4", 8: "M1.7 4.1Q.1 4.1 .1 2.5V1.6Q.1 0 1.7 0H3.1Q4.7 0 4.7 1.6V2.5Q4.7 4.1 3.1 4.1ZQ0 4.1 0 5.8V6.7Q0 8.4 1.7 8.4H3.1Q4.8 8.4 4.8 6.7V5.8Q4.8 4.1 3.1 4.1",
    9: "M.1 6.8Q.1 8.4 1.7 8.4H3.1Q4.8 8.4 4.8 6.7V1.7Q4.8 0 3.1 0H1.7Q0 0 0 1.7V2.9Q0 4.6 1.7 4.6H4.8",
    A: "M0 8.4V2.4L1.5 0H3.3L4.8 2.4V8.4M0 5.4H4.8", B: "M0 0H3Q4.6 0 4.6 1.6V2.5Q4.6 4.1 3 4.1H0M3 4.1Q4.8 4.1 4.8 5.8V6.7Q4.8 8.4 3.1 8.4H0V0", C: "M4.8 1.9V1.7Q4.8 0 3.1 0H1.7Q0 0 0 1.7V6.7Q0 8.4 1.7 8.4H3.1Q4.8 8.4 4.8 6.7V6.5",
    D: "M0 0H2.8Q4.8 0 4.8 2V6.4Q4.8 8.4 2.8 8.4H0Z", E: "M4.6 0H0V8.4H4.6M0 4.1H3.6", F: "M4.6 0H0V8.4M0 4.1H3.6", G: "M4.8 1.9V1.7Q4.8 0 3.1 0H1.7Q0 0 0 1.7V6.7Q0 8.4 1.7 8.4H3.1Q4.8 8.4 4.8 6.7V4.6H2.9", H: "M0 0V8.4M4.8 0V8.4M0 4.1H4.8",
    I: "M.9 0H3.9M2.4 0V8.4M.9 8.4H3.9", J: "M4.4 0V6.7Q4.4 8.4 2.8 8.4H1.6Q0 8.4 0 6.8", K: "M0 0V8.4M4.7 0L.3 4.6M1.9 3.3L4.8 8.4", L: "M0 0V8.4H4.6", M: "M0 8.4V0L2.4 3.8L4.8 0V8.4", N: "M0 8.4V0L4.8 8.4V0", P: "M0 8.4V0H3.1Q4.8 0 4.8 1.7V2.9Q4.8 4.6 3.1 4.6H0",
    Q: "M1.7 0H3.1Q4.8 0 4.8 1.7V6.7Q4.8 8.4 3.1 8.4H1.7Q0 8.4 0 6.7V1.7Q0 0 1.7 0ZM3 6.2L5 8.9", R: "M0 8.4V0H3.1Q4.8 0 4.8 1.7V2.7Q4.8 4.4 3.1 4.4H0M2.7 4.6L4.8 8.4", S: "M4.7 1.7Q4.7 0 3 0H1.8Q.1 0 .1 1.7V2.3Q.1 3.7 1.6 4L3.2 4.3Q4.8 4.6 4.8 6.1V6.7Q4.8 8.4 3.1 8.4H1.7Q0 8.4 0 6.7",
    T: "M0 0H4.8M2.4 0V8.4", U: "M0 0V6.7Q0 8.4 1.7 8.4H3.1Q4.8 8.4 4.8 6.7V0", V: "M0 0L2.4 8.2L4.8 0", W: "M0 0L.8 8.2L2.4 3.6L4 8.2L4.8 0", X: "M0 0L4.8 8.4M4.8 0L0 8.4", Y: "M0 0L2.4 4.4L4.8 0M2.4 4.4V8.4", Z: "M0 0H4.8L0 8.4H4.8",
    "-": "M.6 4.4H4.2", "_": "M-.3 8.4H4.3", "+": "M.2 4.6H4.6M2.4 2.4V6.8", "/": "M.3 8.8L4.5 -.4", ".": "M.1 8.3H.3", ":": "M.4 2.6H.6M.4 7H.6", "\u00b0": "M.9 -.4H1.7Q2.5 -.4 2.5 .4V1.2Q2.5 2 1.7 2H.9Q.1 2 .1 1.2V.4Q.1 -.4 .9 -.4Z"
  }, PENW = { ".": 2.7, ":": 3.2, "\u00b0": 4.3, " ": 5.4 }, NIB = {};
  PEN.O = PEN[0];
  function penWidth(s) { for (var i = 0, w = 0; i < s.length; i++) w += PENW[s[i]] || 7.1; return w - 0.8; }
  // (px, x, y, al, max: like T's. edge: a dark line round the letters, for those that stand on the picture)
  function P(g, s, x, y, px, col, al, max, edge) {
    s = String(s); var k = px * 0.7 / 9.95, w = penWidth(s), kx = k, i, c, n; if (max && w * k > max) kx = max / w;
    g.save(); g.translate(x - (al === "right" ? w : al === "center" ? w / 2 : 0) * kx + 0.78 * kx, y - px * 0.074 - 4.2 * k); g.scale(kx, k); g.lineCap = "square"; g.lineJoin = "round"; g.miterLimit = 3;
    for (n = edge ? 0 : 1; n < 2; n++) {
      g.strokeStyle = n ? col || WH : "rgba(0,0,0,.62)"; g.lineWidth = n ? 1.8 : 3.9; g.save();
      for (i = 0; i < s.length; i++) { c = s[i]; if (PEN[c]) { if (!NIB[c]) NIB[c] = new Path2D(PEN[c]); g.stroke(NIB[c]); } g.translate(PENW[c] || 7.1, 0); }
      g.restore();
    }
    g.restore();
  }
  function rr(g, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  function box(g, x, y, w, h, r, fill, stroke, lw) {
    rr(g, x, y, w, h, r);
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw || 1.5; g.stroke(); }
  }
  function line(g, x0, y0, x1, y1, col, w) { g.strokeStyle = col; g.lineWidth = w || 2; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
  function poly(g, pts, fill, stroke, lw) {
    g.beginPath(); pts.forEach(function (p, i) { if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); g.closePath();
    if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw || 1; g.stroke(); }
  }
  function ring(g, x, y, r, col, w) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.strokeStyle = col; g.lineWidth = w || 2; g.stroke(); }
  function dot(g, x, y, r, col) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = col; g.fill(); }
  function redX(g, x, y, w, h) { g.fillStyle = "rgba(0,0,0,.8)"; g.fillRect(x, y, w, h); line(g, x, y, x + w, y + h, RD, 4); line(g, x + w, y, x, y + h, RD, 4); }
  function btn(g, x, y, w, h, s, px, col) {
    var q = g.createLinearGradient(0, y, 0, y + h); q.addColorStop(0, "#56616c"); q.addColorStop(0.5, "#232b33"); q.addColorStop(1, "#10151a");
    box(g, x, y, w, h, 7, q, "#a9b3bb", 1.5); T(g, s, x + w / 2, y + h / 2 + 1, px || 20, col || WH, "center");
  }

  /* ---------------- the runway, as the G3X's synthetic vision draws it ---------------- */
  // Rectangles in feet, x = north, y = east (the same numbers as scene.js).
  function rect(x0, x1, y0, y1) { return [[x0, y0], [x0, y1], [x1, y1], [x1, y0]]; }
  var RWY = rect(-4035, 4035, -75, 75);

  // The two numbers on it: 36 at the south end, 18 at the north, each made of bars 60 feet high (which bars: like a clock radio's)
  var SEG = { t: [50, 60, -10, 10], m: [26, 34, -10, 10], b: [0, 9, -10, 10], l1: [30, 60, -10, -5], l2: [0, 30, -10, -5], r1: [30, 60, 5, 10], r2: [0, 30, 5, 10] }, DIG = { 1: ["r1", "r2"], 3: ["t", "m", "b", "r1", "r2"], 6: ["t", "m", "b", "l1", "l2", "r2"], 8: ["t", "m", "b", "l1", "l2", "r1", "r2"] };
  function numbers(g, A, cx, hy, F) { [["36", 1], ["18", -1]].forEach(function (n) { if (Math.cos(A.pos.hdg * Math.PI / 180) * n[1] < 0.2) return; n[0].split("").forEach(function (c, i) { DIG[c].forEach(function (k) { var s = SEG[k], x = -3890, y = i ? 15 : -15; ground(g, A, cx, hy, F, rect((x + s[0]) * n[1], (x + s[1]) * n[1], (y + s[2]) * n[1], (y + s[3]) * n[1]), "#fff"); }); }); }); }
  function ground(g, A, cx, hy, F, pts, col, edge) {
    var h = A.pos.hdg * Math.PI / 180, c = Math.cos(h), s = Math.sin(h), near = 6, eye = A.fly ? Math.max(14, A.elev - 589) : 14;
    var q = pts.map(function (p) { var dx = p[0] - A.pos.x, dy = p[1] - A.pos.y; return [dx * c + dy * s, -dx * s + dy * c]; }), out = [];
    q.forEach(function (a, i) {
      var b = q[(i + 1) % q.length];
      if (a[0] > near) out.push(a);
      if ((a[0] > near) !== (b[0] > near)) { var f = (near - a[0]) / (b[0] - a[0]); out.push([near, lerp(a[1], b[1], f)]); }
    });
    if (out.length > 2) poly(g, out.map(function (p) { return [cx + F * p[1] / p[0], hy + F * eye / p[0]]; }), col, edge, edge ? 2 : 0);
  }

  // The databases' cycles for today: a new navigation one every 28 days (2601 began on 22 January 2026), the others every 56
  var DB = (function () {
    var D = 864e5, b = Date.UTC(2026, 0, 22), n = Math.max(0, Math.floor((Date.now() - b) / D / 28)), M = "JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC".split(" ");
    function cycle(days, k) {
      var t = b + k * days * D, a = new Date(t), y = a.getUTCFullYear(), e = new Date(t + days * D), no = 1 + Math.floor((t - Date.UTC(y, 0, 1)) / D / days);
      return { y: String(y).slice(2), n: no, end: ("0" + e.getUTCDate()).slice(-2) + "-" + M[e.getUTCMonth()] + "-" + e.getUTCFullYear() };
    }
    var a = cycle(28, n), c = cycle(56, Math.floor(n / 2));
    return { nav: a.y + ("0" + a.n).slice(-2), navEnd: a.end, yr: c.y, n: c.n, end: c.end };
  })();
  function short2(d) { return d.replace(/-20(\d\d)$/, "-$1"); }

  /* ---------------- G3X Touch ---------------- */

  // GARMIN with its blue triangle over the N. y: the letters' middle, w: how wide
  function logo(g, cx, y, w, a) {
    g.save(); if (a !== undefined) g.globalAlpha = a;
    g.font = 'bold 100px Arial,"Helvetica Neue",Roboto,sans-serif'; g.textAlign = "left"; g.textBaseline = "alphabetic"; g.fillStyle = WH;
    var k = w / g.measureText("GARMIN").width, h = k * 71.6; g.save(); g.translate(cx - w / 2, y + h / 2); g.scale(k, k); g.fillText("GARMIN", 0, 0); g.restore();
    var x = cx + w * 0.415, b = y - h / 2 - w * 0.03, q = g.createLinearGradient(x - w * 0.06, b, x + w * 0.05, b - w * 0.08); q.addColorStop(0, "#1787d8"); q.addColorStop(1, "#62d0cf");
    poly(g, [[x - w * 0.06, b], [x + w * 0.06, b], [x, b - w * 0.1]], q); dot(g, cx + w * 0.52, y + h / 2 - w * 0.008, w * 0.009, WH);
    g.restore();
  }
  // A database's sign on the start-up pages. k: how big, 1 is 20 across
  function sign(g, n, x, y, k) {
    var i, c, d;
    g.save(); g.translate(x, y); g.scale(k, k);
    if (n === "nav") { poly(g, [[0, -11], [11, 0], [0, 11], [-11, 0]], "#d86ab8", "#f0b8de", 1); line(g, -4, 3, 4, -3, WH, 2); dot(g, 0, 0, 1.6, WH); }
    else if (n === "chart") { box(g, -8.5, -10, 17, 20, 1.5, "#d5e6d0", "#5f8f57", 1.2); line(g, -4, 5, 5, -4, "#4c9a44", 2.4); line(g, 5, -4, 5, 4, "#4c9a44", 1.6); }
    else if (n === "taxi") { box(g, -10.5, -9, 21, 18, 2, "#f2c01c"); T(g, "A\u2192", 0, 1, 13, "#14181c", "center"); }
    else if (n === "obst") { for (i = 0; i < 8; i++) { c = Math.cos(i * Math.PI / 4 + 0.39); d = Math.sin(i * Math.PI / 4 + 0.39); if (d < 0.8) line(g, c * 3, d * 3 - 3, c * 9.5, d * 9.5 - 3, WH, 1.5); } line(g, 0, -4, -5, 10, WH, 2); line(g, 0, -4, 5, 10, WH, 2); line(g, -3, 5, 3, 5, WH, 1.4); }
    else if (n === "terr") { poly(g, [[-11, 9], [-3, -9], [4, 9]], "#e2452f"); poly(g, [[-3, 9], [4, -4], [11, 9]], "#f0b41e"); }
    else if (n === "book") { poly(g, [[0, -6], [-10, -10], [-10, 5], [0, 10], [10, 5], [10, -10]], "#4fae3a", "#bfe6b2", 1); line(g, 0, -6, 0, 10, "#d8f0d0", 1.4); }
    else if (n === "map") { box(g, -10, -9, 20, 18, 1.5, "#dfe6d8"); line(g, -3.4, -9, -3.4, 9, "#93ab84", 1.4); line(g, 3.4, -9, 3.4, 9, "#93ab84", 1.4); }
    else { poly(g, [[-9, -9], [0, -11], [9, -9], [9, 2], [0, 11], [-9, 2]], "#3f78c8", WH, 1.6); g.fillStyle = "#c8372f"; g.fillRect(-8, -9, 16, 5); }
    g.restore();
  }

  // hits: a list the tappable parts are added to ([id, x, y, w, h], in the screen's own units).
  // W: how wide (1280 is the real shape; the 3D panel's opening is a bit wider). H is always 768.
  function g3x(g, A, W, hits) {
    W = W || 1280; hits = hits || [];
    g.save(); g.beginPath(); g.rect(0, 0, W, 768); g.clip();
    g.fillStyle = "#000"; g.fillRect(0, 0, W, 768);
    var up = A.up.g3x, cx = W / 2;
    if (up <= 1.6) { if (up > 0.7) { g.fillStyle = "rgba(60,70,90," + (up - 0.7) * 0.25 + ")"; g.fillRect(0, 0, W, 768); } g.restore(); return; }
    if (up < 9) {                                                  // a small GARMIN on black, then Please Wait under it with a turning ring
      var a = clamp((up - 1.6) / 1, 0, 1), i;
      if (up < 4.6) { logo(g, cx, 384, 218, a); g.restore(); return; }
      logo(g, cx, 330, 218); T(g, "Please Wait\u2026", cx, 436, 21, WH, "center", "normal");
      for (i = 0; i < 14; i++) { g.strokeStyle = "rgba(70,160,222," + (i / 13).toFixed(2) + ")"; g.lineWidth = 9; g.beginPath(); g.arc(cx, 494, 19, up * 5 + i * 0.36, up * 5 + i * 0.36 + 0.4); g.stroke(); }
      ["GDU 460", "G3X Touch\u2122 System", "Copyright Garmin Ltd.", "or its subsidiaries"].forEach(function (t, n) { T(g, t, cx, 606 + n * 21, 16, "#c9d0d6", "center", "normal"); });
      g.restore(); return;
    }
    // Then the flight screen on the left, still lining itself up, and on the right the databases, until you touch Continue
    var ok = A.g3xOk, split = !ok || A.split, R = split ? Math.round(W * 0.58) : W, X0 = 162, none = [], x3 = X3(), eng; if (x3) x3.tick(A); split = !ok || A.split; R = split ? Math.round(W * 0.58) : W; eng = ok && split && (!x3 || x3.engine(A));
    cx = split ? (X0 + R) / 2 - 22 : 719.5 + (W - 1280) / 2;
    pfd(g, A, X0, R, cx, W, split, ok ? hits : none);
    if (!ok) dates(g, R, W, hits); else if (split && x3) x3.pane(g, A, R, W, hits, engPage);
    eis(g, A, ok ? hits : none, eng);
    cns(g, A, W, ok ? hits : none, !ok);
    // the foot: what the knobs do, the timers
    var q = g.createLinearGradient(0, 746, 0, 768); q.addColorStop(0, "#5b646c"); q.addColorStop(0.45, "#2b3239"); q.addColorStop(1, "#14181c");
    g.fillStyle = q; g.fillRect(0, 746, W, 22); line(g, 0, 746, W, 746, "#939ba2", 1.5);
    var ro = ok && x3 ? x3.roles(A) : { l: ["Heading", "Altitude"], r: ["", "Baro"] }, lp = 15.5 * Math.min(1, (Math.max(cx - 719.5, -255) + 384) / (wide(g, ro.l[0], 15.5) + wide(g, ro.l[1], 15.5) || 1)), lw = wide(g, ro.l[0], lp); T(g, ro.l[0], 4, 757.5, lp); T(g, "\u27f3", (ro.l[0] ? lw : -6) + 14, 757, 17, CY); T(g, ro.l[1], (ro.l[0] ? lw : -6) + 32, 757.5, lp);
    var s = Math.floor(A.clock) % 86400, hh = Math.floor(s / 3600), e = Math.floor(x3 ? x3.timer(A) : 0), fx = Math.max(cx - 719.5, -255);
    function two(n) { return ("0" + Math.floor(n)).slice(-2); }
    [[421, "TMR", (e < 3600 ? "" : Math.floor(e / 3600) + ":") + two(e / 60 % 60) + ":" + two(e % 60), 526], [530, "OAT", A.up.ahrs > 5 ? x3 ? x3.temp(A, A.oat) : A.oat + "\u00b0F" : "--", 619],
      [624.5, "TIME", x3 ? x3.time(A) : (hh % 12 || 12) + ":" + two(s / 60 % 60) + ":" + two(s % 60) + (hh < 12 ? "am" : "pm"), 757], [762.5, "", "", 0]].forEach(function (c) {
      line(g, fx + c[0], 748, fx + c[0], 767, "#c3c9ce", 1.5); T(g, c[1], fx + c[0] + 6, 757.5, 15); T(g, c[2], fx + c[3], 757.5, 15, WH, "right");
    });
    var ms = ok && x3 ? x3.news(A) : 0, mc = ms > 1 && A.t % 1 < 0.5 ? YE : ms ? WH : "#98a1a9"; T(g, "Messages", fx + 773, 757.5, 15, mc); ring(g, fx + 869, 757, 7, ms ? mc : "#c3c9ce", 1.5); T(g, "i", fx + 869, 757.5, 11, ms ? mc : "#c3c9ce", "center");
    if (ok && x3) x3.foot(A, fx, hits);
    if (!ok) T(g, "Continue", W - 8, 757.5, 15.5, WH, "right");
    else { lw = wide(g, ro.r[1], 15.5); T(g, ro.r[1], W - 8, 757.5, 15.5, WH, "right"); T(g, "\u27f3", W - 18 - lw, 757, 17, CY, "center"); if (ro.r[0]) T(g, ro.r[0], W - 30 - lw, 757.5, 15.5, WH, "right"); }
    if (ok && x3) x3.windows(g, A, R, W, hits);
    g.restore();
  }

  // The right half while it starts: the databases and when they run out, then Continue (as on a sister airplane's screen in the user's preflight video;
  // the yellow note is in our own words)
  function dates(g, x, W, hits) {
    var q = g.createLinearGradient(0, 66, 0, 746), w = W - x, c = x + w / 2; q.addColorStop(0, "#3a4356"); q.addColorStop(0.2, "#1c2333"); q.addColorStop(1, "#39435c"); g.fillStyle = q; g.fillRect(x, 66, w, 680);
    line(g, x + 1, 66, x + 1, 746, "#aeb6c4", 3);
    q = g.createLinearGradient(0, 72, 0, 106); q.addColorStop(0, "#7d848e"); q.addColorStop(0.55, "#2a3038"); q.addColorStop(1, "#05070a"); box(g, x + 9, 72, w - 15, 572, 3, "#05070a"); g.fillStyle = q; g.fillRect(x + 10, 73, w - 17, 33); box(g, x + 9, 72, w - 15, 572, 3, null, "#e8ecef", 2.4);
    T(g, "Databases", c, 91, 24, WH, "center");
    [["nav", "USA Navigation Data " + DB.nav, DB.navEnd], ["chart", "US FliteCharts " + DB.nav, DB.navEnd], ["taxi", "US SafeTaxi " + DB.yr + "S" + DB.n, DB.end], ["obst", "US/Canada Obstacles " + DB.yr + "B" + DB.n, DB.end],
      ["terr", "Worldwide-9 Terrain 20T1", ""], ["book", "AOPA US Directory Data " + DB.yr + "D" + DB.n, ""], ["map", "US IFR/VFR Charts " + DB.nav, ""]].forEach(function (r, i) {
      var y = 130 + i * 37; sign(g, r[0], x + 31, y, 1.2); T(g, r[1], x + 52, y, 19); if (r[2]) T(g, "Expires " + r[2], W - 17, y, 19, WH, "right");
    });
    hits.push(["ref-dates", x + 12, 111, w - 22, 264]);
    line(g, x + 14, 556, W - 12, 556, "#e8ecef", 1.8);
    ["Maps and terrain here are only a general", "reference, to help you know where you are.", "Look outside."].forEach(function (t, i) { T(g, t, c, 578 + i * 23.5, 18.5, YE, "center"); });
    q = g.createLinearGradient(0, 656, 0, 734); q.addColorStop(0, "#4b535e"); q.addColorStop(0.4, "#11161c"); q.addColorStop(1, "#05070a"); box(g, c - 128, 656, 256, 78, 3, q, "#7cc9ec", 5);
    T(g, "Continue", c, 696, 25, WH, "center"); hits.push(["g3x-accept", c - 150, 648, 300, 96]);
  }

  // The places on this screen are measured from the user's photo of the lit panel, laid out flat.
  function cell(g, x, w, a, b, c, col, bpx) {
    var q = g.createLinearGradient(0, 4, 0, 63), two = c === null, w0 = 0;       // (two: a title and a value, without a name under them)
    q.addColorStop(0, "#a2a8ae"); q.addColorStop(0.1, "#737b83"); q.addColorStop(0.42, "#1b212a"); q.addColorStop(1, "#090d13");
    if (!cell.bare) { g.fillStyle = q; g.fillRect(x, 4, w, 59); }
    if (a) {
      var t = a.split("|"), y = two ? 22.5 : 15.5;                          // "COM 1|RX": what comes after the bar is green
      if (t[1]) w0 = wide(g, " " + t[1], 17.5);
      T(g, t[0], x + (w - w0) / 2, y, 17.5, WH, "center"); if (t[1]) T(g, t[1], x + (w - w0) / 2 + wide(g, t[0], 17.5) / 2 + 4, y, 17.5, GN);
    }
    if (b) T(g, b, x + w / 2, two ? 45 : a ? 36 : 33.5, bpx || 27.5, col || WH, "center", 0, w - 7);
    if (c) T(g, c, x + w / 2, 54, 15, WH, "center", 0, w - 7);
  }
  function rx(A, n) { return A.rx === n || A.rxs === n; }      // (rxs: the ATIS on the other COM, while both are on)
  function station(k, A) { var s = COM[mhz(k)], r = RX(); return s ? (s[0] + " " + s[2]).trim() : r && A ? r.full(A, k) : ""; }
  function cns(g, A, W, hits, bare) {
    var k = W / 1280;
    g.save(); g.scale(k, 1); cell.bare = bare;
    g.fillStyle = "#05070c"; g.fillRect(0, 0, 1280, 66);
    var no = "---.---", c1 = A.up.gtr > 3, c2 = A.up.gnc > 3, tx1 = A.tx > 0 && A.mic === 1, tx2 = A.tx > 0 && A.mic === 2;
    cell(g, 2, 117, "COM 1" + (tx1 ? "|TX" : rx(A, 1) ? "|RX" : ""), c1 ? mhz(A.com1.act) : no, c1 ? station(A.com1.act, A) : "", A.mic === 1 ? GN : WH);
    cell(g, 119, 120, "STBY", c1 ? mhz(A.com1.sby) : no, c1 ? station(A.com1.sby, A) : "", CY);
    cell(g, 243, 79, "", "Audio", "", WH, 19.5);
    // (COM 1's arrow points right, COM 2's left, on the other side: with both on, both are lit)
    [[322, "MIC", A.mic === 1, A.mic === 2], [403, "COM", A.mic === 1 || A.both, A.mic === 2 || A.both]].forEach(function (q) {
      cell(g, q[0], 81, q[1], "", "");
      if (q[2]) { poly(g, [[q[0] + 43, 29], [q[0] + 43, 55.5], [q[0] + 73, 42]], GN); T(g, "1", q[0] + 47, 42.5, 16, "#0b3a08"); }
      if (q[3]) { poly(g, [[q[0] + 38, 29], [q[0] + 38, 55.5], [q[0] + 8, 42]], GN); T(g, "2", q[0] + 34, 42.5, 16, "#0b3a08", "right"); }
    });
    var xm = xpdrMode(A), xv = xm ? (A.gnx.ident > 0 ? "ID" : xm) : "";
    cell(g, 487, 124, "XPDR", "", null); T(g, xm ? A.xpdr.code : "----", xv ? 494 : 549, 45, 27.5, xm === "STBY" ? WH : GN, xv ? "left" : "center", 0, 62); if (xv) T(g, xv, 604, 46, 19, xm === "STBY" ? WH : GN, "right", 0, 41);
    var F = X3() ? X3().field(A) : ["WPT", "_____", MG]; T(g, F[0], 664, 22.5, 18, WH, "center", 0, 92); T(g, F[1], 664, 46, 26, F[2], "center", 0, 92);
    cell(g, 717, 119, "NAV 2", c2 ? mhz(A.nav2.act) : no, c2 ? navAt(A, A.nav2.act) : "", WH);
    cell(g, 836, 117, "STBY", c2 ? mhz(A.nav2.sby) : no, c2 ? navAt(A, A.nav2.sby) : "", CY);
    cell(g, 956, 118, "COM 2" + (tx2 ? "|TX" : rx(A, 2) ? "|RX" : ""), c2 ? mhz(A.com2.act) : no, c2 ? station(A.com2.act, A) : "", A.mic === 2 ? GN : WH);
    cell(g, 1074, 118, "STBY", c2 ? mhz(A.com2.sby) : no, c2 ? station(A.com2.sby, A) : "", CY);
    if (bare) { line(g, 0, 65, 1280, 65, "#7d8590", 1.5); g.restore(); return; }
    cell(g, 1196, 78, "", "", ""); box(g, 1209, 12, 51, 30, 2, "#e9eef0"); g.fillStyle = "#8fd2dc"; g.fillRect(1235.5, 14, 22.5, 26); line(g, 1234.5, 12, 1234.5, 42, "#8b959c", 1.5); T(g, A.split ? "Full" : "Split", 1235, 52.5, 17, WH, "center");
    [119, 322, 403, 836, 1074].forEach(function (x) { line(g, x, 7, x, 60, "#aeb5bb", 2); });
    [[2, 237], [243, 241], [487, 124], [717, 236], [956, 236], [1196, 78]].forEach(function (q) { box(g, q[0], 4, q[1], 59, 4, null, "#dfe3e6", 2.6); });
    g.restore();
    [["g3x-com1", 2, 117], ["g3x-com1s", 119, 120], ["g3x-mic", 322, 81], ["g3x-both", 403, 81], ["g3x-xpdr", 487, 124], ["g3m-audio", 243, 79], ["g3m-nav2", 717, 119], ["g3m-nav2s", 836, 117], ["g3x-com2", 956, 118], ["g3x-com2s", 1074, 118], ["g3x-split", 1196, 78]]
      .forEach(function (q) { hits.push([q[0], q[1] * k, 1, q[2] * k, 64]); });
  }
  function xpdrMode(A) { return A.up.gnx > 9 ? (A.xpdr.mode === "AUTO" ? (A.gs > 30 ? "ALT" : "GND") : A.xpdr.mode) : ""; }

  // The engine strip. Each bar: its colours as [colour, from, to] in the gauge's own numbers.
  var BARS = [
    ["GPH", "gph", 1, 0, 8, [["w", 0, 1.6], ["g", 1.6, 6.4], ["w", 6.4, 8]]],
    ["OIL PSI", "oilp", 0, 0, 101, [["r", 0, 14.5], ["w", 14.5, 21.7], ["g", 21.7, 72.5], ["y", 72.5, 94.2], ["r", 94.2, 101]]],
    ["OIL \u00b0F", "oilt", 0, 50, 285, [["w", 50, 190], ["g", 190, 230], ["y", 230, 257], ["r", 257, 285]]],
    ["EGT \u00b0F", "egt", 0, 750, 1700, [["w", 750, 1035], ["g", 1035, 1616], ["r", 1616, 1700]]],
    ["FUEL GAL", "fuel", 0, 0, 13, [["y", 0, 1.6], ["g", 1.6, 13]]],
    ["FUEL PSI", "fuelp", 1, 0, 7, [["w", 0, 2.2], ["g", 2.2, 5.8], ["w", 5.8, 7]]],
    ["CT 1 \u00b0F", "ct", 0, 60, 265, [["w", 60, 248], ["r", 248, 265]]]
  ], BC = { w: "#f4f4f4", g: "#7ed32b", y: "#ffe21a", r: "#e8202c" };
  function val(A, k) { return k === "fuel" ? A.fuel : k === "volts" ? A.volts : A.eng[k]; }
  // How a gauge's label shows: 0 normal, 1 yellow, 2 red (oil pressure only matters with the engine turning)
  function alertOf(A, b) {
    var v = val(A, b[1]), c = "";
    b[5].forEach(function (s) { if (v >= s[1] && v <= s[2]) c = s[0]; });
    if (v > b[4]) c = b[5][b[5].length - 1][0];
    return c === "r" ? 2 : c === "y" ? 1 : 0;
  }
  function bar(g, A, b, x, y, w, big) {
    var v = val(A, b[1]), f = clamp((v - b[3]) / (b[4] - b[3]), 0, 1), al = alertOf(A, b), h = big ? 15 : 14, px = big ? 22 : 19.5;
    if (al && (al === 1 || A.t % 1 < 0.6)) { g.fillStyle = al === 1 ? YE : RD; g.fillRect(x - 2, y - 11.5, w + 4, 23); }
    var col = al === 1 ? "#1a1a08" : WH, top = y + (big ? 20 : 18);
    T(g, b[0], x + (big ? 0 : 1.5), y, px, col); T(g, v.toFixed(b[2]), x + w - (big ? 0 : 3), y, px + 1.5, col, "right");
    b[5].forEach(function (s) { var a0 = (s[1] - b[3]) / (b[4] - b[3]), a1 = (s[2] - b[3]) / (b[4] - b[3]); g.fillStyle = BC[s[0]]; g.fillRect(x + w * a0, top, w * (a1 - a0) + 0.5, h); });
    var px0 = x + w * f;
    poly(g, [[px0 - 10.5, top - 6.5], [px0 + 10.5, top - 6.5], [px0, top + h]], WH, "#222", 1);
  }
  function dial(g, x, y, R, label, v, dec, lo, hi, cols, al) {
    var a0 = Math.PI * 0.69, a1 = Math.PI * 2.044, f = clamp((v - lo) / (hi - lo), 0, 1);
    cols.forEach(function (c) {
      g.strokeStyle = BC[c[0]]; g.lineWidth = R * 0.2; g.beginPath();
      g.arc(x, y, R * 0.9, lerp(a0, a1, (c[1] - lo) / (hi - lo)), lerp(a0, a1, (c[2] - lo) / (hi - lo)) + 0.01); g.stroke();
    });
    g.save(); g.translate(x, y); g.rotate(lerp(a0, a1, f)); poly(g, [[-R * 0.04, -R * 0.075], [R * 0.82, -1.3], [R * 0.82, 1.3], [-R * 0.04, R * 0.075]], WH); g.restore();
    if (al) { g.fillStyle = al === 1 ? YE : RD; g.fillRect(x + R * 0.98 - wide(g, label, R * 0.3) - 4, y + R * 0.13, wide(g, label, R * 0.3) + 7, R * 0.72); }
    T(g, label, x + R * 0.95, y + R * 0.32, R * 0.3, al === 1 ? "#1a1a08" : WH, "right"); T(g, v.toFixed(dec), x + R * 0.95, y + R * 0.65, R * 0.4, al === 1 ? "#1a1a08" : WH, "right");
  }
  var RPMC = [["w", 0, 1400], ["g", 1400, 5500], ["y", 5500, 5800], ["r", 5800, 6200]], MAPC = [["w", 0, 15], ["g", 15, 29.5], ["w", 29.5, 35]];
  function eis(g, A, hits, dials) {
    g.fillStyle = "#080b11"; g.fillRect(0, 66, 161, 680); line(g, 161.5, 66, 161.5, 746, "#e3e7ea", 2.5);
    if (!A.brk.EIS) { redX(g, 6, 74, 150, 664); return; }
    dial(g, 78, 139.5, 66, "MAN IN", A.eng.map, 1, 0, 35, MAPC);
    dial(g, 78, dials ? 303 : 266, 66, "RPM", Math.round(A.eng.rpm / 10) * 10, 0, 0, 6200, RPMC);
    if (dials) {
      [1, 2].forEach(function (n) { var b = BARS[n], al = alertOf(A, b); dial(g, 78, 304 + n * 163, 66, b[0], val(A, b[1]), 0, b[3], b[4], b[5], al && (al === 1 || A.t % 1 < 0.6) ? al : 0); hits.push(["ref-" + b[1], 5, 235 + n * 163, 152, 126]); });
      hits.push(["g3x-eis", 0, 66, 161, 680], ["ref-rpm", 5, 234, 152, 126]); return;
    }
    BARS.forEach(function (b, i) { bar(g, A, b, 11.5, 348.5 + i * 56.9, 135); hits.push(["ref-" + b[1], 3, 332 + i * 56.9, 156, 54]); });
    hits.push(["g3x-eis", 0, 66, 161, 680], ["ref-rpm", 5, 197, 152, 126]);
  }

  // A number with its small unit behind it (KT, FT, IN), its right end at x.
  function num(g, s, unit, x, y, px, col) { P(g, unit, x, y + px * 0.128, px * 0.62, col, "right"); P(g, s, x - penWidth(unit) * px * 0.62 * 0.0704 - px * 0.05, y, px, col, "right"); }

  function numT(g, s, unit, x, y, px, col) { T(g, unit, x, y + px * 0.12, px * 0.62, col, "right"); T(g, s, x - wide(g, unit, px * 0.62) - px * 0.05, y, px, col, "right"); }

  // The autopilot (autopilot.js): its status line and the command bars, on both screens
  function AP3() { return typeof window === "undefined" ? null : window.ChairFlyingAP || null; }
  function apLine(g, A, x, y, w, px) {
    var a = AP3(), L = a && a.line(A), k = px / 19, z; if (!L) return false; if (L.ap) P(g, "AP", x + 8 * k, y, px, GN); else if (L.off) { g.fillStyle = YE; g.fillRect(x + 4 * k, y - 10.5 * k, 33 * k, 21 * k); P(g, "AP", x + 8 * k, y, px, "#1a1a08"); } if (!L.lat) return true;
    line(g, x + 44 * k, y - 11 * k, x + 44 * k, y + 11 * k, "#e8eef2", 2 * k); if (L.la) P(g, L.la, x + 52 * k, y, px, WH); if (!L.fl) P(g, L.lat, x + 122 * k, y, px, GN, "center"); line(g, x + 150 * k, y - 11 * k, x + 150 * k, y + 11 * k, "#e8eef2", 2 * k);
    if (!L.fv) P(g, L.ver, x + 160 * k, y, px, GN); if (L.ref) { z = x + 160 * k + penWidth(L.ver) * px * 0.0704 + 12 * k; P(g, L.ref[0], z, y, px, GN); P(g, L.ref[1], z + penWidth(L.ref[0]) * px * 0.0704 + 3 * k, y + 2.4 * k, px * 0.62, GN); } if (L.va) P(g, L.va, x + w - 8 * k, y, px, WH, "right"); return true;
  }
  // The bars lie behind the yellow symbol: only their outline while you fly by hand, filled in with the autopilot on (p. 323)
  function apBars(g, A, cx, y0, PX, z) {
    var a = AP3(), b = a && a.bars(A); if (!b) return; g.save(); g.translate(cx, y0 - clamp(b.p, -9, 9) * PX); g.rotate(b.r * Math.PI / 180); g.scale(z, z);
    [-1, 1].forEach(function (d) { poly(g, [[0, 1], [d * 96, 39], [d * 96, 50], [d * 82, 44], [0, 10]], b.full ? "#b14fd6" : "rgba(60,16,80,.35)", b.full ? "#3a0f4c" : "#e07cf6", b.full ? 1.5 : 2.4); }); g.restore();
  }
  function roll(g, x, y, bank) { g.translate(x, y); g.rotate(-bank * Math.PI / 180); g.translate(-x, -y); }
  // The density altitude. On the ramp it stays what it is that morning
  function dalt(A) { if (!A.fly) return "-300"; var h = A.elev + (2992 - A.qnh) * 10, c = (A.oat - 32) / 1.8; return String(Math.round((h + 118.8 * (c - 15 + h * 0.00198)) / 50) * 50); }
  function pfd(g, A, X0, R, cx, W, split, hits) {
    var y0 = 264.5, PX = 14.2, F = A.fly || null, pitch = F ? F.pitch : 2.4, bank = F ? F.bank : 0, hy = y0 + pitch * PX, air = airOk(A), att = attOk(A), x3 = X3(), hd = hdgOk(A) && (!x3 || x3.set(A).sv !== false), test = testing(A), N = guideX(A), own = x3 ? x3.src(A) : "", bp, i, y, q, al, dim, BK = "#0a0e15", s;
    g.save(); g.beginPath(); g.rect(X0, 66, R - X0, 680); g.clip();
    if (own === "EXT" || own === "REV" && A.up.g3x < 30) own = "";
    al = air && !att, dim = g.createLinearGradient(0, 66, 0, 746); y = (hy - 66) / 680;                 // the see-through boxes: blue in front of the sky, grey in front of the ground
    [[0, 0], [y, 0], [y, 1], [1, 1]].forEach(function (c) { dim.addColorStop(c[0], !att ? "rgba(0,0,0,0)" : !hd && c[1] ? "rgba(40,20,6,.45)" : c[1] ? "rgba(7,11,40,.5)" : "rgba(4,26,150,.52)"); });
    if (att) {
      q = g.createLinearGradient(0, 66, 0, hy); q.addColorStop(0, "#0270d6"); q.addColorStop(0.6, "#0a7fda"); q.addColorStop(0.88, "#3a9fe2"); q.addColorStop(1, "#8ac6ec");
      g.save(); var big = bank ? 700 : 0; if (bank) roll(g, cx, y0, bank);              // (in the air, for the practice flights of ifr.js: the picture rolls and pitches)
      g.fillStyle = q; g.fillRect(X0 - big, 66 - big, R - X0 + 2 * big, hy - 66 + big);
      q = g.createLinearGradient(0, hy, 0, 746); (hd ? [[0, "#4f691f"], [0.03, "#5d7826"], [0.07, "#526b21"], [0.13, "#637e2b"], [0.2, "#587226"], [0.31, "#6a8632"], [0.43, "#5f792c"], [0.6, "#708c38"], [0.76, "#667f30"], [1, "#708b37"]] : [[0, "#b17a28"], [0.3, "#96632a"], [1, "#6b4526"]]).forEach(function (c) { q.addColorStop(c[0], c[1]); });
      g.fillStyle = q; g.fillRect(X0 - big, hy, R - X0 + 2 * big, 746 - hy + big);
      if (hd && A.up.gnx > 20 || hd && A.up.g3x > 30) {                       // (the runways, like the real one: no taxiways)
        ground(g, A, cx, hy, 57.3 * PX, RWY, "#54585c", Math.abs(Math.sin(A.pos.hdg * Math.PI / 180)) < 0.707 ? "#fff" : "#9aa0a4"); ground(g, A, cx, hy, 57.3 * PX, rect(-3700, 3700, -2, 2), "#fff"); if (Math.abs(A.pos.x) < 9000 && Math.abs(A.pos.y) < 3000) numbers(g, A, cx, hy, 57.3 * PX);
      }
      if (hd && x3) x3.svx(g, A, cx, hy, 57.3 * PX, air ? altOf(A, A.baro) : A.elev);      // (the boxes to fly through and the airports' signs)
      line(g, X0 - big, hy, R + big, hy, "#fff", 3);
      for (i = F ? -8 : -2; i <= (F ? 9 : 5); i++) if (i) {                          // the pitch ladder, between the bank scale and the slip ball
        y = hy - i * 2.5 * PX; if (y < y0 - 102 || y > y0 + 84) continue;
        line(g, cx - (i % 2 ? 13 : 20), y, cx + (i % 2 ? 13 : 20), y, "#fff", 2.4);
        if (i % 2 === 0) { P(g, Math.abs(i * 2.5), cx - 42, y, 19, WH, "center", 0, true); P(g, Math.abs(i * 2.5), cx + 42, y, 19, WH, "center", 0, true); }
      }
      g.restore();
    } else { g.fillStyle = "#000"; g.fillRect(X0, 66, R - X0, 680); }
    if (att || al) {
      g.save(); if (bank) roll(g, cx, y0, bank);
      g.strokeStyle = "#fff"; g.lineWidth = 2.6; g.beginPath(); g.arc(cx, y0, 127, Math.PI * 1.167, Math.PI * 1.833); g.stroke();   // bank scale
      [-60, -45, -30, -20, -10, 10, 20, 30, 45, 60].forEach(function (d) {
        var a = (d - 90) * Math.PI / 180, L = d % 30 ? 9 : 16; line(g, cx + 127 * Math.cos(a), y0 + 127 * Math.sin(a), cx + (127 + L) * Math.cos(a), y0 + (127 + L) * Math.sin(a), "#fff", 2.4);
      });
      poly(g, [[cx, y0 - 127], [cx - 8, y0 - 141], [cx + 8, y0 - 141]], WH); g.restore(); poly(g, [[cx, y0 - 125], [cx - 8.5, y0 - 110], [cx + 8.5, y0 - 110]], WH);
      if (att) apBars(g, A, cx, y0, PX, 1); var ys = y0 - (A.pOff || 0) * PX;
      [-1, 1].forEach(function (d) {
        poly(g, [[cx, ys - 1], [cx + d * 82, ys + 31], [cx + d * 46, ys + 31]], "#f2c93c", "#3d3306", 1.5); line(g, cx + d * 2, ys + 1, cx + d * 63, ys + 30.5, "#8d6c12", 1.2);
        if (split) box(g, cx + (d < 0 ? -136 : 108), ys - 5.5, 28, 10, 2, "#efc63a", "#3b3208", 1.2); else box(g, cx + (d < 0 ? -168 : 130), ys - 6, 38, 11, 2, "#efc63a", "#3b3208", 1.2);
      });
      if (att && hd && x3) x3.fpm(g, A, cx, hy, PX);
      box(g, cx - 78.5, 362.5, 157, 27.5, 5, dim, att ? "rgba(220,226,214,.35)" : null, 1); dot(g, cx, 376, 12, WH); line(g, cx - 16, 363, cx - 16, 389.5, WH, 2.6); line(g, cx + 16, 363, cx + 16, 389.5, WH, 2.6);
      if (!alignOk(A)) {
        if (att) box(g, cx - 72, y0 - 91, 144, 29, 2, "rgba(20,24,30,.72)", "rgba(200,205,150,.5)", 1); P(g, "AHRS ALIGN", cx, y0 - (att ? 74.5 : 83), 25, YE, "center");
        if (al) { box(g, cx - 74, y0 - 65, 148, 20, 1, "#000", "#d8cf3a", 2); g.fillStyle = "#b9ae22"; g.fillRect(cx - 71.5, y0 - 62.5, 143 * clamp((A.up.ahrs - 2) / 17, 0, 1), 15); }
      }
    } else if (!A.brk.ADAHRS) { redX(g, cx - 130, 118, 260, 240); P(g, "ATTITUDE FAIL", cx, 238, 24, YE, "center"); }
    box(g, cx - 188, 66, 376, 32, 5, att ? "rgba(4,62,196,.62)" : "#000", att ? "rgba(150,190,250,.75)" : "#8d959c", 1.8);         // the autopilot's line
    apLine(g, A, cx - 188, 82.5, 376, 19); hits.push(["g3m-afcs", cx - 192, 62, 384, 38]);

    // airspeed
    var ax = split ? cx - 252 : cx - 295, aw = 96.5;
    box(g, ax, 98.5, aw, 331.5, 5, dim);
    if (air) {
      g.save(); g.beginPath(); g.rect(ax, 127, aw, 273); g.clip();
      var v0 = F ? Math.max(20, F.ias) : 20, tens5 = F ? Math.ceil((v0 - 36) / 5) * 5 : 20;      // (the speed in the middle of the tape)
      [[20, 42, "#dd2f42"], [42, 70, "#fff"], [70, 104, BC.g], [104, 130, "#ffe21a"]].forEach(function (s) { g.fillStyle = s[2]; g.fillRect(ax + aw - 11.5, y0 - (s[1] - v0) * 3.97, 10.5, (s[1] - s[0]) * 3.97); });
      for (i = Math.max(20, tens5); i <= v0 + 40; i += 5) { y = y0 - (i - v0) * 3.97; line(g, ax + aw - 17, y, ax + aw - 1, y, WH, 2); if (i % 10 === 0 && i > 20) P(g, i, ax + 67, y, 26, WH, "right", 0, true); }
      g.restore();
      poly(g, [[ax + 9, y0 - 17.5], [ax + 62.5, y0 - 17.5], [ax + 62.5, y0 - 34.5], [ax + 80.5, y0 - 34.5], [ax + 80.5, y0 - 7], [ax + 87, y0], [ax + 80.5, y0 + 7], [ax + 80.5, y0 + 34.5], [ax + 62.5, y0 + 34.5], [ax + 62.5, y0 + 17.5], [ax + 9, y0 + 17.5]], BK, "rgba(255,255,255,.3)", 1);
      if (F) { P(g, String(Math.floor(F.ias / 10)), ax + 61, y0 + 1, 29, WH, "right"); P(g, String(Math.floor(F.ias) % 10), ax + 63, y0 + 1, 29, WH); } else { g.fillStyle = WH; g.fillRect(ax + 44, y0 - 2, 14, 4); g.fillRect(ax + 62.5, y0 - 2, 14, 4); }
      if (!F) [["92", "A", 354.5], ["76", "Y", 372.5], ["58", "X", 390.5]].forEach(function (v) { P(g, v[0], ax + 92.5, v[2], 17.5, CY, "right"); poly(g, [[ax + 100.5, v[2]], [ax + 106.5, v[2] - 8], [ax + 120, v[2] - 8], [ax + 120, v[2] + 8], [ax + 106.5, v[2] + 8]], BK); P(g, v[1], ax + 113, v[2] + 0.5, 12.5, "#d8efe9", "center"); });
    } else redX(g, ax, 127, aw, 273);
    hits.push(["ref-ias", ax, 98.5, aw + 26, 332]); var fdL = AP3() && AP3().line(A), fdV = fdL && fdL.ref ? +fdL.ref[0] : 0;
    box(g, ax, 98.5, aw, 28.5, 4, att ? "#072a78" : "#000"); P(g, "TAS", ax + 3, 113, 17); num(g, F ? String(Math.round(F.tas)) : "_ _ _", "KT", ax + 93, 112, F ? 20 : 18, WH);
    if (fdL && fdL.ver === "IAS") { box(g, ax, 130, aw, 27, 4, BK, CY, 1.6); num(g, String(fdV), "KT", ax + 88, 144, 19, CY); y = clamp(y0 - (fdV - (F ? F.ias : 20)) * 3.97, 162, 396); if (air) poly(g, [[ax + aw - 1, y - 11], [ax + aw + 9, y - 11], [ax + aw + 9, y - 6], [ax + aw + 2, y], [ax + aw + 9, y + 6], [ax + aw + 9, y + 11], [ax + aw - 1, y + 11]], CY); }
    box(g, ax, 400, aw, 30, 4, BK); P(g, "GS", ax + 3, 416, 18); if (A.up.gnx > 16 || A.up.g3x > 30) num(g, String(Math.round(A.gs)), "KT", ax + 93, 415, 25, MG); else P(g, "___", ax + 92, 412, 18, MG, "right");

    // altitude, vertical speed, the altimeter setting
    var tx = split ? cx + 150 : cx + 197.5, tw = 97.5, vx = tx + tw, alt = altOf(A, A.baro);
    box(g, tx, 98.5, tw, 301, 5, dim);
    if (air) {
      g.save(); g.beginPath(); g.rect(tx, 127, tw, 246); g.clip();
      for (i = Math.floor((alt - 260) / 20) * 20; i < alt + 260; i += 20) {
        y = y0 - (i - alt) * 0.594; line(g, tx + 1.5, y, tx + (i % 100 ? 7 : 12.5), y, WH, 2); if (i % 100 === 0) P(g, i, tx + 23, y, 25, WH, "left", 0, true);
      }
      g.restore();
      poly(g, [[tx + 6.5, y0], [tx + 13, y0 - 7], [tx + 13, y0 - 17.5], [tx + 61.5, y0 - 17.5], [tx + 61.5, y0 - 29.5], [tx + 92, y0 - 29.5], [tx + 92, y0 + 29.5], [tx + 61.5, y0 + 29.5], [tx + 61.5, y0 + 17.5], [tx + 13, y0 + 17.5], [tx + 13, y0 + 7]], BK, "rgba(255,255,255,.3)", 1);
      var hun = Math.floor(alt / 100), over = clamp((alt - hun * 100 - 80) / 20, 0, 1), tens = Math.round(alt / 20) * 20;      // (they roll over with the last two digits)
      g.save(); g.beginPath(); g.rect(tx + 14, y0 - 16.5, 47.5, 33); g.clip(); P(g, String(hun), tx + 61, y0 + 1 + over * 29, 27, WH, "right"); if (over) P(g, String(hun + 1), tx + 61, y0 + 1 - (1 - over) * 29, 27, WH, "right"); g.restore();
      g.save(); g.beginPath(); g.rect(tx + 61.5, y0 - 28.5, 30, 57); g.clip(); for (i = -2; i <= 2; i++) P(g, ("0" + ((tens + i * 20) % 100 + 100) % 100).slice(-2), tx + 61.5, y0 + 1 - (tens + i * 20 - alt) * 1.25, 25.5); g.restore();
      poly(g, [[vx, 138.5], [vx + 33, 138.5], [vx + 37.5, 143], [vx + 37.5, y0 - 20], [vx + 2, y0], [vx + 37.5, y0 + 20], [vx + 37.5, 386], [vx + 33, 390.5], [vx, 390.5]], dim);
      line(g, vx + 3, y0 - 120, vx + 3, y0 + 120, WH, 1.6);
      [-1, 1].forEach(function (d) {
        for (i = 1; i <= 10; i++) line(g, vx + 3, y0 + d * i * 8.7, vx + (i % 5 ? 5.5 : 8.5), y0 + d * i * 8.7, WH, 1.6);
        [101.5, 116].forEach(function (v) { line(g, vx + 3, y0 + d * v, vx + (v > 110 ? 8.5 : 5.5), y0 + d * v, WH, 1.6); });
        [[".5", 43.5], ["1", 87], ["2", 116]].forEach(function (v) { P(g, v[0], vx + 17, y0 + d * v[1], 17, WH, "center"); });
      });
      q = F ? F.vs : 0; q = y0 - (q < 0 ? -1 : 1) * (Math.abs(q) <= 1000 ? Math.abs(q) * 0.087 : 87 + Math.min(1000, Math.abs(q) - 1000) * 0.029);
      poly(g, [[vx + 5, q], [vx + 21, q - 10.5], [vx + 66, q - 10.5], [vx + 66, q + 10.5], [vx + 21, q + 10.5]], BK, "#8b949b", 1); if (F && Math.abs(F.vs) >= 100) P(g, String(Math.round(F.vs / 50) * 50), vx + 63, q + 0.5, 16.5, WH, "right");
      if (fdL && fdL.ver === "VS") { box(g, vx - 2, 112, 56, 24, 4, BK, CY, 1.6); P(g, fdL.ref[0], vx + 26, 125, 16.5, CY, "center", 50); y = y0 - (fdV > 0 ? 1 : -1) * (Math.abs(fdV) <= 1000 ? Math.abs(fdV) * 0.087 : 87 + Math.min(1000, Math.abs(fdV) - 1000) * 0.029); poly(g, [[vx + 2, y - 9], [vx - 6, y - 9], [vx - 6, y - 5], [vx + 0.5, y], [vx - 6, y + 5], [vx - 6, y + 9], [vx + 2, y + 9]], CY); }
    } else redX(g, tx, 127, tw, 246);
    hits.push(["ref-alt", tx, y0 - 34, tw + 4, 68]);
    box(g, tx, 98.5, tw, 28.5, 4, att ? "rgba(4,62,196,.8)" : "#000", att ? "#a9c8f6" : CY, 2); num(g, typed(A, "alt", String(A.altSel)), "FT", tx + 92, 112.5, 20, CY); hits.push(["g3x-alt", tx, 92, tw, 38]);
    g.strokeStyle = CY; g.lineWidth = 3; g.beginPath(); g.moveTo(tx + 13, 105); g.lineTo(tx + 6, 105); g.lineTo(tx + 6, 110); g.lineTo(tx + 10, 113); g.lineTo(tx + 6, 116); g.lineTo(tx + 6, 121); g.lineTo(tx + 13, 121); g.stroke();       // (the altitude bug)
    box(g, tx, 373, tw, 27, 3, BK); P(g, "DA", tx + 3, 387, 17); if (air) num(g, dalt(A), "FT", tx + 94, 386.5, 19, WH); else P(g, "---", tx + 92, 387, 17, WH, "right");
    box(g, tx, 401.5, tw, 29, 4, "#07110e", WH, 2.8); num(g, typed(A, "baro", (A.baro / 100).toFixed(2)), "IN", tx + 84, 416, 20, CY); hits.push(["g3x-baro", tx - 6, 396, tw + 12, 42]);
    var mn = x3 && air ? x3.mins(A) : null, da = mn === null ? 9e9 : alt - mn; if (da < 2500) {      // the baro minimums: their box, and their mark on the tape
      var mx = tx + 8, mc = da > 100 || A.gs < 30 && da > 0 ? CY : da > 0 || A.gs < 30 ? WH : YE; box(g, mx, 434, tw - 4, 28, 4, BK, "rgba(255,255,255,.5)", 1.2); P(g, "MIN", mx + 5, 449, 14, WH); num(g, String(mn), "FT", mx + tw - 9, 448.5, 18, mc);
      if (Math.abs(da) < 220) { y = y0 + da * 0.594; g.strokeStyle = mc; g.lineWidth = 3; g.beginPath(); g.moveTo(tx - 1, y - 12); g.lineTo(tx - 1, y - 4); g.lineTo(tx + 6, y); g.lineTo(tx - 1, y + 4); g.lineTo(tx - 1, y + 12); g.stroke(); }
    }
    var msg = []; if (A.brk.EIS && A.eng.oilp < 14.5) msg.push(["OIL PRESS", "#ff3b30"]); if (!A.baroSet && air) msg.push(["SET BARO", WH]);
    if (msg.length) {
      var ex = split ? R - 128 : W - 146, ey = split ? 520 : 206, ew = split ? 121 : 136, ep = split ? 18 : 19.5;
      box(g, ex, ey, ew, 7 + msg.length * 24, 5, "#07090e", WH, 3);
      msg.forEach(function (m, n) { P(g, m[0], ex + 9, ey + 16.5 + n * 24, ep, m[1]); if (m[1] === WH) hits.push(["g3x-baro", ex - 6, ey + (n ? 21 : -8), ew + 12, n ? 38 : 47]); });
    }

    // the vertical and lateral pointers beside the tapes: only with a signal to show
    if (test || N && typeof N.gp === "number") {      // (a GPS approach: the glidepath, p. 66)
      s = tx - 10; y = y0 - clamp(N.gp, -1.08, 1.08) * 79.4;
      box(g, s - 8.5, 145, 17, 216.5, 4, dim); box(g, s - 8.5, 145, 17, 20, 4, "rgba(10,14,34,.6)"); P(g, "G", s, 155.5, 15.5, MG, "center");
      [-79.4, -39.7, 39.7, 79.4].forEach(function (d) { if (Math.abs(y0 + d - y) > 9) ring(g, s, y0 + d, 4.8, WH, 2.4); }); line(g, s - 8.5, y0, s + 9, y0, WH, 2);
      poly(g, [[s, y - 7.8], [s + 7, y], [s, y + 7.7], [s - 7, y]], MG);
      hits.push(["ref-vdi", s - 9, 145, 18, 217]);
    }
    if (x3 && air) x3.vnav(g, A, tx, tw, vx, y0, dim, !!(N && typeof N.gp === "number"), alt);      // (its own descent planner, p. 88)
    if (N && (att || al)) {                                       // the needle: its triangle points up for TO, down for FROM. More than 107 degrees off the course it's turned round for you
      var lat = clamp(N.dev, -1.08, 1.08) * (!test && Math.cos((A.pos.hdg - 1 - N.dtk) * Math.PI / 180) < -0.2924 ? -1 : 1) * 79.4;
      box(g, cx - 98, 398, 196, 21, 7, "rgba(9,13,16,.72)", "rgba(220,226,214,.35)", 1); line(g, cx, 399.5, cx, 417.5, WH, 2.4); [-79.4, -39.7, 39.7, 79.4].forEach(function (d) { if (Math.abs(d - lat) > 6) ring(g, cx + d, 408.5, 4.8, WH, 2.6); });
      poly(g, N.to ? [[cx + lat, 400], [cx + lat + 8.2, 416], [cx + lat - 8.2, 416]] : [[cx + lat, 417], [cx + lat + 8.2, 401], [cx + lat - 8.2, 401]], MG);
      hits.push(["ref-cdi", cx - 98, 398, 196, 21]);
    }

    // the HSI
    var hx = cx, hz = 600, HR = 131.5, h = A.pos.hdg - 1, crs = N ? N.dtk : A.crs, u = Math.PI / 180;
    function spoke(a, r0, r1, col, w) { line(g, r0 * Math.cos(a), r0 * Math.sin(a), r1 * Math.cos(a), r1 * Math.sin(a), col, w); }
    g.save(); g.translate(hx, hz);
    dot(g, 0, 0, HR, dim = att ? hd ? "rgba(7,11,40,.5)" : "rgba(30,18,12,.62)" : "#000");
    g.beginPath(); g.arc(0, 0, 154, -115 * u, -65 * u); g.arc(0, 0, HR + 0.5, -65 * u, -115 * u, true); g.closePath(); g.fillStyle = att ? "rgba(7,11,30,.5)" : "#000"; g.fill();       // the turn scale: nine degrees a mark
    [-18, -9, 9, 18].forEach(function (d) { spoke((d - 90) * u, 134, 147, WH, 2.6); });
    for (i = 1; i < 8; i++) spoke((i * 45 - 90) * u, 139, 156, WH, 3.6);
    if (att || al) {
      if (!att) h = 0;
      for (i = 0; i < 72; i++) spoke((i * 5 - h - 90) * u, HR - 1, HR - (i % 6 ? i % 2 ? 7 : 14 : 22), WH, i % 6 ? 2.6 : 3);
      if (att) ["N", "3", "6", "E", "12", "15", "S", "21", "24", "W", "30", "33"].forEach(function (c, n) { var a = (n * 30 - h - 90) * u; P(g, c, 95.5 * Math.cos(a), 95.5 * Math.sin(a) + 1, 27, WH, "center", 0, true); });
      if (N) ring(g, 0, 0, 75.5, WH, 2.6);
      if (att) [-3.6, 3.6].forEach(function (d) { line(g, d, -HR + 3, d, -HR + 21, "#e98a3c", 2.8); });
      g.save(); g.rotate((A.bug - h) * u); poly(g, [[-12, -HR - 3], [-12, -HR + 9], [-5, -HR + 9], [0, -HR + 2], [5, -HR + 9], [12, -HR + 9], [12, -HR - 3]], CY); g.restore();
      bp = x3 ? x3.pointers(A, N) : [N && { b: N.brg, s: "GPS1", n: N.name }]; bp.forEach(function (q, n) {      // the two bearing pointers: a single line and a double one, straight to what's under the HSI
        if (!q || q.b === null) return; g.save(); g.rotate((q.b - h) * u); (n ? [-3.4, 3.4] : [0]).forEach(function (d) { line(g, d, 98, d, 76, CY, 2.6); line(g, d, -76, d, n ? -95 : -98, CY, 2.6); }); line(g, 0, -98, -7 - n * 3, -90 + n * 3, CY, 2.6); line(g, 0, -98, 7 + n * 3, -90 + n * 3, CY, 2.6); g.restore();
      });
      if (N) {
        g.save(); g.rotate((crs - h) * u); var bar = clamp(N.dev, -1.08, 1.08) * 59;
        line(g, 0, HR - 5, 0, 75.5, MG, 5.5); line(g, 0, -75.5, 0, -HR + 32, MG, 5.5); poly(g, [[0, -HR + 5], [-14, -HR + 33], [14, -HR + 33]], MG);
        [-59, -29.5, 29.5, 59].forEach(function (d) { ring(g, d, 0, 4.4, WH, 2.4); });
        line(g, bar, -69.5, bar, 69.5, MG, 5.5); poly(g, N.to ? [[0, -41], [-12, -19], [0, -23], [12, -19]] : [[0, 41], [-12, 19], [0, 23], [12, 19]], MG); g.restore();
        hits.push(["ref-hsi", hx - HR, hz - HR, HR * 2, HR * 2]);
      }
      if (own) { P(g, "GPS", -38, -37.5, 18, MG, "center"); P(g, "VFR", 38, -37.5, 18, own === "INT" ? MG : YE, "center"); P(g, own, -38, 23, 17.5, own === "INT" ? CY : YE, "center"); if (N && N.mode) P(g, N.mode, -42, -15, 17.5, MG, "center"); if (N && Math.abs(N.dev) > 1) { P(g, "XTK " + N.xtk.toFixed(2), -8, 46, 17, MG, "center"); P(g, "NM", 41, 47.5, 11, MG, "center"); } }      // (INT: its own flight plan. REV: nothing from the GPS, so it goes by its own, p. 71)
      else if (N || linked(A)) { P(g, "GPS1", -39, -37.5, 18, MG, "center"); P(g, N ? N.phase : "ENR", 39, -37.5, 18, MG, "center"); if (gpsMsg(A)) P(g, "MSG", -41, 23, 17.5, YE, "center"); if (N && N.mode) P(g, N.mode, -42, -15, 17.5, MG, "center"); if (N && Math.abs(N.dev) > 1) { P(g, "XTK " + N.xtk.toFixed(2), -8, 46, 17, MG, "center"); P(g, "NM", 41, 47.5, 11, MG, "center"); } }
      poly(g, [[0, -21], [4, -16], [4, -5], [19, 3], [19, 7], [4, 5], [3.5, 13], [8, 17], [8, 20], [-8, 20], [-8, 17], [-3.5, 13], [-4, 5], [-19, 7], [-19, 3], [-4, -5], [-4, -16]], WH);
    } else redX(g, -80, -80, 160, 160);
    g.restore(); h = A.pos.hdg - 1;
    hits.push(["ref-hdg", cx - 33, 423, 66, 46]);
    poly(g, [[cx - 10, 452], [cx + 10, 452], [cx + 1.8, 461], [cx + 1.8, 470], [cx - 1.8, 470], [cx - 1.8, 461]], WH);
    box(g, cx - 28.5, 427, 57, 27.5, 5, BK, "rgba(255,255,255,.28)", 1); if (att) P(g, hdg3(h) + "\u00b0", cx + 1, 441, 26, WH, "center");
    box(g, cx - 155.5, 436, 87.5, 28.5, 7, "#0a1210", WH, 2.8); P(g, "HDG", cx - 149.5, 451, 17.5, WH, "left", 30); P(g, typed(A, "hdg", hdg3(A.bug) + "\u00b0"), cx - 71.5, 451, 21.5, CY, "right", 43); hits.push(["g3x-hdg", cx - 159, 430, 95, 41]);
    box(g, cx + 70, 436, 86, 28.5, 7, "#0a1210", "rgba(255,255,255,.28)", 1); P(g, "CRS", cx + 75, 451, 17.5, WH, "left", 30); P(g, (N ? hdg3(crs) : "___") + "\u00b0", cx + 152.5, 451, 21.5, MG, "right", 43); if (N) hits.push(["ref-crs", cx + 70, 436, 86, 28.5]);

    hits.push(["ref-att", ax, 98.5, tx + tw - ax, 372]);
    if (N && N.mode === "OBS") hits.push(["g3m-crs", cx + 66, 432, 94, 36]); if (x3) x3.pfd(A, hx, hz, HR, hits);
    var bx = split ? X0 + 8 : cx - 245, ty = 626.5 + A.trim * 39.5, se = x3 ? x3.set(A) : { wind: true };
      if (se.wind) { box(g, bx, 471, 89, 47.5, 5, BK); P(g, "NO WIND", bx + 44.5, 487.5, 14.5, WH, "center"); P(g, "DATA", bx + 44.5, 502.5, 14.5, WH, "center"); }
      box(g, bx, 551.5, 37, 137, 5, BK); P(g, "TRIM", bx + 18.5, 561.5, 12.5, WH, "center"); P(g, "DN", bx + 18.5, 577, 14.5, WH, "center"); P(g, "UP", bx + 18.5, 677.5, 14.5, WH, "center");
      line(g, bx + 13, 587, bx + 13, 666, WH, 2.4); [587, 600, 626.5, 653, 666].forEach(function (yy, n) { line(g, bx + 12, yy, bx + 24.5, yy, n % 4 ? WH : RD, 2.8); });
      poly(g, [[bx + 16, ty], [bx + 33, ty - 9], [bx + 33, ty + 9]], WH, BK, 1.5);
      hits.push(["g3x-trim", bx - 4, 547, 45, 146]);
    if (!split) {
      // what the pointers point at, and the two windows beside the HSI
      if (bp) bp.forEach(function (q, n) {
        if (!q) return; var d = n ? -1 : 1, x = n ? cx * 2 - bx : bx, a = n ? x - 57 : x + 57; poly(g, [[x, 721], [x + d * 143, 721], [x + d * 176, 742], [x, 742]], BK); P(g, q.s, x + d * 3, 732, 17.5, WH, n ? "right" : "left"); P(g, q.n, a, 732, 17.5, CY, n ? "right" : "left", 58);
        (n ? [-3, 3] : [0]).forEach(function (e) { line(g, x + d * 127 + (n ? -6 : 0), 732 + e, x + d * 150, 732 + e, CY, n ? 2.2 : 3); }); var tip = n ? x - 152 : x + 127, k = 8; line(g, tip, 732, tip + k, 725, CY, 3); line(g, tip, 732, tip + k, 739, CY, 3);
      });
      if (x3) { x3.inset(g, A, "L", 168, 470, 300, 272, hits, N, att ? hd ? "rgba(7,11,40,.47)" : "rgba(30,18,12,.5)" : "#05070c"); x3.inset(g, A, "R", W - 309.5, 469.5, 298, 268, hits, N, "#080c13"); }
    }
    g.restore();
  }

  // A gauge standing up: its name and number over it, its pointer at its left. two: EGT's second number and pointer
  function vbar(g, A, b, x, y, h, two) {
    var v = val(A, b[1]), f = clamp((v - b[3]) / (b[4] - b[3]), 0, 1), al = alertOf(A, b), top = y + 58, n = v.toFixed(b[2]), w = Math.max(wide(g, b[0], 19), wide(g, n, 19)) + 10;
    if (al && (al === 1 || A.t % 1 < 0.6)) { g.fillStyle = al === 1 ? YE : RD; g.fillRect(x - w / 2, y - 12, w, 48); } var col = al === 1 ? "#1a1a08" : WH;
    T(g, b[0], x, y, 19, col, "center"); if (two) { T(g, n, x - 23, y + 24, 19, col, "center"); T(g, n, x + 23, y + 24, 19, col, "center"); } else T(g, n, x, y + 24, 19, col, "center");
    b[5].forEach(function (s) { var a0 = (s[1] - b[3]) / (b[4] - b[3]), a1 = (s[2] - b[3]) / (b[4] - b[3]); g.fillStyle = BC[s[0]]; g.fillRect(x - 7, top + h * (1 - a1), 14, h * (a1 - a0) + 0.5); });
    line(g, x - 10, top - 1, x + 10, top - 1, WH, 2); line(g, x - 10, top + h + 1, x + 10, top + h + 1, WH, 2);
    var Y = top + h * (1 - f); poly(g, [[x - 21, Y - 11], [x - 21, Y + 11], [x + 1, Y]], WH, "#111", 1.4); if (two) { poly(g, [[x + 21, Y - 11], [x + 21, Y + 11], [x - 1, Y]], WH, "#111", 1.4); T(g, "1", x - 16.5, Y + 0.5, 11, "#111", "center"); T(g, "2", x + 16.5, Y + 0.5, 11, "#111", "center"); }
  }
  // A box with its name standing in its top edge
  function group(g, x, y, w, h, name) {
    var n = name ? wide(g, name, 21) + 16 : 0, c = x + w / 2; box(g, x, y, w, h, 4, null, "#dfe4e8", 2);
    if (name) { g.fillStyle = "#07090b"; g.fillRect(c - n / 2, y - 3, n, 6); T(g, name, c, y + 1.5, 21, WH, "center"); }
  }
  var VOLT = ["VOLTS", "volts", 1, 10, 16, [["r", 10, 11.4], ["g", 11.4, 14.4], ["r", 14.4, 16]]];
  // The engine's page (Main, or the Fuel Calculator), in the right half
  function engPage(g, A, x, W, hits) {
    var w = W - x, q, on = A.mfd === "fuel" ? 1 : 0;
    // its two tabs: the open one runs into the page
    var tw = (w - 26) / 2, L = x + 8, Rt = W - 6, t0 = 112, tx = L + on * (tw + 12); q = g.createLinearGradient(0, 72, 0, 112); q.addColorStop(0, "#4b5661"); q.addColorStop(0.5, "#161b21"); q.addColorStop(1, "#07090b");
    ["Main", "Fuel Calculator"].forEach(function (n, k) { var bx = L + k * (tw + 12); if (k !== on) box(g, bx + 2, 76, tw - 4, 31, 4, q, "#aeb5bb", 1.8); });
    g.beginPath(); g.moveTo(L, 706); g.lineTo(L, t0); if (on) g.lineTo(tx, t0); g.lineTo(tx, 73); g.lineTo(tx + tw, 73); g.lineTo(tx + tw, t0); g.lineTo(Rt, t0); g.lineTo(Rt, 706); g.closePath(); g.fillStyle = "#07090b"; g.fill(); g.fillStyle = q; g.fillRect(tx, 73, tw, 36); g.strokeStyle = "#dfe4e8"; g.lineWidth = 2.4; g.stroke(); line(g, tx + 1, 74, tx + tw - 1, 74, "#8fc4ee", 4);
    ["Main", "Fuel Calculator"].forEach(function (n, k) { var bx = L + k * (tw + 12); T(g, n, bx + tw / 2, 92, 21, WH, "center"); hits.push([k ? "mfd-fuel" : "mfd-eng", bx, 67, tw, 48]); });
    if (!A.brk.EIS) return redX(g, x + 14, 118, w - 26, 580);
    if (!on) {
      group(g, L + 8, 130, 214, 288, "Fuel"); hits.push(["ref-fuel", L + 13, 142, 74, 270]); [4, 0, 5].forEach(function (n, k) { vbar(g, A, n === 4 ? ["QTY GAL"].concat(BARS[4].slice(1)) : n === 5 ? ["PSI"].concat(BARS[5].slice(1)) : BARS[0], L + [50, 122, 184][k], 162, 178); });
      group(g, L + 232, 130, Rt - L - 240, 288, "Temperature"); [3, 6, 6].forEach(function (n, k) { vbar(g, A, k === 2 ? ["CT 2 \u00b0F"].concat(BARS[6].slice(1)) : BARS[n], L + 288 + k * 88, 162, 178, !k); });
      group(g, L + 8, 438, Rt - L - 16, 224, "Electrical"); vbar(g, A, VOLT, L + 150, 466, 128);
      var ax = L + 372, a = clamp(A.amps, -40, 40), zy = 588; T(g, "AMPS", ax, 466, 19, WH, "center"); T(g, (A.amps > 0 ? "+" : "") + A.amps.toFixed(0), ax, 490, 19, WH, "center");
      line(g, ax + 4, zy - 64, ax + 4, zy + 64, WH, 2.4); [-64, 64].forEach(function (d) { line(g, ax - 6, zy + d, ax + 4, zy + d, WH, 2.4); }); [-32, 32].forEach(function (d) { line(g, ax - 4, zy + d, ax + 4, zy + d, BC.g, 2.6); }); line(g, ax - 8, zy, ax + 4, zy, WH, 2.4); poly(g, [[ax - 21, zy - a * 1.6 - 11], [ax - 21, zy - a * 1.6 + 11], [ax + 1, zy - a * 1.6]], WH, "#111", 1.4);
      hits.push(["ref-volts", L + 8, 432, Rt - L - 16, 234]);
      box(g, L + 8, 670, Rt - L - 16, 30, 3, null, "#9aa2a9", 1.5); T(g, "Engine Hours " + (214.1 + A.eng.ran / 3600).toFixed(1), L + 18, 686, 18.5); T(g, "Total Hours " + (238.6 + A.eng.ran / 3600).toFixed(1), Rt - 18, 686, 18.5, WH, "right");
    } else {
      // Fuel Remaining is a number you put in: it only counts down by what the engine burns
      var F = A.fc, gph = A.eng.gph, go = gph > 0.3 && F.rem > 0, hrs = go ? F.rem / gph : 0; group(g, L + 8, 124, Rt - L - 16, 200);
      dial(g, L + 108, 220, 74, "GPH", gph, 1, 0, 8, BARS[0][5]); vbar(g, A, ["QTY GAL"].concat(BARS[4].slice(1)), L + 290, 146, 98); vbar(g, A, ["PSI"].concat(BARS[5].slice(1)), L + 424, 146, 98);
      [["Endurance", go ? Math.floor(hrs) + ":" + ("0" + Math.floor(hrs % 1 * 60)).slice(-2) : "__:__", ""], ["No-Wind Range", go && A.gs > 30 ? String(Math.round(hrs * A.gs)) : "____", "NM"], ["Economy", go && A.gs > 30 ? (A.gs / gph).toFixed(1) : "__._", ""]].forEach(function (r, k) {
        var y = 334 + k * 122; box(g, L + 8, y, 174, 116, 3, null, "#dfe4e8", 2); T(g, r[0], L + 95, y + 28, 19, WH, "center"); T(g, r[1], L + 95 - (r[2] ? 12 : 0), y + 76, 24, WH, "center"); if (r[2]) T(g, r[2], L + 95 + wide(g, r[1], 24) / 2 - 8, y + 79, 14, WH);
      });
      var bx = L + 192, bw = Rt - 8 - bx; box(g, bx, 334, bw, 360, 3, null, "#dfe4e8", 2);
      btn(g, bx + 10, 390, 62, 92, "\u2212", 30); btn(g, Rt - 80, 390, 62, 92, "+", 30); btn(g, bx + 74, 390, bw - 156, 92, "", 20); T(g, "Fuel Remaining", bx + bw / 2 - 1, 416, 19.5, WH, "center"); numT(g, typed(A, "fcal", F.rem.toFixed(1)), "gal", bx + bw / 2 + 38, 454, 25, CY);
      btn(g, bx + 10, 540, bw - 114, 92, "", 20); T(g, "Fuel Used", bx + (bw - 94) / 2, 566, 19.5, WH, "center"); numT(g, F.used.toFixed(1), "gal", bx + (bw - 94) / 2 + 38, 604, 25, CY); btn(g, Rt - 108, 540, 90, 92, "Reset", 21);
      hits.push(["ref-fuel", L + 230, 128, 120, 192], ["ref-fcal", bx + 6, 384, bw - 10, 104], ["fc-set", bx + 76, 384, bw - 160, 104], ["fc-minus", bx + 6, 384, 70, 104], ["fc-plus", Rt - 84, 384, 72, 104], ["fc-reset", Rt - 112, 534, 100, 104]);
    }
  }

  /* ---------------- G5 (640 x 452: its places are measured from the user's photo of the lit panel, laid out flat) ---------------- */

  function g5(g, A, hits) {
    var up = A.up.g5, cx = 320, y0 = 232, i, y, W = 640, H = 452, BK = "#0b0e13";
    g.save(); g.beginPath(); g.rect(0, 0, W, H); g.clip(); g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
    if (up < 1) { g.restore(); return; }
    if (hits && up >= 6.5) hits.push(["ref-g5-alt", 484, y0 - 31, 144, 62], ["ref-g5-hdg", cx - 36, 0, 78, 39], ["ref-g5-baro", 466, 412, 172, 40]);
    if (up < 6.5) { g.globalAlpha = clamp((up - 1) / 1.2, 0, 1); logo(g, cx, 196, 250); T(g, "G5 Electronic Flight Instrument", cx, 268, 20, "#c9d2da", "center", "normal"); T(g, "Copyright Garmin Ltd. or its subsidiaries", cx, 408, 15, "#aab3bb", "center", "normal"); g.restore(); return; }
    var G5 = typeof window === "undefined" ? null : window.ChairFlyingG5, afl = AP3() && AP3().line(A) ? 27 : 0; if (G5 && G5.state(A).hsi && !(A.g5bat > 0)) { if (hits) hits.length = 0; G5.hsi(g, A, guide(A)); G5.over(g, A); g.restore(); return; }
    var F = A.fly || null, bank = F ? F.bank : 0, big = bank ? 420 : 0, v0 = F ? Math.max(20, F.ias) : 20, att = true, lined = up > 17, PX = 7.3, hy = y0 + (F ? F.pitch : 2.7) * PX, alt = altOf(A, A.baro5), h = A.pos.hdg - 1, test = testing(A), N = guide(A), s = hy / H;
    var dim = g.createLinearGradient(0, 0, 0, H); [[0, 0], [s, 0], [s, 1], [1, 1]].forEach(function (c) { dim.addColorStop(c[0], !att ? "rgba(44,60,112,.62)" : c[1] ? "rgba(96,48,0,.3)" : "rgba(0,40,170,.42)"); });
    if (att) {
      var q = g.createLinearGradient(0, 0, 0, hy); q.addColorStop(0, "#0c7ad6"); q.addColorStop(0.5, "#2b9fdc"); q.addColorStop(1, "#84cbe4"); g.save(); if (bank) roll(g, cx, y0, bank); g.fillStyle = q; g.fillRect(-big, -big, W + 2 * big, hy + big);
      q = g.createLinearGradient(0, hy, 0, H); q.addColorStop(0, "#cd9838"); q.addColorStop(1, "#d79f2c"); g.fillStyle = q; g.fillRect(-big, hy, W + 2 * big, H - hy + big); g.restore();
    }
    // the tapes' see-through backs
    g.fillStyle = dim; g.fillRect(0, 34, 140, 362); g.fillRect(470, 0, 170, 361); g.fillRect(140, 0, 330, 56);
    if (att) {
      g.save(); if (bank) roll(g, cx, y0, bank); line(g, -big, hy, W + big, hy, WH, 4.5);
      for (i = -4; i <= 7; i++) if (i) {                          // the pitch ladder
        y = hy - i * 2.5 * PX; var hw = i % 4 ? i % 2 ? 18 : 34 : 49; g.globalAlpha = y < 118 ? 0.45 : 1; line(g, cx - hw, y, cx + hw, y, WH, 4); g.globalAlpha = 1;
        if (i % 4 === 0) { P(g, "10", cx - 78, y + 1, 26, WH, "center"); P(g, "10", cx + 78, y + 1, 26, WH, "center"); }
      }
      g.strokeStyle = WH; g.lineWidth = 4.5; g.beginPath(); g.arc(cx, y0, 157, Math.PI * 1.167, Math.PI * 1.833); g.stroke();
      [-60, -45, -30, -20, -10, 10, 20, 30, 45, 60].forEach(function (d) { var a = (d - 90) * Math.PI / 180, L = d % 30 ? 10 : 20; line(g, cx + 157 * Math.cos(a), y0 + 157 * Math.sin(a), cx + (157 + L) * Math.cos(a), y0 + (157 + L) * Math.sin(a), WH, 4.5); });
      poly(g, [[cx, y0 - 157], [cx - 14, y0 - 180], [cx + 14, y0 - 180]], WH); g.restore(); poly(g, [[cx, y0 - 154], [cx - 14, y0 - 134], [cx + 14, y0 - 134]], WH);
      apBars(g, A, cx, y0, PX, 1.22); var ys = y0 - (A.pOff || 0) * PX;
      [-1, 1].forEach(function (d) {
        poly(g, [[cx, ys], [cx + d * 99, ys + 49], [cx + d * 46, ys + 47]], "#f4e33a", "#4a4306", 2.5); line(g, cx + d * 4, ys + 3, cx + d * 74, ys + 47, "#7c7010", 2.5);
        box(g, cx + (d < 0 ? -160 : 110), ys - 6, 50, 11, 3, "#f4e33a", "#4a4306", 2);
      });
    }
    if (!lined) { box(g, cx - 108, 124, 216, 48, 2, "rgba(44,48,40,.72)", "rgba(214,218,170,.55)", 1.5); P(g, "ALIGNING", cx, 151, 44, YE, "center"); }
    // speed
    g.save(); g.beginPath(); g.rect(0, 35, 141, 360); g.clip();
    [[20, 42, "#dc2c36"], [42, 70, "#fff"]].concat(F ? [[70, 104, BC.g], [104, 130, "#ffe21a"]] : []).forEach(function (s) { g.fillStyle = s[2]; g.fillRect(121.5, y0 - (s[1] - v0) * 8.05, 14.5, (s[1] - s[0]) * 8.05); });
    for (i = F ? Math.max(20, Math.ceil((v0 - 25) / 5) * 5) : 25; i <= v0 + 25; i += 5) { y = y0 - (i - v0) * 8.05; line(g, 117, y, 138, y, WH, 3.4); if (i % 10 === 0) P(g, String(i), 97, y + 1, 38, WH, "right"); }
    g.restore();
    poly(g, [[15, y0 - 26], [82, y0 - 26], [82, y0 - 57], [109, y0 - 57], [109, y0 - 11], [122, y0], [109, y0 + 11], [109, y0 + 55], [81, y0 + 55], [81, y0 + 25], [15, y0 + 25]], BK, "rgba(255,255,255,.7)", 2);
    if (F) { P(g, String(Math.floor(F.ias / 10)), 79, y0 + 1, 42, WH, "right"); P(g, String(Math.floor(F.ias) % 10), 83, y0 + 1, 42); } else { g.fillStyle = WH; g.fillRect(59, y0 - 3, 18, 6.5); g.fillRect(86, y0 - 3, 18, 6.5); }
    if (!F) [["92", "A", 312], ["76", "Y", 344.5], ["58", "X", 376.5]].forEach(function (v) { P(g, v[0], 127, v[2], 28.5, "#8deee4", "right"); poly(g, [[136, v[2]], [146, v[2] - 10.5], [162, v[2] - 10.5], [162, v[2] + 10.5], [146, v[2] + 10.5]], BK); P(g, v[1], 153.5, v[2] + 0.5, 16.5, "#e2f3ec", "center"); });
    if (!A.g5keep) { box(g, 6, 3 + afl, 131, 31.5, 2, BK, WH, 2.6); P(g, "TAS", 13, 20 + afl, 22); num(g, F ? String(Math.round(F.tas)) : "_ _ _", "KT", 134, 18 + afl, F ? 25 : 22, WH); }
    box(g, 1.5, 398, 126, 26.5, 2, BK, WH, 2.6); P(g, "GS", 6, 412, 22); num(g, String(Math.round(A.gs)), "KT", 100, 411, 27, MG);
    box(g, 1.5, 429, 126, 25, 2, BK, WH, 2.6); P(g, "OAT", 6, 442, 21); P(g, A.oat + "\u00b0F", 123, 442, 21, WH, "right");
    // altitude, vertical speed
    g.save(); g.beginPath(); g.rect(470, 0, 170, 361); g.clip();
    for (i = Math.floor((alt - 120) / 20) * 20; i < alt + 220; i += 20) { y = y0 - (i - alt) * 1.18; line(g, 473, y, i % 100 ? 486 : 497, y, WH, 3.4); if (i % 100 === 0) P(g, String(i), 510, y + 1, 36.5); }
    g.restore();
    [["15", -210], ["10", -142], ["5", -72], ["5", 72]].forEach(function (v) { P(g, v[0], 630, y0 + v[1], 21, WH, "right"); line(g, 633, y0 + v[1], 640, y0 + v[1], WH, 3); });
    poly(g, [[485, y0 - 2], [497, y0 - 14], [497, y0 - 27], [577, y0 - 27], [577, y0 - 48], [625, y0 - 48], [625, y0 + 44], [577, y0 + 44], [577, y0 + 23], [497, y0 + 23], [497, y0 + 10]], BK, "rgba(255,255,255,.7)", 2);
    var hun = Math.floor(alt / 100), over = clamp((alt - hun * 100 - 80) / 20, 0, 1), tens = Math.round(alt / 20) * 20;      // (they roll over with the last two digits)
    g.save(); g.beginPath(); g.rect(499, y0 - 25, 77, 46); g.clip(); P(g, String(hun), 575, y0 + 1 + over * 42, 39, WH, "right"); if (over) P(g, String(hun + 1), 575, y0 + 1 - (1 - over) * 42, 39, WH, "right"); g.restore();
    g.save(); g.beginPath(); g.rect(578, y0 - 46, 46, 88); g.clip(); for (i = -2; i <= 2; i++) P(g, ("0" + ((tens + i * 20) % 100 + 100) % 100).slice(-2), 578, y0 + 1 - (tens + i * 20 - alt) * 1.75, 37); g.restore();
    box(g, 468, 363, 164, 47, 2, BK, WH, 2.8); P(g, "DENSITY ALT", 550, 374, 19, WH, "center", 154); num(g, dalt(A), "FT", 588, 396, 25, WH);
    box(g, 468, 415, 164, 35, 2, "#08302b", WH, 2.8); num(g, (A.baro5 / 100).toFixed(2), "IN", 606, 433, 31, "#8deee4");
    // heading strip, slip ball, rate of turn (with the autopilot's line over them, they're a little lower)
    if (afl) { g.fillStyle = "#04060a"; g.fillRect(0, 0, W, 27); apLine(g, A, 60, 14, 520, 23); }
    if (att) {
      g.save(); g.translate(0, afl); g.beginPath(); g.rect(141, 0, 328, 56); g.clip();
      if (lined) for (i = Math.floor(h - 18); i <= h + 18; i++) { var hx = cx + (i - h) * 9.9; line(g, hx, i % 5 ? 47.5 : 42.5, hx, 52.5, WH, i % 5 ? 3 : 3.6); if (i % 10 === 0) P(g, hdg3(i), hx, 22, 22.5, WH, "center"); }
      g.restore();
      dot(g, cx, 408.5, 18.8, WH); line(g, cx - 25, 388, cx - 25, 429, WH, 5); line(g, cx + 25, 388, cx + 25, 429, WH, 5);
      line(g, 134, 435.5, 466, 435.5, "rgba(255,248,214,.75)", 2.4); [-83, 0, 83].forEach(function (d) { line(g, cx + d, 436, cx + d, 452, "rgba(255,248,214,.85)", d ? 4 : 3); });
    }
    box(g, cx - 32, 4 + afl, 70, 32.5, 3, BK, WH, 2.6); P(g, lined ? hdg3(h) : "---", cx + 3, 21 + afl, 31.5, WH, "center");
    if (N && lined) {
      y = clamp(N.dev, -1.08, 1.08) * (!test && Math.cos((h - N.dtk) * Math.PI / 180) < -0.2924 ? -1 : 1) * 88; box(g, cx - 113, 351.5, 226, 25, 2, "rgba(120,66,20,.75)", WH, 2.4); [-88, -44, 44, 88].forEach(function (dd) { if (Math.abs(dd - y) > 9) ring(g, cx + dd, 364, 6.5, WH, 3.6); }); line(g, cx, 352, cx, 376, WH, 4);
      poly(g, N.to ? [[cx + y, 354], [cx + y + 10, 374], [cx + y - 10, 374]] : [[cx + y, 375], [cx + y + 10, 355], [cx + y - 10, 355]], MG);
    }
    if (lined && (test || N && typeof N.gp === "number")) {
      y = y0 - clamp(N.gp, -1.08, 1.08) * 76; box(g, 441, 108, 27, 219, 2, dim, WH, 2.4); box(g, 441, 108, 27, 25, 2, "#160f26"); P(g, "G", 454.5, 121, 20, MG, "center"); [-76, -38, 38, 76].forEach(function (dd) { if (Math.abs(y0 + dd - y) > 12) ring(g, 454.5, y0 + dd, 6.2, WH, 3.4); }); line(g, 441, y0 - 2, 469, y0 - 2, "#f4e33a", 4); poly(g, [[454.5, y - 11.5], [464.5, y], [454.5, y + 11.5], [444.5, y]], MG);
    }
    if (A.g5bat > 0 || A.g5keep) {                                // on its own battery, after the master's gone off: how full it is
      box(g, 6, 3, 131, 31.5, 2, BK, WH, 2.6); T(g, "97%", 13, 19, 22); box(g, 72, 10, 52, 17, 2, "#5fbf2c", "#d8f0c4", 2); g.fillStyle = "#d8f0c4"; g.fillRect(125, 14, 4, 9);
      box(g, 6, 38, 131, 28, 2, BK, WH, 2.6); P(g, "TAS", 13, 53, 20); num(g, "_ _ _", "KT", 134, 51, 20, WH);
    }
    if (G5) G5.over(g, A);
    if (A.g5bat > 0) {                                            // and the message with the seconds left
      q = g.createLinearGradient(0, 66, 0, 120); q.addColorStop(0, "#c9ced2"); q.addColorStop(0.35, "#5c646c"); q.addColorStop(1, "#12161b"); box(g, 118, 66, 404, 292, 4, q, "#dfe3e6", 3.5);
      T(g, "External Power Lost", cx, 98, 32, WH, "center", "bold", 292); T(g, "Shutting down in:", cx, 143, 31, "#f3ea2c", "center", "bold", 258);
      T(g, String(Math.max(1, Math.floor(A.g5bat))), cx, 214, 82, "#f3ea2c", "center"); T(g, "Press any key to continue", cx, 290, 30, WH, "center", "bold", 362); T(g, "on battery power", cx, 326, 30, WH, "center", "bold", 246);
    }
    g.restore();
  }

  /* ---------------- the radios' dot-matrix displays (480 x 88) ---------------- */

  var F57 = { " ": "0000000000", "*": "14083E0814", "+": "08083E0808", "%": "2313086462", ">": "0041221408", "<": "0814224100", "?": "0201510906", "_": "4040404040", "\u00b0": "0006090600", "\u266b": "60603F020C", "-": "0808080808", ".": "0060600000", "/": "2010080402", ":": "0036360000", "(": "001C224100", ")": "0041221C00",
    0: "3E5149453E", 1: "00427F4000", 2: "4261514946", 3: "2141454B31", 4: "1814127F10", 5: "2745454539", 6: "3C4A494930", 7: "0171090503", 8: "3649494936", 9: "064949291E",
    A: "7E1111117E", B: "7F49494936", C: "3E41414122", D: "7F4141221C", E: "7F49494941", F: "7F09090901", G: "3E4149497A", H: "7F0808087F", I: "00417F4100", J: "2040413F01", K: "7F08142241",
    L: "7F40404040", M: "7F020C027F", N: "7F0408107F", O: "3E4141413E", P: "7F09090906", Q: "3E4151215E", R: "7F09192946", S: "4649494931", T: "01017F0101", U: "3F4040403F", V: "1F2040201F",
    W: "3F4038403F", X: "6314081463", Y: "0708700807", Z: "6151494543" };
  // cw, ch: one dot's width and height. fat: strokes two dots thick, like the big frequencies.
  function dots(g, s, x, y, cw, ch, col, fat) {
    g.fillStyle = col;
    String(s).split("").forEach(function (c) {
      var m = F57[c] || F57[" "];
      for (var i = 0; i < 5; i++) { var b = parseInt(m.substr(i * 2, 2), 16); for (var j = 0; j < 7; j++) if (b >> j & 1) g.fillRect(x + i * cw, y + j * ch, cw * (fat ? 1.7 : 1.12), ch * (fat ? 1.06 : 1.08)); }
      x += cw * (c === "." ? 4 : 6);
    });
    return x;
  }
  function lcd(g, a, b, c) { var q = g.createLinearGradient(0, 0, 480, 40); q.addColorStop(0, a); q.addColorStop(0.55, b); q.addColorStop(1, c); g.fillStyle = q; g.fillRect(0, 0, 480, 88); }
  var LC = "#f7f8ff";
  function short(k) { var s = COM[mhz(k)]; return s ? (s[0] + " " + s[1]).trim() : ""; }
  // The radios' other pages, their menus and what they know about stations are radios.js's
  function RX() { return typeof window === "undefined" ? null : window.ChairFlyingRadios || null; }
  function navAt(A, k) { var r = RX(), s = NAV[mhz(k)]; return r ? r.navName(A, k) : s ? s.join(" ") : ""; }
  // o: where things stand, measured from the photo: [ACT, the frequency in use, its name, STB, the standby frequency, its name]
  function freqs(g, o, act, sby, ls, na, ns) {
    dots(g, "ACT", o[0], 38, 1.76, 1.78, LC); dots(g, mhz(act), o[1], 8, 4.5, 6.4, LC, true); dots(g, na, o[2], 61.5, Math.min(2.36, 196 / 6 / na.length), 2.5, LC);
    dots(g, ls, o[3], 38, 1.72, 1.78, LC); dots(g, mhz(sby), o[4], 8, 4.5, 6.4, LC, true); dots(g, ns, o[5], 61.5, Math.min(ns.length > 9 ? 2.4 : 2.36, (478 - o[5]) / 6 / ns.length), 2.5, LC);
  }
  function gnc(g, A, hits) {
    var up = A.up.gnc, o = [8, 35.5, 58, 270, 296.5, 319], R = RX(), first; if (R) R.tick(A); first = !R || R.plain(A, 2); if (hits) hits.push(["ref-com2", 2, 2, first ? 266 : 476, 84]); if (hits && first) hits.push(["gnc-sby", 268, 2, 210, 84]); g.save(); g.beginPath(); g.rect(0, 0, 480, 88); g.clip(); g.fillStyle = "#07060d"; g.fillRect(0, 0, 480, 88);
    if (up > 0.6) { lcd(g, "#4c5486", "#565f97", "#5d66a2"); if (up < 8.5) {        // what it is and how old its data is; it goes on by itself
        ["GNC 255A", "SW VER: 3.02", "AVN DB: " + short2(DB.navEnd) + " (" + DB.nav + ")", "DB REGION: AMERICAS"].forEach(function (t, n) { dots(g, t, 12, 5 + n * 20.5, 1.95, 2.05, LC); });
        ["PRESS ANY", "KEY TO", "CONTINUE"].forEach(function (t, n) { dots(g, t, [364, 382, 367][n], 5 + n * 20.5, 1.95, 2.05, LC); }); }
      else if (!(R && R.gnc(g, A))) {
        var nav = A.gncMode === "NAV", x = nav ? "" : A.tx > 0 && A.mic === 2 ? "TX" : rx(A, 2) ? "RX" : ""; dots(g, nav ? "NAV" : "COM", 224, 12, 2.5, 2.4, LC); if (x) dots(g, x, 9, 11, 2.3, 2.4, LC);
        if (nav) freqs(g, o, A.nav2.act, A.nav2.sby, "STB", navAt(A, A.nav2.act), navAt(A, A.nav2.sby));
        else freqs(g, o, A.com2.act, A.com2.sby, A.com2.mon ? "MN" : "STB", R ? R.short(A, A.com2.act) : short(A.com2.act), R ? R.short(A, A.com2.sby) : short(A.com2.sby));
        if (R) R.extra(g, A, 2);
      } }
    if (R && up > 0.6 && R.state(A).c.set.brt < 0) { g.fillStyle = "rgba(4,4,12," + -R.state(A).c.set.brt / 14 + ")"; g.fillRect(0, 0, 480, 88); }
    g.restore();
  }
  function gtr(g, A, hits) {
    var up = A.up.gtr, x, R = RX(), first; if (R) R.tick(A); first = !R || R.plain(A, 1); if (hits) hits.push(["ref-com1", 46, 2, first ? 220 : 432, 84]); if (hits && first) hits.push(["ref-com1s", 266, 2, 212, 84]); g.save(); g.beginPath(); g.rect(0, 0, 480, 88); g.clip(); g.fillStyle = "#07060d"; g.fillRect(0, 0, 480, 88);
    if (up > 0.6) { lcd(g, "#504f82", "#66588f", "#75649a"); if (up < 2.6) { dots(g, "GARMIN", 145, 12, 5, 5.4, LC, true); dots(g, "GTR 200", 192, 62, 2.1, 2.3, LC); }
      else if (!(R && R.gtr(g, A))) {
        x = A.tx > 0 && A.mic === 1 ? "TX" : rx(A, 1) ? "RX" : ""; dots(g, "USR", 6, 11, 2.06, 2.4, LC); dots(g, "EMR", 8, 62, 2.2, 2.7, LC); if (x) dots(g, x, 52, 11, 2.4, 2.4, LC);
        freqs(g, [52, 77.5, 107, 270, 296.5, 311], A.com1.act, A.com1.sby, "STB", R ? R.short(A, A.com1.act) : short(A.com1.act), (R ? R.short(A, A.com1.sby) : short(A.com1.sby)) || "COM STANDBY");
        if (A.com1.mon) dots(g, "M", 277, 14, 2.2, 2.3, LC); if (R) R.extra(g, A, 1);
      } }
    g.restore();
  }

  /* ---------------- GNX 375 (720 x 245) ---------------- */

  function field(g, x, y, w, h, a, b) { box(g, x, y, w, h, 5, "#0b1f1d", "#5fae9f", 1.6); T(g, a, x + w / 2, y + 14, 15.5, WH, "center"); T(g, b, x + w / 2, y + h * 0.67, 20, "#35f0c8", "center"); }
  // The GPS's number pad, for the fuel on board and the fuel flow: what it's for on top, the number in its field, round keys, 1 to 5 over 6 to 0
  function numPad(g, A, hits) {
    var t = A.typing, fob = t.k === "fob", was = A.gnx[t.k].toFixed(1);
    T(g, fob ? "Fuel on Board" : "Fuel Flow", 288, 19, 21, WH, "center"); box(g, 148, 36, 280, 47, 6, "#4a5257", "#9ab8ae", 1.8);
    T(g, t.s ? t.s + "_" : was, 278, 60, 32, t.s ? "#35f0c8" : "#a9b6b4", "right"); T(g, fob ? "GAL" : "GAL/HR", 290, 62, 19, WH, "left", "600");
    function key(s, id, x, y, w, h, px, col) { box(g, x, y, w, h, h / 2, "#0f2a30", "#5fae9f", 2); T(g, s, x + w / 2, y + h / 2 + 1, px, col || WH, "center"); hits.push([id, x - 4, y - 3, w + 8, h + 6]); }
    "1234567890".split("").forEach(function (s, n) { key(s, "gn-" + s, 18 + (n % 5) * 108, 91 + Math.floor(n / 5) * 50, 98, 44, 27); });
    function flat(s, id, x, y, w, h, px, col) { box(g, x, y, w, h, 7, "#0a1512", "#5fae9f", 2); T(g, s, x + w / 2, y + h / 2 + 1, px, col || WH, "center"); hits.push([id, x - 4, y - 3, w + 8, h + 6]); }
    flat("Cancel", "gn-back", 18, 193, 150, 44, 21); key(".", "gn-dot", 234, 193, 98, 44, 30); if (fob) flat("Full", "gn-full", 398, 193, 150, 44, 21);
    flat("\u232b", "gn-del", 574, 91, 136, 44, 25); flat("Enter", "gn-ent", 574, 141, 136, 96, 25, "#35f0c8");
  }
  function gnx(g, A, hits) {
    hits = hits || [];
    var p = gnxPage(A), i, H = 245; g.save(); g.beginPath(); g.rect(0, 0, 720, H); g.clip(); g.fillStyle = "#020405"; g.fillRect(0, 0, 720, H);
    if (p === "off" || p === "black") { g.restore(); return; }
    if (p === "splash") {
      g.globalAlpha = clamp((A.up.gnx - 2) / 1.2, 0, 1); logo(g, 360, 98, 268, g.globalAlpha); T(g, "GNX 375", 360, 158, 20, WH, "center"); T(g, "(c) Garmin Ltd or subs", 360, 182, 20, WH, "center"); T(g, "Touch Screen to Continue", 360, 206, 20, "#58d8c4", "center"); g.restore(); return;
    }
    if (p === "test" && A.typing && A.typing.gps) { numPad(g, A, hits); g.restore(); return; }
    if (p === "start" || p === "test") {
      var L = p === "start" ? 0 : 1;
      if (L) {
        box(g, 8, 5, 568, 201, 6, "#04080a", "#9ab8ae", 2);
        field(g, 588, 5, 124, 62, "Fuel on Board", typed(A, "fob", A.gnx.fob.toFixed(1)) + " GAL"); field(g, 588, 74, 124, 62, "Fuel Flow", typed(A, "flow", A.gnx.flow.toFixed(1)) + " GAL/HR"); hits.push(["gnx-fob", 584, 2, 132, 69], ["gnx-flow", 584, 71, 132, 69]);
      } else field(g, 588, 74, 124, 62, "", ""), T(g, "Databases", 650, 106, 19.5, WH, "center");
      box(g, 588, 146, 124, 62, 6, "#0a1512", "#5fae9f", 2.2); T(g, "Continue", 650, 177.5, 21, WH, "center"); hits.push(["gnx-continue", 584, 141, 132, 71]);
      if (p === "test") {
        [["LCDI", "Half Left", "TO/FROM", "To"], ["LFLG", "Out of View", "OBS", "150\u00b0"], ["VCDI", "Half Up", "DTK", "150\u00b0"], ["VFLG", "Out of View", "", ""]].forEach(function (r, n) {
          var y = 22 + n * 28.5; T(g, r[0], 20, y, 21.5, WH, "left", "600"); T(g, r[1], 156, y, 21.5, WH, "left", "600"); T(g, r[2], 342, y, 20.5, WH, "left", "600"); T(g, r[3], 460, y, 21.5, WH, "left", "600");
        });
        line(g, 10, 126, 574, 126, "#55706a", 1.5);
        ["All map and terrain data provided is only to be used as a", "general reference to your surroundings and as an aid to", "situational awareness."].forEach(function (s, n) { T(g, s, 20, 144 + n * 24, 18.5, WH, "left", "600", 550); });
      } else {
        // its software, and its databases with the day each one runs out
        box(g, 8, 14, 128, 192, 6, null, "#9ab8ae", 1.8); box(g, 142, 14, 436, 192, 6, null, "#9ab8ae", 1.8); g.fillStyle = "#020405"; g.fillRect(28, 8, 84, 12); g.fillRect(156, 8, 176, 12); T(g, "Version", 70, 15, 19, WH, "center"); T(g, "Active Databases", 164, 15, 19);
        [["Main SW:", 3.22], ["GPS SW:", 8.2], ["XPDR SW:", "2.80"]].forEach(function (r, n) { T(g, r[0], 72, 42 + n * 58, 18.5, WH, "center"); T(g, String(r[1]), 72, 63 + n * 58, 18.5, WH, "center"); });
        [["nav", "Navigation", DB.nav, DB.navEnd], ["base", "Basemap", DB.yr + "M1", ""], ["obst", "OBST/HOT", DB.yr + "B" + DB.n, DB.end], ["taxi", "SafeTaxi", DB.yr + "S" + DB.n, DB.end], ["terr", "Terrain", "20T1", ""]].forEach(function (r, n) {
          var y = 45 + n * 34; sign(g, r[0], 164, y, 1.05); T(g, r[1], 184, y, 19); T(g, r[2] + (r[3] ? ", Current until " + short2(r[3]) : ""), 296, y, 19, WH, "left", 0, 276);
        });
      }
      var q = g.createLinearGradient(0, 212, 0, 243); q.addColorStop(0, "#1c2419"); q.addColorStop(0.5, "#6d7a4d"); q.addColorStop(1, "#1c2419"); g.fillStyle = q; g.fillRect(3, 212, 714, 31);
      [98, 193, 475, 570].forEach(function (x) { line(g, x, 213, x, 242, "#97a47a", 1.5); });
      box(g, 243, 212, 182, 31, 4, "#04080a", "#c4d2a8", 1.5); T(g, p === "test" ? "Instrument Test" : "SW/Databases", 334, 228, 20, WH, "center", "600");
      g.restore(); return;
    }
    if (window.ChairFlyingGPS) window.ChairFlyingGPS.draw(g, A, hits);      // from here on it's the working GPS: gps.js
    g.restore();
  }

  // Everything up and running straight away (for starting part way through, and the 3D panel in flight).
  function allUp(A) {
    A.bat = A.gen = true; Object.keys(A.up).forEach(function (k) { A.up[k] = 60; }); A.g5bat = 0; A.g3xOk = true; A.gnx.page = "home"; A.volts = 12.7; A.power = true;
  }

  window.ChairFlyingAvionics = {
    DARK: DARK, darkLeft: darkLeft, typed: typed,
    create: create, tick: tick, allUp: allUp, COM: COM, NAV: NAV, BREAKERS: BREAKERS, mhz: mhz, hdg3: hdg3,
    g3xReady: g3xReady, attOk: attOk, hdgOk: hdgOk, airOk: airOk, gnxPage: gnxPage, testing: testing, G5_LEFT: G5_LEFT, altOf: altOf, xpdrMode: xpdrMode, dbs: dbs,
    draw: { g3x: g3x, g5: g5, gnc: gnc, gtr: gtr, gnx: gnx }, rr: rr, dots: dots,
    _g: { T: T, P: P, rr: rr, box: box, line: line, poly: poly, ring: ring, dot: dot, redX: redX, btn: btn, num: num, numT: numT, wide: wide, penWidth: penWidth, sign: sign, station: station, navAt: navAt, short2: short2, dbs: dbs, guide: guideX, linked: linked, xpdrMode: xpdrMode, DB: DB, COM: COM, NAV: NAV },      // (for g3x.js)
    code: avionics                                // (for scene.js's helper)
  };
})();
