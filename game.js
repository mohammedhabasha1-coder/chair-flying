/*
  CHAIR FLYING — game code.
  You should not need to edit this file. Airplanes and
  scenarios live in data.js.
*/
(function () {
  "use strict";

  var DATA = window.CHAIR_FLYING_DATA;
  // The "Surprise problem" toggle is turned off for now: hidden from the briefing screen, and no
  // problems happen. Set this to true to bring it back.
  var SURPRISE_ALLOWED = false;
  // The airport map (the 3D view) is always on for now: its toggle is hidden. Set this to false to
  // let it be turned off again.
  var MAP_ALWAYS_ON = true;
  // Show the turned-off toggles anyway, greyed out (instead of hiding them)?
  var SHOW_LOCKED_TOGGLES = false;
  // The airport map at the top of the screen (scene.js). Does nothing if it's missing.
  var noop = function () {};
  var Scene = window.ChairFlyingScene ||
    { start: noop, go: noop, back: noop, place: noop, runwayTraffic: noop, hide: noop, height: function () { return 0; } };
  // Engine sound and spoken radio calls (sound.js). Does nothing if it's missing.
  var Sound = window.ChairFlyingSound ||
    { unlock: noop, setEnabled: noop, flying: noop, sayFromText: noop, hush: noop };
  var app = document.getElementById("app");
  var sheetRoot = document.getElementById("sheet-root");

  // Everything about the flight in progress.
  var S = {};
  // Choices on the briefing screen (kept between flights).
  var prefs = loadPrefs();

  /* ---------------- helpers ---------------- */

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  // Fill in {callsign}, {runway}, {dir} ... (plain text).
  function expand(text) {
    var v = S.vars || {};
    return String(text || "").replace(/\{(\w+)\}/g, function (m, key) {
      return key in v ? v[key] : m;
    });
  }

  // Fill in the words, then make it safe for HTML.
  function fill(text) { return esc(expand(text)); }

  function shuffle(list) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  function buzz() { if (navigator.vibrate) navigator.vibrate(40); }

  function loadPrefs() {
    try { return JSON.parse(localStorage.getItem("chairFlyingPrefs")) || {}; } catch (e) { return {}; }
  }
  function savePrefs() {
    try { localStorage.setItem("chairFlyingPrefs", JSON.stringify(prefs)); } catch (e) {}
  }

  var lastScreen = "";
  function render(html) {
    closeSheet();
    if (!S.flying) { Scene.hide(); Sound.flying(false); }
    app.innerHTML = html;
    window.scrollTo(0, 0);
    app.scrollTop = 0;                             // (in a flight the steps scroll in their own panel)
    // Buttons fade in one after another; a new screen (new heading) eases in as a whole.
    app.querySelectorAll(".big-btn, .chip, .toggle").forEach(function (b, n) {
      b.style.animationDelay = Math.min(n * 45, 360) + "ms";
    });
    var screen = (app.querySelector("h1, h2") || {}).textContent || "";
    app.classList.remove("enter");
    if (screen !== lastScreen) { void app.offsetWidth; app.classList.add("enter"); }
    lastScreen = screen;
    pinBar();
  }

  // The flight's top bar (Quit, Map, Sound) stays on screen when you scroll: it sticks just
  // under the 3D view (which sticks to the top), or to the top itself when the map is off.
  function pinBar() {
    var h = Scene.height ? Scene.height() : 0;
    document.documentElement.style.setProperty("--scene-h", h ? h + "px" : "env(safe-area-inset-top, 0px)");
  }
  window.addEventListener("resize", pinBar);

  // A soft ripple on any button, from where it was tapped.
  document.addEventListener("pointerdown", function (e) {
    var b = e.target.closest && e.target.closest(".big-btn, .chip, .toggle, .undo-btn, .icon-btn");
    if (!b || b.disabled) return;
    var r = b.getBoundingClientRect(), size = Math.max(r.width, r.height) * 2.2, dot = document.createElement("span");
    dot.className = "ripple";
    dot.style.width = dot.style.height = size + "px";
    dot.style.left = (e.clientX - r.left - size / 2) + "px";
    dot.style.top = (e.clientY - r.top - size / 2) + "px";
    b.appendChild(dot);
    setTimeout(function () { if (dot.parentNode) dot.parentNode.removeChild(dot); }, 650);
  });

  function on(selector, handler) {
    app.querySelectorAll(selector).forEach(function (el) {
      el.addEventListener("click", function () { handler(el); });
    });
  }

  /* ---------------- bottom sheet ---------------- */

  function openSheet(html, onDone) {
    sheetRoot.innerHTML =
      '<div class="backdrop"></div>' +
      '<div class="sheet" role="dialog" aria-modal="true">' + html +
      '<button class="big-btn primary" id="sheet-ok">Got it</button></div>';
    var btn = document.getElementById("sheet-ok");
    btn.focus();
    btn.addEventListener("click", function () {
      if (btn.disabled) return;
      btn.disabled = true;
      sheetRoot.classList.add("closing");                      // slide away, then carry on
      setTimeout(function () { closeSheet(); onDone(); }, 180);
    });
  }

  function closeSheet() { sheetRoot.classList.remove("closing"); sheetRoot.innerHTML = ""; }

  /* ---------------- screen 1: pick aircraft type ---------------- */

  function showHome() {
    S.flying = false;
    var types = Object.keys(DATA.airplaneTypes).map(function (id) {
      var n = DATA.airplanes.filter(function (p) { return p.type === id; }).length;
      return '<button class="big-btn" data-type="' + esc(id) + '">' + esc(DATA.airplaneTypes[id].name) +
        '<span class="sub">' + n + (n === 1 ? " airplane" : " airplanes") + '</span></button>';
    }).join("");

    render(
      '<h1>Chair Flying</h1>' +
      '<p class="lead">Practice your flows on the ground. Put each phase of flight in the right order.</p>' +
      '<h3>1. Pick your aircraft type</h3>' + types +
      (window.ChairFlyingHolding ? '<h3>Instrument practice</h3><button class="big-btn" id="holding">Holding Practice' +
        '<span class="sub">Copy a holding clearance near McKinney and work it out step by step</span></button>' : '') +
      (window.ChairFlyingIFR ? '<button class="big-btn" id="ifr">Garmin and IFR practice' +
        '<span class="sub">Play with the screens, copy clearances, read approach plates, fly an approach</span></button>' : '') +
      (window.ChairFlyingLook ? '<h3>Sky</h3><div class="chips look" role="group" aria-label="Dark or light">' + [["auto", "Same as device"], ["light", "Light"], ["dark", "Dark"]].map(function (l) {
        return '<button class="chip" data-look="' + l[0] + '" aria-pressed="' + (l[0] === window.ChairFlyingLook.get()) + '">' + l[1] + '</button>';
      }).join("") + '</div>' : '') +
      '<p class="footer-note">Practice only. Always fly by your POH, checklists and instructor.<br>Airport map data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a></p>'
    );
    on("[data-type]", function (el) {
      S.type = el.dataset.type;
      showPlanes();
    });
    on("[data-look]", function (el) {
      window.ChairFlyingLook.set(el.dataset.look);
      app.querySelectorAll("[data-look]").forEach(function (b) { b.setAttribute("aria-pressed", b === el); });
    });
    var hold = document.getElementById("holding");
    if (hold) hold.onclick = function () { window.ChairFlyingHolding.open(showHome); };
    var ifr = document.getElementById("ifr");
    if (ifr) ifr.onclick = function () { window.ChairFlyingIFR.open(showHome); };
  }

  /* ---------------- screen 2: pick airplane ---------------- */

  function showPlanes() {
    S.flying = false;
    if (!S.type) { S.type = (S.plane && S.plane.type) || Object.keys(DATA.airplaneTypes)[0]; }
    var type = DATA.airplaneTypes[S.type] || { name: S.type };
    var planes = DATA.airplanes.map(function (p, i) {
      return p.type !== S.type ? "" : '<button class="big-btn" data-i="' + i + '">' + esc(p.tail) +
        '<span class="sub">' + esc(p.callsign || type.name) + '</span></button>';
    }).join("") || '<p class="lead">No airplanes of this type yet. Add one in data.js.</p>';

    render(
      '<div class="topbar"><button class="icon-btn" id="back">‹ Back</button>' +
      '<div class="title">' + esc(type.name) + '</div></div>' +
      '<h3>2. Pick your airplane</h3>' + planes
    );
    document.getElementById("back").onclick = showHome;
    on("[data-i]", function (el) {
      S.plane = DATA.airplanes[+el.dataset.i];
      showScenarios();
    });
  }

  /* ---------------- screen 3: pick scenario ---------------- */

  function showScenarios() {
    S.flying = false;
    var list = DATA.scenarios.filter(function (s) { return s.airplaneType === S.plane.type; });
    var items = list.map(function (s) {
      return '<button class="big-btn" data-id="' + esc(s.id) + '">' + esc(s.title) +
        '<span class="sub">' + esc(s.airport || "") + (s.description ? " · " + esc(s.description) : "") + '</span></button>';
    }).join("") || '<p class="lead">No scenarios for this airplane yet. Add one in data.js.</p>';

    render(
      '<div class="topbar"><button class="icon-btn" id="back">‹ Back</button>' +
      '<div class="title">' + esc(S.plane.tail) + '</div></div>' +
      '<h3>3. Pick a scenario</h3>' + items
    );
    document.getElementById("back").onclick = showPlanes;
    on("[data-id]", function (el) {
      S.scenario = DATA.scenarios.filter(function (s) { return s.id === el.dataset.id; })[0];
      showBriefing();
    });
  }

  /* ---------------- the voice guide (preflight) ---------------- */

  // With it on, a step that has a voice (in data.js) is explained out loud. Each line starts when the camera gets to
  // its part and the part lights up, and the camera stays till the line is over. The recordings and their list are in
  // voices/preflight/ (made by tools/make_preflight_voices.py). A step with a line that isn't recorded stays silent.
  var Voice = (function () {
    var files = {}, busy = false, till = 0, since = 0, turn = 0, GAP = 450;      // GAP: a breath after a line, before the camera moves on (ms)
    if (window.fetch) fetch("voices/preflight/index.json").then(function (r) { return r.ok ? r.json() : {}; }).then(function (x) { files = x; if (prefs.voice) setTimeout(load, 1500); }).catch(function () {});
    // (one after the other, in the order of the steps: all at once can be too much for a small server. One that's needed sooner is fetched right then)
    var loading = 0;
    function load() {
      clearTimeout(loading);
      var list = Object.keys(files).map(function (k) { return "preflight/" + files[k]; });
      (function next() { if (list.length && Sound.fetchClips) { Sound.fetchClips([list.shift()]); loading = setTimeout(next, 120); } })();
    }
    function on() { return !!prefs.voice && !prefs.noSound && !!Sound.sayPieces; }
    function stop() { turn++; if (busy) { busy = false; Sound.hush(); } }
    // (a line that isn't recorded: nothing is said)
    function speak(text) {
      stop();
      since = Date.now();
      if (!on() || !files[text]) return;
      var mine = turn, file = "preflight/" + files[text];
      busy = true; till = since + 40000;                                         // (never stuck on a line that doesn't say it's over)
      Sound.sayPieces([file], text, "teacher", function () {
        if (Sound.forget) Sound.forget(file);
        setTimeout(function () { if (mine === turn) busy = false; }, GAP);
      });
    }
    // Stay at this part? While its line is being said; with the voice just turned off, long enough to look at it.
    function wait() { return busy && Date.now() < till || Date.now() < since + 2000; }
    // A step's lines as stops for the camera (part: "look", or "did" = what doing the step does), or null if there's no voice for it now
    function stops(step, part) {
      var v = on() && step && step.voice && step.voice[part];
      if (!v || !v.every(function (q) { return !q.say || files[q.say]; })) return null;
      return v.map(function (q) {
        if (!q.say) return { view: q.view, label: q.label, doors: q.doors, plain: q.plain, s: q.s };      // (no words here: the camera stays its s seconds)
        // (the camera can count as arrived a moment before the part's name comes on and its line starts: wait for that too)
        var begun = false, since = 0;
        return { view: q.view, label: q.label, doors: q.doors, plain: q.plain, s: 0.05, there: function () { begun = true; speak(q.say); },
          wait: function () { if (begun) return wait(); since = since || Date.now(); return Date.now() < since + 4000; } };
      });
    }
    return { on: on, load: load, stop: stop, stops: stops, say: speak,
      // (for the cockpit part, cockpit.js: is a line being said, and are all of these recorded?)
      busy: function () { return busy && Date.now() < till; },
      has: function (lines) { return !!lines && lines.every(function (s) { return !s || files[s]; }); } };
  })();
  Voice.set = setVoice;
  window.ChairFlyingVoice = Voice;
  document.addEventListener("visibilitychange", function () { if (document.hidden) Voice.stop(); });

  /* ---------------- airport diagram ---------------- */

  // The traffic pattern, drawn from above like the FAA diagram (scene.js draws it). The taxi
  // route back to the hangars isn't here: it plays as a moving map in the 3D view, once you've
  // read back Ground's taxi clearance (a step with map: "taxi").
  function diagramHtml(rwy) {
    if (!rwy || !rwy.id || !Scene.diagram) return "";
    return '<figure class="diagram"><figcaption><strong>Runway ' + esc(rwy.id) + ', ' + esc(rwy.dir) + ' traffic</strong>' +
      'Take off, fly the pattern, land.</figcaption>' + Scene.diagram(rwy, "pattern") + '</figure>';
  }

  /* ---------------- screen 4: briefing / options ---------------- */

  // Which runway choice this is: its key, or just its number (one runway can be listed twice,
  // with left and with right traffic).
  function rwyKey(r) { return r.key || r.id; }

  // The walk-around (doSteps) can be done whole or one section of the checklist at a time: these
  // buttons take the place of "Start flight", and each one starts right away.
  function checks(n) { return n + (n === 1 ? " check" : " checks"); }
  function sectionsHtml(sc) {
    var all = sc.phases.reduce(function (n, p) { return n + p.steps.length; }, 0);
    // The cockpit half (cockpit.js): the parts after the walk-around, in the 3D cabin
    var CK = sc.cockpit && window.ChairFlyingCockpit, inside = CK ? CK.SECTIONS : [];
    return '<h3>What do you want to do?</h3>' +
      '<button class="big-btn primary" data-section="">' + (CK ? 'The whole preflight' : 'The whole walk-around') +
      '<span class="sub">' + (CK ? 'Outside first, then climb in and taxi to the runway' : 'All ' + sc.phases.length + ' sections · ' + checks(all)) + '</span></button>' +
      '<h3>' + (CK ? 'Outside, one section at a time' : 'Or just one section') + '</h3>' +
      sc.phases.map(function (p, n) {
        return '<button class="big-btn section-btn" data-section="' + esc(p.id) + '"><span class="num">' + (n + 1) + '</span>' +
          '<span class="name">' + esc(p.name) + '</span><span class="count">' + checks(p.steps.length) + '</span></button>';
      }).join("") +
      (!CK ? '' : '<h3>In the cockpit</h3>' +
        '<div class="chips">' + [["36", "Rwy 36"], ["18", "Rwy 18"], ["random", "Random"]].map(function (r) {
          return '<button class="chip" data-ckrwy="' + r[0] + '" aria-pressed="' + (CK.runway() === r[0]) + '">' + r[1] + '</button>'; }).join("") + '</div>' +
        inside.map(function (p, n) {
          return '<button class="big-btn section-btn" data-cockpit="' + n + '"><span class="num">' + (sc.phases.length + n + 1) + '</span>' +
            '<span class="name">' + esc(p.name) + '</span><span class="count">' + p.steps.length + ' steps</span></button>';
        }).join("") +
        '<button class="big-btn" data-cockpit="free">Just play with it<span class="sub">No steps. Every switch and radio works</span></button>');
  }

  function showBriefing() {
    S.flying = false;
    var sc = S.scenario;
    if (sc.map && Scene.prepare) setTimeout(Scene.prepare, 300);      // the view opens quicker later on
    var type = DATA.airplaneTypes[S.plane.type] || { name: "", speeds: [] };
    var runways = sc.runways || [];
    var hasProblems = (sc.problems || []).length > 0;
    var surpriseOn = SURPRISE_ALLOWED && !!prefs.surprise;
    var bySection = !!sc.doSteps && sc.phases.length > 1;
    var pick = prefs.runway || "random";
    if (pick !== "random" && !runways.some(function (r) { return rwyKey(r) === pick; })) pick = "random";

    var chips = runways.map(function (r) {
      return '<button class="chip" data-rwy="' + esc(rwyKey(r)) + '" aria-pressed="' + (pick === rwyKey(r)) + '">Rwy ' +
        esc(r.id) + '<span class="sub">' + esc(cap(r.dir)) + ' traffic</span></button>';
    }).join("");
    if (runways.length > 1) {
      chips += '<button class="chip" data-rwy="random" aria-pressed="' + (pick === "random") + '">Random<span class="sub">Surprise me</span></button>';
    }

    var speeds = (type.speeds || []).map(function (row) {
      return '<tr><td>' + esc(row[0]) + '</td><td>' + esc(row[1]) + '</td></tr>';
    }).join("");

    render(
      '<div class="topbar"><button class="icon-btn" id="back">‹ Back</button>' +
      '<div class="title">' + esc(S.plane.tail) + '</div></div>' +
      '<h2>' + esc(sc.title) + '</h2>' +
      '<p class="lead">' + esc(sc.airport || "") + ' · ' + esc(type.name) + '</p>' +
      (sc.doSteps ? '<button class="toggle" id="voice-toggle" aria-pressed="' + Voice.on() + '">' +
        '<span class="knob"></span><span class="txt">Voice guide' +
        '<span class="sub">Explains each step while the camera shows it. From the cabin to the runway.</span></span></button>' : '') +
      (bySection ? sectionsHtml(sc) : '') +
      (runways.length ? '<h3>Runway</h3><div class="chips">' + chips + '</div>' : '') +
      (sc.map && Scene.diagram && runways.length ?
        '<h3>Pattern diagram</h3>' +
        '<details class="card diagram-card" id="diagram"><summary>Traffic pattern</summary>' +
        '<div id="diagram-body"></div></details>'
        : '') +
      (hasProblems && (SURPRISE_ALLOWED || SHOW_LOCKED_TOGGLES) ?
        '<h3>Extra challenge</h3>' +
        '<button class="toggle" id="surprise" aria-pressed="' + surpriseOn + '"' + (SURPRISE_ALLOWED ? '' : ' disabled') + '>' +
        '<span class="knob"></span><span class="txt">Surprise problem' +
        '<span class="sub">' + (SURPRISE_ALLOWED ? 'Something may go wrong during the flight, like an engine failure or a go-around.'
          : 'Turned off for now.') + '</span></span></button>'
        : '') +
      (sc.map && (!MAP_ALWAYS_ON || SHOW_LOCKED_TOGGLES) ?
        '<h3>Airport map</h3>' +
        '<button class="toggle" id="map-toggle" aria-pressed="' + (MAP_ALWAYS_ON || !prefs.noMap) + '"' + (MAP_ALWAYS_ON ? ' disabled' : '') + '>' +
        '<span class="knob"></span><span class="txt">Show the airport' +
        '<span class="sub">Watch your airplane at ' + esc(sc.airport || "the airport") + ' move with each step.' +
        (MAP_ALWAYS_ON ? ' Always on.' : '') + '</span></span></button>'
        : '') +
      '<h3>Sound</h3>' +
      '<button class="toggle" id="sound-toggle" aria-pressed="' + !prefs.noSound + '">' +
      '<span class="knob"></span><span class="txt">Engine and radio' +
      '<span class="sub">Hear the engine, your radio calls, and Tower answering.</span></span></button>' +
      (speeds ? '<h3>Know your numbers</h3><details class="card"><summary>' + esc(type.name) + ' speeds</summary>' +
        '<table class="speeds">' + speeds + '</table></details>' : '') +
      (bySection ? '' : '<div style="height:8px"></div>' +
        '<button class="big-btn primary" id="start">Start flight</button>')
    );

    document.getElementById("back").onclick = showScenarios;
    // The diagram shows the runway picked (the first one while "Random" is picked).
    function drawDiagram() {
      var body = document.getElementById("diagram-body");
      if (!body) return;
      var r = runways.filter(function (x) { return rwyKey(x) === prefs.runway; })[0];
      body.innerHTML = (r ? '' : '<p class="diagram-how">Showing runway ' + esc(runways[0].id) + '. Pick a runway above to see its pattern.</p>') +
        diagramHtml(r || runways[0]);
    }
    var dg = document.getElementById("diagram");
    if (dg) dg.addEventListener("toggle", function () { if (dg.open) drawDiagram(); });
    on("[data-rwy]", function (el) {
      prefs.runway = el.dataset.rwy; savePrefs();
      app.querySelectorAll("[data-rwy]").forEach(function (c) { c.setAttribute("aria-pressed", c === el); });
      if (dg && dg.open) drawDiagram();
    });
    var t = document.getElementById("surprise");
    if (t && SURPRISE_ALLOWED) t.onclick = function () {
      prefs.surprise = !prefs.surprise; savePrefs();
      t.setAttribute("aria-pressed", prefs.surprise);
    };
    var m = document.getElementById("map-toggle");
    if (m && !MAP_ALWAYS_ON) m.onclick = function () {
      prefs.noMap = !prefs.noMap; savePrefs();
      m.setAttribute("aria-pressed", !prefs.noMap);
    };
    var snd = document.getElementById("sound-toggle");
    snd.onclick = function () {
      prefs.noSound = !prefs.noSound; savePrefs();
      snd.setAttribute("aria-pressed", !prefs.noSound);
      if (vt) vt.setAttribute("aria-pressed", Voice.on());
    };
    var vt = document.getElementById("voice-toggle");
    if (vt) vt.onclick = function () {
      setVoice(!Voice.on());
      vt.setAttribute("aria-pressed", Voice.on());
      snd.setAttribute("aria-pressed", !prefs.noSound);
    };
    S.section = null;                              // null = the whole thing, or a phase's id
    var start = document.getElementById("start");
    if (start) start.onclick = startFlight;
    on("[data-ckrwy]", function (el) {
      window.ChairFlyingCockpit.runway(el.dataset.ckrwy);
      app.querySelectorAll("[data-ckrwy]").forEach(function (c) { c.setAttribute("aria-pressed", c === el); });
    });
    on("[data-cockpit]", function (el) { toCockpit(el.dataset.cockpit); });
    on("[data-section]", function (el) { S.section = el.dataset.section || null; startFlight(); });
  }

  // The voice guide on or off. It needs the sound, so turning it on turns that on too.
  function setVoice(on) {
    prefs.voice = on;
    if (on) { prefs.noSound = false; Voice.load(); } else Voice.stop();
    savePrefs();
  }

  // Into the cockpit (cockpit.js) at one of its parts. join: straight on from the walk-around, without leaving the 3D view.
  function toCockpit(part, join) {
    S.flying = false;
    app.classList.remove("quiz");
    document.body.classList.remove("pattern");
    function go() { window.ChairFlyingCockpit.begin(S.plane, part, showBriefing, join); window.scrollTo(0, 0); }
    Sound.unlock();
    if (Scene.whenReady) Scene.whenReady(go); else go();
  }

  /* ---------------- flight ---------------- */

  function startFlight() {
    Sound.unlock();                               // sound has to be started by the tap itself (and the view may take a moment)
    if (S.scenario.map && (MAP_ALWAYS_ON || !prefs.noMap) && Scene.whenReady) Scene.whenReady(takeOff); else takeOff();
  }
  function takeOff() {
    var sc = S.scenario;
    var runways = sc.runways || [];
    var rwy = runways.filter(function (r) { return rwyKey(r) === prefs.runway; })[0] ||
      runways[Math.floor(Math.random() * runways.length)] || {};
    S.rwy = rwy;
    // The phases to do: all of them, or just the section picked.
    S.phases = sc.phases.filter(function (p) { return !S.section || p.id === S.section; });

    S.vars = {
      callsign: S.plane.callsign || S.plane.tail,
      tail: S.plane.tail,
      runway: rwy.id || "",
      dir: rwy.dir || "",
      Dir: rwy.dir ? cap(rwy.dir) : "",
      hdg: rwy.hdg || "",
      hold: rwy.hold || "",
      exit: rwy.exit || "",
      taxiRoute: rwy.taxiRoute || "",
      tpa: sc.tpa || ""
    };

    // Random picks: one option from each group for this whole flight
    // (for example, which landing call Tower gives you).
    var picks = sc.randomPicks || {};
    Object.keys(picks).forEach(function (group) {
      var options = picks[group] || [];
      if (!options.length) return;
      var pick = options[Math.floor(Math.random() * options.length)];
      Object.keys(pick).forEach(function (key) { S.vars[key] = expand(pick[key]); });
    });

    // Surprise problem: when turned on, a problem happens on most flights (not all,
    // so you can't count on it).
    S.problem = null;
    var problems = sc.problems || [];
    if (SURPRISE_ALLOWED && prefs.surprise && problems.length && Math.random() < 0.75) {
      S.problem = problems[Math.floor(Math.random() * problems.length)];
    }
    S.problemDone = false;
    // Doors (walk-around): handle 1 = turned vertical (unlocked), open 1 = up and latched on its pin.
    S.doors = { L: { handle: 0, open: 0 }, R: { handle: 0, open: 0 }, P: { handle: 1, open: 0 }, B: { handle: 1, open: 0 }, O: { handle: 1, open: 0 }, D: { handle: 1, open: 0 }, N: { handle: 1, open: 0 }, F: { handle: 1, open: 0 }, W: { handle: 1, open: 0 }, S: { handle: 1, open: 0 }, E: { handle: 1, open: 0 }, M: { handle: 1, open: 0 }, K: { handle: 1, open: 0 }, V: { handle: 1, open: 0 }, Z: { handle: 1, open: 0 }, X: { handle: 1, open: 0 }, Y: { handle: 1, open: 0 }, T: { handle: 1, open: 0 } };   // V: fuel valve open, Z: seats out of the way, X Y T: chocks and ropes gone, right, left and tail   // M: master on, K: parachute pin out   // E: master and avionics on (screens up)   // F: flaperons down, W: flaperons moving, S: propeller turned by hand   // N: nav lights on   // O: oil door, D: dipstick out   // B: airbrakes out   // P: left seat head pad
    // Starting at a later section: the doors are as the sections before it leave them.
    if (S.section) sc.phases.slice(0, sc.phases.indexOf(S.phases[0])).forEach(function (p) {
      p.steps.forEach(function (step) { setDoors(step); if (step.after) setDoors({ doors: step.after }); });       // (and what a step only took out to look at is back)
    });
    S.phaseIndex = 0; S.partDone = 0;
    S.stepsRight = 0; S.stepsTotal = 0;
    S.qRight = 0; S.qTotal = 0;
    S.missed = [];
    S.segmentsDone = 0;
    S.flying = true;

    Sound.setEnabled(!prefs.noSound);
    Sound.flying(true);

    // A quiz needs room for three choices: its panel is a bit taller, and while you fly it the
    // steps sit beside the view instead of on top of it (body.pattern in style.css).
    app.classList.toggle("quiz", !sc.doSteps);
    document.body.classList.toggle("pattern", !sc.doSteps);

    // The airport map: start with the airplane where the first phase begins.
    S.sceneAt = null;
    if (sc.map && (MAP_ALWAYS_ON || !prefs.noMap)) {
      var first = sc.phases[0] || {};              // (a section starts at the same parking spot)
      S.sceneAt = first.at || ((first.steps || [])[0] || {}).at || null;
      Scene.start({ runway: rwy, trafficAhead: S.vars.trafficAhead, at: S.sceneAt, tail: S.plane.tail });
      if (S.section && Scene.doors) Scene.doors(S.doors, true);
    } else {
      Scene.hide();
    }

    runPhase(0);
  }

  function phaseCount() {
    // For the progress bar: how many screens of steps this flight will have.
    var n = S.phases.length;
    if (!S.problem) return n;
    var at = indexOfPhase(S.problem.atPhase);
    if (at < 0) return n;
    var then = S.problem.thenGoTo === "end" ? -1 : indexOfPhase(S.problem.thenGoTo);
    // Phases before the problem + the problem + everything flown after it.
    return at + 1 + (then < 0 ? 0 : n - then);
  }

  function header() {
    var pct = Math.min(100, Math.round(100 * (S.segmentsDone + S.partDone) / phaseCount()));
    return '<div class="topbar flight-bar"><button class="icon-btn" id="quit">✕ Quit</button>' +
      '<div class="title">' + esc(S.plane.tail) + ' · ' + esc(S.scenario.title) +
      (S.vars.runway ? ' · Rwy ' + esc(S.vars.runway) : '') + '</div>' +
      (S.scenario.map && Scene.diagram && S.rwy && S.rwy.id ? '<button class="icon-btn" id="diagram-btn" aria-label="Pattern diagram">Map</button>' : '') +
      (S.scenario.doSteps ? '<button class="icon-btn" id="voice" aria-pressed="' + Voice.on() + '">' + voiceLabel() + '</button>' : '') +
      '<button class="icon-btn" id="sound" aria-label="Sound" aria-pressed="' + !prefs.noSound + '">' +
      (prefs.noSound ? '🔇' : '🔊') + '</button></div>' +
      '<div class="progress" aria-label="Flight progress"><div style="width:' + pct + '%"></div></div>';
  }

  function voiceLabel() { return Voice.on() ? 'Voice on' : 'Voice off'; }

  function wireQuit() {
    document.getElementById("quit").onclick = function () {
      if (confirm("Quit this flight? Your score will be lost.")) { Voice.stop(); showBriefing(); }
    };
    var dgb = document.getElementById("diagram-btn");
    if (dgb) dgb.onclick = function () {
      openSheet(diagramHtml(S.rwy), noop);
      var sh = sheetRoot.querySelector(".sheet");
      if (sh) sh.scrollTop = 0;                                // start at the top of the diagram
    };
    // The speaker button: sound on or off, right away.
    var snd = document.getElementById("sound");
    snd.onclick = function () {
      prefs.noSound = !prefs.noSound; savePrefs();
      Sound.unlock();
      Sound.setEnabled(!prefs.noSound);
      if (prefs.noSound) Voice.stop();
      show();
    };
    // The voice guide: turned on, it starts with the next step; turned off, it's quiet right away.
    var vb = document.getElementById("voice");
    if (vb) vb.onclick = function () {
      setVoice(!Voice.on());
      Sound.unlock();
      Sound.setEnabled(!prefs.noSound);
      show();
    };
    function show() {
      snd.setAttribute("aria-pressed", !prefs.noSound);
      snd.textContent = prefs.noSound ? '🔇' : '🔊';
      if (vb) { vb.setAttribute("aria-pressed", Voice.on()); vb.textContent = voiceLabel(); }
    }
  }

  // Move the airplane on the map to a named point, and remember where it is (for going back).
  function flyTo(at) {
    if (!at) return;
    S.sceneAt = at;
    Scene.go(at);
  }

  // A step is done: move the airplane, say its radio call, and show the taxi map if it has one.
  function stepDone(step) {
    flyTo(step.at);
    // Walk-around: a step can work the doors (doors: { L: {...}, R: {...} }) and then move
    // the camera to another spot round the airplane (view).
    if (step.doors) {
      setDoors(step);
      if (S.sceneAt !== null && Scene.doors) Scene.doors(S.doors, false, true);
    }
    if (step.view && S.sceneAt !== null && Scene.walk) Scene.walk(step.view);
    speakStep(step);
    if (step.map === "taxi" && S.sceneAt !== null && Scene.taxiMap) Scene.taxiMap(S.rwy);
  }

  function setDoors(step) {
    Object.keys(step.doors || {}).forEach(function (side) {
      S.doors[side] = { handle: step.doors[side].handle, open: step.doors[side].open };
    });
  }

  // Say a finished step's radio call out loud, then Tower's reply if its situation has one.
  function speakStep(step) {
    Sound.sayFromText(expand(step.text));
    if (step.situation) Sound.sayFromText(expand(step.situation), true);
  }

  // Start phase number i. Asks "what's next?" for every phase except the first.
  function runPhase(i) {
    S.phaseIndex = i;
    var phase = S.phases[i];
    if (i === 0 || S.scenario.doSteps) return beginSegment(phase);
    askNextPhase(phase, function () { beginSegment(phase); });
  }

  // Either fly the phase, or — if the surprise problem happens here — fly the problem instead.
  function beginSegment(phase) {
    if (S.problem && !S.problemDone && S.problem.atPhase === phase.id) {
      S.problemDone = true;
      S.inProblem = true;
      playSteps({ name: S.problem.name, situation: S.problem.situation, steps: S.problem.steps, isProblem: true,
                  at: S.problem.at, runwayTraffic: S.problem.runwayTraffic });
    } else {
      S.inProblem = false;
      // Preflight walk-around: walk round the parked airplane to this part of it.
      if (phase.view && S.sceneAt !== null && Scene.walk) Scene.walk(phase.view);
      playSteps(phase);
    }
  }

  function afterSegment() {
    S.segmentsDone++; S.partDone = 0;
    if (S.inProblem) {
      var next = S.problem.thenGoTo;
      if (!next || next === "end") return showResults();
      var idx = indexOfPhase(next);
      if (idx < 0) return showResults();
      return runPhase(idx);
    }
    if (S.phaseIndex + 1 >= S.phases.length) {
      // The whole preflight: the outside is done and you're in the seat, so carry on in the cockpit.
      if (S.scenario.cockpit && !S.section && window.ChairFlyingCockpit && S.sceneAt !== null) return toCockpit("0", true);
      return showResults();
    }
    runPhase(S.phaseIndex + 1);
  }

  function indexOfPhase(id) {
    var ps = S.phases;
    for (var i = 0; i < ps.length; i++) if (ps[i].id === id) return i;
    return -1;
  }

  /* ----- "What's the next phase of flight?" ----- */

  function askNextPhase(phase, then) {
    var names = [];
    S.phases.forEach(function (p) {
      if (names.indexOf(p.name) < 0) names.push(p.name);
    });
    var others = shuffle(names.filter(function (n) { return n !== phase.name; })).slice(0, 2);
    var choices = shuffle(others.concat([phase.name]));

    render(
      header() +
      '<h2>What\'s the next phase of flight?</h2>' +
      '<p class="lead">You just finished: <b>' + esc(S.lastName || "") + '</b></p>' +
      choices.map(function (c) {
        return '<button class="big-btn" data-c="' + esc(c) + '">' + esc(c) + '</button>';
      }).join("")
    );
    wireQuit();

    var answered = false;
    on("[data-c]", function (el) {
      if (answered) return;
      answered = true;
      S.qTotal++;
      var right = el.dataset.c === phase.name;
      app.querySelectorAll("[data-c]").forEach(function (b) {
        b.disabled = true;
        if (b.dataset.c === phase.name) b.classList.add("right");
      });
      if (right) {
        S.qRight++;
        app.querySelectorAll("[data-c]").forEach(function (b) { if (b !== el) b.classList.add("leaving"); });
        setTimeout(then, 550);
      } else {
        buzz();
        el.classList.add("wrong");
        S.missed.push({ phase: "Next phase", text: phase.name, why: phase.hint || "" });
        openSheet(
          '<p class="verdict">Not quite</p>' +
          '<p class="tapped">You picked: ' + esc(el.dataset.c) + '</p>' +
          '<div class="k">Next phase</div><div class="answer">' + esc(phase.name) + '</div>' +
          (phase.hint ? '<div class="k">Why</div><p class="why">' + fill(phase.hint) + '</p>' : ''),
          then
        );
      }
    });
  }

  /* ----- Tap the steps in order ----- */

  function playSteps(seg) {
    var steps = seg.steps;
    var done = [];          // { i, missed }
    var next = 0;           // index of the step we expect next
    var busy = false;
    var shownSituation = seg.situation;
    var decoys = [];        // wrong-answer texts shown on the current screen
    var fresh = false;      // a step has just been done (not gone back to)
    var shownDone = 0;      // how many finished steps were on screen last time (newer ones slide in)
    var replayed = false;   // a finished step was looked at again, which may have worked a door
    var showing = -1;       // the walk-around: the step just done, while the camera still shows what it did. Its card stays, in green,
                            // and the next step's words come when the camera sets off for its part (or with a tap on Next)

    var bonus = -1;         // the walk-around: which of the step's bonuses is open (-1: none)
    var moved = {};         // the doors and switches it has worked, if any: they go back when it's closed
    var quiet = 0;          // till then a tap is only the second half of a double tap: the strip under your finger has just changed

    // Move the airplane on the map to where this phase starts.
    Scene.runwayTraffic(seg.runwayTraffic);
    flyTo(seg.at);
    // A phase or problem that starts with a Tower call (like "go around"): say it.
    Sound.sayFromText(expand(seg.situation), true);

    // Go back one step: take the last finished step off the list (and out of the score),
    // put the airplane back where it was, and ask for that step again.
    function undo() {
      var last = done.pop();
      if (!last) return;
      S.stepsTotal--;
      if (last.missed) {
        var k = S.missed.indexOf(last.miss);
        if (k >= 0) S.missed.splice(k, 1);
      } else {
        S.stepsRight--;
      }
      next = last.i; showing = -1;
      Voice.stop(); Sound.hush();
      if (last.doors) { S.doors = last.doors; if (S.sceneAt !== null && Scene.doors) Scene.doors(S.doors, true); }
      if (steps[last.i].view && seg.view && S.sceneAt !== null && Scene.walk) Scene.walk(seg.view);
      if (last.from && last.from !== S.sceneAt) { S.sceneAt = last.from; (Scene.back || Scene.place)(last.from); }
      busy = false;
      draw();
    }

    // Where the camera goes for a step (its look). First a moment at the whole section, when it's the section's
    // first step, or at what the step before just did (its view, for its stay seconds).
    function asStops(v, s) { return [].concat(v).map(function (q) { return typeof q === "string" ? { view: q, s: s } : { view: q.view, label: q.label, s: q.s || s, doors: q.doors, plain: q.plain }; }); }
    function lead(want) {
      var stops = asStops;
      var last = fresh && done.length ? steps[done[done.length - 1].i] : null, told = Voice.stops(want, "look"), look = told || stops(want.look),
        first = !done.length && seg.view ? (told ? [] : stops(seg.view, 0.3)) : last && last.stay ? Voice.stops(last, "did") || stops(last.view, last.stay) : [];
      fresh = false;
      if (showing >= 0) look[0].go = function () { if (showing >= 0) goOn(true); };
      return first.length ? first.concat(look) : told || want.look;
    }
    // The camera's done with what the last step did: on to the next step (there: the camera's already on its way)
    function goOn(there) {
      quiet = Date.now() + 400;
      var s = steps[showing]; showing = -1;
      if (s.after) { setDoors({ doors: s.after }); if (Scene.doors) Scene.doors(S.doors); }
      draw(there);
    }

    // Repeat, under Checked: the step you're on once more from its start, the camera and, with the voice guide on, its words. Without the voice the camera
    // steps back first, so that you see it start over. While it still shows what the last step did, that's what is repeated
    function again() {
      if (busy || Date.now() < quiet || S.sceneAt === null || !Scene.walk) return;
      var want = steps[next], told = showing < 0 && Voice.stops(want, "look"), list, first;
      quiet = Date.now() + 400;
      Voice.stop();
      if (bonus >= 0) { bonus = -1; bonusShown(want); }
      putBack();
      if (Scene.doors && showing < 0 && asStops(want.look).some(function (q) { return q.doors && q.doors.E && q.doors.E.open; })) Scene.doors({ E: { handle: 1, open: 0 } }, true);      // (the screens: off, so that they start up again)
      replayed = false;
      if (showing >= 0) { fresh = true; list = lead(want); }
      else list = told || (seg.view ? asStops(seg.view, 0.3) : []).concat(asStops(want.look));
      Scene.walk(list);
      first = list[0].doors || {};
      if (Scene.doors) ["Z", "P"].forEach(function (k) { var d = {}; if (first[k]) { d[k] = first[k]; Scene.doors(d); } });      // (the seats or the head pad stay out if they are)
    }

    // A step's bonuses (in data.js): what a part is (what: names from the scenario's explain list) and other things worth knowing that aren't on the checklist (bonus).
    // Small buttons under the step; tapped, the camera goes there and it's explained, and tapped once more it's back at the step. They count for nothing.
    function extras(step) {
      return [].concat(step.what || []).map(function (k) { return (S.scenario.explain || {})[k]; }).concat(step.bonus || []).filter(Boolean);
    }
    function bonusHtml(list) {
      return list.map(function (q, i) {
        return i !== bonus ? '<button class="bonus-btn" data-bonus="' + i + '"><b>Bonus</b><span>' + esc(q.ask) + '</span></button>'
          : '<div class="card bonus-card" aria-live="polite">' + (q.is
            ? '<div class="label">Bonus: good to know</div><strong>' + esc(q.ask) + '</strong><p class="short">' + esc(q.title) + '.</p><p>' + fill(q.is) + '</p><p>' + fill(q.why) + '</p><p><b>' + esc(q.bad[0]) + ':</b> ' + fill(q.bad[1]) + '</p>'
            : '<div class="label">Bonus, not on the checklist</div><strong>' + esc(q.title) + '</strong><p>' + fill(q.text) + '</p>') +
            '<button class="bonus-btn" data-bonus="' + i + '">Back to the step</button></div>';
      }).join("");
    }
    function bonusShown(step) {
      document.getElementById("bonus").innerHTML = bonusHtml(extras(step)); on("#bonus [data-bonus]", bonusTap);
      app.querySelector(".bonus-pill").classList.toggle("on", bonus >= 0);
    }
    function bonusTap(el) { bonusGo(+el.dataset.bonus); }
    // What a bonus opened, moved or switched on goes back to how it is at the step
    function putBack() {
      if (!Scene.doors) return;
      var d = {}, k;
      for (k in moved) d[k] = { handle: k === "L" || k === "R" || k === "C" || k === "G" ? 0 : 1, open: 0 };
      for (k in S.doors) d[k] = S.doors[k];
      moved = {}; Scene.doors(d);
    }
    var bonusGo = null;
    function wireBonus(step) {
      var list = extras(step);
      bonusGo = function (i) {
        if (busy || Date.now() < quiet) return;
        var open = i !== bonus, q = list[i], look = open && (Voice.stops({ voice: { look: q.voice } }, "look") || q.look);
        bonus = open ? i : -1; quiet = Date.now() + 400;
        Voice.stop();
        if (S.sceneAt !== null && Scene.walk) {
          putBack();                                                                 // (also what an earlier step showed, looked at again just before)
          replayed = false;
          Scene.walk(open ? look : asStops(step.look).slice(0, 1));                  // (closed: only back out, to the step's first view, without a word)
          if (open) [q.doors].concat(q.look.map(function (s) { return s.doors; })).forEach(function (D) { for (var k in D || {}) moved[k] = 1; });
          if (q.doors && Scene.doors && (open || q.doors.Z)) Scene.doors(q.doors);   // (the seats stay out on the way, there and back)
        }
        bonusShown(step);
        var seen = open ? document.querySelector(".bonus-card") : app.querySelector(".seg-head");
        if (seen.scrollIntoView) seen.scrollIntoView({ block: "nearest", behavior: "smooth" });
      };
      on("#bonus [data-bonus]", bonusTap);
      // (on a phone, beside the section's name: opens the only one, or shows the list of them; closes the one that's open)
      on(".bonus-pill", function () {
        if (bonus >= 0) bonusGo(bonus);
        else if (list.length < 2) bonusGo(0);
        else document.getElementById("bonus").scrollIntoView({ block: "center", behavior: "smooth" });
      });
    }

    function draw(there) {
      var finished = next >= steps.length;
      bonus = -1;
      for (var mk in moved) { putBack(); break; }                                    // (a bonus was still open)

      // The situation follows the flight: the latest finished step that has
      // its own situation wins, otherwise the phase's starting situation.
      // (then: what it is once the camera has moved on from what the step did)
      var situation = seg.situation;
      done.forEach(function (d) { var q = steps[d.i]; if (q.situation) situation = q.situation; if (q.then && d.i !== showing) situation = q.then; });
      var changed = situation !== shownSituation;
      shownSituation = situation;
      var past = showing >= 0 ? done.slice(0, -1) : done;
      var doneHtml = past.map(function (d, n) {
        return '<li' + (S.scenario.doSteps && steps[d.i].look ? ' data-again="' + d.i + '"' : '') + ' class="' + (d.missed ? "missed" : "") + (n >= shownDone ? " new" : "") + '"><span class="num">' + (n + 1) + '</span><span>' +
          fill(steps[d.i].text) + '</span></li>';
      }).reverse().join("");                         // the latest first, under the step you're on

      // Show at most 3 choices: the right next step plus 2 others. A step can list
      // "wrong" answers (like read-backs for a different Tower call); those come first,
      // then other steps still to do fill the rest.
      var want = steps[next] || {};
      if (replayed && S.sceneAt !== null && Scene.doors) Scene.doors(S.doors);
      var end = steps[steps.length - 1], last = [].concat(end.look || []).pop();      // (all done while you were looking at an earlier part again: back to the last one)
      if (replayed && finished && !end.view && last && S.sceneAt !== null && Scene.walk) Scene.walk(typeof last === "string" ? last : [last]);
      replayed = false;
      if (!there && want.look && S.sceneAt !== null && Scene.walk) Scene.walk(lead(want));   // stand where this step's part is
      var rightText = expand(want.text);
      decoys = shuffle((want.wrong || []).map(expand).filter(function (t, n, all) {
        return t !== rightText && all.indexOf(t) === n;
      })).slice(0, 2);
      var left = steps.map(function (_, i) { return i; })
        .filter(function (i) { return i !== next && !done.some(function (d) { return d.i === i; }); });
      var choices = shuffle(
        shuffle(left).slice(0, 2 - decoys.length).map(function (i) { return { s: i }; })
          .concat(decoys.map(function (_, n) { return { w: n }; }))
          .concat([{ s: next }])
      );
      // Do-the-steps scenarios (the preflight walk-around): just the next step to tap and do.
      var doMode = !!S.scenario.doSteps;
      if (doMode) { decoys = []; choices = [{ s: next }]; S.partDone = done.length / steps.length; }   // (the progress bar moves with each check)

      var more = doMode && !finished ? extras(want) : [];
      var againHtml = doMode && want.look && S.sceneAt !== null && Scene.walk ? '<button class="again-btn" id="again"><span aria-hidden="true">\u21bb</span> Repeat</button>' : '';

      render(
        header() +
        '<div class="seg-head"><h2>' + (seg.isProblem ? "⚠️ " : "") + esc(seg.name) + '</h2>' + (doMode && showing < 0 && more.length ? '<button class="bonus-pill" aria-label="' + (more.length > 1 ? more.length + ' bonuses' : 'Bonus: ' + esc(more[0].ask)) + '">Bonus' + (more.length > 1 ? ' <b>' + more.length + '</b>' : '') + '</button>' : '') +
        (finished ? '' : '<div class="counter">' + (doMode ? '<span>Step </span>' : 'Tap step ') + (showing >= 0 ? showing + 1 : next + 1) + ' of ' + steps.length + '</div>' +
          (done.length ? '<button class="undo-btn" id="undo" aria-label="Go back one step">↩ Back</button>' : '')) + '</div>' +
        (situation ? '<div class="card situation' + (seg.isProblem ? ' problem-card' : '') + (changed ? ' updated' : '') +
          '" aria-live="polite"><div class="label">' +
          (seg.isProblem ? "Problem!" : "Situation") + '</div>' + fill(situation) + '</div>' : '') +
        (finished
          ? '<div class="card complete"><strong>' + (seg.isProblem ? "Handled ✓" : doMode ? "Section complete ✓" : "Phase complete ✓") + '</strong>' +
            esc(seg.name) + ': ' + (doMode ? steps.length + ' of ' + steps.length + ' done'
              : done.filter(function (d) { return !d.missed; }).length + ' of ' + steps.length + ' right') + '</div>' +
            '<button class="big-btn primary" id="continue">Continue</button>' +
            '<button class="big-btn secondary" id="undo">↩ Go back one step</button>'
          : showing >= 0 ? '<button class="big-btn step-btn right" id="go-on">' + fill(steps[showing].text) + '<span class="sub">' + fill(steps[showing].why) + '</span><span class="go">Next</span></button>' + againHtml
          : choices.map(function (c) {
              return "s" in c
                ? '<button class="big-btn step-btn" data-s="' + c.s + '">' + fill(steps[c.s].text) +
                  (doMode && steps[c.s].why ? '<span class="sub">' + fill(steps[c.s].why) + '</span>' : '') + (doMode ? '<span class="go">Checked</span>' : '') + '</button>'
                : '<button class="big-btn step-btn" data-w="' + c.w + '">' + esc(decoys[c.w]) + '</button>';
            }).join("") + againHtml + (doMode && more.length ? '<div id="bonus">' + bonusHtml(more) + '</div>' : '')) +
        (past.length ? '<h3 class="done-title">Done</h3><ol class="done-list">' + doneHtml + '</ol>' : '')
      );
      on("#again", again);
      shownDone = past.length;
      wireQuit();
      var u = document.getElementById("undo");
      if (u) u.onclick = function () { if (!busy) undo(); };

      if (finished) {
        S.lastName = seg.name;
        document.getElementById("continue").onclick = function () { if (Date.now() > quiet) { Voice.stop(); afterSegment(); } };
        return;
      }

      if (doMode && showing < 0 && more.length) wireBonus(want);
      on("#go-on", function () { if (Date.now() > quiet) { Voice.stop(); goOn(); } });
      on("[data-again]", function (el) {             // a finished step, tapped: look at its part again
        // (as it was then: what it did, if it worked something, or its own again, with the doors and switches of that moment;
        // only the two cabin doors stay as they are now; everything's put back when you go on)
        if (busy || Date.now() < quiet) return;       // (busy: a step is just being ticked off, and the page is about to change)
        var k = +el.dataset.again, s = steps[k], q = s.again || (s.doors && Array.isArray(s.view) ? s.view : s.look), then = {};
        if (S.sceneAt === null || !Scene.walk) return;
        var past = done.filter(function (d) { return d.i === k; })[0];
        [past && past.doors || S.doors, S.doors.L && { L: S.doors.L }, S.doors.R && { R: S.doors.R }, q === s.look ? null : s.doors].forEach(function (D) { for (var n in D || {}) then[n] = D[n]; });
        if (Scene.doors) Scene.doors(then);
        Voice.stop();
        replayed = true; Scene.walk(Voice.stops(s, q === s.look ? "look" : "did") || q);
      });
      on("[data-s], [data-w]", function (el) {
        if (busy || Date.now() < quiet) return;
        Voice.stop();
        var isDecoy = el.dataset.w !== undefined;
        var i = isDecoy ? -1 : +el.dataset.s;
        var tapped = isDecoy ? esc(decoys[+el.dataset.w]) : fill(steps[i].text);
        S.stepsTotal++;
        if (i === next) {
          S.stepsRight++;
          var shows = doMode && steps[i].stay && steps[i + 1] && steps[i + 1].look && S.sceneAt !== null && Scene.walk;
          if (shows) {                                // (it worked something: look at that before going on)
            var was = JSON.parse(JSON.stringify(S.doors)), at = S.sceneAt;
            stepDone(steps[i]);
            done.push({ i: i, missed: false, from: at, doors: was }); next++; fresh = true; showing = i; quiet = Date.now() + 400;
            draw();
            return;
          }
          busy = true;
          el.classList.add("right");
          app.querySelectorAll("[data-s], [data-w]").forEach(function (b) { if (b !== el) b.classList.add("leaving"); });
          var from = S.sceneAt, doorsBefore = JSON.parse(JSON.stringify(S.doors));
          stepDone(steps[i]);
          setTimeout(function () {
            done.push({ i: i, missed: false, from: from, doors: doorsBefore });
            next++; fresh = true;
            busy = false; quiet = Date.now() + 400;
            draw();
          }, 380);
        } else {
          busy = true;
          buzz();
          el.classList.add("wrong");
          var want = steps[next];
          var miss = { phase: seg.name, text: fill(want.text), why: fill(want.why), raw: true };
          S.missed.push(miss);
          openSheet(
            '<p class="verdict">Not yet</p>' +
            '<p class="tapped">You tapped: ' + tapped + '</p>' +
            '<div class="k">The next step is</div><div class="answer">' + fill(want.text) + '</div>' +
            (want.why ? '<div class="k">Why</div><p class="why">' + fill(want.why) + '</p>' : ''),
            function () {
              var from = S.sceneAt;
              stepDone(steps[next]);
              done.push({ i: next, missed: true, miss: miss, from: from });
              next++; fresh = true;
              busy = false; quiet = Date.now() + 400;
              draw();
            }
          );
        }
      });
    }

    draw();
  }

  /* ---------------- results ---------------- */

  function showResults() {
    S.flying = false;
    var total = S.stepsTotal + S.qTotal;
    var right = S.stepsRight + S.qRight;
    var pct = total ? Math.round(100 * right / total) : 0;
    var msg = pct >= 90 ? "Great flying!" : pct >= 70 ? "Good. Review your misses." : "Keep chair flying!";
    var doMode = !!S.scenario.doSteps;
    if (doMode) msg = "Walk-around complete";
    // One section of the walk-around done: offer the one after it.
    var section = S.section ? S.phases[0] : null, after = null;
    if (section) {
      msg = section.name + " complete";
      after = S.scenario.phases[S.scenario.phases.indexOf(section) + 1] || null;
      if (!after && S.scenario.cockpit && window.ChairFlyingCockpit) after = { name: window.ChairFlyingCockpit.SECTIONS[0].name, cockpit: true };
    }

    var problemLine = S.problem
      ? '<div class="card problem-card"><div class="label" style="font-weight:700">Surprise problem</div>' + esc(S.problem.name) + '</div>'
      : '';

    var misses = S.missed.map(function (m) {
      // Step misses were already filled in; phase misses still need filling.
      var text = m.raw ? m.text : fill(m.text);
      var why = m.raw ? m.why : fill(m.why);
      return '<div class="card miss"><div class="ph">' + esc(m.phase) + '</div>' +
        '<div class="t">' + text + '</div>' + (why ? '<div class="w">' + why + '</div>' : '') + '</div>';
    }).join("");

    S.segmentsDone = phaseCount(); S.partDone = 0;
    render(
      header().replace("✕ Quit", "⌂ Home") +
      '<div class="score-ring"><div class="pct">' + (doMode ? '✓' : pct + '%') + '</div><div class="msg">' + msg + '</div></div>' +
      (doMode ? '<div class="stats"><div class="card"><b>' + S.stepsTotal + '</b><span class="small">checks done</span></div></div>' :
      '<div class="stats">' +
      '<div class="card"><b>' + S.stepsRight + '/' + S.stepsTotal + '</b><span class="small">steps right</span></div>' +
      '<div class="card"><b>' + S.qRight + '/' + S.qTotal + '</b><span class="small">phases right</span></div>' +
      '</div>') + problemLine +
      (doMode ? '' : misses ? '<h3>Review what you missed</h3>' + misses
              : '<div class="card complete"><strong>No misses!</strong>Every step in the right order.</div>') +
      '<div style="height:8px"></div>' +
      (after ? '<button class="big-btn primary" id="next-section">Next: ' + esc(after.name) + '</button>' : '') +
      '<button class="big-btn ' + (after ? 'secondary' : 'primary') + '" id="again">' + (doMode ? 'Do it again' : 'Fly again') + '</button>' +
      (doMode ? '<button class="big-btn secondary" id="sections">Pick a section</button>' : '') +
      '<button class="big-btn secondary" id="change">Change airplane or scenario</button>'
    );
    document.getElementById("quit").onclick = showHome;
    document.getElementById("again").onclick = startFlight;
    if (after) document.getElementById("next-section").onclick = function () { if (after.cockpit) return toCockpit("0"); S.section = after.id; startFlight(); };
    if (doMode) document.getElementById("sections").onclick = showBriefing;
    document.getElementById("change").onclick = showHome;
  }

  /* ---------------- go ---------------- */

  if (!DATA || !DATA.airplanes || !DATA.scenarios) {
    app.innerHTML = '<h1>Chair Flying</h1><div class="card">Could not read <b>data.js</b>. ' +
      'If you just edited it, check for a missing comma or quote mark.</div>';
    return;
  }
  showHome();
})();
