/*
  CHAIR FLYING - Garmin and IFR practice: the clearances, the charts' tours and questions, and what's said in the practice approaches.
  The runways, fixes, courses, altitudes, departures and frequencies are from the FAA's charts of McKinney (TKI), 24 DEC 2026 to 21 JAN 2027, in plates/.
  The clearances themselves are made up for practice: nobody gave them.

  In a spoken line, [..] is something that isn't said as it's written: [3000] an altitude, [h150] a heading, [f124.3] a frequency, [r18] a runway,
  [s4621] a squawk, [t0612] a time, [d5] a distance, [JIPUK] a fix, [ILS] letters. show() gives what's written and say() what's said
  (tools/make_ifr_voices.py makes the recordings, voices/ifr/index.json lists them).
*/
(function () {
  "use strict";
  var W1 = "zero one two three four five six seven eight niner".split(" "), W0 = "zero one two three four five six seven eight nine".split(" ");
  function dig(s) { return String(s).split("").map(function (c) { return c === "." ? "point" : W1[+c]; }).join(" "); }
  function alt(n) { var t = Math.floor(n / 1000), h = Math.round(n % 1000 / 100); return (t ? W0[t] + " thousand" : "") + (h ? " " + W0[h] + " hundred" : ""); }
  // How the fixes are said (a guess: nobody has published it)
  var FIX = { JIPUK: "Jippuck", VELCI: "Velsee", ONEME: "One-mee", IKOTY: "Eye-koaty", ILEZY: "Eye-leezy", KARLA: "Karla", SASIE: "Sassy", TACKE: "Tacky", BACKS: "Backs", LIRNE: "Learn", WAXUX: "Wax-ucks", BRDJE: "Bridgey", BIRRD: "Bird", REDGE: "Redge", WILOM: "Willum", BYP: "Bonham", RNAV: "R-nav", PAPI: "pappy" };
  function num(n) { return String(n).replace(/\B(?=(\d{3})+$)/g, ","); }
  function show(t) { return t.replace(/\[([a-z]?)([^\]]+)\]/g, function (m, k, v) { return k === "h" ? v : k === "" && /^\d+$/.test(v) ? num(v) : v; }); }
  function say(t) { return t.replace(/\[([a-z]?)([^\]]+)\]/g, function (m, k, v) { return k === "f" || k === "h" || k === "r" || k === "s" || k === "t" ? dig(v) : k === "d" ? W0[+v] : /^\d+$/.test(v) ? alt(+v) : FIX[v] || v; }); }

  /* ---------------- CRAFT: an IFR clearance before departure ---------------- */
  // Where to: id, its name, the departure and its transition (computer names, and as said), what comes after it, the cruising altitudes that fit that way (east odd, west even)
  var TO = [
    ["KTYR", "Tyler", "GARL6", "Garland Six", "TYR", "Tyler", "direct", [5000, 7000]], ["KGGG", "Longview", "GARL6", "Garland Six", "GGG", "Gregg County", "direct", [5000, 7000]], ["KPRX", "Paris", "GARL6", "Garland Six", "PRX", "Paris", "direct", [5000, 5000]],
    ["KACT", "Waco", "JPOOL8", "Joe Pool Eight", "ACT", "Waco", "direct", [4000, 6000]], ["KSPS", "Wichita Falls", "KING5", "Kingdom Five", "SPS", "Wichita Falls", "direct", [4000, 6000]], ["KMWL", "Mineral Wells", "KING5", "Kingdom Five", "MQP", "Millsap", "direct", [4000, 6000]],
    ["KADM", "Ardmore", "TEX5", "Texoma Five", "ADM", "Ardmore", "direct", [4000, 6000]], ["KOKC", "Oklahoma City", "TEX5", "Texoma Five", "ADM", "Ardmore", "then as filed", [6000, 8000]], ["KCLL", "College Station", "JPOOL8", "Joe Pool Eight", "CLL", "College Station", "then as filed", [7000, 9000]]
  ];
  var NAMES = { KTYR: ["TYLER", "TYR"], KGGG: ["LONGVIEW", "GGG", "GREGG"], KPRX: ["PARIS", "PRX"], KACT: ["WACO", "ACT"], KSPS: ["WICHITA", "SPS"], KMWL: ["MINERAL", "MWL"], KADM: ["ARDMORE", "ADM"], KOKC: ["OKLAHOMA", "OKC", "OKLA"], KCLL: ["COLLEGE", "CLL"], KDTO: ["DENTON", "DTO"], KGYI: ["NORTH TEXAS", "GYI", "SHERMAN"], KGVT: ["GREENVILLE", "GVT", "MAJORS"] };
  var SIDW = { GARL6: ["GARL", "GRL", "GARLAND"], JPOOL8: ["JPOOL", "JOE", "JP"], KING5: ["KING", "KNG"], TEX5: ["TEX", "TX"] };
  var SQ = "4621 1473 5230 6117 2745 3506 0362 4154 7021 5647 1735 2210 6403 3271 4536 0714 5162 2357 6020 1246 3614 4705 7143 5301 2634 6552 0437 1560 3025 4277 5716 2061 6734 1302 7450 3147".split(" "), q = 0, L = [];
  // How far and which way each one is from McKinney (worked out from the FAA's data, to the nearest 5 nautical miles)
  var WAY = { KTYR: "80 miles southeast", KGGG: "105 miles southeast", KPRX: "65 miles northeast", KACT: "100 miles south", KSPS: "105 miles northwest", KMWL: "80 miles west", KADM: "70 miles north", KOKC: "140 miles north", KCLL: "155 miles south", KDTO: "30 miles west", KGYI: "35 miles north", KGVT: "25 miles east" };
  function craft(id, who, lim, limSay, sid, after, a1, a2, sq, extra) {
    var route = sid ? sid[1] + " departure, " + sid[3] + " transition" + (after ? ", " + (after === "direct" ? "then direct" : after) : "") : after, e = extra || {}, head = e.closed ? "McKinney Clearance. " : "McKinney Ground. ";
    var text = head + (e.time ? "Clearance void if not off by [t" + e.time[1] + "]. " : "") + "Cleared to the " + (e.to ? e.to[1] + " " + e.to[2] : limSay + " airport") + ", " + route + ". " + (a2 ? "Climb and maintain [" + a1 + "], expect [" + a2 + "] one zero minutes after departure. " : "Maintain [" + a1 + "]. ") + "Departure frequency [f124.3]. Squawk [s" + sq + "]." + (e.hold ? " Hold for release." : "") + (e.time ? " If not off by [t" + e.time[1] + "], advise not later than [t" + e.time[2] + "] of intentions. Time now [t" + e.time[0] + "]." : "") + (e.efc ? " Expect further clearance at [t" + e.efc[0] + "]. Time now [t" + e.efc[1] + "]." : "");
    
    var back = "Cleared to " + (e.to ? "the " + e.to[1] + " " + e.to[2] : limSay) + ", " + route + ". " + (a2 ? "[" + a1 + "], expect [" + a2 + "] in one zero minutes. " : "Maintain [" + a1 + "]. ") + "[f124.3]. Squawk [s" + sq + "]." + (e.hold ? " Hold for release." : "") + (e.time ? " Void at [t" + e.time[1] + "], advise by [t" + e.time[2] + "]." : "") + (e.efc ? " Expect further clearance at [t" + e.efc[0] + "]." : "");
    var f = [e.to ? { k: "C", n: "Clearance limit", t: "limit", a: e.to[1] + " " + e.to[2] + " (" + e.to[0] + "), not " + limSay, ok: [e.to[0], e.to[1].toUpperCase().split(" ")[0]], ph: "airport or fix" } : { k: "C", n: "Clearance limit", t: "place", a: limSay + " (" + lim + ")", ok: [lim].concat(NAMES[lim]), ph: "airport or fix" },
      sid ? { k: "R", n: "Route", t: "words", a: sid[0] + "." + sid[2] + (after ? ", " + (after === "direct" ? "direct" : "as filed") : ""), all: [[sid[1] + " departure", SIDW[sid[0]]], [sid[3] + " transition", [sid[2], sid[3].toUpperCase().split(" ")[0]]]], ph: "departure, transition, then" } : { k: "R", n: "Route", t: "words", a: e.ra, all: e.all, ph: "vectors, direct, heading" },
      { k: "A", n: "Altitude", t: "alt", v: a2 ? [a1, a2] : [a1], a: a2 ? num(a1) + ", expect " + num(a2) + " in 10 min" : num(a1), ph: a2 ? "now / expect" : "maintain" }, { k: "F", n: "Frequency", t: "freq", v: "124.3", a: "124.3", ph: "departure" }, { k: "T", n: "Transponder", t: "code", v: sq, a: sq, ph: "squawk" }];
    if (e.time) f.push({ k: "V", n: "Void time", t: "code", v: e.time[1], a: e.time[1] + " (call by " + e.time[2] + ")", ph: "void if not off by" });
    L.push({ id: id, kind: "craft", rare: !!e.to, filed: limSay + " (" + lim + "), about " + WAY[lim] + " of McKinney", route: (sid ? "the " + sid[1] + " departure (" + sid[0] + "), " + sid[3] + " transition (" + sid[2] + ")" : "no departure procedure, just direct to " + limSay) + ", at " + num(a2 || a1) + " feet", who: who, text: text, back: back, f: f, chart: sid ? sid[0] : "", tip: e.to ? "That\u2019s the rare one: your clearance stops at the " + e.to[1] + " " + e.to[2] + ", not at " + limSay + ". You should get the rest before you\u2019re there. If you don\u2019t, ask, and hold there. So write down the time too: expect further clearance at [t" + e.efc[0] + "]." : sid ? "The " + sid[1] + " is a radar vector departure: you fly the heading the tower gives you, and " + sid[3] + " is where the route leaves the chart." : e.time ? "With a void time you're only released until then. Not off by that time? Call, or they start looking for you." : "No departure procedure in this one: you get a heading with your takeoff clearance." });
  }
  TO.forEach(function (d, i) {
    [0, 1, 2].forEach(function (v) { var a2 = d[7][v % 2], a1 = v === 1 ? 2000 : 3000; craft("c" + (i * 3 + v + 1), "gnd", d[0], d[1], [d[2], d[3], d[4], d[5]], v === 2 ? "then as filed" : d[6], a1, a2, SQ[q++], v === 2 && i % 2 ? { hold: true } : null); });
  });
  [["KDTO", "Denton", "270", 3000, 0], ["KGYI", "North Texas Regional", "360", 3000, 0], ["KGVT", "Greenville", "090", 3000, 0], ["KDTO", "Denton", "270", 2000, 4000]].forEach(function (d, i) {
    craft("v" + (i + 1), "gnd", d[0], d[1], null, "on departure fly heading [h" + d[2] + "], radar vectors, then direct", d[3], d[4], SQ[q++], { ra: "Heading " + d[2] + ", vectors, direct", all: [["heading " + d[2], [d[2]]], ["radar vectors", ["VEC", "RV", "VCTR", "VTR"]], ["then direct", ["DIR", "DCT", "D "]]] });
  });
  [[0, "0610", "0620", "0650"], [3, "0545", "0555", "0625"], [6, "2215", "2225", "2255"], [2, "2140", "2150", "2220"]].forEach(function (c, i) { var d = TO[c[0]]; craft("z" + (i + 1), "gnd", d[0], d[1], [d[2], d[3], d[4], d[5]], "then as filed", 3000, d[7][0], SQ[q++], { closed: true, time: c.slice(1) }); });

  // The uncommon ones: they stop short of where you filed, at a VOR, with a time to expect the rest (AIM 4-4-3, 5-3-8). pick() in ifr.js brings them up now and then only
  [[0, ["TYR", "Tyler", "VOR"], 3000, 5000, "4352", "1845", "1810"], [7, ["ADM", "Ardmore", "VORTAC"], 3000, 6000, "6217", "2130", "2050"], [5, ["MQP", "Millsap", "VORTAC"], 2000, 4000, "1564", "1520", "1445"], [1, ["GGG", "Gregg County", "VORTAC"], 3000, 7000, "5073", "0015", "2335"]].forEach(function (c, i) {
    var d = TO[c[0]]; craft("s" + (i + 1), "gnd", d[0], d[1], [d[2], d[3], d[4], d[5]], "", c[2], c[3], c[4], { to: c[1], efc: [c[5], c[6]] });
  });
  craft("s5", "gnd", "KGYI", "North Texas Regional", null, "on departure fly heading [h060], radar vectors, then direct", 3000, 0, "2436", { to: ["BYP", "Bonham", "VORTAC"], efc: ["1705", "1640"], ra: "Heading 060, vectors, direct", all: [["heading 060", ["060", "60"]], ["radar vectors", ["VEC", "RV", "VCTR", "VTR"]], ["then direct", ["DIR", "DCT", "D "]]] });

  /* ---------------- taxi ---------------- */
  // route: as it's written, with the taxiways said after it. hs: what you hold short of
  function taxi(id, rwy, route, hs, more, tip, parking) {
    var name = { A: "Alpha", B: "Bravo", C: "Charlie" }, sp = route.split(" ").map(function (t) { return name[t[0]] + (t[1] ? " [r" + t[1] + "]" : ""); }).join(", "), short = hs === "18" || hs === "36" ? "runway [r" + hs + "]" : hs ? name[hs[0]] + (hs[1] ? " [r" + hs[1] + "]" : "") : "";
    var text = "McKinney Ground. " + (parking ? "Taxi to parking via " + sp : "Runway [r" + rwy + "], taxi via " + sp) + (short ? ", hold short of " + short : "") + "." + (more ? " " + more : "");
    L.push({ id: id, kind: "taxi", who: "gnd", text: text, back: (parking ? "Parking via " + sp : "Runway [r" + rwy + "] via " + sp) + (short ? ", hold short of " + short : "") + ".", chart: "AD", tip: tip,
      f: [{ k: "1", n: "Going to", t: "place", a: parking ? "Parking" : "Runway " + rwy, ok: parking ? ["PARK", "RAMP", "HANGAR"] : [rwy], ph: "runway, or parking" }, { k: "2", n: "Taxi via", t: "route", a: route.replace(/ /g, ", "), v: route.replace(/ /g, ""), ph: "A B ..." }, { k: "3", n: "Hold short of", t: "short", v: hs, a: hs ? (/^\d/.test(hs) ? "Runway " + hs : hs) : "Nothing was said", ph: "nothing? leave it empty" }] });
  }
  var HS = "A hold short instruction always has to be read back, with the runway or taxiway and your callsign.", NO = "No hold short was said here. You still stop at the runway's hold line until Tower clears you.";
  taxi("t1", "18", "A A1 B B1", "", "", NO); taxi("t2", "36", "A A3 B B7", "", "", NO); taxi("t3", "18", "A A1 B B1", "18", "", HS); taxi("t4", "36", "A A3 B B7", "36", "", HS);
  taxi("t5", "18", "A A1", "B", "Traffic is a Citation on Bravo.", HS + " Here you stop on Alpha 1, before Bravo."); taxi("t6", "36", "A A3", "B", "Give way to the Cessna on Bravo.", HS + " Here you stop on Alpha 3, before Bravo."); taxi("t7", "18", "A B3 B B1", "", "", NO); taxi("t8", "36", "A B5 B B7", "", "", NO);
  taxi("t9", "18", "A A2 B B1", "18", "", HS); taxi("t10", "36", "A A3 B A5", "", "Advise when the run-up is complete.", "Alpha 5 is a run-up spot. Call again when you're ready to go on."); taxi("t11", "18", "B3 B B2", "18", "", HS + " Bravo 2 joins the runway at the painted threshold."); taxi("t12", "36", "A A3 B B6", "36", "", HS);
  taxi("t13", "", "B B3 A", "", "", "After landing you stop past the hold line, then call Ground.", true); taxi("t14", "", "B4 B B3 A", "", "", "After landing you stop past the hold line, then call Ground.", true); taxi("t15", "", "B A3 A", "A", "Company traffic is on Alpha.", HS, true); taxi("t16", "", "B B5 A", "", "", "After landing you stop past the hold line, then call Ground.", true);

  /* ---------------- approach clearances ---------------- */
  var APN = { I18: ["ILS or LOC RWY 18", "[ILS] runway [r18]", "ILS 18", ["ILS"], "18", "IL18"], R18: ["RNAV (GPS) RWY 18", "[RNAV] runway [r18]", "RNAV 18", ["RNAV", "GPS", "RNP"], "18", "R18"], R36: ["RNAV (GPS) RWY 36", "[RNAV] runway [r36]", "RNAV 36", ["RNAV", "GPS", "RNP"], "36", "R36"], VDA: ["VOR/DME-A", "[VOR] [DME] alpha", "VOR/DME-A", ["VOR"], "", "VDA"], L18: ["ILS or LOC RWY 18", "localizer runway [r18]", "LOC 18", ["LOC"], "18", "IL18"] };
  function cfield(p, exp) { var a = APN[p]; return { k: "C", n: exp ? "Expect" : "Cleared for", t: "words", a: a[2], all: [[a[2] + " approach", a[3]]].concat(a[4] ? [["runway " + a[4], [a[4]]]] : []), ph: "approach and runway" }; }
  function hfield(h, turn, k) { return { k: k || "H", n: k === "T" ? "Turn" : "Heading", t: "hdg", v: h, turn: turn, a: (turn ? (turn === "L" ? "Left " : "Right ") : "") + h, ph: turn ? "L or R, heading" : "heading" }; }
  function afield(a) { return { k: "A", n: "Altitude", t: "alt", v: [a], a: num(a), ph: "maintain" }; }
  function tower(t) { return { k: "F", n: "Then contact", t: "freq", v: t, a: t, ph: "frequency" }; }
  function appr(id, text, back, f, p, tip) { L.push({ id: id, kind: "apr", who: "app", text: text, back: back, f: f, chart: APN[p][5], tip: tip }); }
  [["a1", "I18", "360", 3000], ["a2", "R18", "020", 3000], ["a3", "R36", "180", 3000], ["a4", "R36", "160", 4000], ["a5", "I18", "340", 2400], ["a6", "VDA", "050", 3000], ["a7", "R18", "270", 4000], ["a8", "L18", "350", 2400]].forEach(function (d, i) {
    var x = d[1] === "VDA" ? "expect the " + APN[d[1]][1] + " approach" : "expect vectors " + APN[d[1]][1] + " approach";
    appr(d[0], "Lone Star Approach, radar contact. Fly heading [h" + d[2] + "], " + (i % 2 ? "descend and maintain" : "maintain") + " [" + d[3] + "], " + x + ".", "Heading [h" + d[2] + "], " + (i % 2 ? "descend and maintain" : "maintain") + " [" + d[3] + "], " + x + ".", [hfield(d[2], ""), afield(d[3]), cfield(d[1], true)], d[1], "Expect is not a clearance. It's your cue to get the ATIS, load the approach, set the minimums and brief the plate.");
  });
  // PTAC: position, turn, altitude, cleared. The turn meets the final approach course at about 30 degrees
  var PT = [["I18", "JIPUK", "L", "210", 2400], ["I18", "JIPUK", "R", "150", 2400], ["R18", "IKOTY", "L", "210", 3000], ["R18", "IKOTY", "R", "150", 3000], ["R36", "ILEZY", "L", "030", 3000], ["R36", "ILEZY", "R", "330", 3000], ["L18", "JIPUK", "L", "200", 2400]];
  PT.forEach(function (d, i) {
    [4, 6, 3, 5].slice(0, i === 6 ? 1 : 3).forEach(function (mi, v) {
      var m = mi + (i + v) % 2, tw = v === 2, t = "turn " + (d[2] === "L" ? "left" : "right") + " heading [h" + d[3] + "], maintain [" + d[4] + "] until established" + (d[0] === "I18" || d[0] === "L18" ? " on the localizer" : "") + ", cleared " + APN[d[0]][1] + " approach.";
      appr("p" + (i * 3 + v + 1), "You're [d" + m + "] miles from [" + d[1] + "], " + t + (tw ? " Contact McKinney Tower [f118.825]." : ""), t.charAt(0).toUpperCase() + t.slice(1) + (tw ? " Tower on [f118.825]." : ""), [{ k: "P", n: "Position", t: "pos", mi: m, fix: d[1], a: m + " miles from " + d[1], ph: "miles, fix" }, hfield(d[3], d[2], "T"), afield(d[4]), cfield(d[0])].concat(tw ? [tower("118.825")] : []), d[0], "Hold " + num(d[4]) + " until the needle comes alive and you're on the course. Only then may you go down to the next altitude on the chart.");
    });
  });
  [["d1", "R18", "VELCI", "at or above", 3000], ["d2", "R18", "KARLA", "at", 3000], ["d3", "R36", "ONEME", "at or above", 3000], ["d4", "VDA", "BYP", "at or above", 3000], ["d5", "R18", "SASIE", "at", 3000], ["d6", "VDA", "BYP", "at or above", 2500]].forEach(function (d) {
    var nm = d[2] === "BYP" ? "Bonham" : "[" + d[2] + "]", circ = d[1] === "VDA" ? ", circle to land runway [r" + (d[0] === "d4" ? "18" : "36") + "]" : "", t = "proceed direct " + nm + ", cross " + nm + " " + d[3] + " [" + d[4] + "], cleared " + APN[d[1]][1] + " approach" + circ + ".";
    appr(d[0], "Lone Star Approach, " + t, t.charAt(0).toUpperCase() + t.slice(1), [{ k: "D", n: "Direct to", t: "place", a: d[2] === "BYP" ? "Bonham (BYP)" : d[2], ok: d[2] === "BYP" ? ["BYP", "BONHAM"] : [d[2]], ph: "fix", snd: d[2] }, { k: "A", n: "Cross it", t: "alt", v: [d[4]], a: d[3] + " " + num(d[4]), ph: "altitude" }, cfield(d[1])].concat(circ ? [{ k: "L", n: "Circle to land", t: "place", a: "Runway " + (d[0] === "d4" ? "18" : "36"), ok: [d[0] === "d4" ? "18" : "36"], ph: "runway" }] : []), d[1], "Here you fly your own way to the fix: in the GPS you load the approach with " + d[2] + " as its transition and activate it, or go direct to it." + (circ ? " The letter A means circling only: there's no straight-in." : ""));
  });
  [["m1", "180", 3000], ["m2", "360", 3000], ["m3", "270", 2400]].forEach(function (d, i) {
    var t = "fly heading [h" + d[1] + "], climb and maintain [" + d[2] + "], contact Lone Star Approach [f124.3].";
    appr(d[0], "McKinney Tower. On the go, " + t, t.charAt(0).toUpperCase() + t.slice(1), [hfield(d[1], ""), afield(d[2]), tower("124.3")], i === 1 ? "R36" : "R18", "When Tower gives you a heading and altitude for the go-around, that replaces the missed approach on the chart."); L[L.length - 1].who = "twr";
  });

  /* ---------------- the charts ---------------- */
  // w, h: how big each picture is. Places on it are [x, y, width, height] in the same dots
  var PLATES = { IL18: { f: "ils18", n: "ILS or LOC RWY 18", w: 1184, h: 1815 }, R18: { f: "rnav18", n: "RNAV (GPS) RWY 18", w: 1184, h: 1815 }, R36: { f: "rnav36", n: "RNAV (GPS) RWY 36", w: 1184, h: 1815 }, VDA: { f: "vordme-a", n: "VOR/DME-A", w: 1184, h: 1815 }, AD: { f: "airport", n: "Airport diagram", w: 1184, h: 1815 },
    GARL6: { f: "garland6", n: "Garland Six departure", w: 1815, h: 1184 }, JPOOL8: { f: "joepool8", n: "Joe Pool Eight departure", w: 1184, h: 1815 }, KING5: { f: "kingdom5", n: "Kingdom Five departure", w: 1815, h: 1184 }, TEX5: { f: "texoma5", n: "Texoma Five departure", w: 1184, h: 1815 } };
  var VALID = "24 DEC 2026 to 21 JAN 2027";
  var TOURS = {
    IL18: [
      ["Which chart is it?", [[780, 118, 352, 82]], "Start at the top right. This is the ILS or localizer approach to runway 18 at McKinney. Say the name out loud and check that it matches what you were cleared for."],
      ["Is it still good?", [[6, 715, 50, 380]], "The dates along the edge say when this chart is valid. This one is good from 24 December 2026 to 21 January 2027. After that you need a new one."],
      ["The top line", [[55, 118, 412, 84]], "The box at the top left is what you set up. The localizer is I-EFE on 109.35. The final approach course is 179. The touchdown zone is at 576 feet and the airport at 589."],
      ["The notes", [[55, 200, 748, 206]], "Read the notes before you fly it. Here you need DME. And if you can't get McKinney's altimeter setting, you use Dallas Love's and add 70 feet to the DA."],
      ["Who you talk to", [[55, 405, 1075, 78]], "The frequencies stand in the order you use them: ATIS, then Lone Star Approach on 124.3, then McKinney Tower on 118.825, then Ground."],
      ["The plan view", [[400, 482, 728, 766]], "This is the view from above. The feathered arrow is the localizer. The thick line is the way you fly, down to the runway."],
      ["The localizer's box", [[340, 998, 210, 94]], "Each station has a box with its frequency and its Morse code. Tune 109.35, then listen for I-EFE to be sure it's the right one."],
      ["JIPUK", [[640, 868, 100, 110]], "JIPUK is 6.2 miles on the I-EFE DME. It's the initial fix, and it's where the final approach begins. You can also find it on Bonham at 24.1 miles."],
      ["The procedure turn", [[535, 520, 180, 270]], "Without radar you turn around here. Fly outbound on 359, turn to 044, come back on 224, and join 179 inbound. Stay within 10 miles. With vectors to final you don't fly it."],
      ["The safe altitude", [[910, 1010, 216, 232]], "MSA is the minimum safe altitude. Within 30 miles of Bonham, 3800 feet keeps you 1000 feet above everything. It's for emergencies, not for flying the approach."],
      ["The side view", [[400, 1250, 728, 312]], "The profile shows your altitudes from the side. You come in on 179 at 2400, go down to 2100, and catch the glide slope there."],
      ["Where the final starts", [[690, 1290, 210, 215]], "The lightning bolt at 2100 shows where the ILS final approach begins: when you meet the glide slope at 2100 feet. Passing JIPUK, check that your altitude reads about 2100."],
      ["LIRNE, for the localizer", [[555, 1380, 180, 165]], "The star means localizer only. If the glide slope is out, you can't go below 1420 until LIRNE, at 4.1 DME. The V shows the visual descent point, at 2.5 DME."],
      ["How low you can go", [[400, 1562, 728, 136]], "These are your minimums. On the ILS you go down to 776 feet on the altimeter, 200 feet above the touchdown zone, and need a half mile of visibility. At 776 you see the runway or its lights, or you go missed."],
      ["Going missed, in words", [[888, 203, 240, 202]], "Climb to 1500, then a climbing left turn to 2400 on heading 360. Join the 042 radial of Maverick to BRDJE, 41.5 DME, and hold."],
      ["Going missed, in pictures", [[400, 1250, 308, 102]], "The same four steps as small pictures: up to 1500, left to 2400 on heading 360, the 042 radial, BRDJE. These are what you remember when you're busy."],
      ["Timing", [[55, 1616, 345, 82]], "For the localizer approach there's a time from JIPUK to the runway. At 90 knots over the ground it's 3 minutes and 5 seconds."],
      ["The runway and its lights", [[55, 1095, 345, 520]], "The runway is 7002 feet long and 150 wide. Runway 18 has a MALSR, which is the approach lights with flashers. The P on the left at each end is the PAPI."]
    ],
    R18: [
      ["Which chart is it?", [[750, 118, 380, 82]], "This is the GPS approach to runway 18. On the GNX 375 it's listed as RNAV 18, LPV."],
      ["The WAAS box", [[55, 118, 384, 84]], "W18A is the approach's ID. When the approach is loaded, the GPS shows the same ID, so you can check that you have the right one. The course is 179."],
      ["Radar required", [[108, 545, 300, 50]], "Radar required: you need Lone Star Approach to bring you in. You can't start this one on your own."],
      ["Three ways in", [[500, 478, 470, 200]], "SASIE and KARLA are the initial fixes. Both lead to VELCI, the intermediate fix, at 3000 feet. With vectors you join between VELCI and IKOTY."],
      ["The final fix", [[555, 820, 130, 70]], "IKOTY is where the final approach begins. Cross it at 2300 feet. From there it's a 3 degree path down."],
      ["The side view", [[400, 1243, 728, 266]], "VELCI at 3000, IKOTY at 2300, then the glidepath. The 1420 at LIRNE has a star: it's only for LNAV, when you have no glidepath."],
      ["Your minimums", [[400, 1508, 728, 188]], "With LPV showing on the screen you go to 776 feet. If it says LNAV, your lowest altitude is 920, and you don't go below it until you see the runway."],
      ["Going missed", [[930, 203, 198, 134], [620, 1075, 170, 168]], "Simple here: climb to 3000, straight to ONEME, and hold. Inbound is 359, right turns, with 4 mile legs. The GPS draws it all for you once you activate the missed approach."]
    ],
    R36: [
      ["Which chart is it?", [[750, 118, 380, 82]], "The GPS approach to runway 36, from the south. Its ID is W36A and the course is 359."],
      ["The way in", [[460, 870, 320, 320]], "TACKE and BACKS are far to the south, 26 and 29 miles out. Both lead to ONEME at 3000 feet. Most of the time you get vectors instead."],
      ["The final fix", [[520, 680, 115, 60]], "ILEZY is the final approach fix. Cross it at 2000 feet."],
      ["The side view", [[55, 1195, 728, 262]], "This time it runs from left to right: ONEME at 3000, ILEZY at 2000, then the 3 degree path to the runway."],
      ["Your minimums", [[55, 1457, 728, 240]], "LPV goes to 789 feet with three quarters of a mile. LNAV/VNAV goes to 850, and LNAV to 940. Look at the screen to see which one you have."],
      ["Going missed", [[930, 203, 198, 198], [950, 478, 178, 174]], "Climb to 3000, direct VELCI, and hold. Inbound is 179. VELCI is the same fix that begins the approach to runway 18."]
    ],
    VDA: [
      ["Which chart is it?", [[890, 118, 240, 82]], "VOR DME alpha. A letter instead of a runway number means circling only: the course doesn't line up with a runway."],
      ["It starts at Bonham", [[890, 365, 226, 160]], "Bonham is the initial fix, on 114.6. You fly away from it, outbound on the 214 radial, so the DME counts up."],
      ["Step by step down", [[400, 1390, 728, 225]], "2500 until REDGE at 11.9 miles. 2400 until BIRRD at 21.9. After BIRRD you go down to your minimums."],
      ["Where it ends", [[440, 925, 190, 76]], "WILOM, at 27.5 miles, is the missed approach point. If you don't see the airport by then, you go missed."],
      ["Circling minimums", [[400, 1615, 728, 82]], "In our airplane, category A, it's 1360 feet and 1 mile. You stay at 1360 until you're in a position to land normally."],
      ["Going missed", [[640, 203, 490, 80]], "A climbing left turn to 2400, back to BIRRD on the 214 radial, and hold."]
    ],
    GARL6: [
      ["A departure chart", [[1680, 50, 82, 425]], "Garland Six is a departure for going east. GARL6 is its name in the flight plan and in the GPS."],
      ["Top altitude", [[540, 53, 268, 96]], "Top altitude assigned by ATC: the chart gives you no altitude. You climb to what your clearance says, and no higher."],
      ["How it begins", [[1380, 55, 300, 46]], "Radar and DME required. After takeoff you fly the heading you're given, and Lone Star vectors you to your route."],
      ["The transitions", [[1000, 745, 560, 330]], "A transition is where the route leaves the chart. Tyler: on the 094 radial of Maverick to ROCKK, then 123 to Tyler. In a clearance it sounds like: Garland Six departure, Tyler transition."],
      ["The numbers on a line", [[1112, 795, 112, 125]], "3500 is the lowest altitude for that leg. 2200 with a star is the height that keeps you clear of obstacles. 123 is the course and 32 the miles."],
      ["Who you talk to", [[140, 60, 260, 190]], "Lone Star Departure is on 124.3. That's the F in CRAFT. When the tower's closed you get your clearance on 121.35."]
    ]
  };
  // c: which chart, r: where the answer stands, o: the first one is right
  var QUIZ = [
    { c: "IL18", q: "What frequency do you tune for this ILS?", o: ["109.35", "114.6", "113.1", "118.825"], r: [55, 118, 150, 84], w: "The localizer I-EFE is on 109.35. 114.6 is Bonham and 113.1 is Maverick." },
    { c: "IL18", q: "What is the final approach course?", o: ["179\u00b0", "359\u00b0", "221\u00b0", "044\u00b0"], r: [200, 118, 94, 84], w: "APP CRS 179. 359 is the way out on the procedure turn." },
    { c: "IL18", q: "Flying the ILS, what is your decision altitude?", o: ["776 ft", "920 ft", "1040 ft", "576 ft"], r: [400, 1592, 728, 26], w: "S-ILS 18 goes to 776. 920 is for the localizer without a glide slope, and 576 is the touchdown zone." },
    { c: "IL18", q: "The glide slope fails. How low may you go before you see the runway (category A)?", o: ["920 ft", "776 ft", "1420 ft", "1040 ft"], r: [400, 1618, 728, 26], w: "Without the glide slope it's a localizer approach: S-LOC 18, 920 feet." },
    { c: "IL18", q: "At what altitude do you meet the glide slope?", o: ["2100 ft", "2400 ft", "1420 ft", "1500 ft"], r: [700, 1380, 200, 130], w: "The lightning bolt points at 2100." },
    { c: "IL18", q: "Where is JIPUK on the I-EFE DME?", o: ["6.2", "4.1", "24.1", "2.5"], r: [640, 868, 100, 110], w: "6.2 on I-EFE. 24.1 is the distance from Bonham." },
    { c: "IL18", q: "What is the first step of the missed approach?", o: ["Climb to 1500", "Turn left to 360\u00b0", "Climb to 3000 direct ONEME", "Turn right to 2400"], r: [400, 1250, 72, 102], w: "First 1500 straight ahead. The climbing left turn to 2400 on heading 360 comes after that." },
    { c: "IL18", q: "On the missed approach, which way do you turn?", o: ["Left", "Right", "You don't turn"], r: [888, 203, 240, 202], w: "Climbing left turn to 2400 on heading 360." },
    { c: "IL18", q: "Where do you hold after the missed approach?", o: ["BRDJE", "ONEME", "JIPUK", "LIRNE"], r: [850, 745, 130, 150], w: "BRDJE, 41.5 DME on the 042 radial of Maverick (TTT)." },
    { c: "IL18", q: "How far out may you go on the procedure turn?", o: ["10 NM", "4.6 NM", "30 NM", "6.2 NM"], r: [960, 1265, 160, 60], w: "Remain within 10 NM." },
    { c: "IL18", q: "You lost McKinney's altimeter setting and use Dallas Love's. What's your DA now?", o: ["846 ft", "776 ft", "856 ft", "706 ft"], r: [55, 255, 748, 150], w: "Increase all DA 70 feet: 776 + 70 = 846. The 80 feet are for the MDAs." },
    { c: "IL18", q: "What does the star at 1420 mean?", o: ["Only for the localizer approach", "Only at night", "Only for category A", "Only with DME"], r: [400, 1355, 340, 180], w: "LOC only, says the note at the left. On the glide slope you don't level off there." },
    { c: "IL18", q: "Localizer approach at 90 knots over the ground. How long from JIPUK to the missed approach point?", o: ["3:05", "4:37", "2:19", "1:51"], r: [55, 1616, 345, 82], w: "4.6 miles at 90 knots: 3 minutes 5 seconds." },
    { c: "IL18", q: "What equipment does the note say you need?", o: ["DME", "ADF", "Radar", "Two VORs"], r: [55, 205, 300, 45], w: "DME required." },
    { c: "IL18", q: "What visibility do you need for the ILS?", o: ["1/2 mile", "3/4 mile", "1 mile", "5/8 mile"], r: [400, 1592, 728, 26], w: "776 and a half: the number behind the dash is the visibility in miles." },
    { c: "R18", q: "Which fix is the final approach fix?", o: ["IKOTY", "VELCI", "LIRNE", "SASIE"], r: [555, 820, 130, 70], w: "IKOTY, marked FAF, and the cross in the side view." },
    { c: "R18", q: "How low do you go when the GPS shows LPV?", o: ["776 ft", "920 ft", "1040 ft", "1420 ft"], r: [400, 1538, 728, 54], w: "LPV DA 776, with a half mile." },
    { c: "R18", q: "The GPS drops from LPV to LNAV. What's your lowest altitude now (category A)?", o: ["920 ft", "776 ft", "1420 ft", "846 ft"], r: [400, 1592, 728, 52], w: "LNAV MDA 920. And LIRNE at 1420 counts now too." },
    { c: "R18", q: "What's the altitude over VELCI?", o: ["At or above 3000", "At or above 2300", "Exactly 3800", "At or above 1420"], r: [950, 1255, 150, 80], w: "3000 with a line under it: at or above." },
    { c: "R18", q: "You go missed. Where to?", o: ["Climb to 3000 direct ONEME", "Climb to 2400 to BRDJE", "Climb to 3000 direct VELCI", "Left turn to BIRRD"], r: [930, 203, 198, 134], w: "Climb to 3000 direct ONEME and hold." },
    { c: "R18", q: "Which ID should the GPS show when this approach is loaded?", o: ["W18A", "I-EFE", "W36A", "87102"], r: [55, 118, 130, 84], w: "W18A. 87102 is the channel number." },
    { c: "R18", q: "From KARLA, what course and altitude take you to VELCI?", o: ["258\u00b0 at 3000", "167\u00b0 at 3000", "179\u00b0 at 2300", "258\u00b0 at 2300"], r: [720, 570, 250, 95], w: "3000, 258 degrees, 9.2 miles." },
    { c: "R18", q: "How long are the legs of the hold at ONEME?", o: ["4 NM", "1 minute", "6 NM", "2.5 NM"], r: [620, 1075, 170, 168], w: "4 NM is written at the end of the racetrack." },
    { c: "R18", q: "How far is it from IKOTY to LIRNE?", o: ["2.8 NM", "1.6 NM", "6 NM", "2.5 NM"], r: [600, 1485, 160, 26], w: "2.8 miles between them. 2.5 is from LIRNE to the runway." },
    { c: "R36", q: "What is the decision altitude with LPV on runway 36?", o: ["789 ft", "776 ft", "850 ft", "940 ft"], r: [55, 1485, 728, 54], w: "789, and three quarters of a mile. 776 is for the other end." },
    { c: "R36", q: "What altitude do you cross ILEZY at?", o: ["2000 ft", "2300 ft", "3000 ft", "1420 ft"], r: [290, 1250, 180, 155], w: "ILEZY, the final approach fix, at 2000." },
    { c: "R36", q: "Where do you hold after going missed?", o: ["VELCI", "ONEME", "ILEZY", "BRDJE"], r: [950, 478, 178, 174], w: "Climb to 3000 direct VELCI and hold." },
    { c: "R36", q: "Which approach lights does runway 36 have?", o: ["MALS", "MALSR", "ALSF-2", "None"], r: [852, 203, 80, 200], w: "MALS. The MALSR, with the flashers, is at runway 18." },
    { c: "R36", q: "What does RADAR REQUIRED mean for you?", o: ["ATC has to see you on radar to start it", "Your airplane needs weather radar", "It only works above 3000 ft", "You need a transponder code of 1200"], r: [105, 485, 305, 45], w: "Lone Star has to have you on radar and bring you in." },
    { c: "VDA", q: "What does the letter A in VOR/DME-A tell you?", o: ["Circling minimums only", "Category A airplanes only", "It's the first of two", "Autopilot only"], r: [890, 118, 240, 82], w: "A letter instead of a runway: no straight-in minimums." },
    { c: "VDA", q: "Where do you go missed?", o: ["WILOM, 27.5 DME", "BIRRD, 21.9 DME", "REDGE, 11.9 DME", "At 1360 ft"], r: [440, 925, 190, 76], w: "WILOM, 27.5 miles from Bonham." },
    { c: "VDA", q: "What is the lowest altitude between REDGE and BIRRD?", o: ["2400 ft", "2500 ft", "1360 ft", "3800 ft"], r: [640, 1470, 250, 130], w: "2400 after REDGE, until you pass BIRRD." },
    { c: "VDA", q: "Circling in category A: how low, and with what visibility?", o: ["1360 ft, 1 mile", "1380 ft, 2 1/2 miles", "1040 ft, 1 mile", "776 ft, 1/2 mile"], r: [524, 1640, 150, 58], w: "1360-1. The 1040 is on the ILS chart." },
    { c: "AD", q: "Which frequency gives you your IFR clearance when the tower is closed?", o: ["121.35", "121.875", "119.925", "122.95"], r: [55, 262, 215, 46], w: "CLNC DEL 121.35, when the tower's closed." },
    { c: "AD", q: "What has to be read back, always?", o: ["All runway holding instructions", "The ATIS", "The wind", "Nothing on the ground"], r: [108, 1245, 345, 105], w: "It says so on the diagram: readback of all runway holding instructions is required." },
    { c: "GARL6", q: "Garland Six, Tyler transition. Which way from ROCKK?", o: ["123\u00b0 to Tyler", "099\u00b0 to Gregg County", "041\u00b0 to Paris", "064\u00b0 to Texarkana"], r: [1000, 745, 320, 330], w: "From ROCKK on 123 to TYR." },
    { c: "GARL6", q: "Who gives you your altitude on this departure?", o: ["ATC", "The chart: 3500", "The chart: 5000", "You choose"], r: [540, 53, 268, 96], w: "Top altitude: assigned by ATC." },
    { c: "GARL6", q: "What's your departure frequency?", o: ["124.3", "118.825", "121.875", "113.1"], r: [140, 60, 260, 190], w: "Lone Star Departure, 124.3." }
  ];

  /* ---------------- what's said in the practice approaches ---------------- */
  var CALLS = {
    "x-r18-1": ["app", "Lone Star Approach, radar contact. Fly heading [h360], descend and maintain [3000], expect vectors [RNAV] runway [r18] approach."], "x-r18-2": ["app", "Turn left heading [h270]."], "x-r18-3": ["app", "You're [d7] miles from [IKOTY], turn left heading [h210], maintain [3000] until established, cleared [RNAV] runway [r18] approach."],
    "x-r36-1": ["app", "Lone Star Approach, radar contact. Fly heading [h180], descend and maintain [3000], expect vectors [RNAV] runway [r36] approach."], "x-r36-2": ["app", "Turn left heading [h090]."], "x-r36-3": ["app", "You're [d7] miles from [ILEZY], turn left heading [h030], maintain [3000] until established, cleared [RNAV] runway [r36] approach."],
    "x-i18-1": ["app", "Lone Star Approach, radar contact. Fly heading [h360], descend and maintain [2400], expect vectors [ILS] runway [r18] approach."], "x-i18-2": ["app", "Turn right heading [h090]."], "x-i18-3": ["app", "You're [d6] miles from [JIPUK], turn right heading [h150], maintain [2400] until established on the localizer, cleared [ILS] runway [r18] approach."],
    "x-k18-1": ["app", "Lone Star Approach, radar contact. Descend and maintain [3000], expect the [RNAV] runway [r18] approach, [KARLA] transition."], "x-k18-3": ["app", "Proceed direct [KARLA], cross [KARLA] at [3000], cleared [RNAV] runway [r18] approach."],
    "x-tower": ["app", "Contact McKinney Tower [f118.825]."], "x-land18": ["twr", "McKinney Tower, runway [r18], cleared to land."], "x-land36": ["twr", "McKinney Tower, runway [r36], cleared to land."], "x-missed": ["twr", "Fly the published missed approach, contact Lone Star Approach [f124.3]."], "x-back": ["app", "Lone Star Approach, radar contact, climb and maintain [3000], hold as published. Say intentions."], "x-backi": ["app", "Lone Star Approach, radar contact, climb and maintain [2400], hold as published. Say intentions."],
    "x-again": ["app", "Turn to the heading I gave you, please."]
  };

  /* ---------------- the list of recordings ---------------- */
  function plain(t) { return t.replace(/I-EFE/g, "India, Echo Foxtrot Echo").replace(/\bLNAV\/VNAV\b/g, "L-nav V-nav").replace(/\bLNAV\b/g, "L-nav").replace(/VOR DME alpha/g, "VOR DME Alpha").replace(/GARL6/g, "G A R L six").replace(/W18A/g, "W one eight A").replace(/W36A/g, "W three six A").replace(/GNX 375/g, "G N X three seven five")
    .replace(/\b(JIPUK|VELCI|ONEME|IKOTY|ILEZY|KARLA|SASIE|TACKE|BACKS|LIRNE|BRDJE|BIRRD|REDGE|WILOM|RNAV|PAPI)\b/g, function (m) { return FIX[m]; }).replace(/\bROCKK\b/g, "Rock").replace(/\b(109\.35|114\.6|113\.1|124\.3|118\.825|121\.35)\b/g, dig).replace(/\brunway (18|36)\b/g, function (m, r) { return "runway " + dig(r); })
    .replace(/\b(179|359|360|044|224|042|214|123|094|258)\b/g, dig).replace(/\b([1-7])(\d)00\b/g, function (m, t, h) { return alt(+(t + h + "00")); }).replace(/\b(1420|1360|7002)\b/g, function (m) { return { 1420: "one thousand four twenty", 1360: "one thousand three sixty", 7002: "seven thousand two" }[m]; }).replace(/\b(776|576|589|789|850|920|940)\b/g, function (m) { return W0[+m[0]] + " " + { 76: "seventy six", 89: "eighty nine", 50: "fifty", 20: "twenty", 40: "forty" }[m.slice(1)]; }); }
  function lines() {
    var o = {}; L.forEach(function (c) { o[c.id + ".mp3"] = [c.who, say(c.text)]; o[c.id + "-r.mp3"] = ["pilot", say(c.back)]; }); Object.keys(CALLS).forEach(function (k) { o[k + ".mp3"] = [CALLS[k][0], say(CALLS[k][1])]; });
    (window.CHAIR_FLYING_DATA ? window.CHAIR_FLYING_DATA.airplanes : []).forEach(function (p) { ["gnd", "app", "twr", "pilot"].forEach(function (w) { o["cs-" + w + "-" + tail(p) + ".mp3"] = [w, callsign(p) + (w === "pilot" ? "." : ",")]; }); });
    Object.keys(TOURS).forEach(function (k) { TOURS[k].forEach(function (s, i) { o["tour-" + k.toLowerCase() + "-" + (i + 1) + ".mp3"] = ["teacher", plain(s[2])]; }); }); return o;
  }
  function tail(p) { return p.tail.replace(/^N/, "").toLowerCase(); }
  var PH = { A: "Alpha", E: "Echo", T: "Tango" };
  function callsign(p) { return "Pipistrel " + p.tail.replace(/^N/, "").split("").map(function (c) { return /\d/.test(c) ? W1[+c] : PH[c] || c; }).join(" "); }
  window.CHAIR_FLYING_IFR = { CLEARANCES: L, PLATES: PLATES, TOURS: TOURS, QUIZ: QUIZ, CALLS: CALLS, VALID: VALID, show: show, say: say, num: num, lines: lines, tail: tail };
})();
