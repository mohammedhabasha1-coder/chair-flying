/*
  CHAIR FLYING - the world and the land of the USA, for the maps of the GPS and the G3X (gps.js draws them), and more about the places round McKinney.
  Airports, stations, fixes, airways and airspace are only there round Dallas and Fort Worth: gps-data.js, and what gps-near.js adds to it. The land is
  there for the whole USA: hills, coast, lakes, rivers, roads, railroads and towns. The rest of the world is in outline: hills, water, countries, capitals
  and big cities. gps-world/ is only fetched once a map has been drawn, and then only the pieces you look at:
    world.json           outlines, big rivers, cities, names, and a list of the pieces there are
    z3, z5, z7, z9       the hills as pictures, in the web map's own tiles of 1024 dots (z3 and z5 the world, z7 and z9 the USA)
    v/N30W100.json       a square of 5 degrees of the USA: coast, lakes, rivers, roads, railroads, towns
    world.webp, usa.webp, alaska.webp   how high the ground is
  tools/make_usa.py, make_land.py and make_pics.py make them. For practice only, not for navigation.
*/
(function () {
  "use strict";
  var GP = window.ChairFlyingGPS; if (!GP || !window.fetch || !window.Path2D) return;
  var K = GP.kit, MORE = K.MORE, G = K.WORLD, DIR = "gps-world/", RAD = K.RAD, awake = false, NEAR = window.ChairFlyingGPSNear || {};
  function X(lo) { return (lo - G.LON) * 60 * G.KX; } function Y(la) { return (la - G.LAT) * 60; }
  // Work in short slices, so that nothing on the screen stops for it
  function slices(l, f, then) { var i = 0; (function part() { var t = performance.now(); while (i < l.length && performance.now() - t < 7) for (var n = 0; n < 60 && i < l.length; n++) f(l[i++]); if (i < l.length) setTimeout(part, 4); else if (then) then(); })(); }
  function text(p) { return fetch(DIR + p).then(function (r) { if (!r.ok) throw new Error(p); return r.text(); }); }
  function again(f, n) { return function () { if (n < 6) setTimeout(function () { f(n + 1); }, 5000 * (n + 1)); }; }      // (no connection: a few more tries)

  /* ---------------- airports, stations, fixes, airways ---------------- */
  // An airport's own page is only read when somebody asks for it: that's quicker than reading all of them
  var FQ = { A: "ATIS", W: "AWOS", S: "ASOS", C: "Clearance", G: "Ground", T: "Tower", F: "CTAF", U: "UNICOM", P: "Approach", D: "Departure" };
  function Apt(l) { var q = l.split("|", 4), c = q[3]; this.k = "A"; this.id = q[0]; this.la = q[1] / 1e5; this.lo = q[2] / 1e5; this.kind = +c[1]; this.twr = +c[2]; this.svc = +c[3]; this.tz = c[4]; this.ty = this.kind ? " PHW"[this.kind] : c[0]; this.line = l; }
  function set(w, n, v) { Object.defineProperty(w, n, { value: v, writable: true, enumerable: true, configurable: true }); }
  function read(w) {
    var q = w.line.split("|"), la = +q[1], lo = +q[2], m = {}, rw = q[8] ? q[8].split(";").map(function (t) { var a = t.split(","), e = a[0].split("/"), r = [e[0], e[1], +a[1], +a[2], a[3][0], +a[3][1]]; if (a.length > 7) { r.push(la + +a[4], lo + +a[5], la + +a[6], lo + +a[7]); if (a[8]) r.push(a[8][0] + " / " + a[8][1]); r.xy = [X(r[7] / 1e5), Y(r[6] / 1e5), X(r[9] / 1e5), Y(r[8] / 1e5)].map(function (v, i) { return i % 2 ? v : near(v, w.x); }); } return r; }) : [], r = rw[0];
    set(w, "st", q[4]); set(w, "el", +q[5]); set(w, "name", q[6]); set(w, "city", q[7]); set(w, "rw", rw); set(w, "fq", q[9] ? q[9].split(" ").map(function (f) { return [FQ[f[0]], +f.slice(1)]; }) : []); if (q[10]) m.fuel = q[10]; if (q[11]) m.ap = q[11]; set(w, "more", m);
    set(w, "soft", !!r && !rw.some(function (a) { return a[4] === "H"; })); set(w, "len", r ? r[2] : 0); set(w, "brg", r && r.xy ? Math.atan2((r.xy[2] - r.xy[0]) * K.slim(w.la), r.xy[3] - r.xy[1]) / RAD : undefined);
  }
  function near(v, x) { return x - v > G.HALF ? v + G.FULL : v - x > G.HALF ? v - G.FULL : v; }
  ["st", "el", "name", "city", "rw", "fq", "more", "soft", "len", "brg"].forEach(function (n) { Object.defineProperty(Apt.prototype, n, { enumerable: true, configurable: true, get: function () { read(this); return this[n]; }, set: function (v) { set(this, n, v); } }); });
  function points() {
      if (!NEAR.points) return; var P = NEAR.points.split("\n\n").map(function (q) { return q ? q.split("\n") : []; }), pool;
      slices(P[0], function (l) { K.merge(new Apt(l)); }, function () {
        P[1].forEach(function (l) { var q = l.split("|"); K.merge({ k: /NDB/.test(q[3]) ? "N" : "V", id: q[0], la: q[1] / 1e5, lo: q[2] / 1e5, t: q[3], f: +q[4], dec: +q[5], use: q[6], el: +q[7], st: q[8], name: q[9], city: q[10] }); }); K.bump();
        var F = [], st, i, a, b, l; P[2].forEach(function (q) {      // (a state's fixes: letters, a number, and how far it is from the one before)
          l = q; st = l.slice(0, 2); i = 2; a = b = 0; while (i < l.length) { var w = { k: "I", id: l.substr(i, 5), name: "", st: st === "--" ? "" : st, fl: +l[i + 5] }; i += 6; b += num(); a += num(); w.la = b / 1e5; w.lo = a / 1e5; F.push(w); } });
        function num() { var r = 0, k = 0, c; do { c = l.charCodeAt(i++) - 63; r |= (c & 31) << k; k += 5; } while (c >= 32); return r & 1 ? ~(r >> 1) : r >> 1; }
        slices(F, function (w) { var o = MORE.known && MORE.known(w); K.merge(o || w); if (o) o.fl = w.fl; }, function () {
          pool = P[3][0].split(" "); var W = []; slices(pool, function (q) { q = q.split(","); var k = q[3] || "I", w = { k: k, id: q[0], la: q[1] / 1e5, lo: q[2] / 1e5, name: "", city: "", st: "" }; if (k === "V") { w.t = "VOR"; w.dec = Math.round(K.vary(w)); } if (k === "N") w.t = "NDB"; W.push(K.merge(MORE.known && MORE.known(w) || w)); }, function () {
            var L = P[3][1].split(" ").map(function (q) { q = q.split(":"); var h = /^[JQ]/.test(q[0]); return { n: q[0], high: h, m: (q[2] || "").split("."), p: q[1].split(".").map(function (j) { var w = W[+j]; w.aw = (w.aw || 0) | (h ? 2 : 1); return w; }) }; });
            if (MORE.setways) MORE.setways(L); K.bump(); LOAD.points = true;
          });
        });
      });
  }
  function air() { var l = []; slices(NEAR.air ? NEAR.air.split("\n") : [], function (q) { q = q.split("|"); var o = K.open(q.slice(6).join("|"));      // (the line itself may have that sign in it)
      l.push({ k: "S", c: q[0], id: q[1], lo: +q[2], hi: +q[3], ctr: q[4], who: q[5], p: o.p, P: o.P, b: o.b }); }, function () { K.moreair(l); K.bump(); LOAD.air = true; }); }

  /* ---------------- the land ---------------- */
  var LOAD = {}, WORLD = null, SQ = {}, OVER = [null, null], HILLS = null, ask = {}, busy = 0;
  function rings(r, p) { var o = K.open(r[0], p), i; for (i = 1; i < r.length; i++) K.hole(o, K.open(r[i], p)); return o; }
  function lines(l, p) { return (l || []).map(function (q) { return K.open(q, p); }); }
  function world(n) {
    text("world.json").then(function (t) {
      var D = JSON.parse(t), W = {}; W.sea = D.sea.map(function (r) { return rings(r, 1e3); }); ["bord", "state", "prov", "faroad"].forEach(function (k) { W[k] = lines(D[k], 1e3); });
      W.lake = D.lake.map(function (r) { var o = rings(r.slice(1), 1e3); o.a = r[0]; return o; }); W.river = D.river.map(function (r) { var o = K.open(r[1], 1e3); o.l = r[0]; return o; });
      // (a capital shows as early as a city of two million does; round McKinney gps-data.js has the towns)
      W.town = D.town.map(function (t) { return { n: t[0], x: K.px(t[2] / 100), y: K.py(t[1] / 100), q: t[4] ? Math.max(t[3], 2e6) : t[3], cap: !!t[4] }; }).filter(function (o) { return !(Math.abs(o.x) < 120 && Math.abs(o.y) < 113); }).sort(function (a, b) { return b.q - a.q; });
      W.name = D.name.map(function (q) { return { n: q[0], x: K.px(q[2] / 100), y: K.py(q[1] / 100), r: q[3] }; }).sort(function (a, b) { return a.r - b.r; });
      W.sname = D.sname.map(function (q) { return { n: q[0], x: K.px(q[2] / 100), y: K.py(q[1] / 100), a: q[3] }; }).sort(function (a, b) { return b.a - a.a; });
      D.sq.split(" ").forEach(function (q) { var la = +q.slice(1, 3), lo = +q.slice(4) * (q[3] === "W" ? -1 : 1); if (lo > 83) lo -= 360; SQ[q] = { id: q, b: [X(lo), Y(la), X(lo + 5), Y(la + 5)], t: 0 }; });
      for (var z in D.pics) D.pics[z].split(" ").forEach(function (q) { HAS[z + "/" + q] = 1; }); WORLD = W; K.bump(); LOAD.world = true;
    }).catch(again(world, n));
  }
  function square(q, D) {
    q.sea = (D.sea || []).map(function (r) { return rings(r); }); ["rail", "state", "bord"].forEach(function (k) { q[k] = lines(D[k]); }); q.town = (D.town || []).map(function (t) { return { n: t[0], x: K.px(t[2] / 1e4), y: K.py(t[1] / 1e4), q: t[3] }; });
    q.road = (D.road || []).map(function (r) { var o = K.open(r[3]); o.c = r[0]; o.s = r[1]; o.r = r[2]; return o; }); q.river = (D.river || []).map(function (r) { var o = K.open(r[2]); o.n = r[0]; o.l = r[1]; return o; });
    q.lake = (D.lake || []).map(function (r) { var o = rings(r.slice(4)); o.a = r[0]; o.n = r[1]; o.x = K.px(r[3] / 1e4); o.y = K.py(r[2] / 1e4); return o; }); q.land = true;
  }
  // What's wanted: the pieces you're looking at, a few at a time, the latest first. Not those you've already left behind
  var WANT = [];
  function want(o, get) { o.t = performance.now(); if (o.run || (o.no || 0) > 2 || WANT.indexOf(o) >= 0) return; o.get = get; WANT.push(o); if (WANT.length === 1) setTimeout(more, 20); }
  function more() {
    var now = performance.now(), o; WANT = WANT.filter(function (q) { return now - q.t < 2500; }).sort(function (a, b) { return a.t - b.t; });
    while (busy < 5 && (o = WANT.pop())) (function (o) { busy++; o.run = true; function over() { o.run = false; busy--; K.bump(); more(); } o.get().then(over, function () { o.no = (o.no || 0) + 1; over(); }); })(o);
  }
  function inbox(b, c) { return b[0] >= c[0] && b[2] <= c[2] && b[1] >= c[1] && b[3] <= c[3]; }
  // What a map needs (V: gps.js's view): null where gps-data.js has it all. sq: the squares that are there, miss: some aren't yet
  var HOME = [X(-98.9), Y(31.35), X(-94.3), Y(35)];
  MORE.world = function (V) {
    if (!awake || !WORLD || inbox(V.b, HOME)) return null; var U = { world: WORLD, sq: [], miss: false }, k, q; heights();
    if (V.R <= 101) { for (k in SQ) { q = SQ[k]; if (!K.seen(V, q.b)) continue; if (q.land) { q.t = performance.now(); U.sq.push(q); } else { U.miss = true; fetchsq(q); } } tidy(); }
    return U;
  };
  function fetchsq(q) { want(q, function () { return text("v/" + q.id + ".json").then(function (t) { square(q, JSON.parse(t)); }); }); }
  // Not more than 30 squares at once: the ones you haven't seen for the longest go
  function tidy() { var l = Object.keys(SQ).map(function (k) { return SQ[k]; }).filter(function (q) { return q.land; }); if (l.length > 30) l.sort(function (a, b) { return a.t - b.t; }).slice(0, l.length - 30).forEach(function (q) { q.land = false; q.sea = q.lake = q.river = q.road = q.rail = q.state = q.bord = q.town = null; }); }

  /* ---------------- the hills: pictures of 1024 dots, each step four times as fine as the one before ---------------- */
  var HAS = {}, PIC = {}, STEPS = [3, 5, 7, 9];
  function bitmap(p) { return fetch(DIR + p).then(function (r) { if (!r.ok) throw new Error(p); return r.blob(); }).then(function (b) { return window.createImageBitmap ? createImageBitmap(b) : new Promise(function (ok, no) { var im = new Image(); im.onload = function () { ok(im); }; im.onerror = no; im.src = URL.createObjectURL(b); }); }); }
  // Draws them in this view. What isn't there yet, or never was (outside the USA), comes from the step before. true if it's all there as fine as it should be
  MORE.hills = function (g, V) {
    if (!awake || !WORLD) return false; var i = 0, U0 = (G.LON + 180) / 360, v = function (y) { return 0.5 - (K.my(y) + K.my0) / G.FULL; }, top = v(V.b[3]), low = v(V.b[1]), now = performance.now(), whole = false, L = []; while (i < 3 && V.sx * G.FULL / (Math.pow(2, STEPS[i]) * 256) > 1.5) i++;
    for (var deep = i; i >= 0; i--) {
      var z = STEPS[i], n = Math.pow(2, z - 2), l = [], x, y, miss = false, none = false; for (x = Math.floor((V.b[0] / G.FULL + U0) * n); x <= Math.floor((V.b[2] / G.FULL + U0) * n); x++) for (y = Math.max(0, Math.floor(top * n)); y <= Math.min(n - 1, Math.floor(low * n)); y++) {
        var id = z + "/" + (x % n + n) % n + "-" + y; if (!HAS[id]) { none = true; continue; } var o = PIC[id] || (PIC[id] = { id: id }); if (o.im) { o.t = now; l.push([o, x, y]); } else { miss = true; fetchpic(o); }
      }
      L.unshift([n, l]); if (i === deep) whole = !miss; if (!miss && !none) break;      // (the sea has no pictures: it's drawn over them anyway)
    }
    g.save(); K.lay(g, V); g.imageSmoothingQuality = "medium"; L.forEach(function (q) { var n = q[0], w = G.FULL / n, e = 0.5 / V.sx; q[1].forEach(function (a) {
      var x = (a[1] / n - U0) * G.FULL, m = (0.5 - a[2] / n) * G.FULL - K.my0; if (V.mer) return g.drawImage(a[0].im, x - e, -m - e, w + 2 * e, w + 2 * e);
      // (closer by, the map isn't on that projection: in strips, each where it belongs)
      var r = Math.max(4, Math.ceil(w / 45)), h = 1024 / r, k, y0, y1; for (k = 0; k < r; k++) { y0 = K.yof(m - w * k / r); y1 = K.yof(m - w * (k + 1) / r); if (y0 < V.b[1] || y1 > V.b[3]) continue; g.drawImage(a[0].im, 0, k * h, 1024, h, x - e, -y0 - e, w + 2 * e, y0 - y1 + 2 * e); }
    }); }); g.restore(); var P = Object.keys(PIC).map(function (k) { return PIC[k]; }).filter(function (o) { return o.im && o.t !== now && o.id[0] !== "3"; }); if (P.length > 24) P.sort(function (a, b) { return a.t - b.t; }).slice(0, P.length - 24).forEach(function (o) { if (now - o.t < 1500) return; if (o.im.close) o.im.close(); o.im = null; });
    return whole;
  };
  function fetchpic(o) { want(o, function () { return bitmap("z" + o.id + ".webp").then(function (im) { o.im = im; o.t = performance.now(); }); }); }

  /* ---------------- how high the ground is ---------------- */
  function read1(p, o, done) { if (ask[p]) return; ask[p] = 1; var im = new Image(); im.onload = function () { o.im = im; o.only = true; K.relief(o, function (r) { done(r); K.bump(); }); }; im.src = DIR + p + ".webp"; }
  function heights() {
    read1("usa", { q: 25, x0: -125.5, x1: -66, y0: 24, y1: 50 }, function (r) { OVER[0] = r; }); read1("alaska", { q: 50, x0: -180, x1: -129.5, y0: 50.975, y1: 71.6 }, function (r) { OVER[1] = r; }); read1("world", { q: 100, x0: -180, x1: 180, y0: -84.047, y1: 84 }, function (r) { HILLS = r; });
  }
  MORE.height = function (x, y) {
    var o, v; for (o = 0; o < 2; o++) if (OVER[o] && (v = K.lookup(OVER[o], x, y)) !== null) return v < -350 ? 0 : v; if (!HILLS) return null; v = K.lookup(HILLS, x < HILLS.x0 ? x + G.FULL : x, y); return v === null ? null : v < -350 ? 0 : v;
  };

  /* ---------------- magnetic north, anywhere ---------------- */
  // The World Magnetic Model 2025 (NOAA and the British Geological Survey, public domain) for the start of 2027: g and h, by degree and order
  var WMM = [-29327.8, 0, -1391.4, 4502.4, -2579.8, 0, 2940.7, -3189, 1633.3, -839.3, 1358.4, 0, -2412.5, -48.6, 1244.6, 236.9, 422.4, -557.7, 891.8, 0, 794.7, 276.4, 43.7, -125.7, -269.9, 215.2, -1.9, -384.4, -232, 0, 371.7, 44.4, 187.2, 224.6, -137.5, -122.1, -137.6, 46.4, 22.7, 109.9, 64, 0, 63, -17.8, 78.7, 13.6, -113.3, 48, -42.7, -58, 15.5, 12.3, -58.9, 74.5, 79.5, 0, -77.2, -47.7, -9, -13.4, 60.3, -2.6, 15.6, 23.4, 0.9, -9.4, -12.7, -23.9, 15.8, -2.7, 23, 0, 11.2, 6.7, -17.5, -11.6, 3, 10.6, -21.9, -8.9, 17.5, 11.7, 15.4, -0.5, -16.8, -4.6, 1.3, 4.3, 4.6, 0, 7.6, -25.4, 3.2, 12.8, 0.4, 7.7, -3.1, -2.7, -13.1, -4.8, 3, 7, 8.4, -1, -8.5, 1.6, -13.1, 10.2, -1.1, 0, -6.4, 3.3, 0.4, 0, 2.2, 2, -1, 5.5, -1.2, -9.3, -0.9, 0.6, 1.3, -4.2, 0.7, -4, -2.7, 1.3, -3.9, -9.1, 2.9, 0, -1.5, 0, -2.5, 3.1, 2.4, -0.6, -0.6, 0.4, -0.3, 0.5, -0.6, -0.3, -0.1, -1, 0.9, -1.7, -1.2, -2.9, -0.4, -1.8, 2.4, -2.3, -2, 0, -0.2, -1.3, 0.3, 0.7, 1.2, 0.8, -1.3, -1.2, 0.6, -0, 0.8, 0.6, 0.5, -0.1, -0.1, 0.8, -0.4, 0.1, -0.4, -1, -1.3, 0.1, -0.9, 0], LAST = {};
  MORE.wmm = function (la, lo) {
    var id = Math.round(la * 20) + "," + Math.round(lo * 20); if (LAST[id] !== undefined) return LAST[id]; if (Object.keys(LAST).length > 3000) LAST = {};
    var a = 6378.137, f = 1 / 298.257223563, e2 = f * (2 - f), p = Math.max(-89.9, Math.min(89.9, la)) * RAD, sp = Math.sin(p), Rc = a / Math.sqrt(1 - e2 * sp * sp), r = Math.hypot(Rc * Math.cos(p), Rc * (1 - e2) * sp), t = Math.asin(Rc * (1 - e2) * sp / r), s = Math.sin(t), c = Math.cos(t), l = lo * RAD, P = [[1]], d = [[0]], n, m, i = 0, bx = 0, by = 0, bz = 0;
    for (n = 1; n <= 12; n++) { P[n] = []; d[n] = []; for (m = 0; m <= n; m++) {      // (Legendre functions as the model wants them, and how they change with latitude)
      if (n === m) { var z = n === 1 ? 1 : Math.sqrt(1 - 1 / (2 * n)); P[n][n] = z * c * P[n - 1][n - 1]; d[n][n] = z * (c * d[n - 1][n - 1] - s * P[n - 1][n - 1]); }
      else { var k = Math.sqrt(n * n - m * m), u = (2 * n - 1) / k, v = n - 1 > m ? Math.sqrt((n - 1) * (n - 1) - m * m) / k : 0; P[n][m] = u * s * P[n - 1][m] - (v ? v * P[n - 2][m] : 0); d[n][m] = u * (s * d[n - 1][m] + c * P[n - 1][m]) - (v ? v * d[n - 2][m] : 0); }
      var g = WMM[i++], h = WMM[i++], q = Math.pow(6371.2 / r, n + 2), C = Math.cos(m * l), S = Math.sin(m * l); bx -= q * (g * C + h * S) * d[n][m]; by += q * m * (g * S - h * C) * P[n][m] / c; bz -= q * (n + 1) * (g * C + h * S) * P[n][m];
    } }
    var y = p - t, north = bx * Math.cos(y) + bz * Math.sin(y); return LAST[id] = Math.atan2(by, north) / RAD;
  };

  // The first time a map is drawn, and a little later, so that the page itself is there first
  MORE.wake = function () { if (awake) return; awake = true; setTimeout(function () { points(); air(); }, 0); setTimeout(function () { world(0); }, 900); };
  window.ChairFlyingWorld = { load: LOAD, idle: function () { return !busy && !WANT.length; }, pics: PIC, sq: SQ };
})();
