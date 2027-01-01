/*
  CHAIR FLYING - the G3X Touch: finding and keeping frequencies, its knobs on the radios, what synthetic vision draws in front of you
  (the boxes to fly through, the flight path marker, airport signs) and the descent planner (VNAV).
  From Garmin's G3X Touch pilot's guide (190-01754-00 Rev AB); page numbers in the notes are that guide's. How the knobs work on an open
  radio window isn't in there: that comes from a video of the same screen.
  Practice only.
*/
(function () {
  "use strict";
  var G = window.ChairFlyingG3X; if (!G || !G.kit || !G.kit.P) return;
  var U = G.kit, P = U.P, K = U.K, Q = U.Q, I = K.I, WN = U.WN, API = U.api, box = Q.box, line = Q.line, poly = Q.poly, ring = Q.ring, dot = Q.dot, FT = K.FT, RAD = K.RAD, own = K.own, gc = K.gc, mag = K.mag, clamp = K.clamp, mod = K.mod;
  var CY = U.C.CY, CU = U.C.CU, GN = U.C.GN, MG = U.C.MG, WH = U.C.WH, GY = U.C.GY, YE = U.C.YE, BK = U.C.BK, PN = "#1c2125";
  var t = U.t, B = U.B, H = U.H, open = U.open, close = U.close, pick = U.pick, ask = U.ask, say = U.say, words = U.words, full = P.full, key = P.key, backKey = P.backKey;
  var g, A, s, X, W, L; U.sync(function (a, b, c, d, e, f) { g = a; A = b; s = c; X = d; W = e; L = f; });
  function mhz(k) { return (k / 1000).toFixed(k < 118000 ? 2 : 3); }

  /* ---------------- Find, on a radio (p. 108 and 112) ---------------- */
  // An airport's frequencies for the radio you're on: each one once
  function freqs(w, nav) { var seen = {}; return (w.fq || []).filter(function (f) { var ok = nav === f[1] < 118000 && !seen[f[1]]; seen[f[1]] = 1; return ok; }).map(function (f) { return f[0] === "CTAF" && w.fq.some(function (q) { return q[1] === f[1] && q !== f; }) ? [w.fq.filter(function (q) { return q[1] === f[1] && q !== f; })[0][0] + " / CTAF", f[1]] : f; }); }
  function choose(w, k) { var o = w.of; s.w = s.w.filter(function (q) { return q.p !== "apfq" && q !== w && q.p !== "freqs"; }); o.txt = ""; o.bad = ""; A[o.n].sby = k; }
  function frow(id, i, x, Y, wd, a, b, k, fn) { box(g, x, Y + 2, wd - 6, 72, 3, null, "#3a4147", 1.3); t(a, x + 14, Y + (b ? 26 : 38), 20, WH, "left", wd - 212); if (b) t(b, x + 14, Y + 53, 16.5, GY, "left", wd - 212); B(id + "~" + i, x + wd - 190, Y + 8, 176, 60, typeof k === "string" ? k : mhz(k), { px: typeof k === "string" ? 17 : 22, col: typeof k === "string" ? WH : CY }, fn); }
  WN.freqs = { foot: ["Scroll", "Select Tab"], draw: function (w) {
    var o = w.of, nav = o.n === "nav2", tabs = nav ? [["rec", "Recent"], ["nrst", "Nearest|Navaids"], ["fpl", "Flight|Plan"], ["usr", "User"]] : [["rec", "Recent"], ["nrst", "Nearest|Airports"], ["fpl", "Flight|Plan"], ["usr", "User"]], x = X + 24, wd = W - X - 48, l = [], y;
    full("Find Frequency"); y = U.tabs(X + 14, 118, W - X - 26, 522, tabs, w.tab, function (v) { w.tab = v; w.sc = 0; delete w.fo; }, 50) + 10;
    if (w.tab === "rec") l = s.rfq.filter(function (k) { return nav === k < 118000; }).map(function (k) { return { a: (nav ? Q.navAt(A, k) : Q.station(k, A)) || "Frequency", k: k }; });
    else if (w.tab === "usr") l = s.ufq.filter(function (q) { return q.f && nav === q.f < 118000; }).map(function (q) { return { a: q.n || "No name", k: q.f }; });
    else {
      var ws = w.tab === "nrst" ? P.near(nav ? "vor" : "apt").map(function (e) { return e.w; }) : K.plain(P.plan().fpl);
      if (w.tab === "nrst" && !nav) { var a = P.autoWpt(); if (a && a.k === "A" && ws.indexOf(a) < 0) ws.unshift(a); }
      ws.forEach(function (q) { if (q.k === "V" && nav && q.f) l.push({ a: q.id + "  " + q.name, k: Math.round(q.f * 1000) }); else if (q.k === "A") { var f = freqs(q, nav); if (f.length === 1) l.push({ a: q.id + "  " + f[0][0], b: q.name, k: f[0][1] }); else if (f.length) l.push({ a: q.id, b: q.name, w: q }); } });
    }
    if (!l.length) P.none(X + 14, y, W - X - 26, 380, { rec: "No Recent Frequencies", nrst: "None Within 200 NM", fpl: P.plan().fpl.length ? "No Frequencies" : "No Flight Plan", usr: "No User Frequencies" }[w.tab], w.tab === "usr" ? "Touch Edit User Frequencies to save your own." : "");
    U.list("fr", x, y, wd, 634 - y, l.length, 76, function (i, Y) { var e = l[i]; frow("fr", i, x, Y, wd, e.a, e.b, e.w ? "Select|Frequency..." : e.k, function () { if (e.w) open("apfq", { of: o, w: e.w }); else choose(w, e.k); }); });
    backKey(X + 18, 652, 116, 80); if (!nav) B("anapt", X + 146, 652, 146, 80, "Select an|Airport...", { px: 18 }, function () { open("kb", { title: "Airport Identifier", wp: true, txt: "", done: function (q) { if (q.k !== "A" || !freqs(q, nav).length) say("Find Frequency", q.id + " has no frequency for this radio."); else open("apfq", { of: o, w: q }); } }); });
    if (w.tab === "usr") B("edu", W - 176, 652, 158, 80, "Edit User|Frequencies", { px: 18 }, function () { open("ufq", { nav: nav }); });
  } };
  // One airport's list. Airport Info opens all about it
  WN.apfq = { foot: ["Scroll", ""], here: function (w) { return w.w; }, draw: function (w) {
    var nav = w.of.n === "nav2", l = freqs(w.w, nav), x = X + 24, wd = W - X - 48; full("Airport Frequencies"); P.wb("apw", X + 18, 118, W - X - 36, 70, w.w, { r2: P.where(w.w), nof: true }, function () { open("wp", { w: w.w }); });
    U.list("af", x, 198, wd, 440, l.length, 76, function (i, Y) { frow("af", i, x, Y, wd, l[i][0], "", l[i][1], function () { choose(w, l[i][1]); }); }); backKey(X + 18, 652, 116, 80); B("apinf", W - 176, 652, 158, 80, "Airport|Info...", { px: 18 }, function () { open("wp", { w: w.w }); });
  } };
  // Your own frequencies (p. 115): add one, change its name or its number, delete it
  WN.ufq = { foot: ["Scroll", ""], draw: function (w) {
    var l = s.ufq, x = X + 20, wd = W - X - 40; full("User Frequencies"); if (!l.length) P.none(X, 160, W - X, 320, "No User Frequencies", "Touch Add User Frequency, then give it a name and a number.");
    U.list("uf", x, 122, wd, 516, l.length, 92, function (i, Y) {
      var e = l[i]; box(g, x, Y + 2, wd - 6, 88, 3, null, "#3a4147", 1.3); B("uf~" + i, x + 8, Y + 10, wd - 330, 72, "Name", { v: e.n || "_____", px: 16, vh: 20 }, function () { U.letters("Name", { was: e.n, n: 12 }, function (v) { e.n = v; }); });
      B("ufk~" + i, x + wd - 314, Y + 10, 170, 72, "Frequency", { v: e.f ? mhz(e.f) : "___.___", px: 16, vh: 20 }, function () { ask("Frequency", e.f ? mhz(e.f) : "___.___", "", { n: 6, dec: 3, lo: 108, hi: 136.975 }, function (v) { v = Math.round(v * 1000); if (v % 100 === 20 || v % 100 === 70) v += 5; if (v % (v < 118000 ? 50 : 25)) return say("User Frequency", "That isn't a frequency these radios have. COM: steps of .025. NAV: steps of .05."); e.f = v; }); });
      B("ufd~" + i, x + wd - 136, Y + 10, 122, 72, "Delete", { px: 18 }, function () { P.sure("Delete User Frequency", "Delete " + (e.n || (e.f ? mhz(e.f) : "this one")) + "?", function () { s.ufq = s.ufq.filter(function (q) { return q !== e; }); }); });
    }); backKey(X + 18, 652, 116, 80); B("ufa", W - 196, 652, 178, 80, "Add User|Frequency", { px: 18 }, function () { s.ufq.push({ n: "", f: 0 }); w.sc = 1e6; }, 0);
  } };

  /* ---------------- how loud ---------------- */
  // A slider (g3x.js knows where it is, for your finger)
  function slider(id, x, y, w, h, R) {
    var f = R.lv / 100; box(g, x, y, w, h, 4, "#0c0f12", CU, 2.6); g.save(); g.beginPath(); g.moveTo(x + 8, y + h - 7); g.lineTo(x + 8 + (w - 16) * f, y + h - 7); g.lineTo(x + 8 + (w - 16) * f, y + h - 7 - (h - 14) * f); g.closePath(); g.fillStyle = "#3f9a22"; g.fill(); g.restore(); poly(g, [[x + 8, y + h - 7], [x + w - 8, y + h - 7], [x + w - 8, y + 7]], null, "#8d979e", 1.5);
    t(R.lv + "%", x + 10, y + 17, h > 70 ? 22 : 18, WH); t("VOL", x + w - 12, y + h - 17, h > 70 ? 19 : 15.5, WH, "right"); H("g3m-mm~" + id, x - 6, y - 4, w + 12, h + 8); s.sl.push({ x: x, y: y, w: w, h: h, R: R });
  }
  WN.vol = { foot: ["Volume", ""], draw: function (w) { var R = A[w.n], x = X + 60, wd = W - X - 120; U.frame(x, 240, wd, 268, { com1: "COM 1", com2: "COM 2" }[w.n] + " Volume"); slider("vl", x + 30, 306, wd - 60, 96, R); backKey(x + wd / 2 - 58, 418, 116, 78); }, turn: function (w, side, ring1, d) { if (side !== "r" || ring1 === "push") return false; A[w.n].lv = clamp(A[w.n].lv + d * 5, 0, 100); return true; } };
  // The little volume panel on the flight screen while a COM window is open (p. 108)
  WN.com.left = function (w) {
    if (!s.set.vsc) return; var R = A[w.n], x = X - 322, y = 628; API.clear(x, y, 312, 112); box(g, x, y, 312, 112, 6, BK, "#b7bfc5", 2.4); t({ com1: "COM 1", com2: "COM 2" }[w.n], x + 156, y + 17, 18, WH, "center"); slider("vs", x + 12, y + 36, 178, 62, R);
    var on = !R.sq, q = s.down === "g3m-vsq"; box(g, x + 202, y + 36, 98, 62, 5, q ? "#2a97c4" : U.grad(y + 36, y + 98, ["#3b4248", "#0e1114", "#07090b"]), CU, 2.4); t("Squelch", x + 251, y + 60, 17.5, WH, "center"); box(g, x + 226, y + 82, 50, 6, 2, on ? GN : "#3d444a", "#0a0c0e", 1); H("g3m-vsq", x + 200, y + 32, 104, 72, function () { R.sq = !R.sq; });
  };

  /* ---------------- the G3X's knobs, while a radio's window is open ---------------- */
  // As in the video: the left one is the volume (push: squelch), the right one tunes (hold: XFER). On the transponder: the code (hold: IDENT)
  function tune(w, big, d) { var R = A[w.n], nav = w.n === "nav2", lo = nav ? 108 : 118, n = nav ? 10 : 19, st = nav ? 50 : 25, k = R.sby, M = Math.floor(k / 1000), f = k % 1000; w.txt = w.bad = ""; if (big) M = lo + mod(M - lo + d, n); else f = mod(f + d * st, 1000); R.sby = M * 1000 + f; }
  function xfer(w) { var q = P.check(w, w.n === "nav2"), R = A[w.n]; if (!q) return false; R.sby = R.act; R.act = q; w.txt = ""; return (w.n === "nav2" ? "NAV 2 " : w.n === "com1" ? "COM 1 " : "COM 2 ") + mhz(q) + " is active now."; }
  WN.com.turns = { l: ["Volume", "Push Squelch"], r: ["Tune Freq", "Hold XFER"], pl: ["volume", "volume", "Squelch"], pr: ["MHz", "kHz", "Push"] }; WN.nav.turns = { r: ["Tune Freq", "Hold XFER"], pr: ["MHz", "kHz", "Push"] };
  WN.com.turn = function (w, side, k, d) { var R = A[w.n]; if (side === "l") { if (k === "push") R.sq = !R.sq; else R.lv = clamp(R.lv + d * (k === "out" ? 10 : 5), 0, 100); return true; } if (k === "push") return false; tune(w, k === "out", d); return true; };
  WN.nav.turn = function (w, side, k, d) { if (side === "l" || k === "push") return false; tune(w, k === "out", d); return true; };
  WN.com.held = WN.nav.held = function (w, side) { return side === "r" && xfer(w); };
  WN.xpdr.turns = { r: ["Set Code", "Hold IDENT"], pr: ["Which digit", "0 to 7", "Push"] };
  WN.xpdr.turn = function (w, side, k, d) {
    if (side === "l" || k === "push" || A.up.gnx <= 9) return false; var v = (w.txt.length === 4 ? w.txt : w.vfr ? "1200" : A.xpdr.code).split(""), i = w.ci || 0; if (w.ci === undefined) w.ci = 0; else if (k === "out") { w.ci = clamp(i + d, 0, 3); return true; }
    if (k === "in") { v[i] = String(mod(+v[i] + d, 8)); w.txt = v.join(""); w.vfr = 0; w.bad = ""; } return true;
  };
  WN.xpdr.held = function (w, side) { if (side !== "r" || A.up.gnx <= 9) return false; A.gnx.ident = 18; return "IDENT: your target lights up on the controller's screen."; };

  // Each time it's drawn: the frequencies you've had (the newest first), and where the descent is
  API.each = function (a) { ["com1", "com2", "nav2"].forEach(function (n) { var k = a[n].act, l = s.rfq; if (l.had === undefined) l.had = {}; if (l.had[n] === k) return; l.had[n] = k; var i = l.indexOf(k); if (i >= 0) l.splice(i, 1); l.unshift(k); if (l.length > 30) l.length = 30; }); follow(a); };

  /* ---------------- synthetic vision (p. 256 to 263) ---------------- */
  // What stands out there. F: dots for a radian, hy: the horizon, alt: how high you are
  API.svx = function (c, a, cx, hy, F, alt) {
    U.bind(a); var me = own(a), h = me.trk * RAD, S = Math.sin(h), C = Math.cos(h);
    function see(x, y, z) { var dx = (x - me.x) * FT, dy = (y - me.y) * FT, f = dx * S + dy * C, r = dx * C - dy * S; return f < 250 ? null : [cx + F * r / f, hy - F * (z - alt) / f, f]; }
    // The signs: a blue board on a pole from 15 to 4.5 miles away, with its letters within 8
    P.near("apt").forEach(function (e) { if (e.d < 4.5 || e.d > 15) return; var p = see(e.w.x, e.w.y, e.w.el || 0); if (!p || Math.abs(p[0] - cx) > 700) return; var L1 = 250 / e.d + 12, id = e.d < 8 ? e.w.id : "", w = id ? Q.wide(c, id, 17) + 12 : 22, y = p[1] - L1; line(c, p[0], p[1], p[0], y, WH, 1.5); box(c, p[0] - w / 2, y - (id ? 23 : 13), w, id ? 23 : 13, 1.5, "#1c66b8", WH, 1.8); if (id) Q.P(c, id, p[0], y - 11, 16, WH, "center"); });
    if (s.set.path) boxes(c, a, see, me, alt);
  };
  // The boxes to fly through (p. 258): 700 feet wide and 200 high along the flight plan, at the altitude you chose. Pink on the leg you're on, white after it.
  // On an approach with a glidepath they come down along that. The nearer you are to the line, the fewer of them: four at least
  function boxes(c, a, see, me, alt) {
    var p = U.PL(), n = K.nav(p), q = p && K.S(p), l = [], step = 0.4, i, d, k; if (!n || n.ho || n.susp && n.hold) return; var z0 = a.altSel, u = [Math.sin(n.crs * RAD), Math.cos(n.crs * RAD)], off = Math.abs(n.xtk) * FT, many = Math.round(clamp(4 + off / 1500 + Math.abs(z0 - alt) / 400, 4, 9)), out = off > 350 || Math.abs(z0 - alt) > 100 || !n.to;
    var ln = n.a && n.a !== n.w && n.a.x !== undefined && !n.obs ? Math.hypot(n.a.x - n.w.x, n.a.y - n.w.y) : 1e9, t0 = Math.min(n.along, ln), gp = n.gp && n.gp.alt ? n.gp : null;
    for (d = Math.floor((t0 - 0.1) / step) * step; d >= 0 && l.length < many; d -= step) { k = gp ? Math.min(Math.max(z0, gp.alt), gp.alt - Math.tan(gp.gpa * RAD) * (n.along - d) * FT) : z0; l.push([n.w.x - u[0] * d, n.w.y - u[1] * d, u, k, MG]); }
    i = q.fpl.indexOf(n.w); if (!n.obs && !gp && i >= 0) for (; i < q.fpl.length - 1 && l.length < many; i++) { var A0 = q.fpl[i], B0 = q.fpl[i + 1], D = Math.hypot(B0.x - A0.x, B0.y - A0.y), v; if (A0.x === undefined || B0.x === undefined || D < 0.05) break; v = [(B0.x - A0.x) / D, (B0.y - A0.y) / D]; for (d = step; d <= D && l.length < many; d += step) l.push([A0.x + v[0] * d, A0.y + v[1] * d, v, z0, WH]); }
    l.reverse().forEach(function (b) {
      var s1 = [], ok = true, col = b[4]; [[-350, 100], [350, 100], [350, -100], [-350, -100]].forEach(function (e) { var x = b[0] + b[2][1] * e[0] / FT, y = b[1] - b[2][0] * e[0] / FT, m = see(x, y, b[3] + e[1]), o; if (!m || m[2] < 700) { ok = false; return; } s1.push(m); if (out) { o = see(x + b[2][0] * 320 / FT, y + b[2][1] * 320 / FT, b[3] + e[1]); if (o) m.o = o; } });
      if (!ok) return; var w = clamp(9000 / s1[0][2], 1.3, 3.6); poly(c, s1, null, "rgba(10,10,20,.55)", w + 1.8); poly(c, s1, null, col, w); s1.forEach(function (m) { if (m.o) line(c, m[0], m[1], m.o[0], m.o[1], col, w); });
    });
  }
  // The flight path marker (p. 260): where the airplane is really going. Only faster than 30 knots
  API.fpm = function (c, a, cx, hy, PX) {
    U.bind(a); if (!s.set.fpm || a.gs <= 30) return; var y = clamp(hy - Math.atan2((a.vs || 0) / 60, a.gs * 1.68781) / RAD * PX, 150, 390), x = cx + clamp(a.drift || 0, -12, 12) * PX;
    [["rgba(0,0,0,.6)", 5], ["#5fe04a", 2.6]].forEach(function (q) { ring(c, x, y, 10, q[0], q[1]); line(c, x - 21, y, x - 10, y, q[0], q[1]); line(c, x + 10, y, x + 21, y, q[0], q[1]); line(c, x, y - 10, x, y - 19, q[0], q[1]); });
  };

  /* ---------------- the descent planner (p. 87 to 90) ---------------- */
  function vn() { return s.vn || (s.vn = { w: null, vs: 500, alt: 1000, above: true, by: 3, after: false, msg: true, on: false, k: 0, st: "" }); }
  function toward() { var l = P.legs(U.PL()).filter(function (e) { return !e.past && e.cum !== null; }); return l; }
  // Where you are on it: target (MSL), path (how high you should be now), tod (miles until down), need (feet a minute), why (nothing yet)
  function where(a) {
    var v = vn(), l = toward(), e = l.filter(function (q) { return q.w === v.w; })[0] || (v.w ? null : l[l.length - 1]), r = { e: e || null }, fld = e && e.w.k === "A" && e.w.el !== undefined, d; if (P.ext()) { r.why = "ext"; return r; } if (!l.length) { r.why = "No active flight plan"; return r; } if (!e) { r.why = "That waypoint is behind you"; return r; }
    r.fld = fld; r.target = v.alt + (v.above && fld ? Math.round(e.w.el) : 0); r.d = d = e.cum + (v.after ? v.by : -v.by); r.alt = a.elev; if (!v.on) { r.why = "Off"; return r; } if (a.gs <= 35) { r.why = "Waits for 35 kt"; return r; }
    var k = v.k || v.vs * 60 / a.gs; if (d <= 0.01) { r.why = "Past the target"; r.over = true; return r; } if (r.alt <= r.target + 200) { r.why = "At the target altitude"; r.done = true; return r; } r.path = r.target + d * k; r.tod = d - (r.alt - r.target) / k; r.time = r.tod / a.gs * 3600; r.need = (r.alt - r.target) / (d / a.gs * 60); return r;
  }
  function follow(a) { var v = s.vn, r; if (!v || !v.on) return; r = where(a); if (r.over) { v.on = false; v.k = 0; v.st = ""; } else if (r.done) { if (v.st) v.st = "near"; } else if (r.why) v.st = ""; else if (r.time < 60) { if (!v.k) v.k = v.vs * 60 / a.gs; v.st = "soon"; } else if (r.time > 90 && !v.cap) { v.k = 0; v.st = ""; } }      // (its slope is locked from a minute before, so your speed doesn't change it)
  API.vnavSays = function (a) { U.bind(a); var v = s.vn; if (!v || !v.on || !v.msg || !v.st) return []; return v.st === "near" ? [["Approaching Target Altitude", "Level off soon: 200 feet to go."]] : [["Approaching VNAV Profile", "Less than a minute until the descent begins, or it has begun."]]; };
  // On the flight screen: the target in pink over the altitudes, a pink V at the scale beside them, and the descent it takes on the vertical speed
  API.vnav = function (c, a, tx, tw, vx, y0, dim, gp) {
    U.bind(a); if (!s.vn || !s.vn.on) return; var r = where(a), x = tx - 10, y; if (r.why) return; box(c, vx - 24, 70, 86, 25, 4, BK, "#8d959c", 1.6); Q.num(c, String(r.target), "FT", vx + 57, 82, 18, MG); if (r.time > 60) return;
    if (!gp) { box(c, x - 8.5, 145, 17, 216.5, 4, dim); box(c, x - 8.5, 145, 17, 20, 4, "rgba(10,14,34,.6)"); Q.P(c, "V", x, 155.5, 15.5, MG, "center"); [-79.4, -39.7, 39.7, 79.4].forEach(function (d) { ring(c, x, y0 + d, 4.8, WH, 2.4); }); line(c, x - 8.5, y0, x + 9, y0, WH, 2); }
    y = y0 - clamp((r.path - r.alt) / 500, -1.08, 1.08) * 79.4; c.beginPath(); c.moveTo(x + 6, y - 9); c.lineTo(x - 5, y); c.lineTo(x + 6, y + 9); c.strokeStyle = MG; c.lineWidth = 4; c.stroke(); y = y0 + (r.need <= 1000 ? r.need * 0.087 : 87 + Math.min(1000, r.need - 1000) * 0.029); c.beginPath(); c.moveTo(vx + 12, y - 8); c.lineTo(vx + 3, y); c.lineTo(vx + 12, y + 8); c.stroke();
  };
  WN.vnav = { foot: ["Move Cursor", ""], draw: function () {
    var v = vn(), r = where(A), x = X + 24, wd = W - X - 48, y = 126, n = r.e; full("Vertical Navigation");
    if (r.why === "ext") { P.none(X, 150, W - X, 380, "The GPS Is Steering", "With FPL Source on External this planner stays off. The GPS has one of its own: VCALC, under Utilities. To use this one, choose Internal on the Active FPL page."); return backKey(X + (W - X) / 2 - 58, 650, 116, 80); }
    if (!n) P.none(X, y - 10, W - X, 90, r.why); else P.wb("vw", x, y, wd, 72, n.w, { r: U.nm(n.cum) + " NM" }, function () { pick("Waypoint", toward().map(function (e) { return [e.w, e.w.id]; }), n.w, function (w) { v.w = w; v.k = 0; }); });
    function row(i, name) { var Y = y + 84 + i * 82; box(g, x, Y, wd, 76, 3, null, "#3a4147", 1.3); t(name, x + 14, Y + 38, 20, WH); return Y + 10; } var c1 = x + 176, w1 = 150, c2 = c1 + w1 + 10, w2 = x + wd - 10 - c2, Y;
    Y = row(0, "Profile"); B("vp", c1, Y, w1, 56, v.vs + " fpm", { px: 21, col: CY }, function () { ask("Profile", v.vs + " fpm", "fpm", { n: 4, lo: 50, hi: 3000 }, function (q) { v.vs = q; v.k = 0; }); }); t("down", c2 + 4, Y + 28, 19, GY);
    Y = row(1, "Altitude"); B("va", c1, Y, w1, 56, v.alt + " ft", { px: 21, col: CY }, function () { ask("Altitude", v.alt + " ft", "ft", { n: 5, lo: 0, hi: 18000 }, function (q) { v.alt = q; v.k = 0; }); }); B("vab", c2, Y, w2, 56, v.above && (!n || r.fld) ? "Above WPT" : "MSL", { dd: true, px: 19, dim: !!n && !r.fld }, function () { pick("Altitude", [[true, "Above WPT"], [false, "MSL"]], v.above, function (q) { v.above = q; v.k = 0; }); });
    Y = row(2, "By"); B("vb", c1, Y, w1, 56, v.by.toFixed(1) + " NM", { px: 21, col: CY }, function () { ask("By", v.by.toFixed(1), "NM", { n: 4, dec: 1, lo: 0, hi: 99 }, function (q) { v.by = q; v.k = 0; }); }); B("vba", c2, Y, w2, 56, v.after ? "After" : "Before", { dd: true, px: 19 }, function () { pick("By", [[false, "Before"], [true, "After"]], v.after, function (q) { v.after = q; v.k = 0; }); });
    Y = row(3, "VNAV Messages"); B("vm", c2, Y, w2, 56, v.msg ? "On" : "Off", { dd: true, px: 19 }, function () { pick("VNAV Messages", P.OO, v.msg, function (q) { v.msg = q; }); });
    Y = y + 84 + 4 * 82 + 6; if (n) { U.info(x + 10, Y + 18, wd - 20, [["Down to", r.target + " ft MSL", 29], ["Starts in", !v.on ? "Not set" : r.why ? r.why : r.time < 0 ? "Now" : U.hm(r.time), 29]]); if (!r.why) t("Needs " + Math.round(r.need / 10) * 10 + " fpm", x + wd / 2, Y + 80, 18, GY, "center"); }
    backKey(X + 18, 652, 116, 80); key("vgo", W - 158, 652, 140, 80, v.on ? "Update" : "Activate", I.enter, function () { v.on = true; v.w = n && n.w; v.k = 0; v.st = ""; v.cap = false; close(); }, { dim: !n });
  }, menu: ["Vertical Navigation Options", function () {
    var v = vn(), r = where(A); return [["Capture VNAV|Profile", function () { v.on = true; if (r.e && r.d > 0.01) v.k = Math.max(20, (r.alt - r.target) / r.d); v.w = r.e && r.e.w; v.cap = true; }, !r.e || !(r.alt > r.target)], ["Cancel VNAV|Profile", function () { v.on = false; v.k = 0; v.st = ""; }, !v.on], ["Restore|Defaults", function () { s.vn = null; }]];
  }] };
})();
