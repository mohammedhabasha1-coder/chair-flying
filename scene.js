/*
  CHAIR FLYING — 3D view of the airport.
  Shows your airplane from behind and about 15 ft above it (like a
  third-person view) and flies it to each step. Steps in data.js say
  where the airplane is with  at: "point-name"  (the names are in
  ROUTES below, and listed in data.js). You should not need to edit
  this file. Drawn with WebGL, no extra downloads.

  Not for navigation: the airport is simplified from the FAA diagram.
*/
(function scene() {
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
  // The airport, measured off the FAA airport diagram for KTKI (21 Jan 2027 edition) at true size. The runway goes all
  // the way from Bravo 7 to Bravo 1, as the user wants it. The FAA counts only the 7,002 ft from Bravo 6 to Bravo 2, and says
  // the ends past them are marked as displaced thresholds (see NOTES.md, "Runway all the way").
  var RWY_LEN = 8070;          // all of its pavement; 150 ft wide
  var HALF = RWY_LEN / 2;
  var TAXI_Y = -547;           // Taxiway Bravo, the parallel taxiway west of the runway
  var ALPHA_Y = -848;          // Taxiway Alpha, west of Bravo, along the ramps
  var CHARLIE_Y = 404;         // Taxiway Charlie, east of the runway (south half)
  var CONNECTORS = [-3972, -3464, -1349, -56, 1260, 3463, 3995];   // Bravo 7 (south) ... Bravo 1 (north)
  var B3_X = CONNECTORS[4];    // Bravo 3 carries on west, past Alpha, to the north hangars
  var EAST = [-3983, -3472, -1346];   // Charlie 7, 6 and 5: from the runway to Charlie
  var ACROSS = [-3397, -3169, -1349, -377, 1260, 2550, 3463, 3760];   // between Alpha and Bravo: A6, A5, B5, A3, B3, A2, B2, A1
  var HANGAR_ROW_X = 567;      // the taxi lane between the first two T-hangar rows south of Bravo 3
  // A drainage dip across the way in, just after the turn off Alpha: it runs north-south at z = y,
  // from x0 to x1, half feet each side of its middle, depth feet deep. You cross it at an angle.
  var DIP = { y: -938, x0: 485, x1: 705, half: 9, depth: 0.6 };
  var PARK_Y = -1244;          // where the airplane is parked in that lane
  // The way from Alpha across the dip into the lane
  var DIP_WAY = [{ x: HANGAR_ROW_X + 98, y: ALPHA_Y }, { x: HANGAR_ROW_X + 58, y: DIP.y + 52 }, { x: HANGAR_ROW_X - 2, y: DIP.y - 52 }];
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
  var QUARRY = { x: 24000, z: 4000 }, QUARRY_FOG = 38000;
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
    "base-key": { look: 112, down: 6, eye: [1.1, 0.88, -0.82], mark: "touchdown", tag: "Touchdown point",
      cue: "Touchdown point about 45\u00b0 behind the wing: turn base" }
  };
  // your eyes in the left seat (nose +X, up +Y, right +Z), as high as the middle of the head pad; before the base turn you lean forward a little to look back
  var PILOT_EYE = [0.9, 0.88, -0.84], PROP_REST = 0.3;
  // The main wheels: their middle, feet forward, up and out from the airplane's, and how far out the foot of their legs stands. From the user's photos (from
  // the front, from the right and two from under the belly: all four fit these)
  var MAIN = { x: 0.46, y: -3.15, z: 2.74, leg: 2.46 };
  // The nose wheel: its axle. (Between what the handbook's wheel base of 1.58 m says and what side photos of two sister airplanes do)
  var NOSEW = { x: 5.46, y: -3.25 };
  // The pitot tube's mast (measured in two photos taken from different sides, which agree within an inch) and how far out the tiedown rings
  // are (three photos of sister airplanes say 14 to 15.5 ft; the handbook: ropes at about 45 degrees, down to anchors about 5 m apart)
  var PITOT = { x: 0.97, z: 9.1 }, TIE = 14.8;
  // The three hoses that end in the scoop's open back, from the user's preflight video (28:32 to 28:50; the user's own photo of N388EA shows the two on the right
  // side by side too): two purple ones, the fuel breathers of the two carburetors, and a blue one, the oil system's breather. Where each comes from and where it ends
  var BREATH = {
    oil: { P: [[4.95, -1.46, 0.66], [4.66, -1.6, 0.76], [4.46, -1.69, 0.8], [4.345, -1.742, 0.815]], r: 0.0215, c: [0.16, 0.3, 0.46] },
    right: { P: [[4.95, -1.4, 0.76], [4.66, -1.53, 0.86], [4.46, -1.615, 0.895], [4.335, -1.668, 0.905]], r: 0.017, c: [0.42, 0.22, 0.4] },
    left: { P: [[4.72, -1.5, -0.27], [4.56, -1.63, -0.33], [4.42, -1.76, -0.43], [4.3, -1.838, -0.53]], r: 0.017, c: [0.42, 0.22, 0.4] }
  };
  // Preflight walk-around: the airplane sits parked with the engine off, and the camera walks
  // round it to each area of the checklist. ang = where you stand, degrees round from the nose
  // (+ = right side), dist = feet from the airplane's middle, up = eye height above the ground
  // (kept under the wing, about 5.5 ft, so the walk never goes through it), aim = what you look
  // at, in the airplane's own feet from its middle (forward, up, right).
  var WALK = {
    lights: { ang: 0, dist: 36, up: 9, aim: [-2, 2.2, 0] },   // in front and above: both wingtips and the tail
    oil: { ang: 38, dist: 7.5, up: 5.0, aim: [5.0, 0.3, 1.1] },     // at the right of the cowling, the oil door
    airbrakes: { ang: -120, dist: 17, up: 9.5, aim: [0.5, 3.6, -6.5] },   // up high behind the left wing
    tank: { ang: -29, dist: 1.6, up: 4.75, aim: [-0.7, 0.72, -0.86] },   // in the cabin, looking back at the tank through the opening behind the left head part
    "overview":       { ang: -140, dist: 34, up: 7,   aim: [-1, -0.5, 0] },
    "cabin":          { ang: -70,  dist: 14, up: 5,   aim: [1.5, 0.2, 0] },
    "left-door":      { ang: -76,  dist: 5.2, up: 5.0, aim: [2.4, 0.0, -0.3] },   // by the open left door, about to climb in
    "cockpit":        { ang: -42,  dist: 0.78, up: 4.87, aim: [2.75, -0.12, -0.08] },   // climbed in, in the left seat
    "pin":            { ang: -8, dist: 1.34, up: 4.68, aim: [0.06, 1.42, 0.3] },   // in the cabin, looking up and back at the parachute handle and its pin
    "left-fuselage":  { ang: -125, dist: 15, up: 4.5, aim: [-4, 0, 0] },
    "empennage":      { ang: -160, dist: 18.5, up: 5, aim: [-11.6, 1.4, 0] },
    "right-fuselage": { ang: 125,  dist: 15, up: 4.5, aim: [-4, 0, 0] },
    "right-main":     { ang: 95,   dist: 8,  up: 3,   aim: [MAIN.x, -2.9, MAIN.z] },
    "right-wing":     { ang: 55,   dist: 22, up: 4.5, aim: [1.2, 1.8, 10] },
    "propeller":      { ang: 30,   dist: 16, up: 4.5, aim: [6.5, -0.8, 0] },
    "engine-nose":    { ang: -30,  dist: 14, up: 3.5, aim: [4.8, -2, 0] },
    "left-main":      { ang: -95,  dist: 8,  up: 3,   aim: [MAIN.x, -2.9, -MAIN.z] },
    "left-wing":      { ang: -55,  dist: 22, up: 4.5, aim: [1.2, 1.8, -10] },
    "antennas":       { ang: -122, dist: 11, up: 4.6, aim: [-2.2, 0.4, 0] },      // the roof antennas and the transponder fin under the belly
    "oat":            { ang: -130.6, dist: 2.92, up: 4.98, aim: [-0.8, 1.52, -1.55] },   // right up close: the outside air temperature probe
    "static-left":    { ang: -141.8, dist: 2.99, up: 2.12, aim: [-2.35, -1.08, -0.9] },    // right up close: the left static port
    "left-seal":      { ang: -115, dist: 2.35, up: 6.7, aim: [0.35, 1.85, -1.55] },   // on top: the line where the left wing joins the body
    "pitot":          { ang: 64, dist: 9.5, up: 4.2, aim: [1.1, 0.75, 9.1] },        // under the right wing
    "straps":         { ang: 150, dist: 5.0, up: 8.6, aim: [-1.5, 0.4, 0.45] },     // the parachute cover and strap covers
    "fuel-cap":       { ang: -166, dist: 3.1, up: 6.25, aim: [-1.8, 1.0, -0.3] },   // looking down on the filler cap and the fuel sign
    "right-tip":      { ang: 96,   dist: 18.8, up: 3.6, aim: [0.1, 2.1, 16.25] }     // low by the right wingtip: the flaperon's end and its drain hole
  };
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
      { n: "lined-up", u: 244, v: 0, pwr: IDLE },                  // on the runway's number
      { n: "rolling", u: 744, v: 0, cam: "p", pwr: FULL },          // full throttle
      { n: "roll-gauges", u: 1154, v: 0 },
      { n: "roll-airspeed", u: 1584, v: 0 },
      { n: "liftoff", u: 2134, v: 0, alt: 15 },
      { n: "climb", u: 3134, v: 0, alt: 150 },
      { n: "flaps-up", u: 4334, v: 0, alt: 280, flaps: 0 },
      { n: "vy", u: 5434, v: 0, alt: 420 },
      { n: "climb-power", u: 6534, v: 0, alt: 570 },
      { n: "departure-end", u: 8370, v: 0, alt: 750 },
      { n: "crosswind-alt", u: 8970, v: 0, alt: 800 },
      { u: 9668, v: 0, alt: 840 },
      { n: "crosswind", u: 9668, v: 900, alt: 880 },
      { n: "crosswind-climb", u: 9668, v: 1900, alt: 950 },
      { n: "crosswind-level", u: 9668, v: 2900, alt: TPA, pwr: CRUISE },   // about 4800 RPM
      { n: "before-downwind", u: 9668, v: 3400 },
      { u: 9668, v: 4000 },
      { n: "downwind", u: 8370, v: 4000 },
      { n: "spacing", u: 7300, v: 4000 },
      { n: "downwind-speed", u: 6300, v: 4000 },
      { n: "midfield", u: 4500, v: 4000 },
      { n: "landing-call", u: 2900, v: 4000 },
      { n: "readback", u: 1700, v: 4000 },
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
      { n: "rollout", u: 3034, v: 0, cam: "g" },          // slowed to taxi speed just past Bravo 3 (landing 18)
      { n: "exit-ahead", x: "exitAhead", y: 0 },        // still on the centerline, just before the turn onto Bravo 4
      { x: "exit", y: 0 },
      { n: "exit", x: "exit", y: -245, pwr: TAXI },     // off the runway and past the hold short line
      { n: "clear", x: "exit", y: -245, pwr: IDLE },    // full stop there
      { n: "cleaned-up", x: "exit", y: -245, flaps: 0 }, // After Landing checklist: flaps up
      { x: "exit", y: TAXI_Y, pwr: TAXI },              // onto Bravo
      { x: B3_X, y: TAXI_Y },                           // north on Bravo to Bravo 3
      { x: B3_X - 10, y: ALPHA_Y },                     // left (west) on Bravo 3 to Alpha
      DIP_WAY[0],                                       // left (south) on Alpha, then right toward the T-hangars...
      { n: "dip-ahead", x: DIP_WAY[1].x, y: DIP_WAY[1].y },   // ...turning only part way: lined up about 30 deg to the dip
      DIP_WAY[2],                                       // across the dip at an angle (one wheel at a time), slowly
      { n: "north-hangars", x: HANGAR_ROW_X, y: PARK_Y } // straighten out, west into the hangar row
    ],
    // Engine failure on climbout: glide straight ahead to a field.
    engineFailure: [
      { n: "ef-start", u: 6534, v: 0, alt: 300, cam: "f", pwr: WINDMILL, flaps: 0 },   // engine quit
      { n: "ef-glide", u: 7134, v: 0, alt: 255 },
      { n: "ef-spot", u: 7834, v: 60, alt: 210 },
      { n: "ef-mayday", u: 8534, v: 150, alt: 160 },
      { n: "ef-secure", u: 9134, v: 220, alt: 115, pwr: OFF },   // fuel and ignition off
      { n: "ef-flaps", u: 9734, v: 260, alt: 65, flaps: 2 },
      { n: "ef-master", u: 10234, v: 280, alt: 20 },
      { n: "ef-down", u: 10784, v: 290, alt: 0 }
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

  // Cockpit and Radios (cockpit.js): out of the hangar row and across the dip onto Alpha, turning north (to 1) or south (-1).
  function hangarOut(to) {
    return [{ n: "ramp", x: HANGAR_ROW_X, y: PARK_Y, alt: 0, cam: "g" }].concat([2, 1, 0].map(function (i) { return { x: HANGAR_ROW_X + to * (DIP_WAY[i].x - HANGAR_ROW_X), y: DIP_WAY[i].y }; }));
  }
  // ... then along the taxiways of Ground's clearance, as far as the runway's middle. first and then: their names, like "Alpha, Alpha 3,
  // Bravo, Alpha 5" and "Alpha 6, Bravo, Bravo 7" (ROUTES in cockpit-data.js). The run-up is between the two, RUNUP_SHORT feet short of
  // the first one in then. Alpha and Bravo run north-south; one with a number crosses from one to the other, and the last one goes to the runway.
  // Every corner gets a name, turn0, turn1 ..., and the taxiway you turn onto (to).
  var CROSS = { "Alpha 6": ACROSS[0], "Alpha 5": ACROSS[1], "Bravo 5": ACROSS[2], "Alpha 3": ACROSS[3], "Bravo 3": ACROSS[4], "Alpha 2": ACROSS[5], "Bravo 2": ACROSS[6], "Alpha 1": ACROSS[7] };
  var RUNUP_SHORT = 110, SEEN_Y = -1022;      // SEEN_Y: out of the hangar row this far, the tower sees all of the airplane past the T-hangars (worked out from BUILDINGS)
  function taxiOut(rw, first, then) {
    function split(t) { return t.split(", ").filter(function (n) { return / \d/.test(n); }); }
    var a = split(first), all = a.concat(split(then)), y = ALPHA_Y, x = HANGAR_ROW_X, k = 0, out;
    function at(i) { return i === all.length - 1 ? rw.hold : CROSS[all[i]]; }
    function turn(px, py, to) { out.push({ n: "turn" + k++, x: px, y: py, to: to }); }
    out = hangarOut(at(0) > x ? 1 : -1); out[3].n = "turn" + k++; out[3].to = "Alpha";
    all.forEach(function (n, i) {
      var to = at(i);
      if (i === a.length) out.push({ n: "runup", x: to - (to > x ? 1 : -1) * RUNUP_SHORT, y: y });
      turn(to, y, n); x = to;
      if (i < all.length - 1) { y = y === ALPHA_Y ? TAXI_Y : ALPHA_Y; turn(to, y, y === ALPHA_Y ? "Alpha" : "Bravo"); }
    });
    return out.concat([{ n: "hold", x: "hold", y: -235 }, { x: "hold", y: 0 }, { n: "lined", u: 244, v: 0 }, { u: 274, v: 0 }]);
  }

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
  var FLATTEN = new Float32Array([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);   // squash onto the ground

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
    // Normals from the neighbouring points: across (u) and round (v). (A closed end gets the middle of its neighbours', below)
    var N = [], shut = [], WIDE = [], even = [];
    for (i = 0; i <= nu; i++) {
      var nr = [], cols = [], ctr = [0, 0, 0], ia = Math.max(0, i - 1), ib = Math.min(nu, i + 1);
      for (j = 0; j < nv; j++) { ctr[0] += P[i][j][0] / nv; ctr[1] += P[i][j][1] / nv; ctr[2] += P[i][j][2] / nv; }
      for (j = 0; j < nv; j++) {
        var p = P[i][j], du = vsub(P[ib][j], P[ia][j]), dv = vsub(P[i][(j + 1) % nv], P[i][(j + nv - 1) % nv]),
          n = [du[1] * dv[2] - du[2] * dv[1], du[2] * dv[0] - du[0] * dv[2], du[0] * dv[1] - du[1] * dv[0]],
          out = vsub(p, ctr), L = vlen(n);
        if (L < 1e-12 * (1 + vlen(du))) { n = i < nu / 2 ? [-du[0], -du[1], -du[2]] : du; L = vlen(n) || 1; shut[i] = true; }   // a closed, pointed end
        n = [n[0] / L, n[1] / L, n[2] / L];
        var far = vlen(out), side = n[0] * out[0] + n[1] * out[1] + n[2] * out[2];
        if (far > 1e-6 && !shut[i] && Math.abs(side) < 1e-6 * far) even.push([i, j]);
        else if (far > 1e-6) { if (!shut[i] && (!WIDE[j] || far > WIDE[j][0])) WIDE[j] = [far, side]; if (side < 0) n = [-n[0], -n[1], -n[2]]; }
        nr.push(n);
        cols.push(typeof col === "function" ? col(p, i / nu, j / nv) : col);
      }
      N.push(nr); C.push(cols);
    }
    even.forEach(function (e) { var w = WIDE[e[1]]; if (w && w[1] < 0) N[e[0]][e[1]] = N[e[0]][e[1]].map(function (q) { return -q; }); });      // (flat ends: "away from its middle" says nothing there, so the widest row's side counts)
    if (nu > 2) [[0, 1], [nu, nu - 1]].forEach(function (e) {
      if (!shut[e[0]] || shut[e[1]]) return;
      var m = [0, 0, 0], l; N[e[1]].forEach(function (q) { m[0] += q[0] / nv; m[1] += q[1] / nv; m[2] += q[2] / nv; }); l = vlen(m);
      if (l > 0.05) N[e[0]] = N[e[0]].map(function () { return [m[0] / l, m[1] / l, m[2] / l]; });
    });
    for (i = 0; i < nu; i++) for (j = 0; j < nv; j++) {
      var k = (j + 1) % nv;
      this.v(P[i][j], N[i][j], C[i][j]); this.v(P[i + 1][j], N[i + 1][j], C[i + 1][j]); this.v(P[i + 1][k], N[i + 1][k], C[i + 1][k]);
      this.v(P[i][j], N[i][j], C[i][j]); this.v(P[i + 1][k], N[i + 1][k], C[i + 1][k]); this.v(P[i][k], N[i][k], C[i][k]);
    }
  };
  // A rounded rod from p0 to p1 (gear legs, struts).
  // A round post with round ends, as thick as it is all the way to them (rod's first and last twelfth run to a point)
  Builder.prototype.post = function (p0, p1, r, col) {
    var d = vsub(p1, p0), L = vlen(d); d = [d[0] / L, d[1] / L, d[2] / L];
    var t = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], e1 = norm3(cross3(d, t)), e2 = cross3(d, e1), S = [-1, -0.92, -0.6, 0], X = S.map(function (q) { return q * r; }).concat(S.slice().reverse().map(function (q) { return L - q * r; }));
    this.surf(7, 16, function (u, v) {
      var x = X[Math.round(u * 7)], a = v * Math.PI * 2, o = Math.max(-x, x - L, 0) / r, q = r * Math.sqrt(Math.max(0, 1 - o * o)), c = q * Math.cos(a), n = q * Math.sin(a);
      return [p0[0] + d[0] * x + e1[0] * c + e2[0] * n, p0[1] + d[1] * x + e1[1] * c + e2[1] * n, p0[2] + d[2] * x + e1[2] * c + e2[2] * n];
    }, col);
  };
  Builder.prototype.rod = function (p0, p1, r, col) {
    var d = vsub(p1, p0), L = vlen(d); d = [d[0] / L, d[1] / L, d[2] / L];
    var t = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0],
      e1 = [d[1] * t[2] - d[2] * t[1], d[2] * t[0] - d[0] * t[2], d[0] * t[1] - d[1] * t[0]], l1 = vlen(e1);
    e1 = [e1[0] / l1, e1[1] / l1, e1[2] / l1];
    var e2 = [d[1] * e1[2] - d[2] * e1[1], d[2] * e1[0] - d[0] * e1[2], d[0] * e1[1] - d[1] * e1[0]];
    this.surf(12, 16, function (u, v) {
      var a = v * Math.PI * 2, s = 2 * u - 1, rr = r * Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(s), 8))),
        x = -r + u * (L + 2 * r);
      return [p0[0] + d[0] * x + (e1[0] * Math.cos(a) + e2[0] * Math.sin(a)) * rr,
              p0[1] + d[1] * x + (e1[1] * Math.cos(a) + e2[1] * Math.sin(a)) * rr,
              p0[2] + d[2] * x + (e1[2] * Math.cos(a) + e2[2] * Math.sin(a)) * rr];
    }, col);
  };
  // A wheel: a round tire with a hub, turning on an axle along Z.
  Builder.prototype.wheel = function (c, R, r, tire, hub, bulge) {
    this.surf(56, 20, function (u, v) {
      var a = u * Math.PI * 2, b = v * Math.PI * 2, m = R + r * Math.cos(b);
      return [c[0] + m * Math.cos(a), c[1] + m * Math.sin(a), c[2] + r * 1.1 * Math.sin(b)];
    }, tire);
    this.surf(10, 14, function (u, v) {
      var a = v * Math.PI * 2, s = 2 * u - 1, rr = (R + r * 0.2) * Math.sqrt(Math.max(0, 1 - s * s * s * s));
      return [c[0] + rr * Math.cos(a), c[1] + rr * Math.sin(a), c[2] + s * r * (bulge || 0.8)];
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
    var k = 0;                                          // (it starts looking where it was the last time)
    return function (x) {
      while (k < n - 2 && x > xs[k + 1]) k++;
      while (k > 0 && !(x > xs[k])) k--;
      var h = xs[k + 1] - xs[k], t = clamp((x - xs[k]) / h, 0, 1), t2 = t * t, t3 = t2 * t;
      return (2 * t3 - 3 * t2 + 1) * ys[k] + (t3 - 2 * t2 + t) * h * m[k] +
        (-2 * t3 + 3 * t2) * ys[k + 1] + (t3 - t2) * h * m[k + 1];
    };
  }
  // A smooth closed line through points [a, c], as M points evenly spaced along it.
  function loop(Q, M) {
    var n = Q.length, P = [], L = [0], o = [], i, k, t;
    for (i = 0; i < n; i++) for (k = 0; k < 12; k++) {
      var a = Q[(i + n - 1) % n], b = Q[i], c = Q[(i + 1) % n], e = Q[(i + 2) % n], da = Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1])), db = Math.sqrt(Math.hypot(c[0] - b[0], c[1] - b[1])), dc = Math.sqrt(Math.hypot(e[0] - c[0], e[1] - c[1]));
      t = k / 12;
      P.push([0, 1].map(function (j) {             // (the points may be unevenly spaced: it doesn't swing out between them)
        var m1 = (b[j] - a[j]) / da - (c[j] - a[j]) / (da + db) + (c[j] - b[j]) / db, m2 = (c[j] - b[j]) / db - (e[j] - b[j]) / (db + dc) + (e[j] - c[j]) / dc, t2 = t * t, t3 = t2 * t;
        return (2 * t3 - 3 * t2 + 1) * b[j] + (t3 - 2 * t2 + t) * db * m1 + (3 * t2 - 2 * t3) * c[j] + (t3 - t2) * db * m2;
      }));
    }
    P.push(P[0]); for (i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
    for (k = 0, i = 1; k < M; k++) { var d = L[L.length - 1] * k / M; while (L[i] < d) i++; t = (d - L[i - 1]) / (L[i] - L[i - 1]); o.push([lerp(P[i - 1][0], P[i][0], t), lerp(P[i - 1][1], P[i][1], t)]); }
    return o;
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
  // fn(x, y, z), remembering what it last gave where: the corners of a mesh are shared by about six triangles, so the same place is asked about
  // again and again. things: it gives something else than a number (which nobody may change afterwards). One table for all of them, so it
  // takes hardly any memory; a place that isn't in it any more is just worked out again
  var MEMO = { n: 0, N: 16384 };
  function memo(fn, things) {
    if (fn.memo) return fn;
    var N = MEMO.N, id = ++MEMO.n, A = MEMO.A || (MEMO.A = [0, 0, 0, 0].map(function () { return new Float64Array(N); })), X = A[0], Y = A[1], Z = A[2], V = things ? [] : A[3],
      I = MEMO.I || (MEMO.I = new Int32Array(N)), at0 = id * 0.6180339887;
    function known(x, y, z) {
      var h = x * 7919.1317 + y * 10472.9713 + z * 12997.0931 + at0, v; h = ((h - Math.floor(h)) * N) | 0;
      if (I[h] === id && X[h] === x && Y[h] === y && Z[h] === z) return V[h];
      v = fn(x, y, z); I[h] = id; X[h] = x; Y[h] = y; Z[h] = z; V[h] = v; return v;
    }
    known.memo = true; return known;
  }
  // The shape of a body made of rounded cross-sections. K: x (tail to nose) and, at each, the height of its middle (cy), half
  // its width (w), how far up and down it reaches (up, dn), and how square it is (sq: 2 = an ellipse). The upper half may have
  // its own places (ux), be squarer than the lower one (uq), and have walls that lean in on their way up (lean). bulge: its sides stand out by a more
  // (or less) at the height y (s: how far up and down from there).
  function bodyShape(K) {
    var U = K.ux || K.x, S = { x: NaN }, KEPT = [], F = { cy: smoothCurve(K.x, K.cy), w: smoothCurve(K.x, K.w), dn: smoothCurve(K.x, K.dn), sq: smoothCurve(K.x, K.sq), up: smoothCurve(U, K.up) },
      lean = K.lean && smoothCurve(U, K.lean), G = (K.bulge || []).map(function (q) { return { y: q.y, s: q.s, a: smoothCurve(q.x, q.a), from: q.x[0] }; });
    if (K.uq) { var flat = smoothCurve(U, K.uq.map(function (q) { return 1 / q; })); F.uq = function (x) { return 1 / flat(x); }; } else F.uq = smoothCurve(K.x, K.sq);      // (1 / q goes evenly from one place to the next, q itself doesn't)
    F.at = function (x) {                          // everything about the cross-section at x (the last thousand or so are kept)
      if (S.x === x) return S;
      var h = x * 7919.1317, q; h = ((h - Math.floor(h)) * 1024) | 0; q = KEPT[h];
      return S = q && q.x === x ? q : (KEPT[h] = { x: x, cy: F.cy(x), w: Math.max(0, F.w(x)), up: Math.max(0, F.up(x)), dn: Math.max(0, F.dn(x)), sq: F.sq(x), uq: F.uq(x), l: lean ? lean(x) : 0, b: G.length && x > G[0].from ? G.map(function (q) { return q.a(x); }) : null });
    };
    function wall(s, dy) {                         // half its width dy above its middle (before its top rounds over)
      var u = Math.min(dy, s.up), w = s.l && dy > 0 ? s.w - s.l * u * Math.sqrt(u) : s.w, i, k;      // (above its top it stays as wide as there: how() is asked about points high above it too)
      if (s.b) for (i = 0; i < G.length; i++) { k = (s.cy + dy - G[i].y) / G[i].s; w += s.b[i] * Math.exp(-k * k); }
      return w;
    }
    F.point = function (x, a) {                    // a: how far round (0 = the right side, PI / 2 = the top)
      var s = F.at(x), sn = Math.sin(a), cs = Math.cos(a), dy = sn > 0 ? Math.pow(sn, 2 / s.uq) * s.up : -Math.pow(-sn, 2 / s.sq) * s.dn;
      return [x, s.cy + dy, (cs < 0 ? -1 : 1) * Math.pow(Math.abs(cs), 2 / (sn > 0 ? s.uq : s.sq)) * wall(s, dy)];
    };
    F.how = function (x, y, z) {                   // how far out a point is: 0 = the middle, 1 = on the skin
      var s = F.at(x), dy = y - s.cy, q = dy > 0 ? s.uq : s.sq;
      return Math.pow(Math.pow(Math.abs(dy) / (dy > 0 ? s.up : s.dn), q) + Math.pow(Math.abs(z) / wall(s, dy), q), 1 / q);
    };
    F.half = function (x, y) {                     // half its width at the height y
      var s = F.at(x), dy = y - s.cy, q = dy > 0 ? s.uq : s.sq;
      return wall(s, dy) * Math.pow(Math.max(0, 1 - Math.pow(Math.min(1, Math.abs(dy) / (dy > 0 ? s.up : s.dn)), q)), 1 / q);
    };
    F.roof = function (x, z) {                     // the height of its top, z feet out
      var s = F.at(x), a = Math.abs(z), q = s.uq, lo = 0, hi = s.up, m, k;
      if (!s.l) return s.cy + s.up * Math.pow(Math.max(0, 1 - Math.pow(a / s.w, q)), 1 / q);
      for (k = 0; k < 26; k++) { m = (lo + hi) / 2; if (Math.pow(m / s.up, q) + Math.pow(a / wall(s, m), q) < 1) lo = m; else hi = m; }
      return s.cy + lo;
    };
    F.deg = function (x, y, z) {                   // how far round a point near the skin is (degrees, as in point)
      var s = F.at(x), dy = y - s.cy, q = (dy > 0 ? s.uq : s.sq) / 2;
      return Math.atan2((dy < 0 ? -1 : 1) * Math.pow(Math.min(1, Math.abs(dy) / (dy > 0 ? s.up : s.dn)), q), (z < 0 ? -1 : 1) * Math.pow(Math.min(1, Math.abs(z) / wall(s, dy)), q)) * 180 / Math.PI;
    };
    F.normal = function (p) {                      // which way the skin faces there
      var x = p[0], y = p[1], z = p[2], d = 0.004;
      return norm3([F.how(x + d, y, z) - F.how(x - d, y, z), F.how(x, y + d, z) - F.how(x, y - d, z), F.how(x, y, z + d) - F.how(x, y, z - d)]);
    };
    return F;
  }
  // The scoop under the cowling (from the factory's side view, the user's photos from behind and the side photos of two sister airplanes): a wide flat duct from
  // its oval mouth below the spinner back to the cowling's end, where it's open behind, round the nose leg. Its upper half is inside the cowling: together they
  // meet in a clear crease. At x: hw = half its width, top and bot its heights in the middle, sq how square it is.
  var SCOOP = (function () {
    var X = [4.33, 4.6, 5, 5.5, 5.8, 5.9, 5.96, 6, 6.02], F = { x0: 4.33, x1: 6.02, back: 4.36 },      // back: where the belly's skin ends, over its open end
      hw = smoothCurve(X, [1.08, 1.045, 0.96, 0.825, 0.65, 0.56, 0.505, 0.46, 0.42]), top = smoothCurve(X, [-1.345, -1.34, -1.33, -1.31, -1.32, -1.33, -1.345, -1.362, -1.382]),
      bot = smoothCurve(X, [-1.885, -1.88, -1.843, -1.748, -1.665, -1.632, -1.608, -1.588, -1.565]), sq = smoothCurve(X, [3, 3, 2.9, 2.7, 2.5, 2.4, 2.35, 2.3, 2.25]), S = {};
    F.at = function (x) { return S.x === x ? S : (S = { x: x, hw: hw(x), cy: (top(x) + bot(x)) / 2, hh: (top(x) - bot(x)) / 2, q: sq(x) }); };
    function swept(x, c) { return 0.05 * c * c * c * ease01((x - 5.6) / 0.35); }                    // (its mouth's corners a little further back than the middle)
    // Its mouth's lip: the outline of the opening (a long low oval, flatter on top than below) grown by g, at x
    function lip(x, a, g) {
      var q = 2 / lerp(2, 2.4, clamp(g / 0.1, 0, 1)), c = Math.pow(Math.abs(Math.cos(a)), q), s = Math.pow(Math.abs(Math.sin(a)), q);
      return [x - swept(6, c), -1.451 + (Math.sin(a) < 0 ? -(0.101 + 0.45 * g) : 0.063 + 0.5 * g) * s, (Math.cos(a) < 0 ? -1 : 1) * c * (0.398 + g)];
    }
    // The skin from its back end round the lip and in: a row of points for each of these; k = which. (Ahead of 5.7 a smooth line through both shapes)
    var ROWS = [], x; for (x = 4.33; x < 5.66; x += 0.05) ROWS.push(x);
    F.rows = ROWS.length + 30; F.dark = ROWS.length + 22;
    var KEYS = [[5.55], [5.7], [5.83], [5.95, 0.1], [5.995, 0.055], [6.02, 0.022], [6.008, 0.001], [5.965, -0.008], [5.9, -0.012]];
    F.skin = function (k, a) {
      if (k <= ROWS.length - 1) return F.point(ROWS[0] + 0.05 * k, a);
      if (k < ROWS.length) { var A = F.point(5.63, a), C = F.skin(ROWS.length, a), o = k - ROWS.length + 1; return [0, 1, 2].map(function (c) { return lerp(A[c], C[c], o); }); }      // (between those two)
      if (k > ROWS.length + 27) return k > ROWS.length + 28 ? [5.5, -1.466, 0] : lip(5.5, a, -0.02);      // (closed, far in the dark)
      var t = 1 + (k - ROWS.length + 1) / 28 * 6, j = Math.min(KEYS.length - 3, Math.floor(t)), f = t - j, P = [-1, 0, 1, 2].map(function (o) { var q = KEYS[j + o]; return q.length > 1 ? lip(q[0], a, q[1]) : F.point(q[0], a); });
      return [0, 1, 2].map(function (c) { return P[1][c] + 0.5 * f * (P[2][c] - P[0][c] + f * (2 * P[0][c] - 5 * P[1][c] + 4 * P[2][c] - P[3][c] + f * (3 * (P[1][c] - P[2][c]) + P[3][c] - P[0][c]))); });
    };
    F.point = function (x, a, inset) {             // a: round it from its right side, as bodySkin
      var s = F.at(x), sn = Math.sin(a), cs = Math.cos(a), i = inset || 0, c = Math.pow(Math.abs(cs), 2 / s.q), e = Math.pow(Math.abs(sn), 2 / s.q);
      return [x - swept(x, c) + (sn > 0 ? 0.045 : 0.025) * sn * (1 - ease01((x - 4.33) / 0.4)), s.cy + (sn < 0 ? -1 : 1) * e * (s.hh - i), (cs < 0 ? -1 : 1) * c * (s.hw - i)];
    };
    F.how = function (x, y, z) {                   // 1 = on it, less = inside
      var s = F.at(Math.min(x, F.x1)), c = Math.min(1, Math.abs(z) / s.hw); s = F.at(Math.min(x + swept(x, c), F.x1));
      return Math.pow(Math.pow(Math.abs(y - s.cy) / s.hh, s.q) + Math.pow(Math.abs(z) / s.hw, s.q), 1 / s.q);
    };
    F.floor = function (x, z, out) {               // its underside, z feet out: a point and which way it faces
      function y(x, z) { var s = F.at(x); return s.cy - s.hh * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(z) / s.hw, s.q)), 1 / s.q); }
      var n = norm3([(y(x + 0.01, z) - y(x - 0.01, z)) / 0.02, -1, (y(x, z + 0.01) - y(x, z - 0.01)) / 0.02]); return { p: addScaled([x, y(x, z), z], n, out || 0), n: n };
    };
    return F;
  })();
  function belly(x, z) { var s = BODY_F.at(x); return s.cy - s.dn * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(z) / s.w, s.sq)), 1 / s.sq); }      // the height of the body's own underside
  // ... for Builder.surf
  function bodySurf(keys) {
    var X = keys.x, F = bodyShape(keys);
    return function (u, v) { return F.point(lerp(X[0], X[X.length - 1], 0.5 - 0.5 * Math.cos(Math.PI * u)), v * Math.PI * 2); };
  }
  // The spinner and the cowling's front edge just behind it (from the factory's side view and the user's photo of the front): x = that edge,
  // y = the propeller's middle, base = the spinner's back edge, r its radius there, len how long it is.
  var NOSE = { x: 6.33, y: -0.487, base: 6.352, r: 0.597, len: 1.055 };
  // The Alpha's skin for Builder.surf: ALPHA_NX rows from the tail to the nose, ALPHA_NV points round. The cabin is nearly a box, so
  // there they're spread evenly along its sides and top, and closer together where it turns the corner.
  var ALPHA_NV = 128, ALPHA_ROWS = (function () {
    var X = [], i, x; for (i = 0; i <= 160; i++) { x = lerp(-12.42, NOSE.x, 0.5 - 0.5 * Math.cos(Math.PI * i / 160)); if (x < -1.36 || x > 4.36) X.push(x); }
    for (i = -13; i <= 43; i++) X.push(i / 10); X.push(1.585); for (i = 66; i < 90; i++) if (i % 4) X.push(i / 40);      // (closer together where it bends over the wing's nose)
    return X.sort(function (a, c) { return a - c; });
  })();
  function alphaSkin() {
    var F = BODY_F, NQ = 40, P = ALPHA_ROWS.map(function (x) {
      var s = F.at(x), row = [], k, j, m, B = ease01((x + 1.3) / 0.4) * ease01((4.4 - x) / 0.6), Q = [], L = [0], N = 160, q, c;
      for (j = 0; j < 48; j++) row[80 + j] = F.point(x, Math.PI * (1 + j / 48));                       // round the bottom
      // a quarter of the top half, from the side (k = 0) up to the middle: the first half of the steps go by height, the rest by how far out
      var h = s.up * Math.pow(0.5, 1 / s.uq), w = F.half(x, s.cy + h);
      function at(t) { if (t <= 0.5) { var y = s.cy + 2 * t * h; return [x, y, F.half(x, y)]; } var z = Math.max(0, 2 - 2 * t) * w; return [x, F.roof(x, z), z]; }
      if (B > 0) for (k = 0; k <= N; k++) {
        Q.push(at(k / N)); if (!k) continue;
        c = k > 1 ? vsub(Q[k - 1], Q[k - 2]) : [0, 1, 0]; q = vsub(Q[k], Q[k - 1]);
        L.push(L[k - 1] + vlen(q) + 0.8 * Math.abs(Math.atan2(c[2] * q[1] - c[1] * q[2], c[1] * q[1] + c[2] * q[2])));
      }
      for (k = 0; k <= NQ; k++) {
        var p = F.point(x, k / NQ * Math.PI / 2), t;
        if (B > 0 && k && k < NQ) {
          t = p[1] - s.cy < h ? (p[1] - s.cy) / h / 2 : 1 - p[2] / w / 2; m = Math.min(N - 1, Math.floor(t * N)); m = lerp(lerp(L[m], L[m + 1], t * N - m), L[N] * k / NQ, B);
          for (j = 0; j < N - 1 && L[j + 1] < m; j++); p = at((j + (m - L[j]) / (L[j + 1] - L[j])) / N);
        }
        row[k] = p; if (k < NQ) row[80 - k] = [p[0], p[1], -p[2]];
      }
      if (x < -12) row.forEach(function (p) { p[0] += (boomEnd(p[1]) - BOOM_X) * ease01((-12 - x) / 0.42); });
      return row;
    });
    return function (u, v) { return P[Math.round(u * (P.length - 1))][Math.round(v * ALPHA_NV)]; };
  }
  // Where it meets the wing. In front, the windshield runs up over the wing's nose and lies on the wing as far back as GLASS_X; from
  // there back the cabin's top stays just under the wing's own skin (underWing), and at its back edge neckSkin takes over.
  var GLASS_X = 1.6;
  function wingSkin(x, z, up) {                  // the height of the wing's skin: its top (up = 1) or its underside (-1)
    var a = Math.abs(z), c = AW.c(a), xa = clamp((AW.le(a) - x) / c, 0, 1);
    return AW.y0 + liftOut(AW, a) + up * foilThick(xa) * AW.tt * c + 0.03 * c * 4 * xa * (1 - xa) * AW.camber - (up < 0 ? rootLow(xa, a) : 0);
  }
  function wingRise(x, y, z) {                   // (it goes up toward the sides as the wing does; and its upper corners lie a little lower beside the wing's nose, so the glass comes onto the wing where that is as steep)
    var a = Math.abs(z);
    return ((liftOut(AW, a) - liftOut(AW, 0)) * ease01((2.6 - x) / 0.7) * ease01((x + 0.2) / 0.5) - 0.03 * ease01((a - 1.15) / 0.25) * ease01((2.4 - x) / 0.35) * ease01((x - 1.55) / 0.3)) * ease01((y - 1.25) / 0.4);
  }
  function ontoWing(fn) {
    return function (u, v) {
      var p = fn(u, v), x = p[0], y = p[1], z = Math.abs(p[2]);
      if (x > 2.6 || x < -0.2 || y < 1.25) return p;
      y += wingRise(x, y, z);
      if (x < 2.09 && x > 0) {                   // (where the one takes over from the other: rounded)
        var w = wingSkin(x, z, 1) + 0.003, h = clamp(1 - Math.abs(y - w) / 0.03, 0, 1) * ease01((x - 1.7) / 0.16), e = ease01((z - 1.418) / 0.02);
        y = Math.max(y, lerp(w, y, e)) + h * h * 0.0075 * (1 - e);
      }
      return [x, y, p[2]];
    };
  }
  // (done to its finished points, so its light runs evenly over the step at the windshield's back edge)
  function underWing(b) {
    function light(i, x, z, r) {                 // (it takes the light of the wing up there)
      var e = x > 2.05 ? 0.004 : 0.02, n = norm3([-(wingSkin(x + e, z, 1) - wingSkin(x - e, z, 1)) / (2 * e), 1, -(wingSkin(x, z + 0.02, 1) - wingSkin(x, z - 0.02, 1)) / 0.04]);
      n = norm3([0, 1, 2].map(function (k) { return lerp(d[i + 3 + k], n[k], r); })); d[i + 3] = n[0]; d[i + 4] = n[1]; d[i + 5] = n[2];
    }
    for (var i = 0, d = b.d, x, y, z, r; i < d.length; i += 11) if ((x = d[i]) < GLASS_X - 0.001 && x > -1.04 && d[i + 1] > 1.4) {
      z = d[i + 2]; r = x < 1.3 && x > -0.7 && Math.abs(z) < 1.42 ? ease01((ROOF_SHAPE(x, z) + 0.34) / 0.14) : 0;      // (round the roof window it's the cabin's own skin you see)
      if (d[i + 1] < wingSkin(x, z, -1) + 0.03) r = 0; else if (x < 1.3) light(i, x, z, 1);
      d[i + 1] = lerp(Math.min(d[i + 1], wingSkin(x, z, 1) - 0.02), wingSkin(x, z, 1) + 0.004, r);
    }
    // (and so does the cabin's top where it goes under the wing's skin beside the windshield: no bright line along there)
    for (i = 0; i < d.length; i += 11) if ((x = d[i]) > 1.4 && x < 2.084 && Math.abs(z = d[i + 2]) > 1.3 && (y = d[i + 1]) > 1.6) {
      r = ease01((Math.abs(z) - 1.3) / 0.08) * ease01((y - wingSkin(x, z, 1) + 0.16) / 0.06) * ease01((2.084 - x) / 0.04); if (r > 0) light(i, x, z, r);
    }
  }
  // Just under the wing the cabin's tight top corner begins to turn up: its side takes the light as if it went straight on up there (after hang: the lining hangs by the real directions)
  function sideLight(d) {
    for (var i = 0, x, y, z, k, n; i < d.length; i += 11) if ((x = d[i]) > -1.04 && x < 1.75 && Math.abs(z = d[i + 2]) > 1.15 && (y = d[i + 1]) > 1.25 && d[i + 4] > 0 && y < wingSkin(x, z, 1) - 0.17) {
      k = 1 - ease01((y - wingSkin(x, z, -1) + 0.16) / 0.1); n = norm3([d[i + 3], d[i + 4] * k, d[i + 5]]); d[i + 3] = n[0]; d[i + 4] = n[1]; d[i + 5] = n[2];
    }
  }
  // (sideLight changes a lot over a few inches there: with the skin's own big pieces it came out in scallops along the wing)
  function finerCorner(src) {
    return subdivide(src, function (v) { var x = v[0], z = v[2], y; if (x < -1.1 || x > 1.8 || Math.abs(z) < 1.15 || v[1] < 1.2) return false; y = v[1] - wingSkin(x, z, -1); return y > -0.24 && y < 0.03; }, 2);
  }
  // How far inside the cabin's skin a point of the wing is, or how far inside the roof window's opening (> 0: the wing isn't there, you'd see it
  // through the glass)
  function inCabin(x, y, z) {
    if (x > 4 || x < -1.2) return -1;
    var d = (1 - BODY_F.how(x, y - wingRise(x, y, z), z)) * 1.5 - 0.004, t = wingSkin(x, z, 1);
    return x > GLASS_X + 0.012 ? d : Math.max(Math.min(d, t - y - 0.012), Math.min(ROOF_SHAPE(x, z) + 0.12, 1.345 - Math.abs(z), y - t + 0.05));
  }
  // The wing grows out of the cabin's sides: a hollow curve fills the corner between the two, wide where the white post beside the windshield
  // flows into the wing's nose, small under the wing, and nothing on top, where the two run straight on into each other.
  function wingRoot(b, col) {
    var N = 96, M = 12, rows = [], i, j, wide = smoothCurve([-0.33, 0.1, 0.5, 1, 1.7, 2.05, 2.2], [0, 0.045, 0.07, 0.075, 0.13, 0.26, 0.28]);
    function skin(p) { return BODY_F.how(p[0], p[1] - wingRise(p[0], p[1], p[2]), p[2]) - 1; }      // 0 on the cabin's skin, > 0 outside it
    function grad(p) { return [0, 1, 2].map(function (k) { var a = p.slice(), c = p.slice(); a[k] += 0.002; c[k] -= 0.002; return (skin(a) - skin(c)) / 0.004; }); }
    function dot(a, c) { return a[0] * c[0] + a[1] * c[1] + a[2] * c[2]; }
    function onto(p) { for (var k = 0; k < 6; k++) { var g = grad(p); p = addScaled(p, g, -skin(p) / dot(g, g)); } return p; }
    function wing(z, v) { return section(AW, z, v, 1); }
    function wingN(z, v) { return norm3(cross3(vsub(wing(z + 0.01, v), wing(z - 0.01, v)), vsub(wing(z, v + 0.002), wing(z, v - 0.002)))); }
    var at = [], R = [];
    for (i = 0; i <= N; i++) {
      var v = lerp(0.44, 0.845, i / N), lo = 1.3, hi = 2, z, C, nw, nb, c, r, d, m;
      for (j = 0; j < 40; j++) { z = (lo + hi) / 2; if (skin(wing(z, v)) < 0) lo = z; else hi = z; }
      C = wing(z, v); nw = wingN(z, v); nb = norm3(grad(C)); c = clamp(dot(nw, nb), -1, 1); d = norm3(addScaled(nw, nb, -c));
      r = wide(C[0]) * Math.sqrt((1 - c) / (1 + c)) * (v < 0.5 ? ease01((nw[0] - 0.3) / 0.5) : 1);                       // (a ball of that size rolled along the corner touches the two this far from it)
      lo = 0; hi = r; function clear(r) { var q = onto(addScaled(C, d, r)); return windowF(q[0], q[1], q[2]) < -0.002 && doorF(q[0], q[1], q[2]) < -0.02; }
      if (!clear(r)) { for (j = 0; j < 12; j++) { m = (lo + hi) / 2; if (clear(m)) lo = m; else hi = m; } r = lo; }      // (and not over the glass, or the door)
      at.push({ v: v, z: z, C: C, d: d, most: clear(r + 0.002) ? 9 : r }); R.push(r);
    }
    for (j = 0; j < 4; j++) R = R.map(function (r, i) { return (R[Math.max(0, i - 1)] + 2 * r + R[Math.min(N, i + 1)]) / 4; });
    R = R.map(function (r, i) { return Math.min(r * Math.sqrt(clamp(i / 14, 0, 1)), at[i].most); });      // (it begins as nothing beside the glass)
    at.forEach(function (q, i) {
      var r = R[i], A = wing(q.z + r, q.v), B = onto(addScaled(q.C, q.d, r)), nb = norm3(grad(B)), T = vsub(B, q.C), row = [], L, j;
      T = addScaled(T, nb, -dot(T, nb)); L = vlen(T); T = L > 1e-9 ? addScaled([0, 0, 0], T, 1 / L) : q.d;
      for (j = 0; j <= M; j++) {
        var t = j / M, u = 1 - t, P1 = vlerp(A, q.C, 0.6), P2 = addScaled(B, T, -0.6 * r);
        row.push([0, 1, 2].map(function (k) { return u * u * u * A[k] + 3 * u * u * t * P1[k] + 3 * u * t * t * P2[k] + t * t * t * B[k]; }));
      }
      rows.push({ P: row, a: wingN(q.z + r, q.v), b: nb, r: r });
    });
    function light(i, j) {
      if (!j) return rows[i].a; if (j === M) return rows[i].b;
      var P = rows[i].P, n = cross3(vsub(rows[Math.min(N, i + 1)].P[j], rows[Math.max(0, i - 1)].P[j]), vsub(P[j + 1], P[j - 1])), l = vlen(n), m = norm3(addScaled(rows[i].a, rows[i].b, 1));
      return l < 1e-10 ? m : addScaled([0, 0, 0], n, (dot(n, m) < 0 ? -1 : 1) / l);
    }
    var S = rows.map(function (q, i) { return q.P.map(function (p, j) { var n = light(i, j); return { p: addScaled(p, n, j && j < M ? 0.001 : -0.003), n: n }; }); });      // (its edges just under the two skins)
    [1, -1].forEach(function (sd) {
      for (i = 0; i < N; i++) for (j = 0; j < M; j++) [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]].forEach(function (q) { var e = S[q[0]][q[1]]; b.v([e.p[0], e.p[1], sd * e.p[2]], [e.n[0], e.n[1], sd * e.n[2]], col); });
      // (clear tape over it from just ahead of the flaperon forward over the door: a glossy strip hardly greyer than the paint, with a hairline all round)
      var HL = hex("#a9adb0"), TP = hex("#e4e7e9"), Z = [], c, e;
      function face(A, B, C, D, col) { [A, B, C, A, C, D].forEach(function (e) { b.v([e.p[0], e.p[1], sd * e.p[2]], [e.n[0], e.n[1], sd * e.n[2]], col); }); }
      function hair(A, B, C, D) { function g(P, Q) { return { p: addScaled(addScaled(P.p, norm3(vsub(Q.p, P.p)), 0.0026), P.n, 0.0012), n: P.n }; } function u(P) { return { p: addScaled(P.p, P.n, 0.0012), n: P.n }; } face(u(A), u(B), g(B, C), g(A, D), HL); }      // (along A to B, D and C being the points next to them inward)
      rows.forEach(function (q, i) {
        var L, k, s, p, n, z = at[i].z + Math.max(q.r + 0.002, 0.05), lo = q.r + 0.004, hi = Math.max(lo, 0.07); if (q.P[M][0] < -0.3 || q.P[M][0] > 1.42) return;
        L = S[i].slice(1, M).map(function (e) { return { p: addScaled(e.p, e.n, 0.0045), n: e.n }; }); n = wingN(z, at[i].v); L.unshift({ p: addScaled(wing(z, at[i].v), n, 0.0045), n: n });
        function skirt(s) { p = onto(addScaled(at[i].C, at[i].d, s)); return doorF(p[0], p[1], p[2]) < -0.026; }
        if (!skirt(hi)) for (k = 0; k < 10; k++) { s = (lo + hi) / 2; if (skirt(s)) lo = s; else hi = s; } else lo = hi;      // (over the door its lower edge follows the gap)
        for (k = 1; k <= 4; k++) { skirt(lerp(q.r, lo, k / 4)); n = norm3(grad(p)); L.push({ p: addScaled(p, n, 0.0045), n: norm3([n[0], n[1] > 0 ? 0.0001 : n[1], n[2]]) }); }      // (lit as sideLight has it)
        Z.push(L);
      });
      for (i = 0; i + 1 < Z.length; i++) { c = Z[i]; e = Z[i + 1]; for (j = 0; j + 1 < c.length; j++) face(c[j], e[j], e[j + 1], c[j + 1], TP); hair(c[0], e[0], e[1], c[1]); for (j = c.length - 1; j && vlen(vsub(c[j].p, c[j - 1].p)) + vlen(vsub(e[j].p, e[j - 1].p)) < 1e-6; j--); if (j) hair(c[j], e[j], e[j - 1], c[j - 1]); }
      e = Z[Z.length - 1]; c = Z[Z.length - 2]; for (j = 0; j + 1 < e.length; j++) hair(e[j], e[j + 1], c[j + 1], c[j]);
    });
    return rows;
  }
  // Where the navigation lights are: left wingtip (red), right wingtip (green), and the tail (white,
  // on top of the rudder: tailLight). Each also has a white strobe.
  // At the wingtips: an oval clear lens, flush with the skin, held by four big pale screws in its light rim; the lamp sits in its front part (from three photos:
  // where it is and how long, from the one from below, how high and its screws from the two of the lights lit). a, h: its middle (see onTip), da, dh: half
  // its length and height, in degrees; lamp: how far toward the front; win: how much of it is the clear part
  var LENS = { a: 62.5, h: -15, da: 8.5, dh: 27, lamp: -0.36, win: 0.78, screws: [[-0.58, 0.62], [0.55, 0.62], [-0.6, -0.68], [0.53, -0.6]] };
  function lensPart(b, sd, r0, r1, out, col) {   // a ring of it from r0 to r1 (0 = its middle, 1 = its edge); col: a color, or fn(along, up) giving one
    var N = 56, M = Math.max(1, Math.round((r1 - r0) * 16)), i, j;
    function pt(i, j) {
      var t = j / N * Math.PI * 2, r = lerp(r0, r1, i / M), x = r * Math.cos(t), y = r * Math.sin(t), q = onTip(sd, LENS.a + x * LENS.da, LENS.h + y * LENS.dh, typeof out === "function" ? out(r) : out);
      q.c = typeof col === "function" ? col(x, y) : col; return q;
    }
    for (i = 0; i < M; i++) for (j = 0; j < N; j++) { var A = pt(i, j), B = pt(i + 1, j), C = pt(i + 1, j + 1), E = pt(i, j + 1); [A, B, C, A, C, E].forEach(function (q) { b.v(q.p, q.n, q.c); }); }
  }
  function lampNear(x, y) { return Math.sqrt((x - LENS.lamp) * (x - LENS.lamp) + y * y * 0.16); }      // (how far from the lamp, in half lengths of the lens)
  function navLights() {
    var out = [];
    [[-1, "L", "#d79a98", [1, 0.12, 0.1]], [1, "R", "#94cda6", [0.15, 1, 0.35]]].forEach(function (q) {
      out.push({ k: q[1], sd: q[0], c: onTip(q[0], LENS.a, LENS.h, 0.01).p, lamp: onTip(q[0], LENS.a + LENS.lamp * LENS.da, LENS.h, 0.02).p, off: q[2], on: q[3] });
    });
    out.push({ k: "T", c: [tailX(TAILLIGHT.mid, 0), TAILTOP.front + 0.075, 0], on: [1, 1, 0.97] });
    return out;
  }
  // The parked Cessna's pointed spinner, from x0 forward, radius r, centered at height y: a cone that bulges a little, up to a sharp point.
  var PAINT_BLUE = "#1d78c4";          // the blue of the stripes (from the photos of N388EA)
  function spinnerR(x) {                         // the spinner's radius at x: full and round, its tip a little blunt
    var L = NOSE.len, d = Math.max(0, NOSE.base + L - x), u = 1 - Math.sqrt((d * d + 0.06 * d) / (L * L + 0.06 * L));
    return NOSE.r * Math.pow(1 - Math.pow(Math.max(0, u), 1.236), 0.78);
  }
  function onSpinner(x, a, out) {                // a point on it, a round from the right side, with which way it faces
    var r = spinnerR(x), k = (spinnerR(x + 0.002) - spinnerR(x - 0.002)) / 0.004, m = Math.sqrt(1 + k * k), n = [-k / m, Math.sin(a) / m, Math.cos(a) / m];
    return { p: addScaled([x, NOSE.y + r * Math.sin(a), r * Math.cos(a)], n, out || 0), n: n };
  }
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
    // (the nose: its widest place is well below the propeller's middle: the cheeks with the air openings, which round in to the spinner in front. Its
    // front edge is just larger than the spinner: NOSE. The scoop stands out of it below: SCOOP. Measured from the user's photo of the front)
    x:  [-12.42, -11.9, -10.1, -7.7, -5.6, -4.2, -2.7, -1.3, 0.1, 1.4, 2.5, 3.6, 4.4, 4.85, 5.3, 5.55, 5.79, 5.95, 6.05, 6.15, 6.23, 6.29, 6.33],
    cy: [-0.08, -0.07, -0.07, -0.08, -0.11, -0.12, -0.15, -0.2, -0.3, -0.35, -0.38, -0.45, -0.5, -0.653, -0.783, -0.779, -0.741, -0.72, -0.71, -0.683, -0.628, -0.565, -0.487],
    w:  [0.162, 0.2, 0.33, 0.42, 0.55, 0.78, 1.21, 1.64, 1.8, 1.84, 1.8, 1.6, 1.41, 1.31, 1.163, 1.074, 0.992, 0.927, 0.86, 0.783, 0.72, 0.663, 0.607],
    dn: [0.235, 0.232, 0.29, 0.39, 0.52, 0.7, 0.97, 1.22, 1.38, 1.49, 1.5, 1.36, 1.2, 0.974, 0.767, 0.7, 0.602, 0.55, 0.53, 0.529, 0.554, 0.58, 0.607],      // (from 5.7 on: the hollow under the spinner, down to the scoop's brow)
    sq: [2, 2, 2, 2, 2.05, 2.1, 2.25, 2.4, 2.6, 2.7, 2.7, 2.5, 2.4, 2.816, 2.963, 2.552, 2.227, 2.094, 2.053, 2.028, 2.012, 2, 2],
    // Its upper half (from the same drawing's front view): the cabin's sides go up to the wing nearly straight, leaning in a
    // little, and turn over in a tight corner; the windshield is just as wide at its top. Behind the doors they swing in evenly to the spine
    ux:   [-12.42, -11.9, -10.1, -7.7, -5.6, -4.2, -3.45, -2.7, -2.35, -2, -1.65, -1.3, -1.15, -1, -0.9, -0.8, -0.7, -0.6, -0.5, -0.4, -0.3, -0.2, -0.1, 0.2, 0.6, 1, 1.4, 1.6, 1.8, 1.9, 2, 2.1, 2.25, 2.4, 2.6, 2.8, 3, 3.15, 3.3, 3.6, 3.8, 4, 4.2, 4.4, 4.85, 5.3, 5.55, 5.79, 5.95, 6.05, 6.15, 6.23, 6.29, 6.33],
    up:   [0.195, 0.23, 0.29, 0.39, 0.52, 0.73, 0.9086, 1.13, 1.2588, 1.4046, 1.5456, 1.66, 1.6974, 1.7299, 1.897, 1.9896, 2.1637, 2.3444, 2.2513, 2.138, 2.138, 2.138, 2.1639, 2.225, 2.283, 2.309, 2.3, 2.256, 2.233, 2.218, 2.2, 2.174, 2.123, 2.066, 1.975, 1.873, 1.769, 1.692, 1.613, 1.462, 1.359, 1.2609, 1.1733, 1.1, 1.144, 1.183, 1.105, 0.987, 0.918, 0.882, 0.835, 0.765, 0.693, 0.607],
    uq:   [2, 2, 2, 2, 2.05, 2.1, 2.168, 2.25, 2.286, 2.321, 2.359, 2.46, 2.58, 2.76, 2.6, 2.74, 3.04, 3.84, 7.12, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 15, 13.4, 10.1, 7.26, 5.9, 4.6, 3.78, 3.05, 2.7, 2.55, 2.5, 2.47, 2.446, 2.423, 2.4, 2.8, 3.1, 2.8, 2.48, 2.179, 2, 1.896, 1.93, 2, 2],
    lean: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.0121, 0.0448, 0.0779, 0.0933, 0.093, 0.093, 0.093, 0.093, 0.093, 0.093, 0.093, 0.093, 0.093, 0.093, 0.093, 0.093, 0.093, 0.093, 0.093, 0.093, 0.091, 0.085, 0.076, 0.06, 0.03, 0.012, 0, 0, 0, 0.004, -0.029, -0.006, -0.003, 0.049, 0.101, 0.14, 0.125, 0.08, 0],
    bulge: [{ y: -0.8, s: 0.2, x: [4.4, 4.85, 5.3, 5.55, 5.79, 5.95, 6.05, 6.15, 6.23, 6.29, 6.33], a: [0, 0.018, 0.022, 0.022, 0.022, 0.019, 0.014, 0.009, 0.003, 0, 0] },
            { y: -0.42, s: 0.15, x: [4.85, 5.3, 5.55, 5.79, 5.95, 6.05, 6.15, 6.23, 6.29, 6.33], a: [0, 0.01, 0.018, 0.034, 0.05, 0.068, 0.076, 0.054, 0.024, 0] },      // (and along the seam between the cowling's halves: from the seam in the user's photo of the front)      // (the cheeks stand out a little more than the rounded shape does ...
            { y: 0.14, s: 0.22, x: [4.4, 4.85, 5.3, 5.55, 5.79, 5.95, 6.05, 6.15, 6.23, 6.29, 6.33], a: [0, -0.05, -0.088, -0.086, -0.066, -0.046, -0.034, -0.025, -0.014, 0, 0] }]      // ... and between its top and its seam the cowling is flatter)
  };
  var BODY_F = bodyShape(ALPHA_BODY);

  // The cowling's front edge rolls over, evenly on from its skin, and in toward the spinner. t: 0 (just under the skin) to 1 (in the gap); a: how far round, as in
  // BODY_F.point. A point on it, and which way it faces
  function cowlLip(t, a) {
    var x = NOSE.x - 0.0015, p = BODY_F.point(x, a), d = [p[1] - NOSE.y, p[2]], r = Math.hypot(d[0], d[1]), n = BODY_F.normal(p), m = (n[1] * d[0] + n[2] * d[1]) / r, k = Math.hypot(n[0], m),
      A = [x, r - 0.001], B = [x + 0.013 * m / k, r - 0.001 - 0.013 * n[0] / k], C = [NOSE.x + 0.004, r - 0.026], D = [NOSE.x - 0.018, r - 0.026], q = [0, 1].map(function (c) { return (A[c] * (1 - t) + 3 * B[c] * t) * (1 - t) * (1 - t) + (3 * C[c] * (1 - t) + D[c] * t) * t * t; }),
      g = [0, 1].map(function (c) { return (B[c] - A[c]) * (1 - t) * (1 - t) + 2 * (C[c] - B[c]) * t * (1 - t) + (D[c] - C[c]) * t * t; }), l = Math.hypot(g[0], g[1]);
    return { p: [q[0], NOSE.y + d[0] * q[1] / r, d[1] * q[1] / r], n: [-g[1] / l, d[0] / r * g[0] / l, d[1] / r * g[0] / l] };
  }

  // The hood over the radiator's opening on top of the cowling swells up out of the skin. up(x, z) = how far: nothing just in front of the row of screws, from
  // there straight up (seen from the side) to the lip at CHAN.xb; its sides are steep and rounded at the lip, and get lower and softer farther back, till they've
  // faded out into the cowling (from the user's photo from above and a sister airplane's from the side). edge(x) = how far out it reaches there. The skin is cut out
  // under it (intakeF), and it's built in alphaDetails
  var SWELL = (function () {
    var F = { x: 4.475, H: 0.335 };
    function t(x) { return clamp((x - F.x) / (CHAN.xb - F.x), 0, 1); }
    function wide(t) { return F.H + 0.285 * Math.pow(1 - t, 1.55) - 0.02 * ease(clamp((t - 0.7) / 0.3, 0, 1)); }      // (at the lip as wide as the opening)
    function bend(t) { return lerp(2.2, 5.3, ease(t)); }
    function soft(t) { return lerp(0.5, 0.13, Math.pow(t, 0.8)) * lerp(1, 0.4, ease(clamp((t - 0.8) / 0.2, 0, 1))); }
    F.edge = function (x) { var k = t(x); return wide(k) * Math.pow(1 + soft(k), 1 / bend(k)); };
    F.up = function (x, z) {
      var k = t(x), v = 1 - Math.pow(Math.abs(z) / wide(k), bend(k)), d = soft(k), B = v >= d ? v : v <= -d ? 0 : (v + d) * (v + d) / (4 * d);
      return 0.106 * (1 - Math.pow(1 - k, 1.9)) * ease(Math.min(1, k / 0.2)) * B;
    };
    return F;
  })();
  // Over each leg of the main gear, where it comes out from under the belly, the skin stands out in a soft ridge (from the user's two photos from behind and one
  // of a sister airplane from the front): it begins behind the leg on the body's side, comes down to the leg, where its edge stands free just above the bar, and
  // runs out forward onto the belly. Above the ridge the side simply goes straight on down to it, under it the skin comes back to the belly.
  // lift(p) = how far the skin stands out at p (a point of the plain body), near = where it needs smaller triangles, shape(d) puts it into a mesh; open = how far inside
  // the opening under its edge, over the bar, a point of the finished skin is (dark in there)
  var HOOD = (function () {
    var X = [-0.42, -0.25, -0.05, 0.1, 0.22, 0.32, 0.41, 0.6, 0.79, 0.95, 1.15, 1.4, 1.65], M = { x: NaN }, F = {},
      H = smoothCurve(X, [0, 0.002, 0.009, 0.031, 0.07, 0.112, 0.14, 0.146, 0.13, 0.09, 0.048, 0.014, 0]), A = smoothCurve(X, [-42.5, -42.5, -42.6, -43, -44.2, -46.4, -49.1, -50.3, -51.8, -54, -57.5, -62, -66]);
    function at(x) {                               // at x: how high (h), where round the body (a), feet per radian there (f), how far it reaches up (up) and in under the belly (un)
      if (M.x === x) return M;
      var h = Math.max(0, H(x) - 0.004), a = A(x) * Math.PI / 180, p = BODY_F.point(x, a - 0.02), q = BODY_F.point(x, a + 0.02);
      return M = { x: x, h: h, a: a, f: Math.hypot(q[1] - p[1], q[2] - p[2]) / 0.04, up: Math.sqrt(2 * h) + 0.002, un: 0.02 + 2.4 * h };
    }
    function out(p) { return p[0] <= X[0] || p[0] >= X[X.length - 1] || p[1] > -1.1; }
    function off(p, m) { return (BODY_F.deg(p[0], p[1], Math.abs(p[2])) * Math.PI / 180 - m.a) * m.f; }      // feet up from the ridge
    F.lift = function (p) {
      if (out(p)) return 0;
      var m = at(p[0]), k = off(p, m), t, a, c; if (k >= m.up || k <= -m.un || !m.h) return 0;
      a = k > 0 ? m.h * (1 - k / m.up) * (1 - k / m.up) : m.h * (1 - 2 * k / m.up);
      t = 1 + k / m.un; c = m.h * (t < 0.5 ? t * t / 0.75 : (t - 0.25) / 0.75);
      return Math.max(0, smin(a, c, 0.012 * Math.min(1, m.h / 0.05)));
    };
    F.near = function (v, k) { if (out(v)) return false; var m = at(v[0]), o = off(v, m); return k > 0.8 ? o < 0.14 && o > -m.un - 0.04 : m.h > 0 && Math.abs(o) < (k > 0.3 ? 0.09 : 0.05); };
    F.shape = function (d) {
      for (var i = 0, h, p, n, u, w, g, e, c; i < d.length; i += 11) {
        p = [d[i], d[i + 1], d[i + 2]]; h = F.lift(p); if (h < 1e-5) continue;
        n = BODY_F.normal(p); u = norm3(cross3(n, [1, 0, 0])); w = cross3(n, u);
        g = [u, w].map(function (t) { return (F.lift(addScaled(p, t, 0.006)) - F.lift(addScaled(p, t, -0.006))) / 0.012; });
        e = norm3([0, 1, 2].map(function (c) { return n[c] - g[0] * u[c] - g[1] * w[c]; }));
        for (c = 0; c < 3; c++) { d[i + c] = p[c] + n[c] * h; d[i + 3 + c] = e[c]; }
      }
    };
    F.open = function (x, y, z) {
      if (x < 0.35 || x > 0.85 || y > -1.4) return -1;
      var m = at(x), a = Math.abs(z); if (m.z === undefined) { var p = BODY_F.point(x, m.a), n = BODY_F.normal(p); at(x).z = p[2] + n[2] * (m.h - 0.005); m = at(x); }
      var hi = m.z - 0.09, mi = (hi + 1.04) / 2, hb = (hi - 1.04) / 2; return 0.1 * (1 - Math.pow(Math.abs(x - 0.6) / 0.178, 2.6) - Math.pow(Math.abs(a - mi) / hb, 2.6));
    };
    return F;
  })();

  // The skin's underside over each main leg's bar: in the shade, and dark only in the last bit, where it comes down to the bar (from the user's photo: a thin brown slit)
  function legShade(d) {
    var T = [], u, m, i, k, z, y, g, o, c, LP = hex("#c9c8c4"), SH = hex("#8f8d88"), DK = hex("#2a2622"), W = hex("#f4f6f8");
    for (u = 0; u <= 0.5; u += 0.01) { m = mainLeg(u); T.push([m[2], m[1] + LEG_T]); }
    for (i = 0; i < d.length; i += 11) {
      z = Math.abs(d[i + 2]); for (k = 1; k < T.length - 1 && T[k][0] < z; k++); y = lerp(T[k - 1][1], T[k][1], clamp((z - T[k - 1][0]) / (T[k][0] - T[k - 1][0]), 0, 1));
      g = d[i + 1] - y; o = HOOD.open(d[i], d[i + 1], d[i + 2]); c = mix3(DK, mix3(SH, LP, ease01((g - 0.03) / 0.05)), ease01((g - 0.004) / 0.026)); c = mix3(W, c, ease01(o / 0.02));
      d[i + 6] = c[0]; d[i + 7] = c[1]; d[i + 8] = c[2]; d[i + 9] = ease01(o / 0.02);      // (matte)
    }
  }
  // The Pipistrel Alpha Trainer, built from smooth curved shapes: white with a blue stripe,
  // a rounded cabin with big tinted windows, a high wing with no struts, a thin tail boom,
  // a T-tail (the elevator sits on top of the fin) and a blue spinner. About 21 ft long, 34 ft span.
  // Nose along +X, up +Y, right wing +Z.
  function alphaModel() {
    var b = new Builder(), W = hex("#f4f6f8"), K = hex("#1a1a1a"), BL = hex(PAINT_BLUE);

    // Body: rounded cross-sections from the tail to the nose
    // The body is built white, then cut exactly along smooth lines (not square by square), so
    // the blue stripe and the windows have clean, curved edges: see paintSkin.
    var bodyB = new Builder();
    bodyB.surf(ALPHA_ROWS.length - 1, ALPHA_NV, ontoWing(alphaSkin()), W); underNeck(bodyB); underWing(bodyB);
    told(0.03);
    var skinParts = paintSkin(bodyB, W, BL); skinParts.solid = subdivide(skinParts.solid, HOOD.near, 3); HOOD.shape(skinParts.solid.d); told(0.14);
    FILL.low = 1; skinParts.solid = cutIntakes(skinParts.solid);      // real openings for the cowling's air intakes
    var under = new Builder(), whole = new Builder(); clipTris(skinParts.solid, HOOD.open, -1e9, 0, whole); clipTris(skinParts.solid, HOOD.open, 0, 1e9, under); legShade(under.d); skinParts.solid.d = whole.d.concat(under.d);      // (matte)
    told(0.21); splitDoorways(skinParts.solid, b);
    keepOutOfDoorways(skinParts.frame, b);
    GLASS.body = new Builder(); GLASS.roof = new Builder(); GLASS.dots = shieldDots(skinParts.glass, skinParts.frame);
    clipTris(skinParts.glass, function (x, y, z) { return y > 1.52 && x < 1.3 ? 1 : doorF(x, y, z); }, -1e9, 0, GLASS.body);
    clipTris(skinParts.glass, function (x, y) { return y > 1.52 && x < 1.3 ? 1 : -1; }, 0.5, 1e9, GLASS.roof);
    recolor(GLASS.roof, function (x) { return mix3(hex("#14171b"), hex("#2c333a"), clamp((x + 0.15) / 0.93, 0, 1)); });
    told(0.23);
    var notDoor = new Builder();
    keepOutOfDoorways(cutIntakes(skinParts.bare), notDoor);
    GLASS.lining = lining(notDoor); doorFrame(b, GLASS.lining, -1); doorFrame(b, GLASS.lining, 1);
    bodyB = skinParts = notDoor = null; told(0.41);
    // The spinner (its screws and the slots for the blades turn with the propeller: propBlade), and behind it, over a dark gap, the
    // cowling's rounded front edge, turned in; inside it's dark
    b.surf(40, 72, function (u, v) { var x = NOSE.base + NOSE.len * (1 - Math.pow(1 - u, 1.8)), a = v * Math.PI * 2, r = spinnerR(x); return [x, NOSE.y + r * Math.sin(a), r * Math.cos(a)]; }, W);
    var DARK = hex("#101214"), RIM = 16;
    turned(b, RIM + 2, 128, function (u, v, i) {
      var q = cowlLip(Math.min(1, i / RIM), v * Math.PI * 2).p, back = Math.max(0, i - RIM) * 0.045, k = 1 - back * 0.09; return back ? [q[0] - back, NOSE.y + (q[1] - NOSE.y) * k, q[2] * k] : q;
    }, function (i) { return mix3(W, DARK, ease01((i / RIM - 0.05) / 1.05)); }, -1);
    turned(b, 1, 160, function (u, v) { var a = v * Math.PI * 2, r = u * (NOSE.r + 0.004), z = r * Math.cos(a), y = NOSE.y + r * Math.sin(a), x = NOSE.x - 0.08; return [x, Math.abs(z) < CHAN.hw(x) + 0.035 ? Math.min(y, CHAN.floor(x) - 0.006) : y, z]; }, function () { return DARK; }, 1);      // (its upper edge stays under the channel's floor)
    turned(b, 1, 72, function (u, v) { var a = v * Math.PI * 2, r = NOSE.r - 0.02; return [lerp(NOSE.x - 0.08, NOSE.base - 0.001, u), NOSE.y + r * Math.sin(a), r * Math.cos(a)]; }, function () { return DARK; }, 1);
    turned(b, 2, 72, function (u, v, i) { var a = v * Math.PI * 2, r = [NOSE.r, NOSE.r - 0.012, 0.001][i]; return [NOSE.base - (i ? 0.002 : 0), NOSE.y + r * Math.sin(a), r * Math.cos(a)]; }, function (i) { return i ? DARK : hex("#c4c9ce"); }, -1);

    // Wing on top of the cabin: tapered, with rounded tips and a little dihedral. The flaps are
    // separate pieces (movingSurface) so they can move; here the wing has a gap where they sit.
    fixedSurface(b, AW, 72, 36, W, true);
    (function () {                                // (the joint's corner with the windshield: black as far as the glass's edge reaches over it)
      var R = new Builder(), K = new Builder(); function edge(x, y, z) { return x > 1.5 ? windowF(x, y, z) : -1; }
      wingRoot(R, W); R = subdivide(R, function (v) { return [v[0] > 1.5 ? 2.5 * edge(v[0], v[1], v[2]) : 9]; }, 3, 0.001); clipTris(R, edge, -1e9, 0, b); clipTris(R, edge, 0, 1e9, K); recolor(K, hex("#1e2226")); b.d = b.d.concat(K.d);
    })();

    // Fin: nearly upright at the back, its front edge leaning back, with a wide blue band near the
    // top and a thin grey line under it. It goes up from inside the boom to the tailplane. The boom is cut off straight along the hinge line (boomEnd);
    // behind that there's only the rudder: its sides turn in under it, as round as the boom, and a thin keel stands down from the middle of its foot
    // (from the user's photo of the rudder, laid flat, a photo of a sister airplane from below and the factory's side view)
    var finB = new Builder(), finC = new Builder(), finQ = new Builder(), FB = (-0.22 - FIN.y0) / (FIN.y1 - FIN.y0), FT = (TAILTOP.cut - FIN.y0) / (FIN.y1 - FIN.y0);
    finB.surf(56, 36, finSurf(-0.22, TAILTOP.cut, lerp(FIN.c0, FIN.c1, FB), lerp(FIN.c0, FIN.c1, FT), lerp(FIN.l0, FIN.l1, FB), lerp(FIN.l0, FIN.l1, FT), 0.12, 0), W);      // (from there up: tailTop)
    clipTris(finB, function (x, y) { return x - boomEnd(y); }, 0, 1e9, finQ); clipTris(finQ, function (x, y) { return y; }, -0.04, 1e9, finC);
    finQ = new Builder(); clipTris(finB, function (x, y) { return x - boomEnd(y); }, -1e9, 0, finQ);
    function overFoot(x, y) { return y - RUD.y(x) + 0.004; }             // (a hair of overlap with the foot, or a thin line shows between the two)
    finB = subdivide(finQ, function (v) { return [overFoot(v[0], v[1]), hingeHole(v[0], v[1])]; }, 5, 0.0012);
    finQ = new Builder(); clipTris(finB, overFoot, 0, 1e9, finQ); clipTris(finQ, hingeHole, 0, 1e9, finC);
    [[-9, 2.16, W], [2.16, 2.33, GREY], [2.33, 2.38, W], [2.38, 3.11, BL], [3.11, 9, W]].forEach(function (q) {
      var band = new Builder();
      clipTris(finC, function (x, y) { return y; }, q[0], q[1], band);
      recolor(band, q[2]); b.d = b.d.concat(band.d);
    });
    (function () {
      var i, BKK = hex("#0b0c0e"), RIB = hex("#4a4f54"), P = [], K = [], TE = -13.897;
      // the boom's cut end: its skin's edge, dark inside
      function end(k, m) { var p = BODY_F.point(BOOM_X, k / 32 * Math.PI), y = lerp(HOLE.y, p[1], m); return [boomEnd(y), y, p[2] * m]; }
      for (i = 0; i < 64; i++) { b.quad(end(i, 1), end(i + 1, 1), end(i + 1, 0.94), end(i, 0.94), [-1, 0, 0], W); b.tri(end(0, 0), end(i, 0.94), end(i + 1, 0.94), BKK, [-1, 0, 0]); }
      // and how the fin grows out of the boom: evenly, with no crease
      [1, -1].forEach(function (sd) { turned(b, 30, 14, function (u, v) { var y = lerp(-0.07, 0.43, v), x = lerp(boomEnd(y), finLE(y) - 0.3, u); return [x, y, sd * (tailHalf(x, y) + 0.0012)]; }, function () { return W; }, sd, true); });
      // and round its front: a small rounded corner between the two. v goes round the fin's foot, from half a foot behind its front edge on the right to there on the left
      (function () {
        function wall(q, y) { var c = lerp(FIN.c0, FIN.c1, (y - FIN.y0) / (FIN.y1 - FIN.y0)), xa = q * q * 0.5 / c; return [finLE(y) - xa * c, y, (q < 0 ? -1 : 1) * foilThick(xa) * 0.12 * c]; }
        function foot(q) { var y = 0.2, p, k; for (k = 0; k < 6; k++) { p = wall(q, y); y = BODY_F.roof(p[0], p[2]); } return wall(q, y); }
        var NU = 10, NV = 56, P = [], N = [], i, j;
        for (j = 0; j <= NV; j++) {
          var q = lerp(1, -1, j / NV), C = foot(q), e = 0.004, A = foot(Math.min(1, q + e)), B = foot(Math.max(-1, q - e)), R = 0.19 * ease01((1 - Math.abs(q)) / 0.6) + 0.002, n = norm3([-(A[2] - B[2]), 0, A[0] - B[0]]), o, w, f;
          if (n[0] * (C[0] + 11.1) + n[2] * C[2] < 0) n = [-n[0], 0, -n[2]];                        // (out from the fin)
          o = [C[0] + n[0] * R, 0, C[2] + n[2] * R]; o[1] = BODY_F.roof(o[0], o[2]) + 0.0015; w = addScaled(wall(q, C[1] + R), n, 0.0015);
          f = norm3(cross3(vsub(wall(q, C[1] + R + 0.01), wall(q, C[1] + R)), vsub(A, B))); if (f[0] * n[0] + f[2] * n[2] < 0) f = [-f[0], -f[1], -f[2]];
          P.push([]); N.push([BODY_F.normal(o)]); N[j][NU] = f;
          for (i = 0; i <= NU; i++) {
            var u = i / NU, p = [0, 1, 2].map(function (m) { return (1 - u) * (1 - u) * o[m] + 2 * u * (1 - u) * C[m] + u * u * w[m]; });
            p[1] = Math.max(p[1], BODY_F.roof(p[0], p[2]) + 0.0015); P[j].push(p);                 // (the boom is round: over it, not through it)
          }
        }
        for (j = 0; j <= NV; j++) for (i = 1; i < NU; i++) { var m = norm3(cross3(vsub(P[j][i + 1], P[j][i - 1]), vsub(P[Math.min(NV, j + 1)][i], P[Math.max(0, j - 1)][i]))); N[j][i] = m[1] < 0 ? [-m[0], -m[1], -m[2]] : m; }
        for (j = 0; j < NV; j++) for (i = 0; i < NU; i++) [[j, i], [j, i + 1], [j + 1, i + 1], [j, i], [j + 1, i + 1], [j + 1, i]].forEach(function (k) { b.v(P[k[0]][k[1]], N[k[0]][k[1]], W); });
      })();
      // the rudder's front edge below the hinge: P goes down along it, from the opening's top to the middle of the foot
      function front(y) {
        var d = (y - HOLE.y) / HOLE.up; if (d > 0) return boomEnd(y) - HOLE.w * Math.pow(Math.max(0, 1 - Math.pow(d, 2.4)), 1 / 2.4);
        return boomEnd(y) - lerp(HOLE.w, HOLE.low, Math.pow(clamp((HOLE.y - y) / (HOLE.y - RUD.low(-12.5)), 0, 1), 1.3));
      }
      function half(x, y) { var d = (RUD.y(x) - y) / RUD.dn(x); return d > 0 ? finHalf(x, RUD.y(x)) * Math.sqrt(Math.max(0, 1 - Math.pow(d, 2.6))) : finHalf(x, y); }
      for (i = 0; i <= 40; i++) { var y = lerp(HOLE.y + HOLE.up, RUD.low(-12.5), 0.5 - 0.5 * Math.cos(i / 40 * Math.PI)), x = front(y); P.push([x, y, half(-12.5, y)]); }
      // its foot: the sides turn in under it, slowly at first
      turned(b, 52, 32, function (u, v) {
        var a = v * Math.PI, s = Math.sin(a), x = lerp(front(RUD.y(-12.5) - RUD.dn(-12.5) * s), TE, u);
        return [x, RUD.y(x) - RUD.dn(x) * s, (a < Math.PI / 2 ? 1 : -1) * finHalf(x, RUD.y(x)) * Math.sqrt(Math.max(0, 1 - Math.pow(s, 2.6)))];
      }, function () { return W; }, 1, true);
      // the opening between the two: dark, with the black rubber boot over the lower hinge
      for (i = 0; i < 40; i++) {
        b.tri([BOOM_X + 0.03, HOLE.y, 0], [P[i][0], P[i][1], 0], [P[i + 1][0], P[i + 1][1], 0], BKK, [0, 0, 1]);
        b.quad([P[i][0], P[i][1], P[i][2]], [P[i + 1][0], P[i + 1][1], P[i + 1][2]], [P[i + 1][0], P[i + 1][1], -P[i + 1][2]], [P[i][0], P[i][1], -P[i][2]], [1, 0, 0], BKK);
      }
      (function () {                                                          // the lower hinge: a bolt through the boom's two black arms and the rudder's between them, a woven strap round it, red paint on its nut (from the user's photo and video)
        var X = -12.487, ARM = hex("#17191b"), ED = hex("#33373b"), ST = hex("#c3c8cc"), SD = hex("#8d9398"), i;
        function arm(y0, y1, r, c) {                                          // a flat arm out of the boom, round at its end
          var R = [[-12.4, r], [-12.4, -r]], k; for (k = 0; k <= 14; k++) { var a = -Math.PI / 2 - k / 14 * Math.PI; R.push([X + r * Math.cos(a), r * Math.sin(a)]); }
          R.forEach(function (p, j) {
            var q = R[(j + 1) % R.length], m = norm3([p[1] - q[1], 0, q[0] - p[0]]); if (m[0] * ((p[0] + q[0]) / 2 - X) + m[2] * (p[1] + q[1]) / 2 < 0) m = [-m[0], 0, -m[2]];
            b.quad([p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [p[0], y1, p[1]], m, ED);
            b.tri([X, y1, 0], [p[0], y1, p[1]], [q[0], y1, q[1]], c, [0, 1, 0]); b.tri([X, y0, 0], [p[0], y0, p[1]], [q[0], y0, q[1]], c, [0, -1, 0]);
          });
        }
        arm(-0.036, -0.024, 0.038, ARM); arm(-0.078, -0.066, 0.034, ARM);
        lathe(b, [X, -0.024, 0], [X, -0.018, 0], [[0, 0.031], [0.7, 0.031], [1, 0.029], [1, 0.005]], ST, 28); hexNut(b, [X, -0.018, 0], [0, 1, 0], 0.0245, 0.021, ST, 0.2);
        b.surf(6, 40, function (u, v) { var a = v * Math.PI * 2, i = Math.round(u * 6); return [X + [0.006, 0.03, 0.033, 0.033, 0.033, 0.03, 0.006][i] * Math.cos(a), -0.037 - [0, 0, 0.002, 0.006, 0.0095, 0.0115, 0.0115][i], [0.006, 0.03, 0.033, 0.033, 0.033, 0.03, 0.006][i] * Math.sin(a)]; },
          function (p, u, v) { return (Math.round(v * 40) + Math.round(u * 6)) % 2 ? ST : SD; });
        lathe(b, [X, -0.0485, 0], [X, -0.066, 0], [[0, 0.018], [1, 0.018]], SD, 20);
        lathe(b, [X, -0.078, 0], [X, -0.083, 0], [[0, 0.028], [0.8, 0.028], [1, 0.026], [1, 0.005]], ST, 28); hexNut(b, [X, -0.083, 0], [0, -1, 0], 0.0235, 0.021, ST, 0.5);
        lathe(b, [X, -0.103, 0], [X, -0.128, 0], [[0, 0.0125], [0.9, 0.0125], [1, 0.0105], [1, 0.0005]], function (p, k) { return hex("#5b6066"); }, 16);
        for (i = 0; i < 5; i++) lathe(b, [X, -0.106 - i * 0.004, 0], [X, -0.108 - i * 0.004, 0], [[0, 0.0128], [0.5, 0.0142], [1, 0.0128]], ST, 16);
        [1, -1].forEach(function (f) { ellipsoid(b, [X - 0.012, -0.102, f * 0.0165], 0.0085, 0.007, 0.0065, hex("#a3171b")); });
      })();
      // the keel along the middle of the foot, its back corner rounded: [x, its lower edge, its top (inside the foot)]
      for (i = 0; i <= 4; i++) { x = lerp(-12.585, RUD.kx, i / 4); K.push([x, lerp(-0.246, RUD.ky, Math.pow(i / 4, 1.3)), RUD.low(x) + 0.02]); }
      for (i = 1; i <= 40; i++) { x = lerp(RUD.kx, TE + RUD.r, i / 40); K.push([x, rudderFoot(x), RUD.low(x) + 0.02]); }
      for (i = 1; i <= 8; i++) { var a = i / 16 * Math.PI; x = TE + RUD.r * (1 - Math.sin(a)); K.push([x, rudderFoot(x) + RUD.r * (1 - Math.cos(a)), RUD.low(x) + 0.02]); }
      for (i = 0; i < K.length - 1; i++) {
        var A = K[i], B = K[i + 1], T = RUD.t;
        [1, -1].forEach(function (f) { b.quad([A[0], A[1], f * T], [B[0], B[1], f * T], [B[0], B[2], f * T], [A[0], A[2], f * T], [0, 0, f], W); });
        b.quad([A[0], A[1], T], [B[0], B[1], T], [B[0], B[1], -T], [A[0], A[1], -T], norm3([-(B[1] - A[1]), B[0] - A[0], 0]), W);
      }
    })();
    tailTop(b, W);
    b.box(-13.882, 0.865, 0, 0.126, 0.51, 0.014, W);                    // the fixed trim tab on the rudder's back edge

    // T-tail: the horizontal stabilizer on top of the fin (the elevator moves, see movingSurface)
    tailFixed(b, W);

    // Landing gear: tires with real tread, red rims, nose wheel (tire, rim; the curved spring legs: alphaDetails)
    [1, -1].forEach(function (sd) {
      var C = [MAIN.x, MAIN.y, sd * MAIN.z]; tire(b, C, "main"); rim(b, C, sd, true); rim(b, C, -sd, false);
    });
    tire(b, [NOSEW.x, NOSEW.y, 0], "nose");       // (4.00 x 4, smaller than the main wheels' 4.00 x 6, as in the handbook; strut and fork: alphaDetails)
    [1, -1].forEach(function (sd) {                                     // its rim: a lip, a dished middle and a cap (kept plain: there's no photo of it)
      var RC = ["#8f959b", "#d6dade", "#c4c9ce", "#7d838a", "#a9aeb4", "#c9ced2", "#dfe3e6", "#c9ced2"].map(hex);
      lathe(b, [NOSEW.x, NOSEW.y, 0], [NOSEW.x, NOSEW.y, sd * 0.193], [[0.6, 0.212], [0.72, 0.207], [0.7, 0.182], [0.45, 0.166], [0.42, 0.105], [0.62, 0.085], [0.78, 0.073], [0.78, 0.0005]], function (p, k) { return RC[k]; }, 48);
    });

    // Navigation lights (off): the lens at each wingtip with its red or green lamp showing through (LENS), and the clear one on top of the rudder. Lit: M.nav
    navLights().forEach(function (L) {
      if (L.k === "T") { tailLight(b); return; }
      var RIM = hex("#dadfe4"), IN = hex("#f1f3f5"), LOW = hex("#dbdfe6"), LAMP = mix3(hex(L.off), IN, 0.5);
      lensPart(b, L.sd, 0.97, 1.03, function (r) { return r < 1 ? 0.003 : -0.001; }, hex("#a3abb2"));
      lensPart(b, L.sd, LENS.win, 0.985, 0.003, RIM);
      lensPart(b, L.sd, 0, LENS.win, function (r) { return 0.003 + 0.004 * (1 - r * r / LENS.win / LENS.win); }, function (x, y) {
        var c = mix3(LOW, IN, ease01(0.5 + 0.7 * y)), e = Math.sqrt(x * x + y * y) / LENS.win;
        c = mix3(c, RIM, 0.7 * ease01((e - 0.8) / 0.2)); return mix3(c, LAMP, 1 - ease01((lampNear(x, y) - 0.1) / 0.14));
      });
      LENS.screws.forEach(function (q) { var S = onTip(L.sd, LENS.a + q[0] * LENS.da, LENS.h + q[1] * LENS.dh, 0.003); lathe(b, S.p, addScaled(S.p, S.n, 0.007), [[0, 0.0235], [0.6, 0.0225], [0.9, 0.017], [1, 0.009], [1, 0.0005]], hex("#f4f6f7"), 20); });
    });
    function wingTop(x, s) {                    // height of the wing's top surface at x, s feet out
      var as = Math.abs(s), c = AW.c(as), xa = clamp((AW.le(as) - x) / c, 0, 1);
      return AW.y0 + liftOut(AW, as) + foilThick(xa) * AW.tt * c + 0.03 * c * 4 * xa * (1 - xa) * AW.camber;
    }
    // The roof window over the cabin (its glass and black edge: windowF, ROOF_WINDOW): one window, as on the real one, dark tinted, big round
    // corners, held by 22 domed screws just inside its edge. Its outline and each screw were measured from the user's two photos of the top,
    // taken from behind the wing: the two cameras were worked out together and agree within a hundredth of a foot. So were the other parts on top.
    (function () {
      [[0.741, 0], [0.732, 0.32], [0.725, 0.631], [0.722, 0.947], [0.623, 1.233], [0.399, 1.311], [0.161, 1.302], [-0.054, 1.208], [-0.126, 0.933], [-0.121, 0.62], [-0.117, 0.311], [-0.107, 0]].forEach(function (q) {
        (q[1] ? [1, -1] : [1]).forEach(function (sd) {
          var x = q[0], z = q[1] * sd, d = 0.03, n = norm3([-(wingTop(x + d, z) - wingTop(x - d, z)), 2 * d, -(wingTop(x, z + d) - wingTop(x, z - d))]);
          screwHead(b, [x, wingTop(x, z) + 0.008, z], n, 0.021, 0.013, hex("#c9ced3"), K);
        });
      });
    })();
    // The two antennas behind the roof window (from the user's photos). Left: a white RAMI radio
    // antenna (the AV-10 kind, about 20 in tall), a smooth base on a four-screw plate with a thick
    // white rod leaning well back. Right: the ELT's, a thin whip standing steeper out of a thick black
    // rubber foot, with a small black tip.
    (function (wingTop) {
      var X = -1.065, Z = -1.207, WHT = hex("#f3f5f7"), H = 0.3, LEAN = 42 * Math.PI / 180, dir = [-Math.cos(LEAN), Math.sin(LEAN), 0],
        y0 = wingTop(X, Z);
      // its base, level by level: t = 0 at the plate, 1 at the collar the rod comes out of
      function lev(t) {
        var f = lerp(0.18, -0.165, t), k = lerp(-0.214, -0.232, t) + 0.075 * Math.sin(Math.PI * Math.pow(t, 0.62));   // front edge straight, back edge curved
        return { x: X + (f + k) / 2, hl: (f - k) / 2, hw: lerp(0.036, 0.066, Math.pow(1 - t, 2.4)) };
      }
      function foot(x, z) { return wingTop(x, z) + 0.013; }
      function at(t, a) {
        var L = lev(t), c = Math.cos(a), x = L.x + L.hl * c, z = Z + L.hw * Math.sin(a) * (c < 0 ? 1 - 0.55 * (1 - t) * c * c : 1);
        return [x, lerp(foot(x, z), y0 + H + 1.1 * (x - L.x), t), z];
      }
      function plate(a, r, up) {                                             // a = 0 at its round front, half a turn at its point behind
        var q = (1 - Math.cos(a)) / 2, x = X + 0.222 * Math.cos(a) * r, z = Z + 0.278 * Math.sqrt(q) * Math.pow(Math.max(0, 1 - q), 0.9) * (Math.sin(a) < 0 ? -1 : 1) * r;
        return [x, wingTop(x, z) + up, z];
      }
      b.surf(2, 64, function (u, v) { return plate(v * Math.PI * 2, [1.02, 1.02, 0.98][Math.round(u * 2)], [-0.008, 0.004, 0.004][Math.round(u * 2)]); }, hex("#1b1d20"));
      b.surf(4, 64, function (u, v) { var k = Math.round(u * 4); return plate(v * Math.PI * 2, [1, 1, 0.97, 0.94, 0.3][k], [0.002, 0.009, 0.0135, 0.015, 0.015][k]); }, WHT);
      b.surf(24, 48, function (u, v) { return at(u, v * Math.PI * 2); }, WHT);
      [[0.151, 0.068], [0.151, -0.068], [-0.03, 0.083], [-0.03, -0.083]].forEach(function (q) {
        var x = X + q[0], z = Z + q[1]; disc(b, [x, wingTop(x, z) + 0.0165, z], [0, 1, 0], 0.012, hex("#aeb4ba")); disc(b, [x, wingTop(x, z) + 0.0175, z], [0, 1, 0], 0.006, hex("#6d747b"));
      });
      var c = [lev(1).x, y0 + H, Z]; RAMI = { foot: [X, y0 + 0.05, Z], rod: [c, addScaled(c, dir, 2.1)] };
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
        for (var n = 0; n < 6; n++) { t = clamp((y - foot(x, Z)) / (y0 + H + 1.1 * (x - L.x) - foot(x, Z)), 0, 1); L = lev(t); }
        q = clamp((x - L.x) / L.hl, -0.97, 0.97);
        return [x, y, Z - L.hw * Math.sqrt(1 - q * q) - 0.003];
      }
      LET.forEach(function (G, gi) {
        G.forEach(function (q) { b.rod(onBase(lx + q[0] * SZ, q[1] * SZ), onBase(lx + q[2] * SZ, q[3] * SZ), 0.0038, hex("#15171a")); });
        lx += [0.95, 0.98, 1.1, 0][gi] * SZ;
      });
      for (var un = 0; un < 5; un++) b.rod(onBase((un * 0.63) * SZ, -0.013), onBase((un * 0.63 + 0.42) * SZ, -0.013), 0.0026, hex("#15171a"));      // (the broken line under the name)
    })(neckSkin(wingTop).top);
    (function () {
      var x = -0.97, z = 1.217, LEAN = 68 * Math.PI / 180, dir = [-Math.cos(LEAN), Math.sin(LEAN), 0], o = [x, wingTop(x, z) - 0.03, z],
        e1 = [Math.sin(LEAN), Math.cos(LEAN), 0], RUB = hex("#1f2123"),
        S = [0, 0.03, 0.06, 0.1, 0.15, 0.2, 0.45, 0.7, 0.74, 0.765, 0.775], R = [0.068, 0.066, 0.058, 0.047, 0.04, 0.037, 0.034, 0.031, 0.029, 0.02, 0.001];
      b.surf(10, 28, function (u, v) {                                       // the rubber part: flared foot, rounded top
        var k = Math.round(u * 10), a = v * Math.PI * 2, c = addScaled(addScaled(o, dir, S[k]), e1, R[k] * Math.cos(a));
        return [c[0], c[1], c[2] + R[k] * Math.sin(a)];
      }, RUB);
      b.rod(addScaled(o, dir, 0.76), addScaled(o, dir, 2.3), 0.0065, hex("#a4aab0"));
      b.rod(addScaled(o, dir, 2.24), addScaled(o, dir, 2.36), 0.013, RUB);
    })();
    // The pitot tube, under the right wing (POH 7.11: the starboard wing, about 3 m out). Every size from the user's own photo of it: a white mast,
    // flat, round in front, standing straight down from the wing (its "bent" upper half in that photo is only its mirror image in the shiny
    // wing), held at the wing by a thin foot with screws; at its lower end two screws a side and a metal elbow, out of which the tube points forward
    (function () {
      var X = PITOT.x, Z = PITOT.z, c0 = AW.c(Z), WHT = hex("#f3f5f7"), LN = hex("#55534f"), SC = hex("#b9bec3");
      function under(x) { var xa = clamp((AW.le(Z) - x) / c0, 0, 1); return AW.y0 + AW.rise * Z - foilThick(xa) * AW.tt * c0 + 0.03 * c0 * 4 * xa * (1 - xa) * AW.camber; }
      function half(c) { return 0.04 * (c < 0 ? 1 + 0.4 * c : 1); }             // half its thickness there: c = 1 its front edge, -1 its back edge
      function ring(g, a) { var c = Math.cos(a); return [X + (0.111 + g) * c, Z + (half(c) + g) * Math.sin(a)]; }
      b.surf(6, 40, function (u, v) {
        var k = Math.round(u * 6), p = ring([0, 0, 0, 0, 0, -0.001, -0.005][k], v * Math.PI * 2); return [p[0], k ? [0, 1.72, 1.55, 1.4, 1.25, 1.2415, 1.2405][k] : under(p[0]) + 0.01, p[1]];
      }, WHT);
      b.surf(3, 40, function (u, v) {                                        // its foot on the wing
        var k = Math.round(u * 3), p = ring([0.0155, 0.0155, 0.0125, -0.002][k], v * Math.PI * 2); return [p[0], under(p[0]) - [-0.004, 0.0035, 0.006, 0.006][k], p[1]];
      }, WHT);
      [1, -1].forEach(function (f) {
        [0.89, 1.009].forEach(function (x) { screwHead(b, [x, under(x) - 0.006, Z + f * 0.051], [0, -1, 0], 0.0145, 0.009, SC, K); });
        [0.897, 1.015].forEach(function (x) { var c = (x - X) / 0.111, h = half(c) * Math.sqrt(1 - c * c); screwHead(b, [x, 1.2755, Z + f * h], norm3([c * 0.14, 0, f]), 0.0155, 0.0075, SC, K); });
      });
      // elbow and tube, ring by ring: its outer (back and lower) edge, its inner one, half its width
      var E = [[0.862, 1.246, 1.078, 1.246, 0.0365], [0.861, 1.17, 1.079, 1.19, 0.0375], [0.863, 1.112, 1.08, 1.165, 0.0395], [0.872, 1.08, 1.0835, 1.152, 0.041], [0.89, 1.0575, 1.0905, 1.142, 0.0425], [0.916, 1.0455, 1.1, 1.1345, 0.0435],
               [0.95, 1.0405, 1.112, 1.13, 0.044], [1.02, 1.0395, 1.136, 1.1285, 0.0442], [1.12, 1.0395, 1.17, 1.128, 0.0442], [1.21, 1.0395, 1.21, 1.128, 0.0442], [1.466, 1.0395, 1.466, 1.128, 0.0442],
               [1.483, 1.042, 1.483, 1.1255, 0.0418], [1.499, 1.049, 1.499, 1.1185, 0.0348], [1.51, 1.059, 1.51, 1.1085, 0.0248], [1.5155, 1.0695, 1.5155, 1.098, 0.0142]];
      function pipe(t, a, g) {                                               // t: which ring, a: round it (0 = the inner edge, half a turn = the outer one), g: that far off the metal
        var i = Math.min(E.length - 2, Math.floor(t)), h = t - i, q = E[i].map(function (v, k) { return lerp(v, E[i + 1][k], h); }), c = Math.cos(a), s = Math.sin(a), flat = Math.max(0, 1 - t / 5),
          mx = (q[0] + q[2]) / 2, my = (q[1] + q[3]) / 2, dx = (q[2] - q[0]) / 2, dy = (q[3] - q[1]) / 2, l = Math.hypot(dx, dy), r = 1 + (g || 0) / l;
        return [mx + dx * c * r, my + dy * c * r, Z + (q[4] + (g || 0)) * s * (c < 0 ? 1 + 0.4 * c * flat : 1)];
      }
      var ST = ["#a4a29d", "#8b8985", "#dad9d5", "#4e4d4b", "#e4e3df"].map(hex);
      b.surf(28, 32, function (u, v) { return pipe(u * 14, v * Math.PI * 2); }, function (p, u, v) {      // (bare steel: a light band along its top, dark below, its nose polished)
        var t = u * 14, c = Math.cos(v * Math.PI * 2), k = mix3(ST[0], ST[1], ease01((t - 4) / 3)), w = ease01((t - 4) / 3);
        k = c > 0 ? mix3(k, ST[2], (0.35 + 0.45 * w) * Math.exp(-Math.pow((c - 0.72) / 0.22, 2))) : mix3(k, ST[3], (0.35 + 0.5 * w) * ease01(-c * 1.15)); return mix3(k, ST[4], 0.8 * ease01((t - 10) / 1.2));
      });
      disc(b, [1.516, 1.084, Z], [1, 0, 0], 0.0142, K);                      // its opening
      // the angle of attack hole just below it, on the round of the tip, two tiny ones under that, and one far back underneath (the user's preflight video, 27:13 to 27:33)
      [[-0.86, 0, 0.0052], [-1.3, 0.42, 0.0032], [-1.3, -0.42, 0.0032]].forEach(function (q) {
        var n = [Math.cos(q[0]) * Math.cos(q[1]), Math.sin(q[0]), Math.cos(q[0]) * Math.sin(q[1])], sx = (1.5155 - 1.466) / 0.0442, t = 0.0446, m = norm3([n[0] / sx, n[1], n[2]]);
        if (q[1]) { n = norm3([n[0], n[1], Math.sin(q[1])]); m = norm3([n[0] / sx, n[1], n[2]]); }
        var p = [1.466 + n[0] * t * sx, 1.0838 + n[1] * t, Z + n[2] * t];
        disc(b, addScaled(p, m, 0.0004), m, q[2] * 1.35, hex("#4d4a45")); disc(b, addScaled(p, m, 0.0007), m, q[2], K);
      });
      disc(b, [1.1, 1.0392, Z], [0, -1, 0], 0.0048, hex("#4d4a45")); disc(b, [1.1, 1.0389, Z], [0, -1, 0], 0.0034, K);
      // the joints: the elbow's cuff ends round the tube's upper part, runs straight back along each side, and its lower part ends farther back; and the round tip
      function seam(P) { tube(b, P, 0.0009, LN, 5); }
      function on(x, y, sd) {                                                 // the point of the metal seen from the side at x, y
        var best = 1e9, at = null, t, i, h, q, dx, dy, k, c;
        for (t = 2; t <= 9.99; t += 0.01) {
          i = Math.floor(t); h = t - i; q = E[i].map(function (v, n) { return lerp(v, E[i + 1][n], h); }); dx = q[2] - q[0]; dy = q[3] - q[1];
          k = Math.abs((x - q[0]) * dy - (y - q[1]) * dx) / Math.hypot(dx, dy); c = 2 * ((x - q[0]) * dx + (y - q[1]) * dy) / (dx * dx + dy * dy) - 1;
          if (k < best && Math.abs(c) < 1.2) { best = k; at = [t, Math.acos(clamp(c, -1, 1))]; }
        }
        return pipe(at[0], sd * at[1], 0.0006);
      }
      [1, -1].forEach(function (sd) {
        var L = [], i;
        for (i = 0; i <= 12; i++) { var g = i / 12 * 1.815; L.push([1.117 + 0.012 * i / 12, 1.0837 + 0.0442 * Math.cos(g)]); }
        for (i = 1; i <= 12; i++) L.push([lerp(1.129, 0.934, i / 12), 1.073]);
        for (i = 1; i <= 8; i++) L.push([lerp(0.934, 0.9405, i / 8), lerp(1.073, 1.0415, Math.sin(i / 8 * Math.PI / 2))]);
        seam(L.map(function (q) { return on(q[0], q[1], sd); }));
      });
      var tip = [], i; for (i = 0; i <= 32; i++) tip.push(pipe(10, i / 32 * 2 * Math.PI, 0.0006));
      seam(tip);
      screwHead(b, [0.985, 1.0395, Z], [0, -1, 0], 0.012, 0.006, SC, K);
    })();
    told(0.57);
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
    var s = BODY_F.at(x), dy = y - s.cy;
    return (dy < 0 ? -1 : 1) * Math.pow(Math.min(1, Math.abs(dy) / (dy > 0 ? s.up : s.dn)), (dy > 0 ? s.uq : s.sq) / 2);
  }
  function smin(a, c, k) { return (a + c - Math.sqrt((a - c) * (a - c) + k * k)) / 2; }   // a min with a rounded corner
  // An outline through the corners Q ([x, y], counterclockwise), as how far out it reaches from its middle c in each direction, and
  // grown by `grow` all round: gives how far inside it a point is (feet; below 0 = outside). edge(M): M points evenly along it
  function roundShape(Q, c, grow) {
    var N = 360, R = [], K = [], P = off(loop(Q, 360), grow || 0), i, j;
    function off(P, g) { var M = P.length; return !g ? P : P.map(function (p, i) { var a = P[(i + M - 1) % M], e = P[(i + 1) % M], dx = e[0] - a[0], dy = e[1] - a[1], l = Math.hypot(dx, dy); return [p[0] + dy / l * g, p[1] - dx / l * g]; }); }
    for (i = 0; i < N; i++) {
      var ca = Math.cos(i / N * 2 * Math.PI), sa = Math.sin(i / N * 2 * Math.PI); R[i] = 0.01;
      for (j = 0; j < P.length; j++) {
        var a = P[j], e = P[(j + 1) % P.length], ax = a[0] - c[0], ay = a[1] - c[1], ex = e[0] - a[0], ey = e[1] - a[1], d = ca * ey - sa * ex; if (Math.abs(d) < 1e-9) continue;
        var t = (ax * ey - ay * ex) / d, u = (ax * sa - ay * ca) / d; if (u >= 0 && u <= 1 && t > R[i]) R[i] = t;
      }
    }
    for (i = 0; i < N; i++) { var g = (R[(i + 1) % N] - R[(i + N - 1) % N]) / (4 * Math.PI / N) / R[i]; K[i] = 1 / Math.sqrt(1 + g * g); }
    function f(x, y) {
      var dx = x - c[0], dy = y - c[1], t = (Math.atan2(dy, dx) / (2 * Math.PI) + 1) % 1 * N, k = Math.floor(t) % N, m = (k + 1) % N, h = t - Math.floor(t);
      return (lerp(R[k], R[m], h) - Math.sqrt(dx * dx + dy * dy)) * lerp(K[k], K[m], h);
    }
    f.edge = function (M, inset) { return off(loop(Q, M), (grow || 0) - (inset || 0)); };
    return f;
  }
  // The door's window seen from the side (measured in the factory's drawing, checked against photos of the type): tight corners at its top,
  // a big round one low at the front. The door is the same shape, DOOR_RIM bigger all round.
  var SIDE_WINDOW = [[2.07, 1.295], [1.6, 1.3], [1.0, 1.288], [0.5, 1.268], [0.12, 1.248], [-0.06, 1.213], [-0.165, 1.12], [-0.2, 0.99], [-0.175, 0.86], [-0.07, 0.65], [0.05, 0.42], [0.18, 0.165], [0.3, -0.07], [0.43, -0.33], [0.55, -0.58], [0.66, -0.78],
    [0.775, -0.91], [0.93, -0.985], [1.15, -1], [1.6, -1], [2.1, -1], [2.42, -0.993], [2.64, -0.955], [2.83, -0.865], [2.97, -0.72], [3.05, -0.53], [3.07, -0.33], [3.03, -0.13], [2.925, 0.09], [2.76, 0.38], [2.6, 0.62], [2.45, 0.85], [2.33, 1.04], [2.245, 1.175], [2.17, 1.26]],
    WIN_SHAPE = roundShape(SIDE_WINDOW, [1.35, 0.2]), DOOR_RIM = 0.085, DOOR_SHAPE = roundShape(SIDE_WINDOW, [1.35, 0.2], DOOR_RIM);
  // The windshield's edge, seen from the side: how high it is at x. Along the cowling it comes down and back to a round low corner, then goes
  // up along the white post. Higher up the edge is given from above instead: 1.42 ft out, up over the wing's nose, to GLASS_X on top of the
  // wing (where the two change over they're the same line). Up there, and along the post, its dark edge is only a thin line.
  var SHIELD = smoothCurve([1.2, 2, 2.3, 2.35, 2.4, 2.5, 2.6, 2.7, 2.8, 3, 3.155, 3.295, 3.365, 3.435, 3.52, 3.6, 3.7, 3.82, 3.92, 4.02, 4.12, 4.2, 4.27, 4.31, 4.4, 4.9], [1.2, 1.48, 1.5, 1.461, 1.415, 1.308, 1.198, 1.09, 0.98, 0.715, 0.472, 0.272, 0.205, 0.162, 0.135, 0.128, 0.144, 0.205, 0.292, 0.385, 0.472, 0.535, 0.6, 0.646, 0.77, 2]);
  // The roof window's edge from above ([x, z]; measured from the user's two photos of the top)
  var ROOF_WINDOW = [[0.783, 0], [0.778, 0.3], [0.769, 0.6], [0.762, 0.88], [0.755, 1.03], [0.735, 1.15], [0.688, 1.238], [0.592, 1.295], [0.47, 1.324], [0.335, 1.333], [0.2, 1.331], [0.093, 1.32], [0.008, 1.296], [-0.063, 1.247], [-0.113, 1.182], [-0.141, 1.1], [-0.151, 0.98], [-0.152, 0.7], [-0.151, 0.35], [-0.15, 0]],
    ROOF_SHAPE = roundShape(ROOF_WINDOW.concat(ROOF_WINDOW.slice(1, -1).reverse().map(function (p) { return [p[0], -p[1]]; })), [0.316, 0]);
  // (The windshield's painted border, WIN_SEAL in windowF's measure, is 0.07 ft wide in front and gets broader up along the posts and round the rear corners: 0.07 / SHIELD_K.
  // The user's own photo from above shows it there, about two and a half screw heads wide, and the video from beside it.) borderK(x): how many of its feet a real foot is there
  var SHIELD_K = 0.6;
  function borderK(x) { return lerp(1, SHIELD_K, ease01((3.5 - x) / 0.42)); }
  // How many feet in from the windshield's edge a point is (x, y, how far out; below 0 = outside it): measured to its real outline with the small bends evened out, or the border and its
  // edge on the paint came out uneven where they bend over the wing's nose. w: the plain measure, for which side of it that is far off, and until the outline is there. Round the rear corner it's a bit less, so the border's inner corner is rounder than the glass's own
  var SHIELD_EDGE = null;
  function shieldRound(fn, N) {                  // one side of the line where fn turns 0 on it, from the middle of its rear edge round to the middle in front, in N steps
    var up = ontoWing(function (x, a) { return BODY_F.point(x, a); }), P = [], i, k, r, lo, hi, p, c, s;
    function at(r) { return up(3 + 1.5 * r * c, (90 - 90 * r * s) * Math.PI / 180); }
    for (i = 0; i <= N; i++) {
      c = -Math.cos(i / N * Math.PI); s = Math.sin(i / N * Math.PI); r = 0.3; while (r < 1.3 && (p = at(r), fn(p[0], p[1], p[2]) > 0)) r += 0.02;
      for (lo = r - 0.02, hi = r, k = 0; k < 16; k++) { r = (lo + hi) / 2; p = at(r); if (fn(p[0], p[1], p[2]) > 0) lo = r; else hi = r; }
      P.push(at(lo));
    }
    return P;
  }
  function shieldIn(x, y, z, raw) {
    var E = SHIELD_EDGE, D = [9, 9], i, h, b, m, p, q, g, u, v, w, near = 9, c = 0;
    if (E === 1) return raw;                     // (while the outline itself is being worked out)
    if (!E) { SHIELD_EDGE = 1; E = shieldRound(windowF, 240); for (b = -9, i = 0; i < 120; i++) if (E[i][2] - E[i][0] > b) { b = E[i][2] - E[i][0]; E.corner = i; } for (h = 0; h < 12; h++) for (p = E.slice(), i = 1; i < 240; i++) if (Math.abs(i - E.corner) > 3) E[i] = [0, 1, 2].map(function (k) { return (p[i - 1][k] + 2 * p[i][k] + p[i + 1][k]) / 4; }); SHIELD_EDGE = E; E.out = E.map(function (p, i) { var a = vsub(E[Math.min(240, i + 1)], E[Math.max(0, i - 1)]), n = BODY_F.normal([p[0], p[1], Math.max(p[2], 0.001)]); return norm3([a[1] * n[2] - a[2] * n[1], a[2] * n[0] - a[0] * n[2], a[0] * n[1] - a[1] * n[0]]); }); }      // (its small bends evened out; out: which way is out of it at each place, across it in the skin)
    for (h = 0; h < 2; h++) {                    // (its rear edge, then its side and front)
      var lo = h ? E.corner : 0, hi = h ? 240 : E.corner; b = 99; m = lo;
      for (i = lo; i <= hi; i += 5) { p = E[i]; g = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y) + (p[2] - z) * (p[2] - z); if (g < b) { b = g; m = i; } }
      for (i = Math.max(lo, m - 5); i < Math.min(hi, m + 5); i++) {
        p = E[i]; q = E[i + 1]; u = q[0] - p[0]; v = q[1] - p[1]; w = q[2] - p[2]; g = clamp(((x - p[0]) * u + (y - p[1]) * v + (z - p[2]) * w) / (u * u + v * v + w * w), 0, 1);
        var e = p[0] + u * g - x, f = p[1] + v * g - y, r = p[2] + w * g - z, l = e * e + f * f + r * r; b = Math.min(b, l);
        if (l < near) { near = l; q = E.out; c = e * lerp(q[i][0], q[i + 1][0], g) + f * lerp(q[i][1], q[i + 1][1], g) + r * lerp(q[i][2], q[i + 1][2], g); }      // (c: how far in, straight across the edge)
      }
      D[h] = Math.sqrt(b);
    }
    b = Math.min(D[0], D[1]); if (b < 0.06 ? c < 0.004 : raw < 0) return b < 0.06 ? c : -b;
    return b < 0.4 ? lerp(c, Math.max(0.35 * b, smin(D[0], D[1], 0.13)), ease01((b - 0.004) / 0.03)) : b;
  }
  // How far inside the windows a point of the skin is (> 0).
  function windowF(x, y, z) {
    if (x < -0.7 || x > 4.6) return -1;
    if (x < 1.3 && y > 1.52) return Math.max(-1, ROOF_SHAPE(x, z) * 0.75);
    var f = y < 1.5 && x < 3.3 ? WIN_SHAPE(x, y) : -1, g, w, k, s, a = Math.abs(z);
    if (x > 1.2 && y > 0) {
      g = (SHIELD(x + 0.01) - SHIELD(x - 0.01)) / 0.02; w = (y - SHIELD(x)) / Math.sqrt(1 + g * g);
      if (x < 3) {
        s = clamp((a - BODY_F.half(x, y + 0.02)) / 0.02, 0, 9);                                                                  // (the steeper the skin there, the longer the way over it to the edge)
        w = smin(w, smin(x - GLASS_X, (1.42 + 0.005 * ease01(1 - Math.abs(x - 1.99) / 0.09) + 0.075 * clamp((x - 2.15) / 0.9, 0, 1) + 0.05 * ease01((x - 2.35) / 0.3) + 3 * ease01((x - 2.6) / 0.2) - a) * Math.min(4, Math.sqrt(1 + s * s) / Math.max(s, 0.01)), 0.146), 0.012);
      }
      f = Math.max(f, (w > -0.05 ? lerp(w, shieldIn(x, y, a, w), ease01((w + 0.05) / 0.03)) : w) * borderK(x));
    }
    return f;
  }
  // The paint on the sides (seen from the side, x forward and y up; the same on both). Behind the door a band sweeps up from the belly and on
  // into a long point down the boom, with a separate piece like a 7 against the door; in front of the door a line runs along the cowling to a
  // slanted point. > 0 inside. stripeF is the blue, greyF the thin grey shadow under it.
  // (Each outline is [x, y] corners, right round. Behind the door: traced from the user's photo of the right side, laid flat; the points at
  // the nose: from their photo of the front; the rest of the front line: from two other airplanes with the same paint.)
  var SWOOSH = [      // (the sharpest points a hair blunt)
    [[-5.95, 0.325], [-5.7, 0.332], [-4.95, 0.37], [-3.42, 0.43], [-3, 0.382], [-2, 0.287], [-1.122, 0.187], [0.46, -1.025], [0.8, -1.3], [0.45, -1.292], [-1.04, -0.14], [-3, 0.022], [-4.85, 0.207], [-5.7, 0.315]],     // the main band: a long point down the boom, the ALPHA TRAINER part, then down to the belly
    [[-0.7121, 0.1385], [0.161, 0.032], [0.7, -0.034], [0.7, -0.27], [0.25, -0.262], [-0.087, -0.25], [0, -0.34], [0.4, -0.753], [0.8, -1.165], [0.855, -1.216], [0.92, -1.258], [1.01, -1.288], [1.12, -1.305], [0.62, -1.295], [0.46, -1.025], [0.398, -0.9905], [0.4105, -0.9755], [0.25, -0.815], [-0.6, 0.018], [-0.7154, 0.1316]],     // the 7 against the door
    [[2.9, -0.233], [3.15, -0.26], [4.13, -0.365], [4.95, -0.44], [5.55, -0.507], [6, -0.548], [6.195, -0.562], [6.01, -0.655], [5.6, -0.636], [4.95, -0.594], [4.13, -0.55], [3.15, -0.464], [2.9, -0.442]]      // the line along the cowling
  ];
  var SHADE = [
    [[-6.45, 0.34], [-4.85, 0.175], [-3, -0.012], [-1.058, -0.197], [0.49, -1.294], [-0.055, -1.255], [-1.18, -0.367], [-3, -0.185], [-4.85, 0.067], [-5.7, 0.202]],     // the grey band under the main one, cut off flat at the belly
    [[0.037, -0.293], [0.7, -0.32], [0.7, -0.497], [0.212, -0.476]],                                                   // the small grey chip by the door
    [[2.9, -0.467], [3.15, -0.494], [4.13, -0.58], [4.95, -0.62], [5.6, -0.66], [5.92, -0.68], [5.81, -0.708], [5.5, -0.698], [4.95, -0.668], [4.13, -0.643], [3.15, -0.608], [2.9, -0.582]]      // and under the line along the cowling
  ];
  [SWOOSH, SHADE].forEach(function (S) {
    S.forEach(function (Q, n) {
      var o = [], N = Q.length;
      Q.forEach(function (p, i) {
        var a = Q[(i + N - 1) % N], c = Q[(i + 1) % N], u = [a[0] - p[0], a[1] - p[1]], w = [c[0] - p[0], c[1] - p[1]], lu = Math.sqrt(u[0] * u[0] + u[1] * u[1]), lw = Math.sqrt(w[0] * w[0] + w[1] * w[1]), d = Math.min(0.42 * lu, 0.42 * lw, 0.6), k, t;
        if (-(u[0] * w[0] + u[1] * w[1]) / lu / lw < 0.966) { o.push(p); return; }                 // (a real corner: more than 15 degrees)
        for (k = 0; k <= 5; k++) { t = k / 5; o.push([p[0] + (1 - t) * (1 - t) * d * u[0] / lu + t * t * d * w[0] / lw, p[1] + (1 - t) * (1 - t) * d * u[1] / lu + t * t * d * w[1] / lw]); }
      });
      S[n] = o;
    });
  });
  // How far inside an outline a point is (feet; below 0 is outside). Any shape, corners in order.
  function inOutline(x, y, Q) {
    var d = 1e9, inside = false;
    for (var i = 0, j = Q.length - 1; i < Q.length; j = i++) {
      var a = Q[i], c = Q[j], ex = c[0] - a[0], ey = c[1] - a[1], wx = x - a[0], wy = y - a[1],
        t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey), 0, 1), dx = wx - ex * t, dy = wy - ey * t;
      d = Math.min(d, dx * dx + dy * dy);
      if ((a[1] > y) !== (c[1] > y) && x < ex * (y - a[1]) / ey + a[0]) inside = !inside;
    }
    return (inside ? 1 : -1) * Math.sqrt(d);
  }
  // (all of it ends at the gap round the door: the door's frame is white)
  function paintF(Q, x, y) {
    if (x > 2.8) return x > 6.3 || y > 0 ? -1 : Math.min(inOutline(x, y, Q[2]), -DOOR_SHAPE(x, y));
    if (x < -6.8 || x > 1.3 || y > 0.7) return -1;
    var f = Math.max(inOutline(x, y, Q[0]), inOutline(x, y, Q[1])); return f > 0 && x > -0.4 ? Math.min(f, -DOOR_SHAPE(x, y)) : f;
  }
  function stripeF(x, y) { return paintF(SWOOSH, x, y); }
  function greyF(x, y) { return paintF(SHADE, x, y); }
  function COWL_SEAM(x) { return -0.372 - 0.031 * (x - 4.35); }      // how high the seam between the cowling's halves is on the sides (straight; from the user's photo of the front)
  // Where the cowling's back edge is, at height y: farthest forward on top (from the user's photo from above and one of a sister airplane from the side)
  var COWL_BACK = smoothCurve([-1.6, -1.45, -0.8, -0.34, 0.04, 0.36, 0.5, 0.62, 0.7], [4.35, 4.35, 4.336, 4.328, 4.342, 4.356, 4.374, 4.402, 4.404]);
  // Cut a mesh's triangles exactly along fn = lo and fn = hi (fn of a point), keeping the part
  // between, into dst. Every vertex value (normal, colour) is blended along the cut.
  function sgnPow(c, e) { return (c < 0 ? -1 : 1) * Math.pow(Math.abs(c), e); }
  // The fuel filler's opening on top (under its cap): its middle, and how big the cut is (hidden under the ring).
  var FILL = { x: -1.82, z: -0.336, r: 0.132 }, FUEL_Y = 0.58;      // FUEL_Y: how high the fuel stands (11 of 12.7 gallons, as on the gauge)
  // The channel sunk into the top of the cowling (from the user's photo from above and the factory's drawings): from just behind its front edge (xf) it gets wider
  // and deeper back to the radiator's opening, whose foot is at foot and whose top at xb, under a raised lip. At x: hw = half its width, floor = how high its floor
  // is (behind foot: the opening's face, up to the skin), r = how round its edges are. Built in alphaDetails.
  var CHAN = {
    xf: 6.303, foot: 5.56, xb: 5.437,
    hw: function (x) { return lerp(0.307, 0.0805, clamp((x - 5.437) / 0.795, 0, 1)); },
    floor: function (x) {
      var t = lerp(0.141, 0.095, (x - 5.56) / 0.69), top = skinTop(x, 0);
      return x < 5.56 ? lerp(0.141, skinTop(5.437, 0), (5.56 - x) / 0.123) : x > 6.24 ? lerp(t, top, ease01((x - 6.24) / 0.062)) : t;
    },
    r: function (x) { return lerp(0.008, 0.03, clamp((x - 5.437) / 0.17, 0, 1)); }      // (nearly sharp at the opening's upper corners)
  };
  function skinTop(x, z) { return BODY_F.roof(x, z); }      // the body's height on top at x, z
  // The leaf-shaped openings low in the cheeks beside the spinner, the same on both sides (their outline from the user's photo of the front, laid on the skin; the
  // rounded rim and the thin ring between them and the spinner from a close-up of a sister airplane). LEAF.at(v) = the outline, once round in even steps (v 0 to 1):
  // [x along the body, how many degrees down round the propeller's middle from level]. LEAF.far(x, y, z): how far outside it a point of the skin is (feet, < 0 =
  // inside). LEAF.span(t): where it begins and ends along the body at that many degrees down
  var LEAF = (function () {
    var K = [[6.3275, 14.6], [6.322, 13.4], [6.312, 13.3], [6.299, 14.2], [6.28, 15.8], [6.2535, 18.6], [6.232, 21.9], [6.2175, 25.2], [6.2105, 28.8], [6.21, 32.4], [6.216, 36.7], [6.2285, 41.3], [6.2435, 45.4], [6.269, 50.3], [6.2925, 54.4], [6.308, 57.1], [6.3195, 58.7], [6.327, 58.3], [6.3285, 56],
      [6.3285, 51], [6.3285, 46], [6.3285, 40], [6.3285, 33], [6.3285, 26], [6.3285, 19.5]], FT = 0.0115, FX = 1.55, n = K.length, L = [], S = [0], i, k, M;      // (FT, FX: feet along the skin for a degree round, and for a foot along the body: it slants in there)
    for (i = 0; i < n * 12; i++) (function () {
      k = Math.floor(i / 12); var f = (i % 12) / 12, P = [n - 1, 0, 1, 2].map(function (o) { return K[(k + o) % n]; });
      L.push([0, 1].map(function (c) { return P[1][c] + 0.5 * f * (P[2][c] - P[0][c] + f * (2 * P[0][c] - 5 * P[1][c] + 4 * P[2][c] - P[3][c] + f * (3 * (P[1][c] - P[2][c]) + P[3][c] - P[0][c]))); }));
    })();
    for (k = 0; k < 40; k++) { M = L; L = M.map(function (p, i) { var a = M[(i + M.length - 1) % M.length], c = M[(i + 1) % M.length]; return [(a[0] + 2 * p[0] + c[0]) / 4, (a[1] + 2 * p[1] + c[1]) / 4]; }); }
    L.forEach(function (p, i) { var c = L[(i + 1) % L.length]; S.push(S[i] + Math.hypot((c[0] - p[0]) * FX, (c[1] - p[1]) * FT)); });
    function at(v) {
      v = (v - Math.floor(v)) * S[L.length]; var lo = 0, hi = L.length, m;
      while (hi - lo > 1) { m = (lo + hi) >> 1; if (S[m] <= v) lo = m; else hi = m; }
      m = (v - S[lo]) / (S[lo + 1] - S[lo]); return [0, 1].map(function (c) { return lerp(L[lo][c], L[(lo + 1) % L.length][c], m); });
    }
    var O = [], T = L.map(function (p) { return p[1]; }); for (i = 0; i < 72; i++) O.push(at(i / 72));
    return { at: at, top: Math.min.apply(0, T), low: Math.max.apply(0, T), span: function (t) {
      var a = 9, c = 0; L.forEach(function (p, i) { var q = L[(i + 1) % L.length], x; if ((p[1] > t) !== (q[1] > t)) { x = lerp(p[0], q[0], (t - p[1]) / (q[1] - p[1])); a = Math.min(a, x); c = Math.max(c, x); } });
      return a > c ? null : [a, c];
    }, far: function (x, y, z) {
      var t = Math.atan2(NOSE.y - y, Math.abs(z)) * 180 / Math.PI, best = 9, side = 1, i, j;
      if (t < 4 || t > 70) return 1;
      for (i = 0, j = 71; i < 72; j = i++) {
        var a = O[j], b = O[i], dx = (b[0] - a[0]) * FX, dy = (b[1] - a[1]) * FT, px = (x - a[0]) * FX, py = (t - a[1]) * FT, q = clamp((px * dx + py * dy) / (dx * dx + dy * dy), 0, 1);
        best = Math.min(best, (px - q * dx) * (px - q * dx) + (py - q * dy) * (py - q * dy));
        if ((a[1] > t) !== (b[1] > t) && x < a[0] + (t - a[1]) / (b[1] - a[1]) * (b[0] - a[0])) side = -side;
      }
      return side * Math.sqrt(best);
    } };
  })();
  // The gascolator's drain: an oval hole low on the left side of the lower cowling, just ahead of the firewall (its place and length from side photos of sister
  // airplanes, the rest from the user's video). a, b: half as long and half as high as it is, along the skin. at(X, D, out): X feet forward of its middle and D down the skin from it
  var DRAIN = (function () {
    var D = { x: 4.53, y: -1.374, a: 0.093, b: 0.072 }, p, q;
    D.deg = BODY_F.deg(D.x, D.y, -BODY_F.half(D.x, D.y)); p = BODY_F.point(D.x, (D.deg - 1) * Math.PI / 180); q = BODY_F.point(D.x, (D.deg + 1) * Math.PI / 180); D.k = vlen(vsub(q, p)) / 2;      // (k: feet for each degree there)
    D.at = function (X, down, out) { return bodySkin(D.x + X, D.deg + down / D.k, out || 0); };
    D.how = function (x, y, z) { return Math.hypot((x - D.x) / D.a, (BODY_F.deg(x, y, z) - D.deg) * D.k / D.b); };      // (1 = on its edge, less = in it)
    return D;
  })();
  // The fuel sampler (G; for the bonus): a clear tube with a yellow end and a yellow pin that sits loose in its top, stored with the pin inside (as in the user's
  // video, 14:20 to 15:25). V: where the pin meets the drain; T: seconds from the first moment to the last. samplerAt(k): where everything is then
  var SAMP = { V: DRAIN.at(-0.018, 0.004, -0.018).p, pin: 0.115, r: 0.041, L: 0.29, off: [0.03, -0.13, -0.2], T: 13 };
  function samplerAt(k) {
    function go(a, b) { return ease01(clamp((k - a) / (b - a), 0, 1)); }
    var up = 0.15 * (go(0.05, 0.13) - go(0.23, 0.31)), turn = Math.PI * (1 - go(0.13, 0.23)), near = go(0.36, 0.47) - go(0.78, 0.92), c = Math.cos(turn), n = Math.sin(turn), V = SAMP.V,
      p = [0, 1, 2].map(function (i) { return V[i] + SAMP.off[i] * (1 - near) - (i === 1 ? SAMP.pin : 0); });      // (p: the middle of the tube's top)
    return { body: new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, p[0], p[1], p[2], 1]), pin: new Float32Array([1, 0, 0, 0, 0, c, n, 0, 0, -n, c, 0, p[0], p[1] + up, p[2], 1]), fuel: 0.62 * go(0.48, 0.75) };
  }
  function samplerModel() {
    var o = { solid: new Builder(), pin: new Builder(), glass: new Builder(), fuel: new Builder() }, b = o.solid, Y = hex("#f2c313"), YD = hex("#c79a08"), L = SAMP.L, r = SAMP.r, i;
    lathe(b, [0, -L - 0.085, 0], [0, -L + 0.012, 0], [[0, 0.0005], [0, r * 0.92], [0.06, r * 1.0], [0.75, r * 1.14], [0.95, r * 1.14], [1, r * 1.04], [1, 0.0005]], Y, 40);
    for (i = 0; i < 20; i++) { var a = i / 20 * Math.PI * 2; b.rod([Math.cos(a) * r * 1.02, -L - 0.076, Math.sin(a) * r * 1.02], [Math.cos(a) * r * 1.15, -L - 0.006, Math.sin(a) * r * 1.15], 0.0022, YD); }
    lathe(b, [0, -L - 0.12, 0], [0, -L - 0.084, 0], [[0, 0.0005], [0, 0.0055], [0.5, 0.014], [1, 0.0165], [1, 0.0005]], hex("#191a1c"), 20);
    // the pin: a thin rod on a little wheel of three spokes that fits in the tube's top
    b = o.pin; lathe(b, [0, -0.014, 0], [0, SAMP.pin, 0], [[0, 0.0005], [0, 0.0085], [0.12, 0.0085], [0.14, 0.0058], [0.97, 0.0052], [1, 0.003], [1, 0.0005]], Y, 16);
    for (i = 0; i < 3; i++) { var g = i / 3 * Math.PI * 2 + 0.4; bar(b, [0, -0.006, 0], [Math.cos(g) * (r - 0.003), -0.006, Math.sin(g) * (r - 0.003)], 0.006, 0.012, YD, [0, 1, 0]); }
    lathe(b, [0, -0.013, 0], [0, 0.001, 0], [[0, r - 0.0065], [0, r - 0.0025], [1, r - 0.0025], [1, r - 0.0065], [0, r - 0.0065]], Y, 36);
    // the clear tube: its wall, its rims and its marks (M.sampler: drawn see-through), the fuel in it (1 high: how full it is, comes from samplerAt)
    b = o.glass; lathe(b, [0, -L, 0], [0, 0, 0], [[0, r], [1, r], [1, r - 0.003], [0, r - 0.003]], hex("#f4f8fa"), 44);
    [0, -L * 0.985].forEach(function (y) { lathe(b, [0, y - 0.004, 0], [0, y, 0], [[0, r + 0.0006], [1, r + 0.0006], [1, r - 0.0035]], hex("#ffffff"), 44); });
    for (i = 1; i < 10; i++) b.surf(1, 8, function (u, v) { var a = -Math.PI / 2 - 0.3 + (v - 0.5) * (i % 3 ? 0.35 : 0.65); return [Math.cos(a) * (r + 0.0008), -L * i / 10 + u * 0.0022, Math.sin(a) * (r + 0.0008)]; }, hex("#5d6469"));
    b = o.fuel; lathe(b, [0, 0, 0], [0, 1, 0], [[0, 0.0005], [0, r - 0.0042], [1, r - 0.0042], [1, 0.0005]], hex("#6fa9d6"), 40);
    return o;
  }
  // The cowling's openings, cut right through its skin (cutIntakes): inside one (> 0) or not (< 0).
  function intakeF(x, y, z) {
    if (x > 4.2 && y > 0) {
      var a = Math.abs(z), c = 6 * Math.min(CHAN.xf - x, x - CHAN.xb, CHAN.hw(x) + CHAN.r(x) - a);
      return x < CHAN.xb + 0.04 ? Math.max(c, 6 * Math.min(x - SWELL.x - 0.05, CHAN.xb + 0.04 - x, (x > CHAN.xb ? CHAN.hw(x) + CHAN.r(x) : SWELL.edge(x)) - a)) : c;      // (and the hood behind it)
    }
    if (x < 0 && y > 0.3) return 0.6 * (1 - Math.sqrt(Math.pow(x - (FILL.low ? -1.76 : FILL.x), 2) + Math.pow(z - (FILL.low ? -0.31 : FILL.z), 2)) / (FILL.low ? 0.25 : FILL.r));
    if (x > 6.1 && y < NOSE.y) return 6 * (0.035 - LEAF.far(x, y, z));
    if (x < 4 || y > -0.9 || x > 6.1) return -9;
    var inS = Math.min(4 * (x - SCOOP.back), 4 * (0.975 - SCOOP.how(x, y, z)));      // the scoop's inside: no skin there
    return z < -0.7 && Math.abs(x - DRAIN.x) < 0.4 ? Math.max(inS, 0.36 * (1.03 - DRAIN.how(x, y, z))) : inS;
  }
  // Split the triangles near an edge smaller, up to `levels` times over, so the cut follows it closely.
  // near(v, k): is that corner near the edge, as a fraction k of how near counts to begin with (1, then 1/2, 1/4:
  // as the triangles get smaller, only the ones right along the edge are split again).
  // It's each side that's halved or not, so the two triangles sharing it always agree: no pinholes in the skin.
  // Or, with `tol`: near(v) gives how far that corner is from each edge that matters (a list, + on one side of it, - on the other). A side is
  // halved where one of them is close by and bends by more than tol feet from straight: at its corners and points, not along its straight parts
  // (wide: how close, in lengths of that side).
  function subdivide(src, near, levels, tol, wide) {
    var d = src.d, N = 11, out = new Builder(); levels = levels || 3;
    function how(v) { var q = near(v), k; for (k = 0; k < q.length; k++) v[N + k] = q[k]; return v; }
    function half(a, c, k) {                             // the middle of a side, if it's to be halved there
      var m, i, L;
      if (!tol) { m = mid(a, c); return near(a, k) || near(c, k) || near(m, k) ? m : null; }
      L = (wide || 0.75) * Math.sqrt((a[0] - c[0]) * (a[0] - c[0]) + (a[1] - c[1]) * (a[1] - c[1]) + (a[2] - c[2]) * (a[2] - c[2]));
      for (i = N; i < a.length && Math.abs(a[i]) > 4 * L && Math.abs(c[i]) > 4 * L; i++);
      if (i === a.length) return null;                   // (both ends far from every edge: so is its middle)
      m = how(mid(a, c));
      for (i = N; i < m.length; i++) if (Math.abs(m[i] - (a[i] + c[i]) / 2) > tol && Math.min(Math.abs(a[i]), Math.abs(c[i]), Math.abs(m[i])) < L) return m;
      return null;
    }
    function mid(a, c) {
      var x = (a[3] + c[3]) / 2, y = (a[4] + c[4]) / 2, z = (a[5] + c[5]) / 2, L = Math.sqrt(x * x + y * y + z * z) || 1;
      return [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2, x / L, y / L, z / L, (a[6] + c[6]) / 2, (a[7] + c[7]) / 2, (a[8] + c[8]) / 2, (a[9] + c[9]) / 2, (a[10] + c[10]) / 2];
    }
    function put(v) { out.d.push(v[0], v[1], v[2], v[3], v[4], v[5], v[6], v[7], v[8], v[9], v[10]); }
    function split(a, b, c, lev) {
      if (lev) {
        var k = Math.pow(0.5, levels - lev), p = half(a, b, k), q = half(b, c, k), r = half(c, a, k);
        lev--;
        if (p && q && r) { split(a, p, r, lev); split(p, b, q, lev); split(r, q, c, lev); split(p, q, r, lev); return; }
        // (one or two of its sides: turned round until the first is one of them and the last isn't)
        if (!p && q) { split2(b, c, a, q, r, lev); return; }
        if (!p && r) { split2(c, a, b, r, null, lev); return; }
        if (p && r) { split2(c, a, b, r, p, lev); return; }
        if (p) { split2(a, b, c, p, q, lev); return; }
      }
      put(a); put(b); put(c);
    }
    function split2(a, b, c, p, q, lev) {                // side ab halved at p, and bc at q (or not)
      if (q) { split(p, b, q, lev); split(a, p, q, lev); split(a, q, c, lev); } else { split(a, p, c, lev); split(p, b, c, lev); }
    }
    for (var i = 0; i < d.length; i += 3 * N) {
      var T = [d.slice(i, i + N), d.slice(i + N, i + 2 * N), d.slice(i + 2 * N, i + 3 * N)]; if (tol) T.forEach(how);
      split(T[0], T[1], T[2], levels);
    }
    return out;
  }
  function cutIntakes(src) {
    var f = memo(intakeF), fine = subdivide(src, function (v, k) { return Math.abs(f(v[0], v[1], v[2])) < 1.3 * k; }), out = new Builder();
    clipTris(fine, f, -1e9, 0, out);
    return out;
  }
  function clipTris(src, fn, lo, hi, dst) {
    var d = src.d, N = 11; fn = memo(fn);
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
      var poly = [], j, F0 = fn(d[i], d[i + 1], d[i + 2]), F1 = fn(d[i + 11], d[i + 12], d[i + 13]), F2 = fn(d[i + 22], d[i + 23], d[i + 24]);
      if ((lo > -1e8 && F0 < lo && F1 < lo && F2 < lo) || (hi < 1e8 && F0 >= hi && F1 >= hi && F2 >= hi)) continue;      // (all of it outside, or all of it inside: most are)
      if ((lo <= -1e8 || (F0 >= lo && F1 >= lo && F2 >= lo)) && (hi >= 1e8 || (F0 < hi && F1 < hi && F2 < hi))) {
        for (j = i; j < i + 33; j += 11) dst.d.push(d[j], d[j + 1], d[j + 2], d[j + 3], d[j + 4], d[j + 5], d[j + 6], d[j + 7], d[j + 8], d[j + 9], d[j + 10]);
        continue;
      }
      for (j = 0; j < 3; j++) poly.push({ v: d.slice(i + j * N, i + (j + 1) * N), f: j ? j > 1 ? F2 : F1 : F0 });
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
  var WIN_SEAL = 0.07, GREY = hex("#63656a");
  function paintSkin(src, W, BL, fine) {
    var wf = memo(windowF), sf = memo(stripeF), gf = memo(greyF), df = memo(doorF),
      outside = new Builder(), solid = new Builder(), frame = new Builder(), glass = new Builder(), blue = new Builder();
    // (smaller triangles where the windows' and the doorways' edges bend, so they come out clean)
    hang(src); if (!fine) src = finerCorner(src); sideLight(src.d);
    src = subdivide(src, function (v) { var w = wf(v[0], v[1], v[2]); return fine ? [2.5 * w, w - WIN_SEAL] : [2.5 * w, w - WIN_SEAL, df(v[0], v[1], v[2])]; }, fine || 4, 0.001, 0.7);
    clipTris(src, wf, -1e9, 0, outside);
    var bare = outside;                                // (before the paint: what the lining is made from, see hang)
    clipTris(src, wf, 0, WIN_SEAL, frame);
    clipTris(src, wf, WIN_SEAL, 1e9, glass);
    // (and where the paint's edges bend, so its thin gaps and points come out clean)
    outside = subdivide(outside, function (v) { return [sf(v[0], v[1], v[2]), gf(v[0], v[1], v[2])]; }, 5, 0.001);
    clipTris(outside, sf, -1e9, 0, solid);
    clipTris(outside, sf, 0, 1e9, blue);
    recolor(blue, BL);
    var plain = solid, grey = new Builder();
    solid = new Builder();
    clipTris(plain, gf, -1e9, 0, solid);
    recolor(solid, W);
    clipTris(plain, gf, 0, 1e9, grey);
    recolor(grey, GREY);
    solid.d = solid.d.concat(blue.d, grey.d);
    recolor(frame, hex("#1e2226"));
    // Tinted glass: darker low down, picking up the sky higher up
    recolor(glass, function (x, y) { return mix3(hex("#33414b"), hex("#8ea4b4"), clamp((y + 0.1) / 1.9, 0, 1)); });
    return { solid: solid, frame: frame, glass: glass, bare: bare };
  }
  function keepOutOfDoorways(src, dst) { clipTris(src, doorF, -1e9, 0, dst); }
  var GLASS = {};
  // The rows of dots the windshield's border fades out in: a strip of its glass right along the border, for the roof window's picture of dots (dotsCanvas). They lie on both sides of
  // the glass. A place on it: u by how far round the border it is (four dots to 0.031 ft), v how far in from it
  function shieldDots(glass, frame) {
    var WD = 0.046, N = 420, P, L = [0], i, j, k, src = new Builder(), out = new Builder(), d, last = 0;
    var deep = memo(function (x, y, z) { return windowF(x, y, z) / borderK(x) - WIN_SEAL / borderK(x); });
    P = shieldRound(deep, N); for (i = 1; i <= N; i++) L.push(L[i - 1] + vlen(vsub(P[i], P[i - 1])));      // (the border's inner edge)
    for (d = glass.d.concat(frame.d), i = 0; i < d.length; i += 33) if (d[i] > 1.55 && (d[i + 1] + d[i + 12] + d[i + 23]) / 3 > SHIELD((d[i] + d[i + 11] + d[i + 22]) / 3) - 0.02) for (j = i; j < i + 33; j++) src.d.push(d[j]);
    src = subdivide(src, function (v) { var w = v[0] > 1.55 ? deep(v[0], v[1], v[2]) : 0; return v[0] > 1.55 ? [w, w - WD] : [1]; }, 3, 0.001);
    clipTris(src, deep, -0.014, 0.001, out); clipTris(src, deep, 0.001, WD, out); d = out.d;      // (it begins a little way in on the border: seen at a slant there was a light line between them)
    for (i = 0; i < d.length; i += 11) {
      var q = [d[i], d[i + 1], Math.abs(d[i + 2])], b = 9, m, a, c, e, f, g, h, u, v, w; if (i % 33 === 0) last = -1;
      for (k = last < 0 ? 0 : Math.max(0, last - 40), j = last < 0 ? N : Math.min(N, last + 40); k < j; k++) { a = P[k]; c = P[k + 1]; u = c[0] - a[0]; v = c[1] - a[1]; w = c[2] - a[2]; e = q[0] - a[0]; f = q[1] - a[1]; h = q[2] - a[2]; g = clamp((u * e + v * f + w * h) / (u * u + v * v + w * w), 0, 1); e -= u * g; f -= v * g; h -= w * g; h = Math.sqrt(e * e + f * f + h * h); if (h < b) { b = h; m = k; d[i + 9] = lerp(L[k], L[k + 1], g) / 0.031; } }
      last = m; d[i + 10] = clamp((deep(q[0], q[1], q[2])) / WD, 0.05, 0.96); d[i + 6] = d[i + 7] = d[i + 8] = 1;
    }
    return [-1, 1].map(function (sd) {
      var o = new Builder(), i, j; for (i = 0; i < d.length; i += 33) if ((d[i + 2] + d[i + 13] + d[i + 24]) * sd > 0) [-0.003, 0.003].forEach(function (h) { for (j = i; j < i + 33; j += 11) o.v([d[j] + h * d[j + 3], d[j + 1] + h * d[j + 4], d[j + 2] + h * d[j + 5]], h < 0 ? [-d[j + 3], -d[j + 4], -d[j + 5]] : [d[j + 3], d[j + 4], d[j + 5]], [1, 1, 1], [d[j + 9], d[j + 10]]); });
      return o;
    });
  }
  // The cabin's inside lining: a copy of a skin a little way in, black cloth, facing inward
  // (so you don't see the outside paint from in there, or through an open door). Cabin only; its edge round each door opening is behind doorFrame.
  // First, how far in from each corner of the skin the lining hangs (kept where the corner's colour goes, until it's painted)
  function hang(src) {
    var d = src.d;
    for (var i = 0; i < d.length; i += 11) {
      d[i + 6] = -d[i + 3] * 0.05; d[i + 7] = -d[i + 4] * 0.05; d[i + 8] = -d[i + 5] * 0.05;
    }
  }
  // how far forward the grey wall behind the seats folds round onto the cabin's sides, to the edge of the black cloth, at the height y
  // The seats' head part (a = feet up the leather): S, SX: half the width of its dark middle piece and where that piece's edge is, fore and aft; W, WX: the same for its
  // own edge; HEM: how high its lower edge is, from its middle (0) out to its tip (1); TOP: its top
  // SEAT_Z: how far out from the cabin's middle the seats' red stripes are
  var SEAT_Z = 0.825, HPART = {
    TOP: 3.14, TIP: 0.766,
    S: smoothCurve([1.8, 2.07, 2.15, 2.25, 2.35, 2.45, 2.55, 2.65, 2.75, 2.85, 2.93, 3.02, 3.14], [0.427, 0.427, 0.425, 0.421, 0.413, 0.403, 0.392, 0.38, 0.367, 0.354, 0.339, 0.325, 0.31]),
    SX: smoothCurve([1.97, 2.07, 2.15, 2.25, 2.35, 2.45, 2.55, 2.65, 2.75, 2.85, 2.93, 3.02, 3.14], [-0.36, -0.352, -0.346, -0.345, -0.355, -0.37, -0.38, -0.392, -0.41, -0.425, -0.436, -0.455, -0.488]),
    W: smoothCurve([1.9, 2.285, 2.35, 2.45, 2.55, 2.65, 2.75, 2.85, 2.95, 3.05, 3.08, 3.107, 3.13, 3.14], [0.766, 0.763, 0.741, 0.707, 0.666, 0.623, 0.579, 0.535, 0.49, 0.444, 0.423, 0.384, 0.324, 0.26]),
    WX: smoothCurve([1.97, 2.2, 2.35, 2.45, 2.55, 2.65, 2.75, 2.85, 2.95, 3.05, 3.14], [-0.36, -0.355, -0.36, -0.387, -0.407, -0.427, -0.45, -0.47, -0.481, -0.498, -0.505]),
    HEM: smoothCurve([0, 0.13, 0.26, 0.39, 0.52, 0.645, 0.774, 0.84, 0.9, 0.955, 0.985, 1], [1.978, 1.98, 1.987, 2.004, 2.024, 2.06, 2.114, 2.147, 2.178, 2.212, 2.25, 2.285])
  };
  var FOLD = smoothCurve([-1.08, -0.814, -0.6, -0.383, -0.219, -0.002, 0.127, 0.255, 0.381, 0.509, 0.637, 0.767, 0.896, 1.02, 1.143, 1.265, 1.406, 1.498, 1.6], [0.09, 0.036, -0.024, -0.086, -0.118, -0.169, -0.192, -0.215, -0.23, -0.252, -0.281, -0.317, -0.348, -0.365, -0.38, -0.391, -0.391, -0.386, -0.38]);
  function liningCol(x) {                            // its color: black cloth, darker still toward the windshield; light behind the wall behind the seats
    var K = liningCol.K || (liningCol.K = { WL: hex("#c3c7cb"), CL: hex("#212428"), DK: hex("#17191c") });
    return mix3(mix3(K.WL, K.CL, clamp((x + 0.66) / 0.03, 0, 1)), K.DK, clamp((x - 2.7) / 0.5, 0, 1));
  }
  function lining(src) {
    var out = new Builder(), on = [], d = src.d, SEAL_IN = hex("#1e2226");
    function soft(p) {                              // (the body's edge between its sides and its top, rounder than it is: the mean over a few places round p)
      var n = [0, 0, 0]; [[0, 0], [0.07, 0], [-0.07, 0], [0, 0.07], [0, -0.07], [0.14, 0], [-0.14, 0], [0, 0.14], [0, -0.14]].forEach(function (q) { n = addScaled(n, BODY_F.normal([p[0], p[1] + q[0], p[2] + q[1]]), 1); }); return norm3(n);
    }
    var way = memo(function (x, y, z) { return y > 1.2 && x < 2.4 ? soft([x, y, z]) : BODY_F.normal([x, y, z]); }, true), wf = memo(windowF);
    for (var i = 0; i < d.length; i += 11) {
      if (i % 33 === 0 && (Math.min(d[i], d[i + 11], d[i + 22]) < -1.5 || Math.max(d[i], d[i + 11], d[i + 22]) > 4.9)) { i += 22; continue; }
      var C = liningCol(d[i]), top = d[i + 1] > 1.2 && d[i] < 2.4, N = way(d[i], d[i + 1], d[i + 2]), w = top ? 1 : ease01((N[0] * d[i + 3] + N[1] * d[i + 4] + N[2] * d[i + 5] - 0.5) / 0.3);      // (its light by the smooth body's shape: the cuts in the skin under the wing would show in it)
      N = norm3([lerp(d[i + 3], N[0], w), lerp(d[i + 4], N[1], w), lerp(d[i + 5], N[2], w)]);
      out.d.push(d[i] + d[i + 6], d[i + 1] + d[i + 7], d[i + 2] + d[i + 8],
                 -N[0], -N[1], -N[2], C[0], C[1], C[2], 0, 0);
      on.push(i);
    }
    // Round each window the skin's inside is dark, and a dark strip runs from the lining's edge out to the frame: no paint shows between the two
    var rim = new Builder(); clipTris(subdivide(src, function (v, k) { return v[0] > 1.2 && v[0] < 2.5 && v[1] > 1.1 && Math.abs(wf(v[0], v[1], v[2]) - 0.012) < 0.12 * k; }, 2), function (x, y, z) { return Math.min(wf(x, y, z), -0.3 - 3 * (doorF(x, y, z) + 0.045)); }, -0.3, 0.012, rim);      // (not at the door openings' own edge: their frame is there)
    for (i = 0; i < rim.d.length; i += 11) out.d.push(rim.d[i] - rim.d[i + 3] * 0.01, rim.d[i + 1] - rim.d[i + 4] * 0.01, rim.d[i + 2] - rim.d[i + 5] * 0.01, -rim.d[i + 3], -rim.d[i + 4], -rim.d[i + 5], SEAL_IN[0], SEAL_IN[1], SEAL_IN[2], 0, 0);
    var E = {}, k, key = function (j) { return Math.round(d[j] * 4000) + "," + Math.round(d[j + 1] * 4000) + "," + Math.round(d[j + 2] * 4000); };
    for (k = 0; k < on.length; k++) {
      var a = k, c = k % 3 === 2 ? k - 2 : k + 1, ka = key(on[a]), kc = key(on[c]), kk = ka < kc ? ka + "|" + kc : kc + "|" + ka;
      E[kk] = E[kk] ? 1 : [a, c];
    }
    // (each strip runs from a hair past the frame's edge, and a hair inside it: starting right on the edge, the paint behind it flickered through)
    var strips = [], past = {};
    Object.keys(E).forEach(function (q) {
      var e = E[q]; if (e === 1) return;
      var a = on[e[0]], c = on[e[1]], A = [d[a], d[a + 1], d[a + 2]], B = [d[c], d[c + 1], d[c + 2]];
      if (windowF(A[0], A[1], A[2]) < -0.05 || windowF(B[0], B[1], B[2]) < -0.05) return;
      var t = on[3 * Math.floor(e[0] / 3) + 3 - e[0] % 3 - e[1] % 3], ab = norm3(vsub(B, A)), m = vsub(A, [d[t], d[t + 1], d[t + 2]]), k = m[0] * ab[0] + m[1] * ab[1] + m[2] * ab[2];
      m = norm3(addScaled(m, ab, -k));                  // out of the lining, square to its edge
      [a, c].forEach(function (i) { var w = key(i); past[w] = past[w] ? addScaled(past[w], m, 1) : m; });
      strips.push([a, c, e]);
    });
    strips.forEach(function (s) {
      function at(i) { return addScaled(addScaled([d[i], d[i + 1], d[i + 2]], norm3(past[key(i)]), lerp(0.035, 0.012, ease01((3.6 - d[i]) / 0.5))), [d[i + 3], d[i + 4], d[i + 5]], -0.005); }
      var a = s[0], e = s[2], la = out.d.slice(e[0] * 11, e[0] * 11 + 3), lc = out.d.slice(e[1] * 11, e[1] * 11 + 3), n = norm3([la[0] - d[a] - d[a + 3], la[1] - d[a + 1] - d[a + 4], la[2] - d[a + 2] - d[a + 5]]);
      out.quad(at(a), at(s[1]), lc, la, n, SEAL_IN);
    });
    // The black cloth ends where the wall behind the seats folds forward onto the sides (FOLD): none of it behind that edge, and none in the storage behind the wall
    var cloth = new Builder();
    clipTris(subdivide(out, function (v, k) { return Math.abs(v[0] - FOLD(v[1])) < 0.25 * k && v[1] > -1.2 && v[1] < 1.7; }, 3), function (x, y) { return Math.max(x - FOLD(y), Math.min(x + 0.72, Math.max(y - lerp(1.654, 1.618, clamp((x + 0.6) / 0.2, 0, 1)), -1.08 - y))); }, 0, 1e9, cloth);
    var bare = new Builder();
    clipTris(subdivide(cloth, function (v, k) { return v[0] > 2.2 && v[0] < 3.55 && Math.abs(offGlass(v[0], v[1]) - 0.062) < 0.22 * k; }, 3), function (x, y) { var g = offGlass(x, y), f = x + 0.76 * g; return x < 1.9 ? 1 : Math.max(Math.min(g - 0.062, Math.max(WIN_SHAPE(x, y) + 0.05, 0.17 - y)), 2.432 + 0.015 * ease01((g - 0.085) / 0.02) - f, f - 3.322); }, 0, 1e9, bare);
    return bare;
  }
  // The edge of the windshield's glass up the side, straight on down under the hood where the glass itself turns forward: [its height, how steep] at x; and how far below and behind it a place on the side is
  function post(x) { var a = Math.min(x, 3.27), g = (SHIELD(a + 0.01) - SHIELD(a - 0.01)) / 0.02; return [SHIELD(a) + g * (x - a), g]; }
  function offGlass(x, y) { if (x < 1.9 || x > 4.6) return 1; var q = post(x); return (q[0] - y) / Math.sqrt(1 + q[1] * q[1]); }
  // Trim a mesh to what's inside the body's skin (the cabin is drawn from outside too now, seen
  // through the glass, so nothing of it may poke out).
  function insideBody(src) {
    var F = BODY_F, X = ALPHA_BODY.x, out = new Builder();
    clipTris(src, function (x, y, z) {
      if (x <= X[0] || x >= X[X.length - 1]) return -1;
      var g = x > 2.3 && x < 3.45 && y > 0.05 ? offGlass(x, y) : 1, d = 1 - Math.pow(F.how(x, y, z), F.at(x).sq) - (g > -0.045 && g < 0.019 ? 0.0004 : 0.04);      // (the leather strip beside the windshield goes right up to the glass)
      return y > 1.3 && x < GLASS_X ? Math.min(d, NECK.top(x, z) - 0.015 - y) : d;      // (under the wing the skin is lower than that)
    }, 0, 1e9, out);
    return out;
  }
  var DOOR_OPEN = 84;          // degrees the door swings up (from the user's photo from the front; there it lies right under the wing, on its pin. It would stop at the wing too: doorParts)
  // The door is just the window in a narrow rounded rim (DOOR_SHAPE), not a piece of the fuselage; its two hinges are on its top edge, a little
  // below the wing. doorX(y): where its back and front edges are at the height y. HANDLE: the handle's shaft, through the glass low down;
  // CATCH: the little hole in the window that clicks onto the pin under the wing (all measured in the user's photo of the right side)
  var HANDLE = [1.83, -0.6], CATCH = [0.7, -0.34], HINGES = [[0.29, 0.53, 1.345], [1.585, 1.835, 1.378]];
  function doorX(y) {
    return [-1, 1].map(function (sd) { var a = 1.35, c = 1.35 + sd * 2.2, k, m; for (k = 0; k < 24; k++) { m = (a + c) / 2; if (DOOR_SHAPE(m, y) > 0) a = m; else c = m; } return a; });
  }
  // The body's skin inside each door opening is kept apart (DOORWAY.L and .R), so it can be left
  // out while that door is open and you see into the cabin. The rest goes into dst.
  var DOORWAY = {};
  // The skin is cut exactly along the door's edge (so an open doorway has a clean edge).
  function splitDoorways(src, dst) {
    var L = new Builder(), R = new Builder(), cut = new Builder(), d, N = 33;
    var edge = new Builder();
    clipTris(src, doorF, -1e9, -0.008, dst);
    clipTris(src, doorF, 0.05, 1e9, cut);
    clipTris(src, doorF, -0.004, 0.05, edge); recolor(edge, hex("#1b1d20")); for (var e = 0; e < edge.d.length; e += 11) for (var c = 0; c < 3; c++) edge.d[e + c] += 0.002 * edge.d[e + 3 + c];      // (dark in the thin gap round the door and behind its edge)
    var rest = new Builder(); clipTris(src, doorF, -0.008, -0.004, rest);      // (the skin right beside the gap: on this piece too, as it always was cut there, but in its own paint)
    d = cut.d = cut.d.concat(edge.d, rest.d);
    for (var i = 0; i < d.length; i += N) {
      var out = d[i + 2] + d[i + 13] + d[i + 24] > 0 ? R : L;
      for (var k = 0; k < N; k++) out.d.push(d[i + k]);
    }
    DOORWAY.L = L; DOORWAY.R = R;
  }
  // How far inside a door opening a point of the skin is (feet; below 0 is outside it).
  function doorF(x, y, z) { return x < -0.8 || x > 3.6 || y < -1.4 || y > 1.6 ? -1 : DOOR_SHAPE(x, y); }
  // The white frame round each door opening (from the user's photos with the door open and from inside), one piece all the way round: a bead along the skin's edge, a shallow channel, a flat
  // ledge the door's rim lies on, a rounded shoulder, and from there a band that slants in to a sharp inner edge, a thin groove along it. Behind that edge the black cloth begins (at the
  // sill the floor's paint), and the closed door's rubber comes right up to it: from inside only a thin light line shows between the two.
  // JAMB(o), o = a point of the window's outline: where the channel ends and where the shoulder is (feet inside the outline, below 0 = outside it), how deep in from the skin the shoulder
  // lies, how deep the band's inner edge, and how far that edge stands inside the outline
  var JAMB = (function () {
    var TOP = [-0.047, -0.03, 0.008, 0.048, 0.012], BACK = [-0.06, -0.03, 0.012, 0.067, 0.0135], SILL = [-0.074, -0.004, 0.0095, 0.058, 0.017], FRONT = [-0.074, -0.045, 0.009, 0.05, -0.0115];
    return function (o) {
      var x = o[0], y = o[1], fr = ease01((x - lerp(2.72, 1.95, clamp((y + 0.75) / 1.95, 0, 1))) / 0.25) * ease01((y + 0.95) / 0.5), t = ease01((y - 0.45) / 0.75), r = x < 1.2 ? ease01((y + 0.95) / 0.45) : 0;
      return TOP.map(function (q, i) { return lerp(lerp(lerp(SILL[i], BACK[i], r), FRONT[i], fr), q, t); });
    };
  })();
  // Beside the slanted front edge, from the storages' floor up to where the black cloth begins under the wing (1), the black behind the frame is only a narrow strip; everywhere else (0) it's the cloth itself
  function TRIM(o) { return ease01((o[0] - lerp(2.72, 1.95, clamp((o[1] + 0.75) / 1.95, 0, 1))) / 0.25) * ease01((o[1] + 0.33) / 0.05) * (1 - ease01((o[1] - 1.19) / 0.022)); }
  // Its rows from the skin's edge in: how far inside the outline and how deep in from the skin, at the point o
  var EDGE = 1;                                   // (how broad the bevel along the band's inner edge is: 1 = the right door's; the left one's is a hair, see doorFrame)
  var FRAME = (function () {
    function to(k, dg, dd) { return function (o) { var J = JAMB(o); return [lerp(J[1] + 0.006, J[4], k) + dg * (k < 1 ? 1 : EDGE), lerp(J[2] + 0.0012, J[3], k) + dd * (k < 1 ? 1 : EDGE)]; }; }
    function on(i, dg, d) { return function (o) { var J = JAMB(o); return [J[i] + dg, d === undefined ? J[2] : d]; }; }      // (from the channel's end or from the shoulder)
    return [[-0.0955, 0.0004], [-0.0925, 0.0012], [-0.0895, 0.0012], [-0.0865, 0.0022], [-0.0845, 0.006], [-0.083, 0.0105], [-0.0795, 0.0122], on(0, -0.004, 0.0122), on(0, 0.001, 0.0095), on(0, 0.005, 0.0085), on(1, -0.006, 0.0085), on(1, 0, 0.0078), on(1, 0.0035), to(0, 0, 0),
      to(0.2, 0, 0), to(0.455, 0, 0), to(0.475, -0.0016, 0.0012), to(0.495, 0, 0), to(0.7, 0, 0), to(0.96, 0, 0), to(1, 0, 0), to(1, -0.0015, 0.0025)];
  })(), FRAME_IN = [[-0.0015, 1], [-0.006, 1.1], [-0.014, 1.15], [-0.03, 1.15], [-0.06, 1.0], [-0.1, 0.74], [-0.125, 0.45], [-0.165, 0]].map(function (q, i) {      // (from the band's edge back to the lining: q[1] = 1 the edge's depth, 0 the lining's)
    return function (o) {
      var J = JAMB(o), g = i < 5 ? J[4] + q[0] * (i ? 1 : EDGE) : q[0], d = lerp(0.056, J[3] + (i < 4 ? 0.0025 * (i ? 1 : EDGE) : 0.004), i < 4 ? 1 : q[1]) + (i && i < 4 ? (q[1] - 1) * 0.03 : 0), k = i < 3 ? 0 : TRIM(o);
      return k ? [lerp(g, [-0.057, -0.0615, -0.0635, -0.0635, -0.0635][i - 3], k), lerp(d, [0.0572, 0.0555, 0.046, 0.04, 0.036][i - 3], k)] : [g, d];
    };
  }), SLOTS = [[0.488, -0.45], [3.062, -0.445], [1.752, -1]];          // the half-round places cut out of the band, where the ends of the closed door's three rods go in
  // A strip round the door's window along such rows (fixed ones, or functions of the outline's point), M squares round, col(i) its color from row i on; face: 1 = its row k faces out of the
  // airplane, -1 = into the cabin
  function roundDoor(dst, Q, M, sd, col, face, k, slots) {
    var F = M * 24, O = WIN_SHAPE.edge(F, 0), I = WIN_SHAPE.edge(F, 0.05), T = new Builder(), J = [], L = [], j;
    var st = Math.hypot(O[1][0] - O[0][0], O[1][1] - O[0][1]), at = (slots || []).map(function (s) { for (var b = 0, q = 1; q < F; q++) if (Math.hypot(O[q][0] - s[0], O[q][1] - s[1]) < Math.hypot(O[b][0] - s[0], O[b][1] - s[1])) b = q; return O[b]; });
    for (j = 0; j < F; j++) {
      var t = 1; at.forEach(function (s) { t = Math.min(t, Math.hypot(O[j][0] - s[0], O[j][1] - s[1])); });
      if (j % 24 && t > 0.027 + st) continue;
      J.push(j); L.push(t < 0.027 ? 0.0165 - 0.85 * (t < 0.0195 ? Math.sqrt(0.000441 - t * t) : 0.0078 * Math.pow((0.027 - t) / 0.0075, 1.5)) : 1);
    }
    var R = Q.map(function (q) { return J.map(function (j) { return typeof q === "function" ? q(O[j]) : q; }); });
    function go(side) { T.d = []; turned(T, Q.length - 1, J.length, function (u, v, i, j) { j %= J.length; var o = O[J[j]], e = I[J[j]], q = R[i][j], w = Math.min(q[0], L[j]) / 0.05; return sideAt(lerp(o[0], e[0], w), lerp(o[1], e[1], w), sd, -q[1]).p; }, col, side); }
    go(1); var a = k * J.length * 6 * 11, n = BODY_F.normal([T.d[a], T.d[a + 1], T.d[a + 2]]);
    if ((T.d[a + 3] * n[0] + T.d[a + 4] * n[1] + T.d[a + 5] * n[2]) * face < 0) go(-1);
    dst.d = dst.d.concat(T.d); return T;
  }
  function doorFrame(b, lin, sd) {
    var M = 220, W = hex("#f4f6f8"), T = new Builder(), CL = liningCol(1), FL = hex("#a6adb5"); EDGE = sd < 0 ? 0.42 : 1;
    var BE = hex("#e9e2cd"), GV = hex("#c3c5c9"), i0 = b.d.length;
    roundDoor(b, FRAME, M, sd, function (i) { return i < 5 ? BE : i < 8 ? hex("#d9dde2") : i === 15 || i === 16 ? GV : W; }, 1, 10, SLOTS);
    (function () {
      var n = FRAME.length - 1, per = (b.d.length - i0) / 11 / n, v, k, e, x, y, f;                      // (corners in each strip from one row to the next)
      for (v = Math.round(per * (n - 2)); v < per * n; v++) {
        k = i0 + v * 11; e = v % 6; if (v < per * (n - 1) && (e === 0 || e === 3 || e === 5)) continue; x = b.d[k]; y = b.d[k + 1];
        f = 1 - ease01((x - lerp(2.72, 1.95, clamp((y + 0.75) / 1.95, 0, 1))) / 0.25) * lerp(sd < 0 ? 0.5 : 0.24, sd < 0 ? 0.6 : 0.45, ease01((y + 0.45) / 0.35)); b.d[k + 6] *= f; b.d[k + 7] *= f; b.d[k + 8] *= f;
      }
    })();
    for (var i = i0, t; i < b.d.length; i += 11) if (b.d[i + 6] === BE[0] && b.d[i + 8] === BE[2]) { t = mix3(W, BE, ease01((b.d[i + 1] - 0.9) / 0.25)); b.d[i + 6] = t[0]; b.d[i + 7] = t[1]; b.d[i + 8] = t[2]; }      // (that edge is creamy along the top only)
    roundDoor(T, FRAME_IN, M, sd, function () { return CL; }, -1, 3, SLOTS);
    [[-9, -0.0095, FL], [-0.0095, 0.0095, hex("#22252a")], [0.0095, 9, CL]].forEach(function (q) { var P = new Builder(); clipTris(T, function (x, y) { return y - PAINT_Y(x); }, q[0], q[1], P); recolor(P, q[2]); lin.d = lin.d.concat(P.d); });      // (cloth down to the paint's edge)
  }
  var DOOR = {}, DOOR_PIN = {};
  function doorParts(sd) { return DOOR[sd] || (DOOR[sd] = makeDoor(sd)); }
  function makeDoor(sd) {
    var NU = 56, NV = 40;
    function on(x, y, out) { return sideAt(x, y, sd, out); }
    var W = hex("#f4f6f8"), G = hex("#24323f"), GS = hex("#6f8aa3"), BL = hex(PAINT_BLUE), MET = hex("#d5d9de"), K = hex("#1a1a1a");
    function xy(t, q) {         // t: back (0) to front (1), q: bottom (0) to top (1) -> [x, y]
      var y = lerp(-1.15, 1.45, q), e = doorX(clamp(y, -0.92, 1.16));
      return [lerp(e[0] - 0.16, e[1] + 0.16, t), y];
    }
    var b = new Builder(), gridB = new Builder(), P = [];
    for (var i = 0; i <= NU; i++) {
      P.push([]);
      for (var j = 0; j <= NV; j++) { var q = xy(i / NU, j / NV); P[i].push({ s: on(q[0], q[1], 0.006) }); }
    }
    for (i = 0; i < NU; i++) for (j = 0; j < NV; j++) {
      var A = P[i][j], B2 = P[i + 1][j], C = P[i + 1][j + 1], E = P[i][j + 1];
      [A, B2, C, A, C, E].forEach(function (q) { gridB.v(q.s.p, q.s.n, W); });      // (smooth from square to square: no facets, and no gaps in its lining)
    }
    var cutB = new Builder();
    clipTris(gridB, doorF, 0, 1e9, cutB);                              // the door's own outline
    var painted = paintSkin(cutB, W, BL, 1);
    b.d = b.d.concat(painted.frame.d);
    // Its rim: a narrow white lip, rounded over from the window's black edge out to the gap, then in to its dark rubber edge.
    // RP: how far out from the window's edge, how high it stands there, and which way it faces (degrees: 0 = like the skin, + = outward)
    (function () {
      var RP = [[0, 0.004, -52], [0.007, 0.012, -40], [0.02, 0.018, -20], [0.04, 0.0205, 0], [0.057, 0.0188, 16], [0.07, 0.0145, 34], [0.0765, 0.0095, 60], [0.0782, 0.0068, 85], [0.0784, -0.004, 90], [0.081, -0.008, 90]],      // (its outer edge stands a little out from the skin, black below)
        M = 480, L = RP.map(function (q) { return WIN_SHAPE.edge(M, -q[0]); }), R = [], i, j;
      for (i = 0; i < M; i++) {
        var a = on(L[0][i][0], L[0][i][1], 0), c = on(L[7][i][0], L[7][i][1], 0), o = vsub(c.p, a.p), k = o[0] * a.n[0] + o[1] * a.n[1] + o[2] * a.n[2]; o = norm3(addScaled(o, a.n, -k));
        R.push(RP.map(function (q, j) { var S = on(L[j][i][0], L[j][i][1], q[1]), t = q[2] * D2R; return { p: S.p, n: norm3([0, 1, 2].map(function (m) { return S.n[m] * Math.cos(t) + o[m] * Math.sin(t); })), c: j < 7 ? W : hex("#101113") }; }));
      }
      for (i = 0; i < M; i++) for (j = 0; j < RP.length - 1; j++) {
        var A = R[i][j], B3 = R[(i + 1) % M][j], C3 = R[(i + 1) % M][j + 1], E3 = R[i][j + 1];
        [A, B3, C3, A, C3, E3].forEach(function (q) { b.v(q.p, q.n, q.c); });
      }
    })();
    // the small black screws that hold its window, in the black border
    WIN_SHAPE.edge(22, WIN_SEAL / 2).forEach(function (q) { var S = on(q[0], q[1], 0.008); screwHead(b, S.p, S.n, 0.017, 0.007, hex("#2c3136"), K); lathe(b, addScaled(S.p, S.n, 0.0066), addScaled(S.p, S.n, 0.0078), [[0, 0.0086], [1, 0.0082], [1, 0.0056], [0, 0.0052]], hex("#a8adb1"), 12); });      // (a bright steel ring round the socket)
    // The round air vent in the left door's window (from the video and a photo of sister airplanes): clear plastic, so all you see of it is the light on its edges. A round
    // flange held by four small steel screws, the hole in it with a thin edge, one narrow bar up and down across that with a screw in its middle, and inside a black knob
    // on a short stem to turn it by
    if (sd < 0) (function () {
      var c = on(1.88, 0.83, 0.0095), n = c.n, up = norm3(vsub(on(1.845, 0.93, 0.0095).p, c.p)), side = norm3(cross3(n, up)), EG = hex("#aab4bb"), ST = hex("#b4b9bd"), SK = hex("#2b2e32"), k;
      function at(x, y, o) { return addScaled(addScaled(addScaled(c.p, side, x), up, y), n, o || 0); }
      function hoop(R, w, h, col, light) {      // a thin edge standing on the glass, with a soft top (light: how bright round it, from below to above)
        var N = 60, Q = [[-1, 0, -0.75], [-0.35, 1, -0.3], [0.35, 1, 0.3], [1, 0, 0.75]].map(function (q) { return [R + q[0] * w / 2, q[1] * h, q[2]]; }), i, j;
        for (i = 0; i < N; i++) for (j = 0; j < 3; j++) [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]].forEach(function (e) {
          var a = e[0] / N * Math.PI * 2, q = Q[e[1]], x = Math.sin(a), y = Math.cos(a); b.v(at(x * q[0], y * q[0], q[1]), norm3([0, 1, 2].map(function (m) { return n[m] + (side[m] * x + up[m] * y) * q[2]; })), shade(col, light ? lerp(0.62, 1.12, 0.5 + 0.5 * Math.cos(a - 0.7)) : 1));
        });
      }
      hoop(0.136, 0.0036, 0.005, EG, true); hoop(0.096, 0.0044, 0.0065, EG, true);
      [-0.0145, 0.0145].forEach(function (x) { b.quad(at(x - 0.0013, -0.0945, 0.004), at(x + 0.0013, -0.0945, 0.004), at(x + 0.0013, 0.0945, 0.004), at(x - 0.0013, 0.0945, 0.004), n, shade(EG, x < 0 ? 0.75 : 0.95)); });
      for (k = 0; k < 4; k++) screwHead(b, at(0.1165 * Math.sin(k * Math.PI / 2), 0.1165 * Math.cos(k * Math.PI / 2), 0.0005), n, 0.0098, 0.005, ST, SK);
      screwHead(b, at(0, 0, 0.003), n, 0.0085, 0.005, ST, SK);
      lathe(b, at(0, 0, -0.012), at(0, 0, -0.036), [[0, 0.0065], [1, 0.0065]], hex("#7d858b"), 12);
      lathe(b, at(0, 0, -0.034), at(0, 0, -0.062), [[0, 0.001], [0, 0.0155], [0.12, 0.018], [0.85, 0.018], [1, 0.0155], [1, 0.001]], hex("#17181a"), 20);
    })();
    // The two hinges on the top edge, three slim knuckles each, and a steel pin through them. The front one's pin is a piece of its own: it can slide out
    // (door state H, for the bonus about the pins), pin.v: how far
    function hingeAt(q, t) { return on(lerp(q[0], q[1], t), q[2], 0.012).p; }
    var top0 = hingeAt(HINGES[0], 0.5), top1 = hingeAt(HINGES[1], 0.5);
    var pinB = new Builder(), pinV = null;
    HINGES.forEach(function (q, n) {
      [[0, 0.323], [0.34, 0.66], [0.677, 1]].forEach(function (t) {
        lathe(b, hingeAt(q, t[0]), hingeAt(q, t[1]), [[0, 0.0088], [0, 0.0148], [0.02, 0.0163], [0.05, 0.0168], [0.95, 0.0168], [0.98, 0.0163], [1, 0.0148], [1, 0.0088]], function (p, k) { return hex(k < 1 || k > 6 ? "#7d848b" : k < 2 || k > 5 ? "#a3a9b0" : "#b9bfc5"); }, 28);
      });
      var a = hingeAt(q, -0.022), e = hingeAt(q, 1.022), d = norm3(vsub(a, e)), L = vlen(vsub(a, e));
      lathe(n ? pinB : b, a, e, [[0, 0.0005], [0, 0.0052], [0.006, 0.0071], [0.016, 0.0079], [0.984, 0.0079], [0.994, 0.0071], [1, 0.0052], [1, 0.0005]], function (p, k) { return hex(k < 2 || k > 5 ? "#a9b0b7" : "#7d858d"); }, 24);
      if (n) pinV = [d[0] * 0.5 * L, d[1] * 0.5 * L, d[2] * 0.5 * L];
    });
    // The handle: a flat chrome paddle on a short shaft through the glass, built flat (locked; its front end a little higher), turning about
    // the window's outward direction; under it a round lock, and on the rim below which way it turns
    var hp = on(HANDLE[0], HANDLE[1], 0.008), hb = new Builder(), mk = new Builder();
    (function () {
      var n = hp.n, ax = norm3([1 - n[0] * n[0], -n[0] * n[1], -n[0] * n[2]]), up = cross3(n, ax), T = 5 * D2R, i0;
      // (polished metal: light where it faces the sky, dark toward the horizon, half light toward the ground)
      function polish(m, from) { for (var i = from; i < m.d.length; i += 11) { var y = m.d[i + 4], c = mix3(mix3(hex("#9aa1a8"), hex("#6b727a"), ease01((y + 0.75) / 0.6)), hex("#f4f6f8"), ease01((y + 0.12) / 0.5)); m.d[i + 6] = c[0]; m.d[i + 7] = c[1]; m.d[i + 8] = c[2]; } }
      if (up[1] < 0) up = [-up[0], -up[1], -up[2]];
      function at(s, w, o) { return [0, 1, 2].map(function (i) { return hp.p[i] + ax[i] * (s * Math.cos(T) - w * Math.sin(T)) + up[i] * (s * Math.sin(T) + w * Math.cos(T)) + n[i] * o; }); }
      lathe(hb, at(0, 0, -0.004), at(0, 0, 0.012), [[0, 0.05], [0.6, 0.05], [1, 0.044], [1, 0.001]], K, 28);
      i0 = hb.d.length; lathe(hb, at(0, 0, 0.01), at(0, 0, 0.055), [[0, 0.036], [0.35, 0.034], [0.6, 0.024], [1, 0.024]], MET, 24); polish(hb, i0);
      hb.surf(28, 20, function (u, v) {
        var t = Math.sin((2 * u - 1) * Math.PI / 2), a = v * Math.PI * 2, e = Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(t), 7))), c = Math.cos(a), q = Math.sin(a);
        return at(t * 0.148, 0.027 * Math.max(e, 0.02) * sgnPow(c, 0.6), 0.058 - 0.02 * Math.pow(Math.abs(t), 4) + 0.008 * Math.max(e, 0.02) * sgnPow(q, 0.6));
      }, function (p, u, v) {                                              // its ends and its upper edge catch the light, its middle shows the dark ground
        var c = Math.cos(v * Math.PI * 2), t = Math.sin(Math.abs(2 * u - 1) * Math.PI / 2); return mix3(mix3(hex("#747b83"), hex("#f0f3f5"), ease01((t - 0.3) / 0.45)), c > 0 ? hex("#f6f8f9") : hex("#8d949b"), ease01((Math.abs(c) - 0.55) / 0.35));
      });
      var L = on(HANDLE[0] - 0.005, HANDLE[1] - 0.21, 0.006), sl = cross3(L.n, [1, 0, 0]);
      i0 = b.d.length; lathe(b, L.p, addScaled(L.p, L.n, 0.02), [[0, 0.04], [0.55, 0.04], [0.9, 0.034], [1, 0.03], [1, 0.001]], MET, 28); polish(b, i0);
      bar(b, addScaled(addScaled(L.p, L.n, 0.0205), sl, -0.017), addScaled(addScaled(L.p, L.n, 0.0205), sl, 0.017), 0.007, 0.002, K, L.n);
      (function () {                             // its back, inside: a flange and a nut
        var IN = [-L.n[0], -L.n[1], -L.n[2]], c = addScaled(L.p, IN, 0.01), e = addScaled(L.p, IN, 0.036);
        lathe(b, L.p, c, [[0, 0.036], [1, 0.036], [1, 0.0005]], hex("#8e959c"), 28); lathe(b, c, e, [[0, 0.024], [0.85, 0.024], [1, 0.02], [1, 0.0005]], MET, 6);
      })();
      // The sticker on the rim (the handbook's; the right door's order is from the user's photo): closed is toward the tail on both sides
      sticker(mk, 8, 4, function (a, c) {
        var x = HANDLE[0] - 0.05 + (sd > 0 ? a - 0.5 : 0.5 - a) * 0.285, lo = -1.2, hi = -0.8, k, d = lerp(0.0135, 0.0665, c); for (k = 0; k < 20; k++) { var m = (lo + hi) / 2; if (WIN_SHAPE(x, m) > -d) hi = m; else lo = m; }
        return on(x, hi, [0.017, 0.0204, 0.022, 0.0205, 0.0151][Math.round(c * 4)]);
      }, [1546 / 2048, (sd > 0 ? 268 : 384) / 512, 492 / 2048, 94 / 512]);
    })();
    // The three rods that lock it: from under the handle out through the rubber in the middle of each slot in the frame (SLOTS). j: where that is on the window's outline (of EN places,
    // ES feet each), at(g): the rod's axis g feet inside the outline
    var EN = 2400, EO = WIN_SHAPE.edge(EN, 0), EI = WIN_SHAPE.edge(EN, 0.05), ES = EO.reduce(function (n, p, i) { var q = EO[(i + 1) % EN]; return n + Math.hypot(q[0] - p[0], q[1] - p[1]); }, 0) / EN;
    function round(j, g) { var k = Math.floor(j), h = j - k, a = (k % EN + EN) % EN, c = (a + 1) % EN; return [0, 1].map(function (m) { return lerp(lerp(EO[a][m], EO[c][m], h), lerp(EI[a][m], EI[c][m], h), g / 0.05); }); }
    var RODS = [[HANDLE[0] + 0.07, -0.625], [HANDLE[0] - 0.05, HANDLE[1] - 0.05], [1.765, HANDLE[1] - 0.05]].map(function (f, i) {
      var c = SLOTS[[1, 0, 2][i]], j = 0, k; for (k = 1; k < EN; k++) if (Math.hypot(EO[k][0] - c[0], EO[k][1] - c[1]) < Math.hypot(EO[j][0] - c[0], EO[j][1] - c[1])) j = k;
      var o = EO[j], l = Math.hypot(f[0] - o[0], f[1] - o[1]), r = [(f[0] - o[0]) / l, (f[1] - o[1]) / l], a = EO[(j + EN - 1) % EN], e = EO[(j + 1) % EN], n = [(EI[j][0] - o[0]) / 0.05, (EI[j][1] - o[1]) / 0.05], T = [(e[0] - a[0]) / (2 * ES), (e[1] - a[1]) / (2 * ES)], q = r[0] * n[0] + r[1] * n[1];
      // (from the hood on its end is level, the one at the sill upright. in: how far along the outline that is at g feet inside it)
      var h = [o[0] + r[0] * 0.062 / q, o[1] + r[1] * 0.062 / q], m = i < 2 ? [r[0] < 0 ? -1 : 1, 0] : r, w = m[0] * n[0] + m[1] * n[1], z = [h[0] - m[0] * 0.062 / w, h[1] - m[1] * 0.062 / w];
      return { from: f, j: j + ((z[0] - o[0]) * T[0] + (z[1] - o[1]) * T[1]) / ES, lean: (m[0] * T[0] + m[1] * T[1]) / w, at: function (g) { return [o[0] + r[0] * g / q, o[1] + r[1] * g / q]; }, pin: function (g) { return [z[0] + m[0] * g / w, z[1] + m[1] * g / w]; } };
    });
    // Inside: a black grab bar on a small black plate, on the same shaft as the paddle outside.
    // (Its place, its three rods and how it sits are from the handbook and pictures of the sister airplanes; the colour is a
    // guess.) Locked, its front end is a little higher than level; open, it stands nearly upright, its front end down
    (function () {
      var n = hp.n, ax = norm3([1 - n[0] * n[0], -n[0] * n[1], -n[0] * n[2]]), up = cross3(n, ax), T = 8 * D2R, BK = hex("#202226"), IN = [-n[0], -n[1], -n[2]];
      if (up[1] < 0) up = [-up[0], -up[1], -up[2]];
      function at(s, w, o) { return [0, 1, 2].map(function (i) { return hp.p[i] + ax[i] * (s * Math.cos(T) - w * Math.sin(T)) + up[i] * (s * Math.sin(T) + w * Math.cos(T)) - n[i] * o; }); }
      var PT = roundPoly([[-0.19, 0.03], [0.19, 0.03], [0.06, -0.135], [-0.06, -0.135]], 0.035), M0 = at(0, -0.035, 0.128);
      PT.forEach(function (p, i) {
        var q = PT[(i + 1) % PT.length], a = at(p[0], p[1], 0.128), c = at(q[0], q[1], 0.128), e = at(q[0], q[1], 0.112), g = at(p[0], p[1], 0.112);
        hb.tri(M0, a, c, BK, IN); hb.quad(a, c, e, g, norm3(vsub(vlerp(a, c, 0.5), at(0, -0.035, 0.128))), hex("#3a3d42"));
      });
      lathe(hb, at(0, 0, 0.02), at(0, 0, 0.128), [[0, 0.016], [1, 0.016]], MET, 14);
      lathe(hb, at(0, 0, 0.126), at(0, 0, 0.146), [[0, 0.03], [0.8, 0.03], [1, 0.022], [1, 0.001]], MET, 6);
      [-0.13, 0.13].forEach(function (s) { lathe(hb, at(s, 0.045, 0.12), at(s, 0.045, 0.16), [[0, 0.014], [1, 0.014]], MET, 10); });
      lathe(hb, at(-0.215, 0.045, 0.18), at(0.215, 0.045, 0.18), [[0, 0.001], [0.01, 0.014], [0.04, 0.027], [0.1, 0.034], [0.5, 0.036], [0.9, 0.034], [0.96, 0.027], [0.99, 0.014], [1, 0.001]], hex("#33363b"));
      RODS.forEach(function (r) { var R = [], q = r.at(0.053), k; for (k = 0; k <= 16; k++) R.push(on(lerp(r.from[0], q[0], k / 16), lerp(r.from[1], q[1], k / 16), -0.075).p); tube(b, R, 0.0133, hex("#1b1d20"), 12); });
      lathe(b, at(0, 0, 0.066), at(0, 0, 0.088), [[0, 0.001], [0, 0.09], [0.15, 0.094], [0.85, 0.094], [1, 0.09], [1, 0.001]], hex("#2b2e33"), 32);
    })();
    var H = { p: top0, axis: norm3(vsub(top1, top0)) };
    if (H.axis[0] < 0) H.axis = [-H.axis[0], -H.axis[1], -H.axis[2]];
    // Which way is "up and out": try both and keep the one that lifts the door's bottom outward.
    // The little hole in the window with a chrome ring round it: the open door clicks onto its pin there. Inside it's the end of a small chrome knob
    var hole = on(CATCH[0], CATCH[1], 0.008);
    (function () {
      var e1 = norm3(cross3(hole.n, [0, 1, 0])), e2 = cross3(hole.n, e1), n = hole.n;
      b.surf(24, 8, function (u, v) {
        var a = u * Math.PI * 2, q = v * Math.PI * 2, m = 0.028 + 0.011 * Math.cos(q);
        return addScaled(addScaled(addScaled(hole.p, e1, m * Math.cos(a)), e2, m * Math.sin(a)), n, 0.011 * Math.sin(q));
      }, MET);
      disc(b, addScaled(hole.p, n, 0.001), n, 0.024, hex("#0d0e0f"));
      lathe(b, addScaled(hole.p, n, -0.012), addScaled(hole.p, n, -0.056), [[0, 0.036], [0.12, 0.036], [0.2, 0.029], [0.82, 0.029], [0.95, 0.025], [1, 0.019], [1, 0.012], [1.08, 0.011], [1.12, 0.007], [1.12, 0.0005]], function (p, k) { return k > 5 ? MET : hex("#1d1f22"); }, 22);
    })();
    var bot = P[NU >> 1][0].s.p, sign = 1, best = -1e9;
    [1, -1].forEach(function (sg) {
      var m = hingeTurn(H, sg * 60), q = [m[0] * bot[0] + m[4] * bot[1] + m[8] * bot[2] + m[12], m[1] * bot[0] + m[5] * bot[1] + m[9] * bot[2] + m[13],
        m[2] * bot[0] + m[6] * bot[1] + m[10] * bot[2] + m[14]];
      var score = q[1] + sd * q[2];
      if (score > best) { best = score; sign = sg; }
    });
    // How far it opens: up until it meets the underside of the wing (where it clips on), no
    // further. (Only what's well away from the hinges counts: right by them it tucks up into the
    // wing root.)
    var open = 30, vs = [], all = b.d.concat(painted.glass.d);
    for (var vj = 0; vj < all.length; vj += 11) {
      var rv = vsub([all[vj], all[vj + 1], all[vj + 2]], H.p), cr = cross3(rv, H.axis);
      if (Math.hypot(cr[0], cr[1], cr[2]) > 0.7) vs.push(all[vj], all[vj + 1], all[vj + 2]);
    }
    function wingUnderAt(x, z) {
      var as = Math.abs(z), c = AW.c(as), xa = (AW.le(as) - x) / c;
      if (xa < -0.05 || xa > 1) return 1e9;
      xa = Math.max(0, xa);
      return AW.y0 + AW.rise * as - foilThick(xa) * AW.tt * c + 0.03 * c * 4 * xa * (1 - xa) * AW.camber - rootLow(xa, as);
    }
    for (var ang = 30; ang <= DOOR_OPEN; ang++) {
      var mt = hingeTurn(H, sign * ang), hit = false;
      for (var vi = 0; vi < vs.length && !hit; vi += 3) {
        var X0 = vs[vi], Y0 = vs[vi + 1], Z0 = vs[vi + 2],
          X1 = mt[0] * X0 + mt[4] * Y0 + mt[8] * Z0 + mt[12], Y1 = mt[1] * X0 + mt[5] * Y0 + mt[9] * Z0 + mt[13],
          Z1 = mt[2] * X0 + mt[6] * Y0 + mt[10] * Z0 + mt[14];
        if (Y1 > wingUnderAt(X1, Z1) - 0.008) hit = true;
      }
      if (hit) break;
      open = ang;
    }
    // Its inside: the black rim, then the wide black rubber that lies over the window's border (from the user's photos). Beside the frame's inner edge (however deep that is there) a low
    // edge that catches the light, most of all low down in front; then a groove, a smooth fat round with faint fine ribs along it, and down to the window. SEAL: how far its surface lies
    // below the frame's edge, k = 0 there to 1 at the window; SEALC: its color
    var lin0 = new Builder(), SEAL = smoothCurve([0, 0.04, 0.1, 0.17, 0.23, 0.3, 0.38, 0.48, 0.58, 0.68, 0.78, 0.88, 0.95, 1], [0.004, 0.0055, 0.0085, 0.0105, 0.0095, 0.004, -0.0005, -0.0035, -0.0035, -0.0005, 0.0045, 0.0105, 0.0145, 0.0175]),
      SK = [0, 0.1, 0.2, 0.27, 0.34, 0.42, 0.52, 0.62, 0.72, 0.82, 0.93, 1], SEALC = ["#212427", "#1a1c1f", "#141618", "#1a1c1f", "#282b2e", "#393c3f", "#424548", "#3c3f42", "#2d3033", "#1d2022", "#1b1d20", "#131416"].map(hex);
    function sealC(k, f) { var i = 0; k = clamp(k, 0, 1); while (i < SK.length - 2 && k > SK[i + 1]) i++; var c = mix3(SEALC[i], SEALC[i + 1], (k - SK[i]) / (SK[i + 1] - SK[i])); f = f || 1; return [c[0] * f, c[1] * f, c[2] * f]; }
    function sealD(o, k) { return Math.max(0.0215 + 0.002 * (1 - k), JAMB(o)[3] - SEAL(k) + (sd < 0 ? 0.0046 * (1 - ease01(k / 0.07)) : 0)); }
    (function () {
      var K = [0, 0.02, 0.05, 0.085, 0.12, 0.155, 0.19, 0.225, 0.26], i, N0 = K.length, RQ = [function (o) { return [JAMB(o)[4] + 0.002, 0.0095]; }], RC = [hex("#141618")];
      for (i = 0; i < 21; i++) K.push(0.295 + 0.0325 * i); K.push(0.965, 1);
      function rib(i) { return i >= N0 && i < N0 + 21; }
      K.forEach(function (k, i) { RQ.push(function (o) { return [lerp(JAMB(o)[4] + 0.003, 0.139, k), sealD(o, k) + (rib(i) && i % 2 ? 0.0004 : 0)]; }); RC.push(sealC(i < K.length - 1 ? (k + K[i + 1]) / 2 : 1, rib(i) ? (i % 2 ? 1.05 : 0.95) : 1)); });
      [[0.146, 0.0212, "#1b1d20"], [0.148, 0.02, "#15171a"], [0.148, 0.006, "#111315"], [0.06, 0.005, "#0d0e10"]].forEach(function (q) { RQ.push([q[0], q[1]]); RC.push(hex(q[2])); });
      roundDoor(lin0, [[-0.081, 0.004], [-0.0805, 0.0075], [-0.068, 0.0078], [-0.064, 0.0092], [-0.06, 0.0078], [-0.03, 0.0078], [-0.012, 0.0078], [0.021, 0.0095]], 200, sd, function (i) { return hex(i === 2 || i === 3 ? "#34383c" : "#17191c"); }, -1, 4);      // (its rim, black inside)
      var i0 = lin0.d.length, per, v, e, k, x, y, w, c, LI = hex("#b4babd"), glow = smoothCurve([0, 0.05, 0.1, 0.15, 0.2, 0.3], [1, 0.74, 0.4, 0.13, 0, 0]);
      roundDoor(lin0, RQ, 200, sd, function (i) { return RC[i]; }, -1, 14); per = (lin0.d.length - i0) / 11 / (RQ.length - 1);
      for (v = per; v < 8 * per; v++) {                      // (the light along that edge; on the left one only a thin line of it shows from the seat)
        e = v % 6; k = K[Math.floor(v / per) - 1 + (e === 1 || e === 2 || e === 4 ? 1 : 0)]; i = i0 + v * 11; x = lin0.d[i]; y = lin0.d[i + 1];
        w = lerp(0.1, lerp(0.26, 1, ease01((-0.42 - y) / 0.36)), ease01((x - lerp(1, 2.5, ease01((y + 0.95) / 0.5))) / 0.7) * (1 - ease01((y - 0.5) / 0.6))); c = mix3(sealC(k), LI, w * (sd < 0 ? 0.14 * glow(3.2 * k) : 0.93 * glow(k))); lin0.d[i + 6] = c[0]; lin0.d[i + 7] = c[1]; lin0.d[i + 8] = c[2];
      }
    })();
    // The rubber's hood over each rod: a rounded hump that slopes up from the frame, round at its front, where the rod goes in at a hole. The rod's black end shows behind it, over the
    // body's black trim; the handle pulls it in until it's inside the hood (PULL: that as one matrix for all three, k = 1: all the way)
    var rd = new Builder(), ENDS = RODS.map(function (r) {
      var W = 0.053, IN = sideAt(r.pin(0.03)[0], r.pin(0.03)[1], sd, 0).n, g9 = JAMB(EO[Math.round(r.j) % EN])[4] + 0.003; IN = [-IN[0], -IN[1], -IN[2]];
      function up(x, g, v) { return Math.pow(1 - x * x, 1.4) * ease01((g - g9) / 0.05) * ease01((1 - v) / lerp(0.16, 0.6, x * x)); }
      function g(x, v) { return lerp(g9 - 0.0005, lerp(0.058, 0.084, x * x), v); }
      sheet(lin0, 30, 28, function (u, v) {
        var x = 2 * u - 1, q = g(x, v), j = r.j + (W * x + r.lean * q) / ES, o = round(j, 0), p = round(j, q), J = JAMB(o), h = up(x, q, v); return on(p[0], p[1], -lerp(sealD(o, clamp((q - J[4] - 0.003) / (0.136 - J[4]), 0, 1)) - 0.0012, 0.1085, h)).p;
      }, IN, function (p, u, v) { var x = 2 * u - 1, q = g(x, v), h = up(x, q, v); return mix3(sealC((q - g9) / (0.139 - g9)), hex("#3d4043"), ease01(h / 0.45)); });
      function P(q, d) { var a = r.pin(q); return on(a[0], a[1], -(d || 0.075)).p; }
      lathe(lin0, P(0.036), P(0.066), [[0, 0.0318], [0.3, 0.0334], [0.5, 0.0328], [0.66, 0.0306], [0.8, 0.0272], [0.91, 0.0226], [0.98, 0.0184], [1, 0.0164], [0.97, 0.0153], [0.5, 0.0149]], function (p, k) { return hex(["#3d4043", "#3d4043", "#393c3f", "#313437", "#2a2c2f", "#2d3033", "#3a3d40", "#1a1c1e", "#08090a", "#08090a"][k]); }, 34);
      disc(lin0, P(0.052), norm3(vsub(P(0.066), P(0.036))), 0.0152, hex("#08090a"), 24);
      var a = P(0.045), e = P(-0.092), n = norm3(vsub(e, a)), L = vlen(vsub(e, a)), w = (0.092 + g9 + 0.02) * L / 0.137;
      lathe(rd, a, e, [[0, 0.0129], [0.87, 0.0129], [0.895, 0.0118], [0.9, 0.0098], [0.985, 0.0098], [1, 0.0086], [1, 0.0005]], function (p, k) { return hex(k < 3 ? "#1b1d20" : "#25282b"); }, 18);
      return { p: vlerp(a, e, 0.75), v: [-n[0] * w, -n[1] * w, -n[2] * w] };
    });
    var PULL = (function () {
      var c = ENDS[2], e1 = vsub(ENDS[0].p, c.p), e2 = vsub(ENDS[1].p, c.p), v1 = vsub(ENDS[0].v, c.v), v2 = vsub(ENDS[1].v, c.v), n = cross3(e1, e2), d = dot3(n, n), b1 = cross3(e2, n), b2 = cross3(n, e1), m = [], i, k;
      for (k = 0; k < 3; k++) { for (i = 0; i < 3; i++) m.push((v1[i] * b1[k] + v2[i] * b2[k]) / d); m.push(0); }
      for (i = 0; i < 3; i++) m.push(c.v[i] - m[i] * c.p[0] - m[4 + i] * c.p[1] - m[8 + i] * c.p[2]); m.push(0); return m;
    })();
    bot = hole.p;                                      // (where the hole is once the door is open)
    var mo = hingeTurn(H, sign * open), pin = [mo[0] * bot[0] + mo[4] * bot[1] + mo[8] * bot[2] + mo[12],
      mo[1] * bot[0] + mo[5] * bot[1] + mo[9] * bot[2] + mo[13], mo[2] * bot[0] + mo[6] * bot[1] + mo[10] * bot[2] + mo[14]];
    return { b: b, hb: hb, mk: mk, pin1: pinB, pinV: pinV, g: painted.glass, lin: lin0, rd: rd, pull: PULL, H: H, HH: { p: hp.p, axis: sd > 0 ? [-hp.n[0], -hp.n[1], -hp.n[2]] : hp.n }, sign: sign, pin: pin, open: open };
  }
  function vlerp(a, c, t) { return [lerp(a[0], c[0], t), lerp(a[1], c[1], t), lerp(a[2], c[2], t)]; }
  function disc(b, p, n, r, col, m) {
    var e1 = norm3(cross3(n, Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), e2 = cross3(n, e1); m = m || 16;
    for (var k = 0; k < m; k++) {
      var a0 = k / m * Math.PI * 2, a1 = (k + 1) / m * Math.PI * 2;
      b.tri(p, addScaled(addScaled(p, e1, Math.cos(a0) * r), e2, Math.sin(a0) * r), addScaled(addScaled(p, e1, Math.cos(a1) * r), e2, Math.sin(a1) * r), col, n);
    }
  }

  // Like Builder.surf, for something that turns back in on itself (a rounded edge, a mouth): its light goes by one side all the way (side: 1 or -1),
  // not by what's outside. fn(u, v, row); col(row) is the color of the strip from that row to the next.
  // open: it doesn't close round (v goes from one edge to the other).
  function turned(b, nu, nv, fn, col, side, open) {
    var P = [], N = [], m = open ? nv + 1 : nv, i, j, k, c;
    for (i = 0; i <= nu; i++) { P.push([]); for (j = 0; j < m; j++) P[i].push(fn(i / nu, j / nv, i, j)); }
    for (i = 0; i <= nu; i++) {
      N.push([]);
      for (j = 0; j < m; j++) {
        var n = cross3(vsub(P[Math.min(nu, i + 1)][j], P[Math.max(0, i - 1)][j]), vsub(P[i][open ? Math.min(nv, j + 1) : (j + 1) % nv], P[i][open ? Math.max(0, j - 1) : (j + nv - 1) % nv]));
        N[i].push(vlen(n) < 1e-12 ? [1, 0, 0] : norm3([n[0] * side, n[1] * side, n[2] * side]));
      }
    }
    for (i = 0; i < nu; i++) for (j = 0, c = col(i); j < nv; j++) {
      k = open ? j + 1 : (j + 1) % nv;
      [[i, j], [i + 1, j], [i + 1, k], [i, j], [i + 1, k], [i, k]].forEach(function (q) { b.v(P[q[0]][q[1]], N[q[0]][q[1]], c); });
    }
  }

  // A point on the Alpha's skin: x along the body (feet, nose +), deg round it (0 = right side,
  // 90 = top, 180 = left side, 270 = bottom), `out` feet outside it (0.012 if not given),
  // with the outward direction there: { p, n }.
  function bodyRaw(x, deg) { return BODY_F.point(x, deg * Math.PI / 180); }
  function cross3(a, c) { return [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]]; }
  function dot3(a, c) { return a[0] * c[0] + a[1] * c[1] + a[2] * c[2]; }
  function addScaled(a, d, k) { return [a[0] + d[0] * k, a[1] + d[1] * k, a[2] + d[2] * k]; }
  function bodySkin(x, deg, out) {
    var p = bodyRaw(x, deg), n = BODY_F.normal(p);
    return { p: addScaled(p, n, out === undefined ? 0.012 : out), n: n };
  }

  /* --- The top behind the wing (from the user's photos of the real one): the wing's flat top runs
     on back over the cabin and down onto the spine as one smooth skin. Its side edge is a soft lip
     that starts at the flaperon's inner end, runs back and inward and melts into the body; under
     the lip the side is hollow, and flares out onto the body below.
     neckSkin(wingTop) works it out once, for the right side (the left one is its mirror image):
       at: the stations from the hinge line back, each { x, P: [z, y] points from the middle out and down }
       top(x, z): its height there. side(x, y): how far out it is at that height. --- */
  var NECK = null, NECK_XA = 0.8,
    neckFoot = smoothCurve([-2.85, -2.4, -2.1, -1.8, -1.5, -1.25, -1.04, -0.9], [45, 40, 37, 34, 32, 31, 32, 33]);      // where it ends on the body (degrees round)
  // The body's own skin under it is moved a little way in, out of sight (it keeps its light, so the two join without a line)
  function underNeck(b) {
    var low = [], keep = [], i, j, d = b.d;
    for (i = 0; i < d.length; i += 11) {
      var x = d[i], dy, k;
      if (x > -0.41 || x < -2.5) continue;
      dy = d[i + 1] - BODY_F.at(x).cy; if (dy < 0) continue;
      if (x > -1.05) { k = 0.06 * ease01((d[i + 1] - 0.88) / 0.12) * ease01((x + 1.05) / 0.04); if (k > 0) d[i + 2] *= 1 - k / Math.max(k, Math.abs(d[i + 2])); }
      if (x > -1) continue;
      k = 0.1 * clamp((BODY_F.deg(x, d[i + 1], Math.abs(d[i + 2])) - neckFoot(x)) / 6, 0, 1) * ease01((-1 - x) / 0.25) * ease01((x + 2.5) / 0.3); if (k > 0.04 && x > -2.3) low[i / 11] = 1; k /= Math.hypot(dy, d[i + 2]);
      d[i + 1] -= dy * k; d[i + 2] *= 1 - k;
    }
    for (i = 0; i < d.length; i += 33) { j = i / 11; if (!(low[j] || low[j + 1] || low[j + 2])) for (k = 0; k < 33; k++) keep.push(d[i + k]); }      // (well under the neck there's none: from in the cabin you'd see it in the storage behind the seats)
    b.d = keep;
  }
  function ease01(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  // How far a point is outside the body's own rounded shape, and which way that faces beside it.
  function fromBody(p) {
    var F = BODY_F, x = p[0], s = F.at(x), dy = p[1] - s.cy, L = F.how(x, p[1], p[2]), q, k;
    for (k = 0; k < (s.l ? 5 : 1); k++) { if (k) L *= F.how(q[0], q[1], q[2]); q = [x, s.cy + dy / L, p[2] / L]; }
    return { d: Math.sqrt(dy * dy + p[2] * p[2]) * (1 - 1 / Math.max(L, 1e-6)), n: F.normal(q), p: q };
  }
  function neckSkin(wingTop) {
    var TE = AW.le(0) - AW.c(0), X = [-2.85, -2.4, -2.1, -1.8, -1.5, -1.25, -1.04, -0.8, -0.7, -0.6, -0.5, -0.4],
      ze = smoothCurve([-2.85, -2.4, -2.1, -1.98, -1.85, -1.7, -1.6, -1.48, -1.3, -1.17, -0.99, -0.91, -0.84, -0.77, -0.7, -0.4], [0.7, 0.76, 0.81, 0.84, 0.875, 0.93, 1.0, 1.1, 1.235, 1.33, 1.46, 1.505, 1.537, 1.55, 1.55, 1.55]),       // how far out the lip is (measured from the photos from above, like the parts on top)
      drop = smoothCurve(X, [0.3, 0.25, 0.21, 0.15, 0.08, 0.03, 0, 0, 0, 0, 0, 0]),                      // how much lower than the middle
      rim = smoothCurve(X, [0, 0, 0, 0, 0.02, 0.03, 0.04, 0.08, 0.1, 0.13, 0.17, 0.2]),                  // the lip's own thickness
      r1 = smoothCurve(X, [0.3, 0.17, 0.09, 0.062, 0.055, 0.052, 0.05, 0.045, 0.04, 0.035, 0.02, 0.005]),   // how softly it rounds over
      lean = smoothCurve([-2.85, -2.4, -2.1, -1.8, -1.5, -1.25, -1.0], [40, 34, 28, 18, 8, -2, -12]),        // behind the wing: which way its side starts down from the lip (degrees out from straight down)
      dj = smoothCurve(X.slice(0, 7), [50, 48, 46, 45.5, 46, 46, 46]),                                   // under it: how far round the body the hollow comes down onto it (degrees)
      de = neckFoot,                                                                                     // and where it has run out onto it
      NT = 28, NQ = 25, S = [], i, x, BK = -1, FR = -0.39, FRONT = null, BACK = null, back;
    function away(x) { return ease01((-1.62 - x) / 0.83); }      // (at the back it goes over into the body)
    function crown(x, z, own) {                         // the top, as if it had no edge (own: before it goes over into the body)
      if (x >= TE) return wingTop(x, z);
      var d = TE - x, a = Math.abs(z), c0 = BODY_F.roof(x, 0), c = lerp(wingTop(TE, 0) - 0.3 * d + 0.03 * d * d, c0, ease01(d / 1.75));
      return lerp(lerp(c + (liftOut(AW, a) - liftOut(AW, 0)) * (1 - ease01(d / 0.5)) - drop(x) * Math.pow(a / ze(x), 2.2), c - c0 + BODY_F.roof(x, z), ease01((d - 0.9) / 0.9)), BODY_F.roof(x, z), own ? 0 : away(x));
    }
    function lip(x) { var z = ze(x) - r1(x); return { z: z, y: crown(x, z, true) }; }      // where the top ends and its edge begins
    // From the wing's square end (FR, just under the wing's skin) to BK the side goes over evenly from the one shape to the other: the wing's
    // end, its underside and the cabin's side below it; and the soft lip with the hollow under it. It leaves both without a bend
    function low(x) { return lerp(0.86, back[1], ease01((FR - x) / (FR - BK))); }                          // (how far down it goes, onto the cabin's side)
    function foot(x) { return [BODY_F.half(x, low(x)), low(x)]; }
    function lipAt(x) { var L = lip(x); return [L.z, L.y]; }
    function edgeAt(x) { return [ze(x), lip(x).y]; }      // (its outermost line: what's below it goes along with that)
    function slope(f, x, d) { var p = f(x), q = f(x + d); return [(q[0] - p[0]) / d, (q[1] - p[1]) / d]; }
    function between(x) {
      if (!BACK) {
        var K = station(BK).P.slice(NT, NT + NQ + 1), K2 = station(BK - 0.05).P.slice(NT); back = K[NQ];
        BACK = { P: K, H: lipAt(BK), G: edgeAt(BK), E: back, dH: slope(lipAt, BK, 0.002), dG: slope(edgeAt, BK, 0.002), dE: slope(foot, BK, 0.002), D: K.map(function (q, i) { return [(q[0] - K2[i][0]) / 0.05, (q[1] - K2[i][1]) / 0.05]; }) };
        var L = lip(FR), r = r1(FR), top = L.y + (L.y - crown(FR, L.z - 0.02, true)) / 0.02 * r, un = top - 2 * foilThick((AW.le(0) - FR) / AW.c(0)) * AW.tt * AW.c(0),
          Q = [[L.z, L.y], [ze(FR), top], [ze(FR), un], [BODY_F.half(FR, un), un - 0.003]], KN = [0, 0.1, 0.3, 0.36];
        FRONT = { P: [], D: [], H: [L.z, L.y], G: edgeAt(FR), E: foot(FR), dH: slope(lipAt, FR, -0.002), dG: slope(edgeAt, FR, -0.002), dE: slope(foot, FR, -0.002) };
        for (var j = 0; j <= NQ; j++) {
          var t = j / NQ, k = 0, w, y; while (k < 2 && t > KN[k + 1]) k++;
          w = (t - KN[k]) / (KN[k + 1] - KN[k]); y = lerp(Q[3][1], FRONT.E[1], (t - KN[3]) / (1 - KN[3]));
          FRONT.P.push(t <= KN[3] ? [lerp(Q[k][0], Q[k + 1][0], w), lerp(Q[k][1], Q[k + 1][1], w)] : [BODY_F.half(FR, y), y]);
          FRONT.D.push(t <= KN[2] ? null : [(BODY_F.half(FR, y) - BODY_F.half(FR - 0.01, y)) / 0.01, 0]);
        }
      }
      var v = (x - BK) / (FR - BK), s = 1 - v * v * (3 - 2 * v), f0 = (x - FR) * v * v, f1 = (x - BK) * (1 - v) * (1 - v), H = lipAt(x), G = edgeAt(x), E = foot(x), P = [], i;
      for (i = 0; i < NT; i++) P.push([H[0] * i / NT, crown(x, H[0] * i / NT)]);
      for (i = 0; i <= NQ; i++) {
        var A = FRONT.P[i], B = BACK.P[i], u = 1 - ease01((i / NQ - 0.25) / 0.75), g = Math.min(1, i / NQ * 10);
        P.push([0, 1].map(function (k) {
          return lerp(A[k], B[k], s) + u * lerp(H[k] - lerp(FRONT.H[k], BACK.H[k], s), G[k] - lerp(FRONT.G[k], BACK.G[k], s), g) + (1 - u) * (E[k] - lerp(FRONT.E[k], BACK.E[k], s)) +
            f1 * (BACK.D[i][k] - u * lerp(BACK.dH[k], BACK.dG[k], g) - (1 - u) * BACK.dE[k]) + (k || !FRONT.D[i] ? 0 : f0 * (FRONT.D[i][0] - u * lerp(FRONT.dH[0], FRONT.dG[0], g) - (1 - u) * FRONT.dE[0]));
        }));
      }
      var y1 = E[1] - 0.04; P.push([BODY_F.half(x, y1) - 0.008, y1]);
      return { x: x, P: P };
    }
    function station(x) {
      if (x > BK + 0.001) return between(x);
      var Z = ze(x), r = r1(x), z0 = Z - r, P = [], j, k, q, t;
      function on(deg) { var q = bodyRaw(x, deg); return [q[2], q[1]]; }
      for (j = 0; j < NT; j++) P.push([z0 * j / NT, crown(x, z0 * j / NT)]);
      // the lip's corner C (on the top's own line), its lower corner R, and from there in and down (J) and out onto the body (E)
      var y0 = crown(x, z0, true), C = [Z, y0 + (y0 - crown(x, z0 - 0.02, true)) / 0.02 * r], R = [Z, C[1] - rim(x)],
        E = on(de(x)), a = on(de(x) + 0.5), c = on(de(x) - 0.5), T = [c[0] - a[0], c[1] - a[1]], L = Math.hypot(T[0], T[1]), J = on(dj(x));
      T = [T[0] / L, T[1] / L]; L = Math.hypot(E[0] - J[0], E[1] - J[1]); J = [E[0] - T[0] * L, E[1] - T[1] * L];
      var W = [[z0, y0], C, R, J, E], BI = [1, 4, 6, 4, 1];
      // Behind the wing the edge stays crisp a long way back: a small round corner, then the side in one sweep down onto the body
      var behind = ease01((-1.02 - x) / 0.3), le = lean(x) * Math.PI / 180, D0 = [Math.sin(le), -Math.cos(le)], K = [C[0] + D0[0] * r, C[1] + D0[1] * r], far = Math.hypot(E[0] - K[0], E[1] - K[1]);
      function sweep(t) {
        var u = t < 0.32 ? t / 0.32 : (t - 0.32) / 0.68, v = 1 - u;
        return [0, 1].map(function (i) {
          return t < 0.32 ? v * v * W[0][i] + 2 * u * v * C[i] + u * u * K[i] : v * v * v * K[i] + 3 * v * v * u * (K[i] + D0[i] * far * 0.36) + 3 * v * u * u * (E[i] - T[i] * far * 0.36) + u * u * u * E[i];
        });
      }
      for (j = 0; j <= NQ; j++) {
        t = j / NQ; q = [0, 0]; for (k = 0; k < 5; k++) { var w = BI[k] * Math.pow(1 - t, 4 - k) * Math.pow(t, k); q[0] += W[k][0] * w; q[1] += W[k][1] * w; }
        k = sweep(t); q = [lerp(q[0], k[0], behind), lerp(q[1], k[1], behind)];
        var B = fromBody([x, q[1], q[0]]).p, m = ease01(t / 0.4); P.push([lerp(q[0], lerp(q[0], B[2], m), away(x)), lerp(q[1], lerp(BODY_F.roof(x, q[0]), B[1], m), away(x))]);      // (straight down onto it beside the top, square onto it further down)
      }
      P.push([E[0] + T[0] * 0.04 - 0.008, E[1] + T[1] * 0.04 - 0.004]);                                   // (and its edge just under the body's skin)
      return { x: x, P: P };
    }
    [-0.39, -0.4125, -0.43, -0.45, -0.475].forEach(function (x) { S.push(station(x)); }); for (i = 0; i <= 41; i++) S.push(station(-0.5 - 0.05 * i));
    S[0].P = S[0].P.map(function (q, j) { return j < NT ? [q[0], q[1] - 0.003] : j < NT + 11 ? [q[0] - 0.004, q[1] - 0.004] : j < NT + 21 ? [q[0], q[1] + 0.02] : [q[0] - 0.008, q[1] - 0.008]; });      // (its front edge is tucked into the wing and the body, and so is its back one)
    S.push({ x: -2.6, P: S[S.length - 1].P.map(function (q) { return [q[0], q[1] - 0.015]; }) });
    [0.0012, 0.0008, 0.0004].forEach(function (h, i) { S[i + 1].P = S[i + 1].P.map(function (q, j) { return j < NT ? [q[0], q[1] + h] : q; }); });      // (a hair over the wing's end: from behind, that showed through as a thin broken line across the roof)
    function find(x) { var i = 0; while (i < S.length - 2 && S[i + 1].x > x) i++; return i; }
    function level(i, z) {                              // the topmost point of a station at z
      var P = S[i].P; for (var j = 0; j < P.length - 1; j++) if ((P[j][0] <= z && P[j + 1][0] >= z)) return lerp(P[j][1], P[j + 1][1], P[j + 1][0] > P[j][0] ? (z - P[j][0]) / (P[j + 1][0] - P[j][0]) : 0);
      return z < BODY_F.w(S[i].x) ? BODY_F.roof(S[i].x, z) : -99;
    }
    function out(i, y) {                                // how far out it is at height y, from below
      var P = S[i].P; for (var j = P.length - 2; j > 0; j--) if (P[j][1] <= y && P[j - 1][1] >= y) return lerp(P[j][0], P[j - 1][0], P[j - 1][1] > P[j][1] ? (y - P[j][1]) / (P[j - 1][1] - P[j][1]) : 0);
      return null;
    }
    return NECK = {
      at: S, NT: NT,
      top: function (x, z) {
        z = Math.abs(z); if (x > S[1].x) return wingTop(x, z);
        if (x < S[S.length - 2].x) return z < BODY_F.w(x) ? BODY_F.roof(x, z) : -99;
        if (z < ze(x) - r1(x)) return crown(x, z);
        var i = find(x); return lerp(level(i, z), level(i + 1, z), clamp((S[i].x - x) / (S[i].x - S[i + 1].x), 0, 1));
      },
      side: function (x, y) {                           // a point on its side (the right one), and which way it faces
        function f(x, y) {
          var i = find(x), a = out(i, y), c = out(i + 1, y), z = BODY_F.half(x, y);
          return a === null || c === null ? z : Math.max(z, lerp(a, c, clamp((S[i].x - x) / (S[i].x - S[i + 1].x), 0, 1)));
        }
        return { p: [x, y, f(x, y)], n: norm3([-(f(x + 0.03, y) - f(x - 0.03, y)) / 0.06, -(f(x, y + 0.03) - f(x, y - 0.03)) / 0.06, 1]) };
      }
    };
  }
  function neckMesh(b, col) {
    var S = NECK.at, M = S[0].P.length, N = [], i, j;
    function at(i, j) { var q = S[i].P[Math.abs(j)]; return [S[i].x, q[1], j < 0 ? -q[0] : q[0]]; }
    for (i = 0; i < S.length; i++) {
      N.push([]);
      for (j = 0; j < M; j++) {                         // (its first and last rows are tucked away: they take the light of the ones beside them)
        var n = cross3(vsub(at(clamp(i + 1, 2, S.length - 2), j), at(clamp(i - 1, 1, S.length - 3), j)), vsub(at(i, Math.min(M - 1, j + 1)), at(i, j ? j - 1 : -1))), p = at(i, j), B = fromBody(p), x = S[i].x,
          t = (j - NECK.NT) / (M - 2 - NECK.NT), k = (1 - ease01((t - 0.78) / 0.22)) * (1 - ease01((-2.45 - x) / 0.35)) * lerp(1, ease01((-0.39 - x) / 0.3), ease01((t - 0.33) / 0.05));
        if (B.n[1] > 0) B.n = norm3([B.n[0], B.n[1] * (1 - ease01((p[1] - S[1].P[NECK.NT + 9][1] + 0.16) / 0.1)), B.n[2]]);      // (as sideLight has it)
        n = vlen(n) < 1e-12 ? B.n : norm3(n); N[i].push(norm3([lerp(B.n[0], n[0], k), lerp(B.n[1], n[1], k), lerp(B.n[2], n[2], k)]));      // (it takes the light like the body where it runs out onto it)
      }
    }
    [1, -1].forEach(function (sd) {
      for (i = 0; i < S.length - 1; i++) for (j = 0; j < M - 1; j++) [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]].forEach(function (q) {
        var p = at(q[0], q[1]), n = N[q[0]][q[1]]; b.v([p[0], p[1], sd * p[2]], [n[0], n[1], sd * n[2]], col);
      });
    });
  }

  // The body's wall beside the flaperon's inner end lies in the shade: most at the front corner, where the gap between them is narrow
  function besideFlaperon(b) {
    for (var d = b.d, i = 0; i < d.length; i += 11) {
      var x = d[i], y = d[i + 1], a = Math.abs(d[i + 2]), k; if (a < 1.3 || x > -0.3 || x < -1.1) continue;
      k = 1 - 0.42 * (1 - ease01((-0.42 - x) / 0.55)) * ease01((NECK.top(x, a - 0.022) - 0.004 - y) / 0.03) * ease01((y - wingSkin(Math.max(x, -1.02), 1.575, -1) + 0.02) / 0.08); d[i + 6] *= k; d[i + 7] *= k; d[i + 8] *= k;
    }
  }
  // The small parts you look at on the walk-around: panel lines and doors, caps, vents and
  // breathers, antennas, hinges, seals, brakes, lights, tiedown rings. Most sit on the skin,
  // placed with skin(x, deg): x along the body (feet, nose +), deg round it (0 = right side,
  // 90 = top, 180 = left side, 270 = bottom). Where things are is from the school's checklist,
  // photos of the type and, where a comment says so, the user's photos of N388EA.
  var BRAKE = {}, BRAKE_UP = 0.4, BRAKE_IN = 0.4, OIL = null, OIL_OPEN = 128, OILTANK = { top: [4.71, -0.2, 0.9], r: 0.25 }, LAND = null, EXH = null, LEG = null, ROOF_TOP = null, STRAPS = [], OAT = null, CHUTE = null, FILLER = null, BELLY_ROD = null, FIN_WHIPS = null, RAMI = null, GPS_TOP = null, PORT = null, HOSE = null;      // the airbrakes: built with the details, moved as one
  function alphaDetails(b, wingTop) {
    var D = hex("#3a3f45"), K = hex("#1a1a1a"), SEAM = hex("#9aa3ad"), MET = hex("#b9bec4"),
      RED = hex("#d22a2a"), W2 = hex("#dde2e7"), BRASS = hex("#b08a3e"), LENS = hex("#eef3f7");
    var skin = bodySkin, cross = cross3, add = addScaled;
    // A thin strip along the skin through [x, deg] points (panel lines, seals).
    function skinLine(pts, wid, col) {
      var P = [], i, k;
      for (i = 0; i < pts.length - 1; i++) for (k = 0; k < 6; k++) {
        P.push(skin(lerp(pts[i][0], pts[i + 1][0], k / 6), lerp(pts[i][1], pts[i + 1][1], k / 6)));
      }
      P.push(skin(pts[pts.length - 1][0], pts[pts.length - 1][1]));
      ribbon(P, wid, col);
    }
    // A flat strip through the points P ({ p, n }), wid wide; its pieces meet at their corners
    function ribbon(P, wid, col) {
      var M = P.length - 1, loop = vlen(vsub(P[0].p, P[M].p)) < 1e-4, S = P.map(function (q, i) {
        var a = P[i ? i - 1 : loop ? M - 1 : 0].p, c = P[i < M ? i + 1 : loop ? 1 : M].p, t = norm3(vsub(c, a)), ta = i || loop ? norm3(vsub(q.p, a)) : t, tc = i < M || loop ? norm3(vsub(c, q.p)) : t; if ((i && i < M) || loop) t = norm3(add(ta, tc, 1));
        var k = Math.max(0.5, t[0] * tc[0] + t[1] * tc[1] + t[2] * tc[2], t[0] * ta[0] + t[1] * ta[1] + t[2] * ta[2]); return add([0, 0, 0], norm3(cross(q.n, t)), wid / 2 / k);
      });
      for (var i = 0; i < M; i++) {
        var A = P[i], B = P[i + 1], a0 = add(A.p, S[i], -1), a1 = add(A.p, S[i], 1), b1 = add(B.p, S[i + 1], 1), b0 = add(B.p, S[i + 1], -1);
        b.v(a0, A.n, col); b.v(a1, A.n, col); b.v(b1, B.n, col); b.v(a0, A.n, col); b.v(b1, B.n, col); b.v(b0, B.n, col);
      }
    }
    // A flat round disc at p facing n (caps, lenses, holes).
    function disc(p, n, r, col) {
      var e1 = norm3(cross(n, Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), e2 = cross(n, e1);
      for (var k = 0, m = r > 0.03 ? 36 : 16; k < m; k++) {
        var a0 = k / m * Math.PI * 2, a1 = (k + 1) / m * Math.PI * 2;
        b.tri(p, add(add(p, e1, Math.cos(a0) * r), e2, Math.sin(a0) * r), add(add(p, e1, Math.cos(a1) * r), e2, Math.sin(a1) * r), col, n);
      }
    }
    function skinDisc(x, deg, r, col, out) { var S = skin(x, deg, out || 0.014); disc(S.p, S.n, r, col); return S; }
    // An open pipe from p0 to p1: outer tube, a rim at the end and a dark inside.
    function pipe(p0, p1, r, col, rimCol, top) {
      var d = norm3(vsub(p1, p0)), e1 = norm3(cross(d, Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), e2 = cross(d, e1),
        L = vlen(vsub(p1, p0));
      function at(x, rr, a) { return add(add(add(p0, d, x), e1, Math.cos(a) * rr), e2, Math.sin(a) * rr); }
      var X = [0, L - 0.03, L, L, L - 0.02, L - 0.15, L - 0.15], R = [r, r, r * 0.97, r * 0.8, r * 0.78, r * 0.78, 0];
      b.surf(X.length - 1, 16, function (u, v) {
        var i = Math.round(u * (X.length - 1));
        return at(X[i], R[i], v * Math.PI * 2);
      }, function (p, u) { return top && u < 0.01 ? top : u < 0.3 ? col : u < 0.55 ? rimCol : hex("#0b0b0c"); });
    }

    /* --- On top, behind the roof window (from the user's photos): the two parachute strap covers,
       long smooth cream ridges from beside the window in to the boom, the GPS antenna between
       them (the red warning stickers behind: roofStickers) --- */
    neckSkin(wingTop); STRAPS = [];
    var nb = new Builder(); FILL.low = 0; neckMesh(nb, hex("#f4f6f8")); nb = cutIntakes(nb); besideFlaperon(nb); for (var ni = 0; ni < nb.d.length; ni++) b.d.push(nb.d[ni]);      // (cut open for the fuel filler too)
    var topY = NECK.top, ease = ease01;                                       // the height of the airplane's top at x, z
    // A smooth sheet of points lying on top of something (its light always from above).
    function sheet(nu, nv, fn, col) {
      var P = [], N = [], i, j;
      for (i = 0; i <= nu; i++) { P.push([]); for (j = 0; j <= nv; j++) P[i].push(fn(i / nu, j / nv)); }
      for (i = 0; i <= nu; i++) {
        N.push([]);
        for (j = 0; j <= nv; j++) {
          var n = cross(vsub(P[Math.min(nu, i + 1)][j], P[Math.max(0, i - 1)][j]), vsub(P[i][Math.min(nv, j + 1)], P[i][Math.max(0, j - 1)]));
          n = vlen(n) < 1e-9 ? [0, 1, 0] : norm3(n);
          if (n[1] < 0) n = [-n[0], -n[1], -n[2]];
          N[i].push(n);
        }
      }
      for (i = 0; i < nu; i++) for (j = 0; j < nv; j++) {
        [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]].forEach(function (q) { b.v(P[q[0]][q[1]], N[q[0]][q[1]], col); });
      }
    }
    // Where they run was measured like the window. Each comes out from under the wing joint's tape and
    // runs straight in and back, a soft ridge down the middle of a thin flat plate about 3 in wide: the right
    // one (about 40 degrees to the middle line) ends square behind the GPS antenna; the left one (about 48)
    // bends there and goes straight across the middle, ending square beside the right one's end.
    // I, O: its inner and outer edge, opposite each other, [x, feet out]; h: how high the ridge is.
    [{ sd: 1, h: 0.05, I: [[0.18, 1.548], [-0.25, 1.192], [-0.67, 0.846], [-1.085, 0.503]], O: [[-0.215, 1.548], [-0.555, 1.265], [-0.895, 0.985], [-1.243, 0.695]] },
     { sd: -1, h: 0.05,
       I: [[0.103, 1.548], [-0.377, 0.998], [-0.8, 0.508], [-1.06, 0.208], [-1.135, 0.118], [-1.188, 0.05], [-1.218, -0.012], [-1.229, -0.09], [-1.23, -0.25], [-1.23, -0.497]],
       O: [[-0.207, 1.548], [-0.575, 1.122], [-0.955, 0.67], [-1.2, 0.385], [-1.3, 0.262], [-1.4, 0.132], [-1.458, 0.045], [-1.466, -0.06], [-1.468, -0.25], [-1.47, -0.5]] }].forEach(function (Q) {
      var n = Q.I.length - 1, L = [0], k, len, RC = 0.045, CO = hex("#dcdac6"), LINE = hex("#3a3932"), FAINT = hex("#a5a499");
      for (k = 1; k <= n; k++) L.push(L[k - 1] + (Math.hypot(Q.I[k][0] - Q.I[k - 1][0], Q.I[k][1] - Q.I[k - 1][1]) + Math.hypot(Q.O[k][0] - Q.O[k - 1][0], Q.O[k][1] - Q.O[k - 1][1])) / 2);
      len = L[n];
      function edge(A, d) { var k = 1; while (k < n && L[k] < d) k++; return lerp2(A[k - 1], A[k], (d - L[k - 1]) / (L[k] - L[k - 1])); }
      function lerp2(a, c, t) { return [lerp(a[0], c[0], t), lerp(a[1], c[1], t)]; }
      function soft(A, d) { var o = A === Q.O ? 0.007 : 0.02, a = edge(A, clamp(d - o, 0, len)), c = edge(A, clamp(d + o, 0, len)); return lerp2(a, c, 0.5); }      // (its bend is crisper on the outside)
      function at(d, w, up) {                     // d feet along it, w across (-1 = inner, 1 = outer edge)
        var a = d < 0.03 || d > len - 0.03 ? edge(Q.I, d) : soft(Q.I, d), c = d < 0.03 || d > len - 0.03 ? edge(Q.O, d) : soft(Q.O, d), W = Math.hypot(c[0] - a[0], c[1] - a[1]) / 2,
          e = clamp(RC - (len - d), 0, RC), q = lerp2(a, c, (w * (1 - (RC - Math.sqrt(RC * RC - e * e)) / W) + 1) / 2),       // (the corners at its end are rounded)
          r = 0.5 + 0.5 * Math.cos(Math.PI * Math.min(1, Math.abs(w - 0.02) / 0.8)), H = Q.h * ease01((d - 0.01) / 0.3) * ease((len - 0.035 - d) / 0.13);      // (at the wing joint it runs out flat, under the tape there)
        return [q[0], topY(q[0], q[1]) + up + 0.006 + H * r, Q.sd * q[1]];
      }
      var D = [], j; for (j = 0; j <= 110; j++) D.push(len * j / 110); [0.002, 0.004, 0.006, 0.008, 0.012].forEach(function (v) { D.push(v); }); [0.0002, 0.002, 0.006, 0.012, 0.02, 0.028, 0.036, 0.045].forEach(function (v) { D.push(len - v); });
      D.sort(function (a, c) { return a - c; });
      sheet(D.length - 1, 28, function (u, v) { return at(D[Math.round(u * (D.length - 1))], v * 2 - 1, 0); }, CO);       // (cream, as in the user's photos of their own airplane)
      // the edge of its plate all round, and the thin dark line it leaves on the white (fainter along its inner side)
      var E = []; D.forEach(function (d) { E.push([d, -1]); }); [-0.6, -0.2, 0.2, 0.6].forEach(function (w) { E.push([len - 0.0002, w]); }); D.slice().reverse().forEach(function (d) { E.push([d, 1]); });
      E = E.map(function (e) { return at(e[0], e[1], 0); });
      E.forEach(function (p, i) {
        if (i === E.length - 1) return;
        var q = E[i + 1], a = E[Math.max(0, i - 1)], c = E[Math.min(E.length - 1, i + 2)];
        function out(m, k, o) { var x = k[2] - m[2], z = m[0] - k[0], l = (Math.hypot(x, z) || 1) * Q.sd; return function (r) { return [r[0] - x / l * o, topY(r[0] - x / l * o, r[2] - z / l * o) + 0.0035, r[2] - z / l * o]; }; }
        if (vlen(vsub(p, q)) < 1e-6) return;
        var P1 = out(a, q, 0.0026)(p), Q1 = out(p, c, 0.0026)(q); b.quad(p, q, Q1, P1, [0, 1, 0], i < D.length - 6 ? FAINT : LINE);
      });
      STRAPS.push([0.04, 0.15, 0.3, 0.45, 0.6, 0.72, 0.84, 0.95].map(function (u) { return at(u * len, 0, 0.03); }));
    });
    ROOF_TOP = topY;                                                          // (the stickers lie on it: roofStickers)
    // The GPS antenna: a white egg, round at the front and cut off short at the back, on a thin
    // gasket: soft round edges, a flat top with four deep screw holes, DO NOT PAINT and a round mark
    // (those two lie on it: marksModel, fuelSignModel)
    (function () {
      var X0 = -0.697, LEN = 0.37, XM = -0.86, H = 0.068, RF = 0.76, M = 96, WHT = hex("#f1f3f5"), j, k, y0 = (topY(XM + 0.15, 0) + topY(XM - 0.15, 0)) / 2 + 0.002, tilt = (topY(XM + 0.15, 0) - topY(XM - 0.15, 0)) / 0.3,
        hw = smoothCurve([0, 0.004, 0.015, 0.035, 0.065, 0.128, 0.2, 0.283, 0.34, 0.36, 0.3685, 0.37], [0, 0.031, 0.06, 0.085, 0.105, 0.118, 0.108, 0.071, 0.04, 0.028, 0.013, 0]), UP = norm3([-tilt, 1, 0]);
      function rim(j) { var t = ((j + M) % M) / M * 2, d = LEN * (0.5 - 0.5 * Math.cos(Math.PI * (t <= 1 ? t : 2 - t))); return [X0 - d, (t <= 1 ? 1 : -1) * hw(d)]; }      // round it from its front, by the right side
      function at(j, r, up) {
        var p = rim(j), x = lerp(XM, p[0], r), z = p[1] * r;
        return [x, lerp(topY(x, z), y0 + tilt * (x - XM), clamp((up - 0.008) / 0.03, 0, 1)) + up, z];      // (its foot follows the roof, its top is flat)
      }
      function out(j, s, c) { var a = rim(j - 1), e = rim(j + 1), l = Math.hypot(e[0] - a[0], e[1] - a[1]); return norm3([(e[1] - a[1]) / l * s - tilt * c, c, -(e[0] - a[0]) / l * s]); }
      function band(A, B, col) {                 // between two rings [size, height, how much its light comes from the side, from above]
        for (j = 0; j < M; j++) [[j, A], [j, B], [j + 1, B], [j, A], [j + 1, B], [j + 1, A]].forEach(function (q) { b.v(at(q[0], q[1][0], q[1][1]), out(q[0], q[1][2], q[1][3]), col); });
      }
      band([1.02, -0.02, 1, 0.1], [1.02, 0.007, 1, 0.1], hex("#a59a78")); band([1.02, 0.007, 0, 1], [0.99, 0.0072, 0, 1], hex("#a59a78"));
      var P = [[1, 0.006, 1, 0.08]]; for (k = 0; k <= 9; k++) { var a = k * Math.PI / 18; P.push([RF + (1 - RF) * Math.cos(a), 0.026 + (H - 0.026) * Math.sin(a), Math.cos(a) / 0.027, Math.sin(a) / (H - 0.026)]); }
      for (k = 0; k < P.length - 1; k++) band(P[k], P[k + 1], WHT);
      for (j = 0; j < M; j++) [at(0, 0, H), at(j, RF, H), at(j + 1, RF, H)].forEach(function (p) { b.v(p, UP, WHT); });
      function top(x, z, up) { return [x, y0 + tilt * (x - XM) + H + up, z]; }
      [[-0.79, 0.065], [-0.79, -0.065], [-0.925, 0.065], [-0.925, -0.065]].forEach(function (q) {
        disc(top(q[0], q[1], 0.0002), UP, 0.0172, hex("#ffffff")); disc(top(q[0], q[1], 0.0005), UP, 0.0148, hex("#1d1f21")); disc(top(q[0], q[1], 0.0009), UP, 0.0098, hex("#4a4d51")); disc(top(q[0], q[1], 0.0013), UP, 0.0045, hex("#111213"));
      });
      GPS_TOP = top;
    })();
    /* --- Left fuselage: fuel filler cap (the tank is behind the seats) --- */
    // (a flat black screw cap with seven lobes to grip, MAX. 10% ETHANOL in raised letters round its top, on a round black ring: from the user's photos, one of them from close by)
    (function () {
      var S = onRoof(FILL.x, FILL.z, 0), RUB = hex("#191b1e"), CAP = hex("#2b3036"), e1 = norm3(cross(S.n, [0, 1, 0])), e2 = cross(S.n, e1);
      function at(o, r, a) { return add(add(add(S.p, S.n, o), e1, r * Math.cos(a)), e2, r * Math.sin(a)); }
      // what stays on the airplane: the round ring, and the neck going down from it
      var R0 = [0.157, 0.1612, 0.1618, 0.1602, 0.156, 0.149, 0.14, 0.128, 0.1215, 0.118, 0.1155, 0.112, 0.112], O0 = [-0.02, 0, 0.0065, 0.0125, 0.0175, 0.021, 0.0228, 0.0232, 0.0222, 0.0195, 0.014, 0.004, -0.17];
      // (it's rubber: its outer part lies down on the skin, which falls away behind it)
      function fall(r, a) { var p = at(0, r, a), q = onRoof(p[0], p[2], 0).p; return ((q[0] - S.p[0]) * S.n[0] + (q[1] - S.p[1]) * S.n[1] + (q[2] - S.p[2]) * S.n[2]) * ease01(clamp((r - 0.122) / 0.032, 0, 1)); }
      turned(b, 12, 128, function (u, v, k) { var a = v * Math.PI * 2; return at(O0[k] + (k < 8 ? fall(R0[k], a) : 0), R0[k], a); }, function (k) { return k < 8 ? RUB : k < 11 ? hex("#2b2e32") : hex("#15171a"); }, -1);
      // the cap, from its thread up over its side to the middle of its top: [how wide, how high, how much wider on a lobe]
      var cap = new Builder(), Q = [[0.0001, -0.075, 0], [0.102, -0.075, 0], [0.1105, -0.0705, 0], [0.1115, -0.066, 0], [0.1115, 0.0172, 0], [0.1118, 0.018, 0], [0.119, 0.018, 0.0144], [0.1205, 0.0184, 0.0152], [0.1212, 0.02, 0.0154], [0.1205, 0.0385, 0.0146], [0.1196, 0.0432, 0.0134],
          [0.1182, 0.0474, 0.0112], [0.116, 0.0535, 0.0074], [0.1138, 0.0592, 0.0032], [0.1124, 0.062, 0.0006], [0.1104, 0.0632, 0], [0.1082, 0.0628, 0], [0.1064, 0.061, 0], [0.0974, 0.0524, 0], [0.0954, 0.0513, 0], [0.0936, 0.0517, 0], [0.0925, 0.0535, 0], [0.0917, 0.0572, 0], [0.0902, 0.0589, 0], [0.0882, 0.0594, 0], [0.05, 0.0594, 0], [0.0001, 0.0594, 0]];
      function seen(o, r, a) { return at(o, r, a + Math.PI); }                                      // (a: round from the airplane's right, forward is a quarter on, as you read it from behind)
      function lobe(a) { var t = Math.abs((((a / D2R - 208.4) * 7 / 360) % 1 + 1.5) % 1 - 0.5) * 360 / 7; return 1 - ease01(clamp((t - 8) / 5.5, 0, 1)); }
      turned(cap, Q.length - 1, 252, function (u, v, k) { var a = v * Math.PI * 2; return at(Q[k][1], Q[k][0] + Q[k][2] * lobe(a), a); }, function (k) { return k < 5 ? hex("#34383d") : k > 16 && k < 21 ? hex("#1d2024") : k > 7 && k < 17 ? hex("#434a52") : k > 21 ? hex("#282d32") : CAP; }, -1);
      letters(cap, "MAX. 10% ETHANOL", 0.0168, 0.0015, function (u, v) { return { p: seen(0.0598, 0.0618 + v, 54.3 * D2R - u / 0.0702), n: S.n }; }, hex("#646b72"), 0.24);
      [[0.0597, 0.0152, "#3c4045"], [0.06, 0.0132, "#141618"]].forEach(function (d) {              // (the small round mark on it)
        var c = seen(d[0], 0.0605, 192 * D2R); turned(cap, 1, 28, function (u, v, k) { var a = v * Math.PI * 2, r = k ? 0.0001 : d[1]; return add(add(c, e1, r * Math.cos(a)), e2, r * Math.sin(a)); }, function () { return hex(d[2]); }, -1);
      });
      // looking in: the tank's milky pipe going down (it's drawn straight on from the neck, so you look right down it; from the storage you see the outside of it, FP2), lit by the daylight that comes in at its top, then the
      // tank opening out under it and the fuel (its level as on the gauge and behind the head pad). What's round the pipe in the storage is kept out of
      // this view when it's drawn (the lid: the neck's lower end as a flat round piece)
      var well = new Builder(), lid = new Builder(), LV = FUEL_Y, M1 = at(-0.165, 0, 0), ax = S.n, PL = 0.4, PB = add(M1, ax, -PL), FC = add(M1, ax, (LV - M1[1]) / ax[1]), N = 72, W = [], i, k;
      function hoop(c, n, r, t, col) {              // a ring round the middle c, square to n turned t of the way to level
        n = norm3([lerp(n[0], 0, t), lerp(n[1], 1, t), lerp(n[2], 0, t)]); var a = norm3(cross(n, [0, 0, 1])), d = cross(n, a), R = [];
        for (var j = 0; j < N; j++) { var g = j / N * Math.PI * 2; R.push(add(add(c, a, r * Math.cos(g)), d, r * Math.sin(g))); }
        W.push([R, hex(col)]);
      }
      hoop(M1, S.n, 0.1125, 0, "#1b1d20"); hoop(at(-0.172, 0, 0), S.n, 0.1035, 0, "#2a2c2e"); hoop(at(-0.173, 0, 0), S.n, 0.103, 0, "#efe9da"); hoop(at(-0.177, 0, 0), S.n, 0.0985, 0, "#f3eee1");
      for (k = 0; k <= 12; k++) { var kt = k / 12; hoop(add(M1, ax, lerp(-0.022, -PL, kt)), ax, 0.0965, ease01(kt), "#" + [[232, 225, 208], [205, 196, 174], [168, 159, 138]].reduce(function (o, q, n, L) { return n ? o : [0, 1, 2].map(function (c) { var v = kt < 0.5 ? lerp(L[0][c], L[1][c], kt * 2) : lerp(L[1][c], L[2][c], kt * 2 - 1); return ("0" + Math.round(v).toString(16)).slice(-2); }).join(""); }, "")); }
      hoop(add(M1, ax, -PL - 0.004), ax, 0.1, 0, "#d9d0b9"); hoop(add(M1, ax, -PL - 0.005), ax, 0.107, 0, "#8f8875"); hoop(add(M1, ax, -PL - 0.005), ax, 0.3, 0.4, "#77715f"); hoop(FC, [0, 1, 0], 0.36, 1, "#a39b84");
      for (i = 0; i < W.length - 1; i++) for (k = 0; k < N; k++) [[i, k], [i + 1, k], [i + 1, k + 1], [i, k], [i + 1, k + 1], [i, k + 1]].forEach(function (g) {
        var R = W[g[0]], j = g[1] % N, l = 1 + (g[0] > 1 ? 0.075 * Math.cos((j / N) * Math.PI * 2 - 0.7) : 0);      // (a little lighter on one side: the sun comes in at a slant)
        well.v(R[0][j], S.n, R[1].map(function (c, n) { return n < 3 ? Math.min(1, c * l) : c; }));
      });
      // the fuel: pale blue, clear, darker away from the daylight; the bright round opening mirrored in it, soft, with its darker rim
      for (i = 0; i < 40; i++) for (k = 0; k < N; k++) [[i, k], [i + 1, k], [i + 1, k + 1], [i, k], [i + 1, k + 1], [i, k + 1]].forEach(function (g) {
        var a = g[1] / N * Math.PI * 2, r = g[0] / 40 * 0.36, x = r * Math.cos(a), z = r * Math.sin(a), m = Math.hypot(x + 0.008, z - 0.03),
          col = mix3(hex("#8fb7dc"), hex("#3f6d9b"), ease01(clamp((r - 0.02) / 0.15, 0, 1)));
        col = mix3(col, hex("#5686b4"), 0.55 * Math.exp(-Math.pow((m - 0.062) / 0.011, 2)));
        col = mix3(col, hex("#e6f1fb"), 0.8 * (1 - ease01(clamp((m - 0.03) / 0.024, 0, 1))));
        well.v([FC[0] + x, LV, FC[2] + z], [0, 1, 0], col);
      });
      for (k = 0; k < N; k++) { var g0 = k / N * Math.PI * 2, g1 = (k + 1) / N * Math.PI * 2; [M1, at(-0.165, 0.1125, g0), at(-0.165, 0.1125, g1)].forEach(function (p) { lid.v(p, S.n, hex("#15171a")); }); }
      // where the cap is laid while it's off: on the body right behind the filler
      FILLER = { p: S.p, n: S.n, cap: cap, well: well, lid: lid, rest: onRoof(FILL.x - 0.43, FILL.z + 0.12, 0.08).p };
      // and where you stand to look straight down the pipe
      var ey = add(add(S.p, S.n, 0.64), [-0.05, 0, 0], 1);
      WALK["fuel-in"] = { ang: Math.atan2(ey[2], ey[0]) * 180 / Math.PI, dist: Math.sqrt(ey[0] * ey[0] + ey[2] * ey[2]), up: ey[1] + 3.75, aim: S.p };
    })();

    /* --- On top, under the straps' ends: the tape that seals the parachute's (BPRS) cover, a pale band
       round the two red stickers, wide at the front, then a waist, then narrower (from the photos) --- */
    (function () {
      var M = 180, W = 0.064, P = loop([[-1.222, 0.339], [-1.162, 0.365], [-1.107, 0.402], [-1.058, 0.457], [-1.034, 0.525], [-1.029, 0.61], [-1.038, 0.7], [-1.058, 0.785], [-1.09, 0.855], [-1.14, 0.913], [-1.19, 0.952], [-1.25, 0.98], [-1.33, 0.995], [-1.4, 0.982],
        [-1.465, 0.945], [-1.52, 0.892], [-1.57, 0.832], [-1.62, 0.787], [-1.7, 0.744], [-1.761, 0.707], [-1.83, 0.642], [-1.87, 0.591], [-1.892, 0.536], [-1.897, 0.488], [-1.89, 0.435], [-1.865, 0.382], [-1.823, 0.33], [-1.769, 0.293], [-1.695, 0.274], [-1.623, 0.28], [-1.561, 0.302], [-1.475, 0.333], [-1.39, 0.337], [-1.3, 0.332]], M);      // (its outer edge)
      function at(k, o) {                        // o feet in from that edge
        var p = P[k % M], a = P[(k + M - 1) % M], c = P[(k + 1) % M], dx = c[0] - a[0], dy = c[1] - a[1], L = Math.hypot(dx, dy);
        return onRoof(p[0] - dy / L * o, p[1] + dx / L * o, 0.0035);
      }
      CHUTE = []; for (var k = 0; k < M; k += 6) CHUTE.push(addScaled(at(k, 0).p, at(k, 0).n, 0.02));
      for (k = 0; k < M; k++) [[0, 0.005, "#b3b5ba"], [0.005, W - 0.005, "#d5d6da"], [W - 0.005, W, "#b3b5ba"]].forEach(function (w) {
        var a = at(k, w[0]), c = at(k + 1, w[0]), d = at(k + 1, w[1]), e = at(k, w[1]);
        b.quad(a.p, c.p, d.p, e.p, a.n, hex(w[2]));
      });
    })();
    // Small things on the skin round a place on it. at(x, y, z): that place { p, n } and t = up round the body there; round(C, u, v, h): u feet forward and
    // v feet up from it, h off the skin; ring(C, r0, r1, col, h, sq): a flat ring there (r0 = 0: a disc)
    function at(x, y, z) { var C = skin(x, BODY_F.deg(x, y, z), 0); C.t = norm3(cross(C.n, [z < 0 ? -1 : 1, 0, 0])); if (C.t[1] < 0) C.t = C.t.map(function (q) { return -q; }); return C; }
    function round(C, u, v, h) { var q = add([C.p[0] + u, C.p[1], C.p[2]], C.t, v); return skin(q[0], BODY_F.deg(q[0], q[1], q[2]), h); }
    function ring(C, r0, r1, col, h) {
      for (var k = 0, n = r1 > 0.03 ? 48 : 24; k < n; k++) {
        var Q = [[r0, k], [r1, k], [r1, k + 1], [r0, k + 1]].map(function (q) { var a = q[1] / n * Math.PI * 2; return round(C, q[0] * Math.cos(a), q[0] * Math.sin(a), h); });
        [0, 1, 2, 0, 2, 3].forEach(function (i) { b.v(Q[i].p, Q[i].n, col); });
      }
    }
    function about(C, text, H, w, r, a0, col, h, inward) {      // letters round such a ring, their feet r out from its middle, the text's middle at the angle a0 (inward: their heads toward its middle, so at the bottom they stand upright)
      letters(b, text, H, w, function (u, v) { var a = a0 - (C.p[2] < 0 ? -1 : 1) * (inward ? -1 : 1) * u / (r + H / 2); if (inward) v = H - v; return round(C, (r + v) * Math.cos(a), (r + v) * Math.sin(a), h); }, col, 0.24);
    }
    // The fuel system's breather: a soft reddish hose out of the belly just behind the right leg, bent back and cut off at a slant, in a black grommet in the
    // middle of a white sticker with dark red letters round it (all from the user's photo from under the right side)
    (function () {
      var C = at(-0.65, -1.415, 0.985), DR = hex("#7a2a2e"), T = bend([[0, 0.03, 0], [0, 0, 0], [-0.03, -0.055, 0.035], [-0.085, -0.1, 0.085], [-0.165, -0.13, 0.15], [-0.25, -0.147, 0.222]].map(function (e) { return [C.p[0] + e[0], C.p[1] + e[1], C.p[2] + e[2]]; }), 24), n = T.length - 1, E = T[n], R = 0.0145;
      ring(C, 0, 0.052, hex("#efeeea"), 0.004); ring(C, 0.0485, 0.0515, DR, 0.0055); about(C, "FUEL SYSTEM", 0.0115, 0.0011, 0.0325, Math.PI / 2, DR, 0.0055); about(C, "BREATHER", 0.0115, 0.0011, 0.0325, -Math.PI / 2, DR, 0.0055);
      lathe(b, C.p, addScaled(C.p, C.n, 0.016), [[0, 0.027], [0.6, 0.0265], [1, 0.022], [1, 0.012]], hex("#17181a"), 28);
      // (open: the step is to look into it. Its end is a slanted cut, light inside)
      var d = norm3(vsub(T[n], T[n - 2])), e = norm3(cross(d, [0, 1, 0])), f = cross(e, d), cut = norm3([d[0] * 0.62 + e[0] * 0.1, d[1] * 0.62 + 0.72, d[2] * 0.62 - 0.1]), HO = hex("#6f4c45"), IN = hex("#a88b7e");
      function end(a, r) { var o = [0, 1, 2].map(function (i) { return (e[i] * Math.cos(a) + f[i] * Math.sin(a)) * r; }), k = -(o[0] * cut[0] + o[1] * cut[1] + o[2] * cut[2]) / (d[0] * cut[0] + d[1] * cut[1] + d[2] * cut[2]); return add(add(E, o, 1), d, k); }
      HOSE = E; T.pop(); T.pop(); tube(b, T, R, HO, 18, true);
      var S = T[T.length - 1];
      b.surf(4, 18, function (u, v) { var a = v * Math.PI * 2, o = [0, 1, 2].map(function (i) { return S[i] + (e[i] * Math.cos(a) + f[i] * Math.sin(a)) * R; }); return u < 0.4 ? vlerp(o, end(a, R), u / 0.4 * 0.98) : end(a, lerp(R, R * 0.74, (u - 0.4) / 0.6)); }, HO);
      b.surf(4, 18, function (u, v) { var a = v * Math.PI * 2; return add(end(a, R * lerp(0.74, 0.7, u)), d, -0.07 * u); }, function (p, u) { return [0, 1, 2].map(function (i) { return lerp(IN[i], 0.16, u); }); });
      disc(add(T[n - 3], d, -0.02), d, R * 0.72, hex("#2a201e"));
    })();
    // A small red ring round a hole beside it
    (function () { var C = at(-0.84, -1.34, 1.055); ring(C, 0, 0.0175, hex("#a01824"), 0.004); ring(C, 0, 0.008, hex("#0d0d0e"), 0.0055); })();
    // The rocket's gas exhaust: a thin red ring on the skin under its placard (marksModel)
    (function () { var C = at(-1.3, -1.21, 1.076); ring(C, 0, 0.0995, hex("#e6e9ea"), 0.0035); ring(C, 0.0995, 0.1085, hex("#b3202a"), 0.0045); })();

    // The underside of the body x forward and z out: { p, n }
    function dense(T, m) {                              // a part's rows [numbers], with m - 1 more between every two, along a smooth curve
      var X = T.map(function (q, k) { return k; }), C = T[0].map(function (q, c) { return smoothCurve(X, T.map(function (r) { return r[c]; })); }), o = [];
      for (var k = 0; k <= (T.length - 1) * m; k++) o.push(C.map(function (f) { return f(k / m); })); return o;
    }
    // where a part's side comes out through the skin (R(k, a): its row k at the angle a, from the inside down; n rows), w farther out
    function footAt(R, n, a, w) {
      function at(a) { for (var k = 0; k < n; k++) { var p = R(k, a), q = R(k + 1, a), u = p[1] - under(p[0], p[2], 0).p[1], v = q[1] - under(q[0], q[2], 0).p[1]; if (v <= 0) return vlerp(p, q, clamp(u / (u - v), 0, 1)); } return R(0, a); }
      var f = at(a), c = at(a + Math.PI), x = f[0] - c[0], z = f[2] - c[2], l = Math.hypot(x, z); return under(f[0] + x / l * w, f[2] + z / l * w, 0.004);
    }
    function under(x, z, h) { var F = BODY_F, q = (bodyRaw(x, 0), F.sq(x)), r = Math.min(0.999, Math.pow(Math.abs(z) / F.w(x), q)); return skin(x, F.deg(x, F.cy(x) - F.dn(x) * Math.pow(1 - r, 1 / q), z), h); }
    function strip(A, B, wid, col, h, n) {              // a flat strip along it from A to B ([x, z])
      var dx = B[0] - A[0], dz = B[1] - A[1], l = Math.hypot(dx, dz), px = -dz / l * wid / 2, pz = dx / l * wid / 2;
      for (var k = 0; k < n; k++) for (var j = 0; j < 2; j++) {
        var Q = [[k, j - 1], [k + 1, j - 1], [k + 1, j], [k, j]].map(function (q) { var t = q[0] / n; return under(A[0] + dx * t + px * q[1], A[1] + dz * t + pz * q[1], h); });
        [0, 1, 2, 0, 2, 3].forEach(function (i) { b.v(Q[i].p, Q[i].n, col); });
      }
    }
    // The cover across the belly between the two legs: tape along its front and back, and a plate over each end with a screw at either side
    (function () {
      var TAPE = hex("#cbc7ba"), EDGE = hex("#8f8a7c"), PL = hex("#e2e4e2");
      [-1, 1].forEach(function (e) {
        strip([0.6 + e * 0.23, -0.815], [0.6 + e * 0.23, 0.815], 0.075, TAPE, 0.005, 40);
        [-0.0375, 0.0375].forEach(function (o) { strip([0.6 + e * 0.23 + o, -0.815], [0.6 + e * 0.23 + o, 0.815], 0.005, EDGE, 0.0065, 40); });
        strip([0.24, e * 0.815], [0.96, e * 0.815], 0.064, PL, 0.007, 10);
        [-0.032, 0.032].forEach(function (o) { strip([0.24, e * 0.815 + o], [0.96, e * 0.815 + o], 0.004, EDGE, 0.008, 10); }); [0.24, 0.96].forEach(function (x) { strip([x, e * 0.815 - 0.032], [x, e * 0.815 + 0.032], 0.004, EDGE, 0.008, 3); });
        [0.36, 0.84].forEach(function (x) { var S = under(x, e * 0.815, 0.007); screwHead(b, S.p, S.n, 0.013, 0.006, hex("#a9aeb3"), K); });
      });
    })();
    // The transponder's antenna: a small white blade on the middle line just behind that cover, leaning back
    (function () {
      var T = [[0, 0.035, -0.262, 0.032], [0.04, 0.028, -0.245, 0.0265], [0.1, 0.019, -0.236, 0.024], [0.3, -0.01, -0.2305, 0.022], [0.55, -0.04, -0.228, 0.0195], [0.8, -0.07, -0.2255, 0.0165], [0.9, -0.0845, -0.221, 0.0145], [0.96, -0.099, -0.2095, 0.0105], [0.99, -0.118, -0.193, 0.006], [1, -0.143, -0.17, 0.0005]];
      T = dense(T, 3); var y0 = under(-0.11, 0, 0).p[1], n = T.length - 1;
      function P(k, a, g) { var q = T[k], m = (q[1] + q[2]) / 2, hx = (q[1] - q[2]) / 2 + (g || 0); return [m + hx * Math.cos(a), 0, (q[3] + (g || 0)) * Math.sin(a) * (1 - 0.18 * Math.cos(a) * -1)]; }
      b.surf(n, 30, function (u, v) { var k = Math.round(u * n), p = P(k, v * Math.PI * 2); p[1] = k ? y0 - 0.25 * T[k][0] : under(p[0], p[2], 0).p[1] + 0.012; return p; }, hex("#eceeea"));
      for (var i = 0; i < 30; i++) {                      // the dark line round its foot
        var Q = [[i, 0], [i + 1, 0], [i + 1, 0.005], [i, 0.005]].map(function (q) { return footAt(function (k, a) { var p = P(k, a); p[1] = k ? y0 - 0.25 * T[k][0] : under(p[0], p[2], 0).p[1] + 0.012; return p; }, n, q[0] / 30 * Math.PI * 2, q[1] - 0.0015); });
        [0, 1, 2, 0, 2, 3].forEach(function (k) { b.v(Q[k].p, Q[k].n, hex("#6c6961")); });
      }
    })();

    /* --- Main gear: each leg is one flat spring bar (wide fore and aft, thin; mainLeg). Its top end lies flat against the underside of the belly and is held
       there by two bolts straight up through it into the body, one in front of the other. Past them it bends down and out in a smooth curve to the inside of the
       wheel, where its foot stands upright and holds the axle --- */
    [1, -1].forEach(function (sd) {
      var GW = hex("#eef1f4"), GAP = hex("#5b544b"), DIM = hex("#3b3a37"), N = 96, O = [], rows = [], i, j, k;
      [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]].forEach(function (c) { for (var q = 0; q <= 6; q++) { var a = (c[2] + q / 6) * Math.PI / 2; O.push([c[0], c[1], Math.cos(a), Math.sin(a)]); } });
      for (i = 0; i <= N; i++) {
        var u = i / N, c = mainLeg(u), p0 = mainLeg(Math.max(0, u - 0.004)), p1 = mainLeg(Math.min(1, u + 0.004)), tg = norm3([p1[0] - p0[0], p1[1] - p0[1], sd * (p1[2] - p0[2])]);
        if (i === N) tg = [0, -1, 0];
        var tl = -0.147 * ease01((1.4 - c[2]) / 0.35), wk = tg[0] + tl * tg[1], wd = norm3([1 - wk * tg[0], tl - wk * tg[1], -wk * tg[2]]), nn = cross(wd, tg), R = lerp(0.0395, 0.0075, ease01((-2.86 - c[1]) / 0.17)); rows.push(O.map(function (o) {
          var e = o[0] * (c[3] - R) + o[2] * R, f = o[1] * (LEG_T - R) + o[3] * R, ns = [0, 1, 2].map(function (m) { return wd[m] * o[2] + nn[m] * o[3]; });
          return { p: [0, 1, 2].map(function (m) { return [c[0], c[1], sd * c[2]][m] + wd[m] * e + nn[m] * f; }), n: ns, c: mix3(GW, DIM, clamp(ns[1] * 1.6, 0, 1) * ease01((1.43 - c[2]) / 0.2)) };      // (its top is in the shade under the skin's bulge: HOOD)
        }));
      }
      for (i = 0; i < N; i++) for (j = 0; j < O.length; j++) { k = (j + 1) % O.length; [rows[i][j], rows[i + 1][j], rows[i + 1][k], rows[i][j], rows[i + 1][k], rows[i][k]].forEach(function (q) { b.v(q.p, q.n, q.c); }); }
      // the tire's placard on the leg's outer face, a little above the wheel: INFLATE TO 40 psi, to be read from outside (from the user's video of a sister airplane)
      (function () {
        var u0 = 0.715, m = mainLeg(u0), a = mainLeg(u0 - 0.02), z = mainLeg(u0 + 0.02), up = norm3([a[0] - z[0], a[1] - z[1], sd * (a[2] - z[2])]), rt = [sd, 0, 0], kk = dot3(rt, up); rt = norm3(addScaled(rt, up, -kk));
        var nn = cross(rt, up), BK = hex("#1c1f22"), PW = 0.048, PH = 0.0255;
        function put(o) { return function (u, v) { var c = mainLeg(u0 - v / 2.62); return { p: [0, 1, 2].map(function (i) { return [c[0] - 0.042, c[1], sd * c[2]][i] + rt[i] * u + nn[i] * (LEG_T + o); }), n: nn }; }; }
        function plate(w, h, r, o, c) {
          var R = roundPoly([[-w, -h], [w, -h], [w, h], [-w, h]], r), M = put(o)(0, 0);
          R.forEach(function (p, i) { var q = R[(i + 1) % R.length], A = put(o)(p[0], p[1]), B = put(o)(q[0], q[1]); [M, A, B].forEach(function (t) { b.v(t.p, t.n, c); }); });
        }
        plate(PW, PH, 0.006, 0.0016, BK); plate(PW - 0.0018, PH - 0.0018, 0.0048, 0.0022, hex("#f3f5f6"));
        letters(b, "INFLATE TO", 0.0102, 0.0008, function (u, v) { return put(0.0028)(u, v + 0.0055); }, BK, 0.2); letters(b, "40 psi", 0.0155, 0.0014, function (u, v) { return put(0.0028)(u, v - 0.0175); }, BK, 0.2);
      })();
      [[0, [0, 0, -sd]], [N, [0, -1, 0]]].forEach(function (e) { var c = mainLeg(e[0] / N); for (j = 0; j < O.length; j++) b.tri([c[0], c[1], sd * c[2]], rows[e[0]][j].p, rows[e[0]][(j + 1) % O.length].p, GW, e[1]); });
      // the two bolts: under the bar a washer, the nut and the bolt's end
      [-0.088, 0.088].forEach(function (dx) {
        var p = [0.6 + dx, mainLeg(0)[1] - LEG_T * 1.01 - 0.147 * dx, sd * 1.045], dn = norm3([-0.147, -1, 0]), NU = hex("#5d6166"), TH = hex("#4a4d52");
        lathe(b, p, add(p, dn, 0.007), [[0, 0.035], [0.8, 0.035], [1, 0.0335], [1, 0.02]], hex("#777c81"), 30); hexNut(b, add(p, dn, 0.007), dn, 0.0325, 0.031, NU, 0.2 + dx * 4);
        var th = []; for (k = 0; k <= 6; k++) th.push([k / 7, k % 2 ? 0.015 : 0.0166]); th.push([0.95, 0.0148], [1, 0.013], [1, 0.0005]); lathe(b, add(p, dn, 0.037), add(p, dn, 0.058), th, TH, 20);
      });
    });

    /* --- Belly, further back: a swept white antenna, hollowed behind (from the user's photo from the left side: its place, its outline and its maker's name in
       blue). On N388EA, which has a second COM radio, a thin steel rod leans back out of its tip and bends level: BELLY_ROD. The user said the real one had none
       before that photo, so the other airplanes don't get it --- */
    (function () {
      var WHT = hex("#f0f2f1"), LT = [[-2.8, -1.09, -3.175, -1.012, 0.045], [-2.83, -1.096, -3.158, -1.02, 0.037], [-2.866, -1.112, -3.137, -1.039, 0.031], [-2.903, -1.132, -3.108, -1.068, 0.0275], [-2.941, -1.163, -3.091, -1.101, 0.025], [-2.988, -1.198, -3.086, -1.141, 0.0225],
        [-3.037, -1.236, -3.1, -1.183, 0.02], [-3.081, -1.268, -3.125, -1.226, 0.0175], [-3.117, -1.294, -3.15, -1.265, 0.015], [-3.13, -1.303, -3.158, -1.279, 0.0125], [-3.136, -1.302, -3.156, -1.286, 0.0005]]; LT = dense(LT, 3); var n = LT.length - 1;
      function P(k, a, g) { var q = LT[k], h = Math.cos(a), f = (1 + h * (1 + (g || 0))) / 2; return [lerp(q[2], q[0], f), lerp(q[3], q[1], f), (q[4] + (g || 0) * 0.16) * Math.sin(a)]; }
      b.surf(n, 32, function (u, v) { var k = Math.round(u * n), p = P(k, v * Math.PI * 2); if (k < 1) p[1] = under(p[0], p[2], 0).p[1] + 0.012; return p; }, WHT);
      for (var i = 0; i < 32; i++) {                      // the dark line round its foot
        var Q = [[i, 0], [i + 1, 0], [i + 1, 0.035], [i, 0.035]].map(function (q) { return footAt(function (k, a) { var p = P(k, a); if (k < 1) p[1] = under(p[0], p[2], 0).p[1] + 0.012; return p; }, n, q[0] / 32 * Math.PI * 2, (q[1] ? 0.0045 : -0.0015)); });
        [0, 1, 2, 0, 2, 3].forEach(function (k) { b.v(Q[k].p, Q[k].n, hex("#55524c")); });
      }
      [-1, 1].forEach(function (sd) { letters(b, "Comant", 0.0205, 0.0014, function (u, v) { return { p: [-2.985 + sd * u, -1.121 + v + u * sd * -0.12, sd * 0.0275], n: [0, -0.2, sd * 0.98] }; }, hex("#5490ab"), 0.16); });
      BELLY_ROD = new Builder();
      var T = bend([[-3.142, -1.29, 0], [-3.25, -1.385, 0], [-3.36, -1.483, 0], [-3.44, -1.555, 0], [-3.5, -1.603, 0], [-3.56, -1.636, 0], [-3.64, -1.655, 0], [-3.8, -1.664, 0], [-4.05, -1.667, 0], [-4.28, -1.668, 0]], 40), e = T.length - 1;
      tube(BELLY_ROD, T, 0.0062, hex("#7f8483"), 10); ellipsoid(BELLY_ROD, T[e], 0.0085, 0.008, 0.008, hex("#7f8483"));
      lathe(BELLY_ROD, [-3.138, -1.287, 0], [-3.165, -1.311, 0], [[0, 0.0165], [0.7, 0.0145], [1, 0.0095]], hex("#dfe1df"), 16);
    })();
    // The static ports, low on each side: a small red sticker with light letters round a white ring, the hole in its middle (from the user's photo)
    [-1, 1].forEach(function (sd) {
      var C = at(-2.86, -0.92, sd * 0.73), R = 0.047, RD = hex("#a81e2b"), WH = hex("#eeedea");
      ring(C, 0, R, RD, 0.004); ring(C, R * 0.35, R * 0.56, WH, 0.0055); ring(C, 0, R * 0.2, WH, 0.0055); ring(C, 0, R * 0.06, hex("#141414"), 0.007);
      about(C, "STATIC PORT", R * 0.27, 0.0011, R * 0.635, Math.PI / 2, hex("#f0dcdc"), 0.0055); about(C, "DO NOT COVER", R * 0.24, 0.001, R * 0.65, -Math.PI / 2, hex("#f0dcdc"), 0.0055, true);
      if (sd < 0) PORT = { p: C.p, n: C.n };
    });
    // The outside air temperature probe: a short metal stem out of a black washer, on the left side
    // (its place from the user's preflight video: beside the flaperon's inner end, high up)
    var oat = NECK.side(-0.76, 1.6); oat = OAT = { p: add([oat.p[0], oat.p[1], -oat.p[2]], [oat.n[0], oat.n[1], -oat.n[2]], 0.002), n: [oat.n[0], oat.n[1], -oat.n[2]] };
    oat.d = norm3([-0.14, -0.85, -0.5]);          // (which way the stem points: down along the side, clear of the flaperon when that comes down)
    oat.w = norm3(addScaled(oat.n, oat.d, 0.7));     // (and its washer, tilted down on the round edge)
    lathe(b, add(oat.p, oat.w, -0.025), add(oat.p, oat.w, 0.012), [[0, 0.05], [0.85, 0.05], [1, 0.046], [1, 0.001]], hex("#17191b"), 32);
    lathe(b, add(oat.p, oat.w, 0.008), add(oat.p, oat.d, 0.034), [[0, 0.036], [1, 0.033], [1, 0.001]], hex("#1f2224"), 24);
    hexNut(b, add(oat.p, oat.d, 0.03), oat.d, 0.0285, 0.052, hex("#4d5154"), 0.3);
    lathe(b, add(oat.p, oat.d, 0.07), add(oat.p, oat.d, 0.192), [[0, 0.0165], [0.14, 0.0165], [0.2, 0.0118], [0.94, 0.0118], [0.985, 0.009], [1, 0.0005]], MET, 20);
    // The tail skid (from the user's photo of the rudder and the sister airplanes' photos): a plate standing upright under the end of the boom, swept back,
    // with rounded corners; a white block bolted on near its top, and through its lower hole a black eyebolt with its ring lying nearly flat on the left:
    // the tiedown (TAIL_RING)
    (function () {
      var P = roundPoly([[-11.8, -0.24], [-11.835, -0.4], [-12.1, -0.633], [-12.34, -0.633], [-12.49, -0.553], [-12.16, -0.24]], 0.035), T = 0.011, PC = hex("#e3e6e6"), BK = hex("#141517"), m = [-12.13, -0.45], R = TAIL_RING, i;
      for (i = 0; i < P.length; i++) {
        var p = P[i], q = P[(i + 1) % P.length], n = norm3([p[1] - q[1], q[0] - p[0], 0]); if (n[0] * (p[0] - m[0]) + n[1] * (p[1] - m[1]) < 0) n = [-n[0], -n[1], 0];
        [1, -1].forEach(function (f) { b.tri([m[0], m[1], f * T], [p[0], p[1], f * T], [q[0], q[1], f * T], PC, [0, 0, f]); });
        b.quad([p[0], p[1], -T], [q[0], q[1], -T], [q[0], q[1], T], [p[0], p[1], T], n, hex("#f1f3f3"));
      }
      b.box(-12.122, -0.386, 0, 0.056, 0.062, 0.1, hex("#f4f6f8"));
      lathe(b, [R[0], -0.545, 0.05], [R[0], -0.545, -0.075], [[0, 0.001], [0, 0.028], [0.12, 0.033], [0.3, 0.033], [0.3, 0.02], [0.7, 0.02], [0.7, 0.04], [0.92, 0.04], [1, 0.03], [1, 0.001]], BK, 22);
      b.surf(30, 14, function (u, v) { var a = u * Math.PI * 2, q = v * Math.PI * 2, r = 0.052 + 0.022 * Math.cos(q), z = r * Math.sin(a); return [R[0] + r * Math.cos(a), R[1] + 0.022 * Math.sin(q) + z * 0.37, R[2] + z]; }, BK);
    })();

    /* --- Cowling: seams and fasteners, oil and coolant door, inlets and outlets --- */
    var ring = [], edge = [], low = BODY_F.deg(4.35, -1.45, BODY_F.half(4.35, -1.45)), GAP2 = hex("#878e95"), LIP = hex("#ffffff");
    for (var dg = 0; dg <= 60; dg++) { var rd = lerp(low, 180 - low, dg / 60), rx = COWL_BACK(BODY_F.point(4.36, rd * Math.PI / 180)[1]); ring.push([rx, rd]); edge.push([rx + 0.0072, rd]); }
    skinLine(ring, 0.0056, GAP2); skinLine(edge, 0.009, LIP);                 // cowling to firewall, down to the scoop's end: a thin gap, and the cowling's edge bright in front of it
    function halfDeg(x, y) { return Math.asin(clamp(bodySn(x, y), -1, 1)) * 180 / Math.PI; }
    [1, -1].forEach(function (sd) {                                           // upper and lower halves, meeting just above the blue line
      var P = [], k, x, h, a = Math.asin((COWL_SEAM(NOSE.x) - NOSE.y) / 0.607);
      for (k = 0; k <= 150; k++) { x = lerp(4.35, NOSE.x, 1 - Math.pow(1 - k / 150, 1.6)); h = halfDeg(x, COWL_SEAM(x)); P.push(skin(x, sd > 0 ? h : 180 - h, lerp(0.012, 0.003, ease01((x - 4.6) / 1.2)))); }
      for (k = 1; k <= 8; k++) { h = cowlLip(k * 0.09, sd > 0 ? a : Math.PI - a); P.push({ p: add(h.p, h.n, 0.002), n: h.n }); }
      ribbon(P, 0.0065, hex("#4c5258"));
    });
    // The cowling's screws (from the user's photos): a round cap with a hole for the key, standing in a dished washer
    function capScrew(p, n) { capHead(b, p, n, 1); }
    function screw(x, deg) { var S = skin(x, deg, 0.001); capScrew(S.p, S.n); }
    [4.85, 5.37, 5.895, 6.298].forEach(function (x) { var h = halfDeg(x, COWL_SEAM(x) + (x > 6 ? 0.04 : 0.06)); screw(x, h); screw(x, 180 - h); });
    [0, 0.363, 0.73].forEach(function (z) { [1, -1].forEach(function (sd) { var x = COWL_BACK(skinTop(4.44, z)) + 0.042; if (z || sd > 0) screw(x, BODY_F.deg(x, skinTop(x, z), sd * z)); }); });      // all along its back edge: over the top
    [0.355, 0.048, -0.322, -0.8, -1.15].forEach(function (y) { [1, -1].forEach(function (sd) { var x = COWL_BACK(y) + 0.036; screw(x, BODY_F.deg(x, y, sd * BODY_F.half(x, y))); }); });      // and down the sides
    // ... and the windshield's, dark ones: one in the middle, then one every 2.8 inches along its black border, round the corner and up along the posts; and a row
    // along its back edge, on top of the wing
    (function () {
      var up = ontoWing(function (x, a) { return BODY_F.point(x, a); }), E = [], x, i, L, at = 0.235, WS = hex("#565b62"), WD = hex("#15171a");
      function put(e) {
        var n = cross3(vsub(up(e.x + 0.01, e.a), up(e.x - 0.01, e.a)), vsub(up(e.x, e.a + 0.002), up(e.x, e.a - 0.002))); n = norm3(n); if (n[1] * 2 + n[2] < 0) n = [-n[0], -n[1], -n[2]];
        [1, -1].forEach(function (sd) { if (sd < 0 && e.p[2] < 0.01) return; var m = [n[0], n[1], sd * n[2]]; screwHead(b, addScaled([e.p[0], e.p[1], sd * e.p[2]], m, 0.002), m, 0.0195, 0.0084, WS, WD); });
      }
      for (x = 4.4; x > 1.86; x -= 0.001) {                 // (just inside the glass's edge: the first point that far in, coming up the side)
        var o = WIN_SEAL / 2 * borderK(x), y0 = Math.min(SHIELD(x) - 0.08, 1.4), lo = BODY_F.deg(x, y0, BODY_F.half(x, y0)) * D2R, hi = Math.PI / 2, m, q = up(x, hi);
        if (windowF(q[0], q[1], q[2]) < o) continue;
        for (i = 0; i < 36; i++) { m = (lo + hi) / 2; q = up(x, m); if (windowF(q[0], q[1], q[2]) < o) lo = m; else hi = m; }
        E.push({ x: x, a: hi, p: up(x, hi) });
      }
      put({ x: E[0].x, a: Math.PI / 2, p: up(E[0].x, Math.PI / 2) }); L = E[0].p[2];
      for (i = 1; i < E.length; i++) { L += vlen(vsub(E[i].p, E[i - 1].p)); if (L >= at) { put(E[i]); at += 0.235; } }
      [0, 0.267, 0.533, 0.8, 1.065, 1.322].forEach(function (z) {
        (z ? [1, -1] : [1]).forEach(function (sd) { var x = GLASS_X, d = 0.03; while (x < GLASS_X + 0.12 && windowF(x, Math.max(BODY_F.roof(x, z) + wingRise(x, 1.8, z), wingSkin(x, z, 1) + 0.003) + 0.002, z) < WIN_SEAL / 2 * SHIELD_K) x += 0.001; var n = norm3([-(wingSkin(x + d, z, 1) - wingSkin(x - d, z, 1)), 2 * d, -sd * (wingSkin(x, z + d, 1) - wingSkin(x, z - d, 1))]); screwHead(b, [x, Math.max(BODY_F.roof(x, z) + wingRise(x, 1.8, z), wingSkin(x, z, 1) + 0.003) + 0.002, sd * z], n, 0.02, 0.0084, MET, D); });
      });
    })();
    // The oil door, on the right of the cowling near its back edge (from a photo of a sister airplane; how it opens and what's behind it: the user's video of
    // another one): a round flap, flush, with a small slot near its back edge for its latch, hinged with a tape at its front edge, so it swings forward. The flap, the oil tank's
    // cap and the dipstick move (OIL); what you see through the hole is oilBay
    var OX = 4.78, OR_ = 0.25, OD = BODY_F.deg(OX, 0.12, BODY_F.half(OX, 0.12)), ORD = OR_ / (vlen(vsub(skin(OX, OD + 5, 0).p, skin(OX, OD - 5, 0).p)) / 10);
    function oilAt(X, Y, o) { return skin(OX + X, OD + Y / OR_ * ORD, o); }           // X feet ahead of the door's middle and Y up from it, along the skin
    var oGap = new Builder(), oTape = [new Builder(), new Builder()];                                                        // the hairline round the shut door (drawn only then)
    (function () {
      function g(i, k) { var a = i / 128 * Math.PI * 2; return oilAt(k * OR_ * Math.cos(a), k * OR_ * Math.sin(a), 0.005); }
      for (var i = 0; i < 128; i++) [[i, 0.99], [i + 1, 0.99], [i + 1, 1.0095], [i, 0.99], [i + 1, 1.0095], [i, 1.0095]].forEach(function (q) { var v = g(q[0], q[1]); oGap.v(v.p, v.n, hex("#9ba1a8")); });
      // the rounded lip the flap lies on, round the hole
      var LP = [[1.003, 0.0015], [0.99, 0.0042], [0.97, 0.0055], [0.945, 0.0055], [0.925, 0.0042], [0.915, 0.0005], [0.915, -0.012]];
      turned(b, LP.length - 1, 96, function (u, v, k) { var a = v * Math.PI * 2; return oilAt(LP[k][0] * OR_ * Math.cos(a), LP[k][0] * OR_ * Math.sin(a), LP[k][1]).p; }, function () { return hex("#f1f3f5"); }, -1);
    })();
    var lid = new Builder();
    lid.surf(6, 48, function (u, v) {                                           // the hole itself
      var a = v * Math.PI * 2; return skin(OX + u * OR_ * 0.92 * Math.cos(a), OD + u * ORD * 0.92 * Math.sin(a), 0.003).p;
    }, hex("#08090a"));
    var flap = new Builder(), OW = hex("#f4f6f8"), FP = [[0.0001, 0.0105], [0.35, 0.0105], [0.7, 0.0105], [0.93, 0.0105], [0.972, 0.0101], [0.984, 0.0088], [0.988, 0.0066], [0.982, 0.0045]];
    turned(flap, FP.length - 1, 96, function (u, v, k) { var a = v * Math.PI * 2; return oilAt(FP[k][0] * OR_ * Math.cos(a), FP[k][0] * OR_ * Math.sin(a), FP[k][1]).p; }, function () { return OW; }, 1);
    // its inside: silver insulation foil in a fine square weave; near the hinge an oval hollow is pressed into it, and it's crumpled over the latch
    (function () {
      function lump(X, Y) { return Math.exp(-Math.pow(Math.pow((X + 0.182) / 0.05, 2) + Math.pow((Y + 0.005) / 0.09, 2), 1.8)); }
      function dent(X, Y) { var c = 0.968, n = -0.25, x = X - 0.132, y = Y + 0.025; return Math.hypot((x * c + y * n) / 0.072, (y * c - x * n) / 0.112); }      // (1 = on its edge)
      function up(X, Y) {                           // how far it stands up off the flap there
        var l = lump(X, Y), e = dent(X, Y); return 0.026 * l * (1 + 0.2 * Math.sin(X * 131 + Y * 57) * Math.sin(Y * 118 - X * 43)) + 0.0045 * Math.exp(-Math.pow((e - 1.03) / 0.1, 2)) + 0.0012 * Math.sin(X * 41 + 1) * Math.sin(Y * 37);
      }
      function at(X, Y, o) { return oilAt(X, Y, 0.0045 - up(X, Y) - (o || 0)).p; }
      function lit(X, Y) { var n = norm3(cross3(vsub(at(X + 0.003, Y), at(X - 0.003, Y)), vsub(at(X, Y + 0.003), at(X, Y - 0.003)))), m = oilAt(X, Y, 0).n; return dot3(n, m) > 0 ? [-n[0], -n[1], -n[2]] : n; }
      function tone(X, Y) { var e = dent(X, Y), l = lump(X, Y); return (1 - 0.3 * Math.exp(-Math.pow((e - 0.93) / 0.07, 2)) - (e < 1 ? 0.05 : 0)) * (1 - l * (0.24 + 0.2 * Math.sin(X * 170 + Y * 95) * Math.sin(Y * 150 - X * 60) - 0.26 * clamp(Y / 0.05, -1, 1))); }
      var R = OR_ * 0.983, i, j, W = 0.0178, H = 0.0092, k = 0, DM = [[0, 1, 0.74], [0.5, 0, 0.72], [0, -1, 0.56], [-0.5, 0, 0.62]];
      function held(q) { var l = Math.hypot(q[0], q[1]), m = l > R ? R / l : 1; return [q[0] * m, q[1] * m]; }
      for (i = -27; i <= 27; i++) for (j = -15; j <= 15; j++) {      // the weave: a small raised diamond for every crossing, bright on its top
        var x = (j + (i & 1 ? 0.5 : 0)) * W, y = i * H, c; if (Math.hypot(Math.max(0, Math.abs(x) - W * 0.5), Math.max(0, Math.abs(y) - H)) > R) continue;
        k = (k * 73 + 41) % 251; c = 0.84 + 0.26 * k / 250;
        var V = [[0.03, 0.12, 1.2]].concat(DM).map(function (e) { var p = held([x + e[0] * W, y + e[1] * H]); return { p: at(p[0], p[1], e[2] > 1 ? 0.0012 : 0), n: lit(p[0], p[1]), c: shade(shade(hex("#d8d9d6"), c * e[2]), tone(p[0], p[1])) }; });
        for (var m = 0; m < 4; m++) [0, (m + 1) % 4 + 1, m + 1].forEach(function (e) { flap.v(V[e].p, V[e].n, V[e].c); });
      }
      // the latch: its slot (outside a dark one, from inside the light shows through it) and its pin, that reaches under the hole's edge
      function slot(o, w, h, c, s) {
        var P = roundPoly([[-w, -h], [w, -h], [w, h], [-w, h]], h * 0.9), m = oilAt(-0.127, 0.01, 0).n;
        P.forEach(function (p, i) { var q = P[(i + 1) % P.length]; flap.tri(oilAt(-0.127, 0.01, o).p, oilAt(-0.127 + p[0], 0.01 + p[1], o).p, oilAt(-0.127 + q[0], 0.01 + q[1], o).p, hex(c), [m[0] * s, m[1] * s, m[2] * s]); });
      }
      slot(0.0165, 0.0165, 0.0058, "#17191c", 1); slot(-0.004 - up(-0.1435, 0.01), 0.0165, 0.0058, "#dfe7f0", -1);
      flap.rod(oilAt(-0.195, 0.012, -0.028).p, oilAt(-0.248, 0.012, -0.016).p, 0.0085, hex("#c3c8cc"));
      // the tape it hangs on: whitish, from the hole's edge over to the foil. In two pieces that meet at the hinge, drawn only while the door is open
      var TP = hex("#e9ebeb"), a, d, n0 = oilAt(OR_, 0, 0).n, n1 = [-n0[0], -n0[1], -n0[2]];
      function strip(b, X0, o0, X1, o1, n) { b.quad(oilAt(X0, a, o0).p, oilAt(X1, a, o1).p, oilAt(X1, d, o1).p, oilAt(X0, d, o0).p, n, TP); }
      for (i = 0; i < 4; i++) { a = -0.04 + i * 0.02; d = a + 0.02; strip(oTape[0], 0.224, 0.0095, 0.25, 0.0105, n0); strip(oTape[1], 0.198, -0.0045, OR_ - 0.002, -0.0045, n1); strip(oTape[1], OR_ - 0.002, -0.0045, OR_, 0.0105, n1); }
    })();
    var stick = new Builder(), WIRE = hex("#9ea3a7"), sc = skin(OX, OD, -0.04).p, sn_ = norm3([0.02, 0.62, 0.78]),      // (it comes out slanting up)
      sx = norm3(vsub(skin(OX + 0.1, OD, 0).p, skin(OX - 0.1, OD, 0).p));
    (function () {                                                                    // its handle: the wire itself, bent to and fro
      function w(a, l) { return addScaled(addScaled(sc, sx, a), sn_, l); }
      tube(stick, bend([w(-0.055, -0.03), w(-0.056, 0.05), w(-0.045, 0.075), w(-0.03, 0.05), w(-0.028, -0.005), w(-0.012, -0.03), w(0, -0.05), w(0, -0.12), w(0, -0.3), w(0, -0.5)], 60), 0.0095, WIRE, 10);
    })();
    // ... in it a short flat piece, hardly wider, turned to where you look at it from (oil-stick), then the rod again down to its round tip: bare metal, a thin
    // film of oil on it up to between its two marks (from the user's video)
    var sw = norm3(cross([0.95, 0, 0.31], sn_)), sf = cross(sn_, sw), SP = [-0.49, -0.53, -0.548, -0.562, -0.575, -0.61, -0.635, -0.65, -0.665, -0.685, -0.72, -0.76, -0.775, -0.79, -0.805, -0.82, -0.9, -0.98, -0.99, -0.996, -1];
    stick.surf(SP.length - 1, 16, function (u, v) {
      var l = SP[Math.round(u * (SP.length - 1))], a = v * Math.PI * 2, f = ease01(clamp((-0.53 - l) / 0.04, 0, 1)) * ease01(clamp((l + 0.82) / 0.04, 0, 1)), t = l < -0.98 ? Math.sqrt(Math.max(0.0001, 1 - Math.pow((-0.98 - l) / 0.02, 2))) : 1;
      return addScaled(addScaled(addScaled(sc, sn_, l), sw, lerp(0.0095, 0.0135, f) * t * sgnPow(Math.cos(a), lerp(1, 0.5, f))), sf, lerp(0.0095, 0.006, f) * t * sgnPow(Math.sin(a), lerp(1, 0.5, f)));
    }, function (p, u) { return mix3(hex("#b4b8ba"), hex("#b0963f"), ease01(clamp((-0.63 - SP[Math.round(u * (SP.length - 1))]) / 0.045, 0, 1))); });
    [-0.585, -0.735].forEach(function (q) {                                            // the marks: max, min
      [1, -1].forEach(function (f) { var a = addScaled(addScaled(sc, sn_, q + 0.006), sf, f * 0.0072), c = addScaled(addScaled(sc, sn_, q - 0.006), sf, f * 0.0072); stick.quad(addScaled(a, sw, -0.0125), addScaled(a, sw, 0.0125), addScaled(c, sw, 0.0125), addScaled(c, sw, -0.0125), [sf[0] * f, sf[1] * f, sf[2] * f], hex("#15171a")); });
    });
    var ocap = new Builder(), TC = OILTANK.top;                                        // the tank's cap: metal, with a ridge across it to turn it by
    lathe(ocap, TC, [TC[0], TC[1] + 0.05, TC[2]], [[0, 0.1], [0.1, 0.112], [0.75, 0.112], [0.95, 0.106], [1, 0.094], [0.93, 0.09], [0.9, 0.0001]], hex("#73787c"), 40);
    ocap.surf(16, 28, function (u, v) { var a = v * Math.PI * 2, t = 2 * u - 1, r = 0.042 * (1 - 0.4 * t * t) * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t), 10)), 0.5), l = t * 0.104; return [TC[0] + 0.94 * l - 0.34 * r * Math.cos(a), TC[1] + 0.044 + 0.036 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t), 5)), 0.5) * Math.max(0, Math.sin(a)) + 0.002, TC[2] + 0.34 * l + 0.94 * r * Math.cos(a)]; }, hex("#7f8488"));
    OIL = { flap: flap, stick: stick, lid: lid, gap: oGap, tape: oTape[0], tape2: oTape[1], cap: ocap, top: TC, sc: sc, n: sn_, at: skin(OX, OD, 0.02).p, r: OR_, out: 1.08, max: addScaled(sc, sn_, -0.585), min: addScaled(sc, sn_, -0.735), side: sw,
            H: { p: skin(OX + OR_, OD, 0.0105).p, axis: norm3(vsub(skin(OX + OR_, OD + ORD * 0.4, 0).p, skin(OX + OR_, OD - ORD * 0.4, 0).p)) } };
    // The channel on top (CHAN): one skin from edge to edge, over the rounded edges, down its walls and across its floor, a little darker down in it; at its back
    // the black opening with the radiator's fins showing in its upper half, under the raised hood's rounded lip
    (function () {
      var WH = hex("#f4f6f8"), IN = hex("#aab2ba"), DK = hex("#07080a"), FIN = hex("#1b1d20"), n0 = b.d.length, i, j, H = 0.315;
      function across(x, j) {
        var p = across0(x, j); p[1] = lerp(p[1], skinTop(x, p[2]) - 0.0006, ease01(clamp((x - 6.24) / 0.062, 0, 1))); return p;
      }
      function across0(x, j) {
        var sd = j < 15 ? -1 : 1, k = j < 15 ? j : 30 - j, r = CHAN.r(x), h = CHAN.hw(x), t = skinTop(x, h + r) - 0.0006, D = Math.max(0.0005, t - CHAN.floor(x)), q;
        if (!k) return [x, skinTop(x, h + r + 0.008) - 0.0006, sd * (h + r + 0.008)];
        // down from the skin at h + r: round over the edge, down the wall (its foot 0.02 farther in where it's deep), round into the floor
        var W = Math.min(0.02, D * 0.12), l = Math.hypot(W + 0.004, D), a = Math.min(r, l * 0.5), f = Math.min(0.03, l * 0.45), ux = (W + 0.004) / l, uy = D / l;
        function bent(P, Q, S, q) { var m = 1 - q; return [x, t - (m * m * P[1] + 2 * m * q * Q[1] + q * q * S[1]), sd * (m * m * P[0] + 2 * m * q * Q[0] + q * q * S[0])]; }
        if (k < 7) return bent([h + r, 0], [h + 0.004, 0], [h + 0.004 - a * ux, a * uy], (k - 1) / 5);
        if (k < 12) return bent([h - W + f * ux, D - f * uy], [h - W, D], [h - W - f, D], (k - 7) / 4);
        return [x, t - D, sd * (h - W - f) * (15 - k) / 4];
      }
      turned(b, 49, 30, function (u, v, i, j) { if (i < 49) return across(i < 14 ? CHAN.xf + 0.012 - 0.0065 * i : i < 39 ? lerp(CHAN.xf - 0.079, CHAN.foot, (i - 14) / 24) : lerp(CHAN.foot, CHAN.xb, (i - 38) / 10), j); var p = across(CHAN.xb, j); return [p[0] - 0.03, p[1] - 0.014, p[2]]; }, function () { return WH; }, 1, true);
      for (i = n0; i < b.d.length; i += 11) {
        var x = b.d[i], y = b.d[i + 1], z = Math.abs(b.d[i + 2]), t = clamp((skinTop(x, CHAN.hw(x)) - y) / 0.2, 0, 1), c = mix3(WH, IN, 0.55 * t);
        b.d[i + 6] = c[0]; b.d[i + 7] = c[1]; b.d[i + 8] = c[2];
      }
      // the opening's face: leaning back from the floor's end up to the lip, arched on top
      function brow(s) { return SWELL.up(CHAN.xb, s * H); }
      function face(t, s, o) {                     // t: from its foot up; o: that far in front of it
        var x = lerp(CHAN.foot, 5.39, t), w = CHAN.hw(Math.max(x, CHAN.xb)) + 0.005, y = lerp(0.141, 0.462, t), z = s * w, top = skinTop(CHAN.xb, z) + brow(z / H) - 0.012;
        return [x + (o || 0) * 0.885, Math.min(y, top) + (o || 0) * 0.465, z];
      }
      for (i = 0; i < 16; i++) for (j = 0; j < 24; j++) b.quad(face(i / 16, j / 12 - 1, 0.012), face((i + 1) / 16, j / 12 - 1, 0.012), face((i + 1) / 16, (j + 1) / 12 - 1, 0.012), face(i / 16, (j + 1) / 12 - 1, 0.012), [0.885, 0.465, 0], DK);
      for (i = 0; i < 8; i++) { var f = 0.566 + i * 0.0443; for (j = 0; j < 12; j++) { var S = f < 0.66 ? 0.9 : 0.97; b.quad(face(f, (j / 6 - 1) * S, 0.016), face(f + 0.011, (j / 6 - 1) * S, 0.016), face(f + 0.011, ((j + 1) / 6 - 1) * S, 0.016), face(f, ((j + 1) / 6 - 1) * S, 0.016), [0.885, 0.465, 0], FIN); } }
      // the hood behind it (SWELL), in the skin's place from edge to edge, and its lip: that curls round and under, to a point at each end
      n0 = b.d.length; turned(b, 40, 72, function (u, v, i) {
        var g = v * 2 - 1, t = Math.min(1, i / 28), x = lerp(SWELL.x, CHAN.xb, t), z = g * (1.35 - 0.35 * g * g) * (SWELL.edge(x) + 0.012), y = skinTop(x, z) + SWELL.up(x, z);
        if (i < 29) return [x, y, z];
        var r = Math.abs(z) > H ? 0 : 0.0135 * Math.sqrt((H - Math.abs(z)) / (H - Math.abs(z) + 0.02)), q = lerp(0.25, Math.PI, Math.min(1, (i - 28) / 10));
        return [x + r * (Math.sin(q) - 0.247) - (i > 38 ? (i - 38) * 0.025 : 0), y - r * (0.969 - Math.cos(q)) - (i > 38 ? 0.003 : 0), z];
      }, function (i) { return i < 38 ? WH : DK; }, -1, true);
      for (i = n0; i < b.d.length; i += 11) if (b.d[i] < SWELL.x + 0.001 || Math.abs(b.d[i + 2]) > SWELL.edge(b.d[i]) + 0.003) b.d[i + 1] -= 0.002;      // (its very edge just under the skin round it)
      [-1, 1].forEach(function (sd) {                                        // (its corners: closed between the wall's upper edge and the lip)
        for (i = 0; i < 6; i++) { var A = across(CHAN.xb, sd < 0 ? 1 + i : 29 - i), B = across(CHAN.xb, sd < 0 ? 2 + i : 28 - i), u = function (p) { return [p[0] - 0.003, Math.max(p[1], skinTop(p[0], p[2]) + SWELL.up(p[0], p[2])), p[2]]; }; b.quad([A[0] - 0.003, A[1], A[2]], [B[0] - 0.003, B[1], B[2]], u(B), u(A), norm3([0.8, 0.5, -0.3 * sd]), WH); }
      });
    })();
    // The scoop under the cowling: SCOOP. Its white skin outside the cowling's own, from the thin edge of its open back end to its mouth's rounded lip; dark inside
    (function () {
      var DK = hex("#0c0e10"), WH = hex("#f4f6f8"), o = new Builder(), d = new Builder(), i;
      turned(o, SCOOP.rows - 1, 128, function (u, v, k) { return SCOOP.skin(k, v * Math.PI * 2); }, function (k) { return k < SCOOP.dark - 2 ? WH : DK; }, 1);
      turned(o, 1, 128, function (u, v, k) { return SCOOP.point(SCOOP.x0, v * Math.PI * 2, k ? 0 : 0.008); }, function () { return hex("#dfe2e5"); }, 1);      // (its back edge: thin and square)
      turned(o, 1, 128, function (u, v, k) { return SCOOP.point(SCOOP.x0 + (k ? 0 : 0.01), v * Math.PI * 2, k ? 0.008 : 0.019); }, function () { return DK; }, 1);
      clipTris(o, function (x, y, z) { return x > 5.97 || y > -1.545 && y < -1.39 && x > 5.8 && Math.abs(z) < 0.41 ? 1 : BODY_F.how(x, y, z) - 1; }, 0, 1e9, b);
      turned(d, 24, 96, function (u, v) { return SCOOP.point(lerp(SCOOP.x0 + 0.009, 5.6, u), v * Math.PI * 2, 0.018); }, function () { return DK; }, -1);
      turned(d, 1, 96, function (u, v, k) { return k ? [5.6, -1.47, 0] : SCOOP.point(5.6, v * Math.PI * 2, 0.018); }, function () { return DK; }, -1);
      clipTris(d, function (x, y, z) { return Math.max(x - SCOOP.back, BODY_F.how(x, y, z) - 0.995); }, 0, 1e9, b);
      // where it meets the cowling: not a sharp crease but a soft hollow, tight along the sides and broad in front under the spinner (from the user's photo of the
      // front). W: that crease, from the airplane's right rear round the front to its left rear: { c: the point, P, Q: where the hollow leaves the cowling and the scoop }
      (function () {
        function at(k, a) { return SCOOP.skin(k, a); }
        function g(k, a) { var p = at(k, a); return BODY_F.how(p[0], p[1], p[2]) - 1; }
        function onto(p) { var s = BODY_F.at(p[0]), h = BODY_F.how(p[0], p[1], p[2]); return [p[0], s.cy + (p[1] - s.cy) / h, p[2] / h]; }
        function dot(a, c) { return a[0] * c[0] + a[1] * c[1] + a[2] * c[2]; }
        var L = [], k = 0.002, a, lo = -0.7, hi = Math.PI / 2, i, j, m, D = [1, 0], KU = 0.05, H = 0.02, NT = 12;      // (KU: feet for a step of k)
        for (i = 0; i < 30; i++) { m = (lo + hi) / 2; if (g(k, m) > 0) lo = m; else hi = m; } a = lo;
        for (i = 0; i < 300; i++) {
          L.push([k, a]);
          var e = 0.004, gk = (g(k + e / KU, a) - g(k - e / KU, a)) / (2 * e), ga = (g(k, a + e) - g(k, a - e)) / (2 * e), T = [-ga, gk], l = Math.hypot(T[0], T[1]); if (T[0] * D[0] + T[1] * D[1] < 0) l = -l; D = [T[0] / l, T[1] / l];
          var h = H / (vlen(vsub(at(k + D[0] * 0.01 / KU, a + D[1] * 0.01), at(k, a))) / 0.01); k += D[0] * h / KU; a += D[1] * h;
          for (j = 0; j < 3; j++) { gk = (g(k + e / KU, a) - g(k - e / KU, a)) / (2 * e); ga = (g(k, a + e) - g(k, a - e)) / (2 * e); m = g(k, a) / (gk * gk + ga * ga); k -= gk * m / KU; a -= ga * m; }
          if (a >= Math.PI / 2 - 0.01) break;
        }
        L = L.filter(function (q) { return q[1] < Math.PI / 2 - 0.004; });
        lo = 30; hi = 44; for (i = 0; i < 30; i++) { m = (lo + hi) / 2; if (g(m, Math.PI / 2) < 0) lo = m; else hi = m; } L.push([lo, Math.PI / 2]);
        // L feet along the cowling's skin from p, setting off toward d: no farther than its front edge, and clear of the leaf-shaped openings
        function along(p, d, L) {
          var n = Math.max(1, Math.round(L / 0.008)), i, m, q;
          for (i = 0; i < n; i++) { m = BODY_F.normal(p); d = norm3(addScaled(d, m, -dot(d, m))); q = onto(addScaled(p, d, L / n)); if (q[0] > NOSE.x - 0.02 || q[0] > 6 && LEAF.far(q[0], q[1], q[2]) < 0.062) break; p = q; }
          return { p: p, l: L * i / n };
        }
        function alongScoop(k, a, d, L) {          // the same on the scoop's skin: from the point k, a
          for (var i = 0, n = Math.max(1, Math.round(L / 0.01)), f, A, B, E, r1, r2, dt; i < n; i++) {
            f = face(k, a); d = norm3(addScaled(d, f.n, -dot(d, f.n))); A = dot(f.k, f.k); B = dot(f.k, f.a); E = dot(f.a, f.a); r1 = dot(f.k, d) * L / n; r2 = dot(f.a, d) * L / n; dt = A * E - B * B;
            k += (r1 * E - r2 * B) / dt; a += (A * r2 - B * r1) / dt;
          }
          return [k, a];
        }
        function face(k, a) {                      // how the scoop's skin runs there, and which way it faces
          var pk = vsub(at(k + 0.05, a), at(k - 0.05, a)).map(function (q) { return q * 10; }), pa = vsub(at(k, a + 0.004), at(k, a - 0.004)).map(function (q) { return q * 125; });
          return { k: pk, a: pa, n: norm3(cross3(pk, pa)) };
        }
        var C = L.map(function (q) { return at(q[0], q[1]); }), sg = face(5, 0.5).n[2] < 0 ? -1 : 1, W = L.map(function (q, i) {
          var c = C[i], u = i < C.length - 1 ? norm3(vsub(C[i + 1], C[Math.max(0, i - 1)])) : [0, 0, -1], nb = BODY_F.normal(c), f = face(q[0], q[1]), ns = f.n.map(function (v) { return v * sg; });
          var fr = ease01((c[0] - 5.15) / 0.55), bw = ease01((c[0] - 5.68) / 0.16), fl = 1 - ease01((c[0] - 4.33) / 0.1), db = cross3(u, nb), ds = cross3(u, ns); if (dot(db, ns) < 0) db = db.map(function (v) { return -v; }); if (dot(ds, nb) < 0) ds = ds.map(function (v) { return -v; });
          var back = lerp(0.35, 1, ease01((c[0] - 4.36) / 0.25)), rb = lerp(lerp(0.032, 0.2, fr), 0.3, bw) * back + 0.04 * fl, rs = lerp(lerp(0.026, 0.105, fr), 0.175, bw) * back + 0.036 * fl;
          return { c: c, d: db, nb: nb, r: along(c, db, rb).l, q: alongScoop(q[0], q[1], ds, rs), n: norm3(addScaled(nb, ns, 1)) };
        });
        for (j = 0; j < 12; j++) { var lr = W.map(function (w) { return w.r; }); W.forEach(function (w, i) { w.r = (lr[Math.max(0, i - 1)] + 2 * lr[i] + lr[Math.min(W.length - 1, i + 1)]) / 4; }); var lq = W.map(function (w) { return w.q; }); W.forEach(function (w, i) { if (i && i < W.length - 1) w.q = [0, 1].map(function (c) { return (lq[i - 1][c] + 2 * lq[i][c] + lq[i + 1][c]) / 4; }); }); }
        W.forEach(function (w, i) { w.q[0] = lerp(L[i][0], w.q[0], ease01(i / 7)); w.Q = at(w.q[0], w.q[1]); });      // (at the back it ends along the scoop's own edge)
        W.forEach(function (w) { w.P = along(w.c, w.d, w.r).p; w.O = addScaled(along(w.c, w.d, w.r + 0.012).p, w.nb, -0.002); });
        W.forEach(function (w) {                   // A, B: how it sets off from the two skins, along each of them; R: a little farther down the scoop, just under its skin
          function toward(p, n) { var d = vsub(w.c, p); return norm3(addScaled(d, n, -dot(d, n))); }
          w.nP = BODY_F.normal(w.P); w.nQ = face(w.q[0], w.q[1]).n.map(function (v) { return v * sg; });
          var p = toward(w.P, w.nP), q = toward(w.Q, w.nQ), e = alongScoop(w.q[0], w.q[1], [-q[0], -q[1], -q[2]], 0.012); w.R = addScaled(at(e[0], e[1]), w.nQ, -0.002);
          w.A = addScaled(w.P, p, 0.62 * vlen(vsub(w.c, w.P))); w.B = addScaled(w.Q, q, 0.62 * vlen(vsub(w.c, w.Q)));
        });
        for (i = W.length - 2; i >= 0; i--) { var w = W[i], q = {}; ["c", "P", "O", "Q", "n", "A", "B", "R", "nP", "nQ"].forEach(function (key) { q[key] = [w[key][0], w[key][1], -w[key][2]]; }); W.push(q); }
        function bend(i, t) { var w = W[i]; return [0, 1, 2].map(function (c) { return (1 - t) * (1 - t) * ((1 - t) * w.P[c] + 3 * t * w.A[c]) + t * t * (3 * (1 - t) * w.B[c] + t * w.Q[c]); }); }
        function lit(i, t) {
          if (t <= 0 || t >= 1) return t > 0 ? W[i].nQ : W[i].nP;
          var w = W[i], d = [0, 1, 2].map(function (c) { return (1 - t) * (1 - t) * (w.A[c] - w.P[c]) + 2 * t * (1 - t) * (w.B[c] - w.A[c]) + t * t * (w.Q[c] - w.B[c]); }), n = norm3(cross3(d, vsub(bend(Math.min(W.length - 1, i + 1), t), bend(Math.max(0, i - 1), t))));
          return dot(n, w.n) < 0 ? [-n[0], -n[1], -n[2]] : n;
        }
        [["P", "O", 0], ["Q", "R", 1]].forEach(function (E) { for (i = 0; i < W.length - 1; i++) [[i, 0], [i + 1, 0], [i + 1, 1], [i, 0], [i + 1, 1], [i, 1]].forEach(function (q) { b.v(W[q[0]][E[q[1] ? 0 : 1]], lit(q[0], E[2]), WH); }); });      // (its edge goes on, down under the skin)
        [0, W.length - 1].forEach(function (i) { for (var j = 0; j < NT; j++) [W[i].c, bend(i, j / NT), bend(i, (j + 1) / NT)].forEach(function (p) { b.v(p, [-1, 0, 0], hex("#dfe2e5")); }); });      // (closed at its back end)
        for (i = 0; i < W.length - 1; i++) for (j = 0; j < NT; j++) {
          [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]].forEach(function (q) { b.v(bend(q[0], q[1] / NT), lit(q[0], q[1] / NT), WH); });
        }
      })();
      // the edge of the belly's skin over the open end, and up behind it the firewall, dark
      for (i = 0; i < 32; i++) {
        var z0 = lerp(-1.0, 1.0, i / 32), z1 = lerp(-1.0, 1.0, (i + 1) / 32), y0 = belly(SCOOP.back, z0), y1 = belly(SCOOP.back, z1);
        b.rod([SCOOP.back, y0 + 0.005, z0], [SCOOP.back, y1 + 0.005, z1], 0.005, WH);
        b.quad([SCOOP.back + 0.006, y0 + 0.01, z0], [SCOOP.back + 0.006, y1 + 0.01, z1], [SCOOP.back + 0.006, -1.3, z1], [SCOOP.back + 0.006, -1.3, z0], [1, 0, 0], DK);
      }
      // four thin metal strips hold its floor
      [-0.72, -0.36, 0.2, 0.56].forEach(function (z) { bar(b, [4.375, SCOOP.floor(4.38, z).p[1] + 0.01, z], [4.405, belly(4.4, z) + 0.03, z], 0.012, 0.05, hex("#8d949b"), [1, 0, 0]); var q = SCOOP.floor(4.41, z); screwHead(b, q.p, q.n, 0.026, 0.02, hex("#25282c"), hex("#0c0d0f")); });
      var TA = [4.46, belly(SCOOP.back, 0.1) - 0.11, 0.1], TC = [4.62, belly(SCOOP.back, 0.5) + 0.2, 0.5], tt = 1, tq = TC;
      while (tt < 2 && BODY_F.how(tq[0], tq[1], tq[2]) < 0.93 && SCOOP.how(tq[0], tq[1], tq[2]) < 1.3) { tt += 0.02; tq = vlerp(TA, TC, tt); }
      b.rod(TA, tq, 0.028, hex("#a4abb1"));
    })();
    // The leaf-shaped openings beside the spinner (LEAF): each with a raised rounded rim that curls in; the airplane's right one is open and dark inside, the left one
    // closed by a plate set a little back in it, all white (from the user's photo of the front)
    [1, -1].forEach(function (sd) {
      var N = 96, WH = hex("#f4f6f8"), DK = hex("#0b0d0f"), E = [], j, RC = 0.013, RB = [6.286, 0.609], n0;
      function on(x, t) {                          // the skin's point there
        var lo = -Math.PI / 2, hi = 0.7, m, p, k;
        for (k = 0; k < 26; k++) { m = (lo + hi) / 2; p = BODY_F.point(x, m); if (Math.atan2(NOSE.y - p[1], p[2]) > t * D2R) lo = m; else hi = m; }
        return [x, p[1], sd * p[2]];
      }
      function onto(p) { var s = BODY_F.at(p[0]), h = BODY_F.how(p[0], p[1], p[2]); return [p[0], s.cy + (p[1] - s.cy) / h, p[2] / h]; }
      function ring(t) { var p = on(NOSE.x, t), k = RB[1] / 0.607; return [RB[0], NOSE.y + (p[1] - NOSE.y) * k, p[2] * k]; }      // the back edge of the thin ring between it and the spinner's gap
      for (j = 0; j < N; j++) { var q = LEAF.at(j / N), p = on(q[0], q[1]); E.push({ p: p, n: BODY_F.normal(p), q: q, front: ease(clamp((q[0] - 6.306) / 0.017, 0, 1)) * ease01(clamp((q[1] - LEAF.top) / 9, 0, 1)) * ease01(clamp((LEAF.low - q[1]) / 9, 0, 1)) }); }
      E.forEach(function (e, j) { e.o = norm3(cross3(norm3(vsub(E[(j + 1) % N].p, E[(j + N - 1) % N].p)), e.n)); });      // o: along the skin, away from the opening
      n0 = E[24].o[0] < 0 ? 1 : -1; E.forEach(function (e) {
        var up = norm3([0, e.p[1] - NOSE.y, e.p[2]]), o = [e.o[0] * n0, e.o[1] * n0, e.o[2] * n0], f = e.front;
        e.fo = o; e.top = vlerp(addScaled(onto(addScaled(e.p, o, RC)), e.n, 0.011), ring(e.q[1]), f);      // the rim's highest line: raised a little; toward the spinner it's the ring's back edge
        e.o = vlerp(o, addScaled([0.976, 0, 0], up, -0.217), f); e.n = vlerp(e.n, addScaled([0.217, 0, 0], up, 0.976), f);
      });
      ["top", "fo", "o", "n"].forEach(function (key) {      // smooth round the ends
        for (var k = 0; k < 14; k++) { var A = E.map(function (e) { return e[key]; }); E.forEach(function (e, j) { e[key] = [0, 1, 2].map(function (c) { return (A[(j + N - 1) % N][c] + 2 * A[j][c] + A[(j + 1) % N][c]) / 4; }); }); }
      });
      E.forEach(function (e) {                     // foot: where it rises out of the skin, or the cowling's front edge
        e.fo = norm3(e.fo); e.o = norm3(e.o); e.n = norm3(e.n);
        for (var s = 0.02, a, p = e.p; s < 0.2; s += 0.002) {
          a = p; p = onto(addScaled(e.p, e.fo, s)); if (p[0] > NOSE.x - 0.001) { e.foot = onto(vlerp(a, p, clamp((NOSE.x - 0.001 - a[0]) / (p[0] - a[0]), 0, 1))); break; }
          if (LEAF.far(p[0], p[1], p[2]) > 0.05) { e.foot = p; break; }
        }
      });
      // from the skin over the rim and in
      function rim(i, j) {
        var e = E[j], q, L;
        if (i <= 6) { q = i / 6; L = vlen(vsub(e.top, e.foot)); return [0, 1, 2].map(function (c) { return e.foot[c] * (1 + 2 * q) * (1 - q) * (1 - q) - e.fo[c] * L * q * (1 - q) * (1 - q) + e.top[c] * q * q * (3 - 2 * q) + e.o[c] * L * q * q * (1 - q) - (i ? 0 : 0.0015 * e.n[c]); }); }
        if (i <= 14) { q = (i - 6) / 8 * Math.PI; L = lerp(RC, 0.006, e.front); return addScaled(addScaled(e.top, e.o, -L * Math.sin(q)), e.n, -L * (1 - Math.cos(q))); }
        return addScaled(addScaled(e.top, e.o, 0.01), e.n, -0.1);
      }
      var c = vsub(rim(2, 0), rim(0, 0)), g = cross3(c, vsub(rim(1, 1), rim(1, N - 1))), up = E[0].n;
      turned(b, 15, N, function (u, v, i, j) { return rim(i, j); }, function (i) { return i < 11 || sd < 0 ? WH : DK; }, g[0] * up[0] + g[1] * up[1] + g[2] * up[2] < 0 ? -1 : 1);
      // what's in it, from the ring's back edge across to its back line
      function across(t, w, gap, deep) {           // t: 0 at its top end to 1; w: 0 in front to 1; gap: that much smaller at the back; deep: that far in
        var T = lerp(LEAF.top + 0.3, LEAF.low - 0.3, t), A = ring(T), B = on(Math.min(LEAF.span(T)[0], RB[0] - 0.004), T), nB = BODY_F.normal(B), l = vlen(vsub(B, A)), f = clamp(gap / l, -0.5, 0.45);
        w = lerp(gap > 0 ? 0 : f, 1 - f, w); return addScaled(vlerp(addScaled(A, nB, -deep), addScaled(B, nB, -0.006 - deep), w), nB, 0.02 * l * 4 * w * (1 - w));
      }
      function fill(gap, deep, col) {
        for (var i = 0; i < 40; i++) for (var j = 0; j < 6; j++) {
          var A = across(i / 40, j / 6, gap, deep), B = across((i + 1) / 40, j / 6, gap, deep), C = across((i + 1) / 40, (j + 1) / 6, gap, deep), D = across(i / 40, (j + 1) / 6, gap, deep);
          [A, B, C, A, C, D].forEach(function (p) { b.v(p, BODY_F.normal(p), col); });
        }
      }
      [[-9, -0.8], [0.8, 9]].forEach(function (r, i) {      // just under the skin beside its two ends: the cut goes a little farther there than the rim does
        for (var j = 0; j < 8; j++) for (var k = 0; k < 8; k++) [[j, k], [j + 1, k], [j + 1, k + 1], [j, k], [j + 1, k + 1], [j, k + 1]].forEach(function (q) {
          var p = on(NOSE.x - 0.05 * (1 - q[1] / 8), (i ? LEAF.low : LEAF.top) + lerp(r[0], r[1], q[0] / 8)), n = BODY_F.normal(p); b.v(addScaled(p, n, -0.0025), n, WH);
        });
      });
      if (sd > 0) fill(-0.03, 0.05, DK);
      else { fill(0.03, 0.041, WH); turned(b, 8, N, function (u, v, i, j) {      // the plate: from the rim's inner edge down into a shallow white dish (and one more sheet close behind it, so no dark specks show where its two halves meet)
        var T = lerp(0.2, 0.8, (E[j].q[1] - LEAF.top) / (LEAF.low - LEAF.top)); return vlerp(rim(14, j), across(T, 0.5, 0, 0.034), 1 - (1 - u) * (1 - u));
      }, function () { return WH; }, g[0] * up[0] + g[1] * up[1] + g[2] * up[2] < 0 ? -1 : 1); }
    });
    // The gascolator's drain (DRAIN), low on the left side just ahead of the cowling's end: a real hole. Inside it a black smooth plate above and black carbon
    // below, and in front of them the brass valve hanging straight down: a nut, a spring round its stem, a round flange. Push the flange up and it drains
    (function () {
      var A = DRAIN.a, B = DRAIN.b, N = 72, at = DRAIN.at, WH = hex("#f1f3f5"), i, k, Y = [0, 1, 0];
      function ring(q, r, d) { var g = q / N * Math.PI * 2; return at(A * r * Math.cos(g), B * r * Math.sin(g), d); }
      for (i = 0; i < N; i++) {
        var o0 = ring(i, 1.09, 0.0045), o1 = ring(i + 1, 1.09, 0.0045), e0 = ring(i, 1, 0.0045), e1 = ring(i + 1, 1, 0.0045), f0 = ring(i, 1.13, -0.002), f1 = ring(i + 1, 1.13, -0.002), d0 = ring(i, 1, -0.008), d1 = ring(i + 1, 1, -0.008), c = at(0, 0, -0.004).p;
        [[e0, e1, o1], [e0, o1, o0], [o0, o1, f1], [o0, f1, f0]].forEach(function (t) { t.forEach(function (v) { b.v(v.p, v.n, WH); }); });                  // the skin's edge round it: a little raised, so it never lies in the skin's own surface
        b.quad(e0.p, e1.p, d1.p, d0.p, norm3(vsub(c, e0.p)), hex("#d9dde1"));                                                     // and how thick the skin is
      }
      // the dark inside: r = how far out (1 = the hole's edge), d = how deep
      var CUP = [[1, 0.0075], [1.09, 0.011], [1.1, 0.026], [1.02, 0.04], [0.8, 0.048], [0.4, 0.052], [0.0001, 0.053]];
      for (k = 0; k < CUP.length - 1; k++) for (i = 0; i < N; i++) {
        var q = [ring(i, CUP[k][0], -CUP[k][1]), ring(i + 1, CUP[k][0], -CUP[k][1]), ring(i + 1, CUP[k + 1][0], -CUP[k + 1][1]), ring(i, CUP[k + 1][0], -CUP[k + 1][1])], up = i >= N / 2;
        [0, 1, 2, 0, 2, 3].forEach(function (j) {      // (the plate: lighter down at its edge, darker above)
          var s = CUP[k + (j > 1 ? 1 : 0)][0] * Math.abs(Math.sin((i + (j === 1 || j === 2 ? 1 : 0)) / N * Math.PI * 2));
          b.v(q[j].p, k < 2 ? norm3(vsub(at(0, 0, -0.05).p, q[j].p)) : q[j].n, up ? mix3(hex("#393b40"), hex("#131416"), ease01(clamp(s / 0.75, 0, 1))) : hex("#070809"));
        });
      }
      // the carbon's weave: rows of small dull spots, brighter toward the back, where the daylight falls in
      for (var r = 0; r < 8; r++) for (i = -8; i <= 8; i++) {
        var X = i * 0.0138 + (r % 2 ? 0.0069 : 0), W = 0.0065 + r * 0.0094, h = Math.hypot(X / A, W / B), s1 = clamp((-X + 0.03) / 0.12, 0, 1);
        if (h > 1) continue;
        var dp = h < 0.4 ? -0.0506 : h < 0.8 ? lerp(-0.0506, -0.0465, (h - 0.4) / 0.4) : lerp(-0.0465, -0.0385, (h - 0.8) / 0.22), P = [[-0.0032, -0.0016], [0, -0.0024], [0.0032, -0.0016], [0.0032, 0.0016], [0, 0.0024], [-0.0032, 0.0016]].map(function (u) { return at(X + u[0], W + u[1], dp); }), cs = mix3(hex("#242528"), hex("#8f8c81"), s1 * s1 * (r % 2 ? 0.5 : 1));
        for (k = 1; k < 5; k++) [P[0], P[k], P[k + 1]].forEach(function (v) { b.v(v.p, v.n, cs); });
      }
      // the valve, straight down in front of that: V = the middle of the flange's underside
      var V = at(-0.018, 0.004, -0.018).p, BR = hex("#b79c5e"), BL = hex("#d2c79a"), ST = hex("#a9aaa2"), DK = hex("#5a4c2a"), U = function (h) { return [V[0], V[1] + h, V[2]]; }, coil = [];
      lathe(b, U(0), U(0.0105), [[0.25, 0.0005], [0.25, 0.0062], [0, 0.0075], [0, 0.0178], [0.15, 0.0196], [0.85, 0.0196], [1, 0.0178], [1, 0.0005]], function (p, k) { return k < 2 ? DK : k === 2 || k === 7 ? hex("#94793f") : k === 4 || k === 5 ? BL : BR; }, 36);
      b.rod(U(0.01), U(0.03), 0.0062, hex("#8b7a4d"));
      for (i = 0; i <= 84; i++) { var g = i / 84 * Math.PI * 2 * 3.5; coil.push([V[0] + 0.0092 * Math.cos(g), V[1] + 0.0118 + i / 84 * 0.0135, V[2] + 0.0092 * Math.sin(g)]); }
      tube(b, coil, 0.0013, ST, 7);
      lathe(b, U(0.0255), U(0.0285), [[0, 0.0005], [0, 0.0105], [0.3, 0.0118], [1, 0.0118]], BR, 28);
      hexNut(b, U(0.0285), Y, 0.0158, 0.017, hex("#c2ba8c"), 0.35);
      lathe(b, U(0.045), U(0.075), [[0, 0.0125], [1, 0.0125], [1, 0.0005]], DK, 20);
      // its placard on the skin above it: FUEL SYSTEM WATER DRAIN, black on white, PUSH TO DRAIN, white on green
      var PX = -0.045, PD = -0.162, GR = hex("#33473d"), PW = 0.0335, PH = 0.039;
      function pl(o) { return function (u, v) { return at(PX - u, PD - v, o); }; }      // (u: to the right as you read it, that's toward the tail; v: up)
      function plate(w, u, v, h, rd, o, c) {
        var R = roundPoly([[u - w, v - h], [u + w, v - h], [u + w, v + h], [u - w, v + h]], rd), M = pl(o)(u, v);
        R.forEach(function (p, i) { var q = R[(i + 1) % R.length], a = pl(o)(p[0], p[1]), z = pl(o)(q[0], q[1]); [M, a, z].forEach(function (t) { b.v(t.p, t.n, c); }); });
      }
      plate(PW, 0, 0, PH, 0.006, 0.005, GR); plate(PW - 0.0025, 0, 0.0165, 0.0185, 0.0045, 0.0066, hex("#e9ecee"));
      letters(b, "FUEL SYSTEM", 0.0073, 0.0006, function (u, v) { return pl(0.0082)(u, v + 0.0195); }, hex("#22302a"), 0.15); letters(b, "WATER DRAIN", 0.0073, 0.0006, function (u, v) { return pl(0.0082)(u, v + 0.0058); }, hex("#22302a"), 0.15);
      letters(b, "PUSH TO", 0.0076, 0.0006, function (u, v) { return pl(0.0066)(u, v - 0.0155); }, hex("#dfe6e1"), 0.2); letters(b, "DRAIN", 0.0104, 0.0009, function (u, v) { return pl(0.0066)(u, v - 0.0315); }, hex("#eef2ef"), 0.2);
    })();
    // Exhaust: a short pipe through a hole in the scoop's floor, on the airplane's right of the nose leg
    (function () {
      var E = [5.17, 0.515], f = SCOOP.floor(E[0], E[1]).p;
      b.surf(3, 32, function (u, v) { var a = v * Math.PI * 2, r = 0.082 * (1 - u); return SCOOP.floor(E[0] + r * 1.05 * Math.cos(a), E[1] + r * Math.sin(a), 0.002).p; }, hex("#0c0e10"));
      pipe([E[0] + 0.03, SCOOP.at(E[0]).cy + SCOOP.at(E[0]).hh - 0.02, E[1]], [E[0] - 0.012, f[1] - 0.052, E[1]], 0.0625, hex("#87969a"), hex("#cfcabb"), hex("#151719"));
      EXH = [E[0] - 0.01, f[1] - 0.025, E[1]];
    })();
    // Landing light: a round black LED lamp right in front of the nose leg, hung under the scoop's floor: a ribbed housing, four lamps behind its glass
    (function () {
      var f = SCOOP.floor(5.12, 0).p[1], c = [5.12, f - 0.18, 0], BK = hex("#17181a"), P = [[0, 0.0005], [0, 0.062], [0.06, 0.092]], i;
      for (i = 0; i < 6; i++) P.push([0.1 + i * 0.1, 0.115], [0.14 + i * 0.1, 0.115], [0.15 + i * 0.1, 0.104], [0.19 + i * 0.1, 0.104]);
      P.push([0.72, 0.12], [0.97, 0.12], [1, 0.116], [1, 0.1005], [0.96, 0.0985], [0.96, 0.0965], [0.96, 0.0005]);
      lathe(b, [c[0] - 0.11, c[1], 0], [c[0] + 0.09, c[1], 0], P, function (p, k) { return k > P.length - 3 ? hex("#363c42") : k === P.length - 3 ? hex("#8d969c") : BK; }, 48);
      bar(b, [c[0], f + 0.006, 0], [c[0], c[1] + 0.105, 0], 0.082, 0.05, MET, [1, 0, 0]);
      lathe(b, [c[0], c[1] + 0.143, 0.04], [c[0], c[1] + 0.143, 0.06], [[0, 0.016], [0.85, 0.016], [1, 0.013], [1, 0.0005]], function () { return hex("#c3c7c9"); }, 6);
      lathe(b, [c[0], c[1] + 0.143, -0.04], [c[0], c[1] + 0.143, -0.056], [[0, 0.02], [0.4, 0.019], [0.8, 0.013], [1, 0.0005]], function () { return BK; }, 20);
      tube(b, bend([[c[0] - 0.105, c[1] + 0.02, -0.035], [c[0] - 0.16, c[1] + 0.05, -0.05], [c[0] - 0.15, c[1] + 0.12, -0.056], [c[0] - 0.11, f + 0.012, -0.05]], 16), 0.007, hex("#e4e7ea"), 6);      // its cable
      [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(function (q) {
        [[0.0355, "#1b2024"], [0.0325, "#b4c0c8"], [0.028, "#f2f4e8"], [0.0185, "#e9e784"], [0.0065, "#a8a552"]].forEach(function (r, i) {
          disc([c[0] + 0.0832 + 0.0012 * i, c[1] + q[0] * 0.04, q[1] * 0.04], [1, 0, 0], r[0], hex(r[1]));
        });
      });
      LAND = [c[0] + 0.09, c[1], 0];
    })();
    // The breathers' hoses in the scoop's open back (BREATH): soft, a little see-through, cut off square, open
    ["oil", "right", "left"].forEach(function (k) {
      var h = BREATH[k], P = bend(h.P, 20), n = P.length - 1, d = norm3(vsub(P[n], P[n - 1])), e = norm3(cross(d, [0, 1, 0])), f = cross(e, d), LT = mix3(h.c, [1, 1, 1], 0.38);
      function at(a, r, l) { var c = Math.cos(a) * r, g = Math.sin(a) * r; return [0, 1, 2].map(function (i) { return P[n][i] + e[i] * c + f[i] * g + d[i] * l; }); }
      tube(b, P, h.r, h.c, 20, true);
      b.surf(4, 24, function (u, v) { var i = Math.round(u * 4); return at(v * Math.PI * 2, h.r * [1, 0.97, 0.72, 0.68, 0.66][i], [0, 0.0022, 0.0022, -0.001, -0.05][i]); }, function (p, u) { return u < 0.7 ? LT : mix3(h.c, [0, 0, 0], u < 0.9 ? 0.35 : 0.8); });
      disc(at(0, 0, -0.045), d, h.r * 0.68, hex("#08090b"));
    });

    /* --- Nose gear: shock absorber and fork --- */
    var NW = hex("#f1f3f5");
    // (measured in the user's photo of the nose, with that photo's camera, and in the side photos of two sister airplanes: all three say the same. It leans
    // forward by 24 degrees. A long flat white fairing, round in front and thin at the back, a short chrome piston, and a fork of one flat strap of bare metal bent
    // over the wheel, bolted to the piston's round foot and narrowing down to the axle. The piston stands out less than in the photos: there the airplane
    // sits nose up by two degrees, here it stands level)
    LEG = { F: [[4.697, -1.74], [5.036, -2.508]], R: [[4.204, -1.72], [4.594, -2.627]], P: [[4.891, -2.424], [5.0525, -2.79]], axle: [NOSEW.x, NOSEW.y] };
    function legAt(u, k, sd, o) {                 // u: from its top down, k: from its front back
      var t = k < 0.17 ? 0.09 * Math.sqrt(Math.max(0, 1 - Math.pow(1 - k / 0.17, 2))) : lerp(0.09, 0.02, Math.pow((k - 0.17) / 0.83, 1.3));
      return [lerp(lerp(LEG.F[0][0], LEG.F[1][0], u), lerp(LEG.R[0][0], LEG.R[1][0], u), k), lerp(lerp(LEG.F[0][1], LEG.F[1][1], u), lerp(LEG.R[0][1], LEG.R[1][1], u), k), sd * (t + (o || 0))];
    }
    b.surf(8, 56, function (u, v) { var a = v * Math.PI * 2, c = 0.5 - 0.5 * Math.cos(a); return legAt(u, c, v > 0.499 && v < 0.501 ? 0 : v > 0.5 ? -1 : 1); }, NW);
    [0, 1].forEach(function (u) {                // its closed ends
      for (var k = 0; k < 28; k++) { var A = legAt(u, 0.5 - 0.5 * Math.cos(k / 28 * Math.PI), 1), C = legAt(u, 0.5 - 0.5 * Math.cos((k + 1) / 28 * Math.PI), 1); b.quad(A, C, [C[0], C[1], -C[2]], [A[0], A[1], -A[2]], [0, u ? -1 : 1, 0], u ? hex("#d5d8db") : NW); }
    });
    (function () { var A = legAt(0, 1.002, 1), C = legAt(1, 1.002, 1); b.quad([A[0], A[1], 0.015], [A[0], A[1], -0.015], [C[0], C[1], -0.015], [C[0], C[1], 0.015], [-1, 0, 0], hex("#1c1e21")); })();      // the dark gap down its back edge
    [0.07, 0.5, 0.93].forEach(function (u) { [1, -1].forEach(function (f) { disc(legAt(u, 0.93, f, 0.005), [0, 0, f], 0.014, D); }); });
    (function () {
      var P0 = LEG.P[0], P1 = LEG.P[1], T = [P1[0], P1[1], 0], d = norm3([P1[0] - P0[0], P1[1] - P0[1], 0]), e = [-d[1], d[0], 0],
        FW = 0.2175, TH = 0.025, RO = 0.104, HW = 0.14, OFF = 0.035, RA = 0.078,      // the strap: half as wide as it is outside, how thick, its corners' radius, half its width, how far ahead of the piston its middle is, its round ends at the axle
        FACE = hex("#c9cdd0"), EDGE = hex("#e4e6e6"), IN = hex("#a9aeb2"), NUT = hex("#a7acb0"), i, k;
      function at(z, l, o) { return [T[0] + d[0] * l + e[0] * o, T[1] + d[1] * l + e[1] * o, z]; }      // l feet on along the piston from its foot, o forward across it
      // the chrome piston: light and dark bands down its length, as chrome shows its surroundings (degrees round from its front)
      var BAND = [[0, "#f3f7f9"], [18, "#cbd8e2"], [32, "#9db1c1"], [45, "#eef3f6"], [60, "#c0c9cf"], [73, "#566068"], [88, "#8b959c"], [110, "#d3d9dd"], [135, "#717a82"], [160, "#a8b0b6"], [180, "#79828a"]].map(function (q) { return [q[0], hex(q[1])]; });
      function chrome(g) { g = Math.abs(g); for (var j = 1; j < BAND.length - 1 && BAND[j][0] < g; ) j++; return mix3(BAND[j - 1][1], BAND[j][1], (g - BAND[j - 1][0]) / (BAND[j][0] - BAND[j - 1][0])); }
      var LP = vlen(vsub(T, [P0[0], P0[1], 0])), PN = 60;
      function pist(g, l) { var c = Math.cos(g * D2R), z = Math.sin(g * D2R); return { p: at(z * 0.0545, l, c * 0.0545), n: [e[0] * c, e[1] * c, z], c: chrome(g) }; }
      for (i = 0; i < PN; i++) {
        var G = [-180 + 360 * i / PN, -180 + 360 * (i + 1) / PN], PQ = [pist(G[0], -LP), pist(G[1], -LP), pist(G[1], 0), pist(G[0], 0)];
        [0, 1, 2, 0, 2, 3].forEach(function (j) { b.v(PQ[j].p, PQ[j].n, PQ[j].c); });
      }
      lathe(b, at(0, -0.013, 0), at(0, 0.0005, 0), [[0, 0.05], [0, 0.112], [0.2, 0.117], [0.8, 0.117], [1, 0.112]], function (p, k) { return k === 0 ? NUT : hex("#6e7377"); }, 40);      // its round foot on the strap
      disc(at(0, -0.066, 0.0565), e, 0.0135, hex("#8a6a48")); disc(at(0, -0.066, 0.0572), e, 0.008, hex("#16130f"));      // the hole through the piston, a little rusty
      // the strap over the wheel with its round corners: [out, down, which way its outside faces there]
      var C = []; for (k = 0; k <= 12; k++) { var a = k * Math.PI / 24; C.push([FW - RO + RO * Math.cos(a), RO - RO * Math.sin(a), Math.cos(a), -Math.sin(a)]); }
      C = C.concat(C.slice().reverse().map(function (p) { return [-p[0], p[1], -p[2], p[3]]; }));
      function edge(p, o, t) { return at(p[0] - p[2] * t, p[1] - p[3] * t, OFF + HW * o); }
      function away(p, f) { return [d[0] * p[3] * f, d[1] * p[3] * f, p[2] * f]; }
      for (i = 0; i < C.length - 1; i++) {
        var p = C[i], q = C[i + 1];
        [[0, 1, FACE], [TH, -1, IN]].forEach(function (f) {
          var A = edge(p, 1, f[0]), B = edge(q, 1, f[0]), D1 = edge(q, -1, f[0]), E1 = edge(p, -1, f[0]), n = away(p, f[1]), m = away(q, f[1]);
          [[A, n], [B, m], [D1, m], [A, n], [D1, m], [E1, n]].forEach(function (v) { b.v(v[0], v[1], f[2]); });
        });
        [1, -1].forEach(function (o) { b.quad(edge(p, o, 0), edge(q, o, 0), edge(q, o, TH), edge(p, o, TH), [e[0] * o, e[1] * o, 0], EDGE); });
      }
      // its two sides: from the corners down to the axle, narrowing, round at the end. [along the piston, forward]
      var ax = [dot3(vsub([LEG.axle[0], LEG.axle[1], 0], T), d), dot3(vsub([LEG.axle[0], LEG.axle[1], 0], T), e)], O = [];
      function touch(l, o, s) {                      // where a line from l, o touches the round end (s: on its front or its back)
        var x = l - ax[0], y = o - ax[1], D0 = Math.hypot(x, y), a = Math.atan2(y, x), g = Math.acos(RA / D0); return a - s * g;
      }
      var a0 = touch(RO, OFF + HW, 1), a1 = touch(RO, OFF - HW, -1) - Math.PI * 2; while (a1 > a0) a1 -= Math.PI * 2; while (a0 - a1 > Math.PI * 2) a1 += Math.PI * 2;
      O.push([RO, OFF + HW]); for (k = 0; k <= 20; k++) { var w = lerp(a0, a1, k / 20); O.push([ax[0] + RA * Math.cos(w), ax[1] + RA * Math.sin(w)]); } O.push([RO, OFF - HW]);
      [1, -1].forEach(function (sd) {
        for (k = 0; k < O.length - 1; k++) {
          var p = O[k], q = O[k + 1], n = norm3([0, 1, 2].map(function (i) { return d[i] * (p[1] - q[1]) + e[i] * (q[0] - p[0]); })), out = dot3(n, vsub(at(0, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2), at(0, ax[0] * 0.6 + RO * 0.4, ax[1] * 0.6 + OFF * 0.4)));
          if (out < 0) n = n.map(function (v) { return -v; });
          b.quad(at(sd * FW, p[0], p[1]), at(sd * FW, q[0], q[1]), at(sd * (FW - TH), q[0], q[1]), at(sd * (FW - TH), p[0], p[1]), n, EDGE);
          if (k) [[FW, 1, FACE], [FW - TH, -1, IN]].forEach(function (f) { b.tri(at(sd * f[0], O[0][0], O[0][1]), at(sd * f[0], p[0], p[1]), at(sd * f[0], q[0], q[1]), f[2], [0, 0, sd * f[1]]); });
        }
      });
      // four bolts hold it to the piston's foot, their nuts under the strap
      [1, -1].forEach(function (z) { [1, -1].forEach(function (o) {
        var z0 = z * 0.0665, o0 = o * 0.066;
        lathe(b, at(z0, -0.013, o0), at(z0, -0.036, o0), [[0, 0.0165], [0.8, 0.0165], [1, 0.0135], [1, 0.0005]], function () { return hex("#d9dcdd"); }, 6);
        lathe(b, at(z0, TH, o0), at(z0, TH + 0.028, o0), [[0, 0.0185], [0.85, 0.0185], [1, 0.015], [1, 0.0005]], function () { return NUT; }, 6);
        b.rod(at(z0, TH + 0.02, o0), at(z0, TH + 0.046, o0), 0.0095, hex("#8b9094"));
      }); });
      // the axle: one long bolt, its head on the airplane's right, a nut and the end of its thread on the left
      var Q = LEG.axle; function along(z) { return [Q[0], Q[1], z]; }
      b.rod(along(-(FW - TH)), along(FW - TH), 0.034, hex("#7d8389"));
      [1, -1].forEach(function (sd) {
        lathe(b, along(sd * FW), along(sd * (FW + 0.005)), [[0, 0.043], [1, 0.043], [1, 0.0005]], function () { return hex("#b9bec1"); }, 28);
        lathe(b, along(sd * (FW + 0.005)), along(sd * (FW + (sd > 0 ? 0.024 : 0.036))), [[0, 0.031], [0.85, 0.031], [1, 0.0265], [1, 0.0005]], function () { return hex("#cfd3d5"); }, 6);
      });
      b.rod(along(-(FW + 0.03)), along(-(FW + 0.06)), 0.0165, hex("#9aa0a4"));
    })();

    /* --- Main gear, inside of each wheel (a close-up of a sister airplane's left one and the user's photo from the front): a steel brake ring held by ten tabs in a
       red ring on the rim, the red caliper gripping it in front of the leg, its hose on top, and the axle's end and four screws in the leg's foot.
       Places are [forward, up] from the axle; d = feet from the foot's inner face toward the airplane's middle --- */
    [1, -1].forEach(function (sd) {
      var IN = MAIN.leg - LEG_T, ST = [hex("#8a8d8f"), hex("#a9acae"), hex("#606365")], SI = hex("#a9adb0"), CH = hex("#a9afb4"), NUT = hex("#7f8283"), RED1 = hex("#70111b"), RED2 = hex("#2c070b"), CAL = hex("#a01d2a"), CAL2 = hex("#8a1723"), EDGE = hex("#bd3b46"), DK = hex("#2a2c2e"), k, i;
      function put(x, y, d) { return [MAIN.x + x, MAIN.y + y, sd * (IN - d)]; }
      var axle = put(0, 0, 0), away = [0, 0, -sd];
      // the ring the brake runs on: neutral steel, five thin rings worn into its face
      var R = [], rr; R.push([0.007, 0.273, ST[0]]); [0.2615, 0.2495, 0.2365, 0.2245, 0.2105].forEach(function (r) { R.push([0.007, r + 0.002, ST[0]], [0.007, r + 0.0007, ST[2]], [0.007, r - 0.0004, ST[2]], [0.007, r - 0.0015, ST[1]], [0.007, r - 0.004, ST[0]]); }); R.push([0.007, 0.197, ST[0]]);
      var c = put(0, 0, -0.1325); spun(b, c, -sd, [R, [[0.007, 0.197, SI], [-0.007, 0.197, SI]]], 72, 0.25, 0); spun(b, c, sd, [[[0.007, 0.273, hex("#2b2c2e")], [0.007, 0.197, hex("#2b2c2e")]]], 72, 1, 0);
      // the red ring that carries it: cut away between the tabs, so one looks into the rim there
      function lip(a) { var f = Math.abs(((a / D2R - 18.9) % 36 + 54) % 36 - 18); return lerp(0.2725, 0.3055, ease01((f - 5.2) / 3.2)); }
      var N = 240; for (i = 0; i < N; i++) {
        var a0 = i / N * Math.PI * 2, a1 = (i + 1) / N * Math.PI * 2, Q = [a0, a1].map(function (a) { var r = lip(a), g = (lip(a + 0.004) - lip(a - 0.004)) / 0.008 / r, u = norm3([-Math.cos(a) - g * Math.sin(a), -Math.sin(a) + g * Math.cos(a), 0]); return { c: Math.cos(a), s: Math.sin(a), r: r, u: u }; });
        var P = function (q, r, d) { return put(q.c * r, q.s * r, d); };
        b.quad(P(Q[0], Q[0].r, -0.147), P(Q[1], Q[1].r, -0.147), P(Q[1], 0.317, -0.147), P(Q[0], 0.317, -0.147), away, RED1);
        [[Q[0], -0.147], [Q[1], -0.147], [Q[1], -0.2], [Q[0], -0.147], [Q[1], -0.2], [Q[0], -0.2]].forEach(function (q) { b.v(P(q[0], q[0].r, q[1]), q[0].u, RED2); });
      }
      spun(b, put(0, 0, -0.199), -sd, [[[0, 0.312, hex("#12090a")], [0, 0.262, hex("#12090a")]]], 60, 1, 0);      // (dark behind the gaps)
      spun(b, put(0, 0, -0.19), -sd, [[[0, 0.3235, RED1], [0.036, 0.3225, RED1], [0.043, 0.317, hex("#96222d")]]], 72, 0, 0);
      // its ten steel tabs with a screw each, and the thin wire that keeps the screws from turning
      for (k = 0; k < 10; k++) {
        var a = (18.9 + 36 * k) * D2R, ca = Math.cos(a), sa = Math.sin(a), T = roundPoly([[0.266, -0.021], [0.287, -0.0185], [0.304, -0.0165], [0.304, 0.0165], [0.287, 0.0185], [0.266, 0.021]], 0.007);
        cutOut(b, T, [0.286, 0], -0.147, -0.1246, 0.002, function (r, t, d) { return put(r * ca - t * sa, r * sa + t * ca, d); }, SI, CH);
        screwHead(b, put(0.291 * ca, 0.291 * sa, -0.1246), away, 0.0085, 0.006, CH, DK);
      }
      var wire = []; for (k = 0; k <= 120; k++) { var wa = k / 120 * Math.PI * 2, wr = 0.2985 - 0.0065 * (0.5 + 0.5 * Math.cos((wa / D2R - 18.9 - 18) * 10 * D2R)); wire.push(put(wr * Math.cos(wa), wr * Math.sin(wa), -0.1195)); }
      tube(b, wire, 0.0013, CH, 6);
      // The caliper. The same part sits on both wheels, on the right one turned upside down (v), its hose always on top
      function cal(x, y, d) { return put(x, sd < 0 ? y : -y, d); }
      var F = [[0.2742, 0.1388], [0.2794, 0.1332], [0.2951, 0.1194], [0.3066, 0.0902], [0.3095, 0.0603], [0.3049, 0.0355], [0.2905, 0.0157], [0.2833, -0.0004], [0.2934, -0.0148], [0.3038, -0.0321], [0.3097, -0.0624], [0.3097, -0.0936], [0.3027, -0.1133], [0.2837, -0.1316], [0.2745, -0.1487]],
        F0 = [[0.2163, -0.1568], [0.2124, -0.1477], [0.2044, -0.1262], [0.187, -0.1028], [0.1756, -0.0786], [0.1772, -0.0465], [0.189, -0.0199], [0.1932, 0.0026], [0.1822, 0.0235], [0.171, 0.0474], [0.1664, 0.0657], [0.1703, 0.091], [0.1808, 0.1104], [0.1915, 0.1265], [0.1969, 0.1331]],
        F1 = [[0.206, -0.139], [0.1618, -0.1147], [0.1288, -0.0993], [0.1204, -0.0742], [0.1304, -0.0407], [0.1431, -0.004], [0.1283, 0.0233], [0.1189, 0.0606], [0.1262, 0.0866], [0.1432, 0.1068], [0.19, 0.127]],
        F2 = [[0.206, -0.136], [0.1861, -0.125], [0.1464, -0.1071], [0.1094, -0.0885], [0.0966, -0.0668], [0.1049, -0.033], [0.1178, 0.0074], [0.1083, 0.0454], [0.0962, 0.0765], [0.1105, 0.0969], [0.1656, 0.114], [0.2043, 0.1275]], m = [0.225, -0.008];
      function inner(q) { return [Math.min(q[0] - 0.004, Math.sqrt(0.264 * 0.264 - q[1] * q[1])), q[1] * 0.97]; }
      cutOut(b, loop(F.concat(F0), 96), m, -0.108, -0.083, 0.005, cal, CAL, EDGE);
      cutOut(b, loop(F.map(function (q) { return [q[0] - 0.003, q[1] * 0.985]; }).concat(F1), 96), m, -0.124, -0.0945, 0.004, cal, CAL2, EDGE);
      cutOut(b, loop(F.map(function (q) { return [q[0] - 0.004, q[1] * 0.97]; }).concat(F2), 96), [0.215, -0.006], -0.126, -0.1115, 0.004, cal, CAL2, EDGE);
      cutOut(b, loop(F.map(inner).concat(F2), 96), [0.2, -0.006], -0.139, -0.185, -0.004, cal, CAL2, CAL2);
      [[0.1495, 0.0606], [0.1684, -0.002], [0.1522, -0.0683]].forEach(function (q) { lathe(b, cal(q[0], q[1], -0.0945), cal(q[0], q[1], -0.0905), [[0, 0.0145], [0.7, 0.0145], [1, 0.013], [1, 0.0005]], CH, 24); });
      // its name, five lines like a wing at each end, the brake fluid's label
      function word(x, y, turn) { return function (u, v) { return { p: cal(x + v, y - u, -0.0818), n: away }; }; }
      var WHI = hex("#cfc2be"); letters(b, "BERINGER", 0.0215, 0.0021, word(0.2282, -0.0085), WHI, 0.33);
      for (k = 0; k < 5; k++) [[0.1141 - k * 0.0082, 0.2435 - k * 0.0038], [-0.1325 + k * 0.0082, 0.2465 - k * 0.0044]].forEach(function (q, j) {
        b.quad(cal(q[1], q[0] - 0.0023, -0.0818), cal(0.2525, q[0] - 0.0023, -0.0818), cal(0.2525, q[0] + 0.0023, -0.0818), cal(q[1], q[0] + 0.0023, -0.0818), away, WHI);
      });
      letters(b, "AEROTEC", 0.0105, 0.001, word(0.2765, 0.061), WHI, 0.22);
      [[0.0285, -0.0808, hex("#4d2a12")], [0.0262, -0.0803, hex("#ecd23a")]].forEach(function (q) { disc(cal(0.264, -0.077, q[1]), away, q[0], q[2]); });
      function tag(y) { return function (u, v) { return { p: cal(0.264 + v + y, -0.077 - u, -0.0798), n: away }; }; }
      letters(b, "DOT", 0.0115, 0.0012, tag(0.0085), hex("#4a3d10"), 0.22, [0.6, 0]); letters(b, "4", 0.0165, 0.0016, tag(-0.009), hex("#4a3d10"), 0.22, [0.6, 0]);
      // its two ends with the connections: the hose's on top, the bleed screw's below
      var ax = 0.2345, dz = -0.119;
      lathe(b, put(ax, 0.118, dz), put(ax, 0.174, dz), [[0, 0.0315], [0.9, 0.0305], [1, 0.0285], [1, 0.02]], CAL, 28); lathe(b, put(ax, -0.13, dz), put(ax, -0.2, dz), [[0, 0.0315], [0.9, 0.0305], [1, 0.0285], [1, 0.012]], CAL, 28);
      lathe(b, put(ax, 0.174, dz), put(ax, 0.2085, dz), [[0, 0.022], [0.06, 0.028], [0.2, 0.0305], [0.8, 0.0305], [0.94, 0.028], [1, 0.022]], CH, 28); hexNut(b, put(ax, 0.2085, dz), [0, 1, 0], 0.0315, 0.02, CH, 0.3);
      hexNut(b, put(ax, -0.2, dz), [0, -1, 0], 0.0235, 0.017, CH, 0.1); lathe(b, put(ax, -0.217, dz), put(ax, -0.242, dz), [[0, 0.0135], [0.35, 0.0135], [0.5, 0.01], [0.62, 0.0145], [0.9, 0.0135], [1, 0.009], [1, 0.0005]], CH, 18);
      var H = bend([[ax - 0.02, 0.193, dz], [ax - 0.05, 0.1935, dz + 0.004], [ax - 0.078, 0.196, dz + 0.009], [ax - 0.108, 0.212, dz + 0.011]].map(function (q) { return put(q[0], q[1], q[2]); }), 14); tube(b, H, 0.0092, CH, 14);
      var h0 = H[H.length - 1], h1 = put(ax - 0.13, 0.223, dz + 0.012), hd = norm3(vsub(h1, h0)); hexNut(b, h0, hd, 0.0185, 0.026, SI, 0.2);
      tube(b, bend([add(h0, hd, 0.024), put(ax - 0.155, 0.238, dz + 0.012), put(ax - 0.186, 0.264, -0.098), put(ax - 0.21, 0.296, -0.06), put(ax - 0.228, 0.332, 0), put(ax - 0.236, 0.378, 0.075)], 26), 0.0082, hex("#5c6064"), 12);
      // the axle's end: a washer, the big nut with its collar; round it four socket screws
      lathe(b, axle, put(0, 0, 0.008), [[0, 0.053], [0.8, 0.053], [1, 0.051], [1, 0.03]], NUT, 36); hexNut(b, put(0, 0, 0.008), away, 0.047, 0.042, NUT, 0.35);
      lathe(b, put(0, 0, 0.049), put(0, 0, 0.066), [[0, 0.0385], [0.6, 0.0385], [1, 0.0345], [1, 0.0285]], NUT, 30); lathe(b, put(0, 0, 0.06), put(0, 0, 0.092), [[0, 0.0275], [0.82, 0.0275], [1, 0.0235], [1, 0.0005]], hex("#c6cbcf"), 30);
      [[-0.065, 0.108], [0.065, 0.108], [-0.065, -0.108], [0.065, -0.108]].forEach(function (q) {
        lathe(b, put(q[0], q[1], 0), put(q[0], q[1], 0.005), [[0, 0.0232], [0.8, 0.0232], [1, 0.022], [1, 0.012]], NUT, 26); lathe(b, put(q[0], q[1], 0.004), put(q[0], q[1], 0.022), [[0, 0.0162], [0.86, 0.0162], [1, 0.0145], [1, 0.0085], [0.55, 0.008], [0.55, 0.0005]], function (p, j) { return j > 3 ? DK : CH; }, 22);
      });
      // the axle between the foot and the wheel
      lathe(b, put(0, 0, -2 * LEG_T), put(0, 0, -0.16), [[0, 0.05], [0.3, 0.05], [0.32, 0.04], [1, 0.04]], SI, 26);
    });

    /* --- Wings: flaperon hinges and gap seals, airbrakes, drain holes, tiedown rings,
           strobes beside the nav lights --- */
    function wx(s, xa) { var as = Math.abs(s); return AW.le(as) - xa * AW.c(as); }
    function wingBot(x, s) {
      var as = Math.abs(s), c = AW.c(as), xa = clamp((AW.le(as) - x) / c, 0, 1);
      return AW.y0 + AW.rise * as - foilThick(xa) * AW.tt * c + 0.03 * c * 4 * xa * (1 - xa) * AW.camber - rootLow(xa, as);
    }
    // A thin strip on the top (top = true) or bottom of the wing through [xa, s] points.
    function wingLine(top, pts, wid, col) {
      var P = [], i, k;
      for (i = 0; i < pts.length - 1; i++) for (k = 0; k < 8; k++) {
        var s0 = lerp(pts[i][1], pts[i + 1][1], k / 8), x0 = wx(s0, lerp(pts[i][0], pts[i + 1][0], k / 8));
        P.push([x0, top ? wingTop(x0, s0) + 0.014 : wingBot(x0, s0) - 0.003, s0]);
      }
      var sl = pts[pts.length - 1][1], xl = wx(sl, pts[pts.length - 1][0]);
      P.push([xl, top ? wingTop(xl, sl) + 0.014 : wingBot(xl, sl) - 0.003, sl]);
      ribbon(P.map(function (p) { return { p: p, n: [0, top ? 1 : -1, 0] }; }), wid, col);
    }
    // The clear tape over the joint on top, round the wing's nose and back to just ahead of the flaperon's corner (measured in the user's photo of their own roof, from that photo's own
    // camera): a glossy strip an inch wide, hardly greyer than the paint, with a hairline along both edges, and the joint showing through as a fine dark and light line. It lies over
    // the strap covers' flat ends. Behind it the joint is open: a black slit back to the flaperon's corner
    [1, -1].forEach(function (sd) {
      var TP = hex("#e9edf0"), HL = hex("#b3b9be"), ML = hex("#c6ccd1"), LL = hex("#fbfcfd"), BK = hex("#0e0f11"), V = [0, 0.99 * Math.PI, 1.12 * Math.PI];
      function xv(x) { return Math.acos(clamp(2 * (AW.le(1.58) - x) / AW.c(1.58) - 1, -1, 1)) / (Math.PI * 2); }      // (where x is on top, as section goes round: 0 at the back edge, 0.5 at the nose)
      function at(v, z, h) { var e = 0.002, q = section(AW, sd * z, v, 1), n = norm3(cross3(vsub(section(AW, sd * z + 0.01, v, 1), section(AW, sd * z - 0.01, v, 1)), vsub(section(AW, sd * z, v + e, 1), section(AW, sd * z, v - e, 1)))); if (v < 0.4 ? n[1] < 0 : n[0] < 0) n = [-n[0], -n[1], -n[2]]; return { p: addScaled(q, n, h), n: n }; }
      function band(V0, V1, N, z0, z1, h0, h1, c, wave) {      // from V0 to V1, from z0 to z1 out (functions of the way along, 0 to 1), so high over the skin there
        for (var i = 0; i < N; i++) [[i, 0], [i + 1, 0], [i + 1, 1], [i, 0], [i + 1, 1], [i, 1]].forEach(function (e) { var u = e[0] / N, S = at(lerp(V0, V1, u), (e[1] ? z1 : z0)(u) + (wave ? 0.0012 * Math.sin(u * 23) + 0.0008 * Math.sin(u * 51) : 0), e[1] ? h1 : h0); b.v(S.p, S.n, c); });
      }
      function so(v) { return function () { return v; }; }
      [[1.5405, 1.543, HL, 0.0082, 0.009], [1.543, 1.5885, TP, 0.009, 0.0105], [1.5885, 1.591, ML, 0.0105, 0.011], [1.591, 1.5945, LL, 0.011, 0.0105], [1.5945, 1.6165, TP, 0.0105, 0.0058], [1.6165, 1.6185, HL, 0.0058, 0.005]].forEach(function (q) { band(0.575, xv(-0.17), 60, so(q[0]), so(q[1]), q[3], q[4], q[2], true); });
      band(xv(-0.17), xv(-0.186), 1, so(1.5405), so(1.6185), 0.0088, 0.0052, hex("#dfe4e7"));      // (its end, folded over a little)
      band(xv(-0.183), xv(-0.4145), 8, function (u) { return 1.574 - 0.0035 * u - 0.02 * u * u; }, function (u) { return 1.578 - 0.002 * u; }, 0.0078, 0.0078, BK);
      var y0 = wingSkin(-0.41, 1.56, -1) + 0.012, e0 = at(xv(-0.4145), 1.5505, 0.0078).p, e1 = at(xv(-0.4145), 1.576, 0.0078).p; b.quad([-0.417, e0[1] - 0.02, sd * 1.5495], e0, e1, [-0.417, e1[1] - 0.02, sd * 1.576], [-1, 0, 0], BK); b.quad([-0.417, y0, sd * 1.544], [-0.417, e0[1] - 0.02, sd * 1.5495], [-0.417, e1[1] - 0.02, sd * 1.576], [-0.417, y0, sd * 1.576], [-1, 0, 0], BK);      // (and on down over the wing's end there: it showed white in the black gap)
    });
    [1, -1].forEach(function (sd) {
      // Underneath it's clean (the flaperon hinges are inside): just the flaperon's gap, along the span and across its inner
      // and outer ends. (The oval in the photo from below is the nav light's lens at the tip, not a cover on the wing)
      var GAP = hex("#3f454b");
      wingLine(false, [[AW.hinge - 0.0035, sd * (AW.inner - 0.02)], [AW.hinge - 0.0035, sd * (AW.outer + 0.012)]], 0.017, GAP);
      wingLine(false, [[AW.hinge - 0.0035, sd * (AW.outer + 0.006)], [0.985, sd * (AW.outer + 0.006)]], 0.011, GAP);       // (on the wing's side, so it stays with it; its inner end is a real gap)
      // Airbrake: its slot's outline on top of the wing (the airbrake itself moves: BRAKE)
      wingLine(true, [[0.36, sd * 4.5], [0.36, sd * 8.5], [0.5, sd * 8.5], [0.5, sd * 4.5], [0.36, sd * 4.5]], 0.025, D);
      // The airbrake, closed: a thin white lid flush with the wing; under it, hidden in the wing, three orange rails on black posts. They rise out of the
      // slot and in toward the cabin as they do, and each higher rail stands further in than the one below (from the user's preflight video)
      var bk = new Builder(), OR = hex("#fb6339"), OD = hex("#d24b2d");
      ribbon([4.55, 5.5, 6.5, 7.5, 8.45].map(function (z) { var x = wx(z, 0.43); return { p: [x, wingTop(x, z) + 0.0045, sd * z], n: [0, 1, 0] }; }), 0.06, hex("#141517"));      // (the slot, open under them)
      function rail(k, z, up, back) { var x = wx(6.5, 0.43) + (z - 6.5) * (wx(8.4, 0.43) - wx(4.6, 0.43)) / 3.8 + (back ? -0.011 : 0.011); return [x, wingTop(wx(z, 0.43), z) - 0.012 - k * 0.13 - (up ? 0 : 0.092), sd * z]; }
      [0, 1, 2].forEach(function (k) {
        var a = 4.62 + k * 0.2, c = 8.38 + k * 0.2, n = 14;
        function p(i, up, back) { return rail(k, lerp(a + (up ? 0 : 0.07), c - (up ? 0 : 0.03), i / n), up, back); }      // (its ends slant)
        for (var i = 0; i < n; i++) {
          [[0, 1], [1, -1]].forEach(function (f) { bk.quad(p(i, 1, f[0]), p(i + 1, 1, f[0]), p(i + 1, 0, f[0]), p(i, 0, f[0]), [f[1], 0, 0], OR); });
          [[0, 1], [1, -1]].forEach(function (f) {      // (the fold along each rail: a thin darker line)
            var q = [[i, 0.46], [i + 1, 0.46], [i + 1, 0.51], [i, 0.51]].map(function (g) { var a = vlerp(p(g[0], 1, f[0]), p(g[0], 0, f[0]), g[1]); return [a[0] + f[1] * 0.004, a[1], a[2]]; }); bk.quad(q[0], q[1], q[2], q[3], [f[1], 0, 0], hex("#b9452b"));
          });
          bk.quad(p(i, 1, 0), p(i + 1, 1, 0), p(i + 1, 1, 1), p(i, 1, 1), [0, 1, 0], OR); bk.quad(p(i, 0, 0), p(i + 1, 0, 0), p(i + 1, 0, 1), p(i, 0, 1), [0, -1, 0], OD);
        }
        [[0, -1], [n, 1]].forEach(function (e) { bk.quad(p(e[0], 1, 0), p(e[0], 1, 1), p(e[0], 0, 1), p(e[0], 0, 0), [0, 0, e[1] * sd], OD); });
      });
      // (the lid: one smooth piece following the wing, its thin edge dark)
      (function () {
        var DE = hex("#4b4442");
        function lid(u, v, up) { var z = sd * lerp(4.53, 8.47, u), x = wx(z, 0.43) + lerp(-0.065, 0.065, v) * AW.c(Math.abs(z)); return [x, wingTop(x, z) + up, z]; }
        for (var i = 0; i < 24; i++) {
          var u0 = i / 24, u1 = (i + 1) / 24;
          for (var k = 0; k < 4; k++) { bk.quad(lid(u0, k / 4, 0.01), lid(u1, k / 4, 0.01), lid(u1, (k + 1) / 4, 0.01), lid(u0, (k + 1) / 4, 0.01), [0, 1, 0], hex("#f0f3f5")); bk.quad(lid(u0, k / 4, -0.005), lid(u1, k / 4, -0.005), lid(u1, (k + 1) / 4, -0.005), lid(u0, (k + 1) / 4, -0.005), [0, -1, 0], OD); }
          [0, 1].forEach(function (v) { bk.quad(lid(u0, v, 0.01), lid(u1, v, 0.01), lid(u1, v, -0.005), lid(u0, v, -0.005), [v ? 1 : -1, 0, 0], DE); });
        }
        [0, 1].forEach(function (u) { bk.quad(lid(u, 0, 0.01), lid(u, 1, 0.01), lid(u, 1, -0.005), lid(u, 0, -0.005), [0, 0, (u ? 1 : -1) * sd], DE); });
      })();
      [5.55, 6.72, 7.9].forEach(function (ps) {                                      // the black posts, a screw on each rail
        var px = wx(ps, 0.43), py = wingTop(px, ps);
        bk.box(px, py - 0.2, sd * ps, 0.05, 0.37, 0.036, K);
        [0.055, 0.19, 0.32].forEach(function (d) { [1, -1].forEach(function (f) { bk.box(px + f * 0.026, py - d, sd * ps, 0.004, 0.017, 0.017, hex("#d9d4d0")); }); });
      });
      BRAKE[sd < 0 ? "L" : "R"] = bk;
      // Water drain holes underneath, near the back of the fixed part
      [3.5, 8, 12.5, 15.5].forEach(function (s) {
        var x = wx(s, 0.68); disc([x, wingBot(x, sd * s) - 0.012, sd * s], [0, -1, 0], 0.025, K);
      });
      // The threaded hole the tiedown ring goes in, under the wing (the ring goes with its rope: groundGear)
      var tx = wx(TIE, 0.35), ty = wingBot(tx, sd * TIE);
      disc([tx, ty - 0.013, sd * TIE], [0, -1, 0], 0.052, hex("#aeb4ba")); disc([tx, ty - 0.015, sd * TIE], [0, -1, 0], 0.03, K);
    });
    // The doors' holding pins: a tiny pin under each wing that clicks through the little hole in
    // the open door's window.
    [1, -1].forEach(function (sd) {
      var pn = DOOR_PIN[sd] = doorParts(sd).pin, wy = wingBot(pn[0], pn[2]);
      disc([pn[0], wy - 0.003, pn[2]], [0, -1, 0], 0.036, hex("#8f959a")); disc([pn[0], wy - 0.0045, pn[2]], [0, -1, 0], 0.03, hex("#1a1c1f"));
      lathe(b, [pn[0], wy + 0.01, pn[2]], [pn[0], pn[1] - 0.012, pn[2]], [[0, 0.0135], [0.62, 0.0135], [0.7, 0.0105], [0.78, 0.0105], [0.86, 0.0135], [0.95, 0.0115], [1, 0.006], [1, 0.0005]], function () { return BRASS; }, 20);
    });

    /* --- Tail: rudder hinge line and hinges, the tailplane's screw --- */
    // The seal tape: a strip stuck over each hinge gap, a little creamy on the white paint and the
    // paint's own colour where it crosses the bands (the user's photo of the fin, and their words).
    // (the flaperons' and the elevator's bend with them, so they're made as you look: bendSeal)
    var CREAM = { edge: hex("#c9bf9c"), tape: hex("#efe5c3") };
    // The rudder's, both sides: one clear strip over the gap. Its front part is stuck onto the fin: creamy on the white paint, and a little lighter than
    // the paint on the bands; that edge is cut with pinking shears, its ends are square to it and its back top corner is cut off. The rest of it lies
    // over the gap, up to the rudder's round front edge (from the user's close-ups of both sides)
    [1, -1].forEach(function (sd) {
      var W = 0.047, G = 0.062, PT = 0.0125, TD = 0.0045, SL = 0.17, n = [0, 0, sd], D = [W - TD, W * 0.45, 0, -0.014, -0.034, -G + 0.012, -G], i, y, C;
      function paint(h) { var c = hex(h); return { tape: shade(c, 1.12), base: c, edge: shade(c, 1.3), line: shade(c, 1.45) }; }
      var WT = { tape: CREAM.tape, base: hex("#f0f2f3"), edge: hex("#b9ad89"), line: hex("#7d8184") }, BL = paint(PAINT_BLUE), GR = paint("#63656a"), BANDS = [[0, 2.16, WT], [2.16, 2.33, GR], [2.33, 2.38, WT], [2.38, 3.11, BL], [3.11, 3.75, WT]];
      BL.line = hex("#e9eef2");                                      // (the white under the blue shows there)
      function at(y, d, up) { var F = finSide(y, 0.5), c = lerp(FIN.c0, FIN.c1, (y - FIN.y0) / (FIN.y1 - FIN.y0)), q = finSide(y, F.hinge - d / c); return [q.x, y, sd * (q.z + up)]; }
      function top(d) { return 3.685 + (d - W) * SL - Math.max(0, 0.012 - G - d); }
      function low(d) { return 0.05 + (d + G) * SL; }
      function dim(d) { return d > 0 ? 1 : d > -0.014 ? lerp(0.7, 0.84, -d / 0.014) : d > -0.034 ? lerp(0.84, 0.96, (-d - 0.014) / 0.02) : 1; }
      function four(P, col) { [0, 1, 2, 0, 2, 3].forEach(function (k) { b.v(P[k], n, col.length === 4 ? col[k] : col); }); }
      BANDS.forEach(function (g) {
        var N = Math.max(1, Math.round((g[1] - g[0]) / 0.18)); C = g[2];
        for (i = 0; i < N; i++) for (var j = 1; j < D.length; j++) {
          var d0 = D[j - 1], d1 = D[j], y0 = lerp(g[0], g[1], i / N), y1 = lerp(g[0], g[1], (i + 1) / N), film = d1 >= 0, up = film ? 0.009 : 0.007,
            Q = [[clamp(y0, low(d0), top(d0)), d0], [clamp(y0, low(d1), top(d1)), d1], [clamp(y1, low(d1), top(d1)), d1], [clamp(y1, low(d0), top(d0)), d0]];
          four(Q.map(function (q) { return at(q[0], q[1], up); }), film ? C.tape : [d0, d1, d1, d0].map(function (d) { return shade(C.base, d === 0 ? 0.7 : dim(d)); }));
          if (j === D.length - 1) four([[Q[1][0], -G], [Q[2][0], -G], [Q[2][0], -G - 0.003], [Q[1][0], -G - 0.003]].map(function (q) { return at(q[0], q[1], 0.0075); }), C.line);
        }
      });
      for (y = low(W); y + PT < top(W) + 0.004; y += PT) {            // its teeth, with a hair-thin edge
        BANDS.forEach(function (g) { if (y + PT / 2 >= g[0] && y + PT / 2 < g[1]) C = g[2]; });
        var P = [[y, W - TD], [y + PT / 2, W], [y + PT, W - TD]]; P.forEach(function (q) { b.v(at(q[0], q[1], 0.009), n, C.tape); });
        [[P[0], P[1]], [P[1], P[2]]].forEach(function (e) { four([e[0], e[1], [e[1][0], e[1][1] - 0.0018], [e[0][0], e[0][1] - 0.0018]].map(function (q) { return at(q[0], q[1], 0.0098); }), C.edge); });
      }
      [[W - TD, 0.012 - G], [0.012 - G, -G]].forEach(function (e) { four([[top(e[0]), e[0]], [top(e[1]), e[1]], [top(e[1]) - 0.0022, e[1]], [top(e[0]) - 0.0022, e[0]]].map(function (q) { return at(q[0], q[1], 0.0098); }), hex("#a8a190")); });
    });
    // The tailplane's attach screw: a small black hole on top, in the middle, with the screw in it
    var sv = Math.acos(-0.2) / (Math.PI * 2), sp = section(AT, 0, sv, 1);       // 40% back along the chord
    disc([sp[0], sp[1] + 0.006, 0], [0, 1, 0], 0.06, hex("#0b0c0d"));
    disc([sp[0], sp[1] + 0.009, 0], [0, 1, 0], 0.03, hex("#3b3f43"));
    // Two thin whip antennas on the fin, one on each side high up, raked right back so they
    // reach past the rudder, each with a small white ball on the tip. N388EA has none (the user's
    // photos of its fin), so they are a part of their own, drawn for the others
    FIN_WHIPS = new Builder();
    [[1, 2.85], [-1, 2.5]].forEach(function (a) {
      var sd = a[0], q = finSide(a[1], 0.18), base = [q.x, a[1], sd * (q.z + 0.012)],
        tip = [q.x - 2.35, a[1] + 0.3, sd * (q.z + 0.13)];
      ellipsoid(FIN_WHIPS, base, 0.09, 0.04, 0.03, D);
      FIN_WHIPS.rod(base, tip, 0.013, K);
      ellipsoid(FIN_WHIPS, tip, 0.04, 0.04, 0.04, hex("#f2f2ee"));
    });
  }
  function mix3(a, c, t) { return [lerp(a[0], c[0], t), lerp(a[1], c[1], t), lerp(a[2], c[2], t)]; }
  // A small rounded blob (lights) centred at c, half-sizes rx, ry, rz.
  function ellipsoid(b, c, rx, ry, rz, col) {
    var big = Math.max(rx, ry, rz) > 0.035;                    // (tiny screws and bolts stay simple)
    b.surf(big ? 18 : 8, big ? 28 : 12, function (u, v) {
      var t = Math.PI * u, a = v * Math.PI * 2;
      return [c[0] + rx * Math.cos(t), c[1] + ry * Math.sin(t) * Math.sin(a), c[2] + rz * Math.sin(t) * Math.cos(a)];
    }, col);
  }

  // The registration (tail number) painted on both sides of the boom, in front of the fin, as on the
  // real ones: a see-through picture laid just over the skin.
  function regDecalModel() {
    var b = new Builder(), X0 = -9.47, X1 = -7.17, H = 0.275, NX = 14, NY = 8, w = [1, 1, 1];
    [-1, 1].forEach(function (sd) {
      function P(i, j) {
        var x = lerp(X0, X1, i / NX), dy = 0.02 + lerp(-H, H, j / NY), d = Math.asin(clamp(dy / BODY_F.up(x), -0.99, 0.99)) * 180 / Math.PI,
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
    var tw = g.measureText(tail || "").width || 1, cap = g.measureText("H").actualBoundingBoxAscent + g.measureText("H").actualBoundingBoxDescent || 120;
    g.setTransform(Math.min(1.9, 855 / tw), 0, 0, 200 / cap, 512, 128 + 200 / cap * (g.measureText("H").actualBoundingBoxAscent - g.measureText("H").actualBoundingBoxDescent) / 2);
    g.fillText(tail || "", 0, 0);
    return c;
  }

  // The "ALPHA trainer" logo on each side, white in the blue band behind the doors (its slope follows the band).
  // A point on the body's side at x and height y (sd = 1 right, -1 left): for lettering laid on it.
  function sideAt(x, y, sd, out) {
    var p = [x, y, sd * BODY_F.half(x, y)], n = BODY_F.normal(p);
    return { p: addScaled(p, n, out === undefined ? 0.012 : out), n: n };
  }
  // A picture laid on something: P(a, c) is a point { p, n } for a across it (0 = its left side as
  // you read it) and c down it (0 = its top), R its place in the picture [x, y, w, h] (0 to 1).
  function sticker(b, nx, ny, P, R0, tile, lit) {      // (tile(i, j): each square's own piece of the picture; lit(a, c): how much light gets there)
    var w = [1, 1, 1];
    for (var i = 0; i < nx; i++) for (var j = 0; j < ny; j++) {
      var q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], s = q.map(function (k) { return P(k[0] / nx, k[1] / ny); }),
        R = tile ? tile(i, j) : R0, uv = q.map(function (k) { return tile ? [R[0] + R[2] * (k[0] - i), R[1] + R[3] * (k[1] - j)] : [R[0] + R[2] * k[0] / nx, R[1] + R[3] * k[1] / ny]; });
      if (lit) w = q.map(function (k) { var l = lit(k[0] / nx, k[1] / ny); return typeof l === "number" ? [l, l, l] : l; });
      [0, 1, 2, 0, 2, 3].forEach(function (k) { b.v(s[k].p, s[k].n, lit ? w[k] : w, uv[k]); });
    }
  }
  // The lettering in the blue: ALPHA TRAINER on the band, LIGHT SPORT in the line along the cowling (LOGO: how many pixels of logoCanvas to
  // the foot, where each line stands in it, and the line on the airplane: its left end on the right side of the body, and how it slopes)
  var LOGO = { a: { k: 950, y: 220, w: 2048, h: 256, x0: -3.297, y0: 0.128, turn: -0.0794 }, s: { k: 1500, y: 400, w: 1536, h: 256, x0: 3.165, y0: -0.4035, turn: -0.0962 } };
  function logoDecalModel() {
    var b = new Builder();
    [-1, 1].forEach(function (sd) {
      ["a", "s"].forEach(function (q) {
        var L = LOGO[q], top = q === "a" ? 0 : 256, c1 = Math.cos(L.turn), s1 = Math.sin(L.turn);      // (each line is turned as a whole: along it, and square up from it)
        sticker(b, 24, 6, function (a, c) {
          var t = (sd > 0 ? a : 1 - a) * L.w / L.k, h = (L.y - top - c * L.h) / L.k;
          return sideAt(L.x0 + t * c1 - s1 * h, L.y0 + t * s1 + h * c1, sd, 0.006);
        }, [0, top / 512, L.w / 2048, 0.5]);
      });
    });
    return b;
  }
  // Everything else written on the airplane and in its cabin, from the photos of N388EA: one big
  // picture (marksCanvas), each piece with its place in it in pixels of 2048.
  var MARK = { fin: [0, 0, 1024, 352], warn: [1536, 0, 512, 576], sport: [0, 352, 1024, 160], plate: [1024, 400, 160, 224],
               gas: [1184, 400, 352, 168], helix: [0, 512, 1024, 136], maker: [0, 652, 336, 84], guard: [344, 652, 128, 80], dnp: [0, 736, 256, 48], comp: [256, 736, 256, 96], belt: [0, 832, 1024, 96],
               flaps: [0, 928, 512, 96], pull: [512, 928, 512, 96], heads: [1024, 640, 256, 64], mics: [1280, 640, 256, 64], brake: [1536, 640, 256, 48], fluid: [1536, 688, 256, 112],
               seat: [0, 1024, 512, 1024], headp: [512, 1024, 512, 1024], cushion: [1024, 1024, 1024, 704], pad: [1024, 1728, 320, 320], rbf: [1360, 1740, 640, 112],
               // the cabin's floor and levers: the black mat, the carbon plates, and the labels lying on the floor
               mat: [1360, 1862, 186, 186], fuel: [1546, 1862, 186, 186], trimk: [1732, 1862, 186, 186], foot: [1024, 704, 512, 320], bplate: [1792, 576, 256, 448],
               weave: [1536, 576, 256, 64], pedal: [1536, 800, 256, 128], quad: [512, 736, 512, 52], roll: [512, 788, 512, 44], rim: [1184, 568, 256, 64], pages: [0, 784, 256, 48], doorL: [1536, 928, 256, 48], doorR: [1536, 976, 256, 48], coolT: [1918, 1862, 130, 62], oilT: [1918, 1924, 130, 44], foil: [1918, 1968, 128, 80] };
  // One more picture, for things in the cabin that came later (moreCanvas): the handbook in the left tray, and what's behind the seats. Its places in pixels of 1024
  var MORE = { cover: [0, 0, 332, 512], pages: [0, 512, 320, 64], cweave: [340, 0, 160, 160], pebble: [508, 0, 160, 160], velcro: [676, 0, 104, 392], qr: [788, 0, 220, 72], tag: [788, 80, 128, 48], felt: [788, 136, 96, 96], aoa: [788, 240, 96, 44], pitot: [892, 240, 96, 44], tank: [340, 168, 300, 480], decalin: [700, 480, 300, 509] };
  // The bottle of fuel additive behind the left seat: where it stands (the middle of its bottom), how far it's turned to the left (degrees), and its size. onBottle: a from its middle to its right
  // (as you look at it), h up from the floor, c out toward you
  var BOTTLE = { p: [-0.81, -1.166, -0.362], turn: 18, s: 1.08 };
  function onBottle(a, h, c) { var t = BOTTLE.turn * Math.PI / 180, S = BOTTLE.s, C = Math.cos(t), N = Math.sin(t); return [BOTTLE.p[0] + S * (c * C - a * N), BOTTLE.p[1] + S * h, BOTTLE.p[2] - S * (c * N + a * C)]; }
  function moreUV(k, e) { var q = MORE[k]; e = e === undefined ? 1.5 : e; return [(q[0] + e) / 1024, (q[1] + e) / 1024, (q[2] - 2 * e) / 1024, (q[3] - 2 * e) / 1024]; }
  function moreCanvas() {
    var c = document.createElement("canvas"), g = c.getContext("2d"); c.width = c.height = 1024;
    function at(k, draw) { var q = MORE[k]; g.save(); g.beginPath(); g.rect(q[0], q[1], q[2], q[3]); g.clip(); g.translate(q[0], q[1]); draw(q[2], q[3]); g.restore(); }
    function text(t, x, y, px, col, w, bold) { g.fillStyle = col; g.textAlign = "center"; g.textBaseline = "middle"; g.font = (bold || "600 ") + px + "px Arial, Helvetica, sans-serif"; if (w) g.fillText(t, x, y, w); else g.fillText(t, x, y); }
    at("cover", function (w, h) {                           // the handbook's title page, behind clear plastic
      var B = "#1f6fa8", D = "#1d2a36", i; g.fillStyle = "#eceef0"; g.fillRect(0, 0, w, h);
      g.fillStyle = B; g.fillRect(0, 0, w, 58); g.fillStyle = "#c9ced3"; g.fillRect(0, 58, w, 7); g.fillStyle = B; g.fillRect(0, h - 30, w, 30);
      text("PILOT'S", w / 2, 112, 50, D, 230, "bold "); text("OPERATING", w / 2, 164, 50, D, 284, "bold "); text("HANDBOOK", w / 2, 216, 50, D, 284, "bold ");
      g.save(); g.translate(w / 2, 338); g.fillStyle = "#8f9ba6"; g.strokeStyle = "#8f9ba6";      // (a small airplane from above)
      g.beginPath(); g.ellipse(0, 0, 9, 62, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(-120, -14); g.quadraticCurveTo(-60, -27, 0, -28); g.quadraticCurveTo(60, -27, 120, -14); g.lineTo(120, -5); g.lineTo(0, -4); g.lineTo(-120, -5); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(-34, 58); g.lineTo(0, 49); g.lineTo(34, 58); g.lineTo(34, 66); g.lineTo(-34, 66); g.closePath(); g.fill(); g.fillRect(-14, -65, 28, 3); g.restore();
      text("ALPHA TRAINER", w / 2, 436, 32, B, 250, "bold ");
      for (i = 0; i < 28; i++) { g.fillStyle = "#5d666e"; g.beginPath(); g.arc(9, 9 + i * (h - 18) / 27, 3.6, 0, 7); g.fill(); }      // (the holes for the wire along its left edge)
    });
    at("pages", function (w, h) {                           // the edges of its pages
      g.fillStyle = "#a9a7a2"; g.fillRect(0, 0, w, h);
      for (var k = 0; k < h; k++) { var r = Math.sin(k * 45.17) * 43758.5; r -= Math.floor(r); g.strokeStyle = r < 0.2 ? "#8c8a86" : r < 0.55 ? "#c9c7c2" : "#e4e2dd"; g.lineWidth = 0.55 + r * 0.45; g.beginPath(); g.moveTo(0, k + r); g.bezierCurveTo(w * 0.3, k + 0.8 - r * 0.8, w * 0.65, k + r * 0.7, w, k + 0.5); g.stroke(); }
      for (k = 0; k < 9; k++) { g.fillStyle = "rgba(92,90,86,.32)"; g.fillRect(0, (k * 23.7 + 5) % h, w, 0.9); }
    });
    // --- behind the seats. The carbon weave and the ceiling's pebbled plastic repeat every 128 pixels (with 16 more round them, so nothing else shows at the edges)
    var sd = 7; function rnd() { sd = sd * 16807 % 2147483647; return sd / 2147483647; }
    at("cweave", function (w, h) {
      for (var i = 0; i < 20; i++) for (var j = 0; j < 20; j++) {
        var up = (i + j) % 2, q = up ? g.createLinearGradient(i * 8, 0, i * 8 + 8, 0) : g.createLinearGradient(0, j * 8, 0, j * 8 + 8);
        q.addColorStop(0, "#0c0d0f"); q.addColorStop(0.5, up ? "#3d4045" : "#24262a"); q.addColorStop(1, "#0c0d0f"); g.fillStyle = q; g.fillRect(i * 8, j * 8, 8, 8);
      }
    });
    at("pebble", function (w, h) {
      g.fillStyle = "#63666a"; g.fillRect(0, 0, w, h);
      for (var i = 0; i < 620; i++) {
        var x = rnd() * 128, y = rnd() * 128, r = 1.6 + rnd() * 2.4, a = rnd() * 3, k, m;
        for (k = -1; k < 2; k++) for (m = -1; m < 2; m++) { var X = x + 16 + k * 128, Y = y + 16 + m * 128; if (X < -6 || Y < -6 || X > w + 6 || Y > h + 6) continue; [["rgba(26,28,31,.55)", 0.9], ["rgba(172,176,180,.5)", -0.7]].forEach(function (c) { g.fillStyle = c[0]; g.beginPath(); g.ellipse(X + c[1], Y + c[1], r, r * 0.62, a, 0, 7); g.fill(); }); g.fillStyle = "rgba(96,99,103,.9)"; g.beginPath(); g.ellipse(X, Y, r * 0.8, r * 0.46, a, 0, 7); g.fill(); }
      }
    });
    at("velcro", function (w, h) {                          // a whole strip of it: fine ribs across, its corners cut off
      g.fillStyle = "#2b2c30"; g.fillRect(0, 0, w, h);
      for (var y = 0; y < h; y += 4) { g.fillStyle = "rgba(92,94,100," + (0.3 + 0.25 * rnd()).toFixed(2) + ")"; g.fillRect(0, y, w, 1.6); g.fillStyle = "rgba(10,10,12,.55)"; g.fillRect(0, y + 2.2, w, 1.4); }
      for (var i = 0; i < 2600; i++) { g.fillStyle = i % 2 ? "rgba(12,12,14,.35)" : "rgba(128,130,136,.2)"; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2.5, 1); }
      g.fillStyle = "#b9bec6"; [[0, 0, 1, 1], [w, 0, -1, 1], [w, h, -1, -1], [0, h, 1, -1]].forEach(function (q) { g.beginPath(); g.moveTo(q[0], q[1]); g.lineTo(q[0] + q[2] * 12, q[1]); g.lineTo(q[0], q[1] + q[3] * 12); g.closePath(); g.fill(); });
    });
    at("felt", function (w, h) { g.fillStyle = "#26272a"; g.fillRect(0, 0, w, h); for (var i = 0; i < 1500; i++) { var x = rnd() * w, y = rnd() * h, a = rnd() * 6.3; g.strokeStyle = i % 3 ? "rgba(8,8,10,.4)" : "rgba(112,114,120,.4)"; g.lineWidth = 0.8; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 5 * Math.cos(a), y + 5 * Math.sin(a)); g.stroke(); } });
    at("qr", function (w, h) {                              // two labels on the storage's side wall (their small print can't be read in the picture: grey lines)
      g.fillStyle = "#e9eaec"; g.fillRect(0, 0, w, h); g.fillStyle = "rgba(70,74,82,.55)"; [[10, 9, 112], [10, 17, 138], [10, 25, 96], [10, 33, 124], [10, 41, 84]].forEach(function (q) { g.fillRect(q[0], q[1], q[2], 2.6); });
      g.fillStyle = "#23252a"; for (var x = 10; x < 150; x += 3 + rnd() * 5) g.fillRect(x, 54, 1 + rnd() * 2.4, 10);
      for (var i = 0; i < 13; i++) for (var j = 0; j < 13; j++) { var e = Math.min(i, 12 - i) < 4 && Math.min(j, 12 - j) < 4 && !(i > 8 && j > 8), m = Math.max(Math.abs((i > 6 ? 12 - i : i) - 1.5), Math.abs((j > 6 ? 12 - j : j) - 1.5)); if (e ? m !== 1 && m < 2 || m === 0.5 : rnd() < 0.48) g.fillRect(166 + i * 3.4, 12 + j * 3.4, 3.5, 3.5); }
    });
    [["aoa", "AOA"], ["pitot", "PITOT"]].forEach(function (q) { at(q[0], function (w, h) { g.fillStyle = "#e9eae8"; g.fillRect(0, 0, w, h); text(q[1], w / 2, h / 2 + 1, 25, "#22252a", w - 16, "bold "); }); });
    at("tag", function (w, h) { g.fillStyle = "#8d9196"; g.fillRect(0, 0, w, h); g.fillStyle = "#c3c7cb"; g.fillRect(4, 4, w - 8, h - 8); g.fillStyle = "rgba(50,54,60,.7)"; [[12, 11, 56], [12, 20, 78]].forEach(function (q) { g.fillRect(q[0], q[1], q[2], 4); }); for (var x = 12; x < 108; x += 3 + rnd() * 4) g.fillRect(x, 30, 1 + rnd() * 2, 9); });
    at("decalin", function (w, h) {                         // the additive bottle's label (its small print can't be read in the picture: grey lines)
      g.fillStyle = "#f3f3f6"; g.fillRect(0, 0, w, h);
      function rings(x, y, r) { g.strokeStyle = "#5b616b"; g.lineWidth = 2; [0, 1].forEach(function (k) { g.beginPath(); for (var i = 0; i < 6; i++) g[i ? "lineTo" : "moveTo"](x + k * r * 1.732 + r * Math.sin(i * Math.PI / 3), y + r * Math.cos(i * Math.PI / 3)); g.closePath(); g.stroke(); }); }
      function lines(y, L, d) { g.fillStyle = "rgba(92,97,108,.62)"; L.forEach(function (q, i) { for (var x = 24; x < 24 + q;) { var l = 8 + rnd() * 22; g.fillRect(x, y + i * d, Math.min(l, 24 + q - x), 4); x += l + 5; } }); }
      rings(34, 36, 17); text("Decalin RunUp", 172, 44, 27, "#3b4049", 178, "bold "); text("TM", 276, 38, 11, "#3b4049");
      text("Additive for Fuel", w / 2, 78, 20, "#3b4049"); text("Lead Scavenging Additive", w / 2, 108, 21, "#3b4049", 260); text("for Aviation 100LL", w / 2, 132, 21, "#3b4049", 230);
      lines(158, [252], 0); lines(184, [250, 244, 252, 236, 104], 15); text("Disclaimer:", 66, 278, 15, "#3b4049"); lines(294, [250, 252, 246, 250, 252, 120], 12);
      rings(30, 398, 17); text("Decalin Chemicals", 174, 408, 23, "#3b4049", 200, "bold "); lines(438, [246, 238], 20); lines(480, [170], 0);
    });
    at("tank", function (w, h) {                            // the tank from in front, one half of it (from the middle out, 0.93 down to -0.83): milky plastic, the fuel showing through it up to its level
      var S = w / 1.1; function Y(y) { return (0.93 - y) * S; }
      var q = g.createLinearGradient(0, 0, 0, h), y; q.addColorStop(0, "#dcdcdf"); q.addColorStop(0.3, "#e9e9ec"); q.addColorStop(1, "#d3d5dd"); g.fillStyle = q; g.fillRect(0, 0, w, h);
      q = g.createLinearGradient(0, Y(FUEL_Y), 0, h); q.addColorStop(0, "#a3acc8"); q.addColorStop(0.2, "#a9b3cc"); q.addColorStop(1, "#8f9cb8"); g.fillStyle = q; g.fillRect(0, Y(FUEL_Y), w, h);
      [[0.022, "rgba(163,172,200,.28)"], [0.012, "rgba(163,172,200,.4)"], [0.005, "rgba(150,160,192,.7)"]].forEach(function (k) { g.fillStyle = k[1]; g.fillRect(0, Y(FUEL_Y + k[0]), w, k[0] * S + 1); });
      for (y = 9; y > 0; y--) {                             // (a hollow low on its front)
        g.beginPath(); g.moveTo(0.42 * S, Y(-0.62)); g.quadraticCurveTo(0.405 * S, Y(-0.37), 0.52 * S, Y(-0.36)); g.quadraticCurveTo(0.78 * S, Y(-0.37), 0.96 * S, Y(-0.5)); g.lineTo(0.94 * S, Y(-0.62)); g.closePath();
        g.lineWidth = y * 2; g.lineJoin = "round"; g.strokeStyle = g.fillStyle = "rgba(84,104,128,.055)"; g.stroke(); g.fill();
      }
      // the level marks, one a gallon, and a red line where it's full
      g.fillStyle = "rgba(38,43,52,.82)"; [-0.1, 0.02, 0.13, 0.24, 0.35, 0.46, 0.58, 0.71].forEach(function (m, i) { g.fillRect(0.4 * S, Y(m) - 1.2, (i % 2 ? 0.085 : 0.055) * S, 2.4); }); g.fillRect(0.4 * S - 1.2, Y(0.8), 2.4, 0.9 * S); g.fillStyle = "#c8202a"; g.fillRect(0.33 * S, Y(0.8) - 2, 0.2 * S, 4.5);
    });
    return c;
  }
  function markUV(k) { var q = MARK[k], e = 3; return [(q[0] + e) / 2048, (q[1] + e) / 2048, (q[2] - 2 * e) / 2048, (q[3] - 2 * e) / 2048]; }   // (a little in from its edges)
  function marksModel() {
    var b = new Builder();
    [-1, 1].forEach(function (sd) {
      function onFin(x0, x1, y0, y1, k, nx, turn, up) {    // x0: its front edge, x1: its back edge; turn: how far it's leaning back (degrees); up: how far off the skin
        sticker(b, nx || 8, 4, function (a, c) {
          var x = sd > 0 ? lerp(x1, x0, a) : lerp(x0, x1, a), y = lerp(y1, y0, c), t = (turn || 0) * D2R, mx = (x0 + x1) / 2, my = (y0 + y1) / 2, dx = x - mx, dy = y - my;
          x = mx + dx * Math.cos(t) - dy * Math.sin(t); y = my + dx * Math.sin(t) + dy * Math.cos(t);
          return { p: [x, y, sd * (Math.max(finHalf(x, y), y < 0.5 && x > -12.6 ? tailHalf(x, y) : 0) + (up || 0.008))], n: [0, 0, sd] };
        }, markUV(k));
      }
      // (on the right it starts just in front of the hinge line, as two sister airplanes' photos show; its end lies over the tape)
      if (sd < 0) onFin(-11.63, -12.82, 2.41, 2.819, "fin", 16, 0, 0.0125); else onFin(-11.68, -12.787, 2.424, 2.804, "fin", 16, 0, 0.0125);
      onFin(-12.273, -12.4, 0.074, 0.331, "plate", 4, 8.5);
      sticker(b, 24, 4, function (a, c) { var x = lerp(1.15, 2.686, sd > 0 ? a : 1 - a); return sideAt(x, lerp(-1.077, -1.317, c) - 0.035 * (x - 1.2), sd, 0.006); }, markUV("sport"));
      sticker(b, 8, 8, function (a, c) { var t = sd > 0 ? a : 1 - a; var x = lerp(-0.585, -0.352, t), S = NECK.side(x, lerp(1.465, 1.203, c)), n = [S.n[0], S.n[1], sd * S.n[2]]; return { p: addScaled([x, S.p[1], sd * S.p[2]], n, 0.012), n: n }; }, markUV("warn"));
    });
    (function () {                                   // where the parachute's rocket blows out, low on the right behind the cabin (the ring under it: alphaDetails)
      var X = -1.33, t = BODY_F.deg(X, -1.083, 1.28), f = BODY_F.deg(X, -1.15, 1.198);
      sticker(b, 8, 6, function (a, c) { return bodySkin(lerp(-1.442, -1.218, a), lerp(t, f, c), 0.006); }, markUV("gas"));
    })();
    sticker(b, 1, 1, function (a, c) { return { p: GPS_TOP(lerp(-0.8165, -0.8365, c), lerp(-0.051, 0.061, a), 0.0012), n: [0, 1, 0] }; }, markUV("dnp"));
    return b;
  }
  function bladeMarks() {                        // on both blades, read from in front: the black HELIX sticker, the pale guard on the leading edge; on one the maker's plate
    var b = new Builder(), R = 2.7, Q = Math.PI / 2;
    function face(f, y, a, out) { return bladeFace(R, f, y, a, out); }
    function flat(f, y0, y1, z0, z1, nx, ny, tile) { // a sticker on its front, y0 to y1 out, its top at z0 (feet from the middle line, + toward the leading edge; as a curve, 0 at y0 to 1 at y1)
      sticker(b, nx, ny, function (a, c) {
        var y = lerp(y0, y1, a), z = lerp(z0(a), z1(a), c), q = bladeShape(R, y); return face(f, y, Math.asin(clamp(z / (z > 0 ? q.L : q.T), -1, 1)), 0.0015);
      }, markUV(tile));
    }
    [1, -1].forEach(function (f) {
      flat(f, 0.684, 1.544, smoothCurve([0, 0.25, 0.55, 0.85, 1], [0.0335, 0.0333, 0.0254, 0.0151, 0.007]), smoothCurve([0, 0.12, 0.4, 1], [-0.0767, -0.083, -0.0825, -0.0875]), 24, 5, "helix");
      sticker(b, 40, 14, function (a, c) {         // the guard: from its hollowed end out to the tip, and round the edge to the back
        var y = lerp(1.505 + 0.044 * Math.pow(Math.max(0, Math.sin(Math.PI * c)), 0.3), 2.688, a * a * 0.4 + a * 0.6), q = bladeShape(R, y), in0 = Math.asin(clamp(1 - 0.029 / Math.max(q.L, 0.05), 0, 0.98));
        return face(f, y, lerp(in0, 2 * Q - in0, c), 0.0022);
      }, markUV("guard"));
    });
    flat(1, 0.707, 0.886, smoothCurve([0, 1], [-0.1356, -0.1526]), smoothCurve([0, 1], [-0.1926, -0.2027]), 6, 3, "maker");
    return b;
  }
  function marksCanvas() {
    var c = document.createElement("canvas"), g, F = " Arial, Helvetica, sans-serif";
    c.width = c.height = 2048; g = c.getContext("2d"); g.lineJoin = "round";
    function at(k, fn) { var q = MARK[k]; g.save(); g.beginPath(); g.rect(q[0], q[1], q[2], q[3]); g.clip(); g.translate(q[0], q[1]); fn(q[2], q[3]); g.restore(); }
    function text(s, x, y, px, col, wide, font, align) {
      g.save(); g.translate(x, y); g.font = (font === undefined ? "bold " : font) + px + "px" + F; g.fillStyle = col; g.textBaseline = "middle"; g.textAlign = align || "center";
      if (wide) g.scale(wide / g.measureText(s).width, 1);
      g.fillText(s, 0, 0); g.restore();
    }
    function line(P, w, col, close) { g.beginPath(); P.forEach(function (p, i) { if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); if (close) g.closePath(); g.lineWidth = w; g.strokeStyle = col; g.stroke(); }
    function fill(P, col) { g.beginPath(); P.forEach(function (p, i) { if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); g.closePath(); g.fillStyle = col; g.fill(); }
    // the PIPISTREL wordmark: thin square letters, each 1 wide and 1 high, as lines
    var GL = { P: [[[-0.16, 0], [1, 0], [1, 0.5], [0, 0.5], [0, 1.04]]], I: [[[0, 0], [0, 1]]], S: [[[1, 0], [0, 0], [0, 0.5], [1, 0.5], [1, 1], [0, 1]]], T: [[[0, 0], [1, 0]], [[0.5, 0], [0.5, 1]]],
               R: [[[0, 0], [1, 0], [1, 0.5], [0, 0.5], [0, 1.04]], [[0.55, 0.5], [1, 1.04]]], E: [[[0, 0], [1, 0]], [[1, 0.5], [0, 0.5], [0, 1], [1, 1]]], L: [[[0, 0], [0, 1], [1, 1]]] };
    function wordmark(x, y, w, h, gap, lw, col) {
      "PIPISTREL".split("").forEach(function (ch) {
        GL[ch].forEach(function (P) { line(P.map(function (p) { return [x + p[0] * w, y + p[1] * h]; }), lw, col); });
        x += (ch === "I" ? 0 : w) + gap;
      });
    }
    // (both traced from the user's photo of the rudder, laid flat: "fin" in that picture's own pixels)
    at("fin", function () {
      var T = 94, M = 137.5, B = 185, C = 103.5, D = 175.5, K = "#fff";
      g.setTransform(0.7823, 0, 0, 0.7823, MARK.fin[0] - 25.8, MARK.fin[1] + 102.4); g.lineWidth = 19; g.strokeStyle = g.fillStyle = K; g.lineJoin = "miter";
      function way(P, r) {                                 // a stroke along P, its corners [x, y, 1] rounded with the radius r
        g.beginPath(); P.forEach(function (p, i) { if (!i) g.moveTo(p[0], p[1]); else if (p[2]) g.arcTo(p[0], p[1], P[i + 1][0], P[i + 1][1], r); else g.lineTo(p[0], p[1]); }); g.stroke();
      }
      [[81, 171.5, 62], [243.5, 337.5, 231], [690, 800.5, 674]].forEach(function (q, i) {      // P, P, R
        way([[q[2], C], [q[1], C, 1], [q[1], M, 1], [q[0], M], [q[0], B]], 16.9); if (!i) fill([[53, T], [64, T], [64, T + 19], [70, T + 19]], K);
      });
      fill([[752, M], [777, M], [823, B], [797, B]], K);
      [206.5, 373.5].forEach(function (x) { way([[x, T], [x, B]]); });
      way([[400, M - 9.4], [400.5, M - 9.4]], 1); way([[412, M], [518.5, M, 1], [518.5, D, 1], [406, D]], 18.9);      // S: its lower part, its rounded left end, its top bar
      g.beginPath(); g.moveTo(413, M - 9.5); g.lineTo(401, M - 9.5); g.quadraticCurveTo(401, M + 9.5, 416, M + 9.5); g.lineTo(416, M - 9.5); g.fill();
      [[400, 518], [826, 946]].forEach(function (q) { g.beginPath(); g.moveTo(q[0], T + 19); g.quadraticCurveTo(q[0] + 1, T, q[0] + 17, T); g.lineTo(q[1], T); g.lineTo(q[1] - 16, T + 19); g.fill(); });
      way([[534, C], [658, C]]); way([[600, C], [600, B]]);
      way([[950, M], [837, M], [837, D, 1], [955, D]], 16); way([[975.5, T], [975.5, D, 1], [1099, D]], 16);
      fill([[1021, 90], [1137, 64], [1142, 66], [1178, 99], [1205, 64], [1318, 87], [1228, 92], [1188, 134], [1174, 134], [1126, 92]], K);      // the bird
      g.font = "500 33px" + F; g.textBaseline = "alphabetic"; g.textAlign = "center";
      "BYTEXTRONeAVIATION".split("").forEach(function (ch, i) { g.fillText(ch, [214, 252, 322, 362, 403, 446, 484, 525, 570, 642, 682, 720, 752, 795, 834, 863, 906, 953][i], 287); });
    });
    at("warn", function () {                               // the orange parachute warning
      g.lineJoin = "round"; [[30, "rgba(96, 102, 108, .5)"], [25, "#f3f4f3"]].forEach(function (q) {                       // (the clear film it's printed on reaches a little further)
        line([[256, 63], [417, 355], [95, 355]], 14 + 2 * q[0], q[1], true); line([[40, 431], [472, 431], [472, 536], [40, 536]], 2 * q[0], q[1], true); fill([[256, 40], [430, 366], [430, 420], [84, 420], [84, 366]], "#f3f4f3"); fill([[40, 431], [472, 431], [472, 536], [40, 536]], "#f3f4f3"); });
      fill([[256, 63], [417, 355], [95, 355]], "#15161a"); line([[256, 63], [417, 355], [95, 355]], 44, "#15161a", true);
      fill([[258, 86], [404, 344], [112, 344]], "#d9601f"); var K = "#15161a"; g.fillStyle = g.strokeStyle = K;
      g.beginPath(); g.moveTo(218, 209); g.bezierCurveTo(220, 141, 316, 141, 318, 209); g.closePath(); g.fill();
      g.lineWidth = 3.5; [-48, -33, -14, 14, 28, 48].forEach(function (d) { g.beginPath(); g.moveTo(268 + d, 209); g.lineTo(264, 284); g.stroke(); });
      g.save(); g.translate(266, 303); g.scale(0.46, 0.46); g.rotate(-0.1);
      g.beginPath(); g.moveTo(-130, 18); g.quadraticCurveTo(-125, -12, -70, -16); g.quadraticCurveTo(-40, -48, 10, -38); g.lineTo(40, -16); g.lineTo(110, -22); g.lineTo(138, -84); g.lineTo(160, -82); g.lineTo(150, -14); g.lineTo(40, 26); g.quadraticCurveTo(-60, 46, -130, 18); g.fill();
      g.beginPath(); g.moveTo(-60, 14); g.lineTo(190, 36); g.lineTo(195, 48); g.lineTo(40, 42); g.lineTo(-205, -6); g.lineTo(-200, -20); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(40, -34); g.lineTo(196, -6); g.lineTo(196, 4); g.lineTo(60, -12); g.closePath(); g.fill(); g.restore();
      text("WARNING", 260, 362, 29, "#d9601f", 170); text("1111553", 406, 391, 15, K, 56, "");
      line([[26, 417], [486, 417], [486, 550], [26, 550]], 8, K, true);
      ["This aircraft is equipped with", "a ballistically-deployed", "emergency parachute system"].forEach(function (s, q) { text(s, 256, 443 + q * 41, 34, K, [430, 340, 432][q]); });
    });
    at("sport", function () { lettering(g, SPORT, 1.15, 1024 / 1.536, 141.3, 120, "100px" + F, "#50555a", 3.4); });
    at("plate", function (w, h) {
      g.fillStyle = "#1c1e21"; g.fillRect(0, 0, w, h);
      [[13, 11], [147, 11], [13, 213], [147, 213]].forEach(function (q) { g.beginPath(); g.ellipse(q[0], q[1], 10, 8, 0, 0, 7); g.fillStyle = "#c3c8cd"; g.fill(); g.beginPath(); g.ellipse(q[0], q[1], 5, 4, 0, 0, 7); g.fillStyle = "#3a3d41"; g.fill(); });
      for (var i = 0; i < 9; i++) { g.fillStyle = "#43474c"; g.fillRect(24, 38 + i * 17, i % 3 ? 112 : 70, 3); }
    });
    at("gas", function () {
      g.beginPath(); g.moveTo(26, 8); [[344, 8, 344, 160], [344, 160, 8, 160], [8, 160, 8, 8], [8, 8, 344, 8]].forEach(function (q) { g.arcTo(q[0], q[1], q[2], q[3], 14); }); g.closePath(); g.lineWidth = 9; g.strokeStyle = "#b3202a"; g.stroke();
      text("ROCKET GAS", 176, 54, 66, "#ab1a26", 306); text("EXHAUST", 176, 116, 66, "#ab1a26", 214);
    });
    function brush(P, col) {                               // a brush stroke through P: [x, y, how wide there]
      var X = [], Y = [], U = [], V = [], S = [0], i, k, L = [], M = [], fx, fy, fw, N = 48;
      P.forEach(function (p, j) { if (j) S.push(S[j - 1] + Math.hypot(p[0] - P[j - 1][0], p[1] - P[j - 1][1])); X.push(p[0]); Y.push(p[1]); U.push(p[2]); });
      fx = smoothCurve(S, X); fy = smoothCurve(S, Y); fw = smoothCurve(S, U);
      for (i = 0; i <= N; i++) { k = S[S.length - 1] * i / N; V.push([fx(k), fy(k), fw(k)]); }
      V.forEach(function (p, j) { var a = V[Math.max(0, j - 1)], c = V[Math.min(N, j + 1)], l = Math.hypot(c[0] - a[0], c[1] - a[1]), dx = -(c[1] - a[1]) / l * p[2] / 2, dy = (c[0] - a[0]) / l * p[2] / 2; L.push([p[0] + dx, p[1] + dy]); M.unshift([p[0] - dx, p[1] - dy]); });
      fill(L.concat(M), col); [V[0], V[N]].forEach(function (p) { g.beginPath(); g.arc(p[0], p[1], p[2] / 2, 0, 7); g.fill(); });
    }
    // (traced from the user's photo, laid flat: x outward along the blade, the top toward the leading edge)
    at("helix", function (w, h) {
      function way(o, r) { g.beginPath(); g.moveTo(o + r, o); [[w - o, o, w - o, h - o], [w - o, h - o, o, h - o], [o, h - o, o, o], [o, o, w - o, o]].forEach(function (q) { g.arcTo(q[0], q[1], q[2], q[3], r); }); g.closePath(); }
      g.clearRect(0, 0, w, h); way(3, 20); g.fillStyle = "#050607"; g.fill(); g.lineWidth = 2; g.strokeStyle = "#3c4148"; g.stroke();
      // the crossing ribbons
      brush([[57, 10, 4], [75, 27, 11], [100, 43, 18], [138, 65, 18], [178, 85, 18], [213, 101, 22], [248, 109, 13], [288, 118, 7], [338, 122, 8], [403, 119, 12]], "#a2352b");
      brush([[18, 78, 13], [58, 58, 17], [100, 38, 17], [148, 21, 10], [198, 12, 5], [228, 11.5, 3], [268, 15, 4], [308, 25, 10], [338, 36, 18], [368, 54, 20], [402, 81, 18]], "#a2352b");
      brush([[34, 114, 2], [63, 124, 6], [103, 128.5, 9], [148, 127, 10], [188, 117, 14], [223, 100, 22], [258, 78, 22], [298, 50, 26], [338, 33, 24], [378, 25, 13], [418, 25, 8], [448, 27, 4]], "#a2352b");
      // the letters, leaning, their left legs rounded at the top like the maker writes them ([x, y, 1]: a rounded corner)
      [[[424, 130], [457, 32, 1], [510.5, 31], [500.5, 66], [524.5, 66], [536, 30, 1], [587, 28.5], [550.5, 129], [500.5, 129.5], [513, 95], [488, 95], [474, 130]],
       [[567, 129.5], [602, 27, 1], [703, 25], [692, 58], [646, 58], [642, 64], [691, 64], [678, 94], [633, 94], [629.5, 99.5], [677, 99.5], [664.5, 128]],
       [[679.5, 128.5], [719, 22, 1], [768, 21], [741, 95.5], [788, 95.5], [776, 127.5]],
       [[785, 127], [822, 17, 1], [876, 15], [834.5, 126]],
       [[841, 124.5], [899.5, 69], [882, 12.5, 1], [929.5, 10], [940.5, 30.5], [957, 6, 1], [1011, 4], [953.5, 68], [973, 123], [922, 123], [914.5, 102.5], [889.5, 122.5]]].forEach(function (Q) {
        g.beginPath(); Q.forEach(function (p, i) { if (!i) g.moveTo(p[0], p[1]); else if (p[2]) g.arcTo(p[0], p[1], Q[i + 1][0], Q[i + 1][1], 13); else g.lineTo(p[0], p[1]); }); g.closePath(); g.fillStyle = "#f3f5f7"; g.fill();
      });
    });
    at("maker", function (w, h) {
      g.fillStyle = "#7d827d"; g.fillRect(0, 0, w, h); g.fillStyle = "#a3a9a2"; g.beginPath(); g.moveTo(14, 4); [[w - 4, 4, w - 4, h - 4], [w - 4, h - 4, 4, h - 4], [4, h - 4, 4, 4], [4, 4, w - 4, 4]].forEach(function (q) { g.arcTo(q[0], q[1], q[2], q[3], 9); }); g.closePath(); g.fill();
      g.lineWidth = 2; g.strokeStyle = "#3b403c"; g.stroke();
      line([[22, 27], [32, 16], [42, 28], [54, 14], [64, 24]], 3, "#33383a");
      g.save(); g.transform(1, 0, -0.18, 1, 74, 22); g.font = "900 22px 'Arial Black', Arial, sans-serif"; g.textBaseline = "middle"; g.fillStyle = "#1d2022"; g.fillText("HELIX", 0, 0); g.restore();
      for (var i = 0; i < 4; i++) for (var j = 0; j < 4; j++) { g.fillStyle = "#4a504c"; g.fillRect(18 + j * 78, 41 + i * 10, [44, 58, 36, 52][(i * 3 + j) % 4], 3); }
      g.fillStyle = "#4a504c"; g.fillRect(214, 14, 92, 3); g.fillRect(214, 23, 60, 3);
      for (j = 1; j < 4; j++) line([[12 + j * 78, 37], [12 + j * 78, h - 9]], 1.5, "#6b716c");
    });
    at("guard", function (w, h) {
      g.fillStyle = "#d3cfc2"; g.fillRect(0, 0, w, h);
      for (var i = 0; i < 26; i++) { g.fillStyle = i % 3 ? "rgba(96,90,78,.16)" : "rgba(60,56,48,.28)"; g.fillRect((i * 37) % w, (i * 53) % h, 1 + i % 3, 1 + i % 2); }
    });
    at("dnp", function () { text("DO NOT PAINT", 128, 25, 32, "#2a2d31", 240); });
    at("belt", function () { wordmark(60, 18, 56, 60, 52, 9, "#e2e5e8"); });
    at("flaps", function (w, h) {                           // the flap lever's label, its 0 end on the left; every letter's top is toward the +2 end
      g.scale(w / 753, 1); label(753, h, 18, 6);
      [["0", 0.064, 60], ["S", 0.264, 35], ["P", 0.307, 35], ["A", 0.35, 35], ["L", 0.393, 35], ["F", 0.436, 35], ["+1", 0.619, 60], ["+2", 0.936, 60]].forEach(function (q) {
        g.save(); g.translate(q[1] * 753, h / 2); g.rotate(Math.PI / 2); text(q[0], 0, 2, q[2], "#f4f6f7"); g.restore();
      });
    });
    at("pull", function (w, h) {                            // (seen 2.3 times as wide as high)
      g.save(); g.scale(w / 224, 1); g.beginPath(); g.moveTo(20, 3); [[221, 3], [221, h - 3], [3, h - 3], [3, 3]].forEach(function (p, i, A) { var n = A[(i + 1) % 4]; g.arcTo(p[0], p[1], n[0], n[1], 13); }); g.closePath(); g.fillStyle = "#f2f1ee"; g.fill(); g.lineWidth = 2; g.strokeStyle = "#b9b7b2"; g.stroke(); g.restore();
      text("PULL FOR PARACHUTE", w / 2, 31, 25, "#b3202a", 420); text("DEPLOYMENT", w / 2, 63, 34, "#b3202a", 330);
    });
    at("rbf", function (w, h) {                             // the streamer, its ring end on the left: streamerHalf is its shape
      g.fillStyle = "#b71d2d"; g.fillRect(0, 0, w, h); g.beginPath();
      [1, -1].forEach(function (k) { for (var i = 0; i <= 60; i++) { var t = k > 0 ? i / 60 : 1 - i / 60; g.lineTo(3 + t * (w - 6), h / 2 + k * streamerHalf(t) / 0.13 * (h - 6)); } }); g.closePath(); g.lineWidth = 13; g.strokeStyle = "#f3e7e3"; g.stroke();
      text("REMOVE BEFORE FLIGHT", w * 0.625, h / 2 + 3, 46, "#fff", w * 0.62);
    });
    at("mat", function (w, h) {                             // the footwells' black ribbed rubber (it repeats)
      g.fillStyle = "#121315"; g.fillRect(0, 0, w, h);
      for (var i = -1; i < 11; i++) { var y = 3 + i * 18; g.fillStyle = "#191b1d"; g.fillRect(0, y + 3, w, 10); g.fillStyle = "#212427"; g.fillRect(0, y + 4, w, 2.5); g.fillStyle = "#0c0d0e"; g.fillRect(0, y + 14, w, 3); }
    });
    function carbon(w, h, c) {                             // carbon cloth, a plain weave: over one, under one
      g.fillStyle = "#15171a"; g.fillRect(0, 0, w, h);
      for (var i = 0; i * c < w; i++) for (var j = 0; j * c < h; j++) if ((i + j) % 2) { g.fillStyle = "#3a3f44"; g.fillRect(i * c + 0.4, j * c + 0.4, c - 0.8, c - 0.8); }
    }
    function twill(w, h, c, k) {                              // ... and a twill: over two, under two, one step on in each row
      g.fillStyle = "#121417"; g.fillRect(0, 0, w, h);
      for (var i = 0; i * c < w; i++) for (var j = 0; j * c < h; j++) { var on = (i + j) % 4 < 2, l = 27 + (on ? 31 + 16 * Math.sin(i * 0.11 + 1) + 10 * Math.sin(j * 0.23) : 0) * (k || 1); g.fillStyle = "rgb(" + Math.round(l) + "," + Math.round(l * 1.05) + "," + Math.round(l * 1.11) + ")"; g.fillRect(i * c + (on ? 0 : 0.4), j * c + (on ? 0.5 : 0), on ? c : c - 0.8, on ? c - 1 : c); }
    }
    function screwAt(x, y, r) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = "#0a0b0c"; g.fill(); g.lineWidth = r * 0.16; g.strokeStyle = "#565c62"; g.stroke(); g.beginPath(); g.arc(x - r * 0.12, y - r * 0.12, r * 0.5, 0, 7); g.fillStyle = "#2c3034"; g.fill(); }
    function label(w, h, r, m) {                            // a black label with a thin white border
      function path(k) { g.beginPath(); g.moveTo(k + r, k); g.arcTo(w - k, k, w - k, h - k, r); g.arcTo(w - k, h - k, k, h - k, r); g.arcTo(k, h - k, k, k, r); g.arcTo(k, k, w - k, k, r); g.closePath(); }
      g.fillStyle = "#15171a"; g.fillRect(0, 0, w, h); path(m); g.lineWidth = Math.max(2, m * 0.45); g.strokeStyle = "#e8ebed"; g.stroke();
    }
    function arrow(x0, x1, y, col) { var d = x1 > x0 ? 1 : -1; line([[x0, y], [x1 - d * 8, y]], 4, col); fill([[x1, y], [x1 - d * 13, y - 8], [x1 - d * 13, y + 8]], col); }
    [["doorL", 1], ["doorR", 0]].forEach(function (q) {    // CLOSED and OPEN, and an arrow both ways between them
      at(q[0], function (w, h) { turnSign(g, 0, 0, w, h, !q[1], "#f2f2ef", "#1b1c1e"); });
    });
    at("coolT", function (w, h) { g.fillStyle = "#101214"; g.fillRect(0, 0, w, h); g.fillStyle = "#f1f1ee"; g.fillRect(5, 5, w - 10, h - 10); g.fillStyle = "#101214"; g.fillRect(9, 9, w - 18, h - 18); g.fillStyle = "#f1f1ee"; g.fillRect(11, 11, w - 22, h - 22); text("ANTIFREEZE", w / 2, h * 0.36, 17, "#101214", w - 32); text("WATER", w / 2, h * 0.67, 17, "#101214"); });      // the coolant bottle's label, and the oil tank's
    at("oilT", function (w, h) { g.fillStyle = "#e9e9e6"; g.fillRect(0, 0, w, h); text("3.5 l OIL", w / 2, h * 0.34, 18, "#15171a"); text("Refer to ROTAX manual", w / 2, h * 0.74, 10.5, "#15171a", w - 12, ""); });
    at("foil", function (w, h) { g.fillStyle = "#1a1c1e"; g.fillRect(0, 0, w, h); for (var y = 4, r = 0; y < h; y += 8, r++) for (var x = r & 1 ? 8 : 4, k = 0; x < w; x += 8, k++) { g.fillStyle = ["#8f938e", "#b9bbb2", "#6e726f", "#d2d1c4"][(k * 7 + r * 3) % 4]; g.fillRect(x - 1.6, y - 1.4, 3.4, 2.8); } });      // the woven insulation, light coming through it
    at("foot", function (w, h) { twill(w, h, 5.8, 0.42); for (var i = 0, q = 5; i < 150; i++) { q = (q * 16807) % 2147483647; var x = q % w; q = (q * 16807) % 2147483647; g.fillStyle = i % 3 ? "rgba(150,160,170,.35)" : "rgba(8,9,10,.8)"; g.fillRect(x, q % h, 1.6, 1.3); } });
    at("bplate", function (w, h) { carbon(w, h, 6); });
    at("comp", function (w, h) {                            // the compass's corrections (for each heading, what to steer), written in by hand; its first line is cut off as a strip
      var X = [0, 34, 71, 108, 145, 182, 219, w], Y = [14, 30, 53, 68, 90.5], HF = ' "Segoe Print", "Bradley Hand", "Comic Sans MS", cursive';
      g.fillStyle = "#e4e4de"; g.fillRect(0, 0, w, h); text("DATE", 17, 7, 9, "#2b2d30"); text("Calibrated with radio  ON", 178, 7, 9, "#2b2d30", 130, "");
      g.fillStyle = "#4a4d50"; Y.forEach(function (y) { g.fillRect(0, y - 0.6, w, 1.2); }); X.slice(1, 7).forEach(function (x) { g.fillRect(x - 0.6, 14, 1.2, 76.5); });
      [["For", "N", "30", "60", "E", "120", "150"], ["Steer", "360", "030", "060", "091", "121", "152"], ["For", "S", "210", "240", "W", "300", "330"], ["Steer", "180", "210", "240", "270", "300", "330"]].forEach(function (r, i) {
        r.forEach(function (s, j) {
          var x = (X[j] + X[j + 1]) / 2, y = (Y[i] + Y[i + 1]) / 2 + 0.5;
          if (i % 2 && j) { g.save(); g.translate(x, y); g.rotate(-0.05); g.font = "bold 15px" + HF; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#16181c"; g.scale(33 / g.measureText(s).width, 1); g.fillText(s, 0, 0); g.restore(); }
          else text(s, x, y, 11, "#33363a", 0, "");
        });
      });
    });
    at("weave", function (w, h) { carbon(w, h, 6.5); });
    at("roll", function (w, h) {                            // the braided carbon sleeve rolled over an edge, 82 crossings long (it repeats): lighter on top, dark underneath
      var c = w / 82, rows = Math.round(h / c), d = h / rows; g.fillStyle = "#0b0c0d"; g.fillRect(0, 0, w, h);
      for (var m = -1; m <= 165; m++) for (var k = -1; k <= rows * 2 + 1; k++) {
        if ((m + k) % 2) continue;
        var r = Math.sin((m + 164) % 164 * 12.99 + k * 78.23) * 43758.5, x = m * c / 2, y = k * d / 2, o = m % 2 ? 1 : -1; r -= Math.floor(r);
        var l = lerp(0.52, 0.08, Math.pow(clamp(y / h, 0, 1), 0.6)) * (o > 0 ? 1 : 0.68) * (0.76 + 0.44 * r), v = Math.round(l * 255);
        g.save(); g.translate(x, y); g.rotate(o * Math.PI / 4); g.fillStyle = "rgb(" + [v, v + 1, v + 3] + ")"; g.fillRect(-c * 0.52, -c * 0.27, c * 1.04, c * 0.54);
        g.fillStyle = "rgba(255,255,255," + (l * 0.25).toFixed(3) + ")"; g.fillRect(-c * 0.4, -c * 0.12, c * 0.8, c * 0.2); g.restore();
      }
    });
    at("rim", function (w, h) {                             // the same braid on the edge of the cover over the panel, 41 crossings long: smooth with the sky on its upper part, the strands showing only below that, dark underneath
      var c = w / 41, rows = 7, d = h / rows, S = [[0, 186, 197, 208], [0.17, 158, 170, 181], [0.3, 104, 113, 122], [0.42, 66, 73, 80], [0.7, 36, 40, 44], [1, 18, 20, 23]], y, t, i;
      for (y = 0; y < h; y++) { t = y / h; for (i = 1; S[i][0] < t; i++); t = (t - S[i - 1][0]) / (S[i][0] - S[i - 1][0]); g.fillStyle = "rgb(" + [1, 2, 3].map(function (n) { return Math.round(lerp(S[i - 1][n], S[i][n], t)); }) + ")"; g.fillRect(0, y, w, 1); }
      for (var m = -1; m <= 83; m++) for (var k = -1; k <= rows * 2 + 1; k++) {
        if ((m + k) % 2 || m % 2) continue;                    // (you see the strands that lie one way; the others are in their shade)
        var r = Math.sin((m + 82) % 82 * 17.31 + k * 61.7) * 43758.5, q; r -= Math.floor(r); t = k * d / 2 / h;
        q = 0.4 * clamp((t - 0.2) / 0.12, 0, 1) * clamp((1.02 - t) / 0.6, 0, 1) * (0.6 + 0.8 * r);
        g.save(); g.translate(m * c / 2, k * d / 2); g.rotate(Math.PI / 4.6); g.fillStyle = "rgba(196,207,218," + q.toFixed(3) + ")"; g.fillRect(-c * 0.62, -c * 0.17, c * 1.24, c * 0.34); g.restore();
      }
    });
    at("pages", function (w, h) {                           // the edges of a thick book's pages (32 high), and of a few loose sheets
      g.fillStyle = "#8a8884"; g.fillRect(0, 0, w, h);
      for (var k = 0; k < 48; k++) {
        var r = Math.sin(k * 45.17) * 43758.5, b = k < 32, y = k + 0.5; r -= Math.floor(r);
        line([[0, y + r - 0.5], [w * 0.3, y + 0.4 - r * 0.8], [w * 0.65, y + r * 0.7 - 0.3], [w, y]], b ? 0.5 + r * 0.5 : 0.8, b ? (r < 0.22 ? "#7a7875" : r < 0.55 ? "#b5b3af" : "#d4d2ce") : r < 0.4 ? "#74726f" : "#aeaca8");
      }
    });
    at("quad", function (w, h) {                            // the throttle's and choke's strip, front end on the left
      var W = "#eef0f2"; label(w, h, 12, 4); arrow(54, 14, 26, W); text("OFF", 80, 28, 24, W, 42); text("CHOKE", 146, 28, 24, W, 68); text("ON", 206, 28, 24, W, 28); arrow(226, 256, 26, W);
      arrow(318, 278, 26, W); text("FULL", 344, 28, 24, W, 44); text("THROTTLE", 414, 28, 22, W, 82, "bold "); arrow(460, 476, 26, W); text("IDLE", 491, 28, 20, W, 26);
    });
    at("fuel", function (w, h) {                            // FUEL: the lever forward = open, to the right = closed
      var W = "#eef0f2", R = "#e0323c"; label(w, h, 14, 7); text("FUEL", 48, 36, 30, W, 64);
      g.beginPath(); g.arc(62, 122, 13, 0, 7); g.lineWidth = 5; g.strokeStyle = W; g.stroke();
      line([[62, 106], [62, 62]], 12, R); line([[80, 122], [124, 122]], 12, "#8d949b"); text("OPEN", 116, 78, 24, W, 62); text("CLOSED", 118, 154, 24, W, 84);
    });
    at("trimk", function (w, h) {                           // the trim switch's plate: a small picture of the airplane's nose going down in front of it, up behind it
      var W = "#eef0f2"; g.fillStyle = "#15171a"; g.fillRect(0, 0, w, h); [[20, 20], [166, 20], [20, 166], [166, 166]].forEach(function (q) { screwAt(q[0], q[1], 9); });
      [[28, 1], [158, -1]].forEach(function (q) {
        g.save(); g.translate(93, q[0]); line([[-34, -17], [34, -17], [34, 17], [-34, 17]], 2.5, W, true); g.rotate(q[1] * -0.3);
        line([[-22, 0], [22, 0]], 5, W); line([[18, 0], [22, -9]], 4, W); line([[-4, 0], [6, 0]], 9, W); g.restore();
      });
    });
    at("pedal", function (w, h) {                           // the pedals' placard: a foot on a pedal, near and far, and the steps between
      var W = "#eef0f2"; label(w, h, 14, 6);
      [[52, 1], [204, -1]].forEach(function (q) {
        g.save(); g.translate(q[0], 64); line([[14, 34], [-2, -30]], 6, W); line([[-26, 30], [-12, 26], [-4, 6], [-10, -26], [-22, -30], [-26, -6], [-34, 12], [-26, 30]], 4, W); g.restore();
      });
      [102, 120, 138, 156].forEach(function (x) { g.beginPath(); g.arc(x, 64, 5.5, 0, 7); g.lineWidth = 3; g.strokeStyle = W; g.stroke(); });
    });
    [["heads", "HEADSET", 0.51, 105, 35, 0.19, 0.82], ["mics", "MIC", 0.52, 66, 46, 0.17, 0.84]].forEach(function (q) {      // the headset jacks' labels (seen 1.5 times as wide as they're drawn)
      at(q[0], function (w, h) {
        function path(k, r) { g.beginPath(); g.moveTo(k + r, 1.5 * k); g.arcTo(w - k, 1.5 * k, w - k, h, r); g.arcTo(w - k, h - 1.5 * k, 0, h - 1.5 * k, r); g.arcTo(k, h - 1.5 * k, k, 0, r); g.arcTo(k, 1.5 * k, w, 1.5 * k, r); g.closePath(); }
        path(1, 9); g.fillStyle = "#17181a"; g.fill(); path(5, 7); g.lineWidth = 2.2; g.strokeStyle = "#c9ccce"; g.stroke();
        text("R", w * q[5], 34, 46, "#ffffff", 25); text(q[1], w * q[2], 34, q[4], "#ffffff", q[3]); text("L", w * q[6], 34, 46, "#ffffff", 21);
      });
    });
    at("brake", function (w, h) { label(w, h, 12, 4); text("WHEEL BRAKE PULL", w / 2, h / 2 + 2, 26, "#f2f4f5", 222); });
    at("fluid", function (w, h) {                           // on the brake fluid box's lid: its maker's name in raised slanted letters of the same black plastic, and a line too small to read
      [[1.6, "#060708"], [-1.3, "#5d6167"], [0, "#282a2e"]].forEach(function (q) { text("GRIMECA", 150 + q[0], 66 + q[0], 34, q[1], 106, "italic 700 "); g.fillStyle = q[1]; for (var k = 0; k < 22; k++) if (k !== 9 && k !== 14) { g.fillRect(104 + k * 4.2 + q[0] * 0.5, 95 + q[0] * 0.5, 1.2, 4.6); g.fillRect(104 + k * 4.2 + q[0] * 0.5, 95 + k * 5 % 3 * 1.8 + q[0] * 0.5, 2.7, 1.1); } });
    });
    // --- the seats, from the user's photos: cream leather, a dark grey piece down the middle and low on each side, light stitches just inside their
    // edges, and a red stripe down the middle. Each picture is one half, from the stripe out (the other half is the same, the other way round),
    // in feet: out from the middle, and up the leather (seat, headp) or along it from its back edge (cushion)
    var CR = "#d2ccb8", DK = "#57534f", ST = "rgba(226,221,208,0.9)";
    function feet(w, h, W, y0, y1) { g.translate(3, 3); g.scale((w - 6) / W, (h - 6) / (y1 - y0)); g.translate(0, -y0); }
    function stitch(w, col) { g.setLineDash([0.014, 0.009]); g.lineWidth = w; g.strokeStyle = col; g.stroke(); g.setLineDash([]); }
    function sunk() { g.lineWidth = 0.022; g.strokeStyle = "rgba(0,0,0,0.13)"; g.stroke(); g.lineWidth = 0.007; g.strokeStyle = "rgba(0,0,0,0.4)"; g.stroke(); }      // (two pieces sewn together: a groove)
    function panel(P, r) {                                 // an outline with rounded corners (r, or a corner's own third number)
      function path(k) {
        var m = [0, 0]; P.forEach(function (p) { m[0] += p[0] / P.length; m[1] += p[1] / P.length; });
        var Q = P.map(function (p) { return [p[0] - (p[0] > m[0] ? k : -k), p[1] - (p[1] > m[1] ? k : -k), p[2] === undefined ? r : p[2]]; }), n = Q.length, s = [(Q[0][0] + Q[n - 1][0]) / 2, (Q[0][1] + Q[n - 1][1]) / 2];
        g.beginPath(); g.moveTo(s[0], s[1]); for (var i = 0; i < n; i++) { var a = Q[i], c = Q[(i + 1) % n]; g.arcTo(a[0], a[1], c[0], c[1], a[2]); } g.closePath();
      }
      path(0); g.fillStyle = DK; g.fill(); sunk(); path(0.017); stitch(0.0048, ST);
    }
    function piping(y0, y1) {                              // the red stripe, a line of stitches beside it
      [[0.026, "rgba(0,0,0,0.3)"], [0.0205, "#b01924"], [0.016, "#c41f2b"], [0.006, "rgba(255,150,135,0.25)"]].forEach(function (q) { g.fillStyle = q[1]; g.fillRect(-q[0], y0, 2 * q[0], y1 - y0); });
      g.beginPath(); g.moveTo(0.034, y0 + 0.012); g.lineTo(0.034, y1 - 0.012); stitch(0.005, ST);
    }
    function seam(P, col) { var n = P.length - 1, i; g.beginPath(); g.moveTo(P[0][0], P[0][1]); for (i = 1; i < n; i++) g.quadraticCurveTo(P[i][0], P[i][1], i < n - 1 ? (P[i][0] + P[i + 1][0]) / 2 : P[n][0], i < n - 1 ? (P[i][1] + P[i + 1][1]) / 2 : P[n][1]); g.lineWidth = 0.007; g.strokeStyle = col || "rgba(60,54,42,0.42)"; g.stroke(); g.lineWidth = 0.003; g.strokeStyle = "rgba(255,255,255,0.22)"; g.stroke(); }
    function grain(w, h, n) {                              // the leather's fine grain (the same every time)
      var sd = 11; function rnd() { sd = sd * 16807 % 2147483647; return sd / 2147483647; }
      for (var i = 0; i < n; i++) { g.fillStyle = i % 2 ? "rgba(255,255,255,0.03)" : "rgba(0,0,0,0.022)"; g.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 2, 1 + rnd()); }
    }
    at("seat", function (w, h) {                           // the back's lower part, from 2.4 up the leather down to the fold
      g.fillStyle = CR; g.fillRect(0, 0, w, h); g.save(); feet(w, h, 0.95, -2.4, 0.05);
      panel([[-0.445, -2.6], [0.445, -2.6], [0.49, -1.55, 1.5], [0.472, -1.1, 1.2], [0.435, -0.77, 0.1], [-0.435, -0.77, 0.1], [-0.472, -1.1, 1.2], [-0.49, -1.55, 1.5]], 0.02); piping(-2.6, -0.775);
      seam([[0.775, -2.4], [0.782, -2.2], [0.775, -1.8], [0.745, -1.45], [0.703, -1.2], [0.64, -0.98], [0.58, -0.76]]);      // the seam just inside its edge
      function edge(k) { var P = [[0.98, -1.03], [0.8, -0.945], [0.702, -0.89], [0.638, -0.845], [0.577, -0.783], [0.531, -0.711], [0.5, -0.631], [0.475, -0.549], [0.46, -0.466], [0.456, -0.387], [0.462, -0.302], [0.473, -0.2], [0.485, 0.1]], i; g.beginPath(); g.moveTo(P[0][0], P[0][1] + k); for (i = 1; i < 12; i++) g.quadraticCurveTo(P[i][0] + k, P[i][1] + k, (P[i][0] + P[i + 1][0]) / 2 + k, (P[i][1] + P[i + 1][1]) / 2 + k); g.lineTo(P[12][0] + k, P[12][1]); }      // the dark piece low on each side
      edge(0); g.lineTo(0.98, 0.1); g.closePath(); g.fillStyle = DK; g.fill(); edge(0); sunk(); edge(0.017); stitch(0.0048, ST);
      g.restore(); grain(w, h, 5000);
    });
    at("headp", function (w, h) {                          // the head part, from 3.24 up the leather down to 1.88
      g.fillStyle = CR; g.fillRect(0, 0, w, h); g.save(); feet(w, h, 0.95, -3.24, -1.88);
      var P = [[0.325, -3.022, 0.09]], Q = [], a;
      for (a = 2.86; a > 1.9; a -= 0.1) P.push([HPART.S(a), -a, 0.5]); P.push([HPART.S(1.8), -1.7, 0.02]);
      panel(P.concat(P.slice().reverse().map(function (q) { return [-q[0], q[1], q[2]]; })), 0.02); piping(-3.022, -1.75);
      for (a = 0; a <= 1; a += 0.1) Q.push([0.26 * a, -HPART.TOP + 0.014]);                                      // the seam round it, right at its edge ...
      [3.128, 3.107, 3.08, 3.05, 3, 2.9, 2.8, 2.7, 2.6, 2.5, 2.4, 2.34, 2.3].forEach(function (y) { Q.push([HPART.W(y) - 0.012, -y + 0.006]); }); seam(Q, "rgba(60,48,30,0.62)");
      [0.03, 0.05].forEach(function (d) { for (Q = [], a = 0.555; a < 0.985; a += 0.05) Q.push([a * HPART.TIP, -HPART.HEM(a) - d]); seam(Q, "rgba(60,48,30,0.5)"); });      // ... double along the bottom
      g.restore(); grain(w, h, 5000);
    });
    at("cushion", function (w, h) {                        // the cushion, from its back edge to the front and down
      g.fillStyle = CR; g.fillRect(0, 0, w, h); g.save(); feet(w, h, 0.74, 0, 1.34);
      function dark(k) {                                   // narrow at the back, spreading in a long curve to the front
        g.beginPath(); g.moveTo(-0.1, 0.385 + k); g.lineTo(0.235 - k * 1.5, 0.385 + k); g.quadraticCurveTo(0.268 - k * 1.3, 0.385 + k, 0.276 - k, 0.41 + k);
        g.bezierCurveTo(0.31 - k, 0.52, 0.352 - k, 0.62, 0.37 - k, 0.76); g.bezierCurveTo(0.392 - k, 0.92, 0.418 - k, 1.02, 0.422 - k, 1.17); g.lineTo(0.425 - k, 1.5); g.lineTo(-0.1, 1.5); g.closePath();
      }
      dark(0); g.fillStyle = DK; g.fill(); sunk(); dark(0.017); stitch(0.0048, ST); piping(0.385, 1.5);
      g.beginPath(); [[0.405, 0.05], [0.455, 0.2], [0.53, 0.45], [0.572, 0.72], [0.59, 0.95], [0.592, 1.15], [0.57, 1.34]].forEach(function (p, i) { if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); g.lineWidth = 0.008; g.strokeStyle = "rgba(60,54,42,0.32)"; g.stroke(); stitch(0.0046, "rgba(240,236,224,0.75)");
      var q = g.createRadialGradient(0, 0.42, 0.04, 0, 0.42, 0.2); q.addColorStop(0, "rgba(0,0,0,0.5)"); q.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = q; g.fillRect(-0.3, 0.1, 0.6, 0.6);      // the buckle's shade, and the lap belts'
      [0.2, 0.18, 0.165].forEach(function (d) { g.beginPath(); g.moveTo(0, 0.42); g.quadraticCurveTo(0.22, 0.27, 0.48, 0.02); g.lineWidth = d; g.strokeStyle = "rgba(0,0,0,0.1)"; g.stroke(); });
      g.restore(); grain(w, h, 6500);
    });
    at("pad", function (w, h) {                            // the loose pad: its face with a seam round it (128 px from the middle to its edge), and its sides
      g.fillStyle = "#d8d2be"; g.fillRect(0, 0, w, h);
      function rim(k, lw, col, r) { g.beginPath(); g.moveTo(w / 2, k); [[w - k, k], [w - k, h - k], [k, h - k], [k, k]].forEach(function (p, i, A) { var n = A[(i + 1) % 4]; g.arcTo(p[0], p[1], n[0], n[1], r || 26); }); g.closePath(); g.lineWidth = lw; g.strokeStyle = col; g.stroke(); }
      rim(42, 10, "rgba(70,62,46,0.1)", 18); rim(42, 2.6, "rgba(56,48,34,0.72)", 18); rim(45, 1.6, "rgba(255,255,255,0.3)", 17); rim(31, 2.6, "rgba(62,54,40,0.5)", 26); grain(w, h, 1500);
    });
    return c;
  }
  // The fuel sign next to the filler cap, on top behind the cabin on the left (wording
  // from the user's photos and the handbook: 50 L, min. RON 90 / AKI 87, max. 10% ethanol).
  function fuelSignModel() {
    // it lies across the airplane, just ahead of the cap: you read it from behind the wing, looking forward
    var b = new Builder(), NX = 10, NY = 5, w = [1, 1, 1], C = [[-1.499, -0.559], [-1.494, -0.13], [-1.6395, -0.125], [-1.645, -0.548]];      // (its corners: far left, far right, near right, near left)
    function P(i, j) {
      var u = i / NX, v = j / NY, q = [0, 1].map(function (k) { return lerp(lerp(C[0][k], C[1][k], u), lerp(C[3][k], C[2][k], u), v); }), S = onRoof(q[0], q[1], 0.012);
      return { p: S.p, n: S.n, uv: [u, v * FSIGN_H / 512] };
    }
    for (var i = 0; i < NX; i++) for (var j = 0; j < NY; j++) {
      var a = P(i, j), c = P(i + 1, j), d = P(i + 1, j + 1), e = P(i, j + 1);
      b.quad(a.p, c.p, d.p, e.p, a.n, w, [a.uv, c.uv, d.uv, e.uv]);
    }
    sticker(b, 1, 1, function (u, v) { return { p: GPS_TOP(lerp(-0.853, -0.931, v), lerp(-0.035, 0.043, u), 0.0012), n: [0, 1, 0] }; }, [1 / 1024, (FSIGN_H + 2) / 512, 104 / 1024, 104 / 512]);
    return b;
  }
  var FSIGN_H = 404;                              // how much of its picture's 512 the sign takes; the GPS mark is under it
  function fuelSignCanvas() {
    var c = document.createElement("canvas"), g, F = ' "Segoe UI", "Open Sans", Arial, Helvetica, sans-serif', navy = "#15182a";
    c.width = 1024; c.height = 512; g = c.getContext("2d");
    function box(x, y, W, H, r, col) {
      g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + W, y, x + W, y + H, r); g.arcTo(x + W, y + H, x, y + H, r);
      g.arcTo(x, y + H, x, y, r); g.arcTo(x, y, x + W, y, r); g.closePath(); g.fillStyle = col; g.fill();
    }
    function line(parts, y, font, wide, col) {   // coloured pieces of text, centered together, W wide in all
      g.save(); g.font = font; g.textBaseline = "middle"; g.textAlign = "left";
      var W = parts.reduce(function (t, q) { return t + g.measureText(q[0]).width; }, 0), x = -W / 2;
      g.translate(512, y); g.scale(wide / W, 1); parts.forEach(function (q) { g.fillStyle = q[1]; g.fillText(q[0], x, 0); x += g.measureText(q[0]).width; }); g.restore();
    }
    // a clear film with a black line round a white field, and a black bar along its foot
    box(2, 2, 1020, 400, 40, "#e9ebec"); box(34, 46, 956, 312, 26, navy); box(43, 55, 938, 294, 19, "#fbfbfa");
    line([["MOGAS", "#a81e33"], [" or ", navy], ["AVGAS 100LL", "#2476b4"]], 104, "bold 84px" + F, 868);
    line([["min. 90 RON (AKI 87)", navy]], 182, "bold 46px" + F, 470);
    line([["max. 10% ethanol content", navy]], 224, "600 32px" + F, 368);
    g.save(); g.translate(70, 268); g.textBaseline = "middle"; g.fillStyle = navy; g.font = "bold 32px" + F; g.save(); g.scale(172 / g.measureText("WARNING!").width, 1); g.fillText("WARNING!", 0, 0); g.restore();
    g.font = "600 25px" + F; g.translate(186, 1); g.scale(700 / g.measureText("When using AVGAS 100LL, change oil and oil filter every 50 hrs").width, 1); g.fillText("When using AVGAS 100LL, change oil and oil filter every 50 hrs", 0, 0); g.restore();
    box(46, 294, 932, 52, 14, navy);
    line([["FUEL QTY 50 LITRES (13.2 USgal)", "#ffffff"]], 321, "bold 36px" + F, 570);
    g.save(); g.translate(966, 104); g.rotate(-Math.PI / 2); g.fillStyle = navy; g.font = "600 17px" + F; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("1111568", 0, 0); g.restore();
    // the GPS antenna's mark: a ring, a tall P whose loop runs on out to the left, G and S beside its stem
    g.save(); g.translate(1, FSIGN_H + 2); g.lineCap = "round"; g.lineJoin = "round"; g.strokeStyle = g.fillStyle = "#26282b";
    g.lineWidth = 3; g.beginPath(); g.arc(52, 52, 48, 0, 7); g.stroke();
    g.lineWidth = 4.2; g.beginPath(); g.moveTo(52, 82); g.lineTo(52, 18); g.quadraticCurveTo(54, 13, 62, 14); g.bezierCurveTo(82, 16, 80, 42, 62, 45); g.bezierCurveTo(52, 46, 40, 43, 31, 45); g.stroke();
    g.font = "bold 27px" + F; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("G", 37, 66); g.fillText("S", 67, 66);
    g.restore();
    return c;
  }
  // The two red parachute stickers on top behind the straps, as drawn in the airplane's handbook
  // (POH 2.17.6, page 2-16), read from behind the wing looking forward. [middle x, z, width, length]
  function onRoof(x, z, out) {                   // a point on the airplane's top, and which way it faces there
    var d = 0.03, y = ROOF_TOP(x, z), n = norm3([-(ROOF_TOP(x + d, z) - ROOF_TOP(x - d, z)), 2 * d, -(ROOF_TOP(x, z + d) - ROOF_TOP(x, z - d))]);
    return { p: addScaled([x, y, z], n, out), n: n };
  }
  // Each: its middle [x, z], its size, which way its top points (degrees round from straight ahead, to the right), its half of the picture
  function roofStickers() {
    var b = new Builder(), N = 8, w = [1, 1, 1];
    [[-1.331, 0.718, 0.315, 0.31, 34, 0], [-1.622, 0.537, 0.233, 0.22, 37, 0.5]].forEach(function (q) {
      var c = Math.cos(q[4] * D2R), s = Math.sin(q[4] * D2R);
      function P(i, j) {
        var u = (i / N - 0.5) * q[2], v = (0.5 - j / N) * q[3], S = onRoof(q[0] + v * c - u * s, q[1] + v * s + u * c, 0.007);
        return { p: S.p, n: S.n, uv: [q[5] + i / N / 2, j / N] };
      }
      for (var i = 0; i < N; i++) for (var j = 0; j < N; j++) {
        var a = P(i, j), e = P(i + 1, j), d = P(i + 1, j + 1), f = P(i, j + 1);
        b.quad(a.p, e.p, d.p, f.p, a.n, w, [a.uv, e.uv, d.uv, f.uv]);
      }
    });
    return b;
  }
  function roofStickersCanvas() {
    var c = document.createElement("canvas"), g, RD = "#9a1226", F = " Arial, Helvetica, sans-serif";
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
    text("STAY CLEAR", 512, 880, 118, "#26221f", 680, 0, "900 "); text("Emergency information at: www.galaxysky.cz", 512, 965, 36, "#26221f", 670, 0, ""); text("1111534", 905, 742, 24, RD, 90);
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
  // Lettering with every letter in its own place, as measured: L is [letter, from, to] in feet along the line, k pixels to the foot, the line's
  // left end at x0, standing at y with capitals h high (pixels). fat: a little extra round each stroke
  function lettering(g, L, x0, k, y, h, font, col, fat) {
    g.save(); g.font = font; g.textAlign = "left"; g.textBaseline = "alphabetic"; g.fillStyle = g.strokeStyle = col;
    var up = h / (g.measureText("H").actualBoundingBoxAscent || 72);
    L.forEach(function (q) {
      var m = g.measureText(q[0]), l = m.actualBoundingBoxLeft || 0, w = l + (m.actualBoundingBoxRight || m.width), s = (q[2] - q[1]) * k / w;
      g.save(); g.translate((q[1] - x0) * k, y); g.scale(s, up); g.fillText(q[0], l, 0);
      if (fat) { g.lineWidth = fat; g.strokeText(q[0], l, 0); }
      g.restore();
    });
    g.restore();
  }
  // (LIGHT SPORT under the door, and the same words in the blue line, along the body's x)
  var SPORT = [["L", 1.186, 1.281], ["I", 1.304, 1.332], ["G", 1.361, 1.531], ["H", 1.558, 1.704], ["T", 1.728, 1.854], ["S", 1.931, 2.034], ["P", 2.066, 2.172], ["O", 2.19, 2.37], ["R", 2.39, 2.508], ["T", 2.522, 2.646]],
    SPORT2 = [["L", 3.177, 3.25], ["I", 3.272, 3.293], ["G", 3.312, 3.4], ["H", 3.427, 3.505], ["T", 3.525, 3.597], ["S", 3.684, 3.75], ["P", 3.773, 3.841], ["O", 3.864, 3.955], ["R", 3.977, 4.05], ["T", 4.072, 4.148]];
  // The handbook's sign for the door handles, w x h big: OPEN and CLOSED with an arrow both ways between them (its drawing is 983 x 188)
  function turnSign(g, x, y, w, h, openFirst, ink, ground) {
    var X = openFirst ? [47, 304, 346, 531, 571, 937] : [47, 409, 448, 633, 674, 940], a = X[2], c = X[3], m = (a + c) / 2, i;
    g.save(); g.translate(x, y); g.scale(w / 988, h / 190); g.fillStyle = ground; g.fillRect(0, 0, 988, 190); g.fillStyle = g.strokeStyle = ink; g.textAlign = "left"; g.textBaseline = "alphabetic";
    g.lineWidth = 6; g.beginPath(); g.moveTo(44, 24); g.arcTo(966, 24, 966, 166, 22); g.arcTo(966, 166, 22, 166, 22); g.arcTo(22, 166, 22, 24, 22); g.arcTo(22, 24, 966, 24, 22); g.closePath(); g.stroke();
    g.font = "bold 100px 'Segoe UI', Arial, Helvetica, sans-serif";
    for (i = 0; i < 2; i++) { var s = i === (openFirst ? 0 : 1) ? "OPEN" : "CLOSED", p = X[i * 4], q = X[i * 4 + 1]; g.save(); g.translate(p, 131); g.scale((q - p) / g.measureText(s).width, 1); g.fillText(s, 0, 0); g.restore(); }
    g.lineWidth = 22; g.beginPath(); g.arc(m, 128, 70, Math.PI * 1.13, Math.PI * 1.87); g.stroke();
    [[a, 1], [c, -1]].forEach(function (q) { g.beginPath(); g.moveTo(q[0], 88); g.lineTo(q[0] + q[1] * 56, 113); g.lineTo(q[0] + q[1] * 5, 146); g.closePath(); g.fill(); });
    g.restore();
  }
  function logoCanvas() {
    var c = document.createElement("canvas"), g;
    c.width = 2048; c.height = 512; g = c.getContext("2d");
    g.strokeStyle = "#ffffff"; g.lineCap = "square"; g.lineJoin = "miter"; g.miterLimit = 6;
    // ALPHA TRAINER: plain wide letters, drawn as strokes w thick, each between its own two edges (feet from the A's left foot), h high
    function letter(ch, from, to, h, w) {
      var K = LOGO.a.k, x0 = 24 + from * K, x1 = 24 + to * K, y = LOGO.a.y; h *= K; w *= K;
      function P(p) { return [lerp(x0 + w / 2, x1 - w / 2, p[0]), lerp(y - w / 2, y - h + w / 2, p[1])]; }
      function go(L) { g.beginPath(); L.forEach(function (p, i) { var q = P(p); if (i) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); }); g.stroke(); }
      function bowl(v) { var a = P([0, 1]), e = P([0, v]), r = (e[1] - a[1]) / 2, x = x1 - w / 2 - r; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(x, a[1]); g.arc(x, a[1] + r, r, -Math.PI / 2, Math.PI / 2); g.lineTo(e[0], e[1]); g.stroke(); }
      g.save(); g.lineWidth = w; g.beginPath(); g.rect(x0 - 1, y - h, x1 - x0 + 2, h); g.clip();
      if (ch === "A") { go([[-0.05, -0.12], [0.4, 1], [0.6, 1], [1.05, -0.12]]); go([[0.22, 0.27], [0.78, 0.27]]); }
      if (ch === "L") go([[0, 1], [0, 0], [1, 0]]);
      if (ch === "H") { go([[0, 0], [0, 1]]); go([[1, 0], [1, 1]]); go([[0, 0.52], [1, 0.52]]); }
      if (ch === "P") { go([[0, 0], [0, 1]]); bowl(0.38); }
      if (ch === "T") { go([[0, 1], [1, 1]]); go([[0.5, 1], [0.5, 0]]); }
      if (ch === "R") { go([[0, 0], [0, 1]]); bowl(0.42); go([[0.5, 0.42], [1, -0.12]]); }
      if (ch === "I") go([[0.5, 0], [0.5, 1]]);
      if (ch === "N") { go([[0, 0], [0, 1]]); go([[1, 0], [1, 1]]); go([[0, 1], [1, 0]]); }
      if (ch === "E") { go([[1, 1], [0, 1], [0, 0], [1, 0]]); go([[0, 0.52], [0.9, 0.52]]); }
      g.restore();
    }
    [["A", 0, 0.24], ["L", 0.262, 0.39], ["P", 0.452, 0.657], ["H", 0.685, 0.92], ["A", 0.94, 1.18]].forEach(function (q) { letter(q[0], q[1], q[2], 0.2, 0.043); });
    [["T", 1.343, 1.427], ["R", 1.444, 1.538], ["A", 1.549, 1.66], ["I", 1.678, 1.7], ["N", 1.721, 1.853], ["E", 1.884, 1.95], ["R", 1.967, 2.095]].forEach(function (q) { letter(q[0], q[1], q[2], 0.1, 0.021); });
    lettering(g, SPORT2, LOGO.s.x0, LOGO.s.k, LOGO.s.y, 0.08 * LOGO.s.k, "bold 100px Arial, Helvetica, sans-serif", "#ffffff");
    g.setTransform(1, 0, 0, 1, 0, 0); turnSign(g, 1546, 268, 492, 94, false, "#17181a", "#f7f7f5"); turnSign(g, 1546, 384, 492, 94, true, "#17181a", "#f7f7f5");      // (the doors' stickers: right, left)
    return c;
  }

  // The cockpit, from photos of the Alpha Trainer's: a carbon panel with the Garmin G3X
  // display, G5 standby, autopilot controller, the GPS/nav unit, trim indicator,
  // airbrake knob and placards; the grey switch panel on the center console with the master
  // switches, key, warning lights, green rockers and breakers; the throttle quadrant and the
  // wheel brake lever; sticks in leather boots; two seats with belts. The panel and switch panel
  // are real parts with live screens (panel3d.js), the rest is shapes (cockpitModel). Seen when the walk-around
  // camera climbs in (the "cockpit" spot) and from the pilot's-eye views in flight.
  // (The panel, the switch console and everything on them: panel3d.js.)
  var P3 = window.ChairFlyingPanel;
  // The two separate radios: N388EA (the user's photos) and N227AT (the user says its panel is a copy of that one)
  function hasRadios(tail) { return tail === "N388EA" || tail === "N227AT"; }
  // N388EA, from the user's photos: a rod on the belly antenna, and no whips on the fin
  function hasRod(tail) { return tail === "N388EA"; }
  function torus3(b, c, R, r, col) {          // a small ring around the Z axis
    b.surf(14, 6, function (u, v) {
      var a = u * Math.PI * 2, q = v * Math.PI * 2, m = R + r * Math.cos(q);
      return [c[0] + m * Math.cos(a), c[1] + m * Math.sin(a), c[2] + r * Math.sin(q)];
    }, col);
  }
  function vlerp2(a, c, t) { return [lerp(a[0], c[0], t), lerp(a[1], c[1], t)]; }
  // An open, smooth sheet: fn(u, v) gives its points; out = roughly the way it faces; col = a colour, or fn(point, u, v)
  function sheet(b, nu, nv, fn, out, col) {
    var P = [], N = [], C = [], i, j;
    for (i = 0; i <= nu; i++) { P.push([]); for (j = 0; j <= nv; j++) P[i].push(fn(i / nu, j / nv)); }
    function nAt(i, j) { var n = cross3(vsub(P[Math.min(nu, i + 1)][j], P[Math.max(0, i - 1)][j]), vsub(P[i][Math.min(nv, j + 1)], P[i][Math.max(0, j - 1)])), L = vlen(n) || 1; return [n[0] / L, n[1] / L, n[2] / L]; }
    var m = nAt(nu >> 1, nv >> 1), sg = m[0] * out[0] + m[1] * out[1] + m[2] * out[2] < 0 ? -1 : 1;
    for (i = 0; i <= nu; i++) { N.push([]); C.push([]); for (j = 0; j <= nv; j++) { var n = nAt(i, j); N[i].push([n[0] * sg, n[1] * sg, n[2] * sg]); C[i].push(typeof col === "function" ? col(P[i][j], i / nu, j / nv) : col); } }
    for (i = 0; i < nu; i++) for (j = 0; j < nv; j++) {
      b.v(P[i][j], N[i][j], C[i][j]); b.v(P[i + 1][j], N[i + 1][j], C[i + 1][j]); b.v(P[i + 1][j + 1], N[i + 1][j + 1], C[i + 1][j + 1]);
      b.v(P[i][j], N[i][j], C[i][j]); b.v(P[i + 1][j + 1], N[i + 1][j + 1], C[i + 1][j + 1]); b.v(P[i][j + 1], N[i][j + 1], C[i][j + 1]);
    }
  }
  // A smooth line through a few points, as n + 1 points
  function bend(K, n) {
    var o = [], m = K.length - 1;
    for (var i = 0; i <= n; i++) {
      var t = i / n * m, k = Math.min(m - 1, Math.floor(t)), f = t - k, a = K[Math.max(0, k - 1)], p = K[k], q = K[k + 1], d = K[Math.min(m, k + 2)];
      o.push([0, 1, 2].map(function (c) { return 0.5 * (2 * p[c] + (q[c] - a[c]) * f + (2 * a[c] - 5 * p[c] + 4 * q[c] - d[c]) * f * f + (3 * p[c] - a[c] - 3 * q[c] + d[c]) * f * f * f); }));
    }
    return o;
  }
  // A round tube along a line of points (r = its radius, or fn(0 to 1 along it)); col = a color, a function of how far along
  // and how far round (0 to 1), or a function with n: true, called with the way each point faces
  function tube(b, P, r, col, nv, open) {
    var n = P.length, e = null, R = []; nv = nv || 10;
    P.forEach(function (p, i) {
      var d = norm3(vsub(P[Math.min(n - 1, i + 1)], P[Math.max(0, i - 1)])), k;
      if (!e) e = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
      k = e[0] * d[0] + e[1] * d[1] + e[2] * d[2]; e = norm3([e[0] - k * d[0], e[1] - k * d[1], e[2] - k * d[2]]);      // (carried along the line, so it doesn't twist)
      var c = cross3(d, e), rr = typeof r === "function" ? r(i / (n - 1)) : r, row = [];
      for (var j = 0; j < nv; j++) { var a = j / nv * Math.PI * 2, o = [0, 1, 2].map(function (q) { return e[q] * Math.cos(a) + c[q] * Math.sin(a); }); row.push({ p: addScaled(p, o, rr), n: o }); }
      R.push(row);
      if (!open && (i === 0 || i === n - 1)) disc(b, p, i ? d : [-d[0], -d[1], -d[2]], rr, typeof col !== "function" ? col : col.n ? col(i ? d : [-d[0], -d[1], -d[2]]) : col(i / (n - 1), 0));
    });
    for (var i = 0; i < n - 1; i++) for (var j = 0; j < nv; j++) {
      var k = (j + 1) % nv, A = R[i][j], B = R[i + 1][j], C = R[i + 1][k], D = R[i][k], c0 = typeof col === "function" && !col.n ? col(i / (n - 1), j / nv) : col;
      [A, B, C, A, C, D].forEach(function (q) { b.v(q.p, q.n, col.n ? col(q.n) : c0); });
    }
  }
  // A smooth turned part from P to Q; prof: [how far along (0 to 1), radius]; col = a colour, or fn(point, step along prof)
  function lathe(b, P, Q, prof, col, nv) {
    var ax = norm3(vsub(Q, P)), e1 = norm3(Math.abs(ax[2]) > 0.9 ? cross3(ax, [1, 0, 0]) : cross3(ax, [0, 0, 1])), e2 = cross3(ax, e1), n = prof.length - 1;
    b.surf(n, nv || 28, function (u, v) {
      var k = prof[Math.round(u * n)], a = v * Math.PI * 2, m = vlerp(P, Q, k[0]), r = k[1] <= 0.0011 ? 0.0001 : k[1];      // (closed in its middle: a hole that small still showed)
      return [0, 1, 2].map(function (i) { return m[i] + (e1[i] * Math.cos(a) + e2[i] * Math.sin(a)) * r; });
    }, typeof col === "function" ? function (p, u) { return col(p, Math.round(u * n)); } : col);
  }
  // Raised or painted letters made of strokes: each is [how wide it is, its strokes ...], one high
  var STROKES = null;
  function strokes(ch) {
    if (!STROKES) {
      var C = [[0.55, 0.82], [0.43, 0.96], [0.28, 1], [0.11, 0.9], [0, 0.65], [0, 0.35], [0.11, 0.1], [0.28, 0], [0.43, 0.04], [0.55, 0.18]], O = [], Q = [], k;
      for (k = 0; k <= 14; k++) { O.push([0.3 + 0.3 * Math.cos(k / 7 * Math.PI), 0.5 + 0.5 * Math.sin(k / 7 * Math.PI)]); if (k < 13) Q.push([0.31 + 0.27 * Math.cos(k / 6 * Math.PI), 0.29 + 0.29 * Math.sin(k / 6 * Math.PI)]); }
      var P = [[0, 0], [0, 1], [0.34, 1], [0.5, 0.9], [0.5, 0.58], [0.34, 0.47], [0, 0.47]];
      STROKES = {
        A: [0.6, [[0, 0], [0.3, 1], [0.6, 0]], [[0.12, 0.34], [0.48, 0.34]]], B: [0.55, [[0, 0], [0, 1], [0.34, 1], [0.49, 0.9], [0.49, 0.62], [0.34, 0.53], [0, 0.53]], [[0.34, 0.53], [0.55, 0.42], [0.55, 0.12], [0.37, 0], [0, 0]]],
        C: [0.55, C], D: [0.58, [[0, 0], [0, 1], [0.3, 1], [0.52, 0.82], [0.58, 0.5], [0.52, 0.18], [0.3, 0], [0, 0]]], E: [0.48, [[0.48, 1], [0, 1], [0, 0], [0.48, 0]], [[0, 0.52], [0.4, 0.52]]], F: [0.46, [[0.46, 1], [0, 1], [0, 0]], [[0, 0.52], [0.38, 0.52]]],
        G: [0.57, C.slice(0, 8).concat([[0.45, 0.03], [0.57, 0.16], [0.57, 0.46], [0.32, 0.46]])], H: [0.55, [[0, 0], [0, 1]], [[0.55, 0], [0.55, 1]], [[0, 0.5], [0.55, 0.5]]], I: [0, [[0, 0], [0, 1]]], K: [0.54, [[0, 0], [0, 1]], [[0.5, 1], [0, 0.42]], [[0.14, 0.58], [0.54, 0]]],
        1: [0.26, [[0, 0.76], [0.24, 1], [0.24, 0]]], "%": [0.7, O.map(function (p) { return [0.15 + (p[0] - 0.3) * 0.5, 0.76 + (p[1] - 0.5) * 0.48]; }), O.map(function (p) { return [0.55 + (p[0] - 0.3) * 0.5, 0.24 + (p[1] - 0.5) * 0.48]; }), [[0.12, 0], [0.58, 1]]],
        L: [0.45, [[0, 1], [0, 0], [0.45, 0]]], M: [0.66, [[0, 0], [0, 1], [0.33, 0.3], [0.66, 1], [0.66, 0]]], N: [0.55, [[0, 0], [0, 1], [0.55, 0], [0.55, 1]]], O: [0.6, O], P: [0.5, P], R: [0.55, P, [[0.24, 0.47], [0.55, 0]]],
        S: [0.52, [[0.49, 0.84], [0.38, 0.97], [0.2, 1], [0.04, 0.88], [0.03, 0.68], [0.15, 0.56], [0.4, 0.45], [0.52, 0.3], [0.49, 0.12], [0.33, 0], [0.14, 0.02], [0, 0.16]]], T: [0.56, [[0, 1], [0.56, 1]], [[0.28, 1], [0.28, 0]]], U: [0.55, [[0, 1], [0, 0.25], [0.1, 0.05], [0.27, 0], [0.45, 0.05], [0.55, 0.25], [0.55, 1]]],
        V: [0.56, [[0, 1], [0.28, 0], [0.56, 1]]], W: [0.8, [[0, 1], [0.2, 0], [0.4, 0.9], [0.6, 0], [0.8, 1]]], X: [0.55, [[0, 0], [0.55, 1]], [[0, 1], [0.55, 0]]], Y: [0.56, [[0, 1], [0.28, 0.48], [0.56, 1]], [[0.28, 0.48], [0.28, 0]]],
        o: [0.5, O.map(function (p) { return [0.25 + (p[0] - 0.3) * 0.84, p[1] * 0.66]; })], a: [0.46, O.map(function (p) { return [0.23 + (p[0] - 0.3) * 0.76, p[1] * 0.66]; }), [[0.46, 0.64], [0.46, 0]]], n: [0.4, [[0, 0], [0, 0.66]], [[0, 0.46], [0.13, 0.63], [0.29, 0.64], [0.4, 0.5], [0.4, 0]]],
        m: [0.62, [[0, 0], [0, 0.66]], [[0, 0.47], [0.1, 0.63], [0.22, 0.64], [0.31, 0.5], [0.31, 0]], [[0.31, 0.47], [0.41, 0.63], [0.53, 0.64], [0.62, 0.5], [0.62, 0]]], t: [0.34, [[0.13, 0.92], [0.13, 0.14], [0.2, 0.01], [0.33, 0.03]], [[0, 0.66], [0.32, 0.66]]],
        p: [0.46, O.map(function (p) { return [0.23 + (p[0] - 0.3) * 0.76, p[1] * 0.66]; }), [[0, 0.64], [0, -0.28]]], s: [0.4, [[0.38, 0.55], [0.29, 0.64], [0.14, 0.66], [0.03, 0.57], [0.04, 0.44], [0.2, 0.35], [0.36, 0.27], [0.4, 0.15], [0.3, 0.02], [0.13, 0], [0, 0.1]]], i: [0, [[0, 0], [0, 0.66]], [[0, 0.88], [0, 0.93]]],
        0: [0.6, O], 4: [0.6, [[0.45, 0], [0.45, 1], [0, 0.3], [0.62, 0.3]]], 6: [0.58, [[0.5, 0.98], [0.3, 0.86], [0.12, 0.62], [0.04, 0.36]], Q], ".": [0.12, [[0.02, 0.05], [0.13, 0.05]]], "-": [0.36, [[0.03, 0.48], [0.34, 0.48]]], " ": [0.3]
      };
    }
    return STROKES[ch];
  }
  // How far past the corner i of a stroke P its two pieces reach, in half widths, so they meet on the outside of the bend (at a loose end: a little)
  function turn(P, i) {
    var n = P.length - 1, C = P[i], A, B, t; if ((i === 0 || i === n) && Math.hypot(P[0][0] - P[n][0], P[0][1] - P[n][1]) > 0.01) return 0.7;
    A = P[i ? i - 1 : n - 1]; B = P[i < n ? i + 1 : 1]; t = Math.abs(Math.atan2((C[0] - A[0]) * (B[1] - C[1]) - (C[1] - A[1]) * (B[0] - C[0]), (C[0] - A[0]) * (B[0] - C[0]) + (C[1] - A[1]) * (B[1] - C[1])));
    return Math.min(1, Math.tan(Math.min(t, 1.5) / 2));
  }
  // One line of them, H feet high, their middle at u = 0 and their feet at v = 0: put(u, v) gives { p, n }: where that is and which way it faces.
  // w: half as wide as a stroke, gap: between two letters (in letter heights); uv as in Builder.v
  function letters(b, text, H, w, put, col, gap, uv) {
    var S = text.split("").map(strokes), g = gap === undefined ? 0.2 : gap, x = -S.reduce(function (a, q) { return a + q[0] + g; }, -g) / 2;
    S.forEach(function (q) {
      q.slice(1).forEach(function (P) {
        for (var k = 1; k < P.length; k++) {
          var a = [(x + P[k - 1][0]) * H, P[k - 1][1] * H], e = [(x + P[k][0]) * H, P[k][1] * H], dx = e[0] - a[0], dy = e[1] - a[1], l = Math.hypot(dx, dy) || 1; dx *= w / l; dy *= w / l;
          var Q = [[a, -1, 1], [e, 1, 1], [e, 1, -1], [a, -1, -1]].map(function (c) { return put(c[0][0] + dx * c[1] * turn(P, c[1] < 0 ? k - 1 : k) - dy * c[2], c[0][1] + dy * c[1] * turn(P, c[1] < 0 ? k - 1 : k) + dx * c[2]); });
          [0, 1, 2, 0, 2, 3].forEach(function (c) { b.v(Q[c].p, Q[c].n, col, uv); });
        }
      });
      x += q[0] + g;
    });
  }
  // A flat part cut out along the outline P ([a, b] points round it, all of them in sight of its middle m), from the depth d0 at its back to d1 at its
  // front, with its front edge rounded off (e). put(a, b, d) gives the place of a point of it; col, and edge = the color of the rounded edge
  function cutOut(b, P, m, d0, d1, e, put, col, edge) {
    var n = P.length, N = P.map(function (p, i) { var a = P[(i + n - 1) % n], c = P[(i + 1) % n], x = c[1] - a[1], y = a[0] - c[0], l = Math.hypot(x, y) || 1; if (x * (p[0] - m[0]) + y * (p[1] - m[1]) < 0) l = -l; return [x / l, y / l]; }), z = put(0, 0, 0);
    function dir(x, y, d) { return norm3(vsub(put(x, y, d), z)); }
    var R = [[d0, 0, 0, 1], [d1 - e, 0, 0, 1], [d1 - e * 0.3, e * 0.3, 0.7071, 0.7071], [d1, e, 1, 0]].map(function (r) { return P.map(function (p, i) { return { p: put(p[0] - N[i][0] * r[1], p[1] - N[i][1] * r[1], r[0]), n: dir(N[i][0] * r[3], N[i][1] * r[3], r[2]) }; }); });
    for (var k = 0; k < 3; k++) for (var i = 0; i < n; i++) { var j = (i + 1) % n; [[k, i], [k, j], [k + 1, j], [k, i], [k + 1, j], [k + 1, i]].forEach(function (q) { b.v(R[q[0]][q[1]].p, R[q[0]][q[1]].n, k ? edge || col : col); }); }
    for (i = 0; i < n; i++) { var f = dir(0, 0, 1); b.v(put(m[0], m[1], d1), f, col); b.v(R[3][i].p, f, col); b.v(R[3][(i + 1) % n].p, f, col); }
  }
  // A six-sided nut or bolt head standing on p, facing n: r out to its corners, h high, its outer corners taken off a little
  function hexNut(b, p, n, r, h, col, turn) {
    var e1 = norm3(cross3(n, Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), e2 = cross3(n, e1), K = [], k, D = col.map(function (c) { return c * 0.9; });
    function at(a, q, d) { return [0, 1, 2].map(function (i) { return p[i] + (e1[i] * Math.cos(a) + e2[i] * Math.sin(a)) * q + n[i] * d; }); }
    for (k = 0; k < 6; k++) {
      var a = (turn || 0) + k * Math.PI / 3, c = a + Math.PI / 3, m = a + Math.PI / 6, f = vsub(at(m, 1, 0), p), h1 = h - r * 0.11, r1 = r * 0.866;
      b.quad(at(a, r, 0), at(c, r, 0), at(c, r, h1), at(a, r, h1), f, col);
      b.tri(at(a, r, h1), at(c, r, h1), at(m, r1, h), col, add3(f, n)); b.tri(at(a, r, h1), at(m, r1, h), at(a, r1, h), D, add3(f, n)); b.tri(at(c, r, h1), at(c, r1, h), at(m, r1, h), D, add3(f, n));
      K.push(at(a, r1, h), at(m, r1, h));
    }
    for (k = 0; k < 12; k++) b.tri(at(0, 0, h), K[k], K[(k + 1) % 12], col, n);
    function add3(u, v) { return [u[0] + v[0], u[1] + v[1], u[2] + v[2]]; }
  }
  // One leg of the main gear, its middle line: [forward, up, out, half its width] at u, from 0 (its inner end, flat under the belly) to 1 (its foot, below the
  // axle), even steps along it. Measured on the user's photos: flat across the bolts, a smooth bend down and out, a bend back upright beside the wheel, and on the
  // way a little back and narrower. LEG_T = half as thick as it is
  var LEG_T = 0.0415, LEG_PATH = null;
  function mainLeg(u) {
    if (!LEG_PATH) {
      var P = [], i, Z = smoothCurve([-3.32, -3.2, -3.1, -3.02, -2.95, -2.85, -2.75, -2.65, -2.55, -2.45, -2.35], [MAIN.leg, MAIN.leg, MAIN.leg, 2.4575, 2.426, 2.363, 2.298, 2.229, 2.158, 2.084, 2.007]),
        W = smoothCurve([-3.32, -2.9, -2.7, -2.5, -2.3, -1.9, -1.64], [0.105, 0.106, 0.1175, 0.1325, 0.151, 0.176, 0.182]), L = [0];
      for (i = 0; i <= 6; i++) P.push([-1.64, lerp(0.79, 1, i / 6)]);
      for (i = 1; i <= 30; i++) { var t = i / 30, q = 1 - t; P.push([q * q * q * -1.64 + 3 * q * q * t * -1.64 + 3 * q * t * t * -1.995 + t * t * t * -2.35, q * q * q + 3 * q * q * t * 1.42 + 3 * q * t * t * 1.73 + t * t * t * 2.007]); }
      for (i = 1; i <= 48; i++) { var y = lerp(-2.35, -3.32, i / 48); P.push([y, Z(y)]); }
      LEG_PATH = P.map(function (p) { var k = clamp((p[1] - 1.05) / (2.418 - 1.05), 0, 1); return [lerp(0.6, MAIN.x, lerp(k, ease01(k), 0.5)), p[0], p[1], W(p[0])]; });
      for (i = 1; i < P.length; i++) L.push(L[i - 1] + vlen(vsub(LEG_PATH[i], LEG_PATH[i - 1])));
      LEG_PATH.L = L;
    }
    var A = LEG_PATH, M = A.L, d = clamp(u, 0, 1) * M[M.length - 1], n = 1; while (n < M.length - 1 && M[n] < d) n++;
    var f = (d - M[n - 1]) / (M[n] - M[n - 1]); return [0, 1, 2, 3].map(function (j) { return lerp(A[n - 1][j], A[n][j], f); });
  }
  // Something turned round a wheel's axle (c = its middle): runs = its outline in pieces, each smooth in itself and with a sharp edge to the next, as
  // [feet out from the middle on the side sd, radius, color]; its outside is on the left on the way along it. matte: how much of the shine is taken away
  // (FS), rough: how uneven its color is, n: how many corners it has round it
  function spun(b, c, sd, runs, n, matte, rough) {
    runs.forEach(function (R, m) {
      var N = R.map(function (p, k) {
        var a = R[Math.max(0, k - 1)], e = R[Math.min(R.length - 1, k + 1)], z = a[1] - e[1], r = e[0] - a[0], l = Math.hypot(z, r) || 1; return p[0] === 0 ? [0, 1] : [z / l * sd, r / l];
      });
      function at(i, k) {
        var a = i / n * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), p = R[k], q = N[k], h = Math.sin((i % n) * 12.9898 + (p[0] * sd * 4000 | 0) * 0.78233) * 43758.5453, w = 1 + (rough || 0) * (h - Math.floor(h) - 0.5);
        b.v([c[0] + p[1] * ca, c[1] + p[1] * sa, c[2] + sd * p[0]], [q[1] * ca, q[1] * sa, q[0]], [p[2][0] * w, p[2][1] * w, p[2][2] * w], [matte || 0, 0]);
      }
      for (var k = 0; k < R.length - 1; k++) for (var i = 0; i < n; i++) { at(i, k); at(i + 1, k); at(i + 1, k + 1); at(i, k); at(i + 1, k + 1); at(i, k + 1); }
    });
  }
  // The tires, from the user's photo from the front, their tread unrolled from it. Main wheels (4.00 x 6): four grooves running round, two each side of a
  // wide rib. Nose wheel (4.00 x 4): two deep ones, the rib between them stands out, its edges worn light, and thin rubber hairs on its shoulders
  function hair(b, col, P, Q, r) {
    var d = norm3(vsub(Q, P)), e = norm3(cross3(d, Math.abs(d[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0])), f = cross3(d, e), A = [0, 1, 2, 3].map(function (k) { var a = k / 3 * Math.PI * 2, n = [0, 1, 2].map(function (i) { return e[i] * Math.cos(a) + f[i] * Math.sin(a); }); return { p: addScaled(P, n, r * 1.3), n: n }; });
    for (var k = 0; k < 3; k++) { b.v(A[k].p, A[k].n, col); b.v(A[k + 1].p, A[k + 1].n, col); b.v(Q, d, col); }
  }
  function tire(b, c, kind) {
    var T = hex("#565b60"), TW = hex("#6b7075"), S = hex("#3f4347"), SW = hex("#2e3134"), GW = hex("#232527"), G = hex("#121315"), LT = hex("#42464a"), i, runs, side, size, n = 80;
    function col(k, P) { return P.map(function (p) { return [p[0], p[1], p[2] || k]; }); }
    if (kind === "main") {
      side = col(SW, [[0.144, 0.5515], [0.151, 0.5375], [0.158, 0.517], [0.1632, 0.492], [0.1652, 0.465], [0.1645, 0.438], [0.1612, 0.41], [0.155, 0.382], [0.1465, 0.357], [0.1385, 0.3405]]); size = "4.00-6";
      runs = [col(T, [[0, 0.6], [0.018, 0.5998], [0.034, 0.5991], [0.045, 0.598, TW], [0.0498, 0.5962, TW]]), col(G, [[0.0498, 0.5962, GW], [0.0512, 0.5862]]), col(G, [[0.0512, 0.5862], [0.0608, 0.5848]]), col(G, [[0.0608, 0.5848], [0.0622, 0.5942, GW]]),
        col(T, [[0.0622, 0.5942, TW], [0.068, 0.5935], [0.082, 0.5905], [0.096, 0.5868], [0.1018, 0.585, TW]]), col(G, [[0.1018, 0.585, GW], [0.1032, 0.575]]), col(G, [[0.1032, 0.575], [0.1128, 0.572]]), col(G, [[0.1128, 0.572], [0.1142, 0.5805, GW]]),
        col(S, [[0.1142, 0.5805, T], [0.122, 0.5772], [0.131, 0.5715], [0.1385, 0.5645], [0.1425, 0.559]]), col(GW, [[0.1425, 0.559], [0.144, 0.5515]]), side,
        col(SW, [[0.1385, 0.3405], [0.1398, 0.3365], [0.1368, 0.332]]), col(GW, [[0.1368, 0.332], [0.13, 0.322], [0.122, 0.311]])];
    } else {
      side = col(S, [[0.0955, 0.4875, T], [0.107, 0.4805], [0.1205, 0.469], [0.1345, 0.4535], [0.149, 0.4325], [0.1625, 0.407, SW], [0.1745, 0.377, SW], [0.182, 0.3435, SW], [0.184, 0.3115, SW], [0.1795, 0.2805, SW], [0.169, 0.2545, SW], [0.156, 0.236, SW]]); size = "4.00-4";
      runs = [col(T, [[0, 0.505, S], [0.0016, 0.505, S]]), col(T, [[0.0016, 0.505], [0.022, 0.5048], [0.042, 0.504], [0.055, 0.5027], [0.0632, 0.5008, TW], [0.0675, 0.4978, TW]]), col(S, [[0.0675, 0.4978, TW], [0.0735, 0.4895], [0.0815, 0.4825, GW]]),
        col(G, [[0.0815, 0.4825], [0.094, 0.4802]]), col(G, [[0.094, 0.4802], [0.0955, 0.4875, GW]]), side, col(SW, [[0.156, 0.236], [0.1565, 0.2325], [0.1525, 0.2295]]), col(GW, [[0.1525, 0.2295], [0.144, 0.219], [0.135, 0.209]])];
    }
    function out(r) { for (var k = 1; k < side.length - 1 && side[k][1] > r; ) k++; var p = side[k - 1], q = side[k]; return lerp(p[0], q[0], clamp((p[1] - r) / (p[1] - q[1]), 0, 1)); }      // (how far out the side is at the radius r)
    function shoulder(r) { var S = [[0.1142, 0.5805], [0.122, 0.5772], [0.131, 0.5715], [0.1385, 0.5645], [0.144, 0.5515]], k = 1; if (r < 0.5515) return out(r); while (k < 4 && S[k][1] > r) k++; return lerp(S[k - 1][0], S[k][0], (S[k - 1][1] - r) / (S[k - 1][1] - S[k][1])); }
    [1, -1].forEach(function (sd) {
      spun(b, c, sd, runs, n, 0.88, 0.12);
      // what stands on its side, raised: its size, on the main ones the name too (from a close-up of a sister airplane's)
      (kind === "main" ? [[size, 0.052, 0.437, 1.13], ["AERO CLASSIC", 0.05, 0.405, 2.62], ["6 PLY RATING", 0.021, 0.478, 0.12]] : [[size, 0.052, 0.292, 1.13]]).forEach(function (t) {
        [t[3], t[3] + Math.PI].forEach(function (a0) {
          letters(b, t[0], t[1], t[1] > 0.03 ? 0.0048 : 0.0018, function (u, v) {
            var r = t[2] + v, a = a0 - sd * u / (t[2] + t[1] / 2), ca = Math.cos(a), sa = Math.sin(a); return { p: [c[0] + r * ca, c[1] + r * sa, c[2] + sd * (out(r) + 0.0022)], n: [0.33 * ca, 0.33 * sa, sd * 0.944] };
          }, LT, 0.29, [0.88, 0]);
        });
      });
      if (kind === "main") for (i = 0; i < 46; i++) {                     // the thin rubber hairs of a tire that isn't old, on its shoulders
        var h1 = Math.sin(i * 5.31 + sd * 2) * 1000, f1 = h1 - Math.floor(h1), k1 = (f1 * 9.7) % 1, r1 = lerp(0.47, 0.575, k1), a1 = (i + f1 * 0.9) / 46 * Math.PI * 2, z1 = shoulder(r1), l1 = lerp(0.014, 0.03, (f1 * 4.3) % 1), n1 = lerp(0.97, 0.42, k1 * k1), m1 = Math.sqrt(1 - n1 * n1);
        hair(b, GW, [c[0] + r1 * Math.cos(a1), c[1] + r1 * Math.sin(a1), c[2] + sd * z1], [c[0] + (r1 + l1 * m1) * Math.cos(a1 + f1 * 0.03), c[1] + (r1 + l1 * m1) * Math.sin(a1 + f1 * 0.03), c[2] + sd * (z1 + l1 * n1)], 0.0011);
      }
      if (kind !== "main") for (i = 0; i < 44; i++) {                     // the hairs
        var h = Math.sin(i * 7.77 + sd) * 1000, f = h - Math.floor(h), r = lerp(0.37, 0.474, (f * 7.3) % 1), a = (i + f * 0.8) / 44 * Math.PI * 2, z = out(r), ln = lerp(0.012, 0.024, (f * 3.1) % 1), t = f * 1.4 - 0.7, nz = lerp(0.95, 0.45, (r - 0.37) / 0.104), nr = Math.sqrt(1 - nz * nz);
        hair(b, GW, [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a), c[2] + sd * z], [c[0] + (r + ln * nr) * Math.cos(a + t * 0.03), c[1] + (r + ln * nr) * Math.sin(a + t * 0.03), c[2] + sd * (z + ln * nz)], 0.0011);
      }
    });
  }
  // A main wheel's rim, from the user's photo of the right side: a dark red dish with eight oval holes right through it. On its outside the silver end of the
  // axle and the valve with its yellow cap; on its inside, a drum with the ring that carries the brake disc (brake, in alphaDetails). sd: which side of the wheel
  function rim(b, c, sd, out) {
    var RD = hex("#6e1019"), RL = hex("#861822"), RK = hex("#1c0407"), SV = hex("#c4c9ce"), SL = hex("#dde1e5"), DK = hex("#6d747b"), H = 8, M = 32, Z = out ? 0.076 : -0.02, r0 = 0.086, r1 = 0.252, k, i;
    spun(b, c, sd, [[[0.112, 0.311, RD], [0.122, 0.3205, RD], [0.1292, 0.3208, RL], [0.1322, 0.3155, RL], [0.1292, 0.3085, RL], [0.121, 0.3, RD], [0.098, 0.2745, RD], [0.084, 0.2605, RD], [0.076, r1 - 0.002, RD]].concat(out ? [] : [[0.03, r1 - 0.002, RK], [Z, r1 - 0.002, RK]]),
      out ? [[Z - 0.004, 0.089, RD], [0.094, 0.0865, RD], [0.101, 0.082, RL], [0.102, 0.07, RD]] : [[Z - 0.004, 0.09, RK], [0.19, 0.084, RD]], out ? [[0.102, 0.07, RD], [0.102, 0.06, RD]] : [[0.19, 0.084, DK], [0.19, 0.02, DK]]], 64, 0, 0);
    function P(j, hole) {                            // the edge of a hole, or of the eighth it's in, seen from the hole's middle
      var t = j / M * Math.PI * 2, x = Math.cos(t), y = Math.sin(t), q, r; if (hole) { r = 0.1875 + 0.0625 * sgnPow(x, 0.75); return [r, k / H * Math.PI * 2 + 0.0435 * sgnPow(y, 0.75) / r]; }
      q = Math.max(Math.abs(x), Math.abs(y)); return [lerp(r0, r1, (x / q + 1) / 2), (y / q / 2 + k) / H * Math.PI * 2];
    }
    function pt(p, z) { return [c[0] + p[0] * Math.cos(p[1]), c[1] + p[0] * Math.sin(p[1]), c[2] + sd * z]; }
    for (k = 0; k < H; k++) for (i = 0; i < M; i++) {
      var A = P(i, true), B = P(i + 1, true), m = [0.1875, k / H * Math.PI * 2], pm = pt(m, 0), pa = pt(A, 0), pb = pt(B, 0);
      b.quad(pt(P(i), Z), pt(P(i + 1), Z), pt(B, Z), pt(A, Z), [0, 0, sd], out ? RD : RK);
      if (out) b.quad(pt(A, Z), pt(B, Z), pt(B, 0.02), pt(A, 0.02), norm3([2 * pm[0] - pa[0] - pb[0], 2 * pm[1] - pa[1] - pb[1], 0]), RK);
    }
    if (!out) return;
    spun(b, c, sd, [[[0.09, 0.0705, SV], [0.142, 0.0695, SV]], [[0.142, 0.0695, SL], [0.1475, 0.066, SL], [0.15, 0.058, SL], [0.1502, 0.036, SV]], [[0.1502, 0.036, DK], [0.143, 0.031, DK]], [[0.143, 0.031, SV], [0.1445, 0.02, SV], [0.1452, 0.0005, SL]]], 40, 0, 0);
    var a = 19 * D2R, q = [0.217, sd > 0 ? a : Math.PI - a]; b.rod(pt(q, 0.05), pt(q, 0.108), 0.0095, DK); b.rod(pt(q, 0.098), pt(q, 0.128), 0.0145, hex("#e6b81c"));
  }
  // A screw's head standing on a surface at p, facing n: a low dome with its dark socket sunk in the middle
  function screwHead(b, p, n, r, h, col, dk) {
    lathe(b, p, addScaled(p, n, h), [[0, r], [0.5, r * 0.92], [0.85, r * 0.68], [1, r * 0.42], [0.55, r * 0.36], [0.55, 0.0005]], function (q, k) { return k > 3 ? dk : col; }, 14);
  }
  function capHead(b, p, n, k) {                 // the cowling's and the spinner's kind: a round cap with a hole for the key, standing in a dished washer; k: how big
    lathe(b, p, addScaled(p, n, 0.0112 * k), [[0, 0.0238], [0.1, 0.0236], [0.2, 0.0216], [0.38, 0.0142], [0.3, 0.0134], [0.3, 0.0126], [0.86, 0.0126], [0.97, 0.0117], [1, 0.0104], [1, 0.0066], [0.6, 0.0064], [0.6, 0.0004]].map(function (q) { return [q[0], q[1] * k]; }),
      function (q, i) { return hex(i < 3 ? "#a1a7ad" : i < 5 ? "#3c4045" : i < 9 ? "#b3b9be" : "#1d1f22"); }, 16);
  }
  // A square bar from P to Q, w wide and h high at P (w2 and h2 at Q); up = which way its top faces
  function bar(b, P, Q, w, h, col, up, w2, h2) {
    var d = norm3(vsub(Q, P)), s = norm3(cross3(d, up || [0, 1, 0])), t = cross3(s, d), K = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
    function c(M, q, ww, hh) { return [0, 1, 2].map(function (i) { return M[i] + s[i] * q[0] * ww / 2 + t[i] * q[1] * hh / 2; }); }
    if (w2 === undefined) w2 = w; if (h2 === undefined) h2 = h;
    var A = K.map(function (q) { return c(P, q, w, h); }), B = K.map(function (q) { return c(Q, q, w2, h2); });
    for (var i = 0; i < 4; i++) { var j = (i + 1) % 4; b.quad(A[i], B[i], B[j], A[j], norm3([0, 1, 2].map(function (k) { return s[k] * (K[i][0] + K[j][0]) + t[k] * (K[i][1] + K[j][1]); })), col); }
    b.quad(A[0], A[1], A[2], A[3], [-d[0], -d[1], -d[2]], col); b.quad(B[0], B[1], B[2], B[3], d, col);
  }
  function roundPoly(P, r) {                      // an outline of [a, b] points with its corners rounded
    var o = [], n = P.length;
    P.forEach(function (p, i) {
      var a = P[(i + n - 1) % n], c = P[(i + 1) % n], la = Math.hypot(a[0] - p[0], a[1] - p[1]), lc = Math.hypot(c[0] - p[0], c[1] - p[1]), ra = Math.min(r, la / 2) / la, rc = Math.min(r, lc / 2) / lc, A = [lerp(p[0], a[0], ra), lerp(p[1], a[1], ra)], C = [lerp(p[0], c[0], rc), lerp(p[1], c[1], rc)];
      for (var k = 0; k <= 5; k++) { var t = k / 5, m = 1 - t; o.push([m * m * A[0] + 2 * m * t * p[0] + t * t * C[0], m * m * A[1] + 2 * m * t * p[1] + t * t * C[1]]); }
    });
    return o;
  }
  // A flat plate lying at height y, th thick, wearing a piece of the marks picture. P = its outline as [x, z]; the
  // picture covers box = [x at its top, x at its foot, z at its left, z at its right], read from the seats looking forward
  function lay(b, P, y, th, key, box) {
    var R = markUV(key), m = [0, 0], up = [0, 1, 0], w = [1, 1, 1], E = [0.12, 0.13, 0.14];
    P.forEach(function (p) { m[0] += p[0] / P.length; m[1] += p[1] / P.length; });
    function uv(p) { return [R[0] + R[2] * clamp((p[1] - box[2]) / (box[3] - box[2]), 0, 1), R[1] + R[3] * clamp((p[0] - box[0]) / (box[1] - box[0]), 0, 1)]; }
    P.forEach(function (p, i) {
      var q = P[(i + 1) % P.length], n = [(p[0] + q[0]) / 2 - m[0], 0, (p[1] + q[1]) / 2 - m[1]], L = vlen(n) || 1, u = uv(p);
      b.v([p[0], y + th, p[1]], up, w, u); b.v([q[0], y + th, q[1]], up, w, uv(q)); b.v([m[0], y + th, m[1]], up, w, uv(m));
      b.quad([p[0], y, p[1]], [q[0], y, q[1]], [q[0], y + th, q[1]], [p[0], y + th, p[1]], [n[0] / L, 0, n[2] / L], E, [u, u, u, u]);
    });
  }
  // What's taken away before you go (walk-around only): at each main wheel two yellow chocks on a line, and the ropes from
  // the rings under the wings (R, L) and the tail (T) down to their rings in the ground. (Their look is a guess.)
  function groundGear() {
    var o = { R: new Builder(), L: new Builder(), T: new Builder() }, G = -GEAR, YE = hex("#ffd21f"), YD = hex("#e6b212"), ROPE = hex("#efe8d2"), RD = hex("#b3a988"), MT = hex("#8c939a");
    function strand(b, K, r) {                       // a twisted rope along a line of points
      var L = 0, i; for (i = 1; i < K.length; i++) L += vlen(vsub(K[i], K[i - 1])); var n = Math.max(6, Math.round(L / 0.035));
      tube(b, bend(K, n), r, function (u, v) { return (Math.round(u * n) + Math.round(v * 8)) % 4 < 1 ? RD : ROPE; }, 8);
    }
    function anchor(b, x, z) { lathe(b, [x, G + 0.004, z], [x, G + 0.02, z], [[0, 0.13], [1, 0.12], [1, 0.001]], hex("#4a4f54"), 24); torus3(b, [x, G + 0.055, z], 0.055, 0.014, MT); }
    function knot(b, p, s) { [[0, 0.02, 0], [0.012, -0.012, 0.012], [-0.012, -0.03, -0.008]].forEach(function (q) { ellipsoid(b, [p[0] + q[0] * s, p[1] + q[1] * s, p[2] + q[2] * s], 0.042 * s, 0.03 * s, 0.042 * s, ROPE); }); }
    function tied(b, p, a) {                         // from a ring at p down to the one in the ground at a: doubled, with a knot and a loose end
      var m = vlerp(p, a, 0.42), k = [m[0], m[1], m[2]];
      strand(b, [[p[0] - 0.03, p[1], p[2]], [k[0] - 0.01, k[1], k[2]], [a[0], a[1], a[2]]], 0.021); strand(b, [[p[0] + 0.035, p[1] - 0.01, p[2] + 0.01], [k[0] + 0.02, k[1] + 0.02, k[2] + 0.012]], 0.021);
      knot(b, k, 1.15); strand(b, [k, [k[0] + 0.07, k[1] - 0.12, k[2] + 0.05], [k[0] + 0.09, k[1] - 0.42, k[2] + 0.06], [k[0] + 0.1, k[1] - 0.62, k[2] + 0.05]], 0.02); knot(b, [p[0], p[1] + 0.01, p[2]], 0.8);
    }
    [["R", 1], ["L", -1]].forEach(function (q) {
      var b = o[q[0]], d = q[1], z0 = d * MAIN.z - 0.3, z1 = d * MAIN.z + 0.3, a = TIE, c = AW.c(a), x = AW.le(a) - 0.35 * c, y = AW.y0 + AW.rise * a - foilThick(0.35) * AW.tt * c + 0.03 * c * 4 * 0.35 * 0.65 * AW.camber;
      [1, -1].forEach(function (s) {                 // in front of the wheel and behind it, the slope against the tire
        var P = [[0.34, 0], [0.51, 0.27], [0.63, 0.3], [0.77, 0]].map(function (p) { return [MAIN.x + s * p[0], G + p[1]]; }), m = [MAIN.x + s * 0.57, G + 0.12];
        for (var i = 0; i < 3; i++) { var p = P[i], r = P[i + 1], n = norm3([p[1] - r[1], r[0] - p[0], 0]); if (n[0] * (p[0] - m[0]) + n[1] * (p[1] - m[1]) < 0) n = [-n[0], -n[1], 0]; b.quad([p[0], p[1], z0], [r[0], r[1], z0], [r[0], r[1], z1], [p[0], p[1], z1], n, i === 1 ? YD : YE); }
        [[z0, -1], [z1, 1]].forEach(function (e) { b.tri([P[0][0], P[0][1], e[0]], [P[1][0], P[1][1], e[0]], [P[2][0], P[2][1], e[0]], YD, [0, 0, e[1]]); b.tri([P[0][0], P[0][1], e[0]], [P[2][0], P[2][1], e[0]], [P[3][0], P[3][1], e[0]], YD, [0, 0, e[1]]); });
      });
      strand(b, [[0.6, 0.17, 0.28], [0.58, 0.05, 0.45], [0, 0.025, 0.6], [-0.58, 0.05, 0.45], [-0.6, 0.17, 0.28]].map(function (p) { return [MAIN.x + p[0], G + p[1], d * (MAIN.z + p[2])]; }), 0.016);
      lathe(b, [x, y + 0.01, d * a], [x, y - 0.024, d * a], [[0, 0.03], [0.6, 0.03], [0.62, 0.017], [1, 0.015], [1, 0.0005]], hex("#4c5156"), 18);                                       // the ring screwed into the wing ...
      b.surf(32, 10, function (u, v) { var p = u * Math.PI * 2, q = v * Math.PI * 2, m = 0.1 + 0.0115 * Math.cos(q); return [x + m * Math.cos(p), y - 0.121 + m * Math.sin(p), d * a + 0.0115 * Math.sin(q)]; }, MT);
      var az = a - (y - 0.215 - G - 0.1);                                                                  // ... and the rope from it, down and in at 45 degrees (handbook 8.6.4)
      tied(b, [x, y - 0.215, d * a], [x + 0.15, G + 0.1, d * az]); anchor(b, x + 0.15, d * az);
    });
    tied(o.T, [TAIL_RING[0], TAIL_RING[1] - 0.035, TAIL_RING[2] - 0.05], [-12.75, G + 0.1, 0]); anchor(o.T, -12.75, 0);
    return o;
  }
  // What you see through the oil door (from the user's video, looking in and down): the oil tank, its cap (OIL), an elbow and a hose with a clamp, a blue hose
  // looping over it; the carburetor's black dome and its cables; and, between the tank and the cowling's side, the coolant's overflow bottle: milky plastic, pink
  // coolant up to MAX, a steel strap round it on a rubber strip, held by the engine mount's white tube, its red cap up and back. MIN isn't in the picture: it's
  // drawn where it should be. (t: the parts with a picture on them)
  var COOLB = { at: [4.53, -0.2, 1.1], up: [-0.71, 0.7, -0.07], L: 0.42, max: 0.045, min: -0.13 };
  (function (B) {
    B.up = norm3(B.up); var f = [0.55, 0.62, 0.56], k = dot3(f, B.up); B.face = norm3([f[0] - k * B.up[0], f[1] - k * B.up[1], f[2] - k * B.up[2]]); B.side = cross3(B.up, B.face);
    B.put = function (u, v, o) { return { p: addScaled(addScaled(addScaled(B.at, B.side, u), B.up, v), B.face, 0.075 + (o || 0)), n: B.face }; };      // a point of its broad front: u across it, v up it, o off it
  })(COOLB);
  function oilBay() {
    var o = { b: new Builder(), t: new Builder() }, b = o.b, T = OILTANK.top, i, BLK = hex("#1b1d20"), RUB = hex("#141518"), ST = hex("#a8adb2"), AL = hex("#8f959a"), WH = hex("#dfe2e4"), PK = hex("#d98a92"), MK = hex("#e2ddcd"), RED = hex("#cf2a30");
    function P(x, y, z) { return [x, y, z]; }
    function clampRing(p, q, r) { lathe(b, p, q, [[0, r - 0.004], [0, r], [1, r], [1, r - 0.004]], ST, 24); var m = vlerp(p, q, 0.5); b.box(m[0], m[1] + r + 0.012, m[2], 0.022, 0.03, 0.03, ST); }
    // round it: the firewall and the engine's side, dark, and far down the lower cowling
    sheet(b, 2, 2, function (u, v) { return [4.19, lerp(-1.3, 0.75, u), lerp(-0.2, 1.45, v)]; }, [1, 0, 0], hex("#2c2f33"));
    sheet(b, 2, 2, function (u, v) { return [lerp(4.19, 6, u), lerp(-1.3, 0.75, v), 0.12]; }, [0, 0, 1], hex("#121316"));
    sticker(o.t, 9, 7, function (a, c) { return { p: [lerp(4.2, 4.95, c), lerp(-0.62, -0.95, c), lerp(0.2, 1.4, a)], n: [0.3, 0.95, 0] }; }, null, function () { return markUV("foil"); });
    sticker(o.t, 5, 4, function (a, c) { return { p: [4.2, lerp(0.1, -0.62, c), lerp(0.55, 1.4, a)], n: [1, 0, 0] }; }, null, function () { return markUV("foil"); });
    // the oil tank
    var y0 = T[1], r = OILTANK.r;
    lathe(b, P(T[0], y0 - 0.95, T[2]), P(T[0], y0, T[2]), [[0, r], [0.76, r], [0.8, r + 0.006], [0.82, r], [0.86, r - 0.025], [0.9, r - 0.08], [0.93, 0.105], [0.94, 0.093], [1, 0.093], [1, 0.08], [0.97, 0.078], [0.95, 0.0001]], function (p, k) { return k > 9 ? hex("#0d0e0f") : k > 6 ? hex("#8b9095") : hex("#7c8287"); }, 44);
    lathe(b, P(T[0], y0 - 0.33, T[2]), P(T[0], y0 - 0.27, T[2]), [[0, r], [0, r + 0.008], [1, r + 0.008], [1, r]], hex("#b8bdc1"), 44);
    // its elbow, and the hose from it
    tube(b, bend([P(4.6, -0.36, 0.78), P(4.595, -0.24, 0.775), P(4.61, -0.16, 0.765), P(4.68, -0.125, 0.74), P(4.76, -0.115, 0.72)], 30), 0.031, ST, 14);
    tube(b, bend([P(4.755, -0.115, 0.72), P(4.9, -0.1, 0.69), P(5.1, -0.13, 0.7), P(5.4, -0.22, 0.72)], 26), 0.046, RUB, 16); clampRing(P(4.775, -0.114, 0.717), P(4.825, -0.108, 0.707), 0.052);
    b.rod(P(4.8, -0.052, 0.735), P(4.8, -0.05, 0.775), 0.01, hex("#c4412f"));
    // the blue hose, in a loop from the tank's top
    tube(b, bend([P(4.84, -0.27, 0.99), P(4.88, -0.2, 0.985), P(4.955, -0.165, 0.92), P(4.95, -0.16, 0.78), P(4.85, -0.18, 0.66), P(4.7, -0.24, 0.6)], 44), 0.026, hex("#23586b"), 14);
    lathe(b, P(4.835, -0.32, 0.993), P(4.845, -0.25, 0.989), [[0, 0.03], [0.4, 0.03], [0.4, 0.034], [0.75, 0.034], [0.75, 0.03], [1, 0.03]], BLK, 18);
    lathe(b, P(4.86, -0.3, 0.83), P(4.86, -0.245, 0.83), [[0, 0.034], [0.5, 0.034], [0.5, 0.024], [1, 0.024], [1, 0.012], [0.6, 0.012]], hex("#6d7277"), 18);
    // the carburetor: its round dome over a flat rim, its body and cables; the cylinders' fins behind
    lathe(b, P(4.99, 0.0, 0.66), P(4.99, 0.36, 0.66), [[0, 0.1], [0.28, 0.1], [0.28, 0.15], [0.36, 0.15], [0.36, 0.128], [0.7, 0.122], [0.86, 0.105], [0.94, 0.06], [1, 0.045], [1, 0.0001]], hex("#24272b"), 36);
    b.box(4.99, -0.03, 0.66, 0.26, 0.12, 0.2, hex("#1f2226")); lathe(b, P(4.84, 0.02, 0.68), P(4.72, 0.0, 0.6), [[0, 0.07], [1, 0.07], [1, 0.0001]], BLK, 20);
    [[4.9, 0.06, 0.8], [5.07, 0.07, 0.8]].forEach(function (p) { hexNut(b, p, [0, 0.3, 0.95], 0.016, 0.014, ST, 0.2); });
    b.rod(P(4.72, 0.035, 0.83), P(5.12, 0.055, 0.79), 0.0055, ST); lathe(b, P(4.87, 0.043, 0.815), P(4.905, 0.045, 0.812), [[0, 0.001], [0, 0.014], [1, 0.014], [1, 0.001]], WH, 12);
    tube(b, bend([P(4.32, 0.1, 0.7), P(4.55, 0.06, 0.8), P(4.72, 0.035, 0.83)], 16), 0.011, RUB, 8);
    tube(b, bend([P(4.42, 0.24, 0.74), P(4.66, 0.2, 0.78), P(4.78, 0.17, 0.77), P(4.83, 0.1, 0.72)], 24), 0.013, RUB, 8); tube(b, bend([P(4.74, 0.185, 0.777), P(4.82, 0.15, 0.755), P(4.86, 0.05, 0.71)], 14), 0.006, hex("#b08d46"), 8);
    for (i = 0; i < 9; i++) b.box(5.27 + i * 0.045, 0.1, 0.45, 0.014, 0.42, 0.5, hex("#26292d"));
    // the engine mount's tube, wires tied along it
    tube(b, [P(4.2, -0.02, 1.0), P(4.5, 0.17, 0.62), P(4.74, 0.32, 0.32)], 0.038, WH, 16);
    [[0.045, "#cfd2d4"], [0.07, "#1c1e21"]].forEach(function (q) { tube(b, bend([P(4.2, 0.02 + q[0], 1.0), P(4.36, 0.09 + q[0], 0.82), P(4.5, 0.17 + q[0], 0.64), P(4.74, 0.3 + q[0], 0.34)], 20), 0.012, hex(q[1]), 8); });
    [0.25, 0.5, 0.78].forEach(function (k) { var p = vlerp(P(4.2, 0.0, 1.0), P(4.5, 0.19, 0.62), k), q = vlerp(P(4.2, 0.0, 1.0), P(4.5, 0.19, 0.62), k + 0.03); lathe(b, p, q, [[0, 0.05], [0, 0.056], [1, 0.056], [1, 0.05]], RUB, 18); });
    // the bottle: a rounded box, narrower where the strap goes round, its shoulders up to the cap
    var B = COOLB, W = 0.12, D = 0.075, L = B.L, lev = B.put(0, B.max).p[1];
    function at(a, l, k) { return addScaled(addScaled(addScaled(B.at, B.side, W * k * sgnPow(Math.cos(a), 0.4)), B.face, D * k * sgnPow(Math.sin(a), 0.4)), B.up, l); }
    function kAt(l) { var q = (l + L / 2) / L; return q < 0.07 ? 0.9 + 0.1 * Math.sqrt(Math.max(0, 1 - Math.pow(1 - q / 0.07, 2))) : q > 0.88 ? lerp(1, 0.5, Math.pow((q - 0.88) / 0.12, 1.8)) : 1 - 0.05 * Math.exp(-Math.pow((l - 0.085) / 0.045, 4)); }
    b.surf(60, 44, function (u, v) { var a = v * Math.PI * 2, l = -L / 2 + L * Math.max(0, (u - 0.03) / 0.97); return at(a, l, u < 0.02 ? 0.001 : kAt(l)); }, function (p) { return p[1] < lev ? PK : MK; });
    lathe(b, addScaled(B.at, B.up, L / 2 - 0.004), addScaled(B.at, B.up, L / 2 + 0.1), [[0, 0.055], [0.12, 0.055], [0.12, 0.068], [0.2, 0.072], [0.9, 0.072], [1, 0.062], [1, 0.0001]], RED, 40);
    for (i = 0; i < 30; i++) { var a = i / 30 * Math.PI * 2, d = [0, 1, 2].map(function (n) { return B.side[n] * Math.cos(a) + B.face[n] * Math.sin(a); }), q0 = addScaled(addScaled(B.at, B.up, L / 2 + 0.02), d, 0.0725); b.rod(q0, addScaled(q0, B.up, 0.062), 0.0032, hex("#b3222a")); }
    [[0.037, 1.0, "#3a332d"], [0.028, 1.035, "#c3c8cb"]].forEach(function (q) { b.surf(3, 48, function (u, v) { var e = u === 0 || u === 1; return at(v * Math.PI * 2, 0.085 + (u < 0.5 ? -1 : 1) * q[0], (e ? 0.94 : q[1])); }, hex(q[2])); });
    // the strap's clamp on the mount's tube, with its bolt
    var c = addScaled(addScaled(B.at, B.up, 0.085), B.side, W * (B.side[2] < 0 ? 1 : -1)), g = P(4.36, 0.09, 0.8); tube(b, [c, vlerp(c, g, 0.5), g], 0.024, ST, 12); hexNut(b, addScaled(vlerp(c, g, 0.45), B.face, 0.024), B.face, 0.024, 0.02, hex("#d3d7da"), 0.3);
    // its marks, raised in the plastic: a line and MAX just under it (and MIN)
    var up = mix3(PK, [1, 1, 1], 0.35), dk = mix3(PK, [0.2, 0.05, 0.06], 0.45);
    [["MAX", B.max], ["MIN", B.min]].forEach(function (q) {
      var y = q[1] - 0.004; b.quad(B.put(-0.085, y, 0.0025).p, B.put(0.085, y, 0.0025).p, B.put(0.085, y + 0.0055, 0.0025).p, B.put(-0.085, y + 0.0055, 0.0025).p, B.face, up);
      letters(b, q[0], 0.03, 0.0028, function (u, v) { return B.put(u - 0.0445, v + y - 0.0385, 0.0025); }, dk, 0.24); letters(b, q[0], 0.03, 0.0023, function (u, v) { return B.put(u - 0.0455, v + y - 0.0375, 0.0035); }, up, 0.24);
    });
    sticker(o.t, 1, 1, function (a, c) { return B.put(lerp(0.004, 0.096, a), lerp(-0.012, -0.066, c), 0.004); }, markUV("coolT"));
    sticker(o.t, 1, 1, function (a, c) { var p = P(4.468, -0.232, 0.826), d = norm3([-0.394, 0.546, -0.742]), e = norm3([0.725, -0.314, -0.617]); return { p: addScaled(addScaled(p, d, (a - 0.5) * 0.18), e, (c - 0.5) * 0.058), n: [0.5, 0.75, 0.25] }; }, markUV("oilT"));
    return o;
  }
  // The things that move by hand in the cabin. p = the hinge, axis = what it turns about (across the airplane if not given),
  // deg(A) = how far it's turned from as drawn (or mat(A) = where it's moved to); knob = where you take hold of it, r = how big that is
  function eased(A, k, v) { return A.mv && k in A.mv ? A.mv[k] : +v; }
  // A strap along the points A, W wide, its face toward up: black webbing with a raised edge down each side
  function strap(b, A, W, up) {
    var S = [-1, -0.92, -0.84, -0.7, -0.5, -0.42, -0.2, -0.12, 0.12, 0.2, 0.42, 0.5, 0.7, 0.84, 0.92, 1], C = ["#17181b", "#2c2f34", "#212327", "#222428", "#222428", "#292c31", "#292c31", "#212327", "#212327", "#292c31", "#292c31", "#222428", "#222428", "#212327", "#2c2f34", "#17181b"].map(hex), R = A.map(function (p, i) {
      var d = norm3(vsub(A[Math.min(A.length - 1, i + 1)], A[Math.max(0, i - 1)])), sd = norm3(cross3(d, up)), n = cross3(sd, d);
      return S.map(function (s) { return { p: addScaled(p, sd, s * W / 2), n: norm3(addScaled(n, sd, s * 0.1)) }; });
    });
    for (var i = 0; i < A.length - 1; i++) for (var j = 0; j < S.length - 1; j++) [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]].forEach(function (q) { var v = R[q[0]][q[1]]; b.v(v.p, v.n, C[q[1]]); });
  }
  // Their adjuster at m: the belt runs t and faces up. The belt goes over it in a loop, so all you see of its frame is a slim steel bar at each side
  function buckleOn(b, m, t, up, W) {
    var L = [], s = norm3(cross3(t, up)), n = cross3(s, t), i, k; function at(c, a, h) { return addScaled(addScaled(addScaled(m, t, c), s, a), n, h); }
    for (i = 0; i <= 8; i++) { k = i / 4 - 1; L.push(at(k * 0.05, 0, 0.003 + 0.0185 * Math.sqrt(1 - Math.pow(Math.abs(k), 3)))); }
    strap(b, L, W * 0.97, n);
    [-1, 1].forEach(function (d) {
      var P = [[-0.032, 0.4, -0.006], [-0.036, 0.47, 0.002], [-0.037, 0.51, 0.0075], [-0.033, 0.537, 0.0095], [0, 0.541, 0.01], [0.033, 0.537, 0.0095], [0.037, 0.51, 0.0075], [0.036, 0.47, 0.002], [0.032, 0.4, -0.006]].map(function (q) { return at(q[0], d * q[1] * W, q[2]); });
      tube(b, P, 0.0062, function (u, v) { return hex(v > 0.6 && v < 0.95 ? "#d5dade" : "#7d848b"); }, 6);
    });
  }
  // The flap lever, in the side view (x, y): P = its hinge down behind the seats; a and c = the two ends of the label on
  // the box's sloping face (its 0 end and its +2 end); at = how far along the label its 0, +1 and +2 are; end = the lever's length
  var FLAP = { P: [-0.25, -0.878], a: [0.47, -0.905], c: [0.2, -0.56], at: [0.064, 0.619, 0.938], z: 0.104, w: 0.054, end: 1.25 };
  FLAP.n = [(FLAP.c[1] - FLAP.a[1]) / vlen2(FLAP.a, FLAP.c), (FLAP.a[0] - FLAP.c[0]) / vlen2(FLAP.a, FLAP.c)];              // the way that face looks
  FLAP.deg = FLAP.at.map(function (t) { var p = vlerp2(FLAP.a, FLAP.c, t); return Math.atan2(p[1] - FLAP.P[1], p[0] - FLAP.P[0]) * 180 / Math.PI; });   // how far up the lever points at each
  function vlen2(a, c) { return Math.hypot(c[0] - a[0], c[1] - a[1]); }
  function flapFace(t, z, up) { var p = vlerp2(FLAP.a, FLAP.c, t); return [p[0] + FLAP.n[0] * (up || 0), p[1] + FLAP.n[1] * (up || 0), z]; }     // a point on it, t along the label
  function flapMark(k, sd) { return flapFace(FLAP.at[k], (sd || 1) * FLAP.z, 0.004); }                                                            // where its 0, +1 or +2 is
  function flapArm(r) { var d = FLAP.deg[0] * Math.PI / 180; return [FLAP.P[0] + r * Math.cos(d), FLAP.P[1] + r * Math.sin(d), 0]; }                // a point on the lever (as drawn: at 0)
  // The throttle: the middle of its wheel, its grip at idle. The choke: the same, its head pulled back (on); off, it stands straight up
  var THR = { p: [2.04, -1.055], t: [1.68, -0.868], z: -0.006 }, CHOKE = { p: [2.176, -1.07], z: -0.083, in: 0.01, L: 0.315, up: 89.3, go: 52 };
  CHOKE.t = [CHOKE.p[0] + CHOKE.L * Math.cos((CHOKE.up + CHOKE.go) * Math.PI / 180), CHOKE.p[1] + CHOKE.L * Math.sin((CHOKE.up + CHOKE.go) * Math.PI / 180), CHOKE.z + CHOKE.in];
  var LEV = {
    thr: { p: [THR.p[0], THR.p[1], 0], deg: function (A) { return -74 * A.thr; }, knob: [THR.t[0], THR.t[1], THR.z], r: 0.13 },
    choke: { p: [CHOKE.p[0], CHOKE.p[1], 0], deg: function (A) { return -CHOKE.go * (1 - eased(A, "choke", A.choke)); }, knob: CHOKE.t, r: 0.06 },
    flap: { p: [FLAP.P[0], FLAP.P[1], 0], deg: function (A) { var f = eased(A, "flaps", A.flaps), i = f > 1 ? 1 : 0; return lerp(FLAP.deg[i], FLAP.deg[i + 1], f - i) - FLAP.deg[0]; }, knob: flapArm(1.06), r: 0.15 },
    brake: { p: [1.045, -1.13, 0], deg: function (A) { return 17 * eased(A, "brake", A.brake); }, knob: [1.4, -0.985, -0.02], r: 0.14 },
    pin: { p: [0, 0, 0], deg: function () { return 0; }, knob: [0.15, 1.555, 0.32], r: 0.12 },
    valve: { p: [1.9, 0, -0.235], axis: [0, 1, 0], deg: function (A) { return -90 * (1 - eased(A, "valve", A.valve)); }, knob: [2.0, -1.115, -0.235], r: 0.1 },
    trim: { p: [1.6, -1.19, 0], deg: function (A) { return 11 * eased(A, "tk", 0); }, knob: [1.6, -1.16, -0.02], r: 0.07 },
    stickL: { mat: function () { return stickMat(-1); }, knob: [1.87, -0.3, -0.82], r: 0.25 }, stickR: { mat: function () { return stickMat(1); }, knob: [1.87, -0.3, 0.82], r: 0.25 },
    boots: { mat: bootMat },
    ped: { mat: function () { var q = PED.go * pedals().slide; return shift(-q, -PED.tilt * q, 0); }, knob: [3.83, -1.08, -0.775], r: 0.3 },
    pcab: { mat: function () { return pulled(PED.lip, PED.car); }, knob: [2.9, -1.36, -0.85], r: 0.2 },
    prear: { mat: function () { return pulled(2.47, PED.x - 0.072); } }, pfront: { mat: function () { return pulled(PED.far, PED.x - 0.118); } },      // the rudder cables behind and in front of the left ones
    pknob: { mat: function () { var q = pedals().pull; return shift(-0.015 * q, 0.13 * q, 0); }, knob: [2.37, -1.22, -0.847], r: 0.075 }
  };
  // The pedals' adjuster: pull = how far the black knob is out, slide = how far the left pedals have come toward you.
  // While you're at a step about it, it shows how it works, over and over: pull the knob and the pedals come to you, let
  // go; then a small pull, your feet push them away, let go
  // (measured in four photos taken from different places: rail = how high the rails' middle is where they start, at the raised floor's edge (x 2.47), tilt: how
  // they slope down toward the front, z: how far out they are, x: the axle the pedals stand on, top: the bars your feet are on, lip and car: the two ends of the
  // adjuster's cable, far: where the rudder cables go in through the floor, go: how far the pedals can come, ball: the black knob, right: how much
  // closer the right seat's pair stands)
  var PED = { rail: -1.291, tilt: -0.134, z: 0.775, x: 3.814, lip: 2.5, car: 3.72, far: 3.965, go: 0.33, ball: 2.37, right: 0.126 };
  function railZ(sd) { return sd * PED.z; }
  function railY(x) { return PED.rail + PED.tilt * (x - 2.47); }
  // a rudder cable, from the raised floor's edge to the top of its pedal's bent tube (sd: which seat, s: which of its two pedals, -1 the left one)
  function rudderCable(sd, s) { var X = PED.x - (sd > 0 ? PED.right : 0), z = railZ(sd); return [[2.47, DECK - 0.012, z + s * (s === sd ? 0.05 : sd < 0 ? 0.08 : 0.155)], [X - 0.072, railY(X) + 0.306, z + s * 0.083]]; }
  function pedals() { var q = st && st.ped; return q ? { pull: ease(q.pull), slide: ease(q.slide) } : { pull: 0, slide: 0 }; }
  function pulled(x0, x1) {                          // drawn out along x: x0 stays, x1 goes along with the pedals (and up the slope with them)
    var q = PED.go * pedals().slide, k = 1 - q / (x1 - x0), m = shift(x0 * (1 - k), 0, 0), c = -PED.tilt * q / (x1 - x0); m[0] = k; m[1] = c; m[13] = -c * x0; return m;
  }
  // ... and its name says which of the two it's showing
  function pedalTag() {
    var t = st && st.ped && st.ped.t || 0;
    return t > 4.3 && t < 7.4 ? "Pull it a little and push with your feet: they go away" : "Pull the black knob: its wire brings the pedals closer";
  }
  function stepPedals(dt) {
    var q = st.ped, w = st.walkCam, on = (w ? (WALK[st.walkName] || {}).demo : st.ride && st.ride.av && st.ride.av.demo) === "pedals", at = w ? st.walkName : "";
    if (!on || q.at !== at) { q.t = 0; q.at = at; }
    if (on && (!w || st.arrived)) q.t = (q.t + dt) % 8.2;                                // (from the start again at each spot, once the camera's there)
    var t = q.t,
      up = on ? (t > 1 && t < 3.2 ? 1 : t > 4.6 && t < 6.8 ? 0.4 : 0) : 0, sl = on && t > 1.6 && t < 5.2 ? 1 : 0;
    if (reduceMotion) { q.pull = up; q.slide = sl; return on; }                          // (one place and then the other, without the gliding)
    q.pull = up > q.pull ? Math.min(up, q.pull + dt / 0.45) : Math.max(up, q.pull - dt / 0.35); q.slide = sl > q.slide ? Math.min(sl, q.slide + dt / 1.3) : Math.max(sl, q.slide - dt / 1.3);
    return on || q.pull !== up || q.slide !== sl;
  }
  // The control check, over and over while a step is about it: both sticks left, right, back and forward, with the flaperons
  // and the elevator going along (see ailWant). demo: "stick" all of it, "roll" only left and right (looking at a flaperon),
  // "pitch" only back and forward (looking at the elevator); the name says which way it is now
  var STICK_ROLL = 5.2;                             // seconds for left and right; back and forward take as long
  function sticks() { var q = st && st.stick; return q ? { roll: q.roll < 0 ? -ease(-q.roll) : ease(q.roll), pitch: q.pitch < 0 ? -ease(-q.pitch) : ease(q.pitch) } : { roll: 0, pitch: 0 }; }
  function stickLean() { var q = sticks(); return { roll: clamp(q.roll + movedRoll(), -1, 1), pitch: q.pitch }; }      // (with the flaperons moved by hand outside, too)
  function stickMat(sd) { var q = stickLean(), p = [1.99, -1.28, sd * 0.82]; return mul(hingeTurn({ p: p, axis: [0, 0, 1] }, -13 * q.pitch), hingeTurn({ p: p, axis: [1, 0, 0] }, 15 * q.roll)); }
  // Their leather boots lean with them: still at the floor, at the collar as far over as the stick is there
  function bootMat() { var q = stickLean(), y = -1.31, a = 0.92 * Math.tan(13 * q.pitch * D2R), b = 0.92 * Math.tan(15 * q.roll * D2R); return new Float32Array([1, 0, 0, 0, a, 1, b, 0, 0, 0, 1, 0, -a * y, 0, -b * y, 1]); }
  function stickTag(k) {                             // k: only that way's words ("roll" or "pitch")
    var q = sticks(); if (k) q = { roll: k === "roll" ? q.roll : 0, pitch: k === "pitch" ? q.pitch : 0 };
    return q.roll < -0.4 ? "Stick left: the left flaperon goes up" : q.roll > 0.4 ? "Stick right: the left flaperon goes down" : q.pitch < -0.4 ? "Stick back: the elevator goes up" : q.pitch > 0.4 ? "Stick forward: the elevator goes down" : "";
  }
  // A name that goes along with what's being shown: "@pedals", or "@roll|its name the rest of the time"
  function liveTag(tag) { var m = /^@(\w+)\|?(.*)/.exec(tag); return m && function () { return m[1] === "pedals" ? pedalTag() : stickTag(m[1]) || m[2]; }; }
  function stepSticks(dt) {
    var q = st.stick, w = st.walkCam, k = (w ? (WALK[st.walkName] || {}).demo : st.ride && st.ride.av && st.ride.av.demo) || "", on = /^(stick|roll|pitch)$/.test(k) && !reduceMotion, t, r, p;
    if (!on || q.k !== k) { q.t = 0; q.k = k; }
    if (on && (!w || st.arrived)) q.t = (q.t + dt) % (k === "stick" ? 2 * STICK_ROLL : STICK_ROLL);
    t = q.t + (k === "pitch" ? STICK_ROLL : 0); r = t > 0.5 && t < 2.5 ? -1 : t > 2.6 && t < 4.6 ? 1 : 0; t -= STICK_ROLL; p = t > 0.5 && t < 2.5 ? -1 : t > 2.6 && t < 4.6 ? 1 : 0;
    function to(a, b) { var d = b - a, m = dt / 0.65; return Math.abs(d) <= m ? b : a + (d > 0 ? m : -m); }
    var a = q.roll, b = q.pitch; q.roll = to(a, r); q.pitch = to(b, p);
    return on || q.roll !== a || q.pitch !== b;
  }
  // The flap lever does the same at its own close-up (walk-around): 0, +1, +2 and back down, waiting at each so you can read it
  function stepFlaps(dt) {
    var A = st.av, on = st.walkCam && (WALK[st.walkName] || {}).demo === "flaps" && !reduceMotion, w = 0;
    if (!A || (st.ride && st.ride.av)) return false;
    st.flapT = on && st.arrived ? ((st.flapT || 0) + dt) % 8 : 0;
    if (on) w = st.flapT < 1.6 ? 0 : st.flapT < 3.6 ? 1 : st.flapT < 5.8 ? 2 : 0;
    A.flaps = w;
    return on;
  }
  function shift(x, y, z) { return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]); }
  function levMat(k, A) { var L = LEV[k]; return L.mat ? L.mat(A) : hingeTurn({ p: L.p, axis: L.axis || [0, 0, 1] }, L.deg(A)); }
  // The compass is drawn with its face at x 2.852 and its middle at y 0.945; COMPASS: where that face and middle really are, and how big it is
  // against the drawing (from two of the user's photos taken from different places)
  var COMPASS_Y = 0.945, COMPASS = { x: 2.76, y: 0.95, k: 0.86 };
  function compassAt(p) { return [COMPASS.x + (p[0] - 2.852) * COMPASS.k, COMPASS.y + (p[1] - COMPASS_Y) * COMPASS.k, p[2] * COMPASS.k]; }
  // The painted floor's picture, and the seats' shade on it (its own layer: it goes when the seats do). Both run from the
  // footwells (FLOOR_X, top) back to the wall behind the seats, FLOOR_Z each side of the middle. Without the shade where
  // things stand on it, the floor looked like empty space
  var FLOOR_Z = 1.68, FLOOR_X = 2.76;
  function shadeMap(n, fn) {                      // a picture of nothing but shade: fn(x, z) = how dark, 0 to 1
    var c = document.createElement("canvas"), g, I, i, j; c.width = c.height = n; g = c.getContext("2d"); I = g.createImageData(n, n);
    for (j = 0; j < n; j++) for (i = 0; i < n; i++) I.data[(j * n + i) * 4 + 3] = 255 * clamp(fn(lerp(FLOOR_X, BACK, (j + 0.5) / n), lerp(-FLOOR_Z, FLOOR_Z, (i + 0.5) / n)), 0, 1);
    g.putImageData(I, 0, 0); return c;
  }
  function standOn(x, z, B, dark, near, wide, far) {           // the shade round something standing on it: B = [x from, x to, z from, z to, how round its corners are]
    var r = B[4] || 0, d = Math.max(0, Math.hypot(Math.max(B[0] + r - x, 0, x - B[1] + r), Math.max(B[2] + r - z, 0, z - B[3] + r)) - r); return 1 - dark * Math.exp(-d / near) - (wide || 0) * Math.exp(-d / (far || 1));
  }
  function seatShade() { return shadeMap(256, function (x, z) { return (1 - standOn(x, Math.abs(z), [-0.3, 1.57, 0.265, 1.385, 0.13], 0.5, 0.045, 0.3, 0.17)) * ease01((1.96 - x) / 0.2); }); }
  function floorCanvas() {
    var c = document.createElement("canvas"), g, i, N = 1024, seed = 77, half = []; c.width = c.height = N; g = c.getContext("2d");
    function X(z) { return (z + FLOOR_Z) / (2 * FLOOR_Z) * N; } function Y(x) { return (FLOOR_X - x) / (FLOOR_X - BACK) * N; }
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    g.fillStyle = "#adb4bc"; g.fillRect(0, 0, N, N);
    for (i = 0; i < 9000; i++) { g.fillStyle = i % 2 ? "rgba(255,255,255,.05)" : "rgba(40,48,58,.045)"; g.fillRect(rnd() * N, rnd() * N, 1 + rnd() * 1.4, 1 + rnd() * 1.4); }                 // (the paint's fine grain)
    function pool(x, z, rx, rz, a) { g.save(); g.translate(X(z), Y(x)); g.scale(rz / (2 * FLOOR_Z) * N, rx / (FLOOR_X - BACK) * N); var q = g.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, "rgba(255,255,255," + a + ")"); q.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = q; g.fillRect(-1, -1, 2, 2); g.restore(); }
    [-1, 1].forEach(function (s) { pool(1.62, s * 1.08, 0.75, 0.42, 0.3); }); pool(1.2, 0, 1.9, 0.27, 0.22);              // light from the doors, and along the hump
    for (i = 0; i <= 64; i++) half.push(floorHalf(lerp(FLOOR_X, BACK, i / 64)));
    g.drawImage(shadeMap(256, function (x, z) {
      var a = Math.abs(z), t = (FLOOR_X - x) / (FLOOR_X - BACK) * 64, k = Math.min(63, Math.floor(t)), w = Math.max(0, lerp(half[k], half[k + 1], t - k) - a), h = (a - 0.43) / 0.07;
      return 1 - (1 - 0.2 * Math.exp(-w / 0.05) - 0.14 * Math.exp(-w / 0.25)) * (1 - 0.5 * Math.exp(-(x - BACK) / 0.1)) * (1 - 0.13 * (1 - ease01((x - 1.55) / 0.35)) * Math.exp(-h * h)) *             // the walls, and the foot of the hump
        standOn(x, a, [1.665, 2.205, 0.46, 0.895, 0.04], 0.46, 0.04, 0.24, 0.17) * standOn(x, z, [-0.4, 0.54, -0.19, 0.19], 0.5, 0.04, 0.2, 0.14) *                          // the sticks' boots, the flap lever's box
        standOn(x, z, [1.71, 2.19, -0.1, 0.04], 0.42, 0.03, 0.12, 0.09) * standOn(x, z, [2.08, 2.4, -0.27, 0.24], 0.36, 0.028) * standOn(x, z, [0.9, 1.53, -0.17, 0.15], 0.36, 0.028) *   // the levers, the two carbon plates
        standOn(x, a, [PED.ball - 0.04, PED.ball + 0.04, 0.805, 0.885], 0.36, 0.025) * standOn(x, z, [1.87, 1.93, -0.265, -0.205], 0.34, 0.022);
    }), 0, 0, N, N);
    return c;
  }
  // The grain of the leather on the sticks and their boots, tiling: little pebbles lit from above with creases between them. Plain white at its corner, for the
  // parts of the same model that aren't leather
  // The dots along the roof window's black border, six rows, smaller and smaller (one piece, to be repeated)
  function dotsCanvas() {
    var c = document.createElement("canvas"), g, i, j; c.width = c.height = 128; g = c.getContext("2d"); g.fillStyle = "#0b0c0e";
    for (j = 0; j < 6; j++) for (i = -1; i <= 4; i++) { var r = lerp(0.0046, 0.0013, j / 5); g.beginPath(); g.ellipse((i + (j % 2 ? 0.5 : 0)) * 32 + 8, (j + 0.35) * 21.3, r / 0.000244, r / 0.00035, 0, 0, 7); g.fill(); }
    return c;
  }
  function grainCanvas() {
    var N = 256, K = 24, c = document.createElement("canvas"), g, im, P = [], H = [], seed = 5, x, y, i, j, k; c.width = c.height = N; g = c.getContext("2d"); im = g.createImageData(N, N);
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    for (i = 0; i < K * K; i++) P.push([0.08 + rnd() * 0.84, 0.08 + rnd() * 0.84, 0.78 + 0.22 * rnd()]);
    for (y = 0; y < N; y++) for (x = 0; x < N; x++) {
      var u = (x + 0.5) / N * K, v = (y + 0.5) / N * K, a = 9, b = 9, m = 1;
      for (j = Math.floor(v) - 1; j <= Math.floor(v) + 1; j++) for (i = Math.floor(u) - 1; i <= Math.floor(u) + 1; i++) {
        var p = P[(j + K) % K * K + (i + K) % K], d = Math.hypot(i + p[0] - u, j + p[1] - v); if (d < a) { b = a; a = d; m = p[2]; } else if (d < b) b = d;
      }
      H.push(m * ease01((b - a) / 0.55));
    }
    for (y = 0; y < N; y++) for (x = 0; x < N; x++) {
      var q = H[y * N + x], l = 168 + 44 * q + 62 * (q - H[(y + N - 2) % N * N + (x + N - 1) % N]); k = (y * N + x) * 4;
      if ((x < 3 || x > N - 4) && (y < 3 || y > N - 4)) l = 255;
      im.data[k] = im.data[k + 1] = im.data[k + 2] = clamp(l, 0, 255); im.data[k + 3] = 255;
    }
    g.putImageData(im, 0, 0); return c;
  }
  // The leather of the padded cover overhead: a fine, soft, uneven grain, half as big as the grips'
  function hideCanvas() {
    var N = 512, K = 64, c = document.createElement("canvas"), g, im, P = [], S = [], H = new Float32Array(N * N), Q = new Float32Array(27), ci, cj, seed = 9, x, y, i, j, k; c.width = c.height = N; g = c.getContext("2d"); im = g.createImageData(N, N);
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    for (i = 0; i < K * K; i++) P.push([rnd(), rnd(), 0.55 + 0.45 * rnd()]);
    for (i = 0; i < 64; i++) S.push(rnd());
    function soft1(u, v) { var a = Math.floor(u), b = Math.floor(v), f = ease01(u - a), h = ease01(v - b); function q(m, n) { return S[(n + 8) % 8 * 8 + (m + 8) % 8]; } return lerp(lerp(q(a, b), q(a + 1, b), f), lerp(q(a, b + 1), q(a + 1, b + 1), f), h); }      // (a slow change across it, tiling)
    var t = Math.PI * 2 / N, WX = [], WY = [], SX = []; for (i = 0; i < N; i++) { WX.push(2 * Math.sin(i * t * 4)); WY.push(2 * Math.sin(i * t * 3)); } for (i = 0; i < 1024; i++) SX.push(0.22 * Math.sin(i * Math.PI / 512));
    function wave(a) { return SX[Math.floor(a * 162.9747 + 4096) & 1023]; }
    for (y = 0; y < N; y++) for (x = 0; x < N; x++) {
      var u = (x + 0.5) / N * K + wave(y * t * 9 + WX[x]), v = (y + 0.5) / N * K + wave(x * t * 7 + WY[y]), a = 9, b = 9, m = 1, i0 = Math.floor(u) - 1, j0 = Math.floor(v) - 1;
      if (i0 !== ci || j0 !== cj) for (ci = i0, cj = j0, k = 0, j = j0; j < j0 + 3; j++) for (i = i0; i < i0 + 3; i++) { var p = P[(j + K) % K * K + (i + K) % K]; Q[k++] = i + p[0]; Q[k++] = j + p[1]; Q[k++] = p[2]; }      // (the nine cells round here, looked up once for each cell)
      for (k = 0; k < 27; k += 3) { var dx = Q[k] - u, dy = (Q[k + 1] - v) * 1.25, d = dx * dx + dy * dy; if (d < a) { b = a; a = d; m = Q[k + 2]; } else if (d < b) b = d; }
      a = Math.sqrt(a); b = Math.sqrt(b);
      H[y * N + x] = m * ease01((b - a) / 0.8);
    }
    for (y = 0; y < N; y++) for (x = 0; x < N; x++) {
      var q = H[y * N + x], w = soft1(x / N * 8, y / N * 8), l = 174 + 22 * q + 12 * w + (36 + 38 * w) * (q - H[(y + N - 2) % N * N + (x + N - 1) % N]); k = (y * N + x) * 4;
      im.data[k] = im.data[k + 1] = im.data[k + 2] = clamp(l, 0, 255); im.data[k + 3] = 255;
    }
    g.putImageData(im, 0, 0); return c;
  }
  // The cabin floor's height: flat along the middle, rising with the belly toward the walls
  function floorY(x, z) {
    var F = BODY_F, q = F.sq(x), y = F.cy(x) - F.dn(x) * Math.pow(Math.max(0, 1 - Math.pow(Math.min(1, Math.abs(z) / F.w(x)), q)), 1 / q) + 0.075;
    return -smin(-y, 1.7, 0.08);
  }
  // The inside of the cabin's side wall at x, y: feet out from the middle. underSkin: the same to the point, how far round it is (a, as in BODY_F.point) and d
  // inside the skin; lowHalf: how far out the painted surfaces low down reach (0.07 in, just clear of the lining)
  function sideWall(x, y) { return BODY_F.half(x, y) - 0.07; }
  function underSkin(x, a, d) { var p = BODY_F.point(x, a); return addScaled(p, BODY_F.normal(p), -d); }
  function lowHalf(x, y) {
    for (var lo = -Math.PI / 2, hi = 0.3, k = 0, m, p; k < 18; k++) { m = (lo + hi) / 2; p = underSkin(x, m, 0.07); if (p[1] < y) lo = m; else hi = m; }
    return p[2];
  }
  // The painted floor, measured from the user's photos: flat (DECK), its edges rising in a round corner into the side walls (up to PAINT_Y), a low hump along
  // the middle that the levers stand on (HUMP). It ends in a straight edge right across the cabin (WELL, on the hump; wellX: where that is on the flat floor),
  // and slopes down into the footwells from there.
  // BACK is the wall behind the seats. floorHalf: how far out the paint reaches, shelfY: how high the floor is
  var BACK = -0.6, DECK = -1.32, HUMP = -1.2, WELL = 2.397, DECK_AT = null,
    PAINT_Y = smoothCurve([-0.8, 0, 0.56, 1.17, 1.98, 2.31, 2.55, 2.82, 3.05, 3.3, 3.5, 3.8, 4.05], [-1.05, -1.054, -1.058, -1.065, -1.084, -1.107, -1.147, -1.2, -1.237, -1.274, -1.3, -1.335, -1.363]);
  function wellX(z) { return WELL + 0.063 * ease01((Math.abs(z) - 0.3) / 0.36); }
  function deckAt() {
    var X = [-0.8, -0.5, -0.2, 0.1, 0.4, 0.8, 1.2, 1.6, 2, 2.4, 2.8, 3.2];
    return DECK_AT || (DECK_AT = { lo: smoothCurve(X, X.map(function (x) { return lowHalf(x, DECK); })), hi: smoothCurve(X, X.map(function (x) { return lowHalf(x, PAINT_Y(x)); })) });
  }
  function floorHalf(x) { return deckAt().hi(x); }
  function shelfY(x, z) {
    var a = Math.abs(z), zc = deckAt().lo(x), z2 = floorHalf(x), z0 = zc - 0.14, q = z2 - 2 * zc + z0, c = Math.max(0, Math.min(a, z2) - z0), t = 2 * c / (0.28 + Math.sqrt(Math.max(0, 0.0784 + 4 * q * c))), s = 1 - clamp((a - 0.29) / lerp(0.16, 0.36, ease01((x - 1.55) / 0.6)), 0, 1);      // (further forward the hump runs out more gently)
    return lerp(DECK + (PAINT_Y(x) - DECK) * t * t, HUMP, s * s * (3 - 2 * s));
  }
  // The open trays at the panel's two ends, each with a rolled carbon lip along its near side: a point on the top of the lip, t = 0 at the panel's corner to 1 at its
  // thin end, where it has curled round forward, two inches short of the door (sd: -1 left, 1 right). The papers are in the left one, the pin goes in the right one.
  // (y0: the panel's bottom edge, y1: the top of the lip, r: how thick it's rolled. All of it measured in three of the user's photos of the panels, with the cameras worked out from
  // the instruments. LIPS: the lip seen from above, x and how far out from the middle; LIPR: how thick it still is by the way left to its end)
  var LIP = { y0: -0.189, y1: -0.129, r: 0.0185 }, LIPR = smoothCurve([0, 0.02, 0.045, 0.075, 0.11, 0.16], [0.0068, 0.009, 0.012, 0.015, 0.0175, 0.0185]);
  var LIPS = [[[2.655, 1.038], [2.655, 1.1], [2.655, 1.16], [2.66, 1.215], [2.673, 1.262], [2.692, 1.308], [2.714, 1.349], [2.741, 1.389], [2.766, 1.425], [2.788, 1.457], [2.809, 1.482], [2.829, 1.498]],
    [[2.655, 1.027], [2.659, 1.062], [2.665, 1.1], [2.672, 1.15], [2.68, 1.205], [2.693, 1.262], [2.707, 1.303], [2.724, 1.34], [2.746, 1.374], [2.772, 1.403], [2.797, 1.427], [2.82, 1.444], [2.838, 1.455]]].map(function (P) {
    var L = [0], n = P.length - 1; for (var i = 1; i <= n; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
    var T = L.map(function (l) { return l / L[n]; }); return { x: smoothCurve(T, P.map(function (p) { return p[0]; })), z: smoothCurve(T, P.map(function (p) { return p[1]; })), l: L[n] };
  });
  function lipAt(sd, t) { var q = LIPS[sd < 0 ? 0 : 1]; return [q.x(t), LIP.y1, sd * q.z(t)]; }
  function lipR(sd, t) { return LIPR((1 - t) * LIPS[sd < 0 ? 0 : 1].l); }
  // The tray's plain low edge goes on from there to the closed door's rubber (TSIDE: x, y, how far out). Its floor slopes down forward to the cabin's side wall (TFLOOR, by x) and
  // rises to that edge within about an inch: trayY = how high it is at a place
  var TSIDE = [[[2.829, -0.139, 1.498], [2.915, -0.153, 1.556], [3.05, -0.204, 1.634]], [[2.838, -0.139, 1.455], [2.921, -0.153, 1.524], [3.05, -0.204, 1.634]]].map(function (K) { return bend(K, 20); });
  var TFLOOR = smoothCurve([2.66, 2.76, 2.86, 2.95, 3.1, 3.3, 3.7], [-0.188, -0.193, -0.209, -0.231, -0.2735, -0.3375, -0.468]), TEDGE = null;
  function trayY(sd, x, z) {
    if (!TEDGE) TEDGE = [-1, 1].map(function (s, k) { var o = []; for (var i = 0; i < 60; i++) { var a = lipAt(s, i / 60); o.push([a[0], LIP.y1 - 0.01, Math.abs(a[2])]); } return o.concat(bend(TSIDE[k], 40)); });
    var R = TEDGE[sd < 0 ? 0 : 1], m = 9, y = 0, f = TFLOOR(x); z = Math.abs(z);
    for (var i = 0; i < R.length; i++) { var a = x - R[i][0], c = z - R[i][2], d = a * a + c * c; if (d < m) { m = d; y = R[i][1]; } }
    return f + (y - f) * Math.pow(Math.max(0, 1 - Math.sqrt(m) / 0.1), 1.6);
  }
  // The handbook in the left tray, bound with a wire coil: it lies flat on the floor behind the lip, its cover up and its foot toward you, the wire on the door's side (the user's wish: in the photos
  // it's bent up against the wall). BOOK: its corner nearest to the panel, how far it's turned, how the floor falls forward there, its size. onBook: a of the way toward the door, c forward, h up
  var BOOK = { p: [2.868, -0.2, -1.02], turn: 6.5, fall: 0.3, w: 0.455, l: 0.7, h: 0.057 };
  (function (B) { var t = B.turn * Math.PI / 180; B.n = norm3([B.fall, 1, 0]); B.f = norm3([Math.cos(t), -B.fall * Math.cos(t), Math.sin(t)]); B.o = cross3(B.n, B.f); })(BOOK);
  function onBook(a, c, h) { return addScaled(addScaled(addScaled(BOOK.p, BOOK.o, a * BOOK.w), BOOK.f, c * BOOK.l), BOOK.n, h); }
  function lipT(sd, z) {                            // ... and the t of the place that's z out from the middle
    if (!lipT.L) lipT.L = {}; var L = lipT.L[sd] = lipT.L[sd] || [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24].map(function (k) { return Math.abs(lipAt(sd, k / 24)[2]); }), k;
    for (k = 1; k < 24 && L[k] < z; k++); return clamp((k - 1 + clamp((z - L[k - 1]) / Math.max(1e-6, L[k] - L[k - 1]), 0, 1)) / 24, 0, 1);
  }
  // Half the width of the safety pin's streamer, t down it from the ring (0) to its foot (1)
  function streamerHalf(t) { return lerp(0.031, 0.0605, Math.pow(clamp(t / 0.86, 0, 1), 0.88)) - 0.016 * (1 - Math.sqrt(1 - Math.pow(clamp((t - 0.955) / 0.045, 0, 1), 2))) - 0.008 * Math.pow(clamp(1 - t / 0.03, 0, 1), 2); }
  function onShelf(x, z, up) { return [x, shelfY(x, z) + up, z]; }
  // Behind the seats, from the user's pictures of a sister airplane with a backrest taken out (where everything is there was worked out together with the photo of N388EA through the open
  // door). The light grey wall leans back. BAY: how far forward its middle is at a height (post: between the seats), how far forward and how far out the crease round each opening in it is on
  // its outer side (x, z), and that crease all the way round (hole: [out from the middle, height]). wallX: how far forward the wall is at any place
  var BAY = {
    post: smoothCurve([-1.345, -1.051, -0.624, -0.239, -0.11, 0.051, 0.187, 0.316, 0.577, 0.991, 1.18, 1.32, 1.56], [0.07, -0.002, -0.104, -0.196, -0.226, -0.26, -0.286, -0.314, -0.387, -0.502, -0.554, -0.588, -0.596]),
    x: smoothCurve([-1.345, -1.1, -0.97, -0.85, -0.683, -0.518, -0.367, -0.212, -0.057, 0.11, 0.268, 0.385, 0.469, 0.627, 0.9, 1.144, 1.3, 1.42, 1.56], [0, -0.045, -0.058, -0.082, -0.129, -0.175, -0.218, -0.26, -0.295, -0.333, -0.368, -0.386, -0.4, -0.433, -0.475, -0.511, -0.55, -0.58, -0.596]),
    z: smoothCurve([-1.345, -0.97, -0.8, -0.683, -0.518, -0.367, -0.22, -0.057, 0.11, 0.268, 0.385, 0.469, 0.627, 0.87, 1.07, 1.3], [1.35, 1.35, 1.437, 1.475, 1.512, 1.538, 1.552, 1.547, 1.537, 1.522, 1.495, 1.478, 1.449, 1.395, 1.34, 1.3]),
    near: smoothCurve([-1.042, -0.615, -0.23, -0.101, 0.06, 0.197, 0.326, 0.586, 0.72, 0.89, 0.97, 1.05, 1.14], [0.292, 0.278, 0.265, 0.261, 0.255, 0.25, 0.245, 0.237, 0.2335, 0.238, 0.264, 0.302, 0.346]),
    hole: [[0.25, 0.2], [0.258, -0.04], [0.2655, -0.25], [0.271, -0.4], [0.278, -0.6], [0.285, -0.8], [0.297, -0.96], [0.335, -1.085], [0.42, -1.16], [0.55, -1.185], [0.75, -1.19], [0.95, -1.187], [1.09, -1.17], [1.219, -1.122], [1.301, -1.055], [1.346, -0.97], [1.39, -0.893], [1.437, -0.804],
      [1.475, -0.683], [1.512, -0.518], [1.538, -0.367], [1.552, -0.22], [1.547, -0.057], [1.537, 0.11], [1.522, 0.268], [1.495, 0.385], [1.478, 0.469], [1.449, 0.627], [1.395, 0.87], [1.34, 1.07], [1.27, 1.21], [1.15, 1.285], [0.98, 1.31], [0.8, 1.318], [0.64, 1.317], [0.49, 1.297], [0.4, 1.235], [0.346, 1.14], [0.302, 1.05], [0.264, 0.97], [0.238, 0.89], [0.2335, 0.72], [0.243, 0.42]],
    back: -2, floor: -1.17,                         // (the storage's back wall and its floor)
    rods: [[[-0.392, 0.46, -0.307], [-0.462, 0.76, -0.3]], [[-0.27, -0.6, -0.325], [-0.205, -0.86, -0.334]]]      // (where you see the wing's control rod and the tail's)
  };
  function wallX(y, z) { var a = Math.abs(z), c = BAY.z(y); return lerp(BAY.post(y), BAY.x(y), clamp((a - 0.25) / (c - 0.25), 0, 1)) + 0.02 * clamp((a - c) / 0.085, 0, 1); }
  // The fuel line: out of the tank's foot, down to its pump on the floor (its middle is the seventh point) and forward, to where it goes down through the floor. The picture doesn't show it: how it runs
  // is made up. wirePath: the white wires on the left, from the rubber ring in the wall up to the tubes
  function hosePath() { return [[-1.47, -0.52, -0.73], [-1.4, -0.57, -0.73], [-1.335, -0.72, -0.72], [-1.3, -0.95, -0.7], [-1.24, -1.07, -0.67], [-1.12, -1.1, -0.645], [-0.95, -1.1, -0.625], [-0.78, -1.105, -0.605], [-0.6, -1.13, -0.575], [-0.42, -1.137, -0.545], [-0.315, -1.145, -0.53], [-0.285, -1.2, -0.525]]; }
  function wirePath() { return [[-0.494, 1.379, -1.396], [-0.45, 1.424, -1.42], [-0.385, 1.473, -1.45], [-0.31, 1.512, -1.472], [-0.24, 1.527, -1.462], [-0.185, 1.521, -1.412], [-0.137, 1.528, -1.353], [-0.09, 1.551, -1.336], [-0.047, 1.577, -1.35], [-0.012, 1.602, -1.398], [0.038, 1.628, -1.45], [0.1, 1.643, -1.47], [0.17, 1.651, -1.475], [0.245, 1.662, -1.477], [0.32, 1.674, -1.476], [0.399, 1.686, -1.467], [0.475, 1.693, -1.453], [0.56, 1.6975, -1.432], [0.6225, 1.6985, -1.445]]; }
  // On the right: the yellow tube (angle of attack), the red one (air from the pitot tube) and two white wires (their middle), from the ring in the wall to the boot in the ceiling
  var PIPES = { y: [[-0.515, 1.366, 1.389], [-0.473, 1.375, 1.382], [-0.43, 1.384, 1.375], [-0.387, 1.39, 1.37], [-0.343, 1.396, 1.367], [-0.299, 1.4, 1.365], [-0.255, 1.402, 1.364], [-0.211, 1.404, 1.363], [-0.167, 1.405, 1.362], [-0.123, 1.405, 1.36], [-0.079, 1.405, 1.357], [-0.035, 1.403, 1.353], [0.009, 1.403, 1.349], [0.052, 1.406, 1.344], [0.096, 1.41, 1.338], [0.138, 1.416, 1.328], [0.18, 1.424, 1.315], [0.22, 1.43, 1.298], [0.258, 1.436, 1.277], [0.294, 1.443, 1.253], [0.331, 1.451, 1.23], [0.372, 1.46, 1.218], [0.414, 1.475, 1.217], [0.452, 1.496, 1.223], [0.485, 1.522, 1.236], [0.508, 1.555, 1.254], [0.519, 1.592, 1.274], [0.522, 1.63, 1.297], [0.519, 1.671, 1.313], [0.51, 1.712, 1.327], [0.5, 1.752, 1.341], [0.49, 1.789, 1.363], [0.482, 1.817, 1.396]],
                r: [[-0.529, 1.364, 1.42], [-0.487, 1.38, 1.422], [-0.442, 1.388, 1.412], [-0.397, 1.395, 1.406], [-0.351, 1.402, 1.401], [-0.305, 1.408, 1.395], [-0.26, 1.414, 1.39], [-0.214, 1.418, 1.385], [-0.168, 1.422, 1.379], [-0.122, 1.423, 1.373], [-0.076, 1.424, 1.365], [-0.031, 1.424, 1.356], [0.014, 1.424, 1.343], [0.058, 1.423, 1.33], [0.103, 1.424, 1.318], [0.147, 1.426, 1.304], [0.19, 1.429, 1.287], [0.23, 1.434, 1.264], [0.269, 1.437, 1.239], [0.311, 1.438, 1.218], [0.355, 1.44, 1.205], [0.4, 1.448, 1.201], [0.443, 1.465, 1.205], [0.481, 1.489, 1.217], [0.511, 1.519, 1.236], [0.531, 1.555, 1.256], [0.541, 1.597, 1.274], [0.537, 1.642, 1.285], [0.523, 1.685, 1.296], [0.507, 1.726, 1.309], [0.491, 1.767, 1.325], [0.478, 1.803, 1.35], [0.472, 1.833, 1.385]],
                w: [[-0.523, 1.367, 1.412], [-0.478, 1.366, 1.404], [-0.432, 1.37, 1.399], [-0.386, 1.373, 1.394], [-0.341, 1.374, 1.387], [-0.295, 1.375, 1.38], [-0.25, 1.377, 1.373], [-0.204, 1.379, 1.365], [-0.159, 1.382, 1.357], [-0.114, 1.386, 1.349], [-0.069, 1.39, 1.34], [-0.024, 1.396, 1.331], [0.02, 1.404, 1.322], [0.064, 1.411, 1.309], [0.107, 1.42, 1.295], [0.149, 1.429, 1.28], [0.191, 1.436, 1.262], [0.229, 1.44, 1.237], [0.268, 1.444, 1.213], [0.311, 1.447, 1.196], [0.356, 1.453, 1.187], [0.4, 1.464, 1.185], [0.442, 1.483, 1.191], [0.479, 1.507, 1.202], [0.508, 1.538, 1.219], [0.525, 1.577, 1.237], [0.53, 1.619, 1.254], [0.525, 1.663, 1.266], [0.514, 1.706, 1.278], [0.5, 1.748, 1.291], [0.485, 1.787, 1.309], [0.468, 1.819, 1.338], [0.454, 1.841, 1.376]] };
  var HEAD = null, SEATS = null;     // SEATS: the parts of the seats and cabin that wear the marks picture
  function cockpitModel() {
    HEAD = new Builder(); SEATS = {}; ["b", "more", "hem", "hide", "rim", "dots", "lip", "seat", "belt", "beltMarks", "floor", "shade", "metal", "head", "marks", "tag", "pin", "pinTag", "gripL", "gripR"].forEach(function (k) { SEATS[k] = new Builder(); });
    Object.keys(LEV).forEach(function (k) { LEV[k].b = new Builder(); });
    var LT = LEV.thr.b, LC = LEV.choke.b, LF = LEV.flap.b, LB = LEV.brake.b, LP = LEV.pin.b, LV = LEV.valve.b, MT = SEATS.metal;
    var b = new Builder(), CF = hex("#1d2023"), BLK = hex("#1b1c1e"), MET = hex("#c3c7cc"), BH = hex("#c2c7cd");
    // The dashboard the panel sits in, from the user's photos: its arched top runs on past the panel's two ends to the
    // cabin walls, and forward to the windshield; underneath it goes down and forward over the pedals
    function FP(x, y, h) { return P3.point(P3.FACE, x, y, h || 0); }
    function rimAt(z) { return FP(1000 + z / P3.S, P3.arch(z / P3.S)); }                     // its rear edge, over the panel
    function hoodF(z) { return -0.257 + 0.837 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(z) / 1.8, 2.3)), 1 / 2.3); }     // ... and its front one
    var FALL = smoothCurve([2.6, 3.2, 3.45, 3.6, 3.8, 4, 4.1, 4.4], [0.075, 0.075, 0.1, 0.12, 0.085, 0.012, 0, 0]);      // (how much lower it is at the wall than its rolled edge there)
    function hoodY(x, z) { var r = rimAt(z), a = Math.abs(z), u = clamp((x - r[0] + 0.012) / (4.312 - r[0]), 0, 1); return lerp(r[1] + 0.008, hoodF(z), u * u * (3 - 2 * u)) - (a > 1.15 ? FALL(x) * ease01((a - 1.15) / 0.4) * ease01((x - rimX(z) - 0.008) / 0.1) : 0); }
    function toWall(n, fn, in1) {                 // fn(u, z), a sheet across the cabin of n rows: each row out to the wall and no further, or to the closed door's rubber (it stuck out past the open door)
      var W = [], i, k, z, p;
      for (i = 0; i <= n; i++) { for (z = 1.6, k = 0; k < 8; k++) { p = fn(i / n, z); z = (z + sideWall(p[0], p[1]) + lerp(0.03, in1 || -0.004, ease01((WIN_SHAPE(p[0], p[1]) + 0.02) / 0.04))) / 2; } W.push(z); }
      return function (u, v) { return fn(u, W[Math.round(u * n)] * (2 * v - 1)); };
    }
    // an edge rolled in carbon cloth along the points P, r thick; l = how light. The strip of the picture (of: which one) runs along it once
    // every 0.68 feet (or half that, if it's half as long), from the top of the roll down its two sides
    function rolled(P, r, l, of) {                  // (r and l: a number, or how it changes along the way, 0 to 1)
      var L = [0], i, j, n, Q = [], N = 12, q = MARK[of || "roll"], Z = q[2] / 32, w = [];
      for (i = 1; i < P.length; i++) L.push(L[i - 1] + vlen(vsub(P[i], P[i - 1])));
      n = Math.max(2, Math.round(L[P.length - 1] / 0.0425));
      for (i = 0, j = 0; i <= n; i++) { var a = L[P.length - 1] * i / n; while (j < P.length - 2 && L[j + 1] < a) j++; Q.push(vlerp(P[j], P[j + 1], (a - L[j]) / (L[j + 1] - L[j]))); }
      var R = Q.map(function (p, k) {
        var rk = typeof r === "function" ? r(k / n) : r, lk = typeof l === "function" ? l(k / n) : l; w.push([lk, lk, lk]);
        var d = norm3(vsub(Q[Math.min(n, k + 1)], Q[Math.max(0, k - 1)])), e = norm3([-d[1] * d[0], 1 - d[1] * d[1], -d[1] * d[2]]), c = cross3(d, e), o = [];
        for (var m = 0; m <= N; m++) { var g = m / N * Math.PI * 2, f = [0, 1, 2].map(function (x) { return e[x] * Math.cos(g) + c[x] * Math.sin(g); }); o.push({ p: addScaled(p, f, rk), n: f, v: 1 - Math.abs(1 - 2 * m / N) }); }
        return o;
      });
      for (i = 0; i < n; i++) for (j = 0; j < N; j++) [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]].forEach(function (k) {
        var s = R[i + k[0]][j + k[1]]; SEATS.lip.v(s.p, s.n, w[i + k[0]], [(q[0] + 0.5 + (i % Z + k[0]) * (q[2] - 1) / Z) / 2048, (q[1] + 1 + s.v * (q[3] - 2)) / 2048]);
      });
    }
    function rimX(z) { return rimAt(z)[0] - 0.012 + 0.27 * Math.pow(clamp((Math.abs(z) - 1.36) / 0.25, 0, 1), 3); }
    sheet(b, 26, 144, toWall(26, function (u, z) { var x = lerp(rimX(z), 4.3, Math.pow(u, 1.7)); return [x, hoodY(x, z), z]; }), [0, 1, 0], function (p, u) { u = Math.pow(u, 1.7); return u < 0.3 ? mix3(hex("#4b5156"), hex("#5a6166"), u / 0.3) : mix3(hex("#5a6166"), hex("#474d53"), (u - 0.3) / 0.7); });      // (matte, the sky on it)
    sheet(b, 18, 144, toWall(18, function (u, z) { var x = lerp(rimX(z) + 0.004, 3.68, Math.pow(u, 1.7)); return [x, hoodY(x, z) - 0.014, z]; }), [0, -1, 0], hex("#24272a"));      // (from below, out of the storages, it's dark)
    (function () { var P = [], i, z, r; var Zw = 1.6; for (i = 0; i < 12; i++) { r = rimX(Zw); Zw = (Zw + sideWall(r, hoodY(r, Zw)) - 0.02) / 2; } for (i = 0; i <= 160; i++) { z = Zw * Math.sin(lerp(-1, 1, i / 160) * Math.PI / 2); r = rimX(z); P.push([r, hoodY(r, z) - 0.009, z]); } rolled(P, 0.0175, 1, "rim"); [P[0], P[160]].forEach(function (p) { ellipsoid(b, p, 0.0172, 0.0172, 0.006, hex("#1b1d20")); }); })();   // its rolled edge, closed at both ends
    // the small silver screws that hold the cover down, just behind that edge
    [[2.715, 0.012], [2.69, -0.325], [2.705, 0.372], [2.727, -0.664], [2.735, 0.7], [2.687, -1.002], [2.695, 1.01]].forEach(function (q) {
      var e = 0.01, y = hoodY(q[0], q[1]), n = norm3([hoodY(q[0] - e, q[1]) - hoodY(q[0] + e, q[1]), 2 * e, hoodY(q[0], q[1] - e) - hoodY(q[0], q[1] + e)]), p = [q[0], y, q[1]];
      disc(b, addScaled(p, n, 0.0012), n, 0.0172, hex("#2b2f33"), 20); screwHead(MT, addScaled(p, n, 0.0006), n, 0.0142, 0.0075, hex("#f1f3f5"), hex("#3c4146"));
    });
    var COR = [0, 1].map(function (k) { return FP(P3.ends(P3.END_Y)[k], P3.END_Y); });              // the panel's bottom corners
    // (lipLow: how far down the smooth edge under the lip reaches, less and less where that curls round)
    function lipLow(sd, t) { var z = Math.abs(lipAt(sd, t)[2]); return LIP.y1 - 1.9 * lipR(sd, t) - (sd < 0 ? 0.0175 * (1 - ease01((z - 1.27) / 0.11)) : 0.0235 * (1 - ease01((z - 1.17) / 0.13))); }
    sheet(b, 30, 192, toWall(30, function (u, z) {
      var sd = z < 0 ? -1 : 1, k = z < 0 ? 0 : 1, c = Math.abs(z), zc = Math.abs(COR[k][2]), a, e, i, T = TSIDE[k], x, y;
      if (c <= zc) { a = FP(1000 + z / P3.S, P3.foot(1000 + z / P3.S)); a[0] += 0.014; a[1] += 0.004; }
      else if (c <= T[0][2]) { i = lipT(sd, c); a = lipAt(sd, i); a = [a[0] + 0.006, lerp(LIP.y0, lipLow(sd, i), ease01((c - zc) / 0.03))]; }
      else { for (i = 1; i < 20 && T[i][2] < c; i++); e = (c - T[i - 1][2]) / (T[i][2] - T[i - 1][2]); a = [lerp(T[i - 1][0], T[i][0], e) + 0.003, lerp(T[i - 1][1], T[i][1], Math.min(1, e)) - 0.009]; }
      u = Math.pow(u, 1.25); e = u * u * (3 - 2 * u); x = lerp(a[0], 4.25, u); y = lerp(a[1], 0.1 - 0.987 * Math.pow(Math.max(0, 1 - Math.pow(c / 1.8, 4)), 0.25), e);
      // (under the trays only their own thin floor, straight on forward: nothing hangs down there)
      e = ease01((c - zc + 0.34) / 0.24); if (e > 0) { i = (x < 3.7 ? trayY(sd, x, z) : TFLOOR(3.7) - 0.33 * (x - 3.7)) - 0.013; y = lerp(y, Math.min(i, lerp(a[1], i, ease01(u / 0.1))), e); }
      return [x, y, z];
    }, -0.032), [0, -1, 0], CF);
    // a solid cover over the panel's back, so its picture never shows from behind, and the thin bright edge at its two ends
    var OL = P3.outline(90), OC = FP(1000, 495, -24);
    OL.forEach(function (p, k) { var q = OL[(k + 1) % OL.length]; b.tri(FP(p[0], p[1], -24), FP(q[0], q[1], -24), OC, CF, [1, 0, 0]); });
    [0, 1].forEach(function (k) {
      var YB = k ? 938 : 958, E = P3.edge(k).filter(function (p) { return p[1] < YB - 1; }), s = k ? 1 : -1; E.push([P3.ends(YB)[k], YB]);      // (YB: where the bracket of the lip covers it)
      E.forEach(function (p, i) { var q = E[i + 1]; if (q) b.quad(FP(p[0], p[1], 0), FP(q[0], q[1], 0), FP(q[0], q[1], -34), FP(p[0], p[1], -34), norm3([0, -s * (q[0] - p[0]), s * (q[1] - p[1])]), hex("#2a2e32")); });
      tube(b, E.map(function (p) { return FP(p[0], p[1], 0); }), 0.0021, hex(k ? "#a7aeb4" : "#737b82"), 6);
      [403, 672, 917].forEach(function (y) { screwHead(MT, FP(P3.ends(y)[k] - (k ? 0 : 5), y, -13), [0, 0, s], 0.0085, 0.008, hex(k ? "#a7adb3" : "#e2e7ea"), hex("#2c3034")); });      // the three screws along it
      screwHead(MT, FP(k ? 2098 : -87, k ? 977 : 990, 4), P3.FACE.n, 0.0125, 0.007, hex("#c3c9ce"), hex("#2c3034"));          // ... and the one in the lip's bracket, at its bottom corner
      // its bottom edge catches a little light too
      var lo = []; for (var n = 0; n <= 40; n++) { var lx = k ? lerp(1207, 2045, n / 40) : lerp(-31, 803, n / 40); lo.push(FP(lx, P3.low(lx), 0)); } tube(b, lo, 0.0017, hex("#5c646b"), 5);
    });
    P3.tab().forEach(function (p, i, T) {
      var q = T[(i + 1) % T.length], a = FP(p[0], p[1], -20), c = FP(q[0], q[1], -20); b.tri(a, c, FP(1000, 1000, -20), CF, [1, 0, 0]);
      if (i < T.length - 1) b.quad(FP(p[0], p[1], 0.6), FP(q[0], q[1], 0.6), c, a, norm3([-0.3, q[0] - p[0], -(q[1] - p[1])].map(function (k, n) { return n === 1 ? -Math.abs(k) : k; })), hex("#2b2f34"));
    });
    // The open trays at its two ends (from the same photos): a dark floor that slopes down forward from the rolled lip and meets the cabin's side wall in a sharp line, and that wall, one even
    // grey up to under the hood, a little lighter toward the door. They go on a good way behind the panel
    // (AFT(y): where the door's trim begins on the wall at the height y; WALL_IN: how far in from the wall the sheet stands, by the distance to the door's window: it goes in under that trim)
    var AFT = smoothCurve([-0.3, -0.25, -0.2, -0.1, 0, 0.1, 0.2, 0.3, 0.4], [3.112, 3.105, 3.095, 3.066, 3.021, 2.969, 2.915, 2.858, 2.8]), WALL_IN = smoothCurve([-0.3, -0.12, -0.06, -0.045, -0.03, 0.01, 0.1], [0.004, 0.004, -0.0145, -0.0155, -0.008, 0.032, 0.032]);
    [-1, 1].forEach(function (sd) {
      var K = sd < 0 ? 0 : 1, E = Math.abs(lipAt(sd, 0)[2]), Z0 = E - 0.1, P = [], i, XB = 3.6, ZC = 1.2, XE = 3.107, T = TSIDE[K];
      var LIGHT = sd < 0 ? smoothCurve([-0.75, -0.6, -0.43, -0.365, -0.3, -0.235, -0.19, -0.157, -0.137, -0.1, -0.06], [48, 50, 56, 59, 61, 72, 80, 87, 94, 105, 112]) : smoothCurve([-0.6, -0.4, -0.25, -0.21, -0.18, -0.15, -0.12, -0.09, -0.06, -0.04], [48, 52, 56, 58.5, 61, 65, 71, 81, 91, 95]);
      var BAND = sd < 0 ? smoothCurve([1.05, 1.15, 1.2, 1.26, 1.32, 1.37, 1.42], [44, 66, 100, 150, 176, 232, 235]) : smoothCurve([1.03, 1.08, 1.14, 1.2, 1.3], [165, 176, 190, 186, 196]);      // (how light the smooth band under the lip is)
      function behind(y) { return P3.FACE.o[0] + (y - P3.FACE.o[1]) * P3.FACE.d[0] / P3.FACE.d[1] + 0.034; }      // just behind the panel
      function wallZ(x, y) { return sideWall(x, y) - WALL_IN(WIN_SHAPE(x, y)); }
      // the floor's near edge, v of the way: behind the panel, along the lip, along the low side to the door, and there on to the wall (x, how far out)
      function near(v) {
        if (v < 0.08) return [behind(LIP.y0), lerp(Z0, E, v / 0.08)];
        if (v < 0.7) { var t = (v - 0.08) / 0.62, a = lipAt(sd, t), p = lipAt(sd, Math.max(0, t - 0.02)), q = lipAt(sd, Math.min(1, t + 0.02)), l = Math.hypot(q[0] - p[0], q[2] - p[2]), o = 0.7 * lipR(sd, t); return [a[0] + Math.abs(q[2] - p[2]) / l * o, Math.abs(a[2]) - (q[0] - p[0]) / l * o]; }
        if (v < 0.96) { var f = (v - 0.7) / 0.26 * 20, n = Math.min(19, Math.floor(f)), g = vlerp(T[n], T[n + 1], f - n); return [g[0], g[2]]; }
        v = (v - 0.96) / 0.04; return [lerp(T[20][0], XE, v), lerp(T[20][2], wallZ(XE, TFLOOR(XE)), v)];
      }
      // ... and its far one: straight across, then round a corner and back along the cabin wall to under the door's trim. (Second number: how far across, from 0 behind the panel to 1 at the
      // corner's start, then on to 2 at the wall)
      function far(v) { if (v < 0.3) return [XB, v / 0.3]; var a = (v - 0.3) / 0.7 * Math.PI / 2; return [XE + (XB - XE) * Math.pow(Math.max(0, Math.cos(a)), 0.55), 1 + Math.pow(Math.sin(a), 0.55)]; }
      function across(q, x, y) { return q < 1 ? lerp(Z0, ZC, q) : lerp(ZC, wallZ(x, y), q - 1); }
      var DN = [0, 0.008, 0.02, 0.035, 0.055, 0.08, 0.11];
      sheet(b, 11, 100, function (u, v) {
        var n = Math.round(u * 11), S = near(v), G = far(v), z = across(G[1], G[0], TFLOOR(G[0])), l = Math.hypot(G[0] - S[0], z - S[1]), w = l < 1e-6 ? 0 : (n < 7 ? Math.min(DN[n], l * n / 10) : lerp(Math.min(DN[6], l * 0.6), l, (n - 6) / 5)) / l, x = lerp(S[0], G[0], w); z = sd * lerp(S[1], z, w);
        return [x, trayY(sd, x, z), z];
      }, [0, 1, 0], hex("#24272a"));
      sheet(b, 9, 100, function (u, v) {
        var G = far(v), y0 = trayY(sd, G[0], across(G[1], G[0], TFLOOR(G[0]))) - 0.003, k = ease01((v - 0.6) / 0.4), y = 0, x = G[0], z = across(G[1], x, y0), i;
        for (i = 0; i < 3; i++) { y = lerp(y0, hoodY(x, z) - 0.018, u); x = G[0] + (AFT(y) - XE) * k; z = across(G[1], x, y); }
        return [x, y, sd * z];
      }, [-0.8, 0, -sd], function (p) { var g = LIGHT(WIN_SHAPE(p[0], p[1])) / 255; return [g * 0.97, g, g * 1.03]; });
      sheet(b, 6, 6, function (u, v) { var x = lerp(behind(0.47), XB, u), y = lerp(TFLOOR(x) - 0.01, hoodY(x, Z0) - 0.018, v); return [lerp(behind(y), XB, u), y, sd * Z0]; }, [0, 0, sd], hex("#101214"));
      // the lip, thinner toward its end (and lighter: there the light from the door's window falls on it), the smooth edge under it, and the plain edge that goes on to the door
      var ON = sd < 0 ? 0.004 : 0.028;                                     // (on the right it starts a little way out from the bracket)
      for (i = 0; i <= 80; i++) { var t = lerp(ON, 1, i / 80), a = lipAt(sd, t); P.push([a[0], LIP.y1 - lipR(sd, t), a[2]]); }
      rolled(P, function (t) { return lipR(sd, lerp(ON, 1, t)); }, sd < 0 ? smoothCurve([0, 0.25, 0.42, 0.53, 0.63, 0.71, 0.79, 1], [1, 1.13, 1.5, 1.75, 1.6, 1.15, 0.85, 0.8]) : smoothCurve([0, 0.1, 0.25, 0.42, 0.58, 0.7, 0.82, 1], [1.05, 1.5, 1.75, 1.85, 2.1, 1.6, 1.2, 1.1]));
      ellipsoid(b, P[80], lipR(sd, 1) * 0.98, lipR(sd, 1) * 0.98, lipR(sd, 1) * 0.98, hex("#3a3e43"));
      sheet(b, 80, 3, function (u, v) {
        var a = lipAt(sd, u), q = lipAt(sd, Math.max(0, u - 0.02)), e = lipAt(sd, Math.min(1, u + 0.02)), l = Math.hypot(e[0] - q[0], e[2] - q[2]), n = Math.round(v * 3), r = lipR(sd, u) / LIP.r, o = [0.012, 0.0105, 0.004, -0.006][n] * r, y = lipLow(sd, u), y1 = LIP.y1 - 1.55 * LIP.r * r;
        return [a[0] - Math.abs(e[2] - q[2]) / l * o, [y1, lerp(y, y1, 0.45), lerp(y, y1, 0.1), y][n], a[2] + sd * (e[0] - q[0]) / l * o];
      }, [-1, 0, 0], function (p, u, v) { var k = BAND(Math.abs(p[2])) / 255 * [0.35, 0.92, 1, 1.25][Math.round(v * 3)]; return [k * 0.98, k, k * 1.02]; });
      tube(b, T.map(function (p) { return [p[0], p[1] - 0.0045, sd * p[2]]; }), 0.0052, hex("#2a2d31"), 8);
      if (sd > 0) return;
      // The handbook in the left one: its covers, the edges of its pages, and the wire through the holes along its back
      (function () {
        var Q = SEATS.more, H = BOOK.h, T = 0.0032, i, j, W = [], N = [[BOOK.f, -1], [BOOK.o, -1], [BOOK.f, 1], [BOOK.o, 1]].map(function (q) { return shaded3(q[0], q[1]); }), LT = smoothCurve([0, 0.25, 0.6, 1], [1, 0.9, 0.62, 0.4]);      // (LT: less light under the hood)
        function shaded3(v, k) { return [v[0] * k, v[1] * k, v[2] * k]; }
        sticker(Q, 6, 10, function (a, c) { return { p: onBook(1 - a, 1 - c, H), n: BOOK.n }; }, moreUV("cover"), null, function (a, c) { return LT(1 - c) * 0.93; });
        function side(k, u, h, d) { return [onBook(u, d, h), onBook(d, u, h), onBook(1 - u, 1 - d, h), onBook(1 - d, 1 - u, h)][k]; }      // (k: 0 the near end, 1 the side toward the panel, 2 the far end, 3 the back; d: how far in)
        for (i = 0; i < 4; i++) (function (k) {
          var L = k % 2 ? 1 : 0, IN = k % 2 ? 0.0045 / BOOK.w : 0.0045 / BOOK.l, g = [1, 0.62, 0.3, 0.8][k], CD = hex("#23272c"), CL = hex("#b9bfc5");
          sticker(Q, 4, 1, function (a, c) { return { p: side(k, lerp(0.008, 0.992, a), lerp(H - T, T, c), IN), n: N[k] }; }, null, function (x) { var q = MORE.pages, w = (q[2] - 32) / 1024, u = (q[0] + 16) / 1024; return [x % 2 ? u + w : u, (q[1] + 3) / 1024, x % 2 ? -w : w, (q[3] - 6) / 1024]; }, function (a) { return g * (L ? LT(k === 1 ? a : 1 - a) : 1); });
          [[H - T, H, CL], [0, T, CD]].forEach(function (q) { sheet(b, 6, 1, function (u, v) { return side(k, u, lerp(q[0], q[1], v), 0); }, N[k], function (p, u) { return shade(q[2], g * (L ? LT(k === 1 ? u : 1 - u) : 1)); }); });
        })(i);
        [[H - T, -1, "#3a3e43"], [0, -1, "#1c1f23"], [T, 1, "#1c1f23"]].forEach(function (q) { sheet(b, 1, 1, function (u, v) { return onBook(u, v, q[0]); }, shaded3(BOOK.n, q[1]), hex(q[2])); });
        for (i = 0; i <= 26 * 16; i++) { j = i / 16; var A = j * Math.PI * 2, M0 = BOOK.w + 0.0035; W.push(onBook((M0 + 0.0335 * Math.cos(A)) / BOOK.w, lerp(0.022, 0.978, j / 26), H / 2 + 0.001 + 0.0335 * Math.sin(A))); }
        tube(b, W, 0.0021, function (t) { return shade(hex("#b4bac0"), LT(lerp(0.022, 0.978, t))); }, 5);
      })();
    });
    // Beside the windshield, on both sides (measured in the user's photos of the panel): light grey paint on the wall, from the door's black trim forward, and over its edge along the glass a
    // narrow strip of black leather with a stitched seam running round inside it and a soft roll along its back. Both come up from behind the hood
    [-1, 1].forEach(function (sd) {
      var N = 64, C = [], i, x, g, l, PW = hex("#cadde3"), LT = hex("#6b7073"), Q = new Builder(), S = [],
        W = [[-0.0195, 0.001], [-0.0178, 0.005], [-0.0145, 0.0078], [-0.0095, 0.0105], [-0.0005, 0.0156], [0.012, 0.0233], [0.025, 0.0314], [0.038, 0.0396], [0.049, 0.0464], [0.0545, 0.0498], [0.057, 0.0508], [0.06, 0.0552], [0.065, 0.0605], [0.0705, 0.0622], [0.0765, 0.0595], [0.0805, 0.053], [0.0815, 0.046]];
      for (i = 0; i <= N; i++) { x = lerp(3.4, 2.43, i / N); g = post(x); l = Math.sqrt(1 + g[1] * g[1]); C.push([x, g[0], g[1] / l, -1 / l]); }
      function at(u, d, h) { var t = clamp(u, 0, 1) * N, k = Math.min(N - 1, Math.floor(t)), c = C[k].map(function (v, n) { return lerp(v, C[k + 1][n], t - k); }); return inWall(c[0] + c[2] * d, c[1] + c[3] * d, h); }      // (u: up along the glass's edge, d: back from it, h: in from the skin)
      function inWall(x, y, h) { var z = BODY_F.half(x, y); return [x, y, sd * (z - h / BODY_F.normal([x, y, z])[2])]; }
      function high(d) { for (var k = 1; k < W.length - 1 && W[k][0] < d; k++); return lerp(W[k - 1][1], W[k][1], (d - W[k - 1][0]) / (W[k][0] - W[k - 1][0])); }
      // (it covers the glass's black border, down to where that gets broad at the bottom: its first rows start further out there, B = by how much)
      var B = C.map(function (c) { for (var a = 0, e = 0.07, k = 0, m; k < 20; k++) { m = (a + e) / 2; if (windowF(c[0] - c[2] * m, c[1] - c[3] * m, BODY_F.half(c[0] - c[2] * m, c[1] - c[3] * m)) / borderK(c[0] - c[2] * m) * lerp(1, 3.8, ease01((3.5 - c[0] + c[2] * m) / 0.42)) < WIN_SEAL) a = m; else e = m; } return clamp(a - 0.0185, 0, 0.014); });
      function overGlass(d, u) { var t = clamp(u, 0, 1) * N, k = Math.min(N - 1, Math.floor(t)); return d - lerp(B[k], B[k + 1], t - k) * clamp((0.022 - d) / 0.0375, 0, 1); }
      // the wall: from under the strip back to under the door's trim
      var D = C.map(function (c) { for (var a = 0.06, e = 0.6, k = 0, m; k < 24; k++) { m = (a + e) / 2; if (WIN_SHAPE(c[0] + c[2] * m, c[1] + c[3] * m) < -0.043) a = m; else e = m; } return a; });
      sheet(Q, N, 14, function (u, v) { return at(u, lerp(0.066, D[Math.round(u * N)], v), 0.0528); }, [-0.3, 0, -sd], function (p, u, v) {
        var o = p[1] - hoodY(p[0], p[2]); return shade(PW, lerp(0.72, 1, ease01(o / 0.2)) * lerp(1, 0.84, ease01((v - 0.72) / 0.28)) * lerp(0.6, 1, ease01(v / 0.1)));
      });
      function over(x, y, z) { return y - hoodY(x, z); }
      clipTris(Q, over, -0.006, 1e9, b); g = b.d.length; clipTris(Q, over, -0.14, -0.006, b); for (i = g; i < b.d.length; i += 11) { b.d[i + 6] = 0.13; b.d[i + 7] = 0.14; b.d[i + 8] = 0.15; }      // (below the hood it's dark)
      // the strip
      sheet(b, N, W.length - 1, function (u, v) { var w = W[Math.round(v * (W.length - 1))]; return at(u, overGlass(w[0], u), w[1]); }, [-0.3, 0, -sd], function (p, u, v) { var k = Math.round(v * (W.length - 1)); return k < 1 ? hex("#4a4e51") : k < 10 ? LT : hex(["#2b2e30", "#777c80", "#6f7478", "#575b5f", "#3d4043", "#2a2c2f", "#1d1f21"][k - 10]); });
      // its seam: up along the glass, round at the bottom, and up again beside the roll
      var SA = -0.0005, SB = 0.057, SM = (SA + SB) / 2, SR = (SB - SA) / 2, U0 = 0.193, bow = function (v) { return (v < 0 ? -1 : 1) * Math.pow(Math.abs(v), 0.62); };
      for (i = 0; i <= 90; i++) S.push([lerp(1, U0, i / 90), SA]);
      for (i = 1; i < 24; i++) S.push([U0 - 0.02 * bow(Math.sin(Math.PI * i / 24)), SM - SR * bow(Math.cos(Math.PI * i / 24))]);
      for (i = 0; i <= 90; i++) S.push([lerp(U0, 1, i / 90), SB]);
      tube(b, S.map(function (q) { return at(q[0], overGlass(q[1], q[0]), high(q[1]) + 0.0002); }), 0.0011, hex("#303437"), 5);
      // at its top the black cloth of the cabin begins, with a rounded edge, across the strip and the wall
      function end(d) { return at(1, d, (d < 0.066 ? high(d) : 0.0528) + 0.0012); }
      sheet(b, 40, 2, function (u, v) { var d = lerp(-0.0195, D[N], u); var h = d < 0.066 ? high(d) : 0.0528, p = at(1, d, 0), n = BODY_F.normal([p[0], p[1], Math.abs(p[2])]); return vlerp(at(1, d, h - 0.003), addScaled(p, [n[0], n[1], sd * n[2]], -lerp(0.0515, h, clamp((0.004 - d) / 0.012, 0, 1))), v); }, [0.65, -0.75, 0], hex("#121417"));
      l = []; for (i = 0; i <= 40; i++) l.push(end(lerp(-0.0185, D[N], i / 40))); tube(b, l, 0.0062, hex("#17191c"), 8);
      // the plate at the hood's end, against the wall, with the knob that holds the hood down
      var PT = smoothCurve([2.91, 2.94, 3.03, 3.125, 3.175, 3.2], [0.3685, 0.3625, 0.336, 0.304, 0.282, 0.266]), PL = hex("#687178");
      sheet(b, 40, 5, function (u, v) {
        var k = Math.round(v * 5), x = lerp(3.195, 2.912, 1 - Math.pow(1 - u, 1.8)), r = 0.012, a = Math.max(0, r - (x - 2.912)), y1 = PT(x) - r + Math.sqrt(Math.max(0, r * r - a * a)), y0 = hoodY(x, sd * (BODY_F.half(x, 0.29) - 0.06)) - 0.003; y1 = Math.max(y0, y1);
        return inWall(x + 0.1 * (lerp(y0, y1, Math.min(1, k / 3)) - 0.285) * ease01((3 - x) / 0.08), [y0, lerp(y0, y1, 0.5), y1 - 0.003, y1 - 0.0008, y1, y1][k], [0.0665, 0.0665, 0.0665, 0.0655, 0.063, 0.05][k]);
      }, [-0.3, 0, -sd], function (p, u, v) { return v > 0.5 ? shade(PL, 1.12) : PL; });
      var KP = inWall(2.945, 0.3205, 0.066), KN = BODY_F.normal([KP[0], KP[1], Math.abs(KP[2])]), KQ = addScaled(KP, [KN[0], KN[1], sd * KN[2]], -0.014);
      lathe(b, KP, KQ, [[0, 0.0088], [0.22, 0.0088], [0.27, 0.0108], [0.4, 0.0115], [0.72, 0.0115], [0.9, 0.0103], [0.98, 0.0078], [1, 0.0045], [1, 0]], hex("#2c3135"), 22);
    });
    // ... and the dark wall in front of it, up to the bottom of the windshield
    for (var wi = 0; wi < 16; wi++) for (var wj = 0; wj < 24; wj++) {
      var wa = [0, 1, 1, 0].map(function (q, k) {
        var u = (wi + q) / 16, v = (wj + (k > 1 ? 1 : 0)) / 24;
        return [4.32 - 0.1 * u, lerp(0.1, 1.15, u), lerp(-1.5, 1.5, v)];
      });
      b.quad(wa[0], wa[1], wa[2], wa[3], [-1, -0.1, 0], CF);
    }
    // The floor (from the photos): a raised floor in glossy light grey paint that runs on up the walls to the doors' sills, ending in a step. Ahead of it
    // the footwells: the same paint along the walls, a black ribbed mat on the bottom of each, a low step at their far end, black cloth above it all
    [[SEATS.floor, 44, 0], [SEATS.shade, 37, 0.0045]].forEach(function (q) {          // (and the seats' shade just above it, on the same grid so it can't dip under the paint)
      var P = [], i, j, e = 0.01, w = [1, 1, 1];
      for (i = 0; i <= q[1]; i++) for (P.push([]), j = 0; j <= 112; j++) {
        var v = j / 56 - 1, a = Math.abs(v), h = (v < 0 ? -1 : 1) * (a < 0.72 ? a / 0.72 * 0.88 : lerp(0.88, 1, (a - 0.72) / 0.28)), x = lerp(BACK, WELL, i / 44), z, n; for (n = 0; n < 4; n++) { z = h * floorHalf(x); x = Math.max(-0.06, lerp(BACK, wellX(z), i / 44)); }      // (as wide as the cabin is where it ends up)
        P[i].push({ p: [x, shelfY(x, z) + q[2], z], n: norm3([(shelfY(x - e, z) - shelfY(x + e, z)) / (2 * e), 1, (shelfY(x, z - e) - shelfY(x, z + e)) / (2 * e)]), t: [(z + FLOOR_Z) / (2 * FLOOR_Z), (FLOOR_X - x) / (FLOOR_X - BACK)] });
      }
      for (i = 0; i < q[1]; i++) for (j = 0; j < 112; j++) [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]].forEach(function (k) { var v = P[k[0]][k[1]]; q[0].v(v.p, v.n, w, v.t); });
    });
    var PNT = hex("#a6adb5"), CLOTH = hex("#121416"), FEND = 4.03, BEAM = 3.87;        // (the paint, the black cloth, where the footwells end, and the low painted beam across each a little before that)
    function shaded(c, k) { return [c[0] * k, c[1] * k, c[2] * k]; }
    var LIGHT = smoothCurve([2.4, 2.65, 2.9, 3.2, 3.6, 3.9, 4.03], [1.18, 1.13, 0.96, 0.7, 0.5, 0.41, 0.36]), DROP = smoothCurve([2.4, 2.7, 3, 3.4, 3.9], [0.035, 0.042, 0.05, 0.058, 0.062]);      // (how much of the light gets there, under the panel; how far below the paint's upper edge the soft crease in it runs)
    var TUB = [], TN = 30, TM = 60; (function () {      // the footwells across, at 31 places along them: from the middle out to the paint's upper edge
      for (var i = 0; i <= TN; i++) { var x = lerp(WELL + 0.02, FEND, i / TN), hi = 0.3, lo = -Math.PI / 2, k, m, y1 = PAINT_Y(x), R = []; for (k = 0; k < 18; k++) { m = (lo + hi) / 2; if (underSkin(x, m, 0.07)[1] < y1) lo = m; else hi = m; }
        for (k = 0; k <= TM; k++) { var p = underSkin(x, lerp(-Math.PI / 2, m, Math.pow(k / TM, 0.72)), 0.07); R.push([-smin(-p[1], 1.7, 0.08), k ? Math.max(0, p[2]) : 0]); } TUB.push(R); }
    })();
    function tubY(x, z) {                         // how high that is at a place
      var u = clamp((x - WELL - 0.02) / (FEND - WELL - 0.02), 0, 1) * TN, i = Math.min(TN - 1, Math.floor(u)); z = Math.abs(z);
      function row(R) { for (var k = 1; k < TM && R[k][1] < z; k++); return lerp(R[k - 1][0], R[k][0], clamp((z - R[k - 1][1]) / Math.max(1e-6, R[k][1] - R[k - 1][1]), 0, 1)); }
      return lerp(row(TUB[i]), row(TUB[i + 1]), u - i);
    }
    // the slope down from the floor's edge: round at the top, then steep to the bottom of the footwell; a fine line where it starts
    (function () {
      var A = 1.12, R = 0.055, RA = R * A, sa = Math.sin(A), ca = Math.cos(A), Q = {}, U = [0, 0.005, 0.011, 0.018, 0.03, 0.044, RA];
      function prof(x0, y0, s) { return s < RA ? [x0 + R * Math.sin(s / R), y0 - R * (1 - Math.cos(s / R))] : [x0 + R * sa + (s - RA) * ca, y0 - R * (1 - ca) - (s - RA) * sa]; }
      function foot(z) {
        var x0 = wellX(z), y0 = shelfY(x0, z), lo = 0, hi = 0.7, k, m, p; for (k = 0; k < 18; k++) { m = (lo + hi) / 2; p = prof(x0, y0, m); if (p[1] > tubY(p[0], z) - 0.008) lo = m; else hi = m; }
        return [x0, y0, hi];
      }
      sheet(b, 11, 112, function (u, v) {            // (across it, at the same places as the floor)
        var a = Math.abs(2 * v - 1), h = (v < 0.5 ? -1 : 1) * (a < 0.72 ? a / 0.72 * 0.88 : lerp(0.88, 1, (a - 0.72) / 0.28)), k = Math.round(u * 11), j = Math.round(v * 112), z = h * floorHalf(WELL), m; for (m = 0; m < 4; m++) z = h * floorHalf(wellX(z));
        var f = Q[j] = Q[j] || foot(z), s = k < 7 ? Math.min(U[k], f[2]) : lerp(Math.min(RA, f[2]), f[2], (k - 6) / 5), p = prof(f[0], f[1], s); return [p[0], p[1], z];
      }, [1, 1, 0], function (p, u, v) {
        var k = Math.round(u * 11), S = Q[Math.round(v * 112)][2], t = k < 7 ? 0 : (k - 6) / 5; return shaded(PNT, [1.03, 0.8, 0.86, 1, 1, 0.99, 0.98, 0, 0, 0, 0, 0][k] || lerp(0.98, lerp(0.98, 0.74, clamp(S / 0.3, 0, 1)), t));
      });
    })();
    // (the paint along the walls beside the mats: lit by the doors, darker toward the front, with a soft crease in it that runs along below its upper edge)
    sheet(b, TN, 2 * TM, function (u, v) { var i = Math.round(u * TN), j = Math.round(v * 2 * TM) - TM, q = TUB[i][Math.abs(j)]; return [lerp(WELL + 0.02, FEND, u), q[0], j < 0 ? -q[1] : q[1]]; }, [0, 1, 0], function (p) {
      var h = (p[1] - PAINT_Y(p[0]) + DROP(p[0])) / 0.023, d = lerp(1, lerp(0.3, 1, ease01((Math.abs(p[2]) - 0.25) / 0.7)), ease01((p[0] - 2.68) / 0.35)); return shaded(PNT, LIGHT(p[0]) * d * (1 - 0.14 * Math.exp(-h * h)));      // (d: dark beside the switch panel's box)
    });
    sheet(b, 8, 60, function (u, v) {             // the low painted beam at their far end: its face, the edge that catches the light, its top running on forward ...
      var k = Math.round(u * 8), q = [[-0.008, -1.75], [-0.002, -1.6], [0.002, -1.505], [0.0045, -1.492], [0.01, -1.483], [0.022, -1.478], [0.055, -1.47], [0.095, -1.456], [0.16, -1.43]][k], x = BEAM + q[0];
      return [x, q[1], (2 * v - 1) * (lowHalf(Math.max(BEAM, x), Math.max(-1.505, q[1])) + 0.012)];
    }, [-0.7, 0.7, 0], function (p, u) { return shaded(PNT, [0.3, 0.33, 0.38, 0.56, 0.56, 0.36, 0.25, 0.2, 0.16][Math.round(u * 8)]); });
    // ... and the black bulkhead that stands on it, up to under the panel: along the walls it comes a little way back round the corner (NEAR: where it meets the grey panel there)
    var NEAR = smoothCurve([-1.47, -1.4, -1.335, -1.24, -1.08, -0.942, -0.753, -0.542, -0.36, -0.2, 0.06], [3.985, 3.945, 3.91, 3.885, 3.83, 3.785, 3.715, 3.63, 3.56, 3.5, 3.41]);
    sheet(b, 16, 72, function (u, v) {
      var y = lerp(-1.465, 0.05, u), c = 2 * v - 1, a = Math.abs(c), xm = lerp(3.98, 4.26, ease01((y + 1.465) / 0.4)), x = lerp(xm, NEAR(y), Math.pow(clamp((a - 0.62) / 0.38, 0, 1), 1.7));
      return [x, y, c * (BODY_F.half(x, Math.max(-1.42, y)) - 0.047)];
    }, [-1, 0, 0], CLOTH);
    // the mats, one each side of the switch panel's box: how far in and out they reach at x, their corners round; a smooth border with a raised lip round the ribs
    [-1, 1].forEach(function (sd) {
      var X0 = 2.669, X1 = 3.868, R = 0.105, out = smoothCurve([2.66, 2.77, 2.97, 3.19, 3.43, 3.55, 3.7, 3.87], [1.377, 1.34, 1.267, 1.178, 1.095, 1.05, 1.004, 0.945]), O = [], i;
      function at(u, v, d, h) {                      // (d: how far in from its edge, h: how high above the footwell's bottom)
        var s = 0.5 - 0.5 * Math.cos(Math.PI * u), x = lerp(X0 + d, X1 - d, s), e = Math.min(x - X0, X1 - x) - d, r = R - d, c = e < r ? r - Math.sqrt(Math.max(0, r * r - (r - e) * (r - e))) : 0, z = lerp(0.285 + d + c, out(x) - d - c, v);
        x += 0.056 * clamp((1.35 - z) / 1.05, 0, 1) * (1 - s) * (1 - s);              // (its rear edge runs a little forward toward the middle)
        return [x, tubY(x, z) + h, sd * z];
      }
      (function () {                                // the ribs, straight forward, cut off at the border
        var NX = 34, DZ = 0.0375, Q = MARK.mat, D = 0.05, G = [], k, j;
        for (k = 0; k <= NX; k++) { var l = at(k / NX, 0, D, 0.013), h = at(k / NX, 1, D, 0.013), row = []; for (j = 0; j <= 30; j++) { var zj = 0.285 + j * DZ, zz = clamp(zj, Math.abs(l[2]), Math.abs(h[2])), p = at(k / NX, (zz - Math.abs(l[2])) / Math.max(1e-6, Math.abs(h[2]) - Math.abs(l[2])), D, 0.013), e = 0.06, za = Math.abs(p[2]);
          row.push({ p: p, z: zz, n: norm3([(tubY(p[0] - e, za) - tubY(p[0] + e, za)) / (2 * e), 1, sd * (tubY(p[0], za - e) - tubY(p[0], za + e)) / (2 * e)]) }); } G.push(row); }
        for (k = 0; k < NX; k++) for (j = 0; j < 30; j++) { if (G[k + 1][j + 1].z - G[k + 1][j].z < 1e-5 && G[k][j + 1].z - G[k][j].z < 1e-5) continue;
          [[k, j], [k + 1, j], [k + 1, j + 1], [k, j], [k + 1, j + 1], [k, j + 1]].forEach(function (c) { var g = G[c[0]][c[1]]; SEATS.b.v(g.p, g.n, [1, 1, 1], [(Q[0] + 60 + 40 * (c[0] - k)) / 2048, (Q[1] + 3 + (Q[3] - 6) * (j % 3 + clamp((g.z - 0.285 - j * DZ) / DZ, 0, 1)) / 3) / 2048]); }); }
      })();
      for (i = 0; i <= 40; i++) O.push([i / 40, 1]); for (i = 1; i <= 12; i++) O.push([1, 1 - i / 12]); for (i = 1; i <= 40; i++) O.push([1 - i / 40, 0]); for (i = 1; i <= 12; i++) O.push([0, i / 12]);
      var LIPS = [[0, -0.004], [0.004, 0.009], [0.012, 0.018], [0.02, 0.0215], [0.028, 0.019], [0.036, 0.0125], [0.066, 0.011]], LC = ["#0b0c0e", "#131517", "#1f2225", "#3b4045", "#1b1e21", "#0d0e10", "#101214"].map(hex);
      sheet(b, O.length - 1, 6, function (u, v) { var o = O[Math.round(u * (O.length - 1))], l = LIPS[Math.round(v * 6)]; return at(o[0], o[1], l[0], l[1]); }, [0, 1, 0], function (p, u, v) { return LC[Math.round(v * 6)]; });
    });
    // The black box from the switch panel forward, between the two footwells
    [-1, 1].forEach(function (sd) {
      sheet(b, 16, 4, function (u, v) {
        var x = lerp(2.4, 4.34, u), t = clamp((x - 2.41) / 0.4, 0, 1), c = clamp((x - 2.55) / 1.7, 0, 1);
        return [x, lerp(-1.74, Math.min(lerp(-1.35, -0.6, t), lerp(-0.25, -0.87, c * c * (3 - 2 * c))), v), sd * 0.166];
      }, [0, 0, sd], CLOTH);
    });
    [-1, 1].forEach(function (sd) {
      // the light grey panel down each footwell's wall, from under the instrument panel's end down behind the paint: its rear edge a straight slanted line, the light
      // of the door on it; toward the front it gets darker, up to the black bulkhead. Flat, its rear edge rolled over
      // (WALLR and WALLF: how light it is along its rear and its front edge, from the top down)
      var WALLR = smoothCurve([0, 0.3, 0.6, 0.8, 1], [1.06, 1.05, 0.9, 0.7, 0.57]), WALLF = smoothCurve([0, 0.5, 0.75, 1], [0.35, 0.31, 0.34, 0.39]);
      var A = bend([[3.055, -0.12, 0], [3.1, -0.33, 0], [3.14, -0.465, 0], [3.205, -0.59, 0], [3.265, -0.7, 0], [3.355, -0.895, 0], [3.4, -1.02, 0], [3.44, -1.135, 0], [3.545, -1.39, 0]], 48), B = [], i; for (i = 0; i <= 48; i++) { var by = lerp(-0.12, -1.44, i / 48); B.push([NEAR(by) + 0.012, by, 0]); }
      sheet(b, 48, 26, function (u, v) {              // (its edge stands off the black cloth a little)
        var i = Math.round(u * 48), k = Math.round(v * 26), w = k < 2 ? 0 : Math.pow((k - 1) / 25, 1.6), p = vlerp(A[i], B[i], w), e = clamp(w * (B[i][0] - A[i][0]) / 0.03, 0, 1); return sideAt(p[0], Math.min(p[1], TFLOOR(p[0]) - 0.012 - 0.0004 * i), sd, -(k ? 0.0565 + 0.0085 * Math.sqrt(1 - (1 - e) * (1 - e)) : 0.038)).p;
      }, [-0.3, 0.2, -sd], function (p, u, v) {
        var k = Math.round(v * 26), w = k < 2 ? 0 : Math.pow((k - 1) / 25, 1.6); return shaded(PNT, k < 1 ? 0.12 : lerp(WALLR(u), WALLF(u), Math.pow(w, 0.7)) * (k < 2 ? 0.7 : 1) * (sd < 0 ? 1.15 : 1) * lerp(sd < 0 ? 0.42 : 0.7, 1, ease01((-0.5 - p[1]) / 0.32)));
      });
      // the seam where the paint ends and the black cloth starts, and the fine dark line where that panel goes in behind the paint
      var P = [], k, x, y; for (k = 0; k <= 60; k++) { x = lerp(BACK, FEND + 0.02, k / 60); y = PAINT_Y(x); P.push([x, y, sd * (lowHalf(x, y) + 0.004 - 0.012 * ease01((x - 0.68) / 0.12) * ease01((2.62 - x) / 0.5))]); }
      while (P[0][0] < FOLD(P[0][1]) - 0.02) P.shift();                    // (from the cloth's edge on: behind it is only the grey fold)
      tube(b, P, function (t) { return lerp(0.0095, 0.0032, ease01((lerp(P[0][0], P[P.length - 1][0], t) - 2.15) / 0.35)); }, hex("#22252a"), 8);
    });
    // The wall behind the seats: light grey paint, leaning back (BAY), a post in the middle, and behind each seat an opening that its backrest covers. The opening's edge is folded back, with slots in it;
    // strips of velcro hold the backrest. Out at the cabin's sides it comes forward to the edge of the black cloth (FOLD: how far forward that is at the height y), three screws in each side
    var WT = 1.665;                               // its top edge, behind the black tube
    (function () {
      var CLD = smoothCurve([-1.08, -1, -0.9, -0.8, -0.7, -0.6, -0.45, 0, 0.6, 0.74, 0.8, 1, 1.05, 1.1, 1.6], [0.0605, 0.0572, 0.055, 0.0532, 0.0519, 0.0513, 0.0508, 0.0504, 0.0507, 0.051, 0.0567, 0.0569, 0.052, 0.0509, 0.0513]),      // the black cloth's edge there: how deep in from the skin
        M = 176, C = loop(BAY.hole, M), I = [], B = [], MID = [0.87, 0.06], BOT = -1.345, SM = SEATS.more, i, LEN = 0, YS = [], DV = smoothCurve([-1.345, -1, -0.8, -0.6, -0.38, -0.1, 0.1, 0.3, 0.5, 1.1, 1.56], [0.25, 0.21, 0.185, 0.15, 0.115, 0.093, 0.093, 0.1, 0.112, 0.128, 0.13]);
      for (i = 0; i < M; i++) {                     // (I: the way into the opening at each place of its edge)
        var p = C[(i + M - 1) % M], q = C[(i + 1) % M], t = [q[0] - p[0], q[1] - p[1]], L = Math.hypot(t[0], t[1]), n = [-t[1] / L, t[0] / L]; if (n[0] * (MID[0] - C[i][0]) + n[1] * (MID[1] - C[i][1]) < 0) n = [-n[0], -n[1]]; I.push(n); LEN += L / 2;
      }
      for (i = 0; i <= 60; i++) YS.push(lerp(BOT, WT + 0.03, i / 60));
      var VZ = smoothCurve(YS, YS.map(function (y) { return BODY_F.half(BAY.x(y) + 0.02, y) - DV(y); }));       // how far out the flat part of it reaches
      function edge(k, d) { var c = C[k % M], n = I[k % M]; return [c[0] + n[0] * d, c[1] + n[1] * d]; }             // d feet into the opening from the crease round it (< 0: out on the wall)
      function wide(c) { var o = ease01((c[0] - 0.3) / 0.3); return lerp(lerp(0.04, 0.036, o), 0.058, ease01((-0.24 - c[1]) / 0.16) * o); }      // how wide the folded edge is
      function paint(p, k) { return shaded(BH, (k || 1) * lerp(0.8, 1, ease01((p[1] + 1.32) / 0.8)) * lerp(1, lerp(0.66, 0.44, ease01((Math.abs(p[2]) - 0.25) / 0.5)), ease01((p[1] - lerp(1.34, 1.18, ease01((Math.abs(p[2]) - 0.5) / 0.6))) / lerp(0.22, 0.38, ease01((Math.abs(p[2]) - 0.5) / 0.6))))); }      // (darker low down, and up under the black tube, most of all toward the corners)
      for (i = 0; i < M; i++) (function (c) {       // B: where the line from the opening's middle through its edge comes to the wall's own edge
        var d = [c[0] - MID[0], c[1] - MID[1]], t = d[0] < 0 ? -MID[0] / d[0] : 9, lo = 1, hi, m, j; if (d[1] > 0) t = Math.min(t, (WT - MID[1]) / d[1]); if (d[1] < 0) t = Math.min(t, (BOT - MID[1]) / d[1]);
        if (d[0] > 0) { hi = t; if (MID[0] + d[0] * hi > VZ(MID[1] + d[1] * hi)) { for (j = 0; j < 24; j++) { m = (lo + hi) / 2; if (MID[0] + d[0] * m < VZ(MID[1] + d[1] * m)) lo = m; else hi = m; } t = hi; } }
        B.push([MID[0] + d[0] * t, MID[1] + d[1] * t]);
      })(edge(i, -0.012));
      [[0, BOT], [0, WT], [VZ(WT), WT], [VZ(BOT), BOT]].forEach(function (q) {      // (the wall's corners are at a point of it each)
        var bi = 0, bd = 9, a = Math.atan2(q[1] - MID[1], q[0] - MID[0]); for (var k = 0; k < M; k++) { var d = Math.abs(Math.atan2(B[k][1] - MID[1], B[k][0] - MID[0]) - a); d = Math.min(d, Math.PI * 2 - d); if (d < bd) { bd = d; bi = k; } } B[bi] = q;
      });
      function crease(y, outer) { return outer ? BAY.z(y) : BAY.near(y); }
      [-1, 1].forEach(function (sd) {
        function at(z, y, up) { return [wallX(y, z) + (up || 0), y, sd * z]; }
        sheet(MT, M, 8, function (u, v) { var k = Math.round(u * M) % M, a = edge(k, -0.012), w = Math.pow(v, 1.3); return at(lerp(a[0], B[k][0], w), lerp(a[1], B[k][1], w)); }, [1, 0.2, 0], function (p) { return paint(p); });
        sheet(MT, M, 8, function (u, v) {            // the edge folded back round the opening
          var k = Math.round(u * M) % M, w = wide(C[k]), f = [0, 0.35, 0.7, 1], j = Math.round(v * 8), q = j < 4 ? [[-0.012, 0], [-0.004, 0.0012], [0.002, 0.0045], [0.0065, 0.011]][j] : j < 7 ? [lerp(0.0065, w, f[j - 3]), lerp(0.011, 0.052, f[j - 3])] : [[w + 0.002, 0.0545], [w - 0.001, 0.059]][j - 7], c = edge(k, q[0]); return at(c[0], c[1], -q[1]);
        }, [0.3, I[M / 2][1], sd * I[M / 2][0]], function (p, u, v) { return paint(p, [1, 1, 0.99, 0.97, 0.93, 0.9, 0.86, 0.6, 0.35][Math.round(v * 8)]); });
        // the slots in it: how high, on the side toward the other seat or on the outer one
        [[1.024, 0], [0.329, 0], [-0.128, 0], [0.327, 1], [-0.117, 1], [-0.497, 1]].forEach(function (h) {
          for (var k0 = 0; k0 < M; k0++) { var a = C[k0], c = C[(k0 + 1) % M]; if ((a[0] > MID[0] ? 1 : 0) === h[1] && (a[1] - h[0]) * (c[1] - h[0]) <= 0) { k0 += (h[0] - a[1]) / ((c[1] - a[1]) || 1); break; } }
          var w = wide(C[Math.floor(k0) % M]), Lf = Math.hypot(w - 0.0065, 0.041);
          function on(s, t) {                        // s feet along it, t across it (0 to 1)
            var k = k0 + s / LEN * M + M, j = Math.floor(k), f = k - j, d = lerp(0.0065, w, t) + 0.0018 * 0.041 / Lf, x = -lerp(0.011, 0.052, t) + 0.0018 * (w - 0.0065) / Lf, p = edge(j, d), q = edge(j + 1, d); return at(lerp(p[0], q[0], f), lerp(p[1], q[1], f), x);
          }
          var O = []; for (var j = 0; j <= 24; j++) { var g = j / 24 * Math.PI * 2; O.push(on((Math.sin(g) > 0 ? 1 : -1) * 0.0285 + 0.0115 * Math.sin(g), 0.5 + 0.0115 / Lf * Math.cos(g))); }
          for (j = 0; j < 24; j++) b.tri(on(0, 0.5), O[j], O[j + 1], hex("#050506"), [1, 0, 0]);
        });
        // the velcro, two strips each side of the opening (the upper inner one is a part of its own: see drawCabin)
        [[0.995, 0.585, 0, 1], [0.259, -0.1, 0], [1.06, 0.646, 1], [0.283, -0.057, 1]].forEach(function (h) {
          sticker(h[3] ? SEATS[sd < 0 ? "gripL" : "gripR"] : SM, 2, 10, function (u, v) { var y = lerp(h[0], h[1], v), z = (h[3] ? lerp(0.224, 0.237, v) : crease(y, h[2])) + (h[2] ? 0.004 + 0.087 * u : -0.003 - 0.094 * u); return { p: at(z, y, 0.0045), n: norm3([1, 0.27, 0]) }; }, moreUV("velcro"), null, function (u, v) { return 1.05 * lerp(0.86, 1, clamp(lerp(h[0], h[1], v) + 0.6, 0, 1)); });
        });
        // out to the side: a corner, forward along the cabin's side, over a soft ridge and down to the cloth's edge
        function side(x, y, d) { return [x, y, sd * (BODY_F.half(x, y) - d)]; }
        function ends(y) { var A = [wallX(y, VZ(y)), VZ(y)], xc = FOLD(y), E = [xc, BODY_F.half(xc, y) - CLD(y)], R = [xc - 0.022, Math.max(A[1] + 0.015, E[1] - lerp(0.05, 0.17, clamp((-0.45 - y) / 0.6, 0, 1)))]; return [A, R, E]; }
        sheet(MT, 120, 9, function (u, v) {
          var y = lerp(BOT, lerp(1.668, 1.642, v), u), q = ends(y), A = q[0], R = q[1], E = q[2], k = Math.round(v * 9), r2 = [R[0] + 0.006, R[1] + 0.008], p = [[A[0], A[1] - 0.014], [A[0] + 0.003, A[1] - 0.004], [A[0] + 0.012, A[1] + 0.003], vlerp2(A, R, 0.22), vlerp2(A, R, 0.55), vlerp2(A, R, 0.9), [R[0] + 0.002, R[1] + 0.002], r2, vlerp2(r2, E, 0.6), E][k]; return [p[0], y, sd * p[1]];
        }, [0.4, 0, -sd], function (p, u, v) { return paint(p, [1, 0.97, 0.94, 0.95, 0.97, 1, 1.05, 1.02, 0.96, 0.9][Math.round(v * 9)]); });
        tube(b, bend([[0, -1.08, 0], [0, 0.2, 0], [0, 1.53, 0]], 90).map(function (p) { return side(FOLD(p[1]) + 0.002, p[1], CLD(p[1]) + 0.0015); }), 0.0068, hex("#101113"), 8);      // (the cloth's edge)
        [1.034, 0.424, -0.2].forEach(function (y) { var q = ends(y), p = vlerp2(q[0], q[1], 0.84), d = [q[1][0] - q[0][0], q[1][1] - q[0][1]]; screwHead(MT, [p[0], y, sd * p[1]], norm3([d[1], 0, -sd * d[0]]), 0.0125, 0.005, hex("#c9ced3"), hex("#3a3e43")); });
      });
      // Above it, behind the tubes, it's open and dark
      sheet(b, 6, 24, function (u, v) { return [-0.608 + 0.1 * u, lerp(WT - 0.02, 1.95, u), lerp(-1, 1, v) * 1.6]; }, [-1, 0, 0], hex("#0d0e10"));

      // --- The storage: carbon walls, dark inside. In its right half is the parachute's box (the handbook says it's there, behind the right seat; there's no picture of it: plain panels)
      var X1 = BAY.back, FL = BAY.floor, DARK = hex("#0f1012"), MZ = 0.14, CT = smoothCurve([-2.05, -1.8, -1.6, -1.4, -1.2, -1, -0.8, -0.6], [1.09, 1.13, 1.185, 1.24, 1.29, 1.34, 1.395, 1.45]), CE = smoothCurve([-2.05, -1.975, -1.645, -1.345, -1.155, -1, -0.8, -0.6], [1.03, 1.045, 1.1, 1.13, 1.163, 1.2, 1.255, 1.31]);      // (its ceiling: how high in the middle, and at the side wall)
      function sideZ(x, y) { var z = 9, k, a; for (k = -4; k <= 4; k++) { a = k / 4 * Math.PI / 2; z = Math.min(z, BODY_F.half(x, y + 0.072 * Math.sin(a)) - 0.072 * Math.cos(a)); } return z; }      // (0.07 feet in from the skin, square to it)
      function clad(nx, ny, tile, fn, out, lit) {      // a wall of it: fn(a, c) = its places, every square with a whole piece of the picture
        sticker(SM, nx, ny, function (a, c) {
          var e = 0.02, u = vsub(fn(a + e, c), fn(a - e, c)), v = vsub(fn(a, c + e), fn(a, c - e)), n = norm3(cross3(u, v)); if (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0) n = [-n[0], -n[1], -n[2]]; return { p: fn(a, c), n: n };
        }, null, function () { return moreUV(tile, 16); }, lit);
      }
      function deep(x) { return lerp(1, 0.6, clamp((-0.35 - x) / 1.5, 0, 1)); }
      function wallEnd(y) { return wallX(y, 1.6) + 0.04; }
      function ceil(x, z) { var zs = sideZ(x, CE(x)); return Math.min(CE(x) + (CT(x) - CE(x)) * (1 - Math.pow(Math.min(1, Math.abs(z / zs)), 2.2)), skinTop(x, z) - 0.085); }
      clad(11, 15, "cweave", function (a, c) { var x = lerp(X1, -0.42, a), y = lerp(CE(x) + 0.01, FL, c), k = 0; for (; k < 4; k++) { x = lerp(X1, wallEnd(y), a); y = lerp(CE(x) + 0.01, FL, c); } return [x, y, -sideZ(x, y)]; }, [0, 0, 1], function (a, c) { return deep(lerp(X1, -0.3, a)) * lerp(0.75, 1, Math.sin(Math.PI * clamp(c + 0.1, 0, 1))); });
      function front(z) { var x = -0.62, k = 0; for (; k < 3; k++) x = wallX(ceil(x, z), z) - 0.066; return x; }      // (its ceiling's front end, close behind the wall)
      clad(10, 9, "pebble", function (a, c) { var z = lerp(MZ, -1.2, c), x = -1, k = 0; for (; k < 4; k++) { x = lerp(X1, front(z), a); z = lerp(MZ, -sideZ(x, CE(x)), c); } return [x, ceil(x, z), z]; }, [0, -1, 0], function (a) { return lerp(1.1, 1.45, Math.sin(Math.PI * a)); });
      sheet(b, 4, 24, function (u, v) { var z = lerp(MZ, -1.5, v), x = front(z), y = lerp(ceil(x, z) - 0.004, 1.6, u); return [wallX(y, z) - 0.064, y, z]; }, [1, 0, 0], hex("#0b0c0d"));
      clad(9, 14, "cweave", function (a, c) { var y = lerp(1.12, FL - 0.02, c); return [X1, y, lerp(MZ, -(BODY_F.half(X1, Math.min(y, 1)) - 0.05), a)]; }, [1, 0, 0], function () { return 0.6; });
      sheet(MT, 14, 10, function (u, v) { var x = lerp(X1, wallX(FL, lerp(0.2, 1.3, v)) - 0.045, u); return [x, FL, lerp(MZ, -sideZ(x, FL), v)]; }, [0, 1, 0], function (p) { return shaded(DARK, 1.3 * deep(p[0])); });
      clad(10, 17, "cweave", function (a, c) { var y = lerp(CT(lerp(X1, -0.6, a)) + 0.012, FL, c); return [lerp(X1, BAY.post(y) - 0.03, a), y, MZ]; }, [0, 0, -1], function (a) { return 0.85 * deep(lerp(X1, -0.3, a)); });
      sheet(b, 4, 24, function (u, v) { var x = lerp(-0.6, -0.8, u), z = lerp(-0.08, 1.5, v); return [x, ceil(x, z) + 0.004, z]; }, [0, -1, 0], hex("#0b0c0d"));      // (above the board there, dark)
      clad(9, 17, "cweave", function (a, c) { return [-0.74, lerp(1.4, -1.36, c), lerp(0.16, 1.62, a)]; }, [1, 0.2, 0], function (a, c) { return 0.85 - 0.25 * c; });
      sheet(b, M, 3, function (u, v) { var k = Math.round(u * M) % M, c = edge(k, wide(C[k]) + 0.001), x = wallX(c[1], c[0]) - 0.055; return [lerp(x, Math.min(x, -0.742), v), c[1], c[0]]; }, [0, -I[M / 2][1], -I[M / 2][0]], function (p, u, v) { return hex(["#15171a", "#111315", "#0e0f11", "#0a0b0c"][Math.round(v * 3)]); });

      // Behind the post, a carbon cover over the control rods (as the handbook says): its edge catches the light. High up there's a second piece over the post's corner, with a felt edge and a long slot
      // where you see the wing's rod; the slot low down, for the tail's rod, is made up
      var CV = smoothCurve([-1.2, -0.46, -0.37, -0.2, -0.02, 0.11, 0.29, 0.4, 0.6, 1.2], [-0.36, -0.39, -0.4, -0.42, -0.43, -0.42, -0.42, -0.415, -0.47, -0.63]);
      function coverZ(y) { return -((y > 0.72 ? 0.2335 : BAY.near(y)) + 0.043); }
      clad(1, 15, "cweave", function (a, c) { var y = lerp(1.25, FL, c); return [lerp(CV(y), wallX(y, 0.29) - 0.048, a), y, coverZ(y)]; }, [0, 0, -1], function () { return 0.8; });
      tube(MT, bend([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(function (k) { var y = lerp(1.2, FL, k / 12); return [CV(y), y, coverZ(y)]; }), 48), 0.0028, hex("#a8adb2"), 6);
      function lid(y, t) {                          // that second piece: t from its front edge on the post (0) round the corner to its rear edge (1)
        var r = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(y - 0.615) / 0.232, 5)), 1 / 5), z = BAY.near(y), x = wallX(y, z), P = [[0.013, -0.062], [0.018, -0.03], [0.016, 0.004], [0.004, 0.03], [-0.03, 0.053], [-0.066, 0.06], [-0.1, 0.061]], u = lerp(0.36, clamp(t, 0, 1), r) * 6, k = Math.min(5, Math.floor(u)), f = u - k, q = vlerp2(P[k], P[k + 1], f); return [x + (q[0] > 0 ? q[0] * lerp(1, 0.35, ease01((0.6 - y) / 0.08)) : q[0]), y, -(z + q[1])];
      }
      function lidY(c) { return lerp(0.846, 0.384, c); }
      sticker(SM, 12, 24, function (a, c) { var y = lidY(c), e = 0.02, n = norm3(cross3(vsub(lid(y, Math.min(1, a + e)), lid(y, Math.max(0, a - e))), vsub(lid(y - 0.004, a), lid(y + 0.004, a)))); if (n[0] - n[2] < 0) n = [-n[0], -n[1], -n[2]]; return { p: lid(y, a), n: n }; }, null, function (i, j) { var R = moreUV("cweave", 16); return [R[0] + R[2] * (i % 4) / 4, R[1] + R[3] * (j % 8) / 8, R[2] / 4, R[3] / 8]; }, function () { return 1.05; });
      sticker(SM, 2, 24, function (a, c) { var y = lidY(c), p = lid(y, a * 0.24); return { p: [p[0] + (0.005 + 0.004 * Math.sin(Math.PI * a)) * lerp(1, 0.5, ease01((0.6 - y) / 0.08)), p[1], p[2]], n: norm3([1, 0.2, a - 0.5]) }; }, moreUV("felt", 4), null, function () { return 1.1; });
      BAY.rods.forEach(function (R, k) {
        var d = norm3(vsub(R[1], R[0])), n = [0, 0, -1], o = norm3(cross3(d, n)), w = k ? 0.021 : 0.0145;
        function pill(r, dx, col, e) { var P = [], j, g; for (j = 0; j <= 24; j++) { g = j / 24 * Math.PI * 2; P.push(addScaled(addScaled(addScaled(vlerp(R[0], R[1], Math.cos(g) > 0 ? 1 - r / 0.32 : r / 0.32), d, r * Math.cos(g)), o, dx + r * Math.sin(g)), n, e)); } for (j = 0; j < 24; j++) MT.tri(vlerp(P[0], P[12], 0.5), P[j], P[j + 1], hex(col), n); }
        pill(w + 0.004, 0, "#3a3d41", 0.0022); pill(w, 0, "#050506", 0.0036); pill(w * 0.5, 0.002, "#b9b4a8", 0.005); pill(w * 0.16, -0.001, "#e6e2d8", 0.0058);
      });

      // The tank: milky plastic in a round carbon ring in the back wall, its light rim screwed on; the filler's pipe goes up from its top through a rubber ring in the ceiling, to the cap
      function mirrored(H) { return H.concat(H.slice(1, -1).reverse().map(function (p) { return [-p[0], p[1]]; })); }
      (function () {
        var MW = hex("#dfe1dc"), YL = hex("#e2d59a"), YD = hex("#d8c06a"), W = [[0, 0.126, 0.07], [0.004, 0.14, 0.082], [0.014, 0.1485, 0.0895], [0.035, 0.1525, 0.093], [0.16, 0.1525, 0.0935], [0.3, 0.1525, 0.0935], [0.44, 0.1515, 0.0925], [0.485, 0.149, 0.089], [0.512, 0.142, 0.081], [0.531, 0.127, 0.068], [0.543, 0.104, 0.052], [0.549, 0.07, 0.03]];
        // round it: every ring of points [middle, half as wide, half as deep, height], and a color by how far round and which ring
        function round(R, e, nv, col, top) {
          function P(i, j) { var q = R[i], g = j / nv * Math.PI * 2; return onBottle(q[0] + q[1] * sgnPow(Math.cos(g), 2 / e), q[3], q[2] * sgnPow(Math.sin(g), 2 / e)); }
          function V(i, j) {
            var a = vsub(P(i, j + 0.5), P(i, j - 0.5)), c = vsub(P(Math.min(R.length - 1, i + 1), j), P(Math.max(0, i - 1), j)), n = norm3(cross3(a, c)), o = vsub(P(i, j), onBottle(R[i][0], R[i][3], 0)); if (dot3(n, o) < 0) n = [-n[0], -n[1], -n[2]];
            return { p: P(i, j), n: n, c: col(j / nv, R[i][3], i) };
          }
          for (var i = 0; i < R.length - 1; i++) for (var j = 0; j < nv; j++) { var A = V(i, j), B = V(i, j + 1), C2 = V(i + 1, j + 1), D = V(i + 1, j); [A, B, C2, A, C2, D].forEach(function (v) { MT.v(v.p, v.n, v.c); }); }
          if (top) { var q = R[R.length - 1], m = onBottle(q[0], q[3] + top, 0); for (j = 0; j < nv; j++) MT.tri(m, P(R.length - 1, j), P(R.length - 1, j + 1), col(0.25, q[3], R.length - 1), [0, 1, 0]); }
        }
        // the body: the liquid up to its shoulder, the light coming through its edges
        round(W.map(function (q) { return [0.0275, q[1], q[2], q[0]]; }), 3.4, 64, function (t, h) { var e = Math.pow(Math.abs(Math.cos(t * 2 * Math.PI)), 6), c = mix3(YL, YD, 0.75 * e); return shade(mix3(c, MW, ease01((h - 0.475) / 0.03)), lerp(0.8, 1, ease01(h / 0.12))); }, 0.001);
        // the flat tube down its left side and the web along the top that carry the measured amount up to the chamber
        round([[-0.153, 0.024, 0.01, 0.012], [-0.154, 0.027, 0.0145, 0.02], [-0.155, 0.027, 0.015, 0.3], [-0.155, 0.027, 0.015, 0.57], [-0.151, 0.023, 0.014, 0.604], [-0.144, 0.014, 0.011, 0.617]], 3, 24, function (t, h) { return shade(MW, lerp(0.86, 1, h / 0.6)); }, 0.001);
        round([[-0.005, 0.16, 0.009, 0.535], [-0.005, 0.16, 0.011, 0.55], [-0.007, 0.158, 0.011, 0.605], [-0.009, 0.15, 0.008, 0.617]], 6, 32, function () { return MW; }, 0.0005);
        round([[-0.042, 0.058, 0.04, 0.538], [-0.042, 0.062, 0.05, 0.552], [-0.042, 0.062, 0.051, 0.6], [-0.042, 0.055, 0.046, 0.616], [-0.05, 0.036, 0.034, 0.624]], 3.6, 40, function (t, h) { return mix3(YL, MW, ease01((h - 0.545) / 0.03) * 0.75 + 0.2); }, 0.001);
        round([[0.117, 0.046, 0.044, 0.53], [0.117, 0.0415, 0.0415, 0.55], [0.117, 0.04, 0.04, 0.6], [0.117, 0.032, 0.032, 0.622]], 2, 32, function () { return MW; });
        [[-0.055, 0.625], [0.117, 0.622]].forEach(function (q) {      // their two caps, with fine ribs round them
          var C = hex("#eceeed"), n = 96, r = 0.0355, H = [[0, 1], [0.002, 1.02], [0.038, 1.01], [0.046, 0.97], [0.05, 0.88], [0.0515, 0.7]];
          round(H.map(function (k) { return [q[0], r * k[1], r * k[1], q[1] + k[0]]; }), 2, n, function (t, h, i) { return i < 3 ? shade(C, Math.round(t * n) % 3 ? 1 : 0.8) : C; }, 0.0006);
        });
        sticker(SM, 10, 10, function (a, c) {                     // the label, round the front of it
          var x = lerp(-0.047, 0.134, a), y = lerp(0.428, 0.121, c), t = Math.abs(x - 0.0275) / 0.1525, d = 0.0935 * Math.pow(1 - Math.pow(t, 3.4), 1 / 3.4), n = vsub(onBottle(x, y, 1), onBottle(x, y, 0)), w = vsub(onBottle(1, y, 0), onBottle(0, y, 0));
          return { p: onBottle(x, y, d + 0.0012), n: norm3(addScaled(n, w, Math.pow(t, 2.4) * (x > 0.0275 ? 0.6 : -0.6))) };
        }, moreUV("decalin", 2), null, function () { return 1.05; });
      })();
      var TK = loop(mirrored([[0, 0.905], [0.25, 0.88], [0.49, 0.83], [0.71, 0.75], [0.87, 0.67], [0.97, 0.58], [1.02, 0.49], [1.045, 0.37], [1.06, 0.16], [1.062, -0.02], [1.06, -0.16], [1.04, -0.34], [1, -0.48], [0.92, -0.56], [0.75, -0.62], [0.55, -0.68], [0.45, -0.72], [0.28, -0.77], [0, -0.82]]), 128),
        RO = loop(mirrored([[0, 1.085], [0.36, 1.08], [0.56, 1.07], [0.74, 1.02], [0.93, 0.9], [1.07, 0.74], [1.18, 0.54], [1.25, 0.26], [1.28, 0.01], [1.29, -0.23], [1.25, -0.44], [1.18, -0.67], [1.07, -0.86], [0.82, -0.99], [0.4, -1.04], [0, -1.05]]), 160),
        RI = loop(mirrored([[0, 1.03], [0.37, 1.01], [0.58, 0.94], [0.81, 0.82], [0.95, 0.68], [1.06, 0.53], [1.15, 0.33], [1.2, 0.13], [1.23, -0.08], [1.23, -0.32], [1.19, -0.51], [1.1, -0.72], [0.99, -0.85], [0.76, -0.94], [0.4, -0.98], [0, -0.99]]), 160);
      [[[0, 0.002], [0, 0.052], "#141618"], [[0, 0.052], [0.09, 0.0565], "#5d6268"], [[0.09, 0.0565], [0.92, 0.0565], "#1a1b1e"], [[0.92, 0.0565], [1, 0.052], "#3f4347"], [[1, 0.052], [1, 0.002], "#0c0d0f"]].forEach(function (q) {
        turned(MT, 1, 160, function (u, v, i, j) { var a = q[i ? 1 : 0]; j %= 160; return [X1 + a[1], lerp(RO[j][1], RI[j][1], a[0]), -lerp(RO[j][0], RI[j][0], a[0])]; }, function () { return hex(q[2]); }, 1);
      });
      (function () {                                // its rim, and the body with its picture on it
        var PR = [[X1 + 0.006, 1], [-1.8, 1], [-1.66, 0.997], [-1.59, 0.982], [-1.535, 0.95], [-1.5, 0.905], [-1.476, 0.84], [-1.46, 0.75], [-1.449, 0.62], [-1.442, 0.42], [-1.438, 0.2], [-1.437, 0.001]], N = 128, P = [], Q = [], i, j;
        PR.forEach(function (q) { P.push(TK.map(function (c) { return [q[0], 0.06 + (c[1] - 0.06) * q[1], -c[0] * q[1]]; })); });
        for (i = 0; i < PR.length; i++) { Q.push([]); for (j = 0; j < N; j++) { var c = cross3(vsub(P[Math.min(PR.length - 1, i + 1)][j], P[Math.max(0, i - 1)][j]), vsub(P[i][(j + 1) % N], P[i][(j + N - 1) % N])), n = vlen(c) < 1e-9 ? [1, 0, 0] : norm3(c); if (n[0] + 0.6 * (n[1] * (P[i][j][1] - 0.06) + n[2] * P[i][j][2]) < 0) n = [-n[0], -n[1], -n[2]]; Q[i].push(n); } }
        for (i = 0; i < PR.length - 1; i++) for (j = 0; j < N; j++) [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]].forEach(function (k) {
          var p = P[k[0]][k[1] % N], R = moreUV("tank", 2), m = Q[k[0]][k[1] % N], l = 1.16 * lerp(0.7, 1, clamp((p[0] + 1.95) / 0.35, 0, 1)) * (0.86 + 0.14 * clamp(m[0], 0, 1)) * (1 - 0.13 * ease01((Math.abs(p[2]) - 0.62) / 0.4)) * (1 - 0.1 * ease01((-0.15 - p[1]) / 0.6)) * (1 - 0.1 * ease01((0.34 - Math.abs(p[2])) / 0.3)); SM.v(p, m, [l, l, l], [R[0] + R[2] * clamp(Math.abs(p[2]) / 1.1, 0, 1), R[1] + R[3] * clamp((0.93 - p[1]) / 1.76, 0, 1)]);
        });
        sheet(b, 2, N, function (u, v) { var c = TK[Math.round(v * N) % N], k = lerp(0.98, 1.062, u), w = 0.004 * Math.sin(Math.round(v * N) * 1.1); return [X1 + 0.03, 0.06 + (c[1] - 0.06) * (k + w * u), -c[0] * (k + w * u)]; }, [1, 0, 0], hex("#b3bcc3"));
        [[0.78, 0.86], [0.25, 1.125], [-0.04, 1.135], [-0.39, 1.105], [-0.68, 0.89], [-0.8, 0.45]].forEach(function (q) {
          var c = Math.atan2(q[0] - 0.06, q[1]), bj = 0, bd = 9; TK.forEach(function (t, j) { var d = Math.abs(Math.atan2(t[1] - 0.06, t[0]) - c); if (d < bd) { bd = d; bj = j; } }); var k = 1.036, p = [X1 + 0.031, 0.06 + (TK[bj][1] - 0.06) * k, -TK[bj][0] * k];
          lathe(MT, p, [p[0] + 0.004, p[1], p[2]], [[0, 0.0235], [0.7, 0.0235], [1, 0.021], [1, 0.001]], hex("#c4cace"), 18); screwHead(MT, [p[0] + 0.003, p[1], p[2]], [1, 0, 0], 0.0125, 0.008, hex("#e2e6e9"), hex("#33373b"));
        });
      })();
      var FP2 = [[-1.665, 0.84, -0.335], [-1.685, 0.93, -0.333], [-1.712, 1.05, -0.328], [-1.735, 1.14, -0.322], [-1.758, 1.215, -0.315]], FD = norm3(vsub(FP2[4], FP2[2]));
      tube(b, bend(FP2, 16), 0.097, hex("#f1ead8"), 30, true);
      lathe(b, addScaled(FP2[3], FD, -0.045), addScaled(FP2[3], FD, 0.025), [[0.2, 0.096], [0, 0.103], [0, 0.128], [0.12, 0.142], [0.4, 0.15], [0.45, 0.162], [0.8, 0.166], [1, 0.166]], function (p, k) { return hex(k < 4 ? "#1d1e21" : "#101113"); }, 40);
      // the dark hoses that come down behind the cover to the tank's top; along the ceiling a black cable, taped to it in two places, a thin white one beside it, and in its front corner a dark plate with a bolt
      [[0.03, 0], [-0.012, 0.03]].forEach(function (q) { tube(MT, bend([[-0.68, 1.3, q[0]], [-0.9, 1.2 + q[1] * 0.6, q[0] + 0.005], [-1.12, 1.08 + q[1], q[0] + 0.01], [-1.3, 0.995 + q[1], q[0] + 0.015], [-1.46, 0.945 + q[1] * 0.6, q[0] + 0.02], [-1.62, 0.927, q[0] + 0.02], [-1.82, 0.925, q[0] + 0.01]], 34), 0.0165, hex("#1c1b20"), 12); });
      function under(L, d) { return L.map(function (q) { return [q[0], ceil(q[0], q[1]) - d, q[1]]; }); }
      (function () {
        var L = [[-0.7, -0.19], [-0.85, -0.168], [-1.018, -0.135], [-1.115, -0.119], [-1.233, -0.085], [-1.363, -0.054], [-1.503, -0.04], [-1.658, -0.04]], P = bend(under(L, 0.011).concat([[-1.79, 1.1, -0.052], [-1.85, 1.01, -0.1], [-1.87, 0.94, -0.135]]), 60); tube(b, P, 0.0105, hex("#0e0f10"), 9);
        tube(b, bend(under([[-0.9, -0.2], [-1.036, -0.189], [-1.213, -0.162], [-1.379, -0.129], [-1.534, -0.105], [-1.697, -0.085], [-1.886, -0.06]], 0.0055), 40), 0.0045, hex("#c9cbc8"), 7);
        [[[-1.258, 0.011], [-1.261, -0.157], [-1.389, 0.03], [-1.396, -0.13], -0.0665], [[-0.99, -0.055], [-0.975, -0.215], [-1.055, -0.045], [-1.04, -0.2], -0.133]].forEach(function (q) {
          sheet(b, 4, 16, function (u, v) { var x = lerp(lerp(q[0][0], q[1][0], v), lerp(q[2][0], q[3][0], v), u), z = lerp(lerp(q[0][1], q[1][1], v), lerp(q[2][1], q[3][1], v), u); return [x, ceil(x, z) - 0.0045 - 0.0195 * Math.exp(-Math.pow((z - q[4]) / 0.022, 2)), z]; }, [0, -1, 0], hex("#17181b"));
        });
        var C = [-0.84, ceil(-0.84, -1.17) - 0.006, -1.17], n = norm3([0.15, -0.9, 0.35]); disc(b, C, n, 0.095, hex("#2a2f36"), 40);
        lathe(MT, addScaled([-0.8, C[1] + 0.004, -1.165], n, 0), addScaled([-0.8, C[1] + 0.004, -1.165], n, 0.012), [[0, 0.036], [0.8, 0.036], [1, 0.032], [1, 0.001]], hex("#54585c"), 24); hexNut(MT, addScaled([-0.8, C[1] + 0.004, -1.165], n, 0.011), n, 0.021, 0.02, hex("#a39367"), 0.3); lathe(MT, addScaled([-0.8, C[1] + 0.004, -1.165], n, 0.03), addScaled([-0.8, C[1] + 0.004, -1.165], n, 0.052), [[0, 0.0115], [0.85, 0.0115], [1, 0.009], [1, 0.001]], hex("#8d8468"), 14);
      })();
      // two labels on its side wall
      sticker(SM, 5, 2, function (a, c) { var x = lerp(-1.323, -1.04, a), y = lerp(-0.12, -0.212, c); return { p: [x, y, -(sideZ(x, y) - 0.004)], n: [0, 0, 1] }; }, moreUV("qr"), null, function () { return 0.95; });
      sticker(SM, 3, 1, function (a, c) { var x = lerp(-1.49, -1.34, a), y = lerp(0.034, -0.02, c); return { p: [x, y, -(sideZ(x, y) - 0.004)], n: [0, 0, 1] }; }, moreUV("tag"), null, function () { return 0.75; });
      // the fuel line with its pump, from the tank's foot along the floor
      var HO = hosePath(), RUB = hex("#1b1c1e"), PU = [[-1.08, -1.092, -0.64], [-0.82, -1.092, -0.61]];
      tube(b, bend(HO.slice(0, 7), 44).filter(function (p) { return p[0] < -1.06; }), 0.0235, RUB, 12); tube(b, bend(HO.slice(6), 40).filter(function (p) { return p[0] > -0.84; }), 0.0235, RUB, 12);
      lathe(MT, PU[0], PU[1], [[0, 0.001], [0, 0.02], [0.08, 0.052], [0.12, 0.058], [0.88, 0.058], [0.92, 0.052], [1, 0.02], [1, 0.001]], function (p, k) { return k > 2 && k < 5 ? hex("#c9a24a") : MET; });
      [0.25, 0.75].forEach(function (t) { var p = vlerp(PU[0], PU[1], t); lathe(b, [p[0] - 0.012, p[1], p[2] - 0.0015], [p[0] + 0.012, p[1], p[2] + 0.0015], [[0, 0.058], [0, 0.0635], [1, 0.0635], [1, 0.058]], hex("#1a1b1d"), 26); b.box(p[0], FL + 0.012, p[2], 0.05, 0.024, 0.15, hex("#1a1b1d")); });      // (two clamps hold it on the floor)
      [[HO[1], [-1.37, -0.64, -0.727]], [[-1.13, -1.098, -0.648], [-1.1, -1.096, -0.643]], [[-0.8, -1.098, -0.607], [-0.77, -1.104, -0.604]]].forEach(function (q) { lathe(MT, q[0], q[1], [[0, 0.0235], [0, 0.032], [0.5, 0.0335], [1, 0.032], [1, 0.0235]], MET, 22); });      // hose clamps
      lathe(b, [-0.285, FL - 0.004, -0.525], [-0.285, FL + 0.022, -0.525], [[0, 0.06], [0.5, 0.06], [0.9, 0.05], [1, 0.04], [1, 0.001]], hex("#101113"), 24);      // (a rubber ring where it goes down through the floor)
    })();
    // Along the middle of the floor. The switch panel's mount, and the carbon plate at its foot
    (function () {                                // its box: black, three small screws along each edge
      function at(t, d, z) { return P3.point(P3.CONS, 1000 + z / P3.CONS.s, lerp(1220, 2199, t), -d / P3.CONS.s); }      // t down its length, d feet behind its face
      var n = [Math.sin(30.5 * D2R), -Math.cos(30.5 * D2R), 0], I = hex("#131517");
      [-1, 1].forEach(function (sd) {
        sheet(b, 8, 1, function (u, v) { return at(u, lerp(0.07, 0.31, v), sd * 0.1842); }, [0, 0, sd], hex("#1b1e22"));
        [0.115, 0.49, 0.86].forEach(function (t) { screwHead(MT, at(t, 0.035, sd * 0.1852), [0, 0, sd], 0.0092, 0.008, hex("#8d939a"), hex("#23272b")); });
      });
      b.quad(at(1, 0.06, -0.183), at(1, 0.06, 0.183), at(1, 0.31, 0.183), at(1, 0.31, -0.183), [-n[0], n[1], 0], I);
      b.quad(at(0, 0.31, -0.183), at(0, 0.31, 0.183), at(1, 0.31, 0.183), at(1, 0.31, -0.183), [1, -0.5, 0], I);
    })();
    lay(SEATS.b, roundPoly([[2.39, -0.262], [2.39, 0.25], [2.115, 0.268], [2.11, -0.28]], 0.05), HUMP, 0.012, "foot", [2.4, 2.08, -0.29, 0.28]);
    [[2.154, -0.24], [2.171, 0.248]].forEach(function (q) { screwHead(MT, [q[0], HUMP + 0.012, q[1]], [0, 1, 0], 0.0165, 0.009, hex("#2b2f33"), hex("#08090a")); });
    // The throttle and the choke, one behind the other on a black mount (from the photo of the switch panel's foot, and
    // pictures of the type): the small silver choke lever in front, forward = off, back = on; behind it the throttle, a
    // silver arm on a black wheel with a silver rim, its grip a black barrel to each side
    var QZ = -0.03, DISC = [[0, 0.001], [0, 0.82], [0, 0.9], [0.22, 1], [0.78, 1], [1, 0.9], [1, 0.82], [1, 0.001]], RIM = function (p, k) { return k > 1 && k < 6 ? MET : BLK; };
    function wheelZ(dst, x, y, z0, z1, R) { lathe(dst, [x, y, z0], [x, y, z1], DISC.map(function (q) { return [q[0], q[1] * R]; }), RIM, 40); }
    b.box(1.97, HUMP + 0.055, QZ - 0.026, 0.48, 0.11, 0.108, BLK); b.box(1.97, HUMP + 0.006, QZ - 0.026, 0.5, 0.012, 0.15, BLK);
    [[2.18, 0.062], [1.76, 0.062], [2.18, -0.062], [1.76, -0.062]].forEach(function (q) { ellipsoid(MT, [q[0], HUMP + 0.013, QZ - 0.026 + q[1]], 0.0085, 0.005, 0.0085, hex("#50565c")); });
    [[-0.0425, -0.0355], [0.0355, 0.0425]].forEach(function (q) { lathe(MT, [CHOKE.p[0], CHOKE.p[1], CHOKE.z + q[0]], [CHOKE.p[0], CHOKE.p[1], CHOKE.z + q[1]], [[0, 0.001], [0, 0.029], [1, 0.029], [1, 0.001]], hex("#8b9197"), 32); });                    // (the washers beside the choke's foot)
    lathe(MT, [THR.p[0], THR.p[1], THR.z - 0.013], [THR.p[0], THR.p[1], THR.z + 0.013], DISC.map(function (q) { return [q[0], q[1] * 0.108]; }), function (p, k) { return k > 1 && k < 6 ? hex("#3b4147") : BLK; }, 48);
    lathe(MT, [THR.p[0], THR.p[1], THR.z + 0.012], [THR.p[0], THR.p[1], THR.z + 0.072], [[0, 0.02], [0.14, 0.02], [0.18, 0.027], [0.72, 0.0285], [0.88, 0.0255], [0.96, 0.018], [1, 0.007], [1, 0.001]], BLK, 30);       // the black knob that holds it where you leave it
    (function () {                                // the choke: a clamp round its foot, a slim arm, a small block for a head
      var P = [CHOKE.p[0], CHOKE.p[1], CHOKE.z], T = CHOKE.t, d = [T[0] - P[0], T[1] - P[1], T[2] - P[2]].map(function (c) { return c / CHOKE.L; }), at = function (k) { return addScaled(P, d, k); }, SV = hex("#bcc2c6"), SD = hex("#7f858b"), LT0 = hex("#c6cbcf");
      function block(a, c, w, h, col, w2, off) {                                                              // a block with its long edges broken
        var e = 0.004, s = [0, 0, 1], t = norm3(cross3(d, s)), O = [[1, 1], [1, -1], [-1, -1], [-1, 1]], R = [], i, j, k;
        function ring(q, m, ww) { var o = []; O.forEach(function (z, n) { var X = (off || 0) + z[0] * ((ww || w) / 2 - m), Y = z[1] * (h / 2 - m), A = [X - z[0] * e, Y], B = [X, Y - z[1] * e]; (n % 2 ? [B, A] : [A, B]).forEach(function (p) { o.push([0, 1, 2].map(function (c) { return q[c] + s[c] * p[0] + t[c] * p[1]; })); }); }); return o; }
        R = [ring(at(a), e), ring(at(a + e), 0), ring(at(c - e), 0, w2), ring(at(c), e, w2)];
        for (k = 0; k < 3; k++) for (i = 0; i < 8; i++) { j = (i + 1) % 8; var n = norm3(cross3(vsub(R[k + 1][i], R[k][i]), vsub(R[k][j], R[k][i]))), q = vlerp(R[k][i], R[k + 1][j], 0.5), m = at((a + c) / 2); if (n[0] * (q[0] - m[0]) + n[1] * (q[1] - m[1]) + n[2] * (q[2] - m[2]) < 0) n = [-n[0], -n[1], -n[2]]; LC.quad(R[k][i], R[k + 1][i], R[k + 1][j], R[k][j], n, col); }
        [[R[0], -1], [R[3], 1]].forEach(function (z) { for (i = 1; i < 7; i++) LC.tri(z[0][0], z[0][i], z[0][i + 1], col, [d[0] * z[1], d[1] * z[1], d[2] * z[1]]); });
      }
      block(-0.03, 0.062, 0.07, 0.05, SV); block(-0.047, -0.026, 0.036, 0.044, SV, 0.036, 0.0165); block(0.055, CHOKE.L - 0.016, 0.034, 0.026, SV, 0.021); block(CHOKE.L - 0.02, CHOKE.L + 0.014, 0.0455, 0.03, LT0);
      [-1, 1].forEach(function (s) { ellipsoid(LC, [P[0], P[1], P[2] + s * 0.036], 0.012, 0.012, 0.004, SD); });
    })();
    // the slotted bar behind its foot, between two black cheeks
    (function () {
      var z = CHOKE.z + 0.0165, SV = hex("#aeb4b9"), y = HUMP + 0.128;
      b.box(2.045, HUMP + 0.114, z, 0.19, 0.028, 0.0355, SV); [[-0.0285, 0.0205], [0.0285, 0.0205]].forEach(function (q) { b.box(2.03, HUMP + 0.112, z + q[0], 0.25, 0.034, q[1], hex("#1b1d20")); });
      [[0.0105, hex("#8d9398"), 0.0004], [0.0075, hex("#6d7379"), 0.0008]].forEach(function (q) { b.box(2.02, y + q[2] / 2, z, 0.13, q[2], q[0], q[1]); disc(b, [2.085, y + q[2], z], [0, 1, 0], q[0] / 2, q[1]); });
    })();
    (function () {
      var A = [THR.p[0], THR.p[1], THR.z], T = [THR.t[0], THR.t[1], THR.z], H = [0.43, 0.6, 0.75], HR = [0.021, 0.0165, 0.0125], AL = hex("#b4b9bd");
      bar(LT, A, T, 0.034, 0.088, AL, [0, 1, 0], 0.03, 0.036);
      lathe(LT, [A[0], A[1], A[2] - 0.0205], [A[0], A[1], A[2] + 0.0205], [[0, 0.001], [0, 0.043], [0.08, 0.0465], [0.92, 0.0465], [1, 0.043], [1, 0.001]], AL, 40);
      [-1, 1].forEach(function (s) {
        H.forEach(function (f, i) { var q = vlerp(A, T, f), z = A[2] + s * (lerp(0.017, 0.015, f) + 0.0005); disc(LT, [q[0], q[1], z], [0, 0, s], HR[i] * 1.14, hex("#d4d8db")); disc(LT, [q[0], q[1], z + s * 0.0005], [0, 0, s], HR[i], hex("#17191c")); });    // (the round holes through it)
        lathe(LT, [A[0], A[1], A[2] + s * 0.02], [A[0], A[1], A[2] + s * 0.0245], [[0, 0.016], [0.6, 0.016], [1, 0.012], [1, 0.001]], hex("#8b9197"), 6);
      });
      lathe(LT, [T[0], T[1], A[2] - 0.017], [T[0], T[1], A[2] + 0.017], [[0, 0.001], [0, 0.03], [0.5, 0.033], [1, 0.03], [1, 0.001]], MET);
      [-1, 1].forEach(function (s) {
        lathe(LT, [T[0], T[1], A[2] + s * 0.016], [T[0], T[1], A[2] + s * 0.125], [[0, 0.001], [0, 0.026], [0.15, 0.032], [0.55, 0.035], [0.9, 0.031], [0.98, 0.024], [1, 0.012], [1, 0.001]], BLK);
        ellipsoid(LT, [T[0], T[1], A[2] + s * 0.125], 0.009, 0.009, 0.004, MET);
      });
    })();
    b.box(1.885, HUMP + 0.05, THR.z, 0.035, 0.1, 0.07, BLK); lathe(MT, [1.87, HUMP + 0.07, THR.z], [1.835, HUMP + 0.125, THR.z], [[0, 0.0085], [0.7, 0.0085], [0.72, 0.0135], [1, 0.0135], [1, 0.001]], hex("#6f767d"), 6);   // the idle stop and its bolt
    [-0.115, 0.115].forEach(function (d) {                              // the label strips along its feet, read from the left seat
      sticker(SEATS.b, 4, 1, function (u, v) { return { p: [lerp(2.102, 1.668, u), HUMP + 0.004, QZ + d + lerp(0.0225, -0.0225, v)], n: [0, 1, 0] }; }, markUV("quad"));      // (behind the carbon plate)
    });
    // The fuel valve, left of them: a small lever in a red sleeve on a silver stem. Forward = open, turned right = closed. Its label is behind it
    lathe(MT, [1.9, HUMP, -0.235], [1.9, HUMP + 0.026, -0.235], [[0, 0.036], [0.9, 0.036], [1, 0.03], [1, 0.001]], MET, 6);
    lathe(MT, [1.9, HUMP + 0.02, -0.235], [1.9, HUMP + 0.075, -0.235], [[0, 0.019], [0.85, 0.019], [1, 0.014], [1, 0.001]], MET);
    ellipsoid(LV, [1.9, -1.122, -0.235], 0.02, 0.014, 0.02, MET);
    bar(LV, [1.885, -1.122, -0.235], [1.95, -1.119, -0.235], 0.022, 0.012, MET);
    lathe(LV, [1.922, -1.121, -0.235], [2.043, -1.1135, -0.235], [[0, 0.001], [0, 0.017], [0.06, 0.02], [0.3, 0.0215], [0.8, 0.0155], [0.94, 0.0115], [1, 0.006], [1, 0.001]], hex("#d3202b"));
    lay(SEATS.b, roundPoly([[1.85, -0.305], [1.85, -0.165], [1.71, -0.165], [1.71, -0.305]], 0.02), HUMP, 0.003, "fuel", [1.85, 1.71, -0.305, -0.165]);
    // The pitch trim switch, behind the throttle: a green rocker in a small black plate
    lay(SEATS.b, roundPoly([[1.675, QZ - 0.075], [1.675, QZ + 0.075], [1.525, QZ + 0.075], [1.525, QZ - 0.075]], 0.016), HUMP, 0.01, "trimk", [1.675, 1.525, QZ - 0.075, QZ + 0.075]);
    b.box(1.6, HUMP + 0.014, QZ, 0.074, 0.012, 0.05, BLK);
    (function () {
      var G = hex("#1fc35a"), T = LEV.trim.b, w = 0.019, P = [[-0.031, 0], [-0.031, 0.03], [0, 0.018], [0.031, 0.03], [0.031, 0]].map(function (q) { return [1.6 + q[0], HUMP + 0.016 + q[1]]; });
      for (var i = 0; i < 4; i++) { var a = P[i], c = P[i + 1], n = norm3([a[1] - c[1], c[0] - a[0], 0]); T.quad([a[0], a[1], QZ - w], [c[0], c[1], QZ - w], [c[0], c[1], QZ + w], [a[0], a[1], QZ + w], n, i === 1 ? G : i === 2 ? hex("#2ad56a") : hex("#148a3e")); }
      [-1, 1].forEach(function (s) { [[0, 1, 2], [0, 2, 4], [2, 3, 4]].forEach(function (k) { T.tri([P[k[0]][0], P[k[0]][1], QZ + s * w], [P[k[1]][0], P[k[1]][1], QZ + s * w], [P[k[2]][0], P[k[2]][1], QZ + s * w], hex("#17a04a"), [0, 0, s]); }); });
    })();
    // The wheel brake lever on its carbon plate, between the seats (from the user's photo through the right door and a close-up of the type): two silver side
    // plates, hooked at the back, joined by a bridge that the silver pull pin goes down through, with a black grip to each side at the front end.
    // Pull it up to brake; the pin holds it there for parking. Under it the brake fluid's flat black box
    lay(SEATS.b, roundPoly([[1.52, -0.135], [1.525, 0.02], [1.475, 0.125], [0.9, 0.16], [0.9, -0.17]], 0.045), HUMP, 0.012, "bplate", [1.53, 0.9, -0.17, 0.16]);
    (function () {
      var Y = HUMP + 0.012, ZC = -0.02;
      [[0.935, -0.125], [0.935, 0.118], [1.436, 0.108], [1.47, -0.112]].forEach(function (q) { screwHead(MT, [q[0], Y, q[1]], [0, 1, 0], 0.0145, 0.008, hex("#c9ced3"), hex("#33373b")); });
      b.quad([0.94, Y + 0.0012, -0.05], [1.07, Y + 0.0012, -0.05], [1.07, Y + 0.0012, 0.012], [0.94, Y + 0.0012, 0.012], [0, 1, 0], hex("#030303"));        // the slot its back end goes down through
      // the brake fluid's box, its lid with the letters pressed into it, and a screw
      b.box(1.265, Y + 0.02, 0.008, 0.268, 0.04, 0.103, hex("#141517"));
      cutOut(b, roundPoly([[1.125, -0.0495], [1.405, -0.0495], [1.405, 0.0655], [1.125, 0.0655]], 0.012), [1.265, 0.008], Y + 0.034, Y + 0.0752, 0.012, function (a, c, d) { return [a, d, c]; }, hex("#25272a"), hex("#303337"));
      sticker(SEATS.marks, 1, 1, function (u, v) { return { p: [lerp(1.39, 1.14, u), Y + 0.0795, lerp(0.052, -0.036, v)], n: [0, 1, 0] }; }, markUV("fluid"));
      ellipsoid(MT, [1.372, Y + 0.0765, 0.036], 0.0115, 0.005, 0.0115, hex("#5b6167"));
      // the silver eye that holds it at the back, on a black bolt, and the little push rod beside it
      lathe(MT, [1.166, Y + 0.074, 0.03], [1.166, Y + 0.086, 0.03], [[0, 0.001], [0, 0.034], [0.8, 0.034], [1, 0.03], [1, 0.0165], [0.7, 0.0165]], MET, 26); b.box(1.105, Y + 0.08, 0.026, 0.09, 0.011, 0.04, MET);
      disc(MT, [1.166, Y + 0.0845, 0.03], [0, 1, 0], 0.0165, hex("#101113")); lathe(MT, [1.088, Y, 0.004], [1.088, Y + 0.075, 0.004], [[0, 0.0095], [0.3, 0.0095], [0.32, 0.0055], [0.75, 0.0055], [0.78, 0.0095], [1, 0.0095]], MET, 12);
      // the lever: its two plates, in the side view (upper edge, lower edge)
      var U = bend([[1.011, -1.158, 0], [1.012, -1.1, 0], [1.027, -1.04, 0], [1.06, -1.0, 0], [1.109, -0.987, 0], [1.165, -1.001, 0], [1.222, -1.02, 0], [1.29, -0.991, 0], [1.362, -0.96, 0], [1.4, -0.957, 0]], 54),
        D = bend([[1.036, -1.166, 0], [1.054, -1.152, 0], [1.069, -1.128, 0], [1.088, -1.111, 0], [1.114, -1.101, 0], [1.152, -1.096, 0], [1.2, -1.086, 0], [1.29, -1.057, 0], [1.38, -1.029, 0], [1.422, -1.0, 0]], 54);
      [-1, 1].forEach(function (s) {
        var zo = ZC + s * 0.036, zi = ZC + s * 0.026;
        sheet(LB, 54, 3, function (u, v) { var p = vlerp(U[Math.round(u * 54)], D[Math.round(u * 54)], v); return [p[0], p[1], zo]; }, [0, 0, s], hex("#c9ced2"));
        sheet(LB, 54, 1, function (u, v) { var p = vlerp(U[Math.round(u * 54)], D[Math.round(u * 54)], v); return [p[0], p[1], zi]; }, [0, 0, -s], hex("#8d949a"));
        [[U, [0, 1, 0]], [D, [0, -1, 0]]].forEach(function (q) { sheet(LB, 54, 1, function (u, v) { var p = q[0][Math.round(u * 54)]; return [p[0], p[1], lerp(zi, zo, v)]; }, q[1], hex("#dfe3e6")); });
        LB.quad([U[0][0], U[0][1], zi], [U[0][0], U[0][1], zo], [D[0][0], D[0][1], zo], [D[0][0], D[0][1], zi], [-0.3, -1, 0], MET);
        [[1.045, -1.13], [1.06, -1.06], [1.118, -1.034], [1.172, -1.046]].forEach(function (q) { screwHead(LB, [q[0], q[1], zo], [0, 0, s], 0.0135, 0.007, hex("#dfe3e7"), hex("#2f3337")); });
      });
      sheet(LB, 12, 1, function (u, v) { var p = U[Math.round(lerp(22, 35, u))]; return [p[0], p[1] - 0.004, lerp(ZC - 0.026, ZC + 0.026, v)]; }, [0, 1, 0], hex("#d5d9dc"));                       // the bridge
      lathe(LB, [1.165, -1.004, ZC], [1.165, -0.94, ZC], [[0, 0.0135], [0.62, 0.0135], [0.7, 0.02], [0.76, 0.031], [0.86, 0.0335], [0.95, 0.03], [1, 0.02], [1, 0.001]], hex("#dfe3e7"), 26);          // the pull pin
      lathe(LB, [1.402, -0.982, ZC - 0.04], [1.402, -0.982, ZC + 0.04], [[0, 0.001], [0, 0.024], [1, 0.024], [1, 0.001]], MET, 20);
      [-1, 1].forEach(function (s) {
        lathe(LB, [1.402, -0.982, ZC + s * 0.036], [1.402, -0.982, ZC + s * 0.152], [[0, 0.001], [0, 0.027], [0.12, 0.033], [0.55, 0.0345], [0.9, 0.032], [0.97, 0.026], [1, 0.014], [1, 0.001]], BLK, 28);
        ellipsoid(LB, [1.402, -0.982, ZC + s * 0.151], 0.0095, 0.0095, 0.005, MET);
      });
    })();
    // Control sticks (their shape worked out from five of the user's photos). A flat square foot of black leather on the floor, held down along its outer edge
    // by two chrome screws, and two black bolts in the floor beside it. On that the boot, sewn from four panels: two low folds, a sack that hangs over them, and
    // a neck that closes round the tube in a collar with a press stud, with an opening in the seam under it. The tube is glossy black and straight, leaning back
    // 26 degrees up to the grip, where it bends. The grip: thick black leather, a ring at each end, and on top a flat grey metal cap with a bolt in the middle
    function sheen(own, L) {                       // a color for round things: its own, and for each light [its color, the way it faces, how narrow it is]
      var A = hex(own), K = L.map(function (q) { return [hex(q[0]), norm3(q[1]), q[2]]; }), f = function (n) { return K.reduce(function (c, q) { return mix3(c, q[0], Math.pow(Math.max(0, dot3(n, q[1])), q[2])); }, A); };
      f.n = true; return f;
    }
    function grained(T, to, uv) {                  // leather: every triangle of T gets its place in the picture of its grain (uv(p, the triangle's normal, its first corner))
      for (var i = 0, D = T.d; i < D.length; i += 33) {
        var P = [0, 11, 22].map(function (k) { return [D[i + k], D[i + k + 1], D[i + k + 2]]; }), n = cross3(vsub(P[1], P[0]), vsub(P[2], P[0]));
        P.forEach(function (p, k) { var q = uv(p, n, P[0]); D[i + k * 11 + 9] = q[0]; D[i + k * 11 + 10] = q[1]; });
      }
      to.d = to.d.concat(T.d);
    }
    function boxed(p, n) { var x = Math.abs(n[0]), y = Math.abs(n[1]), z = Math.abs(n[2]), K = 1 / 0.12; return y > x && y > z ? [p[0] * K, p[2] * K] : x > z ? [p[2] * K, -p[1] * K] : [p[0] * K, -p[1] * K]; }
    [-1, 1].forEach(function (sd) {
      var z = sd * 0.82, HB = 0.36, TR = 0.037, BE = [1.862, -0.497, z], LD = [Math.sin(25.6 * D2R), -Math.cos(25.6 * D2R), 0], GD = [Math.sin(3.5 * D2R), Math.cos(3.5 * D2R), 0], BO = LEV.boots.b, LS = LEV[sd < 0 ? "stickL" : "stickR"].b, LT = new Builder(), GR = new Builder(),
        US = [0, 0.04, 0.09, 0.15, 0.2, 0.25, 0.285, 0.325, 0.365, 0.4, 0.435, 0.46, 0.5, 0.55, 0.61, 0.67, 0.74, 0.81, 0.88, 0.94, 1],       // from the foot's edge in over the two folds, in under the sack, out and up to the collar:
        RX = smoothCurve(US, [0.28, 0.2795, 0.258, 0.225, 0.206, 0.196, 0.188, 0.177, 0.166, 0.15, 0.12, 0.108, 0.117, 0.128, 0.1325, 0.131, 0.1215, 0.1065, 0.09, 0.071, 0.0545]),      // half as long,
        RZ = smoothCurve(US, [0.245, 0.2445, 0.21, 0.168, 0.14, 0.13, 0.122, 0.112, 0.103, 0.095, 0.092, 0.096, 0.114, 0.127, 0.1325, 0.131, 0.1215, 0.1065, 0.09, 0.071, 0.0545]),      // half as wide,
        SQ = smoothCurve(US, [15, 14, 11, 8, 6, 5.5, 5, 4.6, 4.2, 3.6, 3, 2.7, 2.5, 2.4, 2.3, 2.2, 2.1, 2, 2, 2, 2]),                                                                          // how square,
        BH = smoothCurve(US, [0.003, 0.0135, 0.0125, 0.0115, 0.0125, 0.026, 0.038, 0.036, 0.048, 0.057, 0.056, 0.064, 0.079, 0.097, 0.121, 0.152, 0.192, 0.236, 0.28, 0.32, HB]),             // how high
        ROW = [0, 0.02, 0.04, 0.07, 0.1, 0.14, 0.17, 0.2, 0.225, 0.25, 0.268, 0.285, 0.305, 0.325, 0.345, 0.365, 0.383, 0.4, 0.418, 0.435, 0.448, 0.46, 0.48, 0.5, 0.525, 0.55, 0.58, 0.61, 0.64, 0.67, 0.71, 0.75, 0.79, 0.83, 0.87, 0.91, 0.955, 1];
      function down(d) { return addScaled(BE, LD, d); }                          // a point on the tube, d down from the bend
      function tubeX(y) { return BE[0] + (BE[1] - y) * Math.tan(25.6 * D2R); }
      function boot(u, a) {                        // a point of the leather, u of the way up from the foot's edge, on the side a (0 = in front, a quarter = outboard)
        var c = Math.cos(a), q = Math.sin(a), n = SQ(u), k = Math.pow(Math.pow(Math.abs(c), n) + Math.pow(Math.abs(q), n), -1 / n), h = BH(u), t = h / HB, m = Math.sin(Math.PI * clamp((u - 0.44) / 0.56, 0, 1)), A = a * sd, e = 1 - ease01((u - 0.05) / 0.12), w2 = ease01((u - 0.2) / 0.06) * (1 - ease01((u - 0.4) / 0.06)),
          f = 1 + m * (0.035 * Math.sin(A * 3 + 0.8 + u * 5) + 0.022 * Math.sin(A * 5 - 1 + u * 9) + 0.01 * Math.sin(A * 9 + u * 14)) + 0.045 * ease01((u - 0.7) / 0.18) * (1 - ease01((u - 0.95) / 0.05)) * Math.sin(A * 12 + 0.6) + w2 * 0.018 * Math.sin(A * 7 + u * 26),
          x = lerp(1.935, tubeX(DECK + HB), Math.pow(t, 1.75)) + RX(u) * k * f * c, w = lerp(0.705, 0.82, Math.pow(t, 0.82)) + RZ(u) * k * f * q;
        w -= 0.03 * e; if (c > 0) x += e * Math.pow(c * k, 4) * (0.032 + (q < 0 ? 0.014 * Math.pow(q * k, 6) : -0.024 * Math.pow(q * k, 5))); if (q < 0) w += 0.045 * e * Math.pow(q * k, 4); if (q > 0) w -= e * Math.pow(q * k, 6) * (0.014 + 0.034 * Math.exp(-Math.pow((x - 1.93) / 0.1, 2)));      // (its outer edge is drawn in a little where the two screws are)
        return [x, shelfY(x, w) + h + m * 0.007 * Math.sin(A * 2 + 2.2) + w2 * 0.006 * Math.sin(A * 4 + 1), sd * w];
      }
      var SGN = 1, tst;
      function up(u, a, d) { var e = 0.008, U = vsub(boot(Math.min(1, u + e), a), boot(Math.max(0, u - e), a)), A = vsub(boot(u, a + 0.03), boot(u, a - 0.03)), n = norm3(cross3(U, A)); return addScaled(boot(u, a), n, SGN * d); }      // off the leather by d
      tst = up(0.62, Math.PI / 2, 0.01); if ((tst[2] - boot(0.62, Math.PI / 2)[2]) * sd < 0) SGN = -1;
      var LA = hex("#2a2d31"), LB = hex("#4a4f55");
      sheet(LT, ROW.length - 1, 64, function (u, v) { return boot(ROW[Math.round(u * (ROW.length - 1))], (v - 0.25) * Math.PI * 2); }, [0, 0.1, sd], function (p, r, v) {
        var u = ROW[Math.round(r * (ROW.length - 1))], a = (v - 0.25) * Math.PI * 2, foot = 1 - ease01((u - 0.4) / 0.05); function g(x, w) { return Math.exp(-Math.pow((u - x) / w, 2)); }
        return shaded(mix3(LA, LB, clamp(0.3 * foot + 0.6 * g(0.03, 0.02) + 0.55 * g(0.29, 0.02) + 0.75 * g(0.395, 0.02) + 0.35 * g(0.57, 0.06) + 0.3 * ease01((u - 0.7) / 0.2), 0, 1)),
          1 - 0.35 * g(0.195, 0.025) - 0.25 * g(0.33, 0.014) - 0.75 * g(0.447, 0.022) - 0.4 * ease01((u - 0.95) / 0.05));
      });
      // the seams, turned a little on their way down as the neck is twisted: [side it's on at the collar, and under the sack], in degrees from the front toward the right.
      // Two hems with a groove between them and a row of dark stitches along each
      var OPEN = 0.838, HW = 0.0118, sides = [[38, 19], [146, 98], [-126, -168], [-46, -80]];
      sides.forEach(function (S, n) {
        var top = n ? 0.965 : OPEN - 0.012, X = [-0.0175, -0.0125, -0.008, -0.0025, 0, 0.0025, 0.008, 0.0125, 0.0175], Y = [0.0004, 0.0026, 0.0052, 0.0044, 0.0014, 0.0044, 0.0052, 0.0026, 0.0004], K = ["#24272a", "#2a2d31", "#44494f", "#3a3e43", "#0c0d0f", "#3a3e43", "#44494f", "#2a2d31", "#24272a"].map(hex), i, k;
        function on(u, d, l) { return up(u, sd * D2R * lerp(S[1], S[0], Math.pow(clamp((u - 0.4) / 0.6, 0, 1), 1.4)) + d / Math.max(0.05, RX(u)), l); }
        sheet(LT, 26, 8, function (t, v) { var q = Math.round(v * 8); return on(lerp(0.452, top, t), X[q], Y[q]); }, [Math.cos(S[0] * D2R), 0.3, Math.sin(S[0] * D2R)], function (p, t, v) { return K[Math.round(v * 8)]; });
        for (i = 0; i < 24; i++) for (k = -1; k < 2; k += 2) {
          var u0 = lerp(0.455, top, (i + 0.2) / 24), u1 = lerp(0.455, top, (i + 0.8) / 24); if (u1 < u0) continue;
          BO.quad(on(u0, k * 0.0133, 0.0036), on(u1, k * 0.0133, 0.0036), on(u1, k * 0.0109, 0.005), on(u0, k * 0.0109, 0.005), norm3(vsub(on(u0, 0, 0.02), on(u0, 0, 0))), hex("#07080a"));
        }
        if (n) return;
        // the opening under the collar: dark between two hems, round at its lower end, with a bright metal piece in it
        var U = [], P = []; for (i = 0; i <= 8; i++) U.push(lerp(0.975, OPEN + 0.03, i / 8));
        function wide(u) { return HW * Math.sqrt(1 - Math.pow(clamp((OPEN + 0.03 - u) / 0.03, 0, 1), 2)); }
        for (i = 0; i <= 5; i++) U.push(OPEN + 0.03 * (1 - Math.sin((i + 1) / 6 * Math.PI / 2)));
        U.forEach(function (u) { P.push(on(u, -wide(u) - 0.001, 0.003)); }); U.slice().reverse().forEach(function (u) { P.push(on(u, wide(u) + 0.001, 0.003)); });
        sheet(BO, U.length - 1, 2, function (t, v) { var u = U[Math.round(t * (U.length - 1))]; return on(u, (v - 0.5) * 2 * wide(u), 0.0026); }, [Math.cos(S[0] * D2R), 0.3, Math.sin(S[0] * D2R)], hex("#060708"));
        tube(LT, P, 0.0034, hex("#4a4f55"), 8);
        lathe(BO, on(0.905, -0.001, 0.0028), on(0.852, 0.0036, 0.0052), [[0, 0.001], [0.02, 0.0034], [0.3, 0.0044], [0.75, 0.004], [0.95, 0.0026], [1, 0.001]], hex("#80878e"), 12); ellipsoid(BO, on(0.856, -0.0036, 0.0044), 0.0035, 0.0035, 0.0035, hex("#d3d8dc"));
      });
      [[1.843, 0.899], [2.001, 0.896]].forEach(function (q) { screwHead(MT, [q[0], shelfY(q[0], q[1]) + 0.001, sd * q[1]], [0, 1, 0], 0.0105, 0.009, hex("#e6eaed"), hex("#2a2d31")); });
      [[1.847, 0.967], [2.006, 0.96]].forEach(function (q) { screwHead(MT, [q[0], shelfY(q[0], q[1]), sd * q[1]], [0, 1, 0], 0.0178, 0.0078, hex("#2b2f33"), hex("#040506")); });
      // the collar: a band of leather lying close round the leaning tube, its loose end over the outside, with the stud
      function band(a, r, y) { return [tubeX(y) + r * Math.cos(a), y, z + sd * r * Math.sin(a)]; }
      var YT = -0.903, AS = sd * 72 * D2R, CP = [[-0.071, 0.054], [-0.068, 0.0585], [-0.036, 0.0595], [-0.006, 0.0585], [0, 0.0555], [-0.002, 0.051], [-0.012, 0.0478], [-0.04, 0.046]], CC = ["#24272a", "#2f3337", "#373b40", "#43484d", "#565c62", "#33373b", "#151719", "#060708"];
      sheet(LT, CP.length - 1, 40, function (u, v) { var k = CP[Math.round(u * (CP.length - 1))]; return band((v - 0.25) * Math.PI * 2, k[1], YT + k[0]); }, [0, 0.1, sd], function (p, u) { return hex(CC[Math.round(u * (CP.length - 1))]); });
      sheet(LT, 4, 14, function (u, v) { var e = Math.pow(Math.abs(v * 2 - 1), 6); return band(AS + sd * 0.05 + (v - 0.5) * 1.05, 0.0632 - 0.0035 * Math.pow(Math.abs(u * 2 - 1), 4) - 0.003 * e, YT - 0.004 - u * lerp(0.066, 0.044, e) - 0.011 * e); }, [Math.cos(AS), 0, sd * Math.sin(AS)], function (p, u, v) { return hex(u < 0.1 || u > 0.9 || v < 0.04 || v > 0.96 ? "#4c5258" : "#363a3f"); });
      disc(BO, [tubeX(YT - 0.042), YT - 0.042, z], [0, 1, 0], 0.0475, hex("#050607"));
      (function () {
        var o = [Math.cos(AS), 0, sd * Math.sin(AS)], y = YT - 0.035, p = addScaled([tubeX(y), y, z], o, 0.0625);
        lathe(BO, p, addScaled(p, o, 0.013), [[0, 0.0205], [0.28, 0.0208], [0.5, 0.0188], [0.78, 0.0125], [0.97, 0.0045], [1, 0.0005]], function (q) { var n = norm3(vsub(q, p)); return mix3(mix3(hex("#33383d"), hex("#8b9299"), clamp(0.45 + 0.75 * n[1], 0, 1)), hex("#f4f7f9"), Math.pow(clamp(dot3(n, norm3([o[0] * 0.8 - 0.25, 0.62, o[2] * 0.8])), 0, 1), 22)); }, 28);
      })();
      grained(LT, BO, boxed);
      // the tube, the bright door opening on its outer side
      tube(LS, [down(-0.02), down(0.16), down(0.34), down(0.505)], TR, sheen("#121417", [["#5f656c", [-0.05, 0.216, 0.975 * sd], 3.5], ["#4a4e54", [-0.7, 0.2, -0.45 * sd], 5], ["#e6eaef", [0.553, 0.315, 0.735 * sd], 90], ["#5c6167", [0.828, 0.08, -0.555 * sd], 80]]), 40);
      // the grip: [how far up from the bend, radius]; the push-to-talk button in front, turned toward the cabin's middle, just above its lower ring
      var GP = [[-0.004, 0.034], [-0.004, 0.05], [0, 0.0585], [0.01, 0.0638], [0.024, 0.0655], [0.038, 0.0645], [0.054, 0.0615], [0.072, 0.0597], [0.09, 0.0592], [0.15, 0.0592], [0.21, 0.0592], [0.27, 0.0592], [0.326, 0.0592], [0.3325, 0.0588], [0.3365, 0.0582], [0.3405, 0.0596], [0.3455, 0.0632], [0.353, 0.0655], [0.361, 0.0655], [0.3685, 0.064], [0.374, 0.0605], [0.3755, 0.0565], [0.374, 0.053]],
        GL = sheen("#1d2024", [["#6e747b", [-0.25, 0.15, 0.96 * sd], 2], ["#464a50", [-0.35, 0.1, -0.93 * sd], 4]]), DG = hex("#0d0e10"), FR = [GD[1], -GD[0], 0];
      function onGrip(t) { return addScaled(BE, GD, t); }
      function along(p) { var d = vsub(p, BE), t = dot3(d, GD); return [t, addScaled(d, GD, -t)]; }
      lathe(GR, BE, onGrip(1), GP, function (p, k) { return k > 19 ? DG : shaded(GL(norm3(along(p)[1])), k === 13 || k === 15 ? 0.7 : k === 14 ? 0.4 : k > 15 ? 1.25 : k > 1 && k < 6 ? 1.15 : 1); }, 40);
      grained(GR, LS, function (p, n, p0) { var q = along(p), q0 = along(p0)[1], a0 = Math.atan2(q0[2], q0[0]), a = Math.atan2(q[1][2], q[1][0]) - a0; a = a0 + a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI; return [a / (2 * Math.PI) * 3, -q[0] / 0.124]; });
      var PT = [FR[0] * 0.79, FR[1] * 0.79, -sd * 0.613];                                              // (toward the middle of the cabin, where the index finger of the hand that isn't on the throttle ends)
      lathe(LS, addScaled(onGrip(0.022), PT, 0.062), addScaled(onGrip(0.022), PT, 0.081), [[0, 0.0155], [0.84, 0.0155], [0.97, 0.0148], [1, 0.0136], [0.97, 0.0122], [0.7, 0.012], [0.72, 0.0108], [0.86, 0.0092], [0.9, 0.006], [0.9, 0.0005]], function (p, k) { return hex(["#1d1f22", "#23262a", "#7b8188", "#a4aab0", "#5a6067", "#1d1f22", "#8c141a", "#a8181f", "#b51d25", "#b51d25"][k]); }, 20);
      lathe(LS, onGrip(0.374), onGrip(1.374), [[0, 0.054], [0.001, 0.0566], [0.0035, 0.0578], [0.0085, 0.0578], [0.0112, 0.0568], [0.0122, 0.0548], [0.0122, 0.0535], [0.0122, 0.0246], [0.0122, 0.0236], [0.0105, 0.0228], [0.0105, 0.0218], [0.0105, 0.0005]],
        function (p, k) { var o = along(p)[1], l = Math.pow(Math.abs(o[2]) / (vlen(o) || 1), 3); return k > 5 && k !== 8 && k !== 9 ? mix3(hex("#41474f"), hex("#828a96"), l) : hex(["#30353a", "#565d64", "#626a71", "#6d757d", "#b4bbc1", "#aeb5bc", "", "", "#8b949d", "#33393f"][k]); }, 40);      // its cap, turned from dark metal: the light lies across it in two soft wedges ...
      hexNut(LS, onGrip(0.3845), GD, 0.0142, 0.0095, hex("#4d5359"), 0.4); lathe(LS, onGrip(0.3939), onGrip(1.3939), [[0, 0.0078], [0.0004, 0.0072], [0.0004, 0.0005]], hex("#14171a"), 12);                                                                    // ... and the bolt
    });
    // Rudder pedals. The user's four photos of the panel show both pairs from four places: one shape fitted to all of them gave where its parts are. For each
    // seat a square rail from the raised floor's front edge forward over the footwell, with a row of round-headed screws; on it a dark slider: a plate down each
    // side, high in front, its rear edge slanting down and back to the axle that both pedals swing on, and a web between the two. A pedal is a thick tube that
    // leans forward, with the bar your foot is on mitred to its top, a small plate in that corner with a thin brace down to the slider, and a thin bent tube
    // welded to its side: from the axle forward and up, over at the top and pointing back. The rudder cable runs through that one: from the rail's front end in
    // at the axle, out at the top and straight back to the floor's edge, so it stays as long as it is when the pedals slide. A thin steel cable goes from the
    // slider back beside the rail to the black ball in front of the stick: pull that and the pedals come closer, or pull it a little and push them away
    var STEEL = hex("#eef1f3");
    // round metal down in the dark: its own grey, and the light on it (h: which way it faces where that's brightest, e: how narrow it is)
    function gleam(own, lit, h, e) { var A = hex(own), B = hex(lit), H = norm3(h), f = function (n) { return mix3(A, B, Math.pow(Math.max(0, dot3(n, H)), e)); }; f.n = true; return f; }
    var FBAR = gleam("#303336", "#c2bcb0", [-0.39, 0.92, 0], 26), HOOK = gleam("#262b30", "#f6f9fb", [-0.68, 0.73, 0], 9), AXLE = gleam("#2b3035", "#eef2f5", [-0.55, 0.83, 0], 12), RAIL = hex("#282d32"), PLATE = hex("#383f45"),
      SLIDE = hex("#1c2024"), SEDGE = hex("#525a62"), NUT = hex("#b3bac0"), CABLE = hex("#555d65");
    // the bent tube, from its lower end (forward and up from the slider's middle), and the slider's side plate (forward, and up from the rail's middle)
    var SPIPE = [[-0.118, -0.036], [-0.14, -0.039], [-0.163, -0.036], [-0.181, -0.022], [-0.187, -0.004], [-0.178, 0.012], [-0.16, 0.028], [-0.135, 0.048], [-0.1, 0.078], [-0.065, 0.11], [-0.03, 0.141], [0, 0.166], [0.022, 0.185], [0.04, 0.207], [0.05, 0.234], [0.044, 0.262], [0.026, 0.286], [-0.004, 0.303], [-0.04, 0.31], [-0.075, 0.3065]],
      SIDE = roundPoly([[0.24, -0.045], [0.24, 0.128], [0.2, 0.127], [-0.063, 0.082], [-0.19, -0.024], [-0.186, -0.05], [-0.158, -0.062], [-0.1, -0.052]], 0.013);
    [-1, 1].forEach(function (sd) {
      var PB = sd < 0 ? LEV.ped.b : MT, PC = sd < 0 ? LEV.pcab.b : MT, PK = sd < 0 ? LEV.pknob.b : MT, k, X = PED.x - (sd > 0 ? PED.right : 0), z = railZ(sd), rX = railY(X), KX = PED.ball, kz = z + sd * 0.072, pz = z + sd * 0.045,
        POST = gleam("#25292d", "#6b7279", sd < 0 ? [-0.87, 0.46, 0.06] : [-0.72, 0.38, -0.55], 40), BRACE = gleam("#1f2327", "#6c7379", [-0.9, 0.12, sd > 0 ? -0.42 : 0.05], 7);
      function on(x, up) { return railY(x) + (up || 0); }                                             // (up from the rail's middle)
      bar(MT, [2.47, on(2.47), z], [3.96, on(3.96), z], 0.062, 0.084, RAIL);
      for (k = 0; k < 17; k++) { var hx = (sd < 0 ? 3.65 : 3.553) + (3 + (sd > 0) - k) * 0.0835; if (hx < 2.6) continue; disc(MT, [hx, on(hx, 0.0425), z], [0.133, 0.991, 0], 0.0105, hex("#121518")); ellipsoid(MT, [hx, on(hx, 0.043), z], 0.0068, 0.005, 0.0068, hex("#a3abb2")); }      // (the round-headed screws along its top)
      b.box(2.482, DECK + 0.004, z, 0.05, 0.012, 0.2, hex("#8d949a"));                    // its foot, bolted to the floor's edge
      [-0.075, 0.075].forEach(function (d) { lathe(MT, [2.476, DECK + 0.008, z + d], [2.476, DECK + 0.02, z + d], [[0, 0.013], [0.8, 0.013], [1, 0.009], [1, 0.001]], MET, 6); });
      b.box(3.95, on(3.95, -0.012), z, 0.018, 0.03, 0.17, hex("#1a1d20"));                // the cross piece at its front end that the cables are fixed to
      // the slider: the web across its rear, slanting like the plates' rear edge, and the dark between the plates; the axle
      PB.quad([X - 0.06, on(X - 0.06, 0.0775), z - 0.032], [X - 0.06, on(X - 0.06, 0.0775), z + 0.032], [X - 0.101, on(X - 0.101, 0.043), z + 0.032], [X - 0.101, on(X - 0.101, 0.043), z - 0.032], [-0.68, 0.73, 0], hex("#2d3338"));
      PB.quad([X - 0.06, on(X - 0.06, 0.0775), z - 0.032], [X - 0.06, on(X - 0.06, 0.0775), z + 0.032], [X - 0.05, on(X - 0.05, 0.0775), z + 0.032], [X - 0.05, on(X - 0.05, 0.0775), z - 0.032], [0, 1, 0], hex("#33393f"));
      PB.quad([X - 0.095, on(X - 0.095, 0.0495), z - 0.032], [X - 0.095, on(X - 0.095, 0.0495), z + 0.032], [X + 0.24, on(X + 0.24, 0.0495), z + 0.032], [X + 0.24, on(X + 0.24, 0.0495), z - 0.032], [0, 1, 0], hex("#0b0d0f"));
      tube(PB, [[X - 0.16, rX - 0.008, z - 0.112], [X - 0.16, rX - 0.008, z + 0.112]], 0.0105, AXLE, 14);
      [-1, 1].forEach(function (s) {
        function at(x, y, d) { return [X + x, rX + y, z + s * d]; }
        function side(x, y, d) { return [X + x, on(X + x, y), z + s * d]; }
        cutOut(PB, SIDE, [0, 0.02], 0.032, 0.041, 0.0025, side, SLIDE, SEDGE);
        SIDE.forEach(function (p, i) { var q = SIDE[(i + 1) % SIDE.length]; PB.tri(side(0, 0.02, 0.032), side(p[0], p[1], 0.032), side(q[0], q[1], 0.032), hex("#14171a"), [0, 0, -s]); });
        hexNut(PB, side(-0.06, 0.058, 0.041), [0, 0, s], 0.0125, 0.009, NUT); ellipsoid(PB, side(-0.06, 0.058, 0.051), 0.0065, 0.0065, 0.005, NUT);
        [[-0.11, -0.012], [0.05, 0.03], [0.17, 0.09], [0.17, -0.012]].forEach(function (q) { ellipsoid(PB, side(q[0], q[1], 0.0415), 0.0085, 0.0085, 0.005, hex("#545c63")); });
        hexNut(PB, at(-0.16, -0.008, 0.112), [0, 0, s], 0.0165, 0.01, hex("#23272b"));
        // the post, round at its foot, and the bar your foot is on: they meet in a mitre
        var R = 0.0243, M = at(0.052, 0.439, 0.13), F0 = at(-0.1, 0.162, 0.1075), E = at(0.052, 0.445, 0.394), N = norm3(addScaled(norm3(vsub(M, F0)), norm3(vsub(E, M)), 1));
        function mitred(P, col) {                  // a tube from P to M, cut there along the plane that faces N
          var T = new Builder(), d = norm3(vsub(M, P)), D = T.d, i, j; tube(T, [P, M], R, col, 24); D = T.d;
          for (i = 0; i < D.length; i += 11) { var o = [D[i] - M[0], D[i + 1] - M[1], D[i + 2] - M[2]]; if (Math.abs(dot3(o, d)) < 1e-4) { var q = dot3(o, N) / dot3(d, N); for (j = 0; j < 3; j++) D[i + j] -= d[j] * q; } }
          PB.d = PB.d.concat(D);
        }
        mitred(F0, POST); mitred(E, FBAR);
        PB.surf(10, 20, function (u, v) { var t = Math.PI * u, a = v * Math.PI * 2; return [F0[0] + R * Math.cos(t), F0[1] + R * Math.sin(t) * Math.sin(a), F0[2] + R * Math.sin(t) * Math.cos(a)]; }, function (p) { return POST(norm3(vsub(p, F0))); });
        ellipsoid(PB, E, R * 0.96, R * 0.96, 0.006, hex("#a9a59c"));
        tube(PB, [at(-0.1, 0.16, 0.108), at(-0.158, -0.004, 0.106)], 0.0115, hex("#15181b"), 10);      // its lug, down to the axle
        (function () {                             // the small plate in the corner under the bar, pointing in, with the brace bolted to its end
          var P = [[0.112, 0.014], [0.09, 0.016], [0.062, -0.002], [0.048, -0.01], [0.0415, -0.019], [0.043, -0.031], [0.052, -0.037], [0.112, -0.035]], tilt = 0.549, m = [0.08, -0.014];
          function pl(p, x) { return at(0.052 + p[1] * tilt + x, 0.439 + p[1], p[0]); }
          [-0.005, 0.005].forEach(function (x) { P.forEach(function (p, i) { var q = P[(i + 1) % P.length]; PB.tri(pl(m, x), pl(p, x), pl(q, x), PLATE, x > 0 ? [0.88, -0.48, 0] : [-0.88, 0.48, 0]); }); });
          P.forEach(function (p, i) { var q = P[(i + 1) % P.length]; PB.quad(pl(p, -0.005), pl(q, -0.005), pl(q, 0.005), pl(p, 0.005), norm3([0, (p[1] + q[1]) / 2 - m[1], s * ((p[0] + q[0]) / 2 - m[0])]), hex("#4d555c")); });
          ellipsoid(PB, at(0.0335, 0.42, 0.051), 0.006, 0.0085, 0.0085, hex("#30353a"));
        })();
        tube(PB, [at(0.0375, 0.416, 0.051), at(0.042, 0.33, 0.0455), at(0.05, 0.086, 0.031)], 0.0078, BRACE, 12);
        // the bent tube and its weld to the post; the rudder cable in front of it and behind it, with the sleeve it goes into at the floor's edge
        tube(PB, bend(SPIPE.map(function (p) { return at(p[0], p[1], 0.083); }), 52), 0.0135, HOOK, 14);
        tube(PB, [at(-0.032, 0.142, 0.084), at(-0.085, 0.172, 0.1)], 0.0075, hex("#8a9197"), 8);
        var L = rudderCable(sd, s), d = norm3(vsub(L[1], L[0]));
        tube(sd < 0 ? LEV.prear.b : MT, L, 0.005, CABLE, 8);
        tube(sd < 0 ? LEV.pfront.b : MT, [at(-0.118, -0.036, 0.083), [PED.far, on(PED.far, -0.012), z + s * 0.075]], 0.005, hex("#1d2125"), 6);
        lathe(MT, addScaled(L[0], d, -0.012), addScaled(L[0], d, 0.105), [[0, 0.0082], [0.9, 0.0082], [1, 0.0055], [1, 0.001]], hex("#99a0a6"), 12);
      });
      // the adjuster: the thin cable beside the rail, and the black ball that pulls it
      tube(PC, [[PED.lip, DECK + 0.004, z + sd * 0.092], [X - 0.1, on(X - 0.1, 0.012), z + sd * 0.052]], 0.0048, hex("#747c83"), 8);
      lathe(PB, [X - 0.135, on(X - 0.135, 0.012), z + sd * 0.0535], [X - 0.08, on(X - 0.08, 0.012), z + sd * 0.052], [[0, 0.004], [0, 0.0066], [1, 0.0066], [1, 0.001]], hex("#4a5157"), 8);      // (its end fitting at the slider)
      b.box(2.468, DECK + 0.014, z + sd * 0.092, 0.05, 0.036, 0.036, hex("#b4bac0"));
      lathe(MT, [KX, DECK - 0.002, kz], [KX, DECK + 0.014, kz], [[0, 0.04], [0.7, 0.04], [1, 0.034], [1, 0.001]], BLK);
      lathe(PK, [KX, DECK + 0.012, kz], [KX, DECK + 0.068, kz], [[0, 0.02], [1, 0.019]], BLK);
      var BL = new Builder(), BC = [KX, DECK + 0.1, kz], BR = 0.051;
      BL.surf(26, 44, function (u, v) { var a = Math.PI * u, c = v * Math.PI * 2; return [BC[0] + BR * Math.sin(a) * Math.cos(c), BC[1] + BR * Math.cos(a), BC[2] + BR * Math.sin(a) * Math.sin(c)]; }, BLK);
      recolor(BL, function (x, y, z) { var m = ((x - BC[0]) * -0.42 + (y - BC[1]) * 0.86 + (z - BC[2]) * 0.29) / BR; return mix3(hex("#0a0b0c"), hex("#e8ecf0"), 0.16 * Math.pow(Math.max(0, m), 4) + 0.85 * Math.pow(Math.max(0, m), 60)); }); PK.d = PK.d.concat(BL.d);      // (glossy)
      tube(PK, [[KX + 0.002, DECK + 0.02, kz], [KX + 0.02, DECK - 0.14, kz]], 0.0062, STEEL, 8);                                                                  // (the cable that comes up with it)
      lay(SEATS.b, roundPoly([[KX - 0.042, pz - 0.09], [KX - 0.042, pz + 0.09], [KX - 0.132, pz + 0.09], [KX - 0.132, pz - 0.09]], 0.014), DECK, 0.005, "pedal", [KX - 0.042, KX - 0.132, pz - 0.09, pz + 0.09]);
    });
    // Seats, from the user's photos of both of them (measured along the red stripe down their middle). Smooth cream leather with a warm dark grey piece down
    // the middle and low on each side, light stitching and a red stripe (all that is in the marks picture). The back's lower part and the cushion are one
    // bucket; on top of it a wide head part, straight up against the wall, with a loose cream pad on it; black harnesses. The left head part comes out (fuel check)
    var BT = SEATS.belt;
    // a smooth sheet wearing a piece of the picture: fn(u, v) the point, u across, v down; its w = how much light falls there
    // (from the windshield and off the cabin round it, less in the folds: the sun alone leaves the backs far too dark)
    function soft(dst, nu, nv, fn, key, out) {
      var P = [], N = [], R = markUV(key), i, j;
      for (i = 0; i <= nu; i++) { P.push([]); for (j = 0; j <= nv; j++) P[i].push(fn(i / nu, j / nv)); }
      var sg = 0;                                        // which way round it was made: from its middle, the same for all of it
      function nAt(i, j) {
        var c = cross3(vsub(P[Math.min(nu, i + 1)][j].p, P[Math.max(0, i - 1)][j].p), vsub(P[i][Math.min(nv, j + 1)].p, P[i][Math.max(0, j - 1)].p)), L = vlen(c), k = sg || 1;
        return L > 1e-7 ? [c[0] / L, c[1] / L, c[2] / L] : [out[0] * k, out[1] * k, (out[2] || 0) * k];
      }
      var mid = nAt(nu >> 1, nv >> 1); sg = mid[0] * out[0] + mid[1] * out[1] < 0 ? -1 : 1;
      for (i = 0; i <= nu; i++) { N.push([]); for (j = 0; j <= nv; j++) N[i].push(nAt(i, j).map(function (q) { return q * sg; })); }
      for (i = 0; i < nu; i++) for (j = 0; j < nv; j++) (key === "pad" && (i < nu / 2) !== (j < nv / 2) ? [[i, j], [i + 1, j], [i, j + 1], [i + 1, j], [i + 1, j + 1], [i, j + 1]] : [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]]).forEach(function (q) {
        var p = P[q[0]][q[1]], w = p.w || 1; dst.v(p.p, N[q[0]][q[1]], [w, w, w], [R[0] + R[2] * clamp(p.u, 0.002, 0.998), R[1] + R[3] * clamp(p.v, 0.002, 0.998)]);
      });
    }
    function off(p, f, d) { return [p[0] + f[0] * d, p[1] + f[1] * d]; }
    function rolled1(q) { return 1 - Math.sqrt(1 - Math.min(1, q)); }                    // how far down a round edge has come (0 to 1): q = the square of how far into it you are
    function into(e, R) { var k = 1 - clamp(e / R, 0, 1); return k * k; }                 // (that square, e feet in from an edge that's R round)
    // across a sheet that wraps round its edges: u from 0 to 1 -> which side, how far out (0 to 1, closer together near the edge), how far round the edge
    function across(u, more) { var q = (2 * u - 1) * (1 + more), a = Math.min(1, Math.abs(q)); return { s: q < 0 ? -1 : 1, a: lerp(a, Math.sin(a * Math.PI / 2), 0.6), k: Math.max(0, Math.abs(q) - 1) / more }; }
    (function () {
      // The back: a = feet up the leather along its stripe from the fold where it meets the cushion (BY: how high that is). How far forward it is at a height, along five lines down it:
      // its stripe, the dark piece's two edges (0.433 out), its own two edges. The inner edge lies on the post between the seats (POST), the outer one on the frame's outer side
      var A = [-0.04, 0.15, 0.437, 0.76, 0.863, 0.979, 1.089, 1.195, 1.297, 1.395, 1.491, 1.586, 1.68, 1.775, 1.874, 1.985, 2.113, 2.264, 2.493], BY = smoothCurve(A, [-1.285, -1.15, -0.95, -0.721, -0.65, -0.569, -0.485, -0.399, -0.31, -0.221, -0.131, -0.04, 0.051, 0.142, 0.235, 0.331, 0.45, 0.6, 0.829]),
        BL = [[0.7, 0.565, 0.36, 0.131, 0.007, -0.082, -0.157, -0.208, -0.254, -0.29, -0.32, -0.347, -0.378, -0.43, -0.485, -0.52, -0.525], [0.71, 0.575, 0.37, 0.13, 0.002, -0.06, -0.118, -0.164, -0.201, -0.233, -0.258, -0.279, -0.295, -0.316, -0.36, -0.4, -0.42], [0.72, 0.59, 0.39, 0.15, 0.015, -0.068, -0.13, -0.163, -0.188, -0.21, -0.231, -0.25, -0.268, -0.288, -0.316, -0.366, -0.42],
          [0.72, 0.59, 0.385, 0.146, 0.026, -0.052, -0.115, -0.165, -0.211, -0.245, -0.267, -0.284, -0.299, -0.322, -0.365, -0.4, -0.43], [0.73, 0.6, 0.39, 0.14, 0.012, -0.075, -0.15, -0.202, -0.23, -0.249, -0.268, -0.289, -0.311, -0.331, -0.35, -0.39, -0.43]].map(function (X) { return smoothCurve([-1.285, -1.15, -0.95, -0.72, -0.6, -0.5, -0.4, -0.3, -0.2, -0.1, 0, 0.1, 0.2, 0.3, 0.4, 0.6, 0.83], X); }),
        IN = smoothCurve([-0.04, 0.2, 0.5, 0.8, 0.9, 1.04, 1.1, 1.2, 1.33, 1.5, 1.65, 2.2, 2.45], [0.435, 0.455, 0.49, 0.555, 0.61, 0.685, 0.715, 0.757, 0.785, 0.8, 0.808, 0.81, 0.79]), OUT = smoothCurve([-0.034, 0.2, 0.5, 0.8, 1, 1.45, 2.2, 2.45], [0.585, 0.675, 0.775, 0.8, 0.803, 0.803, 0.803, 0.785]),      // how far it reaches in and out
        HEM = HPART.HEM, HW = HPART.W, TOP = HPART.TOP, TOPB = smoothCurve([0, 0.2, 0.4, 0.6, 0.75, 0.85, 0.92, 0.97, 1], [2.043, 2.05, 2.08, 2.135, 2.192, 2.234, 2.256, 2.252, 2.225]);      // (TOPB: the back's top edge, from its middle out)
      function BX(a) { return BL[0](BY(a)); }
      function faces(a) { var e = 0.01, x = BX(a + e) - BX(a - e), y = BY(a + e) - BY(a - e), L = Math.hypot(x, y); return [y / L, -x / L]; }
      function backX(s, y, hw) {                      // how far forward it is, s feet out from its stripe (< 0: toward the other seat), hw = half its width there
        var o = Math.abs(s), d = BL[s < 0 ? 1 : 3](y), m = BL[0](y), k = Math.min(1, o / 0.433); return m + (d - m) * k * k * lerp(k, 1.6 - 0.6 * k * k, clamp((hemAt(s) - 1.6 - y) / 0.3, 0, 1)) + (BL[s < 0 ? 2 : 4](y) - d) * clamp((o - 0.433) / Math.max(0.05, hw - 0.433), 0, 1);      // (at the head part's hem it's hollow like the head part)
      }
      function hemAt(s) { return HEM(clamp(Math.abs(s) / HPART.TIP, 0, 1)); }
      // The cushion's side view: how high its middle is at x; half its width there; and the height of its top at a place (s: feet out from its middle)
      var CX = [0.43, 0.6, 0.75, 0.914, 1.025, 1.147, 1.3, 1.404, 1.5, 1.577, 1.633, 1.663, 1.674, 1.675], CY = [-1.3, -1.301, -1.302, -1.298, -1.275, -1.242, -1.198, -1.174, -1.167, -1.181, -1.205, -1.238, -1.273, -1.33], CL = [0], CW = smoothCurve([0.46, 0.66, 0.91, 1.18, 1.4, 1.6, 1.71], [0.46, 0.5, 0.585, 0.625, 0.64, 0.638, 0.63]), i;
      for (i = 1; i < CX.length; i++) CL.push(CL[i - 1] + Math.hypot(CX[i] - CX[i - 1], CY[i] - CY[i - 1]));
      var LX = smoothCurve(CL, CX), LY = smoothCurve(CL, CY), LL = CL[CL.length - 1], XY = smoothCurve(CX.slice(0, 9), CY.slice(0, 9));
      [-1, 1].forEach(function (sd) {
        var z0 = sd * SEAT_Z, RE = 0.028;
        function lift(x, z, y, up) { return Math.max(y, shelfY(x, z) + up); }              // (it lies on the floor and goes up over the hump with it, never through it)
        function onBack(a, s, hw) {                                                      // (behind the head part it lies back, a little under it)
          var y = BY(a), x = backX(s, y, hw), t = ease01((y - hemAt(s) + 1.698) / 0.06), z = SEAT_Z + s; y += 0.35 * (x - BX(a)); if (t > 0) x = Math.min(x, lerp(x, headX(Math.abs(s), y + 1.621) - 0.035, t));
          if (s < 0) x = Math.max(x, lerp(x, lerp(wallX(y, z) + (sd < 0 ? 0.015 : 0.01), x, ease01((z - 0.29) / 0.08)), ease01((y - 0.14) / 0.12))); return [x, y];
        }
        function back(u, a) {                                                            // a point of the back's lower part
          var q = across(u, 0.2), x = BX(a), y = BY(a), hw = (q.s < 0 ? IN(a) : Math.min(OUT(a), BODY_F.half(x + 0.08, y - 0.05) - 0.09 - SEAT_Z)) - 0.06 * ease01((a - 2.22) / 0.12), s = hw * q.a, f = faces(a), h = hemAt(s), p, z = z0 + sd * q.s * s;
          p = off(onBack(a, q.s * s, hw), f, -0.04 * rolled1(into(hw - s, 0.04)) - 0.12 * q.k);
          return { p: [p[0], lift(p[0], z, p[1], 0.012), z], u: (s + 0.12 * q.k) / 0.95, v: (2.4 - a) / 2.45,
            w: lerp(0.86, 1.42, clamp(a / 2.1, 0, 1)) * (1 - 0.5 * Math.exp(-Math.max(0, a) / 0.16)) * (1 - 0.12 * Math.pow(q.a, 4)) * (1 - 0.35 * q.k) * (sd < 0 ? 1 : 1 - 0.62 * Math.exp(-Math.max(0, h - 1.63 - y) / 0.03)) };
        }
        soft(SEATS.seat, 48, 72, function (u, v) {
          var s0 = across(u, 0.2), t = TOPB(s0.a) - 0.045 * ease01((s0.a - 0.55) / 0.25), k = clamp((0.12 - v) / 0.12, 0, 1), q = back(u, lerp(t, -0.034, clamp((v - 0.12) / 0.88, 0, 1))), f = Math.PI * Math.min(1, k / 0.6), d = 0.14 * clamp((k - 0.6) / 0.4, 0, 1);      // (its top edge, behind the head part, is rolled over and goes a little way down behind)
          if (k) { var o = ease01((q.u * 0.95 - 0.46) / 0.12), x = q.p[0] - 0.045 * (1 - Math.cos(f)), y = q.p[1] + 0.045 * Math.sin(f) - d * (1 - o); q.p = [Math.max(x, lerp(x, wallX(y, q.p[2]) + 0.006, o)), y, q.p[2]]; q.v -= (0.045 * f + d) / 2.45; q.w *= lerp(1, 0.8, k); }
          return q;
        }, "seat", [1, 0.3]);
        if (sd < 0) (function () {                      // the shade under the head part: on its own, it goes when that comes out (drawLabels)
          var R = [], i, j, k, n = [1, 0.3, 0], W = [1, 1, 1];
          for (i = 0; i <= 10; i++) for (R.push([]), j = 0; j <= 72; j++) {
            var w = lerp(-0.775, 0.775, j / 72), y = hemAt(w) - 1.6 - 0.13 * i / 10, lo = 0.8, q = Math.abs(w) / 0.8, hi = TOPB(q) - 0.045 * ease01((q - 0.55) / 0.25), a, p; for (k = 0; k < 22; k++) { a = (lo + hi) / 2; p = onBack(a, w, w < 0 ? IN(a) : OUT(a)); if (p[1] < y) lo = a; else hi = a; }
            p = off(p, faces(a), 0.009); R[i].push([p[0], p[1], z0 + sd * w]);
          }
          for (i = 0; i < 10; i++) for (j = 0; j < 72; j++) [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]].forEach(function (q) { SEATS.hem.v(R[i + q[0]][j + q[1]], n, W, [0.5 + 0.499 * Math.max(0, i + q[0] - 1.5) / 8.5, 0.5]); });      // (dark at its top edge, nothing at its lower one: a slice of the lights' soft halo)
        })();
        sheet(BT, 10, 14, function (u, v) {              // its back
          var a = lerp(1.98, 0.35, u), q = 2 * v - 1, hw = q < 0 ? IN(a) : Math.min(OUT(a), BODY_F.half(BX(a) + 0.08, BY(a) - 0.05) - 0.09 - SEAT_Z), w = q * (hw - 0.03), p = onBack(a, w, hw); return [p[0] - 0.088, p[1], z0 + sd * w];
        }, [-1, 0, 0], hex("#1c1d1f"));
        // the head part: a padded shell, flat down its middle, dished up to its dark piece's edges, a little fuller beyond them, then round its own edge and back to the wall
        // further in (its sides stand free of the wall)
        var hd = sd < 0 ? SEATS.head : SEATS.seat, PF = [2.178, 2.667], PK = [2.147, 2.7], PX = smoothCurve([2.17, 2.27, 2.35, 2.45, 2.55, 2.62, 2.67], [-0.228, -0.247, -0.268, -0.305, -0.348, -0.37, -0.384]);      // (PF, PK: from where to where the pad's face and its back are; PX: how far forward its face is)
        function headHalf(s, a) { return s < 0 ? HW(a) : Math.min(HW(a), BODY_F.half(-0.4, a - 1.621) - 0.078 - SEAT_Z); }      // (its outer side keeps clear of the cabin's)
        function headX(s, a, W) {
          var S = HPART.S(a), X = HPART.SX(a), m = -0.46 - 0.03 * clamp((a - 3) / 0.14, 0, 1), k = s / S, t = clamp((s - S) / Math.max(0.05, (W || HW(a)) - S), 0, 1);
          return k < 1 ? m + (X - m) * k * k * k : lerp(X, HPART.WX(a) + RE, t) + 0.07 * t * (1 - t);
        }
        function padHalf(a) { return lerp(0.3, 0.248, clamp((a - PK[0]) / (PK[1] - PK[0]), 0, 1)); }
        soft(hd, 60, 44, function (u, v) {
          var q = across(u, 0.14), r = (v * 1.16 - 0.08), t = clamp(r, 0, 1), kt = Math.max(0, -r) / 0.08, kb = Math.max(0, r - 1) / 0.08, a0 = HEM(q.a), a = lerp(TOP, a0, lerp(t, 0.5 - 0.5 * Math.cos(Math.PI * t), 0.65)), hw = headHalf(q.s, a), S = HPART.S(a), s0 = HW(a) * q.a, s = s0 > S ? S + (s0 - S) * (hw - S) / Math.max(0.01, HW(a) - S) : s0, k = Math.max(q.k, kt, kb),
            x = headX(s, a, hw) - RE * rolled1(into(hw - s, RE) + into(TOP - a, RE) + into(a - a0, RE) * ease01((s - 0.13) / 0.1)), D = x + 0.594, kx = Math.max(Math.pow(q.k, 1.5), kt, kb), dx = Math.max(0, s - padHalf(a)), dy = Math.max(0, PK[0] - a, a - PK[1]), d = Math.hypot(dx, dy);
          return { p: [lerp(x, a - a0 < 0.02 && !q.k ? -0.575 : -0.594, kx), a - 1.621 + 0.004 * kt + 0.4 * D * kb * ease01((s - 0.13) / 0.2), z0 + sd * q.s * (s - 1.2 * D * Math.pow(Math.max(q.k, kb * ease01((q.a - 0.72) / 0.26)), 0.6))], u: (HW(a) * q.a + 0.08 * q.k) / 0.95, v: (TOP + 0.1 - a - 0.08 * kt + 0.08 * kb) / 1.36,
            w: lerp(1.5, 1.2, clamp((a - 2.25) / 0.85, 0, 1)) * (1 - 0.45 * k) * (1 - (a < PK[0] ? 0.42 : 0.26) * Math.exp(-d * d / 0.0045)) };
        }, "headp", [1, 0]);
        sheet(sd < 0 ? HEAD : BT, 14, 8, function (u, v) { var a = lerp(TOP + 0.003, 2.12, Math.pow(u, 1.6)), s = (2 * v - 1) * (headHalf((2 * v - 1) * sd, a) - 1.1 * (HPART.WX(a) + 0.594) * clamp((TOP - a) / 0.07, 0, 1)), m = Math.max(a, hemAt(s) + 0.05); return [-0.588, m - 1.621, z0 + s]; }, [-1, 0, 0], hex("#b9b29d"));      // its back
        // the loose pad on it: a wedge with round corners, its face puffed a little, on a black backing that shows at its sides
        function rounded(U, V, r) {      // a place in a square (-1 to 1 each way) -> the same place in one with round corners
          var m = Math.max(Math.abs(U), Math.abs(V)), c = 1 - r, x, y, t; if (m < 1e-6) return [0, 0, 0];
          x = Math.abs(U) / m; y = Math.abs(V) / m;
          if (x > c && y > c) { t = (x >= y ? (y - c) / r / 2 : 1 - (x - c) / r / 2) * Math.PI / 2; x = c + r * Math.cos(t); y = c + r * Math.sin(t); }
          return [(U < 0 ? -1 : 1) * x * m, (V < 0 ? -1 : 1) * y * m, m];
        }
        soft(hd, 50, 50, function (u, v) {
          var U = (2 * u - 1) * 1.25, V = (2 * v - 1) * 1.25, m = Math.max(Math.abs(U), Math.abs(V), 1e-6), k = Math.max(0, m - 1) / 0.25, f = m > 1 ? 1 / m : 1;
          function fine(q) { return lerp(q, Math.sin(q * Math.PI / 2), 0.5); }
          var q = rounded(fine(U * f), fine(V * f), 0.2), X = q[0], Y = q[1], t = (Y + 1) / 2, af = lerp(PF[1], PF[0], t), ab = lerp(PK[1], PK[0], t), sf = X * lerp(0.25, 0.294, t), sb = X * padHalf(ab), g2 = (1 - Math.pow(X, 4)) * (1 - Math.pow(Y, 4)),
            xf = PX(af) + 0.02 + 0.014 * Math.pow(g2, 0.7) - 0.026 * rolled1(into((1 - q[2]) * 0.26, 0.026));
          return { p: [lerp(xf, headX(Math.abs(sb), ab) - 0.004, k), lerp(af, ab, k) - 1.621, z0 + lerp(sf, sb, k)], u: 0.5 + X * (1 + 0.25 * k) / 2.5, v: 0.5 + Y * (1 + 0.25 * k) / 2.5, w: lerp(1.42, 1.5, v) * (1 - 0.42 * k * k) * (V > 1 ? 1 - 0.3 * Math.min(1, 3 * k) : 1) };
        }, "pad", [1, 0]);
        (function () {
          var dst = sd < 0 ? HEAD : BT, P = [], i;
          function out(u) { return padHalf(lerp(2.69, 2.25, u)) - 0.012 + 0.058 * Math.pow(Math.sin(Math.PI * u), 0.6); }
          function on(u, s, up) { var a = lerp(2.69, 2.25, u); return [headX(Math.abs(s), a) + up, a - 1.621, z0 + s]; }
          sheet(dst, 20, 12, function (u, v) { var e = 2 * v - 1; return on(u, e * out(u), 0.004 + 0.022 * Math.sqrt(1 - e * e * 0.96)); }, [1, 0, 0], hex("#131416"));
          [-1, 1].forEach(function (k) { for (P = [], i = 0; i <= 24; i++) P.push(on(i / 24, k * out(i / 24), 0.008)); tube(dst, P, 0.0055, hex("#33353a"), 6); });
        })();
        // the cushion: from under the back's foot to its front edge, rolled down to the floor. topAt: the height of its top, feet out from its middle
        function topAt(x, y, s, hw) { var z = z0 + sd * s, e = 0.06 * rolled1(into(hw - Math.abs(s), 0.06)); return lift(x, z, y - 0.022 * Math.pow(Math.abs(s) / hw, 4) - e, 0.032 - 0.4 * e); }
        soft(SEATS.seat, 44, 48, function (u, v) {
          var q = across(u, 0.14), l = LL * (v < 0.6 ? v / 0.6 * 0.72 : lerp(0.72, 1, (v - 0.6) / 0.4)), x = LX(l), y = LY(l), hw = CW(x), s = hw * q.a, c = clamp((q.a - 0.74) / 0.26, 0, 1), fr = clamp((l - LL * 0.6) / (LL * 0.36), 0, 1), z = z0 + sd * q.s * s;
          x -= 0.11 * rolled1(c * c) * fr * fr;
          return { p: [x, lift(x, z, topAt(x, y, q.s * s, hw) - 0.2 * q.k, 0.008), z], u: (s + 0.09 * q.k) / 0.74, v: l / 1.34, w: lerp(0.6, 0.84, clamp((x - 0.7) / 0.9, 0, 1)) * (1 - 0.5 * Math.exp(-Math.max(0, x - 0.67) / 0.09)) * (1 - 0.3 * q.k) * (1 - 0.25 * Math.pow(clamp((l - LL * 0.93) / (LL * 0.07), 0, 1), 2)) };
        }, "cushion", [0, 1]);
        // Harness: both shoulder straps out from under the head part's middle, one lying on the other there, down the back and forward to a round buckle on
        // the cushion; the lap belts up out of the fold at its sides. PIPISTREL in grey on the shoulder straps
        function lap(x, s, up) { return [x, topAt(x, XY(x), s, CW(x)) + (up || 0.014), z0 + sd * s]; }
        var BK = lap(0.96, 0);
        [-1, 1].forEach(function (k) {
          // How much higher the leather gets under a belt than at its middle, s. Up where the two lie on each other it counts under both, or the lower one comes through the upper (o: the other's middle)
          function dent(a, s, o) {
            var f = faces(a), c = onBack(a, sd * s, 0.8);
            function under(m) { return Math.max.apply(null, [-0.085, -0.05, 0, 0.05, 0.085].map(function (d) { var q = onBack(a, sd * (m + d), 0.8); return (q[0] - c[0]) * f[0] + (q[1] - c[1]) * f[1]; })); }
            var e = Math.max(0, under(s)); return lerp(e, Math.max(e, under(o)), ease01((a - 1.05) / 0.25));
          }
          function on(a, s, o) { var p = off(onBack(a, sd * s, 0.8), faces(a), dent(a, s, o) + lerp(k > 0 ? 0.03 : 0.016, k > 0 ? 0.011 : 0.006, ease01((a - 1.88) / 0.1)) - 0.005 * ease01((a - 1.99) / 0.05)); return [p[0], p[1], z0 + s]; }
          var S = [[2.085, 0.028], [1.9, 0.034], [1.6, 0.052], [1.3, 0.074], [1, 0.1], [0.7, 0.121], [0.4, 0.128], [0.17, 0.122]], BY = sd > 0 ? [-0.1, -0.135, -0.155, -0.185, -0.2, -0.17, -0.1, -0.03] : [0, 0, 0, 0, 0, 0, 0, 0], P = bend(S.map(function (q, i) { return on(q[0], k * q[1] + BY[i], BY[i] - k * q[1]); }).concat([lap(0.775, sd * k * 0.095, 0.05), [BK[0] - 0.06, BK[1] + 0.012, z0 + k * 0.035]]), 72), up = [];
          P.forEach(function (p, i) { var c = norm3(vsub(P[Math.min(72, i + 1)], P[Math.max(0, i - 1)])); up.push(norm3(cross3([0, 0, 1], c))); });
          (function () {
            var x = P[0][0], y = P[0][1], z = P[0][2], Q = [[x - 0.018, y + 0.022, z], [x - 0.05, y + 0.032, z], [x - 0.084, y + 0.018, z], [x - 0.102, y - 0.02, z], [x - 0.108, y - 0.09, z], [-0.63, 0.02, z], [-0.7, -0.35, z], [-0.82, -0.78, z + sd * k * 0.01], [-0.93, -1.09, z + sd * k * 0.015], [-1.05, BAY.floor + 0.03 - k * 0.006, z + sd * k * 0.012], [-1.3, BAY.floor + 0.026 - k * 0.006, z], [-1.6, BAY.floor + 0.026 - k * 0.006, z], [-1.95, BAY.floor + 0.03 - k * 0.006, z]];
            strap(BT, [Q[1], Q[0]].concat(P), 0.158, [0.94, 0.34, 0]); strap(BT, bend(Q.slice(1).reverse(), 60), 0.158, [-0.86, 0.5, 0]);
          })();
          sticker(SEATS.beltMarks, 16, 1, function (u, v) {                                    // (the letters along it, from about shoulder height down)
            var t = lerp(19, 37, u), j = Math.min(71, Math.floor(t)), p = vlerp(P[j], P[j + 1], t - j), n = up[Math.round(t)]; if (n[0] < 0) n = [-n[0], -n[1], 0];
            return { p: [p[0] + n[0] * 0.0045, p[1] + n[1] * 0.0045, p[2] + lerp(-0.042, 0.042, v)], n: n };
          }, markUV("belt"));
          var m = P[53], t = norm3(vsub(P[54], P[52]));                                // its adjuster: a steel buckle, and the strap's loose end
          buckleOn(BT, m, t, [0.94, 0.34, 0], 0.158);
        });
        [-1, 1].forEach(function (k) {                                // lap belts: up out of the fold at the hip, over the cushion's edge (a steel adjuster there) and in to the buckle
          var up = norm3([0.25, 0.9, sd * k * 0.34]), P = bend([[0.64, -1.37, z0 + sd * k * 0.56], lap(0.67, k * 0.49, 0.05), lap(0.745, k * 0.35, 0.036), lap(0.845, k * 0.2, 0.028), [BK[0], BK[1] + 0.022, z0 + sd * k * 0.05]], 40), i = 17, d = norm3(vsub(P[i + 1], P[i - 1]));
          strap(BT, P, 0.15, up); buckleOn(BT, P[i], d, up, 0.15);
        });
        lathe(BT, BK, [BK[0], BK[1] + 0.056, z0], [[0, 0.001], [0, 0.082], [0.55, 0.087], [0.85, 0.079], [1, 0.063], [1, 0.001]], hex("#1d1e21"), 36);                   // buckle
        lathe(BT, [BK[0], BK[1] + 0.054, z0], [BK[0], BK[1] + 0.069, z0], [[0, 0.045], [0.6, 0.045], [1, 0.038], [1, 0.001]], MET, 30);
      });
    })();
    // The flap lever between the seats (from the user's photo through the right door): a black molded box, its face sloping down to the front with a wide slot
    // near its left edge, a label right of the slot (0 at the low front end, +2 at the top), and the lever with its thick grip coming out of the slot
    (function () {
      var SW = 0.05, K = hex("#222427"), IN = hex("#070808"), n = FLAP.n, rows = [], i;
      function corner(p, q, r, d, k) {               // round the corner q, d from it each way
        var A = vlerp2(q, p, d / vlen2(p, q)), C = vlerp2(q, r, d / vlen2(q, r));
        for (var i = 0; i <= k; i++) rows.push({ p: vlerp2(vlerp2(A, q, i / k), vlerp2(q, C, i / k), i / k), w: 0 });
      }
      function face(t) { return vlerp2(FLAP.a, FLAP.c, t); }
      var FT = HUMP - 0.02, C1 = [0.492, FT], C2 = face(-0.2), C3 = face(1.25), C4 = [-0.3, -0.45], C5 = [-0.44, FT];
      rows.push({ p: C1, w: 0 }); corner(C1, C2, face(0), 0.04, 6);
      // (the slot: from a little below 0 to a little above +2, its ends round)
      var LN = vlen2(FLAP.a, FLAP.c), t0 = -0.1, t1 = 1.08, rt = SW / LN, slot = [], j;
      for (i = 0; i <= 8; i++) slot.push([t0 + rt * (1 - Math.cos(i / 8 * Math.PI / 2)), Math.sin(i / 8 * Math.PI / 2)]);
      for (i = 8; i >= 0; i--) slot.push([t1 - rt * (1 - Math.cos(i / 8 * Math.PI / 2)), Math.sin(i / 8 * Math.PI / 2)]);
      slot.forEach(function (q) { rows.push({ p: face(q[0]), w: q[1], n: n }); });
      corner(face(1.1), C3, C4, 0.07, 9); corner(C3, C4, C5, 0.09, 6); rows.push({ p: C5, w: 0 });
      rows.forEach(function (q, i) {
        if (q.n) return;
        var a = rows[Math.max(0, i - 1)].p, c = rows[Math.min(rows.length - 1, i + 1)].p, L = vlen2(a, c) || 1; q.n = [(c[1] - a[1]) / L, (a[0] - c[0]) / L];
      });
      [-1, 1].forEach(function (sd) {
        var W = sd < 0 ? 0.084 : 0.2, R = sd < 0 ? 0.021 : 0.066, SE = sd < 0 ? 0.057 : SW;        // (how far out that side is, how round its edge, how far out the slot's)
        sheet(b, rows.length - 1, 13, function (u, v) {  // from the slot out to the edge, round it, and down the side
          var q = rows[Math.round(u * (rows.length - 1))], k = Math.round(v * 13), a = clamp((k - 2) / 9, 0, 1) * Math.PI / 2, z = k === 0 ? q.w * SE : k === 1 ? Math.max(q.w * SE, lerp(SE, W - R, 0.3)) : W - R + R * Math.sin(a), d = k < 3 ? 0 : R * (1 - Math.cos(a)), e = k < 12 ? 0 : (k - 11) * 0.3;
          var yb = lerp(q.p[1] - q.n[1] * R, FT, clamp(e / 0.6, 0, 1)); return k > 11 ? [Math.min(q.p[0] - q.n[0] * R, lerp(C1[0], C2[0], clamp((yb - FT) / (C2[1] - FT), 0, 1)) - R), yb, sd * W] : [q.p[0] - q.n[0] * d, q.p[1] - q.n[1] * d, sd * z];
        }, [n[0], n[1], 0], K);
        sheet(b, slot.length - 1, 3, function (u, v) {  // the slot's own walls, a rounded lip at their top
          var q = slot[Math.round(u * (slot.length - 1))], p = face(q[0]); return [p[0] - n[0] * 0.16 * v, p[1] - n[1] * 0.16 * v, sd * q[1] * SE];
        }, [0, 0, -sd], function (p, u, v) { return v < 0.2 ? hex("#1d1f21") : v < 0.5 ? hex("#0f1011") : IN; });
        if (sd > 0) sticker(SEATS.marks, 1, 1, function (u, v) { return { p: flapFace(u, FLAP.z + lerp(0.5, -0.5, v) * FLAP.w, 0.003), n: [n[0], n[1], 0] }; }, markUV("flaps"));
      });
      b.quad(flapFace(t0, -0.057, -0.158), flapFace(t0, SW, -0.158), flapFace(t1, SW, -0.158), flapFace(t1, -0.057, -0.158), [n[0], n[1], 0], IN);
      // the lever: a tube, its thick grip, and in the grip's end, in a steel ring, the button that lets go of the notch
      tube(LF, [flapArm(0.56), flapArm(0.9)], 0.034, hex("#26282b"), 20);
      lathe(LF, flapArm(0.87), flapArm(FLAP.end - 0.05), [[0, 0.03], [0.004, 0.041], [0.03, 0.0465], [0.5, 0.0475], [0.97, 0.047], [1, 0.044], [1, 0.001]], hex("#222426"), 28);
      lathe(LF, flapArm(FLAP.end - 0.056), flapArm(FLAP.end - 0.036), [[0, 0.044], [0.1, 0.0475], [0.8, 0.0475], [1, 0.043], [1, 0.024], [0.5, 0.023]], MET, 28);
      lathe(LF, flapArm(FLAP.end - 0.05), flapArm(FLAP.end), [[0, 0.0215], [0.85, 0.0215], [0.96, 0.018], [1, 0.012], [1, 0.001]], MET, 24);
    })();
    // The headset jacks on the wall between the seats, with their labels
    var JN = norm3([1, 0.277, 0]);                 // (the way the wall faces there)
    [[1.197, "heads", -0.004], [1.0205, "mics", -0.01]].forEach(function (q) {
      sticker(SEATS.marks, 1, 1, function (u, v) { var y = q[0] + lerp(0.0185, -0.0185, v); return { p: [BAY.post(y) + 0.005, y, q[2] + lerp(0.11, -0.11, u)], n: JN }; }, markUV(q[1]));
    });
    // (open sockets: a brass nut in two steps, and a black hole going in)
    [-0.059, 0.059].forEach(function (zz) { [1.15, 1.065].forEach(function (y) {
      lathe(MT, [BAY.post(y), y, zz], addScaled([BAY.post(y), y, zz], JN, 0.02), [[0, 0.0268], [0.3, 0.0268], [0.4, 0.0254], [0.42, 0.0205], [0.9, 0.02], [1, 0.0185], [1, 0.0128], [0.85, 0.0114], [0.1, 0.011], [0.1, 0.0004]], function (p, k) { return hex(["#8a7044", "#c2a875", "#eadab6", "#7e6640", "#c4ab7a", "#f2e6c8", "#b49763"][k] || "#050506"); }, 30);
    }); });
    // The small lamp above them, from the user's photo through the right door and the video: a thin black neck that bends, straight out of the wall and then round toward the right door, and a glossy
    // black head with a copper rim and a dark red lens. It's switched off
    (function () {
      var F = [BAY.post(1.232), 1.232, -0.002], H = norm3([0.805, -0.402, 0.436]), P1 = addScaled(F, JN, 0.13), P2 = addScaled(P1, norm3([JN[0] + H[0], JN[1] + H[1], H[2]]), 0.08), S = addScaled(P2, H, 0.03), E = addScaled(S, H, 0.195),
        GB = sheen("#0c0d0f", [["#2b2e33", [0.3, 0.6, 0.5], 3], ["#8f979f", [-0.1, 0.95, 0.28], 60], ["#3b4046", [0.3, -0.35, 0.9], 30]]);
      function skin(p, k) { var d = vsub(p, S), t = dot3(d, H); return GB(norm3(addScaled(d, H, -t))); }
      tube(MT, bend([addScaled(F, JN, -0.02), addScaled(F, JN, 0.05), P1, P2, addScaled(S, H, 0.01)], 44), 0.0098, function (t) { return hex(Math.round(t * 44) % 2 ? "#32353a" : "#0e0f11"); }, 8);      // (every other piece darker: its fine rings)
      lathe(MT, addScaled(F, JN, -0.01), addScaled(F, JN, 0.052), [[0, 0.0145], [0.88, 0.0145], [1, 0.0125], [1, 0.009]], hex("#17181a"), 16);
      lathe(MT, S, E, [[0, 0.009], [0, 0.0125], [0.02, 0.0135], [0.17, 0.0135], [0.18, 0.0145], [0.4, 0.0285], [0.41, 0.0295], [0.72, 0.0295], [0.725, 0.0288], [0.735, 0.0288], [0.74, 0.0295], [0.965, 0.0295], [0.966, 0.0295], [0.975, 0.031], [0.995, 0.031], [1, 0.0302], [1, 0.0238], [0.98, 0.0228], [0.97, 0.0222], [0.985, 0.014], [0.99, 0.0005]],
        function (p, k) { return k < 12 ? shaded(skin(p), k === 8 || k === 9 ? 0.3 : k < 6 ? 0.8 : 1) : hex(k < 13 ? "#7d5a4a" : k < 15 ? "#ba866c" : k < 16 ? "#dcae93" : k < 17 ? "#b07a66" : k < 18 ? "#2a1214" : k < 19 ? "#22070b" : k < 20 ? "#360b12" : "#4a0f18"); }, 26);
    })();
    // WHEEL BRAKE PULL, on the brake lever's plate, read from the right seat
    sticker(SEATS.marks, 1, 1, function (u, v) { return { p: [lerp(1.165, 1.365, u), HUMP + 0.0145, lerp(0.064, 0.102, v)], n: [0, 1, 0] }; }, markUV("brake"));
    // Which way the door handles turn, on the wall under each door (the handbook's label: closed is toward the tail)
    [-1, 1].forEach(function (sd) {
      sticker(SEATS.b, 8, 4, function (u, v) {
        var s = bodySkin(sd < 0 ? lerp(1.645, 2.015, u) : lerp(2.015, 1.645, u), sd < 0 ? 180 + lerp(28.6, 32.4, v) : -lerp(28.6, 32.4, v), -lerp(0.0935, 0.1095, v)); return { p: s.p, n: [-s.n[0], -s.n[1], -s.n[2]] };
      }, markUV(sd < 0 ? "doorL" : "doorR"));
    });
    // Overhead, from the user's photos through the open door and, from behind, their picture of the wires in a sister airplane. The wing's beam across the cabin is wrapped in a padded cover:
    // grained leather down from the roof, a stitched seam, a flat dark underside, a seam again and leather up its back. On the left it ends short of the side, on dark cloth. A big washer with a
    // nut and a bolt sits at each end, in front and behind
    var ALU = hex("#aeb0ae"), STL = hex("#62615d"), TB = [-0.12, 1.585], TR = 0.0417, OV = [[0.813, 1.95], [0.813, 1.335], [0.828, 1.302], [0.863, 1.287], [0.953, 1.275], [1.063, 1.271], [1.168, 1.279], [1.185, 1.283], [1.191, 1.2855], [1.221, 1.297], [1.251, 1.322], [1.273, 1.36], [1.287, 1.41], [1.295, 1.48], [1.299, 1.56], [1.297, 1.65], [1.289, 1.74], [1.275, 1.83], [1.253, 1.95]];
    (function () {
      var LE = [1.125, 1.035, 0.958], CL = hex("#2f3339"), UN = hex("#484a4a"), sdr = 7, H = [], R = [], A = [0], T = new Builder(), i, j;
      function rnd() { sdr = sdr * 16807 % 2147483647; return sdr / 2147483647; }
      for (i = 0; i < 48; i++) { H.push([]); for (j = 0; j < 122; j++) H[i].push(0.93 + 0.14 * rnd()); }      // (the leather isn't one even grey)
      // (its outline in short steps: R[0 to 12] the back, [12 to 24] the underside, from there the front; A: how long it is to each)
      OV.slice(0, -1).forEach(function (p, k) { var n = k ? 2 : 10, m; for (m = 0; m < n; m++) R.push(vlerp2(p, OV[k + 1], m / n)); }); R.push(OV[OV.length - 1]);
      for (i = 1; i < R.length; i++) A.push(A[i - 1] + Math.hypot(R[i][0] - R[i - 1][0], R[i][1] - R[i - 1][1]));
      var BE = smoothCurve([1.27, 1.302, 1.42, 1.54, 1.72, 1.84, 1.95], [0.885, 0.885, 0.94, 1.015, 1.098, 1.112, 1.12]), Z = R.length - 1;
      function end(p) { return p[0] < 0.85 ? BE(p[1]) : lerp(0.885, 0.865, clamp((p[0] - 0.85) / 0.33, 0, 1)); }                    // where the leather ends on the left
      function far(p) { return p[1] < 1.5 ? Math.min(1.62, BODY_F.half(p[0], p[1]) - 0.062) : 1.62; }
      function part(to, a, c, out, col) { sheet(to, c - a, 90, function (u, v) { var p = R[a + Math.round(u * (c - a))]; return [p[0], p[1], lerp(-end(p), far(p), v)]; }, out, function (p, u, v) { return shaded(col(p), H[a + Math.round(u * (c - a))][Math.round(v * 90)]); }); }
      var DK = smoothCurve([1.285, 1.297, 1.322, 1.36, 1.45, 1.63], [0.34, 0.6, 0.84, 0.95, 1, 1.1]);      // (it turns under at the seam, away from the light)
      part(T, 0, 12, [-1, 0, 0], function (p) { return shaded(LE, lerp(0.86, 1.06, clamp((p[1] - 1.3) / 0.3, 0, 1))); });
      part(b, 12, 24, [0, -1, 0], function () { return UN; });
      part(T, 24, Z, [1, -0.3, 0], function (p) { return shaded(LE, DK(p[1])); });
      grained(T, SEATS.hide, function (p) { for (var k = 0, m = 0, d = 9; k <= Z; k++) { var q = Math.abs(R[k][0] - p[0]) + Math.abs(R[k][1] - p[1]); if (q < d) { d = q; m = k; } } return [p[2] * 1.9, A[m] * 2.3]; });
      // (the cloth goes on to where the side begins, and turns in there round a soft edge: side(p), how far out that is, by its height behind and in front, and by x underneath)
      var SB = smoothCurve([1.3, 1.335, 1.42, 1.52, 1.64, 1.76, 1.95], [1.318, 1.33, 1.38, 1.448, 1.503, 1.527, 1.55]), SU = smoothCurve([0.82, 0.97, 1.09, 1.22], [1.318, 1.31, 1.316, 1.327]), SF = smoothCurve([1.285, 1.331, 1.396, 1.465, 1.536, 1.609, 1.7, 1.95], [1.327, 1.332, 1.342, 1.351, 1.36, 1.37, 1.378, 1.39]);
      function side(p) { return p[1] < 1.303 ? SU(p[0]) : p[0] < 0.85 ? SB(p[1]) : SF(p[1]); }
      sheet(b, Z, 16, function (u, v) {
        var k = Math.round(u * Z), p = R[k], a = R[Math.max(0, k - 1)], c = R[Math.min(Z, k + 1)], d = Math.hypot(c[0] - a[0], c[1] - a[1]), j = Math.round(v * 16), w = Math.max(0, j - 9) / 7 * Math.PI / 2, q = 0.045 * (1 - Math.cos(w));
        return [p[0] - (a[1] - c[1]) / d * -q, p[1] - (c[0] - a[0]) / d * -q, -(j < 10 ? lerp(end(p) + 0.003, side(p) - 0.045, j / 9) : side(p) - 0.045 + 0.045 * Math.sin(w))];
      }, [0, -1, 0], function (p, u, v) { return shaded(CL, H[Math.round(u * Z)][Math.round(v * 16)]); });
      tube(b, R.map(function (p) { return [p[0], p[1], -end(p) - 0.001]; }), 0.0042, hex("#15171a"), 6);                          // the leather's end
      // a seam along each lower edge: a groove, and the thread in it, one short stitch after the other
      function seam(x, y, sx, sy, z0, z1, dk, th, g) {
        var P = [], S = [], k, n = Math.round((z1 - z0) / 0.0085); for (k = 0; k <= 60; k++) P.push([x, y, lerp(z0, z1, k / 60)]); tube(b, P, g, dk, 6);
        for (k = 0; k <= n; k++) S.push([sx, sy, lerp(z0, z1, k / n)]); tube(b, S, 0.0023, function (t) { return Math.round(t * n) % 4 ? th : mix3(th, dk, 0.4); }, 5);
      }
      seam(1.196, 1.2868, 1.1885, 1.2812, -0.865, 1.578, hex("#2b2926"), hex("#8c857b"), 0.0016); seam(0.8285, 1.301, 0.8225, 1.3115, -0.885, 1.53, hex("#6e685f"), hex("#4b453d"), 0.0042);
      [-1, 1].forEach(function (sd) { [[1.299, 1], [0.813, -1]].forEach(function (q) {
        var C = [q[0], 1.55, sd * 1.265], n = [q[1], 0, 0], l = q[1] > 0 ? 0.03 : 0.052;
        lathe(MT, C, addScaled(C, n, 0.012), [[0, 0.069], [0.6, 0.069], [0.85, 0.0665], [0.85, 0.0415], [0.9, 0.041], [1, 0.0395], [1, 0.001]], function (p, k) { return hex(k < 3 ? "#c3c6c9" : k < 4 ? "#6d7176" : "#aeb2b6"); }, 40);
        hexNut(MT, addScaled(C, n, 0.012), n, 0.028, 0.02, hex("#cfd2d5"), 0.3); lathe(MT, addScaled(C, n, 0.029), addScaled(C, n, 0.029 + l), [[0, 0.015], [0.45, 0.015], [0.5, 0.0152], [0.9, 0.0152], [1, 0.012], [1, 0.001]], function (p, k) { return hex(q[1] < 0 && k > 1 && p[1] < C[1] + 0.004 ? "#c4694c" : "#bfc2c4"); }, 16);      // (a dab of orange paint on its end behind, to show whether it has turned)
      }); });
    })();
    // The roof window's rim from the inside: molded black rubber, from the glass's black border out over the edge of the cloth. A grey band with one thin bright streak all the way round, then a dark groove and the cloth, about an inch and a quarter in all (measured in the picture of the tubes). And the rows of dots
    // that the border fades out in, below the glass and on it
    (function () {
      var M = 220, D = [-0.004, 0.002, 0.008, 0.02, 0.03, 0.034, 0.037, 0.04, 0.044, 0.055, 0.066, 0.071, 0.076, 0.084, 0.092, 0.1, 0.108, 0.114, 0.118],
        H = [-0.004, 0.012, 0.018, 0.026, 0.036, 0.041, 0.044, 0.047, 0.05, 0.056, 0.061, 0.0635, 0.066, 0.069, 0.0705, 0.071, 0.069, 0.06, 0.04],
        C = ["#101113", "#2a2b2d", "#4c4d50", "#525356", "#4e4f52", "#7e8184", "#c9ccd0", "#7e8184", "#4e4f52", "#525356", "#4c4d50", "#2a2b2d", "#141517", "#121315", "#17181a", "#1c1d20", "#1a1b1e", "#0f1012", "#08090a"].map(hex), E = D.map(function (d) { return ROOF_SHAPE.edge(M, 0.0933 - d); }), A = ROOF_SHAPE.edge(M, 0.092), Z = ROOF_SHAPE.edge(M, 0.138), n = D.length - 1;
      function top(p) { return BODY_F.roof(p[0], p[1]) + wingRise(p[0], 1.8, p[1]); }
      sheet(SEATS.rim, n, M, function (u, v) { var i = Math.round(u * n), p = E[i][Math.round(v * M) % M]; return [p[0], top(p) - H[i], p[1]]; }, [0, -1, 0], function (p, u) { return C[Math.round(u * n)]; });
      [-0.003, 0.003].forEach(function (h) { for (var j = 0; j < M; j++) [[A, j, 0, 0.01], [A, j + 1, 1, 0.01], [Z, j + 1, 1, 0.99], [A, j, 0, 0.01], [Z, j + 1, 1, 0.99], [Z, j, 0, 0.99]].forEach(function (q) { var p = q[0][q[1] % M]; SEATS.dots.v([p[0], top(p) + h, p[1]], [0, h < 0 ? -1 : 1, 0], [1, 1, 1], [q[2], q[3]]); }); });
    })();
    // The steel tubes: the V from the middle of that cover out to the windshield's two top corners, one down the middle of the windshield, a thick one across
    // behind your heads with a V from its two ends to the middle of that cover, and black ones behind it
    [-1, 1].forEach(function (sd) {
      var CE = [1.7, 1.69, sd * 1.5], CI = [1.27, 1.57, sd * 0.02], CK = norm3(vsub(CE, CI));
      lathe(MT, CI, addScaled(CE, CK, 0.06), [[0, 0.0275], [0.9, 0.0275], [0.935, 0.0275], [0.955, 0.0275], [1, 0.0275]], function (p, k) { return shaded(ALU, [1, 1, 0.8, 0.35, 0.3][k]); }, 18);
      lathe(b, addScaled(CE, CK, -0.052), addScaled(CE, CK, 0.05), [[0.3, 0.027], [0.22, 0.0285], [0.2, 0.0305], [0.23, 0.0325], [0.32, 0.034], [0.46, 0.0365], [0.7, 0.043], [1, 0.054]], function (p, k) { return hex(["#050506", "#0c0d0f", "#31353b", "#3a3f46", "#282b30", "#1c1e21", "#141518", "#111214"][k]); }, 28);      // (the cloth's edge pulled in round it)
      tube(MT, [[-0.106, 1.606, sd * 1.392], [0.88, 1.562, sd * 0.03]], 0.028, STL, 16);
    });
    ellipsoid(MT, [1.3, 1.577, 0], 0.045, 0.042, 0.055, ALU);
    tube(MT, bend([[4.33, 0.5, 0], [4.27, 0.608, 0], [4.1, 0.708, 0], [3.97, 0.773, 0], [3.83, 0.846, 0], [3.7, 0.916, 0], [3.54, 1.005, 0], [3.3, 1.142, 0], [2.95, 1.345, 0], [2.6, 1.547, 0], [2.2, 1.73, 0], [1.85, 1.818, 0], [1.57, 1.803, 0], [1.28, 1.665, 0]], 60), 0.0255, hex("#26292d"), 18);
    lathe(MT, [TB[0], TB[1], -1.43], [TB[0], TB[1], 1.43], [[0, 0.001], [0, TR], [1, TR], [1, 0.001]], STL, 28);
    [-1, 1].forEach(function (sd) { lathe(b, [TB[0], TB[1], sd * 1.375], [TB[0], TB[1], sd * 1.49], [[0, TR], [0.02, 0.045], [0.2, 0.0465], [0.4, 0.0465], [0.6, 0.0465], [0.8, 0.0465], [1, 0.0465]], CLOTH, 28); });      // (its ends go in under the cloth)
    function even(n, r) { for (var R = [], i = 0; i <= n; i++) R.push([i / n, r]); return R; }      // (in short pieces, so the trim to the body's inside keeps them)
    // The black tube between that one and the wall, glossy, in two halves that end at the bracket: each a little forward of it at its outer end. A sleeve and a thinner step at the bracket, a cap
    // with two bright rims at the other end, and a small label on the left one
    (function () {
      function ax(z) { return [-0.47 + 0.063 * Math.max(0, Math.abs(z) - 0.07), 1.585, z]; }
      var GB = sheen("#070809", [["#15171a", [0.5, -0.1, 0], 3], ["#c9ced4", [0.917, -0.36, 0], 90], ["#3d434a", [0.394, -0.917, 0], 40]]), TE = Math.min(1.445, BODY_F.half(-0.4, 1.59) - 0.045);
      [-1, 1].forEach(function (sd) {
        var P = [], k; for (k = 0; k <= 48; k++) P.push(ax(sd * lerp(0.145, TE, k / 48)));
        tube(MT, P, 0.042, GB, 32);
        function ring(z0, z1, prof, col) { lathe(MT, ax(sd * z0), ax(sd * z1), prof, col, 32); }
        ring(0.145, 0.232, [[0, 0.031], [0, 0.0455], [0.05, 0.0475], [0.42, 0.0475], [0.46, 0.0455], [0.54, 0.0455], [0.58, 0.0475], [0.95, 0.0475], [1, 0.0455], [1, 0.041]], function (p, i) { return hex(i > 3 && i < 6 ? "#050506" : "#15171a"); });
        ring(0.07, 0.15, [[0, 0.031], [1, 0.031]], hex("#17191c"));
        ring(TE - 0.026, TE + 0.004, [[0, 0.041], [0, 0.05], [0.1, 0.052], [0.25, 0.052], [0.3, 0.0495], [0.7, 0.0495], [0.75, 0.052], [0.9, 0.052], [1, 0.05], [1, 0.001]], function (p, i) { return hex(i === 4 || i === 5 ? "#26292d" : i > 8 ? "#1b1d20" : "#9da1a5"); });
      });
      sheet(b, 2, 10, function (u, v) { var a = lerp(0.35, -0.5, v), p = ax(lerp(-0.24, -0.36, u)); return [p[0] + 0.0428 * Math.cos(a), p[1] + 0.0428 * Math.sin(a), p[2]]; }, [1, 0, 0], hex("#d7dade"));
    })();
    [0].forEach(function (z) { lathe(MT, [-0.0795, 1.58, z], [-0.0735, 1.579, z], [[0, 0.013], [0.7, 0.013], [1, 0.008], [1, 0.006], [0.4, 0.0055], [0.4, 0.0005]], function (p, k) { return hex(k > 3 ? "#1a1c1e" : "#d5d9dc"); }, 14); });      // (a rivet in the middle of the thick one)
    // The steel bracket: two upright plates from the wall to the thick tube, each with a long opening whose lower end goes round the black tube's bolt like a U; a foot on the wall with two hex
    // bolts in it; and a slot in the wall each side of it
    (function () {
      var O = [[-0.578, 1.441], [-0.47, 1.474], [-0.395, 1.4925], [-0.32, 1.512], [-0.232, 1.534], [-0.1475, 1.5545], [-0.16, 1.585], [-0.155, 1.62], [-0.165, 1.66], [-0.234, 1.68], [-0.31, 1.687], [-0.39, 1.691], [-0.479, 1.697], [-0.54, 1.7], [-0.592, 1.7], [-0.592, 1.65], [-0.592, 1.62], [-0.592, 1.6], [-0.592, 1.585], [-0.592, 1.56], [-0.592, 1.535], [-0.59, 1.51], [-0.588, 1.48]],
        I = [[-0.4935, 1.514], [-0.48, 1.51], [-0.395, 1.533], [-0.32, 1.553], [-0.232, 1.574], [-0.2225, 1.59], [-0.2225, 1.6], [-0.231, 1.637], [-0.231, 1.637], [-0.231, 1.637], [-0.31, 1.646], [-0.39, 1.65], [-0.479, 1.654], [-0.503, 1.648], [-0.503, 1.632], [-0.478, 1.6205], [-0.4525, 1.615], [-0.4397, 1.6025], [-0.435, 1.585], [-0.4397, 1.5675], [-0.455, 1.553], [-0.485, 1.542], [-0.4985, 1.526]],
        N = O.length, PL = hex("#4a4c4e"), ED = hex("#94979a"), WN = norm3([1, 0.033, 0]), i;
      function at(p, z) { return [p[0], p[1], z]; }
      [[-0.076, -0.068], [0.064, 0.072]].forEach(function (q) {
        for (i = 0; i < N; i++) {
          var a = O[i], c = O[(i + 1) % N], e = I[i], f = I[(i + 1) % N];
          MT.quad(at(a, q[0]), at(c, q[0]), at(f, q[0]), at(e, q[0]), [0, 0, -1], PL); MT.quad(at(a, q[1]), at(c, q[1]), at(f, q[1]), at(e, q[1]), [0, 0, 1], PL);
          MT.quad(at(a, q[0]), at(c, q[0]), at(c, q[1]), at(a, q[1]), norm3([c[1] - a[1], a[0] - c[0], 0]), ED);
          if (e !== f && Math.abs(e[0] - f[0]) + Math.abs(e[1] - f[1]) > 1e-6) MT.quad(at(e, q[0]), at(f, q[0]), at(f, q[1]), at(e, q[1]), norm3([e[1] - f[1], f[0] - e[0], 0]), ED);
        }
        // the bolt that holds the black tube to it: a washer and a hex head on the plate's inner side
        var sd = q[0] < 0 ? 1 : -1, z = sd > 0 ? q[1] : q[0];
        lathe(MT, [-0.47, 1.585, z], [-0.47, 1.585, z + sd * 0.004], [[0, 0.0235], [0.8, 0.0235], [1, 0.022], [1, 0.001]], hex("#b4b8bb"), 26); hexNut(MT, [-0.47, 1.585, z + sd * 0.004], [0, 0, sd], 0.0165, 0.013, hex("#dcdfe1"), 0.2);
      });
      sheet(MT, 6, 8, function (u, v) { var y = lerp(1.436, 1.63, u), z = lerp(-1, 1, v) * lerp(0.0765, 0.12, u); return [wallX(y, z) + 0.0065, y, z]; }, WN, hex("#525456"));      // (the foot)
      [[[1.436, -0.0765], [1.436, 0.0765]], [[1.436, -0.0765], [1.63, -0.12]], [[1.436, 0.0765], [1.63, 0.12]]].forEach(function (q) { tube(MT, q.map(function (p) { return [wallX(p[0], p[1]) + 0.0045, p[0], p[1]]; }), 0.0032, ED, 6); });
      [-0.039, 0.039].forEach(function (z) {
        var P = [wallX(1.4585, z) + 0.0065, 1.4585, z]; lathe(MT, P, addScaled(P, WN, 0.004), [[0, 0.0205], [0.7, 0.0205], [1, 0.0192], [1, 0.001]], hex("#c4c8ca"), 26); hexNut(MT, addScaled(P, WN, 0.004), WN, 0.0165, 0.012, hex("#eceeef"), z > 0 ? 0.35 : 0.05);
      });
    })();
    function slotAt(p) { return [wallX(p[1], p[0]) + 0.005, p[1], p[0]]; }
    [[0.151, 0.045, 1.37], [-0.128, 0.036, 1.378]].forEach(function (q) {
      var P = [[q[0] + q[1] + 0.004, WT], [q[0] - q[1] + 0.004, WT]], i, a, r = 0.022;
      for (i = 0; i <= 6; i++) { a = i / 6 * Math.PI / 2; P.push([q[0] - q[1] + r - r * Math.cos(a), q[2] + r - r * Math.sin(a)]); }
      for (i = 0; i <= 6; i++) { a = i / 6 * Math.PI / 2; P.push([q[0] + q[1] - r + r * Math.sin(a), q[2] + r - r * Math.cos(a)]); }
      for (i = 1; i < P.length - 1; i++) b.tri(slotAt(P[0]), slotAt(P[i]), slotAt(P[i + 1]), hex("#050506"), [1, 0, 0]);
    });
    // THE TWO REAR CORNERS. On each side a black rubber ring where the wall folds forward, and a broad black strap (the parachute's) round the ends of the two steel tubes
    (function () {
      var W = hex("#c9cbcb"), K = hex("#101113"), RUB = hex("#1b1c1f"), YL = hex("#d8bf12"), RD = hex("#c8281c");
      [-1, 1].forEach(function (sd) {
        var C = [-0.509, 1.384, sd * 1.41], n = norm3([0.74, -0.24, -sd * 0.63]), i, j;
        lathe(b, addScaled(C, n, -0.006), addScaled(C, n, 0.018), [[0, 0.0575], [0.5, 0.056], [1, 0.047], [1, 0.027], [0.3, 0.024], [0.3, 0.0005]], function (p, k) { return hex(k > 3 ? "#050506" : "#17181a"); }, 28);
        // (the strap goes once round and overlaps in front, under the ceiling. The line is its inner edge, from the end that's tucked in, dark in there, to the one that lies over it)
        var S = bend([[-0.045, 1.7, 1.452], [0.005, 1.694, 1.456], [0.036, 1.668, 1.449], [0.05, 1.63, 1.434], [0.052, 1.59, 1.418], [0.044, 1.55, 1.4], [0.03, 1.51, 1.381], [0.008, 1.465, 1.361], [-0.022, 1.438, 1.353], [-0.065, 1.428, 1.35], [-0.112, 1.442, 1.354], [-0.15, 1.48, 1.364], [-0.17, 1.54, 1.376], [-0.174, 1.61, 1.388], [-0.17, 1.674, 1.399], [-0.155, 1.73, 1.411], [-0.115, 1.762, 1.418], [-0.065, 1.769, 1.423], [-0.01, 1.768, 1.433], [0.03, 1.762, 1.446], [0.058, 1.749, 1.455], [0.07, 1.735, 1.457]], 96), N = S.length, L = ["#505359", "#36383d", "#3d3f45", "#36383d", "#3d3f45", "#36383d", "#3d3f45", "#36383d", "#3f4147"].map(hex);
        if (sd < 0) S = S.map(function (p) { return [p[0], p[1] + 0.036 * (1 - ease01((p[1] - 1.425) / 0.14)), p[2]]; });      // (the left one hangs a little higher)
        // (how far it leans: near the top there's no room to go straight out, so it lies down along the cloth ceiling)
        function room(x, y) { var z = 9, k, a; for (k = -4; k <= 4; k++) { a = k / 4 * Math.PI / 2; z = Math.min(z, BODY_F.half(x, y + 0.036 * Math.sin(a)) - 0.036 * Math.cos(a)); } return z; }
        var WD = 0.098, TILT = S.map(function (p) { var lo = 0, hi = 1.35, k; for (k = 0; k < 7; k++) { var m = (lo + hi) / 2, f = [0.4, 0.7, 1].every(function (q) { return p[2] + q * WD * Math.cos(m) < room(p[0], p[1] - q * WD * Math.sin(m)); }); if (f) hi = m; else lo = m; } return Math.max(hi < 0.02 ? 0 : hi, 0.42 * (1 - ease01((p[1] - 1.44) / 0.1))); });
        for (i = 0; i < 6; i++) TILT = TILT.map(function (v, j) { return Math.max(i < 2 ? v : 0, (TILT[Math.max(0, j - 1)] + 2 * v + TILT[Math.min(N - 1, j + 1)]) / 4); });
        function cloth(i, j, o) {                           // i: across it (0 to 9), j: along it, o: 1 its outer side, -1 its inner one
          var at = function (j) { j = clamp(j, 0, N - 1); var q = i / 9 * WD; return [S[j][0], S[j][1] - q * Math.sin(TILT[j]), S[j][2] + q * Math.cos(TILT[j])]; }, w = norm3([0, -Math.sin(TILT[j]), Math.cos(TILT[j])]), n = norm3(cross3(vsub(at(j + 1), at(j - 1)), w)), e = i === 0 ? -1 : i === 9 ? 1 : 0, p = addScaled(at(j), n, o * (e || j === 0 || j === N - 1 ? 0.002 : 0.0055));
          n = norm3(addScaled([n[0] * o, n[1] * o, n[2] * o], w, e * 0.9)); return { p: [p[0], p[1], sd * p[2]], n: [n[0], n[1], sd * n[2]] };
        }
        for (j = 0; j < N - 1; j++) for (i = 0; i < 9; i++) [1, -1].forEach(function (o) { var A = cloth(i, j, o), B = cloth(i + 1, j, o), C2 = cloth(i + 1, j + 1, o), D = cloth(i, j + 1, o); var k = Math.min(1, 0.3 + j / 22) * (o < 0 && j > N * 0.62 ? 0.35 + 0.75 * ease01((j - N * 0.8) / (N * 0.2)) : 1); [A, B, C2, A, C2, D].forEach(function (v) { b.v(v.p, v.n, shade(L[i], k)); }); });
      });
      // a rubber boot where wires go through the ceiling: a flange, a thick bent neck, and an open mouth. P: its middle line, from the ceiling out
      var PR = smoothCurve([0, 0.3, 0.42, 0.52, 0.58, 0.62, 0.66, 0.71, 0.75, 0.88, 0.95, 1], [0.07, 0.07, 0.0705, 0.067, 0.06, 0.0545, 0.0575, 0.0575, 0.0515, 0.049, 0.046, 0.041]);
      function boot(P, k) {
        var Q = bend(P, 36), m = Q.length - 1, F = Q[m], d = norm3(vsub(F, Q[m - 1]));
        tube(MT, Q, function (t) { return k * PR(t); }, function (t) { return shaded(RUB, t < 0.42 ? 0.85 : 1); }, 30, true);
        lathe(MT, F, addScaled(F, d, -0.03), [[0, 0.041 * k], [-0.1, 0.039 * k], [-0.1, 0.031 * k], [0, 0.0285 * k], [1, 0.027 * k], [1, 0.0005]], function (p, i) { return hex(i < 3 ? "#34373b" : "#060607"); }, 30);
      }
      function part(P, a, c, n) { var o = [], i; for (i = 0; i <= n; i++) { var t = lerp(a, c, i / n) * (P.length - 1), k = Math.min(P.length - 2, Math.floor(t)); o.push(vlerp(P[k], P[k + 1], t - k)); } return o; }      // (a piece of a line)
      // LEFT, the white wires to the wing: one thick cable out of the ring, black tape where it goes on as two wires, tied to the thin tube's end, tape once more, and into the boot
      (function () {
        var P = bend(wirePath(), 108), T = 8 / 18, U = [], k;
        tube(b, part(P, 0, 4.1 / 18, 34), 0.0098, W, 10); tube(b, part(P, 4.05 / 18, 6 / 18, 12), 0.0118, K, 10); tube(b, part(P, 13.25 / 18, 14.25 / 18, 5), 0.0168, K, 12);
        [-1, 1].forEach(function (s) { tube(b, part(P, 5.9 / 18, 1, 74).map(function (p, i) { var t = 5.9 / 18 + (1 - 5.9 / 18) * i / 74, w = t > T && t < 0.62 ? 0.005 * Math.sin((t - T) / (0.62 - T) * Math.PI) : 0; return [p[0], p[1] + s * (0.0078 + w), p[2]]; }), 0.0074, W, 8); });
        // (the tie: a thin black loop round the tube and both wires)
        var d = norm3([0.866, -0.036, 1.362]), A = addScaled([-0.106, 1.606, -1.392], d, 0.052), B = P[48], e1 = vsub(B, A), h, e2; h = dot3(e1, d); e1 = norm3(addScaled(e1, d, -h)); e2 = cross3(d, e1); A = addScaled(A, d, h);
        for (k = 0; k <= 32; k++) { var a = k / 32 * Math.PI * 2, c = Math.cos(a), r = 0.0305 + (c > 0 ? 0.021 * c * c : 0); U.push(addScaled(addScaled(A, e1, r * c), e2, r * Math.sin(a) * (c > 0 ? 1 - 0.25 * c : 1))); }
        tube(b, U, 0.0024, K, 6, true);
        boot([[0.578, 1.701, -1.577], [0.583, 1.678, -1.521], [0.622, 1.691, -1.467], [0.623, 1.699, -1.417]], 1);
      })();
      // RIGHT: the yellow tube, the red one and two white wires, tied together under the steel tubes, up into the boot there
      (function () {
        var Y = bend(PIPES.y, 150), R = bend(PIPES.r, 150), H = bend(PIPES.w, 150), side = H.map(function (p, i) { return norm3(cross3(norm3(vsub(H[Math.min(150, i + 1)], H[Math.max(0, i - 1)])), [0.3, 0.9, 0.3])); });
        tube(b, Y, 0.0104, YL, 14, true); tube(b, R, 0.0104, RD, 14, true);
        [-1, 1].forEach(function (s) { tube(b, H.map(function (p, i) { return addScaled(p, side[i], s * 0.0054); }), 0.005, W, 8, true); });
        tube(b, part(H, 0.02, 0.13, 7), 0.0112, K, 12); tube(b, part(H, 0.36, 0.4, 4), 0.0112, K, 12);      // (black tape on the wires, twice)
        tube(b, part(H, 0.78, 0.99, 26), 0.0104, hex("#d6d6d4"), 12);                                          // (a white sleeve over them at the top)
        // a white label on each tube
        [[Y, 0.566, 0.604, "aoa"], [R, 0.537, 0.573, "pitot"]].forEach(function (q) {
          var P = part(q[0], q[1], q[2], 6); tube(b, P, 0.0111, hex("#e4e5e3"), 14);
          var d = norm3(vsub(P[6], P[0])), e1 = [0.25, -0.9, -0.35], e2; e1 = norm3(addScaled(e1, d, -dot3(e1, d))); e2 = cross3(e1, d);
          sticker(SEATS.more, 6, 6, function (a, c) { var t = lerp(-1.25, 1.25, c), k = a * 6, i = Math.min(5, Math.floor(k)), p = vlerp(P[i], P[i + 1], k - i), n = [0, 1, 2].map(function (m) { return e1[m] * Math.cos(t) + e2[m] * Math.sin(t); }); return { p: addScaled(p, n, 0.0115), n: n }; }, moreUV(q[3], 1));
        });
        // the tie: a black band, loose round all of them, with its small head
        var M = [0.2408, 1.4379, 1.2738], e1 = [0.0412, 0.0056, 0.0108], e2 = [0.0182, -0.0234, 0.0225], U = [], k;
        for (k = 0; k <= 48; k++) { var a = k / 48 * Math.PI * 2; U.push(addScaled(addScaled(addScaled(addScaled(M, e1, Math.cos(a)), e2, Math.sin(a)), [0.0006, -0.0013, -0.0015], Math.cos(2 * a)), [0.0004, -0.0004, -0.0009], Math.sin(2 * a))); }
        var d = norm3(cross3(e1, e2)), HD = [0.2214, 1.4239, 1.2534];
        [-0.0022, 0, 0.0022].forEach(function (o) { tube(b, U.map(function (p) { return addScaled(p, d, o); }), 0.0019, K, 6, true); });
        bar(b, addScaled(HD, d, -0.0065), addScaled(HD, d, 0.0065), 0.013, 0.011, K, norm3(e2));
        boot([[0.473, 1.861, 1.476], [0.473, 1.845, 1.437], [0.473, 1.826, 1.397], [0.473, 1.813, 1.357]], 0.94);
      })();
    })();
    // The parachute (BPRS) handle, as on the user's airplane: a straight red bar through a black block on the thick tube, pointing forward and up a little, a
    // black cable from its back end into the slot in the wall; at its front end the safety pin, with a steel ring and the red "remove before flight" streamer
    var BR = hex("#c8202a"), HZ = 0.32, H0 = [-0.2, 1.542, HZ], H1 = [0.17, 1.647, HZ], HD = norm3(vsub(H1, H0));
    [0.386, 0.424].forEach(function (z) { lathe(b, [TB[0], TB[1], z - 0.013], [TB[0], TB[1], z + 0.013], [[0, TR], [0, 0.057], [1, 0.057], [1, TR]], hex("#1c1e20"), 24); });      // (a black clamp beside the block)
    b.box(-0.112, 1.535, 0.405, 0.05, 0.05, 0.06, hex("#1c1e20")); lathe(MT, [-0.1, 1.532, 0.37], [-0.1, 1.532, 0.444], [[0, 0.001], [0, 0.013], [0.1, 0.014], [0.12, 0.008], [0.86, 0.008], [0.88, 0.0145], [1, 0.0145], [1, 0.001]], hex("#d5d9dc"), 6);
    (function () {
      var P = [[-0.052, 1.52], [-0.045, 1.532], [-0.045, 1.64], [-0.055, 1.652], [-0.175, 1.652], [-0.185, 1.64], [-0.185, 1.53], [-0.175, 1.52]], z0 = 0.254, z1 = 0.374;
      P.forEach(function (p, i) { var q = P[(i + 1) % P.length]; b.quad([p[0], p[1], z0], [q[0], q[1], z0], [q[0], q[1], z1], [p[0], p[1], z1], norm3([(q[1] - p[1]), -(q[0] - p[0]), 0]), hex("#202225")); });
      [[z0, -1], [z1, 1]].forEach(function (e) { for (var i = 1; i < P.length - 1; i++) b.tri([P[0][0], P[0][1], e[0]], [P[i][0], P[i][1], e[0]], [P[i + 1][0], P[i + 1][1], e[0]], hex("#202225"), [0, 0, e[1]]); });
      [0.278, 0.351].forEach(function (z) { screwHead(MT, [-0.045, 1.55, z], [1, 0, 0], 0.0135, 0.007, hex("#dfe3e6"), hex("#33373b")); });
    })();
    lathe(b, H0, H1, [[0, 0.001], [0, 0.019], [0.02, 0.0225], [0.45, 0.0225], [0.47, 0.0235], [0.97, 0.0235], [1, 0.019], [1, 0.001]], BR, 24);
    tube(b, bend([H0, addScaled(H0, HD, -0.05), [-0.33, 1.482, HZ + 0.004], [-0.45, 1.405, HZ + 0.008], [-0.487, 1.386, HZ + 0.006]], 24), 0.0125, hex("#1a1b1d"), 10);
    tube(b, bend([[-0.487, 1.386, HZ + 0.006], [-0.5, 1.381, HZ - 0.012], [-0.53, 1.381, 0.235], [-0.572, 1.392, 0.172], [-0.62, 1.43, 0.15]], 20), 0.0175, hex("#1a1b1d"), 12); ellipsoid(b, [-0.487, 1.386, HZ + 0.004], 0.019, 0.019, 0.019, hex("#1a1b1d"));
    // (the pin, up through the bar's front end; LP: it comes out)
    var PX = [0.139, 1.64, HZ];
    lathe(LP, [PX[0] - 0.01, PX[1] + 0.036, HZ], [PX[0] + 0.012, PX[1] - 0.044, HZ], [[0, 0.001], [0, 0.0055], [0.06, 0.0072], [1, 0.0072]], hex("#e3e6ea"), 12);
    lathe(LP, [PX[0] + 0.007, PX[1] - 0.026, HZ], [PX[0] + 0.0165, PX[1] - 0.06, HZ], [[0, 0.001], [0, 0.0125], [0.75, 0.0125], [1, 0.007], [1, 0.001]], hex("#1a1b1d"), 14);
    var RC = [PX[0] + 0.018, PX[1] - 0.088, HZ + 0.006];
    LP.surf(36, 8, function (u, v) {                                             // its ring
      var a = u * Math.PI * 2, q = v * Math.PI * 2, m = 0.034 + 0.0038 * Math.cos(q);
      return [RC[0] + 0.0038 * Math.sin(q) + 0.25 * m * Math.cos(a), RC[1] + m * Math.sin(a), RC[2] + 0.968 * m * Math.cos(a)];
    }, MET);
    // The streamer: narrow at the ring, wider to its foot, a white border (its shape and letters are in the marks picture). at(t, s): t down it, s feet across
    function streamer(dst, n, at) {
      var R = markUV("rbf"), w = [1, 1, 1], i, j;
      for (i = 0; i < n; i++) for (j = 0; j < 4; j++) [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]].forEach(function (k) { var t = k[0] / n, s = (k[1] / 2 - 1) * streamerHalf(t), q = at(t, s); dst.v(q.p, q.n, w, [R[0] + R[2] * t, R[1] + R[3] * (0.5 + s / 0.13)]); });
    }
    streamer(SEATS.tag, 30, function (t, s) { return { p: [RC[0] + 0.004 + 0.011 * Math.sin(t * 4.2), RC[1] - 0.018 - 0.43 * t, RC[2] - 0.028 + 0.012 * t + s], n: [1, 0, -0.08] }; });
    // The same pin once it's out: lying in the open bin at the panel's right end, its streamer hanging out over the lip
    (function () {
      function on0(dx, dz, up) { return [a[0] + dx, trayY(1, a[0] + dx, z + dz) + up, z + dz]; }      // (a place on the tray's floor)
      var a = lipAt(1, 0.42), z = a[2], P2 = SEATS.pin, path = bend([on0(0.125, 0, 0.01), on0(0.075, 0, 0.018), [a[0] + 0.032, LIP.y1 + 0.004, z], [a[0], LIP.y1 + 0.0145, z], [a[0] - 0.019, LIP.y1 - 0.004, z], [a[0] - 0.021, LIP.y1 - 0.06, z], [a[0] - 0.03, LIP.y1 - 0.15, z], [a[0] - 0.027, LIP.y1 - 0.25, z]], 34);
      function on(u, s, k) { var i = Math.min(33, Math.floor(u * 34)), f = u * 34 - i, p = vlerp(path[i], path[i + 1], f), d = vsub(path[i + 1], path[i]), n = norm3([d[1], -d[0], 0]); if (n[0] > 0 || (Math.abs(n[0]) < 1e-3 && n[1] < 0)) n = [-n[0], -n[1], 0]; return { p: [p[0] + n[0] * k, p[1] + n[1] * k, z + s], n: n }; }
      sheet(P2, 34, 2, function (u, v) { return on(u, (1 - 2 * v) * (streamerHalf(u) - 0.001), 0).p; }, [-1, 0.4, 0], BR);
      streamer(SEATS.pinTag, 34, function (t, s) { return on(t, -s, 0.0035); });
      tube(P2, [on0(0.15, -0.012, 0.009), on0(0.33, -0.07, 0.009)], 0.007, hex("#e3e6ea"), 10);
      P2.surf(28, 8, function (u, v) { var q = u * Math.PI * 2, s = v * Math.PI * 2, m = 0.034 + 0.0038 * Math.cos(s); var p = on0(0.132 + m * Math.cos(q), m * Math.sin(q), 0.006); p[1] += 0.0038 * Math.sin(s); return p; }, MET);
    })();
    // its sticker, on the tube beside it, read looking back
    sticker(SEATS.marks, 1, 10, function (u, v) { var a = lerp(0.42, -1.22, v); return { p: [TB[0] + (TR + 0.0012) * Math.cos(a), TB[1] + (TR + 0.0012) * Math.sin(a), lerp(0.845, 0.645, u)], n: [Math.cos(a), Math.sin(a), 0] }; }, markUV("pull"));
    // Compass, on top of the glareshield in the middle (measured in the user's photo of the panel): a round black case on a foot of its own, a small
    // window in its face with the card turning behind it (M.card), and the paper with its corrections in a black holder in front of its lower part
    var CY0 = COMPASS_Y, CB = hex("#202226"), HB0 = hex("#17181a"), k6, b0 = b.d.length, m0 = SEATS.marks.d.length;
    // (its round side is polished: the sky in it on the left, the light from low outside below that, dark at the bottom)
    var CSKY = [[-90, "#17181a"], [-56, "#2a2724"], [-46, "#6d583a"], [-36, "#c39d5e"], [-22, "#ecd9ac"], [-6, "#f1f3f2"], [18, "#dbe5ee"], [44, "#a3b6c8"], [54, "#8496a8"], [59, "#2b3037"], [70, "#2d333a"], [75, "#c4d1dc"], [90, "#dfe7ee"]].map(function (q) { return [q[0], hex(q[1])]; });
    function drum(p, k) {
      if (k > 9) return CB; if (k < 3) return mix3(hex("#4a463f"), hex("#cbbda4"), clamp(1 - Math.abs(p[1] - CY0 + 0.02) * 6, 0, 1)); var a = Math.atan2(p[1] - CY0, Math.abs(p[2])) * 180 / Math.PI, i = 1; while (i < CSKY.length - 1 && CSKY[i][0] < a) i++;
      return mix3(CSKY[i - 1][1], CSKY[i][1], clamp((a - CSKY[i - 1][0]) / (CSKY[i][0] - CSKY[i - 1][0]), 0, 1));
    }
    lathe(b, [2.852, CY0, 0], [3.098, CY0, 0], [[0, 0.1165], [0.012, 0.119], [0.055, 0.12], [0.06, 0.1165], [0.07, 0.1165], [0.08, 0.12], [0.5, 0.12], [0.68, 0.1175], [0.8, 0.111], [0.9, 0.096], [0.97, 0.068], [1, 0.0005]], drum, 96);
    disc(b, [2.852, CY0, 0], [-1, 0, 0], 0.1166, CB, 96);
    b.box(2.8505, CY0 + 0.084, 0, 0.005, 0.036, 0.088, hex("#1b1d20"));
    b.box(2.915, (0.7775 + CY0 - 0.06) / 2, 0, 0.075, CY0 - 0.06 - 0.7775, 0.178, HB0);
    // its foot
    b.box(2.915, 0.784, 0, 0.08, 0.013, 0.174, HB0);
    [-1, 1].forEach(function (s) {
      lathe(b, [2.915, 0.7775, s * 0.087], [2.915, 0.7905, s * 0.087], [[0, 0.0005], [0, 0.04], [0.85, 0.04], [1, 0.038], [1, 0.0005]], HB0, 22);
      lathe(b, [2.915, 0.7555, s * 0.092], [2.915, 0.7785, s * 0.092], [[0, 0.022], [1, 0.022]], HB0, 14);
      lathe(b, [2.915, 0.7895, s * 0.096], [2.915, 0.805, s * 0.096], [[0, 0.0145], [0.7, 0.0145], [1, 0.0115], [1, 0.0005]], hex("#3a3d41"), 14);
    });
    bar(b, [2.98, CY0 - 0.115, -0.085], [2.98, CY0 - 0.088, -0.137], 0.034, 0.004, hex("#55585c"), [0, 1, 0]);
    // the holder and its paper (its first line is a strip of its own, a little wider)
    b.box(2.839, CY0 - 0.0935, 0, 0.004, 0.106, 0.163, HB0);
    [-1, 1].forEach(function (s) { b.box(2.8325, CY0 - 0.0955, s * 0.0803, 0.013, 0.102, 0.0026, HB0); });
    b.box(2.8325, CY0 - 0.1452, 0, 0.013, 0.0026, 0.1632, HB0);
    k6 = markUV("comp");
    sticker(SEATS.marks, 1, 1, function (u, v) { return { p: [2.8356, CY0 - 0.055 - 0.078 * v, lerp(-0.0725, 0.0725, u)], n: [-1, 0, 0] }; }, [k6[0], k6[1] + k6[3] * 0.145, k6[2], k6[3] * 0.855]);
    sticker(SEATS.marks, 1, 1, function (u, v) { return { p: [2.8332, CY0 - 0.044 - 0.0128 * v, lerp(-0.077, 0.077, u)], n: [-1, 0, 0] }; }, [k6[0], k6[1], k6[2], k6[3] * 0.143]);
    [[b.d, b0], [SEATS.marks.d, m0]].forEach(function (q) { for (var i = q[1]; i < q[0].length; i += 11) { var p = compassAt([q[0][i], q[0][i + 1], q[0][i + 2]]); q[0][i] = p[0]; q[0][i + 1] = p[1]; q[0][i + 2] = p[2]; } });
    return b;
  }

  function wingOnlyModel() {
    var b = new Builder();
    fixedSurface(b, AW, 72, 12, hex("#f4f6f8"));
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
  // Its tip: from above, its front edge curves back in a quarter of an ellipse (over the last `tip` feet, `back` feet to the rear), right to the back edge,
  // which runs on straight. All along that curve the edge is rounded over, `soft` feet in. The flaperons go out to a hand's width before the tip. (From
  // the three-view's top and front, and a photo from under a sister airplane's wing: with its camera worked out, they agree within a third of an inch.)
  var AW = { span: 17.22, le: function (as) { return 2.09 - 0.53 * wingTaper(as); }, c: function (as) { return 3.13 - 0.72 * wingTaper(as); },
             y0: 1.62, rise: 0.035, tt: 0.15, tip: 1.18, back: 2.17, soft: 0.25, camber: 1, hinge: 0.8, inner: 1.55, outer: 17.0 };
  // Near the root its underside hangs lower than a plain section's: deepest over the doors, and up again before the flaperon (measured where the doors' hinges and
  // the pin are mirrored in it, in the user's photo from under the right wing, and at the pin in their photo from the front). How much, at xa of the chord, as feet out
  var ROOT_LOW = smoothCurve([0, 0.05, 0.12, 0.25, 0.36, 0.4575, 0.545, 0.62, 0.7, 0.77, 0.8, 1], [0, 0.012, 0.045, 0.103, 0.14, 0.158, 0.165, 0.152, 0.09, 0.02, 0, 0]);
  function rootLow(xa, as) { return as > 8.8 ? 0 : ROOT_LOW(xa) * (1 - ease01((as - 3.6) / 5.2)); }
  var AT = { span: 3.65, le: function (as) { return -11.62 - 0.155 * as; }, c: function (as) { return 2.02 - 0.242 * as; },
             y0: 3.85, rise: 0, tt: 0.11, tip: 0.5, camber: 0, hinge: 0.62, inner: 0.15, outer: 3.36 };
  // The fin and rudder: y0 (inside the boom) to y1, its chord and front edge at each, and where the
  // rudder starts (0 to 1 of the chord). finSide: a point on its side at height y, xa back.
  var FIN = { y0: -0.15, y1: 3.86, c0: 3.15, c1: 1.7773, l0: -10.76, l1: -11.9922, h0: 0.525, h1: 0.552 };      // (y1: from the user's photo from under the tail)
  function finHalf(x, y) { var u = (y - FIN.y0) / (FIN.y1 - FIN.y0), c = lerp(FIN.c0, FIN.c1, u); return foilThick(clamp((lerp(FIN.l0, FIN.l1, u) - x) / c, 0, 1)) * 0.12 * c; }      // half its thickness
  // The rudder's foot: its sides turn in under it from the height y(x) down to low(x) in the middle (dn: that far). A thin keel stands down from there
  // (t: half its thickness), its lower edge rudderFoot: straight, from its front corner (kx, ky) up to the rounded one at the back (r)
  var RUD = { kx: -12.664, ky: -0.308, t: 0.006, r: 0.055,
              low: smoothCurve([-13.9, -13.853, -13.664, -13.474, -13.28, -13.085, -12.886, -12.685, -12.58, -12.5, -12.4], [0.172, 0.167, 0.1325, 0.094, 0.047, -0.026, -0.131, -0.232, -0.249, -0.255, -0.255]),
              dn: function (x) { return 1.5 * finHalf(x, 0); }, y: function (x) { return RUD.low(x) + RUD.dn(x); } };
  function rudderFoot(x) { return RUD.ky + 0.345 * (RUD.kx - x); }
  // The boom's end: cut off along the hinge line, which leans back. Behind it, below the hinge, a dark gap to the rudder's round front edge: HOLE: the
  // height where it's widest, how far up it goes from there, how wide it is there and (low) under the foot
  var BOOM_X = -12.42, HOLE = { y: -0.085, up: 0.098, w: 0.137, low: 0.045 };
  function boomEnd(y) { return -12.437 - 0.135 * y; }
  function hingeHole(x, y) {                      // > 0 outside that gap (above where it's widest)
    return 0.1 * (Math.pow(Math.pow(Math.max(0, boomEnd(y) - x) / HOLE.w, 2.4) + Math.pow(Math.max(0, y - HOLE.y) / HOLE.up, 2.4), 1 / 2.4) - 1);
  }
  // Half the width of the tail at x, y, where the fin grows out of the boom: one even curve from the boom's widest place up to the fin's side
  function finLE(y) { return lerp(FIN.l0, FIN.l1, (y - FIN.y0) / (FIN.y1 - FIN.y0)); }      // (its front edge at height y)
  function tailHalf(x, y) {
    var s = BODY_F.at(x), f = finHalf(x, y), m = Math.max(f, y < s.cy + s.up ? BODY_F.half(x, y) : 0);
    return Math.max(m, lerp(m, lerp(s.w, f, ease01((y - s.cy) / 0.5)), ease01((finLE(y) - 0.3 - x) / 1)));
  }
  var TAIL_RING = [-12.174, -0.585, -0.11];       // the tiedown ring on the skid plate
  function finSide(y, xa) {
    var u = (y - FIN.y0) / (FIN.y1 - FIN.y0), c = lerp(FIN.c0, FIN.c1, u), le = lerp(FIN.l0, FIN.l1, u);
    return { x: le - xa * c, z: foilThick(xa) * 0.12 * c, hinge: lerp(FIN.h0, FIN.h1, u) };
  }
  // How much higher a wing is `as` feet out: it rises toward the tip, and over the cabin one side runs smoothly into the other
  function liftOut(F, as) { return F.rise * (as < 0.8 ? (as * as / 0.8 + 0.8) / 2 : as); }
  // The cross-section at s (feet from the middle, minus = left), v round it (0 to 1), from the
  // leading edge back to `to` of the chord (1 = all of it, F.hinge = up to the moving part).
  function section(F, s, v, to) {
    var as = Math.abs(s); if (F === AW && as > F.span - F.tip) return tipSection(s, v, to);
    var k = tipRound(s, F.span, F.tip), c0 = F.c(as), c = c0 * k,
      le = F.le(as) - c0 * 0.3 * (1 - k), a = v * Math.PI * 2, xa = to * 0.5 * (1 + Math.cos(a)),
      th = foilThick(xa) * F.tt * c * (to < 1 ? clamp((to - xa) / (F === AW && Math.sin(a) < 0 ? 0.003 : 0.008), 0, 1) : 1),   // closed off at the hinge (under the wing right at it: the gap there is a thin line)
      y = F.y0 + liftOut(F, as) + (Math.sin(a) >= 0 ? 1 : -1) * th + 0.03 * c * 4 * xa * (1 - xa) * F.camber - (F === AW && Math.sin(a) < 0 ? rootLow(xa, as) : 0);
    return [le - xa * c, y, s];
  }
  // The same for the wing's tip (see AW). X: how far behind the front edge's line (the one without the curve)
  function tipHalf(X, as) {                      // half its thickness there
    var c = AW.c(as), z = as - AW.span + AW.tip, a = 0, st = Math.PI / 32, m = 1e9, i, q, nx, nz, w, d, f;
    function far(a) { var p = X - AW.back * (1 - Math.cos(a)), r = z - AW.tip * Math.sin(a); return p * p + r * r; }
    if (X >= AW.back) { a = Math.PI / 2; m = (AW.span - as) * (AW.span - as); }                                             // (behind the curve's end: straight on to the back edge)
    else for (i = 0; i <= 16; i++) if ((q = far(i * Math.PI / 32)) < m) { m = q; a = i * Math.PI / 32; }
    if (X < AW.back) for (i = 0; i < 18; i++) { st /= 2; if (a >= st && (q = far(a - st)) < m) { m = q; a -= st; } else if (a + st <= Math.PI / 2 && (q = far(a + st)) < m) { m = q; a += st; } }
    d = Math.sqrt(m); nx = Math.cos(a) / AW.back; nz = Math.sin(a) / AW.tip; w = nz * nz / (nx * nx + nz * nz);      // (how far in from the curve, and how much that's outward, not forward)
    f = foilThick(Math.min(0.3, d / c)) / foilThick(0.3); d = Math.min(1, d / AW.soft);                                    // (the wing's own nose in front, the rounded edge at the side)
    return foilThick(clamp(X / c, 0.3, 1)) * lerp(f, Math.sqrt(d * (2 - d)), w) * AW.tt * c;
  }
  function tipMid(X, as) { var c = AW.c(as), xa = X / c; return AW.y0 + liftOut(AW, as) + 0.03 * c * 4 * xa * (1 - xa) * AW.camber; }
  function tipSection(s, v, to) {
    var as = Math.abs(s), c = AW.c(as), o = Math.min(1, (as - AW.span + AW.tip) / AW.tip), X0 = AW.back * (1 - Math.sqrt(1 - o * o)), a = v * Math.PI * 2, X = lerp(X0, to * c, 0.5 * (1 + Math.cos(a)));
    return [AW.le(as) - X, tipMid(X, as) + (Math.sin(a) >= 0 ? 1 : -1) * tipHalf(X, as) * (to < 1 ? clamp((to - X / c) / (Math.sin(a) < 0 ? 0.003 : 0.008), 0, 1) : 1), s];
  }
  // A point on its rounded edge: a degrees round the curve (0: where it leaves the front edge, 90: its end), h over the edge (-90 underneath, 90 on top), `out` feet outside it: { p, n }
  function onTip(sd, a, h, out) {
    function at(a, h) {
      a *= D2R; var nx = Math.cos(a) / AW.back, nz = Math.sin(a) / AW.tip, m = Math.sqrt(nx * nx + nz * nz), d = AW.soft * (1 - Math.cos(h * D2R)),
        X = AW.back * (1 - Math.cos(a)) + d * nx / m, as = AW.span - AW.tip + AW.tip * Math.sin(a) - d * nz / m;
      return [AW.le(as) - X, tipMid(X, as) + (h < 0 ? -1 : 1) * tipHalf(X, as), sd * as];
    }
    var n = norm3(cross3(vsub(at(a + 0.5, h), at(a - 0.5, h)), vsub(at(a, h + 1), at(a, h - 1))));
    if (n[2] * sd < 0) n = [-n[0], -n[1], -n[2]];
    return { p: addScaled(at(a, h), n, out || 0), n: n };
  }
  // A flat end on a piece (beside a moving part), so you can't see inside it.
  function capEnd(b, ring, col, side) {
    var ctr = [0, 0, 0];
    ring.forEach(function (p) { ctr[0] += p[0] / ring.length; ctr[1] += p[1] / ring.length; ctr[2] += p[2] / ring.length; });
    for (var i = 0; i < ring.length; i++) b.tri(ctr, ring[i], ring[(i + 1) % ring.length], col, [0, 0, side]);
  }
  function ringAt(nv, fn) { var r = []; for (var j = 0; j < nv; j++) r.push(fn(j / nv)); return r; }
  // The parts that don't move: the middle, the part in front of each moving surface, and the tips.
  function fixedSurface(out, F, NV, nTip, col, cut) {
    var fi = F.inner, fo = F.outer, b = cut ? new Builder() : out, NM = cut ? NV / 2 : NV;      // (NM: points round the middle part)
    function mid(s, v) {                       // (the wing's middle ends at the hinge line: behind it neckSkin carries on)
      if (!cut) return section(F, s, v, 1);
      var j = Math.round(v * NM), h = NM / 2, k = j <= h ? j : NM - j, xa = k < 3 ? NECK_XA - 0.0003 - k * 1e-5 : (NECK_XA - 0.003) * 0.5 * (1 + Math.cos(Math.PI * (k - 2) / (h - 2))),
        w = Math.acos(2 * xa - 1) / (Math.PI * 2), p = section(F, s, w, 1);
      return j === 0 ? [p[0], (p[1] + section(F, s, 1 - w, 1)[1]) / 2, s] : j <= h ? p : section(F, s, 1 - w, 1);      // (its last points close together, so the light runs evenly up to the end)
    }
    b.surf(cut ? 16 : 4, NM, function (u, v) { return mid(lerp(-fi, fi, u), v); }, col);
    // (the wing's tip begins before the flaperon's end: its rows follow the curve there)
    var nc = F === AW ? nTip : 0, sc = F.span - F.tip, a0 = nc ? Math.asin((fo - sc) / F.tip) / D2R : 0, a1 = nc ? Math.asin((fo + 0.012 - sc) / F.tip) / D2R : 0;
    function round(a) { return sc + F.tip * Math.sin(a * D2R); }
    function front(u) { var i = u * (24 + nc); return i <= 24 ? lerp(fi - 0.012, nc ? sc : fo + 0.012, i / 24) : round(a1 * (i - 24) / nc); }
    [-1, 1].forEach(function (sd) {
      b.surf(24 + nc, NV, function (u, v) { return section(F, sd * front(u), v, F.hinge); }, col);
      b.surf(nTip, NV, function (u, v) { return section(F, sd * (nc ? round(lerp(a0, 90, u)) : lerp(fo, F.span, Math.sin(u * Math.PI / 2))), v, 1); }, col);
      capEnd(b, ringAt(NM, function (v) { var p = mid(sd * fi, v), q = mid(sd * fi, (1 - v) % 1); return [p[0] - (cut && v > 0.4 && v < 0.6 ? 0.006 : 0), cut ? lerp(p[1], q[1], 0.012) : p[1], p[2]]; }), cut ? hex("#17191b") : col, sd);      // (the end of the flaperon's gap)
      capEnd(b, ringAt(NV, function (v) { return section(F, sd * fo, v, 1); }), col, -sd);
    });
    if (!cut) return;
    for (var d = b.d, i = 0, y, n; i < d.length; i += 11) if (d[i] > -0.45 && d[i] < -0.15 && Math.abs(Math.abs(d[i + 2]) - 1.56) < 0.07 && Math.abs(d[i + 1] - (y = wingSkin(d[i], d[i + 2], 1))) < 0.05) {      // (by the flaperon's front corner it takes the light as if it went on: not that of its cut end)
      n = norm3([wingSkin(d[i] - 0.01, d[i + 2], 1) - wingSkin(d[i] + 0.01, d[i + 2], 1), 0.02, wingSkin(d[i], d[i + 2] - 0.01, 1) - wingSkin(d[i], d[i + 2] + 0.01, 1)]); d[i + 3] = n[0]; d[i + 4] = n[1]; d[i + 5] = n[2];
    }
    var w = new Builder(), low = new Builder();
    function inside(x, y, z) {                   // (by the height its skin really has there: its pieces are flat, and the edge came out wavy)
      if (x > 1.5 && x < 2.06 && Math.abs(z) < 1.6) { var t = wingSkin(x, z, 1); if (y > (t + wingSkin(x, z, -1)) / 2) y = lerp(t, y, ease01((x - 1.95) / 0.1)); }
      return inCabin(x, y, z);
    }
    var f = memo(inside); clipTris(subdivide(b, function (v, k) { return Math.abs(f(v[0], v[1], v[2])) < 0.35 * k; }, 4), f, -1e9, 0, w);      // (none of it inside the cabin)
    // (the last strip of it, a hair under the windshield's rear corners, is dark like the glass's border: from the seats that's what you see there)
    function under(x, y, z) { return Math.min(x - GLASS_X - 0.002, 2.06 - x, y - 1.7, windowF(x, y, z) - 0.0003); }
    clipTris(w, under, -1e9, 0, out); (function () { var q = new Builder(); clipTris(w, under, 0, 1e9, q); clipTris(q, function (x, y, z) { return windowF(x, y + 0.004, z); }, -1e9, 0.0087, low); })(); recolor(low, hex("#1e2226")); out.d = out.d.concat(low.d);
  }
  // One moving part (sd = -1 left, 1 right), built straight, and its hinge line: a point on it
  // and its direction (pointing right), to turn it about.
  function movingSurface(F, sd, col) {
    var b = new Builder(), h = F.hinge, NV = F === AW ? 32 : 24;
    function pt(s, v) {
      var as = Math.abs(s), c = F.c(as), le = F.le(as), a = v * Math.PI * 2, xl = 0.5 * (1 + Math.cos(a)), xa = h + xl * (1 - h), th = foilThick(h) * F.tt * c * foilThick(xl) * 2 + 0.003 * clamp((xl - 0.85) / 0.15, 0, 1);   // as thick as the hinge, tapering back (not to nothing: a sharp back edge broke up into dots)
      if (F !== AW) return [le - xa * c, F.y0 + F.rise * as + (Math.sin(a) >= 0 ? 1 : -1) * th + 0.03 * c * 4 * xa * (1 - xa) * F.camber, s];
      var w = 2 * Math.min(v, 1 - v), up = v < 0.5 ? 1 : -1; xa = w < 0.75 ? h + (1 - h) * 0.5 * (1 + Math.cos(Math.PI * w / 0.75)) : h; th = foilThick(xa) * F.tt * c + 0.003 * clamp((xa - 0.93) / 0.07, 0, 1); a = Math.max(0, w - 0.75) * Math.PI * 2;   // (the back edge, along the wing's line to the hinge, then round it)
      return [le - xa * c + th * Math.sin(a), F.y0 + F.rise * as + up * th * Math.cos(a) + 0.03 * c * 4 * xa * (1 - xa) * F.camber, s];
    }
    function hingeAt(s) {
      var as = Math.abs(s), c = F.c(as);
      return [F.le(as) - h * c, F.y0 + F.rise * as + 0.03 * c * 4 * h * (1 - h) * F.camber, s];
    }
    var s0 = sd * (F.inner + (F === AW ? 0.025 : 0.05)), s1 = sd * (F.outer - (F === AW ? 0.014 : 0.05));
    b.surf(20, NV, function (u, v) { return pt(lerp(s0, s1, u), v); }, col);
    for (var i = 0; i < 20; i++) b.quad(pt(lerp(s0, s1, i / 20), 0), pt(lerp(s0, s1, (i + 1) / 20), 0), pt(lerp(s0, s1, (i + 1) / 20), 1), pt(lerp(s0, s1, i / 20), 1), [-1, 0, 0], col);
    capEnd(b, ringAt(NV, function (v) { return pt(s0 + (F === AW ? sd * 0.004 : 0), v); }), col, -sd);      // (the flaperon has a dark end rib over it: rib)
    if (F === AW) {
      // The flaperon's outer end, by the wingtip: a dark end rib with a drain hole ringed in red.
      // It's hidden behind the wingtip until the flaperon goes down.
      capEnd(b, ringAt(NV, function (v) { return pt(s1, v); }), hex("#3b3f44"), sd);
      var as1 = Math.abs(s1), c1 = F.c(as1), xa = h + 0.45 * (1 - h),
        dp = [F.le(as1) - xa * c1, F.y0 + F.rise * as1 + 0.03 * c1 * 4 * xa * (1 - xa) * F.camber, s1 + sd * 0.004];
      disc(b, dp, [0, 0, sd], 0.034, hex("#c8262b"), 24);
      disc(b, [dp[0], dp[1], dp[2] + sd * 0.002], [0, 0, sd], 0.0155, hex("#0b0c0d"), 20);
    } else capEnd(b, ringAt(NV, function (v) { return pt(s1, v); }), col, sd);
    var gap = null, rib = null;
    if (F === AW) {                               // (the dark in the gap between its inner end and the body, down in the middle of it: from the end into the body's wall, as far back as they lie close together)
      gap = new Builder();
      rib = new Builder(); capEnd(rib, ringAt(NV, function (v) { return pt(s0, v); }), hex("#141517"), -sd);      // (its inner end is a dark end rib, like the outer one)
      (function () {
        function in2(k, z) { var xa = lerp(h - 0.02, lerp(h, 1, 0.4), k / 12), c = F.c(z); return [F.le(z) - xa * c, F.y0 + F.rise * z + 0.03 * c * 4 * xa * (1 - xa) * F.camber + 0.35 * foilThick(xa) * F.tt * c - 0.002, sd * z]; }
        function inn(k) { return k < 5 ? 1.46 : lerp(1.538, Math.abs(s0), (k - 5) / 11); }      // (it leaves the wall little by little, or its end is a black tick on that)
        for (var k = 0; k < 16; k++) gap.quad(in2(k, Math.abs(s0) + 0.006), in2(k + 1, Math.abs(s0) + 0.006), in2(k + 1, inn(k + 1)), in2(k, inn(k)), [0, 1, 0], hex("#0d0e10"));
      })();
    }
    var axis = norm3(vsub(hingeAt(s1), hingeAt(s0)));
    if (axis[2] < 0) axis = [-axis[0], -axis[1], -axis[2]];
    return { b: b, p: hingeAt(s0), axis: axis, gap: gap, rib: rib, s0: s0 };
  }
  // The tailplane, the elevator with its U-piece, and the tops of the fin and the rudder (from the user's preflight video, and their photo from under
  // N388EA's tail). A place on them: d feet behind the hinge line (minus = ahead of it), `as` feet out. The tip is shaped like the wing's, but ends in a sharp
  // back corner. Its outermost piece belongs to the elevator: a seam runs from the end of the hinge gap (AT.outer) forward and a little in, to the front edge.
  // ELEV: mouth = the opening round the rudder's top, its edge from the middle of its front out and back along the elevator's slanting inner end; seam = where
  // the U-piece meets the elevator; slot = half as long as the open slot on top; tab = the wider strip on the back edge: inner front and back corner, outer back and front one
  var ELEV = { tip: 2.95, slot: 0.225, front: 0.06, low: 0.035, slant: 0.235,
               mouth: [[0.205, 0], [0.208, 0.045], [0.224, 0.092], [0.264, 0.13], [0.335, 0.163], [0.42, 0.203], [0.5, 0.25], [0.56, 0.29], [0.731, 0.397]],
               seam: [[0.064, 0.168], [0.12, 0.186], [0.25, 0.236], [0.35, 0.277], [0.42, 0.298], [0.49, 0.306], [0.54, 0.3], [0.557, 0.2965]],
               tab: [0.397, 0.485, 0.95, 1.015], tabLen: 0.14 };
  var TAILTOP = { cut: 3.69, fin: 3.745, nose: 0.142, front: 3.925, back: 3.862, r: 0.075 };      // the heights of: the lower part's end, the fin's top behind the tailplane, the rudder's top in front and at the back; nose: the rudder's front edge there; r: how round its top is
  function tailX(d, as) { return AT.le(as) - AT.hinge * AT.c(as) - d; }
  function tailNose(as) { return AT.c(AT.span) * Math.pow(clamp((as - ELEV.tip) / (AT.span - ELEV.tip), 0, 1), 1.75); }      // how far back from its straight line the front edge is
  function tailHalfY(d, as) {                    // half its thickness
    var c = AT.c(as), X = tailNose(as), l = Math.max(1e-5, c - X), q = clamp((AT.hinge * c + d - X) / l, 0, 1);
    return foilThick(q) * AT.tt * l + 0.006 * clamp((q - 0.85) / 0.15, 0, 1) * clamp(l / 0.12, 0, 1);      // (its back edge isn't sharp)
  }
  function tailNormal(d, as, sd) {               // which way its top faces there
    var e = 0.004, a = (tailHalfY(d + e, as) - tailHalfY(d - e, as)) / (2 * e), c = (tailHalfY(d, as + e) - tailHalfY(d, Math.max(0, as - e))) / (as < e ? as + e : 2 * e); return norm3([a, 1, -c * sd]);
  }
  function tailFixed(b, col) {
    var S = [0, 0.6, 1.4, 2.2, 2.75, 2.95, 3.05, 3.14, 3.21, 3.27, 3.32, AT.outer], BK = hex("#0a0b0d"), ST = hex("#b4babf"), NU = 2 * (S.length - 1), NV = 36, i;
    S = S.slice(1).reverse().map(function (s) { return -s; }).concat(S);
    function pt(s, v) {                          // v: from the gap on top, round the front edge, to the gap underneath
      var as = Math.abs(s), z = as, w = clamp((as - 2.75) / (AT.outer - 2.75), 0, 1), q = 1 - Math.sin(Math.PI * v), d, k;
      for (k = 0; k < 4; k++) { d = (AT.hinge * AT.c(z) - tailNose(z)) * (q - 1); z = as + w * ELEV.slant * d; }
      return [tailX(d, z), AT.y0 + (v <= 0.5 ? 1 : -1) * tailHalfY(d, z), s < 0 ? -z : z];
    }
    turned(b, NU, NV, function (u, v, i) { return pt(S[i], v); }, function () { return col; }, 1, true);
    for (i = 0; i < NU; i++) {                   // (its back, in the gap: dark)
      var A = pt(S[i], 0), B = pt(S[i + 1], 0), h = tailHalfY(0, Math.abs(S[i])) - 0.003, k = tailHalfY(0, Math.abs(S[i + 1])) - 0.003;
      b.quad([A[0], AT.y0 + h, A[2]], [B[0], AT.y0 + k, B[2]], [B[0], AT.y0 - k, B[2]], [A[0], AT.y0 - h, A[2]], [-1, 0, 0], BK);
    }
    [-1, 1].forEach(function (sd) {
      capEnd(b, ringAt(NV, function (v) { return pt(sd * AT.outer, v); }), hex("#8f8d88"), sd);
      (function () {
        var z = AT.outer, f = 0, k, P; for (k = 0; k < 5; k++) { f = tailNose(z) - AT.hinge * AT.c(z); z = AT.outer + ELEV.slant * f; }
        P = [f + 0.012, f * 0.75, f * 0.5, f * 0.25, 0].map(function (d) { return [d, AT.outer + ELEV.slant * d]; });
        for (k = 0; k < 4; k++) { var p = P[k], q = P[k + 1], w = k ? 0.02 : 0.012; b.quad([tailX(p[0], p[1]), AT.y0, sd * (p[1] - w)], [tailX(q[0], q[1]), AT.y0, sd * (q[1] - 0.02)], [tailX(q[0], q[1]), AT.y0, sd * (q[1] + 0.02)], [tailX(p[0], p[1]), AT.y0, sd * (p[1] + w)], [0, 1, 0], hex("#8d9398")); }
      })();      // (so you don't see through the seam)
      [0.62, 1.5, 2.4, 3.27].forEach(function (s) { var y = AT.y0 - tailHalfY(0, s); b.box(tailX(0.017, s), y + 0.021, sd * s, 0.034, 0.03, 0.045, s > 3 ? ST : hex("#4e5357")); });      // the hinges in the gap (only the outer one is bright, the others hardly show: the gap reads as one black line)
    });
  }
  // One half of the elevator (sd = -1 left, 1 right), built straight, with its half of the U-piece; like movingSurface it gives its hinge line too
  function elevatorHalf(sd, col) {
    var b = new Builder(), E = ELEV, Y = AT.y0, BK = hex("#0a0b0d"), N = E.mouth.length - 1, I = E.mouth.map(function (q, i) { return i; }),
      MD = smoothCurve(I, E.mouth.map(function (q) { return q[0]; })), MZ = smoothCurve(I, E.mouth.map(function (q) { return q[1]; })), O = AT.outer,
      S = [0, 0.22, 0.24, 0.42, 0.6, 1.05, 1.9, 2.7, 3, 3.18, O - 0.035, O - 0.022, O], A = [0.075, 0.11, 0.145], Q = [0, 0.35, 0.7, 1.05, 1.4, 1.75, 2.15, 2.6, 3.1, 3.7, 4.3, 5, 5.7, 6.4, 7, 7.3, 7.65, 8], K = 6;
    function back(as) { return (1 - AT.hinge) * AT.c(as); }
    function at(d, z, tb) { var n = tailNormal(d, z, sd); return { p: [tailX(d, z), Y + tb * tailHalfY(d, z), sd * z], n: [n[0], tb * n[1], n[2]] }; }
    function patch(P, c) {
      for (var i = 0; i < P.length - 1; i++) for (var j = 0; j < P[0].length - 1; j++) [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]].forEach(function (k) { var q = P[k[0]][k[1]]; b.v(q.p, q.n, c); });
    }
    function out(zi, s) { return s < 0.6 ? zi + s * (0.6 - zi) / 0.6 : s; }                 // (the columns: from zi out)
    // round the opening its edge is as round as it is thick; r: how far in that goes
    function rim(q, tb) {
      var e = 0.02, a = Math.max(0, q - e), c = Math.min(N, q + e), t = norm3([MD(c) - MD(a), 0, MZ(c) - MZ(a)]), w = ease01((q - 5) / 3), n = norm3([lerp(-t[2], -0.092, w), 0, lerp(t[0], 1, w)]), r = lerp(0.062, 0.03, ease01((q - 4) / 4)), R = [], k, f, d, z, g;
      if (q < 1e-6) n = [-1, 0, 0];
      for (k = 0; k <= K; k++) {
        f = k / K * Math.PI / 2; d = MD(q) + n[0] * r * (1 - Math.cos(f)); z = Math.max(0, MZ(q) + n[2] * r * (1 - Math.cos(f))); g = at(d, z, tb);
        var h = tailHalfY(d, z), m = norm3([n[0] * Math.cos(f) * h + g.n[0] * Math.sin(f) * r, g.n[1] * Math.sin(f) * r, -sd * n[2] * Math.cos(f) * h + g.n[2] * Math.sin(f) * r]);
        R.push({ p: [g.p[0], Y + tb * h * Math.sin(f), g.p[2]], n: k === K ? g.n : m, d: d, z: z });
      }
      return R;
    }
    [1, -1].forEach(function (tb) {
      function front(z) { return tb > 0 ? lerp(E.front, z > O - 0.03 ? 0.004 : 0.02, clamp((z - E.slot) / 0.012, 0, 1)) : E.low; }      // (its end lies under the tape's)
      var F = S.map(function (z) { return at(front(z), z, tb); }), G = Q.map(function (q) { return rim(q, tb); }), D0 = G[0][K].d;
      // from its front edge back to the opening, then beside that, row by row
      patch([F].concat(A.filter(function (d) { return d < D0 - 0.01; }).map(function (d) { return S.map(function (z) { return at(d, z, tb); }); })).concat([S.map(function (z) { return at(D0, z, tb); })]), col);
      patch(G, col);
      patch(G.map(function (R) { var e = R[K], t = e.d / back(e.z), w = ease01((t - 0.2) / 0.3); return S.map(function (s) { var z = out(e.z, s); return at(lerp(e.d, t * back(z), w), z, tb); }); }), col);
      // its front edge, and dark from there down into the gap
      patch([F.map(function (q) { return { p: q.p, n: [1, 0, 0] }; }), F.map(function (q) { return { p: [q.p[0], q.p[1] - tb * 0.012, q.p[2]], n: [1, 0, 0] }; })], hex("#d4d8dc"));
      patch([F.map(function (q) { return { p: [q.p[0], q.p[1] - tb * 0.012, q.p[2]], n: [0.7, tb * 0.7, 0] }; }), S.map(function (z) { return { p: [tailX(0.006, z), Y + tb * 0.4 * tailHalfY(0, z), sd * z], n: [0.7, tb * 0.7, 0] }; }), S.map(function (z) { return { p: [tailX(0.003, z), Y, sd * z], n: [1, 0, 0] }; })], BK);
      // the seam between the U-piece and the elevator: a hair
      var L = E.seam, i;
      var SD = smoothCurve(L.map(function (q, i) { return i; }), L.map(function (q) { return q[0]; })), SZ = smoothCurve(L.map(function (q, i) { return i; }), L.map(function (q) { return q[1]; })), P = [[], []];
      for (i = 0; i <= 28; i++) { var u = i / 28 * (L.length - 1), a = Math.max(0, u - 0.05), c = Math.min(L.length - 1, u + 0.05), t = norm3([SD(c) - SD(a), 0, SZ(c) - SZ(a)]); [-1, 1].forEach(function (f, k) { var g = at(SD(u) - f * t[2] * 0.0023, SZ(u) + f * t[0] * 0.0023, tb); g.p[1] += tb * 0.0035 - (i > 25 ? tb * (i - 25) * 0.0042 : 0); P[k].push(g); }); }
      patch(P, hex("#aab0b5"));
    });
    // its back edge, and the wider strip on it: thin, bent down a little
    [[E.tab[0], 1.9], [1.9, 3], [3, AT.span - 0.02]].forEach(function (q) { var a = q[0], c = q[1], h = tailHalfY(back(a), a), k = tailHalfY(back(c), c); b.quad([tailX(back(a), a), Y + h, sd * a], [tailX(back(c), c), Y + k, sd * c], [tailX(back(c), c), Y - k, sd * c], [tailX(back(a), a), Y - h, sd * a], [-1, 0, 0], col); });
    (function () {
      // (white just under two joints where the pieces' corners don't meet: along the wider strip's front, and where the tip begins; the ground flickered through there)
      [1, -1].forEach(function (tb) {
        function under(d, z) { var q = at(d, z, tb); q.p[1] -= tb * 0.002; return q; }
        var J = [0.03, 0.15, 0.3, 0.44].map(function (d) { return [under(d, O - 0.012), under(d, O + 0.012)]; }), z = [0.42, 0.6, 0.8, 1.005];
        patch(J.concat([[under(back(O - 0.012) - 0.0005, O - 0.012), under(back(O + 0.012) - 0.0005, O + 0.012)]]), col);
        patch([z.map(function (a) { return under(back(a) - 0.02, a); }), z.map(function (a) { var q = under(back(a), a); q.p[0] -= 0.012; q.p[1] -= 0.0013; return q; })], col);
      });
      var T = E.tab, h = 0.0062, dy = -0.013, P = [[back(T[0]), T[0], 0], [back(T[1]) + E.tabLen, T[1], dy], [back(T[2]) + E.tabLen, T[2], dy], [back(T[3]), T[3], 0]].map(function (q) { return [tailX(q[0], q[1]), Y + q[2], sd * q[1]]; });
      function up(p, k) { return [p[0], p[1] + k * h, p[2]]; }
      [1, -1].forEach(function (k) { b.quad(up(P[0], k), up(P[1], k), up(P[2], k), up(P[3], k), norm3([k * dy / E.tabLen, k, 0]).map(function (v, i) { return i ? v : -Math.abs(v) * k; }), col); });
      for (var i = 0; i < 3; i++) { var A = P[i], B = P[i + 1], n = norm3([-(B[2] - A[2]) * sd, 0, (B[0] - A[0]) * sd]); b.quad(up(A, 1), up(B, 1), up(B, -1), up(A, -1), n, col); }
    })();
    // the tip: from the seam out it's all elevator
    (function () {
      var S = [O, 3.4, 3.44, 3.49, 3.54, 3.59, 3.625, AT.span - 0.001], NV = 30, R;
      function pt(as, v) {                       // v: from the back edge on top, round the front, to the back edge underneath
        var z = as, w = (AT.span - as) / (AT.span - O), q = 1 - Math.sin(Math.PI * v), d, k, X;
        for (k = 0; k < 4; k++) { X = tailNose(z); d = X + (AT.c(z) - X) * q - AT.hinge * AT.c(z); z = as + w * (d < 0 ? ELEV.slant * d + 0.005 * clamp(-d / 0.004, 0, 1) : 0); }
        return [tailX(d, z), Y + (v <= 0.5 ? 1 : -1) * tailHalfY(d, z), sd * z];
      }
      turned(b, S.length - 1, NV, function (u, v, i) { return pt(S[i], v); }, function () { return col; }, sd, true);
      R = ringAt(60, function (v) { return pt(O, v); }).filter(function (p) { return p[0] > tailX(0, O) + 0.0005; }); capEnd(b, R, hex("#8f8d88"), -sd);
    })();
    var p0 = [tailX(0, 0), Y, 0], axis = norm3(vsub([tailX(0, O), Y, sd * O], p0)); if (axis[2] < 0) axis = [-axis[0], -axis[1], -axis[2]];
    return { b: b, p: p0, axis: axis };
  }
  // The outline of the elevator's half for its marks, and of the U-piece: [d, as] all round
  function elevatorOutline() {
    var T = ELEV.tab, L = ELEV.tabLen; function k(as) { return (1 - AT.hinge) * AT.c(as); }
    return [[0.02, 0.235], [0.02, AT.outer], [0, AT.outer]].concat([3.44, 3.54, 3.6].map(function (a) { return [Math.max(-0.4, tailNose(a) - AT.hinge * AT.c(a)), a]; }), [[k(3.65), 3.65], [k(T[3]), T[3]], [k(T[2]) + L, T[2]], [k(T[1]) + L, T[1]], [0.56, 0.3], [0.42, 0.298], [0.25, 0.236], [0.06, 0.18]]);
  }
  // The white light on top of the rudder, right behind the open slot (from the user's preflight video): a clear drop full of little facets in a green rim, round in
  // front, a point at the back. grow: that much bigger all round and all of one color (the light on)
  var TAILLIGHT = { front: 0.192, mid: 0.284, back: 0.462, w: 0.086, h: 0.106 };
  function tailLight(b, grow, col) {
    var L = TAILLIGHT, N = 36, M = 9, i, j, G = grow || 0;
    function line(a, k, o) {                      // a: round it from its front, k: how much of its size, o: feet outside that
      var c = Math.cos(a), d = c > 0 ? L.mid - (L.mid - L.front) * c : L.mid - (L.back - L.mid) * c, z = L.w * Math.sin(a) * (c > 0 ? 1 : 1 - 0.5 * Math.pow(-c, 1.4));
      return [tailX(L.mid + (d - L.mid) * k + (c > 0 ? -1 : 1) * Math.abs(c) * o, 0), z * k + Math.sin(a) * o];
    }
    function base(x) { return lerp(TAILTOP.front, TAILTOP.back, (tailX(TAILTOP.nose, 0) - x) / 0.77) - 0.006; }
    function dome(i, j) { var f = j / M * Math.PI / 2, a = i / N * Math.PI * 2, q = line(a, Math.cos(f), G * Math.cos(f)); return [q[0], base(q[0]) + 0.02 + (L.h + G) * Math.sin(f), q[1]]; }
    var MID = [tailX(L.mid, 0), base(tailX(L.mid, 0)), 0];
    for (i = 0; col && i < N; i++) for (j = 0; j < M; j++) b.quad(dome(i, j), dome(i + 1, j), dome(i + 1, j + 1), dome(i, j + 1), [0, 1, 0], col);
    if (col) return;
    // (pressed glass: a honeycomb of little round beads, each pale in its middle and darker round it. They glitter silvery low down, over the reflector)
    function out(p, c) { var n = norm3([(p[0] - MID[0]) * 0.75, p[1] - MID[1], p[2] - MID[2]]), d; if (!c) return n; d = vsub(p, c); return vlen(d) < 1e-6 ? n : norm3(addScaled(n, norm3(d), 0.42)); }
    for (j = 0; j < M; j++) for (i = 0; i < N; i++) {
      var o = i + (j % 2) / 2, C = dome(o + 0.5, j + 0.5), B = [[o, j], [o + 0.5, j], [o + 1, j], [o + 1, j + 1], [o + 0.5, j + 1], [o, j + 1]].map(function (q) { return dome(q[0], q[1]); }),
        f = (j + 0.5) / M, h = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453, g = mix3(hex("#5f9d84"), hex("#86a197"), ease01(f / 0.55)), s = ease01((f - 0.04) / 0.14) * (1 - 0.8 * ease01((f - 0.42) / 0.35)); h -= Math.floor(h);
      var c0 = mix3(mix3(g, hex("#ffffff"), 0.22), hex("#fdfdf5"), s * (0.35 + 0.65 * h)), c1 = mix3(mix3(g, hex("#4a6c60"), 0.4), hex("#a3b5a8"), s * 0.6);
      for (var k = 0; k < 6; k++) { var p = B[k], q = B[(k + 1) % 6]; b.v(C, out(C), c0); b.v(p, out(p, C), c1); b.v(q, out(q, C), c1); }
    }
    var R1 = hex("#4d8b74"), R2 = hex("#7db39d"), O = [[0.004, -0.045], [0.0095, -0.004], [0.0095, 0.012], [0.004, 0.019], [-0.004, 0.02]];
    for (i = 0; i < N; i++) for (j = 0; j < 4; j++) {
      var Q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(function (k) { var e = O[k[1]], a = k[0] / N * Math.PI * 2, q = line(a, 1, e[0]); return { p: [q[0], base(q[0]) + e[1], q[1]], n: norm3([(Math.cos(a) > 0 ? 1 : 0.6) * Math.cos(a), j > 1 ? 0.8 : 0, Math.sin(a)]) }; });
      [0, 1, 2, 0, 2, 3].forEach(function (k) { b.v(Q[k].p, Q[k].n, j ? j > 1 ? R2 : R1 : hex("#eef1f3")); });      // (its foot is white, a seat on the rudder)
    }
    [L.back - 0.012, L.front - 0.004].forEach(function (d) { var x = tailX(d, 0); screwHead(b, [x, base(x) + 0.014, 0], [0, 1, 0], 0.013, 0.012, hex("#c9cfd3"), hex("#6d757b")); });
  }
  // The rudder's top, up through the opening, and the fin's top behind the tailplane
  function tailTop(b, col) {
    var T = TAILTOP, BK = hex("#0a0b0d"), y0 = T.cut, xn = tailX(T.nose, 0), xh = finSide(T.fin, 0).hinge, XH, i;
    function te(y) { return finLE(y) - lerp(FIN.c0, FIN.c1, (y - FIN.y0) / (FIN.y1 - FIN.y0)); }
    // the rudder: stations from its front edge back, across from low on its left side over the top to low on its right side
    var xb = te(3.8);
    turned(b, 26, 30, function (u, v) {
      var s = (xn - xb) * (u < 0.35 ? 0.1 * (1 - Math.cos(u / 0.35 * Math.PI / 2)) : lerp(0.1, 1, (u - 0.35) / 0.65)), k = Math.min(1, s / 0.085), f = Math.sqrt(Math.max(0, 1 - (1 - k) * (1 - k))),
        t = s / (xn - xb), H = lerp(T.front, T.back, t) - 0.03 * (1 - f), x = xn - s, w0 = Math.max(0.0035, finHalf(x, 3.8)) + 0.02 * (1 - ease01((s - 0.2) / 0.35)), r = Math.min(T.r, w0 * 1.4 + 0.012), a, y, z, w;
      y = v < 0.2 ? lerp(y0, H - r, v / 0.2) : v > 0.8 ? lerp(y0, H - r, (1 - v) / 0.2) : H - r; w = (Math.max(0.0035, finHalf(x, y)) + 0.02 * ease01((y - y0) / 0.13) * (1 - ease01((s - 0.2) / 0.35))) * f + 0.0004;
      if (v < 0.01 || v > 0.99) y -= 0.006;      // (a hair of overlap with the part below, or a thin line shows between the two)
      if (v < 0.2) z = -w; else if (v > 0.8) z = w; else { a = clamp((v - 0.2) / 0.6, 0, 1) * Math.PI; y = H - r + r * Math.pow(Math.max(0, Math.sin(a)), 0.85); z = -w * (Math.cos(a) < 0 ? -1 : 1) * Math.pow(Math.abs(Math.cos(a)), 0.85); }
      return [x + (y - 3.8) * 0.035 * t, y, z];
    }, function () { return col; }, 1, true);
    b.quad([xb, y0, 0.0039], [xb, T.back - 0.012, 0.0039], [xb, T.back - 0.012, -0.0039], [xb, y0, -0.0039], [-1, 0, 0], col);
    // the fin: up to the tailplane, its back top corner free, closed on top; black behind it
    XH = finSide(y0, 0); XH = XH.x - XH.hinge * lerp(FIN.c0, FIN.c1, (y0 - FIN.y0) / (FIN.y1 - FIN.y0)); xh = finSide(T.fin, finSide(T.fin, 0).hinge).x;
    var fr = 0.32, X = []; for (i = 0; i <= 22; i++) X.push(Math.pow(i / 22, 2));
    [1, -1].forEach(function (sd) {
      turned(b, 22, 2, function (u, v, i, j) { var y = lerp(y0, T.fin + 0.05 * ease01((0.9 - X[i]) / 0.06), v), l = finLE(y), h = lerp(XH, xh, v), x = lerp(l, h, X[i]); return [x, y, sd * finHalf(x, y)]; }, function () { return col; }, -sd, true);
      b.quad([XH, y0, 0], [XH, y0, sd * finHalf(XH, y0)], [xh, T.fin, sd * finHalf(xh, T.fin)], [xh, T.fin, 0], [-1, 0, 0], BK);
      for (i = 18; i < 22; i++) { var a = lerp(finLE(T.fin), xh, X[i]), c = lerp(finLE(T.fin), xh, X[i + 1]); b.quad([a, T.fin, 0], [c, T.fin, 0], [c, T.fin, sd * finHalf(c, T.fin)], [a, T.fin, sd * finHalf(a, T.fin)], [0, 1, 0], BK); }      // (its top, under the elevator: dark)
    });
    // a creamy tape over the corner between the fin and the tailplane, both sides, up to the hinge gap
    [1, -1].forEach(function (sd) {
      function under(d, z) { return AT.y0 - tailHalfY(d, z); }
      var x0 = finLE(3.75) - 0.05, x1 = tailX(-0.02, 0), C = [hex("#bdb59b"), hex("#efe9d6"), hex("#e6dec6"), hex("#ece5cf"), hex("#bdb59b")], n = 26;
      function row(x, i) {
        var d = tailX(0, 0) - x, y = under(d, 0.05), z = finHalf(x, y), e = i % 2 ? 0.002 : 0;
        return [[y - 0.068 - e, finHalf(x, y - 0.068) + 0.003], [y - 0.064 - e, finHalf(x, y - 0.064) + 0.0045], [y - 0.02, z + 0.0055], [under(d, z + 0.018) - 0.006, z + 0.018], [under(d, z + 0.05) - 0.0045, z + 0.05], [under(d, z + 0.054) - 0.003, z + 0.054]].map(function (q) { return [x, q[0], sd * q[1]]; });
      }
      for (var i = 0; i < n; i++) {
        var A = row(lerp(x0, x1, i / n), i), B = row(lerp(x0, x1, (i + 1) / n), i + 1);
        for (var j = 0; j < 5; j++) b.quad(A[j], B[j], B[j + 1], A[j + 1], j < 2 ? [0, 0, sd] : j === 2 ? [0, -0.6, 0.8 * sd] : [0, -1, 0], C[j]);
      }
    });
    // (what's between them, under the U-piece's front: dark)
    var bx = tailX(0.05, 0); b.box((bx + xn - 0.02) / 2, y0 + 0.05, 0, bx - xn + 0.02, 0.1, 0.1, BK);
    for (i = 0; i < 6; i++) { var e = lerp(XH, xn - 0.09, i / 6), g = lerp(XH, xn - 0.09, (i + 1) / 6), p = finHalf(e, y0) - 0.0005, q = finHalf(g, y0) - 0.0005; if (!i) { e += 0.006; } b.quad([e, y0 + 0.0008, -p], [g, y0 + 0.0008, -q], [g, y0 + 0.0008, q], [e, y0 + 0.0008, p], [0, 1, 0], BK); }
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
  var PROP_HUB = [6.573, NOSE.y, 0];
  // A two-blade propeller for Builder.surf, centered at o, turning round the X axis. u goes from
  // one blade tip to the other, v round the blade. Narrow at the hub, widest a third of the way
  // out, rounded tips, and twisted like a real propeller.
  // (measured on the user's photo from in front, from both blades at once, for the 2.7 ft blade: from its middle line to the leading and to the trailing edge, and its twist, degrees;
  // further out the twist comes from the propeller's type, 18 degrees at three quarters of the way out; its thickness at the root from the cut in the spinner)
  var BLADE = {
    lead: smoothCurve([0, 0.4, 0.45, 0.5, 0.55, 0.6, 0.66, 0.72, 0.9, 1.15, 1.45, 1.7, 2.2, 2.55, 2.7], [0.224, 0.211, 0.198, 0.185, 0.174, 0.166, 0.162, 0.161, 0.163, 0.16, 0.163, 0.152, 0.135, 0.113, 0.1]),
    trail: smoothCurve([0, 0.4, 0.5, 0.55, 0.6, 0.72, 0.9, 1.15, 1.45, 1.7, 2.2, 2.55, 2.7], [0.216, 0.226, 0.231, 0.225, 0.2165, 0.2165, 0.21, 0.203, 0.198, 0.187, 0.166, 0.136, 0.119]),
    thick: smoothCurve([0, 0.45, 0.6, 0.8, 1.5, 2.4, 2.7], [0.076, 0.0705, 0.0585, 0.0465, 0.037, 0.02, 0.014]),
    twist: smoothCurve([0, 0.4, 0.6, 0.8, 1, 1.2, 1.4, 1.6, 2.03, 2.7], [48.5, 48, 43.2, 36.6, 29, 24.3, 22, 20.5, 18, 14])
  };
  function bladeShape(R, ay) {                   // at ay feet out: from its middle line to each edge, its thickness in front, its twist; k: which half is the fuller one, d: how far its leading edge hangs back
    var r = ay * 2.7 / R, k = tipRound(ay, R, 0.2), t = Math.max(k, 0.25), L = BLADE.lead(r) * k, T = BLADE.trail(r) * k;
    return { L: L, T: T, w: Math.max(L, T), th: BLADE.thick(r) * t, tw: BLADE.twist(r) * D2R, k: lerp(-0.2, 0.35, ease01((r - 0.5) / 0.45)), d: 0.018 * (1 - ease01((r - 0.5) / 0.4)) };
  }
  // A place on the upper blade (f = 1) or the lower one (-1), ay feet out: a = 0 in the middle of its front, a quarter turn at the leading edge,
  // half a turn at the back (rounded in front, flatter behind). out: how far off it
  function onBlade(R, f, ay, a, out) {
    var q = bladeShape(R, ay), c = Math.cos(a), sn = Math.sin(a), g = out || 0, z = (sn > 0 ? q.L : q.T) * sn + g * sn, x = q.th * c * (1 + q.k * sn) * (c < 0 ? 0.5 : 1) - (sn > 0 ? q.d * sn * sn : 0) + g * c,
      ct = Math.cos(q.tw), st = Math.sin(q.tw);
    return [x * ct + z * st, f * ay, f * (z * ct - x * st)];
  }
  function bladeFace(R, f, y, a, out) {          // the same place, and which way the blade faces there (from its neighbours)
    var h = 0.004, p = onBlade(R, f, y, a, out), u = vsub(onBlade(R, f, y + h, a, out), onBlade(R, f, y - h, a, out)), v = vsub(onBlade(R, f, y, a + 0.02, out), onBlade(R, f, y, a - 0.02, out)),
      n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = vlen(n) || 1;
    return { p: p, n: [n[0] / l, n[1] / l, n[2] / l] };
  }
  function bladeSurf(R, o) {
    return function (u, v) {                     // (its rows closest together where it leaves the spinner and at its tip)
      var w = Math.abs(2 * u - 1), t = Math.max(0, (w - 1 / 28) * 28 / 27), y = w < 1 / 28 ? 11.2 * w : 0.4 + (R - 0.4) * t * (0.45 + t * (2.1 - 1.55 * t)), p = onBlade(R, u < 0.5 ? -1 : 1, y, v * Math.PI * 2);
      return [o[0] + p[0], o[1] + p[1], o[2] + p[2]];
    };
  }
  function propBlade(nu, nv) {
    var b = new Builder();
    b.surf(nu, nv, bladeSurf(2.7, [0, 0, 0]), hex("#1b1d21"));
    return b;
  }
  function propSlots() {
    // On the spinner, turning with it: the dark cuts the blades come out of, with room ahead of the leading edge ([along the airplane, across], from the hub: the front of the edge
    // from the user's photo, the back of it just behind the blade), and the screws round its back edge
    var b = new Builder(), i, N = 72, CUT = roundPoly([[-0.15, -0.175], [-0.118, -0.178], [-0.082, -0.173], [-0.048, -0.163], [-0.011, -0.138], [0.031, -0.1], [0.056, -0.065], [0.074, -0.032], [0.093, -0.003], [0.108, 0.025], [0.122, 0.051],
      [0.13, 0.077], [0.136, 0.101], [0.135, 0.126], [0.129, 0.15], [0.121, 0.169], [0.106, 0.189], [0.089, 0.202], [0.075, 0.199], [0.056, 0.165], [0.036, 0.124], [0.012, 0.084], [-0.02, 0.044], [-0.068, -0.006], [-0.123, -0.07], [-0.158, -0.127], [-0.166, -0.156]], 0.02);
    function own(q) { return [q[0] - PROP_HUB[0], q[1] - PROP_HUB[1], q[2] - PROP_HUB[2]]; }
    var L = [0]; CUT.forEach(function (p, k) { var q = CUT[(k + 1) % CUT.length]; L.push(L[k] + Math.hypot(q[0] - p[0], q[1] - p[1])); });
    function edge(t) { var d = t * L[CUT.length], k = 0; while (k < CUT.length - 1 && L[k + 1] < d) k++; var p = CUT[k], q = CUT[(k + 1) % CUT.length], w = (d - L[k]) / (L[k + 1] - L[k] || 1); return [lerp(p[0], q[0], w), lerp(p[1], q[1], w)]; }
    [1, -1].forEach(function (f) {
      b.surf(6, N, function (u, v) {
        var q = edge(v % 1), k = 1 - u, x = PROP_HUB[0] + q[0] * k, z = f * q[1] * k, R = spinnerR(x);
        return own(onSpinner(x, Math.atan2(f * Math.sqrt(Math.max(0, R * R - z * z)), z), 0.003).p);
      }, hex("#0e0f11"));
      // its front face goes on down through the cut: between it and the edge you see the blade, not a gap (the further round toward the leading edge, the less)
      var P = [], M = 44, COL = hex("#1b1d21");
      for (i = 0; i <= M; i++) {
        var a = lerp(-82, 72, i / M) * D2R, lo = 0.35, hi = 0.7, k, q, n, d = 0.06;
        for (k = 0; k < 24; k++) { var r = (lo + hi) / 2; q = onBlade(2.7, 1, r, a); if (Math.hypot(r, q[2]) < spinnerR(PROP_HUB[0] + q[0])) lo = r; else hi = r; }
        n = bladeFace(2.7, 1, lo, a, 0).n; var l = Math.hypot(n[0], n[2]), nx = n[0] / l, nz = n[2] / l;
        CUT.forEach(function (A, j) {                // how far it is to the edge, that way
          var B = CUT[(j + 1) % CUT.length], ex = B[0] - A[0], ez = B[1] - A[1], D = nx * ez - nz * ex, t = ((A[0] - q[0]) * ez - (A[1] - q[2]) * ex) / D, w = ((A[0] - q[0]) * nz - (A[1] - q[2]) * nx) / D;
          if (Math.abs(D) > 1e-9 && t > 0 && t < d && w >= 0 && w <= 1) d = t;
        });
        d = Math.max(0, d - 0.0015) * (1 - ease01((a / D2R - 38) / 32));
        P.push([-0.004, d].map(function (g) { var x = PROP_HUB[0] + q[0] + nx * g, z = f * (q[2] + nz * g), R = spinnerR(x); return own(onSpinner(x, Math.atan2(f * Math.sqrt(Math.max(0, R * R - z * z)), z), 0.0045).p); }).concat([[n[0], f * n[1], f * n[2]]]));
      }
      for (i = 0; i < M; i++) [[P[i], 0], [P[i + 1], 0], [P[i + 1], 1], [P[i], 0], [P[i + 1], 1], [P[i], 1]].forEach(function (e) { b.v(e[0][e[1]], e[0][2], COL); });
    });
    for (i = 0; i < 12; i++) {                      // (flat round heads in cup washers)
      var S = onSpinner(NOSE.base + 0.045, i / 6 * Math.PI, 0.001);
      lathe(b, own(S.p), own(addScaled(S.p, S.n, 0.0125)), [[0, 0.0215], [0.25, 0.0212], [0.45, 0.0178], [0.4, 0.0162], [0.85, 0.0148], [1, 0.0105], [1, 0.0058], [0.55, 0.0048], [0.55, 0.0004]], function (q, k) { return hex(k < 3 ? "#b4bac0" : k < 4 ? "#666c72" : k < 7 ? "#ccd1d6" : "#33363a"); }, 18);
    }
    return b;
  }
  function propDisc() {                          // the turning blades' blur: a square for the soft ring picture (T.blur)
    var b = new Builder(), R = 2.75;
    b.quad([0, -R, -R], [0, R, -R], [0, R, R], [0, -R, R], [1, 0, 0], [1, 1, 1], [[0, 0], [1, 0], [1, 1], [0, 1]]); return b;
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

  // Other traffic: a high-wing Cessna, with orange wings and tail so it's easy to spot. The parked ones are white with a
  // blue (kind 1) or a dark red (kind 2) stripe and tail.
  // Built from smooth shapes like the Alpha, with wing struts and a fixed propeller.
  function cessnaModel(kind) {
    var b = new Builder(), W = hex("#f4f6f8"), O = hex(["#e8711f", "#27508f", "#9b2632"][kind || 0]), O2 = hex("#cf6219"), D = hex("#3a3f45"),
      G = hex("#2c4258"), K = hex("#1a1a1a"), WG = kind ? hex("#eef1f3") : O, WF = kind ? hex("#dde2e6") : O2;
    // Body: a deeper, squarer cabin than the Alpha, tapering to the tail
    var B0 = new Builder(), GR = hex("#8b939b");
    var KEYS = {
      x:  [-11.2, -11.0, -10.0, -7.0, -4.0, -1.5, 0.5, 2.5, 4.2, 5.6, 6.8, 7.6],
      cy: [1.1, 1.1, 1.05, 0.95, 0.75, 0.45, 0.35, 0.3, 0.2, 0.0, -0.15, -0.2],
      w:  [0, 0.15, 0.3, 0.55, 0.9, 1.5, 1.8, 1.85, 1.8, 1.6, 1.3, 0.6],
      up: [0, 0.25, 0.45, 0.75, 1.1, 1.75, 2.15, 2.2, 1.9, 1.35, 1.1, 0.6],
      dn: [0, 0.2, 0.35, 0.6, 0.9, 1.55, 2.0, 2.1, 2.0, 1.6, 1.3, 0.6],
      sq: [2, 2, 2.2, 2.6, 2.8, 3, 3, 3, 2.8, 2.6, 2.4, 2]
    };
    // Its windows, stripe and door lines, cut out along their own outlines. How far inside a shape with these corners (seen from the side) x, y is:
    function shape(P) { return function (x, y) { var m = 1e9, j; for (j = 0; j < P.length; j++) { var p = P[j], q = P[(j + 1) % P.length], dx = q[0] - p[0], dy = q[1] - p[1]; m = Math.min(m, ((y - p[1]) * dx - (x - p[0]) * dy) / Math.hypot(dx, dy)); } return m; }; }
    var side = [shape([[0.45, 0.78], [2.4, 0.78], [2.5, 2.02], [0.45, 2.02]]), shape([[-1.75, 0.9], [0.2, 0.8], [0.2, 2.02], [-1.05, 2.02]])], front = shape([[2.72, 0.8], [6, 1.3], [6, 3], [2.86, 3]]), door = shape([[0.28, -1.15], [2.35, -1.15], [2.68, -0.3], [2.62, 2.18], [0.28, 2.18]]);
    function pane(x, y, z) { return Math.max(Math.abs(z) > 0.7 ? Math.max(side[0](x, y), side[1](x, y)) : -1, Math.min(front(x, y), 2.36 - y)); }
    function band(x, y) { return Math.min(0.2 - 0.012 * (7 - x) - Math.abs(y - lerp(-0.42, 0.72, (7 - x) / 16)), 7 - x, x + 9); }
    function split(src, fn) {                                  // [what's inside, the rest]
      var f = memo(fn), S = subdivide(src, function (v) { return [f(v[0], v[1], v[2])]; }, 4, 0.004), a = new Builder(), r = new Builder();
      clipTris(S, f, 0, 1e9, a); clipTris(S, f, -1e9, 0, r); return [a, r];
    }
    var parts = cessnaModel.parts;                             // (the body cut up once, for all the colors)
    function keep(q, col) { parts.push([q, col]); }
    function doorAt(m) { return function (x, y, z) { return Math.abs(z) > 0.7 ? door(x, y) + m : -1; }; }
    if (!parts) {
      parts = cessnaModel.parts = []; B0.surf(96, 40, bodySurf(KEYS), W);
      var P1 = split(B0, pane), P2 = split(P1[1], doorAt(0.016)), P3a = split(P2[0], doorAt(-0.016));
      keep(P1[0], G); keep(P3a[1], GR);                        // the windows; the gap round each door
      [P2[1], P3a[0]].forEach(function (q) { var s = split(q, band); keep(s[0], null); keep(s[1], W); });
    }
    parts.forEach(function (q) { recolor(q[0], q[1] || O); b.d = b.d.concat(q[0].d); });
    b.surf(14, 20, spinnerSurf(7.55, 0.95, 0.6, -0.2), D);
    b.surf(40, 16, bladeSurf(3.0, [7.85, -0.2, 0]), D);
    // Wing on top of the cabin: straight inboard, tapering outboard, rounded tips
    var wingLE = function () { return 3.9; },
      wingC = function (as) { return as < 8 ? 5.0 : lerp(5.0, 3.6, (as - 8) / 10); };
    b.surf(64, 36, foil(18, wingC, wingLE, 2.75, 0.02, 0.13, 0.6, 1), surfaceColor(wingLE, wingC, 18, 0.74, WG, WF));
    // Wing struts, from low on the cabin out to the wing
    [1, -1].forEach(function (sd) { b.post([1.53, -1.22, sd * 1.13], [2.5, 3.0, sd * 9.4], 0.09, W); });
    // Tail: stabilizer and elevator, and a swept fin with a rounded top
    var stabLE = function (as) { return -8.6 - 0.2 * as / 5.5; },
      stabC = function (as) { return lerp(2.8, 2.0, as / 5.5); };
    b.surf(32, 28, foil(5.5, stabC, stabLE, 1.1, 0, 0.1, 0.5, 0), surfaceColor(stabLE, stabC, 5.5, 0.6, WG, WF));
    b.surf(24, 28, finSurf(0.9, 5.1, 3.2, 1.8, -8.0, -10.4, 0.12, 0.6), O);
    // Landing gear: spring legs and a nose strut, round tires with gray hubs
    [1, -1].forEach(function (sd) {
      b.post([0.4, -1.21, sd * 0.95], [0.4, -3.08, sd * 3.6], 0.12, D);
      b.wheel([0.4, -3.08, sd * 3.85], 0.45, 0.22, K, D);
    });
    b.rod([6.3, -1.4, 0], [6.3, -3.15, 0], 0.11, D);
    b.wheel([6.3, -3.15, 0], 0.38, 0.2, K, D);
    return b;
  }

  // Buildings: [x1, z1, x2, z2, height, color, kind, front]. kind "h" = hangar or a row of T-hangars (pitched roof, doors),
  // "b" = a box hangar for one airplane, "t" = terminal or office (flat roof, a band of windows), "w" = control tower,
  // "p" = any other shape (POLY). front = the side the door or windows face: "e" (east, the default), "w", "n" or "s".
  // Where they stand and how big they are: OpenStreetMap ((c) OpenStreetMap contributors, ODbL, by way of Overture Maps,
  // Dec 2026), checked against the black shapes on the FAA diagram. The tower's 78 ft is published. The other heights, the
  // colors and which side the doors are on are good guesses.
  var BUILDINGS = (function () {
    var out = [
      // T-hangar rows on the north ramp, west of Alpha; you park in the lane between the first two
      [616, -1472, 668, -1053, 15, "#e3e5e6", "h", "s"],
      [465, -1471, 518, -1053, 15, "#d8dadc", "h", "n"],
      [316, -1472, 367, -1052, 15, "#e3e5e6", "h", "n"],
      [115, -1471, 220, -1312, 26, "#d0d3d6", "h", "n"],
      [116, -1219, 218, -1066, 28, "#cfd3d6", "h", "n"], [66, -1203, 116, -1064, 16, "#b9a88f", "t", "s"],
      // Bigger hangars west of those, each with its offices on the south side
      [1002, -1690, 1132, -1576, 30, "#e3e5e6", "h", "w"], [975, -1690, 1002, -1576, 15, "#c4c9cd", "t", "e"],
      [784, -1697, 884, -1601, 26, "#d8dadc", "h", "w"],
      [535, -1713, 666, -1612, 30, "#d0d3d6", "h", "w"], [512, -1713, 535, -1612, 15, "#c4c9cd", "t", "e"],
      [327, -1699, 456, -1614, 28, "#e3e5e6", "h", "w"], [293, -1699, 327, -1614, 15, "#c4c9cd", "t", "e"],
      [101, -1988, 246, -1863, 32, "#cfd3d6", "h", "n"], [101, -1863, 179, -1731, 18, "#b9c3cc", "t", "n"],
      [347, -2049, 467, -1920, 30, "#d8dadc", "h", "e"],
      // Control tower, and the FBO (McKinney Air Center) south of it
      [-34, -1103, -4, -1073, 78, "#d5d8db", "w"],
      [-240, -1208, -76, -1062, 24, "#cdbfa8", "p", "e", "FBO"],
      [59, -2184, 143, -2076, 22, "#a9634c", "p", "s", "FIRE"],            // McKinney Fire Station 4
      // South of the FBO: the big hangar and the long rows on the south ramp
      [-442, -1511, -268, -1258, 38, "#cfd3d6", "h", "s"],
      [-876, -1516, -796, -1055, 16, "#e3e5e6", "h", "n"],
      [-1080, -1517, -999, -1053, 16, "#d8dadc", "h", "n"],
      [-1264, -1514, -1211, -1176, 15, "#e3e5e6", "h", "n"],
      // South of Bravo 5
      [-1673, -2016, -1446, -1866, 38, "#e3e5e6", "h", "e"], [-1645, -2038, -1469, -2016, 16, "#c4c9cd", "t", "w"],
      [-1639, -1579, -1586, -1515, 15, "#b9a88f", "t", "e"],                // US Customs
      [-1864, -1459, -1719, -1236, 36, "#d0d3d6", "h", "n"], [-1820, -1236, -1719, -1176, 18, "#b9c3cc", "t", "e"],
      [-2341, -1404, -2205, -1201, 34, "#d8dadc", "h", "n"],
      [-2592, -1359, -2483, -1257, 28, "#cfd3d6", "h", "n"], [-2483, -1359, -2442, -1210, 18, "#c4c9cd", "h", "n"],
      [-3221, -1384, -3056, -1050, 36, "#d8dadc", "h", "s"], [-3219, -1745, -3070, -1460, 36, "#cfd3d6", "h", "s"],
      // Passenger terminal, east of the runway, its windows facing the apron, and a small building beside the apron
      [-2442, 957, -2309, 1297, 38, "#d9d5cc", "t", "n"], [-2335, 636, -2231, 716, 18, "#cfd3d6", "h", "n"]
    ], tint = ["#e3e5e6", "#d8dadc", "#dfe0dd"], k;
    // Box hangars: two rows facing each other north of the T-hangars, two at the far west, two long ones in the south
    for (k = 0; k < 5; k++) {
      out.push([1087, -1423 + k * 76, 1150, -1355 + k * 76, 20, tint[k % 3], "b", "s"], [934, -1423 + k * 76, 997, -1355 + k * 76, 20, tint[(k + 1) % 3], "b", "n"]);
    }
    [[1087, 1145], [969, 1078], [838, 952], [711, 825], [606, 701], [500, 595], [393, 489], [287, 383]].forEach(function (q, i) { out.push([q[0], -2319, q[1], -2265, 20, tint[i % 3], "b", "e"]); });
    [[612, 708], [507, 602], [400, 496], [293, 390]].forEach(function (q, i) { out.push([q[0], -2167, q[1], -2117, 20, tint[i % 3], "b", "w"]); });
    out.push([974, -2167, 1142, -2132, 15, tint[0], "b", "w"], [782, -2167, 950, -2132, 15, tint[1], "b", "w"]);
    for (k = 0; k < 12; k++) {
      out.push([-2743, -1939 + k * 74.9, -2674, -1873 + k * 74.9, 20, tint[k % 3], "b", "s"], [-2915, -1939 + k * 74.9, -2854, -1874 + k * 74.9, 20, tint[(k + 2) % 3], "b", "n"]);
    }
    return out;
  })();
  // The outlines that aren't plain rectangles, and the big warehouses round the airport: [height, color, outline]
  var POLY = { FBO: [[-146,-1125],[-123,-1152],[-147,-1174],[-161,-1157],[-171,-1165],[-180,-1155],[-182,-1197],[-196,-1198],[-196,-1208],[-215,-1208],[-215,-1199],[-220,-1199],[-221,-1144],[-237,-1129],[-222,-1113],[-240,-1097],[-208,-1062],[-190,-1079],[-177,-1065],[-159,-1082],[-76,-1086],[-77,-1108],[-84,-1108],[-84,-1122],[-141,-1120]], FIRE: [[126,-2076],[127,-2119],[143,-2119],[143,-2162],[134,-2162],[135,-2183],[59,-2184],[59,-2134],[67,-2134],[67,-2076]] };
  var NEIGHBORS = [[38,"#d3d5d4",[[3519,-4525],[2902,-4522],[2900,-3087],[3517,-3090]]],[42,"#e2e3e2",[[3584,-1603],[3585,-2656],[2964,-2657],[2963,-1664],[3396,-1664],[3381,-1603]]],[31,"#d9dcdf",[[-501,-1773],[-500,-2669],[-724,-2669],[-725,-1773]]],[32,"#cfd2d4",[[-2692,-2238],[-2386,-2232],[-2383,-2372],[-2420,-2372],[-2417,-2561],[-2804,-2569],[-2802,-2691],[-2970,-2695],[-2972,-2574],[-3036,-2575],[-3035,-2649],[-2988,-2648],[-2986,-2759],[-3111,-2761],[-3111,-2733],[-3102,-2733],[-3104,-2611],[-3604,-2622],[-3610,-2327],[-2911,-2313],[-2913,-2242],[-2765,-2239],[-2766,-2224],[-2692,-2223]]],[30,"#d6d2c8",[[1232,-3078],[1228,-3476],[828,-3477],[827,-3397],[674,-3397],[675,-3428],[360,-3429],[344,-3414],[344,-3114],[360,-3098],[595,-3098],[595,-3077]]],[28,"#d8d8d6",[[-282,-3388],[-859,-3381],[-856,-3152],[-305,-3160],[-305,-3154],[-279,-3154]]],[30,"#cdd0d2",[[-1457,-3510],[-1458,-3057],[-1059,-3057],[-1059,-3509]]],[28,"#dcd9d1",[[1227,-3546],[1227,-4027],[830,-4026],[829,-3547]]],[26,"#d0d3d5",[[1692,-3548],[1691,-3877],[1429,-3875],[1429,-3894],[1409,-3893],[1409,-3875],[1383,-3875],[1383,-3888],[1339,-3888],[1339,-3846],[1377,-3848],[1376,-3832],[1399,-3833],[1402,-3624],[1361,-3623],[1360,-3409],[1625,-3412],[1625,-3485],[1584,-3484],[1584,-3506],[1537,-3506],[1537,-3549]]],[28,"#d9dad8",[[-2107,-3645],[-2100,-4317],[-2413,-4311],[-2419,-3902],[-2358,-3903],[-2363,-3645]]],[32,"#d6d8d9",[[2650,-3646],[2650,-4570],[2185,-4558],[2188,-4473],[1883,-4464],[1895,-3986],[2317,-3996],[2324,-3635]]],[28,"#dcdcd8",[[-3481,1690],[-3641,1692],[-3633,2451],[-3530,2450],[-3530,2455],[-3473,2455]]],[28,"#d4d6d6",[[-4632,1695],[-4633,1879],[-3910,1874],[-3912,1697],[-3949,1697],[-3949,1694]]],[28,"#dcdcd8",[[-3476,3624],[-3490,3085],[-3725,3091],[-3712,3630]]],[20,"#c9cccf",[[-725,-1843],[-724,-2198],[-810,-2198],[-811,-1843]]],[20,"#c9cccf",[[-415,-2200],[-500,-2200],[-501,-1842],[-415,-1842]]],[20,"#c9cccf",[[-724,-2249],[-724,-2602],[-811,-2602],[-811,-2249]]],[20,"#c9cccf",[[-416,-2605],[-500,-2604],[-500,-2248],[-413,-2248]]]];
  // Roads: [width, x, z, x, z, ...]; car parks: [x, z, ...]. (OpenStreetMap)
  var ROADS = [[24,3619,-6397,3617,-6500],[24,3475,-6500,3476,-6377],[24,1500,-6431,1784,-6439,1803,-6444,1811,-6465,1811,-6500],[24,1272,-6470,1294,-6459,1500,-6431],[24,1500,-6431,1500,-6500],[46,288,-6122,312,-6271,385,-6500],[46,329,-6500,261,-6298,241,-6195,234,-6120],[24,-4621,-5267,-5200,-5272,-5246,-5261,-5268,-5244,-5279,-5226,-5288,-5203,-5292,-5160,-5294,-4577,-5309,-4480,-5325,-4419,-5469,-4000,-5590,-3712,-5635,-3589,-5784,-3097,-5798,-3041,-5807,-2963],[46,-3336,-4421,-3888,-3876,-3965,-3790,-4016,-3717,-4078,-3618,-4127,-3513,-4155,-3435,-4187,-3325,-4198,-3270,-4208,-3153,-4208,-3076],[46,-4142,-2948,-4135,-3192,-4129,-3252,-4106,-3365,-4088,-3432,-4059,-3505,-4031,-3565,-3967,-3680,-3883,-3794,-3843,-3839,-3289,-4368],[24,-5807,-2963,-5727,-2956,-5457,-2951,-4994,-2956,-4303,-2949],[46,-4208,-3076,-4229,-3014,-4249,-2981,-4285,-2956,-4303,-2949],[46,-4208,-3076,-4209,-2948],[46,-4142,-2948,-4209,-2948],[24,-4303,-2949,-4209,-2948],[46,-4212,-2871,-4145,-2868],[46,-4209,-2948,-4212,-2871],[46,-4145,-2868,-4142,-2948],[46,-4145,-2868,-3410,-2867],[46,-3409,-2936,-4142,-2948],[46,-2874,-2920,-2876,-2855],[46,-3410,-2867,-2876,-2855],[46,-2874,-2920,-3409,-2936],[46,-3409,-2936,-3410,-2867],[20,-3417,-2690,-3418,-2656,-3138,-2650,-3138,-2690],[20,-2729,-2690,-2730,-2640,-2186,-2628],[46,-2876,-2855,-2057,-2842],[46,-2056,-2906,-2874,-2920],[46,-1458,-2894,-2056,-2906],[24,-2057,-2842,-2056,-2906],[46,-2057,-2842,-1462,-2825],[46,-1462,-2825,-1458,-2894],[24,-2056,-2906,-2056,-3220,-2053,-3275,-2045,-3326,-2022,-3396,-1986,-3457,-1939,-3507,-1899,-3534,-1820,-3567,-1727,-3580,-927,-3582],[46,-3336,-4421,-3289,-4368],[46,-2703,-4965,-2761,-5003],[46,-2703,-4965,-2622,-5107,-2579,-5214,-2441,-5677],[46,-3289,-4368,-2853,-4788,-2747,-4906,-2703,-4965],[46,-2761,-5003,-2835,-4906,-2931,-4804,-3336,-4421],[24,-2707,-6500,-2779,-6486,-3550,-6500],[24,-3605,-6500,-3639,-6481,-3650,-6460,-3660,-6397,-3665,-6309,-3671,-5765,-3681,-5687,-3709,-5629,-3786,-5525,-3879,-5411,-3969,-5325,-4029,-5286,-4074,-5269,-4137,-5262,-4621,-5267],[46,-2500,-5697,-2647,-5224,-2699,-5106,-2761,-5003],[46,-2441,-5677,-2500,-5697],[46,-2441,-5677,-2368,-5927,-2188,-6500],[46,-2259,-6500,-2500,-5697],[24,170,-5328,104,-5329,33,-5339,-15,-5357,-66,-5392,-1030,-6413,-1083,-6462,-1147,-6500],[24,594,-6125,1069,-6136],[24,288,-6122,594,-6125],[46,234,-6120,170,-5328],[46,225,-5326,288,-6122],[24,621,-4886,594,-6125],[24,195,-4878,621,-4886],[46,143,-4876,164,-4214],[46,217,-4216,195,-4878],[24,621,-4886,782,-4891],[46,170,-5328,147,-5000,143,-4876],[46,195,-4878,198,-4981,225,-5326],[46,3445,-5014,3392,-5042,3139,-5121,3064,-5156,3016,-5189,2842,-5327,2789,-5377,2729,-5468,2708,-5516,2696,-5562,2692,-5616,2693,-5973],[46,2692,-6259,2682,-6500],[46,2693,-5973,2692,-6259],[24,2693,-5973,2759,-5976,3220,-6046],[24,3210,-6335,3220,-6046],[24,3210,-6335,2954,-6293,2692,-6259],[24,3619,-6397,3476,-6377],[24,3476,-6377,3210,-6335],[24,3847,-6132,3843,-6429],[24,3843,-6429,3619,-6397],[24,4349,-6500,3843,-6429],[24,3847,-6132,4314,-6198],[24,3480,-6080,3847,-6132],[24,3476,-6377,3480,-6080],[24,3220,-6046,3480,-6080],[24,3480,-6080,3483,-5732],[24,3850,-5780,3844,-5833,3847,-6132],[24,3483,-5732,3487,-5405],[24,3866,-5435,3850,-5780],[24,3850,-5780,3483,-5732],[24,4314,-6198,4317,-5868,4309,-5847,4289,-5838,3850,-5780],[24,5091,-5890,4891,-5887],[24,4891,-5887,4765,-5886,4685,-5852,4596,-5847,4573,-5838,4547,-5806,4484,-5627],[24,4885,-5514,4891,-5887],[24,5091,-5890,5094,-5459],[24,5477,-5978,5480,-5464],[24,5095,-5967,5091,-5890],[24,5095,-5967,5477,-5978],[24,5087,-6500,5096,-6464,5101,-6404,5095,-5967],[24,4314,-6198,4603,-6241,4666,-6265,4704,-6300,4735,-6354,4747,-6413,4737,-6500],[24,5474,-6500,5477,-5978],[24,5915,-6500,5919,-5981],[24,6361,-6500,6364,-5921],[24,6934,-6500,6862,-6347],[24,7116,-6500,7118,-6343],[24,7118,-6343,7134,-6067],[24,7300,-6347,7118,-6343],[24,7118,-6343,6862,-6347],[24,6862,-6347,6742,-6069],[24,7134,-6067,6848,-6060,6742,-6069],[24,7134,-6067,7300,-6068],[24,6673,-5915,6616,-5772,6616,-5563],[24,6264,-5558,6264,-5920],[24,6364,-5921,6673,-5915],[24,6742,-6069,6673,-5915],[24,6264,-5920,6364,-5921],[24,5919,-5919,6264,-5920],[24,5477,-5978,5919,-5981],[24,5919,-5981,5919,-5919],[24,5919,-5919,5920,-5560],[24,6264,-5558,5920,-5560],[24,5920,-5560,5921,-5472],[24,5480,-5464,5921,-5472],[24,5921,-5472,5924,-5226],[24,5924,-5200,5481,-5196],[24,6269,-5225,5924,-5226],[24,6269,-5225,6264,-5558],[24,6619,-5229,6269,-5225],[24,6618,-5323,6619,-5229],[24,6616,-5563,6618,-5323],[24,6616,-5563,6264,-5558],[24,7134,-6067,7184,-5820,7206,-5381,7204,-5338,7194,-5296,7162,-5227],[24,6618,-5323,6996,-5329,7014,-5322,7162,-5227],[24,7162,-5227,7022,-4994],[24,7022,-4994,6980,-5019,6931,-5029,6622,-5025],[24,6624,-4914,6274,-4912],[24,6622,-5025,6624,-4914],[24,6619,-5229,6622,-5025],[24,6274,-4912,6269,-5225],[24,5924,-5200,5926,-4911],[24,5926,-4911,5488,-4911],[24,6274,-4912,6159,-4909],[24,6159,-4909,5926,-4911],[24,5926,-4911,5928,-4615],[24,5488,-4911,5486,-4611],[24,5488,-4911,5088,-4897],[24,5088,-4897,5085,-4610],[24,4926,-4630,4923,-5289,4930,-5333,4944,-5341,4963,-5344,5091,-5342],[24,5091,-5189,5088,-4897],[24,4656,-4630,4650,-5602,4641,-5617,4625,-5629,4609,-5632,4484,-5627],[24,5481,-5196,5488,-4911],[24,5481,-5196,5091,-5189],[24,5091,-5342,5091,-5189],[24,5480,-5464,5481,-5196],[24,5094,-5459,5480,-5464],[24,5094,-5459,5091,-5342],[24,4484,-5627,4384,-5327,4381,-5190],[24,4218,-5496,4198,-5475,4146,-5460,3866,-5435],[24,3866,-5435,3487,-5405],[24,3487,-5405,3485,-5200,3478,-5135,3445,-5014],[24,4381,-5190,4384,-4897],[24,4384,-4897,4253,-4895],[24,4384,-4897,4390,-4620],[46,3700,-4515,3597,-4812,3570,-4878,3520,-4952,3499,-4974,3445,-5014],[24,3700,-4515,3938,-4596,4037,-4618,4390,-4620],[24,4390,-4620,4656,-4630],[24,5487,-4332,5051,-4329,5055,-4118,5064,-4091],[24,5570,-4322,5583,-4294,5584,-4126,5581,-4107,5563,-4085,5547,-4080,5097,-4078,5079,-4082,5064,-4091],[24,5570,-4322,5550,-4332,5487,-4332],[24,5486,-4611,5487,-4332],[24,4656,-4630,4926,-4630],[24,4926,-4630,5055,-4611,5085,-4610],[24,5085,-4610,5222,-4606,5486,-4611],[24,6159,-4909,6168,-4473],[24,5928,-4615,5928,-4473],[24,5486,-4611,5928,-4615],[24,6168,-4473,5928,-4473],[24,6630,-4475,6168,-4473],[24,6630,-4475,6632,-4406],[24,6624,-4914,6630,-4475],[24,7022,-4994,6930,-4835,6913,-4781,6907,-4704,6915,-4481,6909,-4462,6890,-4448,6792,-4432,6729,-4415,6632,-4406],[24,6632,-4406,6638,-4133],[24,6638,-4133,6172,-4123],[24,6172,-4123,6061,-4112,5927,-4109],[24,6168,-4473,6172,-4123],[24,5928,-4473,5927,-4109],[24,5927,-4109,5927,-3686,5934,-3376,5942,-3339,5956,-3311,6191,-3121],[24,6638,-4133,6656,-3872,6715,-3455,6724,-3326],[46,7300,-3297,7008,-3136,6734,-2971,6609,-2900,6450,-2813,6377,-2782],[24,6403,-2959,6429,-3220,6455,-3262,6570,-3300,6724,-3326],[24,6724,-3326,6729,-3236,6746,-3182,6766,-3144,6829,-3067],[24,6176,-3498,6191,-3121],[24,6191,-3121,6379,-2973,6403,-2959],[46,5569,-2818,5604,-2949,5608,-3005,5601,-3063,5581,-3128,5564,-3162,5534,-3210,5490,-3259,5414,-3315,5357,-3340,5014,-3470,4965,-3496,4942,-3511,4647,-3765,4621,-3784,4574,-3809,4516,-3829,4458,-3839,4237,-3840,4140,-3846,4062,-3865,3993,-3904,3953,-3934,3914,-3975,3897,-3996,3867,-4048,3700,-4515],[46,5569,-2818,5118,-2958,5017,-2976,4950,-2982,2689,-2985,1761,-2980],[46,1760,-2912,1761,-2980],[46,239,-3583,217,-4216],[46,164,-4214,183,-3580],[24,239,-3583,312,-3578,357,-3556,402,-3523,437,-3508,475,-3503,619,-3501,621,-4886],[24,-345,-4163,-344,-4289],[24,-344,-4289,-558,-4284,-576,-4265,-580,-4182,-576,-4170,-563,-4162,-345,-4163],[24,-348,-3946,-803,-3949,-798,-4499,-343,-4509],[24,-344,-4289,-343,-4509],[24,-343,-4509,-342,-4731,-1016,-4714,-1025,-3760,-1020,-3745,-1000,-3733,-928,-3732],[24,-348,-3946,-345,-4163],[24,-350,-3732,-348,-3946],[24,-349,-3582,-350,-3732],[24,-928,-3732,-350,-3732],[24,-928,-3732,-927,-3582],[24,-927,-3582,-349,-3582],[24,-349,-3582,183,-3580],[46,183,-3580,188,-3362,200,-3190,196,-3099,181,-3004],[46,230,-3000,248,-3112,251,-3171,239,-3583],[46,181,-3004,163,-2944],[46,215,-2940,230,-3000],[46,1761,-2980,827,-2996,276,-2995,230,-3000],[46,215,-2940,1760,-2912],[46,-18,-2949,163,-2944],[46,-18,-2949,58,-2911,91,-2876,102,-2843,99,-2794],[44,163,-2944,99,-2794],[46,-339,-2945,-18,-2949],[46,181,-3004,100,-3010,-340,-3013],[46,-340,-3013,-339,-2945],[46,-340,-3013,-461,-3007,-568,-2989,-919,-2900,-1053,-2886,-1458,-2894],[46,-1462,-2825,-1125,-2816,-914,-2832,-515,-2929,-339,-2945],[20,-1054,-2568,-975,-2569],[20,-1052,-2275,-1054,-2568],[20,-975,-2569,-879,-2570,-874,-1824,-872,-1812,-860,-1801,-784,-1800,-772,-1810,-768,-1828,-768,-2690],[44,-18,-1543,-10,-2244,2,-2383,21,-2471,65,-2611,102,-2695,171,-2827,215,-2940],[20,97,-2334,98,-2270,107,-2249,130,-2235,174,-2228,197,-2205,205,-2186,207,-2167,199,-2128,179,-2107,150,-2098,-23,-2096,-46,-2084,-71,-2058],[20,-16,-1756,42,-1758,60,-1786,55,-1996,-14,-1998],[44,99,-2794,52,-2708,-2,-2593,-32,-2496,-57,-2387,-66,-2288,-83,-1543],[20,-251,-2331,-252,-2526,-255,-2535,-270,-2549,-302,-2549,-316,-2534,-323,-2505,-328,-1836,-337,-1816,-359,-1803,-443,-1803,-454,-1809,-458,-1837,-460,-2610,-455,-2634,-449,-2645,-437,-2652,-404,-2653],[20,-409,-1619,-405,-1802,-404,-2653,-340,-2654,-287,-2642,-240,-2612,-204,-2571,-182,-2525,-178,-2504,-176,-2332],[20,-975,-2569,-974,-1743,-961,-1704,-943,-1675,-906,-1641,-866,-1620,-779,-1622,-759,-1632,-722,-1666,-697,-1674,-514,-1674,-495,-1666,-451,-1623,-433,-1619,-337,-1619,-305,-1633,-278,-1656,-254,-1699,-249,-1732,-251,-2331,133,-2334,225,-2342,241,-2340,256,-2330,269,-2307,269,-2174],[20,-821,-2690,-816,-1619],[20,-857,-1618,-1221,-1612,-1222,-2139],[20,-433,-1619,-793,-1620],[44,-83,-1543,-18,-1543],[20,75,-1384,15,-1385],[20,-151,-1544,-147,-1307,-143,-1297,-98,-1251,-60,-1248],[20,-1340,-1542,-795,-1540,-217,-1544],[20,-59,-1163,-60,-1052],[20,14,-1164,13,-1067],[20,-59,-1163,14,-1164],[20,-61,-1308,-59,-1163],[20,-59,-1163,-98,-1165,-128,-1182,-202,-1262,-212,-1281,-215,-1294,-217,-1544],[20,14,-1164,25,-1172,72,-1300,76,-1448,17,-1449],[20,-24,-1327,2,-1318,74,-1318],[20,-217,-1544,-83,-1543,-83,-1340,-75,-1315,-53,-1308,-33,-1315,-20,-1334,-18,-1543,51,-1549,136,-1575,170,-1580,636,-1582,785,-1570,961,-1572],[20,471,-1581,471,-1672],[46,1760,-2912,4845,-2918,4963,-2915,5032,-2907,5122,-2887,5362,-2814,5550,-2751],[46,5550,-2751,5569,-2818],[46,6377,-2782,6296,-2755,6162,-2727,6090,-2719,5923,-2723,5845,-2736,5771,-2754,5569,-2818],[46,5550,-2751,5753,-2688,5831,-2668,5916,-2655,6093,-2650,6172,-2659,6315,-2689,6365,-2705],[46,6365,-2705,6480,-2751,6905,-2989],[24,6365,-2705,6377,-2782],[24,6377,-2782,6403,-2959],[24,6905,-2989,7071,-2808,7109,-2773],[24,2380,935,2747,1039,2854,1054,2927,1055,4014,1031,4089,1022,4190,994,4254,964,4333,911,4384,856,4441,770,4471,704,4553,464,4592,387,4636,324,4685,272,4737,228,5090,-31,5190,-112,5250,-177,5294,-249,5321,-311,5340,-368,5354,-463,5357,-517,5351,-873,5361,-980,5381,-1071,5409,-1154,5426,-1195,5464,-1260,5508,-1313,5563,-1362,5945,-1627,6201,-1820,6221,-1837,6252,-1876,6268,-1924,6303,-2282,6365,-2705],[20,3808,-729,4290,-730],[20,2177,899,2178,857,2190,799,2186,770,2138,693,2095,659,2063,654,1409,668,1370,664,1339,650,1315,625,1304,595,1300,544,1293,519,1277,505,1251,501,258,503,235,505,194,518,106,574,86,582,24,591,-1613,589],[20,-2445,625,-2444,696],[20,-2563,790,-2563,770,-2575,731,-2597,702,-2658,663],[20,-2443,788,-2493,752],[20,-2444,696,-2443,788],[20,-2443,788,-2443,870,-2374,869,-2373,697,-2444,696],[20,-2562,984,-2562,909],[20,-2562,909,-2563,846],[20,-2562,909,-3001,907],[20,-3001,846,-2563,846],[20,-2563,790,-3001,789,-3001,846],[20,-3541,1020,-3527,959,-3519,874,-3496,766,-3461,707,-3397,653,-3342,630,-2337,624],[20,-3001,846,-3001,907],[20,-3001,907,-3001,983],[46,-4435,955,-5467,799,-5554,783,-5660,749],[20,-3424,588,-4290,589],[20,-4290,-846,-3562,-847,-3519,-861,-3426,-861],[46,-5660,749,-5759,704,-5838,656,-5947,567,-6012,493,-6062,423,-6125,301,-6157,214,-6178,130,-6192,10,-6191,-80,-6182,-160,-6164,-240,-6132,-337,-6098,-414,-6053,-488,-6028,-523,-5954,-606,-4741,-1737],[20,-2945,-1393,-3028,-1393,-3032,-1133,-3029,-1108,-3016,-1078,-2993,-1061,-2965,-1063,-2948,-1080,-2942,-1105],[20,-2574,-1434,-2408,-1431,-2405,-1197],[20,-2050,-1992,-2077,-1973,-2143,-1961,-2637,-1957,-2638,-847],[20,-3028,-1393,-3213,-1399,-3236,-1395,-3251,-1382,-3257,-1363],[20,-2526,-1662,-2638,-1665],[20,-2636,-1851,-2560,-1848,-2542,-1837,-2529,-1816,-2525,-1787,-2525,-1490,-2535,-1460,-2561,-1438,-2587,-1432,-2639,-1431],[20,-2942,-1105,-2945,-1393,-2941,-1964,-2926,-1977,-2872,-1979,-2841,-1974,-2764,-1973,-2727,-1956,-2637,-1957,-2638,-2068],[20,-2408,-1431,-2406,-1959],[20,-1887,-1510,-1721,-1508,-1708,-1505,-1699,-1494,-1694,-1148,-1851,-1146,-1869,-1154,-1885,-1171,-1889,-1256,-1887,-1480],[20,-1340,-1634,-1886,-1633],[20,-1224,-1914,-1305,-1912,-1305,-2139,-1055,-2139,-1053,-1614],[20,-1887,-1980,-1829,-1983,-1802,-1996,-1751,-2030,-1689,-2047,-1433,-2050,-1414,-2039,-1403,-2015,-1404,-1867],[20,-1887,-1480,-1887,-1980,-2021,-1981,-2045,-1988,-2061,-2010,-2065,-2064,-2077,-2085],[20,-1689,-2047,-1690,-1866],[20,-976,-2207,-1335,-2204,-1626,-2107,-1708,-2090,-1798,-2078,-2009,-2071,-2029,-2075,-2067,-2097],[20,-1137,-2660,-1138,-1613],[20,-1642,-2659,-1640,-2173,-1626,-2107],[20,-1558,-2660,-1558,-2200],[20,-1054,-2568,-1054,-2661,-1894,-2656,-1894,-2141,-1809,-2142,-1640,-2173,-1392,-2262,-1342,-2273,-1052,-2275],[20,-1474,-2660,-1475,-2231],[20,-1221,-2660,-1222,-2276],[20,-1305,-2660,-1305,-2275],[20,-1389,-2661,-1392,-2262],[20,-1722,-2658,-1725,-2155],[20,-1810,-2658,-1809,-2142],[20,-2315,-2690,-2324,-2193,-2908,-2202,-3584,-2223,-3621,-2242,-3637,-2255,-3659,-2295,-3663,-2315,-3657,-2598,-3649,-2627,-3636,-2646,-3601,-2662,-3418,-2656],[24,-4338,-2107,-4296,-2088,-4186,-2063,-4040,-2057,-2097,-2075,-2077,-2085,-2067,-2097,-2057,-2143,-2057,-2842],[20,-3561,-2221,-3566,-2058],[46,-4338,-2107,-4255,-2247,-4224,-2315,-4183,-2437,-4171,-2493,-4154,-2638,-4145,-2868],[46,-4212,-2871,-4224,-2635,-4250,-2480,-4291,-2358,-4319,-2293,-4403,-2139],[24,-4403,-2139,-4338,-2107],[46,-4403,-2139,-4447,-2073,-4502,-2004,-4663,-1840,-4741,-1737],[46,-4741,-1737,-4624,-1786,-4564,-1840,-4455,-1948,-4338,-2107],[24,-5807,-2963,-5813,-2877,-5812,-2145,-5817,-2119,-5830,-2095,-5852,-2082,-5885,-2077,-6376,-2080,-6391,-2078,-6412,-2065,-6431,-2043,-6436,-2027,-6439,-1984,-6430,-1161,-6432,-805,-6423,-442,-6419,94,-6418,819,-6428,982],[44,-6428,982,-6298,996,-6173,998,-5930,992,-5875,982,-5821,958,-5767,921,-5719,870,-5685,814,-5660,749],[46,6905,-2989,7041,-3075,7300,-3218],[20,-3161,926,-3188,1022,-3205,1044,-3238,1061,-3324,1072,-3463,1064],[20,-3001,983,-3001,1044],[20,-2562,1044,-3001,1044],[20,-3001,983,-2562,984],[20,-3001,1105,-2562,1103],[20,-3001,1044,-3001,1105],[20,-3001,1105,-3001,1194],[20,-2562,1192,-3001,1194],[20,-2593,1640,-2540,1611,-2507,1580,-2496,1555,-2489,1014,-2493,742,-2516,703,-2558,667,-2741,661,-3009,666],[20,-3009,666,-3072,683,-3130,735,-3152,774,-3163,828,-3156,1514,-3115,1582,-3072,1613,-3005,1635,-2646,1628,-2593,1640],[20,-2562,1192,-2562,1103],[20,-2562,1253,-2562,1192],[20,-3001,1250,-2562,1253],[20,-3001,1250,-3001,1312],[20,-3158,1218,-3176,1164,-3203,1131,-3231,1116,-3322,1101,-3468,1106],[46,-3319,1886,-3306,1762,-3317,1636,-3339,1520,-3467,1215,-3481,1164,-3463,1064,-3487,1027,-3528,1018,-3652,1035,-3740,1028,-4080,971,-4380,948,-4435,955],[46,-3319,1886,-3321,1760,-3333,1676,-3352,1606,-3399,1481,-3439,1405,-3491,1331,-3546,1268,-3608,1208,-3678,1152,-3753,1108,-3837,1068,-3904,1044,-4020,1018,-4435,955],[20,-3001,1312,-3001,1387],[20,-2562,1311,-3001,1312],[20,-2562,1387,-2562,1311],[20,-3001,1387,-2562,1387],[20,-3001,1387,-3001,1447],[20,-3001,1447,-3001,1507,-2562,1508],[20,-2562,1447,-3001,1447],[20,-2400,1557,-2379,1556,-2369,1537,-2370,1410,-2382,1392,-2404,1388,-2423,1394,-2432,1411,-2430,1538,-2417,1558],[20,-2562,1508,-2562,1447],[20,-2646,1628,-2601,1598,-2577,1569,-2562,1508],[20,-4108,1590,-4108,1655],[20,-3869,1690,-3873,1674,-3888,1657,-4290,1654],[20,-3812,1595,-3873,1674],[20,-3005,1635,-3317,1636],[20,-2445,1640,-2483,1624,-2507,1580],[20,-2398,1640,-2400,1557],[20,-2445,1640,-2327,1641],[20,-2593,1640,-2445,1640],[20,-3811,1690,-3812,1595,-4290,1587],[44,-7300,1593,-7292,1576,-7279,1157,-7256,1097,-7210,1053,-7167,1030,-7091,1004,-6788,971,-6604,966,-6428,982],[20,-3811,1653,-3495,1654,-3471,1657,-3449,1666,-3435,1690],[46,-3340,4505,-3321,3290,-3319,1886],[46,-3341,4921,-3340,4505],[24,-3340,4505,-4037,4510,-4209,4503,-4454,4504,-4480,4510,-4492,4529,-4496,4557,-4494,5200],[46,-3393,5200,-3360,5107,-3351,5064,-3344,5018,-3341,4921],[24,-3341,4921,-3290,4920,-3122,4892,-3037,4894,-2348,4976,-2253,4982,-1843,4969,-1068,4955,-993,4947,-948,4934,-929,4923,-888,4879,-672,4558,-637,4489,-623,4409,-625,4025,-611,3570,-611,3393,-626,1625,-619,1580,-604,1553,-579,1535,-529,1522,432,1534,500,1523,533,1501,549,1459,542,1082,546,1059,554,1040,569,1024,609,1003,1450,1015,1935,1016,2017,1003,2096,956,2162,904,2193,895,2242,897,2380,935],[24,2380,935,2231,1435,2012,2116,2004,2155,2017,2178,2051,2186,2413,2182,2447,2186,2484,2202,2492,2217,2496,2246,2489,2589,2495,2643,2503,2693,2547,2796,2587,2926,2605,3101,2609,3182,2601,3416,2594,3511,2590,3704,2593,3725,2717,4011,2741,4077,2753,4133]];
  var LOTS = [[9,-1481,8,-1343,27,-1343,26,-1298,7,-1298,1,-1183,48,-1183,86,-1264,109,-1264,110,-1461,88,-1461,89,-1481],[39,-1151,0,-1151,0,-1143,-21,-1143,-21,-1116,-1,-1116,-1,-1062,40,-1063],[-9,-1475,-76,-1476,-75,-1497,-118,-1497,-119,-1518,-183,-1516,-184,-1498,-246,-1497,-246,-1282,-220,-1282,-207,-1254,-140,-1184,-107,-1216,-120,-1235,-84,-1284,-112,-1312,-129,-1298,-137,-1315,-99,-1316,-73,-1345,-6,-1347],[143,-2063,168,-2065,191,-2074,212,-2090,226,-2109,237,-2145,237,-2197,189,-2196,195,-2171,192,-2146,180,-2127,158,-2115,143,-2113],[139,-2247,129,-2248,114,-2260,81,-2234,102,-2215,138,-2204],[430,-1610,279,-1610,280,-1548,502,-1549,502,-1592,430,-1591],[498,-1677,457,-1677,458,-1611,498,-1611],[636,-1609,501,-1608,502,-1567,637,-1568],[-1011,-2156,-1040,-2156,-1040,-2181,-1103,-2181,-1103,-2154,-1169,-2154,-1169,-2180,-1320,-2180,-1320,-2153,-1347,-2153,-1348,-1901,-1321,-1901,-1316,-1894,-1238,-1894,-1238,-1638,-1037,-1638,-1037,-1648,-1011,-1648],[-1719,-1986,-1720,-1875,-1679,-1875,-1678,-1985],[-2955,-1341,-3016,-1341,-3016,-1114,-2955,-1114],[-3014,815,-2550,815,-2550,1530,-3014,1530]];

  // Runway lights (seen by day as small fixtures): edge lights every 200 ft, 5 ft outside each
  // edge, with yellow lenses on the last 2,000 ft, left out where a taxiway joins (Bravo on the
  // west side, Charlie on the east); and ten lights across each end of the runway, just off the
  // concrete, green toward the airplanes landing, red toward the runway.
  var LIGHT_GAP = 60;
  function runwayLights(b) {
    var stem = hex("#d9c23a"), clear = hex("#eef1f2"), amber = hex("#f2c94c"), green = hex("#58c27a"), red = hex("#d9534f");
    var joins = { "-80": CONNECTORS, "80": EAST };
    for (var x = 35 - HALF; x < HALF; x += 200) {
      [-80, 80].forEach(function (z) {
        if (joins[z].some(function (cx) { return Math.abs(cx - x) < LIGHT_GAP; })) return;
        b.box(x, 0.8, z, 0.3, 1.6, 0.3, stem);
        b.box(x, 1.85, z, 0.75, 0.5, 0.75, HALF - Math.abs(x) < 2000 ? amber : clear);
      });
    }
    [-1, 1].forEach(function (end) {
      for (var k = 0; k < 10; k++) {
        var x = end * (HALF + 9), z = (k < 5 ? -1 : 1) * (26 + (k % 5) * 11);
        b.box(x, 0.4, z, 0.2, 0.8, 0.2, stem);
        b.box(x + end * 0.14, 1.0, z, 0.28, 0.4, 0.6, green);    // faces out, toward the approach
        b.box(x - end * 0.14, 1.0, z, 0.28, 0.4, 0.6, red);      // faces the runway
      }
    });
  }

  // Chain-link fences: [x, z] points along each one. Behind the T-hangar rows on the north ramp,
  // across the end of the lane you park in.
  var FENCES = [[[230, -1500], [1160, -1500]]];
  // The fence round the airport (OpenStreetMap), with fewer posts: it's seen from further away
  var PERIM = [[[187,-2288],[183,-2367],[936,-2366],[946,-2358],[969,-2358],[975,-2366],[1106,-2367],[1155,-2333],[1155,-2267],[1212,-2267],[1220,-2309],[1235,-2309]],[[1287,-2311],[1361,-2312],[1355,-1044],[4014,-1025],[5146,-1202],[5374,-1166],[5340,-1029],[5324,-932],[5324,-482],[5319,-423],[5300,-340],[5264,-255],[5239,-212],[5164,-129],[4650,254],[4537,407],[4426,736],[4404,774],[4334,868],[4256,933],[4203,962],[4105,994],[4054,1003],[2831,1022],[2793,1018],[2253,867],[2012,683],[988,701],[903,613],[-1524,607]],[[-46,-1057],[-46,-1076],[-77,-1077],[-76,-1057]],[[-260,-1123],[-259,-1245]],[[185,-2321],[235,-2326],[254,-2308],[254,-2106]],[[236,-2044],[16,-2040],[11,-1737]],[[32,-1592],[33,-1591],[68,-1589],[84,-1535],[58,-1533],[57,-1481],[115,-1482],[115,-1476]],[[-3702,-2400],[-3708,-2093],[-3618,-2092],[-3616,-2203],[-3479,-2200],[-3482,-2091],[-2645,-2097],[-2644,-2158],[-2113,-2164],[-2104,-2179],[-2103,-2400]],[[-2485,-1871],[-2650,-1867],[-2650,-1378]],[[-2650,-1378],[-2467,-1379],[-2487,-1932],[-2173,-1932],[-2055,-1950],[-1943,-1954],[-1933,-1936],[-1933,-1479],[-1829,-1479],[-1831,-1668],[-1870,-1693],[-1871,-1937],[-1848,-1968],[-1848,-1994],[-1866,-2006],[-1865,-2044],[-1755,-2055],[-1603,-2083],[-1461,-2131],[-1373,-2170],[-1372,-1878],[-1259,-1877],[-1262,-1567],[-670,-1567],[-670,-1511]],[[-1848,-1968],[-1815,-1974],[-1743,-2015],[-1725,-2013],[-1725,-1868]],[[-1720,-1135],[-1921,-1135],[-1920,-1479]],[[-4272,608],[-5795,605],[-5811,598],[-5910,515],[-6001,405],[-6074,267],[-6107,168],[-6127,63],[-6131,-16],[-6124,-139],[-6103,-231],[-6075,-315],[-6032,-403],[-5989,-472],[-5921,-554],[-4592,-1791],[-4442,-1906],[-4403,-1908],[-4389,-1924],[-3911,-1994],[-3912,-2023],[-2727,-2035],[-2727,-1944],[-2669,-1944],[-2660,-1938],[-2651,-1925],[-2650,-1867]]];
  var FENCE_H = 7, FENCE_TILE = 1;           // 7 ft tall; the wire pattern repeats every foot

  // The fence's posts and rails (solid); the wire mesh is a see-through picture (fenceMeshModel).
  function fencePosts(b) {
    var post = hex("#8d9399"), rail = hex("#9ba1a7");
    FENCES.concat(PERIM).forEach(function (f, fi) {
      for (var i = 0; i + 1 < f.length; i++) {
        var a = f[i], c = f[i + 1], L = Math.sqrt((c[0] - a[0]) * (c[0] - a[0]) + (c[1] - a[1]) * (c[1] - a[1])), n = Math.max(1, Math.round(L / (fi < FENCES.length ? 10 : 50)));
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
    FENCES.concat(PERIM).forEach(function (f) {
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
  // A metal pitched roof over x0..x1, z0..z1 starting at height y, its ridge along the longer side:
  // standing seams, pale skylight sheets, a ridge cap and gutters.
  function pitchedRoof(b, x0, x1, z0, z1, y, col, ends) {
    var o = 3, alongX = x1 - x0 >= z1 - z0, rh = Math.min(14, 0.08 * Math.min(x1 - x0, z1 - z0));
    x0 -= o; x1 += o; z0 -= o; z1 += o;
    var Y = y + rh, a0 = alongX ? x0 : z0, a1 = alongX ? x1 : z1, e0 = alongX ? z0 : x0, e1 = alongX ? z1 : x1, m = (e0 + e1) / 2;
    // A spot: a along the ridge, e across it (0 at the eave, 1 at the ridge) on side sd, lift above the sheet
    function pt(a, e, sd, lift) { var c = lerp(sd < 0 ? e0 : e1, m, e), h = lerp(y, Y, e) + (lift || 0); return alongX ? [a, h, c] : [c, h, a]; }
    [-1, 1].forEach(function (sd) {
      var n = alongX ? norm3([0, m - e0, sd * rh]) : norm3([sd * rh, m - e0, 0]), k = 0;
      b.quad(pt(a0, 0, sd), pt(a1, 0, sd), pt(a1, 1, sd), pt(a0, 1, sd), n, col);
      b.quad(pt(a0, 0, sd, -0.1), pt(a1, 0, sd, -0.1), pt(a1, 1, sd, -0.1), pt(a0, 1, sd, -0.1), [-n[0], -n[1], -n[2]], shade(col, 0.62));      // (in the shade underneath)
      function strip(a, w, f0, f1, lift, c) { b.quad(pt(a, f0, sd, lift), pt(a + w, f0, sd, lift), pt(a + w, f1, sd, lift), pt(a, f1, sd, lift), n, c); }
      for (var a = a0 + 4; a < a1 - 2; a += 4, k++) {
        strip(a, 0.35, 0, 1, 0.25, shade(col, k % 2 ? 0.86 : 0.9));
        if (k % 9 === 4) strip(a + 0.35, 3.65, 0.25, 0.75, 0.2, hex("#c9d6dc"));
      }
      var ez = sd < 0 ? e0 : e1, gut = shade(col, 0.72);
      if (alongX) b.box((x0 + x1) / 2, y - 0.2, ez, x1 - x0, 0.7, 0.6, gut); else b.box(ez, y - 0.2, (z0 + z1) / 2, 0.6, 0.7, z1 - z0, gut);
    });
    if (alongX) b.box((x0 + x1) / 2, Y + 0.1, m, x1 - x0, 0.5, 1.6, shade(col, 0.8)); else b.box(m, Y + 0.1, (z0 + z1) / 2, 1.6, 0.5, z1 - z0, shade(col, 0.8));
    [[a0 + o, -1], [a1 - o, 1]].forEach(function (g) {        // the two gable ends
      b.tri(alongX ? [g[0], y, e0 + o] : [e0 + o, y, g[0]], alongX ? [g[0], y, e1 - o] : [e1 - o, y, g[0]], alongX ? [g[0], Y, m] : [m, Y, g[0]],
            ends, alongX ? [g[1], 0, 0] : [0, 0, g[1]]);
    });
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
    // The land round it, running out into the haze (the fields' own haze hides them that far out).
    (function () {
      var n = 36, A1 = blob(X, Z, 1200, 1850, n, 0.08, 1.3), A2 = blob(X, Z, 4200, 6000, n, 0.05, 1.3), gi = hex("#8fae70"), go = mix3(gi, FOG, 0.75);
      for (var i = 0; i < n; i++) {
        var j = (i + 1) % n;
        [[A1[i], gi], [A1[j], gi], [A2[j], go], [A1[i], gi], [A2[j], go], [A2[i], go]].forEach(function (q) { b.v([q[0][0], 0.3, q[0][1]], [0, 1, 0], q[1]); });
      }
    })();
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

  // An eight-sided block: radius r0 at the bottom (y0), r1 at the top (y1).
  function octagon(b, cx, cz, r0, r1, y0, y1, col, top) {
    for (var i = 0; i < 8; i++) {
      var a = (i - 0.5) * Math.PI / 4, c = (i + 0.5) * Math.PI / 4, am = i * Math.PI / 4;
      b.quad([cx + Math.cos(a) * r0, y0, cz + Math.sin(a) * r0], [cx + Math.cos(c) * r0, y0, cz + Math.sin(c) * r0],
             [cx + Math.cos(c) * r1, y1, cz + Math.sin(c) * r1], [cx + Math.cos(a) * r1, y1, cz + Math.sin(a) * r1], [Math.cos(am), 0, Math.sin(am)], col);
      if (top) {
        b.tri([cx, y1, cz], [cx + Math.cos(a) * r1, y1, cz + Math.sin(a) * r1], [cx + Math.cos(c) * r1, y1, cz + Math.sin(c) * r1], top, [0, 1, 0]);
        b.tri([cx, y0, cz], [cx + Math.cos(a) * r0, y0, cz + Math.sin(a) * r0], [cx + Math.cos(c) * r0, y0, cz + Math.sin(c) * r0], shade(top, 0.8), [0, -1, 0]);
      }
    }
  }
  // One airport building (a line of BUILDINGS): sheet-metal hangar, T-hangar row, control tower or terminal.
  function isHangar(r) { return r[6] === "h" || r[6] === "b"; }
  // A building of any outline, with a flat roof: windows all round if `glazed`, otherwise a plain warehouse
  function polyBuilding(b, q, h, col, glazed) {
    var c = hex(col), area = 0, up = [0, 1, 0], roof = shade(c, 0.86);
    q.forEach(function (p, i) { var n = q[(i + 1) % q.length]; area += p[0] * n[1] - n[0] * p[1]; });
    q.forEach(function (p, i) {
      var n = q[(i + 1) % q.length], dx = n[0] - p[0], dz = n[1] - p[1], L = Math.sqrt(dx * dx + dz * dz), sg = area > 0 ? 1 : -1, N = [sg * dz / L, 0, -sg * dx / L];
      if (L < 0.5) return;
      function face(a0, a1, y0, y1, o, k) {
        function at(a, y) { return [p[0] + dx * a / L + N[0] * o, y, p[1] + dz * a / L + N[2] * o]; }
        b.quad(at(a0, y0), at(a1, y0), at(a1, y1), at(a0, y1), N, k);
      }
      face(0, L, 0, h + 2, 0, c); face(0, L, h, h + 2, 0.2, shade(c, 0.78)); face(0, L, 0, 1.4, 0.2, hex("#8b8f92"));
      if (glazed && L > 12) {
        var m = Math.max(1, Math.round((L - 5) / 6)), w = (L - 5) / m;
        for (var k = 0; k < m; k++) { face(2.5 + k * w + 0.2, 2.5 + (k + 1) * w - 0.2, 2.6, 7, 0.25, hex("#35505f")); face(2.5 + k * w + 0.2, 2.5 + (k + 1) * w - 0.2, 7, 11, 0.25, hex("#6f90a4")); }
      }
      if (!glazed && L > 200) for (var d = 20; d < L - 20; d += 24) face(d, d + 10, 0.5, 11, 0.3, hex("#5a6067"));      // loading docks
    });
    triangulate(q).forEach(function (t) { b.tri([t[0][0], h, t[0][1]], [t[1][0], h, t[1][1]], [t[2][0], h, t[2][1]], roof, up); });
  }
  function building(b, r) {
    if (r[6] === "p") return polyBuilding(b, POLY[r[8]], r[4], r[5], true);
    var c = hex(r[5]), x0 = Math.min(r[0], r[2]), x1 = Math.max(r[0], r[2]), z0 = Math.min(r[1], r[3]), z1 = Math.max(r[1], r[3]),
      h = r[4], face = r[7] || "e", cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, dark = hex("#2c3238"), glass = hex("#35505f"), sky = hex("#7f9fb4");
    var OUT = { e: [0, 0, 1], w: [0, 0, -1], n: [1, 0, 0], s: [-1, 0, 0] }, BACK = { e: "w", w: "e", n: "s", s: "n" };
    function len(f) { return f === "e" || f === "w" ? x1 - x0 : z1 - z0; }
    // A rectangle on wall f: feet a0..a1 along it, y0..y1 high, `out` in front of it.
    function wall(f, a0, a1, y0, y1, col, out) {
      var o = out || 0.16, P, x, z;
      if (f === "e" || f === "w") { z = f === "e" ? z1 + o : z0 - o; P = [[x0 + a0, y0, z], [x0 + a1, y0, z], [x0 + a1, y1, z], [x0 + a0, y1, z]]; }
      else { x = f === "n" ? x1 + o : x0 - o; P = [[x, y0, z0 + a0], [x, y0, z0 + a1], [x, y1, z0 + a1], [x, y1, z0 + a0]]; }
      b.quad(P[0], P[1], P[2], P[3], OUT[f], col);
    }
    function window(f, a0, a1, y0, y1, pane) {
      wall(f, a0 - 0.4, a1 + 0.4, y0 - 0.4, y1 + 0.4, hex("#d5d9dc"), 0.2);
      var n = Math.max(1, Math.round((a1 - a0) / pane)), w = (a1 - a0) / n;
      for (var i = 0; i < n; i++) {
        var p0 = a0 + i * w + 0.15, p1 = a0 + (i + 1) * w - 0.15, ym = lerp(y0, y1, 0.55);
        wall(f, p0, p1, y0, ym, glass, 0.38); wall(f, p0, p1, ym, y1, shade(sky, 0.86 + (i * 7 % 5) * 0.04), 0.38);
      }
    }
    if (r[6] === "w") {
      // Control tower: a base building, a tall shaft with slit windows, a walkway with a rail, and a
      // glass cab leaning outward under a flat roof with its antennas.
      var R = (x1 - x0) / 2, conc = shade(c, 0.97), y;
      b.box(cx, 6, cz, 34, 12, 34, shade(c, 0.9)); b.box(cx, 12.3, cz, 35, 0.8, 35, shade(c, 0.7));
      ["e", "w", "n", "s"].forEach(function (f) {
        var L = OUT[f], T = [L[2], 0, -L[0]];
        function pane(a, w, y0, y1, o, col) { var P = [[a - w / 2, y0], [a + w / 2, y0], [a + w / 2, y1], [a - w / 2, y1]].map(function (q) { return [cx + L[0] * (17 + o) + T[0] * q[0], q[1], cz + L[2] * (17 + o) + T[2] * q[0]]; }); b.quad(P[0], P[1], P[2], P[3], L, col); }
        [-11, -4.5, 4.5, 11].forEach(function (a) {
          if (f === "e" && a === 4.5) return;
          pane(a, 4.6, 4.1, 8.4, 0.1, hex("#d5d9dc")); pane(a, 4, 4.4, 6.3, 0.2, glass); pane(a, 4, 6.3, 8.1, 0.2, shade(sky, 0.9));
        });
        pane(0, 34, 0, 1.2, 0.08, hex("#8b8f92"));
        if (f === "e") { pane(4.5, 4.3, 0, 8, 0.12, shade(c, 0.6)); pane(4.5, 3.5, 0.2, 7.5, 0.24, hex("#4c5964")); pane(5.7, 0.3, 3.3, 3.7, 0.36, hex("#d8dadc")); }
      });
      octagon(b, cx, cz, R * 0.62, R * 0.58, 12, h - 19, conc);
      for (y = 20; y < h - 24; y += 11) [0, 2, 4, 6].forEach(function (k) {
        var a = k * Math.PI / 4, q = R * 0.6 * Math.cos(Math.PI / 8) + 0.12, al = k % 4 === 0;
        b.box(cx + Math.cos(a) * q, y + 2.5, cz + Math.sin(a) * q, al ? 0.3 : 2.2, 5, al ? 2.2 : 0.3, dark);
      });
      octagon(b, cx, cz, R * 0.6, R * 1.02, h - 19, h - 15.5, shade(c, 0.86));
      octagon(b, cx, cz, R * 1.08, R * 1.08, h - 15.5, h - 14.7, shade(c, 0.75), shade(c, 0.8));
      octagon(b, cx, cz, R * 0.8, R * 0.82, h - 14.7, h - 12, conc);
      octagon(b, cx, cz, R * 0.82, R * 0.9, h - 12, h - 7.5, hex("#2b4757"));
      octagon(b, cx, cz, R * 0.9, R * 0.97, h - 7.5, h - 3.2, hex("#5f8296"));
      octagon(b, cx, cz, R * 1.08, R * 1.1, h - 3.2, h - 1.2, shade(c, 0.94), shade(c, 0.85));
      for (var i = 0; i < 8; i++) {
        var a = (i + 0.5) * Math.PI / 4, ca = Math.cos(a), sa = Math.sin(a), a2 = a + Math.PI / 4, q = R * 1.06;
        b.post([cx + ca * R * 0.83, h - 12, cz + sa * R * 0.83], [cx + ca * R * 0.98, h - 3.2, cz + sa * R * 0.98], 0.22, hex("#e6e8ea"));
        b.box(cx + ca * q, h - 13, cz + sa * q, 0.18, 3.6, 0.18, hex("#8d9399"));
        [h - 11.3, h - 13].forEach(function (yy) { b.post([cx + ca * q, yy, cz + sa * q], [cx + Math.cos(a2) * q, yy, cz + Math.sin(a2) * q], 0.07, hex("#8d9399")); });
      }
      b.box(cx + 3, h - 0.2, cz - 2, 6, 2, 5, hex("#9aa0a6"));
      [[-6, -5, 11], [5, 6, 8], [-5, 6, 6]].forEach(function (q) { b.post([cx + q[0], h - 1.2, cz + q[1]], [cx + q[0], h + q[2], cz + q[1]], 0.12, hex("#50555a")); });
      return;
    }
    b.box(cx, h / 2, cz, x1 - x0, h, z1 - z0, c);
    // Every wall: a concrete footing, the ribs of the metal sheets, trim at the corners and top
    ["e", "w", "n", "s"].forEach(function (f) {
      var L = len(f), rib = shade(c, 0.9);
      if (isHangar(r)) for (var a = 3; a < L - 2; a += 3) wall(f, a, a + 0.4, 1.4, h - 0.6, rib);
      wall(f, -0.2, L + 0.2, 0, 1.4, hex("#8b8f92"), 0.2);
      wall(f, 0, L, h - 0.8, h, shade(c, 0.76), 0.22);
    });
    [[x0, 1, z0, 1], [x0, 1, z1, -1], [x1, -1, z0, 1], [x1, -1, z1, -1]].forEach(function (q) { b.box(q[0] + q[1] * 0.34, (h + 1.4) / 2, q[2] + q[3] * 0.34, 1.13, h - 1.4, 1.13, shade(c, 0.76)); });
    function manDoor(f, a) {
      wall(f, a - 0.4, a + 3.4, 0, 7.5, shade(c, 0.7), 0.24); wall(f, a, a + 3, 0.2, 7.1, hex("#5d6b78"), 0.4);
      wall(f, a + 2.4, a + 2.7, 3.2, 3.6, hex("#d8dadc"), 0.56); wall(f, a + 0.9, a + 2.1, 8.6, 9.2, hex("#f3efd8"), 0.5);
    }
    if (isHangar(r)) {
      pitchedRoof(b, x0, x1, z0, z1, h, hex("#9aa4ad"), c);
      var L = len(face), row = r[6] === "h" && (Math.min(x1 - x0, z1 - z0) < 60 || h <= 16);
      if (row) {
        // T-hangars: a door for each airplane, on both sides, in folding panels
        [face, BACK[face]].forEach(function (f) {
          var n = Math.max(1, Math.round((L - 4) / 46)), w = (L - 4) / n, top = Math.min(12, h - 2);
          for (var i = 0; i < n; i++) {
            var d0 = 2 + i * w + 2, d1 = 2 + (i + 1) * w - 2, dc = shade(c, 0.83);
            wall(f, d0 - 0.6, d1 + 0.6, 0, top + 0.7, shade(c, 0.6), 0.26);
            wall(f, d0, d1, 0.25, top, dc, 0.42);
            wall(f, d0, d1, top / 2 - 0.12, top / 2 + 0.12, shade(c, 0.5), 0.6);
            for (var v = 1; v < 10; v++) wall(f, lerp(d0, d1, v / 10) - 0.12, lerp(d0, d1, v / 10) + 0.12, 0.25, top, shade(c, v % 5 ? 0.74 : 0.62), 0.55);
          }
        });
      } else {
        // A big sliding door: tall leaves with a window in each, hung from a track
        var a0 = 0.1 * L, a1 = 0.9 * L, n = Math.max(4, 2 * Math.round((a1 - a0) / 44)), w = (a1 - a0) / n, top = 0.8 * h;
        wall(face, a0 - 1, a1 + 1, 0, top + 1.6, shade(c, 0.55), 0.26);
        for (var i = 0; i < n; i++) {
          var p0 = a0 + i * w, p1 = p0 + w - 0.35;
          wall(face, p0, p1, 0.3, top, shade(c, i % 2 ? 0.80 : 0.85), 0.42);
          for (var v = 1; v < 6; v++) wall(face, lerp(p0, p1, v / 6) - 0.15, lerp(p0, p1, v / 6) + 0.15, 0.3, top, shade(c, 0.74), 0.56);
          wall(face, lerp(p0, p1, 0.2), lerp(p0, p1, 0.8), top * 0.62, top * 0.78, glass, 0.7);
          wall(face, lerp(p0, p1, 0.2), lerp(p0, p1, 0.8), top * 0.70, top * 0.78, sky, 0.8);
        }
        manDoor(face, 0.04 * L);
      }
      ["e", "w", "n", "s"].forEach(function (f) { if (f !== face && f !== BACK[face]) manDoor(f, len(f) * 0.42); });
      if (!row) manDoor(BACK[face], len(face) * 0.3);
    } else {
      // Terminal and FBO: bands of windows all round, a glass entrance under a canopy, roof wall and units
      b.box(cx, h + 0.3, cz, x1 - x0 - 4, 0.6, z1 - z0 - 4, shade(c, 0.8));
      [[cx, z0 + 0.6, x1 - x0, 1.2], [cx, z1 - 0.6, x1 - x0, 1.2], [x0 + 0.6, cz, 1.2, z1 - z0], [x1 - 0.6, cz, 1.2, z1 - z0]].forEach(function (q) {
        b.box(q[0], h + 1.2, q[1], q[2], 2.4, q[3], shade(c, 0.9));
      });
      ["e", "w", "n", "s"].forEach(function (f) {
        var L = len(f), two = h > 30;
        if (f !== face) window(f, 0.06 * L, 0.94 * L, 0.18 * h, 0.4 * h, 6);
        else { window(f, 0.04 * L, 0.4 * L, 0.12 * h, 0.42 * h, 6); window(f, 0.6 * L, 0.96 * L, 0.12 * h, 0.42 * h, 6); window(f, 0.43 * L, 0.57 * L, 0.6, 0.42 * h, 4); }
        window(f, 0.06 * L, 0.94 * L, (two ? 0.62 : 0.58) * h, 0.84 * h, 6);
        wall(f, 0, L, 0.48 * h, 0.52 * h, shade(c, 0.78), 0.24);
      });
      var o = OUT[face], along = o[0] === 0, W = 0.2 * len(face), fx = cx + o[0] * (x1 - x0) / 2, fz = cz + o[2] * (z1 - z0) / 2, cy = 0.46 * h;
      b.box(fx + o[0] * 7, cy, fz + o[2] * 7, along ? W : 14, 1.2, along ? 14 : W, hex("#e8eaec"));
      [-0.45, -0.15, 0.15, 0.45].forEach(function (k) { b.post([fx + o[0] * 12.5 + (along ? k * W : 0), 0, fz + o[2] * 12.5 + (along ? 0 : k * W)], [fx + o[0] * 12.5 + (along ? k * W : 0), cy, fz + o[2] * 12.5 + (along ? 0 : k * W)], 0.4, hex("#b9bec3")); });
      for (var ux = x0 + 20; ux < x1 - 12; ux += 38) {
        b.box(ux, h + 3, cz + 8, 11, 5, 8, hex("#a4aab0")); b.box(ux, h + 5.7, cz + 8, 6, 0.5, 6, hex("#565b60"));
      }
    }
  }

  function bshadeModel() {                       // the buildings' shadows on the ground: the sun is high, to the south-west
    var b = new Builder(), k = [0, 0, 0];
    function swept(x0, z0, x1, z1, h0, h1) { var a = h0 * 0.412, c = h0 * 0.47, d = h1 * 0.412, e = h1 * 0.47; flatPoly(b, [[x0 + a, z0 + c], [x1 + a, z0 + c], [x1 + d, z0 + e], [x1 + d, z1 + e], [x0 + d, z1 + e], [x0 + a, z1 + c]], 0, k); }
    function outline(q, h) {                     // the shadow of any outline: where its roof's lands, and what each wall sweeps
      var dx = h * 0.412, dz = h * 0.47;
      triangulate(q).forEach(function (t) { b.tri([t[0][0] + dx, 0, t[0][1] + dz], [t[1][0] + dx, 0, t[1][1] + dz], [t[2][0] + dx, 0, t[2][1] + dz], k, [0, 1, 0]); });
      q.forEach(function (p, i) { var n = q[(i + 1) % q.length]; b.quad([p[0], 0, p[1]], [n[0], 0, n[1]], [n[0] + dx, 0, n[1] + dz], [p[0] + dx, 0, p[1] + dz], [0, 1, 0], k); });
    }
    NEIGHBORS.forEach(function (n) { outline(n[2], n[0]); });
    signLayout().forEach(function (L) { var w = (L.w + 0.5) / 2, along = L.n[0] === 0; swept(L.x - (along ? w : 0.25), L.z - (along ? 0.25 : w), L.x + (along ? w : 0.25), L.z + (along ? 0.25 : w), SIGN_Y - 0.25, SIGN_Y + SIGN_H + 0.25); });
    BUILDINGS.forEach(function (r) {
      if (r[6] === "w") {                          // (its base, its shaft and its cab, each as far away as it's high)
        var cx = (r[0] + r[2]) / 2, cz = (r[1] + r[3]) / 2, R = Math.abs(r[2] - r[0]) / 2;
        [[17, 0, 12], [R * 0.6, 12, r[4] - 19], [R * 1.08, r[4] - 15.5, r[4] - 1.2]].forEach(function (q) { swept(cx - q[0], cz - q[0], cx + q[0], cz + q[0], q[1], q[2]); });
        return;
      }
      if (r[6] === "p") return outline(POLY[r[8]], r[4]);
      var o = isHangar(r) ? 3 : 0, x0 = Math.min(r[0], r[2]) - o, x1 = Math.max(r[0], r[2]) + o, z0 = Math.min(r[1], r[3]) - o, z1 = Math.max(r[1], r[3]) + o, dx = r[4] * 0.412, dz = r[4] * 0.47;
      flatPoly(b, [[x0, z0], [x1, z0], [x1 + dx, z0 + dz], [x1 + dx, z1 + dz], [x0 + dx, z1 + dz], [x0, z1]], 0, k);
    });
    return b;
  }
  // Cars in the car parks, in rows, some of the spaces empty (the same every time)
  function parkedCars(b) {
    var cols = ["#e9eaec", "#1d1f22", "#8b9096", "#5a6f8a", "#9b2b2b", "#c9ccd0", "#3c4a3a"].map(hex), dark = hex("#47535c"), seed = 31;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    LOTS.forEach(function (q) {
      var x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, x, z;
      for (var i = 0; i < q.length; i += 2) { x0 = Math.min(x0, q[i]); x1 = Math.max(x1, q[i]); z0 = Math.min(z0, q[i + 1]); z1 = Math.max(z1, q[i + 1]); }
      if (z0 < -2200) return;                                             // (the warehouse's yard: trucks, not cars)
      for (z = z0 + 14, i = 0; z < z1 - 8; z += i++ % 2 ? 19 : 43) for (x = x0 + 8; x < x1 - 6; x += 9.5) {
        if (rnd() < 0.55 || ![[-5, -10], [5, -10], [-5, 10], [5, 10]].every(function (o) { return inRing(q, x + o[0], z + o[1]); })) continue;
        b.box(x, 1.9, z, 6, 2.4, 15, cols[Math.floor(rnd() * cols.length)]); b.box(x, 3.8, z, 5, 1.4, 7, dark);
      }
    });
  }
  function staticModel() {
    var b = new Builder();
    BUILDINGS.forEach(function (r) { building(b, r); });
    NEIGHBORS.forEach(function (n) { polyBuilding(b, n[2], n[0], n[1]); });
    parkedCars(b);
    // Airport signs: a dark box on two short legs; the sign faces are a picture (signModel).
    signLayout().forEach(function (L) {
      var w = L.w + 0.5, h = SIGN_H + 0.5, d = 0.5, along = L.n[0] === 0;     // along = the sign runs north-south
      b.box(L.x, SIGN_Y + SIGN_H / 2, L.z, along ? w : d, h, along ? d : w, hex("#1a1a1a"));
      [[0, w - 0.3, 0.02, "#7d838a"], [-0.3 * w, 0.14, 0.07, "#9298a0"], [0.3 * w, 0.14, 0.07, "#9298a0"]].forEach(function (q) {        // its back: a plain sheet with two ribs
        var o = d / 2 + q[2] / 2, x = L.x - L.n[0] * o + (along ? q[0] : 0), z = L.z - L.n[2] * o + (along ? 0 : q[0]);
        b.box(x, SIGN_Y + SIGN_H / 2, z, along ? q[1] : q[2], h - 0.3, along ? q[2] : q[1], hex(q[3]));
      });
      [-0.35, 0.35].forEach(function (f) {
        var lx = L.x + (along ? f * L.w : 0), lz = L.z + (along ? 0 : f * L.w);
        b.box(lx, SIGN_Y / 2, lz, 0.3, SIGN_Y, 0.3, hex("#6b6f73"));
      });
    });
    amazonModel(b);
    fencePosts(b);
    runwayLights(b);

    taxiLights(b);
    approachLights(b);
    return b;
  }

  function inPoly(q, x, z) { return inRing(q.reduce(function (a, p) { a.push(p[0], p[1]); return a; }, []), x, z); }
  function toLine(x, z, ax, az, bx, bz) {      // how far a spot is from a line's nearest point
    var dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1);
    return Math.sqrt((x - ax - dx * t) * (x - ax - dx * t) + (z - az - dz * t) * (z - az - dz * t));
  }
  // Trees: scattered in clumps, and along the hedgerows round the pattern (same every time).
  var TREES = (function () {
    var out = [], seed = 7, greens = ["#4a7a3c", "#588a45", "#62944a", "#50803f", "#6a9553", "#75935a"].map(hex);
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    function clear(x, z) {
      if (x > -4800 && x < 4800 && z > -2800 && z < 1900) return true;              // keep the airport clear
      if (Math.abs(z) < 800 && Math.abs(x) < 9500) return true;                     // and the way in to each runway
      if (NEIGHBORS.some(function (n) { return n[2].some(function (p) { return Math.abs(p[0] - x) < 330 && Math.abs(p[1] - z) < 330; }) || inPoly(n[2], x, z); })) return true;
      if (ROADS.some(function (r) { for (var i = 3; i < r.length; i += 2) if (toLine(x, z, r[i - 2], r[i - 1], r[i], r[i + 1]) < r[0] / 2 + 22) return true; return false; })) return true;
      if (Math.abs(x - AMAZON.x) < 1100 && Math.abs(z - AMAZON.z) < 1000) return true;   // and the landmarks
      return Math.abs(x - QUARRY.x) < 1700 && Math.abs(z - QUARRY.z) < 2200;
    }
    function tree(x, z, k) {
      if (clear(x, z)) return;
      var h = (26 + rnd() * 28) * k, c = greens[Math.floor(rnd() * greens.length)], t = 0.85 + rnd() * 0.3;
      out.push({ x: x, z: z, h: h, w: h * (0.75 + rnd() * 0.45), col: [c[0] * t, c[1] * t, c[2] * t], pic: Math.floor(rnd() * 4), flip: rnd() < 0.5 });
    }
    for (var t = 0; t < 520; t++) {
      var cx = -26000 + rnd() * 52000, cz = -20000 + rnd() * 40000, n = 2 + Math.floor(rnd() * 6);
      for (var k = 0; k < n; k++) tree(cx + rnd() * 190, cz + rnd() * 190, 1);
    }
    for (var a = -13600; a <= 14400; a += 2400) for (var s = -14400; s < 14400; s += 1200) for (var d = 0; d < 2; d++) {
      if (rnd() < 0.55) continue;                                                   // gaps in the hedges
      for (var q = rnd() * 60; q < 1200; q += 45 + rnd() * 110) {
        var o = (rnd() - 0.5) * 22;
        if (d) tree(a + o, s + q, 0.8); else tree(s + q, a + o, 0.8);
      }
    }
    return out;
  })();
  // Each tree is one upright picture that turns to face you (drawn by its own small program).
  function treesModel() {
    var b = new Builder();
    TREES.forEach(function (t) {
      var u0 = (t.pic % 2) / 2, v0 = Math.floor(t.pic / 2) / 2, ua = t.flip ? u0 + 0.5 : u0, ub = t.flip ? u0 : u0 + 0.5, w = t.w / 2;
      b.quad([t.x, 0, t.z], [t.x, 0, t.z], [t.x, 0, t.z], [t.x, 0, t.z], [0, 0, 0], t.col, [[ua, v0 + 0.5], [ub, v0 + 0.5], [ub, v0], [ua, v0]]);
      // where each corner goes, kept in the normal: across, up
      [[-w, 0], [w, 0], [w, t.h], [-w, 0], [w, t.h], [-w, t.h]].forEach(function (c, i) {
        var at = b.d.length - 66 + i * 11 + 3; b.d[at] = c[0]; b.d[at + 1] = c[1];
      });
    });
    return b;
  }
  // Four trees in one picture. Red = how bright, green = the tree's shape, blue = leaves (full) or trunk (none).
  function treeCanvas() {
    var c = document.createElement("canvas"), S = 256, g, seed = 23;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    c.width = c.height = S * 2; g = c.getContext("2d");
    g.fillStyle = "rgb(120,0,255)"; g.fillRect(0, 0, S * 2, S * 2);
    for (var k = 0; k < 4; k++) {
      g.save(); g.translate((k % 2) * S, Math.floor(k / 2) * S);
      g.beginPath(); g.rect(3, 3, S - 6, S - 3); g.clip();
      g.strokeStyle = "rgb(120,255,0)"; g.lineCap = "round";
      g.lineWidth = 13; g.beginPath(); g.moveTo(S / 2, S + 8); g.lineTo(S / 2 + 3, S * 0.6); g.stroke();
      g.lineWidth = 6;
      [[-46, 0.5], [44, 0.46], [-20, 0.36]].forEach(function (q) { g.beginPath(); g.moveTo(S / 2, S * 0.78); g.lineTo(S / 2 + q[0], S * q[1]); g.stroke(); });
      // The crown: a few big lobes, each filled with small clumps of leaves, dark below and bright on top
      var lobes = [[0.5, 0.42, 0.30]], i, m;
      for (i = 0; i < 6; i++) { var a = i / 6 * Math.PI * 2 + rnd(); lobes.push([0.5 + Math.cos(a) * 0.23, 0.45 + Math.sin(a) * (k === 1 ? 0.27 : 0.21), 0.13 + rnd() * 0.07]); }
      var dots = [];
      lobes.forEach(function (o) {
        for (m = 0; m < 900 * o[2]; m++) {
          var an = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * o[2], dx = Math.cos(an) * r, dy = Math.sin(an) * r;
          dots.push([(o[0] + dx) * S, (o[1] + dy) * S, 6 + rnd() * 8, 118 - dy / o[2] * 62 - dx / o[2] * 22 + (0.45 - o[1] - dy) * 90 + (rnd() - 0.5) * 56, rnd()]);
        }
      });
      dots.sort(function (p, q) { return p[4] - q[4]; });
      dots.forEach(function (d) {
        g.fillStyle = "rgb(" + Math.round(clamp(d[3], 30, 235)) + ",255,255)";
        g.beginPath(); g.ellipse(S / 2 + (d[0] - S / 2) * 0.93, 0.47 * S + (d[1] - 0.45 * S) * 0.86, d[2], d[2] * 0.7, d[4] * 6, 0, Math.PI * 2); g.fill();      // (drawn a little smaller, so no crown is cut off at the picture's edge)
      });
      g.restore();
    }
    return c;
  }
  var TREE_VS = "attribute vec3 aPos; attribute vec3 aNor; attribute vec3 aCol; attribute vec2 aUv;" +
    "uniform mat4 uVP; uniform vec3 uCam; uniform float uFogDist; varying vec3 vCol; varying vec2 vUv; varying float vFog;" +
    "void main() {" +
    "  vec2 t = uCam.xz - aPos.xz; t /= max(length(t), 0.001);" +
    // (seen from above they lie back toward you, so they aren't thin lines from up there)
    "  float k = 0.92 * smoothstep(0.3, 0.95, (uCam.y - aPos.y) / max(length(uCam - aPos), 0.001));" +
    "  vec3 w = aPos + vec3(-t.y * aNor.x, 0.0, t.x * aNor.x) + vec3(-t.x * k, sqrt(1.0 - k * k), -t.y * k) * aNor.y;" +
    "  float d = length(w - uCam) / uFogDist; vFog = clamp(1.0 - exp(-d * d), 0.0, 1.0);" +
    "  vCol = aCol; vUv = aUv; gl_Position = uVP * vec4(w, 1.0);" +
    "}";
  var TREE_FS = "precision mediump float; uniform sampler2D uTex; uniform vec3 uFog; varying vec3 vCol; varying vec2 vUv; varying float vFog;" +
    "void main() {" +
    "  vec4 t = texture2D(uTex, vUv); if (t.g < 0.42) discard;" +
    "  vec3 c = mix(vec3(0.42, 0.36, 0.29), vCol, t.b) * (0.22 + 1.55 * t.r);" +
    "  gl_FragColor = vec4(mix(c, uFog, vFog), 1.0);" +
    "}";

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
    var c = document.createElement("canvas"), W = 2048, H = 1024;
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
    // Each cloud: a flat gray base, then many small bright puffs heaped up on it, smaller toward the edges.
    for (var k = 0; k < 20; k++) {
      var cx = rnd() * W, cy = H * (0.5 + rnd() * 0.24), size = 14 + rnd() * 24, fade = 1 - Math.max(0, (cy / H - 0.62) / 0.2) * 0.6, q, f, up;
      for (q = 0; q < 14; q++) { f = rnd() * 2 - 1; puff(cx + f * size * 2.2, cy + size * 0.7, size * (0.45 + 0.4 * (1 - f * f)), "182,194,209", 0.34 * fade); }
      for (q = 0; q < 70; q++) {
        f = rnd() * 2 - 1; up = rnd() * (1 - f * f);
        var lit = Math.round(224 + 31 * up);
        puff(cx + f * size * 2.3, cy + size * 0.55 - up * size * 2.3, size * (0.16 + rnd() * 0.34) * (1.25 - 0.6 * Math.abs(f)), lit + "," + Math.min(255, lit + 3) + "," + Math.min(255, lit + 9), 0.5 * fade);
      }
    }
    // Thin high streaks
    for (k = 0; k < 26; k++) puff(rnd() * W, H * (0.2 + rnd() * 0.25), 30 + rnd() * 70, "255,255,255", 0.05);
    return c;
  }

  /* ----- pictures painted on the ground ----- */
  var AP = { x0: -4300, x1: 4300, z0: -2700, z1: 1700, w: 2048, h: 1024 };   // the airport picture

  // Taxiways and ramps, traced off the FAA airport diagram for KTKI: groups of outlines in feet,
  // [evenOdd, [[x, z, x, z, ...], ...]] (x = north, z = east). Made by a script from the diagram PDF.
  var PAVEMENT = [[1,[[-871,-1519,-1207,-1519,-1207,-1514,-1264,-1514,-1264,-1377,-871,-1377]]],[1,[[-1298,-1874,-1376,-1875,-1376,-1866,-1763,-1866,-1763,-1746,-1752,-1745,-1740,-1741,-1729,-1734,-1720,-1724,-1716,-1716,-1713,-1707,-1712,-1672,-1418,-1672,-1407,-1670,-1398,-1666,-1387,-1658,-1380,-1649,-1392,-1645,-1392,-1637,-1394,-1629,-1398,-1624,-1593,-1621,-1592,-1601,-1578,-1601,-1576,-1599,-1575,-1573,-1592,-1571,-1592,-1547,-1584,-1548,-1583,-1542,-1576,-1542,-1575,-1476,-1718,-1476,-1718,-1377,-1571,-1377,-1571,-1476,-1438,-1479,-1422,-1475,-1408,-1466,-1393,-1453,-1389,-1440,-1379,-1377,-1298,-1377]]],[1,[[-2008,-1384,-2046,-1384,-2045,-1377,-2008,-1377]]],[1,[[-2110,-1477,-2224,-1476,-2224,-1377,-2111,-1377]]],[1,[[-2666,-1662,-2680,-1662,-2679,-1940,-2917,-1940,-2917,-1377,-2667,-1377]]],[1,[[-3227,-1431,-3228,-1724,-3429,-1724,-3429,-1377,-3225,-1377]]],[1,[[-2330,716,-2327,794,-2302,829,-2296,978,-2292,1368,-2258,1370,-2258,713]]],[1,[[-3129,-751,-3127,-764,-3124,-773,-3120,-779,-3114,-787,-3107,-793,-3098,-798,-3089,-802,-2942,-827,-2931,-828,-2258,-828,-2258,-868,-2613,-868,-2623,-872,-2628,-876,-2635,-886,-2636,-1200,-2634,-1207,-2629,-1212,-2620,-1217,-2474,-1213,-2474,-1222,-2490,-1222,-2490,-1270,-2542,-1271,-2543,-1265,-2547,-1254,-2550,-1250,-2558,-1244,-2567,-1240,-2574,-1239,-2607,-1238,-2621,-1243,-2626,-1248,-2630,-1253,-2632,-1259,-2634,-1276,-2635,-1304,-2659,-1304,-2659,-890,-2660,-886,-2664,-881,-2676,-871,-2681,-868,-2724,-868,-2737,-870,-2749,-875,-2759,-882,-2766,-892,-2771,-904,-2773,-917,-2773,-1037,-2724,-1037,-2724,-1048,-2667,-1048,-2667,-1377,-2917,-1377,-2917,-1048,-2846,-1048,-2840,-1047,-2834,-1043,-2828,-1036,-2825,-1030,-2825,-1024,-2825,-924,-2826,-910,-2830,-900,-2836,-891,-2844,-882,-2853,-876,-2863,-871,-2870,-869,-2880,-868,-2927,-869,-2942,-873,-2956,-881,-3010,-933,-3016,-938,-3029,-946,-3044,-950,-3052,-950,-3148,-950,-3165,-947,-3173,-943,-3184,-934,-3202,-934,-3203,-923,-3205,-916,-3210,-905,-3214,-898,-3223,-889,-3230,-884,-3240,-878,-3248,-876,-3263,-874,-3317,-874,-3328,-875,-3339,-878,-3350,-884,-3357,-889,-3365,-898,-3372,-908,-3376,-923,-3377,-934,-3377,-977,-3371,-997,-3366,-1011,-3360,-1021,-3354,-1030,-3347,-1037,-3336,-1044,-3327,-1047,-3318,-1049,-3217,-1052,-3225,-1377,-3429,-1377,-3429,-713,-3375,-713,-3375,-751,-3374,-764,-3370,-777,-3364,-790,-3354,-802,-3343,-811,-3330,-818,-3316,-822,-3303,-823,-3261,-823,-3250,-822,-3242,-820,-3231,-815,-3218,-805,-3212,-799,-3206,-789,-3203,-781,-3201,-770,-3201,-713,-3129,-713]]],[1,[[-3924,-75,-3935,-114,-3935,-434,-3918,-495,-3903,-500,-3717,-500,-3717,-599,-3903,-599,-3934,-599,-3949,-596,-3966,-588,-3973,-585,-3988,-569,-3994,-560,-4004,-541,-4007,-531,-4008,-523,-4010,-91,-4030,-91,-4031,271,-4027,384,-3981,437,-3918,463,-3717,460,-3717,354,-3819,355,-3884,345,-3910,324,-3933,270,-3934,261,-3937,203,-3935,141,-3918,76,-3717,76,-3717,-75]]],[1,[[-3412,286,-3421,270,-3424,253,-3426,192,-3423,142,-3405,75,-3501,75,-3501,-75,-3717,-75,-3717,76,-3519,76,-3520,271,-3517,353,-3717,354,-3717,460,-3366,456,-2258,455,-2258,355,-3371,342,-3394,331]]],[1,[[-3540,-500,-3526,-496,-3511,-434,-3501,-410,-3501,-75,-3426,-75,-3348,-75,-3362,-76,-3377,-80,-3391,-88,-3403,-98,-3414,-111,-3421,-125,-3425,-139,-3427,-153,-3426,-420,-3425,-434,-3423,-444,-3416,-459,-3407,-472,-3399,-480,-3391,-486,-3376,-493,-3366,-496,-3352,-499,-3202,-497,-3202,-494,-2258,-494,-2258,-602,-3081,-602,-3087,-603,-3101,-608,-3113,-618,-3122,-630,-3126,-636,-3129,-647,-3129,-657,-3129,-713,-3201,-713,-3200,-668,-3204,-650,-3207,-641,-3212,-633,-3218,-625,-3225,-618,-3233,-612,-3242,-607,-3251,-604,-3260,-601,-3273,-600,-3307,-600,-3316,-601,-3330,-605,-3338,-609,-3347,-615,-3354,-621,-3361,-629,-3368,-641,-3372,-650,-3374,-659,-3375,-673,-3375,-713,-3429,-713,-3429,-658,-3430,-647,-3432,-639,-3439,-625,-3450,-612,-3456,-607,-3467,-601,-3482,-598,-3717,-599,-3717,-500]]],[1,[[-2028,551,-2237,559,-2231,712,-2258,713,-2258,1370,-2235,1371,-2028,1363,-2026,1413,-1902,1408,-1898,1081,-1911,719,-1871,717,-1877,544,-1916,545,-1901,487,-1860,457,-1768,454,-1247,447,-1251,340,-1269,331,-1288,282,-1292,185,-1283,108,-1272,69,-1417,75,-1407,115,-1402,253,-1419,330,-1486,347,-2034,357,-2258,355,-2258,455,-2126,455,-2029,484]]],[1,[[-1442,-493,-1431,-489,-1421,-484,-1413,-478,-1405,-470,-1399,-462,-1394,-453,-1390,-443,-1388,-433,-1386,-419,-1387,-148,-1389,-133,-1394,-119,-1402,-106,-1409,-98,-1421,-88,-1435,-80,-1450,-76,-1464,-75,-1234,-75,-1248,-76,-1262,-80,-1276,-88,-1288,-98,-1295,-106,-1303,-119,-1309,-133,-1311,-148,-1311,-419,-1310,-433,-1307,-443,-1303,-452,-1298,-462,-1292,-470,-1284,-478,-1276,-484,-1267,-489,-1256,-493,-871,-493,-871,-602,-1260,-602,-1274,-607,-1284,-615,-1292,-626,-1295,-631,-1298,-640,-1298,-649,-1299,-780,-1289,-794,-1281,-802,-1267,-814,-1257,-821,-1240,-829,-1228,-832,-1216,-835,-1198,-836,-1175,-833,-993,-783,-871,-780,-871,-1377,-1264,-1377,-1264,-1162,-1231,-1162,-1231,-1148,-1207,-1148,-1207,-1054,-1252,-1054,-1264,-1055,-1275,-1060,-1280,-1063,-1288,-1072,-1294,-1082,-1297,-1094,-1298,-1100,-1298,-1377,-1379,-1377,-1373,-1333,-1374,-1318,-1377,-1308,-1380,-1301,-1386,-1292,-1398,-1282,-1407,-1277,-1421,-1274,-1517,-1273,-1531,-1275,-1544,-1281,-1550,-1285,-1560,-1295,-1567,-1307,-1571,-1321,-1571,-1377,-1718,-1377,-1718,-1135,-1450,-1135,-1440,-1133,-1433,-1131,-1420,-1124,-1412,-1116,-1404,-1104,-1400,-1094,-1399,-1081,-1399,-939,-1400,-933,-1404,-921,-1411,-911,-1416,-906,-1426,-898,-1432,-896,-1444,-892,-1590,-868,-1869,-868,-1980,-900,-2003,-983,-2008,-1108,-2008,-1377,-2045,-1377,-2051,-1365,-2060,-1356,-2066,-1353,-2070,-1351,-2081,-1352,-2089,-1353,-2096,-1357,-2103,-1362,-2109,-1368,-2111,-1375,-2111,-1377,-2224,-1377,-2224,-1221,-2232,-1221,-2232,-1206,-2112,-1207,-2112,-1219,-2107,-1235,-2104,-1241,-2097,-1248,-2089,-1253,-2085,-1254,-2076,-1254,-2071,-1254,-2066,-1252,-2058,-1248,-2049,-1239,-2044,-1223,-2045,-1109,-2052,-982,-2077,-898,-2190,-868,-2258,-868,-2258,-828,-1444,-828,-1429,-825,-1421,-820,-1416,-816,-1409,-809,-1405,-803,-1401,-794,-1399,-785,-1399,-649,-1400,-640,-1401,-635,-1405,-626,-1413,-615,-1424,-607,-1438,-602,-2258,-602,-2258,-494]]],[1,[[-148,-493,-142,-491,-133,-486,-124,-481,-116,-473,-109,-465,-103,-457,-99,-447,-96,-438,-94,-428,-94,-148,-96,-133,-101,-119,-109,-106,-116,-98,-129,-88,-142,-80,-157,-76,-171,-75,56,-75,45,-76,31,-80,17,-88,4,-98,-3,-106,-11,-119,-16,-134,-18,-148,-18,-419,-17,-433,-15,-442,-11,-452,-6,-461,1,-469,8,-477,17,-483,26,-489,36,-493,998,-492,998,-602,-316,-602,-337,-662,-335,-702,-324,-733,-307,-758,-305,-763,-240,-765,-151,-776,-80,-782,-27,-786,58,-790,91,-802,123,-811,157,-818,190,-824,224,-827,258,-828,998,-828,998,-1463,757,-1463,757,-1446,709,-1446,709,-1474,110,-1474,110,-1224,213,-1224,213,-1069,111,-1069,111,-1057,79,-1057,79,-1069,64,-1069,64,-1055,-86,-1055,-87,-1093,-169,-1090,-178,-1084,-190,-1073,-197,-1070,-210,-1079,-226,-1076,-257,-1105,-252,-1110,-263,-1124,-267,-1233,-441,-1231,-443,-1249,-443,-1509,-676,-1509,-676,-1519,-871,-1519,-871,-780,-716,-775,-518,-768,-504,-767,-433,-749,-428,-741,-417,-700,-416,-674,-424,-647,-436,-602,-871,-602,-871,-493]]],[1,[[83,-2036,83,-2016,88,-2016,88,-2036]]],[1,[[20,-1703,18,-1737,2,-1730,-3,-1727,-5,-1724,-2,-1612,-1,-1603,3,-1600,15,-1594,88,-1594,88,-1603,23,-1603,21,-1637,88,-1638,88,-1706]]],[1,[[279,-2167,703,-2167,703,-2131,725,-2131,725,-1913,724,-1901,720,-1890,712,-1876,701,-1864,686,-1856,671,-1853,477,-1852,469,-1857,465,-1862,461,-1867,458,-1875,457,-1941,326,-1937,325,-1978,317,-1978,315,-2042,325,-2042,324,-2080,448,-2081,446,-2112,311,-2110,303,-2108,294,-2104,252,-2101,252,-2111,251,-2112,249,-2111,239,-2104,240,-2046,238,-2042,228,-2037,88,-2036,88,-2016,227,-2018,229,-1887,165,-1885,168,-1811,208,-1812,209,-1777,174,-1775,175,-1767,164,-1766,149,-1753,151,-1708,88,-1706,88,-1638,153,-1640,153,-1604,88,-1603,88,-1594,167,-1595,167,-1589,262,-1590,261,-1607,232,-1606,231,-1692,261,-1693,261,-1775,281,-1776,280,-1794,284,-1801,290,-1806,298,-1809,315,-1811,336,-1811,342,-1810,348,-1808,353,-1804,358,-1797,360,-1791,360,-1775,359,-1772,354,-1767,348,-1766,321,-1766,321,-1699,444,-1699,444,-1766,418,-1766,412,-1769,409,-1776,409,-1787,411,-1796,416,-1804,424,-1809,433,-1811,546,-1811,554,-1809,563,-1804,568,-1796,570,-1787,569,-1775,566,-1769,561,-1766,532,-1766,532,-1715,654,-1715,654,-1766,628,-1766,624,-1767,621,-1769,619,-1773,618,-1778,618,-1790,621,-1798,627,-1806,632,-1808,638,-1810,706,-1811,706,-1628,705,-1619,702,-1611,697,-1605,692,-1599,686,-1596,679,-1593,672,-1592,648,-1592,648,-1568,677,-1569,688,-1571,699,-1576,709,-1583,717,-1592,722,-1599,727,-1610,728,-1617,729,-1628,729,-1811,793,-1811,787,-1728,915,-1746,919,-1690,998,-1693,998,-1852,813,-1852,798,-1855,784,-1862,774,-1870,764,-1883,758,-1898,756,-1913,756,-2131,778,-2131,779,-2167,998,-2167,998,-2265,279,-2265]]],[1,[[1168,-492,1171,-491,1183,-486,1191,-480,1199,-473,1206,-465,1212,-456,1217,-447,1220,-437,1221,-428,1222,-148,1220,-133,1215,-119,1206,-106,1199,-98,1191,-91,1178,-82,1163,-77,1149,-75,1222,-75,1375,-75,1361,-76,1346,-80,1332,-88,1320,-98,1313,-106,1305,-119,1300,-133,1298,-148,1298,-428,1301,-442,1305,-451,1310,-461,1316,-469,1324,-477,1332,-483,1342,-488,1351,-492,1897,-492,1897,-602,1330,-602,1316,-608,1309,-615,1302,-622,1298,-631,1295,-643,1295,-785,1296,-791,1299,-800,1302,-806,1309,-814,1314,-818,1322,-823,1337,-828,1897,-828,1897,-869,1383,-869,1370,-870,1358,-872,1346,-876,1334,-882,1324,-889,1314,-897,1306,-907,1299,-917,1293,-929,1289,-941,1287,-953,1286,-966,1286,-2309,1237,-2309,1236,-2299,1234,-2289,1230,-2279,1226,-2271,1220,-2262,1213,-2255,1206,-2248,1197,-2243,1188,-2239,1179,-2236,1169,-2234,1159,-2233,1138,-2233,1138,-2265,998,-2265,998,-2167,1138,-2167,1138,-2197,1163,-2197,1173,-2196,1188,-2192,1202,-2184,1210,-2178,1218,-2170,1227,-2157,1234,-2143,1236,-2133,1237,-2123,1237,-1926,1236,-1916,1234,-1907,1230,-1897,1224,-1888,1214,-1875,1206,-1868,1197,-1862,1183,-1856,1173,-1853,1163,-1852,998,-1852,998,-1693,1121,-1698,1120,-1811,1168,-1810,1183,-1807,1192,-1803,1202,-1798,1210,-1792,1218,-1784,1224,-1775,1230,-1766,1234,-1756,1236,-1747,1237,-1737,1237,-1048,1236,-1038,1234,-1031,1228,-1023,1222,-1017,1213,-1012,1204,-1010,1194,-1010,1184,-1012,1176,-1017,1169,-1024,1164,-1033,1161,-1043,1161,-1463,998,-1463,998,-828,1016,-828,1175,-813,1187,-810,1197,-806,1202,-802,1212,-793,1216,-787,1221,-778,1223,-771,1224,-762,1224,-649,1223,-637,1218,-625,1210,-615,1199,-607,1189,-602,998,-602,998,-492]]],[1,[[3010,-491,3010,-602,2635,-602,2626,-606,2618,-612,2609,-622,2604,-634,2602,-643,2601,-782,2605,-797,2609,-806,2613,-811,2618,-816,2626,-822,2641,-827,2650,-828,3010,-828,3010,-869,1897,-869,1897,-828,2454,-828,2463,-826,2469,-824,2478,-820,2483,-816,2488,-811,2493,-803,2496,-797,2499,-788,2500,-780,2499,-649,2499,-640,2495,-628,2488,-617,2478,-608,2465,-602,1897,-602,1897,-492]]],[1,[[3373,-491,3391,-482,3399,-476,3407,-468,3413,-460,3418,-451,3422,-441,3425,-427,3426,-148,3424,-133,3418,-119,3410,-106,3403,-98,3391,-88,3377,-80,3363,-76,3349,-75,3501,-75,3501,75,3727,80,3727,-74,3501,-75,3501,-422,3503,-436,3509,-451,3517,-464,3528,-476,3541,-485,3554,-491,3727,-491,3727,-632,3726,-627,3720,-617,3712,-609,3701,-603,3574,-602,3563,-606,3553,-611,3543,-617,3530,-629,3523,-638,3518,-648,3514,-659,3511,-669,3510,-685,3509,-732,3510,-743,3513,-754,3516,-765,3526,-782,3539,-796,3555,-807,3572,-813,3587,-816,3604,-816,3688,-803,3701,-799,3711,-793,3719,-785,3724,-777,3727,-769,3727,-768,3727,-948,3655,-948,3639,-946,3628,-942,3614,-933,3570,-887,3561,-880,3547,-872,3535,-869,3527,-869,3010,-869,3010,-828,3353,-828,3369,-825,3379,-822,3394,-814,3404,-807,3412,-799,3422,-785,3427,-774,3431,-759,3433,-743,3432,-680,3430,-664,3427,-654,3422,-643,3416,-634,3404,-621,3389,-611,3379,-606,3368,-602,3010,-602,3010,-491]]],[1,[[3925,85,3950,153,3949,281,4041,283,4039,-70,4026,-529,4023,-544,4018,-561,4013,-571,3997,-585,3980,-595,3959,-600,3798,-600,3798,-948,3727,-948,3727,-768,3729,-758,3729,-640,3727,-632,3727,-491,3886,-490,3925,-466,3958,-380,3957,-73,3727,-74,3727,80]]]];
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

  // near = false: the whole countryside, soft. near = true: the part round the pattern (NEAR), much
  // sharper, with rows in the crops, trees along the hedges and the trees' shadows. Same fields in both.
  var NEAR = 14400;
  function fieldsCanvas(near) {
    var c = document.createElement("canvas"), W = near ? NEAR : FD, seed = 3, x, z;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    c.width = c.height = 2048;
    var p = paint(c, -W, W, -W, W), g = p.g;
    p.R(-W, -W, W, W, COL.grass);
    var cols = [COL.field1, COL.field2, COL.field3, COL.grass, COL.field1];
    function field(x0, z0, x1, z1, k, turn) {
      if (x1 < -W || x0 > W || z1 < -W || z0 > W) return;
      p.R(x0, z0, x1, z1, cols[k]);
      if (!near || cols[k] === COL.grass) return;
      // Crop rows and wheel tracks
      var step = 46, a, n = 0;
      for (a = (turn ? x0 : z0) + 30; a < (turn ? x1 : z1) - 20; a += step, n++) {
        var col = n % 5 === 0 ? "rgba(70,62,34,0.20)" : n % 2 ? "rgba(255,250,215,0.10)" : "rgba(48,66,26,0.10)";
        if (turn) p.L(a, z0 + 30, a, z1 - 30, col, 20); else p.L(x0 + 30, a, x1 - 30, a, col, 20);
      }
    }
    for (x = -FD; x < FD; x += 2400) for (z = -FD; z < FD; z += 2400) {
      var turn = rnd() < 0.5;
      field(x + 40, z + 40, x + 2360, z + 2360, Math.floor(rnd() * cols.length), turn);
      if (rnd() < 0.5) field(x + 40, z + 1200, x + 2360, z + 2360, Math.floor(rnd() * cols.length), !turn);
    }
    mottle(g, -FD, FD, -FD, FD, 900, 900, rnd);
    if (near) mottle(g, -W, W, -W, W, 1500, 260, rnd);
    g.globalAlpha = 0.7;                                     // hedgerows between the fields
    for (x = -FD; x <= FD; x += 2400) {
      p.L(x, -FD, x, FD, COL.hedge, near ? 26 : 50);
      p.L(-FD, x, FD, x, COL.hedge, near ? 26 : 50);
    }
    g.globalAlpha = 1;
    NEIGHBORS.forEach(function (n) {                         // the warehouses' yards, and the roads
      g.beginPath(); n[2].forEach(function (p, i) { if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); g.closePath();
      g.setLineDash([]); g.lineJoin = "miter"; g.strokeStyle = g.fillStyle = "#9b9d9d"; g.lineWidth = 260; g.stroke(); g.fill();
    });
    roads(g, true);
    if (near) TREES.forEach(function (t) {                   // the trees' shadows, away from the sun
      if (Math.abs(t.x) > W || Math.abs(t.z) > W) return;
      g.fillStyle = "rgba(28,44,18,0.42)";
      g.beginPath(); g.ellipse(t.x + t.h * 0.2, t.z + t.h * 0.23, t.w * 0.55, t.w * 0.42, 0.85, 0, Math.PI * 2); g.fill();
    });
    grain(c, near ? 0.07 : 0.12);
    return c;
  }

  function roads(g, big) {
    g.setLineDash([]); g.lineJoin = g.lineCap = "round";
    [[1.35, "#a8a48e"], [1, "#74787b"]].forEach(function (k) {
      ROADS.forEach(function (r) {
        if (big && r[0] < 22) return;
        g.beginPath(); g.moveTo(r[1], r[2]); for (var i = 3; i < r.length; i += 2) g.lineTo(r[i], r[i + 1]);
        g.strokeStyle = k[1]; g.lineWidth = r[0] * k[0]; g.stroke();
      });
    });
    ROADS.forEach(function (r) {                              // a yellow line down the middle of the main ones
      if (r[0] < 40) return;
      g.beginPath(); g.moveTo(r[1], r[2]); for (var i = 3; i < r.length; i += 2) g.lineTo(r[i], r[i + 1]);
      g.strokeStyle = "rgba(214,178,70,0.8)"; g.lineWidth = big ? 5 : 2.5; g.stroke();
    });
    g.lineCap = "butt";
  }
  function airportCanvas() {
    var c = document.createElement("canvas");
    c.width = AP.w; c.height = AP.h;
    var p = paint(c, AP.x0, AP.x1, AP.z0, AP.z1), R = p.R, L = p.L, g = p.g, seed = 9, k;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    R(AP.x0, AP.z0, AP.x1, AP.z1, COL.grass);
    mottle(g, AP.x0, AP.x1, AP.z0, AP.z1, 700, 160, rnd);

    // The roads and car parks beside the airport
    NEIGHBORS.forEach(function (n) {
      g.beginPath(); n[2].forEach(function (p, i) { if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); g.closePath();
      g.setLineDash([]); g.lineJoin = "miter"; g.strokeStyle = g.fillStyle = "#9b9d9d"; g.lineWidth = 260; g.stroke(); g.fill();
    });
    roads(g, false);
    LOTS.forEach(function (q) {
      g.beginPath(); for (var i = 0; i < q.length; i += 2) g.lineTo(q[i], q[i + 1]); g.closePath();
      g.fillStyle = "#7d8184"; g.fill(); g.strokeStyle = "#c9c9c4"; g.lineWidth = 3; g.stroke();
    });

    // Worn, stony ground along the edges of the pavement. The pavement itself is laid on top as a
    // sharp shape (pavementModel) with its own picture (paveCanvas).
    g.beginPath();
    PAVEMENT.forEach(function (grp) {
      grp[1].forEach(function (q) {
        g.moveTo(q[0], q[1]);
        for (var i = 2; i < q.length; i += 2) g.lineTo(q[i], q[i + 1]);
        g.closePath();
      });
    });
    g.strokeStyle = "rgba(168,158,120,0.45)"; g.lineWidth = 14; g.stroke();
    g.fillStyle = COL.taxi; g.fill("nonzero");
    drawRunway(p, false);
    grain(c, 0.08);
    return c;
  }

  // What the pavement looks like: painted right across, past its edges, because pavementModel
  // cuts it to shape. Taxiways, the paler ramps, oil and tire stains, the dip.
  function paveCanvas() {
    var c = document.createElement("canvas"), seed = 13, k;
    c.width = 2048; c.height = 1024;
    var p = paint(c, AP.x0, AP.x1, AP.z0, AP.z1), R = p.R, L = p.L, g = p.g;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    R(AP.x0, AP.z0, AP.x1, AP.z1, COL.taxi);
    [[AP.x0, AP.z0, AP.x1, -876], [-2460, 480, -1690, 1420]].forEach(function (r) { R(r[0], r[1], r[2], r[3], COL.apron); });
    BUILDINGS.forEach(function (r) {
      if (r[6] === "p") return;
      var q = padOf(r); R(q[0] - 2, q[1] - 2, q[2] + 2, q[3] + 2, COL.apron);
    });
    mottle(g, AP.x0, AP.x1, AP.z0, AP.z1, 900, 90, rnd);
    // Darker where the wheels run, along the middle of each taxiway
    [[-3980, TAXI_Y, 4000, TAXI_Y], [-3400, ALPHA_Y, 3765, ALPHA_Y], [-3990, CHARLIE_Y, -1300, CHARLIE_Y]].forEach(function (q) {
      L(q[0], q[1] - 5, q[2], q[3] - 5, "rgba(50,52,55,0.10)", 7); L(q[0], q[1] + 5, q[2], q[3] + 5, "rgba(50,52,55,0.10)", 7);
    });
    for (k = 0; k < 500; k++) {                              // drips and patches on the ramps
      var x = lerp(-3400, 1250, rnd()), z = lerp(-2250, -880, rnd()), r = 3 + rnd() * 9;
      g.fillStyle = "rgba(45,46,48," + (0.05 + rnd() * 0.12).toFixed(3) + ")";
      g.beginPath(); g.ellipse(x, z, r, r * (0.4 + rnd() * 0.6), rnd() * 3, 0, Math.PI * 2); g.fill();
    }
    grain(c, 0.05);
    return c;
  }

  // Is this spot on the pavement traced from the diagram?
  function inRing(q, x, z) {
    var hit = false;
    for (var i = 0, j = q.length - 2; i < q.length; j = i, i += 2) {
      if ((q[i + 1] > z) !== (q[j + 1] > z) && x < (q[j] - q[i]) * (z - q[i + 1]) / (q[j + 1] - q[i + 1]) + q[i]) hit = !hit;
    }
    return hit;
  }
  function onPavement(x, z) {
    return PAVEMENT.some(function (grp) {
      var h = false;
      grp[1].forEach(function (q) { if (inRing(q, x, z)) h = !h; });
      return h;
    });
  }

  // An outline cut into triangles (its holes joined to it first). ring and holes: [[x, z], ...].
  function triangulate(ring, holes) {
    function area(r) { var a = 0; r.forEach(function (p, i) { var q = r[(i + 1) % r.length]; a += p[0] * q[1] - q[0] * p[1]; }); return a / 2; }
    function clean(r) { return r.filter(function (p, i) { var q = r[(i + r.length - 1) % r.length]; return p[0] !== q[0] || p[1] !== q[1]; }); }
    function cross(a, b, c) { return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); }
    var P = clean(ring), out = [];
    if (area(P) < 0) P.reverse();
    (holes || []).forEach(function (h) {
      h = clean(h); if (area(h) > 0) h.reverse();
      var best = null;
      P.forEach(function (p, i) { h.forEach(function (q, k) {
        var d = (p[0] - q[0]) * (p[0] - q[0]) + (p[1] - q[1]) * (p[1] - q[1]);
        if (!best || d < best.d) best = { d: d, i: i, k: k };
      }); });
      var turn = h.slice(best.k).concat(h.slice(0, best.k + 1));
      P = P.slice(0, best.i + 1).concat(turn, P.slice(best.i));
    });
    var guard = 0;
    while (P.length > 2 && guard < P.length) {
      var cutOne = false;
      for (var i = 0; i < P.length; i++) {
        var a = P[(i + P.length - 1) % P.length], b = P[i], c = P[(i + 1) % P.length], w = cross(a, b, c);
        if (w < -1e-9) continue;
        if (w > 1e-9) {
          var clear = true;
          for (var k = 0; k < P.length && clear; k++) {
            var q = P[k];
            if (q === a || q === b || q === c || (q[0] === a[0] && q[1] === a[1]) || (q[0] === b[0] && q[1] === b[1]) || (q[0] === c[0] && q[1] === c[1])) continue;
            if (cross(a, b, q) >= 0 && cross(b, c, q) >= 0 && cross(c, a, q) >= 0) clear = false;
          }
          if (!clear) continue;
          out.push([a, b, c]);
        }
        P.splice(i, 1); cutOne = true; break;
      }
      guard = cutOne ? 0 : P.length;
    }
    return out;
  }
  // The pavement round a building: ten feet, and in front of its doors (a row of T-hangars has them on both sides) as far as the ramp they open onto
  function padOf(r) {
    var x0 = Math.min(r[0], r[2]), x1 = Math.max(r[0], r[2]), z0 = Math.min(r[1], r[3]), z1 = Math.max(r[1], r[3]), face = r[7] || "e", F = { e: [0, 1], w: [0, -1], n: [1, 0], s: [-1, 0] },
      G = { e: 10, w: 10, n: 10, s: 10 }, two = r[6] === "h" && (Math.min(x1 - x0, z1 - z0) < 60 || r[4] <= 16);
    if (r[6] === "w") return [x0 - 14, z0 - 14, x1 + 14, z1 + 14];
    if (!isHangar(r)) return [x0 - 6, z0 - 6, x1 + 6, z1 + 6];
    ["e", "w", "n", "s"].forEach(function (f) {
      if (f !== face && !(two && F[f][0] === -F[face][0] && F[f][1] === -F[face][1])) return;
      for (var n = 10; n <= 90; n += 5) {
        if ([0.2, 0.5, 0.8].every(function (t) { return F[f][0] ? onPavement(F[f][0] > 0 ? x1 + n : x0 - n, lerp(z0, z1, t)) : onPavement(lerp(x0, x1, t), F[f][1] > 0 ? z1 + n : z0 - n); })) break;
      }
      G[f] = n > 90 ? 24 : Math.max(10, n + 4);
    });
    return [x0 - G.s, z0 - G.w, x1 + G.n, z1 + G.e];
  }
  function pavementModel() {
    var b = new Builder(), up = [0, 1, 0], w = [1, 1, 1];
    function v(p) { b.v([p[0], 0, p[1]], up, w, [(p[0] - AP.x0) / (AP.x1 - AP.x0), (p[1] - AP.z0) / (AP.z1 - AP.z0)]); }
    function pts(q) { var r = []; for (var i = 0; i < q.length; i += 2) r.push([q[i], q[i + 1]]); return r; }
    function add(ring, holes) { triangulate(ring, holes).forEach(function (t) { v(t[0]); v(t[1]); v(t[2]); }); }
    PAVEMENT.forEach(function (grp) { add(pts(grp[1][0]), grp[1].slice(1).map(pts)); });
    BUILDINGS.forEach(function (r) {
      if (r[6] === "p") return;
      var q = padOf(r); add([[q[0], q[1]], [q[2], q[1]], [q[2], q[3]], [q[0], q[3]]]);
    });
    return b;
  }

  // The painted lines, as sharp shapes: yellow taxiway centerlines edged in black (as on concrete),
  // curving into each turn; the hold short markings; the runway's white bars and lines.
  function markingsModel() {
    var b = new Builder(), yel = hex(COL.yellow), blk = hex("#33363a"), wht = hex(COL.mark), worn = hex("#dcdcd8"), up = [0, 1, 0];
    function strip(pts, w, col) {
      var n = pts.length, S = [];
      for (var i = 0; i < n; i++) {
        var a = pts[Math.max(0, i - 1)], c = pts[Math.min(n - 1, i + 1)], dx = c[0] - a[0], dz = c[1] - a[1], L = Math.sqrt(dx * dx + dz * dz);
        S.push([-dz / L * w / 2, dx / L * w / 2]);
      }
      for (i = 0; i + 1 < n; i++) {
        var p = pts[i], q = pts[i + 1], s = S[i], t = S[i + 1];
        b.quad([p[0] - s[0], 0, p[1] - s[1]], [q[0] - t[0], 0, q[1] - t[1]], [q[0] + t[0], 0, q[1] + t[1]], [p[0] + s[0], 0, p[1] + s[1]], up, col);
      }
    }
    var lines = [];
    function Y(pts) { var r = []; for (var i = 0; i < pts.length; i += 2) r.push([pts[i], pts[i + 1]]); lines.push(r); }
    // A quarter-turn from a north-south line (at z) onto a crossing line (at x). sx, sz: which way each one goes.
    function bend(x, z, sx, sz, R) {
      var r = [];
      for (var k = 0; k <= 24; k++) { var a = k / 24 * Math.PI / 2; r.push([x + sx * R * (1 - Math.sin(a)), z + sz * R * (1 - Math.cos(a))]); }
      lines.push(r);
    }
    Y([CONNECTORS[0], TAXI_Y, CONNECTORS[6], TAXI_Y]);                      // Bravo
    Y([ACROSS[0], ALPHA_Y, ACROSS[7], ALPHA_Y]);                            // Alpha
    Y([EAST[0], CHARLIE_Y, EAST[2], CHARLIE_Y]);                            // Charlie
    // The lanes between the hangars (OpenStreetMap)
    Y([B3_X, ALPHA_Y, 1264, -2125, 1254, -2170, 1232, -2197, 1180, -2214, 294, -2214]);
    Y([1262, -1830, 305, -1829, 259, -1804, 243, -1774, 242, -1625, 248, -1561, 261, -1499, 256, ALPHA_Y]);
    Y([744, -1830, 746, -2214]); Y([1055, -1830, 1055, -1703]); Y([592, -1830, 592, -1722]); Y([382, -1830, 383, -1718]);
    Y([1046, ALPHA_Y, 1047, -1415]); Y([413, ALPHA_Y, 416, -1437]);
    Y([851, ALPHA_Y, 851, -1427]); Y([705, ALPHA_Y, 706, -1354, 715, -1390, 738, -1414, 769, -1426, 851, -1427]);
    Y([-694, ALPHA_Y, -697, -1280, -680, -1335, -637, -1371, -597, -1379]); Y([-1345, -971, -1326, -1004, -1287, -1011, -696, -1011]);
    Y([-1349, ALPHA_Y, -1340, -1867]); Y([-1341, -1207, -1668, -1204, -1669, -1417]);
    Y([-2797, ALPHA_Y, -2795, -1935]); Y([ACROSS[0], ALPHA_Y, -3402, -985, -3403, -1590]);
    Y([HANGAR_ROW_X, -843, HANGAR_ROW_X, -1466]);                           // into the lane you park in
    CONNECTORS.forEach(function (cx, i) {
      Y([cx, TAXI_Y, cx, -75]);
      if (i > 0) bend(cx, TAXI_Y, -1, 1, 80);
      if (i < 6) bend(cx, TAXI_Y, 1, 1, 80);
    });
    ACROSS.forEach(function (ax, i) {
      Y([ax, ALPHA_Y, ax, TAXI_Y]);
      if (i > 0) bend(ax, TAXI_Y, -1, -1, 70); if (i < 7) bend(ax, TAXI_Y, 1, -1, 70);
      if (i > 3) { bend(ax, ALPHA_Y, -1, 1, 70); if (i < 7) bend(ax, ALPHA_Y, 1, 1, 70); }
      if (i === 3) bend(ax, ALPHA_Y, 1, 1, 70); if (i === 0) bend(ax, ALPHA_Y, 1, 1, 50); if (i === 1) bend(ax, ALPHA_Y, -1, 1, 50);
    });
    EAST.forEach(function (cx, i) {
      Y([cx, 75, cx, CHARLIE_Y]);
      if (i > 0) bend(cx, CHARLIE_Y, -1, -1, 80);
      if (i < 2) bend(cx, CHARLIE_Y, 1, -1, 80);
    });
    Y([-1984, CHARLIE_Y, -1987, 720]);                                     // to the terminal's apron
    [1, -1].forEach(function (to) {                                        // off the hangar row's line and round onto Alpha, north and south: the way the trainer taxis out
      var S = buildRoute(hangarOut(to).concat([{ x: HANGAR_ROW_X + to * 600, y: ALPHA_Y }])).samples, r = [], s, q;
      for (s = 100; (q = atS(S, s)); s += 6) { r.push([to > 0 ? Math.max(HANGAR_ROW_X, q.x) : Math.min(HANGAR_ROW_X, q.x), q.y]); if (q.y > ALPHA_Y - 0.4) break; }
      lines.push(r);
    });
    // The dip: a shallow concrete swale, the half that leans away from the sun a little darker, with a drain line along the bottom
    flatRect(b, DIP.x0, DIP.y - DIP.half, DIP.x1, DIP.y, 0, hex("#94989c")); flatRect(b, DIP.x0, DIP.y, DIP.x1, DIP.y + DIP.half, 0, hex("#b9bdc0"));
    flatRect(b, DIP.x0, DIP.y - 0.3, DIP.x1, DIP.y + 0.3, 0, hex("#55595d"));
    [-1, 1].forEach(function (k) { flatRect(b, DIP.x0, DIP.y + k * DIP.half - 0.12, DIP.x1, DIP.y + k * DIP.half + 0.12, 0, hex("#6f7478")); });
    lines.forEach(function (r) { strip(r, 2.4, blk); });
    lines.forEach(function (r) { strip(r, 1.1, yel); });
    // Hold short markings: two solid lines on the taxiway side, two dashed ones on the runway side, as wide as the pavement there.
    function hold(cx, side) {
      var h = side * Math.abs(HOLD_Y), k, x, a = cx, c = cx, n0 = b.d.length;
      while (a > cx - 60 && onPavement(a - 1, h)) a -= 1;
      while (c < cx + 60 && onPavement(c + 1, h)) c += 1;
      flatRect(b, a, h - 5.6, c, h + 5.6, 0, blk);
      for (k = 0; k < 2; k++) {
        var z = h + side * (1.3 + k * 2.6);
        flatRect(b, a, z - 0.65, c, z + 0.65, 0, yel);
        for (x = a + 1.5; x < c - 3; x += 6) flatRect(b, x, 2 * h - z - 0.65, x + 3, 2 * h - z + 0.65, 0, yel);
      }
      for (k = n0; k < b.d.length; k += 11) b.d[k + 9] = 1;                  // (seen from further away than the thin lines: FS)
    }
    CONNECTORS.forEach(function (cx) { hold(cx, -1); });
    EAST.forEach(function (cx) { hold(cx, 1); });
    TIES.forEach(function (t) {                                                // tie-down Ts
      flatRect(b, t[0] - 17, t[1] - 0.3, t[0] + 17, t[1] + 0.3, 0, wht); flatRect(b, t[0] - 0.3, t[1] - 12, t[0] + 0.3, t[1], 0, wht);
    });
    // The runway (same places as drawRunway)
    flatRect(b, -HALF, -74.5, HALF, -71.5, 0, wht); flatRect(b, -HALF, 71.5, HALF, 74.5, 0, wht);
    for (var x = -(HALF - 420); x < HALF - 420; x += 200) flatRect(b, x, -1.5, Math.min(x + 120, HALF - 420), 1.5, 0, wht);
    [-1, 1].forEach(function (end) {
      var e = end * HALF;
      function bar(from, len, z0, w, col) { flatRect(b, e - end * from, z0, e - end * (from + len), z0 + w, 0, col || wht); }
      for (var k = 0; k < 6; k++) { bar(20, 150, 5 + k * 11.5, 5.75); bar(20, 150, -10.75 - k * 11.5, 5.75); }
      bar(1020, 150, 30, 24, worn); bar(1020, 150, -54, 24, worn);
      [[500, 3], [1500, 2], [2000, 2], [2500, 1]].forEach(function (t) {
        for (var j = 0; j < t[1]; j++) { bar(t[0], 75, 22 + j * 11, 6, worn); bar(t[0], 75, -28 - j * 11, 6, worn); }
      });
    });
    return b;
  }

  // Tie-downs on the ramp south of the FBO, off every taxi route: [x, z]; and the airplanes on some of them: [x, z, heading].
  var TIES = [-1230, -1175, -1120, -1065, -1010, -955].map(function (z) { return [-545, z]; }).concat([-1230, -1175, -1120, -1065, -1010, -955].map(function (z) { return [-610, z]; }));
  var PARKED = [0, 1, 3, 5, 6, 8, 9, 11].map(function (i) { return [TIES[i][0], TIES[i][1], 90]; }).concat([[-170, -1000, 90], [-90, -1000, 90]]);
  // Blue lights along the taxiway edges: about every 150 ft, 4 ft off the pavement.
  function taxiLights(b) {
    var stem = hex("#8b8f94"), blue = hex("#2f62d8"), cap = hex("#6f9bff"), put = [];
    PAVEMENT.forEach(function (grp) { grp[1].forEach(function (q) {
      for (var i = 0, j = q.length - 2; i < q.length; j = i, i += 2) {
        var ax = q[j], az = q[j + 1], dx = q[i] - ax, dz = q[i + 1] - az, L = Math.sqrt(dx * dx + dz * dz);
        if (L < 12) continue;
        var n = Math.max(1, Math.round(L / 150));
        for (var k = 0; k <= n; k++) [-1, 1].forEach(function (sd) {
          var f = clamp(k / n, 4 / L, 1 - 4 / L), x = ax + dx * f - sd * dz / L * 4, z = az + dz * f + sd * dx / L * 4;
          if (z < -905 || z > 480 || Math.abs(z) < 95) return;                                   // taxiways only
          if (onPavement(x, z) || !onPavement(ax + dx * f + sd * dz / L * 3, az + dz * f - sd * dx / L * 3)) return;
          if (put.some(function (o) { return Math.abs(o[0] - x) + Math.abs(o[1] - z) < 32; })) return;
          put.push([x, z]);
        });
      }
    }); });
    put.forEach(function (o) {
      b.box(o[0], 0.45, o[1], 0.16, 0.9, 0.16, stem);
      b.box(o[0], 1.05, o[1], 0.42, 0.42, 0.42, blue); b.box(o[0], 1.29, o[1], 0.3, 0.08, 0.3, cap);
    });
  }
  // Approach lights on low posts off each end (FAA: MALSR for 18, MALS for 36; standard spacing),
  // and the four PAPI boxes beside each touchdown point (left side: the usual one, not checked).
  function approachLights(b) {
    var post = hex("#c9793a"), lamp = hex("#f4f5f2"), box = hex("#d8782c"), lens = hex("#3a3f45");
    [-1, 1].forEach(function (end) {
      function light(d, z, h) {
        d += 40;                                              // (so the middle one off the north end isn't on the road)
        b.box(end * (HALF + d), h / 2, z, 0.25, h, 0.25, post); b.box(end * (HALF + d), h + 0.3, z, 0.7, 0.6, 0.7, lamp);
      }
      for (var d = 200; d <= 1400; d += 200) for (var k = -2; k <= 2; k++) light(d, k * 2.5, 3);
      for (var s = -1; s <= 1; s += 2) for (k = 0; k < 5; k++) light(1000, s * (15 + k * 2.5), 3);
      if (end > 0) for (d = 1600; d <= 2400; d += 200) light(d, 0, 3);
      for (k = 0; k < 4; k++) {
        var px = end * (HALF - 1020), pz = end * (75 + 50 + k * 25);
        b.box(px, 1.9, pz, 3, 1.4, 4, box); b.box(px + end * 1.55, 1.95, pz, 0.12, 0.8, 3.2, lens);
        b.box(px, 0.6, pz - 1.4, 0.3, 1.2, 0.3, post); b.box(px, 0.6, pz + 1.4, 0.3, 1.2, 0.3, post);
      }
    });
  }

  // Runway 18/36, concrete. hi = the close-up version (the runway's own sharp
  // pictures): the concrete slabs and their sealed joints, patches, cracks and rubber from tires.
  function drawRunway(p, hi) {
    var R = p.R, L = p.L, g = p.g, seed = 21, k, x, z;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    R(-HALF, -75, HALF, 75, COL.rwy);
    if (hi) {
      // A few repaired slabs (darker, newer concrete) and hairline cracks. The slabs themselves and the joints between them come from the
      // ground's shader (SLAB ft each way, a foot over), sharp from close by
      var SLAB = 15.75;
      for (k = 0; k < 220; k++) {
        x = -1 + Math.floor(-HALF / SLAB + rnd() * RWY_LEN / SLAB) * SLAB; z = -1 + (Math.floor(rnd() * 10) - 5) * SLAB;
        if (rnd() < 0.35) { g.fillStyle = "rgba(70,74,80," + (0.08 + rnd() * 0.1).toFixed(3) + ")"; g.fillRect(x, z, SLAB, SLAB); continue; }
        g.strokeStyle = "rgba(45,47,50," + (0.12 + rnd() * 0.16).toFixed(3) + ")"; g.lineWidth = 0.25; g.setLineDash([]);
        g.beginPath(); var cx = x + rnd() * SLAB; g.moveTo(cx, z);
        for (var s = 1; s <= 6; s++) g.lineTo(cx + (rnd() - 0.5) * 6, z + s * SLAB / 6);
        g.stroke();
      }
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
  var RWY_PARTS = 7, RWY_PX = [2048, 256];
  function runwayPartX(i) { return [-HALF + i * RWY_LEN / RWY_PARTS, -HALF + (i + 1) * RWY_LEN / RWY_PARTS]; }
  function runwayCanvas(i) {
    var c = document.createElement("canvas"), xr = runwayPartX(i);
    c.width = RWY_PX[0]; c.height = RWY_PX[1];
    if ((i === 0 || i === RWY_PARTS - 1) && gl.getParameter(gl.MAX_TEXTURE_SIZE) >= 4096) { c.width *= 2; c.height *= 2; }   // the ends, with the numbers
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
  // red = fine grain (repeats every 7 ft), green = soft blotches (every 63 ft), blue = the taxiways' concrete slabs. It repeats seamlessly.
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
    var slab = []; for (var q = 0; q < 16; q++) slab.push(114 + Math.floor(rnd() * 28));
    for (var y = 0; y < S; y++) for (var x = 0; x < S; x++) {
      var i = (y * S + x) * 4;
      d[i] = clamp(128 + (sum(fine, x, y) - 0.5) * 420, 0, 255);
      d[i + 1] = clamp(128 + (sum(coarse, x, y) - 0.5) * 360, 0, 255);
      // Slabs, 4 by 4 of them across the picture (about 16 ft each): each a shade different (the joints between them: the main shader)
      d[i + 2] = slab[(y >> 6) * 4 + (x >> 6)]; d[i + 3] = 255;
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
    [[EAST[0], "C7", "36"], [EAST[1], "C6", "36-18"], [EAST[2], "C5", "36-18"]].forEach(function (c, i) {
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
  // Lay every sign out in one picture: where its face is, how wide it is (feet), and where it sits in the picture. For the picture, the 3D faces
  // and the boxes behind them. (With Arial's own widths, in ems, so it takes no page to measure them: a digit is 0.5562)
  var LETTER = { B: 0.7222, C: 0.7222, "-": 0.333, " ": 0.2778, "→": 1, "←": 1 };
  function signLayout() {
    var col = 0, row = 0;
    return signCache = signCache || SIGNS.map(function (sg) {
      var x0 = col * SIGN_TW / 2 + 8, y0 = row * (SIGN_PX + 8) + 4, x = x0, wpx, P = sg[3].map(function (p) {
        var q = { k: p[0], t: p.slice(2), x: x, w: 44 + Math.ceil(62 * p.slice(2).split("").reduce(function (a, c) { return a + (LETTER[c] || 0.5562); }, 0)) }; x += q.w + 6; return q;
      });
      wpx = x - 6 - x0; if (++col === 2) { col = 0; row++; }
      return { x: sg[0], z: sg[1], n: { n: [1, 0, 0], s: [-1, 0, 0], e: [0, 0, 1], w: [0, 0, -1] }[sg[2]], w: wpx * SIGN_H / SIGN_PX,
               u0: x0 / SIGN_TW, u1: (x0 + wpx) / SIGN_TW, v0: y0 / SIGN_TH, v1: (y0 + SIGN_PX) / SIGN_TH, y: y0, P: P };
    });
  }
  function signCanvas() {
    var c = document.createElement("canvas"), g; c.width = SIGN_TW; c.height = SIGN_TH; g = c.getContext("2d");
    g.fillStyle = "#111"; g.fillRect(0, 0, SIGN_TW, SIGN_TH);
    g.font = "bold 62px Arial, Helvetica, sans-serif"; g.textBaseline = "middle"; g.textAlign = "center";
    signLayout().forEach(function (L) {
      L.P.forEach(function (p) {
        var bg = p.k === "R" ? "#c8102e" : p.k === "L" ? "#111111" : "#f2c200", fg = p.k === "R" ? "#ffffff" : p.k === "L" ? "#f2c200" : "#111111";
        g.fillStyle = bg; g.fillRect(p.x, L.y, p.w, SIGN_PX);
        if (p.k === "L") { g.strokeStyle = fg; g.lineWidth = 5; g.strokeRect(p.x + 7, L.y + 7, p.w - 14, SIGN_PX - 14); }
        if (p.k === "R") { g.strokeStyle = "#ffffff"; g.lineWidth = 3; g.strokeRect(p.x + 4, L.y + 4, p.w - 8, SIGN_PX - 8); }
        g.fillStyle = fg; g.fillText(p.t, p.x + p.w / 2, L.y + SIGN_PX / 2 + 3);
      });
    });
    return c;
  }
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
    "uniform mat4 uVP; uniform mat4 uM; uniform mat3 uN; uniform vec3 uCam; uniform float uFogDist; uniform vec2 uDetO;" +
    "varying vec3 vN; varying vec3 vCol; varying vec2 vUv; varying float vFog; varying vec2 vW; varying vec3 vV;" +
    "void main() {" +
    "  vec4 w = uM * vec4(aPos, 1.0);" +
    "  vN = uN * aNor; vCol = aCol; vUv = aUv; vW = w.xz - uDetO; vV = uCam - w.xyz;" +
    "  float d = length(w.xyz - uCam) / uFogDist;" +
    "  vFog = clamp(1.0 - exp(-d * d), 0.0, 1.0);" +
    "  gl_Position = uVP * w;" +
    "}";
  var FS =
    "#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n" +
    "uniform sampler2D uDetail; uniform float uDetailK; uniform float uPave; varying vec2 vW;" +
    "uniform sampler2D uTex; uniform float uUseTex; uniform float uBake; uniform float uTexA; uniform float uLit; uniform vec4 uTint;" +
    "uniform vec3 uFog; uniform vec3 uLight; uniform float uFogK; uniform float uGloss; varying vec3 vV;" +
    "varying vec3 vN; varying vec3 vCol; varying vec2 vUv; varying float vFog;" +
    "void main() {" +
    "  vec4 tx = texture2D(uTex, vUv); if (uTexA > 0.5) tx.rgb /= max(tx.a, 0.004);" +       // (their colors are stored times their alpha: see texture)
    "  vec3 base = uUseTex > 0.5 ? tx.rgb * mix(vec3(1.0), vCol, uBake) : vCol;" +       // (uBake: its corners' colors are light on it, see soft)
    "  if (uUseTex < 0.5 && uPave > 0.25 && vCol.b < 0.3) base = mix(base, vec3(0.545, 0.50, 0.36), smoothstep(300.0, 1000.0, length(vV) / (1.0 + 1.5 * vUv.x)));" +       // (yellow on black far away: one tan line, no flicker; the hold short bars stay longer)
    "  if (uDetailK > 0.0) {" +                       // fine texture on the ground, fading out with distance
    "    float dn = clamp(1.0 - length(vV) / 5000.0, 0.0, 1.0);" +
    "    float vL = length(vV), f = (texture2D(uDetail, mat2(0.8, 0.6, -0.6, 0.8) * vW / 7.0).r - 0.5) * clamp(1.2 - vL / 600.0, 0.0, 1.0), f2 = (texture2D(uDetail, mat2(0.6, 0.8, -0.8, 0.6) * vW / 1.75).r - 0.5) * clamp(1.0 - vL / 250.0, 0.0, 1.0), f3 = (texture2D(uDetail, mat2(0.28, 0.96, -0.96, 0.28) * vW / 0.4375).r - 0.5) * clamp(1.4 - vL / 9.0, 0.0, 1.0);" +       // (turned against each other, so no grid shows; the finest only right in front of you)
    "    float m = 0.5 * (texture2D(uDetail, vW / 63.0).g + texture2D(uDetail, vW.yx / 150.0).g) - 0.5;" +
    "    float big = texture2D(uDetail, vW / 630.0).g - 0.5, far = texture2D(uDetail, vW / 2100.0).g - 0.5;" +
    "    if (uPave > 0.25) {" +                       // concrete: fine speckle and stains; uPave 1 adds the slabs and their joints
    "      base *= 1.0 + uDetailK * ((0.10 * f + 0.16 * f2 + 0.22 * f3 + 0.14 * m) * dn + 0.08 * big);" +
    "      if (uPave > 0.75) {" +
    "        vec2 sw = vW + vec2(1.0); base *= 1.0 + 0.6 * (texture2D(uDetail, sw / 63.0).b - 0.5) * dn;" +       // (a foot over, so no joint runs right beside a painted line)
    // the joints: an inch wide, sharp up close, melting away where a pixel covers more than that (pw: feet a pixel covers)
    "\n#ifdef DERIV\n        vec2 pw = max(fwidth(vW), vec2(0.0005));\n#else\n        vec2 pw = vec2(max(dot(vV, vV) * 0.0012 / max(abs(vV.y), 0.1), 0.0005));\n#endif\n" +
    "        vec2 g = abs(fract(sw / 15.75 + 0.5) - 0.5) * 15.75;" +
    "        vec2 jn = clamp((min(g + 0.5 * pw, vec2(0.042)) - max(g - 0.5 * pw, vec2(-0.042))) / pw, 0.0, 1.0), st = 1.0 - smoothstep(vec2(0.0), vec2(0.45) + pw, g);" +
    "        base *= (1.0 - 0.52 * max(jn.x, jn.y)) * (1.0 - 0.07 * max(st.x, st.y) * dn);" +
    "      }" +
    "    } else {" +                                  // grass and fields
    "      base *= 1.0 + uDetailK * ((0.26 * f + 0.34 * f2 + 0.5 * f3 + 0.26 * m) * dn + 0.16 * big + 0.12 * far);" +
    "      base.rb *= 1.0 + uDetailK * vec2(0.16, 0.04) * (m * dn + 0.6 * big);" +
    "    }" +
    "  }" +
    "  vec3 n = normalize(vN);" +
    "  float l = mix(1.0, 0.56 + 0.06 * n.y + 0.45 * max(dot(n, uLight), 0.0), uLit);" +   // sun, plus light from the sky above
    "  vec3 c = base * l * uTint.rgb;" +
    // The airplane: painted and polished. Warm light bounced up from the concrete, cooler light from
    // the sky, and on top the clear coat's reflection of both, stronger where you look along it, with
    // the sun's bright spot. Dark rubber and cloth shine less than the paint (a corner's uv says how much less: see spun).
    "  if (uGloss > 0.0) {" +
    "    vec3 v = normalize(vV); if (dot(n, v) < 0.0) n = -n;" +
    "    c = base * uTint.rgb * (mix(vec3(0.645, 0.636, 0.62), vec3(0.685, 0.688, 0.697), smoothstep(-1.0, 0.15, n.y)) + vec3(0.33, 0.32, 0.295) * max(dot(normalize(vN), uLight), 0.0));" +
    "    vec3 q = reflect(-v, n);" +
    "    vec3 env = mix(mix(vec3(0.34, 0.34, 0.33), vec3(0.74, 0.73, 0.70), smoothstep(-0.95, -0.08, q.y)), mix(vec3(0.86, 0.91, 0.96), vec3(0.45, 0.63, 0.88), smoothstep(0.0, 0.75, q.y)), smoothstep(-0.10, 0.06, q.y));" +
    "    float k = uGloss * (uUseTex > 0.5 ? 1.0 : 1.0 - vUv.x) * (0.25 + 0.75 * max(base.r, max(base.g, base.b))), fr = pow(1.0 - max(dot(n, v), 0.0), 4.0);" +
    "    c = mix(c, env, k * (mix(0.13, 0.05, smoothstep(-0.3, 0.3, n.y)) + 0.45 * fr)) + k * vec3(1.0, 0.97, 0.9) * (0.45 * pow(max(dot(q, uLight), 0.0), 120.0) + 0.07 * pow(max(dot(q, uLight), 0.0), 12.0));" +
    "  }" +
    "  float a = uTint.a * mix(1.0, tx.a, uTexA);" +     // see-through pictures (the fence) use their own alpha
    "  if (uGloss > 1.9) { float gz = dot(normalize(vN), normalize(vV)); a = mix(0.3, mix(a, 1.0, 0.55 * pow(1.0 - clamp(gz, 0.0, 1.0), 4.0)), smoothstep(-0.08, 0.08, gz)); }" +       // (the windows from outside: hard to see into along them, and a pane whose inside you see, across the cabin, is only a light tint)
    "  gl_FragColor = vec4(mix(c, uFog, vFog * uTint.a * uFogK), a);" +
    "}";

  var treeProg, TU = {}, LIGHT = null;
  /* ----- The models, as plain numbers -----
     Working the airplane out takes seconds. build() needs neither a page nor a graphics card for it, so a helper can do it in the
     background while you're still on the start page (see "Getting ready ahead of time"). */

  // A model in as little room as it takes: every different corner once (c, 11 numbers each) and a list of the three that each triangle
  // has (t). That's about a third of the memory, and the graphics card works a corner out once instead of for each triangle round it.
  var SAME = null, TOLD = null;                   // the table corners are looked up in; who wants to know how far it is
  function told(x) { if (TOLD) TOLD(x); }
  function pack(b) {
    var f = new Float32Array(b.d), w = new Int32Array(f.buffer), n = f.length / 11, I = new Uint32Array(n), u = 0, S = 1024, h, i, j, k = 0, c;
    while (S < n * 1.6) S *= 2;
    if (!SAME || SAME.length < S) SAME = new Int32Array(Math.max(S, 65536)); else SAME.fill(0, 0, S);
    for (i = 0; i < n; i++, k += 11) {
      for (h = c = 0; c < 11; c++) h = Math.imul((h << 5 | h >>> 27) ^ w[k + c], 0x9E3779B1);
      h = (h ^ h >>> 15) & (S - 1);
      while (j = SAME[h]) {
        j = (j - 1) * 11; for (c = 0; c < 11 && w[j + c] === w[k + c]; c++);
        if (c === 11) break;
        h = (h + 1) & (S - 1);
      }
      if (!SAME[h]) { SAME[h] = ++u; j = (u - 1) * 11; if (j < k) for (c = 0; c < 11; c++) w[j + c] = w[k + c]; }      // (a new one: moved up behind the others)
      I[i] = SAME[h] - 1;
    }
    return { c: f.slice(0, u * 11), t: u > 65536 ? I : new Uint16Array(I) };
  }
  // What's left of a thing without its models and functions
  function plain(o) { var q = {}; Object.keys(o).forEach(function (k) { if (o[k] !== null && typeof o[k] !== "function" && !(o[k] instanceof Builder)) q[k] = o[k]; }); return q; }

  // m: every model, by its name in the view (M); s: places found on the way that the view needs later on
  function build() {
    var M = {}, mesh = pack;
    // The same for a model that isn't needed again: its numbers are let go (a phone has little memory, and some functions hold on to their model)
    function last(b) { var m = mesh(b); b.d = []; return m; }
    function inside(b) { var m = mesh(insideBody(b)); b.d = []; return m; }
    // A light copy of a model for its shadow: corners rounded to a half-inch grid, and every triangle
    // too small to matter dropped. (The full model has over a million corners.)
    // (corners less than half an inch apart become one, at the exact place of the first of them, so the edge stays smooth)
    function shadowMesh(d, fill) {
      var G = 24, S = 1, C = new Int32Array(d.length / 11), n = 0, k = 0, i, j, o; while (S < d.length / 11) S *= 2;
      var H = new Int32Array(S);
      function corner(i) {
        G = Math.abs(d[i + 2]) > 14 || (d[i] < -11 && Math.abs(d[i + 2]) > 2) ? 64 : 24;                  // (finer at the rounded ends of the wings and the tailplane)
        var x = Math.round(d[i] * G), y = Math.round(d[i + 1] * G), z = Math.round(d[i + 2] * G), h = ((x * 7853) ^ (y * 19349) ^ (z * 83493)) & (S - 1), j;
        while (H[h]) { j = (H[h] - 1) * 11; if (Math.round(d[j] * G) === x && Math.round(d[j + 1] * G) === y && Math.round(d[j + 2] * G) === z) return j; h = (h + 1) & (S - 1); }
        H[h] = i / 11 + 1; return i;
      }
      function whole(i) { return C[i] !== C[i + 1] && C[i] !== C[i + 2] && C[i + 1] !== C[i + 2]; }
      for (i = 0; i < C.length; i++) C[i] = corner(i * 11);
      for (i = 0; i < C.length; i += 3) if (whole(i)) n++;
      o = new Float32Array(n * 33 + (fill ? fill.length * 66 : 0));
      for (i = 0; i < C.length; i += 3) if (whole(i)) for (j = 0; j < 3; j++, k += 11) { o[k] = d[C[i + j]]; o[k + 1] = d[C[i + j] + 1]; o[k + 2] = d[C[i + j] + 2]; o[k + 4] = 1; }
      (fill || []).forEach(function (q) { [[0, 2], [1, 2], [1, 3], [0, 2], [1, 3], [0, 3]].forEach(function (c) { o[k] = q[c[0]]; o[k + 2] = q[c[1]]; o[k + 4] = 1; k += 11; }); });
      return mesh({ d: o });
    }
    var fields = new Builder(); fields.grid(-FD, FD, -FD, FD, 40, 40, 0);
    var airport = new Builder(); airport.grid(AP.x0, AP.x1, AP.z0, AP.z1, 40, 20, 0);
    M.fields = mesh(fields); M.airport = mesh(airport);
    var nearF = new Builder(); nearF.grid(-NEAR, NEAR, -NEAR, NEAR, 40, 40, 0);
    M.near = mesh(nearF); M.pave = mesh(pavementModel()); M.lines = mesh(markingsModel()); M.trees = mesh(treesModel());
    M.rwy = []; for (var ri = 0; ri < RWY_PARTS; ri++) M.rwy.push(mesh(runwayPartModel(ri)));
    M.stat = mesh(staticModel()); M.bshade = mesh(bshadeModel()); M.signs = mesh(signModel()); M.fence = mesh(fenceMeshModel()); M.reg = mesh(regDecalModel()); M.logo = mesh(logoDecalModel()); M.quarry = mesh(quarryModel());
    told(0.01);
    // (its shadow's patches: the gaps at both ends of the flaperons, and the elevator's gap)
    var AL = alphaModel(), CE; M.alpha = mesh(AL); M.alpha.shadow = shadowMesh(AL.d, [[-0.5, -0.3, -2.2, -1.6], [-0.5, -0.3, 1.6, 2.2], [-0.822, -0.3, AW.outer - 0.04, AW.outer + 0.03], [-0.822, -0.3, -AW.outer - 0.03, 0.04 - AW.outer], [-12.93, -12.83, -3.35, 3.35]]); AL.d = []; AL = null; M.roofStick = mesh(roofStickers()); M.fuelSign = mesh(fuelSignModel()); CE = cessnaModel(); M.cessna = mesh(CE); M.cessna.shadow = shadowMesh(CE.d); CE = null; M.parked = [mesh(cessnaModel(1)), mesh(cessnaModel(2))]; cessnaModel.parts = null;
    told(0.81);
    M.wingOnly = mesh(wingOnlyModel());
    M.cockpit = inside(cockpitModel()); M.headrest = last(HEAD);
    closeSpots(); told(0.92);
    M.lev = {}; Object.keys(LEV).forEach(function (k) { M.lev[k] = mesh(LEV[k].b); LEV[k].b = null; });
    (function () {
      var h = new Builder(), cc = new Builder(); h.quad([-1, -1, 0], [1, -1, 0], [1, 1, 0], [-1, 1, 0], [0, 0, 1], [1, 1, 1], [[0, 0], [1, 0], [1, 1], [0, 1]]); M.halo = mesh(h);
      cc.quad(compassAt([2.8505, COMPASS_Y + 0.052, -0.063]), compassAt([2.8505, COMPASS_Y + 0.052, 0.063]), compassAt([2.8505, COMPASS_Y - 0.0455, 0.063]), compassAt([2.8505, COMPASS_Y - 0.0455, -0.063]), [-1, 0, 0], [1, 1, 1], [[0, 0], [1, 0], [1, 1], [0, 1]]);
      M.card = mesh(cc);
    })();
    (function () {                                // for the colors on the ground in the takeoff briefing (paintGround)
      var b = new Builder(), n = [0, 1, 0], w = [1, 1, 1], i, a; b.quad([0, 0, -0.5], [1, 0, -0.5], [1, 0, 0.5], [0, 0, 0.5], n, w); M.unitQuad = mesh(b); b = new Builder();
      for (i = -15; i < 15; i++) { a = i * 2 * D2R; b.v([0, 0, 0], n, w); b.v([Math.cos(a), 0, Math.sin(a)], n, w); b.v([Math.cos(a + 2 * D2R), 0, Math.sin(a + 2 * D2R)], n, w); } M.unitFan = mesh(b);
    })();
    M.doorway = { L: last(DOORWAY.L), R: last(DOORWAY.R) };
    M.sampler = {}; (function () { var o = samplerModel(); Object.keys(o).forEach(function (k) { M.sampler[k] = last(o[k]); }); })();
    M.glass = [-1, 1].map(function (sd) { var h = new Builder(), d = GLASS.body.d; for (var i = 0; i < d.length; i += 33) if ((d[i + 2] + d[i + 13] + d[i + 24]) * sd > 0) for (var j = i; j < i + 33; j++) h.d.push(d[j]); return last(h); }); GLASS.body.d = []; M.shieldDots = GLASS.dots.map(last); GLASS.dots = null; M.roofGlass = last(GLASS.roof); M.lining = last(GLASS.lining);
    M.doors = {};
    [["L", -1], ["R", 1]].forEach(function (dd) {
      var D = doorParts(dd[1]);
      M.doors[dd[0]] = { m: last(D.b), hm: last(D.hb), mk: last(D.mk), g: last(D.g), lin: last(D.lin), rd: last(D.rd), pull: D.pull, pin1: last(D.pin1), pinV: D.pinV,
                         H: D.H, HH: D.HH, sign: D.sign, open: D.open };
    });
    DOOR = {};                               // (their numbers are let go: another build makes them again)
    told(0.93);
    // Your Alpha's moving parts: the two flaperons and the two halves of the elevator.
    M.moving = [];
    [[AW, "wing"], [AT, "tail"]].forEach(function (f) {
      [-1, 1].forEach(function (sd) {
        var part = f[0] === AT ? elevatorHalf(sd, hex("#f4f6f8")) : movingSurface(f[0], sd, hex("#f4f6f8"));      // (the same white as the wing)
        M.moving.push({ m: mesh(part.b), H: { p: part.p, axis: part.axis }, kind: f[1], sd: sd, gap: part.gap && mesh(part.gap), rib: part.rib && mesh(part.rib), s0: part.s0 });
      });
    });
    M.brake = { L: mesh(BRAKE.L), R: mesh(BRAKE.R) };
    M.oil = { flap: mesh(OIL.flap), stick: mesh(OIL.stick), lid: mesh(OIL.lid), cap: mesh(OIL.cap), gap: mesh(OIL.gap), tape: mesh(OIL.tape), tape2: mesh(OIL.tape2) }; var OB = oilBay(); M.oil.bay = mesh(OB.b); M.oil.pics = mesh(OB.t); OB = null;
    M.filler = { cap: mesh(FILLER.cap), well: mesh(FILLER.well), lid: mesh(FILLER.lid) };
    // The lights lit: the lamp glowing in its lens (its soft halo and the white strobe: shine)
    M.nav = navLights().map(function (L) {
      var g = new Builder(), HOT = [1, 0.97, 0.86], DIM = mix3(hex("#c3cad0"), L.on, 0.25);
      if (L.k === "T") tailLight(g, 0.005, L.on);
      else lensPart(g, L.sd, 0, LENS.win, function (r) { return 0.009 - 0.004 * r * r; }, function (x, y) { var d = lampNear(x, y); return mix3(mix3(HOT, L.on, ease01((d - 0.05) / 0.16)), DIM, ease01((d - 0.32) / 0.6)); });
      return { glow: mesh(g), c: L.lamp || L.c, on: L.on };
    });
    // The landing light lit: its four LEDs bright, with a soft glow in front
    (function () {
      var g = new Builder(), WL = [1, 1, 0.94];
      [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(function (q) {
        ellipsoid(g, [LAND[0], LAND[1] + q[0] * 0.04, LAND[2] + q[1] * 0.04], 0.012, 0.03, 0.03, WL);
      });
      M.land = { glow: mesh(g), c: [LAND[0] + 0.04, LAND[1], LAND[2]], on: WL };
    })();
    M.blade = mesh(propBlade(56, 56)); M.smear = mesh(propBlade(24, 12)); M.slots = mesh(propSlots()); M.bladeMarks = mesh(bladeMarks()); M.marks = mesh(marksModel()); M.bellyRod = mesh(BELLY_ROD); M.finWhips = mesh(FIN_WHIPS); M.seats = inside(SEATS.b); M.more = inside(SEATS.more); M.gripL = last(SEATS.gripL); M.gripR = last(SEATS.gripR); M.hide = inside(SEATS.hide); M.rim = last(SEATS.rim); M.roofDots = last(SEATS.dots); M.hem = last(SEATS.hem); M.lip = inside(SEATS.lip); M.floor = inside(SEATS.floor); M.shade = inside(SEATS.shade); M.metal = inside(SEATS.metal); M.seat = inside(SEATS.seat); M.belts = inside(SEATS.belt); M.beltMarks = last(SEATS.beltMarks);
    (function () {                                                      // (soft dark patches on the ground: middle, half size)
      function ovals(A) {
        var b = new Builder(), y = -GEAR + 0.012, w = [1, 1, 1];
        A.forEach(function (q) { b.quad([q[0] - q[2], y, q[1] - q[3]], [q[0] + q[2], y, q[1] - q[3]], [q[0] + q[2], y, q[1] + q[3]], [q[0] - q[2], y, q[1] + q[3]], [0, 1, 0], w, [[0, 0], [1, 0], [1, 1], [0, 1]]); }); return mesh(b);
      }
      function chocks(d) { return ovals([0.55, -0.55].map(function (x) { return [MAIN.x + x, d * MAIN.z, 0.42, 0.55]; })); }
      M.touch = ovals([[MAIN.x, MAIN.z, 0.53, 0.37], [MAIN.x, -MAIN.z, 0.53, 0.37], [NOSEW.x, 0, 0.51, 0.37]]); M.touchC = { R: chocks(1), L: chocks(-1) };
    })();
    var GG = groundGear(); M.gg = { R: mesh(GG.R), L: mesh(GG.L), T: mesh(GG.T) }; GG = null;
    M.pin2 = last(SEATS.pin); M.pinTag2 = last(SEATS.pinTag); M.headSeat = last(SEATS.head); M.cabMarks = last(SEATS.marks); M.pinTag = last(SEATS.tag); M.disc = mesh(propDisc());
    M.sky = mesh(skyModel());
    SAME = null;
    var L = {}; Object.keys(LEV).forEach(function (k) { L[k] = plain(LEV[k]); });
    return { m: M, s: { walk: WALK, oil: plain(OIL), filler: plain(FILLER), lev: L } };
  }

  var gl = null, prog, U = {}, A = {}, M = {}, T = {}, glFailed = false, LEFT = [];      // LEFT: what's still to do before the view can open, in pieces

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
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, (gl.getExtension("OES_standard_derivatives") ? "#extension GL_OES_standard_derivatives : enable\n#define DERIV\n" : "") + FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    ["aPos", "aNor", "aCol", "aUv"].forEach(function (n) { A[n] = gl.getAttribLocation(prog, n); gl.enableVertexAttribArray(A[n]); });
    ["uVP", "uM", "uN", "uCam", "uFogDist", "uDetO", "uDetail", "uDetailK", "uPave", "uTex", "uUseTex", "uBake", "uTexA", "uLit", "uTint", "uFog", "uLight", "uFogK", "uGloss"].forEach(function (n) {
      U[n] = gl.getUniformLocation(prog, n);
    });
    var L = [-0.35, 0.85, -0.4], ll = Math.sqrt(L[0] * L[0] + L[1] * L[1] + L[2] * L[2]);
    LIGHT = [L[0] / ll, L[1] / ll, L[2] / ll]; gl.uniform3f(U.uLight, LIGHT[0], LIGHT[1], LIGHT[2]);
    gl.uniform3fv(U.uFog, FOG);
    gl.uniform1f(U.uFogDist, FOG_DIST);
    gl.uniform1i(U.uTex, 0);

    // The trees' own program (it cuts round the leaves; keeping that out of the main one keeps phones fast).
    treeProg = gl.createProgram();
    gl.attachShader(treeProg, sh(gl.VERTEX_SHADER, TREE_VS)); gl.attachShader(treeProg, sh(gl.FRAGMENT_SHADER, TREE_FS));
    ["aPos", "aNor", "aCol", "aUv"].forEach(function (n) { gl.bindAttribLocation(treeProg, A[n], n); });
    gl.linkProgram(treeProg);
    if (!gl.getProgramParameter(treeProg, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(treeProg));
    ["uVP", "uCam", "uFogDist", "uFog", "uTex"].forEach(function (n) { TU[n] = gl.getUniformLocation(treeProg, n); });
    // The models onto the graphics card (their numbers are let go)
    var LONG = gl.getExtension("OES_element_index_uint");
    function put(o) {
      if (!o || typeof o !== "object") return o;
      if (!o.t || !o.t.buffer) { Object.keys(o).forEach(function (k) { put(o[k]); }); return o; }
      var c = o.c, t = o.t, n = t.length, i, j;
      if (t instanceof Uint32Array && !LONG) { c = new Float32Array(n * 11); for (i = 0; i < n; i++) for (j = 0; j < 11; j++) c[i * 11 + j] = o.c[t[i] * 11 + j]; }      // (a very old phone: corner after corner)
      else { o.list = gl.createBuffer(); o.kind = t instanceof Uint16Array ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT; gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, o.list); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, t, gl.STATIC_DRAW); }
      o.buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, o.buf); gl.bufferData(gl.ARRAY_BUFFER, c, gl.STATIC_DRAW);
      o.count = n; o.c = o.t = null; put(o.shadow); return o;
    }

    var aniso = gl.getExtension("EXT_texture_filter_anisotropic") ||
      gl.getExtension("WEBKIT_EXT_texture_filter_anisotropic") || gl.getExtension("MOZ_EXT_texture_filter_anisotropic");
    var sharp = aniso && Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT));      // (asked once: each time the page stands still until the graphics card has caught up)
    // (stored with each color times its alpha: shrunk that way, white letters stay white instead of going grey; plain = as it is, for the trees)
    function texture(c, repeat, plain) {
      var t = gl.createTexture();
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !plain);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);   // repeat: power-of-two pictures only
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
      if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, sharp);
      return t;
    }
    // The rest in pieces, so the page never stands still for long: one after the other on the start page, or all at once when the view opens (LEFT)
    M = {}; T = {};
    LEFT = [
      function () { T.fields = texture(fieldsCanvas(false)); },
      function () { T.near = texture(fieldsCanvas(true)); },
      function () { T.pave = texture(paveCanvas()); T.airport = texture(airportCanvas()); },
      function () { T.trees = texture(treeCanvas(), false, true); T.fence = texture(fenceCanvas(), true); T.sign = texture(signCanvas()); },
      function () { T.reg = texture(regCanvas("")); T.regTail = ""; T.logo = texture(logoCanvas()); },
      function () { T.marks = texture(marksCanvas()); },
      function () { T.floor = texture(floorCanvas()); T.shade = texture(seatShade()); T.grain = texture(grainCanvas(), true); T.hide = texture(hideCanvas(), true); T.dots = texture(dotsCanvas(), true); T.more = texture(moreCanvas()); },
      function () { T.fuelSign = texture(fuelSignCanvas()); T.roofStick = texture(roofStickersCanvas()); },
      function () {                                                     // the panel (panel3d.js), its pictures and its parts
        var big = gl.getParameter(gl.MAX_TEXTURE_SIZE) >= 4096 ? 2 : 1, pf = P3.paintFace("", true, big), pc = P3.paintCons(big), PMs = P3.models(Builder, pf.rel);
        M.p3 = {}; Object.keys(PMs).forEach(function (k) { M.p3[k] = put(pack(PMs[k])); if (PMs[k].keys) M.p3[k].keys = PMs[k].keys; }); T.panelBig = big;
        T.panel = texture(pf.c); T.panelFor = "|true"; T.cons = texture(pc.c); T.brk = texture(P3.brkCanvas()); T.card = liveTexture(); T.scr = {}; T.halo = liveTexture(); T.soft = liveTexture(); T.blur = liveTexture();
        (function () {                                                      // a soft round patch, dark most of the way out
          var c = document.createElement("canvas"), q, w; c.width = c.height = 64; q = c.getContext("2d"); w = q.createRadialGradient(32, 32, 0, 32, 32, 32);
          [[0, 0.75], [0.5, 0.6], [0.75, 0.24], [1, 0]].forEach(function (k) { w.addColorStop(k[0], "rgba(0,0,0," + k[1] + ")"); }); q.fillStyle = w; q.fillRect(0, 0, 64, 64); refresh(T.soft, c);
          c = document.createElement("canvas"); c.width = c.height = 256; q = c.getContext("2d"); w = q.createRadialGradient(128, 128, 0, 128, 128, 127);      // (the propeller's blur: the more blade there is, the darker)
          [[0, 0], [0.2, 0], [0.31, 0.95], [0.45, 0.78], [0.7, 0.52], [0.9, 0.38], [0.97, 0.3], [1, 0]].forEach(function (k) { w.addColorStop(k[0], "rgba(62,66,72," + k[1] + ")"); }); q.fillStyle = w; q.fillRect(0, 0, 256, 256); refresh(T.blur, c);
        })();
        (function () { var c = document.createElement("canvas"), q, w; c.width = c.height = 64; q = c.getContext("2d"); w = q.createRadialGradient(32, 32, 0, 32, 32, 32); w.addColorStop(0, "rgba(255,255,255,.9)"); w.addColorStop(0.4, "rgba(255,255,255,.35)"); w.addColorStop(1, "rgba(255,255,255,0)"); q.fillStyle = w; q.fillRect(0, 0, 64, 64); refresh(T.halo, c); })();
        P3.SCREENS.forEach(function (q) { T.scr[q.id] = liveTexture(); });
      },
      function () { T.rwy = []; for (var i = 0; i < RWY_PARTS; i++) T.rwy.push(texture(runwayCanvas(i))); },
      function () {
        gl.activeTexture(gl.TEXTURE1);           // the ground's fine texture lives on its own texture unit (1), so it can sit under any picture
        T.detail = texture(detailCanvas(), true);
        gl.activeTexture(gl.TEXTURE0);
        gl.uniform1i(U.uDetail, 1);
        T.sky = texture(skyCanvas());
      },
      function models() {                        // last, so the helper has time for it. Without one it's worked out here
        var K = helped; helped = null; built = true;
        function take(K) {
          var k, j;
          for (k in K.s.walk) WALK[k] = K.s.walk[k];
          for (k in K.s.lev) for (j in K.s.lev[k]) LEV[k][j] = K.s.lev[k][j];
          OIL = K.s.oil; FILLER = K.s.filler;
          for (k in K.m) M[k] = put(K.m[k]);
        }
        try { take(K || build()); } catch (e) { if (!K) throw e; take(build()); }      // (whatever is wrong with what the helper handed over: worked out here after all)
      }
    ];
    LEFT.all = LEFT.length; built = false;
    return true;
  }

  // A picture that's drawn again and again (any size, no smaller copies of it)
  function liveTexture() {
    var t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
    [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(function (q) { gl.texParameteri(gl.TEXTURE_2D, q[0], q[1]); });
    return t;
  }
  function refresh(t, c) { gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); }
  var PAINT = { gloss: 1 }, RUBBER = { gloss: 0.5 };          // how the airplane's outside and the doors' insides are drawn: see uGloss in FS

  // The lettering for this airplane: its number, and with or without the two separate radios.
  // (The cockpit trainer works both radios on every airplane.)
  function dressPanel(radios) {
    var id = (T.regTail || "") + "|" + radios;
    if (T.panelFor === id) return;
    T.panelFor = id; refresh(T.panel, P3.paintFace(T.regTail || "", radios, T.panelBig).c); gl.generateMipmap(gl.TEXTURE_2D);
  }
  // What the panel shows when nobody's working it: in the walk-around the switches as the steps leave
  // them, with the screens a few seconds behind the avionics switch; in flight, everything up.
  var AVX = window.ChairFlyingAvionics;
  function panelState() {
    if (st.ride && st.ride.av) return st.ride.av;
    var A = st.av || (st.av = AVX.create(T.regTail)), w = !!st.walkCam, D = st.doors, on = !w || D.M.want.open === 1 || D.E.want.open === 1, so = screensOn(), up = booting(), left = g5Left(), sp = w && so > 0 && (WALK[st.walkName] || {}).split || "", key = [w, on, so > 0, up > 0, left > 0, sp, D.N.want.open, D.K.want.open, D.V.want.open, landOn()].join();
    if (st.avKey !== key) {
      st.avKey = key; AVX.allUp(A); A.baro = A.baro5 = A.qnh;
      if (!on) { A.bat = A.gen = A.power = false; }
      if (so <= 0) Object.keys(A.up).forEach(function (k) { A.up[k] = k === "g5" && left > 0 ? 60 : 0; });
      A.genFail = w && on; A.volts = on ? 12.7 : 0; A.rock.nav = w ? D.N.want.open === 1 : true; A.rock.ldg = landOn(); A.brake = w; A.valve = !w || D.V.want.open === 1; A.key = w ? "OFF" : "BOTH"; A.split = !!sp; if (w) A.mfd = sp === "fuel" ? "fuel" : "eng"; st.fcAt = performance.now(); if (sp === "fuel") A.fc.rem = 5.5;
      st.scrDirty = true;
    }
    if (up) { Object.keys(A.up).forEach(function (k) { A.up[k] = up; }); A.g3xOk = !!st.boot.ok; A.gnx.page = !st.boot.go ? "start" : st.walkName === "c-gnx-up" || up < st.boot.go + BOOT.test ? "test" : "home"; }
    else if (sp === "fuel") {                                          // the Fuel Calculator still has the last flight's number: here what's in the tank gets put in
      var r = clamp(5.5 + 0.5 * Math.floor((performance.now() - st.fcAt) / 280 - 13), 5.5, 11); if (r !== A.fc.rem) { A.fc.rem = r; st.scrDirty = true; }
    }
    A.g5bat = left; A.see = st.see || 0;
    A.pin = w && D.K.open < 1;                                        // (it's there until it's slid all the way out)
    return A;
  }
  // The live screens: drawn at the size you see them (so they're sharp close up and light far away),
  // about 11 times a second while they change
  var SIZES = [128, 192, 256, 384, 512, 640, 800, 1024, 1280, 1600];
  function liveScreens(A, eyeL, tanV, radios) {
    var now = performance.now(), F = P3.FACE, live = !!(st.ride && st.ride.av) || !!booting(), due = now - (st.scrAt || 0) > 88, first = st.scrFor !== A;
    P3.SCREENS.forEach(function (s) {
      if (s.radio && !radios) return;
      var m = P3.point(F, s.r[0] + s.r[2] / 2, s.r[1] + s.r[3] / 2), px = s.r[2] * F.s / Math.max(0.2, vlen(vsub(m, eyeL))) / tanV * st.clear.h / 2 * canvas.width / st.cssW * 1.1, z = 0;
      while (z < SIZES.length - 1 && SIZES[z] < px) z++;
      if (s.lv !== undefined && SIZES[s.lv] >= px && z >= s.lv - 1) z = s.lv;             // (not back and forth between two sizes)
      if (first || st.scrDirty || s.id === "gnx" && A.touch > now || s.id === "g3x" && A.touch3 > now || s.id !== "gnx" && s.id !== "g3x" && A.touch2 > now || (due && (live || s.id === "g5" && A.g5bat > 0 || s.lv !== z))) { refresh(T.scr[s.id], P3.paintScreen(s, A, SIZES[z])); s.lv = z; }
    });
    if (due || first) st.scrAt = now;
    st.scrFor = A; st.scrDirty = false;
    var h = st.ride && st.ride.av ? A.pos.hdg : st.att ? st.att.hdg : 0;
    if (st.cardHdg === undefined || Math.abs(angDiff(st.cardHdg, h)) > 0.4) { st.cardHdg = h; refresh(T.card, compassCard(h)); }
  }
  var CARD = null;
  // The compass's card: a small drum behind its window, turning behind the line in the middle. Its numbers run from right to left, as on the real one
  function compassCard(h) {
    var c = CARD || (CARD = document.createElement("canvas")), g = c.getContext("2d"), W = 256, H = 190, i, n, a, k, f; c.width = W; c.height = H;
    f = g.createLinearGradient(0, 0, 0, H); f.addColorStop(0, "#08090a"); f.addColorStop(0.14, "#1b1b1f"); f.addColorStop(0.45, "#26262b"); f.addColorStop(0.62, "#1a1a1e"); f.addColorStop(1, "#0c0d0f");
    g.fillStyle = f; g.fillRect(0, 0, W, H); g.fillStyle = "#e9e5d8"; g.textAlign = "center"; g.font = "600 46px Arial, Helvetica, sans-serif";
    for (i = Math.ceil((h - 54) / 5) * 5; i <= h + 54; i += 5) {
      n = (i % 360 + 360) % 360; a = (i - h) * Math.PI / 180; k = Math.cos(a); a = W / 2 - 160 * Math.sin(a); g.globalAlpha = 0.25 + 0.75 * k * k;
      g.fillRect(a - 1.6 * k, 82, 3.2 * k, n % 10 ? 15 : 27);
      if (n % 30 === 0) { g.save(); g.translate(a, 72); g.scale(k, 1); g.fillText({ 0: "N", 90: "E", 180: "S", 270: "W" }[n] || String(n / 10), 0, 0); g.restore(); }
    }
    g.globalAlpha = 1; g.fillStyle = "#f4f1e6"; g.fillRect(W / 2 - 1.5, 0, 3, H);
    g.strokeStyle = "#0a0b0c"; g.lineWidth = 7; g.strokeRect(1, 1, W - 2, H - 2);
    return c;
  }
  // The cabin itself: the shell, the floor, the seats and belts (they fade away while you look behind them: door Z)
  var ROOF_LOOK = 0;                              // how far you're looking down on the roof (0 to 1): what lies under the roof window is dark from there
  function drawCabin(mat) {
    var z = st.walkCam ? ease(st.doors.Z.open) : 0, hm = mul(mat, headMat()), o = z > 0 ? [1, 1, 1, 1 - z] : null, lo = 1 - 0.36 * ease(st.doors.P.open), ho = z > 0 || lo < 1 ? [lo, lo, lo, 1 - z] : null;      // (lo: the head part is lit for standing against the wall; on its back it faces the light)
    draw(M.cockpit, mat); draw(M.lev.boots, mul(mat, bootMat()), { tex: T.grain, bake: 1, gloss: 0.3 }); draw(M.floor, mat, { tex: T.floor, gloss: 0.4 }); draw(M.metal, mat, { gloss: 0.5 }); draw(M.seats, mat, { tex: T.marks }); draw(M.more, mat, { tex: T.more, gloss: 0.25, bake: 1 });
    [[M.gripL, Math.max(z, ease(st.doors.P.open))], [M.gripR, z]].forEach(function (q) {      // the velcro a head part is pressed onto: it shows as soon as that part is out
      var a = Math.min(1, 4 * q[1]); if (a <= 0) return;
      if (a < 1) { gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); }
      draw(q[0], mat, { tex: T.more, gloss: 0.25, bake: 1, tint: a < 1 ? [1, 1, 1, a] : null });
      if (a < 1) gl.disable(gl.BLEND);
    });
    draw(M.hide, mat, { tex: T.hide, gloss: 0.3, bake: 1, tint: ROOF_LOOK ? [lerp(1, 0.3, ROOF_LOOK), lerp(1, 0.36, ROOF_LOOK), lerp(1, 0.44, ROOF_LOOK), 1] : null }); draw(M.lip, mat, { tex: T.marks, gloss: 0.45, bake: 1 });
    if (z >= 1) return;
    if (o) { gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); }
    draw(M.belts, mat, { tint: o }); draw(M.headrest, hm, { tint: ho }); draw(M.seat, mat, { tex: T.marks, tint: o, bake: 1 }); draw(M.headSeat, hm, { tex: T.marks, tint: ho, bake: 1 });
    if (o) gl.disable(gl.BLEND);
  }
  function drawLabels(mat) {                      // the see-through lettering in it (blending is on already)
    draw(M.cabMarks, mat, { tex: T.marks, texAlpha: true });
    var z = st.walkCam ? ease(st.doors.Z.open) : 0; if (z < 1) draw(M.shade, mat, { tex: T.shade, texAlpha: true, unlit: true, tint: [1, 1, 1, 1 - z] });
    if (z < 1 && st.doors.P.open < 1) draw(M.hem, mat, { tex: T.halo, texAlpha: true, unlit: true, tint: [0, 0, 0, 0.72 * (1 - z) * (1 - ease(st.doors.P.open))] });
    if (z < 1) draw(M.beltMarks, mat, { tex: T.marks, texAlpha: true, tint: [1, 1, 1, 1 - z] });
  }
  // The panel's front with its keys. One that's pressed is drawn on its own, a little farther in and darker; the rest of the model before and after it
  function drawFace(m, mat, A) {
    var d = A.push ? m.keys.filter(function (k) { return A.push[k.id]; }) : [], at = 0;
    if (!d.length) return draw(m, mat, { tex: T.panel });
    d.sort(function (a, b) { return a.at - b.at; }).forEach(function (k) {
      var p = P3.pushed(A, k.id), c = 1 - 0.3 * Math.max(0, p);
      draw(m, mat, { tex: T.panel, at: at, n: k.at - at }); draw(m, mul(mat, P3.pushMat(k.x, k.y, p)), { tex: T.panel, at: k.at, n: k.n, tint: [c, c, c, 1] }); at = k.at + k.n;
    });
    draw(m, mat, { tex: T.panel, at: at, n: m.count - at });
  }
  // The panel and the levers in the cabin. near = close enough to see the small parts.
  function drawPanel(mat, near, eyeL, tanV) {
    var A = panelState(), radios = !!(st.ride && st.ride.av) || hasRadios(T.regTail), F = [mul(mat, P3.matrix(P3.FACE)), mul(mat, P3.matrix(P3.CONS))], P = M.p3, L = [-0.6, 0.74, -0.3];
    var tn = performance.now(); st.partsBusy = P3.ease(A, Math.min(0.1, (tn - (st.partsAt || tn)) / 1000) || 0.0001); st.partsAt = tn;
    dressPanel(radios); if (near) liveScreens(A, eyeL, tanV, radios);
    // (the light in the cabin comes over your shoulder, whichever way the airplane points)
    gl.uniform3f(U.uLight, mat[0] * L[0] + mat[4] * L[1] + mat[8] * L[2], mat[1] * L[0] + mat[5] * L[1] + mat[9] * L[2], mat[2] * L[0] + mat[6] * L[1] + mat[10] * L[2]);
    drawFace(P.face, F[0], A); if (radios) drawFace(P.radios, F[0], A); draw(P.cons, F[1], { tex: T.cons });
    P3.SCREENS.forEach(function (s) { if (!s.radio || radios) draw(P["scr_" + s.id], F[0], { tex: T.scr[s.id], unlit: true }); });
    draw(M.card, mat, { tex: T.card, unlit: true });
    var see = [];                                                     // (A.see: you're looking at the console behind the throttle and the choke, so those two turn see-through)
    Object.keys(M.lev).forEach(function (k) {
      if (k === "pin" || k === "boots") return;                        // (drawn on their own)
      var q = [M.lev[k], mul(mat, levMat(k, A)), { gloss: k === "ped" || k === "pcab" ? 0.5 : 0.4 }]; if (k === "stickL" || k === "stickR") { q[2].tex = T.grain; q[2].bake = 1; }
      if (A.see > 0 && (k === "thr" || k === "choke")) { q[2].tint = [1, 1, 1, 1 - 0.88 * A.see]; see.push(q); } else draw(q[0], q[1], q[2]);
    });
    if (A.pin) {                                                      // the parachute's pin and its streamer: it comes out forward and down
      var pm = levMat("pin", A); pm[12] += 0.1 * ease(st.doors.K.open); pm[13] -= 0.36 * ease(st.doors.K.open); pm = mul(mat, pm);
      draw(M.lev.pin, pm, { gloss: 0.4 }); draw(M.pinTag, pm, { tex: T.marks });
    } else if (st.walkCam || st.ride) { draw(M.pin2, mat, { gloss: 0.4 }); draw(M.pinTag2, mat, { tex: T.marks }); }   // ... and then it's in the bin at the panel's right end
    if (near) {
      var ps = P3.parts(A, radios), halo = [], LAB = { tex: T.brk };
      ps.forEach(function (q) { if (q.o.halo) halo.push(q); else draw(P[q.m], mul(F[q.f], q.p), q.o.label ? LAB : q.o); });
      if (halo.length) {
        gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE); gl.depthMask(false);
        halo.forEach(function (q) { draw(M.halo, mul(F[q.f], q.p), { tex: T.halo, texAlpha: true, unlit: true, tint: q.o.halo }); });
        gl.depthMask(true); gl.disable(gl.BLEND);
      }
    }
    if (see.length) {
      gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); gl.depthMask(false);
      see.forEach(function (q) { draw(q[0], q[1], q[2]); });
      gl.depthMask(true); gl.disable(gl.BLEND);
    }
    gl.uniform3f(U.uLight, LIGHT[0], LIGHT[1], LIGHT[2]);
  }
  // (at, n: only a part of the model: from this corner on, so many)
  function triangles(m, at, n) {
    if (n === 0) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, m.buf);
    gl.vertexAttribPointer(A.aPos, 3, gl.FLOAT, false, 44, 0);
    gl.vertexAttribPointer(A.aNor, 3, gl.FLOAT, false, 44, 12);
    gl.vertexAttribPointer(A.aCol, 3, gl.FLOAT, false, 44, 24);
    gl.vertexAttribPointer(A.aUv, 2, gl.FLOAT, false, 44, 36);
    if (!m.list) { gl.drawArrays(gl.TRIANGLES, at || 0, n || m.count); return; }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.list); gl.drawElements(gl.TRIANGLES, n || m.count, m.kind, (at || 0) * (m.kind === gl.UNSIGNED_INT ? 4 : 2));
  }
  // nor: the matrix for which way things face, if it isn't the model's own (a flattened door keeps its shading)
  var NM = new Float32Array(9);
  function draw(m, model, opts, nor) {
    opts = opts || {};
    gl.uniformMatrix4fv(U.uM, false, model || IDENT);
    nor = nor || model || IDENT;
    for (var i = 0; i < 9; i++) NM[i] = nor[(i / 3 | 0) * 4 + i % 3];
    gl.uniformMatrix3fv(U.uN, false, NM);
    gl.uniform1f(U.uUseTex, opts.tex ? 1 : 0);
    gl.uniform1f(U.uBake, opts.bake || 0);
    gl.uniform1f(U.uTexA, opts.texAlpha ? 1 : 0);
    gl.uniform1f(U.uDetailK, opts.detail || 0);
    gl.uniform1f(U.uPave, opts.pave || 0);
    if (opts.tex) gl.bindTexture(gl.TEXTURE_2D, opts.tex);
    gl.uniform1f(U.uLit, opts.unlit ? 0 : 1);
    gl.uniform1f(U.uGloss, opts.gloss || 0);
    var t = opts.tint || [1, 1, 1, 1];
    gl.uniform4f(U.uTint, t[0], t[1], t[2], t[3]);
    gl.uniform1f(U.uFogK, opts.noFog ? 0 : 1);
    if (opts.fogDist) gl.uniform1f(U.uFogDist, opts.fogDist);
    triangles(m, opts.at, opts.n);
    if (opts.fogDist) gl.uniform1f(U.uFogDist, FOG_DIST);
  }

  // Colors laid on the ground (film.js): quad: [x, y, length, width, which way it runs in degrees], fan: [x, y, radius, the way its middle points], 30 degrees to each side
  function paintGround(list) {
    list.forEach(function (p) {
      var q = p.quad || p.fan, a = (p.quad ? q[4] : q[3]) * D2R, l = q[2], w = p.quad ? q[3] : l, c = Math.cos(a), s = Math.sin(a);
      draw(p.quad ? M.unitQuad : M.unitFan, new Float32Array([c * l, 0, s * l, 0, 0, 1, 0, 0, -s * w, 0, c * w, 0, q[0], 0, q[1], 1]), { unlit: true, noFog: true, tint: p.tint });
    });
  }
  // The runway, for film.js: where you line up, which way you take off, how much runway there is ahead of you and behind you, and the side the pattern is on
  function strip() {
    if (!st || !st.ride) return null;
    var p = rideAt(st.ride.marks.lined), d = Math.cos(p.hdg * D2R) >= 0 ? 1 : -1; return { x: p.x, dir: d, end: HALF - d * p.x, begin: HALF + d * p.x, side: d };
  }
  // Where a place in the world (x, up, y) is in the window: [x, y in pixels], or null behind you
  function project(p) {
    var V = st && st.VP; if (!V) return null; var w = V[3] * p[0] + V[7] * p[1] + V[11] * p[2] + V[15]; if (w < 1) return null;
    return [((V[0] * p[0] + V[4] * p[1] + V[8] * p[2] + V[12]) / w * 0.5 + 0.5) * st.cssW, (0.5 - (V[1] * p[0] + V[5] * p[1] + V[9] * p[2] + V[13]) / w * 0.5) * st.cssH, w];
  }

  function drawTrees(VP, eye) {
    gl.useProgram(treeProg);
    gl.uniformMatrix4fv(TU.uVP, false, VP); gl.uniform3f(TU.uCam, eye[0], eye[1], eye[2]);
    gl.uniform1f(TU.uFogDist, FOG_DIST); gl.uniform3fv(TU.uFog, FOG); gl.uniform1i(TU.uTex, 0);
    gl.bindTexture(gl.TEXTURE_2D, T.trees);
    triangles(M.trees);
    gl.useProgram(prog);
  }

  /* ---------------- the scene ---------------- */

  var el = null, canvas, labelsEl, markEl, hintEl, resetBtn, fullBtn, FREE = null, DRAG_HINT = "Drag to look around · pinch or scroll to zoom";
  var st = null;
  var raf = 0, lastT = 0;

  function setup() {
    el = document.getElementById("scene");
    if (!el) return false;
    el.innerHTML = '<div class="scene-box"><canvas class="scene-canvas" aria-hidden="true"></canvas>' +
      '<svg class="scene-mark" aria-hidden="true"><path class="mk-glow"/><path class="mk-area"/><path class="mk-line"/><text/><text/></svg>' +
      '<div class="scene-labels" aria-hidden="true"></div>' +
      '<div class="scene-hint" aria-hidden="true">Drag to look around · pinch or scroll to zoom</div>' +
      '<button class="scene-reset" type="button" hidden>↺ Reset<span> view</span></button>' +
      '<div class="scene-btns"><button class="scene-full-btn" type="button" aria-label="Full screen">⛶ Full screen</button></div></div>';
    canvas = el.querySelector("canvas");
    labelsEl = el.querySelector(".scene-labels");
    markEl = el.querySelector(".scene-mark");
    hintEl = el.querySelector(".scene-hint");
    resetBtn = el.querySelector(".scene-reset");
    resetBtn.addEventListener("click", resetView);
    fullBtn = el.querySelector(".scene-full-btn");
    fullBtn.addEventListener("click", function () { fullScreen(!document.body.classList.contains("scene-full")); });
    // Leaving the browser's own full screen (Esc, or the back gesture) leaves ours too.
    document.addEventListener("fullscreenchange", function () {
      if (!document.fullscreenElement && document.body.classList.contains("scene-full")) fullScreen(false);
    });
    if (window.ChairFlyingFree) {                 // the free camera's button and thumb pad (freecam.js)
      FREE = window.ChairFlyingFree.make({ host: el.querySelector(".scene-box"), moved: fly, other: others, turned: function (on) { if (on) { if (hintEl.textContent === DRAG_HINT) hintEl.classList.remove("on"); } else if (freeOn() && st.free) resetView(); } });
      FREE.btn.hidden = true; el.querySelector(".scene-btns").appendChild(FREE.btn);
    }
    lookControls();
    attempt(function () { if (!initGL(canvas)) glFailed = true; });
    window.addEventListener("resize", function () { if (st && !el.hidden) { measure(); kick(); } });
    canvas.addEventListener("webglcontextlost", function (e) { e.preventDefault(); });
    canvas.addEventListener("webglcontextrestored", function () {      // everything on the graphics card is gone: build it again
      var tail = T.regTail; glFailed = false; ask();
      attempt(function () { if (!initGL(canvas)) glFailed = true; });
      if (st && !waiting) whenReady(function () { if (!glFailed) { setTail(tail); st.cardHdg = undefined; st.scrFor = null; kick(); } }); else work();
    });
    return true;
  }
  function attempt(fn) { try { fn(); } catch (e) { glFailed = true; if (window.console) console.warn("Map: 3D view not available", e); } }

  /* ----- Getting ready ahead of time -----
     Opening the view takes: the models worked out (seconds: the helper does that in the background, from when the start page is up), then the
     pictures painted and everything put on the graphics card (LEFT, piece by piece). Whoever opens the view calls whenReady first. */

  // The helper is this same code, run a second time without a page (a worker). What it works out is kept on the device, so it takes no time
  // from the second start on, until the code changes (key: a fingerprint of the code).
  // helped: what it handed over; waiting: what to do once the view can open; how: how far it is (0 to 1); given up: it failed once
  var helped = null, worker = null, built = false, givenUp = false, asleep = 0, waiting = null, how = 0, busy = false, signEl = null;
  function ask() {
    if (worker || helped || givenUp || !window.Worker || !window.WebGLRenderingContext) return;
    try {
      var code = "var window = self;" + [window.ChairFlyingAvionics.code, P3.code, scene].map(function (f) { return "\n(" + f + ")();"; }).join(""), key = 0, i, url;
      for (i = 0; i < code.length; i++) key = Math.imul(key, 31) + code.charCodeAt(i) | 0;
      url = URL.createObjectURL(new Blob([code], { type: "text/javascript" })); how = 0;
      worker = new Worker(url);
      worker.onmessage = function (e) {
        URL.revokeObjectURL(url); alarm();
        if (e.data.k) { helped = built ? null : e.data.k; worker = null; clearTimeout(asleep); work(); } else { how = e.data.x; sign(); }
      };
      worker.onerror = function (e) { e.preventDefault(); alone(); };
      worker.postMessage(key + "." + code.length); alarm();
    } catch (x) { alone(); }
  }
  function alarm() { clearTimeout(asleep); asleep = setTimeout(alone, 60000); }      // (nothing heard for that long: it's given up, as on a phone that ran out of memory)
  function alone() { clearTimeout(asleep); if (worker) worker.terminate(); worker = null; givenUp = true; work(); }      // the models are worked out right here instead

  // One piece after the other: quickly if someone's waiting for the view, or with a rest in between on the start page
  function work() {
    if (busy) return;
    if (!LEFT.length || glFailed) { var go = waiting; waiting = null; if (go) { go(); sign(); } return; }
    var alone1 = LEFT.length === 1 && !helped;     // only the models are left: the helper calls again when it's done, and without one the page has to stand still for them
    if (alone1 && (worker || !waiting)) return;
    busy = true;
    setTimeout(function () { busy = false; attempt(function () { if (LEFT.length) LEFT.shift()(); }); sign(); work(); }, alone1 ? 600 : waiting ? 0 : 150);
  }
  // On the start page: get going
  function prepare() { if (el || setup()) work(); }
  // Calls go() once the view can open (only the newest go: a second tap doesn't start it twice). Until then a sign says that the airplane is being made ready
  function whenReady(go) {
    if ((!el && !setup()) || glFailed || !LEFT.length) { go(); return; }
    ask(); waiting = go; sign(); work();
  }
  function sign() {
    if (!waiting) { if (signEl) signEl.remove(); signEl = null; return; }
    if (!signEl) {
      signEl = document.createElement("div"); signEl.className = "scene-wait"; signEl.setAttribute("role", "status");
      signEl.innerHTML = "<div><b>Getting the airplane ready</b><span><i></i></span><small></small></div>"; document.body.appendChild(signEl);
    }
    if (how) signEl.querySelector("small").textContent = "The first time takes a little longer";      // (not said when it only has to be read back)
    signEl.querySelector("i").style.width = Math.round(70 * (helped ? 1 : how) + 30 * (1 - LEFT.length / LEFT.all)) + "%";
  }

  // The helper's own part: hand over what's kept from last time, or work it out, keep it and hand it over. Then it's gone
  function helper(key) {
    var DB = null, on = false, late = setTimeout(function () { go(null); }, 1500);      // (some phones' storage never answers)
    function give(K) {
      var L = []; (function dig(o) { if (!o || typeof o !== "object") return; if (o.buffer) L.push(o.buffer); else Object.keys(o).forEach(function (k) { dig(o[k]); }); })(K);
      self.postMessage({ k: K }, L);
    }
    function end() { setTimeout(function () { self.close(); }, 1500); }      // (not at once: some browsers would lose what it said last)
    function go(K) {
      if (on) return; on = true; clearTimeout(late);
      if (K) { give(K); end(); return; }
      TOLD = function (x) { self.postMessage({ x: x }); }; K = build();
      try {
        var tx = DB.transaction("models", "readwrite"), q = tx.objectStore("models"); q.clear(); q.put(K, key);      // (that's a copy: K can go)
        tx.oncomplete = tx.onerror = tx.onabort = end;
      } catch (x) { DB = null; }
      give(K); if (!DB) end();
    }
    try {
      var o = self.indexedDB.open("chair-flying", 1);
      o.onupgradeneeded = function () { o.result.createObjectStore("models"); };
      o.onerror = function () { go(null); };
      o.onsuccess = function () {
        DB = o.result; var q = DB.transaction("models").objectStore("models").get(key);
        q.onsuccess = function () { go(q.result); }; q.onerror = function () { go(null); };
      };
    } catch (x) { go(null); }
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

  // The cockpit trainer's taxi: a line of its own, along which cockpit.js moves the airplane by
  // the foot (its throttle and brakes set the speed). ride() starts it and returns how far along
  // each point is, and the turns on the way (s, which way, onto what). r.first, r.then: the clearance (taxiOut). rideTo(o) sets s (feet along), erpm, flaps, lights, and the view: "pilot" (out
  // of the windshield, inside o.clear on the screen, turned o.look degrees) or "chase".
  function ride(r) {
    if (!st || !el || el.hidden) return null;
    var P = taxiOut(runwaySetup(r, 0), r.first, r.then), R = buildRoute(P, runwaySetup(r, 0)), marks = {}, turns = [], from = seat();
    P.forEach(function (p) {
      if (!p.n) return;
      var s = R.samples[R.named[p.n]].s;
      if (p.to) turns.push({ s: s, to: p.to, way: angDiff(atS(R.samples, s - 60).hdg, atS(R.samples, s + 60).hdg) > 0 ? "right" : "left" }); else marks[p.n] = s;
    });
    for (marks.call = 0; atS(R.samples, marks.call + 1).y < SEEN_Y;) marks.call++;
    st.queue = []; st.anim = null; st.ref = null; st.cam = null; st.tour = null;
    st.walkCam = st.walkWant = st.walkName = null; st.free = false; st.fly = null; st.zoom = st.zoomWant = 1; resetBtn.hidden = true; noFree();
    st.ride = { S: R.samples, s: 0, marks: marks, view: "pilot", lights: false, stop: 0, cab: from || { eye: [0.4, 1.1, -0.3], yaw: 0.1, pit: -0.5, tv: 0.6 } };
    if (!from) st.att = null;
    st.rpm = st.pwrWant = 0;
    kick();
    return { marks: marks, turns: turns, from: from };
  }
  // Where the walk-around's camera is, as eyes in the airplane's own feet (so the trainer can carry on from there)
  function seat() {
    var w = st && st.walkCam; if (!w) return null;
    var e = [Math.cos(w.ang * D2R) * w.dist, w.up - GEAR, Math.sin(w.ang * D2R) * w.dist], a = vsub(w.aim, e);
    return { eye: e, yaw: Math.atan2(a[2], a[0]), pit: Math.atan2(a[1], Math.hypot(a[0], a[2])), tv: Math.tan(viewFovy() / 2) / st.zoom };
  }
  function rideAt(s) {
    var S = st.ride.S, end = S[S.length - 1].s;
    return atS(S, clamp(s, 0.01, end - 0.01));
  }
  // o: s (feet along), av (avionics.js's state: the panel shows it), cab (your eyes: eye, yaw, pit, tv = half the
  // view's height as a tangent), clear (the part of the window they fill), view, calm (nothing's moving: draw less often), stop (feet along where you should stop: the lit line ends there).
  function rideTo(o) {
    var R = st && st.ride, A = o.av;
    if (!R || !el || el.hidden) return null;
    if (o.view && o.view !== R.view) { R.view = o.view; if (o.view === "chase") measure(); st.cam = null; }
    R.s = o.s; R.av = A; R.cab = o.cab || R.cab; R.lights = A.power && A.rock.nav; R.calm = o.calm; R.stop = o.stop || 0;
    var e = A.eng.rpm; st.rpm = st.pwrWant = e < 60 ? 0 : e < 1300 ? e / 1300 * 0.15 : 0.2 + 0.8 * (e - 1400) / 4100;
    st.flapWant = FLAP_DEG[A.flaps || 0];
    // (a film: the takeoff briefing's. It shows the airplane somewhere else for a while, from outside: film.js)
    if (!o.film !== !R.film) { st.att = null; st.lastDraw = 0; }
    R.film = o.film || null; if (R.film) { R.calm = false; st.rpm = st.pwrWant = R.film.rpm; st.flapWant = FLAP_DEG[R.film.flap]; }
    if (o.clear && R.view === "pilot") { if (st.clear !== o.clear) st.lastDraw = 0; st.clear = o.clear; st.aspect = o.clear.w / o.clear.h; }
    // (from the seat it's drawn right now, not some frames later: cockpit.js puts its yellow light on this very picture, or the light would shake while the camera moves)
    if (R.view === "pilot" && !glFailed && !LEFT.length) { if (raf) cancelAnimationFrame(raf); frame(o.now || performance.now()); }
    else kick();
    return rideAt(o.s);
  }

  // One of the walk-around's close-ups, for the trainer: where your eyes are and what they're on (feet, in the airplane), its light and its name
  function spotAt(name) {
    var w = WALK[name], a = w && w.ang * D2R;
    return w ? { eye: [Math.cos(a) * w.dist, w.up - GEAR, Math.sin(a) * w.dist], at: w.aim, mark: w.mark && w.mark.filter(function (m) { return !m.word; }).map(markNow), tag: liveTag(w.tag) ? liveTag(w.tag)() : w.tag, demo: w.demo } : null;
  }
  // A mark that sits on a moving part (on: its name in LEV), where that is now
  function markNow(m) {
    if (m.notch) return { at: flapMark(Math.round(eased(panelState(), "flaps", 0)), m.notch), r: 0.05 };      // round the flap setting the lever is at
    if (!m.on) return m;
    var k = /^part/.test(m.on) ? partMat(M.moving[+m.on.slice(4)]) : levMat(m.on, panelState()), o = {}, f = function (p) { return [0, 1, 2].map(function (i) { return k[i] * p[0] + k[4 + i] * p[1] + k[8 + i] * p[2] + k[12 + i]; }); };
    if (m.at) { o.at = f(m.at); o.r = m.r; } else o[m.poly ? "poly" : "line"] = (m.poly || m.line).map(function (p, i, a) { return m.half && i < a.length / 2 ? p : f(p); });      // (half: only its second half sits on it)
    return o;
  }
  // What there is to look at outside, for the trainer's lights: the same kind of shapes (see closeSpots), in the airplane's feet
  var SHOWS = 34;                                   // how far ahead of you the ground shows over the nose, feet
  function sight(k) {
    var R = st && st.ride; if (!R) return null;
    var p = st.pos, h = (st.att ? st.att.hdg : p.hdg) * D2R, c = Math.cos(h), s = Math.sin(h), o = [], d, q;
    function at(x, z, up) { return [(x - p.x) * c + (z - p.y) * s, (up || 0) - GEAR - p.alt, (z - p.y) * c - (x - p.x) * s]; }
    if (k === "prop") {                                                             // the propeller's circle, over the nose
      for (d = 24; d <= 156; d += 6) o.push([PROP_HUB[0], NOSE.y + 2.85 * Math.sin(d * D2R), 2.85 * Math.cos(d * D2R)]);
      return [{ poly: o }];
    }
    if (k === "line") {                                                            // the yellow line you follow
      var end = Math.min(R.s + 230, (R.stop ? R.stop + SHOWS : 1e9), R.S[R.S.length - 1].s);
      for (d = R.s + 24; d < end + 5; d += 5) { q = rideAt(Math.min(d, end)); o.push(at(q.x, q.y)); }
      return o.length > 1 ? [{ line: o }] : null;
    }
    if (k === "stop") {                                                            // ... and where to stop: a bar across it, just ahead of the nose when you're there
      if (!R.stop || R.stop - R.s > 420 || R.s > R.stop + 6) return null;
      q = rideAt(R.stop + SHOWS); d = q.hdg * D2R;
      return [{ poly: [[-5, -20], [5, -20], [5, 20], [-5, 20]].map(function (e) { return at(q.x + e[0] * Math.cos(d) - e[1] * Math.sin(d), q.y + e[0] * Math.sin(d) + e[1] * Math.cos(d)); }) }];
    }
    if (k === "hold") {                                                            // the hold short line, once it's in sight
      q = rideAt(R.marks.hold); if (R.marks.hold - R.s > 420 || R.s > R.marks.hold + 20) return null;
      return [{ poly: [[-36, -6], [36, -6], [36, 6], [-36, 6]].map(function (e) { return at(q.x + e[0], HOLD_Y + e[1]); }) }];
    }
    var L = rideAt(R.marks.lined), f = Math.cos(L.hdg * D2R) >= 0 ? 1 : -1;
    if (k === "final") return [{ at: at(-f * (HALF + 5200), 0, 330), r: 210 }];          // where an airplane on final would be
    if (k === "ahead") return [{ poly: [[130, -62], [130, 62], [900, 300], [900, -300]].map(function (e) { return [e[0], -GEAR, e[1]]; }) }];   // the ground straight ahead
    return null;
  }

  // Where you take hold of a lever now (feet, in the airplane), and how big that is
  var TRIM_ENDS = { "trim-dn": [1.638, -1.168, -0.03], "trim-up": [1.562, -1.168, -0.03] };       // the trim switch's front and back half, each with its picture
  function lever(k, A) {
    var q = TRIM_ENDS[k], L = q ? { knob: q, r: 0.039 } : LEV[k], m = levMat(q ? "trim" : k, A), p = L.knob;
    return { p: [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]], r: L.r };
  }

  // Paint your airplane's tail number on the boom, and on the panel.
  function setTail(tail) {
    tail = String(tail || "");
    if (!gl || !T.reg || T.regTail === tail) return;
    gl.bindTexture(gl.TEXTURE_2D, T.reg);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, regCanvas(tail));
    gl.generateMipmap(gl.TEXTURE_2D);
    T.regTail = tail;                                          // (the panel has its number on it too: dressPanel)
  }

  function start(opts) {
    if (!el && !setup()) return;
    while (LEFT.length && !glFailed) attempt(LEFT.shift());          // (nobody called whenReady: all of it now)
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
                    S: { handle: 1, open: 0, want: { handle: 1, open: 0 } }, E: { handle: 1, open: 0, want: { handle: 1, open: 0 } },
                    M: { handle: 1, open: 0, want: { handle: 1, open: 0 } }, K: { handle: 1, open: 0, want: { handle: 1, open: 0 } },
                    H: { handle: 1, open: 0, want: { handle: 1, open: 0 } },                  // a door hinge's pin slid out
                    G: { handle: 0, open: 0, want: { handle: 0, open: 0 } },                  // the fuel sampler: handle = there at all, open = how far it is with its work (samplerAt)
                    V: { handle: 1, open: 0, want: { handle: 1, open: 0 } }, Z: { handle: 1, open: 0, want: { handle: 1, open: 0 } },
                    X: { handle: 1, open: 0, want: { handle: 1, open: 0 } }, Y: { handle: 1, open: 0, want: { handle: 1, open: 0 } }, T: { handle: 1, open: 0, want: { handle: 1, open: 0 } } },
           ped: { pull: 0, slide: 0, t: 0 }, stick: { roll: 0, pitch: 0, t: 0 } };   // M: the master on, K: the parachute pin out, V: the fuel valve open, Z: the seats out of the way, X Y T: the right and left chocks and ropes and the tail's rope gone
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
    resetBtn.hidden = true; noFree();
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

  // Looking around in the walk-around: drag on the view to go round the part you're looking at (in
  // the cockpit, to turn your head; from further away, to walk round the airplane), pinch or scroll
  // to zoom. "Reset view" plays the step's look again; the next step takes the camera back too.
  var D2R = Math.PI / 180;
  function freeOn() { return !!(st && st.walkCam && st.walkWant && el && !el.hidden); }
  function seated(w) { return !!inBody(eyeOf(w)); }          // is this spot in the cabin (or in the nose, or behind the seats)?
  function partDist(w) { return vlen(vsub(eyeOf(w), w.aim)); }
  // Right back from a part, still looking at it: the first way out that doesn't lead through the airplane (from under the belly: low, to the side)
  function rightBack(w) {
    var s = eyeOf(w)[2] < 0 ? -1 : 1, first = null, i, q, A = [w.ang, 90 * s, 55 * s, 125 * s, -90 * s];
    for (i = 0; i < A.length * 2; i++) {
      q = { ang: A[i >> 1], dist: Math.max(9, w.dist + 4), up: i % 2 ? w.up : Math.max(4.6, w.up), aim: w.aim, home: w.home, near: w.near, part: true };
      first = first || q; if (wayClear(w, q)) return q;
    }
    return first;
  }
  function freeSpot() {                       // the spot being steered: a copy of the step's
    var w = st.walkWant;
    if (!st.free) {
      st.free = true;
      st.tour = null;
      st.walkWant = w = { ang: w.ang, dist: w.dist, up: w.up, aim: w.aim.slice() };
      w.home = w.aim; w.near = partDist(w); w.part = w.near < 7 || !!(st.mark || (st.next && st.next.mark));      // (part: outside, at some part of the airplane, not the whole of it)
      resetBtn.hidden = false;
      hintEl.classList.remove("on");
    }
    return w;
  }
  // (while the camera is on its way it takes no notice of your fingers: it isn't stopped halfway, and a tour goes on)
  function there() { return vlen(vsub(eyeOf(st.walkCam), eyeOf(st.walkWant))) < 0.6; }
  function orbit(dx, dy) {
    if (!there()) return;
    var w = freeSpot(), wc = st.walkCam;
    if (seated(w) || (w.part && st.zoomWant > 1.001)) {     // in the cockpit: look around from your seat (and what's magnified moves over)
      turnHead(w, -dx * 0.006 / st.zoom, dy * 0.006 / st.zoom);      // (finer when zoomed in)
    } else if (w.part && partDist(w) < 7) swingRound(w, dx * 0.4, dy * 0.3);      // at a part: round that part
    else {                                    // outside: walk round it, and up or down
      w.part = false;
      w.ang -= dx * 0.4; w.up = clamp(w.up + dy * 0.05, 1, 20);
      liftOver(w);
      wc.ang = w.ang; wc.up = w.up;
      w.aim = [-1.5, 0.3, 0];                 // (the view eases round to the airplane's middle)
    }
    kick();
  }
  // The free camera (freecam.js): while its button is on, the first key, drag or push on the pad takes the camera from the step, wherever
  // it is just then. st.fly is where it is and which way it looks; the step's camera is kept in the same place, so the picture, the light
  // and the names go on as ever. The next step and Reset view take the camera back (the button stays on: move again and it's yours again)
  function noFree() { if (FREE) { FREE.set(false); FREE.btn.hidden = true; } }
  function fly() {
    if (!FREE || !FREE.on || !freeOn()) return null;
    if (!st.fly) { if (st.next) nameIt(); var q = seat(); freeSpot(); st.fly = { eye: q.eye, yaw: q.yaw, pit: q.pit }; st.zoomWant = 1; setFly(); }
    kick();
    return st.fly;
  }
  function setFly() {
    var p = st.fly, e = p.eye, c = Math.cos(p.pit), w = { aim: [e[0] + 3 * Math.cos(p.yaw) * c, e[1] + 3 * Math.sin(p.pit), e[2] + 3 * Math.sin(p.yaw) * c], near: 3, part: false }, wc = st.walkCam;
    poleAt(w, e); st.walkWant = w; wc.ang = w.ang; wc.dist = w.dist; wc.up = w.up; wc.aim = w.aim.slice();
  }
  // How far a place in the airplane's own axes is from the nearest building, parked airplane, sign or fence, in feet, roughly: the free
  // camera goes slowly near those too. As boxes: back, front, bottom, top, left, right; where their middle is and which way they point
  var NEARBY = null;
  function others(e) {
    var M = st && st.me, m = 1e9, p, add; if (!M) return m;
    p = [0, 1, 2].map(function (i) { return M[i] * e[0] + M[4 + i] * e[1] + M[8 + i] * e[2] + M[12 + i]; });
    if (!NEARBY) {
      NEARBY = []; add = function (q, x, z, hdg) { NEARBY.push(q.concat(x, z, Math.cos(hdg * D2R), Math.sin(hdg * D2R))); };
      BUILDINGS.forEach(function (r) {
        var a = Math.abs(r[2] - r[0]) / 2, c = Math.abs(r[3] - r[1]) / 2, x = (r[0] + r[2]) / 2, z = (r[1] + r[3]) / 2;
        if (r[6] === "w") { add([-17, 17, 0, 12, -17, 17], x, z, 0); add([-16, 16, r[4] - 19, r[4], -16, 16], x, z, 0); add([-9, 9, 0, r[4], -9, 9], x, z, 0); }
        else add([-a, a, 0, r[4] + (isHangar(r) ? Math.min(14, 0.16 * Math.min(a, c)) : 3), -c, c], x, z, 0);
      });
      PARKED.forEach(function (q) { [[-12, 7.6, 1.6, 6.2, -1.7, 1.7], [-3, 3, 5.8, 7.2, -18.2, 18.2], [-12.6, -8.5, 4, 10, -5.6, 5.6], [-1, 6, 0, 2, -4.2, 4.2]].forEach(function (k) { add(k, q[0], q[1], q[2]); }); });
      signLayout().forEach(function (L) { add([-0.4, 0.4, 0, SIGN_Y + SIGN_H + 0.3, -L.w / 2 - 0.3, L.w / 2 + 0.3], L.x, L.z, L.n[0] ? 0 : 90); });
      FENCES.forEach(function (Q) { for (var i = 1; i < Q.length; i++) { var a = Q[i - 1], c = Q[i], w = Math.hypot(c[0] - a[0], c[1] - a[1]) / 2; add([-w, w, 0, FENCE_H, -0.1, 0.1], (a[0] + c[0]) / 2, (a[1] + c[1]) / 2, Math.atan2(c[1] - a[1], c[0] - a[0]) / D2R); } });
    }
    NEARBY.forEach(function (b) {
      var dx = p[0] - b[6], dz = p[2] - b[7], x = dx * b[8] + dz * b[9], z = dz * b[8] - dx * b[9];
      m = Math.min(m, Math.hypot(Math.max(b[0] - x, 0, x - b[1]), Math.max(b[2] - p[1], 0, p[1] - b[3]), Math.max(b[4] - z, 0, z - b[5])));
    });
    return m;
  }
  // How near something may be to the free camera and still be drawn, in feet: as far as nothing's there. (Things that lie on each other, like
  // a window on its wall, flicker far away if that's needlessly near)
  function nearFrom(e) {
    var G = window.ChairFlyingFree.gap(e), up = e[1] + GEAR;
    return G < 3 || up < 0.7 ? 0.1 : clamp(Math.min(G / 40, others(e) / 40, 0.4 * up), 0.25, 5);
  }
  // The picture as it is right now, as eyes in the airplane's own feet (see seat), for one that fills `clr` of the window: the trainer's free
  // camera sets off from the view from behind
  function shownFrom(clr) {
    var q = st && st.shown, M = st && st.me; if (!q || !M) return null;
    function own(v) { var d = [v[0] - M[12], v[1] - M[13], v[2] - M[14]]; return [0, 1, 2].map(function (i) { return M[4 * i] * d[0] + M[4 * i + 1] * d[1] + M[4 * i + 2] * d[2]; }); }
    var e = own(q.eye), a = vsub(own(q.look), e), cl = q.clear, k = 2 * q.tan / cl.h, ox = (clr.x + clr.w / 2 - cl.x - cl.w / 2) * k, oy = (clr.y + clr.h / 2 - cl.y - cl.h / 2) * k;
    return { eye: e, yaw: Math.atan2(a[2], a[0]) + Math.atan(ox), pit: Math.atan2(a[1], Math.hypot(a[0], a[2])) - Math.atan(oy), tv: q.tan * clr.h / cl.h };
  }
  // Where a spot on the picture is from the middle of it, right and up, as tangents
  function offMiddle(px, py) { var cl = st.clear, t = Math.tan(viewFovy() / 2) / st.zoom; return [((px - cl.x) / cl.w * 2 - 1) * t * st.aspect, (1 - (py - cl.y) / cl.h * 2) * t]; }
  function poleAt(w, e) { w.ang = Math.atan2(e[2], e[0]) / D2R; w.dist = Math.hypot(e[0], e[2]); w.up = e[1] + GEAR; }
  // Is a camera at this point in the airplane, in a wing or in the ground (or touching)?
  function blockedAt(e) { return e[1] + GEAR < 0.35 || inWing(e) || atPart(e) || touches(e); }
  function touches(e, r) { r = r || 0.2; return [[0, 0, 0], [r, 0, 0], [-r, 0, 0], [0, r, 0], [0, -r, 0], [0, 0, r], [0, 0, -r]].some(function (o) { return inBody([e[0] + o[0], e[1] + o[1], e[2] + o[2]]); }); }
  function liftOver(w) { for (var i = 0; i < 60 && blockedAt(eyeOf(w)); i++) w.up += 0.1; }      // over the tail, the nose and the wings, not through them
  // Swing the camera round the part it's looking at (degrees to the side, and up), as far as the airplane and the ground leave room
  function swingRound(w, side, up) {
    var n = Math.ceil(Math.max(Math.abs(side), Math.abs(up)) / 3), was = blockedAt(eyeOf(w)), i;
    function bit(s, u) {
      if (!s && !u) return false;
      var o = vsub(eyeOf(w), w.aim), r = vlen(o), a = Math.atan2(o[2], o[0]) - s * D2R, b = clamp(Math.asin(clamp(o[1] / r, -1, 1)) + u * D2R, -1.45, 1.45),
        e = [w.aim[0] + r * Math.cos(b) * Math.cos(a), w.aim[1] + r * Math.sin(b), w.aim[2] + r * Math.cos(b) * Math.sin(a)];
      if (was ? inBody(e) || e[1] + GEAR < 0.2 : blockedAt(e)) return false;
      poleAt(w, e); return true;
    }
    for (i = 0; i < n; i++) if (!bit(side / n, up / n) && !bit(side / n, 0) && !bit(0, up / n)) break;
    st.walkCam.ang = w.ang; st.walkCam.dist = w.dist; st.walkCam.up = w.up;
  }
  // Turn your head in the cockpit: yaw to the right and pitch up, in radians.
  function turnHead(w, dyaw, dpit) {
    var e = eyeOf(w), a = vsub(w.aim, e), L = vlen(a), yaw = Math.atan2(a[2], a[0]) + dyaw, p = Math.atan2(a[1], Math.hypot(a[0], a[2])),
      pit = clamp(p + dpit, Math.min(p, -1.3), Math.max(p, 1.1));
    w.aim = [e[0] + Math.cos(yaw) * Math.cos(pit) * L, e[1] + Math.sin(pit) * L, e[2] + Math.sin(yaw) * Math.cos(pit) * L];
    st.walkCam.aim = w.aim.slice();
  }
  // Zooming in at a part, or in the cabin, magnifies what's under your pointer or fingers (px, py on the canvas), up to
  // SEAT_ZOOM times. Zooming out makes it small again, and then you step back from the part; from the cabin, zoom all the way
  // out and a bit more to step outside. Looking at the whole airplane you walk nearer or further away (slower as you get
  // close); keep zooming in past the closest spot and you glide in through the canopy to sit between the seats.
  var ZOOM_MIN = 3.2, SEAT_ZOOM = 10, zoomPush = 0;
  function zoomBy(f, px, py) {
    if (!there()) return;
    var w = freeSpot(), wc = st.walkCam, lf = Math.log(f), inn = seated(w), r = partDist(w);
    if (inn || w.part) {
      if (st.zoom > 1.001 || (lf < 0 && (inn || r < w.near * 1.01))) {
        var z0 = st.zoom, z1 = lf > 0 && z0 / f < 1.01 ? 1 : clamp(z0 / f, 1, SEAT_ZOOM), tn = Math.tan(viewFovy() / 2);
        if (px !== undefined) {                  // keep the spot under the pointer where it is
          var cl = st.clear, nx = ((px - cl.x) / cl.w * 2 - 1) * tn * st.aspect, ny = (1 - (py - cl.y) / cl.h * 2) * tn,
            la = vsub(w.aim, eyeOf(w)), fl = Math.max(0.3, Math.hypot(la[0], la[2]) / r);
          turnHead(w, (Math.atan(nx / z0) - Math.atan(nx / z1)) / fl, Math.atan(ny / z0) - Math.atan(ny / z1));
        }
        st.zoom = st.zoomWant = z1; if (z1 === 1 && !inn && w.home) w.aim = w.home.slice();      // (at its own size again: back to the part)
        zoomPush = -0.2;                      // (so you don't shoot straight out of the cabin)
        kick();
        return;
      }
      if (!inn) {                             // step back from the part, or up to it again
        var e = vlerp(w.aim, eyeOf(w), clamp(r * f, w.near, 40) / r);
        e[1] = Math.max(e[1], 1 - GEAR);
        if (blockedAt(e)) st.walkWant = rightBack(w);      // (no room there)
        else { poleAt(w, e); wc.ang = w.ang; wc.dist = w.dist; wc.up = w.up; }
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
    if (lf < 0 && (d < ZOOM_MIN || touches(eyeOf({ ang: w.ang, dist: d, up: w.up })))) {
      zoomPush -= lf;
      d = w.dist;
      if (zoomPush > 0.12) {                  // pushed on in: into the cabin, between the seats
        zoomPush = 0;
        var c = WALK.cockpit;
        st.walkWant = { ang: c.ang, dist: c.dist, up: c.up, aim: c.aim.slice() };
        kick();
        return;
      }
    } else zoomPush = 0;
    w.dist = lf < 0 ? d : clamp(d, ZOOM_MIN, 70); liftOver(w);
    wc.dist = w.dist; wc.up = w.up;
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
  // Back to the step's own spot, with its name and light, and the rest of its tour from the stop where you took over
  function resetView() {
    if (st && st.walkName) walk(st.asked, true);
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
      var ids = Object.keys(pts), fp = fly(), fk = fp && 2 * Math.tan(viewFovy() / 2) / st.zoom / st.clear.h;
      if (fp && ids.length < 2) FREE.drag(fp, e.clientX - p.x, e.clientY - p.y, fk);
      else if (ids.length >= 2) {                  // two fingers: pinch to zoom
        var o = pts[ids[0] == e.pointerId ? ids[1] : ids[0]],
          d0 = Math.sqrt(Math.pow(p.x - o.x, 2) + Math.pow(p.y - o.y, 2)),
          d1 = Math.sqrt(Math.pow(e.clientX - o.x, 2) + Math.pow(e.clientY - o.y, 2));
        if (d0 > 10 && d1 > 10) {
          var cr = canvas.getBoundingClientRect();
          var mx = (e.clientX + o.x) / 2 - cr.left, my = (e.clientY + o.y) / 2 - cr.top;
          if (fp) FREE.pinch(fp, d1 / d0, (e.clientX - p.x) / 2, (e.clientY - p.y) / 2, fk, offMiddle(mx, my)); else zoomBy(d0 / d1, mx, my);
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
      var cr = canvas.getBoundingClientRect(), fp = fly();
      if (fp) FREE.wheel(fp, e, offMiddle(e.clientX - cr.left, e.clientY - cr.top)); else zoomBy(Math.exp(e.deltaY * 0.0015), e.clientX - cr.left, e.clientY - cr.top);
    }, { passive: false });
    // Arrow keys: left/right walk round (in the cockpit, turn your head), up/down step closer
    // or further back (into and out of the cockpit, as zooming does). Hold Shift with up/down
    // to look higher or lower instead.
    canvas.addEventListener("contextmenu", function (e) { if (FREE && FREE.on) e.preventDefault(); });      // (a drag with the right button looks round too)
    window.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && freeOn() && FREE && FREE.on) FREE.set(false);
      if (!freeOn() || (FREE && FREE.on) || e.altKey || e.ctrlKey || e.metaKey) return;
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
  // done = true: a step has just been done, so what the camera's stop was still going to work when it got there no longer counts.
  function doors(want, now, done) {
    if (!st) return;
    if (done && st.tour) st.tour.worked = true;
    Object.keys(want).forEach(function (k) {
      var D = st.doors[k];
      if (!D) return;
      if (k === "E" && want[k].open === 1 && D.want.open !== 1) st.powerAt = now ? null : performance.now() / 1000;
      if (k === "E" && (now || want[k].open === 1 || D.want.open === 1)) st.offAt = now || want[k].open === 1 ? null : performance.now() / 1000;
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
  // (door state E), then start up at their real pace (booting); in flight they're on.
  function screensOn() {
    if (!st || !st.walkCam) return 1;
    return st.doors.E.want.open === 1 ? 1 : 0;
  }
  // Seconds since the screens got power in the walk-around, while they're starting up: 0 when they aren't, or are done. Avionics.js draws each unit's own
  // start (GARMIN, its start-up page, its working page). Here Continue is touched for you on both, when the camera has shown their page (c-g3x-up,
  // c-gnx-up: its databases for look seconds, then its test page with the fuel) or, if you look round yourself, after a while. Once you go on to a step
  // that reads something off them they're ready
  var BOOT = { page: 9.5, accept: 26, go: 36, look: 4.6, test: 3.5, end: 28 };
  function booting() {
    if (!st || !st.walkCam || st.ride || st.powerAt == null || st.doors.E.want.open !== 1) return 0;
    var t = performance.now() / 1000 - st.powerAt - AVX.DARK;                  // (first they stay dark, about 10 seconds)
    var B = st.boot, n = st.walkName, up = n === "c-g3x-up", nav = n === "c-gnx-up";
    if (!B || B.at !== st.powerAt) B = st.boot = { at: st.powerAt, ok: 0, go: 0 };
    if (!B.ok && t > BOOT.page && (nav || (t > BOOT.accept && !up))) B.ok = t;
    if (nav && !B.nav) B.nav = t;
    if (!B.go && B.ok && (B.nav ? !nav || t > B.nav + BOOT.look : t > BOOT.go)) B.go = t;
    if ((B.go && !nav && t > Math.max(BOOT.end, B.go + BOOT.test + 0.5)) || !(up || nav || n === "c-screens" || n === "c-genfail")) { st.powerAt = null; return 0; }
    return Math.max(0.01, t);
  }
  // The G5 has its own battery: seconds left after the power's gone, while you're looking at the cockpit. 0: it's off, or has power
  function g5Left() {
    if (!st || st.offAt == null) return 0;
    var left = AVX.G5_LEFT - (performance.now() / 1000 - st.offAt);
    if (left > 0 && st.walkCam && !st.ride && /^c-/.test(st.walkName || "")) return left;
    st.offAt = null; return 0;
  }
  function navOn() { return !!st && (NAV_TEST || (st.ride ? st.ride.lights : st.walkCam ? st.doors.N.want.open === 1 : st.rpm > 0.05)); }
  // The landing light has its own switch: on with the lights check (seen from in front), not with the nav lights
  function landOn() { return !!st && (NAV_TEST || (st.ride ? !!(st.ride.av && st.ride.av.power && st.ride.av.rock.ldg) : st.walkCam ? navOn() && (st.walkName === "lights" || st.walkName === "n-light") : st.rpm > 0.05)); }
  // Where the left seat's head pad is: in the seat (0), or lifted out and laid on the cushion (1).
  function headMat() {
    var t = ease(st.doors.P.open), c0 = [-0.46, 0.95, -SEAT_Z];
    var d = [1.52 * t, -1.95 * t + 0.35 * Math.sin(Math.PI * t), 0];                      // (its foot comes out first, then it's down under the tubes and lies on its back)
    var m = hingeTurn({ p: c0, axis: [0, 0, 1] }, 80 * t);
    m[12] += d[0]; m[13] += d[1]; m[14] += d[2];
    return m;
  }
  // Where the fuel cap is: unscrewed a turn and a half (the last bit of doing it up in two short
  // pulls, checking it's tight), then lifted off and laid down behind the filler.
  var CAP_S = 2.8, STICK_S = 3;
  // The oil tank's cap (first a turn, then off and out: you put it down in the cabin) and then the dipstick, for how far D is open (0 to 1): [mat, how much of it is there]
  function oilCapMat(o) {
    var t = clamp(o / 0.18, 0, 1), k = ease(clamp((o - 0.16) / 0.3, 0, 1)), m = hingeTurn({ p: OIL.top, axis: [0, 1, 0] }, 130 * ease(t)), d = vsub(OIL.sc, OIL.top);
    for (var i = 0; i < 3; i++) m[12 + i] += (i === 1 ? 0.03 * t : 0) + (k < 0.4 ? d[i] * k / 0.4 : d[i] + OIL.n[i] * (k - 0.4) * 1.5) + (i === 0 ? -0.5 * Math.max(0, k - 0.4) : 0);
    return [m, 1 - clamp((k - 0.62) / 0.36, 0, 1)];
  }
  function stickOutMat(o) {                                      // in: straight down in the tank, its handle in the neck; then up through the door, slanting
    var k = clamp((o - 0.34) / 0.66, 0, 1), a = ease(clamp(k / 0.34, 0, 1)), l = ease(clamp((k - 0.12) / 0.88, 0, 1)), ax = cross3([0, 1, 0], OIL.n), L = vlen(ax), deg = Math.asin(L) / Math.PI * 180,
      m = hingeTurn({ p: OIL.sc, axis: [ax[0] / L, ax[1] / L, ax[2] / L] }, -deg * (1 - a)), p = vlerp([OIL.top[0], OIL.top[1] - 0.06, OIL.top[2]], addScaled(OIL.sc, OIL.n, -0.2), a);
    for (var i = 0; i < 3; i++) m[12 + i] += p[i] + OIL.n[i] * (OIL.out + 0.2) * l - OIL.sc[i];
    return m;
  }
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
    var moving = false, hold = false, fade = stepPedals(dt), flaps = stepFlaps(dt) | stepSticks(dt);
    var sw = st.walkCam && !st.fly && (WALK[st.walkName] || {}).see ? 1 : 0; st.see = st.see || 0;      // (the throttle and the choke turn see-through in front of what you're looking at)
    if (st.see !== sw) { st.see = sw ? Math.min(1, st.see + dt / 0.6) : Math.max(0, st.see - dt / 0.4); fade = true; }
    var pk = st.walkCam && st.walkName === "n-coolant" ? 1 : 0; st.peek = st.peek || 0;                     // (your eyes get used to the dark behind the oil door)
    if (st.peek !== pk) { st.peek = pk ? Math.min(1, st.peek + dt / 0.9) : Math.max(0, st.peek - dt / 0.6); fade = true; }
    Object.keys(st.doors).forEach(function (k) {
      var D = st.doors[k], w = D.want, HS = k === "C" ? CAP_S : HANDLE_S;
      // The dipstick waits for the oil door to open, and the door for the dipstick to be back in.
      if ((k === "D" && D.open < w.open && st.doors.O.open < 1 && st.doors.O.want.open === 1) ||
          (k === "O" && D.open > w.open && st.doors.D.open > 0 && st.doors.D.want.open === 0)) { moving = hold = true; return; }
      if (k === "G" && !w.handle) { D.handle = Math.max(0, D.handle - dt / 0.35); if (!D.handle) D.open = 0; if (D.open) moving = hold = true; return; }      // (put away: it fades out where it is)
      if (D.open < w.open) {
        if (D.handle < 1) D.handle = Math.min(1, D.handle + dt / HS);
        else D.open = Math.min(w.open, D.open + dt / (k === "D" ? STICK_S : k === "G" ? SAMP.T : OPEN_S));
      } else if (D.open > w.open) {
        D.open = Math.max(w.open, D.open - dt / (k === "D" ? STICK_S * 0.8 : CLOSE_S));
      } else if (D.handle !== w.handle) {
        D.handle = D.handle < w.handle ? Math.min(w.handle, D.handle + dt / HS) : Math.max(w.handle, D.handle - dt / HS);
      }
      if (D.open !== w.open || D.handle !== w.handle) { moving = true; if (k !== "N" || D.open < 0.35) hold = true; }
    });
    st.hold = hold;                                                           // (the camera waits for these; for the light switches only till you've seen them go over)
    st.fading = !!(fade || flaps);                                            // (these go on while the camera walks; it only waits for the doors)
    return moving;
  }

  // Preflight walk-around: walk the camera to one of the WALK spots round the parked airplane.
  // The first call stops the engine and starts the walk from a look at the whole airplane.
  // name can also be a list of stops, [{ view, label, s }]: the camera goes to each in turn, shows its
  // label, and stays s seconds once it's there (the last stop has no s: it stays). Looking around by
  // hand or walking somewhere else ends the list. A stop can also work a door once the camera's there
  // (doors, as for a step; its s seconds count from when that's done), have no light (plain: what was there is gone), or
  // call you when the camera sets off for it (go), or when its name and light come on (there). wait: a function that says
  // true for as long as the camera should stay (the voice guide is still talking), once its s seconds are over.
  // Walking on always puts the fuel cap back. A spot's name and light come on when the camera is nearly there (nameIt):
  // on the way they lay over whatever happened to be in front.
  function walk(name, next) {
    var stops = Array.isArray(name) ? name : null;
    if (stops) name = stops[0].view;
    var w = WALK[name];
    if (!st || !el || el.hidden || !w) return;
    w = fit(w);
    st.tour = null;
    // (back from the free camera, which looks at a point right in front of it: from here on at one as far away as the step's, or the view would whip round)
    if (st.fly) {
      var fe = st.fly.eye, fl = Math.max(3, vlen(vsub(fe, w.aim))), fc = fl * Math.cos(st.fly.pit);
      st.walkCam.aim = [fe[0] + fc * Math.cos(st.fly.yaw), fe[1] + fl * Math.sin(st.fly.pit), fe[2] + fc * Math.sin(st.fly.yaw)];
    }
    st.walkFor = null;                            // (gently away again, also to the spot it was at)
    if (!next) doors({ C: { handle: 0, open: 0 }, Z: { handle: 1, open: 0 }, H: { handle: 1, open: 0 }, G: { handle: 0, open: 0 } });
    if (!st.walkCam) {
      var o = WALK.overview;
      st.walkCam = { ang: o.ang, dist: o.dist, up: o.up, aim: o.aim.slice() };
      st.pos.hdg = 90.5; st.att = null; st.cam = null;          // parked nose out, the way it taxis
      st.rpm = st.pwrWant = 0; st.propAng = PROP_REST; st.propStop = undefined;
      canvas.style.touchAction = "none";            // drags on the view move the camera, not the page
      hintEl.textContent = DRAG_HINT;
      hintEl.classList.add("on");
      setTimeout(function () { if (hintEl.textContent === DRAG_HINT) hintEl.classList.remove("on"); }, 5000);
    }
    if (stops) {
      st.tour = { stops: stops, held: false };
      if (stops[0].go) setTimeout(stops[0].go, 0);
    }
    st.walkName = name; st.asked = stops || name;
    st.avKey = null;
    st.free = false; st.arrived = false; st.fly = null; if (FREE) { FREE.btn.hidden = false; FREE.rest(); }
    st.zoomWant = 1;
    resetBtn.hidden = true;
    st.walkWant = w;
    st.next = { tag: stops && stops[0].label || w.tag, mark: stops && stops[0].plain ? null : w.mark || null, near: clamp(0.3 * walkLeft(), 0.5, clamp(0.8 * vlen(vsub(eyeOf(w), w.aim)), 0.6, 3.5)) };
    st.mark = null; st.tagFn = null;
    if (hintEl.textContent !== DRAG_HINT) hintEl.classList.remove("on");
    if (walkLeft() < st.next.near) nameIt();
    kick();
  }
  function fit(w) { return w.slim && st.clear.w < 560 ? w.slim : w; }          // (nearer, on a phone)
  // The name and the yellow light of the part the camera has (nearly) got to
  function nameIt() {
    var n = st.next; st.next = null; if (!n) return;
    st.tagFn = liveTag(n.tag);
    var tag = st.tagFn ? st.tagFn() : n.tag;
    if (tag) { hintEl.textContent = tag; hintEl.classList.add("on"); } else if (hintEl.textContent !== DRAG_HINT) hintEl.classList.remove("on");
    st.mark = n.mark;
    if (WALK[st.walkName] && WALK[st.walkName].snd) setTimeout(function (at) { if (st && st.walkCam && st.walkName === at && window.ChairFlyingSound) window.ChairFlyingSound.gurgle(); }, 2200, st.walkName);      // (the oil coming back into its tank)
    if (st.tour && st.tour.stops[0].there) setTimeout(st.tour.stops[0].there, 0);
  }
  // Is what this stop shows still behind the head pad or the seats, which it takes out itself (its doors)? Then its light waits
  function covered() {
    var d = st.tour && st.tour.stops[0].doors;
    return !!d && ["P", "Z"].some(function (k) { return d[k] && d[k].open === 1 && st.doors[k].open < 0.8; });
  }
  function eyeOf(w) { return [Math.cos(w.ang * D2R) * w.dist, w.up - GEAR, Math.sin(w.ang * D2R) * w.dist]; }
  function walkLeft() { var c = st.walkCam, w = st.walkWant; return c && w ? vlen(vsub(eyeOf(c), eyeOf(w))) + vlen(vsub(c.aim, w.aim)) : 0; }      // how far the camera still has to go (feet)
  // The camera goes round, out and up to its spot all at once. Where that would take it through a wing it goes round the
  // tip instead, or by the front or the back of the wing, and into the cabin or out of it by a door, not through the nose, the panel
  // or the roof (viaFor). It turns off to its spot once the way there is clear
  function inWing(e) {
    var a = Math.abs(e[2]); if (a < 1.4 || a > 17.4) return false;
    var c = AW.c(Math.min(a, 16.9)), x = AW.le(a), y = AW.y0 + AW.rise * a;
    return e[0] < x + 0.3 && e[0] > x - c - 0.3 && e[1] > y - 0.5 && e[1] < y + 0.55;
  }
  // Is this point in the airplane's body? 0 outside, 1 in the cabin, 2 ahead of the panel or behind the cabin
  function inBody(e) {
    var x = e[0]; if (x > 6.8 || x < -12 || BODY_F.how(x, e[1], e[2]) >= 1) return 0;
    return x > 2.7 || x < BACK ? 2 : 1;
  }
  // ... or at a part that stands out of it: the nose wheel and its leg, the propeller and spinner, the cowling's chin and scoop, the fin or the tailplane?
  function atPart(e) {
    var x = e[0], y = e[1], z = Math.abs(e[2]);
    if (x > 4) return x > 4 + 0.5 * Math.max(0, -1.65 - y) && x < NOSEW.x + 0.63 && z < 0.4 && y < -1.65 || x > 6.3 && x < 7 && z < 1.1 && y < 2.3 || x >= 7 && x < 7.6 && z < 0.6 && y < 0.2 && y > -1.3 ||
      x < 6.5 && (x > 4.15 && x < 6.2 && z < 1.25 - 0.45 * Math.max(0, x - 5) && y < -1.2 && y > -2.05 || x > 4.2 && z < 0.7 && y > -1 && y < 0.72);
    return x > -14.05 && x < -11 && (z < 0.25 && y > -0.35 && y < 3.95 || x < -11.6 && z < 3.75 && y > 3.63 && y < 4.08);
  }
  // ... and can the camera pass there, from outside to inside? By a door or its window
  // (ahead of the seats' head parts)
  function doorway(e) { return e[0] > 0.62 && Math.abs(e[2]) > 0.6 * BODY_F.w(e[0]) && doorF(e[0], e[1]) > 0.35; }
  function wayAt(p, q, t) { return { ang: p.ang + angDiff(p.ang, q.ang) * t, dist: lerp(p.dist, q.dist, t), up: lerp(p.up, q.up, t) }; }
  function wayClear(p, q, straight) {                                          // (straight: eye to eye in a line, as the cockpit's camera goes)
    var A = straight && eyeOf(p), Z = straight && eyeOf(q), a = inBody(eyeOf(p)), z = inBody(eyeOf(q)), was = a, i, n = 80, e, b;
    for (i = 1; i < n; i++) {
      e = straight ? vlerp(A, Z, i / n) : eyeOf(wayAt(p, q, i / n)); if (inWing(e) || atPart(e)) return false;
      b = inBody(e); if (b === 2 && a !== 2 && z !== 2) return false;
      if (!b !== !was && a !== 2 && z !== 2 && !doorway(e)) return false;
      if (!a && !z && i > 20 && i < n - 20 && touches(e, 0.4)) return false;       // (not so close by the skin either that it's cut open: only at the ends you're near a part)
      was = b;
    }
    return true;
  }
  function viaFor(p, q, straight) {
    var v = viaPoint(p, q, straight), W; if (v || straight || wayClear(p, q)) return v;
    // No way at all: from (or to) a place back between the seats, close behind the middle that everything's measured round, the camera would go back first,
    // through the wall. The same place said the other way round (half a turn on, and less than nothing out from the middle): now it goes forward, and out by a door
    W = [p, q].filter(function (w) { return Math.abs(w.dist) < 1.5 && inBody(eyeOf(w)) === 1; });
    function round(w) { w.ang += w.ang > 0 ? -180 : 180; w.dist = -w.dist; }
    if (W.length) { W.forEach(round); v = viaPoint(p, q); if (!v && !wayClear(p, q)) W.forEach(round); }
    return v;
  }
  function viaPoint(p, q, straight) {
    if (wayClear(p, q, straight)) return null;
    var a = eyeOf(p), b = eyeOf(q), sd = a[2] + b[2] < 0 ? -1 : 1, z = (a[2] + b[2]) / 2, y = clamp((a[1] + b[1]) / 2, 0.6, 3.4), best = null, L = 1e9, i, j;
    [[1, -2.8], [1, 2.8], [0.8, sd * 19.2], [4.6, z], [4.6, b[2]], [4.6, a[2]], [4.6, a[2] < 0 ? -3 : 3], [4.6, b[2] < 0 ? -3 : 3], [-3.4, z], [-3.4, b[2]], [-3.4, a[2]], [8.8, 0, -0.6], [3, 0, -2.9], [3, a[2] < 0 ? -1.3 : 1.3, -2.9], [-12.5, sd * 4.8], [-16, 0]].forEach(function (o) {
      // (over the cowling only high enough, ahead of the spinner and under the belly at one height)
      (o.length > 2 ? [o[2]] : o[0] === 4.6 ? [Math.max(y, 1.8), 3.6] : straight ? [y, 0.4, 0, 3.6] : [y, 0.4, 3.6]).forEach(function (h) {
        var e = [o[0], h, o[1]], v = { ang: Math.atan2(e[2], e[0]) / D2R, dist: Math.hypot(e[0], e[2]), up: e[1] + GEAR, aim: vlerp(p.aim, q.aim, 0.5) }, l = vlen(vsub(a, e)) + vlen(vsub(e, b));
        if (l < L && !inBody(e) && !atPart(e) && wayClear(p, v, straight) && wayClear(v, q, straight)) { L = l; best = v; }
      });
    });
    return best;
  }
  // A step's move of the camera, from where it is (wc) to its next spot (ww), at an even pace (freecam.js: route). It goes round the airplane as viaFor
  // says, and turns off to the spot once the way there is clear. Between two close-ups it backs off a little on the way, where there's room.
  // step() takes it on by dt seconds (hold: only to come to rest) and says if it's there; going(): is it moving? on(): is it still where this left it?
  function glideTo(wc, ww) {
    if (reduceMotion || walkLeft() < 0.02) return null;
    var tn = Math.tan(viewFovy() / 2), v = viaFor(wc, ww), E = [], c = null, was = st.moved, G, a, z, i, f, V = null, run = 1, tp = 0, own = 0, last = null, to = place(ww);
    function place(w) { var e = eyeOf(w), d = vsub(w.aim, e), l = Math.max(0.01, vlen(d)); return [e[0], e[1], e[2], Math.atan2(d[2], d[0]), Math.asin(clamp(d[1] / l, -1, 1)), tn, l]; }
    function leg(p, q, n) { for (var j = E.length ? 1 : 0; j <= n; j++) E.push(eyeOf(wayAt(p, q, j / n))); }
    function same(q, w) { var p = place(w); return Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]) + Math.abs(angDiff(p[3] / D2R, q[3] / D2R)) * D2R + Math.abs(p[4] - q[4]) < 1e-4; }
    if (v) for (i = 1; i <= 16; i++) { c = wayAt(wc, v, i / 16); if (wayClear(c, ww) && (i > 15 || wayClear(f = wayAt(wc, v, (i + 1) / 16), ww))) { c = i > 15 ? c : f; break; } }      // (a little past the first chance: the corner's rounded off)
    if (c) {
      f = clamp(vlen(vsub(eyeOf(wc), eyeOf(c))) / Math.max(0.1, vlen(vsub(eyeOf(wc), eyeOf(c))) + vlen(vsub(eyeOf(c), eyeOf(ww)))), 0.12, 0.88);
      leg(wc, c, Math.round(72 * f)); leg(c, ww, 72 - Math.round(72 * f)); E.corner = true;
    } else leg(wc, ww, 60);
    a = inBody(E[0]); z = inBody(E[E.length - 1]);
    G = window.ChairFlyingFree.route(E, place(wc), to, function (q, u) {
      if (a || z) return a === 1 && z === 1 && q[0] > 0.3 && inBody(q) === 1;
      return !inWing(q) && !atPart(q) && q[1] + GEAR > 0.6 && !(u > 0.25 && u < 0.75 && touches(q, 0.4));
    }, 1);
    // (it was moving already: that dies down while the new move sets off, as long as it doesn't lead through anything)
    if (was) for (f = 1 / 6; f > 0.02 && !V; f /= 2) if (G.P.every(function (q, j) {
      if (j % 4) return true; var m = f * (1 - j / (G.P.length - 1)), e = [q[0] + was[0] * m, q[1] + was[1] * m, q[2] + was[2] * m]; return inBody(e) === inBody(q) && (!inWing(e) || inWing(q)) && (!atPart(e) || atPart(q)) && e[1] + GEAR > 0.3;
    })) V = was.map(function (n) { return n * f * 6; });
    G.on = function (c, w) { return same(to, w) && (!last || same(last, c)); };
    G.going = function () { return tp > 0 && run > 0.01 || !!V && own < 0.8; };
    G.step = function (c, w, dt, hold) {
      if (!dt) return false;
      run = tp ? run + ((hold ? 0 : 1) - run) * (1 - Math.exp(-dt / 0.12)) : hold ? 0 : 1; tp += dt * run; own += dt;
      if (tp >= G.T) { c.ang = w.ang; c.dist = w.dist; c.up = w.up; c.aim = w.aim.slice(); st.moved = null; return true; }
      var q = G.at(tp), m = V ? (1 - Math.exp(-6 * own)) / 6 * (1 - G.done(tp)) : 0, k, n;
      for (n = 0; m && n < 5; n++) q[n] += V[n] * m;
      k = Math.cos(q[4]);
      st.moved = last ? q.slice(0, 5).map(function (x, n) { return (x - last[n]) / dt; }) : null; last = q;
      poleAt(c, q); c.aim = [q[0] + q[6] * Math.cos(q[3]) * k, q[1] + q[6] * Math.sin(q[4]), q[2] + q[6] * Math.sin(q[3]) * k];
      return false;
    };
    return G;
  }
  // For the cockpit's camera: the point to go by from eye a to eye b, or null if the way's clear (only: just say whether it is)
  function way(a, b, only) {
    function pole(e) { return { ang: Math.atan2(e[2], e[0]) / D2R, dist: Math.hypot(e[0], e[2]), up: e[1] + GEAR, aim: [0, 0, 0] }; }
    var p = pole(a), q = pole(b), v = only ? null : viaFor(p, q, true);
    return only ? wayClear(p, q, true) : v && eyeOf(v);
  }

  // The close-up spots: one for each step, with the name of what you're looking at (tag) and the part
  // that lights up in yellow there (mark). A mark is a list of shapes, in the airplane's own feet:
  // { at: point, r: feet } a ring, { poly: [points] } an outline, { line: [points] } a line along something.
  function closeSpots() {
    var F = P3.FACE, C = P3.CONS, hit = {}, k;
    P3.hits().forEach(function (h) { hit[h.id] = h; });
    function add(name, eye, aim, tag, mark, more) {
      var w = WALK[name] = { ang: Math.atan2(eye[2], eye[0]) * 180 / Math.PI, dist: Math.hypot(eye[0], eye[2]), up: eye[1] + GEAR, aim: aim, tag: tag, mark: mark };
      for (k in more || {}) w[k] = more[k];
    }
    function also(name, tag, mark) { WALK[name].tag = tag; WALK[name].mark = mark; }
    function run(n, fn) { var o = []; for (var i = 0; i <= n; i++) o.push(fn(i / n)); return o; }
    // On the panel: straight in front of the part, d feet away. R: its box in the panel's own units, or a part's name
    function box(R) {
      if (typeof R === "string") { var h = hit[R]; R = [h.f ? C : F, h.x, h.y, h.w, h.h, h.up]; }
      return R;
    }
    function rect(R) {
      R = box(R); var m = R[5] || 10, g = 5;
      return { poly: [[R[1] - g, R[2] - g], [R[1] + R[3] + g, R[2] - g], [R[1] + R[3] + g, R[2] + R[4] + g], [R[1] - g, R[2] + R[4] + g]].map(function (q) { return P3.point(R[0], q[0], q[1], m); }) };
    }
    // (slim: how far away on a narrow screen, where the part would be too small to read)
    function face(name, R, d, tag, marks, more, lift, slim) {
      var B = box(R), c = P3.point(B[0], B[1] + B[3] / 2, B[2] + B[4] / 2), n = B[0].n;
      function eye(d) { return [c[0] + n[0] * d, c[1] + n[1] * d + (lift || 0.05) * d, c[2] + n[2] * d - 0.12 * d]; }
      add(name, eye(d), c, tag, (marks || [R]).map(function (q) { return q.poly ? q : rect(q); }), more); if (B[0] === C) WALK[name].see = true;
      if (slim) closer(name, eye(slim), c);
    }
    function closer(name, eye, aim) { var w = WALK[name], o = {}; for (k in w) o[k] = w[k]; o.ang = Math.atan2(eye[2], eye[0]) * 180 / Math.PI; o.dist = Math.hypot(eye[0], eye[2]); o.up = eye[1] + GEAR; o.aim = aim; w.slim = o; }
    var G3 = box("g3x"), G5 = box("g5"), BOTH = [F, G3[1], Math.min(G3[2], G5[2]), G5[1] + G5[3] - G3[1], Math.max(G3[2] + G3[4], G5[2] + G5[4]) - Math.min(G3[2], G5[2])];
    face("c-key", "key", 0.58, "Ignition switch", [[C, 1012, 1289, 164, 137, 30]]);
    face("c-switches", "rockers", 0.76, "Green electrical switches", [[C, 811, 1583, 376, 190, 12]], null, 0.36, 0.5);
    face("c-elt", [F].concat(P3.R.elt, 10), 0.6, "ELT remote switch");
    // (all of them: the two big ones over the green switches too, but not the heat knob and its words)
    add("c-breakers", [1.75, -0.28, -0.085], [2.325, -0.83, 0], "Circuit breakers", [{ poly: [[803, 1774], [1195, 1774], [1195, 2075], [958, 2075], [958, 2094], [803, 2094]].map(function (q) { return P3.point(C, q[0], q[1], 20); }) }, rect([C, 812, 1454, 152, 86, 16])], { see: true });
    closer("c-breakers", [1.75, -0.28, -0.085], [2.325, -0.83, 0]);
    face("c-master", "bat", 0.6, "Master switch", [[C, 812, 1275, 152, 119, 26]]);
    function glass(q) { q = rect(q); q.bare = true; return q; }       // (round a screen, nothing over it: its own colors show)
    face("c-screens", BOTH, 1.75, "Screens", [glass("g3x"), glass("g5")]);
    face("c-g3x-all", "g3x", 0.92, "G3X", [glass("g3x")]);
    face("c-gnx-up", "gnx", 0.62, "GNX 375: its start-up page", [glass("gnx")]);
    face("c-g5", "g5", 0.4, "G5: the small screen", [glass("g5")]);
    face("c-genfail", "lamp-gen", 0.5, "Generator fail light", [[C, 1105, 1470, 50, 76, 12]]);
    // (places on the G3X's own picture, 768 high: the engine page's voltmeter in split view, the fuel bar on the left strip)
    var gk = G3[4] / 768, gw = G3[3] / gk;
    function onG3(x, y, w, h) { return [F, G3[1] + x * gk, G3[2] + y * gk, w * gk, h * gk, G3[5]]; }
    face("c-g3x-up", onG3(gw * 0.12, 40, gw * 0.86, 720), 0.72, "G3X: its start-up page", [glass(onG3(gw * 0.58 + 10, 73, gw * 0.42 - 17, 570))], null, 0.05, 0.62);
    face("c-volts", onG3(gw * 0.5, 300, gw * 0.5, 440), 0.56, "Voltmeter", [onG3(gw * 0.58 + 98, 452, 120, 208)], { split: true });
    face("c-hours", onG3(gw * 0.58, 420, gw * 0.42, 340), 0.5, "Engine Hours and Total Hours", [onG3(gw * 0.58 + 6, 664, gw * 0.42 - 20, 40)], { split: true });
    face("c-fcal", onG3(gw * 0.58, 66, gw * 0.42, 680), 0.56, "Fuel Calculator: Fuel Remaining", [onG3(gw * 0.58 + 204, 384, gw * 0.42 - 220, 104)], { split: "fuel" });
    face("c-lights", [C, 967, 1586.5, 140, 131, 12], 0.6, "Light switches: landing and nav", ["r-ldg", "r-nav"], null, 0.36, 0.42);
    face("c-fuel", onG3(4, 440, 330, 300), 0.36, "Fuel gauge", [onG3(4, 563, 154, 47)]);
    face("c-bag", [F].concat(P3.R.bag, 6), 0.62, "Baggage: 22 lb at most");
    // In the cabin
    (function () {                                  // (the light runs round both openings behind the seats)
      function round(sd) { return loop(BAY.hole, 72).map(function (q) { return [wallX(q[1], q[0]) + 0.01, q[1], sd * q[0]]; }); }
      add("c-behind", [1.87, 0.84, 0], [-0.5, 0.0, 0], "Behind the seats, with the seats taken out", [{ poly: round(-1) }, { poly: round(1) }]);
    })();
    add("c-hose", [0.62, 0.42, -0.98], [-1.02, -0.98, -0.66], "Fuel line and its pump", [{ line: bend(hosePath().slice(0, 9), 40) }]);
    (function () { var p = hosePath()[6]; add("c-pump", [p[0] + 0.52, p[1] + 0.5, p[2] - 0.44], [p[0], p[1] + 0.02, p[2]], "The electric fuel pump", [{ at: [p[0], p[1] + 0.03, p[2]], r: 0.19 }]); })();
    add("c-wires", [0.78, 1.1, -0.5], [0.03, 1.53, -1.4], "Electrical harness", [{ line: bend(wirePath(), 40) }]);
    add("c-decalin", [0.3, -0.02, -0.82], [-0.78, -0.83, -0.38], "Decalin RunUp: a bonus, not on the checklist", [{ at: onBottle(-0.002, 0.335, 0), r: 0.42 }]);
    add("c-rods", [1.2, 0.56, -1.12], [-0.34, -0.03, -0.42], "Control rods to the wings and the tail", BAY.rods.map(function (R) { return { line: R, r: 0.05 }; }));
    add("c-controls", [0.25, 1.12, 0], [1.95, -0.72, 0], "Control sticks and pedals", [{ at: [1.87, -0.3, -0.82], r: 0.26, on: "stickL" }, { at: [1.87, -0.3, 0.82], r: 0.26, on: "stickR" }, { at: [3.82, -1.2, rz()], r: 0.4, on: "ped" }, { at: [3.82 - PED.right, -1.18, -rz()], r: 0.4 }], { demo: "stick" }); closer("c-controls", [-0.15, 1.15, 0], [1.9, -0.55, 0]);
    // (the flap lever and its label, from the front right, so the label reads upright: the lever, the label's outline, the setting it's at)
    add("c-flaps", [1.2, 0.0, 0.55], [0.42, -0.79, 0.0], "Flap lever: it stops at 0, +1 and +2", [{ line: [flapArm(0.68), flapArm(FLAP.end)], on: "flap" },
      { poly: [[-0.03, 0.6], [1.03, 0.6], [1.03, -0.6], [-0.03, -0.6]].map(function (q) { return flapFace(q[0], FLAP.z + q[1] * FLAP.w, 0.004); }) }, { notch: 1 }], { demo: "flaps" });
    add("c-stick", [0.75, 0.8, -0.5], [1.9, -0.55, -0.8], "Control stick", [{ at: [1.87, -0.3, -0.82], r: 0.26, on: "stickL" }], { demo: "stick" });
    // (the pedals' rails: rz; the rudder cables run at each side of them)
    function rz() { return railZ(-1); }
    var WIRE = [{ at: [PED.ball, DECK + 0.095, rz() - 0.072], r: 0.1, on: "pknob" }, { line: [[PED.lip, DECK + 0.004, rz() - 0.092], [PED.car, railY(PED.car) + 0.012, rz() - 0.052]], on: "pcab" }];
    add("c-cables", [2.05, 0.02, -0.55], [2.85, -1.27, -0.75], "Rudder cables, one each side, and the thin one for the pedals", [-1, 1].map(function (s) {
      return { line: rudderCable(-1, s) };
    }).concat(WIRE[1]));
    add("c-adjust", [1.62, 0.12, -0.42], [3.02, -1.2, -0.76], "@pedals", WIRE.concat([{ at: [3.82, -1.2, rz()], r: 0.4, on: "ped" }]), { demo: "pedals" });
    add("c-knob", [1.74, -0.5, -0.5], [2.42, -1.24, -0.78], "Pedal knob, in front of the stick", WIRE, { demo: "pedals" });
    add("c-pocket", [1.75, 0.8, -1.12], [2.95, -0.22, -1.25], "Papers: in the open storage at the panel's left end", [{ poly: [[-0.045, -0.035, -0.004], [1.05, -0.035, -0.004], [1.115, 0, 0.03], [1.115, 1.02, 0.06], [-0.045, 1.02, 0.066]].map(function (q) { return onBook(q[0], q[1], q[2]); }) }]);
    add("c-pocket-R", [1.75, 0.74, 1.05], [2.86, -0.2, 1.23], "The pin, in the open storage at the panel's right end", [{ at: [lipAt(1, 0.42)[0] + 0.05, LIP.y1 - 0.02, lipAt(1, 0.42)[2]], r: 0.2 }]);
    (function () { var v = sideAt(1.88, 0.83, -1, -0.03).p; add("c-vent", [v[0] - 0.5, v[1] + 0.12, v[2] + 1.15], v, "Air vent, in the door's window", [{ at: v, r: 0.17 }]); })();
    add("c-right", [1.95, 0.6, -0.35], [0.45, -0.75, 0.86], "Passenger's seat belt", [{ at: [0.96, -1.22, SEAT_Z], r: 0.17 }]);
    add("c-belts", [2.2, 0.6, 0], [0.45, -0.72, 0], "Seat belts: both buckles", [{ at: [0.96, -1.22, -SEAT_Z], r: 0.17 }, { at: [0.96, -1.22, SEAT_Z], r: 0.17 }]);
    add("c-valve", [1.36, -0.36, -0.46], [1.9, -1.15, -0.22], "Fuel valve", [{ at: [1.91, -1.11, -0.235], r: 0.16 }]);
    add("c-gear", [1.55, 0.62, -0.3], [-0.45, -0.62, -0.74], "Behind the seats (shown without them)", [{ poly: loop(BAY.hole, 96).filter(function (q) { return q[1] < -0.42; }).map(function (q) { return [wallX(q[1], q[0]) + 0.01, q[1], -q[0]]; }) }]);
    WALK["pin-in"] = {}; for (k in WALK.pin) WALK["pin-in"][k] = WALK.pin[k];
    also("pin-in", "BPRS handle, with its safety pin in", [{ at: [0.13, 1.6, 0.32], r: 0.2 }]);
    also("pin", null, [{ at: [0.139, 1.64, 0.32], r: 0.1 }]);
    also("tank", "Fuel level in the tank", [{ poly: [[-1.45, 0.86, -0.46], [-1.45, 0.86, -0.3], [-1.45, 0.3, -0.3], [-1.45, 0.3, -0.62], [-1.45, 0.78, -0.62]] }]);
    // The door handles, outside and in
    [["L", -1], ["R", 1]].forEach(function (q) {
      var h = sideAt(HANDLE[0], HANDLE[1] - 0.03, q[1], 0.05).p, p = sideAt(HANDLE[0], HANDLE[1] - 0.2, q[1], 0.03).p, i = sideAt(HANDLE[0], HANDLE[1], q[1], -0.12).p;
      add("handle-" + q[0], [p[0] + 0.5, p[1] + 0.9, p[2] + q[1] * 2.4], p, (q[1] < 0 ? "Left" : "Right") + " door handle", [{ at: h, r: 0.24 }]);
      add("handle-in" + (q[1] < 0 ? "" : "-R"), [1.2, 0.3, q[1] * 0.5], [i[0], i[1] - 0.05, i[2]], (q[1] < 0 ? "Left" : "Right") + " door handle: closed", [{ at: i, r: 0.24 }]);
    });
    // The door's two hinges, seen from under the wing, and the front one's pin right up close (from a little behind it: that's where the pin comes out)
    [["L", -1], ["R", 1]].forEach(function (q) {
      function at(n, t, up) { var h = HINGES[n]; return sideAt(lerp(h[0], h[1], t), h[2], q[1], up || 0.012).p; }
      var a = at(0, 0.5), e = at(1, 0.5), m = [(a[0] + e[0]) / 2, (a[1] + e[1]) / 2, (a[2] + e[2]) / 2], p = at(1, -0.1);
      add("hinges-" + q[0], [m[0], m[1] - 0.12, m[2] + q[1] * 2.1], [m[0], m[1] - 0.06, m[2]], "The " + (q[1] < 0 ? "left" : "right") + " door's two hinges, with a pin through each", [{ at: a, r: 0.19 }, { at: e, r: 0.19 }]);
      add("hinge-pin-" + q[0], [p[0] - 0.2, p[1] - 0.03, p[2] + q[1] * 0.46], [p[0] + 0.035, p[1] - 0.012, p[2]], "Hinge pin: all the way in", [{ at: at(1, -0.17), r: 0.085, bare: true }]);
    });
    add("door-up", [1.2, 0.66, -1.42], [0.86, 1.36, -3.02], "Left door, up on its pin", [{ at: DOOR_PIN[-1], r: 0.16 }]);
    // Outside. W: a point on the wing, s feet out (minus = left), xa back (0 to 1); top 1, underneath -1
    function W(s, xa, top) {
      var a = Math.abs(s), c = AW.c(a);
      return [AW.le(a) - xa * c, AW.y0 + AW.rise * a + top * foilThick(xa) * AW.tt * c + 0.03 * c * 4 * xa * (1 - xa) * AW.camber - (top < 0 ? rootLow(xa, a) : 0), s];
    }
    var NAV = {}; navLights().forEach(function (L) { NAV[L.k] = L.c; });
    [["L", -1, "left"], ["R", 1, "right"]].forEach(function (q) {
      var K = q[0], d = q[1], H = AW.hinge, A = AW.inner, B = AW.outer, SB = d < 0 ? " left" : " right";
      function flap() { return [{ poly: run(8, function (t) { return W(d * lerp(A, B, t), H, 1); }).concat(run(8, function (t) { return W(d * lerp(B, A, t), 1, 1); })) }]; }
      function hinge(t) { return [{ line: run(16, function (u) { return W(d * lerp(A, B, u), H, t); }) }]; }
      function up(p, h) { return [p[0], p[1] + h, p[2]]; }
      add("flaperon-" + K, [-9, 6.2, d * 13], [0, 1.9, d * 8.6], "Flaperon: when one goes up, the other goes down", flap().map(function (m) { m.on = d < 0 ? "part0" : "part1"; return m; }));
      if (d < 0) add("c-ail", [-8.6, 4.4, d * 9.5], [0, 2.0, d * 7.4], "@roll|Left flaperon, seen from behind", flap().map(function (m) { m.on = "part0"; return m; }), { demo: "roll" });
      // (one piece of it, right up close, with an outline just outside its edges)
      add("gap-" + K, [-1.95, 3.35, d * 8.0], [-0.36, 2.0, d * 6.9], "Flaperon gap seal", [{ poly: run(12, function (t) { var a = lerp(5.6, 8.3, t); return up(W(d * a, H - 0.13 / AW.c(a), 1), 0.012); }).concat(run(12, function (t) { var a = lerp(8.3, 5.6, t); return up(W(d * a, H + 0.1 / AW.c(a), 1), 0.012); })), on: d < 0 ? "part0" : "part1", half: true }]);
      add("hinge-" + K, [-2.6, 0.3, d * 8.2], [-0.42, 1.75, d * 5.8], "Flaperon hinge line (the hinges are inside the gap)", hinge(-1));
      add("nav-" + K, [1.62, 2.12, d * 18.75], [0.36, 2.2, d * 17.02], "Nav light and strobe", [{ at: NAV[K], r: 0.36 }]);
      add("edge-" + K, [5.4, 3.0, d * 15], [1.9, 2.0, d * 9.8], "Leading edge", [{ poly: run(16, function (u) { return W(d * lerp(1.7, 16.2, u), 0.07, 1); }).concat(run(16, function (u) { return W(d * lerp(16.2, 1.7, u), 0.03, -1); })) }]);
      add("brake-" + K, [-5.2, 6.4, d * 8.5], [0.4, 1.9, d * 6.4], "Airbrake", [{ poly: [W(d * 4.5, 0.36, 1), W(d * 8.5, 0.36, 1), W(d * 8.5, 0.5, 1), W(d * 4.5, 0.5, 1)] }]);
      // the wing's seal at the body
      var SEAL = [{ line: [0.02, 0.06, 0.14, 0.3, 0.5, 0.62, 0.72].map(function (xa) { return up(W(d * 1.5795, xa, 1), 0.016); }) }];
      if (d < 0) also("left-seal", "Wing/fuselage seal", SEAL);
      else { WALK["right-seal"] = { ang: 115, dist: 2.35, up: 6.7, aim: [0.35, 1.85, 1.55], tag: "Wing/fuselage seal", mark: SEAL }; }
      // the main wheel: leg, tire, brake
      function edge(e) { return run(16, function (t) { var p = mainLeg(lerp(0.2, 0.84, t)); return [p[0] + e * p[3], p[1], d * p[2]]; }); }
      var WX = MAIN.x, WZ = d * MAIN.z;
      add("leg-" + K, [4.2, -1.9, d * 5.3], [0.52, -2.45, d * 1.95], "Landing gear leg", [{ poly: edge(1).concat(edge(-1).reverse()) }]);
      add("tire-" + K, [2.24, -2.53, d * 4.33], [WX, -3.17, WZ], "Tire", [{ at: [WX, -3.15, WZ], r: 0.68, bare: true }]);
      add("disc-" + K, [1.54, -2.7, d * 1.3], [WX + 0.08, -3.12, d * 2.5], "Brake disc and caliper", [{ at: [WX + 0.07, -3.15, d * 2.52], r: 0.35 }]);
      // the brake from close by, for the bonus about it: its caliper with the pads, the disc that floats in its red ring, the line that brings the fluid
      function br(x, y, o) { return [WX + x, MAIN.y + y, d * (MAIN.leg - LEG_T - o)]; }      // (as put(), where the brake is built)
      add("brake-pads-" + K, [1.24, -2.98, d * 1.92], br(0.19, 0, -0.1), "Caliper, with the brake pads inside", [{ at: br(0.225, 0, -0.1), r: 0.225, bare: true }]);
      add("brake-disc-" + K, [-0.18, -2.7, d * 1.72], br(-0.06, 0, -0.13), "The disc: it floats in the red ring", [{ at: br(0, 0, -0.1325), r: 0.31, bare: true }]);
      add("brake-line-" + K, [0.98, -2.42, d * 1.86], br(0.11, 0.2, -0.08), "Brake line: dry", [{ line: [[0.215, 0.193, -0.119], [0.157, 0.196, -0.11], [0.126, 0.212, -0.108], [0.08, 0.238, -0.107], [0.0485, 0.264, -0.098], [0.0245, 0.296, -0.06], [0.0065, 0.332, 0], [-0.0015, 0.378, 0.075]].map(function (q) { return br(q[0], q[1], q[2]); }) }]);
      var T = W(d * TIE, 0.35, -1); T = [T[0], T[1] - 0.13, T[2]];
      add("ring-" + K, [3.5, 0.0, d * (TIE + 2.1)], [T[0], T[1] - 0.35, T[2] - d * 0.35], "Tiedown rope and its ring, under the wing", [{ at: T, r: 0.25 }]);
      add("chock-" + K, [4.46, -2.2, d * 5.54], [WX, -3.3, WZ], "Chocks, front and back of the wheel", [{ at: [WX + 0.52, -3.6, WZ], r: 0.36 }, { at: [WX - 0.52, -3.6, WZ], r: 0.36 }]);
    });
    add("fairing-R", [2.26, -2.3, 6.54], [MAIN.x, -3.1, MAIN.z], "No wheel fairing on this one", [{ at: [MAIN.x, -3.15, MAIN.z], r: 0.72, bare: true }]);
    add("drains", [-3.4, -2.0, 16.6], [0.2, 2.0, 12.8], "Water drain holes, underneath", [3.5, 8, 12.5, 15.5].map(function (z) { return { at: W(z, 0.68, -1), r: 0.17 }; }));
    closer("drains", [-3.9, -2.4, 17.4], [0.2, 2.0, 12.0]);
    add("right-tip", [-1.365, 0.885, 18.3], [-0.585, 2.075, 17.0], "Drain hole in the flaperon's end", [{ at: [-0.552, 2.163, 16.99], r: 0.1 }]);
    add("pitot", [2.4, 1.04, 10.58], [1.17, 1.32, PITOT.z], "Pitot tube", [{ at: [1.18, 1.36, PITOT.z], r: 0.55 }]);
    add("pitot-holes", [1.93, 0.82, PITOT.z + 0.27], [1.43, 1.07, PITOT.z], "Pitot tube: the smaller hole, for the angle of attack", [{ at: [1.5, 1.05, PITOT.z], r: 0.022, bare: true }]);
    add("pitot-drain", [1.42, 0.5, PITOT.z + 0.46], [1.24, 1.05, PITOT.z], "The little holes underneath", [{ at: [1.1, 1.039, PITOT.z], r: 0.02, bare: true }, { at: [1.475, 1.041, PITOT.z], r: 0.03, bare: true }]);
    // The fuselage and its small parts
    add("antennas", [-3.4, 2.9, -5.0], [-1.2, 2.3, -1.35], "COM antenna, on the roof", [{ line: RAMI.rod }, { at: RAMI.foot, r: 0.26 }]);
    add("rami", [RAMI.foot[0] - 0.42, RAMI.foot[1] + 0.42, RAMI.foot[2] - 1.5], [RAMI.foot[0] - 0.12, RAMI.foot[1] + 0.16, RAMI.foot[2]], "COM antenna", [{ at: [RAMI.foot[0] - 0.05, RAMI.foot[1] + 0.09, RAMI.foot[2]], r: 0.17 }]);
    (function () { var a = [-0.97, ROOF_TOP(-0.97, 1.217), 1.217], g = GPS_TOP(-0.9, 0, 0); add("roof-ants", [-4.1, 3.9, 2.9], [-1.15, 1.95, 0.62], "The ELT's antenna and the GPS antenna", [{ line: [a, addScaled(a, [-Math.cos(68 * Math.PI / 180), Math.sin(68 * Math.PI / 180), 0], 2.3)] }, { at: g, r: 0.26 }]); })();
    (function () { var u = function (x, z) { var q = onRoof(x, z, 0.014); return q.p; }; add("fuel-sign", [-2.62, 2.62, -0.36], [-1.56, 1.42, -0.34], "The fuel sign", [{ poly: [u(-1.499, -0.559), u(-1.494, -0.13), u(-1.6395, -0.125), u(-1.645, -0.548)] }]); })();
    add("xpdr", [-2.05, -2.3, -1.75], [-0.13, -1.74, 0], "Transponder antenna: the small fin under the belly", [{ at: [-0.12, -1.77, 0], r: 0.21 }]);
    var ob0 = OAT; also("oat", "Outside air temperature probe", [{ at: addScaled(ob0.p, ob0.d, 0.09), r: 0.15 }]);
    also("fuel-in", "Look inside: check the fuel", [{ at: WALK["fuel-in"].aim, r: 0.172, bare: true }]);
    add("static-left", addScaled(addScaled(PORT.p, PORT.n, 0.92), [-0.16, -0.12, 0], 1), PORT.p, "Static port", [{ at: PORT.p, r: 0.085 }]);
    also("fuel-cap", "Fuel cap", [{ at: FILLER.p, r: 0.24 }]);
    add("straps", [-3.75, 4.7, 0.35], [-1.08, 1.0, 0.22], "Parachute cover and the two strap covers", [{ line: STRAPS[0] }, { line: STRAPS[1] }, { poly: CHUTE }]);
    (function () { var c = bodySkin(-1.3, BODY_F.deg(-1.3, -1.21, 1.076), 0); add("rocket-gas", addScaled(c.p, norm3([c.n[0] - 0.35, c.n[1] - 0.1, c.n[2]]), 1.15), c.p, "The rocket's gas exhaust", [{ at: c.p, r: 0.14, bare: true }]); })();
    add("breather", [HOSE[0] - 0.5, HOSE[1] - 0.04, HOSE[2] + 0.45], [HOSE[0] + 0.07, HOSE[1] + 0.045, HOSE[2] - 0.06], "Fuel system breather: look into its open end", [{ at: [HOSE[0] + 0.09, HOSE[1] + 0.05, HOSE[2] - 0.08], r: 0.17 }]);
    // The tail
    add("t-rope", [-10.2, 0.2, -3.2], [-12.17, -0.5, -0.05], "Tail tiedown rope and its ring", [{ at: [TAIL_RING[0], -0.54, -0.08], r: 0.26 }]);
    function T2(s, xa) { var a = Math.abs(s); return [AT.le(a) - xa * AT.c(a), AT.y0 + 0.08, s]; }
    function EL(sd) { return elevatorOutline().map(function (q) { return [tailX(q[0], q[1]), AT.y0 + tailHalfY(q[0], q[1]), sd * q[1]]; }); }      // (half the elevator)
    function UP() {                               // (the U-piece: along the seam on both sides, back along the opening)
      var S = ELEV.seam, M = ELEV.mouth.slice(0, 8), O = S.slice().reverse().map(function (q) { return [q[0], -q[1]]; }).concat(S, M.slice().reverse(), M.slice(1).map(function (q) { return [q[0], -q[1]]; }));
      return O.map(function (q) { return [tailX(q[0], q[1]), AT.y0 + tailHalfY(q[0], Math.abs(q[1])) * 0.9, q[1]]; });
    }
    function F2(y, xa) { var q = finSide(y, xa); return [q.x, y, -q.z]; }
    var HG = function (y) { return F2(y, finSide(y, 0).hinge); }, 
      RU = [[-13.03, 3.9, -0.05], HG(3.7), HG(1.6), HG(0.05), [-12.565, HOLE.y, -0.157], [-12.585, -0.246, 0], [RUD.kx, RUD.ky, 0], [-13.86, rudderFoot(-13.86), 0], F2(0.2, 1), F2(1.6, 1), F2(3.86, 1)];
    add("t-stabs", [-5.5, 5.2, -7], [-12.4, 2.0, 0], "Horizontal and vertical stabilizers", [{ poly: [T2(-3.5, 0), T2(0, 0), T2(3.5, 0), T2(3.5, 0.6), T2(0, 0.6), T2(-3.5, 0.6)] }, { poly: [F2(0.4, 0), F2(3.7, 0), HG(3.7), HG(0.4)] }]);
    add("t-elevator", [-18.2, 6.1, -3.4], [-13, 3.6, 0], "Elevator", [{ poly: EL(-1) }, { poly: EL(1) }]);
    add("t-upiece", [-14.75, 5.2, -1.2], [-13.14, 3.86, -0.02], "Elevator U-piece: it holds the elevator and moves it", [{ poly: UP() }]);
    add("t-rudder", [-16.8, 2.4, -5.2], [-13, 1.7, 0], "Rudder", [{ poly: RU }]);
    add("c-elev", [-18.4, 5.9, -4.6], [-12.6, 3.6, -1.0], "@pitch|Elevator, seen from behind", [-1, 1].map(function (d, n) { return { poly: EL(d), on: "part" + (n + 2) }; }), { demo: "pitch" });
    add("t-hinge-e", [-14.6, 4.45, -2.6], [-12.95, 3.85, -1.3], "Elevator hinge line: the hinges are inside the gap", [{ line: [T2(-2.6, AT.hinge), T2(-0.24, AT.hinge)] }]);
    add("t-hinge-r", [-12.75, 0.62, -2.25], [-12.52, 0.5, 0], "Rudder hinge line, down to its foot", [{ line: [HG(1.4), HG(0.05)] }]);
    add("t-tab", [-15.35, 1.35, -2.1], [-13.6, 0.95, 0], "The rudder's small tab: fixed", [{ poly: [[-13.82, 0.61, 0], [-13.945, 0.61, 0], [-13.945, 1.12, 0], [-13.82, 1.12, 0]] }]);
    add("t-bolt", [-12.44, -0.02, -0.85], [-12.5, -0.05, 0], "The lower hinge: its bolt and nut", [{ at: [-12.487, -0.05, 0], r: 0.1 }]);
    add("t-screw", [-13.35, 4.85, -0.85], [-12.45, 3.96, 0], "The screw that holds the tailplane on", [{ at: [-12.43, 3.97, 0], r: 0.13 }]);
    // The nose
    add("n-cowl", [7.75, 1.4, 3.5], [5.15, -0.3, 0.2], "Engine cowlings", [{ line: run(26, function (t) { var a = lerp(-75, 100, t); return bodySkin(COWL_BACK(bodySkin(4.36, a, 0).p[1]), a, 0.02).p; }) }, { line: run(10, function (t) { var x = lerp(4.4, 6.31, t); return sideAt(x, COWL_SEAM(x), 1, 0.02).p; }) }]);
    add("n-prop", [12.05, 0.15, 1.75], [6.6, -0.5, 0], "Propeller", [{ poly: run(40, function (t) { return [PROP_HUB[0], NOSE.y + 2.85 * Math.sin(t * Math.PI * 2), 2.85 * Math.cos(t * Math.PI * 2)]; }) }]);
    add("n-spinner", [9.4, 0.1, 2.4], [6.8, NOSE.y, 0], "Spinner", [{ at: [6.85, NOSE.y, 0], r: 0.66 }]);
    add("n-inlets", [9.6, 0.75, 3.1], [5.9, -0.55, 0.2], "Air inlets: in front, on the side and on top", [{ at: [6.0, -1.46, 0], r: 0.48 }, { at: [6.25, -0.89, 0.64], r: 0.27 }, { at: [5.49, 0.32, 0], r: 0.37 }]);
    add("n-outlet", [2.1, -2.6, 1.5], [4.3, -1.74, 0.1], "Cooling air outlet: the open back of the scoop, round the nose leg", [{ poly: run(40, function (t) { return SCOOP.point(SCOOP.x0, t * Math.PI * 2, -0.03); }) }]);
    var ob = BREATH.oil.P[3], fd = DRAIN.at(-0.013, -0.052, 0).p;
    add("n-hoses", [2.75, -2.25, 0.95], [4.38, -1.78, 0.18], "Fuel breathers of the two carburetors, the purple hoses", [{ at: BREATH.right.P[3], r: 0.075 }, { at: BREATH.left.P[3], r: 0.075 }]);
    add("n-breather", [3.3, -2.2, 1.5], [4.38, -1.74, 0.62], "Oil system breather, the blue hose: look into its open end", [{ at: ob, r: 0.075 }]);
    add("oil-in", [5.9, 0.95, 2.75], [5.02, -0.02, 0.8], "Listen for the gurgle from the tank", [{ at: OIL.at, r: 0.29 }], { snd: "gurgle" });
    add("oil-tank", [5.32, 0.72, 2.1], [OILTANK.top[0], OILTANK.top[1] - 0.02, OILTANK.top[2]], "The oil tank", [{ at: OILTANK.top, r: OILTANK.r + 0.05 }]);
    add("oil", [5.45, 0.95, 3.55], [OIL.at[0], OIL.at[1] + 0.08, OIL.at[2]], "Oil door and dipstick", [{ at: OIL.at, r: OIL.r + 0.09 }]);
    // (the dipstick out, looking across its lower end; its two marks get their names)
    function onStick(p, o) { return [0, 1, 2].map(function (i) { return p[i] + OIL.n[i] * (OIL.out + (o || 0)); }); }
    var dm = onStick(OIL.max), dn = onStick(OIL.min), dc = vlerp(dm, dn, 0.5);
    add("oil-stick", [dc[0] + 0.62, dc[1] + 0.2, dc[2] + 0.21], [dc[0], dc[1] + 0.03, dc[2]], "Dipstick: the oil must be between MIN and MAX", [{ at: dc, r: 0.13 }, { word: "MAX", at: dm, dx: 1 }, { word: "MIN", at: dn, dx: 1 }]);
    closer("oil-stick", [dc[0] + 0.62, dc[1] + 0.14, dc[2] + 0.21], [dc[0], dc[1] - 0.03, dc[2]]);
    add("n-coolant", [5.02, 0.5, 1.36], COOLB.put(0, 0.02).p, "Coolant bottle: look in through the oil door", [{ at: COOLB.put(0, -0.03).p, r: 0.2, bare: true }, { word: "MAX", at: COOLB.put(0.02, COOLB.max).p, dx: 1 }, { word: "MIN", at: COOLB.put(0.02, COOLB.min).p, dx: 1 }]);
    add("n-exhaust", [6.13, -2.52, 1.56], [EXH[0], EXH[1] + 0.02, EXH[2]], "Exhaust pipe", [{ at: EXH, r: 0.15 }]);
    add("n-sample", [SAMP.V[0] + 0.5, SAMP.V[1] - 0.36, SAMP.V[2] - 1.42], [SAMP.V[0], SAMP.V[1] - 0.25, SAMP.V[2] - 0.12], "Fuel sampler");
    add("n-sampled", [SAMP.V[0] + SAMP.off[0] + 0.24, SAMP.V[1] - 0.36, SAMP.V[2] + SAMP.off[2] - 0.72], [SAMP.V[0] + SAMP.off[0], SAMP.V[1] + SAMP.off[1] - 0.29, SAMP.V[2] + SAMP.off[2]], "The sample, held up to the light");
    add("n-drain", [4.72, -1.66, -1.82], [fd[0] - 0.005, fd[1] - 0.015, fd[2]], "Fuel drain (gascolator)", [{ at: fd.slice(), r: 0.2, bare: true }]);
    add("n-light", [6.45, -1.95, -1.3], LAND.slice(), "Landing light", [{ at: LAND.slice(), r: 0.2 }]);
    add("n-gear", [6.5, -1.95, -4.85], [5.09, -2.63, 0], "Nose landing gear", [{ at: [5.08, -2.75, 0], r: 1.12 }]);
    add("n-strut", [5.92, -2.24, -2.8], [4.7, -2.2, 0], "Strut", [{ poly: LEG.F.concat(LEG.R.slice().reverse()).map(function (p) { return [p[0], p[1], 0]; }) }]);
    add("n-wheel", [6.68, -2.74, -0.6], [NOSEW.x, NOSEW.y + 0.05, 0], "Nose wheel and tire", [{ at: [NOSEW.x, NOSEW.y, 0], r: 0.59, bare: true }]);
    add("n-fairing", [6.66, -2.33, -3.6], [NOSEW.x, NOSEW.y + 0.2, 0], "No wheel fairing on this one", [{ at: [NOSEW.x, NOSEW.y, 0], r: 0.64, bare: true }]);
    add("n-shock", [6.18, -2.42, -1.9], [5.02, -2.68, 0], "Shock absorber", [{ at: vlerp([LEG.P[0][0], LEG.P[0][1], 0], [LEG.P[1][0], LEG.P[1][1], 0], 0.78), r: 0.19 }]);
  }
  // A ring as a path, in four quarters. Never as two halves: how high a half stands hangs on the last decimal of its radius and its width, so
  // while the camera moved in or out the rings got higher and lower by some pixels from one picture to the next: they wiggled
  function ringPath(x, y, r) {
    var R = r.toFixed(2), q = "a" + R + " " + R + " 0 0 1 ";
    return "M" + (x - r).toFixed(2) + " " + y.toFixed(2) + q + R + " -" + R + q + R + " " + R + q + "-" + R + " " + R + q + "-" + R + " -" + R + "Z";
  }
  // Draw the yellow light round the part (a picture on top of the view, see .scene-mark)
  function drawMark(mark, mat, VP, tanV) {
    var shut = "", open = "", W = st.cssW, H = st.cssH, words = [];
    function clip(p) {                               // -> [x, y, depth] before the divide
      var x = mat[0] * p[0] + mat[4] * p[1] + mat[8] * p[2] + mat[12], y = mat[1] * p[0] + mat[5] * p[1] + mat[9] * p[2] + mat[13], z = mat[2] * p[0] + mat[6] * p[1] + mat[10] * p[2] + mat[14];
      return [VP[0] * x + VP[4] * y + VP[8] * z + VP[12], VP[1] * x + VP[5] * y + VP[9] * z + VP[13], VP[3] * x + VP[7] * y + VP[11] * z + VP[15]];
    }
    function px(c) { return [(c[0] / c[2] * 0.5 + 0.5) * W, (0.5 - c[1] / c[2] * 0.5) * H, c[2]]; }
    var NEAR = 0.15;
    (mark || []).forEach(function (m) {
      m = markNow(m);
      if (m.at) {
        var c = clip(m.at); if (c[2] < NEAR) return;
        c = px(c);
        if (m.word) { words.push([m.word, Math.max(26, 0.055 / c[2] / tanV * st.clear.h / 2) * m.dx + c[0], c[1]]); return; }      // (a word beside a part: dx = which side)
        var r = Math.max(13, m.r / c[2] / tanV * st.clear.h / 2);
        if (r < 4000) { if (m.bare) open += ringPath(c[0], c[1], r); else shut += ringPath(c[0], c[1], r); }      // (bare: nothing over the part itself, so its own color shows)
        return;
      }
      // (what's behind you is cut off, so a long part still shows where you can see it)
      var P = (m.poly || m.line).map(clip), n = P.length, o = [], d = "", pen = false;
      for (var i = 0; i < n; i++) {
        var p = P[i], q = P[(i + 1) % n], inP = p[2] >= NEAR, last = !m.poly && i === n - 1;
        if (inP) o.push([px(p), !pen]);
        pen = inP;
        if (!last && inP !== (q[2] >= NEAR)) { o.push([px(vlerp(p, q, (NEAR - p[2]) / (q[2] - p[2]))), !pen]); pen = !inP; }
      }
      o.forEach(function (k, i) { d += (i === 0 || (!m.poly && k[1]) ? "M" : "L") + clamp(k[0][0], -9000, 9000).toFixed(2) + " " + clamp(k[0][1], -9000, 9000).toFixed(2); });
      if (o.length < 2) return;
      if (m.poly && !m.bare) shut += d + "Z"; else open += d + (m.poly ? "Z" : "");
    });
    for (var wi = 0; wi < 2; wi++) {
      var T = markEl.children[3 + wi], wd = words[wi]; if (T.textContent !== (wd ? wd[0] : "")) T.textContent = wd ? wd[0] : "";
      if (wd) { T.setAttribute("x", wd[1].toFixed(1)); T.setAttribute("y", (wd[2] + 5).toFixed(1)); }
    }
    if (st.markD === shut + open) return;
    st.markD = shut + open;
    markEl.children[0].setAttribute("d", shut + open); markEl.children[1].setAttribute("d", shut); markEl.children[2].setAttribute("d", shut + open);
    markEl.classList.toggle("on", !!(shut + open));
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
  // shows), W = one flaperon moved up and down by hand (the movement check): the other one goes the opposite way and the sticks
  // lean along, as they're all joined (handbook, 7.3.2: only the flap lever moves both the same way). The ends' drain holes show
  // whenever they're down.
  var WALK_FLAP = 25, ROLL_DEG = 18, WIGGLE_S = 2.6;
  function walkFlap() { return WALK_FLAP * ease(st.doors.F.open); }
  // How far they're moved by hand now: 1 = the right one all the way up, -1 = the left one
  function movedRoll() { return st && st.walkCam ? ease(st.doors.W.open) * Math.sin(performance.now() / 1000 * Math.PI * 2 / WIGGLE_S) : 0; }
  function partDeg(P) { return P.kind === "wing" ? (st.flap || 0) + (st.walkCam ? walkFlap() : 0) - P.sd * ((st.ail || 0) + ROLL_DEG * movedRoll()) : (st.elev || 0); }
  function partMat(P) { return hingeTurn(P.H, partDeg(P)); }
  function movingParts(mat) { return M.moving.map(function (P) { return { m: P.m, mat: mul(mat, partMat(P)) }; }); }

  // The seals over the hinge gaps, on top of the flaperons and of the elevator: a strip glued to the skin in front of the gap, its loose back
  // part lying on the moving part. It's made anew whenever that part has moved: it bends with it and slides over it a little, so the part never rolls over it.
  // SEAL: the strip from its front edge back: from and to (feet behind the hinge line), colour, how high over the skin at both ends. A hair-thin edge, the tape with a
  // lighter crown (a little creamy on white: the user's words; deeper than the rudder's, where the sun washes it out), its clear part over the gap, and its end
  var SEAL = [[-0.08, -0.073, "#ab9f78", 0.006, 0.0085], [-0.073, -0.052, "#e4d5a6", 0.0085, 0.0095], [-0.052, -0.024, "#ebdfb8", 0.0095, 0.0095], [-0.024, -0.007, "#e4d5a6", 0.0095, 0.0085], [-0.007, 0, "#ab9f78", 0.0085, 0.006], [0, 0.0245, "#6f767d", 0.006, 0.006], [0.0245, 0.07, "#adb4ba", 0.006, 0.0045]];
  // A point on the skin d feet ahead of the hinge line, as feet out: [x, y] (tb: 1 on top, -1 underneath; own: on the moving part itself)
  function hingeSkin(F, as, d, tb, own) {
    var c = F.c(as), xa = F.hinge - d / c;
    return [F.le(as) - xa * c, F.y0 + liftOut(F, as) + tb * (F === AT ? tailHalfY(-d, as) : foilThick(xa) * F.tt * c) + 0.03 * c * 4 * xa * (1 - xa) * F.camber];
  }
  function makeSeal(P, tb) {
    var F = P.kind === "wing" ? AW : AT, N = F === AW ? 30 : 8, Q = [], I = [], n = 0, i, j, k, f, o = 0, S = { P: P, F: F, tb: tb, N: N, Q: Q, deg: null };
    SEAL.forEach(function (g) {
      var m = Math.ceil((g[1] - g[0]) / 0.009), c = hex(g[2]);
      for (k = 0; k <= m; k++, n++) { Q.push({ q: lerp(g[0], g[1], k / m), up: lerp(g[3], g[4], k / m), c: c }); if (k < m) for (i = 0; i < N; i++) { I.push([i, n], [i + 1, n], [i + 1, n + 1], [i, n], [i + 1, n + 1], [i, n + 1]); } }
    });
    if (F === AT) Q.forEach(function (q) { if (q.c[2] > q.c[0]) q.c = mix3(q.c, hex("#f2f3f1"), 0.68); else if (q.q > -0.0075) q.c = mix3(q.c, hex("#e4d5a6"), 0.5); });      // (over the elevator's thin gap its clear part, the bluish colors, hardly shows; and no dark line beside it: from far off that broke up into dots)
    f = S.f = new Float32Array((N + 1) * n * 11);
    for (i = 0; i <= N; i++) for (j = 0; j < n; j++, o += 11) for (k = 0; k < 3; k++) f[o + 6 + k] = Q[j].c[k];
    var m = S.m = { buf: gl.createBuffer(), list: gl.createBuffer(), kind: gl.UNSIGNED_SHORT, count: I.length };
    gl.bindBuffer(gl.ARRAY_BUFFER, m.buf); gl.bufferData(gl.ARRAY_BUFFER, f, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.list); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(I.map(function (q) { return q[0] * n + q[1]; })), gl.STATIC_DRAW);
    return S;
  }
  // R: the matrix its part is turned with now, deg: how far (plus = back edge down)
  function bendSeal(S, R, deg) {
    var F = S.F, tb = S.tb, sd = S.P.sd, f = S.f, L = SEAL[SEAL.length - 1][1], up = -deg * D2R * tb, o = 0, i, j, z, as;      // (up: how far the part has turned toward the strip's side)
    function own(d) { var p = hingeSkin(F, as, d, tb, true); return [R[0] * p[0] + R[4] * p[1] + R[8] * z + R[12], R[1] * p[0] + R[5] * p[1] + R[9] * z + R[13], R[2] * p[0] + R[6] * p[1] + R[10] * z + R[14]]; }
    function way(a, b) { var x = b[0] - a[0], y = b[1] - a[1], l = Math.sqrt(x * x + y * y); return [x / l, y / l]; }
    for (i = 0; i <= S.N; i++) {      // (the elevator's begins beside the open slot over the U-piece)
      as = lerp(F === AT ? ELEV.slot + 0.01 : F.inner + 0.05, F.outer - (F === AT ? 0.02 : 0.05), i / S.N); z = sd * as;
      if (F === AW && !i) { as = F.inner + 0.0225; z = sd * as; }      // (the flaperon's begins right beside the gap at its inner end)
      var A = hingeSkin(F, as, 0, tb), u = way(A, hingeSkin(F, as, -0.05, tb)), B = own(0), v = way(B, own(-0.05)), T = Math.abs(A[1] - F.y0 - liftOut(F, as) - 0.12 * F.c(as) * F.hinge * (1 - F.hinge) * F.camber),
        on = 0, off = 0, d = L, arc = up < -0.005 ? -T * up : 0, len, k = u[0] * v[1] - u[1] * v[0];
      if (F === AW && up > 0.005) { on = clamp(((B[0] - A[0]) * v[1] - (B[1] - A[1]) * v[0]) / k, -0.07, 0.03); off = ((B[0] - A[0]) * u[1] - (B[1] - A[1]) * u[0]) / k; }      // (turned up: where its skin comes up through the wing's: `on` behind the hinge line, `off` along the part)
      if (F === AT) { for (j = 0; j < 4; j++) { B = own(-d); len = Math.hypot(B[0] - A[0], B[1] - A[1]); d = Math.max(0.02, d + L - len); } B = own(-d); v = way(own(0.005 - d), own(-0.005 - d)); }      // (the elevator's front edge is thin: the strip spans the groove in front of it, and its end lies d along the elevator)
      for (j = 0; j < S.Q.length; j++, o += 11) {
        var g = S.Q[j], q = g.q, p, a = 0, e, w;
        if (F === AT && q > 0) {
          w = q / L; e = w * w; a = up * w;
          p = [0, 1].map(function (n) { return A[n] * (1 - 3 * e + 2 * e * w) + B[n] * (3 * e - 2 * e * w) + len * (u[n] * (w - 2 * e + e * w) + v[n] * (e * w - e)); }); p[2] = lerp(z, B[2], w);
        } else if (F === AW && q > 0 && q < arc) {      // (turned down: round the part's nose first)
          w = q / T; e = q / arc; a = -w;
          p = [A[0] - T * Math.sin(w) + e * (B[0] - A[0] + T * Math.sin(-up)), A[1] - tb * T * (1 - Math.cos(w)) + e * (B[1] - A[1] + tb * T * (1 - Math.cos(up))), lerp(z, B[2], e)];
        } else if (F === AW && q > (up > 0.005 ? on : 0)) { p = own(-(arc ? q - arc : off + q - on)); a = up; }
        else { p = q > 0 ? [A[0] + u[0] * q, A[1] + u[1] * q] : hingeSkin(F, as, -q, tb); p[2] = z; }
        if (on && F === AW) a = up * ease01((q - on + 0.009) / 0.018);
        e = Math.sin(a); w = tb * Math.cos(a);
        f[o] = p[0] + e * g.up; f[o + 1] = p[1] + w * g.up; f[o + 2] = p[2]; f[o + 3] = e; f[o + 4] = w;
      }
    }
    S.deg = deg; gl.bindBuffer(gl.ARRAY_BUFFER, S.m.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, f);
  }
  function drawSeals(mat, bare) {
    if (!M.seals) { M.seals = []; M.moving.forEach(function (P) { M.seals.push(makeSeal(P, 1)); }); }      // (only on top: under the tailplane the gap is open, as on N388EA)
    M.seals.forEach(function (S) { var g = partDeg(S.P); if (S.deg === null || Math.abs(g - S.deg) > 0.01) bendSeal(S, hingeTurn(S.P.H, g), g); draw(S.m, mat, PAINT); });
    if (!bare) M.moving.forEach(function (P) {      // (each flaperon's dark inner end rib, and the dark in the gap there, which draws back into the flaperon as that moves. bare: the body's walls aren't drawn, and they would hang there alone as a black line)
      if (P.rib) draw(P.rib, mul(mat, partMat(P)), PAINT);
      var k = P.gap ? 1 - ease01((Math.abs(partDeg(P)) - 0.5) / 5) : 0; if (k > 0.02) draw(P.gap, mul(mat, mul(partMat(P), new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, k, 0, 0, 0, P.s0 * (1 - k), 1]))));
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
    noFree();
    document.body.classList.remove("flying");
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    if (st) { st.queue = []; st.anim = null; }
  }

  function height() { return el && !el.hidden ? el.getBoundingClientRect().height : 0; }

  /* ---------------- each frame ---------------- */

  function kick() {
    if (!raf && el && !el.hidden && !glFailed && !LEFT.length) { lastT = performance.now(); raf = requestAnimationFrame(frame); }
  }

  function frame(now) {
    raf = 0;
    if (LEFT.length) return;                      // (the graphics card lost everything a moment ago)
    var dt = Math.max(0, Math.min(200, now - lastT)) / 1000;          // (never backward: a frame can be stamped before the loading that came ahead of it)
    lastT = now;
    var pos = st.pos, a = st.anim, moving = false;
    if (st.ride) {
      var rp0 = rideAt(st.ride.s);
      moving = Math.abs(rp0.x - pos.x) + Math.abs(rp0.y - pos.y) > 0.01;
      pos.x = rp0.x; pos.y = rp0.y; pos.alt = 0; pos.s = null; pos.hdg = rp0.hdg; pos.climb = 0;
      var fm = st.ride.film && st.ride.film.me;
      if (fm) { moving = true; pos.x = fm.x; pos.y = fm.y; pos.alt = fm.alt; pos.hdg = fm.hdg; pos.climb = 0; st.att = { hdg: fm.hdg, bank: fm.bank, pitch: fm.pitch }; }
    }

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
    if (fm) { at.hdg = fm.hdg; at.bank = fm.bank; at.pitch = fm.pitch; }
    var dip = st.dip = !airborne ? dipPose(pos.x, pos.y, at.hdg) : null;
    if (dip) elevWant = 12;
    var sk = sticks(); ailWant += ROLL_DEG * sk.roll; elevWant += (sk.pitch < 0 ? 20 : 12) * sk.pitch;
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
    var wc = st.walkCam, ww = st.walkWant, walkDone = !doorsMoving && !st.fading;
    if (wc && ww && st.walkFor !== ww && !st.fly) { st.glide = glideTo(wc, ww); st.walkFor = ww; st.walkT = 0; }
    if (st.glide && (!wc || !ww || st.fly || !st.glide.on(wc, ww))) st.glide = st.moved = null;       // (steered by hand meanwhile, or off to the cockpit part or a flight)
    if (st.fly) {                             // the free camera: it goes where you steer it
      if (FREE.step(st.fly, dt, 0.3 - GEAR)) walkDone = false;
      setFly(); if (st.next) nameIt(); st.arrived = true;
    } else if (wc && ww && (!st.hold || (st.glide && st.glide.going()))) {      // (it waits for the doors; if it was on its way already it comes to rest first)
      if (st.glide) { if (st.glide.step(wc, ww, dt, st.hold)) st.glide = null; }
      else {                                  // looking round by hand: what's left of the way, gently
        st.walkT += dt;
        var kw = k(lerp(3, 0.75, ease(clamp(st.walkT / 0.9, 0, 1))));
        wc.ang += angDiff(wc.ang, ww.ang) * kw;
        wc.dist += (ww.dist - wc.dist) * kw;
        wc.up += (ww.up - wc.up) * kw;
        for (var wi = 0; wi < 3; wi++) wc.aim[wi] += (ww.aim[wi] - wc.aim[wi]) * kw;
      }
      if (st.next && walkLeft() < st.next.near) nameIt();
      var near = Math.max(0.06, 0.09 * ww.dist);     // (close enough to have arrived: looser further away)
      var tour = st.tour;                            // at a stop on a list: stay its s seconds, then on to the next
      st.arrived = Math.abs(angDiff(wc.ang, ww.ang)) < 1.5 && Math.abs(ww.dist - wc.dist) < near && Math.abs(ww.up - wc.up) < near &&
        Math.abs(ww.aim[0] - wc.aim[0]) + Math.abs(ww.aim[1] - wc.aim[1]) + Math.abs(ww.aim[2] - wc.aim[2]) < near * 1.7;
      if (tour && !tour.held && (tour.stops.length > 1 || tour.stops[0].doors) && st.arrived) {
        if (tour.stops[0].doors && !tour.worked) { tour.worked = true; doors(tour.stops[0].doors); doorsMoving = true; }
        else {
          tour.held = true;
          if (tour.stops.length > 1) setTimeout(function onward() {
            if (!st || st.tour !== tour) return;
            if (tour.stops[0].wait && tour.stops[0].wait()) setTimeout(onward, 80); else walk(tour.stops.slice(1), true);
          }, (tour.stops[0].s || 2) * 1000);
        }
      }
      walkDone = Math.abs(angDiff(wc.ang, ww.ang)) < 0.05 && Math.abs(ww.dist - wc.dist) < 0.01 && Math.abs(ww.up - wc.up) < 0.01 &&
        Math.abs(ww.aim[0] - wc.aim[0]) + Math.abs(ww.aim[1] - wc.aim[1]) + Math.abs(ww.aim[2] - wc.aim[2]) < 0.01 && !doorsMoving && !st.fading && !st.glide;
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
    // (let go of, it comes to rest at PROP_REST, clear of the air inlets)
    var byHand = st.walkCam && !spinning && st.doors.S.open > 0, pTurn = st.doors.S.want.open === 1, pLeft = 0;
    if (byHand && pTurn) { st.propAng = (st.propAng + 1.1 * ease(st.doors.S.open) * dt) % (Math.PI * 2); st.propStop = null; }
    else if (st.walkCam && !spinning && st.propStop !== undefined) {
      if (st.propStop === null) st.propStop = st.propAng + 0.5 + (((PROP_REST - st.propAng - 0.5) % Math.PI) + Math.PI) % Math.PI;
      pLeft = st.propStop - st.propAng; if (pLeft > 4) pLeft -= Math.PI * 2;                // (never more than half a turn and a bit: past the full circle propAng starts again from 0)
      byHand = pLeft > 0.003;
      st.propAng = byHand ? st.propAng + Math.min(1.1 * dt, pLeft * k(0.45) + 0.0005) : st.propStop;
    }
    var walkMoving = !!st.walkCam && (byHand || st.doors.W.open > 0 || st.powerAt != null && st.doors.E.want.open === 1 || g5Left() > 0);
    var engineSettled = Math.abs(st.pwrWant - st.rpm) < 0.002;
    // Flaps: move toward the setting at about 15 degrees a second.
    var fd = st.flapWant - st.flap;
    st.flap = Math.abs(fd) < 15 * dt ? st.flapWant : st.flap + (fd > 0 ? 15 : -15) * dt;
    if (st.flap !== st.flapWant || !controlsSettled) engineSettled = false;

    // The cockpit with nothing moving but its screens: about 12 times a second, 30 with the engine running
    if (st.ride && st.ride.view === "pilot" && st.ride.calm && !moving && !doorsMoving && !st.partsBusy && st.drawnAs === "ride" && now - (st.lastDraw || 0) < (spinning ? 32 : 80)) { raf = requestAnimationFrame(frame); return; }
    st.drawnAs = st.ride && st.ride.view === "pilot" ? "ride" : "";
    // Nothing else moving: the propeller alone only needs about 30 frames a second.
    if (!st.drawnAs && settled && engineSettled && spinning && now - (st.lastDraw || 0) < 30) {
      raf = requestAnimationFrame(frame);
      return;
    }
    st.lastDraw = now;
    render(pos, at, c);
    if (moving || !settled || !engineSettled || spinning || navOn() || walkMoving || st.partsBusy) raf = requestAnimationFrame(frame);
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

    var film = st.ride && st.ride.film || null, py = pos.alt + GEAR;
    var ch = c.hdg * Math.PI / 180, fx = Math.cos(ch), fz = Math.sin(ch);
    var eye = [pos.x - fx * CAM_BACK, py + CAM_UP, pos.y - fz * CAM_BACK];
    var look = [pos.x + fx * 80, eye[1] + Math.tan(c.tilt * Math.PI / 180) * (CAM_BACK + 80), pos.y + fz * 80];   // tilted by c.tilt
    // The pilot's-eye view: the camera glides from behind the airplane into the left seat.
    var pe = st.povKey ? st.pov : 0, ck = !!st.ride && st.ride.view === "pilot" && !film, outCk = ck && !inBody(st.ride.cab.eye), inCab = pe > 0.85 || (ck && !outCk), bare = 0, near = 0.12;
    if (pe > 0) {
      var P = POV_AT[st.povKey], Mp = placeMatrix(pos.x, py, pos.y, at.hdg, at.pitch, at.bank), q = P.eye || PILOT_EYE;
      var ep = [Mp[0] * q[0] + Mp[4] * q[1] + Mp[8] * q[2] + Mp[12], Mp[1] * q[0] + Mp[5] * q[1] + Mp[9] * q[2] + Mp[13],
                Mp[2] * q[0] + Mp[6] * q[1] + Mp[10] * q[2] + Mp[14]];
      var turn = Math.max(P.look, P.mark === "touchdown" ? 134 - 0.62 * Math.atan(Math.tan(viewFovy() / 2) * st.aspect) * 180 / Math.PI : 0);      // (on a narrow screen a little further back, so the touchdown point is in the picture)
      var yaw = (at.hdg + st.povSide * turn) * Math.PI / 180, dn = P.down * Math.PI / 180;
      var lp = [ep[0] + Math.cos(yaw) * Math.cos(dn) * 100, ep[1] - Math.sin(dn) * 100, ep[2] + Math.sin(yaw) * Math.cos(dn) * 100];
      var e = pe * pe * (3 - 2 * pe);
      for (var ii = 0; ii < 3; ii++) { eye[ii] = lerp(eye[ii], ep[ii], e); look[ii] = lerp(look[ii], lp[ii], e); }
      // (Without the seats and the walls while you're on the way in through them; and when you look back to the right for the runway, from over there you'd lean forward to see it)
      if (inCab && !ck) bare = st.povKey === "base-key" && st.povSide > 0 ? 0.12 : vlen(vsub(eye, ep)) > 1.1 ? 0.01 : 0;
      if (inCab && !ck) near += 1.2 * clamp((vlen(vsub(eye, ep)) - 0.4) / 1.2, 0, 1);      // (and nothing that close to your eyes: the door's frame or the wing would fill the picture for a moment)
    }
    // The cockpit trainer: from where cockpit.js puts your eyes in the cabin (st.ride.cab, in the airplane's own feet).
    var cab = ck ? st.ride.cab : null;
    if (ck) {
      var Mk = placeMatrix(pos.x, py + (st.dip ? st.dip.alt : 0), pos.y, at.hdg, at.pitch + (st.dip ? st.dip.pitch : 0), at.bank + (st.dip ? st.dip.bank : 0)), e0 = cab.eye,
        cp = Math.cos(cab.pit), l0 = [e0[0] + 10 * Math.cos(cab.yaw) * cp, e0[1] + 10 * Math.sin(cab.pit), e0[2] + 10 * Math.sin(cab.yaw) * cp];
      eye = [0, 1, 2].map(function (n) { return Mk[n] * e0[0] + Mk[4 + n] * e0[1] + Mk[8 + n] * e0[2] + Mk[12 + n]; });
      look = [0, 1, 2].map(function (n) { return Mk[n] * l0[0] + Mk[4 + n] * l0[1] + Mk[8 + n] * l0[2] + Mk[12 + n]; });
    }
    if (film) { eye = film.eye; look = film.look; }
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
    if (ck) fovy = 2 * Math.atan(cab.tv); else if (film) fovy = 2 * Math.atan(film.tv);
    var inside = !!(wk && seated(wk));              // the walk-around camera has climbed into the cabin
    // Worked out for the clear part of the view (st.clear), then spread out to the whole window.
    function lens(near, far) {
      var cl = st.clear, PM = perspective(fovy, st.aspect, near, far);
      PM[0] *= cl.w / st.cssW; PM[5] *= cl.h / st.cssH;
      PM[8] = 1 - (2 * cl.x + cl.w) / st.cssW; PM[9] = (2 * cl.y + cl.h) / st.cssH - 1;
      return mul(PM, lookAt(eye, look, [0, 1, 0]));
    }
    var VP = lens(inCab ? 1 : wk ? (inside ? 0.1 : st.fly ? nearFrom(st.fly.eye) : 0.25) : outCk ? nearFrom(cab.eye) : 2, 90000), tanV = Math.tan(fovy / 2);
    st.VP = VP; st.shown = { eye: eye, look: look, tan: tanV, clear: st.clear };
    gl.uniformMatrix4fv(U.uVP, false, VP);
    gl.uniform3f(U.uCam, eye[0], eye[1], eye[2]);
    gl.uniform2f(U.uDetO, Math.floor(eye[0] / 6300) * 6300, Math.floor(eye[2] / 6300) * 6300);   // keeps the ground texture's numbers small

    // The ground, flat pictures, top one first: the runway, pavement, airport grass, fields, then the
    // sky dome (it moves with the camera, so it always looks far away). The stencil lets each spot be
    // painted only once, which is much lighter for a phone than painting them over each other.
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.enable(gl.STENCIL_TEST);
    gl.stencilFunc(gl.EQUAL, 0, 0xff);
    gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR);
    M.rwy.forEach(function (m, i) { draw(m, null, { tex: T.rwy[i], unlit: true, detail: 0.8, pave: 1 }); });
    draw(M.pave, null, { tex: T.pave, unlit: true, detail: 1, pave: 1 });
    draw(M.airport, null, { tex: T.airport, unlit: true, detail: 1.1 });
    draw(M.near, null, { tex: T.near, unlit: true, detail: 1.1 });
    draw(M.fields, null, { tex: T.fields, unlit: true, detail: 1.1 });
    draw(M.sky, new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, eye[0], 0, eye[2], 1]), { tex: T.sky, unlit: true, noFog: true });
    gl.disable(gl.STENCIL_TEST);
    gl.clear(gl.STENCIL_BUFFER_BIT);
    draw(M.lines, null, { unlit: true, detail: 0.8, pave: 0.5 });     // the painted lines, over it all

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
      if (pl) pl.mat = placeMatrix(pl.x, pl.alt + GEAR * (pl.me && film ? film.me.size : 1), pl.y, pl.hdg, pl.pitch, pl.bank);
    });
    if (film) for (var fi = 0; fi < 12; fi++) planes[0].mat[fi] *= film.me.size;      // (drawn larger the further away it is, or you couldn't see it)
    st.me = planes[0].mat;

    // Is something of this size (feet round its middle) in the picture? Not behind you, nor past a side of the window
    function inView(x, y, z, r) {
      var w = VP[3] * x + VP[7] * y + VP[11] * z + VP[15];
      if (w < -r) return false;
      return [0, 1].every(function (k) {
        var c = VP[k] * x + VP[4 + k] * y + VP[8 + k] * z + VP[12 + k];
        return [1, -1].every(function (s) { return w + s * c > -r * Math.hypot(VP[3] + s * VP[k], VP[7] + s * VP[4 + k], VP[11] + s * VP[8 + k]); });
      });
    }
    // Airplanes tied down on the south ramp, when you're within 3,000 ft and they (or their shadows) are in the picture
    var parked = PARKED.filter(function (p) { var dx = p[0] - eye[0], dz = p[1] - eye[2]; return dx * dx + dz * dz < 9e6 && inView(p[0], 4, p[1], 45); })
      .map(function (p) { return { m: M.parked[PARKED.indexOf(p) % 3 ? 0 : 1], sh: M.cessna.shadow, alt: 0, mat: placeMatrix(p[0], GEAR, p[1], p[2], 0, 0) }; });

    // Shadows (each pixel darkened once).
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
    gl.enable(gl.STENCIL_TEST);
    gl.stencilFunc(gl.EQUAL, 0, 0xff);
    gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR);
    if (film) { gl.disable(gl.STENCIL_TEST); paintGround(film.paint); gl.enable(gl.STENCIL_TEST); }
    draw(M.bshade, null, { unlit: true, tint: [0, 0, 0, 0.27] });
    planes.concat(parked).forEach(function (pl) {
      if (!pl) return;
      var fade = clamp(1 - pl.alt / 1200, 0, 1);
      if (fade > 0) draw(pl.sh || pl.m.shadow || pl.m, mul(FLATTEN, pl.mat), { unlit: true, tint: [0, 0, 0, 0.3 * fade] });
      if (fade > 0 && pl.me) movingParts(pl.mat).forEach(function (q) { draw(q.m, mul(FLATTEN, q.mat), { unlit: true, tint: [0, 0, 0, 0.3 * fade] }); });
    });
    gl.disable(gl.STENCIL_TEST);
    // ... and a soft dark patch where your tires, and in the walk-around the chocks, stand on the ground
    if (planes[0].alt < 0.6) {
      var CT = { tex: T.soft, texAlpha: true, unlit: true, tint: [0, 0, 0, 1 - planes[0].alt / 0.6] };
      draw(M.touch, planes[0].mat, CT);
      if (st.walkCam) [["R", "X"], ["L", "Y"]].forEach(function (q) { var z = ease(st.doors[q[1]].open); if (z < 1) draw(M.touchC[q[0]], planes[0].mat, { tex: T.soft, texAlpha: true, unlit: true, tint: [0, 0, 0, 1 - z] }); });
    }
    gl.disable(gl.BLEND);

    // Buildings, trees, signs, airplanes.
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    draw(M.stat, null);
    parked.forEach(function (pl) { draw(pl.m, pl.mat, PAINT); });
    drawTrees(VP, eye);
    draw(M.quarry, null, { fogDist: QUARRY_FOG });
    draw(M.signs, null, { tex: T.sign, unlit: true });
    var glassAt = [], signAt = [];
    planes.forEach(function (pl) {
      if (!pl || (pl.me && inCab)) return;                       // (from the seat, it's drawn last)
      if (pl.me) { myAirplane(pl); myDoors(pl); } else draw(pl.m, pl.mat, PAINT);
    });
    // Your airplane with its cabin, seen through the glass or from inside
    function myAirplane(pl) {
      var eL = ck ? cab.eye : inCab ? PILOT_EYE : wk ? [Math.cos(wk.ang * D2R) * wk.dist, wk.up - GEAR, Math.sin(wk.ang * D2R) * wk.dist] : [-CAM_BACK, CAM_UP, 0];
      draw(pl.m, pl.mat, PAINT);
      Object.keys(M.doorway).forEach(function (k) { if (st.doors[k].open < 0.01) draw(M.doorway[k], pl.mat, PAINT); });
      ROOF_LOOK = inside ? 0 : ease01((eye[1] - pl.mat[13] - 1.9) / 0.6);
      drawCabin(pl.mat); drawPanel(pl.mat, vlen(eL) < 9, eL, tanV);
      if (inside) draw(M.rim, pl.mat, { gloss: 0.4 });      // (the roof window's rubber rim: from outside its painted border runs straight into dark glass)
      draw(hasRod(T.regTail) ? M.bellyRod : M.finWhips, pl.mat);
      draw(M.lining, pl.mat);
    }
    function myDoors(pl) {
      Object.keys(M.doors).forEach(function (k) {
        var Dm = M.doors[k], D = st.doors[k];
        var dm = mul(pl.mat, hingeTurn(Dm.H, Dm.sign * Dm.open * ease(D.open))), pk = ease(D.handle), rm = shift(0, 0, 0);
        draw(Dm.m, dm, PAINT, dm);
        var po = ease(st.doors.H.open); draw(Dm.pin1, po ? mul(dm, shift(Dm.pinV[0] * po, Dm.pinV[1] * po, Dm.pinV[2] * po)) : dm, PAINT, dm);      // (the front hinge's pin, slid out for the bonus)
        draw(Dm.lin, dm, RUBBER, dm);
        Dm.pull.forEach(function (v, i) { rm[i] += pk * v; }); draw(Dm.rd, mul(dm, rm), PAINT, dm);      // (its lock rods' ends: the handle pulls them in)
        if (!inCab) signAt.push({ m: Dm.mk, mat: dm, nor: dm });
        draw(Dm.hm, mul(dm, hingeTurn(Dm.HH, 90 * pk)));
        glassAt.push({ m: Dm.g, mat: dm, nor: dm, h: k === "R" ? 1 : 0 });
      });
    }
    function moving() { movingParts(planes[0].mat).forEach(function (q) { draw(q.m, q.mat, PAINT); }); drawSeals(planes[0].mat, bare); }
    if (!inCab) moving();
    // A soft glow of light at p on your airplane (its own feet), s feet round: a square that always faces you, half a foot toward you
    function shine(p, s, col, a) {
      var m = planes[0].mat, c = [0, 1, 2].map(function (n) { return m[n] * p[0] + m[4 + n] * p[1] + m[8 + n] * p[2] + m[12 + n]; }), d = vsub(eye, c), L = vlen(d); d = norm3(d);
      var R = norm3(cross3([0, 1, 0], d)), Q = cross3(d, R), t; if (st.walkCam) s *= clamp(L / 14, 0.12, 1); t = Math.min(0.5, L / 2, s * 0.4);
      draw(M.halo, new Float32Array([R[0] * s, R[1] * s, R[2] * s, 0, Q[0] * s, Q[1] * s, Q[2] * s, 0, d[0], d[1], d[2], 0, c[0] + d[0] * t, c[1] + d[1] * t, c[2] + d[2] * t, 1]),
           { tex: T.halo, texAlpha: true, unlit: true, noFog: true, tint: [col[0], col[1], col[2], a] });
    }
    if (M.brake && planes[0].me && !inCab) {                 // the airbrakes, up by how far they're out
      [["L", 1], ["R", -1]].forEach(function (q) {
        var bm = new Float32Array(planes[0].mat), e = ease(st.doors.B.open); for (var i = 0; i < 3; i++) bm[12 + i] += bm[4 + i] * BRAKE_UP * e + bm[8 + i] * q[1] * BRAKE_IN * e;
        draw(M.brake[q[0]], bm, PAINT);
      });
      // The oil door swings forward on its hinge. Through it you see what's behind (as in the fuel filler: wiped away there, then drawn), then the tank's cap and the dipstick come out
      draw(M.oil.flap, mul(planes[0].mat, hingeTurn(OIL.H, OIL_OPEN * ease(st.doors.O.open))), PAINT);
      if (st.doors.O.open > 0) {
        draw(M.oil.tape, planes[0].mat, PAINT); draw(M.oil.tape2, mul(planes[0].mat, hingeTurn(OIL.H, OIL_OPEN * ease(st.doors.O.open))), PAINT);
        var oh = planes[0].mat, od = lerp(0.62, 1.12, ease(st.peek || 0)), ob = { tint: [od, od, od, 1], gloss: 0.25 }, os = st.doors.D.open, oc = oilCapMat(os);
        gl.enable(gl.STENCIL_TEST); gl.clear(gl.STENCIL_BUFFER_BIT); gl.stencilFunc(gl.ALWAYS, 1, 0xff); gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
        draw(M.oil.lid, oh, { unlit: true });
        gl.stencilFunc(gl.EQUAL, 1, 0xff); gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP); gl.depthFunc(gl.ALWAYS); gl.depthRange(1, 1);
        draw(M.oil.lid, oh, { unlit: true });
        gl.depthFunc(gl.LESS); gl.depthRange(0, 1);
        draw(M.oil.bay, oh, ob); draw(M.oil.pics, oh, { tex: T.marks, tint: ob.tint });
        gl.disable(gl.STENCIL_TEST);
        draw(M.oil.stick, mul(oh, stickOutMat(os)), { tint: ob.tint.map(function (q) { return lerp(q, 1, clamp(os * 1.6 - 0.6, 0, 1)); }) });
        if (oc[1] > 0) {
          if (oc[1] < 1) { gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); }
          var ol = lerp(od, 1, clamp(os * 4 - 0.7, 0, 1)); draw(M.oil.cap, mul(oh, oc[0]), { tint: [ol, ol, ol, oc[1]], gloss: 0.5 }); gl.disable(gl.BLEND);
        }
      } else draw(M.oil.gap, planes[0].mat, PAINT);
      if (st.doors.G.handle > 0) {                    // the fuel sampler: its yellow parts, then the fuel and the clear tube over them
        var ga = ease(st.doors.G.handle), gs = samplerAt(st.doors.G.open), gm = mul(planes[0].mat, gs.body), gf = new Float32Array(gs.body);
        gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
        draw(M.sampler.solid, gm, { tint: [1, 1, 1, ga], gloss: 0.3 }); draw(M.sampler.pin, mul(planes[0].mat, gs.pin), { tint: [1, 1, 1, ga], gloss: 0.3 });
        gl.depthMask(false);
        if (gs.fuel > 0) { gf[5] = SAMP.L * gs.fuel; gf[13] -= SAMP.L - 0.012; draw(M.sampler.fuel, mul(planes[0].mat, gf), { tint: [1, 1, 1, ga * 0.72], gloss: 0.8 }, gm); }
        draw(M.sampler.glass, gm, { tint: [1, 1, 1, ga * 0.2], gloss: 1 });
        gl.depthMask(true); gl.disable(gl.BLEND);
      }
      draw(M.filler.cap, mul(planes[0].mat, capMat()));
      if (st.doors.C.open > 0) {                    // (a cap that's only loosened still fills the neck)
        // where you see the lid: everything behind it is wiped away, then the pipe and the fuel are drawn there
        gl.enable(gl.STENCIL_TEST); gl.clear(gl.STENCIL_BUFFER_BIT); gl.stencilFunc(gl.ALWAYS, 1, 0xff); gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
        draw(M.filler.lid, planes[0].mat, { unlit: true });
        gl.stencilFunc(gl.EQUAL, 1, 0xff); gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP); gl.depthFunc(gl.ALWAYS); gl.depthRange(1, 1);
        draw(M.filler.lid, planes[0].mat, { unlit: true });
        gl.depthFunc(gl.LESS); gl.depthRange(0, 1);
        draw(M.filler.well, planes[0].mat, { unlit: true });
        gl.disable(gl.STENCIL_TEST);
      }
      if (navOn()) {                               // the lights on: steady colour, white strobe double-flashing
        var tf = (performance.now() / 1000) % 1.3, flash = tf < 0.07 || (tf > 0.18 && tf < 0.25);
        M.nav.forEach(function (N) { draw(N.glow, planes[0].mat, { unlit: true }); });
        gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE); gl.depthMask(false);
        M.nav.forEach(function (N, i) { shine(N.c, i < 2 ? 1.5 : 1, N.on, 0.8); if (flash) shine(N.c, i < 2 ? 2.6 : 1.9, [1, 1, 1], 0.95); });       // (the tail's smaller: it's nearer to you)
        gl.depthMask(true); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.BLEND);
      }
      if (landOn()) {
        draw(M.land.glow, planes[0].mat, { unlit: true });
        gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE); gl.depthMask(false);
        var lm = planes[0].mat, lp = M.land.c, lf = st.walkCam ? clamp((vlen([0, 1, 2].map(function (n) { return eye[n] - lm[n] * lp[0] - lm[4 + n] * lp[1] - lm[8 + n] * lp[2] - lm[12 + n]; })) - 8) / 18, 0, 1) : 0; shine(M.land.c, lerp(0.75, 1.5, lf), mix3(M.land.on, [1, 1, 1], lf), lerp(0.8, 0.95, lf)); if (lf) shine(M.land.c, 0.4, [1, 1, 1], lf);
        gl.depthMask(true); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.BLEND);
      }
    }
    // Chocks and ropes, while they're still there
    if (st.walkCam && planes[0].me) [["R", "X"], ["L", "Y"], ["T", "T"]].forEach(function (q) {
      var z = ease(st.doors[q[1]].open); if (z >= 1) return;
      if (z > 0) { gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); }
      draw(M.gg[q[0]], planes[0].mat, { tint: [1, 1, 1, 1 - z] }); if (z > 0) gl.disable(gl.BLEND);
    });
    function myWindows() {
      var ga = inside ? 0.28 : 0.72, tg = null, tr = null;              // lighter from inside, so you can see out. From outside nearly black, as on the real one (tg: how much darker than their own colors, tr: the roof window's), and evening out over the last few inches on the way in through a door
      if (!inside) (function () {
        var m = planes[0].mat, e = [eye[0] - m[12], eye[1] - m[13], eye[2] - m[14]], q = [0, 4, 8].map(function (k) { return e[0] * m[k] + e[1] * m[k + 1] + e[2] * m[k + 2]; }), k = q[0] > -0.6 && q[0] < 4 && q[1] < 2 ? 1 - ease01((BODY_F.how(q[0], q[1], q[2]) - 0.98) / 0.2) : 0;
        ga = lerp(ga, 0.28, k); tg = [lerp(0.4, 1, k), lerp(0.43, 1, k), lerp(0.49, 1, k), ga]; tr = [lerp(0.8, 1, k), lerp(0.82, 1, k), lerp(0.86, 1, k), lerp(0.86, 0.45, k)];
      })();
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
      gl.depthMask(false);
      var gm = planes[0].mat, near = (eye[0] - gm[12]) * gm[8] + (eye[1] - gm[13]) * gm[9] + (eye[2] - gm[14]) * gm[10] > 0 ? 1 : 0;
      // (the far side first. First how far away each spot of a sheet is, then its color: its own far edge doesn't show through it like scales)
      [1 - near, near].forEach(function (h) {
        gl.colorMask(false, false, false, false); gl.depthMask(true); draw(M.glass[h], gm); gl.colorMask(true, true, true, true); gl.depthMask(false);
        gl.depthFunc(gl.LEQUAL); draw(M.glass[h], gm, { tint: tg || [1, 1, 1, ga], gloss: inside ? 0 : 2 }); gl.depthFunc(gl.LESS);
        glassAt.forEach(function (q) { if (q.h === h) draw(q.m, q.mat, { tint: tg || [1, 1, 1, ga], gloss: inside ? 0 : 2 }, q.nor); });
        draw(M.shieldDots[h], gm, { tex: T.dots, texAlpha: true, tint: inside ? [4.5, 4.7, 4.4, 1] : [2.4, 2.7, 3, 1] });
        if (h !== near) { draw(M.roofGlass, planes[0].mat, { tint: tr || [1, 1, 1, 0.45], gloss: inside ? 0 : 2 }); draw(M.roofDots, planes[0].mat, { tex: T.dots, texAlpha: true, tint: inside ? null : [2.4, 2.7, 3, 1] }); }      // (darker than the others)
      });
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }

    // The chain-link fence: see-through wire, blended over what's behind it (the screen's own
    // alpha is left alone, so the page never shows through).
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
    gl.depthMask(false);
    draw(M.fence, null, { tex: T.fence, texAlpha: true, tint: [0.92, 0.92, 0.92, 1] });
    if (!inCab) drawLabels(planes[0].mat);           // the labels in the cabin
    gl.depthMask(true); gl.disable(gl.BLEND);
    // The propeller, and the windows: tinted, a little see-through (from outside; inside, you look out through them)
    if (!inCab) { myProp(); myWindows(); }
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); gl.depthMask(false);
    if (!inCab && !inside) draw(M.reg, planes[0].mat, { tex: T.reg, texAlpha: true });      // your tail number
    if (!inCab && !inside) draw(M.logo, planes[0].mat, { tex: T.logo, texAlpha: true });    // the ALPHA trainer logo
    signAt.forEach(function (q) { draw(q.m, q.mat, { tex: T.logo, texAlpha: true }, q.nor); });     // which way the doors' handles turn
    if (!inCab && !inside) { gl.enable(gl.CULL_FACE); gl.cullFace(gl.FRONT); draw(M.marks, planes[0].mat, { tex: T.marks, texAlpha: true }); gl.disable(gl.CULL_FACE); }   // the other lettering and stickers (not from behind: past the body's outline they'd show as dark dashes)
    if (!inCab && !inside) draw(M.roofStick, planes[0].mat, { tex: T.roofStick, texAlpha: true });   // the parachute stickers
    if (!inCab && !inside) draw(M.fuelSign, planes[0].mat, { tex: T.fuelSign, texAlpha: true });   // what fuel it takes
    gl.depthMask(true);
    gl.disable(gl.BLEND);


    // From inside it: your own airplane last, on a fresh depth buffer of its own (so the cabin right
    // in front of you and the airport miles away are both drawn cleanly).
    if (inCab) {
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.uniformMatrix4fv(U.uVP, false, lens(near, 300));
      inside = true;
      if (bare) {                                                // (only the wing and the frames of the doors' windows, and the walls see-through)
        draw(M.wingOnly, planes[0].mat); moving(); Object.keys(M.doors).forEach(function (k) { var q = M.doors[k]; draw(q.lin, planes[0].mat, RUBBER); });
        gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); 
        gl.colorMask(false, false, false, false); draw(M.lining, planes[0].mat); gl.colorMask(true, true, true, true); gl.depthFunc(gl.LEQUAL);      // (only the nearest part of them)
        draw(M.lining, planes[0].mat, { tint: [1, 1, 1, bare] }); gl.depthFunc(gl.LESS); gl.disable(gl.BLEND);
      } else { myAirplane(planes[0]); myDoors(planes[0]); moving(); }
    }

    // Your propeller: solid blades while it's still or the starter turns it. From idle up a see-through blur, the blades a soft smear in it.
    function myProp() {
      var me = planes[0].mat, blur = clamp((st.rpm - 0.08) / 0.12, 0, 1), q;
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
      gl.depthMask(false);
      if (blur > 0) draw(M.disc, mul(me, hubSpin(0)), { tex: T.blur, texAlpha: true, unlit: true, tint: [1, 1, 1, (0.2 + 0.2 * blur + 0.15 * clamp(st.rpm, 0, 1)) * (inCab ? 0.7 : 1)] });
      if (blur === 0) { gl.disable(gl.BLEND); gl.depthMask(true); }            // standing still or slow: solid
      if (blur < 1) draw(M.slots, mul(me, hubSpin(st.propAng)), { tint: [1, 1, 1, 1 - blur] });
      if (blur < 1) draw(M.blade, mul(me, hubSpin(st.propAng)), { tint: [1, 1, 1, 1 - blur], gloss: 1.6 });
      for (q = -6; blur > 0 && q < 7; q++) draw(M.smear, mul(me, hubSpin(st.propAng + 0.045 * q)), { tint: [1, 1, 1, 0.05 * (1 - Math.abs(q) / 7) * blur], gloss: 1.6 });
      if (blur === 0) { gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); gl.depthMask(false); }
      if (blur < 0.5) draw(M.bladeMarks, mul(me, hubSpin(st.propAng)), { tex: T.marks, texAlpha: true, tint: [1, 1, 1, 1 - 2 * blur], gloss: 0.6 });
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
    if (inCab) myProp();
    if (inCab && !bare) {
      myWindows();
      gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); gl.depthMask(false);
      drawLabels(planes[0].mat);
      gl.depthMask(true); gl.disable(gl.BLEND);
    }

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
    drawMark(wk && !covered() && st.mark, wk ? Mw : null, VP, tanV);
    if (wk && st.tagFn) { var tn = st.tagFn(); if (hintEl.textContent !== tn) hintEl.textContent = tn; }
    planes.slice(1).forEach(function (pl, n) {
      pin(st.tags[n], pl && pe <= 0.6 ? pl.x : null, pl ? pl.alt + GEAR + 8 : 0, pl ? pl.y : 0);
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
    } else if (taxi) box = { x0: -4500, x1: 4500, y0: -2500, y1: 1600 };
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
    // Pavement in grey, buildings in black.
    var pave = [], bldg = BUILDINGS.map(function (r) {
      var q = r[6] === "p" ? POLY[r[8]] : [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]];
      return q.map(function (p, i) { return (i ? "L" : "M") + Math.round(p[1]) + "," + Math.round(-p[0]); }).join("") + "Z";
    });
    PAVEMENT.forEach(function (grp) {
      var rings = grp[1];
      var d = rings.map(function (ring) {
        var s2 = "";
        for (var k = 0; k < ring.length; k += 2) s2 += (k ? "L" : "M") + Math.round(ring[k + 1]) + "," + Math.round(-ring[k]);
        return s2 + "Z";
      }).join("");
      pave.push(d);
    });
    out.push('<path d="' + pave.join("") + '" fill="' + DIAG.pave + '" stroke="' + DIAG.pave + '" stroke-width="3" fill-rule="evenodd"/>');
    out.push('<path d="' + bldg.join("") + '" fill="' + DIAG.bldg + '"/>');
    // The runway, its numbers at each end
    out.push('<rect x="-75" y="' + (-HALF) + '" width="150" height="' + RWY_LEN + '" fill="' + DIAG.rwy + '"/>');
    // (in the pattern view, beside the runway on the side away from the pattern line)
    var numOff = taxi ? 196 : fs * 0.2, numSide = taxi ? 0 : -(rw.side > 0 ? 1 : -1) * fs * 0.9;
    text({ x: -HALF - numOff, y: numSide }, "36", { size: taxi ? 1.05 : 0.8 });
    text({ x: HALF + numOff, y: numSide }, "18", { size: taxi ? 1.05 : 0.8 });

    if (live) {
      // Names of the taxiways you use (each lights up as you reach it)
      text({ x: (rw.exit + B3_X) / 2, y: TAXI_Y }, "B", { size: 0.9, dx: fs * 0.8, id: "tm-B" });
      text({ x: B3_X, y: (TAXI_Y + ALPHA_Y) / 2 }, "B3", { size: 0.8, dy: -fs * 0.85, id: "tm-B3" });
      text({ x: (B3_X + HANGAR_ROW_X) / 2, y: ALPHA_Y }, "A", { size: 0.9, dx: -fs * 0.8, id: "tm-A" });
      text({ x: rw.exit, y: -300 }, "B4", { size: 0.8, dy: fs * 0.9, id: "tm-B4" });
      text({ x: HANGAR_ROW_X - 130, y: PARK_Y - 330 }, "T-hangars", { size: 0.62, dy: fs * 0.75, id: "tm-H" });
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
      [[2000, ALPHA_Y], [-2000, ALPHA_Y]].forEach(function (a) { text({ x: a[0], y: a[1] }, "A", { size: 0.9, dx: -fs * 0.9 }); });
      [[2000, TAXI_Y], [-2000, TAXI_Y]].forEach(function (a) { text({ x: a[0], y: a[1] }, "B", { size: 0.9, dx: fs * 0.1 }); });
      text({ x: -2250, y: CHARLIE_Y }, "C", { size: 0.9, dx: fs * 0.8 });
      ["B7", "B6", "B5", "B4", "B3", "B2", "B1"].forEach(function (nm, i) {
        text({ x: CONNECTORS[i], y: -290 }, nm, { size: 0.62, dy: i === 6 ? fs * 0.75 : -fs * 0.62, col: nm === "B4" || nm === "B3" ? DIAG.route : DIAG.ink });
      });
      text({ x: 1900, y: 250 }, "FAA: 7002 × 150", { size: 0.62, rot: -90, weight: 600 });
      text({ x: 1420, y: -1850 }, "HANGARS", { size: 0.62 });
      text({ x: -19, y: -1088 }, "TWR", { size: 0.55, dx: fs * 1.3, dy: fs * 0.3 });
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
                 [DIP_WAY[0].x, ALPHA_Y, "Left turn: south on Alpha", "tm-A"],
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

  window.ChairFlyingScene = { prepare: prepare, whenReady: whenReady, start: start, go: go, back: back, place: place, runwayTraffic: setRunwayTraffic, hide: hide, height: height, diagram: diagram,
    taxiMap: taxiMap, walk: walk, doors: doors, ride: ride, rideTo: rideTo, strip: strip, project: project, aboard: inBody, lever: lever, flapMark: flapMark, spotAt: spotAt, way: way, sight: sight, others: others, shownFrom: shownFrom,
    // for testing only (_way: is the walk from one spot to another clear, and if not, by which point does it go?)
    _state: function () { return st; }, _in: function (a) { return seated(a ? fit(WALK[a]) : st.walkCam); }, _way: function (a, b) { var p = fit(WALK[a]), q = fit(WALK[b]), v; if (wayClear(p, q)) return "clear"; v = viaFor(p, q); return v ? eyeOf(v).map(function (n) { return +n.toFixed(1); }) : "STUCK " + inBody(eyeOf(p)) + inBody(eyeOf(q)); } };

  if (window.document) window.addEventListener("load", function () { setTimeout(ask, 400); });
  else self.onmessage = function (e) { helper(e.data); };
})();
