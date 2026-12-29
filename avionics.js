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

  var FONT = '"DejaVu Sans","Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif';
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
      eng: { on: false, rpm: 0, map: 29.4, gph: 0, oilp: 0, oilt: 55, egt: 55, ct: 55, fuelp: 0, crank: 0, ran: 0 },
      fuel: 11, oat: 45, volts: 12.7, amps: 0, power: false,
      up: { g3x: 0, g5: 0, gnc: 0, gtr: 0, gnx: 0, gmc: 0, ahrs: 0 },
      g3xOk: false,                                   // the G3X's start-up page accepted
      g3xWin: null, pad: "", split: false,            // a window open on the G3X: com1, com2, xpdr
      gnx: { page: "start", pad: "", ident: 0 },
      com1: { act: 122950, sby: 122925, vol: true, mon: false }, com2: { act: 122950, sby: 118825, vol: true, mon: false },
      nav2: { act: 114600, sby: 110500 }, gncMode: "COM", mic: 1, both: false, rx: 0, tx: 0,
      xpdr: { code: "1200", mode: "AUTO" },
      baro: 2992, baro5: 2992, baroSet: false, qnh: 3002,
      bug: 238, altSel: 1600, crs: 359, ap: "",
      elev: 589, pos: { x: 487, y: -1110, hdg: 90 }, gs: 0
    };
  }

  function erpm(A) { return A.eng.rpm; }
  function g3xReady(A) { return A.up.g3x > 9 && A.g3xOk; }
  function airOk(A) { return A.up.ahrs > 9; }
  function attOk(A) { return A.up.ahrs > 19; }
  function hdgOk(A) { return A.up.ahrs > 23; }
  function gnxPage(A) { return A.up.gnx <= 0 ? "off" : A.up.gnx < 2 ? "black" : A.up.gnx < 9 ? "splash" : A.gnx.page; }
  function testing(A) { return gnxPage(A) === "test" && A.brk.ARINC; }     // the GPS sends its test picture to the G3X and G5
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
    for (k in on) A.up[k] = A.power && on[k] ? A.up[k] + dt : 0;
    if (!A.up.g3x) { A.g3xOk = false; A.g3xWin = null; A.split = false; A.baroSet = false; }
    if (!A.up.gnx) { A.gnx.page = "start"; A.gnx.pad = ""; }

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
    if (f) { e.ran += x; A.fuel = Math.max(0, A.fuel - e.gph / 3600 * x); }
    var vw = !A.power ? 0 : genOn ? 13.9 : cranking ? 10.6 : 12.7 - (A.rock.ldg ? 0.2 : 0);
    A.volts += (vw - A.volts) * (1 - Math.exp(-dt / 0.6));
    A.amps = !A.power ? 0 : genOn ? 6.2 : -(5 + (A.rock.ldg ? 4 : 0) + (A.rock.nav ? 2 : 0) + (cranking ? 60 : 0));
    if (A.gnx.ident > 0) A.gnx.ident -= dt;
    return A;
  }

  /* ---------------- drawing helpers ---------------- */

  // (max: squeezed together where a phone's letters come out wider than that)
  function T(g, s, x, y, px, col, al, w, max) {
    g.font = (w || "bold") + " " + px + "px " + FONT; g.fillStyle = col || WH; g.textAlign = al || "left"; g.textBaseline = "middle";
    if (max) g.fillText(s, x, y, max); else g.fillText(s, x, y);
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

  /* ---------------- the airport, as the G3X's synthetic vision and map draw it ---------------- */
  // Rectangles in feet, x = north, y = east (the same numbers as scene.js).
  var CONN = [-3498, -3052, -1192, -54, 1102, 3038, 3508];
  function rect(x0, x1, y0, y1) { return [[x0, y0], [x0, y1], [x1, y1], [x1, y0]]; }
  var RWY = rect(-3501, 3501, -75, 75);
  var TAXI = [rect(-3533, 3543, -512, -456), rect(-1900, 1900, -775, -725), rect(1077, 1127, -760, -460), rect(462, 512, -1500, -750)]
    .concat(CONN.map(function (c) { return rect(c - 32, c + 32, -460, -70); }));

  function ground(g, A, cx, hy, F, pts, col) {
    var h = A.pos.hdg * Math.PI / 180, c = Math.cos(h), s = Math.sin(h), near = 6, eye = 14;
    var q = pts.map(function (p) { var dx = p[0] - A.pos.x, dy = p[1] - A.pos.y; return [dx * c + dy * s, -dx * s + dy * c]; }), out = [];
    q.forEach(function (a, i) {
      var b = q[(i + 1) % q.length];
      if (a[0] > near) out.push(a);
      if ((a[0] > near) !== (b[0] > near)) { var f = (near - a[0]) / (b[0] - a[0]); out.push([near, lerp(a[1], b[1], f)]); }
    });
    if (out.length > 2) poly(g, out.map(function (p) { return [cx + F * p[1] / p[0], hy + F * eye / p[0]]; }), col);
  }

  /* ---------------- G3X Touch ---------------- */

  // hits: a list the tappable parts are added to ([id, x, y, w, h], in the screen's own units).
  // W: how wide (1280 is the real shape; the 3D panel's opening is a bit wider). H is always 768.
  function g3x(g, A, W, hits) {
    W = W || 1280; hits = hits || [];
    g.save(); g.beginPath(); g.rect(0, 0, W, 768); g.clip();
    g.fillStyle = "#000"; g.fillRect(0, 0, W, 768);
    var up = A.up.g3x, cx = W / 2;
    if (up <= 1.6) { if (up > 0.7) { g.fillStyle = "rgba(60,70,90," + (up - 0.7) * 0.25 + ")"; g.fillRect(0, 0, W, 768); } g.restore(); return; }
    if (up < 9) {                                                  // GARMIN, fading up
      var a = clamp((up - 1.6) / 1.4, 0, 1);
      g.globalAlpha = a;
      T(g, "GARMIN", cx, 320, 92, WH, "center"); poly(g, [[cx + 214, 262], [cx + 240, 262], [cx + 227, 240]], "#1f8fe0");
      T(g, "G3X Touch\u2122", cx, 412, 34, "#c9d2da", "center", "normal");
      g.restore(); return;
    }
    if (!A.g3xOk) {                                               // the start-up page: databases, then Accept
      // (after the picture in Garmin's guide for it: the databases with their cycles, what has run out in yellow, the weather note in our own words, a yellow line under it)
      var L = 26, Rt = W - 26, q0 = g.createLinearGradient(0, 0, 0, 46), Y9 = 0;
      box(g, 6, 4, W - 12, 758, 8, "#20262a", "#59646c", 2); q0.addColorStop(0, "#4b545b"); q0.addColorStop(1, "#20262a"); g.fillStyle = q0; g.fillRect(8, 6, W - 16, 42);
      T(g, "Databases", cx, 29, 33, WH, "center");
      [["Americas Aviation Data 2613", "Expires 20-JAN-2027"], ["US SafeTaxi 26S7", "Expires 17-FEB-2027"], ["US Obstacles 26B7", "Expires 17-FEB-2027"], ["Worldwide Terrain", ""], ["US IFR/VFR Charts 2613", "Expires 20-JAN-2027"]].forEach(function (r, i) {
        var y = 82 + i * 48, x = 52; Y9 = y; T(g, r[0], 92, y, 27, WH, "left", "600"); if (r[1]) T(g, r[1], Rt, y, 27, WH, "right", "600");
        if (i === 0) { poly(g, [[x, y - 19], [x + 19, y], [x, y + 19], [x - 19, y]], "#d43fb4"); line(g, x - 8, y + 5, x + 8, y - 5, WH, 3); }
        else if (i === 1) { box(g, x - 19, y - 16, 38, 32, 4, "#f2c01c"); T(g, "A\u2192", x, y + 1, 21, "#14181c", "center"); }
        else if (i === 2) { [0, 45, 90, 135].forEach(function (d) { var c = Math.cos(d * Math.PI / 180) * 16, n = Math.sin(d * Math.PI / 180) * 16; line(g, x - c, y - n, x + c, y + n, WH, 2.5); }); line(g, x, y - 2, x - 9, y + 19, WH, 3); line(g, x, y - 2, x + 9, y + 19, WH, 3); }
        else if (i === 3) { poly(g, [[x - 19, y + 16], [x - 5, y - 15], [x + 6, y + 16]], "#e23b2c"); poly(g, [[x - 4, y + 16], [x + 8, y - 6], [x + 20, y + 16]], "#f2c01c"); }
        else { box(g, x - 18, y - 15, 36, 30, 3, "#dfe6d8"); line(g, x - 6, y - 15, x - 6, y + 15, "#7f9a6c", 2.5); line(g, x + 6, y - 15, x + 6, y + 15, "#7f9a6c", 2.5); line(g, x - 15, y + 8, x + 14, y - 9, "#c23bb0", 3); }
      });
      hits.push(["ref-dates", L, 56, W - 52, 246]);
      line(g, L, 330, Rt, 330, "#7d8890", 2); T(g, "CAUTION - ADVISORY ONLY", cx, 362, 25, WH, "center", "600");
      ["Weather sent to this screen can be late, wrong or missing.", "Never rely on it alone. Check another weather source", "before any decision that matters for safety."].forEach(function (t, i) { T(g, t, cx, 404 + i * 36, 25, WH, "center", "600"); });
      line(g, L, 516, Rt, 516, "#7d8890", 2);
      ["Maps and terrain here are only a general reference.", "They help you know where you are. Look outside."].forEach(function (t, i) { T(g, t, cx, 550 + i * 36, 25, YE, "center", "600"); });
      btn(g, cx - 190, 640, 380, 96, "Press To Accept", 34); hits.push(["g3x-accept", cx - 190, 640, 380, 96]);
      g.restore(); return;
    }
    var split = A.split, R = split ? Math.round(W * 0.58) : W, X0 = 162;
    cx = split ? (X0 + R) / 2 - 22 : 719.5 + (W - 1280) / 2;
    pfd(g, A, X0, R, cx, W, split, hits);
    if (split) mfd(g, A, R, W, hits);
    eis(g, A, hits);
    cns(g, A, W, hits);
    // the foot: what the knobs do, the timers
    var q = g.createLinearGradient(0, 746, 0, 768); q.addColorStop(0, "#5b646c"); q.addColorStop(0.45, "#2b3239"); q.addColorStop(1, "#14181c");
    g.fillStyle = q; g.fillRect(0, 746, W, 22); line(g, 0, 746, W, 746, "#939ba2", 1.5);
    T(g, "Heading", 4, 757.5, 15.5); T(g, "\u27f3", 71, 757, 17, CY); T(g, "Altitude", 90, 757.5, 15.5);
    var s = Math.floor(A.clock) % 86400, hh = Math.floor(s / 3600), e = Math.floor(A.eng.ran), fx = Math.max(cx - 719.5, -255);
    function two(n) { return ("0" + Math.floor(n)).slice(-2); }
    [[421, "TMR", two(e / 60) + ":" + two(e % 60), 526], [530, "OAT", (A.up.ahrs > 5 ? A.oat : "--") + "\u00b0F", 619],
      [624.5, "TIME", (hh % 12 || 12) + ":" + two(s / 60 % 60) + ":" + two(s % 60) + (hh < 12 ? "am" : "pm"), 757], [762.5, "", "", 0]].forEach(function (c) {
      line(g, fx + c[0], 748, fx + c[0], 767, "#c3c9ce", 1.5); T(g, c[1], fx + c[0] + 6, 757.5, 15); T(g, c[2], fx + c[3], 757.5, 15, WH, "right");
    });
    T(g, "Messages", fx + 773, 757.5, 15, "#98a1a9"); ring(g, fx + 869, 757, 7, "#c3c9ce", 1.5); T(g, "i", fx + 869, 757.5, 11, "#c3c9ce", "center");
    T(g, "\u27f3", W - 47, 757, 17, CY, "right"); T(g, "Baro", W - 8, 757.5, 15.5, WH, "right");
    if (A.g3xWin) pad(g, A, W, hits);
    g.restore();
  }

  // The places on this screen are measured from the user's photo of the lit panel, laid out flat.
  function cell(g, x, w, a, b, c, col, bpx) {
    var q = g.createLinearGradient(0, 4, 0, 63), two = c === null, w0 = 0;       // (two: a title and a value, without a name under them)
    q.addColorStop(0, "#a2a8ae"); q.addColorStop(0.1, "#737b83"); q.addColorStop(0.42, "#1b212a"); q.addColorStop(1, "#090d13");
    g.fillStyle = q; g.fillRect(x, 4, w, 59);
    if (a) {
      var t = a.split("|"), y = two ? 22.5 : 15.5;                          // "COM 1|RX": what comes after the bar is green
      if (t[1]) { T(g, t[1], 0, -40, 17.5); w0 = g.measureText(" " + t[1]).width; }
      T(g, t[0], x + (w - w0) / 2, y, 17.5, WH, "center"); if (t[1]) T(g, t[1], x + (w - w0) / 2 + g.measureText(t[0]).width / 2 + 4, y, 17.5, GN);
    }
    if (b) T(g, b, x + w / 2, two ? 45 : a ? 36 : 33.5, bpx || 27.5, col || WH, "center", 0, w - 7);
    if (c) T(g, c, x + w / 2, 54, 15, WH, "center", 0, w - 7);
  }
  function station(k) { var s = COM[mhz(k)]; return s ? (s[0] + " " + s[2]).trim() : ""; }
  function cns(g, A, W, hits) {
    var k = W / 1280;
    g.save(); g.scale(k, 1);
    g.fillStyle = "#05070c"; g.fillRect(0, 0, 1280, 66);
    var no = "---.---", c1 = A.up.gtr > 3, c2 = A.up.gnc > 3, tx1 = A.tx > 0 && A.mic === 1, tx2 = A.tx > 0 && A.mic === 2;
    cell(g, 2, 117, "COM 1" + (tx1 ? "|TX" : A.rx === 1 ? "|RX" : ""), c1 ? mhz(A.com1.act) : no, c1 ? station(A.com1.act) : "", A.mic === 1 ? GN : WH);
    cell(g, 119, 120, "STBY", c1 ? mhz(A.com1.sby) : no, c1 ? station(A.com1.sby) : "", CY);
    cell(g, 243, 79, "", "Audio", "", WH, 19.5);
    [[322, "MIC", String(A.mic)], [403, "COM", A.both ? "1+2" : String(A.mic)]].forEach(function (q) {
      cell(g, q[0], 81, q[1], "", "");
      poly(g, [[q[0] + 43, 29], [q[0] + 43, 55.5], [q[0] + 73, 42]], GN); T(g, q[2], q[0] + 47, 42.5, q[2].length > 1 ? 10.5 : 16, "#0b3a08");
    });
    var xm = xpdrMode(A), xv = xm ? (A.gnx.ident > 0 ? "ID" : xm) : "";
    cell(g, 487, 124, "XPDR", "", null); T(g, xm ? A.xpdr.code : "----", xv ? 494 : 549, 45, 27.5, xm === "STBY" ? WH : GN, xv ? "left" : "center", 0, 62); if (xv) T(g, xv, 604, 46, 19, xm === "STBY" ? WH : GN, "right", 0, 41);
    T(g, "WPT", 664, 22.5, 18, WH, "center"); T(g, testing(A) ? "GARMN" : "_____", 664, 46, 26, MG, "center", 0, 90);
    cell(g, 717, 119, "NAV 2", c2 ? mhz(A.nav2.act) : no, c2 && NAV[mhz(A.nav2.act)] ? NAV[mhz(A.nav2.act)].join(" ") : "", WH);
    cell(g, 836, 117, "STBY", c2 ? mhz(A.nav2.sby) : no, c2 && NAV[mhz(A.nav2.sby)] ? NAV[mhz(A.nav2.sby)].join(" ") : "", CY);
    cell(g, 956, 118, "COM 2" + (tx2 ? "|TX" : A.rx === 2 ? "|RX" : ""), c2 ? mhz(A.com2.act) : no, c2 ? station(A.com2.act) : "", A.mic === 2 ? GN : WH);
    cell(g, 1074, 118, "STBY", c2 ? mhz(A.com2.sby) : no, c2 ? station(A.com2.sby) : "", CY);
    cell(g, 1196, 78, "", "", ""); box(g, 1209, 12, 51, 30, 2, "#e9eef0"); g.fillStyle = "#8fd2dc"; g.fillRect(1235.5, 14, 22.5, 26); line(g, 1234.5, 12, 1234.5, 42, "#8b959c", 1.5); T(g, A.split ? "Full" : "Split", 1235, 52.5, 17, WH, "center");
    [119, 322, 403, 836, 1074].forEach(function (x) { line(g, x, 7, x, 60, "#aeb5bb", 2); });
    [[2, 237], [243, 241], [487, 124], [717, 236], [956, 236], [1196, 78]].forEach(function (q) { box(g, q[0], 4, q[1], 59, 4, null, "#dfe3e6", 2.6); });
    g.restore();
    [["g3x-com1", 2, 117], ["g3x-com1s", 119, 120], ["g3x-mic", 322, 81], ["g3x-both", 403, 81], ["g3x-xpdr", 487, 124], ["g3x-com2", 956, 118], ["g3x-com2s", 1074, 118], ["g3x-split", 1196, 78]]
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
  function val(A, k) { return k === "fuel" ? A.fuel : A.eng[k]; }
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
  function dial(g, x, y, R, label, v, dec, lo, hi, cols) {
    var a0 = Math.PI * 0.69, a1 = Math.PI * 2.044, f = clamp((v - lo) / (hi - lo), 0, 1);
    cols.forEach(function (c) {
      g.strokeStyle = BC[c[0]]; g.lineWidth = R * 0.2; g.beginPath();
      g.arc(x, y, R * 0.9, lerp(a0, a1, (c[1] - lo) / (hi - lo)), lerp(a0, a1, (c[2] - lo) / (hi - lo)) + 0.01); g.stroke();
    });
    g.save(); g.translate(x, y); g.rotate(lerp(a0, a1, f)); poly(g, [[-R * 0.04, -R * 0.075], [R * 0.82, -1.3], [R * 0.82, 1.3], [-R * 0.04, R * 0.075]], WH); g.restore();
    T(g, label, x + R * 0.95, y + R * 0.32, R * 0.3, WH, "right"); T(g, v.toFixed(dec), x + R * 0.95, y + R * 0.65, R * 0.4, WH, "right");
  }
  var RPMC = [["w", 0, 1400], ["g", 1400, 5500], ["y", 5500, 5800], ["r", 5800, 6200]], MAPC = [["w", 0, 15], ["g", 15, 29.5], ["w", 29.5, 35]];
  function eis(g, A, hits) {
    g.fillStyle = "#080b11"; g.fillRect(0, 66, 161, 680); line(g, 161.5, 66, 161.5, 746, "#e3e7ea", 2.5);
    if (!A.brk.EIS) { redX(g, 6, 74, 150, 664); return; }
    dial(g, 78, 139.5, 66, "MAN IN", A.eng.map, 1, 0, 35, MAPC);
    dial(g, 78, 266, 66, "RPM", Math.round(A.eng.rpm / 10) * 10, 0, 0, 6200, RPMC);
    BARS.forEach(function (b, i) { bar(g, A, b, 11.5, 348.5 + i * 56.9, 135); hits.push(["ref-" + b[1], 3, 332 + i * 56.9, 156, 54]); });
    hits.push(["g3x-eis", 0, 66, 161, 680], ["ref-rpm", 5, 197, 152, 126]);
  }

  // A number with its small unit behind it (KT, FT, IN), its right end at x.
  function num(g, s, unit, x, y, px, col) { T(g, unit, x, y + px * 0.12, px * 0.6, col, "right"); T(g, s, x - g.measureText(unit).width - px * 0.05, y, px, col, "right"); }

  function pfd(g, A, X0, R, cx, W, split, hits) {
    var y0 = 264.5, PX = 14.2, pitch = 2.4, hy = y0 + pitch * PX, air = airOk(A), att = attOk(A), hd = hdgOk(A), test = testing(A), i, y, q, dim, BK = "#0a0e15", s;
    g.save(); g.beginPath(); g.rect(X0, 66, R - X0, 680); g.clip();
    dim = g.createLinearGradient(0, 66, 0, 746); y = (hy - 66) / 680;                 // the see-through boxes: blue in front of the sky, grey in front of the ground
    [[0, 0], [y, 0], [y, 1], [1, 1]].forEach(function (c) { dim.addColorStop(c[0], !att ? "rgba(44,60,112,.62)" : c[1] ? "rgba(7,11,40,.5)" : "rgba(4,26,150,.52)"); });
    if (att) {
      q = g.createLinearGradient(0, 66, 0, hy); q.addColorStop(0, "#0270d6"); q.addColorStop(0.6, "#0a7fda"); q.addColorStop(0.88, "#3a9fe2"); q.addColorStop(1, "#8ac6ec");
      g.fillStyle = q; g.fillRect(X0, 66, R - X0, hy - 66);
      q = g.createLinearGradient(0, hy, 0, 746); q.addColorStop(0, "#5a7224"); q.addColorStop(0.1, "#637c29"); q.addColorStop(1, "#6f8a35");
      g.fillStyle = q; g.fillRect(X0, hy, R - X0, 746 - hy);
      for (i = 0; i < 7; i++) { g.fillStyle = i % 2 ? "rgba(40,62,10,.15)" : "rgba(160,190,70,.09)"; y = hy + 6 + i * i * 5.5; g.fillRect(X0, y, R - X0, 4 + i * 3); }
      if (hd && A.up.gnx > 20 || hd && A.up.g3x > 30) {                       // (the runways, like the real one: no taxiways)
        ground(g, A, cx, hy, 57.3 * PX, RWY, "#54585c"); ground(g, A, cx, hy, 57.3 * PX, rect(-3400, 3400, -2, 2), "#fff");
      }
      line(g, X0, hy, R, hy, "#fff", 3);
      for (i = -2; i <= 5; i++) if (i) {                          // the pitch ladder, between the bank scale and the slip ball
        y = hy - i * 2.5 * PX; if (y < y0 - 102 || y > y0 + 84) continue;
        line(g, cx - (i % 2 ? 13 : 20), y, cx + (i % 2 ? 13 : 20), y, "#fff", 2.4);
        if (i % 2 === 0) { T(g, String(Math.abs(i * 2.5)), cx - 42, y, 19, WH, "center"); T(g, String(Math.abs(i * 2.5)), cx + 42, y, 19, WH, "center"); }
      }
      g.strokeStyle = "#fff"; g.lineWidth = 2.6; g.beginPath(); g.arc(cx, y0, 127, Math.PI * 1.167, Math.PI * 1.833); g.stroke();   // bank scale
      [-60, -45, -30, -20, -10, 10, 20, 30, 45, 60].forEach(function (d) {
        var a = (d - 90) * Math.PI / 180, L = d % 30 ? 9 : 16; line(g, cx + 127 * Math.cos(a), y0 + 127 * Math.sin(a), cx + (127 + L) * Math.cos(a), y0 + (127 + L) * Math.sin(a), "#fff", 2.4);
      });
      poly(g, [[cx, y0 - 127], [cx - 8, y0 - 141], [cx + 8, y0 - 141]], WH); poly(g, [[cx, y0 - 125], [cx - 8.5, y0 - 110], [cx + 8.5, y0 - 110]], WH);
      [-1, 1].forEach(function (d) {
        poly(g, [[cx, y0 - 1], [cx + d * 82, y0 + 31], [cx + d * 46, y0 + 31]], "#f2c93c", "#3d3306", 1.5); line(g, cx + d * 2, y0 + 1, cx + d * 63, y0 + 30.5, "#8d6c12", 1.2);
        box(g, cx + (d < 0 ? -168 : 130), y0 - 6, 38, 11, 2, "#efc63a", "#3b3208", 1.2);
      });
      box(g, cx - 78.5, 362.5, 157, 27.5, 5, dim, "rgba(220,226,214,.35)", 1); dot(g, cx, 376, 12, WH); line(g, cx - 16, 363, cx - 16, 389.5, WH, 2.6); line(g, cx + 16, 363, cx + 16, 389.5, WH, 2.6);
    } else {
      g.fillStyle = "#04060a"; g.fillRect(X0, 66, R - X0, 680);
      if (A.brk.ADAHRS) { box(g, cx - 128, 190, 256, 92, 8, "#10151a", "#c8ced3", 2); T(g, "AHRS ALIGN", cx, 220, 28, YE, "center"); T(g, "Keep Wings Level", cx, 256, 19, WH, "center"); }
      else { redX(g, cx - 130, 118, 260, 240); T(g, "ATTITUDE FAIL", cx, 238, 24, YE, "center"); }
    }
    box(g, cx - 188, 66, 376, 32, 5, "rgba(4,62,196,.62)", "rgba(150,190,250,.75)", 1.8);         // the autopilot's line
    if (A.ap) T(g, A.ap, cx, 82.5, 19, GN, "center");

    // airspeed
    var ax = split ? cx - 252 : cx - 295, aw = 96.5;
    box(g, ax, 98.5, aw, 331.5, 5, dim);
    if (air) {
      g.save(); g.beginPath(); g.rect(ax, 127, aw, 273); g.clip();
      [[20, 42, "#dd2f42"], [42, 70, "#fff"], [70, 104, BC.g], [104, 130, "#ffe21a"]].forEach(function (s) { g.fillStyle = s[2]; g.fillRect(ax + aw - 11.5, y0 - (s[1] - 20) * 3.97, 10.5, (s[1] - s[0]) * 3.97); });
      for (i = 20; i <= 60; i += 5) { y = y0 - (i - 20) * 3.97; line(g, ax + aw - 17, y, ax + aw - 1, y, WH, 2); if (i % 10 === 0 && i > 20) T(g, String(i), ax + 67, y, 26, WH, "right"); }
      g.restore();
      poly(g, [[ax + 9, y0 - 17.5], [ax + 62.5, y0 - 17.5], [ax + 62.5, y0 - 34.5], [ax + 80.5, y0 - 34.5], [ax + 80.5, y0 - 7], [ax + 87, y0], [ax + 80.5, y0 + 7], [ax + 80.5, y0 + 34.5], [ax + 62.5, y0 + 34.5], [ax + 62.5, y0 + 17.5], [ax + 9, y0 + 17.5]], BK, "rgba(255,255,255,.3)", 1);
      g.fillStyle = WH; g.fillRect(ax + 44, y0 - 2, 14, 4); g.fillRect(ax + 62.5, y0 - 2, 14, 4);
      [["92", "A", 354.5], ["76", "Y", 372.5], ["58", "X", 390.5]].forEach(function (v) { T(g, v[0], ax + 92.5, v[2], 17.5, CY, "right"); poly(g, [[ax + 100.5, v[2]], [ax + 106.5, v[2] - 8], [ax + 120, v[2] - 8], [ax + 120, v[2] + 8], [ax + 106.5, v[2] + 8]], BK); T(g, v[1], ax + 113, v[2] + 0.5, 12.5, "#d8efe9", "center"); });
    } else redX(g, ax, 127, aw, 273);
    hits.push(["ref-ias", ax, 98.5, aw + 26, 332]);
    box(g, ax, 98.5, aw, 28.5, 4, "#072a78"); T(g, "TAS", ax + 3, 113, 17); num(g, "_ _ _", "KT", ax + 93, 112, 18, WH);
    box(g, ax, 400, aw, 30, 4, BK); T(g, "GS", ax + 3, 416, 18); if (A.up.gnx > 16 || A.up.g3x > 30) num(g, String(Math.round(A.gs)), "KT", ax + 93, 415, 25, MG); else T(g, "___", ax + 92, 412, 18, MG, "right");

    // altitude, vertical speed, the altimeter setting
    var tx = split ? cx + 150 : cx + 197.5, tw = 97.5, vx = tx + tw, alt = altOf(A, A.baro);
    box(g, tx, 98.5, tw, 301, 5, dim);
    if (air) {
      g.save(); g.beginPath(); g.rect(tx, 127, tw, 246); g.clip();
      for (i = Math.floor((alt - 260) / 20) * 20; i < alt + 260; i += 20) {
        y = y0 - (i - alt) * 0.594; line(g, tx + 1.5, y, tx + (i % 100 ? 7 : 12.5), y, WH, 2); if (i % 100 === 0) T(g, String(i), tx + 23, y, 25);
      }
      g.restore();
      poly(g, [[tx + 6.5, y0], [tx + 13, y0 - 7], [tx + 13, y0 - 17.5], [tx + 61.5, y0 - 17.5], [tx + 61.5, y0 - 29.5], [tx + 92, y0 - 29.5], [tx + 92, y0 + 29.5], [tx + 61.5, y0 + 29.5], [tx + 61.5, y0 + 17.5], [tx + 13, y0 + 17.5], [tx + 13, y0 + 7]], BK, "rgba(255,255,255,.3)", 1);
      var hun = Math.floor(alt / 100), over = clamp((alt - hun * 100 - 80) / 20, 0, 1), tens = Math.round(alt / 20) * 20;      // (they roll over with the last two digits)
      g.save(); g.beginPath(); g.rect(tx + 14, y0 - 16.5, 47.5, 33); g.clip(); T(g, String(hun), tx + 61, y0 + 1 + over * 29, 27, WH, "right"); if (over) T(g, String(hun + 1), tx + 61, y0 + 1 - (1 - over) * 29, 27, WH, "right"); g.restore();
      g.save(); g.beginPath(); g.rect(tx + 61.5, y0 - 28.5, 30, 57); g.clip(); for (i = -2; i <= 2; i++) T(g, ("0" + ((tens + i * 20) % 100 + 100) % 100).slice(-2), tx + 61.5, y0 + 1 - (tens + i * 20 - alt) * 1.25, 25.5); g.restore();
      poly(g, [[vx, 138.5], [vx + 33, 138.5], [vx + 37.5, 143], [vx + 37.5, y0 - 20], [vx + 2, y0], [vx + 37.5, y0 + 20], [vx + 37.5, 386], [vx + 33, 390.5], [vx, 390.5]], dim);
      line(g, vx + 3, y0 - 120, vx + 3, y0 + 120, WH, 1.6);
      [-1, 1].forEach(function (d) {
        for (i = 1; i <= 10; i++) line(g, vx + 3, y0 + d * i * 8.7, vx + (i % 5 ? 5.5 : 8.5), y0 + d * i * 8.7, WH, 1.6);
        [101.5, 116].forEach(function (v) { line(g, vx + 3, y0 + d * v, vx + (v > 110 ? 8.5 : 5.5), y0 + d * v, WH, 1.6); });
        [[".5", 43.5], ["1", 87], ["2", 116]].forEach(function (v) { T(g, v[0], vx + 17, y0 + d * v[1], 17, WH, "center"); });
      });
      poly(g, [[vx + 5, y0], [vx + 21, y0 - 10.5], [vx + 66, y0 - 10.5], [vx + 66, y0 + 10.5], [vx + 21, y0 + 10.5]], BK, "#8b949b", 1);
    } else redX(g, tx, 127, tw, 246);
    hits.push(["ref-alt", tx, y0 - 34, tw + 4, 68]);
    box(g, tx, 98.5, tw, 28.5, 4, "rgba(4,62,196,.8)", "#a9c8f6", 2); num(g, String(A.altSel), "FT", tx + 92, 112.5, 20, CY); hits.push(["g3x-alt", tx, 92, tw, 38]);
    g.strokeStyle = CY; g.lineWidth = 3; g.beginPath(); g.moveTo(tx + 13, 105); g.lineTo(tx + 6, 105); g.lineTo(tx + 6, 110); g.lineTo(tx + 10, 113); g.lineTo(tx + 6, 116); g.lineTo(tx + 6, 121); g.lineTo(tx + 13, 121); g.stroke();       // (the altitude bug)
    box(g, tx, 373, tw, 27, 3, BK); T(g, "DA", tx + 3, 387, 17); if (air) num(g, "-300", "FT", tx + 94, 386.5, 19, WH); else T(g, "---", tx + 92, 387, 17, WH, "right");
    box(g, tx, 401.5, tw, 29, 4, "#07110e", WH, 2.8); num(g, (A.baro / 100).toFixed(2), "IN", tx + 84, 416, 20, CY); hits.push(["g3x-baro", tx - 6, 396, tw + 12, 42]);
    if (!A.baroSet && !split) { box(g, W - 146, 206, 136, 31, 5, "#07090e", WH, 3); T(g, "SET BARO", W - 137, 222, 19.5); hits.push(["g3x-baro", W - 152, 198, 148, 47]); }

    // the vertical and lateral pointers beside the tapes: only with a signal to show
    if (test) {
      s = tx - 10;
      box(g, s - 8.5, 145, 17, 216.5, 4, dim); box(g, s - 8.5, 145, 17, 20, 4, "rgba(10,14,34,.6)"); T(g, "G", s, 155.5, 15.5, MG, "center");
      [-79.4, 39.7, 79.4].forEach(function (d) { ring(g, s, y0 + d, 4.8, WH, 2.4); }); line(g, s - 8.5, y0, s + 9, y0, WH, 2);
      poly(g, [[s, y0 - 47.5], [s + 7, y0 - 39.7], [s, y0 - 32], [s - 7, y0 - 39.7]], MG);      // half up
      box(g, cx - 98, 398, 196, 21, 7, "rgba(9,13,16,.72)", "rgba(220,226,214,.35)", 1); line(g, cx, 399.5, cx, 417.5, WH, 2.4); [-79.4, 39.7, 79.4].forEach(function (d) { ring(g, cx + d, 408.5, 4.8, WH, 2.6); });
      poly(g, [[cx - 39.7, 400], [cx - 31.5, 416], [cx - 48, 416]], MG);                                  // half left, pointing up: TO
      hits.push(["ref-vdi", s - 9, 145, 18, 217]); hits.push(["ref-cdi", cx - 98, 398, 196, 21]);
    }

    // the HSI
    var hx = cx, hz = 600, HR = 131.5, h = A.pos.hdg - 1, crs = test ? 150 : A.crs, u = Math.PI / 180;
    function spoke(a, r0, r1, col, w) { line(g, r0 * Math.cos(a), r0 * Math.sin(a), r1 * Math.cos(a), r1 * Math.sin(a), col, w); }
    g.save(); g.translate(hx, hz);
    dot(g, 0, 0, HR, dim = att ? "rgba(7,11,40,.5)" : "#141a26");
    g.beginPath(); g.arc(0, 0, 154, -115 * u, -65 * u); g.arc(0, 0, HR + 0.5, -65 * u, -115 * u, true); g.closePath(); g.fillStyle = att ? "rgba(7,11,30,.5)" : "#141a26"; g.fill();       // the turn scale: nine degrees a mark
    [-18, -9, 9, 18].forEach(function (d) { spoke((d - 90) * u, 134, 147, WH, 2.6); });
    for (i = 1; i < 8; i++) spoke((i * 45 - 90) * u, 139, 156, WH, 3.6);
    if (hd) {
      for (i = 0; i < 72; i++) spoke((i * 5 - h - 90) * u, HR - 1, HR - (i % 6 ? i % 2 ? 7 : 14 : 22), WH, i % 6 ? 2.6 : 3);
      ["N", "3", "6", "E", "12", "15", "S", "21", "24", "W", "30", "33"].forEach(function (c, n) { var a = (n * 30 - h - 90) * u; T(g, c, 95.5 * Math.cos(a), 95.5 * Math.sin(a) + 1, 27, WH, "center"); });
      ring(g, 0, 0, 75.5, WH, 2.6);
      g.save(); g.rotate((A.bug - h) * u); poly(g, [[-12, -HR - 3], [-12, -HR + 9], [-5, -HR + 9], [0, -HR + 2], [5, -HR + 9], [12, -HR + 9], [12, -HR - 3]], CY); g.restore();
      if (test) {
        g.save(); g.rotate((135 - h) * u); line(g, 0, 98, 0, 76, CY, 2.6); line(g, 0, -76, 0, -98, CY, 2.6); line(g, 0, -98, -7, -90, CY, 2.6); line(g, 0, -98, 7, -90, CY, 2.6); g.restore();   // bearing 1: to GARMN
        g.save(); g.rotate((crs - h) * u);
        line(g, 0, HR - 5, 0, 75.5, MG, 5.5); line(g, 0, -75.5, 0, -HR + 32, MG, 5.5); poly(g, [[0, -HR + 5], [-14, -HR + 33], [14, -HR + 33]], MG);
        [-59, -29.5, 29.5, 59].forEach(function (d) { ring(g, d, 0, 4.4, WH, 2.4); });
        line(g, -29, -69.5, -29, 69.5, MG, 5.5); poly(g, [[0, -41], [-12, -19], [0, -23], [12, -19]], MG); g.restore();
        T(g, "GPS1", -39, -37.5, 18, MG, "center"); T(g, "LPV", 38, -37.5, 18, MG, "center"); T(g, "MSG", -41, 23, 17.5, YE, "center");
        hits.push(["ref-hsi", hx - HR, hz - HR, HR * 2, HR * 2]);
      } else T(g, "GPS1", -39, -37.5, 18, MG, "center");
      poly(g, [[0, -21], [4, -16], [4, -5], [19, 3], [19, 7], [4, 5], [3.5, 13], [8, 17], [8, 20], [-8, 20], [-8, 17], [-3.5, 13], [-4, 5], [-19, 7], [-19, 3], [-4, -5], [-4, -16]], WH);
    } else redX(g, -80, -80, 160, 160);
    g.restore();
    hits.push(["ref-hdg", cx - 33, 423, 66, 46]);
    poly(g, [[cx - 10, 452], [cx + 10, 452], [cx + 1.8, 461], [cx + 1.8, 470], [cx - 1.8, 470], [cx - 1.8, 461]], WH);
    box(g, cx - 28.5, 427, 57, 27.5, 5, BK, "rgba(255,255,255,.28)", 1); T(g, hd ? hdg3(h) + "\u00b0" : "---\u00b0", cx + 2, 441, 26, WH, "center");
    box(g, cx - 155.5, 436, 87.5, 28.5, 7, "#0a1210", WH, 2.8); T(g, "HDG", cx - 149.5, 451, 17.5, WH, "left", 0, 30); T(g, hdg3(A.bug) + "\u00b0", cx - 71.5, 451, 21.5, CY, "right", 0, 43); hits.push(["g3x-hdg", cx - 159, 430, 95, 41]);
    box(g, cx + 70, 436, 86, 28.5, 7, "#0a1210", "rgba(255,255,255,.28)", 1); T(g, "CRS", cx + 75, 451, 17.5, WH, "left", 0, 30); T(g, hdg3(crs) + "\u00b0", cx + 152.5, 451, 21.5, MG, "right", 0, 43); if (test) hits.push(["ref-crs", cx + 70, 436, 86, 28.5]);

    hits.push(["ref-att", ax, 98.5, tx + tw - ax, 372]);
    if (!split) {
      var bx = cx - 245, ty = 626.5 + A.trim * 39.5;
      box(g, bx, 471, 89, 47.5, 5, BK); T(g, "NO WIND", bx + 44.5, 487.5, 14.5, WH, "center"); T(g, "DATA", bx + 44.5, 502.5, 14.5, WH, "center");
      box(g, bx, 551.5, 37, 137, 5, BK); T(g, "TRIM", bx + 18.5, 561.5, 12.5, WH, "center"); T(g, "DN", bx + 18.5, 577, 14.5, WH, "center"); T(g, "UP", bx + 18.5, 677.5, 14.5, WH, "center");
      line(g, bx + 13, 587, bx + 13, 666, WH, 2.4); [587, 600, 626.5, 653, 666].forEach(function (yy, n) { line(g, bx + 12, yy, bx + 24.5, yy, n % 4 ? WH : RD, 2.8); });
      poly(g, [[bx + 16, ty], [bx + 33, ty - 9], [bx + 33, ty + 9]], WH, BK, 1.5);
      hits.push(["g3x-trim", bx - 4, 547, 45, 146]);
      if (test) { poly(g, [[bx, 721], [bx + 143, 721], [bx + 176, 742], [bx, 742]], BK); T(g, "GPS1", bx + 3, 732, 17.5); T(g, "GARMN", bx + 57, 732, 17.5, CY, "left", 0, 58); line(g, bx + 127, 732, bx + 150, 732, CY, 3); line(g, bx + 127, 732, bx + 135, 725, CY, 3); line(g, bx + 127, 732, bx + 135, 739, CY, 3); }
      // flight plan and traffic
      box(g, 168, 470, 300, 272, 4, att ? "rgba(7,11,40,.47)" : "#141a26", WH, 3.4);
      g.fillStyle = "#12180f"; g.fillRect(170, 472, 296, 25); T(g, "Active Flight Plan", 181, 486, 19); T(g, "DTK / DIST", 459, 486, 18, WH, "right"); line(g, 168, 498.5, 468, 498.5, WH, 2.6);
      if (test) {
        poly(g, [[180, 527.5], [189, 527.5], [189, 522], [200, 530.5], [189, 539], [189, 533.5], [180, 533.5]], MG); poly(g, [[216, 522], [224, 536], [208, 536]], "#8fe8e0"); T(g, "GARMN", 234, 531, 27, MG);
        num(g, "150\u00b0", "M", 456, 517, 21, MG); num(g, "10.0", "NM", 456, 541, 21, MG); hits.push(["ref-dtk", 168, 499, 300, 56]);
      } else T(g, "No active waypoint", 181, 523, 17, "#cdd5c4", "left", "normal");
      var qx = W - 160.5, qy = 621.5, on = A.up.gnx > 14;
      box(g, W - 309.5, 469.5, 298, 268, 5, "#080c13", WH, 3.4);
      T(g, "GNX ADS-B", W - 301, 485.5, 18.5); T(g, on ? "Operating" : "No data", W - 301, 503.5, 18.5, on ? WH : YE); T(g, "Normal", W - 22, 485.5, 18.5, WH, "right"); if (on) T(g, "30 sec", W - 22, 503.5, 18.5, GN, "right");
      [49, 98].forEach(function (rad, n) {
        ring(g, qx, qy, rad, WH, 2.2); for (i = 0; i < 12; i += n ? 1 : 3) dot(g, qx + rad * Math.cos(i * Math.PI / 6), qy + rad * Math.sin(i * Math.PI / 6), 4.8, WH);
        var lx = qx + (n ? 53 : 19), ly = qy - (n ? 80 : 44); box(g, lx, ly, 29, 19, 1, "#080c13", WH, 1.8); num(g, String(n + 1), "NM", lx + 27, ly + 10, 15.5, WH);
      });
      poly(g, [[qx, qy - 90], [qx - 6, qy - 101], [qx + 6, qy - 101]], "#080c13", WH, 2); T(g, "TRK" + (hd ? hdg3(h) : "---"), qx, qy - 78, 13, WH, "center");
      box(g, qx - 26, qy - 10, 52, 9, 3, WH); box(g, qx - 3.5, qy - 29, 7, 58, 3.5, WH); box(g, qx - 9, qy + 19, 18, 6, 2, WH);          // your airplane
      if (on) { poly(g, [[qx - 38, qy + 60], [qx - 30, qy + 74], [qx - 46, qy + 74]], "#080c13", WH, 2.4); T(g, "+12", qx - 38, qy + 50, 14, WH, "center"); }
      [643, 703].forEach(function (yy, n) { box(g, W - 75, yy - 26.5, 59, n ? 55 : 53, 5, "rgba(38,45,53,.85)", "#525c66", 1.5); dot(g, W - 45.5, yy, 21, "#dde3e6"); line(g, W - 55.5, yy, W - 35.5, yy, "#8d969d", 4); if (n) line(g, W - 45.5, yy - 10, W - 45.5, yy + 10, "#8d969d", 4); });
    }
    g.restore();
  }

  // The right half in split view: the engine page, or the airport map with your airplane on it.
  function mfd(g, A, x, W, hits) {
    var w = W - x, page = A.mfd || "eng";
    g.fillStyle = "#07090b"; g.fillRect(x, 66, w, 680); line(g, x, 66, x, 746, "#cfd5da", 3);
    [["eng", "Engine"], ["map", "Map"]].forEach(function (p, i) {
      var bx = x + 10 + i * (w - 14) / 2, bw = (w - 14) / 2 - 6;
      btn(g, bx, 73, bw, 38, p[1], 20, page === p[0] ? CY : WH); hits.push(["mfd-" + p[0], bx, 67, bw, 50]);
    });
    if (page === "eng") {
      if (!A.brk.EIS) return redX(g, x + 10, 120, w - 20, 610);
      dial(g, x + w * 0.24, 216, 84, "MAN IN", A.eng.map, 1, 0, 35, MAPC);
      dial(g, x + w * 0.72, 216, 84, "RPM", Math.round(A.eng.rpm / 10) * 10, 0, 0, 6200, RPMC);
      BARS.forEach(function (b, i) { bar(g, A, b, x + 22 + (i % 2) * (w / 2 - 4), 344 + Math.floor(i / 2) * 76, w / 2 - 40, true); });
      box(g, x + 14, 636, w - 28, 98, 6, "#0c1116", "#5d6871");
      T(g, "ELECTRICAL", x + 28, 656, 17, CY);
      T(g, "VOLTS", x + 28, 694, 22); T(g, A.volts.toFixed(1), x + w * 0.44, 694, 30, A.volts < 11.4 || A.volts > 14.4 ? YE : GN, "right");
      T(g, "AMPS", x + w * 0.54, 694, 22); T(g, (A.amps > 0 ? "+" : "") + A.amps.toFixed(1), x + w - 28, 694, 30, A.amps < 0 ? YE : GN, "right");
      T(g, "11.4 to 14.4 V is the green range", x + 28, 722, 14, "#9fabb5", "left", "normal");
      hits.push(["ref-volts", x + 14, 636, w - 28, 98]);
      return;
    }
    g.save(); g.beginPath(); g.rect(x + 3, 117, w - 3, 629); g.clip(); g.fillStyle = "#14220f"; g.fillRect(x, 117, w, 640);
    var mx = x + w / 2, my = 470, h = A.pos.hdg * Math.PI / 180, k = 0.27;
    g.save(); g.translate(mx, my); g.rotate(-h); g.scale(k, k); g.translate(-A.pos.y, A.pos.x);   // track up
    function fill(p, col) { poly(g, p.map(function (q) { return [q[1], -q[0]]; }), col); }
    TAXI.forEach(function (t) { fill(t, "#7b8289"); }); fill(rect(-120, 1050, -1500, -790), "#3f474e"); TAXI.slice(3, 4).forEach(function (t) { fill(t, "#7b8289"); }); fill(RWY, "#cfd3d6");
    line(g, 0, -3400, 0, 3400, "#333", 5);
    g.restore();
    function lab(s, px, py, col) {
      var dx = (py - A.pos.y) * k, dy = -(px - A.pos.x) * k, X = mx + dx * Math.cos(h) + dy * Math.sin(h), Y = my - dx * Math.sin(h) + dy * Math.cos(h);
      if (X < x + 14 || X > W - 14 || Y < 124 || Y > 736) return;
      box(g, X - 15, Y - 11, 30, 22, 4, col || "#e9c91c", "#111", 1); T(g, s, X, Y + 1, 15, col ? WH : "#111", "center");
    }
    CONN.forEach(function (c, i) { lab("B" + (7 - i), c, -290); lab("36", -3400, 0, "#b3202a"); });
    [-2600, -1900, -700, 500, 1700, 2500].forEach(function (n) { lab("B", n, -484); }); [900, 0].forEach(function (n) { lab("A", n, -750); }); lab("18", 3400, 0, "#b3202a"); lab("36", -3400, 0, "#b3202a"); lab("B3", 1102, -620);
    poly(g, [[mx, my - 20], [mx + 4, my - 6], [mx + 20, my + 4], [mx + 20, my + 9], [mx + 4, my + 5], [mx + 3, my + 14], [mx + 9, my + 20], [mx - 9, my + 20], [mx - 3, my + 14], [mx - 4, my + 5], [mx - 20, my + 9], [mx - 20, my + 4], [mx - 4, my - 6]], WH, "#111", 1.5);
    T(g, "SafeTaxi  \u00b7  track up", x + 14, 134, 15, "#cfe0c4");
    g.restore();
  }

  // The keypad window: a COM standby frequency, or the transponder code.
  function pad(g, A, W, hits) {
    var com = A.g3xWin !== "xpdr", x = W / 2 - 330, y = 92, w = 660, h = 620, c = A.g3xWin === "com2" ? A.com2 : A.com1;
    g.fillStyle = "rgba(0,0,0,.45)"; g.fillRect(0, 66, W, 680);
    box(g, x, y, w, h, 10, "#0d1217", "#c8ced3", 3);
    T(g, com ? (A.g3xWin === "com2" ? "COM 2 Standby" : "COM 1 Standby") : "Transponder", x + 24, y + 34, 26);
    btn(g, x + w - 122, y + 10, 104, 48, "Back", 22); hits.push(["pad-back", x + w - 126, y + 4, 114, 60]);
    box(g, x + 24, y + 72, 330, 64, 6, "#05070a", CY, 2);
    var p = A.pad, show = com ? (p ? (p + "______").slice(0, 6).replace(/^(...)(...)$/, "$1.$2") : mhz(c.sby)) : (p ? (p + "____").slice(0, 4) : A.xpdr.code);
    T(g, show, x + 189, y + 106, 44, CY, "center");
    ["1", "2", "3", "4", "5", "6", "7", "8", "9", "\u232b", "0", "Enter"].forEach(function (s, i) {
      if (!com && (s === "8" || s === "9")) return;
      var bx = x + 24 + (i % 3) * 112, by = y + 156 + Math.floor(i / 3) * 112;
      btn(g, bx, by, 104, 102, s, s.length > 1 ? 27 : 38, s === "Enter" ? CY : WH); hits.push(["pad-" + (s === "\u232b" ? "del" : s === "Enter" ? "ent" : s), bx, by, 104, 102]);
    });
    if (com) {
      T(g, "KTKI  McKinney", x + 384, y + 88, 20, CY);
      [["119.925", "ATIS"], ["121.875", "Ground"], ["118.825", "Tower"], ["122.950", "UNICOM"], ["124.300", "Lone Star App"]].forEach(function (f, i) {
        var by = y + 108 + i * 78; btn(g, x + 378, by, 258, 70, "", 20); T(g, f[1], x + 392, by + 22, 18, "#c9d2da", "left", "normal"); T(g, f[0], x + 392, by + 48, 24, WH);
        hits.push(["padf-" + f[0], x + 378, by, 258, 70]);
      });
      btn(g, x + 378, y + 508, 258, 88, "\u21c4  Enter + Swap", 23, GN); hits.push(["pad-swap", x + 378, y + 508, 258, 88]);
    } else {
      [["VFR 1200", "xp-vfr"], ["IDENT", "xp-ident"], ["Auto (GND/ALT)", "xp-AUTO"], ["Standby", "xp-STBY"]].forEach(function (b, i) {
        btn(g, x + 378, y + 90 + i * 104, 258, 92, b[0], 25, b[1] === "xp-" + A.xpdr.mode ? GN : WH); hits.push([b[1], x + 378, y + 90 + i * 104, 258, 92]);
      });
    }
  }

  /* ---------------- G5 (640 x 452: its places are measured from the user's photo of the lit panel, laid out flat) ---------------- */

  function g5(g, A, hits) {
    var up = A.up.g5, cx = 320, y0 = 232, i, y, W = 640, H = 452, BK = "#0b0e13";
    g.save(); g.beginPath(); g.rect(0, 0, W, H); g.clip(); g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
    if (up < 1) { g.restore(); return; }
    if (hits && up >= 6.5) hits.push(["ref-g5-alt", 484, y0 - 31, 144, 62], ["ref-g5-hdg", cx - 36, 0, 78, 39], ["ref-g5-baro", 466, 412, 172, 40]);
    if (up < 6.5) { g.globalAlpha = clamp((up - 1) / 1.2, 0, 1); T(g, "GARMIN", cx, 190, 66, WH, "center"); T(g, "G5  Electronic Flight Instrument", cx, 258, 24, "#c9d2da", "center", "normal"); g.restore(); return; }
    var att = up > 17, PX = 7.3, hy = y0 + 2.7 * PX, alt = altOf(A, A.baro5), h = A.pos.hdg - 1, test = testing(A), s = hy / H;
    var dim = g.createLinearGradient(0, 0, 0, H); [[0, 0], [s, 0], [s, 1], [1, 1]].forEach(function (c) { dim.addColorStop(c[0], !att ? "rgba(44,60,112,.62)" : c[1] ? "rgba(96,48,0,.3)" : "rgba(0,40,170,.42)"); });
    if (att) {
      var q = g.createLinearGradient(0, 0, 0, hy); q.addColorStop(0, "#0c7ad6"); q.addColorStop(0.5, "#2b9fdc"); q.addColorStop(1, "#84cbe4"); g.fillStyle = q; g.fillRect(0, 0, W, hy);
      q = g.createLinearGradient(0, hy, 0, H); q.addColorStop(0, "#cd9838"); q.addColorStop(1, "#d79f2c"); g.fillStyle = q; g.fillRect(0, hy, W, H - hy);
    }
    // the tapes' see-through backs
    g.fillStyle = dim; g.fillRect(0, 34, 140, 362); g.fillRect(470, 0, 170, 361); g.fillRect(140, 0, 330, 56);
    if (att) {
      line(g, 0, hy, W, hy, WH, 4.5);
      for (i = -4; i <= 7; i++) if (i) {                          // the pitch ladder
        y = hy - i * 2.5 * PX; var hw = i % 4 ? i % 2 ? 18 : 34 : 49; g.globalAlpha = y < 118 ? 0.45 : 1; line(g, cx - hw, y, cx + hw, y, WH, 4); g.globalAlpha = 1;
        if (i % 4 === 0) { T(g, "10", cx - 78, y + 1, 26, WH, "center"); T(g, "10", cx + 78, y + 1, 26, WH, "center"); }
      }
      g.strokeStyle = WH; g.lineWidth = 4.5; g.beginPath(); g.arc(cx, y0, 157, Math.PI * 1.167, Math.PI * 1.833); g.stroke();
      [-60, -45, -30, -20, -10, 10, 20, 30, 45, 60].forEach(function (d) { var a = (d - 90) * Math.PI / 180, L = d % 30 ? 10 : 20; line(g, cx + 157 * Math.cos(a), y0 + 157 * Math.sin(a), cx + (157 + L) * Math.cos(a), y0 + (157 + L) * Math.sin(a), WH, 4.5); });
      poly(g, [[cx, y0 - 157], [cx - 14, y0 - 180], [cx + 14, y0 - 180]], WH); poly(g, [[cx, y0 - 154], [cx - 14, y0 - 134], [cx + 14, y0 - 134]], WH);
      [-1, 1].forEach(function (d) {
        poly(g, [[cx, y0], [cx + d * 99, y0 + 49], [cx + d * 46, y0 + 47]], "#f4e33a", "#4a4306", 2.5); line(g, cx + d * 4, y0 + 3, cx + d * 74, y0 + 47, "#7c7010", 2.5);
        box(g, cx + (d < 0 ? -160 : 110), y0 - 6, 50, 11, 3, "#f4e33a", "#4a4306", 2);
      });
    } else { T(g, "ALIGNING", cx, 205, 40, YE, "center"); T(g, "KEEP WINGS LEVEL", cx, 252, 23, WH, "center"); }
    // speed
    g.save(); g.beginPath(); g.rect(0, 35, 141, 360); g.clip();
    [[20, 42, "#dc2c36"], [42, 70, "#fff"]].forEach(function (s) { g.fillStyle = s[2]; g.fillRect(121.5, y0 - (s[1] - 20) * 8.05, 14.5, (s[1] - s[0]) * 8.05); });
    for (i = 25; i <= 45; i += 5) { y = y0 - (i - 20) * 8.05; line(g, 117, y, 138, y, WH, 3.4); if (i % 10 === 0) T(g, String(i), 97, y + 1, 38, WH, "right"); }
    g.restore();
    poly(g, [[15, y0 - 26], [82, y0 - 26], [82, y0 - 57], [109, y0 - 57], [109, y0 - 11], [122, y0], [109, y0 + 11], [109, y0 + 55], [81, y0 + 55], [81, y0 + 25], [15, y0 + 25]], BK, "rgba(255,255,255,.7)", 2);
    g.fillStyle = WH; g.fillRect(59, y0 - 3, 18, 6.5); g.fillRect(86, y0 - 3, 18, 6.5);
    [["92", "A", 312], ["76", "Y", 344.5], ["58", "X", 376.5]].forEach(function (v) { T(g, v[0], 127, v[2], 28.5, "#8deee4", "right"); poly(g, [[136, v[2]], [146, v[2] - 10.5], [162, v[2] - 10.5], [162, v[2] + 10.5], [146, v[2] + 10.5]], BK); T(g, v[1], 153.5, v[2] + 0.5, 16.5, "#e2f3ec", "center"); });
    box(g, 6, 3, 131, 31.5, 2, BK, WH, 2.6); T(g, "TAS", 13, 20, 22); num(g, "_ _ _", "KT", 134, 18, 22, WH);
    box(g, 1.5, 398, 126, 26.5, 2, BK, WH, 2.6); T(g, "GS", 6, 412, 22); num(g, String(Math.round(A.gs)), "KT", 100, 411, 27, MG);
    box(g, 1.5, 429, 126, 25, 2, BK, WH, 2.6); T(g, "OAT", 6, 442, 21); T(g, A.oat + "\u00b0F", 123, 442, 21, WH, "right");
    // altitude, vertical speed
    g.save(); g.beginPath(); g.rect(470, 0, 170, 361); g.clip();
    for (i = Math.floor((alt - 120) / 20) * 20; i < alt + 220; i += 20) { y = y0 - (i - alt) * 1.18; line(g, 473, y, i % 100 ? 486 : 497, y, WH, 3.4); if (i % 100 === 0) T(g, String(i), 510, y + 1, 36.5); }
    g.restore();
    [["15", -210], ["10", -142], ["5", -72], ["5", 72]].forEach(function (v) { T(g, v[0], 630, y0 + v[1], 21, WH, "right"); line(g, 633, y0 + v[1], 640, y0 + v[1], WH, 3); });
    poly(g, [[485, y0 - 2], [497, y0 - 14], [497, y0 - 27], [577, y0 - 27], [577, y0 - 48], [625, y0 - 48], [625, y0 + 44], [577, y0 + 44], [577, y0 + 23], [497, y0 + 23], [497, y0 + 10]], BK, "rgba(255,255,255,.7)", 2);
    var hun = Math.floor(alt / 100), over = clamp((alt - hun * 100 - 80) / 20, 0, 1), tens = Math.round(alt / 20) * 20;      // (they roll over with the last two digits)
    g.save(); g.beginPath(); g.rect(499, y0 - 25, 77, 46); g.clip(); T(g, String(hun), 575, y0 + 1 + over * 42, 39, WH, "right"); if (over) T(g, String(hun + 1), 575, y0 + 1 - (1 - over) * 42, 39, WH, "right"); g.restore();
    g.save(); g.beginPath(); g.rect(578, y0 - 46, 46, 88); g.clip(); for (i = -2; i <= 2; i++) T(g, ("0" + ((tens + i * 20) % 100 + 100) % 100).slice(-2), 578, y0 + 1 - (tens + i * 20 - alt) * 1.75, 37); g.restore();
    box(g, 468, 363, 164, 47, 2, BK, WH, 2.8); T(g, "DENSITY ALT", 550, 374, 19, WH, "center", 0, 154); num(g, "-300", "FT", 588, 396, 25, WH);
    box(g, 468, 415, 164, 35, 2, "#08302b", WH, 2.8); num(g, (A.baro5 / 100).toFixed(2), "IN", 606, 433, 31, "#8deee4");
    // heading strip, slip ball, rate of turn
    if (att) {
      g.save(); g.beginPath(); g.rect(141, 0, 328, 56); g.clip();
      for (i = Math.floor(h - 18); i <= h + 18; i++) { var hx = cx + (i - h) * 9.9; line(g, hx, i % 5 ? 47.5 : 42.5, hx, 52.5, WH, i % 5 ? 3 : 3.6); if (i % 10 === 0) T(g, hdg3(i), hx, 22, 22.5, WH, "center"); }
      g.restore();
      dot(g, cx, 408.5, 18.8, WH); line(g, cx - 25, 388, cx - 25, 429, WH, 5); line(g, cx + 25, 388, cx + 25, 429, WH, 5);
      line(g, 134, 435.5, 466, 435.5, "rgba(255,248,214,.75)", 2.4); [-83, 0, 83].forEach(function (d) { line(g, cx + d, 436, cx + d, 452, "rgba(255,248,214,.85)", d ? 4 : 3); });
    }
    box(g, cx - 32, 4, 70, 32.5, 3, BK, WH, 2.6); T(g, att ? hdg3(h) : "---", cx + 3, 21, 31.5, WH, "center");
    if (test && att) {
      box(g, cx - 113, 351.5, 226, 25, 2, "rgba(120,66,20,.75)", WH, 2.4); [-88, 44, 88].forEach(function (dd) { ring(g, cx + dd, 364, 6.5, WH, 3.6); }); line(g, cx, 352, cx, 376, WH, 4); poly(g, [[cx - 44, 354], [cx - 34, 374], [cx - 54, 374]], MG);
      box(g, 441, 108, 27, 219, 2, dim, WH, 2.4); box(g, 441, 108, 27, 25, 2, "#160f26"); T(g, "G", 454.5, 121, 20, MG, "center"); [-76, 38, 76].forEach(function (dd) { ring(g, 454.5, y0 + dd, 6.2, WH, 3.4); }); line(g, 441, y0 - 2, 469, y0 - 2, "#f4e33a", 4); poly(g, [[454.5, y0 - 50], [464.5, y0 - 38.5], [454.5, y0 - 27], [444.5, y0 - 38.5]], MG);
    }
    g.restore();
  }

  /* ---------------- the radios' dot-matrix displays (480 x 88) ---------------- */

  var F57 = { " ": "0000000000", "*": "14083E0814", "-": "0808080808", ".": "0060600000", "/": "2010080402", ":": "0036360000",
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
  // o: where things stand, measured from the photo: [ACT, the frequency in use, its name, STB, the standby frequency, its name]
  function freqs(g, o, act, sby, ls, na, ns) {
    dots(g, "ACT", o[0], 38, 1.76, 1.78, LC); dots(g, mhz(act), o[1], 8, 4.5, 6.4, LC, true); dots(g, na, o[2], 61.5, 2.36, 2.5, LC);
    dots(g, ls, o[3], 38, 1.72, 1.78, LC); dots(g, mhz(sby), o[4], 8, 4.5, 6.4, LC, true); dots(g, ns, o[5], 61.5, ns.length > 9 ? 2.4 : 2.36, 2.5, LC);
  }
  function gnc(g, A, hits) {
    var up = A.up.gnc, o = [8, 35.5, 58, 270, 296.5, 319]; if (hits) hits.push(["ref-com2", 2, 2, 266, 84]); g.save(); g.beginPath(); g.rect(0, 0, 480, 88); g.clip(); g.fillStyle = "#07060d"; g.fillRect(0, 0, 480, 88);
    if (up > 0.6) { lcd(g, "#4c5486", "#565f97", "#5d66a2"); if (up < 3) { dots(g, "GARMIN", 145, 12, 5, 5.4, LC, true); dots(g, "GNC 255A  VER 2.14", 128, 62, 2.1, 2.3, LC); }
      else {
        var nav = A.gncMode === "NAV", x = nav ? "" : A.tx > 0 && A.mic === 2 ? "TX" : A.rx === 2 ? "RX" : ""; dots(g, nav ? "NAV" : "COM", 224, 12, 2.5, 2.4, LC); if (x) dots(g, x, 9, 11, 2.3, 2.4, LC);
        if (nav) freqs(g, o, A.nav2.act, A.nav2.sby, "STB", (NAV[mhz(A.nav2.act)] || ["", ""]).join(" "), (NAV[mhz(A.nav2.sby)] || ["", ""]).join(" "));
        else freqs(g, o, A.com2.act, A.com2.sby, A.com2.mon ? "MN" : "STB", short(A.com2.act), short(A.com2.sby));
      } }
    g.restore();
  }
  function gtr(g, A, hits) {
    var up = A.up.gtr, x; if (hits) hits.push(["ref-com1", 46, 2, 220, 84], ["ref-com1s", 266, 2, 212, 84]); g.save(); g.beginPath(); g.rect(0, 0, 480, 88); g.clip(); g.fillStyle = "#07060d"; g.fillRect(0, 0, 480, 88);
    if (up > 0.6) { lcd(g, "#504f82", "#66588f", "#75649a"); if (up < 2.6) { dots(g, "GARMIN", 145, 12, 5, 5.4, LC, true); dots(g, "GTR 200", 192, 62, 2.1, 2.3, LC); }
      else {
        x = A.tx > 0 && A.mic === 1 ? "TX" : A.rx === 1 ? "RX" : ""; dots(g, "USR", 6, 11, 2.06, 2.4, LC); dots(g, "EMR", 8, 62, 2.2, 2.7, LC); if (x) dots(g, x, 52, 11, 2.4, 2.4, LC);
        freqs(g, [52, 77.5, 107, 270, 296.5, 311], A.com1.act, A.com1.sby, A.com1.mon ? "MN" : "STB", short(A.com1.act), short(A.com1.sby) || "COM STANDBY");
      } }
    g.restore();
  }

  /* ---------------- GNX 375 (720 x 245) ---------------- */

  function field(g, x, y, w, h, a, b) { box(g, x, y, w, h, 5, "#0b1f1d", "#5fae9f", 1.6); T(g, a, x + w / 2, y + 14, 15.5, WH, "center"); T(g, b, x + w / 2, y + h * 0.67, 20, "#35f0c8", "center"); }
  function gnx(g, A, hits) {
    hits = hits || [];
    var p = gnxPage(A), i, H = 245; g.save(); g.beginPath(); g.rect(0, 0, 720, H); g.clip(); g.fillStyle = "#020405"; g.fillRect(0, 0, 720, H);
    if (p === "off" || p === "black") { g.restore(); return; }
    if (p === "splash") {
      g.globalAlpha = clamp((A.up.gnx - 2) / 1.3, 0, 1); T(g, "GARMIN", 360, 96, 62, WH, "center"); T(g, "GNX\u2122 375", 360, 150, 25, "#c9d2da", "center", "normal");
      box(g, 230, 192, 260, 10, 5, "#11161b", "#5d6871"); box(g, 232, 194, 256 * clamp((A.up.gnx - 3) / 5.6, 0.02, 1), 6, 3, "#1f8fe0"); g.restore(); return;
    }
    if (p === "start" || p === "test") {
      box(g, 8, 5, 568, 201, 6, "#04080a", "#9ab8ae", 2);
      field(g, 588, 5, 124, 62, "Fuel on Board", "0.7 GAL"); field(g, 588, 74, 124, 62, "Fuel Flow", "3.5 GAL/HR");
      box(g, 588, 146, 124, 62, 6, "#0a1512", "#5fae9f", 2.2); T(g, "Continue", 650, 177.5, 21, WH, "center"); hits.push(["gnx-continue", 584, 141, 132, 71]);
      if (p === "test") {
        [["LCDI", "Half Left", "TO/FROM", "To"], ["LFLG", "Out of View", "OBS", "150\u00b0"], ["VCDI", "Half Up", "DTK", "150\u00b0"], ["VFLG", "Out of View", "", ""]].forEach(function (r, n) {
          var y = 22 + n * 28.5; T(g, r[0], 20, y, 21.5, WH, "left", "600"); T(g, r[1], 156, y, 21.5, WH, "left", "600"); T(g, r[2], 342, y, 20.5, WH, "left", "600"); T(g, r[3], 460, y, 21.5, WH, "left", "600");
        });
        line(g, 10, 126, 574, 126, "#55706a", 1.5);
        ["All map and terrain data provided is only to be used as a", "general reference to your surroundings and as an aid to", "situational awareness."].forEach(function (s, n) { T(g, s, 20, 144 + n * 24, 18.5, WH, "left", "600", 550); });
      } else {
        T(g, "GNX 375", 20, 24, 24); T(g, "Main SW 3.20   GPS SW 8.1", 564, 24, 16.5, "#c9d2da", "right", "normal"); line(g, 10, 42, 574, 42, "#55706a", 1.5);
        [["Navigation", "24-DEC-26 to 20-JAN-27"], ["Obstacles", "24-DEC-26 to 17-FEB-27"], ["SafeTaxi", "24-DEC-26 to 17-FEB-27"], ["Terrain", "Worldwide"], ["Basemap", "Installed"]].forEach(function (r, n) { T(g, r[0], 22, 60 + n * 30, 19.5, WH, "left", "600"); T(g, r[1], 230, 60 + n * 30, 19.5, GN, "left", "600"); });
      }
      var q = g.createLinearGradient(0, 212, 0, 243); q.addColorStop(0, "#1c2419"); q.addColorStop(0.5, "#6d7a4d"); q.addColorStop(1, "#1c2419"); g.fillStyle = q; g.fillRect(3, 212, 714, 31);
      [98, 193, 475, 570].forEach(function (x) { line(g, x, 213, x, 242, "#97a47a", 1.5); });
      box(g, 243, 212, 182, 31, 4, "#04080a", "#c4d2a8", 1.5); T(g, p === "test" ? "Instrument Test" : "Start-up", 334, 228, 20, WH, "center", "600");
      g.restore(); return;
    }
    if (p === "xpdr") {
      T(g, "Transponder", 16, 20, 21); box(g, 16, 35, 214, 58, 6, "#05070a", GN, 2);
      T(g, A.gnx.pad ? (A.gnx.pad + "____").slice(0, 4) : A.xpdr.code, 123, 65, 43, GN, "center"); T(g, "Mode: " + xpdrMode(A) + (A.gnx.ident > 0 ? "  IDENT" : ""), 18, 111, 19, WH, "left", "600");
      [["VFR", "xp-vfr", 16, 128], ["Ident", "xp-ident", 126, 128], ["Auto", "xp-AUTO", 16, 184], ["Standby", "xp-STBY", 126, 184]].forEach(function (b) { btn(g, b[2], b[3], 104, 51, b[0], 20, b[1] === "xp-" + A.xpdr.mode ? GN : WH); hits.push([b[1], b[2], b[3], 104, 51]); });
      ["0", "1", "2", "3", "4", "5", "6", "7"].forEach(function (s, n) { var x = 250 + (n % 4) * 92, y = 8 + Math.floor(n / 4) * 79; btn(g, x, y, 86, 74, s, 32); hits.push(["gx-" + s, x, y, 86, 74]); });
      btn(g, 250, 166, 178, 70, "\u232b", 28); hits.push(["gx-del", 250, 166, 178, 70]); btn(g, 434, 166, 178, 70, "Enter", 24, CY); hits.push(["gx-ent", 434, 166, 178, 70]);
      btn(g, 624, 8, 88, 228, "Home", 20); hits.push(["gx-home", 620, 5, 96, 235]); g.restore(); return;
    }
    // Home: the icons, and the transponder key
    [["Map", GN], ["Traffic", AM], ["Terrain", GN], ["Weather", CY], ["Nearest", WH], ["Waypoint", CY], ["Flight Plan", MG], ["Procedures", GN], ["Utilities", WH], ["System", WH]].forEach(function (a, n) {
      var x = 12 + (n % 5) * 108, y = 7 + Math.floor(n / 5) * 119, q = g.createLinearGradient(0, y, 0, y + 84); q.addColorStop(0, "#1f4a56"); q.addColorStop(1, "#0a1c22");
      box(g, x, y, 98, 86, 10, q, "#6fa0a8", 2); T(g, a[0], x + 49, y + 100, 15.5, WH, "center", "600"); g.strokeStyle = a[1]; g.fillStyle = a[1]; g.lineWidth = 4; var X = x + 49, Y = y + 43;
      if (n === 0) { poly(g, [[X - 26, Y - 18], [X - 8, Y - 24], [X + 8, Y - 16], [X + 26, Y - 24], [X + 26, Y + 18], [X + 8, Y + 24], [X - 8, Y + 16], [X - 26, Y + 24]], "#1d6b2c", a[1], 2); line(g, X - 20, Y + 12, X + 20, Y - 14, MG, 4); }
      else if (n === 1) { poly(g, [[X, Y - 22], [X + 5, Y - 5], [X + 24, Y + 6], [X + 5, Y + 6], [X + 4, Y + 18], [X - 4, Y + 18], [X - 5, Y + 6], [X - 24, Y + 6], [X - 5, Y - 5]], a[1]); }
      else if (n === 2) { poly(g, [[X - 30, Y + 20], [X - 10, Y - 20], [X + 2, Y + 2], [X + 10, Y - 10], [X + 30, Y + 20]], "#c93a2e"); poly(g, [[X - 30, Y + 20], [X - 16, Y - 2], [X + 4, Y + 20]], a[1]); }
      else if (n === 3) { dot(g, X - 8, Y, 14, "#dfe8ee"); dot(g, X + 9, Y + 3, 11, "#dfe8ee"); dot(g, X + 1, Y - 9, 13, "#dfe8ee"); [-10, 0, 10].forEach(function (d) { line(g, X + d, Y + 18, X + d - 4, Y + 27, CY, 3); }); }
      else if (n === 4) { ring(g, X, Y, 22, WH, 3); ring(g, X, Y, 11, WH, 3); dot(g, X, Y, 4, MG); }
      else if (n === 5) { poly(g, [[X, Y - 24], [X + 7, Y - 7], [X + 24, Y], [X + 7, Y + 7], [X, Y + 24], [X - 7, Y + 7], [X - 24, Y], [X - 7, Y - 7]], a[1]); }
      else if (n === 6) { line(g, X - 22, Y + 18, X - 2, Y - 6, MG, 4); line(g, X - 2, Y - 6, X + 22, Y - 18, MG, 4); dot(g, X - 22, Y + 18, 6, WH); dot(g, X - 2, Y - 6, 6, WH); dot(g, X + 22, Y - 18, 6, WH); }
      else if (n === 7) { poly(g, [[X, Y + 22], [X - 9, Y - 22], [X + 9, Y - 22]], "#1d6b2c", a[1], 3); }
      else { ring(g, X, Y, 14, WH, 7); for (i = 0; i < 8; i++) line(g, X + 16 * Math.cos(i * Math.PI / 4), Y + 16 * Math.sin(i * Math.PI / 4), X + 24 * Math.cos(i * Math.PI / 4), Y + 24 * Math.sin(i * Math.PI / 4), WH, 7); }
    });
    var xm = xpdrMode(A); box(g, 558, 7, 154, 113, 8, "#07150f", GN, 2.5); T(g, "XPDR", 635, 25, 19, WH, "center"); T(g, xm, 635, 53, 25, xm === "STBY" ? WH : GN, "center"); T(g, A.xpdr.code, 635, 92, 39, WH, "center"); hits.push(["gx-xpdr", 554, 4, 162, 120]);
    btn(g, 558, 128, 154, 51, A.gnx.ident > 0 ? "IDENT\u2026" : "Ident", 21, A.gnx.ident > 0 ? GN : WH); hits.push(["xp-ident", 558, 128, 154, 51]);
    btn(g, 558, 187, 154, 51, "VFR 1200", 21); hits.push(["xp-vfr", 558, 187, 154, 51]);
    g.restore();
  }

  // Everything up and running straight away (for starting part way through, and the 3D panel in flight).
  function allUp(A) {
    A.bat = A.gen = true; Object.keys(A.up).forEach(function (k) { A.up[k] = 60; }); A.g3xOk = true; A.gnx.page = "home"; A.volts = 12.7; A.power = true;
  }

  window.ChairFlyingAvionics = {
    create: create, tick: tick, allUp: allUp, COM: COM, NAV: NAV, BREAKERS: BREAKERS, mhz: mhz, hdg3: hdg3,
    g3xReady: g3xReady, attOk: attOk, hdgOk: hdgOk, airOk: airOk, gnxPage: gnxPage, testing: testing, altOf: altOf, xpdrMode: xpdrMode,
    draw: { g3x: g3x, g5: g5, gnc: gnc, gtr: gtr, gnx: gnx }, rr: rr, dots: dots,
    code: avionics                                // (for scene.js's helper)
  };
})();
