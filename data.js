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
      title: "Preflight Walk-Around",
      airport: "Parked at the T-hangars",
      description: "The school's walk-around. Do all of it, or one section at a time.",
      airplaneType: "pipistrel-alpha",
      map: "ktki",    // the 3D view: the airplane parked in the T-hangar row, engine off
      doSteps: true,  // no quiz: each step is one button you tap to do it, and the 3D airplane does it
      // From the school's Pipistrel Normal Checklist (School Copy), page 1, in its order.
      // view = where the camera walks to round the parked airplane for that part (WALK in scene.js);
      // on a step, where it goes once that step is done. doors = what a step does to the doors:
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
            { text: "Doors: unlock, open, close and secure",
              why: "Turn the handle to vertical to unlock, then lift the door all the way up until the little hole in its window clicks onto the tiny pin under the wing. That's how it stays open.",
              doors: { L: { handle: 1, open: 1 } }, view: "cockpit",
              situation: "Left door up and latched on its pin. You're in the cabin." },
            { text: "First flight of the day: remove the seats, check the wiring, fuel lines and controls behind the cabin, no fuel smell",
              why: "The fuel tank sits behind the seats. A fuel smell there means a leak, and the wiring, fuel lines and control parts back there only show with the seats out." },
            { text: "BPRS handle: pin inserted",
              why: "The pin stops the parachute (BPRS) from being fired by accident while you're on the ground. It comes out before engine start." },
            { text: "Ignition switch OFF, green electrical switches all OFF",
              why: "The engine can't fire while you're near the propeller, and nothing drains the battery when you turn the master on." },
            { text: "ELT switches (remote and transmitter): armed",
              why: "Armed, the ELT goes off by itself after a crash so rescuers can find you." },
            { text: "Required documents on board",
              why: "Airworthiness and registration certificates, the operating handbook and the weight and balance (ARROW) must be in the airplane." },
            { text: "Flight controls and flaps: free and correct, visible rudder cables in good condition",
              why: "Move the stick and pedals all the way and check each surface moves the right way, with nothing binding. Look for fraying on the rudder cables you can see." },
            { text: "Circuit breakers IN",
              why: "A breaker that's out means something has no power, or has failed." },
            { text: "Master switch ON, avionics switch ON",
              why: "Power up to check the electrical system, the lights and the fuel gauge. In cold weather, don't leave the battery on long before start.",
              doors: { E: { handle: 1, open: 1 } } },
            { text: "Generator fail light ON, displays ON, voltmeter 12-14 V",
              why: "With the engine stopped the generator isn't charging, so its light is on. 12-14 V is a healthy battery. Below about 12.3 V, try one start at most." },
            { text: "Lights: check they work",
              why: "Nav lights: left wingtip steady red, right wingtip steady green, tail steady white, and all three flash white (the strobes). You need the beacon for start and taxi, and nav lights at night. The landing light draws a lot of power, so don't leave it on.",
              doors: { N: { handle: 1, open: 1 } }, view: "lights",
              situation: "Lights on: red on the left, green on the right, white on the tail, strobes flashing." },
            { text: "Airbrakes: extend, check both come up evenly",
              why: "With the master on, set the airbrake switch to extend. Both sides should rise together, straight and undamaged. One that sticks or comes up alone would roll you on final.",
              doors: { B: { handle: 1, open: 1 } }, view: "airbrakes",
              situation: "Airbrakes out on both wings." },
            { text: "Airbrakes: retract, check both close flush",
              why: "Left out, they add a lot of drag and sink. Closed, each one sits flush with the wing.",
              doors: { B: { handle: 1, open: 0 } }, view: "cockpit",
              situation: "Airbrakes in. You're back in the cabin." },
            { text: "Fuel quantity: check, fuel valve OPEN",
              why: "Know how much fuel you have (12.7 gal usable when full), and the engine only gets fuel with the valve open." },
            { text: "Fuel level in the tank: lift out the left seat's head pad and check the level matches the gauge",
              why: "The tank sits behind the wall behind the seats. With the head pad out you can see the fuel through the window in the wall, against the level marks. If it doesn't match the gauge, trust the lower one and find out why.",
              doors: { P: { handle: 1, open: 1 } }, view: "tank",
              situation: "Head pad out, looking at the fuel tank behind the seats." },
            { text: "Head pad back in, secure",
              why: "A loose head pad can hit you in turbulence or on a hard landing.",
              doors: { P: { handle: 1, open: 0 } }, view: "cockpit",
              situation: "Head pad back in. You're in the cabin." },
            { text: "Avionics OFF, master OFF, circuit breakers checked IN",
              why: "Don't run the small battery down during the walk-around.",
              doors: { N: { handle: 1, open: 0 }, E: { handle: 1, open: 0 } } }
          ]
        },
        {
          id: "left-fuselage",
          view: "left-fuselage",
          name: "Left Fuselage",
          hint: "Out of the cabin, walk back along the left side of the fuselage.",
          situation: "Out of the cabin on the left side, walking aft.",
          steps: [
            { text: "COM and transponder antennas: condition and attachment",
              why: "A loose or broken antenna means weak radio calls or no transponder reply. On the roof, the white one on the left (RAMI) is a COM radio antenna, the black one on the right is the ELT's, and the small white dome between them is the GPS antenna. The transponder antenna is the small white fin under the belly.",
              view: "left-belly", situation: "Low on the left side: the transponder fin under the belly, the static port and the OAT probe." },
            { text: "Static port and outside air temperature probe: clear and undamaged",
              why: "The static port (the red dot low on the side) feeds the altimeter, airspeed and VSI: covered or blocked, they all read wrong. The OAT probe under the wing's trailing edge gives you the outside temperature.",
              view: "left-fuselage" },
            { text: "Wing to fuselage seal: check condition",
              why: "The seal smooths the airflow where the wing meets the body. A torn one adds drag and can flap in flight." },
            { text: "Fuel cap: check the fuel quantity and that it's secure",
              why: "Look in the tank to back up the gauge. A loose cap can let fuel siphon out in flight. Never ask for a top-off: ask for the gallons it takes to get back to 13. The sign by the cap says what it takes: MOGAS or AVGAS 100LL (LL = low lead).",
              view: "fuel-cap", situation: "On top, behind the cabin: the fuel filler cap and the fuel sign next to it." }
          ]
        },
        {
          id: "empennage",
          view: "empennage",
          name: "Empennage (Tail)",
          hint: "After the left fuselage, carry on aft to the tail.",
          situation: "At the tail.",
          steps: [
            { text: "Tiedown rope: remove",
              why: "Taxiing with the tail still tied down damages the airplane." },
            { text: "Horizontal and vertical stabilizers: check condition",
              why: "Look for cracks, dents and damage. The tail keeps the airplane stable." },
            { text: "Elevator and elevator U-piece: condition and movement",
              why: "The elevator is your pitch control: it must move freely, and the parts that drive it must be tight." },
            { text: "Rudder: condition and movement",
              why: "The rudder gives you yaw control and steering on takeoff and landing. It must move freely all the way." },
            { text: "Hinges, bolts, springs and pins: secure",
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
            { text: "Wing to fuselage seal: check",
              why: "Same as the left side: a torn seal adds drag and can flap in flight." },
            { text: "Door lock: unlock",
              why: "Turn the right door's handle to vertical, so either door can be opened to get out.",
              doors: { R: { handle: 1, open: 0 } } },
            { text: "Parachute cover and strap covers: sealed and secure",
              why: "The ballistic parachute (BPRS) fires out through this cover. It has to be sealed and in good shape so the chute can deploy. The straps that hold the airplane under the chute run below the two long white ridges on the roof. The red triangles mean danger: the rocket and the parachute come out here, so stay clear.",
              view: "straps", situation: "On top, behind the cabin: the parachute cover on the right side and the two long white strap covers." },
            { text: "Fuel system breather: check for blockage",
              why: "The vent lets air into the tank as fuel is used. If it's blocked, fuel can stop flowing and the engine quits.", view: "right-fuselage", situation: "Walking forward along the right side." },
            { text: "Static port: clear, not covered",
              why: "The red dot low on the side. The right one works with the left: if either is blocked, the altimeter, airspeed and VSI read wrong." }
          ]
        },
        {
          id: "right-main",
          view: "right-main",
          name: "Right Main Landing Gear",
          hint: "Forward of the right fuselage you reach the right main wheel.",
          situation: "At the right main wheel.",
          steps: [
            { text: "Landing gear: check condition",
              why: "Look for cracks or bends in the gear leg, especially after a hard landing." },
            { text: "Tire: condition, inflation and wear",
              why: "A low or worn tire can blow on landing or pull you off the centerline." },
            { text: "Wheel and brake: fluid leaks, overheating, condition and wear",
              why: "A leak or worn brake means weak or no braking on that side." },
            { text: "Wheel fairing (if fitted): check attachment",
              why: "A loose fairing can jam the wheel or come off." },
            { text: "Chocks and tiedown rings and ropes: remove",
              why: "Trying to taxi tied down or chocked damages the airplane." }
          ]
        },
        {
          id: "right-wing",
          view: "right-wing",
          name: "Right Wing",
          hint: "From the right main wheel, walk out along the right wing.",
          situation: "Walking out along the right wing.",
          steps: [
            { text: "Flaperon: condition and movement",
              why: "The Alpha's flaperons are flaps and ailerons in one: roll control and flaps both depend on them.",
              doors: { W: { handle: 1, open: 1 } },
              situation: "Moving the flaperons up and down: smooth and free all the way." },
            { text: "Flaperon gap seal: check condition, no wrinkles",
              why: "The seal closes the gap in front of the flaperon. Wrinkled or torn, it spoils the airflow and the control feel.",
              doors: { W: { handle: 1, open: 0 } } },
            { text: "Hinges, bolts and nuts: condition and secured",
              why: "A loose hinge or missing nut can let the flaperon flutter or jam." },
            { text: "Nav/AC lights: check condition",
              why: "Others need to see you, and position lights are required at night." },
            { text: "Leading edge: check condition",
              why: "Dents or damage on the leading edge spoil the airflow and raise the stall speed." },
            { text: "Water drain holes: clean",
              why: "Water that gets inside the wing has to drain out. With the flaperon down you can see the drain hole in its outer end, by the wingtip (ringed in red).",
              doors: { F: { handle: 1, open: 1 } }, view: "right-tip",
              situation: "Flaperons down: the red-ringed drain hole shows in the end of each flaperon, by the wingtip." },
            { text: "Fuel cap: check quantity and secure",
              why: "Know your fuel, and a loose cap can let fuel siphon out.",
              doors: { F: { handle: 1, open: 0 } }, view: "right-wing" },
            { text: "Pitot tube: cover removed, tube clear",
              why: "With the cover on or a bug in the tube, you have no airspeed on takeoff. It's on the right wing only, about 10 feet out.",
              view: "pitot", situation: "Under the right wing, about 10 feet out: the pitot tube, pointing forward." },
            { text: "Airbrake: check condition",
              why: "The airbrake must be closed and undamaged, or it adds drag you don't want.", view: "right-wing" }
          ]
        },
        {
          id: "propeller",
          view: "propeller",
          name: "Propeller and Cowlings",
          hint: "From the right wing, come round to the front of the airplane.",
          situation: "At the front of the airplane.",
          steps: [
            { text: "Engine cowlings: attachment secured",
              why: "A loose cowling can open in flight and hit the propeller or the windshield." },
            { text: "Propeller: check condition",
              why: "Nicks and cracks in the blades can grow until the blade fails.",
              doors: { S: { handle: 1, open: 1 } },
              situation: "Turning the propeller slowly by hand (ignition off) to look over both blades." },
            { text: "Spinner: condition and attachment",
              why: "A cracked or loose spinner can come off and cause vibration.",
              doors: { S: { handle: 1, open: 0 } } },
            { text: "Air inlets and outlets: unobstructed",
              why: "A bird's nest or debris blocks the cooling air and the engine overheats." },
            { text: "Oil system breather: check for blockage",
              why: "A blocked breather builds pressure in the engine and can push oil out." }
          ]
        },
        {
          id: "engine-nose",
          view: "engine-nose",
          name: "Engine and Nose Landing Gear",
          hint: "At the front, check the engine and the nose wheel.",
          situation: "At the engine and the nose wheel.",
          steps: [
            { text: "Oil door: press the knob and open it",
              why: "The round door on the right side of the cowling, at the front, gives you the oil tank. Press its little knob and it pops open.",
              doors: { O: { handle: 1, open: 1 } }, view: "oil",
              situation: "Oil door open." },
            { text: "Oil dipstick: pull it out, check the level between the marks, look for leaks",
              why: "Low oil ruins the engine. The level should be between the min and max marks. Look round the tank and the engine for fresh oil too.",
              doors: { D: { handle: 1, open: 1 } },
              situation: "Dipstick out." },
            { text: "Dipstick back in, cap tight, oil door closed and secured",
              why: "A loose cap or an open door can throw oil all over the windshield in flight.",
              doors: { D: { handle: 1, open: 0 }, O: { handle: 1, open: 0 } }, view: "engine-nose",
              situation: "Oil door closed." },
            { text: "Engine coolant: check quantity",
              why: "Low coolant lets the engine overheat." },
            { text: "Exhaust pipe: check condition",
              why: "A cracked exhaust can leak carbon monoxide and hot gas." },
            { text: "Fuel quality: drain 1 cup and check the sample",
              why: "Look for water and dirt and the right fuel. Water sinks to the bottom of the cup." },
            { text: "Landing light: attachment and condition",
              why: "You turn it on before taking the runway, so others see you." },
            { text: "Nose landing gear: check condition",
              why: "The nose gear takes a lot on bumps and landings. Look for cracks and bends." },
            { text: "Strut: check condition",
              why: "A damaged strut can fold on landing." },
            { text: "Wheel and tire: condition, inflation and wear",
              why: "A low nose tire makes steering hard and can blow on landing." },
            { text: "Wheel fairing (if fitted): check attachment",
              why: "A loose fairing can jam the wheel or come off." },
            { text: "Shock absorber: check it works",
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
            { text: "Landing gear: check condition",
              why: "Look for cracks or bends in the gear leg, especially after a hard landing." },
            { text: "Tire: condition, inflation and wear",
              why: "A low or worn tire can blow on landing or pull you off the centerline." },
            { text: "Wheel and brake: fluid leaks, overheating, condition and wear",
              why: "A leak or worn brake means weak or no braking on that side." },
            { text: "Chocks and tiedown rings and ropes: remove",
              why: "Trying to taxi tied down or chocked damages the airplane." }
          ]
        },
        {
          id: "left-wing",
          view: "left-wing",
          name: "Left Wing",
          hint: "The last part of the walk-around: out along the left wing.",
          situation: "Walking out along the left wing.",
          steps: [
            { text: "Leading edge: condition",
              why: "Dents or damage on the leading edge spoil the airflow and raise the stall speed." },
            { text: "Nav/AC lights: condition and attachment",
              why: "Others need to see you, and position lights are required at night." },
            { text: "Flaperon: condition, attachment and movement",
              why: "The flaperons are flaps and ailerons in one: roll control and flaps both depend on them.",
              doors: { W: { handle: 1, open: 1 } },
              situation: "Moving the flaperons up and down: smooth and free all the way." },
            { text: "Flaperon gap seal: condition, no wrinkles",
              why: "Wrinkled or torn, it spoils the airflow and the control feel.",
              doors: { W: { handle: 1, open: 0 } } },
            { text: "Hinges, bolts and safety nuts: secure",
              why: "A loose hinge or missing nut can let the flaperon flutter or jam." },
            { text: "Airbrake: check condition",
              why: "The airbrake must be closed and undamaged, or it adds drag you don't want." }
          ]
        },
        {
          id: "before-start",
          view: "cockpit",
          name: "Before Starting Engine",
          hint: "Walk-around done: back in the cabin for the Before Starting Engine checklist.",
          situation: "Walk-around done. Back in the cabin.",
          steps: [
            { text: "Preflight inspection and logbook: completed",
              why: "Make sure nothing was skipped and the airplane's maintenance is up to date." },
            { text: "Fuel quantity: sufficient",
              why: "Enough for the flight plus your reserve." },
            { text: "Emergency equipment: on board",
              why: "Check it's there before you need it." },
            { text: "BPRS safety pin: removed",
              why: "With the pin in, you can't fire the parachute in an emergency." },
            { text: "Seats, pedals, belts and baggage: adjust and secure",
              why: "You need full rudder and brakes, and nothing loose in the cabin. Don't use the glare shield or panel to pull your seat forward." },
            { text: "Doors: closed and latched",
              why: "Unclip the door from its pin, pull it down shut, and turn both handles flat to latch them. A door that pops open on takeoff is a big distraction.",
              doors: { L: { handle: 0, open: 0 }, R: { handle: 0, open: 0 } } },
            { text: "Passenger briefed: seat belts, exits, traffic",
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
              why: "Our SOP: check the engine at full power while there's still runway to stop." },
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
