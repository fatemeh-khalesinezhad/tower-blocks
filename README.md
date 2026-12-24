# TOWER BLOCKS

A precision architectural tower-stacking arcade game built with **HTML5**, **CSS3**, **Vanilla JavaScript**, and **HTML5 Canvas 2D**.

Open `index.html` directly in any modern browser to play immediately — no build step, local server, or external game engine is required.

---

## Features

- **Four distinct game modes** — Classic, Time Challenge, Precision, and Endless, each with its own speed curve, tolerance, and end-run rules.
- **Exact horizontal overlap physics** — Every drop computes true intersection with the previous block, trims overhanging edges, and spawns falling fragments with gravity, rotation, and ground-plane fading.
- **Structural stability & sway** — Off-center drops impart lean torque to a damped harmonic oscillator; a dual-channel Balance gauge tracks both lean direction and overall instability tension.
- **Smooth vertical camera tracking** — The camera climbs smoothly as the skyline shifts from golden hour into twilight with stars, clouds, and elevation markers.
- **Procedural Web Audio** — Placement thuds, pentatonic perfect chimes, fragment shimmer, combo chords, crack warnings, and end-run cadence synthesized live via the Web Audio API with mute, volume memory, and first-gesture unlock.
- **Accessible, responsive UI** — Keyboard, mouse, and touch-tap input, WAI-ARIA mode selector arrow-key navigation, modal `Tab` focus trapping, `aria-hidden` state synchronization, empty-state messaging for Personal Records, reduced-motion support (respecting OS preferences), and safe-area mobile layout.
- **Local persistence** — Per-mode personal bests, lifetime totals, selected mode, and preferences are saved safely in `localStorage`.

---

## Game Modes

| Mode | Rules |
|---|---|
| **Classic** | Standard speed ramp and balanced stability. Missing the tower or collapsing it ends the run. |
| **Time Challenge** | 60-second sprint. Perfect placements add **+2s**; misses subtract **−5s** instead of ending the run immediately. Combo width recovery triggers every 3 consecutive perfects. |
| **Precision** | Tighter `±3px` perfect snap tolerance and heightened stability sensitivity. Placements under **50%** overlap crack structural integrity; 3 cracks end the run. |
| **Endless** | Lower speed cap with generous width recovery every 5 consecutive perfect placements. |

---

## Controls

| Action | Input |
|---|---|
| Drop block | `Space` / `Enter` / Mouse Click / Touch Tap |
| Pause / Resume | `P` / `Escape` |
| Mute / Unmute | `M` |
| Restart run | `R` |
| Select mode (title screen) | Click or `Arrow` keys inside the mode selector |

---

## Visual Identity

| Color | Hex | Usage |
|---|---|---|
| Midnight Blue | `#17243D` | Skyline backdrop, UI surfaces, shadows |
| Coral | `#F08A65` | Primary actions, crack indicators, warnings |
| Amber | `#F4BE72` | Perfect-drop glints, combos, active focus rings |
| Sky Blue | `#A9C6D9` | Upper sky gradient, architectural facades, balance indicator |
| Ivory | `#F5EEE2` | Highlights, clouds, typography, alignment guides |

Typography uses **Outfit**, **DM Sans**, and **JetBrains Mono** from Google Fonts, with local system sans-serif and monospace fallbacks when offline.

---

## Scoring

- **Partial Placement**: `10` base points + overlap quality bonus (up to `+15`, or `+30` in Precision) + height tier bonus (up to `+20`).
- **Perfect Placement**: Snaps cleanly to the base block and awards `round((25 + 25 × multiplier) × modeBoost)` where `multiplier` scales from `1` up to `8` (`+0.5` per consecutive perfect) and `modeBoost` is `1.5` in Precision (`1.0` otherwise).
- **Accuracy**: Running average overlap ratio across all successfully placed blocks.
- **Combo Milestones**: Triggered at combos of `3`, `5`, and every multiple of `5` thereafter.

---

## Technology Stack

- **Runtime**: HTML5, CSS3, classic deferred Vanilla JavaScript (`globalThis.TowerBlocks` namespace — works directly over `file://` without CORS restrictions), HTML5 Canvas 2D, Web Audio API, `localStorage`.
- **Optional tooling**: Vite (`vite.config.ts`) and TypeScript (`tsc --noEmit`) for local dev server, builds, and static checks.
- **Tests**: Node.js built-in test runner (`node:test`) loading the exact browser scripts inside `node:vm`.

---

## Installation & Usage

### Option 1: Open directly (no server or build required)

1. Download or clone this repository.
2. Double-click `index.html` to open it in your browser.

All runtime scripts use ordered classic `<script defer>` tags rather than ES module imports so opening `index.html` via `file://` works cleanly across modern browsers.

### Option 2: Run with a local HTTP server

Using Python:

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000`.

### Option 3: Local development & build with Vite

```bash
npm install
npm run dev
```

To produce a standalone production copy in `dist/` (which mirrors `index.html`, `css/`, and `js/` without `crossorigin` stylesheet attributes so `dist/index.html` also opens directly over `file://`):

```bash
npm run build
npm run preview
```

---

## Running Tests

Core overlap, stability, scoring, and persistence tests run via Node's built-in test runner:

```bash
npm test
```

*(Runs `tsx --test tests/core.test.mjs`, which also works directly via `npx --yes tsx --test tests/core.test.mjs`.)*

---

## Deploying to GitHub Pages

1. Push this repository to GitHub (for example, on the `main` branch).
2. Open **Settings → Pages** in your repository.
3. Under **Build and deployment**, select **Deploy from a branch**.
4. Choose branch **`main`** and folder **`/ (root)`**, then click **Save**.
5. GitHub Pages will serve `index.html`, `css/`, and `js/` directly with no build workflow required.

*(Alternatively, run `npm run build` and publish the `dist/` directory — `vite.config.ts` sets `base: './'` so subpath hosting works cleanly.)*

---

## Screenshots

No screenshot images are currently bundled in this repository. After capturing screenshots, save them at the paths below to add a gallery:

- `docs/screenshots/title.png` — Main menu and mode selector
- `docs/screenshots/gameplay.png` — Active tower stacking HUD and skyline

---

## Project Structure

```text
index.html            Game shell, accessible overlays, HUD, SVG emblem, ordered scripts
LICENSE               MIT License
README.md             Project documentation
css/
  style.css           Brand palette tokens, layout, modals, responsive & safe-area styles
js/
  physics.js          Overlap math, trimming, stability sway, fragments, particle pool
  scoring.js          Mode-aware scoring, combos, accuracy, mastery labels
  storage.js          Safe localStorage persistence and input normalization/clamping
  audio.js            Procedural Web Audio API synthesizer with node cleanup
  renderer.js         HTML5 Canvas 2D skyline, lighting, blocks, guides, effects
  game.js             State machine, rAF loop, camera damping, end-run sequencing
  main.js             DOM controller, keyboard/mouse/touch input, modal focus trapping
tests/
  core.test.mjs       Unit tests loading js/physics.js, js/scoring.js, and js/storage.js
metadata.json         App metadata
package.json          Optional dev/build/lint/test scripts
tsconfig.json         TypeScript check configuration
vite.config.ts        Vite dev/build config (base: './', copies css/ and js/ into dist/)
```

---

## Known Limitations

- **Offline fonts**: Google Fonts (`Outfit`, `DM Sans`, `JetBrains Mono`) require internet access; when offline or opened from `file://` without network access, the browser falls back to local system fonts.
- **Local-only records**: Personal bests, lifetime stats, and preferences are stored per browser and origin in `localStorage`. Records do not sync across devices, and clearing site data resets them.
- **Audio autoplay policy**: Modern browsers require a user gesture (click, tap, or keypress) before unlocking the Web Audio `AudioContext`.
- **Single-player only**: There are no online leaderboards or multiplayer features.

---

## License

Released under the [MIT License](LICENSE).
