# Architecture Overview

## Module Layout

- `src/game/rules.ts` — Pure, deterministic game math and level progression curves for Target Blitz (standard, armored two-hit, sniper precision diamond, erratic steering, blinking phase-shift, shrinking iris, splitter/mini, companion golden bonus, and decoy mine targets), Shift Maze (seeded maze generation, gate phase checks, and zero-crash clean-run bonus), Vector Rush (8-way key mapping, partial diagonal chord evaluation, opposite-direction mapping, and overdrive multipliers), Crossfire (WASD+aim strafe scoring and gentle asteroid homing steering), Keystone (curated natural gaming key combos), Apex Ops (combined tactical arena scoring and ability curves), and FPS Range (level 1–4 weapon unlocks for Yellow Triangle `[1]`, Blue Circle `[2]`, Green Square `[3]`, and Red Pentagon `[G]`, strict `canDamageFpsTarget` matching, `computeFpsTargetOffset` progressive motion patterns, `scoreFpsCourseCompletion` time + accuracy scoring, and `buildCrouchBunkerLayout` / `buildJumpStairPitLayout` / `isSegmentBlockedByBoxes` 3D sightline occlusion geometry).
- `src/game/targetSprites.ts` — Shared retro-modern vector target sprite renderer used by Target Blitz, Crossfire, and Apex Ops, featuring spring overshoot pop-in, low-time urgency pulse, glow halos, rotating armor/shutter/sight brackets, energy-tethered splitter cores, and spiked hazard mines.
- `src/game/sleighSprite.ts` — Shared seasonal Canvas2D Santa's sleigh sprite renderer (gold curved runners, crimson hull, wrapped gift cargo, Santa figure, and festive stardust trails) used in Shift Maze, Crossfire, and Apex Ops.
- `src/game/arenaModes.ts` — Self-contained simulation state, input handlers, HUD snapshot builders, and Canvas2D renderers for Crossfire, Keystone (staggered ANSI QWERTY left-hand keyboard deck where keys highlight strictly on active prompts and input states), and Apex Ops (parallax starfield, Santa's sleigh craft with defensive shield halo, shaded cratered homing asteroids with ember wakes, shared target sprites, warp ghosts, immediate target respawns, and rotating multi-key field objectives), sharing the host loop, particle buffers, held-key map, and audio engine with `GameCanvas.tsx`.
- `src/game/particles.ts` — Fixed-capacity zero-GC ring buffers for arcade particles and floating score popups, plus hitstop and decaying trauma camera shake.
- `src/game/audio.ts` — Dual-bus Web Audio API synthesizer with dynamics compression, filtered-noise and harmonic sound effects (hits, armor cracks, splits, orbs, hydraulic gates, layered explosions, dash, pulse deflect, reload, EMP blast, dry click, hack success, weapon switch, FPS gunshots, sonar ping, and jump), and a mode-aware procedural background music scheduler with distinct grooves for the title screen and all 7 game modes, automatic phase ducking, and independent mute controls.
- `src/components/ArcadeEmblem.tsx` — Title emblem lockup pairing the custom mouse/WASD arcade logo artwork (with vector SVG fallback) and mode/utility icons.
- `src/components/GameCanvas.tsx` — Isolated 60fps Canvas2D loop decoupled from React renders (`useEffect(..., [])` + `useRef` prop bridge + `ResizeObserver` viewport projection), delegating Crossfire, Keystone, and Apex Ops to `src/game/arenaModes.ts` while driving Target Blitz, Shift Maze, and Vector Rush directly.
- `src/components/FpsCanvas.tsx` — Dedicated Three.js WebGL 3D FPS Range featuring a purely player-driven zero-shift reticle (zero camera recoil kick, zero auto-aim, zero hover reactions, and exact extruded polygon hitboxes), seeded per-level cover layouts, enclosed dogleg `1.20m` crouch bunkers (`C` + overhead ceiling lock), 3-tier jump staircase pits (`Space` onto `2.60m` upper landings), color/shape-extruded 3D targets (Yellow Triangle, Blue Circle, Green Square, Red Pentagon), level-escalating 3D target motion (`strafe`, `bob`, `figure8`, `weave`, `orbit`), distant sniper towers (`Scroll`/`RMB`/`Z` scope zoom), live accuracy counter, and unified bottom weapon-shape dock.
- `src/components/HudOverlay.tsx` — Pointer-pass-through perimeter HUD displaying score, pass goal bar, level, countdown, streak/progress, Shift Maze crash counter, live FPS accuracy `%` and ammo clip tiles, and utility controls.
- `src/components/TitleScreen.tsx`, `src/components/StatusModal.tsx`, `src/components/LeaderboardModal.tsx` — Game Shell views for the 7-mode selector and level picker, pause/end-of-run summaries, and Google-authenticated global standings.
- `src/firebase/config.ts`, `src/firebase/validation.ts`, `src/firebase/leaderboardService.ts` — Firebase Auth (Google popup), Cloud Firestore reads/writes/deletes (`clearPlayerGlobalScores`), structured error reporting (`handleFirestoreError`), and blueprint-synchronized payload validation with strictly live verified-player global rankings.

## Firestore Data Model

Defined in `firebase-blueprint.json` and enforced by `firestore.rules`:

- `/users/{userId}` — Owner-only private player profile storing callsign and highest unlocked levels per mode (with backward-compatible optional fields for Crossfire, Keystone, Apex Ops, and FPS Range). Listing is disabled.
- `/leaderboard_target/{userId}` — Public Target Blitz personal-best scores (zero PII, one document per player).
- `/leaderboard_maze/{userId}` — Public Shift Maze personal-best scores (zero PII, one document per player).
- `/leaderboard_vector/{userId}` — Public Vector Rush personal-best scores (zero PII, one document per player).
- `/leaderboard_crossfire/{userId}` — Public Crossfire personal-best scores (zero PII, one document per player).
- `/leaderboard_keystone/{userId}` — Public Keystone personal-best scores (zero PII, one document per player).
- `/leaderboard_apex/{userId}` — Public Apex Ops personal-best scores (zero PII, one document per player).
- `/leaderboard_fps/{userId}` — Public FPS Range personal-best scores (zero PII, one document per player).

All leaderboard queries use single-field indexed `where('score', '>', 0)` + `orderBy('score', 'desc')` + `limit(25)` for quota efficiency and zero composite index dependencies.
