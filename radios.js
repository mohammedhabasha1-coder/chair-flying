/*
  CHAIR FLYING - the two radios, working: the Garmin GTR 200 (COM 1) and the GNC 255 (COM 2 / NAV 2).
  Their keys, knobs and menus, from Garmin's pilot's guides (GTR 200: 190-01553-01; GNC 255: 190-01182-01).
  What the buttons do and what the pages are called is from the guides; where things stand on the pages the
  photos don't show is a guess. avionics.js draws the normal page and asks here for the others. cockpit.js
  calls key(), hold(), knob() and volume(). For practice on the ground only.
*/
(function () {
  "use strict";
  var AV = window.ChairFlyingAvionics, GPS = window.ChairFlyingGPS, K = GPS && GPS.kit; if (!AV || !AV.dots) return;
  var LC = "#f7f8ff", EMERG = 121500, ABC = " ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function mod(a, n) { return (a % n + n) % n; }
  function mhz(k) { return (k / 1000).toFixed(3); }
  function two(n) { return ("0" + n).slice(-2); }

  /* ---------------- stations ---------------- */
  // The localizers within 60 miles of McKinney (FAA NASR, 24 Dec 2026): frequency, name, airport, runway, magnetic course, where its antenna is
  var LOC = [[109.35, "IEFE", "TKI", "18", 179, 33.16056, -96.58949], [110.1, "ITBQ", "ADS", "34", 337, 32.98037, -96.84161], [110.1, "IADS", "ADS", "16", 157, 32.95825, -96.83195], [111.5, "IOVW", "DAL", "31R", 313, 32.85771, -96.8573], [111.5, "IDAL", "DAL", "13L", 133, 32.8393, -96.83597], [111.1, "ILVF", "DAL", "31L", 313, 32.8539, -96.86645], [111.1, "IDPX", "DAL", "13R", 133, 32.83197, -96.84102], [111.75, "IAJQ", "DFW", "35R", 356, 32.90116, -97.00976], [110.3, "IPKQ", "DFW", "35C", 356, 32.91862, -97.02596], [110.9, "IRRA", "DFW", "31R", 311, 32.91337, -97.02243], [111.35, "IUWX", "DFW", "35L", 356, 32.9187, -97.02987], [110.5, "IGVT", "GVT", "17", 176, 33.053, -96.06555], [110.55, "IFJN", "DFW", "36R", 356, 32.91857, -97.05072], [111.75, "IPPZ", "DFW", "17L", 176, 32.87207, -97.00992], [111.9, "IBXN", "DFW", "36L", 356, 32.91858, -97.05463], [110.3, "IFLQ", "DFW", "17C", 176, 32.87588, -97.02619], [111.35, "IJHZ", "DFW", "17R", 176, 32.87589, -97.0301], [109.5, "ILWN", "DFW", "13R", 135, 32.88818, -97.06112], [110.55, "ICIX", "DFW", "18L", 176, 32.876, -97.05094], [111.9, "IVYN", "DFW", "18R", 176, 32.87609, -97.05485], [109.1, "IDTO", "DTO", "18L", 177, 33.19111, -97.19819], [111.7, "IGYI", "GYI", "18L", 179, 33.6985, -96.6736], [110.75, "IRBD", "RBD", "31", 309, 32.6903, -96.87995], [110.15, "IJVX", "AFW", "34R", 346, 33.00816, -97.32209], [110.15, "IUPE", "AFW", "16L", 166, 32.97401, -97.3151], [111.55, "IGKY", "GKY", "34", 342, 32.67477, -97.09701], [109.9, "IUXT", "FTW", "34", 344, 32.8331, -97.36298], [109.9, "IFTW", "FTW", "16", 164, 32.80571, -97.35836], [109.3, "IFWH", "NFW", "36", 354, 32.78854, -97.44133], [108.7, "INFW", "NFW", "18", 174, 32.7465, -97.44178], [110.95, "IJZW", "FWS", "36L", 357, 32.57527, -97.30965]]
    .map(function (q) { return { loc: true, f: Math.round(q[0] * 1000), id: q[1], apt: q[2], name: "ILS " + q[3], crs: q[4], la: q[5], lo: q[6] }; });
  var WORD = { ATIS: "ATIS", AWOS: "AWOS", ASOS: "ASOS", Tower: "TWR", Ground: "GND", Clearance: "CLR", CTAF: "CTAF", UNICOM: "UNI", Multicom: "MULT", Approach: "APP", Departure: "DEP" }, LONG = { TWR: "TOWER", GND: "GROUND", CLR: "CLEARANCE", UNI: "UNICOM", APP: "APPROACH", DEP: "DEPARTURE" };
  function word(t) { return WORD[t] || String(t).toUpperCase().slice(0, 5); }
  function coms(w) { return (w.fq || []).filter(function (f) { return f[1] >= 118000 && f[1] <= 136990; }); }
  function airports(A, n) { return K ? K.nearest(A, "rad", function (w) { return w.k === "A" && coms(w).length > 0; }, null, 25).slice(0, n) : []; }
  // What a COM frequency belongs to: the one closest to you, within 50 miles. [identifier, what it is]
  var KNOWN = {}, KEY = "";
  function who(A, k) {
    var s = AV.COM[mhz(k)]; if (s) return [s[0], s[1]]; if (!K || !A) return null; var me = K.own(A), key = Math.round(me.x / 5) + "," + Math.round(me.y / 5) + (K.ready ? K.ready() : ""); if (key !== KEY) { KEY = key; KNOWN = {}; }
    if (k in KNOWN) return KNOWN[k]; var best = 50, r = null; K.each([me.x - 50, me.y - 50, me.x + 50, me.y + 50], null, function (w) { if (w.k !== "A" || !w.fq) return; var d = Math.hypot(w.x - me.x, w.y - me.y), f; if (d < best && (f = w.fq.filter(function (q) { return q[1] === k; })[0])) { best = d; r = [w.id, word(f[0])]; } }); return KNOWN[k] = r;
  }
  function short(A, k) { var s = who(A, k); return s ? (s[0] + " " + s[1]).trim() : ""; }
  // (the G3X writes the kind out)
  function full(A, k) { var s = AV.COM[mhz(k)]; if (s) return (s[0] + " " + s[2]).trim(); s = who(A, k); return s ? s[0] + " " + (LONG[s[1]] || s[1]) : ""; }
  // The station on a NAV frequency, or null. On the ground a real one is often out of reach; here it comes in within 40 miles (a localizer: 18), so that you can practice with it
  function heard(A, k) {
    if (!K || !A.brk.NAV) return null; var me = K.own(A), best = 1e9, r = null;
    LOC.forEach(function (q) { if (q.f !== k) return; var g = K.gc(me, q); if (g.d < 18 && g.d < best) { best = g.d; r = { id: q.id, name: q.name, loc: true, crs: q.crs, d: g.d, b: g.b, w: q }; } }); if (r) return r;
    K.each([me.x - 40, me.y - 40, me.x + 40, me.y + 40], null, function (w) { if (w.k !== "V" || /^(DME|TACAN)$/.test(w.t) || Math.round(w.f * 1000) !== k) return; var g = K.gc(me, w); if (g.d < 40 && g.d < best) { best = g.d; r = { id: w.id, name: K.sort(w), d: g.d, b: g.b, w: w }; } }); return r;
  }
  function navName(A, k) {
    var s = AV.NAV[mhz(k)]; if (s) return s.join(" "); if (!K) return ""; var me = K.own(A), best = 130, r = ""; LOC.forEach(function (q) { var g; if (q.f === k && (g = K.gc(me, q).d) < best) { best = g; r = q.id + " " + q.name; } });
    K.each([me.x - 130, me.y - 130, me.x + 130, me.y + 130], null, function (w) { if (w.k !== "V" || /^(DME|TACAN)$/.test(w.t) || Math.round(w.f * 1000) !== k) return; var d = Math.hypot(w.x - me.x, w.y - me.y); if (d < best) { best = d; r = w.id + " " + K.sort(w); } }); return r;
  }
  // Which way it is: to (the magnetic bearing to it), from (the radial you're on; a VOR's own north), and the needle for a course: -1 to 1 is all of it, + is to the right
  function where(A, s) {
    function near(a) { return mod(a + 180, 360) - 180; }
    if (s.loc) { var t = mod(s.b - K.vary(s.w), 360), o = near(t - s.crs), m = Math.round(t) || 360; return { to: m, from: mod(m + 179, 360) + 1, dev: clamp(o / 2.5, -1, 1), way: Math.abs(o) < 90 ? "TO" : "FR" }; }
    var rad = mod(K.gc(s.w, K.own(A)).b - (s.w.dec || 0), 360), from = Math.round(rad) || 360, x = near(rad - st(A).c.obs), to = Math.abs(x) > 90;
    return { to: mod(from + 179, 360) + 1, from: from, dev: clamp((to ? near(x - 180) : -x) / 10, -1, 1), way: to ? "TO" : "FR" };
  }

  /* ---------------- what each radio remembers ---------------- */
  var STORE = "chairFlyingRadios";
  function load() { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch (e) { return {}; } }
  function save(R) { try { localStorage.setItem(STORE, JSON.stringify({ t: R.t.user, c: R.c.user, n: R.c.nuser })); } catch (e) { /* only for this time then */ } }
  function st(A) {
    if (A.rad) return A.rad; var m = load();
    return A.rad = {
      t: { pg: "", user: m.t || [], rec: [], set: { ics: 50, isq: -1, mus: 50, cmm: 1, cim: 0, imm: 1, c3: 0, i3: 0, noise: 0, bass: 0, eq: 0, beep: 0, con: 0 }, at: 0, grp: 0, vt: -9, was: 0, up: 0 },
      c: { pg: "", user: m.c || [], nuser: m.n || [], rec: [], nrec: [], obs: 179, tf: "TO", cat: 0, item: [0, 0, 0, 0, 0], set: { isq: -1, ivol: 50, imute: 1, aux: 0, auxv: 50, auxm: 1, ics: 1, spk: 0, sp: 0, side: 0, brt: 0, con: 0 }, tm: { down: 0, left: 0, up: 0, on: "" }, vt: -9, was: 0, wasn: 0, up: 0, last: 0 }
    };
  }
  function note(l, k) { var i = l.indexOf(k); if (i >= 0) l.splice(i, 1); l.unshift(k); if (l.length > 20) l.length = 20; }
  // Each time it's drawn: which frequencies have been active, the timers, and back to the first page once it's been off
  function tick(A) {
    var R = st(A), c = R.c, d = clamp(A.t - c.last, 0, 5); c.last = A.t;
    [[R.t, A.up.gtr], [c, A.up.gnc]].forEach(function (q) { if (q[1] < q[0].up - 0.5) { q[0].pg = ""; q[0].vt = -9; } q[0].up = q[1]; });
    if (R.t.was !== A.com1.act) { R.t.was = A.com1.act; note(R.t.rec, A.com1.act); } if (c.was !== A.com2.act) { c.was = A.com2.act; note(c.rec, A.com2.act); } if (c.wasn !== A.nav2.act) { c.wasn = A.nav2.act; note(c.nrec, A.nav2.act); }
    if (c.tm.on === "down") c.tm.left -= d; else if (c.tm.on === "up") c.tm.up += d;
  }
  function swap(q) { var a = q.act; q.act = q.sby; q.sby = a; }
  function emerg(q) { if (q.act === EMERG) return; q.sby = q.act; q.act = EMERG; }
  function toSby(q, k) { q.sby = k; }
  function toAct(q, k) { q.sby = q.act; q.act = k; }

  /* ---------------- letters ---------------- */
  var g, HI = "#1c2050";
  // One line of small letters; on: dark on light, as the part you're changing is
  function W(s) { var n = 0, i; s = String(s); for (i = 0; i < s.length; i++) n += s[i] === "." ? 4 : 6; return n; }
  function say(s, x, y, o) {
    o = o || {}; var cw = o.cw || 1.95, w = W(s) * cw; if (o.max && w > o.max) { cw *= o.max / w; w = o.max; } if (o.al === "right") x -= w - cw; else if (o.al === "center") x -= (w - cw) / 2;
    if (o.on) { g.fillStyle = LC; g.fillRect(x - 2.5, y - 2.2, w - cw + 5, 7 * (o.ch || 2.05) + 4.4); } AV.dots(g, s, x, y, cw, o.ch || 2.05, o.on ? HI : LC, o.fat); return x + w;
  }
  function row(n) { return 5 + n * 20.5; }
  function bar(x, y, w, h, v) { g.strokeStyle = LC; g.lineWidth = 1.6; g.strokeRect(x, y, w, h); g.fillStyle = LC; g.fillRect(x + 3, y + 3, (w - 6) * clamp(v, 0, 1), h - 6); }
  // While you turn the volume: a bar over the page, for two seconds
  function volbar(A, name, q, x) { g.save(); g.fillStyle = "#3c4378"; g.fillRect(x, 4, 214, 80); g.strokeStyle = LC; g.lineWidth = 1.6; g.strokeRect(x, 4, 214, 80); say(name, x + 107, 16, { al: "center" }); say(q.lv + "%", x + 107, 62, { al: "center" }); bar(x + 16, 38, 182, 16, q.lv / 100); g.restore(); }
  function clock(s) { var n = Math.floor(Math.abs(s)), h = Math.floor(n / 3600); return h + ":" + two(Math.floor(n / 60) % 60) + ":" + two(n % 60); }

  /* ---------------- GTR 200 ---------------- */
  var TMENU = ["ICS VOL", "ICS SQ", "\u266b VOL", "SETUP", "USER FREQ", "ABOUT"];
  var TSET = [["COM MUTE \u266b", "cmm", ["OFF", "ON"]], ["COM ICS MUTE", "cim", ["OFF", "ON"]], ["ICS MUTE \u266b", "imm", ["OFF", "ON"]], ["COM 3D AUDIO", "c3", ["OFF", "ON"]], ["ICS 3D AUDIO", "i3", ["OFF", "ON"]], ["COCKPIT NOISE", "noise", ["NRML", "HIGH"]], ["BASS BOOST", "bass", ["OFF", "MED", "HIGH"]], ["EQUALIZER", "eq", ["OFF", "RCK", "CLS", "POP"]], ["KEY BEEPS", "beep", null, 0, 100, 5], ["CONTRAST", "con", null, -10, 10, 1]];
  // The groups of the frequency menu: yours, the recent ones, then the airports in the flight plan and the ones round you (ten at most)
  function groups(A) {
    var R = st(A).t, l = [{ n: "USER", f: R.user.map(function (u) { return [u.n || "NO NAME", u.k]; }) }, { n: "RECENT", f: R.rec.map(function (k) { return [short(A, k), k]; }) }], seen = {}, a = K ? K.S(A).fpl.map(function (w) { return w.k === "A" ? w : null; }).concat(airports(A, 10).map(function (e) { return e.w; })) : [];
    a.forEach(function (w) { if (!w || seen[w.id] || l.length > 11) return; var f = coms(w); if (!f.length) return; seen[w.id] = 1; l.push({ n: w.id, f: f.map(function (q) { return [word(q[0]), q[1]]; }) }); }); return l;
  }
  function openUser(R) { R.pg = "freq"; R.grp = 0; R.at = 0; }
  function form(R, i) { var u = R.user[i]; R.pg = "form"; R.ed = i; R.f = { n: ((u ? u.n : "") + "        ").slice(0, 8).split(""), k: u ? u.k : 118000 }; R.fi = 0; }
  // The form's places: eight letters, MHz, kHz, SAVE and DELETE
  function places(R) { return R.user[R.ed] ? 12 : 11; }
  function spinF(f, i, d, step) { var m = Math.floor(f.k / 1000), q = f.k % 1000; if (i) f.k = m * 1000 + step(q, d); else f.k = (mod(m + d - 118, 19) + 118) * 1000 + q; }
  function khz(q, d) { return mod(q + 25 * d, 1000); }
  function letter(c, d) { return ABC[mod(ABC.indexOf(c) + d, ABC.length)]; }

  function gtrKey(A, id) {
    var R = st(A).t, G, q; if (A.up.gtr < 2.6) return "off";
    if (id === "mon") { A.com1.mon = !A.com1.mon; return; }
    if (id === "menu") { R.pg = R.pg === "menu" ? "" : "menu"; R.at = 0; return; }
    if (id === "swap") { if (A.tx > 0 && A.mic === 1) return; if (R.pg === "freq") { G = groups(A)[R.grp]; q = G && G.f[R.at - (R.grp ? 0 : 1)]; if (!q) return; toAct(A.com1, q[1]); R.pg = ""; return; } swap(A.com1); return; }
    if (id === "k1") { if (!R.pg) openUser(R); else if (R.pg === "form") R.pg = "edit"; else if (R.pg === "edit") openUser(R); else if (R.pg === "setup" || R.pg === "about") { R.pg = "menu"; R.at = R.pg0 || 0; } else R.pg = ""; return; }
    if (id === "k2" && !R.pg) emerg(A.com1);
  }
  // w: "out" (the large knob), "in" (the small one) or "push"
  function gtrKnob(A, w, d) {
    var R = st(A).t, s = R.set, G, n, q; if (A.up.gtr < 2.6) return "off";
    if (!R.pg) { if (w === "push") { R.pg = "freq"; R.grp = groups(A).length > 2 ? 2 : 1; R.at = 0; } else tuneCom(A.com1, w === "out" ? d : 0, w === "in" ? d : 0, khz); return; }
    if (R.pg === "menu") {
      if (w === "out") R.at = clamp(R.at + d, 0, TMENU.length - 1); else if (w === "in") { if (R.at === 0) s.ics = clamp(s.ics + 5 * d, 0, 100); else if (R.at === 1) s.isq = clamp(s.isq + (s.isq < 0 || s.isq + 5 * d < 0 ? d : 5 * d), -1, 100); else if (R.at === 2) s.mus = clamp(s.mus + 5 * d, 0, 100); }
      else if (R.at > 2) { R.pg0 = R.at; if (R.at === 4) openUser(R); else { R.pg = R.at === 3 ? "setup" : "about"; R.at = 0; } } return;
    }
    if (R.pg === "setup") { if (w === "out") R.at = clamp(R.at + d, 0, TSET.length - 1); else if (w === "in") { q = TSET[R.at]; s[q[1]] = q[2] ? clamp(s[q[1]] + d, 0, q[2].length - 1) : clamp(s[q[1]] + d * q[5], q[3], q[4]); } return; }
    if (R.pg === "freq") {
      G = groups(A); if (w === "out") { R.grp = clamp(R.grp + d, 0, G.length - 1); R.at = 0; return; } n = G[R.grp].f.length + (R.grp ? 0 : 1); if (w === "in") { R.at = clamp(R.at + d, 0, Math.max(0, n - 1)); return; }
      if (!R.grp && !R.at) { R.pg = "edit"; R.at = 0; return; } q = G[R.grp].f[R.at - (R.grp ? 0 : 1)]; if (q) { toSby(A.com1, q[1]); R.pg = ""; } return;
    }
    if (R.pg === "edit") { if (w !== "push") R.at = clamp(R.at + d, 0, R.user.length); else if (R.at || R.user.length < 20) form(R, R.at - 1); else return "full"; return; }
    if (R.pg === "form") {
      n = places(R); if (w === "out") { R.fi = clamp(R.fi + d, 0, n - 1); return; }
      if (w === "in") { if (R.fi < 8) R.f.n[R.fi] = letter(R.f.n[R.fi], d); else if (R.fi < 10) spinF(R.f, R.fi - 8, d, khz); return; }
      if (R.fi < 8) R.fi = 8; else if (R.fi < 10) R.fi++; else { if (R.fi === 11) R.user.splice(R.ed, 1); else { q = { n: R.f.n.join("").trim(), k: R.f.k }; if (R.ed < 0) R.user.push(q); else R.user[R.ed] = q; } save(st(A)); openUser(R); }
    }
  }
  function tuneCom(q, a, b, step) { var m = Math.floor(q.sby / 1000), f = q.sby % 1000; if (a) m = mod(m + a - 118, 19) + 118; if (b) f = step(f, b); q.sby = m * 1000 + f; }
  function soft(t, y) { say(t, 4, y, { cw: Math.min(1.9, 42 / W(t)), ch: 2.3 }); }
  function scroll(at, n, rows) { return clamp(at - Math.floor(rows / 2), 0, Math.max(0, n - rows)); }
  // Its other pages. False: the normal page is up
  function gtr(g_, A) {
    g = g_; var R = st(A).t, s = R.set, i, y, l, G, n, t0, v; if (!R.pg) return false; g.fillStyle = "rgba(255,255,255,.35)"; g.fillRect(48, 6, 1.4, 76);
    if (R.pg === "menu") {
      say("ACT", 56, 8, { cw: 1.7 }); say(mhz(A.com1.act), 56, 28, { cw: 3.4, ch: 5, fat: true }); say(short(A, A.com1.act), 58, 69, { max: 170 }); g.fillStyle = "rgba(255,255,255,.35)"; g.fillRect(238, 6, 1.4, 76); soft("BACK", 11); t0 = scroll(R.at, TMENU.length, 4);
      for (i = 0; i < 4; i++) { n = t0 + i; v = n === 0 ? s.ics + "%" : n === 1 ? (s.isq < 0 ? "AUTO" : s.isq + "%") : n === 2 ? s.mus + "%" : ""; say(TMENU[n], 250, row(i), { on: n === R.at }); if (v) say(v, 466, row(i), { al: "right" }); } arrows(t0, TMENU.length, 4); return true;
    }
    if (R.pg === "setup") { soft("BACK", 11); t0 = scroll(R.at, TSET.length, 4); for (i = 0; i < 4; i++) { l = TSET[t0 + i]; v = s[l[1]]; say(l[0], 62, row(i), { on: t0 + i === R.at }); say(l[2] ? l[2][v] : l[1] === "beep" ? (v ? v + "%" : "OFF") : (v > 0 ? "+" : "") + v, 460, row(i), { al: "right" }); } arrows(t0, TSET.length, 4); return true; }
    if (R.pg === "about") { soft("BACK", 11); say("GTR 200", 62, row(0)); say("SERIAL NUMBER --------", 62, row(1.5)); say("SOFTWARE VERSION ----", 62, row(2.5)); return true; }
    if (R.pg === "freq") {
      soft("BACK", 11); G = groups(A); R.grp = clamp(R.grp, 0, G.length - 1); t0 = scroll(R.grp, G.length, 4); for (i = 0; i < 4 && G[t0 + i]; i++) say(G[t0 + i].n, 58, row(i), { on: t0 + i === R.grp }); g.fillStyle = "rgba(255,255,255,.35)"; g.fillRect(146, 6, 1.4, 76);
      l = G[R.grp].f; if (!R.grp) l = [["EDIT", 0]].concat(l); R.at = clamp(R.at, 0, Math.max(0, l.length - 1)); t0 = scroll(R.at, l.length, 4); if (!l.length) say("NONE", 160, row(1)); for (i = 0; i < 4 && l[t0 + i]; i++) { v = l[t0 + i]; say(v[0] || "-", 158, row(i), { on: t0 + i === R.at, max: 172 }); if (v[1]) say(mhz(v[1]), 460, row(i), { al: "right" }); } arrows(t0, l.length, 4); return true;
    }
    if (R.pg === "edit") { soft("BACK", 11); l = [["ADD", 0]].concat(R.user.map(function (u) { return [u.n || "NO NAME", u.k]; })); t0 = scroll(R.at, l.length, 4); for (i = 0; i < 4 && l[t0 + i]; i++) { v = l[t0 + i]; if (v[1]) { say("EDIT", 62, row(i), { on: t0 + i === R.at }); say(v[0], 130, row(i), { max: 190 }); say(mhz(v[1]), 460, row(i), { al: "right" }); } else say(v[0], 62, row(i), { on: t0 + i === R.at }); } arrows(t0, l.length, 4); return true; }
    soft("CANCEL", 11); say("NAME", 62, 12); for (i = 0; i < 8; i++) { say(R.f.n[i] === " " ? "_" : R.f.n[i], 130 + i * 19, 9, { cw: 2.5, ch: 2.9, on: R.fi === i }); }
    say("FREQ", 62, 40); v = mhz(R.f.k); say(v.slice(0, 3), 130, 37, { cw: 2.5, ch: 2.9, on: R.fi === 8 }); say(".", 177, 37, { cw: 2.5, ch: 2.9 }); say(v.slice(4), 188, 37, { cw: 2.5, ch: 2.9, on: R.fi === 9 }); say("SAVE", 130, 66, { on: R.fi === 10 }); if (R.user[R.ed]) say("DELETE", 210, 66, { on: R.fi === 11 }); return true;
  }
  function arrows(t0, n, rows) { g.fillStyle = LC; if (t0 > 0) tri(472, 9, -1); if (t0 + rows < n) tri(472, 79, 1); }
  function tri(x, y, d) { g.beginPath(); g.moveTo(x - 4.5, y - d * 3); g.lineTo(x + 4.5, y - d * 3); g.lineTo(x, y + d * 4); g.closePath(); g.fill(); }

  /* ---------------- GNC 255 ---------------- */
  var CATS = ["COM FREQ LIST", "NAV FREQ LIST", "ICS CONFIG", "SYS CONFIG", "TMR CONFIG"];
  var ITEMS = [["RECENT FREQS", "USER FREQS", "DATABASE", "NEAREST APT", "NEAREST ACC", "NEAREST FSS", "NEAREST WX"], ["RECENT FREQS", "USER FREQS", "DATABASE", "NEAREST VOR"], ["ADJUST INTRCOM", "AUX AUDIO", "INTRCOM ON/OFF", "SPEAKER ON/OFF"], ["COM SPACING", "COM SIDETONE", "DSPL BRT", "DSPL CONTRAST", "DATABASE INFO", "LOAD DATABASE", "SOFTWARE VER", "SERIAL NUMBER"], ["COUNT DOWN", "COUNT UP"]];
  // Pages with numbers to change: [its name, its place in set, its words, or its lowest, highest and step]
  var CONF = {
    "2,0": [["SQ", "isq", null, -1, 100, 5], ["VOL", "ivol", null, 0, 100, 5], ["MUTE ON RX", "imute", ["OFF", "ON"]]], "2,1": [["AUX", "aux", ["OFF", "ON"]], ["VOL", "auxv", null, 0, 100, 5], ["MUTE ON RX", "auxm", ["OFF", "ON"]]], "2,2": [["INTERCOM", "ics", ["OFF", "ON"]]], "2,3": [["SPEAKER", "spk", ["OFF", "ON"]]],
    "3,0": [["SPACING", "sp", ["25 KHZ", "8.33 KHZ"]]], "3,1": [["SIDETONE OFFSET", "side", null, -10, 10, 1]], "3,2": [["BRIGHTNESS", "brt", null, -10, 100, 1]], "3,3": [["CONTRAST", "con", null, -50, 50, 1]]
  };
  // One step of the kHz: 25, or with 8.33 spacing the next channel's name (.000 .005 .010 .015 .025 ...)
  function chan(c) { return c.set.sp ? function (q, d) { var l = [0, 5, 10, 15], b = Math.floor(q / 25), i = l.indexOf(q % 25), n = mod(b * 4 + Math.max(0, i) + d, 160); return Math.floor(n / 4) * 25 + l[n % 4]; } : khz; }
  function nz(q, d) { return mod(q + 50 * d, 1000); }
  function isNav(A) { return A.gncMode === "NAV"; }
  function box(A) { return isNav(A) ? A.nav2 : A.com2; }
  function types(w, nav) {      // what an identifier has: [what, [frequencies]]
    var l = [], by = {}; if (w.loc) return [["LOC", [w.f]]]; if (nav) return w.k === "V" ? [["VOR", [Math.round(w.f * 1000)]]] : LOC.filter(function (q) { return w.id === "K" + q.apt; }).map(function (q) { return [q.name, [q.f]]; });
    coms(w).forEach(function (f) { var t = word(f[0]); if (!by[t]) l.push(by[t] = [t, []]); by[t][1].push(f[1]); }); return l;
  }
  function find(id, nav) { var l = (K && K.BY[id] || []).filter(function (w) { return nav ? w.k === "V" && !/^(DME|TACAN)$/.test(w.t) || w.k === "A" && types(w, true).length : w.k === "A" && coms(w).length; }); if (nav) l = l.concat(LOC.filter(function (q) { return q.id === id; })); return l; }
  function lookup(A, nav) { var c = st(A).c, e = airports(A, 1)[0], w = null; if (nav && K) { w = K.nearest(A, "radv", function (q) { return q.k === "V" && !/^(DME|TACAN)$/.test(q.t); }, null, 25)[0]; if (w) w = w.w; } else if (e) w = e.w; c.pg = "id"; c.nav = nav; c.id = ((w ? w.id : "") + "     ").slice(0, 5).split(""); c.fi = 0; c.hit = null; c.miss = false; }
  function nearList(A, k) {
    if (!K) return []; if (k === 3) return airports(A, 25).map(function (e) { var f = coms(e.w), m = f.filter(function (q) { return /^(Tower|CTAF|UNICOM)/.test(q[0]); })[0] || f[0]; return [e.w.id + " " + word(m[0]), m[1], e.d]; });
    if (k === 6) return K.nearest(A, "radwx", function (w) { return w.k === "A" && coms(w).some(function (f) { return /^(ATIS|AWOS|ASOS)/.test(f[0]); }); }, null, 25).map(function (e) { var f = coms(e.w).filter(function (q) { return /^(ATIS|AWOS|ASOS)/.test(q[0]); })[0]; return [e.w.id + " " + word(f[0].split("-")[0]), f[1], e.d]; });
    var l = []; K.nearRad(A, k === 4 ? "ctr" : "fss").forEach(function (e) { e.f.forEach(function (f) { if (!/RX/.test(f) && +f >= 118 && +f < 137) l.push([e.n.toUpperCase() + (k === 4 ? " CTR" : " FSS"), Math.round(+f * 1000), e.d]); }); }); return l;
  }
  function listOf(A) {
    var c = st(A).c, nav = c.cat === 1, k = c.item[c.cat]; function nm(q) { return [nav ? navName(A, q) : short(A, q), q]; }
    if (k === 0) return (nav ? c.nrec : c.rec).map(nm); if (k === 1) return (nav ? c.nuser : c.user).map(function (u) { return [u.n + (u.t ? " " + u.t : ""), u.k]; });
    return nav ? K.nearest(A, "radv", function (q) { return q.k === "V" && !/^(DME|TACAN)$/.test(q.t); }, null, 25).map(function (e) { return [e.w.id + " " + K.sort(e.w), Math.round(e.w.f * 1000), e.d]; }) : nearList(A, k);
  }
  function users(c) { return c.cat === 1 ? c.nuser : c.user; }
  var CT = ["", "ATIS", "AWOS", "TWR", "GND", "CTAF", "UNI", "APP", "DEP", "CLR", "FSS"], NT = ["", "VOR", "DME", "LOC", "ILS"];
  function edit(c, i) { var u = users(c)[i]; c.pg = "uedit"; c.ed = i; c.fi = 0; c.f = { k: u ? u.k : c.cat === 1 ? 108000 : 118000, n: ((u ? u.n : "") + "      ").slice(0, 6).split(""), t: u ? u.t || "" : "" }; }
  function set(A, k) { if (st(A).c.pg === "id" ? st(A).c.nav : st(A).c.cat === 1) { A.gncMode = "NAV"; toSby(A.nav2, k); } else { A.gncMode = "COM"; toSby(A.com2, k); } st(A).c.pg = ""; }
  function hitF(c) { var t = c.hit && c.hit.l[c.hit.i]; return t ? t[1][c.hit.j || 0] : 0; }
  // (each frequency of each kind in turn)
  function turnHit(h, d) { var n = 0, all = []; h.l.forEach(function (t, i) { t[1].forEach(function (f, j) { if (i === h.i && j === (h.j || 0)) n = all.length; all.push([i, j]); }); }); n = clamp(n + d, 0, all.length - 1); h.i = all[n][0]; h.j = all[n][1]; }

  function gncKey(A, id) {
    var R = st(A), c = R.c, l, t, w, q; if (A.up.gnc < 0.6) return "off"; if (A.up.gnc < 8.5) { A.up.gnc = 8.5; return; }                    // (any key goes on from its first page)
    if (id === "mon") { A.com2.mon = !A.com2.mon; return; }
    if (id === "cn") { c.pg = ""; A.gncMode = isNav(A) ? "COM" : "NAV"; return; }
    if (id === "obs") { c.pg = c.pg === "obs" ? "" : "obs"; return; }
    if (id === "tf") { q = heard(A, A.nav2.act); if (c.pg !== "tf") { if (q && q.loc) return "loc"; c.pg = "tf"; } else c.tf = c.tf === "TO" ? "FR" : "TO"; return; }
    if (id === "func") { c.pg = !c.pg || c.pg === "obs" || c.pg === "tf" || c.pg === "id" && !c.func ? "func" : ""; c.func = c.pg === "func"; return; }
    if (id === "swap") {
      if (c.pg === "list") { l = listOf(A)[c.at]; if (!l) return; q = c.cat === 1 ? A.nav2 : A.com2; A.gncMode = c.cat === 1 ? "NAV" : "COM"; toAct(q, l[1]); c.pg = ""; return; } if (c.pg === "id" && hitF(c)) { q = c.nav ? A.nav2 : A.com2; A.gncMode = c.nav ? "NAV" : "COM"; toAct(q, hitF(c)); c.pg = ""; return; }
      if (A.tx > 0 && A.mic === 2 && !isNav(A)) return; swap(box(A)); return;
    }
    if (id === "clr") {
      if (c.pg === "list" && c.item[c.cat] === 1 && users(c)[c.at] && !c.del) { c.del = true; return; } if (c.del) { c.del = false; return; }
      if (c.pg === "timer") { t = c.tm; if (c.item[4]) t.up = 0; else t.left = t.down; if (t.on === (c.item[4] ? "up" : "down")) t.on = ""; if (c.fi >= 0) c.fi = -1; return; }
      if (c.pg === "conf") { c.set = c.keep; c.pg = "func"; return; } if (c.pg === "id" && c.hit) { c.hit = null; return; } if (c.pg === "uedit") { c.pg = "list"; return; } if (c.pg === "id" ? c.func : c.pg === "list" || c.pg === "info") { c.pg = "func"; return; } c.pg = ""; return;
    }
    if (id === "ent") {
      if (c.pg === "func") { l = c.cat + "," + c.item[c.cat]; c.fi = 0; c.at = 0; c.del = false; if (CONF[l]) { c.pg = "conf"; c.keep = JSON.parse(JSON.stringify(c.set)); if (l === "2,0" && !c.set.ics) { c.pg = "func"; return "ics"; } } else if (c.cat === 3) c.pg = "info"; else if (c.cat === 4) { c.pg = "timer"; c.fi = -1; } else if (c.item[c.cat] === 2) { lookup(A, c.cat === 1); } else c.pg = "list"; return; }
      if (c.pg === "list") { if (c.del) { users(c).splice(c.at, 1); c.at = 0; c.del = false; save(R); return; } l = listOf(A)[c.at]; if (l) set(A, l[1]); else if (c.item[c.cat] === 1) edit(c, -1); return; }
      if (c.pg === "id") { if (c.hit) { set(A, hitF(c)); return; } l = find(c.id.join("").trim(), c.nav); if (!l.length) { c.miss = true; return; } w = []; l.forEach(function (e) { types(e, c.nav).forEach(function (q) { w.push([l.length > 1 && e.loc ? e.name : q[0], q[1]]); }); }); c.hit = { l: w, i: 0, j: 0 }; c.miss = false; return; }
      if (c.pg === "conf") { c.pg = "func"; return; }
      if (c.pg === "uedit") { q = { n: c.f.n.join("").trim(), k: c.f.k, t: c.f.t }; if (c.ed < 0) users(c).push(q); else users(c)[c.ed] = q; save(R); c.pg = "list"; c.at = c.ed < 0 ? users(c).length - 1 : c.ed; return; }
      if (c.pg === "timer") { t = c.tm; if (c.fi >= 0) { c.fi = -1; t.left = t.down; return; } q = c.item[4] ? "up" : "down"; if (t.on === q) t.on = ""; else { if (q === "down" && !t.left && !t.down) return "time"; t.on = q; } return; }
    }
  }
  function gncKnob(A, w, d) {
    var R = st(A), c = R.c, n, q, l, v; if (A.up.gnc < 0.6) return "off"; if (A.up.gnc < 8.5) { if (w === "push") A.up.gnc = 8.5; return; }
    if (c.pg === "obs" && w !== "push") { c.obs = mod(c.obs + d * (w === "out" ? 10 : 1) - 1, 360) + 1; return; }
    if (!c.pg || c.pg === "obs" || c.pg === "tf") {
      if (w === "push") { c.func = false; lookup(A, isNav(A)); return; } if (!isNav(A)) return tuneCom(A.com2, w === "out" ? d : 0, w === "in" ? d : 0, chan(c)); q = A.nav2; n = Math.floor(q.sby / 1000); v = q.sby % 1000; if (w === "out") n = mod(n + d - 108, 10) + 108; else v = nz(v, d); q.sby = n * 1000 + v; return;
    }
    if (c.pg === "func") { if (w === "out") c.cat = clamp(c.cat + d, 0, 4); else if (w === "in") c.item[c.cat] = clamp(c.item[c.cat] + d, 0, ITEMS[c.cat].length - 1); else gncKey(A, "ent"); return; }
    if (c.pg === "list") { c.del = false; if (w === "push") { if (c.item[c.cat] === 1) { if (!users(c)[c.at] && users(c).length >= 15) return "full"; edit(c, users(c)[c.at] ? c.at : -1); } return; } n = listOf(A).length - (c.item[c.cat] === 1 && users(c).length < 15 ? 0 : 1); c.at = clamp(c.at + d, 0, Math.max(0, n)); return; }
    if (c.pg === "id") { if (w === "push") return gncKey(A, "ent"); if (c.hit) { turnHit(c.hit, d); return; } c.miss = false; if (w === "out") c.fi = clamp(c.fi + d, 0, 4); else c.id[c.fi] = letter(c.id[c.fi], d); return; }
    if (c.pg === "conf") { l = CONF[c.cat + "," + c.item[c.cat]]; if (w === "out") c.fi = clamp(c.fi + d, 0, l.length - 1); else if (w === "in") { q = l[c.fi]; v = c.set[q[1]]; c.set[q[1]] = q[2] ? clamp(v + d, 0, q[2].length - 1) : clamp(v + (q[1] === "isq" && (v < 0 || v + d * q[5] < 0) ? d : d * q[5]), q[3], q[4]); } return; }
    if (c.pg === "uedit") { if (w === "push") return; if (w === "out") { c.fi = clamp(c.fi + d, 0, 8); return; } if (c.fi < 2) { if (c.cat === 1) { n = Math.floor(c.f.k / 1000); v = c.f.k % 1000; c.f.k = c.fi ? n * 1000 + nz(v, d) : (mod(n + d - 108, 10) + 108) * 1000 + v; } else spinF(c.f, c.fi, d, chan(c)); } else if (c.fi < 8) c.f.n[c.fi - 2] = letter(c.f.n[c.fi - 2], d); else { l = c.cat === 1 ? NT : CT; c.f.t = l[mod(l.indexOf(c.f.t) + d, l.length)]; } return; }
    if (c.pg === "timer" && !c.item[4]) { q = c.tm; if (w === "push") { if (q.on !== "down") c.fi = c.fi < 0 ? 1 : -1; if (c.fi < 0) q.left = q.down; return; } if (c.fi < 0) return; if (w === "out") { c.fi = clamp(c.fi + d, 0, 2); return; } l = [Math.floor(q.down / 3600), Math.floor(q.down / 60) % 60, q.down % 60]; l[c.fi] = mod(l[c.fi] + d, c.fi ? 60 : 10); q.down = q.left = l[0] * 3600 + l[1] * 60 + l[2]; }
  }
  function cdi(x, y, dev, on) {      // five dots a side, the triangle in the middle, and the bar
    for (var i = -5; i <= 5; i++) if (i) { g.beginPath(); g.arc(x + i * 17, y, 2.6, 0, 7); g.fillStyle = LC; g.fill(); } g.beginPath(); g.moveTo(x - 7, y + 7); g.lineTo(x + 7, y + 7); g.lineTo(x, y - 6); g.closePath(); g.strokeStyle = LC; g.lineWidth = 1.6; g.stroke(); if (on) { g.fillStyle = LC; g.fillRect(x + dev * 85 - 2.5, y - 12, 5, 24); }
  }
  function deg(n) { return ("00" + Math.round(n)).slice(-3) + "\u00b0"; }
  function gnc(g_, A) {
    g = g_; var c = st(A).c, s = c.set, l, i, t0, q, v, x, y, p, k; if (!c.pg) return false;
    if (c.pg === "obs" || c.pg === "tf") {
      q = heard(A, A.nav2.act); p = q ? where(A, q) : null; k = mhz(A.nav2.act).slice(0, 6); say("NAV", 10, 8); say(k, 10, 34, { cw: 3.4, ch: 4.4, fat: true }); say(q ? q.id : "---", 10, 68.5);
      if (c.pg === "obs") { say("OBS", 172, 8); say(q && q.loc ? deg(q.crs) : deg(c.obs), 166, 34, { cw: 3.6, ch: 4.6, fat: true }); say(q && q.loc ? "LOC" : p ? p.way : "--", 172, 70, { cw: 1.8, ch: 1.8 }); cdi(368, 36, p ? p.dev : 0, !!p); if (!q) say("NO SIGNAL", 368, 66, { al: "center" }); if (st(A).t) { x = short(A, A.com2.act); if (q && x) say(x, 368, 66, { al: "center" }); } return true; }
      if (q && q.loc) { p = null; } say(c.tf === "TO" ? "TO" : "FR", 172, 8); say(p ? deg(c.tf === "TO" ? p.to : p.from) : "---", 166, 26, { cw: 3.6, ch: 4.6, fat: true }); say(p ? c.tf === "TO" ? "BEARING" : "RADIAL" : "NO SIGNAL", 292, 32);
      v = q && A.gs > 5 ? q.d / A.gs * 60 : -1; say("DST", 172, 70); say(q ? q.d.toFixed(1) + "NM" : "--.-NM", 214, 70); say(p ? deg(c.tf === "TO" ? p.to : p.from) : "---\u00b0", 304, 70); say(v < 0 ? "-:--" : Math.floor(v / 60) + ":" + two(Math.floor(v % 60)), 362, 70); say(Math.round(A.gs) + "KT", 470, 70, { al: "right" }); return true;
    }
    if (c.pg === "func") {
      say("FUNCTION", 10, row(0)); say(CATS[c.cat], 460, row(0), { al: "right", on: true }); g.fillStyle = LC; q = 460 - (W(CATS[c.cat]) - 1) * 1.95 - 9; g.save(); g.translate(q, 12); g.rotate(Math.PI / 2); if (c.cat) tri(0, 0, 1); g.restore(); g.save(); g.translate(471, 12); g.rotate(-Math.PI / 2); if (c.cat < 4) tri(0, 0, 1); g.restore();
      l = ITEMS[c.cat]; t0 = scroll(c.item[c.cat], l.length, 3); for (i = 0; i < 3 && l[t0 + i]; i++) say(l[t0 + i], 30, row(i + 1), { on: t0 + i === c.item[c.cat] }); say((c.item[c.cat] + 1) + "/" + l.length, 466, row(3), { al: "right" }); return true;
    }
    if (c.pg === "list") {
      l = listOf(A); q = l[c.at]; say((c.cat ? "NAV " : "COM ") + ITEMS[c.cat][c.item[c.cat]], 10, row(0)); say(l.length ? Math.min(c.at + 1, l.length + 1) + "/" + (l.length + (c.item[c.cat] === 1 && l.length < 15 ? 1 : 0)) : "", 466, row(0), { al: "right" });
      if (!q) { say(c.item[c.cat] === 1 ? "NEW: PUSH THE KNOB" : "NONE", 10, 42); return true; } say(mhz(q[1]), 10, 29, { cw: 3.8, ch: 5, fat: true }); say(q[0], 190, 36, { cw: 2.3, ch: 2.6, max: 280 }); if (c.del) { say("DELETE?  ENT YES  CLR NO", 10, row(3.12), { on: true }); return true; } say("ENT STBY", 10, row(3.12)); if (q[2] !== undefined) say(q[2].toFixed(1) + "NM", 466, row(3.12), { al: "right" }); return true;
    }
    if (c.pg === "id") {
      say(c.nav ? "NAV DATABASE" : "COM DATABASE", 10, row(0)); for (i = 0; i < 5; i++) say(c.id[i] === " " ? "_" : c.id[i], 12 + i * 25, 32, { cw: 3.4, ch: 4, on: !c.hit && c.fi === i }); if (c.miss) { say("NOT IN DATABASE", 170, 40); return true; }
      if (c.hit) { q = c.hit.l[c.hit.i]; say(q[0] + (q[1].length > 1 ? "+" : ""), 170, 40, { cw: 2.3, ch: 2.6, on: true, max: 110 }); say(mhz(hitF(c)), 466, 32, { cw: 3.4, ch: 4.4, fat: true, al: "right" }); say("ENT STBY", 10, row(3.12)); } else { l = find(c.id.join("").trim(), c.nav)[0]; if (l) say(String(l.loc ? l.apt + " " + l.name : l.name).toUpperCase(), 170, 40, { max: 296 }); say("ENT", 10, row(3.12)); } return true;
    }
    if (c.pg === "conf") {
      say(ITEMS[c.cat][c.item[c.cat]], 10, row(0)); l = CONF[c.cat + "," + c.item[c.cat]]; l.forEach(function (e, n) { v = s[e[1]]; v = e[2] ? e[2][v] : e[1] === "isq" ? (v < 0 ? "AUTO" : v + "%") : /vol|auxv/.test(e[1]) ? v + "%" : (v > 0 && e[3] < 0 ? "+" : "") + v; if (l.length === 1) { say(e[0], 10, 42); say(v, 466, 36, { cw: 2.8, ch: 3.3, al: "right", on: true }); } else { say(e[0], 10, row(n + 1)); say(v, 466, row(n + 1), { al: "right", on: c.fi === n }); } }); if (l.length === 1) say("ENT SAVE  CLR CANCEL", 10, row(3.12)); return true;
    }
    if (c.pg === "info") {
      k = c.item[3]; say(ITEMS[3][k], 10, row(0)); q = AV._g.DB; if (k === 4) { say("CYCLE " + (q ? q.nav : "----"), 10, row(1.3)); say("EXPIRES " + (q ? AV._g.short2(q.navEnd) : "----"), 10, row(2.4)); } else if (k === 5) { say("NO USB DRIVE FOUND", 10, row(1.6)); } else if (k === 6) { say("COM 3.02", 10, row(1.3)); say("NAV 3.02", 10, row(2.4)); } else say("ID ----------", 10, row(1.6)); return true;
    }
    if (c.pg === "uedit") {
      say(c.ed < 0 ? "NEW FREQUENCY" : "EDIT FREQUENCY", 10, row(0)); v = mhz(c.f.k); say(v.slice(0, 3), 12, 30, { cw: 3.2, ch: 4, on: c.fi === 0 }); say(".", 73, 30, { cw: 3.2, ch: 4 }); say(v.slice(4), 90, 30, { cw: 3.2, ch: 4, on: c.fi === 1 }); for (i = 0; i < 6; i++) say(c.f.n[i] === " " ? "_" : c.f.n[i], 180 + i * 23, 32, { cw: 3, ch: 3.6, on: c.fi === i + 2 }); say(c.f.t || "TYPE", 466, 34, { cw: 2.5, ch: 3, al: "right", on: c.fi === 8 }); say("ENT SAVE  CLR CANCEL", 10, row(3.12)); return true;
    }
    if (c.pg === "timer") {
      q = c.tm; k = c.item[4]; say(ITEMS[4][k], 10, row(0)); v = k ? q.up : q.left; if (c.fi >= 0) { l = [String(Math.floor(q.down / 3600)), two(Math.floor(q.down / 60) % 60), two(q.down % 60)]; x = 150; l.forEach(function (e, n) { x = say(e, x, 32, { cw: 4, ch: 5, on: c.fi === n }) + 4; if (n < 2) x = say(":", x - 2, 32, { cw: 4, ch: 5 }) + 2; }); } else say(clock(v), 240, 32, { cw: 4, ch: 5, fat: true, al: "center", on: v < 0 && !k });
      say(c.fi >= 0 ? "ENT SET" : q.on === (k ? "up" : "down") ? "ENT STOP  CLR RESET" : k ? "ENT START  CLR RESET" : "ENT START  PUSH SET", 10, row(3.12)); return true;
    }
    return false;
  }
  // On the normal pages: SQ or ID left of the active frequency, the timer at the lower right, and the volume's bar while you turn it
  function extra(g_, A, n) {
    g = g_; var R = st(A), c = R.c, t; if (n === 1) { if (A.com1.sq && !live(A, 1)) say("SQ", 53, 12, { cw: 1.9, ch: 2 }); if (A.t - R.t.vt < 2) volbar(A, "COM VOLUME", A.com1, 262); else if (A.t < R.t.vt) R.t.vt = -9; return; }
    if (isNav(A) ? A.nav2.id : A.com2.sq && !live(A, 2)) say(isNav(A) ? "ID" : "SQ", 10, 12, { cw: 1.9, ch: 2 }); if (A.t - c.vt < 2) volbar(A, c.vn ? "NAV VOLUME" : "COM VOLUME", c.vn ? A.nav2 : A.com2, 262); else if (A.t < c.vt) c.vt = -9;
    t = c.tm; if (t.on && !(A.t - c.vt < 2)) { var v = t.on === "up" ? t.up : t.left; g.fillStyle = "#575f99"; g.fillRect(300, 58, 178, 24); say(clock(v), 474, 61.5, { cw: 2.36, ch: 2.5, al: "right", on: v < 0 }); }
  }
  function live(A, n) { return A.tx > 0 && A.mic === n || A.rx === n || A.rxs === n; }      // (TX or RX stands there)
  function timing(A) { return !!st(A).c.tm.on; }

  /* ---------------- the volume knobs ---------------- */
  // which: "com1", "com2" or "nav2". The COM ones also switch their radio on and off, past the click at the end
  function volume(A, which, d) {
    var q = A[which], R = st(A); if (which !== "nav2") { if (!q.vol) { if (d > 0) { q.vol = true; q.lv = Math.max(5, Math.min(q.lv, 5)); return "on"; } return; } if (d < 0 && q.lv <= 0) { q.vol = false; return "off"; } }
    q.lv = clamp(q.lv + d * 5, 0, 100); if (which === "com1") R.t.vt = A.t; else { R.c.vt = A.t; R.c.vn = which === "nav2"; }
  }
  // How loud that is, next to how loud the app has always been: that's halfway
  function loud(q) { return q.vol === false ? 0 : Math.min(1.7, Math.pow(q.lv / 50, 1.4)); }

  // Its first page is up, or another: the names under the frequencies, and tapping the standby one to type it, are only for the first
  function plain(A, n) { return !st(A)[n === 1 ? "t" : "c"].pg; }

  // What the knob's outer ring, its inner one and a push do now, for the little box: [outer, inner, push]
  function roles(A, n) {
    var R = st(A), p = R[n === 1 ? "t" : "c"].pg, c = R.c, u;
    if (n === 1) return !p ? ["MHz", "kHz", "Lists"] : p === "menu" ? ["line", "change", "Open"] : p === "setup" ? ["line", "change", ""] : p === "freq" ? ["group", "line", R.t.grp || R.t.at ? "Use" : "Open"] : p === "edit" ? ["line", "line", "Open"] : p === "form" ? ["place", R.t.fi > 9 ? "" : "change", "Next"] : ["", "", ""];
    if (!p || p === "tf") return ["MHz", "kHz", "Search"]; if (p === "obs") return ["10\u00b0", "1\u00b0", "Search"]; if (p === "func") return ["group", "line", "Open"]; if (p === "id") return c.hit ? ["next", "next", "Use"] : ["place", "letter", "Enter"];
    if (p === "list") { u = c.item[c.cat] === 1; return ["next", "next", u ? "Edit" : ""]; } if (p === "conf") return [CONF[c.cat + "," + c.item[c.cat]].length > 1 ? "line" : "", "change", ""]; if (p === "uedit") return ["place", "change", ""]; if (p === "timer" && !c.item[4]) return c.fi < 0 ? ["", "", "Set"] : ["place", "change", "Done"]; return ["", "", ""];
  }

  window.ChairFlyingRadios = {
    state: st, tick: tick, short: short, full: full, navName: navName, heard: heard, where: where, gtr: gtr, gnc: gnc, extra: extra, plain: plain, timing: timing, volume: volume, loud: loud,
    key: function (A, id) { return id.slice(0, 3) === "gtr" ? gtrKey(A, id.slice(4)) : gncKey(A, id.slice(4)); },
    knob: function (A, n, w, d) { return n === 1 ? gtrKnob(A, w, d) : gncKnob(A, w, d); },
    // Held: the emergency frequency goes active
    hold: function (A, id) { var c = id === "gtr-swap" ? A.com1 : id === "gnc-swap" ? A.com2 : null; if (!c || (c === A.com1 ? A.up.gtr < 2.6 : A.up.gnc < 8.5)) return false; if (c === A.com2) A.gncMode = "COM"; st(A)[c === A.com1 ? "t" : "c"].pg = ""; emerg(c); return true; },
    LOC: LOC, groups: groups, find: find, roles: roles
  };
})();
