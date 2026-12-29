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
    {hold}      ->  taxiway you hold short at, e.g. Bravo 7
    {exit}      ->  taxiway you turn off at after landing, e.g. Bravo 4
    {taxiRoute} ->  Ground's taxi route after landing, e.g. Bravo, Bravo 3, Alpha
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
        ["Rotate, normal (flaps +1)", "45-49 KIAS"],
        ["Rotate, short field (flaps +2)", "45 KIAS"],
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
    { tail: "N388EA", callsign: "Pipistrel 388EA", type: "pipistrel-alpha" },
    { tail: "N227AT", callsign: "Pipistrel 227AT", type: "pipistrel-alpha" },
    { tail: "N214EA", callsign: "Pipistrel 214EA", type: "pipistrel-alpha" }
  ],

  /* ----------------------------------------------------------
     SCENARIOS
     Each scenario is a list of phases. Each phase has:
       name      - shown as the answer to "What's the next phase?"
       hint      - why this phase comes next (shown if you pick wrong)
       situation - (optional) what's happening / what ATC says
                   at the START of the phase
       steps     - in the RIGHT order. The game shuffles them.
                   Each step: { text: "...", why: "..." }
                   A step may also have situation: "..." to change
                   the Situation box once that step is done
                   (for example, Tower's reply to your call).
                   A step may also have wrong: ["...", "..."]: wrong
                   answers shown as choices next to it (for example,
                   read-backs of a different Tower call).
       at        - (optional, on a phase, step or problem) where your
                   airplane is in the 3D view once that step is
                   done. A phase's or problem's "at" is where it starts.
                   KTKI points, in order around the pattern:
                     hold-short, on-runway, lined-up, rolling,
                     roll-gauges, roll-airspeed, liftoff, climb,
                     flaps-up, vy, climb-power, departure-end,
                     crosswind-alt, crosswind, crosswind-climb,
                     crosswind-level, before-downwind, downwind,
                     spacing, downwind-speed, midfield, landing-call, readback,
                     abeam, descending, base-key, base, base-flaps,
                     base-65, turning-final, final, final-flaps,
                     final-55, final-aim, short-final, threshold,
                     roundout, flare, touchdown, nose-down, rollout,
                     exit, clear, cleaned-up, dip-ahead, north-hangars
                   Engine failure: ef-start, ef-glide, ef-spot,
                     ef-mayday, ef-secure, ef-flaps, ef-master, ef-down
                   Go-around: ga-start, ga-power, ga-climb, ga-flaps1,
                     ga-vy, ga-radio
     ---------------------------------------------------------- */
  scenarios: [
    {
      id: "alpha-preflight",
      title: "Preflight: Outside and Cockpit",
      airport: "Parked at the T-hangars",
      description: "The school's walk-around, then climb in: screens, switches, radios, engine and taxi to the runway. All of it, or one part at a time.",
      airplaneType: "pipistrel-alpha",
      cockpit: true,  // after the last section you carry on in the cockpit (its steps and radio calls are in cockpit-data.js)
      map: "ktki",    // the 3D view: the airplane parked in the T-hangar row, engine off
      doSteps: true,  // no quiz: each step is one button you tap to do it, and the 3D airplane does it
      // From the school's Pipistrel Normal Checklist (School Copy), page 1, in its order.
      // view = where the camera walks to round the parked airplane for that part (WALK in scene.js);
      // on a step, where it goes once that step is done. look = where it stands while you're on a step (or a list of stops, s = seconds at each).
      // The close-up spots, their names and the yellow light round each part are in scene.js (WALK and closeSpots). stay = seconds the camera
      // stays at view, to see what the step did, before it goes on to the next step's look. The step's card stays till then, in green, with its
      // situation; then = the situation once the camera has moved on, after = what happens to the doors then (put back what the step took out). A finished step tapped in the Done list
      // goes to its view again if it has doors and a list there, else to its look, or to again if the step has that.
      // voice = the voice guide's lines for a step: look while you're on it, did once you've done it. Each line has the part the camera is at while it's
      // said (view, label, doors, plain: as above). After changing one, run tools/make_preflight_voices.py: a step with a line that isn't recorded stays silent.
      // One step per line of the checklist, same order and wording: don't add steps that aren't on it. doors = what a step does to the doors:
      // L or R, handle 1 = turned vertical (unlocked) or 0 = flat (locked), open 1 = up on its pin or 0 = shut.

      phases: [
        {
          id: "cabin",
          at: "north-hangars",
          view: "cabin",
          name: "Cabin",
          hint: "The walk-around starts in the cabin.",
          situation: "You're at the Alpha in the T-hangar row. Engine off. Start in the cabin.",
          steps: [
            { text: "Doors: unlock, open, close and secure", look: "handle-L",
              voice: { look: [{ view: "cabin", say: "We start in the cabin, with the doors." },
                { view: "handle-L", say: "This is the left door handle. Turn it to vertical to unlock the door." }],
              did: [{ view: "door-up", say: "Now lift the door all the way up, until the little hole in its window clicks onto the pin under the wing. That's what holds it open." }] },
              why: "Turn the handle to vertical to unlock, then lift the door all the way up until the little hole in its window clicks onto the tiny pin under the wing. That's how it stays open.",
              doors: { L: { handle: 1, open: 1 } }, view: "door-up", stay: 2.4, again: "door-up",
              situation: "Left door up and latched on its pin. You're in the cabin." },
            { text: "Electrical harnesses, fuel lines and controls behind the cabin: remove the seats, check condition, verify no fuel odor",
              look: [{ view: "c-behind", s: 1.4, doors: { Z: { handle: 1, open: 1 } } }, { view: "c-hose", label: "Fuel line and its pump: dry, and no fuel smell", s: 2.4 },
                { view: "c-wires", label: "Electrical harness: tidy, nothing loose or rubbing", s: 2.4 }, { view: "c-rods" }],
              voice: { look: [{ view: "c-behind", doors: { Z: { handle: 1, open: 1 } }, say: "Next, look behind the seats. You take them out for this, before the first flight of the day." },
                { view: "c-hose", label: "Fuel line and its pump: dry, and no fuel smell", say: "Here's the fuel line and its pump. It should be dry. Smell for fuel, too: that would mean a leak." },
                { view: "c-wires", label: "Electrical harness: tidy, nothing loose or rubbing", say: "This is the electrical harness. You want it tidy, with nothing loose and nothing rubbing." },
                { view: "c-rods", say: "And these are the control rods, to the wings and the tail. Check their condition." }] },
              // (a bonus: something worth knowing that isn't on the checklist. Its facts are from the additive maker's data sheet and Rotax's list of fuels, SI-912-016 R19, section 5.2)
              bonus: { ask: "What's the bottle back there for?", title: "Decalin RunUp, a fuel additive", look: [{ view: "c-decalin" }], doors: { Z: { handle: 1, open: 1 } },
                text: "It's for the fuel called AVGAS 100LL (LL = low lead). That fuel still has lead in it, and the lead leaves deposits in the engine. The additive's maker says it reacts with the lead once the fuel has burned, so less builds up on the valves, pistons and spark plugs. Rotax, the engine's maker, hasn't tested or approved it. Whether to use it is up to the owner or the mechanic, so leave the bottle closed.",
                voice: [{ view: "c-decalin", say: "This bottle is Decalin RunUp, a fuel additive. The fuel called one hundred low lead still has lead in it, and that leaves deposits in the engine. The additive's maker says it reacts with the lead once the fuel has burned, so less builds up. Rotax, the engine maker, hasn't tested or approved it. It's not on your checklist. The owner or mechanic decides whether to use it, so leave the bottle closed." }] },
              why: "Only before the first flight of the day. The fuel tank sits behind the seats: a fuel smell there means a leak, and the wiring, fuel lines and control parts back there only show with the seats out." },
            { text: "BPRS handle and pin: check, pin inserted", look: "pin-in",
              voice: { look: [{ view: "pin-in", say: "Now look up, and back. This is the handle for the parachute, the BPRS." },
                { view: "pin", label: "Safety pin: in", say: "Check that its safety pin is in. The pin keeps the parachute from firing by accident while you're on the ground. It comes out before engine start." }] },
              why: "The pin stops the parachute (BPRS) from being fired by accident while you're on the ground. It comes out before engine start." },
            { text: "Ignition switch: check OFF", look: "c-key",
              voice: { look: [{ view: "cockpit", say: "Now turn to the panel." },
                { view: "c-key", say: "This is the ignition switch. Check that it's off. With the key off, the engine shouldn't fire while you're near the propeller. Stay clear of the blades anyway." }] },
              why: "With the key OFF the engine shouldn't fire while you're near the propeller. Stay clear of the blades anyway." },
            { text: "Green electrical switches: all OFF", look: "c-switches",
              voice: { look: [{ view: "c-switches", say: "Next, the green electrical switches. Check that they're all off, so nothing drains the battery when you turn the master on." }] },
              why: "So nothing drains the battery when you turn the master on." },
            { text: "ELT switches (remote and transmitter): check armed", look: "c-elt",
              voice: { look: [{ view: "c-elt", say: "This is the ELT's remote switch. Check that it's armed, so the ELT goes off by itself after a crash and rescuers can find you. The transmitter has its own switch, on the ELT itself. Check that one too." }] },
              why: "Armed, the ELT goes off by itself after a crash so rescuers can find you. This is the remote; the transmitter has its own switch, on the ELT itself." },
            { text: "Required documents: on board", look: "c-pocket",
              voice: { look: [{ view: "c-pocket", say: "Next, the required documents. The airworthiness and registration certificates, the operating handbook, and the weight and balance all have to be on board." }] },
              why: "Airworthiness and registration certificates, the operating handbook and the weight and balance (ARROW) must be in the airplane." },
            { text: "Flight controls and flaps: free and correct", look: [{ view: "c-controls", s: 5.6 }, { view: "c-elev", s: 5.2 }, { view: "c-ail", s: 5.2 }, { view: "c-flaps" }],
              voice: { look: [{ view: "c-controls", say: "Now the flight controls. Move the stick and the pedals all the way, and feel for anything binding." },
                { view: "c-elev", say: "Stick back, and the elevator goes up. Stick forward, and it goes down." },
                { view: "c-ail", say: "Stick left, and the left flaperon goes up. Stick right, and it goes down." },
                { view: "c-flaps", say: "The flap lever has three stops: zero, plus one, and plus two. Check each one." }] },
              why: "Move the stick and pedals all the way and check each surface moves the right way, with nothing binding." },
            { text: "Visible rudder cables: check condition", look: "c-cables",
              voice: { look: [{ view: "c-cables", say: "Down here are the rudder cables, one on each side. Look along the part you can see, and check for fraying." }] },
              why: "Look for fraying on the rudder cables you can see. The thin cable beside them moves the pedals closer or farther away: look it over too." },
            { text: "Circuit breakers: IN", look: "c-breakers",
              voice: { look: [{ view: "c-breakers", say: "Next, the circuit breakers. Make sure they're all in. One that's out means something has no power, or has failed." }] },
              why: "A breaker that's out means something has no power, or has failed." },
            { text: "Master switch: ON", look: "c-master",
              voice: { look: [{ view: "c-master", say: "Now turn on the master switch. You need power to check the electrical system, the lights and the fuel gauge." }],
              did: [{ view: "c-master", label: "Master ON: BAT and GEN both up", say: "The battery and generator switches are both up. In cold weather, don't leave the battery on for long before you start." }] },
              why: "Power up to check the electrical system, the lights and the fuel gauge. In cold weather, don't leave the battery on long before start.",
              doors: { M: { handle: 1, open: 1 } }, view: [{ view: "c-master", label: "Master ON: BAT and GEN both up" }], stay: 1.6 },
            { text: "Avionics switch: ON", look: [{ view: "c-screens", label: "No separate avionics switch here: watch the screens come on", s: 8.5, doors: { E: { handle: 1, open: 1 } } }, { view: "c-g3x-up", label: "G3X: the databases and when they expire", s: 6.5 }, { view: "c-gnx-up", label: "GNX 375: its databases, and the fuel on board you typed in", s: 5.5 }, { view: "c-screens", label: "Lined up and ready", s: 4 }],
              voice: { look: [{ view: "c-screens", label: "No separate avionics switch here: watch the screens come on", doors: { E: { handle: 1, open: 1 } }, say: "This airplane has no separate avionics switch. The screens and radios come on with the master. Give them a few seconds." }, { view: "c-g3x-up", label: "G3X: the databases and when they expire", s: 6.5 }, { view: "c-gnx-up", label: "GNX 375: its databases, and the fuel on board you typed in", s: 5.5 }, { view: "c-screens", label: "Lined up and ready", s: 4 }] },
              why: "No separate avionics switch here: the screens and radios come on with the master. First the GARMIN logo, then the start-up pages. Check that no database has expired. The fuel on the GNX 375 is only a number a pilot typed in, not a gauge.",
              doors: { E: { handle: 1, open: 1 } } },
            { text: "Generator fail light: verify ON", look: "c-genfail",
              voice: { look: [{ view: "c-genfail", say: "The generator fail light should be on. The engine is stopped, so the generator isn't charging." }] },
              why: "With the engine stopped the generator isn't charging, so its light is on." },
            { text: "Displays: verify ON", look: "c-screens",
              voice: { look: [{ view: "c-screens", say: "Check that both displays are on. You need them for your flight and engine instruments." }] },
              why: "You need the screens for your flight and engine instruments." },
            { text: "Voltmeter: 12-14 V", look: "c-volts",
              voice: { look: [{ view: "c-volts", say: "Now the voltmeter. The checklist wants twelve to fourteen volts. Below about twelve point three, the battery is weak, so try one start at most." }] },
              why: "The checklist wants 12 to 14 V. Below about 12.3 V the battery is weak: try one start at most." },
            { text: "Lights: check operation", look: "c-lights",
              voice: { look: [{ view: "c-lights", say: "These are the switches for the landing light and the nav lights. Turn them on, and check that every light works." }],
              did: [{ view: "lights", label: "From in front: its left wingtip, the red one, is on your right", say: "From in front, you should see red on the left wingtip, green on the right, and white on the tail, with all three flashing white. Left and right are the airplane's, so the red one is on your right." },
                { view: "n-light", label: "Landing light on, under the nose", say: "And here's the landing light, under the nose. It draws a lot of power, so don't leave it on." }] },
              why: "Nav lights: left wingtip steady red, right wingtip steady green, tail steady white, and all three flash white (the strobes). Left and right are the airplane's: standing in front of it, you see the red one on your right. The landing light draws a lot of power, so don't leave it on.",
              doors: { N: { handle: 1, open: 1 } }, view: [{ view: "lights", label: "From in front: its left wingtip, the red one, is on your right", s: 4.5 }, { view: "n-light", label: "Landing light on, under the nose", s: 2.5 }], stay: 5,
              situation: "Lights on: red on the airplane's left wingtip, green on its right one, white on the tail, strobes flashing, landing light on the nose.",
              then: "Lights checked, landing light off again. You're in the cabin." },
            { text: "Fuel quantity: check", look: "c-fuel",
              voice: { look: [{ view: "c-fuel", say: "Here's the fuel gauge. Know how much you have. A full tank gives you twelve point seven gallons usable." }],
              did: [{ view: "tank", say: "Now lift out the left seat's head pad, and look at the level in the tank. It should match the gauge. If it doesn't, trust the lower one, and find out why." }] },
              why: "Know how much fuel you have (12.7 gal usable when full). Lift out the left seat's head pad to see the level in the tank, and check it matches the gauge. If it doesn't, trust the lower one and find out why.",
              doors: { P: { handle: 1, open: 1 } }, view: "tank", stay: 4, after: { P: { handle: 1, open: 0 } },
              situation: "Head pad out, looking at the fuel tank behind the seats.", then: "Head pad back in. You're in the cabin." },
            { text: "Fuel valve: OPEN", look: [{ view: "c-valve", label: "Fuel valve: the small red lever, left of the throttle" }],
              voice: { look: [{ view: "c-valve", label: "Fuel valve: the small red lever, left of the throttle", say: "This is the fuel valve, the small red lever to the left of the throttle. Turn it to open." }],
              did: [{ view: "c-valve", label: "Fuel valve: open, straight ahead", say: "Straight ahead is open. Across is closed. The engine only gets fuel when it's open." }] },
              why: "The engine only gets fuel with the valve open: the red lever points straight ahead. Across is closed.",
              doors: { V: { handle: 1, open: 1 } }, view: [{ view: "c-valve", label: "Fuel valve: open, straight ahead" }], stay: 2.2,
              situation: "Fuel valve open. You're in the cabin." },
            { text: "Avionics switch: OFF", look: [{ view: "c-screens", label: "No separate avionics switch here: the screens go off with the master" }],
              voice: { look: [{ view: "c-screens", label: "No separate avionics switch here: the screens go off with the master", say: "The avionics go off before the master. With no separate switch in this airplane, they go off together with it." }] },
              why: "Avionics go off before the master. With no separate switch in this airplane, they go off together with it." },
            { text: "Master switch: OFF", look: "c-master",
              voice: { look: [{ view: "c-master", say: "So now, turn the master switch off. That saves the small battery during the walk-around." }],
              did: [{ view: "c-screens", label: "Master off: the screens go dark with it", say: "And the screens go dark with it." }] },
              why: "Don't run the small battery down during the walk-around.",
              doors: { N: { handle: 1, open: 0 }, M: { handle: 1, open: 0 }, E: { handle: 1, open: 0 } }, view: [{ view: "c-screens", label: "Master off: the screens go dark with it" }], stay: 1.8 },
            { text: "Circuit breakers: check IN", look: "c-breakers",
              voice: { look: [{ view: "c-breakers", say: "One more look at the circuit breakers. If one popped while the power was on, it's telling you something is wrong." }] },
              why: "One more look: a breaker that popped while the power was on is telling you something is wrong." }
          ]
        },
        {
          id: "left-fuselage",
          view: "left-fuselage",
          name: "Left Fuselage",
          hint: "Out of the cabin, walk back along the left side of the fuselage.",
          situation: "Out of the cabin on the left side. Antennas on the roof, and the transponder fin under the belly.",
          steps: [
            { text: "COM/XPDR antennas: condition and attachment", look: [{ view: "antennas", s: 2.6 }, { view: "xpdr" }],
              voice: { look: [{ view: "antennas", say: "Now go outside, along the left side. On the roof is the COM antenna, the white one. Check that it's tight and not cracked." },
                { view: "xpdr", say: "Under the belly, this small fin is the transponder antenna. Check it the same way." }] },
              why: "A loose or broken antenna means weak radio calls or no transponder reply. COM: the white one on the left of the roof (RAMI). XPDR (transponder): the small white fin under the belly. The black one on the roof is the ELT's, and the small white dome is the GPS.",
              situation: "On the way: the outside air temperature probe, then the static port. Then the left wing root, the thin line where the wing meets the body." },
            { text: "Wing/fuselage seal: check condition", look: [{ view: "oat", label: "Outside air temperature probe", s: 2 }, { view: "static-left", label: "Static port", s: 2 },
                { view: "left-seal", label: "Wing/fuselage seal" }],
              voice: { look: [{ view: "oat", label: "Outside air temperature probe", say: "On the way, you pass the outside air temperature probe." },
                { view: "static-left", label: "Static port", say: "And the static port. The airspeed and the altimeter need it, so it has to be clear." },
                { view: "left-seal", label: "Wing/fuselage seal", say: "This is the seal between the wing and the body. Check that it isn't torn or lifting." }] },
              why: "The seal smooths the airflow where the wing meets the body. A torn one adds drag and can flap in flight.",
              situation: "On top, behind the cabin: the fuel filler cap and the fuel sign next to it." },
            { text: "Fuel cap: check fuel quantity and secure",
              look: [{ view: "fuel-cap", label: "Fuel cap: turn it and take it off", s: 0.5, doors: { C: { handle: 1, open: 1 } } },
                { view: "fuel-in", label: "Look inside: check the fuel", s: 3 },
                { view: "fuel-cap", label: "Put it back and turn it tight", s: 0.5, doors: { C: { handle: 0, open: 0 } } },
                { view: "fuel-cap", label: "Fuel cap: tight and secure" }],
              view: "fuel-cap",      // (done early, with the cap still off: it goes back on)
              voice: { look: [{ view: "fuel-cap", label: "Fuel cap: turn it and take it off", doors: { C: { handle: 1, open: 1 } }, say: "Next, the fuel cap. Turn it, and take it off." },
                { view: "fuel-in", label: "Look inside: check the fuel", say: "Look inside, and check that the fuel in the tank agrees with the gauge." },
                { view: "fuel-cap", label: "Put it back and turn it tight", doors: { C: { handle: 0, open: 0 } }, say: "Then put the cap back, and turn it tight. A loose cap can let fuel siphon out in flight." }] },
              why: "Look in the tank to back up the gauge. A loose cap can let fuel siphon out in flight. Never ask for a top-off: ask for the gallons it takes to get back to 13. The sign by the cap says what it takes: MOGAS or AVGAS 100LL (LL = low lead)." }
          ]
        },
        {
          id: "empennage",
          view: "empennage",
          name: "Empennage",
          hint: "After the left fuselage, carry on aft to the tail.",
          situation: "At the tail.",
          steps: [
            { text: "Tiedown rope: remove", look: "t-rope",
              voice: { look: [{ view: "t-rope", say: "Now we're at the tail. Take off the tiedown rope." }],
              did: [{ view: "t-rope", label: "Tail rope off", plain: true, say: "The rope is off, so the tail is free." }] },
              why: "Taxiing with the tail still tied down damages the airplane.",
              doors: { T: { handle: 1, open: 1 } }, view: [{ view: "t-rope", label: "Tail rope off", plain: true }], stay: 1.8, situation: "At the tail. The rope is off." },
            { text: "Horizontal and vertical stabilizers: check condition", look: "t-stabs",
              voice: { look: [{ view: "t-stabs", say: "These are the horizontal and vertical stabilizers. Look along them for cracks, dents, or any other damage." }] },
              why: "Look for cracks, dents and damage. The tail keeps the airplane stable." },
            { text: "Elevator and elevator U-piece: condition and movement", look: [{ view: "t-elevator", s: 2.6 }, { view: "t-upiece" }],
              voice: { look: [{ view: "t-elevator", say: "This is the elevator, your pitch control. Move it by hand, up and down. It should move freely." },
                { view: "t-upiece", say: "And this is the U-piece. It holds the elevator and moves it. Make sure it's tight and in good condition." }] },
              why: "The elevator is your pitch control: it must move freely, and the parts that drive it must be tight." },
            { text: "Rudder: condition and movement", look: "t-rudder",
              voice: { look: [{ view: "t-rudder", say: "Now the rudder. Check its condition, and that it moves freely, all the way to both sides." }] },
              why: "The rudder gives you yaw control and steering on takeoff and landing. It must move freely all the way." },
            { text: "Hinges, bolts, springs and pins: secure", look: [{ view: "t-hinge-r", s: 2.6 }, { view: "t-hinge-e", s: 2.6 }, { view: "t-screw" }],
              voice: { look: [{ view: "t-hinge-r", say: "Next, the hinges, bolts, springs and pins. Start along the rudder, down to its foot." },
                { view: "t-hinge-e", say: "Then along the elevator. Nothing should be loose, and nothing missing." },
                { view: "t-screw", say: "And up here is the screw that holds the tailplane on. Check that it's secure." }] },
              why: "A missing pin or a loose bolt on a control surface can let it flutter, jam or come off." }
          ]
        },
        {
          id: "right-fuselage",
          view: "right-fuselage",
          name: "Right Fuselage",
          hint: "From the tail, come forward along the right side of the fuselage.",
          situation: "Walking forward along the right side.",
          steps: [
            { text: "Wing/fuselage seal: check", look: "right-seal",
              voice: { look: [{ view: "right-seal", say: "Now come forward along the right side. Check the wing seal here too, the same as on the left." }] },
              why: "Same as the left side: a torn seal adds drag and can flap in flight." },
            { text: "Door lock: unlock", look: "handle-R",
              voice: { look: [{ view: "handle-R", say: "This is the right door. Turn its handle to vertical, to unlock it." }],
              did: [{ view: "handle-R", label: "Right door: unlocked", say: "Now either door can be opened to get out." }] },
              why: "Turn the right door's handle to vertical, so either door can be opened to get out.",
              doors: { R: { handle: 1, open: 0 } }, view: [{ view: "handle-R", label: "Right door: unlocked" }], stay: 1.6,
              situation: "Right door unlocked: you can get out on either side.", then: "On top, behind the cabin: the parachute cover on the right side and the two long strap covers." },
            { text: "Parachute cover, strap covers: sealed and secure", look: "straps",
              voice: { look: [{ view: "straps", say: "Up on the roof are the parachute cover and the two strap covers. Check that they're sealed and secure. The rocket and the parachute come out here, so stay clear of it." }] },
              why: "The ballistic parachute (BPRS) fires out through this cover. It has to be sealed and in good shape so the chute can deploy. The straps that hold the airplane under the chute run below the two long ridges on the roof. The red triangles mean danger: the rocket and the parachute come out here, so stay clear.",
              situation: "Under the belly, behind the right wheel: a short reddish pipe." },
            { text: "Fuel system breather: check for blockage", look: "breather",
              voice: { look: [{ view: "breather", say: "Under the belly, this short pipe is the fuel system breather. Look into its open end. If it's blocked, the fuel can stop flowing, and the engine quits." }] },
              why: "The vent lets air into the tank as fuel is used. If it's blocked, fuel can stop flowing and the engine quits.", view: "right-fuselage", situation: "Walking forward along the right side." }
          ]
        },
        {
          id: "right-main",
          view: "right-main",
          name: "Right Main Landing Gear",
          hint: "Forward of the right fuselage you reach the right main wheel.",
          situation: "At the right main wheel.",
          steps: [
            { text: "Landing gear: check condition", look: "leg-R",
              voice: { look: [{ view: "leg-R", say: "Next, the right main landing gear. Look along the leg for cracks or bends, especially after a hard landing." }] },
              why: "Look for cracks or bends in the gear leg, especially after a hard landing." },
            { text: "Tire: condition, inflation and wear", look: "tire-R",
              voice: { look: [{ view: "tire-R", say: "Check the tire. Look at its condition, how much air it has, and how worn it is." }] },
              why: "A low or worn tire can blow on landing or pull you off the centerline." },
            { text: "Wheel and brake: fluid leaks, overheating, condition and wear", look: "disc-R",
              voice: { look: [{ view: "disc-R", say: "On the inside of the wheel is the brake. Look for leaking fluid, signs of overheating, and wear." }] },
              why: "A leak or worn brake means weak or no braking on that side." },
            { text: "Wheel fairing (if fitted): check attachment", look: "fairing-R",
              voice: { look: [{ view: "fairing-R", say: "This airplane has no wheel fairing here. If yours has one, check that it's firmly attached." }] },
              why: "A loose fairing can jam the wheel or come off." },
            { text: "Chocks and tiedown rings and ropes: remove", look: [{ view: "ring-R", s: 2.4 }, { view: "chock-R" }],
              voice: { look: [{ view: "ring-R", say: "Now remove the tiedown rope and its ring, under the wing." },
                { view: "chock-R", say: "And take away the chocks, front and back." }] },
              why: "Trying to taxi tied down or chocked damages the airplane.",
              doors: { X: { handle: 1, open: 1 } }, view: [{ view: "chock-R", label: "Chocks, rope and ring away", plain: true }], situation: "Chocks, rope and ring are away on this side." }
          ]
        },
        {
          id: "right-wing",
          view: "right-wing",
          name: "Right Wing",
          hint: "From the right main wheel, walk out along the right wing.",
          situation: "Walking out along the right wing.",
          steps: [
            { text: "Flaperon: condition and movement", look: [{ view: "flaperon-R", doors: { W: { handle: 1, open: 1 } } }],
              voice: { look: [{ view: "flaperon-R", doors: { W: { handle: 1, open: 1 } }, say: "Now walk out along the right wing. This is the flaperon, the flap and the aileron in one. Move it up and down. It should be smooth and free." }] },
              why: "The Alpha's flaperons are flaps and ailerons in one: roll control and flaps both depend on them.",
              doors: { W: { handle: 1, open: 1 } },
              situation: "Still moving the flaperons up and down: smooth and free all the way." },
            { text: "Flaperon gap seal: check condition, no wrinkles", look: "gap-R",
              voice: { look: [{ view: "gap-R", say: "This strip is the gap seal, in front of the flaperon. Check that it isn't torn, and has no wrinkles." }] },
              why: "The seal closes the gap in front of the flaperon. Wrinkled or torn, it spoils the airflow and the control feel.",
              doors: { W: { handle: 1, open: 0 } }, situation: "Flaperons still again. Under the right wing's trailing edge." },
            { text: "Hinges, bolts and nuts: check condition and secured", look: "hinge-R",
              voice: { look: [{ view: "hinge-R", say: "Now look along the hinge line. Check that the hinges, bolts and nuts are all there, and secure." }] },
              why: "A loose hinge or missing nut can let the flaperon flutter or jam.", situation: "At the right wingtip." },
            { text: "Nav/AC lights: check condition", look: "nav-R",
              voice: { look: [{ view: "nav-R", say: "At the wingtip, check the nav light and the strobe. The lens should be clean, and not cracked." }] },
              why: "Others need to see you, and position lights are required at night.", situation: "In front of the right wing." },
            { text: "Leading edge: check condition", look: "edge-R",
              voice: { look: [{ view: "edge-R", say: "Run your eyes along the leading edge. Dents here spoil the airflow, and raise the stall speed." }] },
              why: "Dents or damage on the leading edge spoil the airflow and raise the stall speed.", situation: "Under the right wing." },
            { text: "Water drain holes: clean", look: "drains",
              voice: { look: [{ view: "drains", say: "Under the wing are the water drain holes. They have to be clean, so water can get out." }],
              did: [{ view: "right-tip", say: "With the flaperon down, you can see one more, here in its outer end." }] },
              why: "Water that gets inside the wing has to drain out. With the flaperon down you can see the drain hole in its outer end, by the wingtip (ringed in red).",
              doors: { F: { handle: 1, open: 1 } }, view: "right-tip", stay: 5, after: { F: { handle: 1, open: 0 } },
              situation: "Flaperons down: the red-ringed drain hole shows in the end of each flaperon, by the wingtip.", then: "On top, behind the cabin again: the same fuel cap as on the left side." },
            { text: "Fuel cap: check quantity and secure", look: "fuel-cap",
              voice: { look: [{ view: "fuel-cap", say: "The checklist has the fuel cap again here. It's the same cap, because this airplane has one tank. Make sure it's secure." }] },
              why: "The same cap as before: this airplane has one tank, behind the cabin. Know your fuel, and a loose cap can let fuel siphon out.",
              view: "right-wing", situation: "Under the right wing, about 10 feet out: the pitot tube, pointing forward." },
            { text: "Pitot tube: cover removed, tube clear", look: "pitot",
              voice: { look: [{ view: "pitot", say: "This is the pitot tube, on the right wing only. Take its cover off, and check that the tube is clear. If it's blocked, you have no airspeed on takeoff." }] },
              why: "With the cover on or a bug in the tube, you have no airspeed on takeoff. It's on the right wing only, about 10 feet out.",
              view: "pitot", situation: "On top of the right wing." },
            { text: "Airbrake: check condition", look: "brake-R",
              voice: { look: [{ view: "brake-R", say: "On top of the wing is the airbrake. Check that it's closed, and not damaged." }] },
              why: "The airbrake must be closed and undamaged, or it adds drag you don't want.", view: "right-wing" }
          ]
        },
        {
          id: "propeller",
          view: "propeller",
          name: "Propeller and Cowlings Area",
          hint: "From the right wing, come round to the front of the airplane.",
          situation: "At the front of the airplane.",
          steps: [
            { text: "Engine cowlings: attachment secured", look: "n-cowl",
              voice: { look: [{ view: "n-cowl", say: "Now come round to the front. Check that the engine cowlings are secure, with nothing loose." }] },
              why: "A loose cowling can open in flight and hit the propeller or the windshield." },
            { text: "Propeller: check condition", look: [{ view: "n-prop", doors: { S: { handle: 1, open: 1 } } }],
              voice: { look: [{ view: "n-prop", doors: { S: { handle: 1, open: 1 } }, say: "Next, the propeller. Look for nicks and cracks in the blades. Keep out of its path, and treat it as if it could start at any time." }] },
              why: "Nicks and cracks in the blades can grow until the blade fails.",
              doors: { S: { handle: 1, open: 1 } },
              situation: "Still turning the propeller slowly by hand, ignition off." },
            { text: "Spinner: condition and attachment", look: "n-spinner",
              voice: { look: [{ view: "n-spinner", say: "This is the spinner. Check that it isn't cracked, and that it's firmly attached." }] },
              why: "A cracked or loose spinner can come off and cause vibration.",
              doors: { S: { handle: 1, open: 0 } }, situation: "Let go of the propeller: it comes to rest clear of the air inlets." },
            { text: "Air inlets and outlets: unobstructed", look: [{ view: "n-inlets", s: 2.8 }, { view: "n-outlet" }],
              voice: { look: [{ view: "n-inlets", say: "These are the air inlets. Nothing should be blocking them, like a bird's nest, or a rag." },
                { view: "n-outlet", say: "And this is where the cooling air comes out again. Check that it's clear too." }] },
              why: "A bird's nest or debris blocks the cooling air and the engine overheats.", situation: "Under the cowling, beside the cooling air outlet." },
            { text: "Oil system breather: check for blockage", look: "n-breather",
              voice: { look: [{ view: "n-breather", say: "This is the oil system breather. Look into its open end, and check that it isn't blocked." }] },
              why: "A blocked breather builds pressure in the engine and can push oil out." }
          ]
        },
        {
          id: "engine-nose",
          view: "engine-nose",
          name: "Engine and Nose Landing Gear Area",
          hint: "At the front, check the engine and the nose wheel.",
          situation: "At the engine and the nose wheel.",
          steps: [
            { text: "Engine oil: check quantity and leaks, cap and door secured", look: "oil",
              voice: { look: [{ view: "oil", say: "Now the engine oil. Press the little knob, and the oil door pops open." }],
              did: [{ view: "oil", label: "Oil door open, dipstick out", say: "Open the cap, and pull out the dipstick." },
                { view: "oil-stick", say: "The oil should be between the two marks, minimum and maximum. While you're here, look for leaks." },
                { view: "oil", label: "Dipstick back in, cap tight, door shut", doors: { D: { handle: 1, open: 0 }, O: { handle: 1, open: 0 } }, say: "Then put the dipstick back, tighten the cap, and close the door." }] },
              why: "Press the little knob and the round oil door on the right of the cowling pops open. Pull the dipstick: the level should be between the min and max marks. Look for fresh oil round the tank and the engine. A loose cap or an open door can throw oil on the windshield in flight.",
              doors: { O: { handle: 1, open: 1 }, D: { handle: 1, open: 1 } }, view: [{ view: "oil", label: "Oil door open, dipstick out", s: 1 }, { view: "oil-stick", s: 4 },
                { view: "oil", label: "Dipstick back in, cap tight, door shut", doors: { D: { handle: 1, open: 0 }, O: { handle: 1, open: 0 } }, s: 1.4 }], stay: 4,
              after: { D: { handle: 1, open: 0 }, O: { handle: 1, open: 0 } },
              situation: "Oil door open, dipstick out. Then put it back, cap tight, and close the door.", then: "Under the cowling, on the left side of the engine: the coolant bottle." },
            { text: "Engine coolant: check quantity", look: "n-coolant",
              voice: { look: [{ view: "n-coolant", say: "Under the cowling is the coolant bottle. Check it with the engine cold. The level belongs between the two marks." }] },
              why: "Low coolant lets the engine overheat. The bottle is inside: check it with the upper cowling off and the engine cold. The coolant belongs between the MIN and MAX marks.",
              situation: "At the engine and the nose wheel." },
            { text: "Exhaust pipe: check condition", look: "n-exhaust",
              voice: { look: [{ view: "n-exhaust", say: "This is the exhaust pipe. Look for cracks, and check that it's secure. A cracked one can leak carbon monoxide." }] },
              why: "A cracked exhaust can leak carbon monoxide and hot gas." },
            { text: "Fuel quality: drain 1 cup, sample", look: "n-drain",
              voice: { look: [{ view: "n-drain", say: "Here's the fuel drain. Drain one cup, and hold it up to the light. Look for dirt, and for water, which sinks to the bottom." }] },
              why: "Look for water and dirt and the right fuel. Water sinks to the bottom of the cup." },
            { text: "Landing light: attachment and condition", look: "n-light",
              voice: { look: [{ view: "n-light", say: "Check the landing light. It should be firmly attached, and its lens in good condition." }] },
              why: "You turn it on before taking the runway, so others see you." },
            { text: "Nose landing gear: check condition", look: "n-gear",
              voice: { look: [{ view: "n-gear", say: "Now the nose landing gear. Look it over for cracks and bends." }] },
              why: "The nose gear takes a lot on bumps and landings. Look for cracks and bends." },
            { text: "Strut: check condition", look: "n-strut",
              voice: { look: [{ view: "n-strut", say: "This is the strut. Check that it's straight, and not damaged." }] },
              why: "A damaged strut can fold on landing." },
            { text: "Wheel and tire: condition, inflation and wear", look: "n-wheel",
              voice: { look: [{ view: "n-wheel", say: "Check the nose wheel and its tire: condition, air, and wear. A low nose tire makes steering hard." }] },
              why: "A low nose tire makes steering hard and can blow on landing." },
            { text: "Wheel fairing (if fitted): check attachment", look: "n-fairing",
              voice: { look: [{ view: "n-fairing", say: "There's no fairing on this nose wheel either. If yours has one, check that it's firmly attached." }] },
              why: "A loose fairing can jam the wheel or come off." },
            { text: "Shock absorber: check functionality", look: "n-shock",
              voice: { look: [{ view: "n-shock", say: "Last one here, the shock absorber. Push down on it, and make sure it springs back." }] },
              why: "It soaks up bumps on taxi and landing. Push down on it and make sure it springs back." }
          ]
        },
        {
          id: "left-main",
          view: "left-main",
          name: "Left Main Landing Gear",
          hint: "From the nose, come back down the left side to the left main wheel.",
          situation: "At the left main wheel.",
          steps: [
            { text: "Landing gear: check condition", look: "leg-L",
              voice: { look: [{ view: "leg-L", say: "Next, the left main landing gear. Check the leg for cracks and bends, like on the right." }] },
              why: "Look for cracks or bends in the gear leg, especially after a hard landing." },
            { text: "Tire: condition, inflation and wear", look: "tire-L",
              voice: { look: [{ view: "tire-L", say: "Then the tire. Check its condition, the air, and the wear." }] },
              why: "A low or worn tire can blow on landing or pull you off the centerline." },
            { text: "Wheel and brake: fluid leaks, overheating, condition and wear", look: "disc-L",
              voice: { look: [{ view: "disc-L", say: "And the brake. Look for leaks, signs of overheating, and wear." }] },
              why: "A leak or worn brake means weak or no braking on that side." },
            { text: "Chocks and tiedown rings and ropes: remove", look: [{ view: "ring-L", s: 2.4 }, { view: "chock-L" }],
              voice: { look: [{ view: "ring-L", say: "Remove the rope and the ring on this side." },
                { view: "chock-L", say: "And the chocks. Now nothing is holding the airplane." }] },
              why: "Trying to taxi tied down or chocked damages the airplane.",
              doors: { Y: { handle: 1, open: 1 } }, view: [{ view: "chock-L", label: "Chocks, rope and ring away", plain: true }], situation: "Chocks, rope and ring are away on this side." }
          ]
        },
        {
          id: "left-wing",
          view: "left-wing",
          name: "Left Wing",
          hint: "The last part of the walk-around: out along the left wing.",
          situation: "Walking out along the left wing.",
          steps: [
            { text: "Leading edge: condition", look: "edge-L",
              voice: { look: [{ view: "edge-L", say: "Last part of the walk-around, the left wing. Look along the leading edge for dents and damage." }] },
              why: "Dents or damage on the leading edge spoil the airflow and raise the stall speed." },
            { text: "Nav/AC lights: condition and attachment", look: "nav-L",
              voice: { look: [{ view: "nav-L", say: "At the wingtip, check that the nav light and the strobe are in good condition, and firmly attached." }] },
              why: "Others need to see you, and position lights are required at night." },
            { text: "Flaperon: condition, attachment and movement", look: [{ view: "flaperon-L", doors: { W: { handle: 1, open: 1 } } }],
              voice: { look: [{ view: "flaperon-L", doors: { W: { handle: 1, open: 1 } }, say: "Now the left flaperon. Move it up and down. It should be smooth, free, and firmly attached." }] },
              why: "The flaperons are flaps and ailerons in one: roll control and flaps both depend on them.",
              doors: { W: { handle: 1, open: 1 } },
              situation: "Still moving the flaperons up and down: smooth and free all the way." },
            { text: "Flaperon gap seal: condition, no wrinkles", look: "gap-L",
              voice: { look: [{ view: "gap-L", say: "Check the gap seal in front of it. No tears, and no wrinkles." }] },
              why: "Wrinkled or torn, it spoils the airflow and the control feel.",
              doors: { W: { handle: 1, open: 0 } }, situation: "Flaperons still again. Under the left wing's trailing edge." },
            { text: "Hinges, bolts and safety nuts: secure", look: "hinge-L",
              voice: { look: [{ view: "hinge-L", say: "Look along the hinge line. The hinges, bolts and safety nuts should all be secure." }] },
              why: "A loose hinge or missing nut can let the flaperon flutter or jam.", situation: "On top of the left wing." },
            { text: "Airbrake: check condition", look: "brake-L",
              voice: { look: [{ view: "brake-L", say: "And the left airbrake. It should be closed, and not damaged. That's the end of the walk-around." }] },
              why: "The airbrake must be closed and undamaged, or it adds drag you don't want." }
          ]
        },
        {
          id: "before-start",
          view: [{ view: "left-door", label: "Climbing in", s: 0.3 }, { view: "cockpit" }],
          name: "Before Starting Engine",
          hint: "Walk-around done: back in the cabin for the Before Starting Engine checklist.",
          situation: "Walk-around done. Back in the cabin.",
          steps: [
            { text: "Preflight inspection / logbook: completed", look: [{ view: "c-pocket", label: "Logbook and papers, in the open storage at the panel's left end" }],
              voice: { look: [{ view: "left-door", label: "Climbing in", say: "The outside is done. Now climb back in." },
                { view: "c-pocket", label: "Logbook and papers, in the open storage at the panel's left end", say: "Before you start the engine, make sure the preflight is complete, and check the logbook." }] },
              why: "Make sure nothing was skipped and the airplane's maintenance is up to date." },
            { text: "Fuel quantity: sufficient", look: [{ view: "tank", doors: { P: { handle: 1, open: 1 } } }],
              voice: { look: [{ view: "tank", doors: { P: { handle: 1, open: 1 } }, say: "Is there enough fuel? You need enough for the flight, plus your reserve. The power is off, so look at the tank itself." }] },
              why: "Enough for the flight plus your reserve. With the power off, look at the tank itself, behind the left seat's head pad.",
              doors: { P: { handle: 1, open: 0 } } },
            { text: "Emergency equipment: on board", look: [{ view: "c-gear", label: "Emergency equipment: often kept here, behind the seats", doors: { Z: { handle: 1, open: 1 } } }],
              voice: { look: [{ view: "c-gear", label: "Emergency equipment: often kept here, behind the seats", doors: { Z: { handle: 1, open: 1 } }, say: "Check that the emergency equipment is on board. Ask your school what this airplane carries, and where it is." }] },
              why: "Check it's there before you need it. The handbook leaves the list to the operator, so ask your school what this airplane carries and where." },
            { text: "BPRS safety pin: removed", look: [{ view: "pin-in", label: "BPRS safety pin: pull it out" }],
              voice: { look: [{ view: "pin-in", label: "BPRS safety pin: pull it out", say: "Now pull out the parachute's safety pin. With the pin in, you can't use the parachute in an emergency." }],
              did: [{ view: "pin", label: "Pin out", say: "The pin is out." },
                { view: "c-pocket-R", say: "Put it here, where you can both see it. It goes back in before you leave the airplane." }] },
              why: "With the pin in, you can't fire the parachute in an emergency.",
              doors: { K: { handle: 1, open: 1 } }, view: [{ view: "pin", label: "Pin out", s: 0.6 }, { view: "c-pocket-R", s: 1.8 }], stay: 1.8, situation: "Pin out and put away. You're ready to strap in." },
            { text: "Seats, pedals, belts and baggage: adjust and secure", look: [{ view: "c-knob", label: "Pedals: take your feet off, then pull the black knob", s: 2.6 }, { view: "c-adjust", s: 8.2 }, { view: "c-belts", s: 2.6 }, { view: "c-bag" }],
              voice: { look: [{ view: "c-knob", label: "Pedals: take your feet off, then pull the black knob", say: "Next, the pedals. Take your feet off them, and pull the black knob." },
                { view: "c-adjust", say: "Pull, and the pedals come closer. To send them away, pull a little, and push with your feet. Let go, and they lock. Then press both. They must not slide." },
                { view: "c-belts", say: "Put your belts on, and make them tight. Check that they aren't twisted." },
                { view: "c-bag", say: "And secure the baggage. Twenty two pounds at most, with nothing loose." }] },
              why: "Pedals: pull the black knob in front of the stick and its wire brings them closer; let go and they lock. To send them away, pull it a little, push with your feet, let go. Then press both: they must not slide. Belts on and tight. Baggage 22 lb at most, tied down, nothing loose. Don't pull yourself forward on the panel." },
            { text: "Doors: closed and latched",
              look: [{ view: "door-up", label: "Left door: still up on its pin", s: 1.6 }, { view: "handle-in", label: "Pull it down shut, then turn the handle to CLOSED", doors: { L: { handle: 0, open: 0 } } }],
              voice: { look: [{ view: "door-up", label: "Left door: still up on its pin", say: "Next, the doors. Take the left one off its pin." },
                { view: "handle-in", label: "Pull it down shut, then turn the handle to CLOSED", doors: { L: { handle: 0, open: 0 } }, say: "Pull it down, and turn the handle all the way to closed." }],
              did: [{ view: "handle-in-R", say: "Then the right one. Check that its handle is all the way at closed too." }] },
              why: "Unclip the door from its pin, pull it down shut, and turn both handles all the way to CLOSED. A door that pops open on takeoff is a big distraction.",
              doors: { L: { handle: 0, open: 0 }, R: { handle: 0, open: 0 } }, view: "handle-in-R", stay: 2.2, again: "handle-in" },
            { text: "Passenger: briefed (seat belts, emergency exits, traffic)", look: "c-right",
              voice: { look: [{ view: "c-right", say: "Last, brief your passenger. How the seat belts work, how to get out in an emergency, when to keep quiet, and to point out any traffic." }] },
              why: "Belts fastened, how to get out in an emergency, keep quiet when you're busy (sterile cockpit) and point out traffic." }
          ]
        }
      ]
    },

    {
      id: "ktki-pattern",
      title: "Traffic Pattern",
      airport: "McKinney (KTKI)",
      description: "One trip around the pattern, full stop. Holding short to parking.",
      airplaneType: "pipistrel-alpha",
      map: "ktki",    // shows the 3D view of the airport (scene.js) while you fly

      // Runways you can pick. dir = traffic direction for that runway.
      // key = a name for the choice, needed when one runway is listed twice
      // (like 18 with left and with right traffic); it's the runway number otherwise.
      // hold = the taxiway you hold short at before takeoff.
      // exit = where you turn off after landing: Bravo 4, near midfield, on either runway.
      // taxiRoute = Ground's route from there to the north hangars: north on Bravo,
      // left on Bravo 3, left (south) on Alpha, then right into the hangar row.
      runways: [
        { id: "36", dir: "right", hdg: "359", hold: "Bravo 7", exit: "Bravo 4", taxiRoute: "Bravo, Bravo 3, Alpha" },
        { id: "18", dir: "left",  hdg: "179", hold: "Bravo 1", exit: "Bravo 4", taxiRoute: "Bravo, Bravo 3, Alpha" },
        { id: "18", key: "18R", dir: "right", hdg: "179", hold: "Bravo 1", exit: "Bravo 4", taxiRoute: "Bravo, Bravo 3, Alpha" }
      ],
      tpa: "1,600",

      // Random picks: the game picks ONE option from each list for the
      // whole flight. Each option's words can be used in the steps,
      // e.g. {landingCall}. Add another option to make it less predictable.
      // trafficAhead: other airplanes shown on the map ahead of you in the
      // pattern, as feet along the pattern (e.g. "3000, 11000" = two planes).
      // With traffic ahead, your downwind in the 3D view is 2,500 ft longer,
      // so your final starts further out and they've cleared the runway.
      randomPicks: {
        towerLanding: [
          { landingCall: "Tower: \"{callsign}, runway {runway}, cleared to land.\"",
            landingReadback: "Cleared to land runway {runway}, {callsign}.",
            landingAfter: "Cleared to land. Coming up abeam your touchdown point." },
          { landingCall: "Tower: \"{callsign}, number 2, follow the Cessna on {dir} base, runway {runway}, cleared to land.\"",
            landingReadback: "Number 2, following the Cessna, cleared to land runway {runway}, {callsign}.",
            landingAfter: "Cleared to land, number 2. The Cessna is on base ahead of you.",
            trafficAhead: "8100" },
          { landingCall: "Tower: \"{callsign}, number 3, follow the Cessna on {dir} downwind, runway {runway}, cleared to land.\"",
            landingReadback: "Number 3, following the Cessna, cleared to land runway {runway}, {callsign}.",
            landingAfter: "Cleared to land, number 3. The Cessna is on downwind ahead of you.",
            trafficAhead: "3000, 11000" }
        ]
      },

      phases: [
        {
          id: "takeoff",
          at: "hold-short",
          name: "Takeoff",
          hint: "The flight starts holding short with every check done. First you call Tower, get your clearance and take off.",
          situation: "Holding short of runway {runway} at {hold}. Run-up done, ready to go.",
          steps: [
            { text: "Radio: \"McKinney Tower, {callsign}, holding short runway {runway} at {hold}, ready for takeoff.\"",
              why: "Tell Tower who you are, where you are, and that you're ready.",
              situation: "Tower: \"{callsign}, runway {runway}, cleared for takeoff, make {dir} closed traffic.\"" },
            { text: "Read back: \"Cleared for takeoff runway {runway}, {dir} closed traffic, {callsign}.\"",
              why: "Always read back a runway clearance before you move.",
              situation: "Cleared for takeoff. Still holding short at {hold}." },
            { at: "on-runway", text: "Check final is clear, then taxi onto the runway",
              why: "Even with a clearance, look for anyone landing before you roll onto the runway.",
              situation: "Taxiing onto runway {runway}." },
            { at: "lined-up", text: "Line up on centerline, heading matches compass ({hdg}°)",
              why: "Our SOP: check the heading matches the compass so you know you're on the right runway.",
              situation: "Lined up on the centerline of runway {runway}, heading {hdg}°." },
            { text: "Controls set for the wind",
              why: "Set aileron into the wind before you roll, so a gust can't lift a wing." },
            { at: "rolling", text: "Full throttle, smoothly",
              why: "Smooth power keeps you straight and is easy on the engine.",
              situation: "Full power, rolling down runway {runway}." },
            { at: "roll-gauges", text: "Say \"Gauges green\"",
              why: "Our SOP: check the engine at full power while there's still runway to stop. POH: about 5300-5600 RPM, smooth, everything in the green. If not, abort." },
            { at: "roll-airspeed", text: "Say \"Airspeed alive\"",
              why: "If the airspeed isn't rising, stop. Check it before you need it to rotate.",
              situation: "Airspeed rising toward 45 KIAS." },
            { at: "liftoff", text: "Rotate smoothly at 45-49 KIAS",
              why: "POH: normal takeoff with flaps +1, rotate at 45-49 KIAS. (Short field: flaps +2, rotate at 45 KIAS.)",
              situation: "Nose up, lifting off runway {runway}." }
          ]
        },
        {
          id: "upwind",
          name: "Upwind / Climb",
          hint: "After liftoff you climb straight out over the runway: that's the upwind leg.",
          situation: "Wheels off the ground, flaps +1, climbing.",
          steps: [
            { at: "climb", text: "Climb straight out, stay over centerline (correct for drift)",
              why: "Our standard: keep wind-drift correction through the takeoff and climb." },
            { at: "flaps-up", text: "At 60 KIAS: flaps 0",
              why: "Our SOP: retract the flaps once you reach 60 knots, before you pass the 70 KIAS flaps +1 limit.",
              situation: "Flaps up, climbing over runway {runway}." },
            { at: "vy", text: "Pitch for Vy 76 KIAS",
              why: "Vy gives the most height per minute. Hold it +/- 5 knots.",
              situation: "Climbing at 76 KIAS, full power." },
            { at: "climb-power", text: "Keep full power: if speed builds, pitch up (stay under 5500 RPM)",
              why: "This plane overspeeds quickly. Our SOP: fix it with pitch, not the throttle. Pitching up slows you down and brings the RPM back to the green arc (max 5500 RPM continuous)." },
            { at: "departure-end", text: "Fly past the departure end of the runway",
              why: "Our SOP: don't start the crosswind turn until you're past the departure end.",
              situation: "Past the end of runway {runway}, still climbing at 76 KIAS." },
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
            { at: "crosswind-alt", text: "Check altitude: 1,300 ft before turning crosswind",
              why: "Our SOP: turn crosswind within 300 ft of pattern altitude ({tpa} ft), so not below 1,300 ft.",
              situation: "Passing 1,300 ft, past the end of runway {runway}." },
            { at: "crosswind", text: "Turn {dir} to crosswind",
              why: "The pattern for runway {runway} is {dir} traffic.",
              situation: "On {dir} crosswind, climbing to {tpa} ft." },
            { at: "crosswind-climb", text: "Keep climbing at 76 KIAS",
              why: "Hold Vy through the turn until you reach pattern altitude." },
            { at: "crosswind-level", text: "At {tpa} ft: level off, then reduce power to about 4800 RPM",
              why: "Our SOP: stop the climb at pattern altitude. Pitch level first and let the speed build to 80-85 KIAS, then reduce power to about 4800 RPM.",
              situation: "Level at {tpa} ft on {dir} crosswind, about 4800 RPM." },
            { text: "Correct for wind: track square to the runway",
              why: "A crab angle keeps the pattern a neat rectangle." },
            { at: "before-downwind", text: "Look {dir} for traffic before turning downwind",
              why: "Other planes may be joining the downwind. Look before you turn." }
          ]
        },
        {
          id: "downwind",
          name: "Downwind",
          hint: "After crosswind you turn {dir} again onto downwind, flying the opposite way to landing.",
          situation: "Turning onto {dir} downwind for runway {runway}.",
          steps: [
            { at: "downwind", text: "Turn {dir} downwind, parallel to the runway",
              why: "Fly about ½ mile out so base and final are a normal size.",
              situation: "On {dir} downwind for runway {runway}, level at {tpa} ft." },
            { at: "spacing", text: "Check your spacing: where the runway sits against the wing",
              why: "Judge your distance by the runway's spot against your wing, not by landmarks: every airport has different ones, but your wing is always there. Runway tucked up close under the wing: you're too wide. Low in the window: too close.",
              situation: "Level on {dir} downwind. Spacing looks right." },
            { at: "downwind-speed", text: "Check 80-85 KIAS at about 4800 RPM",
              why: "Our SOP: about 4800 RPM holds 80-85 knots on downwind. Hold your altitude.",
              situation: "Level at {tpa} ft, 80-85 KIAS, coming up on midfield." },
            { at: "midfield", text: "Before Landing checklist complete",
              why: "Do it now, while things are calm, before the radio gets busy." },
            { at: "landing-call", text: "Listen for Tower: cleared to land, or your number to land",
              why: "In closed traffic Tower usually calls you on downwind. Listen for whether you're cleared to land and what number you are in line.",
              situation: "{landingCall}" },
            { at: "readback", text: "Read back: \"{landingReadback}\"",
              why: "Read back exactly what Tower gave you: your number, who to follow, and the landing clearance.",
              wrong: [
                "Read back: \"Cleared to land runway {runway}, {callsign}.\"",
                "Read back: \"Number 2, following the Cessna, cleared to land runway {runway}, {callsign}.\"",
                "Read back: \"Number 3, following the Cessna, cleared to land runway {runway}, {callsign}.\""
              ],
              situation: "{landingAfter}" },
            { at: "descending", text: "Abeam touchdown point: power to about 3500 RPM, start down",
              why: "Our SOP: abeam the touchdown point, about 3500 RPM starts a normal descent.",
              situation: "Descending on downwind, touchdown point falling behind you." }
          ]
        },
        {
          id: "base",
          at: "base-key",
          name: "Base",
          hint: "With the touchdown point about 45° behind the wing, you turn {dir} onto base.",
          situation: "Descending on downwind, touchdown point 45° behind the wing.",
          steps: [
            { text: "Look for traffic on base and final",
              why: "Someone could be on a long final or a straight-in. Clear before you turn." },
            { at: "base", text: "Turn {dir} base",
              why: "Turn when the touchdown point is about 45° behind the wing. That gives a normal-size pattern at any airport.",
              situation: "On {dir} base for runway {runway}, descending." },
            { at: "base-flaps", text: "Check below 70 KIAS, then flaps +1",
              why: "Vfe for flaps +1 is 70 KIAS. Our SOP puts flaps +1 on base.",
              situation: "On base, flaps +1." },
            { at: "base-65", text: "Pitch for 65 KIAS, keep descending",
              why: "Our SOP: 65 knots on base with flaps +1.",
              situation: "On base at 65 KIAS, descending toward runway {runway}." },
            { text: "Too high or low? Fix it with power",
              why: "Power controls your glidepath. Pitch holds your speed." },
            { at: "turning-final", text: "Lead the turn to final",
              why: "Start the turn early so you don't overshoot. Never fix an overshoot with a steep turn.",
              situation: "Turning final for runway {runway}." }
          ]
        },
        {
          id: "final",
          name: "Final",
          hint: "Base turns into final: lined up with the runway, coming down.",
          situation: "Rolling out on final for runway {runway}. Cleared to land.",
          steps: [
            { at: "final", text: "Roll out on centerline, wind correction in",
              why: "Line up early. Stay within the runway edges (stable approach).",
              situation: "On final, lined up with runway {runway}." },
            { at: "final-flaps", text: "Check below 60 KIAS, then flaps +2",
              why: "Vfe for flaps +2 is 60 KIAS. Our SOP puts flaps +2 on final.",
              situation: "On final, flaps +2." },
            { at: "final-55", text: "Pitch for 55 KIAS",
              why: "Our SOP: 55 knots on final with flaps +2, +/- 5.",
              situation: "On final at 55 KIAS, descending." },
            { at: "final-aim", text: "Aim point steady, first third of the runway",
              why: "Stable approach: normal descent rate, touchdown in the first third. No diving or big power changes.",
              situation: "Passing 200 ft above the ground on final." },
            { at: "short-final", text: "At 200 ft AGL say \"Stable, continue\" (or \"Unstable, go-around\")",
              why: "Our SOP: check the stable approach rules at 200 ft. If anything is off, go around.",
              situation: "Stable on short final for runway {runway}." }
          ]
        },
        {
          id: "landing",
          name: "Landing",
          hint: "After a stable final comes the flare and touchdown.",
          situation: "Short final, stable, crossing the runway threshold.",
          steps: [
            { at: "threshold", text: "Power to idle over the threshold",
              why: "Our SOP: power at idle by the time you cross the threshold.",
              situation: "Power at idle, a few feet above runway {runway}." },
            { at: "roundout", text: "Round out a few feet above the runway",
              why: "Change from descending to flying level just above the runway.",
              situation: "Floating just above runway {runway}, speed bleeding off." },
            { at: "flare", text: "Hold it off, stay on centerline",
              why: "Let the speed bleed off. Our SOP: stay aligned over centerline in the flare." },
            { at: "touchdown", text: "Touch down on the main wheels",
              why: "Land slow, near stall speed, mains first. A nose-first landing can damage the nose gear.",
              situation: "Main wheels on runway {runway}, nose still up." },
            { at: "nose-down", text: "Lower the nose gently",
              why: "Let the nose wheel down softly once the mains are on.",
              situation: "All three wheels down, rolling out on runway {runway}." },
            { at: "rollout", text: "Roll-out: rudder for centerline, controls for wind",
              why: "Our SOP: keep steering with rudder and keep wind correction in all the way through the roll-out.",
              situation: "Slowing down on runway {runway}." }
          ]
        },
        {
          id: "after-landing",
          name: "After Landing",
          hint: "Once you've slowed down on the runway, you exit at {exit} and clean up.",
          situation: "Slowed to taxi speed on runway {runway}.",
          steps: [
            { at: "exit", text: "Exit at {exit} (or where Tower says)",      // turns off and rolls past the hold short line
              why: "Plan to turn off at {exit}: it's near midfield on both runways, so you can slow down without heavy braking, and it leads straight onto Bravo. Get off the runway there for the next plane.",
              situation: "Turned off at {exit} and rolling past the hold short line." },
            { at: "clear", text: "Past the hold short line: full stop",
              why: "You're not clear of the runway until the whole plane is past the hold short line.",
              situation: "Clear of runway {runway}, stopped past the hold short line." },
            { at: "cleaned-up", text: "After Landing checklist complete",
              why: "Our SOP: only after you're clear and stopped, so you don't grab the wrong control while rolling.",
              situation: "After Landing checklist done. Time to call Ground." },
            { text: "Radio: \"McKinney Ground, {callsign}, clear of runway {runway} at {exit}, taxi to the north hangars.\"",
              why: "Tower hands you to Ground for taxi. Tell Ground where you're going.",
              situation: "Ground: \"{callsign}, taxi to the north hangars via {taxiRoute}.\"" },
            { text: "Read back: \"Taxi to the north hangars via {taxiRoute}, {callsign}.\"",
              why: "Always read back the taxi route Ground gives you (and any hold short), so a wrong turn gets caught before you move.",
              wrong: [
                "Read back: \"Taxi to the north hangars via Bravo 3, {callsign}.\"",
                "Read back: \"Roger, {callsign}.\""
              ],
              situation: "Read back done. North on Bravo, left on Bravo 3, left on Alpha to the north hangars.",
              map: "taxi" },      // shows the taxi route as a moving map in the airport view
            { at: "dip-ahead", text: "Taxi with controls set for the wind",
              why: "Our SOP: position controls for the wind. On hot days keep the RPM up so the engine doesn't quit.",
              situation: "Turning off Alpha toward the T-hangars. The dip is just ahead." },
            { at: "north-hangars", text: "Cross the dip slowly at an angle (about 30\u00b0), stick forward and set for the wind",
              why: "There's a dip right after you turn off Alpha into the T-hangars. Slow down a little from taxi speed and cross it at about 30\u00b0, so one wheel goes in at a time instead of all of them at once. Hold the stick forward, with the controls still set for the wind, then taxi on to the hangar.",
              situation: "Across the dip. Taxiing into the T-hangar row." }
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
         Steps here can have a situation too.
         -------------------------------------------------------- */
      problems: [
        {
          id: "engine-failure-climbout",
          name: "Engine Failure on Climbout",
          atPhase: "upwind",
          at: "ef-start",
          thenGoTo: "end",
          situation: "About 300 ft above the ground on climbout, the engine goes quiet! Too low to turn back.",
          steps: [
            { at: "ef-glide", text: "Nose down: pitch for best glide 69 KIAS",
              why: "A - Airspeed first. Without power you lose speed fast. Get the nose down now.",
              situation: "Gliding at 69 KIAS, engine quiet, ground coming up." },
            { at: "ef-spot", text: "Pick a landing spot ahead, small turns only",
              why: "B - Best landing spot. Turning back to the runway from low altitude is a deadly mistake. Land ahead.",
              situation: "Gliding toward a field straight ahead." },
            { at: "ef-mayday", text: "Radio: \"Mayday, {callsign}, engine failure, landing straight ahead.\"",
              why: "D - Declare. Tower is already listening. Make the call before you turn the master off.",
              situation: "Tower: \"{callsign}, roger, emergency equipment on the way.\"" },
            { at: "ef-secure", text: "Fuel valve closed, fuel pump off, ignition off",
              why: "Securing checklist: too low to restart. Shutting off fuel and ignition lowers the fire risk." },
            { at: "ef-flaps", text: "Flaps +2 when landing is assured",
              why: "Securing checklist: flaps +2 only once you're sure you'll make your spot.",
              situation: "You'll make the field. Flaps +2, short final." },
            { at: "ef-master", text: "Master switch off just before touchdown",
              why: "Securing checklist: master off just before touchdown, after the radio calls are done." },
            { at: "ef-down", text: "Belts tight, touch down slow",
              why: "Land at the slowest safe speed to take the least energy into the crash.",
              situation: "Down in the field and stopped." }
          ]
        },
        {
          id: "go-around-final",
          name: "Go-Around on Final",
          atPhase: "final",
          at: "ga-start",
          runwayTraffic: true,   // shows an airplane sitting on the runway
          thenGoTo: "crosswind",
          situation: "On final, flaps +2, 55 KIAS. Tower: \"{callsign}, go around, aircraft on the runway.\"",
          steps: [
            { at: "ga-power", text: "Full throttle (Cram)",
              why: "Our SOP: Cram, Climb, Clean. Power first, every time.",
              situation: "Full power on final. An airplane is still on runway {runway}." },
            { at: "ga-climb", text: "Pitch to climb at Vx 58 KIAS (Climb)",
              why: "Climb right away. With flaps +2, keep the speed low. Vfe for flaps +2 is 60 KIAS.",
              situation: "Climbing at 58 KIAS over runway {runway}, flaps +2." },
            { at: "ga-flaps1", text: "Positive rate on the VSI: flaps +1 (Clean)",
              why: "Our SOP: flaps to +1 only after the VSI shows a climb, or you may sink.",
              situation: "Climbing, flaps +1." },
            { at: "ga-vy", text: "Climb established: flaps 0, pitch for Vy 76 KIAS",
              why: "Our SOP: take the flaps up in steps once you're climbing. Then hold Vy.",
              situation: "Flaps up, climbing at 76 KIAS." },
            { at: "ga-radio", text: "Radio: \"{callsign}, going around.\"",
              why: "Aviate first, then talk. Tell Tower once the plane is under control.",
              situation: "Tower: \"{callsign}, roger, make {dir} closed traffic.\"" },
            { at: "departure-end", text: "Fly upwind, past the departure end of the runway",
              why: "Then fly the pattern again: no crosswind turn until you're past the departure end.",
              situation: "Past the end of runway {runway}, climbing at 76 KIAS." }
          ]
        }
      ]
    }

    /* To add a new scenario (like "Taxi from hangar to runway"),
       copy a whole scenario block { ... }, put a comma between
       them, and change the id, title, phases and steps. */
  ],

  /* ----------------------------------------------------------
     SAVED FOR LATER (the game does not use these yet)
     Phases taken out of a scenario, kept here so they're ready
     to copy into a new one. Plan: a "Taxi to the runway"
     scenario (Pipistrel Alpha, KTKI) that ends with Before
     Takeoff. It uses {runway} and {hold}, so give that scenario
     the same runways list as the Traffic Pattern.
     ---------------------------------------------------------- */
  savedForLater: [
    {
      id: "before-takeoff",
      name: "Before Takeoff",
      hint: "After taxiing to the run-up area, you do the run-up and checklists before you cross the hold short line.",
      situation: "You're in the run-up area for runway {runway}. Engine running, taxi done.",
      steps: [
        { text: "Brakes set",
          why: "The plane must not roll forward while you run the engine up.",
          situation: "Brakes set in the run-up area. Ready for the engine test." },
        { text: "Do the Engine Test checklist and complete it",
          why: "Our SOP: do the Engine Test and Before Takeoff checklists before crossing the hold short line.",
          situation: "Engine test done. Everything looks normal." },
        { text: "Before Takeoff checklist complete, flaps +1",
          why: "We take off with flaps +1. Never take off with flaps 0.",
          situation: "Checklists done, flaps +1." },
        { text: "Takeoff briefing: speeds, and what to do if the engine quits",
          why: "Our SOP: brief engine failure on the takeoff roll and right after takeoff, so you've already decided what to do.",
          situation: "Briefing done. Ready to taxi to runway {runway} at {hold}." },
        { text: "Taxi to the hold short line at {hold} and stop",
          why: "All checks are done before you reach the line. Don't cross it without a clearance.",
          situation: "Holding short of runway {runway} at {hold}." }
      ]
    }
  ]
};
