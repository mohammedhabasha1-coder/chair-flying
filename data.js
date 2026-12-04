/*
  ============================================================
  CHAIR FLYING — DATA FILE
  ============================================================
  This is the ONLY file you need to edit to add airplanes,
  scenarios, or random problems. You never need to touch game.js.

  Simple rules so nothing breaks:
   - Keep every "quote mark" and comma where it is.
   - Text goes inside "double quotes".
   - Each item in a list ends with a comma (the last one may too).
   - After you edit, open the app and try your change.

  WORDS IN {CURLY BRACKETS} ARE FILLED IN BY THE GAME:
    {callsign}  ->  e.g. Pipistrel 227AT
    {tail}      ->  e.g. N227AT
    {runway}    ->  e.g. 36
    {dir}       ->  left or right (traffic direction for that runway)
    {Dir}       ->  Left or Right (same, with a capital letter)
    {tpa}       ->  pattern altitude, e.g. 1,600
    {hdg}       ->  runway heading, e.g. 360
  ============================================================
*/

window.CHAIR_FLYING_DATA = {

  /* ----------------------------------------------------------
     AIRPLANE TYPES
     One entry per kind of airplane. "speeds" shows on the
     briefing screen as a quick reminder.
     ---------------------------------------------------------- */
  airplaneTypes: {
    "pipistrel-alpha": {
      name: "Pipistrel Alpha Trainer",
      speeds: [
        ["Rotate (normal)", "55 KIAS"],
        ["Rotate (short field)", "50 KIAS"],
        ["Vx (best angle)", "58 KIAS"],
        ["Vy (best rate)", "76 KIAS"],
        ["Enroute climb", "80 KIAS"],
        ["Pattern (downwind)", "80-85 KIAS (~4800 RPM)"],
        ["Base (flaps +1)", "65 KIAS"],
        ["Final (flaps +2)", "55 KIAS"],
        ["Best glide", "69 KIAS"],
        ["Vfe flaps +1", "70 KIAS"],
        ["Vfe flaps +2", "60 KIAS"],
        ["Vs0 / Vs1", "42 / 49 KIAS"],
        ["Va (max gross)", "92 KIAS"],
        ["Vno / Vne", "104 / 130 KIAS"],
        ["Max takeoff weight", "1,212 lb"],
        ["Usable fuel", "12.7 gal"],
        ["Min takeoff oil temp", "160°F (170°F better)"],
        ["Oil temp / pressure", "75-245°F / 60-90 psi"]
      ]
    }
    /* To add a Cessna 172 later, copy the block above, put a
       comma after the closing } of the Pipistrel, and change
       the id ("cessna-172"), name and speeds. */
  },

  /* ----------------------------------------------------------
     AIRPLANES (the ones you can pick on the start screen)
     "type" must match one of the airplane types above.
     ---------------------------------------------------------- */
  airplanes: [
    { tail: "N227AT", callsign: "Pipistrel 227AT", type: "pipistrel-alpha" },
    { tail: "N214EA", callsign: "Pipistrel 214EA", type: "pipistrel-alpha" }
  ],

  /* ----------------------------------------------------------
     SCENARIOS
     Each scenario is a list of phases. Each phase has:
       name      - shown as the answer to "What's the next phase?"
       hint      - why this phase comes next (shown if you pick wrong)
       situation - (optional) what's happening / what ATC says
       steps     - in the RIGHT order. The game shuffles them.
                   Each step: { text: "...", why: "..." }
     ---------------------------------------------------------- */
  scenarios: [
    {
      id: "ktki-pattern",
      title: "Traffic Pattern",
      airport: "McKinney (KTKI)",
      description: "One trip around the pattern, full stop. Run-up to parking.",
      airplaneType: "pipistrel-alpha",

      // Runways you can pick. dir = traffic direction for that runway.
      runways: [
        { id: "36", dir: "right", hdg: "360" },
        { id: "18", dir: "left",  hdg: "180" }
      ],
      tpa: "1,600",

      phases: [
        {
          id: "before-takeoff",
          name: "Before Takeoff",
          hint: "Every flight starts with the run-up and checklists, before you cross the hold short line.",
          situation: "You're in the run-up area for runway {runway}. Engine running, taxi done.",
          steps: [
            { text: "Brakes set",
              why: "The plane must not roll forward while you run the engine up." },
            { text: "Oil temp at least 160°F (170°F better)",
              why: "Our SOP: minimum takeoff oil temp is 160°F, 170°F preferred. Check it before the engine test." },
            { text: "Engine Test checklist complete",
              why: "Our SOP: do the Engine Test and Before Takeoff checklists before crossing the hold short line." },
            { text: "Before Takeoff checklist complete, flaps +1",
              why: "We take off with flaps +1. Never take off with flaps 0." },
            { text: "Takeoff briefing: speeds, and what to do if the engine quits",
              why: "Our SOP: brief engine failure on the takeoff roll and right after takeoff, so you've already decided what to do." },
            { text: "Taxi up to the hold short line and stop",
              why: "All checks are done before you reach the line. Don't cross it without a clearance." },
            { text: "Radio: \"McKinney Tower, {callsign}, holding short runway {runway}, ready for departure, closed traffic.\"",
              why: "Tell Tower who you are, where you are, that you're ready, and that you'll stay in the pattern." }
          ]
        },
        {
          id: "takeoff",
          name: "Takeoff",
          hint: "After the run-up and your ready call, Tower clears you for takeoff.",
          situation: "Tower: \"{callsign}, runway {runway}, cleared for takeoff, make {dir} closed traffic.\"",
          steps: [
            { text: "Read back: \"Cleared for takeoff runway {runway}, {dir} closed traffic, {callsign}.\"",
              why: "Always read back a runway clearance before you move." },
            { text: "Landing light on",
              why: "Our SOP: landing light on before you take the runway." },
            { text: "Check final is clear, then taxi onto the runway",
              why: "Even with a clearance, look for anyone landing before you roll onto the runway." },
            { text: "Line up on centerline, heading matches compass ({hdg}°)",
              why: "Our SOP: check the heading matches the compass so you know you're on the right runway." },
            { text: "Controls set for the wind",
              why: "Set aileron into the wind before you roll, so a gust can't lift a wing." },
            { text: "Brakes off",
              why: "Release the brakes before adding power." },
            { text: "Full throttle, smoothly",
              why: "Smooth power keeps you straight and is easy on the engine." },
            { text: "Say \"Gauges green\"",
              why: "Our SOP: check the engine at full power while there's still runway to stop." },
            { text: "Say \"Airspeed alive\"",
              why: "If the airspeed isn't rising, stop. Check it before you need it to rotate." },
            { text: "Rotate at 50-55 KIAS",
              why: "POH rotate speed: 55 KIAS normal, 50 KIAS short field." }
          ]
        },
        {
          id: "upwind",
          name: "Upwind / Climb",
          hint: "After liftoff you climb straight out over the runway: that's the upwind leg.",
          situation: "Wheels off the ground, flaps +1, climbing.",
          steps: [
            { text: "Climb straight out, stay over centerline (correct for drift)",
              why: "Our standard: keep wind-drift correction through the takeoff and climb." },
            { text: "At 60 KIAS: flaps 0",
              why: "Our SOP: retract the flaps once you reach 60 knots, before you pass the 70 KIAS flaps +1 limit." },
            { text: "Pitch for Vy 76 KIAS, trim",
              why: "Vy gives the most height per minute. Hold it +/- 5 knots." },
            { text: "Keep full power: if speed builds, pitch up",
              why: "This plane overspeeds quickly. Our SOP: fix it with pitch. Don't pull the throttle in the climb." },
            { text: "Past the runway end and within 300 ft of {tpa} ft",
              why: "Our SOP: start the crosswind turn past the departure end, within 300 ft of pattern altitude." },
            { text: "Look {dir} for traffic",
              why: "Always clear the side you're turning toward before you turn." }
          ]
        },
        {
          id: "crosswind",
          name: "Crosswind",
          hint: "From upwind you turn 90° {dir} onto the crosswind leg.",
          situation: "Past the end of runway {runway}, climbing at 76 KIAS.",
          steps: [
            { text: "Turn {dir} to crosswind",
              why: "The pattern for runway {runway} is {dir} traffic." },
            { text: "Keep climbing at 76 KIAS",
              why: "Hold Vy through the turn until you reach pattern altitude." },
            { text: "Correct for wind: track square to the runway",
              why: "A crab angle keeps the pattern a neat rectangle." },
            { text: "Look {dir} for traffic before turning downwind",
              why: "Other planes may be joining the downwind. Look before you turn." }
          ]
        },
        {
          id: "downwind",
          name: "Downwind",
          hint: "After crosswind you turn {dir} again onto downwind, flying the opposite way to landing.",
          situation: "Turning onto {dir} downwind for runway {runway}.",
          steps: [
            { text: "Turn {dir} downwind, parallel to the runway",
              why: "Fly about ½ mile out so base and final are a normal size." },
            { text: "At {tpa} ft: pitch level, let speed build to 85 KIAS",
              why: "Our SOP: on reaching pattern altitude, pitch for level flight and accelerate to 85 knots." },
            { text: "Power to about 4800 RPM (80-85 KIAS), trim",
              why: "Our SOP: about 4800 RPM holds 80-85 knots on downwind." },
            { text: "Before Landing checklist complete",
              why: "Do it now, while things are calm, before the radio gets busy." },
            { text: "Radio at midfield: \"{callsign}, midfield {dir} downwind, full stop.\"",
              why: "Tell Tower where you are so they can put you in line." },
            { text: "Read back: \"Cleared to land runway {runway}, {callsign}.\"",
              why: "Never land without a landing clearance. Read it back." },
            { text: "Abeam touchdown point: power to about 3500 RPM, start down",
              why: "Our SOP: abeam the touchdown point, about 3500 RPM starts a normal descent." }
          ]
        },
        {
          id: "base",
          name: "Base",
          hint: "With the touchdown point about 45° behind you, you turn {dir} onto base.",
          situation: "Descending on downwind, touchdown point 45° behind you.",
          steps: [
            { text: "Look for traffic on base and final",
              why: "Someone could be on a long final or a straight-in. Clear before you turn." },
            { text: "Turn {dir} base",
              why: "Turning at 45° past the touchdown point gives a normal-size pattern." },
            { text: "Check below 70 KIAS, then flaps +1",
              why: "Vfe for flaps +1 is 70 KIAS. Our SOP puts flaps +1 on base." },
            { text: "Pitch for 65 KIAS, keep descending, trim",
              why: "Our SOP: 65 knots on base with flaps +1." },
            { text: "Too high or low? Fix it with power",
              why: "Power controls your glidepath. Pitch holds your speed." },
            { text: "Lead the turn to final",
              why: "Start the turn early so you don't overshoot. Never fix an overshoot with a steep turn." }
          ]
        },
        {
          id: "final",
          name: "Final",
          hint: "Base turns into final: lined up with the runway, coming down.",
          situation: "Rolling out on final for runway {runway}. Cleared to land.",
          steps: [
            { text: "Roll out on centerline, wind correction in",
              why: "Line up early. Stay within the runway edges (stable approach)." },
            { text: "Check below 60 KIAS, then flaps +2",
              why: "Vfe for flaps +2 is 60 KIAS. Our SOP puts flaps +2 on final." },
            { text: "Pitch for 55 KIAS, trim",
              why: "Our SOP: 55 knots on final with flaps +2, +/- 5." },
            { text: "Aim point steady, first third of the runway",
              why: "Stable approach: normal descent rate, touchdown in the first third. No diving or big power changes." },
            { text: "At 200 ft AGL say \"Stable, continue\" (or \"Unstable, go-around\")",
              why: "Our SOP: check the stable approach rules at 200 ft. If anything is off, go around." }
          ]
        },
        {
          id: "landing",
          name: "Landing",
          hint: "After a stable final comes the flare and touchdown.",
          situation: "Short final, stable, crossing the runway threshold.",
          steps: [
            { text: "Power to idle over the threshold",
              why: "Our SOP: power at idle by the time you cross the threshold." },
            { text: "Round out a few feet above the runway",
              why: "Change from descending to flying level just above the runway." },
            { text: "Hold it off, stay on centerline",
              why: "Let the speed bleed off. Our SOP: stay aligned over centerline in the flare." },
            { text: "Touch down on the main wheels",
              why: "Land slow, near stall speed, mains first. A nose-first landing can damage the nose gear." },
            { text: "Lower the nose gently",
              why: "Let the nose wheel down softly once the mains are on." },
            { text: "Roll-out: rudder for centerline, controls for wind",
              why: "Our SOP: keep steering with rudder and keep wind correction in all the way through the roll-out." }
          ]
        },
        {
          id: "after-landing",
          name: "After Landing",
          hint: "Once you've slowed down on the runway, you exit and clean up.",
          situation: "Slowed to taxi speed on runway {runway}.",
          steps: [
            { text: "Exit at the first taxiway (or where Tower says)",
              why: "Our SOP: get off the runway at the first available exit for the next plane." },
            { text: "Past the hold short line: full stop",
              why: "You're not clear of the runway until the whole plane is past the hold short line." },
            { text: "After Landing checklist complete",
              why: "Our SOP: only after you're clear and stopped, so you don't grab the wrong control while rolling." },
            { text: "Radio: \"McKinney Ground, {callsign}, clear of runway {runway}, taxi to parking.\"",
              why: "Tower hands you to Ground for taxi. Call Ground when Tower tells you to." },
            { text: "Taxi with controls set for the wind",
              why: "Our SOP: position controls for the wind. On hot days keep the RPM up so the engine doesn't quit." }
          ]
        }
      ],

      /* --------------------------------------------------------
         RANDOM PROBLEMS
         Turned on with "Surprise problem" on the briefing screen.
           atPhase  - the phase id where the problem happens.
                      The problem's steps replace that phase.
           thenGoTo - phase id to continue from afterwards,
                      or "end" to finish the flight.
         -------------------------------------------------------- */
      problems: [
        {
          id: "engine-failure-climbout",
          name: "Engine Failure on Climbout",
          atPhase: "upwind",
          thenGoTo: "end",
          situation: "About 300 ft above the ground on climbout, the engine goes quiet! Too low to turn back.",
          steps: [
            { text: "Nose down: pitch for best glide 69 KIAS",
              why: "A - Airspeed first. Without power you lose speed fast. Get the nose down now." },
            { text: "Pick a landing spot ahead, small turns only",
              why: "B - Best landing spot. Turning back to the runway from low altitude is a deadly mistake. Land ahead." },
            { text: "Radio: \"Mayday, {callsign}, engine failure, landing straight ahead.\"",
              why: "D - Declare. Tower is already listening. Make the call before you turn the master off." },
            { text: "Fuel valve closed, fuel pump off, ignition off",
              why: "Securing checklist: too low to restart. Shutting off fuel and ignition lowers the fire risk." },
            { text: "Flaps +2 when landing is assured",
              why: "Securing checklist: flaps +2 only once you're sure you'll make your spot." },
            { text: "Master switch off just before touchdown",
              why: "Securing checklist: master off just before touchdown, after the radio calls are done." },
            { text: "Belts tight, touch down slow",
              why: "Land at the slowest safe speed to take the least energy into the crash." }
          ]
        },
        {
          id: "go-around-final",
          name: "Go-Around on Final",
          atPhase: "final",
          thenGoTo: "crosswind",
          situation: "On final, flaps +2, 55 KIAS. Tower: \"{callsign}, go around, aircraft on the runway.\"",
          steps: [
            { text: "Full throttle (Cram)",
              why: "Our SOP: Cram, Climb, Clean. Power first, every time." },
            { text: "Pitch to climb at Vx 58 KIAS (Climb)",
              why: "Climb right away. With flaps +2, keep the speed low. Vfe for flaps +2 is 60 KIAS." },
            { text: "Positive rate on the VSI: flaps +1 (Clean)",
              why: "Our SOP: flaps to +1 only after the VSI shows a climb, or you may sink." },
            { text: "Climb established: flaps 0, pitch for Vy 76 KIAS",
              why: "Our SOP: take the flaps up in steps once you're climbing. Then hold Vy." },
            { text: "Radio: \"{callsign}, going around.\"",
              why: "Aviate first, then talk. Tell Tower once the plane is under control." },
            { text: "Fly upwind, past the runway end, within 300 ft of {tpa} ft",
              why: "Then fly the pattern again: crosswind turn past the departure end, within 300 ft of pattern altitude." }
          ]
        }
      ]
    }

    /* To add a new scenario (like "Taxi from hangar to runway"),
       copy a whole scenario block { ... }, put a comma between
       them, and change the id, title, phases and steps. */
  ]
};
