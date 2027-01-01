/* The sky behind the menu pages: stars or clouds, the airways round McKinney (sky-data.js), the land, and a tiny airplane that
   crosses now and then. How it looks: sky.css. Just for looks: nothing else in the app needs it, and it never takes a click. */
(function () {
  "use strict";
  if (!window.SKY_CHART) return;
  var D = window.SKY_CHART, W, H, el = document.createElement("div"); el.className = "sky"; el.setAttribute("aria-hidden", "true"); document.body.prepend(el);
  function rnd(s) { return function () { s = (s * 16807) % 2147483647; return s / 2147483647; }; }
  function draw() {
    W = innerWidth; H = innerHeight; var ph = W < 700, k = ph ? 8.5 : 12.5, cx = ph ? W * .62 : W * .8, cy = ph ? H * .5 : H * .47, r, i, s = "";
    function X(p) { return (cx + p[0] * k).toFixed(1); } function Y(p) { return (cy + p[1] * k).toFixed(1); }
    D.seg.forEach(function (g) {
      var x1 = +X(g.p), y1 = +Y(g.p), x2 = +X(g.q), y2 = +Y(g.q), L = Math.hypot(x2 - x1, y2 - y1), mx = (x1 + x2) / 2, my = (y1 + y2) / 2, n = g.n[0], w = n.length * 7 + 8;
      s += '<path d="M' + x1 + " " + y1 + "L" + x2 + " " + y2 + '" stroke="currentColor" stroke-width="1.3"/>';
      if (L > 110) { var a = Math.atan2(y2 - y1, x2 - x1) * 57.3; if (a > 90) a -= 180; if (a < -90) a += 180; s += '<g transform="translate(' + mx + " " + my + ") rotate(" + a.toFixed(1) + ')"><rect x="' + -w / 2 + '" y="-8" width="' + w + '" height="16" fill="currentColor" opacity=".28"/><text text-anchor="middle" y="4" font-size="11" font-weight="700" fill="currentColor">' + n + "</text></g>"; }
    });
    Object.keys(D.pts).forEach(function (n) {
      var p = D.pts[n], x = +X(p), y = +Y(p); if (x < -150 || x > W + 150 || y < -150 || y > H + 150) return;
      if (p[2] === "v") {
        var R = 52, t = ""; for (i = 0; i < 72; i++) { var a = (i * 5 + 6) * Math.PI / 180, q = R - (i % 6 ? 4 : 9); t += "M" + (x + R * Math.sin(a)).toFixed(1) + " " + (y - R * Math.cos(a)).toFixed(1) + "L" + (x + q * Math.sin(a)).toFixed(1) + " " + (y - q * Math.cos(a)).toFixed(1); }
        s += '<circle cx="' + x + '" cy="' + y + '" r="' + R + '" fill="none" stroke="currentColor"/><path d="' + t + '" stroke="currentColor"/><path d="M' + (x - 7) + " " + y + "l3.5 -6h7l3.5 6l-3.5 6h-7z" + '" fill="none" stroke="currentColor" stroke-width="1.8"/><text x="' + (x + 12) + '" y="' + (y + 20) + '" font-size="13" font-weight="700" fill="currentColor">' + n + "</text>";
      } else s += '<path d="M' + x + " " + (y - 5.5) + "l5 9h-10z" + '" fill="currentColor"/><text x="' + (x + 9) + '" y="' + (y - 5) + '" font-size="11" letter-spacing=".5" fill="currentColor">' + n + "</text>";
    });
    s += '<g transform="translate(' + cx + " " + cy + ')"><circle r="8" fill="none" stroke="currentColor" stroke-width="2"/><path d="M0 -12V12" stroke="currentColor" stroke-width="2.4"/><text x="14" y="5" font-size="13" font-weight="700" fill="currentColor">KTKI</text></g>';
    // stars
    dots = []; r = rnd(77); var N = Math.round(W * H / 7200); for (i = 0; i < N; i++) { var xx = r() * W, yy = Math.pow(r(), 1.5) * H * .74, b = r(), warm = r() > .8; if (Math.abs(xx - W / 2) < 290) { if (!ph || b < .6) continue; b *= .5; }
      dots.push({ x: xx, y: yy, r: .45 + b * b * b, c: warm ? "#ffe9cf" : "#dbe9ff", a: (.25 + b * .6) * (1 - yy / H), d: .32 + .25 * yy / H }); }   // (d: how much it twinkles; more, low in the sky)
    // the land: flat north Texas, trees, the tower and the field's lights
    function trees(base, amp, seed) { var q = rnd(seed), d = "M0 " + H, x, o = [], n; for (n = 0; n < 5; n++) o.push([.006 * Math.pow(2.3, n) * (.8 + q() * .5), q() * 7, amp / Math.pow(1.75, n)]); for (x = 0; x <= W + 4; x += 2) { var y = base; o.forEach(function (a) { y -= Math.sin(x * a[0] + a[1]) * a[2] * .6; }); y -= q() * 1.6; d += "L" + x + " " + y.toFixed(1); } return d + "L" + (W + 4) + " " + H + "z"; }
    var g0 = H - (ph ? 20 : 26), tx = ph ? W * .86 : W * .885, l = "", q = rnd(9);
    var land = '<path class="back" d="' + trees(g0 - 9, 9, 5) + '" fill="currentColor"/><path d="' + trees(g0 + 5, 5, 23) + '" fill="currentColor"/>' +
      '<g transform="translate(' + tx + " " + (g0 + 8) + ')" fill="currentColor"><path d="M-4 0L-3 -36H3L4 0z"/><path d="M-8 -36L-10 -46H10L8 -36z"/><rect x="-7.5" y="-49" width="15" height="3"/><path d="M0 -49v-9" stroke="currentColor" stroke-width="1.2"/></g>';
    for (i = 0; i < (ph ? 9 : 24); i++) dots.push({ x: q() * W, y: g0 + 4 + q() * 12, r: 1.1, c: q() > .75 ? "#dfeaff" : "#ffc27a", a: (.45 + q() * .45) * (ph ? .5 : 1), d: .3, sway: .25 });
    dots.forEach(function (o) { o.f = .5 + Math.random() * 1.1; o.g = o.f * 2.3 + Math.random(); o.p = Math.random() * 7; o.q = Math.random() * 7; });
    l += '<rect class="win" x="' + (tx - 7.5) + '" y="' + (g0 - 36.5) + '" width="15" height="5" fill="#ffcf8a" opacity=".75"/><circle cx="' + tx + '" cy="' + (g0 - 50) + '" r="1.8" fill="#ff5a4a"/>';
    function svg(c, b) { return '<svg class="' + c + '" fill="none" preserveAspectRatio="xMidYMax slice" font-family="Inter,Segoe UI,Arial,sans-serif" viewBox="0 0 ' + W + " " + H + '">' + b + "</svg>"; }
    el.innerHTML = '<div class="sun"></div><div class="glow"></div>' + '<div class="clouds"></div>' + svg("chart", s) + svg("land", land) + '<canvas class="stars"></canvas><div class="beacon" style="left:' + tx.toFixed(1) + 'px;bottom:' + (H - g0 + 44) + 'px"><b class="w"></b><b class="g"></b><i class="w"></i><i class="g"></i></div><div class="plane"></div>' + svg("lamp", l);
  }
  // The stars and the lights on the ground: each one gets a little brighter and dimmer at its own slow pace, as through real air.
  // Drawn some 14 times a second, only the dots themselves, and only while you can see them.
  var dots = [], cv, tick = 0;
  function canvas() { var k = Math.min(window.devicePixelRatio || 1, 2), c = el.querySelector(".stars"); c.width = Math.round(W * k); c.height = Math.round(H * k); cv = c.getContext("2d"); if (cv) cv.scale(k, k); twinkle(); }
  function twinkle() {
    if (!cv) return; var t = performance.now() / 1180;      // (by the clock: unseen, they carry on)
    dots.forEach(function (o) { cv.clearRect(o.x - 4, o.y - 4, 8, 8); });
    dots.forEach(function (o) {
      var w = (Math.sin(t * o.f + o.p) + .6 * Math.sin(t * o.g + o.q)) / 1.6;      // -1 to 1
      cv.globalAlpha = Math.max(0, Math.min(1, o.a * (1 + o.d * w))); cv.fillStyle = o.c; cv.beginPath();
      cv.arc(o.x + (o.sway ? o.sway * Math.sin(t * o.g * .6 + o.q) : 0), o.y, o.r * (1 + o.d * .2 * w), 0, 7); cv.fill();
    });
  }
  function seen() { return !document.hidden && !still.matches && !el.classList.contains("quiet") && document.documentElement.classList.contains("dark") && !document.body.classList.contains("flying"); }
  function beat() { tick = 0; if (!seen()) return; twinkle(); wake(); }
  function wake() { if (!tick && seen()) tick = setTimeout(function () { requestAnimationFrame(beat); }, 70); }

  // The airplane, a high-wing trainer seen from the side. A crossing takes over a minute, with a longer wait in between.
  var AIR = '<svg viewBox="-42 -16 74 30" fill="none"><path fill="currentColor" d="M26 0c-2-3.4-8-5-13-5.400L6-9H-3l-4 4C-16-4-25-2.600-31-2l-4-9h-4l1 10 3 2.200C-20 3.400-4 5 8 5c9 0 17-1.600 18-5z"/><path fill="currentColor" d="M-7-10.500h20v2.200H-7z"/><path d="M2 4l-3 6M6 4l3 6M20 3v6" stroke="currentColor" stroke-width="1.3"/><circle cx="-1" cy="11" r="2.200" fill="currentColor"/><circle cx="9" cy="11" r="2.200" fill="currentColor"/><circle cx="20" cy="10" r="1.900" fill="currentColor"/>' +
      '<g class="nav"><circle cx="3" cy="-10" r="7" fill="SIDE" opacity=".28"/><circle cx="3" cy="-10" r="2.4" fill="SIDE"/><g class="flash"><circle cx="3" cy="-10" r="9" fill="#fff" opacity=".3"/><circle cx="3" cy="-10" r="2.6" fill="#fff"/></g></g></svg>', still = matchMedia("(prefers-reduced-motion: reduce)"), run = null, next = 0;
  function spot() { return W < 700 ? H * (.85 + Math.random() * .03) : H * (.13 + Math.random() * .4); }   // (on a phone: under the words, over the trees)
  function fly(again) {
    clearTimeout(next); if (run) run.cancel(); run = null;
    var p = el.querySelector(".plane"), y = spot(), left = Math.random() < .5, turn = left ? " scaleX(-1)" : ""; p.innerHTML = AIR.replace(/SIDE/g, left ? "#ff5a4c" : "#3ddc84");   // (you see its right side, green, when it goes right; its left side, red, when it goes left)
   
    function at(x, yy) { return "translate(" + x.toFixed(1) + "px," + yy.toFixed(1) + "px)" + turn; }
    if (still.matches || !p.animate) { p.style.transform = at(W < 700 ? W * .3 : W * .1, W < 700 ? H * .86 : H * .3); return; }
    p.style.transform = at(-80, y);
    next = setTimeout(function () {
      var a = at(-60, y), b = at(W + 60, y - H * .03);
      run = p.animate({ transform: left ? [b, a] : [a, b] }, { duration: Math.max(45, W / 16) * 1000 });
      run.onfinish = function () { run = null; fly(true); }; quiet();
    }, again ? 60000 + Math.random() * 60000 : 3000);
  }
  // Everything stops while you copy a clearance, and in Holding Practice, where you're working something out.
  function quiet() {
    var q = document.body.classList.contains("holding") || !!document.querySelector("#app .if-clr"); el.classList.toggle("quiet", q);
    if (run && run.playState !== "finished") { if (q) run.pause(); else if (run.playState === "paused") run.play(); }
    wake();
  }
  function all() { draw(); canvas(); fly(); wake(); }
  all(); new MutationObserver(quiet).observe(document.getElementById("app"), { childList: true });
  var eye = new MutationObserver(function () { if (seen()) twinkle(); wake(); }); [document.documentElement, document.body].forEach(function (n) { eye.observe(n, { attributes: true, attributeFilter: ["class"] }); }); document.addEventListener("visibilitychange", wake);
  if (still.addEventListener) still.addEventListener("change", function () { fly(); wake(); });
  var late = 0; addEventListener("resize", function () { clearTimeout(late); late = setTimeout(function () { if (innerWidth !== W || Math.abs(innerHeight - H) > 130) all(); }, 200); });   // (not each time a phone's address bar slides away)
})();
