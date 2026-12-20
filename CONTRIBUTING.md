# Contributing to Input Arcade

Thank you for helping improve Input Arcade!

## Local Setup

1. Install **Node.js 20+** and clone the repository.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start the dev server:
   ```bash
   npm run dev
   ```
4. Open the local URL shown in your terminal (default: `http://localhost:3000`).

No Firebase account or API keys are required to play or contribute—when `firebase-applet-config.json` is absent, the game automatically runs in local guest mode with `localStorage` persistence and built-in benchmark standings.

## Optional Firebase Setup

To test Google Sign-In and live Cloud Firestore leaderboards:

1. Copy `firebase-applet-config.example.json` to `firebase-applet-config.json`.
2. Fill in your Firebase web app configuration values (`firebase-applet-config.json` is gitignored so your project config stays local).
3. Enable **Google** under Firebase Authentication and add your local/deployed hostnames to **Authorized Domains**.
4. Deploy `firestore.rules` to your Firebase project.

## Before Opening a Pull Request

Run all checks and ensure they pass cleanly:

```bash
npm run lint
npx --yes tsx --test src/game/rules.test.ts firestore.rules.test.ts
npx eslint firestore.rules
npm run build
```

## Guidelines

- Never commit `.env` files, API keys, service account credentials, or `firebase-applet-config.json`.
- Keep pure gameplay math and scoring curves in `src/game/rules.ts` with corresponding tests in `src/game/rules.test.ts`.
- Keep changes to `firebase-blueprint.json`, `firestore.rules`, and `src/firebase/validation.ts` synchronized.
- Update `README.md`, `docs/ARCHITECTURE.md`, and `CHANGELOG.md` (`[Unreleased]`) when adding or changing player-facing behavior.
