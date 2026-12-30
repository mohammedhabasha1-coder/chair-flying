/*
  The free camera: move round the airplane, through the cabin and over the airport as you like. The walk-around
  (scene.js) and the cockpit (cockpit.js) share it. Here are its button and its controls: W A S D with E and Q, the
  arrow keys and the mouse on a computer; a thumb pad, two lift buttons and your fingers on a phone. And the moving itself:
  step() moves a pose { eye: [ahead, up, right] in feet from the airplane's middle, yaw, pit }, in the airplane's own axes.
  Whoever shows the picture keeps the pose, and decides when it takes the camera back.
  glide() is for the moves the steps make: a whole move worked out ahead, at an even pace.
*/
(function () {
  "use strict";
  var ALL = [], down = {}, fast = false, touch = false;
  try { touch = matchMedia("(pointer: coarse)").matches; } catch (e) { /* then the first touch tells */ }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  // What each key does: which way (0 right, 1 up, 2 ahead, 3 turn right, 4 look up) and + or -. By where the key is, so
  // it's the same place on every keyboard
  var KEYS = { KeyD: [0, 1], KeyA: [0, -1], KeyE: [1, 1], KeyQ: [1, -1], PageUp: [1, 1], PageDown: [1, -1], KeyW: [2, 1], KeyS: [2, -1],
               ArrowRight: [3, 1], ArrowLeft: [3, -1], ArrowUp: [4, 1], ArrowDown: [4, -1] };

  // How far a place is from the airplane, in feet, roughly: boxes round its cabin and nose, its tail, its wings, its
  // tailplane and its wheels (back, front, bottom, top, half its width). Near it you move slowly, far away quickly
  var BOXES = [[-3.5, 7.2, -2, 2, 1.9], [-14, -3.5, -0.8, 3.6, 0.7], [-1.5, 2.6, 1.9, 2.7, 17.3], [-14, -11.5, 3.2, 3.8, 3.7], [-0.9, 5.9, -3.75, -1.9, 3.3]];
  function gap(e) {
    return Math.min.apply(null, BOXES.map(function (b) {
      return Math.hypot(Math.max(b[0] - e[0], 0, e[0] - b[1]), Math.max(b[2] - e[1], 0, e[1] - b[3]), Math.max(0, Math.abs(e[2]) - b[4]));
    }));
  }

  function now() { return ALL.filter(function (F) { return F.on; })[0]; }
  window.addEventListener("keydown", function (e) {
    var F = now(), t = e.target || {}, k = KEYS[e.code]; fast = e.shiftKey;
    if (!F || !k || e.altKey || e.ctrlKey || e.metaKey) return;
    if (/^(TEXTAREA|SELECT)$/.test(t.tagName) || (t.tagName === "INPUT" && (t.type !== "range" || !/^Key/.test(e.code)))) return;      // (the arrow keys move a slider)
    e.preventDefault();
    if (!e.repeat) { down[e.code] = 1; F.moved(); }
  });
  window.addEventListener("keyup", function (e) { fast = e.shiftKey; delete down[e.code]; });
  function letGo() { down = {}; fast = false; }
  window.addEventListener("blur", letGo);
  document.addEventListener("visibilitychange", function () { if (document.hidden) letGo(); });
  // (a button clicked with the mouse doesn't keep the keyboard: Space would press it again while you fly)
  window.addEventListener("click", function (e) { var b = now() && e.detail && e.target.closest && e.target.closest("button"); if (b) b.blur(); });
  window.addEventListener("pointerdown", function (e) { if (e.pointerType === "touch" && !touch) { touch = true; ALL.forEach(function (F) { F.dress(); }); } }, true);

  // host: the box the picture is in (the pad goes in there; the button is F.btn, put it where you like). turned(on): the
  // button was pressed. moved(): something is pressed, so the picture has to be drawn again. other(eye): how far the nearest
  // other thing is (a hangar, a parked airplane), in feet
  function make(o) {
    var V = [0, 0, 0, 0, 0], go = [0, 0, 0], id = null, helpT = 0, lifts = [0, 0], F = { on: false, pad: [0, 0], lift: 0, moved: o.moved };
    var btn = F.btn = document.createElement("button"), box = document.createElement("div");
    btn.type = "button"; btn.className = "free-btn"; btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h10a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2zM17.5 10.7l4.5-3v8.6l-4.5-3z"/></svg>Free<span> camera</span>'; btn.setAttribute("aria-label", "Free camera"); btn.setAttribute("aria-pressed", "false");
    box.className = "free-ctl"; box.hidden = true;
    box.innerHTML = '<div class="free-pad" aria-hidden="true"><i></i></div><div class="free-lift"><button type="button" aria-label="Up">\u25b2</button><button type="button" aria-label="Down">\u25bc</button></div><div class="free-help" role="status"></div>';
    o.host.appendChild(box);
    var pad = box.firstChild, knob = pad.firstChild, help = box.lastChild;

    /* the thumb pad and the lift buttons */
    function push(e) {
      var r = pad.getBoundingClientRect(), R = r.width / 2, x = (e.clientX - r.left - R) / (R * 0.75), y = (r.top + R - e.clientY) / (R * 0.75), l = Math.hypot(x, y), m = Math.min(1, l);
      if (l > 1) { x /= l; y /= l; }
      knob.style.transform = "translate(" + (x * R * 0.56).toFixed(1) + "px," + (-y * R * 0.56).toFixed(1) + "px)";
      var c = m < 0.12 ? 0 : Math.pow((m - 0.12) / 0.88, 1.4) / m;                  // (still in its middle, and gentle close to it)
      F.pad = [x * c, y * c]; o.moved();
    }
    function home() { id = null; F.pad = [0, 0]; knob.style.transform = ""; }
    pad.addEventListener("pointerdown", function (e) { e.preventDefault(); if (id !== null) return; id = e.pointerId; try { pad.setPointerCapture(id); } catch (x) { /* fine without it */ } push(e); });
    pad.addEventListener("pointermove", function (e) { if (e.pointerId === id) push(e); });
    ["pointerup", "pointercancel", "lostpointercapture"].forEach(function (n) { pad.addEventListener(n, function (e) { if (e.pointerId === id) home(); }); });
    [].forEach.call(box.querySelectorAll(".free-lift button"), function (b, n) {
      function set(v) { lifts[n] = v; F.lift = lifts[0] - lifts[1]; }
      b.addEventListener("pointerdown", function (e) { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (x) { /* fine without it */ } set(1); o.moved(); });
      ["pointerup", "pointercancel", "lostpointercapture"].forEach(function (k) { b.addEventListener(k, function () { set(0); }); });
    });
    box.addEventListener("contextmenu", function (e) { e.preventDefault(); });      // (a long press on the pad isn't a right click)

    /* on and off */
    F.dress = function () {
      o.host.classList.toggle("free-on", F.on); o.host.classList.toggle("free-touch", F.on && touch);
      help.textContent = touch ? "Pad: move \u00b7 drag: look around \u00b7 pinch: closer or further" : "W A S D: move \u00b7 E and Q: up and down \u00b7 drag: look around \u00b7 Shift: faster";
    };
    F.set = function (on) {
      on = !!on; if (on === F.on) return;
      F.on = on; box.hidden = !on; btn.classList.toggle("on", on); btn.setAttribute("aria-pressed", String(on));
      F.rest(); F.dress(); clearTimeout(helpT); help.classList.toggle("on", on);
      if (on) helpT = setTimeout(function () { help.classList.remove("on"); }, 9000);
      o.turned(on);
    };
    btn.addEventListener("click", function () { F.set(!F.on); btn.blur(); });
    // The view takes the camera itself (the next step): what's held down now counts again once it's let go and pressed anew
    F.rest = function () { Object.keys(down).forEach(function (k) { down[k] = 2; }); home(); lifts = [0, 0]; F.lift = 0; V = [0, 0, 0, 0, 0]; go = [0, 0, 0]; };
    F.gone = function () { F.on = false; clearTimeout(helpT); box.remove(); btn.remove(); o.host.classList.remove("free-on", "free-touch"); ALL = ALL.filter(function (k) { return k !== F; }); };

    /* the moving */
    function want() {
      var w = [F.pad[0], F.lift, F.pad[1], 0, 0], k, l;
      for (k in down) if (down[k] === 1) w[KEYS[k][0]] += KEYS[k][1];
      l = Math.hypot(w[0], w[1], w[2]); if (l > 1) { w[0] /= l; w[1] /= l; w[2] /= l; }
      return w;
    }
    // Slide it so many feet in a direction (the wheel, a pinch, two fingers), quickly but not in one jump
    function slide(d, ft) { for (var i = 0; i < 3; i++) go[i] += d[i] * ft; }
    F.go = function (d, ft) { slide(d, ft); o.moved(); };
    function other(e) { return o.other ? o.other(e) : 1e9; }
    function reach(p) { return clamp(Math.min(gap(p.eye), other(p.eye) + 5) + 1.5, 1.5, 80); }                   // (further at a time when you're far away)
    // The way to what's under the pointer: v is how far it is from the picture's middle, right and up, as tangents
    function toward(p, v) {
      var c = Math.cos(p.yaw), n = Math.sin(p.yaw), C = Math.cos(p.pit), S = Math.sin(p.pit), d = [c * C - n * v[0] - c * S * v[1], S + C * v[1], n * C + c * v[0] - n * S * v[1]], l = Math.hypot(d[0], d[1], d[2]);
      return d.map(function (q) { return q / l; });
    }
    // A drag looks round: the picture stays under your finger (k: how much of a turn one pixel is)
    F.drag = function (p, dx, dy, k) { p.yaw -= dx * k; p.pit = clamp(p.pit + dy * k, -1.45, 1.45); };
    // Two fingers: f times as far apart takes you that much nearer to what's between them, and moving both moves you sideways and up or down
    F.pinch = function (p, f, dx, dy, k, v) { var L = reach(p); slide(toward(p, v), Math.log(f) * L * 1.3); slide([-Math.sin(p.yaw), 0, Math.cos(p.yaw)], -dx * k * L); slide([0, 1, 0], dy * k * L); };
    F.wheel = function (p, e, v) { slide(toward(p, v), -clamp((e.deltaY || (e.shiftKey && e.deltaX) || 0) * (e.deltaMode ? 33 : 1), -300, 300) * 0.002 * reach(p) * (e.shiftKey ? 3 : 1)); };      // (with Shift held some browsers call the wheel sideways)
    // One moment of it: moves the pose p (low: how far down it may go). True while there's more to come
    F.step = function (p, dt, low) {
      var w = F.on ? want() : [0, 0, 0, 0, 0], s = Math.min(150, 1.4 + 0.7 * gap(p.eye), 8 + 0.7 * other(p.eye)) * (fast ? 3 : 1), k = 1 - Math.exp(-dt / 0.12), e = p.eye, more = false, i, g, r;
      for (i = 0; i < 5; i++) { V[i] += (w[i] * (i < 3 ? s : i === 3 ? 1.5 : 1) - V[i]) * k; if (!w[i] && Math.abs(V[i]) < 0.004) V[i] = 0; if (V[i] || w[i]) more = true; }
      var c = Math.cos(p.yaw), n = Math.sin(p.yaw), C = Math.cos(p.pit), S = Math.sin(p.pit), m = [c * C * V[2] - n * V[0], S * V[2] + V[1], n * C * V[2] + c * V[0]];
      k = 1 - Math.exp(-dt / 0.09);
      for (i = 0; i < 3; i++) { g = Math.abs(go[i]) < 0.002 ? go[i] : go[i] * k; go[i] -= g; e[i] += m[i] * dt + g; if (go[i]) more = true; }
      p.yaw += V[3] * dt; p.pit = clamp(p.pit + V[4] * dt, -1.45, 1.45);
      e[1] = clamp(e[1], low, 1500); r = Math.hypot(e[0], e[2]); if (r > 5000) { e[0] *= 5000 / r; e[2] *= 5000 / r; }      // (not into the ground, and not out of the picture)
      return more;
    };
    ALL.push(F); F.dress();
    return F;
  }

  /* the steps' own moves */
  // P: a move's places in order, close together, each [ahead, up, right, yaw, pit, half the picture's height as a tangent, how far away what you look at is].
  // How far the picture itself moves from one to the next, in picture heights: a few points at that distance, before and after
  function shift(A, B) {
    var a = axes(A), b = axes(B), o = 0, i, n;
    for (n = 0; n < 5; n++) {
      var x = [0, 0.8, -0.8, 0.8, -0.8][n], y = [0, 0.55, 0.55, -0.55, -0.55][n], d = [0, 0, 0], z = 0, r = 0, u = 0;
      for (i = 0; i < 3; i++) { d[i] = A[i] + A[6] * (a.f[i] + (a.r[i] * x + a.u[i] * y) * A[5]) - B[i]; z += d[i] * b.f[i]; r += d[i] * b.r[i]; u += d[i] * b.u[i]; }
      z = Math.max(z, 0.2 * A[6]); o += Math.min(2, Math.hypot(r / z / B[5] - x, u / z / B[5] - y));
    }
    return o / 10;
  }
  function axes(q) { var c = Math.cos(q[4]), s = Math.sin(q[4]), k = Math.cos(q[3]), n = Math.sin(q[3]); return { f: [k * c, s, n * c], r: [-n, 0, k], u: [-k * s, c, -n * s] }; }
  function smoother(t) { return t * t * t * (t * (6 * t - 15) + 10); }
  // The move along P: { T: how many seconds it takes, S: how far the picture moves, at(t): the place after t seconds }. It sets off gently, the picture
  // goes by at an even pace however near the part or far the way, and it lands more gently still. pace: 1, or less for a quicker one
  function glide(P, pace, soft) {
    var n = P.length, S = [0], i, k, T;
    // (round a corner on the way, not up to it and off again)
    for (k = 0; k < soft; k++) P = P.map(function (q, j) { return j && j < n - 1 ? q.map(function (v, m) { return (P[j - 1][m] + 2 * v + P[j + 1][m]) / 4; }) : q; });
    for (i = 1; i < n; i++) S.push(S[i - 1] + shift(P[i - 1], P[i]));
    T = S[n - 1] < 0.0005 ? 0 : clamp(0.8 + 1.5 * Math.pow(S[n - 1], 0.6), 0.9, 6) * (pace || 1);
    return { T: T, S: S[n - 1], P: P, done: function (t) { return t >= T ? 1 : smoother(Math.pow(t / T, 0.87)); }, at: function (t) {
      if (t >= T) return P[n - 1].slice();
      var s = S[n - 1] * smoother(Math.pow(Math.max(0, t) / T, 0.87)), a = 0, b = n - 1, m;
      while (b - a > 1) { m = a + b >> 1; if (S[m] <= s) a = m; else b = m; }
      m = S[b] > S[a] ? (s - S[a]) / (S[b] - S[a]) : 1; return P[a].map(function (v, j) { return v + (P[b][j] - v) * m; });
    } };
  }
  function turn(a, b) { a = b - a; return Math.atan2(Math.sin(a), Math.cos(a)); }      // (the short way round)
  // The places on the way from A to Z for a camera that goes through the points E (from A's to Z's) and may back off from what it looks at on the way:
  // zoom out, go over, zoom in. Looks: from one point to the other, or by simply turning; whichever moves the picture least, as long as ok(place, how far along) likes where it takes you
  function route(E, A, Z, ok, pace) {
    var n = E.length - 1, best = null, a = axes(A).f, z = axes(Z).f, side = 0, i;
    for (i = 0; i < 3; i++) { a[i] = A[i] + A[6] * a[i]; z[i] = Z[i] + Z[6] * z[i]; side += (z[i] - a[i]) * (z[i] - a[i]); }
    side = Math.min(8, Math.sqrt(side));
    [0, 1].forEach(function (turning) {
      [0, 0.2, 0.4, 0.7].forEach(function (back) {
        var P = [], was = A[3], dy = turn(A[3], Z[3]), o = back * side, j, u, e, q, d, l, m;
        for (j = 0; j <= n; j++) {
          u = j / n; e = E[j];
          if (turning) q = [e[0], e[1], e[2], A[3] + dy * u, A[4] + (Z[4] - A[4]) * u, 0, A[6] + (Z[6] - A[6]) * u];
          else {
            d = [0, 1, 2].map(function (k) { return a[k] + (z[k] - a[k]) * u - e[k]; }); l = Math.hypot(d[0], d[1], d[2]); if (l < 0.15) return;      // (right past your own nose)
            was += turn(was, Math.atan2(d[2], d[0])); q = [e[0], e[1], e[2], was, Math.asin(d[1] / l), 0, l];
          }
          q[5] = A[5] * Math.pow(Z[5] / A[5], u);
          if (o && j && j < n) { m = Math.sin(Math.PI * u); m *= m * o; d = axes(q).f; for (l = 0; l < 3; l++) q[l] -= d[l] * m; q[6] += m; if (!ok(q, u)) return; }
          P.push(q);
        }
        var G = glide(P, pace, E.corner ? 7 : 2); G.back = back; G.turning = turning;
        if (!best || G.S < best.S * (turning && !best.turning ? 0.75 : 0.93)) best = G;
      });
    });
    return best;
  }
  window.ChairFlyingFree = { make: make, gap: gap, route: route };
})();
