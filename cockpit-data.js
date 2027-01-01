/*
  CHAIR FLYING - the cockpit half of the preflight: the words and the steps.
  Safe to edit: change the wording of a step, or a radio call. If you change a call in CALLS, run
  tools/make_cockpit_voices.py again so the voice matches (the recordings are in voices/cockpit/).

  Steps follow the school's Pipistrel Normal Checklist (School Copy), page 2, plus the power-up part
  of page 1. In each step:
    t     what to do                        why   the small print under it
    view  where to look (VIEWS in cockpit.js, or a place from scene.js's closeSpots)
    hi    what lights up in yellow there (a part of the panel or a screen, a lever, a place in the cabin, or
          "sight-..." for something outside)
    near  true: go right up to what's lit (or a list: go up to those parts)
    tag   its name on the light, if NAMES in cockpit.js doesn't say it well enough ({ id: name } for one of several)
    first [{ view, hi, tag, near, s }]: parts to look at before that, s seconds each
    wide  { view, hi, tag }: one more look at the end, on a wide screen only (two instruments side by side: too small on a phone)
    ok    is it done? (A = the airplane, C = the trainer). No ok = you tap "Checked".
    hold  true: it doesn't move on by itself. Checked wakes up once ok is true; until then it says need (what's missing)
    mend  something to put right first ({ view, hi, tag, near }, or null): the light goes there till it is
    part  what to look at now, once a tap has changed the screen (the same, or null: the step's own part)
    look  true: the airplane stands still at the hold short line until you tap "Final is clear"
    lev   the levers it shows: t throttle, c choke, f flaps, p parking brake, v fuel valve, b brakes to hold
    taxi  where you should stop: "call" (where the tower sees you), "runup", "hold" or "lined" (the lit line ends there)
    go    what "Do it for me" does
    list  the letters of a briefing: [letter, word], one for each part it looks at. The one it's at is lit
    film  (in first) ["low" or "high", which part]: a part of the takeoff briefing's films (film.js), with who and cap written under it
    tell  the voice guide's lines: one for each part it looks at (its first ones, then its own), null = nothing said there.
          After changing one, run tools/make_preflight_voices.py: a step with a line that isn't recorded stays silent
    say   a radio call from CALLS (you pick it out of three, then it goes out on the radio you're set to)
    live  a line that keeps updating        fast  show the "faster" button
    quick how many times faster the time runs while you wait (0: not waiting): the airplane's minutes pass in about 10 seconds
*/
(function () {
  "use strict";

  // {callsign} and the words of the day (DAYS) are filled in. [ ... ] around this list is read by the voice maker.
  var CALLS = /*CALLS*/{
    "atis":   { "who": "atis",   "text": "McKinney Tower information {Info}, {time} zulu. Wind {wind} knots. Visibility one zero statute miles. {sky}. Temperature {temp}, dew point {dew}. Altimeter {alt}. Visual approach runway {rwy} in use. Landing and departing runway {rwy}. {notams}. Advise on initial contact, you have information {Info}." },
    "gnd":    { "who": "pilot",  "text": "McKinney Ground, {callsign}, at the north hangars with information {Info}, ready to taxi." },
    "gnd-r":  { "who": "ground", "text": "{callsign}, McKinney Ground, runway {rwy}, taxi via {route}." },
    "gnd-b":  { "who": "pilot",  "text": "Runway {rwy}, taxi via {route}, {callsign}." },
    "twr":    { "who": "pilot",  "text": "McKinney Tower, {callsign}, holding short of runway {rwy} at {hold}, ready for departure." },
    "twr-r":  { "who": "tower",  "text": "{callsign}, McKinney Tower, wind {wind}, runway {rwy}, line up and wait." },
    "twr-b":  { "who": "pilot",  "text": "Runway {rwy}, line up and wait, {callsign}." },
    "prop":   { "who": "pilot",  "text": "Clear prop!" }
  }/*END*/;

  // Ground's clearance for each runway, the way the user taxis from the north hangars (31 Dec 2026). route: as it's said. first and then: the same
  // taxiways up to the run-up and after it. The yellow line, the steps and the turns all come from these (taxiOut in scene.js), so change them
  // together, and run the voice maker again. None of them may use a taxiway that a day's ATIS (DAYS) says is closed.
  // The run-up is just short of the first taxiway in then. For runway 18 that place is a guess: the user hasn't said where it is.
  var ROUTES = /*ROUTES*/{
    "18": { "route": "Alpha, Alpha 1, Bravo, Bravo 1", "first": "Alpha", "then": "Alpha 1, Bravo, Bravo 1" },
    "36": { "route": "Alpha, Alpha 3, Bravo, Alpha 5 for the run-up, then Alpha 6, Bravo, Bravo 7", "first": "Alpha, Alpha 3, Bravo, Alpha 5", "then": "Alpha 6, Bravo, Bravo 7" }
  }/*END*/;

  // The versions of the day, taken in turn (cockpit.js, begin): two for each runway. qnh = the altimeter setting in hundredths, oat = the
  // temperature in Fahrenheit. The weather is from real McKinney reports (Dec 2026); 18a is the ATIS the user heard on 30 Dec 2026, 18b the one in a video.
  var DAYS = /*DAYS*/{
    "36a": { "id": "36a", "rwy": "36", "Info": "Kilo", "time": "one eight five three", "wind": "three six zero at niner", "sky": "Sky clear below one two thousand", "temp": "one three", "dew": "minus one", "alt": "three zero three seven", "notams": "Use caution for bird activity on and in the vicinity of the airport", "hold": "Bravo 7", "hdg": 359, "qnh": 3037, "oat": 55 },
    "18a": { "id": "18a", "rwy": "18", "Info": "Romeo", "time": "zero zero five three", "wind": "one four zero at seven", "sky": "Sky clear below one two thousand", "temp": "one one", "dew": "minus two", "alt": "three zero one one", "notams": "Taxiway Bravo five closed between taxiway Alpha and Bravo. Taxiway Alpha closed between taxiway Bravo five and taxiway Alpha four. Use caution for bird activity on and in the vicinity of the airport", "hold": "Bravo 1", "hdg": 179, "qnh": 3011, "oat": 52 },
    "36b": { "id": "36b", "rwy": "36", "Info": "Golf", "time": "two one five three", "wind": "three three zero at one zero", "sky": "Sky clear below one two thousand", "temp": "one four", "dew": "minus two", "alt": "three zero one seven", "notams": "Runway one eight ILS DME unserviceable. Use caution for bird activity on and in the vicinity of the airport", "hold": "Bravo 7", "hdg": 359, "qnh": 3017, "oat": 57 },
    "18b": { "id": "18b", "rwy": "18", "Info": "Bravo", "time": "one four five three", "wind": "one three zero at seven, gust one five", "sky": "Ceiling four thousand one hundred overcast", "temp": "minus one", "dew": "minus one one", "alt": "three zero four five", "notams": "Runway one eight ILS DME unserviceable. Taxiway Bravo six closed. Taxiway Bravo closed south of taxiway Bravo five", "hold": "Bravo 1", "hdg": 179, "qnh": 3045, "oat": 30 }
  }/*END*/;

  // The ATIS steps' bonus: both COMs at once
  function onTwo(A) { return A.both && A.mic === 1 && A.com2.act === 119925; }
  var BOTH = { ask: "Can I hear both radios at once?", title: "Hear COM 1 and COM 2 together",
    text: ["After you set the ATIS frequency, you can turn on COM 2 and hear both radios at the same time.",
      "Make 119.925 active on COM 2, then touch COM on the G3X. A second arrow, 2, lights up on the other side. Now the ATIS plays on COM 2 while you talk and listen on COM 1.",
      "Touch COM again to hear only COM 1."],
    stop: function (A) { return { view: "g3x", hi: ["g3x-both"], near: true, tag: A.both ? "Both are on" : "Touch COM for both" }; }, go: "Set it up for me", undo: "Back to the ATIS on COM 1", on: onTwo,
    set: function (A, on) {
      function to(c, f) { if (c.act !== f) { c.sby = c.act; c.act = f; } }
      A.mic = 1; A.both = on; A.com2.vol = A.com1.vol = true;
      if (on) { to(A.com2, 119925); if (A.com1.act === 119925) { A.com1.act = A.com1.sby === 119925 ? 121875 : A.com1.sby; A.com1.sby = 119925; } } else to(A.com1, 119925);
    }, tell: ["Yes. Put the ATIS on COM two, then touch COM on the big screen. A second arrow lights up, and you hear both radios."] };

  function near(a, b, d) { return Math.abs(a - b) <= d; }
  function f(n) { return Math.round(n); }
  // How many times faster the time has to run for the oil to be at t degrees in about 10 seconds (0: no wait, or the engine is off)
  function warming(A, t) {
    var e = A.eng, r = Math.max(0, Math.min(1, (e.rpm - 1400) / 4100)), to = 178 + 38 * r;                  // (the same sums as in avionics.js, tick)
    return !e.on || e.oilt >= t ? 0 : Math.max(1, 26 / (0.7 + r) * Math.log((to - e.oilt) / (to - t)));
  }
  function out(A) { return !A.bat30 ? "BAT 30" : !A.gen25 ? "GEN 25" : Object.keys(A.brk).filter(function (k) { return !A.brk[k]; })[0]; }      // (the first breaker that's out)
  function allIn(A) { return !out(A); }
  // (where that breaker is)
  function unmade(A) {
    var o = out(A), big = o === "BAT 30" ? "b30" : o === "GEN 25" ? "b25" : "";
    return o ? { view: big ? "master" : "breakers", hi: [big || "brk-" + o], near: true, tag: o + " breaker: push it in" } : null;
  }
  // The G3X's volts and fuel: on the engine page once the screen is split. Another page there, or a window? Then first the way back to it.
  function eng(A, id, tag) {
    var G = window.ChairFlyingG3X, w = !A.split ? "" : G ? G.where(A) : (A.mfd || "eng") === "eng" ? "" : "fuel";
    if (!A.split) return null;
    return w === "win" ? { view: "g3x", hi: ["g3x-back"], near: ["g3x-split", "g3x-back"], tag: "BACK: closes this window" } : w === "other" ? { view: "g3x", hi: ["g3m-bar"], near: ["g3x-split", "g3m-bar"], tag: "Touch the bar, then Engine" } : w ? { view: "g3x", hi: ["mfd-eng"], near: ["g3x-split", "mfd-eng"], tag: "Touch this: the engine page" } : { view: "g3x", hi: [id], near: true, tag: tag };
  }
  function engUp(A) { var G = window.ChairFlyingG3X; return A.split && (G ? !G.where(A) : (A.mfd || "eng") === "eng"); }      // (is it to be seen?)
  function showEng(A) { var G = window.ChairFlyingG3X; if (G) G.show(A, "eng"); A.split = true; A.mfd = "eng"; }
  function volts(A) { return eng(A, "ref-volts"); }
  function pushIn(A) { A.bat30 = A.gen25 = true; Object.keys(A.brk).forEach(function (k) { A.brk[k] = true; }); }

  var SECTIONS = [
    { id: "power", name: "Power up and screens", steps: [
      { t: "Ignition key OFF, green switches OFF, breakers in", first: [{ view: "master", hi: ["key"], near: true }, { view: "switches", hi: ["rockers"], near: true }, { view: "breakers", hi: ["breakers"], near: true }, { view: "master", hi: ["b30", "b25"], near: true }], view: "switches", hi: ["key", "rockers", "breakers"],
        why: "With the key OFF the engine shouldn't fire. With the switches off nothing drains the battery when the master comes on. A breaker that's out shows a white collar. In the real airplane, ask your instructor why it popped before it goes back in. Here, tap it.",
        tell: ["Now the cockpit. Check that the ignition key is off.", "The green switches are all off.", "The circuit breakers are all in.", "And so are the two big ones.", null] },
      { t: "MASTER BAT: ON", view: "master", hi: ["bat"], near: true, ok: function (A) { return A.bat; }, go: function (A) { A.bat = true; },
        why: "The battery powers the panel. In this panel there's no separate avionics switch, so the screens wake up with the battery.",
        tell: ["Turn on the battery switch. The screens wake up with it."] },
      { t: "MASTER GEN: ON", view: "master", hi: ["gen"], near: true, ok: function (A) { return A.gen; }, go: function (A) { A.gen = true; },
        why: "The generator (alternator) switch. It can't make power until the engine turns.",
        tell: ["Now turn on the generator switch. It can't make power until the engine turns."] },
      { t: "GEN FAIL light: ON", view: "master", hi: ["lamp-gen"], near: true,
        why: "It should be lit now: the engine isn't running, so the generator isn't charging. This also proves the bulb works.",
        tell: ["The generator fail light should be on, because the engine isn't running yet."] },
      { t: "Watch the screens come up", view: "all", hi: ["g3x", "g5", "gnc", "gnx", "gtr"], hold: true, mend: function (A) { return !A.bat ? { view: "master", hi: ["bat"], near: true } : unmade(A); }, need: function (A) { return !A.bat ? "MASTER BAT is off" : out(A) ? out(A) + " breaker is out: push it in" : "Wait for the screens"; }, live: function (A) { var s = Math.ceil(window.ChairFlyingAvionics.darkLeft(A)); return !A.power ? "No power" : s > 0 ? "Dark for now: the first ones light up in " + s + " s" : A.up.g3x > 9 && A.up.gnx > 9 ? "The screens are up" : "Starting up"; }, ok: function (A) { return allIn(A) && A.up.g3x > 9 && A.up.gnx > 9; }, go: function (A) { A.bat = true; pushIn(A); ["g3x", "g5", "gnc", "gtr", "gnx", "gmc", "ahrs"].forEach(function (k) { A.up[k] = Math.max(A.up[k], 9.5); }); },
        why: "They stay dark for about 10 seconds after the battery comes on. The radios are first, then the G5, then the G3X and the GPS. The G5 and the G3X keep lining up their attitude sensors for a while, so don't move the airplane.",
        tell: ["Now let the screens come up. Don't move the airplane while they line themselves up."] },
      { t: "G3X: read the database page, touch Continue", first: [{ view: "g3x", hi: ["ref-dates"], near: true, tag: "Databases: none may have expired", s: 3.4 }], view: "g3x", hi: ["g3x-accept"], ok: function (A) { return A.g3xOk; }, go: function (A) { A.up.g3x = Math.max(9.5, A.up.g3x); A.g3xOk = true; },
        why: "Check the databases are in date.",
        tell: ["On the G3X, check that the databases are in date.", "Then touch Continue."] },
      { t: "GNX 375: check its databases, touch Continue", view: "gnx", hi: ["gnx-continue"], ok: function (A) { return A.gnx.page !== "start"; }, go: function (A) { A.up.gnx = Math.max(9.5, A.up.gnx); A.gnx.page = "test"; },
        why: "The next page is the instrument test: the GPS sends a made-up signal to the G3X and the G5.",
        tell: ["Now the GPS. Check its databases too, and touch Continue."] },
      { t: "Instrument test: does the G3X match the GPS?", view: "g3x", hi: ["g3x"], tag: "Tap a line and look here", test: true,
        why: "Tap each line. It rings the spot on the G3X where it has to show.",
        tell: ["This is the instrument test. The GPS sends a made up signal. Tap each line, and check that the G3X shows the same."] },
      { t: "GNX 375: touch Continue to end the test", view: "gnx", hi: ["gnx-continue"], ok: function (A) { return A.gnx.page === "home" || A.gnx.page === "xpdr"; }, go: function (A) { A.gnx.page = "home"; },
        why: "The test picture goes away. Never fly with it still up: it isn't real guidance.",
        tell: ["Touch Continue to end the test. Never fly with it still up, because it isn't real guidance."] },
      { t: "Attitude and heading: no red X, no ALIGN", first: [{ view: "g3x", hi: ["ref-att"], near: true, tag: "G3X: level, heading, altitude", s: 3 }], view: "g5", hi: ["g5"], tag: "G5: it should say the same", wide: { view: "flight", hi: ["g3x", "g5"] },
        hold: true, need: "Wait for ALIGN to go away", ok: function (A) { return A.up.ahrs > 27; }, go: function (A) { A.up.ahrs = 30; A.up.g5 = 30; },
        why: "The G3X and G5 should agree with each other: wings level, same heading, same altitude.",
        tell: ["Look at the attitude and heading. No red X, and wings level.", "The G5 should say the same."] },
      { t: "Voltmeter: 12 to 14 volts", view: "g3x", hi: ["g3x-split", "ref-volts"], near: true, part: volts, ok: function (A) { return engUp(A); }, go: showEng, hold: true, need: "Touch Split first",
        why: "Touch Split at the top right of the G3X: the engine page opens beside the flight screen (if another page is there, touch the bar at the bottom right and choose Engine). On the battery alone you want at least 12 volts. Touch Full to go back.",
        tell: ["Now the voltmeter. Touch Split, and look for twelve to fourteen volts."] },
      { t: "Fuel quantity: check", view: "g3x", hi: ["ref-fuel"], near: true, part: function (A) { return eng(A, "ref-fuel"); }, live: function (A) { return "Fuel: " + A.fuel.toFixed(1) + " gal"; }, go: function (A) { var G = window.ChairFlyingG3X; if (G) G.closeAll(A); A.split = false; },
        why: "The gauge is on the engine strip. Compare it with what you saw in the tank.",
        tell: ["And the fuel quantity. Compare it with what you saw in the tank."] }
    ] },
    { id: "start", name: "Starting Engine", steps: [
      { t: "Parking brake: engage", lev: "p", view: "brakelever", hi: ["brakelever"], ok: function (A) { return A.brake; }, go: function (A) { A.brake = true; }, why: "The airplane must not roll when the engine catches.",
        tell: ["Now we start the engine. First, set the parking brake, so the airplane can't roll."] },
      { t: "Fuel valve: open", lev: "v", view: "c-valve", hi: ["valve"], ok: function (A) { return A.valve; }, go: function (A) { A.valve = true; }, why: "The red lever points straight ahead when it's open. Closed, the engine runs only on what's left in the line.",
        tell: ["Open the fuel valve. The red lever points straight ahead."] },
      { t: "Choke: full on (cold engine)", lev: "c", view: "choke", hi: ["choke"], tag: "Choke: back is ON", ok: function (A) { return A.choke > 0.9; }, go: function (A) { A.choke = 1; }, why: "A cold Rotax needs a rich mixture. Leave the choke off if it's warm.",
        tell: ["The engine is cold, so pull the choke all the way on."] },
      { t: "Throttle: open about 10 mm", lev: "t", view: "throttle", hi: ["throttle"], tag: "Throttle: forward for more", ok: function (A) { return A.thr >= 0.05 && A.thr <= 0.22; }, go: function (A) { A.thr = 0.1; }, why: "Just off the stop. Too far open and it jumps to high RPM with no oil pressure yet.",
        tell: ["Open the throttle a little, about ten millimeters."] },
      { t: "Oil pressure indication: available", view: "g3x", hi: ["ref-oilp"], near: true, why: "Find OIL PSI on the strip now. It reads zero, so its label flashes red. It's the first thing you look at once the engine runs.",
        tell: ["Find the oil pressure. It's the first thing you look at once the engine runs."] },
      { t: "Ignition key: BOTH", view: "master", hi: ["key"], near: true, ok: function (A) { return A.key === "BOTH" || A.key === "START"; }, go: function (A) { A.key = "BOTH"; }, why: "Tap the key to turn it. Both ignition circuits on.",
        tell: ["Turn the ignition key to both."] },
      { t: "Propeller area clear: call \"Clear prop!\"", view: "ahead", hi: ["sight-prop"], tag: "Propeller area: nobody near it", sweep: true, call: "prop", why: "Look left, ahead and right first, then call it out loud.",
        tell: ["Look left, ahead, and right. Nobody near the propeller? Then call it out loud."] },
      { t: "Key to START, hold until it runs", view: "master", hi: ["key"], near: true, pop: "key", ok: function (A) { return A.eng.on && A.eng.rpm > 1100 && A.key !== "START"; }, go: function (A) { A.key = "BOTH"; A.valve = true; A.choke = Math.max(A.choke, 0.6); A.thr = Math.min(Math.max(A.thr, 0.06), 0.2); A.eng.on = true; A.eng.rpm = 1300; },
        why: "Hold START and let go as soon as it fires. No more than 10 seconds at a time.",
        tell: ["Turn the key to start, and let go as soon as the engine runs. Ten seconds at most."] },
      { t: "Oil pressure: up into the green", view: "g3x", hi: ["ref-oilp"], near: true, hold: true, need: "Wait for the pressure", ok: function (A) { return A.eng.oilp > 25; }, live: function (A) { return "Oil pressure: " + f(A.eng.oilp) + " psi"; }, why: "POH: if it isn't rising within 30 seconds (about 60 in very cold weather), shut down. Cold oil reads high, even yellow, and comes down as it warms.",
        tell: ["Now watch the oil pressure come up. If it doesn't rise within thirty seconds, shut the engine down."] },
      { t: "Throttle: 2000 RPM, about 2 minutes", lev: "t", first: [{ view: "throttle", hi: ["throttle"], s: 1.5 }], view: "g3x", hi: ["ref-rpm"], near: true, tag: "RPM: 2000", warm: true, quick: function (A) { return near(A.eng.rpm, 2000, 160) && A.eng.warm < 120 ? 12 : 0; }, ok: function (A) { return near(A.eng.rpm, 2000, 160) && A.eng.warm >= 120; }, go: function (A) { A.thr = 0.118; A.eng.ran += Math.max(0, 120 - A.eng.warm); A.eng.warm = 120; },
        live: function (A) { return A.eng.warm < 120 && !near(A.eng.rpm, 2000, 160) ? "RPM " + f(A.eng.rpm / 10) * 10 + ": set 2000 and the time runs" : "RPM " + f(A.eng.rpm / 10) * 10 + " · warm-up " + f(A.eng.warm) + " s of 120"; }, why: "Gentle warm-up. In the airplane this takes two minutes. Here they pass in 10 seconds, once you're at 2000 RPM.",
        tell: ["Now set the throttle.", "Two thousand RPM, for about two minutes, to warm up gently."] },
      { t: "Choke: slowly close", lev: "c", view: "choke", hi: ["choke"], tag: "Choke: forward is OFF", ok: function (A) { return A.choke < 0.05; }, go: function (A) { A.choke = 0; }, why: "Ease it off as the engine smooths out.",
        tell: ["Slowly close the choke, as the engine smooths out."] },
      { t: "Throttle: 2500 RPM", lev: "t", first: [{ view: "throttle", hi: ["throttle"], s: 1.5 }], view: "g3x", hi: ["ref-rpm"], near: true, tag: "RPM: 2500", ok: function (A) { return near(A.eng.rpm, 2500, 150); }, go: function (A) { A.thr = 0.234; }, live: function (A) { return "RPM " + f(A.eng.rpm / 10) * 10; }, why: "Carry on warming at 2500.",
        tell: ["Then a little more throttle.", "Twenty five hundred RPM, to carry on warming up."] },
      { t: "GEN FAIL light: OFF, ammeter charging", lev: "t", first: [{ view: "master", hi: ["lamp-gen"], near: true, s: 2.6 }], view: "g3x", hi: ["g3x-split", "ref-volts"], near: true, part: volts, hold: true, need: "Wait for the light to go out", ok: function (A) { return A.power && !A.genFail; }, go: function (A) { A.gen = true; A.gen25 = true; showEng(A); A.thr = Math.max(A.thr, 0.234); }, live: function (A) { return A.volts.toFixed(1) + " V · " + (A.amps > 0 ? "+" : "") + A.amps.toFixed(1) + " A"; }, why: "The generator has taken over: volts go up to about 14 and the amps turn positive. Touch Split, then Engine, to see both on the G3X. Below about 1600 RPM the light can come back on. That's normal: add a little power.",
        tell: ["The generator fail light should go out.", "And the volts go up to about fourteen. The generator has taken over."] },
      { t: "NAV/AC LIGHT: ON", view: "switches", hi: ["r-nav"], near: true, ok: function (A) { return A.rock.nav; }, go: function (A) { A.rock.nav = true; }, why: "Others can see the airplane is alive.",
        tell: ["Turn on the nav lights, so others can see that the airplane is running."] }
    ] },
    { id: "before", name: "Before Taxiing", steps: [
      { t: "Flaps: 0", lev: "f", view: "c-flaps", hi: ["c-flaps"], ok: function (A) { return A.flaps === 0; }, go: function (A) { A.flaps = 0; }, why: "Up for taxi.",
        tell: ["Before you taxi, check that the flaps are at zero."] },
      { t: "COM 1: tune McKinney ATIS, 119.925", words: true, view: "gtr", hi: ["gtr-tune", "gtr-swap"], ok: function (A, C) { return A.com1.act === 119925 || onTwo(A) || (A.mic === 2 && A.com2.act === 119925); }, go: function (A) { A.com1.sby = A.com1.act; A.com1.act = 119925; },
        why: "COM 1 is the bottom radio. Turn TUNE to put 119.925 in standby, then press the arrows to make it active. Or touch STBY on the G3X, type it and touch XFER.",
        tell: ["Now get the weather. Tune the ATIS on COM one. Turn the knob to set it in standby, then press the arrows."] },
      { t: "Listen to the ATIS", words: true, view: "gtr", hi: ["ref-com1"], tag: "COM 1 on the ATIS", on2: { view: "gnc", hi: ["ref-com2"], tag: "COM 2 on the ATIS" }, bonus: BOTH, ok: function (A, C) { return C.heard; }, go: function (A, C) { C.heard = true; }, why: "Write down the letter, the wind, the runway and the altimeter. It repeats.",
        tell: ["Listen for the information letter, the wind, the runway, and the altimeter setting."] },
      { t: "What did the ATIS say?", words: true, view: "gtr", hi: ["ref-com1"], tag: "The ATIS is on COM 1", on2: { view: "gnc", hi: ["ref-com2"], tag: "The ATIS is on COM 2" }, bonus: BOTH, quiz: true, why: "Not sure? Tune back to 119.925 and listen again.",
        tell: ["What did the ATIS say? Pick the letter, the runway and the altimeter."] },
      // (The user's own SAFETY. The F is usually the fire extinguisher; these airplanes have none, so here it's the flight controls)
      { t: "Passenger briefing: SAFETY", list: [["S", "Seat belts"], ["A", "Air vents"], ["F", "Flight controls"], ["E", "Exits"], ["T", "Talking"], ["Y", "Your questions"]],
        first: [{ view: "c-belts", hi: ["c-belts"], tag: "Seat belts: on and tight", s: 4 }, { view: "c-vent", hi: ["c-vent"], tag: "Air vent: turn the knob", s: 4 }, { view: "c-controls", hi: ["c-controls"], tag: "Keep your legs clear of the stick", s: 10 }, { view: "handle-in-R", hi: ["handle-in-R"], tag: "Exit: handle to OPEN, push the door up", s: 5 }, { view: "gtr", hi: ["gtr"], tag: "Quiet when it's busy, and on radio calls", s: 4 }],
        view: "c-right", hi: ["c-right"], tag: "Any questions?", why: "Say it out loud, also to your instructor. The engine is running, so only explain the doors: they stay shut. Pointing out traffic is always fine.",
        tell: ["Now brief your passenger. S is for seat belts, on and tight.", "A is for air vents. Turn the knob in the window for fresh air.", "F is for flight controls. Keep your legs out of their way. This is how far they move.", "E is for exits. Turn the handle to open, and push the door up. If it's jammed, break out the window.", "T is for talking. None during taxi, takeoff, landing, or radio calls.", "And Y is for your questions."] },
      { t: "Set the altimeter: {altnum}", view: "g3x", hi: ["g3x-baro"], near: true, ok: function (A, C) { return A.baro === C.day.qnh; }, go: function (A, C) { C.setBaro(C.day.qnh); },
        why: "Touch the setting under the altitude tape, or SET BARO. The G5 follows the G3X.",
        tell: ["Set the altimeter to what you just heard."] },
      { t: "Altitude: within 75 feet of 589", first: [{ view: "g3x", hi: ["ref-alt"], near: true, tag: "G3X altitude", s: 2.8 }], view: "g5", hi: ["ref-g5-alt"], near: true, tag: "G5 altitude", wide: { view: "flight", hi: ["ref-alt", "ref-g5-alt"] }, live: function (A) { return "Field elevation 589 ft"; }, why: "With the right setting, both altimeters should read close to McKinney's elevation, 589 feet. Real ones are often a few feet off: up to 75 is fine.",
        tell: ["Now check the altitude. It should be within seventy five feet of the field elevation, five eighty nine.", "And the G5 should agree."] },
      { t: "Transponder: 1200, on the ground (GND)", view: "gnx", hi: ["gx-xpdr"], ok: function (A) { return A.xpdr.code === "1200" && A.xpdr.mode === "AUTO"; }, go: function (A) { A.xpdr.code = "1200"; A.xpdr.mode = "AUTO"; }, why: "VFR code. In auto it says GND now and switches to ALT by itself in the air.",
        tell: ["Set the transponder to twelve hundred. On the ground, it says G N D."] },
      // (spin: this step is about turning that knob. The number on the screen can't be typed here: a touch on it leads to the knob)
      { t: "Heading bug: runway heading {hdg}", first: [{ view: "g3x", hi: ["g3x-hdg"], near: true, tag: "G3X: HDG should say {hdg}", s: 3.6 }], view: "gmc", hi: ["hdg-knob"], near: true, spin: "hdg", tag: function (A, C) { return C.good ? "HDG {hdg}: that's it" : "Turn it to {hdg}, now " + ("00" + A.bug).slice(-3) + "\u00b0"; },
        ok: function (A, C) { return Math.abs((A.bug - C.day.hdg + 540) % 360 - 180) <= 1; }, go: function (A, C) { C.turnTo = C.day.hdg; }, live: function (A) { return "HDG on the G3X: " + ("00" + A.bug).slice(-3) + "\u00b0"; }, why: "Turn the HDG knob, top left on the autopilot panel: drag round it, or use the mouse wheel. The bug on the G3X then points down the runway when you line up.",
        tell: ["Set the heading bug to the runway heading. It helps you line up.", "Now turn the heading knob, at the top left of the autopilot panel."] },
      { t: "Cabin heating: as required", view: "switches", hi: ["heat"], near: true, why: "The CABIN HEAT knob at the bottom of the switch panel: pull for warm air from the engine, push to close.",
        tell: ["Set the cabin heat as you need it. Pull for warm air, push to close."] },
      { t: "ELT: check", view: "elt", hi: ["elt"], near: true, why: "The remote switch on the right of the panel is on ARM, and its light isn't flashing.",
        tell: ["Check the ELT again. The switch is on arm, and its light isn't flashing."] },
      { t: "COM 1: Ground 121.875 active, Tower 118.825 in standby", view: "gtr", hi: ["gtr-tune", "gtr-swap"], ok: function (A) { return A.com1.act === 121875 && A.com1.sby === 118825; }, go: function (A) { A.com1.act = 121875; A.com1.sby = 118825; }, why: "With Tower waiting in standby, changing over later is one press.",
        tell: ["Now set the radio. Ground is active, and Tower waits in standby."] }
    ] },
    { id: "taxi", name: "Taxi to the run-up", steps: [
      { t: "Parking brake: release", lev: "p", view: "brakelever", hi: ["brakelever"], ok: function (A) { return !A.brake; }, go: function (A) { A.brake = false; }, why: "Look all round first. It won't move until you add a little power.",
        tell: ["Look all around first. Then release the parking brake."] },
      { t: "Power up gently, start rolling", lev: "tb", taxi: "call", first: [{ view: "throttle", hi: ["throttle"], s: 1.5 }], view: "ahead", hi: ["sight-line"], tag: "Follow the yellow line", ok: function (A) { return A.gs > 3; }, go: function (A, C) { C.driveTo("call"); }, why: "A little over 1800 RPM is fine to get moving. Then POH: no more than 1800 RPM on pavement, or the brakes can overheat. You go only as far as the end of the hangar: no clearance yet.",
        tell: ["Add a little power, gently.", "Once it rolls, use no more than eighteen hundred RPM, and follow the yellow line."] },
      { t: "Brakes: check", lev: "tb", taxi: "call", brakes: true, first: [{ view: "brakelever", hi: ["brakelever"], tag: "Brake lever: pull it up to slow down", s: 2.2 }], view: "ahead", hi: ["sight-line"], tag: "Stay on the yellow line", ok: function (A, C) { return C.toed && !C.toe; }, go: function (A, C) { C.toed = true; }, why: "One lever between the seats brakes both wheels. Hold the Brakes button for a moment, feel it slow down, and let go.",
        tell: ["Check the brakes. This one lever slows both wheels.", "Hold it for a moment, feel the airplane slow down, and let go."] },
      { t: "Stop past the hangar, where the tower can see you", lev: "tb", taxi: "call", view: "ahead", hi: ["sight-line", "sight-stop"], tag: { "sight-line": "Follow the yellow line", "sight-stop": "Stop here and call Ground" }, ok: function (A, C) { return C.stopped("call"); }, go: function (A, C) { C.driveTo("call"); }, live: function (A, C) { return C.togo("call") + " \u00b7 " + f(A.gs) + " kt"; }, why: "Between the hangars the building hides you from the tower. Just past its corner they see you, so stop here and ask for the taxi clearance.",
        tell: ["Stop here, just past the hangar. Now the tower can see you."] },
      { t: "Call Ground for taxi", view: "gtr", hi: ["ref-com1"], tag: "COM 1: on Ground", say: "gnd", freq: 121875, reply: "gnd-r", why: "Who you're calling, who you are, where you are, the ATIS letter, what you want.",
        wrong: ["McKinney Tower, {callsign}, ready for takeoff runway {rwy}.", "McKinney Ground, {callsign}, request taxi."],
        tell: ["Call Ground for taxi. Say who you're calling, who you are, where you are, the ATIS letter, and what you want."] },
      { t: "Read it back", view: "gtr", hi: ["ref-com1"], tag: "COM 1: on Ground", say: "gnd-b", freq: 121875, done: function (A, C) { C.clearTo("hold"); }, why: "Runway, route, callsign. The yellow line now follows this route. It ends at the hold short line, not on the runway.",
        wrong: ["Runway {other}, taxi via {oroute}, {callsign}.", "Roger, {callsign}."],
        tell: ["Now read it back. The runway, the route, and your callsign."] },
      { t: "Instruments in the turns", lev: "tb", taxi: "runup", first: [{ view: "g3x", hi: ["ref-att"], near: true, tag: "G3X: the horizon stays level", s: 3 }, { view: "g3x", hi: ["ref-hdg"], near: true, tag: "G3X heading", s: 3 }], view: "g5", hi: ["ref-g5-hdg"], near: true, tag: "G5 heading", wide: { view: "flight", hi: ["ref-hdg", "ref-g5-hdg"] },
        live: function (A, C) { return C.v < 1 ? "Not rolling: add power" : "Heading " + ("00" + (Math.round((A.pos.hdg + 359) % 360) || 360)).slice(-3) + "\u00b0 \u00b7 " + (Math.abs(C.turn || 0) < 1 ? "straight" : C.turn > 0 ? "turning right" : "turning left"); },
        why: "You're cleared: add a little power. Turning right, the heading numbers go up; turning left, they go down. The horizon stays level.",
        tell: ["In the turns, check your instruments. The horizon stays level.", "Turning right, the heading goes up. Turning left, it goes down.", "And the G5 does the same."] },
      { t: "Taxi via {first}: stop at the run-up area", lev: "tb", taxi: "runup", view: "ahead", hi: ["sight-line", "sight-stop"], tag: { "sight-line": "Follow the yellow line", "sight-stop": "Stop here for the run-up" }, fast: true, ok: function (A, C) { return C.stopped("runup"); }, go: function (A, C) { C.driveTo("runup"); }, live: function (A, C) { return C.way("runup") + " · " + f(A.gs) + " kt"; },
        why: "This is the route Ground gave you: {route}. Watch it from outside with the Outside button, or touch Split then Map on the G3X.",
        tell: ["Follow the yellow line, and stop at the run-up spot, short of the runway."] }
    ] },
    { id: "runup", name: "Before Takeoff \u2013 Engine Test", steps: [
      { t: "Parking brake: engage", lev: "p", view: "brakelever", hi: ["brakelever"], ok: function (A) { return A.brake; }, go: function (A) { A.brake = true; }, why: "Hold it still for the run-up.",
        tell: ["Now the engine test. Set the parking brake."] },
      { t: "Doors: latched", first: [{ view: "handle-in-R", hi: ["handle-in-R"], s: 2.2 }], view: "handle-in", hi: ["handle-in"], tag: "Left door: handle at CLOSED", shut: true, why: "Both handles all the way to CLOSED, both doors tight.",
        tell: ["Check that both doors are latched. The right one.", "And the left one."] },
      { t: "Choke: closed. Oil at least 120 °F", lev: "c", first: [{ view: "choke", hi: ["choke"], tag: "Choke: forward is OFF", s: 1.5 }], view: "g3x", hi: ["ref-oilt"], near: true, quick: function (A) { return warming(A, 120); }, ok: function (A) { return A.choke < 0.05 && A.eng.oilt >= 120; }, go: function (A) { A.choke = 0; A.eng.oilt = Math.max(A.eng.oilt, 128); A.eng.ct = Math.max(A.eng.ct, 135); }, live: function (A) { return "Oil: " + f(A.eng.oilt) + " °F"; }, why: "Don't run it up on cold oil. In the airplane this can take minutes. Here it takes about 10 seconds.",
        tell: ["The choke is closed.", "And the oil should be at least one hundred twenty degrees."] },
      { t: "Throttle: slowly up to 4000 RPM", lev: "t", first: [{ view: "throttle", hi: ["throttle"], s: 1.5 }], view: "g3x", hi: ["ref-rpm"], near: true, tag: "RPM: bring it to 4000", ok: function (A) { return near(A.eng.rpm, 4000, 90); }, go: function (A) { A.thr = 0.603; }, live: function (A) { return "RPM " + f(A.eng.rpm / 10) * 10; }, why: "Smoothly, over a few seconds, eyes outside to be sure you aren't rolling.",
        tell: ["Bring the throttle up slowly.", "To four thousand RPM. Keep looking outside, to be sure you aren't rolling."] },
      { t: "GEN FAIL off, voltage good", first: [{ view: "master", hi: ["lamp-gen"], near: true, s: 1.6 }], view: "g3x", hi: ["g3x-split", "ref-volts"], near: true, part: volts, live: function (A) { return A.volts.toFixed(1) + " V, GEN FAIL " + (A.genFail ? "ON" : "off"); }, why: "About 14 volts, inside 11.4 to 14.4. Touch Split, then Engine, to see the volts and the amps.",
        tell: ["The generator fail light is off.", "And the voltage is good, about fourteen."] },
      { t: "Ignition: RIGHT, note the RPM drop", view: "ign", hi: ["key"], pop: "key", ok: function (A) { return A.key === "R"; }, go: function (A) { A.key = "R"; }, live: mag, why: "One circuit off. A drop is normal. POH: no more than 500 RPM. No drop at all isn't good either: that side may not be switching off.",
        tell: ["Turn the key to right, and note the drop. No more than five hundred RPM."] },
      { t: "Ignition: back to BOTH", view: "ign", hi: ["key"], pop: "key", ok: function (A) { return A.key === "BOTH"; }, go: function (A) { A.key = "BOTH"; }, live: mag, why: "Let the RPM come back up.",
        tell: ["Back to both, and let the RPM come up again."] },
      { t: "Ignition: LEFT, note the RPM drop", view: "ign", hi: ["key"], pop: "key", ok: function (A) { return A.key === "L"; }, go: function (A) { A.key = "L"; }, live: mag, why: "POH: no more than 500 RPM, and no more than 150 RPM different from the right side.",
        tell: ["Now to left. Again no more than five hundred, and within one hundred fifty of the right side."] },
      { t: "Ignition: back to BOTH", view: "ign", hi: ["key"], pop: "key", ok: function (A) { return A.key === "BOTH"; }, go: function (A) { A.key = "BOTH"; }, live: mag, why: "Check you really are on BOTH.",
        tell: ["And back to both."] },
      { t: "Engine gauges: all normal", view: "g3x", hi: ["g3x-eis"], near: true, why: "Oil pressure and fuel pressure green, coolant and EGT out of the red.",
        tell: ["Look over the engine gauges. Everything should be normal."] },
      { t: "Throttle: just above idle", lev: "t", first: [{ view: "throttle", hi: ["throttle"], tag: "Throttle: back, to just above idle", s: 1.5 }], view: "g3x", hi: ["ref-rpm"], near: true, tag: "RPM: back to idle", hold: true, need: "Bring it back to idle", ok: function (A) { return A.thr < 0.054 && A.eng.rpm < 1700; }, go: function (A) { A.thr = 0.05; }, why: "It should idle smoothly and not quit. Look over the gauges before you go on.",
        tell: ["Bring the throttle back.", "To just above idle. The engine should run smoothly, and not quit."] },
      // (asked for by the user, 31 Dec 2026: the parking brake stays on until the first step of "Tower and the runway")
      { t: "Throttle: back up to 2000 RPM", lev: "t", first: [{ view: "throttle", hi: ["throttle"], s: 1.5 }], view: "g3x", hi: ["ref-rpm"], near: true, tag: "RPM: 2000", ok: function (A) { return near(A.eng.rpm, 2000, 150); }, go: function (A) { A.thr = 0.118; }, live: function (A) { return "RPM " + f(A.eng.rpm / 10) * 10; }, why: "The run-up is done, the checks before takeoff aren't. Leave the parking brake on until you're ready to taxi.",
        tell: ["Now bring the throttle up again.", "To two thousand RPM. Keep the parking brake on, because the checks before takeoff come next."] }
    ] },
    { id: "beforeto", name: "Before Takeoff", steps: [
      { t: "Seat belts: secure", view: "c-belts", hi: ["c-belts"], why: "Both of you.",
        tell: ["Before takeoff. Check that both seat belts are secure."] },
      { t: "BPRS pin: removed", first: [{ view: "pin", hi: ["pin"], s: 2.6 }], view: "c-pocket-R", hi: ["c-pocket-R"], tag: "The pin, at the panel's right end", why: "The parachute is ready to use. Pin where you can both see it.",
        tell: ["The parachute pin is out.", "And it's here, where you can both see it."] },
      { t: "Airbrakes: closed", view: "abrk", hi: ["airbrake"], near: true, ok: function (A) { return A.airbrake === "RETR"; }, go: function (A) { A.airbrake = "RETR"; }, why: "Knob at RETR, to the left, and look at both wings.",
        tell: ["The airbrakes have to be closed. Set the knob to the left, and look at both wings."] },
      { t: "Flaps: +1", lev: "f", view: "c-flaps", hi: ["c-flaps"], tag: "Lift the flap lever to +1 (now at {flaps})", ok: function (A) { return A.flaps === 1; }, go: function (A) { A.flaps = 1; }, why: "We take off with flaps +1. Never with flaps 0.",
        tell: ["Set the flaps to plus one for takeoff. Never take off with flaps zero."] },
      { t: "Trim: neutral", first: [{ view: "trim", hi: ["trim-lights"], near: true, tag: "TRIM lights: the middle is neutral", s: 2.2 }, { view: "trimclose", hi: ["trim-dn", "trim-up"], s: 2.6 }], view: "trimswitch", hi: ["trim-dn", "trim-up", "trim-lights"],
        live: function (A) { return "Trim: " + (Math.abs(A.trim) < 0.06 ? "neutral" : A.trim > 0 ? "nose up" : "nose down"); }, ok: function (A) { return Math.abs(A.trim) < 0.06; }, go: function (A) { A.trim = 0; A.split = false; }, why: "The green switch behind the throttle runs the trim: hold it forward for nose down, back for nose up. The lights on the left of the panel show where it is.",
        tell: ["Now the trim. The middle light is neutral.", "This green switch moves it.", "Set it to neutral."] },
      { t: "Fuel valve open, quantity enough", lev: "v", first: [{ view: "c-valve", hi: ["valve"], s: 2.4 }], view: "g3x", hi: ["ref-fuel"], near: true, ok: function (A) { return A.valve; }, go: function (A) { A.valve = true; }, live: function (A) { return "Fuel: " + A.fuel.toFixed(1) + " gal, valve " + (A.valve ? "open" : "CLOSED"); }, why: "Enough for the flight plus your reserve.",
        tell: ["Check that the fuel valve is open.", "And that you have enough fuel for the flight, plus your reserve."] },
      { t: "FUEL PUMP: ON", view: "switches", hi: ["r-pump"], near: true, ok: function (A) { return A.rock.pump; }, go: function (A) { A.rock.pump = true; }, why: "The backup pump, in case the engine's own pump quits on takeoff.",
        tell: ["Turn on the fuel pump. It's the backup, in case the engine's own pump quits."] },
      { t: "Nav, strobe and landing lights: ON", view: "switches", hi: ["r-nav", "r-ldg"], near: true, tag: "LDG LIGHT, NAV/AC LIGHT (nav and strobe)", ok: function (A) { return A.rock.ldg && A.rock.nav; }, go: function (A) { A.rock.ldg = A.rock.nav = true; }, why: "Be seen on the runway.",
        tell: ["Turn on the nav lights and the landing light, to be seen on the runway."] },
      { t: "Breakers: all in", first: [{ view: "master", hi: ["b30", "b25"], near: true, s: 2.6 }], view: "breakers", hi: ["breakers"], ok: allIn, go: pushIn, why: "The two big ones above the green switches too, BAT 30 and GEN 25. Run a finger along each row.",
        tell: ["Check the two big breakers.", "And run a finger along the others. All in."] },
      { t: "Altimeter: still {altnum}", first: [{ view: "g3x", hi: ["g3x-baro"], near: true, tag: "G3X altimeter setting", s: 2.8 }], view: "g5", hi: ["ref-g5-baro"], near: true, tag: "G5: the same", wide: { view: "flight", hi: ["g3x-baro", "ref-g5-baro"] }, ok: function (A, C) { return A.baro === C.day.qnh; }, go: function (A, C) { C.setBaro(C.day.qnh); }, why: "G3X and G5 the same.",
        tell: ["Check the altimeter setting once more.", "The same on the G5."] },
      { t: "Oil at least 160 °F, gauges in the green", view: "g3x", hi: ["ref-oilt"], near: ["g3x-eis"], quick: function (A) { return warming(A, 160); }, hold: true, need: "Wait for 160 °F", ok: function (A) { return A.eng.oilt >= 160; }, go: function (A) { A.eng.oilt = Math.max(A.eng.oilt, 168); A.eng.ct = Math.max(A.eng.ct, 165); }, live: function (A) { return "Oil: " + f(A.eng.oilt) + " °F"; }, why: "The school wants 160, better 170 (POH minimum: 120). Waiting for it goes quicker here than in the airplane. At low RPM some pointers sit in the white: that's fine. None may be in the yellow or the red.",
        tell: ["Wait until the oil is at least one hundred sixty degrees, with nothing in the yellow or the red."] },
      { t: "Flight controls: free and correct", first: [{ view: "c-stick", hi: ["c-stick"], tag: "Stick: all the way, both ways", s: 6 }, { view: "c-elev", hi: ["c-elev"], s: 5.5 }], view: "c-ail", hi: ["c-ail"], why: "Full travel, nothing binding. Hold the stick with your thumb up: it points to the aileron that goes up. Stick back, the elevator goes up.",
        tell: ["Now the flight controls. Move the stick all the way, both ways.", "Stick back, and the elevator goes up.", "Stick left, and the left flaperon goes up."] },
      { t: "Takeoff briefing", first: [{ view: "g3x", hi: ["ref-ias"], near: true, tag: "Rotate, then climb at 76", s: 2.6 }, { view: "throttle", hi: ["throttle"], tag: "Quits on the roll: idle, then brakes", s: 2.6 },
        { film: ["low", 0], who: "In the climb, below 1,000 ft", cap: "That's below about 1,600 on the altimeter." }, { film: ["low", 1], who: "The engine quits", cap: "Nose down first. Best glide 69, throttle idle." }, { film: ["low", 2], who: "Don't turn back", cap: "Land on the runway that's left, or within 30\u00b0 left or right." },
        { film: ["high", 0], who: "Above 1,000 ft", cap: "Over 1,600 on the altimeter you're high enough to turn back." }, { film: ["high", 1], who: "The engine quits", cap: "Nose down first. Best glide 69, throttle idle." }, { film: ["high", 2], who: "Turn back 180\u00b0", cap: "Keep 69 in the turn, and land on the runway." }],
        view: "all", hi: [], why: "Rotate, climb at Vy 76. Quits on the runway: throttle idle, full stop, get out. Quits below 1,000 ft above the ground (about 1,600 on the altimeter): nose down, best glide 69, throttle idle, land on the runway that's left or within 30\u00b0 left or right. Quits above that: nose down, 69, turn back 180\u00b0 and land on the runway.",
        tell: ["Now brief the takeoff. Rotate, then climb at seventy six.", "If the engine quits on the roll, throttle to idle, and brake.", "If it quits in the climb, below one thousand feet above the ground. That's about sixteen hundred on the altimeter.", "Nose down first. Best glide, sixty nine, and throttle to idle.", "Don't turn back. Land on the runway that's left, or within thirty degrees, left or right.", "If it quits above one thousand feet, you're high enough to turn back.", "Nose down first. Best glide, sixty nine, and throttle to idle.", "Turn back, one hundred eighty degrees, and land on the runway.", null] }
    ] },
    { id: "tower", name: "Tower and the runway", steps: [
      { t: "Parking brake off, {then}: stop at the hold short line", lev: "tb", taxi: "hold", first: [{ view: "brakelever", hi: ["brakelever"], s: 1.5 }], view: "ahead", hi: ["sight-line", "sight-hold"], tag: { "sight-line": "Follow the yellow line", "sight-hold": "Hold short line: stop before it" }, fast: true, ok: function (A, C) { return C.stopped("hold"); }, go: function (A, C) { A.brake = false; C.driveTo("hold"); }, live: function (A, C) { return C.way("hold") + " · " + f(A.gs) + " kt"; }, why: "All the checks are done, so now the brake comes off. Bring the throttle back first, or it jumps forward. Stop before the double yellow lines. Nobody crosses them without Tower.",
        tell: ["Release the parking brake.", "Taxi up to the hold short line, and stop before it. You need Tower's clearance to cross."] },
      { t: "COM 1: press the arrows for Tower, 118.825", view: "gtr", hi: ["gtr-swap"], ok: function (A) { return A.com1.act === 118825; }, go: function (A) { if (A.com1.sby !== 118825) A.com1.sby = A.com1.act; A.com1.act = 118825; if (A.com1.sby === 118825) A.com1.sby = 121875; }, why: "Tower was waiting in standby.",
        tell: ["Press the arrows, and Tower becomes active."] },
      { t: "Call Tower", view: "gtr", hi: ["ref-com1"], tag: "COM 1: on Tower", say: "twr", freq: 118825, reply: "twr-r", why: "Who, who you are, where you're holding, what you want.",
        wrong: ["McKinney Ground, {callsign}, ready to taxi.", "McKinney Tower, {callsign}, taking runway {rwy}."],
        tell: ["Call Tower. Who you're calling, who you are, where you're holding, and what you want."] },
      { t: "Read it back", view: "gtr", hi: ["ref-com1"], tag: "COM 1: on Tower", say: "twr-b", freq: 118825, why: "Line up and wait means onto the runway and stop. It isn't a takeoff clearance.",
        wrong: ["Runway {rwy}, cleared for takeoff, {callsign}.", "Runway {other}, line up and wait, {callsign}."],
        tell: ["Read it back. Line up and wait means onto the runway, and stop. It isn't a takeoff clearance."] },
      { t: "Look down final: is it clear?", view: "final", hi: ["sight-final"], tag: "Final: an airplane landing would be here", look: true, why: "Even with a clearance, look before the nose crosses the line. The airplane waits here until you say final is clear.",
        tell: ["Before you cross the line, look down final. Is anyone landing?"] },
      { t: "Onto the runway, stop on the centerline", lev: "tb", taxi: "lined", view: "ahead", hi: ["sight-line", "sight-stop"], tag: { "sight-line": "Follow the line onto the runway", "sight-stop": "Stop here" }, fast: true, ok: function (A, C) { return C.stopped("lined"); }, go: function (A, C) { A.brake = false; C.driveTo("lined"); }, live: function (A, C) { return C.togo("lined") + " · " + f(A.gs) + " kt"; }, why: "Slowly round the corner, nose wheel on the white line.",
        tell: ["Now taxi onto the runway, slowly, and stop on the centerline."] },
      { t: "Heading matches the runway: {hdg}", first: [{ view: "g3x", hi: ["ref-hdg"], near: true, tag: "G3X heading", s: 2.8 }], view: "g5", hi: ["ref-g5-hdg"], near: true, tag: "G5 heading", wide: { view: "flight", hi: ["ref-hdg", "ref-g5-hdg"] }, live: function (A, C) { return "Heading " + ("00" + (Math.round((A.pos.hdg + 359) % 360) || 360)).slice(-3) + "° \u00b7 runway " + C.day.rwy; }, why: "Right runway, right heading, on the G3X and the G5. You're lined up, waiting for the takeoff clearance.",
        tell: ["Check that your heading matches the runway.", "On the G5 too. You're lined up, waiting for your takeoff clearance."] }
    ] }
  ];
  function mag(A) { return "RPM " + Math.round(A.eng.rpm / 10) * 10; }

  // What to compare on the instrument test page: [on the GPS, its value, where on the G3X, what you should see]
  var TEST = [
    ["LCDI", "Half Left", "ref-cdi", "The sideways needle: one dot left of the middle. On the HSI the bar is moved over to the left of the course too."],
    ["LFLG", "Out of View", "ref-cdi", "No warning flag on the sideways needle: the signal is good."],
    ["VCDI", "Half Up", "ref-vdi", "The up and down needle: the diamond is one dot above the middle."],
    ["VFLG", "Out of View", "ref-vdi", "No warning flag on the up and down needle."],
    ["TO/FROM", "To", "ref-hsi", "The little triangle inside the HSI points the same way as the course arrow: TO."],
    ["OBS", "150°", "ref-crs", "CRS reads 150° and the magenta arrow points to 150."],
    ["DTK", "150°", "ref-dtk", "Desired track to GARMN: 150°."]
  ];

  window.CHAIR_FLYING_COCKPIT = { CALLS: CALLS, DAYS: DAYS, ROUTES: ROUTES, SECTIONS: SECTIONS, TEST: TEST };
})();
