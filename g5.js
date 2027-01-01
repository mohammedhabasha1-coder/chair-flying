/*
  CHAIR FLYING - the Garmin G5's knob and power button: its menu, the backlight, the HSI page and running on its own battery.
  From the G5 pilot's guide for light sport aircraft (190-02072-00 Rev. N; page numbers are that guide's). avionics.js draws
  its flight page and asks here for the rest. The picture is 640 x 452, as there. For practice on the ground only.
*/
(function () {
  "use strict";
  var AV = window.ChairFlyingAvionics; if (!AV || !AV._g) return;
  var Q = AV._g, T = Q.T, P = Q.P, box = Q.box, line = Q.line, poly = Q.poly, ring = Q.ring, CY = "#35e4e6", MG = "#f46cf4", WH = "#ffffff", BK = "#0b0e13", U = Math.PI / 180;
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function mod(a, n) { return (a % n + n) % n; }
  // hsi: that page is up. m: "" none, "menu", "set" (a number is being changed, w says which), "light", "setup", "ptr". i: where the frame is
  function st(A) { return A.g5m || (A.g5m = { hsi: false, m: "", i: 0, w: "", light: 100, auto: true, ptr: [0, 0], n: 0, at: 0 }); }
  function on(A) { return A.up.g5 >= 6.5; }
  function kit() { return window.ChairFlyingGPS && window.ChairFlyingGPS.kit; }
  function obs(A) { var K = kit(), N = K && A.gps && Q.linked(A) ? K.nav(A) : null; return N && K.S(A).obs !== null ? N : null; }
  function items(A) { var s = st(A), l = [["back", "Back"], ["hdg", "Heading"]]; if (obs(A)) l.push(["crs", "Course"]); l.push(["alt", "Altitude"]); return s.hsi ? l.concat([["pfd", "PFD"], ["setup", "Setup"]]) : l.concat([["pit", "Pitch"], ["hsi", "HSI"]]); }
  function deg(n) { return ("00" + Math.round(n)).slice(-3) + "\u00b0"; }
  function hdg(A) { return Math.round(mod(A.pos.hdg - 1, 360)) || 360; }
  function value(A, k) { var K = kit(), N; if (k === "hdg") return deg(A.bug); if (k === "alt") return A.altSel + "ft"; if (k === "pit") return (A.pOff >= 0 || !A.pOff ? "+" : "") + (A.pOff || 0).toFixed(1) + "\u00b0"; if (k === "crs" && (N = obs(A))) return deg(K.mag(K.S(A).obs, N.w)); return ""; }
  function change(A, k, d) { var K = kit(), N, p; if (k === "hdg") A.bug = mod(A.bug + d - 1, 360) + 1; else if (k === "alt") A.altSel = clamp(A.altSel + 100 * d, 0, 18000); else if (k === "pit") A.pOff = clamp(Math.round(((A.pOff || 0) + 0.1 * d) * 10) / 10, -5, 5); else if (k === "crs" && (N = obs(A))) { p = K.S(A); p.obs = K.tru(mod(K.mag(p.obs, N.w) + d - 1, 360) + 1, N.w); } }
  // The knob: turned (d), pushed, or held in
  function knob(A, w, d, baro) {
    var s = st(A), l, k; if (keep(A)) return; if (!on(A)) return "off";
    if (w === "hold") { if (s.m === "set") { sync(A, s.w); return "sync"; } if (s.hsi && !s.m) { sync(A, "hdg"); return "sync"; } return; }
    if (w !== "push") {
      if (!s.m) { if (s.hsi) change(A, "hdg", d); else baro(d); } else if (s.m === "menu") s.i = clamp(s.i + d, 0, items(A).length - 1); else if (s.m === "set") change(A, s.w, d); else if (s.m === "light") { s.auto = false; s.light = clamp(s.light + 5 * d, 5, 100); } else if (s.m === "setup") s.i = clamp(s.i + d, 0, 2); else if (s.m === "ptr") s.p = clamp(s.p + d, 0, 1); return;
    }
    if (!s.m) { s.m = "menu"; s.i = 1; return; } if (s.m === "light" || s.m === "set") { s.m = ""; return; }
    if (s.m === "setup") { if (!s.i) { s.m = "menu"; s.i = items(A).length - 1; } else { s.m = "ptr"; s.n = s.i - 1; s.p = s.ptr[s.n]; } return; } if (s.m === "ptr") { s.ptr[s.n] = s.p; s.m = "setup"; return; }
    l = items(A); k = (l[s.i] || l[0])[0]; if (k === "back") s.m = ""; else if (k === "hsi" || k === "pfd") { s.hsi = k === "hsi"; s.m = ""; } else if (k === "setup") { s.m = "setup"; s.i = 0; } else { s.m = "set"; s.w = k; }
  }
  function sync(A, k) { var K = kit(), N; if (k === "hdg") A.bug = hdg(A); else if (k === "alt") A.altSel = clamp(Math.round(AV.altOf(A, A.baro) / 10) * 10, 0, 18000); else if (k === "pit") A.pOff = 0; else if (k === "crs" && (N = obs(A))) K.S(A).obs = K.mod(N.tb, 360); }
  // External power lost: any key, and it goes on on its own battery
  function keep(A) { if (!(A.g5bat > 0)) return false; A.g5keep = true; A.g5bat = 0; return true; }
  // The power button: the backlight; again, by itself (auto) or by hand. Held in for five seconds: off
  function power(A) { var s = st(A); if (A.g5off) { A.g5off = false; return "on"; } if (keep(A)) return; if (!on(A)) return "off"; if (s.m === "light") s.auto = !s.auto; else s.m = "light"; }
  function off(A) { if (A.up.g5 < 1 || A.g5off) return false; A.g5off = true; A.g5bat = 0; A.g5keep = false; A.g5m = null; return true; }

  function shade(g, y0, y1) { var q = g.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, "#4a5058"); q.addColorStop(0.3, "#1d2126"); q.addColorStop(1, "#07090c"); return q; }
  // The menu and the small windows, over whichever page is up
  function over(g, A) {
    var s = st(A), l, i, t0, x, a, n; if (A.g5bat > 0) return; if (!s.auto && s.light < 100) { g.fillStyle = "rgba(0,0,0," + ((100 - s.light) / 125).toFixed(3) + ")"; g.fillRect(0, 0, 640, 452); }
    if (s.m === "menu") {
      l = items(A); s.i = clamp(s.i, 0, l.length - 1); t0 = clamp(s.i - 3, 0, Math.max(0, l.length - 4)); box(g, 4, 330, 632, 118, 6, BK, "#c8ced3", 2.4);
      for (i = 0; i < 4 && l[t0 + i]; i++) { x = 10 + i * 156; a = l[t0 + i]; box(g, x, 337, 151, 92, 6, shade(g, 337, 429), t0 + i === s.i ? CY : "#6c757d", t0 + i === s.i ? 5 : 2); T(g, a[1], x + 75.5, 359, 25, WH, "center", "bold", 138); icon(g, A, a[0], x + 75.5, 400); }
      g.fillStyle = "#434a51"; g.fillRect(12, 435, 616, 7); g.fillStyle = "#d3d8dc"; g.fillRect(12 + 616 * t0 / l.length, 435, 616 * Math.min(4, l.length) / l.length, 7);
    } else if (s.m === "set") win(g, { hdg: "Select Heading", alt: "Select Altitude", pit: "Pitch Offset", crs: "Course" }[s.w], value(A, s.w));
    else if (s.m === "light") { win(g, "Backlight", s.auto ? "Auto" : s.light + "%"); box(g, 222, 434, 196, 9, 2, "#23282d", "#8b949b", 1.2); g.fillStyle = CY; g.fillRect(224, 436, 192 * s.light / 100, 5); }
    else if (s.m === "setup" || s.m === "ptr") {
      box(g, 4, 178, 632, 270, 6, BK, "#c8ced3", 2.4); g.fillStyle = shade(g, 180, 218); g.fillRect(6, 180, 628, 38); T(g, "Setup", 320, 200, 27, WH, "center");
      ["Back", "Bearing Pointer 1", "Bearing Pointer 2"].forEach(function (w, n) { var y = 224 + n * 74; box(g, 12, y, 616, 68, 4, "#0d1013", s.i === n && s.m === "setup" ? CY : "#4b535a", s.i === n && s.m === "setup" ? 5 : 1.6); if (!n) { back(g, 48, y + 34); T(g, w, 92, y + 35, 26); } else { T(g, w, 30, y + 35, 25); box(g, 380, y + 9, 236, 50, 5, shade(g, y + 9, y + 59), "#7d878f", 2); T(g, s.ptr[n - 1] ? "GPS" : "None", 498, y + 35, 25, WH, "center"); } });
      if (s.m === "ptr") { box(g, 190, 226, 260, 178, 8, BK, "#c8ced3", 3); T(g, "Bearing Pointer " + (s.n + 1), 320, 252, 25, WH, "center"); ["None", "GPS"].forEach(function (w, n) { box(g, 202, 278 + n * 60, 236, 54, 4, "#12161a", s.p === n ? CY : "#4b535a", s.p === n ? 5 : 1.6); T(g, w, 222, 306 + n * 60, 27); }); }
    }
  }
  function win(g, name, v) { box(g, 206, 328, 228, 120, 10, shade(g, 328, 448), "#c8ced3", 3); T(g, name, 320, 352, 26, WH, "center", "bold", 212); T(g, v, 320, 400, 40, CY, "center", "bold", 210); }
  function back(g, x, y) { g.beginPath(); g.moveTo(x + 24, y + 13); g.bezierCurveTo(x + 26, y - 10, x + 4, y - 11, x - 8, y - 5); g.strokeStyle = "#54b9ea"; g.lineWidth = 7; g.stroke(); poly(g, [[x - 26, y - 2], [x - 6, y - 17], [x - 4, y + 9]], "#54b9ea"); }
  function icon(g, A, k, x, y) {
    if (k === "back") back(g, x, y - 2); else if (k === "hsi") { ring(g, x, y, 21, WH, 3); for (var i = 0; i < 8; i++) line(g, x + 17 * Math.cos(i * 45 * U), y + 17 * Math.sin(i * 45 * U), x + 21 * Math.cos(i * 45 * U), y + 21 * Math.sin(i * 45 * U), WH, 3); line(g, x, y - 13, x, y + 13, MG, 4); }
    else if (k === "pfd") { g.fillStyle = "#2b8fe0"; g.fillRect(x - 24, y - 20, 48, 22); g.fillStyle = "#9a6326"; g.fillRect(x - 24, y + 2, 48, 18); line(g, x - 15, y + 2, x + 15, y + 2, "#f4e33a", 4); } else if (k === "setup") { g.save(); g.translate(x, y); g.rotate(0.78); g.fillStyle = "#d5dade"; g.fillRect(-4, -20, 8, 40); g.rotate(-1.56); g.fillStyle = "#63d23a"; g.fillRect(-4, -20, 8, 40); g.restore(); } else T(g, value(A, k), x, y, 28, CY, "center", "bold", 138);
  }

  /* ---------------- the HSI page (p. 26) ---------------- */
  function hsi(g, A, N) {
    var s = st(A), cx = 320, cy = 252, R = 186, h = A.pos.hdg - 1, i, a, lined = A.up.g5 > 17; g.fillStyle = "#000"; g.fillRect(0, 0, 640, 452); function sp(a, r0, r1, col, w) { line(g, cx + r0 * Math.sin(a), cy - r0 * Math.cos(a), cx + r1 * Math.sin(a), cy - r1 * Math.cos(a), col, w); }
    for (i = 0; i < 8; i++) sp(i * 45 * U, R + 4, R + (i ? 14 : 8), WH, 4); if (!lined) { T(g, "HDG", cx, cy, 34, "#ffe21a", "center"); return; }
    for (i = 0; i < 72; i++) sp((i * 5 - h) * U, R, R - (i % 2 ? 10 : 19), WH, i % 2 ? 3 : 4); ["N", "3", "6", "E", "12", "15", "S", "21", "24", "W", "30", "33"].forEach(function (c, n) { a = (n * 30 - h) * U; g.save(); g.translate(cx + 148 * Math.sin(a), cy - 148 * Math.cos(a)); g.rotate(a); T(g, c, 0, 0, 34, WH, "center"); g.restore(); });
    a = (A.bug - h) * U; g.save(); g.translate(cx, cy); g.rotate(a); poly(g, [[-18, -R - 5], [-18, -R + 13], [-8, -R + 13], [0, -R + 2], [8, -R + 13], [18, -R + 13], [18, -R - 5]], CY); g.restore();
    if (N) {
      s.ptr.forEach(function (q, n) { if (!q || N.brg === null || N.brg === undefined) return; g.save(); g.translate(cx, cy); g.rotate((N.brg - h) * U); (n ? [-4.5, 4.5] : [0]).forEach(function (d) { line(g, d, 126, d, 100, CY, 3.4); line(g, d, -100, d, -126, CY, 3.4); }); line(g, 0, -130, -11, -114, CY, 3.4); line(g, 0, -130, 11, -114, CY, 3.4); g.restore(); }); if (s.ptr[0] || s.ptr[1]) ring(g, cx, cy, 98, "rgba(255,255,255,.6)", 2);
      g.save(); g.translate(cx, cy); g.rotate((N.dtk - h) * U); var d = clamp(N.dev, -1.08, 1.08) * 76; line(g, 0, R - 8, 0, 100, MG, 8); line(g, 0, -100, 0, -R + 40, MG, 8); poly(g, [[0, -R + 6], [-19, -R + 44], [19, -R + 44]], MG); [-76, -38, 38, 76].forEach(function (x) { ring(g, x, 0, 6, WH, 3); }); line(g, d, -92, d, 92, MG, 8); poly(g, N.to ? [[0, -60], [-16, -32], [16, -32]] : [[0, 60], [-16, 32], [16, 32]], MG); g.restore();
      T(g, "GPS", cx - 58, cy - 50, 26, MG, "center"); T(g, N.phase, cx + 58, cy - 50, 26, MG, "center"); if (N.mode) T(g, N.mode, cx + 58, cy + 50, 24, MG, "center"); box(g, 512, 4, 124, 62, 3, BK, WH, 2.6); T(g, "DIST NM", 574, 18, 19, WH, "center"); T(g, N.dis < 99.95 ? N.dis.toFixed(1) : String(Math.round(N.dis)), 574, 46, 31, MG, "center"); box(g, 4, 412, 150, 36, 3, BK, WH, 2.6); T(g, N.mode === "OBS" ? "OBS" : "DTK", 12, 431, 21); T(g, deg(N.dtk), 146, 431, 29, MG, "right");
    }
    poly(g, [[cx, cy - 29], [cx + 6, cy - 21], [cx + 6, cy - 6], [cx + 28, cy + 6], [cx + 28, cy + 12], [cx + 6, cy + 7], [cx + 5, cy + 19], [cx + 12, cy + 25], [cx + 12, cy + 29], [cx - 12, cy + 29], [cx - 12, cy + 25], [cx - 5, cy + 19], [cx - 6, cy + 7], [cx - 28, cy + 12], [cx - 28, cy + 6], [cx - 6, cy - 6], [cx - 6, cy - 21]], WH);
    line(g, cx, cy - R - 2, cx, cy - R + 22, "#e98a3c", 4); box(g, cx - 43, 3, 86, 40, 4, BK, WH, 2.8); T(g, deg(h <= 0 ? h + 360 : h), cx + 3, 24, 33, WH, "center"); box(g, 4, 4, 122, 34, 3, BK, WH, 2.6); T(g, "GS", 12, 22, 20); T(g, Math.round(A.gs) + "kt", 118, 22, 26, MG, "right");
    box(g, 510, 412, 126, 36, 3, BK, WH, 2.6); poly(g, [[518, 420], [518, 440], [527, 440], [522, 430], [527, 420]], CY); T(g, deg(A.bug), 628, 431, 29, CY, "right");
  }
  window.ChairFlyingG5 = { state: st, knob: knob, power: power, off: off, over: over, hsi: hsi, on: on, value: value };
})();
