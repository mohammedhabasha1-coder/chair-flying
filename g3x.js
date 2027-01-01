/*
  CHAIR FLYING - the G3X Touch's own buttons, knobs, menus and pages.
  From Garmin's G3X Touch pilot's guide (190-01754-00 Rev AB). avionics.js draws the flight screen, the engine strip and the bar at the top;
  this file has the right half: the pages, the windows that open over them, and what NRST, Direct-to, MENU, BACK and the two knobs do.
  g3x-pages.js has the pages themselves. The maps, waypoints and the sums behind a flight plan are gps.js's (its kit).

  A.g3 is what it remembers: w (the windows on top of each other, the last one is on top), near (the NRST pages are up), np (which one),
  src (whose flight plan: "EXT" the GPS's, "INT" its own), set (every setting), I (stands in for A with a flight plan of its own).
  Practice only.
*/
(function () {
  "use strict";
  var AV = window.ChairFlyingAvionics, GP = window.ChairFlyingGPS; if (!AV || !AV._g || !GP) return;
  var K = GP.kit, Q = AV._g, box = Q.box, line = Q.line, poly = Q.poly, ring = Q.ring, dot = Q.dot, wide = Q.wide, FT = K.FT, RAD = K.RAD, clamp = K.clamp, mod = K.mod, own = K.own, gc = K.gc, pt = K.pt, G3R = K.G3R;
  var CY = "#4fdbe2", CU = "#19b8ea", GN = "#62d63c", MG = "#f46cf4", WH = "#ffffff", GY = "#9aa3ab", YE = "#ffe21a", BK = "#07090b";

  /* ---------------- what it remembers ---------------- */
  var SET = {
    back: false, light: 100, keys: true, zoom: 1, start: "eng", temp: "F", tf: "12", tz: "A", tzo: -21600, loc: 0, bar: "Active WPT", kb: "Q", fur: "M", insL: "fpl", insR: "trf", ptr1: "GPS", ptr2: "OFF", wind: true, cdi: 0, rk: "CB", ptog: false, sv: true, fpm: true, path: true, vsc: true,
    map: { ifr: false, ori: "N", turned: "TRK", above: 0, ongnd: false, info: true, arc: true, auto: true, dl: 2, det: 3, topo: true, terr: false, obst: 3, trk: true, tv: 0, tvd: 5, tvt: 60, aarc: true, prof: false, smart: true, L: "A", M: "A", S: "A", P: "A", ext: 0, V: "A", N: "A", I: "A", U: "A", awy: 0, awyI: "L", sB: "A", sC: "A", sD: "A", sR: "A", sM: "A", sO: "A" },
    ter: { cau: 1000, prof: true }, trf: { r: 1 }, rw: { s: "ANY", len: 0, prv: false, hel: false, city: false }, cols: ["Leg DTK", "Leg Dist"], fld: ["Active WPT", "Dest Dist", "Dest ETE", "GPS Altitude", "Ground Speed", "Ground Track", "Bearing", "Time of Day"], gph: 3.5, spd: 100
  };
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function st(a) {
    if (!a.g3) { a.g3 = { w: [], near: false, np: "apt", src: "EXT", set: clone(SET), pg: {}, mm: {}, maps: {}, fn: {}, tm: { on: false, t: 0 }, mins: null, cat: [], log: [], tlog: [], ufq: [], rfq: [], vn: null, trk: [], I: Object.create(a), up: 0, full: false, down: null }; a.g3.I.gps = null; }
    return a.g3;
  }
  var TR = [[0.5, 1], [1, 2], [2, 6], [6, 12], [12, 24], [24, 40]];                    // the traffic page's rings

  // While a page is drawn: g its canvas, A the airplane, s its memory, HT the parts you can touch, X to W the right half, L the layer (a page or a window)
  var g, A, s, HT, X, W, L, CL = null, PG = {}, NP = {}, WN = {};
  // (g3x-pages.js wants to know them too)
  var SY = []; function sync() { for (var i = 0; i < SY.length; i++) SY[i](g, A, s, X, W, L); }
  function bind(a) { A = a; s = st(a); sync(); return s; }
  function topw() { return s.w[s.w.length - 1] || null; }
  function page() { var p = A.mfd || "eng"; return s.near ? s.np : p === "fuel" ? "eng" : PG[p] ? p : "eng"; }
  function base() { var k = (s.near ? "n:" : "") + page(); return s.pg[k] || (s.pg[k] = { k: k }); }
  function def(l) { return l.p ? WN[l.p] : (s.near ? NP : PG)[page()]; }
  function layer() { return topw() || base(); }
  // Whose flight plan it follows (p. 70): the GPS's (EXT), its own because you asked (INT), or its own because the GPS is gone (REV)
  function src(a) { var m = st(a); return m.src === "INT" ? "INT" : Q.linked(a) ? "EXT" : "REV"; }
  function PL() { return src(A) === "EXT" ? A : s.I; }

  /* ---------------- opening and closing ---------------- */
  // (from the bar at the top: touch the same thing again and its window is gone, touch another and that one takes its place)
  var BAR = /^(com|nav|xpdr|audio|timer|msgs|freqs|afcs)$/;
  function open(p, o) { o = o || {}; o.p = p; var was = topw(); if (BAR.test(p) && p !== "freqs") { if (was && was.p === p && was.n === o.n) { close(); return was; } var f = s.full; s.w = s.w.filter(function (w) { return !BAR.test(w.p); }); s.full = f; } if (!A.split) { A.split = true; s.full = true; } s.w.push(o); s.md = false; return o; }
  function close() { s.w.pop(); if (!s.w.length && !s.near && s.full) { A.split = false; s.full = false; } }
  function closeAll() { while (s.w.length) close(); }
  function show(p) { s.w = []; s.near = false; s.full = false; A.split = true; A.mfd = p; delete base().fo; }      // straight to one of the main pages
  function say(title, text, ok, yes) { open("say", { title: title, text: text, ok: ok, yes: yes }); }
  // A list to choose from (the green arrow on a button): opts are [value, words]
  function pick(title, opts, was, done) { open("pick", { title: title, opts: opts, was: was, done: done, fo: "g3m-op~" + Math.max(0, opts.findIndex(function (q) { return q[0] === was; })) }); }
  function ask(title, was, u, o, done) { open("num", Object.assign({ title: title, was: was, u: u, done: done, txt: "" }, o)); }
  function letters(title, o, done) { open("kb", Object.assign({ title: title, txt: "", done: done }, o)); }

  /* ---------------- drawing: words, buttons, lists ---------------- */
  function t(v, x, y, px, col, al, max) { Q.T(g, String(v), x, y, px || 19, col || WH, al || "left", "bold", max || 0); }
  function num(v, u, x, y, px, col) { Q.numT(g, String(v), u, x, y, px || 19, col || WH); }
  function grad(y0, y1, l) { return K.grad(g, y0, y1, l); }
  function H(id, x, y, w, h, fn) { if (CL) { var b = Math.min(y + h, CL[1]); y = Math.max(y, CL[0]); h = b - y; if (h < 6) return; } HT.push([id, x, y, w, h]); if (fn) s.fn[id] = fn; }
  // o: v a value in blue under the words, on a green light under it, dd a list opens (the green arrow), ic a picture, px the letters' height, dim not now,
  // sub small words, col the words' colour, al "left", nof the knob's blue frame never stops here
  function B(id, x, y, w, h, txt, o, fn) {
    o = o || {}; id = "g3m-" + id; var px = o.px || 19, l = txt || txt === 0 ? String(txt).split("|") : [], v = o.v === undefined ? [] : String(o.v).split("|"), c = x + w / 2, m = y + h / 2, gap = px * 1.27, r, i, n = l.length + v.length, y0, foc, max = w - 12, col = o.dim ? "#5b636a" : o.col || WH;
    if (!o.dim && !o.nof) { if (L.fo === undefined) L.fo = id; if (L.ids.indexOf(id) < 0) L.ids.push(id); foc = L.fo === id; }
    box(g, x + 1, y + 1, w - 2, h - 2, o.rad || 5, s.down === id && !o.dim ? grad(y, y + h, ["#7fd4f0", "#2a97c4", "#1a6f94"]) : grad(y, y + h, [[0, "#3b4248"], [0.18, "#23282d"], [0.55, "#0e1114"], [1, "#07090b"]]), foc ? CU : "#7f8b95", foc ? 4 : 1.8);
    if (o.dd) { r = x + w - 46; line(g, r, y + 7, r, y + h - 7, "#5d6871", 1.6); poly(g, [[x + w - 34, m - 5], [x + w - 14, m - 5], [x + w - 24, m + 8]], GN); c = (x + r) / 2; max = r - x - 10; }
    if (o.ic) { g.save(); g.translate(c, y + h * (n > 1 ? 0.35 : 0.4)); g.scale(o.iz || 1, o.iz || 1); o.ic(g, 0, 0, 1); g.restore(); y0 = y + h - 17 - (n - 1) * gap; } else y0 = m - (n - 1) / 2 * gap - (o.on !== undefined ? 6 : 0);
    for (i = 0; i < n; i++) { if (i < l.length) t(l[i], o.al === "left" ? x + 14 : c, y0 + i * gap, px, col, o.al || "center", o.al === "left" ? max - 8 : max); else t(v[i - l.length], c, y0 + i * gap, o.vh || px, o.dim ? "#5b636a" : o.vc || CY, "center", max); }
    if (o.on !== undefined) { box(g, c - w * 0.24, y + h - 15, w * 0.48, 6, 2, o.dim ? "#262b30" : o.on ? GN : "#3d444a", "#0a0c0e", 1); }
    if (o.draw) o.draw(x, y, w, h);
    if (!o.dim) H(id, x, y, w, h, fn);
  }
  function frame(x, y, w, h, title, ic) {
    box(g, x, y, w, h, 6, BK, "#b7bfc5", 2.8); if (!title) return;
    g.save(); Q.rr(g, x + 1.4, y + 1.4, w - 2.8, 40, 5); g.clip(); g.fillStyle = grad(y, y + 40, ["#353b41", "#15191c", BK]); g.fillRect(x, y, w, 40); g.restore();
    var n = Math.min(w - (ic ? 80 : 24), wide(g, title, 24)); t(title, x + w / 2 + (ic ? 19 : 0), y + 21, 24, WH, "center", w - (ic ? 80 : 24)); if (ic) { g.save(); g.translate(x + w / 2 + 19 - n / 2 - 27, y + 20); g.scale(0.62, 0.62); ic(g, 0, 0, 1); g.restore(); }
  }
  // The dark picture behind the frames
  function stone() { g.fillStyle = grad(66, 746, ["#2a3038", "#171b21", "#20262d"]); g.fillRect(X + 3, 66, W - X - 3, 642); }
  function group(x, y, w, h, name) { var n = name ? wide(g, name, 18.5) + 14 : 0; box(g, x, y, w, h, 4, null, "#79838b", 1.6); if (name) { g.fillStyle = BK; g.fillRect(x + w / 2 - n / 2, y - 3, n, 6); t(name, x + w / 2, y + 1, 18.5, WH, "center"); } }
  // Rows you can drag, roll or turn the knob through. fn(i, y) draws one; its button's id is id~i
  function list(id, x, y, w, h, n, row, fn) {
    var max = Math.max(0, n * row - h), i, keep = CL; L.sc = clamp(L.sc || 0, 0, max); if (K.ROLL.tick(L, max)) A.touch3 = Math.max(A.touch3 || 0, performance.now() + 250); L.list = { id: "g3m-" + id, row: row, h: h, n: n, max: max, x: x, y: y, w: w }; for (i = 0; i < n; i++) if (L.ids.indexOf("g3m-" + id + "~" + i) < 0) L.ids.push("g3m-" + id + "~" + i);
    g.save(); g.beginPath(); g.rect(x - 3, y, w + 6, h); g.clip(); CL = [y, y + h]; for (i = Math.floor(L.sc / row); i < Math.min(n, Math.ceil((L.sc + h) / row)); i++) fn(i, y + i * row - L.sc); CL = keep; g.restore();
    if (max > 1) { var z = Math.max(26, h * h / (n * row)); box(g, x + w - 2, y + (h - z) * L.sc / max, 5, z, 2.5, "#9aa5ae"); }
  }
  // Tabs along the top of a page: [id, words]. fn gets the one you touch. Returns where the page under them starts
  function tabs(x, y, w, h, l, on, fn, hh) {
    var n = l.length, k = w / n, i, tw = k - 8, th = hh || 42, at = 0, q; l.forEach(function (e, j) { if (e[0] === on) at = j; });
    for (i = 0; i < n; i++) if (i !== at) box(g, x + i * k + 4, y + 4, tw, th - 6, 4, grad(y, y + th, ["#454d55", "#15191d", BK]), "#858f98", 1.8);
    var a = x + at * k + 3, b = a + tw + 2; q = y + th; g.beginPath(); g.moveTo(x, y + h - 5); g.lineTo(x, q); g.lineTo(a, q); g.lineTo(a, y + 5); g.quadraticCurveTo(a, y, a + 5, y); g.lineTo(b - 5, y); g.quadraticCurveTo(b, y, b, y + 5); g.lineTo(b, q); g.lineTo(x + w, q); g.lineTo(x + w, y + h); g.lineTo(x, y + h); g.closePath(); g.fillStyle = BK; g.fill(); g.strokeStyle = "#c3cad0"; g.lineWidth = 2.6; g.stroke(); line(g, a + 4, y + 2.4, b - 4, y + 2.4, "#3aa7e6", 4.4);
    l.forEach(function (e, j) { var tt = e[1].split("|"), z = tt.length > 1 ? 17.5 : 19.5; tt.forEach(function (c, m) { t(c, x + j * k + k / 2, y + th / 2 + 2 + (m - (tt.length - 1) / 2) * 20, z, WH, "center", tw - 10); }); H("g3m-tab~" + e[0], x + j * k, y - 2, k, th + 4, function () { fn(e[0]); }); });
    L.tabs = l.map(function (e) { return [e[0], fn]; }); L.tabon = at; return q;
  }
  function info(x, y, w, l) { l.forEach(function (r, i) { t(r[0], x, y + i * (r[2] || 26), 18.5, r[3] || GY); t(r[1], x + w, y + i * (r[2] || 26), 19, r[4] || WH, "right"); }); }
  function words(v, x, y, px, max, gap, col, al) { var l = "", n = 0; String(v).split(" ").concat([null]).forEach(function (q) { if (q === null || (l && wide(g, l + " " + q, px) > max)) { t(l, x, y + n++ * gap, px, col, al); l = q || ""; } else l = l ? l + " " + q : q; }); return n; }

  /* ---------------- numbers as it writes them ---------------- */
  function nm(d) { return d === null || d === undefined || !isFinite(d) ? "__._" : d < 99.95 ? d.toFixed(1) : String(Math.round(d)); }
  function deg(b) { return b === null || b === undefined ? "___\u00b0" : ("00" + b).slice(-3) + "\u00b0"; }
  function hm(v) { if (v === null || !isFinite(v) || v > 359999) return "__:__"; v = Math.round(v); var h = Math.floor(v / 3600), m = Math.floor(v / 60) % 60; return h ? h + ":" + two(m) + ":" + two(v % 60) : two(m) + ":" + two(v % 60); }
  function two(n) { return ("0" + Math.floor(n)).slice(-2); }
  // The time of day, sec seconds from now (Setup > Time, p. 47). The app's clock is Central Standard Time
  function clock(sec, long) { var u = s.set.tf === "UTC", v = mod(A.clock + (sec || 0) + 21600 + (u ? 0 : s.set.tz === "A" ? -21600 : s.set.tzo), 86400), h = Math.floor(v / 3600), q = ":" + two(v / 60 % 60) + (long ? ":" + two(v % 60) : ""); return s.set.tf === "12" ? [(h % 12 || 12) + q, h < 12 ? "am" : "pm"] : [two(h) + q, u ? "UTC" : ""]; }
  function place(v, ns, long) {      // a latitude or longitude (Setup > Position, p. 47)
    var a = Math.abs(v), d = Math.floor(a), q = v < 0 ? ns[1] : ns[0], w = ("00" + d).slice(long ? -3 : -2) + "\u00b0", m = (a - d) * 60; if (s.set.loc === 1) return q + " " + ("00" + a.toFixed(5)).slice(long ? -9 : -8) + "\u00b0"; if (s.set.loc === 2) return q + " " + w + two(m) + "'" + ("0" + ((m % 1) * 60).toFixed(1)).slice(-4) + "\""; return q + " " + w + ("0" + m.toFixed(3)).slice(-6) + "'";
  }
  function lat(v) { return place(v, "NS"); } function lon(v) { return place(v, "EW", true); }
  function temp(f) { return s.set.temp === "F" ? Math.round(f) + "\u00b0F" : Math.round((f - 32) / 1.8) + "\u00b0C"; }

  /* ---------------- where it's taking you ---------------- */
  function snap() { if (src(A) === "EXT") s.last = A.gps; else if (s.src !== "INT" && s.last) { take(s.last); s.last = null; } }      // (the GPS gone: its flight plan goes on here, p. 79)
  function take(e) { var p = K.S(s.I), l = K.plain(e.fpl), w = e.dto && K.plain([e.dto.w])[0]; K.load(s.I, l); if (l.length > 1) p.leg = Math.max(1, Math.min(l.length - 1, K.plain(e.fpl.slice(0, e.leg)).length)); if (w) p.dto = { w: w, from: e.dto.from, crs: null, hold: null }; return p; }      // (only the waypoints come along: no holds, no courses, no approach, p. 78)
  function internal() { if (Q.linked(A) && A.gps && (A.gps.fpl.length || A.gps.dto)) take(A.gps); s.src = "INT"; }
  function external() { s.src = "EXT"; }
  // The CDI's scale (p. 79): 1.25 miles within 30 of an airport on the way, else 5, or what you set. Full is two dots
  function full(p) { if (s.set.cdi) return s.set.cdi; var me = own(A), l = p.fpl.concat(p.dto ? [p.dto.w] : []); return l.some(function (w) { return w.k === "A" && Math.hypot(w.x - me.x, w.y - me.y) < 30; }) ? 1.25 : 5; }
  function guide(a) {
    var o = [A, s]; bind(a); try { var n = K.nav(s.I), p = K.S(s.I), f; if (!n) return null; f = full(p); return { own: true, name: n.w.id, dtk: n.dtk, brg: n.brg, dis: n.dis, dev: n.xtk / f, to: n.to, phase: "VFR", xtk: Math.abs(n.xtk), rows: K.route(s.I), mode: n.obs ? "OBS" : "" }; } finally { if (o[0]) { A = o[0]; s = o[1]; sync(); } }
  }
  // Its flight plan goes to the GPS by itself, two waypoints or more (p. 179), if the GPS lets it in (its System > Setup)
  function share(force) { var p = K.S(s.I), e = K.S(A); if (!Q.linked(A) || p.fpl.length < 2 || (!force && e.xfill === false)) return false; K.load(A, p.fpl); e.leg = Math.max(1, p.leg); return true; }
  function changed() { K.planned(s.I); if (s.src === "INT") share(); }
  function direct(w) { var p = K.S(s.I), o = own(A), i = p.fpl.indexOf(w); p.dto = { w: w, from: { la: o.la, lo: o.lo, x: o.x, y: o.y }, crs: null, hold: null }; K.free(p); if (i > 0) p.leg = i; K.recent(p, w); }

  /* ---------------- maps ---------------- */
  var DLV = [0.4, 0.7, 1, 1.6, 2.4];
  // The colours of terrain and obstacles (p. 222 and 223): red from 100 feet under you, yellow down to the caution elevation. On the ground only red, from 400 feet over you
  function how(max) { var gnd = own(A).gnd, c = s.set.ter.cau; return { id: gnd + "," + c, max: max, red: [232, 64, 34], yel: [250, 216, 34], rel: gnd ? function (top, alt) { return top - alt >= 400 ? "r" : ""; } : function (top, alt) { var d = alt - top; return d <= 100 ? "r" : d <= c ? "y" : ""; } }; }
  // A VFR and an IFR map (Set Up Map > Map > Map Type). The IFR one has its own airways setting here: the low ones, unless you change it
  function mset() {
    var m = s.set.map, i = m.ifr;
    return { det: m.det, dl: DLV[m.dl], ifr: i, topo: m.topo && !m.terr && !i, terr: m.terr, obst: m.obst > 0, omax: m.obst, how: how(m.obst * 2 + 0.1), smart: m.smart && !m.ifr, asp: 0, awy: i ? m.awyI : m.awy, ring: false, vec: 0, rg: { L: m.L, M: m.M, S: m.S, P: m.P, V: m.V, N: m.N, I: m.I, U: m.U, sB: m.sB, sC: m.sC, sD: m.sD, sR: m.sR, sM: m.sM, sO: m.sO } };
  }
  // The - and + in their corner (blue round them: that's what the knob does here), and the airplane that takes you back to where you are
  function zoomKeys(id, x, y, foc, home, f) {
    if (!s.set.keys && !home) return; var l = s.set.keys ? [["out", 0], ["in", 1]] : []; if (home) l.push(["own", l.length]);
    l.forEach(function (q) {
      var Y = y + q[1] * 60; g.fillStyle = "rgba(60,64,68,.62)"; g.fillRect(x, Y, 54, 58); if (q[0] !== "own") { K.circ(g, x + 27, Y + 29, 20, grad(Y + 9, Y + 49, ["#c3c6c8", "#7b8084"]), "#2b2e30", 1.5); g.fillStyle = WH; g.fillRect(x + 16, Y + 26.5, 22, 5); if (q[0] === "in") g.fillRect(x + 24.5, Y + 18, 5, 22); }
      else { K.plane(g, x + 26, Y + 24, 0, 0.72, true); g.strokeStyle = WH; g.lineWidth = 2.6; g.beginPath(); g.arc(x + 30, Y + 38, 13, 0.2, 2.4); g.stroke(); poly(g, [[x + 38, Y + 36], [x + 48, Y + 38], [x + 42, Y + 46]], WH); }
      H("g3m-" + q[0] + (id ? "~" + id : ""), x - 6, Y, 68, 59, function () { f(q[0]); });
    });
    if (foc) box(g, x - 2, y - 2, 58, l.length * 60 + 2, 2, null, CU, 3);
  }
  function scale(b, x, y, V) { var z9 = Math.round(29 * (V ? V.k * V.R / 116 : 1)); x -= z9 - 29; var ft = b < 0.18, v = ft ? String(Math.round(b * FT)) : String(b), q9 = s.set.map.ifr, c = q9 ? BK : WH; [[q9 ? WH : BK, 6], [c, 2.4]].forEach(function (q) { line(g, x - z9, y, x + z9, y, q[0], q[1]); [1 - z9, z9 - 1].forEach(function (d) { line(g, x + d, y - 8, x + d, y + 1, q[0], q[1]); }); }); K.N(g, v, ft ? "FT" : "NM", x, y - 15, 18, c, "center", q9 ? -3.6 : 3.6); }
  // Where the zoom keys and the scale are: no names under those
  function corner(x, y, w, h) { return [[x + w - 44, y + h - 18, 84, 34]].concat(s.set.keys ? [[x + w - 33, y + 66, 70, 128]] : []); }
  // A map in a frame. key: its name, o: at (the spot in the middle, or you), r its first zoom, k what it's about (a new one: its own zoom again), route, sel, more
  function mapBox(key, x, y, w, h, o) {
    var m = s.mm[key] || (s.mm[key] = {}), c, V; if (m.k !== (o.k || "")) { m.k = o.k || ""; m.r = o.r === undefined ? 10 : o.r; m.pan = null; } ready(m, w, h); c = m.pan || o.at || own(A);
    V = K.view({ x: x, y: y, w: w, h: h, cx: x + w / 2, cy: y + h / 2, X: c.x, Y: c.y, R: G3R[m.r] * 2, rot: o.rot || 0 }); m.V = V; s.maps[key] = m;
    K.map(g, o.P || PL(), V, { set: o.set || mset(), slot: "g3b", usr: K.S(s.I).usr, keep: corner(x, y, w, h), route: o.route !== false, fpl: o.fpl, bare: o.bare, under: o.under, more: function () { if (o.more) o.more(V); } });
    H("g3m-mm~" + key, x, y, w, h); zoomKeys(key, x + w - 60, y + 6, o.foc, !!m.pan, function (q) { if (q === "own") m.pan = null; else m.r = clamp(m.r + (q === "in" ? -1 : 1), 0, G3R.length - 1); }); scale(G3R[m.r], x + w - 44, y + h - 13, V); return V;
  }

  /* ---------------- the frame round the pages ---------------- */
  var MAIN = [["map", "Map"], ["cht", "Cht"], ["wpt", "Wpt"], ["fpl", "FPL"], ["wx", "Wx"], ["ter", "Ter"], ["trf", "Trf"], ["info", "Info"], ["eng", "Eng"]], NRST = [["apt", "Apt"], ["awx", "Wx"], ["vor", "VOR"], ["ndb", "NDB"], ["int", "INT"], ["usr", "USR"], ["cty", "CTY"], ["atc", "ATC"], ["fss", "FSS"], ["aspc", "ASPC"]];
  function small(f, z) { return function (g, x, y) { g.save(); g.translate(x, y); g.scale(z, z); f(g, 0, 0, 1); g.restore(); }; }
  // The bar at the foot (p. 29): the page's name, then all the pages the big knob goes through. Touch it: Select Page
  function navbar(dim) {
    var Y = 716, now = page(), l = s.near ? NRST : MAIN, D = (s.near ? NP : PG)[now], c, tot = 0, gap, w0 = 150, i, a = 0, b, xs = [];
    g.fillStyle = grad(Y - 8, 746, ["#4a525a", "#1b2026", "#0a0d11"]); g.fillRect(X, Y - 8, W - X, 38); line(g, X, Y - 8, W, Y - 8, "#c9ced3", 1.6);
    g.save(); g.translate(X + 26, Y + 11); g.scale(0.5, 0.5); D.icon(g, 0, 0, 1); g.restore(); t(D.name, X + 50, Y + 12, D.name.length > 9 ? 17 : 20, WH, "left", w0 - 52);
    l.forEach(function (q) { var z = wide(g, q[1], 18.5); xs.push(z); tot += z; }); gap = (W - X - w0 - 10 - tot) / l.length; c = X + w0 + 4; b = [c]; if (gap < 5) gap = 5;
    l.forEach(function (q, j) { if (q[0] === now) a = j; }); var over = tot + gap * l.length - (W - X - w0 - 8), off = over > 0 ? clamp(b[0] + xs.slice(0, a).reduce(function (m, z) { return m + z + gap; }, 0) - (X + w0) - 150, 0, over) : 0;      // (more names than fit: it slides along)
    g.save(); g.beginPath(); g.rect(X + w0, Y - 6, W - X - w0 - 2, 34); g.clip(); c -= off; for (i = 0; i < l.length; i++) { var on = l[i][0] === now; if (on) box(g, c, Y - 5, xs[i] + gap, 32, 1, grad(Y - 5, Y + 27, ["#8fd0f4", "#2f8fce", "#1d6ea8"])); if (c + gap / 2 > X + w0 + 8 * (off > 1) && c + gap / 2 + xs[i] < W - 1 - 8 * (over - off > 1)) t(l[i][1], c + gap / 2, Y + 12, 18.5, on ? "#06121e" : WH); c += xs[i] + gap; } g.restore();
    if (off > 1) poly(g, [[X + w0 + 2, Y + 11], [X + w0 + 10, Y + 4], [X + w0 + 10, Y + 18]], "#cfe6f2"); if (over - off > 1) poly(g, [[W - 3, Y + 11], [W - 11, Y + 4], [W - 11, Y + 18]], "#cfe6f2");
    box(g, X + w0 - 1, Y - 6, W - X - w0 - 1, 34, 1, null, dim ? "#59636b" : CU, 2.6); if (!dim) H("g3m-bar", X, Y - 10, W - X, 40, function () { open("page", { fo: "g3m-pg~" + now }); });
  }
  function start(l) { L = l; L.ids = []; L.list = L.tabs = null; CL = null; sync(); }
  // The right half. rest(g, A, x, W, hits): the engine's page, from avionics.js
  function pane(g_, A_, x, W_, hits, rest) {
    begin(g_, A_, x, W_, hits); s.maps = {}; start(base()); L.rest = rest; g.fillStyle = BK; g.fillRect(X, 66, W - X, 680); g.save(); g.beginPath(); g.rect(X, 66, W - X, 642); g.clip(); (s.near ? NP : PG)[page()].draw(L); g.restore(); navbar(!!topw()); line(g, X + 1, 66, X + 1, 746, "#cfd5da", 3); if (!topw()) tidy();
  }
  function tidy() { if (L.fo && L.ids.length && L.ids.indexOf(L.fo) < 0 && !L.foin) L.fo = L.ids[0]; }
  function begin(g_, A_, x, W_, hits) { g = g_; X = x; W = W_; HT = hits; CL = null; bind(A_); }
  // The windows, over it all. What's under one can't be touched
  function windows(g_, A_, x, W_, hits) {
    begin(g_, A_, x, W_, hits); s.w.forEach(function (w, n) {
      for (var i = HT.length - 1; i >= 0; i--) if (HT[i][1] >= X - 6 && HT[i][2] >= 60 && HT[i][2] < 746) HT.splice(i, 1);
      H("g3m-off", X, 66, W - X, 680); g.fillStyle = "rgba(3,5,7,.55)"; g.fillRect(X + 3, 66, W - X - 3, 680); start(w); g.save(); g.beginPath(); g.rect(X, 66, W - X, 680); g.clip(); WN[w.p].draw(w); g.restore(); if (n === s.w.length - 1) tidy();
    });
    var D = topw() && A.split && WN[topw().p]; if (D && D.left) { CL = null; D.left(topw()); }
    if (s.set.light < 100) { g.fillStyle = "rgba(0,0,0," + ((100 - s.set.light) / 125).toFixed(3) + ")"; g.fillRect(0, 0, W, 768); }
  }
  // Each time it's drawn: off and on again, the timer, the flight plan, the track you've left
  function tick(a) {
    bind(a); var u = A.up.g3x, me; if (u < s.up - 1) { var k = s; A.g3 = null; bind(a); ["set", "cat", "log", "tlog", "ufq", "rfq"].forEach(function (q) { s[q] = k[q]; }); K.S(s.I).usr = K.S(k.I).usr; K.S(s.I).rec = K.S(k.I).rec; if (s.set.start !== "eng") A.mfd = s.set.start; if (s.set.fur === "A") A.fc.used = 0; } s.up = u;      // (its own flight plan is gone: p. 175)
    s.sl = []; if (API.each) API.each(a);
    if (s.tm.on) s.tm.t += clamp(A.t - s.at, 0, 5); if (s.near && !A.split) s.near = false; snap(); if (A.t - (s.ft || -1) > 0.2 || A.t < s.ft) { s.ft = A.t; if (src(A) !== "EXT") K.follow(s.I); }
    me = own(A); var q = s.trk[s.trk.length - 1]; if (A.g3xOk && (!q || Math.hypot(q[0] - me.x, q[1] - me.y) > (me.gnd ? 0.004 : 0.05))) { s.trk.push([me.x, me.y]); if (s.trk.length > 4000) s.trk.splice(0, 1000); }
    s.at = A.t;
  }

  /* ---------------- fingers, knobs and keys ---------------- */
  function act(a, id) {
    bind(a); var f = s.fn[id]; s.down = null; if (!A.g3xOk || A.up.g3x < 9) return true;
    if (id === "g3x-nrst") { if (s.near && !s.w.length) return true; s.w = []; if (!A.split) { s.full = true; A.split = true; } s.near = true; s.np = "apt"; delete base().fo; return true; }
    if (id === "g3x-dto") { var u = topw(); if (u && u.p === "dto") { close(); return true; } var m = !s.w.length && here(); s.w = s.w.filter(function (w) { return 0; }); open("dto", { w: m || undefined }); return true; }
    if (id === "g3x-menu") return menuKey(); if (id === "g3x-back") return backKey();
    if (id === "g3x-split") { s.w = []; s.near = false; s.full = false; A.split = !A.split; return true; }
    if (id === "g3x-eis") { if (!A.g3xOk) return true; var on = A.split && !s.w.length && !s.near && page() === "eng"; s.w = []; s.near = false; if (on && !s.full) A.split = false; else show("eng"); return true; }
    if (f) { var l = layer(); if (l.ids && l.ids.indexOf(id) >= 0) l.fo = id; f(); return true; } return /^g3m-/.test(id);
  }
  function here() { var d = def(layer()); return d && d.here ? d.here(layer()) : null; }                 // (the waypoint a page is about: Direct-to takes it along)
  // MENU (p. 17): the page's own menu; again: the Main Menu; a third time: gone
  function menuKey() {
    var w = topw(), M = /^(menu|pfd|mapopt)$/, f; if (w && w.p === "main") { closeAll(); return true; } if (w && M.test(w.p)) { f = s.full; s.w = s.w.filter(function (q) { return !M.test(q.p); }); open("main"); s.full = f; return true; }
    if (!A.split) { open("pfd"); return true; } open(def(layer()).menuw || "menu", { of: layer() }); return true;
  }
  function backKey() {
    var w = topw(), p = layer(); if (w) { if (WN[w.p].back && WN[w.p].back(w)) return true; close(); return true; } if (def(p).back && def(p).back(p)) return true;
    if (s.near) { s.near = false; if (s.full) { A.split = false; s.full = false; } return true; } if (s.set.back) act(A, "g3x-split"); return true;
  }
  function held(a, id) { bind(a); if (id === "g3x-back") { act(a, "g3x-split"); return true; } var w = topw(), D = w && WN[w.p]; return D && D.held && A.g3xOk && A.up.g3x > 9 ? D.held(w, id.slice(-1)) || false : false; }
  // What the two knobs do now: [the small one, the big one] (p. 23), as the foot of the screen says it
  function roles(a) {
    bind(a); var m = ["Heading", "Altitude"], c = s.set.rk === "CB" ? [Q.guide(A) && /OBS/.test(Q.guide(A).mode || "") ? "Course" : "", "Baro"] : m, sw = s.set.ptog && s.swap && A.t - s.swap < 10 && A.t >= s.swap, d = A.split ? def(layer()) : null;
    var T = topw() && WN[topw().p].turns; if (T) return { l: T.l || (sw ? c : m), r: T.r, pl: T.pl, pr: T.pr };      // (words for the little box beside the cockpit's knob: big ring, small ring, push)
    return { l: sw ? c : m, r: !A.split ? (sw ? m : c) : topw() ? d.foot || ["Move Cursor", "Move Cursor"] : [d.foot ? d.foot[0] : "Move Cursor", "Select Page"] };
  }
  // side: "l" or "r"; w: "out", "in" or "push"; baro(n): sets the altimeters
  function knob(a, side, w, d, baro) {
    bind(a); var R = roles(a), m, l, D, now, list; D = topw() && WN[topw().p]; if (D && D.turn && D.turn(topw(), side, w, d)) return; if (side === "r" && A.split) {
      l = layer(); D = def(l); if (w === "push") { if (D.push && D.push(l)) return; if (l.fo && s.fn[l.fo]) act(a, l.fo); return; } if (D.knob && D.knob(l, d, w === "out")) return; if (topw()) { if (w === "out" && l.tabs) { m = clamp(l.tabon + d, 0, l.tabs.length - 1); l.tabs[m][1](l.tabs[m][0]); } else step(l, d); return; }
      if (w === "out") { list = s.near ? NRST : MAIN; now = page(); m = list.findIndex(function (q) { return q[0] === now; }); m = clamp(m + d, 0, list.length - 1); if (s.near) s.np = list[m][0]; else A.mfd = list[m][0]; delete base().fo; } else step(l, d); return;
    }
    if (w === "push") { if (s.set.ptog) s.swap = s.swap && A.t - s.swap < 10 ? 0 : A.t || 0.001; else if (R[side][0] === "Heading") A.bug = Math.round((A.pos.hdg + 359) % 360) || 360; return; }
    m = R[side][w === "out" ? 1 : 0]; if (s.set.ptog && s.swap) s.swap = A.t || 0.001; if (m === "Heading") A.bug = (A.bug + d + 359) % 360 + 1; else if (m === "Altitude") A.altSel = clamp(Math.round(A.altSel / 100 + d) * 100, 0, 18000); else if (m === "Baro") baro(A.baro + d); else if (m === "Course") course(d);
  }
  function course(d) { var p = K.S(PL()), n = K.nav(PL()), w = n && n.w; if (p.obs !== null) p.obs = K.tru(mod(Math.round(K.mag(p.obs, w)) + d - 1, 360) + 1, w); }
  // The small knob: the blue frame goes to the next thing you could touch, and a list moves along
  function step(l, d) {
    if (!l.ids || !l.ids.length) return; var i = l.ids.indexOf(l.fo), q = l.list, m; i = clamp(i < 0 ? 0 : i + d, 0, l.ids.length - 1); l.fo = l.ids[i];
    if (q && (m = /^(.*)~(\d+)$/.exec(l.fo)) && m[1] === q.id) { var y = m[2] * q.row; if (y < l.sc) l.sc = y; else if (y + q.row > l.sc + q.h) l.sc = y + q.row - q.h; }
  }
  // Dragging and rolling: a map or a list under your finger (u, v on the G3X's glass). any: for the wheel and two fingers, also the maps in
  // the flight screen's windows, and beside a page's list or map
  function under(a, u, v, any) {
    var f = find(a, u, v), l, k; if (f && f.map && f.map.pan) K.GLIDE.stop(f.map.pan); var z = A.g3xOk && A.split && slide(u, v); if (z) return { map: z }; if (f && !any && f.map && f.map.grab) f.map.grab(u, v); if (f || !any || !A.g3xOk || A.up.g3x < 9) return f; if (!A.split) { for (k in s.ins || {}) if (K.over(s.ins[k].V, u, v)) return { map: s.ins[k] }; return null; }
    if (u < 742 || v < 66) return null; l = layer(); if (l.list && l.list.max > 0) return { list: l }; for (k in s.maps) if (!topw() || s.maps[k].L === l || s.maps[k].on === l) return { map: s.maps[k] }; return topw() || l.list ? { still: true } : null;
  }
  function find(a, u, v) {
    bind(a); if (!A.split || !A.g3xOk || A.up.g3x < 9 || u < 742 || v < 66 || v > 708) return null; var l = layer(), q = l.list, k; for (k in s.maps) if (K.over(s.maps[k].V, u, v) && (!topw() || s.maps[k].L === l || s.maps[k].on === l)) return { map: s.maps[k] };
    return q && q.max > 0 && u >= q.x - 3 && u <= q.x + q.w + 3 && v >= q.y && v <= q.y + q.h ? { list: l } : null;
  }
  function pan(m, du, dv) { var V = m.V; if (!m.pan) m.pan = { rot: V.rot }; K.haul(V, V.cx, V.y + V.h / 2, du, dv); m.pan.x = V.X; m.pan.y = V.Y; K.GLIDE.haul(m.pan, du, dv); }
  // Before a map is drawn: does it still glide? And no further out than the whole world, in this frame. rot: how it's turned
  function ready(m, w, h, rot) { var v = m.pan && K.GLIDE.step(m.pan); if (v && m.V) { v = K.shove(m.V, v[0], v[1]); m.pan.x = v[0]; m.pan.y = v[1]; A.touch3 = Math.max(A.touch3 || 0, performance.now() + 250); } m.r = Math.min(m.r, K.widest(G3R, 2, w, h, rot)); }
  function drag(a, o, du, dv) { bind(a); if (o.map) { if (o.map.rub) { o.map.rub.on = true; o.map.rub.at[0] += du; o.map.rub.at[1] += dv; } else if (o.map.drag) o.map.drag(du, dv); else pan(o.map, du, dv); } else if (o.list) K.ROLL.haul(o.list, -dv, o.list.list ? o.list.list.max : 0); }
  function halt(o) { return !!(o && o.list) && K.ROLL.stop(o.list); }
  function drop(o) { if (o && o.list) K.ROLL.free(o.list); var m = o && o.map, r = m && m.rub; if (r) { m.rub = null; if (r.on && m.let) m.let(r); } else if (m && m.pan) K.GLIDE.free(m.pan); }      // (let: a leg you pulled somewhere, in Edit on Map)
  function wheel(a, u, v, d, far) { var o = under(a, u, v, true); if (!o) return false; if (o.list) { K.ROLL.push(o.list, far === undefined ? -d * o.list.list.row : far, o.list.list.max); return true; } if (!d) return true; if (o.map) o.map.roll ? o.map.roll(d) : (o.map.r = clamp(o.map.r - d, 0, G3R.length - 1)); return true; }
  // Two fingers on a map: closer, or further away
  function pinch(a, o, k) { bind(a); if (!o.map) return false; o.map.rub = null; o.z = (o.z || 1) * k; var d = o.z > 1.45 ? 1 : o.z < 0.69 ? -1 : 0; if (d) { o.z = 1; if (o.map.roll) o.map.roll(d); else o.map.r = clamp(o.map.r - d, 0, G3R.length - 1); } return true; }
  // Is the engine's page to be seen? "" yes, "page": Select Page is open, "win": something else lies over it, "other": another page
  function where(a) { bind(a); var w = topw(); return w ? w.p === "page" && !s.near ? "page" : "win" : s.near ? "win" : A.mfd === "fuel" ? "fuel" : page() === "eng" ? "" : "other"; }
  function press(a, id) { bind(a); s.down = id && /^g3m-/.test(id) ? id : null; }
  // The keyboard types into its number pads and its letters. False if there's nowhere for it to go
  function typed(a, key) { bind(a); var l = topw(), D = l && WN[l.p]; if (!l || !A.split || !D.key) return false; var k = key === "Backspace" || key === "Delete" ? "del" : key === "Enter" ? "ent" : key.length === 1 ? key.toUpperCase() : null; return k ? D.key(l, k) !== false : false; }

  // A finger on a map (u, v on the glass). False: nothing to do there
  // A slider (the volume): touch it where you want it, or pull it along. s.sl: the ones on the screen now
  function slide(u, v) { var q = (s.sl || []).filter(function (z) { return u >= z.x - 6 && u <= z.x + z.w + 6 && v >= z.y - 4 && v <= z.y + z.h + 4; })[0]; return q ? { set: function (x) { q.R.lv = clamp(Math.round((x - q.x - 8) / (q.w - 16) * 100), 0, 100); }, u: u, drag: function (du) { this.u += du; this.set(this.u); }, roll: function (d) { q.R.lv = clamp(q.R.lv + d * 5, 0, 100); } } : null; }
  function tap(a, u, v) { bind(a); var z = slide(u, v); if (z) { z.set(u); return true; } var d = def(layer()); return d.tap ? d.tap(layer(), u, v) : false; }
  function engine(a) { bind(a); return A.split && !s.near && page() === "eng"; }

  var API = window.ChairFlyingG3X = {
    hits: function () { return HT; }, clear: function (x, y, w, h) { for (var i = HT.length - 1; i >= 0; i--) { var q = HT[i]; if (q[1] < x + w && q[1] + q[3] > x && q[2] < y + h && q[2] + q[4] > y && q[3] < 400) HT.splice(i, 1); } },
    engine: engine, tap: tap, timer: function (a) { return st(a).tm.t; }, temp: function (a, f) { bind(a); return temp(f); }, time: function (a) { bind(a); var c = clock(0, true); return c[0] + (c[1] === "UTC" ? "" : c[1]); },
    pane: pane, windows: windows, tick: tick, act: act, held: held, roles: roles, knob: knob, under: under, drag: drag, halt: halt, drop: drop, wheel: wheel, pinch: pinch, where: where, press: press, typed: typed, src: src, guide: guide, state: st,
    set: function (a) { return st(a).set; }, open: function (a, p, o) { bind(a); open(p, o); }, show: function (a, p) { bind(a); show(p); }, busy: function (a) { var q = st(a); return !!q.w.length || q.near; }, win: function (a) { var q = st(a); return q.w.length ? q.w[q.w.length - 1].p : q.near ? "near" : ""; }, closeAll: function (a) { bind(a); s.near = false; closeAll(); if (s.full) { A.split = false; s.full = false; } },
    // For g3x-pages.js. ctx: what's being drawn on now
    kit: {
      sync: function (f) { SY.push(f); }, defaults: function () { return clone(SET); }, onto: function (a, hits) { HT = hits; CL = null; bind(a); }, bind: bind, begin: begin, start: start, PG: PG, NP: NP, WN: WN, MAIN: MAIN, NRST: NRST, TR: TR, K: K, Q: Q, open: open, close: close, closeAll: closeAll, show: show, say: say, pick: pick, ask: ask, letters: letters, topw: topw, layer: layer, page: page, base: base, def: def, src: src, PL: PL, t: t, num: num, grad: grad, H: H, B: B, frame: frame, stone: stone, group: group, list: list, tabs: tabs, info: info, words: words, nm: nm, deg: deg, hm: hm, two: two, clock: clock, lat: lat, lon: lon, temp: temp,
      internal: internal, external: external, full: full, share: share, changed: changed, direct: direct, how: how, mset: mset, corner: corner, zoomKeys: zoomKeys, scale: scale, mapBox: mapBox, pan: pan, ready: ready, step: step, small: small, DLV: DLV, C: { CY: CY, CU: CU, GN: GN, MG: MG, WH: WH, GY: GY, YE: YE, BK: BK }
    }
  };
  API.kit.api = API;
})();
