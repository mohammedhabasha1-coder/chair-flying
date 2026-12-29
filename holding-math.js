/*
  HOLDING PRACTICE — the numbers: clearances, entries, wind and the flown path.
  No screens in here (those are in holding.js). The rules are from the FAA's AIM 5-3-8.

  All courses, headings and winds are magnetic, as read off the VOR's radials.
  Positions are in nautical miles from the holding fix: x = east, y = north (magnetic).
*/
(function () {
  "use strict";

  var RAD = Math.PI / 180;
  var TURN = 3;                                     // degrees per second: standard rate

  /* ---------------- angles ---------------- */

  // Into 1..360.
  function h360(d) { d = ((Math.round(d) % 360) + 360) % 360; return d || 360; }
  function wrap(d) { return ((d % 360) + 360) % 360; }
  // Into -180..180: how far to turn (plus = right).
  function norm(d) { d = wrap(d); return d > 180 ? d - 360 : d; }
  function pad3(d) { return ("00" + h360(d)).slice(-3); }
  var WORDS = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"];
  function compass(d) { return WORDS[Math.round(wrap(d) / 45) % 8]; }

  /* ---------------- wind ---------------- */

  // Flying a course: the heading correction (plus = right) and the ground speed.
  function drift(course, tas, wind) {
    if (!wind) return { wca: 0, gs: tas };
    var a = (wind.from - course) * RAD;
    var wca = Math.asin(Math.max(-1, Math.min(1, wind.kt * Math.sin(a) / tas)));
    return { wca: wca / RAD, gs: tas * Math.cos(wca) - wind.kt * Math.cos(a) };
  }

  // The track over the ground on a heading.
  function track(hdg, tas, wind) {
    var x = tas * Math.sin(hdg * RAD), y = tas * Math.cos(hdg * RAD);
    if (wind) { x -= wind.kt * Math.sin(wind.from * RAD); y -= wind.kt * Math.cos(wind.from * RAD); }
    return wrap(Math.atan2(x, y) / RAD);
  }

  /* ---------------- the entry ---------------- */

  // Where the outbound course sits from the nose decides it. For right turns: up to 70 degrees
  // right = teardrop, up to 110 left = parallel, anywhere else = direct. Left turns mirror it.
  function entryFor(hdg, out, turns) {
    var rel = norm(out - hdg) * (turns === "R" ? 1 : -1);
    if (rel >= 0 && rel <= 70) return "teardrop";
    if (rel < 0 && rel >= -110) return "parallel";
    return "direct";
  }
  // The first heading after crossing the fix, before any wind correction.
  function firstHeading(entry, out, turns) {
    return h360(entry === "teardrop" ? out + (turns === "R" ? -30 : 30) : out);
  }
  // Which way to turn onto it ("" = already there).
  function firstTurn(entry, hdg, target, turns) {
    if (entry === "direct") return turns;
    var d = norm(target - hdg);
    return Math.abs(d) < 1 ? "" : d > 0 ? "R" : "L";
  }

  /* ---------------- flying it ---------------- */

  // Flies the arrival, the entry and some laps, one second at a time, at standard rate.
  // Gives back every second: { t, x, y, h, phase, clock } and the inbound leg times.
  function fly(sc, laps, opts) {
    opts = opts || {};
    var tas = sc.tas, wind = sc.wind, s = sc.turns === "R" ? 1 : -1;
    var ox = Math.sin(sc.out * RAD), oy = Math.cos(sc.out * RAD);       // toward the holding side
    var rx = -oy, ry = ox;                                               // right of the inbound course
    var inW = drift(sc.inb, tas, wind).wca;
    var outHdg = sc.out - 3 * Math.round(inW);                           // triple it outbound, the other way
    var p = { x: 0, y: 0, h: sc.hdg }, t = 0, pts = [], inbound = [], clock = 0, eased = false;

    function along() { return p.x * ox + p.y * oy; }
    function cross() { return p.x * rx + p.y * ry; }
    function save(phase) { pts.push({ t: t, x: p.x, y: p.y, h: wrap(p.h), phase: phase, clock: clock, eased: eased }); }
    function move(phase) {
      var vx = tas * Math.sin(p.h * RAD), vy = tas * Math.cos(p.h * RAD);
      if (wind) { vx -= wind.kt * Math.sin(wind.from * RAD); vy -= wind.kt * Math.cos(wind.from * RAD); }
      p.x += vx / 3600; p.y += vy / 3600; t++;
      save(phase);
    }
    function left(target, dir) { return dir === "R" ? wrap(target - p.h) : wrap(p.h - target); }
    function turn(target, dir, phase, until) {
      for (var n = 0; n < 130; n++) {
        var rem = left(target, dir);
        if (rem < 0.01 || rem > 359.99 || (until && rem <= until)) return;
        p.h += (dir === "R" ? 1 : -1) * Math.min(TURN, rem);
        move(phase);
      }
    }
    // The end of the outbound leg: a time, or a DME reading.
    function legDone(secs) {
      if (!sc.legNm) return clock >= secs;
      var d = sc.vor ? Math.hypot(p.x - sc.vorAt.x, p.y - sc.vorAt.y) : Math.hypot(p.x, p.y);
      return sc.near ? d <= sc.dme - sc.legNm : d >= sc.dme + sc.legNm;
    }
    // The outbound leg. Tripling makes up for the two turns, which takes a minute: hold it any longer and you drift across the
    // inbound course. So on a long leg it eases back after that to just this leg's own correction.
    function outLeg(secs) {
      var long = Math.round(inW) && longLeg(sc, secs);
      for (var n = 0; n < 900 && !legDone(secs); n++) {
        clock++;
        eased = !!long && clock > 60;
        if (eased) p.h += Math.max(-TURN, Math.min(TURN, norm(sc.out - Math.round(inW) - p.h)));
        move("out");
      }
      eased = false;
    }
    // How many degrees to the side to aim to get back to the inbound course: more the further off it you are, up to 45,
    // or straight at the fix when that's steeper (the wind can leave you beside it).
    function aim() {
      var c = cross(), off = Math.abs(c);
      return (c > 0 ? 1 : -1) * Math.max(Math.min(45, off * 200), off > 0.04 ? Math.atan2(off, along()) / RAD : 0);
    }
    // Turn back, then track the inbound course to the fix. Returns the seconds flown inbound.
    function comeBack(dir, turnPhase, inPhase) {
      turn(sc.inb, dir, turnPhase, 45);
      var started = null;
      for (var n = 0; n < 900 && along() > 0; n++) {
        var want = sc.inb - aim();
        var d = norm(want + drift(want, tas, wind).wca - p.h);
        p.h += Math.max(-TURN, Math.min(TURN, d));
        if (started === null && Math.abs(norm(p.h - sc.inb - inW)) < 6) started = t;
        clock = started === null ? 0 : t - started;
        move(started === null ? turnPhase : inPhase);
      }
      return started === null ? 0 : t - started;
    }
    function lap(secs) {
      clock = 0;
      turn(outHdg, sc.turns, "turn-out");
      for (var n = 0; n < 120 && along() < 0; n++) move("turn-out");     // not abeam yet: the clock waits
      clock = 0;
      outLeg(secs);
      clock = 0;
      return comeBack(sc.turns, "turn-in", "in");
    }

    if (opts.lapOnly) {                                                   // one lap from the fix, already in the hold
      // opts.uncorrected: the same lap with no wind correction at all, so the wind pushes it off the hold.
      if (opts.uncorrected) {
        outHdg = sc.out;
        comeBack = function (dir, turnPhase, inPhase) {
          turn(sc.inb, dir, turnPhase);
          for (var n = 0; n < 900 && along() > 0; n++) { clock = n + 1; move(inPhase); }
          return clock;
        };
      }
      p.h = opts.uncorrected ? sc.inb : sc.inb + inW;
      save("in");
      return { pts: pts, inbound: [lap(opts.secs || 60)] };
    }

    // Arriving, straight to the fix, from opts.from miles out.
    var tr = track(sc.hdg, tas, wind), far = opts.from || 4;
    p.x = -far * Math.sin(tr * RAD); p.y = -far * Math.cos(tr * RAD);
    save("arrive");
    for (var n = 0; n < 900 && p.x * Math.sin(tr * RAD) + p.y * Math.cos(tr * RAD) < 0; n++) move("arrive");
    p.x = p.y = 0;

    if (sc.entry !== "direct") {
      var first = firstHeading(sc.entry, sc.out, sc.turns), wf = drift(first, tas, wind).wca;
      var dir = norm(first + wf - p.h) >= 0 ? "R" : "L";
      turn(first + wf, dir, "entry-turn");
      clock = 0;
      for (n = 0; n < 900 && !legDone(60); n++) { clock++; move("entry-out"); }
      clock = 0;
      // Teardrop turns back the same way as the hold. Parallel turns toward the holding side,
      // which is the other way.
      comeBack(sc.entry === "teardrop" ? sc.turns : (s > 0 ? "L" : "R"), "entry-back", "in");
    }
    // The first lap goes out for a minute. After that, for as long as it takes to make the inbound leg a minute.
    var later = laps > 1 && !sc.legNm ? outboundTime(sc) : 60;
    for (var i = 0; i < laps; i++) {
      var secs = i ? later : 60;
      inbound.push({ out: Math.round(secs), in: lap(secs) });
    }
    return { pts: pts, inbound: inbound };
  }

  // Is the outbound leg clearly longer than a minute? secs: how long it's flown, unless ATC gave it in miles.
  function longLeg(sc, secs) {
    return (sc.legNm ? sc.legNm / drift(sc.out, sc.tas, sc.wind).gs * 3600 : secs) > 75;
  }

  // The outbound time that gives a one-minute inbound leg in this wind.
  function outboundTime(sc) {
    var secs = 60, g = drift(sc.inb, sc.tas, sc.wind).gs / drift(sc.out, sc.tas, sc.wind).gs, n, best, off;
    function late(s) { return Math.abs(fly(sc, 1, { lapOnly: true, secs: s }).inbound[0] - 60); }
    for (n = 0; n < 5; n++) {
      secs = Math.round(Math.max(10, Math.min(180, secs + (60 - fly(sc, 1, { lapOnly: true, secs: secs }).inbound[0]) * g)));
    }
    // The inbound time can jump a few seconds when the outbound changes by one, so try either side for the closest.
    best = secs; off = late(secs);
    for (n = 1; n <= 20 && off > 1; n++) [secs - n, secs + n].forEach(function (s) {
      var d = s >= 10 && s <= 180 ? late(s) : 99;
      if (d < off) { off = d; best = s; }
    });
    return best;
  }

  // The hold's racetrack with no wind, as a list of points. turns can be given to draw the other one.
  function racetrack(sc, turns) {
    var s = (turns || sc.turns) === "R" ? 1 : -1;
    var r = sc.tas / 3600 * (360 / TURN) / (2 * Math.PI), leg = sc.legNm || sc.tas / 60;
    var ox = Math.sin(sc.out * RAD), oy = Math.cos(sc.out * RAD), rx = -oy * s, ry = ox * s, out = [], a;
    function add(al, cr) { out.push({ x: al * ox + cr * rx, y: al * oy + cr * ry }); }
    add(leg, 0); add(0, 0);
    for (a = 0; a <= 180; a += 4) add(-r * Math.sin(a * RAD), r - r * Math.cos(a * RAD));
    for (a = 0; a <= 180; a += 4) add(leg + r * Math.sin(a * RAD), r + r * Math.cos(a * RAD));
    return out;
  }

  /* ---------------- the VOR ---------------- */

  // What a VOR shows with its course knob (OBS) on obs and the airplane at p (miles from the fix).
  // dev: how far the needle is off the middle in degrees, plus = right. flag: "TO", "FROM", or "" where it can't tell:
  // right over the station, and straight off its side. dme: miles from it. It only goes by where you are, not your heading.
  var CONE = 0.15;                                  // miles from the station where it reads nothing useful
  function vor(sc, obs, p) {
    var x = p.x - sc.vorAt.x, y = p.y - sc.vorAt.y, d = Math.hypot(x, y);
    var off = norm(Math.atan2(x, y) / RAD - obs), a = Math.abs(off);
    return { dev: -Math.asin(Math.sin(off * RAD)) / RAD * Math.min(1, d / CONE), flag: d < CONE || Math.abs(a - 90) < 2 ? "" : a < 90 ? "FROM" : "TO", dme: d };
  }

  /* ---------------- making a scenario ---------------- */

  function pick(list) { return list[Math.floor(Math.random() * list.length)]; }
  function rnd(a, b) { return a + Math.random() * (b - a); }

  // place: { id, name, isVor, rad: [[vor, radial, miles]], airway: { name, radial } }
  // opts: { tas, wind: bool, callsign, now: Date }
  function make(place, opts) {
    var sc = { place: place, tas: opts.tas, callsign: opts.callsign };
    var choices = place.isVor ? [[place.id, h360(Math.round(rnd(1, 36)) * 10), 0]] :
      place.rad.filter(function (r) { return r[2] <= 50; });
    var r = pick(choices);
    sc.airway = place.airway && Math.random() < 0.5 ? place.airway.name : null;
    if (sc.airway) r = place.rad.filter(function (x) { return x[0] === place.airway.vor && x[1] === place.airway.radial; })[0] || r;
    sc.station = r[0]; sc.radial = r[1]; sc.dme = Math.round(r[2]);
    sc.vor = !place.isVor;
    // Between the station and the fix, or on the far side of it?
    sc.near = sc.vor && sc.dme >= 5 && Math.random() < 0.5;
    sc.out = h360(sc.near ? sc.radial + 180 : sc.radial);
    sc.inb = h360(sc.out + 180);
    var ox = Math.sin(sc.out * RAD), oy = Math.cos(sc.out * RAD), k = sc.near ? sc.dme : -sc.dme;
    sc.vorAt = { x: ox * k, y: oy * k };
    sc.dir = compass(sc.out);
    sc.turns = Math.random() < 0.5 ? "R" : "L";
    sc.legNm = Math.random() < 0.3 && !(sc.near && sc.dme < 14) ? pick([3, 5]) : null;

    // The way in: each entry comes up equally often, and never right on the line between two.
    sc.entry = pick(["direct", "teardrop", "parallel"]);
    var rel = sc.entry === "teardrop" ? rnd(11, 59) : sc.entry === "parallel" ? -rnd(11, 99) : rnd(81, 239);
    sc.hdg = h360(Math.round((sc.out - rel * (sc.turns === "R" ? 1 : -1)) / 5) * 5);

    sc.wind = null;
    for (var n = 0; opts.wind && n < 300; n++) {
      sc.wind = { from: h360(Math.round(rnd(1, 36)) * 10), kt: pick([10, 12, 15, 18, 20]) };
      var w = Math.abs(Math.round(drift(sc.inb, sc.tas, sc.wind).wca));
      if (w < 3 || w > 10) continue;
      if (sc.legNm) break;
      sc.firstInbound = fly(sc, 1).inbound[0].in;                        // the first lap, after this very entry
      if (Math.abs(sc.firstInbound - 60) >= 10) break;                   // clearly short or clearly long
    }
    sc.wca = Math.round(drift(sc.inb, sc.tas, sc.wind).wca);
    sc.track = track(sc.hdg, sc.tas, sc.wind);

    sc.alt = pick([3000, 4000, 5000, 6000]);
    var now = opts.now || new Date(), efc = new Date(Math.ceil((now.getTime() + rnd(14, 30) * 60000) / 600000) * 600000);
    function hhmm(d) { return ("0" + d.getUTCHours()).slice(-2) + ("0" + d.getUTCMinutes()).slice(-2); }
    sc.now = hhmm(now); sc.efc = hhmm(efc);
    return sc;
  }

  /* ---------------- checking what was copied ---------------- */

  // Forgiving: "S", "south", "4", "4000", "FINGER" and so on all count.
  function checkCopy(sc, v, stationName) {
    function low(k) { return String(v[k] || "").trim().toLowerCase(); }
    function nums(k) { return low(k).replace(/,/g, "").match(/\d+/g) || []; }
    function bare(t) { return t.toLowerCase().replace(/[^a-z]/g, "").replace(/[aeiou]/g, ""); }
    var dirs = { n: 0, ne: 1, e: 2, se: 3, s: 4, sw: 5, w: 6, nw: 7 };
    var d = low("dir").replace(/[^a-z]/g, "");
    d = d in dirs ? WORDS[dirs[d]] : d;
    var fix = low("fix"), leg = low("leg"), turns = low("turns"), alt = +(nums("alt")[0] || 0);
    var want = sc.airway ? +sc.airway.slice(1) : sc.radial;
    var fl = bare(fix);
    return {
      fix: !!fl && (fl === bare(sc.place.id) || fl === bare(sc.place.name) ||
        (sc.place.isVor && fl.indexOf(bare(stationName)) === 0)),
      dir: d === sc.dir,
      rad: nums("rad").some(function (n) { return +n === want; }),
      // (the notes area: a leg length has to be in there if ATC gave one, and not if they didn't)
      leg: sc.legNm ? nums("leg").some(function (n) { return +n === sc.legNm; }) || new RegExp("\\b" + (sc.legNm === 3 ? "three" : "five") + "\\b").test(leg)
        : !/\b([2-9]|\d\d)\s*(nm|mi|dme)/.test(leg),
      turns: sc.turns === "L" ? /^l/.test(turns) : !turns || /^(r|st|none|-)/.test(turns),
      alt: alt === sc.alt || alt * 1000 === sc.alt || alt * 100 === sc.alt,
      efc: nums("efc").join("") === sc.efc
    };
  }

  window.HoldingMath = {
    h360: h360, norm: norm, wrap: wrap, pad3: pad3, compass: compass, drift: drift, track: track,
    entryFor: entryFor, firstHeading: firstHeading, firstTurn: firstTurn,
    fly: fly, longLeg: longLeg, racetrack: racetrack, vor: vor, make: make, checkCopy: checkCopy, pick: pick
  };
})();
