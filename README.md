# Chair Flying

A practice game for student pilots. Pick an aircraft type, an airplane and a scenario, then put each phase of flight, and each step in it, in the right order.

Practice only. Always fly by your POH, your school's procedures, and your instructor.

---

## What each file does

| File | What it is | Do you edit it? |
|---|---|---|
| `data.js` | Airplanes, scenarios, steps, and random problems | **Yes.** This is the only file you change. |
| `index.html` | The page itself | No |
| `style.css` | Colors, sizes, and layout | No |
| `game.js` | How the game works | No |
| `scene.js` | The 3D view of the airport at the top of the screen (KTKI) | No |
| `holding.js`, `holding.css` | Holding Practice: its screens and chart. **Try any entry** (`free()`) is the free play: drag the airplane round the fix, see the entry and the HSI, watch it fly in | No |
| `holding-math.js` | Holding Practice: clearances, entries, wind and the flown path | No |
| `holding-vor.js` | Holding Practice: the VOR indicator you can turn on (its dial, needle, flag, knob and Morse code) | No |
| `holding-data.js` | Holding Practice: the fixes and VORs to tap on the chart. Made by `tools/make_holding_chart.py` | No |
| `cockpit.js`, `cockpit.css` | The cockpit half of the preflight: looking around, taps, radios and the taxi | No |
| `look.js` | Dark or light: the switch on the home page | No |
| `sky.js`, `sky.css`, `sky-data.js`, `clouds.webp` | The sky behind the menu pages: night in dark mode, sunny in light mode, with a tiny airplane | Colors are in `sky.css` |
| `ifr.js`, `ifr.css`, `ifr-data.js` | Garmin and IFR practice: the screens alone, clearances to copy, the charts and practice approaches. What is said and asked is in `ifr-data.js` | `ifr-data.js`, then remake the voices |
| `cockpit-data.js` | The cockpit half of the preflight: the steps, the radio calls and the weather | Yes (radio lines: then run `tools/make_cockpit_voices.py`) |
| `avionics.js` | The Garmin screens, the engine and the power. The 3D panel uses its pictures too | No |
| `gps.js` | The GNX 375 GPS and transponder: every page, key and the map | No |
| `gps-more.js` | More pages of the GPS: holds, parallel track, Terrain, Utilities, System, messages | No |
| `gps-proc.js` | Approaches, departures, arrivals and airways on the GPS: their pages, and how each piece is flown | No |
| `gps-procdata.js` | The approaches, departures, arrivals and airways themselves, about 130 miles round McKinney. Made by `tools/make_procedures.py` from the FAA's file | No |
| `g3x.js` | The G3X's keys, knobs, windows and settings, and the flight plan it keeps itself | No |
| `g3x-pages.js` | The G3X's pages: maps, flight plan, waypoints, nearest, radios, setup | No |
| `g3x-more.js` | More of the G3X: finding and saving frequencies, the knobs in the radio windows, the magenta boxes and airport signs on the flight screen, the descent planner | No |
| `gps-obst.js` | The obstacles and power lines the GPS shows. Made by `tools/make_obstacles.py` from the FAA's file | No |
| `gps-data.js`, `gps-terrain0.webp` to `gps-terrain2.webp`, `gps-font.woff2` | What the GPS knows: airports, waypoints, airspace, roads, water, hills, and its letters. Made by `tools/make_gps_data.py` from the FAA's and OpenStreetMap's data | No |
| `gps-world.js`, `gps-world/` | The maps' world and the USA in detail: hills, water, roads and towns. Made by `tools/make_land.py` and `tools/make_pics.py` | No |
| `panel3d.js` | The 3D panel: bezels, knobs, switches, key and breakers | No |
| `freecam.js` | The free camera: its button, keys, thumb pad and movement | No |
| `chart/` | Holding Practice: the FAA low en route chart, as pictures. Made by the same script | No |
| `voices/holding/` | Holding Practice: the recorded clearances. Made by `tools/make_holding_voices.py`. After changing anything spoken, run `python tools/check_holding_voices.py`: it lists every line with no recording | No |
| `voices/ifr/` | Garmin and IFR practice: the recorded clearances, calls and chart tours. Made by `tools/make_ifr_voices.py` (free) | No, remake them |
| `plates/` | The FAA's charts of McKinney as pictures, valid 24 Dec 2026 to 21 Jan 2027 | Replace every 28 days |
| `sound.js` | Engine sound and spoken radio calls | No |
| `voices/` | The recorded radio calls (made by `tools/make_pattern_voices.py`) | No, remake them (see Sound) |
| `sw.js`, `manifest.json`, `icon-*.png` | Make it work offline and as a home-screen app | No |

---

## Put it online with GitHub Pages (free link)

You only do this once.

1. **Make a GitHub account** at github.com, if you don't have one. It's free.
2. **Make a new repository.** A repository is just a folder on GitHub.
   - Click the **+** at the top right, then **New repository**.
   - Name it `chair-flying`.
   - Pick **Public**. Free GitHub Pages needs a public repository.
   - Click **Create repository**.
3. **Upload the files.**
   - On the new page, click the link **uploading an existing file**.
   - Drag in **all** the files from this folder: `index.html`, `style.css`, `game.js`, `data.js`, `scene.js`, `holding.js`, `holding.css`, `holding-math.js`, `holding-vor.js`, `holding-data.js`, `ifr.js`, `ifr.css`, `ifr-data.js`, `avionics.js`, `gps.js`, `gps-more.js`, `gps-procdata.js`, `gps-proc.js`, `g3x.js`, `g3x-pages.js`, `g3x-more.js`, `gps-data.js`, `gps-obst.js`, the three `gps-terrain` pictures, `gps-font.woff2`, `panel3d.js`, `freecam.js`, `cockpit.js`, `cockpit.css`, `cockpit-data.js`, the `chart` and `voices` folders, `sw.js`, `manifest.json`, `icon-192.png`, `icon-512.png`, `apple-touch-icon.png`, `README.md`.
   - Click **Commit changes**. "Commit" just means "save".
4. **Turn on GitHub Pages.**
   - In the repository, click **Settings**, then **Pages** in the left menu.
   - Under **Branch**, pick **main** and **/ (root)**, then click **Save**.
5. **Wait 1-2 minutes**, then refresh that Pages screen. It shows your link, for example:
   `https://YOUR-USERNAME.github.io/chair-flying/`
6. Send that link to other students.

## Add it to your phone's home screen

- **iPhone (Safari):** open the link, tap the **Share** button (square with an arrow), then **Add to Home Screen**.
- **Android (Chrome):** open the link, tap the **⋮** menu, then **Add to Home screen** or **Install app**.

It opens full screen like an app, and works with no signal once you've opened it one time.

## Change something later

1. In your repository on GitHub, click `data.js`, then the **pencil icon** (Edit).
2. Make your change.
3. Click **Commit changes**.
4. Wait about a minute, then reload the app.

If the app shows *"Could not read data.js"*, a comma or quote mark is probably missing. Open `data.js` again and check the part you changed.

---

## How to add things in `data.js`

### A new airplane of a type you already have

Add one line to the `airplanes` list:

```js
{ tail: "N123AB", callsign: "Pipistrel 123AB", type: "pipistrel-alpha" },
```

### A new airplane type (like a Cessna 172)

1. In `airplaneTypes`, copy the `"pipistrel-alpha": { ... }` block, rename it (for example `"cessna-172"`), and change the name and speeds.
2. Add the airplanes with `type: "cessna-172"`. The new type shows up on the start screen next to the Pipistrel.
3. Add a scenario with `airplaneType: "cessna-172"`. Each scenario belongs to one airplane type, because the steps and speeds differ.

### The Preflight Walk-Around

The first scenario, **Preflight Walk-Around**, is page 1 of the school's *Pipistrel Normal Checklist (School Copy)*, in its order: Cabin, Left Fuselage, Empennage, Right Fuselage, Right Main Gear, Right Wing, Propeller and Cowlings, Engine and Nose Gear, Left Main Gear, Left Wing, then Before Starting Engine. Each section is a phase, and each checklist item is a step. The 3D view shows your Alpha parked in the T-hangar row with the engine off. With each section the camera walks round the airplane to that part of it. A phase's `view` names the spot, from `WALK` in `scene.js` (where you stand, how far away, eye height, and what you look at). The eye heights stay under the wing so the walk never goes through it.

The Alpha model carries the small parts the walk-around checks (`alphaDetails()` in `scene.js`): door outlines, handles and locks, the wing root seals, the fuel cap, static ports, the parachute (BPRS) cover and strap covers, the fuel and oil breathers, the transponder antenna, cowling seams and fasteners, the oil and coolant door, air inlets and the cooling outlet, the landing light, the fuel drain, the nose gear shock absorber, brake discs, calipers and lines, flaperon hinges and gap seals, airbrake panels, drain holes, tiedown rings, the stall warning vane, wingtip strobes, the rudder hinge line and hinges, elevator hinges and gap seals, the elevator U-piece and the fin beacon. Where they sit was measured on photos of our two airplanes and the handbook's drawing (see NOTES.md, v219).

The walk-around isn't a quiz: the scenario has `doSteps: true`, so each step is one button (with its why underneath) that you tap to do, and the sections follow each other without the "what's next?" question. You can do the whole walk-around or pick one section from the list. A step's `doors` works the doors (`L` or `R`: `handle` 1 = turned vertical to unlock, `open` 1 = lifted up onto its holding pin under the wing), and its `view` moves the camera afterwards. The doors are their own parts (`doorParts()` in `scene.js`): the handle turns, then the door swings up on its top hinges; the body's skin in the doorway is left out while it's open, so you see into the cabin. The cabin (`cockpitModel()`) and the panel and switch panel (`panelCanvas()`, a picture laid out from photos of the Alpha Trainer's cockpit) show from the `cockpit` camera spot, through an open door, and in the pilot's-eye views in flight.

In the walk-around you can look around yourself: drag on the 3D view to go round the part you're looking at (or, in the cockpit, to turn your head), pinch or scroll to zoom in on a detail, up to 10 times. Zoom out to step back from it, and then a drag walks round the whole airplane; from the cockpit, zoom all the way out to step outside. "Reset view" shows the step's own look again, and the next step that moves the camera does that too. The 3D view fills the whole window, with the steps in a panel on top of it. "Full screen" hides the steps too (the browser's own full screen where it allows it; tap again or press Esc to leave).

### A new scenario (taxi, instrument approach, engine failure...)

Copy a whole scenario block `{ id: ..., phases: [...] }` and change it. Each phase has:

- `name`: the answer to "What's the next phase of flight?"
- `hint`: why this phase comes next (shown when you pick wrong)
- `situation`: what's going on, or what ATC says, at the start of the phase (optional)
- `steps`: in the **correct** order. The game shows the right next step plus up to 2 others. Each step has `text` (the button) and `why` (shown when you tap wrong). A step can also have its own `situation`: once that step is done, the Situation box changes to it (for example, Tower's reply to your call). A step can also have `wrong`: a list of wrong answers shown as choices next to it (for example, read-backs of a different Tower call).

### The 3D view

A scenario with `map: "ktki"` shows McKinney in 3D at the top of the screen while you fly. The camera sits behind your airplane and about 15 ft above it, and the airplane flies to a new spot with each step. A step's `at` says where the airplane is once that step is done (for example `at: "lined-up"`). A phase or problem can have an `at` too: where it starts. The point names are listed near the top of `data.js`. Turn the view off on the briefing screen with **Show the airport** (for now it's always on and the toggle is hidden: set `MAP_ALWAYS_ON` near the top of `game.js` to `false` to bring the choice back). The runway, taxiways and ramps are traced from the FAA airport diagram for KTKI (the shapes are in `PAVEMENT` in `scene.js`); the buildings are in `BUILDINGS`, from OpenStreetMap (© OpenStreetMap contributors). Two pattern landmarks, the quarry and the Amazon warehouse, are placed with `QUARRY` and `AMAZON` and get a blue tag on downwind, each only in its own pattern: the quarry on runway 18 left traffic, the warehouse on runway 18 right traffic (`rwy` and `dir` in `LANDMARKS`). The **Pattern diagram** card on the briefing screen (and the **Map** button in flight) draws the pattern from above, made by `diagram()` in `scene.js` from the same route data, so it always matches the 3D view. A step with `map: "taxi"` (the read-back of Ground's taxi clearance) plays the taxi map when it's done: the 3D view fades into a map from above showing where you are, draws the route in, and moves your airplane along it with each turn named, then fades back (`taxiMap()` in `scene.js`, about 24 seconds; **Back to 3D** ends it early). After landing you exit at `exit` (Bravo 4, set in `runwaySetup()`) and taxi Ground's `taxiRoute` (Bravo, Bravo 3, Alpha). Just after the turn off Alpha toward the T-hangars there's a dip (`DIP` in `scene.js`): the airplane turns only part way, slows down and creeps across it at about 30°, pitching and rocking as each wheel goes in, with the elevator down (stick forward), then straightens out into the hangar row. The airplane holds one climb attitude (`CLIMB_PITCH`, 8° nose up) from liftoff until it levels off at pattern altitude. Your Alpha’s flaperons move with the flows: +1 (15°) holding short and on base, +2 (25°) on final, up at 60 KIAS after takeoff and with the After Landing checklist. A route point’s `flaps` (0, 1 or 2) in `scene.js` sets them. The flaperons also work as ailerons when you roll into and out of turns, and the elevator comes up when the nose rises (rotating, climbing, the flare).

Other airplanes (orange) get a **Traffic** tag so you can find them. The view needs WebGL; on a phone or browser without it, the game works as before with no view.

### Sound

While you fly you hear the engine, and the radio calls are read out loud. The engine follows the throttle in the 3D view: idle at the hold short line, louder and higher at full power, quiet after an engine failure. It needs the 3D view on.

The radio calls come from the words in `data.js`:

- A step written `Radio: "..."` or `Read back: "..."` is said in the pilot's voice when that step is done.
- `Tower: "..."` (or `Ground: "..."`) in a step's `situation`, or in a phase or problem's starting `situation`, is said in Tower's voice right after.
- A step written `Say "..."` (like "Gauges green") is said out loud with no radio click.

Calls are said the way pilots say them: "227AT" becomes "two two seven alpha tango" and "runway 36" becomes "runway three six". They're played through a radio filter with a click and a little static. Turn sound off on the briefing screen with **Engine and radio**, or with the speaker button at the top during a flight.

**The voices** are recorded clips in `voices/`, made with ElevenLabs: Nik is the pilot, and Bella will be Tower (not recorded yet; the old free clips still play). (The cockpit part's radio calls are made with Kokoro, a free voice program on your computer, by `tools/make_cockpit_voices.py`.) A call with no clip is read by the phone's built-in voice instead, which sounds robotic. So **after you add or change a radio call in `data.js`, remake the clips**:

```
%USERPROFILE%\.chair-flying-voices\.venv\Scripts\python tools\make_pattern_voices.py
```

It only records new or changed calls, and it uses ElevenLabs credits (add `dry` to see how many first). The voice programs live in `%USERPROFILE%\.chair-flying-voices\`, outside the project. To change who sounds like what, edit `WHO` at the top of `tools/make_pattern_voices.py`.

### Random picks (like Tower's landing call)

A scenario's `randomPicks` has lists of options. The game picks one option from each list for the whole flight. Its words can be used in steps and situations, for example `{landingCall}` and `{landingReadback}`. Add an option to a list to make flights less predictable. An option can also have `trafficAhead`: other airplanes shown on the map ahead of you in the pattern, in feet along the pattern (for example `"3000, 11000"` is two airplanes). With traffic ahead, your downwind in the 3D view is 2,500 ft longer, so your base and final start further out and the airplane ahead has landed and cleared the runway before you get close. (Change `EXTEND` in `scene.js` for more or less.)

### A new random problem

Add to a scenario's `problems` list:

- `atPhase`: which phase it replaces (the phase's `id`)
- `thenGoTo`: the phase `id` to continue from afterwards, or `"end"`
- `situation` and `steps`, same as a phase

Turn on **Surprise problem** on the briefing screen to practice them. (For now the toggle is turned off and hidden: set `SURPRISE_ALLOWED` near the top of `game.js` to `true` to bring it back.)

### Words the game fills in

`{callsign}`, `{tail}`, `{runway}`, `{dir}` (left/right), `{Dir}` (Left/Right), `{tpa}` (pattern altitude), `{hdg}` (runway heading), `{hold}` (the taxiway you hold short at, set with `hold` on each runway), `{taxiRoute}` (Ground's taxi route to the north hangars after landing, set with `taxiRoute` on each runway).
