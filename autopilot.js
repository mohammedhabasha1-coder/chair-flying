/*
  CHAIR FLYING - the autopilot's panel (Garmin GMC 507) and its flight director: which mode every key brings up,
  what it goes back to, what's armed and what's active, as the G3X Touch pilot's guide has it (190-01754-00 Rev. AB,
  section 9; page numbers are that guide's). In the cockpit the airplane only taxies, so nothing flies it there: this is for learning
  the keys. On a practice flight (ifr.js, A.fly) it's flown by command(). avionics.js draws the status line and the command bars from line() and bars().
*/
(function () {
  "use strict";
  var AV = window.ChairFlyingAvionics; if (!AV) return;
  var VY = 76;                                        // (IAS mode on the ground starts from Vy, p. 331: the Y on the speed tape)
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  // fd: the flight director is on. ap: the autopilot flies. lat, ver: the active modes. la, va: the armed ones. ref: what the vertical mode holds. fl: when a mode came up by itself (it flashes, p. 322). off: when the autopilot was switched off
  function st(A) { return A.fd || (A.fd = { fd: false, ap: false, lat: "ROL", ver: "PIT", la: "", va: "", ref: 0, base: 0, fl: { lat: -99, ver: -99 }, off: -99 }); }
  function alt(A) { return AV.altOf(A, A.baro); }
  function pitch(A) { return A.fly ? Math.round(A.fly.pitch * 2) / 2 : 2.4; }      // (how the airplane sits on its wheels: avionics.js draws it so. In the air, on a practice flight of ifr.js: what it is now)
  // Can it work at all? It needs its panel, the attitude and the servos
  function ready(A) { return A.up.gmc > 2 && AV.attOk(A) && A.brk.ADAHRS; }
  function guide(A) { return AV._g.guide(A); }
  function lit(A) { var s = st(A), l = []; if (s.fd) { l.push("FD"); if (s.lat === "GPS" || s.la === "GPS") l.push(s.va === "GP" || s.ver === "GP" ? "APR" : "NAV"); else if (/^(HDG|TRK|LVL)$/.test(s.lat)) l.push(s.lat); if (s.la === "GPS" && /^(HDG|TRK)$/.test(s.lat)) l.push(s.lat); if (/^(ALT|VS|IAS)$/.test(s.ver)) l.push(s.ver); } if (s.ap) l.push("AP"); A.ap = l.join(" "); }
  // What a vertical mode starts from
  function start(A, v) { var s = st(A); s.ver = v; s.ref = v === "ALT" ? Math.round(alt(A) / 10) * 10 : v === "PIT" ? pitch(A) : v === "IAS" ? A.fly ? Math.round(A.fly.ias) : VY : v === "VS" && A.fly ? Math.round(A.fly.vs / 100) * 100 : 0; s.base = s.ref; if (s.va !== "GP") s.va = /^(PIT|VS|IAS)$/.test(v) ? "ALTS" : ""; }
  function on(A) { var s = st(A); if (s.fd) return; s.fd = true; s.lat = "ROL"; s.la = ""; s.va = ""; start(A, "PIT"); }
  // Lateral navigation: needs a course to follow. More than one dot off (half of the needle's way): only armed (p. 341)
  function nav(A) { var N = guide(A), s = st(A); if (!N || N.test) return false; on(A); if (Math.abs(N.dev) > 0.5) s.la = "GPS"; else { s.lat = "GPS"; s.la = ""; } return true; }
  // An approach with a glidepath is loaded (LPV, LNAV/VNAV or LNAV+V)
  function path(A) { var K = window.ChairFlyingGPS && window.ChairFlyingGPS.kit, N = guide(A); return !!N && (typeof N.gp === "number" || /^(LPV|L\/VNAV|LNAV\+V)$/.test(N.phase)) || !!(K && A.gps && K.S(A).fpl.some(function (w) { return w.grp && w.grp.t === "A" && w.grp.gpa && /^(LPV|L\/VNAV|LNAV\+V|LP\+V|VISUAL)$/.test(w.grp.lv); })); }

  // A key. Gives back a word when it can't do what it's asked, so that the panel can say why
  function key(A, k) {
    if (A.up.gmc <= 2) return "off"; var s = st(A), was; if (!ready(A)) return "align"; if (k === "YD") return "yd"; if (s.off > A.t) s.off = -99;
    if (k === "AP" || k === "LVL") { if (!A.brk["AP SERVO"]) return "servo"; }
    if (k === "AP") { if (s.ap) { s.ap = false; s.off = A.t; lit(A); return "cut"; } on(A); s.ap = true; s.off = -99; }
    else if (k === "FD") { if (s.ap) return "fd"; if (s.fd) { s.fd = false; s.la = s.va = ""; } else on(A); }
    else if (k === "LVL") { was = s.fd && s.lat === "LVL"; on(A); s.la = s.va = ""; if (was) { s.lat = "ROL"; start(A, "PIT"); } else { s.lat = s.ver = "LVL"; s.ap = true; s.off = -99; } }
    else if (k === "HDG" || k === "TRK") { was = s.fd && s.lat === k; on(A); s.lat = was ? "ROL" : k; if (s.ver === "LVL") start(A, "PIT"); if (s.ver === "GP" || was && s.va === "GP") { s.va = ""; start(A, "PIT"); } }
    else if (k === "NAV") {
      if (s.va === "GP" || s.ver === "GP") { if (s.ver === "GP") { s.va = ""; start(A, "PIT"); } else s.va = /^(PIT|VS|IAS)$/.test(s.ver) ? "ALTS" : ""; }      // (the first press only takes the glidepath away, p. 349)
      else if (s.fd && s.lat === "GPS") s.lat = "ROL"; else if (s.fd && s.la === "GPS") s.la = ""; else { if (!nav(A)) return "nav"; if (s.lat === "LVL") s.lat = "ROL"; if (s.ver === "LVL") start(A, "PIT"); }
    } else if (k === "APR") {
      if (s.fd && (s.va === "GP" || s.ver === "GP")) { if (s.ver === "GP") { s.va = ""; start(A, "PIT"); } s.va = ""; s.la = ""; if (s.lat === "GPS") s.lat = "ROL"; if (/^(PIT|VS|IAS)$/.test(s.ver)) s.va = "ALTS"; }
      else { if (!guide(A) || !path(A)) return guide(A) ? "apr" : "nav"; if (!nav(A)) return "nav"; if (s.lat === "LVL") s.lat = "ROL"; if (s.ver === "LVL") start(A, "PIT"); s.va = "GP"; }
    } else if (k === "VNAV") return "vnav";
    else { was = s.fd && s.ver === k; on(A); if (s.lat === "LVL") s.lat = "ROL"; if (s.ver === "LVL" && was) was = false; start(A, was ? "PIT" : k); }
    lit(A);
  }
  // The NOSE UP / DN wheel: one notch (up: 1). A slower speed is nose up
  function wheel(A, d) {
    if (A.up.gmc <= 2) return "off"; var s = st(A); if (!s.fd || !/^(PIT|ALT|VS|IAS)$/.test(s.ver)) return "wheel";
    if (s.ver === "PIT") s.ref = clamp(Math.round((s.ref + 0.5 * d) * 10) / 10, -15, 20); else if (s.ver === "ALT") s.ref = clamp(s.ref + 10 * d, s.base - 200, s.base + 200); else if (s.ver === "VS") s.ref = clamp(s.ref + 100 * d, -3000, 3000); else s.ref = clamp(s.ref - d, 45, 130);
  }
  // Each time it's drawn: armed modes that come up, and what drops out when something's lost
  function tick(A) {
    var s = st(A), N; if (s.fd && !ready(A)) { if (s.ap) s.off = A.t; s.fd = s.ap = false; s.la = s.va = ""; lit(A); return; } if (s.ap && !A.brk["AP SERVO"]) { s.ap = false; s.off = A.t; lit(A); } if (!s.fd) return;
    if (s.la === "GPS" || s.lat === "GPS") {
      N = guide(A); if (!N || N.test) { if (s.lat === "GPS") { s.lat = "ROL"; s.fl.lat = A.t; } s.la = ""; if (s.va === "GP") s.va = /^(PIT|VS|IAS)$/.test(s.ver) ? "ALTS" : ""; lit(A); }
      else if (s.la === "GPS" && Math.abs(N.dev) <= 0.5) { s.lat = "GPS"; s.la = ""; s.fl.lat = A.t; lit(A); }
    }
    // (only in the air: the glidepath, once it's armed, the course is captured and it has come down to you)
    if (A.fly && s.va === "GP" && s.lat === "GPS" && (N = guide(A)) && typeof N.gp === "number" && Math.abs(N.gp) < 0.25) { s.ver = "GP"; s.va = ""; s.fl.ver = A.t; lit(A); }
    if (A.fly && s.ver === "GP" && !((N = guide(A)) && typeof N.gp === "number")) { start(A, "PIT"); s.fl.ver = A.t; lit(A); }
    if (A.fly && s.va === "GP" && /^(PIT|VS|IAS)$/.test(s.ver) && Math.abs(A.altSel - alt(A)) < 50) { s.ver = "ALT"; s.ref = s.base = A.altSel; s.fl.ver = A.t; lit(A); }      // (it levels off there too, with the glidepath still armed)
    if (s.va === "ALTS" && Math.abs(A.altSel - alt(A)) < 50) { s.ver = "ALT"; s.va = ""; s.ref = s.base = A.altSel; s.fl.ver = A.t; lit(A); }
  }
  // The status line: { ap, off, la, lat, ver, ref: [number, unit], va, fl, fv }
  function line(A) {
    tick(A); var s = st(A), o = A.t - s.off; if (o >= 0 && o < 3 && !s.ap) { if (!s.fd) return { off: A.t % 0.8 < 0.5 }; } else o = -1; if (!s.fd) return null; function fl(q) { var d = A.t - s.fl[q]; return d >= 0 && d < 10 && A.t % 0.8 > 0.5; }
    var r = s.ver === "ALT" ? [String(s.ref), "FT"] : s.ver === "VS" ? [(s.ref > 0 ? "+" : "") + s.ref, "FPM"] : s.ver === "IAS" ? [String(s.ref), "KT"] : null;
    return { ap: s.ap, off: o >= 0 && A.t % 0.8 < 0.5, la: s.la, lat: s.lat, ver: s.ver, ref: r, va: s.va, fl: fl("lat"), fv: fl("ver") };
  }
  // In the air (ifr.js flies): the bank and the climb its modes ask for. K: the GPS, for the glidepath's own height
  function command(A) {
    var s = st(A), N, h = A.pos.hdg - 1, b = 0, v = 0, a = alt(A), K = window.ChairFlyingGPS, q; function off(x) { return ((x - h + 540) % 360 + 360) % 360 - 180; }
    if (s.lat === "HDG" || s.lat === "TRK") b = off(A.bug) * 1.2; else if (s.lat === "GPS" && (N = guide(A))) { q = K && K.nav(A); b = A.fly.track ? ((A.fly.track() - A.pos.hdg - 2.12 + 540) % 360 + 360) % 360 - 180 : off(N.dtk) + clamp(N.dev * 45, -45, 45); b *= 1.2; }
    if (s.ver === "ALT") v = (s.ref - a) * 8; else if (s.ver === "VS") v = s.ref; else if (s.ver === "PIT") v = (s.ref - 1) * A.fly.ias * 1.77; else if (s.ver === "IAS") v = A.altSel > a ? 600 : -600;
    else if (s.ver === "GP" && (q = K && K.nav(A)) && q.gp && q.gp.alt) v = -A.gs * 101.27 * Math.tan((q.gp.gpa || 3) * Math.PI / 180) + clamp((q.gp.alt - A.elev) * 6, -500, 500);
    return { bank: clamp(b, -22, 22), vs: clamp(v, -900, 800) };
  }
  // Where the command bars stand from the airplane symbol: { p: degrees up, r: degrees of bank, full: filled in (the autopilot flies) }, or null
  function bars(A) {
    var s = st(A), N, p, r = 0, h = A.pos.hdg - 1; if (!s.fd || !AV.attOk(A)) return null; function off(a) { return ((a - h + 540) % 360 + 360) % 360 - 180; }
    if (s.lat === "HDG" || s.lat === "TRK") r = clamp(off(A.bug), -20, 20); else if (s.lat === "GPS" && (N = guide(A))) r = clamp(off(N.dtk) + clamp(N.dev * 45, -45, 45), -20, 20);
    if (A.fly) { N = command(A); return { p: clamp((N.vs - A.fly.vs) / 110, -8, 8), r: N.bank - A.fly.bank, full: s.ap }; }
    p = s.ver === "PIT" ? s.ref - pitch(A) : s.ver === "ALT" ? clamp((s.ref - alt(A)) * 0.05, -5, 5) : s.ver === "VS" ? clamp(s.ref / 100 * 0.8, -10, 10) : 0; return { p: p, r: r, full: s.ap };
  }
  var WHY = {
    off: "The autopilot's panel has no power.", align: "Not yet: the autopilot waits until the attitude is ready.", servo: "The AP SERVO breaker is out: the autopilot can't engage.", fd: "With the autopilot on, the FD key does nothing.",
    nav: "NAV needs a course to follow: set a flight plan or Direct-to first.", apr: "APR needs an approach with a glidepath in the flight plan.", vnav: "VNAV needs a descent to follow in the flight plan. There isn't one here.", yd: "YD does nothing here: it's for a yaw damper.", wheel: "The wheel changes PIT, VS, IAS or ALT. Turn one of those on first.", cut: "Autopilot off."
  };
  window.ChairFlyingAP = { state: st, key: key, wheel: wheel, line: line, bars: bars, command: command, lit: lit, tick: tick, ready: ready, why: function (w) { return WHY[w] || ""; } };
})();
