/*
  CHAIR FLYING — 3D view of the airport.
  Shows your airplane from behind and about 15 ft above it (like a
  third-person view) and flies it to each step. Steps in data.js say
  where the airplane is with  at: "point-name"  (the names are in
  ROUTES below, and listed in data.js). You should not need to edit
  this file. Drawn with WebGL, no extra downloads.

  Not for navigation: the airport is simplified from the FAA diagram.
*/
(function () {
  "use strict";

  /* ------------------------------------------------------------------
     KTKI, McKinney National.
     Distances in feet. x = north, y = east. Taxiways and ramps are on
     the west side of the runway; both patterns (36 right, 18 left) are
     on the east side.

     Route points can be given as:
       u = feet down the runway from the end you take off from
       v = feet out to the side of your traffic pattern
       y = feet east (minus = west) of the centerline, for taxiways
       x = feet north of the runway's middle, for places on the field
     alt = feet above the ground. cam = "g" on the ground (moves slower),
     "p" or "f" in the air. flaps = 0, 1 or 2 (for +1, +2), kept until a
     later point changes it; the flaps move on the way to that point.
     ext = how much of the extension this point moves out (0 to 1). When
     you follow traffic, your downwind goes EXTEND feet further, so base
     and final start further out and the airplane ahead has time to land
     and clear the runway.
     x can also be "hold" (the taxiway you hold short at: Bravo 7 or Bravo 1)
     or "exit" (where you turn off after landing: Bravo 4 on both runways)
     or "exitAhead" (on the runway, just before that turn),
     set in runwaySetup().
     ------------------------------------------------------------------ */
  // The airport, measured off the FAA airport diagram for KTKI.
  var RWY_LEN = 7002;          // runway 18/36 is 7,002 x 150 ft
  var HALF = RWY_LEN / 2;
  var TAXI_Y = -484;           // Taxiway Bravo, the parallel taxiway west of the runway
  var ALPHA_Y = -750;          // Taxiway Alpha, west of Bravo, along the ramps
  var CHARLIE_Y = 354;         // Taxiway Charlie, east of the runway (south half)
  var CONNECTORS = [-3498, -3052, -1192, -54, 1102, 3038, 3508];   // Bravo 7 (south) ... Bravo 1 (north)
  var B3_X = CONNECTORS[4];    // Bravo 3 carries on west, past Alpha, to the north hangars
  var HANGAR_ROW_X = 487;      // the taxi lane between the first two T-hangar rows south of Bravo 3
  // A drainage dip across the way in, just after the turn off Alpha: it runs north-south at z = y,
  // from x0 to x1, half feet each side of its middle, depth feet deep. You cross it at an angle.
  var DIP = { y: -840, x0: 405, x1: 625, half: 9, depth: 0.6 };
  var HOLD_Y = -200;           // hold short lines on the connectors (125 ft from the runway edge)
  var CLIMB_PITCH = 8;          // degrees nose up in the climb (Vy attitude)
  var TPA = 1011;              // 1,600 ft MSL pattern altitude, field elevation 589 ft
  var EXTEND = 2500;           // extra downwind when following traffic
  // How fast the airplane moves between steps, in feet per second (sped up from the real thing).
  var MOVE_SPEED = { ground: 80, air: 325 };
  // Landmarks you use in the pattern (pointed out with a tag, like traffic; not in the questions):
  // the stone quarry, far to the north on the downwind line, to point the nose at for 359 on
  // runway 18's downwind; the Amazon warehouse northwest of the field, where you turn base on
  // a right-hand runway 18 pattern.
  var QUARRY = { x: 24000, z: 4000 }, QUARRY_FOG = 45000;
  var AMAZON = { x: 7000, z: -4300 };
  // Before flying to some points the camera first turns to look somewhere for a moment:
  // before taxiing onto the runway it looks down final, to check nobody is landing.
  var LOOK_BEFORE = { "on-runway": "final" };
  // Moves that go slower than the usual taxi speed (a share of it): across the dip.
  var SLOWER = { "north-hangars": 0.45 };
  var LOOK_MS = 2600;
  // Before turning onto these legs, if a landmark is right there (like the Amazon warehouse at
  // the base turn on runway 18 right traffic), the camera looks at it first.
  var GLANCE_AT = { "base": true };
  // Pilot's-eye views: once the airplane stops at one of these points, the camera moves into
  // the left seat and looks out toward the runway, to show the picture you fly the pattern by.
  // look = how far round from the nose (degrees, toward the runway), down = how far below level,
  // mark = what gets a tag, cue = the line shown on the view.
  var POV_AT = {
    "spacing": { look: 90, down: 4, mark: "runway", tag: "Runway",
      cue: "Right spacing: the runway sits this far below the wing" },
    "base-key": { look: 112, down: 6, mark: "touchdown", tag: "Touchdown point",
      cue: "Touchdown point about 45\u00b0 behind the wing: turn base" }
  };
  var PILOT_EYE = [0.9, 1.1, -0.85];      // your eyes in the left seat, about 6 in under the wing (nose +X, up +Y, right +Z)
  // Each is pointed out only in the one pattern it's used for: the quarry to point the nose at
  // (heading 359) on the runway 18 left downwind, the warehouse to turn base over on runway 18 right.
  var LANDMARKS = [{ name: "Quarry", x: QUARRY.x, y: 0, z: QUARRY.z, rwy: "18", dir: "left" },
                   { name: "Amazon warehouse", x: AMAZON.x, y: 0, z: AMAZON.z, rwy: "18", dir: "right" }];

  // Engine power for the spinning propeller (pwr on a point, kept until the next one says otherwise).
  var OFF = 0, WINDMILL = 0.12, IDLE = 0.2, TAXI = 0.3, APPROACH = 0.5, CRUISE = 0.75, FULL = 1;

  var ROUTES = {
    main: [
      { n: "hold-short", x: "hold", y: -235, alt: 0, cam: "g", pwr: IDLE, flaps: 1 },     // nose just behind the hold short line
      { n: "on-runway", x: "hold", y: -90, pwr: TAXI },
      { x: "hold", y: 0 },
      { n: "lined-up", u: 200, v: 0, pwr: IDLE },
      { n: "rolling", u: 700, v: 0, cam: "p", pwr: FULL },          // full throttle
      { n: "roll-gauges", u: 1100, v: 0 },
      { n: "roll-airspeed", u: 1500, v: 0 },
      { n: "liftoff", u: 2000, v: 0, alt: 15 },
      { n: "climb", u: 2900, v: 0, alt: 150 },
      { n: "flaps-up", u: 3800, v: 0, alt: 280, flaps: 0 },
      { n: "vy", u: 4900, v: 0, alt: 420 },
      { n: "climb-power", u: 6000, v: 0, alt: 570 },
      { n: "departure-end", u: 7300, v: 0, alt: 700 },
      { n: "crosswind-alt", u: 7900, v: 0, alt: 760 },
      { u: 8600, v: 0, alt: 810 },
      { n: "crosswind", u: 8600, v: 900, alt: 860 },
      { n: "crosswind-climb", u: 8600, v: 1900, alt: 950 },
      { n: "crosswind-level", u: 8600, v: 2900, alt: TPA, pwr: CRUISE },   // about 4800 RPM
      { n: "before-downwind", u: 8600, v: 3400 },
      { u: 8600, v: 4000 },
      { n: "downwind", u: 7300, v: 4000 },
      { n: "spacing", u: 6500, v: 4000 },
      { n: "downwind-speed", u: 5800, v: 4000 },
      { n: "midfield", u: 4000, v: 4000 },
      { n: "landing-call", u: 2700, v: 4000 },
      { n: "readback", u: 1600, v: 4000 },
      { n: "abeam", u: 600, v: 4000 },
      { n: "descending", u: -1100, v: 4000, alt: 900, pwr: APPROACH, ext: 0.5 },    // about 3500 RPM
      { n: "base-key", u: -3100, v: 4000, alt: 800, ext: 1 },
      { u: -3800, v: 4000, alt: 760, ext: 1 },
      { n: "base", u: -3800, v: 3000, alt: 690, ext: 1 },
      { n: "base-flaps", u: -3800, v: 2300, alt: 640, ext: 1, flaps: 1 },
      { n: "base-65", u: -3800, v: 1600, alt: 590, ext: 1 },
      { n: "turning-final", u: -3800, v: 700, alt: 530, ext: 1 },
      { u: -3800, v: 0, alt: 500, ext: 1 },
      { n: "final", u: -3000, v: 0, alt: 440, ext: 0.6 },
      { n: "final-flaps", u: -2400, v: 0, alt: 380, ext: 0.4, flaps: 2 },
      { n: "final-55", u: -1800, v: 0, alt: 310, ext: 0.25 },
      { n: "final-aim", u: -1200, v: 0, alt: 240, ext: 0.1 },
      { n: "short-final", u: -600, v: 0, alt: 170 },
      { n: "threshold", u: 0, v: 0, alt: 40, pwr: IDLE },
      { n: "roundout", u: 350, v: 0, alt: 12 },
      { n: "flare", u: 600, v: 0, alt: 5 },
      { n: "touchdown", u: 850, v: 0, alt: 0 },
      { n: "nose-down", u: 1250, v: 0 },
      { n: "rollout", u: 2500, v: 0, cam: "g" },          // slowed to taxi speed just past Bravo 3 (landing 18)
      { n: "exit-ahead", x: "exitAhead", y: 0 },        // still on the centerline, just before the turn onto Bravo 4
      { x: "exit", y: 0 },
      { n: "exit", x: "exit", y: -245, pwr: TAXI },     // off the runway and past the hold short line
      { n: "clear", x: "exit", y: -245, pwr: IDLE },    // full stop there
      { n: "cleaned-up", x: "exit", y: -245, flaps: 0 }, // After Landing checklist: flaps up
      { x: "exit", y: TAXI_Y, pwr: TAXI },              // onto Bravo
      { x: B3_X, y: TAXI_Y },                           // north on Bravo to Bravo 3
      { x: B3_X - 10, y: ALPHA_Y },                     // left (west) on Bravo 3 to Alpha
      { x: 585, y: ALPHA_Y },                           // left (south) on Alpha, then right toward the T-hangars...
      { n: "dip-ahead", x: 545, y: -788 },              // ...turning only part way: lined up about 30 deg to the dip
      { x: 485, y: -892 },                              // across the dip at an angle (one wheel at a time), slowly
      { n: "north-hangars", x: HANGAR_ROW_X, y: -1110 } // straighten out, west into the hangar row
    ],
    // Engine failure on climbout: glide straight ahead to a field.
    engineFailure: [
      { n: "ef-start", u: 6000, v: 0, alt: 300, cam: "f", pwr: WINDMILL, flaps: 0 },   // engine quit
      { n: "ef-glide", u: 6600, v: 0, alt: 255 },
      { n: "ef-spot", u: 7300, v: 60, alt: 210 },
      { n: "ef-mayday", u: 8000, v: 150, alt: 160 },
      { n: "ef-secure", u: 8600, v: 220, alt: 115, pwr: OFF },   // fuel and ignition off
      { n: "ef-flaps", u: 9200, v: 260, alt: 65, flaps: 2 },
      { n: "ef-master", u: 9700, v: 280, alt: 20 },
      { n: "ef-down", u: 10250, v: 290, alt: 0 }
    ],
    // Go-around from final, back up over the runway.
    goAround: [
      { n: "ga-start", u: -2400, v: 0, alt: 380, cam: "p", pwr: APPROACH, flaps: 2 },
      { n: "ga-power", u: -1800, v: 0, alt: 330, pwr: FULL },
      { n: "ga-climb", u: -800, v: 0, alt: 350 },
      { n: "ga-flaps1", u: 400, v: 0, alt: 410, flaps: 1 },
      { n: "ga-vy", u: 2300, v: 0, alt: 520, flaps: 0 },
      { n: "ga-radio", u: 4700, v: 0, alt: 620 }
    ]
  };

  /* ---------------- helpers ---------------- */

  function dist(a, b) { var dx = b.x - a.x, dy = b.y - a.y; return Math.sqrt(dx * dx + dy * dy); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function ease(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  // How far below the ramp the ground is at x, z (feet; 0 away from the dip).
  function dipDepth(x, z) {
    var d = Math.abs(z - DIP.y);
    if (x < DIP.x0 || x > DIP.x1 || d >= DIP.half) return 0;
    return -DIP.depth * 0.5 * (1 + Math.cos(Math.PI * d / DIP.half));
  }
  // The airplane in the dip: its wheels (nose wheel 4 ft ahead, mains 1.5 ft behind and 3.1 ft
  // each side) each sit on the ground, which sets its height, pitch and bank. near = close to it.
  function dipPose(x, z, hdg) {
    if (x < DIP.x0 - 40 || x > DIP.x1 + 40 || Math.abs(z - DIP.y) > 45) return null;
    var h = hdg * Math.PI / 180, fx = Math.cos(h), fz = Math.sin(h), rx = -Math.sin(h), rz = Math.cos(h);
    var nose = dipDepth(x + fx * 4, z + fz * 4),
      left = dipDepth(x - fx * 1.5 - rx * 3.1, z - fz * 1.5 - rz * 3.1),
      right = dipDepth(x - fx * 1.5 + rx * 3.1, z - fz * 1.5 + rz * 3.1), mains = (left + right) / 2;
    return { alt: mains * 0.75 + nose * 0.25,
             pitch: Math.atan2(nose - mains, 5.5) * 180 / Math.PI,
             bank: Math.atan2(left - right, 6.2) * 180 / Math.PI };
  }
  // Near enough the dip to creep across it (DIP_SLOW times slower than the rest of the move)?
  var DIP_SLOW = 10;
  function inDipZone(x, z) { return x > DIP.x0 - 20 && x < DIP.x1 + 20 && Math.abs(z - DIP.y) < 20; }
  // Cut a path into short steps where it crosses the dip, so the slow part starts and ends at the dip.
  function dipSteps(path) {
    var out = [path[0]];
    for (var i = 1; i < path.length; i++) {
      var a = path[i - 1], b = path[i], len = dist(a, b);
      var near = Math.min(Math.abs(a.y - DIP.y), Math.abs(b.y - DIP.y)) < 120 || (a.y - DIP.y) * (b.y - DIP.y) < 0;
      var n = near && a.x > DIP.x0 - 150 && a.x < DIP.x1 + 150 ? Math.ceil(len / 3) : 1;
      for (var k = 1; k <= n; k++) {
        var f = k / n;
        out.push({ x: lerp(a.x, b.x, f), y: lerp(a.y, b.y, f), alt: lerp(a.alt, b.alt, f),
                   s: a.s !== null && b.s !== null ? lerp(a.s, b.s, f) : null });
      }
    }
    return out;
  }
  function angDiff(a, b) { var d = (b - a) % 360; if (d > 180) d -= 360; if (d < -180) d += 360; return d; }
  function hex(h) { return [parseInt(h.substr(1, 2), 16) / 255, parseInt(h.substr(3, 2), 16) / 255, parseInt(h.substr(5, 2), 16) / 255]; }
  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Turn a route into a smooth line of points (corners rounded off).
  function buildRoute(specs, rw) {
    var pts = [], alt = 0, cam = "g", pwr = IDLE, flaps = 0;
    specs.forEach(function (p) {
      if (p.alt !== undefined) alt = p.alt;
      if (p.cam) cam = p.cam;
      if (p.pwr !== undefined) pwr = p.pwr;
      if (p.flaps !== undefined) flaps = p.flaps;
      var q = {
        x: typeof p.x === "string" ? rw[p.x] : p.x !== undefined ? p.x : rw.start + rw.hs * (p.u - (p.ext || 0) * (rw.extend || 0)),
        y: p.y !== undefined ? p.y : rw.side * (p.v || 0),
        alt: alt, cam: cam, pwr: pwr, fl: flaps, n: p.n
      }, last = pts[pts.length - 1];
      if (last && !p.n && dist(last, q) < 1 && last.alt === q.alt) return;   // same spot as the one before
      pts.push(q);
    });

    var out = [], named = {};
    function add(x, y, a, c, w, f) { out.push({ x: x, y: y, alt: a, cam: c, pwr: w, fl: f }); }
    pts.forEach(function (b, i) {
      var a = pts[i - 1], c = pts[i + 1];
      var d1 = a ? dist(a, b) : 0, d2 = c ? dist(b, c) : 0;
      var t1x, t1y, t2x, t2y;
      if (d1 > 1 && d2 > 1) {
        t1x = (b.x - a.x) / d1; t1y = (b.y - a.y) / d1;
        t2x = (c.x - b.x) / d2; t2y = (c.y - b.y) / d2;
      }
      if (t1x === undefined || t1x * t2x + t1y * t2y > 0.996) {
        add(b.x, b.y, b.alt, b.cam, b.pwr, b.fl);
        if (b.n) named[b.n] = out.length - 1;
        return;
      }
      var r = Math.min(b.alt > 0 ? 900 : 90, d1 * 0.45, d2 * 0.45);
      var p1 = { x: b.x - t1x * r, y: b.y - t1y * r, alt: lerp(a.alt, b.alt, 1 - r / d1) };
      var p2 = { x: b.x + t2x * r, y: b.y + t2y * r, alt: lerp(b.alt, c.alt, r / d2) };
      for (var k = 0; k <= 12; k++) {
        var t = k / 12, m = 1 - t;
        add(m * m * p1.x + 2 * m * t * b.x + t * t * p2.x,
            m * m * p1.y + 2 * m * t * b.y + t * t * p2.y,
            lerp(p1.alt, p2.alt, t), b.cam, b.pwr, b.fl);
        if (k === 6 && b.n) named[b.n] = out.length - 1;
      }
    });
    out[0].s = 0;
    for (var i = 1; i < out.length; i++) out[i].s = out[i - 1].s + dist(out[i - 1], out[i]);
    return { samples: out, named: named };
  }

  // Where along the main route is distance s? (for traffic ahead of you)
  function atS(samples, s) {
    var lo = 0, hi = samples.length - 1;
    if (s <= 0 || s >= samples[hi].s) return null;
    while (hi - lo > 1) { var mid = (lo + hi) >> 1; if (samples[mid].s <= s) lo = mid; else hi = mid; }
    var a = samples[lo], b = samples[hi], f = (s - a.s) / ((b.s - a.s) || 1), seg = (b.s - a.s) || 1;
    return { x: lerp(a.x, b.x, f), y: lerp(a.y, b.y, f), alt: lerp(a.alt, b.alt, f),
             hdg: Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI,
             pitch: clamp(Math.atan2(b.alt - a.alt, seg) * 180 / Math.PI * 0.6, -6, 10) };
  }

  /* ================= 3D =================
     World: X = north, Y = up, Z = east (feet). Same x/y as the routes:
     world X = route x, world Z = route y, world Y = height.
  */
  var GEAR = 3.75;             // height of the airplane's middle above its wheels
  var CAM_UP = 15;             // camera: this far above the airplane...
  var CAM_BACK = 36;           // ...and this far behind it
  var CAM_TILT = Math.atan2(-21, CAM_BACK + 80) * 180 / Math.PI;   // aimed a little down (degrees), so the airplane sits in view
  var FOG = hex("#cfdde8");
  var FOG_DIST = 15000;        // the haze: things this far away are mostly hidden

  var COL = {
    grass: "#7fa45c", field1: "#9fb468", field2: "#c4b886", field3: "#6c9550", hedge: "#55743f",
    rwy: "#9da2a6", taxi: "#878c91", apron: "#acb0b3", mark: "#f4f4f2", yellow: "#f0bf2a"
  };

  /* ----- tiny matrix helpers (column-major 4x4) ----- */
  function mul(a, b) {
    var o = new Float32Array(16);
    for (var c = 0; c < 4; c++) for (var r = 0; r < 4; r++) {
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
    return o;
  }
  function perspective(fovy, aspect, near, far) {
    var f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
    return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0]);
  }
  function lookAt(e, t, u) {
    var zx = e[0] - t[0], zy = e[1] - t[1], zz = e[2] - t[2], l = Math.sqrt(zx * zx + zy * zy + zz * zz);
    zx /= l; zy /= l; zz /= l;
    var xx = u[1] * zz - u[2] * zy, xy = u[2] * zx - u[0] * zz, xz = u[0] * zy - u[1] * zx;
    l = Math.sqrt(xx * xx + xy * xy + xz * xz); xx /= l; xy /= l; xz /= l;
    var yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    return new Float32Array([xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0,
      -(xx * e[0] + xy * e[1] + xz * e[2]), -(yx * e[0] + yy * e[1] + yz * e[2]), -(zx * e[0] + zy * e[1] + zz * e[2]), 1]);
  }
  // Airplane placement: position, heading (deg, 0 = north, 90 = east), pitch (nose up +), bank (right wing down +).
  function placeMatrix(x, y, z, hdg, pitch, bank) {
    var h = hdg * Math.PI / 180, p = pitch * Math.PI / 180, r = bank * Math.PI / 180;
    var ch = Math.cos(h), sh = Math.sin(h), cp = Math.cos(p), sp = Math.sin(p), cr = Math.cos(r), sr = Math.sin(r);
    var Ry = new Float32Array([ch, 0, sh, 0, 0, 1, 0, 0, -sh, 0, ch, 0, x, y, z, 1]);
    var Rz = new Float32Array([cp, sp, 0, 0, -sp, cp, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
    var Rx = new Float32Array([1, 0, 0, 0, 0, cr, sr, 0, 0, -sr, cr, 0, 0, 0, 0, 1]);
    return mul(mul(Ry, Rz), Rx);
  }
  var IDENT = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  var FLATTEN = new Float32Array([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0.4, 0, 1]);   // squash onto the ground

  /* ----- building meshes ----- */
  function Builder() { this.d = []; }
  Builder.prototype.v = function (p, n, c, uv) {
    this.d.push(p[0], p[1], p[2], n[0], n[1], n[2], c[0], c[1], c[2], uv ? uv[0] : 0, uv ? uv[1] : 0);
  };
  // Four corners in order around the edge.
  Builder.prototype.quad = function (a, b, c, d, n, col, uvs) {
    uvs = uvs || [];
    this.v(a, n, col, uvs[0]); this.v(b, n, col, uvs[1]); this.v(c, n, col, uvs[2]);
    this.v(a, n, col, uvs[0]); this.v(c, n, col, uvs[2]); this.v(d, n, col, uvs[3]);
  };
  Builder.prototype.box = function (cx, cy, cz, sx, sy, sz, col) {
    var x0 = cx - sx / 2, x1 = cx + sx / 2, y0 = cy - sy / 2, y1 = cy + sy / 2, z0 = cz - sz / 2, z1 = cz + sz / 2;
    this.quad([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], [0, 1, 0], col);
    this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], col);
    this.quad([x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], [1, 0, 0], col);
    this.quad([x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1], [-1, 0, 0], col);
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], col);
    this.quad([x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [0, 0, -1], col);
  };
  // A smooth curved surface. fn(u, v) gives a point for u (0 to 1, along the part) and
  // v (0 to 1, round its outside, closing back on itself). The normals are worked out from
  // the shape, so the light shades it smoothly. col is a color, or fn(point, u, v) giving one.
  function vsub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function vlen(a) { return Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]); }
  Builder.prototype.surf = function (nu, nv, fn, col) {
    var P = [], C = [], i, j;
    for (i = 0; i <= nu; i++) {
      var row = [];
      for (j = 0; j < nv; j++) row.push(fn(i / nu, j / nv));
      P.push(row);
    }
    // Normals from the neighbouring points: across (u) and round (v).
    var N = [];
    for (i = 0; i <= nu; i++) {
      var nr = [], cols = [], ctr = [0, 0, 0], ia = Math.max(0, i - 1), ib = Math.min(nu, i + 1);
      for (j = 0; j < nv; j++) { ctr[0] += P[i][j][0] / nv; ctr[1] += P[i][j][1] / nv; ctr[2] += P[i][j][2] / nv; }
      for (j = 0; j < nv; j++) {
        var p = P[i][j], du = vsub(P[ib][j], P[ia][j]), dv = vsub(P[i][(j + 1) % nv], P[i][(j + nv - 1) % nv]),
          n = [du[1] * dv[2] - du[2] * dv[1], du[2] * dv[0] - du[0] * dv[2], du[0] * dv[1] - du[1] * dv[0]],
          out = vsub(p, ctr), L = vlen(n);
        if (L < 1e-12 * (1 + vlen(du))) { n = i < nu / 2 ? [-du[0], -du[1], -du[2]] : du; L = vlen(n) || 1; }   // a closed, pointed end
        n = [n[0] / L, n[1] / L, n[2] / L];
        if (vlen(out) > 1e-6 && n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0) n = [-n[0], -n[1], -n[2]];
        nr.push(n);
        cols.push(typeof col === "function" ? col(p, i / nu, j / nv) : col);
      }
      N.push(nr); C.push(cols);
    }
    for (i = 0; i < nu; i++) for (j = 0; j < nv; j++) {
      var k = (j + 1) % nv;
      this.v(P[i][j], N[i][j], C[i][j]); this.v(P[i + 1][j], N[i + 1][j], C[i + 1][j]); this.v(P[i + 1][k], N[i + 1][k], C[i + 1][k]);
      this.v(P[i][j], N[i][j], C[i][j]); this.v(P[i + 1][k], N[i + 1][k], C[i + 1][k]); this.v(P[i][k], N[i][k], C[i][k]);
    }
  };
  // A rounded rod from p0 to p1 (gear legs, struts).
  Builder.prototype.rod = function (p0, p1, r, col) {
    var d = vsub(p1, p0), L = vlen(d); d = [d[0] / L, d[1] / L, d[2] / L];
    var t = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0],
      e1 = [d[1] * t[2] - d[2] * t[1], d[2] * t[0] - d[0] * t[2], d[0] * t[1] - d[1] * t[0]], l1 = vlen(e1);
    e1 = [e1[0] / l1, e1[1] / l1, e1[2] / l1];
    var e2 = [d[1] * e1[2] - d[2] * e1[1], d[2] * e1[0] - d[0] * e1[2], d[0] * e1[1] - d[1] * e1[0]];
    this.surf(12, 10, function (u, v) {
      var a = v * Math.PI * 2, s = 2 * u - 1, rr = r * Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(s), 8))),
        x = -r + u * (L + 2 * r);
      return [p0[0] + d[0] * x + (e1[0] * Math.cos(a) + e2[0] * Math.sin(a)) * rr,
              p0[1] + d[1] * x + (e1[1] * Math.cos(a) + e2[1] * Math.sin(a)) * rr,
              p0[2] + d[2] * x + (e1[2] * Math.cos(a) + e2[2] * Math.sin(a)) * rr];
    }, col);
  };
  // A wheel: a round tire with a hub, turning on an axle along Z.
  Builder.prototype.wheel = function (c, R, r, tire, hub) {
    this.surf(28, 12, function (u, v) {
      var a = u * Math.PI * 2, b = v * Math.PI * 2, m = R + r * Math.cos(b);
      return [c[0] + m * Math.cos(a), c[1] + m * Math.sin(a), c[2] + r * 1.1 * Math.sin(b)];
    }, tire);
    this.surf(10, 14, function (u, v) {
      var a = v * Math.PI * 2, s = 2 * u - 1, rr = (R + r * 0.2) * Math.sqrt(Math.max(0, 1 - s * s * s * s));
      return [c[0] + rr * Math.cos(a), c[1] + rr * Math.sin(a), c[2] + s * r * 0.8];
    }, hub);
  };
  // A smooth curve through points (xs going up), without bulging past them.
  function smoothCurve(xs, ys) {
    var n = xs.length, d = [], m = [], i;
    for (i = 0; i < n - 1; i++) d[i] = (ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]);
    m[0] = d[0]; m[n - 1] = d[n - 2];
    for (i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
    for (i = 0; i < n - 1; i++) {
      if (d[i] === 0) { m[i] = m[i + 1] = 0; continue; }
      var a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
      if (s > 9) { var t = 3 / Math.sqrt(s); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
    }
    return function (x) {
      var k = 0;
      while (k < n - 2 && x > xs[k + 1]) k++;
      var h = xs[k + 1] - xs[k], t = clamp((x - xs[k]) / h, 0, 1), t2 = t * t, t3 = t2 * t;
      return (2 * t3 - 3 * t2 + 1) * ys[k] + (t3 - 2 * t2 + t) * h * m[k] +
        (-2 * t3 + 3 * t2) * ys[k + 1] + (t3 - t2) * h * m[k + 1];
    };
  }
  // Wing-shaped cross-section (NACA style), xa = 0 at the front edge to 1 at the back edge.
  function foilThick(xa) {
    return 5 * (0.2969 * Math.sqrt(xa) - 0.126 * xa - 0.3516 * xa * xa + 0.2843 * xa * xa * xa - 0.1036 * xa * xa * xa * xa);
  }
  // A rounded tip: 1 along most of the span, curving to 0 over the last `len` feet.
  function tipRound(s, half, len) {
    var o = Math.abs(s) - (half - len);
    return o <= 0 ? 1 : Math.sqrt(Math.max(0, 1 - (o / len) * (o / len)));
  }

  // A flat textured grid on the ground (many small squares so the haze looks right).
  Builder.prototype.grid = function (x0, x1, z0, z1, nx, nz, y) {
    var w = [1, 1, 1], up = [0, 1, 0];
    for (var i = 0; i < nx; i++) for (var j = 0; j < nz; j++) {
      var u0 = i / nx, u1 = (i + 1) / nx, v0 = j / nz, v1 = (j + 1) / nz;
      var X0 = lerp(x0, x1, u0), X1 = lerp(x0, x1, u1), Z0 = lerp(z0, z1, v0), Z1 = lerp(z0, z1, v1);
      this.quad([X0, y, Z0], [X1, y, Z0], [X1, y, Z1], [X0, y, Z1], up, w, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
    }
  };

  // A wing or tail surface, for Builder.surf: u across the span (more points near the tips),
  // v round its cross-section. chord(as) and lead(as) give the chord and the front edge at
  // distance `as` from the middle; y0 is its height, rise the dihedral, tt the thickness,
  // tip how long the rounded tip is, camber 1 for a curved wing and 0 for a flat tail.
  function foil(span, chord, lead, y0, rise, tt, tip, camber) {
    return function (u, v) {
      var s = span * Math.sin(Math.PI * (u - 0.5)), as = Math.abs(s), k = tipRound(s, span, tip),
        c0 = chord(as), c = c0 * k, a = v * Math.PI * 2, xa = 0.5 * (1 + Math.cos(a)),
        le = lead(as) - c0 * 0.3 * (1 - k),
        y = y0 + rise * as + (Math.sin(a) >= 0 ? 1 : -1) * foilThick(xa) * tt * c + 0.03 * c * 4 * xa * (1 - xa) * camber;
      return [le - xa * c, y, s];
    };
  }
  // Color for a wing or tail: the back part (flaps, ailerons, elevator) a shade darker.
  function surfaceColor(lead, chord, span, hinge, main, moving) {
    return function (p) {
      var as = Math.abs(p[2]), xa = (lead(as) - p[0]) / chord(as);
      return xa > hinge && as < span - 0.6 ? moving : main;
    };
  }
  // A fin, for Builder.surf: u from y0 (inside the body) up to y1, v round its cross-section.
  // roundTop rounds the top off (leave it 0 when a T-tail sits on top).
  function finSurf(y0, y1, chord0, chord1, lead0, lead1, tt, roundTop) {
    return function (u, v) {
      var y = lerp(y0, y1, u), k = roundTop ? tipRound(y - y0, y1 - y0, roundTop) : 1,
        c0 = lerp(chord0, chord1, u), c = c0 * k, le = lerp(lead0, lead1, u) - c0 * 0.4 * (1 - k),
        a = v * Math.PI * 2, xa = 0.5 * (1 + Math.cos(a));
      return [le - xa * c, y, (Math.sin(a) >= 0 ? 1 : -1) * foilThick(xa) * tt * c];
    };
  }
  // A body made of rounded cross-sections, for Builder.surf. keys: x (tail to nose) and, at each,
  // the height of the middle, half the width, how far up and down it reaches, and how square it is.
  function bodySurf(keys) {
    var X = keys.x, cyF = smoothCurve(X, keys.cy), wF = smoothCurve(X, keys.w), upF = smoothCurve(X, keys.up),
      dnF = smoothCurve(X, keys.dn), sqF = smoothCurve(X, keys.sq);
    function pw(c, e) { return (c < 0 ? -1 : 1) * Math.pow(Math.abs(c), e); }
    return function (u, v) {
      var x = lerp(X[0], X[X.length - 1], 0.5 - 0.5 * Math.cos(Math.PI * u)),
        a = v * Math.PI * 2, e = 2 / sqF(x), s = Math.sin(a);
      return [x, cyF(x) + pw(s, e) * Math.max(0, s > 0 ? upF(x) : dnF(x)), pw(Math.cos(a), e) * Math.max(0, wF(x))];
    };
  }
  // A pointed spinner from x0 forward, radius r, centered at height y.
  function spinnerSurf(x0, len, r, y) {
    return function (u, v) {
      var a = v * Math.PI * 2, rr = r * Math.pow(Math.max(0, 1 - Math.pow(u, 1.8)), 0.6);
      return [x0 + u * len, y + rr * Math.sin(a), rr * Math.cos(a)];
    };
  }

  // The Pipistrel Alpha Trainer, built from smooth curved shapes: white with a blue stripe,
  // a rounded cabin with big tinted windows, a high wing with no struts, a thin tail boom,
  // a T-tail (the elevator sits on top of the fin) and a blue spinner. About 21 ft long, 34 ft span.
  // Nose along +X, up +Y, right wing +Z.
  function alphaModel() {
    var b = new Builder(), W = hex("#f4f6f8"), W2 = hex("#dde2e7"), D = hex("#3a3f45"), G = hex("#24323f"),
      K = hex("#1a1a1a"), BL = hex("#1f5fae"), GS = hex("#6f8aa3");

    // Body: rounded cross-sections from the tail to the nose
    b.surf(96, 40, bodySurf({
      x:  [-11.85, -11.75, -11.2, -9.2, -6.6, -4.2, -2.4, -0.9, 0.4, 1.8, 3.2, 4.3, 5.4, 6.35, 6.75],
      cy: [0.88, 0.88, 0.86, 0.8, 0.7, 0.55, 0.35, 0.05, -0.15, -0.22, -0.3, -0.45, -0.62, -0.75, -0.8],
      w:  [0, 0.08, 0.2, 0.3, 0.4, 0.6, 1.0, 1.45, 1.66, 1.74, 1.7, 1.55, 1.32, 1.05, 0.52],
      up: [0, 0.1, 0.22, 0.32, 0.42, 0.66, 1.1, 1.55, 1.85, 1.92, 1.85, 1.45, 1.2, 0.95, 0.52],
      dn: [0, 0.08, 0.18, 0.27, 0.34, 0.52, 0.95, 1.4, 1.7, 1.78, 1.7, 1.5, 1.3, 1.0, 0.52],
      sq: [2, 2, 2, 2, 2, 2.1, 2.3, 2.5, 2.6, 2.7, 2.6, 2.5, 2.4, 2.2, 2]
    }), function (p, u, v) {
      var x = p[0], s = Math.sin(v * Math.PI * 2);
      // Blue stripe: low on the cabin sides, rising up the middle of the boom
      var t = clamp((x + 4) / 4, 0, 1), mid = lerp(0.0, -0.45, t), half = lerp(0.24, 0.12, t);
      if (x > -9 && x < 6.0 && Math.abs(s - mid) < half) return BL;
      // Windows: the windshield and the big side windows
      var lim = -0.05 + Math.max(0, x - 3.4) * 0.6 + Math.max(0, -0.3 - x) * 1.5;
      // (the glass is darker low down and picks up the sky higher up)
      if (x > -0.8 && x < 4.3 && s > lim) return mix3(G, GS, clamp((p[1] + 0.1) / 1.9, 0, 1));
      return W;
    });
    // Spinner (the propeller is drawn separately so it can spin)
    b.surf(14, 20, spinnerSurf(6.7, 0.9, 0.56, -0.8), BL);

    // Wing on top of the cabin: tapered, with rounded tips and a little dihedral. The flaps are
    // separate pieces (movingSurface) so they can move; here the wing has a gap where they sit.
    fixedSurface(b, AW, 36, 12, W);

    // Fin: leaning back, with a blue band near the top. It goes up from inside the boom to the stabilizer.
    b.surf(24, 28, finSurf(0.6, 4.2, 2.6, 2.0, -8.35, -10.15, 0.12, 0),
      function (p) { return p[1] > 3.15 && p[1] < 3.6 ? BL : W; });

    // T-tail: the horizontal stabilizer on top of the fin (the elevator moves, see movingSurface)
    fixedSurface(b, AT, 28, 8, W);

    // Landing gear: spring legs out from the belly, round tires with gray hubs, nose wheel
    [1, -1].forEach(function (sd) {
      b.rod([0.6, -1.8, sd * 1.0], [0.6, -3.15, sd * 2.75], 0.12, D);
      b.wheel([0.6, -3.15, sd * 3.0], 0.4, 0.2, K, D);
    });
    b.rod([5.0, -1.7, 0], [5.3, -3.2, 0.25], 0.1, D);
    b.rod([5.0, -1.7, 0], [5.3, -3.2, -0.25], 0.1, D);
    b.wheel([5.3, -3.2, 0], 0.38, 0.17, K, D);

    // Navigation lights: red on the left wingtip, green on the right, white at the tail
    [[-1, hex("#e0262b")], [1, hex("#25b34a")]].forEach(function (L) {
      var s = 16.85, c = AW.c(s) * tipRound(s, AW.span, AW.tip), le = AW.le(s) - AW.c(s) * 0.3 * (1 - tipRound(s, AW.span, AW.tip));
      ellipsoid(b, [le - 0.35 * c, AW.y0 + AW.rise * s + 0.02, L[0] * 16.95], 0.28, 0.09, 0.14, L[1]);
    });
    ellipsoid(b, [-12.38, 4.2, 0], 0.1, 0.08, 0.08, hex("#f4f4f0"));
    // The roof window: a dark tinted panel in the top of the wing, over the cabin
    function wingTop(x, s) {                    // height of the wing's top surface at x, s feet out
      var as = Math.abs(s), c = AW.c(as), xa = clamp((AW.le(as) - x) / c, 0, 1);
      return AW.y0 + AW.rise * as + foilThick(xa) * AW.tt * c + 0.03 * c * 4 * xa * (1 - xa) * AW.camber;
    }
    var RX0 = 0.5, RX1 = 2.5, RZ = 1.25, NXr = 12, NZr = 10, glass = hex("#1c2630");
    for (var ri = 0; ri < NXr; ri++) for (var rj = 0; rj < NZr; rj++) {
      var xa0 = lerp(RX0, RX1, ri / NXr), xa1 = lerp(RX0, RX1, (ri + 1) / NXr),
        za0 = lerp(-RZ, RZ, rj / NZr), za1 = lerp(-RZ, RZ, (rj + 1) / NZr),
        mx = ((xa0 + xa1) / 2 - (RX0 + RX1) / 2) / ((RX1 - RX0) / 2), mz = ((za0 + za1) / 2) / RZ;
      if (Math.pow(Math.abs(mx), 4) + Math.pow(Math.abs(mz), 4) > 1) continue;      // rounded corners
      b.quad([xa0, wingTop(xa0, za0) + 0.012, za0], [xa1, wingTop(xa1, za0) + 0.012, za0],
             [xa1, wingTop(xa1, za1) + 0.012, za1], [xa0, wingTop(xa0, za1) + 0.012, za1], [0, 1, 0], glass);
    }
    // Two thin whip antennas side by side behind the roof window, nearly upright and raked
    // slightly back, thicker at the base
    [-0.75, 0.75].forEach(function (z) {
      var x = 0.1, y = wingTop(x, z), mid = [x - 0.22, y + 0.95, z], top = [x - 0.5, y + 2.3, z];
      ellipsoid(b, [x, y, z], 0.14, 0.05, 0.07, D);
      b.rod([x, y - 0.03, z], mid, 0.03, K);
      b.rod(mid, top, 0.017, K);
    });
    // Pitot tubes under both wings
    var px = AW.le(10) - 0.6, py = AW.y0 + AW.rise * 10 - 0.12;
    [-1, 1].forEach(function (sd) {
      b.rod([px, py, sd * 10], [px, py - 0.35, sd * 10], 0.03, D);
      b.rod([px, py - 0.35, sd * 10], [px + 0.9, py - 0.35, sd * 10], 0.035, hex("#c8ccd0"));
    });
    // Exhaust pipe under the cowling
    b.rod([5.1, -1.75, 0.35], [4.1, -2.05, 0.35], 0.07, hex("#6a5f55"));
    return b;
  }
  function mix3(a, c, t) { return [lerp(a[0], c[0], t), lerp(a[1], c[1], t), lerp(a[2], c[2], t)]; }
  // A small rounded blob (lights) centred at c, half-sizes rx, ry, rz.
  function ellipsoid(b, c, rx, ry, rz, col) {
    b.surf(8, 12, function (u, v) {
      var t = Math.PI * u, a = v * Math.PI * 2;
      return [c[0] + rx * Math.cos(t), c[1] + ry * Math.sin(t) * Math.sin(a), c[2] + rz * Math.sin(t) * Math.cos(a)];
    }, col);
  }

  // The registration (tail number) painted on both sides of the fin: a see-through picture laid
  // just over the fin's curved sides, below the blue band.
  function regDecalModel() {
    var b = new Builder(), X0 = -11.15, X1 = -9.4, Y0 = 1.45, Y1 = 2.45, NX = 14, NY = 4, w = [1, 1, 1];
    function finZ(x, y) {               // the fin's half thickness there (see finSurf in alphaModel)
      var u = (y - 0.6) / 3.6, c = lerp(2.6, 2.0, u), le = lerp(-8.35, -10.15, u), xa = clamp((le - x) / c, 0, 1);
      return foilThick(xa) * 0.12 * c + 0.012;
    }
    [-1, 1].forEach(function (sd) {
      function P(i, j) {
        var x = lerp(X0, X1, i / NX), y = lerp(Y0, Y1, j / NY);
        return { p: [x, y, sd * finZ(x, y)], uv: [sd > 0 ? i / NX : 1 - i / NX, 1 - j / NY] };
      }
      for (var i = 0; i < NX; i++) for (var j = 0; j < NY; j++) {
        var a = P(i, j), c = P(i + 1, j), d = P(i + 1, j + 1), e = P(i, j + 1);
        b.quad(a.p, c.p, d.p, e.p, [0, 0, sd], w, [a.uv, c.uv, d.uv, e.uv]);
      }
    });
    return b;
  }
  function regCanvas(tail) {
    var c = document.createElement("canvas"), g;
    c.width = 512; c.height = 256; g = c.getContext("2d");
    g.fillStyle = "#1b2a4a"; g.textAlign = "center"; g.textBaseline = "middle";
    g.font = "bold 200px Arial, Helvetica, sans-serif";
    var tw = g.measureText(tail || "").width || 1, sx = Math.min(1, 480 / tw);
    g.setTransform(sx, 0, 0, 1, 256, 136);
    g.fillText(tail || "", 0, 0);
    return c;
  }

  // From the pilot's seat: the window frames round you and the glareshield in front (the body
  // itself isn't drawn then, you're inside it).
  function cabinModel() {
    var b = new Builder(), F = hex("#2b3036"), P = hex("#e6e9ec");
    [-1, 1].forEach(function (sd) {
      var z = sd * 1.72;
      b.box(1.6, -0.3, z, 5.0, 0.12, 0.1, F);                          // window sill
      b.box(1.6, -1.0, z, 5.0, 1.3, 0.06, P);                          // the door below it
      b.box(-0.8, 0.7, z * 0.97, 0.14, 2.0, 0.1, F);                   // back of the window
      b.rod([3.9, -0.3, z * 0.95], [2.7, 1.75, z * 0.75], 0.07, F);    // windshield post
      b.box(1.0, 1.72, z * 0.93, 3.8, 0.1, 0.12, F);                   // top of the window, under the wing
    });
    b.box(3.5, -0.1, 0, 0.9, 0.5, 3.0, hex("#23272c"));                // glareshield
    return b;
  }
  function wingOnlyModel() {
    var b = new Builder();
    fixedSurface(b, AW, 36, 12, hex("#f4f6f8"));
    return b;
  }

  // The Alpha's wing and tailplane are built in pieces so the moving parts can move: the
  // flaperons (flaps and ailerons in one) on the wing, and the elevator on the tailplane.
  // Each is described by: span = half the span; le(as), c(as) = leading edge and chord at `as`
  // feet out from the middle; height y0 + rise * as; tt = thickness; tip = rounding at the end;
  // camber; hinge = where the moving part starts (0 to 1 of the chord); inner..outer = where it
  // reaches along the span.
  var AW = { span: 17.1, le: function (as) { return 3.0 - 0.15 * as / 17.1; }, c: function (as) { return lerp(4.3, 2.9, as / 17.1); },
             y0: 1.8, rise: 0.035, tt: 0.15, tip: 0.7, camber: 1, hinge: 0.74, inner: 0.9, outer: 16.3 };
  var AT = { span: 4.2, le: function (as) { return -9.85 - 0.25 * as / 4.2; }, c: function (as) { return lerp(2.5, 1.8, as / 4.2); },
             y0: 4.2, rise: 0, tt: 0.11, tip: 0.4, camber: 0, hinge: 0.62, inner: 0.15, outer: 3.6 };
  // The cross-section at s (feet from the middle, minus = left), v round it (0 to 1), from the
  // leading edge back to `to` of the chord (1 = all of it, F.hinge = up to the moving part).
  function section(F, s, v, to) {
    var as = Math.abs(s), k = tipRound(s, F.span, F.tip), c0 = F.c(as), c = c0 * k,
      le = F.le(as) - c0 * 0.3 * (1 - k), a = v * Math.PI * 2, xa = to * 0.5 * (1 + Math.cos(a)),
      th = foilThick(xa) * F.tt * c * (to < 1 ? clamp((to - xa) / 0.06, 0, 1) : 1),   // closed off at the hinge
      y = F.y0 + F.rise * as + (Math.sin(a) >= 0 ? 1 : -1) * th + 0.03 * c * 4 * xa * (1 - xa) * F.camber;
    return [le - xa * c, y, s];
  }
  // A flat end on a piece (beside a moving part), so you can't see inside it.
  function capEnd(b, ring, col, side) {
    var ctr = [0, 0, 0];
    ring.forEach(function (p) { ctr[0] += p[0] / ring.length; ctr[1] += p[1] / ring.length; ctr[2] += p[2] / ring.length; });
    for (var i = 0; i < ring.length; i++) b.tri(ctr, ring[i], ring[(i + 1) % ring.length], col, [0, 0, side]);
  }
  function ringAt(nv, fn) { var r = []; for (var j = 0; j < nv; j++) r.push(fn(j / nv)); return r; }
  // The parts that don't move: the middle, the part in front of each moving surface, and the tips.
  function fixedSurface(b, F, NV, nTip, col) {
    var fi = F.inner, fo = F.outer;
    b.surf(4, NV, function (u, v) { return section(F, lerp(-fi, fi, u), v, 1); }, col);
    [-1, 1].forEach(function (sd) {
      b.surf(24, NV, function (u, v) { return section(F, sd * lerp(fi, fo, u), v, F.hinge); }, col);
      b.surf(nTip, NV, function (u, v) { return section(F, sd * lerp(fo, F.span, Math.sin(u * Math.PI / 2)), v, 1); }, col);
      capEnd(b, ringAt(NV, function (v) { return section(F, sd * fi, v, 1); }), col, sd);
      capEnd(b, ringAt(NV, function (v) { return section(F, sd * fo, v, 1); }), col, -sd);
    });
  }
  // One moving part (sd = -1 left, 1 right), built straight, and its hinge line: a point on it
  // and its direction (pointing right), to turn it about.
  function movingSurface(F, sd, col) {
    var b = new Builder(), h = F.hinge, NV = 24;
    function pt(s, v) {
      var as = Math.abs(s), c = F.c(as), le = F.le(as), a = v * Math.PI * 2, xl = 0.5 * (1 + Math.cos(a)),
        xa = h + xl * (1 - h), th = foilThick(h) * F.tt * c * foilThick(xl) * 2;   // as thick as the hinge, tapering back
      return [le - xa * c, F.y0 + F.rise * as + (Math.sin(a) >= 0 ? 1 : -1) * th + 0.03 * c * 4 * xa * (1 - xa) * F.camber, s];
    }
    function hingeAt(s) {
      var as = Math.abs(s), c = F.c(as);
      return [F.le(as) - h * c, F.y0 + F.rise * as + 0.03 * c * 4 * h * (1 - h) * F.camber, s];
    }
    var s0 = sd * (F.inner + 0.05), s1 = sd * (F.outer - 0.05);
    b.surf(20, NV, function (u, v) { return pt(lerp(s0, s1, u), v); }, col);
    capEnd(b, ringAt(NV, function (v) { return pt(s0, v); }), col, -sd);
    capEnd(b, ringAt(NV, function (v) { return pt(s1, v); }), col, sd);
    var axis = norm3(vsub(hingeAt(s1), hingeAt(s0)));
    if (axis[2] < 0) axis = [-axis[0], -axis[1], -axis[2]];
    return { b: b, p: hingeAt(s0), axis: axis };
  }
  // A matrix that turns a moving part `deg` degrees about its hinge line (plus = back edge down).
  function hingeTurn(H, deg) {
    var t = deg * Math.PI / 180, c = Math.cos(t), s = Math.sin(t), k = 1 - c, x = H.axis[0], y = H.axis[1], z = H.axis[2];
    var R = [[c + x * x * k, x * y * k - z * s, x * z * k + y * s],
             [y * x * k + z * s, c + y * y * k, y * z * k - x * s],
             [z * x * k - y * s, z * y * k + x * s, c + z * z * k]];
    var m = new Float32Array(16), p = H.p;
    for (var r = 0; r < 3; r++) {
      for (var cc = 0; cc < 3; cc++) m[cc * 4 + r] = R[r][cc];
      m[12 + r] = p[r] - (R[r][0] * p[0] + R[r][1] * p[1] + R[r][2] * p[2]);
    }
    m[15] = 1;
    return m;
  }
  // Flap settings in degrees, for 0, +1 and +2 (Alpha POH: 0, 15 and 25).
  var FLAP_DEG = [0, 15, 25];

  // The Alpha's two-blade propeller, and the see-through disc it makes when it spins fast.
  var PROP_HUB = [6.95, -0.8, 0];
  // A two-blade propeller for Builder.surf, centered at o, turning round the X axis. u goes from
  // one blade tip to the other, v round the blade. Narrow at the hub, widest a third of the way
  // out, rounded tips, and twisted like a real propeller.
  function bladeSurf(R, o) {
    return function (u, v) {
      var y = R * Math.sin(Math.PI * (u - 0.5)), ay = Math.abs(y), k = tipRound(y, R, 0.35),
        w = (0.16 + 0.14 * Math.sin(Math.PI * Math.min(1, ay / R) * 0.9)) * k, th = 0.07 * Math.max(k, 0.3) * (1 - 0.4 * ay / R),
        a = v * Math.PI * 2, x = th * Math.cos(a), z = w * Math.sin(a),
        tw = (y < 0 ? -1 : 1) * (0.9 - 0.5 * ay / R), ct = Math.cos(tw), st = Math.sin(tw);
      return [o[0] + x * ct - z * st, o[1] + y, o[2] + x * st + z * ct];
    };
  }
  function propBlade() {
    var b = new Builder();
    b.surf(40, 16, bladeSurf(2.7, [0, 0, 0]), hex("#1b2a4a"));
    return b;
  }
  function propDisc() {
    var b = new Builder(), c = hex("#3b4047"), n = [1, 0, 0], R = 2.75, N = 32;
    for (var i = 0; i < N; i++) {
      var a0 = i / N * Math.PI * 2, a1 = (i + 1) / N * Math.PI * 2;
      b.v([0, 0, 0], n, c); b.v([0, Math.cos(a0) * R, Math.sin(a0) * R], n, c); b.v([0, Math.cos(a1) * R, Math.sin(a1) * R], n, c);
    }
    return b;
  }
  // Move to the propeller hub and turn the propeller round the airplane's nose line.
  function hubSpin(a) {
    var c = Math.cos(a), sn = Math.sin(a);
    return new Float32Array([1, 0, 0, 0, 0, c, sn, 0, 0, -sn, c, 0, PROP_HUB[0], PROP_HUB[1], PROP_HUB[2], 1]);
  }

  // SAVED: the first airplane model (low wing, regular tail). Not used.
  // To use it again, change M.alpha = mesh(alphaModel()) to mesh(alphaModelLowWing()) below.
  function alphaModelLowWing() {
    var b = new Builder(), W = hex("#f4f6f8"), B = hex("#1f5fae"), D = hex("#2a2e33"), G = hex("#2c4258"), K = hex("#111111");
    b.box(1, 0, 0, 8, 3.6, 3.4, W);              // cabin
    b.box(6.2, -0.3, 0, 3, 2.8, 2.8, W);         // nose
    b.box(8.0, -0.3, 0, 0.7, 1.1, 1.1, D);       // spinner
    b.box(8.45, -0.3, 0, 0.15, 5.6, 0.45, D);    // propeller
    b.box(1.8, 1.95, 0, 4.4, 1.3, 2.9, G);       // canopy
    b.box(-6, 0.3, 0, 8, 1.9, 1.7, W);           // tail boom
    b.box(1.2, -1.3, 0, 4.2, 0.45, 34.6, W);     // wing (low)
    b.box(1.2, -1.3, 16.6, 4.3, 0.5, 1.4, B);    // wing tips
    b.box(1.2, -1.3, -16.6, 4.3, 0.5, 1.4, B);
    b.box(-9.6, 0.9, 0, 2.4, 0.3, 9, W);         // horizontal tail
    b.box(-9.8, 2.6, 0, 2.8, 3.6, 0.35, B);      // fin
    b.box(0.2, -2.5, 3.4, 0.4, 2.2, 0.4, D);     // landing gear
    b.box(0.2, -2.5, -3.4, 0.4, 2.2, 0.4, D);
    b.box(0.2, -3.1, 3.6, 1.3, 1.3, 0.6, K);
    b.box(0.2, -3.1, -3.6, 1.3, 1.3, 0.6, K);
    b.box(6.4, -2.3, 0, 0.35, 1.8, 0.35, D);
    b.box(6.4, -3.15, 0, 1.2, 1.2, 0.5, K);
    return b;
  }

  // Other traffic: a high-wing Cessna, with orange wings and tail so it's easy to spot.
  // Built from smooth shapes like the Alpha, with wing struts and a fixed propeller.
  function cessnaModel() {
    var b = new Builder(), W = hex("#f4f6f8"), O = hex("#e8711f"), O2 = hex("#cf6219"), D = hex("#3a3f45"),
      G = hex("#2c4258"), K = hex("#1a1a1a");
    // Body: a deeper, squarer cabin than the Alpha, tapering to the tail
    b.surf(96, 40, bodySurf({
      x:  [-11.2, -11.0, -10.0, -7.0, -4.0, -1.5, 0.5, 2.5, 4.2, 5.6, 6.8, 7.6],
      cy: [1.1, 1.1, 1.05, 0.95, 0.75, 0.45, 0.35, 0.3, 0.2, 0.0, -0.15, -0.2],
      w:  [0, 0.15, 0.3, 0.55, 0.9, 1.5, 1.8, 1.85, 1.8, 1.6, 1.3, 0.6],
      up: [0, 0.25, 0.45, 0.75, 1.1, 1.75, 2.15, 2.2, 1.9, 1.35, 1.1, 0.6],
      dn: [0, 0.2, 0.35, 0.6, 0.9, 1.55, 2.0, 2.1, 2.0, 1.6, 1.3, 0.6],
      sq: [2, 2, 2.2, 2.6, 2.8, 3, 3, 3, 2.8, 2.6, 2.4, 2]
    }), function (p, u, v) {
      var x = p[0], s = Math.sin(v * Math.PI * 2);
      if (x > -9 && x < 7.0 && Math.abs(s + 0.3) < 0.1) return O;           // orange stripe
      var lim = 0.2 + Math.max(0, x - 3.0) * 0.5 + Math.max(0, -0.2 - x) * 0.6;
      if (x > -2.0 && x < 4.2 && s > lim) return G;                           // windows
      return W;
    });
    b.surf(14, 20, spinnerSurf(7.55, 0.95, 0.6, -0.2), D);
    b.surf(40, 16, bladeSurf(3.0, [7.85, -0.2, 0]), D);
    // Wing on top of the cabin: straight inboard, tapering outboard, rounded tips
    var wingLE = function () { return 3.9; },
      wingC = function (as) { return as < 8 ? 5.0 : lerp(5.0, 3.6, (as - 8) / 10); };
    b.surf(64, 36, foil(18, wingC, wingLE, 2.75, 0.02, 0.13, 0.6, 1), surfaceColor(wingLE, wingC, 18, 0.74, O, O2));
    // Wing struts, from low on the cabin out to the wing
    [1, -1].forEach(function (sd) { b.rod([1.6, -0.9, sd * 1.75], [2.4, 2.55, sd * 8.5], 0.09, W); });
    // Tail: stabilizer and elevator, and a swept fin with a rounded top
    var stabLE = function (as) { return -8.6 - 0.2 * as / 5.5; },
      stabC = function (as) { return lerp(2.8, 2.0, as / 5.5); };
    b.surf(32, 28, foil(5.5, stabC, stabLE, 1.1, 0, 0.1, 0.5, 0), surfaceColor(stabLE, stabC, 5.5, 0.6, O, O2));
    b.surf(24, 28, finSurf(0.9, 5.1, 3.2, 1.8, -8.0, -10.4, 0.12, 0.6), O);
    // Landing gear: spring legs and a nose strut, round tires with gray hubs
    [1, -1].forEach(function (sd) {
      b.rod([0.4, -1.6, sd * 1.5], [0.4, -3.08, sd * 3.6], 0.12, D);
      b.wheel([0.4, -3.08, sd * 3.85], 0.45, 0.22, K, D);
    });
    b.rod([6.3, -1.4, 0], [6.3, -3.15, 0], 0.11, D);
    b.wheel([6.3, -3.15, 0], 0.38, 0.2, K, D);
    return b;
  }

  // Buildings: [x1, z1, x2, z2, height, color, kind, front]. kind "h" = hangar (pitched roof, big door),
  // "t" = terminal or office (flat roof, a band of windows), "w" = control tower. front = the side the
  // door or windows face: "e" (east, the default), "w", "n" or "s". They stand in the gaps between the
  // pavement on the FAA diagram, so their sizes are a good guess (the T-hangar rows are traced from it).
  var BUILDINGS = [
    // North hangars, further west on the north ramp
    [420, -1850, 640, -1650, 22, "#d0d3d6", "h"],
    [680, -1850, 1030, -1650, 22, "#e3e5e6", "h"],
    [300, -2160, 980, -2060, 16, "#e3e5e6", "h"],       // T-hangars at the far west
    // T-hangar rows on the north ramp, west of Alpha (the long bars on the FAA diagram); you
    // park in the lane between the first two after landing
    [532, -1296, 575, -926, 15, "#e3e5e6", "h", "s"],
    [402, -1296, 442, -929, 15, "#d8dadc", "h", "n"],
    [269, -1296, 311, -927, 15, "#e3e5e6", "h", "n"],
    [90, -1296, 182, -1158, 20, "#d0d3d6", "h", "n"],
    // Control tower and FBO, at the south end of the north ramp
    [12, -1006, 42, -976, 74, "#d5d8db", "w"],
    [-190, -1120, -80, -1010, 24, "#b9c3cc", "t"],
    // South hangars: west side of the south ramp (Bravo 4 to Bravo 5)
    [-480, -1490, -230, -1395, 34, "#cfd3d6", "h"],
    [-780, -1490, -520, -1395, 30, "#d8dadc", "h"],
    [-1060, -1490, -820, -1395, 34, "#c9ced3", "h"],
    // South-west hangars
    [-1560, -1900, -1360, -1800, 26, "#d0d3d6", "h"],
    [-2150, -1300, -2030, -1050, 26, "#e3e5e6", "h", "n"],
    [-2380, -1600, -2240, -1150, 28, "#d8dadc", "h", "s"],
    [-2700, -1650, -2560, -1150, 30, "#c9ced3", "h", "n"],
    // Passenger terminal, east of the runway, its windows facing the apron
    [-2150, 1215, -1800, 1330, 38, "#b9c3cc", "t", "w"]
  ];

  // Runway lights (seen by day as small fixtures): edge lights every 200 ft, 5 ft outside each
  // edge, with yellow lenses on the last 2,000 ft, left out where a taxiway joins (Bravo on the
  // west side, Charlie on the east); and a row of threshold lights across each end, green toward
  // the airplanes landing, red toward the runway. That row stands on the grass just past the end
  // pavement, so it's clear of Bravo 7 and Bravo 1 where you taxi onto the runway.
  var LIGHT_GAP = 60, THRESH_LIGHTS = HALF + 52;
  function runwayLights(b) {
    var stem = hex("#d9c23a"), clear = hex("#eef1f2"), amber = hex("#f2c94c"), green = hex("#58c27a"), red = hex("#d9534f");
    var joins = { "-80": CONNECTORS, "80": [-3508, -3058, -1190] };
    for (var x = -HALF; x <= HALF + 0.1; x += 200) {
      [-80, 80].forEach(function (z) {
        if (joins[z].some(function (cx) { return Math.abs(cx - x) < LIGHT_GAP; })) return;
        b.box(x, 0.8, z, 0.3, 1.6, 0.3, stem);
        b.box(x, 1.85, z, 0.75, 0.5, 0.75, HALF - Math.abs(x) < 2000 ? amber : clear);
      });
    }
    [-1, 1].forEach(function (end) {
      for (var z = -75; z <= 75.1; z += 10) {
        var x = end * THRESH_LIGHTS;
        b.box(x, 0.4, z, 0.2, 0.8, 0.2, stem);
        b.box(x + end * 0.14, 1.0, z, 0.28, 0.4, 0.6, green);    // faces out, toward the approach
        b.box(x - end * 0.14, 1.0, z, 0.28, 0.4, 0.6, red);      // faces the runway
      }
    });
  }

  // Chain-link fences: [x, z] points along each one. Behind the T-hangar rows on the north ramp,
  // across the end of the lane you park in.
  var FENCES = [[[60, -1330], [1010, -1330]]];
  var FENCE_H = 7, FENCE_TILE = 2;           // 7 ft tall; the wire pattern repeats every 2 ft

  // The fence's posts and rails (solid); the wire mesh is a see-through picture (fenceMeshModel).
  function fencePosts(b) {
    var post = hex("#8d9399"), rail = hex("#9ba1a7");
    FENCES.forEach(function (f) {
      for (var i = 0; i + 1 < f.length; i++) {
        var a = f[i], c = f[i + 1], L = Math.sqrt((c[0] - a[0]) * (c[0] - a[0]) + (c[1] - a[1]) * (c[1] - a[1])), n = Math.max(1, Math.round(L / 10));
        for (var k = 0; k <= n; k++) {
          var x = lerp(a[0], c[0], k / n), z = lerp(a[1], c[1], k / n), end = k === 0 || k === n;
          b.box(x, (FENCE_H + 0.4) / 2, z, end ? 0.35 : 0.2, FENCE_H + 0.4, end ? 0.35 : 0.2, post);
        }
        b.rod([a[0], FENCE_H, a[1]], [c[0], FENCE_H, c[1]], 0.08, rail);          // top rail
        b.rod([a[0], 0.25, a[1]], [c[0], 0.25, c[1]], 0.02, rail);                  // tension wire at the bottom
      }
    });
  }
  function fenceMeshModel() {
    var b = new Builder(), w = [1, 1, 1];
    FENCES.forEach(function (f) {
      for (var i = 0; i + 1 < f.length; i++) {
        var a = f[i], c = f[i + 1], L = Math.sqrt((c[0] - a[0]) * (c[0] - a[0]) + (c[1] - a[1]) * (c[1] - a[1])), u = L / FENCE_TILE, v = FENCE_H / FENCE_TILE;
        b.quad([a[0], 0, a[1]], [c[0], 0, c[1]], [c[0], FENCE_H, c[1]], [a[0], FENCE_H, a[1]],
               norm3([-(c[1] - a[1]), 0, c[0] - a[0]]), w, [[0, 0], [u, 0], [u, v], [0, v]]);
      }
    });
    return b;
  }
  // The chain-link wire: galvanised diamonds on a clear background.
  function fenceCanvas() {
    var c = document.createElement("canvas"), S = 128, g;
    c.width = c.height = S; g = c.getContext("2d");
    g.strokeStyle = "rgba(150,157,164,1)"; g.lineWidth = 3.2;
    for (var k = -S; k <= 2 * S; k += S / 4) {
      g.beginPath(); g.moveTo(k, 0); g.lineTo(k + S, S); g.stroke();
      g.beginPath(); g.moveTo(k, S); g.lineTo(k + S, 0); g.stroke();
    }
    return c;
  }

  // A triangle with its own flat normal, facing the `out` side.
  Builder.prototype.tri = function (a, b2, c, col, out) {
    var u = vsub(b2, a), v = vsub(c, a), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]],
      L = vlen(n);
    if (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0) n = [-n[0], -n[1], -n[2]];
    n = [n[0] / L, n[1] / L, n[2] / L];
    this.v(a, n, col); this.v(b2, n, col); this.v(c, n, col);
  };
  // A pitched roof over x0..x1, z0..z1 starting at height y, its ridge along the longer side.
  function pitchedRoof(b, x0, x1, z0, z1, y, col, ends) {
    var o = 3, alongX = x1 - x0 >= z1 - z0, rh = Math.min(14, 0.08 * Math.min(x1 - x0, z1 - z0));
    x0 -= o; x1 += o; z0 -= o; z1 += o;
    var Y = y + rh, my;
    if (alongX) {
      my = (z0 + z1) / 2;
      b.quad([x0, y, z0], [x1, y, z0], [x1, Y, my], [x0, Y, my], norm3([0, my - z0, -rh]), col);
      b.quad([x0, y, z1], [x1, y, z1], [x1, Y, my], [x0, Y, my], norm3([0, z1 - my, rh]), col);
      b.tri([x0 + o, y, z0 + o], [x0 + o, y, z1 - o], [x0 + o, Y, my], ends, [-1, 0, 0]);
      b.tri([x1 - o, y, z0 + o], [x1 - o, y, z1 - o], [x1 - o, Y, my], ends, [1, 0, 0]);
    } else {
      my = (x0 + x1) / 2;
      b.quad([x0, y, z0], [x0, y, z1], [my, Y, z1], [my, Y, z0], norm3([-rh, my - x0, 0]), col);
      b.quad([x1, y, z0], [x1, y, z1], [my, Y, z1], [my, Y, z0], norm3([rh, x1 - my, 0]), col);
      b.tri([x0 + o, y, z0 + o], [x1 - o, y, z0 + o], [my, Y, z0 + o], ends, [0, 0, -1]);
      b.tri([x0 + o, y, z1 - o], [x1 - o, y, z1 - o], [my, Y, z1 - o], ends, [0, 0, 1]);
    }
  }
  function norm3(n) { var L = vlen(n); return [n[0] / L, n[1] / L, n[2] / L]; }
  function shade(c, k) { return [c[0] * k, c[1] * k, c[2] * k]; }

  /* ----- Landmarks ----- */
  // Flat shapes on the ground, and a few simple solids.
  function flatRect(b, x0, z0, x1, z1, y, col) {
    b.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], [0, 1, 0], col);
  }
  function flatPoly(b, pts, y, col) {           // pts: [[x, z], ...] round the edge
    var cx = 0, cz = 0;
    pts.forEach(function (p) { cx += p[0] / pts.length; cz += p[1] / pts.length; });
    pts.forEach(function (p, i) {
      var q = pts[(i + 1) % pts.length];
      b.tri([cx, y, cz], [p[0], y, p[1]], [q[0], y, q[1]], col, [0, 1, 0]);
    });
  }
  // A lumpy round-ish outline: radius rx (north-south) by rz (east-west).
  function blob(cx, cz, rx, rz, n, wob, ph) {
    var out = [];
    for (var i = 0; i < n; i++) {
      var a = i / n * Math.PI * 2, k = 1 + wob * Math.sin(3 * a + ph) + wob * 0.6 * Math.sin(5 * a + 2 * ph);
      out.push([cx + Math.cos(a) * rx * k, cz + Math.sin(a) * rz * k]);
    }
    return out;
  }
  function cone(b, x, z, r, h, col) {
    var n = 12;
    for (var i = 0; i < n; i++) {
      var a0 = i / n * Math.PI * 2, a1 = (i + 1) / n * Math.PI * 2, am = (a0 + a1) / 2;
      b.tri([x, h, z], [x + Math.cos(a0) * r, 0.5, z + Math.sin(a0) * r], [x + Math.cos(a1) * r, 0.5, z + Math.sin(a1) * r],
            col, [Math.cos(am), r / h, Math.sin(am)]);
    }
  }
  // A box with sloping sides: bottom half-sizes (hx0, hz0), top half-sizes (hx1, hz1).
  function frustum(b, cx, cz, hx0, hz0, hx1, hz1, y0, y1, col, topCol) {
    var B = [[cx - hx0, y0, cz - hz0], [cx + hx0, y0, cz - hz0], [cx + hx0, y0, cz + hz0], [cx - hx0, y0, cz + hz0]],
      T = [[cx - hx1, y1, cz - hz1], [cx + hx1, y1, cz - hz1], [cx + hx1, y1, cz + hz1], [cx - hx1, y1, cz + hz1]];
    for (var i = 0; i < 4; i++) {
      var j = (i + 1) % 4, mid = [(B[i][0] + B[j][0]) / 2 - cx, 0, (B[i][2] + B[j][2]) / 2 - cz];
      b.tri(B[i], B[j], T[j], col, mid); b.tri(B[i], T[j], T[i], col, mid);
    }
    b.quad(T[0], T[1], T[2], T[3], [0, 1, 0], topCol || col);
  }

  // The stone quarry: a big pale scar of bare rock and gravel with a terraced bank along its
  // north side, stockpiles, a crushing plant and a pond in the pit. It's far away (a bit over
  // 4 NM north of the field), so it's drawn with less haze than the rest, just enough to see.
  function quarryModel() {
    var b = new Builder(), X = QUARRY.x, Z = QUARRY.z, seed = 11;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    // Bare ground, then the pit's benches stepping in, then the water at the bottom.
    flatPoly(b, blob(X, Z, 1250, 1900, 28, 0.08, 1.3), 0.5, hex("#c9bb9a"));
    flatPoly(b, blob(X - 150, Z + 100, 900, 1450, 24, 0.07, 2.1), 0.7, hex("#d9d0bc"));
    flatPoly(b, blob(X - 150, Z + 150, 700, 1150, 22, 0.07, 0.4), 0.9, hex("#aea38c"));
    flatPoly(b, blob(X - 180, Z + 200, 520, 880, 20, 0.08, 3.0), 1.1, hex("#cfc5b0"));
    flatPoly(b, blob(X - 220, Z + 260, 300, 520, 18, 0.1, 1.7), 1.3, hex("#3f6a6c"));
    // The terraced bank of pale rock along the north side, facing you as you fly north.
    var bank = ["#ddd5c4", "#cbc1ab", "#e4ddcf"].map(hex), top = hex("#b8ad95");
    frustum(b, X + 900, Z, 300, 1800, 240, 1700, 0, 90, bank[0], top);
    frustum(b, X + 960, Z + 60, 220, 1500, 160, 1400, 90, 180, bank[1], top);
    frustum(b, X + 1020, Z + 100, 140, 1100, 80, 980, 180, 260, bank[2], top);
    // Stockpiles of crushed stone, in a few shades.
    var piles = ["#c4bdb0", "#a9a296", "#d3cdc1", "#9b958b"].map(hex);
    for (var i = 0; i < 9; i++) {
      cone(b, X - 900 + rnd() * 300, Z - 1500 + i * 330 + rnd() * 80, 110 + rnd() * 90, 60 + rnd() * 70, piles[i % piles.length]);
    }
    // The crushing plant: buildings, a tall tower and conveyors running out to the piles.
    var px = X - 500, pz = Z - 1200;
    b.box(px, 30, pz, 130, 60, 90, hex("#7a5c40"));
    b.box(px + 110, 22, pz + 60, 80, 44, 70, hex("#8a8f94"));
    b.box(px - 20, 75, pz + 30, 40, 150, 40, hex("#6b6f73"));
    b.box(px + 30, 8, pz - 140, 60, 16, 30, hex("#b98a2e"));
    [[-1050, -1500], [-1000, -800], [-980, -100]].forEach(function (c) {
      b.rod([px - 20, 140, pz + 30], [X + c[0] + 150, 50, Z + c[1]], 4, hex("#3d3f42"));
    });
    // The haul road heading off south to the highway.
    flatRect(b, X - 1300, Z + 1700, X - 9000, Z + 1760, 0.4, hex("#c2b89f"));
    return b;
  }

  // The Amazon warehouse: a huge grey box with a dark band round the top, loading docks with
  // trailers down both long sides, and a car park to the south.
  function amazonModel(b) {
    var X = AMAZON.x, Z = AMAZON.z, L = 620, W = 360, H = 44, seed = 5;   // half length (N-S), half width
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    // Concrete pad, truck yards (asphalt) on both long sides, car park to the south.
    flatRect(b, X - L - 420, Z - W - 330, X + L + 120, Z + W + 330, 0.3, hex("#a7a9a8"));
    flatRect(b, X - L, Z - W - 260, X + L, Z - W - 5, 0.45, hex("#5f6265"));
    flatRect(b, X - L, Z + W + 5, X + L, Z + W + 260, 0.45, hex("#5f6265"));
    flatRect(b, X - L - 400, Z - W - 100, X - L - 40, Z + W + 100, 0.45, hex("#686b6e"));
    // Parking bays: white lines, and cars in most of them.
    var cars = ["#e9eaec", "#1d1f22", "#8b9096", "#5a6f8a", "#9b2b2b", "#c9ccd0", "#3c4a3a"].map(hex);
    for (var row = 0; row < 6; row++) {
      var rx = X - L - 380 + row * 60;
      for (var zz = Z - W - 80; zz < Z + W + 80; zz += 10) {
        flatRect(b, rx, zz, rx + 19, zz + 0.6, 0.6, hex("#e8e8e8"));
        if (rnd() < 0.7) b.box(rx + 9.5, 2.5, zz + 5, 15, 5, 6.2, cars[Math.floor(rnd() * cars.length)]);
      }
    }
    // The building, its roof, the band round the top and the units on the roof.
    b.box(X, H / 2, Z, 2 * L, H, 2 * W, hex("#d9dcdf"));
    b.box(X, H - 5, Z, 2 * L + 1.2, 10, 2 * W + 1.2, hex("#2e4a66"));
    flatRect(b, X - L + 4, Z - W + 4, X + L - 4, Z + W - 4, H + 0.3, hex("#c3c8cd"));
    for (var ux = X - L + 80; ux < X + L - 60; ux += 120) {
      for (var uz = Z - W + 70; uz < Z + W - 60; uz += 110) b.box(ux, H + 3, uz, 14, 6, 10, hex("#9aa0a6"));
    }
    // Offices at the south corners.
    b.box(X - L - 15, 16, Z - W + 60, 30, 32, 120, hex("#5b7d9c"));
    b.box(X - L - 15, 16, Z + W - 60, 30, 32, 120, hex("#5b7d9c"));
    // Dock doors and trailers down both long sides.
    [-1, 1].forEach(function (side) {
      var wz = Z + side * W;
      for (var dx = X - L + 30; dx < X + L - 20; dx += 16) {
        b.box(dx, 6, wz + side * 0.4, 9, 10, 0.8, hex("#3a3f45"));
        if (rnd() < 0.45) b.box(dx, 6.8, wz + side * 30, 8.5, 13, 53, hex(rnd() < 0.8 ? "#f2f3f4" : "#2d5d8f"));
      }
      // A row of parked trailers at the far side of the yard.
      for (var tx = X - L + 40; tx < X + L - 30; tx += 13) {
        if (rnd() < 0.6) b.box(tx, 6.8, wz + side * 225, 8.5, 13, 53, hex("#eef0f2"));
      }
    });
  }

  function staticModel() {
    var b = new Builder();
    BUILDINGS.forEach(function (r) {
      var c = hex(r[5]), x0 = Math.min(r[0], r[2]), x1 = Math.max(r[0], r[2]), z0 = Math.min(r[1], r[3]),
        z1 = Math.max(r[1], r[3]), h = r[4], face = r[7] || "e",
        F = { e: [0, 0, 1], w: [0, 0, -1], n: [1, 0, 0], s: [-1, 0, 0] }[face];
      // A rectangle on the front wall: f0..f1 of the way along it, y0..y1 high.
      function front(f0, f1, y0, y1, col, out) {
        var o = 0.3 + (out || 0), P;
        if (face === "e" || face === "w") {
          var z = face === "e" ? z1 + o : z0 - o, xa = lerp(x0, x1, f0), xb = lerp(x0, x1, f1);
          P = [[xa, y0, z], [xb, y0, z], [xb, y1, z], [xa, y1, z]];
        } else {
          var x = face === "n" ? x1 + o : x0 - o, za = lerp(z0, z1, f0), zb = lerp(z0, z1, f1);
          P = [[x, y0, za], [x, y0, zb], [x, y1, zb], [x, y1, za]];
        }
        b.quad(P[0], P[1], P[2], P[3], F, col);
      }
      var cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0;
      if (r[6] === "w") {
        // Control tower: a slim shaft, a glass cab with a roof, and an antenna on top
        b.box(cx, (h - 16) / 2, cz, w * 0.5, h - 16, w * 0.5, c);
        b.box(cx, h - 15, cz, w, 2.5, w, shade(c, 0.85));
        b.box(cx, h - 8, cz, w * 0.9, 11.5, w * 0.9, hex("#2f4556"));
        b.box(cx, h - 1.2, cz, w * 1.08, 2.4, w * 1.08, shade(c, 0.92));
        b.box(cx, h + 4, cz, 0.6, 8, 0.6, hex("#555555"));
        return;
      }
      b.box(cx, h / 2, cz, w, h, z1 - z0, c);
      if (r[6] === "h") {
        pitchedRoof(b, x0, x1, z0, z1, h, hex("#9aa4ad"), c);
        // Big hangar door, with a darker frame line on top
        front(0.1, 0.9, 0, 0.8 * h, shade(c, 0.78));
        front(0.1, 0.9, 0.8 * h, 0.84 * h, shade(c, 0.6), 0.05);
      } else {
        // Flat roof with a low wall round it, and a band of windows
        b.box(cx, h + 0.3, cz, w - 4, 0.6, z1 - z0 - 4, shade(c, 0.8));
        front(0.04, 0.96, 0.35 * h, 0.62 * h, hex("#3c5468"));
      }
    });
    // Airport signs: a dark box on two short legs; the sign faces are a picture (signModel).
    signLayout().forEach(function (L) {
      var w = L.w + 0.5, h = SIGN_H + 0.5, d = 0.5, along = L.n[0] === 0;     // along = the sign runs north-south
      b.box(L.x, SIGN_Y + SIGN_H / 2, L.z, along ? w : d, h, along ? d : w, hex("#1a1a1a"));
      [-0.35, 0.35].forEach(function (f) {
        var lx = L.x + (along ? f * L.w : 0), lz = L.z + (along ? 0 : f * L.w);
        b.box(lx, SIGN_Y / 2, lz, 0.3, SIGN_Y, 0.3, hex("#6b6f73"));
      });
    });
    amazonModel(b);
    fencePosts(b);
    runwayLights(b);

    // Trees, scattered along the fields (same every time): rounded, slightly lumpy crowns,
    // darker underneath, in a few different greens.
    var seed = 7;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    var greens = ["#3f6b34", "#4d7d3c", "#57883f", "#456f37", "#5f8a48"].map(hex);
    for (var t = 0; t < 420; t++) {
      var cx2 = -26000 + rnd() * 52000, cz = -20000 + rnd() * 40000;
      if (cx2 > -4800 && cx2 < 4800 && cz > -2800 && cz < 1900) continue;      // keep the airport clear
      if (Math.abs(cx2 - AMAZON.x) < 1100 && Math.abs(cz - AMAZON.z) < 1000) continue;   // and the landmarks
      if (Math.abs(cx2 - QUARRY.x) < 1700 && Math.abs(cz - QUARRY.z) < 2200) continue;
      var n = 2 + Math.floor(rnd() * 4);
      for (var k = 0; k < n; k++) {
        (function (x, z, rad, h, col, ph) {
          b.surf(5, 7, function (u, v) {
            var a = v * Math.PI * 2, ring = Math.sin(Math.PI * u), lump = 1 + 0.12 * Math.sin(3 * a + ph) * ring;
            return [x + Math.cos(a) * rad * ring * lump, h * (0.12 + 0.88 * (0.5 - 0.5 * Math.cos(Math.PI * u))),
              z + Math.sin(a) * rad * ring * lump];
          }, function (p, u) { return shade(col, 0.72 + 0.38 * u); });
        })(cx2 + rnd() * 160, cz + rnd() * 160, 10 + rnd() * 9, 25 + rnd() * 25, greens[Math.floor(rnd() * greens.length)], rnd() * 6);
      }
    }
    return b;
  }

  // The sky: a dome round the camera, blue overhead fading to haze at the horizon, with soft clouds.
  function skyModel() {
    var b = new Builder(), R = 60000, NA = 64, NE = 16, w = [1, 1, 1], up = [0, 1, 0];
    function pt(i, j) {
      var a = i / NA * Math.PI * 2, t = j / NE, e = (t * t * 94 - 4) * Math.PI / 180;
      return { p: [Math.cos(a) * Math.cos(e) * R, Math.sin(e) * R, Math.sin(a) * Math.cos(e) * R], uv: [i / NA, 1 - t] };
    }
    for (var i = 0; i < NA; i++) for (var j = 0; j < NE; j++) {
      var p00 = pt(i, j), p10 = pt(i + 1, j), p11 = pt(i + 1, j + 1), p01 = pt(i, j + 1);
      b.quad(p00.p, p10.p, p11.p, p01.p, up, w, [p00.uv, p10.uv, p11.uv, p01.uv]);
    }
    return b;
  }
  function skyCanvas() {
    var c = document.createElement("canvas"), W = 1024, H = 512;
    c.width = W; c.height = H;
    var g = c.getContext("2d"), seed = 11;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    // In this picture the top is straight up and y = 0.79 of the way down is the horizon.
    var grad = g.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, "#3a77bf"); grad.addColorStop(0.45, "#77a8d9");
    grad.addColorStop(0.7, "#b3cce3"); grad.addColorStop(0.8, "#cfdde8"); grad.addColorStop(1, "#cfdde8");
    g.fillStyle = grad; g.fillRect(0, 0, W, H);
    // Puffy clouds: soft round puffs, grayer underneath. Drawn three times across so they wrap round.
    function puff(x, y, r, col, a) {
      [-W, 0, W].forEach(function (dx) {
        g.save(); g.translate(x + dx, y); g.scale(1, 2.6);
        var rg = g.createRadialGradient(0, 0, 0, 0, 0, r);
        rg.addColorStop(0, "rgba(" + col + "," + a + ")"); rg.addColorStop(0.6, "rgba(" + col + "," + a * 0.7 + ")");
        rg.addColorStop(1, "rgba(" + col + ",0)");
        g.fillStyle = rg; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fill(); g.restore();
      });
    }
    for (var k = 0; k < 16; k++) {
      var cx = rnd() * W, cy = H * (0.5 + rnd() * 0.24), size = 10 + rnd() * 16, fade = 1 - Math.max(0, (cy / H - 0.62) / 0.2) * 0.6;
      var n = 5 + Math.floor(rnd() * 5);
      for (var q = 0; q < n; q++) puff(cx + (rnd() - 0.5) * size * 4, cy + size * 0.9 + rnd() * size * 0.3, size * (0.7 + rnd() * 0.5), "196,206,218", 0.5 * fade);
      for (q = 0; q < n; q++) puff(cx + (rnd() - 0.5) * size * 3.6, cy + (rnd() - 0.6) * size * 1.4, size * (0.6 + rnd() * 0.6), "255,255,255", 0.75 * fade);
    }
    return c;
  }

  /* ----- pictures painted on the ground ----- */
  var AP = { x0: -3900, x1: 3900, z0: -2350, z1: 1550, w: 4096, h: 2048 };   // the airport picture

  // Taxiways and ramps, traced off the FAA airport diagram for KTKI: groups of outlines in feet,
  // [evenOdd, [[x, z, x, z, ...], ...]] (x = north, z = east). Made by a script from the diagram PDF.
  var PAVEMENT = [[1,[[3006,-369,3005,-120,2997,-101,2981,-82,2960,-71,2938,-67,3072,-67,3073,-381,3081,-403,3097,-421,3117,-432,3140,-437,2938,-437,2963,-432,2986,-417,3000,-397,3006,-369]]],[1,[[1135,-368,1137,-119,1146,-97,1160,-82,1178,-71,1203,-67,1001,-66,1022,-70,1046,-84,1059,-100,1067,-119,1068,-368,1062,-397,1048,-416,1025,-432,1000,-436,1203,-436,1174,-430,1154,-416,1139,-393,1135,-368]]],[1,[[-22,-368,-20,-118,-13,-100,3,-81,21,-71,46,-66,-156,-66,-128,-72,-108,-86,-93,-109,-88,-134,-90,-384,-100,-406,-114,-421,-135,-433,-156,-436,46,-436,18,-430,-2,-416,-18,-393,-22,-368]]],[1,[[-1159,-368,-1157,-118,-1148,-96,-1134,-81,-1113,-69,-1091,-65,-1293,-65,-1271,-69,-1250,-81,-1234,-99,-1226,-121,-1225,-368,-1231,-396,-1245,-416,-1268,-431,-1293,-436,-1091,-436,-1119,-430,-1139,-416,-1154,-393,-1159,-368]]],[1,[[635,-1593,635,-1431,632,-1415,623,-1399,607,-1385,590,-1380,563,-1379,563,-1400,597,-1404,607,-1412,613,-1423,614,-1593,635,-1593]]],[1,[[678,-1905,994,-1906,994,-1992,238,-1992,238,-1905,611,-1906,611,-1874,678,-1874,678,-1905]]],[1,[[-2821,-528,-2822,-433,3334,-433,3333,-531]]],[1,[[978,-1593,979,-1493,802,-1487,798,-1536,685,-1520,691,-1593]]],[1,[[-3085,-524,-3465,-525,-3500,-512,-3519,-491,-3531,-459,-3532,-79,-3550,-79,-3550,240,-3464,239,-3468,180,-3466,126,-3451,68,-3100,68,-3101,239,-3014,239,-3018,170,-3016,126,-3000,67,-3084,67,-3085,-65,-3456,-64,-3466,-99,-3466,-380,-3451,-434,-3438,-438,-3119,-438,-3106,-435,-3094,-380,-3085,-359]]],[1,[[-2844,-1257,-2845,-1515,-3021,-1515,-3022,-1435,-2976,-1435,-2977,-1254]]],[1,[[-2305,-762,-2312,-765,-2324,-778,-2322,-1060,-2311,-1069,-2182,-1066,-2182,-1074,-2196,-1074,-2196,-1116,-2242,-1117,-2249,-1098,-2264,-1090,-2299,-1088,-2311,-1092,-2321,-1106,-2323,-1145,-2345,-1146,-2345,-781,-2349,-774,-2364,-762]]],[1,[[-1932,-763,-1833,-789,-1811,-862,-1804,-974,-1804,-1075,-1808,-1089,-1823,-1100,-1840,-1102,-1851,-1097,-1859,-1086,-1863,-1060,-1969,-1059,-1969,-1073,-1962,-1073,-1962,-1297,-1862,-1298,-1863,-1209,-1856,-1197,-1843,-1189,-1827,-1188,-1810,-1200,-1805,-1216,-1772,-1216,-1772,-973,-1767,-864,-1748,-790,-1649,-763]]],[1,[[412,-1629,396,-1649,395,-1707,280,-1703,279,-1740,272,-1739,270,-1795,279,-1796,278,-1829,387,-1830,386,-1857,266,-1855,251,-1850,215,-1848,214,-1857,204,-1850,204,-1799,194,-1791,66,-1790,66,-1772,193,-1774,194,-1659,138,-1658,141,-1593,176,-1593,177,-1562,147,-1561,147,-1554,137,-1553,124,-1542,124,-1533,223,-1536,222,-1561,240,-1562,240,-1578,243,-1583,256,-1591,270,-1592,271,-1629]]],[1,[[223,-1536,223,-1489,196,-1488,197,-1412,223,-1413,224,-1399,140,-1397,140,-1403,13,-1401,13,-1409,128,-1411,128,-1442,12,-1439,11,-1498,126,-1502,124,-1533]]],[1,[[9,-1528,13,-1401,-4,-1407,-8,-1417,-12,-1516,8,-1527]]],[1,[[-394,-1082,-396,-1098,-596,-1103,-613,-1015,-599,-928,-82,-928,-83,-961,-155,-959,-180,-941,-191,-949,-206,-946,-232,-971,-228,-976,-238,-988,-241,-1084,-394,-1082]]],[1,[[-1220,-1449,-1230,-1446,-1236,-1427,-1407,-1424,-1407,-1407,-1392,-1405,-1391,-1382,-1407,-1381,-1407,-1360,-1399,-1360,-1399,-1355,-1393,-1355,-1392,-1298,-1271,-1300,-1245,-1289,-1232,-1277,-1228,-1266,-1214,-1172,-1214,-1438]]],[1,[[-2924,-921,-2835,-924,-2844,-1257,-2977,-1254,-2976,-857,-2966,-888,-2955,-904,-2939,-917,-2924,-921]]],[1,[[-449,-674,-387,-658,-382,-652,-373,-615,-372,-593,-390,-529,-284,-529,-302,-582,-301,-618,-291,-645,-275,-671]]],[1,[[-1040,-732,-880,-688,-361,-670,-217,-673,-65,-689,45,-695,109,-715,198,-728,887,-728,1027,-715,1043,-711,1056,-701,1066,-686,1070,-668,1068,-557,1053,-537,1028,-528,1174,-528,1159,-531,1144,-541,1135,-555,1132,-571,1133,-694,1146,-718,1171,-728,2157,-728,2177,-718,2190,-696,2191,-571,2189,-556,2181,-543,2167,-533,2149,-529,2322,-529,2308,-532,2295,-540,2286,-552,2281,-568,2282,-694,2292,-715,2310,-727,2941,-729,2958,-727,2978,-717,3002,-693,3012,-662,3012,-600,3005,-573,2990,-551,2965,-534,2938,-529,3154,-529,3120,-537,3094,-560,3080,-593,3080,-645,3086,-674,3102,-698,3127,-714,3154,-719,3245,-705,3259,-696,3269,-682,3272,-666,3271,-556,3259,-537,3235,-529,3333,-529,3333,-835,3192,-833,3171,-821,3125,-775,3095,-766,1209,-765,1185,-768,1162,-779,1134,-810,1124,-850,1124,-2031,1081,-2031,1072,-1999,1055,-1979,1025,-1965,994,-1964,994,-1933,1028,-1931,1050,-1921,1070,-1901,1080,-1876,1080,-1686,1066,-1655,1041,-1635,1012,-1629,711,-1629,685,-1636,667,-1653,659,-1675,658,-1874,630,-1874,630,-1675,622,-1653,606,-1638,577,-1629,271,-1629,270,-1592,300,-1589,308,-1580,310,-1571,309,-1559,304,-1554,275,-1553,275,-1494,384,-1494,384,-1553,360,-1554,353,-1562,356,-1583,372,-1592,475,-1592,488,-1586,494,-1573,492,-1557,485,-1553,461,-1553,461,-1508,569,-1508,569,-1553,543,-1554,537,-1563,540,-1583,555,-1592,1015,-1593,1041,-1587,1061,-1573,1075,-1552,1081,-1524,1081,-922,1073,-899,1051,-888,1027,-896,1018,-906,1015,-918,1014,-1286,659,-1286,659,-1272,616,-1272,616,-1296,90,-1296,90,-1077,181,-1077,181,-940,91,-940,91,-930,63,-930,63,-940,50,-940,50,-928,-599,-928,-599,-1054,-594,-1072,-582,-1087,-565,-1096,-551,-1098,-396,-1098,-396,-1327,-601,-1327,-601,-1335,-1068,-1335,-1068,-1331,-1118,-1330,-1118,-1022,-1089,-1022,-1089,-1009,-1067,-1009,-1067,-926,-1119,-928,-1139,-941,-1148,-966,-1148,-1648,-1216,-1648,-1216,-1641,-1557,-1641,-1557,-1535,-1535,-1530,-1519,-1516,-1513,-1498,-1512,-1469,-1253,-1469,-1230,-1460,-1217,-1443,-1214,-1427,-1214,-1163,-1223,-1139,-1242,-1123,-1257,-1119,-1345,-1119,-1363,-1125,-1377,-1137,-1388,-1162,-1388,-1298,-1517,-1297,-1517,-997,-1280,-997,-1256,-988,-1242,-972,-1236,-950,-1236,-827,-1241,-811,-1250,-797,-1272,-785,-1404,-763,-2410,-763,-2432,-775,-2444,-797,-2445,-911,-2402,-911,-2402,-921,-2351,-921,-2351,-1461,-2363,-1461,-2363,-1705,-2572,-1705,-2572,-921,-2507,-920,-2498,-916,-2492,-907,-2490,-805,-2499,-783,-2514,-769,-2534,-763,-2591,-765,-2609,-776,-2661,-826,-2690,-834,-2774,-834,-2789,-832,-2806,-820,-2822,-820,-2824,-806,-2832,-789,-2844,-777,-2863,-768,-2933,-768,-2952,-776,-2966,-789,-2973,-803,-2976,-820,-2976,-1435,-3022,-1435,-3021,-572,-3028,-550,-3043,-534,-3062,-525,-3085,-524,-3085,-65,-2950,-65,-2972,-68,-2993,-80,-3008,-96,-3018,-121,-3019,-368,-3015,-390,-2996,-420,-2969,-435,-2821,-436,-2820,-528,-2709,-528,-2727,-531,-2742,-540,-2754,-556,-2758,-572,-2757,-669,-2744,-692,-2723,-704,-2585,-727,-1275,-727,-1250,-717,-1238,-695,-1236,-570,-1239,-557,-1247,-542,-1261,-532,-1279,-528,-1106,-528,-1132,-537,-1146,-559,-1148,-685,-1129,-709,-1102,-726,-1070,-734,-1040,-732],[-2820,-669,-2821,-579,-2829,-558,-2841,-543,-2872,-528,-2913,-527,-2937,-532,-2958,-547,-2973,-579,-2974,-662,-2969,-685,-2951,-708,-2934,-718,-2916,-722,-2859,-720,-2842,-712,-2831,-701,-2823,-687,-2820,-669]]],[1,[[3333,-529,3475,-529,3493,-525,3522,-504,3532,-480,3545,-63,3547,247,3466,245,3467,133,3445,73,3072,65,3072,-67,3474,-66,3474,-336,3445,-411,3411,-433,3334,-433]]],[1,[[-3464,239,-3550,240,-3547,339,-3507,386,-3451,408,-2966,402,-2970,302,-2990,292,-3014,239,-3101,239,-3099,311,-3364,314,-3422,305,-3444,286,-3464,239]]],[1,[[-2970,302,-1794,315,-1790,426,-1876,401,-2966,402]]],[1,[[-1794,315,-1313,306,-1253,291,-1239,223,-1244,101,-1252,66,-1124,61,-1134,96,-1142,163,-1138,249,-1122,292,-1106,300,-1102,393,-1641,403,-1677,429,-1790,426]]],[1,[[-1677,429,-1691,480,-1656,479,-1651,632,-1686,633,-1674,951,-1678,1239,-1787,1243,-1789,1200,-1971,1206,-2021,1203,-2030,729,-2052,699,-2055,631,-1968,627,-1973,492,-1789,486,-1790,426,-1677,429]]],[1,[[-1712,565,-1669,591,-1662,573]]],[1,[[-1855,1052,-1874,1099,-1855,1103]]],[1,[[-1855,1052,-1874,1099,-1855,1103]]],[1,[[-2186,841,-2215,799,-2228,812]]],[1,[[947,-1992,995,-1992,995,-2038,947,-2038]]],[1,[[935,-1992,839,-1992,839,-2039,935,-2039]]],[1,[[711,-1992,615,-1992,615,-2040,711,-2040]]],[1,[[607,-1992,523,-1992,522,-2036,607,-2036]]],[1,[[512,-1992,428,-1992,428,-2037,512,-2037]]],[1,[[419,-1992,337,-1992,337,-2037,419,-2037]]],[1,[[325,-1992,239,-1992,239,-2037,325,-2037]]],[1,[[247,-1905,332,-1905,332,-1861,247,-1861]]],[1,[[342,-1905,426,-1906,426,-1862,342,-1862]]],[1,[[436,-1905,518,-1905,518,-1862,436,-1862]]],[1,[[611,-1906,528,-1906,528,-1861,611,-1861]]],[1,[[678,-1905,825,-1906,825,-1874,678,-1874]]],[1,[[994,-1906,847,-1906,847,-1874,994,-1874]]],[1,[[569,-1508,448,-1508,448,-1418,569,-1418]]],[1,[[248,-1494,393,-1494,393,-1419,248,-1419]]],[1,[[575,-1296,532,-1296,532,-926,575,-926]]],[1,[[442,-1296,402,-1296,402,-929,442,-929]]],[1,[[311,-1296,269,-1296,270,-927,311,-927]]],[1,[[90,-1296,90,-1158,182,-1158,182,-1296]]],[1,[[-396,-1327,-396,-1107,-242,-1107,-242,-1327]]],[1,[[-708,-1335,-773,-1335,-773,-924,-708,-924]]],[1,[[-885,-1335,-957,-1335,-957,-925,-885,-925]]],[1,[[-1118,-1330,-1118,-1022,-1071,-1022,-1071,-1331]]],[1,[[-2351,-921,-2351,-979,-2417,-979,-2417,-921]]],[1,[[-2572,-921,-2572,-977,-2519,-977,-2519,-921]]],[1,[[-2351,-988,-2351,-1046,-2417,-1046,-2417,-988]]],[1,[[-2351,-1053,-2351,-1111,-2417,-1111,-2417,-1053]]],[1,[[-2351,-1117,-2351,-1175,-2417,-1175,-2417,-1117]]],[1,[[-2351,-1185,-2351,-1243,-2417,-1243,-2417,-1185]]],[1,[[-2351,-1250,-2351,-1308,-2417,-1308,-2417,-1250]]],[1,[[-2351,-1315,-2351,-1374,-2417,-1374,-2417,-1315]]],[1,[[-2351,-1382,-2351,-1440,-2417,-1440,-2417,-1382]]],[1,[[-2572,-988,-2572,-1044,-2519,-1044,-2519,-988]]],[1,[[-2572,-1053,-2572,-1109,-2519,-1109,-2519,-1053]]],[1,[[-2572,-1120,-2572,-1176,-2519,-1176,-2519,-1120]]],[1,[[-2572,-1186,-2572,-1242,-2519,-1242,-2519,-1186]]],[1,[[-2572,-1252,-2572,-1307,-2519,-1308,-2519,-1252]]],[1,[[-2572,-1318,-2572,-1374,-2519,-1374,-2519,-1318]]],[1,[[-2572,-1382,-2572,-1438,-2519,-1438,-2519,-1382]]],[1,[[-2572,-1449,-2572,-1505,-2519,-1504,-2519,-1449]]],[1,[[-2572,-1514,-2572,-1570,-2519,-1570,-2519,-1514]]],[1,[[-2572,-1582,-2572,-1638,-2519,-1637,-2519,-1582]]],[1,[[-2572,-1649,-2572,-1705,-2519,-1705,-2519,-1649]]],[1,[[-2363,-1705,-2363,-1648,-2419,-1648,-2419,-1705]]],[1,[[-2363,-1639,-2363,-1582,-2419,-1582,-2419,-1639]]],[1,[[-2363,-1573,-2363,-1516,-2419,-1516,-2419,-1573]]],[1,[[-2363,-1507,-2363,-1450,-2419,-1450,-2419,-1507]]],[1,[[775,-1992,775,-1984,727,-1984,727,-2040,824,-2040,824,-1992,775,-1992]]],[1,[[-1301,-1771,-1301,-1794,-1454,-1794,-1454,-1771,-1486,-1771,-1486,-1640,-1253,-1641,-1253,-1673,-1280,-1673,-1280,-1749,-1254,-1749,-1254,-1771,-1301,-1771]]],[1,[[-1647,-1115,-1656,-1115,-1656,-1180,-1647,-1180,-1647,-1281,-1517,-1282,-1517,-1033,-1608,-1033,-1608,-1086,-1629,-1086,-1629,-1115,-1647,-1115]]],[1,[[979,-1498,845,-1493,849,-1392,983,-1397]]],[1,[[685,-1529,689,-1425,778,-1428,774,-1532]]],[1,[[774,-1532,798,-1533,798,-1517,774,-1516]]],[1,[[127,-1066,129,-948,174,-949,172,-1067]]],[1,[[55,-1056,59,-948,126,-950,122,-1059]]],[1,[[-2720,-1185,-2720,-1169,-2696,-1170,-2697,-922,-2844,-919,-2843,-1211,-2762,-1211,-2763,-1216,-2726,-1216,-2725,-1185,-2720,-1185]]],[1,[[-2706,-1517,-2844,-1518,-2844,-1282,-2770,-1282,-2770,-1263,-2728,-1262,-2728,-1282,-2706,-1283]]],[1,[[-2161,-1205,-2296,-1207,-2295,-1118,-2196,-1116,-2196,-1074,-2163,-1074,-2159,-1205]]],[1,[[-1961,-1215,-1948,-1215,-1948,-1244,-1969,-1244,-1969,-1268,-2065,-1267,-2065,-1247,-2077,-1247,-2076,-1218,-2093,-1217,-2093,-1073,-1961,-1073]]],[1,[[-1406,-1398,-1460,-1396,-1460,-1351,-1451,-1351,-1450,-1338,-1403,-1339,-1404,-1353,-1407,-1352]]],[1,[[-100,-985,-142,-984,-135,-993,-138,-996,-126,-1010,-146,-1029,-158,-1016,-165,-1022,-173,-1014,-179,-1019,-179,-1051,-187,-1050,-188,-1062,-206,-1062,-206,-1055,-216,-1055,-216,-1006,-228,-992,-216,-977,-226,-965,-199,-939,-194,-944,-189,-939,-181,-947,-171,-936,-156,-950,-85,-950,-85,-962,-78,-963,-79,-975,-88,-975,-88,-986]]],[1,[[1007,-1253,947,-1253,947,-1196,1006,-1195]]],[1,[[1008,-1185,948,-1185,948,-1128,1007,-1127]]],[1,[[1007,-1119,947,-1119,947,-1062,1006,-1061]]],[1,[[1006,-1052,947,-1052,946,-995,1006,-994]]],[1,[[1006,-985,947,-985,946,-929,1006,-927]]],[1,[[874,-1251,814,-1251,814,-1194,873,-1193]]],[1,[[874,-1185,814,-1185,814,-1128,873,-1127]]],[1,[[873,-1119,813,-1119,813,-1062,872,-1061]]],[1,[[872,-1052,813,-1052,812,-996,872,-994]]],[1,[[872,-985,813,-985,813,-928,872,-927]]],[1,[[387,-1830,278,-1829,278,-1796,271,-1795,272,-1739,279,-1740,280,-1703,389,-1707]]],[1,[[66,-1773,68,-1677,62,-1676,63,-1594,66,-1594,67,-1558,81,-1558,82,-1540,113,-1542,113,-1550,131,-1550,131,-1561,177,-1562,176,-1593,141,-1593,138,-1658,194,-1659,193,-1774]]],[1,[[126,-1502,124,-1533,8,-1527,11,-1498]]],[1,[[128,-1442,12,-1439,13,-1408,128,-1411]]],[1,[[223,-1489,223,-1413,197,-1412,196,-1488]]],[1,[[-1408,-1339,-1408,-1330,-1470,-1329,-1470,-1322,-1484,-1321,-1485,-1349,-1450,-1351,-1450,-1338]]],[1,[[-1968,627,-1970,560,-2059,563,-2055,631]]],[1,[[-2021,1143,-2025,847,-2154,852,-2143,1147]]],[1,[[3072,65,-3084,67,-3085,-65,3072,-67]]],[1,[[38,-973,15,-986,10,-1011,-9,-992,-35,-993,-24,-970,-32,-947,-7,-950,13,-933,16,-959]]]];
  var FD = 40000;                                                             // the farm fields go out this far

  function paint(c, x0, x1, z0, z1) {
    var g = c.getContext("2d"), sx = c.width / (x1 - x0), sy = c.height / (z1 - z0);
    g.setTransform(sx, 0, 0, sy, -x0 * sx, -z0 * sy);
    return {
      g: g,
      R: function (a, b, c2, d, col) {
        g.fillStyle = col;
        g.fillRect(Math.min(a, c2), Math.min(b, d), Math.abs(c2 - a), Math.abs(d - b));
      },
      L: function (a, b, c2, d, col, w, dash) {
        g.strokeStyle = col; g.lineWidth = w; g.setLineDash(dash || []);
        g.beginPath(); g.moveTo(a, b); g.lineTo(c2, d); g.stroke();
      }
    };
  }

  // Soft light and dark patches, so grass and fields don't look flat.
  function mottle(g, x0, x1, z0, z1, n, size, rnd) {
    for (var i = 0; i < n; i++) {
      var x = lerp(x0, x1, rnd()), z = lerp(z0, z1, rnd()), r = size * (0.4 + rnd()),
        light = rnd() < 0.5, rg = g.createRadialGradient(x, z, 0, x, z, r),
        col = light ? "255,250,215," : "40,60,25,";
      rg.addColorStop(0, "rgba(" + col + (0.06 + rnd() * 0.06) + ")"); rg.addColorStop(1, "rgba(" + col + "0)");
      g.fillStyle = rg; g.fillRect(x - r, z - r, 2 * r, 2 * r);
    }
  }
  // Fine grain over a whole picture (tiny brightness changes), so close-up ground has texture.
  // A small square of random noise is made once and laid over the picture like tiles.
  var noiseTile = null;
  function grain(c, strength) {
    if (!noiseTile) {
      // Random dots on a small square, blown up 4 times so the grain is soft, not speckly.
      var small = document.createElement("canvas");
      small.width = small.height = 64;
      var sg = small.getContext("2d"), img = sg.createImageData(64, 64), d = img.data, seed = 5;
      for (var i = 0; i < d.length; i += 4) {
        seed = (seed * 16807) % 2147483647;
        d[i] = d[i + 1] = d[i + 2] = Math.floor(seed / 2147483647 * 256); d[i + 3] = 255;
      }
      sg.putImageData(img, 0, 0);
      noiseTile = document.createElement("canvas");
      noiseTile.width = noiseTile.height = 256;
      var ng = noiseTile.getContext("2d");
      ng.imageSmoothingEnabled = true; ng.imageSmoothingQuality = "high";
      // Drawn 3 by 3 so the soft edges join up where the tiles meet.
      for (var tx = -1; tx <= 1; tx++) for (var ty = -1; ty <= 1; ty++) ng.drawImage(small, tx * 256, ty * 256, 256, 256);
    }
    var g = c.getContext("2d");
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = "overlay";
    g.globalAlpha = strength;
    g.fillStyle = g.createPattern(noiseTile, "repeat");
    g.fillRect(0, 0, c.width, c.height);
    g.restore();
  }

  function fieldsCanvas() {
    // The fields are painted small, then blown up, so their edges come out soft.
    var small = document.createElement("canvas");
    small.width = small.height = 512;
    var p = paint(small, -FD, FD, -FD, FD), seed = 3;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    p.R(-FD, -FD, FD, FD, COL.grass);
    var cols = [COL.field1, COL.field2, COL.field3, COL.grass, COL.field1];
    for (var x = -FD; x < FD; x += 2400) for (var z = -FD; z < FD; z += 2400) {
      p.R(x + 60, z + 60, x + 2340, z + 2340, cols[Math.floor(rnd() * cols.length)]);
      if (rnd() < 0.5) p.R(x + 60, z + 1200, x + 2340, z + 2340, cols[Math.floor(rnd() * cols.length)]);
    }
    var c = document.createElement("canvas");
    c.width = c.height = 2048;
    var g = c.getContext("2d");
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high";
    g.drawImage(small, 0, 0, 2048, 2048);
    var q = paint(c, -FD, FD, -FD, FD);
    mottle(q.g, -FD, FD, -FD, FD, 900, 900, rnd);
    q.g.globalAlpha = 0.7;                                     // hedgerows between the fields
    for (x = -FD; x <= FD; x += 2400) {
      q.L(x, -FD, x, FD, COL.hedge, 50);
      q.L(-FD, x, FD, x, COL.hedge, 50);
    }
    q.g.globalAlpha = 1;
    grain(c, 0.12);
    return c;
  }

  function airportCanvas() {
    var c = document.createElement("canvas");
    c.width = AP.w; c.height = AP.h;
    var p = paint(c, AP.x0, AP.x1, AP.z0, AP.z1), R = p.R, L = p.L, g = p.g, seed = 9, k;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    R(AP.x0, AP.z0, AP.x1, AP.z1, COL.grass);
    mottle(g, AP.x0, AP.x1, AP.z0, AP.z1, 700, 160, rnd);

    // Taxiways and ramps from the diagram, with a soft darker edge
    g.beginPath();
    PAVEMENT.forEach(function (grp) {
      grp[1].forEach(function (q) {
        g.moveTo(q[0], q[1]);
        for (var i = 2; i < q.length; i += 2) g.lineTo(q[i], q[i + 1]);
        g.closePath();
      });
    });
    g.fillStyle = COL.taxi; g.fill("nonzero");
    g.strokeStyle = "rgba(70,74,78,0.35)"; g.lineWidth = 2; g.stroke();
    // Ramps a shade lighter than the taxiways (painted only where there's pavement)
    g.save(); g.clip("nonzero");
    [[90, -1310, 1050, -775], [150, -2100, 1060, -1310], [-1090, -1400, -190, -775],
     [-3100, -2300, -1300, -800], [-2300, 450, -1600, 1300]].forEach(function (r) { R(r[0], r[1], r[2], r[3], COL.apron); });
    g.restore();
    // Concrete under and round each building, so none stand on grass
    BUILDINGS.forEach(function (r) {
      R(Math.min(r[0], r[2]) - 10, Math.min(r[1], r[3]) - 10, Math.max(r[0], r[2]) + 10, Math.max(r[1], r[3]) + 10, COL.apron);
    });

    // The dip: a shallow concrete swale, darker in its middle, with a drain line along the bottom
    var dg = g.createLinearGradient(0, DIP.y - DIP.half, 0, DIP.y + DIP.half);
    dg.addColorStop(0, "rgba(40,42,44,0)"); dg.addColorStop(0.5, "rgba(40,42,44,0.38)"); dg.addColorStop(1, "rgba(40,42,44,0)");
    g.fillStyle = dg; g.fillRect(DIP.x0, DIP.y - DIP.half, DIP.x1 - DIP.x0, DIP.half * 2);
    L(DIP.x0, DIP.y - DIP.half, DIP.x1, DIP.y - DIP.half, "rgba(235,236,236,0.45)", 1.5);
    L(DIP.x0, DIP.y + DIP.half, DIP.x1, DIP.y + DIP.half, "rgba(235,236,236,0.45)", 1.5);
    L(DIP.x0, DIP.y, DIP.x1, DIP.y, "rgba(30,32,34,0.55)", 2);

    // Yellow taxiway centerlines
    function Y(pts) {
      g.strokeStyle = COL.yellow; g.lineWidth = 3; g.setLineDash([]);
      g.beginPath(); g.moveTo(pts[0], pts[1]);
      for (var i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
      g.stroke();
    }
    Y([-3520, TAXI_Y, 3520, TAXI_Y]);                                       // Bravo
    Y([-3010, ALPHA_Y, -1250, ALPHA_Y, -900, -715, -300, -695, 150, -715, 600, ALPHA_Y, 3320, ALPHA_Y]);   // Alpha
    Y([-3510, CHARLIE_Y, -1150, CHARLIE_Y]);                                // Charlie
    Y([B3_X, ALPHA_Y, 1085, -2000]);                                        // Bravo 3, west to the hangars
    Y([HANGAR_ROW_X, -745, HANGAR_ROW_X, -1290]);                           // into the T-hangar row
    CONNECTORS.forEach(function (cx) { Y([cx, TAXI_Y, cx, -75]); });
    [3302, 3046, 2236, B3_X, -336, -1192, -2788, -2996].forEach(function (ax) { Y([ax, ALPHA_Y, ax, TAXI_Y]); });
    [-3508, -3058, -1190].forEach(function (cx) { Y([cx, 75, cx, CHARLIE_Y]); });
    Y([-1780, CHARLIE_Y, -1780, 560]);                                     // to the terminal
    // Hold short markings: two solid lines on the taxiway side, two dashed ones on the runway side.
    function hold(cx, side) {
      var h = side * Math.abs(HOLD_Y);
      L(cx - 34, h + side * 9, cx + 34, h + side * 9, COL.yellow, 3);
      L(cx - 34, h + side * 3, cx + 34, h + side * 3, COL.yellow, 3);
      L(cx - 34, h - side * 3, cx + 34, h - side * 3, COL.yellow, 3, [9, 7]);
      L(cx - 34, h - side * 9, cx + 34, h - side * 9, COL.yellow, 3, [9, 7]);
    }
    CONNECTORS.forEach(function (cx) { hold(cx, -1); });
    [-3508, -3058, -1190].forEach(function (cx) { hold(cx, 1); });

    drawRunway(p, false);
    grain(c, 0.08);
    return c;
  }

  // Runway 18/36, 7,002 x 150 ft, concrete. hi = the close-up version (the runway's own sharp
  // pictures): the concrete slabs and their sealed joints, patches, cracks and rubber from tires.
  function drawRunway(p, hi) {
    var R = p.R, L = p.L, g = p.g, seed = 21, k, x, z;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    R(-HALF, -75, HALF, 75, COL.rwy);
    if (hi) {
      // Slabs 12.5 ft wide and 20 ft long, each poured a slightly different shade
      for (x = -HALF; x < HALF; x += 20) for (z = -75; z < 75; z += 12.5) {
        var t = rnd(), a = (0.015 + rnd() * 0.05).toFixed(3);
        g.fillStyle = t < 0.5 ? "rgba(255,255,250," + a + ")" : "rgba(40,42,46," + a + ")";
        g.fillRect(x, z, 20, 12.5);
      }
      // A few repaired slabs (darker, newer concrete) and hairline cracks
      for (k = 0; k < 220; k++) {
        x = -HALF + Math.floor(rnd() * RWY_LEN / 20) * 20; z = -75 + Math.floor(rnd() * 12) * 12.5;
        if (rnd() < 0.35) { g.fillStyle = "rgba(70,74,80," + (0.08 + rnd() * 0.1).toFixed(3) + ")"; g.fillRect(x, z, 20, 12.5); continue; }
        g.strokeStyle = "rgba(45,47,50," + (0.25 + rnd() * 0.25).toFixed(3) + ")"; g.lineWidth = 0.25; g.setLineDash([]);
        g.beginPath(); var cx = x + rnd() * 20, cz = z; g.moveTo(cx, cz);
        for (var s = 1; s <= 5; s++) g.lineTo(cx + (rnd() - 0.5) * 6, z + s * 2.5);
        g.stroke();
      }
      // Sealed joints between the slabs
      g.strokeStyle = "rgba(48,50,54,0.38)"; g.lineWidth = 0.4; g.setLineDash([]);
      g.beginPath();
      for (x = -HALF; x <= HALF; x += 20) { g.moveTo(x, -75); g.lineTo(x, 75); }
      for (z = -62.5; z < 75; z += 12.5) { g.moveTo(-HALF, z); g.lineTo(HALF, z); }
      g.stroke();
    }
    L(-HALF, -73, HALF, -73, COL.mark, 3);
    L(-HALF, 73, HALF, 73, COL.mark, 3);
    L(-(HALF - 420), 0, HALF - 420, 0, COL.mark, hi ? 3 : 4, [120, 80]);
    [-1, 1].forEach(function (end) {                 // -1 = south (Rwy 36 end), 1 = north (Rwy 18 end)
      var e = end * HALF;
      // A white bar from `from` to `from + len` feet in from the runway end, z0..z0 + w across.
      function bar(from, len, z0, w) { R(e - end * from, z0, e - end * (from + len), z0 + w, COL.mark); }
      for (k = 0; k < 6; k++) { bar(20, 150, 5 + k * 11.5, 5.75); bar(20, 150, -10.75 - k * 11.5, 5.75); }   // threshold
      bar(1020, 150, 30, 24); bar(1020, 150, -54, 24);                     // aiming point
      [[500, 3], [1500, 2], [2000, 2], [2500, 1]].forEach(function (t) {  // touchdown zone
        for (var j = 0; j < t[1]; j++) { bar(t[0], 75, 22 + j * 11, 6); bar(t[0], 75, -28 - j * 11, 6); }
      });
      g.save();
      g.translate(e - end * 270, 0);                 // runway number
      g.rotate(end < 0 ? Math.PI / 2 : -Math.PI / 2);
      g.fillStyle = COL.mark;
      g.font = "bold 100px sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(end < 0 ? "36" : "18", 0, 0);
      g.restore();
      // Dark tire marks where airplanes touch down, around the aiming point
      for (var m = 0; m < (hi ? 700 : 40); m++) {
        var sx = e - end * (700 + rnd() * 1300), len = 20 + rnd() * (hi ? 140 : 90),
          sz = hi ? (rnd() + rnd() + rnd() - 1.5) * 22 : (rnd() - 0.5) * 30;
        L(sx, sz, sx - end * len, sz + (rnd() - 0.5) * 3,
          "rgba(35,35,37," + (hi ? 0.03 + rnd() * 0.09 : 0.05 + rnd() * 0.08).toFixed(3) + ")", hi ? 0.6 + rnd() * 2.2 : 2 + rnd() * 2);
      }
    });
  }

  // The runway close up: its own sharp pictures, in RWY_PARTS pieces along its length.
  var RWY_PARTS = 6, RWY_PX = [2048, 256];
  function runwayPartX(i) { return [-HALF + i * RWY_LEN / RWY_PARTS, -HALF + (i + 1) * RWY_LEN / RWY_PARTS]; }
  function runwayCanvas(i) {
    var c = document.createElement("canvas"), xr = runwayPartX(i);
    c.width = RWY_PX[0]; c.height = RWY_PX[1];
    var p = paint(c, xr[0], xr[1], -75, 75);
    drawRunway(p, true);
    grain(c, 0.05);
    return c;
  }
  function runwayPartModel(i) {
    var b = new Builder(), xr = runwayPartX(i);
    b.quad([xr[0], 0, -75], [xr[1], 0, -75], [xr[1], 0, 75], [xr[0], 0, 75], [0, 1, 0], [1, 1, 1],
           [[0, 0], [1, 0], [1, 1], [0, 1]]);
    return b;
  }

  // Fine texture laid over all the ground close up, so grass and concrete aren't flat colour:
  // red = fine grain (repeats every 7 ft), green = soft blotches (every 63 ft). It repeats seamlessly.
  function detailCanvas() {
    var S = 256, c = document.createElement("canvas"), seed = 17;
    c.width = c.height = S;
    var g = c.getContext("2d"), img = g.createImageData(S, S), d = img.data;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    function grid(n) { var v = []; for (var i = 0; i < n * n; i++) v.push(rnd()); return { n: n, v: v }; }
    function smp(G, x, y) {                     // smooth noise, wrapping round at the edges
      var n = G.n, fx = x / S * n, fy = y / S * n, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
      tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
      function at(a, b2) { return G.v[((b2 % n + n) % n) * n + ((a % n + n) % n)]; }
      return lerp(lerp(at(ix, iy), at(ix + 1, iy), tx), lerp(at(ix, iy + 1), at(ix + 1, iy + 1), tx), ty);
    }
    var fine = [[grid(8), 0.15], [grid(16), 0.2], [grid(32), 0.3], [grid(64), 0.35]],
      coarse = [[grid(2), 0.4], [grid(4), 0.35], [grid(8), 0.25]];
    function sum(L, x, y) { var s = 0; L.forEach(function (o) { s += o[1] * smp(o[0], x, y); }); return s; }
    for (var y = 0; y < S; y++) for (var x = 0; x < S; x++) {
      var i = (y * S + x) * 4;
      d[i] = clamp(128 + (sum(fine, x, y) - 0.5) * 420, 0, 255);
      d[i + 1] = clamp(128 + (sum(coarse, x, y) - 0.5) * 360, 0, 255);
      d[i + 2] = 128; d[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return c;
  }

  /* ----- Airport signs ----- */
  // Each sign: [x, z, facing, panels]. facing = the way its face points ("n", "s", "e" or "w"),
  // toward the pilot reading it. Panels left to right: "R:18-36" = runway holding position sign
  // (red, white letters: the runway ahead; the left number is the runway end to your left),
  // "L:B5" = location sign (black, yellow letters: the taxiway you're on), "D:B5 →" = direction
  // sign (yellow, black letters: the taxiway that way).
  var SIGNS = (function () {
    var out = [], names = ["B7", "B6", "B5", "B4", "B3", "B2", "B1"];
    CONNECTORS.forEach(function (cx, i) {
      var name = names[i], rwy = i === 0 ? "36" : i === 6 ? "18" : "18-36";
      // At the hold short line, on your left as you face the runway
      out.push([cx + (i === 6 ? -40 : 40), HOLD_Y - 12, "w", ["L:" + name, "R:" + rwy]]);
      // On Bravo before each turn-off: for going north (runway to the right) and going south (to the left)
      // (B3 crosses Bravo: east to the runway, west to Alpha, so its arrows point both ways.)
      var both = i === 4 ? "D:← " + name + " →" : null;
      out.push([cx - 80, TAXI_Y - 58, "s", ["L:B", both || "D:" + name + " →"]]);
      out.push([cx + 80, TAXI_Y - 58, "n", [both || "D:← " + name, "L:B"]]);
      // Exit signs on the west edge of the runway, before each turn-off: landing 36 and landing 18
      if (i > 0 && i < 6) {
        out.push([cx - 170, -100, "s", ["D:← " + name]]);
        out.push([cx + 170, -100, "n", ["D:" + name + " →"]]);
      }
    });
    // Charlie, on the east side: you face west, so the runway end to your left is 36.
    [[-3508, "C7", "36"], [-3058, "C6", "36-18"], [-1190, "C5", "36-18"]].forEach(function (c, i) {
      out.push([c[0] - (i === 0 ? -40 : 40), -HOLD_Y + 12, "e", ["L:" + c[1], "R:" + c[2]]]);
    });
    return out;
  })();
  // The runway sign closest to a spot (for the camera's glance at the hold short line).
  var GLANCE = 0.35, GLANCE_MAX = 18;
  function holdSignNear(pos) {
    var best = null, bd = 1e9;
    SIGNS.forEach(function (sg) {
      if (!sg[3].some(function (p) { return p[0] === "R"; })) return;
      var d = Math.pow(sg[0] - pos.x, 2) + Math.pow(sg[1] - pos.y, 2);
      if (d < bd) { bd = d; best = sg; }
    });
    return bd < 200 * 200 ? best : null;
  }
  var SIGN_Y = 1.2, SIGN_H = 3.2;           // signs stand about 1 ft off the ground, 3.2 ft tall
  var SIGN_PX = 96, SIGN_TW = 1024, SIGN_TH = 2048;   // each sign is a strip 96 pixels tall in one picture
  var signCache = null;
  // Lay every sign out in one picture: where its face is, how wide it is (feet), and where it
  // sits in the picture. Made once, and used for both the picture and the 3D faces.
  function signLayout() {
    if (signCache) return signCache;
    var c = document.createElement("canvas");
    c.width = SIGN_TW; c.height = SIGN_TH;
    var g = c.getContext("2d"), col = 0, row = 0, colW = SIGN_TW / 2, out = [];
    g.fillStyle = "#111"; g.fillRect(0, 0, SIGN_TW, SIGN_TH);
    g.font = "bold 62px Arial, Helvetica, sans-serif"; g.textBaseline = "middle"; g.textAlign = "center";
    SIGNS.forEach(function (sg) {
      var panels = sg[3].map(function (p) { var t = p.slice(2); return { k: p[0], t: t, w: Math.ceil(g.measureText(t).width) + 44 }; });
      var wpx = panels.reduce(function (a, p) { return a + p.w; }, 0) + 6 * (panels.length - 1);
      var x0 = col * colW + 8, y0 = row * (SIGN_PX + 8) + 4, x = x0;
      panels.forEach(function (p) {
        var bg = p.k === "R" ? "#c8102e" : p.k === "L" ? "#111111" : "#f2c200",
          fg = p.k === "R" ? "#ffffff" : p.k === "L" ? "#f2c200" : "#111111";
        g.fillStyle = bg; g.fillRect(x, y0, p.w, SIGN_PX);
        if (p.k === "L") { g.strokeStyle = fg; g.lineWidth = 5; g.strokeRect(x + 7, y0 + 7, p.w - 14, SIGN_PX - 14); }
        if (p.k === "R") { g.strokeStyle = "#ffffff"; g.lineWidth = 3; g.strokeRect(x + 4, y0 + 4, p.w - 8, SIGN_PX - 8); }
        g.fillStyle = fg; g.fillText(p.t, x + p.w / 2, y0 + SIGN_PX / 2 + 3);
        x += p.w + 6;
      });
      var n = { n: [1, 0, 0], s: [-1, 0, 0], e: [0, 0, 1], w: [0, 0, -1] }[sg[2]];
      out.push({ x: sg[0], z: sg[1], n: n, w: wpx * SIGN_H / SIGN_PX,
                 u0: x0 / SIGN_TW, u1: (x0 + wpx) / SIGN_TW, v0: y0 / SIGN_TH, v1: (y0 + SIGN_PX) / SIGN_TH });
      if (++col === 2) { col = 0; row++; }
    });
    signCache = out;
    signCache.canvas = c;
    return out;
  }
  function signCanvas() { return signLayout().canvas; }
  // The sign faces: one picture-covered rectangle on the front of each sign box.
  function signModel() {
    var b = new Builder(), w = [1, 1, 1];
    signLayout().forEach(function (L) {
      // The reader looks along -n; their right-hand side is (n.z, 0, -n.x).
      var rx = L.n[2], rz = -L.n[0], hw = L.w / 2, o = 0.28,
        cx = L.x + L.n[0] * o, cz = L.z + L.n[2] * o, y0 = SIGN_Y, y1 = SIGN_Y + SIGN_H;
      b.quad([cx - rx * hw, y0, cz - rz * hw], [cx + rx * hw, y0, cz + rz * hw],
             [cx + rx * hw, y1, cz + rz * hw], [cx - rx * hw, y1, cz - rz * hw], L.n, w,
             [[L.u0, L.v1], [L.u1, L.v1], [L.u1, L.v0], [L.u0, L.v0]]);
    });
    return b;
  }

  /* ----- WebGL ----- */
  var VS =
    "attribute vec3 aPos; attribute vec3 aNor; attribute vec3 aCol; attribute vec2 aUv;" +
    "uniform mat4 uVP; uniform mat4 uM; uniform vec3 uCam; uniform float uFogDist; uniform vec2 uDetO;" +
    "varying vec3 vN; varying vec3 vCol; varying vec2 vUv; varying float vFog; varying vec2 vW;" +
    "void main() {" +
    "  vec4 w = uM * vec4(aPos, 1.0);" +
    "  vN = mat3(uM) * aNor; vCol = aCol; vUv = aUv; vW = w.xz - uDetO;" +
    "  float d = length(w.xyz - uCam) / uFogDist;" +
    "  vFog = clamp(1.0 - exp(-d * d), 0.0, 1.0);" +
    "  gl_Position = uVP * w;" +
    "}";
  var FS =
    "#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n" +
    "uniform sampler2D uDetail; uniform float uDetailK; varying vec2 vW;" +
    "uniform sampler2D uTex; uniform float uUseTex; uniform float uTexA; uniform float uLit; uniform vec4 uTint;" +
    "uniform vec3 uFog; uniform vec3 uLight; uniform float uFogK;" +
    "varying vec3 vN; varying vec3 vCol; varying vec2 vUv; varying float vFog;" +
    "void main() {" +
    "  vec4 tx = texture2D(uTex, vUv);" +
    "  vec3 base = uUseTex > 0.5 ? tx.rgb : vCol;" +
    "  if (uDetailK > 0.0) {" +                       // fine texture on the ground, fading out with distance
    "    float f = texture2D(uDetail, vW / 7.0).r - 0.5, m = texture2D(uDetail, vW / 63.0).g - 0.5;" +
    "    base *= 1.0 + uDetailK * (0.4 * f + 0.3 * m) * clamp(1.0 - length(vW) / 5000.0, 0.0, 1.0);" +
    "  }" +
    "  vec3 n = normalize(vN);" +
    "  float l = mix(1.0, 0.56 + 0.06 * n.y + 0.45 * max(dot(n, uLight), 0.0), uLit);" +   // sun, plus light from the sky above
    "  vec3 c = base * l * uTint.rgb;" +
    "  float a = uTint.a * mix(1.0, tx.a, uTexA);" +     // see-through pictures (the fence) use their own alpha
    "  gl_FragColor = vec4(mix(c, uFog, vFog * uTint.a * uFogK), a);" +
    "}";

  var gl = null, prog, U = {}, A = {}, M = {}, T = {}, glFailed = false;

  function initGL(canvas) {
    var opts = { antialias: true, stencil: true, alpha: true, premultipliedAlpha: false, preserveDrawingBuffer: true };
    gl = canvas.getContext("webgl", opts) || canvas.getContext("experimental-webgl", opts);
    if (!gl) return false;
    function sh(type, src) {
      var s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    }
    prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    ["aPos", "aNor", "aCol", "aUv"].forEach(function (n) { A[n] = gl.getAttribLocation(prog, n); gl.enableVertexAttribArray(A[n]); });
    ["uVP", "uM", "uCam", "uFogDist", "uDetO", "uDetail", "uDetailK", "uTex", "uUseTex", "uTexA", "uLit", "uTint", "uFog", "uLight", "uFogK"].forEach(function (n) {
      U[n] = gl.getUniformLocation(prog, n);
    });
    var L = [-0.35, 0.85, -0.4], ll = Math.sqrt(L[0] * L[0] + L[1] * L[1] + L[2] * L[2]);
    gl.uniform3f(U.uLight, L[0] / ll, L[1] / ll, L[2] / ll);
    gl.uniform3fv(U.uFog, FOG);
    gl.uniform1f(U.uFogDist, FOG_DIST);
    gl.uniform1i(U.uTex, 0);

    function mesh(b) {
      var buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(b.d), gl.STATIC_DRAW);
      return { buf: buf, count: b.d.length / 11 };
    }
    var fields = new Builder(); fields.grid(-FD, FD, -FD, FD, 40, 40, 0);
    var airport = new Builder(); airport.grid(AP.x0, AP.x1, AP.z0, AP.z1, 40, 20, 0);
    M.fields = mesh(fields); M.airport = mesh(airport);
    M.rwy = []; for (var ri = 0; ri < RWY_PARTS; ri++) M.rwy.push(mesh(runwayPartModel(ri)));
    M.stat = mesh(staticModel()); M.signs = mesh(signModel()); M.fence = mesh(fenceMeshModel()); M.reg = mesh(regDecalModel()); M.quarry = mesh(quarryModel());
    M.alpha = mesh(alphaModel()); M.cessna = mesh(cessnaModel());
    M.wingOnly = mesh(wingOnlyModel()); M.cabin = mesh(cabinModel());
    // Your Alpha's moving parts: the two flaperons and the two halves of the elevator.
    M.moving = [];
    [[AW, "wing"], [AT, "tail"]].forEach(function (f) {
      [-1, 1].forEach(function (sd) {
        var part = movingSurface(f[0], sd, hex("#dde2e7"));
        M.moving.push({ m: mesh(part.b), H: part, kind: f[1], sd: sd });
      });
    });
    M.blade = mesh(propBlade()); M.disc = mesh(propDisc());
    M.sky = mesh(skyModel());

    var aniso = gl.getExtension("EXT_texture_filter_anisotropic") ||
      gl.getExtension("WEBKIT_EXT_texture_filter_anisotropic") || gl.getExtension("MOZ_EXT_texture_filter_anisotropic");
    function texture(c, repeat) {
      var t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);   // repeat: power-of-two pictures only
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
      if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT,
        Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
      return t;
    }
    T.fields = texture(fieldsCanvas());
    T.airport = texture(airportCanvas());
    T.sign = texture(signCanvas());
    T.fence = texture(fenceCanvas(), true);
    T.reg = texture(regCanvas("")); T.regTail = "";
    T.rwy = []; for (ri = 0; ri < RWY_PARTS; ri++) T.rwy.push(texture(runwayCanvas(ri)));
    // The ground's fine texture lives on its own texture unit (1), so it can sit under any picture.
    gl.activeTexture(gl.TEXTURE1);
    T.detail = texture(detailCanvas(), true);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(U.uDetail, 1);
    T.sky = texture(skyCanvas());
    return true;
  }

  function draw(m, model, opts) {
    opts = opts || {};
    gl.bindBuffer(gl.ARRAY_BUFFER, m.buf);
    gl.vertexAttribPointer(A.aPos, 3, gl.FLOAT, false, 44, 0);
    gl.vertexAttribPointer(A.aNor, 3, gl.FLOAT, false, 44, 12);
    gl.vertexAttribPointer(A.aCol, 3, gl.FLOAT, false, 44, 24);
    gl.vertexAttribPointer(A.aUv, 2, gl.FLOAT, false, 44, 36);
    gl.uniformMatrix4fv(U.uM, false, model || IDENT);
    gl.uniform1f(U.uUseTex, opts.tex ? 1 : 0);
    gl.uniform1f(U.uTexA, opts.texAlpha ? 1 : 0);
    gl.uniform1f(U.uDetailK, opts.detail || 0);
    if (opts.tex) gl.bindTexture(gl.TEXTURE_2D, opts.tex);
    gl.uniform1f(U.uLit, opts.unlit ? 0 : 1);
    var t = opts.tint || [1, 1, 1, 1];
    gl.uniform4f(U.uTint, t[0], t[1], t[2], t[3]);
    gl.uniform1f(U.uFogK, opts.noFog ? 0 : 1);
    if (opts.fogDist) gl.uniform1f(U.uFogDist, opts.fogDist);
    gl.drawArrays(gl.TRIANGLES, 0, m.count);
    if (opts.fogDist) gl.uniform1f(U.uFogDist, FOG_DIST);
  }

  /* ---------------- the scene ---------------- */

  var el = null, canvas, labelsEl;
  var st = null;
  var raf = 0, lastT = 0;

  function setup() {
    el = document.getElementById("scene");
    if (!el) return false;
    el.innerHTML = '<div class="scene-box"><canvas class="scene-canvas" aria-hidden="true"></canvas>' +
      '<div class="scene-labels" aria-hidden="true"></div></div>';
    canvas = el.querySelector("canvas");
    labelsEl = el.querySelector(".scene-labels");
    try {
      if (!initGL(canvas)) glFailed = true;
    } catch (e) {
      glFailed = true;
      if (window.console) console.warn("Map: 3D view not available", e);
    }
    window.addEventListener("resize", function () { if (st && !el.hidden) { measure(); kick(); } });
    return true;
  }

  function measure() {
    var r = canvas.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.max(1, Math.round(r.width * dpr));
    canvas.height = Math.max(1, Math.round(r.height * dpr));
    st.cssW = r.width || 1; st.cssH = r.height || 1;
    st.aspect = st.cssW / st.cssH;
  }

  // Start a new flight. opts: { runway: {id, dir, hdg}, trafficAhead: "3000, 9000", at: "hold-short" }
  // Where things are for a runway choice: which end you take off from, which side the pattern
  // is on, where you hold short and where you turn off after landing.
  function runwaySetup(r, extend) {
    var hs = Math.cos((+r.hdg || 0) * Math.PI / 180) >= 0 ? 1 : -1;      // 1 = taking off to the north
    return { start: -hs * HALF, hs: hs, side: (r.dir === "left" ? -1 : 1) * hs, extend: extend || 0,
             hold: hs > 0 ? CONNECTORS[0] : CONNECTORS[6],      // Bravo 7 / Bravo 1, at the end you take off from
             exit: CONNECTORS[3],                               // Bravo 4, near midfield, on either runway
             exitAhead: CONNECTORS[3] - hs * 200 };             // on the runway, just before the turn onto Bravo 4
  }

  // Paint your airplane's tail number on the fin.
  function setTail(tail) {
    tail = String(tail || "");
    if (!gl || !T.reg || T.regTail === tail) return;
    gl.bindTexture(gl.TEXTURE_2D, T.reg);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, regCanvas(tail));
    gl.generateMipmap(gl.TEXTURE_2D);
    T.regTail = tail;
  }

  function start(opts) {
    if (!el && !setup()) return;
    if (glFailed) { hide(); return; }
    setTail(opts.tail);
    var r = opts.runway || {};
    var traffic = String(opts.trafficAhead || "").split(/[ ,]+/).map(Number).filter(function (n) { return n > 0; });
    // Following traffic: fly a longer downwind, so your final starts further out.
    var rw = runwaySetup(r, traffic.length ? EXTEND : 0), hs = rw.hs;

    st = { routes: {}, names: {}, queue: [], anim: null, ref: null,
           pos: { x: 0, y: 0, alt: 0, s: null, hdg: 0 }, att: null, cam: null, rwyTraffic: false };
    Object.keys(ROUTES).forEach(function (key) {
      var R = buildRoute(ROUTES[key], rw);
      st.routes[key] = R;
      Object.keys(R.named).forEach(function (n) { st.names[n] = { route: key, idx: R.named[n] }; });
    });
    var main = st.routes.main.samples;
    st.sTrafficFrom = main[st.routes.main.named["downwind"]].s;
    st.sTrafficTo = main[st.routes.main.named["clear"]].s;
    // From downwind until rolling out on final, the camera turns to keep the runway in view.
    st.sLookFrom = main[st.routes.main.named["downwind"]].s;
    st.sLookTo = main[st.routes.main.named["final"]].s;
    st.aim = main[st.routes.main.named["touchdown"]];
    // Traffic ahead, in feet along the pattern. They're given for the normal pattern; with the
    // longer downwind each one is that much further ahead too, so they're in the same spot when
    // Tower calls them, and have landed and cleared the runway by the time you're on short final.
    st.traffic = traffic.map(function (n) { return n + rw.extend; });
    var rt = buildRoute([{ u: 1300, v: 0 }, { u: 1400, v: 0 }], rw).samples[0];
    st.rwyPlane = { x: rt.x, y: rt.y, alt: 0, hdg: hs > 0 ? 0 : 180, pitch: 0 };

    labelsEl.innerHTML = st.traffic.concat([0]).map(function () { return '<div class="scene-tag">Traffic</div>'; }).join("") +
      LANDMARKS.map(function (m) { return '<div class="scene-tag landmark">' + m.name + '</div>'; }).join("");
    st.tags = [].slice.call(labelsEl.children, 0, st.traffic.length + 1);
    st.markTags = [].slice.call(labelsEl.children, st.traffic.length + 1);
    labelsEl.insertAdjacentHTML("beforeend", '<div class="scene-tag pov-mark"></div><div class="scene-cue"></div>');
    st.povTag = labelsEl.querySelector(".pov-mark");
    st.cueEl = labelsEl.querySelector(".scene-cue");
    // Landmark tags show on downwind (from the turn onto it until you've turned base), and only
    // in the pattern each one belongs to.
    st.sMarksFrom = main[st.routes.main.named["before-downwind"]].s;
    st.sMarksTo = main[st.routes.main.named["base"]].s;
    st.marksOn = LANDMARKS.map(function (m) { return String(r.id) === m.rwy && r.dir === m.dir; });

    el.hidden = false;
    document.body.classList.add("flying");
    measure();
    place(opts.at || "hold-short");
  }

  // The climb angle (deg) of the route just after a point: still climbing there, or levelled off?
  function slopeAfter(t) {
    var S = st.routes[t.route].samples, p = S[t.idx], n = S[t.idx + 1];
    return n ? Math.atan2(n.alt - p.alt, dist(p, n) || 1) * 180 / Math.PI : 0;
  }

  // Put the airplane at a point right away (no flying there), e.g. when you go back a step.
  function place(name) {
    closeMap(true);
    var t = st && el && !el.hidden && st.names[name];
    if (!t) return;
    st.queue = []; st.anim = null; st.look = null;
    var R = st.routes[t.route], p = R.samples[t.idx], n = R.samples[t.idx + 1],
      a = n ? p : R.samples[t.idx - 1] || p, b = n || p;           // at the end of a route, keep the last heading
    st.pos = { x: p.x, y: p.y, alt: p.alt, s: t.route === "main" ? p.s : null,
               hdg: Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI, climb: slopeAfter(t) };
    st.ref = t;
    st.rpm = st.pwrWant = p.pwr;
    st.flap = st.flapWant = FLAP_DEG[p.fl || 0];
    st.ail = st.elev = 0;
    st.propAng = st.propAng || 0;
    st.att = null;
    st.cam = null;
    kick();
  }

  // Fly to a point. Calls made while the airplane is still moving wait their turn.
  function go(name) {
    if (!st || !name || el.hidden) return;
    closeMap(false);
    if (!st.names[name]) { if (window.console) console.warn("Map: no point called " + name); return; }
    st.queue.push(name);
    if (!st.anim) next();
  }

  function next() {
    var name = st.queue.shift();
    if (!name) { st.anim = null; return; }
    var t = st.names[name], R = st.routes[t.route], target = R.samples[t.idx];
    var isMain = t.route === "main";
    var path, mapped = false;
    if (st.ref && st.ref.route === t.route && t.idx === st.ref.idx) return next();
    if (st.ref && st.ref.route === t.route && t.idx > st.ref.idx) {
      mapped = true;                                               // path[i] is route point ref.idx + i
      path = R.samples.slice(st.ref.idx, t.idx + 1).map(function (p) {
        return { x: p.x, y: p.y, alt: p.alt, s: isMain ? p.s : null };
      });
    } else {
      path = [{ x: st.pos.x, y: st.pos.y, alt: st.pos.alt, s: null },
              { x: target.x, y: target.y, alt: target.alt, s: isMain ? target.s : null }];
    }
    var dipped = mapped && R.samples === st.routes.main.samples && t.idx >= st.names["dip-ahead"].idx;
    if (dipped) path = dipSteps(path);                              // (only the move across the dip)
    var d = [0], e = [0];
    for (var i = 1; i < path.length; i++) {
      d.push(d[i - 1] + dist(path[i - 1], path[i]));
      // e: the same, but the stretch across the dip counts DIP_SLOW times over, so you creep through it
      var mx = (path[i - 1].x + path[i].x) / 2, mz = (path[i - 1].y + path[i].y) / 2;
      e.push(e[i - 1] + (d[i] - d[i - 1]) * (inDipZone(mx, mz) ? DIP_SLOW : 1));
    }
    var total = d[d.length - 1], eTotal = e[e.length - 1];
    var speed = (target.cam === "g" ? MOVE_SPEED.ground : MOVE_SPEED.air) * (SLOWER[name] || 1);   // feet per second (sped up)
    var dur = Math.max(1800, Math.min(dipped ? 12000 : 9000, 1000 * eTotal / speed));
    if (st.queue.length) dur /= 1 + st.queue.length;               // catching up after quick taps
    if (reduceMotion || total < 1) dur = 0;
    var wait = 0, lk = st.names[LOOK_BEFORE[name]];
    if (lk && !reduceMotion) {                                     // look first, then go
      var lp = st.routes[lk.route].samples[lk.idx];
      wait = LOOK_MS;
      st.look = { x: lp.x, y: lp.y, alt: lp.alt, until: performance.now() + wait };
    } else if (GLANCE_AT[name] && !reduceMotion) {                 // a landmark you turn over? look at it first
      LANDMARKS.forEach(function (m) {
        if (!wait && Math.sqrt(Math.pow(m.x - target.x, 2) + Math.pow(m.z - target.y, 2)) < 2000) {
          wait = LOOK_MS;
          st.look = { x: m.x, y: m.z, alt: 0, until: performance.now() + wait, down: true };
        }
      });
    }
    st.anim = { path: path, d: d, e: e, eTotal: eTotal, total: total, dur: dur, t0: performance.now() + wait, done: t, from: st.ref, mapped: mapped && !dipped };
    st.pwrWant = target.pwr;                                       // the throttle for this step
    st.flapWant = FLAP_DEG[target.fl || 0];                        // and the flaps
    kick();
  }

  // Go back to an earlier point (when you go back a step): the airplane slowly runs backward
  // along the way it came, nose still pointing ahead, like rewinding a video.
  function back(name) {
    closeMap(true);
    var t = st && el && !el.hidden && st.names[name];
    if (!t) return;
    st.queue = []; st.look = null;
    if (reduceMotion) return place(name);
    var R = st.routes[t.route], target = R.samples[t.idx], a = st.anim, refIdx = null, lead = [];
    if (a) {
      // Still flying to the last point: start from where the airplane is now.
      if (a.mapped && a.from && a.from.route === t.route) {
        refIdx = a.from.idx + (a.seg || 0);
        lead = [{ x: st.pos.x, y: st.pos.y, alt: st.pos.alt, s: st.pos.s }];
      }
    } else if (st.ref && st.ref.route === t.route) {
      refIdx = st.ref.idx;
    }
    if (refIdx === null || refIdx < t.idx) {                       // somewhere else: fly straight there
      st.anim = null; st.ref = null;
      return go(name);
    }
    var isMain = t.route === "main";
    var path = lead.concat(R.samples.slice(t.idx, refIdx + 1).reverse().map(function (p) {
      return { x: p.x, y: p.y, alt: p.alt, s: isMain ? p.s : null };
    }));
    var d = [0];
    for (var i = 1; i < path.length; i++) d.push(d[i - 1] + dist(path[i - 1], path[i]));
    var total = d[d.length - 1];
    var speed = target.cam === "g" ? MOVE_SPEED.ground : MOVE_SPEED.air;
    var dur = total < 1 ? 0 : Math.max(1800, Math.min(7000, 1100 * total / speed));
    st.anim = { path: path, d: d, total: total, dur: dur, t0: performance.now(), done: t, rev: true };
    st.pwrWant = target.pwr;
    st.flapWant = FLAP_DEG[target.fl || 0];
    kick();
  }

  // Your moving parts, each turned about its hinge: the flaperons droop together as flaps and
  // move opposite ways as ailerons (right one up to roll right); the elevator goes up to raise the nose.
  function movingParts(mat) {
    return M.moving.map(function (P) {
      var deg = P.kind === "wing" ? (st.flap || 0) - P.sd * (st.ail || 0) : (st.elev || 0);
      return { m: P.m, mat: mul(mat, hingeTurn(P.H, deg)) };
    });
  }

  function setRunwayTraffic(on) {
    if (!st) return;
    st.rwyTraffic = !!on;
    kick();
  }

  function hide() {
    closeMap(true);
    if (el) el.hidden = true;
    document.body.classList.remove("flying");
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    if (st) { st.queue = []; st.anim = null; }
  }

  function height() { return el && !el.hidden ? el.getBoundingClientRect().height : 0; }

  /* ---------------- each frame ---------------- */

  function kick() {
    if (!raf && el && !el.hidden && !glFailed) { lastT = performance.now(); raf = requestAnimationFrame(frame); }
  }

  function frame(now) {
    raf = 0;
    var dt = Math.min(200, now - lastT) / 1000;
    lastT = now;
    var pos = st.pos, a = st.anim, moving = false;

    if (a) {
      moving = true;
      var p = now < a.t0 ? 0 : a.dur ? Math.min(1, (now - a.t0) / a.dur) : 1;   // (waits while the camera looks)
      var ee = a.e || a.d, want = ease(p) * (a.e ? a.eTotal : a.total), i = 0;
      while (i < a.path.length - 2 && ee[i + 1] < want) i++;
      var A2 = a.path[i], B2 = a.path[i + 1] || A2, seg = a.d[i + 1] - a.d[i], eseg = ee[i + 1] - ee[i];
      var f = eseg > 0 ? (want - ee[i]) / eseg : 1;
      pos.x = lerp(A2.x, B2.x, f); pos.y = lerp(A2.y, B2.y, f); pos.alt = lerp(A2.alt, B2.alt, f);
      pos.s = A2.s !== null && B2.s !== null ? lerp(A2.s, B2.s, f) : null;
      a.seg = i;
      if (seg > 0.5) {
        var sg = a.rev ? -1 : 1;                                     // going back: nose still points ahead
        pos.hdg = Math.atan2(sg * (B2.y - A2.y), sg * (B2.x - A2.x)) * 180 / Math.PI;
        pos.climb = Math.atan2(sg * (B2.alt - A2.alt), seg) * 180 / Math.PI;
      }
      if (p >= 1) {
        var end = a.path[a.path.length - 1];
        pos.x = end.x; pos.y = end.y; pos.alt = end.alt; pos.s = end.s;
        st.ref = a.done;
        pos.climb = slopeAfter(a.done);                             // still climbing, or levelled off here?
        st.anim = null;
        next();
      }
    }

    // How the airplane sits: heading eases round the corners, banks into turns, pitches with the climb.
    var at = st.att, k = function (tau) { return reduceMotion ? 1 : 1 - Math.exp(-dt / tau); };
    if (!at) at = st.att = { hdg: pos.hdg, bank: 0, pitch: 0 };
    var prevH = at.hdg, prevBank = at.bank;
    at.hdg += angDiff(at.hdg, pos.hdg) * k(0.12);
    var turnRate = dt > 0 ? angDiff(prevH, at.hdg) / dt : 0;              // degrees per second
    var airborne = pos.alt > 8;
    if (a && a.rev) turnRate = -turnRate;                          // rewinding a turn: same bank as going forward
    at.bank += ((airborne ? clamp(turnRate * 0.9, -30, 30) : 0) - at.bank) * k(0.25);
    // Climbing: one steady nose-up attitude (Vy) all the way to the level-off, however steep the
    // path is drawn. Descending: the nose follows the glide path.
    var pitchWant = !airborne ? 0 : pos.climb > 0.5 ? CLIMB_PITCH : clamp(pos.climb * 0.6, -6, 0);
    at.pitch += (pitchWant - at.pitch) * k(0.3);
    // Controls: ailerons roll the airplane into and out of turns (and hold a little into the
    // bank); the elevator comes up to raise the nose (rotating, climbing, the flare).
    var bankRate = dt > 0 ? (at.bank - prevBank) / dt : 0;
    var ailWant = clamp(0.4 * bankRate + 0.15 * at.bank, -20, 20);
    var elevWant = clamp(-0.9 * Math.max(0, at.pitch) - 5 * (pitchWant - at.pitch), -22, 12);
    // Crossing the dip: the wheels drop in and climb out one at a time (nose, then each main wheel,
    // since you cross at an angle), so the airplane pitches and rocks; and the stick is forward.
    var dip = st.dip = !airborne ? dipPose(pos.x, pos.y, at.hdg) : null;
    if (dip) elevWant = 12;
    st.ail = (st.ail || 0) + (ailWant - (st.ail || 0)) * k(0.15);
    st.elev = (st.elev || 0) + (elevWant - (st.elev || 0)) * k(0.2);
    var controlsSettled = Math.abs(ailWant - st.ail) < 0.05 && Math.abs(elevWant - st.elev) < 0.05;

    // Camera: behind and 15 ft above the airplane, swinging round after it.
    // On downwind and base it turns (up to 75 degrees) toward the touchdown point,
    // so you see the runway past the airplane.
    var camWant = at.hdg;
    if (pos.s !== null && pos.s >= st.sLookFrom && pos.s < st.sLookTo) {
      var bearing = Math.atan2(st.aim.y - pos.y, st.aim.x - pos.x) * 180 / Math.PI;
      camWant = at.hdg + clamp(angDiff(at.hdg, bearing), -75, 75);
    }
    // Holding short: glance a little toward the runway sign beside the hold line, so it's in view.
    if (!moving && st.ref && st.ref === st.names["hold-short"]) {
      var hs = holdSignNear(pos);
      if (hs) camWant = at.hdg + clamp(GLANCE * angDiff(at.hdg, Math.atan2(hs[1] - pos.y, hs[0] - pos.x) * 180 / Math.PI), -GLANCE_MAX, GLANCE_MAX);
    }
    // Looking somewhere for a moment (like down final before taxiing onto the runway).
    var looking = st.look && now < st.look.until;
    if (looking) camWant = Math.atan2(st.look.y - pos.y, st.look.x - pos.x) * 180 / Math.PI;
    else st.look = null;
    // While looking, the camera also tilts up to where an airplane on final would be.
    var tiltWant = CAM_TILT;
    if (looking) {
      var up = Math.atan2(st.look.alt - (pos.alt + GEAR + CAM_UP), Math.sqrt(Math.pow(st.look.x - pos.x, 2) + Math.pow(st.look.y - pos.y, 2)));
      tiltWant = clamp(up * 180 / Math.PI + 2, st.look.down ? -45 : CAM_TILT, 20);   // (looking down at a landmark below)
    }
    var c = st.cam;
    if (!c) c = st.cam = { hdg: camWant, tilt: tiltWant };
    c.hdg += angDiff(c.hdg, camWant) * k(looking ? 0.45 : 0.7);
    c.tilt += (tiltWant - c.tilt) * k(looking ? 0.45 : 0.7);
    var settled = !moving && Math.abs(angDiff(c.hdg, camWant)) < 0.05 && Math.abs(tiltWant - c.tilt) < 0.05 && Math.abs(at.bank) < 0.05 &&
      Math.abs(angDiff(at.hdg, pos.hdg)) < 0.05;
    // Pilot's-eye view (POV_AT): in once you've stopped at one of those points, out when you go on.
    var povWant = 0;
    if (!moving && !looking && st.ref) {
      Object.keys(POV_AT).forEach(function (pk) {
        if (st.names[pk] && st.ref === st.names[pk]) {
          povWant = 1;
          if (st.povKey !== pk) {
            st.povKey = pk;      // the runway's on this side: 1 = right, -1 = left
            st.povSide = angDiff(at.hdg, Math.atan2(st.aim.y - pos.y, st.aim.x - pos.x) * 180 / Math.PI) >= 0 ? 1 : -1;
          }
        }
      });
    }
    st.pov = (st.pov || 0) + (povWant - (st.pov || 0)) * k(0.35);
    if (Math.abs(povWant - st.pov) < 0.003) st.pov = povWant;
    if (st.pov === 0) st.povKey = null;
    settled = settled && st.pov === povWant;

    // Engine: the RPM winds up or down toward the throttle setting, and the propeller turns.
    st.rpm += (st.pwrWant - st.rpm) * k(0.8);
    var spinning = st.rpm > 0.01;
    // The engine sound follows the same RPM (sound.js). Below 0.15 the engine has quit (windmilling or off).
    if (window.ChairFlyingSound) window.ChairFlyingSound.engine(st.rpm, st.pwrWant > 0.15);
    st.propAng =(st.propAng + (spinning ? (6 + 55 * st.rpm) * dt : 0)) % (Math.PI * 2);
    var engineSettled = Math.abs(st.pwrWant - st.rpm) < 0.002;
    // Flaps: move toward the setting at about 15 degrees a second.
    var fd = st.flapWant - st.flap;
    st.flap = Math.abs(fd) < 15 * dt ? st.flapWant : st.flap + (fd > 0 ? 15 : -15) * dt;
    if (st.flap !== st.flapWant || !controlsSettled) engineSettled = false;

    // Nothing else moving: the propeller alone only needs about 30 frames a second.
    if (settled && engineSettled && spinning && now - (st.lastDraw || 0) < 30) {
      raf = requestAnimationFrame(frame);
      return;
    }
    st.lastDraw = now;
    render(pos, at, c);
    if (moving || !settled || !engineSettled || spinning) raf = requestAnimationFrame(frame);
  }

  function render(pos, at, c) {
    var W = canvas.width, H = canvas.height;
    gl.viewport(0, 0, W, H);
    gl.clearColor(0, 0, 0, 0);
    gl.clearStencil(0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);

    var py = pos.alt + GEAR;
    var ch = c.hdg * Math.PI / 180, fx = Math.cos(ch), fz = Math.sin(ch);
    var eye = [pos.x - fx * CAM_BACK, py + CAM_UP, pos.y - fz * CAM_BACK];
    var look = [pos.x + fx * 80, eye[1] + Math.tan(c.tilt * Math.PI / 180) * (CAM_BACK + 80), pos.y + fz * 80];   // tilted by c.tilt
    // The pilot's-eye view: the camera glides from behind the airplane into the left seat.
    var pe = st.povKey ? st.pov : 0, inCab = pe > 0.85;
    if (pe > 0) {
      var P = POV_AT[st.povKey], Mp = placeMatrix(pos.x, py, pos.y, at.hdg, at.pitch, at.bank), q = PILOT_EYE;
      var ep = [Mp[0] * q[0] + Mp[4] * q[1] + Mp[8] * q[2] + Mp[12], Mp[1] * q[0] + Mp[5] * q[1] + Mp[9] * q[2] + Mp[13],
                Mp[2] * q[0] + Mp[6] * q[1] + Mp[10] * q[2] + Mp[14]];
      var yaw = (at.hdg + st.povSide * P.look) * Math.PI / 180, dn = P.down * Math.PI / 180;
      var lp = [ep[0] + Math.cos(yaw) * Math.cos(dn) * 100, ep[1] - Math.sin(dn) * 100, ep[2] + Math.sin(yaw) * Math.cos(dn) * 100];
      var e = pe * pe * (3 - 2 * pe);
      for (var ii = 0; ii < 3; ii++) { eye[ii] = lerp(eye[ii], ep[ii], e); look[ii] = lerp(look[ii], lp[ii], e); }
    }
    // About 70 degrees across, whatever the shape of the box.
    var fovy = clamp(2 * Math.atan(Math.tan(35 * Math.PI / 180) / st.aspect), 35 * Math.PI / 180, 62 * Math.PI / 180);
    var VP = mul(perspective(fovy, st.aspect, inCab ? 0.25 : 2, 90000), lookAt(eye, look, [0, 1, 0]));
    gl.uniformMatrix4fv(U.uVP, false, VP);
    gl.uniform3f(U.uCam, eye[0], eye[1], eye[2]);
    gl.uniform2f(U.uDetO, Math.floor(eye[0] / 630) * 630, Math.floor(eye[2] / 630) * 630);   // keeps the ground texture's numbers small

    // The sky dome (moves with the camera, so it always looks far away), then the ground:
    // flat pictures, drawn under everything.
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    draw(M.sky, new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, eye[0], 0, eye[2], 1]), { tex: T.sky, unlit: true, noFog: true });
    draw(M.fields, null, { tex: T.fields, unlit: true, detail: 1.1 });
    draw(M.airport, null, { tex: T.airport, unlit: true, detail: 1.1 });
    M.rwy.forEach(function (m, i) { draw(m, null, { tex: T.rwy[i], unlit: true, detail: 0.7 }); });

    // Planes to draw: you, traffic ahead, and the one on the runway in a go-around.
    var dip = st.dip;
    var planes = [{ m: M.alpha, x: pos.x, y: pos.y, alt: pos.alt + (dip ? dip.alt : 0), hdg: at.hdg,
                    pitch: at.pitch + (dip ? dip.pitch : 0), bank: at.bank + (dip ? dip.bank : 0), me: true }];
    var main = st.routes.main.samples;
    st.traffic.forEach(function (off) {
      // (Hidden while the go-around's airplane sits on the runway: that one is the traffic then.)
      var s = pos.s === null ? -1 : pos.s + off;
      var tp = !st.rwyTraffic && pos.s !== null && pos.s >= st.sTrafficFrom && s <= st.sTrafficTo ? atS(main, s) : null;
      planes.push(tp ? { m: M.cessna, x: tp.x, y: tp.y, alt: tp.alt, hdg: tp.hdg, pitch: tp.pitch, bank: 0 } : null);
    });
    var rp = st.rwyPlane;
    planes.push(st.rwyTraffic ? { m: M.cessna, x: rp.x, y: rp.y, alt: 0, hdg: rp.hdg, pitch: 0, bank: 0 } : null);
    planes.forEach(function (pl) {
      if (pl) pl.mat = placeMatrix(pl.x, pl.alt + GEAR, pl.y, pl.hdg, pl.pitch, pl.bank);
    });

    // Shadows (each pixel darkened once).
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.STENCIL_TEST);
    gl.stencilFunc(gl.EQUAL, 0, 0xff);
    gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR);
    planes.forEach(function (pl) {
      if (!pl) return;
      var fade = clamp(1 - pl.alt / 1200, 0, 1);
      if (fade > 0) draw(pl.m, mul(FLATTEN, pl.mat), { unlit: true, tint: [0, 0, 0, 0.3 * fade] });
      if (fade > 0 && pl.me) movingParts(pl.mat).forEach(function (q) { draw(q.m, mul(FLATTEN, q.mat), { unlit: true, tint: [0, 0, 0, 0.3 * fade] }); });
    });
    gl.disable(gl.STENCIL_TEST);
    gl.disable(gl.BLEND);

    // Buildings, trees, signs, airplanes.
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    draw(M.stat, null);
    draw(M.quarry, null, { fogDist: QUARRY_FOG });
    draw(M.signs, null, { tex: T.sign, unlit: true });
    planes.forEach(function (pl) {
      if (!pl) return;
      if (pl.me && inCab) { draw(M.wingOnly, pl.mat); draw(M.cabin, pl.mat); }
      else draw(pl.m, pl.mat);
    });
    movingParts(planes[0].mat).forEach(function (q) { draw(q.m, q.mat); });

    // The chain-link fence: see-through wire, blended over what's behind it (the screen's own
    // alpha is left alone, so the page never shows through).
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
    gl.depthMask(false);
    draw(M.fence, null, { tex: T.fence, texAlpha: true, tint: [0.92, 0.92, 0.92, 1] });
    if (!inCab) draw(M.reg, planes[0].mat, { tex: T.reg, texAlpha: true });      // your tail number
    gl.depthMask(true);
    gl.disable(gl.BLEND);

    // Your propeller: a solid blade at low RPM; at high RPM mostly a see-through blur disc.
    var me = planes[0].mat, blur = clamp((st.rpm - 0.15) / 0.55, 0, 1);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    if (blur > 0) draw(M.disc, mul(me, hubSpin(0)), { unlit: true, tint: [1, 1, 1, 0.15 + 0.3 * blur] });
    draw(M.blade, mul(me, hubSpin(st.propAng)), { tint: [1, 1, 1, 1 - 0.75 * blur] });
    gl.depthMask(true);
    gl.disable(gl.BLEND);

    // "Traffic" tags over the other airplanes, since they're tiny when far away.
    function pin(tag, x, y, z) {
      var show = false;
      if (tag && x !== null) {
        var v = [x, y, z, 1], o = [0, 0, 0, 0];
        for (var r = 0; r < 4; r++) o[r] = VP[r] * v[0] + VP[4 + r] * v[1] + VP[8 + r] * v[2] + VP[12 + r];
        if (o[3] > 0) {
          var sx = (o[0] / o[3] * 0.5 + 0.5) * st.cssW, sy = (1 - (o[1] / o[3] * 0.5 + 0.5)) * st.cssH;
          if (sx > -40 && sx < st.cssW + 40 && sy > -20 && sy < st.cssH + 20) {
            show = true;
            tag.style.transform = "translate(" + Math.round(sx) + "px," + Math.round(sy) + "px)";
          }
        }
      }
      if (tag) tag.style.display = show ? "" : "none";
    }
    planes.slice(1).forEach(function (pl, n) {
      pin(st.tags[n], pl ? pl.x : null, pl ? pl.alt + GEAR + 8 : 0, pl ? pl.y : 0);
    });
    // The landmarks, while you're flying the pattern.
    var inPattern = pos.s !== null && pos.s >= st.sMarksFrom && pos.s < st.sMarksTo;
    LANDMARKS.forEach(function (m, n) { pin(st.markTags[n], inPattern && st.marksOn[n] ? m.x : null, m.y, m.z); });
    // The pilot's-eye view: its line at the top, and a tag on the runway or the touchdown point.
    var cueOn = pe > 0.6, Pc = cueOn ? POV_AT[st.povKey] : null;
    if (st.cueEl.textContent !== (Pc ? Pc.cue : st.cueEl.textContent)) st.cueEl.textContent = Pc.cue;
    st.cueEl.classList.toggle("on", cueOn);
    if (Pc && st.povTag.textContent !== Pc.tag) st.povTag.textContent = Pc.tag;
    var mk = !Pc ? null : Pc.mark === "touchdown" ? [st.aim.x, st.aim.y] : [clamp(pos.x, -HALF, HALF), 0];
    pin(st.povTag, mk ? mk[0] : null, 0, mk ? mk[1] : 0);
  }

  /* ---------------- airport diagram (flat, from above) ---------------- */
  // A drawing like the FAA airport diagram, north up, for the briefing: "pattern" = the traffic
  // pattern for the runway you picked, "taxi" = the airport close up, with the way you roll out,
  // turn off and taxi back to the hangars. Made from the same data as the 3D view, so the two match.
  // Returns an <svg> as text (no WebGL needed).
  var DIAG = { pave: "#c3c6c9", bldg: "#26292c", rwy: "#151515", ink: "#15191d", route: "#d1261c",
               pattern: "#1463c4", note: "#3d4750", font: "system-ui,-apple-system,'Segoe UI',Roboto,sans-serif" };

  // which = "pattern", "taxi", or "live" (the taxi map that plays in the 3D view: zoomed in on
  // the way back to the hangars, shaped to fit `aspect` = width / height, see taxiMap()).
  function diagram(r, which, aspect) {
    r = r || {};
    var rw = runwaySetup(r, 0), R = buildRoute(ROUTES.main, rw), S = R.samples, N = R.named;
    var live = which === "live", taxi = which === "taxi" || live, out = [];
    function X(p) { return Math.round(p.y); }            // drawing across = east
    function Yd(p) { return Math.round(-p.x); }          // drawing down = south
    function pt(p) { return X(p) + "," + Yd(p); }
    function line(pts, col, w, dash, extra) {
      out.push('<polyline points="' + pts.map(pt).join(" ") + '" fill="none" stroke="' + col + '" stroke-width="' + w +
        '" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"' +
        (dash ? ' stroke-dasharray="' + dash + '"' : '') + (extra || '') + '/>');
    }
    function samplesBetween(a, b) { return S.slice(N[a], N[b] + 1); }

    // What's in the picture
    var air = samplesBetween("liftoff", "touchdown"), box, backPts = S.slice(N["exit"]);
    if (live) {
      box = { x0: 1e9, x1: -1e9, y0: 1e9, y1: 250 };
      backPts.forEach(function (p) {
        box.x0 = Math.min(box.x0, p.x); box.x1 = Math.max(box.x1, p.x);
        box.y0 = Math.min(box.y0, p.y); box.y1 = Math.max(box.y1, p.y);
      });
      // (extra room at the bottom for the caption, and at the top for the title)
      box.x0 -= 1000; box.x1 += 560; box.y0 -= 380;
      // Widen or heighten it to the shape of the view, so it fills it
      var bwid = box.y1 - box.y0, bhgt = box.x1 - box.x0, A = aspect || 1.3;
      if (bwid / bhgt < A) { var ex = (bhgt * A - bwid) / 2; box.y0 -= ex; box.y1 += ex; }
      else { var ey = (bwid / A - bhgt) / 2; box.x0 -= ey; box.x1 += ey; }
    } else if (taxi) box = { x0: -3800, x1: 3800, y0: -2300, y1: 1500 };
    else {
      box = { x0: -HALF, x1: HALF, y0: -200, y1: 200 };
      air.forEach(function (p) {
        box.x0 = Math.min(box.x0, p.x); box.x1 = Math.max(box.x1, p.x);
        box.y0 = Math.min(box.y0, p.y); box.y1 = Math.max(box.y1, p.y);
      });
      // Room round the sides for the leg names and the airport (it reaches 2,300 ft west)
      box.x0 -= 1100; box.x1 += 1500; box.y0 -= 2600; box.y1 += 2600;
    }
    var W = box.y1 - box.y0, H = box.x1 - box.x0, fs = Math.round(W / (live ? 19 : taxi ? 24 : 22)), sw = Math.round(fs * 0.28);
    function text(p, s, opt) {
      opt = opt || {};
      out.push('<text' + (opt.id ? ' id="' + opt.id + '"' : '') + ' x="' + Math.round(p.y + (opt.dx || 0)) + '" y="' + Math.round(-p.x + (opt.dy || 0)) + '"' +
        ' font-size="' + Math.round(fs * (opt.size || 1)) + '" font-weight="' + (opt.weight || 700) + '"' +
        ' text-anchor="' + (opt.anchor || "middle") + '" dominant-baseline="middle" fill="' + (opt.col || DIAG.ink) + '"' +
        (opt.rot ? ' transform="rotate(' + opt.rot + ' ' + Math.round(p.y + (opt.dx || 0)) + ' ' + Math.round(-p.x + (opt.dy || 0)) + ')"' : '') +
        ' stroke="#fff" stroke-width="' + sw + '" paint-order="stroke" stroke-linejoin="round">' + s + '</text>');
    }
    // Arrowheads along a line, pointing the way you go
    function arrows(pts, col, every, size) {
      var run = every * 0.5;
      for (var i = 1; i < pts.length; i++) {
        var a = pts[i - 1], b = pts[i], d = dist(a, b);
        run += d;
        if (run < every || d < 1) continue;
        run = 0;
        var ux = (b.y - a.y) / d, uy = -(b.x - a.x) / d, cx = b.y, cy = -b.x;
        out.push('<path d="M' + Math.round(cx + ux * size) + ',' + Math.round(cy + uy * size) +
          ' L' + Math.round(cx - ux * size * 0.7 - uy * size * 0.7) + ',' + Math.round(cy - uy * size * 0.7 + ux * size * 0.7) +
          ' L' + Math.round(cx - ux * size * 0.7 + uy * size * 0.7) + ',' + Math.round(cy - uy * size * 0.7 - ux * size * 0.7) + 'Z" fill="' + col + '"/>');
      }
    }

    out.push('<rect x="' + box.y0 + '" y="' + (-box.x1) + '" width="' + W + '" height="' + H + '" fill="#fff"/>');
    // Pavement in grey; the small plain blocks the FAA diagram draws are buildings, in black.
    var pave = [], bldg = [];
    PAVEMENT.forEach(function (grp) {
      var rings = grp[1], q = rings[0], n = q.length / 2;
      if (q[0] === q[q.length - 2] && q[1] === q[q.length - 1]) n--;
      if (n < 4) return;
      var area = 0;
      for (var i = 0; i < n; i++) { var j = (i + 1) % n; area += q[2 * i] * q[2 * j + 1] - q[2 * j] * q[2 * i + 1]; }
      var d = rings.map(function (ring) {
        var s2 = "";
        for (var k = 0; k < ring.length; k += 2) s2 += (k ? "L" : "M") + Math.round(ring[k + 1]) + "," + Math.round(-ring[k]);
        return s2 + "Z";
      }).join("");
      (n === 4 && Math.abs(area / 2) < 250000 ? bldg : pave).push(d);
    });
    out.push('<path d="' + pave.join("") + '" fill="' + DIAG.pave + '" fill-rule="evenodd"/>');
    out.push('<path d="' + bldg.join("") + '" fill="' + DIAG.bldg + '"/>');
    // The runway, its numbers at each end
    out.push('<rect x="-75" y="' + (-HALF) + '" width="150" height="' + RWY_LEN + '" fill="' + DIAG.rwy + '"/>');
    // (in the pattern view, beside the runway on the side away from the pattern line)
    var numOff = taxi ? 190 : fs * 0.2, numSide = taxi ? 0 : -(rw.side > 0 ? 1 : -1) * fs * 0.9;
    text({ x: -HALF - numOff, y: numSide }, "36", { size: taxi ? 1.05 : 0.8 });
    text({ x: HALF + numOff, y: numSide }, "18", { size: taxi ? 1.05 : 0.8 });

    if (live) {
      // Names of the taxiways you use (each lights up as you reach it)
      text({ x: (rw.exit + B3_X) / 2, y: TAXI_Y }, "B", { size: 0.9, dx: fs * 0.8, id: "tm-B" });
      text({ x: B3_X, y: (TAXI_Y + ALPHA_Y) / 2 }, "B3", { size: 0.8, dy: -fs * 0.85, id: "tm-B3" });
      text({ x: (B3_X + HANGAR_ROW_X) / 2, y: ALPHA_Y }, "A", { size: 0.9, dx: -fs * 0.8, id: "tm-A" });
      text({ x: rw.exit, y: -300 }, "B4", { size: 0.8, dy: fs * 0.9, id: "tm-B4" });
      text({ x: 90, y: -1110 }, "T-hangars", { size: 0.62, dy: fs * 0.75, id: "tm-H" });
      out.push('<line x1="' + DIP.y + '" y1="' + (-DIP.x0) + '" x2="' + DIP.y + '" y2="' + (-DIP.x1) + '" stroke="#7a6a4f" stroke-width="' +
        Math.round(fs * 0.35) + '" stroke-dasharray="' + Math.round(fs * 0.5) + ' ' + Math.round(fs * 0.3) + '"/>');
      text({ x: DIP.x0, y: DIP.y }, "Dip", { size: 0.6, dy: fs * 0.7, id: "tm-dip" });
      text({ x: (box.x0 + box.x1) / 2, y: 75 }, "RUNWAY 18-36", { size: 0.6, rot: -90, dx: fs * 0.75, weight: 600 });
      // The route: faint first, then drawn in over it (the page animates it), and you
      var rpts = backPts.map(pt).join(" "), rw2 = Math.round(fs * 0.3);
      out.push('<polyline id="tm-plan" points="' + rpts + '" fill="none" stroke="' + DIAG.route + '" stroke-opacity=".2" stroke-width="' + rw2 +
        '" stroke-linejoin="round" stroke-linecap="round"/>');
      out.push('<polyline id="tm-route" points="' + rpts + '" fill="none" stroke="' + DIAG.route + '" stroke-width="' + rw2 +
        '" stroke-linejoin="round" stroke-linecap="round"/>');
      var k = (fs * 0.075).toFixed(2);
      out.push('<g id="tm-me"><circle class="tm-pulse" r="' + Math.round(fs * 1.1) + '" fill="' + DIAG.pattern + '" fill-opacity=".3"/>' +
        '<path transform="scale(' + k + ')" fill="' + DIAG.pattern + '" stroke="#fff" stroke-width="1.6" stroke-linejoin="round" d="' +
        'M0,-10 L1.8,-4 L1.8,-1.5 L10,1.5 L10,3.5 L1.8,2.2 L1.3,7 L4.2,8.8 L4.2,10.4 L0,9.6 L-4.2,10.4 L-4.2,8.8 L-1.3,7 L-1.8,2.2 L-10,3.5 L-10,1.5 L-1.8,-1.5 L-1.8,-4 Z"/></g>');
    } else if (taxi) {
      // Taxiway names
      [[2300, ALPHA_Y], [-1900, -745]].forEach(function (a) { text({ x: a[0], y: a[1] }, "A", { size: 0.9, dx: -fs * 0.9 }); });
      [[2300, TAXI_Y], [-1900, TAXI_Y]].forEach(function (a) { text({ x: a[0], y: a[1] }, "B", { size: 0.9, dx: fs * 0.1 }); });
      text({ x: -2400, y: CHARLIE_Y }, "C", { size: 0.9, dx: fs * 0.8 });
      ["B7", "B6", "B5", "B4", "B3", "B2", "B1"].forEach(function (nm, i) {
        text({ x: CONNECTORS[i], y: -290 }, nm, { size: 0.62, dy: i === 6 ? fs * 0.75 : -fs * 0.62, col: nm === "B4" || nm === "B3" ? DIAG.route : DIAG.ink });
      });
      text({ x: 1900, y: 250 }, "7002 × 150", { size: 0.62, rot: -90, weight: 600 });
      text({ x: 750, y: -1700 }, "HANGARS", { size: 0.62 });
      text({ x: 27, y: -990 }, "TWR", { size: 0.55, dx: fs * 1.3, dy: fs * 0.3 });
      // Landing roll (dashed) and the taxi back (solid), with an arrowhead at the end
      var roll = samplesBetween("touchdown", "exit"), back = S.slice(N["exit"]);
      line(roll, DIAG.route, 3, "7 6");
      line(back, DIAG.route, 4.5);
      arrows(roll, DIAG.route, 1600, fs * 0.55);
      arrows(back.slice(0, -4), DIAG.route, 900, fs * 0.55);
      var end = back[back.length - 1], pre = back[back.length - 3];
      arrows([pre, end], DIAG.route, 1, fs * 0.7);
      out.push('<circle cx="' + X(S[N["touchdown"]]) + '" cy="' + Yd(S[N["touchdown"]]) + '" r="' + Math.round(fs * 0.32) + '" fill="' + DIAG.route + '"/>');
      text(S[N["touchdown"]], "Touchdown", { size: 0.7, anchor: "start", dx: fs * 0.6, col: DIAG.route });
      text({ x: CONNECTORS[3], y: -280 }, "Exit at B4", { size: 0.75, anchor: "start", dx: fs * 0.6 + 280, dy: fs * 0.8, col: DIAG.route });
      text(end, "North hangars", { size: 0.75, anchor: "end", dx: -fs * 0.5, dy: fs * 1.5, col: DIAG.route });
      // Hold short point for takeoff
      var hs0 = S[N["hold-short"]];
      out.push('<circle cx="' + X(hs0) + '" cy="' + Yd(hs0) + '" r="' + Math.round(fs * 0.3) + '" fill="#1d7a3e"/>');
      text(hs0, "Hold short", { size: 0.62, anchor: "end", dx: -fs * 0.5, dy: rw.hs > 0 ? fs * 0.2 : -fs * 0.2, col: "#1d7a3e" });
    } else {
      var cx = (box.x0 + box.x1) / 2, cy = (box.y0 + box.y1) / 2;
      // This pattern's landmark, if it has one
      LANDMARKS.forEach(function (m) {
        if (String(r.id) !== m.rwy || r.dir !== m.dir) return;
        if (m.x > box.x1) {
          var tx = clamp(m.z, box.y0 + fs * 2, box.y1 - fs * 2), ty = box.x1 - fs * 0.9;
          arrows([{ x: ty - fs * 1.5, y: tx }, { x: ty - fs * 0.2, y: tx }], "#7a5a2a", 1, fs * 0.55);
          out.push('<line x1="' + Math.round(tx) + '" y1="' + Math.round(-(ty - fs * 3.2)) + '" x2="' + Math.round(tx) + '" y2="' + Math.round(-(ty - fs * 0.6)) +
            '" stroke="#7a5a2a" stroke-width="2.5" vector-effect="non-scaling-stroke"/>');
          var qa = tx > cy ? "start" : "end", qd = tx > cy ? fs * 0.5 : -fs * 0.5;
          text({ x: ty - fs * 1.2, y: tx }, m.name, { size: 0.62, anchor: qa, dx: qd, col: "#7a5a2a" });
          text({ x: ty - fs * 2.05, y: tx }, "4 NM north:", { size: 0.58, weight: 500, anchor: qa, dx: qd, col: "#7a5a2a" });
          text({ x: ty - fs * 2.85, y: tx }, "nose on it", { size: 0.58, weight: 500, anchor: qa, dx: qd, col: "#7a5a2a" });
          text({ x: ty - fs * 3.65, y: tx }, "for 359°", { size: 0.58, weight: 500, anchor: qa, dx: qd, col: "#7a5a2a" });
        } else {
          out.push('<rect x="' + Math.round(m.z - 360) + '" y="' + Math.round(-m.x - 620) + '" width="720" height="1240" rx="40" fill="#b08f63"/>');
          var la = m.z < cy ? "end" : "start", ld = (m.z < cy ? -1 : 1) * (360 + fs * 0.3);
          m.name.split(" ").forEach(function (w, i, all) {
            text({ x: m.x, y: m.z }, w, { size: 0.62, anchor: la, dx: ld, dy: (i - (all.length - 1) / 2) * fs * 0.8, col: "#6b4f2a" });
          });
        }
      });
      // The pattern, with arrows the way you fly it
      line(air, DIAG.pattern, 3.5);
      arrows(air, DIAG.pattern, 2600, fs * 0.6);
      // Leg names outside the rectangle, notes inside it
      function leg(name, s, k) {
        var p = S[N[name]], ox = p.x - cx, oy = p.y - cy, side = Math.abs(oy) > 600 ? (oy > 0 ? 1 : -1) : 0;
        if (side) text(p, s, { anchor: side > 0 ? "start" : "end", dx: side * fs * 0.7, size: k || 1 });
        else text(p, s, { dy: (ox > 0 ? -1 : 1) * fs * 1.1, size: k || 1 });
      }
      leg("vy", "Upwind"); leg("crosswind-climb", "Crosswind"); leg("midfield", "Downwind");
      leg("base-65", "Base"); leg("final-55", "Final");
      // A dot and a two-line note, on the inside of the leg it's on.
      function note(name, s) {
        var p = S[N[name]], lines = s.split("|"), inward = p.y > cy ? -1 : 1;
        var onEnd = Math.min(Math.abs(p.x - box.x0), Math.abs(p.x - box.x1)) < Math.min(Math.abs(p.y - box.y0), Math.abs(p.y - box.y1));
        out.push('<circle cx="' + X(p) + '" cy="' + Yd(p) + '" r="' + Math.round(fs * 0.28) + '" fill="' + DIAG.pattern + '"/>');
        lines.forEach(function (ln, i) {
          var o = { anchor: inward > 0 ? "start" : "end", size: 0.62, weight: i ? 500 : 700, col: DIAG.note };
          if (onEnd) {                     // a leg across the top or bottom: the note goes in toward the middle
            var down = p.x > cx ? 1 : -1, row = down > 0 ? i : lines.length - 1 - i;
            o.dx = inward * fs * 0.2; o.dy = down * fs * (1 + row * 0.85);
          } else { o.dx = inward * fs * 0.6; o.dy = (i - 0.3) * fs * 0.85; }
          text(p, ln, o);
        });
      }
      note("crosswind", "Turn crosswind|past the runway end, 1,300 ft+");
      note("abeam", "Abeam the numbers|power back, start down");
      note("base-key", "Turn base|touchdown 45° behind the wing");
      // Pattern altitude, in the middle of the pattern
      var mid = { x: (S[N["midfield"]].x + S[N["crosswind"]].x) / 2, y: rw.side * 2000 };
      text(mid, "Pattern altitude", { size: 0.62, weight: 600, dy: -fs * 0.45, col: DIAG.note });
      text(mid, "1,600 ft MSL", { size: 0.62, weight: 600, dy: fs * 0.45, col: DIAG.note });
    }
    // North arrow, in the top corner away from the pattern
    var nx = live ? box.y0 + fs * 1.2 : !taxi && rw.side < 0 ? box.y1 - fs * 1.2 : taxi ? box.y1 - fs * 1.2 : box.y0 + fs * 1.2,
      ny = -box.x1 + fs * (live ? 3.2 : 1.4);
    out.push('<path d="M' + Math.round(nx) + ',' + Math.round(ny - fs * 0.9) + ' L' + Math.round(nx + fs * 0.45) + ',' + Math.round(ny + fs * 0.6) +
      ' L' + Math.round(nx) + ',' + Math.round(ny + fs * 0.25) + ' L' + Math.round(nx - fs * 0.45) + ',' + Math.round(ny + fs * 0.6) + 'Z" fill="' + DIAG.ink + '"/>');
    out.push('<text x="' + Math.round(nx) + '" y="' + Math.round(ny + fs * 1.45) + '" font-size="' + Math.round(fs * 0.7) + '" font-weight="700" text-anchor="middle" fill="' + DIAG.ink + '">N</text>');

    return '<svg class="airport-diagram" viewBox="' + box.y0 + ' ' + (-box.x1) + ' ' + W + ' ' + H + '" xmlns="http://www.w3.org/2000/svg"' +
      ' font-family="' + DIAG.font + '" role="img" aria-label="' +
      (live ? "Taxi map: from Bravo 4 via Bravo, Bravo 3 and Alpha to the north hangars"
       : taxi ? "Airport diagram: landing roll, exit at Bravo 4 and taxi via Bravo, Bravo 3 and Alpha to the north hangars"
            : "Traffic pattern for runway " + (r.id || "") + ", " + (r.dir || "") + " traffic") + '">' + out.join("") + '</svg>';
  }

  /* ---------------- the taxi map (plays in the 3D view) ---------------- */
  // Once you've read back Ground's taxi clearance, the 3D view fades into a map from above: where
  // you are (clear of the runway at Bravo 4), the route drawn in, then your airplane moving along
  // it, with each turn named as you reach it. Then it fades back to the 3D view. It takes about
  // 24 seconds; "Back to 3D" (or tapping your next step) ends it early.
  var MAP = null, MAP_FADE = 900;
  function taxiMap(r) {
    if (!el || el.hidden || glFailed) return;
    closeMap(true);
    r = r || {};
    var box = el.querySelector(".scene-box"), bw = box.clientWidth, bh = box.clientHeight;
    var rw = runwaySetup(r, 0), R = buildRoute(ROUTES.main, rw), back = R.samples.slice(R.named["exit"]);
    var div = document.createElement("div");
    div.className = "scene-map";
    div.innerHTML = diagram(r, "live", bw / Math.max(1, bh)) +
      '<div class="tm-title">Taxi to the north hangars</div><div class="tm-cap" aria-live="polite"></div>' +
      '<button class="tm-skip" type="button">Back to 3D ›</button>';
    box.appendChild(div);
    var M = MAP = { div: div, timers: [], raf: 0 };
    var cap = div.querySelector(".tm-cap"), me = div.querySelector("#tm-me"), route = div.querySelector("#tm-route");
    div.querySelector(".tm-skip").onclick = function () { closeMap(false); };
    function later(ms, fn) { M.timers.push(setTimeout(fn, ms)); }
    function say(t) {
      cap.classList.remove("on");
      later(200, function () { cap.textContent = t; cap.classList.add("on"); });
    }
    function light(id) {
      Array.prototype.forEach.call(div.querySelectorAll(".tm-on"), function (e) { e.classList.remove("tm-on"); });
      var e = id && div.querySelector("#" + id);
      if (e) e.classList.add("tm-on");
    }
    // Where you are s feet along the route, and which way you're pointing (on the map: up = north)
    var s0 = back[0].s, L = back[back.length - 1].s - s0;
    function put(s) {
      var i = 1;
      while (i < back.length - 1 && back[i].s < s) i++;
      var a = back[i - 1], b = back[i], f = clamp((s - a.s) / ((b.s - a.s) || 1), 0, 1);
      // (some route points sit on the same spot, so point the nose at the next one that moves)
      var j = i;
      while (j < back.length - 1 && Math.abs(back[j].x - a.x) + Math.abs(back[j].y - a.y) < 1) j++;
      var ang = Math.atan2(-(back[j].x - a.x), back[j].y - a.y) * 180 / Math.PI + 90;
      me.setAttribute("transform", "translate(" + lerp(a.y, b.y, f).toFixed(1) + " " + (-lerp(a.x, b.x, f)).toFixed(1) + ") rotate(" + ang.toFixed(1) + ")");
    }
    put(s0);
    route.style.strokeDasharray = L + " " + L;
    route.style.strokeDashoffset = L;
    // The turns, and how far along the route each one ends
    var turns = [[rw.exit, TAXI_Y, "Straight ahead onto Bravo", "tm-B4"],
                 [B3_X, TAXI_Y, "Right turn: north on Bravo", "tm-B"],
                 [B3_X - 10, ALPHA_Y, "Left turn onto Bravo 3", "tm-B3"],
                 [585, ALPHA_Y, "Left turn: south on Alpha", "tm-A"],
                 [DIP.x0 + 110, DIP.y, "Right turn, part way: about 30\u00b0 to the dip. Slow down", "tm-dip"],
                 [null, null, "Across the dip, stick forward, then into the T-hangar row", "tm-H"]];
    var ends = turns.map(function (w) {
      if (w[0] === null) return s0 + L;
      var best = s0, bd = 1e18;
      back.forEach(function (p) { var d = (p.x - w[0]) * (p.x - w[0]) + (p.y - w[1]) * (p.y - w[1]); if (d < bd) { bd = d; best = p.s; } });
      return best;
    });
    // How far along the map's clock each point is: the short legs (Bravo 3, Alpha, the turn toward
    // the T-hangars, the dip) go slower, so each caption stays up long enough to read.
    var SLOW_LEG = [3, 1, 4.5, 2, 8, 3.5], ew = [0];
    for (var bi = 1; bi < back.length; bi++) {
      var ms = (back[bi].s + back[bi - 1].s) / 2, lg = 0;
      while (lg < ends.length - 1 && ms > ends[lg]) lg++;
      ew.push(ew[bi - 1] + (back[bi].s - back[bi - 1].s) * SLOW_LEG[lg]);
    }
    var E = ew[ew.length - 1];
    function sAt(e) {
      var j = 1;
      while (j < back.length - 1 && ew[j] < e) j++;
      var g = ew[j] - ew[j - 1];
      return back[j - 1].s + (g > 0 ? (e - ew[j - 1]) / g : 0) * (back[j].s - back[j - 1].s);
    }

    void div.offsetWidth;
    div.classList.add("on");
    later(MAP_FADE, function () { me.classList.add("here"); say("You are here: clear of runway " + (r.id || "") + " at " + (r.exit || "Bravo 4")); });
    later(MAP_FADE + 2800, function () {
      say("Ground: taxi via " + (r.taxiRoute || "Bravo, Bravo 3, Alpha"));
      route.style.transition = "stroke-dashoffset 2.6s ease-in-out";
      route.style.strokeDashoffset = 0;
    });
    later(MAP_FADE + 6000, function () {
      me.classList.remove("here");
      var T = 13000, t0 = performance.now(), leg = -1;
      function step(now) {
        if (MAP !== M) return;
        // a steady pace, easing in for the first 12% and out for the last 12%
        var k = clamp((now - t0) / T, 0, 1), ea = 0.12, v = 1 / (1 - ea);
        var e = k < ea ? v * k * k / (2 * ea) : k > 1 - ea ? 1 - v * (1 - k) * (1 - k) / (2 * ea) : v * (k - ea / 2), s = sAt(e * E);
        put(s);
        var li = 0;
        while (li < ends.length - 1 && s > ends[li]) li++;
        if (li !== leg) { leg = li; say(turns[li][2]); light(turns[li][3]); }
        if (k < 1) { M.raf = requestAnimationFrame(step); return; }
        later(500, function () {
          light("tm-H"); me.classList.add("here");
          say("North hangars: park in the T-hangar row");
          later(2800, function () { closeMap(false); });
        });
      }
      M.raf = requestAnimationFrame(step);
    });
  }
  // Fade the taxi map away (or take it away at once), back to the 3D view.
  function closeMap(instant) {
    var M = MAP;
    if (!M) return;
    MAP = null;
    M.timers.forEach(clearTimeout);
    cancelAnimationFrame(M.raf);
    function gone() { if (M.div.parentNode) M.div.parentNode.removeChild(M.div); }
    if (instant || reduceMotion) gone();
    else { M.div.classList.remove("on"); setTimeout(gone, MAP_FADE); }
  }

  window.ChairFlyingScene = { start: start, go: go, back: back, place: place, runwayTraffic: setRunwayTraffic, hide: hide, height: height, diagram: diagram,
    taxiMap: taxiMap,
    _state: function () { return st; } };   // for testing only
})();
