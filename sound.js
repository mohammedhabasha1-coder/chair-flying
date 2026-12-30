/*
  CHAIR FLYING — sound.
  The engine is made by the browser (no sound files): it follows the throttle in the 3D view.
  Radio calls are recorded voice clips in voices/ (made by tools/make_voices.py), played through
  a radio filter with a click and a little static. A call with no clip is read by the phone's or
  computer's built-in voice instead. The pilot and Tower get different voices.
  If the browser can't do sound, everything here quietly does nothing.
*/
(function () {
  "use strict";

  var ctx = null, master = null, engineBus = null, engineFade = null, eng = null, noiseBuf = null;
  // Above idle the engine would drone on for a long time, so once a power setting has been held a
  // while it slowly gets quieter over FADE_OVER seconds: to FADE_TO of its normal volume after
  // FADE_AFTER seconds at full throttle (the takeoff and climb), to CRUISE_TO after OTHER_AFTER
  // seconds at cruise (about 4,800 RPM, crosswind and downwind), and to OTHER_TO after OTHER_AFTER
  // seconds at any other power (approach, about 3,500 RPM, and taxi power). At idle it stays at
  // full volume. Each time the power changes it first comes back up over FADE_BACK seconds.
  // (rpm here is 0 to 1: idle is 0.2, below IDLE_RPM; cruise is 0.75, between CRUISE_RPM and
  // FULL_RPM; full throttle is above FULL_RPM.)
  var FADE_AFTER = 8, OTHER_AFTER = 5, FADE_OVER = 6, FADE_TO = 0.3, CRUISE_TO = 0.5, OTHER_TO = 0.6, FADE_BACK = 3,
    FULL_RPM = 0.95, CRUISE_RPM = 0.65, IDLE_RPM = 0.25;
  var enabled = true, flying = false;
  var queue = [], talking = false, talkTimer = 0, talkGen = 0;
  var clips = null, clipFiles = {}, clipBuffers = {}, playing = null;   // the voice clips
  var radioIn = null, cockpitIn = null, staticGain = null;
  var speech = window.speechSynthesis || null;

  /* ---------------- set-up (must happen on a tap) ---------------- */

  // iPhones mute web sound when the ring/silent switch is on silent, unless the page says it's
  // playing media. Newer iPhones let us say so directly (audioSession); older ones switch over
  // while a (silent) audio file is playing, so one plays quietly on a loop during a flight.
  var keepAwake = null;
  function silentWav() {
    var n = 4410, b = new ArrayBuffer(44 + n * 2), v = new DataView(b), i;
    function str(o, s) { for (i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); }
    str(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); str(8, "WAVE"); str(12, "fmt ");
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, 44100, true); v.setUint32(28, 88200, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    str(36, "data"); v.setUint32(40, n * 2, true);
    return URL.createObjectURL(new Blob([b], { type: "audio/wav" }));
  }
  function mediaMode(on) {
    try { if (navigator.audioSession) navigator.audioSession.type = on ? "playback" : "auto"; } catch (e) {}
    if (!window.Audio || !window.Blob || !window.URL) return;
    if (on) {
      if (!keepAwake) {
        keepAwake = new Audio(silentWav());
        keepAwake.loop = true;
        keepAwake.setAttribute("playsinline", "");
      }
      var p = keepAwake.play();
      if (p && p.catch) p.catch(function () {});
    } else if (keepAwake) keepAwake.pause();
  }

  // Call from a tap (like Start flight): phones only allow sound to start after a tap.
  function unlock() {
    mediaMode(true);
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try { ctx = new AC(); } catch (e) { ctx = null; return; }
      master = ctx.createGain();
      master.gain.value = enabled ? 1 : 0;
      master.connect(ctx.destination);
      engineBus = ctx.createGain();
      engineBus.gain.value = 0;
      engineFade = ctx.createGain();
      engineFade.gain.value = 1;
      engineBus.connect(engineFade);
      engineFade.connect(master);
      // Two seconds of random noise, used for wind, exhaust and radio static.
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      buildEngine();
      buildRadio();
      loadClips();
    }
    if (ctx.state !== "running") ctx.resume();     // ("suspended", or "interrupted" on iPhones)
    // Phones also want the first spoken words to come from a tap: say nothing, quietly.
    if (speech && !unlock.spoke) {
      try { var u = new SpeechSynthesisUtterance(" "); u.volume = 0; speech.speak(u); } catch (e) {}
      unlock.spoke = true;
    }
  }

  function noise() {
    var n = ctx.createBufferSource();
    n.buffer = noiseBuf; n.loop = true;
    n.start(0, Math.random() * 1.5);
    return n;
  }

  /* ---------------- the engine ---------------- */

  // A Rotax 912 (4 cylinders, 4-stroke): it fires twice per turn of the crankshaft.
  // Idle about 1,400 RPM, full power about 5,500 RPM. The propeller turns 2.43 times slower.
  function buildEngine() {
    eng = {};
    // The engine note: a buzzy tone with lots of harmonics, plus a lower thump half as fast.
    var real = new Float32Array(24), imag = new Float32Array(24);
    for (var h = 1; h < 24; h++) imag[h] = (h % 2 ? 1 : 0.6) / Math.pow(h, 1.1);
    var wave = ctx.createPeriodicWave(real, imag);
    eng.fire = ctx.createOscillator(); eng.fire.setPeriodicWave(wave);
    eng.thump = ctx.createOscillator(); eng.thump.type = "triangle";
    eng.prop = ctx.createOscillator(); eng.prop.type = "sine";
    var gFire = ctx.createGain(); gFire.gain.value = 0.5;
    var gThump = ctx.createGain(); gThump.gain.value = 0.35;
    eng.gProp = ctx.createGain(); eng.gProp.gain.value = 0.3;

    // Roughness: the engine's loudness wobbles a little, like real firing pulses.
    var rough = noise(), roughLp = ctx.createBiquadFilter();
    roughLp.type = "lowpass"; roughLp.frequency.value = 25;
    var roughAmt = ctx.createGain(); roughAmt.gain.value = 0.6;
    eng.body = ctx.createGain(); eng.body.gain.value = 0.7;
    rough.connect(roughLp); roughLp.connect(roughAmt); roughAmt.connect(eng.body.gain);

    eng.fire.connect(gFire); eng.thump.connect(gThump);
    gFire.connect(eng.body); gThump.connect(eng.body);
    eng.prop.connect(eng.gProp);

    // Through a headset most of the high sound is gone: a low-pass filter that opens up with power.
    eng.lp = ctx.createBiquadFilter(); eng.lp.type = "lowpass"; eng.lp.Q.value = 0.7;
    eng.body.connect(eng.lp); eng.gProp.connect(eng.lp);
    eng.gTone = ctx.createGain(); eng.gTone.gain.value = 1;
    eng.lp.connect(eng.gTone); eng.gTone.connect(engineBus);

    // Wind and exhaust hiss.
    var hiss = noise();
    eng.hissBp = ctx.createBiquadFilter(); eng.hissBp.type = "bandpass"; eng.hissBp.Q.value = 0.6;
    eng.gHiss = ctx.createGain(); eng.gHiss.gain.value = 0;
    hiss.connect(eng.hissBp); eng.hissBp.connect(eng.gHiss); eng.gHiss.connect(engineBus);

    eng.fire.start(); eng.thump.start(); eng.prop.start();
    eng.last = -1; eng.lastRun = null;
    setEngine(0, false, true);
  }

  // rpm: 0 (stopped) to 1 (full power), as the 3D view works it out. running: false after an engine failure.
  function setEngine(rpm, running, now) {
    if (!eng) return;
    powerFade(!running || rpm < IDLE_RPM ? 0 : rpm > FULL_RPM ? 2 : rpm >= CRUISE_RPM ? 1 : 3);
    if (!now && Math.abs(rpm - eng.last) < 0.003 && running === eng.lastRun) return;
    eng.last = rpm; eng.lastRun = running;
    var t = ctx.currentTime, k = now ? 0.01 : 0.12;
    var x = Math.max(0, (rpm - 0.2) / 0.8),                 // 0 at idle, 1 at full power
      erpm = running ? 1400 + 4100 * x : rpm / 0.2 * 1100,  // a windmilling engine turns slowly
      fire = erpm / 60 * 2, propBlades = erpm / 2.43 / 60 * 2;
    eng.fire.frequency.setTargetAtTime(Math.max(5, fire), t, k);
    eng.thump.frequency.setTargetAtTime(Math.max(3, fire / 2), t, k);
    eng.prop.frequency.setTargetAtTime(Math.max(2, propBlades), t, k);
    eng.lp.frequency.setTargetAtTime(running ? 380 + 1500 * x : 200, t, k);
    eng.gTone.gain.setTargetAtTime(running ? 0.55 + 0.45 * x : 0, t, running ? k : 0.4);
    eng.gProp.gain.setTargetAtTime(0.15 + 0.35 * Math.min(1, rpm), t, k);
    eng.hissBp.frequency.setTargetAtTime(500 + 900 * Math.min(1, rpm), t, k);
    eng.gHiss.gain.setTargetAtTime(0.03 + 0.12 * Math.min(1, rpm), t, k);
  }

  // The power setting changed (level 0 = idle or engine off, 1 = cruise, 2 = full throttle,
  // 3 = any other power): bring the volume back up, then (above idle) schedule the slow fade.
  function powerFade(level, quick) {
    if (!engineFade || level === eng.level) return;
    eng.level = level;
    var t = ctx.currentTime, g = engineFade.gain, v = g.value;
    g.cancelScheduledValues(t);
    g.setValueAtTime(v, t);
    g.linearRampToValueAtTime(1, t + (quick ? 0.05 : FADE_BACK));
    if (level > 0) {
      var after = level === 2 ? FADE_AFTER : OTHER_AFTER;
      g.setValueAtTime(1, t + after);
      g.linearRampToValueAtTime(level === 2 ? FADE_TO : level === 1 ? CRUISE_TO : OTHER_TO, t + after + FADE_OVER);
    }
  }

  // Engine volume: quieter while someone is talking on the radio.
  function engineLevel() {
    if (!engineBus) return;
    var want = flying ? (talking ? 0.07 : 0.16) : 0;
    engineBus.gain.setTargetAtTime(want, ctx.currentTime, flying ? 0.25 : 0.15);
  }

  /* ---------------- the radio ---------------- */

  // What a radio does to a voice: only the middle of the sound gets through (no deep bass,
  // no crisp highs), it's squashed to an even loudness and slightly crunchy, with a faint hiss.
  function buildRadio() {
    radioIn = ctx.createGain();
    var hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 380; hp.Q.value = 0.7;
    var lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 2900; lp.Q.value = 0.9;
    var mid = ctx.createBiquadFilter(); mid.type = "peaking"; mid.frequency.value = 1700; mid.Q.value = 1; mid.gain.value = 5;
    var crunch = ctx.createWaveShaper(), curve = new Float32Array(1024), k = 3;
    for (var i = 0; i < curve.length; i++) { var x = i / 511.5 - 1; curve[i] = (1 + k) * x / (1 + k * Math.abs(x)) / (1 + k) * 1.6; }
    crunch.curve = curve;
    var comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -26; comp.ratio.value = 6; comp.attack.value = 0.003; comp.release.value = 0.15;
    var out = ctx.createGain(); out.gain.value = 0.9;
    radioIn.connect(hp); hp.connect(lp); lp.connect(mid); mid.connect(crunch); crunch.connect(comp);
    comp.connect(out); out.connect(master);
    // The faint hiss under a transmission.
    var hiss = noise(), bp = ctx.createBiquadFilter();
    bp.type = "bandpass"; bp.frequency.value = 2300; bp.Q.value = 0.5;
    staticGain = ctx.createGain(); staticGain.gain.value = 0;
    hiss.connect(bp); bp.connect(staticGain); staticGain.connect(master);
    // Callouts like "Gauges green" are said in the cockpit, heard through the intercom: a lighter filter.
    cockpitIn = ctx.createGain();
    var chp = ctx.createBiquadFilter(); chp.type = "highpass"; chp.frequency.value = 220;
    var clp = ctx.createBiquadFilter(); clp.type = "lowpass"; clp.frequency.value = 4500;
    var cout = ctx.createGain(); cout.gain.value = 0.95;
    cockpitIn.connect(chp); chp.connect(clp); clp.connect(cout); cout.connect(master);
  }

  // The list of clips (voices/index.json), then the clips themselves, fetched ahead of time.
  function loadClips() {
    if (!window.fetch) return;
    fetch("voices/index.json").then(function (r) { return r.ok ? r.json() : null; }).then(function (idx) {
      if (!idx) return;
      clips = idx;
      Object.keys(idx).forEach(function (k) { getClip(idx[k]); });
    }).catch(function () {});
  }
  // A download that fails is tried again a few times (a weak connection, or the server restarting).
  var RETRY = [400, 1200, 2500];
  function download(file, n) {
    return fetch("voices/" + file).then(function (r) {
      if (!r.ok) throw new Error("missing");
      return r.arrayBuffer();
    }).catch(function (e) {
      if (n >= RETRY.length) throw e;
      return new Promise(function (ok) { setTimeout(ok, RETRY[n]); }).then(function () { return download(file, n + 1); });
    });
  }
  function getClip(file) {
    if (!clipFiles[file]) {
      clipFiles[file] = download(file, 0);
      clipFiles[file].catch(function () { delete clipFiles[file]; });
    }
    return clipFiles[file];
  }
  // Turn a clip into sound the browser can play (once; then it's kept).
  function clipBuffer(file) {
    if (clipBuffers[file]) return Promise.resolve(clipBuffers[file]);
    return getClip(file).then(function (data) {
      return new Promise(function (ok, fail) {
        var p = ctx.decodeAudioData(data.slice(0), ok, fail);     // (older Safari only has the callback form)
        if (p && p.then) p.then(ok, fail);
      });
    }).then(function (buf) { clipBuffers[file] = buf; return buf; });
  }

  // Radio static: a click when the button is pressed, a short hiss, and the squelch at the end.
  function radioNoise(kind) {
    if (!ctx || !enabled) return;
    var t = ctx.currentTime, n = noise(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
    bp.type = "bandpass"; bp.frequency.value = kind === "end" ? 2600 : 1900; bp.Q.value = 0.8;
    n.connect(bp); bp.connect(g); g.connect(master);
    g.gain.setValueAtTime(0, t);
    if (kind === "start") {
      g.gain.linearRampToValueAtTime(0.35, t + 0.005);
      g.gain.linearRampToValueAtTime(0.08, t + 0.03);
      g.gain.linearRampToValueAtTime(0.0, t + 0.22);
    } else {
      g.gain.linearRampToValueAtTime(0.22, t + 0.01);
      g.gain.linearRampToValueAtTime(0.18, t + 0.12);
      g.gain.linearRampToValueAtTime(0.0, t + 0.2);
    }
    n.stop(t + 0.3);
  }

  // Say things the way pilots do: "two two seven alpha tango", "runway three six".
  var ALPHA = { A: "alpha", B: "bravo", C: "charlie", D: "delta", E: "echo", F: "foxtrot", G: "golf", H: "hotel",
    I: "india", J: "juliet", K: "kilo", L: "lima", M: "mike", N: "november", O: "oscar", P: "papa", Q: "quebec",
    R: "romeo", S: "sierra", T: "tango", U: "uniform", V: "victor", W: "whiskey", X: "x-ray", Y: "yankee", Z: "zulu" };
  var DIGIT = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "niner"];
  function digits(s) { return s.split("").map(function (c) { return DIGIT[+c]; }).join(" "); }
  function letters(s) { return s.split("").map(function (c) { return ALPHA[c]; }).join(" "); }
  function phrase(text) {
    return String(text)
      .replace(/\bN(\d+[A-Z]{0,2})\b/g, "N $1")                                      // N227AT -> November ...
      .replace(/\b(\d+)([A-Z]{1,2})\b/g, function (m, d, l) { return digits(d) + " " + letters(l); })
      .replace(/\bN (?=[a-z])/g, "November ")
      .replace(/\b(runway|number|Bravo|Alpha) (\d+)\b/gi, function (m, w, d) { return w + " " + digits(d); })
      .replace(/(\d),(\d{3})/g, "$1$2");
  }

  var voices = { pilot: null, tower: null };
  function pickVoices() {
    if (!speech) return;
    // English voices, without the joke voices some devices have (like "Bubbles" or "Zarvox").
    var silly = /albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|junior|ralph|kathy|fred/i;
    var all = speech.getVoices().filter(function (v) { return /^en(-|_|$)/i.test(v.lang) && !silly.test(v.name); });
    if (!all.length) return;
    var us = all.filter(function (v) { return /US/i.test(v.lang); });
    var list = us.length >= 2 ? us : all;
    // Prefer the better-sounding voices when the device has them.
    function score(v) { return (/natural|neural|premium|enhanced|google/i.test(v.name) ? 2 : 0) + (v.localService ? 1 : 0); }
    list = list.slice().sort(function (a, b) { return score(b) - score(a); });
    voices.pilot = list[0];
    voices.tower = list.filter(function (v) { return v !== voices.pilot; })[0] || list[0];
  }
  if (speech) {
    pickVoices();
    if ("onvoiceschanged" in speech) speech.onvoiceschanged = pickVoices;
  }

  // who: "pilot" or "tower" (on the radio), or "callout" (said out loud in the cockpit).
  function say(text, who) {
    if (!enabled || !text) return;
    var file = clips && clips[who + "|" + text];
    if (!file && !speech) return;
    queue.push({ text: phrase(text), who: who, file: file });
    if (!talking) nextLine();
  }

  // One call made of several recorded pieces (Holding Practice), or read by the device if there are none.
  // who "teacher" is the walk-through voice: plain, not on the radio. after() runs once it's been said.
  // rate: how fast, 1 = as recorded (the voice keeps its own pitch).
  // live: the speed can be changed while it plays (setRate), so it always goes through the browser's player.
  // begin(ms): told once the recordings are loaded, and in how many ms they start (what moves on the screen keeps time with them).
  function sayPieces(files, text, who, after, rate, live, begin) {
    if (!enabled || (!files && !speech)) { if (begin) begin(0); if (after) setTimeout(after, 1500); return; }
    queue.push({ text: text, who: who, files: files, after: after, rate: rate || 1, live: !!live, begin: begin });
    if (!talking) nextLine();
  }

  function nextLine() {
    var line = queue.shift();
    if (!line) { talking = false; engineLevel(); return; }
    talking = true; engineLevel();
    var radio = line.who === "pilot" || line.who === "tower", gen = talkGen;
    if (radio) radioNoise("start");
    var finished = false;
    function done() {
      if (finished || gen !== talkGen) return;      // (a line that was cut off finishing late)
      finished = true;
      clearTimeout(talkTimer);
      playing = null;
      if (radio) { radioNoise("end"); if (staticGain) { staticGain.gain.cancelScheduledValues(ctx.currentTime); staticGain.gain.setTargetAtTime(0, ctx.currentTime, 0.03); } }
      if (line.after) line.after();
      // A short gap before the next speaker, like on a real frequency.
      talkTimer = setTimeout(nextLine, queue.length ? 650 : 150);
    }
    // Faster or slower than recorded: played by the browser's own player, which keeps the voice's pitch.
    if (line.files && ctx && (line.rate !== 1 || line.live) && window.Audio) {
      var els = line.files.map(function (f) {
        var a = new Audio("voices/" + f);
        a.preservesPitch = a.mozPreservesPitch = a.webkitPreservesPitch = true;
        a.playbackRate = line.rate;
        return a;
      }), at = 0, stopped = false;
      var play = function () {
        if (stopped || finished || gen !== talkGen) return;
        var a = els[at];
        ctx.createMediaElementSource(a).connect(radio ? radioIn : line.who === "teacher" ? master : cockpitIn);
        a.onended = function () { at++; if (at < els.length) setTimeout(play, (100 + Math.random() * 120) / line.rate); else done(); };
        a.play().catch(done);
      };
      if (radio) staticGain.gain.setTargetAtTime(0.06, ctx.currentTime + 0.04, 0.1);
      playing = { onended: done, stop: function () { stopped = true; els.forEach(function (a) { a.pause(); }); },
        rate: function (r) { line.rate = r; els.forEach(function (a) { a.playbackRate = r; }); } };
      talkTimer = setTimeout(done, 90000);
      setTimeout(play, 140);
      return;
    }
    // Recorded pieces, through the radio filter, with a breath between them.
    if (line.files && ctx) {
      Promise.all(line.files.map(clipBuffer)).then(function (bufs) {
        if (finished || !talking || gen !== talkGen) return;
        var t = ctx.currentTime + 0.14, at = t, all = bufs.map(function (buf) {
          var src = ctx.createBufferSource();
          src.buffer = buf;
          src.connect(radio ? radioIn : line.who === "teacher" ? master : cockpitIn);
          src.start(at);
          at += buf.duration + 0.1 + Math.random() * 0.12;             // never quite the same twice
          return src;
        });
        if (line.begin) line.begin(140);
        playing = { onended: done, stop: function () { all.forEach(function (s) { s.stop(); }); } };
        var mine = playing;
        all[all.length - 1].onended = function () { if (mine.onended) mine.onended(); };
        // A bit more static than in the pattern (a Center far away), rising and falling a little.
        if (radio) for (var s = t - 0.1; s < at; s += 0.35) staticGain.gain.setTargetAtTime(0.05 + Math.random() * 0.025, s, 0.12);
        talkTimer = setTimeout(done, (at - t + 2) * 1000);
      }).catch(function () {
        if (finished || gen !== talkGen) return;
        if (line.begin) line.begin(0);
        // The walk-through keeps to its own voice: with no clip, a quiet pause to read the line, never the computer's voice.
        if (line.who === "teacher") talkTimer = setTimeout(done, 900 + line.text.split(" ").length * 420);
        else speakLine(line, done);
      });
      return;
    }
    // The recorded clip, through the radio filter.
    if (line.file && ctx) {
      clipBuffer(line.file).then(function (buf) {
        if (finished || !talking || gen !== talkGen) return;
        var src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(radio ? radioIn : cockpitIn);
        src.onended = done;
        var t = ctx.currentTime + (radio ? 0.14 : 0);
        if (radio) staticGain.gain.setTargetAtTime(0.035, t - 0.1, 0.02);
        src.start(t);
        playing = src;
        talkTimer = setTimeout(done, (buf.duration + 2) * 1000);
      }).catch(function () { if (!finished) speakLine(line, done); });
      return;
    }
    speakLine(line, done);
  }

  // No clip for this call: the device's own voice reads it.
  function speakLine(line, done) {
    if (!speech) return done();
    var radio = line.who === "pilot" || line.who === "tower";
    var u = new SpeechSynthesisUtterance(line.text);
    var v = line.who === "tower" ? voices.tower : voices.pilot;
    if (v) { u.voice = v; u.lang = v.lang; } else u.lang = "en-US";
    var same = voices.tower === voices.pilot;
    u.rate = (line.who === "tower" ? 1.15 : line.who === "teacher" ? 0.9 : 1.05) * (line.rate || 1);
    u.pitch = line.who === "tower" ? (same ? 0.8 : 0.92) : (same ? 1.15 : 1);
    u.onend = done; u.onerror = done;
    // Some browsers never say they've finished: move on after a generous wait.
    talkTimer = setTimeout(done, 2500 + line.text.length * 110);
    setTimeout(function () { if (talking) speech.speak(u); }, radio ? 180 : 0);
  }

  function stopTalking() {
    talkGen++;
    queue = [];
    clearTimeout(talkTimer);
    talking = false;
    if (playing) { try { playing.onended = null; playing.stop(); } catch (e) {} playing = null; }
    if (staticGain) { staticGain.gain.cancelScheduledValues(ctx.currentTime); staticGain.gain.setTargetAtTime(0, ctx.currentTime, 0.03); }
    if (speech) speech.cancel();
  }

  /* ---------------- what the game calls ---------------- */

  window.ChairFlyingSound = {
    unlock: unlock,
    // Turn all sound on or off (the speaker button).
    setEnabled: function (on) {
      enabled = !!on;
      if (master) master.gain.setTargetAtTime(enabled ? 1 : 0, ctx.currentTime, 0.05);
      if (!enabled) stopTalking();
    },
    // A flight starts or ends: the engine runs only while flying.
    flying: function (on) {
      flying = !!on;
      if (!on) { stopTalking(); if (eng) powerFade(0, true); }
      engineLevel();
      // Between flights, let the sound system sleep (saves battery) once the engine has faded out.
      if (ctx) {
        if (on) ctx.resume();
        else setTimeout(function () { if (!flying && ctx.state === "running") ctx.suspend(); }, 800);
      }
      if (!on) mediaMode(false);
    },
    engine: setEngine,
    // Stop any radio call that's playing (e.g. when you go back a step).
    hush: function () { stopTalking(); engineLevel(); },
    say: say,
    sayPieces: sayPieces,
    // A new speed for the line that is playing now (and the rest of its pieces), right away.
    setRate: function (r) { if (playing && playing.rate) playing.rate(r); },
    fetchClips: function (files) { files.forEach(getClip); },
    // Said, and not likely to be said again soon: let go of the unpacked sound (the download is kept), so a long talk doesn't fill the memory.
    forget: function (file) { delete clipBuffers[file]; },
    // The oil tank's gurgle, when the propeller has been turned long enough: a run of soft bubbles.
    gurgle: function () {
      if (!ctx || !enabled || ctx.state !== "running") return;
      var t = ctx.currentTime + 0.05, lp = ctx.createBiquadFilter(), i; lp.type = "lowpass"; lp.frequency.value = 900; lp.connect(master);
      for (i = 0; i < 17; i++) {
        var o = ctx.createOscillator(), g = ctx.createGain(), f = 120 + Math.random() * 150, d = 0.055 + Math.random() * 0.06;
        o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * (1.6 + Math.random() * 0.7), t + d);
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.16 * Math.min(1, (i + 3) / 6) * Math.min(1, (18 - i) / 6), t + 0.012); g.gain.exponentialRampToValueAtTime(0.0008, t + d);
        o.connect(g); g.connect(lp); o.start(t); o.stop(t + d + 0.02); t += d * (0.7 + Math.random() * 0.9);
      }
    },
    // Read a step's words and say the radio part, if it has one.
    // 'Radio: "..."' and 'Read back: "..."' are the pilot; 'Tower: "..."' is Tower; 'Say "..."' is a callout.
    _state: function () {   // for testing only
      return { ctx: ctx && ctx.state, enabled: enabled, flying: flying, rpm: eng && eng.last, running: eng && eng.lastRun,
        bus: engineBus && engineBus.gain.value, fade: engineFade && engineFade.gain.value, fire: eng && eng.fire.frequency.value,
        clips: clips ? Object.keys(clips).length : 0, decoded: Object.keys(clipBuffers).length, playing: !!playing };
    },
    sayFromText: function (text, onlyTower) {
      var m;
      text = String(text || "");
      if (!onlyTower) {
        if ((m = /^(?:Radio|Read back):\s*"(.+)"\s*$/.exec(text))) say(m[1], "pilot");
        else if ((m = /^Say\s*"(.+)"\s*$/.exec(text))) say(m[1], "callout");
      }
      var re = /(?:Tower|Ground):\s*"([^"]+)"/g;
      while ((m = re.exec(text))) say(m[1], "tower");
    }
  };

  // Quiet when the app is in the background; back on when it comes back.
  document.addEventListener("visibilitychange", function () {
    if (!ctx) return;
    if (document.hidden) { stopTalking(); ctx.suspend(); if (keepAwake) keepAwake.pause(); }
    else if (flying) ctx.resume();
  });
  // Phones can pause the sound on their own (a call, another app, coming back to the app) and
  // only let it start again from a tap: so during a flight, any tap starts it again if needed.
  ["pointerdown", "touchend", "keydown"].forEach(function (ev) {
    document.addEventListener(ev, function () {
      if (!flying || !enabled || !ctx) return;
      if (ctx.state !== "running") ctx.resume();
      if (keepAwake && keepAwake.paused) mediaMode(true);
    }, true);
  });
})();
