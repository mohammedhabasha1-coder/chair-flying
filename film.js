/*
  CHAIR FLYING - the short films in the takeoff briefing: our airplane takes off, and the engine quits.
  "low": it quits below 1,000 ft above the ground, and we land on the runway that's left, or within 30 degrees of it.
  "high": it quits above that, and we turn back and land on the runway.

  The flight is worked out here step by step (speed, climb, turns), in feet along the takeoff direction (u), to the
  right of it (v) and above the ground (h). Then a film clock runs through it: PARTS says how long each part lasts, one
  part for each thing Robert says. scene.js draws what at() gives back (film: ...), cockpit.js runs the clock and writes
  the words on it. The runway comes from scene.js (strip), nothing about it is typed in here.
*/
(function () {
  "use strict";
  var D2R = Math.PI / 180, KT = 1.688;
  var FIELD = 589, LIMIT = 1000;                      // field elevation, and the height that decides (feet)
  var CLIMB = 8.9, GLIDE = -3.9;                      // degrees: Vy 76 at about 1,200 ft a minute; 15 to 1 at 69 knots (the handbook's best glide)
  var QUIT = { low: 300, high: 1100 };                // how high it is when the engine quits
  var REACH = 15 * QUIT.low;                          // how far it can glide from there: the size of the 30 degree area
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }

  // len: how much runway there is from where we start. Returns the flight: a sample every DT seconds, and when things happen
  var DT = 0.05;
  function fly(kind, len) {
    var S = [], at = {}, t = 0, q = { u: 0, v: 0, h: 0, hd: 0, V: 0, g: 0, bank: 0, pitch: 0, flap: 1, rpm: 1 }, down = 0.55 * len;
    function to(k, want, rate) { var d = want - q[k], m = rate * DT; q[k] += clamp(d, -m, m); }
    while (t < 400) {
      S.push({ u: q.u, v: q.v, h: q.h, hd: q.hd, V: q.V, bank: q.bank, pitch: q.pitch, flap: q.flap, rpm: q.rpm });
      if (at.down === undefined && at.quit === undefined && q.h >= QUIT[kind]) at.quit = t;
      var since = at.quit === undefined ? -1 : t - at.quit, turn = 0, g = 0;
      if (at.down !== undefined) {                                                        // on the wheels again: slowing down to a stop
        q.g = 0; to("bank", 0, 30); to("pitch", 0, 3); q.V = Math.max(0, q.V - 6.5 * DT); if (!q.V && at.stop === undefined) { at.stop = t; } if (at.stop !== undefined && t > at.stop + 2) break;
      } else if (since < 0) {
        if (q.V < 50 * KT && q.h === 0) q.V += 5.5 * DT;
        else { if (at.off === undefined) at.off = t; to("V", 76 * KT, 5); to("g", CLIMB, 3); to("pitch", CLIMB, 4); if (q.V > 60 * KT) q.flap = 0; }
      } else {
        q.rpm = 0.1;                                                                       // (the propeller only turns in the wind now)
        to("V", 69 * KT, 4); g = GLIDE;
        if (kind === "high" && since > 3.5) {
          if (at.turn === undefined) at.turn = t;
          turn = clamp(3 * (180 + clamp(q.v * 0.07, -35, 35) - q.hd), -38, 38);
          if (q.hd > 100) turn = clamp(turn, -30, 38);
          if (at.back === undefined && q.hd > 180) at.back = t;
          if (at.back !== undefined && Math.abs(q.v) < 260) { g = -clamp(Math.atan2(q.h, Math.max(200, q.u - down)) / D2R, 3.5, 9.5); q.flap = q.h < 700 ? 2 : 0; to("V", 58 * KT, 1.5); }
        }
        if (kind === "low" && since > 5) { g = -7; q.flap = 2; to("V", 58 * KT, 1.5); }
        if (q.h < 32) { g = -1.1 - 5 * q.h / 32; to("V", 48 * KT, 6); }
        to("bank", turn, 28); to("g", g, q.h < 32 ? 9 : 4.5);
        to("pitch", q.h < 32 ? 4 : q.g * 0.9 - 0.5, 6);
        q.hd += 32.2 * Math.tan(q.bank * D2R) / Math.max(60, q.V) / D2R * DT;
        if (q.h <= 0.05) { at.down = t; q.h = 0; if (kind === "high") q.hd = 180; }
      }
      q.u += q.V * Math.cos(q.g * D2R) * Math.cos(q.hd * D2R) * DT; q.v += q.V * Math.cos(q.g * D2R) * Math.sin(q.hd * D2R) * DT;
      q.h = Math.max(0, q.h + q.V * Math.sin(q.g * D2R) * DT); t += DT;
    }
    at.end = t; return { S: S, at: at };
  }

  // A smooth line through points [[x, y, y2 ...]], that never overshoots them
  function curve(K) {
    var n = K.length, m = K[0].length - 1, T = K.map(function (k, i) {
      return k.slice(1).map(function (y, j) {
        if (!i || i === n - 1) return 0;
        var a = (y - K[i - 1][j + 1]) / (k[0] - K[i - 1][0]), b = (K[i + 1][j + 1] - y) / (K[i + 1][0] - k[0]); return a * b <= 0 ? 0 : 2 * a * b / (a + b);
      });
    });
    return function (x) {
      var i = 0, o = [], j, d, s, a, b; x = clamp(x, K[0][0], K[n - 1][0]); while (i < n - 2 && x > K[i + 1][0]) i++;
      d = K[i + 1][0] - K[i][0]; s = (x - K[i][0]) / d;
      for (j = 0; j < m; j++) { a = K[i][j + 1]; b = K[i + 1][j + 1]; o.push((1 + 2 * s) * (1 - s) * (1 - s) * a + s * (1 - s) * (1 - s) * d * T[i][j] + s * s * (3 - 2 * s) * b + s * s * (s - 1) * d * T[i + 1][j]); }
      return o;
    };
  }

  // How long each part lasts (seconds): the takeoff and the climb; the engine quits, the nose goes down; the landing
  var PARTS = { low: [8.1, 6.1, 10.5], high: [6.6, 6.1, 14] };

  // run: from scene.js: x (where we line up), dir (1 = off to the north, -1 = to the south), end (feet from there to the runway's end), begin (and to its other end, behind us), side (1: the pattern is to the right)
  function make(kind, run) {
    var F = fly(kind, run.end), A = F.at, P = PARTS[kind], T = [0, P[0], P[0] + P[1], P[0] + P[1] + P[2]], total = T[3];
    var clock = curve(kind === "low" ? [[0, 6], [2.2, A.off - 1], [T[1], A.quit], [T[2], A.quit + 6.5], [T[3] - 2.6, A.down], [T[3], A.stop + 1]]
      : [[0, A.off - 3], [T[1], A.quit], [T[2], A.quit + 4], [T[2] + 6, A.back + 3], [T[3] - 2.4, A.down], [T[3], A.stop + 1]]);
    var q0 = sample(A.quit), halt = sample(A.stop).u;
    // The camera, by film time: how much it goes along with the airplane (1: all the way), then its place and the spot it looks at: u, v, h
    var cam = curve(kind === "low"
      ? [[0, 1, -260, 40, 95, 420, 0, 20], [3, 1, -330, 40, 190, 600, 0, 60], [T[1], 1, -520, 30, 420, 900, 0, 120], [T[2], 0.8, q0.u * 0.2 - 900, 0, 1100, q0.u * 0.2 + 1500, 0, 0], [T[2] + 2, 0, q0.u - 2400, 0, 2600, q0.u + 1700, 0, 0], [T[2] + 5.6, 0, q0.u - 2300, 0, 2550, q0.u + 1800, 0, 0], [total, 1, -1000, 0, 620, 500, 0, 0]]
      : [[0, 1, -300, 40, 150, 500, 0, 60], [3, 1, -700, 0, 700, 900, 0, 300], [T[1], 1, -1300, 0, 1500, 900, 0, 700], [T[2], 0.9, -900, 0, 1700, 1700, 0, 500], [T[2] + 6, 0, run.end * 0.42, 0, 1700, run.end * 1.02, 250, 200], [total, 0, halt - 900, 0, 560, halt + 900, 0, 0]]);
    function sample(t) {
      var i = clamp(t / DT, 0, F.S.length - 1.001), n = Math.floor(i), a = F.S[n], b = F.S[n + 1], o = {}; for (var k in a) o[k] = lerp(a[k], b[k], i - n); o.flap = a.flap; o.rpm = a.rpm; return o;
    }
    function X(u) { return run.x + run.dir * u; } function Z(v) { return run.dir * sd * v; }
    var sd = kind === "high" ? run.side : 1;      // (sd: which way it turns back, 1 right, -1 left: the side the traffic pattern is on)
    // The picture at film time f
    function at(f) {
      var t = clock(f)[0], q = sample(t), c = cam(f), w = c[0], eye = [q.u * w + c[1], q.v * w + c[2], c[3]], look = [q.u * w + c[4], q.v * w + c[5], c[6]], dist = Math.hypot(eye[0] - q.u, eye[1] - q.v, eye[2] - q.h), tv = 0.42;
      var size = clamp(0.1 * 2 * tv * dist / 34, 1, 8.5), quit = t >= A.quit, paint = [], words = [], pu = 0.5 + 0.5 * Math.cos(f * 4);
      var show = smooth((f - T[1] - 0.6) / 0.8), wide = smooth((f - T[2]) / 0.8), i, a, b;
      function flat(u, v, l, wd, turn, col) { paint.push({ quad: [X(u), Z(v), l, wd, (run.dir > 0 ? 0 : 180) + turn], tint: col }); }
      var G = [0.24, 0.86, 0.5], Y = [1, 0.83, 0.25];
      if (kind === "low") {
        a = clamp(q0.u, 0, run.end);
        if (show > 0) {                                                                    // the runway that's left
          flat(a, 0, run.end - a, 150, 0, G.concat((0.34 + 0.12 * pu) * show));
          words.push({ at: [X(run.end - (run.end - a) * 0.28), 0, 0], text: "The runway that's left", col: "g", a: show });
        }
        if (wide > 0) {                                                                    // and 30 degrees to each side, as far as you could glide
          paint.unshift({ fan: [X(q0.u), 0, REACH, run.dir > 0 ? 0 : 180], tint: Y.concat(0.26 * wide) });
          [-30, 0, 30].forEach(function (d) { if (d) flat(q0.u, 0, REACH, 22, d, Y.concat(0.95 * wide)); });
          for (i = -30; i < 30; i += 2.5) { b = (i + 1.25) * D2R; flat(q0.u + REACH * Math.cos(i * D2R), REACH * Math.sin(i * D2R), REACH * 2.5 * D2R * 1.02, 22, i + 91.25, Y.concat(0.95 * wide)); }
          words.push({ at: [X(q0.u + REACH * 0.62 * Math.cos(30 * D2R)), 0, Z(-REACH * 0.62 * Math.sin(30 * D2R))], text: "30\u00b0 left", col: "y", a: wide }, { at: [X(q0.u + REACH * 0.62 * Math.cos(30 * D2R)), 0, Z(REACH * 0.62 * Math.sin(30 * D2R))], text: "30\u00b0 right", col: "y", a: wide });
        }
      } else if (wide > 0) {
        flat(-run.begin, 0, run.begin + run.end, 150, 0, G.concat((0.34 + 0.12 * pu) * wide));
        words.push({ at: [X(run.end * 0.8), 0, 0], text: "Back to the runway", col: "g", a: wide * (1 - smooth((f - total + 3.4) / 0.8)) });
      }
      // The way it has flown, white before the engine quit and orange after
      var way = [], n = 70, s0 = kind === "low" ? 0 : A.off; for (i = 0; i <= n; i++) { b = lerp(s0, t, i / n); a = sample(b); way.push([X(a.u), a.h + 4, Z(a.v), b >= A.quit ? 1 : 0]); }
      var turned = kind === "high" ? clamp(Math.min(q.hd, 180), 0, 180) : 0;
      if (turned > 8 && f < total - 5) words.push({ me: true, text: Math.round(turned / 5) * 5 + "\u00b0 turn", col: "y", a: 1 - smooth((f - total + 6) / 1) });
      return {
        me: { x: X(q.u), y: Z(q.v), alt: q.h, hdg: (run.dir > 0 ? 0 : 180) + sd * q.hd, pitch: q.pitch, bank: sd * q.bank, size: size }, rpm: q.rpm, flap: q.flap,
        eye: [X(eye[0]), eye[2], Z(eye[1])], look: [X(look[0]), look[2], Z(look[1])], tv: tv, paint: paint, words: words, way: way,
        quit: quit, up: q.h, alt: Math.round((q.h + FIELD) / 20) * 20, kt: Math.round(q.V / KT), high: q.h >= LIMIT
      };
    }
    return { kind: kind, parts: T, at: at, facts: function () { return { quit: q0.u, down: sample(A.down), stop: sample(A.stop), times: A, end: run.end, begin: run.begin }; } };
  }
  window.ChairFlyingFilm = { make: make, LIMIT: LIMIT, FIELD: FIELD };
})();
