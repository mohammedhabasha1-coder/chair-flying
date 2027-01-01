/*
  CHAIR FLYING - the GPS's approaches, departures, arrivals and airways: the last of the GNX 375's pages.
  Page numbers are those of Garmin's Pilot's Guide (190-02488-01 Rev. C). The procedures themselves are in gps-procdata.js, from the FAA's own file.

  A loaded procedure stands in the flight plan as waypoints that know which procedure they belong to (grp), what they are in it
  (role: iaf, faf, map, mahp) and how they're flown (L). gps.js asks here how to fly those legs: MORE.leg, MORE.follow, MORE.phase.
  For practice on the ground only, not for navigation.
*/
(function () {
  "use strict";
  var GPS = window.ChairFlyingGPS, Z = window.ChairFlyingGPSProc; if (!GPS || !Z || !GPS.kit) return;
  var K = GPS.kit, MORE = K.MORE, PG = K.PG, I = K.I, T = K.T, N = K.N, key = K.key, line = K.line, circ = K.circ, poly = K.poly, rr = K.rr, gc = K.gc, mag = K.mag, d3 = K.d3, mi = K.mi, mod = K.mod, clamp = K.clamp, own = K.own, go = K.go, top = K.top, S = K.S, pt = K.pt, wide = K.wide, sym = K.sym;
  var RAD = K.RAD, FT = K.FT, VAR = K.VAR, CY = K.CY, MG = K.MG, GN = K.GN, WH = K.WH, LB = K.LB, BK = K.BK, X0 = K.X0, GY = "#8d9296";
  // A published course is magnetic, by the magnetic north the FAA uses at that airport: 3 degrees east where the list says nothing. At McKinney it's the
  // app's own, which puts the final approach courses right on the runway
  function tru0(m, a) { var v = Z["var"] && a && Z["var"][a.id]; return mod(+m + (!a || a.id === "KTKI" ? VAR : v === undefined ? 3 : v), 360); }
  function off(a, b) { return mod(a - b + 180, 360) - 180; }                      // how far a lies to the right of b, in degrees
  function root(w) { return w.base || w; }
  function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

  /* ---------------- the places it goes by ---------------- */
  var RAW = Z.fx.split(" "), FX = [];
  // One of its fixes. The same object as the GPS's own waypoint where there is one, so that they're one and the same everywhere
  function fx(i) {
    i = parseInt(i, 36); if (FX[i]) return FX[i]; var f = RAW[i].split(","), w = { k: f[3], id: f[0], name: "", city: "", st: "TX", la: f[1] / 1e5, lo: f[2] / 1e5, rw: [], fq: [] }; w.x = K.px(w.lo); w.y = K.py(w.la);
    if (w.k === "R") { w.el = +f[4] || 0; w.tch = +f[5] || 50; } else { var q = (K.BY[w.id] || []).filter(function (o) { return o.k === w.k && dist(o, w) < 0.3; })[0]; if (q) w = q; else if (w.k !== "I" && w.k !== "A") { q = (Z.nav || {})[w.id]; if (q) { w.name = q[0]; w.t = q[1]; w.f = q[2]; w.dec = q[3]; w.use = q[4]; w.st = q[5]; w.city = q[6]; } else if (w.k === "V") { w.t = "VOR"; w.dec = 0; } else if (w.k === "N") w.t = "NDB"; } }
    return FX[i] = w;
  }
  function apt(id) { return (K.BY[id] || []).filter(function (w) { return w.k === "A"; })[0] || null; }
  // The two ends of an airport's runways: { "18": {x, y, crs, len}, ... }
  function ends(a) {
    if (a.ends) return a.ends; var r = {}; (a.rw || []).forEach(function (q) { if (!q.xy) return; [0, 1].forEach(function (e) { if (!/^\d/.test(q[e])) return; var x = q.xy[e * 2], y = q.xy[e * 2 + 1], u = q.xy[2 - e * 2], v = q.xy[3 - e * 2]; r[q[e]] = { x: x, y: y, crs: mod(Math.atan2(u - x, v - y) / RAD, 360), len: q[2] }; }); }); return a.ends = r;
  }
  var RWYS = {};
  function runway(a, name) {                                                     // the waypoint RW18 of this airport. 13B: either one of the two
    var id = a.id + name; if (RWYS[id]) return RWYS[id]; var e = ends(a), q = e[name] || (/B$/.test(name) ? e[name.slice(0, -1) + "L"] || e[name.slice(0, -1) + "R"] || e[name.slice(0, -1)] : null), i, w = null;
    for (i = 0; i < RAW.length && !w; i++) if (RAW[i].indexOf("RW" + name + ",") === 0) { var o = fx(i.toString(36)); if (dist(o, a) < 5) w = o; }
    if (!w) { q = q || a; w = K.at(q.x, q.y); w.x = q.x; w.y = q.y; w.k = "R"; w.id = "RW" + name; w.name = ""; w.city = ""; w.st = a.st; w.el = a.el; w.tch = 50; w.rw = []; w.fq = []; } return RWYS[id] = w;
  }

  /* ---------------- the lists ---------------- */
  var KIND = { A: "apr", D: "dep", S: "arr" }, WORD = { A: "Approach", D: "Departure", S: "Arrival", Y: "Airway" };
  function all(k, a) { return (a && Z[KIND[k]][a.id] || []).map(function (e) { if (typeof e !== "string") return e; var q = e.slice(1).split(","); return Z[KIND[k]][q[0]][+q[1]]; }); }
  var TYPE = { I: "ILS", L: "LOC", R: "RNAV", S: "VOR", V: "VOR", D: "VOR/DME", N: "NDB", Q: "NDB/DME", B: "LOC BC", X: "LDA", U: "SDF", P: "GPS", J: "GLS", T: "TACAN", VDM: "VOR/DME", RNV: "RNAV", VOR: "VOR", NDB: "NDB", LOC: "LOC" };
  // An approach's name on the page: n, and for a GPS one lv: what it can guide you down to (with a WAAS receiver)
  function named(e) {
    if (e.nm) return e.nm; if (e.vis) return e.nm = { n: "Visual " + e.vis, rw: e.vis, lv: "VISUAL", t: "VIS" };
    var m = /^([A-Z])(\d\d[LCR]?)-?([A-Z]?)$/.exec(e[0]), c = !m && /^([A-Z]+)-([A-Z])$/.exec(e[0]), o = m ? { n: TYPE[m[1]] + " " + m[2] + (m[3] ? " " + m[3] : ""), rw: m[2], t: m[1] } : c ? { n: TYPE[c[1]] + "\u2013" + c[2], rw: "", t: c[1] } : { n: e[0], rw: "", t: "" }, x = e[2] || {};
    if (o.t === "R" || o.t === "RNV" || o.t === "P") { var lv = x.lv || ["LNAV"], v = /,-\d/.test(final(e)); o.gps = true; o.lv = lv.indexOf("LPV") >= 0 ? "LPV" : lv.indexOf("LP") >= 0 ? v ? "LP+V" : "LP" : lv.indexOf("LNAV/VNAV") >= 0 ? "L/VNAV" : v && o.rw ? "LNAV+V" : "LNAV"; } return e.nm = o;
  }
  function final(e) { var r = e[1].filter(function (q) { return q[0] !== "A"; })[0]; return r ? r[2] : ""; }
  function text(e) { var o = named(e); return o.n + (o.gps ? " GPS " + o.lv : ""); }
  function nameAt(g, e, x, y, z, col, al, max) {                                  // (its GPS stands small in the middle, p. 190)
    var o = named(e); if (!o.gps) { T(g, o.n, x, y, z, col, al, max); return; } var q = z, a, b, c, w; do { a = wide(g, o.n + " ", q); b = wide(g, "GPS", q * 0.62); c = wide(g, " " + o.lv, q); w = a + b + c; q -= 0.5; } while (max && w > max && q > 9); q += 0.5; x -= al === "center" ? w / 2 : al === "right" ? w : 0; T(g, o.n, x, y, q, col); T(g, "GPS", x + a, y + q * 0.12, q * 0.62, col); T(g, o.lv, x + a + b + wide(g, " ", q), y, q, col);
  }
  var ORDER = ["I", "L", "B", "X", "U", "R", "RNV", "P", "D", "VDM", "S", "V", "VOR", "Q", "N", "NDB"];
  // An airport's approaches: the published ones, then a visual one for each runway. RNP ones aren't there: they need special approval (H)
  function approaches(a) {
    if (a.aprs) return a.aprs; var l = all("A", a).filter(function (e) { return !/^H/.test(e[0]); }).slice(); l.sort(function (p, q) { var c = named(p), d = named(q); return ORDER.indexOf(c.t) - ORDER.indexOf(d.t) || (c.n < d.n ? -1 : 1); });
    return a.aprs = l.concat(a.kind ? [] : Object.keys(ends(a)).sort().map(function (r) { return { vis: r }; }));
  }
  function trans(k, e) { return e.vis ? ["STRAIGHT"] : e[1].filter(function (r) { return (k === "A" ? /A/ : k === "D" ? /[36V]/ : /[14]/).test(r[0]) && r[1]; }).map(function (r) { return r[1]; }); }
  function rways(k, e) { return e[1].filter(function (r) { return (k === "D" ? /[14T]/ : /[36]/).test(r[0]) && /^RW/.test(r[1]); }).map(function (r) { return r[1]; }); }
  function reversal(e, tr) { var r = !e.vis && e[1].filter(function (q) { return q[0] === "A" && q[1] === tr; })[0], m = r && /(?:^|;)HF,(\w+)/.exec(r[2]); return m ? fx(m[1]).id : null; }      // (a hold that turns you round: you may leave it out, p. 195)
  MORE.hasproc = function (w) { return w.k === "A" && !!(approaches(w).length || all("D", w).length || all("S", w).length); };

  /* ---------------- from the list of legs to waypoints ---------------- */
  function put(l, g, b, L) { var w = Object.create(b); w.base = b; w.grp = g; w.L = L; w.role = ""; l.push(w); return w; }
  function role(w, ro, f) {
    if (/[ACD]/.test(ro) && !w.role) w.role = "iaf"; if (/F/.test(ro)) w.role = "faf"; if (/M/.test(ro)) { w.role = "map"; w.L.mp = true; } if (/Y/.test(ro)) w.fly = true; if (f && f[6]) { var a = /^([+\-JHV]?)(\d+)/.exec(f[6]); if (a) w.L.alt = +a[2]; }
  }
  function made(l, g, L, id) { var w = { k: "C", id: id, name: "", city: "", st: "TX", grp: g, L: L, role: "", x: 0, y: 0, la: 0, lo: 0, rw: [], fq: [] }; l.push(w); return w; }
  function walk(g, parts, l, el) {
    var ms = false; l = l || [];
    parts.forEach(function (str) {
      if (str) str.split(";").forEach(function (t) {
        var f = t.split(","), p = f[0], b = f[1] ? fx(f[1]) : null, ro = f[2] || "", w = l[l.length - 1], c = f[4] ? tru0(f[4], g.apt) : null, mc = f[4] ? +f[4] : null, same = !!(w && b && w.base === b), was = l.length; if (/m/.test(ro)) ms = true;
        function fixed() { return same ? w : put(l, g, b, { p: l.length ? "TF" : "IF", c: null, mc: null }); }
        if (p === "IF" || p === "FC") { if (p === "IF" && !same && w && w.L && w.L.p === "PI") return; role(fixed(), ro, f); }
        else if (p[0] === "H") { w = fixed(); if (/A/.test(ro)) role(w, "A"); var d = f[5] || "T1"; if (p !== "HF" || g.rev !== false) w.hold = { w: w, crs: c, mc: mc, out: false, turn: f[3] === "L" ? -1 : 1, type: d[0] === "T" ? "T" : "D", time: d[0] === "T" ? +d.slice(1) * 60 : 60, dis: d[0] === "T" ? 4 : +d, efc: 0, efcset: false, once: p === "HF", apr: true }; if (ms) w.role = "mahp"; }
        else if (p === "PI") { role(fixed(), ro, f); made(l, g, { p: p, c: c, turn: f[3] === "L" ? -1 : 1, max: +f[5] || 10 }, "Proc Turn"); }
        else if (/^[CVF][AIM]$/.test(p)) { if (p[0] === "F" && !same) fixed(); var a = /(\d+)/.exec(f[6] || ""); made(l, g, { p: p, c: c, mc: mc, h: p[0] === "V", turn: f[3], alt: a ? +a[1] : null }, /A$/.test(p) ? (a ? a[1] : "") + "FT" : /I$/.test(p) ? "INTCPT" : "MANSEQ"); }
        else { if (same && !w.hold && !f[9]) { role(w, ro, f); return; } w = put(l, g, b, { p: p, c: p === "AF" ? null : c, mc: p === "AF" ? null : mc, turn: f[3] }); if (f[9]) { w.L.ctr = fx(f[9]); w.L.dir = f[3] === "L" ? -1 : 1; w.L.mc = w.L.c = null; } role(w, ro, f); }
        for (; was < l.length; was++) if (ms) l[was].ms = true; 
      });
    });
    where(l, el || 0); return l;
  }
  // Where the made-up ones lie: the end of a climb, the spot where one course meets the next, the procedure turn. (A climb: 400 feet a mile)
  function where(l, el) {
    l.forEach(function (w, i) {
      var L = w.L, a = l[i - 1], n = l[i + 1], d = 3, u = L.c * RAD, up; if (w.k !== "C" || !a) return;
      if (/A$/.test(L.p)) { up = a.k === "R" || a.L.mp ? (a.el || el) + 40 : a.L && a.L.alt || el; d = clamp((L.alt - up) / 400, 0.4, 15); }
      else if (/M$/.test(L.p)) d = 6; else if (L.p === "PI") { turnAt(w, a, n); return; }
      else if (n && n.L.c !== null && n.L.c !== undefined) { var v = n.L.c * RAD, q = Math.sin(u) * Math.cos(v) - Math.cos(u) * Math.sin(v), t = Math.abs(q) < 0.05 ? 0 : ((n.x - a.x) * Math.cos(v) - (n.y - a.y) * Math.sin(v)) / q; if (t > 0.4 && t < 60) d = t; }
      spot(w, a.x + Math.sin(u) * d, a.y + Math.cos(u) * d);
    });
  }
  function spot(w, x, y) { var q = K.at(x, y); w.x = x; w.y = y; w.la = q.la; w.lo = q.lo; }
  // The procedure turn: out along the course for three and a half miles, 45 degrees off it for a minute, a half turn, and back to the course
  function turnAt(w, a, n) {
    var L = w.L, out = mod(L.c + 45 * L.turn, 360), u = out * RAD, v = L.c * RAD, r = 0.55, p = [[a.x, a.y]], x = a.x + Math.sin(u) * 3.5, y = a.y + Math.cos(u) * 3.5, i, b, cx, cy; p.push([x, y]); x += Math.sin(v) * 1.6; y += Math.cos(v) * 1.6; p.push([x, y]);
    cx = x + Math.sin(v + 90 * RAD * L.turn) * r; cy = y + Math.cos(v + 90 * RAD * L.turn) * r; for (i = 1; i <= 12; i++) { b = v - 90 * RAD * L.turn + i * 15 * RAD * L.turn; p.push([cx + Math.sin(b) * r, cy + Math.cos(b) * r]); }
    x = p[14][0]; y = p[14][1]; var e = (x - a.x) * Math.cos(u) - (y - a.y) * Math.sin(u), s = Math.abs(e) / Math.sin(45 * RAD); p.push([x - Math.sin(v) * s, y - Math.cos(v) * s]);      // (e: how far off the course the half turn ends)
    L.pts = p; L.out = out; spot(w, p[15][0], p[15][1]);
  }
  // A procedure as waypoints. k: A approach, D departure, S arrival. tr: "" is vectors for an approach
  function build(k, a, e, tr, rw, rev) {
    var g = { t: k, apt: a, e: e, tr: tr || "", rw: rw || "", rev: rev }, l, i, f; if (e.vis) return visual(g, a, e.vis, tr);
    function part(re, name) { var r = e[1].filter(function (q) { return re.test(q[0]) && (name === undefined || q[1] === name); })[0]; return r ? r[2] : ""; }
    if (k === "A") {
      g.name = text(e); g.lv = named(e).gps ? named(e).lv : ""; l = walk(g, [tr ? part(/A/, tr) : "", final(e)], null, a.el); l.forEach(function (w) { if (w.role === "faf" && !g.faf) g.faf = w; if (w.role === "map") g.map = w; }); if (!tr && g.faf) l = l.slice(l.indexOf(g.faf));
      var x = e[2] || {}, m = /,(-\d\.?\d*)(?:$|;|,)/.exec(final(e)); if (g.map && g.map.k === "R" && /V$/.test(g.lv)) { g.gpa = x.gpa || (m ? -m[1] : 3); g.tch = x.tch || g.map.tch || 50; }
    } else if (k === "D") {
      l = []; if (rw) put(l, g, runway(a, rw.slice(2)), { p: "IF", c: null, mc: null }); walk(g, [rw ? part(/[14T]/, rw) : "", part(/[25]/), tr ? part(/[36V]/, tr) : ""], l, a.el); g.name = (rw || "ALL") + "." + e[0] + (tr ? "." + tr : "");
    } else { l = walk(g, [tr ? part(/[14]/, tr) : "", part(/[25]/), rw ? part(/[36]/, rw) : ""], null, a.el); g.name = (tr ? tr + "." : "") + e[0] + "." + (rw || "ALL"); }
    for (i = 0; i < l.length; i++) { f = l[i]; if (f.hold && !f.hold.once && i) { var b = l[i - 1], q = b.k !== "C" && gc(f, b).d > 0.1 ? mod(gc(f, b).b + 180, 360) : null; if (q !== null && Math.abs(off(q, f.hold.crs)) < 4) f.hold.crs = q; } } return { g: g, l: l };
  }
  // The visual approach (p. 205): the way down the FAA publishes for that runway, or 3 degrees to 50 feet over its end, unless something stands in the way within 3 miles of it
  function visual(g, a, r, tr) {
    var b = runway(a, r), e = ends(a)[r], u = e.crs * RAD, l = [], c = e.crs; g.lv = "VISUAL"; g.name = "Visual " + r; var pub = (Z.apr[a.id] || []).filter(function (q) { return q[2] && q[2].gpa && named(q).rw === r; })[0]; g.gpa = pub ? pub[2].gpa : 3; g.tch = pub && pub[2].tch || 50;
    function fix(id, d) { var w = { k: "I", id: id, name: "", city: "", st: a.st, rw: [], fq: [], made: true }; spot(w, b.x - Math.sin(u) * d, b.y - Math.cos(u) * d); return w; }
    if (tr) role(put(l, g, fix("STRGHT", 5), { p: "IF", c: null, mc: null }), "A"); g.faf = put(l, g, fix("FINAL", 2.5), { p: l.length ? "CF" : "IF", c: c, mc: null }); role(g.faf, "F"); g.map = put(l, g, b, { p: "CF", c: c, mc: null }); role(g.map, "MY"); g.clear = clearTo(a, b, e, g); if (g.clear < 3) g.gpa = 0; return { g: g, l: l };
  }
  function clearTo(a, b, e, g) {                                                    // how far out the way down is clear of the ground and of what stands on it, in miles (at most 28)
    var u = e.crs * RAD, best = 28, el = b.el || a.el, O = MORE.obst ? MORE.obst().o : [], d; function high(d) { return el + g.tch + d * FT * Math.tan(g.gpa * RAD); }
    for (d = 0.5; d < 28; d += 0.25) if ((K.height(b.x - Math.sin(u) * d, b.y - Math.cos(u) * d) || 0) > high(d) - 100) { best = d; break; }
    O.forEach(function (o) { var x = b.x - o[0], y = b.y - o[1], d = x * Math.sin(u) + y * Math.cos(u), q = Math.abs(x * Math.cos(u) - y * Math.sin(u)); if (d > 0.1 && d < best && q < 0.08 + d * 0.03 && o[3] > high(d) - Math.min(100, d * 150)) best = d; }); return best;
  }

  /* ---------------- into the flight plan and out of it (p. 182: departure, en route, arrival, approach) ---------------- */
  function groups(s, t) { var r = []; s.fpl.forEach(function (w) { if (w.grp && (!t || w.grp.t === t) && r.indexOf(w.grp) < 0) r.push(w.grp); }); return r; }
  function loaded(s, t) { return groups(s, t)[0] || null; }
  function first(P, f) { for (var i = 0; i < P.length; i++) if (f(P[i])) return i; return -1; }
  function join(P) {                                                             // the same waypoint twice in a row: once is enough. The one that belongs to a procedure stays
    for (var i = 1; i < P.length; i++) { var a = P[i - 1], b = P[i]; if (root(a) !== root(b) || a.grp && a.grp === b.grp) continue; if (a.grp && !b.grp) P.splice(i, 1); else P.splice(i - 1, 1); i--; } return P;
  }
  function settle(A, s, P) {                                                     // the new list, and still on the way to where you were going
    var on = s.dto ? s.dto.w : s.leg > 0 ? s.fpl[s.leg] : null, was = s.fpl.length > 1 || s.dto, i; s.fpl = P; s.ptk = null; s.holds = s.holds.filter(function (h) { return P.indexOf(h.w) >= 0; });
    i = on ? P.indexOf(on) : -1; if (i < 0 && on) i = first(P, function (w) { return root(w) === root(on); }); if (s.dto) { if (i >= 0) { s.dto.w = P[i]; s.leg = i; } else s.leg = Math.min(s.leg, Math.max(0, P.length - 1)); return; }
    if (i > 0) { s.leg = i; if (P[i] !== on) K.free(s); return; } K.free(s); s.leg = P.length < 2 ? 0 : was ? K.closestLeg(A) || 1 : 1;
  }
  function load(A, s, b) {
    var g = b.g, P = s.fpl.filter(function (w) { return !(w.grp && w.grp.t === g.t); }), l = b.l, i, a = g.apt, n = P.length, to = s.dto ? s.dto.w : s.leg > 0 ? s.fpl[s.leg] : null, from = !s.dto && s.leg === 1 && s.fpl[0] === a;
    if (g.t === "D") { if (P[0] === a) P.shift(); P = (l[0] && l[0].k === "R" ? [] : [a]).concat(l, P); }      // (one that begins with vectors: from the airport)
    else if (g.t === "A") { if (n && P[n - 1] === a && to !== a) P.pop(); P = P.concat(l); }      // (the airport itself goes, unless you're on your way there: then you fly to it first. The GTN's guide, 6-11)
    else { i = first(P, function (w) { return w.grp && w.grp.t === "A"; }); if (i < 0) { if (P[n - 1] === a) P.pop(); P = P.concat(l, [a]); } else P = P.slice(0, i).concat(l, P.slice(i)); }
    settle(A, s, join(P)); if (s.dto || !(g.t === "S" && to === a || g.t === "D" && from)) return;                  // (the leg you're on now goes to the first of the new ones, as with any waypoint you put in it)
    i = Math.max(1, first(s.fpl, function (w) { return w.grp === g; })); if (i < s.fpl.length) { K.free(s); s.leg = i; }
  }
  function unload(A, s, g) {
    var P = s.fpl.filter(function (w) { return w.grp !== g; }), a = g.apt; if (g.t === "A" && P[P.length - 1] !== a) P.push(a); if (g.t === "D" && P[0] !== a) P.unshift(a); settle(A, s, join(P)); if (s.dto && s.dto.w.grp === g) { s.dto = null; K.free(s); s.leg = K.closestLeg(A); K.planned(A); }
  }
  function begin(A, s, w) { K.direct(A, w); K.jump(s, "fpl"); }
  function activate(A, s, g) {                                                   // Activate Approach: straight to where it begins. With vectors: the final course, made longer
    if (g.t === "A" && !g.tr) { vectors(A, s, g); return; } var w = s.fpl.filter(function (q) { return q.grp === g && q.k !== "C" && !(g.t === "D" && q.k === "R"); })[0]; if (w) begin(A, s, w);
  }
  function vectors(A, s, g) { if (!g.faf || s.fpl.indexOf(g.faf) < 0) return; var o = own(A); s.dto = null; K.free(s); s.leg = s.fpl.indexOf(g.faf); s.vtf = true; if ((g.faf.x - o.x) * Math.sin(course(g) * RAD) + (g.faf.y - o.y) * Math.cos(course(g) * RAD) < 0) s.sq = "vtf"; s.pan = s.ge = null; K.jump(s, "fpl"); }
  function missed(A, s) {                                                        // before the missed approach point: it goes on by itself when you get there. After it: now (p. 193)
    var g = loaded(s, "A"), n = K.nav(A); if (!g || !g.map) return; if (s.sq === "map") { s.sq = false; K.onward(s, n, own(A)); return; } if (n && n.w === g.map || s.fpl.indexOf(g.map) > s.leg) { s.ma = true; if (!s.dto && s.fpl[s.leg] !== g.map) { K.free(s); s.ma = true; s.leg = s.fpl.indexOf(g.map); } }
  }
  function course(g) { var P = g.map ? [g.faf, g.map] : null; if (!P || !P[0]) return 0; if (g.map.L.c !== null && gc(P[0], P[1]).d < 0.5) return g.map.L.c; return mod(gc(P[1], P[0]).b + 180, 360); }      // (true)

  /* ---------------- flying its legs ---------------- */
  // Which way the leg to P[i] goes at its end: along the ground from fix to fix, or the course on the chart where there's no fix before it
  function along(P, i) { var w = P[i], a = P[i - 1], l = w.L, b = a && gc(a, w).d > 0.03 ? mod(gc(w, a).b + 180, 360) : null; if (l && l.c !== null && l.c !== undefined && (b === null || a.k === "C" || Math.abs(off(b, l.c)) > 8)) return l.c; return b === null ? 0 : b; }
  MORE.dtk = function (P, i) {
    var w = P[i], l = w.L, c; if (l && l.ctr) { var a = P[i - 1], q = Math.atan2(a.x - l.ctr.x, a.y - l.ctr.y) / RAD + 90 * l.dir; return mag(q, a); } if (l && l.pts) return mag(l.out, a); c = along(P, i); return l && l.mc && K.un().nav === "M" && Math.abs(off(l.mc, c - K.vary(w))) < 8 ? Math.round(l.mc) || 360 : mag(c, P[i - 1] || w);
  };
  function bend(w, a) { var l = w.L, c = l.ctr, r = dist(w, c), q = Math.atan2(a.x - c.x, a.y - c.y) / RAD, e = Math.atan2(w.x - c.x, w.y - c.y) / RAD, d = mod((e - q) * l.dir, 360), p = [[a.x, a.y]], i, n = Math.max(2, Math.ceil(d / 4)); for (i = 0; i <= n; i++) p.push([c.x + Math.sin((q + d * i / n * l.dir) * RAD) * r, c.y + Math.cos((q + d * i / n * l.dir) * RAD) * r]); return p; }
  var NOW = null;                                                                 // the leg you're on, and where you were when it began
  MORE.path = function (P, i) { var w = P[i], a = P[i - 1], l = w.L; if (!l || !a) return null; if (l.pts) return l.pts; if (l.ctr) return l.arc || (l.arc = bend(w, a)); if (NOW && NOW.w === w && (l.p === "DF" || w.k === "C")) return [[NOW.o.x, NOW.o.y], [w.x, w.y]]; return null; };
  MORE.leg = function (A, s, L, o) {
    var w = L.w, l = w.L, i = s.fpl.indexOf(w), n = {}, c, a, u, t, d; if (L.d || L.W || i < 0) return null; if (s.vtf && w.grp) { c = course(w.grp); return { P: w, c: c, n: { dtk: pub(w.grp.map, c) } }; } if (!l) return null;
    a = s.lg0 && s.lg0.i === i ? s.lg0 : L.a; NOW = s.lg0 && s.lg0.i === i ? { w: w, o: s.lg0 } : null;
    if (l.pts) { d = track(s, w, l.pts, o); d.n.dis *= real(s.fpl, i); return d; }
    if (w.k === "C") {
      c = l.c; u = c * RAD; n.dtk = pub(w, c); n.susp = !/I$/.test(l.p); if (/M$/.test(l.p)) return { P: a, c: c, n: n };      // (away from where it began, until you say so)
      t = (o.x - a.x) * Math.sin(u) + (o.y - a.y) * Math.cos(u); d = Math.max(dist(w, L.a), t + 0.1); return { P: away(a, u, d), c: c, n: n };
    }
    if (l.ctr) { var q = Math.atan2(o.x - l.ctr.x, o.y - l.ctr.y) / RAD, e = Math.atan2(w.x - l.ctr.x, w.y - l.ctr.y) / RAD, r = dist(w, l.ctr); d = mod((e - q) * l.dir, 360); if (d > 300) d -= 360; c = mod(q + 90 * l.dir, 360); u = q * RAD; t = d * RAD * r; return { P: away({ x: l.ctr.x + Math.sin(u) * r, y: l.ctr.y + Math.cos(u) * r }, c * RAD, t), c: c, n: { dis: Math.abs(t) * real(s.fpl, i), brg: mag(gc(o, w).b), arc: l.dir } }; }
    if (l.p === "DF") { if (gc(a, w).d < 0.05) return null; c = mod(gc(w, a).b + 180, 360); return { P: w, c: c, n: {} }; }
    c = along(s.fpl, i); if (!i) return null; return { P: w, c: c, n: { dtk: pub(w, c) } };
  };
  function real(P, i) { var l = P[i].L, p = l.pts || MORE.path(P, i), d = 0, k; if (l.sc) return l.sc; for (k = 1; k < p.length; k++) d += Math.hypot(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1]); return l.sc = d > 0.01 ? K.far(P, i) / d : 1; }      // (a mile on the flat map in real miles: they're the same at McKinney only)
  function away(a, u, d) { var x = a.x + Math.sin(u) * d, y = a.y + Math.cos(u) * d, q = K.at(x, y); q.x = x; q.y = y; return q; }
  function pub(w, c) { var m = w && w.L && w.L.mc; return m && K.un().nav === "M" && Math.abs(off(m, c - K.vary(w))) < 8 ? Math.round(m) || 360 : mag(c, w); }
  // Along a line of short pieces (the procedure turn): the closest piece from where you were
  function track(s, w, p, o) {
    if (!s.pt || s.pt.w !== w) s.pt = { w: w, k: 1 }; var k = s.pt.k, best = 1e9, i, j = k, f = null; for (i = k; i < Math.min(p.length, k + 4); i++) { var x = p[i][0] - p[i - 1][0], y = p[i][1] - p[i - 1][1], z = Math.hypot(x, y) || 1e-6, t = clamp(((o.x - p[i - 1][0]) * x + (o.y - p[i - 1][1]) * y) / z / z, 0, 1), d = Math.hypot(p[i - 1][0] + x * t - o.x, p[i - 1][1] + y * t - o.y) + (i - k) * 0.02; if (d < best) { best = d; j = i; f = { u: Math.atan2(x, y), q: [p[i - 1][0] + x * t, p[i - 1][1] + y * t], r: z * (1 - t) }; } }
    s.pt.k = j; var left = f.r; for (i = j + 1; i < p.length; i++) left += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return { P: away({ x: f.q[0], y: f.q[1] }, f.u, left), c: mod(f.u / RAD, 360), n: { dis: left, brg: mag(gc(o, w).b) } };
  }
  // On to the next one? true: this has been seen to here
  MORE.follow = function (A, s, n, o, arrive) {
    var w = n.w, l = w.L, i = s.fpl.indexOf(w), x; if (s.sq === "vtf") { if (n.along > 0 && Math.abs(n.xtk) < n.full) s.sq = false; return true; } if (s.sq) return true; if (!l) return false;
    if (n.d && w.k !== "C" && !l.mp) return false;
    if (l.mp) { if (n.along > 0.02 || Math.abs(n.xtk) > 2.5) return true; if (s.ma || !w.grp.map) { K.onward(s, n, o); return true; } s.sq = "map"; if (s.fpl[i + 1] && s.fpl[i + 1].ms) s.pop = { k: "box", t: ["Missed Approach Waypoint Reached", "Automatic Waypoint Sequencing Suspended"], keys: [["Remain|Suspended", function () { }], ["Activate GPS|Missed Approach", function () { missed(A, s); }]] }; return true; }
    if (l.pts) { if (n.along < arrive) K.onward(s, n, o); return true; }
    if (w.k === "C") {
      if (/A$/.test(l.p)) { if (o.alt >= l.alt) K.onward(s, n, o); return true; } if (/M$/.test(l.p)) return true; x = s.fpl[i + 1]; if (!x) return true;
      var c = along(s.fpl, i + 1), u = c * RAD, e = (o.x - x.x) * Math.cos(u) - (o.y - x.y) * Math.sin(u), z = Math.sin((o.trk - c) * RAD), r = A.gs / 60 / Math.PI * (1 - Math.cos((o.trk - c) * RAD)); if (Math.abs(e) < 0.05 || e * z < 0 && Math.abs(e) < r || s.icp !== undefined && s.icp * e < 0 && Math.abs(e) < 1) { s.icp = undefined; K.onward(s, n, o); } else s.icp = e; return true;      // (e: how far you are to the right of the next course)
    }
    return !!w.fly && !n.hold && n.along > 0.03;                                  // (one you fly over: not before you're there)
  };
  // What the bar says, how wide the needle's scale is, and the way down (p. 184, 199)
  MORE.phase = function (A, s, n, o) {
    var w = n.w, g = w.grp, P = s.fpl, i = P.indexOf(w), a = loaded(s, "A"), t = a || loaded(s, "S"), d = loaded(s, "D"), dd = Math.min(t ? gc(o, t.apt).d : 99, d ? gc(o, d.apt).d : 99), q, m, c, x, z; n.obsok = !(g && g.t === "A");
    function wide1(v) { n.full = s.cdi ? Math.min(s.cdi, v) : v; } if (dd < 31) { n.phase = "TERM"; wide1(Math.min(n.full, clamp(dd - 29, 1, 2))); }
    if (n.obs || !g || i < 0) { n.term = n.phase !== "ENR"; return; }
    if (g.t === "D") { q = first(P, function (v) { return v.grp === g; }); for (z = true, m = q; m < i; m++) if (!/[CR]/.test(P[m].k)) z = false; if (z && !n.d) { n.phase = "DPRT"; wide1(0.3); } }
    if (g.t === "A" && g.map) {
      m = P.indexOf(g.map); q = g.faf ? P.indexOf(g.faf) : m; c = course(g); x = ((g.map.x - o.x) * Math.sin(c * RAD) + (g.map.y - o.y) * Math.cos(c * RAD));      // (x: how far it still is to the end of the runway)
      if (w.ms) { z = w; if (i === m + 1 || P.slice(m + 1, i + 1).every(function (v) { return v.k === "C" || Math.abs(off(v.L.c === null ? c : v.L.c, c)) < 3 && v.L.p !== "DF"; })) { n.phase = "MAPR"; wide1(0.3); } }
      else if (g.lv && i >= q && i <= m || g.lv && i < 0) {
        var v = 350 / FT + Math.max(0, x) * Math.tan(2 * RAD), f = 0.3, on = true; if (x < -1.1) v = 0.3; if (s.vtf) f = Math.min(1, v); else { f = Math.min(0.3, v); if (i === q) { z = 350 / FT + dist(g.faf, g.map) * Math.tan(2 * RAD); z = Math.min(0.3, z); f = n.along > 2 ? 1 : z + (1 - z) * clamp(n.along / 2, 0, 1); on = n.along <= 2; } }
        if (s.vtf && Math.abs(n.xtk) > f) { wide1(f); on = false; } else if (on || s.vtf) { n.phase = s.ma ? "MAPR" : g.lv; wide1(s.ma ? Math.min(0.3, f) : f); }
        if (g.gpa && !s.ma && x > 0 && (s.vtf || n.along < 8 || i > q) && x < 28 && !(g.clear < x) && Math.abs(n.xtk) < Math.max(1, n.full * 2)) { z = (g.map.el || g.apt.el) + g.tch + x * FT * Math.tan(g.gpa * RAD); n.gp = { alt: z, gpa: g.gpa, dev: (z - o.alt) / clamp(x * FT * Math.tan(g.gpa / 4 * RAD), 45, 492) }; }
      }
    }
    if (n.d && g.t === "A" && w === g.faf && g.lv && n.dis < 2) n.phase = g.lv; n.term = n.phase !== "ENR";
  };
  // SUSP and UNSUSP, when it isn't about a hold (p. 145)
  MORE.nobs = function (n) { return !!(n.w.grp && n.w.grp.t === "A") || n.w.k === "C"; };
  MORE.susp = function (A, s) { var n = K.nav(A); if (!n) return; if (s.sq === "map") missed(A, s); else if (s.sq) s.sq = false; else if (n.susp) K.onward(s, n, own(A)); else s.sq = "you"; };
  // The course made longer: into the final approach (vectors), and past the missed approach point
  MORE.more = function (A, s, n, lines) {
    if (!n || !n.w.grp || n.d && !s.sq) return; var w = n.w, c = n.crs * RAD; if (s.vtf) { var d = Math.max(20, n.dis * 1.3); lines.push([{ x: w.x - Math.sin(c) * d, y: w.y - Math.cos(c) * d }, w, MG, 4]); } if (s.sq === "map" || s.ma && w.L && w.L.mp) lines.push([w, { x: w.x + Math.sin(c) * 12, y: w.y + Math.cos(c) * 12 }, s.sq ? MG : GY, 3]);
  };
  // Ten seconds before a turn: "DTK 314 in 8 s", then "now" (p. 200)
  MORE.toast = function (A, s, n) {
    if (!n || n.obs || n.susp || n.ho || n.hold || s.vtf && n.along < 0 || A.gs < 30) return null; var P = s.fpl, i = P.indexOf(n.w), x = P[i + 1]; if (!x || i < 0 || n.w.L && (n.w.L.mp && !s.ma || /[AM]$/.test(n.w.L.p) && n.w.k === "C") || x.L && x.L.h && x.L.c === null) return null;
    var c = MORE.dtk(P, i + 1), m = Math.max(0.15, A.gs / 3600 * 9), t = (n.along - (n.w.fly ? 0 : m)) / A.gs * 3600; if (Math.abs(off(c, n.dtk)) < 3 || t > 10.5 || n.along < 0) return null; return "DTK " + d3(c) + (t >= 1 ? " in " + Math.round(t) + " s" : " now");
  };

  /* ---------------- the Procedures pages (p. 181) ---------------- */
  function dest(A, s) { var g = loaded(s, "A") || loaded(s, "S"), i; if (g) return g.apt; for (i = s.fpl.length - 1; i >= 0; i--) if (s.fpl[i].k === "A") return s.fpl[i]; if (s.dto && s.dto.w.k === "A") return s.dto.w; return near(A, function (w) { return approaches(w).length > 0; }); }
  function origin(A, s) { var g = loaded(s, "D"); if (g) return g.apt; if (s.fpl[0] && s.fpl[0].k === "A" && s.fpl.length > 1) return s.fpl[0]; return near(A, function (w) { return all("D", w).length > 0; }); }
  function near(A, ok) { return (K.nearApt(A).filter(function (q) { return ok(q.w); })[0] || {}).w || null; }
  function said(g) { return g.t === "A" ? g.apt.id + "\u2013" + g.name : g.apt.id + "\u2013" + g.name; }
  function icon(k) { return function (g, x, y) { g.save(); g.translate(x - 2, y + 1); if (k === "Y") { sym(g, { k: "I" }, 0, 0, 9); } else { K.plane(g, 0, 0, k === "D" ? 55 : k === "S" ? 120 : 75, 0.42, true); if (k !== "A") line(g, -13, 9, 13, 9, "#c9ced2", 1.6); } g.restore(); }; }
  PG.proc = {
    tab: K.tab("Procedures", function (g, x, y) { I.proc(g, x - 3, y, 0.36); }, 17),
    draw: function (g, A, s, pg, h) {
      K.stone(g); ["D", "S", "A"].forEach(function (k, i) { var q = loaded(s, k); key(g, s, h, "gp-pset~" + k, 86, 3 + i * 71, 322, 68, { t: WORD[k], v: q && !(q.t === "A") ? said(q) : q ? "" : "________________", h: 18, ty: 17, vy: 45, vh: 22 }); if (q && q.t === "A") { var a = q.apt.id + "\u2013", z = wide(g, a, 20), x = 247 - Math.min(148, (z + wide(g, text(q.e), 19)) / 2), y = 48 + i * 71; T(g, a, x, y, 20, CY); nameAt(g, q.e, x + z, y, 20, CY, "left", 296 - z); } });
      var a = loaded(s, "A"), n = K.nav(A), past = a && a.map && s.fpl.indexOf(a.map) < s.leg && s.sq !== "map"; [["Activate|Approach", "gp-pago", !a], ["Activate|Vectors to Final", "gp-pvtf", !a || !a.faf], ["Activate|Missed Approach", "gp-pmis", !a || !a.map || !n || past || s.ma]].forEach(function (q, i) { key(g, s, h, q[1], 412, 3 + i * 71, 171, 68, { t: q[0], h: 18.5, dim: q[2] }); });
    }
  };
  // The setup page of each kind. pg: apt, e (which procedure), tr, rw, rev (a hold that turns you round: yes or no)
  var TAB = { A: "Approach", D: "Departure", S: "Arrival" };
  function begun(A, s, k, a) { var g = loaded(s, k), pg = { k: k, apt: a || (k === "D" ? origin(A, s) : dest(A, s)) }; if (g && (!a || g.apt === a)) { pg.e = g.e; pg.tr = g.tr; pg.rw = g.rw; pg.rev = g.rev; } return pg; }
  function choose(pg, e) { pg.e = e; pg.rev = undefined; var t = trans(pg.k, e), r = pg.k === "A" ? [] : rways(pg.k, e); pg.tr = pg.k === "A" ? "" : t[0] || ""; pg.rw = r[0] || ""; }
  function same(s, pg) { var g = loaded(s, pg.k); return g && g.e === pg.e && g.apt === pg.apt && g.tr === (pg.tr || "") && g.rw === (pg.rw || "") && g.rev === pg.rev ? g : null; }
  function trName(k, e, t) { return !e ? "" : t ? e.vis ? "Straight" : t : k === "A" ? "Vectors" : "None"; }
  PG.pset = {
    tab: function (s, pg) { return [TAB[pg.k], icon(pg.k)]; },
    draw: function (g, A, s, pg, h) {
      K.stone(g); var e = pg.e, no = "_______", a = pg.apt, k = pg.k, L = [["Airport", "gp-papt", a ? a.id : no], [TAB[k], "gp-plist", e ? k === "A" ? "" : e[0] : no, !a], ["Transition", "gp-ptr", trName(k, e, pg.tr) || no, !e], k === "A" ? ["Channel / ID", "gp-pch", e && e[2] && e[2].ch ? e[2].ch + "   " + (e[2].id || "") : "_____   ____", !a || !approaches(a).some(function (q) { return q[2] && q[2].ch; })] : ["Runway", "gp-prw", e ? pg.rw || "ALL" : no, !e]], in1 = e && same(s, pg);
      if (k === "D") { var q = L[2]; L[2] = L[3]; L[3] = q; }                     // (a departure begins with its runway)
      L.forEach(function (q, i) { key(g, s, h, q[1], 86 + (i % 2) * 250, 3 + (i >> 1) * 71, 247, 68, { t: q[0], v: q[2], h: 18, ty: 17, vy: 45, vh: 23, dim: q[3] }); }); if (k === "A" && e) nameAt(g, e, 459.5, 48, 21, CY, "center", 230);
      if (k === "A") { key(g, s, h, "gp-pprev", 86, 145, 163, 68, { t: "Preview", i: function (g, x, y) { I.prev(g, x, y); }, iy: 25, h: 17.5, ib: 12, dim: !e }); key(g, s, h, in1 ? "gp-prem" : "gp-pload", 253, 145, 163, 68, { t: (in1 ? "Remove" : "Load") + "|Approach", h: 19.5, dim: !e }); key(g, s, h, "gp-pgo", 420, 145, 163, 68, { t: "Activate|Approach", h: 19.5, dim: !e }); return; }
      if (in1) { key(g, s, h, "gp-pprev", 86, 145, 163, 68, { t: "Preview", i: I.prev, iy: 25, h: 17.5, ib: 12 }); key(g, s, h, "gp-prem", 253, 145, 163, 68, { t: "Remove|" + TAB[k], h: 19.5 }); key(g, s, h, "gp-pgo", 420, 145, 163, 68, { t: "Activate|" + TAB[k], h: 19.5 }); return; }
      key(g, s, h, "gp-pprev", 86, 145, 247, 68, { t: "Preview", i: I.prev, iy: 25, h: 17.5, ib: 12, dim: !e }); key(g, s, h, "gp-pload", 336, 145, 247, 68, { t: "Load " + TAB[k], h: 20.5, dim: !e });
    }
  };
  // A list of wide keys. l: [what it says, what it stands for]; w: a waypoint, with its sign; e: an approach
  PG.ppick = {
    tab: function (s, pg) { return [pg.title, null, 16.5]; }, hint: function () { return ["roll"]; }, knob: function (A, s, pg, d) { K.roll(pg, s, d); },
    draw: function (g, A, s, pg, h) {
      K.black(g); if (pg.sc === undefined) { var i = K.MORE.procs.first(pg.l, function (q) { return q.v === pg.v; }); pg.sc = i > 2 ? (i - 1) * 60 : 0; }
      K.list(g, s, h, pg, X0 + 5, 0, 494, 214, 60, pg.l.length, function (i, y, m) { var q = pg.l[i], c = q.v === pg.v ? CY : WH; key(g, s, m, "gp-ppick~" + i, 92, y + 1, 480, 57); if (q.e) nameAt(g, q.e, 332, y + 30, 23, c, "center", 460); else if (q.w) { T(g, q.w.id, 108, y + 30, 23, c); T(g, K.under(root(q.w)), 230, y + 30, 18, WH, "left", 270); sym(g, q.w, 548, y + 30, 11); } else T(g, q.t, 332, y + 30, 23, c, "center", 460); });
    }
  };
  function pick(s, title, l, v, done) { go(s, "ppick", { title: title, l: l, v: v, done: done }); }
  // Preview (p. 195): the waypoints in order at the left, the chosen way in white, the others in gray
  var ROLE = { iaf: "i", faf: "f", map: "m", mahp: "h" };
  function badge(g, r, x, y, z) { circ(g, x, y, z, MG); T(g, ROLE[r], x, y - z * 0.06, z * 1.7, BK, "center", 0, 0, 1); }
  function others(pg) { var l = [], k = pg.k; if (!pg.e || pg.e.vis) return l; trans(k, pg.e).forEach(function (t) { if (t !== pg.tr) l.push(build(k, pg.apt, pg.e, t, pg.rw, k === "A" ? true : undefined).l); }); if (k === "A") l = l.map(function (q) { var n = first(q, function (w) { return w.role === "faf"; }); return n > 0 ? q.slice(0, n) : q; }); return l; }
  PG.pprev = {
    tab: function (s, pg) { return [pg.k === "A" ? "APPR Preview" : pg.k === "D" ? "DEP Preview" : pg.k === "S" ? "ARVL Preview" : "Preview", null, 17]; }, hint: function () { return ["zoom", ""]; }, knob: function (A, s, pg, d) { pg.r = clamp((pg.r === undefined ? pg.r0 : pg.r) - d, 0, K.RNG.length - 1); },
    draw: function (g, A, s, pg, h) {
      var P = pg.L, l = P.filter(function (w) { return !w.ms || w.role === "mahp"; }), a = [1e9, 1e9, -1e9, -1e9], holds = [], rows = [], old = pg.gray || []; l.forEach(function (w) { a[0] = Math.min(a[0], w.x); a[1] = Math.min(a[1], w.y); a[2] = Math.max(a[2], w.x); a[3] = Math.max(a[3], w.y); });
      if (pg.r0 === undefined) { var need = Math.max((a[2] - a[0]) / 300, (a[3] - a[1]) / 140, 0.002) * 116; pg.r0 = 0; while (pg.r0 < K.RNG.length - 1 && K.RNG[pg.r0] < need) pg.r0++; }
      P.forEach(function (w) { rows.push([w]); if (w.hold) { rows.push([w, 1]); holds.push(w.hold); } }); if (pg.off) { var q = K.copy(pg.off); q.gray = true; holds.push(q); }
      var V = K.view({ x: 210, y: 0, w: 379, h: 240, cx: 399, cy: 108, X: (a[0] + a[2]) / 2, Y: (a[1] + a[3]) / 2, R: K.RNG[pg.r === undefined ? pg.r0 : pg.r], rot: 0 }), st = K.copy(K.MAP0); st.asp = 0; st.obst = false; K.black(g); K.map(g, A, V, { set: st, slot: "pprev", fpl: P, extra: old, holds: holds, own: false }); K.north(g, 240, 30, 0); K.scale(g, 552, 206, V.R); h.push(["gp-map", 210, 0, 379, 215]); s.ui.map = V; s.ui.zoom = pg;
      K.list(g, s, h, pg, X0 + 2, 0, 119, 214, 29, rows.length, function (i, y) { var w = rows[i][0]; if (rows[i][1]) { T(g, "Hold", 88, y + 15, 18.5, WH); return; } if (w.k === "C" && w.L.alt) N(g, String(w.L.alt), "FT", 88, y + 15, 18.5, WH); else T(g, w.id, 88, y + 15, 18.5, WH, "left", w.role ? 66 : 84); if (w.k !== "C") sym(g, w, 189, y + 15, 9); if (w.role) badge(g, w.role, 167, y + 15, 8.6); });
    }
  };
  // The words in a black box, with its keys (p. 193, 195, 198)
  MORE.box = function (g, s, h, p) {
    rr(g, 100, 8, 470, 200, 10); g.fillStyle = K.grad(g, 8, 208, [[0, "#3a3d40"], [0.22, "#0d0e0f"], [1, "#000"]]); g.fill(); g.strokeStyle = "#7f868b"; g.lineWidth = 1.6; g.stroke(); T(g, p.t[0], 335, 32, 21, WH, "center", 440); var y = 62; p.t.slice(1).forEach(function (t) { y += 23 * K.words(g, t, 335, y, p.small || 19, 440, 23, WH, "center"); });
    var n = p.keys.length, w = n > 1 ? 178 : 150; p.keys.forEach(function (k, i) { key(g, s, h, "gp-box~" + i, 335 - (n * (w + 24) - 24) / 2 + i * (w + 24), 138, w, 62, { t: k[0], h: 20 }); }); if (p.back !== false) K.lkey(g, s, h, 2, "gp-popno", "Back", "back");
  };
  function box(s, t, keys, small) { s.pop = { k: "box", t: t, keys: keys, small: small }; }
  // Load it, or load it and go: first the words about what the GPS may not do
  function doLoad(A, s, pg, act1) {
    var b = build(pg.k, pg.apt, pg.e, pg.tr, pg.rw, pg.rev); function done() { load(A, s, b); if (act1) activate(A, s, b.g); else K.jump(s, "fpl"); }
    if (pg.e.vis) box(s, ["VISUAL APPROACH ONLY", "Guidance is advisory and may not provide adequate clearance from terrain or obstacles."].concat(b.g.gpa ? ["Glidepath " + b.g.gpa.toFixed(1) + "\u00b0   TCH " + b.g.tch + "FT"] : ["NO VERTICAL GUIDANCE"]), [[act1 ? "Activate" : "Load", done]], 17.5);
    else if (pg.k === "A" && !named(pg.e).gps) box(s, ["NOT APPROVED FOR GPS", "GPS guidance is for monitoring only.", act1 ? "Activate approach?" : "Load approach?"], [["OK", done]]); else done();
  }

  /* ---------------- in the flight plan ---------------- */
  function shut(s, g, on) { return g.shut !== undefined ? g.shut : !(on >= 0 && s.fpl[on] && s.fpl[on].grp === g); }      // (an airway you're not on folds up by itself, p. 144)
  MORE.head = function (s, i) { var g = s.fpl[i].grp; return g && (!i || s.fpl[i - 1].grp !== g) ? g : null; };
  MORE.gone = function (s, i, on) { var w = s.fpl[i], g = w.grp, n = s.fpl[i + 1]; return !!g && g.t === "Y" && !!n && n.grp === g && shut(s, g, on); };
  MORE.header = function (g, s, m, q, y) {
    var id = groups(s).indexOf(q), yy = q.t === "Y", w = yy ? 487 : 353, on = s.dto ? s.fpl.indexOf(s.dto.w) : s.leg; key(g, s, m, "gp-phdr~" + id, 91, y + 1, w, 68); if (yy) { var c = shut(s, q, on); T(g, "Airway \u2013 " + q.name, 91 + w / 2, y + (c ? 25 : 35), 21, LB, "center", w - 20); if (c) T(g, "(collapsed)", 91 + w / 2, y + 51, 17, WH, "center"); return; }
    T(g, WORD[q.t] + " \u2013 " + q.apt.id, 91 + w / 2, y + 22, 20, LB, "center", w - 20); if (q.t === "A") nameAt(g, q.e, 91 + w / 2, y + 48, 20, LB, "center", w - 20); else T(g, q.name, 91 + w / 2, y + 48, 19, LB, "center", w - 20); key(g, s, m, "gp-phapt~" + id, 447, y + 1, 131, 68, { t: "APT Info", h: 20 });
  };
  function legWord(w) { return (w.L.h ? "hdg " : "crs ") + d3(w.L.mc && K.un().nav === "M" ? w.L.mc : mag(w.L.c, w)); }
  MORE.row = function (g, s, m, i, w, y, act1) {
    var c = act1 ? MG : CY; key(g, s, m, "gp-wopt~" + i, 91, y + 1, 194, 68);
    if (w.k === "C") { if (w.L.pts) { K.oval(g, 112, y + 24, w.L.turn, act1 ? MG : WH); T(g, "Proc Turn", 132, y + 23, 22, c); T(g, (w.L.turn > 0 ? "Right" : "Left") + " turn", 99, y + 50, 17.5, WH); return; } T(g, legWord(w), 99, y + 18, 17.5, WH); if (w.L.alt) N(g, String(w.L.alt), "FT", 99, y + 46, 25, c); else T(g, w.id, 99, y + 46, 24, c); return; }
    T(g, w.id, 99, y + 23, 25, c, "left", 100); sym(g, w, 267, y + 23, 11); if (w.role) T(g, w.role, 251, y + 23, 18, WH, "right");
  };
  // The key at the bottom right, on a leg of a procedure (p. 143): the ends of the leg, with what they are in the approach
  MORE.status = function (g, A, s, n, y, on) {
    var w = n.w, a = n.a, b = n.next, vtf = s.vtf && !n.d; if (n.ho || !w.L && !w.role && !(a && (a.L || a.role)) && !(b && b.L) || n.obs || n.crsset) return false;
    function name(q, yy, col, x0) { x0 = x0 || 626; if (!q) return; var x = 100 - (x0 - 626) - (q.role ? 20 : 0), t = q.L && q.L.pts ? "PT" : q.id; T(g, t, x0, yy, 19.5, col, "left", x); if (q.role) badge(g, q.role, x0 + Math.min(x, wide(g, t, 19.5)) + 11, yy, 8.2); }
    if (n.d) { K.dto(g, 612, y + 24, 0.52, MG); name(w, y + 24, MG, 636); if (!on) name(b, y + 51, WH, 636); return true; }
    if (w.L && w.L.ctr) { var d = w.L.dir; g.save(); g.translate(610, y + 27); g.scale(d, 1); g.strokeStyle = MG; g.lineWidth = 3; g.beginPath(); g.arc(6, 11, 14, -2.6, -0.9); g.stroke(); poly(g, [[13, -6], [21, 4], [10, 6]], MG); g.restore(); }
    else { g.strokeStyle = MG; g.lineWidth = 3; g.lineJoin = "round"; g.beginPath(); g.moveTo(617, y + 15); g.lineTo(604, y + 15); g.lineTo(604, y + 38); g.lineTo(613, y + 38); g.stroke(); poly(g, [[611, y + 32.5], [620, y + 38], [611, y + 43.5]], MG); }
    if (vtf) T(g, "vtf " + d3(n.dtk), 626, y + 15, 19.5, WH, "left", 100); else if (w.L && w.L.h) T(g, legWord(w), 626, y + 15, 19.5, WH, "left", 100); else name(a, y + 15, WH); name(w, y + 38, MG); if (!on) name(b, y + 61, WH); return true;
  };
  // What you can do with a waypoint, a hold, a procedure
  var W0 = PG.wopt.draw, H0 = PG.holdopt.draw;
  PG.wopt.draw = function (g, A, s, pg, h) {
    var w = pg.w, i = pg.i, q = w.grp; if (!q) { W0(g, A, s, pg, h); return; } var a = s.fpl[i - 1], b = s.fpl[i + 1], c = w.k === "C", f = !a || a.grp !== q, l = !b || b.grp !== q;
    K.menu(g, s, h, pg, [["Insert|Before", "gp-ins~" + i, null, null, !f || q.t === "D" || q.t === "Y"], ["Insert|After", "gp-ins~" + (i + 1), null, null, !l || q.t === "A" || c], ["Load|PROC", "gp-proc", null, null, true], ["Load|Airway", "gp-awy", null, null, !l || q.t === "A" || c || !MORE.onway(w).length], ["Activate|Leg", "gp-leg~" + i, null, null, i < 1], ["Hold at|WPT", "gp-whold", null, null, c || w.k === "R"], ["WPT Info", "gp-inf~" + i, null, null, c || w.k === "R" || !!w.base && !!w.base.made], ["Remove", "gp-ask~rem", null, null, true]], 4);
  };
  PG.holdopt.draw = function (g, A, s, pg, h) {
    var o = K.holdAt(s, pg.w), n = K.nav(A), act1 = s.ho && s.ho.h === o; if (!o || !o.apr) { H0(g, A, s, pg, h); return; }
    K.menu(g, s, h, pg, [["Activate|Hold", "gp-phgo", null, null, act1 || !n], ["Insert|After", "gp-ins~" + (pg.i + 1), null, null, !!s.fpl[pg.i + 1] || true], ["Edit Hold", "gp-whold", null, "hold"], ["Exit Hold", "gp-phend", null, null, !act1], ["WPT Info", "gp-inf~" + pg.i], ["Remove", "gp-ask~hrem"]], 4);
  };
  PG.pmenu = {
    tab: function (s, pg) { return [WORD[pg.g.t] + " Options", null, 16.5]; },
    draw: function (g, A, s, pg, h) {
      var q = pg.g, n = K.nav(A), past = q.map && s.fpl.indexOf(q.map) < s.leg && s.sq !== "map", any = groups(s, "Y").some(function (o) { return !shut(s, o, s.leg); });
      K.menu(g, s, h, pg, q.t === "A" ? [["Activate|Approach", "gp-pago"], ["Activate|Vectors to Final", "gp-pvtf", null, null, !q.faf], ["Activate|Missed Approach", "gp-pmis", null, null, !q.map || !n || past || s.ma], ["Select|Approach", "gp-pset~A"], ["Remove|Approach", "gp-prem"]] : q.t === "Y" ? [[any ? "Collapse All|Airways" : "Expand All|Airways", "gp-yshut"], ["Select|Airway", "gp-ysel"], ["Remove|Airway", "gp-yrem"]] : [["Select|" + WORD[q.t], "gp-pset~" + q.t], ["Remove|" + WORD[q.t], "gp-prem"]], 3);
    }
  };

  /* ---------------- airways (p. 144; how they're loaded: the GTN's guide, 4.2.2) ---------------- */
  var AW = null;
  // The ones with their altitudes take over (gps-near.js). known: a fix that a procedure made before the map knew it
  MORE.setways = function (l) { AW = l.sort(function (a, b) { return a.n[0] === b.n[0] ? a.n.slice(1) - b.n.slice(1) : "VTJQ".indexOf(a.n[0]) - "VTJQ".indexOf(b.n[0]); }); };
  MORE.known = function (w) { return FX.filter(function (o) { return o && o.id === w.id && o.k === w.k && Math.abs(o.la - w.la) < 0.005 && Math.abs(o.lo - w.lo) < 0.005; })[0] || null; };
  function airways() { if (!AW) { AW = []; Object.keys(Z.awy).forEach(function (n) { Z.awy[n].forEach(function (r) { AW.push({ n: n, high: /^[JQ]/.test(n), p: r.split(".").map(fx) }); }); }); AW.sort(function (a, b) { return a.n[0] === b.n[0] ? a.n.slice(1) - b.n.slice(1) : "VTJQ".indexOf(a.n[0]) - "VTJQ".indexOf(b.n[0]); }); } return AW; }
  MORE.onway = function (w) { w = root(w); return airways().filter(function (q) { return q.p.indexOf(w) >= 0; }); };
  PG.awy = {
    tab: function () { return ["Load Airway", icon("Y"), 17]; },
    draw: function (g, A, s, pg, h) { K.stone(g); var no = "_______", ok = pg.q && pg.x; rr(g, 86, 12, 160, 92, 6); g.fillStyle = "#050607"; g.fill(); g.strokeStyle = "#3a4045"; g.lineWidth = 1.3; g.stroke(); T(g, "Entry Waypoint", 166, 32, 17.5, LB, "center"); T(g, pg.w.id, 166, 72, 25, WH, "center"); key(g, s, h, "gp-yway", 252, 12, 160, 92, { t: "Airway", v: pg.q ? pg.q.n : no, h: 18.5, ty: 20, vy: 60, vh: 25 }); key(g, s, h, "gp-yexit", 418, 12, 165, 92, { t: "Exit Waypoint", v: pg.x ? pg.x.id : no, h: 18.5, ty: 20, vy: 60, vh: 25, dim: !pg.q }); key(g, s, h, "gp-yprev", 86, 112, 247, 92, { t: "Preview", i: I.prev, iy: 36, h: 18.5, ib: 16, dim: !ok }); key(g, s, h, "gp-yload", 337, 112, 246, 92, { t: "Load", h: 22, dim: !ok }); }
  };
  function stretch(pg) { var p = pg.q.p, i = p.indexOf(root(pg.w)), j = p.indexOf(pg.x), l = []; while (i !== j) { i += j > i ? 1 : -1; l.push(p[i]); } return l; }
  function loadway(A, s, pg) { var g = { t: "Y", name: pg.q.n + "." + pg.x.id, q: pg.q, x: pg.x, w: pg.w }, l = [], P = s.fpl.slice(), i; if (pg.g) P = P.filter(function (w) { return w.grp !== pg.g; }); i = P.indexOf(pg.w); if (i < 0) return; stretch(pg).forEach(function (b) { put(l, g, b, undefined); }); P.splice.apply(P, [i + 1, 0].concat(l)); if (P.length > 99) { K.say(s, "Airway", "A flight plan holds 100 waypoints, and this would be more."); return; } settle(A, s, join(P)); K.jump(s, "fpl"); }
  function ways(s, pg, then) { pick(s, "Select Airway", MORE.onway(pg.w).map(function (q) { return { t: q.n, v: q }; }), pg.q, function (v) { pg.q = v; if (pg.x && v.p.indexOf(pg.x) < 0) pg.x = null; if (then) then(); }); }
  function exits(s, pg) { var w = root(pg.w); pick(s, "Select Exit \u2013 " + pg.q.n, pg.q.p.filter(function (q) { return q !== w; }).map(function (q) { return { w: q, v: q }; }), pg.x, function (v) { pg.x = v; }); var t = top(s), i = pg.q.p.indexOf(w); if (!pg.x && i > 2) t.sc = (i - 2) * 60; }
  // On the map: the low ones in gray, the high ones in green on top of them. On the G3X's IFR map: dark lines with a gap at every fix, their names in black boxes
  MORE.airways = function (g, V, m, keep) {
    if (V.R > (m.rg ? 121 : 81)) return; var on = m.awy, q9 = m.ifr, used = [], put = [];
    var shown = {}; function gap(w, l) { var t; if (!q9) return 0; t = K.type(w); if (shown[t] === undefined) shown[t] = K.reach(t, V, m); return shown[t] ? Math.min(9, l * 0.3) : 0; }      // (a gap where there's a symbol)
    airways().forEach(function (q) {
      if (on !== "A" && on !== (q.high ? "H" : "L")) return; var b = q.b, i, n, P; if (!q.l) { q.l = []; b = q.b = [1e9, 1e9, -1e9, -1e9]; for (i = 1; i < q.p.length; i++) { q.l.push(K.bend(q.p[i - 1], q.p[i])); q.l[i - 1].e = [q.p[i - 1], q.p[i]]; } q.l.forEach(function (s) { s.forEach(function (z) { b[0] = Math.min(b[0], z[0]); b[1] = Math.min(b[1], z[1]); b[2] = Math.max(b[2], z[0]); b[3] = Math.max(b[3], z[1]); }); }); }
      if (b[0] > V.b[2] || b[2] < V.b[0] || b[1] > V.b[3] || b[3] < V.b[1]) return;
      g.strokeStyle = q.high ? "#2f9e44" : q9 ? "#4a5054" : "#9aa1a6"; g.lineWidth = q9 ? 2 : 1.7; g.beginPath(); P = q.l.map(function (s) { var o = s.map(function (z) { return pt(V, z[0], z[1]); }); o.e = s.e; return o; }); n = 0;
      P.forEach(function (s) {
        var a = s[0], z = s[s.length - 1], l = Math.hypot(z[0] - a[0], z[1] - a[1]), x0 = Math.min(a[0], z[0]), x1 = Math.max(a[0], z[0]), y0 = Math.min(a[1], z[1]), y1 = Math.max(a[1], z[1]); if (x0 > V.x + V.w + 60 || x1 < V.x - 60 || y0 > V.y + V.h + 60 || y1 < V.y - 60 || l < 1) return; n++;
        var c = gap(s.e[0], l), c1 = gap(s.e[1], l), ax = (s[1][0] - a[0]), ay = (s[1][1] - a[1]), al = Math.hypot(ax, ay) || 1, y = s[s.length - 2], zx = y[0] - z[0], zy = y[1] - z[1], zl = Math.hypot(zx, zy) || 1; g.moveTo(a[0] + ax / al * c, a[1] + ay / al * c); for (var j = 1; j < s.length - 1; j++) g.lineTo(s[j][0], s[j][1]); g.lineTo(z[0] + zx / zl * c1, z[1] + zy / zl * c1);
        if (l > 46) for (var t = 0.3; t < 0.8; t += 0.2) { var k = t * (s.length - 1), f = Math.floor(k), u = s[f], v = s[f + 1], px = u[0] + (v[0] - u[0]) * (k - f), py = u[1] + (v[1] - u[1]) * (k - f); if (px > V.x + 24 && px < V.x + V.w - 24 && py > V.y + 14 && py < V.y + V.h - 38) put.push([px, py, Math.abs(Math.hypot(px - V.cx, py - V.cy) - 70), q.n, q.high]); }
      }); if (n) g.stroke();
    });
    // the names: one for each airway where there's room, off the letters that are there already; another one where the same airway is far enough away
    var free = K.spots(); (keep || []).forEach(function (k) { free(k[0], k[1], k[2], k[3], 1); }); put.sort(function (a, b) { return a[2] - b[2]; }).forEach(function (u) { if (used.length > 60 || used.some(function (o) { return o[3] === u[3] && Math.hypot(o[0] - u[0], o[1] - u[1]) < 330; })) return; var z = wide(g, u[3], 14) + 8; if (!free(u[0], u[1], z + 3, 20)) return; used.push(u); });
    used.forEach(function (u) { var z = wide(g, u[3], 14) + 8; g.fillStyle = q9 ? u[4] ? "#2f8a3e" : "#2b2f32" : WH; g.fillRect(u[0] - z / 2, u[1] - 8.5, z, 17); g.strokeStyle = q9 ? WH : BK; g.lineWidth = 1.2; if (!q9) g.strokeRect(u[0] - z / 2, u[1] - 8.5, z, 17); T(g, u[3], u[0], u[1], 14, q9 ? WH : BK, "center"); });
  };

  // The stretches of airways under your finger, on the G3X (its guide, p. 159): from a to b, m the lowest altitude for it (MEA), x and y the spot on it
  MORE.touchway = function (V, m, u, v) {
    if (V.R > 121) return []; var l = [], z = K.back2(V, u, v), e = 14 / V.k, ex = e / V.e; airways().forEach(function (q) {
      if (m.awy !== "A" && m.awy !== (q.high ? "H" : "L") || !q.l || z[0] < q.b[0] - ex || z[0] > q.b[2] + ex || z[1] < q.b[1] - e || z[1] > q.b[3] + e) return; var best = null, d = 10; q.l.forEach(function (s, i) { for (var j = 1; j < s.length; j++) {
        var a = pt(V, s[j - 1][0], s[j - 1][1]), b = pt(V, s[j][0], s[j][1]), dx = b[0] - a[0], dy = b[1] - a[1], f = clamp(((u - a[0]) * dx + (v - a[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1), n = Math.hypot(a[0] + f * dx - u, a[1] + f * dy - v); if (n < d) { d = n; n = K.back2(V, a[0] + f * dx, a[1] + f * dy); best = { k: "Y", id: q.n, high: q.high, a: q.p[i], b: q.p[i + 1], m: q.m && q.m[i] ? q.m[i] * 100 : 0, x: n[0], y: n[1], l: s }; }
      } }); if (best) l.push([best, d]);
    }); return l.sort(function (a, b) { return a[1] - b[1]; });
  };

  /* ---------------- the Visual key on the map (p. 206) ---------------- */
  MORE.visicon = function (g, x, y) {                                             // the tower, the runway's end, and an airplane coming down to it (p. 120)
    g.save(); g.translate(x, y); poly(g, [[-27, -1], [-19, -1], [-20.5, 5], [-25.5, 5]], WH); line(g, -23, -5, -23, -1, WH, 1.3); poly(g, [[-25, 5], [-21, 5], [-20.4, 14], [-25.6, 14]], WH); line(g, -16, 10, -16, 14, WH, 3); line(g, -28, 15, 4, 15, WH, 2.6); line(g, 6, 15, 28, 15, "#19a34a", 3);
    g.translate(12, -4); g.rotate(-0.16); g.beginPath(); g.moveTo(-15, 2); g.quadraticCurveTo(-12, -2.6, -5, -2.6); g.lineTo(11, -1.6); g.lineTo(15, -6.5); g.lineTo(17, -6.5); g.lineTo(15.6, 0.4); g.lineTo(-3, 3.4); g.quadraticCurveTo(-12, 4.4, -15, 2); g.closePath(); g.fillStyle = WH; g.fill(); line(g, -7, 0.8, 6, 6, "#c4ccd2", 2.2); line(g, -7, 4, -7.6, 7, WH, 1.3); line(g, 1, 3.4, 1, 6.6, WH, 1.3); g.restore();
  };
  K.I.vis = function (g, x, y) { MORE.visicon(g, x, y - 5); };
  function vfr(A, s) {                                                            // the airport it's for: the one you point at, or where you're going once you're close
    var p = s.pan, w = p && p.sel[p.i]; if (w && w.k === "A" && !w.kind) return Object.keys(ends(w)).length ? w : null; if (p || own(A).gnd) return null; w = s.fpl.length > 1 || s.dto ? dest(A, s) : null; return w && Object.keys(ends(w)).length && gc(own(A), w).d <= s.map.vis ? w : null;
  }
  MORE.visual = function (A, s) { return !s.ge && A && vfr(A, s); };

  /* ---------------- its keys ---------------- */
  function gof(s, pg) { return pg.g || loaded(s, "A"); }
  var DO = {
    proc: function (A, s, pg) { var w = pg.w; if (w && w.k === "A") { var k = loaded(s, "A") || !approaches(w).length ? null : "A"; go(s, "proc", { apt: root(w) }); if (k && pg.p === "inf") return; } else go(s, "proc", {}); },
    pset: function (A, s, pg, a) { go(s, "pset", begun(A, s, a, pg.apt)); },
    papt: function (A, s, pg) { K.find(s, { use: "x", only: "A", txt: "", done: function (w) { pg.apt = w; pg.e = null; pg.tr = pg.rw = ""; } }); },
    plist: function (A, s, pg) { var l = pg.k === "A" ? approaches(pg.apt).map(function (e) { return { e: e, v: e }; }) : all(pg.k, pg.apt).map(function (e) { return { t: e[0], v: e }; }); if (!l.length) { K.say(s, TAB[pg.k], pg.apt.id + " has no published " + TAB[pg.k].toLowerCase() + "s in this area's data."); return; } pick(s, "Select " + TAB[pg.k], l, pg.e, function (v) { choose(pg, v); }); },
    ptr: function (A, s, pg) {
      var l = trans(pg.k, pg.e).map(function (t) { return { t: trName(pg.k, pg.e, t), v: t }; }); if (pg.k === "A") l.unshift({ t: "Vectors", v: "" }); if (!l.length) l = [{ t: "None", v: "" }];
      pick(s, "Select Transition", l, pg.tr, function (v) { pg.tr = v; pg.rev = undefined; var f = pg.k === "A" && v && reversal(pg.e, v); if (f) { box(s, ["SELECT COURSE REVERSAL", "Fly Course Reversal at " + f + "?"], [["Yes", function () { pg.rev = true; }], ["No", function () { pg.rev = false; }]]); s.pop.no = function () { pg.rev = true; }; } });
    },
    prw: function (A, s, pg) { var l = rways(pg.k, pg.e).map(function (t) { return { t: t, v: t }; }); if (!l.length) l = [{ t: "ALL", v: "" }]; pick(s, "Select Runway", l, pg.rw, function (v) { pg.rw = v; }); },
    pch: function (A, s, pg) { K.ask(s, "Channel / ID", "chan", pg.e && pg.e[2] && pg.e[2].ch || 0, function (v) { choose(pg, approaches(pg.apt).filter(function (e) { return e[2] && e[2].ch === v; })[0]); }, function (v) { return approaches(pg.apt).some(function (e) { return e[2] && e[2].ch === v; }) ? "" : "No approach at " + pg.apt.id + " has that channel."; }); },
    pprev: function (A, s, pg) { var b = build(pg.k, pg.apt, pg.e, pg.tr, pg.rw, pg.rev), o = pg.rev === false ? build(pg.k, pg.apt, pg.e, pg.tr, pg.rw, true).l.filter(function (w) { return w.hold && w.hold.once; })[0] : null; go(s, "pprev", { k: pg.k, L: b.l, gray: others(pg), off: o && o.hold }); },
    pload: function (A, s, pg) { doLoad(A, s, pg, false); }, pgo: function (A, s, pg) { var g = same(s, pg); if (g) activate(A, s, g); else doLoad(A, s, pg, true); },
    prem: function (A, s, pg) { var g = pg.g || loaded(s, pg.k); if (!g) return; K.say(s, "Remove " + WORD[g.t], "Remove " + g.name + " from the flight plan?", function () { unload(A, s, g); K.jump(s, "fpl"); }); },
    pago: function (A, s, pg) { var g = gof(s, pg); if (g) activate(A, s, g); }, pvtf: function (A, s, pg) { var g = gof(s, pg); if (g) vectors(A, s, g); }, pmis: function (A, s, pg) { missed(A, s); K.jump(s, "fpl"); },
    ppick: function (A, s, pg, a) { s.st.pop(); pg.done(pg.l[+a].v); },
    phdr: function (A, s, pg, a) { var g = groups(s)[+a]; if (g) go(s, "pmenu", { g: g }); }, phapt: function (A, s, pg, a) { var g = groups(s)[+a]; if (g) go(s, "inf", { w: g.apt }); },
    phgo: function (A, s, pg) { var w = pg.w, h = K.holdAt(s, w); box(s, ["Activate Leg?", K.holdWord(h) + " of " + w.id], [["OK", function () { var o = own(A); if (s.leg !== s.fpl.indexOf(w) || s.dto) K.direct(A, w); if (gc(o, w).d < 2) { s.ho = { h: h, w: w, entry: K.entry(h, o.trk), done: K.entry(h, o.trk) === "direct", far: false }; s.susp = !h.once; } K.jump(s, "fpl"); }]]); },
    phend: function (A, s, pg) { var w = pg.w; box(s, ["Exit Hold at " + w.id + "?"], [["OK", function () { var n = K.nav(A); s.susp = false; if (s.ho) { s.ho = null; K.onward(s, n, own(A)); } K.jump(s, "fpl"); }]]); },
    awy: function (A, s, pg) { var w = pg.w; if (!w || !MORE.onway(w).length) return; var o = go(s, "awy", { w: w }); ways(s, o, function () { exits(s, o); }); },
    yway: function (A, s, pg) { ways(s, pg); }, yexit: function (A, s, pg) { exits(s, pg); },
    yprev: function (A, s, pg) { var l = [], g = { t: "Y", name: "" }; put(l, g, root(pg.w), undefined); stretch(pg).forEach(function (b) { put(l, g, b, undefined); }); go(s, "pprev", { k: "Y", L: l }); }, yload: function (A, s, pg) { loadway(A, s, pg); },
    yshut: function (A, s) { var l = groups(s, "Y"), open = l.some(function (o) { return !shut(s, o, s.leg); }); l.forEach(function (o) { o.shut = open; }); s.st.pop(); }, ysel: function (A, s, pg) { var g = pg.g; if (s.fpl.indexOf(g.w) < 0) { K.say(s, "Airway", "Its entry waypoint isn't in the flight plan any more."); return; } go(s, "awy", { w: g.w, q: g.q, x: g.x, g: g }); },
    yrem: function (A, s, pg) { var g = pg.g; K.say(s, "Remove Airway", "Remove " + g.name + " from the flight plan?", function () { settle(A, s, join(s.fpl.filter(function (w) { return w.grp !== g; }))); K.jump(s, "fpl"); }); },
    visual: function (A, s) { var w = vfr(A, s); if (!w) return; s.pop = { k: "opt", title: "Visual \u2013 " + w.id, l: Object.keys(ends(w)).sort().map(function (r) { return ["Visual|" + r, r]; }), done: function (r) { doLoad(A, s, { k: "A", apt: w, e: approaches(w).filter(function (e) { return e.vis === r; })[0], tr: "", rw: "" }, true); } }; }
  }, ACT = MORE.act, TICK = MORE.tick;
  MORE.act = function (A, s, pg, c, a) { if (DO[c]) { DO[c](A, s, pg, a); return true; } return ACT ? ACT(A, s, pg, c, a) : false; };
  MORE.tick = function (A, s) {
    MORE.A = A; if (TICK) TICK(A, s); if (!MORE.tell || own(A).gnd) return; var n = K.nav(A), w = n && n.w, i = w ? s.fpl.indexOf(w) : -1; if (!w || n.obs || n.ho) return;
    if ((/iaf|map/.test(w.role) || i >= 0 && i === s.fpl.length - 1) && n.ete < 15 && n.to && s.arr !== w) { s.arr = w; MORE.tell(s, "arr", "Arriving at waypoint \u2013 " + w.id + ".", null, { once: true }); } else if (s.arr && s.arr !== w) s.arr = null;
  };

  window.ChairFlyingGPSProcs = { fx: fx, build: build, approaches: approaches, trans: trans, rways: rways, named: named, load: load };
  MORE.procs = { fx: fx, apt: apt, all: all, root: root, named: named, text: text, nameAt: nameAt, approaches: approaches, trans: trans, rways: rways, reversal: reversal, build: build, load: load, unload: unload, activate: activate, vectors: vectors, missed: missed, loaded: loaded, groups: groups, settle: settle, join: join, put: put, first: first, ends: ends, WORD: WORD, dist: dist, off: off };
})();
