# Chair Flying

A practice game for student pilots. Pick an airplane and a scenario, then put each phase of flight, and each step in it, in the right order.

Practice only. Always fly by your POH, your school's procedures, and your instructor.

---

## What each file does

| File | What it is | Do you edit it? |
|---|---|---|
| `data.js` | Airplanes, scenarios, steps, and random problems | **Yes.** This is the only file you change. |
| `index.html` | The page itself | No |
| `style.css` | Colors, sizes, and layout | No |
| `game.js` | How the game works | No |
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
   - Drag in **all** the files from this folder: `index.html`, `style.css`, `game.js`, `data.js`, `sw.js`, `manifest.json`, `icon-192.png`, `icon-512.png`, `apple-touch-icon.png`, `README.md`.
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
2. Add the airplanes with `type: "cessna-172"`.
3. Add a scenario with `airplaneType: "cessna-172"`. Each scenario belongs to one airplane type, because the steps and speeds differ.

### A new scenario (taxi, instrument approach, engine failure...)

Copy a whole scenario block `{ id: ..., phases: [...] }` and change it. Each phase has:

- `name`: the answer to "What's the next phase of flight?"
- `hint`: why this phase comes next (shown when you pick wrong)
- `situation`: what's going on, or what ATC says (optional)
- `steps`: in the **correct** order. The game shuffles them. Each step has `text` (the button) and `why` (shown when you tap wrong).

### A new random problem

Add to a scenario's `problems` list:

- `atPhase`: which phase it replaces (the phase's `id`)
- `thenGoTo`: the phase `id` to continue from afterwards, or `"end"`
- `situation` and `steps`, same as a phase

Turn on **Surprise problem** on the briefing screen to practice them.

### Words the game fills in

`{callsign}`, `{tail}`, `{runway}`, `{dir}` (left/right), `{Dir}` (Left/Right), `{tpa}` (pattern altitude), `{hdg}` (runway heading).
