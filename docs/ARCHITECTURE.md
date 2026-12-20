# Architecture Overview

## Module Layout

- `src/game/rules.ts` — Pure, deterministic game math and level progression curves for Target Blitz (standard, armored two-hit, sniper precision diamond, erratic steering, blinking phase-shift, shrinking iris, splitter/mini, companion golden bonus, and decoy mine targets), Shift Maze (seeded maze generation, gate phase checks, and zero-crash clean-run bonus), Vector Rush (8-way key mapping, partial diagonal chord evaluation, opposite-direction mapping, and overdrive multipliers), Crossfire (WASD+aim strafe scoring and gentle asteroid homing steering), Keystone (curated natural gaming key combos), and Apex Ops (combined tactical arena scoring and ability curves).
- `src/game/targetSprites.ts` — Shared retro-modern vector target sprite renderer used by Target Blitz, Crossfire, and Apex Ops, featuring spring overshoot pop-in, low-time urgency pulse, glow halos, rotating armor/shutter/sight brackets, energy-tethered splitter cores, and spiked hazard mines.
- `src/game/arenaModes.ts` — Self-contained simulation state, input handlers, HUD snapshot builders, and Canvas2D renderers for Crossfire, Keystone (staggered ANSI QWERTY left-hand keyboard deck where keys highlight strictly on active prompts and input states), and Apex Ops (parallax starfield, upgraded twin-thruster starfighter sprite with shield halo, shaded cratered homing asteroids with ember wakes, shared target sprites, warp ghosts, immediate target respawns, and rotating multi-key field objectives), sharing the host loop, particle buffers, held-key map, and audio engine with `GameCanvas.tsx`.
- `src/game/particles.ts` — Fixed-capacity zero-GC ring buffers for arcade particles and floating score popups, plus hitstop and decaying trauma camera shake.
- `src/game/audio.ts` — Dual-bus Web Audio API synthesizer with dynamics compression, filtered-noise and harmonic sound effects (hits, armor cracks, splits, orbs, hydraulic gates, layered explosions, dash, pulse deflect, reload, EMP blast, dry click, and hack success), and a mode-aware procedural background music scheduler with distinct grooves for the title screen and all 6 game modes, automatic phase ducking, and independent mute controls.
- `src/components/GameCanvas.tsx` — Isolated 60fps Canvas2D loop decoupled from React renders (`useEffect(..., [])` + `useRef` prop bridge + `ResizeObserver` viewport projection), delegating Crossfire, Keystone, and Apex Ops to `src/game/arenaModes.ts` while driving Target Blitz, Shift Maze, and Vector Rush directly.
- `src/components/HudOverlay.tsx` — Pointer-pass-through perimeter HUD displaying score, pass goal bar, level, countdown, streak/progress, Shift Maze crash counter, shield/clip tiles for arena modes, and utility controls.
- `src/components/TitleScreen.tsx`, `src/components/StatusModal.tsx`, `src/components/LeaderboardModal.tsx` — Game Shell views for the 6-mode (3×2) selector and level picker, pause/end-of-run summaries, and tabbed global standings.
- `src/firebase/config.ts`, `src/firebase/validation.ts`, `src/firebase/leaderboardService.ts` — Firebase Auth (Google popup), Cloud Firestore reads/writes, structured error reporting (`handleFirestoreError`), and blueprint-synchronized payload validation.

## Firestore Data Model

Defined in `firebase-blueprint.json` and enforced by `firestore.rules`:

- `/users/{userId}` — Owner-only private player profile storing callsign and highest unlocked levels per mode (with backward-compatible optional fields for Crossfire, Keystone, and Apex Ops). Listing is disabled.
- `/leaderboard_target/{userId}` — Public Target Blitz personal-best scores (zero PII, one document per player).
- `/leaderboard_maze/{userId}` — Public Shift Maze personal-best scores (zero PII, one document per player).
- `/leaderboard_vector/{userId}` — Public Vector Rush personal-best scores (zero PII, one document per player).
- `/leaderboard_crossfire/{userId}` — Public Crossfire personal-best scores (zero PII, one document per player).
- `/leaderboard_keystone/{userId}` — Public Keystone personal-best scores (zero PII, one document per player).
- `/leaderboard_apex/{userId}` — Public Apex Ops personal-best scores (zero PII, one document per player).

All leaderboard queries use single-field indexed `where('score', '>', 0)` + `orderBy('score', 'desc')` + `limit(25)` for quota efficiency and zero composite index dependencies.
