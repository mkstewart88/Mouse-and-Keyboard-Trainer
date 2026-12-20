# Changelog

All notable changes to Input Arcade are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.0.0] - 2026-12-20 — Initial Release

### Added
- **Game Shell & Engine**: Responsive full-viewport Canvas2D game loop (`requestAnimationFrame` decoupled from React), CRT coordinate backdrop, fixed-capacity particle/popup effects pool, hitstop, trauma camera shake, and custom vector title emblem (`src/components/ArcadeEmblem.tsx`).
- **Target Blitz (Mouse Aim)**: Concentric bullseye scoring, reaction-speed scaling, streak multipliers, companion golden star bonus targets (`1.8×`), drifting/bouncing targets and two-hit armored targets (Level 2+), cyan diamond precision Sniper targets (`1.55×`, Level 2+), erratic zigzag targets, magenta phase-shifting Blinker targets with warp ghost rings (`1.35×`, Level 3+), crimson decoy hazard mines (Level 3+), contracting iris Shrinker targets (up to `1.4×` late-hit bonus, Level 4+), splitter cluster targets breaking into 2–4 mini targets (Level 4+), and a progressive bottom legend.
- **Shift Maze (WASD Navigation)**: Seeded procedural maze generator with open starting bay, alternating Phase A / Phase B energy gates with visual and audio telegraph countdowns, collectible golden Data Orbs, solid wall/closed-gate explosion resets with scorch marks and HUD crash tracking, and a `+350` Clean Run bonus.
- **Vector Rush (8-Direction Speed Rounds)**: Central 8-way directional radar dial, single-key cardinal and two-key diagonal chord evaluation, live WASD keycap coach on early levels, Level 3+ crimson Reverse prompts, and a `1.25×` Overdrive mode at streaks of 5+.
- **Crossfire (WASD + Mouse Aim)**: Dual-input arena featuring a twin-thruster starfighter with shield halo, parallax starfield, large rotating cratered asteroids with gentle homing drift and edge telegraphs, immediate target respawns, auto-pickup energy cells, and a `+25%` strafing accuracy bonus.
- **Keystone (WASD + Action Keys)**: Curated real-game chord trainer combining `W`, `A`, `S`, `D` with `SPACE`, `SHIFT`, `E`, `Q`, `F`, `C`, `G`, and `V` on an authentic staggered left-hand ANSI QWERTY keyboard deck (with `SHIFT` beside `Z`/`X` and `SPACE` along the bottom row) where keys highlight strictly on active prompts and input states.
- **Apex Ops (Full Input Integration)**: Tactical arena combining multi-archetype targets with an 8-round clip, homing asteroids, bottom ability dock (`SHIFT` Dash, `SPACE` Pulse deflect, `E` Reload with fast-reload bonus, `Q` EMP blast, `F` Hack, `C` Crouch-Focus `+35%`), and continuously rotating field objectives (`Hack Beacon`, `Supply Crate`, `Pulse Node`, `Boost Gate`, `Hold-to-Scan Zone`, and `EMP Core`).
- **Tactile Audio & Procedural Soundtrack**: Dual-bus Web Audio synthesizer with filtered harmonics, noise transients, dynamics compression, mode-specific grooves for the title screen and all 6 modes, pause/summary ducking, and independent music (`N`) and master mute (`M`) controls.
- **Optional Accounts & Global Leaderboards**: Google Sign-In (`signInWithPopup`), customizable 2–16 character arcade callsigns, 6-tab Cloud Firestore rankings (`/leaderboard_{mode}/{userId}`), strict security rules (`firestore.rules`), adversarial rule tests (`firestore.rules.test.ts`), and automatic `localStorage` guest fallback when no Firebase config is present.
- **Open-Source Repository & CI**: MIT `LICENSE`, `CONTRIBUTING.md`, `SECURITY.md`, `security_spec.md`, `firebase-applet-config.example.json`, architecture docs (`docs/ARCHITECTURE.md`), and GitHub Actions verification workflow (`.github/workflows/ci.yml`).
