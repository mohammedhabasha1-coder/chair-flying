/*
  CHAIR FLYING - the GPS, second half: holds, the parallel track, the Terrain page with its obstacles, Utilities
  (timers, fuel planning, the vertical calculator...), System and Messages. gps.js has the rest, and lends its tools (KIT).

  From the same guide as gps.js: 190-02488-01 Rev. C. Where that one doesn't picture a page, the layout comes from its
  bigger brother's (GTN 650 Pilot's Guide, 190-01004-03), squeezed onto this glass: said at each page.
  For practice on the ground only, not for navigation.
*/
(function () {
  "use strict";
  var K = window.ChairFlyingGPS && window.ChairFlyingGPS.kit; if (!K) return;
  var MORE = K.MORE, PG = K.PG, OPT = K.OPT, I = K.I, S = K.S, T = K.T, N = K.N, key = K.key, rr = K.rr, line = K.line, poly = K.poly, circ = K.circ, grad = K.grad, black = K.black, stone = K.stone, menu = K.menu, list = K.list, wide = K.wide, words = K.words, go = K.go, top = K.top, ask = K.ask, say = K.say, pt = K.pt, own = K.own, gc = K.gc, d3 = K.d3, mag = K.mag, mi = K.mi, kt = K.kt, clk = K.clk, took = K.took, mod = K.mod, clamp = K.clamp, copy = K.copy, nav = K.nav, RNG = K.RNG, X0 = K.X0, W = K.W, RAD = K.RAD, SM = K.SM, FT = K.FT, CY = K.CY, MG = K.MG, GN = K.GN, WH = K.WH, LB = K.LB, BK = K.BK;
  var AM = "#ffff00", RED = "#ee1111";
  function unit(u) { return K.un().sm ? { NM: "SM", KT: "MPH" }[u] || u : u; }
  function two(n) { return ("0" + Math.floor(n)).slice(-2); }
  function hms(s) { s = Math.max(0, Math.floor(s + 1e-6)); return two(s / 3600) + ":" + two(s / 60 % 60) + ":" + two(s % 60); }
  // A key that shows what it's set to. o: more for key()
  function box(g, s, h, id, x, y, w, hh, t, v, u, o) { o = o || {}; o.t = t; o.v = v; if (u) o.u = u; o.h = o.h || 19; o.ty = o.ty || hh * 0.22; o.vy = o.vy || hh * 0.64; o.vh = o.vh || 23; key(g, s, h, id, x, y, w, hh, o); }
  function pick(s, title, l, v, done) { s.pop = { k: "opt", title: title, l: l, v: v, done: done }; }
  function frame(g, x, y, w, h) { rr(g, x, y, w, h, 7); g.fillStyle = "#020303"; g.fill(); g.strokeStyle = "#6f767b"; g.lineWidth = 1.4; g.stroke(); }

  /* ---------------- a hold (p. 164) ---------------- */
  PG.hold = {
    tab: K.tab("Hold At WPT", null, 18), left: function () { return [null, null, ["gp-back", "Cancel", "cancel"]]; }, right: function () { return [null, null, ["gp-hload", "Load Hold"]]; },
    draw: function (g, A, s, pg, h) {
      var q = pg.h, t = q.type === "T"; black(g); line(g, 243, 38, 263, 38, "#6f767b", 1.4); line(g, 243, 107, 263, 107, "#6f767b", 1.4);
      box(g, s, h, "gp-hcrs", 101, 6, 142, 64, "Course", d3(K.hcrs(q, q.out ? 180 : 0))); box(g, s, h, "gp-hdir", 263, 6, 142, 64, "Direction", q.out ? "Outbound" : "Inbound"); box(g, s, h, "gp-hturn", 425, 6, 142, 64, "Turn", q.turn > 0 ? "Right Turn" : "Left Turn");
      box(g, s, h, "gp-htype", 101, 76, 142, 63, "Leg Type", t ? "Time" : "Distance"); if (t) box(g, s, h, "gp-hleg", 263, 76, 142, 63, "Leg Time", two(q.time / 60) + ":" + two(q.time % 60)); else box(g, s, h, "gp-hleg", 263, 76, 142, 63, "Leg Distance", mi(q.dis), "NM");
      box(g, s, h, "gp-hefc", 425, 76, 142, 63, "EFC", two(q.efc / 3600) + ":" + two(q.efc / 60 % 60), "UTC"); key(g, s, h, "gp-hprev", 101, 146, 142, 63, { t: "Preview", i: function (g, x, y) { I.prev(g, x, y); }, iy: 24, ib: 11, h: 19 });
      frame(g, 262, 146, 306, 63); T(g, K.holdWord(q) + " of " + q.w.id, 415, 178, 28, WH, "center", 290);
    }
  };
  PG.hprev = {
    tab: K.tab("Hold Preview", null, 17), hint: function () { return ["zoom", ""]; }, knob: function (A, s, pg, d) { pg.r = clamp(pg.r - d, 0, RNG.length - 1); },
    draw: function (g, A, s, pg, h) {
      var q = pg.h, st = copy(K.MAP0), r = K.racetrack(A, q, null).round, x = 0, y = 0, big = 0, me = own(A), from, c, i = s.fpl.indexOf(q.w); r.forEach(function (p) { x += p[0] / r.length; y += p[1] / r.length; }); r.forEach(function (p) { big = Math.max(big, Math.hypot(p[0] - x, p[1] - y)); }); if (pg.r === undefined) { pg.r = 0; while (pg.r < RNG.length - 1 && RNG[pg.r] < big * 1.12) pg.r++; }
      var V = K.view({ x: X0, y: 0, w: 508, h: 240, cx: 335, cy: 108, X: x, Y: y, R: RNG[pg.r], rot: 0 }); from = i > 0 ? s.fpl[i - 1] : me; c = gc(q.w, from); st.asp = 0; st.obst = false;      // (how you'll get there: from the waypoint before, or from here)
      K.map(g, A, V, { set: st, slot: "prev", fpl: [q.w], hold: q, trk: c.d > 0.3 ? c.b + 180 : null }); K.north(g, 122, 26, 0, "NORTH UP"); K.scale(g, 552, 206, V.R); h.push(["gp-map", X0, 0, 508, 215]); s.ui.map = V; s.ui.zoom = pg;
    }
  };

  /* ---------------- parallel track (p. 147; the page as in the GTN's guide, p. 106) ---------------- */
  PG.ptk = {
    tab: K.tab("Parallel Track", null, 18), left: function () { return [null, null, ["gp-back", "Cancel", "cancel"]]; }, right: function (s, pg) { return [null, null, ["gp-pact", "Activate", "ptk", !K.beside(s, pg)]]; },
    draw: function (g, A, s, pg, h) {
      var ok = !!K.beside(s, pg); stone(g); box(g, s, h, "gp-pside", 111, 12, 210, 78, "Direction", pg.side > 0 ? "Right of Track" : "Left of Track"); box(g, s, h, "gp-poff", 348, 12, 210, 78, "Offset", String(Math.round(pg.d * (K.un().sm ? SM : 1))), "NM", { vh: 27 });
      line(g, 101, 104, 568, 104, "#7c8187", 1.2); T(g, "Status", 335, 125, 19, LB, "center"); words(g, ok ? "Parallel track inactive" : "Parallel track isn't supported: the way turns too sharply for this offset", 335, 158, 21, 440, 26, ok ? WH : AM, "center");
    }
  };

  /* ---------------- obstacles and power lines (p. 263), from the FAA's file: gps-obst.js ---------------- */
  var OB = null;
  function open() {
    if (OB) return OB; var D = K.D, i = 0, s = D.obst || "", a = 0, b = 0, m = 0; OB = { o: [], w: [] };
    function n() { var r = 0, k = 0, c; do { c = s.charCodeAt(i++) - 63; r |= (c & 31) << k; k += 5; } while (c >= 32); return r & 1 ? ~(r >> 1) : r >> 1; }
    function xy() { return [(b / 1e4 + 96.588766) * 60 * Math.cos(33.177065 * RAD), (a / 1e4 - 33.177065) * 60]; }
    while (i < s.length) { a += n(); b += n(); var agl = n(); m += n(); var f = n(), p = xy(); OB.o.push([p[0], p[1], agl, m, f]); }
    (D.wire || []).forEach(function (t) { var l = [], x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; s = t; i = a = b = m = 0; while (i < s.length) { a += n(); b += n(); m += n(); var p = xy(); l.push([p[0], p[1], m]); x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); } OB.w.push({ l: l, b: [x0, y0, x1, y1] }); });
    return OB;
  }
  // Its signs: a small or a tall mast, a wind turbine, with rays if it's lit, and a star when it stands for a group
  function mast(g, c, f, tall) {
    var i, a, turb = f & 2, lit = f & 1, yt = turb ? -4 : tall ? -8 : -4; g.lineCap = "round"; g.lineJoin = "round";
    function go2(col, w) {
      g.strokeStyle = col; g.fillStyle = col; g.lineWidth = w; g.beginPath();
      if (turb) { g.moveTo(0, -4); g.lineTo(0, 9); [0, 120, 240].forEach(function (q) { g.moveTo(0, -4); g.lineTo(Math.sin(q * RAD) * 7.5, -4 - Math.cos(q * RAD) * 7.5); }); }
      else if (tall) { g.moveTo(0, -11); g.lineTo(0, 0); g.moveTo(-5.5, 9); g.quadraticCurveTo(0, 5, 0, -1); g.quadraticCurveTo(0, 5, 5.5, 9); }
      else { g.moveTo(-5.5, 7.5); g.lineTo(0, -3); g.lineTo(5.5, 7.5); }
      g.stroke(); if (!turb) { g.beginPath(); g.arc(0, 7.2, 1.2 + w * 0.32, 0, 7); g.fill(); }
      if (lit) { g.lineWidth = Math.max(1.4, w * 0.72); g.beginPath(); for (i = 0; i < 8; i++) { a = i * 45 * RAD; if (Math.abs(i - 4) < 1 && !turb) continue; g.moveTo(Math.sin(a) * 3.8, yt - Math.cos(a) * 3.8); g.lineTo(Math.sin(a) * 9, yt - Math.cos(a) * 9); } g.stroke(); }
      if (f & 4) { g.lineWidth = Math.max(1.2, w * 0.6); g.beginPath(); for (i = 0; i < 3; i++) { a = i * 60 * RAD; g.moveTo(-9 + Math.sin(a) * 3.6, -6 - Math.cos(a) * 3.6); g.lineTo(-9 - Math.sin(a) * 3.6, -6 + Math.cos(a) * 3.6); } g.stroke(); }
    }
    go2(BK, 4.6); go2(c, 2.3);
  }
  var SPR = {}, HOW = { r: "#ff1a1a", y: "#ffee00", w: "#ffffff" };
  function sprite(c, f, tall, z) { var id = c + f + (tall ? "t" : "") + z; if (SPR[id]) return SPR[id]; var q = document.createElement("canvas"); q.width = q.height = Math.ceil(32 * z); var g = q.getContext("2d"); g.scale(z, z); g.translate(16, 16); mast(g, HOW[c], f, tall); return SPR[id] = q; }
  function rel0(top, alt) { var d = alt - top; return d <= 100 ? "r" : d <= 1000 ? "y" : d <= 2000 ? "w" : ""; }
  // (how: the G3X's own rule for the colours and their shades)
  MORE.obst = open;
  MORE.towers = function (g, V, alt, how) {
    if (V.R > (how ? how.max || 6.1 : 10.1)) return; var rel = how ? how.rel : rel0; var O = open(), b = V.b, z = g.getTransform ? clamp(Math.round(g.getTransform().a * 2) / 2, 1, 3) : 2, k, i; b = [b[0], b[1], b[2], b[3]];
    O.w.forEach(function (w) {
      if (w.b[0] > b[2] || w.b[2] < b[0] || w.b[1] > b[3] || w.b[3] < b[1]) return; var P = w.l.map(function (p) { return pt(V, p[0], p[1]); });
      var hot = false; for (i = 1; i < P.length; i++) { k = rel(Math.max(w.l[i - 1][2], w.l[i][2]), alt); if (!k) continue; hot = true; var p = P[i - 1], q = P[i]; if (!K.inside(V, p, 40) && !K.inside(V, q, 40)) continue; line(g, p[0], p[1], q[0], q[1], BK, 5.4); line(g, p[0], p[1], q[0], q[1], HOW[k], 3); }
      if (!hot) return; g.save(); g.setLineDash([1.3, 7]); g.strokeStyle = BK; g.lineWidth = 5; g.beginPath(); P.forEach(function (p, n) { if (n) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); g.stroke(); g.restore();      // (the rungs)
    });
    var L = [], S1 = V.R > 5.1 ? 26 : 32, min = V.R > 5.1 ? 16 : V.R > 3.1 ? 11 : 5; O.o.forEach(function (o) { if (o[0] < b[0] || o[0] > b[2] || o[1] < b[1] || o[1] > b[3]) return; var c = rel(o[3], alt), p = c && pt(V, o[0], o[1]); if (c && K.inside(V, p, 10)) L.push([p, o, c]); });
    L.sort(function (p, q) { return q[1][3] - p[1][3]; }); L = L.filter(function (e, n) { for (i = 0; i < n; i++) if (!L[i].off && Math.abs(L[i][0][0] - e[0][0]) < min && Math.abs(L[i][0][1] - e[0][1]) < min) { e.off = true; return false; } return true; });      // (where they'd lie on top of each other: the highest one)
    L.reverse().forEach(function (e) { g.drawImage(sprite(e[2], e[1][4], e[1][2] > 1000, z), e[0][0] - S1 / 2, e[0][1] - S1 * 0.66, S1, S1); });
  };
  // The ground coloured by how high it is next to you (p. 262): red from 100 feet under you and up, yellow down to 1,000, else nothing
  var SH = {};
  MORE.shade = function (g, V, alt, alpha, slot, how) {
    var rel = how ? how.rel : rel0, r1 = how ? how.red : [170, 0, 0], y1 = how ? how.yel : [210, 210, 0], c = 3, w = Math.ceil(V.w / c), h = Math.ceil(V.h / c), k = SH[slot] = SH[slot] || { c: document.createElement("canvas") }, id = [V.x, V.w, V.h, V.cx, V.cy, V.k.toFixed(3), (V.X * V.k / 1.5).toFixed(0), (V.Y * V.k / 1.5).toFixed(0), V.rot.toFixed(1), Math.round(alt / 10), K.ready(), how ? how.id : 0].join();
    if (k.id !== id) {
      k.id = id; k.c.width = w; k.c.height = h; var q = k.c.getContext("2d"), im = q.createImageData(w, h), d = im.data, x, y, i = 0, prev, u, e, f = 0.06 * c / V.k * FT;
      for (y = 0; y < h; y++) { prev = null; for (x = 0; x < w; x++, i += 4) { u = K.back2(V, V.x + (x + 0.5) * c, V.y + (y + 0.5) * c); e = K.height(u[0], u[1]); if (e === null) continue; var r = rel(e, alt), t = prev === null || V.R < 3 ? 1 : clamp(1 + (e - prev) / f * 0.25, 0.72, 1.12); prev = e; var q3 = r === "r" ? r1 : r === "y" ? y1 : null; if (q3) { d[i] = q3[0] * t; d[i + 1] = q3[1] * t; d[i + 2] = q3[2] * t; d[i + 3] = 255; } } }
      q.putImageData(im, 0, 0);
    }
    g.save(); g.globalAlpha = alpha; g.imageSmoothingEnabled = false; g.drawImage(k.c, V.x, V.y, w * c, h * c); g.restore();
  };

  /* ---------------- the Terrain page (p. 259) ---------------- */
  function legend(g, V) {
    var ob = V.R <= 10.1, y0 = ob ? 100 : 124, b = ob ? [["#ff0000", 137, 23], ["#ffff00", 160, 23], [WH, 183, 24]] : [["#aa0000", 144, 24], ["#d2d200", 168, 24], ["#0a0a0a", 192, 17]];
    rr(g, X0 + 1, y0, 69, 213 - y0, 8); g.fillStyle = "rgba(20,24,28,.94)"; g.fill(); g.strokeStyle = "#5d656b"; g.lineWidth = 1.5; g.stroke(); if (ob) { T(g, "Obstacle", X0 + 35.5, 111.5, 14.5, LB, "center", 65); T(g, "Wire", X0 + 35.5, 128.5, 14.5, LB, "center"); } else T(g, "Terrain", X0 + 35.5, 134.5, 14.5, LB, "center");
    g.save(); rr(g, X0 + 4, b[0][1], 63, 210 - b[0][1], 5); g.clip(); b.forEach(function (q) { g.fillStyle = q[0]; g.fillRect(X0 + 4, q[1], 63, q[2] + 1); }); g.restore();
    T(g, "FT", X0 + 35.5, b[0][1] + 7.5, 11.5, WH, "center", 0, 3); T(g, "\u2013100", X0 + 53, b[0][1] + 21.5, 14.5, WH, "right", 0, 3.4); T(g, "\u20131000", X0 + 57, b[1][1] + (ob ? 21.5 : 23), 14.5, WH, "right", 0, 3.4); if (ob) T(g, "\u20132000", X0 + 57, 204, 14.5, WH, "right", 0, 3.4);
  }
  PG.ter = {
    left: function () { return [["gp-go~termenu", "Menu", "menu"], null, ["gp-back", "Back", "back"]]; }, tab: function () { return null; }, hint: function () { return ["zoom", ""]; }, knob: function (A, s, pg, d) { s.tr = clamp(s.tr - d, 0, RNG.length - 1); }, 
    draw: function (g, A, s, pg, h) {
      var me = own(A), arc = s.tarc, R = RNG[s.tr], V = K.view({ x: X0, y: 0, w: 508, h: 240, cx: 335, cy: arc ? 196 : 120, X: me.x, Y: me.y, R: arc ? R * 116 / 168 : R, rot: mod(me.trk, 360) }), st = copy(K.MAP0), q; V.R = R; pg.r = s.tr; st.asp = 0; st.ring = false; st.vec = 0;
      black(g); K.map(g, A, V, { set: st, route: s.tfpl, own: true, bare: true, under: function () { MORE.shade(g, V, me.alt, 1, "ter"); MORE.towers(g, V, me.alt); if (!arc) K.ringOnly(g, V, pt(V, me.x, me.y)); else { q = pt(V, me.x, me.y); [[BK, 4.4], [WH, 2.2]].forEach(function (c) { g.strokeStyle = c[0]; g.lineWidth = c[1]; g.beginPath(); g.arc(q[0], q[1], 168, -150 * RAD, -30 * RAD); g.stroke(); }); tag(g, V.R, q[0] - 168 * 0.62, q[1] - 168 * 0.78); } } });
      rr(g, X0 - 8, -8, 133, 33, 6); g.fillStyle = "#0b0e10"; g.fill(); g.strokeStyle = "#4e555a"; g.lineWidth = 1.6; g.stroke(); I.ter(g, X0 + 26, 13, 0.36); T(g, "Terrain", X0 + 83, 13, 18, WH, "center");
      K.north(g, X0 + 36, 56, V.rot, "TRK UP"); T(g, "GSL", X0 + 438, 14, 19, LB, "center", 0, 3); N(g, String(Math.round(me.alt / 10) * 10), "FT", X0 + 494, 44, 28, WH, "right", 3.6, 0.8);
      if (s.tleg) legend(g, V); if (R <= 10.1) { rr(g, X0 + 79, 191, 26, 23, 4); g.fillStyle = BK; g.fill(); g.strokeStyle = "#4e555a"; g.lineWidth = 1; g.stroke(); g.save(); g.translate(X0 + 92, 204); g.scale(0.74, 0.74); mast(g, WH, 1, true); g.restore(); }
      h.push(["gp-map", X0, 0, 508, 215]); s.ui.map = V; s.ui.zoom = pg;
    }
  };
  function tag(g, R, x, y) { var t = K.dist(R), z = wide(g, t[0], 15.5) + wide(g, t[1], 12) + 12; rr(g, x - z / 2, y - 10.5, z, 21, 5); g.fillStyle = BK; g.fill(); g.strokeStyle = "#dfe3e6"; g.lineWidth = 1.7; g.stroke(); N(g, t[0], t[1], x, y, 15.5, WH, "center"); }
  K.ringOnly = function (g, V, q) { circ(g, q[0], q[1], 116, null, BK, 4.4); circ(g, q[0], q[1], 116, null, WH, 2.2); tag(g, V.R, q[0] - 116 * 0.7, q[1] - 116 * 0.7); };
  PG.termenu = { tab: K.tab("Terrain Menu", null, 15), knob: K.paneKnob, draw: function (g, A, s, pg, h) { menu(g, s, h, pg, [["View", "gp-tview", s.tarc ? "Arc" : "360\u00b0"], ["Flight Plan", "gp-tfpl", !!s.tfpl], ["Legend", "gp-tleg", !!s.tleg], ["Terrain|Inhibit", "gp-tinh", !!s.tinh]], 3); } };
  var DO = {
    timers: function (A, s) { go(s, "timers"); },
    tview: function (A, s) { pick(s, "View", [["360\u00b0", false], ["Arc", true]], !!s.tarc, function (v) { s.tarc = v; }); },
    tfpl: function (A, s) { s.tfpl = !s.tfpl; }, tleg: function (A, s) { s.tleg = !s.tleg; },
    tinh: function (A, s) { if (s.tinh) s.tinh = false; else say(s, "Inhibit Terrain Alerts?", "Alerts can be re-enabled in the Terrain Page Menu.", function () { s.tinh = true; }); }
  };

  /* ---------------- pictures for the Utilities and System keys ---------------- */
  function wrench(g, x, y) { g.save(); g.translate(x - 21, y + 3); g.rotate(48 * RAD); g.fillStyle = grad(g, -14, 14, ["#f4f6f7", "#a9b0b5"]); g.strokeStyle = "#2f363b"; g.lineWidth = 1; g.beginPath(); g.rect(-2.8, -8, 5.6, 24); g.fill(); g.stroke(); circ(g, 0, -11, 7, "#e3e7ea", "#2f363b", 1); g.fillStyle = "#0a0c0e"; g.fillRect(-2.4, -20, 4.8, 9.4); circ(g, 0, 17, 4, "#cfd5d9", "#2f363b", 1); g.restore(); }
  function dial(g, x, y, r) { circ(g, x, y, r, "#f3f4f2", "#8f7431", r * 0.17); for (var i = 0; i < 12; i++) line(g, x + Math.sin(i * 30 * RAD) * r * 0.78, y - Math.cos(i * 30 * RAD) * r * 0.78, x + Math.sin(i * 30 * RAD) * r * 0.62, y - Math.cos(i * 30 * RAD) * r * 0.62, "#3a3f43", 1); }
  I.vcalc = function (g, x, y) { K.plane(g, x - 14, y - 12, 90, 0.72, 1); line(g, x - 8, y - 12, x + 4, y - 12, "#2f9fd0", 2.4); line(g, x + 4, y - 12, x + 26, y + 10, "#2f9fd0", 2.4); line(g, x + 26, y + 10, x + 36, y + 10, "#e6eaec", 2.4); circ(g, x + 4, y - 12, 3, MG); g.setLineDash([2, 3]); [-12, 4, 26].forEach(function (d) { line(g, x + d, y - 6, x + d, y + 20, "#8f979d", 1); }); g.setLineDash([]); line(g, x - 36, y + 21, x + 36, y + 21, "#c7cdd1", 1.8); };
  I.clock = function (g, x, y) { circ(g, x - 9, y - 19, 5, null, "#d29a2a", 2.6); g.fillStyle = "#d29a2a"; g.fillRect(x - 2.6, y - 23, 5.2, 7); dial(g, x, y + 3, 19); line(g, x, y + 3, x - 6, y - 8, "#1c7fb0", 2); line(g, x, y + 3, x + 7, y - 7, "#b01616", 1.6); line(g, x, y + 3, x + 1, y + 13, "#111", 2); };
  I.fuel = function (g, x, y) { rr(g, x - 16, y - 21, 26, 42, 3); g.fillStyle = grad(g, y - 21, y + 21, ["#3fae4a", "#dfe6df", "#b9c2ba"]); g.fill(); g.strokeStyle = "#2a3a2c"; g.lineWidth = 1.2; g.stroke(); g.fillStyle = "#10321a"; g.fillRect(x - 12, y - 16, 18, 10); g.strokeStyle = "#1f2426"; g.lineWidth = 2.6; g.beginPath(); g.moveTo(x + 10, y + 12); g.bezierCurveTo(x + 22, y + 14, x + 13, y - 4, x + 17, y - 18); g.stroke(); poly(g, [[x + 1, y + 18], [x + 14, y - 5], [x + 18, y - 3], [x + 5, y + 20], [x, y + 22]], "#f0b72c", "#5b430a", 1); };
  I.e6b = function (g, x, y) { circ(g, x, y, 20, "#e9edf0", "#5a636a", 1.6); circ(g, x, y, 13, "#c9d2d8", "#5a636a", 1.2); for (var i = 0; i < 24; i++) line(g, x + Math.cos(i * 15 * RAD) * 19, y + Math.sin(i * 15 * RAD) * 19, x + Math.cos(i * 15 * RAD) * 15.5, y + Math.sin(i * 15 * RAD) * 15.5, "#3a4248", 1); poly(g, [[x + 2, y + 16], [x + 15, y - 13], [x + 20, y - 11], [x + 7, y + 18], [x + 2, y + 21]], "#f0b72c", "#5b430a", 1); line(g, x - 9, y + 3, x + 6, y - 6, "#c01c8c", 2); };
  function sat(g, x, y, k) { g.save(); g.translate(x, y); g.scale(k, k); [-1, 1].forEach(function (d) { g.fillStyle = "#8fc3dc"; g.fillRect(d > 0 ? 10 : -30, -12, 20, 24); g.strokeStyle = "#1b3a4a"; g.lineWidth = 1; for (var i = 0; i <= 4; i++) line(g, (d > 0 ? 10 : -30) + i * 5, -12, (d > 0 ? 10 : -30) + i * 5, 12, "#1b3a4a", 1); line(g, d > 0 ? 10 : -30, 0, d > 0 ? 30 : -10, 0, "#1b3a4a", 1); line(g, d * 6, 0, d * 10, 0, "#cfd5d9", 2.4); }); rr(g, -7, -13, 14, 22, 5); g.fillStyle = grad(g, -13, 9, ["#ffd84a", "#d98c10"]); g.fill(); g.strokeStyle = "#5b3a06"; g.stroke(); [-4, 0, 4].forEach(function (d) { line(g, d, 9, d, 17, "#e8eef0", 1.8); }); g.restore(); }
  I.gps = function (g, x, y) { sat(g, x, y, 1); }; I.raim = function (g, x, y) { sat(g, x - 9, y - 7, 0.72); K.sym(g, { k: "V", t: "VORTAC" }, x + 20, y + 11, 11); };
  I.sched = function (g, x, y) { g.save(); g.translate(x, y); g.rotate(0.1); g.fillStyle = "#2f8f4a"; g.fillRect(-11, -14, 28, 36); g.fillStyle = "#f4f5f3"; g.fillRect(-15, -18, 28, 36); g.strokeStyle = "#5c666d"; g.lineWidth = 1; g.strokeRect(-15, -18, 28, 36); for (var i = 0; i < 6; i++) line(g, -12 + i * 4.4, -21, -12 + i * 4.4, -15, "#3a3f43", 1.4); dial(g, -1, 2, 10); line(g, -1, 2, -4, -4, "#b01616", 1.4); line(g, -1, 2, 4, 0, "#111", 1.6); g.restore(); };
  I.logs = function (g, x, y) { g.fillStyle = "#3b4146"; poly(g, [[x - 19, y - 18], [x + 2, y - 18], [x + 8, y - 12], [x + 8, y + 14], [x - 19, y + 14]], "#3b4146", "#aab2b8", 1.2); for (var i = 0; i < 5; i++) { g.fillStyle = "#d29a2a"; g.fillRect(x - 15 + i * 4.4, y - 15, 2.6, 7); } g.save(); g.translate(x + 8, y + 5); g.rotate(-0.12); g.fillStyle = "#f4f5f3"; g.fillRect(-11, -14, 23, 29); g.strokeStyle = "#5c666d"; g.strokeRect(-11, -14, 23, 29); g.restore(); };
  I.pulse = function (g, x, y) { g.lineWidth = 2; g.lineJoin = "round"; g.strokeStyle = "#35e02c"; g.beginPath(); [[-34, 6], [-26, 6], [-21, -14], [-14, 16], [-8, -10], [-4, 4], [4, 4]].forEach(function (p, i) { if (i) g.lineTo(x + p[0], y + p[1]); else g.moveTo(x + p[0], y + p[1]); }); g.stroke(); g.strokeStyle = "#1f8a1a"; g.beginPath(); [[4, 4], [11, 4], [16, -14], [22, 16], [28, -6], [34, 5]].forEach(function (p, i) { if (i) g.lineTo(x + p[0], y + p[1]); else g.moveTo(x + p[0], y + p[1]); }); g.stroke(); circ(g, x + 4, y + 4, 2.4, "#7dff6e"); };
  I.adsb = function (g, x, y) { rr(g, x - 12, y - 14, 42, 28, 3); g.fillStyle = grad(g, y - 14, y + 14, ["#f1f3f4", "#a4abb0", "#70777c"]); g.fill(); g.strokeStyle = "#2f363b"; g.lineWidth = 1; g.stroke(); for (var i = 0; i < 7; i++) line(g, x - 6 + i * 5, y - 12, x - 6 + i * 5, y + 12, "#4b5358", 1.6); g.strokeStyle = "#c9cfd3"; g.lineWidth = 3.4; g.beginPath(); g.moveTo(x - 12, y); g.bezierCurveTo(x - 28, y, x - 18, y - 16, x - 32, y - 12); g.stroke(); };
  I.setup = function (g, x, y) { wrench(g, x + 12, y); rr(g, x - 4, y - 8, 34, 22, 3); g.fillStyle = "#12181c"; g.fill(); g.strokeStyle = "#9aa3a9"; g.lineWidth = 1.4; g.stroke(); g.fillStyle = CY; g.fillRect(x + 1, y - 3, 24, 3); g.fillStyle = "#4b5358"; g.fillRect(x + 1, y + 4, 24, 5); circ(g, x + 13, y + 6.5, 3.4, "#dfe4e7"); };
  I.short = function (g, x, y) { g.fillStyle = "#1a1f22"; rr(g, x - 14, y - 8, 48, 18, 2); g.fill(); g.strokeStyle = "#8f979d"; g.lineWidth = 1.2; g.stroke(); g.fillStyle = CY; g.fillRect(x + 1, y + 1, 14, 4); circ(g, x + 28, y + 1, 4, "#c3c9ce"); wrench(g, x, y); };
  I.alerts = function (g, x, y) { g.save(); g.translate(x + 10, y); g.scale(0.85, 0.85); I.airsp(g, 0, -4); g.restore(); wrench(g, x, y); };
  I.units = function (g, x, y) { dial(g, x + 9, y - 6, 14); line(g, x + 9, y - 6, x + 15, y - 14, "#e07b00", 2); g.fillStyle = "#c3c9ce"; rr(g, x - 6, y + 4, 20, 15, 3); g.fill(); g.strokeStyle = "#4b5358"; g.lineWidth = 1; g.stroke(); line(g, x - 3, y + 7, x + 11, y + 16, "#6a7277", 1.4); line(g, x + 11, y + 7, x - 3, y + 16, "#6a7277", 1.4); line(g, x + 24, y - 2, x + 24, y + 14, "#7cc7ee", 4); circ(g, x + 24, y + 15, 4.4, "#1f7fd0"); wrench(g, x, y); };
  I.light = function (g, x, y) { [["#0000ff", -13], ["#00ffff", -3], ["#ff00ff", 7]].forEach(function (c) { g.fillStyle = c[0]; g.fillRect(x - 7, y + c[1], 38, 10.4); }); g.strokeStyle = "#5d656b"; g.lineWidth = 2; g.strokeRect(x - 7, y - 13, 38, 30.4); wrench(g, x, y); };
  I.blue = function (g, x, y) { for (var i = 1; i < 4; i++) { g.strokeStyle = "#2f9fe0"; g.lineWidth = 3; g.beginPath(); g.arc(x + 2, y + 2, 7 * i, -0.8, 0.8); g.stroke(); } circ(g, x + 2, y + 2, 3, "#2f9fe0"); wrench(g, x, y); };
  I.sbas = function (g, x, y) { sat(g, x + 8, y - 11, 0.48); line(g, x + 3, y - 6, x - 14, y + 11, "#2f9fd0", 1.8); line(g, x + 9, y - 2, x + 14, y + 8, "#2f9fd0", 1.8); g.fillStyle = "#e6eaec"; g.beginPath(); g.arc(x - 17, y + 8, 8, 0.3, 3.5); g.closePath(); g.fill(); line(g, x - 17, y + 12, x - 20, y + 20, "#e6eaec", 2.4); K.plane(g, x + 17, y + 12, 60, 0.5, 1); };
  function icons(l) { return function (g, A, s, pg, h) { stone(g); l.forEach(function (k, n) { var x = 86.5 + (n % 5) * 100.2, y = n < 5 ? 5 : 110.5, q = k[1].split("|").length > 1; key(g, s, h, k[2] ? null : "gp-u~" + k[0], x, y, 94, 99, { t: k[1], i: I[k[3] || k[0]], iy: q ? 31 : 38, h: 16.5, ib: q ? 14 : 18, dim: !!k[2] }); }); }; }
  function small(p, k) { return function (g, x, y) { g.save(); g.translate(x - 3, y); g.scale(k || 0.42, k || 0.42); I[p](g, 0, 0); g.restore(); }; }

  /* ---------------- Utilities ---------------- */
  PG.util = { tab: K.tab("Utilities", function (g, x, y) { g.save(); g.translate(x - 1, y); g.scale(0.42, 0.42); I.util(g, 0, 0); g.restore(); }), draw: icons([["vcalc", "VCALC"], ["clock", "Clock /|Timers"], ["fuel", "Fuel|Planning"], ["e6b", "DALT/TAS/|Winds"], ["raim", "RAIM|Prediction"], ["sched", "Scheduled|Messages"], ["logs", "Logs"]]) };

  // The clock and the timers (p. 91; the page as in the GTN's guide, p. 443)
  PG.timers = {
    tab: K.tab("Clock / Timers", small("clock"), 16.5), right: function (s, pg) { return [null, null, ["gp-tother", pg.trip ? "Clock / GEN|Timer" : "Trip / DEP|Timers"]]; },
    draw: function (g, A, s, pg, h) {
      var q = s.tm, c; stone(g);
      if (!pg.trip) {
        frame(g, 92, 10, 486, 194); box(g, s, h, "gp-tdir", 102, 20, 126, 84, "Direction", q.up ? "Up" : "Down"); key(g, s, h, "gp-trun", 238, 20, 108, 84, { t: q.run ? "Stop" : "Start", h: 23 }); box(g, s, h, "gp-tpre", 102, 111, 126, 84, "Preset", hms(q.pre), "", { vh: 22 }); key(g, s, h, "gp-tzero", 238, 111, 108, 84, { t: q.up ? "Reset|Timer" : "Preset|Timer", h: 22 });
        T(g, "Generic Timer", 462, 38, 20, LB, "center"); T(g, hms(Math.abs(q.v)), 462, 72, 36, q.v < 0 && Math.floor(A.t * 2) % 2 ? AM : WH, "center"); line(g, 366, 104, 560, 104, "#4b5156", 1.4); c = clk(A, 0, true); T(g, "Clock", 462, 130, 20, LB, "center"); N(g, c[0], c[1], 462, 164, 31, WH, "center", 0, 0.62); return;
      }
      [["tr", "Trip Timer", hms(q.tr), "", "Reset|Timer", 7], ["dep", "Departure Time", q.dep === null ? "__:__" : K.clk(A, q.dep - A.clock)[0], K.clk(A, 0)[1], "Reset|Time", 111]].forEach(function (e) {
        frame(g, 92, e[5], 486, 97); box(g, s, h, "gp-tcrit~" + e[0], 101, e[5] + 9, 130, 79, "Criteria", q[e[0] + "c"] ? "In Air" : "Power On"); key(g, s, h, "gp-tnew~" + e[0], 241, e[5] + 9, 105, 79, { t: e[4], h: 21 }); T(g, e[1], 462, e[5] + 25, 20, LB, "center"); if (e[3]) N(g, e[2], e[3], 462, e[5] + 60, 33, WH, "center", 0, 0.66); else T(g, e[2], 462, e[5] + 60, 34, WH, "center");
      });
    }
  };

  // Fuel planning (p. 213). Gallons inside; shown in the unit of System > Units
  var LIQ = { GAL: [1, "GAL"], IG: [0.832674, "IG"], KG: [2.7216, "KG"], LT: [3.785412, "LT"], LB: [6, "LB"] };
  function liq(v) { return (v * LIQ[K.un().fuel][0]).toFixed(1); } function lu() { return LIQ[K.un().fuel][1]; }
  function fuelLegs(A, s) {                                                       // the legs to choose from: [from, to, miles]
    var f = s.fu, l = f.plan < 0 ? s.fpl : s.cat[f.plan] || [], r = [], i, on = s.dto ? l.indexOf(s.dto.w) : s.leg, me = own(A); if (f.plan < 0) { var n = nav(A); if (!n) return r; if (on < 0) return [["P.POS", n.w.id, n.dis]]; r.push(["P.POS", l[on].id, gc(me, l[on]).d]); i = on + 1; } else i = 1;
    for (; i < l.length; i++) r.push([l[i - 1].id, l[i].id, gc(l[i - 1], l[i]).d]); return r;
  }
  function fuelWay(A, s) {                                                        // what's asked for: [from, to, miles, is it the whole way?]
    var f = s.fu, a; if (!f.fpl) { a = f.pp ? own(A) : f.from; return f.to && a ? [f.pp ? "P.POS" : f.from.id, f.to.id, gc(a, f.to).d] : null; }
    var l = fuelLegs(A, s), i; if (!l.length) return null; if (f.leg >= 0 && f.leg < l.length) return l[f.leg]; a = 0; for (i = 0; i < l.length; i++) a += l[i][2]; return [l[0][0], l[l.length - 1][1], a, true];
  }
  function ways(A, s) { var l = fuelLegs(A, s), r = l.length > 1 ? [-1] : [0]; if (l.length > 1) l.forEach(function (q, i) { r.push(i); }); return r; }
  PG.fuel = {
    tab: K.tab("Fuel Planning", small("fuel"), 16.5),
    draw: function (g, A, s, pg, h) {
      var f = s.fu, me = own(A), x = X0, w = fuelWay(A, s), sp = f.sens ? me.gs : f.gs; stone(g);
      if (!f.fpl) {
        key(g, s, h, "gp-fpp", x + 5, 5, 93, 65, { t: "P.POS", h: 19, tog: f.pp }); if (f.pp) { T(g, "From", x + 201, 18, 19, LB, "center"); T(g, K.ll(me.la, "N", "S", 2), x + 201, 41, 17.5, WH, "center"); T(g, K.ll(me.lo, "E", "W", 3), x + 201, 60, 17.5, WH, "center"); } else box(g, s, h, "gp-ffrom", x + 105, 5, 192, 65, "From", f.from ? f.from.id : "______");
        box(g, s, h, "gp-fto", x + 308, 5, 192, 65, "To", f.to ? f.to.id : "______");
      } else { box(g, s, h, "gp-fplan", x + 4, 5, 161, 65, "Flight Plan", f.plan < 0 ? "Active FPL" : s.cat[f.plan] ? s.cat[f.plan][0].id + " / " + s.cat[f.plan].slice(-1)[0].id : "______"); box(g, s, h, "gp-fleg", x + 172, 5, 329, 65, "Leg", w ? w[0] + " \u2192 " + w[1] + (w[3] ? " (CUM)" : "") : "______"); }
      box(g, s, h, "gp-fmode", x + 4, 73, 161, 68, "Mode", f.fpl ? "Flight Plan" : "Point to Point"); box(g, s, h, "gp-ffob", x + 172, 73, 161, 68, "Fuel on Board", A.gnx.fob ? liq(A.gnx.fob) : "___", lu()); box(g, s, h, "gp-fflow", x + 340, 73, 161, 68, "Fuel Flow", A.gnx.flow ? liq(A.gnx.flow) : "___._", lu() + "/HR");
      key(g, s, h, "gp-fsens", x + 4, 145, 161, 67, { t: "Use Sensor Data", h: 18.5, tog: f.sens }); if (f.sens) { T(g, "Ground Speed", x + 252, 160, 19, LB, "center"); N(g, kt(me.gs), "KT", x + 252, 191, 23, WH, "center"); } else box(g, s, h, "gp-fgs", x + 172, 145, 161, 67, "Ground Speed", sp === null ? "___" : kt(sp), "KT"); key(g, s, h, "gp-fgo", x + 340, 145, 161, 67, { t: "Compute", h: 23, dim: !w });
    }
  };
  PG.fuelout = {
    tab: K.tab("Computed Fuel", null, 18),
    draw: function (g, A, s, pg, h) {
      var f = s.fu, w = fuelWay(A, s), sp = f.sens ? own(A).gs : f.gs || 0, fl = A.gnx.flow, fb = A.gnx.fob, ok = w && sp > 0 && fl > 0, req = ok ? w[2] / sp * fl : 0, l = f.fpl ? ways(A, s) : [0], i = Math.max(0, l.indexOf(f.leg)), x = X0; black(g); T(g, "FOR PLANNING PURPOSES ONLY", 335, 18, 19, LB, "center"); line(g, x + 10, 29, x + 494, 29, "#7c8187", 1.2);
      key(g, s, h, "gp-fstep~-1", x + 4, 32, 80, 62, { t: "Prev", h: 22, dim: i < 1 }); key(g, s, h, "gp-fstep~1", x + 425, 32, 78, 62, { t: "Next", h: 22, dim: i >= l.length - 1 }); T(g, "From", x + 170, 44, 19, LB, "center"); T(g, w ? w[0] : "______", x + 170, 75, 23, WH, "center"); T(g, w && w[3] ? "To (CUM)" : "To", x + 338, 44, 19, LB, "center"); T(g, w ? w[1] : "______", x + 338, 75, 23, WH, "center");
      line(g, x + 170, 97, x + 170, 211, "#7c8187", 1.2); line(g, x + 338, 97, x + 338, 211, "#7c8187", 1.2);
      [["Fuel Req for Leg", ok ? liq(req) : "___._", lu()], ["Fuel after Leg", ok ? liq(fb - req) : "___._", lu()], ["RSV after Leg", ok ? (fb < req ? "\u2013" : "") + hms(Math.abs(fb - req) / fl * 3600) : "__:__:__", ""], ["Range", ok ? mi(fb / fl * sp) : "____", "NM"], ["Efficiency", ok ? (sp / fl * (K.un().sm ? SM : 1) / LIQ[K.un().fuel][0]).toFixed(1) : "__._", unit("NM") + "/" + lu()], ["Endurance", fl > 0 ? hms(fb / fl * 3600) : "__:__:__", ""]].forEach(function (q, n) { var cx = x + [86, 254, 420][n % 3], y = n < 3 ? 107 : 169, bad = ok && fb < req && (n === 1 || n === 2); T(g, q[0], cx, y, 18.5, LB, "center"); if (q[2]) N(g, q[1], q[2], cx, y + 26, 23, bad ? AM : WH, "center", 0, 0.7); else T(g, q[1], cx, y + 26, 23, bad ? AM : WH, "center"); });
    }
  };

  // Density altitude, true airspeed and wind (p. 217)
  function air(d) {
    var r = {}, p = d.pa !== undefined ? d.pa : d.alt === null ? null : d.alt + 145442.156 * (1 - Math.pow(d.baro / 29.92126, 0.190263)), del, m, t; if (p === null || p === undefined || d.tat === null) return r; del = Math.pow(1 - 6.87559e-6 * p, 5.25588);
    m = d.cas === null ? 0 : Math.sqrt(5 * (Math.pow((Math.pow(1 + 0.2 * Math.pow(d.cas / 661.4788, 2), 3.5) - 1) / del + 1, 2 / 7) - 1)); t = (d.tat + 273.15) / (1 + 0.2 * m * m); r.da = 145442.156 * (1 - Math.pow(del / (t / 288.15), 0.234969)); if (d.cas === null) return r; r.tas = 38.96785 * Math.sqrt(t) * m;
    if (d.hdg === null || d.trk === null || d.gs === null) return r; var e = r.tas * Math.sin(d.hdg * RAD) - d.gs * Math.sin(d.trk * RAD), n = r.tas * Math.cos(d.hdg * RAD) - d.gs * Math.cos(d.trk * RAD); r.ws = Math.hypot(e, n); r.wd = mod(Math.atan2(e, n) / RAD, 360); r.hw = r.ws * Math.cos((r.wd - d.trk) * RAD); return r;      // (e, n: where the wind comes from)
  }
  function airIn(A, s) { var d = copy(s.da), me = own(A); if (d.sens) { d.pa = me.alt + (29.92 - (A.baro || 29.92)) * 1000; d.trk = mag(me.trk); d.gs = me.gs; } return d; }
  function deg(c) { return String(Math.round(K.un().temp === "F" ? c * 1.8 + 32 : c)); } function du() { return "\u00b0" + K.un().temp; }
  PG.e6b = {
    tab: K.tab("DALT/TAS/Winds", small("e6b"), 15),
    draw: function (g, A, s, pg, h) {
      var d = airIn(A, s), x = X0, no = "___"; stone(g);
      if (d.sens) { fact(g, x + 84, 18, "Pressure ALT", String(Math.round(d.pa / 10) * 10), "FT"); fact(g, x + 420, 89, "TRK", d3(d.trk)); fact(g, x + 252, 160, "Ground Speed", kt(d.gs), "KT"); } else { box(g, s, h, "gp-d~alt", x + 4, 5, 161, 65, "Indicated ALT", d.alt === null ? "_____" : String(d.alt), "FT"); box(g, s, h, "gp-d~baro", x + 172, 5, 161, 65, "BARO", d.baro.toFixed(2), "IN"); box(g, s, h, "gp-d~trk", x + 340, 73, 161, 68, "TRK", d.trk === null ? no + "\u00b0" : d3(d.trk)); box(g, s, h, "gp-d~gs", x + 172, 145, 161, 67, "Ground Speed", d.gs === null ? no : kt(d.gs), "KT"); }
      box(g, s, h, "gp-d~cas", x + 340, 5, 161, 65, "CAS", d.cas === null ? no : kt(d.cas), "KT"); box(g, s, h, "gp-d~tat", x + 4, 73, 161, 68, "TAT", d.tat === null ? no : deg(d.tat), du()); box(g, s, h, "gp-d~hdg", x + 172, 73, 161, 68, "HDG", d.hdg === null ? no + "\u00b0" : d3(d.hdg));
      key(g, s, h, "gp-dsens", x + 4, 145, 161, 67, { t: "Use Sensor Data", h: 18.5, tog: !!d.sens }); key(g, s, h, "gp-dgo", x + 340, 145, 161, 67, { t: "Compute", h: 23 });
    }
  };
  function fact(g, x, y, t, v, u) { T(g, t, x, y, 19, LB, "center"); if (u) N(g, v, u, x, y + 31, 23, WH, "center"); else T(g, v, x, y + 31, 23, WH, "center"); }
  PG.e6bout = {
    tab: K.tab("Computed Data", null, 18),
    draw: function (g, A, s) {
      var r = air(airIn(A, s)), x = X0, w = r.ws !== undefined; black(g); T(g, "FOR PLANNING PURPOSES ONLY", 335, 16, 19, LB, "center"); line(g, x + 10, 27, x + 494, 27, "#7c8187", 1.2); line(g, x + 254, 32, x + 254, 149, "#7c8187", 1.2);
      fact(g, x + 127, 43, "Density ALT", r.da === undefined ? "_____" : String(Math.round(r.da / 10) * 10), "FT"); fact(g, x + 379, 43, "TAS", r.tas === undefined ? "___" : kt(r.tas), "KT"); fact(g, x + 127, 104, "Wind Direction", w && r.ws >= 0.5 ? d3(Math.round(r.wd) || 360) : "___\u00b0"); fact(g, x + 379, 104, "Wind Speed", w ? kt(r.ws) : "___", "KT"); fact(g, 335, 166, w && r.hw < -0.5 ? "Tail Wind Component" : "Head Wind Component", w ? kt(Math.abs(r.hw)) : "___", "KT");
    }
  };

  // RAIM prediction (p. 220; the page as in the GTN's guide, p. 445)
  var MON = "JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC".split(" ");
  function date(s) { var d = s.ra2.date; return d.slice(2, 4) + "-" + MON[+d.slice(0, 2) - 1] + "-" + d.slice(4); }
  PG.raim = {
    tab: K.tab("RAIM Prediction", small("gps", 0.4), 15),
    draw: function (g, A, s, pg, h) {
      var q = s.ra2, u = A.t - q.t < 4; stone(g); if (q.w) K.wkey(g, s, h, "gp-rwpt", q.w, 95, 5, 230, 66, CY); else box(g, s, h, "gp-rwpt", 95, 5, 230, 66, "Waypoint", "______"); box(g, s, h, "gp-rdate", 95, 75, 230, 66, "Arrival Date", date(s)); box(g, s, h, "gp-rtime", 95, 145, 230, 66, "Arrival Time", two(q.time / 3600) + ":" + two(q.time / 60 % 60), "LCL"); line(g, 338, 20, 338, 195, "#7c8187", 1.2);
      rr(g, 352, 36, 224, 150, 8); g.fillStyle = "#020303"; g.fill(); g.strokeStyle = "#8d959b"; g.lineWidth = 1.4; g.stroke(); g.fillStyle = "#23252e"; g.fillRect(372, 27, wide(g, "RAIM Status", 18) + 12, 18); T(g, "RAIM Status", 378, 36, 18, LB); key(g, s, h, "gp-rgo", 364, 54, 200, 68, { t: "Compute RAIM", h: 21 });
      T(g, !q.on ? "" : !q.w ? "______" : u ? "Computing" : "RAIM Available", 464, 154, 22, u || !q.w ? WH : GN, "center");
    }
  };

  // Reminders (p. 96; making one as in the GTN's guide, p. 461)
  PG.sched = {
    tab: K.tab("Scheduled MSG", small("sched", 0.44), 15.5), hint: function () { return ["roll"]; }, knob: function (A, s, pg, d) { var l = s.ui && s.ui.list; if (l && l.pg === pg) pg.sc = clamp(pg.sc + d * l.row, 0, l.max); },
    draw: function (g, A, s, pg, h) {
      var L = s.sch.slice().sort(function (a, b) { return a.done - b.done; }); s.ui.sch = L; stone(g);
      list(g, s, h, pg, X0 + 3, 1, 496, 213, 71, L.length + 1, function (i, y, m) { if (i === L.length) { key(g, s, m, "gp-snew", 86, y + 1, 493, 67, { t: "Create Scheduled Message", h: 23 }); return; } var q = L[i]; key(g, s, m, "gp-sopt~" + i, 86, y + 1, 362, 67, { t: "Message", v: q.txt, h: 19 }); rr(g, 450, y + 1, 129, 67, 5); g.fillStyle = "#050607"; g.fill(); g.strokeStyle = "#565d63"; g.lineWidth = 1.2; g.stroke(); T(g, q.type === "Event" ? "Time" : "Remaining", 514, y + 21, 19, WH, "center"); T(g, q.type === "Event" ? two(q.at / 3600) + ":" + two(q.at / 60 % 60) : hms(q.left), 514, y + 47, 21, WH, "center"); });
    }
  };
  PG.snew = {
    tab: function (s, pg) { return [pg.old ? "Edit Message" : "Create Message", null, 17]; }, left: function () { return [null, null, ["gp-back", "Cancel", "cancel"]]; }, right: function (s, pg) { return [null, null, ["gp-sok", "Enter", "enter", !pg.q.txt || (pg.q.type !== "Event" && !pg.q.sec)]]; }, push: function (A) { K.act(A, "gp-sok"); },
    draw: function (g, A, s, pg, h) {
      var q = pg.q; black(g); box(g, s, h, "gp-stxt", 92, 10, 336, 84, "Message", q.txt || "__________"); box(g, s, h, "gp-stype", 440, 10, 138, 84, "Type", q.type); line(g, 509, 94, 509, 108, "#6f767b", 1.4); frame(g, 92, 108, 486, 98);
      if (q.type === "Event") { box(g, s, h, "gp-sat", 235, 118, 200, 78, "Time", two(q.at / 3600) + ":" + two(q.at / 60 % 60), "LCL"); } else box(g, s, h, "gp-ssec", 235, 118, 200, 78, "Timer", hms(q.sec));
    }
  };
  PG.sopt = { tab: K.tab("Message Options", null, 16), draw: function (g, A, s, pg, h) { menu(g, s, h, pg, [["Edit", "gp-sedit"], ["Reset|Timer", "gp-sreset", null, null, pg.q.type === "Event"], ["Delete", "gp-sdel"]], 3); } };

  // The vertical calculator (p. 211; the page as in the GTN's guide, p. 438). Height at the target, and how fast down from here
  function vc(A, s) {
    var q = s.vc, n = nav(A), me = own(A), P = s.fpl, r = { st: "", vs: null }, w, i, k, d; if (!n) { r.st = "No active flight plan"; return r; } k = n.d ? P.indexOf(n.w) : s.leg; w = q.w && P.indexOf(q.w) >= k && k >= 0 ? q.w : k >= 0 && P.length ? P[P.length - 1] : n.w; r.w = w; r.last = k < 0 || w === P[P.length - 1];
    r.air = w.k === "A"; r.alt = q.alt + (q.above && r.air ? w.el : 0); d = n.dis; if (k >= 0) for (i = k + 1; i <= P.indexOf(w); i++) d += gc(P[i - 1], P[i]).d; d += q.off * (q.after && !r.last ? 1 : -1); r.d = d; if (me.gs < 35) { r.st = "Ground speed is below 35 " + unit("KT"); return r; } if (n.obs || n.susp) { r.st = "Not available in " + (n.obs ? "OBS" : "SUSP"); return r; }
    var down = me.alt - r.alt; if (down < 100) { r.st = down > -100 ? "At target altitude" : "Below target altitude"; return r; } if (d <= 0) { r.st = "Past the target"; return r; } r.vs = -down / (d / me.gs * 60); r.tod = (d - down / q.vs / 60 * me.gs) / me.gs * 3600; r.st = r.tod > 0 ? "Begin descent in " + took(r.tod) : "Descend to target"; return r;
  }
  PG.vcalc = {
    tab: K.tab("VCALC", small("vcalc", 0.42)), left: function () { return [["gp-go~vmenu", "Menu", "menu"], null, ["gp-back", "Back", "back"]]; },
    draw: function (g, A, s, pg, h) {
      var q = s.vc, r = vc(A, s), sm = K.un().sm; stone(g); box(g, s, h, "gp-valt", 88, 5, 158, 68, "Target ALT", String(q.alt), "FT"); box(g, s, h, "gp-vtype", 253, 5, 164, 68, "Altitude Type", q.above && (!r.w || r.air) ? "Above WPT" : "MSL", "", { dim: !!r.w && !r.air }); box(g, s, h, "gp-vvs", 424, 5, 158, 68, "VS Profile", String(q.vs), "FPM");
      box(g, s, h, "gp-voff", 88, 78, 158, 68, "Offset", String(Math.round(q.off * (sm ? SM : 1))), "NM"); key(g, s, h, r.last ? null : "gp-vside", 253, 78, 100, 68, r.last ? { t: "Before", h: 21, c: WH } : { t: q.after ? "After" : "Before", h: 21, c: CY }); if (r.w) K.wkey(g, s, h, "gp-vwpt", r.w, 360, 78, 222, 68, CY); else box(g, s, h, null, 360, 78, 222, 68, "Target Waypoint", "______");
      line(g, 98, 156, 572, 156, "#7c8187", 1.2); T(g, "Status", 98, 172, 18.5, LB); T(g, r.st, 98, 198, 21, WH, "left", 330); T(g, "VS Required", 572, 172, 18.5, LB, "right"); N(g, r.vs === null ? "____" : "\u2013" + Math.round(-r.vs / 10) * 10, "FPM", 572, 198, 22, WH, "right");
    }
  };
  PG.vmenu = { tab: K.tab("VCALC Menu", null, 16), draw: function (g, A, s, pg, h) { menu(g, s, h, pg, [["Restore|Defaults", "gp-vdef"], ["Display|Messages", "gp-vmsg", s.vc.msg]], 3); } };

  // What its keys do
  Object.assign(DO, {
    u: function (A, s, pg, a) { go(s, { clock: "timers", e6b: "e6b" }[a] || a); if (a === "e6b" && s.da.alt === null) { var me = own(A); s.da.alt = Math.round(me.alt / 10) * 10; s.da.tat = Math.round((A.oat - 32) / 1.8); s.da.hdg = s.da.trk = mag(me.trk); } if (a === "raim") { var n = nav(A); if (!s.ra2.w) s.ra2.w = n ? n.w : K.nearApt(A)[0] && K.nearApt(A)[0].w || null; s.ra2.on = false; s.ra2.time = Math.floor(mod(A.clock, 86400) / 60) * 60; } if (a === "fuel" && !s.fu.to) { n = nav(A); if (n) s.fu.to = n.w; } },
    // timers
    tother: function (A, s, pg) { pg.trip = !pg.trip; }, tdir: function (A, s) { var q = s.tm; q.up = !q.up; }, trun: function (A, s) { s.tm.run = !s.tm.run; }, tzero: function (A, s) { var q = s.tm; q.v = q.up ? 0 : q.pre; q.out = false; },
    tpre: function (A, s) { ask(s, "Timer Preset", "h:m:s", s.tm.pre, function (v) { s.tm.pre = v; if (!s.tm.run && !s.tm.up) { s.tm.v = v; s.tm.out = false; } }); },
    tcrit: function (A, s, pg, a) { s.tm[a + "c"] = !s.tm[a + "c"]; if (a === "dep") s.tm.dep = null; }, tnew: function (A, s, pg, a) { if (a === "tr") s.tm.tr = 0; else s.tm.dep = A.clock; },
    // fuel
    fpp: function (A, s) { s.fu.pp = !s.fu.pp; }, fmode: function (A, s) { s.fu.fpl = !s.fu.fpl; s.fu.leg = -1; }, fsens: function (A, s) { s.fu.sens = !s.fu.sens; }, ffrom: function (A, s) { find(s, function (w) { s.fu.from = w; }); }, fto: function (A, s) { find(s, function (w) { s.fu.to = w; }); },
    ffob: function (A, s) { ask(s, "Fuel on Board", "gal", A.gnx.fob * LIQ[K.un().fuel][0], function (v) { A.gnx.fob = v / LIQ[K.un().fuel][0]; }, null, lu()); }, fflow: function (A, s) { ask(s, "Fuel Flow", "gph", A.gnx.flow * LIQ[K.un().fuel][0], function (v) { A.gnx.flow = v / LIQ[K.un().fuel][0]; }, null, lu() + "/HR"); }, fgs: function (A, s) { ask(s, "Ground Speed", "kt", shown(s.fu.gs), function (v) { s.fu.gs = v; }); },
    fplan: function (A, s) { pick(s, "Flight Plan", [["Active FPL", -1]].concat(s.cat.map(function (l, i) { return [l[0].id + " /|" + l[l.length - 1].id, i]; })).slice(0, 12), s.fu.plan, function (v) { s.fu.plan = v; s.fu.leg = -1; }); },
    fleg: function (A, s) { var l = fuelLegs(A, s); if (!l.length) return; pick(s, "Leg", ways(A, s).slice(0, 18).map(function (i) { return [i < 0 ? "Cumulative" : l[i][0] + "|\u2192 " + l[i][1], i]; }), s.fu.leg, function (v) { s.fu.leg = v; }); },
    fgo: function (A, s) { go(s, "fuelout"); }, fstep: function (A, s, pg, a) { var l = ways(A, s), i = Math.max(0, l.indexOf(s.fu.leg)) + +a; if (l[i] !== undefined) s.fu.leg = l[i]; },
    // air data
    dsens: function (A, s) { s.da.sens = !s.da.sens; }, dgo: function (A, s) { go(s, "e6bout"); },
    d: function (A, s, pg, a) {
      var q = s.da, F = K.un().temp === "F"; if (a === "tat") { ask(s, "TAT", "deg", q.tat === null ? 0 : F ? Math.round(q.tat * 1.8 + 32) : q.tat, function (v) { q.tat = F ? (v - 32) / 1.8 : v; }, null, du()); return; }
      ask(s, { alt: "Indicated ALT", baro: "BARO", cas: "CAS", trk: "TRK", hdg: "HDG", gs: "Ground Speed" }[a], { alt: "ft", baro: "baro", trk: "crs", hdg: "crs" }[a] || "kt", a === "cas" || a === "gs" ? shown(q[a]) : q[a] || (a === "baro" ? 29.92 : 0), function (v) { q[a] = v; }, a === "baro" ? function (v) { return v < 27 || v > 32 ? "BARO goes from 27.00 to 32.00 IN." : ""; } : null);
    },
    // RAIM
    rwpt: function (A, s) { find(s, function (w) { s.ra2.w = w; s.ra2.on = false; }); }, rdate: function (A, s) { ask(s, "Arrival Date", "date", s.ra2.date, function (v) { s.ra2.date = v; s.ra2.on = false; }, function (v) { return +v.slice(0, 2) < 1 || +v.slice(0, 2) > 12 || +v.slice(2, 4) < 1 || +v.slice(2, 4) > 31 ? "That isn't a date." : ""; }); }, rtime: function (A, s) { ask(s, "Arrival Time", "h:m", s.ra2.time, function (v) { s.ra2.time = v; s.ra2.on = false; }, null, "LCL"); top(s).u = "LCL"; }, rgo: function (A, s) { s.ra2.on = true; s.ra2.t = A.t; },
    // reminders
    snew: function (A, s) { go(s, "snew", { q: { txt: "", type: "One Time", sec: 0, left: 0, at: Math.floor(mod(A.clock, 86400) / 60) * 60, done: false } }); }, stxt: function (A, s, pg) { go(s, "kb", { use2: "msg", label: "Message", txt: pg.q.txt, up: !pg.q.txt, done: function (t) { pg.q.txt = t; } }); },
    stype: function (A, s, pg) { pick(s, "Type", [["One Time", "One Time"], ["Periodic", "Periodic"], ["Event", "Event"]], pg.q.type, function (v) { pg.q.type = v; }); }, ssec: function (A, s, pg) { ask(s, "Timer", "h:m:s", pg.q.sec, function (v) { pg.q.sec = v; }); }, sat: function (A, s, pg) { ask(s, "Time", "h:m", pg.q.at, function (v) { pg.q.at = v; }); top(s).u = "LCL"; },
    sok: function (A, s, pg) { var q = pg.q; if (!q.txt || (q.type !== "Event" && !q.sec)) return; q.left = q.sec; q.done = false; q.last = A.clock; if (pg.old) { Object.assign(pg.old, q); drop(s, pg.old); } else s.sch.push(q); s.st.pop(); if (top(s).p === "sopt") s.st.pop(); },
    sopt: function (A, s, pg, a) { go(s, "sopt", { q: s.ui.sch[+a] }); }, sedit: function (A, s, pg) { go(s, "snew", { old: pg.q, q: copy(pg.q) }); }, sreset: function (A, s, pg) { pg.q.left = pg.q.sec; pg.q.done = false; drop(s, pg.q); s.st.pop(); }, sdel: function (A, s, pg) { say(s, "Delete Message", "Delete \u201c" + pg.q.txt + "\u201d?", function () { s.sch = s.sch.filter(function (q) { return q !== pg.q; }); drop(s, pg.q); s.st.pop(); }); },
    // vertical calculator
    valt: function (A, s) { ask(s, "Target ALT", "len", s.vc.alt, function (v) { s.vc.alt = v; }); }, vtype: function (A, s) { s.vc.above = !s.vc.above; }, vvs: function (A, s) { ask(s, "VS Profile", "fpm", s.vc.vs, function (v) { s.vc.vs = v; }, function (v) { return v < 100 ? "The VS profile starts at 100 FPM." : ""; }); }, voff: function (A, s) { ask(s, "Offset", "nm0", s.vc.off * (K.un().sm ? SM : 1), function (v) { s.vc.off = v; }); }, vside: function (A, s) { s.vc.after = !s.vc.after; },
    vwpt: function (A, s) { var n = nav(A), i = n ? s.fpl.indexOf(n.w) : -1, l = (i < 0 ? n ? [n.w] : [] : s.fpl.slice(i)).filter(function (w) { return w.k !== "C"; }); if (l.length) pick(s, "Target Waypoint", l.slice(0, 18).map(function (w) { return [w.id, w]; }), vc(A, s).w, function (v) { s.vc.w = v; }); }, vdef: function (A, s) { var w = s.vc.w, m = s.vc.msg; s.vc = VC0(); s.vc.w = w; s.vc.msg = m; s.st.pop(); }, vmsg: function (A, s) { s.vc.msg = !s.vc.msg; }
  });
  function shown(v) { return (v || 0) * (K.un().sm ? SM : 1); }                   // (the number page takes and gives what the unit says)
  function find(s, done) { go(s, "kb", { use: "pick", txt: "", done: done }); }
  function VC0() { return { alt: 1000, above: true, vs: 500, off: 3, after: false, w: null, msg: true }; }

  // Logs (p. 109): there's no card in it, so there's nothing to copy
  PG.logs = { tab: K.tab("Logs", small("logs", 0.4)), draw: function (g, A, s, pg, h) { stone(g); key(g, s, h, null, 128, 24, 200, 88, { t: "WAAS Diagnostic|Log", h: 21, dim: true }); key(g, s, h, null, 342, 24, 200, 88, { t: "ADS\u2013B|Log", h: 21, dim: true }); T(g, "No SD card inserted.", 335, 158, 21, WH, "center"); } };

  /* ---------------- System ---------------- */
  PG.sys = { tab: K.tab("System", function (g, x, y) { g.save(); g.translate(x - 2, y); g.scale(0.36, 0.36); I.sys(g, 0, 0); g.restore(); }), draw: icons([["pulse", "System|Status"], ["gps", "GPS|Status"], ["adsb", "ADS\u2013B|Status"], ["setup", "Setup"], ["short", "Page|Shortcuts"], ["alerts", "Airspace|Alerts"], ["units", "Units"], ["light", "Backlight"], ["blue", "Connext|Setup"]]) };
  function rows(g, x, y, w, l, gap) { l.forEach(function (r, i) { T(g, r[0], x + 12, y + 16 + i * gap, 19, LB); T(g, r[1], x + w - 12, y + 16 + i * gap, 19, r[2] || WH, "right"); }); }
  // (the versions are the ones N388EA's unit shows when it starts. Its serial number isn't known here)
  PG.pulse = {
    tab: K.tab("System Status", small("pulse", 0.5), 16.5),
    draw: function (g, A, s, pg, h) { stone(g); frame(g, 90, 6, 490, 58); rows(g, 90, 6, 490, [["Serial Number:", "_________"], ["System ID:", "_____________"]], 26); frame(g, 90, 70, 490, 76); rows(g, 90, 70, 490, [["Main Software Version:", "3.22"], ["GPS / WAAS Software Version:", "8.2"], ["Transponder Software Version:", "2.80"]], 22); key(g, s, h, "gp-u~dba", 100, 152, 228, 60, { t: "Database Info|Active", h: 20 }); key(g, s, h, "gp-u~dbs", 342, 152, 228, 60, { t: "Database Info|Standby", h: 20 }); }
  };
  PG.dba = {
    tab: K.tab("Active Databases", null, 16.5), hint: function () { return ["roll"]; }, knob: rollIt,
    draw: function (g, A, s, pg, h) { var L = K.AV.dbs(); black(g); list(g, s, h, pg, X0 + 3, 1, 496, 213, 43, L.length, function (i, y) { frame(g, 86, y + 2, 492, 39); T(g, L[i][0], 98, y + 22, 20, LB); T(g, L[i][1], 236, y + 22, 19, WH); if (L[i][2]) T(g, "Expires " + L[i][2], 566, y + 22, 17, WH, "right"); }); }
  };
  PG.dbs = { tab: K.tab("Standby Databases", null, 15.5), draw: function (g) { stone(g); T(g, "No standby databases", 335, 100, 23, WH, "center"); } };
  function rollIt(A, s, pg, d) { var l = s.ui && s.ui.list; if (l && l.pg === pg) pg.sc = clamp(pg.sc + d * l.row, 0, l.max); }

  // The satellites over your head: 31 of them on their six orbits, and the three of the WAAS that stand still. Where each one is on its orbit is made up
  function sky(A) {
    var me = own(A), la = me.la * RAD, lo = me.lo * RAD, t = A.clock, r = [], i, o = [Math.cos(la) * Math.cos(lo) * 6371, Math.cos(la) * Math.sin(lo) * 6371, Math.sin(la) * 6371];
    function see(n, x, y, z, waas) { x -= o[0]; y -= o[1]; z -= o[2]; var e = -Math.sin(lo) * x + Math.cos(lo) * y, no = -Math.sin(la) * Math.cos(lo) * x - Math.sin(la) * Math.sin(lo) * y + Math.cos(la) * z, u = Math.cos(la) * Math.cos(lo) * x + Math.cos(la) * Math.sin(lo) * y + Math.sin(la) * z, el = Math.atan2(u, Math.hypot(e, no)) / RAD; if (el > 1) r.push({ n: n, az: Math.atan2(e, no), el: el, waas: waas, use: el > 7, p: clamp(0.52 + el / 170 + Math.sin(n * 7.7 + t / 97) * 0.09, 0.3, 1) }); }
    for (i = 1; i < 32; i++) { var pl = i % 6, u = (Math.floor(i / 6) * 62 + pl * 27 + (i * 13) % 17) * RAD + t * 2 * Math.PI / 43082, om = pl * 60 * RAD - t * 2 * Math.PI / 86164, c = 26560 * Math.cos(u), s = 26560 * Math.sin(u), q = 55 * RAD; see(i, c * Math.cos(om) - s * Math.cos(q) * Math.sin(om), c * Math.sin(om) + s * Math.cos(q) * Math.cos(om), s * Math.sin(q)); }
    [[44, -117.1], [46, -129], [48, -125]].forEach(function (w) { see(w[0], 42164 * Math.cos(w[1] * RAD), 42164 * Math.sin(w[1] * RAD), 0, true); }); return r;
  }
  K.sky = sky; K.obst = open; K.mast = mast;
  PG.gps = {
    tab: K.tab("GPS Status", small("gps", 0.42), 18), left: function () { return [["gp-u~sbas", "SBAS", "sbas"], null, ["gp-back", "Back", "back"]]; },
    draw: function (g, A, s) {
      var L = sky(A).slice(0, 15), me = own(A), n = nav(A), cx = 152, cy = 72, R = 58, waas = s.waas, D = waas ? "D" : ""; stone(g); rr(g, 86, 2, 136, 138, 5); g.fillStyle = BK; g.fill(); circ(g, cx, cy, R, null, WH, 1.4); circ(g, cx, cy, R / 2, null, WH, 1.4); line(g, 98, 20, 98, 8, WH, 1.6); poly(g, [[98, 4], [94, 11], [102, 11]], WH); T(g, "N", 98, 28, 11, WH, "center");
      L.forEach(function (q) { var d = (90 - q.el) / 90 * R, x = cx + Math.sin(q.az) * d, y = cy - Math.cos(q.az) * d, on = q.use && (!q.waas || waas); rr(g, x - 10.5, y - 7.5, 21, 15, 4); g.fillStyle = on ? "#00f000" : "#3c4043"; g.fill(); T(g, two(q.n), x, y, 13, on ? BK : "#c9ced2", "center"); });
      T(g, "GPS Solution", 232, 13, 17.5, LB); T(g, waas ? "3D DIFF NAV" : "3D NAV", 232, 36, 20.5, WH); T(g, "Position", 232, 66, 17.5, LB); T(g, K.ll(me.la, "N", "S", 2), 232, 89, 20.5, WH); T(g, K.ll(me.lo, "E", "W", 3), 232, 113, 20.5, WH); line(g, 395, 6, 395, 136, "#7c8187", 1.2);
      T(g, "EPU", 408, 13, 17.5, LB); N(g, waas ? "0.00" : "0.01", "NM", 408, 34, 20, WH); T(g, "HDOP", 502, 13, 17.5, LB); T(g, "0.9", 502, 34, 20, WH); T(g, "VFOM", 408, 58, 17.5, LB); N(g, waas ? "10" : "36", "FT", 408, 79, 20, WH); T(g, "HFOM", 502, 58, 17.5, LB); N(g, waas ? "7" : "23", "FT", 502, 79, 20, WH); T(g, "Phase of Flight", 408, 103, 17.5, LB); T(g, n && n.term ? "TERM" : "ENR", 408, 125, 20, GN);
      rr(g, 86, 143, 497, 54, 7); g.fillStyle = BK; g.fill(); g.strokeStyle = "#8d959b"; g.lineWidth = 1.2; g.stroke(); [156, 170, 184].forEach(function (y) { line(g, 88, y, 581, y, "#33383c", 1); });
      for (var i = 0; i < 15; i++) { var q = L[i], x = 104 + i * 33; T(g, q ? two(q.n) : "__", x, 206, 15.5, WH, "center"); if (!q) continue; var on = q.use && (!q.waas || waas), hh = 50 * q.p; g.fillStyle = on ? "#00f000" : "#4c5054"; g.fillRect(x - 12, 195 - hh, 24, hh); if (on && D) T(g, D, x, 188, 12.5, WH, "center"); }
    }
  };
  PG.sbas = { tab: K.tab("SBAS Providers", null, 17), draw: function (g, A, s, pg, h) { stone(g); frame(g, 190, 6, 290, 200); key(g, s, h, "gp-waas", 222, 18, 226, 64, { t: "WAAS", h: 22, tog: !!s.waas }); T(g, "Alaska, Canada, the 48 states and most", 335, 122, 17, LB, "center", 280); T(g, "of Central America", 335, 144, 17, LB, "center"); } };

  PG.adsb = {
    tab: K.tab("ADS\u2013B Status", small("adsb", 0.44), 16.5),
    draw: function (g, A, s, pg, h) { stone(g); frame(g, 90, 10, 490, 72); T(g, "Last Uplink", 212, 27, 19, LB, "center"); N(g, "__", "MIN", 212, 58, 24, WH, "center"); T(g, "GPS Source", 458, 27, 19, LB, "center"); T(g, "Internal", 458, 58, 24, WH, "center"); key(g, s, h, "gp-u~wxst", 100, 98, 228, 104, { t: "FIS\u2013B WX|Status", h: 22 }); key(g, s, h, "gp-u~appst", 342, 98, 228, 104, { t: "Traffic Application|Status", h: 21 }); }
  };
  var WXP = ["NEXRAD CONUS", "NEXRAD Regional", "Lightning", "METAR", "TAF", "City Forecast", "Winds/Temps Aloft", "Cloud Tops", "Turbulence", "Icing", "PIREP", "AIRMET", "G\u2013AIRMET", "SIGMET", "CWA", "TFR", "NOTAM"];
  function table(l) { return function (g, A, s, pg, h) { var L = l(A, s); black(g); list(g, s, h, pg, X0 + 3, 1, 496, 213, 43, L.length, function (i, y) { frame(g, 86, y + 2, 492, 39); T(g, L[i][0], 98, y + 22, 20, LB); T(g, L[i][1], 566, y + 22, 20, L[i][2] || WH, "right"); }); }; }
  PG.wxst = { tab: K.tab("FIS\u2013B Status", null, 17), hint: function () { return ["roll"]; }, knob: rollIt, draw: table(function () { return WXP.map(function (w) { return [w, "No data"]; }); }) };
  PG.appst = { tab: K.tab("Traffic Apps", null, 17), draw: table(function (A) { var on = K.AV.xpdrMode(A) !== "STBY"; return [["AIRB", on ? "On" : "Unavailable to Run", on ? GN : AM], ["SURF", on ? "On" : "Unavailable to Run", on ? GN : AM], ["ATAS", on ? own(A).gnd ? "Available to Run" : "On" : "Unavailable to Run", on ? GN : AM]]; }) };

  var SURF = { ANY: "Any", H: "Hard Only", HS: "Hard/Soft", W: "Water" }, OFFW = function (o) { var a = Math.abs(o) * 60; return (o < 0 ? "\u2013" : "+") + two(a / 60) + ":" + two(a % 60); };
  PG.setup = {
    tab: K.tab("Setup", small("setup", 0.44)), knob: K.paneKnob,
    draw: function (g, A, s, pg, h) { menu(g, s, h, pg, [["CDI Scale", "gp-scdi", s.cdi ? s.cdi.toFixed(2) + " NM" : "Auto"], ["CDI On|Screen", "gp-scdion", !!s.cdion], ["Runway Surface", "gp-ssurf", SURF[s.rw.s]], ["Min RWY Length", "gp-slen", s.rw.len + " FT"], ["Include User|Airports", "gp-susr", !!s.rw.usr], ["External FPL|Crossfill", "gp-sxf", s.xfill !== false], ["Time Format", "gp-sclk", { "24": "24 hour", "12": "12 hour", UTC: "UTC" }[s.clk.f]], ["Local Offset", "gp-soff", OFFW(s.clk.off), null, s.clk.f === "UTC"]], 4); }
  };
  var SHORT = { traf: "Traffic", ter: "Terrain", fisb: "Weather", nrst: "Nearest Airport", fpl: "Flight Plan" };
  PG.short = {
    tab: K.tab("Page Shortcuts", small("short", 0.44), 15.5),
    draw: function (g, A, s, pg, h) { stone(g); frame(g, 92, 14, 150, 88); T(g, "Slot 1", 167, 34, 19, LB, "center"); T(g, "Map", 167, 68, 23, WH, "center"); box(g, s, h, "gp-slot~0", 254, 14, 156, 88, "Slot 2", SHORT[s.sl[0]], "", { vh: 21 }); box(g, s, h, "gp-slot~1", 422, 14, 156, 88, "Slot 3", SHORT[s.sl[1]], "", { vh: 21 }); key(g, s, h, "gp-slotdef", 254, 118, 156, 82, { t: "Restore|Defaults", h: 22 }); }
  };
  PG.alerts = {
    tab: K.tab("Airspace Alerts", small("alerts", 0.44), 15), knob: K.paneKnob,
    draw: function (g, A, s, pg, h) { menu(g, s, h, pg, [["Class B/|TMA", "gp-aon~B", !!s.asa.B], ["Class C/|TMA", "gp-aon~C", !!s.asa.C], ["Class D", "gp-aon~D", !!s.asa.D], ["Restricted", "gp-aon~R", !!s.asa.R], ["MOA|(Military)", "gp-aon~M", !!s.asa.M], ["Other", "gp-aon~O", !!s.asa.O], ["Alt Buffer", "gp-abuf", s.asa.buf + " FT"]], 4); }
  };
  var LIQN = [["Gallons", "GAL"], ["Imperial|Gallons", "IG"], ["Kilograms", "KG"], ["Liters", "LT"], ["Pounds", "LB"]];
  PG.units = {
    tab: K.tab("Units", small("units", 0.44)),
    draw: function (g, A, s, pg, h) { var u = s.un; menu(g, s, h, pg, [["Distance/Speed", "gp-ndis", u.sm ? "SM / MPH" : "NM / KT"], ["Fuel", "gp-nfuel", { GAL: "Gallons", IG: "Imp Gallons", KG: "Kilograms", LT: "Liters", LB: "Pounds" }[u.fuel]], ["Temperature", "gp-ntemp", u.temp === "F" ? "Fahrenheit" : "Celsius"], ["NAV Angle", "gp-nnav", { M: "Magnetic (\u00b0)", T: "True (\u00b0T)", U: "User (\u00b0U)" }[u.nav]], ["Magnetic VAR", "gp-nvar", Math.abs(u.user) + "\u00b0" + (u.user < 0 ? "W" : "E"), null, u.nav !== "U"]], 3); }
  };
  PG.light = {
    tab: K.tab("Backlight", small("light", 0.46)), knob: function (A, s, pg, d) { dim(s, d); },
    draw: function (g, A, s, pg, h) {
      stone(g); T(g, "Level", 335, 28, 21, LB, "center"); T(g, clamp(100 + s.bl, 0, 100) + "%", 335, 62, 27, WH, "center"); frame(g, 172, 96, 326, 71); [["gp-bl~-1", 174, -1], ["gp-bl~1", 430, 1]].forEach(function (k) { key(g, s, h, k[0], k[1], 98, 66, 67, {}); var x = k[1] + 33, y = 131, d = k[2]; poly(g, [[x + 19 * d, y], [x + 2 * d, y - 15], [x + 2 * d, y - 6], [x - 18 * d, y - 6], [x - 18 * d, y + 6], [x + 2 * d, y + 6], [x + 2 * d, y + 15]], grad(g, y - 15, y + 15, ["#5fd0f5", "#1583b8"])); });
      T(g, "Manual Offset", 335, 111, 21, LB, "center"); T(g, (s.bl < 0 ? "\u2013" : "+") + Math.abs(s.bl).toFixed(1) + "%", 335, 143, 25, CY, "center"); for (var i = 0; i < 12; i++) { var c = [0, 5, 10, 18, 28, 42, 60, 88, 122, 158, 200, 255][i]; g.fillStyle = "rgb(" + c + "," + c + "," + c + ")"; g.fillRect(X0 + i * 42.4, 180, 43, 35); }
    }
  };
  function dim(s, d) { s.bl = clamp(s.bl + d * 5, -80, 0); }
  function cap(g, x, y, t) { var w = wide(g, t, 17); g.fillStyle = "#23252e"; g.fillRect(x, y - 9, w + 8, 18); T(g, t, x + 4, y, 17, LB); }
  PG.blue = {      // (the page as in Rev. D, p. 57)
    tab: K.tab("Connext", small("blue", 0.46)),
    draw: function (g, A, s, pg, h) { var b = s.bt; stone(g); frame(g, 87, 12, 495, 94); cap(g, 102, 12, "Bluetooth Settings"); box(g, s, h, "gp-bname", 94, 22, 150, 80, "Device Name", b.name, "", { vh: 21 }); key(g, s, h, "gp-bpair", 259, 22, 150, 80, { t: "Paired|Devices", h: 20 }); key(g, s, h, "gp-bon", 424, 22, 150, 80, { t: "Bluetooth|Enabled", h: 20, tog: b.on }); T(g, "Pairing Mode:", 252, 143, 20, LB, "center"); T(g, b.on ? "Enabled" : "Disabled", 252, 180, 23, WH, "center"); frame(g, 333, 118, 166, 94); cap(g, 345, 118, "Features"); key(g, s, h, "gp-bfpl", 341, 128, 150, 80, { t: "Flight Plan|Import", h: 20, tog: b.fpl }); }
  };

  /* ---------------- messages (p. 98; the list is on p. 6-1 and on) ---------------- */
  // s.msgs: { id, t: words, k: [the key's words, its id], q: the reminder it's from, stay: goes away by itself, seen }
  function tell(s, id, t, k, o) { var m = s.msgs.filter(function (q) { return q.id === id; })[0]; if (m) { if (m.t === t || (o && o.quiet)) { m.t = t; m.keep = true; return; } s.msgs.splice(s.msgs.indexOf(m), 1); } m = { id: id, t: t, k: k, seen: top(s).p === "msgs", keep: true }; Object.assign(m, o || {}); s.msgs.unshift(m); }
  MORE.tell = tell;
  MORE.unread = function (s) { return !s.msgs.length ? 0 : s.msgs.some(function (m) { return !m.seen; }) ? 2 : 1; };
  MORE.msg = function (A, s, pg) { if (pg.p === "msgs") K.back(s); else { s.msgs.forEach(function (m) { m.seen = true; }); go(s, "msgs"); } };
  PG.msgs = {
    tab: K.tab("Messages", function (g, x, y) { g.save(); g.translate(x - 2, y); g.scale(0.52, 0.52); I.msg(g, 0, 0); g.restore(); }, 18), hint: function () { return ["roll"]; }, knob: rollIt,
    draw: function (g, A, s, pg, h) { var L = s.msgs; black(g); L.forEach(function (m) { m.seen = true; }); if (!L.length) { T(g, "No messages", 335, 100, 22, WH, "center"); return; } list(g, s, h, pg, X0 + 1, 0, 499, 214, 71.5, L.length, function (i, y, m) { words(g, L[i].t, 86, y + 13, 19, L[i].k ? 338 : 480, 23, WH); if (L[i].k) key(g, s, m, "gp-mkey~" + i, 432, y + 1, 146, 69, { t: L[i].k[0], h: 20.5 }); line(g, 82, y + 71, 580, y + 71, "#565d63", 1); }); }
  };

  /* ---------------- every time it's drawn: the timers run, reminders fall due, messages come and go ---------------- */
  MORE.tick = function (A, s) {
    var dt = s.tt === undefined ? 0 : clamp(A.clock - s.tt, 0, 86400), q = s.tm, me = own(A); s.tt = A.clock; if (!me.gnd || !q.trc) q.tr += dt; if (q.dep === null && (!me.gnd || !q.depc)) q.dep = A.clock;
    if (q.run) { var was = q.v; q.v += q.up ? dt : -dt; if (!q.up && was > 0 && q.v <= 0) tell(s, "timer", "Timer has expired.", ["Timers", "timers"], { once: true }); }
    s.sch.forEach(function (e) {
      if (e.done) return; var due = false; if (e.type === "Event") { due = e.last !== undefined && mod(e.last, 86400) !== mod(A.clock, 86400) && mod(e.at - e.last, 86400) <= mod(A.clock - e.last, 86400) && mod(A.clock - e.last, 86400) < 43200 && mod(e.at - e.last, 86400) > 0; e.last = A.clock; } else { e.left -= dt; due = e.left <= 0; }
      if (!due) return; if (e.type === "Periodic") e.left = Math.max(1, e.sec + e.left % e.sec); else { e.left = 0; e.done = true; } tell(s, "sch" + s.sch.indexOf(e) + e.txt, "SCHEDULED MESSAGE \u2013 " + e.txt + ".", ["Edit|Message", "sch"], { q: e, once: true }); var m = s.msgs[0]; if (m && m.q === e && top(s).p !== "msgs") m.seen = false;
    });
    (s.dto && s.dto.hold ? [s.dto.hold] : []).concat(K.allHolds(s)).forEach(function (o) { if (!o.efcset || o.told) return; var d = mod(A.clock + 21600 - o.efc, 86400); if (o.soon === undefined) o.soon = d > 43200; if (o.soon && d < 43200) { o.told = true; tell(s, "efc", "Holding EFC time has expired.", null, { once: true }); } });
    s.msgs.forEach(function (m) { m.keep = !!m.once; });
    if (s.un.nav === "T") tell(s, "true", "NAV Angles are referenced to True North (\u00b0T).", ["Configure|NAV Angle", "units"]); if (s.un.nav === "U") tell(s, "user", "NAV Angles are referenced to a user set value (\u00b0U).", ["Configure|NAV Angle", "units"]);
    if (s.vc.msg && !me.gnd && nav(A)) { var r = vc(A, s); if (r.tod > 0 && r.tod < 60) tell(s, "tod", "Approaching top of descent."); if (r.alt !== undefined && r.vs !== null && me.alt - r.alt < 400) tell(s, "tgt", "Arriving at VCALC target altitude."); }
    if (!me.gnd) skyAlert(A, s, me); s.msgs = s.msgs.filter(function (m) { return m.keep; });
    if (top(s).p !== "msgs" && s.wasm) s.msgs = s.msgs.filter(function (m) { return !m.once || !m.seen; }); s.wasm = top(s).p === "msgs";      // (the ones that just tell you something are gone once you've read them)
  };
  // Airspace you're in, or will be soon (p. 6-3). In the air only
  var KIND = { B: "B", C: "C", D: "D", R: "R", M: "M", P: "P", A: "O", W: "O", T: "O" };
  function skyAlert(A, s, me) {
    if (s.at !== undefined && A.t - s.at < 2 && A.t >= s.at) { (s.air || []).forEach(function (e) { tell(s, "air" + e[0], e[1], ["Airspace|Info", "air"], { o: e[2], quiet: true }); }); return; } s.at = A.t; s.air = [];
    var u = me.trk * RAD, v = me.gs / 3600; K.airs().forEach(function (o, i) {
      var k = KIND[o.c]; if (!k || (k !== "P" && !s.asa[k]) || me.alt < o.lo - s.asa.buf || me.alt > o.hi + s.asa.buf || o.b[0] > me.x + 40 || o.b[2] < me.x - 40 || o.b[1] > me.y + 40 || o.b[3] < me.y - 40) return; if (K.within(o, me.x, me.y)) { s.air.push([i, "AIRSPACE ALERT \u2013 Inside airspace.", o]); return; }
      var d = K.rim(o, me.x, me.y), t, hit = false; for (t = 15; t <= 600 && !hit; t += 15) hit = K.within(o, me.x + Math.sin(u) * v * t, me.y + Math.cos(u) * v * t); if (hit && d < 4) s.air.push([i, "AIRSPACE ALERT \u2013 Airspace within 4 NM and entry in less than 10 minutes.", o]); else if (hit) s.air.push([i, "AIRSPACE ALERT \u2013 Airspace entry in less than 10 minutes.", o]); else if (d < 4) s.air.push([i, "AIRSPACE ALERT \u2013 Within 4 NM of airspace.", o]);
    });
    s.air = s.air.slice(0, 8); s.air.forEach(function (e) { tell(s, "air" + e[0], e[1], ["Airspace|Info", "air"], { o: e[2], quiet: true }); });
  }

  /* ---------------- the map's corner fields that come from here (p. 119) ---------------- */
  var MSA = null;
  MORE.field = function (A, s, f, n, me) {
    if (f === "Generic Timer") return [hms(Math.abs(s.tm.v)), "", "GEN Timer"]; if (f === "Trip Timer") return [hms(s.tm.tr), "", "Trip Timer"]; if (f === "TKE") return [n ? String(Math.abs(Math.round(mod(me.trk - n.here + 180, 360) - 180))) + "\u00b0" : "___\u00b0", "", "TKE"];
    if (/^OAT/.test(f)) { var c = (A.oat - 32) / 1.8; if (f === "OAT (total)") c += Math.pow(me.gs / 87.4, 2); return [deg(c), du(), f === "OAT (total)" ? "TAT" : "SAT"]; } if (f === "Wind") return ["___\u00b0", "", "Wind"];
    if (f === "VSR" || f === "Time to TOD") { var r = n ? vc(A, s) : { vs: null }; return f === "VSR" ? [r.vs === null ? "____" : "\u2013" + Math.round(-r.vs / 10) * 10, "FPM", "VSR"] : [r.tod > 0 ? took(r.tod) : "__:__", "", "Time to TOD"]; }
    if (f === "MSA") { if (!MSA || Math.hypot(MSA.x - me.x, MSA.y - me.y) > 1 || !MSA.m) { var m = 0, i, j; for (i = -10; i <= 10; i++) for (j = -10; j <= 10; j++) m = Math.max(m, K.height(me.x + i, me.y + j) || 0); open().o.forEach(function (o) { if (Math.abs(o[0] - me.x) < 10 && Math.abs(o[1] - me.y) < 10) m = Math.max(m, o[3]); }); MSA = { x: me.x, y: me.y, m: m }; } return [String(Math.ceil((MSA.m + 1000) / 100) * 100), "FT", "MSA"]; }
    return null;
  };

  Object.assign(DO, {
    waas: function (A, s) { s.waas = !s.waas; }, scdi: function (A, s) { pick(s, "CDI Scale", [["0.30 NM", 0.3], ["1.00 NM", 1], ["2.00 NM", 2], ["Auto", 0]], s.cdi, function (v) { s.cdi = v; }); }, scdion: function (A, s) { s.cdion = !s.cdion; }, ssurf: function (A, s) { pick(s, "Runway Surface", [["Any", "ANY"], ["Hard Only", "H"], ["Hard/Soft", "HS"], ["Water", "W"]], s.rw.s, function (v) { s.rw.s = v; }); },
    slen: function (A, s) { ask(s, "Minimum Runway Length", "len", s.rw.len, function (v) { s.rw.len = v; }); }, sxf: function (A, s) { s.xfill = s.xfill === false; }, susr: function (A, s) { s.rw.usr = !s.rw.usr; }, sclk: function (A, s) { pick(s, "Time Format", [["12 hour", "12"], ["24 hour", "24"], ["UTC", "UTC"]], s.clk.f, function (v) { s.clk.f = v; }); }, soff: function (A, s) { ask(s, "Local Offset", "off", s.clk.off * 3600, function (v) { s.clk.off = v / 3600; }); },
    slot: function (A, s, pg, a) { var o = s.sl[1 - a]; pick(s, "Slot " + (+a + 2), ["traf", "ter", "fisb", "nrst", "fpl"].filter(function (k) { return k !== o; }).map(function (k) { return [SHORT[k].replace(" ", "|"), k]; }), s.sl[a], function (v) { s.sl[a] = v; }); }, slotdef: function (A, s) { s.sl = ["ter", "nrst"]; },
    aon: function (A, s, pg, a) { s.asa[a] = !s.asa[a]; s.at = undefined; }, abuf: function (A, s) { ask(s, "Altitude Buffer", "len", s.asa.buf, function (v) { s.asa.buf = v; }); },
    ndis: function (A, s) { pick(s, "Distance/Speed", [["Nautical Miles|(NM/KT)", false], ["Statute Miles|(SM/MPH)", true]], s.un.sm, function (v) { s.un.sm = v; }); }, nfuel: function (A, s) { pick(s, "Fuel", LIQN, s.un.fuel, function (v) { s.un.fuel = v; }); }, ntemp: function (A, s) { pick(s, "Temperature", [["Celsius (\u00b0C)", "C"], ["Fahrenheit (\u00b0F)", "F"]], s.un.temp, function (v) { s.un.temp = v; }); },
    nnav: function (A, s) { pick(s, "NAV Angle", [["Magnetic (\u00b0)", "M"], ["True (\u00b0T)", "T"], ["User (\u00b0U)", "U"]], s.un.nav, function (v) { s.un.nav = v; }); }, nvar: function (A, s) { ask(s, "Magnetic Variation", "var", s.un.user, function (v) { s.un.user = v; }, function (v) { return Math.abs(v) > 180 ? "Up to 180\u00b0. + is east, \u2013 is west." : ""; }); },
    bl: function (A, s, pg, a) { dim(s, +a); }, bname: function (A, s) { go(s, "kb", { use2: "msg", label: "Device Name", txt: s.bt.name, done: function (t) { s.bt.name = t; } }); }, bpair: function (A, s) { say(s, "Paired Devices", "No devices paired."); }, bon: function (A, s) { s.bt.on = !s.bt.on; }, bfpl: function (A, s) { s.bt.fpl = !s.bt.fpl; },
    mkey: function (A, s, pg, a) { var m = s.msgs[+a], k = m && m.k && m.k[1]; if (k === "sch") go(s, "sopt", { q: m.q }); else if (k === "air") go(s, "asp", { o: m.o }); else if (k) go(s, k); }
  });

  MORE.init = function (s, A) {
    var d = new Date(), n = [d.getMonth() + 1, d.getDate(), d.getFullYear() % 100].map(two).join("");
    s.tr = 11; s.tleg = true; s.tfpl = true; s.tarc = s.tinh = false; s.sch = []; s.tm = { up: true, run: false, v: 0, pre: 0, out: false, tr: 0, trc: true, dep: null, depc: false }; s.fu = { fpl: false, pp: true, from: null, to: null, plan: -1, leg: -1, sens: true, gs: null }; s.da = { alt: null, baro: 29.92, cas: null, tat: null, hdg: null, trk: null, gs: null, sens: false }; s.ra2 = { w: null, date: n, time: 0, on: false, t: -99 }; s.vc = VC0(); s.msgs = [];
    s.asa = { B: true, C: true, D: true, R: true, M: true, O: true, buf: 200 }; s.waas = true; s.bt = { name: "GNX 375", on: true, fpl: false };
  };
  MORE.act = function (A, s, pg, c, a) { if (!DO[c]) return false; DO[c](A, s, pg, a); return true; };
  function drop(s, q) { s.msgs = s.msgs.filter(function (m) { return m.q !== q; }); }
})();
