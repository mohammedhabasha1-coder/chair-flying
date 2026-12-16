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
  var PILOT_EYE = [0.9, 1.1, -0.85];
  // Preflight walk-around: the airplane sits parked with the engine off, and the camera walks
  // round it to each area of the checklist. ang = where you stand, degrees round from the nose
  // (+ = right side), dist = feet from the airplane's middle, up = eye height above the ground
  // (kept under the wing, about 5.5 ft, so the walk never goes through it), aim = what you look
  // at, in the airplane's own feet from its middle (forward, up, right).
  var WALK = {
    lights: { ang: 0, dist: 31, up: 9, aim: [-2, 2.2, 0] },   // in front and above: both wingtips and the tail
    oil: { ang: 38, dist: 7.5, up: 5.0, aim: [5.0, 0.3, 1.1] },     // at the right of the cowling, the oil door
    airbrakes: { ang: -120, dist: 17, up: 9.5, aim: [0.5, 3.6, -6.5] },   // up high behind the left wing
    tank: { ang: -27, dist: 1.35, up: 4.7, aim: [-0.95, 0.6, -0.78] },   // in the cabin, looking back at the tank
    "overview":       { ang: -140, dist: 34, up: 7,   aim: [-1, -0.5, 0] },
    "cabin":          { ang: -70,  dist: 14, up: 5,   aim: [1.5, 0.2, 0] },
    "cockpit":        { ang: -37,  dist: 0.5, up: 4.85, aim: [2.9, -0.5, 0] },   // climbed in, between the seats
    "left-fuselage":  { ang: -125, dist: 15, up: 4.5, aim: [-4, 0, 0] },
    "empennage":      { ang: -160, dist: 18.5, up: 5, aim: [-11.6, 1.4, 0] },
    "right-fuselage": { ang: 125,  dist: 15, up: 4.5, aim: [-4, 0, 0] },
    "right-main":     { ang: 95,   dist: 8,  up: 3,   aim: [0.6, -2.9, 2.6] },
    "right-wing":     { ang: 55,   dist: 22, up: 4.5, aim: [1.2, 1.8, 10] },
    "propeller":      { ang: 30,   dist: 16, up: 4.5, aim: [6.5, -0.8, 0] },
    "engine-nose":    { ang: -30,  dist: 14, up: 3.5, aim: [4.8, -2, 0] },
    "left-main":      { ang: -95,  dist: 8,  up: 3,   aim: [0.6, -2.9, -2.6] },
    "left-wing":      { ang: -55,  dist: 22, up: 4.5, aim: [1.2, 1.8, -10] },
    "antennas":       { ang: -122, dist: 11, up: 4.6, aim: [-2.2, 0.4, 0] },      // the roof antennas and the transponder fin under the belly
    "oat":            { ang: -125.8, dist: 2.08, up: 4.77, aim: [-0.95, 1.17, -1.27] },   // right up close: the outside air temperature probe
    "static-left":    { ang: -141.8, dist: 2.99, up: 2.12, aim: [-2.35, -1.08, -0.9] },    // right up close: the left static port
    "left-seal":      { ang: -115, dist: 2.35, up: 6.7, aim: [0.35, 1.85, -1.55] },   // on top: the line where the left wing joins the body
    "pitot":          { ang: 64, dist: 9.5, up: 4.2, aim: [1.1, 0.75, 11.6] },       // under the right wing
    "straps":         { ang: 150, dist: 5.0, up: 8.6, aim: [-1.5, 0.4, 0.45] },     // the parachute cover and strap covers
    "fuel-cap":       { ang: -158, dist: 3.25, up: 6.2, aim: [-2.2, 0.9, -0.5] },   // looking down on the filler cap and the fuel sign
    "right-tip":      { ang: 96,   dist: 18.8, up: 3.6, aim: [0.1, 2.1, 16.25] }     // low by the right wingtip: the flaperon's end and its drain hole
  };      // your eyes in the left seat, about 6 in under the wing (nose +X, up +Y, right +Z)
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
  // The cabin's top sweeps up into the wing: above the doors (from 70 degrees round), the skin
  // is lifted to just inside the wing's flat underside, so there's no gap between them. In front
  // of the wing and behind it the lift fades out, so the windshield and the roof run up into it.
  function roofToWing(fn) {
    function wingUnder(x, z) {
      var c = AW.c(0), xa = clamp((AW.le(0) - x) / c, 0, 1);
      return AW.y0 + AW.rise * Math.abs(z) - foilThick(xa) * AW.tt * c + 0.03 * c * 4 * xa * (1 - xa) * AW.camber + 0.05 - 0.09 * clamp((xa - 0.75) / 0.2, 0, 1);   // (not poking through its thin back edge)
    }
    return function (u, v) {
      var p = fn(u, v), sa = Math.sin(v * Math.PI * 2), x = p[0];
      if (sa <= 0.93) return p;
      var le = AW.le(0), te = le - AW.c(0),
        fade = x > le ? clamp(1 - (x - le) / 0.55, 0, 1) : x < te ? clamp(1 - (te - x) / 0.6, 0, 1) : 1;
      if (fade <= 0) return p;
      var ss = clamp((sa - 0.93) / (0.995 - 0.93), 0, 1);
      ss = ss * ss * (3 - 2 * ss);
      var lift = Math.max(0, wingUnder(x, p[2]) - p[1]) * ss * (fade * fade * (3 - 2 * fade));
      return [x, p[1] + lift, p[2]];
    };
  }
  // Where the navigation lights are: left wingtip (red), right wingtip (green), and the tail (white,
  // a dome on top of the tailplane just behind the main screw). Each also has a white strobe.
  function navLights() {
    var out = [];
    [[-1, "L", "#e0a8a8", [1, 0.12, 0.1]], [1, "R", "#a8d8b6", [0.15, 1, 0.35]]].forEach(function (q) {
      var s = 16.85, c = AW.c(s) * tipRound(s, AW.span, AW.tip), le = AW.le(s) - AW.c(s) * 0.3 * (1 - tipRound(s, AW.span, AW.tip));
      out.push({ k: q[1], c: [le - 0.35 * c, AW.y0 + AW.rise * s + 0.02, q[0] * 16.95], r: [0.28, 0.09, 0.14], off: q[2], on: q[3] });
    });
    var tp = section(AT, 0, Math.acos(0.25) / (Math.PI * 2), 1);
    out.push({ k: "T", c: [tp[0], tp[1] + 0.01, 0], r: [0.085, 0.08, 0.085], off: "#e6eef0", on: [1, 1, 0.92] });
    return out;
  }
  // A pointed spinner from x0 forward, radius r, centered at height y: a cone that bulges a
  // little, carrying on the cowling's line to a sharp point.
  var NOSE = { x: 6.45, y: -0.52, r: 0.54, len: 1.03 };
  function spinnerSurf(x0, len, r, y) {
    return function (u, v) {
      var a = v * Math.PI * 2, rr = r * Math.pow(Math.max(0, 1 - u), 0.72);
      return [x0 + u * len, y + rr * Math.sin(a), rr * Math.cos(a)];
    };
  }

  // The Alpha's body: rounded cross-sections from the tail to the nose (see bodySurf). Measured off
  // the factory's three-view drawing in the handbook (POH 1.4; 21 ft 4 in long). The boom sits low,
  // at the spinner's height, and the belly rises to it in one long gentle curve.
  var ALPHA_BODY = {
    // (the nose: the cowling narrows smoothly to the spinner's base, round on top and at the
    // sides, so the spinner carries the line on with no step; below it a small chin: NOSE)
    x:  [-12.55, -12.45, -11.9, -10.1, -7.7, -5.6, -4.2, -2.7, -1.3, 0.1, 1.4, 2.5, 3.6, 4.4, 5.3, 5.95, 6.45],
    cy: [-0.1, -0.1, -0.07, -0.07, -0.08, -0.11, -0.12, -0.15, -0.2, -0.3, -0.35, -0.38, -0.45, -0.5, -0.52, -0.52, -0.52],
    w:  [0, 0.09, 0.2, 0.33, 0.42, 0.55, 0.78, 1.21, 1.64, 1.8, 1.84, 1.8, 1.6, 1.42, 1.22, 0.98, 0.54],
    up: [0, 0.1, 0.23, 0.29, 0.39, 0.52, 0.73, 1.13, 1.66, 1.88, 1.97, 1.98, 1.45, 1.1, 0.92, 0.72, 0.54],
    dn: [0, 0.1, 0.23, 0.29, 0.39, 0.52, 0.7, 0.97, 1.22, 1.38, 1.49, 1.5, 1.36, 1.28, 1.2, 1.05, 0.78],
    sq: [2, 2, 2, 2, 2, 2.05, 2.1, 2.25, 2.4, 2.6, 2.7, 2.7, 2.5, 2.4, 2.3, 2.15, 2]
  };

  // The Pipistrel Alpha Trainer, built from smooth curved shapes: white with a blue stripe,
  // a rounded cabin with big tinted windows, a high wing with no struts, a thin tail boom,
  // a T-tail (the elevator sits on top of the fin) and a blue spinner. About 21 ft long, 34 ft span.
  // Nose along +X, up +Y, right wing +Z.
  function alphaModel() {
    var b = new Builder(), W = hex("#f4f6f8"), W2 = hex("#dde2e7"), D = hex("#3a3f45"), G = hex("#24323f"),
      K = hex("#1a1a1a"), BL = hex("#2a66cb"), GS = hex("#6f8aa3");

    // Body: rounded cross-sections from the tail to the nose
    // The body is built white, then cut exactly along smooth lines (not square by square), so
    // the blue stripe and the windows have clean, curved edges: see paintSkin.
    var bodyB = new Builder();
    bodyB.surf(160, 96, roofToWing(bodySurf(ALPHA_BODY)), W);
    var skinParts = paintSkin(bodyB, W, BL);
    skinParts.solid = cutIntakes(skinParts.solid);      // real openings for the cowling's air intakes
    splitDoorways(skinParts.solid, b);
    keepOutOfDoorways(skinParts.frame, b);
    GLASS.body = new Builder();
    keepOutOfDoorways(skinParts.glass, GLASS.body);
    var notDoor = new Builder();
    keepOutOfDoorways(skinParts.solid, notDoor);
    GLASS.lining = lining(notDoor);
    // Spinner: big, white and pointed, with a thin dark gap between it and the cowling (the
    // propeller is drawn separately so it can spin)
    disc(b, [NOSE.x - 0.008, NOSE.y, 0], [1, 0, 0], NOSE.r + 0.008, hex("#2a2d31"));   // the thin gap round its base
    b.surf(20, 32, spinnerSurf(NOSE.x, NOSE.len, NOSE.r, NOSE.y), W);
    // The chin: the cowling's front below the spinner, a white face with the lower air intake
    // in it (a narrow dark oval slot)
    (function () {
      var N = 24, FX = NOSE.x + 0.001;
      for (var i = 0; i < N; i++) {
        var a0 = Math.PI + i / N * Math.PI, a1 = Math.PI + (i + 1) / N * Math.PI;
        function ring(a) { return [FX, NOSE.y + Math.sin(a) * 0.78, Math.cos(a) * NOSE.r]; }
        function hub(a) { return [FX, NOSE.y + Math.sin(a) * NOSE.r, Math.cos(a) * NOSE.r]; }
        b.quad(hub(a0), ring(a0), ring(a1), hub(a1), [1, 0, 0], W);
      }
      var sy = NOSE.y - NOSE.r - 0.1;
      ellipsoid(b, [FX - 0.01, sy, 0], 0.03, 0.055, 0.3, hex("#0b0c0d"));
    })();

    // Wing on top of the cabin: tapered, with rounded tips and a little dihedral. The flaps are
    // separate pieces (movingSurface) so they can move; here the wing has a gap where they sit.
    fixedSurface(b, AW, 36, 12, W);

    // Fin: nearly upright at the back, its front edge leaning back, with a wide blue band near the
    // top and a thin grey line under it. It goes up from inside the boom to the tailplane.
    var finB = new Builder(), finR = [], FS = finSurf(FIN.y0, FIN.y1, FIN.c0, FIN.c1, FIN.l0, FIN.l1, 0.12, 0);
    finB.surf(24, 28, FS, W);
    [[-9, 2.02, W], [2.02, 2.09, GREY], [2.09, 2.13, W], [2.13, 3.1, BL], [3.1, 9, W]].forEach(function (q) {
      var band = new Builder();
      clipTris(finB, function (x, y) { return y; }, q[0], q[1], band);
      recolor(band, q[2]); b.d = b.d.concat(band.d);
    });
    for (var fk = 0; fk < 28; fk++) finR.push(FS(0, fk / 28));          // close its foot, behind the boom's end
    for (fk = 0; fk < 28; fk++) b.tri([-12.6, FIN.y0, 0], finR[fk], finR[(fk + 1) % 28], W, [0, -1, 0]);

    // T-tail: the horizontal stabilizer on top of the fin (the elevator moves, see movingSurface)
    fixedSurface(b, AT, 28, 8, W);

    // Landing gear: round tires with red hubs, nose wheel (the curved spring legs: alphaDetails)
    [1, -1].forEach(function (sd) {
      b.wheel([0.6, -3.15, sd * 2.63], 0.4, 0.2, K, hex("#c8262b"));
    });
    b.wheel([5.3, -3.2, 0], 0.38, 0.17, K, hex("#c8262b"));       // (strut and fork: alphaDetails)

    // Navigation lights (off): a clear lens on each wingtip with its red or green lamp showing
    // through, held by two screws, and a clear dome on top of the tail. Lit: NAV_LIGHTS.
    navLights().forEach(function (L) {
      ellipsoid(b, L.c, L.r[0], L.r[1], L.r[2], hex(L.off));
      if (L.k !== "T") [-0.7, 0.7].forEach(function (f) {
        ellipsoid(b, [L.c[0] + f * L.r[0] * 1.15, L.c[1], L.c[2]], 0.025, 0.025, 0.025, hex("#8d9399"));
      });
    });
    // The roof window: a dark tinted panel in the top of the wing, over the cabin
    function wingTop(x, s) {                    // height of the wing's top surface at x, s feet out
      var as = Math.abs(s), c = AW.c(as), xa = clamp((AW.le(as) - x) / c, 0, 1);
      return AW.y0 + AW.rise * as + foilThick(xa) * AW.tt * c + 0.03 * c * 4 * xa * (1 - xa) * AW.camber;
    }
    // (one window, as on the real one: smooth rounded corners, a little narrower at the back, dark
    // blue, held by small black screws all round its edge)
    (function () {
      var XM = 0.46, HX = 0.48, EX = 2 / 5;
      function rim(a, k) {                       // k = 1 at its edge, 0 in the middle
        var x = XM + k * HX * sgnPow(Math.cos(a), EX), hz = lerp(0.98, 1.22, (x - XM + HX) / (2 * HX)), z = k * hz * sgnPow(Math.sin(a), EX);
        return [x, wingTop(x, z) + 0.006 + 0.012 * (1 - k * k), z];
      }
      var UP = [0, 1, 0], C0 = hex("#171f3f"), C1 = hex("#33406f");
      function put(a, k) { var p = rim(a, k); b.v(p, UP, mix3(C0, C1, clamp((p[0] - XM + HX) / (2 * HX), 0, 1))); }
      for (var ki = 0; ki < 12; ki++) for (var ai = 0; ai < 128; ai++) {
        var k0 = ki / 12, k1 = (ki + 1) / 12, a0 = ai / 128 * Math.PI * 2, a1 = (ai + 1) / 128 * Math.PI * 2;
        [[a0, k0], [a1, k1], [a0, k1], [a0, k0], [a1, k0], [a1, k1]].forEach(function (q) { put(q[0], q[1]); });
      }
      // the screws: evenly spaced along the edge, a little way in
      var pts = [], L = 0, N = 26, i, n = 0;
      for (i = 0; i <= 720; i++) pts.push(rim(i / 720 * Math.PI * 2, 0.955));
      for (i = 1; i <= 720; i++) L += vlen(vsub(pts[i], pts[i - 1]));
      var d = 0;
      for (i = 1; i <= 720; i++) {
        d += vlen(vsub(pts[i], pts[i - 1]));
        if (d >= (n + 0.5) * L / N && n < N) { n++; disc(b, [pts[i][0], pts[i][1] + 0.005, pts[i][2]], [0, 1, 0], 0.02, hex("#07080c")); }
      }
    })();
    // The two antennas behind the roof window (from the user's photos). Left: a white RAMI radio
    // antenna (the AV-10 kind, about 20 in tall), a smooth base on a four-screw plate with a thick
    // white rod leaning well back. Right: the ELT's, a thin whip standing steeper out of a thick black
    // rubber foot, with a small black tip.
    (function () {
      var X = -0.79, Z = -1.35, WHT = hex("#f3f5f7"), H = 0.3, LEAN = 42 * Math.PI / 180, dir = [-Math.cos(LEAN), Math.sin(LEAN), 0],
        y0 = wingTop(X, Z);
      // its base, level by level: t = 0 at the plate, 1 at the collar the rod comes out of
      function lev(t) {
        var f = lerp(0.185, -0.165, t), k = lerp(-0.185, -0.232, t) + 0.05 * Math.sin(Math.PI * Math.pow(t, 0.7));   // front edge straight, back edge curved
        return { x: X + (f + k) / 2, hl: (f - k) / 2, hw: lerp(0.036, 0.085, Math.pow(1 - t, 2.2)) };
      }
      function at(t, a) {
        var L = lev(t), x = L.x + L.hl * Math.cos(a), z = Z + L.hw * Math.sin(a);
        return [x, lerp(wingTop(x, z), y0 + H + 1.1 * (x - L.x), t), z];
      }
      b.surf(4, 40, function (u, v) {                                        // the plate
        var a = v * Math.PI * 2, r = u < 0.5 ? 1.2 : u < 0.8 ? 1.16 : 0.9, x = X + 0.185 * r * Math.cos(a), z = Z + 0.095 * r * Math.sin(a);
        return [x, wingTop(x, z) + (u < 0.25 ? -0.01 : 0.014), z];
      }, WHT);
      b.surf(20, 40, function (u, v) { return at(u, v * Math.PI * 2); }, WHT);
      [40, 140, 220, 320].forEach(function (d) {
        var a = d * Math.PI / 180, x = X + 0.2 * Math.cos(a), z = Z + 0.1 * Math.sin(a);
        disc(b, [x, wingTop(x, z) + 0.018, z], [0, 1, 0], 0.013, hex("#9aa1a8"));
      });
      var c = [lev(1).x, y0 + H, Z];
      b.surf(5, 40, function (u, v) {                                        // the base's rounded, closed top
        var p = at(1, v * Math.PI * 2), k = [1, 0.98, 0.9, 0.75, 0.5, 0.001][Math.round(u * 5)], h = [0, 0.012, 0.02, 0.025, 0.028, 0.028][Math.round(u * 5)];
        return addScaled([c[0] + (p[0] - c[0]) * k, c[1] + (p[1] - c[1]) * k, c[2] + (p[2] - c[2]) * k], dir, h);
      }, WHT);
      b.surf(6, 20, function (u, v) {                                        // the rod, all one thickness, rounded at its tip
        var k = Math.round(u * 6), a = v * Math.PI * 2, r = [0.024, 0.024, 0.023, 0.022, 0.02, 0.012, 0.001][k],
          q = addScaled(c, dir, [0, 0.1, 1, 2.08, 2.095, 2.105, 2.108][k]);
        return [q[0] + r * Math.cos(a) * dir[1], q[1] - r * Math.cos(a) * dir[0], q[2] + r * Math.sin(a)];
      }, WHT);
      // "RAMI" on its left side, in thin black strokes laid on the base
      var LET = [[[0, 0, 0, 1], [0, 1, 0.6, 1], [0.6, 1, 0.6, 0.5], [0.6, 0.5, 0, 0.5], [0.25, 0.5, 0.65, 0]],
                 [[0, 0, 0.35, 1], [0.35, 1, 0.7, 0], [0.12, 0.35, 0.58, 0.35]],
                 [[0, 0, 0, 1], [0, 1, 0.4, 0.4], [0.4, 0.4, 0.8, 1], [0.8, 1, 0.8, 0]], [[0, 0, 0, 1]]], lx = 0, SZ = 0.034;
      function onBase(px, py) {                    // px along the base toward the back, py up (feet)
        var y = y0 + 0.105 + py - 0.1 * px, x = X - 0.005 - px, t = clamp((y - y0) / H, 0, 1), L = lev(t), q;
        for (var n = 0; n < 6; n++) { t = clamp((y - wingTop(x, Z)) / (y0 + H + 1.1 * (x - L.x) - wingTop(x, Z)), 0, 1); L = lev(t); }
        q = clamp((x - L.x) / L.hl, -0.97, 0.97);
        return [x, y, Z - L.hw * Math.sqrt(1 - q * q) - 0.003];
      }
      LET.forEach(function (G, gi) {
        G.forEach(function (q) { b.rod(onBase(lx + q[0] * SZ, q[1] * SZ), onBase(lx + q[2] * SZ, q[3] * SZ), 0.003, hex("#15171a")); });
        lx += [0.95, 0.98, 1.1, 0][gi] * SZ;
      });
    })();
    (function () {
      var x = -0.92, z = 0.97, LEAN = 68 * Math.PI / 180, dir = [-Math.cos(LEAN), Math.sin(LEAN), 0], o = [x, wingTop(x, z) - 0.03, z],
        e1 = [Math.sin(LEAN), Math.cos(LEAN), 0], RUB = hex("#1f2123"),
        S = [0, 0.03, 0.06, 0.1, 0.15, 0.2, 0.45, 0.7, 0.74, 0.765, 0.775], R = [0.068, 0.066, 0.058, 0.047, 0.04, 0.037, 0.034, 0.031, 0.029, 0.02, 0.001];
      b.surf(10, 28, function (u, v) {                                       // the rubber part: flared foot, rounded top
        var k = Math.round(u * 10), a = v * Math.PI * 2, c = addScaled(addScaled(o, dir, S[k]), e1, R[k] * Math.cos(a));
        return [c[0], c[1], c[2] + R[k] * Math.sin(a)];
      }, RUB);
      b.rod(addScaled(o, dir, 0.76), addScaled(o, dir, 2.3), 0.0065, hex("#a4aab0"));
      b.rod(addScaled(o, dir, 2.24), addScaled(o, dir, 2.36), 0.013, RUB);
    })();
    // The pitot tube, under the right wing about 10 ft out from the body (POH 7.11: the starboard
    // wing, 3 m from the fuselage). From the user's photo: a flat white mast that leans forward out
    // of the wing, then goes straight down; a metal elbow at its foot and the tube pointing forward.
    (function () {
      var Z = 11.6, X = AW.le(Z) - 0.8, xa = 0.8 / AW.c(Z), c0 = AW.c(Z), WHT = hex("#f3f5f7"), NI = hex("#a8a49b"),
        Y = AW.y0 + AW.rise * Z - foilThick(xa) * AW.tt * c0 + 0.03 * c0 * 4 * xa * (1 - xa) * AW.camber,
        DY = [0.04, -0.06, -0.16, -0.25, -0.29, -0.33, -0.42, -0.6, -0.77], DX = [-0.03, 0.04, 0.11, 0.17, 0.19, 0.2, 0.2, 0.2, 0.2];
      b.surf(8, 28, function (u, v) {
        var k = Math.round(u * 8), a = v * Math.PI * 2, c = Math.cos(a);
        return [X + DX[k] + 0.085 * c, Y + DY[k], Z + 0.027 * Math.sin(a) * (c < 0 ? 1 + 0.35 * c : 1)];
      }, WHT);
      b.surf(1, 28, function (u, v) {                                        // the joint between its two pieces
        var a = v * Math.PI * 2; return [X + 0.2 + 0.0865 * Math.cos(a), Y - 0.335 - 0.008 * u, Z + 0.0285 * Math.sin(a)];
      }, hex("#b9bfc5"));
      [1, -1].forEach(function (f) { [0.03, -0.035].forEach(function (d) { ellipsoid(b, [X + 0.2 + d, Y - 0.72, Z + f * 0.026], 0.011, 0.011, 0.006, hex("#8d9399")); }); });
      var PX = [0, 0, 0.006, 0.03, 0.07, 0.12, 0.2, 0.45, 0.62, 0.64], PY = [0.03, -0.04, -0.085, -0.125, -0.145, -0.15, -0.15, -0.15, -0.15, -0.15],
        R = [0.05, 0.05, 0.05, 0.05, 0.048, 0.045, 0.036, 0.034, 0.032, 0.027];
      b.surf(9, 20, function (u, v) {                                        // elbow and tube
        var k = Math.round(u * 9), p = Math.max(0, k - 1), q = Math.min(9, k + 1), t = norm3([PX[q] - PX[p], PY[q] - PY[p], 0]), a = v * Math.PI * 2;
        return [X + 0.2 + PX[k] - t[1] * R[k] * Math.cos(a), Y - 0.77 + PY[k] + t[0] * R[k] * Math.cos(a), Z + R[k] * Math.sin(a)];
      }, NI);
      disc(b, [X + 0.843, Y - 0.92, Z], [1, 0, 0], 0.027, NI); disc(b, [X + 0.846, Y - 0.92, Z], [1, 0, 0], 0.017, K);   // its opening
    })();
    alphaDetails(b, wingTop);
    return b;
  }

  // The doors: each opens upward, window and all, on hinges along its top edge (just under the
  // wing), until it clicks onto a holding pin under the wing. To unlock, the chrome handle low on
  // the window turns from flat to vertical. sd = 1 right, -1 left. Returns the door and handle
  // meshes (built closed), the hinge line H and the handle's pivot HH, the open angle's sign,
  // and where its window's hole ends up, for the holding pin (alphaDetails).
  // How far round the body a point is: its "sin" up the side (-1 bottom, 0 the side, 1 top),
  // the same measure bodySurf and bodyRaw use.
  function bodySn(x, y) {
    bodyRaw(x, 0);
    var F = BODY_F, e = 2 / F.sq(x), dy = y - F.cy(x), h = dy > 0 ? F.up(x) : F.dn(x);
    return (dy < 0 ? -1 : 1) * Math.pow(Math.min(1, Math.abs(dy) / h), 1 / e);
  }
  // Inside the windows (> 0): the windshield and the big side windows, above a line that curves
  // up at the front to meet the cowling and steeply up at the back.
  function smin(a, c, k) { return (a + c - Math.sqrt((a - c) * (a - c) + k * k)) / 2; }   // a min with a rounded corner
  function windowF(x, y, z) {
    if (x < -1.2 || x > 4.8) return -1;
    var sn = bodySn(x, y), f;
    // White frames down the sides, as on the real one: the front pillar between the windshield
    // and the door window (half on the body, half on the door), and the door window's own frame
    // at its back. Glass only on the windshield side of the pillar or inside the door's frame.
    bodyRaw(x, 0);
    var cs = (z < 0 ? -1 : 1) * Math.pow(Math.min(1, Math.abs(z) / BODY_F.w(x)), BODY_F.sq(x) / 2),
      deg = Math.atan2(sn, Math.abs(cs)) * 180 / Math.PI;
    // Above the doors the body is white right up to the wing (only the windshield, in front of
    // the pillar, runs up into the wing's leading edge), and the door window stops a little
    // below the door's top, leaving a white strip along it.
    if (deg < -48) return -1;
    var D = doorX(clamp(deg, DOOR_LOW, 66)),
      xp = lerp(D[1] + 0.3, 2.05, clamp((deg - 66) / 14, 0, 1)),
      wind = smin(smin((x - xp) * 0.7, sn - 0.1 - Math.max(0, x - 3.2) * 0.66, 0.06), (4.2 - x) * 0.7, 0.04),
      door = smin(smin(smin((x - D[0] - 0.16) * 0.7, (D[1] - 0.13 - x) * 0.7, 0.05), (deg - DOOR_LOW - 6) * 0.014, 0.1),
                  (60 - deg) * 0.012, 0.05);
    f = Math.max(wind, door);
    return f;
  }
  // The paint on the sides, as on the real Alpha Trainers (seen from the side, x forward and y up):
  // a blue line along the cowling, and behind the door two bands sweeping up from the belly, the
  // back one running on into a long point down the boom. > 0 inside. stripeF is the blue, greyF the
  // thin grey shadow under it.
  function inShape(x, y, Q) {                // inside a flat-sided shape, corners given clockwise
    var f = 9;
    for (var i = 0; i < Q.length; i++) {
      var a = Q[i], c = Q[(i + 1) % Q.length], dx = c[0] - a[0], dy = c[1] - a[1];
      f = Math.min(f, ((x - a[0]) * -dy + (y - a[1]) * dx) / -Math.sqrt(dx * dx + dy * dy));
    }
    return f;
  }
  var SWOOSH = [
    [[-5.9, 0.16], [-2.2, 0.42], [-1.55, 0.22], [-1.75, -0.2], [-2.5, -0.06]],    // the long point down the boom
    [[-2.3, 0.2], [-1.6, 0.26], [0.5, -1.42], [0.02, -1.42], [-1.9, -0.18]],      // the back band
    [[-1.32, 0.24], [-0.5, 0.24], [0.86, -1.24], [0.74, -1.42]]                   // the front band, by the door
  ];
  function stripeF(x, y) {
    if (x > 3.3) return Math.min((x - 3.38) * 0.7, (6.2 - x) * 0.7, lerp(0.13, 0.04, (x - 3.3) / 2.9) - Math.abs(y + lerp(0.5, 0.56, (x - 3.3) / 2.9)));
    if (x < -6 || x > 1) return -1;
    return Math.max(inShape(x, y, SWOOSH[0]), inShape(x, y, SWOOSH[1]), inShape(x, y, SWOOSH[2]));
  }
  function greyF(x, y) {
    if (x > 3.3) return stripeF(x, y) > 0 ? -1 : Math.min((x - 3.38) * 0.7, (6.0 - x) * 0.7,
      0.022 - Math.abs(y + lerp(0.5, 0.56, (x - 3.3) / 2.9) + lerp(0.13, 0.04, (x - 3.3) / 2.9) + 0.05));
    if (x < -6 || x > 1) return -1;
    return Math.max(inShape(x, y + 0.13, SWOOSH[0]), inShape(x + 0.14, y + 0.13, SWOOSH[1]));
  }
  // Cut a mesh's triangles exactly along fn = lo and fn = hi (fn of a point), keeping the part
  // between, into dst. Every vertex value (normal, colour) is blended along the cut.
  // The cowling's air openings, cut right through the skin (cutIntakes) with dark walls going
  // in (intakeWalls). Each is a rounded shape x feet along the body and d degrees round it
  // (see bodySkin), ax and ad its half sizes, p how square it is (2 = an oval), depth how far
  // in its walls go (deeper at the front: fd).
  var INTAKES = [
    { x: 4.62, d: 270, ax: 0.19, ad: 40, p: 3, depth: 0.24, fd: -0.4 }     // the cooling air outlet under the cowling
  ];
  function sgnPow(c, e) { return (c < 0 ? -1 : 1) * Math.pow(Math.abs(c), e); }
  // How far round the body (degrees, as bodySkin) a point near the skin is.
  function skinDeg(x, y, z) {
    bodyRaw(x, 0);
    var F = BODY_F, e = 2 / F.sq(x), dy = y - F.cy(x), h = dy > 0 ? F.up(x) : F.dn(x),
      sn = (dy < 0 ? -1 : 1) * Math.pow(Math.min(1, Math.abs(dy) / h), 1 / e),
      cs = (z < 0 ? -1 : 1) * Math.pow(Math.min(1, Math.abs(z) / F.w(x)), 1 / e);
    return (Math.atan2(sn, cs) * 180 / Math.PI + 360) % 360;
  }
  // The fuel filler's opening on top (under its cap): its middle, and how big the cut is (hidden under the ring).
  var FILL = { x: -2.24, z: -0.54, r: 0.135 };
  // Inside an opening (> 0) or not (< 0).
  function intakeF(x, y, z) {
    if (x < 0 && y > 0.3) return 0.6 * (1 - Math.sqrt(Math.pow(x - FILL.x, 2) + Math.pow(z - FILL.z, 2)) / FILL.r);
    if (x < 4.2) return -9;
    var deg = skinDeg(x, y, z), best = -9;
    INTAKES.forEach(function (I) {
      var dd = ((deg - I.d) % 360 + 540) % 360 - 180;
      best = Math.max(best, 1 - Math.pow(Math.abs((x - I.x) / I.ax), I.p) - Math.pow(Math.abs(dd / I.ad), I.p));
    });
    return best;
  }
  // Split each triangle near an opening into four, twice, so the cut follows its edge closely.
  function subdivide(src, near, levels) {
    var d = src.d, N = 11, out = new Builder();
    function mid(a, c) {
      var m = a.map(function (v, k) { return (v + c[k]) / 2; }), L = Math.sqrt(m[3] * m[3] + m[4] * m[4] + m[5] * m[5]) || 1;
      m[3] /= L; m[4] /= L; m[5] /= L;
      return m;
    }
    function put(t) { t.forEach(function (v) { for (var k = 0; k < N; k++) out.d.push(v[k]); }); }
    function split(t, lev) {
      if (!lev) { put(t); return; }
      var ab = mid(t[0], t[1]), bc = mid(t[1], t[2]), ca = mid(t[2], t[0]);
      [[t[0], ab, ca], [ab, t[1], bc], [ca, bc, t[2]], [ab, bc, ca]].forEach(function (q) { split(q, lev - 1); });
    }
    for (var i = 0; i < d.length; i += 3 * N) {
      var t = [d.slice(i, i + N), d.slice(i + N, i + 2 * N), d.slice(i + 2 * N, i + 3 * N)];
      split(t, t.some(function (v) { return near(v); }) ? levels || 3 : 0);
    }
    return out;
  }
  function cutIntakes(src) {
    var fine = subdivide(src, function (v) { return intakeF(v[0], v[1], v[2]) > -2.5; }), out = new Builder();
    clipTris(fine, intakeF, -1e9, 0, out);
    return out;
  }
  // The walls and floor of each opening: from the cut edge straight in, then across.
  function intakeWalls(b) {
    var RIM = hex("#c9cfd5"), W1 = hex("#2a2e33"), W2 = hex("#111315"), FL = hex("#060708");
    INTAKES.forEach(function (I) {
      function edge(t) { return [I.x + I.ax * sgnPow(Math.cos(t), 2 / I.p), I.d + I.ad * sgnPow(Math.sin(t), 2 / I.p)]; }
      function deep(t) { return I.depth * (1 + I.fd * Math.cos(t)); }
      b.surf(14, 48, function (u, v) {
        var t = v * Math.PI * 2, e = edge(t), D = deep(t);
        if (u <= 0.6) return bodySkin(e[0], e[1], -D * u / 0.6).p;
        var k = 1 - (u - 0.6) / 0.4, c = [I.x + (e[0] - I.x) * k, I.d + (e[1] - I.d) * k];
        return bodySkin(c[0], c[1], -D).p;
      }, function (p, u) { return u < 0.15 ? W1 : u <= 0.6 ? W2 : FL; });
      // a thin rounded lip round the edge
      b.surf(48, 6, function (u, v) {
        var t = u * Math.PI * 2, e = edge(t), q = v * Math.PI * 2, rr = 1 + 0.04 * Math.cos(q);
        var c = [I.x + (e[0] - I.x) * rr, I.d + (e[1] - I.d) * rr];
        return bodySkin(c[0], c[1], 0.012 * Math.sin(q)).p;
      }, RIM);
    });
  }
  function clipTris(src, fn, lo, hi, dst) {
    var d = src.d, N = 11;
    function cut(poly, keep) {
      var out = [];
      for (var i = 0; i < poly.length; i++) {
        var a = poly[i], c = poly[(i + 1) % poly.length], ka = keep(a.f), kc = keep(c.f);
        if (ka) out.push(a);
        if (ka !== kc) {
          var t = (a.lim - a.f) / (c.f - a.f);
          if (!isFinite(t)) t = 0;
          var v = [];
          for (var k = 0; k < N; k++) v.push(a.v[k] + (c.v[k] - a.v[k]) * t);
          out.push({ v: v, f: a.f + (c.f - a.f) * t });
        }
      }
      return out;
    }
    for (var i = 0; i < d.length; i += 3 * N) {
      var poly = [];
      for (var j = 0; j < 3; j++) {
        var v = d.slice(i + j * N, i + (j + 1) * N);
        poly.push({ v: v, f: fn(v[0], v[1], v[2]) });
      }
      if (lo > -1e8) { poly.forEach(function (q) { q.lim = lo; }); poly = cut(poly, function (f) { return f >= lo; }); }
      if (poly.length && hi < 1e8) { poly.forEach(function (q) { q.lim = hi; }); poly = cut(poly, function (f) { return f < hi; }); }
      for (j = 1; j + 1 < poly.length; j++) [poly[0], poly[j], poly[j + 1]].forEach(function (q) { for (var k = 0; k < N; k++) dst.d.push(q.v[k]); });
    }
  }
  function recolor(bld, fn) {
    for (var i = 0; i < bld.d.length; i += 11) {
      var c = typeof fn === "function" ? fn(bld.d[i], bld.d[i + 1], bld.d[i + 2]) : fn;
      bld.d[i + 6] = c[0]; bld.d[i + 7] = c[1]; bld.d[i + 8] = c[2];
    }
  }
  // Paint a white skin (the body or a door): the blue stripe, a thin dark seal round the windows,
  // and the windows themselves (returned apart as `glass`, drawn see-through).
  var WIN_SEAL = 0.035, GREY = hex("#7f858c");
  function paintSkin(src, W, BL) {
    var wf = function (x, y, z) { return windowF(x, y, z); }, sf = function (x, y) { return stripeF(x, y); },
      outside = new Builder(), solid = new Builder(), frame = new Builder(), glass = new Builder(), blue = new Builder();
    clipTris(src, wf, -1e9, 0, outside);
    clipTris(src, wf, 0, WIN_SEAL, frame);
    clipTris(src, wf, WIN_SEAL, 1e9, glass);
    // (smaller triangles along the stripes' edges, so their thin gaps and points come out clean)
    outside = subdivide(outside, function (v) { return Math.abs(stripeF(v[0], v[1])) < 0.14 && Math.abs(v[2]) > 0.2; }, 2);
    clipTris(outside, sf, -1e9, 0, solid);
    clipTris(outside, sf, 0, 1e9, blue);
    recolor(blue, BL);
    var plain = solid, grey = new Builder();
    solid = new Builder();
    clipTris(plain, greyF, -1e9, 0, solid);
    clipTris(plain, greyF, 0, 1e9, grey);
    recolor(grey, GREY);
    solid.d = solid.d.concat(blue.d, grey.d);
    recolor(frame, hex("#1e2226"));
    // Tinted glass: darker low down, picking up the sky higher up
    recolor(glass, function (x, y) { return mix3(hex("#33414b"), hex("#8ea4b4"), clamp((y + 0.1) / 1.9, 0, 1)); });
    return { solid: solid, frame: frame, glass: glass };
  }
  function keepOutOfDoorways(src, dst) { clipTris(src, doorF, -1e9, 0, dst); }
  var GLASS = {};
  // The cabin's inside lining: a copy of a skin a little way in, plain grey, facing inward
  // (so you don't see the outside paint from in there, or through an open door). Cabin only.
  function lining(src) {
    var out = new Builder(), d = src.d, WL = hex("#c3c7cb"), FL = hex("#3a3d41");
    for (var i = 0; i < d.length; i += 11) {
      if (i % 33 === 0 && (Math.min(d[i], d[i + 11], d[i + 22]) < -2.4 || Math.max(d[i], d[i + 11], d[i + 22]) > 4.9)) { i += 22; continue; }
      var C = mix3(FL, WL, clamp((d[i + 1] + 1.45) / 0.3, 0, 1));             // dark floor, light grey walls,
      C = mix3(C, hex("#1d2023"), clamp((d[i] - 3.15) / 0.15, 0, 1) * clamp((d[i + 1] + 0.2) / 0.2, 0, 1));   // dark round the dashboard, under the windshield
      out.d.push(d[i] - d[i + 3] * 0.05, d[i + 1] - d[i + 4] * 0.05, d[i + 2] - d[i + 5] * 0.05,
                 -d[i + 3], -d[i + 4], -d[i + 5], C[0], C[1], C[2], 0, 0);
    }
    return out;
  }
  // Trim a mesh to what's inside the body's skin (the cabin is drawn from outside too now, seen
  // through the glass, so nothing of it may poke out).
  function insideBody(src) {
    bodyRaw(0, 0);
    var F = BODY_F, X = ALPHA_BODY.x, out = new Builder();
    clipTris(src, function (x, y, z) {
      if (x <= X[0] || x >= X[X.length - 1]) return -1;
      var dy = y - F.cy(x), h = dy > 0 ? F.up(x) : F.dn(x), q = F.sq(x);
      return 1 - Math.pow(Math.abs(dy) / h, q) - Math.pow(Math.abs(z) / F.w(x), q);
    }, 0.04, 1e9, out);
    return out;
  }
  var DOOR_OPEN = 96;          // degrees the door could swing up (it stops at the wing: doorParts)
  var DOOR_LEVELS = 6;         // steps between the closed door's shape and the flatter open one
  // The door is just the window in a narrow frame, not a piece of the fuselage: its bottom edge is
  // DOOR_LOW degrees round, its top edge (the hinges) is up under the wing, and doorX(deg) gives its
  // back and front edges. As on the real one it reaches well down the side, its back edge leans
  // forward toward the bottom and its front edge bulges forward low down.
  var DOOR_LOW = -25;
  function doorX(deg) {
    var t = (deg - DOOR_LOW) / (66 - DOOR_LOW), q = (t - 0.3) / (t < 0.3 ? 0.3 : 0.7);
    return [lerp(0.62, -0.36, t), 3.1 - (t < 0.3 ? 0.35 : 0.62) * q * q];
  }
  // The body's skin inside each door opening is kept apart (DOORWAY.L and .R), so it can be left
  // out while that door is open and you see into the cabin. The rest goes into dst.
  var DOORWAY = {};
  // The skin is cut exactly along the door's edge (so an open doorway has a clean edge).
  function splitDoorways(src, dst) {
    var L = new Builder(), R = new Builder(), cut = new Builder(), d, N = 33;
    var edge = new Builder();
    clipTris(src, doorF, -1e9, -0.015, dst);
    clipTris(src, doorF, -0.015, 0, edge);
    recolor(edge, hex("#3a3f45"));                  // the thin dark gap round the door
    dst.d = dst.d.concat(edge.d);
    clipTris(src, doorF, 0, 1e9, cut);
    d = cut.d;
    for (var i = 0; i < d.length; i += N) {
      var out = d[i + 2] + d[i + 13] + d[i + 24] > 0 ? R : L;
      for (var k = 0; k < N; k++) out.d.push(d[i + k]);
    }
    DOORWAY.L = L; DOORWAY.R = R;
  }
  // How far inside a door opening a point of the skin is (feet; below 0 is outside it).
  function doorF(x, y, z) {
    if (x < -0.8 || x > 3.6) return -1;
    bodyRaw(x, 0);
    var F = BODY_F, e = 2 / F.sq(x), dy = y - F.cy(x), h = dy > 0 ? F.up(x) : F.dn(x),
      sn = (dy < 0 ? -1 : 1) * Math.pow(Math.min(1, Math.abs(dy) / h), 1 / e),
      cs = Math.pow(Math.min(1, Math.abs(z) / F.w(x)), 1 / e),
      deg = Math.atan2(sn, cs) * 180 / Math.PI;
    if (deg < -70 || deg > 88) return -1;
    var xx = doorX(clamp(deg, DOOR_LOW, 66));
    return smin(smin(x - xx[0], xx[1] - x, 0.02), smin((deg - DOOR_LOW) * 0.03, (66 - deg) * 0.03, 0.02), 0.12);   // (rounded corners)
  }
  function doorParts(sd) {
    var NU = 52, NV = 36, d = function (deg) { return sd > 0 ? deg : 180 - deg; };
    var W = hex("#f4f6f8"), G = hex("#24323f"), GS = hex("#6f8aa3"), BL = hex("#2a66cb"), MET = hex("#d5d9de"), K = hex("#1a1a1a");
    function xy(t, q) {         // t: back (0) to front (1), q: bottom (0) to top (1) -> [x, deg]
      var deg = lerp(DOOR_LOW - 1, 67, q), xx = doorX(deg);
      return [lerp(xx[0] - 0.03, xx[1] + 0.03, t), deg];
    }
    var b = new Builder(), gridB = new Builder(), P = [];
    for (var i = 0; i <= NU; i++) {
      P.push([]);
      for (var j = 0; j <= NV; j++) { var q = xy(i / NU, j / NV); P[i].push({ s: bodySkin(q[0], d(q[1]), 0.006), x: q[0], deg: q[1] }); }
    }
    for (i = 0; i < NU; i++) for (j = 0; j < NV; j++) {
      var A = P[i][j], B2 = P[i + 1][j], C = P[i + 1][j + 1], E = P[i][j + 1];
      gridB.quad(A.s.p, B2.s.p, C.s.p, E.s.p, A.s.n, W);
    }
    var cutB = new Builder(), rimB = new Builder(), linB = new Builder();
    clipTris(gridB, doorF, 0, 1e9, cutB);                              // the door's own outline
    var painted = paintSkin(cutB, W, BL);
    clipTris(painted.solid, doorF, 0, 0.02, rimB);
    recolor(rimB, hex("#3a3f45"));                                     // its dark rubber edge
    clipTris(painted.solid, doorF, 0.02, 1e9, b);
    b.d = b.d.concat(rimB.d, painted.frame.d);
    // The round air vent set into the window: a thin frame round the hole, an inner ring that
    // turns, and a bar across it with a hub in the middle (the glass shows through)
    var vb = bodySkin(2.3, d(30), 0.012), vn = vb.n, VF = hex("#dfe4e8"), VD = hex("#8d959c"),
      vup = norm3(vsub(bodySkin(2.3, d(36), 0.012).p, vb.p)), vside = norm3(cross3(vn, vup));
    function ring(c, R, r, col) {
      b.surf(24, 6, function (u, v) {
        var a = u * Math.PI * 2, q = v * Math.PI * 2, m = R + r * Math.cos(q);
        return addScaled(addScaled(addScaled(c, vup, Math.cos(a) * m), vside, Math.sin(a) * m), vn, r * Math.sin(q));
      }, col);
    }
    ring(vb.p, 0.16, 0.02, VF);                                        // frame
    ring(addScaled(vb.p, vn, 0.01), 0.1, 0.012, VD);                    // inner ring
    b.rod(addScaled(addScaled(vb.p, vn, 0.025), vup, -0.12), addScaled(addScaled(vb.p, vn, 0.025), vup, 0.12), 0.016, VF);   // the bar
    disc(b, addScaled(vb.p, vn, 0.035), vn, 0.04, VF);                  // hub
    disc(b, addScaled(vb.p, vn, 0.038), vn, 0.018, VD);
    // Hinges along the top edge
    var top0 = bodySkin(doorX(70)[0], d(70), 0.006).p, top1 = bodySkin(doorX(62)[1], d(62), 0.006).p;
    [0.2, 0.8].forEach(function (f) { var h = vlerp(top0, top1, f); b.box(h[0], h[1], h[2], 0.25, 0.06, 0.06, hex("#3a3f45")); });
    // The handle: a chrome lever on a round base, built flat (locked), turning about the
    // window's outward direction at its pivot
    var hp = bodySkin(1.35, d(DOOR_LOW + 3.6), 0.03), hb = new Builder(), along = [1, 0, 0];
    disc(hb, hp.p, hp.n, 0.09, MET);
    hb.rod(addScaled(hp.p, along, -0.06), addScaled(addScaled(hp.p, along, 0.32), hp.n, 0.02), 0.035, MET);
    ellipsoid(hb, addScaled(addScaled(hp.p, along, 0.34), hp.n, 0.025), 0.05, 0.04, 0.04, MET);
    ellipsoid(hb, addScaled(hp.p, hp.n, 0.01), 0.04, 0.04, 0.04, K);
    var H = { p: top0, axis: norm3(vsub(top1, top0)) };
    if (H.axis[0] < 0) H.axis = [-H.axis[0], -H.axis[1], -H.axis[2]];
    // Which way is "up and out": try both and keep the one that lifts the door's bottom outward.
    // The little hole in the window, low down toward the front, with a metal ring round it: the open door clicks onto its pin there.
    var gd = painted.glass.d, low = 1e9, hole = null, near = 1e9, gi, PX = 1.95;
    for (gi = 0; gi < gd.length; gi += 11) if (Math.abs(gd[gi] - PX) < 0.12) low = Math.min(low, gd[gi + 1]);
    for (gi = 0; gi < gd.length; gi += 11) {
      var gq = Math.abs(gd[gi] - PX) + Math.abs(gd[gi + 1] - low - 0.16);
      if (gq < near) { near = gq; hole = { p: [gd[gi], gd[gi + 1], gd[gi + 2]], n: [gd[gi + 3], gd[gi + 4], gd[gi + 5]] }; }
    }
    if (hole.n[2] * sd < 0) hole.n = [-hole.n[0], -hole.n[1], -hole.n[2]];
    (function () {
      var e1 = norm3(cross3(hole.n, [0, 1, 0])), e2 = cross3(hole.n, e1);
      b.surf(20, 8, function (u, v) {
        var a = u * Math.PI * 2, q = v * Math.PI * 2, m = 0.036 + 0.012 * Math.cos(q);
        return addScaled(addScaled(addScaled(hole.p, e1, m * Math.cos(a)), e2, m * Math.sin(a)), hole.n, 0.012 * Math.sin(q));
      }, MET);
    })();
    var bot = P[NU >> 1][0].s.p, sign = 1, best = -1e9;
    [1, -1].forEach(function (sg) {
      var m = hingeTurn(H, sg * 60), q = [m[0] * bot[0] + m[4] * bot[1] + m[8] * bot[2] + m[12], m[1] * bot[0] + m[5] * bot[1] + m[9] * bot[2] + m[13],
        m[2] * bot[0] + m[6] * bot[1] + m[10] * bot[2] + m[14]];
      var score = q[1] + sd * q[2];
      if (score > best) { best = score; sign = sg; }
    });
    // The real door is only gently curved: as it swings open it eases flatter (the closed door
    // keeps the body's shape so it fits its opening). flatten(src, k) pulls the door's bulge in
    // toward the flat plane through its hinge line and bottom edge, by k of FLAT.
    var FLAT = 0.98, PN = norm3(cross3(vsub(top1, top0), vsub(bot, top0)));
    function flatten(src, k) {
      var o = new Builder(), d = src.d.slice();
      for (var vi = 0; vi < d.length; vi += 11) {
        var dd = (d[vi] - top0[0]) * PN[0] + (d[vi + 1] - top0[1]) * PN[1] + (d[vi + 2] - top0[2]) * PN[2], f = k * FLAT * dd;
        d[vi] -= f * PN[0]; d[vi + 1] -= f * PN[1]; d[vi + 2] -= f * PN[2];
      }
      o.d = d; return o;
    }
    // How far it opens: up until it meets the underside of the wing (where it clips on), no
    // further. (Only what's well away from the hinges counts: right by them it tucks up into the
    // wing root.)
    var open = 30, vs = [], all = flatten(b, 1).d.concat(flatten(painted.glass, 1).d);
    for (var vj = 0; vj < all.length; vj += 11) {
      var rv = vsub([all[vj], all[vj + 1], all[vj + 2]], H.p), cr = cross3(rv, H.axis);
      if (Math.hypot(cr[0], cr[1], cr[2]) > 0.7) vs.push(all[vj], all[vj + 1], all[vj + 2]);
    }
    function wingUnderAt(x, z) {
      var as = Math.abs(z), c = AW.c(as), xa = (AW.le(as) - x) / c;
      if (xa < -0.05 || xa > 1) return 1e9;
      xa = Math.max(0, xa);
      return AW.y0 + AW.rise * as - foilThick(xa) * AW.tt * c + 0.03 * c * 4 * xa * (1 - xa) * AW.camber;
    }
    for (var ang = 30; ang <= DOOR_OPEN; ang++) {
      var mt = hingeTurn(H, sign * ang), hit = false;
      for (var vi = 0; vi < vs.length && !hit; vi += 3) {
        var X0 = vs[vi], Y0 = vs[vi + 1], Z0 = vs[vi + 2],
          X1 = mt[0] * X0 + mt[4] * Y0 + mt[8] * Z0 + mt[12], Y1 = mt[1] * X0 + mt[5] * Y0 + mt[9] * Z0 + mt[13],
          Z1 = mt[2] * X0 + mt[6] * Y0 + mt[10] * Z0 + mt[14];
        if (Y1 > wingUnderAt(X1, Z1) - 0.03) hit = true;
      }
      if (hit) break;
      open = ang;
    }
    clipTris(gridB, doorF, -0.03, 1e9, linB);          // (its lining a touch bigger, so no light shows round it)
    var lin0 = lining(paintSkin(linB, W, BL).solid), levels = [];
    for (var lv = 0; lv < DOOR_LEVELS; lv++) {
      var kk = lv / (DOOR_LEVELS - 1);
      levels.push({ b: flatten(b, kk), hb: flatten(hb, kk), g: flatten(painted.glass, kk), lin: flatten(lin0, kk) });
    }
    var hd = FLAT * ((hole.p[0] - top0[0]) * PN[0] + (hole.p[1] - top0[1]) * PN[1] + (hole.p[2] - top0[2]) * PN[2]);
    bot = addScaled(hole.p, PN, -hd);                  // (where the hole is once the door is open)
    var mo = hingeTurn(H, sign * open), pin = [mo[0] * bot[0] + mo[4] * bot[1] + mo[8] * bot[2] + mo[12],
      mo[1] * bot[0] + mo[5] * bot[1] + mo[9] * bot[2] + mo[13], mo[2] * bot[0] + mo[6] * bot[1] + mo[10] * bot[2] + mo[14]];
    return { b: b, hb: hb, g: painted.glass, lin: lin0, levels: levels, H: H, HH: { p: hp.p, axis: hp.n }, sign: sign, pin: pin, open: open };
  }
  function vlerp(a, c, t) { return [lerp(a[0], c[0], t), lerp(a[1], c[1], t), lerp(a[2], c[2], t)]; }
  function disc(b, p, n, r, col) {
    var e1 = norm3(cross3(n, Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), e2 = cross3(n, e1);
    for (var k = 0; k < 16; k++) {
      var a0 = k / 16 * Math.PI * 2, a1 = (k + 1) / 16 * Math.PI * 2;
      b.tri(p, addScaled(addScaled(p, e1, Math.cos(a0) * r), e2, Math.sin(a0) * r), addScaled(addScaled(p, e1, Math.cos(a1) * r), e2, Math.sin(a1) * r), col, n);
    }
  }

  // A point on the Alpha's skin: x along the body (feet, nose +), deg round it (0 = right side,
  // 90 = top, 180 = left side, 270 = bottom), `out` feet outside it (0.012 if not given),
  // with the outward direction there: { p, n }.
  var BODY_F = null;
  function bodyRaw(x, deg) {
    if (!BODY_F) {
      BODY_F = {};
      ["cy", "w", "up", "dn", "sq"].forEach(function (k) { BODY_F[k] = smoothCurve(ALPHA_BODY.x, ALPHA_BODY[k]); });
    }
    var F = BODY_F, a = deg * Math.PI / 180, e = 2 / F.sq(x), sn = Math.sin(a), cs = Math.cos(a);
    function pw(c) { return (c < 0 ? -1 : 1) * Math.pow(Math.abs(c), e); }
    return [x, F.cy(x) + pw(sn) * (sn > 0 ? F.up(x) : F.dn(x)), pw(cs) * F.w(x)];
  }
  function cross3(a, c) { return [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]]; }
  function addScaled(a, d, k) { return [a[0] + d[0] * k, a[1] + d[1] * k, a[2] + d[2] * k]; }
  function bodySkin(x, deg, out) {
    var p = bodyRaw(x, deg), ta = vsub(bodyRaw(x, deg + 0.5), bodyRaw(x, deg - 0.5)), tx = vsub(bodyRaw(x + 0.02, deg), bodyRaw(x - 0.02, deg)),
      n = norm3(cross3(ta, tx)), o = [0, p[1] - BODY_F.cy(x), p[2]];
    if (n[0] * o[0] + n[1] * o[1] + n[2] * o[2] < 0) n = [-n[0], -n[1], -n[2]];
    return { p: addScaled(p, n, out === undefined ? 0.012 : out), n: n };
  }

  // The small parts you look at on the walk-around: panel lines and doors, caps, vents and
  // breathers, antennas, hinges, seals, brakes, lights, tiedown rings. Most sit on the skin,
  // placed with skin(x, deg): x along the body (feet, nose +), deg round it (0 = right side,
  // 90 = top, 180 = left side, 270 = bottom). Where things are is from the school's checklist
  // and photos of the type, not measured on our airplanes.
  var BRAKE = {}, BRAKE_UP = 0.4, OIL = null, OIL_OPEN = 110, LAND = null, ROOF_TOP = null, FILLER = null;      // the airbrakes: built with the details, moved as one
  function alphaDetails(b, wingTop) {
    var D = hex("#3a3f45"), K = hex("#1a1a1a"), SEAM = hex("#9aa3ad"), MET = hex("#b9bec4"), TSEAM = hex("#b4bbc2"),
      RED = hex("#d22a2a"), W2 = hex("#dde2e7"), BRASS = hex("#b08a3e"), LENS = hex("#eef3f7");
    var skin = bodySkin, cross = cross3, add = addScaled;
    // A thin strip along the skin through [x, deg] points (panel lines, seals).
    function skinLine(pts, wid, col) {
      var P = [], i, k;
      for (i = 0; i < pts.length - 1; i++) for (k = 0; k < 6; k++) {
        P.push(skin(lerp(pts[i][0], pts[i + 1][0], k / 6), lerp(pts[i][1], pts[i + 1][1], k / 6)));
      }
      P.push(skin(pts[pts.length - 1][0], pts[pts.length - 1][1]));
      for (i = 0; i < P.length - 1; i++) {
        var A = P[i], C = P[i + 1], t = norm3(vsub(C.p, A.p)), sa = norm3(cross(A.n, t)), sc = norm3(cross(C.n, t)), h = wid / 2;
        b.quad(add(A.p, sa, -h), add(A.p, sa, h), add(C.p, sc, h), add(C.p, sc, -h), A.n, col);
      }
    }
    function skinRect(x0, x1, d0, d1, wid, col) { skinLine([[x0, d0], [x1, d0], [x1, d1], [x0, d1], [x0, d0]], wid, col); }
    // A panel laid on the skin (a cover, a sticker, an opening).
    function skinPatch(x0, x1, d0, d1, col, out) {
      var N = 6;
      for (var i = 0; i < N; i++) for (var j = 0; j < N; j++) {
        var xa = lerp(x0, x1, i / N), xb = lerp(x0, x1, (i + 1) / N), da = lerp(d0, d1, j / N), db = lerp(d0, d1, (j + 1) / N),
          q = [skin(xa, da, out || 0.008), skin(xb, da, out || 0.008), skin(xb, db, out || 0.008), skin(xa, db, out || 0.008)];
        [0, 1, 2, 0, 2, 3].forEach(function (k) { b.v(q[k].p, q[k].n, col); });
      }
    }
    // A flat round disc at p facing n (caps, lenses, holes).
    function disc(p, n, r, col) {
      var e1 = norm3(cross(n, Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), e2 = cross(n, e1);
      for (var k = 0; k < 16; k++) {
        var a0 = k / 16 * Math.PI * 2, a1 = (k + 1) / 16 * Math.PI * 2;
        b.tri(p, add(add(p, e1, Math.cos(a0) * r), e2, Math.sin(a0) * r), add(add(p, e1, Math.cos(a1) * r), e2, Math.sin(a1) * r), col, n);
      }
    }
    function skinDisc(x, deg, r, col, out) { var S = skin(x, deg, out || 0.014); disc(S.p, S.n, r, col); return S; }
    // A ring (tiedown rings): around the X axis (axis "x") or the Z axis (axis "z").
    function torus(c, R, r, axis, col) {
      b.surf(16, 8, function (u, v) {
        var a = u * Math.PI * 2, q = v * Math.PI * 2, m = R + r * Math.cos(q);
        return axis === "x" ? [c[0] + r * Math.sin(q), c[1] + m * Math.cos(a), c[2] + m * Math.sin(a)]
                            : [c[0] + m * Math.cos(a), c[1] + m * Math.sin(a), c[2] + r * Math.sin(q)];
      }, col);
    }
    function mirror(deg) { return 180 - deg; }
    // A real opening in the skin: a raised lip (rimCol) round a dark hole, with dark walls
    // going down to a black floor. The oval is ax feet along the body and ad degrees round it.
    // scoop (-1 to 1) raises the lip at the front (1) or the back (-1) and lowers it on the
    // other side, for air going in or out; 0 = the same all round.
    function hole(xc, dc, ax, ad, h, rimCol, scoop) {
      var S = [1.45, 1.22, 1.08, 1.0, 0.96, 0.9, 0.5, 0], O = [0, 0.55, 1, 0.8, 0.3, 0, 0, 0],      // (the floor sits on the skin; the lip makes the depth)
        WALL = hex("#24282c"), FLOOR = hex("#0a0b0c");
      b.surf(S.length - 1, 24, function (u, v) {
        var i = Math.round(u * (S.length - 1)), t = v * Math.PI * 2, c = Math.cos(t),
          k = scoop ? lerp(0.12, 1, Math.pow((1 + scoop * c) / 2, 0.8)) : 1;
        return skin(xc + S[i] * ax * c, dc + S[i] * ad * Math.sin(t), 0.004 + O[i] * h * k).p;
      }, function (p, u) { return u < 0.4 ? rimCol : u < 0.75 ? WALL : FLOOR; });
    }
    // An open pipe from p0 to p1: outer tube, a rim at the end and a dark inside.
    function pipe(p0, p1, r, col, rimCol) {
      var d = norm3(vsub(p1, p0)), e1 = norm3(cross(d, Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), e2 = cross(d, e1),
        L = vlen(vsub(p1, p0));
      function at(x, rr, a) { return add(add(add(p0, d, x), e1, Math.cos(a) * rr), e2, Math.sin(a) * rr); }
      var X = [0, L - 0.03, L, L, L - 0.02, L - 0.15, L - 0.15], R = [r, r, r * 0.97, r * 0.8, r * 0.78, r * 0.78, 0];
      b.surf(X.length - 1, 16, function (u, v) {
        var i = Math.round(u * (X.length - 1));
        return at(X[i], R[i], v * Math.PI * 2);
      }, function (p, u) { return u < 0.3 ? col : u < 0.55 ? rimCol : hex("#0b0b0c"); });
    }

    // Wing to fuselage seals: dark rubber where the wing sits on the cabin
    [72, 108].forEach(function (deg) { skinLine([[-1.0, deg], [0.3, deg], [1.2, deg], [2.05, deg]], 0.05, SEAM); });

    /* --- On top, behind the roof window (from the user's photos): the two parachute strap covers,
       long smooth white ridges from beside the window in to the boom, the GPS antenna between
       them (the red warning stickers behind: roofStickers) --- */
    // A smooth fairing fills the corner behind the wing: from its back edge down onto the body, and
    // rounded off forward under the wing. fairY: the body's top at x, z with that fairing on it.
    var TE = AW.le(0) - AW.c(0), FA = 0.6, FB = 1.05;                        // how far it goes forward and back
    function fairW(x) { return x > TE ? lerp(1.45, 1.2, clamp((x - TE) / FA, 0, 1)) : lerp(1.45, 0.55, Math.pow(clamp((TE - x) / FB, 0, 1), 0.7)); }
    function ease(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
    function fairY(x, z) {
      var lo = 10, hi = 90;
      for (var n = 0; n < 24; n++) { var m = (lo + hi) / 2; if (bodyRaw(x, m)[2] > Math.abs(z)) lo = m; else hi = m; }
      var y = roofToWing(function () { return bodyRaw(x, lo); })(0, lo / 360)[1], w = Math.abs(z) / fairW(x), e = wingTop(TE + 0.001, z),
        q = x > TE ? 0.6 : lerp(0.6, 0.3, ease((TE - x - 0.2) / (FB - 0.2))),              // how wide its flat middle is
        g = x > TE ? wingTop(x, z) - 0.05 * clamp((x - TE) / 0.1, 0, 1) : e + (e - wingTop(TE + 0.2, z)) / 0.2 * (TE - x) * 0.6;
      return y + Math.max(0, g - y) * (1 - ease(x > TE ? (x - TE) / FA : (TE - x) / FB)) * (1 - ease((w - q) / (1 - q)));
    }
    // The height of the airplane's top at x, z: the wing's, or the body's behind it.
    function topY(x, z) { return x > TE ? Math.max(fairY(x, z), wingTop(x, z)) : fairY(x, z); }
    // A smooth sheet of points lying on top of something (its light always from above).
    function sheet(nu, nv, fn, col) {
      var P = [], N = [], i, j;
      for (i = 0; i <= nu; i++) { P.push([]); for (j = 0; j <= nv; j++) P[i].push(fn(i / nu, j / nv)); }
      for (i = 0; i <= nu; i++) {
        N.push([]);
        for (j = 0; j <= nv; j++) {
          var n = cross(vsub(P[Math.min(nu, i + 1)][j], P[Math.max(0, i - 1)][j]), vsub(P[i][Math.min(nv, j + 1)], P[i][Math.max(0, j - 1)]));
          n = vlen(n) < 1e-9 ? [0, 1, 0] : norm3(n);
          N[i].push(n[1] < 0 ? [-n[0], -n[1], -n[2]] : n);
        }
      }
      for (i = 0; i < nu; i++) for (j = 0; j < nv; j++) {
        [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]].forEach(function (q) { b.v(P[q[0]][q[1]], N[q[0]][q[1]], col); });
      }
    }
    sheet(48, 56, function (u, v) {
      var x = lerp(TE + FA, TE - FB, u), w = v * 2 - 1, z = w * fairW(x);
      return [x, fairY(x, z) + 0.003 + 0.007 * Math.min(1, 6 * (1 - Math.abs(w)), 6 * (1 - u)), z];
    }, hex("#f4f6f8"));
    // (one smooth skin across the wing's back edge in the middle, so no step shows there)
    sheet(16, 24, function (u, v) {
      var x = lerp(TE + 0.4, TE - 0.3, u), z = lerp(-0.84, 0.84, v);
      return [x, topY(x, z) + 0.004 + 0.009 * Math.min(1, 5 * u, 5 * (1 - u), 5 * v, 5 * (1 - v)), z];
    }, hex("#f4f6f8"));
    // Where they run was measured from two of the user's photos (the camera worked out from the
    // window's corners, the GPS antenna and the RAMI base; the two photos agree to half an inch).
    // From beside the window each runs in and back, about 35 degrees to the middle line, well clear
    // of the RAMI antenna. The left one goes on past the GPS antenna, bends across the middle right
    // behind it and fades out; the right one stops sooner. I, O: inner and outer edge, [x, feet out].
    [{ sd: -1, h: 0.1, fade: 0.2,
       I: [[0.3, 1.27], [-0.1, 1.06], [-0.45, 0.85], [-0.8, 0.6], [-1.05, 0.42], [-1.23, 0.24], [-1.33, 0.06], [-1.36, 0], [-1.385, -0.06], [-1.42, -0.16], [-1.45, -0.22]],
       O: [[0.3, 1.46], [-0.07, 1.4], [-0.4, 1.19], [-0.8, 0.9], [-1.1, 0.66], [-1.4, 0.42], [-1.66, 0.21], [-1.715, 0.165], [-1.72, 0.1], [-1.7, -0.06], [-1.68, -0.17]] },
     { sd: 1, h: 0.08, fade: 0.12,
       I: [[0.3, 1.27], [-0.1, 1.06], [-0.45, 0.85], [-0.8, 0.6], [-1.05, 0.42], [-1.2, 0.345], [-1.3, 0.345], [-1.43, 0.37]],
       O: [[0.3, 1.45], [-0.07, 1.38], [-0.4, 1.16], [-0.8, 0.9], [-1.05, 0.74], [-1.22, 0.64], [-1.33, 0.59], [-1.43, 0.53]] }].forEach(function (Q) {
      var T = Q.I.map(function (p, k) { return k / (Q.I.length - 1); }), NS = 80, raw = [], smo = [], k, m;
      function crv(A, n) { return smoothCurve(T, A.map(function (p) { return p[n]; })); }
      var ix = crv(Q.I, 0), iz = crv(Q.I, 1), ox = crv(Q.O, 0), oz = crv(Q.O, 1);
      for (k = 0; k <= NS; k++) { m = k / NS; raw.push(topY((ix(m) + ox(m)) / 2, (iz(m) + oz(m)) / 2 * Q.sd)); }
      for (k = 0; k <= NS; k++) {                 // it runs straight over any small dip under it
        var t = 0, c = 0;
        for (m = -12; m <= 12; m++) if (k + m >= 0 && k + m <= NS) { t += raw[k + m]; c++; }
        smo.push(Math.max(0, t / c - raw[k]) * clamp(Math.min(k, NS - k) / 10, 0, 1));
      }
      function at(u, w, up) {                     // u along it (0 = front), w across (-1 = inner, 1 = outer edge)
        var r = (w + 1) / 2, x = lerp(ix(u), ox(u), r), z = lerp(iz(u), oz(u), r), f = u * NS, k0 = Math.min(NS - 1, Math.floor(f)),
          h = Q.h * ease(u / 0.22) * ease((1 - u) / Q.fade);
        return [x, topY(x, z) + 0.013 + up + (h + lerp(smo[k0], smo[k0 + 1], f - k0)) * Math.pow(Math.max(0, 1 - w * w), 0.8), Q.sd * z];
      }
      sheet(140, 24, function (u, v) { return at(u, v * 2 - 1, 0); }, hex("#f4f6f8"));
      // its fine seam: the left one's along the outer edge and round the corner, the right one's along the inner edge
      sheet(160, 1, function (u, v) { return at(lerp(0.1, 1, u), (Q.sd < 0 ? 1 : -1) * (1 + 0.09 * v), 0.006); }, hex("#8f979f"));
    });
    ROOF_TOP = topY;                                                          // (the stickers lie on it: roofStickers)
    // The GPS antenna: a white teardrop, round at the front, on a thin tan gasket, with its four
    // screw holes and the small oval mark on top.
    (function () {
      var GX = -0.925, HL = 0.235, HW = 0.135, WHT = hex("#f6f7f9"), y0 = (topY(GX + 0.2, 0) + topY(GX - 0.2, 0)) / 2 + 0.016, tilt = (topY(GX + 0.2, 0) - topY(GX - 0.2, 0)) / 0.4;
      function ring(a, r, up) {
        var c = Math.cos(a), x = HL * r * sgnPow(c, 0.9), z = HW * r * sgnPow(Math.sin(a), 0.85) * (c > 0 ? 1 : lerp(1, 0.45, Math.pow(-c, 1.6)));
        return [GX + x, y0 + tilt * x + up, z];
      }
      b.surf(3, 64, function (u, v) { return ring(v * Math.PI * 2, 1.02, [-0.03, -0.01, 0.01, 0.022][Math.round(u * 3)]); }, hex("#b39a62"));
      var R = [1, 1, 0.99, 0.965, 0.92, 0.85, 0.75, 0.6, 0.4, 0.2, 0.001], U = [0.02, 0.035, 0.05, 0.063, 0.073, 0.081, 0.087, 0.091, 0.093, 0.094, 0.094];
      b.surf(10, 64, function (u, v) { var k = Math.round(u * 10); return ring(v * Math.PI * 2, R[k], U[k]); }, WHT);
      function top(x, z, up) { return [GX + x, y0 + tilt * x + up, z]; }
      [[0.12, 0.062], [0.12, -0.062], [-0.11, 0.045], [-0.11, -0.045]].forEach(function (q) {
        disc(top(q[0], q[1], 0.0925), [0, 1, 0], 0.0135, hex("#c3c8cd")); disc(top(q[0], q[1], 0.094), [0, 1, 0], 0.007, hex("#7d8389"));
      });
      var INK = hex("#2a2d31"), i, M = 28;
      for (i = 0; i < M; i++) {
        var a0 = i / M * Math.PI * 2, a1 = (i + 1) / M * Math.PI * 2;
        b.rod(top(0.055 * Math.cos(a0), 0.032 * Math.sin(a0), 0.094), top(0.055 * Math.cos(a1), 0.032 * Math.sin(a1), 0.094), 0.0016, INK);
      }
      // "GPS", read from the left side of the airplane
      [[[1, 0.8, 0.8, 1], [0.8, 1, 0.2, 1], [0.2, 1, 0, 0.8], [0, 0.8, 0, 0.2], [0, 0.2, 0.2, 0], [0.2, 0, 1, 0], [1, 0, 1, 0.5], [1, 0.5, 0.55, 0.5]],
       [[0, 0, 0, 1], [0, 1, 1, 1], [1, 1, 1, 0.5], [1, 0.5, 0, 0.5]],
       [[1, 1, 0, 1], [0, 1, 0, 0.5], [0, 0.5, 1, 0.5], [1, 0.5, 1, 0], [1, 0, 0, 0]]].forEach(function (G, gi) {
        G.forEach(function (q) {
          function pt(x, y) { return top(0.034 - gi * 0.025 - x * 0.018, y * 0.026 - 0.013, 0.095); }
          b.rod(pt(q[0], q[1]), pt(q[2], q[3]), 0.0017, INK);
        });
      });
    })();
    /* --- Left fuselage: fuel filler cap (the tank is behind the seats) --- */
    // (a raised black screw cap with a ribbed grip, on a flat black ring: from the user's photo)
    (function () {
      var S = onRoof(FILL.x, FILL.z, 0), CAP = hex("#1d1f22"), e1 = norm3(cross(S.n, [0, 1, 0])), e2 = cross(S.n, e1);
      function at(o, r, a) { return add(add(add(S.p, S.n, o), e1, r * Math.cos(a)), e2, r * Math.sin(a)); }
      // what stays on the airplane: the flat ring, and the neck going down from it
      var R0 = [0.185, 0.185, 0.175, 0.122, 0.115, 0.112, 0.112], O0 = [-0.02, 0.015, 0.024, 0.026, 0.02, -0.04, -0.17];
      b.surf(6, 48, function (u, v) { var k = Math.round(u * 6); return at(O0[k], R0[k], v * Math.PI * 2); },
        function (p, u) { return u < 0.6 ? CAP : u < 0.75 ? hex("#3a3e43") : hex("#15171a"); });
      // the cap: its ribbed sides and top, the grip across it, and the threaded part under it
      var cap = new Builder(), R = [0, 0.09, 0.1, 0.1, 0.128, 0.122, 0.112, 0.085, 0.08, 0], O = [-0.075, -0.075, -0.07, 0.022, 0.026, 0.1, 0.12, 0.125, 0.112, 0.112];
      cap.surf(9, 72, function (u, v) {
        var k = Math.round(u * 9), rib = k === 4 || k === 5 ? (Math.round(v * 72) % 6 < 3 ? 1 : 0.91) : 1;
        return at(O[k], R[k] * rib, v * Math.PI * 2);
      }, function (p, u) { return u < 0.4 ? hex("#34383d") : CAP; });
      cap.rod(at(0.122, 0.075, Math.PI), at(0.122, 0.075, 0), 0.016, hex("#2c2f33"));
      // looking in: the tank's milky walls going down to the fuel (its level as on the gauge and
      // behind the head pad), the daylight from the filler lighting the middle of it
      // (the filler leans out to the side, so looking in you look in toward the middle: hit is the spot
      // on the fuel you see, and the tank reaches that way, its top staying just under the skin)
      var well = new Builder(), LV = 0.62, hit = add(S.p, S.n, (LV - S.p[1]) / S.n[1]), c = [lerp(S.p[0], hit[0], 0.6), LV, lerp(S.p[2], hit[2], 0.6)], WR = 0.42;
      well.surf(10, 40, function (u, v) {
        var a = v * Math.PI * 2, d = [Math.cos(a), 0, Math.sin(a)];
        if (u < 0.15) return add(add(S.p, S.n, -0.17), norm3(add(d, S.n, -(d[0] * S.n[0] + d[2] * S.n[2]))), 0.112);
        var x = c[0] + WR * Math.cos(a), z = c[2] + WR * Math.sin(a);
        return [x, lerp(Math.max(LV, topY(x, z) - 0.12), LV, (u - 0.2) / 0.8), z];
      }, function (p, u) { return mix3(hex("#8f8a78"), hex("#cfc8b2"), clamp(1 - u, 0, 1)); });
      for (var i = 0; i < 32; i++) for (var k = 0; k < 72; k++) {
        var q = [[i, k], [i + 1, k], [i + 1, k + 1], [i, k], [i + 1, k + 1], [i, k + 1]];
        q.forEach(function (g) {
          var r = g[0] / 32 * WR, a = g[1] / 72 * Math.PI * 2, x = c[0] + r * Math.cos(a), z = c[2] + r * Math.sin(a),
            d1 = Math.sqrt(Math.pow(x - hit[0] - 0.05, 2) + Math.pow(z - hit[2] + 0.04, 2)),
            col = mix3(hex("#7fb2e2"), hex("#2c5f92"), clamp(d1 / 0.26, 0, 1));
          col = mix3(col, hex("#e4f1fb"), 0.75 * Math.pow(clamp(1 - d1 / 0.075, 0, 1), 0.6));                         // the sky shining back off it
          well.v([x, LV, z], [0, 1, 0], col);
        });
      }
      // where the cap is laid while it's off: on the body right behind the filler
      FILLER = { p: S.p, n: S.n, cap: cap, well: well, rest: onRoof(FILL.x - 0.43, FILL.z + 0.12, 0.08).p };
      // and where you stand to look straight in
      var ey = add(add(S.p, S.n, 0.58), [-0.06, 0, 0], 1);
      WALK["fuel-in"] = { ang: Math.atan2(ey[2], ey[0]) * 180 / Math.PI, dist: Math.sqrt(ey[0] * ey[0] + ey[2] * ey[2]), up: ey[1] + 3.75, aim: S.p };
    })();

    /* --- Right fuselage: the parachute (BPRS) cover, a warning sticker (strap covers: on top, above) --- */
    skinPatch(-2.9, -1.36, 28, 50, W2);
    skinRect(-2.9, -1.36, 28, 50, 0.03, RED);
    skinPatch(-2.6, -2.25, 37, 46, RED, 0.01);
    // Fuel system breather: a short pipe out of the belly, behind the cabin
    var fb = skin(-1.3, 300, 0);
    b.rod(fb.p, add(fb.p, [0.1, -1, 0], 0.3), 0.025, MET);

    /* --- Main gear: each leg is one flat metal spring bar (wide fore and aft, thin). Its top
       end lies flat against the underside of the belly, running out from near the middle, and
       is held there by two bolts straight up through it into the body. Past the bolts it bends
       away from the belly in a smooth curve, then down and out to the inside of the wheel. --- */
    var GW = hex("#eef1f4"), NUT = hex("#c9ced3"), THR = hex("#7d8389"), GX = 0.6, GT = 0.035;
    // The underside of the body at GX, z feet out from the middle (its height there).
    function bellyY(z) {
      bodyRaw(GX, 0);
      var F = BODY_F, q = F.sq(GX), r = Math.min(0.999, Math.pow(Math.abs(z) / F.w(GX), q));
      return F.cy(GX) - F.dn(GX) * Math.pow(1 - r, 1 / q);
    }
    function bez(P, t) {
      var s = 1 - t;
      return [0, 1, 2].map(function (k) { return s * s * s * P[0][k] + 3 * s * s * t * P[1][k] + 3 * s * t * t * P[2][k] + t * t * t * P[3][k]; });
    }
    // The bar's centre line for one side: a point for u from 0 (its inner end, under the belly)
    // to 1 (its foot, below the axle), spaced evenly along it. FLAT_U = where the flat part ends.
    var GEAR_PATH = {}, FLAT_U = 0;
    function gearPath(sd) {
      if (GEAR_PATH[sd]) return GEAR_PATH[sd];
      var pts = [], z0 = 0.3, z1 = 0.95, i;
      for (i = 0; i <= 16; i++) { var z = lerp(z0, z1, i / 16); pts.push([GX, bellyY(z) - GT - 0.004, sd * z]); }
      var A = pts[pts.length - 1], tg = norm3(vsub(A, pts[pts.length - 2])),
        CP = [A, add(A, tg, 0.45), [GX, -2.45, sd * 2.27], [GX, -3.3, sd * 2.27]];
      for (i = 1; i <= 60; i++) pts.push(bez(CP, i / 60));
      var L = [0];
      for (i = 1; i < pts.length; i++) L.push(L[i - 1] + vlen(vsub(pts[i], pts[i - 1])));
      var tot = L[L.length - 1];
      FLAT_U = L[16] / tot;
      return (GEAR_PATH[sd] = function (u) {
        var d = clamp(u, 0, 1) * tot, k = 1;
        while (k < L.length - 1 && L[k] < d) k++;
        var f = (d - L[k - 1]) / (L[k] - L[k - 1] || 1);
        return vlerp(pts[k - 1], pts[k], f);
      });
    }
    [1, -1].forEach(function (sd) {
      var path = gearPath(sd);
      // The bar: a rounded flat section along the path, its wide side fore and aft
      b.surf(70, 20, function (u, v) {
        var c = path(u), tg = norm3(vsub(path(Math.min(1, u + 0.005)), path(Math.max(0, u - 0.005)))),
          nn = norm3(cross3([1, 0, 0], tg)), a = v * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a),
          wid = u < FLAT_U ? 0.17 : lerp(0.17, 0.13, (u - FLAT_U) / (1 - FLAT_U)),
          ex = (ca < 0 ? -1 : 1) * Math.pow(Math.abs(ca), 0.4), ey = (sa < 0 ? -1 : 1) * Math.pow(Math.abs(sa), 0.4),
          end = u > 0.96 ? Math.sqrt(Math.max(0, 1 - Math.pow((u - 0.96) / 0.04, 2))) : 1,     // rounded foot below the axle
          beg = u < 0.03 ? Math.sqrt(Math.max(0, 1 - Math.pow((0.03 - u) / 0.03, 2))) : 1;     // and a rounded inner end
        return [c[0] + ex * wid * Math.max(end * beg, 0.3), c[1], c[2]].map(function (q, k) { return q + nn[k] * ey * GT; });
      }, GW);
      // The two bolts up through the flat part, one in front of the other across the bar:
      // under it, a washer, a hex nut and the bolt's end
      [-0.085, 0.085].forEach(function (dx) {
        var z = 0.62, X = GX + dx, y = bellyY(z) - 2 * GT - 0.006, p = [X, y, sd * z], dn = [0, -1, 0];
        disc(p, dn, 0.052, NUT);
        b.surf(4, 6, function (u, v) {
          var a = v * Math.PI * 2 + Math.PI / 6;
          return [X + 0.04 * Math.cos(a), y - 0.04 * u, sd * z + 0.04 * Math.sin(a)];
        }, NUT);
        disc([X, y - 0.04, sd * z], dn, 0.04, NUT);
        b.rod([X, y - 0.035, sd * z], [X, y - 0.065, sd * z], 0.02, THR);
      });
    });

    /* --- Belly: the transponder fin (a plain white swept blade),
       tiedown under the tail --- */
    // A flat part in the airplane's middle plane: outline Q ([x, y] round the edge), T thick.
    function flatPart(Q, T, col) {
      [T, -T].forEach(function (z) {
        var m = [0, 0];
        Q.forEach(function (q) { m[0] += q[0] / Q.length; m[1] += q[1] / Q.length; });
        for (var i = 0; i < Q.length; i++) {
          var a = [m[0], m[1], z], c = [Q[i][0], Q[i][1], z], d = [Q[(i + 1) % Q.length][0], Q[(i + 1) % Q.length][1], z], n = [0, 0, z > 0 ? 1 : -1];
          if (z > 0) { b.v(a, n, col); b.v(c, n, col); b.v(d, n, col); } else { b.v(a, n, col); b.v(d, n, col); b.v(c, n, col); }
        }
      });
      for (var i = 0; i < Q.length; i++) {
        var p0 = Q[i], p1 = Q[(i + 1) % Q.length], e = norm3([p0[1] - p1[1], p1[0] - p0[0], 0]);
        b.quad([p0[0], p0[1], -T], [p1[0], p1[1], -T], [p1[0], p1[1], T], [p0[0], p0[1], T], e, col);
      }
    }
    // (from the user's photo: the same white as the belly and growing smoothly out of it, with no
    // separate base. Its front edge sweeps back to a narrow foot and its back edge is hollowed. No
    // rod or whip on it: the user checked the real airplane)
    (function () {
      var X0 = -1.93, WHT = hex("#f4f6f8"), TK = [0, 0.06, 0.18, 0.35, 0.5, 0.7, 1],
        front = smoothCurve(TK, [0.05, -0.02, -0.1, -0.18, -0.245, -0.325, -0.43]),
        back = smoothCurve(TK, [-0.56, -0.48, -0.415, -0.395, -0.4, -0.425, -0.49]),
        TIP = skin(X0 - 0.2, 270, 0).p[1] - 0.4;
      function at(t, v) {
        var a = v * Math.PI * 2, f = front(t), k = back(t), x = X0 + (f + k) / 2 + (f - k) / 2 * Math.cos(a),
          th = 0.02 + 0.09 * Math.pow(1 - t, 9);
        return [x, lerp(skin(x, 270, 0).p[1] + 0.012, TIP, t), th * Math.sin(a) * Math.sqrt(Math.abs(Math.sin(a)))];
      }
      b.surf(26, 32, function (u, v) { return at(u, v); }, WHT);
      var foot = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(function (k) { return at(1, k / 12); }), m = [0, 0, 0];
      foot.forEach(function (p) { for (var k = 0; k < 3; k++) m[k] += p[k] / 12; });
      foot.forEach(function (p, k) { b.tri(m, p, foot[(k + 1) % 12], WHT, [0, -1, 0]); });
    })();
    // The static ports: a red sticker with a white ring round the small hole, low on each side
    [235, 305].forEach(function (dg) {
      var S = skinDisc(-2.35, dg, 0.085, RED, 0.012);
      disc(add(S.p, S.n, 0.002), S.n, 0.05, hex("#f6f6f2"));
      disc(add(S.p, S.n, 0.004), S.n, 0.032, RED);
      disc(add(S.p, S.n, 0.006), S.n, 0.012, hex("#0b0c0d"));
    });
    // The outside air temperature probe: a short metal stem out of a black grommet, on the left
    // side under the wing's trailing edge, beside the flaperon
    var oat = skin(-0.95, 132, 0.01);
    disc(oat.p, oat.n, 0.055, K);
    b.rod(add(oat.p, oat.n, 0.005), add(oat.p, oat.n, 0.045), 0.045, K);
    b.rod(add(oat.p, oat.n, 0.04), add(add(oat.p, oat.n, 0.28), [0, -1, 0], 0.1), 0.017, MET);
    var tb = skin(-10.9, 270, 0).p;
    b.rod(tb, add(tb, [0, -1, 0], 0.12), 0.03, MET);
    torus(add(tb, [0, -1, 0], 0.2), 0.09, 0.022, "z", MET);
    // Tail bumper plate: a small square of metal under the boom, behind the tiedown. The tail rests on it
    // when you push the tail down to check the tailplane's attach screw.
    var bp = skin(-11.95, 270, 0).p;
    b.box(bp[0], bp[1] - 0.02, 0, 0.42, 0.07, 0.36, hex("#e3e6e9"));             // its base on the boom
    // and the plate hanging down: swept back, its front edge raked and its corners cut, not a
    // plain rectangle (side view, x back from bp, y down)
    (function () {
      var PC = hex("#e3e6e9"), T = 0.035, Q = [[0.3, 0], [0.24, -0.06], [0.06, -0.4], [-0.02, -0.45], [-0.3, -0.45], [-0.34, -0.41], [-0.3, 0]];
      var P = Q.map(function (q) { return [bp[0] + q[0], bp[1] - 0.03 + q[1]]; });
      [T, -T].forEach(function (z) {                                   // the two faces (fans)
        for (var i = 1; i + 1 < P.length; i++) {
          var a = [P[0][0], P[0][1], z], c = [P[i][0], P[i][1], z], d = [P[i + 1][0], P[i + 1][1], z], n = [0, 0, z > 0 ? 1 : -1];
          if (z > 0) { b.v(a, n, PC); b.v(c, n, PC); b.v(d, n, PC); } else { b.v(a, n, PC); b.v(d, n, PC); b.v(c, n, PC); }
        }
      });
      for (var i = 0; i < P.length; i++) {                               // its edges
        var p0 = P[i], p1 = P[(i + 1) % P.length], e = norm3([p0[1] - p1[1], p1[0] - p0[0], 0]);
        b.quad([p0[0], p0[1], -T], [p1[0], p1[1], -T], [p1[0], p1[1], T], [p0[0], p0[1], T], e, PC);
      }
      [T + 0.002, -T - 0.002].forEach(function (z) {                     // a small hole near its foot
        disc([bp[0] - 0.12, bp[1] - 0.36, z], [0, 0, z > 0 ? 1 : -1], 0.025, hex("#2a2d31"));
      });
    })();

    /* --- Cowling: seams and fasteners, oil and coolant door, inlets and outlets --- */
    var ring = [];
    for (var dg = -90; dg <= 270; dg += 15) ring.push([4.35, dg]);
    skinLine(ring, 0.03, SEAM);                                               // cowling to firewall
    skinLine([[4.35, 0], [6.1, 0]], 0.025, SEAM);                             // upper and lower halves
    skinLine([[4.35, 180], [6.1, 180]], 0.025, SEAM);
    [4.6, 5.05, 5.5, 5.95].forEach(function (x) {                               // quarter-turn fasteners
      skinDisc(x, 7, 0.035, D); skinDisc(x, 173, 0.035, D);
    });
    [-60, 0, 60, 120, 180, 240].forEach(function (deg) { if (intakeF.apply(null, skin(4.48, deg, 0).p) < -0.3) skinDisc(4.48, deg, 0.035, D); });
    // A round access hatch high on the left of the cowling (the right one is the oil door: OIL)
    [162].forEach(function (dg) {
      var hc = [];                                                          // round access hatch
      for (var hk = 0; hk <= 24; hk++) { var ht = hk / 24 * Math.PI * 2; hc.push([5.0 + 0.2 * Math.cos(ht), dg + 22 * (dg < 90 ? 1 : -1) + 9.5 * Math.sin(ht)]); }
      skinLine(hc, 0.018, SEAM);
    });
    // The oil door, high on the right of the cowling at the front: a round flap hinged along its top edge
    // with a little push-button knob; behind it, a dark hole with the oil tank's yellow
    // dipstick handle in it. The flap and the dipstick move (OIL).
    var OX = 5.0, OD = 40, ORD = 9.5, OR_ = 0.2, ON = skin(OX, OD, 0).n;
    var oHole = [];
    for (var oh = 0; oh <= 24; oh++) { var ot = oh / 24 * Math.PI * 2; oHole.push([OX + OR_ * Math.cos(ot), OD + ORD * Math.sin(ot)]); }
    skinLine(oHole, 0.018, SEAM);
    var hb0 = skin(OX, OD, 0.003);
    disc(hb0.p, hb0.n, 0.19, hex("#0c0d0e"));                                   // the hole behind the flap
    var flap = new Builder(), OW = hex("#f4f6f8");
    flap.surf(8, 24, function (u, v) {
      var a = v * Math.PI * 2;
      return skin(OX + u * OR_ * 0.97 * Math.cos(a), OD + u * ORD * 0.97 * Math.sin(a), 0.016).p;
    }, OW);
    flap.surf(8, 24, function (u, v) {                                              // its inside, grey
      var a = -v * Math.PI * 2;
      return skin(OX + u * OR_ * 0.97 * Math.cos(a), OD + u * ORD * 0.97 * Math.sin(a), 0.006).p;
    }, hex("#8d9399"));
    var kn = skin(OX + 0.12, OD - 4, 0.016);                                         // the push knob
    disc(kn.p, kn.n, 0.03, hex("#1a1a1a")); var kn2 = skin(OX + 0.12, OD - 4, 0.028); disc(kn2.p, kn2.n, 0.02, hex("#3a3d41"));
    var stick = new Builder(), YEL = hex("#f0b81e"), sc = skin(OX, OD, -0.04).p, sn_ = skin(OX, OD, 0).n,
      sx = norm3(vsub(skin(OX + 0.1, OD, 0).p, skin(OX - 0.1, OD, 0).p));
    stick.rod(addScaled(sc, sx, -0.08), addScaled(sc, sx, 0.08), 0.022, YEL);       // the T-handle
    stick.rod(sc, addScaled(sc, sn_, -0.8), 0.012, hex("#c9cdd2"));                   // the stick, down into the tank
    stick.rod(addScaled(sc, sn_, -0.66), addScaled(sc, sn_, -0.72), 0.016, hex("#3a3d41"));  // the min-max marks
    stick.rod(addScaled(sc, sn_, -0.72), addScaled(sc, sn_, -0.8), 0.014, hex("#6b5a2a"));  // oil on its tip
    OIL = { flap: flap, stick: stick, n: sn_,
            H: { p: skin(OX, OD + ORD, 0.016).p, axis: norm3(vsub(skin(OX + 0.2, OD + ORD, 0).p, skin(OX - 0.2, OD + ORD, 0).p)) } };
    // Air inlets either side of the spinner, and the big wide one in the chin under it: each
    // a real opening with a rounded lip
    var CW = hex("#eef1f4");
    // (all real openings cut in the skin, with dark walls going in: INTAKES, intakeWalls) and
    // behind them, under the cowling in front of the nose leg, the wide cooling air outlet
    intakeWalls(b);
    // A smooth raised hood on the cowling, from X0 back to X1 at the front, D degrees round
    // (DS either side), rising to H at the front, where it opens forward over a dark mouth.
    function hood(X0, X1, D, DS, H, MB) {     // MB: how far back the mouth slopes (so it shows from the side)
      var NX = 16, NS = 16, SC = hex("#f4f6f8"), MOUTH = hex("#08090a");
      function hgt(t, s) { return 0.004 + H * Math.pow(t, 0.6) * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(s), 3)), 0.6); }
      function at(t, s, extra) { return skin(lerp(X0, X1, t), D + DS * s, hgt(t, s) + (extra || 0)).p; }
      for (var i = 0; i < NX; i++) for (var j = 0; j < NS; j++) {
        var t0 = i / NX, t1 = (i + 1) / NX, s0 = -1 + 2 * j / NS, s1 = -1 + 2 * (j + 1) / NS;
        b.quad(at(t0, s0), at(t1, s0), at(t1, s1), at(t0, s1), skin(lerp(X0, X1, (t0 + t1) / 2), D + DS * (s0 + s1) / 2, 0).n, SC);
      }
      // the rounded lip over the mouth, and the dark mouth under it
      for (j = 0; j < NS; j++) {
        s0 = -1 + 2 * j / NS; s1 = -1 + 2 * (j + 1) / NS;
        b.quad(at(1, s0), at(1, s1), skin(X1 - (MB || 0), D + DS * s1, 0.004).p, skin(X1 - (MB || 0), D + DS * s0, 0.004).p, [1, 0, 0], MOUTH);
        b.rod(at(1, s0, -0.012), at(1, s1, -0.012), 0.014, SC);
      }
    }
    hood(5.05, 5.85, 90, 12, 0.17);        // the radiator scoop on top
    hood(5.75, 6.42, 335, 24, 0.2, 0);        // the air inlet low on the airplane's right side only (your left as you face the engine), right behind the spinner
    // A row of small vent holes in the chin
    [5.45, 5.6, 5.75, 5.9].forEach(function (x) { hole(x, 258, 0.025, 2.2, 0.01, CW); });
    // Exhaust: a dark pipe out of the bottom of the cowling, right of the nose leg
    var ex = skin(5.35, 302, 0).p;
    pipe(add(ex, [0, 1, 0], 0.08), add(add(ex, [0, -1, 0], 0.22), [-1, 0, 0], 0.08), 0.075, hex("#45484c"), hex("#8e9399"));
    // Landing light: a black LED lamp under the cowling, left of the nose leg, facing ahead
    var lp = skin(5.3, 248, 0).p, lc = [lp[0] + 0.02, lp[1] - 0.12, lp[2]];
    b.box(lc[0] - 0.05, lp[1] - 0.04, lc[2], 0.08, 0.12, 0.05, K);                        // its bracket
    b.rod([lc[0] - 0.08, lc[1], lc[2]], [lc[0] + 0.06, lc[1], lc[2]], 0.1, hex("#141516"));
    disc([lc[0] + 0.161, lc[1], lc[2]], [1, 0, 0], 0.085, hex("#2a2c2f"));
    [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(function (q) {
      disc([lc[0] + 0.165, lc[1] + q[0] * 0.037, lc[2] + q[1] * 0.037], [1, 0, 0], 0.028, LENS);
    });
    LAND = [lc[0] + 0.17, lc[1], lc[2]];
    // Oil system breather and the fuel drain (gascolator) under the cowling
    var ob = skin(4.15, 258, 0); b.rod(ob.p, add(ob.p, [0, -1, 0], 0.28), 0.022, MET);
    var fd = skin(4.0, 276, 0); b.rod(fd.p, add(fd.p, [0, -1, 0], 0.16), 0.03, BRASS);
    ellipsoid(b, add(fd.p, [0, -1, 0], 0.17), 0.04, 0.03, 0.04, BRASS);

    /* --- Nose gear: shock absorber and fork --- */
    var NW = hex("#f1f3f5");
    // (straight down through the chin, in front of the cooling air opening, so it stays clear)
    b.rod([5.2, -1.6, 0], [5.2, -2.3, 0], 0.085, NW);                        // strut, white like the cowling
    b.rod([5.2, -2.3, 0], [5.2, -2.38, 0], 0.07, K);                          // rubber collar
    b.rod([5.2, -2.38, 0], [5.21, -2.6, 0], 0.045, MET);                      // chrome piston
    b.box(5.21, -2.66, 0, 0.2, 0.09, 0.64, NW);                               // fork crown
    [1, -1].forEach(function (sd) {
      b.box(5.25, -2.92, sd * 0.29, 0.14, 0.5, 0.04, NW);                     // fork legs, either side of the wheel
      disc([5.3, -3.2, sd * 0.315], [0, 0, sd], 0.05, MET);                   // axle nuts
    });

    /* --- Main gear, inside of each wheel: a slotted steel brake disc in front of the red hub,
       the copper brake caliper gripping it behind the leg, its brake line, and where the leg
       holds the axle: a big hex nut and four small bolts --- */
    [1, -1].forEach(function (sd) {
      var z = sd * 2.36, CX = 0.6, CY = -3.15, STEEL = hex("#c3c8cd"), COP = hex("#b9532a"), N = 36;
      for (var k = 0; k < N; k++) {                                    // the disc: a ring with slots through it
        var a0 = k / N * Math.PI * 2, a1 = (k + 1) / N * Math.PI * 2, slot = k % 3 === 1;
        [[0.17, 0.205], [0.205, 0.245], [0.245, 0.285]].forEach(function (rr, j) {
          if (slot && j === 1) return;
          [z - 0.012, z + 0.012].forEach(function (zz) {
            b.quad([CX + rr[0] * Math.cos(a0), CY + rr[0] * Math.sin(a0), zz], [CX + rr[1] * Math.cos(a0), CY + rr[1] * Math.sin(a0), zz],
                   [CX + rr[1] * Math.cos(a1), CY + rr[1] * Math.sin(a1), zz], [CX + rr[0] * Math.cos(a1), CY + rr[0] * Math.sin(a1), zz],
                   [0, 0, zz < z ? -1 : 1], STEEL);
          });
        });
      }
      [0, 1, 2, 3, 4, 5].forEach(function (k) {                          // the hub's bolts, inside the disc
        var a = k / 6 * Math.PI * 2;
        disc([CX + 0.12 * Math.cos(a), CY + 0.12 * Math.sin(a), z - sd * 0.016], [0, 0, -sd], 0.018, MET);
      });
      // The caliper: a rounded copper block over the disc's back edge, its two pistons' bolts
      // and the bleed nipple on top
      var ca = 2.55, cpx = CX + 0.235 * Math.cos(ca), cpy = CY + 0.235 * Math.sin(ca);
      ellipsoid(b, [cpx, cpy, z], 0.1, 0.13, 0.075, COP);
      b.box(cpx - 0.02, cpy, z, 0.12, 0.2, 0.11, COP);
      [-0.05, 0.05].forEach(function (dy) { disc([cpx - 0.02, cpy + dy, z - sd * 0.057], [0, 0, -sd], 0.017, MET); });
      b.rod([cpx, cpy + 0.12, z], [cpx + 0.02, cpy + 0.17, z], 0.012, MET);
      // The brake line: from the caliper up the back edge of the leg, into the belly
      var gp = gearPath(sd), prev = [cpx + 0.02, cpy + 0.17, z];
      for (var bu = 0.86; bu >= FLAT_U + 0.05; bu -= 0.05) {
        var bp = gp(bu), nx = [bp[0] - lerp(0.17, 0.13, (bu - FLAT_U) / (1 - FLAT_U)) - 0.02, bp[1], bp[2]];
        b.rod(prev, nx, 0.014, K); prev = nx;
      }
      // The axle: a washer, a big hex nut and the axle end, on the leg's inside face
      var az = sd * 2.23;
      disc([CX, CY, az], [0, 0, -sd], 0.075, NUT);
      b.surf(6, 6, function (u, v) {                                    // a six-sided nut
        var a = v * Math.PI * 2 + Math.PI / 6, rr = 0.058 * (u > 0 && u < 1 ? 1 : 0.6);
        return [CX + rr * Math.cos(a), CY + rr * Math.sin(a), az - sd * 0.07 * u];
      }, NUT);
      b.rod([CX, CY, az - sd * 0.06], [CX, CY, az - sd * 0.1], 0.03, THR);
      [[-0.06, 0.15], [0.06, 0.15], [-0.06, -0.12], [0.06, -0.12]].forEach(function (q) {   // four small bolts
        disc([CX + q[0], CY + q[1], az - sd * 0.002], [0, 0, -sd], 0.022, NUT);
        disc([CX + q[0], CY + q[1], az - sd * 0.006], [0, 0, -sd], 0.012, THR);
      });
    });

    /* --- Wings: flaperon hinges and gap seals, airbrakes, drain holes, tiedown rings,
           the stall warning vane, strobes beside the nav lights --- */
    function wx(s, xa) { var as = Math.abs(s); return AW.le(as) - xa * AW.c(as); }
    function wingBot(x, s) {
      var as = Math.abs(s), c = AW.c(as), xa = clamp((AW.le(as) - x) / c, 0, 1);
      return AW.y0 + AW.rise * as - foilThick(xa) * AW.tt * c + 0.03 * c * 4 * xa * (1 - xa) * AW.camber;
    }
    // A thin strip on the top (top = true) or bottom of the wing through [xa, s] points.
    function wingLine(top, pts, wid, col) {
      var P = [], i, k;
      for (i = 0; i < pts.length - 1; i++) for (k = 0; k < 8; k++) {
        var s0 = lerp(pts[i][1], pts[i + 1][1], k / 8), x0 = wx(s0, lerp(pts[i][0], pts[i + 1][0], k / 8));
        P.push([x0, top ? wingTop(x0, s0) + 0.014 : wingBot(x0, s0) - 0.014, s0]);
      }
      var sl = pts[pts.length - 1][1], xl = wx(sl, pts[pts.length - 1][0]);
      P.push([xl, top ? wingTop(xl, sl) + 0.014 : wingBot(xl, sl) - 0.014, sl]);
      for (i = 0; i < P.length - 1; i++) {
        var t = norm3(vsub(P[i + 1], P[i])), sv = norm3(cross([0, 1, 0], t)), h = wid / 2;
        b.quad(add(P[i], sv, -h), add(P[i], sv, h), add(P[i + 1], sv, h), add(P[i + 1], sv, -h), [0, top ? 1 : -1, 0], col);
      }
    }
    function wingPatch(top, xa0, xa1, s0, s1, col) {
      var N = 4;
      for (var i = 0; i < N; i++) {
        var sa = lerp(s0, s1, i / N), sb = lerp(s0, s1, (i + 1) / N), P = [];
        [[xa0, sa], [xa1, sa], [xa1, sb], [xa0, sb]].forEach(function (q) {
          var x = wx(q[1], q[0]);
          P.push([x, top ? wingTop(x, q[1]) + 0.01 : wingBot(x, q[1]) - 0.01, q[1]]);
        });
        b.quad(P[0], P[1], P[2], P[3], [0, top ? 1 : -1, 0], col);
      }
    }
    // the fine seam where each wing joins the middle part over the cabin, top and bottom
    [1, -1].forEach(function (sd) {
      [true, false].forEach(function (top) {
        wingLine(top, [0.004, 0.02, 0.06, 0.14, 0.3, 0.5, AW.hinge].map(function (xa) { return [xa, sd * AW.inner]; }), 0.022, hex("#c6ccd2"));
      });
    });
    [1, -1].forEach(function (sd) {
      wingLine(true, [[AW.hinge - 0.02, sd * (AW.inner + 0.05)], [AW.hinge - 0.02, sd * (AW.outer - 0.05)]], 0.028, TSEAM);   // the flaperon's gap seal: thin and light, like the elevator's
      // Underneath it's clean (the flaperon hinges are inside): just the flaperon's gap, along
      // the span and across its inner and outer ends, and an oval inspection cover by the tip
      var GAP = hex("#6d747b");
      wingLine(false, [[AW.hinge - 0.01, sd * (AW.inner + 0.02)], [AW.hinge - 0.01, sd * (AW.outer - 0.02)]], 0.035, GAP);
      [AW.inner + 0.02, AW.outer - 0.02].forEach(function (s) { wingLine(false, [[AW.hinge - 0.01, sd * s], [0.985, sd * s]], 0.03, GAP); });
      var OV = [];
      for (var oa = 0; oa <= 24; oa++) {
        var t = oa / 24 * Math.PI * 2;
        OV.push([0.3 + 0.075 * Math.cos(t), sd * (15.2 + 0.75 * Math.sin(t))]);
      }
      wingLine(false, OV, 0.03, GAP);
      [0, 6, 12, 18].forEach(function (k) {                                   // its screws
        var q = OV[k], x = wx(q[1], q[0]) , y = wingBot(x, q[1]);
        disc([x, y - 0.016, q[1]], [0, -1, 0], 0.018, MET);
      });
      // Airbrake: its slot's outline on top of the wing (the airbrake itself moves: BRAKE)
      wingLine(true, [[0.36, sd * 4.5], [0.36, sd * 8.5], [0.5, sd * 8.5], [0.5, sd * 4.5], [0.36, sd * 4.5]], 0.025, D);
      // The airbrake, closed: a white lid flush with the wing; under it, hidden in the wing, three
      // orange rails on black posts that rise straight up out of the slot when it opens
      var bk = new Builder(), OR = hex("#f2602c"), NS = 10;
      for (var bi = 0; bi < NS; bi++) {
        var bs0 = sd * lerp(4.55, 8.45, bi / NS), bs1 = sd * lerp(4.55, 8.45, (bi + 1) / NS), bsm = (bs0 + bs1) / 2,
          bcl = AW.c(Math.abs(bsm)), bx = wx(bsm, 0.43), by = wingTop(bx, bsm), bw = 0.13 * bcl, bl = Math.abs(bs1 - bs0) + 0.004;
        bk.box(bx, by + 0.006, bsm, bw, 0.012, bl, W2);                          // the lid's top, flush with the wing
        bk.box(bx, by - 0.025, bsm, bw * 0.9, 0.05, bl, OR);                       // the top rail under it
        [[0.13, 0.02], [0.23, -0.015], [0.33, 0.01]].forEach(function (r) {        // three rails, staggered a little
          bk.box(bx + r[1], by - r[0], bsm, 0.035, 0.055, bl, OR);
        });
      }
      [4.9, 6.5, 8.1].forEach(function (ps) {                                      // the black posts
        var px = wx(sd * ps, 0.43), py = wingTop(px, sd * ps);
        bk.box(px, py - 0.2, sd * ps, 0.05, 0.38, 0.035, K);
      });
      BRAKE[sd < 0 ? "L" : "R"] = bk;
      // Water drain holes underneath, near the back of the fixed part
      [3.5, 8, 12.5, 15.5].forEach(function (s) {
        var x = wx(s, 0.68); disc([x, wingBot(x, sd * s) - 0.012, sd * s], [0, -1, 0], 0.025, K);
      });
      // Tiedown ring under the wing
      var tx = wx(9, 0.35), ty = wingBot(tx, sd * 9);
      b.rod([tx, ty, sd * 9], [tx, ty - 0.12, sd * 9], 0.03, MET);
      torus([tx, ty - 0.2, sd * 9], 0.09, 0.022, "z", MET);
    });
    // The doors' holding pins: a tiny pin under each wing that clicks through the little hole in
    // the open door's window.
    [1, -1].forEach(function (sd) {
      var pn = doorParts(sd).pin, wy = wingBot(pn[0], pn[2]), y1 = pn[1] - 0.035;
      ellipsoid(b, [pn[0], wy, pn[2]], 0.05, 0.016, 0.05, MET);
      b.rod([pn[0], wy + 0.02, pn[2]], [pn[0], y1, pn[2]], 0.015, MET);
      ellipsoid(b, [pn[0], y1, pn[2]], 0.025, 0.02, 0.025, D);
    });
    // Stall warning vane on the left wing's leading edge
    var sv = wx(-6, 0.0);
    b.box(sv + 0.03, wingBot(sv, -6) - 0.03, -6, 0.1, 0.012, 0.08, MET);
    b.box(sv - 0.03, wingBot(sv, -6) - 0.02, -6, 0.08, 0.03, 0.16, hex("#8d9399"));

    /* --- Tail: rudder hinge line and hinges, elevator gap seal, hinges and U-piece, fin beacon --- */
    // (very thin, only a shade darker than the paint: you spot them up close, as on the real one)
    var FIT = hex("#d3d8dd");
    [1, -1].forEach(function (sd) {                                   // the rudder's seam, both sides
      var P = [];
      for (var y = -0.1; y <= 3.5; y += 0.18) { var h = finSide(y, 0.5).hinge, q = finSide(y, h); P.push([q.x, y, sd * (q.z + 0.006)]); }
      for (var i = 0; i < P.length - 1; i++) {
        b.quad(add(P[i], [1, 0, 0], -0.011), add(P[i], [1, 0, 0], 0.011), add(P[i + 1], [1, 0, 0], 0.011), add(P[i + 1], [1, 0, 0], -0.011), [0, 0, sd], TSEAM);
      }
    });
    function tx2(s, xa) { var as = Math.abs(s); return AT.le(as) - xa * AT.c(as); }
    [1, -1].forEach(function (sd) {                                   // the elevator's seal, top and bottom
      [1, -1].forEach(function (tb2) {
        var P = [], xa = AT.hinge - 0.02, n = 14;
        for (var i = 0; i <= n; i++) {
          var s = lerp(AT.inner + 0.05, AT.outer, i / n);
          P.push([tx2(s, xa), AT.y0 + tb2 * (foilThick(xa) * AT.tt * AT.c(s) + 0.005), sd * s]);
        }
        for (i = 0; i < n; i++) b.quad(add(P[i], [1, 0, 0], -0.014), add(P[i], [1, 0, 0], 0.014), add(P[i + 1], [1, 0, 0], 0.014), add(P[i + 1], [1, 0, 0], -0.014), [0, tb2, 0], TSEAM);
      });
    });
    // The elevator's U-piece: where its push rod comes up the fin and drives the elevator
    var ux = tx2(0, AT.hinge);
    b.box(ux - 0.05, AT.y0 - 0.12, 0, 0.26, 0.05, 0.28, FIT);
    [-0.12, 0.12].forEach(function (z) { b.box(ux - 0.1, AT.y0 - 0.06, z, 0.13, 0.13, 0.03, MET); });
    // The tailplane's attach screw: a small black hole on top, in the middle, with the screw in it
    var sv = Math.acos(-0.2) / (Math.PI * 2), sp = section(AT, 0, sv, 1);       // 40% back along the chord
    disc([sp[0], sp[1] + 0.006, 0], [0, 1, 0], 0.06, hex("#0b0c0d"));
    disc([sp[0], sp[1] + 0.009, 0], [0, 1, 0], 0.03, hex("#3b3f43"));
    // Two thin whip antennas on the fin, one on each side high up, raked right back so they
    // reach past the rudder, each with a small white ball on the tip
    [[1, 2.85], [-1, 2.5]].forEach(function (a) {
      var sd = a[0], q = finSide(a[1], 0.18), base = [q.x, a[1], sd * (q.z + 0.012)],
        tip = [q.x - 2.35, a[1] + 0.3, sd * (q.z + 0.13)];
      ellipsoid(b, base, 0.09, 0.04, 0.03, D);
      b.rod(base, tip, 0.013, K);
      ellipsoid(b, tip, 0.04, 0.04, 0.04, hex("#f2f2ee"));
    });
    // Beacon on the front of the fin, under the tailplane
    ellipsoid(b, [finSide(3.3, 0).x - 0.02, 3.3, 0], 0.13, 0.09, 0.07, RED);
  }
  function mix3(a, c, t) { return [lerp(a[0], c[0], t), lerp(a[1], c[1], t), lerp(a[2], c[2], t)]; }
  // A small rounded blob (lights) centred at c, half-sizes rx, ry, rz.
  function ellipsoid(b, c, rx, ry, rz, col) {
    b.surf(8, 12, function (u, v) {
      var t = Math.PI * u, a = v * Math.PI * 2;
      return [c[0] + rx * Math.cos(t), c[1] + ry * Math.sin(t) * Math.sin(a), c[2] + rz * Math.sin(t) * Math.cos(a)];
    }, col);
  }

  // The registration (tail number) painted on both sides of the boom, in front of the fin, as on the
  // real ones: a see-through picture laid just over the skin.
  function regDecalModel() {
    var b = new Builder(), X0 = -9.75, X1 = -6.95, H = 0.28, NX = 14, NY = 8, w = [1, 1, 1];
    bodyRaw(0, 0);
    [-1, 1].forEach(function (sd) {
      function P(i, j) {
        var x = lerp(X0, X1, i / NX), dy = lerp(-H, H, j / NY), d = Math.asin(clamp(dy / BODY_F.up(x), -0.99, 0.99)) * 180 / Math.PI,
          S = bodySkin(x, sd > 0 ? d : 180 - d, 0.01);
        return { p: S.p, n: S.n, uv: [sd > 0 ? i / NX : 1 - i / NX, 1 - j / NY] };
      }
      for (var i = 0; i < NX; i++) for (var j = 0; j < NY; j++) {
        var a = P(i, j), c = P(i + 1, j), d = P(i + 1, j + 1), e = P(i, j + 1);
        b.quad(a.p, c.p, d.p, e.p, a.n, w, [a.uv, c.uv, d.uv, e.uv]);
      }
    });
    return b;
  }
  function regCanvas(tail) {
    var c = document.createElement("canvas"), g;
    c.width = 1024; c.height = 256; g = c.getContext("2d");
    g.fillStyle = "#33383f"; g.textAlign = "center"; g.textBaseline = "middle";
    g.font = "bold 168px 'Arial Narrow', Arial, Helvetica, sans-serif";
    var tw = g.measureText(tail || "").width || 1, sx = Math.min(1, 900 / tw);
    g.setTransform(sx, 0, 0, 1.25, 512, 135);
    g.fillText(tail || "", 0, 0);
    return c;
  }

  // The "ALPHA trainer" logo on each side, white in the blue band behind the doors.
  var LOGO = { x0: -3.6, x1: -1.75, d0: 4, d1: 19 };
  function logoDecalModel() {
    var b = new Builder(), NX = 16, NY = 6, w = [1, 1, 1];
    [-1, 1].forEach(function (sd) {
      function P(i, j) {
        var x = lerp(LOGO.x0, LOGO.x1, i / NX), d = lerp(LOGO.d0, LOGO.d1, j / NY), S = bodySkin(x, sd > 0 ? d : 180 - d, 0.012);
        return { p: S.p, n: S.n, uv: [sd > 0 ? i / NX : 1 - i / NX, 1 - j / NY] };
      }
      for (var i = 0; i < NX; i++) for (var j = 0; j < NY; j++) {
        var a = P(i, j), c = P(i + 1, j), d = P(i + 1, j + 1), e = P(i, j + 1);
        b.quad(a.p, c.p, d.p, e.p, a.n, w, [a.uv, c.uv, d.uv, e.uv]);
      }
    });
    return b;
  }
  // The fuel sign next to the filler cap, on top behind the cabin on the left (from the user's photo;
  // wording checked with the handbook: 50 L, min. RON 90 / AKI 87, max. 10% ethanol).
  function fuelSignModel() {
    // it lies straight across the airplane, just ahead of the cap: you read it from behind the wing, looking forward
    var b = new Builder(), NX = 10, NY = 6, w = [1, 1, 1];
    function P(i, j) { var S = onRoof(-1.9 + 0.28 * (0.5 - j / NY), -0.64 + 0.42 * (i / NX - 0.5), 0.016); return { p: S.p, n: S.n, uv: [i / NX, j / NY] }; }
    for (var i = 0; i < NX; i++) for (var j = 0; j < NY; j++) {
      var a = P(i, j), c = P(i + 1, j), d = P(i + 1, j + 1), e = P(i, j + 1);
      b.quad(a.p, c.p, d.p, e.p, a.n, w, [a.uv, c.uv, d.uv, e.uv]);
    }
    return b;
  }
  function fuelSignCanvas() {
    var c = document.createElement("canvas"), g, F = " Arial, Helvetica, sans-serif", navy = "#141b33";
    c.width = 1024; c.height = 512; g = c.getContext("2d");
    g.scale(1, 512 / 640);                       // (drawn 1024 x 640, then fitted to the picture's size)
    function box(x, y, W, H, r, col) {
      g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + W, y, x + W, y + H, r); g.arcTo(x + W, y + H, x, y + H, r);
      g.arcTo(x, y + H, x, y, r); g.arcTo(x, y, x + W, y, r); g.closePath(); g.fillStyle = col; g.fill();
    }
    function line(parts, y, font) {              // coloured pieces of text, centered together
      g.font = font; g.textBaseline = "middle"; g.textAlign = "left";
      var x = 512 - parts.reduce(function (t, q) { return t + g.measureText(q[0]).width; }, 0) / 2;
      parts.forEach(function (q) { g.fillStyle = q[1]; g.fillText(q[0], x, y); x += g.measureText(q[0]).width; });
    }
    box(8, 8, 1008, 624, 46, navy); box(20, 20, 984, 600, 36, "#fbfbfa");
    line([["MOGAS", "#c8323a"], [" or ", navy], ["AVGAS 100LL", "#2f7fc4"]], 112, "bold 75px" + F);
    line([["min. 90 RON (AKI 87)", navy]], 222, "bold 68px" + F);
    line([["max. 10% ethanol", navy]], 304, "600 46px" + F);
    line([["WARNING!", navy]], 408, "bold 50px" + F);
    box(34, 470, 956, 132, 22, navy);
    line([["FUEL QTY 50 LITRES (13.2 US gal)", "#ffffff"]], 538, "bold 54px" + F);
    return c;
  }
  // The two red parachute stickers on top behind the straps, as drawn in the airplane's handbook
  // (POH 2.17.6, page 2-16), read from behind the wing looking forward. [middle x, z, width, length]
  function onRoof(x, z, out) {                   // a point on the airplane's top, and which way it faces there
    var d = 0.03, y = ROOF_TOP(x, z), n = norm3([-(ROOF_TOP(x + d, z) - ROOF_TOP(x - d, z)), 2 * d, -(ROOF_TOP(x, z + d) - ROOF_TOP(x, z - d))]);
    return { p: addScaled([x, y, z], n, out), n: n };
  }
  function roofStickers() {
    var b = new Builder(), N = 8, w = [1, 1, 1];
    [[-1.73, 0.5, 0.46, 0.5, 0], [-2.2, 0.1, 0.44, 0.44, 0.5]].forEach(function (q) {
      function P(i, j) {
        var S = onRoof(q[0] + q[3] * (0.5 - j / N), q[1] + q[2] * (i / N - 0.5), 0.018);
        return { p: S.p, n: S.n, uv: [q[4] + i / N / 2, j / N] };
      }
      for (var i = 0; i < N; i++) for (var j = 0; j < N; j++) {
        var a = P(i, j), c = P(i + 1, j), d = P(i + 1, j + 1), e = P(i, j + 1);
        b.quad(a.p, c.p, d.p, e.p, a.n, w, [a.uv, c.uv, d.uv, e.uv]);
      }
    });
    return b;
  }
  function roofStickersCanvas() {
    var c = document.createElement("canvas"), g, RD = "#e4342c", F = " Arial, Helvetica, sans-serif";
    c.width = 2048; c.height = 1024; g = c.getContext("2d");
    g.lineJoin = "round"; g.lineCap = "round"; g.textAlign = "center"; g.textBaseline = "middle";
    function poly(pts, col, lw) {                // filled, its corners rounded by a thick outline
      g.beginPath(); pts.forEach(function (p, i) { if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); });
      g.closePath(); g.fillStyle = g.strokeStyle = col; g.fill(); if (lw) { g.lineWidth = lw; g.stroke(); }
    }
    function text(t, x, y, px, col, wide, turn, font) {
      g.save(); g.translate(x, y); g.rotate(turn || 0); g.font = (font || "bold ") + px + "px" + F; g.fillStyle = col;
      var m = g.measureText(t).width; g.scale(wide / m, 1); g.fillText(t, 0, 0); g.restore();
    }
    // the red triangle with white words along its three sides: top corner at y0, foot at y1
    function tri(x0, y0, y1, half, l, r) {
      var H = y1 - y0, B = 74, s = Math.sqrt(H * H + half * half), a = Math.atan2(H, half);
      poly([[x0, y0], [x0 + half, y1], [x0 - half, y1]], "#ffffff", 76);
      poly([[x0, y0], [x0 + half, y1], [x0 - half, y1]], RD, 34);
      var yb = y1 + 17 - B, k = B * s / half - 17 * s / half, hb = half * (yb - y0 - k) / H;
      poly([[x0, y0 + k], [x0 + hb, yb], [x0 - hb, yb]], "#ffffff");
      var off = B / 2 - 17, cx = half / 2 - off * Math.sin(a), cy = (y0 + y1) / 2 + off * Math.cos(a) + 30, sh = 30 / Math.tan(a);
      text(l, x0 - cx - sh, cy, 62, "#ffffff", 300, -a); text(r, x0 + cx + sh, cy, 62, "#ffffff", r.length * 37, a);
      text("DANGER", x0, y1 + 19 - B / 2, 62, "#ffffff", 270);
    }
    // 1: a parachute carrying an airplane, and the STAY CLEAR box
    tri(512, 62, 690, 385, "EXPLOSIVE", "EGRESS");
    g.fillStyle = g.strokeStyle = RD;
    g.beginPath(); g.moveTo(402, 375); g.bezierCurveTo(408, 235, 616, 235, 622, 375); g.closePath(); g.fill();       // canopy
    g.lineWidth = 7; [-106, -64, -22, 22, 64, 106].forEach(function (d) { g.beginPath(); g.moveTo(512 + d, 375); g.lineTo(512, 535); g.stroke(); });
    g.save(); g.translate(512, 562); g.rotate(-0.1);                                                                // airplane
    g.beginPath(); g.moveTo(-130, 18); g.quadraticCurveTo(-125, -12, -70, -16); g.quadraticCurveTo(-40, -48, 10, -38);
    g.lineTo(40, -16); g.lineTo(110, -22); g.lineTo(138, -84); g.lineTo(160, -82); g.lineTo(150, -14); g.lineTo(40, 26);
    g.quadraticCurveTo(-60, 46, -130, 18); g.fill();
    g.beginPath(); g.moveTo(-60, 14); g.lineTo(190, 36); g.lineTo(195, 48); g.lineTo(40, 42); g.lineTo(-205, -6); g.lineTo(-200, -20); g.closePath(); g.fill();
    g.restore();
    poly([[50, 772], [974, 772], [974, 984], [50, 984]], "#ffffff", 70);
    poly([[46, 768], [978, 768], [978, 988], [46, 988]], "#26221f", 34); poly([[46, 768], [978, 768], [978, 988], [46, 988]], "#ffffff", 12);
    text("Rocket Deployed Parachute Egress Area", 512, 798, 50, "#26221f", 860);
    text("STAY CLEAR", 512, 880, 118, "#26221f", 680, 0, "900 "); text("Emergency information at: www.galaxysky.cz", 512, 965, 36, "#26221f", 670, 0, "");
    // 2: the rocket
    g.save(); g.translate(1024, 0);
    poly([[512, 120], [930, 845], [94, 845]], "#ffffff", 185); poly([[400, 930], [624, 930], [624, 985], [400, 985]], "#ffffff", 50);
    tri(512, 118, 846, 418, "EXPLOSIVE", "ROCKET");
    g.fillStyle = RD;
    g.beginPath(); g.moveTo(512, 320); g.quadraticCurveTo(540, 350, 551, 398); g.quadraticCurveTo(512, 420, 473, 398); g.quadraticCurveTo(484, 350, 512, 320); g.fill();
    g.beginPath(); g.moveTo(468, 418); g.quadraticCurveTo(512, 440, 556, 418); g.quadraticCurveTo(584, 510, 548, 632); g.lineTo(476, 632); g.quadraticCurveTo(440, 510, 468, 418); g.fill();
    [-1, 1].forEach(function (d) { poly([[512 + d * 58, 545], [512 + d * 96, 590], [512 + d * 96, 696], [512 + d * 42, 640]], RD); });
    g.strokeStyle = RD; g.lineWidth = 11; [[-12, -32], [-4, -11], [4, 11], [12, 32]].forEach(function (d) { g.beginPath(); g.moveTo(512 + d[0], 652); g.lineTo(512 + d[1], 714); g.stroke(); });
    var a = Math.atan2(728, 418);
    text("+386 5 3658 160", 232, 440, 46, RD, 400, -a); text("www.pipistrel-aircraft.com", 812, 478, 46, RD, 560, a);
    text("PIPISTREL", 512, 912, 46, RD, 330, 0, ""); text("1113254", 512, 966, 30, RD, 110);
    g.restore();
    return c;
  }
  function logoCanvas() {
    var c = document.createElement("canvas"), g;
    c.width = 1024; c.height = 256; g = c.getContext("2d");
    g.fillStyle = "#ffffff"; g.textBaseline = "alphabetic"; g.textAlign = "left";
    g.font = "italic bold 118px Arial, Helvetica, sans-serif";
    var tw = g.measureText("ALPHA").width, sx = 520 / tw;
    g.setTransform(sx, 0, 0, 1.6, 40, 195); g.fillText("ALPHA", 0, 0);
    g.setTransform(1, 0, 0, 1.6, 620, 195);
    g.font = "italic 600 62px Arial, Helvetica, sans-serif";
    g.fillText("TRAINER", 0, 0);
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
  // The cockpit, from photos of the Alpha Trainer's: a carbon panel with the Garmin G3X
  // display, G5 standby, autopilot controller, the GPS/nav unit, trim indicator,
  // airbrake knob and placards; the grey switch panel on the center console with the master
  // switches, key, warning lights, green rockers and breakers; the throttle quadrant and the
  // wheel brake lever; sticks in leather boots; two seats with belts. The panel and switch panel
  // are pictures (panelCanvas), the rest is shapes (cockpitModel). Seen when the walk-around
  // camera climbs in (the "cockpit" spot) and from the pilot's-eye views in flight.
  var PANEL = { top: [3.03, 0.12], bottom: [2.88, -0.86], half: 1.3, bow: 0.1 };   // x, y of its top and bottom edges; half its width
  var PANEL_PX = [1536, 600];          // the panel's part of the picture (the switch panel is to its right)
  // Inside the panel's outline: a wide rounded oval, with a tab under the middle for the placards.
  function panelInside(fx, fy) {
    if (Math.pow(Math.abs(fx - 0.5) / 0.5, 4) + Math.pow(Math.abs(fy - 0.44) / 0.44, 4) <= 1) return true;
    return fy > 0.78 && Math.pow(Math.abs(fx - 0.5) / 0.13, 4) + Math.pow(Math.max(0, fy - 0.8) / 0.2, 4) <= 1;
  }
  function panelScale() {
    var max = gl ? gl.getParameter(gl.MAX_TEXTURE_SIZE) : 2048;
    return max >= 4096 ? 2 : 1;
  }
  function panelCanvas() {
    var c = document.createElement("canvas"), g, PW = PANEL_PX[0], PH = PANEL_PX[1];
    // Drawn in 2048 x 1024 units, at twice that (or more) so it stays sharp when you zoom in
    var big = panelScale();
    c.width = 2048 * big; c.height = 1024 * big; g = c.getContext("2d"); g.scale(big, big);
    function X(f) { return f * PW; } function Y(f) { return f * PH; }
    function rr(x0, y0, x1, y1, r, fill, stroke, lw) {        // rounded box, in panel fractions
      var a = X(x0), b = Y(y0), w = X(x1) - a, h = Y(y1) - b;
      g.beginPath(); g.moveTo(a + r, b); g.arcTo(a + w, b, a + w, b + h, r); g.arcTo(a + w, b + h, a, b + h, r);
      g.arcTo(a, b + h, a, b, r); g.arcTo(a, b, a + w, b, r); g.closePath();
      if (fill) { g.fillStyle = fill; g.fill(); }
      if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw || 2; g.stroke(); }
    }
    function txt(s, fx, fy, px, col, align, bold) {
      g.fillStyle = col || "#fff"; g.font = (bold === false ? "" : "bold ") + px + "px Arial, Helvetica, sans-serif";
      g.textAlign = align || "center"; g.textBaseline = "middle"; g.fillText(s, X(fx), Y(fy));
    }
    function knob(fx, fy, r) {
      var x = X(fx), y = Y(fy), gr = g.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
      gr.addColorStop(0, "#9aa0a6"); gr.addColorStop(1, "#2a2d31");
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = gr; g.fill();
      g.beginPath(); g.arc(x, y, r * 0.55, 0, Math.PI * 2); g.fillStyle = "#3b3f44"; g.fill();
    }
    // Carbon fiber all over, then the parts
    g.fillStyle = "#16181b"; g.fillRect(0, 0, 2048, 1024);
    // Carbon twill: little woven tows, each catching the light along its length
    var CW_ = 14, tw0 = g.createLinearGradient(0, 0, CW_, 0), tw1 = g.createLinearGradient(0, 0, 0, CW_);
    [tw0, tw1].forEach(function (gr) { gr.addColorStop(0, "#101215"); gr.addColorStop(0.5, "#272b31"); gr.addColorStop(1, "#101215"); });
    for (var i = 0; i < PW; i += CW_) for (var j = 0; j < PH; j += CW_) {
      var odd = (Math.floor(i / CW_) + Math.floor(j / CW_ / 2) * 2 + Math.floor(j / CW_)) % 2;   // shifts each row: twill
      g.save(); g.translate(i, j); g.fillStyle = odd ? tw0 : tw1; g.fillRect(0, 0, CW_, CW_); g.restore();
    }
    var sh = g.createLinearGradient(0, 0, 0, PH);                // a sheen across the top
    sh.addColorStop(0, "rgba(255,255,255,0.10)"); sh.addColorStop(0.4, "rgba(255,255,255,0)");
    g.fillStyle = sh; g.fillRect(0, 0, PW, PH);

    // Placard under the compass: day VFR only
    rr(0.39, 0.035, 0.61, 0.068, 2, "#0d0e10", "#8a8f95", 1.5);
    txt("APPROVED TO FLY IN VISUAL METEOROLOGICAL CONDITIONS (VMC) ONLY.", 0.5, 0.045, 9, "#e8e8e8", "center", false);
    txt("FLIGHTS IN INSTRUMENT METEOROLOGICAL CONDITIONS (IMC) ARE PROHIBITED.", 0.5, 0.059, 9, "#e8e8e8", "center", false);
    // Trim indicator (far left)
    txt("TRIM", 0.095, 0.3, 20, "#e8e8e8");
    rr(0.07, 0.33, 0.12, 0.67, 6, "#0b0c0e", "#3a3e44", 2);
    rr(0.088, 0.36, 0.102, 0.64, 3, "#22262b");
    for (var t = 0; t < 9; t++) { g.fillStyle = t === 4 ? "#6dff6d" : "#2e5f2e"; g.fillRect(X(0.084), Y(0.375 + t * 0.029), X(0.022), Y(0.02)); }
    txt("NOSE DN", 0.095, 0.69, 11, "#cfcfcf", "center", false);

    // Garmin G3X Touch: bezel, the screen and its buttons
    rr(0.13, 0.24, 0.535, 0.8, 16, "#0b0c0e", "#2d3035", 3);
    txt("GARMIN", 0.3325, 0.258, 14, "#9aa0a6");
    var sx0 = 0.145, sx1 = 0.52, sy0 = 0.275, sy1 = 0.745;
    g.fillStyle = "#05070a"; g.fillRect(X(sx0), Y(sy0), X(sx1 - sx0), Y(sy1 - sy0));
    // top bar: radios and data fields
    g.fillStyle = "#101418"; g.fillRect(X(sx0), Y(sy0), X(sx1 - sx0), Y(0.035));
    txt("COM1 122.800", 0.15, 0.2925, 14, "#3cf03c", "left"); txt("118.100", 0.245, 0.2925, 14, "#ffffff", "left");
    txt("GS ---", 0.33, 0.2925, 14, "#e040fb", "left"); txt("TRK 359°", 0.4, 0.2925, 14, "#ffffff", "left");
    txt("XPDR 1200 GND", 0.515, 0.2925, 14, "#3cf03c", "right");
    // attitude with synthetic terrain
    var ax0 = 0.215, ax1 = 0.465, ay0 = 0.31, ay1 = 0.56, hz = 0.46;
    var sky = g.createLinearGradient(0, Y(ay0), 0, Y(hz));
    sky.addColorStop(0, "#1f5fc4"); sky.addColorStop(1, "#8fbdf0");
    g.fillStyle = sky; g.fillRect(X(ax0), Y(ay0), X(ax1 - ax0), Y(hz - ay0));
    var gnd = g.createLinearGradient(0, Y(hz), 0, Y(ay1));
    gnd.addColorStop(0, "#6f9c4c"); gnd.addColorStop(1, "#3e6a2c");
    g.fillStyle = gnd; g.fillRect(X(ax0), Y(hz), X(ax1 - ax0), Y(ay1 - hz));
    // synthetic vision: rolling green hills to the horizon, lighter far away
    [["#7fae58", 0.012, 1.7], ["#5f9142", 0.006, 2.9], ["#4b7d33", 0.0, 4.3]].forEach(function (hl, q) {
      g.fillStyle = hl[0]; g.beginPath(); g.moveTo(X(ax0), Y(ay1));
      for (var k = 0; k <= 40; k++) g.lineTo(X(lerp(ax0, ax1, k / 40)), Y(hz - hl[1] + q * 0.018 - 0.01 * Math.abs(Math.sin(k * 0.37 * hl[2] + q))));
      g.lineTo(X(ax1), Y(ay1)); g.fill();
    });
    g.strokeStyle = "rgba(255,255,255,0.12)"; g.lineWidth = 1;                // terrain grid
    for (var gk = 0; gk < 8; gk++) { g.beginPath(); g.moveTo(X(ax0), Y(hz + 0.02 + gk * 0.012)); g.lineTo(X(ax1), Y(hz + 0.02 + gk * 0.012)); g.stroke(); }
    g.strokeStyle = "#ffffff"; g.lineWidth = 2;
    g.beginPath(); g.moveTo(X(ax0), Y(hz)); g.lineTo(X(ax1), Y(hz)); g.stroke();
    [-2, -1, 1, 2].forEach(function (p) {                         // pitch ladder
      var y = Y(hz - p * 0.03), w = X(p % 2 ? 0.02 : 0.035);
      g.beginPath(); g.moveTo(X(0.34) - w, y); g.lineTo(X(0.34) + w, y); g.stroke();
    });
    g.beginPath(); g.arc(X(0.34), Y(0.44), Y(0.11), Math.PI * 1.2, Math.PI * 1.8); g.stroke();   // bank arc
    for (var bk = -2; bk <= 2; bk++) {
      var ba = Math.PI * 1.5 + bk * 0.17, R0 = Y(0.11), R1 = Y(bk ? 0.125 : 0.13);
      g.beginPath(); g.moveTo(X(0.34) + Math.cos(ba) * R0, Y(0.44) + Math.sin(ba) * R0);
      g.lineTo(X(0.34) + Math.cos(ba) * R1, Y(0.44) + Math.sin(ba) * R1); g.stroke();
    }
    g.fillStyle = "#ffd400";                                       // the airplane symbol
    g.beginPath(); g.moveTo(X(0.34), Y(hz)); g.lineTo(X(0.31), Y(hz + 0.025)); g.lineTo(X(0.325), Y(hz + 0.025)); g.lineTo(X(0.34), Y(hz + 0.012));
    g.lineTo(X(0.355), Y(hz + 0.025)); g.lineTo(X(0.37), Y(hz + 0.025)); g.closePath(); g.fill();
    g.fillRect(X(0.27), Y(hz) - 3, X(0.025), 6); g.fillRect(X(0.385), Y(hz) - 3, X(0.025), 6);
    // airspeed and altitude tapes
    [[0.222, 0.262, ["60", "50", "40", "30", "20"], "0"], [0.418, 0.462, ["800", "700", "600", "500", "400"], "590"]].forEach(function (tp) {
      g.fillStyle = "rgba(30,34,40,0.75)"; g.fillRect(X(tp[0]), Y(0.325), X(tp[1] - tp[0]), Y(0.22));
      tp[2].forEach(function (n, q) { txt(n, (tp[0] + tp[1]) / 2, 0.345 + q * 0.045, 15, "#fff"); });
      rr(tp[0] - 0.004, 0.418, tp[1] + 0.004, 0.452, 4, "#000", "#fff", 2);
      txt(tp[3], (tp[0] + tp[1]) / 2, 0.435, 17, "#fff");
    });
    txt("29.92 IN", 0.44, 0.565, 12, "#33d6ff");
    // engine strip, left
    g.fillStyle = "#0d1013"; g.fillRect(X(sx0), Y(0.31), X(0.065), Y(0.435));
    function dial(cy, label, val, needle) {                       // round engine gauges: arc, needle, value
      var cx = X(0.1775), R = Y(0.032), a0 = Math.PI * 0.8, a1 = Math.PI * 2.2;
      [["#2fbf3a", 0, 0.72], ["#e3c21b", 0.72, 0.86], ["#e02a2a", 0.86, 1]].forEach(function (sg) {
        g.strokeStyle = sg[0]; g.lineWidth = 6; g.beginPath(); g.arc(cx, Y(cy), R, lerp(a0, a1, sg[1]), lerp(a0, a1, sg[2])); g.stroke();
      });
      var na = lerp(a0, a1, needle);
      g.strokeStyle = "#fff"; g.lineWidth = 3; g.beginPath(); g.moveTo(cx, Y(cy)); g.lineTo(cx + Math.cos(na) * R * 0.95, Y(cy) + Math.sin(na) * R * 0.95); g.stroke();
      txt(label, 0.1775, cy + 0.02, 10, "#ccc"); txt(val, 0.1775, cy + 0.04, 15, "#fff");
    }
    dial(0.345, "MAN IN", "29.2", 0.75);
    dial(0.43, "RPM", "0", 0.0);
    [["GPH", "0.0"], ["FUEL", "12.7"], ["OIL P", "0"], ["OIL T", "68"], ["VOLTS", "12.6"]].forEach(function (row, q) {
      var y = 0.505 + q * 0.045;
      txt(row[0], 0.149, y, 11, "#cfcfcf", "left"); txt(row[1], 0.207, y, 12, "#fff", "right");
      g.fillStyle = "#1f2a1f"; g.fillRect(X(0.149), Y(y + 0.012), X(0.058), Y(0.012));
      g.fillStyle = q === 0 ? "#e02a2a" : "#2fbf3a"; g.fillRect(X(0.149), Y(y + 0.012), X(0.058) * (q === 0 ? 0.05 : 0.55), Y(0.012));
    });
    // HSI and the boxes below the attitude
    g.fillStyle = "#06080b"; g.fillRect(X(0.215), Y(0.56), X(0.305), Y(0.185));
    var hx = X(0.33), hy = Y(0.665), hr = Y(0.072);
    g.strokeStyle = "#fff"; g.lineWidth = 2; g.beginPath(); g.arc(hx, hy, hr, 0, Math.PI * 2); g.stroke();
    for (var d = 0; d < 36; d++) {
      var a = d / 36 * Math.PI * 2 - Math.PI / 2, r1 = d % 3 ? hr * 0.9 : hr * 0.82;
      g.beginPath(); g.moveTo(hx + Math.cos(a) * hr, hy + Math.sin(a) * hr); g.lineTo(hx + Math.cos(a) * r1, hy + Math.sin(a) * r1); g.stroke();
    }
    ["N", "3", "6", "E", "12", "15", "S", "21", "24", "W", "30", "33"].forEach(function (s, q) {
      var a = q / 12 * Math.PI * 2 - Math.PI / 2;
      g.fillStyle = "#fff"; g.font = "bold 13px Arial"; g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText(s, hx + Math.cos(a) * hr * 0.68, hy + Math.sin(a) * hr * 0.68);
    });
    g.strokeStyle = "#e040fb"; g.lineWidth = 4; g.beginPath(); g.moveTo(hx, hy + hr * 0.55); g.lineTo(hx, hy - hr * 0.55); g.stroke();
    g.fillStyle = "#e040fb"; g.beginPath(); g.moveTo(hx, hy - hr * 0.62); g.lineTo(hx - 8, hy - hr * 0.45); g.lineTo(hx + 8, hy - hr * 0.45); g.fill();
    g.fillStyle = "#fff"; g.beginPath(); g.moveTo(hx, hy - 10); g.lineTo(hx - 9, hy + 8); g.lineTo(hx + 9, hy + 8); g.fill();
    rr(0.315, 0.575, 0.345, 0.6, 3, "#000", "#fff", 1.5); txt("359°", 0.33, 0.5875, 13, "#fff");
    rr(0.22, 0.6, 0.29, 0.66, 3, "#111", "#555", 1); txt("WPT KTKI", 0.255, 0.615, 11, "#e040fb"); txt("DIS 0.0", 0.255, 0.64, 11, "#fff");
    // traffic box, lower left: ADS-B in, rings round you
    g.fillStyle = "#05070a"; g.fillRect(X(0.215), Y(0.665), X(0.075), Y(0.075));
    txt("GDL ADS-B", 0.218, 0.675, 9, "#fff", "left", false); txt("Operating", 0.218, 0.69, 9, "#3cf03c", "left", false);
    g.strokeStyle = "#cfd3d6"; g.lineWidth = 1;
    [0.02, 0.035].forEach(function (rad) { g.beginPath(); g.arc(X(0.258), Y(0.715), Y(rad), 0, Math.PI * 2); g.stroke(); });
    g.fillStyle = "#fff"; g.beginPath(); g.moveTo(X(0.258), Y(0.705)); g.lineTo(X(0.254), Y(0.722)); g.lineTo(X(0.262), Y(0.722)); g.fill();
    g.fillStyle = "#30e0ff"; g.beginPath(); g.moveTo(X(0.272), Y(0.695)); g.lineTo(X(0.268), Y(0.705)); g.lineTo(X(0.276), Y(0.705)); g.fill();
    // map inset, lower right
    g.fillStyle = "#1b3a24"; g.fillRect(X(0.425), Y(0.57), X(0.09), Y(0.165));
    g.strokeStyle = "#7d8a93"; g.lineWidth = 5; g.beginPath(); g.moveTo(X(0.47), Y(0.58)); g.lineTo(X(0.47), Y(0.72)); g.stroke();
    g.strokeStyle = "#e040fb"; g.lineWidth = 2; g.beginPath(); g.moveTo(X(0.455), Y(0.73)); g.lineTo(X(0.49), Y(0.58)); g.stroke();
    g.fillStyle = "#fff"; g.beginPath(); g.moveTo(X(0.455), Y(0.66)); g.lineTo(X(0.45), Y(0.675)); g.lineTo(X(0.46), Y(0.675)); g.fill();
    txt("Active Flight Plan", 0.47, 0.585, 10, "#fff", "center", false);
    // the buttons and knobs under the screen
    for (var bb = 0; bb < 7; bb++) rr(0.175 + bb * 0.045, 0.752, 0.205 + bb * 0.045, 0.772, 4, "#2a2d31", "#44484e", 1);
    txt("MENU", 0.4375, 0.762, 9, "#ddd"); txt("BACK", 0.4825, 0.762, 9, "#ddd"); txt("NRST", 0.1925, 0.762, 9, "#ddd");
    knob(0.142, 0.765, 15); knob(0.523, 0.765, 15);

    // Autopilot controller, above the display
    rr(0.30, 0.075, 0.545, 0.235, 10, "#2a2d32", "#4a4e55", 2);
    knob(0.322, 0.135, 21); knob(0.523, 0.135, 21);
    txt("HDG/TRK", 0.322, 0.088, 10, "#ddd"); txt("ALT SEL", 0.523, 0.088, 10, "#ddd");
    txt("PUSH SYNC", 0.322, 0.178, 7, "#aaa", "center", false); txt("PUSH CRS", 0.523, 0.178, 7, "#aaa", "center", false);
    function apBtn(lab, x0, y0, led) {
      rr(x0, y0, x0 + 0.026, y0 + 0.036, 4, "#17191c", "#5a5f66", 1);
      txt(lab, x0 + 0.013, y0 + 0.022, 10, "#f0f0f0");
      g.fillStyle = led || "#3a3d41"; g.fillRect(X(x0 + 0.009), Y(y0 + 0.005), X(0.008), Y(0.006));
    }
    apBtn("APR", 0.348, 0.09); apBtn("AP", 0.38, 0.09); apBtn("LVL", 0.412, 0.09, "#4dd0ff"); apBtn("IAS", 0.476, 0.09);
    apBtn("NAV", 0.348, 0.137); apBtn("FD", 0.38, 0.137); apBtn("YD", 0.412, 0.137); apBtn("VNAV", 0.476, 0.137);
    apBtn("HDG", 0.307, 0.188); apBtn("TRK", 0.338, 0.188); apBtn("VS", 0.476, 0.188); apBtn("ALT", 0.509, 0.188);
    // the up/down wheel between them
    rr(0.444, 0.095, 0.468, 0.215, 5, "#0e0f11", "#4a4e55", 1);
    for (var wl = 0; wl < 9; wl++) { g.fillStyle = wl % 2 ? "#2c2f33" : "#55595f"; g.fillRect(X(0.449), Y(0.112 + wl * 0.009), X(0.014), Y(0.006)); }
    txt("UP", 0.456, 0.103, 7, "#ccc"); txt("DN", 0.456, 0.208, 7, "#ccc");

    // Garmin G5 standby (attitude)
    rr(0.584, 0.14, 0.712, 0.42, 10, "#0b0c0e", "#2d3035", 2);
    txt("GARMIN", 0.648, 0.157, 12, "#9aa0a6");
    var gx0 = 0.596, gx1 = 0.7, gy0 = 0.175, gy1 = 0.385, gh = 0.29;
    g.fillStyle = "#1f62c6"; g.fillRect(X(gx0), Y(gy0), X(gx1 - gx0), Y(gh - gy0));
    g.fillStyle = "#8a5a2c"; g.fillRect(X(gx0), Y(gh), X(gx1 - gx0), Y(gy1 - gh));
    g.strokeStyle = "#fff"; g.lineWidth = 2; g.beginPath(); g.moveTo(X(gx0), Y(gh)); g.lineTo(X(gx1), Y(gh)); g.stroke();
    g.fillStyle = "#ffd400"; g.fillRect(X(0.628), Y(gh) - 2, X(0.04), 5);
    g.fillStyle = "rgba(30,34,40,0.7)"; g.fillRect(X(gx0), Y(gy0), X(0.018), Y(gy1 - gy0)); g.fillRect(X(gx1 - 0.022), Y(gy0), X(0.022), Y(gy1 - gy0));
    txt("0", 0.605, gh, 12, "#fff"); txt("590", 0.689, gh, 11, "#fff");
    knob(0.703, 0.405, 9);

    // Airbrake knob and its switches
    txt("AIRBRAKES", 0.82, 0.30, 15, "#f0f0f0");
    knob(0.82, 0.355, 26);
    g.strokeStyle = "#fff"; g.lineWidth = 4; g.beginPath(); g.moveTo(X(0.82), Y(0.355)); g.lineTo(X(0.82), Y(0.325)); g.stroke();
    txt("MAX", 0.79, 0.395, 10, "#ccc"); txt("AUTO", 0.853, 0.333, 10, "#ccc"); txt("MAX", 0.852, 0.395, 10, "#ccc");
    g.strokeStyle = "#cfd3d6"; g.lineWidth = 2; g.beginPath(); g.arc(X(0.82), Y(0.355), 36, Math.PI * 0.75, Math.PI * 2.25); g.stroke();
    rr(0.765, 0.375, 0.79, 0.395, 3, "#25282d", "#555", 1); rr(0.85, 0.375, 0.875, 0.395, 3, "#25282d", "#555", 1);
    // The GPS/nav unit with the transponder (our airplanes have no separate radios above or below it)
    rr(0.584, 0.475, 0.826, 0.6, 6, "#202327", "#40444a", 2);
    knob(0.6, 0.54, 15); knob(0.81, 0.54, 15);
    rr(0.625, 0.487, 0.785, 0.588, 3, "#0d2b33");
    var icons = ["#3cf03c", "#f0d43c", "#3cf03c", "#3cf03c", "#9bd", "#3cf03c", "#f0d43c", "#3cf03c", "#9bd", "#3cf03c", "#3cf03c", "#f0d43c"];
    var apps = ["Map", "Traffic", "Terrain", "Weather", "Nearest", "Waypoint", "Flt Plan", "Proc", "Audio", "Utility"];
    apps.forEach(function (nm, q) {
      var x0 = 0.63 + (q % 5) * 0.023, y0 = 0.493 + Math.floor(q / 5) * 0.042;
      rr(x0, y0, x0 + 0.019, y0 + 0.024, 3, "#123f4a", icons[q], 2);
      g.fillStyle = icons[q]; g.beginPath(); g.arc(X(x0 + 0.0095), Y(y0 + 0.012), 5, 0, Math.PI * 2); g.fill();
      txt(nm, x0 + 0.0095, y0 + 0.032, 7, "#e8e8e8", "center", false);
    });
    rr(0.748, 0.49, 0.782, 0.578, 3, "#0a1a1f", "#3cf03c", 1.5);
    txt("XPDR", 0.765, 0.505, 9, "#cfd3d6"); txt("ALT", 0.765, 0.525, 10, "#3cf03c"); txt("1200", 0.765, 0.552, 14, "#ffffff");
    // Placards on the right: passenger warning, the small one above it, and the ELT remote switch
    rr(0.84, 0.38, 0.95, 0.47, 3, "#f4f4f2", "#d22a2a", 3);
    txt("PASSENGER WARNING", 0.895, 0.395, 12, "#d22a2a");
    ["THIS AIRCRAFT WAS MANUFACTURED IN", "ACCORDANCE WITH LIGHT SPORT AIRCRAFT", "AIRWORTHINESS STANDARDS AND DOES NOT",
     "CONFORM TO STANDARD CATEGORY", "AIRWORTHINESS REQUIREMENTS."].forEach(function (ln, q) {
      txt(ln, 0.895, 0.41 + q * 0.0115, 7, "#333", "center", false);
    });
    rr(0.885, 0.3, 0.95, 0.352, 2, "#e8e8e6");
    [["kW", "60"], ["MTOW", "550 kg"], ["CREW WT", "200 kg"]].forEach(function (r4, q) {
      txt(r4[0], 0.888, 0.31 + q * 0.015, 7, "#222", "left"); txt(r4[1], 0.947, 0.31 + q * 0.015, 7, "#222", "right", false);
    });
    rr(0.855, 0.6, 0.905, 0.72, 5, "#0d0e10", "#3a3e44", 2);
    txt("ELT", 0.88, 0.615, 11, "#f0f0f0");
    rr(0.872, 0.64, 0.888, 0.69, 3, "#9aa0a6"); g.beginPath(); g.arc(X(0.88), Y(0.705), 5, 0, Math.PI * 2); g.fillStyle = "#e02a2a"; g.fill();
    // The tab under the middle: baggage limit, operating speeds, the L/R switch, flap speeds
    txt("BAGGAGE WEIGHT limit 22 lbs (10 kg)", 0.5, 0.808, 13, "#f0f0f0");
    rr(0.385, 0.835, 0.472, 0.975, 3, "#0f1012", "#bbb", 1.5);
    txt("OPERATING SPEEDS", 0.4285, 0.85, 10, "#fff");
    [["VS0  42", "VNE"], ["VS1  49", "130"], ["VA   92", "KIAS"], ["VNO 104", ""]].forEach(function (r2, q) {
      txt(r2[0], 0.39, 0.875 + q * 0.026, 11, "#fff", "left"); txt(r2[1], 0.465, 0.875 + q * 0.026, q === 1 ? 16 : 10, "#fff", "right");
    });
    rr(0.48, 0.85, 0.52, 0.95, 4, "#0b0c0e", "#666", 1.5);
    txt("L", 0.488, 0.87, 12, "#fff"); txt("R", 0.512, 0.87, 12, "#fff");
    rr(0.492, 0.895, 0.508, 0.93, 3, "#e8e8e8");
    rr(0.528, 0.835, 0.615, 0.975, 3, "#0f1012", "#bbb", 1.5);
    txt("MAX EXTENSION SPEED", 0.5715, 0.85, 9, "#fff"); txt("FLAPS", 0.5715, 0.868, 12, "#fff");
    [["+2", "60"], ["+1", "70"], ["0", "130"]].forEach(function (r3, q) {
      txt(r3[0], 0.545, 0.893 + q * 0.026, 12, "#fff"); txt(r3[1] + " KIAS", 0.605, 0.893 + q * 0.026, 12, "#fff", "right");
    });

    // The switch panel (its own part of the picture, 512 x 1024, to the right of the panel)
    g.save(); g.translate(1536, 0);
    var mg = g.createLinearGradient(0, 0, 512, 1024);
    mg.addColorStop(0, "#34383d"); mg.addColorStop(1, "#24272b");
    g.fillStyle = mg; g.fillRect(0, 0, 512, 1024);
    g.strokeStyle = "#111315"; g.lineWidth = 10; g.strokeRect(5, 5, 502, 1014);
    [[24, 24], [488, 24], [24, 1000], [488, 1000]].forEach(function (q) {          // its corner screws
      g.beginPath(); g.arc(q[0], q[1], 8, 0, Math.PI * 2); g.fillStyle = "#8d9399"; g.fill();
      g.fillStyle = "#3a3e43"; g.fillRect(q[0] - 6, q[1] - 1.5, 12, 3);
    });
    function lab(s, x, y, px) { g.fillStyle = "#f2f2f2"; g.font = "bold " + px + "px Arial"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(s, x, y); }
    function toggle(x, y) {
      g.beginPath(); g.arc(x, y, 24, 0, Math.PI * 2); g.fillStyle = "#c9cdd2"; g.fill();
      g.beginPath(); g.arc(x, y, 14, 0, Math.PI * 2); g.fillStyle = "#8e949a"; g.fill();
      g.fillStyle = "#e6e8ea"; g.fillRect(x - 6, y - 44, 12, 40);
    }
    g.strokeStyle = "#e8e8e8"; g.lineWidth = 2; g.strokeRect(40, 26, 180, 46);      // the MASTER box
    lab("MASTER", 130, 50, 30);
    toggle(90, 130); toggle(175, 130); lab("BAT", 90, 180, 20); lab("GEN", 175, 180, 20);
    var kg = g.createRadialGradient(390, 120, 8, 400, 130, 62);           // the ignition key
    kg.addColorStop(0, "#f4f5f6"); kg.addColorStop(1, "#8d9399");
    g.beginPath(); g.arc(400, 130, 60, 0, Math.PI * 2); g.fillStyle = kg; g.fill();
    g.fillStyle = "#565b61"; g.fillRect(392, 90, 16, 80);
    lab("OFF  L  R  BOTH  START", 400, 215, 15);
    toggle(90, 290); toggle(175, 290); lab("AVIONICS", 90, 340, 15); lab("FUEL PUMP", 175, 340, 15);
    [["#e0262b", "GEN FAIL"], ["#f0a020", "FUEL P"], ["#f0a020", "BATTERY"]].forEach(function (L, q) {
      var x = 290 + q * 75;
      g.beginPath(); g.arc(x, 280, 18, 0, Math.PI * 2); g.fillStyle = L[0]; g.fill();
      g.beginPath(); g.arc(x - 5, 275, 6, 0, Math.PI * 2); g.fillStyle = "rgba(255,255,255,0.5)"; g.fill();
      lab(L[1], x, 320, 13);
    });
    ["NAV/AC", "STROBE", "LAND", "TAXI", "12V"].forEach(function (s, q) {       // green rocker switches
      var x = 52 + q * 88;
      g.fillStyle = "#1e2a1e"; g.fillRect(x - 4, 386, 72, 108);
      var rg = g.createLinearGradient(0, 390, 0, 490);
      rg.addColorStop(0, "#5cd65c"); rg.addColorStop(0.5, "#2f9a2f"); rg.addColorStop(1, "#1f6b1f");
      g.fillStyle = rg; g.fillRect(x, 390, 64, 100);
      g.fillStyle = "rgba(255,255,255,0.25)"; g.fillRect(x + 6, 396, 52, 10);
      lab(s, x + 32, 512, 14);
    });
    var cbs = ["G3X", "G5", "AP", "COM1", "COM2", "XPDR", "AUDIO", "ELT", "NAV", "STRB", "LAND", "TAXI", "PUMP", "GEN", "INST", "12V"];
    cbs.forEach(function (s, q) {                                          // circuit breakers
      var x = 80 + (q % 4) * 117, y = 590 + Math.floor(q / 4) * 92;
      lab(s, x, y - 30, 14);
      g.beginPath(); g.arc(x, y + 8, 26, 0, Math.PI * 2); g.fillStyle = "#6b7076"; g.fill();      // its metal collar
      g.beginPath(); g.arc(x, y + 8, 21, 0, Math.PI * 2); g.fillStyle = "#0e0f10"; g.fill();
      g.beginPath(); g.arc(x - 6, y + 2, 6, 0, Math.PI * 2); g.fillStyle = "#3a3c3f"; g.fill();
      lab(["5", "2", "5", "5", "5", "2", "2", "1", "3", "3", "5", "5", "5", "15", "2", "5"][q], x, y + 9, 13);
    });
    g.beginPath(); g.arc(256, 960, 44, 0, Math.PI * 2); g.fillStyle = "#26282b"; g.fill();
    g.beginPath(); g.arc(256, 960, 30, 0, Math.PI * 2); g.fillStyle = "#121314"; g.fill();
    lab("DIM", 340, 960, 16);
    g.restore();
    return c;
  }
  // The panel and switch panel faces, for the picture above.
  var SCREENS_OFF = null;
  function panelModel() {
    var b = new Builder(), NX = 64, NY = 32, w = [1, 1, 1];
    var PU = PANEL_PX[0] / 2048, PV = PANEL_PX[1] / 1024;
    function P(fx, fy) {
      var x = lerp(PANEL.top[0], PANEL.bottom[0], fy) - PANEL.bow * Math.pow(2 * fx - 1, 2);
      return [x, lerp(PANEL.top[1], PANEL.bottom[1], fy), lerp(-PANEL.half, PANEL.half, fx)];
    }
    for (var i = 0; i < NX; i++) for (var j = 0; j < NY; j++) {
      var f0 = i / NX, f1 = (i + 1) / NX, g0 = j / NY, g1 = (j + 1) / NY;
      if (!panelInside((f0 + f1) / 2, (g0 + g1) / 2)) continue;
      b.quad(P(f0, g0), P(f1, g0), P(f1, g1), P(f0, g1), [-1, 0.15, 0], w,
             [[f0 * PU, g0 * PV], [f1 * PU, g0 * PV], [f1 * PU, g1 * PV], [f0 * PU, g1 * PV]]);
    }
    // The screens with the power off: black covers just in front of each (SCREENS_OFF)
    var off = new Builder(), K = [0, 0, 0];
    [[0.145, 0.275, 0.52, 0.745],                 // G3X
     [0.596, 0.175, 0.7, 0.385],                  // G5
     [0.625, 0.487, 0.785, 0.588],                // the GPS/nav unit
     [0.08, 0.37, 0.11, 0.645]].forEach(function (r) {              // the trim indicator's lights
      var Q = function (fx, fy) { var p = P(fx, fy); return [p[0] - 0.006, p[1], p[2]]; };
      off.quad(Q(r[0], r[1]), Q(r[2], r[1]), Q(r[2], r[3]), Q(r[0], r[3]), [-1, 0.15, 0], K);
    });
    SCREENS_OFF = off;
    // Switch panel: on the front of the center console, leaning back
    var bt = [2.6, -1.52], tp = [2.8, -0.9], hz = 0.19;
    b.quad([bt[0], bt[1], -hz], [bt[0], bt[1], hz], [tp[0], tp[1], hz], [tp[0], tp[1], -hz], [-0.95, 0.3, 0], w,
           [[0.75, 1], [1, 1], [1, 0], [0.75, 0]]);
    return b;
  }
  // A flat slab from p0 to p1 (in the side view, x and y), w wide (across, z centered on z0)
  // and th thick (seat backs, straps, levers).
  function torus3(b, c, R, r, col) {          // a small ring around the Z axis
    b.surf(14, 6, function (u, v) {
      var a = u * Math.PI * 2, q = v * Math.PI * 2, m = R + r * Math.cos(q);
      return [c[0] + m * Math.cos(a), c[1] + m * Math.sin(a), c[2] + r * Math.sin(q)];
    }, col);
  }
  function vlerp2(a, c, t) { return [lerp(a[0], c[0], t), lerp(a[1], c[1], t)]; }
  function slab(b, p0, p1, z0, w, th, col) {
    var dx = p1[0] - p0[0], dy = p1[1] - p0[1], L = Math.sqrt(dx * dx + dy * dy), nx = -dy / L * th / 2, ny = dx / L * th / 2;
    var A = [p0[0] + nx, p0[1] + ny], B2 = [p1[0] + nx, p1[1] + ny], C = [p1[0] - nx, p1[1] - ny], E = [p0[0] - nx, p0[1] - ny],
      za = z0 - w / 2, zb = z0 + w / 2, n1 = [nx, ny, 0], n2 = [-nx, -ny, 0];
    b.quad([A[0], A[1], za], [B2[0], B2[1], za], [B2[0], B2[1], zb], [A[0], A[1], zb], n1, col);
    b.quad([E[0], E[1], za], [C[0], C[1], za], [C[0], C[1], zb], [E[0], E[1], zb], n2, col);
    b.quad([A[0], A[1], za], [B2[0], B2[1], za], [C[0], C[1], za], [E[0], E[1], za], [0, 0, -1], col);
    b.quad([A[0], A[1], zb], [B2[0], B2[1], zb], [C[0], C[1], zb], [E[0], E[1], zb], [0, 0, 1], col);
    b.quad([A[0], A[1], za], [A[0], A[1], zb], [E[0], E[1], zb], [E[0], E[1], za], [-dx, -dy, 0], col);
    b.quad([B2[0], B2[1], za], [B2[0], B2[1], zb], [C[0], C[1], zb], [C[0], C[1], za], [dx, dy, 0], col);
  }
  var HEAD = null;
  function cockpitModel() {
    HEAD = new Builder();
    var b = new Builder(), CF = hex("#1d2023"), CON = hex("#d4d7da"), BLK = hex("#1b1c1e"), MET = hex("#c3c7cc"),
      SEAT = hex("#cfc8ba"), BOL = hex("#8d8f92"), BELT = hex("#151617"), BOOT = hex("#2c2e31"), FLOOR = hex("#34373b"),
      WALL = hex("#c9cdd1"), BH = hex("#bdb6a8");
    // The dashboard the panel sits in: a smooth dark shell from a lip round the panel's edge,
    // widening forward until it meets the cabin walls and the windshield's base, so the panel
    // isn't a loose plate (you see its side through an open door)
    b.surf(22, 72, function (u, v) {
      var a = v * Math.PI * 2, c = sgnPow(Math.cos(a), 0.5), sn = sgnPow(Math.sin(a), 0.5),
        g = clamp((u - 0.14) / 0.86, 0, 1), e = g * g * (3 - 2 * g), lip = u < 0.14 ? lerp(0.97, 1.05, u / 0.14) : 1.05,
        fl = clamp((g - 0.38) / 0.45, 0, 1),              // (it meets the walls ahead of the doors' front edge)
        hw = PANEL.half * lip + 0.45 * fl * fl * (3 - 2 * fl),
        cy = -0.311, up = 0.431 * lip + 0.3 * e, dn = 0.431 * lip + 0.45 * e,
        z = c * hw, y = cy + sn * (sn > 0 ? up : dn), fy = clamp((PANEL.top[1] - y) / 0.98, 0, 1),
        face = lerp(PANEL.top[0], PANEL.bottom[0], fy) - PANEL.bow * Math.min(1, Math.pow(z / PANEL.half, 2)),
        tab = sn < 0 && Math.abs(z) < 0.42;                // (behind the placards under the middle)
      return [face + (u < 0.14 ? (tab ? 0.02 : -0.014) : lerp(0.02, 1.3, g)), y, z];
    }, CF);
    // a solid cover over the panel's back, so its picture never shows from behind
    for (var pi = 0; pi < 64; pi++) for (var pj = 0; pj < 32; pj++) {
      if (!panelInside((pi + 0.5) / 64, (pj + 0.5) / 32)) continue;
      var pq = [[0, 0], [1, 0], [1, 1], [0, 1]].map(function (q) {
        var fx = (pi + q[0]) / 64, fy = (pj + q[1]) / 32;
        return [lerp(PANEL.top[0], PANEL.bottom[0], fy) - PANEL.bow * Math.pow(2 * fx - 1, 2) + 0.03,
                lerp(PANEL.top[1], PANEL.bottom[1], fy), lerp(-PANEL.half, PANEL.half, fx)];
      });
      b.quad(pq[0], pq[1], pq[2], pq[3], [1, 0, 0], CF);
    }
    // ... and the dark wall in front of it, up to the bottom of the windshield
    for (var wi = 0; wi < 16; wi++) for (var wj = 0; wj < 24; wj++) {
      var wa = [0, 1, 1, 0].map(function (q, k) {
        var u = (wi + q) / 16, v = (wj + (k > 1 ? 1 : 0)) / 24;
        return [4.32 - 0.1 * u, lerp(0.1, 1.15, u), lerp(-1.5, 1.5, v)];
      });
      b.quad(wa[0], wa[1], wa[2], wa[3], [-1, -0.1, 0], CF);
    }
    // Floor, lower walls, the bulkhead behind the seats
    b.box(1.8, -1.78, 0, 5.2, 0.05, 3.0, FLOOR);
    [-1, 1].forEach(function (sd) {
      b.box(1.6, -1.75, sd * 1.66, 5.0, 0.35, 0.06, WALL);
    });
    b.box(4.4, -1.35, 0, 0.06, 1.1, 3.0, CF);                        // firewall
    // The wall behind the seats, with an opening behind the left seat's head pad (lift the pad
    // out and you see the fuel tank's level through it)
    var OZ0 = -1.06, OZ1 = -0.5, OY0 = 0.3, OY1 = 1.05;
    function wallPart(y0, y1, z0, z1) {          // a fine grid both sides, so the clip to the body keeps it
      [-0.86, -0.94].forEach(function (x) {
        b.surf(14, 14, function (u, v) { return [x, lerp(y0, y1, u), lerp(z0, z1, v)]; }, BH);
      });
    }
    wallPart(-1.9, OY0, -1.45, 1.45); wallPart(OY1, 1.7, -1.45, 1.45);
    wallPart(OY0, OY1, -1.45, OZ0); wallPart(OY0, OY1, OZ1, 1.45);
    [[OZ0, OZ1, OY0, OY0], [OZ0, OZ1, OY1, OY1]].forEach(function (e) {                  // its trim
      b.box(-0.85, e[2], (e[0] + e[1]) / 2, 0.03, 0.03, e[1] - e[0] + 0.03, BLK);
    });
    [OZ0, OZ1].forEach(function (zz) { b.box(-0.85, (OY0 + OY1) / 2, zz, 0.03, OY1 - OY0, 0.03, BLK); });
    // Fuel tank: milky see-through plastic, the fuel showing blue up to its level, with the level
    // marks and a red full line on the front where you look in
    var TANK = hex("#e7e2d2"), FUEL = hex("#6f9fd0"), LVL = 0.62;
    [-1.0, -1.06].forEach(function (x) {                                                    // (a fine grid, see wallPart)
      b.surf(16, 24, function (u, v) { return [x, lerp(-0.9, 1.3, u), lerp(-1.35, 1.35, v)]; }, TANK);
    });
    b.box(-1.0, lerp(-0.9, LVL, 0.5), 0, 0.012, LVL + 0.9, 2.6, FUEL);                     // fuel seen through the front
    b.box(-0.995, LVL, 0, 0.012, 0.012, 2.6, hex("#2f5f94"));                              // the fuel's top
    for (var mk = 0; mk <= 7; mk++) {                                                       // level marks
      var my = 0.36 + mk * 0.09;
      b.box(-0.99, my, -0.6, 0.01, 0.016, mk % 2 ? 0.1 : 0.2, hex("#2a2c30"));
    }
    b.box(-0.99, lerp(0.36, 0.99, 0.5), -0.6, 0.01, 0.63, 0.016, hex("#2a2c30"));          // their scale line
    b.box(-0.99, 1.0, -0.78, 0.01, 0.02, 0.36, hex("#c8202a"));                            // full
    // The fuel line out of the bottom, forward (the filler on top: FILLER)
    b.rod([-1.1, -0.85, 0.3], [-0.2, -1.7, 0.3], 0.025, BLK);
    // Dark footwells either side of the console (carbon), where the pedals are
    b.box(3.35, -1.75, 0, 1.9, 0.04, 2.9, CF);
    // Center console: a light grey tunnel between the seats, the switch panel's carbon mount, and its top
    b.box(1.55, -1.72, 0, 2.2, 0.36, 0.62, CON);
    b.box(1.55, -1.535, 0, 2.18, 0.012, 0.6, hex("#c4c8cc"));                     // its top, a shade darker
    slab(b, [2.66, -1.55], [2.86, -0.9], 0, 0.44, 0.1, CF);
    // Throttle (right side of the console, at the foot of the switch panel): a round silver
    // quadrant plate on a black base, the silver lever out of it at an angle, a black T knob
    var TP = [2.3, -1.46, 0.2];
    b.box(TP[0], -1.5, TP[2] - 0.02, 0.3, 0.07, 0.1, BLK);
    [TP[2] - 0.035, TP[2] + 0.035].forEach(function (zq) {
      disc(b, [TP[0], TP[1], zq], [0, 0, 1], 0.1, MET); disc(b, [TP[0], TP[1], zq], [0, 0, -1], 0.1, MET);
    });
    b.rod([TP[0], TP[1], TP[2] - 0.05], [TP[0], TP[1], TP[2] + 0.05], 0.025, hex("#8e9399"));        // pivot
    var TK = [2.06, -1.17];
    b.rod([TP[0], TP[1], TP[2]], [TK[0], TK[1], TP[2]], 0.018, MET);                            // lever
    b.rod([TK[0], TK[1], TP[2] - 0.11], [TK[0], TK[1], TP[2] + 0.06], 0.045, BLK);               // T knob, across
    ellipsoid(b, [TK[0], TK[1], TP[2] - 0.11], 0.045, 0.045, 0.025, BLK);
    ellipsoid(b, [TK[0], TK[1], TP[2] + 0.06], 0.045, 0.045, 0.025, BLK);
    // Throttle friction: a silver collar with a small black wheel on the quadrant's inner side
    b.rod([TP[0] + 0.05, TP[1] - 0.03, TP[2] - 0.12], [TP[0] + 0.05, TP[1] - 0.03, TP[2] - 0.05], 0.02, MET);
    b.rod([TP[0] + 0.05, TP[1] - 0.03, TP[2] - 0.15], [TP[0] + 0.05, TP[1] - 0.03, TP[2] - 0.12], 0.04, BLK);
    // Choke: a short silver lever with a round black knob, beside the throttle
    var CK = [2.36, -1.52, 0.0];
    b.box(CK[0], CK[1], CK[2], 0.12, 0.04, 0.06, BLK);
    b.rod([CK[0], CK[1] + 0.02, CK[2]], [CK[0] - 0.08, CK[1] + 0.17, CK[2]], 0.012, MET);
    ellipsoid(b, [CK[0] - 0.08, CK[1] + 0.19, CK[2]], 0.035, 0.035, 0.035, BLK);
    // A small green button further back on the console
    b.box(1.95, -1.52, 0.2, 0.07, 0.02, 0.07, BLK);
    b.box(1.95, -1.5, 0.2, 0.045, 0.03, 0.045, hex("#2fbf4a"));
    // Wheel brake lever on its carbon plate between the seats (pull up and back to brake)
    b.box(1.25, -1.535, -0.12, 0.55, 0.02, 0.3, CF);
    b.box(1.38, -1.5, -0.12, 0.14, 0.06, 0.08, BLK);
    slab(b, [1.42, -1.48], [1.02, -1.4], -0.12, 0.06, 0.035, MET);
    b.rod([1.08, -1.405, -0.12], [0.9, -1.39, -0.12], 0.032, BLK);                               // its grip
    b.rod([1.3, -1.46, -0.12], [1.3, -1.38, -0.12], 0.012, MET);                                  // the lock button
    ellipsoid(b, [1.3, -1.37, -0.12], 0.02, 0.012, 0.02, hex("#c8202a"));
    // Control sticks: a black ribbed grip on a straight shaft out of a black leather boot
    [-1, 1].forEach(function (sd) {
      var z = sd * 0.78;
      b.surf(12, 16, function (u, v) {                                    // the boot, wrinkled
        var a = v * Math.PI * 2, r = lerp(0.18, 0.04, Math.pow(u, 0.7)) * (1 + 0.07 * Math.sin(u * 34));
        return [lerp(2.02, 1.98, u) + r * Math.cos(a), lerp(-1.88, -1.48, u), z + r * Math.sin(a)];
      }, BOOT);
      b.rod([1.98, -1.52, z], [1.9, -1.0, z], 0.022, hex("#2a2c2f"));                   // shaft
      var G0 = [1.9, -1.0], G1 = [1.86, -0.6];
      b.surf(10, 18, function (u, v) {                                    // the grip, fatter in the hand, ribbed
        var a = v * Math.PI * 2, r = (0.04 + 0.022 * Math.sin(Math.PI * Math.min(1, u * 1.15))) * (1 - 0.06 * (Math.floor(u * 14) % 2));
        return [lerp(G0[0], G1[0], u) + r * Math.cos(a), lerp(G0[1], G1[1], u), z + r * Math.sin(a)];
      }, BELT);
      ellipsoid(b, [G1[0], G1[1], z], 0.045, 0.03, 0.045, BELT);                         // its top
      b.rod([G1[0] - 0.035, G1[1] - 0.05, z], [G1[0] - 0.05, G1[1] - 0.04, z], 0.012, hex("#c8202a"));   // the push-to-talk button
    });
    // Rudder pedals: a pair for each seat, either side of the console, in the dark footwell. Each
    // pedal is a silver tube frame hung on a pivot at the floor, with a lower rung and a toe-brake
    // bar across the top, and a strut from its top forward to the brake cylinder at the firewall.
    var SIL = hex("#cfd3d8"), CYL = hex("#6f747a");
    [-1, 1].forEach(function (sd) {
      b.rod([3.62, -1.82, sd * 0.42], [3.62, -1.82, sd * 1.25], 0.03, SIL);                   // its cross tube
    });
    [-1.02, -0.55, 0.55, 1.02].forEach(function (z) {
      var foot = [3.55, -1.82], top = [3.2, -1.16], W = 0.1;
      [-W, W].forEach(function (dz) { b.rod([foot[0], foot[1], z + dz], [top[0], top[1], z + dz], 0.017, SIL); });   // the two arms
      b.rod([top[0], top[1], z - W - 0.02], [top[0], top[1], z + W + 0.02], 0.022, SIL);         // toe-brake bar
      var mid = vlerp2(foot, top, 0.45);
      b.rod([mid[0], mid[1], z - W], [mid[0], mid[1], z + W], 0.016, SIL);                     // lower rung
      slab(b, vlerp2(foot, top, 0.5), vlerp2(foot, top, 0.92), z, 2 * W, 0.012, hex("#3f4348"));   // the pedal plate
      b.rod([top[0] + 0.02, top[1], z], [3.95, -1.3, z], 0.013, SIL);                           // strut forward
      b.rod([3.95, -1.3, z], [4.3, -1.3, z], 0.03, CYL);                                        // brake cylinder
      ellipsoid(b, [foot[0], foot[1], z], 0.035, 0.035, 0.035, CYL);                            // pivot
    });
    // Seats, like the photo of the cabin: cream shells with charcoal middle panels and a thin red
    // pinstripe, a tall reclined back with the headrest built into its top, a 4-point harness
    var CHAR = hex("#3b3d40"), PIN = hex("#b3262b"), CREAM = hex("#d9d1bd");
    function off(p, f, d) { return [p[0] + f[0] * d, p[1] + f[1] * d]; }
    [-1, 1].forEach(function (sd) {
      var z = sd * 0.78;
      // Cushion: line along its middle from front to back, "up" = its top face
      var C0 = [1.2, -1.66], C1 = [0.15, -1.7], cu = [-0.04 / 1.05, 1];
      slab(b, C0, C1, z, 1.0, 0.18, CREAM);
      slab(b, off(vlerp2(C0, C1, 0.06), cu, 0.095), off(vlerp2(C0, C1, 0.9), cu, 0.095), z, 0.52, 0.03, CHAR);
      slab(b, off(vlerp2(C0, C1, 0.08), cu, 0.112), off(vlerp2(C0, C1, 0.88), cu, 0.112), z, 0.022, 0.01, PIN);
      // Back: from the back of the cushion up to the headrest; f = its front face
      var B0 = [0.15, -1.6], B1 = [-0.62, 1.0], L = Math.sqrt(0.77 * 0.77 + 2.6 * 2.6), f = [2.6 / L, 0.77 / L];
      var top = sd < 0 ? HEAD : b;               // the left seat's head pad comes out (fuel check)
      slab(b, B0, vlerp2(B0, B1, 0.76), z, 1.0, 0.2, CREAM);
      slab(top, vlerp2(B0, B1, 0.76), B1, z, 1.0, 0.2, CREAM);
      slab(b, off(vlerp2(B0, B1, 0.06), f, 0.11), off(vlerp2(B0, B1, 0.74), f, 0.11), z, 0.52, 0.03, CHAR);
      slab(b, off(vlerp2(B0, B1, 0.08), f, 0.127), off(vlerp2(B0, B1, 0.72), f, 0.127), z, 0.022, 0.01, PIN);
      slab(top, off(vlerp2(B0, B1, 0.79), f, 0.11), off(vlerp2(B0, B1, 0.99), f, 0.11), z, 0.56, 0.03, CHAR);   // headrest panel
      slab(top, off(vlerp2(B0, B1, 0.82), f, 0.14), off(vlerp2(B0, B1, 0.96), f, 0.14), z, 0.32, 0.05, CREAM);  // and its pad
      // Side bolsters, cream like the shell
      [-1, 1].forEach(function (s2) {
        slab(b, [1.15, -1.58], [0.2, -1.62], z + s2 * 0.47, 0.1, 0.17, CREAM);
        slab(b, [0.12, -1.48], [-0.5, 0.55], z + s2 * 0.47, 0.1, 0.26, CREAM);
      });
      // Harness: shoulder straps through the slots by the headrest and down the back, lap belts
      // from the hips, all into a round buckle on the lap
      [-0.15, 0.15].forEach(function (dz) {
        slab(b, off(vlerp2(B0, B1, 0.78), f, 0.135), off(vlerp2(B0, B1, 0.12), f, 0.135), z + dz, 0.085, 0.015, BELT);
        slab(b, off(vlerp2(B0, B1, 0.12), f, 0.135), [0.55, -1.47], z + dz * 0.4, 0.085, 0.015, BELT);
        b.box(off(vlerp2(B0, B1, 0.78), f, 0.12)[0], off(vlerp2(B0, B1, 0.78), f, 0.12)[1], z + dz, 0.05, 0.03, 0.11, BLK);  // strap slot
      });
      [-1, 1].forEach(function (s2) {                                // lap belts, from each hip to the buckle
        var h = [0.2, -1.5, z + s2 * 0.42], k = [0.55, -1.47, z + s2 * 0.05], d = vsub(k, h), L2 = Math.hypot(d[0], d[2]),
          q = [-d[2] / L2 * 0.045, 0, d[0] / L2 * 0.045];
        b.quad([h[0] + q[0], h[1], h[2] + q[2]], [k[0] + q[0], k[1], k[2] + q[2]], [k[0] - q[0], k[1], k[2] - q[2]], [h[0] - q[0], h[1], h[2] - q[2]], [0, 1, 0], BELT);
      });
      b.box(0.58, -1.47, z, 0.11, 0.05, 0.11, BLK);                   // buckle
      disc(b, [0.58, -1.443, z], [0, 1, 0], 0.035, MET);
    });
    // A black storage pocket between the seats
    b.box(0.05, -1.3, 0, 0.42, 0.42, 0.16, BLK);
    // Overhead, behind your head: the wing's carry-through box across the cabin, a tube under it
    // and wiring along it
    b.box(-0.35, 1.45, 0, 0.8, 0.3, 3.1, hex("#454b3d"));
    b.rod([-0.05, 1.27, -1.45], [-0.05, 1.27, 1.45], 0.028, MET);
    [[-0.5, 1.29, hex("#7a2a2a")], [-0.4, 1.285, BLK], [-0.28, 1.29, hex("#5a3d6e")]].forEach(function (w) {
      b.rod([w[0], w[1], -1.3], [w[0], w[1], 1.3], 0.012, w[2]);
    });
    // The parachute (BPRS) handle, overhead between the seats: a red T-handle on its bracket, the
    // safety pin through it and the red "remove before flight" tag hanging off the pin
    var BR = hex("#c8202a");
    b.box(0.02, 1.25, 0, 0.16, 0.06, 0.12, BLK);                               // bracket
    b.rod([0.02, 1.22, 0], [0.06, 1.06, 0], 0.022, BR);                         // handle shaft
    b.rod([0.06, 1.05, -0.1], [0.06, 1.05, 0.1], 0.028, BR);                    // the T
    b.rod([0.02, 1.18, -0.07], [0.02, 1.18, 0.07], 0.008, MET);                 // safety pin
    torus3(b, [0.02, 1.18, 0.085], 0.025, 0.006, MET);
    slab(b, [0.02, 1.15], [0.03, 0.86], 0.1, 0.055, 0.006, BR);                 // the tag
    slab(b, [0.022, 1.06], [0.026, 0.95], 0.1, 0.035, 0.008, hex("#f2f2f2"));    // (its white lettering)
    // A small switch plate beside it
    b.box(0.0, 1.27, 0.3, 0.14, 0.03, 0.16, hex("#9aa0a6"));
    [[-0.035, 0.27], [0.035, 0.27], [-0.035, 0.33], [0.035, 0.33]].forEach(function (q) {
      b.rod([q[0], 1.255, q[1]], [q[0], 1.22, q[1]], 0.007, MET);
    });
    // Compass, on top of the glareshield in the middle
    b.box(3.4, 0.27, 0, 0.22, 0.2, 0.26, BLK);
    b.box(3.29, 0.27, 0, 0.01, 0.1, 0.16, hex("#e9e3cf"));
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
  // (Measured off the handbook's three-view: the wing's inner half is straight, 3.1 ft front to
  // back, then it narrows with its front edge curving back; wing area 99.9 sq ft, tailplane 11.6.)
  function wingTaper(as) { return Math.pow(Math.max(0, as - 9.8) / 6.65, 1.25); }
  var AW = { span: 17.2, le: function (as) { return 2.09 - 0.53 * wingTaper(as); }, c: function (as) { return 3.13 - 0.72 * wingTaper(as); },
             y0: 1.62, rise: 0.035, tt: 0.15, tip: 0.85, camber: 1, hinge: 0.8, inner: 1.55, outer: 16.3 };
  var AT = { span: 3.65, le: function (as) { return -11.62 - 0.155 * as; }, c: function (as) { return 2.02 - 0.242 * as; },
             y0: 3.55, rise: 0, tt: 0.11, tip: 0.5, camber: 0, hinge: 0.62, inner: 0.15, outer: 3.1 };
  // The fin and rudder: y0 (inside the boom) to y1, its chord and front edge at each, and where the
  // rudder starts (0 to 1 of the chord). finSide: a point on its side at height y, xa back.
  var FIN = { y0: -0.15, y1: 3.56, c0: 3.15, c1: 1.88, l0: -10.76, l1: -11.9, h0: 0.54, h1: 0.65 };
  function finSide(y, xa) {
    var u = (y - FIN.y0) / (FIN.y1 - FIN.y0), c = lerp(FIN.c0, FIN.c1, u), le = lerp(FIN.l0, FIN.l1, u);
    return { x: le - xa * c, z: foilThick(xa) * 0.12 * c, hinge: lerp(FIN.h0, FIN.h1, u) };
  }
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
    if (F === AW) {
      // The flaperon's outer end, by the wingtip: a dark end rib with a drain hole ringed in red.
      // It's hidden behind the wingtip until the flaperon goes down.
      capEnd(b, ringAt(NV, function (v) { return pt(s1, v); }), hex("#3b3f44"), sd);
      var as1 = Math.abs(s1), c1 = F.c(as1), xa = h + 0.6 * (1 - h),
        dp = [F.le(as1) - xa * c1, F.y0 + F.rise * as1 + 0.03 * c1 * 4 * xa * (1 - xa) * F.camber, s1 + sd * 0.004];
      disc(b, dp, [0, 0, sd], 0.045, hex("#c8262b"));
      disc(b, [dp[0], dp[1], dp[2] + sd * 0.002], [0, 0, sd], 0.02, hex("#0b0c0d"));
    } else capEnd(b, ringAt(NV, function (v) { return pt(s1, v); }), col, sd);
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
  var PROP_HUB = [6.65, -0.52, 0];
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
    b.surf(40, 16, bladeSurf(2.7, [0, 0, 0]), hex("#2a2d31"));
    return b;
  }
  function propDisc() {
    var b = new Builder(), c = hex("#4a4e54"), n = [1, 0, 0], R = 2.75, N = 32;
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
    M.stat = mesh(staticModel()); M.signs = mesh(signModel()); M.fence = mesh(fenceMeshModel()); M.reg = mesh(regDecalModel()); M.logo = mesh(logoDecalModel()); M.quarry = mesh(quarryModel());
    M.alpha = mesh(alphaModel()); M.roofStick = mesh(roofStickers()); M.fuelSign = mesh(fuelSignModel()); M.cessna = mesh(cessnaModel());
    M.wingOnly = mesh(wingOnlyModel()); M.cabin = mesh(cabinModel());
    M.cockpit = mesh(insideBody(cockpitModel())); M.headrest = mesh(HEAD); M.panel = mesh(panelModel()); M.screensOff = mesh(SCREENS_OFF);
    M.doorway = { L: mesh(DOORWAY.L), R: mesh(DOORWAY.R) };
    M.glass = mesh(GLASS.body); M.lining = mesh(GLASS.lining);
    M.doors = {};
    [["L", -1], ["R", 1]].forEach(function (dd) {
      var D = doorParts(dd[1]);
      M.doors[dd[0]] = { lv: D.levels.map(function (L) { return { m: mesh(L.b), hm: mesh(L.hb), g: mesh(L.g), lin: mesh(L.lin) }; }),
                         H: D.H, HH: D.HH, sign: D.sign, open: D.open };
    });
    // Your Alpha's moving parts: the two flaperons and the two halves of the elevator.
    M.moving = [];
    [[AW, "wing"], [AT, "tail"]].forEach(function (f) {
      [-1, 1].forEach(function (sd) {
        var part = movingSurface(f[0], sd, hex("#dde2e7"));
        M.moving.push({ m: mesh(part.b), H: part, kind: f[1], sd: sd });
      });
    });
    M.brake = { L: mesh(BRAKE.L), R: mesh(BRAKE.R) };
    M.oil = { flap: mesh(OIL.flap), stick: mesh(OIL.stick) };
    M.filler = { cap: mesh(FILLER.cap), well: mesh(FILLER.well) };
    // The lights lit: the lamp glowing in its lens, a soft halo round it, and the white strobe
    M.nav = navLights().map(function (L) {
      var g = new Builder(), h = new Builder(), w = new Builder(), col = L.on;
      ellipsoid(g, L.c, L.r[0] * 1.06, L.r[1] * 1.12, L.r[2] * 1.08, col);
      ellipsoid(h, L.c, 0.5, 0.42, 0.46, col);
      ellipsoid(h, L.c, 0.85, 0.7, 0.78, col);
      ellipsoid(w, L.c, 0.75, 0.65, 0.7, [1, 1, 1]);
      ellipsoid(w, L.c, 1.3, 1.1, 1.2, [1, 1, 1]);
      return { glow: mesh(g), halo: mesh(h), flash: mesh(w) };
    });
    // The landing light lit: its four LEDs bright, with a soft glow in front
    (function () {
      var g = new Builder(), h = new Builder(), WL = [1, 1, 0.94];
      [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(function (q) {
        ellipsoid(g, [LAND[0], LAND[1] + q[0] * 0.037, LAND[2] + q[1] * 0.037], 0.012, 0.03, 0.03, WL);
      });
      ellipsoid(h, [LAND[0] + 0.12, LAND[1], LAND[2]], 0.25, 0.22, 0.22, WL);
      ellipsoid(h, [LAND[0] + 0.3, LAND[1], LAND[2]], 0.55, 0.42, 0.42, WL);
      M.land = { glow: mesh(g), halo: mesh(h) };
    })();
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
    T.logo = texture(logoCanvas()); T.fuelSign = texture(fuelSignCanvas()); T.roofStick = texture(roofStickersCanvas());
    T.panel = texture(panelCanvas());
    T.rwy = []; for (ri = 0; ri < RWY_PARTS; ri++) T.rwy.push(texture(runwayCanvas(ri)));
    // The ground's fine texture lives on its own texture unit (1), so it can sit under any picture.
    gl.activeTexture(gl.TEXTURE1);
    T.detail = texture(detailCanvas(), true);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(U.uDetail, 1);
    T.sky = texture(skyCanvas());
    return true;
  }

  // Black over the screens while they're off, thinning as they come up
  function screensDark(mat) {
    var a = 1 - screensOn();
    if (a <= 0.001) return;
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    draw(M.screensOff, mat, { unlit: true, tint: [1, 1, 1, a] });
    gl.disable(gl.BLEND); gl.depthMask(true);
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

  var el = null, canvas, labelsEl, hintEl, resetBtn, fullBtn, DRAG_HINT = "Drag to look around · pinch or scroll to zoom";
  var st = null;
  var raf = 0, lastT = 0;

  function setup() {
    el = document.getElementById("scene");
    if (!el) return false;
    el.innerHTML = '<div class="scene-box"><canvas class="scene-canvas" aria-hidden="true"></canvas>' +
      '<div class="scene-labels" aria-hidden="true"></div>' +
      '<div class="scene-hint" aria-hidden="true">Drag to look around · pinch or scroll to zoom</div>' +
      '<button class="scene-reset" type="button" hidden>↺ Reset view</button>' +
      '<button class="scene-full-btn" type="button" aria-label="Full screen">⛶ Full screen</button></div>';
    canvas = el.querySelector("canvas");
    labelsEl = el.querySelector(".scene-labels");
    hintEl = el.querySelector(".scene-hint");
    resetBtn = el.querySelector(".scene-reset");
    resetBtn.addEventListener("click", resetView);
    fullBtn = el.querySelector(".scene-full-btn");
    fullBtn.addEventListener("click", function () { fullScreen(!document.body.classList.contains("scene-full")); });
    // Leaving the browser's own full screen (Esc, or the back gesture) leaves ours too.
    document.addEventListener("fullscreenchange", function () {
      if (!document.fullscreenElement && document.body.classList.contains("scene-full")) fullScreen(false);
    });
    lookControls();
    try {
      if (!initGL(canvas)) glFailed = true;
    } catch (e) {
      glFailed = true;
      if (window.console) console.warn("Map: 3D view not available", e);
    }
    window.addEventListener("resize", function () { if (st && !el.hidden) { measure(); kick(); } });
    return true;
  }

  // The view fills the whole window while you fly, with the steps (#app) in a panel on top of it.
  // st.clear is the part of the view the panel and the top buttons leave clear (px): the camera is
  // aimed so that what it looks at sits in the middle of that part, not behind the panel.
  var BAR_H = 52;                                   // the Quit / sound row at the top
  function measure() {
    var r = canvas.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    dpr = Math.min(dpr, Math.sqrt(5e6 / Math.max(1, r.width * r.height)));      // (a limit for huge screens)
    var cl = { x: 0, y: 0, w: r.width || 1, h: r.height || 1 }, app = document.getElementById("app");
    if (app && !document.body.classList.contains("scene-full")) {
      var a = app.getBoundingClientRect();
      if (a.left > r.width * 0.45) cl.w = a.left;                               // panel down the right side
      else if (a.top > 150) { cl.y = BAR_H; cl.h = a.top - BAR_H; }             // panel along the bottom
    }
    st.clear = cl;
    el.style.setProperty("--clear-r", Math.round(r.width - cl.x - cl.w) + "px");
    el.style.setProperty("--clear-b", Math.round(r.height - cl.y - cl.h) + "px");
    canvas.width = Math.max(1, Math.round(r.width * dpr));
    canvas.height = Math.max(1, Math.round(r.height * dpr));
    st.cssW = r.width || 1; st.cssH = r.height || 1;
    st.aspect = cl.w / cl.h;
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
           pos: { x: 0, y: 0, alt: 0, s: null, hdg: 0 }, att: null, cam: null, zoom: 1, zoomWant: 1, rwyTraffic: false,
           doors: { L: { handle: 0, open: 0, want: { handle: 0, open: 0 } }, R: { handle: 0, open: 0, want: { handle: 0, open: 0 } },
                    P: { handle: 1, open: 0, want: { handle: 1, open: 0 } }, B: { handle: 1, open: 0, want: { handle: 1, open: 0 } },
                    N: { handle: 1, open: 0, want: { handle: 1, open: 0 } }, O: { handle: 1, open: 0, want: { handle: 1, open: 0 } }, D: { handle: 1, open: 0, want: { handle: 1, open: 0 } },
                    C: { handle: 0, open: 0, want: { handle: 0, open: 0 } },                  // the fuel cap: handle = unscrewed, open = off
                    F: { handle: 1, open: 0, want: { handle: 1, open: 0 } }, W: { handle: 1, open: 0, want: { handle: 1, open: 0 } },
                    S: { handle: 1, open: 0, want: { handle: 1, open: 0 } }, E: { handle: 1, open: 0, want: { handle: 1, open: 0 } } } };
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
    canvas.style.touchAction = "";
    hintEl.classList.remove("on");
    resetBtn.hidden = true;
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

  // Looking around in the walk-around: drag on the view to walk round the airplane (in the
  // cockpit, to turn your head), pinch or scroll to step closer or further back. "Reset view"
  // goes back to the step's own spot; the next step that moves the camera does too.
  var D2R = Math.PI / 180;
  function freeOn() { return !!(st && st.walkCam && st.walkWant && el && !el.hidden); }
  function freeSpot() {                       // the spot being steered: a copy of the step's
    var w = st.walkWant;
    if (!st.free) {
      st.free = true;
      st.tour = null;
      st.walkWant = w = { ang: w.ang, dist: w.dist, up: w.up, aim: w.aim.slice() };
      resetBtn.hidden = false;
      hintEl.classList.remove("on");
    }
    return w;
  }
  function orbit(dx, dy) {
    var w = freeSpot(), wc = st.walkCam;
    if (wc.dist < 2.2) {                      // in the cockpit: look around from your seat
      turnHead(w, -dx * 0.006 / st.zoom, dy * 0.006 / st.zoom);      // (finer when zoomed in)
    } else {                                  // outside: walk round it, and up or down
      w.ang -= dx * 0.4; w.up = clamp(w.up + dy * 0.05, 1, 20);
      wc.ang = w.ang; wc.up = w.up;
      w.aim = [-1.5, 0.3, 0];                 // (the view eases round to the airplane's middle)
    }
    kick();
  }
  // Turn your head in the cockpit: yaw to the right and pitch up, in radians.
  function turnHead(w, dyaw, dpit) {
    var e = [Math.cos(w.ang * D2R) * w.dist, w.up - GEAR, Math.sin(w.ang * D2R) * w.dist], a = vsub(w.aim, e),
      yaw = Math.atan2(a[2], a[0]) + dyaw, h = Math.sqrt(a[0] * a[0] + a[2] * a[2]),
      pit = clamp(Math.atan2(a[1], h) + dpit, -1.3, 1.1);
    w.aim = [e[0] + Math.cos(yaw) * Math.cos(pit) * 3, e[1] + Math.sin(pit) * 3, e[2] + Math.sin(yaw) * Math.cos(pit) * 3];
    st.walkCam.aim = w.aim.slice();
  }
  // Zooming slows down as you get close. Keep zooming in past the closest spot outside and you
  // glide in through the canopy to sit between the seats. In there, zooming in magnifies what's
  // under your pointer or fingers (px, py on the canvas), up to SEAT_ZOOM times; zoom all the way
  // back out, and a bit more, to step back outside.
  var ZOOM_MIN = 3.2, SEAT_ZOOM = 10, zoomPush = 0;
  function zoomBy(f, px, py) {
    var w = freeSpot(), wc = st.walkCam, lf = Math.log(f);
    if (w.dist < 2.2) {                       // in the cockpit: magnify, or zoom out (enough) to climb out
      if (lf < 0 || st.zoom > 1.001) {
        var z0 = st.zoom, z1 = clamp(z0 / f, 1, SEAT_ZOOM), tn = Math.tan(viewFovy() / 2);
        if (px !== undefined && wc.dist < 2.2) {       // keep the spot under the pointer where it is
          var cl = st.clear, nx = ((px - cl.x) / cl.w * 2 - 1) * tn * st.aspect, ny = (1 - (py - cl.y) / cl.h * 2) * tn,
            fl = Math.max(0.3, Math.sqrt(1 - Math.pow((w.aim[1] - (w.up - GEAR)) / 3.2, 2) || 0.09));
          turnHead(w, (Math.atan(nx / z0) - Math.atan(nx / z1)) / fl, Math.atan(ny / z0) - Math.atan(ny / z1));
        }
        st.zoom = st.zoomWant = z1;
        zoomPush = -0.2;                      // (so you don't shoot straight out of the cabin)
        kick();
        return;
      }
      zoomPush = lf > 0 ? zoomPush + lf : 0;
      if (zoomPush > 0.25) {
        zoomPush = 0;
        st.walkWant = { ang: -60, dist: 6.5, up: 4.6, aim: [-0.5, 0.2, 0] };
      }
      kick();
      return;
    }
    lf *= clamp((w.dist - 1.5) / 9, 0.25, 1);  // gentler the closer you are
    var d = w.dist * Math.exp(lf);
    if (d < ZOOM_MIN) {
      zoomPush = lf < 0 ? zoomPush - lf : 0;
      d = ZOOM_MIN;
      if (zoomPush > 0.12) {                  // pushed on in: into the cabin, between the seats
        zoomPush = 0;
        var c = WALK.cockpit;
        st.walkWant = { ang: c.ang, dist: c.dist, up: c.up, aim: c.aim.slice() };
        kick();
        return;
      }
    } else zoomPush = 0;
    w.dist = clamp(d, ZOOM_MIN, 70); wc.dist = w.dist;
    kick();
  }
  // Full screen: the 3D view fills the screen (and the browser goes full screen where it can,
  // not on iPhones), so you can look round the airplane with more room.
  function fullScreen(on) {
    document.body.classList.toggle("scene-full", on);
    fullBtn.textContent = on ? "✕ Exit full screen" : "⛶ Full screen";
    var d = document, de = d.documentElement;
    try {
      if (on && de.requestFullscreen && !d.fullscreenElement) { var pr = de.requestFullscreen(); if (pr && pr.catch) pr.catch(function () {}); }
      if (!on && d.fullscreenElement && d.exitFullscreen) { var px = d.exitFullscreen(); if (px && px.catch) px.catch(function () {}); }
    } catch (e) { /* the CSS full screen still works */ }
    if (st) { measure(); kick(); setTimeout(function () { if (st && !el.hidden) { measure(); kick(); } }, 300); }
  }
  function resetView() {
    if (!st || !st.walkName) return;
    st.free = false;
    st.zoomWant = 1;
    st.walkWant = WALK[st.walkName];
    resetBtn.hidden = true;
    kick();
  }
  function lookControls() {
    var pts = {};
    canvas.addEventListener("pointerdown", function (e) {
      if (!freeOn()) return;
      pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* fine without it */ }
    });
    canvas.addEventListener("pointermove", function (e) {
      var p = pts[e.pointerId];
      if (!p || !freeOn()) return;
      var ids = Object.keys(pts);
      if (ids.length >= 2) {                  // two fingers: pinch to zoom
        var o = pts[ids[0] == e.pointerId ? ids[1] : ids[0]],
          d0 = Math.sqrt(Math.pow(p.x - o.x, 2) + Math.pow(p.y - o.y, 2)),
          d1 = Math.sqrt(Math.pow(e.clientX - o.x, 2) + Math.pow(e.clientY - o.y, 2));
        if (d0 > 10 && d1 > 10) {
          var cr = canvas.getBoundingClientRect();
          zoomBy(d0 / d1, (e.clientX + o.x) / 2 - cr.left, (e.clientY + o.y) / 2 - cr.top);
        }
      } else {
        orbit(e.clientX - p.x, e.clientY - p.y);
      }
      p.x = e.clientX; p.y = e.clientY;
      e.preventDefault();
    });
    function lift(e) { delete pts[e.pointerId]; }
    canvas.addEventListener("pointerup", lift);
    canvas.addEventListener("pointercancel", lift);
    canvas.addEventListener("wheel", function (e) {
      if (!freeOn()) return;
      e.preventDefault();
      var cr = canvas.getBoundingClientRect();
      zoomBy(Math.exp(e.deltaY * 0.0015), e.clientX - cr.left, e.clientY - cr.top);
    }, { passive: false });
    // Arrow keys: left/right walk round (in the cockpit, turn your head), up/down step closer
    // or further back (into and out of the cockpit, as zooming does). Hold Shift with up/down
    // to look higher or lower instead.
    window.addEventListener("keydown", function (e) {
      if (!freeOn() || e.altKey || e.ctrlKey || e.metaKey) return;
      var t = e.target && e.target.tagName;
      if (t === "INPUT" || t === "TEXTAREA" || t === "SELECT") return;
      var k = e.key;
      if (k === "ArrowLeft") orbit(-12, 0);
      else if (k === "ArrowRight") orbit(12, 0);
      else if (k === "ArrowUp") { if (e.shiftKey) orbit(0, -8); else zoomBy(0.9); }
      else if (k === "ArrowDown") { if (e.shiftKey) orbit(0, 8); else zoomBy(1 / 0.9); }
      else return;
      e.preventDefault();
    });
  }

  // Work the doors: want = { L: { handle, open }, R: {...} } (handle 1 = vertical, unlocked;
  // open 1 = up on its pin). Opening turns the handle first, then lifts the door; closing lowers
  // the door, then turns the handle. now = true puts them there at once (going back a step).
  var HANDLE_S = 0.8, OPEN_S = 1.8, CLOSE_S = 1.5;
  function doors(want, now) {
    if (!st) return;
    Object.keys(want).forEach(function (k) {
      var D = st.doors[k];
      if (!D) return;
      if (k === "E" && want[k].open === 1 && D.want.open !== 1) st.powerAt = now ? null : performance.now() / 1000;
      D.want = { handle: want[k].handle, open: want[k].open };
      if (now) { D.handle = D.want.handle; D.open = D.want.open; }
    });
    kick();
  }
  // Are the navigation lights and strobes on? In the walk-around, from the lights check until the
  // master goes off (door state N); in flight, whenever the engine's running.
  // NAV_TEST: for testing, the lights are on (and flashing) from the start. Set to false so they
  // only come on at the lights check.
  var NAV_TEST = false;
  // The panel's screens: in the walk-around they're off until the master and avionics go on
  // (door state E), then stay dark about 3 seconds and fade up; in flight they're on.
  var POWER_WAIT = 3, POWER_FADE = 1.5;
  function screensOn() {
    if (!st || !st.walkCam) return 1;
    if (st.doors.E.want.open !== 1) return 0;
    if (st.powerAt == null) return 1;
    return clamp((performance.now() / 1000 - st.powerAt - POWER_WAIT) / POWER_FADE, 0, 1);
  }
  function navOn() { return !!st && (NAV_TEST || (st.walkCam ? st.doors.N.want.open === 1 : st.rpm > 0.05)); }
  // Where the left seat's head pad is: in the seat (0), or lifted out and laid on the cushion (1).
  function headMat() {
    var t = ease(st.doors.P.open), c0 = [-0.43, 0.72, -0.78];
    var d = [1.05 * t, -2.0 * t + 0.55 * Math.sin(Math.PI * t), 0];
    var m = hingeTurn({ p: c0, axis: [0, 0, 1] }, -75 * t);
    m[12] += d[0]; m[13] += d[1]; m[14] += d[2];
    return m;
  }
  // Where the fuel cap is: unscrewed a turn and a half (the last bit of doing it up in two short
  // pulls, checking it's tight), then lifted off and laid down behind the filler.
  var CAP_S = 2.8;
  function capMat() {
    var C = st.doors.C, h = C.handle, o = C.open,
      deg = 12 * ease(clamp(h / 0.12, 0, 1)) + 22 * ease(clamp((h - 0.2) / 0.12, 0, 1)) + 506 * ease(clamp((h - 0.38) / 0.62, 0, 1)),
      m = hingeTurn({ p: FILLER.p, axis: FILLER.n }, deg), up = 0.04 * deg / 540 + 0.3 * Math.sin(Math.PI * ease(o)),
      side = ease(clamp((o - 0.3) / 0.7, 0, 1));
    for (var i = 0; i < 3; i++) m[12 + i] += FILLER.n[i] * up + (FILLER.rest[i] - FILLER.p[i]) * side;
    return m;
  }
  // One frame of the doors moving. Returns true while any of them is still moving.
  function stepDoors(dt) {
    var moving = false;
    Object.keys(st.doors).forEach(function (k) {
      var D = st.doors[k], w = D.want, HS = k === "C" ? CAP_S : HANDLE_S;
      // The dipstick waits for the oil door to open, and the door for the dipstick to be back in.
      if ((k === "D" && D.open < w.open && st.doors.O.open < 1 && st.doors.O.want.open === 1) ||
          (k === "O" && D.open > w.open && st.doors.D.open > 0 && st.doors.D.want.open === 0)) { moving = true; return; }
      if (D.open < w.open) {
        if (D.handle < 1) D.handle = Math.min(1, D.handle + dt / HS);
        else D.open = Math.min(w.open, D.open + dt / OPEN_S);
      } else if (D.open > w.open) {
        D.open = Math.max(w.open, D.open - dt / CLOSE_S);
      } else if (D.handle !== w.handle) {
        D.handle = D.handle < w.handle ? Math.min(w.handle, D.handle + dt / HS) : Math.max(w.handle, D.handle - dt / HS);
      }
      if (D.open !== w.open || D.handle !== w.handle) moving = true;
    });
    return moving;
  }

  // Preflight walk-around: walk the camera to one of the WALK spots round the parked airplane.
  // The first call stops the engine and starts the walk from a look at the whole airplane.
  // name can also be a list of stops, [{ view, label, s }]: the camera goes to each in turn, shows its
  // label, and stays s seconds once it's there (the last stop has no s: it stays). Looking around by
  // hand or walking somewhere else ends the list. A stop can also work a door once the camera's there
  // (doors, as for a step; its s seconds count from when that's done). Walking on always puts the fuel cap back.
  function walk(name, next) {
    var stops = Array.isArray(name) ? name : null;
    if (stops) name = stops[0].view;
    var w = WALK[name];
    if (!st || !el || el.hidden || !w) return;
    if (st.tour) hintEl.classList.remove("on");
    st.tour = null;
    if (!next) doors({ C: { handle: 0, open: 0 } });
    if (!st.walkCam) {
      var o = WALK.overview;
      st.walkCam = { ang: o.ang, dist: o.dist, up: o.up, aim: o.aim.slice() };
      st.rpm = st.pwrWant = 0;
      canvas.style.touchAction = "none";            // drags on the view move the camera, not the page
      hintEl.textContent = DRAG_HINT;
      hintEl.classList.add("on");
      setTimeout(function () { if (!st || !st.tour) hintEl.classList.remove("on"); }, 5000);
    }
    if (stops) {
      st.tour = { stops: stops, held: false };
      if (stops[0].label) { hintEl.textContent = stops[0].label; hintEl.classList.add("on"); }
    }
    st.walkName = name;
    st.free = false;
    st.zoomWant = 1;
    resetBtn.hidden = true;
    st.walkWant = w;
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
  // Walk-around: F = flaperons lowered all the way (the drain hole in each one's outer end
  // shows), W = flaperons moving up and down (the movement check). The ends' drain holes show
  // whenever they're down.
  var WALK_FLAP = 25, WIGGLE = { up: 18, down: 25, s: 2.6 };
  function walkFlap() {
    var D = st.doors, w = (Math.sin(performance.now() / 1000 * Math.PI * 2 / WIGGLE.s) + 1) / 2;
    return WALK_FLAP * ease(D.F.open) + ease(D.W.open) * lerp(-WIGGLE.up, WIGGLE.down, w);
  }
  function movingParts(mat) {
    var wf = st.walkCam ? walkFlap() : 0;
    return M.moving.map(function (P) {
      var deg = P.kind === "wing" ? (st.flap || 0) + wf - P.sd * (st.ail || 0) : (st.elev || 0);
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
    if (fullBtn && document.body.classList.contains("scene-full")) fullScreen(false);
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
    // The doors (walk-around), then the walk round the airplane toward the wanted spot (WALK).
    var doorsMoving = stepDoors(dt);
    var wc = st.walkCam, ww = st.walkWant, walkDone = !doorsMoving;
    if (wc && ww && !doorsMoving) {
      var kw = k(0.55);
      wc.ang += angDiff(wc.ang, ww.ang) * kw;
      wc.dist += (ww.dist - wc.dist) * kw;
      wc.up += (ww.up - wc.up) * kw;
      for (var wi = 0; wi < 3; wi++) wc.aim[wi] += (ww.aim[wi] - wc.aim[wi]) * kw;
      var tour = st.tour;                            // at a stop on a list: stay its s seconds, then on to the next
      if (tour && !tour.held && (tour.stops.length > 1 || tour.stops[0].doors) && Math.abs(angDiff(wc.ang, ww.ang)) < 1.5 && Math.abs(ww.dist - wc.dist) < 0.06 &&
          Math.abs(ww.up - wc.up) < 0.06 && Math.abs(ww.aim[0] - wc.aim[0]) + Math.abs(ww.aim[1] - wc.aim[1]) + Math.abs(ww.aim[2] - wc.aim[2]) < 0.1) {
        if (tour.stops[0].doors && !tour.worked) { tour.worked = true; doors(tour.stops[0].doors); doorsMoving = true; }
        else {
          tour.held = true;
          if (tour.stops.length > 1) setTimeout(function () { if (st && st.tour === tour) walk(tour.stops.slice(1), true); }, (tour.stops[0].s || 2) * 1000);
        }
      }
      walkDone = Math.abs(angDiff(wc.ang, ww.ang)) < 0.05 && Math.abs(ww.dist - wc.dist) < 0.01 && Math.abs(ww.up - wc.up) < 0.01 &&
        Math.abs(ww.aim[0] - wc.aim[0]) + Math.abs(ww.aim[1] - wc.aim[1]) + Math.abs(ww.aim[2] - wc.aim[2]) < 0.01 && !doorsMoving;
    }
    if (st.zoom !== st.zoomWant) {            // the cockpit zoom easing back out (a new step, Reset view)
      st.zoom += (st.zoomWant - st.zoom) * k(0.3);
      if (Math.abs(st.zoom - st.zoomWant) < 0.005) st.zoom = st.zoomWant; else walkDone = false;
    }
    var settled = walkDone && !moving && Math.abs(angDiff(c.hdg, camWant)) < 0.05 && Math.abs(tiltWant - c.tilt) < 0.05 && Math.abs(at.bank) < 0.05 &&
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
    // Walk-around, S: the propeller turned slowly by hand to look over both blades
    var byHand = st.walkCam && !spinning && st.doors.S.open > 0;
    if (byHand) st.propAng = (st.propAng + 1.1 * ease(st.doors.S.open) * dt) % (Math.PI * 2);
    var so = screensOn(), walkMoving = !!st.walkCam && (byHand || st.doors.W.open > 0 || (so > 0 && so < 1) || (st.doors.E.want.open === 1 && st.powerAt != null && so === 0));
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
    if (moving || !settled || !engineSettled || spinning || navOn() || walkMoving) raf = requestAnimationFrame(frame);
  }

  // The view's height as an angle: about 70 degrees across, whatever the shape of the box. (In
  // flight a wide, low view keeps at least 52 degrees, so the tail doesn't drop off the bottom.)
  function viewFovy() {
    return clamp(2 * Math.atan(Math.tan(35 * Math.PI / 180) / st.aspect), (st.walkCam ? 35 : 52) * Math.PI / 180, 62 * Math.PI / 180);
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
    // The walk-around: standing beside the parked airplane, looking at the part being checked.
    var wk = st.walkCam;
    if (wk) {
      var Mw = placeMatrix(pos.x, py, pos.y, at.hdg, at.pitch, at.bank), wa = wk.aim,
        wy = (at.hdg + wk.ang) * Math.PI / 180;
      eye = [pos.x + Math.cos(wy) * wk.dist, pos.alt + wk.up, pos.y + Math.sin(wy) * wk.dist];
      look = [Mw[0] * wa[0] + Mw[4] * wa[1] + Mw[8] * wa[2] + Mw[12], Mw[1] * wa[0] + Mw[5] * wa[1] + Mw[9] * wa[2] + Mw[13],
              Mw[2] * wa[0] + Mw[6] * wa[1] + Mw[10] * wa[2] + Mw[14]];
    }
    var fovy = 2 * Math.atan(Math.tan(viewFovy() / 2) / (wk ? st.zoom : 1));
    var inside = !!(wk && wk.dist < 2.2);           // the walk-around camera has climbed into the cabin
    // Worked out for the clear part of the view (st.clear), then spread out to the whole window.
    var cl = st.clear, PM = perspective(fovy, st.aspect, inCab || wk ? (inside ? 0.1 : 0.25) : 2, 90000);
    PM[0] *= cl.w / st.cssW; PM[5] *= cl.h / st.cssH;
    PM[8] = 1 - (2 * cl.x + cl.w) / st.cssW; PM[9] = (2 * cl.y + cl.h) / st.cssH - 1;
    var VP = mul(PM, lookAt(eye, look, [0, 1, 0]));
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
    var glassAt = [];
    planes.forEach(function (pl) {
      if (!pl) return;
      // (In flight from the pilot's seat: the simple cabin. In the walk-around's cockpit spot
      // you sit inside the real body, looking out through its windows.)
      if (pl.me && inCab) {
        draw(M.wingOnly, pl.mat); draw(M.cabin, pl.mat); draw(M.cockpit, pl.mat); draw(M.headrest, mul(pl.mat, headMat()));
        draw(M.panel, pl.mat, { tex: T.panel, unlit: true });
        screensDark(pl.mat);
      }
      else {
        draw(pl.m, pl.mat);
        if (pl.me) {
          Object.keys(M.doorway).forEach(function (k) { if (st.doors[k].open < 0.01) draw(M.doorway[k], pl.mat); });
          draw(M.cockpit, pl.mat); draw(M.panel, pl.mat, { tex: T.panel, unlit: true }); screensDark(pl.mat);     // seen through the glass
          draw(M.headrest, mul(pl.mat, headMat()));
          draw(M.lining, pl.mat);
        }
      }
      if (pl.me) Object.keys(M.doors).forEach(function (k) {
        var Dm = M.doors[k], D = st.doors[k];
        if (inCab && D.open < 0.01) return;
        var eo = ease(D.open), dm = mul(pl.mat, hingeTurn(Dm.H, Dm.sign * Dm.open * eo)),
          L = Dm.lv[Math.min(Dm.lv.length - 1, Math.round(Math.min(1, eo / 0.6) * (Dm.lv.length - 1)))];   // flatter as it opens
        draw(L.m, dm);
        draw(L.lin, dm);
        draw(L.hm, mul(dm, hingeTurn(Dm.HH, 90 * ease(D.handle))));
        glassAt.push({ m: L.g, mat: dm });
      });
    });
    movingParts(planes[0].mat).forEach(function (q) { draw(q.m, q.mat); });
    if (M.brake && planes[0].me) {                 // the airbrakes, up by how far they're out
      var bm = mul(planes[0].mat, hingeTurn({ p: [0, 0, 0], axis: [1, 0, 0] }, 0));
      bm[13] += BRAKE_UP * ease(st.doors.B.open);
      draw(M.brake.L, bm); draw(M.brake.R, bm);
      // The oil door swings up on its hinge; the dipstick slides out
      draw(M.oil.flap, mul(planes[0].mat, hingeTurn(OIL.H, -OIL_OPEN * ease(st.doors.O.open))));
      var om = mul(planes[0].mat, hingeTurn({ p: [0, 0, 0], axis: [1, 0, 0] }, 0)), ok = 0.85 * ease(st.doors.D.open),
        ow = [OIL.n[0] * ok, OIL.n[1] * ok, OIL.n[2] * ok];
      om = mul(planes[0].mat, new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, ow[0], ow[1], ow[2], 1]));
      draw(M.oil.stick, om);
      draw(M.filler.cap, mul(planes[0].mat, capMat()));
      if (st.doors.C.open > 0) draw(M.filler.well, planes[0].mat, { unlit: true });
      if (navOn()) {                               // the lights on: steady colour, white strobe double-flashing
        var tf = (performance.now() / 1000) % 1.3, flash = tf < 0.07 || (tf > 0.18 && tf < 0.25);
        M.nav.forEach(function (N) { draw(N.glow, planes[0].mat, { unlit: true }); });
        draw(M.land.glow, planes[0].mat, { unlit: true });
        gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE); gl.depthMask(false);
        draw(M.land.halo, planes[0].mat, { unlit: true, tint: [1, 1, 1, 0.3] });
        M.nav.forEach(function (N) {
          draw(N.halo, planes[0].mat, { unlit: true, tint: [1, 1, 1, 0.3] });
          if (flash) draw(N.flash, planes[0].mat, { unlit: true, tint: [1, 1, 1, 0.55] });
        });
        gl.depthMask(true); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.BLEND);
      }
    }
    // The windows: tinted, a little see-through (from outside; inside, you look out through them)
    if (!inCab) {
      var ga = inside ? 0.28 : 0.55;              // lighter from inside, so you can see out
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
      gl.depthMask(false);
      draw(M.glass, planes[0].mat, { tint: [1, 1, 1, ga] });
      glassAt.forEach(function (q) { draw(q.m, q.mat, { tint: [1, 1, 1, ga] }); });
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }

    // The chain-link fence: see-through wire, blended over what's behind it (the screen's own
    // alpha is left alone, so the page never shows through).
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
    gl.depthMask(false);
    draw(M.fence, null, { tex: T.fence, texAlpha: true, tint: [0.92, 0.92, 0.92, 1] });
    if (!inCab && !inside) draw(M.reg, planes[0].mat, { tex: T.reg, texAlpha: true });      // your tail number
    if (!inCab && !inside) draw(M.logo, planes[0].mat, { tex: T.logo, texAlpha: true });    // the ALPHA trainer logo
    if (!inCab && !inside) draw(M.roofStick, planes[0].mat, { tex: T.roofStick, texAlpha: true });   // the parachute stickers
    if (!inCab && !inside) draw(M.fuelSign, planes[0].mat, { tex: T.fuelSign, texAlpha: true });   // what fuel it takes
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
    var box = el.querySelector(".scene-box"), bw = st.clear.w, bh = st.cssH - BAR_H - (st.cssH - st.clear.y - st.clear.h);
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
    taxiMap: taxiMap, walk: walk, doors: doors,
    _state: function () { return st; } };   // for testing only
})();
