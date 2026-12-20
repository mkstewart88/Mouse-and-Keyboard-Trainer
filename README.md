# Input Arcade (`v1.0.0`)

Input Arcade is a browser-based retro arcade skill trainer built to help players master mouse accuracy, dynamic WASD movement, and 8-direction keyboard chord execution, backed by optional Cloud Firestore global leaderboards.

## Game Modes

### 1. Target Blitz (Mouse Aim)
- Concentric targets pop across the playfield with a depleting time halo.
- Points scale continuously with precision (closer to the bullseye yields higher accuracy points) and reaction speed (clicking quickly increases the speed multiplier).
- Golden bonus star targets (`1.8×` points) spawn as companion targets only while at least one primary target is already active, and fade harmlessly if left unclicked.
- Higher levels shorten target lifetimes, reduce target size, add drifting/bouncing targets, two-hit armored targets, and cyan precision diamond targets (`1.55×`, Level 2+); erratic zigzag targets, phase-shifting blinker targets, and crimson decoy mines (Level 3+); and contracting iris shrinker targets (up to `1.4×` late-hit bonus) and splitter cluster targets that break into 2–4 mini targets (Level 4+).

### 2. Shift Maze (WASD Navigation)
- Navigate a procedural retro maze from the start chamber to the green goal portal using `W`, `A`, `S`, `D` (or Arrow keys).
- Two alternating sets of timed energy gates shift corridors on a fixed rhythm, preceded by a visual and audio telegraph countdown.
- Contacting any solid wall or closed energy gate triggers an explosion, marks the impact site, and resets the attempt to the starting bay with all orbs restored.
- Collect optional golden Data Orbs along alternate paths and finish quickly; clearing without crashes awards a `+350` Clean Run bonus.

### 3. Vector Rush (8-Direction Speed Rounds)
- Directional arrows appear on a central vector dial in any of 8 compass directions (`N`, `NE`, `E`, `SE`, `S`, `SW`, `W`, `NW`).
- Press single keys for cardinals (`W`, `A`, `S`, `D`) or simultaneous two-key chords for diagonals (`W+D`, `S+D`, `S+A`, `W+A`).
- Early levels display a live tactile WASD keycap coach; Level 3+ introduces crimson Reverse prompts requiring the opposite direction.
- Reaching a streak of 5 or more activates Overdrive (`1.25x` points).

### 4. Crossfire (WASD + Mouse Aim)
- Pilot a mobile reticle-guided craft with `W`, `A`, `S`, `D` (or Arrow keys) while aiming and firing at targets with the mouse.
- Large sculpted asteroids enter from edge telegraphs and drift gently toward your ship; maintain 3 shields, collect energy cells for bonus points, and earn a `+25%` strafing bonus when firing on the move. Clearing the last target immediately spawns the next one.

### 5. Keystone (WASD + Action Keys)
- Trains natural, real-game key combinations pairing `W`, `A`, `S`, `D` movement with common PC gaming action keys (`SPACE`, `SHIFT`, `E`, `Q`, `F`, `C`, `G`, `V`)—such as forward jumps, side dashes, sprint-slides, vault jumps, evade rolls, and quick melee.
- Renders a staggered left-hand QWERTY keyboard deck with keys in their standard physical positions (with `SHIFT` beside `Z`/`X` and `SPACE` along the bottom row) so color highlights signal only the required keys and live keystrokes.

### 6. Apex Ops (Full Input Integration)
- Combines mouse aiming/clicking (multi-archetype targets with instant respawn and an 8-round clip), WASD piloting past large gently homing asteroids, and rotating tactical field objectives that appear immediately upon completion (`F` Hack Beacon, `E` Supply Crate, `SPACE` Pulse Node, `SHIFT` Boost Gate, `C` Hold-to-Scan Zone, and `Q` EMP Core).
- Tactical abilities: `SHIFT` Dash, `SPACE` Pulse deflect, `E` Reload (with fast-reload bonus), `Q` EMP blast, `F` Hack, and hold `C` for Crouch-Focus (`+35%` hit bonus).

## Controls

| Action | Input |
| :--- | :--- |
| Aim & Shoot (Target Blitz, Crossfire, Apex Ops) | Mouse Move + Left Click |
| Move / Directional Input | `W`, `A`, `S`, `D` (or Arrow Keys) |
| Action Keys (Keystone) | `SPACE`, `SHIFT`, `E`, `Q`, `F`, `C`, `G`, `V` |
| Tactical Abilities (Apex Ops) | `SHIFT` Dash · `SPACE` Pulse · `E` Reload · `Q` EMP · `F` Hack · `C` Focus |
| Start Selected Level (Title) | `Enter` or `Space` |
| Pause / Resume | `P` or `Escape` |
| Restart Current Level | `R` |
| Toggle Music | `N` |
| Mute / Unmute All Audio | `M` |

## Global Leaderboards & Accounts

- Global rankings are separated by mode (`Target Blitz`, `Shift Maze`, `Vector Rush`, `Crossfire`, `Keystone`, `Apex Ops`).
- Sign in with Google to save unlocked level progress, customize a 2–16 character arcade callsign, and submit personal-best runs to Cloud Firestore.
- Guest players can play all modes locally with `localStorage` persistence and browse global standings.

## Quick Start (Play Locally)

Input Arcade is a browser-based game built with React, TypeScript, Vite, and Canvas2D. No API keys or Firebase account are required to play locally.

```bash
git clone <your-repo-url>
cd <repo-folder>
npm install
npm run dev
```

Open the local URL printed in your terminal (default: `http://localhost:3000`). Progress and personal bests save automatically in `localStorage`.

### Optional: Connecting Your Own Firebase Leaderboards

Global Google Sign-In and live Cloud Firestore rankings are optional:

1. Copy `firebase-applet-config.example.json` to `firebase-applet-config.json` (gitignored so your config stays local).
2. Add your Firebase web project values to `firebase-applet-config.json`.
3. Enable **Google** sign-in under Firebase Authentication and add your local/hosted domains to **Authorized Domains**.
4. Deploy `firestore.rules` to your Firestore database.

## Development & Verification

```bash
npm run dev       # Start local Vite dev server on port 3000
npm run build     # Build static browser bundle into dist/
npm run preview   # Preview the production dist/ bundle locally
npm run lint      # TypeScript type-check (tsc --noEmit)
npx --yes tsx --test src/game/rules.test.ts firestore.rules.test.ts
npx eslint firestore.rules
```

## Project Documentation

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — Module layout and Firestore data model.
- [`security_spec.md`](security_spec.md) — Firestore rule invariants and adversarial test scenarios.
- [`SECURITY.md`](SECURITY.md) — Vulnerability reporting and public repository security model.
- [`CONTRIBUTING.md`](CONTRIBUTING.md) — Setup guide and pull request checklist.
- [`CHANGELOG.md`](CHANGELOG.md) — History of unreleased and released changes.

## License

Released under the [MIT License](LICENSE).
