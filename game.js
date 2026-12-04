/*
  CHAIR FLYING — game code.
  You should not need to edit this file. Airplanes and
  scenarios live in data.js.
*/
(function () {
  "use strict";

  var DATA = window.CHAIR_FLYING_DATA;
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

  // Fill in {callsign}, {runway}, {dir} ... then make it safe for HTML.
  function fill(text) {
    var v = S.vars || {};
    return esc(String(text || "").replace(/\{(\w+)\}/g, function (m, key) {
      return key in v ? v[key] : m;
    }));
  }

  function shuffle(list) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  // Shuffle, but never leave the list in the correct order.
  function shuffleNotInOrder(list) {
    if (list.length < 2) return list.slice();
    var a;
    do { a = shuffle(list); } while (a.every(function (x, i) { return x === list[i]; }));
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

  function render(html) {
    closeSheet();
    app.innerHTML = html;
    window.scrollTo(0, 0);
  }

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
    btn.addEventListener("click", function () { closeSheet(); onDone(); });
  }

  function closeSheet() { sheetRoot.innerHTML = ""; }

  /* ---------------- screen 1: pick airplane ---------------- */

  function showHome() {
    var planes = DATA.airplanes.map(function (p, i) {
      var type = DATA.airplaneTypes[p.type] || { name: p.type };
      return '<button class="big-btn" data-i="' + i + '">' + esc(p.tail) +
        '<span class="sub">' + esc(type.name) + '</span></button>';
    }).join("");

    render(
      '<h1>Chair Flying</h1>' +
      '<p class="lead">Practice your flows on the ground. Put each phase of flight in the right order.</p>' +
      '<h3>1. Pick your airplane</h3>' + planes +
      '<p class="footer-note">Practice only. Always fly by your POH, checklists and instructor.</p>'
    );
    on("[data-i]", function (el) {
      S.plane = DATA.airplanes[+el.dataset.i];
      showScenarios();
    });
  }

  /* ---------------- screen 2: pick scenario ---------------- */

  function showScenarios() {
    var list = DATA.scenarios.filter(function (s) { return s.airplaneType === S.plane.type; });
    var items = list.map(function (s) {
      return '<button class="big-btn" data-id="' + esc(s.id) + '">' + esc(s.title) +
        '<span class="sub">' + esc(s.airport || "") + (s.description ? " · " + esc(s.description) : "") + '</span></button>';
    }).join("") || '<p class="lead">No scenarios for this airplane yet. Add one in data.js.</p>';

    render(
      '<div class="topbar"><button class="icon-btn" id="back">‹ Back</button>' +
      '<div class="title">' + esc(S.plane.tail) + '</div></div>' +
      '<h3>2. Pick a scenario</h3>' + items
    );
    document.getElementById("back").onclick = showHome;
    on("[data-id]", function (el) {
      S.scenario = DATA.scenarios.filter(function (s) { return s.id === el.dataset.id; })[0];
      showBriefing();
    });
  }

  /* ---------------- screen 3: briefing / options ---------------- */

  function showBriefing() {
    var sc = S.scenario;
    var type = DATA.airplaneTypes[S.plane.type] || { name: "", speeds: [] };
    var runways = sc.runways || [];
    var hasProblems = (sc.problems || []).length > 0;
    var pick = prefs.runway || "random";
    if (pick !== "random" && !runways.some(function (r) { return r.id === pick; })) pick = "random";

    var chips = runways.map(function (r) {
      return '<button class="chip" data-rwy="' + esc(r.id) + '" aria-pressed="' + (pick === r.id) + '">Rwy ' +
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
      (runways.length ? '<h3>Runway</h3><div class="chips">' + chips + '</div>' : '') +
      (hasProblems ?
        '<h3>Extra challenge</h3>' +
        '<button class="toggle" id="surprise" aria-pressed="' + !!prefs.surprise + '">' +
        '<span class="knob"></span><span class="txt">Surprise problem' +
        '<span class="sub">Something may go wrong during the flight, like an engine failure or a go-around.</span></span></button>'
        : '') +
      (speeds ? '<h3>Know your numbers</h3><details class="card"><summary>' + esc(type.name) + ' speeds</summary>' +
        '<table class="speeds">' + speeds + '</table></details>' : '') +
      '<div style="height:8px"></div>' +
      '<button class="big-btn primary" id="start">Start flight</button>'
    );

    document.getElementById("back").onclick = showScenarios;
    on("[data-rwy]", function (el) {
      prefs.runway = el.dataset.rwy; savePrefs();
      app.querySelectorAll("[data-rwy]").forEach(function (c) { c.setAttribute("aria-pressed", c === el); });
    });
    var t = document.getElementById("surprise");
    if (t) t.onclick = function () {
      prefs.surprise = !prefs.surprise; savePrefs();
      t.setAttribute("aria-pressed", prefs.surprise);
    };
    document.getElementById("start").onclick = startFlight;
  }

  /* ---------------- flight ---------------- */

  function startFlight() {
    var sc = S.scenario;
    var runways = sc.runways || [];
    var rwy = runways.filter(function (r) { return r.id === prefs.runway; })[0] ||
      runways[Math.floor(Math.random() * runways.length)] || {};

    S.vars = {
      callsign: S.plane.callsign || S.plane.tail,
      tail: S.plane.tail,
      runway: rwy.id || "",
      dir: rwy.dir || "",
      Dir: rwy.dir ? cap(rwy.dir) : "",
      hdg: rwy.hdg || "",
      tpa: sc.tpa || ""
    };

    // Surprise problem: when turned on, a problem happens on most flights (not all,
    // so you can't count on it).
    S.problem = null;
    var problems = sc.problems || [];
    if (prefs.surprise && problems.length && Math.random() < 0.75) {
      S.problem = problems[Math.floor(Math.random() * problems.length)];
    }
    S.problemDone = false;
    S.phaseIndex = 0;
    S.stepsRight = 0; S.stepsTotal = 0;
    S.qRight = 0; S.qTotal = 0;
    S.missed = [];
    S.segmentsDone = 0;

    runPhase(0);
  }

  function phaseCount() {
    // For the progress bar: how many screens of steps this flight will have.
    var n = S.scenario.phases.length;
    if (!S.problem) return n;
    var at = indexOfPhase(S.problem.atPhase);
    if (at < 0) return n;
    var then = S.problem.thenGoTo === "end" ? -1 : indexOfPhase(S.problem.thenGoTo);
    // Phases before the problem + the problem + everything flown after it.
    return at + 1 + (then < 0 ? 0 : n - then);
  }

  function header() {
    var pct = Math.min(100, Math.round(100 * S.segmentsDone / phaseCount()));
    return '<div class="topbar"><button class="icon-btn" id="quit">✕ Quit</button>' +
      '<div class="title">' + esc(S.plane.tail) + ' · ' + esc(S.scenario.title) +
      (S.vars.runway ? ' · Rwy ' + esc(S.vars.runway) : '') + '</div></div>' +
      '<div class="progress" aria-label="Flight progress"><div style="width:' + pct + '%"></div></div>';
  }

  function wireQuit() {
    document.getElementById("quit").onclick = function () {
      if (confirm("Quit this flight? Your score will be lost.")) showBriefing();
    };
  }

  // Start phase number i. Asks "what's next?" for every phase except the first.
  function runPhase(i) {
    S.phaseIndex = i;
    var phase = S.scenario.phases[i];
    if (i === 0) return beginSegment(phase);
    askNextPhase(phase, function () { beginSegment(phase); });
  }

  // Either fly the phase, or — if the surprise problem happens here — fly the problem instead.
  function beginSegment(phase) {
    if (S.problem && !S.problemDone && S.problem.atPhase === phase.id) {
      S.problemDone = true;
      S.inProblem = true;
      playSteps({ name: S.problem.name, situation: S.problem.situation, steps: S.problem.steps, isProblem: true });
    } else {
      S.inProblem = false;
      playSteps(phase);
    }
  }

  function afterSegment() {
    S.segmentsDone++;
    if (S.inProblem) {
      var next = S.problem.thenGoTo;
      if (!next || next === "end") return showResults();
      var idx = indexOfPhase(next);
      if (idx < 0) return showResults();
      return runPhase(idx);
    }
    if (S.phaseIndex + 1 >= S.scenario.phases.length) return showResults();
    runPhase(S.phaseIndex + 1);
  }

  function indexOfPhase(id) {
    var ps = S.scenario.phases;
    for (var i = 0; i < ps.length; i++) if (ps[i].id === id) return i;
    return -1;
  }

  /* ----- "What's the next phase of flight?" ----- */

  function askNextPhase(phase, then) {
    var names = [];
    S.scenario.phases.forEach(function (p) {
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
    var order = shuffleNotInOrder(steps.map(function (_, i) { return i; }));
    var done = [];          // { i, missed }
    var next = 0;           // index of the step we expect next
    var busy = false;

    function draw() {
      var finished = next >= steps.length;
      var doneHtml = done.map(function (d, n) {
        return '<li class="' + (d.missed ? "missed" : "") + '"><span class="num">' + (n + 1) + '</span><span>' +
          fill(steps[d.i].text) + '</span></li>';
      }).join("");

      var left = order.filter(function (i) { return !done.some(function (d) { return d.i === i; }); });

      render(
        header() +
        '<h2>' + (seg.isProblem ? "⚠️ " : "") + esc(seg.name) + '</h2>' +
        (seg.situation ? '<div class="card situation' + (seg.isProblem ? ' problem-card' : '') + '"><div class="label">' +
          (seg.isProblem ? "Problem!" : "Situation") + '</div>' + fill(seg.situation) + '</div>' : '') +
        (done.length ? '<ol class="done-list">' + doneHtml + '</ol>' : '') +
        (finished
          ? '<div class="card complete"><strong>' + (seg.isProblem ? "Handled ✓" : "Phase complete ✓") + '</strong>' +
            esc(seg.name) + ': ' + done.filter(function (d) { return !d.missed; }).length + ' of ' + steps.length + ' right</div>' +
            '<button class="big-btn primary" id="continue">Continue</button>'
          : '<div class="counter">Tap step ' + (next + 1) + ' of ' + steps.length + '</div>' +
            left.map(function (i) {
              return '<button class="big-btn step-btn" data-s="' + i + '">' + fill(steps[i].text) + '</button>';
            }).join(""))
      );
      wireQuit();

      if (finished) {
        S.lastName = seg.name;
        var c = document.getElementById("continue");
        c.onclick = afterSegment;
        c.scrollIntoView({ block: "end", behavior: "smooth" });
        return;
      }

      // Keep the buttons in view as the done list grows.
      var firstBtn = app.querySelector("[data-s]");
      if (done.length && firstBtn) {
        var r = firstBtn.getBoundingClientRect();
        if (r.top > window.innerHeight * 0.55) window.scrollTo(0, window.scrollY + r.top - 160);
      }

      on("[data-s]", function (el) {
        if (busy) return;
        var i = +el.dataset.s;
        S.stepsTotal++;
        if (i === next) {
          S.stepsRight++;
          busy = true;
          el.classList.add("right");
          setTimeout(function () {
            done.push({ i: i, missed: false });
            next++;
            busy = false;
            draw();
          }, 180);
        } else {
          busy = true;
          buzz();
          el.classList.add("wrong");
          var want = steps[next];
          S.missed.push({ phase: seg.name, text: fill(want.text), why: fill(want.why), raw: true });
          openSheet(
            '<p class="verdict">Not yet</p>' +
            '<p class="tapped">You tapped: ' + fill(steps[i].text) + '</p>' +
            '<div class="k">The next step is</div><div class="answer">' + fill(want.text) + '</div>' +
            (want.why ? '<div class="k">Why</div><p class="why">' + fill(want.why) + '</p>' : ''),
            function () {
              done.push({ i: next, missed: true });
              next++;
              busy = false;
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
    var total = S.stepsTotal + S.qTotal;
    var right = S.stepsRight + S.qRight;
    var pct = total ? Math.round(100 * right / total) : 0;
    var msg = pct >= 90 ? "Great flying!" : pct >= 70 ? "Good. Review your misses." : "Keep chair flying!";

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

    S.segmentsDone = phaseCount();
    render(
      header().replace("✕ Quit", "⌂ Home") +
      '<div class="score-ring"><div class="pct">' + pct + '%</div><div class="msg">' + msg + '</div></div>' +
      '<div class="stats">' +
      '<div class="card"><b>' + S.stepsRight + '/' + S.stepsTotal + '</b><span class="small">steps right</span></div>' +
      '<div class="card"><b>' + S.qRight + '/' + S.qTotal + '</b><span class="small">phases right</span></div>' +
      '</div>' + problemLine +
      (misses ? '<h3>Review what you missed</h3>' + misses
              : '<div class="card complete"><strong>No misses!</strong>Every step in the right order.</div>') +
      '<div style="height:8px"></div>' +
      '<button class="big-btn primary" id="again">Fly again</button>' +
      '<button class="big-btn secondary" id="change">Change airplane or scenario</button>'
    );
    document.getElementById("quit").onclick = showHome;
    document.getElementById("again").onclick = startFlight;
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
