/*
  HOLDING PRACTICE — the screens and the chart.
  Pick a fix near McKinney, copy a holding clearance, work it out step by step, then watch it flown.
  The numbers are in holding-math.js; the chart's fixes are in holding-data.js (FAA public data).
  game.js only opens it: ChairFlyingHolding.open(goHome).
*/
(function () {
  "use strict";

  var M = window.HoldingMath, D = window.HOLDING_CHART, app = document.getElementById("app");
  if (!M || !D) return;

  // Where you can practice, besides the two VORs. say = how the voice should read it.
  var PLACES = {
    FINGR: "finger", IKOYA: "eye koya", KNACK: "knack", KARLA: "karla", WILBR: "wilber", SASIE: "sassy",
    NOBLY: "nobly", TRISS: "triss", SOLDO: "soldo", KEYEG: "keyegg", CAINE: "cane", OKUCI: "oh koochee",
    TADDI: "taddy", GRABE: "grabe", ADDVL: "addvull", DECAP: "deecap"
  };
  var VOR_PLACES = ["BYP", "CVE"];
  // Names written on the left of their fix, to keep clear of the airway or the fix next door.
  var NAME_LEFT = ["FINGR", "WILBR", "ADDVL", "KARLA", "NOBLY", "TRISS", "SOLDO", "CAINE", "KNACK", "TADDI"];
  // The airway a fix is on, and the radial that airway follows there.
  var AIRWAY = {
    IKOYA: { name: "V15", vor: "BYP", radial: 173 }, KEYEG: { name: "V15", vor: "BYP", radial: 173 },
    CAINE: { name: "V573", vor: "BYP", radial: 305 }, OKUCI: { name: "V16", vor: "BYP", radial: 83 }
  };
  // Other words the voice needs spelled out.
  // Fixes with a voice of their own (ElevenLabs, tools/make_holding_voices_elevenlabs.py), trying it out
  // before the rest get it. The others keep the first voice. Remove a fix here to switch it back.
  var VOICE = { FINGR: "robert", IKOYA: "robert", KNACK: "robert", KARLA: "robert", WILBR: "robert", SASIE: "robert", NOBLY: "robert", TRISS: "robert", SOLDO: "robert", KEYEG: "robert", CAINE: "robert", OKUCI: "robert", TADDI: "robert", GRABE: "robert", ADDVL: "robert", DECAP: "robert" };
  // Where the FAA chart prints each fix's distance box, in miles from the fix (east, north, true), by VOR. IKOYA, CAINE and OKUCI are
  // the first fix on their airway: it's the plain number beside the line. No entry: the chart doesn't print that one (DECAP's is cut off where two FAA charts meet).
  var DME_BOX = {
    FINGR: { BYP: [0.29, 2.26], CVE: [-1.38, -1.63], TTT: [-2.13, -0.5] }, IKOYA: { BYP: [-0.62, 5.68] }, KNACK: { TTT: [-1.28, -1.5] },
    KARLA: { BYP: [1.62, 1.16] }, WILBR: { BYP: [0.37, 1.88] }, SASIE: { FUZ: [-1.63, -1.34] }, NOBLY: { TTT: [-1.69, -1] },
    TRISS: { TTT: [-1.86, -0.07], CVE: [-1.72, -1.14] }, SOLDO: { CVE: [-2.11, 0.65], TTT: [-1.98, -0.56] }, KEYEG: { BYP: [0.85, 2.19] },
    CAINE: { BYP: [2.54, -2.84] }, OKUCI: { BYP: [-1.98, -0.78] }, TADDI: { CVE: [-0.46, -1.99] }, GRABE: { FUZ: [-0.28, -2.07] },
    ADDVL: { TTT: [-1.48, -1.76] }
  };
  var SAY = { Bonham: "bonnum", V15: "fifteen", V16: "sixteen", V573: "five seventy-three" };
  var HOME = "TKI", SPOTS = [], LAT0 = D.airports[HOME].at[0], LON0 = D.airports[HOME].at[1];

  var prefs = load();
  var S = {}, chart = null, timer = 0, goHome = null;

  function load() { try { return JSON.parse(localStorage.getItem("holdingPrefs")) || {}; } catch (e) { return {}; } }
  function keep() { try { localStorage.setItem("holdingPrefs", JSON.stringify(prefs)); } catch (e) {} }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function $(id) { return document.getElementById(id); }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function each(sel, fn) { Array.prototype.forEach.call(app.querySelectorAll(sel), fn); }
  function guided() { return prefs.mode !== "test"; }

  function place(id) {
    if (D.vors[id]) return { id: id, isVor: true, name: D.vors[id].name + " " + D.vors[id].kind, at: D.vors[id].at, rad: [] };
    return { id: id, isVor: false, name: id, at: D.fixes[id].at, rad: D.fixes[id].rad, airway: AIRWAY[id] };
  }
  var ALL = Object.keys(PLACES).concat(VOR_PLACES);
  SPOTS = [HOME].concat(ALL);

  /* ======================== the chart ======================== */

  // Latitude and longitude to miles from McKinney: x east, y south. It's the same projection as the
  // FAA chart pictures (web Mercator), so everything lands on its own symbol.
  function merc(lat) { return Math.asinh(Math.tan(lat * Math.PI / 180)) * 180 / Math.PI; }
  function nm(at) {
    var c = 60 * Math.cos(LAT0 * Math.PI / 180);
    return { x: (at[1] - LON0) * c, y: (merc(LAT0) - merc(at[0])) * c };
  }
  // A point near a hold's fix (miles, magnetic) to miles from McKinney. The chart is drawn to true north.
  function mapAt(sc, p) {
    var o = nm(sc.place.at), v = D.vors[sc.station].var * Math.PI / 180;
    return { x: o.x + p.x * Math.cos(v) + p.y * Math.sin(v), y: o.y - (p.y * Math.cos(v) - p.x * Math.sin(v)) };
  }
  var EDGE = { nw: nm(D.chart.whole.nw), se: nm(D.chart.whole.se) };
  var CLOSE = 20;                                   // pixels per mile where you can read the chart's own names
  // The chart's pictures, from one of it all to very sharp pieces near the fixes: each takes over
  // when the one before would look soft on this screen (from = screen dots per mile).
  var SHEET_FROM = [0, 32, 68, 236], SHEETS = [];
  [[D.chart.whole], D.chart.close, D.chart.sharp, D.chart.ultra || []].forEach(function (list, level) {
    list.forEach(function (c) { SHEETS.push({ file: c.file, a: nm(c.nw), b: nm(c.se), level: level, from: SHEET_FROM[level] }); });
  });
  var DEEP = 160;                                   // pixels per mile you can zoom in to
  // A fix's printed triangle, in miles from the fix (east, north, true): the middle of its line, and how thick that is.
  var TRIANGLE = [[-0.003, 0.327], [-0.342, -0.221], [0.357, -0.217]], TRIANGLE_LINE = 0.064;
  var PRINT = { DECAP: 1.44 };         // east of the area chart: the chart around it prints everything this much bigger
  // Where the chart prints a fix's name, in miles from it (true): west, south, east, north. Our labels keep off it.
  var NAME_AT = {
    FINGR: [-1.77, 0.6, -0.24, 1.02], IKOYA: [0.59, 0.41, 2.1, 0.83], KNACK: [0.85, -0.13, 2.67, 0.28], KARLA: [-2.63, -0.75, -1.03, -0.32],
    WILBR: [0.63, -0.35, 2.13, 0.05], SASIE: [-0.02, -0.97, 1.33, -0.57], NOBLY: [-2.16, 0.53, -0.5, 0.96], TRISS: [-1.45, 0.68, -0.17, 1.08],
    SOLDO: [-1.75, -1.67, 0.08, -1.25], KEYEG: [0.72, -0.35, 3.05, 1.25], CAINE: [0.24, 0.61, 1.79, 1.04], OKUCI: [-0.12, 0.55, 1.55, 0.97],
    TADDI: [0.66, -0.88, 2.12, -0.47], GRABE: [-1.56, 0.76, 0.06, 1.17], ADDVL: [0.5, -0.64, 2.2, -0.22], DECAP: [-1.02, 1.12, 1.4, 1.72]
  };

  // Fetch the sharp pieces round a fix before they're needed, so the hold is sharp the moment it shows.
  function sharpen(at) {
    var p = nm(at), dots = window.devicePixelRatio > 1.4 ? 3 : 2;
    SHEETS.forEach(function (c) {
      var x = Math.max(c.a.x - p.x, 0, p.x - c.b.x), y = Math.max(c.a.y - p.y, 0, p.y - c.b.y);
      if (c.level > 1 && c.level <= dots && Math.hypot(x, y) < (c.level === 2 ? 5 : 2)) new Image().src = c.file;
    });
  }

  // el: the box it fills. onPick(id) when a fix is tapped.
  function Chart(el, onPick) {
    var view = { x: 0, y: 0, k: 8 }, aim = null, under = null, over = null, live = null, anim = 0, picked = null, moved = false, touch = {}, pins = [], grabbed = false, quiet = false;
    // Labels glide, they never hop: while the chart moves to a new view, each goes straight from where it was to where it'll be there.
    // And when the picture changes but the view doesn't, they go to their new places the same way.
    // glide: the view (v), from and to by name, and u, how much of the way (e: the chart's own; e0: what that was when these set off).
    // dry: a picture that's only worked out, to see where they'd go. placed: where they are now. before: where they were, for a move
    // that starts right after the picture changed. top: it's the picture itself being drawn.
    var glide = null, dry = null, placed = {}, before = null, top = false;
    // Two pictures on top of each other: the FAA chart, and what we draw. Moving the airplane then only
    // redraws the top one, which keeps it smooth.
    el.innerHTML = '<svg class="hpaper" aria-hidden="true"><g><g></g><g></g><g></g><g></g></g></svg><svg class="hchart" role="img" aria-label="FAA low altitude en route chart of the McKinney area"><g></g><g></g><g></g><g></g></svg>' +
      '<div class="hzoom"><button type="button" data-z="1.5" aria-label="Zoom in">+</button>' +
      '<button type="button" data-z="0.667" aria-label="Zoom out">−</button></div>' +
      '<div class="hnorth" aria-hidden="true">N<br>↑</div><div class="hcredit">FAA chart of ' + esc(D.chart.edition) + ". Practice only, not for navigation.</div>";
    var svg = el.querySelector(".hchart"), paperSvg = el.querySelector(".hpaper"), layers = svg.children, sheet = paperSvg.firstChild, papers = sheet.children, W = 1, H = 1;

    function X(p) { return (p.x - view.x) * view.k + W / 2; }
    function Y(p) { return (p.y - view.y) * view.k + H / 2; }
    function size() { W = el.clientWidth || 1; H = el.clientHeight || 1; svg.classList.toggle("big", tagK(tools) > 1); [svg, paperSvg].forEach(function (s) { s.setAttribute("viewBox", "0 0 " + W + " " + H); }); }
    function text(x, y, t, cls, anchor) {
      return '<text x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" class="' + cls + '"' + (anchor ? ' text-anchor="' + anchor + '"' : "") + ">" + esc(t) + "</text>";
    }
    function seen(p, m) { var x = X(p), y = Y(p); return x > -m && y > -m && x < W + m && y < H + m; }

    // The FAA chart. Each piece loads the first time it comes into view.
    var sheets = SHEETS.map(function (c) { return { c: c, el: null }; });
    function paper() {
      var dots = view.k * (window.devicePixelRatio || 1);
      sheets.forEach(function (s) {
        var c = s.c;
        if (!s.el) {
          if (c.level && (dots < c.from || X(c.b) < 0 || Y(c.b) < 0 || X(c.a) > W || Y(c.a) > H)) return;
          s.el = document.createElementNS("http://www.w3.org/2000/svg", "image");
          s.el.setAttribute("href", c.file);
          s.el.setAttribute("preserveAspectRatio", "none");
          s.el.setAttribute("x", c.a.x); s.el.setAttribute("y", c.a.y);
          s.el.setAttribute("width", c.b.x - c.a.x); s.el.setAttribute("height", c.b.y - c.a.y);
          papers[c.level].appendChild(s.el);
        }
      });
      for (var n = 1; n < SHEET_FROM.length; n++) papers[n].style.display = dots < SHEET_FROM[n] ? "none" : "";
      sheet.setAttribute("transform", "translate(" + (W / 2 - view.x * view.k) + " " + (H / 2 - view.y * view.k) + ") scale(" + view.k + ")");
    }
    // Stay on the chart: no zooming or dragging past its edges.
    function hold(v) {
      var w = EDGE.se.x - EDGE.nw.x, h = EDGE.se.y - EDGE.nw.y, k = Math.max(W / w, H / h, Math.min(DEEP, v.k));
      return { k: k, x: Math.max(EDGE.nw.x + W / 2 / k, Math.min(EDGE.se.x - W / 2 / k, v.x)), y: Math.max(EDGE.nw.y + H / 2 / k, Math.min(EDGE.se.y - H / 2 / k, v.y)) };
    }
    // The spots you can tap: a ring on the chart's own symbol, and its name when the chart is too small to read.
    function base() {
      var s = "", big = view.k >= CLOSE;
      SPOTS.forEach(function (id) {
        var p = nm(id === HOME ? D.airports[HOME].at : place(id).at); if (!seen(p, 60)) return;
        var on = picked === id; if (!onPick && !on) return;
        var x = X(p), y = Y(p), r = big ? 17 : 11, cls = (id === HOME ? " apt" : "") + (on ? " on" : "");
        if (on && view.k >= 40 && D.fixes[id]) {            // close in, its own triangle lights up: the ring would sit inside it
          var z = view.k * (PRINT[id] || 1);
          s += '<path class="hspot on htri" style="stroke-width:' + (TRIANGLE_LINE * z).toFixed(2) + 'px" d="M' + TRIANGLE.map(function (q) { return (x + q[0] * z).toFixed(2) + " " + (y - q[1] * z).toFixed(2); }).join("L") + 'Z"/>';
          return;
        }
        if (on && D.vors[id] && view.k >= 40) { r = Math.max(r, view.k * 0.78); cls += " htri"; }              // round a VOR's whole symbol, not inside it
        s += '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + r + '" class="hspot' + cls + '"/>';
        if (view.k >= 14 || !onPick) return;                              // (on a hold, picture() puts the name where there's room)
        var l = NAME_LEFT.indexOf(id) >= 0, w = id.length * 7.4 + 8, bx = l ? x - r - 2 - w : x + r + 2;
        s += '<rect x="' + bx.toFixed(1) + '" y="' + (y - 8).toFixed(1) + '" width="' + w + '" height="16" rx="4" class="hname' + cls + '"/>' + text(bx + w / 2, y + 4, id, "hnamet" + cls, "middle");
      });
      layers[1].innerHTML = s;
    }
    function draw() {
      view = hold(view); paper(); layers[0].innerHTML = under ? under(tools) : ""; base(); drawTop();
      layers[3].innerHTML = live ? live(tools) : "";
    }
    function drawTop() { pins = []; placed = {}; top = true; layers[2].innerHTML = over ? over(tools) : ""; top = false; }
    // Where the label by this name goes now. where: worked out for this view. null: it isn't there where the chart is going.
    function settle(name, where) {
      if (!top) return where;                                             // (not on the picture itself)
      if (dry) return dry[name] = where;
      if (glide) {
        var b = glide.to[name], a = glide.from[name] || b;
        if (!b) return null;
        where = { x: a.x + (b.x - a.x) * glide.u, y: a.y + (b.y - a.y) * glide.u };
      }
      return placed[name] = where;
    }
    function places(v) {                                                  // all of them, for this view
      var now = view, keep = pins, out = dry = {};
      view = hold(v); top = true; if (over) over(tools);
      top = false; dry = null; view = now; pins = keep;
      return out;
    }
    function setOff(v, e) {
      var from = places(view), was = before || placed;
      Object.keys(was).forEach(function (k) { from[k] = was[k]; });
      glide = { v: v, from: from, to: places(v), e0: e, e: e, u: 0 };
    }
    // Off to a view, in ms. The view it already has: just the labels.
    function move(v, ms) {
      var from = view, still = v === view, t0 = performance.now();
      cancelAnimationFrame(anim);
      setOff(v, 0);
      (function tick(now) {
        var f = Math.max(0, Math.min(1, (now - t0) / ms)), e = f * f * (3 - 2 * f);
        if (f < 1) { glide.e = e; glide.u = (e - glide.e0) / (1 - glide.e0); } else glide = null;
        if (still) drawTop();
        else {
          view = { x: from.x + (v.x - from.x) * e, y: from.y + (v.y - from.y) * e, k: from.k * Math.pow(v.k / from.k, e) };
          draw();
        }
        if (f < 1 && svg.isConnected) anim = requestAnimationFrame(tick);
      })(t0);
    }
    function halt() { cancelAnimationFrame(anim); glide = null; }
    // The picture just changed and the chart isn't going anywhere: do any labels have a new place?
    function shift() {
      if (before && !glide && !document.hidden && Object.keys(placed).some(function (k) { var w = before[k]; return w && Math.hypot(w.x - placed[k].x, w.y - placed[k].y) > 2; })) move(view, 350);
      before = null;
    }

    // The view that has all of these spots on it (miles from McKinney, like nm()), with room round them.
    function fitView(pts) {
      var x = pts.map(function (p) { return p.x; }), y = pts.map(function (p) { return p.y; }), m = Math.max(46, Math.min(W, H) * 0.13), right = Math.max(m, 84, S && S.vor && S.vor.room || 0);   // (clear of the zoom buttons, and of the VOR when it floats on that side)
      var x0 = Math.min.apply(null, x), x1 = Math.max.apply(null, x), y0 = Math.min.apply(null, y), y1 = Math.max.apply(null, y);
      var k = Math.min((W - m - right) / Math.max(1, x1 - x0), (H - 2 * m) / Math.max(1, y1 - y0), 60);
      return { x: (x0 + x1) / 2 + (right - m) / 2 / k, y: (y0 + y1) / 2, k: k };
    }
    // Close in on the hold: the fix, the racetrack and the way in all fit. middle: the fix in the middle, with room to arrive from any side.
    function holdView(sc, middle) {
      var o = nm(sc.place.at), a = (sc.out + D.vors[sc.station].var) * Math.PI / 180, leg = legOf(sc), c = middle ? 0 : leg * 0.35;
      return { x: o.x + Math.sin(a) * c, y: o.y - Math.cos(a) * c, k: Math.min(W, H) / (leg * 1.5 + 4.6) };
    }
    // The wind box goes at the bottom left, or in another corner when it would cover the hold, the VOR or your airplane there. Settled once for each hold (and once for the wide view with the VOR on it), so it stays put from
    // step to step, and by both sides of the fix, so it doesn't give away which one you're on.
    var wind = { key: "", c: "bl" };
    function windCorner() {
      var sc = S.sc, wide = !!(sc && sc.vor && S.vor && S.vor.wide), key = sc ? [W, H, sc.place.id, sc.station, sc.out % 180, sc.tas, sc.legNm, sc.hdg, wide && (S.vor.room || 1)].join() : "";
      if (!sc || key === wind.key) return sc ? wind.c : "bl";
      var corners = [["bl", 0], ["tl", 0.5], ["br", 1], ["tr", 1.5]].map(function (c) { var b = windSize(tools, c[0]); b.bad = c[1]; return b; }), tracks = [], R = Math.min(W, H) * 0.3, i;
      function count(p, room, worth) {                                    // a spot on the screen, and how bad it is to cover it
        corners.forEach(function (b) { if (p.x > b.x - room && p.x < b.x + b.w + room && p.y > b.y - room && p.y < b.y + b.h + room) b.bad += worth; });
      }
      function on(v, p) { return { x: (p.x - v.x) * v.k + W / 2, y: (p.y - v.y) * v.k + H / 2 }; }
      [sc.out, sc.inb].forEach(function (out) { ["R", "L"].forEach(function (t) { tracks = tracks.concat(M.racetrack({ out: out, tas: sc.tas, legNm: sc.legNm }, t)); }); });
      var v = hold(wide ? fitView(wayIn(sc)) : holdView(sc, true)), away = on(v, mapAt(sc, spotAt(sc.hdg + 180, AWAY)));
      tracks.forEach(function (p) { count(on(v, mapAt(sc, p)), 8, 1); });
      count(onScreen(tools, away) ? away : edgeAt(tools, away), 30, 30);
      function round(b, room, worth) { b *= Math.PI / 180; count({ x: W / 2 + R * Math.sin(b), y: H / 2 - R * Math.cos(b) }, room, worth); }
      if (wide) {
        if (S.vor.room) corners.forEach(function (b) { if (b.x > W / 2) b.bad += 1e3; });   // (the VOR's side)
        count(on(v, nm(D.vors[sc.station].at)), 26, 60);
        for (i = 0; i < 20; i++) count(on(v, mapAt(sc, spotAt(sc.hdg + 180, AWAY * i / 20))), 10, 2);
      } else {                                                            // the sections, and the ends of the line you draw there: where it starts and where it goes
        for (i = 0; i < 360; i += 5) round(i, 0, 0.2);
        [90, -90, 70, -70, 110, -110].forEach(function (b) { round(sc.out + b + D.vors[sc.station].var, 14, 6); });
      }
      wind = { key: key, c: corners.reduce(function (a, b) { return b.bad < a.bad ? b : a; }).c };
      return wind.c;
    }

    // What the holding pictures need to draw on top.
    var tools = {
      windCorner: windCorner, settle: settle,
      text: text, w: function () { return W; }, h: function () { return H; }, k: function () { return view.k; }, small: function () { return view.k < 14; },   // too small to read the chart's own names
      // A marker on the edge at x, y: tapping it goes to look at the spot q, off the screen.
      pin: function (x, y, q) { pins.push({ x: x, y: y, q: q }); },
      // A point near the fix (miles, magnetic) to the screen. spot: miles from McKinney, like nm().
      at: function (sc, p) { return tools.spot(mapAt(sc, p)); },
      spot: function (q) { return { x: X(q), y: Y(q) }; },
      path: function (sc, pts) {
        return pts.map(function (p, n) { var q = tools.at(sc, p); return (n ? "L" : "M") + q.x.toFixed(2) + " " + q.y.toFixed(2); }).join("");
      }
    };

    function go(v, quick, ms) {
      halt();
      aim = v;
      if (quick || document.hidden) { view = v; before = null; draw(); } else move(v, ms || 600);
    }
    function zoom(f, sx, sy) {                                            // keeps the spot under the finger still
      var k = hold({ x: view.x, y: view.y, k: view.k * f }).k, x = (sx - W / 2), y = (sy - H / 2);
      view = { x: view.x + x / view.k - x / k, y: view.y + y / view.k - y / k, k: k }; aim = null;
      draw();
    }

    var downs = {}, startAt = null;
    function spot(e) { var r = svg.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
    function fingers() { return Object.keys(downs).map(function (i) { return downs[i]; }); }
    svg.addEventListener("pointerdown", function (e) {
      halt();
      downs[e.pointerId] = spot(e); startAt = spot(e);
      // Only a finger put down on the thing a step lets you move moves it; anywhere else drags the chart.
      if (fingers().length === 1) { moved = false; grabbed = !quiet && !!(touch.drag && touch.grab && touch.grab(tools, startAt)); }
      else grabbed = false;
      try { svg.setPointerCapture(e.pointerId); } catch (x) {}
    });
    svg.addEventListener("pointermove", function (e) {
      var was = downs[e.pointerId]; if (!was) return;
      var p = spot(e), f = fingers();
      if (f.length === 1) {
        if (Math.hypot(p.x - startAt.x, p.y - startAt.y) > 6) moved = true;
        if (grabbed) touch.drag(tools, p);
        else if (moved) { view = { x: view.x - (p.x - was.x) / view.k, y: view.y - (p.y - was.y) / view.k, k: view.k }; aim = null; draw(); }
      } else if (f.length === 2) {
        moved = true;
        var o = f[0] === was ? f[1] : f[0], a = Math.hypot(was.x - o.x, was.y - o.y), b = Math.hypot(p.x - o.x, p.y - o.y);
        if (a > 5) zoom(b / a, (p.x + o.x) / 2, (p.y + o.y) / 2);
      }
      downs[e.pointerId] = p;
    });
    function up(e) {
      var p = downs[e.pointerId]; delete downs[e.pointerId];
      if (!fingers().length) grabbed = false;
      if (!p || moved || e.type !== "pointerup") return;
      if (touch.hit && !quiet && touch.hit(tools, p)) return;
      var mark = pins.filter(function (m) { return Math.hypot(m.x - p.x, m.y - p.y) < 34; })[0];
      if (mark) { go({ x: view.x + (mark.q.x - W / 2) / view.k, y: view.y + (mark.q.y - H / 2) / view.k, k: view.k }); return; }
      if (touch.tap) { if (!quiet) touch.tap(tools, p); return; }
      if (!onPick) return;
      var best = null;                                                    // the nearest fix to the tap
      SPOTS.forEach(function (id) {
        var q = nm(id === HOME ? D.airports[HOME].at : place(id).at), d = Math.hypot(X(q) - p.x, Y(q) - p.y);
        if (d < 34 && (!best || d < best.d)) best = { id: id, d: d };
      });
      if (best) onPick(best.id);
    }
    svg.addEventListener("pointerup", up);
    svg.addEventListener("pointercancel", up);
    svg.addEventListener("wheel", function (e) { e.preventDefault(); halt(); var p = spot(e); zoom(Math.exp(-e.deltaY / 400), p.x, p.y); }, { passive: false });
    Array.prototype.forEach.call(el.querySelectorAll("[data-z]"), function (b) {
      b.onclick = function () { var at = aim || view; go(hold({ x: at.x, y: at.y, k: at.k * +b.dataset.z }), false, 300); };
    });
    var ro = window.ResizeObserver ? new ResizeObserver(function () { if (el.clientWidth) { size(); if (glide) setOff(glide.v, glide.e); draw(); } }) : null;
    if (ro) ro.observe(el);

    size();
    return {
      pick: function (id) { picked = id; draw(); },
      over: function (fn) {
        var other = fn !== over;
        over = fn;
        if (other && glide) setOff(glide.v, glide.e);                     // on their way already: from here
        else if (other && !before && !grabbed) { before = placed; Promise.resolve().then(shift); }   // (once what's running now is done: it may send the chart to a new view too)
        draw();
      },
      // Under everything else we draw: the course line the VOR is set to.
      under: function (fn) { under = fn; layers[0].innerHTML = fn ? fn(tools) : ""; },
      // { drag, tap, hit }: a step that uses the finger itself (hit: true if it took the tap, before anything else can). Two fingers still zoom.
      touch: function (t) { touch = t || {}; },
      live: function (fn) { live = fn; layers[3].innerHTML = fn ? fn(tools) : ""; },
      // McKinney, FINGR and Bonham; moved over to the fix when it's further out.
      area: function (id) {
        size();
        var k = Math.max(10.5, Math.min(W / 34, H / 34)), p = nm(place(id).at), v = { x: 8.5, y: -9, k: k };
        if (Math.abs(p.x - v.x) * k > W / 2 - 30 || Math.abs(p.y - v.y) * k > H / 2 - 30) { v.x = p.x; v.y = p.y; }
        go(v, true);
      },
      to: function (id) { go({ x: nm(place(id).at).x, y: nm(place(id).at).y, k: Math.max(view.k, 12) }); },
      fade: function (on) { paperSvg.classList.toggle("faded", on); },
      // Close in on the hold: the fix, the racetrack and the way in all fit.
      // For the entry the fix goes in the middle, so there's room to arrive from any side.
      hold: function (sc, quick, middle) { size(); go(holdView(sc, middle), quick); },
      // Look at a spot near the fix (miles, magnetic), zoomed in by mul from the hold's own view.
      look: function (sc, p, mul, quick) {
        size();
        var q = mapAt(sc, p);
        go({ x: q.x, y: q.y, k: holdView(sc).k * (mul || 1) }, quick);
      },
      fit: function (pts, quick) { size(); go(fitView(pts), quick); },
      windCorner: function () { size(); return windCorner(); },
      // The corner with the most room for a w by h box: the fewest of these spots near the fix under it, going by where the
      // chart is heading. now: where it is already, kept if it's as good. skip: a corner that's taken.
      corner: function (sc, pts, w, h, now, skip) {
        size();
        var v = hold(aim || view), best = null;
        ["br", "tr", "bl", "tl"].forEach(function (c) {
          if (c === skip) return;
          var x0 = c[1] === "l" ? 0 : W - w, y0 = c[0] === "t" ? 0 : H - h, n = c === now ? -0.5 : 0;
          pts.forEach(function (p) { var q = mapAt(sc, p), x = (q.x - v.x) * v.k + W / 2 - x0, y = (q.y - v.y) * v.k + H / 2 - y0; if (x > 0 && x < w && y > 0 && y < h) n++; });
          if (!best || n < best.n) best = { c: c, n: n };
        });
        return best.c;
      },
      // While the walk-through plays, the finger only moves the chart.
      quiet: function (on) { quiet = on; },
      stop: function () { halt(); if (ro) ro.disconnect(); }
    };
  }

  /* ---------------- the hold, drawn on the chart ---------------- */

  var COLORS = { direct: "#1d7a3e", teardrop: "#a35d0a", parallel: "#7a3fb0" };

  // A light airplane like the Pipistrel from above, nose up: long wing, slim body, T-tail. 60 across, 43 long.
  var PLANE = (function () {
    var body = "M0-21C2.4-21 3.9-19 4.3-14.5C4.7-10 4.6-3 3.6 2C2.7 7 1.8 12 1.4 17L0 21-1.4 17C-1.8 12-2.7 7-3.6 2C-4.6-3-4.7-10-4.3-14.5C-3.9-19-2.4-21 0-21Z";
    var wing = "M0-9.6H8L27-7.6C29.4-7.3 30-6.4 30-5.2C30-4 29.2-3.3 27-3.1L8-1.6H-8L-27-3.1C-29.2-3.3-30-4-30-5.2C-30-6.4-29.4-7.3-27-7.6L-8-9.6Z";
    var tail = "M0 15.2L8.6 16C9.9 16.2 10.3 16.9 10.3 17.7C10.3 18.6 9.8 19.1 8.6 19.2L0 19.8-8.6 19.2C-9.8 19.1-10.3 18.6-10.3 17.7C-10.3 16.9-9.9 16.2-8.6 16Z";
    var all = body + wing + tail;
    return '<path class="hp-shade" d="' + all + '" transform="translate(1.6 2.4)"/><path class="hp-halo" d="' + all + '"/>' +
      '<path class="hp-prop" d="M-8.5-21.6H8.5"/><path class="hp-body" d="' + body + '"/><path class="hp-body" d="' + wing + '"/><path class="hp-body" d="' + tail + '"/>' +
      '<path class="hp-tip" d="M24-7.9L27-7.6C29.4-7.3 30-6.4 30-5.2C30-4 29.2-3.3 27-3.1L24-2.9ZM-24-7.9L-27-7.6C-29.4-7.3-30-6.4-30-5.2C-30-4-29.2-3.3-27-3.1L-24-2.9Z"/>' +
      '<path class="hp-line" d="M8.5-3.5 23.5-4.7M-8.5-3.5-23.5-4.7M0 3V14"/>' +
      '<path class="hp-glass" d="M0-16.4C1.9-16.4 3.1-15.3 3.5-13.2L3.3-9.9H-3.3L-3.5-13.2C-3.1-15.3-1.9-16.4 0-16.4Z"/>';
  })();
  function planeSize(T) { return Math.max(54, Math.min(90, Math.min(T.w(), T.h()) / 8)) / 60; }
  function plane(T, sc, p, h, at) {                                        // at: a spot on the screen, instead of p
    var q = at || T.at(sc, p), rot = h + D.vors[sc.station].var;
    return '<g class="hplane" transform="translate(' + q.x.toFixed(2) + " " + q.y.toFixed(2) + ") rotate(" + rot.toFixed(2) + ") scale(" + planeSize(T).toFixed(3) + ')">' + PLANE + "</g>";
  }
  // A line with a white edge, so it stands out on the busy chart.
  function cased(d, cls) { return '<path class="hcase ' + cls + '" d="' + d + '"/><path class="' + cls + '" d="' + d + '"/>'; }
  // Small arrowheads that show which way the hold is flown (outOnly: when the inbound leg has a big arrow of its own).
  function arrows(T, sc, outOnly) {
    var v = D.vors[sc.station].var;
    return waySpots(sc).map(function (p, n) {
      var q = T.at(sc, p);
      return outOnly && !n ? "" : '<path class="hway" d="M0-8 7 6 0 2.5-7 6Z" transform="translate(' + q.x.toFixed(2) + " " + q.y.toFixed(2) + ") rotate(" + ((n ? sc.out : sc.inb) + v) + ')"/>';
    }).join("");
  }
  // Where those two sit: half way along the inbound leg, and half way along the outbound one.
  function waySpots(sc) {
    var r = sc.tas / 60 / Math.PI * (sc.turns === "R" ? 1 : -1), leg = sc.legNm || sc.tas / 60, o = sc.out * Math.PI / 180;
    return [0, 2 * r].map(function (a) { return { x: Math.sin(o) * leg / 2 - Math.cos(o) * a, y: Math.cos(o) * leg / 2 + Math.sin(o) * a }; });
  }
  function onTrack(sc, al) { return { x: Math.sin(sc.out * Math.PI / 180) * al, y: Math.cos(sc.out * Math.PI / 180) * al }; }

  // The entry sections. The inbound course goes through the fix, and a second line crosses it at 70°.
  // That line as a magnetic bearing (either end): the small slice is on the side without the hold.
  function rightAxis(sc) { return M.wrap(sc.out + (sc.turns === "R" ? -70 : 70)); }
  // How far round from the course beyond the fix, 0 to 180, the line's right-hand end is.
  function round(sc, axis) { return M.wrap(axis - sc.inb) % 180; }
  function crossing(sc, axis) { var t = Math.round(round(sc, axis)); return Math.min(t, 180 - t); }
  // The bearings each section covers, for any line.
  function slices(sc, axis) {
    var t = round(sc, axis), R = sc.turns === "R", p = R ? t : t - 180, d = R ? t - 180 : t;
    return { direct: [sc.inb + p, sc.inb + p + (R ? 180 : -180)], parallel: [sc.inb, sc.inb + p], teardrop: [sc.inb, sc.inb + d] };
  }

  // Where the A or B of the Holding side step sits: on the course, or closer in or just off it if your airplane or the wind box is there.
  function sideAt(T, sc, m) {
    var f = T.at(sc, FIX), e = T.at(sc, onTrack(sc, ((m === "A") === sc.aIsHold ? 0.5 : -0.5) * (legOf(sc) + 2.2))), l = Math.hypot(e.x - f.x, e.y - f.y) || 1;
    var x = (e.x - f.x) / l, y = (e.y - f.y) / l, best = null, boxes = taken(T, sc, true);
    [1, 0.85, 0.7, 0.55].forEach(function (u) { [0, 16, -16, 32, -32, 48, -48, 64, -64].forEach(function (d) {
      var q = { x: f.x + x * l * u - y * d, y: f.y + y * l * u + x * d }, bad = (1 - u) * 40 + Math.abs(d);
      if (q.x < 30 || q.y < 30 || q.x > T.w() - 30 || q.y > T.h() - 30 || Math.hypot(q.x - f.x, q.y - f.y) < 44) bad += 500;
      boxes.forEach(function (b) { if (Math.abs(q.x - b.x) < b.w / 2 + 28 && Math.abs(q.y - b.y) < b.h / 2 + 28) bad += 300; });
      if (!best || bad < best.bad) best = { x: q.x, y: q.y, bad: bad };
    }); });
    return best;
  }

  // The wind: a big arrow the way it blows, and its numbers, in a solid box in the corner (smaller on a small chart).
  // c: its corner, "bl" for bottom left and so on: at the top it's next to the N or the zoom buttons. Left out: where it goes for this hold.
  function windSize(T, c) {
    var k = small(T) ? 0.68 : 1, w = 196 * k, h = 72 * k; c = c || T.windCorner();
    var top = c[0] === "t", right = c[1] === "r";
    return { k: k, c: c, top: top, right: right, x: right ? T.w() - (top ? 60 : 10) - w : top ? 42 : 10, y: top ? 7 : T.h() - (k < 1 ? 20 : 28) - h, w: w, h: h };
  }
  // A small chart, like a phone's.
  function small(T) { return Math.min(T.w(), T.h()) < 330; }
  // (Not on a phone's wide view with the VOR on it: there's no room, and setting the VOR doesn't take the wind.)
  function windOn(T, sc) { return !!sc.wind && !(small(T) && S.vor && S.vor.wide); }
  function windBox(T, sc) {
    var b = windSize(T);
    return '<g class="hwindbox" transform="translate(' + b.x + " " + b.y.toFixed(1) + ") scale(" + b.k + ')"><rect class="hwindbg" width="196" height="72" rx="12"/>' +
      '<g transform="translate(38 36) rotate(' + (sc.wind.from + D.vors[sc.station].var) + ')"><path class="hwind" d="M0-25V22M-12 10 0 24 12 10"/></g>' +
      T.text(76, 26, "WIND", "hwindl") + T.text(76, 52, M.pad3(sc.wind.from) + " at " + sc.wind.kt, "hwindt") + "</g>";
  }

  // show: { sides, hold, tracks, plane, sectors, axis, names, mine, line, angle, path, wide }   wide: the VOR is on the chart too
  function picture(sc, show) {
    return function (T) {
      var s = "", span = (sc.legNm || sc.tas / 60) + 2.2, f = T.at(sc, { x: 0, y: 0 }), n, q, names = "";
      T.windy = windOn(T, sc);
      var off = taken(T, sc, show.plane !== false && show.heading === undefined);   // what labels keep off: more as they're placed
      if (show.inbound) {                                                // the inbound arrow and where its label goes, before the others
        var p1 = T.at(sc, onTrack(sc, legOf(sc))), p2 = T.at(sc, onTrack(sc, 0.2)), it = "inbound " + M.pad3(sc.inb), iq = beside(T, sc, p1, p2, it, show.hold, off);
        off.push({ x: iq.x, y: iq.y, w: tagW(T, it), h: tagH(T) });
      }
      // Sections: the entry for every way of arriving, as a pie round the fix. show.mine makes yours stand out.
      var R = Math.min(T.w(), T.h()) * 0.275;
      function ray(b, r) { b = (b + D.vors[sc.station].var) * Math.PI / 180; return { x: f.x + r * Math.sin(b), y: f.y - r * Math.cos(b) }; }
      if (show.sectors) {
        var parts = slices(sc, show.axis === undefined ? rightAxis(sc) : show.axis);
        Object.keys(parts).forEach(function (k) {
          var name = show.names ? show.names[k] : k, d = "M" + f.x + " " + f.y, n, q;
          for (n = 0; n <= 90; n++) { q = ray(parts[k][0] + (parts[k][1] - parts[k][0]) * n / 90, R); d += "L" + q.x.toFixed(2) + " " + q.y.toFixed(2); }
          s += '<path d="' + d + 'Z" class="hslice' + (show.tapping && !name ? " tapme" : "") + (show.fresh === k || show.reveal ? " hflash" : "") + '" data-s="' + k + '" fill="' + (COLORS[name] || "#5b6b7c") + '" fill-opacity="' + (show.preview ? [0.1, 0.18, 0.26][["direct", "parallel", "teardrop"].indexOf(k)] : !show.mine ? 0.28 : k === sc.entry ? 0.5 : 0.1) + '"/>';
          if (show.preview) return;
          var w = ((name || "?").length * 8 + 14) * tagK(T), h = tagH(T);
          q = nameIn(T, sc, parts[k], w, function (b, r) { return ray(b, R * r); }, off); off.push({ x: q.x, y: q.y, w: w, h: h });
          q = T.settle("section " + k, q); if (!q) return;
          names += '<g class="hslabel' + (show.fresh === k || show.reveal ? " hpop" : "") + '" data-pin="' + k + '"><rect x="' + (q.x - w / 2) + '" y="' + (q.y - h / 2) + '" width="' + w + '" height="' + h + '" rx="' + h / 2 + '" fill="' + (COLORS[name] || "#5b6b7c") + '"/>' + T.text(q.x, q.y + 5 * tagK(T), cap(name || "?"), "hsector", "middle") + "</g>";
        });
      }
      if (show.line !== undefined) {                                      // the line you're drawing, or drew
        var l1 = ray(show.line, R * 1.1), l2 = ray(show.line + 180, R * 1.1);
        names += '<line class="hcut' + (show.sectors && !show.preview ? " was" : "") + '" x1="' + l1.x + '" y1="' + l1.y + '" x2="' + l2.x + '" y2="' + l2.y + '"/>';
        if (!show.sectors || show.preview) {
          names += [l1, l2].map(function (p) { return '<circle class="hgrip" r="11" cx="' + p.x + '" cy="' + p.y + '"/>'; }).join("");
        }
      }
      var a = show.wide ? T.spot(nm(D.vors[sc.station].at)) : T.at(sc, sc.vor ? sc.vorAt : FIX);
      if (!lineOn()) s += radialLine(T, sc, show.wide);                   // (or it's under the VOR's own line)
      var there = show.wide && a.x > 0 && a.y > 0 && a.x < T.w() && a.y < T.h();
      if (there) s += '<circle class="hstation" cx="' + a.x.toFixed(1) + '" cy="' + a.y.toFixed(1) + '" r="17"/>';
      nameSpots(T, sc, show.wide).forEach(function (b) {
        if (b.vor) { s += tag(T, b, b.vor); return; }
        var o = T.settle("the fix", b);
        if (o) names += '<rect x="' + (o.x - b.w / 2).toFixed(1) + '" y="' + (o.y - b.h / 2).toFixed(1) + '" width="' + b.w + '" height="' + b.h + '" rx="4" class="hname on"/>' + T.text(o.x, o.y + 4 * tagK(T), sc.place.id, "hnamet on hfixname", "middle");
      });
      if (sc.vor && !show.sectors && !there) {                            // which way the station is
        var way = wayTo(sc), wl = tagW(T, way), spots = [], far = (sc.near ? 1 : -1) * span * (show.wide ? 1.9 : 0.92);
        function on(u, d) { q = T.at(sc, onTrack(sc, far * u)); spots.push(inside(T, { x: q.x + d[0], y: q.y + d[1] }, wl)); }
        [1, 0.8, 0.65].forEach(function (u) { on(u, [0, 0]); });
        [1, 0.8, 0.65].forEach(function (u) { [[0, 46], [0, -46], [wl / 2 + 40, 0], [-wl / 2 - 40, 0], [wl * 1.2, 0], [-wl * 1.2, 0]].forEach(function (d) { on(u, d); }); });
        var keep = off;
        if (show.sides) ["A", "B"].forEach(function (m) { var c = sideAt(T, sc, m), d = show.sides === "tap" ? 56 : 30; keep = keep.concat({ x: c.x, y: c.y, w: d, h: d }); });
        if (show.hold) keep = keep.concat(holdBoxes(T, show.holdSc || sc));
        if (show.tracks) keep = keep.concat(holdBoxes(T, sc, "R"), holdBoxes(T, sc, "L"));
        keep = keep.concat(milesBox(T, sc) || []);                        // (the chart says the miles too: leave that readable)
        q = firstClear(T, spots, wl, tagH(T), keep); off.push({ x: q.x, y: q.y, w: wl, h: tagH(T) });
        s += tag(T, q, T.way = way);
      }
      if (show.angle && show.line !== undefined && (!show.sectors || show.preview)) {
        // Its degrees, just past an end of the line, and staying at that end as the line turns, for as long as there's room.
        var turn = crossing(sc, show.line) + "°", tw = tagW(T, turn), th = tagH(T), ends = [l1, l2], spots = [];
        if (S.degAt && Math.hypot(f.x + S.degAt.x - l2.x, f.y + S.degAt.y - l2.y) < Math.hypot(f.x + S.degAt.x - l1.x, f.y + S.degAt.y - l1.y)) ends.reverse();
        ends.forEach(function (e) {
          var x = (e.x - f.x) / (R * 1.1), y = (e.y - f.y) / (R * 1.1), by = 15 + tw / 2 * Math.abs(x) + th / 2 * Math.abs(y);
          [[x * by, y * by], [0, (th / 2 + 14) * (y > 0 ? 1 : -1)], [(tw / 2 + 16) * (x > 0 ? 1 : -1), 0], [0, (th / 2 + 14) * (y > 0 ? -1 : 1)]].forEach(function (d) { spots.push(inside(T, { x: e.x + d[0], y: e.y + d[1] }, tw)); });
        });
        q = firstClear(T, spots, tw, th, off.concat([l1, l2].map(function (e) { return { x: e.x, y: e.y, w: 22, h: 22 }; }), show.hold ? holdBoxes(T, sc) : []), true);
        S.degAt = { x: q.x - f.x, y: q.y - f.y };
        names += tag(T, q, turn);
      }
      if (show.sides) ["A", "B"].forEach(function (m) {                   // "tap": waiting for your pick; "done": how it went
        var pick = show.sides === "tap", good = (m === "A") === sc.aIsHold, mine = S.answers[S.n] && S.answers[S.n].t === "Side " + m;
        q = T.settle("side " + m, sideAt(T, sc, m)); if (!q) return;
        s += '<g class="hsideg' + (pick ? " tap" : show.sides !== "done" ? "" : good ? " good" : mine ? " bad" : "") + '" data-side="' + m + '">' +
          (pick ? '<circle cx="' + q.x + '" cy="' + q.y + '" r="34" class="hsidehit"/><circle cx="' + q.x + '" cy="' + q.y + '" r="26" class="hsidering"/>' : "") +
          '<circle cx="' + q.x + '" cy="' + q.y + '" r="' + (pick ? 20 : 14) + '" class="hside"/>' + T.text(q.x, q.y + (pick ? 7 : 5), m, "hsidet", "middle") + "</g>";
      });
      if (show.tracks) ["R", "L"].forEach(function (t) { s += '<path class="htrack maybe" d="' + T.path(sc, M.racetrack(sc, t)) + 'Z"/>'; });
      if (show.hold) { var hs = show.holdSc || sc; s += cased(T.path(sc, M.racetrack(hs)) + "Z", "htrack") + (show.wide ? "" : arrows(T, hs, show.inbound)); }
      if (show.inbound) {                                                // an arrow along the inbound leg
        var an = Math.atan2(p2.y - p1.y, p2.x - p1.x);
        s += '<line class="hinb" x1="' + p1.x + '" y1="' + p1.y + '" x2="' + p2.x + '" y2="' + p2.y + '"/>' +
          '<path class="hinbhead" d="M3 0-15-9-11 0-15 9Z" transform="translate(' + p2.x + " " + p2.y + ") rotate(" + an * 180 / Math.PI + ')"/>';
        s += tag(T, iq, it);
      }
      if (show.path) s += cased(T.path(sc, show.path), "hpath") + (show.hold ? arrows(T, sc, show.inbound) : "");
      if (show.outTag) {
        var o1 = T.at(sc, show.outAt[0]), o2 = T.at(sc, show.outAt[show.outAt.length - 1]), ow = across(sc);
        var ox = T.at(sc, ow).x - f.x, oy = T.at(sc, ow).y - f.y, ol = Math.hypot(ox, oy) || 1; ox /= ol; oy /= ol;
        var outW = tagW(T, show.outTag), oa = 10 + outW / 2 * Math.abs(ox) + tagH(T) / 2 * Math.abs(oy), far = Math.max((o1.x - f.x) * ox + (o1.y - f.y) * oy, (o2.x - f.x) * ox + (o2.y - f.y) * oy, ol);   // outside both the flown leg and the hold's own
        s += tag(T, firstClear(T, [0.5, 0.3, 0.7, 0.1, 0.9, -0.15, 1.15].map(function (u) {
          var x = o1.x + (o2.x - o1.x) * u, y = o1.y + (o2.y - o1.y) * u, on = far - (x - f.x) * ox - (y - f.y) * oy + oa;
          return inside(T, { x: x + ox * on, y: y + oy * on }, outW);
        }), outW, tagH(T), off.concat(nameBox(T, sc), show.hold ? holdBoxes(T, sc) : [], (show.path || []).filter(function (p, n) { return n % 5 === 0; }).map(function (p) { p = T.at(sc, p); return { x: p.x, y: p.y, w: 4, h: 4 }; }))), show.outTag);
      }
      var planeOut = "";
      if (show.plane !== false && show.heading !== undefined) planeOut = plane(T, sc, FIX, show.heading);   // in the hold: over the fix
      else if (show.plane !== false) {
        // Your airplane, AWAY miles out and coming straight in. The entry goes by heading, so it sits
        // on the line back along the heading (wind drift left out). Off the screen, a marker on the edge points to it.
        var hb = (sc.hdg + 180) * Math.PI / 180, away = planeAway(), p = { x: Math.sin(hb) * away, y: Math.cos(hb) * away };
        q = T.at(sc, p);
        s += '<line class="harrive"' + (S.demo ? ' opacity="' + (1 - S.demo.u).toFixed(2) + '"' : "") + ' x1="' + q.x + '" y1="' + q.y + '" x2="' + f.x + '" y2="' + f.y + '"/>';
        if (S.demo) q = T.at(sc, S.demo.p);                               // (moved aside in the VOR's walk-through)
        planeOut = onScreen(T, q) ? plane(T, sc, p, S.demo ? S.demo.h : sc.hdg, q) : pin(T, sc, q);
      }
      s += names + planeOut;
      if (show.plane !== false && (f.x < 0 || f.y < 0 || f.x > T.w() || f.y > T.h())) s += pin(T, sc, f, true);
      if (T.windy && !T.late) s += windBox(T, sc);
      return s;
    };
  }
  // The radial you hold on, dashed: out of the VOR and past the hold. wide: from where the VOR is printed.
  function radialLine(T, sc, wide) {
    var span = ((sc.legNm || sc.tas / 60) + 2.2) * 1.6, far = T.at(sc, onTrack(sc, span)), back = T.at(sc, onTrack(sc, -span));
    var a = sc.vor ? (wide ? T.spot(nm(D.vors[sc.station].at)) : T.at(sc, sc.vorAt)) : back, b = sc.vor && sc.near ? back : far;
    return '<line class="hradial" x1="' + a.x + '" y1="' + a.y + '" x2="' + b.x + '" y2="' + b.y + '"/>';
  }
  var AWAY = 10;
  // How far out the airplane is now: AWAY until it flies in to the fix, at the first heading step.
  function planeAway() { return S.near === undefined ? AWAY : S.near; }                                                          // miles from the fix the airplane starts
  // The airplane is off the screen: a round marker on the edge, the airplane inside it, pointing its way.
  // Tap it to go and look.
  function pin(T, sc, q, fix) {
    var W = T.w(), H = T.h(), o = pinAt(T, sc, q), e = T.settle(fix ? "way back" : "marker", o) || o, x = e.x, y = e.y, dx = q.x - W / 2, dy = q.y - H / 2, a = Math.atan2(dy, dx) * 180 / Math.PI;
    T.pin(x, y, q);
    var lx = Math.max(60, Math.min(W - 60, x - dx / Math.hypot(dx, dy) * 52)), ly = Math.max(16, Math.min(H - 16, y - dy / Math.hypot(dx, dy) * 52));
    return '<g class="hpin" transform="translate(' + x.toFixed(1) + " " + y.toFixed(1) + ") scale(" + pinSize(T) + ')"><path class="hpin-point" d="M38 0 22-12V12Z" transform="rotate(' + a.toFixed(1) + ')"/>' +
      '<circle r="27" class="hpin-ring"/>' + (fix ? '<path class="hpin-hold" d="M-6-13A6 6 0 0 1 6-13V7A6 6 0 0 1-6 7Z"/><circle r="3.5" class="hpin-fix" cy="7"/>' :
        '<g transform="rotate(' + (sc.hdg + D.vors[sc.station].var).toFixed(1) + ') scale(.72)">' + PLANE + "</g>") + "</g>" +
      (fix ? tag(T, { x: lx, y: ly }, "Back to " + sc.place.id) : "");
  }
  // Where on the edge that marker goes: on the way to q, or slid along the edge from there, clear of the wind box and the buttons.
  function pinSize(T) { return small(T) ? 0.8 : 1; }
  function edgeAt(T, q) {
    var W = T.w(), H = T.h(), cx = W / 2, cy = H / 2, dx = q.x - cx, dy = q.y - cy, m = 40 * pinSize(T);
    var t = Math.min(dx ? (dx > 0 ? W - m - cx : m - cx) / dx : Infinity, dy ? (dy > 0 ? H - m - 9 - cy : m - cy) / dy : Infinity);   // (9: off the small print)
    return { x: cx + dx * t, y: cy + dy * t };
  }
  function pinAt(T, sc, q) {
    var W = T.w(), H = T.h(), m = 40 * pinSize(T), far = 30 * pinSize(T), e = edgeAt(T, q), boxes = taken(T, sc), best = null, u;
    function look(x, y) {
      var d = Math.hypot(x - e.x, y - e.y);
      if ((!best || d < best.d) && !boxes.some(function (b) { return Math.abs(x - b.x) < b.w / 2 + far && Math.abs(y - b.y) < b.h / 2 + far; })) best = { x: x, y: y, d: d };
    }
    look(e.x, e.y);
    if (!best) {
      for (u = m; u <= W - m; u += 4) { look(u, m); look(u, H - m - 9); }
      for (u = m; u <= H - m - 9; u += 4) { look(m, u); look(W - m, u); }
    }
    return best || e;
  }
  function onScreen(T, q) { return q.x > 40 && q.y > 40 && q.x < T.w() - 40 && q.y < T.h() - 40; }
  // The box your airplane takes up before it flies in: names keep off it.
  function planeBox(T, sc) {
    var q = T.at(sc, spotAt(sc.hdg + 180, AWAY)), out = !onScreen(T, q); if (out) q = pinAt(T, sc, q);
    out = out ? 60 * pinSize(T) : 46;
    return { x: q.x, y: q.y, w: out, h: out };
  }
  // The spot it slides to in the VOR's walk-through: names keep off that one too, all along.
  function demoBox(T, sc) { var q = S.demo && T.at(sc, S.demo.to); return q ? [{ x: q.x, y: q.y, w: 46, h: 46 }] : []; }
  // On the chart, off the small print at the bottom, and off the wind box when that's up (T.windy).
  function inside(T, q, w) {
    var h = tagH(T) / 2, x = Math.max(w / 2 + 4, Math.min(T.w() - w / 2 - 4, q.x)), y = Math.max(h + 2, Math.min(T.h() - h - (x + w / 2 > T.w() - 300 ? 24 : 2), q.y));
    var b = T.windy && windSize(T), over = b && (b.right ? x + w / 2 + 4 - b.x : b.x + b.w + w / 2 + 4 - x), past = b && (b.top ? b.y + b.h + h + 4 - y : y + h + 4 - b.y);
    if (b && over > 0 && past > 0) { if (past < over) y += b.top ? past : -past; else x += b.right ? -over : over; }   // the shorter way
    return { x: x, y: y };
  }
  // The first of these spots where a w by h label is on the chart and clear of the boxes. If none is: the nearest place that is
  // (unless it has to stay on its spots), or else the least bad. A box with soft: better not, but it may.
  function firstClear(T, spots, w, h, boxes, stay) {
    var best = null, grid = [], x, y;
    function look(q, bad) {
      if (q.x < w / 2 || q.y < h / 2 || q.x > T.w() - w / 2 || q.y > T.h() - h / 2) bad += 50;
      boxes.forEach(function (o) {
        var x = (w + o.w) / 2 + 4 - Math.abs(q.x - o.x), y = (h + o.h) / 2 + 4 - Math.abs(q.y - o.y);
        if (x > 0 && y > 0) bad += o.soft || 100 + Math.min(x, w) * Math.min(y, h) / 10;            // (the more it covers, the worse)
      });
      if (!best || bad < best.bad) best = { x: q.x, y: q.y, bad: bad };
    }
    spots.forEach(function (q) { look(q, q.bad || 0); });
    best.spots = spots;
    if (best.bad < 100 || stay) return best;
    for (y = h / 2 + 4; y < T.h() - h / 2; y += 14) for (x = w / 2 + 4; x < T.w() - w / 2; x += 20) grid.push(inside(T, { x: x, y: y }, w));
    grid.forEach(function (q) { look(q, 40 + Math.hypot(q.x - spots[0].x, q.y - spots[0].y) / 10); });
    return best;
  }
  // What labels keep off: the zoom buttons, the N, your airplane on its way in (or its marker), and the wind box.
  function taken(T, sc, arriving) {
    var b = windOn(T, sc) && windSize(T), out = [{ x: T.w() - 30, y: 55, w: 44, h: 94 }, { x: 20, y: 26, w: 24, h: 36 }];
    if (arriving) out = out.concat(planeBox(T, sc), demoBox(T, sc));
    if (b) out.push({ x: b.x + b.w / 2, y: b.y + b.h / 2, w: b.w, h: b.h });
    return out;
  }
  // Where a tag that says t goes beside the line from p to q: clear of it, of the chart's own name for the fix, and of what's taken.
  // Once the hold is drawn it's on the side without it. Before that it's the upper side if there's room, so it gives no turns away.
  function beside(T, sc, p, q, t, held, off) {
    var dx = q.x - p.x, dy = q.y - p.y, l = Math.hypot(dx, dy) || 1, x = -dy / l, y = dx / l, w = tagW(T, t), f = T.at(sc, FIX), a, spots = [];
    if (held) { a = T.at(sc, across(sc)); if ((a.x - f.x) * x + (a.y - f.y) * y > 0) { x = -x; y = -y; } }
    else if (y > 0 || (y === 0 && x > 0)) { x = -x; y = -y; }
    a = 9 + w / 2 * Math.abs(x) + tagH(T) / 2 * Math.abs(y);
    (held ? [1] : [1, -1]).forEach(function (side) { [0.5, 0.3, 0.1, 0.7, -0.1, -0.3, 0.9].forEach(function (u) {
      spots.push(inside(T, { x: p.x + dx * u + x * a * side, y: p.y + dy * u + y * a * side }, w));
    }); });
    return firstClear(T, spots, w, tagH(T), off.concat(nameBox(T, sc)));
  }
  // Where the chart's own name for the fix is.
  function nameBox(T, sc) {
    var f = T.at(sc, FIX), m = NAME_AT[sc.place.id], k = T.k();
    return m ? [{ x: f.x + (m[0] + m[2]) / 2 * k, y: f.y - (m[1] + m[3]) / 2 * k, w: (m[2] - m[0]) * k, h: (m[3] - m[1]) * k }] : [];
  }
  // Where the chart prints the miles from the VOR to the fix, in a box (null: not known for this one).
  function milesBox(T, sc) {
    var at = (DME_BOX[sc.place.id] || {})[sc.station]; if (!at) return null;
    var v = D.vors[sc.station].var * Math.PI / 180, q = T.at(sc, { x: at[0] * Math.cos(v) - at[1] * Math.sin(v), y: at[0] * Math.sin(v) + at[1] * Math.cos(v) });
    var w = T.k() * 0.9 * (PRINT[sc.place.id] || 1);
    return { x: q.x, y: q.y, w: w, h: w };
  }
  // A hold as small boxes, for labels to keep off: its outline and its middle.
  function holdBoxes(T, sc, turns) {
    var r = M.racetrack(sc, turns).map(function (p) { return T.at(sc, p); }), out = [], i, n = r.length / 2;   // (the leg's end, the fix, a turn, a turn)
    function mix(a, b, u) { return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u }; }
    function box(q, d) { out.push({ x: q.x, y: q.y, w: d, h: d }); }
    var side = Math.hypot(r[n].x - r[1].x, r[n].y - r[1].y);
    for (i = 0; i <= 12; i++) { var a = mix(r[0], r[1], i / 12), b = mix(r[n + 1], r[n], i / 12); box(a, 6); box(b, 6); box(mix(a, b, 0.5), side * 0.6); }
    for (i = 2; i < r.length; i += 4) box(r[i], 6);
    return out;
  }
  // Labels: a fifth bigger on a computer's chart. tagW: how wide one that says t is.
  function tagK(T) { return Math.min(T.w(), T.h()) > 560 ? 1.2 : 1; }
  function tagW(T, t) { return (t.length * 7.3 + 14) * tagK(T); }
  function tagH(T) { return 24 * tagK(T); }
  function tag(T, q, t) {
    var w = tagW(T, t), p = inside(T, q, w);
    if (T.late) { T.late.push({ x: p.x, y: p.y, w: w, t: t, spots: q.spots || [] }); return ""; }
    return label(T, p, w, t);
  }
  function label(T, p, w, t) {
    var h = tagH(T);
    p = T.settle(t, p); if (!p) return "";
    return '<rect class="htag" x="' + (p.x - w / 2) + '" y="' + (p.y - h / 2) + '" width="' + w + '" height="' + h + '" rx="7"/>' + T.text(p.x, p.y + 4.5 * tagK(T), t, "htagt", "middle");
  }
  function wayTo(sc) { return "to " + stationName(sc) + " " + sc.dme + " NM"; }
  // One line of a walk-through on the chart: the picture, what's lit over it, then the wind's numbers and the labels on top of both. While
  // T.late is a list, labels go in there instead of on the chart, and what's lit leaves boxes to keep off in T.keep. What's lit has its
  // label where it wants it, off anything else that's lit; the picture's own labels make way. named: a line has named the station (a
  // small chart only has room for which way it is once that's what it's about).
  function walkPicture(sc, b, named) {
    return function (T) {
      T.late = []; T.keep = []; T.way = ""; T.held = b.show.hold ? holdBoxes(T, sc) : [];
      var s = picture(sc, b.show)(T), own = T.late, at = b.show.plane !== false && (b.show.heading !== undefined || !planeAway()), f = T.at(sc, FIX), h = tagH(T), lit;
      T.late = [];
      b.lit.forEach(function (m, n) {
        var k = T.keep.length, l = T.late.length;
        s += m(T, sc);
        T.keep.slice(k).concat(T.late.slice(l)).forEach(function (x) { x.by = n; });
      });
      lit = T.late; T.late = null;
      own = own.filter(function (l) { return (named || !small(T) || l.t !== T.way) && !lit.some(function (o) { return o.t === l.t; }); });
      var off = taken(T, sc, b.show.plane !== false && !at).concat(at ? { x: f.x, y: f.y, w: 46, h: 46 } : []);
      function hit(l, boxes) { return boxes.some(function (o) { return Math.abs(l.x - o.x) < (l.w + o.w) / 2 + 2 && Math.abs(l.y - o.y) < (h + o.h) / 2 + 2; }); }
      function put(l, near, also, by) {                                  // by: only this far from where it wants to be, if that's clear of the rest
        var all = off.concat(near), spots = [l].concat(l.spots), q, a, d;
        if (hit(l, all)) {
          if (by) for (d = 7; d <= by; d += 7) for (a = 0; a < 360; a += 30) spots.push(inside(T, { x: l.x + d * Math.cos(a * Math.PI / 180), y: l.y + d * Math.sin(a * Math.PI / 180) }, l.w));
          q = firstClear(T, spots, l.w, h, all.concat(also), !!by);
          if (by && hit({ x: q.x, y: q.y, w: l.w }, off)) q = firstClear(T, spots, l.w, h, all.concat(also));
          l.x = q.x; l.y = q.y;
        }
        off.push({ x: l.x, y: l.y, w: l.w, h: h });
        return label(T, l, l.w, l.t);
      }
      var tags = lit.map(function (l) { return put(l, T.keep.filter(function (k) { return k.by !== l.by; }), T.keep.concat(nameBox(T, sc)), h * 1.6); });
      var rest = nameBox(T, sc).concat(b.show.hold ? holdBoxes(T, sc) : [], b.show.tracks ? holdBoxes(T, sc, "R").concat(holdBoxes(T, sc, "L")) : []);
      return s + (T.windy ? windBox(T, sc) : "") + tags.concat(own.map(function (l) { return put(l, T.keep, rest); })).join("");
    };
  }
  // Boxes along a lit line through these spots on the screen, for labels to keep off.
  function keepOff(T, qs) {
    if (T.late) qs.forEach(function (q, n) {
      var p = qs[Math.max(0, n - 1)], k = Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) / 14) || 1, i;
      for (i = 1; i <= k; i++) T.keep.push({ x: p.x + (q.x - p.x) * i / k, y: p.y + (q.y - p.y) * i / k, w: 8, h: 8 });
    });
  }
  // The part of the line from p to q that's on the chart, clear of the edge, with its ends clear of the buttons, the wind box and the airplane's marker.
  function onChart(T, sc, p, q) {
    var lo = 0, hi = 1;
    [[p.x, q.x - p.x, T.w() - 16], [p.y, q.y - p.y, T.h() - 26]].forEach(function (k) {
      if (!k[1]) { if (k[0] < 16 || k[0] > k[2]) hi = -1; return; }
      var a = (16 - k[0]) / k[1], b = (k[2] - k[0]) / k[1];
      lo = Math.max(lo, Math.min(a, b)); hi = Math.min(hi, Math.max(a, b));
    });
    if (hi <= lo) { lo = 0; hi = 1; }
    function at(u) { return { x: p.x + (q.x - p.x) * u, y: p.y + (q.y - p.y) * u }; }
    var boxes = taken(T, sc, planeAway() > 0), step = 3 / (Math.hypot(q.x - p.x, q.y - p.y) || 1), a = lo, b = hi;
    function under(u) { var e = at(u); return boxes.some(function (b) { return Math.abs(e.x - b.x) < b.w / 2 + 12 && Math.abs(e.y - b.y) < b.h / 2 + 12; }); }
    while (b > lo && under(b)) b -= step;
    while (a < b && under(a)) a += step;
    return a < b ? [at(a), at(b)] : [at(lo), at(hi)];
  }

  // The names on a hold's picture and where they go: the fix's, when it's too small to read on the chart, and on a wide view the VOR's.
  function nameSpots(T, sc, wide) {
    var f = T.at(sc, FIX), arrive = [f, T.at(sc, spotAt(sc.hdg + 180, AWAY))], out = [], span = legOf(sc) + 2.2, off = taken(T, sc, true), a, t, ring;
    if (wide && sc.vor) {
      a = T.spot(nm(D.vors[sc.station].at)); t = stationName(sc) + " VOR";
      if (a.x > 0 && a.y > 0 && a.x < T.w() && a.y < T.h()) { out.push(room(T, a, 17, tagW(T, t), tagH(T), [[a, f], arrive], off)); out[0].vor = t; off.push(out[0]); }
    }
    if (T.small()) {
      ring = M.racetrack(sc).map(function (p) { return T.at(sc, p); });
      out.push(room(T, f, 11, (sc.place.id.length * 7.4 + 8) * tagK(T), 16 * tagK(T), ring.map(function (p, n) { return [p, ring[(n + 1) % ring.length]]; }).concat([arrive, [T.at(sc, onTrack(sc, -span)), T.at(sc, onTrack(sc, span))]]), off));
    }
    return out;
  }
  // Where a w by h name goes by the ring at a (r: its size): under it, over it or beside it, wherever it's on the chart, clear of
  // the buttons and the small print, and off these lines (pairs of spots on the screen) and boxes.
  function room(T, a, r, w, h, lines, boxes) {
    var W = T.w(), H = T.h(), best = null, up = r + 5 + h / 2, by = r + 5 + w / 2;
    [[0, up], [0, -up], [by, 0], [-by, 0]].forEach(function (d, n) {
      var x = a.x + d[0], y = a.y + d[1], bad = n * 0.1, right = x + w / 2, low = y + h / 2;
      if (x - w / 2 < 4 || right > W - 4 || y - h / 2 < 4 || low > H - 4 || (low > H - 24 && right > W - 300) || (right > W - 66 && y < 124)) bad += 1000;
      lines.forEach(function (l) {
        for (var k = Math.ceil(Math.hypot(l[1].x - l[0].x, l[1].y - l[0].y) / 6) || 1, i = 0; i <= k; i++)
          if (Math.abs(l[0].x + (l[1].x - l[0].x) * i / k - x) < w / 2 + 3 && Math.abs(l[0].y + (l[1].y - l[0].y) * i / k - y) < h / 2 + 3) bad++;
      });
      boxes.forEach(function (b) { if (Math.abs(x - b.x) < (w + b.w) / 2 + 2 && Math.abs(y - b.y) < (h + b.h) / 2 + 2) bad += 20; });
      if (!best || bad < best.bad) best = { x: x, y: y, w: w, h: h, bad: bad };
    });
    return best;
  }

  // Where a section's name (w wide) goes: the middle of its slice, or off to one side if something else is there or it would hide some
  // of the hold, above all its arrows. Better inside the circle than sticking out of it.
  function nameIn(T, sc, part, w, ray, off) {
    var spots = [], hold = holdBoxes(T, sc).filter(function (b) { return b.w === 6; }).map(function (b) { b.soft = 1; return b; })
      .concat(waySpots(sc).map(function (a) { var q = T.at(sc, a); return { x: q.x, y: q.y, w: 14, h: 14, soft: 9 }; }));
    var f = ray(0, 0), e = ray(0, 1), R = Math.hypot(e.x - f.x, e.y - f.y), h = tagH(T);
    [0.5, 0.43, 0.57, 0.36, 0.64, 0.3, 0.7, 0.24, 0.76].forEach(function (u) { [0.7, 0.63, 0.56, 0.77, 0.84].forEach(function (far) {
      var q = ray(part[0] + (part[1] - part[0]) * u, far);
      q.bad = Math.max(0, Math.hypot(Math.abs(q.x - f.x) + w / 2, Math.abs(q.y - f.y) + h / 2) - R - 8) / 5; spots.push(q);
    }); });
    return firstClear(T, spots, w, h, (off || taken(T, sc, true)).concat(hold), true);
  }

  // The heading indicator trick: your nose at the top, and the part the outbound course falls in is the entry.
  function dial(hdg, turns, out) {
    var s = '<svg class="hdial" viewBox="-100 -112 200 216" role="img" aria-label="Heading indicator showing ' + M.pad3(hdg) + '">';
    function xy(a, r) { a *= Math.PI / 180; return (r * Math.sin(a)).toFixed(1) + " " + (-r * Math.cos(a)).toFixed(1); }
    function wedge(a, b, c) { var d = "M0 0"; for (var i = a; i <= b; i += 5) d += "L" + xy(i, 92); return '<path d="' + d + 'Z" fill="' + c + '" opacity=".3"/>'; }
    var m = turns === "R" ? 1 : -1;
    function span(a, b, c) { return m > 0 ? wedge(a, b, c) : wedge(-b, -a, c); }
    s += '<circle r="92" class="hface"/>' + span(0, 70, COLORS.teardrop) + span(-110, 0, COLORS.parallel) + span(70, 250, COLORS.direct);
    for (var n = 0; n < 360; n += 30) {
      var a = n - hdg, p = xy(a, 78).split(" ");
      s += '<path class="htick" d="M' + xy(a, 92) + "L" + xy(a, 85) + '"/><text class="hnum" text-anchor="middle" x="' + p[0] + '" y="' + (+p[1] + 5) + '">' +
        ({ 0: "N", 90: "E", 180: "S", 270: "W" }[n] || n / 10) + "</text>";
    }
    [["Teardrop", 35], ["Parallel", -55], ["Direct", 160]].forEach(function (z) {
      var q = xy(z[1] * m, 48).split(" ");
      s += '<text class="hzone" text-anchor="middle" x="' + q[0] + '" y="' + (+q[1] + 4) + '">' + z[0] + "</text>";
    });
    if (out) s += '<path class="hout" d="M0 0L' + xy(out - hdg, 90) + '"/><circle class="houtdot" r="5" cx="' + xy(out - hdg, 90).replace(" ", '" cy="') + '"/>';
    return s + '<path class="hnose" d="M0-95 6-108H-6Z"/><g class="hplane" transform="scale(.75)">' + PLANE + "</g></svg>";
  }

  /* ======================== the clearance ======================== */

  function stationName(sc) { return D.vors[sc.station].name; }
  function where(sc) {                                                    // "the Bonham 191 radial", "Victor 15"
    if (sc.airway) return "Victor " + sc.airway.slice(1);
    return (sc.vor ? "the " + stationName(sc) + " " : "the ") + M.pad3(sc.radial) + " radial";
  }
  // Like a real one, what's standard isn't said: right turns and one-minute legs.
  var NO_REVIEW = ["Holding side", "Turns", "Entry"];                      // mistakes with no "Go over it": the written why is enough
  // "Your clearance" stays open or closed the way you left it, on every step and the results. first: until you've touched it.
  function clearanceCard(sc, first) {
    return '<details class="card hclr" id="h-clr"' + ((prefs.clr ? prefs.clr === "open" : first) ? " open" : "") + '><summary>Your clearance</summary><p>' + esc(clearance(sc)) + "</p></details>";
  }
  document.addEventListener("click", function (e) {                       // before the browser flips it (keyboard comes here too)
    var m = e.target.closest && e.target.closest("#h-clr > summary");
    if (m) { prefs.clr = m.parentNode.open ? "closed" : "open"; keep(); }
  });
  function clearance(sc) {
    return sc.callsign + ", cleared to " + sc.place.name + ", hold " + sc.dir + " on " + where(sc) +
      (sc.legNm ? ", " + sc.legNm + " mile legs" : "") + (sc.turns === "L" ? ", left turns" : "") +
      ". Maintain " + sc.alt.toLocaleString("en-US") + ". Expect further clearance " + sc.efc + ".";
  }
  var DIGIT = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "niner"];
  var ALPHA = { A: "alpha", E: "echo", T: "tango" };
  function digits(s) { return String(s).split("").map(function (c) { return DIGIT[+c] || ALPHA[c] || c; }).join(" "); }
  // The same words in the pieces they were recorded in (tools/make_holding_voices.py).
  function pieces(sc) {
    return [sc.callsign, "cleared to " + sc.place.name + ", hold " + sc.dir + " on " + where(sc)]
      .concat(sc.legNm ? [sc.legNm + " mile legs"] : [], sc.turns === "L" ? ["left turns"] : [],
        ["Maintain " + sc.alt.toLocaleString("en-US"), "Expect further clearance " + sc.efc]);
  }
  // For a device that can't play the recordings: the words its own voice should read.
  function spoken(sc) {
    var cs = sc.callsign.split(" "), st = stationName(sc);
    st = SAY[st] || st;
    return cs[0] + " " + digits(cs.slice(1).join("")) + ", cleared to " +
      (sc.vor ? PLACES[sc.place.id] + " intersection" : "the " + st + " " + (D.vors[sc.station].kind === "VORTAC" ? "vor tack" : "V O R")) +
      ", hold " + sc.dir + " on " + (sc.airway ? "Victor " + SAY[sc.airway] : "the " + (sc.vor ? st + " " : "") + digits(M.pad3(sc.radial)) + " radial") +
      (sc.legNm ? ", " + DIGIT[sc.legNm] + " mile legs" : "") + (sc.turns === "L" ? ", left turns" : "") +
      ". Maintain " + DIGIT[sc.alt / 1000] + " thousand. Expect further clearance " + digits(sc.efc) + ".";
  }
  var Sound = window.ChairFlyingSound, clips = null, speech = !!(Sound && Sound.sayPieces);
  function hush() { if (speech) Sound.hush(); }
  // Looked up again each time the section opens, so a page left open doesn't miss newer recordings.
  function findClips(tries) {
    if (!window.fetch) return Promise.resolve();
    return fetch("voices/holding/index.json", { cache: "no-store" }).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (x) { clips = x; })
      .catch(function () { if ((tries || 0) < 4) return new Promise(function (ok) { setTimeout(ok, 1000); }).then(function () { return findClips((tries || 0) + 1); }); });
  }
  // Every walk-through line of this hold, downloaded at the start, so none is missing when it's time to say it.
  function fetchTeach(sc, qs) {
    if (!speech) return;
    findClips().then(function () {
      var files = [];
      qs.forEach(function (q) { (q.walk || []).forEach(function (b) { files = files.concat(teachFile(sc, b.t) || []); }); });
      REVIEW_SAYS.forEach(function (t) { files = files.concat(teachFile(sc, t) || []); });
      Sound.fetchClips(files);
    });
  }
  findClips();
  // The files for a clearance, or null if a piece isn't recorded.
  function filesFor(sc) {
    var v = VOICE[sc.place.id], f;
    if (v && clips) {                                                     // its own voice, if every piece is there
      var hhmm = String(sc.efc);
      f = pieces(sc).slice(0, -1).map(function (p) { return v + "|" + p; }).concat([v + "|Expect further clearance", v + "|efc-hh|" + hhmm.slice(0, 2), v + "|efc-mm|" + hhmm.slice(2)])
        .map(function (p) { return clips[p] && "holding/" + clips[p]; });
      if (f.every(Boolean)) return f;
    }
    f = clips && pieces(sc).map(function (p) { return clips[p] && "holding/" + clips[p]; });
    return f && f.every(Boolean) ? f : null;
  }
  // The walk-through line's recording, in the fix's own voice when it has one.
  function teachFile(sc, t) {
    var v = VOICE[sc.place.id], k = clips && ((v && clips[v + "|teach|" + t]) || clips["teach|" + t]);
    return k ? ["holding/" + k] : null;
  }
  // How fast the clearance is played, in percent of the recording (the − and + by "Hear it").
  function rate() { var r = +prefs.rate; return r >= 50 && r <= 200 ? r : 100; }
  // On the radio, with the same voice and static as Tower in the traffic pattern.
  function sayIt(sc) {
    if (!speech) return;
    hush();
    Sound.unlock();
    Sound.setEnabled(true);                        // they asked to hear it
    Sound.sayPieces(filesFor(sc), spoken(sc), "tower", null, rate() / 100, true);
  }

  /* ======================== the questions ======================== */

  function tn(t) { return t === "R" ? "right" : "left"; }
  function turnTo(dir, h) { return dir ? "Turn " + tn(dir) + " to heading " + M.pad3(h) : "Stay on heading " + M.pad3(h); }
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  // The right answer plus wrong ones, without repeats.
  function opts(right, wrong, inOrder) {
    var seen = [right], list = [{ t: right, ok: true }];
    wrong.forEach(function (w) { if (seen.indexOf(w) < 0 && list.length < 4) { seen.push(w); list.push({ t: w }); } });
    return inOrder ? list.sort(function (a, b) { return a.t < b.t ? -1 : 1; }) : shuffle(list);
  }

  function questions(sc) {
    var f = sc.place.id, st = stationName(sc), O = M.pad3(sc.out), I = M.pad3(sc.inb), q = [];
    var opposite = M.compass(sc.out + 180), other = sc.turns === "R" ? "L" : "R";
    var first = M.firstHeading(sc.entry, sc.out, sc.turns), dir = M.firstTurn(sc.entry, sc.hdg, first, sc.turns);

    sc.aIsHold = Math.random() < 0.5;
    q.push({
      name: "Holding side", ask: "Which side of " + f + " will you hold on? Tap A or B on the chart, or pick below.",
      tip: "Start at the fix and go the way ATC said: " + sc.dir + ". The hold sits on that side.",
      opts: [{ t: "Side A", ok: sc.aIsHold }, { t: "Side B", ok: !sc.aIsHold }],
      why: "\"Hold " + sc.dir + "\" means the hold is " + sc.dir + " of " + f + "." + (sc.vor ?
        (sc.near ? " That puts you between " + st + " and the fix." : " That's the far side of the fix, away from " + st + ".") : " The " + M.pad3(sc.radial) + " radial runs out that way."),
      before: { sides: "tap" }, after: { sides: "done", hold: false, inbound: true }
    });
    q.push({
      name: "Inbound course", ask: "What is the inbound course?",
      tip: "The inbound leg always flies to the fix. You're holding " + sc.dir + ", so you fly " + opposite + " to get back to it. Will that be the radial's number, or its opposite?",
      opts: opts(I, [O, M.pad3(sc.inb + 90), M.pad3(sc.inb - 90)], true),
      why: "Inbound is " + opposite + ", " + I + ". " + (sc.near ?
        "You fly away from " + st + " on the way in, so the inbound course is the same number as the radial." :
        "You fly toward " + st + " on the way in, so it's the opposite of the " + M.pad3(sc.radial) + " radial: " + (sc.radial > 180 ? "take away" : "add") + " 180.") +
        " Outbound is " + O + ".",
      before: {}, after: { inbound: true }
    });
    q.push({
      name: "Turns", ask: "Which way are the turns in this hold?",
      tip: "Right turns are standard, so ATC only says the direction when it's left.",
      opts: [{ t: "Right turns", ok: sc.turns === "R" }, { t: "Left turns", ok: sc.turns === "L" }],
      why: sc.turns === "L" ? "ATC said left turns, so this is a nonstandard hold." : "ATC didn't say, so it's standard: right turns.",
      before: { inbound: true, tracks: true }, after: { hold: true, inbound: true }
    });
    var rel = M.norm(sc.out - sc.hdg);
    q.push({
      name: "Entry sections", draw: true, middle: true,
      ask: "Split the chart into the three entry sections.",
      tip: "The dashed course through the fix is your first line. For the second, picture it lying on the inbound leg, then swing it 70° into the hold. Grab the black line and turn it there. Drag anywhere else to move the chart.",
      opts: [{ t: "A line at 70°, small slice on the side without the hold", ok: true }],
      why: "The big half is direct. Past the fix, the medium slice on the hold's side is parallel, and the small slice on the other side is teardrop."
    });
    q.push({
      name: "Entry", ask: "You're direct to " + f + ", heading " + M.pad3(sc.hdg) + ". Which entry?",
      tip: "Follow the dotted line from your airplane to the fix. The section it comes through is your entry.",
      middle: true,
      opts: ["Direct", "Teardrop", "Parallel"].map(function (t) { return { t: t, ok: t.toLowerCase() === sc.entry }; }),
      why: "You're coming from the " + M.compass(sc.hdg + 180) + ". That's " + { direct: "the big half, so it's a direct entry.",
        teardrop: "the small slice, past the fix and away from the hold, so it's a teardrop entry.",
        parallel: "the medium slice, past the fix and on the hold's side, so it's a parallel entry." }[sc.entry],
      dial: "Outbound " + O + " is " + Math.abs(rel) + "° " + (rel >= 0 ? "right" : "left") + " of your nose. With " + tn(sc.turns) + " turns, that part of the dial is " + sc.entry + ".",
      before: { hold: true, plane: true, sectors: true }, after: { hold: true, plane: true, sectors: true, mine: true }
    });
    if (vorOn()) {
      var way = sc.vor ? (sc.near ? "away from " : "toward ") : "to ", flag = sc.near ? "FROM" : "TO";
      q.push({
        name: "Set the VOR", vor: true, did: "You set: ", ask: "Set the OBS for this hold.",
        tip: "The needle has to read right on the inbound leg: that's the leg you fly exactly on the line. So which way do you fly it, and is that TO " + st + " or FROM it?",
        opts: [{ t: "OBS " + I + ", your inbound course", ok: true }],
        why: "Inbound you fly " + I + ", " + way + st + ". So set " + I + ": the flag says " + flag + ", and you turn toward the needle to get back on the line." +
          (sc.vor ? "" : " It flips to FROM as you cross " + st + ", and back to TO abeam it, when the outbound clock starts."),
        brief: "OBS " + I + ", because inbound you fly " + I + " " + way + st + ". The flag says " + flag + ", and you turn toward the needle to get back on the line." +
          (sc.vor ? "" : " It flips to FROM as you cross, and back to TO abeam."),
        before: { hold: true, plane: true, wide: true }, after: { hold: true, plane: true, inbound: true }
      });
    }
    function nmi(n) { return n + (n === 1 ? " nautical mile" : " nautical miles"); }
    var td = M.firstHeading("teardrop", sc.out, sc.turns);
    q.push({
      name: "First heading", arrive: true, ask: "You cross " + f + " on heading " + M.pad3(sc.hdg) + ". What do you do first? (No wind correction yet.)",
      tip: { direct: "Direct entry: turn the same way as the hold, onto the outbound heading.",
        teardrop: "Teardrop: flip your inbound course around, then go 30° from there, toward the holding side.",
        parallel: "Parallel: fly the outbound heading along the course first, then turn back toward the holding side." }[sc.entry],
      opts: opts(turnTo(dir, first), [
        turnTo(M.firstTurn("direct", sc.hdg, sc.out, sc.turns), sc.out),
        turnTo(M.firstTurn("teardrop", sc.hdg, td, sc.turns), td),
        turnTo(other, sc.inb), turnTo(sc.turns, sc.out + (sc.turns === "R" ? 30 : -30))]),
      why: { direct: "Turn " + tn(sc.turns) + ", the hold's way, to the outbound heading " + O + ". You're in the hold.",
        teardrop: "Inbound " + M.pad3(sc.inb) + " flipped is " + O + (sc.turns === "R" ? ". Minus" : ". Plus") + " 30 is " + M.pad3(first) + ". Fly it for " + (sc.legNm ? "the leg length" : "a minute") + ", then turn " + tn(sc.turns) + " to the inbound course.",
        parallel: "Fly " + O + " for " + (sc.legNm ? "the leg length" : "a minute") + ", then turn " + tn(other) + ", toward the holding side, and come back to the inbound course." }[sc.entry],
      before: { hold: true, plane: true }, after: { hold: true, plane: true, path: "entry" }
    });
    if (sc.legNm) {
      var sum = sc.vor ? (sc.near ? sc.dme - sc.legNm : sc.dme + sc.legNm) : sc.legNm, wrong = sc.vor ?
        [sc.dme + sc.legNm, sc.dme - sc.legNm, sc.dme, sc.legNm] : [sc.legNm * 2, sc.legNm + 2, 1];
      q.push({
        name: "Leg length", ask: "The legs are " + sc.legNm + " miles. How far from " + st + " are you when you turn inbound?",
        tip: sc.vor ? f + " is " + sc.dme + " nautical miles from " + st + ". Going outbound, are you getting closer to " + st + " or further away?" : "The fix is the VOR itself, so you start near zero miles from it.",
        opts: opts(nmi(sum), wrong.filter(function (n) { return n > 0; }).map(nmi)),
        why: sc.vor ? f + " is " + sc.dme + " nautical miles from " + st + ". Outbound takes you " + (sc.near ? "toward" : "away from") + " " + st + ": " + sc.dme + (sc.near ? " − " : " + ") + sc.legNm + " = " + sum + "."
          : "You're holding over " + st + " itself, so turn inbound " + nmi(sum) + " from it.",
        before: { hold: true, inbound: true, heading: sc.inb }, after: { hold: true, inbound: true, heading: sc.inb }
      });
    } else q.push({
      name: "Timing", ask: "You're in the hold, turning outbound. How do you time the first outbound leg?",
      tip: "ATC didn't give a leg length, so the inbound leg should take one minute (at or below 14,000 feet). Start the outbound clock at the same point every time.",
      opts: opts("1 minute, starting abeam the fix", ["1 minute, starting as you cross the fix inbound", "1 minute, starting when you begin the turn inbound", "2 minutes, starting abeam the fix"]),
      why: "Start the clock abeam the fix. " + (vorOn() && !sc.vor ? "With your inbound course on the VOR, that's when the flag flips back to TO." : "If you can't tell when you're abeam, start it when the outbound turn is finished."),
      before: { hold: true, inbound: true, heading: sc.inb }, after: { hold: true, inbound: true, heading: sc.inb }
    });
    if (sc.wind) {
      var w = sc.wca, side = w > 0 ? "right" : "left", opp = w > 0 ? "left" : "right", long = sc.legNm && M.longLeg(sc), lap = M.fly(sc, 1, { lapOnly: true }).pts;
      q.push({
        name: "Wind correction", ask: "The wind is " + M.pad3(sc.wind.from) + " at " + sc.wind.kt + ". Inbound, you need " + Math.abs(w) + "° of " + side + " correction to stay on course. What heading do you fly outbound?",
        tip: "Outbound, the wind is on your other side, and it also pushed you through both turns. Triple the inbound correction, the other way.",
        rules: ["Inbound correction: about the crosswind × 60 ÷ your airspeed.", "Outbound: three times that, the other way.",
          sc.legNm ? "The legs are miles, so the wind doesn't change where you turn inbound." : "Inbound leg too long? Fly outbound shorter. Too short? Fly it longer."]
          .concat(long ? ["Outbound leg longer than a minute? After the first minute, ease back to the inbound amount."] : []),
        opts: opts(M.pad3(sc.out - 3 * w), [M.pad3(sc.out + 3 * w), M.pad3(sc.out - w), O]),
        why: "Three times " + Math.abs(w) + "° is " + Math.abs(3 * w) + "°, to the " + opp + " this time: outbound " + O + " becomes " + M.pad3(sc.out - 3 * w) + "." +
          (long ? " That makes up for both turns in a minute. This leg is longer, so then ease back to " + M.pad3(sc.out - w) + "." : ""),
        before: { hold: true, inbound: true, heading: sc.inb + w },
        after: { hold: true, heading: sc.inb + w, path: lap, outTag: "Outbound " + M.pad3(sc.out - 3 * w), outAt: lap.filter(function (p) { return p.phase === "out" && !p.eased; }) }
      });
      if (!sc.legNm) {
        var t = sc.firstInbound, a = t <= 50 ? 0 : t >= 70 ? 1 : 2;
        var ch = ["Fly outbound longer than 1 minute", "Fly outbound shorter than 1 minute", "Keep it at 1 minute"];
        q.push({
          name: "Fixing the time", ask: "You flew 1 minute outbound, and the inbound leg took " + t + " seconds. What do you change next time around?",
          tip: "The goal is 1 minute inbound. You control it with the outbound leg.",
          opts: ch.map(function (c, n) { return { t: c, ok: n === a }; }),
          why: ["The inbound leg was short, so go out further: fly outbound longer.", "The inbound leg was long, so don't go out as far: fly outbound shorter.", "The inbound leg was about a minute, so keep it."][a],
          before: { hold: true, inbound: true, heading: sc.inb + w }, after: { hold: true, inbound: true, heading: sc.inb + w }
        });
      }
    }
    q.forEach(function (x) { x.walk = walkFor(sc, x.name); });
    return q;
  }

  /* ======================== screens ======================== */

  // A big instruction on top of the chart ("" takes it away).
  function banner(html, tone) {
    var box = $("h-chart"), b = box && box.querySelector(".hbanner");
    if (!html) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement("div"); b.setAttribute("role", "status"); box.appendChild(b); }
    b.className = "hbanner" + (tone ? " " + tone : "");
    b.innerHTML = html;
  }
  // A finger tapping just beside the circle of sections: "tap in here". It stays put, so it points at no slice
  // (the user found a finger on the slices themselves gave it away).
  var fingerTimer = null;
  function finger(on) {
    var box = $("h-chart"), f = box && box.querySelector(".hfinger");
    clearInterval(fingerTimer);
    if (!on) { if (f) f.remove(); return; }
    if (!f) { f = document.createElement("div"); f.className = "hfinger"; f.setAttribute("aria-hidden", "true"); f.textContent = "👆"; box.appendChild(f); }
    function tap() {
      var parts = [].slice.call(box.querySelectorAll(".hchart .hslice"));
      if (!parts.length || !box.isConnected) return finger(false);
      var o = box.getBoundingClientRect(), r = parts.reduce(function (u, p) {
        var b = p.getBoundingClientRect();
        return { l: Math.min(u.l, b.left), t: Math.min(u.t, b.top), r: Math.max(u.r, b.right), b: Math.max(u.b, b.bottom) };
      }, { l: 1e9, t: 1e9, r: -1e9, b: -1e9 });
      var right = r.r - o.left + 34 < o.width - 60;                      // beside it on the right, or else on the left
      f.style.left = (right ? r.r - o.left + 34 : r.l - o.left - 34) + "px";
      f.style.top = ((r.t + r.b) / 2 - o.top) + "px";
      f.classList.remove("tap"); void f.offsetWidth; f.classList.add("tap");
    }
    tap(); fingerTimer = setInterval(tap, 1400);
  }
  function leave() {
    endWalk(); cancelAnimationFrame(timer); timer = 0; hush();
    if (chart) chart.stop();
    chart = null;
  }
  function screen(title, back, panel, opt) {
    leave();
    document.body.classList.add("holding");
    app.classList.remove("enter");
    app.innerHTML = '<div class="topbar"><button class="icon-btn" id="h-back">‹ Back</button><div class="title">' + esc(title) + "</div></div>" +
      '<div class="hgrid"><div class="hbox" id="h-chart"></div><div class="hpanel" id="h-panel">' + panel + "</div></div>";
    window.scrollTo(0, 0);
    $("h-back").onclick = back;
    chart = Chart($("h-chart"), opt);
  }
  function panel(html) {
    $("h-panel").innerHTML = html;
    $("h-panel").scrollTop = 0;
    underChart($("h-panel"), true);
  }
  // On a phone the chart stays at the top while the page scrolls: bring el up (or back) to right under it.
  // back: only back down to it, if it's been scrolled past.
  function underChart(el, back) {
    if (window.innerWidth >= 900) return;
    var y = Math.max(0, el.getBoundingClientRect().top + window.scrollY - $("h-chart").offsetHeight - 8);
    window.scrollTo(0, back ? Math.min(window.scrollY, y) : y);           // (also stops a scroll that's still gliding)
  }

  /* ---------------- pick a fix ---------------- */

  // Distance (NM) and true direction from one spot to another.
  function from(a, b) {
    var p = nm(a), q = nm(b);
    return { nm: Math.hypot(q.x - p.x, q.y - p.y), dir: M.wrap(Math.atan2(q.x - p.x, p.y - q.y) * 180 / Math.PI) };
  }
  // What makes a fix, for the card above the button.
  function about(id) {
    var p = place(id), r = from(D.airports[HOME].at, p.at), v = D.vors[id];
    return "<b>" + esc(v ? p.name + " (" + id + ")" : id) + '</b><br><span class="small">' + Math.round(r.nm) + " NM " + M.compass(r.dir) + " of McKinney. " +
      (v ? "Frequency " + v.freq + "." : p.rad.map(function (x) { return D.vors[x[0]].name + " " + M.pad3(x[1]) + " radial, " + Math.round(x[2]) + " NM"; }).join("; ") + "." +
        (p.airway ? " On Victor " + p.airway.name.slice(1) + "." : "")) + "</span>";
  }

  function home() {
    function chips(key, list, now) {
      return '<div class="chips' + (list.length > 3 ? " hfour" : "") + '">' + list.map(function (o) {
        return '<button class="chip" data-k="' + key + '" data-v="' + o[0] + '" aria-pressed="' + (String(now) === String(o[0])) + '">' + o[1] + (o[2] ? '<span class="sub">' + o[2] + "</span>" : "") + "</button>";
      }).join("") + "</div>";
    }
    if (ALL.indexOf(prefs.place) < 0) prefs.place = "FINGR";
    screen("Holding Practice", function () { leave(); if (speech) Sound.flying(false); document.body.classList.remove("holding"); goHome(); },
      "<h2>Pick a fix</h2><p class=\"lead\">Tap a ring on the chart, then get your clearance.</p>" +
      '<div class="card" id="h-info"></div>' +
      '<div class="hpickrow"><label for="h-pick">Holding fix</label><select id="h-pick">' + ALL.map(function (id) {
        return '<option value="' + id + '">' + esc(D.vors[id] ? place(id).name + " (" + id + ")" : id) + "</option>";
      }).join("") + "</select></div>" +
      '<button class="big-btn primary" id="h-go"></button><button class="big-btn secondary" id="h-rand">Random fix</button>' +
      '<button class="big-btn secondary" id="h-free">Try any entry<span class="sub">Drag the airplane around the fix and watch it fly in</span></button>' +
      "<h3>How</h3>" + chips("mode", [["guided", "Guided", "Every step explained"], ["test", "Test", "Answers at the end"]], prefs.mode || "guided") +
      (window.ChairFlyingVor ? "<h3>VOR</h3>" + chips("vor", [["0", "No VOR"], ["1", "Use a VOR", "Set the OBS, watch the needle"]], prefs.vor || "0") : "") +
      "<h3>Wind</h3>" + chips("wind", [["0", "No wind"], ["1", "Windy", "Corrections too"]], prefs.wind || "0") +
      "<h3>Speed</h3>" + chips("tas", [[80, "80 kt"], [90, "90 kt"], [100, "100 kt"], [120, "120 kt"]], prefs.tas || 90) +
      '<p class="footer-note">Real FAA low en route chart. Practice only, not for navigation.</p>', choose);
    function choose(id) {
      if (id === HOME) { airport(); return; }
      prefs.place = id; keep();
      $("h-info").innerHTML = about(id);
      $("h-pick").value = id;
      $("h-go").textContent = "Hold at " + (D.vors[id] ? D.vors[id].name : id);
      chart.pick(id);
    }
    // McKinney itself isn't a holding fix: tapping it shows the fixes closest to it.
    function airport() {
      var a = D.airports[HOME], near = ALL.map(function (id) { return { id: id, r: from(a.at, place(id).at) }; }).sort(function (x, y) { return x.r.nm - y.r.nm; }).slice(0, 4);
      $("h-info").innerHTML = "<b>McKinney National (KTKI)</b><br><span class=\"small\">Elevation " + a.elev + " feet. Closest holding fixes:</span>" +
        '<div class="chips hnear">' + near.map(function (n) { return '<button class="chip" data-near="' + n.id + '">' + n.id + '<span class="sub">' + Math.round(n.r.nm) + " NM " + M.compass(n.r.dir) + "</span></button>"; }).join("") + "</div>";
      chart.pick(HOME);
      each("[data-near]", function (b) { b.onclick = function () { choose(b.dataset.near); chart.to(b.dataset.near); }; });
    }
    chart.area(prefs.place);
    choose(prefs.place);
    $("h-pick").onchange = function () { choose(this.value); chart.to(this.value); };
    $("h-go").onclick = function () { start(prefs.place); };
    $("h-free").onclick = function () { free(prefs.place); };
    $("h-rand").onclick = function () { start(M.pick(ALL)); };
    each("[data-k]", function (b) {
      b.onclick = function () {
        prefs[b.dataset.k] = b.dataset.v; keep();
        each('[data-k="' + b.dataset.k + '"]', function (c) { c.setAttribute("aria-pressed", c === b); });
      };
    });
  }

  function start(id) {
    var planes = (window.CHAIR_FLYING_DATA || {}).airplanes || [];
    S = { sc: M.make(place(id), { tas: +prefs.tas || 90, wind: prefs.wind === "1", callsign: (M.pick(planes) || {}).callsign || "Pipistrel 388EA" }), n: 0, right: 0, answers: [] };
    S.q = questions(S.sc);
    if (vorOn()) {                                                        // it starts on a course that's nowhere near the hold's
      var turn = 40 + 10 * Math.floor(Math.random() * 11);
      S.vor = makeVor(S.sc, M.h360(Math.round((S.sc.inb + (Math.random() < 0.5 ? turn : -turn)) / 10) * 10));
      S.onFly = tellVor;
    }
    fetchTeach(S.sc, S.q);
    copy();
  }

  /* ---------------- copy the clearance ---------------- */

  var FIELDS = [["dir", "Hold"], ["fix", "Of"], ["rad", "Radial or airway"], ["turns", "Turns"], ["leg", "Leg length"], ["alt", "Altitude"], ["efc", "Expect further clearance"]];

  function blank(id, label, flex) {
    return '<input id="c-' + id + '" aria-label="' + label + '" style="flex:' + flex + '" autocapitalize="characters" autocorrect="off" spellcheck="false"' + (id === "alt" || id === "efc" ? ' inputmode="numeric"' : "") + ">";
  }
  function situation(sc) {
    return "You're " + M.compass(sc.track + 180) + " of " + sc.place.id + " at " + sc.alt.toLocaleString("en-US") + " feet, direct to it, heading " + M.pad3(sc.hdg) + " at " + sc.tas + " knots. It's " + sc.now + " Zulu." +
      (sc.wind ? " Wind " + M.pad3(sc.wind.from) + " at " + sc.wind.kt + "." : "");
  }

  function copy() {
    var sc = S.sc;
    screen("Copy your clearance", home,
      '<div class="card situation"><div class="label">Where you are</div>' + esc(situation(sc)) + "</div>" +
      '<div class="card hclr"><div class="label">Fort Worth Center</div><p id="h-text" hidden>' + esc(clearance(sc)) + "</p>" +
      '<div class="hrow">' + (speech ? '<button class="undo-btn" id="h-say">Hear it</button><span class="hspeed" role="group" aria-label="Speed of the call">' +
        '<span class="hspeed-l" aria-hidden="true">Speed</span><button type="button" class="undo-btn" id="h-slower" aria-label="Slower" title="Slower">−</button><b id="h-rate" aria-live="polite"></b><button type="button" class="undo-btn" id="h-faster" aria-label="Faster" title="Faster">+</button></span>' : "") + '<button class="undo-btn" id="h-show" aria-expanded="false">Show the words</button></div></div>' +
      // Laid out like the user's own holding clearance form.
      '<form id="h-pad" autocomplete="off"><div class="hform"><div class="hform-t">HOLDING CLEARANCE</div>' +
      '<div class="hline"><label for="c-dir">HOLD</label>' + blank("dir", "Hold which way", "1 1 30%") + '<label for="c-fix">OF</label>' + blank("fix", "Holding fix", "2 1 45%") + "</div>" +
      '<div class="hline"><label for="c-rad">RAD/CRS</label>' + blank("rad", "Radial, course or airway", "1 1 20%") +
      '<span class="hturns" role="group" aria-label="Turns"><span>TURNS:</span><button type="button" data-turn="right" aria-pressed="false">RIGHT</button><span>/</span><button type="button" data-turn="left" aria-pressed="false">LEFT</button></span></div>' +
      '<div class="hline"><label for="c-alt">ALTITUDE</label>' + blank("alt", "Altitude", "1") + "</div>" +
      '<div class="hline"><label for="c-efc">EXPECT FURTHER CLRNC</label>' + blank("efc", "Expect further clearance time", "1") + "</div>" +
      '<textarea id="c-leg" rows="3" aria-label="Notes, such as leg length" placeholder="' + (guided() ? "Notes. Leg length goes here, if ATC gives one." : "Notes") + '"></textarea></div>' +
      '<button class="big-btn primary" type="submit">Check my copy</button><button class="big-btn secondary" type="button" id="h-skip">I wrote it on paper</button></form>');
    chart.pick(sc.place.id); chart.area(sc.place.id); sharpen(sc.place.at);
    if (speech) Sound.fetchClips(filesFor(sc) || []);               // ready before they tap
    function show(on) { $("h-text").hidden = !on; $("h-show").setAttribute("aria-expanded", on); $("h-show").textContent = on ? "Hide the words" : "Show the words"; }
    if (speech) $("h-say").onclick = function () { sayIt(sc); }; else show(true);
    function speed(by) {                                                  // 5% a tap, from half speed to double
      if (by) { prefs.rate = Math.max(50, Math.min(200, rate() + by)); keep(); if (speech && Sound.setRate) Sound.setRate(rate() / 100); }   // also the call playing now
      $("h-rate").textContent = rate() + "%";
      $("h-slower").disabled = rate() <= 50; $("h-faster").disabled = rate() >= 200;
    }
    if (speech) { speed(0); $("h-slower").onclick = function () { speed(-5); }; $("h-faster").onclick = function () { speed(5); }; }
    $("h-show").onclick = function () { show($("h-text").hidden); };
    var turns = "";                                // circled like on paper; tap again to clear it
    each("[data-turn]", function (b) {
      b.onclick = function () {
        turns = turns === b.dataset.turn ? "" : b.dataset.turn;
        each("[data-turn]", function (c) { c.setAttribute("aria-pressed", c.dataset.turn === turns); });
      };
    });
    $("h-pad").onsubmit = function (e) {
      e.preventDefault();
      var v = {}; FIELDS.forEach(function (f) { if (f[0] !== "turns") v[f[0]] = $("c-" + f[0]).value; });
      v.turns = turns;
      copied(v);
    };
    $("h-skip").onclick = function () { copied(null); };
  }

  function copied(v) {
    hush();
    var sc = S.sc, ok = v ? M.checkCopy(sc, v, stationName(sc)) : {};
    var real = {
      fix: sc.place.name, dir: cap(sc.dir), rad: sc.airway ? "Victor " + sc.airway.slice(1) : stationName(sc) + " " + M.pad3(sc.radial) + " radial",
      leg: sc.legNm ? sc.legNm + " miles" : "Not said: 1 minute", turns: sc.turns === "L" ? "Left" : "Not said: right turns",
      alt: sc.alt.toLocaleString("en-US") + " feet", efc: sc.efc + " Zulu"
    };
    S.copied = v ? FIELDS.filter(function (f) { return ok[f[0]]; }).length : null;
    panel("<h2>" + (v ? "You copied " + S.copied + " of " + FIELDS.length : "Check your paper") + '</h2><div class="card hclr"><p>' + esc(clearance(sc)) + "</p></div>" +
      '<ul class="done-list">' + FIELDS.map(function (f) {
        var bad = v && !ok[f[0]];
        return '<li class="' + (bad ? "missed" : "") + '">' + (v ? '<span class="num">' + (bad ? "✗" : "✓") + "</span>" : "") + "<span><b>" + f[1] + ":</b> " + esc(real[f[0]]) +
          (bad ? '<br><span class="small">You wrote: ' + esc(v[f[0]].trim() || "nothing") + "</span>" : "") + "</span></li>";
      }).join("") + "</ul>" +
      (guided() ? '<p class="small">The EFC time matters: if you lose the radio in the hold, it tells you when to leave.</p>' : "") +
      '<button class="big-btn primary" id="h-next">Work out the hold</button>');
    $("h-next").onclick = function () { chart.fade(true); chart.hold(sc); app.querySelector(".title").textContent = "Holding at " + sc.place.id; ask(); };
  }

  /* ---------------- work it out ---------------- */

  // The same hold with no wind: the first heading step comes before wind correction, so its flight has none.
  function calm(sc) { var o = {}, k; for (k in sc) o[k] = sc[k]; o.wind = null; o.wca = 0; return o; }
  function full(show) {                                                   // "entry" = the path up to the first time back at the fix
    if (show.path !== "entry") return show;
    var o = {}, k; for (k in show) o[k] = show[k];
    var pts = M.fly(calm(S.sc), 1).pts.filter(function (p) { return p.phase !== "arrive"; }), stop = pts.length;
    if (S.sc.entry !== "direct") for (var n = 0; n < pts.length; n++) if (pts[n].phase === "turn-out") { stop = n; break; }
    o.path = pts.slice(0, stop);
    return o;
  }

  // What each section means, in its color on the chart.
  function entryHelp(sc) {
    return '<ul class="hentry">' + [
      ["direct", "The big half. Cross the fix and turn " + tn(sc.turns) + " into the hold."],
      ["parallel", "The medium slice, on the hold's side. Fly outbound alongside the hold, then turn back through it."],
      ["teardrop", "The small slice, away from the hold. Cut across the hold at 30°, then turn back."]
    ].map(function (e) { return '<li><b style="background:' + COLORS[e[0]] + '">' + cap(e[0]) + "</b><span>" + esc(e[1]) + "</span></li>"; }).join("") + "</ul>";
  }

  // What's left to do in the entry sections step: i = the one you're on.
  function todo(i) {
    return '<ol class="hsteps">' + ["Turn the line to 70°", "Tap the direct section", "Tap the parallel section"].map(function (t, n) {
      return '<li class="' + (n < i ? "done" : n === i ? "on" : "") + '">' + t + "</li>";
    }).join("") + "</ol>";
  }
  // Draw the second line, then name the three sections. Guided checks each part as you go;
  // a test keeps your own drawing for the entry question, right or wrong.
  function drawStep(q) {
    var sc = S.sc, line = M.wrap(sc.inb + 90), names = {}, want = ["direct", "parallel"], lineOk, said = "";
    function bearing(T, p) {
      var f = T.at(sc, { x: 0, y: 0 });
      return M.wrap(Math.atan2(p.x - f.x, f.y - p.y) * 180 / Math.PI - D.vors[sc.station].var);
    }
    function turnLine(b) {                                                // any whole degree
      line = M.wrap(sc.inb + Math.round(round(sc, b)) % 180);
      show();
    }
    // Is the finger on the line? Within a finger's width of it, from the fix out past its ends.
    function onLine(T, p) {
      var f = T.at(sc, { x: 0, y: 0 }), a = (line + D.vors[sc.station].var) * Math.PI / 180, dx = p.x - f.x, dy = p.y - f.y;
      var along = dx * Math.sin(a) - dy * Math.cos(a), off = dx * Math.cos(a) + dy * Math.sin(a);
      return Math.abs(off) < 24 && Math.abs(along) < Math.min(T.w(), T.h()) * 0.275 * 1.1 + 24;
    }
    // The racetrack to slice. In a test it's drawn from your own inbound and turns answers, right or not,
    // so it doesn't tell you those answers (the results say at the end if it was off).
    var mine = guided() ? sc : yourHold(sc);
    function show() { paint(picture(sc, { hold: !!mine, holdSc: mine, line: line, angle: true,   /* the degrees show in test too: where the line is, not whether it is right */ sectors: true, axis: line, names: {}, preview: true })); }
    function named(fresh) {
      paint(picture(sc, { hold: !!mine, holdSc: mine, sectors: true, axis: guided() ? undefined : line, names: names, line: guided() && !lineOk ? line : undefined, tapping: want.length > 0, fresh: fresh }));
    }
    chart.touch({ grab: onLine, drag: function (T, p) { var f = T.at(sc, { x: 0, y: 0 }); if (Math.hypot(p.x - f.x, p.y - f.y) > 8) turnLine(bearing(T, p)); } });
    $("h-draw").innerHTML = todo(0) + '<div class="hrow hnudge"><button class="undo-btn" data-n="-5">↺ 5° left</button><button class="undo-btn" data-n="5">5° right ↻</button></div>' +
      '<button class="big-btn primary" id="h-line">' + (guided() ? "Check my line" : "That's my line") + "</button>";
    each("[data-n]", function (b) { b.onclick = function () { endWalk(); turnLine(line + +b.dataset.n); }; });
    show();

    $("h-line").onclick = function () {
      endWalk();
      var off = Math.abs(M.norm(2 * (line - rightAxis(sc))) / 2), x = crossing(sc, line);
      lineOk = off <= 10;
      said = lineOk ? "<b>Good line.</b> " + (off < 1 ? "Right on 70°." : "Yours crosses at " + x + "°, close enough to 70°.") :
        Math.abs(x - 70) <= 10 ? "<b>Right angle, wrong tilt.</b> The small slice was on the hold's side. It goes on the other side." :
        "<b>Not quite.</b> Yours crosses the course at " + x + "°. It should be 70°, with the small slice on the side without the hold.";
      chart.touch(null);
      // Say how the line went before moving on (the user couldn't tell a right line had been taken).
      if (guided()) banner(lineOk ? "✓ Good line!" : "✗ " + said.replace(/<[^>]+>/g, "").split(".")[0], lineOk ? "good" : "bad");
      else banner("✓ Line set", "good");
      $("h-draw").innerHTML = guided() ? '<div class="card ' + (lineOk ? "hgood" : "hbad") + '">' + said + "</div>" : todo(1);
      named();
      setTimeout(function () { if (S.q[S.n] !== q) return; banner(""); lightUp(askName); }, lineOk || !guided() ? 1600 : 2600);
    };
    function reTap() {                                                    // tapping a slice names it
      chart.touch({ tap: function (T, p) {
        var f = T.at(sc, { x: 0, y: 0 });
        if (Math.hypot(p.x - f.x, p.y - f.y) > Math.min(T.w(), T.h()) * 0.36) return;
        var b = bearing(T, p), parts = slices(sc, guided() ? rightAxis(sc) : line);
        Object.keys(parts).forEach(function (k) {
          var r = parts[k], lo = Math.min(r[0], r[1]);
          if (want.length && M.wrap(b - lo) < Math.abs(r[1] - r[0]) && !names[k]) name(k);
        });
      } });
    }
    // The three slices light up one by one, so you see what's there to tap; then the question.
    function lightUp(then) {
      var keys = Object.keys(slices(sc, guided() ? rightAxis(sc) : line)), n = 0;
      app.querySelector(".hask").textContent = "These are the three entry sections.";
      $("h-draw").innerHTML = todo(1);
      (function step() {
        if (S.q[S.n] !== q) return;                                       // left the step
        if (n < keys.length) { named(keys[n++]); setTimeout(step, 550); } else then();
      })();
    }
    function askName() {
      reTap();
      app.querySelector(".hask").textContent = "Now tap the " + want[0] + " section on the chart.";
      var tip = app.querySelector(".htip");
      if (tip) tip.hidden = true;
      // Hard to miss (the user got lost here): what to do, big, on the chart itself, and the slices to tap pulse.
      banner("👆 Tap the <b>" + cap(want[0]) + "</b> section");
      finger(want.length === 2);   // only for the first tap: after one, the user knows what to do
      var hint = guided() ? { direct: "It's the biggest slice, half the circle (180°).", parallel: "It's the bigger of the two small slices (110°)." }[want[0]] : "";
      $("h-draw").innerHTML = todo(3 - want.length) + '<div class="card htapnow"><b>Your turn: tap a slice on the chart.</b> Which one is the <b>' + want[0] + '</b> section?' +
        (hint ? " " + hint : "") + "</div>" + (guided() ? '<div class="card ' + (lineOk ? "hgood" : "hbad") + '">' + said + "</div>" : "");
      named();
    }
    function name(k) {
      var which = want[0];
      names[k] = want.shift();
      finger(false);
      if (want.length && guided() && names[k] !== k) return finish();    // wrong already: show the answer
      if (!want.length) Object.keys(COLORS).forEach(function (s) { if (!names[s]) names[s] = "teardrop"; });
      // A moment to see it land: the slice takes its color and its name pops in.
      chart.touch(null);
      banner(guided() ? "✓ That's the " + which + " section!" : "✓ " + cap(which) + " marked", "good");
      named(k);
      setTimeout(function () { if (S.q[S.n] !== q) return; if (want.length) askName(); else finish(); }, 1100);
    }
    function finish() {
      banner(""); finger(false);
      var was = S.answers[S.n];
      var namesOk = Object.keys(COLORS).every(function (s) { return names[s] === s; });
      chart.touch(null);
      S.answers[S.n] = { ok: lineOk && namesOk, t: (lineOk ? "A good line" : "A line at " + crossing(sc, line) + "°" + (Math.abs(crossing(sc, line) - 70) <= 10 ? ", tilted the wrong way" : "")) + (namesOk ? "" : ", with sections mixed up") };
      if (S.answers[S.n].ok) S.right++;
      if (was && was.ok) S.right--;                                       // done again: only the new one counts
      if ($("h-fwd")) $("h-fwd").disabled = false;
      S.drawn = { axis: line, names: names };
      if (!guided()) return next();
      app.querySelector(".hask").textContent = "Your entry sections";
      $("h-draw").innerHTML = '<div class="card ' + (lineOk ? "hgood" : "hbad") + '">' + said + '</div><div class="card ' + (namesOk ? "hgood" : "hbad") + '"><b>' +
        (namesOk ? "You named them right." : "The names were mixed up.") + "</b> Here's what each one means:" + entryHelp(sc) + '</div><button class="big-btn primary" id="h-next">Next</button>';
      paint(picture(sc, { hold: true, sectors: true, reveal: true }));
      setTimeout(function () { if (S.q[S.n] === q) paint(picture(sc, { hold: true, sectors: true })); }, 1500);   // (so panning doesn't replay it)
      $("h-next").onclick = next;
      $("h-next").scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }

  /* ---------------- the VOR ---------------- */

  // Optional (the first screen's VOR switch). One instrument (holding-vor.js) for the whole hold: big in its own step, where
  // you set the course, then in a corner of the chart, and its needle and flag move as the airplane flies.
  function vorOn() { return prefs.vor === "1" && !!window.ChairFlyingVor; }
  // p: where the airplane is, in miles from the fix. line: show the course it's set to on the chart. onTurn: told as it's turned.
  function makeVor(sc, obs) {
    var d = D.vors[sc.station], v = { p: planeSpot(sc), line: false, wide: false, onTurn: null };
    v.ui = window.ChairFlyingVor({ id: sc.station, name: d.name, freq: d.freq, obs: obs, onTurn: function (course, byHand) {
      if (S.vor !== v || !chart) return;
      tellVor(); lineVor();
      if (v.onTurn) v.onTurn(byHand);
    } });
    return v;
  }
  // The airplane is at p now (or still where it was): the needle, the flag and the distance.
  function tellVor(p) {
    var v = S.vor; if (!v) return;
    if (p) v.p = p;
    v.now = M.vor(S.sc, v.ui.course(), v.p);
    v.ui.set(v.now);
    if (v.words) v.words.textContent = v.saying ? v.saying(v.now) : vorWords(S.sc, M.h360(v.ui.course()), v.now);   // (the number in its window, while it's turning too)
  }
  // The line it's set to, under everything else we draw but over the hold's own radial. mine: it's the wrong course you set, so in red.
  function lineOn() { return !!(S.vor && (S.vor.line || S.vor.wide)); }
  function lineVor() {
    var v = S.vor;
    chart.under(lineOn() ? function (T) {
      return radialLine(T, S.sc, v.wide) + (v.fan ? fanLines(T, S.sc, v.fan) : "") + (v.line ? '<g class="' + (v.mine ? "hwrong" : "") + '">' + courseLine(T, S.sc, v.ui.course(), "hobs", v.wide && !v.mine) + "</g>" : "");
    } : null);
  }
  // Lines going out from the VOR in every direction. fan: { r: how far they've come, o: how strong they are }, 0 to 1.
  function fanLines(T, sc, fan) {
    var o = T.spot(nm(D.vors[sc.station].at)), far = fan.r * Math.hypot(T.w(), T.h()), d = "", a;
    for (a = 0; a < 360; a += 15) d += "M" + o.x.toFixed(1) + " " + o.y.toFixed(1) + "l" + (far * Math.sin(a * Math.PI / 180)).toFixed(1) + " " + (-far * Math.cos(a * Math.PI / 180)).toFixed(1);
    return '<g opacity="' + fan.o.toFixed(2) + '">' + cased(d, "hfan") + "</g>";
  }
  // What it reads, in words. It only knows where you are, so left and right are as you'd see them facing the course it's set to.
  function vorWords(sc, obs, r) {
    var st = stationName(sc), n = Math.round(Math.abs(r.dev)), way = r.dev > 0 ? "right" : "left";
    if (!r.flag) return r.dme < 0.2 ? "Right over " + st + ", it can't tell TO from FROM." : "Facing " + M.pad3(obs) + ", " + st + " is straight off your side, so it can't tell TO from FROM.";
    return "Facing " + M.pad3(obs) + ", the line is " + (n < 1 ? "right under you" : (n >= 10 ? "far to your " : n + "° to your ") + way) + ", and you'd be going " + r.flag + " " + st + ".";
  }
  // A course through the VOR, all the way across the chart, with an arrow the way it's flown. On a wide view (sides) it also says
  // where it reads TO and FROM. The printed VOR and fix are a hair off the clearance's whole degrees, so the line is turned that
  // much: set right, it runs through both. name: only that, on a tag where the line goes.
  function courseLine(T, sc, obs, cls, sides, name) {
    var W = T.w(), H = T.h(), o = T.spot(nm(D.vors[sc.station].at)), f = T.at(sc, FIX), m = 30;
    var a = (obs + (sc.vor ? Math.atan2(f.x - o.x, o.y - f.y) * 180 / Math.PI - sc.radial : D.vors[sc.station].var)) * Math.PI / 180, x = Math.sin(a), y = -Math.cos(a);
    function at(t) { return { x: o.x + x * t, y: o.y + y * t }; }
    function xy(q) { return q.x.toFixed(1) + " " + q.y.toFixed(1); }
    var mid = (W / 2 - o.x) * x + (H / 2 - o.y) * y, p = at(mid - W - H), q = at(mid + W + H), s = cased("M" + xy(p) + "L" + xy(q), cls), lo = -Infinity, hi = Infinity;
    [[x, o.x, W], [y, o.y, H]].forEach(function (k) {                    // the part of it that's on the screen
      if (Math.abs(k[0]) < 1e-6) { if (k[1] < m || k[1] > k[2] - m) hi = -Infinity; return; }
      var u = (m - k[1]) / k[0], w = (k[2] - m - k[1]) / k[0];
      lo = Math.max(lo, Math.min(u, w)); hi = Math.min(hi, Math.max(u, w));
    });
    if (lo >= hi) return name ? "" : s;
    if (name) {                                                           // halfway to the fix, or some way out from it
      var way = (f.x - o.x) * x + (f.y - o.y) * y;
      return tag(T, at(sc.vor ? Math.max(lo, Math.min(hi, way / 2)) : lo + (hi - lo) * 0.7), name);
    }
    var spots = [Math.max((lo + hi) / 2, hi - 64)], tags = "", taken = [], glide;
    if (sides && lo < 0 && hi > 0) {                                      // the VOR is on the screen
      taken = nameSpots(T, sc, true).concat(planeBox(T, sc), demoBox(T, sc)); glide = lineGlide(sc, obs);
      [[-1, "TO"], [1, "FROM"]].forEach(function (e) {                    // beside the line, and off the names
        var w = tagW(T, e[1]), h = tagH(T), off = 6 + h / 2 * Math.abs(x) + w / 2 * Math.abs(y), u = y < 0 || (y === 0 && x > 0) ? 1 : -1, best = null;
        // c: how far along the line, which side of it, and how much it's moved from there to be on the chart and off the wind box
        function spot(c) { var p = at(Math.max(lo, Math.min(hi, c[0] * e[0]))); return { x: p.x - y * off * c[1] + (c[2] || 0), y: p.y + x * off * c[1] + (c[3] || 0) }; }
        [[122, u], [122, -u], [165, u], [165, -u]].forEach(function (c, n) {
          var t = Math.max(lo, Math.min(hi, c[0] * e[0])), p = spot(c), q = inside(T, p, w), bad = n * 0.1;
          if (t * e[0] < 40) return;
          if (q.x + w / 2 > W - 66 && q.y < 124) bad += 5;                // (the zoom buttons)
          taken.forEach(function (b) { if (Math.abs(q.x - b.x) < (w + b.w) / 2 + 2 && Math.abs(q.y - b.y) < (h + b.h) / 2 + 2) bad += 10; });
          if (!best || bad < best.bad) best = { x: q.x, y: q.y, w: w, h: h, bad: bad, c: [c[0], c[1], q.x - p.x, q.y - p.y] };
        });
        if (best && best.bad < 5) { tags += label(T, spot(glide(e[1], best.c)), w, e[1]); taken.push(best); }   // (no room: the flag on the instrument says it too)
      });
      // The arrow goes on a part of the line that's clear of the VOR's ring, the names, the airplane, the buttons and the small print.
      for (var t = hi; t > lo; t -= 10) spots.push(t);
      var clear = function (small) { return spots.filter(function (t) {
        var q = at(t);
        return Math.abs(t) >= 40 && !(q.x > W - 76 && q.y < 134) && !(q.y > H - small && q.x > W - 310) &&
          !taken.some(function (b) { return Math.abs(q.x - b.x) < b.w / 2 + 11 && Math.abs(q.y - b.y) < b.h / 2 + 11; });
      }); };
      spots = glide("arrow", [clear(34).concat(clear(24), spots[0])[0]]);
    }
    return s + '<path class="' + cls + '-head" d="M9 0-9-11-4 0-9 11Z" transform="translate(' + xy(at(spots[0])) + ") rotate(" + (a * 180 / Math.PI - 90).toFixed(1) + ')"/>' + tags;
  }
  // The names beside that line, and its arrow, glide to a new place while it turns. Gives a function (k, to): where k is now, on its way
  // to these numbers (the second is a side, -1 to 1; the rest are dots on the screen). A new hold, or a big jump of the line: there right away.
  function lineGlide(sc, obs) {
    var v = S.vor, now = performance.now(), was = v.glide, next = v.glide = { sc: sc, obs: obs, now: now, at: {} };
    if (was && (was.sc !== sc || Math.abs(M.norm(obs - was.obs)) > 12)) was = null;
    var f = was ? 1 - Math.exp(-Math.min(34, now - was.now) / 90) : 1;
    return function (k, to) {
      var a = was && was.at[k], off = 0;
      next.at[k] = to.map(function (x, i) { var d = a ? x - a[i] : 0; off = Math.max(off, Math.abs(d) / (i === 1 ? 0.03 : 1)); return x - d * (1 - f); });
      if (off < 1) next.at[k] = to;                                       // (there)
      else if (!v.again) { v.again = true; requestAnimationFrame(function () { v.again = false; if (S.vor === v && chart) lineVor(); }); }
      return next.at[k];
    };
  }
  // The VOR, the fix and the airplane's whole way in, all on the chart. inOnly: just the way in.
  function wayIn(sc, inOnly) {
    return [mapAt(sc, spotAt(sc.hdg + 180, AWAY)), sc.vor && !inOnly ? nm(D.vors[sc.station].at) : mapAt(sc, spotAt(sc.hdg, 3.5))]
      .concat(M.racetrack(sc).map(function (q) { return mapAt(sc, q); }));
  }
  function vorView(inOnly) { chart.fit(wayIn(S.sc, inOnly)); }
  // A part of a walk-through: point at a part of the instrument, turn the OBS.
  function vorBeat(b) {
    var v = S.vor, o = b.obs;
    v.saying = v.fan = null;
    v.ui.point(b.point); v.wide = !!b.show.wide; v.mine = !!b.mine; lineVor(); placeVor();
    var zoom = b.needle ? needleZoom(S.sc) : 1;
    v.ui.zoom(zoom);
    if (b.needle) {
      if (v.ui.obs() !== S.sc.inb) v.ui.turn(S.sc.inb, 600);              // (on any other course the needle could just sit at the edge)
      v.saying = function (r) { return needleWords(S.sc, r, zoom); };
    }
    if (!b.fly) tellVor(S.demo ? S.demo.p : planeSpot(S.sc));
    if (o && o.from) v.ui.turn(o.from(S.sc), 600);
  }
  // An entry far from the VOR hardly moves the needle: at Maverick, 43 miles away, about half a dot. So going over it zooms in
  // on the needle, as much as fits (4 at most), the same all the way.
  function needleZoom(sc) {
    var far = 0;
    M.fly(calm(sc), 1).pts.forEach(function (p) { if (p.phase !== "arrive") far = Math.max(far, Math.abs(M.vor(sc, sc.inb, p).dev)); });
    return Math.max(1, Math.min(4, Math.floor(2 * 9 / far) / 2));
  }
  function needleWords(sc, r, k) {
    var off = r.dme * Math.sin(Math.abs(r.dev) * Math.PI / 180), side = r.dev > 0 ? "right" : "left";
    return (k > 1 ? "Zoomed in " + k + "×. " : "") + (off < 0.1 ? "The needle is in the middle: you're on the line." : "Facing " + M.pad3(sc.inb) + ", the line is " + off.toFixed(1) + " miles to the " + side + ".");
  }
  // Its OBS turning, once it's time. to: that course, or by: that many degrees. far: enough of a turn to see, the long way round if need be.
  function vorTurn(o) {
    var ui = S.vor.ui, d = o.by || (o.to === undefined ? 0 : M.norm(val(o.to, S.sc) - ui.obs())), ms = o.ms || 1200;
    if (o.far && Math.abs(d) < 40) { d += d > 0 ? -360 : 360; ms *= 1.7; }
    if (d) ui.by(d, ms);
  }
  // Where its walk-through puts things to show how it works: a course whose line passes close by the airplane, and the spot on that
  // line the airplane slides to. The line stays 10° or more off the hold's own, which is the answer.
  function vorDemo(sc) {
    var p = spotAt(sc.hdg + 180, AWAY), x = p.x - sc.vorAt.x, y = p.y - sc.vorAt.y, far = Math.hypot(x, y), r = bearingOf({ x: x, y: y });
    var d = M.norm(2 * (r - sc.out)) / 2, way = d < 0 ? -1 : 1, by = Math.max(8, Math.min(40, Math.asin(Math.min(1, 2.2 / far)) * 180 / Math.PI));   // (by: at least 2 miles to slide, if it can)
    var off = Math.abs(d) >= by + 10 ? Math.abs(d) - by : Math.max(10, Math.abs(d) + by), radial = Math.round(r - d + way * off), u = spotAt(radial, Math.max(3, far * Math.cos((radial - r) * Math.PI / 180)));   // (3: never right over the VOR)
    return { obs: M.h360(radial + 180), at: { x: sc.vorAt.x + u.x, y: sc.vorAt.y + u.y } };
  }
  // The airplane there: u: how much of the way it has slid, 0 to 1. spin: turned round by this much on the spot.
  function demoAt(sc, u, spin) {
    var p = spotAt(sc.hdg + 180, AWAY), to = vorDemo(sc).at;
    return { p: { x: p.x + (to.x - p.x) * u, y: p.y + (to.y - p.y) * u }, h: sc.hdg + (spin || 0), to: to, u: u };
  }
  // Its place in the panel, for screens where the chart is too small to hold it.
  function vorSlot() { return S.vor ? '<div class="vor-row" id="h-vor" hidden><div class="vor-spot"></div><p class="vor-say"></p></div>' : ""; }
  // Put it where it goes: a corner of the chart, clear of the hold and the way in, or that place in the panel.
  function placeVor() {
    var v = S.vor, box = $("h-chart"), slot = $("h-vor"), pad = box && box.querySelector(".vor-pad");
    if (!v || !chart || v.lent) return;
    var float = slot && window.innerWidth >= 900 && box.clientWidth >= 560;
    v.room = 0;
    if (pad && !float) pad.remove();
    if (!slot) return;
    slot.hidden = float;
    v.words = float || (!guided() && !S.over) ? null : slot.querySelector(".vor-say");
    if (!v.words) slot.querySelector(".vor-say").textContent = "Drag the dial or the knob to turn the OBS.";   // (in a test it reads nothing out)
    if (float) {
      if (!pad) {
        pad = document.createElement("div"); pad.className = "vor-pad";
        pad.innerHTML = '<button type="button" class="vor-min"></button>';
        pad.firstChild.onclick = function () { prefs.vorMin = prefs.vorMin === "1" ? "0" : "1"; keep(); placeVor(); };
        box.appendChild(pad);
      }
      var min = prefs.vorMin === "1" && !v.show, b = pad.firstChild;       // (show: going over how it works, so there it is)
      pad.classList.toggle("min", min);
      b.textContent = min ? "Show the VOR" : "×"; b.setAttribute("aria-label", min ? "Show the VOR" : "Hide the VOR");
      if (v.ui.el.parentNode !== pad) pad.appendChild(v.ui.el);
      if (!min) v.room = pad.offsetWidth + 60;                            // what a wide view leaves free on the right for it (fitView)
      v.path = v.path || M.racetrack(S.sc).concat(M.fly(S.sc, 1).pts);
      // On a wide view: clear of the VOR, the airplane and its way in too. (That view leaves the right side free for it, as far as the chart goes.)
      var keepOff = v.path, room = v.wide ? 44 : 16, i;
      if (v.wide) for (i = 0; i <= 30; i++) keepOff = keepOff.concat(S.sc.vorAt, spotAt(S.sc.hdg + 180, AWAY * i / 30), planeSpot(S.sc), S.demo ? S.demo.to : []);
      pad.dataset.c = chart.corner(S.sc, keepOff, pad.offsetWidth + room, pad.offsetHeight + room, v.wide ? "br" : pad.dataset.c, S.sc.wind ? chart.windCorner() : "");
    } else if (v.ui.el.parentNode !== slot.firstChild) slot.firstChild.appendChild(v.ui.el);
    tellVor();
  }
  window.addEventListener("resize", placeVor);

  // Its step: turn it to the course for the inbound leg. Guided says what each setting means, checks it, and then the airplane
  // flies in with the needle live. A test only takes it down.
  function vorStep(q) {
    var sc = S.sc, v = S.vor, me = S, n = S.n, asked = S.run, st = stationName(sc), mine = guided() ? sc : yourHold(sc);
    v.words = null; v.saying = null;
    paint(picture(sc, { hold: !!mine, holdSc: mine, plane: true, wide: true }));
    $("h-draw").innerHTML = '<div class="vor-set" id="h-vorset"></div>' + (guided() ? '<p class="vor-say" id="h-vorsay"></p>' : "") + '<div id="h-vorend"><button class="big-btn primary" id="h-line">' + (guided() ? "Check my course" : "That's my course") + "</button></div>";
    $("h-vorset").appendChild(v.ui.el); $("h-vorset").appendChild(v.ui.keys());
    v.ui.point("knob");
    if (guided()) {
      v.words = $("h-vorsay");
      v.saying = function () { return "Turn the knob or the dial. The green line on the chart is the course it's set to."; };
    }
    v.onTurn = function (byHand) { if (byHand) { endWalk(true); v.ui.point(""); v.saying = null; tellVor(); } };
    lineVor(); tellVor(planeSpot(sc));
    if (window.innerWidth < 900) $("h-line").scrollIntoView({ block: "nearest" });   // on a small phone, all of it on the screen

    $("h-line").onclick = function () {
      endWalk(); v.ui.point("");
      var set = v.ui.obs(), off = Math.abs(M.norm(set - sc.inb)), ok = off <= 2, was = S.answers[n];
      S.answers[n] = { ok: ok, t: "OBS " + M.pad3(set), obs: set };
      if (ok) S.right++;
      if (was && was.ok) S.right--;                                       // done again: only the new one counts
      if ($("h-fwd")) $("h-fwd").disabled = false;
      if (!guided()) return next();
      var why = ok ? "<b>That's it.</b> " : Math.abs(off - 180) <= 2 ? "<b>That's the opposite way.</b> " + M.pad3(set) + " is your outbound course, so inbound the needle would work backwards and send you away from the line. " :
        off <= 15 ? "<b>Close, but " + off + "° off.</b> " + (sc.vor ? "At " + sc.place.id + ", " + sc.dme + " miles from " + st + ", that line is " + (Math.max(0.1, sc.dme * Math.sin(off * Math.PI / 180))).toFixed(1) + " miles to the side. " : "") :
        "<b>Not quite.</b> The " + M.pad3(set) + " line doesn't run along your inbound leg. ";
      var tip = app.querySelector(".htip"); if (tip) tip.hidden = true;
      if ($("h-walk")) $("h-walk").innerHTML = "";
      $("h-vorend").innerHTML = '<div class="card ' + (ok ? "hgood" : "hbad") + '">' + why + esc(q.why) + '</div><div class="hfree-go"><button class="big-btn primary" id="h-next">Next</button><button class="big-btn secondary" id="h-in">Fly in again</button></div>';
      $("h-next").onclick = next;
      if (window.innerWidth < 900) underChart($("h-vorset")); else $("h-next").scrollIntoView({ block: "nearest", behavior: "smooth" });
      var soon = 0;
      function comeIn() {
        clearTimeout(soon);
        if (S !== me || S.n !== n || !chart) return;
        v.saying = function (r) { return inWords(sc, r, planeAway()); };
        vorView(true);
        flyIn(8000, function (f) { return Math.pow(1 - f, 1.6); });       // slower and slower, so you can follow the needle
      }
      $("h-in").onclick = comeIn;
      // Wrong: it turns itself to the right course first, on the chart too.
      v.saying = function () { return ok ? "Now watch the needle as you fly in." : "It's turning to " + M.pad3(sc.inb) + ". Then watch the needle as you fly in."; };
      if (ok) tellVor(); else v.ui.turn(sc.inb, 1600);
      soon = setTimeout(function () { if (me.run === asked) comeIn(); }, ok ? 1400 : 3400);   // (not if you've been to another step since)
    };
  }
  // What the needle is doing on the way in. d: miles to go to the fix.
  function inWords(sc, r, d) {
    var f = sc.place.id, st = stationName(sc), n = Math.abs(r.dev), side = r.dev > 0 ? "right" : "left", to = Math.ceil(d) + (d > 1 ? " miles" : " mile") + " to go. ";
    if (d < 0.05) return sc.vor ? "Over " + f + ", with the needle in the middle: you're on the inbound course." : "Over " + st + " the flag goes OFF for a moment" + (Math.abs(Math.abs(M.norm(sc.hdg - sc.inb)) - 90) > 3 ? ". Then it flips." : ".");
    if (!sc.vor) return to + "Going straight to " + st + ", the needle stays where it is.";
    if (n < 1) return to + "The needle is in the middle: you're on the line.";
    return to + (n >= 10 ? "The needle is all the way " + side + ": you're far from the line." : "The needle is moving in: you're getting close to the line.");
  }

  /* ---------------- walk me through it ---------------- */

  // The picture a step shows, kept so the walk-through can put it back.
  function paint(fn) { S.paint = fn; chart.over(fn); }

  // Spots near the fix, in miles (magnetic), for pointing at.
  function spotAt(b, d) { b *= Math.PI / 180; return { x: Math.sin(b) * d, y: Math.cos(b) * d }; }
  function plus(a, b, k) { k = k === undefined ? 1 : k; return { x: a.x + b.x * k, y: a.y + b.y * k }; }
  function legOf(sc) { return sc.legNm || sc.tas / 60; }
  function across(sc) {                                                   // from the fix to abeam it, on the outbound leg
    var r = sc.tas / 60 / Math.PI * (sc.turns === "R" ? 1 : -1), o = sc.out * Math.PI / 180;
    return { x: -Math.cos(o) * 2 * r, y: Math.sin(o) * 2 * r };
  }
  function bearingOf(p) { return M.wrap(Math.atan2(p.x, p.y) * 180 / Math.PI); }
  function planeSpot(sc) { return spotAt(sc.hdg + 180, planeAway()); }
  function val(x, sc) { return typeof x === "function" ? x(sc) : x; }
  function smooth(f) { f = Math.max(0, Math.min(1, f)); return f * f * (3 - 2 * f); }   // 0 to 1, slow at both ends

  function noFix(sc) { return M.fly(sc, 1, { lapOnly: true, uncorrected: true }).pts; }
  function fixed(sc) { return M.fly(sc, 1, { lapOnly: true }).pts; }

  // Things to light up. Each gives a function (T, sc) that draws it.
  var LIT = {
    // The chart's own distance box for this fix and VOR (the boxed miles printed beside the fix), when we know where it is.
    box: function (T, sc) { var q = milesBox(T, sc); return q ? ringAt(T, q, Math.max(14, q.w * 0.89), " hlit-box") : ""; },
    ring: function (p) { return function (T, sc) { return ringAt(T, T.at(sc, val(p, sc)), Math.max(24, T.k() * 0.47)); }; },
    // The hold's whole side of the course line, a wide band from the course out past the racetrack.
    side: function (T, sc) {
      var s = sc.turns === "R" ? 1 : -1, o = sc.out * Math.PI / 180, ox = Math.sin(o), oy = Math.cos(o), rx = -oy * s, ry = ox * s;
      var pts = M.racetrack(sc), al = pts.map(function (p) { return p.x * ox + p.y * oy; }), cr = pts.map(function (p) { return p.x * rx + p.y * ry; });
      var w = Math.max.apply(null, cr), a0 = Math.min.apply(null, al) - w * 0.6, a1 = Math.max.apply(null, al) + w * 0.6, c1 = w * 1.6;
      function at(a, c) { return { x: a * ox + c * rx, y: a * oy + c * ry }; }
      return '<path class="hlit-way" d="' + T.path(sc, [at(a0, 0), at(a1, 0), at(a1, c1), at(a0, c1)]) + 'Z"/>';
    },
    // A soft wedge from the fix toward a bearing, with a name.
    way: function (b, name) { return function (T, sc) {
      var f = T.at(sc, { x: 0, y: 0 }), R = Math.min(T.w(), T.h()) * 0.42, v = D.vors[sc.station].var, m = val(b, sc), d = "M" + f.x.toFixed(1) + " " + f.y.toFixed(1), a;
      for (var n = -25; n <= 25; n += 5) { a = (m + n + v) * Math.PI / 180; d += "L" + (f.x + R * Math.sin(a)).toFixed(1) + " " + (f.y - R * Math.cos(a)).toFixed(1); }
      a = (m + v) * Math.PI / 180;
      return '<path class="hlit-way" d="' + d + 'Z"/>' + (name ? tag(T, { x: f.x + R * 0.7 * Math.sin(a), y: f.y - R * 0.7 * Math.cos(a) }, val(name, sc)) : "");
    }; },
    // An arrow from spot a to spot b, or to the edge of the chart on the way there. gap: it starts that many pixels out, clear of the
    // airplane. aside: it runs that many pixels under the line, beside another arrow that's on it.
    arrow: function (a, b, name, gap, aside) { return function (T, sc) {
      var on = onChart(T, sc, T.at(sc, val(a, sc)), T.at(sc, val(b, sc))), p = on[0], q = on[1], l = Math.hypot(q.x - p.x, q.y - p.y) || 1, x = (q.x - p.x) / l, y = (q.y - p.y) / l, t = name && val(name, sc);
      if (gap) p = { x: p.x + x * gap, y: p.y + y * gap };
      if (aside) { var low = (x > 0 || (x === 0 && y > 0) ? 1 : -1) * aside; p = { x: p.x - y * low, y: p.y + x * low }; q = { x: q.x - y * low, y: q.y + x * low }; }
      keepOff(T, [p, q]);
      return cased("M" + p.x.toFixed(1) + " " + p.y.toFixed(1) + "L" + q.x.toFixed(1) + " " + q.y.toFixed(1), "hlit-line") +
        '<path class="hlit-head" d="M4 0-14-9-10 0-14 9Z" transform="translate(' + q.x.toFixed(1) + " " + q.y.toFixed(1) + ") rotate(" + (Math.atan2(y, x) * 180 / Math.PI).toFixed(1) + ')"/>' +
        (t ? tag(T, alongside(T, sc, on[0], q, t), t) : "");
    }; },
    // A part of the hold drawn bright.
    glow: function (pts) { return function (T, sc) { keepOff(T, pts(sc).map(function (p) { return T.at(sc, p); })); return '<path class="hlit-glow" d="' + T.path(sc, pts(sc)) + '"/>'; }; },
    // Lines through the fix at these bearings, like the 70° line before it's drawn.
    lines: function (bs) { return function (T, sc) {
      var f = T.at(sc, { x: 0, y: 0 }), R = Math.min(T.w(), T.h()) * 0.3, v = D.vors[sc.station].var;
      return val(bs, sc).map(function (b) {
        var a = (b + v) * Math.PI / 180, x = R * Math.sin(a), y = -R * Math.cos(a);
        return '<line class="hlit-ghost" x1="' + (f.x + x) + '" y1="' + (f.y + y) + '" x2="' + (f.x - x) + '" y2="' + (f.y - y) + '"/>';
      }).join("");
    }; },
    // Where the airplane's line in comes through the sections.
    door: function (T, sc) {
      var f = T.at(sc, { x: 0, y: 0 }), R = Math.min(T.w(), T.h()) * 0.275 * 0.8, a = (sc.hdg + 180 + D.vors[sc.station].var) * Math.PI / 180;
      return ringAt(T, { x: f.x + R * Math.sin(a), y: f.y - R * Math.cos(a) }, 26);
    },
    // Round the wind box, never over its numbers.
    wind: function (T) { var b = windSize(T); return '<rect class="hlit-ring hlit-windbox" x="' + (b.x - 3) + '" y="' + (b.y - 3).toFixed(1) + '" width="' + (b.w + 6) + '" height="' + (b.h + 6) + '" rx="14"/>'; },
    // Arrows streaming over the chart, one way only: the way the wind blows. strong: bolder.
    flow: function (strong) { return function (T, sc) {
      var W = T.w(), H = T.h(), gap = Math.max(86, Math.min(W, H) / 4.2), n = Math.ceil(Math.hypot(W, H) / 2 / gap), s = "", now = performance.now() / 1000;
      for (var i = -n; i <= n; i++) for (var j = -n; j <= n; j++) {
        // (the delay goes by the clock, so a redraw doesn't start them over)
        var late = (now + ((i * 7 + j * 3) % 5 + 5) % 5 * 0.44) % 2.2;
        s += '<g transform="translate(' + (i * gap).toFixed(1) + " " + ((j + (i % 2 ? 0.5 : 0)) * gap).toFixed(1) + ')"><path d="M0-17V15M-8 6 0 16 8 6" style="animation-delay:-' + late.toFixed(2) + 's"/></g>';
      }
      return '<g class="hflow' + (strong ? " strong" : "") + '" transform="translate(' + W / 2 + " " + H / 2 + ") rotate(" + (sc.wind.from + D.vors[sc.station].var) + ')">' + s + "</g>";
    }; },
    // The lap flown with no wind correction, left behind as a faint line. turns: its two turns lit up.
    ghost: function (turns) { var pts; return function (T, sc) {
      pts = pts || noFix(sc);
      var s = '<path class="hghost" d="' + T.path(sc, pts) + '"/>', end = T.at(sc, pts[pts.length - 1]);
      keepOff(T, pts.map(function (p) { return T.at(sc, p); }));
      if (turns) ["turn-out", "turn-in"].forEach(function (k) { s += '<path class="hlit-glow" d="' + T.path(sc, pts.filter(function (p) { return p.phase === k; })) + '"/>'; });
      return s + '<circle class="hghost-end" cx="' + end.x.toFixed(1) + '" cy="' + end.y.toFixed(1) + '" r="6"/>';
    }; },
    // The second line: laid on the inbound leg, and (turn) swung 70° into the hold, moving so you see it go.
    // done: already swung, no movement. The 70° is marked between the inbound leg and the line.
    swing: function (turn, done) {
      var draw = function (T, sc) {
        var f = T.at(sc, FIX), R = Math.min(T.w(), T.h()) * 0.33, v = D.vors[sc.station].var, from = sc.out, by = M.norm(rightAxis(sc) - sc.out);
        // How far it has turned: worked out from the clock on every redraw (the chart redraws while it moves),
        // starting 0.3 s into the line and taking 2.4 s, easing in and out.
        var p = !turn ? 0 : done ? 1 : Math.max(0, Math.min(1, (performance.now() - beatAt - 300) / 2400));
        p = p * p * (3 - 2 * p);
        var a = (from + by * p + v) * Math.PI / 180, x = R * Math.sin(a), y = -R * Math.cos(a), s = "";
        if (turn && p > 0) {                                              // the arc grows with it; the 70° once it's there
          var d = "", n, b, r = R * 0.45;
          for (n = 0; n <= 20; n++) { b = (from + by * p * n / 20 + v) * Math.PI / 180; d += (n ? "L" : "M") + (f.x + r * Math.sin(b)).toFixed(1) + " " + (f.y - r * Math.cos(b)).toFixed(1); }
          b = (from + by / 2 + v) * Math.PI / 180;
          s += '<path class="hlit-arc" d="' + d + '"/>' + (p >= 1 ? tag(T, { x: f.x + r * 1.45 * Math.sin(b), y: f.y - r * 1.45 * Math.cos(b) }, "70°") : "");
        }
        keepOff(T, [{ x: f.x + x, y: f.y + y }, { x: f.x - x, y: f.y - y }]);
        return '<line class="hlit-swing" x1="' + (f.x + x).toFixed(1) + '" y1="' + (f.y + y).toFixed(1) + '" x2="' + (f.x - x).toFixed(1) + '" y2="' + (f.y - y).toFixed(1) + '"/>' + s;
      };
      draw.moving = turn && !done ? 2800 : 0;                             // ms the chart has to keep redrawing for it
      return draw;
    },
    // The teardrop's heading. "flip": the arrow of your inbound course turns around to point the other way.
    // "start": it stays there. "swing": it swings from there to 30° off, pivoting on the fix, and the flipped course
    // stays behind as a faint line, so you see the 30° open. (Never called outbound here: it lies on the inbound leg,
    // and the user took "outbound" for the outbound leg.)
    teardrop: function (stage) {
      var turn = stage === "swing";
      var draw = function (T, sc) {
        var f = T.at(sc, FIX), e = T.at(sc, onTrack(sc, legOf(sc))), R = Math.hypot(e.x - f.x, e.y - f.y), v = D.vors[sc.station].var;
        var to = M.firstHeading("teardrop", sc.out, sc.turns), by = M.norm(to - sc.out), away = by > 0 ? -1 : 1;
        function ease(start, long) { var p = Math.max(0, Math.min(1, (performance.now() - beatAt - start) / long)); return p * p * (3 - 2 * p); }
        var p = turn ? ease(300, 2400) : 0, flip = stage === "flip" ? ease(3400, 1700) : 1;   // (flips as the voice says it)
        function at(b, r, aside) {                                        // r pixels out on a bearing, and some to its right
          b = (b + v) * Math.PI / 180; aside = aside || 0;
          return { x: f.x + r * Math.sin(b) + aside * Math.cos(b), y: f.y - r * Math.cos(b) + aside * Math.sin(b) };
        }
        function xy(q) { return q.x.toFixed(1) + " " + q.y.toFixed(1); }
        function reach(t, b) { b = (b + v) * Math.PI / 180; return tagW(T, t) / 2 * Math.abs(Math.sin(b)) + tagH(T) / 2 * Math.abs(Math.cos(b)); }   // from a label's middle to its edge on a bearing
        var now = sc.out + by * p, tip = at(now, R), s = "", d = "", n;
        if (turn) {
          s += '<path class="hlit-ghost hlit-trail" d="M' + xy(f) + "L" + xy(e) + '"/>';
          for (n = 0; n <= 20; n++) d += (n ? "L" : "M") + xy(at(sc.out + by * p * n / 20, R * 0.6));
          s += '<path class="hlit-arc" d="' + d + '"/>';
        }
        var tail = f, point = now;
        if (flip < 1) {                                                   // turning about its own middle: from pointing at the fix to pointing away
          var mid = at(sc.out, R / 2), a = (sc.inb + 180 * flip + v) * Math.PI / 180;
          point = sc.inb + 180 * flip;
          tip = { x: mid.x + R / 2 * Math.sin(a), y: mid.y - R / 2 * Math.cos(a) };
          tail = { x: 2 * mid.x - tip.x, y: 2 * mid.y - tip.y };
        }
        // Beside the leg, on the side without the hold: far enough out to clear the line whichever way it runs.
        keepOff(T, turn ? [f, e, f, tip] : [tail, tip]);
        var name = flip < 0.5 ? "Inbound " + M.pad3(sc.inb) : "Inbound flipped: " + M.pad3(sc.out), lean = (sc.out + v) * Math.PI / 180;
        s += cased("M" + xy(tail) + "L" + xy(tip), "hlit-line hlit-trail") +
          '<path class="hlit-head hlit-trail" d="M4 0-14-9-10 0-14 9Z" transform="translate(' + xy(tip) + ") rotate(" + (point + v - 90).toFixed(1) + ')"/>' +
          tag(T, at(sc.out, R * 0.75, away * (18 + tagW(T, name) / 2 * Math.abs(Math.cos(lean)) + tagH(T) / 2 * Math.abs(Math.sin(lean)))), name);
        // The 30° goes between the two lines, or past their ends when the leg's too short on the screen to have room there.
        if (p >= 1) s += tag(T, at(sc.out + by / 2, R * 0.42 > tagW(T, "30°") + 8 ? R * 0.82 : R + 10 + reach("30°", sc.out + by / 2)), "30°") +
          // The heading is this step's answer: only when going over a mistake at the end. Clear of the arrowhead, further when it lies sideways.
          (S.over ? tag(T, at(to, R + 10 + reach("Heading 000", to)), "Heading " + M.pad3(to)) : "");
        return s;
      };
      draw.moving = turn ? 2800 : stage === "flip" ? 5200 : 0;
      return draw;
    },
    // One entry section, lit in its color, with its name.
    slice: function (k) { return function (T, sc) {
      var f = T.at(sc, FIX), R = Math.min(T.w(), T.h()) * 0.33, v = D.vors[sc.station].var, part = slices(sc, rightAxis(sc))[k], d = "M" + f.x.toFixed(1) + " " + f.y.toFixed(1), b;
      for (var n = 0; n <= 60; n++) { b = (part[0] + (part[1] - part[0]) * n / 60 + v) * Math.PI / 180; d += "L" + (f.x + R * Math.sin(b)).toFixed(1) + " " + (f.y - R * Math.cos(b)).toFixed(1); }
      function ray(b, far) { b = (b + v) * Math.PI / 180; return { x: f.x + R * far * Math.sin(b), y: f.y - R * far * Math.cos(b) }; }
      return '<path class="hlit-slice" d="' + d + 'Z" fill="' + COLORS[k] + '"/>' + tag(T, nameIn(T, sc, part, tagW(T, k), ray), cap(k));
    }; }
  };
  var FIX = { x: 0, y: 0 };
  function ringAt(T, q, r, cls) {
    if (T.late) T.keep.push({ x: q.x, y: q.y, w: 2 * r + 4, h: 2 * r + 4 });
    return '<circle class="hlit-ring' + (cls || "") + '" cx="' + q.x.toFixed(1) + '" cy="' + q.y.toFixed(1) + '" r="' + r.toFixed(1) + '"/>';
  }
  // Where a tag that says t goes by the end of this track: beside it, under it or over it, clear of the track itself.
  function byEnd(T, sc, pts, t) {
    var way = pts.map(function (p) { return T.at(sc, p); }), b = way[way.length - 1], w = tagW(T, t), h = tagH(T);
    keepOff(T, way);
    return firstClear(T, [[w / 2 + 16, 0], [-w / 2 - 16, 0], [0, h / 2 + 16], [0, -h / 2 - 16]].map(function (d) { return inside(T, { x: b.x + d[0], y: b.y + d[1] }, w); }), w, h,
      taken(T, sc, planeAway() > 0).concat(way.map(function (p) { return { x: p.x, y: p.y, w: 8, h: 8 }; })), true);
  }
  // Where a tag that says t goes along the arrow from p to q: past the middle of it, clear of the line whichever way it runs, above it if there's room and the hold isn't there.
  function alongside(T, sc, p, q, t) {
    var dx = q.x - p.x, dy = q.y - p.y, l = Math.hypot(dx, dy) || 1, x = dy / l, y = -dx / l, w = tagW(T, t), a, spots = [], own = [], n;
    if (y > 0 || (y === 0 && x > 0)) { x = -x; y = -y; }
    a = 9 + w / 2 * Math.abs(x) + tagH(T) / 2 * Math.abs(y);
    for (n = 0; n <= l; n += 10) own.push({ x: p.x + dx * n / l, y: p.y + dy * n / l, w: 4, h: 4 });
    [a, a + 12, a + 24].forEach(function (a) { [1, -1].forEach(function (side) { [0.72, 0.84, 0.6].forEach(function (u) {
      spots.push(inside(T, { x: p.x + dx * u + x * a * side, y: p.y + dy * u + y * a * side }, w));
    }); }); });
    return firstClear(T, spots, w, tagH(T), taken(T, sc, planeAway() > 0).concat(own, nameBox(T, sc), milesBox(T, sc) || [], T.held || []), true);
  }
  function inbound(sc) { return [onTrack(sc, legOf(sc)), FIX]; }
  function outbound(sc) { var a = across(sc); return [a, plus(a, onTrack(sc, legOf(sc)))]; }
  function course(sc) { var k = legOf(sc) + 2.2; return [onTrack(sc, -k), onTrack(sc, k)]; }

  // The "How to think about it" of each step, a line at a time, with what to look at on the chart.
  // look: "fix" (close in), "hold", "plane", or "line" (the airplane's way in, all of it).
  function walkFor(sc, name) {
    var f = sc.place.id, st = stationName(sc), dir = sc.dir, opp = M.compass(sc.out + 180), leg = legOf(sc);
    var radial = sc.airway ? "Victor " + sc.airway.slice(1) : M.pad3(sc.radial) + " radial";
    var radialArrow = LIT.arrow(function (s) { return spotAt(s.radial, -leg * 1.2); }, function (s) { return spotAt(s.radial, leg * 1.6); }, M.pad3(sc.radial) + " radial");
    switch (name) {
      case "Inbound course": return [
        { t: "The inbound leg always flies to the fix.", look: "fix", lit: [LIT.ring(FIX)], show: {} },
        { t: "You're holding " + dir + ".", look: "hold", lit: [LIT.way(sc.out, dir)], show: {} },
        { t: "So you fly " + opp + " to get back to it.", look: "hold", lit: [LIT.way(sc.out), LIT.arrow(onTrack(sc, leg * 1.8), onTrack(sc, 0.25))], show: {} },
        { t: sc.airway ? radial + " here is the " + st + " " + M.pad3(sc.radial) + " radial. A radial always points away from " + st + "." :
            "A radial always points away from " + st + ".", look: "hold", lit: [radialArrow], show: {} },
        { t: "So is your way in the radial's number, or its opposite?", look: "hold", lit: [radialArrow, LIT.arrow(onTrack(sc, leg * 1.5), onTrack(sc, 0.2), "", 0, 15)], show: {} }
      ];
      case "Turns": return [
        { t: "Right turns are standard.", look: "hold", lit: [LIT.glow(function (s) { return M.racetrack(s, "R").concat([M.racetrack(s, "R")[0]]); })], show: { inbound: true } },
        { t: "So ATC only says the turns when they're left.", look: "hold", lit: [LIT.glow(function (s) { return M.racetrack(s, "L").concat([M.racetrack(s, "L")[0]]); })], show: { inbound: true } },
        { t: "Did your clearance say left turns?", look: "hold", lit: [], show: { inbound: true, tracks: true } }
      ];
      case "Entry sections": return [
        { t: "The course through " + f + " is your first line.", look: "fix", lit: [LIT.glow(course), LIT.ring(FIX)], show: { hold: true } },
        { t: "Your hold is on this side of it.", look: "hold", lit: [LIT.side], show: { hold: true } },
        { t: "Lay the second line on the inbound leg.", look: "hold", lit: [LIT.glow(inbound), LIT.swing(false)], show: { hold: true } },
        { t: "Then swing it 70° into the hold.", look: "hold", lit: [LIT.swing(true)], show: { hold: true } },
        { t: "That's always the rule: start on the inbound leg, and swing 70° toward the hold.", look: "hold", lit: [LIT.swing(true, true)], show: { hold: true } },
        { t: "Done right, the line runs from the fix straight across the racetrack.", look: "hold", lit: [LIT.swing(true, true), LIT.glow(function (s) { return M.racetrack(s).concat([M.racetrack(s)[0]]); })], show: { hold: true } },
        { t: "The big half is the direct entry.", look: "hold", lit: [LIT.slice("direct"), LIT.swing(true, true)], show: { hold: true } },
        { t: "The medium slice, on the hold's side, is the parallel entry.", look: "hold", lit: [LIT.slice("parallel"), LIT.swing(true, true)], show: { hold: true } },
        { t: "The small slice, away from the hold, is the teardrop entry.", look: "hold", lit: [LIT.slice("teardrop"), LIT.swing(true, true)], show: { hold: true } }
      ];
      case "Entry": return null;                                     // it explains itself (the user asked)
      case "First heading":
        // The whole entry, back to the fix (the user asked): the airplane flies each part as it's said. The heading's
        // number and the way to turn to it are the answer, so they aren't said.
        var part = function (t, phases) { return { t: t, look: "hold", lit: [], show: { hold: true, plane: false }, fly: phases, secs: 6, needle: true }; };   // (slow, to follow the needle)
        var flyOut = "Fly that heading for " + (sc.legNm ? "the leg length." : "one minute."), join = "Then turn " + tn(sc.turns) + " to the inbound course.";
        return [
        { t: "You've just crossed " + f + ".", look: "fix", lit: [LIT.ring(FIX)], show: { hold: true } }
      ].concat({
        direct: [
          { t: "Direct entry: turn the same way as the hold.", look: "hold", lit: [LIT.glow(function (s) { return M.racetrack(s).slice(0, Math.round(M.racetrack(s).length / 4)); })], show: { hold: true } },
          part("Roll out on the outbound heading.", ["turn-out"]),
          part(flyOut, ["out"]), part(join, ["turn-in"])
        ],
        teardrop: [
          { t: "Teardrop entry: take your inbound course and flip it around.", look: "hold", lit: [LIT.teardrop("flip")], show: { hold: true } },
          { t: "That's only your starting point. You don't fly it.", look: "hold", lit: [LIT.teardrop("start")], show: { hold: true } },
          { t: "Go 30° off it, toward the holding side.", look: "hold", lit: [LIT.teardrop("swing")], show: { hold: true } },
          part(flyOut, ["entry-turn", "entry-out"]), part(join, ["entry-back"])
        ],
        parallel: [
          { t: "Parallel entry: fly the outbound heading along the course first.", look: "hold", lit: [LIT.arrow(FIX, onTrack(sc, leg))], show: { hold: true } },
          part(flyOut, ["entry-turn", "entry-out"]), part("Then turn back toward the holding side.", ["entry-back"])
        ]
      }[sc.entry], part("Follow the inbound course back to " + f + ", and you're in the hold.", ["in"]));
      case "Leg length": return sc.vor ? [
        { t: f + " is " + sc.dme + " nautical miles from " + st + ".", look: "hold", lit: [LIT.ring(FIX), LIT.box, LIT.arrow(FIX, function (s) { return spotAt(bearingOf(s.vorAt), leg + 1); }, wayTo, 26)], show: { hold: true, heading: sc.inb } },
        { t: "Your outbound leg goes this way. The leg length is always measured along the outbound leg.", look: "hold", lit: [LIT.arrow(function (s) { return outbound(s)[0]; }, function (s) { return outbound(s)[1]; })], show: { hold: true, heading: sc.inb } },
        { t: "Going outbound, are you getting closer to " + st + ", or further away?", look: "hold", lit: [LIT.arrow(function (s) { return outbound(s)[0]; }, function (s) { return outbound(s)[1]; }), LIT.arrow(FIX, function (s) { return spotAt(bearingOf(s.vorAt), leg + 1); }, wayTo, 26)], show: { hold: true, heading: sc.inb } }
      ] : [
        { t: "The fix is the VOR itself, so you start near zero miles from it.", look: "fix", lit: [LIT.ring(FIX)], show: { hold: true, heading: sc.inb } },
        { t: "Your outbound leg takes you away from it. The leg length is always measured along the outbound leg.", look: "hold", lit: [LIT.arrow(function (s) { return outbound(s)[0]; }, function (s) { return outbound(s)[1]; })], show: { hold: true, heading: sc.inb } }
      ];
      case "Set the VOR":
        // The OBS turns by itself here to show what it does, then goes back to where you had it. Never to the course that's the answer (vorDemo).
        // Things move as they're said. said: when that is, in ms from the start of the line, for seconds into the recording (the fix's own voice, the first voice).
        var see = { hold: true, plane: true, wide: true }, close = { hold: true, plane: true };
        var said = function (own, first) { return 1240 + 1000 * (VOICE[f] ? own : first); }, demoObs = function (s) { return vorDemo(s).obs; };
        var picks = said(3.76, 3.35), on = said(2.5, 2.3), flips = said(3.9, 2.6), spins = said(0.4, 0.4);
        return [
        { t: "A VOR sends out lines in every direction. The OBS picks one.", look: "vor", lit: [], show: see, point: "knob", obs: { to: demoObs, at: picks, ms: 2200, far: true },
          demo: function (s) { return demoAt(s, 0); }, fan: function (t) { return { r: smooth((t - said(0.7, 0.6)) / 1700), o: 1 - smooth((t - picks) / 1100) }; }, moves: picks + 1100 },
        { t: "The needle shows where that line is. In the middle means you're on it.", look: "vor", lit: [], show: see, point: "needle", obs: { from: demoObs },
          demo: function (s, t) { return demoAt(s, smooth((t - on) / 2000)); }, moves: on + 2000 },
        { t: "The flag says where that course would take you: TO " + st + ", or FROM it.", look: "vor", lit: [], show: see, point: "flag", obs: { from: demoObs, by: 180, at: flips, ms: 2400 },
          demo: function (s) { return demoAt(s, 1); } },
        { t: "It doesn't matter which way you're pointing. Only where you are.", look: "vor", lit: [], show: see,
          demo: function (s, t) { return demoAt(s, 1, 360 * smooth((t - spins) / 3600)); }, moves: spins + 3600 },
        { t: "You fly the inbound leg right on the line, so that's where the needle has to read right.", look: "hold", lit: [LIT.glow(inbound)], show: close },
        { t: "Set it the opposite way, and on that leg the needle works backwards.", look: "hold", lit: [LIT.glow(inbound)], show: close },
        { t: "So which way do you fly the inbound leg? " + (sc.vor ? "And does that take you TO " + st + ", or FROM it?" : "And what does the flag do as you cross " + st + "?"), look: "hold",
          lit: [LIT.arrow(onTrack(sc, leg * 1.35), onTrack(sc, 0.2))], show: close }
      ];
      case "Timing": return [
        { t: "ATC didn't give a leg length.", look: "hold", lit: [], show: { hold: true, heading: sc.inb } },
        { t: "So the inbound leg should take one minute.", look: "hold", lit: [LIT.glow(inbound)], show: { hold: true, heading: sc.inb } },
        { t: "You set that with the outbound leg, so time it from the same point every time.", look: "hold", lit: [LIT.glow(outbound)], show: { hold: true, heading: sc.inb } }
      ];
      case "Wind correction":
        // Two laps (the user asked to see it flown): one with no correction, so you see the wind push you off, then the
        // corrected one. The outbound heading's number is the answer, so it isn't said.
        var there = { hold: true, heading: sc.inb + sc.wca }, flown = { hold: true, plane: false };
        return [
        { t: "Watch the arrows. That's the way the wind pushes you.", look: "close", lit: [LIT.flow(true), LIT.wind], show: { hold: true, heading: sc.inb } },
        { t: "First, fly one lap with no correction. See how it pushes you off the hold.", look: "close", lit: [LIT.flow()], show: flown, fly: ["turn-out", "out", "turn-in", "in"], run: noFix, secs: 9 },
        { t: "It also pushed you through both turns.", look: "close", lit: [LIT.flow(true), LIT.ghost(true)], show: { hold: true, plane: false } },
        { t: "Inbound, you hold a correction into the wind.", look: "close", lit: [LIT.flow(), LIT.ghost(), LIT.wind], show: flown, fly: ["in"], run: fixed, secs: 5, part: true },
        { t: "Outbound, the wind is on your other side.", look: "close", lit: [LIT.flow(), LIT.ghost(), LIT.glow(outbound), LIT.wind], show: there },
        { t: "So triple the inbound correction, the other way.", look: "close", lit: [LIT.flow(), LIT.ghost()], show: flown, fly: ["turn-out", "out", "turn-in", "in"], run: fixed, secs: 9 },
        { t: "Each time you're back at the fix, check how it went, and adjust the next lap.", look: "close", lit: [LIT.flow(), LIT.ring(FIX)], show: there }
      ];
      case "Fixing the time": return [
        { t: "The goal is one minute inbound.", look: "hold", lit: [LIT.glow(inbound)], show: { hold: true, heading: sc.inb + sc.wca } },
        { t: "You control it with the outbound leg.", look: "hold", lit: [LIT.glow(outbound)], show: { hold: true, heading: sc.inb + sc.wca } }
      ];
    }
    return null;
  }

  // How the voice says a line: names and numbers the way a pilot reads them.
  function sayable(sc, t) {
    var st = stationName(sc);
    return t.replace(new RegExp("\\b" + sc.place.id + "\\b", "g"), D.vors[sc.place.id] ? (SAY[st] || st) : PLACES[sc.place.id] || sc.place.id)
      .replace(new RegExp("\\b" + st + "\\b", "g"), SAY[st] || st)
      .replace(/\bVictor (\d+)/g, function (m, n) { return "Victor " + (SAY["V" + n] || n); })
      .replace(/\b(\d{3})\b/g, function (m, d) { return digits(d); })
      .replace(/(\d+)°/g, "$1 degrees").replace(/\bDME\b/g, "D M E").replace(/\bATC\b/g, "A. T. C.");
  }

  var walkSeen = null;
  document.addEventListener("visibilitychange", function () { if (walkStop && walkSeen) walkSeen(document.hidden); });
  var walkStop = null, beatAt = 0;                                       // (beatAt: when the walk's line started, for what moves in it)
  function endWalk(keepObs) { if (walkStop) walkStop(keepObs === true); }
  function walkButton(q) {
    $("h-walk").innerHTML = '<button class="big-btn secondary hwalk-go" id="h-walkgo">▶ Walk me through it</button>';
    $("h-walkgo").onclick = function () { walk(q); };
  }
  // Read the step out a line at a time: first the chart moves and lights up, a moment to look,
  // then the line is said, and a moment to think before the next one.
  // o (for going over a mistake at the end): { beats, box, done }. Its last part stays up until Done, and a part
  // with fly has the airplane fly the entry and two laps while it's up. mute: words on the screen only.
  // onBeat(part): told as each part starts.
  var FAST = 36;                                                          // seconds of flight a second
  // Where a line of it looks: "fix", "close" (just the hold, bigger), "plane", "vor", "line" (all of the way in), or else the hold.
  function lookAt(sc, l, middle, quick) {
    var leg = legOf(sc);
    if (l === "fix") chart.look(sc, FIX, 1.25, quick);
    else if (l === "close") chart.look(sc, plus(onTrack(sc, leg * 0.5), across(sc), 0.5), 1.35, quick);
    else if (l === "plane") chart.look(sc, planeSpot(sc), 1, quick);
    else if (l === "vor") chart.fit(wayIn(sc).concat(S.demo ? mapAt(sc, S.demo.to) : []), quick);
    else if (l === "line") chart.look(sc, plus(FIX, planeSpot(sc), 0.5), (leg * 1.5 + 4.6) / (AWAY + 3), quick);
    else chart.hold(sc, quick, middle);
  }
  function walk(q, o) {
    o = o || {};
    var sc = S.sc, beats = o.beats || q.walk, n = 0, playing = true, wait = 0, box = o.box || $("h-walk"), gen = {}, flight = null, left = 0, ended = false;
    endWalk();
    var obs = S.vor && S.vor.ui.obs();                                    // (it goes back there at the end)
    var from = 0, heard = 0;                                              // when the line started, and when its voice does
    chart.quiet(true);
    function quiet() { clearTimeout(wait); gen = {}; hush(); }
    function later(fn, ms) { var g = gen; wait = setTimeout(function () { if (g === gen && box.isConnected) fn(); }, ms); }
    // How far into the line it is, in ms. The voice is at 1240: when a recording takes longer to load, what moves waits for it.
    function clock() { var now = performance.now(); return heard ? 1240 + now - heard : Math.min(1240, now - from); }
    function talk(b, done) {
      var files = teachFile(sc, b.say || b.t), g = gen;
      function begin(ms) {
        if (g !== gen) return;
        heard = performance.now() + ms;
        if (S.vor && b.obs && b.obs.at) later(function () { vorTurn(b.obs); }, Math.max(0, b.obs.at - 1240 + ms));
      }
      // No recording: a pause to read it, never the computer's voice (tools/check_holding_voices.py finds these).
      if (speech && files && !o.mute) {
        Sound.unlock(); Sound.setEnabled(true);
        Sound.sayPieces(files, sayable(sc, b.say || b.t), "teacher", done, 1, false, begin);
      } else { begin(0); later(done, 900 + b.t.split(" ").length * 420); }
    }
    // The voice, or the flight, has finished: go on when both have.
    function part() {
      if (--left > 0) return;
      if (n + 1 < beats.length) later(function () { n++; beat(); }, 1700);
      else if (o.done) { playing = false; ended = true; ui(); }           // going over a mistake: the answer stays up
      else later(stop, 1700);                                             // the end: your own chart back
    }
    function showFlight() {
      var p = flownTo(sc, flight.pts, flight.at, flight.first), t = box.querySelector(".hwalk-f");
      if (t) t.textContent = caption(sc, p)[0] + (p.clock ? ", " + clockText(p.clock) : "");
    }
    function flyOn() {
      var g = gen, was = performance.now();
      (function frame(now) {
        if (g !== gen || !flight || !box.isConnected) return;
        flight.at = Math.min(flight.pts.length - 1, flight.at + flight.rate * Math.max(0, Math.min(1, (now - was) / 1000)));
        was = now;
        showFlight();
        if (flight.at < flight.pts.length - 1) requestAnimationFrame(frame); else part();
      })(was);
    }
    function beat() {
      quiet();
      if (flight) { flight = null; chart.live(null); }
      ended = false; left = beats[n].fly ? 2 : 1;
      var b = beats[n], fn = walkPicture(sc, b, beats.slice(0, n + 1).some(function (p) { return p.t.indexOf(stationName(sc)) >= 0; }));
      from = beatAt = performance.now(); heard = 0;
      S.demo = b.demo ? b.demo(sc, 0) : null;
      chart.over(fn);
      // Something that moves (the line swinging): redraw it every frame until it has stopped.
      var moving = Math.max.apply(null, b.lit.map(function (m) { return m.moving || 0; }));
      if (moving) (function frame() {
        if (beats[n] !== b || !walkStop || performance.now() - beatAt > moving) return;
        chart.over(fn); requestAnimationFrame(frame);
      })();
      lookAt(sc, b.look, q.middle);
      ui();
      if (S.vor) { vorBeat(b); if (b.obs && !b.obs.at) vorTurn(b.obs); }  // (one with a time turns by the voice: talk)
      var run = from;
      if (b.moves) (function frame() {                                    // the VOR's: the airplane, with the needle live, or the lines going out
        var t = Math.min(b.moves, clock());
        if (beatAt !== run || !walkStop || !playing) return;
        S.demo = b.demo(sc, t); tellVor(S.demo.p);
        if (b.fan) { S.vor.fan = b.fan(t); lineVor(); }
        chart.over(fn);
        if (t < b.moves) requestAnimationFrame(frame);
      })();
      if (o.onBeat) o.onBeat(b);
      if (b.fly) {
        var pts = b.run ? b.run(sc) : M.fly(q.name === "First heading" ? calm(sc) : sc, 2).pts, first = 0, at, to, some = typeof b.fly !== "string";
        while (first < pts.length - 1 && (b.fly === "lap" ? pts[first].phase !== "turn-out" : pts[first].phase === "arrive")) first++;
        first = at = Math.max(0, first - 1);                              // over the fix
        if (some) {                                                       // only these parts of it, slow enough to follow
          while (at < pts.length - 1 && b.fly.indexOf(pts[at + 1].phase) < 0) at++;
          for (to = at; to < pts.length - 1 && b.fly.indexOf(pts[to + 1].phase) >= 0;) to++;
          pts = pts.slice(0, to + 1);
          if (b.part) first = at;                                         // its track starts here too
        }
        flight = { pts: pts, first: first, at: at, rate: some ? (to - at) / (b.secs || 3) : FAST };
        showFlight();
        if (some) later(flyOn, 700); else flyOn();
      }
      later(function () { talk(b, part); }, 1100);
    }
    function ui() {
      var end = n === beats.length - 1 && !playing && ended;
      box.innerHTML = '<div class="card hwalk"><div class="label">Walk-through <span>' + (n + 1) + " of " + beats.length + "</span></div>" +
        '<p class="hwalk-t">' + esc(beats[n].t) + "</p>" + (typeof beats[n].fly === "string" ? '<p class="hwalk-f">&nbsp;</p>' : "") +
        '<div class="hrow"><button class="undo-btn" data-w="back"' + (n ? "" : " disabled") + ">‹ Back</button>" +
        '<button class="undo-btn" data-w="play">' + (playing ? "Pause" : end ? "Again" : "Play") + "</button>" +
        '<button class="undo-btn" data-w="next"' + (n < beats.length - 1 ? "" : " disabled") + ">Next ›</button>" +
        '<button class="undo-btn" data-w="done">Done</button></div></div>';
      if (flight) showFlight();
      // A longer line makes it taller. (Not with the VOR above it in the panel: both have to stay on the screen.)
      if (n && !(q.vor && (S.vor.lent || $("h-panel").classList.contains("vorwalk")))) box.scrollIntoView({ block: "nearest", behavior: "smooth" });
      each("[data-w]", function (x) {
        x.onclick = function () {
          var w = x.dataset.w;
          if (w === "done") return stop();
          if (w === "play") {
            if (playing) { playing = false; quiet(); ui(); return; }
            if (flight && !ended && typeof beats[n].fly === "string") {                                       // paused in the air: carry on from there
              playing = true; left = 1; ui(); flyOn(); return;
            }
          }
          if (w === "back") n = Math.max(0, n - 1);
          if (w === "next") n = Math.min(beats.length - 1, n + 1);
          playing = true; beat();
        };
      });
    }
    function stop(keepObs) {
      quiet(); walkStop = null; S.demo = null;
      if (S.vor) { S.vor.ui.zoom(1); if (beats[n].needle) S.vor.saying = null; }
      if (flight && chart) chart.live(null);
      flight = null;
      if (!box.isConnected || !chart) return;
      chart.quiet(false); $("h-panel").classList.remove("vorwalk");
      if (S.vor) {
        S.vor.ui.point(""); S.vor.wide = !!q.vor && !o.done; S.vor.mine = false; S.vor.fan = null; lineVor(); tellVor(planeSpot(sc));
        if (keepObs !== true && S.vor.ui.obs() !== obs) S.vor.ui.turn(obs, 500);
      }
      if (o.done) return o.done();
      if (S.paint) chart.over(S.paint);
      if (q.vor) vorView(); else chart.hold(sc, false, q.middle);
      walkButton(q);
    }
    walkStop = stop;
    // Switching to another tab stops the sound: say the line again when you're back.
    walkSeen = function (hidden) { if (!playing) return; if (hidden) quiet(); else beat(); };
    if (S.vor && obs !== sc.inb && beats.some(function (b) { return b.needle; })) S.vor.ui.turn(sc.inb, 600);   // (so the needle's there from the start)
    beat();
    if (q.vor && !o.box) { $("h-panel").classList.add("vorwalk"); underChart($("h-vorset")); }   // the instrument and the words, both on the screen
    else if (S.vor && window.innerWidth < 900 && beats.some(function (b) { return b.needle; })) underChart(box);   // on a phone the instrument is under the words
    else box.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  // The airplane flies in from AWAY miles and is over the fix when you're asked what to do first.
  // long: how many ms it takes. left(f): how much of the way is left, f of the time through.
  function flyIn(long, left) {
    var t0 = performance.now(), n = S.n, me = S, run = me.run = (me.run || 0) + 1;
    left = left || function (f) { return 1 - f * f * (3 - 2 * f); };
    S.near = AWAY;
    (function frame(now) {
      if (S !== me || S.n !== n || !chart || me.run !== run) return;     // moved on (ask() sees to where it is), or it's coming in again
      var f = Math.max(0, Math.min(1, (now - t0) / (long || 2600)));
      S.near = f < 1 ? AWAY * left(f) : 0;
      if (!walkStop) { if (S.paint) chart.over(S.paint); tellVor(planeSpot(S.sc)); }
      if (f < 1) requestAnimationFrame(frame);
    })(t0);
  }

  function ask() {
    var sc = S.sc, q = S.q[S.n], was = S.n ? S.q[S.n - 1] : {};
    function yet(k) { return S.q.some(function (x, n) { return x[k] && n > S.n; }); }   // is that step still to come?
    S.run = (S.run || 0) + 1;                                             // a fly-in still going stops here
    // The airplane is over the fix from the first heading on, and still on its way in before it.
    if (yet("arrive")) S.near = undefined; else if (S.near) S.near = 0;
    if (S.vor) { S.vor.wide = !!q.vor; S.vor.line = guided() && !yet("vor"); }   // (before the picture: it goes by these)
    // In a test your own sections stay up for the first heading too, so the chart stays framed for them.
    function mid(x) { return x.middle || (!guided() && x.arrive); }
    if (q.vor) vorView(); else if (mid(q) || mid(was) || was.vor) chart.hold(sc, false, mid(q));
    chart.touch(null);
    // In a test the picture gives nothing away: just the fix, the radial, your airplane and your own drawing.
    // Once you've drawn on it, your racetrack (from your own answers, right or wrong) stays to the end.
    var yours = !guided() && S.drawn && yourHold(sc);
    if (!q.draw && !q.vor) paint(picture(sc, guided() ? full(q.before) : { sides: q.before.sides, plane: q.before.plane, hold: !!yours, holdSc: yours,
      sectors: mid(q), axis: mid(q) && S.drawn.axis, names: mid(q) && S.drawn.names }));
    var tip = guided() ? '<div class="card htip"><div class="label">How to think about it</div>' + esc(q.tip) +
      (q.rules ? '<div class="label hrules">Rules of thumb</div><ul>' + q.rules.map(function (r) { return "<li>" + esc(r) + "</li>"; }).join("") + "</ul>" : "") + "</div>" : "";
    panel('<div class="progress"><div style="width:' + 100 * S.n / S.q.length + '%"></div></div>' +
      '<div class="seg-head"><h2>' + q.name + '</h2><div class="counter">' +
      (guided() ? '<button class="undo-btn hstepnav" id="h-prev" aria-label="Previous step"' + (S.n ? "" : " disabled") + ">‹</button>" : "") +
      (S.n + 1) + " of " + S.q.length +
      (guided() ? '<button class="undo-btn hstepnav" id="h-fwd" aria-label="Next step"' + (S.answers[S.n] ? "" : " disabled") + ">›</button>" : "") + "</div></div>" +
      (q.vor ? "" : clearanceCard(sc, guided() && window.innerWidth >= 900)) +
      '<p class="hask">' + esc(q.ask) + "</p>" + (q.vor ? "" : tip) +
      (q.draw || q.vor ? '<div id="h-draw"></div>' : q.opts.map(function (o, i) { return '<button class="big-btn step-btn" data-o="' + i + '">' + esc(o.t) + "</button>"; }).join("")) +
      (guided() && q.walk ? '<div id="h-walk"></div>' : "") + (q.vor ? tip + clearanceCard(sc) : "") + '<div id="h-after"></div>' + (q.vor || yet("vor") ? "" : vorSlot()));
    if (guided() && q.walk) walkButton(q);
    if ($("h-prev")) { $("h-prev").onclick = function () { go(-1); }; $("h-fwd").onclick = function () { go(1); }; }
    if (S.vor) {
      S.vor.onTurn = S.vor.saying = null;
      S.vor.ui.point(""); placeVor(); lineVor(); tellVor(planeSpot(sc));
    }
    if (q.arrive && S.near === undefined) flyIn();
    if (q.draw) { drawStep(q); return; }
    if (q.vor) { vorStep(q); return; }
    each("[data-o]", function (b) { b.onclick = function () { answer(+b.dataset.o); }; });
    // The A and B on the chart work like the buttons.
    if (q.before.sides && !S.answers[S.n]) chart.touch({ hit: function (T, p) {
      var near = ["A", "B"].map(function (m) { var c = sideAt(T, sc, m); return { m: m, d: Math.hypot(c.x - p.x, c.y - p.y) }; }).sort(function (a, b) { return a.d - b.d; })[0];
      if (near.d > 36) return false;
      chart.touch(null);
      q.opts.forEach(function (o, i) { if (o.t === "Side " + near.m) answer(i); });
      return true;
    } });
    if (S.answers[S.n]) shown(S.answers[S.n].i);                         // been here: as you answered it
  }
  // Back and forth between the steps (guided). An answered step shows your answer; the drawing step can be redone.
  function go(by) {
    var to = S.n + by;
    if (to < 0 || (by > 0 && !S.answers[S.n])) return;
    endWalk(); banner(""); finger(false); hush();
    if (to >= S.q.length) return fly();
    S.n = to; ask();
  }

  function answer(i) {
    var q = S.q[S.n], o = q.opts[i];
    if (S.answers[S.n]) return;
    endWalk();
    S.answers[S.n] = { ok: !!o.ok, t: o.t, i: i };
    if (o.ok) S.right++;
    if (!guided()) return next();
    shown(i);
  }
  function shown(i) {
    var q = S.q[S.n], o = q.opts[i];
    if ($("h-fwd")) $("h-fwd").disabled = false;
    each("[data-o]", function (b) {
      var x = q.opts[+b.dataset.o];
      b.disabled = true;
      if (x.ok) b.classList.add("right"); else if (+b.dataset.o === i) b.classList.add("wrong"); else b.hidden = true;
    });
    $("h-after").innerHTML = '<div class="card ' + (o.ok ? "hgood" : "hbad") + '"><b>' + (o.ok ? "That's it." : "Not quite.") + "</b> " + esc(q.why) +
      "</div>" + (q.dial ? '<details class="card hclr"><summary>No chart? Use your heading indicator</summary><p>' + esc(q.dial) + "</p>" + dial(S.sc.hdg, S.sc.turns, S.sc.out) + "</details>" : "") +
      '<button class="big-btn primary" id="h-next">' + (S.n + 1 < S.q.length ? "Next" : "Watch it flown") + "</button>";
    paint(picture(S.sc, full(q.after)));
    $("h-next").onclick = next;
    $("h-next").scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  function next() { endWalk(); banner(""); finger(false); S.n++; if (S.n < S.q.length) ask(); else fly(); }

  /* ---------------- watch it, and the result ---------------- */

  // The airplane part way along a flown path (at: seconds into it), with its track behind it from point number first.
  function flownTo(sc, pts, at, first) {
    var i = Math.min(pts.length - 1, Math.floor(at)), a = pts[i], b = pts[i + 1] || a, f = at - i;
    var p = { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, h: M.wrap(a.h + M.norm(b.h - a.h) * f), clock: a.clock, phase: a.phase, eased: a.eased };
    chart.live(function (T) { return cased(T.path(sc, pts.slice(first, i + 1).concat(p)), "hpath") + arrows(T, sc) + (windOn(T, sc) ? windBox(T, sc) : "") + plane(T, sc, p, p.h); });
    if (S.onFly) S.onFly(p);                                              // (the HSI follows along)
    return p;
  }
  function clockText(k) { k = Math.round(k); return Math.floor(k / 60) + ":" + ("0" + k % 60).slice(-2); }
  function caption(sc, p) {
    var f = sc.place.id, e = sc.entry, other = sc.turns === "R" ? "left" : "right", dme = sc.legNm;
    switch (p.phase) {
      case "arrive": return ["Direct to " + f, "Be at holding speed before you get there."];
      case "entry-turn": return ["Crossing " + f, cap(e) + " entry: turn to " + M.pad3(M.firstHeading(e, sc.out, sc.turns)) + (sc.wind ? ", plus wind correction." : ".")];
      case "entry-out": return [cap(e) + " entry, outbound", dme ? "Fly it for the leg length." : "One minute."];
      case "entry-back": return [cap(e) + " entry, turning back", "Turn " + (e === "teardrop" ? tn(sc.turns) : other) + " and join the inbound course, " + M.pad3(sc.inb) + "."];
      case "turn-out": return ["Turning outbound", "Standard rate " + tn(sc.turns) + " turn" + (sc.wind ? ", to " + M.pad3(sc.out - 3 * sc.wca) + " with triple wind correction." : " to " + M.pad3(sc.out) + ".")];
      case "out": return p.eased ? ["Outbound, after a minute", "The turns are made up for, so ease back to " + M.pad3(sc.out - sc.wca) + ", the inbound amount."] :
        ["Outbound", dme ? "Turn inbound at the distance you worked out." : "The clock started abeam " + f + "."];
      case "turn-in": return ["Turning inbound", "Standard rate " + tn(sc.turns) + " turn, and join " + M.pad3(sc.inb) + "."];
      default: return ["Inbound " + M.pad3(sc.inb), dme ? "Track it to " + f + "." : "Time it: the goal is one minute."];
    }
  }

  // What to do with the VOR on this part of the flight, set to the inbound course.
  function vorHint(sc, phase) {
    var st = stationName(sc), over = !sc.vor;
    switch (phase) {
      case "arrive": return over ? "VOR: the flag flips as you cross " + st + "." : "VOR: the needle comes in as you reach " + sc.place.id + ".";
      case "entry-turn": case "entry-out": return "VOR: you're going the opposite way, so the needle reads backwards. Fly your heading.";
      case "entry-back": case "turn-in": return "VOR: watch the needle come back to the middle as you join the line.";
      case "turn-out": return over ? "VOR: the flag says FROM until you're abeam " + st + "." : "VOR: the needle moves off as you leave the line. That's fine.";
      case "out": return over ? "VOR: the flag flipped back to TO abeam " + st + ". That's when the clock starts." : "VOR: outbound it reads backwards. Fly your heading, don't chase it.";
      default: return "VOR: flag " + (sc.near ? "FROM" : "TO") + ", needle in the middle. If it moves off, turn toward it.";
    }
  }

  // The hold as you answered it: your inbound course and turns (null until both are answered).
  function yourHold(sc) {
    var a = {}, o = {}, k;
    S.q.forEach(function (x, n) { if (S.answers[n]) a[x.name] = S.answers[n].t; });
    if (!a["Inbound course"] || !a.Turns) return null;
    for (k in sc) o[k] = sc[k];
    o.inb = +a["Inbound course"]; o.out = M.wrap(o.inb + 180); o.turns = /^Left/.test(a.Turns) ? "L" : "R";
    return o;
  }

  // Your wrong pick drawn on the chart, in red, where it can be drawn (null where it's only words).
  function wrongPick(q, a) {
    var t = a.t, m, sc = S.sc, leg = legOf(sc), draw = null;
    if (q.name === "Inbound course" && /^\d+$/.test(t)) {
      var c = +t; draw = LIT.arrow(spotAt(c + 180, leg + 1.5), FIX, "Yours: " + t);
    } else if (q.name === "Turns") {
      var tu = /^Left/.test(t) ? "L" : "R";
      draw = function (T, sc) { return cased(T.path(sc, M.racetrack(sc, tu)) + "Z", "hlit-line") + tag(T, T.at(sc, plus(onTrack(sc, leg), across(sc), tu === sc.turns ? 1.6 : -1.6)), "Yours: " + t); };
    } else if (q.name === "Entry" && /^(Direct|Teardrop|Parallel)$/.test(t)) {
      draw = LIT.slice(t.toLowerCase());
    } else if (q.name === "First heading" && (m = /Turn (left|right) to heading (\d+)/.exec(t))) {
      // Flown from the fix: the turn that way to that heading, then a minute straight (no wind).
      var dir = m[1] === "left" ? -1 : 1, to = +m[2], h = sc.hdg, p = { x: 0, y: 0 }, pts = [{ x: 0, y: 0 }], step = sc.tas / 3600;
      for (var n = 0; n < 240 && Math.abs(M.norm(to - h)) > 1.5; n++) { h = M.wrap(h + dir * 3); p = { x: p.x + Math.sin(h * Math.PI / 180) * step, y: p.y + Math.cos(h * Math.PI / 180) * step }; pts.push(p); }
      for (n = 0; n < 60; n++) { p = { x: p.x + Math.sin(to * Math.PI / 180) * step, y: p.y + Math.cos(to * Math.PI / 180) * step }; pts.push(p); }
      draw = function (T, sc) {
        var b = T.at(sc, pts[pts.length - 1]), a2 = T.at(sc, pts[pts.length - 4]), an = Math.atan2(b.y - a2.y, b.x - a2.x) * 180 / Math.PI;
        return cased(T.path(sc, pts), "hlit-line") + '<path class="hlit-head" d="M4 0-14-9-10 0-14 9Z" transform="translate(' + b.x.toFixed(1) + " " + b.y.toFixed(1) + ") rotate(" + an.toFixed(1) + ')"/>' + tag(T, byEnd(T, sc, pts, "Yours: " + m[2]), "Yours: " + m[2]);
      };
    }
    else if (q.vor) draw = function (T, sc) { return courseLine(T, sc, a.obs, "", false, "Yours: " + M.pad3(a.obs)); };   // (the line itself is the VOR's)
    return draw && function (T, sc) { return '<g class="hwrong">' + draw(T, sc) + "</g>"; };
  }

  var REVIEW_SAYS = ["Let's go over this one. First, here's what you picked.", "And here's the right answer, and why."];
  // The walk-through for a mistake: what you picked, the step's own walk-through, then the right answer and why.
  // Its last part stays up, and where it helps the airplane flies the answer: from crossing the fix for the first
  // heading, from the first lap for what you do in the hold.
  var FLOWN = { "Set the VOR": "lap", "First heading": "entry", "Leg length": "lap", Timing: "lap", "Wind correction": "lap", "Fixing the time": "lap" };
  function did(q) { return q.did || (q.draw ? "You drew: " : "You picked: "); }
  function review(q, a) {
    var right = q.opts.filter(function (o) { return o.ok; })[0].t, look = q.walk && q.walk[0] ? q.walk[0].look : "hold";
    var mine = wrongPick(q, a), lit = mine ? [mine] : [];
    return [{ t: did(q) + a.t + ".", say: REVIEW_SAYS[0], look: look, lit: lit, show: q.before || { hold: true }, obs: q.vor && { to: a.obs }, mine: q.vor }]
      .concat(q.walk || [])
      .concat(FLOWN[q.name] ? { t: "The right answer: " + (q.brief || right + ". " + q.why), say: REVIEW_SAYS[1], look: "hold", lit: [], show: { hold: true, plane: false }, fly: FLOWN[q.name], obs: q.vor && { to: S.sc.inb } } :
        { t: "The right answer: " + right + ". " + q.why, say: REVIEW_SAYS[1], look: look, lit: lit, show: full(q.after || { hold: true }) });
  }

  function fly() {
    S.over = true;                                                        // the results: answers can show now
    var sc = S.sc, run = M.fly(sc, 2), pts = run.pts, at = 0, first = 0, speed = FAST, playing = true, total = S.q.length;
    var missed = S.q.map(function (q, n) { return { q: q, a: S.answers[n] }; }).filter(function (m) { return !m.a.ok; });
    if (S.vor) { S.vor.wide = false; S.vor.line = true; }
    chart.over(picture(sc, { hold: true, plane: false }));
    panel(vorSlot() + '<div class="card hfly"><div class="label" id="f-title"></div><p id="f-text"></p>' + (S.vor ? '<p class="vor-tip" id="f-vor"></p>' : "") + '<div class="stats">' +
      '<div><b id="f-hdg"></b>heading</div><div><b id="f-clock"></b>clock</div></div>' +
      '<div class="hrow"><button class="undo-btn" id="f-play">Pause</button><button class="undo-btn" id="f-again">Start over</button><button class="undo-btn" id="f-fast">Slower</button></div></div>' +
      '<h2>' + S.right + " of " + total + " right</h2>" +
      '<p class="lead">' + (missed.length ? "Here's what to look at again." : "You worked out the whole hold. Nice.") +
      (!guided() && (function () { var y = yourHold(sc); return y && (y.inb !== sc.inb || y.turns !== sc.turns); })() ?
        " Your racetrack was off: it was drawn from your inbound course and turns, so you split the entry sections around the wrong hold." : "") +
      (S.copied === null ? "" : " You copied " + S.copied + " of " + FIELDS.length + " parts of the clearance.") + "</p>" +
      clearanceCard(sc, false) +
      missed.map(function (m) {
        return '<div class="card miss"><div class="ph">' + m.q.name + (NO_REVIEW.indexOf(m.q.name) < 0 ? '<button class="undo-btn hmiss-go" data-m="' + S.q.indexOf(m.q) + '">▶ Go over it</button>' : "") + '</div><div class="t">' + esc(m.q.opts.filter(function (o) { return o.ok; })[0].t) + '</div><div class="w">' + did(m.q) + esc(m.a.t) + ". " + esc(m.q.why) + "</div></div>";
      }).join("") +
      '<button class="big-btn primary" id="h-new">New hold at ' + sc.place.id + '</button><button class="big-btn secondary" id="h-rand">Random fix</button><button class="big-btn secondary" id="h-home">Pick another fix</button>');

    if (S.vor) {                                                          // set right now, whatever you had it on
      S.vor.onTurn = null; S.vor.saying = function () { return $("f-vor") ? $("f-vor").textContent : ""; };
      S.vor.ui.point(""); S.vor.ui.turn(sc.inb, 0); placeVor(); lineVor();
      underChart($("h-panel"), true);                                     // (it's in the panel only now)
    }

    // Start where you can see the airplane, not off the edge of the chart.
    while (Math.hypot(pts[first].x, pts[first].y) > 2.6) first++;
    at = first;
    function show() {
      var p = flownTo(sc, pts, at, 0), c = caption(sc, p);
      $("f-title").textContent = c[0]; $("f-text").textContent = c[1];
      if (S.vor) $("f-vor").textContent = vorHint(sc, p.phase);
      $("f-hdg").textContent = M.pad3(p.h);
      $("f-clock").textContent = clockText(p.clock);
    }
    function label() { $("f-play").textContent = at >= pts.length - 1 ? "Play again" : playing ? "Pause" : "Play"; }
    // Drawn fresh for every frame of the screen, between the seconds too, so it glides.
    function go() {
      var was = performance.now(), title = $("f-title");
      (function frame(now) {
        if (!title.isConnected) return;                                   // left this screen
        var dt = Math.max(0, Math.min(1, (now - was) / 1000));
        was = now;
        if (playing) {
          at += speed * dt;
          if (at >= pts.length - 1) { at = pts.length - 1; playing = false; label(); }
          show();
        }
        timer = requestAnimationFrame(frame);
      })(was);
    }
    $("f-play").onclick = function () { if (at >= pts.length - 1) { at = first; playing = true; } else playing = !playing; label(); show(); };
    $("f-again").onclick = function () { at = first; playing = true; label(); show(); };
    $("f-fast").onclick = function () { speed = speed === FAST ? 12 : FAST; this.textContent = speed === FAST ? "Slower" : "Faster"; };
    // Going over a mistake: the flight stops, the walk-through plays in that card, then the flight is back.
    each("[data-m]", function (x) {
      x.onclick = function () {
        var n = +x.dataset.m, q = S.q[n], a = S.answers[n], card = x.closest(".miss"), box = card.querySelector(".hmiss-walk");
        if (!box) { box = document.createElement("div"); box.className = "hmiss-walk"; card.appendChild(box); }
        playing = false; label(); chart.live(null);
        // The VOR one: the airplane is back out where you set it, and on a phone the instrument comes along into the card.
        var v = q.vor && S.vor;
        if (v) {
          S.near = undefined; v.show = true; placeVor();
          if (!$("h-vor").hidden && !v.lent) { v.lent = document.createElement("div"); v.lent.className = "vor-lent"; card.insertBefore(v.lent, box); v.lent.appendChild(v.ui.el); }
        }
        walk(q, { box: box, beats: review(q, a), done: function () {
          box.remove(); S.near = 0;
          if (v) { v.show = false; if (v.lent) { v.lent.remove(); v.lent = null; } placeVor(); }
          chart.over(picture(sc, { hold: true, plane: false })); show();
        } });
        if (v && v.lent) underChart(v.lent);
      };
    });
    $("h-new").onclick = function () { start(sc.place.id); };
    $("h-rand").onclick = function () { start(M.pick(ALL)); };
    $("h-home").onclick = home;
    show(); go();
  }

  /* ---------------- try any entry ---------------- */

  // Free play (the user asked for it): put the airplane anywhere round the fix, see the entry and the HSI change as it
  // moves, then watch it fly the entry and join the hold. No wind, and nothing to get wrong.

  // The holds you can pick at a fix: each VOR's radial, on either side of the fix.
  function freeHolds(p) {
    var out = [];
    if (p.isVor) for (var b = 45; b <= 360; b += 45) out.push({ station: p.id, radial: b, dme: 0, near: false });
    p.rad.forEach(function (r) {
      if (r[2] > 50) return;
      out.push({ station: r[0], radial: r[1], dme: Math.round(r[2]), near: false });
      if (r[2] >= 5) out.push({ station: r[0], radial: r[1], dme: Math.round(r[2]), near: true });
    });
    return out;
  }
  function freeHold(p, h, turns) {
    var sc = { place: p, tas: +prefs.tas || 90, callsign: "", airway: null, station: h.station, radial: h.radial, dme: h.dme, near: h.near, vor: !p.isVor, turns: turns, legNm: null, wind: null, wca: 0 };
    sc.out = M.h360(h.near ? h.radial + 180 : h.radial); sc.inb = M.h360(sc.out + 180);
    sc.vorAt = onTrack(sc, h.near ? h.dme : -h.dme); sc.dir = M.compass(sc.out);
    return sc;
  }
  // The other entry you're within 5 degrees of, or "".
  function nearLine(sc) {
    for (var d = -5; d <= 5; d += 5) { var e = M.entryFor(sc.hdg + d, sc.out, sc.turns); if (e !== sc.entry) return e; }
    return "";
  }

  // The HSI: the card turns with your heading, the course needle is set to the inbound course, and its middle
  // slides to show how far off it you are (2 miles is full scale, like GPS en route).
  function hsi(turns, inb) {
    function xy(a, r) { a *= Math.PI / 180; return (r * Math.sin(a)).toFixed(1) + " " + (-r * Math.cos(a)).toFixed(1); }
    var m = turns === "R" ? 1 : -1, s = "", names = "", n;
    function zone(a, b, name) {
      var d = "M0 0", q = xy((a + b) / 2 * m, 46).split(" ");
      for (var i = a; i <= b; i += 5) d += "L" + xy(i * m, 72);
      names += '<text x="' + q[0] + '" y="' + (+q[1] + 4) + '" text-anchor="middle">' + cap(name) + "</text>";
      return '<path d="' + d + 'Z" fill="' + COLORS[name] + '"/>';
    }
    for (n = 0; n < 360; n += 10) {
      s += '<path class="hsi-tick" d="M' + xy(n, 100) + "L" + xy(n, n % 30 ? 94 : 89) + '"/>';
      if (n % 30 === 0) s += '<text class="hsi-num" text-anchor="middle" y="-76" transform="rotate(' + n + ')">' + ({ 0: "N", 90: "E", 180: "S", 270: "W" }[n] || n / 10) + "</text>";
    }
    return '<svg class="hsi" viewBox="-108 -132 216 238" role="img" aria-label="HSI, set to inbound ' + M.pad3(inb) + '"><circle r="104" class="hsi-face"/>' +
      '<g class="hsi-zones" id="i-zones">' + zone(0, 70, "teardrop") + zone(-110, 0, "parallel") + zone(70, 250, "direct") + "</g>" +
      '<g id="i-card">' + s + '<g id="i-crs"><path class="hsi-crs" d="M0-86V-38M0 38V86"/><path class="hsi-head" d="M0-90 8-72H-8Z"/><circle class="hsi-tail" cy="84" r="5"/>' +
      [-36, -18, 18, 36].map(function (x) { return '<circle class="hsi-dot" cx="' + x + '" r="2.6"/>'; }).join("") +
      '<path class="hsi-crs" id="i-dev" d="M0-34V34"/><path class="hsi-to" id="i-to" d="M22-26 30-12H14Z"/></g></g>' +
      '<g class="hsi-names" id="i-names">' + names + '</g><path class="hsi-own" d="M0-14V16M-14-2H14M-6 13H6"/><path class="hsi-nose" d="M0-92 8-107H-8Z"/>' +
      '<rect class="hsi-box" x="-26" y="-131" width="52" height="24" rx="5"/><text class="hsi-hdg" id="i-hdg" text-anchor="middle" y="-113"></text></svg>';
  }
  function setHsi(sc, p, h, zones) {
    var o = sc.out * Math.PI / 180, along = p.x * Math.sin(o) + p.y * Math.cos(o), right = -p.x * Math.cos(o) + p.y * Math.sin(o);
    $("i-card").setAttribute("transform", "rotate(" + (-h).toFixed(2) + ")");
    $("i-crs").setAttribute("transform", "rotate(" + sc.inb + ")");
    // Right of the course: the needle is on your left as you fly it. The small triangle points to the fix.
    $("i-dev").setAttribute("transform", "translate(" + (-18 * Math.max(-2.4, Math.min(2.4, right))).toFixed(2) + " 0)");
    $("i-to").setAttribute("transform", along < 0 ? "scale(1 -1)" : "");
    $("i-hdg").textContent = M.pad3(h);
    $("i-names").style.display = $("i-zones").style.display = zones ? "" : "none";
  }

  function free(id) {
    var p = place(id), holds = freeHolds(p), keepAt = prefs.free || {}, nowHold = 0, sc, pts = null, at = 0, playing = false, speed = FAST, glide = 0, used = false, off = { x: 0, y: 0 }, drawn = "", fade = 1, fading = 0;
    var also = "", phase = "arrive", crossed = false, spot = { b: 0, d: 2.7 };                                          // the airplane: its bearing and miles from the fix
    screen("Entries at " + id, home,
      '<div class="card hfree"><div class="hfree-head"><div class="label" id="e-label"></div><div class="hfree-name" id="e-name" aria-live="polite"></div><div class="hfree-clock" id="e-stats">Clock <b id="e-clock"></b></div></div>' +
      '<p id="e-why"></p><div class="hfree-hsi" id="e-hsi"></div><p class="small" id="e-key"></p></div>' +
      '<div id="e-walk"></div>' +
      '<div class="hfree-go"><button class="big-btn primary" id="e-play"></button><button class="big-btn secondary" id="e-walkgo">Walk me through it</button></div>' +
      '<div class="hrow hfree-row"><button class="undo-btn" id="e-back">Reset</button><button class="undo-btn" id="e-fast">Slower</button><button class="undo-btn" id="e-rand">Random</button></div>' +
      '<h3>The hold</h3><div class="hpickrow"><label for="e-hold">Hold</label><select id="e-hold">' + holds.map(function (h, n) {
        var t = freeHold(p, h, "R");
        return '<option value="' + n + '">' + cap(t.dir) + " on " + esc(where(t)) + "</option>";
      }).join("") + "</select></div>" +
      '<div class="chips"><button class="chip" data-t="R">Right turns</button><button class="chip" data-t="L">Left turns</button></div>' +
      (window.ChairFlyingVor ? '<h3>Instrument</h3><div class="chips"><button class="chip" data-i="0">HSI</button><button class="chip" data-i="1">VOR<span class="sub">Turn the OBS yourself</span></button></div>' : "") +
      '<p class="footer-note">No wind here, one-minute legs. Practice only, not for navigation.</p>');

    function onVor() { return prefs.freeVor === "1" && !!window.ChairFlyingVor; }
    // The instrument in its place. The walk-through always uses the HSI.
    function gauge(vor) {
      var v = S.vor, box = $("e-hsi");
      if (vor) { box.textContent = ""; box.appendChild(v.ui.el); } else box.innerHTML = hsi(sc.turns, sc.inb);
      lineVor();
    }
    function here() { return spotAt(spot.b, spot.d); }
    function flying() { return !!pts; }
    // Which entry it is from here.
    function sort() {
      sc.hdg = M.wrap(spot.b + 180); sc.track = sc.hdg;
      sc.entry = M.entryFor(sc.hdg, sc.out, sc.turns);
    }
    function why() {
      var rel = M.norm(sc.out - sc.hdg), n = Math.round(Math.abs(rel)), f = sc.place.id, first = M.firstHeading(sc.entry, sc.out, sc.turns);
      var turn = M.firstTurn(sc.entry, sc.hdg, first, sc.turns), t = turn ? "turn " + tn(turn) + " to " + M.pad3(first) : "stay on " + M.pad3(first);
      return "Outbound " + M.pad3(sc.out) + " is " + (n < 1 ? "straight ahead" : n > 179 ? "right behind you" : n + "° to your " + (rel > 0 ? "right" : "left")) + ". At " + f + ", " + t +
        { direct: " and you're in the hold.", teardrop: " for one minute, then turn " + tn(sc.turns) + " to the inbound course.", parallel: " for one minute, then turn " + tn(sc.turns === "R" ? "L" : "R") + " to the inbound course." }[sc.entry];
    }
    // The hold, with the sections as strong as fade (1 = all there).
    function sections(T) {
      if (fade >= 1) return picture(sc, { hold: true, sectors: true, mine: true, plane: false })(T);
      return (fade > 0 ? '<g opacity="' + fade.toFixed(2) + '">' + picture(sc, { sectors: true, mine: true, plane: false })(T) + "</g>" : "") + picture(sc, { hold: true, plane: false })(T);
    }
    function fadeTo(to) {
      cancelAnimationFrame(fading);
      var from = fade, t0 = performance.now(), me = S;
      (function step(now) {
        if (S !== me || !chart || walkStop) return;
        fade = from + (to - from) * Math.max(0, Math.min(1, (now - t0) / 500));
        chart.over(fade >= 1 ? function (T) { return sections(T); } : sections);
        if (fade !== to) fading = requestAnimationFrame(step); else if (to === 1) { drawn = ""; if (!flying()) set(); }
      })(t0);
    }
    // Is this spot off the edge of the chart? The airplane has a marker there then, which follows your finger.
    function outside(T, a) { return a.x < 24 || a.y < 24 || a.x > T.w() - 24 || a.y > T.h() - 24; }
    function withPin(T) { var a = T.at(sc, here()); return sections(T) + (outside(T, a) ? pin(T, sc, a) : ""); }
    // Everything for the airplane where you put it.
    function set() {
      sort();
      var q = here(), a = null, out = false;
      S.near = spot.d;
      // The hold and the sections only change with the entry, so while you drag, just the airplane is drawn again.
      chart.live(function (T) {
        a = T.at(sc, q); out = outside(T, a);
        var f = T.at(sc, FIX), s = '<line class="harrive" x1="' + a.x + '" y1="' + a.y + '" x2="' + f.x + '" y2="' + f.y + '"/>';
        if (out) return s;
        return s + '<circle class="hgrab' + (used ? "" : " hsidering") + '" cx="' + a.x + '" cy="' + a.y + '" r="' + (34 * planeSize(T) + 6) + '"/>' + plane(T, sc, q, sc.hdg);
      });
      var key = sc.entry + out;
      if (key !== drawn || out) {
        drawn = key;
        chart.over(withPin);
      }
      headed();
      name(cap(sc.entry) + " entry");
      $("e-why").textContent = why();
      also = nearLine(sc);
      if (also) also = "You're right by the line, so " + also + " works here too.";
      $("e-key").textContent = also || "HSI: the round end of the needle is your outbound course. The color it lands in is your entry.";
      phase = "arrive";
      if (S.vor) tellVor(q); else setHsi(sc, q, sc.hdg, true);
      label();
    }
    function name(t) { var e = $("e-name"); if (e.textContent !== t) e.textContent = t; e.style.setProperty("--entry", COLORS[sc.entry]); }
    function headed() { $("e-label").textContent = "Heading " + M.pad3(sc.hdg) + " to " + sc.place.id; }
    function label() {
      $("e-play").textContent = !flying() ? "▶ Fly it" : at >= pts.length - 1 ? "▶ Fly it again" : playing ? "Pause" : "▶ Carry on";
      $("e-back").disabled = !flying(); $("e-stats").style.visibility = flying() ? "" : "hidden"; $("e-key").style.visibility = flying() && !S.vor ? "hidden" : "";
    }
    function show() {
      var q = flownTo(sc, pts, at, 0), c = caption(sc, q), done = at >= pts.length - 1;
      $("e-label").textContent = done ? "In the hold" : c[0];
      $("e-why").textContent = done ? "Drag the airplane to try another way in." : q.phase === "arrive" ? "Fly straight to the fix." : c[1];
      $("e-clock").textContent = clockText(q.clock);
      if (!crossed && q.phase !== "arrive") { crossed = true; fadeTo(0); }   // past the fix: the sections have done their job
    }
    function toStart() { pts = null; playing = false; cancelAnimationFrame(fading); fade = 1; drawn = ""; set(); }
    function play() {
      endWalk(); cancelAnimationFrame(glide); banner(""); used = true;
      if (flying() && at < pts.length - 1) { playing = !playing; label(); return; }
      toStart();
      pts = M.fly(sc, 2, { from: spot.d }).pts; at = 0; playing = true; crossed = false;
      show(); label();
    }
    function run() {
      var was = performance.now(), mark = $("e-name");
      (function frame(now) {
        if (!mark.isConnected) return;                                    // left this screen
        var dt = Math.max(0, Math.min(1, (now - was) / 1000)); was = now;
        if (playing) {
          at = Math.min(pts.length - 1, at + speed * dt);
          if (at >= pts.length - 1) { playing = false; label(); }
          show();
        }
        timer = requestAnimationFrame(frame);
      })(was);
    }
    // Round the fix to a new spot, gliding there.
    function glideTo(b, d) {
      endWalk(); cancelAnimationFrame(glide); banner(""); used = true;
      if (flying()) toStart();
      var b0 = spot.b, d0 = spot.d, turn = M.norm(b - b0), t0 = performance.now(), mark = $("e-name");
      if (document.hidden) { spot = { b: M.wrap(b), d: d }; set(); return; }
      (function step(now) {
        if (!mark.isConnected) return;
        var f = Math.max(0, Math.min(1, (now - t0) / 700)), e = f * f * (3 - 2 * f);
        spot = { b: M.wrap(b0 + turn * e), d: d0 + (d - d0) * e }; set();
        if (f < 1) glide = requestAnimationFrame(step);
      })(t0);
    }
    // A spot on the screen to bearing and miles from the fix.
    function toSpot(T, q) {
      var f = T.at(sc, FIX), e = T.at(sc, { x: 1, y: 0 }), n = T.at(sc, { x: 0, y: 1 }), k = Math.pow(e.x - f.x, 2) + Math.pow(e.y - f.y, 2);
      var x = ((q.x - f.x) * (e.x - f.x) + (q.y - f.y) * (e.y - f.y)) / k, y = ((q.x - f.x) * (n.x - f.x) + (q.y - f.y) * (n.y - f.y)) / k, d = Math.hypot(x, y);
      return { b: d < 0.05 ? spot.b : bearingOf({ x: x, y: y }), d: Math.max(1, Math.min(10, d)) };
    }
    function planeNow(T) { return T.at(sc, flying() ? pts[Math.min(pts.length - 1, Math.floor(at))] : here()); }
    // The whole entry from where the airplane is, a part at a time: what you look at, how you pick it, then it's flown.
    function walkBeats() {
      var f = sc.place.id, rel = M.norm(sc.out - sc.hdg), n = Math.round(Math.abs(rel)), side = rel > 0 ? "right" : "left", R = sc.turns === "R", also = nearLine(sc);
      var first = M.firstHeading(sc.entry, sc.out, sc.turns), t = M.firstTurn(sc.entry, sc.hdg, first, sc.turns), go = t ? "turn " + tn(t) + " to " + M.pad3(first) : "stay on " + M.pad3(first);
      var where = n < 1 ? "straight ahead" : n > 179 ? "right behind you" : n + "° to your " + side, on = { hold: true, plane: false }, all = { hold: true, sectors: true, plane: false };
      function you(T) {                                                   // the airplane, right where you left it
        var a = T.at(sc, here()), f = T.at(sc, FIX);
        return '<line class="harrive" x1="' + a.x + '" y1="' + a.y + '" x2="' + f.x + '" y2="' + f.y + '"/>' + plane(T, sc, here(), sc.hdg);
      }
      function say(t, lit, show, hsi) { return { t: t, look: "hold", lit: lit.concat(you), show: show || on, hsi: hsi }; }
      function flown(t, phases, secs) { return { t: t, look: "hold", lit: [], show: { hold: true, plane: false }, fly: phases, secs: secs }; }
      return [
        say("You're on heading " + M.pad3(sc.hdg) + ", going straight to " + f + ".", [function (T) { var a = T.at(sc, here()); return '<circle class="hlit-ring" cx="' + a.x + '" cy="' + a.y + '" r="' + (34 * planeSize(T) + 8) + '"/>'; }]),
        say("The hold is " + sc.dir + " of " + f + ". The inbound leg always ends at the fix, so inbound is " + M.pad3(sc.inb) + ".", [LIT.arrow(onTrack(sc, legOf(sc)), FIX, "Inbound " + M.pad3(sc.inb))]),
        say("Outbound is the opposite way, " + M.pad3(sc.out) + ". That's the number that picks your entry.", [LIT.arrow(function (s) { return outbound(s)[0]; }, function (s) { return outbound(s)[1]; }, "Outbound " + M.pad3(sc.out))]),
        say("Find " + M.pad3(sc.out) + " on your HSI. It's the round end of the needle, " + where + ".", [], on, "tail"),
        say("For " + tn(sc.turns) + " turns: up to 70° to your " + (R ? "right" : "left") + " is teardrop, up to 110° to your " + (R ? "left" : "right") + " is parallel, and the rest is direct.", [], all, "zones"),
        say("Yours is " + where + ", so it's " + (sc.entry === "direct" ? "a direct" : "a " + sc.entry) + " entry." + (also ? " You're right by the line, so " + also + " works too." : ""), [], { hold: true, sectors: true, mine: true, plane: false }, "zones")
      ].concat({
        direct: [
          flown("Cross " + f + " and " + go + ". That turn takes you onto the outbound leg.", ["turn-out"]),
          flown("Start the clock abeam the fix, and fly outbound for one minute.", ["out"]),
          flown("Then turn " + tn(sc.turns) + " to the inbound course, " + M.pad3(sc.inb) + ".", ["turn-in"])
        ],
        teardrop: [
          say("Take your inbound course and flip it around: " + M.pad3(sc.out) + ". That's only your starting point.", [LIT.teardrop("start")]),
          say("Then go 30° off it, toward the holding side: " + M.pad3(first) + ".", [LIT.teardrop("swing")]),
          flown("Cross " + f + ", " + go + ", and fly it for one minute.", ["entry-turn", "entry-out"], 4),
          flown("Then turn " + tn(sc.turns) + " to the inbound course, " + M.pad3(sc.inb) + ".", ["entry-back"])
        ],
        parallel: [
          flown("Cross " + f + ", " + go + ", and fly it for one minute. You're going alongside the inbound course.", ["entry-turn", "entry-out"], 4),
          flown("Then turn " + tn(R ? "L" : "R") + ", toward the holding side, and join the inbound course, " + M.pad3(sc.inb) + ".", ["entry-back"])
        ]
      }[sc.entry], flown("Follow the inbound course to " + f + ", and you're in the hold.", ["in"]));
    }
    function walking() {
      cancelAnimationFrame(glide); banner(""); used = true; toStart();
      var vor = S.vor; S.vor = null; gauge();
      chart.live(null);
      $("h-panel").classList.add("walking");
      walk({ name: "Entry", middle: true }, {
        box: $("e-walk"), beats: walkBeats(), mute: true,
        onBeat: function (b) {
          each(".hsi", function (e) { e.classList.toggle("tail", b.hsi === "tail"); });
          if (!b.fly) { setHsi(sc, here(), sc.hdg, b.hsi === "zones"); headed(); }
        },
        done: function () {
          $("e-walk").innerHTML = ""; $("h-panel").classList.remove("walking");
          each(".hsi", function (e) { e.classList.remove("tail"); });
          if (vor) { S.vor = vor; gauge(true); }
          toStart();
        }
      });
      // On a phone: the HSI and the words both on screen, right under the chart.
      underChart(app.querySelector(".hfree"));
    }
    function build(turns) {
      endWalk();
      var fresh = !sc;
      sc = freeHold(p, holds[nowHold], turns); S = { sc: sc, n: 0, q: [], answers: [], over: true };
      if (onVor()) {
        S.vor = makeVor(sc, sc.inb); S.vor.line = true; S.vor.words = $("e-key");
        S.vor.saying = function (r) { return flying() ? vorHint(sc, phase) : (also ? also + " " : "") + vorWords(sc, M.h360(S.vor.ui.course()), r); };
      }
      S.onFly = function (q) { phase = q.phase; if (walkStop) $("e-label").textContent = caption(sc, q)[0]; if (S.vor) tellVor(q); else setHsi(sc, q, q.h, q.phase === "arrive"); };
      gauge(!!S.vor);
      each("[data-i]", function (b) { b.setAttribute("aria-pressed", (b.dataset.i === "1") === !!S.vor); });
      each("[data-t]", function (b) { b.setAttribute("aria-pressed", b.dataset.t === turns); });
      prefs.free = { place: id, hold: nowHold, turns: turns }; keep();
      pts = null; playing = false; drawn = "";
      if (fresh) { chart.fade(true); chart.pick(id); sharpen(p.at); chart.hold(sc, true, true); }
      set();
      if (!fresh) { fade = 0; fadeTo(1); }
    }

    if (keepAt.place === id && holds[keepAt.hold]) nowHold = keepAt.hold;
    $("e-hold").value = nowHold;
    spot.b = M.wrap(freeHold(p, holds[nowHold], "R").inb + 140);
    build(keepAt.turns === "L" ? "L" : "R");
    chart.touch({
      grab: function (T, q) {
        var a = planeNow(T), hit = Math.hypot(a.x - q.x, a.y - q.y) < 44;
        off = { x: a.x - q.x, y: a.y - q.y };
        return hit;
      },
      drag: function (T, q) {
        cancelAnimationFrame(glide);
        if (!used) { used = true; banner(""); }
        if (flying() || fade < 1) toStart();
        spot = toSpot(T, { x: q.x + off.x, y: q.y + off.y }); set();
      },
      tap: function (T, q) {                                              // or tap where you want it
        var a = planeNow(T);
        if (playing || Math.hypot(a.x - q.x, a.y - q.y) < 44) return;
        var to = toSpot(T, q); glideTo(to.b, to.d);
      }
    });
    banner("Drag the airplane around " + id);
    $("e-play").onclick = play;
    $("e-walkgo").onclick = walking;
    $("e-back").onclick = toStart;
    $("e-fast").onclick = function () { speed = speed === FAST ? 12 : FAST; this.textContent = speed === FAST ? "Slower" : "Faster"; };
    $("e-rand").onclick = function () { glideTo(spot.b + 40 + Math.random() * 280, 2.7); };
    $("e-hold").onchange = function () { nowHold = +this.value; build(sc.turns); };
    each("[data-t]", function (b) { b.onclick = function () { build(b.dataset.t); }; });
    each("[data-i]", function (b) { b.onclick = function () { prefs.freeVor = b.dataset.i; keep(); build(sc.turns); }; });
    run();
  }

  window.ChairFlyingHolding = {
    open: function (back) { goHome = back; findClips(); home(); },
    _test: { wayIn: wayIn, voice: VOICE, reviewSays: REVIEW_SAYS, walkFor: walkFor, walkPicture: walkPicture, lookAt: lookAt, review: review, sayable: sayable, make: M.make, place: place, all: ALL, questions: questions, slices: slices, rightAxis: rightAxis, freeHolds: freeHolds, freeHold: freeHold, clearance: clearance, spoken: spoken, files: filesFor, teach: teachFile, picture: picture, chart: function () { return chart; }, state: function () { return S; } }   // for testing only
  };
})();
