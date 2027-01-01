/*
  CHAIR FLYING - the panel in 3D.
  The Alpha Trainer's instrument panel and switch console as real parts: raised units, keys, knobs,
  toggles, the ignition key, rockers, breakers and lamps, with the live Garmin screens (avionics.js).
  scene.js puts it in the cabin and draws it; cockpit.js works it.

  Everything is in the panel's own units (x right, y down, h = out of the panel toward you): the G3X
  is 1,000 wide. FACE and CONS say where the two surfaces sit in the airplane (feet; nose +x, up +y,
  right +z). The lettering is painted once (paintFace, paintCons) and laid on; raised parts wear the
  same picture. Laid out from the user's photos of N388EA.
*/
(function panel() {
  "use strict";
  var AV = window.ChairFlyingAvionics, rr = AV.rr;
  var FONT = '"DejaVu Sans","Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif';

  // Where things are (panel units), measured off the user's photo of the panel laid out flat. A unit's box is its front, ...S its screen
  var G3X = [155, 275, 972, 701], G3XS = [234.5, 353, 813, 488], G5 = [1201, 176, 305, 320], G5S = [1224, 235, 254, 180], KG5 = [1463, 471],
    GMC = [571.5, 67.5, 583, 188], GMCF = [583, 67.5, 560, 188], GNC = [1212, 523, 560, 148], GNCS = [1344, 540.3, 275, 50], GNX = [1213, 680, 560, 180], GNXS = [1260, 692, 421, 143],
    GTR = [1213, 867.5, 560, 121], GTRS = [1351.7, 888.5, 273, 50], CON = [786, 1219, 426, 981];
  // How far they stand out of the panel: the G3X, the G5, the autopilot's panel, the radios, and the keys on them
  var H3 = 37, H5 = 65, HA = 30, HR = 31, HK = 6;

  // The smaller things on the panel, from the same photo: the airbrake control's plate and its knob, the ELT's remote switch, the
  // baggage placard, the trim lights' plate (its middle line) and its 20 lights (the top of the row, how far apart),
  // and the outlines of the two brackets that hold the bins' lips
  var ABR = [1555, 283, 203, 203], ABK = [1656, 439], ELT = [1829, 789, 117, 190], BAG = [825.7, 1183, 354.4, 62], TRIM = [-42.5, 362, 123.5, 536], TRIMX = 18, LEDS = { y: 472, d: 9.03 },
    BRACKETS = [[[-116, 958], [-78, 959], [-67, 966], [-60, 979], [-55, 998], [-46, 1010], [-31, 1016], [-106, 1013], [-114, 1005]], [[2105, 938], [2082, 939], [2070, 947], [2063, 961], [2058, 981], [2052, 999], [2044, 1010], [2050, 1012], [2093, 1013], [2101, 1005]]];
  function lerp2(a, b, t) { return a + (b - a) * t; }

  // The two surfaces. o = the point (feet) at panel units (x0, y0); lean = degrees from upright; s = feet per unit.
  function surface(o, x0, y0, lean, s) {
    var a = lean * Math.PI / 180;
    return { o: o, x0: x0, y0: y0, s: s, r: [0, 0, 1], d: [-Math.sin(a), -Math.cos(a), 0], n: [-Math.cos(a), Math.sin(a), 0] };
  }
  var S = 0.00093, TOP = -40, BOTTOM = 1250;                      // the panel's top edge and the foot of its placards
  var FACE = surface([2.652, 0.79, 0], 1000, TOP, 0.4, S), CONS = surface([2.632, -0.414, 0.007], 1000, 1215, 30.5, 0.00087);
  // Panel units -> the airplane's feet, and the same as a matrix
  function point(P, x, y, h) {
    var a = (x - P.x0) * P.s, b = (y - P.y0) * P.s, c = (h || 0) * P.s;
    return [0, 1, 2].map(function (i) { return P.o[i] + P.r[i] * a + P.d[i] * b + P.n[i] * c; });
  }
  function matrix(P) {
    var o = point(P, 0, 0, 0), s = P.s;
    return new Float32Array([P.r[0] * s, P.r[1] * s, P.r[2] * s, 0, P.d[0] * s, P.d[1] * s, P.d[2] * s, 0, P.n[0] * s, P.n[1] * s, P.n[2] * s, 0, o[0], o[1], o[2], 1]);
  }
  // The panel's outline, measured off the user's photo: arch(d) = its top edge d units out from the middle, negative to the left (it's flat, then
  // comes down like a bell, and runs on past the panel's ends over the side bins); ends(y) = its two ends, all but upright, and
  // edge(k) = the line down each of them with its small round top corner (k: 0 left, 1 right); low(x) = its bottom edge, that sweeps down
  // to the console in the middle; foot(x) = the same, straight across behind that part. The placards are on a tab under the middle.
  var MID = 495;
  // a smooth line through the points P (from left to right) that never swings past them
  function through(P) {
    var n = P.length - 1, S = P.map(function (q, i) { if (!i || i === n) { var c = i ? P[n - 1] : P[1]; return (c[1] - q[1]) / (c[0] - q[0]); } var a = P[i - 1], b = P[i + 1], u = (q[1] - a[1]) / (q[0] - a[0]), v = (b[1] - q[1]) / (b[0] - q[0]); return u * v > 0 ? 2 * u * v / (u + v) : 0; });
    return function (x) {
      x = clamp(x, P[0][0], P[n][0]); var k = 0; while (k < n - 1 && x > P[k + 1][0]) k++;
      var a = P[k], b = P[k + 1], h = b[0] - a[0], t = (x - a[0]) / h, m = 1 - t;
      return (1 + 2 * t) * m * m * a[1] + t * m * m * h * S[k] + t * t * (3 - 2 * t) * b[1] - t * t * m * h * S[k + 1];
    };
  }
  // (the cover over it isn't quite the same on the two sides)
  var arch = through([[-1700, 468], [-1360, 409], [-1170, 362], [-1100, 327], [-1000, 289], [-900, 245], [-800, 194], [-700, 137], [-600, 82], [-500, 37], [-400, 3], [-300, -21], [-200, -36], [0, -46],
    [200, -35], [300, -21], [400, 3], [500, 33], [600, 70], [700, 116], [800, 171], [900, 225], [1000, 273], [1100, 317], [1170, 344], [1360, 395], [1700, 460]]);
  function ends(y) { return [-111 - (y - 329) * 0.0085, 2117.4 - 0.00005 * (y - 500) * (y - 500)]; }
  function top(x) { var t = clamp((Math.abs(x - 1000) - 1010) / 70, 0, 1); return arch(x - 1000) + 32 * t * t * (3 - 2 * t); }     // (toward the ends it drops away a little under the cover's edge)
  function edge(k) {
    var p = [[[-80, 0], [-93, 364], [-103, 373.5], [-109, 380], [-112, 389]], [[2080, 0], [2095, 350], [2106, 357.5], [2113, 367], [2116.4, 380]]][k], i, y; p[0][1] = top(p[0][0]);
    for (i = 0; i <= 6; i++) { y = 403 + (END_Y - 8 - 403) * i / 6; p.push([ends(y)[k], y]); }
    return p;
  }
  var lowL = through([[-125, 1013], [-30, 1016.5], [100, 1022.5], [200, 1030], [300, 1040], [400, 1056], [500, 1077], [600, 1109], [700, 1166], [803, 1250], [850, 1292]]),
    lowR = through([[1160, 1284], [1207, 1250], [1300, 1190], [1400, 1130], [1500, 1083], [1600, 1050], [1700, 1028], [1800, 1013.5], [1860, 1008.5], [1950, 1007], [2050, 1012], [2130, 1013]]);
  function low(x) { return Math.min(BOTTOM, x < 1005 ? lowL(x) : lowR(x)); }
  function foot(x) { return x < 220 || x > 1780 ? low(x) : lerp2(low(220), low(1780), (x - 220) / 1560); }
  // The part with the placards under the middle: from the panel's bottom edge it sweeps down to the console in one curve on each side
  function tab() {
    var p = [[1780, 960]], i, x;
    for (i = 0; i <= 28; i++) { x = 1780 - 573 * i / 28; p.push([x, low(x)]); }
    for (i = 0; i <= 28; i++) { x = 803 - 583 * i / 28; p.push([x, low(x)]); }
    p.push([220, 960]); return p;
  }
  var END_Y = 1013;                                                 // where the ends meet the bottom edge
  function outline(n) {
    var p = [], k = Math.max(8, Math.round(n * 0.42)), i, a, b, x;
    for (i = 0; i <= k; i++) { x = 2080 - 2160 * i / k; p.push([x, top(x)]); }
    p = p.concat(edge(0).slice(1));
    for (i = 0, a = ends(END_Y)[0] + 8, b = ends(END_Y)[1] - 8; i <= k; i++) { x = a + (b - a) * i / k; p.push([x, foot(x)]); }
    return p.concat(edge(1).reverse().slice(0, -1));
  }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  /* ---------------- the lettering and everything flat ---------------- */

  var g = null, K = 1, REL = { now: [] };            // REL: the raised keys and plates found while painting [x, y, w, h, how high, corner, a push button?]
  function T(s, x, y, px, col, al, w) { g.font = (w || "bold") + " " + px + "px " + FONT; g.fillStyle = col || "#e9edf0"; g.textAlign = al || "center"; g.textBaseline = "middle"; g.fillText(s, x, y); }
  // Lettering by its capitals: their middle is at y, and it's exactly as wide as on the real panel (wide), whatever font the device has
  var SANS = 'Arial,"Helvetica Neue",Helvetica,Roboto,sans-serif', PALE = "#d9dddf", WHITE = "#eff1f1", CREAM = "#e8e2cf", INK = "#b6bcc0";
  function cap(s, x, y, px, wide, col, al, w, f) {
    g.font = (w || "600") + " " + px + "px " + (f || FONT); g.fillStyle = col || INK; g.textAlign = al || "center"; g.textBaseline = "alphabetic";
    g.save(); g.translate(x, y + px * 0.358); if (wide) g.scale(wide / g.measureText(s).width, 1); g.fillText(s, 0, 0); g.restore();
  }
  function gar(s, x, y, px, wide, col) { cap(s, x, y, px, wide, col || PALE, null, "bold", SANS); }      // (the Garmin units' own letters)
  function logo(x, y, wide) { gar("GARMIN", x, y, wide * 0.224, wide, "#c0c5c8"); }
  function area(p, f) { g.beginPath(); p.forEach(function (q, i) { g[i ? "lineTo" : "moveTo"](q[0], q[1]); }); g.closePath(); g.fillStyle = f; g.fill(); }
  function B(x, y, w, h, r, f, s, lw) { rr(g, x, y, w, h, r); if (f) { g.fillStyle = f; g.fill(); } if (s) { g.strokeStyle = s; g.lineWidth = lw || 1.5; g.stroke(); } }
  function O(x, y, r, f, s, lw) { g.beginPath(); g.arc(x, y, r, 0, 7); if (f) { g.fillStyle = f; g.fill(); } if (s) { g.strokeStyle = s; g.lineWidth = lw || 1.5; g.stroke(); } }
  function L(x0, y0, x1, y1, c, w) { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.strokeStyle = c; g.lineWidth = w || 2; g.stroke(); }
  function lin(x0, y0, x1, y1, st) { var q = g.createLinearGradient(x0, y0, x1, y1); st.forEach(function (s, i) { q.addColorStop(i / (st.length - 1), s); }); return q; }
  function rad(x, y, r, st) { var q = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.05, x, y, r); st.forEach(function (s, i) { q.addColorStop(i / (st.length - 1), s); }); return q; }
  function shadow(c, b, y) { g.shadowColor = c; g.shadowBlur = b * K; g.shadowOffsetY = (y || 0) * K; }
  function flat() { g.shadowColor = "transparent"; }

  function screw(x, y, r) { O(x, y + r * 0.2, r * 1.22, "rgba(0,0,0,.5)"); O(x, y, r, rad(x, y, r, ["#ffffff", "#dfe3e6", "#8d9499"])); O(x, y, r * 0.42, "#50565b"); for (var i = 0; i < 6; i++) { var a = i * Math.PI / 3 + x; L(x, y, x + r * 0.46 * Math.cos(a), y + r * 0.46 * Math.sin(a), "#1f2326", r * 0.2); } }
  // A key: low, hardly lighter than the front it's in, a thin light edge along its top. f, ink: the autopilot's keys have their own colors
  function key(x, y, w, h, s, px, wide, f, ink) {
    REL.now.push([x, y, w, h, HK, 5, true]);                                          // (true: a push button, it can be pressed)
    B(x - 1.9, y - 1.9, w + 3.8, h + 3.8, 6.6, "rgba(4,7,11,.55)"); B(x, y, w, h, 5, f || "#343c44"); L(x + 4, y + 1, x + w - 4, y + 1, "rgba(218,228,240,.27)", 1.4); L(x + w - 0.9, y + 4, x + w - 0.9, y + h - 4, "rgba(218,228,240,.12)", 1.2); L(x + 4, y + h - 0.8, x + w - 4, y + h - 0.8, "rgba(0,0,0,.34)", 1.4);
    if (s === "<>") arrow(x + w / 2 - 12.3, y + h / 2, x + w / 2 + 12.3, y + h / 2, 2.8, 8.4, 4); else if (s) gar(s, x + w / 2, y + h / 2, (px || 11.6) * 1.06, wide, ink || WHITE);
  }
  // A line with an arrow head at both ends: w thick, the heads l long and b to each side
  function arrow(x0, y0, x1, y1, w, l, b, c) {
    var d = Math.hypot(x1 - x0, y1 - y0), u = (x1 - x0) / d, v = (y1 - y0) / d; c = c || WHITE; L(x0 + u * l * 0.8, y0 + v * l * 0.8, x1 - u * l * 0.8, y1 - v * l * 0.8, c, w);
    [[x0, y0, 1], [x1, y1, -1]].forEach(function (e) { var X = e[0] + u * l * e[2], Y = e[1] + v * l * e[2]; area([[e[0], e[1]], [X - v * b, Y + u * b], [X + v * b, Y - u * b]], c); });
  }
  function unit(r, rad0, col, plain) {                              // a Garmin box: its flat dark front, a thin light line round the edge
    shadow("rgba(0,0,0,.8)", 14, 8); B(r[0], r[1], r[2], r[3], rad0, col); flat();
    if (!plain) B(r[0], r[1], r[2], r[3], rad0, lin(0, r[1], 0, r[1] + r[3], ["rgba(190,210,240,.05)", "rgba(190,210,240,0)", "rgba(0,0,0,.1)"])); B(r[0] + 1.2, r[1] + 1.2, r[2] - 2.4, r[3] - 2.4, rad0, null, "rgba(205,218,232,.2)", 1.6);
  }
  // a black round-headed screw with a hexagon hole: light on its upper side, a thin bright line round the hole
  function domed(x, y, r) {
    var i, a; O(x + 0.6, y + 1.4, r * 1.2, "rgba(0,0,0,.45)"); O(x, y, r, rad(x + r * 0.3, y - r * 0.1, r * 1.15, ["#7f8991", "#3d454c", "#1c2228", "#0f1317"]));
    g.beginPath(); for (i = 0; i <= 6; i++) { a = i * Math.PI / 3 + 0.35; g[i ? "lineTo" : "moveTo"](x + r * 0.46 * Math.cos(a), y + r * (0.12 + 0.46 * Math.sin(a))); } g.fillStyle = "#0a0d10"; g.fill(); g.strokeStyle = "rgba(176,188,200,.55)"; g.lineWidth = r * 0.11; g.stroke();
  }
  function hollow(x, y, r, f) { O(x, y, r, f || "#0d1013"); g.beginPath(); g.arc(x, y, r, 0.35, 2.8); g.strokeStyle = "rgba(214,223,231,.28)"; g.lineWidth = 1.3; g.stroke(); }      // a small round hole: its lower edge catches the light
  // A placard: a thin dark plate with a thin grey line round it (x, y, w, h: outside the line)
  function card(x, y, w, h, r, lw, f) { REL.now.push([x - 2, y - 2, w + 4, h + 4, 3, r + 2]); shadow("rgba(0,0,0,.55)", 4, 2); B(x - 2, y - 2, w + 4, h + 4, r + 2, f || "#24282c"); flat(); B(x + lw / 2, y + lw / 2, w - lw, h - lw, r, null, INK, lw); }
  // The woven carbon cloth: the threads across show as short light dashes, the ones up and down as dark squares between them. One repeat of
  // it is drawn dot by dot at the very size it has on the picture (a bigger one, made smaller, came out as a pattern of its own)
  function carbon(R) {
    var c = document.createElement("canvas"), kx = K, ky = g.getTransform ? g.getTransform().d : K, w = c.width = Math.max(4, Math.round(14 * kx)), h = c.height = Math.max(4, Math.round(15.6 * ky)), q = c.getContext("2d"), I = q.createImageData(w, h), x, y, i, j, n;
    function lit(u, v) {                         // how light it is at u, v (two threads each way): a thread across is wider than the gap to the next
      var r = Math.floor(v) % 2, a = ((u + r) % 2 + 2) % 2 - 0.62, b = v % 1 - 0.5; if (a > 1) a -= 2;
      var on = Math.exp(-Math.pow(Math.abs(a) / 0.5, 5)) * Math.exp(-Math.pow((b + 0.05) / 0.29, 4)), up = Math.exp(-Math.pow((Math.abs(a) - 1) / 0.3, 2)) * (0.5 - b);
      return 0.1 + 0.9 * on + 0.16 * up * (1 - on);
    }
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      for (n = 0, i = 0; i < 4; i++) for (j = 0; j < 4; j++) n += lit((x + (i + 0.5) / 4) / w * 2, (y + (j + 0.5) / 4) / h * 2) / 16;
      i = (y * w + x) * 4; I.data[i] = 20 + 45 * n; I.data[i + 1] = 23 + 46.5 * n; I.data[i + 2] = 27 + 47.5 * n; I.data[i + 3] = 255;
    }
    q.putImageData(I, 0, 0); var p = g.createPattern(c, "repeat"); if (p.setTransform) p.setTransform(new DOMMatrix([1 / kx, 0, 0, 1 / ky, R[0], R[1]])); return p;
  }
  // The picture for the panel's face covers x -130 to 2130 and y TOP to BOTTOM; the console's covers CON.
  var FACE_R = [-130, TOP, 2260, BOTTOM - TOP];
  function canvas(w, h, R) {
    var c = document.createElement("canvas"); c.width = w; c.height = h; g = c.getContext("2d");
    g.setTransform(w / R[2], 0, 0, h / R[3], -R[0] * w / R[2], -R[1] * h / R[3]); K = w / R[2];
    return c;
  }
  function under(x, y, r) { g.fillStyle = (function () { var q = g.createRadialGradient(x, y + r * 0.15, r * 0.7, x, y + r * 0.15, r * 1.45); q.addColorStop(0, "rgba(0,0,0,.75)"); q.addColorStop(1, "rgba(0,0,0,0)"); return q; })(); g.beginPath(); g.arc(x, y + r * 0.15, r * 1.45, 0, 7); g.fill(); }
  // The hollow each screen sits in, and the middles of the autopilot's keys
  var GLASS = { g3x: [219.5, 349, 842, 510], g5: [1220, 231, 262, 188], gnc: [1334, 530.5, 311, 78], gnx: [1253, 689, 439, 148], gtr: [1345, 881, 305, 77] };
  var AP = { APR: [724.8, 115], NAV: [724.8, 172], TRK: [724.8, 229], HDG: [654.3, 229], AP: [794.3, 144], LVL: [864.3, 144], FD: [794.3, 201], YD: [865, 201], IAS: [1002.5, 115], VNAV: [1002.5, 172], VS: [1002, 229], ALT: [1072.7, 229] },
    APW = { APR: 25.5, NAV: 25.5, TRK: 24.5, HDG: 28, AP: 16, LVL: 20.5, FD: 16.5, YD: 17.5, IAS: 20.5, VNAV: 33.5, VS: 16.5, ALT: 21.5 };      // (how wide their names are)
  // radios: with the two separate radios (N388EA, N227AT), or without
  function paintFace(tail, radios, big) {
    REL = { face: [], radios: [] }; var i, X0 = FACE_R[0], W0 = FACE_R[2], H0 = FACE_R[3], EDGE = "rgba(214,223,231,.3)"; REL.now = REL.face;
    var c = canvas(2048 * big, 1024 * big, FACE_R);
    g.fillStyle = "#15181b"; g.fillRect(X0, TOP, W0, H0); g.fillStyle = carbon(FACE_R); g.fillRect(X0, TOP, W0, H0);
    g.fillStyle = lin(0, -60, 0, 1100, ["rgba(192,201,212,.19)", "rgba(192,201,212,.05)", "rgba(0,0,0,.02)", "rgba(0,0,0,.3)"]); g.fillRect(X0, TOP, W0, H0);
    g.fillStyle = lin(-130, 0, 2130, 0, ["rgba(205,210,216,.07)", "rgba(205,210,216,0)", "rgba(205,210,216,0)", "rgba(205,210,216,.02)", "rgba(205,210,216,.09)"]); g.fillRect(X0, TOP, W0, H0);
    g.beginPath(); for (i = -130; i <= 2130; i += 10) g[i > -130 ? "lineTo" : "moveTo"](i, low(i)); [[34, 0.1], [22, 0.14], [12, 0.2]].forEach(function (q) { g.strokeStyle = "rgba(4,7,11," + q[1] + ")"; g.lineWidth = q[0]; g.stroke(); });      // (it turns away at its bottom edge)
    g.fillStyle = "#1b1e22"; g.fillRect(X0, TOP, 40, 40);           // (the sides of raised parts wear this corner)

    /* the left end: the trim lights on their tall dark plate (the switch for them is on the console, behind the throttle) */
    B(TRIM[0], TRIM[1], TRIM[2], TRIM[3], 6, "#32363a", "#474c51", 1.4); cap("T", -3.5, 387, 28, 16); cap("RIM", 23.7, 388.5, 23.8, 37.5); screw(17.5, 420.5, 9); screw(17, 846.5, 9);
    B(0.5, LEDS.y, 37, LEDS.d * 20, 1, "#4b5257"); for (i = 0; i < 20; i++) B(TRIMX - 8.6, LEDS.y + LEDS.d * i + 2.5, 19.6, 5, 0.7, lin(0, LEDS.y + LEDS.d * i + 2.5, 0, LEDS.y + LEDS.d * i + 7.5, ["#7e9f87", "#9dbca4"]));
    [-1, 1].forEach(function (d) {                                  // the little pictures beside them: the elevator from the side, its tab up, level and down
      function X(x) { return TRIMX + d * x; } var W = "#c6cbce";
      [[469, 459], [656, 667]].forEach(function (q) { area([[X(30), q[0]], [X(52), q[0]], [X(41), q[1]]], W); });
      [[[43, 484], [39, 521], [[46, 483], [56, 483.5]], [[31.5, 521.5], [40.5, 523.5]]], [[39.5, 596], [43, 634], [[46, 638.5], [56, 638.5]], [[35.5, 637.5], [45, 634.5]]]].forEach(function (s) {
        var a = s[0], b = s[1], nx = (b[1] - a[1]) * 0.1, ny = (b[0] - a[0]) * -0.1, m = [lerp2(a[0], b[0], 0.26), lerp2(a[1], b[1], 0.26)];
        g.beginPath(); g.moveTo(X(a[0]), a[1]); g.quadraticCurveTo(X(m[0] + nx * 1.1), m[1] + ny * 1.1, X(b[0]), b[1]); g.quadraticCurveTo(X(m[0] - nx * 1.1), m[1] - ny * 1.1, X(a[0]), a[1]); g.strokeStyle = W; g.lineWidth = 2.4; g.stroke();
        L(X(s[2][0][0]), s[2][0][1], X(s[2][1][0]), s[2][1][1], W, 6.6); L(X(s[3][0][0]), s[3][0][1], X(s[3][1][0]), s[3][1][1], W, 5.6);
      });
      L(X(30), 565.5, X(55.5), 565.5, W, 4.8); L(X(30), 558.5, X(41), 558.5, W, 4.4); L(X(30), 572.5, X(41), 572.5, W, 4.4);
    });
    // the brackets that hold the lips of the two open bins, over the panel's bottom corners
    BRACKETS.forEach(function (P, k) {
      function path(n) { g.beginPath(); P.forEach(function (q, i) { if (i < n) g[i ? "lineTo" : "moveTo"](q[0], q[1]); }); }
      path(99); g.closePath(); g.fillStyle = lin(0, 938, 0, 1013, k ? ["#5a6167", "#50575d", "#3d4348"] : ["#434a50", "#30353a", "#22262a"]); g.fill(); path(7); g.strokeStyle = "rgba(225,232,238,.42)"; g.lineWidth = 2; g.stroke();
    });

    /* the placards */
    card(777, 8.5, 433, 40, 5, 2); cap("APPROVED TO FLY IN VISUAL METEOROLOGICAL CONDITIONS (VMC) ONLY!", 993, 20.8, 10, 370); cap("FLIGHTS IN INSTRUMENTAL METEOROLOGICAL CONDITIONS (IMC) ARE PROHIBITED!", 993, 34.4, 10, 416);
    REL.now.push([334, 209, 180, 68, 5, 8]); shadow("rgba(0,0,0,.55)", 4, 2); B(334, 209, 180, 68, 8, lin(0, 209, 0, 277, ["#a6a29f", "#9c9895"])); flat(); g.font = "bold 61px " + SANS; cap(tail, 424, 242.8, 61, Math.min(168, g.measureText(tail).width * 0.722), "#23282c", null, "bold", SANS);
    card(672, 1000.4, 198.4, 125.6, 8, 2.4); cap("OPERATING SPEEDS", 769.3, 1016.3, 14.6, 140.5);
    [["S0", 14, "42", 22], ["S", 7, "49", 22], ["A", 9, "92", 22], ["NO", 19, "104", 31.5]].forEach(function (r, n) { var y = 1049.5 + n * 21; cap("V", 683.5, y - 7, 19.5, 12, null, "left"); cap(r[0], 696, y - 4.6, 12.8, r[1], null, "left"); cap(r[2], 757.3, y - 7.6, 21, r[3], null, "right"); cap("KIAS", 761.3, y - 4.1, 10.5, 22, null, "left"); });
    L(792.5, 1030, 792.5, 1115, INK, 2); cap("V", 818.5, 1042.3, 21.7, 13.4); cap("NE", 836.3, 1044.2, 16, 18.6); cap("130", 829.8, 1072.9, 36, 55.5); cap("KIAS", 829.5, 1100.3, 17.5, 37);
    card(1130, 991, 178, 151.5, 10, 2.4, "#2b3034"); cap("MAX EXTENSION SPEED", 1218.3, 1006.3, 13, 150.6); cap("FLAPS", 1219.8, 1023.2, 19, 51.7);
    [["+2", 12, 17.5, "60", 28], ["+1", 12, 16, "70", 28], ["0", 6, 8.5, "130", 40.3]].forEach(function (r, n) { var y = 1054.5 + n * 32.5; B(1185.6, y - 12.2, 35.3, 24.6, 1, null, INK, 2); cap("VFE", 1143, y + 0.4, 14.5, 22.5, null, "left"); cap(r[0], 1166.6, y + 2.3, 9.6, r[1], null, "left"); cap(r[0], 1201.6, y + 0.8, 15.7, r[2]); cap(r[3], 1229.7 + (n > 1 ? 1.7 : 0), y - 1, 25.5, r[4], null, "left"); cap("KIAS", n > 1 ? 1277 : 1263, y + 3.7, 11.4, 23.4, null, "left"); });
    // the slip ball: a curved white tube in a black instrument
    REL.now.push([889, 1034, 230, 124, 6, 16]); shadow("rgba(0,0,0,.6)", 6, 3); B(889, 1034, 230, 124, 16, "#23282d"); flat(); B(890, 1035, 228, 122, 15, null, "rgba(190,204,220,.2)", 1.6);
    [[906, 1099], [1104, 1097]].forEach(function (q) { domed(q[0], q[1], 10.6); });
    [[932, 1145, -0.75], [1073.5, 1143, 1.45], [1002, 1084, 1.2]].forEach(function (q) {      // (three small slotted screws)
      O(q[0], q[1] + 0.8, 7.4, "rgba(0,0,0,.5)"); O(q[0], q[1], 6.4, lin(q[0] - 5, q[1] - 5, q[0] + 5, q[1] + 6, ["#6d767d", "#454d54", "#2c333a"])); L(q[0] - 5.4 * Math.cos(q[2]), q[1] - 5.4 * Math.sin(q[2]), q[0] + 5.4 * Math.cos(q[2]), q[1] + 5.4 * Math.sin(q[2]), "#0e1318", 2);
    });
    cap("w\u0131nter", 1000, 1053.4, 13.5, 61, "#f1f3f3", null, "bold", SANS); O(989.5, 1047.4, 2.7, null, "#f1f3f3", 1.6); cap("L", 931.5, 1085, 25.8, 14, "#eff1f1", null, "bold", SANS); cap("R", 1069, 1082.5, 25.8, 17, "#eff1f1", null, "bold", SANS);
    g.beginPath(); g.moveTo(943, 1092.6); g.quadraticCurveTo(1001.5, 1099.4, 1060, 1092.6); g.bezierCurveTo(1084, 1092, 1084, 1131, 1060, 1132.2); g.quadraticCurveTo(1001.5, 1140, 943, 1132.2); g.bezierCurveTo(919, 1131, 919, 1092, 943, 1092.6); g.closePath(); g.fillStyle = lin(0, 1093, 0, 1136, ["#d9d6cb", "#f0ede2", "#ebe7da", "#dcd8cb", "#c3bfb2"]); g.fill(); g.strokeStyle = "#0a0e12"; g.lineWidth = 2.6; g.stroke();
    [[950, 1101, 5], [1055, 1100, 5]].forEach(function (q) { O(q[0], q[1], q[2], rad(q[0], q[1], q[2], ["rgba(255,255,255,.9)", "rgba(255,255,255,0)"])); });
    [978.7, 1024].forEach(function (x, n) { g.beginPath(); g.moveTo(x, 1095.6); g.quadraticCurveTo(x + (n ? -1.5 : 1.5), 1116, x, 1137); g.strokeStyle = "#11161b"; g.lineWidth = 2.2; g.stroke(); });
    // (the ball, seen through the round tube: as high as the tube, a little narrower toward its bottom)
    g.beginPath(); g.moveTo(987.4, 1096); g.bezierCurveTo(985.4, 1106, 985.4, 1118, 992.6, 1136); g.lineTo(1010, 1136); g.bezierCurveTo(1017.2, 1118, 1017.2, 1106, 1015.2, 1096); g.closePath(); g.fillStyle = lin(0, 1096, 0, 1136, ["#161c22", "#232a31", "#161c22", "#0c1115"]); g.fill();
    L(987, 1103.4, 1015.8, 1103.4, "rgba(176,186,206,.62)", 1.4); [[997.6, 1109], [1005, 1109]].forEach(function (q) { L(q[0], q[1] - 2.6, q[0], q[1] + 2.6, "rgba(196,206,220,.42)", 1.5); });
    card(BAG[0], BAG[1], BAG[2], BAG[3], 7, 2.2); cap("BAGGAGE WEIGHT limit 22 lbs (10kg)", 1001, 1207.5, 19, 319); cap("See Pilot's Operating Handbook for details.", 1000, 1229.2, 15.6, 287);

    /* the right end: the weights (the empty one is each airplane's own, so it stays blank), the passenger warning and the ELT's remote switch */
    card(1843.5, 486.5, 164, 72, 8, 3); [["EAW", 29.5, "", 0], ["MTOW", 45, "1212 lbs", 40], ["CREW WT", 65, "min. 121 lbs", 61]].forEach(function (r, n) { var y = 502.4 + n * 19.6; cap(r[0], 1852.3, y, 14, r[1], "#c2c8cc", "left"); B(1926.5, y - 8, 72, 16, 2, "#c9cac5"); if (r[2]) cap(r[2], 1994, y, 11.4, r[3], "#3a3f42", "right"); });
    REL.now.push([1820, 613, 222, 123, 2, 9]); B(1820, 613, 222, 123, 9, "#ebe9e1"); B(1825, 619, 212, 111.5, 7, null, "#9c3a4a", 2.8); cap("PASSENGER WARNING", 1929.3, 633.4, 17.5, 178.5, "#983545");
    [["THIS AIRCRAFT WAS MANUFACTURED", 188], ["IN ACCORDANCE WITH THE LIGHT", 171], ["SPORT AIRCRAFT AIRWORTHINESS", 171.5], ["STANDARDS AND DOES NOT", 141.5], ["CONFORM TO STANDARD CATEGORY", 183], ["AIRWORTHINESS REQUIREMENTS", 164.5]].forEach(function (s, n) { cap(s[0], 1930, 648.6 + n * 12.7, 10.6, s[1], "#93404e"); });
    (function () {
      var x = ELT[0], y = ELT[1], W = "#f1f3f3"; REL.now.push([x, y, ELT[2], ELT[3], 8, 4]); shadow("rgba(0,0,0,.6)", 5, 3); B(x, y, ELT[2], ELT[3], 4, "#3c4044"); flat(); B(x + 0.8, y + 0.8, ELT[2] - 1.6, ELT[3] - 1.6, 4, null, "rgba(214,223,231,.2)", 1.4);
      [[1845, 808], [1938, 808], [1847, 969], [1940, 969]].forEach(function (s) { screw(s[0], s[1], 7.6); });
      cap("ARTEX", 1894.5, 805.6, 14, 43, W, null, "italic bold", SANS); [0, 1, 2, 3].forEach(function (n) { L(1855 + n * 5, 812.4 - n * 2.9, 1874.6 + n * 0.6, 807 - n * 2, W, 1.5); }); L(1853, 814.6, 1914, 814.8, W, 2.4); L(1872, 814, 1869.5, 819, W, 2.4); cap("ELT", 1884.8, 825.2, 14, 24.5, W, null, "bold", SANS);
      O(1903.8, 843.3, 6.8, rad(1903.8, 843.3, 6.8, ["#d4485a", "#a32438", "#5f1522"]), "#4c5359", 1); O(1907.6, 841.4, 1.7, "#fbeef0");
      [["ON", 1850.7, 856.7, 10.6, 14.5], ["ARM/", 1855.7, 884.5, 11, 22.6], ["OFF", 1853.7, 895, 11, 18.6], ["TEST", 1857.6, 922.2, 11.4, 22.8], ["TO TEST:", 1886.3, 943.4, 11, 38], ["PRESS TEST FOR", 1887.3, 953.6, 10.5, 73.8], ["1 SECOND THEN", 1890.5, 963.6, 10.8, 61.4], ["RELEASE", 1887.8, 973.7, 11, 41]].forEach(function (q) { cap(q[0], q[1], q[2], q[3], q[4], W, null, "bold", SANS); });
      g.save(); g.translate(1837.5, 886.8); g.rotate(-Math.PI / 2); cap("EMERGENCY USE ONLY", 0, 0, 12.6, 127, W, null, "bold", SANS); g.restore();
      B(1888.5, 859.5, 35, 59, 3, "#0d1013", "rgba(214,223,231,.16)", 1.4); B(1892, 863, 28, 52, 2, lin(0, 863, 0, 915, ["#3d4348", "#2b3034", "#363b40"])); L(1899.5, 874, 1912, 874, W, 2.6); O(1905.7, 888, 5.4, null, W, 2.6); L(1899.5, 903, 1912, 903, W, 2.4); L(1899.5, 907.6, 1912, 907.6, W, 2.4);
    })();
    [[1186, 588], [1186, 756], [1183, 917], [1800, 588], [1803, 756], [1803, 917.6]].forEach(function (s) { screw(s[0], s[1], 8); });

    /* the G3X: a stepped front (the thin line), the black glass, the keys and the card slot under it, its lower edge rounded off */
    unit(G3X, 22, lin(0, G3X[1], 0, G3X[1] + G3X[3], ["#282d35", "#20262d", "#161b21"]), 1); B(196.5, 325, 890, 562, 22, "rgba(0,0,0,.08)", "rgba(0,0,0,.4)", 3); B(198, 326.6, 887, 559, 21, null, "rgba(214,223,231,.24)", 1.3); logo(647, 324, 74);
    B(GLASS.g3x[0], GLASS.g3x[1], GLASS.g3x[2], GLASS.g3x[3], 5, "#0a0c0f"); L(219.5, 860.4, 1061.5, 860.4, "rgba(214,223,231,.3)", 1.6);
    // (its four screws lie deep in the front: hardly more than a soft dark spot with a light edge below)
    [[178, 297], [1106, 297], [176, 968], [1116, 963]].forEach(function (s) { O(s[0], s[1], 11, rad(s[0] + 2, s[1] + 2, 11, ["rgba(5,9,14,.75)", "rgba(5,9,14,.5)", "rgba(5,9,14,0)"])); g.beginPath(); g.arc(s[0], s[1], 7.6, 0.1, 2.1); g.strokeStyle = "rgba(190,205,225,.34)"; g.lineWidth = 1.5; g.stroke(); });
    area([[284, 952], [998, 952], [966, G3X[1] + G3X[3] - 0.5], [322, G3X[1] + G3X[3] - 0.5]], lin(0, 951, 0, 976, ["rgba(120,140,170,0)", "rgba(130,150,180,.28)", "rgba(150,170,200,.5)", "rgba(110,130,160,.3)"]));
    key(328, 910, 38, 26, "NRST", 11.6, 30); key(420.6, 909, 38, 27, ""); L(429, 922.5, 434, 922.5, PALE, 2.2); gar("D", 439, 922.5, 13, 10); L(443, 922.5, 446, 922.5, PALE, 2.2); area([[445.5, 918.2], [452.5, 922.5], [445.5, 926.8]], PALE);
    key(827, 907.5, 38, 26.5, "MENU", 11.6, 31.8); key(918, 907.5, 39, 26.5, "BACK", 11.6, 30); [[392, 923], [889, 919]].forEach(function (q) { hollow(q[0], q[1], 8, "#14171a"); O(q[0], q[1] - 1, 4.6, rad(q[0], q[1] - 1, 4.6, ["#7b8389", "#33393e", "#20252a"])); });
    B(595, 915.5, 106, 8.6, 3.5, "#07090b"); g.beginPath(); g.ellipse(652, 921, 27, 11, 0, 0, Math.PI); g.fillStyle = lin(0, 921, 0, 932, ["#2a3036", "#5b636a"]); g.fill(); B(629, 917.4, 24, 4.4, 1, "#eceeea"); B(646, 917.4, 24, 4.4, 1, "#b02c3b"); L(604, 924.6, 692, 924.6, "rgba(190,205,225,.3)", 1.2);
    under(241.6, 923, 27); under(1040, 920, 27);

    /* the G5 */
    unit(G5, 14, "#272c33"); g.fillStyle = "rgba(214,223,231,.045)"; g.fillRect(1203, 435, 301, 59); L(1203, 435, 1504, 435, "rgba(0,0,0,.3)", 1.6); logo(1354.7, 200, 58); B(GLASS.g5[0], GLASS.g5[1], GLASS.g5[2], GLASS.g5[3], 3, "#07090b");
    B(1345, 437.4, 43, 6, 2, "#0a0c0e"); L(1346, 443.8, 1387, 443.8, "rgba(190,212,220,.5)", 1.7);
    O(1258, 472, 20, "#1f2429", "rgba(214,223,231,.3)", 1.8); O(1258, 472, 15.4, "#2b3137", "rgba(0,0,0,.5)", 1.8); g.beginPath(); g.arc(1258, 472, 6.4, -Math.PI / 2 + 0.62, Math.PI * 1.5 - 0.62); g.strokeStyle = "#eef0f0"; g.lineWidth = 2.3; g.stroke(); L(1258, 463.4, 1258, 471.4, "#eef0f0", 2.3);
    hollow(1312, 470, 7.4, "#3c444a"); O(1312, 470, 4.6, "#23292e"); hollow(1366, 472, 6, "#101316"); under(KG5[0], KG5[1], 19.5); O(KG5[0], KG5[1], 19.6, null, "#8d8462", 4);

    /* the autopilot's panel (GMC 507): a flange, and the front standing out of it */
    unit(GMC, 12, "#2b3138"); B(GMCF[0], GMCF[1], GMCF[2], GMCF[3], 2.5, "#293037"); B(GMCF[0], GMCF[1], GMCF[2], GMCF[3], 2.5, lin(0, GMC[1], 0, GMC[1] + GMC[3], ["rgba(255,255,255,.05)", "rgba(255,255,255,0)", "rgba(0,0,0,.12)"])); [584, 1142].forEach(function (x) { L(x, 69, x, 254, EDGE, 1.8); });
    L(761.9, 79, 761.9, 252, "#d4d6d2", 2.6); L(894.8, 79, 894.8, 252, "#d4d6d2", 2.6); gar("HDG/TRK", 651.4, 91.3, 15.4, 68.5, CREAM); gar("ALT SEL", 1071.3, 90.6, 15.4, 58.5, CREAM); gar("PUSH SYNC", 652.6, 183, 9.6, 51, CREAM); gar("PUSH SYNC", 1071.6, 181.3, 9.6, 51, CREAM); O(828.5, 98.7, 9.6, rad(828.5, 98.7, 12, ["#85888d", "#70747b", "#5f646c"]));
    [[607, 165.7], [1117, 163.5]].forEach(function (q) { hollow(q[0], q[1], 4.8, "#12161a"); });
    gar("DN", 910, 119, 13.4, 16, CREAM); gar("UP", 910, 211.7, 13.4, 16, CREAM); arrow(910, 124.8, 910, 205.2, 2.6, 9, 4.4, CREAM);
    g.beginPath(); g.moveTo(929, 116); g.quadraticCurveTo(914, 165, 929, 214); g.lineTo(959, 214); g.quadraticCurveTo(974, 165, 959, 116); g.closePath(); g.fillStyle = lin(921, 0, 967, 0, ["#474f56", "#0c0f12", "#0c0f12", "#3b4349"]); g.fill();
    Object.keys(AP).forEach(function (k) {
      var x = AP[k][0], y = AP[k][1]; key(x - 24.5, y - 17.25, 49, 34.5, k === "LVL" ? "" : k, 13.4, APW[k], "#2d343c", CREAM); if (k === "AP") B(x - 18.5, y - 11.5, 37, 23, 0, null, CREAM, 2);
      if (k === "LVL") { B(x - 24.5, y - 17.25, 49, 34.5, 5, "#3a8cc2"); B(x - 14, y - 11, 28, 22, 3, "#18212a"); gar("LVL", x, y, 13.8, APW.LVL, WHITE); }
    });
    [[654.6, 137.8], [1072.4, 136]].forEach(function (q) { under(q[0], q[1], 29); O(q[0], q[1], 28.9, null, "#a3a293", 4.4); });

    /* the GPS (GNX 375) */
    unit(GNX, 7, "#2d3237"); logo(1750.7, 685.5, 42);
    area([[1253, 836], [1692, 836], [1703, 858], [1242, 858]], lin(0, 836, 0, 858, ["#3b4249", "#50585f"])); area([[1691, 689], [1703, 684], [1703, 858], [1691, 836]], lin(1691, 0, 1703, 0, ["#3e454b", "#565e65"])); area([[1254, 689], [1242, 684], [1242, 858], [1254, 836]], lin(1242, 0, 1254, 0, ["#4d555c", "#31373d"])); area([[1253, 690], [1692, 690], [1703, 684], [1242, 684]], "#22272b");
    B(GLASS.gnx[0], GLASS.gnx[1], GLASS.gnx[2], GLASS.gnx[3], 2, "#0a0d10"); hollow(1714, 700, 6, "#0c0f12"); O(1731, 711, 8, rad(1731, 711, 8, ["#c5cccf", "#6b7378", "#2b3035"]), "#1a1e22", 1.2);
    B(1750, 693, 17, 102, 7, "#0c1014", "rgba(214,223,231,.2)", 1.4); L(1760, 700, 1760, 744, "#565e65", 6); L(1759, 750, 1759, 789, "#4a5258", 6);
    key(1711, 739, 34, 40, ""); (function (W) {                     // (a house, and under it the mark for the power)
      g.strokeStyle = W; g.lineJoin = g.lineCap = "round"; g.lineWidth = 2.5; g.beginPath(); g.moveTo(1719.6, 755.4); g.lineTo(1728, 747.4); g.lineTo(1736.4, 755.4); g.moveTo(1722.4, 755); g.lineTo(1722.4, 761); g.lineTo(1726, 761); g.moveTo(1733.6, 755); g.lineTo(1733.6, 761); g.lineTo(1730, 761); g.stroke();
      g.beginPath(); g.arc(1728, 768.6, 5.2, 0.62, Math.PI * 2 - 0.62); g.moveTo(1727.6, 768.6); g.lineTo(1735.4, 768.6); g.stroke(); g.lineJoin = "miter"; g.lineCap = "butt";
    })(WHITE); [[1244.4, 854.6], [1700.6, 854.6]].forEach(function (q) { O(q[0], q[1], 4, rad(q[0], q[1], 4, ["rgba(236,242,248,.75)", "rgba(236,242,248,0)"])); });
    under(1745, 821.7, 30);

    /* the airbrakes' control: a round plate, the knob low on it (RETR to the left, AUTO up, EXT to the right) */
    (function () {
      var G = "#7d868d"; shadow("rgba(0,0,0,.55)", 5, 3); B(ABR[0], ABR[1], ABR[2], ABR[3], 101.5, "#2a2f35"); flat(); B(ABR[0] + 1, ABR[1] + 1, ABR[2] - 2, ABR[3] - 2, 100.5, null, "rgba(190,204,220,.2)", 1.6);
      [[1579, 304], [1745, 303], [1742, 468.5], [1569, 466.5]].forEach(function (s) { domed(s[0], s[1], 11.4); });
      g.save(); g.translate(1656.5, 384.5); "AIRBRAKES".split("").forEach(function (c, n) { g.save(); g.rotate((n - 4) * 0.1745); cap(c, 0, -84.5, 19.6, 0, G); g.restore(); }); g.restore();
      cap("STATUS", 1658, 323.5, 9.4, 36, G); O(1660.5, 348.5, 13.6, "#12171d"); O(1663, 349, 10, lin(1663, 339, 1663, 359, ["#f6f8f9", "#dfe4e8", "#6d757c", "#a9b1b7", "#525a61"]), "#777f86", 1); L(1656, 350.4, 1669.6, 349.2, "#1c2228", 1.8); O(1660.6, 344.6, 2.4, "#ffffff");
      [[1569, 52, "130 KM/H", 46], [1693, 44, "70 KIAS", 38]].forEach(function (q) { B(q[0], 341.5, q[1], 27, 1, null, G, 1.5); cap("MAX", q[0] + q[1] / 2, 349.6, 10.4, 23, G); cap(q[2], q[0] + q[1] / 2, 361.2, 10.4, q[3], G); });
      cap("AUTO", 1657.5, 385, 19.6, 50.5, G);
      [1561, 1696].forEach(function (x, n) { g.beginPath(); g.moveTo(x, 390.5); g.quadraticCurveTo(x + 10, 382, x + 56, 389.5); g.quadraticCurveTo(x + 14, 398, x, 390.5); g.fillStyle = G; g.fill(); if (n) { L(x + 16, 386, x + 16, 374, G, 2); L(x + 19, 380, x + 31, 380, G, 2); L(x + 19, 375.5, x + 31, 375.5, G, 2); } });
      g.save(); g.translate(ABK[0], ABK[1]); [["RETR", -66], ["EXT", 66]].forEach(function (q) { q[0].split("").forEach(function (c, n, all) { g.save(); g.rotate((q[1] + (n - (all.length - 1) / 2) * 11.5) * Math.PI / 180); cap(c, 0, -60, 14, 0, G); g.restore(); }); }); g.restore();
    })(); under(ABK[0], ABK[1], 40);

    if (radios) {
      REL.now = REL.radios; var DIM = "#b3babd";
      // a radio's display: a dark window with sloping sides, the left and the lower one catch the light
      var pane = function (x0, y0, x1, y1, w, l) {
        area([[x0, y0], [x1, y0], [w[0] + w[2], w[1]], [w[0], w[1]]], "#1b2024"); area([[x1, y0], [x1, y1], [w[0] + w[2], w[1] + w[3]], [w[0] + w[2], w[1]]], "#353c42"); area([[x0, y1], [x1, y1], [w[0] + w[2], w[1] + w[3]], [w[0], w[1] + w[3]]], l[1]); area([[x0, y0], [x0, y1], [w[0], w[1] + w[3]], [w[0], w[1]]], l[0]);
        B(w[0], w[1], w[2], w[3], 1, "#282e34");
      };
      // COM 2 and NAV (GNC 255)
      unit(GNC, 7, "#31363b"); pane(1325, 526, 1653, 618, GLASS.gnc, ["#7d8285", "#384048"]); gar("COM", 1255.7, 529.7, 9.9, 18.6, DIM); gar("PWR", 1224.7, 562, 9.2, 17.5, DIM); gar("VOL", 1224.7, 570.5, 9.2, 16, DIM); gar("PUSH SQ", 1254.7, 579.7, 9, 34, DIM); gar("NAV", 1254, 608.2, 9.9, 18.6, DIM); gar("VOL", 1224.4, 651.3, 9.2, 16, DIM); gar("PUSH ID", 1253.6, 660, 9, 31, DIM);
      O(1289.7, 543.7, 9.3, rad(1289.7, 543.7, 12, ["#a6aaa5", "#949994", "#7d837f"])); logo(1749.5, 529.7, 43.5); B(1711, 538.7, 63, 21, 3, "#2a2f34", "rgba(0,0,0,.45)", 1.6); L(1713, 559.6, 1772, 559.6, "rgba(214,223,231,.18)", 1.2); gar("TUNE", 1739.7, 592.6, 9.9, 24.6, DIM); gar("PUSH", 1698, 650.6, 8.6, 21.6, DIM); gar("CRSR", 1706, 657.8, 8.6, 20.6, DIM); hollow(1495, 647.7, 5.4);
      key(1285.7, 568.7, 33.3, 24, "MON", 11.6, 24.4); [["C/N", 1329.8, 17.6], ["OBS", 1392.3, 21.6], ["T/F", 1455.5, 15.6], ["FUNC", 1535.5, 28.4], ["CLR", 1598.2, 21], ["ENT", 1661.5, 22]].forEach(function (b) { key(b[1] - 17.5, 631.4, 35, 25.7, b[0], 11.8, b[2]); }); key(1670, 567, 35.7, 25.7, "<>");
      under(1255.7, 554.3, 18.4); under(1254.7, 635, 18.4); under(1739.7, 630.3, 30);
      // COM 1 (GTR 200)
      unit(GTR, 7, "#2e3338"); pane(1339, 877.5, 1658, 962, GLASS.gtr, ["#6a7075", "#384048"]); gar("PWR/VOL", 1240.7, 913.7, 10.2, 37.5); gar("PUSH", 1242.4, 970.6, 9.2, 22); gar("SQ", 1242.4, 979, 9.2, 11.6); logo(1753.6, 877.7, 44); gar("TUNE", 1697, 926.8, 9.9, 23.2, DIM); gar("PUSH", 1699, 974.6, 9.2, 21.6); gar("SEL", 1699, 982.4, 9.2, 13.8);
      O(1272.7, 918.4, 12.2, "rgba(0,0,0,.45)"); O(1272.7, 917, 11.7, rad(1272.7, 917, 11.7, ["#aab1b5", "#7d868b", "#5d666c"]));
      key(1226.7, 883.7, 35.7, 25, "MENU", 11.4, 26); [883, 927].forEach(function (y, n) { key(1286.7, y, 35.7, n ? 24 : 25, ""); L(1295, y + 17, 1315.4, y + 17, "#eceeef", 3); }); key(1680, 885.3, 35.7, 25, "<>"); key(1737, 886, 36, 25, "MON", 11.6, 22.4);
      under(1243, 938.7, 18.4); under(1737, 951.7, 30);
    }
    return c;
  }

  function paintCons(big) {
    REL = { face: [], radios: [] }; REL.now = REL.face;
    var c = canvas(512 * big, 1024 * big, CON), X0 = CON[0], X1 = CON[0] + CON[2], Y0 = CON[1], Y1 = CON[1] + CON[3], W = "#eef0f2", i, r = 7;
    function rnd() { r = (r * 16807) % 2147483647; return r / 2147483647; }
    // satin black, brushed up and down; the bent edges catch the light, less of it farther down
    B(X0, Y0, CON[2], CON[3], 0, lin(0, Y0, 0, Y1, ["#42464e", "#363a41", "#282b31", "#1d2024", "#181a1e", "#15181b", "#131518"]));
    for (i = 0; i < 420; i++) { var x = X0 + rnd() * CON[2], y = Y0 + rnd() * CON[3] * 0.9, h = 40 + rnd() * 260; L(x, y, x, Math.min(Y1, y + h), rnd() < 0.55 ? "rgba(214,222,232,.028)" : "rgba(0,0,0,.09)", 0.5 + rnd() * 0.9); }
    [[X0, 1], [X1, -1]].forEach(function (q) {
      var e = q[0], d = q[1];
      for (var y = 0; y < CON[3]; y += 6) {
        var f = y / CON[3], k = 0.09 + 0.86 * Math.pow(Math.max(0, 1 - f / 0.46), 1.25), G = g.createLinearGradient(e, 0, e + d * 21, 0); [[0, 0.12], [0.2, 0.6], [0.42, 0.72], [0.68, 0.3], [1, 0]].forEach(function (z) { G.addColorStop(z[0], "rgba(186,194,199," + z[1] * k + ")"); });
        g.fillStyle = G; g.fillRect(Math.min(e, e + d * 21), Y0 + y, 21, 6);
      }
    });
    function line(p, w) { g.beginPath(); p.forEach(function (q, n) { g[n ? "lineTo" : "moveTo"](q[0], q[1]); }); g.strokeStyle = W; g.lineWidth = w || 1.9; g.lineJoin = "round"; g.stroke(); }
    function under(x, y, w, f) { line([[x - w, y - f], [x - w, y], [x + w, y], [x + w, y - f]]); }      // a bracket round a word: w to each side, its feet f long (up, or down when f is less than 0)
    function word(s, x, y, px, wide) { cap(s, x, y, px, wide, W, null, "500", SANS); }
    // MASTER in its frame, the two switches and their breakers
    g.beginPath(); g.moveTo(829.2, 1271.2); g.lineTo(829.2, 1264.6); g.lineTo(871.8, 1264.6); g.lineTo(871.8, 1271.2); g.lineTo(903.4, 1271.2); g.lineTo(903.4, 1264.6); g.lineTo(945.8, 1264.6); g.lineTo(945.8, 1271.2);
    g.quadraticCurveTo(950.6, 1270.4, 950.6, 1266); g.lineTo(950.6, 1233.6); g.quadraticCurveTo(950.6, 1226.6, 943.6, 1226.6); g.lineTo(831.8, 1226.6); g.quadraticCurveTo(824.8, 1226.6, 824.8, 1233.6); g.lineTo(824.8, 1266); g.quadraticCurveTo(824.8, 1270.4, 829.2, 1271.2); g.closePath(); g.strokeStyle = W; g.lineWidth = 1.7; g.stroke();
    word("MASTER", 887.1, 1237.4, 22.6, 109.4); word("BAT", 848.4, 1257.7, 14.4, 30.9); word("GEN", 922.6, 1257.9, 14.4, 33.5);
    [[848.8, "BAT", 30.3], [925.2, "GEN", 33]].forEach(function (q) {
      word("ON", q[0], 1280, 15.5, 22.8); under(q[0], 1291.4, 19.8, -8); under(q[0], 1374, 19.8, 7.6); word("OFF", q[0] + 0.6, 1385, 15.5, 30.9);
      line([[q[0], 1399.4], [q[0], 1457]], 2.1); under(q[0], 1519.3, 19.8, 7.6); word(q[1], q[0] + 0.4, 1530, 15.2, q[2]);
    });
    // the ignition switch's words, each letter standing on the arc
    g.beginPath(); g.arc(1094, 1370.5, 76, Math.PI + 0.0658, -0.0658); g.lineTo(1094 + 51.2, 1365.5); g.arc(1094, 1370.5, 51.2, -0.0977, Math.PI + 0.0977, true); g.closePath(); g.lineWidth = 1.9; g.stroke();
    [["OFF", -69.5, 11.6], ["R", -42.7, 0], ["L", -22, 0], ["BOTH", 11.3, 9.3], ["START", 59.5, 10.7]].forEach(function (k) {
      for (var n = 0; n < k[0].length; n++) { g.save(); g.translate(1094, 1370.5); g.rotate((k[1] + (n - (k[0].length - 1) / 2) * k[2]) * Math.PI / 180); word(k[0].charAt(n), 0, -63, 16.4); g.restore(); }
    });
    word("BATTERY", 1052, 1516.5, 16.2, 71.8); word("CAUTION", 1051.6, 1536.4, 16.2, 70.6); word("GEN", 1129.4, 1516.5, 16.2, 33.2); word("FAIL", 1128.8, 1536.4, 16.2, 32.3);
    // the green switches: black frames, and their names
    [["12V", 27.7, "SOCKET", 65], ["FUEL", 40, "PUMP", 45.5], ["LDG", 31.8, "LIGHT", 46], ["NAV/AC", 58.6, "LIGHT", 46.4], ["COCKPIT", 69.5, "LIGHT", 46.4]].forEach(function (q, n) {
      var x = 847.6 + n * 76, y = RY - 65.5; B(x - 33, y, 66, 131, 9, "#5b6167"); [["#474b51", [-26, 2, 26, 2, 29.4, 3.6, 21, 20, -21, 20, -29.4, 3.6]], ["#41464b", [31, 8, 31, 123, 29.4, 127.4, 21, 114, 21, 20, 29.4, 3.6]], ["#34383c", [26, 129, -26, 129, -29.4, 127.4, -21, 114, 21, 114, 29.4, 127.4]], ["#2b2e32", [-31, 123, -31, 8, -29.4, 3.6, -21, 20, -21, 114, -29.4, 127.4]]].forEach(function (f) { var q = f[1]; g.fillStyle = f[0]; g.strokeStyle = f[0]; g.lineWidth = 1.2; g.lineJoin = "round"; g.beginPath(); for (var i = 0; i < q.length; i += 2) g[i ? "lineTo" : "moveTo"](x + q[i], y + q[i + 1]); g.closePath(); g.fill(); g.stroke(); });      // (its four sloping sides, each in its own light)
       B(x - 21.5, y + 19.5, 43, 95, 5, "#0a0c0d");
      under(x, 1731.6, 25.2, 7.6); word(q[0], x + 0.2, 1742.8, 16.2, q[1]); word(q[2], x, 1761.2, 16.2, q[3]);
    });
    // the breakers' names
    var WIDE = { "PFD 1": 41.4, "PFD 2": 42.7, ADAHRS: 63.6, AP: 21, SERVO: 55.4, PANEL: 51, "COM 1": 46.8, "COM 2": 46.8, NAV: 32.3, XPDR: 43.6, EIS: 25, AUDIO: 49.6, AIR: 20, BRAKE: 50, TRIM: 37.3, ARINC: 48.6, USB: 31.8 };
    AV.BREAKERS.forEach(function (b, n) {
      var x = 846.6 + (n % 5) * 76, k = Math.floor(n / 5), y = [1840.9, 1948.3, 2054][k], w = b[0].split(" "), two = w.length > 1 && b[0].length > 5; under(x, y, 19.5, 7.4); y += [11.4, 15.3, 11.2][k];
      if (two) { word(w[0], x + 0.6, y, 15.9, WIDE[w[0]]); word(w[1], x + 0.6, y + 18.6, 15.9, WIDE[w[1]]); } else word(b[0], x + 0.4, y, 15.9, WIDE[b[0]]);
    });
    // the maker's bird in thin lines, half behind the choke lever
    (function () {
      var K = 0.36 * CON[2] / 297, X = CON[0] + 0.315 * CON[2], Y = 2083.8 + 0.4 * (Y1 - 2083.8); function at(p) { return [X + (p[0] - 1169.5) * K, Y + (p[1] - 88) * K]; }
      g.save(); g.globalAlpha = 0.72;
      line([[1021, 90], [1137, 64], [1142, 66], [1178, 99], [1205, 64], [1318, 87], [1228, 92], [1188, 134], [1174, 134], [1126, 92], [1021, 90]].map(at), 1.15); line([[1212, 69], [1180, 107], [1146, 74]].map(at), 1); g.restore();
    })();
    word("CABIN", 1149, 2102.7, 16.6, 48.2); word("HEAT", 1149, 2121.6, 16.6, 41.4); word("PULL", 1149.5, 2144.5, 16.6, 35.5); word("ON", 1149.8, 2158.6, 16.6, 21.4);
    return c;
  }

  /* ---------------- the raised parts ---------------- */

  // The units: [rect, corner radius, how high it stands, the hollow its screen sits in, only with the separate radios]
  var UNITS = [[G3X, 22, H3, GLASS.g3x], [G5, 14, H5, GLASS.g5], [GMC, 12, 14], [GMCF, 2.5, HA], [GNC, 7, HR, GLASS.gnc, 1], [GNX, 7, HR, GLASS.gnx], [GTR, 7, HR, GLASS.gtr, 1], [TRIM, 6, 5], [ABR, 101.5, 7]];
  function heightAt(x, y) { var h = 0; UNITS.forEach(function (u) { var r = u[0]; if (x > r[0] && x < r[0] + r[2] && y > r[1] && y < r[1] + r[3]) h = u[2]; }); return h; }
  var SIDE = [-112, TOP + 18];                 // the dark corner of the face's picture

  function rounded(r, rad) {                   // a rounded box as points, going round
    var p = []; rad = Math.min(rad, r[2] / 2, r[3] / 2);
    [[r[0] + r[2] - rad, r[1] + rad, -90], [r[0] + r[2] - rad, r[1] + r[3] - rad, 0], [r[0] + rad, r[1] + r[3] - rad, 90], [r[0] + rad, r[1] + rad, 180]].forEach(function (c) {
      for (var i = 0; i <= 8; i++) { var a = (c[2] + i * 11.25) * Math.PI / 180; p.push([c[0] + rad * Math.cos(a), c[1] + rad * Math.sin(a)]); }
    });
    return p;
  }
  function norm(v) { var l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
  // A flat part standing out from h0 to h1 with a bevelled edge, wearing the picture (R = what it covers);
  // hole = a box cut through it (a screen sits in there), deep = how far down its floor is
  function prism(b, R, side, pts, h0, h1, bev, hole, deep) {
    var n = pts.length, x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, w = [1, 1, 1], i;
    pts.forEach(function (p) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); });
    var cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, kx = 1 - 2 * bev / (x1 - x0), ky = 1 - 2 * bev / (y1 - y0);
    function uv(p) { return [(p[0] - R[0]) / R[2], (p[1] - R[1]) / R[3]]; }
    var sd = uv(side), sds = [sd, sd, sd, sd], inn = pts.map(function (p) { return [cx + (p[0] - cx) * kx, cy + (p[1] - cy) * ky]; }), hp = null;
    if (hole) hp = inn.map(function (p) {          // the point on the hole's edge that faces each point of the outline
      var x = Math.max(hole[0], Math.min(hole[0] + hole[2], p[0])), y = Math.max(hole[1], Math.min(hole[1] + hole[3], p[1])); return [x, y];
    });
    for (i = 0; i < n; i++) {
      var j = (i + 1) % n, a = pts[i], c = pts[j], o = norm([c[1] - a[1], a[0] - c[0], 0]), ai = inn[i], ci = inn[j], f = [0, 0, 1];
      if (h1 - bev > h0) b.quad([a[0], a[1], h0], [c[0], c[1], h0], [c[0], c[1], h1 - bev], [a[0], a[1], h1 - bev], o, w, sds);
      b.quad([a[0], a[1], h1 - bev], [c[0], c[1], h1 - bev], [ci[0], ci[1], h1], [ai[0], ai[1], h1], norm([o[0], o[1], 1]), w, [uv(a), uv(c), uv(ci), uv(ai)]);
      if (hp) b.quad([ai[0], ai[1], h1], [ci[0], ci[1], h1], [hp[j][0], hp[j][1], h1], [hp[i][0], hp[i][1], h1], f, w, [uv(ai), uv(ci), uv(hp[j]), uv(hp[i])]);
      else b.quad([ai[0], ai[1], h1], [ci[0], ci[1], h1], [cx, cy, h1], [cx, cy, h1], f, w, [uv(ai), uv(ci), uv([cx, cy]), uv([cx, cy])]);
    }
    if (hole) {                                     // its walls
      var q = [[hole[0], hole[1]], [hole[0] + hole[2], hole[1]], [hole[0] + hole[2], hole[1] + hole[3]], [hole[0], hole[1] + hole[3]]];
      for (i = 0; i < 4; i++) { var s = q[i], t = q[(i + 1) % 4]; b.quad([s[0], s[1], h0], [t[0], t[1], h0], [t[0], t[1], h1], [s[0], s[1], h1], norm([s[1] - t[1], t[0] - s[0], 0]), w, sds); }
      if (deep) b.quad([q[0][0], q[0][1], h1 - deep], [q[1][0], q[1][1], h1 - deep], [q[2][0], q[2][1], h1 - deep], [q[3][0], q[3][1], h1 - deep], [0, 0, 1], w, q.map(uv));      // ... and its floor, painted like the rest
    }
  }
  function flatFan(b, R, pts, h, c) {
    function uv(p) { return [(p[0] - R[0]) / R[2], (p[1] - R[1]) / R[3]]; }
    for (var i = 0; i < pts.length; i++) { var a = pts[i], d = pts[(i + 1) % pts.length]; b.quad([a[0], a[1], h], [d[0], d[1], h], [c[0], c[1], h], [c[0], c[1], h], [0, 0, 1], [1, 1, 1], [uv(a), uv(d), uv(c), uv(c)]); }
  }
  function grow(s, e) { return [s[0] - e, s[1] - e, s[2] + 2 * e, s[3] + 2 * e]; }

  // A turned part round the middle: prof = [radius, height] points from the foot up; each step keeps its
  // own flat shading. col = one colour, or one for each step. knurl = steps cut with fine grooves (thin: narrow ones, one dark strip in three).
  function rev(b, prof, nv, col, knurl, thin) {
    for (var i = 0; i < prof.length - 1; i++) {
      var p = prof[i], q = prof[i + 1], c = Array.isArray(col) && typeof col[0] !== "number" ? col[i] : col, fc = typeof c === "function" ? c : null, kn = knurl && knurl.indexOf(i) >= 0, dr = q[0] - p[0], dh = q[1] - p[1], l = Math.hypot(dr, dh) || 1;
      for (var j = 0; j < nv; j++) {
        var a0 = j / nv * Math.PI * 2, a1 = (j + 1) / nv * Math.PI * 2, m = (a0 + a1) / 2, cut = kn && (thin ? j % 3 < 1 : j % 2), k = cut ? (thin ? 0.98 : 0.965) : 1, dk = thin ? 0.5 : 0.55, c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
        var n0 = kn ? [Math.cos(m) * dh / l, Math.sin(m) * dh / l, -dr / l] : [c0 * dh / l, s0 * dh / l, -dr / l], n1 = kn ? n0 : [c1 * dh / l, s1 * dh / l, -dr / l], ca = fc ? fc(n0) : c, cb = fc ? fc(n1) : c; if (cut) { ca = [ca[0] * dk, ca[1] * dk, ca[2] * dk]; cb = [cb[0] * dk, cb[1] * dk, cb[2] * dk]; }
        var A = [p[0] * k * c0, p[0] * k * s0, p[1]], B1 = [p[0] * k * c1, p[0] * k * s1, p[1]], C = [q[0] * k * c1, q[0] * k * s1, q[1]], D = [q[0] * k * c0, q[0] * k * s0, q[1]];
        b.v(A, n0, ca); b.v(B1, n1, cb); b.v(C, n1, cb); b.v(A, n0, ca); b.v(C, n1, cb); b.v(D, n0, ca);
      }
    }
  }
  // Polished steel: how light it is depends on the way it faces: the windshield above, the window at the side, the dark cabin
  function steel(l, w) {
    return function (n) {
      var u = Math.max(0, n[0] * -0.3 - n[1] * 0.72 + n[2] * 0.63), s = Math.max(0, n[0] * 0.93 + n[2] * 0.3 + n[1] * 0.2), d = Math.max(0, n[1] * 0.9 - n[2] * 0.2), v = l * (0.4 + 0.36 * u + 0.5 * Math.pow(u, 8) + 0.36 * Math.pow(s, 5) - 0.12 * d);
      return [Math.min(1, v * (1 + (w || 0.02))), Math.min(1, v), Math.min(1, v * (1 - (w || 0.02)))];
    };
  }
  // ... and a round polished lever: bright streaks along it, dark between them
  function polished(n) {
    function p(x, y, z, e) { return Math.pow(Math.max(0, n[0] * x + n[1] * y + n[2] * z), e); }
    var v = Math.min(1, 0.36 + 0.3 * p(0, -0.2, 0.97, 2) + 0.8 * p(-0.42, -0.2, 0.88, 11) + 0.5 * p(0.8, -0.1, 0.59, 18) + 0.55 * p(0, -0.94, 0.34, 3)); return [v, v * 0.985, v * 0.955];
  }
  function hex(h) { return [parseInt(h.substr(1, 2), 16) / 255, parseInt(h.substr(3, 2), 16) / 255, parseInt(h.substr(5, 2), 16) / 255]; }

  // (from the user's photo of the console)
  var ROCK = [["sock", 847], ["pump", 923], ["ldg", 999], ["nav", 1075], ["ckpt", 1151]], RY = 1652, ROCKD = -21.6;
  var BRK = AV.BREAKERS.map(function (b, n) { return { id: b[0], amp: b[1], x: 847 + (n % 5) * 76, y: 1802 + Math.floor(n / 5) * 106, r: 17 }; });
  var BIG = [{ id: "bat30", amp: "30", x: 847, y: 1487, r: 18 }, { id: "gen25", amp: "25", x: 925.5, y: 1487, r: 18 }];
  var TOG = [["bat", 847], ["gen", 925]], TGY = 1335, KEYP = [1095, 1369], LAMP = [["amber", 1051], ["red", 1131]], LMY = 1487.5, HEAT = [1071, 2117];

  // Everything as meshes. Bld = scene.js's Builder. (Call it after painting: the keys come from there.)
  function models(Bld, faceRel, consRel) {
    var M = {}, i;
    function mk(f) { var b = new Bld(); f(b); return b; }
    function relief(b, list) {
      b.keys = [];                                   // (its push buttons: which one, and where its corners are in the model, so that it can be drawn on its own while it's pressed)
      list.forEach(function (k) {
        var h = heightAt(k[0] + k[2] / 2, k[1] + k[3] / 2), at = b.d.length / 11, id = k[6] && keyAt(k); prism(b, FACE_R, SIDE, rounded(k, k[5] || 6), h, h + k[4], Math.min(2.2, k[4] / 2));
        if (id) b.keys.push({ id: id, at: at, n: b.d.length / 11 - at, x: k[0] + k[2] / 2, y: k[1] + k[3] / 2 });
      });
    }
    function unit(b, u) { prism(b, FACE_R, SIDE, rounded(u[0], u[1]), 0, u[2], Math.min(4, u[1]), u[3], 9); }
    // a half-round guard standing up beside the ELT's switch: at x, from y0 to y1, h high, on the plate
    function guard(b, x, y0, y1, h) {
      var u = [(SIDE[0] - FACE_R[0]) / FACE_R[2], (SIDE[1] - FACE_R[1]) / FACE_R[3]], U = [u, u, u, u], w = [2.4, 2.5, 2.6], wr = [5.6, 5.9, 6.2], m = (y0 + y1) / 2, r = (y1 - y0) / 2, t = 2.6, n = 16;
      for (var i = 0; i < n; i++) {
        var a = i / n * Math.PI, c = (i + 1) / n * Math.PI, A = [m - r * Math.cos(a), 8 + h * Math.sin(a)], C = [m - r * Math.cos(c), 8 + h * Math.sin(c)], q = (a + c) / 2;
        b.quad([x - t, A[0], A[1]], [x + t, A[0], A[1]], [x + t, C[0], C[1]], [x - t, C[0], C[1]], norm([0, -Math.cos(q) * h, Math.sin(q) * r]), wr, U);
        [-1, 1].forEach(function (s) { b.quad([x + s * t, A[0], 8], [x + s * t, A[0], A[1]], [x + s * t, C[0], C[1]], [x + s * t, C[0], 8], [s, 0, 0], w, U); });
      }
    }
    M.face = mk(function (b) {
      flatFan(b, FACE_R, outline(120), 0, [1000, MID]);
      flatFan(b, FACE_R, tab(), 0.6, [1000, 1000]);
      UNITS.forEach(function (u) { if (!u[4]) unit(b, u); }); relief(b, faceRel.face);
      BRACKETS.forEach(function (P) { prism(b, FACE_R, SIDE, P[0][0] < 0 ? P : P.slice().reverse(), 0, 3.4, 1.2); });
      prism(b, FACE_R, SIDE, rounded([1892, 863, 28, 52], 2), 8, 14, 2.5); guard(b, 1874, 844, 927, 27); guard(b, 1934, 844, 927, 27);
    });
    M.radios = mk(function (b) { UNITS.forEach(function (u) { if (u[4]) unit(b, u); }); relief(b, faceRel.radios); });
    var cs = [1000, 2180];
    M.cons = mk(function (b) {
      // (sheet metal, bent round at its sides)
      var P = rounded(CON, 20), R = 13, N = 5, cx = CON[0] + CON[2] / 2, cy = CON[1] + CON[3] / 2, w = [1, 1, 1], sd = [(cs[0] - CON[0]) / CON[2], (cs[1] - CON[1]) / CON[3]];
      function ring(k) { var t = k / N * Math.PI / 2, i = R * (1 - Math.cos(t)), kx = 1 - 2 * i / CON[2], ky = 1 - 2 * i / CON[3]; return P.map(function (p) { return [cx + (p[0] - cx) * kx, cy + (p[1] - cy) * ky, R * (Math.sin(t) - 1)]; }); }
      function uv(p) { return [(p[0] - CON[0]) / CON[2], (p[1] - CON[1]) / CON[3]]; }
      for (var k = 0; k <= N; k++) {
        var A = ring(k), C = k < N ? ring(k + 1) : null;
        P.forEach(function (p, i) {
          var j = (i + 1) % P.length, d = [P[j][1] - p[1], p[0] - P[j][0]], m = (k + 0.5) / N * Math.PI / 2, l = Math.hypot(d[0], d[1]), n = [d[0] / l * Math.cos(m), d[1] / l * Math.cos(m), Math.sin(m)];
          if (!k) b.quad([p[0], p[1], -90], [P[j][0], P[j][1], -90], A[j], A[i], [d[0] / l, d[1] / l, 0], w, [sd, sd, sd, sd]);
          if (C) b.quad(A[i], A[j], C[j], C[i], n, w, [uv(A[i]), uv(A[j]), uv(C[j]), uv(C[i])]);
          else b.quad(A[i], A[j], [cx, cy, 0], [cx, cy, 0], [0, 0, 1], w, [uv(A[i]), uv(A[j]), uv([cx, cy]), uv([cx, cy])]);
        });
      }
      // (the green switches' frames: from a low outer edge they rise on all four sides to the opening, so that lines run from corner to corner)
      ROCK.forEach(function (r) {
        var x = r[1], L = [[[x - 32.2, RY - 65.5, 64.4, 131], 9, 0], [[x - 32.2, RY - 65.5, 64.4, 131], 9, 4.6], [[x - 31, RY - 64.3, 62, 128.6], 8, 5.8], [[x - 22, RY - 46, 44, 97], 5, 10.4], [[x - 20.6, RY - 44.6, 41.2, 94.2], 4, 10.8], [[x - 19.6, RY - 43.6, 39.2, 92.2], 3.4, 10], [[x - 19.6, RY - 43.6, 39.2, 92.2], 3.4, 0]].map(function (l) { return rounded(l[0], l[1]).map(function (q) { return [q[0], q[1], l[2]]; }); });
        function uv(q) { return [(q[0] - CON[0]) / CON[2], (q[1] - CON[1]) / CON[3]]; }
        for (var k = 0; k < 6; k++) for (var i = 0; i < L[0].length; i++) {
          var j = (i + 1) % L[0].length, P = [L[k][i], L[k][j], L[k + 1][j], L[k + 1][i]], o = norm([P[1][1] - P[0][1], P[0][0] - P[1][0], 0]), dz = P[3][2] - P[0][2], dr = Math.hypot(P[3][0] - P[0][0], P[3][1] - P[0][1]), c = [0.8, 1.7, 1.12, 1.4, 0.7, 0.3][k] * (k > 3 ? 1 : 1 + 0.2 * o[0] - 0.16 * o[1]);
          b.quad(P[0], P[1], P[2], P[3], k === 5 ? [-o[0], -o[1], 0] : k === 4 ? [0, 0, 1] : norm([o[0] * dz, o[1] * dz, Math.max(dr, 0.01)]), [c, c, c], P.map(uv));
        }
      });
    });
    // knobs: a dark foot whose edge catches the light, then the outer knob (r across, h high): finely grooved, and smooth from s of the way up,
    // where it draws in toward the inner one (r2, h2), that's grooved too and has a round end. Without r2 it's a single one
    var KD = hex("#262b30"), KT = hex("#1c2024"), KE = hex("#5c656c"), KF = hex("#969ea4"), KB = hex("#3b4248"), KC = hex("#4a5259"), K1 = hex("#434a50"), K2 = hex("#4a5157"), K3 = hex("#50575d");
    function dome(r, h) { return [[r * 0.985, h - 5], [r * 0.95, h - 2.4], [r * 0.82, h - 0.7], [r * 0.52, h + 0.3], [0.001, h + 0.6]]; }
    // ("i": only the inner knob of the two, "o": only the outer: they turn on their own)
    function knob(r, h, r2, h2, s, collar, which) {
      return mk(function (b) {
        var foot = [[r + 2.7, 0], [r + 2.4, 1.8], [r + 0.7, 3.6], [r, 5]];
        if (!r2) { rev(b, foot.concat(dome(r, h)), 72, [KT, KF, KT, KD, K1, K1, K2, K3], [3], true); return; }
        if (which !== "i") rev(b, foot.concat([[r * 0.985, h * s], [r * 0.975, h * s + 1.5], [r * 0.93, h - 5], [r * 0.87, h - 1.5], [r2 + 1, h], [r2 - 1, h]]), 84, [KT, KF, KT, KD, KT, hex(collar), KC, KT, KT], [3], true);
        if (which !== "o") rev(b, [[r2, h - 7]].concat(dome(r2, h2)), 48, [KD, K1, K1, K2, K3], [0], true);
      });
    }
    ["o", "i"].forEach(function (w) { M["kG3X" + w] = knob(24, 53, 17.5, 96, 0.74, "#6a737a", w); M["kTune" + w] = knob(27, 41, 17.6, 95, 0.56, "#3b4248", w); }); M.kG5 = knob(16.6, 60); M.kSmall = knob(15.5, 50);
    // (the autopilot's panel: a round-ended knob with twelve soft waves round it)
    M.kGMC = mk(function (b) {
      var N = 72, P = [[1, 0, 1], [1, 4, 1], [0.985, 50, 1], [0.95, 56, 1], [0.84, 59, 0.75], [0.52, 60.4, 0.2], [0, 60.8, 0]], C = [KT, KD, KD, KB, K1, K1];
      function p(i, n) { var a = n / N * Math.PI * 2, q = P[i], r = 24.5 * q[0] * (1 + 0.045 * q[2] * (Math.cos(12 * a) - 0.4)); return [r * Math.cos(a), r * Math.sin(a), q[1]]; }
      function nn(i, n) { var a = n / N * Math.PI * 2, u = P[Math.max(0, i - 1)], w = P[Math.min(P.length - 1, i + 1)], dr = (w[0] - u[0]) * 24.5, dh = w[1] - u[1], l = Math.hypot(dr, dh) || 1, t = 0.5 * P[i][2] * Math.sin(12 * a); return norm([(Math.cos(a) - t * Math.sin(a)) * dh / l, (Math.sin(a) + t * Math.cos(a)) * dh / l, -dr / l]); }
      for (var i = 0; i < P.length - 1; i++) for (var n = 0; n < N; n++) [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]].forEach(function (k) { b.v(p(i + k[0], n + k[1]), nn(i + k[0], n + k[1]), C[i]); });
    });
    // the lit rings round the knobs of the autopilot's panel and the G5
    function hoop(r0, r1, col) { return mk(function (b) { for (var k = 0; k < 48; k++) { var a = k / 48 * 6.28319, d = (k + 1) / 48 * 6.28319; b.quad([r0 * Math.cos(a), r0 * Math.sin(a), 0], [r1 * Math.cos(a), r1 * Math.sin(a), 0], [r1 * Math.cos(d), r1 * Math.sin(d), 0], [r0 * Math.cos(d), r0 * Math.sin(d), 0], [0, 0, 1], hex(col)); } }); }
    M.hoopA = hoop(26.4, 31, "#fdf6bd"); M.hoop5 = hoop(17.4, 21.4, "#f5df82");
    // the pitch wheel of the autopilot's panel: the part of it that stands out of its slot, finely ribbed, smooth along both its edges (its axis, 65.5 behind the panel, is the middle)
    M.wheel = mk(function (b) {
      var R = 81.5, D = 65.5, N = 66, A = Math.asin(48.5 / R), i, X = [-13.5, -11.6, 11.6, 13.5], CR = hex("#8f8a72"), DK = hex("#20262c");
      function P(x, a, d) { return [x, (R - d) * Math.sin(a), (R - d) * Math.cos(a)]; }
      for (i = 0; i < N; i++) {
        var a = -A + 2 * A * i / N, c = -A + 2 * A * (i + 1) / N, m = (a + c) / 2, n = [0, Math.sin(m), Math.cos(m)], rib = hex(i % 3 ? "#2a3138" : "#14181c");
        b.quad(P(X[1], a, 1), P(X[2], a, 1), P(X[2], c, 1), P(X[1], c, 1), n, rib);
        [[0, 1, CR], [2, 3, DK]].forEach(function (q) { b.quad(P(X[q[0]], a, 0), P(X[q[1]], a, 0), P(X[q[1]], c, 0), P(X[q[0]], c, 0), n, q[2]); });      // (its left edge catches the light)
        [-1, 1].forEach(function (s) { var x = 13.5 * s, p = P(x, a, 0), q = P(x, c, 0); b.quad([x, p[1], D - 3], p, q, [x, q[1], D - 3], [s, 0, 0], KT); });
      }
    });
    // the master toggles: a round steel nut, knurled round its edge, the switch's own collar in it with a dark hole, and the lever with a ball at its end
    var CH = steel(1.24), CD = steel(0.72), CW = steel(1.36), HO = hex("#101214");
    M.nut = mk(function (b) {
      rev(b, [[31, 0], [31, 5.4], [29.6, 7], [23, 7.4], [22, 6.2], [20.4, 6.2], [20.4, 11], [19.2, 12.2], [14.2, 12.2], [13.4, 11], [13.4, 1]], 60, [CD, CH, CH, CD, steel(0.5), CD, CH, CH, CD, HO], [0]);
      rev(b, [[13.4, 2], [0.001, 2]], 24, HO); b.box(0, 16.8, 12.2, 5.4, 5.6, 0.9, HO);                          // (the slot in the collar)
    });
    M.bat = mk(function (b) { rev(b, [[7.6, -4], [7.4, 4], [6.7, 12], [7.4, 26], [8.4, 42], [8.6, 48], [9.6, 51.5], [11, 55], [11.7, 59.5], [11, 64.4], [8.8, 68.4], [5, 70.8], [0.001, 71.6]], 32, polished); });
    // the ignition switch: a wide polished ring on a finely grooved foot, the lock in it, the key with its black head and the steel ring that hangs from it
    M.barrel = mk(function (b) {
      rev(b, [[51.5, 0], [51.5, 9]], 150, CD, [0]); rev(b, [[51.5, 9], [51, 13], [48.5, 17], [43.5, 19.6], [36.5, 20.2], [34, 19.4], [33.2, 16.6], [31.6, 16.6], [31.2, 18.6], [27, 19.4], [0.001, 19.4]], 64, [CH, CH, CW, CW, CH, CD, HO, HO, CD, steel(1.05), steel(1, 0.09)]);
    });
    M.key = mk(function (b) {
      var BK = hex("#1b1e21"), HI = hex("#2d3135"); rev(b, [[17, 19], [17, 22], [15, 23.4], [0.001, 23.4]], 32, [CD, CH, steel(0.95, 0.1)]);
      b.box(0, 0, 34, 2.6, 19, 26, hex("#b9b4a6"));                                                                // the blade
      prismUp(b, [[-25, 45], [-29, 49], [-31, 57], [-31, 88], [-27, 97], [-18, 101], [18, 101], [27, 97], [31, 88], [31, 57], [29, 49], [25, 45]], 6.2, BK, HI);
      b.box(0, -24, 20.4, 3, 10, 1.4, [1, 1, 1]);                                                                  // which way it points
    });
    // a flat shape standing up from the console: pts = [along y, height], t to each side of the middle, its edges a little rounded
    function prismUp(b, pts, t, col, hi) {
      var n = pts.length, cy = 0, ch = 0; pts.forEach(function (p) { cy += p[0] / n; ch += p[1] / n; });
      pts.forEach(function (p, i) {
        var q = pts[(i + 1) % n], d = norm([0, q[1] - p[1], p[0] - q[0]]), out = d[1] * (p[0] - cy) + d[2] * (p[1] - ch) < 0 ? -1 : 1; d = [0, d[1] * out, d[2] * out];
        function I(z) { return [cy + (z[0] - cy) * 0.94, ch + (z[1] - ch) * 0.94]; } var a = I(p), c = I(q);
        b.quad([-t + 1.6, p[0], p[1]], [-t + 1.6, q[0], q[1]], [t - 1.6, q[0], q[1]], [t - 1.6, p[0], p[1]], d, hi);
        [-1, 1].forEach(function (s) {
          b.quad([s * (t - 1.6), p[0], p[1]], [s * (t - 1.6), q[0], q[1]], [s * t, c[0], c[1]], [s * t, a[0], a[1]], norm([s, d[1], d[2]]), hi); b.quad([s * t, a[0], a[1]], [s * t, c[0], c[1]], [s * t, cy, ch], [s * t, cy, ch], [s, 0, 0], col);
        });
      });
    }
    M.keyRing = mk(function (b) {                                                                                 // it hangs through the head's hole and lies on the console
      var R = 55, r = 2.5, n = 64, m = 10, top = 74, low = 7;
      function P(i, j) { var a = i / n * 6.28319, c = j / m * 6.28319, k = R + r * Math.cos(c), y = 53 - k * Math.cos(a); return [k * Math.sin(a) + 2, y, top + (low - top) * Math.pow(Math.max(0, Math.min(1, y / 108)), 0.8) + r * Math.sin(c)]; }
      function N(i, j) { var a = i / n * 6.28319, c = j / m * 6.28319; return norm([Math.cos(c) * Math.sin(a), -Math.cos(c) * Math.cos(a), Math.sin(c)]); }
      for (var i = 0; i < n; i++) for (var j = 0; j < m; j++) [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]].forEach(function (q) { b.v(P(i + q[0], j + q[1]), N(i + q[0], j + q[1]), CH(N(i + q[0], j + q[1]))); });
    });
    // A rocker of clear green plastic, dark (off) and lit, from the user's photo and the preflight video: two halves with a soft edge at their ends, where it
    // drops into its frame. The half that's pushed in lies level with the frame, straight down to its rounded end; the other one stands out, and you see its end.
    // It turns round a line ROCKD below the console: along it [u, w]. The edges at u = +-32.5, the middle a little lower. I on the upper half, O on the lower
    [["rockOff", { foot: "#245a3d", end: "#4b8c69", edge: "#a3cdb5", top: "#1f6440", mid: "#0b2a1a", low: "#1a4d33", sign: "#7fa792", side: "#113f26", foot2: "#0c2f1d", end2: "#164229", edge2: "#2f6547" }],
      ["rockOn", { foot: "#55e8a4", end: "#a9ffd6", edge: "#eafff5", top: "#4aeaa2", mid: "#74fbbd", low: "#38da94", sign: "#e2fff0", side: "#1fa86a", foot2: "#27b878", end2: "#30cc88", edge2: "#74efb8" }]].forEach(function (r) {
      M[r[0]] = mk(function (b) {
        var H = {}, on = r[0] === "rockOn", S = [], i, k, W = 18.1; Object.keys(r[1]).forEach(function (n) { H[n] = hex(r[1][n]); });
        function mix(a, c, t) { t = Math.max(0, Math.min(1, t)); return [0, 1, 2].map(function (n) { return a[n] + (c[n] - a[n]) * t; }); }
        function face(u) { return 38 + 4 * Math.abs(u) / 32.5; }
        // the line along it: [u, w, the way it faces, its color], from the upper end to the lower one
        function add(u, w, a, c) { S.push([u, w, [Math.sin(a), Math.cos(a)], c]); }
        var s0 = Math.atan2(4, 32.5), e0 = Math.atan2(24, 17.5);                       // (how steep a half and an end are)
        [-1, 1].forEach(function (s) {
          var half = s < 0 ? H.top : H.low, d = s > 0 ? "2" : "", foot = H["foot" + d], end = H["end" + d], edge = H["edge" + d], L = [], n;      // (the light comes from above: the lower end stays dark)
          for (n = 0; n <= 4; n++) { var t = n / 4; L.push([s * (50 - 16.2 * t), 18 + 22.2 * t, s * e0, mix(foot, end, t * t)]); }
          for (n = 1; n <= 5; n++) { var q = n / 6, a = e0 * (1 - q) - s0 * q; L.push([s * (31 + 2.8 * Math.sin(a) - 0.2), 39.35 + 2.5 * Math.cos(a), s * a, mix(edge, n < 3 ? end : half, Math.abs(n - 2.6) / 3)]); }      // (its soft edge catches the light)
          for (n = 0; n <= 6; n++) { t = n / 6; L.push([s * 29.5 * (1 - t), face(29.5 * (1 - t)), -s * s0 * (1 - Math.pow(t, 6)), mix(half, H.mid, Math.pow(t, 0.75))]); }
          if (s > 0) L.reverse(); L.forEach(function (l, m) { if (s > 0 && !m) return; add(l[0], l[1], l[2], l[3]); });
        });
        // across: flat, then rounded down to its sides, where the light shines through a little more
        var X = [[-W, 2.6, -1], [-W + 0.6, 1.1, -0.75], [-W + 2.2, 0.1, -0.3], [-W + 5, 0, 0], [W - 5, 0, 0], [W - 2.2, 0.1, 0.3], [W - 0.6, 1.1, 0.75], [W, 2.6, 1]];
        function P(l, x) { return [x[0], l[0] - l[2][0] * x[1], l[1] - l[2][1] * x[1]]; }
        function N(l, x) { var c = Math.sqrt(1 - x[2] * x[2]); return norm([x[2], l[2][0] * c, l[2][1] * c]); }
        function C(l, x) { return mix(l[3], on ? H.end : H.top, (on ? 0.25 : 0.5) * Math.abs(x[2])); }
        function v(l, x) { b.v(P(l, x), N(l, x), C(l, x)); }
        for (i = 0; i < S.length - 1; i++) {
          for (k = 0; k < X.length - 1; k++) { var a = S[i], c = S[i + 1], x = X[k], y = X[k + 1]; v(a, x); v(a, y); v(c, y); v(a, x); v(c, y); v(c, x); }
          [X[0], X[7]].forEach(function (x) { var p0 = P(S[i], x), p1 = P(S[i + 1], x); b.quad(p0, p1, [x[0], p1[1], 12], [x[0], p0[1], 12], [x[2], 0, 0], H.side); });
        }
        // its signs, molded in
        function up(x, u) { return [x, u, face(u) + 1]; }
        b.quad(up(-0.75, -23.5), up(0.75, -23.5), up(0.75, -11), up(-0.75, -11), [0, 0, 1], H.sign);
        for (k = 0; k < 28; k++) { var t0 = k / 28 * 6.2832, t1 = (k + 1) / 28 * 6.2832, O = function (t, R) { return up(R * Math.cos(t), 19.5 + R * Math.sin(t)); }; b.quad(O(t0, 6.3), O(t1, 6.3), O(t1, 7.5), O(t0, 7.5), [0, 0, 1], H.sign); }
      });
    });
    // breakers: a black six-sided nut, the threaded sleeve in it with a slot, the button (its rating on top), and the white band that shows when it's out
    var BC = hex("#33383d"), BB = hex("#15181a"), BE = hex("#4b5258"), BT = hex("#24282c"), WB = hex("#f2f3f1");
    M.collar = mk(function (b) {
      rev(b, [[1.46, 0], [1.46, 0.36], [1.36, 0.46], [1.18, 0.46]], 6, [BC, BE, BC]);
      rev(b, [[1.18, 0.44], [1.18, 0.58], [1.13, 0.62], [1.18, 0.66], [1.18, 0.78], [1.13, 0.82], [1.18, 0.86], [1.18, 1], [1.12, 1.06], [0.99, 1.06], [0.99, 0.5]], 32, [BT, BB, BE, BT, BB, BE, BT, BE, BT, HO]);
      b.box(0, -1.07, 0.9, 0.3, 0.26, 0.34, HO);
    });
    M.button = mk(function (b) { rev(b, [[0.94, -0.6], [0.94, 1]], 28, WB); rev(b, [[0.97, 1], [0.97, 1.92], [0.93, 2.02], [0.86, 2.06], [0.82, 1.99], [0.001, 1.99]], 32, [BB, BE, hex("#3a4046"), BB, BB]); });
    // the two big ones by the master switches: a steel nut with its corners up and down, a steel sleeve, a low black button
    M.collarHex = mk(function (b) {
      rev(b, [[31, 0], [31, 6], [28.6, 8], [20, 8]], 6, [CD, CH, steel(1.2, 0.03)]);
      rev(b, [[19.4, 7.8], [19.4, 12.4], [18, 13.8], [16.6, 13.8], [16.2, 6]], 40, [CD, CH, CW, HO]);
    });
    M.buttonBig = mk(function (b) { rev(b, [[15, -14], [15, 9]], 28, WB); rev(b, [[15.6, 9], [15.6, 14], [14.4, 15.6], [0.001, 15.6]], 32, [BB, BE, BB]); });
    M.lamp = mk(function (b) { rev(b, [[14.8, 0], [14.8, 1.6], [13.4, 2.4]], 28, [HO, BC]); });
    [["amberOff", "#a35c0c"], ["redOff", "#8c0d1f"], ["amberOn", "#ffb63c"], ["redOn", "#ff4438"]].forEach(function (l) { M[l[0]] = mk(function (b) { rev(b, [[13.7, 0.5], [13.4, 3.5], [11.8, 7.2], [8.6, 10], [4.4, 11.6], [0.001, 12]], 28, hex(l[1])); }); });
    ["green", "#4dff5c", "yellow", "#ffe14a", "blue", "#2aa9f0"].forEach(function (c, n, all) { if (n % 2) return; M["led_" + c] = mk(function (b) { b.quad([-10.6, -3.3, 0], [10.6, -3.3, 0], [10.6, 3.3, 0], [-10.6, 3.3, 0], [0, 0, 1], hex(all[n + 1])); }); });
    // a lit band round the edge of one of the autopilot's keys, in to a window w by h
    function band(w, h, col) { return mk(function (b) { var P = rounded([-24.5, -17.25, 49, 34.5], 5), c = hex(col); P.forEach(function (p, i) { var q = P[(i + 1) % P.length]; function I(z) { return [clamp(z[0], -w / 2, w / 2), clamp(z[1], -h / 2, h / 2), 0]; } b.quad([p[0], p[1], 0], [q[0], q[1], 0], I(q), I(p), [0, 0, 1], c); }); }); }
    M.apOn = band(43, 28.5, "#62e36c"); M.apBlue = band(28, 22, "#62b7e4");
    // the airbrake switch and the cabin heat knob's rod
    M.brakeKnob = mk(function (b) {
      // a dark round knob with a groove near its end; the end is cut to two sloping halves, and the ridge between them says where it points
      var R = 43, N = 60, i, SD = hex("#1c2024"), GV = hex("#0b0d0f"), TL = hex("#33383d"), TR = hex("#454b50");
      function up(x, y) { return 67 + 7 * y / R - Math.abs(x) * 0.42; }
      function at(n, r, d) { var a = n / N * Math.PI * 2, x = Math.sin(a), y = -Math.cos(a); return [r * x, r * y, d === undefined ? 0 : up(R * x, R * y) - d]; }
      for (i = 0; i < N; i++) {
        var a = (i + 0.5) / N * Math.PI * 2, nr = [Math.sin(a), -Math.cos(a), 0], s = a < Math.PI ? 1 : -1, P0 = at(i, R), P1 = at(i + 1, R), y0 = -R * Math.cos(i / N * Math.PI * 2), y1 = -R * Math.cos((i + 1) / N * Math.PI * 2);
        b.quad(P0, P1, at(i + 1, R - 0.6, 11), at(i, R - 0.6, 11), nr, SD); b.quad(at(i, R - 2.4, 11), at(i + 1, R - 2.4, 11), at(i + 1, R - 2.4, 8), at(i, R - 2.4, 8), nr, GV);
        b.quad(at(i, R - 0.6, 11), at(i + 1, R - 0.6, 11), at(i + 1, R - 2.4, 11), at(i, R - 2.4, 11), [0, 0, 1], GV);
        b.quad(at(i, R - 1, 8), at(i + 1, R - 1, 8), at(i + 1, R - 1, 0), at(i, R - 1, 0), nr, SD);
        b.quad(at(i, R - 1, 0), at(i + 1, R - 1, 0), [0, y1, up(0, y1)], [0, y0, up(0, y0)], norm([0.42 * s, -7 / R, 1]), s > 0 ? TR : TL);
      }
    });
    M.heatFoot = mk(function (b) { rev(b, [[39.6, -6], [40, 0], [40, 33], [39.2, 36.4], [37, 38.6], [34, 39.2], [12, 39.2], [11, 38], [0.001, 38]], 72, [KT, KD, KT, KC, KE, KD, BB, KT, BB]); });
    M.heat = mk(function (b) { rev(b, [[20, 0], [29, 1.4], [31, 4], [31, 27], [29.6, 30.6], [26, 32.4], [22, 32.6], [20.5, 31.4], [0.001, 30.8]], 78, [BB, KD, K1, KD, KC, KD, BB, KT], [2], true); });
    M.rod = mk(function (b) { rev(b, [[9.6, -170], [9.6, 4]], 6, steel(0.9, -0.03)); });
    // the numbers on the breakers: small round labels cut from their own picture (see brkCanvas)
    BRK.concat(BIG).forEach(function (q, n) {
      M["cap" + n] = mk(function (b) { var u = (n % 6) / 6, v = Math.floor(n / 6) / 3; for (var k = 0; k < 24; k++) { var a = k / 24 * 6.2832, d = (k + 1) / 24 * 6.2832, U = function (t) { return [u + (0.5 + 0.48 * Math.cos(t)) / 6, v + (0.5 + 0.48 * Math.sin(t)) / 3]; }, m = [u + 1 / 12, v + 1 / 6]; var R = q.r === 17 ? 0.82 * 17 : 14.4, Z = q.r === 17 ? 34.2 : 16; b.quad([R * Math.cos(a), R * Math.sin(a), Z], [R * Math.cos(d), R * Math.sin(d), Z], [0, 0, Z], [0, 0, Z], [0, 0, 1], [1, 1, 1], [U(a), U(d), m, m]); } });
    });
    // the screens, each just under the front of its unit
    SCREENS.forEach(function (s) { var r = s.r, h = up(s); M["scr_" + s.id] = mk(function (b) { b.quad([r[0], r[1], h], [r[0] + r[2], r[1], h], [r[0] + r[2], r[1] + r[3], h], [r[0], r[1] + r[3], h], [0, 0, 1], [1, 1, 1], [[0, 0], [1, 0], [1, 1], [0, 1]]); }); });
    return M;
  }
  function prismPlain(b, pts, h0, h1, bev, col) {
    var t = { quad: function (a, c, d, e, n) { b.quad(a, c, d, e, n, col); } }; prism(t, [0, 0, 1, 1], [0, 0], pts, h0, h1, bev);
  }
  function brkCanvas() {
    var c = document.createElement("canvas"); c.width = 512; c.height = 256; g = c.getContext("2d"); g.fillStyle = "#17191b"; g.fillRect(0, 0, 512, 256);
    BRK.concat(BIG).forEach(function (q, n) { var x = (n % 6 + 0.5) * 512 / 6, y = (Math.floor(n / 6) + 0.52) * 256 / 3; cap(q.amp, x, y, q.r !== 17 ? 60 : q.amp.length > 1 ? 47 : 44, q.amp.length === 1 ? 0 : q.r === 17 ? 40 : 59, "#f4f5f4", null, q.r === 17 ? "500" : "bold", SANS); });
    return c;
  }

  /* ---------------- the screens ---------------- */

  var SCREENS = [
    { id: "g3x", r: G3XS, w: 1280, h: 768, fn: function (q, A, l) { AV.draw.g3x(q, A, 1280, l); } }, { id: "g5", r: G5S, w: 640, h: 452, fn: AV.draw.g5 }, { id: "gnx", r: GNXS, w: 720, h: 245, fn: AV.draw.gnx },
    { id: "gnc", r: GNCS, w: 480, h: 88, fn: AV.draw.gnc, radio: true }, { id: "gtr", r: GTRS, w: 480, h: 88, fn: AV.draw.gtr, radio: true }
  ];
  function up(s) { return heightAt(s.r[0] + 5, s.r[1] + 5) - 4; }      // how high above the panel a screen is
  // Draw one onto its canvas, px wide. Its tappable parts go in s.hits, in panel units.
  function paintScreen(s, A, px) {
    var c = s.c || (s.c = document.createElement("canvas")), w = px, h = Math.round(px * s.r[3] / s.r[2]), l = [];
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; s.g = c.getContext("2d"); }
    s.g.setTransform(w / s.w, 0, 0, h / s.h, 0, 0);
    // (a mistake in one screen's drawing stays in that screen: the others, and the keys, keep working)
    try { s.fn(s.g, A, l); s.err = ""; } catch (e) { if (s.err !== e.message) console.error("The " + s.id + " screen couldn't be drawn:", e); s.err = e.message; c.width = w; if (!l.length) return c; }
    var kx = s.r[2] / s.w, ky = s.r[3] / s.h;
    s.hits = l.map(function (q) { return { id: q[0], x: s.r[0] + q[1] * kx, y: s.r[1] + q[2] * ky, w: q[3] * kx, h: q[4] * ky, up: up(s), look: /^ref-/.test(q[0]) }; });
    return c;
  }

  /* ---------------- the moving parts, each frame ---------------- */

  // A part's own matrix: at x, y, h; turned rz degrees in the panel's plane, tipped rx about its width; sized s
  function place(x, y, h, rz, rx, s, sz) {
    var a = (rz || 0) * Math.PI / 180, t = (rx || 0) * Math.PI / 180, c = Math.cos(a), n = Math.sin(a), ct = Math.cos(t), st = Math.sin(t); s = s || 1; sz = sz || s;
    return [c * s, n * s, 0, 0, -n * ct * s, c * ct * s, st * s, 0, n * st * sz, -c * st * sz, ct * sz, 0, x, y, h, 1];
  }
  var KEYAT = { OFF: -70, R: -43, L: -22, BOTH: 12, START: 60 }, ABAT = { RETR: -45, AUTO: 0, EXT: 45 };
  // Where each moving part is now, easing there (dt seconds; 0 = at once). A.mv keeps them.
  function ease(A, dt) {
    var m = A.mv, w = { key: KEYAT[A.key], ab: ABAT[A.airbrake], bat: A.bat ? 1 : 0, gen: A.gen ? 1 : 0, heat: A.heat ? 1 : 0, bat30: A.bat30 ? 0 : 1, gen25: A.gen25 ? 0 : 1, valve: A.valve ? 1 : 0, brake: A.brake ? 1 : A.hand || 0, flaps: A.flaps || 0, choke: A.choke || 0, tk: A.tk || 0 }, busy = false;
    Object.keys(A.rock).forEach(function (r) { w["r-" + r] = A.rock[r] ? 1 : 0; }); Object.keys(A.brk).forEach(function (b) { w["b-" + b] = A.brk[b] ? 0 : 1; });
    if (!m) { A.mv = w; push(A, dt); return false; }
    for (var q in w) { var d = w[q] - m[q]; if (Math.abs(d) < 0.01 || !dt) m[q] = w[q]; else { m[q] += d * (1 - Math.exp(-dt / (SLOW[q] || 0.055))); busy = true; } }
    return push(A, dt) || busy;
  }
  // The push buttons: A.push[id] = { on: a finger is on it, p: how far in it is (1 = all the way; a little under 0 as it springs back out) }. It stays
  // in for a moment, however short the tap
  function push(A, dt) {
    var K = A.push, id, k, n, i, any = false;
    for (id in K) {
      k = K[id]; k.t = (k.t || 0) + dt; n = Math.max(1, Math.ceil(dt / 0.004));
      for (i = 0; i < n; i++) { k.v = (k.v || 0) + ((k.on || k.t < 0.1 ? 1 : 0) - k.p) * 2400 * dt / n - (k.v || 0) * 42 * dt / n; k.p = Math.min(1.1, k.p + k.v * dt / n); }
      if (!k.on && k.t > 0.1 && Math.abs(k.p) < 0.01 && Math.abs(k.v) < 0.4) delete K[id]; else any = true;
    }
    return any;
  }
  var DEEP = 4.6, TIGHT = 0.06;                       // how far a button goes in (of the HK it stands out), and how much smaller it looks then
  function pushed(A, id) { var k = A.push && A.push[id]; return k ? k.p : 0; }
  // Where a pressed button is: its middle x, y, how far in it is
  function pushMat(x, y, p) { var s = 1 - TIGHT * Math.max(0, p); return [s, 0, 0, 0, 0, s, 0, 0, 0, 0, 1, 0, x * (1 - s), y * (1 - s), -DEEP * p, 1]; }
  // A push button's tap area and name, from where it's painted
  var PUSH = null;
  function keyAt(k) {
    PUSH = PUSH || hits().filter(function (h) { return !h.f && !h.look; });
    var q = PUSH.filter(function (h) { return Math.abs(h.x - k[0]) < 1 && Math.abs(h.y - k[1]) < 1 && Math.abs(h.w - k[2]) < 1.5 && Math.abs(h.h - k[3]) < 1.5; })[0]; return q ? q.id : "";
  }
  function isKey(id) { return /^(gnc-(mon|cn|obs|tf|func|clr|ent|swap)|gtr-(menu|k1|k2|swap|mon)|g3x-(nrst|dto|menu|back)|gx-home|g5-pwr|ap-\w+)$/.test(id); }
  // The knobs with two rings: [how wide the inner one is, how high above the panel the outer one's top is and the inner one's]
  var KNOB2 = { "g3x-kl": [17.5, H3 + 53, H3 + 96], "g3x-kr": [17.5, H3 + 53, H3 + 96], "gnx-knob": [17.6, HR + 41, HR + 95], "gnc-tune": [17.6, HR + 41, HR + 95], "gtr-tune": [17.6, HR + 41, HR + 95] };
  // How wide each knob is, and from where to where it stands out from the panel (of two rings: the outer one). From the side you see all of that, so all of it answers
  var BODY = { "g3x-kl": [26, H3, H3 + 53], "g3x-kr": [26, H3, H3 + 53], "baro-knob": [18.6, H5, H5 + 60], "hdg-knob": [25.5, HA, HA + 60], "alt-knob": [25.5, HA, HA + 60] };
  ["gnx-knob", "gnc-tune", "gtr-tune"].forEach(function (k) { BODY[k] = [29, HR, HR + 41]; }); ["gnc-pwr", "gnc-nvol", "gtr-pwr"].forEach(function (k) { BODY[k] = [17.5, HR, HR + 50]; });
  var SLOW = { valve: 0.24, brake: 0.12, flaps: 0.16, choke: 0.1 };
  // [mesh, its matrix on the panel, on the console?, how to draw it: lit from inside (glow), shiny (gloss)]
  function parts(A, radios) {
    var m = A.mv || (ease(A, 0), A.mv), o = [], dg = A.gmcOn = A.up.gmc > 2;
    function face(k, x, y, h, rz, rx, s, op) { o.push({ m: k, p: place(x, y, h, rz, rx, s), f: 0, o: op || KN }); }
    function cons(k, x, y, h, rz, rx, s, op) { o.push({ m: k, p: place(x, y, h, rz, rx, s), f: 1, o: op || KN }); }
    // A knob with two rings: how far each has been turned is in A.kt (degrees: [outer, inner]). Pushed, the inner one goes in (a single one: all of it)
    function two(k, id, x, y, h) { var t = A.kt && A.kt[id] || [0, 0]; face(k + "o", x, y, h, t[0]); face(k + "i", x, y, h - DEEP * pushed(A, id), t[1]); }
    two("kG3X", "g3x-kl", 241.6, 923, H3 - 0.5); two("kG3X", "g3x-kr", 1040, 920, H3 - 0.5); face("kG5", KG5[0], KG5[1], H5 - 0.5 - DEEP * pushed(A, "baro-knob"), A.baro * 7 + (A.kt && A.kt["baro-knob"] || [0])[0]); if (A.up.g5 >= 1) face("hoop5", KG5[0], KG5[1], H5 + 0.4, 0, 0, 1, GLOW);
    face("kGMC", 654.6, 137.8, HA - 0.5 - DEEP * pushed(A, "hdg-knob"), A.bug * 4); face("kGMC", 1072.4, 136, HA - 0.5 - DEEP * pushed(A, "alt-knob"), A.altSel * 0.12); face("wheel", 944, 165, HA - 65.5, 0, (A.wheel || 0) % 3 * 1.105); if (dg) { face("hoopA", 654.6, 137.8, HA + 0.4, 0, 0, 1, GLOW); face("hoopA", 1072.4, 136, HA + 0.4, 0, 0, 1, GLOW); }
    two("kTune", "gnx-knob", 1745, 821.7, HR - 0.5);
    function vol(id, x, y, q, off) { face("kSmall", x, y, HR - 0.5 - DEEP * pushed(A, id), off ? -160 : q.lv * 2.7 - 135); }      // (a click below 0: off)
    if (radios) { vol("gnc-pwr", 1255.7, 554.3, A.com2, !A.com2.vol); vol("gnc-nvol", 1254.7, 635, A.nav2); two("kTune", "gnc-tune", 1739.7, 630.3, HR - 0.5); vol("gtr-pwr", 1243, 938.7, A.com1, !A.com1.vol); two("kTune", "gtr-tune", 1737, 951.7, HR - 0.5); }
    face("brakeKnob", ABK[0], ABK[1], 6, m.ab, 0, 1);
    if (A.power && A.brk.TRIM) { var t = Math.round(9 + A.trim * (A.trim < 0 ? 9 : 10)), ty = LEDS.y + LEDS.d * (t + 0.5) + 0.5; face(t === 9 ? "led_yellow" : "led_green", TRIMX + 1.2, ty, 6, 0, 0, 1, GLOW); o.push({ m: "halo", p: place(TRIMX + 1.2, ty, 8, 0, 0, 24), f: 0, o: { halo: t === 9 ? [0.9, 0.95, 0.1, 0.34] : [0.2, 1, 0.25, 0.34] } }); }      // (the tenth of the twenty is neutral)
    if (dg) Object.keys(AP).forEach(function (k) { var on = (" " + A.ap + " ").indexOf(" " + k + " ") >= 0; var d = pushed(A, "ap-" + k); if (on || k === "LVL") face(on ? "apOn" : "apBlue", AP[k][0], AP[k][1], HA + HK + 0.9 - DEEP * d, 0, 0, 1 - TIGHT * Math.max(0, d), GLOW); });
    TOG.forEach(function (q) { cons("nut", q[1], TGY, 0, 0, 0, 1, SHINE); cons("bat", q[1], TGY + 2, 6, 0, (m[q[0]] * 2 - 1) * 26, 1, SHINE); });
    cons("barrel", KEYP[0], KEYP[1], 0, 0, 0, 1, SHINE); cons("key", KEYP[0], KEYP[1], 0, m.key, 0, 1); cons("keyRing", KEYP[0], KEYP[1], 0, 0, 0, 1, SHINE);
    ROCK.forEach(function (r) { var on = A.rock[r[0]] && A.power; cons(on ? "rockOn" : "rockOff", r[1], RY + 2.5, ROCKD, 0, (m["r-" + r[0]] * 2 - 1) * 14, 1, on ? GLOW : SHINE); if (on) o.push({ m: "halo", p: place(r[1], RY + 2.5, 31, 0, 0, 100), f: 1, o: { halo: [0.16, 0.88, 0.48, 0.42] } }); });
    BRK.forEach(function (b, n) { var h = m["b-" + b.id] * 0.62 * b.r; cons("collar", b.x, b.y, 0, 0, 0, b.r); cons("button", b.x, b.y, h, 0, 0, b.r); cons("cap" + n, b.x, b.y, h + 0.5, 0, 0, 1, LABEL); });      // (its number a hair higher, or the button cuts into it)
    BIG.forEach(function (b, n) { var h = m[b.id] * 11; cons("collarHex", b.x, b.y, 0, 30, 0, 1, SHINE); cons("buttonBig", b.x, b.y, h, 0, 0, 1); cons("cap" + (n + BRK.length), b.x, b.y, h, 0, 0, 1, LABEL); });
    LAMP.forEach(function (l, n) { var on = n ? A.genFail : A.power && A.volts > 1 && A.volts < 11.8; cons("lamp", l[1], LMY, 0, 0, 0, 1); cons(l[0] + (on ? "On" : "Off"), l[1], LMY, 0, 0, 0, 1, on ? GLOW : SHINE); if (on) o.push({ m: "halo", p: place(l[1], LMY, 16, 0, 0, 58), f: 1, o: { halo: n ? [1, 0.15, 0.1, 0.8] : [1, 0.6, 0.1, 0.7] } }); });
    cons("heatFoot", HEAT[0], HEAT[1], 0); cons("rod", HEAT[0], HEAT[1], 41 + m.heat * 150, 0, 0, 1, SHINE); cons("heat", HEAT[0], HEAT[1], 41 + m.heat * 150);
    return o;
  }
  var KN = { gloss: 0.45 }, SHINE = { gloss: 0.3 }, GLOW = { unlit: true }, LABEL = { label: true };

  // What you can tap on the panel (the screens add their own: SCREENS[n].hits). v = the view it belongs to.
  function hits() {
    var o = [];
    function H(f, id, x, y, w, h, v, up) { o.push({ f: f, id: id, x: x, y: y, w: w, h: h, v: v, up: up || 24 }); }
    // The last one's light is a ring round it, outside its lettering: middle, radius, how high (and what it moves with, how far)
    function ring(x, y, r, up, on, by) { o[o.length - 1].ring = { x: x, y: y, r: r, up: up, on: on, by: by }; }
    function K(id, x, y, r, v, up) { H(0, id, x - r, y - r, 2 * r, 2 * r, v, up); }      // (a knob: about halfway up it)
    K("g3x-kl", 241.6, 923, 30, "g3x", H3 + 48); K("g3x-kr", 1040, 920, 30, "g3x", H3 + 48); [["nrst", 328, 910, 38, 26], ["dto", 420.6, 909, 38, 27], ["menu", 827, 907.5, 38, 26.5], ["back", 918, 907.5, 39, 26.5]].forEach(function (k) { H(0, "g3x-" + k[0], k[1], k[2], k[3], k[4], "g3x", H3 + HK); }); K("baro-knob", KG5[0], KG5[1], 24, "g5", H5 + 30); K("g5-pwr", 1258, 472, 20, "g5", H5 + 4);
    K("hdg-knob", 654.6, 137.8, 32, "gmc", HA + 30); ring(654.6, 137.8, 36.5, HA + 4); K("alt-knob", 1072.4, 136, 32, "gmc", HA + 30); ring(1072.4, 136, 36.5, HA + 4); H(0, "gmc-wheel", 928, 116, 32, 98, "gmc", HA + 14);
    Object.keys(AP).forEach(function (k) { H(0, "ap-" + k, AP[k][0] - 24.5, AP[k][1] - 17.25, 49, 34.5, "gmc", HA + HK); });
    K("gnc-pwr", 1255.7, 554.3, 20, "gnc", HR + 25); K("gnc-nvol", 1254.7, 635, 20, "gnc", HR + 25); H(0, "gnc-mon", 1285.7, 568.7, 33.3, 24, "gnc", HR + HK); [["cn", 1329.8], ["obs", 1392.3], ["tf", 1455.5], ["func", 1535.5], ["clr", 1598.2], ["ent", 1661.5]].forEach(function (k) { H(0, "gnc-" + k[0], k[1] - 17.5, 631.4, 35, 25.7, "gnc", HR + HK); }); H(0, "gnc-swap", 1670, 567, 35.7, 25.7, "gnc", HR + HK); K("gnc-tune", 1739.7, 630.3, 31, "gnc", HR + 45); ring(1739.7, 630.3, 37, HR + 6);
    H(0, "gx-home", 1711, 739, 34, 40, "gnx", HR + HK); K("gnx-knob", 1745, 821.7, 31, "gnx", HR + 45); ring(1745, 821.7, 37, HR + 6); K("gtr-pwr", 1243, 938.7, 20, "gtr", HR + 25); H(0, "gtr-swap", 1680, 885.3, 35.7, 25, "gtr", HR + HK); H(0, "gtr-mon", 1737, 886, 36, 25, "gtr", HR + HK); H(0, "gtr-menu", 1226.7, 883.7, 35.7, 25, "gtr", HR + HK); H(0, "gtr-k1", 1286.7, 883, 35.7, 25, "gtr", HR + HK); H(0, "gtr-k2", 1286.7, 927, 35.7, 24, "gtr", HR + HK); K("gtr-tune", 1737, 951.7, 31, "gtr", HR + 45); ring(1737, 951.7, 37, HR + 6);
    H(0, "airbrake", ABR[0], ABR[1], ABR[2], ABR[3], "abrk", 14); ring(ABR[0] + ABR[2] / 2, ABR[1] + ABR[3] / 2, 106, 8);
    TOG.forEach(function (q, n) { H(1, q[0], q[1] - 36, TGY - 46, 72, 88, "master", 26); H(1, ["b30", "b25"][n], BIG[n].x - 27, BIG[n].y - 30, 54, 60, "master", 14); }); H(1, "key", KEYP[0] - 56, KEYP[1] - 56, 112, 112, "master", 40); ring(1094, 1370, 85, 6);
    ROCK.forEach(function (r) { H(1, "r-" + r[0], r[1] - 32, RY - 65.5, 64, 131, "switches", 12); }); BRK.forEach(function (b) { H(1, "brk-" + b.id, b.x - 28, b.y - 27, 56, 58, "breakers", 24); }); H(1, "heat", HEAT[0] - 42, HEAT[1] - 42, 84, 84, "switches", 60); ring(HEAT[0], HEAT[1], 46, 60, "heat", 150);
    // (only to look at: these get a yellow ring)
    [[1, "rockers", 811, 1583, 376, 190, 12], [1, "breakers", 808, 1774, 382, 318, 20], [1, "lamp-bat", LAMP[0][1] - 22, LMY - 22, 44, 44, 12], [1, "lamp-gen", LAMP[1][1] - 22, LMY - 22, 44, 44, 12], [0, "g3x"].concat(G3XS, H3 - 4), [0, "g5"].concat(G5S, H5 - 4), [0, "gnc"].concat(GNCS, HR - 4), [0, "gnx"].concat(GNXS, HR - 4), [0, "gtr"].concat(GTRS, HR - 4), [0, "elt"].concat(ELT, 10), [0, "trim-lights", -37, 452, 112, 221, 6]].forEach(function (q) { o.push({ f: q[0], id: q[1], x: q[2], y: q[3], w: q[4], h: q[5], up: q[6], look: true }); });
    return o;
  }

  window.ChairFlyingPanel = {
    code: panel,                                  // (for scene.js's helper)
    FACE: FACE, CONS: CONS, S: S, point: point, matrix: matrix, outline: outline, arch: arch, ends: ends, edge: edge, foot: foot, low: low, tab: tab, END_Y: END_Y, paintFace: function (tail, radios, big) { var c = paintFace(tail, radios, big); return { c: c, rel: REL }; },
    paintCons: function (big) { return { c: paintCons(big) }; }, models: models, brkCanvas: brkCanvas, SCREENS: SCREENS, paintScreen: paintScreen, parts: parts, ease: ease, hits: hits, isKey: isKey, KNOB2: KNOB2, BODY: BODY, pushed: pushed, pushMat: pushMat,
    R: { g3x: G3X, g5: G5, gmc: GMC, gnc: GNC, gnx: GNX, gtr: GTR, con: CON, abrk: ABR, elt: ELT, bag: BAG, trim: TRIM }
  };
})();
