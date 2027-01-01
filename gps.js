/*
  CHAIR FLYING - the GPS: the Garmin GNX 375 in the middle of the radio stack, working.
  Its pages, keys, knob and map, laid out from Garmin's Pilot's Guide for the software the airplane has
  (190-02488-01 Rev. C, software 3.20; N388EA's unit says 3.22). Page numbers in the notes are that guide's.
  Everything is drawn here with lines and letters: none of Garmin's own pictures are used.

  avionics.js calls draw() once the start-up pages are done. cockpit.js calls act() for a tap, drag() and
  wheel() for a finger or the mouse on the glass, and knob() for the double knob. nav() says where it's
  taking you. What it knows about the world is in gps-data.js; the hills are the gps-terrain pictures.
  For practice on the ground only, not for navigation.
*/
(function () {
  "use strict";
  var D = window.ChairFlyingGPSData, AV = window.ChairFlyingAvionics; if (!D || !AV) return;

  var W = 732, H = 240, X0 = 81, X1 = 589, RAD = Math.PI / 180;                 // the real glass; what's between the keys at the sides goes from X0 to X1
  var CY = "#00ffff", MG = "#ff00ff", GN = "#00ff00", WH = "#ffffff", LB = "#b8d0e9", BK = "#000000";
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function mod(a, n) { return (a % n + n) % n; }

  /* ---------------- where things are ---------------- */
  // Flat miles from the middle of McKinney's runway: x east, y north (nautical). Good enough to draw with; distances and bearings are worked out on the earth's real shape.
  var LAT = 33.177065, LON = -96.588766, KX = Math.cos(LAT * RAD), AXIS = 2.12, VAR = AXIS + 1, FT = 6076.12, FTX = 6076.12 / 6087.3, FTY = 6076.12 / 6065.2;     // AXIS: the runway from true north. VAR: so that runway 36 is 359 magnetic, as on the G3X
  // (all round the world: x goes from half of it to the west to half of it to the east, and slim() says how much narrower a degree is at another latitude)
  var HALF = 180 * 60 * KX, FULL = 2 * HALF;
  function px(lo) { var d = lo - LON; return (d > 180 ? d - 360 : d < -180 ? d + 360 : d) * 60 * KX; }
  function py(la) { return (la - LAT) * 60; }
  function slim(la) { return Math.cos(la * RAD) / KX; }
  // From a to b ({la, lo}): miles, and the true bearing. On WGS 84, the slightly flattened earth GPS works with (Vincenty's way): on a round one
  // a mile in 350 is lost or won
  var FLAT = 1 / 298.257223563, POLAR = 6378137 * (1 - FLAT) / 1852;
  function gc(a, b) {
    var d = (b.lo - a.lo) * RAD, p = Math.atan((1 - FLAT) * Math.tan(a.la * RAD)), q = Math.atan((1 - FLAT) * Math.tan(b.la * RAD)), sp = Math.sin(p), cp = Math.cos(p), sq = Math.sin(q), cq = Math.cos(q), l = d, i, x, y, s, c, g, sa, k, m, C, u;
    for (i = 0; i < 3; i++) {
      x = cq * Math.sin(l); y = cp * sq - sp * cq * Math.cos(l); s = Math.sqrt(x * x + y * y); if (s < 1e-12) return { d: 0, b: 0 };
      c = sp * sq + cp * cq * Math.cos(l); g = Math.atan2(s, c); sa = cp * cq * Math.sin(l) / s; k = 1 - sa * sa; m = k > 1e-12 ? c - 2 * sp * sq / k : 0; if (i === 2) break;
      C = FLAT / 16 * k * (4 + FLAT * (4 - 3 * k)); l = d + (1 - C) * FLAT * sa * (g + C * s * (m + C * c * (2 * m * m - 1)));
    }
    u = k * (1 / ((1 - FLAT) * (1 - FLAT)) - 1); C = u / 1024 * (256 + u * (47 * u - 128)); return { d: POLAR * (1 + u / 16384 * (4096 + u * (320 * u - 768))) * (g - C * s * (m + C / 4 * c * (2 * m * m - 1))), b: mod(Math.atan2(x, y) / RAD, 360) };
  }
  // Magnetic north isn't the same everywhere: 3 degrees east of true at McKinney, 5 at Amarillo, none at Little Rock. The shape is the World Magnetic
  // Model's for 2027 (NOAA), within 0.1 degree; the size is the FAA's own at McKinney, so the runway is 179 and 359, as on the charts. p: a place, or none for here
  // Further than 300 miles away the model itself takes over (gps-world.js has it)
  function vary(p) { var x = p ? p.lo - LON : 0, y = p ? p.la - LAT : 0; if (MORE.wmm && (Math.abs(x) > 6 || Math.abs(y) > 5)) return MORE.wmm(p.la, p.lo) + 0.73 * clamp(2 - Math.hypot(x * 0.84, y) / 10, 0, 1); return VAR - 0.599 * x + 0.00201 * y - 0.00771 * x * x - 0.01003 * x * y + 0.00122 * y * y; }
  // UN: what its System > Units page says (p. 94), only while its own pages are drawn or touched. The G3X always gets nautical miles and magnetic
  var PLAIN = { sm: false, nav: "M", user: 0, fuel: "GAL", temp: "C" }, UN = PLAIN, SM = 1.150779;
  function off(p) { return UN.nav === "T" ? 0 : UN.nav === "U" ? UN.user : vary(p); }
  function mag(t, p) { var m = Math.round(mod(t - off(p), 360)); return m === 0 ? 360 : m; }                    // true -> what the page shows (magnetic, as a rule), 1 to 360. p: where, if it isn't here
  function tru(m, p) { return mod(m + off(p), 360); }
  function d3(m) { return ("00" + Math.round(m)).slice(-3) + "\u00b0" + (UN.nav === "M" ? "" : UN.nav); }
  function mi(d) { if (d === null || d === undefined) return "__._"; if (UN.sm) d *= SM; return d < 99.95 ? d.toFixed(1) : String(Math.round(d)); }
  function kt(v) { return String(Math.round(UN.sm ? v * SM : v)); }
  function own(A) {
    var c = Math.cos(AXIS * RAD), s = Math.sin(AXIS * RAD), x = (A.pos.x * s + A.pos.y * c) / FT, y = (A.pos.x * c - A.pos.y * s) / FT;
    x *= FTX; y *= FTY; return { x: x, y: y, la: LAT + y / 60, lo: LON + x / 60 / KX, trk: A.pos.hdg + AXIS, gs: A.gs, alt: A.elev, gnd: A.gs < 30 };
  }
  function at(x, y) { return { la: LAT + y / 60, lo: mod(LON + x / 60 / KX + 180, 360) - 180 }; }
  // The time, s seconds from now, as the clock is set up (p. 91): [time, what stands after it]. The app's own clock is local
  function clk(A, s, sec) {
    var c = S(A).clk, u = c.f === "UTC", v = mod(A.clock + s + (u ? 6 : 6 + c.off) * 3600, 86400), hh = Math.floor(v / 3600), t = ":" + ("0" + Math.floor(v / 60) % 60).slice(-2) + (sec ? ":" + ("0" + Math.floor(v % 60)).slice(-2) : "");
    return c.f === "12" ? [((hh + 11) % 12 + 1) + t, hh < 12 ? "AM" : "PM"] : [("0" + hh).slice(-2) + t, u ? "UTC" : "LCL"];
  }
  function clockAt(A, s) { return clk(A, s)[0]; }
  function took(s) { if (!isFinite(s) || s > 359999) return "__:__"; s = Math.round(s); var h = Math.floor(s / 3600); return h ? h + ":" + ("0" + Math.floor(s / 60) % 60).slice(-2) + ":" + ("0" + s % 60).slice(-2) : ("0" + Math.floor(s / 60)).slice(-2) + ":" + ("0" + s % 60).slice(-2); }

  /* ---------------- waypoints ---------------- */
  // k: A airport, V a VOR, N an NDB, I an intersection, U one you made, M a spot on the map
  var ALL = [], BY = {}, REG = {};
  "TX OK AR LA MS:S CEN USA|KS MO NE SD ND MN IA WI IL IN MI OH KY:N CEN USA|NM CO AZ UT NV CA:SW USA|WA OR ID MT WY:NW USA|ME NH VT MA RI CT NY NJ PA DE MD DC VA WV:NE USA|NC SC GA FL AL TN:SE USA|AK:ALASKA|HI:PACIFIC|PR VI:CARIBBEAN".split("|").forEach(function (t) { t = t.split(":"); t[0].split(" ").forEach(function (q) { REG[q] = t[1]; }); });
  // They lie in boxes of 60 by 60, the important ones apart from the rest, so that the map finds the ones it needs without going through 87,000 of them. HEAD: by the first two letters
  var GRID = [{}, {}, {}], HEAD = {}, LEVEL = { L: 0, V: 0, M: 1, S: 1, N: 1, J: 1, K: 1, Q: 1, P: 2, H: 2, W: 2, I: 2 };
  // What kind of thing it is. Airports: L a tower and a long runway, M a tower or fuel, S the other public ones, P private, H a heliport, W for seaplanes. Fixes: J on the low charts, K only on the high ones, Q a visual reporting point, I the rest
  function type(w) { return w.ty || (w.ty = w.k === "A" ? w.kind === 2 ? "H" : w.kind === 3 ? "W" : w.kind ? "P" : size(w) : w.k === "I" ? w.fl & 4 ? "Q" : w.fl & 1 ? "J" : w.fl & 2 ? "K" : "I" : w.k); }
  function shelve(w) { var l = LEVEL[type(w)], q = Math.floor(w.x / 60) + "," + Math.floor(w.y / 60); if (l === undefined) return; (GRID[l][q] = GRID[l][q] || []).push(w); }
  function add(w) { w.x = px(w.lo); w.y = py(w.la); ALL.push(w); (BY[w.id] = BY[w.id] || []).push(w); var h = w.id.slice(0, 2); (HEAD[h] = HEAD[h] || []).push(w); shelve(w); return w; }
  // Go through the waypoints in a box (flat miles). kinds: which types are wanted, or none for all of them
  function each(b, kinds, f) {
    for (var l = 0; l < 3; l++) {
      if (kinds && !Object.keys(LEVEL).some(function (t) { return LEVEL[t] === l && kinds[t]; })) continue;
      var G = GRID[l], x0 = Math.floor(b[0] / 60), x1 = Math.floor(b[2] / 60), y0 = Math.floor(b[1] / 60), y1 = Math.floor(b[3] / 60), run = function (c) { for (var i = 0; c && i < c.length; i++) { var w = c[i]; if (w.x >= b[0] && w.x <= b[2] && w.y >= b[1] && w.y <= b[3] && (!kinds || kinds[w.ty])) f(w); } };
      if ((x1 - x0) * (y1 - y0) > 6000) { for (var k in G) run(G[k]); } else for (var x = x0; x <= x1; x++) for (var y = y0; y <= y1; y++) run(G[x + "," + y]);
    }
  }
  D.apt.forEach(function (a) {
    var w = add({ k: "A", id: a[0], name: a[1], city: a[2], st: a[3], la: a[4] / 1e5, lo: a[5] / 1e5, el: a[6], kind: a[7], twr: a[8], svc: a[9], rw: a[10], fq: a[11], more: a[12] || {} }), r = w.rw[0];
    w.soft = !!r && !w.rw.some(function (q) { return q[4] === "H"; }); w.len = r ? r[2] : 0;
    w.rw.forEach(function (q) { if (q.length > 9) q.xy = [px(q[7] / 1e5), py(q[6] / 1e5), px(q[9] / 1e5), py(q[8] / 1e5)]; });
    if (r && r.xy) w.brg = Math.atan2(r.xy[2] - r.xy[0], r.xy[3] - r.xy[1]) / RAD;
  });
  D.nav.forEach(function (n) { add({ k: n[2].slice(0, 3) === "NDB" ? "N" : "V", id: n[0], name: n[1], t: n[2], la: n[3] / 1e5, lo: n[4] / 1e5, f: n[5], dec: n[6], use: n[7], el: n[8], st: n[9] || "TX", city: n[10] || "" }); });
  (D.fix || "").split(" ").forEach(function (t) { var n = t.slice(5).split(","); if (n[1]) add({ k: "I", id: t.slice(0, 5), name: "", la: 33.177898 + n[0] / 1e4, lo: -96.5905 + n[1] / 1e4, st: ["TX", "OK", "AR", "LA"][n[2] || 0] }); });
  // More about the places round here, from gps-near.js (gps-world.js reads it). The same place twice is one waypoint: the one that's there already learns what's new
  function merge(w) {
    var l = BY[w.id] || [], i, o, x = px(w.lo), y = py(w.la); for (i = 0; i < l.length; i++) { o = l[i]; if (o.k === w.k && Math.abs(o.x - x) < 0.6 && Math.abs(o.y - y) < 0.6) { if (w.fl) { var was = LEVEL[type(o)], q; o.fl = w.fl; o.ty = null; if (LEVEL[type(o)] !== was) { q = GRID[was][Math.floor(o.x / 60) + "," + Math.floor(o.y / 60)]; q.splice(q.indexOf(o), 1); shelve(o); } } if (o.k === "A") o.tz = w.tz; if (o.k === "A" && o.kind && o.rw[0] && !o.rw[0].xy && w.rw[0]) { o.rw = w.rw; o.brg = w.brg; } return o; } }
    return add(w);
  }
  function region(w) { return REG[w.st] || "USA"; }
  // An airport's time zone: hours from UTC in winter, and in summer where that's different
  function zone(w) { var c = w.tz || "H", u = c.toUpperCase(), n = u === "X" ? 10 : 66 - u.charCodeAt(0); return [n, c === u ? n + 1 : null].map(function (v) { return v === null ? null : (v < 0 ? "\u2013" : "+") + Math.abs(v); }); }
  function sort(w) { return w.k === "A" ? w.kind === 2 ? "Heliport" : w.kind === 3 ? "Seaplane" : w.kind ? "Private" : "Public" : w.k === "V" ? { "VOR-DME": "VOR/DME", VORTAC: "VORTAC", TACAN: "TACAN", DME: "DME" }[w.t] || "VOR" : w.k === "N" ? "NDB" : w.k === "I" ? type(w) === "Q" ? "VRP" : "INT" : w.k === "U" ? "User" : w.k === "R" ? "Runway" : ""; }
  // The same in plain words, for the flag on the map
  function skyname(c) { return { B: "Class B", C: "Class C", D: "Class D", M: "MOA", R: "Restricted", P: "Prohibited", W: "Warning area", A: "Alert area" }[c] || "Airspace"; }
  function what(w) { return w.k === "A" ? w.kind === 2 ? "Heliport" : w.kind === 3 ? "Seaplane base" : w.kind ? "Private airport" : w.twr ? "Airport with a tower" : "Airport" : w.k === "V" ? sort(w) === "VOR" ? "VOR station" : sort(w) + " station" : w.k === "N" ? "NDB station" : w.k === "I" ? type(w) === "Q" ? "Visual reporting point" : "Fix (intersection)" : w.k === "U" ? "User waypoint" : ""; }
  function under(w) { return w.k === "I" ? region(w) : w.name || (w.k === "U" ? "User waypoint" : w.k === "M" ? "Map position" : w.k === "R" ? "Runway" : ""); }            // the small line under its letters
  // The closest ones, nearest first. Looked up again every 30 seconds, as the real one does (p. 180), or when you've moved half a mile
  var NEARBY = {};
  function nearest(A, key, ok, o, n) {
    var c = NEARBY[key]; o = o || own(A);
    if (c && c.A === A && A.t - c.t < 30 && A.t >= c.t && Math.hypot(o.x - c.x, o.y - c.y) < 0.5) return c.l;
    var l = [], put = function (w) { if (ok(w)) l.push(w); }; each([o.x - 260, o.y - 211, o.x + 260, o.y + 211], null, put); S(A).usr.forEach(put); l = l.map(function (w) { return { w: w, q: Math.hypot(w.x - o.x, w.y - o.y) }; }).filter(function (e) { return e.q < 210; }).sort(function (a, b) { return a.q - b.q; }).slice(0, (n || 25) + 5);
    l = l.map(function (e) { var g = gc(o, e.w); return { w: e.w, d: g.d, b: g.b }; }).sort(function (a, b) { return a.d - b.d; }).filter(function (e) { return e.d <= 200; }).slice(0, n || 25);
    NEARBY[key] = { A: A, t: A.t, x: o.x, y: o.y, l: l }; return l;
  }
  function nearApt(A) { var r = S(A).rw; return nearest(A, "apt" + r.s + r.len, function (w) { return w.k === "A" && w.kind === 0 && w.rw.some(function (q) { return q[2] >= r.len && (r.s === "ANY" || (r.s === "W" ? q[4] === "W" : r.s === "H" ? q[4] === "H" : q[4] !== "W")); }); }); }      // (which runways count: System > Setup, p. 90)
  // What the letters you've typed could be: the closest one that starts with them (FastFind, p. 169)
  function guess(A, s, ok, o) {
    if (!s) return null; o = o || own(A); var best = null, q = 1e9;
    function look(w) { if (w.id.slice(0, s.length) !== s || (ok && !ok(w))) return; var d = Math.hypot(w.x - o.x, w.y - o.y) + (w.id === s ? -1e6 : 0); if (d < q) { q = d; best = w; } }
    if (s.length > 1) (HEAD[s.slice(0, 2)] || []).forEach(look); else for (var h in HEAD) if (h[0] === s) HEAD[h].forEach(look); S(A).usr.forEach(look); return best;
  }

  /* ---------------- what it remembers: A.gps ---------------- */
  var RNG = [500 / FT, 800 / FT, 1500 / FT, 2500 / FT, 0.5, 5000 / FT, 1.5, 2, 3, 5, 8, 10, 15, 20, 30, 50, 80, 100, 150, 200, 300, 500, 800, 1500, 2500, 4000];     // how far the ring is, in miles (the real one stops at 800: the last three are for the whole world)
  function dist(r, half) { r = half ? r / 2 : r; if (UN.sm) return [String(+(r * SM).toFixed(r < 10 ? 1 : 0)), "SM"]; return r < 0.42 || Math.abs(r - 2500 / FT) < 1e-6 || Math.abs(r - 5000 / FT) < 1e-6 ? [String(Math.round(r * FT)), "FT"] : [String(+r.toFixed(2)), "NM"]; }
  var MAP0 = { ori: "NORTH", above: 0, det: 3, topo: true, terr: false, traf: true, smart: true, asp: 18000, awy: 0, vis: 10, obst: true, scale: false, ring: true, ahead: false, vec: 60 };
  function copy(o) { var r = {}, k; for (k in o) r[k] = o[k]; return r; }
  var MORE = {};                                                                  // the rest of its pages: gps-more.js
  var KEEP = ["usr", "cat", "rec", "cdi", "cdion", "clk", "un", "sl", "rw", "bl", "fld", "cols", "asa", "sch"];       // (what it still knows after it's been off)
  function S(A) {
    if (!A.gps) {
      A.gps = { st: [{ p: "home" }], map: copy(MAP0), rg: 4, ra: 11, gnd: true, pan: null, ge: null, fld: ["DIS", "GS", "TRK", "DTK"], fon: true, cols: ["DTK", "DIS", "CUM"],
        fpl: [], leg: 0, dto: null, rec: [], usr: [], cat: [], pop: null, down: null, xf: "alt", t0: A.t,
        obs: null, holds: [], ho: null, susp: false, ptk: null,                 // the course you set (OBS), the holds in the flight plan, the one you're in, the parallel track
        cdi: 0, cdion: false, clk: { f: "24", off: -6 }, un: copy(PLAIN), sl: ["ter", "nrst"], rw: { s: "HS", len: 1000, usr: false }, bl: 0 };
      if (MORE.init) MORE.init(A.gps, A);
    }
    return A.gps;
  }
  function top(s) { return s.st[s.st.length - 1]; }
  function go(s, p, o) { var g = o || {}; g.p = p; s.st.push(g); s.pop = null; return g; }
  function back(s) { if (s.st.length > 1) s.st.pop(); s.pop = null; }
  function home(s) { s.st = [{ p: "home" }]; s.pop = null; s.pan = s.ge = null; }
  function jump(s, p) { home(s); if (p !== "home") go(s, p); }                 // straight to one of the bar's pages
  function recent(s, w) { w = w.base || w; if (/[MCR]/.test(w.k)) return; s.rec = [w].concat(s.rec.filter(function (q) { return q !== w; })).slice(0, 20); }
  function say(s, title, text, ok) { s.pop = { k: "say", title: title, text: text, ok: ok }; }

  /* ---------------- where it's taking you ---------------- */
  // The leg you're on: a direct-to, or one of the flight plan's. Course true in crs (as it is at the waypoint: a straight line on the earth slowly turns, a degree in a hundred miles), here: the same line where you are,
  // magnetic in dtk. xtk: miles off it, + when the course is to your right
  function leg(A) {
    var s = S(A), n = s.fpl.length, o;
    if (s.dto) { var i = s.fpl.indexOf(s.dto.w); return { d: true, a: s.dto.from, w: s.dto.w, crs: s.dto.crs, hold: s.dto.hold || i >= 0 && s.dto.w.hold || null, next: i >= 0 && i < n - 1 ? s.fpl[i + 1] : null }; }
    if (s.leg > 0 && s.leg < n) { o = s.ptk ? beside(s) : null; return { a: s.fpl[s.leg - 1], w: s.fpl[s.leg], next: s.fpl[s.leg + 1] || null, hold: holdAt(s, s.fpl[s.leg]), A: o && o[s.leg - 1], W: o && o[s.leg] }; }
    if (s.vtf && n) return { a: s.fpl[0], w: s.fpl[0], next: s.fpl[1] || null, hold: null };      // (vectors to final, with nothing in front of it)
    return null;
  }
  function holdAt(s, w) { return s.holds.filter(function (h) { return h.w === w; })[0] || w && w.hold || null; }      // (yours, or one that belongs to an approach)
  function allHolds(s) { return s.holds.concat(s.fpl.filter(function (w) { return w.hold && !s.holds.some(function (h) { return h.w === w; }); }).map(function (w) { return w.hold; })); }
  // How long a leg of the flight plan is, and the spots you can go straight to (not "1,500 ft" or "heading 360")
  function far(P, i) { var l = P[i].L && MORE.path && MORE.path(P, i), d = 0, k; if (!l) return gc(P[i - 1], P[i]).d; for (k = 1; k < l.length; k++) d += Math.hypot((l[k][0] - l[k - 1][0]) * Math.cos((LAT + l[k][1] / 60) * RAD) / KX / FTX, (l[k][1] - l[k - 1][1]) / FTY); return d; }
  function stops(s) { return s.fpl.filter(function (w) { return w.k !== "C"; }); }
  // Parallel track (p. 147): where the waypoints from the active leg on lie when the route's moved over. null: it can't be done (a turn of more than 120 degrees)
  function beside(s, p) {
    p = p || s.ptk; var P = s.fpl, d = p.d * p.side, n = [], r = [], i, k; for (i = Math.max(1, s.leg); i < P.length; i++) { var ex = slim(P[i].la), dx = (P[i].x - P[i - 1].x) * ex, dy = P[i].y - P[i - 1].y, l = Math.hypot(dx, dy) || 1; n[i] = [dy / l, -dx / l]; }
    for (i = Math.max(1, s.leg) - 1; i < P.length; i++) { var a = n[i] || n[i + 1], b = n[i + 1] || n[i]; if (!a) return null; k = 1 + a[0] * b[0] + a[1] * b[1]; if (k < 0.5) return null; ex = slim(P[i].la); r[i] = at(P[i].x + (a[0] + b[0]) / k * d / ex, P[i].y + (a[1] + b[1]) / k * d); r[i].x = P[i].x + (a[0] + b[0]) / k * d / ex; r[i].y = P[i].y + (a[1] + b[1]) / k * d; }
    return r;
  }
  function nav(A) {
    var L = leg(A), s = S(A), o = own(A); if (!L) return null;
    var h = s.ho ? s.ho.h : null, X = MORE.leg && s.obs === null && !h ? MORE.leg(A, s, L, o) : null, P = X && X.P || L.W || L.w, Q = L.A || L.a, g = gc(o, P), z = g.d < 1e-6 ? g.b : mod(gc(P, o).b + 180, 360), set = !!h || s.obs !== null || L.d && L.crs !== undefined && L.crs !== null, c, n;      // (X: a leg of an approach or a departure that isn't just a straight line to a fix: gps-proc.js)
    if (s.obs !== null) c = s.obs; else if (h) c = h.crs; else if (X && X.c !== undefined) c = X.c; else if (!L.d) c = mod(gc(P, Q).b + 180, 360); else c = L.crs !== undefined && L.crs !== null ? L.crs : gc(Q, P).d < 0.02 ? z : mod(gc(P, Q).b + 180, 360);
    var off = (z - c) * RAD, here = mod(c + g.b - z, 360), along = g.d * Math.cos(off), last = L.d ? L.next ? null : L.w : s.fpl[s.fpl.length - 1], dd = last ? gc(o, last).d : 99, dep = s.fpl[0], out = dep ? gc(o, dep).d : 99, auto = Math.min(clamp(dd - 29, 1, 2), clamp(out - 29, 1, 2));
    n = { d: !!L.d, a: L.a, w: L.w, next: L.next, crs: c, here: here, dtk: h ? hcrs(h, 0) : set ? mag(c, L.w) : mag(here), dis: g.d, brg: mag(g.b), tb: g.b, along: along, xtk: g.d * Math.sin(off), to: Math.cos(off) >= 0, ete: A.gs > 5 ? g.d / A.gs * 3600 : Infinity,
      term: dd < 31 || out < 30, full: s.cdi ? Math.min(s.cdi, auto) : auto, obs: s.obs !== null, susp: s.ho ? s.susp : !!s.sq, ho: s.ho, hold: L.hold, ptk: !!L.W, crsset: !!L.d && L.crs !== null && L.crs !== undefined, vtf: !!s.vtf, phase: dd < 31 || out < 30 ? "TERM" : "ENR", gp: null };
    if (X) { for (var k in X.n) n[k] = X.n[k]; n.ete = A.gs > 5 ? n.dis / A.gs * 3600 : Infinity; } if (MORE.phase) MORE.phase(A, s, n, o); return n;
  }
  // Each time the page is drawn: on to the next leg once you're there; the map's zoom for the ground or the air
  function follow(A) {
    var s = S(A), o = own(A), n = nav(A);
    if (o.gnd !== s.gnd) s.gnd = o.gnd;                                         // (it keeps a zoom for each: p. 114)
    if (!n || o.gnd || s.obs !== null) return;                                  // (OBS holds the waypoint: nothing moves on, p. 145)
    var arrive = Math.max(0.15, A.gs / 3600 * 9); if (!s.ho && MORE.follow && MORE.follow(A, s, n, o, arrive)) return;
    if (s.ho) {                                                                 // in a hold: round and round until UNSUSP, then on from the fix
      if (n.dis > 0.7) s.ho.far = true; else if (s.ho.far && n.dis < 0.4 && n.along < arrive && Math.cos((o.trk - s.ho.h.crs) * RAD) > 0.3) { s.ho.far = false; s.ho.done = true; if (!s.susp) { s.ho = null; onward(s, n, o); } } return;
    }
    if (n.along > arrive || Math.abs(n.xtk) > 2.5) return;
    if (n.hold) { s.ho = { h: n.hold, w: n.w, entry: entry(n.hold, o.trk), done: entry(n.hold, o.trk) === "direct", far: false }; s.susp = !n.hold.once; return; }      // (once: the hold that turns you round on an approach)
    onward(s, n, o);
  }
  function onward(s, n, o) { s.vtf = false; s.sq = false; if (n.d) { var i = s.fpl.indexOf(n.w); if (i >= 0 && i < s.fpl.length - 1) { s.dto = null; s.leg = i + 1; } } else if (s.leg < s.fpl.length - 1) s.leg++; if (o) s.lg0 = { i: s.leg, x: o.x, y: o.y, la: o.la, lo: o.lo }; }      // (lg0: where you were when the leg began)
  // Which way into the hold when you get there flying trk: the 70 degree rule
  function entry(h, trk) { var a = mod((trk - h.crs) * h.turn, 360); return a > 110 && a < 180 ? "teardrop" : a >= 180 && a < 290 ? "parallel" : "direct"; }
  // The hold on the ground, in flat miles: round (the racetrack, from the fix, the way it's flown) and way (its entry). Turns at 3 degrees a second
  function racetrack(A, h, trk) {
    var v = A.gs > 50 ? A.gs : 100, r = v / 60 / Math.PI, L = h.type === "T" ? v * h.time / 3600 : h.dis, u = h.crs * RAD, dx = Math.sin(u), dy = Math.cos(u), nx = dy * h.turn, ny = -dx * h.turn, w = h.w, i, a, round = [], way = null, e;
    var ex = w.la === undefined ? 1 : slim(w.la); function p(f, q) { return [w.x + (dx * f + nx * q) / ex, w.y + dy * f + ny * q]; }      // f: past the fix along the inbound course, q: over to the side it turns to
    for (i = 0; i <= 12; i++) { a = i * 15 * RAD; round.push(p(Math.sin(a) * r, r - Math.cos(a) * r)); } for (i = 0; i <= 12; i++) { a = i * 15 * RAD; round.push(p(-L - Math.sin(a) * r, r + Math.cos(a) * r)); } round.push(p(0, 0));
    if (trk !== null && trk !== undefined) {
      e = entry(h, trk); if (e === "teardrop") { var c = Math.cos(30 * RAD), z = L / c, R = z * 0.5 / (1 + c); way = [p(0, 0), p(-L, z / 2)]; for (i = 1; i <= 14; i++) { a = i * 15 * RAD; var m = [-L - R * 0.5, z / 2 - R * c]; way.push(p(m[0] + R * Math.sin(30 * RAD - a) , m[1] + R * Math.cos(30 * RAD - a))); } way.push(p(0, 0)); }
      else if (e === "parallel") { way = [p(0, 0), p(-L, 0)]; for (i = 1; i <= 50; i++) { a = i * 6 * RAD; var f = -L - Math.sin(a) * r, q = r - Math.cos(a) * r; way.push(p(f, q)); if (a > Math.PI && Math.cos(a) * q + Math.sin(a) * f >= 0) break; } way.push(p(0, 0)); }
    }
    return { round: round, way: way, entry: e };
  }
  function closestLeg(A) {                                                      // (after Remove: the leg you're nearest to, p. 163)
    var s = S(A), o = own(A), best = 0, q = 1e9;
    for (var i = 1; i < s.fpl.length; i++) {
      var a = s.fpl[i - 1], b = s.fpl[i], dx = b.x - a.x, dy = b.y - a.y, t = clamp(((o.x - a.x) * dx + (o.y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1), d = Math.hypot(a.x + t * dx - o.x, a.y + t * dy - o.y);
      if (d < q - 1e-6) { q = d; best = i; }
    }
    return best;
  }
  function planned(A) { var s = S(A); s.fpl.length > 1 ? s.leg = clamp(s.leg || 1, 1, s.fpl.length - 1) : s.leg = 0; }
  function free(s) { s.obs = null; s.ho = null; s.susp = false; s.ptk = null; s.vtf = false; s.sq = false; s.ma = false; s.lg0 = null; }      // (a new way to go: OBS, the hold and the parallel track end)
  function direct(A, w, crs, hold) {
    var s = S(A), o = own(A), i = s.fpl.indexOf(w); if (i < 0) { i = s.fpl.findIndex(function (q, n) { return n >= (s.leg || 0) && q.base === w; }); if (i >= 0) w = s.fpl[i]; } s.dto = { w: w, from: { la: o.la, lo: o.lo, x: o.x, y: o.y }, crs: crs === undefined ? null : crs, hold: hold || null }; if (i > 0) s.leg = i; free(s); recent(s, w); s.pan = s.ge = null; jump(s, "map");
  }

  /* ---------------- letters, keys and pictures ---------------- */
  // The unit's letters are DejaVu Sans (gps-font.woff2 has the ones it needs)
  var FONT = 'GNX,"DejaVu Sans",Verdana,sans-serif', READY = 0;
  if (window.FontFace && document.fonts) try { var ff = new FontFace("GNX", "url(gps-font.woff2)"); document.fonts.add(ff); ff.load().then(function () { READY++; }, function () { /* the device's own will do */ }); } catch (e) { /* the same */ }
  // y: the middle of the capitals. al: "right", "center". max: squeezed to fit. o: the outline's thickness (letters that stand on the map)
  function T(g, s, x, y, h, col, al, max, o, b) {
    s = String(s); g.font = (b ? "bold " : "") + h + "px " + FONT; g.textAlign = "left"; g.textBaseline = "alphabetic";
    var w = g.measureText(s).width, k = max && w > max ? max / w : 1; x -= al === "right" ? w * k : al === "center" ? w * k / 2 : 0; y += h * 0.365;
    g.save(); g.translate(x, y); if (k < 1) g.scale(k, 1);
    if (o && s.indexOf("_") < 0) { g.strokeStyle = o < 0 ? WH : BK; g.lineWidth = Math.abs(o); g.lineJoin = "round"; g.strokeText(s, 0, 0); }
    g.fillStyle = col || WH;
    if (s.indexOf("_") >= 0) { var c = 0, i, d; for (i = 0; i < s.length; i++) { d = g.measureText(s[i]).width; if (s[i] === "_") g.fillRect(c + d * 0.06, -h * 0.075, d * 0.86, h * 0.085); else g.fillText(s[i], c, 0); c += d; } }      // (a blank to be filled in: a dash on the line)
    else g.fillText(s, 0, 0);
    g.restore(); return w * k;
  }
  function wide(g, s, h) { g.font = h + "px " + FONT; return g.measureText(s).width; }
  // A number with its small unit: right edge at x, or centred on it
  function N(g, v, u, x, y, h, col, al, o, small) {
    if (UN.sm && u) u = u === "NM" ? "SM" : u === "KT" ? "MPH" : u;
    var k = h * (small || 0.76), a = wide(g, v, h), b = u ? wide(g, u, k) + (u[0] === "\u00b0" ? 0 : h * 0.1) : 0; x -= al === "right" ? a + b : al === "center" ? (a + b) / 2 : 0;
    T(g, v, x, y, h, col, "left", 0, o); if (u) T(g, u, x + a + b - wide(g, u, k), y + (h - k) * 0.365, k, col, "left", 0, o); return a + b;
  }
  function rr(g, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function line(g, x0, y0, x1, y1, col, w) { g.strokeStyle = col; g.lineWidth = w || 1; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
  function poly(g, p, f, s, w) { g.beginPath(); p.forEach(function (q, i) { if (i) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); }); g.closePath(); if (f) { g.fillStyle = f; g.fill(); } if (s) { g.strokeStyle = s; g.lineWidth = w || 1; g.lineJoin = "round"; g.stroke(); } }
  function circ(g, x, y, r, f, s, w) { g.beginPath(); g.arc(x, y, r, 0, 7); if (f) { g.fillStyle = f; g.fill(); } if (s) { g.strokeStyle = s; g.lineWidth = w || 1; g.stroke(); } }
  function grad(g, y0, y1, l) { var q = g.createLinearGradient(0, y0, 0, y1); l.forEach(function (c, i) { if (c.join) q.addColorStop(c[0], c[1]); else q.addColorStop(i / (l.length - 1), c); }); return q; }
  // One of its keys: black glass with light falling on its top edge. on: teal, chosen or under your finger. r: a round one's radius
  function face(g, x, y, w, h, on, r) {
    r = r || 6; rr(g, x, y, w, h, r); g.fillStyle = BK; g.fill(); g.strokeStyle = "#000"; g.lineWidth = 2; g.stroke();
    rr(g, x + 1.4, y + 1.4, w - 2.8, h - 2.8, r - 1); g.strokeStyle = grad(g, y, y + h, ["#5f7284", "#49565f", "#2f373f"]); g.lineWidth = 1.7; g.stroke();
    rr(g, x + 3.6, y + 3.6, w - 7.2, h - 7.2, r - 2.4); g.fillStyle = on ? grad(g, y, y + h, ["#2ba9bd", "#0f7f91", "#0a6474"]) : r > 12 ? grad(g, y, y + h, ["#2a3946", "#141b21", "#07090b", "#0b1013"]) : grad(g, y + 3, y + 36, [[0, "#4d6881"], [0.13, "#344656"], [0.27, "#212d38"], [0.52, "#0c1014"], [0.8, "#030405"], [1, "#000"]]); g.fill();
  }
  // o.t: its words (two lines with |), o.h: how tall, o.v: a cyan value under them, o.u its unit, o.i: a picture, o.dim: can't be used now, o.tog: a green bar (true) or a gray one (false)
  function key(g, s, h, id, x, y, w, hh, o) {
    o = o || {}; if (o.dim) g.globalAlpha = 0.33; face(g, x, y, w, hh, o.on || (!!id && s.down === id)); var cx = x + w / 2, L = o.t ? o.t.split("|") : [], z = o.h || 18, m = w - 10, by;
    if (o.i) o.i(g, cx, y + (o.iy || hh * 0.38));
    if (o.v !== undefined) { T(g, L[0], cx, y + (o.ty || 15), z, LB, "center", m); if (o.u) N(g, o.v, o.u, cx, y + (o.vy || hh * 0.66), o.vh || 23, o.c || CY, "center"); else T(g, o.v, cx, y + (o.vy || hh * 0.66), o.vh || 23, o.c || CY, "center", m); }
    else { by = o.i ? y + hh - (o.ib || 12) : y + (o.tog !== undefined ? hh * 0.42 : hh / 2); L.forEach(function (q, n) { T(g, q, cx, by + (o.i ? n - L.length + 1 : n - (L.length - 1) / 2) * z * 1.08, z, o.c || LB, "center", m); }); }
    if (o.tog !== undefined) { g.fillStyle = o.tog ? "#44d62c" : "#4a4d50"; g.fillRect(cx - w * 0.2, y + hh - 14, w * 0.4, 3); }
    g.globalAlpha = 1; if (!o.dim && id) h.push([id, x, y, w, hh]);
  }

  // The world as a small round picture (Natural Earth's coastlines, very much simplified)
  var LAND = [[78,15,80,35,72,50,67,51,66,42,57,46,61,30,73,15,76,24],[73,1,80,5,83,14,76,12],[-25,-88,-25,-84,-32,-78,-35,-73,-33,-67,-27,-79,-25,-79,-25,-74,-23,-77,-23,-68,-28,-65,-31,-61,-28,-64,-27,-60,-36,-52,-41,-42,-42,-34,-43,-41,-50,-38,-52,-26,-46,-29,-48,-22,-45,-21,-45,-12,-39,-17,-40,-12,-38,-17,-34,-15,-28,0,-19,10,-22,30,-27,46,-29,45,-27,49,-30,54,-28,69,-33,61,-38,27,-45,8,-43,-11,-45,-10,-56,-25,-58,-43,-58,-31,-59,-34,-58,-53,-52,-64,-50,-74,-53,-78,-61,-72,-65,-70,-58,-75,-58,-78,-52,-81,-53,-82,-42,-87,-33,-84,-29,-84],[23,-92,36,-87,50,-86,52,-85,58,-81,59,-76,65,-66,59,-73,56,-79,53,-71,58,-68,60,-53,63,-47,57,-54,56,-52,59,-50,59,-47,63,-38,57,-27,60,-18,58,-12,55,-18,58,-2,48,-31,44,-22,43,-11,39,-29,35,-34,24,-40,27,-33,29,-36,32,-30,24,-17,16,-40,23,-16,28,-15,22,6,22,20,16,39,9,46,6,25,8,15,5,-5,-5,-7,-9,-17,-9,-30,-3,-48,5,-50,10,-41,17,-42,18,-49,12,-52,19,-56,16,-59,17,-62,14,-61,11,-49,6,-60,9,-53,8,-51,4,-58,-1,-49,-4,-49,-4,-57,-1,-58,-2,-64,3,-69,3,-73,4,-70,8,-70,10,-76,8,-77,8,-81,7,-82,5,-71,2,-78,7,-87,12,-84,10,-83,12,-80,13,-85,20,-84,18,-87,19,-89,23,-83,19,-89],[-4,-97,-5,-90,-7,-86,-13,-82,-16,-76,-17,-80,-14,-86,-13,-91]];
  var USA = [3,1,52,0,63,3,73,10,73,20,86,11,92,11,96,5,100,12,95,15,95,20,85,25,86,28,84,31,84,26,83,29,85,35,75,46,77,62,71,50,66,49,61,49,61,52,52,51,48,55,47,60,41,51,36,52,31,45,13,43,7,38,1,23,0,3,4,6];
  function pairs(a, kx, ky) { var o = [], i; for (i = 0; i < a.length; i += 2) o.push([a[i] * kx, a[i + 1] * (ky || kx)]); return o; }
  function globe(g, x, y, k) {
    var w = 37 * k, h = 26.5 * k; g.save(); g.translate(x, y); g.beginPath(); g.ellipse(0, 0, w, h, 0, 0, 7); g.fillStyle = "#050b10"; g.fill(); g.clip();
    g.strokeStyle = "#2f93b3"; g.lineWidth = 1.1 * k; [0.33, 0.66].forEach(function (q) { g.beginPath(); g.ellipse(0, 0, w * q, h, 0, 0, 7); g.stroke(); }); line(g, 0, -h, 0, h, "#2f93b3", 1.1 * k); [-0.45, 0, 0.45].forEach(function (q) { line(g, -w, h * q, w, h * q, "#2f93b3", 1.1 * k); });
    g.lineWidth = 1; LAND.forEach(function (l) { poly(g, pairs(l, w / 100, h / 97), grad(g, -h, h, ["#c4df72", "#9ccb52", "#6fae3e"]), "#20380f", 0.8 * k); });
    g.restore(); g.beginPath(); g.ellipse(x, y, w, h, 0, 0, 7); g.strokeStyle = "#2f93b3"; g.lineWidth = 1.3 * k; g.stroke();
  }
  // The airplane from above. Its nose is at x, y; a: which way it points
  var JET = [[0, 0], [2.2, 1.6], [3, 5], [3.2, 12.4], [21, 15], [21, 20.4], [3.2, 21.4], [2, 32], [8.4, 35], [8.4, 38.2], [0, 37.6]];
  function plane(g, x, y, a, k, mid) {
    g.save(); g.translate(x, y); g.rotate(a * RAD); g.scale(k, k); if (mid) g.translate(0, -18);
    var p = JET.concat(JET.slice(1, -1).reverse().map(function (q) { return [-q[0], q[1]]; })); poly(g, p, null, "rgba(0,0,0,.9)", 3); var f = g.createLinearGradient(-6, 0, 8, 0); f.addColorStop(0, "#ffffff"); f.addColorStop(0.45, "#f2f3f4"); f.addColorStop(1, "#a9adb2"); poly(g, p, f);
    line(g, 0, 5, 0, 36, "#8f959b", 0.9); line(g, -21, 20, -3.2, 21, "#9da2a7", 1); line(g, 3.2, 21, 21, 20, "#85898e", 1); g.restore();
  }
  // Garmin's direct-to sign: a D with an arrow through it
  function dto(g, x, y, k, col) {
    var c = col || grad(g, y - 15 * k, y + 15 * k, ["#a5def5", "#4fb0d8", "#1f86b5"]); g.save(); g.lineJoin = "miter"; line(g, x - 31 * k, y, x + 20 * k, y, c, 3 * k); poly(g, [[x + 17 * k, y - 8 * k], [x + 32 * k, y], [x + 17 * k, y + 8 * k]], c);
    g.beginPath(); g.moveTo(x - 14 * k, y - 14 * k); g.lineTo(x - 6 * k, y - 14 * k); g.bezierCurveTo(x + 14 * k, y - 14 * k, x + 14 * k, y + 14 * k, x - 6 * k, y + 14 * k); g.lineTo(x - 14 * k, y + 14 * k); g.closePath(); g.strokeStyle = c; g.lineWidth = 4 * k; g.stroke(); g.restore();
  }
  var BLUE = ["#c6ecfa", "#63bfe2", "#1c7fb0"];
  function turnBack(g, x, y, k) {                                                 // the curved arrow of Back and Cancel
    g.save(); g.translate(x, y); g.scale(k, k); g.beginPath(); g.moveTo(-27, -4); g.lineTo(-9, -17); g.lineTo(-10, -9.5); g.bezierCurveTo(8, -13, 25, -8, 25, 4); g.bezierCurveTo(25, 13, 14, 17, 3, 17); g.bezierCurveTo(13, 14, 15, 10, 14, 6); g.bezierCurveTo(12, 0, 2, -1, -8, 1); g.lineTo(-6, 9); g.closePath();
    g.fillStyle = grad(g, -17, 17, BLUE); g.fill(); g.strokeStyle = "#0b2c3d"; g.lineWidth = 1; g.stroke(); g.restore();
  }
  function lens(g, x, y, k, col) { circ(g, x + 4 * k, y - 4 * k, 9 * k, null, col || "#e6eef4", 2.6 * k); line(g, x - 3 * k, y + 3 * k, x - 14 * k, y + 13 * k, col || "#e6eef4", 4 * k); }
  function house(g, x, y, k) { g.save(); g.translate(x, y); g.scale(k, k); poly(g, [[-14, 1], [0, -10], [14, 1], [11, 4], [0, -4.6], [-11, 4]], grad(g, -10, 4, BLUE)); poly(g, [[-9, 3.4], [0, -3.4], [9, 3.4], [9, 11], [2.6, 11], [2.6, 5], [-2.6, 5], [-2.6, 11], [-9, 11]], grad(g, -3, 11, ["#a8dcf2", "#3d9cc6"])); g.restore(); }
  function cross(g, x, y, k) { [[1, 3], [0, 1.4]].forEach(function (q) { g.strokeStyle = q[0] ? BK : WH; g.lineWidth = q[1] * 1.6 * k; g.beginPath(); [[0, -1], [0, 1], [-1, 0], [1, 0]].forEach(function (d) { g.moveTo(x + d[0] * 6 * k, y + d[1] * 6 * k); g.lineTo(x + d[0] * 17 * k, y + d[1] * 17 * k); g.moveTo(x + d[0] * 17 * k - d[1] * 4.5 * k, y + d[1] * 17 * k - d[0] * 4.5 * k); g.lineTo(x + d[0] * 17 * k + d[1] * 4.5 * k, y + d[1] * 17 * k + d[0] * 4.5 * k); }); g.stroke(); }); }

  // The signs for airports and stations (p. 124). r: half as wide. rot: how far the map is turned
  // ifr: as on the G3X's IFR map: brown airports, blue ones with an approach, gray fixes, black stations
  function sym(g, w, x, y, r, rot, ifr) {
    var i, a, c; g.save(); g.translate(x, y); g.lineJoin = "round";
    if (w.fly || w.k === "R") { circ(g, 0, 0, r, BK, "#17e3e3", r * 0.17); [0, 90, 180, 270].forEach(function (q) { g.save(); g.rotate(q * RAD); poly(g, [[0, -r * 0.92], [r * 0.24, -r * 0.24], [0, 0], [-r * 0.24, -r * 0.24]], "#17e3e3"); g.restore(); }); circ(g, 0, 0, r * 0.2, BK); }      // (one you fly over before you turn, p. 157)
    else if (w.k === "A") {
      c = ifr ? w.more && w.more.ap ? "#0c4da2" : "#7d4a1f" : w.twr ? grad(g, -r, r, ["#4cc3f2", "#1897d4", "#0f7ab5"]) : "#fb0cf5";
      if (w.svc && !w.kind) [0, 90, 180, 270].forEach(function (q) { g.save(); g.rotate(q * RAD); g.fillStyle = ifr ? WH : BK; g.fillRect(-r * 0.36, -r * 1.12, r * 0.72, r); g.fillStyle = c; g.fillRect(-r * 0.24, -r, r * 0.48, r); g.restore(); });
      var q = w.svc && !w.kind ? r * 0.74 : r * 0.84; circ(g, 0, 0, q, c, ifr ? WH : BK, Math.max(1, r * 0.1));
      if (w.kind === 3) { g.strokeStyle = WH; g.lineWidth = r * 0.17; g.beginPath(); g.moveTo(0, -r * 0.3); g.lineTo(0, r * 0.52); g.moveTo(-r * 0.3, -r * 0.08); g.lineTo(r * 0.3, -r * 0.08); g.moveTo(-r * 0.46, r * 0.14); g.quadraticCurveTo(-r * 0.36, r * 0.52, 0, r * 0.52); g.quadraticCurveTo(r * 0.36, r * 0.52, r * 0.46, r * 0.14); g.stroke(); circ(g, 0, -r * 0.42, r * 0.13, null, WH, r * 0.13); }      // (an anchor)
      else if (w.kind) T(g, w.kind === 2 ? "H" : "R", 0, 0, r * 1.25, WH, "center", 0, 0, 1);
      else if (w.soft) circ(g, 0, 0, q * 0.56, WH, BK, 0.8);
      else if (w.brg !== undefined) { g.rotate((w.brg - (rot || 0)) * RAD); g.fillStyle = WH; g.fillRect(-r * 0.12, -q * 0.78, r * 0.24, q * 1.56); }
    } else if (w.k === "V") {
      c = ifr ? BK : "#17e3e3"; var hex = function (z) { var l = []; for (i = 0; i < 6; i++) l.push([Math.cos(i * 60 * RAD) * z, Math.sin(i * 60 * RAD) * z]); return l; };
      if (ifr) {                                                                  // (only outlines, as on a chart)
        if (w.t === "VOR-DME" || w.t === "DME") { g.fillStyle = WH; g.strokeStyle = BK; g.lineWidth = 1.5; g.fillRect(-r * 0.92, -r * 0.8, r * 1.84, r * 1.6); g.strokeRect(-r * 0.92, -r * 0.8, r * 1.84, r * 1.6); }
        else if (w.t !== "VOR") [30, 150, 270].forEach(function (t) { g.save(); g.rotate(t * RAD); g.fillStyle = w.t === "TACAN" ? WH : BK; g.strokeStyle = BK; g.lineWidth = 1.4; g.beginPath(); g.rect(r * 0.62, -r * 0.42, r * 0.38, r * 0.84); g.fill(); g.stroke(); g.restore(); });
        if (w.t !== "DME") poly(g, hex(r * 0.8), WH, BK, 1.6); r *= 0.8;
      } else if (w.t === "VOR-DME" || w.t === "DME") { g.fillStyle = c; g.fillRect(-r * 0.86, -r * 0.8, r * 1.72, r * 1.6); g.strokeStyle = BK; g.lineWidth = 1; g.strokeRect(-r * 0.86, -r * 0.8, r * 1.72, r * 1.6); poly(g, w.t === "DME" ? [[-r * 0.55, -r * 0.5], [r * 0.55, -r * 0.5], [r * 0.55, r * 0.5], [-r * 0.55, r * 0.5]] : hex(r * 0.72), BK); }
      else {
        if (w.t !== "VOR") [30, 150, 270].forEach(function (t) { g.save(); g.rotate((t + 0) * RAD); g.fillStyle = c; g.strokeStyle = BK; g.lineWidth = 0.8; g.beginPath(); g.rect(r * 0.5, -r * 0.42, r * 0.5, r * 0.84); g.fill(); g.stroke(); g.restore(); });
        poly(g, hex(r * 0.92), w.t === "TACAN" ? BK : c, w.t === "TACAN" ? c : BK, 1); poly(g, hex(r * 0.56), BK, w.t === "TACAN" ? c : null, 1);
      }
      circ(g, 0, 0, r * 0.2, c);
    } else if (w.k === "N") { for (a = 1; a < 4; a++) for (i = 0; i < a * 7; i++) { c = i * 2 * Math.PI / (a * 7); circ(g, Math.cos(c) * r * a * 0.32, Math.sin(c) * r * a * 0.32, r * 0.1, ifr ? "#7d4a1f" : "#f215e6"); } circ(g, 0, 0, r * 0.15, ifr ? "#7d4a1f" : "#f215e6"); }
    else if (w.k === "I" && type(w) === "Q") { g.lineCap = "butt"; for (i = 0; i < 4; i++) { g.beginPath(); g.arc(0, 0, r * 0.95, (i * 90 + 16) * RAD, (i * 90 + 74) * RAD); g.strokeStyle = BK; g.lineWidth = r * 0.36; g.stroke(); g.strokeStyle = "#ff8c1a"; g.lineWidth = r * 0.2; g.stroke(); } poly(g, [[0, -r * 0.56], [r * 0.56, r * 0.4], [-r * 0.56, r * 0.4]], "#ff8c1a", BK, 0.8); }
    else if (w.k === "I") poly(g, [[0, -r * 0.86], [r * 0.9, r * 0.7], [-r * 0.9, r * 0.7]], ifr ? "#a7adb2" : grad(g, -r, r, ["#5ff4f4", "#0ccccc"]), ifr ? "#33383c" : BK, 1);
    else if (w.k === "U") { g.fillStyle = grad(g, -r, r, ["#ffb42e", "#f28a00"]); g.fillRect(-r * 0.75, -r * 0.75, r * 1.5, r * 1.5); g.strokeStyle = BK; g.lineWidth = 1.4; g.strokeRect(-r * 0.75, -r * 0.75, r * 1.5, r * 1.5); }
    else if (w.k === "C") { g.fillStyle = "#0ccccc"; g.fillRect(-r * 0.4, -r * 0.4, r * 0.8, r * 0.8); }      // (worked out: where a climb ends, or a turn)
    else circ(g, 0, 0, r * 0.3, WH, BK, 1);
    g.restore();
  }
  var APT = { k: "A", twr: 0, svc: 1, kind: 0, brg: 45 }, TWR = { k: "A", twr: 1, svc: 1, kind: 0, brg: 45 }, VTC = { k: "V", t: "VORTAC" }, NDB = { k: "N" }, INT = { k: "I" }, USR = { k: "U" };

  // The pictures on the keys. Each is drawn round x, y, about 70 wide at k = 1
  var I = {
    map: function (g, x, y) { globe(g, x, y, 1); },
    traf: function (g, x, y, k) {
      g.save(); g.translate(x, y); g.scale(k || 1, k || 1); poly(g, [[-15, -29], [-2, -16], [-15, -3], [-28, -16]], WH); g.strokeStyle = WH; g.lineWidth = 2.6; g.beginPath(); g.moveTo(7, -4); g.lineTo(7, -23); g.moveTo(1, -16); g.lineTo(7, -23.5); g.lineTo(13, -16); g.stroke();
      T(g, "-08", -18, 10, 18, WH, "center", 0, 0, 1); poly(g, [[21, 1], [33, 13.5], [21, 26], [9, 13.5]], null, WH, 3.6); g.restore();
    },
    ter: function (g, x, y, k) {
      g.save(); g.translate(x, y); g.scale(k || 1, k || 1); poly(g, [[-40, 26], [-18, -6], [-12, -2], [7, -25], [14, -12], [21, -8], [40, 26]], "#1d1a18", "#4b3b2a", 1);
      poly(g, [[-11, -2], [7, -23], [13, -11], [20, -7], [27, 5], [14, 9], [5, 3], [-4, 8]], grad(g, -23, 8, ["#f0603a", "#c22a1c"])); poly(g, [[-31, 12], [-18, -5], [-8, 6], [-2, 10], [5, 4], [14, 10], [27, 6], [31, 14], [14, 17], [-6, 13]], grad(g, -5, 17, ["#f7c94a", "#e08f1e"])); poly(g, [[-38, 24], [-30, 13], [-6, 14], [-2, 24]], "#f1d9a0"); poly(g, [[3, 24], [5, 15], [14, 18], [31, 15], [37, 24]], "#e9b64a"); g.beginPath(); g.moveTo(-2, 25); g.quadraticCurveTo(-1, 14, -9, 7); g.lineTo(0, 11); g.quadraticCurveTo(5, 16, 3, 25); g.closePath(); g.fillStyle = "#fbf3d4"; g.fill(); g.restore();
    },
    fisb: function (g, x, y) {
      g.save(); g.translate(x, y); poly(g, pairs(USA, 0.46).map(function (q) { return [q[0] - 12, q[1] - 21]; }), "#0a0c0e", "#dfe6ea", 1.6); [[2, 0, 9, "#28c22a"], [8, -4, 7, "#28c22a"], [3, 0, 5.4, "#f4ea22"], [9, -5, 4, "#f4ea22"], [3, 0, 2.7, "#ee2e1c"], [10, -5, 2, "#ee2e1c"]].forEach(function (c) { circ(g, c[0], c[1], c[2], c[3]); });
      g.strokeStyle = "#aab4bb"; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-33, 20); g.lineTo(-23, -16); g.lineTo(-13, 20); [[0, 13], [1, 7], [2, 1], [3, -5]].forEach(function (q) { var a = 8.4 - q[0] * 1.8, b = a - 1.8; g.moveTo(-23 - a, q[1]); g.lineTo(-23 + b, q[1] - 6); g.moveTo(-23 + a, q[1]); g.lineTo(-23 - b, q[1] - 6); }); g.stroke();
      for (var i = 0; i < 8; i++) { var c = Math.cos(i * 45 * RAD), n = Math.sin(i * 45 * RAD); line(g, -23 + c * 3, -18 + n * 3, -23 + c * 11, -18 + n * 11, "#49b4dd", 1.6); } g.restore();
    },
    nrst: function (g, x, y, k) { g.save(); g.translate(x, y); g.scale(k || 1, k || 1); sym(g, { k: "A", svc: 1, kind: 0, brg: 0 }, -24, 11, 12); line(g, -8, 5, 10, -2, "#e0127c", 2.4); poly(g, [[-14, 7.4], [-6, -0.5], [-3, 7]], "#e0127c"); plane(g, 19, -8, 66, 0.98, 1); g.restore(); },
    fpl: function (g, x, y, k) {
      g.save(); g.translate(x, y); g.scale(k || 1, k || 1); line(g, -29, 20, 12, -3, "#f0148c", 3); line(g, 12, -3, 30, 20, "#9fb4c2", 3); g.fillStyle = "#fb0cf5"; rr(g, -35, 15, 12, 11, 4); g.fill(); g.fillStyle = WH; g.fillRect(-30, 17, 1.8, 7); poly(g, [[12, -9], [19, 3], [5, 3]], "#2f8fd0"); circ(g, 31, 21, 5.4, "#2f9fd0"); plane(g, -11, -5, 58, 1.06, 1); g.restore();
    },
    proc: function (g, x, y, k) { g.save(); g.translate(x, y); g.scale(k || 1, k || 1); line(g, -36, 29, -13, 5, "#f0148c", 3); g.strokeStyle = "#9ba1a6"; g.lineWidth = 3.4; g.beginPath(); g.moveTo(-12, 5); g.lineTo(-3, -9); g.lineTo(27, -13); g.arc(28, -5, 8, -1.6, 1.35); g.lineTo(-11, 5); g.stroke(); poly(g, [[-18, 11], [-9, 9], [-15, 1]], "#2f8fd0"); plane(g, -14, -12, 28, 1, 1); g.restore(); },
    wpt: function (g, x, y, k) { g.save(); g.translate(x, y); g.scale(k || 1, k || 1); sym(g, APT, 1, -13, 16); sym(g, NDB, -26, 11, 13); sym(g, VTC, 27, 11, 13.5); g.restore(); },
    util: function (g, x, y) {
      g.save(); g.translate(x, y); g.strokeStyle = "#a59a86"; g.lineWidth = 4; g.beginPath(); g.moveTo(-8, -13); g.quadraticCurveTo(-7, -20, 2, -20); g.quadraticCurveTo(12, -20, 12, -13); g.stroke();
      poly(g, [[-26, -7], [-14, -14], [26, -12], [17, -3]], "#c8a663", "#3a2a12", 1); poly(g, [[-26, -7], [17, -3], [17, 21], [-24, 15]], grad(g, -7, 21, ["#b58b45", "#8a6428", "#6d4c1c"]), "#3a2a12", 1); poly(g, [[17, -3], [26, -12], [26, 11], [17, 21]], "#7a5620", "#3a2a12", 1); line(g, -26, 0, 17, 5, "#5f4216", 1.6); g.fillStyle = "#dcdad2"; g.fillRect(-7, 0, 6, 7); g.restore();
    },
    sys: function (g, x, y) {
      g.save(); g.translate(x, y); [[-24, 6, 9], [-11, 14, 7]].forEach(function (c) { for (var i = 0; i < 8; i++) { g.save(); g.translate(c[0], c[1]); g.rotate(i * 45 * RAD); g.fillStyle = "#c3c9ce"; g.fillRect(-2, -c[2] - 2.6, 4, 5); g.restore(); } circ(g, c[0], c[1], c[2], "#c3c9ce", "#4b5157", 1); circ(g, c[0], c[1], c[2] * 0.45, "#0a0c0e"); });
      g.save(); g.rotate(42 * RAD); g.fillStyle = grad(g, -6, 6, ["#f4f6f7", "#9aa2a8"]); g.strokeStyle = "#3f464c"; g.lineWidth = 1; g.beginPath(); g.rect(-4, -20, 8, 38); g.fill(); circ(g, 0, -23, 9, "#dfe4e7", "#3f464c", 1); circ(g, 0, 21, 6, "#cfd5d9", "#3f464c", 1); g.fillStyle = "#0a0c0e"; g.fillRect(-3.4, -34, 6.8, 12); g.restore();
      g.fillStyle = grad(g, -2, 20, ["#a4dcf2", "#3b98c4"]); g.fillRect(6, -1, 28, 20); g.fillRect(9, -5, 7, 5); g.fillRect(24, -5, 7, 5); g.strokeStyle = "#12455e"; g.strokeRect(6, -1, 28, 20); T(g, "-", 13, 8, 17, "#07222f", "center", 0, 0, 1); T(g, "+", 27, 8, 17, "#07222f", "center", 0, 0, 1); g.restore();
    },
    menu: function (g, x, y) { g.fillStyle = grad(g, y - 17, y + 17, ["#1f7fa8", "#0d4d6b"]); g.fillRect(x - 24, y - 17, 48, 34); [-12, -4, 4, 12].forEach(function (d) { g.fillStyle = "#bfe8f7"; g.fillRect(x - 13, y + d - 2.6, 35, 4.4); g.fillStyle = "#e9f8fd"; g.fillRect(x - 21, y + d - 2.6, 4, 4.4); }); },
    shift: function (g, x, y) { poly(g, [[x, y - 17], [x + 17, y], [x + 8, y], [x + 8, y + 15], [x - 8, y + 15], [x - 8, y], [x - 17, y]], "#16323f", "#8fd6f0", 2.4); },
    msg: function (g, x, y) { g.fillStyle = grad(g, y - 17, y + 17, ["#a9e0f5", "#3fa3cc"]); g.fillRect(x - 19, y - 17, 38, 34); T(g, "M", x, y, 37, "#0a0f14", "center"); },
    back: function (g, x, y) { turnBack(g, x, y, 0.98); },
    cancel: function (g, x, y) { turnBack(g, x, y - 5, 0.72); [[BK, 8.5], ["#6b78c9", 5.5]].forEach(function (q) { line(g, x - 9, y - 3, x + 9, y + 15, q[0], q[1]); line(g, x + 9, y - 3, x - 9, y + 15, q[0], q[1]); }); },
    remove: function (g, x, y) { circ(g, x, y, 18, null, "#4a90b8", 3.4); dto(g, x, y, 0.5); line(g, x - 12.6, y - 12.6, x + 12.6, y + 12.6, "#4a90b8", 3.4); },
    find: function (g, x, y) { lens(g, x + 2, y, 1.05); },
    filter: function (g, x, y) { sym(g, APT, x, y - 9, 11); sym(g, NDB, x - 14, y + 8, 9); sym(g, VTC, x + 14, y + 8, 9.5); },
    undo: function (g, x, y) { g.strokeStyle = grad(g, y - 16, y + 16, BLUE); g.lineWidth = 6; g.beginPath(); g.arc(x, y, 13, 1.9, 0.4 + 6.28); g.stroke(); poly(g, [[x + 4, y + 8], [x + 20, y + 3], [x + 14, y + 18]], "#2f8fbb"); },
    done: function (g, x, y) { poly(g, [[x - 18, y - 1], [x - 11, y - 8], [x - 5, y + 2], [x + 13, y - 18], [x + 19, y - 12], [x - 5, y + 15]], grad(g, y - 18, y + 15, ["#8dff3f", "#2bbf12"]), "#0c3d05", 1); },
    info: function (g, x, y) { sym(g, { k: "A", svc: 1, kind: 0 }, x, y, 20); T(g, "i", x, y, 25, WH, "center", 0, 0, 1); },
    rwys: function (g, x, y) { [[78, 1], [-52, 0]].forEach(function (q) { g.save(); g.translate(x, y); g.rotate(q[0] * RAD); g.fillStyle = "#b9bec2"; g.fillRect(-4.4, -26, 8.8, 52); g.strokeStyle = "#4b5054"; g.lineWidth = 1; g.strokeRect(-4.4, -26, 8.8, 52); g.setLineDash([5, 4]); line(g, 0, -20, 0, 20, "#f6f7f8", 1.4); g.setLineDash([]); g.restore(); }); },
    freq: function (g, x, y) { [22, 17, 12, 7].forEach(function (r) { g.beginPath(); g.arc(x + 1, y - 5, r, 0, 7); g.strokeStyle = "#1f7f9f"; g.lineWidth = 1.7; g.stroke(); }); poly(g, [[x + 6, y - 20], [x + 11, y - 17], [x + 1, y + 22], [x - 19, y + 22]], grad(g, y - 20, y + 22, ["#ffffff", "#c9d0d4"]), "#58636a", 1); },
    prev: function (g, x, y) { globe(g, x, y, 0.72); },
    wx: function (g, x, y) { [[-13, -4, 10], [0, -10, 12], [13, -4, 10], [0, 0, 9]].forEach(function (c) { circ(g, x + c[0], y + c[1], c[2], "#a9aeb3"); }); g.fillStyle = "#a9aeb3"; g.fillRect(x - 14, y - 5, 28, 11); poly(g, [[x + 9, y + 4], [x + 1, y + 15], [x + 7, y + 14], [x + 2, y + 25], [x + 15, y + 11], [x + 9, y + 12], [x + 15, y + 4]], "#f8b32a"); [-15, -6].forEach(function (d) { line(g, x + d, y + 10, x + d - 4, y + 19, "#2f9fe0", 3.4); }); },
    notam: function (g, x, y) { poly(g, [[x, y - 20], [x + 21, y + 18], [x - 21, y + 18]], grad(g, y - 20, y + 18, ["#7cc7ee", "#1d6fa6"]), "#bfe4f7", 1.6); T(g, "!", x, y + 5, 28, "#f8b32a", "center", 0, 0, 1); },
    vrp: function (g, x, y) { g.setLineDash([9, 6]); circ(g, x, y, 19, null, "#e8890c", 4); g.setLineDash([]); poly(g, [[x, y - 11], [x + 12, y + 8], [x - 12, y + 8]], "#e8890c"); },
    airsp: function (g, x, y) { [[-13, 24], [-1, 17], [11, 10]].forEach(function (q) { g.strokeStyle = "#17d0d0"; g.lineWidth = 1.8; g.beginPath(); g.ellipse(x, y + q[0], q[1], 5, 0, 0, 7); g.stroke(); line(g, x - q[1], y + q[0], x - q[1] + 3, y + q[0] + 9, "#17d0d0", 1.8); line(g, x + q[1], y + q[0], x + q[1] - 3, y + q[0] + 9, "#17d0d0", 1.8); }); },
    radio: function (g, x, y) { g.fillStyle = "#c7cdd2"; rr(g, x - 13, y - 12, 26, 32, 4); g.fill(); line(g, x + 8, y - 12, x + 14, y - 25, "#c7cdd2", 3); g.fillStyle = "#0e2a36"; g.fillRect(x - 9, y - 8, 18, 9); circ(g, x, y + 11, 5, "#5f686f"); },
    apt: function (g, x, y) { sym(g, { k: "A", svc: 1, kind: 0, brg: 60 }, x, y, 22); }, vor: function (g, x, y) { sym(g, VTC, x, y, 21); }, int: function (g, x, y) { sym(g, INT, x, y, 21); }, ndb: function (g, x, y) { sym(g, NDB, x, y, 21); }, usr: function (g, x, y) { sym(g, USR, x, y, 21); },
    make: function (g, x, y) { g.save(); g.translate(x - 5, y + 2); g.rotate(-0.25); sym(g, USR, 0, 0, 18); g.restore(); circ(g, x + 12, y - 13, 6, "#ffe14a", "#e07b00", 2); },
    cat: function (g, x, y) { g.save(); g.translate(x, y); g.rotate(0.12); g.fillStyle = "#e9edf0"; g.fillRect(-15, -18, 30, 36); g.strokeStyle = "#5c666d"; g.strokeRect(-15, -18, 30, 36); [-11, -5, 1, 7].forEach(function (d, i) { line(g, -10, d, 10 - i * 2, d, i % 2 ? "#d0129a" : "#3b8fc0", 2); }); g.restore(); },
    susp: function (g, x, y) { sym(g, VTC, x + 17, y - 12, 7); sym(g, APT, x - 21, y + 5, 6.5); line(g, x - 14, y + 5, x + 8, y + 5, "#f0148c", 2.2); plane(g, x + 17, y + 3, 0, 0.72, 1); },
    ptk: function (g, x, y) { line(g, x - 26, y - 9, x + 26, y - 9, "#f0148c", 2.6); circ(g, x - 26, y - 9, 4.4, "#fb0cf5"); poly(g, [[x + 28, y - 14], [x + 34, y - 4], [x + 22, y - 4]], "#17d0d0"); g.setLineDash([5, 4]); line(g, x - 24, y + 9, x + 22, y + 9, "#c9d2d8", 2.2); g.setLineDash([]); plane(g, x + 8, y + 9, 90, 0.66, 1); },
    hold: function (g, x, y) { oval(g, x, y, 1, WH); },
    enter: function (g, x, y) { g.strokeStyle = grad(g, y - 14, y + 12, ["#f3f6f8", "#7d8f9c"]); g.lineWidth = 6; g.lineJoin = "miter"; g.beginPath(); g.moveTo(x + 32, y - 13); g.lineTo(x + 32, y + 7); g.lineTo(x - 22, y + 7); g.stroke(); poly(g, [[x - 38, y + 7], [x - 20, y - 2], [x - 20, y + 16]], "#a9b8c3"); },
    bksp: function (g, x, y) { line(g, x - 12, y, x + 24, y, "#e8eef2", 6); poly(g, [[x - 26, y], [x - 9, y - 9], [x - 9, y + 9]], "#e8eef2"); }
  };

  /* ---------------- the land ---------------- */
  // gps-data.js keeps lines as short text (Google's polyline code). Opened the first time the map's drawn: a path in flat miles (north is up: minus y) and its box.
  function open(s, p) {
    var i = 0, a = 0, b = 0, o = [], P = window.Path2D ? new Path2D() : null, x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; p = p || 1e4;
    function n() { var r = 0, k = 0, c; do { c = s.charCodeAt(i++) - 63; r |= (c & 31) << k; k += 5; } while (c >= 32); return r & 1 ? ~(r >> 1) : r >> 1; }
    while (i < s.length) { a += n(); b += n(); var x = px(b / p), y = py(a / p); o.push(x, y); if (P) { if (o.length > 2) P.lineTo(x, -y); else P.moveTo(x, -y); } if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    return { p: o, P: P, b: [x0, y0, x1, y1] };
  }
  var LANDS = null;
  function land() {
    if (LANDS) return LANDS;
    function each(l, f) { return (l || []).map(f); } function plain(l, p) { return each(l, function (s) { return open(s, p); }); }
    LANDS = {
      road: each(D.road, function (r) { var o = open(r[3]); o.c = r[0]; o.s = r[1]; o.r = r[2]; return o; }), rail: plain(D.rail), state: plain(D.state), far: plain(D.far), faroad: plain(D.faroad),
      lake: each(D.lake, function (r) { var o = open(r[4]), i; o.a = r[0]; o.n = r[1]; o.x = px(r[3] / 1e4); o.y = py(r[2] / 1e4); for (i = 5; i < r.length; i++) hole(o, open(r[i])); return o; }),
      river: each(D.river, function (r) { var o = open(r[2]); o.n = r[0]; o.l = r[1]; return o; }), town: each(D.town, function (t) { return { n: t[0], x: px(t[2] / 1e4), y: py(t[1] / 1e4), q: t[3] }; }),
      twy: each(D.twy, function (r) { var o = open(r[2], 1e5); o.n = r[0]; o.w = r[1] ? 32 : 55; return o; }), ramp: plain(D.ramp, 1e5), field: plain(D.field, 1e5), over: plain(D.over, 1e5)
    };
    return LANDS;
  }

  // The hills: each picture holds heights (red and green). Garmin's own colours for them, read off the scale on p. 121, with light from the north-west
  var TOPO = [[-900, 37, 84, 105], [-560, 58, 118, 126], [-330, 77, 144, 124], [-160, 75, 137, 103], [0, 72, 129, 81], [240, 69, 120, 58], [430, 67, 113, 37], [600, 72, 111, 20], [1000, 110, 129, 33], [1700, 155, 153, 51], [2200, 200, 177, 70], [3700, 190, 142, 60], [5000, 170, 120, 48], [6750, 150, 99, 36], [8000, 143, 81, 25], [10000, 140, 69, 15], [13000, 141, 70, 22], [19000, 144, 103, 74], [28000, 159, 159, 159]], TER = [], begun = false, EX = [14, 7, 3.4], LUT = null;
  function hue(h) { var i = 1; while (i < TOPO.length - 1 && h > TOPO[i][0]) i++; var a = TOPO[i - 1], b = TOPO[i], t = clamp((h - a[0]) / (b[0] - a[0]), 0, 1); return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t]; }
  function hills() {
    if (begun || !D.terr) return; begun = true; if (MORE.wake) MORE.wake();
    D.terr.forEach(function (t, i) { var im = new Image(), z = Math.pow(2, t[1]); im.onload = function () { setTimeout(function () { relief({ im: im, q: t[4], ex: EX[i], sea: !i, x0: t[2] / z * 360 - 180, x1: (t[2] + im.width / 256) / z * 360 - 180, row: t[3] / 1, z: z }, function (r) { TER[i] = r; READY++; }); }, 30 + i * 60); }; im.src = t[0]; });
  }
  // Heights into a picture. o: im the picture with the heights, q feet in a step, ex how strong the light is, x0 and x1 its sides in degrees and y0, y1 the bottom and the top, sea: 400 feet deep is water, only: just the heights, no picture.
  // row and z: its rows are on the web map's scale instead, and are spread evenly by latitude here. m: so many spots round the edge that belong to the next one. In slices, so that nothing stops for it
  function relief(o, done) {
    var w = o.im.width, h = o.im.height, c = document.createElement("canvas"), g = c.getContext("2d", { willReadFrequently: true }), H = new Int16Array(w * h), raw, lut = LUT, out, d, y = 0, half = false, i;
    function lat(q) { return Math.atan(Math.sinh(Math.PI * (1 - 2 * q / o.z))) / RAD; }
    if (o.z) { o.y1 = lat(o.row); o.y0 = lat(o.row + h / 256); } var M = o.m || 0, cy = (o.y1 - o.y0) / (h - 2 * M), cell = cy * 60 * FT, cx;
    if (!lut) { LUT = lut = []; for (i = 0; i < 1500; i++) lut.push(hue(i * 20 - 900)); }
    try { c.width = w; c.height = h; g.drawImage(o.im, 0, 0); raw = g.getImageData(0, 0, w, h).data; out = g.createImageData(w, h); d = out.data; } catch (e) { return; }      // (the map does without)
    function part() {
      var t0 = performance.now(), x, a, b; while (performance.now() - t0 < 9) {
        if (y >= h) { if (o.only) { done({ w: w, h: h, H: H, m: M, x0: (o.x0 - LON) * 60 * KX, x1: (o.x1 - LON) * 60 * KX, y0: py(o.y0), y1: py(o.y1) }); return; } if (half) { g.putImageData(out, 0, 0); done({ c: c, w: w, h: h, H: H, m: M, x0: (o.x0 - LON) * 60 * KX, x1: (o.x1 - LON) * 60 * KX, y0: py(o.y0), y1: py(o.y1) }); return; } half = true; y = 0; }
        if (!half) {
          if (o.z) { var la = (o.y1 - (y + 0.5) * cy) * RAD, r = clamp(((1 - Math.log(Math.tan(la) + 1 / Math.cos(la)) / Math.PI) / 2 * o.z - o.row) * 256 - 0.5, 0, h - 1.001), r0 = Math.floor(r), f = r - r0; a = r0 * w * 4; b = a + w * 4; for (x = 0; x < w; x++, a += 4, b += 4) H[y * w + x] = ((raw[a] * 256 + raw[a + 1]) * (1 - f) + (raw[b] * 256 + raw[b + 1]) * f) * o.q - 1000; }
          else for (x = 0, a = y * w * 4; x < w; x++, a += 4) H[y * w + x] = (raw[a] * 256 + raw[a + 1]) * o.q - 1000;
        } else {
          cx = o.z ? 1 : Math.cos((o.y1 - (y - M + 0.5) * cy) * RAD) * (o.x1 - o.x0) / (w - 2 * M) / cy; var ya = Math.max(0, y - 2) * w, yb = Math.min(h - 1, y + 2) * w;
          for (x = 0; x < w; x++) {
            i = y * w + x; var v = H[i], q = lut[clamp(Math.round((v + 900) / 20), 0, 1499)], xa = Math.max(0, x - 2), xb = Math.min(w - 1, x + 2), s = clamp(1 + ((H[y * w + xb] - H[y * w + xa]) / cx + (H[yb + x] - H[ya + x])) / 4 / cell * o.ex, 0.5, 1.4); i *= 4;
            if (o.sea && v < -350) { d[i] = 0; d[i + 1] = 0; d[i + 2] = 132; } else { d[i] = q[0] * s; d[i + 1] = q[1] * s; d[i + 2] = q[2] * s; } d[i + 3] = 255;
          }
        }
        y++;
      }
      setTimeout(part, 0);
    }
    part();
  }
  function lookup(t, x, y) { var a = (x - t.x0) / (t.x1 - t.x0), b = (t.y1 - y) / (t.y1 - t.y0); return a >= 0 && a < 1 && b >= 0 && b < 1 ? t.H[(Math.floor(b * (t.h - 2 * t.m)) + t.m) * t.w + Math.floor(a * (t.w - 2 * t.m)) + t.m] : null; }
  function height(x, y) {                                                        // the ground's height there, in feet
    var i, v; for (i = 2; i >= 1; i--) if (TER[i] && (v = lookup(TER[i], x, y)) !== null) return v; if (MORE.height && (v = MORE.height(x, y)) !== null) return v; return TER[0] ? lookup(TER[0], x, y) : null;
  }

  /* ---------------- the map ---------------- */
  // V: where on the glass (x, y, w, h), which spot (X, Y in flat miles) stands at cx, cy, how far the ring is (R) and which way is up (rot, true)
  // k: dots to a mile in the middle. e: how wide a flat mile is there, next to McKinney's
  // mer: the wide views are on the web map's projection (Mercator), as on a phone: north and south are no more squeezed than east and west, and moving
  // the map doesn't bend it. sx, sy: dots to a flat mile across and up. YM: the middle on that projection. lim: how far north and south it goes, so that there's always map up to the edge
  var MERC = KX * 10800 / Math.PI, MY0 = 0, TOP = 84, LOW = -80, WIDE = 120; MY0 = my(0);
  function my(y) { return MERC * Math.asinh(Math.tan(clamp(LAT + y / 60, -86, 86) * RAD)) - MY0; }
  function yof(m) { return (Math.atan(Math.sinh((m + MY0) / MERC)) / RAD - LAT) * 60; }
  function view(o) {
    var k = 116 / o.R, l, w, s, a, hx, hy; o.X -= FULL * Math.round(o.X / FULL); o.c = Math.cos(o.rot * RAD); o.s = Math.sin(o.rot * RAD); hx = (Math.abs(o.c) * o.w + Math.abs(o.s) * o.h) / 2 + 16; hy = (Math.abs(o.s) * o.w + Math.abs(o.c) * o.h) / 2 + 16; o.mer = o.R > WIDE;
    if (o.mer) {                                                                 // (up to 200 miles the ring's right in the middle of the map. The further out, the more it's McKinney's, or the map would grow and shrink while you move it)
      w = clamp(Math.log(o.R / 200) / Math.log(7.5), 0, 1); s = Math.max(k * Math.pow(slim(clamp(LAT + o.Y / 60, -75, 75)), 1 - w), least(o.w, o.h, o.rot));
      a = [o.x, o.x + o.w].map(function (u) { return [o.y, o.y + o.h].map(function (v) { return (o.cy - v) * o.c - (u - o.cx) * o.s; }); }); a = a[0].concat(a[1]);      // (how far north and south of cx, cy the corners are)
      l = [my((LOW - LAT) * 60) - Math.min.apply(0, a) / s, my((TOP - LAT) * 60) - Math.max.apply(0, a) / s]; o.lim = l.map(yof); o.YM = clamp(my(o.Y), l[0], Math.max(l[0], l[1])); o.Y = yof(o.YM); o.sx = o.sy = s; o.e = slim(LAT + o.Y / 60); o.k = s / o.e;
    } else { o.lim = [(LOW - LAT) * 60, (TOP - LAT) * 60]; o.Y = clamp(o.Y, o.lim[0], o.lim[1]); o.e = slim(clamp(LAT + o.Y / 60, -80, 80)); o.k = k; o.sx = k * o.e; o.sy = k; }
    a = back2(o, o.x + o.w / 2, o.y + o.h / 2); o.b = o.mer ? [a[0] - hx / o.sx, yof(my(a[1]) - hy / o.sy), a[0] + hx / o.sx, yof(my(a[1]) + hy / o.sy)] : [a[0] - hx / o.sx, a[1] - hy / o.sy, a[0] + hx / o.sx, a[1] + hy / o.sy]; return o;
  }
  function pt(V, x, y) { var e = x - V.X, n; if (e > HALF) e -= FULL; else if (e < -HALF) e += FULL; e *= V.sx; n = V.mer ? (my(y) - V.YM) * V.sy : (y - V.Y) * V.sy; return [V.cx + e * V.c - n * V.s, V.cy - n * V.c - e * V.s]; }
  function back2(V, u, v) { var a = u - V.cx, b = V.cy - v, n = (b * V.c - a * V.s) / V.sy; return [V.X + (a * V.c + b * V.s) / V.sx, V.mer ? yof(V.YM + n) : V.Y + n]; }
  // How far out a list of ranges may go here: a step further would show nothing new, only the whole world with room to spare. f: the ring for each of them
  function least(w, h, rot) { var c = Math.abs(Math.cos(rot * RAD)), s = Math.abs(Math.sin(rot * RAD)); return Math.max((w * s + h * c) / (my((TOP - LAT) * 60) - my((LOW - LAT) * 60)), (w * c + h * s) / FULL); }      // (dots to a mile with the whole world in a frame of w by h)
  function widest(l, f, w, h, rot) { var i = l.length - 1, s = least(w, h, rot || 0); while (i > 0 && 116 / (l[i - 1] * f) < s * 1.12) i--; return i; }
  // Moving a map: where its middle comes when the finger goes du, dv. Let go of it with a flick and it runs on a little (GLIDE)
  function shove(V, du, dv) { var a = back2(V, V.cx - du, V.cy - dv); return [a[0], clamp(a[1], V.lim[0], V.lim[1])]; }
  // The finger pulls at V itself (its pan p holds the middle as x, y or X, Y): more than one pull can come before the next picture. (cx, cy): where the middle lies once the map is pulled
  function haul(V, cx, cy, du, dv) { var a; if (V.cx !== cx || V.cy !== cy) { a = back2(V, cx, cy); V.cx = cx; V.cy = cy; V.X = a[0]; V.Y = a[1]; view(V); } a = shove(V, du, dv); V.X = a[0]; V.Y = a[1]; view(V); return V; }
  var GLIDE = {
    haul: function (p, du, dv) { var t = performance.now(), dt = t - (p.ht || 0); p.fl = null; if (!p.hd || dt > 120) { p.hd = [0, 0]; p.hv = [0, 0]; p.ht = t; return; } p.hd[0] += du; p.hd[1] += dv; if (dt < 6) return; p.hv = [p.hv[0] * 0.35 + p.hd[0] / dt * 0.65, p.hv[1] * 0.35 + p.hd[1] / dt * 0.65]; p.hd = [0, 0]; p.ht = t; },
    free: function (p) { var v = p.hv, z = v ? Math.hypot(v[0], v[1]) : 0; p.fl = v && performance.now() - p.ht < 80 && z > 0.12 ? v.map(function (q) { return q * Math.min(1, 3 / z); }) : null; p.rt = performance.now(); p.hv = p.hd = null; },
    stop: function (p) { p.fl = p.hv = p.hd = null; },
    step: function (p) { var t, dt, v = p.fl; if (!v) return null; t = performance.now(); dt = clamp(t - p.rt, 0, 50); p.rt = t; v = [v[0] * dt, v[1] * dt]; dt = Math.exp(-dt / 325); p.fl = [p.fl[0] * dt, p.fl[1] * dt]; if (Math.hypot(p.fl[0], p.fl[1]) < 0.02) p.fl = null; return v; }
  };
  // Paint in flat miles: line widths and dashes are in dots / V.w1
  function lay(g, V, o) { V.w1 = Math.sqrt(V.sx * V.sy); g.translate(V.cx, V.cy); g.rotate(-V.rot * RAD); g.scale(V.sx, V.sy); g.translate((o || 0) - V.X, V.mer ? V.YM : V.Y); g.lineJoin = g.lineCap = "round"; }
  // A line of the land, on the projection of this view
  function path(V, o) { if (!V.mer) return o.P; if (o.M) return o.M; var P = o.M = new Path2D(); [o.p].concat(o.h || []).forEach(function (p) { for (var i = 0; i < p.length; i += 2) if (i) P.lineTo(p[i], -my(p[i + 1])); else P.moveTo(p[i], -my(p[i + 1])); }); return P; }
  function hole(o, q) { o.P.addPath(q.P); (o.h = o.h || []).push(q.p); return o; }
  function seen(V, b) { return b[0] < V.b[2] && b[2] > V.b[0] && b[1] < V.b[3] && b[3] > V.b[1]; }
  function inside(V, p, m) { m = m || 0; return p[0] > V.x - m && p[0] < V.x + V.w + m && p[1] > V.y - m && p[1] < V.y + V.h + m; }
  var DET = [0.2, 0.4, 0.7, 1];                                                    // Low, Medium, High, Full
  function size(w) { return w.k !== "A" ? w.k : w.kind ? "P" : w.twr && w.len >= 6000 ? "L" : w.twr || w.svc && w.len >= 4000 ? "M" : "S"; }      // airports: large, medium, small, private
  // How far out each kind is on the map by itself: the GPS by its ring, the G3X by its scale bar, as a VFR and as an IFR map
  var AUTO = { L: [81, 50, 50], M: [31, 12, 20], S: [20.1, 8, 8], P: [5.1, 3, 2], H: [5.1, 1.2, 0.8], W: [10.1, 5, 3], V: [51, 30, 80], N: [20.1, 12, 30], I: [5.1, 2, 3], J: [5.1, 2, 8], K: [5.1, 2, 3], Q: [10.1, 5, 0], U: [51, 30, 30] };
  function reach(t, V, m) {                                                      // is this kind on the map at this zoom?
    var z = m.rg && m.rg[{ H: "P", W: "P", J: "I", K: "I", Q: "I" }[t] || t]; if (z !== undefined && z !== "A") return V.R / 2 <= z * 1.001;      // (the G3X: a range of its own, 0 is off)
    return (m.rg ? V.R / 2 : V.R / DET[m.det]) / (m.dl || 1) <= AUTO[t][m.rg ? m.ifr ? 2 : 1 : 0] * 1.001;
  }
  function kinds(V, m) { var o = {}, t; for (t in AUTO) if (reach(t, V, m)) o[t] = 1; return o; }
  // The fixes on the airways come and go with the airways: 1 the low ones, 2 the high ones, 3 both
  function ways(V, m) { return m.awy && V.R <= (m.rg ? m.ifr ? 61 : 41 : 51) ? { L: 1, H: 2, A: 3 }[m.awy] : 0; }
  function shown(w, V, m) { return reach(type(w), V, m) || w.k === "I" && !!(w.aw & ways(V, m)); }
  // Letters that don't lie on each other: the first to ask gets the spot
  function spots() { var l = []; return function (x, y, w, h, force) { var a = [x - w / 2, y - h / 2, x + w / 2, y + h / 2]; if (!force && l.some(function (b) { return a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]; })) return false; l.push(a); return true; }; }

  // Do something once for each time the world goes round in this view. f gets what tells if a box can be seen
  function round(g, V, f) { [-FULL, 0, FULL].forEach(function (d) { if (V.b[0] - d > HALF || V.b[2] - d < -HALF) return; g.save(); lay(g, V, d); f(function (o) { var b = o.b; return b[0] + d < V.b[2] && b[2] + d > V.b[0] && b[1] < V.b[3] && b[3] > V.b[1]; }); g.restore(); }); }
  // A picture of the hills, from gps-data.js
  function picture(g, V, t) { if (!V.mer) return g.drawImage(t.c, t.x0, -t.y1, t.x1 - t.x0, t.y1 - t.y0); var n = Math.ceil((t.y1 - t.y0) / 40), i, h = t.h / n, a, b; for (i = 0; i < n; i++) { a = my(t.y1 - (t.y1 - t.y0) * i / n); b = my(t.y1 - (t.y1 - t.y0) * (i + 1) / n); g.drawImage(t.c, 0, i * h, t.w, h, t.x0, -a, t.x1 - t.x0, a - b + 0.6 / V.sy); } }
  function draw1(g, V, m, taken) {                                                // the land, from the hills up
    // U: the rest of the country and the world, as far as they're there (gps-world.js). world: in outline, with the water (sea). sq: the squares of the USA with everything, close by. miss: some of them aren't there yet
    var L = land(), i, U = MORE.world ? MORE.world(V) : null, W = U && U.world, Q = U ? U.sq : [], near = V.R <= 101, q = m.ifr, k = V.k, whole = !near || U && (U.miss || !Q.length);
    // the IFR map is a white page, like a low chart: water in pale blue, roads and borders in gray
    var C = q ? { land: WH, water: "#b9c3e4", river: "#b9c3e4", state: "#a3a9ae", bord: "#7d8388", r0: "#c6cacd", r1: "#d6d9db" } : { land: m.topo ? "#4a7a2a" : BK, water: "#000084", river: m.topo ? "#0d1a9c" : "#0a14a8", state: "#d9dcd8", bord: "#f2f3f0", r0: m.topo ? "#77726c" : "#8b8c90", r1: m.topo ? "#4b4a42" : "#66686c" };
    function stroke(o, col, w, dash) { g.strokeStyle = col; g.lineWidth = w / V.w1; g.setLineDash(dash ? dash.map(function (z) { return z / V.w1; }) : []); g.stroke(path(V, o)); g.setLineDash([]); }
    function fill(o, col) { g.fillStyle = col; g.fill(path(V, o), "evenodd"); }
    function all(n, f) { [L].concat(Q).forEach(function (s) { (s[n] || []).forEach(function (o) { if (seen(V, o.b)) f(o); }); }); }
    g.imageSmoothingEnabled = true; g.fillStyle = C.land; g.fillRect(V.x, V.y, V.w, V.h);
    var full = m.topo && MORE.hills ? MORE.hills(g, V) : false;                  // (full: the pictures of the whole country are there for all of this view)
    if (m.topo) {
      g.save(); lay(g, V); if (!full) for (i = 0; i < 2; i++) { var t = TER[i]; if (!t || !i && W || !seen(V, [t.x0, t.y0, t.x1, t.y1])) continue; picture(g, V, t); }
      if (TER[2] && V.R <= (full ? 12 : 60) && seen(V, [TER[2].x0, TER[2].y0, TER[2].x1, TER[2].y1])) picture(g, V, TER[2]); g.restore();
    }
    if (W) {                                                                     // the water of the world, but not where a square has its own
      g.save(); if (near && Q.length) { var c = new Path2D(), z9 = 1.2, T0 = g.getTransform(); c.rect(V.b[0] - 99, -V.b[3] - 99, V.b[2] - V.b[0] + 198, V.b[3] - V.b[1] + 198); Q.forEach(function (o) { c.rect(o.b[0] + z9, -o.b[3] + z9, o.b[2] - o.b[0] - 2 * z9, o.b[3] - o.b[1] - 2 * z9); }); lay(g, V); g.clip(c, "evenodd"); g.setTransform(T0); }
      round(g, V, function (see) { W.sea.forEach(function (o) { if (see(o)) fill(o, C.water); }); if (V.R < 700) W.lake.forEach(function (o) { if (o.a * k * k > 9 && see(o)) fill(o, C.water); }); if (V.R < 1300) W.river.forEach(function (o) { if ((o.l < 2 || V.R < 420) && see(o)) stroke(o, C.river, V.R > 420 ? 0.9 : 1.3); }); }); g.restore();
    }
    g.save(); lay(g, V);
    Q.forEach(function (o) { o.sea.forEach(function (z) { if (seen(V, z.b)) fill(z, C.water); }); });
    if (V.R < 1.6) L.field.forEach(function (o) { if (seen(V, o.b)) fill(o, q ? "#e4ebe0" : m.topo ? "#40734a" : "#0a0c0a"); });
    if (near || !W) all("lake", function (o) { if (o.a * k * k > 5) fill(o, C.water); }); if (!W && (V.b[0] < -115 || V.b[2] > 110 || V.R > 60)) L.far.forEach(function (o) { if (seen(V, o.b)) fill(o, C.water); });
    if (near) all("river", function (o) { if (V.R <= 8 || o.l > (V.R <= 31 ? 40 : 110)) stroke(o, C.river, V.R <= 3 ? 2.2 : V.R <= 31 ? 1.5 : 1.2); });
    if (V.R <= 12 && !q) all("rail", function (o) { var c = m.topo ? "#2c2a22" : "#55565a"; stroke(o, c, 1); if (V.R <= 5) stroke(o, c, 3.4, [1, 9]); });
    if (V.R > 40 && V.R < 420 && !(near && W && !whole)) (W || L).faroad.forEach(function (o) { if (seen(V, o.b)) stroke(o, q ? C.r1 : m.topo ? "#5b554f" : "#55565a", 1); });
    if (near) all("road", function (o) {
      if (V.R > (o.c === 0 ? 101 : o.c === 1 ? 20.1 : 5.1)) return; var w = o.c === 0 ? V.R > 20 ? 1.5 : 2.8 : o.c === 1 ? 1.7 : 1.1;
      if (o.c === 0 && V.R <= 20 && !q) stroke(o, "#26241f", w + 1.4); stroke(o, o.c ? C.r1 : V.R > 20 && m.topo && !q ? "#5a524b" : C.r0, w);
    });
    // states and countries: a square's own lines, or the simple ones where it isn't there (yet)
    function edge(l, c, w) { (l || []).forEach(function (o) { if (seen(V, o.b)) stroke(o, c, w); }); }
    if (!W) edge(L.state, C.state, 1.1); else { if (whole) edge(W.state, C.state, V.R > 700 ? 0.7 : 1.1); if (V.R < 1700) edge(W.prov, C.state, 0.7); if (near) Q.forEach(function (o) { edge(o.state, C.state, 1.1); edge(o.bord, C.bord, 1.7); }); }
    if (V.R < 2.1) surface(g, V, m, L, stroke);
    g.restore();
    if (W && whole) round(g, V, function (see) { W.bord.forEach(function (o) { if (see(o)) stroke(o, C.bord, V.R > 700 ? 1 : 1.5); }); });
    if (V.R < 1.6) signs(g, V, L, taken);
    skies(g, V, m, taken, V.alt === undefined ? null : V.alt, V.sel); if (!q) { shields(g, V, L.road.concat.apply(L.road, Q.map(function (o) { return o.road; })), taken); names(g, V, m, L, taken, U); } else if (U && (V.R >= 300 || !(V.b[0] < 200 && V.b[2] > -200 && V.b[1] < 200 && V.b[3] > -200))) names(g, V, m, L, taken, U);      // (on the IFR map only where there's nothing else to find your way by)
  }
  // Runways, taxiways and ramps (SafeTaxi, p. 138)
  function surface(g, V, m, L, stroke) {
    var f = 1 / FT, big = V.R < 1.2, e = V.e;
    if (big) { L.ramp.concat(L.over).forEach(function (o) { if (seen(V, o.b)) { g.fillStyle = "#6d6e70"; g.fill(o.P); } }); L.twy.forEach(function (o) { if (seen(V, o.b)) { g.strokeStyle = "#808184"; g.lineWidth = o.w * f; g.stroke(o.P); } }); L.twy.forEach(function (o) { if (V.R < 0.3 && seen(V, o.b)) { g.strokeStyle = "#c9a227"; g.lineWidth = 1.4 * f; g.stroke(o.P); } }); }
    g.save(); g.scale(1 / e, 1); each([V.b[0] - 3, V.b[1] - 3, V.b[2] + 3, V.b[3] + 3], FIELDS, function (w) {
      w.rw.forEach(function (r) {
        if (!r.xy) return; var x0 = r.xy[0] * e, y0 = -r.xy[1], dx = r.xy[2] * e - x0, dy = -r.xy[3] - y0, l = Math.hypot(dx, dy), wd = Math.max((r[3] || 60) * f, 3.4 / V.k); if (!l) return; g.save(); g.translate(x0, y0); g.rotate(Math.atan2(dy, dx)); g.fillStyle = r[4] === "H" ? "#4c4e50" : "#7a7c52"; g.fillRect(0, -wd / 2, l, wd);
        if (r[4] === "H") {
          g.strokeStyle = "#f3f4f4"; g.lineWidth = Math.max(1.1 / V.k, 3 * f); g.strokeRect(0, -wd / 2, l, wd);
          if (big) { g.setLineDash([120 * f, 80 * f]); g.lineWidth = Math.max(0.9 / V.k, 3 * f); g.beginPath(); g.moveTo(420 * f, 0); g.lineTo(l - 420 * f, 0); g.stroke(); g.setLineDash([]);
            g.fillStyle = "#f3f4f4"; [0, 1].forEach(function (e) { for (var q = -5; q <= 5; q++) if (q) g.fillRect(e ? l - 170 * f : 20 * f, q * wd / 12.5 - wd / 50, 150 * f, wd / 25);
              g.save(); g.translate(e ? l - 260 * f : 260 * f, 0); g.rotate(e ? -Math.PI / 2 : Math.PI / 2); g.scale(f, f); T(g, r[e], 0, 0, 82, "#f3f4f4", "center", wd / f * 0.8); g.restore(); }); }
        }
        g.restore();
      });
    }); g.restore();
  }
  var FIELDS = { L: 1, M: 1, S: 1, P: 1, H: 1, W: 1 };
  var BRAVO = [-3972, -3464, -1349, -56, 1260, 3463, 3995].map(function (n, i) { var c = Math.cos(AXIS * RAD), s = Math.sin(AXIS * RAD); return ["B" + (7 - i), [285, 430, 170].reduce(function (l, e) { return l.concat((n * s - e * c) / FT, (n * c + e * s) / FT); }, [])]; });      // (McKinney's connectors, Bravo 7 at the south end)
  function signs(g, V, L, taken) {
    each([V.b[0] - 3, V.b[1] - 3, V.b[2] + 3, V.b[3] + 3], FIELDS, function (w) { w.rw.forEach(function (r) { if (!r.xy) return; [0, 1].forEach(function (e) {      // the runways' numbers, just past their ends
      var dx = (r.xy[2] - r.xy[0]) * V.e * (e ? 1 : -1), dy = (r.xy[3] - r.xy[1]) * (e ? 1 : -1), l = Math.hypot(dx, dy) || 1, p = pt(V, r.xy[e * 2] + dx / l * 16 / V.k / V.e, r.xy[e * 2 + 1] + dy / l * 16 / V.k), z = wide(g, r[e], 15) + 12;
      if (!inside(V, p) || !taken(p[0], p[1], z, 20)) return; rr(g, p[0] - z / 2, p[1] - 9.5, z, 19, 9.5); g.fillStyle = WH; g.fill(); g.strokeStyle = "#1c3f94"; g.lineWidth = 1.6; g.stroke(); T(g, r[e], p[0], p[1], 15, "#1c3f94", "center", 0, 0, 1); }); }); });
    if (V.R > 1.1) return;
    BRAVO.forEach(function (q) { var p; if (![0, 1, 2].some(function (i) { p = pt(V, q[1][i * 2], q[1][i * 2 + 1]); return inside(V, p) && taken(p[0], p[1], 33, 24); })) return; rr(g, p[0] - 14, p[1] - 9.5, 28, 19, 4); g.fillStyle = "#1b2f74"; g.fill(); g.strokeStyle = "#0c1a48"; g.lineWidth = 1; g.stroke(); T(g, q[0], p[0], p[1], 14, WH, "center", 0, 0, 1); });
    L.twy.forEach(function (o) { if (!o.n || !seen(V, o.b) || /^B\d$/.test(o.n) && Math.hypot(o.b[0], o.b[1]) < 1.6) return; along(V, o.p, 230, 40, function (p) { var z = Math.max(19, wide(g, o.n, 14) + 9); if (!taken(p[0], p[1], z + 5, 24)) return false; rr(g, p[0] - z / 2, p[1] - 9.5, z, 19, 4); g.fillStyle = "#1b2f74"; g.fill(); g.strokeStyle = "#0c1a48"; g.lineWidth = 1; g.stroke(); T(g, o.n, p[0], p[1], 14, WH, "center", 0, 0, 1); return true; }); });
  }
  // Walk along a line on the glass and try a spot every so often
  function along(V, p, gap, from, put) {
    var run = from, a = null, i; for (i = 0; i < p.length; i += 2) {
      var b = pt(V, p[i], p[i + 1]); if (a) { var l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = 0; if (l > 4e3 && !inside(V, a, 900) && !inside(V, b, 900)) { a = b; continue; } while (run <= l && n++ < 400) { var q = [a[0] + (b[0] - a[0]) * run / l, a[1] + (b[1] - a[1]) * run / l]; run += inside(V, q, -8) && put(q) ? gap : gap / 7; } run -= l; } a = b;
    }
  }
  function shields(g, V, l, taken) {
    var near = {}; l.forEach(function (o) {
      if (!o.r || !o.s || V.R > (o.c === 0 ? 15.1 : o.c === 1 ? 5.1 : 1.6) || V.R < 0.2 || !seen(V, o.b)) return;
      along(V, o.p, 260, 60, function (p) {
        var id = o.s + o.r, l = near[id] = near[id] || []; if (l.some(function (q) { return Math.hypot(q[0] - p[0], q[1] - p[1]) < 200; })) return false; var z = Math.max(17, wide(g, o.r, 11) + 8); if (!taken(p[0], p[1], z + 4, 20)) return false; l.push(p); g.save(); g.translate(p[0], p[1]); g.globalAlpha = 0.9;
        g.beginPath(); if (o.s === "S") g.ellipse(0, 0, z / 2, 7.6, 0, 0, 7); else { g.moveTo(-z / 2, -6); g.quadraticCurveTo(-z / 4, -9.5, 0, -8); g.quadraticCurveTo(z / 4, -9.5, z / 2, -6); g.bezierCurveTo(z / 2 + 1.5, 2, z / 3, 7, 0, 9.5); g.bezierCurveTo(-z / 3, 7, -z / 2 - 1.5, 2, -z / 2, -6); g.closePath(); }
        g.fillStyle = o.s === "I" ? "#24408c" : "#dcdfe0"; g.fill(); g.strokeStyle = o.s === "I" ? "#dfe3ea" : "#33373a"; g.lineWidth = 1; g.stroke(); T(g, o.r, 0, 0.2, 11, o.s === "I" ? WH : "#1b1e20", "center", z - 3, 0, 1); g.restore(); return true;
      });
    });
  }
  function names(g, V, m, L, taken, U) {
    var r = V.R / DET[m.det], min = r <= 3 ? 0 : r <= 5 ? 900 : r <= 8 ? 5000 : r <= 10 ? 9000 : r <= 15 ? 25000 : r <= 20 ? 45000 : r <= 50 ? 99000 : r <= 101 ? 240000 : r <= 200 ? 5e5 : r <= 300 ? 9e5 : r <= 500 ? 1.6e6 : r <= 1000 ? 3e6 : r <= 1600 ? 9e6 : 1e9, q = m.ifr, near = V.R <= 101, W = U && U.world, dim = q ? "#6d747a" : "#d8dcc8";
    if (V.R < 1.2) return; if (W && V.R >= 300) lands(g, V, taken, W, dim);
    if (V.R <= 31) [L].concat(U ? U.sq : []).forEach(function (s) { s.lake.forEach(function (o) { if (!o.n || o.a * V.k * V.k < 900 || !seen(V, o.b)) return; var p = pt(V, o.x, o.y); if (inside(V, p) && taken(p[0], p[1], wide(g, o.n.toUpperCase(), 13), 15)) T(g, o.n.toUpperCase(), p[0], p[1], 13, "#1e86e8", "center", 0, 2.4); }); });
    if (W && V.R >= 300 && V.R < 1100) states();
    (W ? [L.home || (L.home = L.town.filter(function (o) { return Math.abs(o.x) < 120 && Math.abs(o.y) < 113; }))].concat(near && U.sq.length ? U.sq.map(function (s) { return s.town; }) : [W.town]) : [L.town]).forEach(function (l) { for (var i = 0; i < l.length; i++) {
      var o = l[i]; if (o.q < min) break; if (!hit(o)) continue; var p = pt(V, o.x, o.y), z; if (!inside(V, p)) continue; z = wide(g, o.n, 13); if (!taken(p[0], p[1] - (W ? 9 : 13), z, W ? 23 : 14)) continue;
      circ(g, p[0], p[1], o.q > 1e5 ? 4 : 3, q ? "#9aa1a6" : "#56707f", q ? "#6d747a" : "#141a1e", 1.4); T(g, o.n, p[0], p[1] - 13, 13, q ? "#5b6268" : "#c3c7ca", "center", 0, q ? -2.6 : 2.6);
    } });
    if (W && V.R > 150 && V.R < 300) states();
    function hit(o) { return !(o.x < V.b[0] && o.x + FULL > V.b[2] || o.x > V.b[2] && o.x - FULL < V.b[0] || o.y < V.b[1] || o.y > V.b[3]); }
    function states() { W.sname.forEach(function (o) { if (!hit(o) || o.a * V.k * V.k < 700) return; var p = pt(V, o.x, o.y), z = wide(g, o.n, 12.5); if (!inside(V, p, -8) || z > Math.sqrt(o.a) * V.k * 1.5) return; var d = [0, 26, -26, 44, -44].filter(function (d) { return (!d || Math.sqrt(o.a) * V.k > 90) && taken(p[0], p[1] + d, z + 4, 15); })[0]; if (d !== undefined) T(g, o.n, p[0], p[1] + d, 12.5, q ? "#8d949a" : "#eef0e2", "center", 0, q ? -2.4 : 2.4); }); }
  }
  // The names of the countries and the oceans, on the widest views
  function lands(g, V, taken, W, c) {
    var max = V.R > 2000 ? 2 : V.R > 1100 ? 3 : V.R > 600 ? 4 : 6; function one(o, col, z) { var p = pt(V, o.x, o.y), w = wide(g, o.n, z); if (p[0] - w / 2 > V.x + 3 && p[0] + w / 2 < V.x + V.w - 3 && inside(V, p, -10) && taken(p[0], p[1], w + 6, 17)) T(g, o.n, p[0], p[1], z, col, "center", 0, c[1] === "6" ? -2.4 : 2.4); }
    if (V.R > 700) SEAS.forEach(function (o) { one(o, c[1] === "6" ? "#6f80b8" : "#7f9fe0", 13.5); }); W.name.forEach(function (o) { if (o.r <= max && !(o.n === "U.S.A." && V.R < 1100)) one(o, c, 13.5); });
  }
  var SEAS = [["PACIFIC OCEAN", 22, -150], ["PACIFIC OCEAN", -28, -125], ["ATLANTIC OCEAN", 31, -47], ["ATLANTIC OCEAN", -24, -14], ["INDIAN OCEAN", -22, 79], ["ARCTIC OCEAN", 79, -165], ["SOUTHERN OCEAN", -62, 100]].map(function (q) { return { n: q[0], x: px(q[2]), y: py(q[1]) }; });
  /* ---------------- airspace (p. 135 to 137) ---------------- */
  // k "S": c its class (B, C, D, M a MOA, R restricted, P prohibited), lo and hi its floor and ceiling in feet, ctr the airport it belongs to, who runs it
  var AIR = null;
  function airs() {
    return AIR || (AIR = (D.asp || []).map(function (a) { var o = open(a[5]); return { k: "S", c: a[0], id: a[1], lo: a[2], hi: a[3], ctr: a[4], who: a[6] || "", p: o.p, P: o.P, b: o.b }; }));
  }
  // More of them: those that aren't there yet
  function moreair(l) { var has = {}, id = function (o) { return [o.c, o.id, o.lo, o.hi, o.b.map(Math.round)].join(); }; airs().forEach(function (o) { has[id(o)] = 1; }); l.forEach(function (o) { if (!has[id(o)]) AIR.push(o); }); }
  function within(o, x, y) { var p = o.p, i, j, r = false; if (x < o.b[0] || x > o.b[2] || y < o.b[1] || y > o.b[3]) return false; for (i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > y) !== (p[j + 1] > y) && x < (p[j] - p[i]) * (y - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) r = !r; return r; }
  function rim(o, x, y, e) {                                                       // how far its edge is, in miles (e: V.e, on a map somewhere else)
    var p = o.p, m = 1e9, i; e = e || 1; for (i = 2; i < p.length; i += 2) { var dx = (p[i] - p[i - 2]) * e, dy = p[i + 1] - p[i - 1], t = clamp(((x - p[i - 2]) * e * dx + (y - p[i - 1]) * dy) / (dx * dx + dy * dy || 1), 0, 1), q = Math.hypot((p[i - 2] - x) * e + t * dx, p[i - 1] + t * dy - y); if (q < m) m = q; } return m;
  }
  function pertinent(o, alt) { var m = 1000 + 1000 * clamp(alt / 10000, 0, 1); return alt >= o.lo - m && alt <= o.hi + m; }      // (Smart Airspace)
  function airshown(o, V, m) { var z = m.rg && m.rg["s" + ({ W: "R" }[o.c] || (/[BCDRM]/.test(o.c) ? o.c : "O"))]; if (z !== undefined && z !== "A") return V.R / 2 <= z * 1.001; return m.det > (o.c === "P" ? -1 : /[RW]/.test(o.c) ? 0 : 1) && (!m.asp || o.lo < m.asp) && V.R <= (/[MRWA]/.test(o.c) ? 76 : 51); }
  function skies(g, V, m, taken, alt, sel) {
    var k = V.k, L = airs().filter(function (o) { return airshown(o, V, m) && seen(V, o.b); }), sm = m.smart && alt !== null;
    var q9 = m.ifr, COL = q9 ? { B: "#7f9fd6", C: "#7f9fd6", D: "#7f9fd6", M: "#a98a6a", A: "#a98a6a", R: "#7f9fd6", P: "#7f9fd6", W: "#7f9fd6" } : { B: "#2f7cf0", C: "#a000a0", D: "#3f86f5", M: "#8c2a92", A: "#8c2a92", R: "#3a7fd0", P: "#3a7fd0", W: "#3a7fd0" }, W = q9 ? { B: 2.2, C: 1.5, D: 1.5, M: 1.1, A: 1.1, R: 1.1, P: 1.1, W: 1.1 } : { B: 2.6, C: 2.6, D: 2.2, M: 1.4, A: 1.4, R: 1.4, P: 1.4, W: 1.4 };
    L.sort(function (a, b) { return (a === sel) - (b === sel) || "WAMRPDCB".indexOf(a.c) - "WAMRPDCB".indexOf(b.c); });
    g.save(); lay(g, V); g.lineCap = "butt"; k = V.w1;
    L.forEach(function (o) {
      var on = o === sel, c = on ? q9 ? "#1c4fc0" : /[CMA]/.test(o.c) ? "#dcb6dc" : "#b8d4ff" : COL[o.c]; g.globalAlpha = sm && !on && !pertinent(o, alt) ? 0.42 : 1; g.strokeStyle = c;
      if (/[MRPWA]/.test(o.c)) { g.save(); g.clip(o.P); g.lineWidth = 11 / k; g.setLineDash([1.3 / k, 2.6 / k]); g.stroke(o.P); g.restore(); g.setLineDash([]); }      // (a comb along the inside)
      else if (o.c === "D") g.setLineDash([6 / k, 5 / k]);
      g.lineWidth = (W[o.c] + (on ? 1.6 : 0)) / k; g.stroke(o.P); g.setLineDash([]);
    });
    g.restore(); k = V.k;
    if (V.R > 26 || V.R < 1.1) return;
    L.reverse().forEach(function (o) {                                              // the labels, where there's the most room for them
      if (!/[BCD]/.test(o.c)) return; var l = [], a = back2(V, V.x + V.w / 2, V.y + V.h / 2), i, j, n = 11;
      for (i = 0; i < n; i++) for (j = 0; j < n; j++) { var q = back2(V, V.x + 24 + (V.w - 48) * i / (n - 1), V.y + 26 + (V.h - 74) * j / (n - 1)); if (within(o, q[0], q[1])) { var d = rim(o, q[0], q[1], V.e) * k; if (d > 15) l.push([Math.min(d, 60) - Math.hypot((q[0] - a[0]) * V.e, q[1] - a[1]) * k * 0.05, q]); } }
      l.sort(function (x, y) { return y[0] - x[0]; });
      for (i = 0; i < l.length && i < 40; i++) { var p = pt(V, l[i][1][0], l[i][1][1]); if (taken(p[0], p[1], 36, 42)) { ceiling(g, o, p[0], p[1], sm && !pertinent(o, alt), q9); break; } }
    });
  }
  function feet(v) { return v ? String(Math.round(v / 100)) : "SFC"; }
  function ceiling(g, o, x, y, gray, ifr) {
    var glow = ifr ? "#ffffff" : gray ? "#101214" : o.c === "C" ? "#a000a0" : "#1757c4", c = ifr ? "#4a6fb5" : gray ? "#9a9da1" : "#fff"; function t(s, dy) { g.save(); g.shadowColor = glow; g.shadowBlur = 5; g.font = "bold 16.5px " + FONT; g.textAlign = "center"; g.textBaseline = "alphabetic"; g.lineJoin = "round"; g.strokeStyle = glow; g.lineWidth = 3.4; g.strokeText(s, x, y + dy); g.shadowBlur = 0; g.fillStyle = c; g.fillText(s, x, y + dy); g.restore(); }
    if (o.c === "D") { t(feet(o.hi), 6); g.strokeStyle = ifr ? "#7f9fd6" : gray ? "#7d8085" : "#6ea6ff"; g.lineWidth = 2; [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (s) { g.beginPath(); g.moveTo(x + s[0] * 16, y + s[1] * 5); g.lineTo(x + s[0] * 16, y + s[1] * 12); g.lineTo(x + s[0] * 8, y + s[1] * 12); g.stroke(); }); return; }
    t(feet(o.hi), -4); t(feet(o.lo), 17); g.fillStyle = c; g.fillRect(x - 14, y - 1, 28, 2);
  }
  // A VOR's compass rose, round it when you're close enough
  function rose(g, V, w, ifr) {
    var p = pt(V, w.x, w.y), r = ifr ? clamp(2.6 * V.k, 34, 90) : 2.6 * V.k, a, i, c = ifr ? "#8b9197" : "#1f7f9c"; if (!inside(V, p, r)) return; circ(g, p[0], p[1], r, null, c, ifr ? 1 : 1.3);
    for (i = 0; i < 36; i++) { a = (i * 10 + w.dec - V.rot) * RAD; var l = i % 3 ? r * 0.07 : r * 0.13; line(g, p[0] + Math.sin(a) * r, p[1] - Math.cos(a) * r, p[0] + Math.sin(a) * (r - l), p[1] - Math.cos(a) * (r - l), c, 1.2); if (ifr && !i) line(g, p[0] + Math.sin(a) * 12, p[1] - Math.cos(a) * 12, p[0] + Math.sin(a) * r, p[1] - Math.cos(a) * r, c, 1.2); if (!(i % 3) && r > 60) T(g, String(i), p[0] + Math.sin(a) * r * 0.77, p[1] - Math.cos(a) * r * 0.77, 14, c, "center"); }
  }
  function airsym(g, c, x, y, r) { circ(g, x, y, r, "#101317", /[CMA]/.test(c) ? "#ff1cf0" : "#3f8cff", Math.max(1.6, r * 0.1)); T(g, /[BCD]/.test(c) ? "CL " + c : c === "M" ? "MOA" : c, x, y, r * (c === "M" ? 0.72 : 0.78), WH, "center"); }
  function proximity(A, o) { var me = own(A), d = within(o, me.x, me.y) ? 0 : rim(o, me.x, me.y), v = A.elev >= o.lo && A.elev <= o.hi; return d ? d <= 4 ? ["Within 4", "NM"] : [mi(d), "NM"] : v ? ["Inside"] : [A.elev < o.lo ? "Above you" : "Below you"]; }

  // The land is only painted again when something about it changes: it's most of the work
  var KEPT = {};
  function ground(g, V, m, slot, keep, alt, sel) {
    var z = g.getTransform ? Math.max(0.2, g.getTransform().a) : 1, K = KEPT[slot] = KEPT[slot] || { c: document.createElement("canvas") }, id = [V.x, V.y, V.w, V.h, V.cx, V.cy, V.R, (V.X * V.k).toFixed(1), (V.Y * V.k).toFixed(1), V.rot.toFixed(1), z.toFixed(3), READY, m.topo, m.ifr, m.det, m.asp, m.smart, sel ? airs().indexOf(sel) : "", m.smart && alt !== null ? airs().filter(function (o) { return seen(V, o.b) && pertinent(o, alt); }).length : "", keep.length].join();
    if (K.id !== id) { K.id = id; var w = Math.ceil(V.w * z), h = Math.ceil(V.h * z); if (K.c.width !== w || K.c.height !== h) { K.c.width = w; K.c.height = h; } var q = K.c.getContext("2d"); q.setTransform(z, 0, 0, z, -V.x * z, -V.y * z); q.save(); q.beginPath(); q.rect(V.x, V.y, V.w, V.h); q.clip(); K.t = spots(); keep.forEach(function (b) { K.t(b[0], b[1], b[2], b[3], 1); }); draw1(q, V, m, K.t); if (V.R <= (m.ifr ? 41 : 10.1) && reach("V", V, m)) each([V.b[0] - 5, V.b[1] - 5, V.b[2] + 5, V.b[3] + 5], { V: 1 }, function (w) { if (w.t !== "DME" && w.t !== "TACAN") rose(q, V, w, m.ifr); }); q.restore(); }
    g.drawImage(K.c, V.x, V.y, V.w, V.h);
  }
  function flag(g, w, p, col, act, more) {                                       // a flight plan's waypoint: its letters in a box (more: -p, on a parallel track)
    var id = w.id + (more || ""), z = wide(g, id, 15.5) + 9; g.fillStyle = act ? BK : WH; g.fillRect(p[0] - z / 2, p[1] - 31, z, 19); g.strokeStyle = act ? WH : BK; g.lineWidth = 1.6; g.strokeRect(p[0] - z / 2, p[1] - 31, z, 19); T(g, id, p[0], p[1] - 21.4, 15.5, col, "center");
  }
  // A way that's flown in turns: arrows along it, or dots when it isn't its turn yet (a list of spots in flat miles)
  function trail(g, V, l, col, arrows) {
    var P = l.map(function (q) { return pt(V, q[0], q[1]); }), i, d = 0, step = arrows ? 13 : 6.5, at0 = step * 0.6, len = 0; for (i = 1; i < P.length; i++) len += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); if (len > 9000) return;
    if (arrows) [[BK, 4.6], [col, 2.4]].forEach(function (c) { g.strokeStyle = c[0]; g.lineWidth = c[1]; g.lineJoin = "round"; g.beginPath(); P.forEach(function (p, n) { if (n) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); g.stroke(); });
    for (i = 1; i < P.length; i++) { var a = P[i - 1], b = P[i], z = Math.hypot(b[0] - a[0], b[1] - a[1]); while (at0 <= d + z && z > 0) { var k = (at0 - d) / z, x = a[0] + (b[0] - a[0]) * k, y = a[1] + (b[1] - a[1]) * k; if (inside(V, [x, y], 9)) { if (arrows) { g.save(); g.translate(x, y); g.rotate(Math.atan2(b[1] - a[1], b[0] - a[0])); poly(g, [[5.5, 0], [-4, -4.8], [-4, 4.8]], col); g.restore(); } else { circ(g, x, y, 2.5, BK); circ(g, x, y, 1.7, col); } } at0 += step; } d += z; }
  }
  function legLine(g, V, a, b, col, w) {
    var l = bend(a, b).map(function (z) { return pt(V, z[0], z[1]); }); if (l.length > 2) l = l.filter(function (p, i) { return !i || Math.abs(p[0] - l[i - 1][0]) < 9e3; });
    [[BK, w + 2], [col, w]].forEach(function (c) { g.strokeStyle = c[0]; g.lineWidth = c[1]; g.lineJoin = "round"; g.beginPath(); l.forEach(function (p, i) { if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); g.stroke(); });
  }
  // The spots along the shortest way from a to b, one every 20 miles
  function bend(a, b) {
    var x = Math.abs(a.x - b.x), n = a.la === undefined || b.la === undefined || x + Math.abs(a.y - b.y) < 40 ? 1 : Math.min(200, Math.ceil(Math.hypot(Math.min(x, FULL - x), a.y - b.y) / 20)), l = [[a.x, a.y]], i; if (n > 1) {
      var p = v3(a), q = v3(b), d = Math.acos(clamp(p[0] * q[0] + p[1] * q[1] + p[2] * q[2], -1, 1)), s = Math.sin(d), t; if (s > 1e-6) for (i = 1; i < n; i++) { t = [Math.sin(d * (1 - i / n)) / s, Math.sin(d * i / n) / s]; t = p.map(function (u, j) { return u * t[0] + q[j] * t[1]; }); l.push([px(Math.atan2(t[1], t[0]) / RAD), py(Math.atan2(t[2], Math.hypot(t[0], t[1])) / RAD)]); }
    } l.push([b.x, b.y]); return l;
  }
  function v3(a) { var c = Math.cos(a.la * RAD); return [c * Math.cos(a.lo * RAD), c * Math.sin(a.lo * RAD), Math.sin(a.la * RAD)]; }

  // o: own (the airplane), ring, fpl (the list of waypoints to draw), route (draw where you're going), ptr, slot
  function map(g, A, V, o) {
    var s = S(A), m = o.set || s.map, me = own(A), n = nav(A), P = o.fpl || (o.route ? s.fpl : []), lines = [], i, plan = [];
    g.save(); g.beginPath(); g.rect(V.x, V.y, V.w, V.h); g.clip();
    if (o.route || o.fpl) plan = P.concat(!o.fpl && s.dto && P.indexOf(s.dto.w) < 0 ? [s.dto.w] : []);
    var side = !o.fpl && o.route && s.ptk && !s.dto && s.leg ? beside(s) : null; function spot(w) { var q = side && side[P.indexOf(w)]; return q && P.indexOf(w) >= s.leg ? q : w; }
    // airports and stations: the far ones first, so that the near ones lie on top
    var L = [], tk = spots(), keep = [], tags = [], vis = kinds(V, m), aw = ways(V, m), want = {}, k9, q8 = m.ifr;
    function put(w) { if (!(vis[w.ty || type(w)] || w.k === "I" && w.aw & aw) || plan.indexOf(w) >= 0 || plan.some(function (q) { return q.base === w; })) return; var p = pt(V, w.x, w.y); if (inside(V, p, 12)) L.push([w, p]); }
    if (!o.bare) { for (k9 in vis) want[k9] = 1; if (aw) want.I = want.J = want.K = want.Q = 1; each(V.b, want, put); } if (vis.U) (o.usr || s.usr).forEach(put);
    L.forEach(function (e) { e[2] = weight(e[0]); }); L.sort(function (a, b) { return b[2] - a[2]; });
    if (V.R > 3) { var near = {}; L = L.filter(function (e) {                      // (where signs would lie on each other: only the one that matters most)
      var x = Math.round(e[1][0] / 16), y = Math.round(e[1][1] / 16), i, j, d = e[0].k === "I" ? 11 : 15, hit = false; for (i = x - 1; i <= x + 1 && !hit; i++) for (j = y - 1; j <= y + 1; j++) if ((near[i + "," + j] || []).some(function (p) { return Math.hypot(p[0] - e[1][0], p[1] - e[1][1]) < d; })) { hit = true; break; }
      if (hit && !/[LMVU]/.test(e[0].ty || e[0].k)) return false; (near[x + "," + y] = near[x + "," + y] || []).push(e[1]); return true; }); }
    plan.forEach(function (w) { if (w.k === "C" && !(n && n.w === w)) return; var q = spot(w), p = pt(V, q.x, q.y); keep.push([p[0], p[1] - 21, wide(g, w.id, 15.5) + 10, 20], [p[0], p[1], 20, 20]); tk(p[0], p[1] - 21, wide(g, w.id, 15.5) + 10, 20, 1); });
    (o.keep || []).forEach(function (r) { tk(r[0], r[1], r[2], r[3], 1); keep.push(r); });      // (the parts of it with something else on them: no names there)
    if (o.own !== false) { var u0 = pt(V, me.x, me.y); tk(u0[0], u0[1], 26, 40, 1); keep.push([u0[0], u0[1], 34, 46]); }
    L.forEach(function (e) { keep.push([e[1][0], e[1][1], 18, 18]); if (e[0].k === "I" && V.R > (m.rg ? q8 ? 16.1 : 6.1 : 10.1)) return; var z = wide(g, e[0].id, 15.5), q, n1; for (n1 = 0; n1 < 4; n1++) { q = [e[1][0] + [0, 0, 1, -1][n1] * (z / 2 + 13), e[1][1] + [-19, 19, 0, 0][n1], z, 15]; if (n1 && L.some(function (o) { return o !== e && Math.abs(o[1][0] - q[0]) < z / 2 + 8 && Math.abs(o[1][1] - q[1]) < 15; })) continue; if (tk(q[0], q[1], q[2], q[3])) { tags.push([e[0], q]); keep.push(q); return; } } });      // (over it, or else under it, or beside it)
    V.alt = o.set ? null : A.elev; V.sel = o.sel || null; if (o.under) o.under(); else { ground(g, V, m, o.slot || "map", keep, V.alt, V.sel); if (m.terr && MORE.shade) MORE.shade(g, V, A.elev, 0.62, o.slot || "map", m.how); if (m.obst && MORE.towers && m.det > 1 && (!m.omax || V.R <= m.omax * 2)) MORE.towers(g, V, A.elev, m.how); }
    if (m.awy && MORE.airways) MORE.airways(g, V, m, keep); (o.extra || []).forEach(function (q) { for (i = 1; i < q.length; i++) way(q, i, "#8d9296", 3); });      // (extra: the ways you didn't choose, on a preview)
    function way(P, i, col, w) { var l = P[i].L && MORE.path ? MORE.path(P, i) : null; if (!l) { legLine(g, V, P[i - 1], P[i], col, w); return; } l = l.map(function (q) { return pt(V, q[0], q[1]); }); [[BK, w + 2], [col, w]].forEach(function (c) { g.strokeStyle = c[0]; g.lineWidth = c[1]; g.lineJoin = "round"; g.beginPath(); l.forEach(function (q, n) { if (n) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); }); g.stroke(); }); }
    // the way
    if (o.route || o.fpl) {
      var ob = !o.fpl && n && n.obs, held = !o.fpl && s.ho;
      for (i = 1; i < P.length; i++) { var on = !o.fpl && !s.dto && s.leg === i, past = !o.fpl && (s.dto ? P.indexOf(s.dto.w) >= i : s.leg > i || (on && held)), c1 = on && !past ? MG : past ? "#8d9296" : WH; if (on && (ob || s.vtf)) continue; if (side && !past && side[i]) { lines.push([P[i - 1], P[i], "#8d9296", 3]); lines.push([side[i - 1], side[i], c1, on ? 4 : 3]); } else lines.push([P[i - 1], P[i], c1, on && !past ? 4 : 3, P, i]); }
      if (!o.fpl && MORE.more) MORE.more(A, s, n, lines);      // (vectors to final: the course made longer)
      if (!o.fpl && s.dto && !ob && !held) { var f = s.dto.from; if (s.dto.crs !== null) { var c = mod(s.dto.crs + 180, 360) * RAD, d = Math.max(30, gc(me, s.dto.w).d * 1.2); f = { x: s.dto.w.x + Math.sin(c) * d, y: s.dto.w.y + Math.cos(c) * d }; } lines.push([f, s.dto.w, MG, 4]); }
      if (ob) { var bu = n.crs * RAD, bl = Math.max(60, V.R * 6, n.dis * 1.5), bq = spot(n.w); lines.push([bq, { x: bq.x + Math.sin(bu) * bl, y: bq.y + Math.cos(bu) * bl }, WH, 4], [{ x: bq.x - Math.sin(bu) * bl, y: bq.y - Math.cos(bu) * bl }, bq, MG, 4]); }      // (the course you set: magenta to the waypoint, white beyond it)
      lines.sort(function (a, b) { return (a[2] === MG) - (b[2] === MG); }).forEach(function (l) { if (l[4]) way(l[4], l[5], l[2], l[3]); else legLine(g, V, l[0], l[1], l[2], l[3]); });
      // holds: dots until you're in one. Then arrows: the entry first, and the racetrack once you're back at the fix
      if (!o.fpl) (s.dto && s.dto.hold ? [s.dto.hold] : []).concat(allHolds(s)).forEach(function (h) {
        var inb = s.ho && s.ho.h === h, i1 = P.indexOf(h.w), next = !inb && n && n.w === h.w, tk1 = inb ? null : next ? n.crs : i1 > 0 ? gc(P[i1], P[i1 - 1]).b + 180 : null, r1 = racetrack(A, h, inb ? null : tk1);
        if (inb && !s.ho.done) { var e1 = racetrack(A, h, h.crs + h.turn * (s.ho.entry === "teardrop" ? 145 : 230)); trail(g, V, r1.round, WH, false); if (e1.way) trail(g, V, e1.way, MG, true); } else trail(g, V, r1.round, inb ? MG : WH, inb); if (next && r1.way) trail(g, V, r1.way, WH, true);
      });
    }
    (o.holds || []).forEach(function (h) { trail(g, V, racetrack(A, h, null).round, h.gray ? "#8d9296" : WH, false); });
    if (o.hold) { var h1 = racetrack(A, o.hold, o.trk); trail(g, V, h1.round, h1.way ? WH : MG, !h1.way); if (h1.way) trail(g, V, h1.way, MG, true); }
    var small = V.R < 1.6;
    L.reverse().forEach(function (e) { if (!(small && e[0].k === "A" && e[0].kind === 0)) sym(g, e[0], e[1][0], e[1][1], e[0].k === "A" ? e[0].kind ? 8.5 : e[0].svc ? 11.5 : 9.5 : e[0].k === "I" ? V.R > 31 ? 6 : V.R > 10.1 ? 7.5 : 9 : 10, V.rot, q8); });
    tags.forEach(function (e) { T(g, e[0].id, e[1][0], e[1][1], 15.5, q8 ? "#15181a" : WH, "center", 0, q8 ? -3.4 : 3.2); });
    plan.forEach(function (w) { var q = spot(w), p = pt(V, q.x, q.y); if (!inside(V, p, 40)) return; if (w.mute) return; if (w.k === "M") circ(g, p[0], p[1], 3.4, WH, BK, 1); else sym(g, w, p[0], p[1], w.k === "A" ? 11.5 : 10, V.rot, q8); });
    plan.forEach(function (w) { var q = spot(w), p = pt(V, q.x, q.y), a = !o.fpl && n && n.w === w; if (inside(V, p, 40) && !w.mute && (w.k !== "C" || a)) flag(g, w, p, a ? MG : BK, a, q !== w ? "-p" : ""); });
    if (o.more) o.more();
    if (o.own !== false) {
      var q = pt(V, me.x, me.y);
      if (o.route && m.vec && !me.gnd && V.R < 101) { var l = me.gs * m.vec / 3600 * V.k, h = (me.trk - V.rot) * RAD, ex = q[0] + Math.sin(h) * l, ey = q[1] - Math.cos(h) * l; g.setLineDash([7, 5]); line(g, q[0], q[1], ex, ey, BK, 4); line(g, q[0], q[1], ex, ey, CY, 2.2); g.setLineDash([]); g.save(); g.translate(ex, ey); g.rotate(h); g.lineCap = "butt"; [[BK, 5], [CY, 2.8]].forEach(function (c) { g.strokeStyle = c[0]; g.lineWidth = c[1]; g.beginPath(); g.moveTo(-7, 7); g.lineTo(0, 0); g.lineTo(7, 7); g.stroke(); }); g.restore(); }
      if (inside(V, q, 30)) { g.save(); g.shadowColor = "rgba(0,0,0,.6)"; g.shadowBlur = 3; g.shadowOffsetY = 2; plane(g, q[0], q[1], me.trk - V.rot, 0.98); g.restore(); }
      if (o.ring) ring(g, V, q);
    }
    g.restore();
  }
  function weight(w) { return w.k === "A" ? (w.twr ? 9 : w.kind ? 1 : w.svc ? 6 : 4) + Math.min(0.9, w.len / 15000) : w.k === "V" ? 5.5 : w.k === "I" ? w.aw ? 2.6 : type(w) === "J" ? 2.4 : 0.8 : w.k === "U" ? 7 : 3; }
  function ring(g, V, q) {                                                       // the compass ring round you, and how far it is (p. 114)
    var i, r = 116, a, c, n; circ(g, q[0], q[1], r, null, BK, 4.4); circ(g, q[0], q[1], r, null, WH, 2.2);
    for (i = 0; i < 12; i++) { a = (i * 30 + VAR - V.rot) * RAD; c = Math.sin(a); n = -Math.cos(a); var l = i % 3 ? 7 : 14; line(g, q[0] + c * r, q[1] + n * r, q[0] + c * (r - l), q[1] + n * (r - l), BK, 4); line(g, q[0] + c * (r - 0.6), q[1] + n * (r - 0.6), q[0] + c * (r - l + 0.8), q[1] + n * (r - l + 0.8), WH, 2); if (i % 3 === 0) T(g, "NESW"[i / 3], q[0] + c * (r - 27), q[1] + n * (r - 27), 18.5, WH, "center", 0, 3.6); }
    var t = dist(V.R), z = wide(g, t[0], 15.5) + wide(g, t[1], 12) + 12, x = q[0] - r * 0.7, y = q[1] - r * 0.7; rr(g, x - z / 2, y - 10.5, z, 21, 5); g.fillStyle = BK; g.fill(); g.strokeStyle = "#dfe3e6"; g.lineWidth = 1.7; g.stroke(); N(g, t[0], t[1], x, y, 15.5, WH, "center");
  }
  function north(g, x, y, rot, word) {
    g.save(); g.translate(x, y); g.rotate(-rot * RAD); poly(g, [[0, -19], [12.5, 15], [0, 9], [-12.5, 15]], grad(g, -19, 15, ["#ffffff", "#b9c4ca"]), BK, 1.6); g.restore(); g.save(); g.translate(x, y); g.rotate(-rot * RAD); g.translate(0, 2); g.rotate(rot * RAD); T(g, "N", 0, 0, 13, "#0b0d0f", "center"); g.restore(); if (word) T(g, word, x, y + 29, 12.5, WH, "center", 0, 4);
  }
  function scale(g, x, y, R, V) { var t = dist(R, true), z = Math.round(29 * (V ? V.k * V.R / 116 : 1)); x -= z - 29; line(g, x - z, y, x + z, y, BK, 6); [x - z, x + z].forEach(function (q) { line(g, q, y - 8, q, y + 2, BK, 6); }); line(g, x - z, y, x + z, y, WH, 2.4); [x - z + 1, x + z - 1].forEach(function (q) { line(g, q, y - 7, q, y, WH, 2.4); }); N(g, t[0], t[1], x, y - 13, 15.5, WH, "center", 3.4); }

  /* ---------------- the frame round every page ---------------- */
  var STONE = null, GONE = "#25272f";
  function stone(g) {                                                            // the dark, grainy ground its pages lie on
    if (!STONE) { STONE = document.createElement("canvas"); STONE.width = 508; STONE.height = 240; var q = STONE.getContext("2d"), i, r = 7; q.fillStyle = "#282a35"; q.fillRect(0, 0, 508, 240); for (i = 0; i < 5200; i++) { r = (r * 16807) % 2147483647; var x = r % 508, y = (r >> 9) % 240, c = (r >> 5) % 3; q.fillStyle = c ? c > 1 ? "rgba(255,255,255,.028)" : "rgba(0,0,0,.09)" : "rgba(130,140,190,.05)"; q.fillRect(x, y, 2 + r % 5, 1 + r % 3); } }
    g.drawImage(STONE, X0, 0, 508, 240);
  }
  var SL = [[1, 70], [73, 70], [145, 70]], SR = [[1, 66], [69, 67], [138, 77]];          // the keys at the left and the right: top and height
  function lkey(g, s, h, n, id, word, pic, o) { o = o || {}; o.t = word; o.i = I[pic]; o.h = 18; o.ib = 13; o.iy = 26; key(g, s, h, id, 1, SL[n][0], 77, SL[n][1], o); }
  function sides(g, A, s, h, P, pg) {
    var q = g.createLinearGradient(0, 0, X0, 0); q.addColorStop(0, "#030d17"); q.addColorStop(0.4, "#1a2430"); q.addColorStop(1, "#5a6a76"); g.fillStyle = q; g.fillRect(0, 0, 80, 216); g.fillStyle = "#7d969b"; g.fillRect(79, 0, 1.6, 216);
    (P.left ? P.left(s, pg, A) : [null, null, ["gp-back", "Back", "back"]]).forEach(function (k, n) { if (k) lkey(g, s, h, n, k[0], k[1], k[2], k[3] && { dim: true }); });
    if (MORE.unread && !P.nomsg) { var um = MORE.unread(s); if (um) { lkey(g, s, h, 1, "gp-msg", "MSG", "msg"); if (um === 2 && Math.floor(A.t * 1.6) % 2) { g.fillStyle = "rgba(0,0,0,.6)"; g.fillRect(3, 75, 73, 66); } } }
    if (P.whole) return;
    g.fillStyle = "#0a0f13"; g.fillRect(589, 0, 143, 216); g.fillStyle = "#a8c4c4"; g.fillRect(588.4, 0, 1.5, 216);
    var r = P.right ? P.right(s, pg, A) : [];
    if (r[0]) rkey(g, s, h, 0, r[0]); else { key(g, s, h, "gp-dto", 591, SR[0][0], 139, SR[0][1], { on: false }); dto(g, 661, 34, 1); }
    if (r[1]) rkey(g, s, h, 1, r[1]); else xkey(g, A, s, h);
    if (r[2]) rkey(g, s, h, 2, r[2]); else status(g, A, s, h, pg);
  }
  function rkey(g, s, h, n, k) {                                                 // [id, words, picture, dim]
    var y = SR[n][0], hh = SR[n][1]; key(g, s, h, k[0], 591, y, 139, hh, { t: k[2] ? "" : k[1], h: 20, dim: k[3] });
    if (k[2]) { g.globalAlpha = k[3] ? 0.33 : 1; if (k[2] === "dto") { dto(g, 661, y + 28, 1); T(g, k[1], 661, y + 60, 18.5, LB, "center"); } else if (k[2] === "obs") { circ(g, 621, y + 33, 18, null, "#7d8f9c", 2); for (var i = 0; i < 12; i++) line(g, 621 + Math.cos(i * 0.5236) * 18, y + 33 + Math.sin(i * 0.5236) * 18, 621 + Math.cos(i * 0.5236) * 13, y + 33 + Math.sin(i * 0.5236) * 13, "#7d8f9c", 1.6); T(g, k[1], 684, y + 33, 20, LB, "center"); } else if (k[2] === "dtohold") { dto(g, 632, y + 28, 0.72); T(g, "Hold", 692, y + 28, 18.5, LB, "center"); T(g, k[1], 661, y + 60, 18.5, LB, "center"); } else if (/^(susp|ptk)$/.test(k[2])) { I[k[2]](g, 661, y + 24); T(g, k[1], 661, y + 56, 18.5, LB, "center"); } else { T(g, k[1], 661, y + 24, 18.5, LB, "center"); I[k[2]](g, 661, y + 46); } g.globalAlpha = 1; }
  }
  function xkey(g, A, s, h) {
    var m = AV.xpdrMode(A), on = m !== "STBY", id = A.gnx.ident > 0, y = SR[1][0]; key(g, s, h, "gx-xpdr", 591, y, 139, SR[1][1]); T(g, "XPDR", 596, y + 17, 21, LB); T(g, id ? "IDENT" : m, 727, y + 17, 21, on ? GN : WH, "right", 66); T(g, A.xpdr.code, 658, y + 46, 29.5, on ? GN : WH, "center"); if (on) T(g, "R", 717, y + 38, 17, GN, "center");
  }
  // The GPS NAV Status key (p. 158): the way to the flight plan, or the leg you're on
  function status(g, A, s, h, pg) {
    var y = SR[2][0], n = nav(A), hh = SR[2][1], on = s.cdion, p = n && n.ptk ? "-p" : ""; key(g, s, h, "gp-fpl", 591, y, 139, hh); if (on) cdi(g, n, y);
    if (!n && s.fpl.length < 2) { I.fpl(g, 620, y + (on ? 28 : 38), 0.62); T(g, "Flight", 688, y + (on ? 16 : 27), 20, LB, "center"); T(g, "Plan", 688, y + (on ? 39 : 51), 20, LB, "center"); return; }
    if (n && MORE.status && MORE.status(g, A, s, n, y, on)) return;
    if (n && n.ho) { oval(g, 611, y + 24, n.ho.h.turn, MG); T(g, n.w.id, 634, y + 24, 21, MG, "left", 92); if (!on) T(g, n.next ? n.next.id : "", 634, y + 51, 21, WH, "left", 92); return; }
    if (n && n.d && !n.obs && !n.crsset) { dto(g, 612, y + 24, 0.52, MG); T(g, n.w.id, 636, y + 24, 21, MG, "left", 90); if (!on) T(g, n.next ? n.next.id : "", 636, y + 51, 21, WH, "left", 90); return; }
    g.strokeStyle = MG; g.lineWidth = 3; g.lineJoin = "round"; g.beginPath(); g.moveTo(617, y + 15); g.lineTo(604, y + 15); g.lineTo(604, y + 38); g.lineTo(613, y + 38); g.stroke(); poly(g, [[611, y + 32.5], [620, y + 38], [611, y + 43.5]], MG);
    T(g, n ? n.obs ? "obs " + d3(n.dtk) : n.crsset ? "crs " + d3(n.dtk) : n.a.id + p : "______", 626, y + 15, 19.5, WH, "left", 100); T(g, n ? n.w.id + p : "______", 626, y + 38, 19.5, MG, "left", 100); if (!on) T(g, n ? n.next && !n.obs ? n.next.id + p : "" : "______", 626, y + 61, 19.5, WH, "left", 100);
  }
  function oval(g, x, y, turn, col) { g.save(); g.translate(x, y); g.scale(turn, 1); rr(g, -11, -6, 22, 12, 6); g.strokeStyle = col; g.lineWidth = 2.6; g.stroke(); g.fillStyle = "#0a0d10"; g.fillRect(-1, -9, 5, 6); poly(g, [[4, -6], [-3, -10], [-3, -2]], col); g.restore(); }      // (the sign of a hold)
  // CDI On Screen (p. 89): five marks, and the triangle where the course is. Off the end of it: how far
  function cdi(g, n, y) {
    var c = 660.5, d; y += 65; line(g, 594, y - 13.5, 727, y - 13.5, "#99a1a6", 1.3); [-54, -27, 27, 54].forEach(function (q) { if (!(n && Math.abs(n.xtk / n.full) > 1 && Math.abs(q) < 30)) circ(g, c + q, y, 3.7, null, WH, 1.7); }); if (!n) { line(g, c, y - 12, c, y + 11, WH, 2); return; }
    d = n.xtk / n.full; if (Math.abs(d) <= 1) line(g, c, y - 12, c, y + 11, WH, 2); else { var t = Math.abs(n.xtk * (UN.sm ? SM : 1)); N(g, t < 9.995 ? t.toFixed(2) : t.toFixed(1), "NM", c - (d > 0 ? 7 : -7), y, 17.5, WH, "center"); T(g, d > 0 ? "\u2192" : "\u2190", c + (d > 0 ? 37 : -37), y, 16, WH, "center"); }
    d = c + clamp(d, -1.16, 1.16) * 54; poly(g, [[d, y - 9.5], [d + 7.2, y + 9], [d - 7.2, y + 9]], MG);
  }
  // The knob's three pages (p. 92): the Map, and two you can choose
  var SLOTS = MORE.slots = { traf: "TRFC", ter: "TERR", fisb: "WX", nrst: "NRST", fpl: "FPL" };
  function slot(s, pg) { var p = pg.p === "map" ? "map" : pg.p === "near" && pg.w === "apt" ? "nrst" : pg.p === "soon" ? pg.w : pg.p, i = s.sl.indexOf(p); return p === "map" ? 1 : i < 0 ? 0 : i + 2; }
  function toSlot(s, i) { var p = ["home", "map", s.sl[0], s.sl[1]][i]; home(s); if (p === "traf" || p === "fisb") go(s, "soon", { w: p }); else if (p === "nrst") go(s, "near", { w: "apt" }); else if (p !== "home") go(s, p); }
  function bar(g, A, s, P, pg) {
    var n = nav(A), q = grad(g, 215, 240, [[0, "#777"], [0.05, "#4a4a4a"], [0.5, "#313131"], [1, "#101010"]]), a = slot(s, pg);
    [[0, 255, 1], [415, 732, 0]].forEach(function (b) { g.beginPath(); if (b[2]) { g.moveTo(0, 215); g.lineTo(247, 215); g.quadraticCurveTo(255, 215, 255, 224); g.lineTo(255, 241); g.lineTo(0, 241); } else { g.moveTo(732, 215); g.lineTo(423, 215); g.quadraticCurveTo(415, 215, 415, 224); g.lineTo(415, 241); g.lineTo(732, 241); } g.closePath(); g.fillStyle = q; g.fill(); g.strokeStyle = "#747474"; g.lineWidth = 1.6; g.beginPath(); if (b[2]) { g.moveTo(0, 216); g.lineTo(247, 216); g.quadraticCurveTo(254.4, 216, 254.4, 224); g.lineTo(254.4, 240); } else { g.moveTo(732, 216); g.lineTo(423, 216); g.quadraticCurveTo(415.6, 216, 415.6, 224); g.lineTo(415.6, 240); } g.stroke(); });
    [100, 194].forEach(function (x) { line(g, x, 217, x, 240, "#6c6c6c", 1.6); });
    if (s.cdi && (!n || /ENR|TERM/.test(n.phase))) N(g, s.cdi.toFixed(2), "NM", 147, 229, 20, GN, "center"); else T(g, n ? n.phase : "ENR", 147, 229, 20, GN, "center", 88); if (s.tinh) { g.fillStyle = WH; g.fillRect(0, 217, 99, 24); T(g, "TER INHB", 49, 229, 18, BK, "center", 94); } if (n && (n.obs || n.susp)) T(g, n.obs ? "OBS" : "SUSP", 449, 229, 20, n.obs ? GN : MG, "center", 58); if (n) T(g, n.to ? "TO" : "FR", 225, 229, 20, WH, "center");
    if (P.tab) { var t = P.tab(s, pg); if (t) { if (P.hint && (P.hint(s, pg) || [])[0] === "zoom") { g.fillStyle = "rgba(14,16,18,.82)"; g.fillRect(255, 217, 160, 24); } var w = wide(g, t[0], t[2] || 18.5), ic = t[1] ? 26 : 0; if (t[1]) t[1](g, 335 - w / 2 - 6, 228); T(g, t[0], 335 + ic / 2, 229, t[2] || 18.5, WH, "center", 150 - ic); } }
    g.fillStyle = "#07090a"; g.fillRect(480, 217.6, 140, 20.8); g.strokeStyle = CY; g.lineWidth = 2; g.strokeRect(480, 217.6, 140, 21); if (!a) { g.fillStyle = CY; g.fillRect(483.4, 220.5, 1.8, 15.5); }
    ["MAP", SLOTS[s.sl[0]], SLOTS[s.sl[1]]].forEach(function (w, i) { var x = [505, 551, 597][i]; if (a === i + 1) { g.fillStyle = CY; g.fillRect([481, 527, 574][i], 218, [46, 47, 45][i], 20.4); } T(g, w, x, 229, 15.5, a === i + 1 ? BK : WH, "center", 42); });
    if (MORE.toast && (q = MORE.toast(A, s, n))) { g.fillStyle = "#1b1b1b"; g.fillRect(479, 217, 252, 23); T(g, q, 605, 229, 20, WH, "center", 244); return; }      // ("DTK 314\u00b0 now")
    var hint = P.hint ? P.hint(s, pg) : null; line(g, 621, 229, 644, 229, "#c9c9c9", 1.8); circ(g, 632.5, 229, 7, "#b9b9b9", "#2a2a2a", 1.4);
    if (hint) { if (hint[0] === "zoom") { lens(g, 654, 229, 0.52); line(g, 663, 222, 663, 236, "#9a9a9a", 1.4); T(g, hint[1], 667, 229, 15, WH, "left", 63); } else if (hint[0] === "roll") { poly(g, [[653, 220], [657, 226], [649, 226]], WH); poly(g, [[653, 238], [657, 232], [649, 232]], WH); if (hint[1]) T(g, hint[1], 664, 229, 15, WH); } else if (hint[0] === "dto") { var hw = T(g, "Push", 647, 229, 15, WH); dto(g, 647 + hw + 22, 229, 0.38, WH); } else T(g, hint[0], 647, 229, 15, WH, "left", 83); }
  }
  // Rolling a list, here and on the G3X. p.sc is how far down it is. The wheel gives it a place to go to (push), a finger carries it along (haul),
  // and when that lets go (free) it runs on and slows down, till it's touched again (stop). tick moves it, and says whether there's more to come
  var ROLL = {
    push: function (p, d, max) { p.fl = 0; p.goal = clamp((p.goal === undefined ? p.sc || 0 : p.goal) + d, 0, max); },
    haul: function (p, d, max) { var t = performance.now(), dt = t - (p.ht || 0); p.goal = undefined; p.fl = 0; p.sc = p.was = clamp((p.sc || 0) + d, 0, max); if (dt > 120) { p.hd = 0; p.hv = 0; p.ht = t; return; } p.hd = (p.hd || 0) + d; if (dt < 6) return; p.hv = (p.hv || 0) * 0.35 + p.hd / dt * 0.65; p.hd = 0; p.ht = t; },
    free: function (p) { p.fl = performance.now() - (p.ht || 0) < 80 && Math.abs(p.hv || 0) > 0.1 ? clamp(p.hv, -4, 4) : 0; p.hv = 0; p.ht = 0; },
    stop: function (p) { var on = Math.abs(p.fl || 0) > 0.06; p.fl = 0; p.goal = undefined; p.ht = 0; return on; },
    tick: function (p, max) {
      var t = performance.now(), dt = clamp(t - (p.rt || t), 0, 40), e; p.rt = t; if (p.was !== undefined && p.sc !== p.was) { p.goal = undefined; p.fl = 0; }      // (a knob or another page put it somewhere else)
      if (p.goal !== undefined) { e = Math.min(p.goal, max) - p.sc; if (Math.abs(e) < 0.7) { p.sc += e; p.goal = undefined; } else p.sc += e * (1 - Math.exp(-dt / 60)); } else if (p.fl) { p.sc += p.fl * dt; p.fl *= Math.exp(-dt / 325); if (Math.abs(p.fl) < 0.02 || p.sc <= 0 || p.sc >= max) p.fl = 0; }
      p.was = p.sc = clamp(p.sc, 0, max); return p.goal !== undefined || !!p.fl;
    }
  };
  // A list you can roll: fn(row, top, hits) draws each one that shows
  function list(g, s, h, pg, x, y, w, hh, row, n, fn) {
    var max = Math.max(0, n * row - hh), i, mine = []; pg.sc = clamp(pg.sc || 0, 0, max); if (ROLL.tick(pg, max)) s.mv = true; s.ui.list = { x: x, y: y, w: w, h: hh, max: max, row: row, pg: pg };
    g.save(); g.beginPath(); g.rect(x, y, w, hh); g.clip(); for (i = Math.floor(pg.sc / row); i < n && i * row - pg.sc < hh; i++) if (i >= 0) fn(i, y + i * row - pg.sc, mine); g.restore();
    mine.forEach(function (q) { var a = Math.max(q[2], y), b = Math.min(q[2] + q[4], y + hh); if (b - a > 16) h.push([q[0], q[1], a, q[3], b - a]); });
    if (max) { g.fillStyle = "#17191c"; g.fillRect(x + w + 1, y, 5, hh); var z = Math.max(20, hh * hh / (n * row)); g.fillStyle = "#b9bfc4"; g.fillRect(x + w + 1, y + (hh - z) * pg.sc / max, 5, z); }
  }
  function arrow(g, x, y, a) { g.save(); g.translate(x, y); g.rotate(a * RAD); line(g, 0, 11, 0, -4, CY, 2); poly(g, [[0, -11], [4, -2], [-4, -2]], CY); g.restore(); }
  // One of its waypoint keys: the letters, what it is, the name under them
  function wkey(g, s, h, id, w, x, y, ww, hh, col, kind) {
    key(g, s, h, id, x, y, ww, hh); var up = y + hh * 0.31; T(g, w.id, x + 8, up, 25, col || CY, "left", ww * 0.5); sym(g, w, x + ww - 18, up, 11); if (kind) T(g, sort(w), x + ww - 34, up, 20, WH, "right", ww * 0.4); T(g, under(w), x + 8, y + hh * 0.72, kind ? 20 : 17.5, WH, "left", ww - 16);
  }
  function wrow(g, A, s, h, id, e, x, y, w) { var me = own(A), kw = Math.round(w * 0.605); wkey(g, s, h, id, e.w, x, y + 1, kw, 65, WH); rr(g, x + kw + 2, y + 1, w - kw - 3, 65, 6); g.fillStyle = "#050607"; g.fill(); g.strokeStyle = "#3a4045"; g.lineWidth = 1.2; g.stroke(); var c = x + kw + (w - kw) / 2; N(g, mi(e.d), "NM", c + 24, y + 21, 22, WH, "right"); arrow(g, c - 26, y + 46, e.b - me.trk); T(g, d3(mag(e.b)), c + 26, y + 46, 22, WH, "right"); }
  function panel(g, x, y, w, h) { rr(g, x, y, w, h, 9); g.fillStyle = grad(g, y, y + h, ["#53575a", "#1d1f21", "#0c0d0e"]); g.fill(); g.strokeStyle = "#7f868b"; g.lineWidth = 1.6; g.stroke(); }
  function ll(v, a, b, n) { var q = Math.abs(v), d = Math.floor(q), m = (q - d) * 60; if (m > 59.995) { d++; m = 0; } return (v < 0 ? b : a) + (n > 2 ? "" : " ") + ("00" + d).slice(-n) + "\u00b0" + ("0" + m.toFixed(2)).slice(-5) + "'"; }

  /* ---------------- the pages ---------------- */
  var SOON = { traf: ["Traffic", "Traffic shows other airplanes, and there are none in this practice yet."], fisb: ["FIS-B Weather", "Weather comes by radio from the ground, and this app has no radio for it."] };
  var HOMEI = [["map", "Map"], ["traf", "Traffic"], ["ter", "Terrain"], ["fisb", "FIS\u2013B|Weather"], ["nrst", "Nearest"], ["fpl", "Flight|Plan"], ["proc", "PROC"], ["wpt", "Waypoint|Info"], ["util", "Utilities"], ["sys", "System"]];
  function tab(t, pic, z) { return function () { return [t, pic || null, z]; }; }
  function mini(w, r) { return function (g, x, y) { sym(g, w, x, y, r || 9); }; }
  function mset(s) { return s.pan ? s.pan.rot : 0; }

  var PG = {
    home: {
      tab: function () { return ["Home", function (g, x, y) { house(g, x, y, 0.92); }]; }, hint: function () { return ["dto"]; }, left: function () { return [null, null, null]; },
      draw: function (g, A, s, pg, h) { stone(g); HOMEI.forEach(function (k, n) { var x = 86.5 + (n % 5) * 100.2, y = n < 5 ? 5 : 110.5, two = k[1].indexOf("|") > 0; key(g, s, h, "gp-icon~" + k[0], x, y, 94, 99, { t: k[1], i: function (q, a, b) { I[k[0]](q, a, b, two ? 0.92 : 1); }, iy: two ? 30 : 36, h: 16.5, ib: two ? 14.5 : 18.5 }); }); },
      push: function (A, s) { go(s, "dto", {}); }
    },
    soon: { tab: function (s, pg) { return [SOON[pg.w][0], null]; }, draw: function (g, A, s, pg, h) { stone(g); I[pg.w](g, 335, 62); words(g, SOON[pg.w][1], 335, 122, 20, 440, 26, WH, "center"); } },
    map: {
      hint: function (s) { return ["zoom", s.pan ? "" : "Psh Flds"]; },
      left: function (s) { return s.pan && !s.ge && MORE.visual && MORE.visual(MORE.A, s) ? [["gp-visual", "Visual", "vis"], null, ["gp-back", "Back", "back"]] : s.ge ? [["gp-done", "Done", "done"], ["gp-undo", "Undo", "undo", !s.ge.undo.length], ["gp-cancel", "Cancel", "cancel"]] : [["gp-go~mapmenu", "Menu", "menu"], null, ["gp-back", "Back", "back"]]; },
      draw: mapPage, knob: function (A, s, pg, d) { zoom(s, -d); }, push: function (A, s) { if (!s.pan) s.fon = !s.fon; }, tap: mapTap
    },
    mapmenu: { tab: tab("Map Menu", null, 15), draw: function (g, A, s, pg, h) { menu(g, s, h, pg, MAPMENU(s), 3); }, knob: paneKnob },
    fields: {
      tab: tab("", null), draw: function (g, A, s, pg, h) { mapPage(g, A, s, { p: "map" }, []); g.fillStyle = "rgba(0,0,0,.62)"; g.fillRect(X0, 0, 508, 240); T(g, "Configure User Fields", 335, 108, 24, WH, "center"); [[82, 1], [82, 145], [459, 1], [459, 145]].forEach(function (q, i) { var f = field(A, s, s.fld[i]); key(g, s, h, "gp-field~" + i, q[0], q[1], 129, 68, { t: s.fld[i], h: 19, c: WH, ty: 16, vy: 46, vh: 29, v: f[0], u: f[1] }); T(g, s.fld[i] === "OFF" ? "OFF" : f[2], q[0] + 64.5, q[1] + 16, 19, CY, "center"); }); }
    },
    dto: {
      tab: function () { return ["", function (g, x, y) { dto(g, 335, y, 0.62); }]; }, hint: function (s, pg) { return [pg.w ? "Edit WPT  Push ACTV" : "Edit WPT"]; },
      left: function (s) { return [["gp-remove", "Remove", "remove", !s.dto], null, ["gp-back", "Cancel", "cancel"]]; }, right: function (s, pg, A) { var n = nav(A); return [n && (n.ho || s.sq || MORE.nobs && MORE.nobs(n)) ? ["gp-susp", n.susp ? "UNSUSP" : "SUSP", "susp"] : ["gp-obs", "OBS", "obs", !n], null, ["gp-actv", "Activate", pg.h ? "dtohold" : "dto", !pg.w]]; },
      draw: dtoPage, push: function (A, s, pg) { if (pg.w) direct(A, pg.w, pg.crs, pg.h); else go(s, "kb", { use: "dto", txt: "" }); }, knob: function (A, s, pg, d) { if (pg.tab) roll(pg, s, d); else go(s, "kb", { use: "dto", txt: "" }); }
    },
    kb: { whole: true, left: function (s, pg) { return [pg.label ? ["gp-kup", "Shift", "shift"] : pg.use2 ? null : ["gp-go2~find", "Find", "find"], null, ["gp-back", "Back", "back"]]; }, tab: function () { return ["", function (g) { }]; }, draw: kbPage, knob: function (A, s, pg, d, outer) { spin(A, s, pg, d, outer); }, push: function (A, s, pg) { act(A, "gp-enter"); }, hint: function () { return ["Push ENT"]; } },
    find: { whole: true, left: function (s, pg) { return [pg.tab === "nrst" ? ["gp-filter", "Filter", "filter"] : null, null, ["gp-back", "Back", "back"]]; }, tab: tab("Find"), draw: findPage, knob: function (A, s, pg, d) { roll(pg, s, d); }, hint: function () { return ["roll"]; } },
    num: { tab: function () { return null; }, left: function (s, pg) { return [pg.f.pm ? ["gp-sgn", "+ / \u2013"] : null, null, ["gp-back", "Cancel", "cancel"]]; }, right: function () { return [["gp-del", "Backspace", "bksp"], null, ["gp-enter", "Enter", "enter"]]; }, draw: numPage, push: function (A) { act(A, "gp-enter"); }, knob: function (A, s, pg, d) { turn(pg, d); }, hint: function () { return ["Push ENT"]; } },
    fpl: { tab: tab("Active FPL", function (g, x, y) { I.fpl(g, x - 2, y, 0.4); }), hint: function () { return ["roll"]; }, left: function () { return [["gp-go~fplmenu", "Menu", "menu"], null, ["gp-back", "Back", "back"]]; }, draw: fplPage, knob: function (A, s, pg, d) { roll(pg, s, d); } },
    fplmenu: { tab: tab("FPL Menu", null, 15), draw: function (g, A, s, pg, h) { var n = s.fpl.length; menu(g, s, h, pg, [["Catalog", "gp-go~cat", null, "cat"], ["Preview", "gp-go~rprev", null, "prev", !n], ["Store", "gp-store", null, null, !n], ["Delete", "gp-ask~delfpl", null, null, !n], [s.ptk ? "Deactivate|PTK" : "Parallel|Track", "gp-ptk", null, null, !s.ptk && (n < 2 || !!s.dto || !s.leg || !!(s.fpl[s.leg].grp && s.fpl[s.leg].grp.t === "A"))], ["Invert", "gp-invert", null, null, n < 2], ["Edit Data|Fields", "gp-go~cols"]], 4); }, knob: paneKnob },
    cols: { tab: tab("Data Field CFG", null, 17), draw: function (g, A, s, pg, h) { black(g); s.cols.forEach(function (c, i) { key(g, s, h, "gp-col~" + i, 107 + i * 157, 20, 140, 78, { t: "Column " + (i + 1), v: c, h: 19 }); }); key(g, s, h, "gp-colreset", 264, 116, 140, 78, { t: "Restore|Defaults", h: 22 }); } },
    wopt: { tab: function (s, pg) { return [pg.w.id, mini(pg.w, 9)]; }, draw: function (g, A, s, pg, h) { var i = pg.i; menu(g, s, h, pg, [["Insert|Before", "gp-ins~" + i], ["Insert|After", "gp-ins~" + (i + 1)], ["Load|PROC", "gp-proc", null, null, pg.w.k !== "A"], ["Load|Airway", "gp-awy", null, null, !MORE.onway || !MORE.onway(pg.w).length], ["Activate|Leg", "gp-leg~" + i, null, null, i < 1], ["Hold at|WPT", "gp-whold"], ["WPT Info", "gp-inf~" + i], ["Remove", "gp-ask~rem"]], 4); } },
    holdopt: { tab: function (s, pg) { return ["Hold Options", null, 17]; }, draw: function (g, A, s, pg, h) { menu(g, s, h, pg, [["Edit Hold", "gp-whold", null, "hold"], ["WPT Info", "gp-inf~" + pg.i], ["Remove", "gp-ask~hrem"]], 4); } },
    cat: { tab: tab("Catalog", null), hint: function () { return ["roll"]; }, draw: catPage, knob: function (A, s, pg, d) { roll(pg, s, d); } },
    copt: { tab: function (s, pg) { return ["Route Options", null, 17]; }, draw: function (g, A, s, pg, h) { menu(g, s, h, pg, [["Activate", "gp-cact"], ["Invert &|Activate", "gp-cinv"], ["Preview", "gp-cprev", null, "prev"], ["Delete", "gp-ask~cdel"]], 4); } },
    rprev: { tab: tab("RTE Preview", null, 17), hint: function () { return ["zoom", ""]; }, draw: routePage, knob: function (A, s, pg, d) { pg.r = clamp((pg.r === undefined ? pg.r0 : pg.r) - d, 0, RNG.length - 1); } },
    nrst: { tab: tab("Nearest", function (g, x, y) { I.nrst(g, x - 4, y, 0.4); }), draw: function (g, A, s, pg, h) { stone(g); [["apt", "Airport"], ["int", "INT"], ["vor", "VOR"], ["vrp", "VRP"], ["ndb", "NDB"], ["usr", "User WPT"], ["airsp", "Airspace"], ["radio", "ARTCC"], ["radio", "FSS"], ["radio", "WX FREQ"]].forEach(function (k, n) { var id = ["apt", "int", "vor", "vrp", "ndb", "usr", "asp", "ctr", "fss", "wx"][n]; key(g, s, h, "gp-near~" + id, 86.5 + (n % 5) * 100.2, n < 5 ? 5 : 110.5, 94, 99, { t: k[1], i: I[k[0]], iy: 38, h: 17, ib: 14 }); }); } },
    near: { tab: function (s, pg) { return [NEAR[pg.w][0], null, 16.5]; }, hint: function () { return ["roll"]; }, draw: nearPage, knob: function (A, s, pg, d) { roll(pg, s, d); } },
    wpts: { tab: tab("Waypoint Info", function (g, x, y) { I.wpt(g, x - 4, y, 0.36); }, 17), draw: function (g, A, s, pg, h) { stone(g); [["apt", "Airport", "A"], ["int", "INT", "I"], ["vor", "VOR", "V"], ["vrp", "VRP", "R"], ["ndb", "NDB", "N"], ["usr", "User WPT", "U"], ["make", "Create WPT", "make"]].forEach(function (k, n) { key(g, s, h, k[2] === "make" ? "gp-make" : "gp-look~" + k[2], (n < 4 ? 98 : 161) + (n % 4) * 123, n < 4 ? 6 : 111, 112, 98, { t: k[1], i: I[k[0]], iy: 39, h: 17.5, ib: 14 }); }); } },
    inf: { tab: function (s, pg) { return [({ A: "APT", V: "VOR", N: "NDB", I: "INT", U: "User WPT" })[pg.w.k] + " Info", mini(pg.w, 9.5)]; }, draw: infoPage },
    asp: { tab: tab("Airspace Info", function (g, x, y) { g.save(); g.translate(x - 2, y + 1); g.scale(0.36, 0.36); I.airsp(g, 0, 0); g.restore(); }, 17), draw: airPage },
    aprev: { tab: tab("Preview", null), hint: function () { return ["zoom", ""]; }, draw: function (g, A, s, pg, h) { var b = pg.o.b, V = view({ x: X0, y: 0, w: 508, h: 240, cx: 335, cy: 108, X: (b[0] + b[2]) / 2, Y: (b[1] + b[3]) / 2, R: RNG[pg.r], rot: 0 }), st = copy(MAP0); st.asp = 0; st.obst = false; map(g, A, V, { set: st, slot: "prev", fpl: [], sel: pg.o }); north(g, 122, 26, 0, "NORTH UP"); scale(g, 552, 206, V.R, V); h.push(["gp-map", X0, 0, 508, 215]); s.ui.map = V; s.ui.zoom = pg; }, knob: function (A, s, pg, d) { pg.r = clamp(pg.r - d, 0, RNG.length - 1); } },
    sub: { tab: function (s, pg) { return [({ info: "APT Info", rwy: "Runways", frq: "Frequencies" })[pg.v], mini(pg.w, 9.5)]; }, hint: function () { return ["roll"]; }, draw: subPage, knob: function (A, s, pg, d) { roll(pg, s, d); } },
    prev: { tab: tab("Preview", null), hint: function () { return ["zoom", ""]; }, draw: function (g, A, s, pg, h) { var V = view({ x: X0, y: 0, w: 508, h: 240, cx: 335, cy: 108, X: pg.w.x, Y: pg.w.y, R: RNG[pg.r], rot: 0 }), st = copy(MAP0); map(g, A, V, { set: st, slot: "prev", fpl: [], route: false }); north(g, 122, 26, 0, "NORTH UP"); scale(g, 552, 206, V.R, V); h.push(["gp-map", X0, 0, 508, 215]); s.ui.map = V; s.ui.zoom = pg; }, knob: function (A, s, pg, d) { pg.r = clamp(pg.r - d, 0, RNG.length - 1); } },
    xpdr: {
      tab: tab("XPDR"), left: function (s, pg) { return [["gp-go~xmenu", "Menu", "menu"], null, pg.txt === undefined ? ["gp-back", "Back", "back"] : ["gp-xcancel", "Cancel", "cancel"]]; },
      right: function (s, pg) { var e = pg.txt !== undefined; return [e ? ["gp-xdel", "Backspace", "bksp"] : null, ["gp-ident", "ID"], e ? ["gp-xent", "Enter", "enter", pg.txt.length < 4] : null]; }, draw: xpdrPage, push: function (A, s, pg) { if (pg.txt !== undefined) act(A, "gp-xent"); }, hint: function (s, pg) { return pg.txt !== undefined ? ["Push ENT"] : null; }
    },
    xmenu: { tab: tab("XPDR Menu", null, 15), draw: function (g, A, s, pg, h) { black(g); key(g, s, h, "gp-xfield", 95, 50, 150, 92, { t: "Data Field", v: s.xf === "alt" ? "PRESS ALT" : "FLT ID", h: 19 }); key(g, s, h, "gp-soon~adsb", 260, 50, 150, 92, { t: "ADS\u2013B Out", h: 20, tog: true }); key(g, s, h, null, 425, 50, 150, 92, { t: "Flight ID", v: A.tail, h: 19, c: WH }); } }
  };
  var LATER = { adsb: ["ADS\u2013B Out", "It stays on: the transponder sends your position for you, in the air and on the ground."] };

  function black(g) { g.fillStyle = BK; g.fillRect(X0, 0, 508, 240); }
  function words(g, t, x, y, z, w, gap, col, al) { var l = "", n = 0; g.font = z + "px " + FONT; t.split(" ").concat([null]).forEach(function (q) { g.font = z + "px " + FONT; if (q === null || (l && g.measureText(l + " " + q).width > w)) { T(g, l, x, y + n++ * gap, z, col, al); l = q || ""; } else l = l ? l + " " + q : q; }); return n; }
  function roll(pg, s, d) { var l = s.ui && s.ui.list; if (l && l.pg === pg) pg.sc = clamp(pg.sc + d * l.row, 0, l.max); }
  function paneKnob(A, s, pg, d) { pg.n = clamp((pg.n || 0) + d, 0, (pg.of || 1) - 1); }
  // A page of keys, more than one pane if they don't fit. l: [words, id, value or true/false, picture, dim]
  function menu(g, s, h, pg, l, across) {
    black(g); var per = across * 2, of = Math.ceil(l.length / per), w = (508 - 14 - (across - 1) * 7) / across, n = pg.n = clamp(pg.n || 0, 0, of - 1); pg.of = of;
    l.slice(n * per, n * per + per).forEach(function (k, i) { var o = { t: k[0], h: 18.5, dim: k[4] }, x = X0 + 7 + (i % across) * (w + 7), y = i < across ? 5 : 109; if (typeof k[2] === "boolean") o.tog = k[2]; else if (k[2]) { o.v = k[2]; o.ty = k[0].indexOf("|") > 0 ? 17 : 24; } if (k[3]) { o.i = I[k[3]]; o.iy = 36; o.ib = 16; } if (o.v && k[0].indexOf("|") > 0) o.t = k[0].replace("|", " "); key(g, s, h, k[1], x, y, w, 98, o); });
    s.ui.pane = pg; if (of > 1) for (var i = 0; i < of; i++) circ(g, 335 + (i - (of - 1) / 2) * 9, 219, 2.6, i === n ? CY : "#9aa1a6");
  }
  function MAPMENU(s) {
    var m = s.map;
    return [["Orientation", "gp-opt~ori", { TRK: "Track Up", HDG: "Heading Up", NORTH: "North Up" }[m.ori]], ["North Up|Above", "gp-opt~above", m.above ? dist(m.above).join(" ") : "Off"], ["Visual|APPR", "gp-opt~vis", m.vis + " NM"], ["Configure|User Fields", "gp-go~fields"], ["Restore|User Fields", "gp-freset"], ["Map Detail", "gp-opt~det", ["Low", "Medium", "High", "Full"][m.det]],
      ["TOPO", "gp-tog~topo", m.topo], ["Terrain", "gp-tog~terr", m.terr], ["Traffic", "gp-soon2~traf", m.traf], ["Range Ring", "gp-tog~ring", m.ring], ["Ahead View", "gp-tog~ahead", m.ahead], ["Track Vector", "gp-opt~vec", m.vec ? m.vec < 60 ? m.vec + " sec" : m.vec / 60 + " min" : "Off"],
      ["Smart|Airspaces", "gp-tog~smart", m.smart], ["Show|Airspaces", "gp-opt~asp", m.asp ? "Below " + m.asp + " FT" : "All"], ["Airways", "gp-opt~awy", { L: "Low", H: "High", A: "All" }[m.awy] || "Off"], ["OBST/Wires", "gp-tog~obst", m.obst], ["TOPO Scale", "gp-tog~scale", m.scale], ["Restore Map|Settings", "gp-mreset"]];
  }
  var OPT = {
    ori: ["Orientation", [["North Up", "NORTH"], ["Track Up", "TRK"], ["Heading Up", "HDG"]]], det: ["Map Detail", [["Low", 0], ["Medium", 1], ["High", 2], ["Full", 3]]], vec: ["Track Vector", [["Off", 0], ["30 sec", 30], ["1 min", 60], ["2 min", 120], ["5 min", 300]]],
    asp: ["Show Airspaces", [["All", 0]].concat([18, 15, 12, 9, 6, 3].map(function (q) { return ["Below|" + q + "000 FT", q * 1000]; }))],
    awy: ["Airways", [["Off", 0], ["Low", "L"], ["High", "H"], ["All", "A"]]], vis: ["Visual Approach", [5, 10, 15, 20, 25].map(function (q) { return [q + " NM", q]; })],
    above: ["North Up Above", [["Off", 0], ["10 NM", 10], ["20 NM", 20], ["50 NM", 50], ["100 NM", 100], ["200 NM", 200]]], fld: ["User Field", ["BRG", "DIS/BRG APT", "DIS", "DIS to Dest", "DTK", "DTK, TRK", "ESA", "ETA", "ETA at Dest", "ETE", "ETE to Dest", "Generic Timer", "GS", "GSL", "MSA", "OAT (static)", "OAT (total)", "Time", "Time to TOD", "TKE", "Trip Timer", "TRK", "VSR", "Wind", "XTK", "OFF"].map(function (q) { return [q, q]; })],
    col: ["Data Field", ["CUM", "DIS", "DTK", "ESA", "ETA", "ETE"].map(function (q) { return [q, q]; })], mode: ["Mode", [["Standby", "STBY"], ["On", "ON"], ["Altitude|Reporting", "AUTO"]]], flt: ["Filter", [["Airport", "A"], ["Intersection", "I"], ["VOR", "V"], ["NDB", "N"], ["User", "U"], ["All", ""]]]
  };
  function popup(g, A, s, h) {
    var p = s.pop, x, y, w, hh, i; h.length = 0; h.push(["gp-popno", 0, 0, W, H]); g.fillStyle = "rgba(0,0,0,.66)"; g.fillRect(0, 0, W, 240);
    if (p.k === "box") { MORE.box(g, s, h, p); return; }
    if (p.k === "say") { panel(g, 128, 12, 414, 192); T(g, p.title, 335, 38, 23, WH, "center", 390); words(g, p.text, 335, 76, 19.5, 380, 25, "#dfe6ec", "center"); if (p.ok) { key(g, s, h, "gp-popno", 160, 142, 160, 54, { t: "Cancel", h: 21 }); key(g, s, h, "gp-yes", 350, 142, 160, 54, { t: "OK", h: 21 }); } else key(g, s, h, "gp-popno", 255, 142, 160, 54, { t: "Close", h: 21 }); return; }
    var o = p.l ? [p.title, p.l] : OPT[p.o], l = o[1], n = l.length, c = n > 18 ? 7 : n > 12 ? 6 : n > 6 ? 4 : n > 4 ? 3 : 2, rows = Math.ceil(n / c), kw = c > 6 ? 82 : c > 4 ? 98 : c === 4 ? 112 : 134, kh = rows > 3 ? 45 : rows > 2 ? 62 : 78; w = c * (kw + 8) + 14; hh = rows * (kh + 7) + 14; x = c > 6 ? 84 : clamp(335 - w / 2, 4, W - w - 4); y = Math.max(4, 107 - hh / 2);
    panel(g, x, y, w, hh); for (i = 0; i < n; i++) { var last = Math.floor(i / c) === rows - 1 ? (c - (n - (rows - 1) * c)) * (kw + 8) / 2 : 0; key(g, s, h, "gp-set~" + i, x + 11 + (i % c) * (kw + 8) + last, y + 11 + Math.floor(i / c) * (kh + 7), kw, kh, { t: l[i][0], h: c > 6 ? 16 : 19, on: l[i][1] === p.v }); }
    rr(g, 255, 214, 160, 30, 5); g.fillStyle = BK; g.fill(); T(g, o[0], 335, 229, 17.5, WH, "center", 150); lkey(g, s, h, 2, "gp-popno", "Back", "back");
  }

  /* the map page */
  function mrange(s) { return s.gnd ? s.rg : s.ra; }
  function zoom(s, d) { var pg = top(s); if (/^(prev|rprev|aprev|hprev|pprev|ter)$/.test(pg.p)) { pg.r = clamp((pg.r === undefined ? pg.r0 : pg.r) + d, 0, RNG.length - 1); if (pg.p === "ter") s.tr = pg.r; return; } if (s.gnd) s.rg = clamp(s.rg + d, 0, RNG.length - 1); else s.ra = clamp(s.ra + d, 0, RNG.length - 1); }
  function mview(A, s) {
    var me = own(A), m = s.map, R = RNG[mrange(s)], up = m.ori === "NORTH" || (m.above && R > m.above + 0.01) , rot = up ? 0 : mod(me.trk, 360), p = s.pan, v; if (p && p.up !== m.ori + up) { p.up = m.ori + up; p.rot = rot; }      // (only you turn the map: Orientation in the Map menu, and North Up Above there. Zooming and dragging never do)
    if (p && (v = GLIDE.step(p)) && s.ui && s.ui.map) { v = shove(s.ui.map, v[0], v[1]); p.X = v[0]; p.Y = v[1]; s.mv = true; }
    return view({ x: X0, y: 0, w: 508, h: 240, cx: 334, cy: p ? 120 : m.ahead ? 192 : 121, X: p ? p.X : me.x, Y: p ? p.Y : me.y, R: R, rot: p ? p.rot : rot, word: (up ? "NORTH" : m.ori) + " UP" });
  }
  // What goes in the corners (p. 119): [value, unit, label]
  function field(A, s, f) {
    var n = nav(A), me = own(A), no = "\u00b0", P = s.fpl, d = P.length ? P[P.length - 1] : n && n.w, v; function e(q, u) { return [q, u, f]; }
    if (f === "DIS") return e(n ? mi(n.dis) : "__._", "NM"); if (MORE.field && (v = MORE.field(A, s, f, n, me))) return v; if (f === "GS") return e(kt(me.gs), "KT"); if (f === "TRK") return e(d3(mag(me.trk)), ""); if (f === "DTK") return e(n ? d3(n.dtk) : "___" + no, ""); if (f === "BRG") return e(n ? d3(n.brg) : "___" + no, "");
    if (f === "GSL") return e(String(Math.round(me.alt / 10) * 10), "FT"); if (f === "XTK") return e(n ? (Math.abs(n.xtk) < 9.995 ? Math.abs(n.xtk).toFixed(2) : Math.abs(n.xtk).toFixed(1)) : "__._", "NM"); if (f === "ETE") return e(n ? took(n.ete) : "__:__", ""); if (f === "ETA") return e(n && isFinite(n.ete) ? clockAt(A, n.ete) : "__:__", clk(A, 0)[1]); if (f === "Time") return e(clockAt(A, 0), clk(A, 0)[1]);
    if (f === "DTK, TRK") return [n ? d3(n.dtk) : "___" + no, "", "DTK"]; if (f === "ESA") return e(esa(A, s), "FT");
    v = total(A, s, n); if (f === "DIS to Dest") return [mi(v), "NM", "DIS Dest"]; if (f === "ETE to Dest") return [me.gs > 5 && v !== null ? took(v / me.gs * 3600) : "__:__", "", "ETE Dest"]; if (f === "ETA at Dest") return [me.gs > 5 && v !== null ? clockAt(A, v / me.gs * 3600) : "__:__", clk(A, 0)[1], "ETA Dest"];
    if (f === "DIS/BRG APT") { v = d ? gc(me, d) : null; return [v ? mi(v.d) : "__._", "NM", d ? d.id : "APT"]; } return ["", "", ""];
  }
  function total(A, s, n) { if (!n) return null; var v = n.dis, i = n.d ? s.fpl.indexOf(n.w) : s.leg; if (n.d && i < 0) return v; for (i++; i < s.fpl.length; i++) v += far(s.fpl, i); return v; }
  function esa(A, s) { var L = leg(A), a, b, m = 0, i; if (!L) return "_____"; a = own(A); b = L.w; for (i = 0; i <= 60; i++) { var x = a.x + (b.x - a.x) * i / 60, y = a.y + (b.y - a.y) * i / 60; [[0, 0], [4, 0], [-4, 0], [0, 4], [0, -4]].forEach(function (q) { m = Math.max(m, height(x + q[0], y + q[1]) || 0); }); } return String(Math.ceil((m + 1000) / 100) * 100); }
  function corner(g, A, s, i) {
    var n = s.fld[i]; if (n === "OFF") return; var f = field(A, s, n), l = i < 2, y = i % 2 ? 128 : 0, x = l ? X0 : 510, w = l ? 102 : 79; if (n === "DTK, TRK" || f[0].length > 5 || f[1] === "FT" || (!l && f[1])) { if (!l) { x = 477; w = 112; } }
    rr(g, l ? x - 8 : x, y ? y : -8, w + 8, y ? 60 + (l ? 0 : 0) : 68, 8); g.fillStyle = "rgba(20,24,18,.62)"; if (y && !l) { rr(g, x, 155, w + 8, 68, 8); } g.fill(); var yy = y && !l ? 154 : y, c = x + w / 2;
    if (n === "DTK, TRK") { T(g, "DTK", c - 26, yy + 12, 18.5, LB, "center", 0, 3); T(g, "TRK", c + 28, yy + 12, 18.5, LB, "center", 0, 3); T(g, f[0], c - 26, yy + 41, 23, WH, "center", 0, 3); T(g, d3(mag(own(A).trk)), c + 28, yy + 41, 23, WH, "center", 0, 3); return; }
    T(g, f[2], c, yy + 12, 18.5, LB, "center", w - 4, 3); var z = 31; while (z > 18 && wide(g, f[0], z) + (f[1] ? wide(g, f[1], z * 0.76) + 4 : 0) > w - 5) z--; N(g, f[0], f[1], c, yy + 42, z, WH, "center", 3.4);
  }
  function mapPage(g, A, s, pg, h) {
    var V = mview(A, s), m = s.map, p = s.pan, e = s.ge; s.ui.map = V; h.push(["gp-map", X0, 0, 508, 215]);
    map(g, A, V, { own: true, sel: p && p.sel[p.i] && p.sel[p.i].k === "S" ? p.sel[p.i] : null, ring: m.ring && !p, route: !e, fpl: e ? e.l : null, more: function () {
      if (e && e.drag) { var L = e.drag, a = e.l[L.i - 1], b = e.l[L.i], q = L.at; [a, b].forEach(function (w) { if (w) { var k = pt(V, w.x, w.y); line(g, k[0], k[1], q[0], q[1], CY, 4.5); } }); }
      if (p && p.ptr) { var c = pt(V, p.ptr[0], p.ptr[1]), w = p.sel[p.i]; if (w && w.k !== "S") { var d = pt(V, w.x, w.y); circ(g, d[0], d[1], 15, null, "#c9ced2", 2.6); } cross(g, c[0], c[1], 1); }
    } });
    if (e) { banner(g, s, e); north(g, X0 + 26, 68, V.rot); scale(g, 552, 206, V.R, V); return; }
    var vk = MORE.visual && MORE.visual(A, s); if (vk && !p) { key(g, s, h, "gp-visual", 82, 155, 112, 59, { t: "Visual", i: MORE.visicon, iy: 22, ib: 12, h: 18 }); }
    if (!p) {
      if (s.fon) for (var i = 0; i < 4; i++) if (!vk || i !== 1) corner(g, A, s, i);
      if (m.scale && !s.pan) toposcale(g);
      north(g, 115, 88, V.rot, V.word); if (!m.ring) scale(g, 552, 146, V.R, V);
      var ov = [m.traf && "a", (m.topo || m.terr) && "t", m.obst && m.det > 1 && V.R <= 10.1 && "o"].filter(Boolean); var ox = vk ? 193 : 133; if (ov.length) { rr(g, ox, 191, ov.length * 26 + 5, 40, 7); g.fillStyle = BK; g.fill(); }      // (what's laid over the map now)
      ov.forEach(function (o, n) { var x = ox + 16 + n * 26; if (o === "o") tower(g, x, 204); else if (o === "t") I.ter(g, x, 204, 0.27); else { poly(g, [[x - 5, 196], [x + 2, 203], [x - 5, 210], [x - 12, 203]], WH); line(g, x + 7, 208, x + 7, 198, WH, 1.6); line(g, x + 7, 198, x + 4, 201.6, WH, 1.4); line(g, x + 7, 198, x + 10, 201.6, WH, 1.4); } });
      return;
    }
    g.fillStyle = BK; g.fillRect(X0, 0, 119, 215); var me = own(A), to = p.ptr ? gc(me, at(p.ptr[0], p.ptr[1])) : null, w = p.sel[p.i], el = w && w.k === "A" ? w.el : p.ptr ? height(p.ptr[0], p.ptr[1]) : null;
    T(g, "Pan Mode", 140, 14, 20, WH, "center"); T(g, to ? d3(mag(to.b)) : "___\u00b0", 86, 37, 17, WH); N(g, to ? mi(to.d) : "__._", "NM", 196, 37, 17, WH, "right"); g.save(); cross(g, 101, 59, 0.5); g.restore(); N(g, el === null ? "____" : String(Math.round(el)), "FT", 196, 59, 17, WH, "right");
    if (w) { key(g, s, h, "gp-winfo", 82, 72, 117, 69); T(g, w.k === "S" ? "Airspace Info" : "Waypoint Info", 140, 84, 15.5, LB, "center", 108); T(g, w.k === "S" ? skyname(w.c) : what(w), 140, 131, 12.5, "#c3cad0", "center", 108); if (w.k === "S") T(g, w.id, 140, 109, 20.5, WH, "center", 104); else { sym(g, w, 100, 109, 10); T(g, w.id, 151, 109, 20.5, WH, "center", 74); } }
    else { key(g, s, h, "gp-mkhere", 82, 72, 117, 69); T(g, "Map Pointer", 140, 85, 15.5, LB, "center", 108); T(g, "Create", 140, 105, 17.5, WH, "center"); T(g, "Waypoint", 140, 125, 17.5, WH, "center"); }
    if (p.sel.length > 1) key(g, s, h, "gp-next", 82, 144, 117, 69, { t: "Next", h: 21 }); else key(g, s, h, "gp-gedit", 82, 144, 117, 69, { t: "Graphical|Edit", h: 20 });
    north(g, 226, 30, V.rot); scale(g, 552, 206, V.R, V);
  }
  function tower(g, x, y) { [[-60, 9], [-90, 10], [-120, 9], [-20, 7], [-160, 7]].forEach(function (q) { line(g, x, y - 4, x + Math.cos(q[0] * RAD) * q[1], y - 4 + Math.sin(q[0] * RAD) * q[1], WH, 1.2); }); line(g, x, y - 5, x - 5, y + 9, WH, 1.3); line(g, x, y - 5, x + 5, y + 9, WH, 1.3); line(g, x - 3, y + 3, x + 3, y + 3, WH, 1.1); }
  function banner(g, s, e) { rr(g, X0 + 2, 2, 504, 41, 5); g.fillStyle = BK; g.fill(); g.strokeStyle = CY; g.lineWidth = 2.4; g.stroke(); I.fpl(g, X0 + 21, 22, 0.42); T(g, "Graphical Flight Plan Mode", X0 + 40, 12, 17, WH); var l = e.l.map(function (w) { return w.id; }); if (l.length > 4) l = [l[0], "\u2026"].concat(l.slice(-3)); T(g, l.join(" \u2192 "), X0 + 40, 32, 17, WH, "left", 455); }
  function toposcale(g) {
    var y, i, S1 = [[-500, "\u2013500"], [0, "0"], [500, "500"], [2000, "2\u2070"], [6000, "6\u2070"], [10500, "10\u2075"], [15000, "15\u2070"], [25000, "25\u2070"]], b = [-800, -560, -330, -160, 0, 240, 430, 600, 1000, 1700, 2200, 3700, 5000, 6750, 8000, 10000, 13000, 13300, 16000, 19000, 21500, 26000, 28000, 32000]; g.save(); rr(g, X0 + 1, 1, 48, 210, 6); g.clip(); for (i = 0; i < 26; i++) { var c = hue(b[Math.min(23, i)]); g.fillStyle = "rgb(" + c.map(Math.round).join() + ")"; g.fillRect(X0, 203 - i * 8, 50, 8.4); } g.restore(); rr(g, X0 + 1, 1, 48, 210, 6); g.strokeStyle = "#8d9296"; g.lineWidth = 1.6; g.stroke();
    S1.forEach(function (q, n) { y = 190 - n * 24; line(g, X0 + 2, y, X0 + 48, y, BK, 1); var t = q[1], k = Math.floor(q[0] / 1000); if (q[0] < 2000) T(g, t, X0 + 25, y, 14.5, WH, "center", 0, 2.6); else { T(g, String(k), X0 + 30, y, 14.5, WH, "right", 0, 2.6); T(g, String(Math.round(q[0] % 1000 / 100)), X0 + 31, y - 2.6, 10.5, WH, "left", 0, 2.6); } });
  }
  function objects(A, s, V, u, v) {                                              // what's under your finger, closest first
    var l = [], z = back2(V, u, v), z0 = 18 / V.k; function put(w) { var b = w.base || w; if (/[CR]/.test(b.k) || l.some(function (q) { return (q[0].base || q[0]) === b; }) || !(shown(b, V, s.map) || s.fpl.indexOf(w) >= 0)) return; var p = pt(V, w.x, w.y), d = Math.hypot(p[0] - u, p[1] - v); if (d < 17) l.push([w, d]); } s.fpl.forEach(put); s.usr.forEach(put); each([z[0] - z0 / V.e, z[1] - z0, z[0] + z0 / V.e, z[1] + z0], null, put);
    l.sort(function (a, b) { return a[1] - b[1]; }); if (s.map.rg && s.map.awy && !s.ge && MORE.touchway) l = l.concat(MORE.touchway(V, s.map, u, v)); if (!s.ge) { var e = back2(V, u, v); airs().forEach(function (o) { if (airshown(o, V, s.map) && seen(V, o.b)) { var d = rim(o, e[0], e[1], V.e) * V.k; if (d < 11) l.push([o, d]); } }); }      // (an airspace: near its edge)
    return l.map(function (q) { return q[0]; });
  }
  function mapTap(A, s, pg, u, v) {
    var V = s.ui.map, q = back2(V, u, v), l = objects(A, s, V, u, v);
    if (s.ge) { if (s.ge.ask) { s.ge.ask = null; return; } if (l.length && l[0].k !== "C") { var e0 = s.ge.l.findIndex(function (w) { return w.grp && w.grp.t === "A"; }); gadd(s, l[0], e0 < 0 ? s.ge.l.length : e0); } return; }
    if (!s.pan) s.pan = { X: V.X, Y: V.Y, rot: V.rot, sel: [], i: 0 };
    if (V.cy !== 120) { s.pan.Y += 0; var z = back2(V, 334, 120); s.pan.X = z[0]; s.pan.Y = z[1]; }
    s.pan.ptr = l.length && l[0].k !== "S" ? [l[0].x, l[0].y] : q; s.pan.sel = l; s.pan.i = 0;
  }
  function gadd(s, w, i) { var e = s.ge; if (e.l[i - 1] === w || e.l[i] === w) return; e.undo.push(e.l.slice()); if (e.undo.length > 9) e.undo.shift(); e.l = e.l.slice(); e.l.splice(i, 0, w); }
  function gleg(s, V, u, v) { var e = s.ge, best = null, d = 15; for (var i = 1; i < e.l.length; i++) { if (e.l[i].grp && e.l[i].grp === e.l[i - 1].grp) continue; var a = pt(V, e.l[i - 1].x, e.l[i - 1].y), b = pt(V, e.l[i].x, e.l[i].y), dx = b[0] - a[0], dy = b[1] - a[1], t = clamp(((u - a[0]) * dx + (v - a[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1), q = Math.hypot(a[0] + t * dx - u, a[1] + t * dy - v); if (q < d) { d = q; best = { i: i, at: [u, v], end: t < 0.06 && !e.l[i - 1].grp ? i - 1 : t > 0.94 && !e.l[i].grp ? i : -1 }; } } return best; }

  /* Direct To (p. 159) */
  function dtoPage(g, A, s, pg, h) {
    black(g); g.fillStyle = "#121417"; g.fillRect(X0, 0, 20, 214); panel(g, 99, -6, 500, 222); g.fillStyle = "#0a0f13"; g.fillRect(589, 0, 12, 216);
    [["wpt", "Waypoint"], ["fpl", "FPL"], ["nrst", "NRST APT"]].forEach(function (t, i) {
      var y = [4, 73, 142][i], on = (pg.tab || "wpt") === t[0], hh = 66; g.beginPath(); g.moveTo(206, y); g.lineTo(113, y); g.quadraticCurveTo(107, y, 107, y + 7); g.lineTo(107, y + hh - 7); g.quadraticCurveTo(107, y + hh, 113, y + hh); g.lineTo(206, y + hh); g.closePath(); g.fillStyle = on ? "#dcf1fd" : grad(g, y, y + hh, ["#a9c1e2", "#8099c4", "#7089b6"]); g.fill(); g.strokeStyle = "#0b1522"; g.lineWidth = 1.6; g.stroke();
      I[t[0]](g, 154, y + 25, 0.72); T(g, t[1], 154, y + 54, 16.5, "#0a0f16", "center", 88); h.push(["gp-dtab~" + t[0], 107, y, 94, hh]);
    });
    rr(g, 203, 5, 384, 204, 9); g.fillStyle = BK; g.fill(); g.strokeStyle = "#dcf1fd"; g.lineWidth = 4.4; g.stroke();
    if ((pg.tab || "wpt") !== "wpt") {
      var me = own(A), l = pg.tab === "fpl" ? stops(s).map(function (w) { var q = gc(me, w); return { w: w, d: q.d, b: q.b }; }) : nearApt(A);
      if (!l.length) { T(g, "No flight plan waypoints", 395, 107, 21, WH, "center"); return; }
      list(g, s, h, pg, 208, 9, 368, 196, 67, l.length, function (i, y, q) { wrow(g, A, s, q, "gp-dpick~" + i, l[i], 208, y, 368); }); return;
    }
    var w = pg.w; if (w) wkey(g, s, h, "gp-dkey", w, 211, 13, 367, 60, CY, true); else key(g, s, h, "gp-dkey", 211, 13, 367, 60, { t: "Select Waypoint", h: 24, c: WH });
    var o = w ? gc(own(A), w) : null; if (w) place(g, w, 219, 94, 235);
    T(g, "Bearing:", 212, 162, 20, LB); T(g, "Distance:", 212, 190, 20, LB); if (o) arrow(g, 372, 162, o.b - own(A).trk); T(g, o ? d3(mag(o.b)) : "___\u00b0", 452, 162, 22, WH, "right"); N(g, o ? mi(o.d) : "__._", "NM", 452, 190, 22, WH, "right");
    key(g, s, h, "gp-crs", 472, 78, 106, 58, { t: "Course To", v: o ? d3(pg.crs === undefined ? mag(o.b) : mag(pg.crs, w)) : "___\u00b0", h: 18, ty: 14, vy: 39, vh: 22, dim: !w }); key(g, s, h, "gp-dhold", 472, 141, 106, 58, { t: "Hold", v: pg.h ? d3(hcrs(pg.h, 180)) : "___\u00b0", h: 18, ty: 14, vy: 39, vh: 22, dim: !w });
  }
  function place(g, w, x, y, max) {                                              // where it is, in two lines
    if (w.k === "M") { T(g, ll(w.la, "N", "S", 2), x, y, 20, WH, "left", max); T(g, ll(w.lo, "E", "W", 3), x, y + 25, 20, WH, "left", max); return; }
    T(g, w.k === "A" ? (w.city ? w.city + "," : "") : w.city ? w.city + ", " + w.st : region(w), x, y, 20, WH, "left", max); if (w.k === "A" || w.city) T(g, (w.k === "A" ? w.st + " " : "") + region(w), x, y + 25, 20, WH, "left", max);
  }

  /* typing: letters for a waypoint (FastFind, p. 169), or a name to search for */
  var SETS = ["ABCDEFGHIJKLM", "NOPQRSTUVWXYZ", "1234567890"];
  var ONLY = { A: function (w) { return w.k === "A"; }, V: function (w) { return w.k === "V"; }, N: function (w) { return w.k === "N"; }, I: function (w) { return w.k === "I" && type(w) !== "Q"; }, R: function (w) { return type(w) === "Q"; }, U: function (w) { return w.k === "U"; } };
  function hunt(A, pg) { return guess(A, pg.txt, ONLY[pg.only]); }
  function kbPage(g, A, s, pg, h) {
    g.fillStyle = BK; g.fillRect(X0, 0, W - X0, 240); var u = pg.use2 ? null : hunt(A, pg), n = pg.set || 0, i, x, y, t = pg.txt, name = pg.use2;
    g.fillStyle = "#6a6a6a"; g.fillRect(88, 8, 312, 36); var z = 27, x0 = 94; h.push([u ? "gp-enter" : "ref-gps", 84, 4, 320, 64]);
    var a = wide(g, t, z), c = u && u.id.length > t.length ? u.id[t.length] : "_", cw = Math.max(14, wide(g, c, z)); T(g, t, x0, 27, z, WH); g.fillStyle = CY; g.fillRect(x0 + a, 11, cw + 2, 30); T(g, c === "_" ? "" : c, x0 + a + 1, 27, z, BK); if (u && u.id.length > t.length + 1) T(g, u.id.slice(t.length + 1), x0 + a + cw + 2, 27, z, CY);
    if (u) { sym(g, u, 384, 26, 11); T(g, under(u), 91, 57, 19, WH, "left", 300); var same = BY[u.id]; if (same && same.length > 1 && t === u.id) T(g, "Duplicate found", 398, 57, 15, "#ffff00", "right"); }
    else T(g, pg.label ? pg.label : name ? name === "name" ? "Search Facility Name" : "Search City Name" : t ? "No matches found" : pg.only === "U" ? "User waypoint" : "Waypoint identifier", 91, 57, 19, WH, "left", 300);
    key(g, s, h, "gp-kdel", 409, 2, 156, 68, { t: "Backspace", h: 18.5, i: null }); g.globalAlpha = 1; hidden(g, 409, 2, 156, 68, "Backspace", s.down === "gp-kdel");
    [["a\u2013m", 571, 2, 0], ["n\u2013z", 652, 2, 1], ["123", 652, 73, 2]].forEach(function (k) { key(g, s, h, n === k[3] ? null : "gp-kset~" + k[3], k[1], k[2], 78, k[2] > 9 ? 69 : 68, { t: k[0], h: 21, dim: n === k[3], c: WH }); });
    for (i = 0; i < SETS[n].length; i++) { x = 84 + (i % 7) * 81.2; y = i < 7 ? 73 : 145; key(g, s, h, "gp-k~" + SETS[n][i], x, y, 78, 69, { t: pg.label && !pg.up ? SETS[n][i].toLowerCase() : SETS[n][i], h: 31 }); }
    if (name && n === 2) key(g, s, h, "gp-k~_", 327, 145, 240, 69, { t: "Space", h: 20 });
    var ok = u || (name && t.trim().length > (pg.label ? 0 : 1)); key(g, s, h, "gp-enter", 572, 145, 158, 69, { dim: !ok }); g.globalAlpha = ok ? 1 : 0.33; T(g, "Enter", 651, 164, 19, LB, "center"); I.enter(g, 651, 188); g.globalAlpha = 1;
    [0, 1, 2].forEach(function (q) { circ(g, 324 + q * 11, 227, 3.4, q === n ? CY : "#c9ced2"); });
  }
  function hidden(g, x, y, w, hh, t, on) { face(g, x, y, w, hh, on); T(g, t, x + w / 2, y + 24, 18.5, LB, "center"); I.bksp(g, x + w / 2, y + 47); }
  var WHEEL = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  function spin(A, s, pg, d, outer) {                                            // the knob: the big one moves along, the small one turns the letter
    if (outer) { if (d > 0) { var u = hunt(A, pg); if (pg.txt.length < 6) pg.txt += u && u.id[pg.txt.length] || "A"; } else pg.txt = pg.txt.slice(0, -1); return; }
    var t = pg.txt || ""; if (!t) { pg.txt = d > 0 ? "A" : "9"; return; } pg.txt = t.slice(0, -1) + WHEEL[mod(WHEEL.indexOf(t.slice(-1)) + d, 36)];
  }

  /* Find: the search tabs (p. 170) */
  var FT6 = [["rec", "Recent"], ["nrst", "Nearest|Airports"], ["fpl", "Flight Plan"], ["usr", "User"], ["name", "Search by|Name"], ["city", "Search by|City"]];
  function found(A, s, pg) {
    var me = own(A), t = pg.tab || "rec", l; function put(w) { var q = gc(me, w); return { w: w, d: q.d, b: q.b }; }
    if (t === "nrst") return pg.flt === "" ? nearest(A, "all", function (w) { return w.k !== "A" || w.kind === 0; }) : !pg.flt || pg.flt === "A" ? nearApt(A) : nearest(A, pg.flt, ONLY[pg.flt]);
    if (t === "name" || t === "city") { var q = (pg.q || "").trim(); if (!q) return []; if (pg.memo === t + q) return pg.hit; l = ALL.filter(function (w) { var v = t === "name" ? w.name : w.city; return v && v.toUpperCase().indexOf(q) >= 0; }).map(put).sort(function (a, b) { return a.d - b.d; }).slice(0, 25); pg.memo = t + q; pg.hit = l; return l; }
    return (t === "rec" ? s.rec : t === "fpl" ? stops(s) : s.usr).filter(function (w) { return !pg.only || w.k === pg.only; }).map(put);
  }
  function findPage(g, A, s, pg, h) {
    g.fillStyle = "#2c5688"; g.fillRect(X0, 0, W - X0, 215); black2(g); var t = pg.tab || "rec";
    FT6.forEach(function (k, i) { var r = i > 2, y = [1, 72, 143][i % 3], x = r ? 633 : 82, w = r ? 98 : 103, on = t === k[0]; g.beginPath(); if (r) { g.moveTo(x, y); g.lineTo(x + w - 6, y); g.quadraticCurveTo(x + w, y, x + w, y + 6); g.lineTo(x + w, y + 63); g.quadraticCurveTo(x + w, y + 70, x + w - 6, y + 70); g.lineTo(x, y + 70); } else { g.moveTo(x + w, y); g.lineTo(x + 6, y); g.quadraticCurveTo(x, y, x, y + 6); g.lineTo(x, y + 63); g.quadraticCurveTo(x, y + 70, x + 6, y + 70); g.lineTo(x + w, y + 70); } g.closePath(); g.fillStyle = on ? "#dcf1fd" : grad(g, y, y + 70, ["#a9c1e2", "#8099c4", "#7089b6"]); g.fill(); g.strokeStyle = "#17355c"; g.lineWidth = 1.4; g.stroke(); k[1].split("|").forEach(function (q, n, l) { T(g, q, x + w / 2, y + 36 + (n - (l.length - 1) / 2) * 19, 16.5, "#0a0f16", "center", w - 8); }); h.push(["gp-ftab~" + k[0], x, y, w, 70]); });
    rr(g, 185, 3, 449, 209, 10); g.fillStyle = BK; g.fill(); g.strokeStyle = "#dcf1fd"; g.lineWidth = 4.4; g.stroke();
    var l = found(A, s, pg), y0 = 8, hh = 199, q = t === "name" || t === "city"; s.ui.found = l;
    if (q) { key(g, s, h, "gp-fq", 216, 9, 384, 62, { t: t === "name" ? "Search Facility Name" : "Search City Name", v: pg.q || "______", h: 19, vh: 23, ty: 17, vy: 42 }); y0 = 75; hh = 132; }
    if (!l.length) { T(g, q ? pg.q ? "No matches found" : "" : t === "rec" ? "No recent waypoints" : t === "fpl" ? "No flight plan waypoints" : t === "usr" ? "No user waypoints" : "None within 200 NM", 409, q ? 140 : 107, 20, WH, "center"); return; }
    list(g, s, h, pg, 191, y0, 428, hh, 67, l.length, function (i, y, m) { wrow(g, A, s, m, "gp-fpick~" + i, l[i], 191, y, 428); });
  }
  function black2(g) { g.fillStyle = "#07090b"; g.fillRect(255, 215, 160, 25); }

  /* numbers (p. 27): n digits, typed from the left; dp: how many of them stand after the point; u: the unit */
  var NF = {
    crs: { k: "crs", n: 3, step: 1 }, ft: { k: "num", n: 5, u: "FT", step: 100, pm: true }, len: { k: "num", n: 5, u: "FT", step: 100 }, fpm: { k: "num", n: 4, u: "FPM", step: 100 }, nm0: { k: "num", n: 2, u: "NM", step: 1 }, chan: { k: "num", n: 5, u: "", step: 1 }, nm1: { k: "num", n: 3, dp: 1, u: "NM", step: 1 },
    gal: { k: "num", n: 4, dp: 1, u: "GAL", step: 1 }, gph: { k: "num", n: 3, dp: 1, u: "GAL/HR", step: 0.1 }, kt: { k: "num", n: 3, u: "KT", step: 1 }, deg: { k: "num", n: 3, u: "\u00b0C", step: 1, pm: true }, var: { k: "num", n: 3, u: "\u00b0", step: 1, pm: true }, baro: { k: "num", n: 4, dp: 2, u: "IN", step: 0.01 },
    "m:s": { k: ":", n: 4, step: 10 }, "h:m": { k: ":", n: 4, step: 60 }, off: { k: ":", n: 4, step: 1800, pm: true }, "h:m:s": { k: ":", n: 6, step: 60 }, date: { k: "d", n: 6, step: 1 }
  };
  // Opens the page for a number. was: what it is now. done gets the new one; check: words when it won't do
  function ask(s, title, f, was, done, check, unit) {
    var F = copy(NF[f]), t = "", v = Math.abs(was || 0); F.f = f; if (unit) F.u = unit; if (F.u === "NM" && UN.sm) F.u = "SM"; if (F.u === "KT" && UN.sm) F.u = "MPH";
    if (F.k === "crs") t = ("00" + v).slice(-3); else if (F.k === "num") t = String(Math.round(v * Math.pow(10, F.dp || 0))); else if (F.k === ":") { var a = f === "h:m" || f === "off" ? [v / 3600, v / 60 % 60] : f === "m:s" ? [v / 60, v % 60] : [v / 3600, v / 60 % 60, v % 60]; t = a.map(function (q) { return ("0" + Math.floor(q + 1e-9)).slice(-2); }).join(""); } else t = was;
    go(s, "num", { title: title, f: F, txt: t, neg: was < 0, fresh: true, done: done, check: check });
  }
  function numVal(pg) {                                                          // the number that's typed, or null
    var F = pg.f, t = pg.txt, v; if (!t) return null; if (F.k === "crs") { v = +t; return v > 360 ? NaN : v || 360; } if (F.k === "num") return (pg.neg ? -1 : 1) * +t / Math.pow(10, F.dp || 0);
    t = (t + "000000").slice(0, F.n); if (F.k === "d") return t; v = t.match(/../g).map(Number); if (v[v.length - 1] > 59 || (v.length > 2 && v[1] > 59) || (F.f === "h:m" && v[0] > 23) || (F.f === "off" && v[0] > 14)) return NaN; return F.f === "h:m" || F.f === "off" ? (v[0] * 3600 + v[1] * 60) * (pg.neg ? -1 : 1) : F.f === "m:s" ? v[0] * 60 + v[1] : v[0] * 3600 + v[1] * 60 + v[2];
  }
  function turn(pg, d) {                                                         // the knob: a little more, a little less
    var F = pg.f, v = numVal(pg), t; if (v !== v || F.k === "d") return; pg.fresh = true; if (F.k === "crs") { pg.txt = ("00" + (mod((v || 360) + d - 1, 360) + 1)).slice(-3); return; }
    v = (v || 0) + d * F.step; if (F.k === ":") { if (F.f === "off") { v = clamp(v, -50400, 50400); pg.neg = v < 0; v = Math.abs(v); } v = F.f === "h:m" ? mod(v, 86400) : Math.max(0, v); t = F.f === "h:m" || F.f === "off" ? [v / 3600, v / 60 % 60] : F.f === "m:s" ? [v / 60, v % 60] : [v / 3600, v / 60 % 60, v % 60]; pg.txt = t.map(function (q) { return ("0" + Math.floor(q + 1e-9)).slice(-2); }).join("").slice(0, F.n); return; }
    if (!F.pm) v = Math.max(0, v); t = String(Math.round(Math.abs(v) * Math.pow(10, F.dp || 0))); if (t.length <= F.n) { pg.txt = t; pg.neg = v < 0; }
  }
  function numPage(g, A, s, pg, h) {
    var F = pg.f, t = pg.txt, lead = "", v = t, u = F.u || "", z = 28, i; black(g); T(g, pg.title, 335, 16, 23, WH, "center", 480); g.fillStyle = "#666"; g.fillRect(101, 32, 466, 36);
    if (F.k === "crs") { v = ("___" + t).slice(-3) + "\u00b0"; if (UN.nav !== "M") v += UN.nav; } else if (F.k === "num") { lead = "00000".slice(0, Math.max(0, F.n - t.length)); if (F.dp) { var q = lead + t, cut = q.length - F.dp; i = lead.length; q = q.slice(0, cut) + "." + q.slice(cut); if (i > cut) i++; lead = q.slice(0, i); v = q.slice(i); } }
    else { t = (t + "______").slice(0, F.n); v = t.match(/../g).join(F.k === "d" ? "\u2013" : ":"); if (F.k === "d") u = "MM\u2013DD\u2013YY"; else if (F.f === "h:m") u = pg.u || "UTC"; else if (F.f === "off") u = "UTC"; }
    if (F.pm) { v = v || ""; T(g, pg.neg ? "\u2013" : "+", 126, 50, z, CY, "center"); }
    var a = wide(g, lead, z), b = wide(g, v, z), c = u ? wide(g, u, 20) + 6 : 0, x = 335 - (a + b + c) / 2; T(g, lead, x, 50, z, "#0b7d80"); T(g, v, x + a, 50, z, CY); if (u) T(g, u, x + a + b + 6, 53, 20, CY);
    "1234567890".split("").forEach(function (c, i) { var x = 166 + (i % 5) * 84, y = i < 5 ? 106 : 178; face(g, x - 36, y - 35, 72, 70, s.down === "gp-n~" + c, 36); T(g, c, x, y, 31, LB, "center"); h.push(["gp-n~" + c, x - 38, y - 36, 76, 72]); });
  }

  /* the flight plan (p. 140) */
  function fplCol(A, s, i, c) {
    var n = nav(A), w = s.fpl[i], a = s.fpl[i - 1], cur = !s.dto && s.leg === i && !!n, me = own(A), dt = s.dto && s.dto.w === w; if (!i && !dt && !cur) return ["", ""]; var past = s.dto ? s.fpl.indexOf(s.dto.w) > i : s.leg > i, d = dt || cur ? n.dis : a ? far(s.fpl, i) : 0, k, cum = null;
    if (c === "DTK") return [w.L && w.L.h ? "___\u00b0" : dt || cur ? d3(n.dtk) : a ? d3(w.L && MORE.dtk ? MORE.dtk(s.fpl, i) : mag(gc(a, w).b, a)) : "", ""]; if (c === "DIS") return [mi(d), "NM"];
    if (c === "ESA") { var m = 0; if (dt || !a) a = me; for (k = 0; k <= 40; k++) m = Math.max(m, height(a.x + (w.x - a.x) * k / 40, a.y + (w.y - a.y) * k / 40) || 0); return [String(Math.ceil((m + 1000) / 100) * 100), "FT"]; }
    var on = s.dto ? s.fpl.indexOf(s.dto.w) : s.leg; if (!past && (on > 0 || s.dto && !on) && n) { cum = n.dis; for (k = on + 1; k <= i; k++) cum += far(s.fpl, k); } else if (!past && !n) { cum = 0; for (k = 1; k <= i; k++) cum += far(s.fpl, k); }
    if (c === "CUM") return [mi(cum), "NM"]; if (c === "ETE") return [me.gs > 5 && !past ? took(d / me.gs * 3600) : "__:__", ""]; return [me.gs > 5 && cum !== null ? clockAt(A, cum / me.gs * 3600) : "__:__", ""];
  }
  var WAY8 = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  function hcrs(h, d) { return h.mc && UN.nav === "M" ? Math.round(mod(h.mc + d, 360)) || 360 : mag(h.crs + d, h.w); }      // a hold's course as shown: the published one, if it has one
  function holdWord(h) { return "Hold " + WAY8[Math.round(mod((h.mc || h.crs - vary(h.w)) + 180, 360) / 45) % 8]; }
  function fplPage(g, A, s, pg, h) {
    black(g); var P = s.fpl, on = s.dto ? P.indexOf(s.dto.w) : s.leg, R = [], hot = -1, was = -1; if (!P.length) { T(g, "No active flight plan", 335, 60, 21, WH, "center"); key(g, s, h, "gp-ins~0", 95, 110, 480, 64, { t: "Add Waypoint", h: 23 }); return; }
    P.forEach(function (w, i) { var q = holdAt(s, w), hd = MORE.head && MORE.head(s, i, on); if (hd) R.push({ g: hd }); if (MORE.gone && MORE.gone(s, i, on)) return; if (i === on - 1) was = R.length; if (i === on && (on > 0 || s.dto || s.vtf)) hot = R.length; R.push({ i: i, w: w }); if (q) { if (i === on && s.ho) { hot = R.length; was = -1; } R.push({ i: i, w: w, h: q }); } });
    if (pg.sc === undefined && hot > 1) pg.sc = (was >= 0 ? was : hot - 1) * 71;      // (it opens where you are)
    list(g, s, h, pg, X0 + 1, 0, 499, 214, 71, R.length + 1, function (r, y, m) {
      if (r === R.length) { key(g, s, m, "gp-ins~" + P.length, 91, y + 2, 487, 66, { t: "Add Waypoint", h: 23 }); return; }
      if (R[r].g) { MORE.header(g, s, m, R[r].g, y); return; } var i = R[r].i, w = P[i], q = R[r].h, act1 = r === hot, side = s.ptk && !s.dto && !q && i >= s.leg - 1;
      if (q) { key(g, s, m, "gp-holdopt~" + i, 91, y + 1, 194, 68); oval(g, 112, y + 24, q.turn, act1 ? MG : WH); T(g, holdWord(q), 132, y + 23, 23, act1 ? MG : CY); T(g, (q.turn > 0 ? "Right" : "Left") + " turns", 99, y + 50, 17.5, WH); } else if (w.L || w.grp) MORE.row(g, s, m, i, w, y, act1); else wkey(g, s, m, "gp-wopt~" + i, w, 91, y + 1, 194, 68, act1 ? MG : CY); if (side) T(g, "-p", 254, y + 22, 20, act1 ? MG : WH, "right");
      rr(g, 287, y + 1, 291, 68, 6); g.fillStyle = "#030404"; g.fill(); g.strokeStyle = "#3a4045"; g.lineWidth = 1.3; g.stroke();
      s.cols.forEach(function (c, n) { var x = 336 + n * 97, v = q ? c === "DTK" ? [d3(hcrs(q, 0)), ""] : c === "DIS" ? q.type === "T" ? [took(q.time), ""] : [mi(q.dis), "NM"] : ["", ""] : fplCol(A, s, i, c); if (n) line(g, x - 48, y + 6, x - 48, y + 64, "#4b5156", 1.2); if (q && !v[0]) return; T(g, q && c === "DIS" && q.type === "T" ? "TIME" : c, x, y + 14, 16.5, LB, "center"); if (v[0]) { var z = 24; while (z > 14 && wide(g, v[0], z) + (v[1] ? wide(g, v[1], z * 0.72) + 3 : 0) > 90) z--; N(g, v[0], v[1], x, y + 46, z, act1 ? MG : WH, "center", 0, 0.72); } });
    });
    if (hot >= 0) { g.save(); g.beginPath(); g.rect(X0, 0, 508, 214); g.clip(); var y1 = hot * 71 - pg.sc + 24, y0 = s.dto || was < 0 ? y1 : was * 71 - pg.sc + 24; g.strokeStyle = MG; g.lineWidth = 3.4; g.lineJoin = "round"; g.beginPath(); if (y0 !== y1) { g.moveTo(92, y0); g.lineTo(84.5, y0); g.lineTo(84.5, y1); } g.lineTo(84, y1); g.lineTo(89, y1); g.stroke(); poly(g, [[86, y1 - 6], [95, y1], [86, y1 + 6]], MG); g.restore(); }
  }
  function catPage(g, A, s, pg, h) {
    black(g); if (!s.cat.length) { T(g, "No flight plans stored", 335, 80, 21, WH, "center"); T(g, "Flight Plan > Menu > Store keeps the active one here.", 335, 112, 16.5, LB, "center", 480); return; }
    list(g, s, h, pg, X0 + 5, 0, 494, 214, 71, s.cat.length, function (i, y, m) { var l = s.cat[i], a = l[0], b = l[l.length - 1], d = 0, k; for (k = 1; k < l.length; k++) d += gc(l[k - 1], l[k]).d; key(g, s, m, "gp-cat~" + i, 88, y + 1, 356, 68); T(g, a.id, 97, y + 23, 25, WH); sym(g, a, 200, y + 23, 11); T(g, "\u2192", 224, y + 23, 22, WH, "center"); T(g, b.id, 240, y + 23, 25, WH); sym(g, b, 424, y + 23, 11); T(g, a.id + " / " + b.id, 97, y + 51, 17, WH); T(g, "DIS", 512, y + 16, 16.5, LB, "center"); N(g, mi(d), "NM", 512, y + 46, 23, WH, "center"); });
  }
  function routePage(g, A, s, pg, h) {
    var l = pg.l || s.fpl, x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; l.forEach(function (w) { x0 = Math.min(x0, w.x); x1 = Math.max(x1, w.x); y0 = Math.min(y0, w.y); y1 = Math.max(y1, w.y); });
    if (pg.r0 === undefined) { var need = Math.max((x1 - x0) / 270, (y1 - y0) / 135, 0.002) * 116; pg.r0 = 0; while (pg.r0 < RNG.length - 1 && RNG[pg.r0] < need) pg.r0++; }
    var V = view({ x: 263, y: 0, w: 326, h: 240, cx: 420, cy: 118, X: (x0 + x1) / 2, Y: (y0 + y1) / 2, R: RNG[pg.r === undefined ? pg.r0 : pg.r], rot: 0 }); black(g); map(g, A, V, { set: copy(MAP0), slot: "route", fpl: l }); north(g, 290, 28, 0); scale(g, 552, 206, V.R, V); h.push(["gp-map", 263, 0, 326, 215]); s.ui.map = V; s.ui.zoom = pg;
    list(g, s, h, pg, X0 + 3, 2, 170, pg.l ? 138 : 210, 27, l.length, function (i, y) { rr(g, 85, y + 1, 167, 25, 5); g.fillStyle = "#050607"; g.fill(); g.strokeStyle = "#565d63"; g.lineWidth = 1.3; g.stroke(); T(g, l[i].id, 92, y + 13.5, 18, WH); sym(g, l[i], 239, y + 13.5, 9.5); });
    if (pg.l) key(g, s, h, "gp-cact", 85, 145, 170, 66, { t: "ACTV", h: 22 });
  }

  /* the nearest ones (p. 179) */
  var NEAR = { apt: ["Nearest APT"], int: ["Nearest INT", "I"], vor: ["Nearest VOR", "V"], ndb: ["Nearest NDB", "N"], usr: ["Nearest User WPT", "U"], vrp: ["Nearest VRP", "R", "None within 200 NM"], asp: ["Nearest Airspace"], ctr: ["Nearest ARTCC"], fss: ["Nearest FSS"], wx: ["Nearest WX FREQ"] };
  function nearList(A, pg) {
    if (pg.w === "apt") return nearApt(A); if (pg.w === "wx") return nearest(A, "wx", function (w) { return w.k === "A" && w.fq.some(function (q) { return /^A[TWS]/.test(q[0]) && q[0] !== "Approach"; }); });
    return NEAR[pg.w][1] ? nearest(A, NEAR[pg.w][1], ONLY[NEAR[pg.w][1]]) : [];
  }
  // The radios of the centers and flight service (the closest five), and the airspace round you (the closest twenty)
  function nearRad(A, w) { var me = own(A); return (D[w] || []).map(function (r) { var o = { la: r[1] / 1e5, lo: r[2] / 1e5 }, q = gc(me, o); return { n: r[0], f: r[4].map(function (v) { return v.length ? (v[0] / 1000).toFixed(3) + (v[1] ? " RX" : "") : (v / 1000).toFixed(3); }), d: q.d, b: q.b }; }).sort(function (a, b) { return a.d - b.d; }).slice(0, 5); }
  function nearAir(A) { var me = own(A); return airs().filter(function (o) { return o.b[0] < me.x + 210 && o.b[2] > me.x - 210 && o.b[1] < me.y + 205 && o.b[3] > me.y - 205; }).map(function (o) { var i = within(o, me.x, me.y); return { o: o, d: i ? 0 : rim(o, me.x, me.y), v: Math.max(0, o.lo - A.elev, A.elev - o.hi) }; }).filter(function (e) { return e.d < 200; }).sort(function (a, b) { return a.d - b.d || a.v - b.v; }).slice(0, 20); }
  function cell(g, x, y, w) { rr(g, x, y + 1, w, 68, 6); g.fillStyle = "#030404"; g.fill(); g.strokeStyle = "#3a4045"; g.lineWidth = 1.3; g.stroke(); }
  function airPage(g, A, s, pg, h) {                                              // (p. 128)
    var o = pg.o; stone(g); T(g, o.id + (/[BC]/.test(o.c) ? "" : o.c === "D" ? "" : ""), 101, 27, 23, WH, "left", 370); line(g, 101, 50, 448, 50, "#7c8187", 1.2); airsym(g, o.c, 511, 31, 25);
    T(g, o.who || { M: "MILITARY OPERATIONS AREA", R: "RESTRICTED AREA", P: "PROHIBITED AREA" }[o.c] || "", 101, 75, 22, WH, "left", 460); var x = 101; T(g, "MAX ALT:", x, 103, 18, LB); x += wide(g, "MAX ALT:", 18) + 4; x += N(g, String(o.hi), "FT", x, 103, 22, WH) + 6; T(g, "MSL", x, 103, 22, WH);
    x = 345; T(g, "MIN ALT:", x, 103, 18, LB); x += wide(g, "MIN ALT:", 18) + 4; if (o.lo) { x += N(g, String(o.lo), "FT", x, 103, 22, WH) + 6; T(g, "MSL", x, 103, 22, WH); } else T(g, "SFC", x, 103, 22, WH);
    line(g, 101, 121, 578, 121, "#7c8187", 1.2); T(g, "Proximity", 194, 146, 19, LB, "center"); var q = proximity(A, o); if (q[1]) N(g, q[0], q[1], 194, 182, 22, WH, "center"); else T(g, q[0], 194, 182, 22, WH, "center");
    key(g, s, h, "gp-aspfrq", 308, 131, 124, 80, { t: "Frequencies", i: I.freq, iy: 30, h: 18.5, ib: 14, dim: !BY[o.ctr] }); key(g, s, h, "gp-aspprev", 448, 131, 124, 80, { t: "Preview", i: I.prev, iy: 30, h: 18.5, ib: 14 });
  }
  function nearPage(g, A, s, pg, h) {
    if (pg.w === "ctr" || pg.w === "fss") {
      black(g); var R = s.ui.rad = nearRad(A, pg.w), t = own(A).trk; list(g, s, h, pg, X0 + 3, 0, 497, 214, 71, R.length, function (i, y, m) { var e = R[i]; cell(g, 86, y, 212); T(g, e.n, 95, y + 35, 21, WH, "left", 196); cell(g, 300, y, 128); N(g, mi(e.d), "NM", 404, y + 22, 23, WH, "right"); arrow(g, 324, y + 49, e.b - t); T(g, d3(mag(e.b)), 404, y + 49, 23, WH, "right"); if (e.f.length > 1) key(g, s, m, "gp-nfrq~" + i, 430, y + 1, 151, 68, { t: "Multiple", h: 20 }); else { cell(g, 430, y, 151); T(g, e.f[0], 505, y + 35, 24, WH, "center", 140); } }); return;
    }
    if (pg.w === "asp") {
      black(g); var P = s.ui.air = nearAir(A); list(g, s, h, pg, X0 + 3, 0, 497, 214, 71, P.length, function (i, y, m) { var o = P[i].o, q = proximity(A, o); key(g, s, m, "gp-npick~" + i, 86, y + 1, 300, 68, {}); T(g, o.id, 97, y + 35, 21, WH, "left", 225); airsym(g, o.c, 356, y + 35, 21); cell(g, 389, y, 192); if (q[1]) N(g, q[0], q[1], 485, y + 35, 22, WH, "center"); else T(g, q[0], 485, y + 35, 21, WH, "center", 180); }); return;
    }
    black(g); var l = nearList(A, pg), me = own(A), wx = pg.w === "wx"; if (!l.length) { T(g, NEAR[pg.w][2] || "None within 200 NM", 335, 100, 20, WH, "center", 480); return; }
    list(g, s, h, pg, X0 + 3, 0, 497, 214, 71, l.length, function (i, y, m) {
      var e = l[i], w = e.w; function cell(x, ww) { rr(g, x, y + 1, ww, 68, 6); g.fillStyle = "#030404"; g.fill(); g.strokeStyle = "#3a4045"; g.lineWidth = 1.3; g.stroke(); } if (wx) { cell(86, 212); T(g, w.id, 95, y + 22, 25, WH); sym(g, w, 278, y + 22, 11); T(g, w.name, 95, y + 49, 17.5, WH, "left", 196); } else wkey(g, s, m, "gp-npick~" + i, w, 86, y + 1, 212, 68, WH);
      cell(300, 128); N(g, mi(e.d), "NM", 404, y + 22, 23, WH, "right"); arrow(g, 324, y + 49, e.b - me.trk); T(g, d3(mag(e.b)), 404, y + 49, 23, WH, "right");
      cell(430, 151); if (pg.w === "apt") { T(g, w.more.ap || "VFR", 505, y + 22, 20, WH, "center", 140); N(g, String(w.len), "FT", 505, y + 49, 23, WH, "center"); } else if (wx) { var f = w.fq.filter(function (q) { return /^(ATIS|AWOS|ASOS)/.test(q[0]); })[0]; T(g, f[0], 505, y + 20, 18, LB, "center"); T(g, (f[1] / 1000).toFixed(3), 505, y + 48, 24, WH, "center"); } else if (w.k === "V" || w.k === "N") { T(g, sort(w), 505, y + 20, 18, LB, "center"); T(g, w.k === "N" ? String(w.f) : w.f.toFixed(2), 505, y + 48, 24, WH, "center"); } else if (w.k === "I") T(g, region(w), 505, y + 35, 18, WH, "center", 140);
    });
  }

  /* waypoint information (p. 165) */
  function facts(g, A, w) { var q = gc(own(A), w); T(g, "DIS:", 415, 20, 18.5, LB); N(g, mi(q.d), "NM", 566, 20, 22.5, WH, "right"); T(g, "BRG:", 415, 54, 18.5, LB); arrow(g, 486, 55, q.b - own(A).trk); T(g, d3(mag(q.b)), 566, 54, 22.5, WH, "right"); }
  function infoPage(g, A, s, pg, h) {
    var w = pg.w; stone(g); wkey(g, s, h, "gp-look~" + w.k, w, 90, 5, 239, 66, CY, true); facts(g, A, w);
    if (w.k === "A") { [["info", "Info", "gp-sub~info"], ["proc", "PROC", "gp-proc", !MORE.hasproc || !MORE.hasproc(w)], ["rwys", "Runways", "gp-sub~rwy", !w.rw.length], ["freq", "FREQ", "gp-sub~frq", !w.fq.length], ["prev", "Preview", "gp-prev"], ["wx", "WX Data", "gp-nodata~wx"], ["notam", "NOTAMs", "gp-nodata~notam"], ["vrp", "VRPs", null, true]].forEach(function (k, n) { key(g, s, h, k[2], 92 + (n % 4) * 125, n < 4 ? 78 : 146, 113, 66, { t: k[1], i: function (q, x, y) { q.save(); q.translate(x, y); q.scale(0.86, 0.86); I[k[0]](q, 0, 0); q.restore(); }, iy: 26, ib: 13, h: 18, dim: k[3] }); }); return; }
    place(g, w, 97, 88, 260); g.strokeStyle = "#7c8187"; line(g, 406, 74, 578, 74, "#7c8187", 1.2); T(g, ll(w.la, "N", "S", 2), 570, 91, 21, WH, "right"); T(g, ll(w.lo, "E", "W", 3), 570, 120, 21, WH, "right"); line(g, 406, 136, 578, 136, "#7c8187", 1.2);
    key(g, s, h, "gp-prev", 91, 142, 118, 70, { t: "Preview", i: I.prev, iy: 26, ib: 13, h: 18.5 }); var y = 148; function fact(l, v) { T(g, l, 221, y, 18, LB); T(g, v, 396, y, 22, WH, "right"); y += 26; }
    if (w.k === "V") { fact("Class:", { BOTH: "High ALT", HI: "High ALT", H: "High ALT", LO: "Low ALT", L: "Low ALT", RNAV: "Low ALT", T: "Terminal", TERMINAL: "Terminal" }[w.use] || "Low ALT"); fact("Declination:", Math.abs(w.dec) + "\u00b0" + (w.dec < 0 ? "W" : "E")); fact("FREQ:", w.f ? w.f.toFixed(2) : "\u2014"); } else if (w.k === "N") { fact("Type:", "NDB"); fact("FREQ:", w.f ? String(w.f) : "\u2014"); } else if (w.k === "U") { fact("Created by:", "you"); key(g, s, h, "gp-ask~udel", 221, 174, 175, 38, { t: "Delete", h: 18 }); }
    var v = w.k === "I", near1 = nearest(A, "by" + w.id + w.x.toFixed(2), v ? ONLY.V : function (q) { return q.k === "A" && q.kind === 0; }, { x: w.x, y: w.y, la: w.la, lo: w.lo }, 1)[0]; T(g, v ? "Nearest VOR" : "Nearest Airport", 494, 150, 18, LB, "center"); if (near1) { var r = gc(near1.w, w); T(g, near1.w.id, 456, 176, 21, WH, "center"); sym(g, near1.w, 529, 176, 10.5); N(g, mi(r.d), "NM", 482, 201, 20, WH, "right"); T(g, d3(mag(r.b, near1.w)), 572, 201, 20, WH, "right"); }
  }
  var SURF = { H: "Hard Surface", T: "Turf", G: "Gravel", W: "Water", D: "Dirt" };
  function subPage(g, A, s, pg, h) {
    var w = pg.w, v = pg.v; stone(g);
    if (v === "info") {
      wkey(g, s, h, null, w, 90, 5, 239, 66, CY, true); facts(g, A, w); T(g, "Location", 95, 88, 17, LB); T(g, (w.city ? w.city + ", " : "") + w.st, 95, 112, 21, WH, "left", 270); T(g, region(w), 95, 136, 19, WH);
      T(g, "Elevation", 95, 165, 17, LB); N(g, String(w.el), "FT", 95, 190, 22, WH); T(g, "Time Zone", 225, 165, 17, LB); T(g, "UTC " + zone(w)[0], 225, 190, 21, WH); T(g, "Fuel", 400, 165, 17, LB); T(g, w.more.fuel || "____", 400, 190, 20, WH, "left", 180); T(g, ll(w.la, "N", "S", 2), 566, 96, 20, WH, "right"); T(g, ll(w.lo, "E", "W", 3), 566, 122, 20, WH, "right"); return;
    }
    if (v === "rwy") { list(g, s, h, pg, X0 + 4, 0, 496, 214, 71, w.rw.length, function (i, y) { var r = w.rw[i], pat = r[10]; rr(g, 86, y + 1, 494, 68, 6); g.fillStyle = "#030405"; g.fill(); g.strokeStyle = "#454c52"; g.lineWidth = 1.3; g.stroke(); T(g, r[0] + (r[1] ? "\u2013" + r[1] : ""), 97, y + 22, 25, CY); N(g, r[2] + " \u00d7 " + r[3], "FT", 97, y + 49, 21, WH); T(g, "Surface", 305, y + 16, 16, LB); T(g, SURF[r[4]], 305, y + 43, 20, WH); T(g, "Lights", 448, y + 16, 16, LB); T(g, r[5] ? "Yes" : "None", 448, y + 43, 20, WH); T(g, "Pattern", 512, y + 16, 16, LB); T(g, pat || "L / L", 512, y + 43, 20, WH, "left", 64); }); return; }
    list(g, s, h, pg, X0 + 4, 0, 496, 214, 43, w.fq.length, function (i, y) { var f = w.fq[i], ct = w.fq.some(function (q) { return q[0] === "CTAF" && q[1] === f[1]; }); rr(g, 86, y + 1, 494, 40, 6); g.fillStyle = "#030405"; g.fill(); g.strokeStyle = "#454c52"; g.lineWidth = 1.3; g.stroke(); T(g, f[0], 98, y + 21, 21, LB, "left", 280); if (ct) { circ(g, 418, y + 21, 10, null, CY, 1.6); T(g, "c", 418, y + 20, 17, CY, "center"); } T(g, (f[1] / 1000).toFixed(3), 566, y + 21, 24, WH, "right"); });
  }

  /* the transponder (p. 75) */
  function xpdrPage(g, A, s, pg, h) {
    black(g); var t = pg.txt, c = t === undefined ? A.xpdr.code : (t + "____").slice(0, 4), z = 34; g.fillStyle = "#6e6e6e"; g.fillRect(98, 8, 117, 50); var w = wide(g, c, z); g.fillStyle = CY; if (t === undefined) g.fillRect(156.5 - w / 2 - 3, 13, w + 6, 40); else { var a = wide(g, t, z), i = Math.min(3, t.length); g.fillRect(156.5 - w / 2 + (t.length > 3 ? wide(g, t.slice(0, 3), z) : a), 13, wide(g, c[i], z) + 1, 40); }
    for (var n = 0, x = 156.5 - w / 2; n < 4; n++) { T(g, c[n], x, 33, z, t === undefined || n === Math.min(3, t.length) ? BK : CY); x += wide(g, c[n], z); }
    key(g, s, h, "gp-xvfr", 101, 73, 113, 64, { t: "VFR", h: 20 }); var m = A.xpdr.mode; key(g, s, h, "gp-opt~mode", 101, 146, 113, 66, { t: "Mode", v: m === "AUTO" ? "ALT" : m, h: 19, ty: 15, vy: 45, vh: 23 });
    if (s.xf === "alt") { T(g, "Pressure ALT:", 247, 24, 22, LB); var k = wide(g, "Pressure ALT:", 22); N(g, String(Math.round((A.elev - 9 + (2992 - A.qnh) * 10) / 25) * 25), "FT", 254 + k, 24, 25, WH); } else { T(g, "Flight ID:", 247, 24, 22, LB); T(g, A.tail, 254 + wide(g, "Flight ID:", 22), 24, 25, WH); }
    "01234567".split("").forEach(function (d, q) { var x = 268 + (q % 4) * 89, y = q < 4 ? 86 : 173; face(g, x - 36, y - 35, 72, 70, s.down === "gp-x~" + d, 36); T(g, d, x, y, 33, LB, "center"); h.push(["gp-x~" + d, x - 42, y - 40, 84, 82]); });
  }

  /* ---------------- what the keys do ---------------- */
  function chosen(A, w) {                                                        // a waypoint picked, by its letters or from a list: hand it to whoever asked
    var s = S(A), k; while (/^(kb|find)$/.test(top(s).p)) { k = k || top(s); s.st.pop(); } recent(s, w); var pg = top(s), use = k.use;
    if (k.done) { k.done(w); return; } if (use === "dto") { pg.w = w; pg.tab = "wpt"; pg.crs = undefined; pg.h = null; } else if (use === "ins") { insert(A, w, k.i); if (pg.p === "wopt") { s.st.pop(); pg = top(s); } if (pg.p === "fpl") pg.sc = Math.max(0, (k.i - 1) * 71); } else if (use === "inf") { if (pg.p === "inf") pg.w = w; else go(s, "inf", { w: w }); }
  }
  function insert(A, w, i) { var s = S(A); if (i === s.fpl.length && i && s.fpl[i - 1].grp && s.fpl[i - 1].grp.t === "A") i = s.fpl.findIndex(function (q) { return q.grp === s.fpl[s.fpl.length - 1].grp; });      // (nothing comes after an approach)
    if (s.fpl[i - 1] === w || s.fpl[i] === w) { say(s, "Flight Plan", w.id + " is already there, right next to it."); return; } if (s.fpl.length > 99) return; s.fpl.splice(i, 0, w); if (s.leg && i <= s.leg) { if (i < s.leg) s.leg++; } planned(A); }
  function load(A, l) { var s = S(A); s.fpl = l.slice(); s.dto = null; s.holds = []; free(s); s.leg = l.length > 1 ? 1 : 0; }
  // The same way without its procedures: only waypoints, none twice in a row (inverted, or for the G3X's own flight plan)
  function plain(l) { var r = []; l.forEach(function (w) { var b = w.base || w; if (/[CR]/.test(b.k) || r[r.length - 1] === b) return; r.push(b); }); return r; }
  function user(A, la, lo) { var s = S(A), n = 1, id; do { id = "USR" + ("00" + n++).slice(-3); } while (s.usr.some(function (w) { return w.id === id; })); var w = { k: "U", id: id, name: "", la: la, lo: lo, st: "TX", x: px(lo), y: py(la), city: "" }; s.usr.push(w); NEARBY = {}; return w; }
  function ctx(s) { var pg = top(s), p = s.pan; if (pg.p === "map" && p && p.ptr) return p.sel[p.i] && !/[SC]/.test(p.sel[p.i].k) ? p.sel[p.i] : { k: "M", id: "MAPWPT", name: "", x: p.ptr[0], y: p.ptr[1], la: at(p.ptr[0], p.ptr[1]).la, lo: at(p.ptr[0], p.ptr[1]).lo }; return /^(inf|sub|prev|wopt|holdopt)$/.test(pg.p) && pg.w.k !== "C" ? pg.w : null; }      // (Direct To takes what you're looking at along)
  var YES = {
    hrem: function (A) { act(A, "gp-hrem"); },
    delfpl: function (A, s) { s.fpl = []; s.leg = 0; s.holds = []; free(s); if (top(s).p === "fplmenu") s.st.pop(); }, rem: function (A, s) { var i = top(s).i, gone = s.fpl[i]; s.st.pop(); s.fpl.splice(i, 1); s.holds = s.holds.filter(function (q) { return q.w !== gone; }); if (s.ho && s.ho.w === gone) free(s); s.ptk = null; if (s.leg > i || s.leg >= s.fpl.length) s.leg--; planned(A); },
    cdel: function (A, s) { s.cat.splice(top(s).i, 1); s.st.pop(); }, udel: function (A, s) { var w = top(s).w; s.usr = s.usr.filter(function (q) { return q !== w; }); s.rec = s.rec.filter(function (q) { return q !== w; }); NEARBY = {}; back(s); }
  };
  // Returns false if it isn't one of the GPS's own
  function act(A, id) { var u = UN; UN = S(A).un; try { return does(A, id); } finally { UN = u; } }
  function does(A, id) {
    var s = S(A), pg = top(s), m = /^gp-([^~]+)(?:~(.*))?$/.exec(id), c, a; if (id === "gx-home") { home(s); return true; } if (id === "gx-xpdr") { s.pop = null; if (pg.p !== "xpdr") go(s, "xpdr"); return true; } if (!m) return false; c = m[1]; a = m[2]; s.down = null;
    var p = s.pop, n = +a;
    if (p && !/^(popno|yes|set|box)$/.test(c)) return true;
    switch (c) {
      case "popno": s.pop = null; if (p && p.no) p.no(); break;
      case "box": s.pop = null; p.keys[n][1](); break;
      case "yes": s.pop = null; if (typeof p.ok === "function") p.ok(); else YES[p.ok](A, s); break;
      case "set": choose(A, s, p, (p.l || OPT[p.o][1])[n][1]); break;
      case "back": if (pg.p === "map" && s.pan) s.pan = null; else back(s); break;
      case "home": home(s); break;
      case "icon": if (a === "map" || a === "nrst" || a === "ter") jump(s, a); else if (a === "fpl" || a === "util" || a === "sys") go(s, a); else if (a === "wpt") go(s, "wpts"); else if (a === "proc" && PG.proc) go(s, "proc"); else go(s, "soon", { w: a }); break;
      case "go": go(s, a); break;
      case "go2": go(s, "find", { use: pg.use, i: pg.i, only: pg.only, done: pg.done }); break;
      case "soon": say(s, LATER[a][0], LATER[a][1]); break;
      case "soon2": say(s, "Traffic", "The overlay is on, but there's no other traffic in the app yet."); break;
      case "nodata": say(s, a === "wx" ? "WX Data" : "NOTAMs", "No data. In the airplane this comes by radio (FIS-B), mostly once you're in the air."); break;
      case "fpl": if (pg.p !== "fpl") { home(s); go(s, "fpl"); } break;
      case "dto": var w = ctx(s); s.pop = null; if (pg.p !== "dto") go(s, "dto", { w: w || (s.dto ? s.dto.w : undefined), crs: !w && s.dto && s.dto.crs !== null ? s.dto.crs : undefined }); break;
      case "dtab": pg.tab = a; pg.sc = 0; break;
      case "dkey": go(s, "kb", { use: "dto", txt: "" }); break;
      case "dpick": w = pg.tab === "fpl" ? stops(s)[n] : nearApt(A)[n].w; recent(s, w); pg.w = w; pg.crs = undefined; pg.h = null; pg.tab = "wpt"; break;
      case "crs": ask(s, "Course To", "crs", pg.crs === undefined ? mag(gc(own(A), pg.w).b) : mag(pg.crs, pg.w), function (v) { pg.crs = tru(v, pg.w); }); break;
      case "n": if (pg.fresh) { pg.txt = ""; pg.fresh = false; } if (pg.txt.length < pg.f.n) pg.txt = pg.txt === "0" && !/[:d]/.test(pg.f.k) ? a : pg.txt + a; break;
      case "del": pg.fresh = false; pg.txt = pg.txt.slice(0, -1); break;
      case "sgn": pg.neg = !pg.neg; break;
      case "actv": if (pg.w) direct(A, pg.w, pg.crs, pg.h); break;
      case "remove": s.dto = null; free(s); s.leg = closestLeg(A); back(s); break;
      case "enter": enter(A, s, pg); break;
      case "k": if (pg.txt.length < (pg.use2 ? 20 : 6)) pg.txt += a === "_" ? " " : pg.label && !pg.up ? a.toLowerCase() : a; pg.up = false; break;
      case "kup": pg.up = !pg.up; break;
      case "kdel": pg.txt = pg.txt.slice(0, -1); break;
      case "kset": pg.set = n; break;
      case "ftab": pg.tab = a; pg.sc = 0; break;
      case "fpick": if (s.ui.found && s.ui.found[n]) chosen(A, s.ui.found[n].w); break;
      case "fq": go(s, "kb", { use2: pg.tab, txt: pg.q || "" }); break;
      case "filter": s.pop = { k: "opt", o: "flt", v: pg.flt === undefined ? "A" : pg.flt }; break;
      case "ins": go(s, "kb", { use: "ins", i: n, txt: "" }); break;
      case "wopt": go(s, "wopt", { i: n, w: s.fpl[n] }); break;
      case "leg": s.dto = null; free(s); s.leg = n; w = own(A); s.lg0 = { i: n, x: w.x, y: w.y, la: w.la, lo: w.lo }; s.st.pop(); break;
      case "inf": go(s, "inf", { w: s.fpl[n].base || s.fpl[n] }); break;
      case "ask": say(s, { delfpl: "Delete Flight Plan", rem: "Remove " + (pg.w ? pg.w.id : ""), cdel: "Delete Flight Plan", udel: "Delete " + (pg.w ? pg.w.id : ""), hrem: "Remove Hold" }[a], { delfpl: "Delete all the waypoints in the active flight plan?", rem: "Take " + (pg.w ? pg.w.id : "") + " out of the flight plan?", cdel: "Delete this flight plan from the catalog?", udel: "Delete this user waypoint?", hrem: "Remove Holding Pattern?" }[a], a); if (a === "udel" && s.fpl.indexOf(pg.w) >= 0) say(s, "Delete " + pg.w.id, "It's in the flight plan, so it can't be deleted."); break;
      case "invert": load(A, plain(s.fpl).reverse()); s.st.pop(); break;
      case "store": var ids = s.fpl.map(function (q) { return q.id; }).join(); if (!s.cat.some(function (l) { return l.map(function (q) { return q.id; }).join() === ids; })) s.cat.push(s.fpl.slice()); say(s, "Store", "The flight plan is in the catalog now."); break;
      case "cat": go(s, "copt", { i: n }); break;
      case "cact": load(A, pg.l || s.cat[pg.i]); home(s); go(s, "fpl"); break;
      case "cinv": load(A, s.cat[pg.i].slice().reverse()); home(s); go(s, "fpl"); break;
      case "cprev": go(s, "rprev", { l: s.cat[pg.i] }); break;
      case "col": s.pop = { k: "opt", o: "col", i: n, v: s.cols[n] }; break;
      case "colreset": s.cols = ["DTK", "DIS", "CUM"]; break;
      case "field": s.pop = { k: "opt", o: "fld", i: n, v: s.fld[n] }; break;
      case "freset": s.fld = ["DIS", "GS", "TRK", "DTK"]; s.fon = true; s.map.scale = false; break;
      case "mreset": s.map = copy(MAP0); break;
      case "tog": s.map[a] = !s.map[a]; break;
      case "opt": s.pop = { k: "opt", o: a, v: a === "mode" ? A.xpdr.mode : s.map[a] }; break;
      case "near": go(s, "near", { w: a }); break;
      case "aspfrq": go(s, "sub", { w: BY[pg.o.ctr][0], v: "frq" }); break;
      case "aspprev": w = pg.o.b; go(s, "aprev", { o: pg.o, r: Math.max(0, RNG.findIndex(function (q) { return q * 0.95 > Math.max((w[3] - w[1]) / 2, (w[2] - w[0]) / 4); })) }); break;
      case "nfrq": w = s.ui.rad && s.ui.rad[n]; if (w) say(s, w.n, w.f.join("   ")); break;
      case "npick": if (pg.w === "asp") { if (s.ui.air && s.ui.air[n]) go(s, "asp", { o: s.ui.air[n].o }); break; } w = nearList(A, pg)[n].w; recent(s, w); go(s, "inf", { w: w }); break;
      case "look": if (a === "R" && !ALL.some(ONLY.R)) say(s, "VRP", "There are no visual reporting points round Dallas and Fort Worth in the FAA's files."); else go(s, "kb", { use: "inf", only: a, txt: "" }); break;
      case "make": w = own(A); w = user(A, w.la, w.lo); go(s, "inf", { w: w }); say(s, "Create WPT", w.id + " is where the airplane is now."); break;
      case "sub": go(s, "sub", { w: pg.w, v: a }); break;
      case "prev": go(s, "prev", { w: pg.w, r: pg.w.k === "A" && pg.w.kind === 0 ? 5 : 11 }); break;
      case "winfo": w = s.pan.sel[s.pan.i]; w = w.base || w; if (/[CR]/.test(w.k)) break; if (w.k === "S") { go(s, "asp", { o: w }); break; } recent(s, w); go(s, "inf", { w: w }); break;
      case "next": s.pan.i = (s.pan.i + 1) % s.pan.sel.length; w = s.pan.sel[s.pan.i]; if (w.k !== "S") s.pan.ptr = [w.x, w.y]; break;
      case "mkhere": w = at(s.pan.ptr[0], s.pan.ptr[1]); w = user(A, w.la, w.lo); s.pan.sel = [w]; s.pan.i = 0; say(s, "Create Waypoint", w.id + " is where you pointed."); break;
      case "gedit": s.ge = { l: s.fpl.length ? s.fpl.slice() : s.dto ? [s.dto.w] : [], undo: [] }; if (s.pan.sel[0] && s.pan.sel[s.pan.i].k !== "S" && !s.ge.l.length) s.ge.l = [s.pan.sel[s.pan.i]]; break;
      case "undo": if (s.ge.undo.length) s.ge.l = s.ge.undo.pop(); break;
      case "cancel": s.ge = null; break;
      case "done": var L = s.fpl[s.leg]; s.fpl = s.ge.l; s.ge = null; s.pan = null; s.ptk = null; s.holds = s.holds.filter(function (q) { return s.fpl.indexOf(q.w) >= 0; }); if (s.dto && s.fpl.indexOf(s.dto.w) < 0 && s.fpl.length > 1) s.dto = null; s.leg = Math.max(1, s.fpl.indexOf(L)); planned(A); break;
      case "ident": if (pg.txt !== undefined && pg.txt.length === 4) { A.xpdr.code = pg.txt; pg.txt = undefined; } A.gnx.ident = 18; break;
      case "xvfr": A.xpdr.code = "1200"; pg.txt = undefined; break;
      case "x": if (pg.txt === undefined) pg.txt = a; else if (pg.txt.length < 4) pg.txt += a; break;
      case "xdel": pg.txt = pg.txt.slice(0, -1); break;
      case "xent": if (pg.txt && pg.txt.length === 4) { A.xpdr.code = pg.txt; pg.txt = undefined; } break;
      case "xcancel": pg.txt = undefined; break;
      case "xfield": s.xf = s.xf === "alt" ? "id" : "alt"; break;
      // OBS (p. 145): the course you want to or from the waypoint. The key again: back to moving on by itself
      case "obs": if (s.obs !== null) { s.obs = null; break; } w = nav(A); if (!w) break; ask(s, "Select OBS Course to " + w.w.id, "crs", w.dtk, function (v) { s.obs = tru(v, w.w); s.ptk = null; s.ho = null; s.susp = false; jump(s, "map"); }); break;
      case "susp": if (!s.ho && MORE.susp) MORE.susp(A, s); else s.susp = !s.susp; jump(s, "map"); break;
      // a hold at a waypoint (p. 164)
      case "dhold": w = pg.h || newHold(A, pg.w, pg.crs === undefined ? gc(own(A), pg.w).b : pg.crs); go(s, "hold", { h: copy(w), done: function (q) { pg.h = q; } }); break;
      case "whold": w = pg.w; n = pg.i; var hd = holdAt(s, w); go(s, "hold", { h: copy(hd || newHold(A, w, n > 0 ? gc(w, s.fpl[n - 1]).b + 180 : gc(own(A), w).b)), done: function (q) { s.holds = s.holds.filter(function (o) { return o.w !== w; }).concat([q]); if (w.hold) w.hold = null; if (s.ho && s.ho.w === w) s.ho.h = q; while (top(s).p === "wopt" || top(s).p === "holdopt") s.st.pop(); } }); break;
      case "holdopt": go(s, "holdopt", { i: n, w: s.fpl[n] }); break;
      case "hrem": s.holds = s.holds.filter(function (o) { return o.w !== pg.w; }); if (pg.w.hold) pg.w.hold = null; if (s.ho && s.ho.w === pg.w) { s.ho = null; s.susp = false; } s.st.pop(); break;
      case "hcrs": ask(s, "Hold Course", "crs", hcrs(pg.h, pg.h.out ? 180 : 0), function (v) { pg.h.mc = 0; pg.h.crs = mod(tru(v, pg.h.w) + (pg.h.out ? 180 : 0), 360); }); break;
      case "hdir": pg.h.out = !pg.h.out; pg.h.crs = mod(pg.h.crs + 180, 360); if (pg.h.mc) pg.h.mc = mod(pg.h.mc + 180, 360) || 360; break;                      // (the same number, now the other way: the hold flips)
      case "hturn": pg.h.turn = -pg.h.turn; break;
      case "htype": pg.h.type = pg.h.type === "T" ? "D" : "T"; break;
      case "hleg": if (pg.h.type === "T") ask(s, "Leg Time", "m:s", pg.h.time, function (v) { pg.h.time = v; }, function (v) { return v < 10 || v > 5999 ? "The legs can be from 10 seconds to 99 minutes." : ""; }); else ask(s, "Leg Distance", "nm1", pg.h.dis, function (v) { pg.h.dis = v; }, function (v) { return v < 0.1 ? "Type a distance." : ""; }); break;
      case "hefc": ask(s, "Expect Further Clearance", "h:m", pg.h.efc, function (v) { pg.h.efc = v; pg.h.efcset = true; }); break;
      case "hprev": go(s, "hprev", { h: pg.h }); break;
      case "hload": w = pg.h; w.told = false; s.st.pop(); pg.done(w); break;
      // the parallel track (p. 148)
      case "ptk": if (s.ptk) { s.ptk = null; s.st.pop(); } else go(s, "ptk", { side: 1, d: 1 }); break;
      case "pside": pg.side = -pg.side; break;
      case "poff": ask(s, "Offset", "nm0", pg.d, function (v) { pg.d = v; }, function (v) { return v < 1 || v > 99 ? "The offset goes from 1 to 99 NM." : ""; }); break;
      case "pact": if (pg.p === "ptk" && beside(s, { d: pg.d, side: pg.side })) { s.obs = null; s.ptk = { d: pg.d, side: pg.side }; s.st.pop(); if (top(s).p === "fplmenu") s.st.pop(); } break;
      case "msg": if (MORE.msg) MORE.msg(A, s, pg); break;
      default: if (!MORE.act || !MORE.act(A, s, pg, c, a)) return false;
    }
    if (s.pop && s.pop.k === "opt" && !s.pop.l && !OPT[s.pop.o]) s.pop = null; return true;
  }
  function newHold(A, w, crs) { return { w: w, crs: mod(crs, 360), out: false, turn: 1, type: "T", time: 60, dis: 4, efc: Math.floor(mod(A.clock + 21600, 86400) / 60) * 60, efcset: false }; }

  function enter(A, s, pg) {
    if (pg.p === "num") { var v = numVal(pg), no; if (v === null) return; no = v !== v ? pg.f.k === "crs" ? "A course goes from 001\u00b0 to 360\u00b0." : "That isn't a time." : pg.check ? pg.check(v) : ""; if (no) { say(s, pg.title, no); return; } if (pg.f.u === "SM" || pg.f.u === "MPH") v /= SM; s.st.pop(); pg.done(v); return; }
    if (pg.p !== "kb") return; if (pg.label) { if (!pg.txt.trim()) return; s.st.pop(); pg.done(pg.txt.trim()); return; } if (pg.use2) { if (pg.txt.trim().length < 2) return; s.st.pop(); top(s).q = pg.txt.trim(); top(s).sc = 0; return; } var w = hunt(A, pg); if (w) chosen(A, w);
  }
  function choose(A, s, p, v) {
    s.pop = null; if (p.done) p.done(v); else if (p.o === "fld") s.fld[p.i] = v; else if (p.o === "col") s.cols[p.i] = v; else if (p.o === "mode") A.xpdr.mode = v; else if (p.o === "flt") { top(s).flt = v; top(s).sc = 0; } else s.map[p.o] = v;
  }

  /* ---------------- the double knob, a finger, the wheel ---------------- */
  // which: "out", "in" or "push". d: 1 to the right, -1 to the left
  function knob(A, which, d) { var u = UN; UN = S(A).un; try { spun(A, which, d); } finally { UN = u; } }
  function spun(A, which, d) {
    var s = S(A), pg = top(s), P = PG[pg.p]; if (s.pop) { if (which === "push") s.pop = null; return; }
    if (which === "push") { if (P.push) P.push(A, s, pg); return; }
    if (which === "in") { if (P.knob) P.knob(A, s, pg, d, false); return; }
    if (pg.p === "kb") { spin(A, s, pg, d, true); return; }
    var at1 = slot(s, pg), to = clamp(at1 + d, 0, 3); if (to !== at1) toSlot(s, to);      // the big knob goes along the bar at the bottom (p. 12)
  }
  function over(r, u, v) { return r && u >= r.x && u <= r.x + r.w && v >= r.y && v <= r.y + r.h; }
  // Does a finger that starts here move something on the page? Then drag() gets the rest of it, and drop() the end
  function grab(A, u, v) {
    var s = S(A), i = s.ui || {}, pg = top(s); s.hold = null; if (s.pan) GLIDE.stop(s.pan); if (s.pop) return true; if (i.list && i.list.max && over(i.list, u, v)) { s.hold = { k: "list", l: i.list }; if (ROLL.stop(i.list.pg)) return "stop"; }      // (a touch stops a list that runs, and presses nothing)
    else if (i.map && pg.p === "map" && over(i.map, u, v) && v < 215 && !(s.pan && !s.ge && u < 200) && !(s.ge && v < 44)) { s.hold = { k: "map" }; if (s.ge) { var L = gleg(s, i.map, u, v); if (L) { s.ge.drag = L; s.hold.k = "leg"; } } } else if (i.pane && pg === i.pane && u > X0 && u < X1) s.hold = { k: "pane", u: u, v: v }; return u > X0 && u < X1 ? true : !!s.hold;
  }
  function drag(A, u, v, du, dv) {
    var s = S(A), o = s.hold, V; if (!o) return; if (o.k === "list") ROLL.haul(o.l.pg, -dv, o.l.max);
    else if (o.k === "map") { V = s.ui.map; if (!s.pan) { var a = back2(V, u - du, v - dv), z = back2(V, 334, 120); s.pan = { X: z[0], Y: z[1], rot: V.rot, sel: [], i: 0, ptr: a }; } haul(V, 334, 120, du, dv); s.pan.X = V.X; s.pan.Y = V.Y; GLIDE.haul(s.pan, du, dv); }
    else if (o.k === "leg") s.ge.drag.at = [u, v];
  }
  function drop(A, u, v, moved) {                                                // (moved: it wasn't just a tap)
    var s = S(A), o = s.hold, a, b; s.hold = null; s.down = null; if (!moved) { if (s.ge) s.ge.drag = null; return; } if (!o) return; if (o.k === "list") ROLL.free(o.l.pg); if (o.k === "map" && s.pan) GLIDE.free(s.pan);
    if (o.k === "pane") { a = u - o.u; b = v - o.v; if (Math.abs(b) > Math.abs(a)) a = b; if (Math.abs(a) > 40) paneKnob(A, s, top(s), a < 0 ? 1 : -1); }      // (to the side, or up and down)
    if (o.k === "leg" && s.ge && s.ge.drag) { var L = s.ge.drag, l = objects(A, s, s.ui.map, u, v)[0]; s.ge.drag = null; if (L.end >= 0) { if (!l && s.ge.l.length > 1) { s.ge.undo.push(s.ge.l.slice()); s.ge.l = s.ge.l.slice(); s.ge.l.splice(L.end, 1); } else if (l && l !== s.ge.l[L.end]) { s.ge.undo.push(s.ge.l.slice()); s.ge.l = s.ge.l.slice(); s.ge.l[L.end] = l; } } else if (l) gadd(s, l, L.i); }
  }
  function tapAt(A, u, v) { var s = S(A), pg = top(s); if (s.ge) s.ge.drag = null; if (!s.pop && pg.p === "map" && s.ui && s.ui.map) mapTap(A, s, pg, u, v); }
  // What the wheel moves with the mouse there: the list or the map under it, or else the one on the page, so anywhere on the glass will do
  function aim(A, u, v) {
    var s = S(A), i = s.ui || {}, l = i.list, m = i.map; if (s.pop) return "still"; if (l && l.max && over(l, u, v)) return "list"; if (m && over(m, u, v)) return "map";
    return l && l.max ? "list" : m ? "map" : i.pane && i.pane === top(s) ? "pane" : l ? "still" : "";
  }
  function wheel(A, u, v, d, far) {                                              // d: 1 rolls up (closer), -1 down, 0 not a whole notch yet. far: how far it rolled down, in the glass's dots
    var s = S(A), l = s.ui && s.ui.list, k = aim(A, u, v); if (k === "list") ROLL.push(l.pg, far === undefined ? -d * l.row * 0.75 : far, l.max); else if (d && k === "map") zoom(s, -d); else if (d && k === "pane") paneKnob(A, s, top(s), -d); return !!k;
  }
  // A key of the computer's keyboard: true if the page took it
  function typed(A, key) {
    var s = S(A), pg = top(s), c = key.toUpperCase(), kb = pg.p === "kb", x = pg.p === "xpdr", id;
    if (s.pop || !(kb || x || pg.p === "num")) return false;
    if (key === "Backspace" || key === "Delete") id = kb ? "gp-kdel" : x ? pg.txt && "gp-xdel" : "gp-del"; else if (key === "Enter") id = x ? "gp-xent" : "gp-enter"; else if (key === " " && kb) id = pg.use2 && "gp-k~_";
    else if (key === "-" && pg.p === "num" && pg.f.pm) id = "gp-sgn"; else if (c.length === 1 && (kb ? /[A-Z0-9]/ : x ? /[0-7]/ : /[0-9]/).test(c)) id = (kb ? "gp-k~" : x ? "gp-x~" : "gp-n~") + c; else return false;
    if (id) act(A, id); return true;
  }
  function pinch(A, f) { var s = S(A); if (!s.ui || !s.ui.map || s.pop) return false; s.pz = (s.pz || 1) * f; if (s.pz > 1.3) { zoom(s, -1); s.pz = 1; } else if (s.pz < 0.77) { zoom(s, 1); s.pz = 1; } return true; }
  function press(A, id) { var s = S(A); s.down = id && (/^gp-/.test(id) || id === "gx-xpdr") ? id : null; }

  /* ---------------- drawing it ---------------- */
  function draw(g, A, hits) {
    var s = S(A), pg = top(s), P = PG[pg.p], h = [], kx = 720 / W, ky = 245 / H; hills();
    if (s.up !== undefined && A.up.gnx < s.up - 1) { var k = s; A.gps = null; s = S(A); KEEP.forEach(function (q) { if (k[q] !== undefined) s[q] = k[q]; }); pg = top(s); P = PG[pg.p]; } s.up = A.up.gnx;      // (it's been off: it starts at Home again)
    if (s.t === undefined || Math.abs(A.t - s.t) > 0.2) { s.t = A.t; follow(A); }
    if (MORE.tick) MORE.tick(A, s); UN = s.un; s.ui = {}; g.save(); g.scale(kx, ky); g.beginPath(); g.rect(0, 0, W, H); g.clip(); g.fillStyle = BK; g.fillRect(0, 0, W, H);
    P.draw(g, A, s, pg, h); sides(g, A, s, h, P, pg); bar(g, A, s, P, pg); if (s.pop) popup(g, A, s, h); if (s.mv) { s.mv = false; A.touch = Math.max(A.touch || 0, performance.now() + 250); }      // (a list still runs: scene.js keeps drawing it at full speed)
    if (hits) h.forEach(function (q) { hits.push([q[0], q[1] * kx, q[2] * ky, q[3] * kx, q[4] * ky]); }); if (s.bl < 0) { g.fillStyle = "rgba(0,0,0," + (-s.bl / 110).toFixed(3) + ")"; g.fillRect(0, 0, W, H); } g.restore(); UN = PLAIN;
  }

  /* ---------------- for the G3X (g3x.js) ---------------- */
  // The G3X's 23 zooms: how long the little bar at the bottom right is
  var G3R = [200 / FT, 300 / FT, 500 / FT, 800 / FT, 0.2, 0.3, 0.5, 0.8, 1.2, 2, 3, 5, 8, 12, 20, 30, 50, 80, 120, 200, 300, 500, 800, 1200, 2000];
  function going(g, x, y) { poly(g, [[x - 10, y - 2.6], [x, y - 2.6], [x, y - 8], [x + 10, y], [x, y + 8], [x, y + 2.6], [x - 10, y + 2.6]], MG); }
  // The flight plan as the G3X lists it: from the leg you're on. act: where you're going now
  function route(A) {
    var s = S(A), n = nav(A), l = [], i, a, q; if (!n) return l; i = s.fpl.indexOf(n.w);
    if (!n.d && i > 0) l.push({ w: s.fpl[i - 1] }); l.push({ w: n.w, act: true, dtk: n.dtk, dis: n.dis, d: n.d }); if (i >= 0) for (i++; i < s.fpl.length; i++) { a = s.fpl[i - 1]; q = s.fpl[i]; l.push({ w: q, dtk: q.L && MORE.dtk ? MORE.dtk(s.fpl, i) : mag(gc(a, q).b, a), dis: far(s.fpl, i) }); } return l;
  }

  // What gps-more.js builds the rest of the pages with
  var KIT = { MORE: MORE, PG: PG, OPT: OPT, I: I, S: S, go: go, back: back, top: top, home: home, jump: jump, say: say, ask: ask, act: act, nav: nav, leg: leg, own: own, gc: gc, at: at, mag: mag, vary: vary, hcrs: hcrs, tru: tru, d3: d3, mi: mi, kt: kt, clk: clk, took: took, mod: mod, clamp: clamp, copy: copy, add0: BY, T: T, N: N, wide: wide, rr: rr, line: line, poly: poly, circ: circ, grad: grad, key: key, wkey: wkey, sym: sym, plane: plane, dto: dto, oval: oval, dist: dist, arrow: arrow, place: place, tower: tower, panel: panel, stone: stone, black: black, words: words, list: list, ROLL: ROLL, menu: menu, far: far, stops: stops, plain: plain, onward: onward, holdAt: holdAt, allHolds: allHolds, legLine: legLine, flag: flag, trail: trail, spots: spots, shown: shown, chosen: chosen, insert: insert, px: px, py: py, roll: roll, direct: direct, took: took, lkey: lkey, OPT: OPT, find: function (s, o) { return go(s, "kb", o); }, paneKnob: paneKnob, tab: tab, view: view, pt: pt, back2: back2, inside: inside, map: map, ring: ring, north: north, scale: scale, height: height, airs: airs, within: within, rim: rim, nearApt: nearApt, holdWord: holdWord, racetrack: racetrack, entry: entry, beside: beside, total: total, RNG: RNG, MAP0: MAP0, ll: ll, D: D, X0: X0, W: W, H: H, RAD: RAD, SM: SM, FT: FT, VAR: VAR, CY: CY, MG: MG, GN: GN, WH: WH, LB: LB, BK: BK, un: function () { return UN; }, ready: function () { return READY; }, AV: AV,
    nearest: nearest, guess: guess, found: found, nearRad: nearRad, nearAir: nearAir, proximity: proximity, airsym: airsym, load: load, user: user, planned: planned, closestLeg: closestLeg, free: free, follow: follow, route: route, region: region, under: under, sort: sort, SURF: SURF, objects: objects, over: over, recent: recent, hue: hue, cross: cross, going: going, G3R: G3R, north: north, hills: hills, land: land, shown: shown, BY: BY, ALL: ALL, merge: merge, moreair: moreair, open: open, relief: relief, widest: widest, shove: shove, haul: haul, GLIDE: GLIDE, hole: hole, my: my, my0: MY0, yof: yof, lookup: lookup, each: each, type: type, reach: reach, what: what, bend: bend, lay: lay, seen: seen, slim: slim, zone: zone, skyname: skyname, pick: chosen, WORLD: { LAT: LAT, LON: LON, KX: KX, HALF: HALF, FULL: FULL }, bump: function () { READY++; NEARBY = {}; } };

  window.ChairFlyingGPS = { route: route, sym: sym, dto: dto, draw: draw, act: act, knob: knob, grab: grab, drag: drag, drop: drop, tapAt: tapAt, wheel: wheel, aim: aim, holds: function (A) { return !!S(A).hold; }, pinch: pinch, press: press, typed: typed, nav: nav, state: S, all: ALL, by: BY, own: own, W: W, H: H, _t: { airs: airs, pt: pt, TER: TER, height: height, nearest: nearest, map: map, view: view, RNG: RNG, zoom: zoom, entry: entry, racetrack: racetrack }, kit: KIT };
})();
