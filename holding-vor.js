/*
  HOLDING PRACTICE — the VOR indicator: needle (CDI), course knob (OBS) and TO/FROM flag.
  Only the instrument: how it looks, and turning its course by finger, mouse, wheel or keyboard.
  It knows nothing about holds. holding.js works out what it shows (HoldingMath.vor) and tells it:

    var v = ChairFlyingVor({ id: "BYP", name: "Bonham", freq: "114.6", obs: 360, onTurn: function (course, byHand) {} });
    box.appendChild(v.el);                       // the instrument
    panel.appendChild(v.keys());                 // buttons for it: -10 +10, -1 +1, flip, and hear its Morse code
    v.set({ dev: 3, flag: "TO", dme: 17 });      // dev: degrees, plus = needle to the right. flag "" = OFF
    v.turn(11, 800);                             // turns itself to 011 in 0.8 seconds

  Full scale is 10 degrees each way and each dot is 2, like the real thing: the edge of the middle circle is the first dot.
*/
(function () {
  "use strict";

  var DIAL = { x: 130, y: 174 }, KNOB = { x: 32, y: 268 };    // their middles, in the drawing (260 x 300)
  var UNIT = 5.6;                                             // the needle: drawing units a degree
  var PEG = 10.5;                                             // degrees where the needle stops
  var GEAR = 5;                                               // how much faster the knob turns than the dial
  var MORSE = { A: ".-", B: "-...", C: "-.-.", D: "-..", E: ".", F: "..-.", G: "--.", H: "....", I: "..", J: ".---", K: "-.-", L: ".-..", M: "--",
    N: "-.", O: "---", P: ".--.", Q: "--.-", R: ".-.", S: "...", T: "-", U: "..-", V: "...-", W: ".--", X: "-..-", Y: "-.--", Z: "--.." };
  var made = 0, audio = null;

  function wrap(d) { return ((d % 360) + 360) % 360; }
  function norm(d) { d = wrap(d); return d > 180 ? d - 360 : d; }
  function whole(d) { return Math.round(wrap(d)) % 360 || 360; }
  function pad3(d) { return ("00" + whole(d)).slice(-3); }

  // The station's own letters in Morse code, as small dots and dashes.
  function morse(id, x, y) {
    var s = "";
    id.split("").forEach(function (c) {
      (MORSE[c] || "").split("").forEach(function (m) { var w = m === "-" ? 6 : 2; s += '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="2" rx="1"/>'; x += w + 2; });
      x += 3.5;
    });
    return '<g class="vor-morse">' + s + "</g>";
  }

  function art(o, u) {
    var big = "", small = "", nums = "", dots = "", n;
    function xy(d, r) { d *= Math.PI / 180; return (r * Math.sin(d)).toFixed(2) + " " + (-r * Math.cos(d)).toFixed(2); }
    function url(k) { return "url(#vor-" + k + u + ")"; }
    for (n = 0; n < 360; n += 5) {
      if (n % 10) small += "M" + xy(n, 103) + "L" + xy(n, 98); else big += "M" + xy(n, 103) + "L" + xy(n, n % 30 ? 95 : 92);
      if (n % 30 === 0) nums += '<text y="-76" transform="rotate(' + n + ')">' + ({ 0: "N", 90: "E", 180: "S", 270: "W" }[n] || n / 10) + "</text>";
    }
    [2, 3, 4, 5].forEach(function (d) { dots += '<circle cx="' + d * 2 * UNIT + '" r="2.5"/><circle cx="' + -d * 2 * UNIT + '" r="2.5"/>'; });
    var ridges = "";
    for (n = 0; n < 360; n += 15) ridges += "M" + xy(n, 24) + "L" + xy(n, 20.5);
    return '<svg class="vor-svg" viewBox="0 0 260 300" role="slider" tabindex="0" aria-label="VOR, ' + o.name + '. Course knob (OBS)" aria-valuemin="1" aria-valuemax="360">' +
      "<defs>" +
      '<linearGradient id="vor-case' + u + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4b555f"/><stop offset=".45" stop-color="#2a3138"/><stop offset="1" stop-color="#171c21"/></linearGradient>' +
      '<radialGradient id="vor-face' + u + '" cx=".5" cy=".42" r=".62"><stop offset="0" stop-color="#1d2730"/><stop offset="1" stop-color="#090d11"/></radialGradient>' +
      '<radialGradient id="vor-knob' + u + '" cx=".36" cy=".3" r=".85"><stop offset="0" stop-color="#7c8894"/><stop offset=".5" stop-color="#3b444d"/><stop offset="1" stop-color="#14181d"/></radialGradient>' +
      '<radialGradient id="vor-glass' + u + '" cx=".3" cy=".16" r=".6"><stop offset="0" stop-color="#fff" stop-opacity=".2"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>' +
      '<clipPath id="vor-in' + u + '"><circle r="69"/></clipPath></defs>' +
      // The radio: what's tuned, its Morse code, and the distance.
      '<rect class="vor-radio" x="4.5" y="1.5" width="251" height="34" rx="9"/><text class="vor-lcd" x="16" y="19.5">' + o.id + '</text><text class="vor-lcd" x="55" y="19.5">' + o.freq + "</text>" + morse(o.id, 17, 26) +
      '<text class="vor-lcds" x="170" y="22">DME</text><text class="vor-lcd vor-dme" x="221" y="22.5" text-anchor="end"></text><text class="vor-lcds" x="246" y="22">NM</text>' +
      '<rect class="vor-case" x="4" y="40" width="252" height="256" rx="28" fill="' + url("case") + '"/>' +
      [[25, 60], [235, 60], [235, 276]].map(function (p) { return '<g class="vor-screw" transform="translate(' + p + ')"><circle r="6"/><path d="M-3.6-2.4 3.6 2.4"/></g>'; }).join("") +
      '<g transform="translate(' + DIAL.x + " " + DIAL.y + ')">' +
      '<circle class="vor-rim" r="106.5"/><g class="vor-card"><path class="vor-t10" d="' + big + '"/><path class="vor-t5" d="' + small + '"/><g class="vor-nums">' + nums + "</g></g>" +
      '<circle class="vor-face" r="70" fill="' + url("face") + '"/>' +
      '<g class="vor-dots"><circle r="' + 2 * UNIT + '"/>' + dots + "</g>" +
      '<g class="vor-flag" data-f="TO" transform="translate(0 -51.5)"><rect x="-23" y="-9" width="46" height="18" rx="4.5"/><path d="M-17 4.4-11.5-4.6-6 4.4Z"/><text x="7" y="5">TO</text></g>' +
      '<g class="vor-flag" data-f="FROM" transform="translate(0 51.5)"><rect x="-33" y="-9" width="66" height="18" rx="4.5"/><path d="M-27-4.4H-16L-21.5 4.6Z"/><text x="8" y="5">FROM</text></g>' +
      '<g clip-path="' + url("in") + '"><g class="vor-needle"><path class="vor-glow" d="M0-37V37"/><path class="vor-bar" d="M0-39V39"/></g></g>' +
      '<g class="vor-off"><rect x="-19" y="-37" width="38" height="17" rx="3.5"/><text y="-24">OFF</text></g>' +
      '<circle r="69" fill="' + url("glass") + '"/>' +
      '<path class="vor-tail" d="M0 91 6 104H-6Z"/><path class="vor-index" d="M0-89 8.5-107H-8.5Z"/>' +
      '<rect class="vor-box" x="-27" y="-130" width="54" height="24" rx="5"/><text class="vor-obs" y="-112"></text></g>' +
      '<g transform="translate(' + KNOB.x + " " + KNOB.y + ')"><circle class="vor-hint" r="29"/><circle class="vor-well" r="26.5"/><circle r="24.5" fill="' + url("knob") + '"/><g class="vor-grip"><path class="vor-ridge" d="' + ridges + '"/><path class="vor-mark" d="M0-22.5V-16"/></g><circle class="vor-cap" r="14.5"/><text class="vor-name" y="3.6">OBS</text></g>' +
      '<g class="vor-zoom" transform="translate(215 276)"><rect x="-33" y="-11" width="66" height="22" rx="7"/><text y="4.6"></text></g></svg>';
  }

  window.ChairFlyingVor = function (o) {
    var el = document.createElement("div");
    el.className = "vor";
    el.innerHTML = art(o, ++made);
    function part(c) { return el.querySelector(c); }
    var svg = part("svg"), card = part(".vor-card"), grip = part(".vor-grip"), needle = part(".vor-needle"), box = part(".vor-obs"), dme = part(".vor-dme");

    // course: what's on the dial now, not wrapped to 360, so the knob never jumps. goal: the whole degree it's going to.
    var course = o.obs || 360, goal = course, turning = null, reading = { dev: 0, flag: "", dme: null }, dev = 0, frame = 0, was = 0, saidObs = "", saidAll = "";
    // How far its window is zoomed in, now and in the end. 1: as the real one shows it.
    var mag = 1, magTo = 1, dots = el.querySelectorAll(".vor-dots circle");

    function peg(d) { return Math.max(-PEG, Math.min(PEG, d)); }
    function put(e, name, v) { if (e.getAttribute(name) !== v) e.setAttribute(name, v); }
    function drawDial() {
      put(card, "transform", "rotate(" + (-wrap(course)).toFixed(2) + ")");
      put(grip, "transform", "rotate(" + wrap(course * GEAR).toFixed(1) + ")");
      var t = pad3(course);
      if (t !== saidObs) { saidObs = box.textContent = t; say(); }
    }
    function drawNeedle() { put(needle, "transform", "translate(" + Math.max(-PEG * UNIT, Math.min(PEG * UNIT, dev * UNIT * mag)).toFixed(2) + " 0)"); }
    // Zoomed in: the dots move apart as much as the needle does, so it still points at the right one.
    function drawDots() {
      Array.prototype.forEach.call(dots, function (c, i) {
        if (!i) return put(c, "r", (2 * UNIT * mag).toFixed(2));
        var x = 2 * UNIT * mag * (2 + Math.floor((i - 1) / 2));
        put(c, "cx", (i % 2 ? x : -x).toFixed(2)); put(c, "visibility", x > 62 ? "hidden" : "visible");
      });
    }
    function say() {                                                      // for a screen reader
      var n = Math.round(Math.abs(reading.dev)), t = pad3(course) + ", flag " + (reading.flag || "off") + ", needle " + (n < 1 ? "centered" : (n >= 10 ? "full " : n + " degrees ") + (reading.dev > 0 ? "right" : "left"));
      if (t === saidAll) return;
      saidAll = t; svg.setAttribute("aria-valuenow", whole(course)); svg.setAttribute("aria-valuetext", t);
    }
    function tell(byHand) { if (o.onTurn) o.onTurn(course, !!byHand); }

    // One loop for everything that moves by itself: turning to a course, and the needle, which follows a touch late like a real one.
    function wake() { if (!frame) { was = performance.now(); frame = requestAnimationFrame(tick); } }
    function tick(now) {
      var dt = Math.max(0, Math.min(0.1, (now - was) / 1000)), to; was = now;
      if (turning) {
        var f = Math.max(0, Math.min(1, (now - turning.t0) / turning.ms));
        course = f < 1 ? turning.from + (turning.to - turning.from) * f * f * (3 - 2 * f) : turning.to;
        if (f >= 1) turning = null;
        drawDial(); tell();
      }
      to = peg(reading.dev);
      dev = Math.abs(to - dev) < 0.02 ? to : dev + (to - dev) * (1 - Math.exp(-dt / 0.09));
      if (mag !== magTo) { mag = Math.abs(magTo - mag) < 0.01 ? magTo : mag + (magTo - mag) * (1 - Math.exp(-dt / 0.16)); drawDots(); }
      drawNeedle();
      frame = turning || dev !== to || mag !== magTo ? requestAnimationFrame(tick) : 0;
    }
    function go(to, ms) {                                                 // to: not wrapped
      goal = to;
      if (!ms || document.hidden) { turning = null; course = to; drawDial(); tell(); return; }
      turning = { from: course, to: to, t0: performance.now(), ms: ms }; wake();
    }

    /* ---------- turning it by hand ---------- */

    var grab = null;
    function at(e) { var r = svg.getBoundingClientRect(), k = 260 / (r.width || 260); return { x: (e.clientX - r.left) * k, y: (e.clientY - r.top) * k }; }
    function gap(p, c) { return Math.hypot(p.x - c.x, p.y - c.y); }
    svg.addEventListener("pointerdown", function (e) {
      if (e.button || grab) return;
      var p = at(e), knob = gap(p, KNOB) <= 34;
      if (!knob && gap(p, DIAL) > 114) return;
      e.preventDefault();                                                 // (no text selected, no page scrolled)
      svg.focus({ preventScroll: true });
      turning = null; goal = course;
      // Round the knob turns it. From its middle there's no round to go, so there right or up turns it instead.
      grab = { id: e.pointerId, c: knob ? KNOB : DIAL, knob: knob, line: knob && gap(p, KNOB) < 9, p: p };
      el.classList.add("held");
      try { svg.setPointerCapture(e.pointerId); } catch (x) {}
    });
    svg.addEventListener("pointermove", function (e) {
      if (!grab || e.pointerId !== grab.id) return;
      var p = at(e), a = { x: grab.p.x - grab.c.x, y: grab.p.y - grab.c.y }, b = { x: p.x - grab.c.x, y: p.y - grab.c.y }, by;
      if (grab.line) by = ((p.x - grab.p.x) - (p.y - grab.p.y)) * 2.5;
      else by = Math.atan2(a.x * b.y - a.y * b.x, a.x * b.x + a.y * b.y) * 180 / Math.PI * Math.min(1, Math.hypot(b.x, b.y) / 14);   // (calm close to the middle)
      grab.p = p;
      if (!by) return;
      // The knob clockwise: higher numbers. The dial itself goes with the finger, so clockwise brings the lower ones up.
      goal = course = course + (grab.knob ? by / GEAR : -by);
      drawDial(); tell(true);
    });
    function drop(e) {
      if (!grab || e.pointerId !== grab.id) return;
      grab = null; el.classList.remove("held");
      go(Math.round(course), 90);                                         // onto a whole degree
    }
    svg.addEventListener("pointerup", drop);
    svg.addEventListener("pointercancel", drop);
    function step(by, ms) { go(Math.round(goal) + by, ms || 130); tell(true); }
    svg.addEventListener("keydown", function (e) {
      var by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 }[e.key];
      if (by) { e.preventDefault(); step(by, 90); }
    });
    // The wheel: a slow click is 1 degree, quick ones 5. A trackpad sends many small moves instead: 1 degree for every 12.
    var rolled = 0, rolledAt = 0;
    svg.addEventListener("wheel", function (e) {
      e.preventDefault(); e.stopPropagation();
      var d = -(e.deltaMode ? e.deltaY * 40 : e.deltaY), now = performance.now();
      if (Math.abs(d) >= 50) { step((d > 0 ? 1 : -1) * (now - rolledAt < 90 ? 5 : 1), 80); rolledAt = now; return; }
      rolled += d;
      var n = rolled > 0 ? Math.floor(rolled / 12) : Math.ceil(rolled / 12);
      if (n) { rolled -= n * 12; step(n, 60); }
    }, { passive: false });

    // The station's Morse code out loud, lighting up on the radio as it goes. It's how you check you're tuned to the right one.
    var sent = [];
    function silence() { sent.forEach(function (t) { clearTimeout(t.timer); if (t.osc) try { t.osc.stop(); } catch (e) {} }); sent = []; Array.prototype.forEach.call(el.querySelectorAll(".vor-morse .on"), function (m) { m.classList.remove("on"); }); }
    function ident() {
      var Audio = window.AudioContext || window.webkitAudioContext, marks = part(".vor-morse").children, n = 0, at = 0.06, DOT = 0.13;
      silence();
      if (!Audio) return;
      audio = audio || new Audio();
      if (audio.resume) audio.resume();
      o.id.split("").forEach(function (c) {
        MORSE[c].split("").forEach(function (m) {
          var mark = marks[n++], long = m === "-" ? 3 * DOT : DOT, t = audio.currentTime + at, osc = audio.createOscillator(), g = audio.createGain();
          osc.frequency.value = 1020;                                     // the tone a VOR sends
          g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.11, t + 0.006);
          g.gain.setValueAtTime(0.11, t + long); g.gain.linearRampToValueAtTime(0, t + long + 0.006);
          osc.connect(g); g.connect(audio.destination); osc.start(t); osc.stop(t + long + 0.02);
          sent.push({ osc: osc, timer: setTimeout(function () { if (el.isConnected) mark.classList.add("on"); else silence(); }, at * 1000) }, { timer: setTimeout(function () { mark.classList.remove("on"); }, (at + long) * 1000) });
          at += long + DOT;
        });
        at += 2 * DOT;
      });
    }

    drawDial(); drawNeedle();
    return {
      el: el,
      course: function () { return wrap(course); },                       // now, maybe between two degrees
      obs: function () { return whole(goal); },                           // the one it's set to, or going to
      set: function (r) {
        reading = r;
        put(el, "data-flag", r.flag || "OFF");
        var t = r.dme === null || r.dme === undefined ? "--.-" : r.dme.toFixed(1);
        if (dme.textContent !== t) dme.textContent = t;
        if (document.hidden) { dev = peg(r.dev); drawNeedle(); } else if (peg(r.dev) !== dev) wake();
        say();
      },
      // The short way round, over ms (0 = at once). by: this many degrees from here instead, the long way too.
      turn: function (to, ms) { go(Math.round(course + norm(to - course)), ms); },
      by: function (d, ms) { go(Math.round(goal) + d, ms); },
      // Zoom in on the needle, k times, with a label that says so. 1: back to normal.
      zoom: function (k) {
        if (k === magTo) return;
        magTo = k; el.classList.toggle("zoomed", k > 1);
        if (k > 1) part(".vor-zoom text").textContent = "ZOOM " + k + "×";
        if (document.hidden) { mag = k; drawDots(); drawNeedle(); } else wake();
      },
      // Light up a part of it: "knob", "needle", "flag" or "".
      point: function (k) { el.dataset.point = k || ""; },
      // Buttons for it. Hold one down and it keeps going.
      keys: function () {
        var d = document.createElement("div");
        function b(by, t, say) { return '<button type="button" class="undo-btn" data-by="' + by + '" aria-label="' + say + '">' + t + "</button>"; }
        d.className = "vor-keys"; d.setAttribute("role", "group"); d.setAttribute("aria-label", "Turn the OBS");
        d.innerHTML = '<div class="label">Turn the OBS</div>' + b(-10, "−10°", "OBS 10 degrees less") + b(10, "+10°", "OBS 10 degrees more") + b(-1, "−1°", "OBS 1 degree less") + b(1, "+1°", "OBS 1 degree more") +
          '<button type="button" class="undo-btn vor-wide" data-by="180">Flip 180°<span>TO ↔ FROM</span></button><button type="button" class="undo-btn vor-wide" data-ident>Hear ' + o.id + "<span>its Morse code</span></button>";
        d.querySelector("[data-ident]").onclick = ident;
        Array.prototype.forEach.call(d.querySelectorAll("[data-by]"), function (x) {
          var by = +x.dataset.by, again = 0;
          function stop() { clearTimeout(again); again = 0; }
          function press() { step(by, by === 180 ? 800 : 130); }
          x.addEventListener("pointerdown", function (e) {
            if (e.button) return;
            press(); stop();
            if (by !== 180) again = setTimeout(function more() { if (!x.isConnected) return; press(); again = setTimeout(more, Math.abs(by) === 1 ? 70 : 180); }, 420);
          });
          ["pointerup", "pointerleave", "pointercancel", "blur"].forEach(function (k) { x.addEventListener(k, stop); });
          x.addEventListener("click", function (e) { if (!e.detail) press(); });   // (the keyboard: a finger or mouse was handled above)
          x.addEventListener("contextmenu", function (e) { e.preventDefault(); });
        });
        return d;
      }
    };
  };
})();
